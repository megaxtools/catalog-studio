/* نسخه‌ی ۳.۴ — مسیر کار محصولات با داده‌ی واقعی در رابط تازه: استخراج، بانک داده‌ی خام، بانک تمیز، کاتالوگ و انتشار؛
   به‌علاوه‌ی اجرای واقعی جریان کار (پنجره‌ی اجرا، گزارش زنده‌ی اجرا و وظیفه‌های بازبینی).
   مسیرها با unshift پیش از مسیرهای پروتوتایپ ثبت می‌شوند (اولین تطابق برنده است)؛ چیدمان همان پروتوتایپ است. */
'use strict';
const proute = (re, fn, sec) => App.routes.unshift({ re, fn, sec });
const PIPE = (p, opts) => Sync.api('/api/v3/pipe/' + p, opts);
const WF = (p, opts) => Sync.api('/api/v3/workflows' + p, opts);
const DS_ST = { pending: ['در صف', ''], running: ['در حال اجرا', 'info'], paused: ['متوقف موقت', 'warn'], completed: ['تکمیل شد', 'ok'], failed: ['ناموفق', 'err'], stopped: ['متوقف شد', 'warn'], cancelled: ['لغو شد', 'warn'] };
const IT_ST = { pending: ['در صف', ''], queued: ['در صف', ''], done: ['کامل', 'ok'], ok: ['کامل', 'ok'], partial: ['ناقص', 'warn'], failed: ['خطا', 'err'], skipped: ['ردشده', ''] };
const WB_ST = { draft: ['پیش‌نویس', ''], review: ['بازبینی', 'warn'], approved: ['تأییدشده', 'ok'], rejected: ['رد شده', 'err'], merged: ['ادغام‌شده', ''], archived: ['بایگانی', ''] };
const RUN_ST = { queued: ['در صف اجرا', ''], cancelling: ['در حال لغو', 'warn'], running: ['در حال اجرا', 'info'], waiting: ['منتظر بازبینی', 'warn'], done: ['تمام شد', 'ok'], failed: ['ناموفق', 'err'], cancelled: ['لغو شد', 'warn'], pending: ['در صف', ''] };
const chipOf = (map, k) => { const [n, c] = map[k] || [k || '—', '']; return `<span class="chip ${c}">${esc(n)}</span>`; };
const tsOf = (s) => { if (!s) return Date.now(); const x = String(s).replace(' ', 'T'); const t = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(x) ? x : x + 'Z').getTime(); return Number.isNaN(t) ? Date.now() : t; };
const errBox = (e) => `<div class="alert err">${icon('alert', 16)}<div>${esc(e.message || e)}</div></div>`;
const loading = '<div class="card card-b small muted">در حال بارگذاری…</div>';
const live = (c, fn, ms = 4000) => { const t = setInterval(() => { if (!document.body.contains(c) || document.querySelector('.overlay, .drawer')) return; fn(); }, ms); App.unsub.push(() => clearInterval(t)); };
const canP = (sec, need = 'edit') => (typeof Auth !== 'undefined' && Auth.can ? Auth.can(sec, need) : true);

/* ---------- استخراج جدید ---------- */
proute(/^#\/p\/new$/, async (c) => {
  c.innerHTML = productSubnav('new') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'استخراج جدید', sub: 'لینک صفحه‌ی دسته‌بندی یک فروشگاه را بدهید؛ محصولات با منبع و اسکیمای انتخابی در یک بانک داده‌ی خام تازه استخراج می‌شوند.' }) + loading;
  let ov, schemas, flows;
  try { [ov, schemas, flows] = await Promise.all([Sync.api('/api/v3/scrape/overview'), PIPE('schemas'), WF('').catch(() => [])]); } catch (e) { c.innerHTML = productSubnav('new') + errBox(e); return; }
  const prodFlows = (Array.isArray(flows) ? flows : flows.workflows || []).filter((w) => w.kind === 'product');
  c.innerHTML = productSubnav('new') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'استخراج جدید', sub: 'لینک صفحه‌ی دسته‌بندی یک فروشگاه را بدهید؛ محصولات با منبع و اسکیمای انتخابی در یک بانک داده‌ی خام تازه استخراج می‌شوند.' })
    + `<div class="card card-b" style="max-width:760px"><div class="field"><label>لینک صفحه‌ی دسته‌بندی</label><input class="inp ltr" id="u" placeholder="https://example.com/category/..."></div><div class="grid g3"><div class="field"><label>منبع</label><select class="inp" id="s"><option value="">تشخیص خودکار از لینک</option>${ov.sources.filter((x) => x.enabled).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div><div class="field"><label>اسکیما</label><select class="inp" id="sc"><option value="">پیش‌فرض منبع</option>${(schemas || []).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div><div class="field"><label>سقف محصول</label><input class="inp ltr" id="lim" placeholder="همه"></div></div><div class="field"><label>برچسب دسته (اختیاری)</label><input class="inp" id="lb" placeholder="مثلاً فیلتر کابین"></div>
      <div class="field"><label>پس از استخراج</label><select class="inp" id="wf"><option value="">فقط استخراج (بانک داده‌ی خام)</option>${prodFlows.map((w) => `<option value="${esc(w.id)}">اجرای جریان «${esc(w.n)}» (استخراج تا کاتالوگ)</option>`).join('')}</select></div>
      <div class="row mt12"><button class="btn primary" data-act="go" ${canP('sources') ? '' : 'disabled'}>${icon('play', 15)} شروع استخراج</button><span class="note">پیشرفت در «مرکز فعالیت‌ها» و صفحه‌ی بانک؛ نتیجه یک بانک داده‌ی خام تغییرناپذیر است.</span></div></div>`;
  bind(c, {
    go: async (b) => {
      const url = $('#u', c).value.trim(); if (!url) { toast('لینک صفحه‌ی دسته‌بندی را وارد کنید.', { icon: 'alert' }); return; }
      const body = { url, source_id: +$('#s', c).value || undefined, schema_id: +$('#sc', c).value || undefined, limit: +$('#lim', c).value || undefined, category_label: $('#lb', c).value.trim() };
      b.disabled = true;
      try {
        const wf = $('#wf', c).value;
        if (wf) { const r = await WF(`/${wf}/run`, { body: { url, source_id: body.source_id, limit: body.limit } }); toast('جریان کار شروع شد؛ گزارش اجرا باز می‌شود.', { icon: 'check' }); runDrawer(r.id || r.run_id); }
        else { const d = await Sync.api('/api/v3/scrape/start', { body }); toast('استخراج شروع شد.', { icon: 'check' }); go('#/p/datasets/ds-' + d.id); }
      } catch (e) { toast(e.message, { icon: 'alert' }); } finally { b.disabled = false; }
    },
  });
}, 'products');

