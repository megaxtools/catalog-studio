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

proute(/^#\/p\/datasets\/ds-(\d+)(?:\/(\w+))?$/, async (c, id, t0) => {
  // بانک داده‌ی خام واقعی با همان چیدمان پروتوتایپ: کارت سرصفحه، پنج زبانه و کشوی هر ردیف
  let tab = t0 || 'items', page = 1, st = '', q = '', d = null, banks = [];
  const ORIG = { scraped: 'extract', auto: 'auto', constant: 'fixed', mapping: 'map', ref: 'ref', ai: 'ai', manual: 'manual' };
  const origChip = (col, flag) => { if (flag === 'edited') return '<span class="chip warn">ویرایش‌شده</span>'; if (flag === 'ai') return '<span class="chip ai">AI</span>'; const o = RB_ORIG[ORIG[col.kind]] || ['دستی', '#71717A']; return `<span class="chip" style="color:${o[1]}">${o[0]}</span>`; };
  const shortV = (v) => (v == null || v === '' ? '<span class="faint">—</span>' : typeof v === 'object' ? `<span class="ltr tiny">${esc(JSON.stringify(v).slice(0, 140))}</span>` : esc(String(v).slice(0, 220)));
  const head = () => {
    const k = dsCounts(d), running = ['running', 'pending'].includes(d.status), wb = banks.find((b) => (b.dataset_ids || []).includes(+id));
    return productSubnav('ds') + pageHead({ crumb: ['محصولات', ['بانک‌های داده‌ی خام', '#/p/datasets']], title: 'بانک داده',
      acts: `${running ? `<button class="btn" data-act="do" data-a="pause">${icon('pause', 15)} توقف موقت</button><button class="btn" data-act="do" data-a="stop">توقف</button>` : d.status === 'paused' ? `<button class="btn" data-act="do" data-a="resume">${icon('play', 15)} ادامه</button>` : ''}${k.failed ? `<button class="btn" data-act="do" data-a="retry-failed">${icon('refresh', 15)} تلاش دوباره‌ی خطاها</button>` : ''}<button class="btn" data-act="wf">${icon('flow', 15)} اجرای جریان کار</button>${wb ? `<a class="btn" href="#/p/clean/wb-${wb.id}">${icon('inbox', 16)} بانک تمیز ${esc(wb.code || '')}</a>` : ''}<button class="btn primary" data-act="bank" ${running || !canP('products') ? 'disabled' : ''}>${icon('inbox', 16)} ساخت بانک تمیز</button>` })
      + `<div class="card card-b mb12"><div class="row gap12"><span class="avatar" style="width:44px;height:44px;background:var(--brand-soft);color:var(--brand);font-weight:800;display:grid;place-items:center;border-radius:12px">${esc((d.source_name || 'م')[0])}</span><div class="grow"><div class="row wrap gap8"><b style="font-size:16px">${esc(d.source_name || 'منبع')} • ${esc(d.title || d.category_label || d.code)} • ${fa(k.total)} محصول • ${fdate(tsOf(d.created_at))}</b>${chipOf(DS_ST, running ? 'running' : d.status)}</div><div class="row wrap gap8 mt8"><span class="chip ltr">${esc(d.code || 'ds-' + id)}</span>${d.category_url ? `<a class="chip ltr" href="${esc(d.category_url)}" target="_blank" rel="noopener">${icon('globe', 11)} ${esc(d.category_url.slice(0, 70))}</a>` : ''}<span class="chip">${icon('file', 11)} اسکیما: ${esc(d.schema?.name || d.schema_name || '—')}</span><span class="chip ok">${fa(k.done)} استخراج‌شده</span>${k.failed ? `<span class="chip err">${fa(k.failed)} خطا</span>` : ''}</div>${d.step ? `<div class="small muted mt8">${esc(d.step)}</div>` : ''}</div></div></div>`
      + tabsHTML([['items', 'محصولات', k.total], ['log', 'گزارش اجرا'], ['err', 'خطاها و تصمیم‌ها', k.failed], ['out', 'پیش‌نمایش خروجی'], ['cfg', 'تنظیمات اجرا']], tab) + '<div id="dv"></div>';
  };
  const draw = async () => {
    try { [d, banks] = await Promise.all([PIPE('datasets/' + id), Sync.api('/api/v3/scrape/overview').then((o) => o.banks)]); } catch (e) { c.innerHTML = productSubnav('ds') + errBox(e); return; }
    c.innerHTML = head();
    const V = $('#dv', c);
    if (tab === 'items') {
      let it; try { it = await Sync.api(`/api/v3/pipe/datasets/${id}/items?page=${page}&size=50${st ? '&status=' + st : ''}${q ? '&q=' + encodeURIComponent(q) : ''}`); } catch (e) { it = { items: [], total: 0 }; }
      V.innerHTML = `<div class="card"><div class="toolbar">${seg([['', 'همه'], ['done', 'کامل'], ['partial', 'ناقص'], ['queued', 'در صف'], ['failed', 'خطا']], st, 'st')}<input class="inp sm" style="width:260px" placeholder="جست‌وجو در عنوان، برند، لینک…" id="dq" value="${esc(q)}"><span class="grow"></span><span class="small muted">${fa(it.total)} ردیف</span></div>${tableHTML([
        { label: '#', w: '40px', r: (x) => fa(x.seq || '') },
        { label: '', w: '60px', r: (x) => `<span class="thumb" style="width:48px;height:48px;background:#fff">${/^(https?:|\/)/.test(x.image || '') ? `<img src="${esc(x.image)}" alt="" style="width:100%;height:100%;object-fit:contain" referrerpolicy="no-referrer">` : icon('image', 18)}</span>` },
        { label: 'عنوان محصول', r: (x) => `<a data-act="open" data-id="${x.id}" style="cursor:pointer"><b>${esc(x.title || '—')}</b></a><div class="tiny muted ltr ellipsis" style="text-align:right;max-width:520px">${esc(x.url)}</div>${x.error ? `<div class="tiny" style="color:var(--err)">${esc(x.error)}</div>` : ''}` },
        { label: 'برند', r: (x) => esc(x.brand || '—') }, { label: 'مشخصات', r: (x) => fa(x.specs_count || 0) + ' ویژگی' }, { label: 'تصویر', r: (x) => fa((x.image ? 1 : 0) + (x.gallery_count || 0)) },
        { label: 'وضعیت', r: (x) => chipOf(IT_ST, x.status) + (x.has_ai ? ' <span class="chip ai">AI</span>' : '') },
        { label: 'تکمیل دستی', r: (x) => (x.has_overrides || x.has_manual ? '<span class="chip warn">دارد</span>' : '<span class="faint">—</span>') },
      ], it.items, { empty: 'ردیفی نیست' })}${it.total > 50 ? `<div class="row card-b"><button class="btn sm" data-act="pg" data-d="-1" ${page < 2 ? 'disabled' : ''}>قبلی</button><span class="small muted">صفحه‌ی ${fa(page)} از ${fa(Math.ceil(it.total / 50))}</span><button class="btn sm" data-act="pg" data-d="1" ${page * 50 >= it.total ? 'disabled' : ''}>بعدی</button></div>` : ''}</div>`;
      $('#dq', V).addEventListener('keydown', (e) => { if (e.key === 'Enter') { q = e.target.value.trim(); page = 1; draw(); } });
    } else if (tab === 'log') {
      let logs = []; try { logs = await PIPE(`datasets/${id}/logs`); } catch (e) { /* */ }
      V.innerHTML = `<div class="card card-b logbox">${logs.map((l) => `<div class="lg ${l.level === 'error' ? 'err' : l.level === 'success' ? 'ok' : l.level === 'warning' ? 'warn' : 'info'}"><span class="tiny muted ltr">${esc((l.ts || '').slice(11, 19))}</span><span class="grow">${esc(l.message || l.msg || '')}</span></div>`).join('') || '<div class="small muted">گزارشی ثبت نشده است.</div>'}</div>`;
    } else if (tab === 'err') {
      let fails = { items: [] }, inc = [];
      try { [fails, inc] = await Promise.all([Sync.api(`/api/v3/pipe/datasets/${id}/items?status=failed,partial&size=100`), PIPE(`datasets/${id}/incidents`)]); } catch (e) { /* */ }
      V.innerHTML = `${inc.length ? `<div class="card mb12">${tableHTML([{ label: 'رخداد', r: (x) => `<b class="small">${esc(x.title || x.kind || '')}</b><div class="tiny muted">${esc(x.message || x.detail || '')}</div>` }, { label: 'وضعیت', r: (x) => `<span class="chip ${x.status === 'open' ? 'err' : ''}">${x.status === 'open' ? 'باز' : 'بسته'}</span>` }, { label: 'زمان', r: (x) => fdate(tsOf(x.created_at)) }], inc)}</div>` : ''}<div class="card">${tableHTML([{ label: 'ردیف', r: (x) => `<a data-act="open" data-id="${x.id}" style="cursor:pointer"><b>${esc(x.title || x.url)}</b></a>` }, { label: 'مشکل', r: (x) => `<span class="chip ${x.status === 'failed' ? 'err' : 'warn'}">${esc(x.error || (x.missing || []).join('، ') || IT_ST[x.status]?.[0] || x.status)}</span>` }, { label: '', r: (x) => `<button class="btn xs" data-act="rescrape" data-id="${x.id}">${icon('refresh', 12)} استخراج دوباره</button>` }], fails.items || [], { empty: 'خطا یا تصمیم بازی نیست' })}</div>`;
    } else if (tab === 'out') {
      let pv = null; try { pv = await PIPE(`datasets/${id}/preview`, { body: {} }); } catch (e) { V.innerHTML = errBox(e); return; }
      const hs = pv.headers || [];
      V.innerHTML = `${(pv.warnings || []).map((w) => `<div class="alert warn mb8">${icon('alert', 15)}<div>${esc(w)}</div></div>`).join('')}<div class="card"><div class="card-h"><h3>پیش‌نمایش خروجی با اسکیمای «${esc(d.schema?.name || '')}»</h3><span class="sub">${fa((pv.rows || []).length)} ردیف نخست؛ خروجی نهایی از «کاتالوگ‌ها و انتشارها» ساخته می‌شود</span></div><div style="overflow:auto">${tableHTML(hs.map((h, i) => ({ label: `<span class="ltr">${esc(h.label || h.key || h)}</span>`, r: (row) => shortV(Array.isArray(row) ? row[i] : row[h.key || h]) })), pv.rows || [], { empty: 'هنوز ردیف کاملی نیست' })}</div></div>`;
    } else {
      const o = d.options || {}, pol = d.policies || {};
      V.innerHTML = `<div class="grid g2"><div class="card card-b"><div class="section-title" style="margin-top:0">اجرا</div><div class="kv small"><div>منبع</div><div>${esc(d.source_name || '—')}</div><div>لینک دسته</div><div class="ltr" style="text-align:right">${esc(d.category_url || '—')}</div><div>اسکیما</div><div>${esc(d.schema?.name || '—')}</div><div>سقف محصول</div><div>${d.item_limit ? fa(d.item_limit) : 'همه'}</div><div>تکراری‌ها</div><div>${esc(o.duplicates || 'skip')}</div><div>ساخته‌شده</div><div>${fdate(tsOf(d.created_at))}</div><div>پایان</div><div>${d.finished_at ? fdate(tsOf(d.finished_at)) : '—'}</div></div></div><div class="card card-b"><div class="section-title" style="margin-top:0">سیاست‌ها</div><pre class="code" style="min-height:0;font-size:11px">${esc(JSON.stringify(pol, null, 1))}</pre></div></div>`;
    }
  };
  const open = async (iid) => {
    let it; try { it = await PIPE('items/' + iid); } catch (e) { toast(e.message, { icon: 'alert' }); return; }
    const cols = (it.schema?.columns || []).filter((col) => col.include !== false);
    const imgs = [it.data?.featured_image, ...(it.data?.gallery || [])].filter((u) => /^(https?:|\/)/.test(u || ''));
    const body = document.createElement('div');
    body.innerHTML = `<div class="row mb12"><b>${esc(it.data?.title || it.url)}</b></div><div class="section-title" style="margin-top:0">${icon('image', 14)} تصاویر <span class="tiny muted">${fa(imgs.length)} تصویر</span></div><div class="row gap8 wrap">${imgs.slice(0, 12).map((u) => `<a class="thumb" style="width:84px;height:84px;background:#fff" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" style="width:100%;height:100%;object-fit:contain" referrerpolicy="no-referrer"></a>`).join('') || '<span class="small muted">تصویری ندارد</span>'}</div>
      <div class="section-title">${icon('columns', 14)} فیلدها <span class="tiny muted">مقدار نهایی هر ستون اسکیما؛ ویرایش در لایه‌ی «تکمیل دستی» ثبت می‌شود و داده‌ی خام دست نمی‌خورد</span></div>
      ${cols.map((col) => { const pv = it.preview?.[col.key] || {}; const v = pv.value; const simple = v == null || typeof v !== 'object'; return `<div class="field" data-k="${esc(col.key)}"><label class="row"><span>${esc(col.label || col.key)} <span class="tiny muted ltr">${esc(col.key)}</span></span>${origChip(col, pv.flag)}${pv.flag === 'missing' ? '<span class="chip err">خالی</span>' : ''}</label>${simple ? `<input class="inp ${['auto', 'mapping', 'constant'].includes(col.kind) ? 'ltr' : ''}" data-ov="${esc(col.key)}" value="${esc(v ?? '')}">` : `<textarea class="inp ltr" rows="3" data-ovj="${esc(col.key)}">${esc(JSON.stringify(v, null, 1))}</textarea>`}</div>`; }).join('')}
      <div class="section-title">${icon('db', 14)} داده‌ی خام (تغییرناپذیر)</div><pre class="code" style="max-height:260px;overflow:auto;font-size:11px">${esc(JSON.stringify(it.data, null, 1))}</pre>`;
    const dr = drawer({ title: esc(String(it.data?.title || it.url).slice(0, 60)), wide: true, body,
      foot: `<a class="btn" href="${esc(it.url || '#')}" target="_blank" rel="noopener">${icon('globe', 14)} صفحه‌ی منبع</a><button class="btn" data-act="rs">${icon('refresh', 14)} استخراج دوباره</button><span class="grow"></span><button class="btn primary" data-act="dsave" ${canP('sources') ? '' : 'disabled'}>ذخیره</button>` });
    bind(dr.el, {
      rs: async () => { try { await PIPE(`items/${iid}/rescrape`, { body: {} }); toast('استخراج دوباره انجام شد.', { icon: 'check' }); closeDrawer(); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
      dsave: async () => {
        const ov = { ...(it.overrides || {}) }; let n = 0;
        try {
          $$('[data-ov]', body).forEach((el) => { const k = el.dataset.ov, cur = it.preview?.[k]?.value ?? ''; if (String(el.value) !== String(cur)) { ov[k] = el.value; n++; } });
          $$('[data-ovj]', body).forEach((el) => { const k = el.dataset.ovj; const v = el.value.trim() ? JSON.parse(el.value) : null; if (JSON.stringify(v) !== JSON.stringify(it.preview?.[k]?.value ?? null)) { ov[k] = v; n++; } });
        } catch (e) { toast('JSON یکی از فیلدها معتبر نیست.', { icon: 'alert' }); return; }
        if (!n) { toast('تغییری نبود.'); return; }
        try { await PIPE('items/' + iid, { method: 'PUT', body: { overrides: ov } }); toast(`ذخیره شد (${fa(n)} فیلد)؛ داده‌ی خام دست‌نخورده ماند.`, { icon: 'check' }); closeDrawer(); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); }
      },
    });
  };
  bind(c, {
    tab: (el) => { tab = el.dataset.v; history.replaceState(null, '', `#/p/datasets/ds-${id}/${tab}`); draw(); },
    st: (el) => { st = el.dataset.v; page = 1; draw(); }, pg: (el) => { page += +el.dataset.d; draw(); },
    open: (el) => open(+el.dataset.id),
    rescrape: async (el) => { el.disabled = true; try { await PIPE(`items/${el.dataset.id}/rescrape`, { body: {} }); toast('استخراج دوباره انجام شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); el.disabled = false; } },
    do: async (el) => { try { await PIPE(`datasets/${id}/do/${el.dataset.a}`, { body: {} }); toast('انجام شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    bank: async () => {
      modal({ title: 'ساخت بانک تمیز', body: `<div class="field"><label>عنوان بانک تمیز</label><input class="inp" id="bt" value="بانک تمیز ${esc(d.title || 'ds-' + id)}"></div><label class="chk small"><input type="checkbox" id="br" checked> حذف پس‌زمینه و تراز تصاویر</label><p class="small muted">محصولات بانک خام با اسکیما و قواعد به بانک تمیز منتقل می‌شوند؛ داده‌ی خام دست‌نخورده می‌ماند.</p>`,
        foot: [{ label: 'ساخت', cls: 'primary', on: async ({ body }) => { try { const b = await PIPE('wb/banks', { body: { dataset_ids: [+id], title: $('#bt', body).value, rembg: $('#br', body).checked } }); toast('بانک تمیز ساخته شد و ورود محصولات شروع شد.', { icon: 'check' }); go('#/p/clean/wb-' + b.id); } catch (e) { toast(e.message, { icon: 'alert' }); return false; } } }, { label: 'انصراف' }] });
    },
    wf: () => runDialog({ kind: 'product', params: { dataset_id: +id } }),
  });
  await draw(); live(c, () => { if (tab === 'items' || tab === 'log') draw(); }, 6000);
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
const REL_ST = { completed: ['تکمیل', 'ok'], failed: ['ناموفق', 'err'], running: ['در حال ساخت', 'info'], pending: ['در صف', ''] };
const relChip = (r) => chipOf(REL_ST, r.status);
const relLink = (r, label) => `<a href="#/p/releases/rel-${r.id}">${label || 'نسخه‌ی ' + fa(r.number)}</a>`;
async function newCatalogDialog(after) {
  let tpls = [], ov = {}; try { [tpls, ov] = await Promise.all([PIPE('cat/templates'), Sync.api('/api/v3/scrape/overview')]); } catch (e) { toast(e.message, { icon: 'alert' }); return; }
  tpls = Array.isArray(tpls) ? tpls : tpls.templates || [];
  modal({ title: 'کاتالوگ تازه', body: `<div class="field"><label>عنوان</label><input class="inp" id="ct"></div><div class="field"><label>الگوی خروجی</label><select class="inp" id="cp">${tpls.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div><div class="field"><label>بانک‌های تمیز</label>${ov.banks.map((b) => `<label class="chk small"><input type="checkbox" class="cb" value="${b.id}" checked> ${esc(b.title || b.code)}</label>`).join('') || '<div class="small muted">بانک تمیزی نیست.</div>'}</div><p class="small muted">فقط محصولات تأییدشده، آماده و «فعال» وارد انتشار می‌شوند.</p>`,
    foot: [{ label: 'ساخت', cls: 'primary', on: async ({ body }) => { try { const k = await PIPE('cat/catalogs', { body: { title: $('#ct', body).value.trim(), template_id: +$('#cp', body).value, selection: { bank_ids: $$('.cb', body).filter((x) => x.checked).map((x) => +x.value), statuses: ['approved'] } } }); toast('کاتالوگ ساخته شد.', { icon: 'check' }); after ? after(k) : go('#/p/catalogs/cat-' + k.id); } catch (e) { toast(e.message, { icon: 'alert' }); return false; } } }, { label: 'انصراف' }] });
}
const startRelease = async (cid, after) => { try { await PIPE(`cat/catalogs/${cid}/release`, { body: { note: 'از رابط تازه' } }); toast('ساخت انتشار شروع شد؛ پیشرفت همین‌جا دیده می‌شود.', { icon: 'check' }); after && after(); } catch (e) { toast(e.message, { icon: 'alert' }); } };

proute(/^#\/p\/catalogs$/, async (c) => {
  const head = productSubnav('cats') + pageHead({ crumb: ['محصولات', 'کاتالوگ محصولات'], title: 'کاتالوگ‌ها و انتشارها', sub: 'هر کاتالوگ مجموعه‌ای از محصولات بانک‌های تمیز با یک الگوی خروجی است. انتشار تغییرناپذیر است و نسبت به انتشار قبل diff دارد.', acts: `<button class="btn primary" data-act="newc" ${canP('products') ? '' : 'disabled'}>${icon('plus', 16)} کاتالوگ تازه</button>` });
  const draw = async () => {
    let ov, rels = {}; try { ov = await Sync.api('/api/v3/scrape/overview'); } catch (e) { c.innerHTML = head + errBox(e); return; }
    await Promise.all(ov.catalogs.map(async (k) => { try { rels[k.id] = await PIPE(`cat/catalogs/${k.id}/releases`); } catch (e) { rels[k.id] = []; } }));
    c.innerHTML = head + (ov.catalogs.length ? `<div class="grid g2">${ov.catalogs.map((k) => { const rs = rels[k.id] || []; return `<div class="card card-b"><div class="row"><a href="#/p/catalogs/cat-${k.id}"><b>${esc(k.title)}</b></a><span class="grow"></span><span class="chip ltr">${esc(k.slug || 'cat-' + k.id)}</span></div><div class="small muted mt8">${esc(k.description || '')}</div><div class="row wrap gap8 mt12"><span class="chip brand">الگو: ${esc(k.template?.name || '—')}</span><span class="chip">${fa(k.releases || 0)} انتشار</span><span class="chip">${esc(k.state_label || '')}</span></div><div class="section-title">انتشارها</div>${rs.length ? rs.slice(0, 5).map((r) => `<div class="row small"><span class="chip brand">${relLink(r, 'r' + fa(r.number))}</span><span class="grow">${fa(r.stats?.products ?? 0)} محصول ${relChip(r)}</span><span class="muted">${fdate(tsOf(r.created_at))}</span>${r.files?.zip ? `<a class="btn xs" href="/api/cat/releases/${r.id}/download">${icon('download', 12)} ZIP</a>` : ''}</div>`).join('') : '<div class="small muted">هنوز منتشر نشده</div>'}<div class="row mt12"><a class="btn sm" href="#/p/catalogs/cat-${k.id}">${icon('eye', 13)} جزئیات</a><button class="btn sm primary" data-act="rel" data-id="${k.id}" ${canP('products', 'full') ? '' : 'disabled'}>${icon('rocket', 13)} انتشار تازه</button></div></div>`; }).join('')}</div>` : `<div class="card card-b empty">${icon('rocket', 28)}<div>هنوز کاتالوگی نساخته‌اید. «کاتالوگ تازه» را بزنید.</div></div>`);
  };
  bind(c, { newc: () => newCatalogDialog(), rel: (el) => startRelease(el.dataset.id, draw) });
  await draw(); live(c, draw, 6000);
}, 'products');

proute(/^#\/p\/catalogs\/cat-(\d+)$/, async (c, cid) => {
  const draw = async () => {
    let k, rs, pv; try { [k, rs, pv] = await Promise.all([PIPE('cat/catalogs/' + cid), PIPE(`cat/catalogs/${cid}/releases`), PIPE(`cat/catalogs/${cid}/preview`).catch(() => null)]); } catch (e) { c.innerHTML = productSubnav('cats') + errBox(e); return; }
    const sel = k.selection || {};
    c.innerHTML = productSubnav('cats') + pageHead({ crumb: ['محصولات', ['کاتالوگ‌ها و انتشارها', '#/p/catalogs']], title: esc(k.title), sub: `<span class="ltr">${esc(k.slug)}</span> • الگو: ${esc(k.template?.name || '—')}`,
      acts: `<button class="btn primary" data-act="rel" ${canP('products', 'full') ? '' : 'disabled'}>${icon('rocket', 16)} انتشار تازه</button>` })
      + `<div class="grid g4 mb12">${[['محصول در انتشار بعدی', pv?.count], ['کنار گذاشته', pv?.skipped_count], ['انتشار', rs.length], ['آخرین', rs[0] ? 'r' + fa(rs[0].number) : '—']].map(([l, v]) => `<div class="card card-b"><div class="small muted">${l}</div><b style="font-size:18px">${typeof v === 'number' ? fa(v) : v ?? '—'}</b></div>`).join('')}</div>`
      + `<div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start"><div class="col"><div class="card"><div class="card-h"><h3>انتشارها</h3></div>${tableHTML([
        { label: 'نسخه', r: (r) => `<b>${relLink(r)}</b>` }, { label: 'وضعیت', r: (r) => relChip(r) + (r.status === 'running' ? ` <span class="tiny muted">${esc(r.step || '')}</span>` : '') },
        { label: 'محصول', r: (r) => fa(r.stats?.products ?? 0) }, { label: 'تغییر', r: (r) => r.stats ? `<span class="tiny">+${fa(r.stats.added || 0)} −${fa(r.stats.removed || 0)} ~${fa(r.stats.changed || 0)}</span>` : '' },
        { label: 'زمان', r: (r) => fdate(tsOf(r.created_at)) }, { label: '', r: (r) => (r.files?.zip ? `<a class="btn xs" href="/api/cat/releases/${r.id}/download">${icon('download', 12)} ZIP</a>` : '') },
      ], rs, { empty: 'هنوز منتشر نشده' })}</div>
      ${pv && pv.skipped?.length ? `<div class="card"><div class="card-h"><h3>کنار گذاشته در انتشار بعدی</h3><span class="sub">${fa(pv.skipped_count)} محصول</span></div>${tableHTML([{ label: 'محصول', r: (x) => `<a href="#/p/product/${x.id}">${esc(x.title)}</a>` }, { label: 'دلیل', r: (x) => `<span class="small">${esc(x.why)}</span>` }], pv.skipped.slice(0, 100))}</div>` : ''}</div>
      <div class="col"><div class="card card-b"><div class="section-title" style="margin-top:0">انتخاب محصولات</div><div class="kv small"><div>بانک‌ها</div><div>${(sel.bank_ids || []).map((b) => `<a href="#/p/clean/wb-${b}">wb-${fa(b)}</a>`).join('، ') || 'همه'}</div><div>وضعیت بازبینی</div><div>${esc((sel.statuses || []).join('، '))}</div><div>کمینه‌ی کیفیت</div><div>${sel.min_quality ?? 'پیش‌فرض'}</div><div>فقط آماده‌ها</div><div>${sel.require_ready === false ? 'خیر' : 'بله'}</div></div></div>
      ${pv?.sample?.length ? `<div class="card card-b"><div class="section-title" style="margin-top:0">نمونه‌ی محصولات</div>${pv.sample.slice(0, 12).map((x) => `<div class="small"><a href="#/p/product/${x.id}">${esc(x.title)}</a></div>`).join('')}</div>` : ''}</div></div>`;
  };
  bind(c, { rel: () => startRelease(cid, draw) });
  await draw(); live(c, draw, 5000);
}, 'products');

proute(/^#\/p\/releases\/rel-(\d+)(?:\/(\w+))?$/, async (c, rid, t0) => {
  let tab = t0 || 'files', q = '';
  const draw = async () => {
    let r; try { r = await PIPE('cat/releases/' + rid); } catch (e) { c.innerHTML = productSubnav('cats') + errBox(e); return; }
    const files = r.files?.list || [], st = r.stats || {}, df = r.diff || {};
    c.innerHTML = productSubnav('cats') + pageHead({ crumb: ['محصولات', ['کاتالوگ‌ها و انتشارها', '#/p/catalogs'], [esc(r.catalog_title || 'کاتالوگ'), '#/p/catalogs/cat-' + r.catalog_id]], title: `انتشار ${fa(r.number)}`,
      sub: `${relChip(r)} ${r.note ? esc(r.note) + ' • ' : ''}${fdate(tsOf(r.created_at))}`, acts: r.files?.zip ? `<a class="btn primary" href="/api/cat/releases/${rid}/download">${icon('download', 16)} دانلود ZIP</a>` : '' })
      + `<div class="grid g4 mb12">${[['محصول', st.products], ['فایل', st.files], ['تصویر', st.images], ['تغییر نسبت به قبل', `+${fa(st.added || 0)} −${fa(st.removed || 0)} ~${fa(st.changed || 0)}`]].map(([l, v]) => `<div class="card card-b"><div class="small muted">${l}</div><b style="font-size:18px">${typeof v === 'number' ? fa(v) : v ?? '—'}</b></div>`).join('')}</div>`
      + tabsHTML([['files', 'فایل‌ها', files.length], ['items', 'محصولات', st.products], ['diff', 'تفاوت با انتشار قبل'], ['skip', 'کنار گذاشته', st.skipped]], tab) + '<div id="rv"></div>';
    const V = $('#rv', c);
    if (r.status === 'running' || r.status === 'pending') { V.innerHTML = `<div class="card card-b">${esc(r.step || 'در حال ساخت…')} ${fa(r.progress_done || 0)} از ${fa(r.progress_total || 0)}</div>`; return; }
    if (tab === 'files') V.innerHTML = `<div class="card">${tableHTML([{ label: 'مسیر', r: (f) => `<span class="ltr small">${esc(f.path)}</span>` }, { label: 'نوع', r: (f) => `<span class="chip">${esc(f.kind || '')}</span>` }, { label: 'اندازه', r: (f) => `<span class="small">${f.rows != null ? fa(f.rows) + ' ردیف، ' : ''}${fa(Math.max(1, Math.round((f.size || 0) / 1024)))} KB</span>` }, { label: '', r: (f) => `<a class="btn xs" href="/api/cat/releases/${rid}/download?path=${encodeURIComponent(f.path)}" target="_blank">${icon('download', 12)}</a>` }], files.filter((f) => f.kind !== 'image').concat(files.filter((f) => f.kind === 'image').slice(0, 60)), { empty: 'فایلی نیست' })}</div>`;
    else if (tab === 'items') {
      let it = { rows: [] }; try { it = await Sync.api(`/api/v3/pipe/cat/releases/${rid}/items?size=200${q ? '&q=' + encodeURIComponent(q) : ''}`); } catch (e) { /* */ }
      V.innerHTML = `<div class="card"><div class="toolbar"><input class="inp sm" style="width:260px" id="rq" placeholder="جست‌وجو…" value="${esc(q)}"><span class="grow"></span><span class="small muted">${fa(it.total || it.rows.length)} محصول</span></div>${tableHTML([{ label: 'محصول', r: (x) => (x.product_id ? `<a href="#/p/product/${x.product_id}"><b>${esc(x.title)}</b></a>` : `<b>${esc(x.title)}</b>`) + `<div class="tiny muted ltr" style="text-align:right">${esc(x.uid)}</div>` }, { label: 'نسخه‌ی محصول', r: (x) => fa(x.product_rev || 0) }], it.rows)}</div>`;
      $('#rq', V).addEventListener('keydown', (e) => { if (e.key === 'Enter') { q = e.target.value.trim(); draw(); } });
    } else if (tab === 'diff') {
      const blk = (t, xs, cls) => `<div class="card card-b"><div class="row"><b>${t}</b><span class="chip ${cls}">${fa((xs || []).length)}</span></div>${(xs || []).slice(0, 100).map((x) => `<div class="small mt8">${esc(typeof x === 'object' ? (x.title || x.uid || JSON.stringify(x)) : x)}</div>`).join('') || '<div class="small muted mt8">—</div>'}</div>`;
      V.innerHTML = `<div class="small muted mb12">${df.previous ? `نسبت به انتشار ${fa(df.previous)}` : 'نخستین انتشار این کاتالوگ است.'}</div><div class="grid g3">${blk('افزوده', df.added, 'ok')}${blk('حذف‌شده', df.removed, 'err')}${blk('تغییرکرده', df.changed, 'warn')}</div>`;
    } else V.innerHTML = `<div class="card">${tableHTML([{ label: 'محصول', r: (x) => `<a href="#/p/product/${x.id}">${esc(x.title)}</a>` }, { label: 'دلیل', r: (x) => `<span class="small">${esc(x.why)}</span>` }], r.snapshot?.skipped || [], { empty: 'محصولی کنار گذاشته نشد' })}</div>`;
  };
  bind(c, { tab: (el) => { tab = el.dataset.v; history.replaceState(null, '', `#/p/releases/rel-${rid}/${tab}`); draw(); } });
  await draw(); live(c, draw, 5000);
}, 'products');

proute(/^#\/p\/outputs$/, async (c) => {
  const head = productSubnav('out') + pageHead({ crumb: ['محصولات', 'کاتالوگ محصولات'], title: 'خروجی‌ها', sub: 'بسته‌های خروجی همه‌ی انتشارهای کاتالوگ محصولات: فایل‌های JSON، CSV و Excel، پوشه‌ی تصاویر بدون پس‌زمینه و ترازشده به ازای هر اسلاگ و یک ZIP. هر بسته تغییرناپذیر است.' });
  let ov; try { ov = await Sync.api('/api/v3/scrape/overview'); } catch (e) { c.innerHTML = head + errBox(e); return; }
  const all = [];
  await Promise.all(ov.catalogs.map(async (k) => { try { (await PIPE(`cat/catalogs/${k.id}/releases`)).forEach((r) => all.push({ ...r, cat: k })); } catch (e) { /* */ } }));
  all.sort((a, b) => tsOf(b.created_at) - tsOf(a.created_at));
  const kinds = (r) => [...new Set((r.files?.list || []).map((f) => (f.path.split('.').pop() || '').toUpperCase()).filter((x) => ['JSON', 'CSV', 'XLSX'].includes(x)))];
  c.innerHTML = head + `<div class="card">${tableHTML([
    { label: 'بسته', r: (r) => `<a href="#/p/releases/rel-${r.id}"><b class="ltr">${esc((r.files?.root || '').split(/[\\/]/).pop() || r.cat.slug + '-r' + r.number)}</b></a>` },
    { label: 'کاتالوگ', r: (r) => `<a href="#/p/catalogs/cat-${r.cat.id}">${esc(r.cat.title)}</a>` }, { label: 'ردیف', num: true, r: (r) => fa(r.stats?.products ?? 0) }, { label: 'تصویر', num: true, r: (r) => fa(r.stats?.images ?? 0) },
    { label: 'زمان', r: (r) => fdate(tsOf(r.created_at)) }, { label: 'وضعیت', r: (r) => relChip(r) },
    { label: '', r: (r) => `${r.files?.zip ? `<a class="btn xs" href="/api/cat/releases/${r.id}/download">${icon('download', 12)} ZIP</a> ` : ''}${kinds(r).map((x) => `<span class="chip">${x}</span>`).join(' ')}` },
  ], all, { empty: 'هنوز بسته‌ی خروجی‌ای ساخته نشده؛ از «کاتالوگ‌ها و انتشارها» انتشار بسازید.' })}</div>`;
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

/* ---------- شمار صف بازبینی و تکراری‌ها در زیرمنوی محصولات (از سرور) ---------- */
window.PCOUNTS = window.PCOUNTS || { review: 0, dupes: 0, at: 0 };
async function refreshPCounts(force) {
  if (!force && Date.now() - PCOUNTS.at < 20000) return;
  PCOUNTS.at = Date.now();
  try { const [r, d] = await Promise.all([Sync.api('/api/v3/pipe/wb/products?status=review&size=1'), Sync.api('/api/v3/pipe/dupes').catch(() => [])]); PCOUNTS.review = r.total || 0; PCOUNTS.dupes = (d || []).length; } catch (e) { return; }
  $$('[data-pc]').forEach((el) => { el.textContent = fa(PCOUNTS[el.dataset.pc] || 0); });
}
addEventListener('hashchange', () => { if (location.hash.startsWith('#/p/')) setTimeout(refreshPCounts, 300); });

/* ---------- صف و زمان‌بندی (صف واقعی استخراج) ---------- */
const Q_ST = { queued: ['در صف', ''], scheduled: ['زمان‌بندی‌شده', 'info'], running: ['در حال اجرا', 'info'], ai_running: ['در حال تکمیل با AI', 'info'], done: ['تمام شد', 'ok'], failed: ['ناموفق', 'err'], skipped: ['ردشده', 'warn'], paused: ['متوقف', 'warn'] };
proute(/^#\/p\/queue$/, async (c) => {
  const draw = async () => {
    let q; try { q = await PIPE('queue'); } catch (e) { c.innerHTML = productSubnav('queue') + errBox(e); return; }
    c.innerHTML = productSubnav('queue') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'صف و زمان‌بندی', sub: 'استخراج‌های صف‌شده و دوره‌ای؛ هر کار پس از کار قبلی اجرا می‌شود و نتیجه‌اش یک بانک داده‌ی خام است.',
      acts: `<button class="btn" data-act="tog">${q.enabled ? `${icon('pause', 15)} توقف صف` : `${icon('play', 15)} روشن کردن صف`}</button><button class="btn primary" data-act="add" ${canP('sources') ? '' : 'disabled'}>${icon('plus', 16)} کار تازه</button>` })
      + `${q.error ? `<div class="alert err mb12">${icon('alert', 16)}<div>${esc(q.error)}</div></div>` : ''}<div class="card">${tableHTML([
        { label: 'کار', r: (j) => `<b class="small">${esc(j.title || j.dataset?.title || j.category_url)}</b><div class="tiny muted ltr ellipsis" style="text-align:right;max-width:420px">${esc(j.category_url)}</div>` },
        { label: 'منبع', r: (j) => esc(j.source?.name || '—') },
        { label: 'زمان‌بندی', r: (j) => `${j.scheduled_at ? fdate(tsOf(j.scheduled_at)) : 'بی‌درنگ'}${j.repeat_hours ? `<div class="tiny muted">هر ${fa(j.repeat_hours)} ساعت</div>` : ''}` },
        { label: 'وضعیت', r: (j) => chipOf(Q_ST, j.status) + (j.dataset ? ` <a class="tiny" href="#/p/datasets/ds-${j.dataset.id}">بانک خام</a>` : '') },
        { label: '', r: (j) => `<div class="row gap4"><button class="btn xs icon" data-act="qa" data-a="up" data-id="${j.id}" title="بالاتر">${icon('chevR', 12)}</button><button class="btn xs icon" data-act="qa" data-a="down" data-id="${j.id}" title="پایین‌تر">${icon('chevL', 12)}</button><button class="btn xs" data-act="qa" data-a="run-now" data-id="${j.id}">اجرای فوری</button>${['done', 'failed', 'skipped'].includes(j.status) ? `<button class="btn xs" data-act="qa" data-a="requeue" data-id="${j.id}">دوباره</button>` : `<button class="btn xs" data-act="qa" data-a="skip" data-id="${j.id}">رد</button>`}<button class="btn xs icon" data-act="qdel" data-id="${j.id}" title="حذف" style="color:var(--err)">${icon('trash', 12)}</button></div>` },
      ], q.jobs || [], { empty: 'کاری در صف نیست' })}</div>`;
  };
  bind(c, {
    tog: async () => { try { const q = await PIPE('queue'); await PIPE('queue/toggle', { body: { enabled: !q.enabled } }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    qa: async (el) => { try { await PIPE(`queue/${el.dataset.id}/${el.dataset.a}`, { body: {} }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    qdel: async (el) => { if (!window.confirm('این کار از صف حذف شود؟')) return; try { await PIPE(`queue/${el.dataset.id}`, { method: 'DELETE' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    add: async () => {
      let ov = { sources: [] }; try { ov = await Sync.api('/api/v3/scrape/overview'); } catch (e) { /* */ }
      modal({ title: 'کار تازه در صف', body: `<div class="field"><label>لینک صفحه‌ی دسته‌بندی</label><input class="inp ltr" id="qu" placeholder="https://…"></div><div class="grid g2"><div class="field"><label>منبع</label><select class="inp" id="qs"><option value="">تشخیص خودکار</option>${ov.sources.filter((x) => x.enabled).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div><div class="field"><label>سقف محصول</label><input class="inp ltr" id="ql" placeholder="همه"></div><div class="field"><label>زمان اجرا (اختیاری)</label><input class="inp ltr" type="datetime-local" id="qt"></div><div class="field"><label>تکرار هر … ساعت (۰ = یک‌بار)</label><input class="inp ltr" id="qr" value="0"></div></div>`,
        foot: [{ label: 'افزودن به صف', cls: 'primary', on: async ({ body }) => { const t = $('#qt', body).value; try { await PIPE('queue', { body: { category_url: $('#qu', body).value.trim(), source_id: +$('#qs', body).value || undefined, limit: +$('#ql', body).value || undefined, scheduled_at: t ? new Date(t).toISOString() : undefined, repeat_hours: +$('#qr', body).value || 0 } }); toast('به صف اضافه شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); return false; } } }, { label: 'انصراف' }] });
    },
  });
  await draw(); live(c, draw, 6000);
}, 'products');

/* ---------- صف بازبینی محصولات (بانک‌های تمیز) ---------- */
proute(/^#\/p\/review$/, async (c) => {
  const draw = async () => {
    let r; try { r = await Sync.api('/api/v3/pipe/wb/products?status=review&size=200&sort=updated'); } catch (e) { c.innerHTML = productSubnav('review') + errBox(e); return; }
    PCOUNTS.review = r.total || 0;
    const H = await wfTasksHTML();
    c.innerHTML = productSubnav('review') + pageHead({ crumb: ['محصولات', 'ویرایشگر داده‌ها'], title: 'صف بازبینی محصولات', sub: 'محصولاتی که برای تأیید فرستاده شده‌اند (از همه‌ی بانک‌های تمیز). تأیید یا رد با ریویژن ثبت می‌شود.' }) + (H || '')
      + `<div class="card">${tableHTML([
        { label: '', w: '52px', r: (x) => `<div class="thumb">${x.images?.[0] ? `<img src="/api/v3/wbimg/${x.id}/${x.images[0].id}/final?v=${encodeURIComponent(x.updated_at || '')}" alt="" style="width:100%;height:100%;object-fit:contain">` : ''}</div>` },
        { label: 'محصول', r: (x) => `<a href="#/p/clean/wb-${x.bank_id}/p-${x.id}"><b>${esc(x.title)}</b></a><div class="tiny muted ltr" style="text-align:right">${esc(x.slug)}</div>${x.note ? `<div class="tiny muted">${esc(x.note)}</div>` : ''}` },
        { label: 'برند / دسته', r: (x) => `<span class="small">${esc(x.brand?.name || '—')} / ${esc(x.category?.name || '—')}</span>` },
        { label: 'کیفیت', r: (x) => (x.quality == null ? '—' : `<b style="color:${x.quality >= 80 ? 'var(--ok)' : 'var(--warn)'}">${fa(x.quality)}</b>`) },
        { label: 'آخرین تغییر', r: (x) => fdate(tsOf(x.updated_at)) },
        { label: '', r: (x) => `<div class="row gap4"><button class="btn xs primary" data-act="ok" data-id="${x.id}" ${canP('products', 'full') ? '' : 'disabled'}>${icon('check', 12)} تأیید</button><button class="btn xs" data-act="no" data-id="${x.id}" ${canP('products', 'full') ? '' : 'disabled'}>رد</button></div>` },
      ], r.rows || [], { empty: 'محصولی منتظر بازبینی نیست' })}</div>`;
  };
  bind(c, {
    ok: async (el) => { try { await PIPE('wb/products/' + el.dataset.id, { method: 'PUT', body: { status: 'approved' } }); toast('تأیید شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    no: async (el) => { const n = window.prompt('دلیل رد (برای اپراتور):', ''); if (n === null) return; try { await PIPE('wb/products/' + el.dataset.id, { method: 'PUT', body: { status: 'rejected', note: n } }); toast('رد شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
  });
  await draw(); live(c, draw, 8000);
}, 'products');

/* ---------- محصولات تکراری (ماژول تکراری‌ها) ---------- */
proute(/^#\/p\/dupes$/, async (c) => {
  const draw = async () => {
    let ds; try { ds = await PIPE('dupes'); } catch (e) { c.innerHTML = productSubnav('dupes') + pageHead({ crumb: ['محصولات', 'ویرایشگر داده‌ها'], title: 'محصولات تکراری' }) + errBox(e); return; }
    PCOUNTS.dupes = ds.length;
    const card = (p) => `<div class="grow"><a href="#/p/clean/wb-${p.bank_id}/p-${p.id}"><b class="small">${esc(p.title)}</b></a><div class="tiny muted">${esc(p.brand?.name || '—')} • wb-${fa(p.bank_id)} • ${chipOf(WB_ST, p.status)}</div></div>`;
    c.innerHTML = productSubnav('dupes') + pageHead({ crumb: ['محصولات', 'ویرایشگر داده‌ها'], title: 'محصولات تکراری', sub: 'جفت‌هایی که احتمالاً یک کالا هستند (عنوان، برند و منبع). ادغام برگشت‌پذیر است و ریویژن دارد.', acts: `<button class="btn primary" data-act="scan" ${canP('products') ? '' : 'disabled'}>${icon('search', 16)} جست‌وجوی تکراری‌ها</button>` })
      + `<div class="card">${tableHTML([
        { label: 'محصول الف', r: (d) => card(d.a) }, { label: 'محصول ب', r: (d) => card(d.b) },
        { label: 'شباهت', r: (d) => `<b>${fa(Math.round(d.score))}٪</b><div class="tiny muted">${esc((d.reasons || []).join('، '))}</div>` },
        { label: '', r: (d) => `<div class="row gap4"><button class="btn xs primary" data-act="mg" data-a="${d.a.id}" data-b="${d.b.id}" ${canP('products', 'full') ? '' : 'disabled'}>ادغام ب در الف</button><button class="btn xs" data-act="mg" data-a="${d.b.id}" data-b="${d.a.id}" ${canP('products', 'full') ? '' : 'disabled'}>ادغام الف در ب</button><button class="btn xs ghost" data-act="nd" data-id="${d.id}">تکراری نیست</button></div>` },
      ], ds, { empty: 'جفت تکراری بازی نیست؛ «جست‌وجوی تکراری‌ها» را بزنید.' })}</div>`;
  };
  bind(c, {
    scan: async (b) => { b.disabled = true; try { const r = await PIPE('dupes/scan', { body: {} }); toast(`${fa(r.found ?? r.pairs ?? 0)} جفت تازه پیدا شد.`, { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } finally { b.disabled = false; } },
    mg: async (el) => { if (!window.confirm('ادغام شود؟ محصول دوم «ادغام‌شده» می‌شود و از «نسخه‌ها» برگشت‌پذیر است.')) return; try { await PIPE('dupes/merge', { body: { primary_id: +el.dataset.a, secondary_id: +el.dataset.b } }); toast('ادغام شد.', { icon: 'check' }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    nd: async (el) => { try { await PIPE(`dupes/${el.dataset.id}/dismiss`, { body: {} }); draw(); } catch (e) { toast(e.message, { icon: 'alert' }); } },
  });
  await draw();
}, 'products');