/* ---------- بانک‌های داده‌ی خام ---------- */
const dsCounts = (d) => { const k = d.counts || {}; return { total: k.total ?? d.total_found ?? 0, done: (k.done || 0) + (k.ok || 0) + (k.partial || 0), failed: k.failed || 0 }; };
proute(/^#\/p\/datasets$/, async (c) => {
  const head = productSubnav('ds') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'بانک‌های داده‌ی خام', sub: 'هر استخراج یا ورود فایل یک بانک تغییرناپذیر با شناسه، منبع و اسکیما می‌سازد. از هر بانک می‌توان بانک تمیز ساخت یا جریان کار را اجرا کرد.', acts: `<a class="btn primary" href="#/p/new">${icon('plus', 16)} استخراج جدید</a>${ioButtons('products')}` });
  const draw = async () => {
    let ov; try { ov = await Sync.api('/api/v3/scrape/overview'); } catch (e) { c.innerHTML = head + errBox(e); return; }
    c.innerHTML = head + (ov.datasets.length ? `<div class="card">${tableHTML([
      { label: 'بانک', r: (d) => `<a href="#/p/datasets/ds-${d.id}"><b>${esc(d.title || d.name || d.category_label || d.code)}</b></a><div class="tiny muted ltr" style="text-align:right">${esc(d.code || 'ds-' + d.id)}</div>` },
      { label: 'منبع', r: (d) => esc(d.source_name || '—') },
      { label: 'محصول', r: (d) => { const k = dsCounts(d); return `${fa(k.done)} / ${fa(k.total)}${k.failed ? ` <span class="chip err">${fa(k.failed)} خطا</span>` : ''}`; } },
      { label: 'زمان', r: (d) => fdate(tsOf(d.created_at)) },
      { label: 'وضعیت', r: (d) => chipOf(DS_ST, d.running ? 'running' : d.status) },
    ], ov.datasets)}</div>` : `<div class="card card-b empty">${icon('db', 28)}<div>هنوز بانک داده‌ی خامی ندارید. از «استخراج جدید» یا «درون‌ریزی» شروع کنید.</div></div>`);
  };
  await draw(); live(c, draw);
}, 'products');

proute(/^#\/p\/datasets\/ds-(\d+)$/, async (c, id) => {
  let page = 1, st = '';
  const draw = async () => {
    let d, it;
    try { d = await PIPE('datasets/' + id); } catch (e) { c.innerHTML = productSubnav('ds') + errBox(e); return; }
    try { it = await Sync.api(`/api/v3/pipe/datasets/${id}/items?page=${page}&size=50${st ? '&status=' + st : ''}`); } catch (e) { it = { items: [], total: 0 }; }
    const k = dsCounts(d), running = ['running', 'pending'].includes(d.status);
    c.innerHTML = productSubnav('ds') + pageHead({ crumb: ['محصولات', 'بانک‌های داده‌ی خام'], title: esc(d.title || d.category_label || d.code), sub: `<span class="ltr">${esc(d.category_url || '')}</span>`,
      acts: `${running ? `<button class="btn" data-act="do" data-a="pause">${icon('pause', 15)} توقف موقت</button><button class="btn" data-act="do" data-a="stop">توقف</button>` : d.status === 'paused' ? `<button class="btn" data-act="do" data-a="resume">${icon('play', 15)} ادامه</button>` : ''}${k.failed ? `<button class="btn" data-act="do" data-a="retry-failed">تلاش دوباره‌ی خطاها</button>` : ''}<button class="btn primary" data-act="bank" ${running || !canP('products') ? 'disabled' : ''}>${icon('inbox', 15)} ساخت بانک تمیز</button><button class="btn" data-act="wf">${icon('flow', 15)} اجرای جریان کار</button><a class="btn" href="/legacy#/datasets/${id}" target="_blank">نمای کامل پیشین</a>` })
      + `<div class="grid g4 mb12">${[['وضعیت', chipOf(DS_ST, d.status)], ['محصول یافته', fa(k.total)], ['استخراج‌شده', fa(k.done)], ['خطا', fa(k.failed)]].map(([l, v]) => `<div class="card card-b"><div class="small muted">${l}</div><b style="font-size:18px">${v}</b></div>`).join('')}</div>`
      + `<div class="row mb12">${seg([['', 'همه'], ['done', 'کامل'], ['partial', 'ناقص'], ['failed', 'خطا'], ['queued', 'در صف']], st, 'st')}<span class="grow"></span><span class="small muted">${fa(it.total)} ردیف</span></div>`
      + `<div class="card">${tableHTML([
        { label: '', r: (x) => `<div style="width:44px;height:44px;border-radius:8px;overflow:hidden;background:var(--bg-2)">${x.image ? `<img src="${esc(x.image)}" alt="" style="width:100%;height:100%;object-fit:contain" referrerpolicy="no-referrer">` : ''}</div>` },
        { label: 'عنوان', r: (x) => `<b>${esc(x.title || '—')}</b><div class="tiny muted ltr" style="text-align:right">${esc(x.url)}</div>${x.error ? `<div class="tiny" style="color:var(--err)">${esc(x.error)}</div>` : ''}` },
        { label: 'برند', r: (x) => esc(x.brand || '—') }, { label: 'تصویر', r: (x) => fa((x.image ? 1 : 0) + (x.gallery_count || 0)) }, { label: 'مشخصه', r: (x) => fa(x.specs_count || 0) },
        { label: 'وضعیت', r: (x) => chipOf(IT_ST, x.status) + (x.has_ai ? ' <span class="chip ai">AI</span>' : '') },
      ], it.items)}</div>${it.total > 50 ? `<div class="row mt12"><button class="btn sm" data-act="pg" data-d="-1" ${page < 2 ? 'disabled' : ''}>قبلی</button><span class="small muted">صفحه‌ی ${fa(page)} از ${fa(Math.ceil(it.total / 50))}</span><button class="btn sm" data-act="pg" data-d="1" ${page * 50 >= it.total ? 'disabled' : ''}>بعدی</button></div>` : ''}`;
  };
  bind(c, {
    st: (el) => { st = el.dataset.v; page = 1; draw(); }, pg: (el) => { page += +el.dataset.d; draw(); },
    do: async (el) => { try { await PIPE(`datasets/${id}/do/${el.dataset.a}`, { body: {} }); toast('انجام شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    bank: async () => {
      const m = modal({ title: 'ساخت بانک تمیز', body: `<div class="field"><label>عنوان بانک تمیز</label><input class="inp" id="bt" value="بانک تمیز ds-${id}"></div><label class="chk small"><input type="checkbox" id="br" checked> حذف پس‌زمینه و تراز تصاویر</label><p class="small muted">محصولات بانک خام با اسکیما و قواعد به بانک تمیز منتقل می‌شوند؛ داده‌ی خام دست‌نخورده می‌ماند.</p>`,
        foot: [{ label: 'ساخت', cls: 'primary', on: async ({ body }) => { try { const b = await PIPE('wb/banks', { body: { dataset_ids: [+id], title: $('#bt', body).value, rembg: $('#br', body).checked } }); toast('بانک تمیز ساخته شد و ورود محصولات شروع شد.', { icon: 'check' }); go('#/p/clean/wb-' + b.id); } catch (e) { toast(e.message, { icon: 'alert' }); return false; } } }, { label: 'انصراف' }] });
      void m;
    },
    wf: () => runDialog({ kind: 'product', params: { dataset_id: +id } }),
  });
  await draw(); live(c, draw, 5000);
}, 'products');

/* ---------- بانک‌های تمیز ---------- */
proute(/^#\/p\/clean$/, async (c) => {
  const head = productSubnav('clean') + pageHead({ crumb: ['محصولات', 'ویرایشگر داده‌ها'], title: 'بانک‌های تمیز', sub: 'محصولات ویرایش‌پذیر با ریویژن، امتیاز کیفیت و سازگاری خودرو. هر بانک از یک یا چند بانک داده‌ی خام ساخته می‌شود.' });
  const draw = async () => {
    let ov; try { ov = await Sync.api('/api/v3/scrape/overview'); } catch (e) { c.innerHTML = head + errBox(e); return; }
    c.innerHTML = head + (ov.banks.length ? `<div class="grid g3">${ov.banks.map((b) => { const k = b.counts || {}; return `<a class="card card-b" href="#/p/clean/wb-${b.id}" style="display:block"><div class="row"><b>${esc(b.title || b.code)}</b><span class="grow"></span>${b.status === 'running' ? '<span class="chip info">در حال ورود</span>' : ''}</div><div class="tiny muted ltr" style="text-align:right">${esc(b.code || '')}</div><div class="row wrap gap8 mt12"><span class="chip">${fa(k.total || 0)} محصول</span><span class="chip ok">${fa(k.approved || 0)} تأییدشده</span><span class="chip warn">${fa(k.review || 0)} بازبینی</span><span class="chip">${fa(k.draft || 0)} پیش‌نویس</span></div></a>`; }).join('')}</div>` : `<div class="card card-b empty">${icon('inbox', 28)}<div>هنوز بانک تمیزی ندارید. از صفحه‌ی یک بانک داده‌ی خام «ساخت بانک تمیز» را بزنید.</div></div>`);
  };
  await draw(); live(c, draw, 6000);
}, 'products');

proute(/^#\/p\/clean\/wb-(\d+)$/, async (c, id) => {
  let status = '', q = '', av = '', sel = new Set();
  const draw = async () => {
    let b, ps;
    try { [b, ps] = await Promise.all([PIPE('wb/banks/' + id), Sync.api(`/api/v3/pipe/wb/products?bank_id=${id}&size=100${status ? '&status=' + status : ''}${av ? '&avail=' + av : ''}${q ? '&q=' + encodeURIComponent(q) : ''}`)]); } catch (e) { c.innerHTML = productSubnav('clean') + errBox(e); return; }
    const rows = ps.rows || ps.items || [], k = b.counts || {};
    window.WB_IDS = { bank: +id, ids: rows.map((r) => r.id) };
    c.innerHTML = productSubnav('clean') + pageHead({ crumb: ['محصولات', 'بانک‌های تمیز'], title: esc(b.title || b.code), sub: (b.datasets || []).map((d) => `<a href="#/p/datasets/ds-${d.id}">${esc(d.code || d.title)}</a>`).join('، '),
      acts: `<button class="btn" data-act="ok" ${sel.size && canP('products', 'full') ? '' : 'disabled'}>${icon('check', 15)} تأیید ${sel.size ? fa(sel.size) : ''}</button><button class="btn" data-act="avs" ${sel.size && canP('products') ? '' : 'disabled'}>${icon('shield', 15)} وضعیت</button><button class="btn" data-act="ai" ${sel.size ? '' : 'disabled'}>${icon('sparkles', 15)} تکمیل با AI</button><button class="btn primary" data-act="wf">${icon('flow', 15)} اجرای جریان کار</button><a class="btn" href="/legacy#/editor/${id}" target="_blank">ویرایشگر کامل</a>` })
      + `<div class="grid g4 mb12">${[['همه', k.total], ['تأییدشده', k.approved], ['بازبینی', k.review], ['میانگین کیفیت', b.quality_avg]].map(([l, v]) => `<div class="card card-b"><div class="small muted">${l}</div><b style="font-size:18px">${v == null ? '—' : fa(v)}</b></div>`).join('')}</div>`
      + `<div class="row mb12">${seg([['', 'همه'], ['draft', 'پیش‌نویس'], ['review', 'بازبینی'], ['approved', 'تأییدشده'], ['rejected', 'رد شده']], status, 'stf')}<select class="inp" style="max-width:170px" data-ch="avf"><option value="">همه‌ی وضعیت‌ها</option>${AVAIL.map(([k, n]) => `<option value="${k}" ${k === av ? 'selected' : ''}>${n}</option>`).join('')}</select><input class="inp" style="max-width:240px" id="q" placeholder="جست‌وجو…" value="${esc(q)}"><span class="grow"></span><span class="small muted">${fa(ps.total ?? rows.length)} محصول</span></div>`
      + `<div class="card">${tableHTML([
        { label: `<input type="checkbox" data-ch="all" ${rows.length && rows.every((r) => sel.has(r.id)) ? 'checked' : ''}>`, r: (r) => `<input type="checkbox" data-ch="sel" data-id="${r.id}" ${sel.has(r.id) ? 'checked' : ''}>` },
        { label: '', w: '52px', r: (r) => `<div class="thumb">${r.images?.[0] ? `<img src="/api/v3/wbimg/${r.id}/${r.images[0].id}/final?v=${encodeURIComponent(r.updated_at || '')}" alt="" style="width:100%;height:100%;object-fit:contain">` : ''}</div>` },
        { label: 'محصول', r: (r) => `<a href="#/p/clean/wb-${id}/p-${r.id}"><b>${esc(r.title || '—')}</b></a><div class="tiny muted ltr" style="text-align:right">${esc(r.uid || r.slug || '')}</div>` },
        { label: 'برند', r: (r) => esc(r.brand_name || r.brand?.name || '—') }, { label: 'دسته', r: (r) => esc(r.category_name || r.category?.name || '—') },
        { label: 'کیفیت', r: (r) => (r.quality == null ? '—' : fa(r.quality)) }, { label: 'بازبینی', r: (r) => chipOf(WB_ST, r.status) }, { label: 'عرضه', r: (r) => availChip(r.avail || 'active', r.avail_reason) },
      ], rows)}</div>`;
  };
  bind(c, {
    stf: (el) => { status = el.dataset.v; draw(); },
    avf: (el) => { av = el.value; draw(); },
    avs: async () => { const v = await availDialog({ cur: 'active', count: sel.size, col: 'products' }); if (!v) return; try { const r = await PIPE('wb/products/status', { body: { ids: [...sel], status: v.s, reason: v.reason } }); toast(`وضعیت ${fa(r.updated)} محصول «${r.label}» شد.`, { icon: 'check' }); sel.clear(); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    all: (el) => { $$('[data-ch="sel"]', c).forEach((x) => (el.checked ? sel.add(+x.dataset.id) : sel.delete(+x.dataset.id))); draw(); },
    sel: (el) => { el.checked ? sel.add(+el.dataset.id) : sel.delete(+el.dataset.id); draw(); },
    ok: async () => { try { await PIPE('wb/products/bulk', { body: { ids: [...sel], action: 'status', status: 'approved' } }); toast(`${fa(sel.size)} محصول تأیید شد.`, { icon: 'check' }); sel.clear(); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    ai: () => { const ids = [...sel]; aiRun(`تکمیل ${fa(ids.length)} محصول با AI`, ids, async (pidn) => { await PIPE(`wb/products/${pidn}/ai`, { body: { mode: 'fill' } }); return `محصول ${fa(pidn)} تکمیل شد.`; }, () => draw()); toast('کار در «مرکز فعالیت‌ها» شروع شد.', { icon: 'check' }); },
    wf: () => runDialog({ kind: 'product', params: sel.size ? { record_ids: [...sel], bank_id: +id } : { bank_id: +id } }),
  });
  c.addEventListener('keydown', (e) => { if (e.target.id === 'q' && e.key === 'Enter') { q = e.target.value.trim(); draw(); } });
  await draw();
}, 'products');

/* ---------- کاتالوگ‌ها و انتشارها ---------- */
proute(/^#\/p\/catalogs$/, async (c) => {
  const head = productSubnav('cats') + pageHead({ crumb: ['محصولات', 'کاتالوگ محصولات'], title: 'کاتالوگ‌ها و انتشارها', sub: 'هر کاتالوگ مجموعه‌ای از محصولات تأییدشده‌ی بانک‌های تمیز با یک الگوی خروجی است. انتشار تغییرناپذیر است و نسبت به انتشار قبل diff دارد.', acts: `<button class="btn primary" data-act="newc" ${canP('products') ? '' : 'disabled'}>${icon('plus', 16)} کاتالوگ تازه</button>` });
  const draw = async () => {
    let ov; try { ov = await Sync.api('/api/v3/scrape/overview'); } catch (e) { c.innerHTML = head + errBox(e); return; }
    c.innerHTML = head + (ov.catalogs.length ? `<div class="grid g2">${ov.catalogs.map((k) => { const lr = k.last_release; return `<div class="card card-b"><div class="row"><b>${esc(k.title)}</b><span class="grow"></span><span class="chip ltr">${esc(k.code || 'cat-' + k.id)}</span></div><div class="small muted mt8">${esc(k.description || '')}</div><div class="row wrap gap8 mt12"><span class="chip brand">الگو: ${esc(k.template?.name || '—')}</span><span class="chip">${fa(k.releases || 0)} انتشار</span>${lr ? `<span class="chip ${lr.status === 'completed' ? 'ok' : lr.status === 'failed' ? 'err' : 'info'}">آخرین: نسخه‌ی ${fa(lr.number)} — ${lr.status === 'completed' ? `${fa(lr.stats?.products ?? lr.stats?.count ?? 0)} محصول` : esc(lr.step || lr.status)}</span>` : ''}</div><div class="row mt12"><button class="btn sm primary" data-act="rel" data-id="${k.id}" ${canP('products', 'full') ? '' : 'disabled'}>${icon('rocket', 13)} انتشار تازه</button><button class="btn sm" data-act="rels" data-id="${k.id}">انتشارها</button></div></div>`; }).join('')}</div>` : `<div class="card card-b empty">${icon('rocket', 28)}<div>هنوز کاتالوگی نساخته‌اید. «کاتالوگ تازه» را بزنید.</div></div>`);
  };
  bind(c, {
    newc: async () => {
      let tpls = [], ov = {}; try { [tpls, ov] = await Promise.all([PIPE('cat/templates'), Sync.api('/api/v3/scrape/overview')]); } catch (e) { toast(e.message, { icon: 'alert' }); return; }
      tpls = Array.isArray(tpls) ? tpls : tpls.templates || [];
      modal({ title: 'کاتالوگ تازه', body: `<div class="field"><label>عنوان</label><input class="inp" id="ct"></div><div class="field"><label>الگوی خروجی</label><select class="inp" id="cp">${tpls.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div><div class="field"><label>بانک‌های تمیز</label>${ov.banks.map((b) => `<label class="chk small"><input type="checkbox" class="cb" value="${b.id}" checked> ${esc(b.title || b.code)}</label>`).join('') || '<div class="small muted">بانک تمیزی نیست.</div>'}</div><p class="small muted">فقط محصولات تأییدشده و آماده وارد انتشار می‌شوند.</p>`,
        foot: [{ label: 'ساخت', cls: 'primary', on: async ({ body }) => { try { await PIPE('cat/catalogs', { body: { title: $('#ct', body).value.trim(), template_id: +$('#cp', body).value, selection: { bank_ids: $$('.cb', body).filter((x) => x.checked).map((x) => +x.value), statuses: ['approved'] } } }); toast('کاتالوگ ساخته شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); return false; } } }, { label: 'انصراف' }] });
    },
    rel: async (el) => { try { await PIPE(`cat/catalogs/${el.dataset.id}/release`, { body: { note: 'از رابط تازه' } }); toast('ساخت انتشار شروع شد؛ پیشرفت روی همین کارت دیده می‌شود.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    rels: async (el) => {
      let rs; try { rs = await PIPE(`cat/catalogs/${el.dataset.id}/releases`); } catch (e) { toast(e.message, { icon: 'alert' }); return; }
      rs = Array.isArray(rs) ? rs : rs.releases || [];
      drawer({ title: 'انتشارهای کاتالوگ', body: rs.length ? tableHTML([{ label: 'نسخه', r: (r) => fa(r.number) }, { label: 'وضعیت', r: (r) => `<span class="chip ${r.status === 'completed' ? 'ok' : r.status === 'failed' ? 'err' : 'info'}">${esc(r.status === 'completed' ? 'تکمیل' : r.status === 'failed' ? 'ناموفق' : 'در حال ساخت')}</span>` }, { label: 'محصول', r: (r) => fa((r.stats || {}).products ?? (r.stats || {}).count ?? 0) }, { label: 'زمان', r: (r) => fdate(tsOf(r.created_at)) }, { label: '', r: (r) => (r.status === 'completed' ? `<a class="btn sm" href="/api/cat/releases/${r.id}/download" target="_blank">${icon('download', 13)} ZIP</a>` : '') }], rs) : '<div class="small muted">هنوز انتشاری ندارد.</div>' });
    },
  });
  await draw(); live(c, draw, 5000);
}, 'products');

/* ---------- اجرای جریان کار ---------- */
const STAGE_OPTS = [['', 'همه'], ['draft', 'پیش‌نویس'], ['review', 'بازبینی'], ['ready', 'آماده'], ['live', 'منتشرشده']];
async function runDialog({ wid = null, kind = null, params = {} } = {}) {
  let flows = []; try { const r = await WF(''); flows = Array.isArray(r) ? r : r.workflows || []; } catch (e) { toast(e.message, { icon: 'alert' }); return; }
  if (kind) flows = flows.filter((w) => w.kind === kind);
  if (!flows.length) { toast('جریان کاری از این نوع تعریف نشده است.', { icon: 'alert' }); return; }
  let w = flows.find((x) => x.id === wid) || flows[0];
  const fixed = Object.keys(params).length > 0;
  const m = modal({ title: 'اجرای جریان کار', size: 'lg', body: '<div id="rd"></div>' });
  const draw = () => {
    const k = w.kind;
    $('#rd', m.body).innerHTML = `<div class="field"><label>جریان</label><select class="inp" data-ch="w">${flows.map((x) => `<option value="${esc(x.id)}" ${x.id === w.id ? 'selected' : ''}>${esc(x.n)}${x.on ? '' : ' (خاموش)'}</option>`).join('')}</select></div>`
      + (fixed ? `<div class="alert info">${icon('info', 16)}<div>اجرا روی: ${params.dataset_id ? `بانک داده‌ی خام ds-${fa(params.dataset_id)}` : params.record_ids ? `${fa(params.record_ids.length)} رکورد انتخاب‌شده` : params.bank_id ? `بانک تمیز wb-${fa(params.bank_id)}` : params.catalog_id ? 'محصولات تأییدشده (برای این کاتالوگ)' : 'رکوردهای انتخاب‌شده'}</div></div>`
        : k === 'product' ? `<div class="field"><label>لینک صفحه‌ی دسته‌بندی (استخراج تازه)</label><input class="inp ltr" id="ru" placeholder="https://…"></div><div class="grid g2"><div class="field"><label>یا شناسه‌ی بانک داده‌ی خام</label><input class="inp ltr" id="rds" placeholder="مثلاً 12"></div><div class="field"><label>سقف محصول</label><input class="inp ltr" id="rl" placeholder="همه"></div></div>`
        : k === 'vehicle' ? `<div class="field"><label>سقف خودرو</label><input class="inp ltr" id="rl" value="20"></div>`
        : `<div class="grid g2"><div class="field"><label>مرحله‌ی رکوردها</label><select class="inp" id="rs">${STAGE_OPTS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div><div class="field"><label>سقف رکورد</label><input class="inp ltr" id="rl" value="20"></div></div>`)
      + `<p class="small muted">${w.on ? '' : 'این جریان خاموش است؛ اجرای دستی ممکن است ولی محرک‌های خودکار اجرا نمی‌شوند. '}هر گام واقعاً روی داده اجرا می‌شود و تغییرها ریویژن دارند. گام «بازبینی انسانی» اجرا را تا تصمیم در «صف بازبینی» نگه می‌دارد.</p>`;
  };
  m.body.insertAdjacentHTML('beforeend', `<div class="row mt16"><button class="btn primary" data-act="run">${icon('play', 15)} اجرا</button><button class="btn" data-act="x">انصراف</button></div>`);
  bind(m.body, {
    w: (el) => { w = flows.find((x) => x.id === el.value); draw(); },
    x: () => m.close(),
    run: async (b) => {
      const body = { ...params };
      if (!fixed) {
        const v = (s) => $(s, m.body)?.value?.trim();
        if (v('#ru')) body.url = v('#ru'); if (+v('#rds')) body.dataset_id = +v('#rds'); if (+v('#rl')) body.limit = +v('#rl'); if (v('#rs')) body.stage = v('#rs');
        if (w.kind === 'product' && !body.url && !body.dataset_id) { toast('لینک یا شناسه‌ی بانک داده‌ی خام را بدهید.', { icon: 'alert' }); return; }
      }
      b.disabled = true;
      try { const r = await WF(`/${w.id}/run`, { body }); m.close(); toast('اجرا شروع شد.', { icon: 'check' }); runDrawer(r.id || r.run_id); } catch (e) { b.disabled = false; toast(e.message, { icon: 'alert' }); }
    },
  });
  draw();
}

function runDrawer(rid) {
  if (!rid) return;
  const d = drawer({ title: 'گزارش اجرای جریان', wide: true, body: '<div id="rl">' + loading + '</div>' });
  let t = null;
  const draw = async () => {
    const box = d.body && $('#rl', d.body); if (!box || !document.body.contains(box)) { clearInterval(t); return; }
    let r; try { r = await WF('/runs/' + rid); } catch (e) { box.innerHTML = errBox(e); clearInterval(t); return; }
    const s = r.stats || {};
    box.innerHTML = `<div class="row wrap gap8 mb12"><b>${esc(r.wf_name)}</b>${chipOf(RUN_ST, r.status)}<span class="chip">محرک: ${esc(r.trigger)}</span><span class="grow"></span>${['running', 'waiting', 'queued'].includes(r.status) ? `<button class="btn sm" data-act="cx">لغو اجرا</button>` : ''}</div>`
      + `<div class="grid g4 mb12">${[['رکورد', s.total], ['موفق', s.ok], ['ناموفق', s.fail], ['منتظر', s.waiting]].map(([l, v]) => `<div class="card card-b"><div class="small muted">${l}</div><b>${fa(v || 0)}</b></div>`).join('')}</div>`
      + (r.error ? errBox(r.error) : '')
      + ((r.tasks || []).filter((x) => x.status === 'open').length ? `<div class="alert warn">${icon('alert', 16)}<div>${fa(r.tasks.filter((x) => x.status === 'open').length)} وظیفه‌ی بازبینی باز است. <a href="#/p/review">صف بازبینی</a></div></div>` : '')
      + `<div class="section-title">گام‌ها</div><div class="small" style="max-height:52vh;overflow:auto">${(r.log || []).slice().reverse().map((l) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="tiny muted ltr">${new Date(l.ts).toLocaleTimeString('fa-IR')}</span>${l.n ? `<span class="chip">${esc(l.n)}</span>` : ''}${l.rec ? `<span class="tiny muted ltr">${esc(l.rec)}</span>` : ''}<span class="grow" style="color:${l.level === 'error' ? 'var(--err)' : l.level === 'warn' ? 'var(--warn)' : 'inherit'}">${esc(l.msg)}</span></div>`).join('') || '<div class="muted">هنوز گامی ثبت نشده.</div>'}</div>`;
    if (!['running', 'pending', 'queued', 'cancelling'].includes(r.status)) clearInterval(t);
  };
  bind(d.body, { cx: async () => { try { await WF(`/runs/${rid}/cancel`, { body: {} }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } } });
  draw(); t = setInterval(draw, 2000);
}

/* ---------- وظیفه‌های بازبینی جریان کار ---------- */
async function wfTasksHTML() {
  let ts = []; try { ts = await WF('/tasks'); ts = Array.isArray(ts) ? ts : ts.tasks || []; } catch (e) { return ''; }
  if (!ts.length) return '';
  return `<div class="card mb16"><div class="card-h"><b>${icon('flow', 15)} تصمیم‌های جریان کار</b><span class="chip warn">${fa(ts.length)}</span></div>${tableHTML([
    { label: 'وظیفه', r: (t) => `<b>${esc(t.title || 'بازبینی')}</b><div class="tiny muted">${esc(t.wf_id)} — اجرای ${fa(t.run_id)}</div>` },
    { label: 'رکورد', r: (t) => { let s = t.subject; try { s = JSON.parse(s); } catch (e) { /* */ } return `<span class="ltr tiny">${esc(typeof s === 'object' && s ? (s.id || s.ref || JSON.stringify(s)).toString().slice(0, 60) : String(s))}</span>`; } },
    { label: '', r: (t) => `<div class="row"><button class="btn sm primary" data-act="wtd" data-id="${t.id}" data-d="approve">${icon('check', 13)} تأیید</button><button class="btn sm" data-act="wtd" data-id="${t.id}" data-d="reject">رد</button><button class="btn sm" data-act="wtr" data-id="${t.run_id}">گزارش</button></div>` },
  ], ts)}</div>`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act="wtd"],[data-act="wtr"]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (b.dataset.act === 'wtr') { runDrawer(+b.dataset.id); return; }
  const dec = b.dataset.d;
  const note = dec === 'reject' ? (window.prompt('دلیل رد (اختیاری):') ?? null) : '';
  if (note === null) return;
  try { await WF('/tasks/' + b.dataset.id, { body: { decision: dec, note } }); toast(dec === 'approve' ? 'تأیید شد؛ اجرا ادامه می‌یابد.' : 'رد شد.', { icon: 'check' }); render(); } catch (er) { toast(er.message, { icon: 'alert' }); }
}, true);
window.wfTasksHTML = wfTasksHTML; window.runDialog = runDialog; window.runDrawer = runDrawer;

/* ---------- استخراج تازه از کارت اسکرپر (منابع و ورود داده) ---------- */
async function scrapeDialog(srcId) {
  const sid = +String(srcId || '').replace(/^src/, '') || undefined;
  const src = (DB.sources || []).find((s) => s.id === srcId);
  let flows = []; try { const r = await WF(''); flows = (Array.isArray(r) ? r : []).filter((w) => w.kind === 'product'); } catch (e) { /* ماژول جریان خاموش */ }
  modal({ title: `استخراج تازه${src ? ' — ' + esc(src.n) : ''}`, body: `<div class="field"><label>لینک صفحه‌ی دسته‌بندی</label><input class="inp ltr" id="su" placeholder="https://${esc(src?.dom || 'example.com')}/..."></div><div class="grid g2"><div class="field"><label>سقف محصول</label><input class="inp ltr" id="sl" placeholder="همه"></div><div class="field"><label>برچسب دسته</label><input class="inp" id="sb"></div></div><div class="field"><label>پس از استخراج</label><select class="inp" id="sw"><option value="">فقط بانک داده‌ی خام</option>${flows.map((w) => `<option value="${esc(w.id)}">اجرای جریان «${esc(w.n)}»</option>`).join('')}</select></div><p class="small muted">درخواست‌ها با سیاست ضدمسدودی (سقف هم‌زمانی هر دامنه، تأخیر، robots) فرستاده می‌شوند.</p>`,
    foot: [{ label: 'شروع استخراج', cls: 'primary', on: async ({ body }) => {
      const url = $('#su', body).value.trim(); if (!url) { toast('لینک را وارد کنید.', { icon: 'alert' }); return false; }
      const lim = +$('#sl', body).value || undefined, wf = $('#sw', body).value;
      try {
        if (wf) { const r = await WF(`/${wf}/run`, { body: { url, source_id: sid, limit: lim } }); runDrawer(r.id); }
        else { const d = await Sync.api('/api/v3/scrape/start', { body: { url, source_id: sid, limit: lim, category_label: $('#sb', body).value.trim() } }); toast('استخراج شروع شد.', { icon: 'check' }); go('#/p/datasets/ds-' + d.id); }
      } catch (e) { toast(e.message, { icon: 'alert' }); }
    } }, { label: 'انصراف' }] });
}
window.scrapeDialog = scrapeDialog;

/* صف بازبینی: وظیفه‌های باز جریان‌های کار بالای همان صف پروتوتایپ */
const withTasks = (fn) => async (c, ...a) => {
  await fn(c, ...a);
  const h = await wfTasksHTML(); if (!h || !document.body.contains(c)) return;
  const at = c.querySelector('.card'); if (at) at.insertAdjacentHTML('beforebegin', h); else c.insertAdjacentHTML('beforeend', h);
};
{
  const r1 = App.routes.find((r) => String(r.re) === String(/^#\/review$/));
  const r2 = App.routes.find((r) => String(r.re) === String(/^#\/p\/review$/));
  if (r1) r1.fn = withTasks(r1.fn); if (r2) r2.fn = withTasks(r2.fn);
}
