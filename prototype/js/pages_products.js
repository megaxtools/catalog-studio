/* بخش محصولات با همان مسیر کار پیشین: داده‌های خام ← ویرایشگر داده‌ها ← کاتالوگ‌ها و انتشارها ← خروجی‌ها */
'use strict';
const PSUB = [
  ['کاتالوگ', [['cat', 'نمای کاتالوگ', '#/c/product', 'grid']]],
  ['داده‌های خام', [['new', 'استخراج جدید', '#/p/new', 'plus'], ['ds', 'بانک‌های داده‌ی خام', '#/p/datasets', 'db'], ['queue', 'صف و زمان‌بندی', '#/p/queue', 'layers'], ['src', 'منابع و اسکرپرها', '#/p/sources', 'globe']]],
  ['ویرایشگر داده‌ها', [['clean', 'بانک‌های تمیز', '#/p/clean', 'inbox'], ['review', 'صف بازبینی', '#/p/review', 'check'], ['dupes', 'محصولات تکراری', '#/p/dupes', 'merge'], ['bg', 'پردازش پوشه‌ی تصاویر', '#/p/images', 'image']]],
  ['کاتالوگ محصولات', [['cats', 'کاتالوگ‌ها و انتشارها', '#/p/catalogs', 'rocket'], ['out', 'خروجی‌ها', '#/p/outputs', 'archive']]],
];
const productSubnav = (cur) => `<div class="subnav">${PSUB.map(([g, items], i) => `${i ? '<span class="vs"></span>' : ''}<span class="g">${g}</span>${items.map(([k, n, h, ic]) => `<a href="${h}" class="${k === cur ? 'on' : ''}">${icon(ic, 14)} ${n}${k === 'review' ? ` <span class="chip">${fa(DB.products.all().filter((r) => ['review', 'fix'].includes(r.stage)).length)}</span>` : k === 'dupes' ? ` <span class="chip err">${fa(DB.dupes.length)}</span>` : ''}</a>`).join('')}`).join('')}</div>`;
const RB_ORIG = { extract: ['استخراجی', '#4F39F6'], auto: ['خودکار', '#10A36B'], fixed: ['ثابت', '#A1A1AA'], map: ['نگاشت', '#0EA5E9'], ref: ['ref', '#71717A'], ai: ['AI', '#7C3AED'] };
const ST_RB = { complete: ['کامل', 'ok'], partial: ['ناقص', 'warn'], queued: ['در صف', ''], rejected: ['رد شده', 'err'] };
const SAMPLE_IMG = (it) => { const f = it.img; return f ? `<img src="${esc(f)}" alt="" style="width:100%;height:100%;object-fit:contain">` : clayIcon(it.title, 'real', 'box'); };

/* داده‌ی بانک نمونه‌ی دیجی‌کالا از بسته‌ی خروجی واقعی */
function rbItemsFromSample() {
  const S = window.SAMPLE_DK; if (!S) return null;
  return S.items.map((x, i) => {
    const folder = (x.featured_images || '').split('/')[1];
    const img = folder ? `assets/sample/aman/${folder}/feature.webp` : null;
    const gal = folder && folder.endsWith('samand-sorn') ? [1, 2, 3].map((k) => `assets/sample/aman/${folder}/gallery_${k}.webp`) : [];
    return { id: 'ri-cf-' + (i + 1), title: x.title, url: 'https://www.digikala.com/product/' + x.slug + '/', brand: x.brand_slug === 'aman' ? 'امان' : x.brand_slug, specs: x.spec_count ?? Object.keys(x.specifications || {}).length, imgs: (x.images_gallery || []).length, st: 'complete', img, gal, out: x, decision: /mobile|xiaomi/.test(x.slug) ? 'خارج از دسته‌ی «فیلتر کابین» — پیشنهاد رد' : null,
      fields: { title: [x.title, 'extract'], slug: [x.slug, 'auto'], category_slug: [x.category_slug, 'fixed'], brand_slug: [x.brand_slug, 'map'], compatible_vehicles: [x.compatible_vehicles, 'ref'], status: [x.status, 'fixed'], product_type: [x.product_type, 'fixed'], short_description: [x.short_description, 'extract'], vendor_notes: [x.vendor_notes, 'ai'] } };
  });
}

route(/^#\/p\/new$/, (c) => {
  c.innerHTML = productSubnav('new') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'استخراج جدید', sub: 'لینک صفحه‌ی دسته‌بندی یک فروشگاه را بدهید؛ محصولات با منبع و اسکیمای انتخابی در یک بانک داده‌ی خام تازه استخراج می‌شوند (همان مسیر پیشین).' })
    + `<div class="card card-b" style="max-width:760px"><div class="field"><label>لینک صفحه‌ی دسته‌بندی</label><input class="inp ltr" id="u" value="https://www.digikala.com/search/category-cabin-filter/aman/"></div><div class="grid g3"><div class="field"><label>منبع</label><select class="inp" id="s">${DB.sources.filter((x) => x.kind === 'product').map((x) => `<option>${esc(x.n)}</option>`).join('')}</select></div><div class="field"><label>اسکیما</label><select class="inp"><option>کاتالوگ مگا کارز - فیلتر کابین</option><option>کاتالوگ مگا کارز - لوازم مصرفی</option></select></div><div class="field"><label>سقف محصول</label><input class="inp ltr" value="همه"></div></div><label class="chk small"><input type="checkbox" checked> حذف پس‌زمینه و تراز تصاویر پس از استخراج</label><div class="row mt12"><button class="btn primary" data-act="go">${icon('play', 15)} شروع استخراج</button><span class="note">پیشرفت در «مرکز فعالیت‌ها»؛ نتیجه یک بانک داده‌ی خام تغییرناپذیر است.</span></div></div>`;
  bind(c, { go: () => { const id = 'DS-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); Jobs.start({ type: 'scrape', title: 'استخراج ' + $('#u', c).value.split('/').filter(Boolean).pop(), total: 30, speed: 2, onStep: (i) => i % 6 === 0 ? `صفحه‌ی ${faDigits(i / 6 + 1)}` : null, onDone: () => { DB.rawbanks.add({ id, kind: 'product', src: $('#s', c)?.value || 'دیجی‌کالا', n: 'استخراج تازه (نمایشی)', file: id.toLowerCase(), ts: Date.now(), schema: 'کاتالوگ مگا کارز - فیلتر کابین', status: 'done', items: [] }); } }); toast('استخراج شروع شد.'); go('#/activity'); } });
}, 'products');

route(/^#\/p\/datasets$/, (c) => {
  const draw = () => {
    c.innerHTML = productSubnav('ds') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'بانک‌های داده‌ی خام', sub: 'هر استخراج یک بانک تغییرناپذیر با شناسه، فایل منبع و اسکیما می‌سازد. بانک‌های خام خدمات هم با همین موتور ساخته می‌شوند (برچسب «خدمت»).' })
      + `<div class="card">${tableHTML([{ label: 'بانک', r: (b) => `<a href="#/p/datasets/${b.id}"><b>${esc(b.src)} • ${esc(b.n)} • ${fa(b.items.length)} ${b.kind === 'service' ? 'خدمت' : 'محصول'}</b></a><div class="tiny muted ltr" style="text-align:right">${esc(b.id)}</div>` }, { label: 'نوع', r: (b) => b.kind === 'service' ? '<span class="chip brand">خدمت</span>' : '<span class="chip">محصول</span>' }, { label: 'اسکیما', r: (b) => esc(b.schema) }, { label: 'زمان', r: (b) => fdate(b.ts) }, { label: 'وضعیت', r: (b) => `<span class="chip ok">تکمیل شد</span>${b.clean ? ` <span class="chip">${icon('inbox', 11)} ${esc(b.clean)}</span>` : ''}` }], DB.rawbanks.all().slice().sort((a, b) => b.ts - a.ts))}</div>`;
  };
  draw();
}, 'products');

route(/^#\/p\/datasets\/([\w-]+)(?:\/(\w+))?$/, (c, id, t0) => {
  const b0 = DB.rawbanks.get(id); if (!b0) { c.innerHTML = emptyBox('بانک پیدا نشد'); return; }
  if (b0.id === 'DS-14050827-0321-F954') { const s = rbItemsFromSample(); if (s) b0.items = s; }
  let tab = t0 || 'items', f = 'all', q = '', sel = new Set();
  const isSvc = b0.kind === 'service';
  const draw = () => {
    const b = b0, items = b.items.filter((it) => (f === 'all' || it.st === f) && (!q || normFa(it.title + it.url).includes(normFa(q))));
    const cnt = (k) => b.items.filter((x) => x.st === k).length;
    c.innerHTML = (isSvc ? '' : productSubnav('ds')) + pageHead({ crumb: isSvc ? [['خدمات', '#/c/service'], 'داده‌ی خام'] : ['محصولات', ['بانک‌های داده‌ی خام', '#/p/datasets']], title: 'بانک داده', sub: isSvc ? 'بانک خام خدمات روی همان موتور استخراج محصولات ساخته شده است. هر ردیف یا به خدمت موجود وصل می‌شود (منبع غنی‌سازی) یا کاندید خدمت تازه است.' : '', acts: `<button class="btn primary" data-act="mkclean">${icon('inbox', 16)} ${isSvc ? 'ارسال به کارگاه خدمات' : 'ساخت بانک تمیز از این داده'}</button>` })
      + `<div class="card card-b mb12"><div class="row gap12"><span class="avatar" style="width:44px;height:44px;background:var(--brand-soft);color:var(--brand);font-weight:800;display:grid;place-items:center;border-radius:12px">${esc(b.src[0])}</span><div class="grow"><div class="row wrap gap8"><b style="font-size:16px">${esc(b.src)} • ${esc(b.n)} • ${fa(b.items.length)} ${isSvc ? 'خدمت' : 'محصول'} • ${fdate(b.ts)}</b><span class="chip ok">تکمیل شد</span></div><div class="row wrap gap8 mt8"><span class="chip ltr">${esc(b.id)}</span><span class="chip ltr">${icon('file', 11)} ${esc(b.file)}</span>${b.note ? `<span class="chip warn">${esc(b.note)}</span>` : ''}</div></div><button class="btn" data-act="rerun">${icon('play', 15)} ادامه / بررسی دوباره</button><button class="btn ai-btn" data-act="ai">${icon('sparkles', 15)} هوش مصنوعی</button><button class="btn" data-act="exp">${icon('download', 15)} خروجی</button></div>${progress(100)}<div class="row wrap gap16 small mt12"><span>کامل <b>${fa(cnt('complete'))}</b></span><span>ناقص <b>${fa(cnt('partial'))}</b></span><span>در صف <b>${fa(cnt('queued'))}</b></span><span>رد شده <b>${fa(cnt('rejected'))}</b></span><span>لینک یافت‌شده <b>${fa(b.items.length)}</b></span><span>سقف <b>همه</b></span><span>اسکیما <b>${esc(b.schema)}</b></span></div></div>`
      + tabsHTML([['items', isSvc ? 'خدمات' : 'محصولات'], ['log', 'گزارش اجرا'], ['err', 'خطاها و تصمیم‌ها', b.items.filter((x) => x.decision).length], ['out', 'پیش‌نمایش خروجی'], ['cfg', 'تنظیمات اجرا']], tab) + '<div id="dv"></div>';
    const V = $('#dv', c);
    if (tab === 'items') V.innerHTML = `<div class="card"><div class="toolbar">${seg([['all', 'همه'], ['complete', 'کامل'], ['partial', 'ناقص'], ['queued', 'در صف'], ['rejected', 'رد شده']], f, 'f')}<input class="inp sm" style="width:260px" placeholder="جست‌وجو در عنوان، برند، لینک…" data-in="q" value="${esc(q)}"><span class="grow"></span><button class="btn sm ai-btn" data-act="bulkfill">${icon('edit', 14)} تکمیل گروهی فیلدهای دستی</button></div>${tableHTML([
      { label: '#', w: '40px', r: (it) => fa(b.items.indexOf(it) + 1) },
      { label: '', w: '60px', r: (it) => `<span class="thumb" style="width:48px;height:48px;background:#fff">${SAMPLE_IMG(it)}</span>` },
      { label: isSvc ? 'عنوان خدمت' : 'عنوان محصول', r: (it) => `<a data-act="open" data-id="${it.id}" style="cursor:pointer"><b>${esc(it.title)}</b></a><div class="tiny muted ltr ellipsis" style="text-align:right;max-width:520px">${esc(it.url || '')}</div>${it.decision ? `<div class="tiny" style="color:var(--err)">${esc(it.decision)}</div>` : ''}${it.match ? `<div class="tiny">← وصل به <a href="#/r/${it.match}">${esc(DB.services.get(it.match)?.title || it.match)}</a></div>` : isSvc ? '<div class="tiny" style="color:var(--brand)">کاندید خدمت تازه</div>' : ''}` },
      { label: 'برند', r: (it) => esc(it.brand || '—') }, { label: 'مشخصات', r: (it) => fa(it.specs) + ' ویژگی' }, { label: 'تصویر', r: (it) => `${fa(it.imgs)}+۱` },
      { label: 'وضعیت', r: (it) => `<span class="chip ${ST_RB[it.st][1]}">${ST_RB[it.st][0]}</span>` }, { label: 'تکمیل دستی', r: () => '<span class="faint">—</span>' },
    ], items, { sel })}</div>`;
    else if (tab === 'log') V.innerHTML = `<div class="card card-b logbox">${[['info', 'شروع استخراج از ' + b.src], ['info', `صفحه‌ی دسته: ${fa(b.items.length)} لینک یافت شد`], ...b.items.map((it, i) => ['ok', `${faDigits(i + 1)}. «${it.title.slice(0, 60)}» — ${fa(it.specs)} ویژگی، ${fa(it.imgs)} تصویر`]), ['ok', 'حذف پس‌زمینه: ۳۱ از ۳۱ تصویر'], ['ok', 'پایان؛ بانک تغییرناپذیر ثبت شد']].map(([l, m]) => `<div class="lg ${l}"><span class="grow">${esc(m)}</span></div>`).join('')}</div>`;
    else if (tab === 'err') V.innerHTML = `<div class="card">${tableHTML([{ label: 'ردیف', r: (it) => esc(it.title) }, { label: 'تصمیم پیشنهادی', r: (it) => `<span class="chip err">${esc(it.decision)}</span>` }, { label: '', r: (it) => `<button class="btn xs" data-act="rej" data-id="${it.id}">رد</button> <button class="btn xs ghost" data-act="keep" data-id="${it.id}">نگه دار</button>` }], b.items.filter((x) => x.decision), { empty: 'خطا یا تصمیم بازی نیست' })}</div>${b.id === 'DS-14050827-0321-F954' ? `<div class="alert warn mt12">${icon('alert', 16)}<div>در بسته‌ی خروجی واقعی: «یادداشت فروشنده» (vendor_notes) و بایدها/نبایدها درباره‌ی روغن موتور است، نه فیلتر کابین؛ و سه محصول یک پوشه‌ی تصویر مشترک دارند. چارچوب ارزیابی محصول این دو را با معیار «ربط متن به دسته» و «تصویر یکتا» می‌گیرد.</div></div>` : ''}`;
    else if (tab === 'out') { const S = window.SAMPLE_DK && b.id === 'DS-14050827-0321-F954' ? window.SAMPLE_DK : null; V.innerHTML = outputPackageHTML(S ? S.name : b.file, S ? S.items.length : b.items.length, S ? S.info : null, S ? S.items[0] : (b.items[0]?.fields ? Object.fromEntries(Object.entries(b.items[0].fields).map(([k, v]) => [k, v[0]])) : {}), isSvc); }
    else V.innerHTML = `<div class="card card-b"><div class="kv small"><div>منبع</div><div>${esc(b.src)}</div><div>راهبرد</div><div>HTTP + JSON، پشتیبان Playwright</div><div>اسکیما</div><div>${esc(b.schema)}</div><div>زنجیره‌ی تصویر</div><div>حذف پس‌زمینه (rembg) ← تراز روی بوم ۱۲۸۰×۱۲۸۰، حاشیه‌ی ۶۰ پیکسل، png</div><div>نگه‌داری تصویر خام</div><div>بله</div></div></div>`;
  };
  const open = (it) => {
    const d = document.createElement('div');
    d.innerHTML = `<div class="row mb12"><b>${esc(it.title)}</b></div><div class="section-title" style="margin-top:0">${icon('image', 14)} تصاویر <span class="tiny muted">${fa(it.imgs + 1)} تصویر</span></div><div class="row gap8 wrap">${[it.img, ...(it.gal || [])].filter(Boolean).map((u) => `<span class="thumb" style="width:84px;height:84px;background:#fff"><img src="${esc(u)}" style="width:100%;height:100%;object-fit:contain"></span>`).join('') || `<span class="thumb" style="width:84px;height:84px">${clayIcon(it.title, 'real', 'box')}</span>`}</div><div class="section-title">${icon('columns', 14)} فیلدهای اسکیما</div>${Object.entries(it.fields || {}).map(([k, [v, o]]) => `<div class="field"><label class="row"><span class="grow">${esc(FIELD_FA[k] || k)} <span class="ltr tiny muted">(${esc(k)})</span></span><span class="chip" style="border-color:${RB_ORIG[o]?.[1]}"><i class="dot" style="background:${RB_ORIG[o]?.[1]}"></i> ${RB_ORIG[o]?.[0] || o}</span><button class="btn xs ai-btn">${icon('sparkles', 12)} AI</button></label>${typeof v === 'object' && v ? `<textarea class="inp ltr code" rows="4">${esc(JSON.stringify(v, null, 1))}</textarea>${k === 'compatible_vehicles' ? '<div class="tiny muted">پیشنهاد خودکار از متن محصول؛ انتخاب نهایی در ویرایشگر داده‌ها.</div>' : ''}` : String(v || '').length > 90 ? `<textarea class="inp" rows="3">${esc(v || '')}</textarea>` : `<input class="inp ${/slug|status|type/.test(k) ? 'ltr' : ''}" value="${esc(v ?? '')}">`}</div>`).join('')}`;
    const dr = drawer({ title: esc(it.title.slice(0, 60)), body: d, foot: `<a class="btn" href="${esc(it.url || '#')}" target="_blank" rel="noopener">${icon('globe', 14)} صفحه‌ی منبع</a><button class="btn">${icon('refresh', 14)} استخراج دوباره</button><button class="btn ai-btn">${icon('sparkles', 14)} تولید AI</button><span class="grow"></span><button class="btn primary" data-act="dsave">ذخیره</button>` });
    bind(dr.el, { dsave: () => { toast('ذخیره شد؛ داده‌ی خام دست‌نخورده می‌ماند و تغییر در لایه‌ی تکمیل دستی ثبت می‌شود.'); closeDrawer(); } });
  };
  bind(c, {
    tab: (el) => { tab = el.dataset.v; draw(); }, f: (el) => { f = el.dataset.v; draw(); }, q: debounce((el) => { q = el.value; draw(); }, 250),
    sel: (el) => { el.checked ? sel.add(el.dataset.id) : sel.delete(el.dataset.id); }, selAll: () => {},
    open: (el) => open(b0.items.find((x) => x.id === el.dataset.id)),
    rej: (el) => { const it = b0.items.find((x) => x.id === el.dataset.id); it.st = 'rejected'; it.decision = null; DB.rawbanks.update(b0.id, { items: b0.items }); toast('رد شد؛ وارد بانک تمیز نمی‌شود.'); draw(); },
    keep: (el) => { const it = b0.items.find((x) => x.id === el.dataset.id); it.decision = null; draw(); },
    rerun: () => { Jobs.start({ type: 'scrape', title: 'بررسی دوباره‌ی ' + b0.id, total: b0.items.length, speed: 2 }); toast('بررسی دوباره شروع شد.'); },
    ai: (el) => menu(el, [{ head: 'هوش مصنوعی روی این بانک' }, { label: 'تکمیل فیلدهای خالی', icon: 'sparkles', on: () => toast('در صف AI رفت.') }, { label: 'پیشنهاد سازگاری از عنوان و مشخصات', icon: 'car', on: () => toast('پیشنهاد سازگاری برای همه‌ی ردیف‌ها ساخته شد (تأییدنشده).') }, { label: 'داوری ربط متن به دسته', icon: 'shield', on: () => toast('یک ردیف (گوشی موبایل) و یک فیلد (vendor_notes روغن موتور) خارج از دسته تشخیص داده شد.') }]),
    exp: () => { tab = 'out'; draw(); }, bulkfill: () => toast('تکمیل گروهی ستون‌های دستی (مثل سازگاری) برای ردیف‌های انتخابی.'),
    mkclean: () => {
      if (isSvc) { const n = b0.items.filter((x) => !x.match && x.st !== 'rejected'); n.forEach((it) => { const id = 'svc-raw-' + it.id; if (DB.services.get(id)) return; RAW.services.set(id, { source: b0.src, bank: b0.id, ...Object.fromEntries(Object.entries(it.fields).map(([k, v]) => [k, v[0]])), url: it.url }); DB.services.add({ id, kind: 'service', slug: slugify(it.title) || id, title: it.title, short: '', long: '', vendorDesc: '', cat: DB.tax.all().find((t) => t.s === it.fields.category_slug?.[0])?.id || null, images: [], specs: [], udo: [], vdo: [], inc: [], exc: [], add: [], cond: [], compat: { mode: 'all', groups: [], exclude: [] }, price: { on: true, items: [{ id: 'p1', role: 'base', model: 'min', vals: { min: null }, period: PERIOD, src: 'scrape', conf: 'low' }], rules: { vendorSets: true } }, origin: { t: 'scrape', name: b0.src + ' — ' + b0.id, at: fdate(b0.ts, false) }, stage: 'raw', rel: null, created: Date.now() }); }); saveStages(); toast(`${fa(n.length)} کاندید خدمت تازه در کارگاه خدمات (مرحله‌ی «خام») ساخته شد؛ ردیف‌های وصل‌شده منبع غنی‌سازی خدمات موجود شدند.`); go('#/c/service?view=table&stage=raw'); return; }
      const ok = b0.items.filter((x) => x.st !== 'rejected' && !x.decision);
      const wb = 'WB-' + String(DB.cleanbanks.size + 1).padStart(2, '0');
      const ids = ok.map((it, i) => { const id = 'prd-' + b0.id.slice(-4).toLowerCase() + '-' + (i + 1); if (!DB.products.get(id)) { RAW.products.set(id, { source: b0.src, bank: b0.id, url: it.url, title: it.title, specs: it.specs, images: it.imgs }); const o = it.out || {}; DB.products.add({ id, kind: 'product', slug: o.slug || slugify(it.title), title: it.title, short: '', long: '', unit: 'عدد', brand: it.brand, cat: DB.tax.all().find((t) => t.k === 'pcat' && t.s === (o.category_slug || 'cabin-filter'))?.id || null, images: [it.img, ...(it.gal || [])].filter(Boolean).map((u, k) => ({ key: u.split('/').pop(), url: u, mode: 'real', src: 'scrape', ok: true })), specs: Object.entries(o.specifications || {}).slice(0, 8).map(([k, v]) => ({ k, v: String(v).slice(0, 120), g: 'spec' })), compat: { mode: 'none', groups: [], exclude: [] }, price: { on: false, items: [], rules: { vendorSets: true } }, origin: { t: 'scrape', name: b0.src + ' — ' + b0.id, at: fdate(b0.ts, false) }, stage: 'work', rel: null, created: Date.now() }); } return id; });
      DB.cleanbanks.add({ id: wb, n: b0.n, from: [b0.id], recs: ids, ts: Date.now() }); DB.rawbanks.update(b0.id, { clean: wb }); saveStages();
      toast(`بانک تمیز ${wb} با ${fa(ids.length)} محصول ساخته شد (ردیف‌های ردشده کنار رفتند).`); go('#/p/clean/' + wb);
    },
  });
  draw();
}, 'products');
const FIELD_FA = { title: 'عنوان محصول', slug: 'اسلاگ محصول', category_slug: 'زیردسته‌ی محصول', brand_slug: 'برند محصول', compatible_vehicles: 'خودروهای سازگار', status: 'وضعیت انتشار', product_type: 'نوع محصول', short_description: 'توضیح کوتاه', vendor_notes: 'یادداشت فروشنده', price: 'قیمت', price_text: 'متن قیمت', duration: 'مدت', };

/* بسته‌ی خروجی با همان ساختار پیشین: json + csv + xlsx (products، specifications، info) + پوشه‌ی تصاویر به ازای هر اسلاگ + zip */
function outputPackageHTML(name, n, info, sample, isSvc) {
  const tree = isSvc ? [`${name}/`, `  services.json`, `  services.csv`, `  services.xlsx   ← برگه‌ها: services، specifications، info`, `  images/`, `    {image_key}.webp   ← تصویر هر خدمت با نام image_keys`, `${name}.zip`] : [`${name}.json`, `${name}.csv`, `${name}.xlsx   ← برگه‌ها: products، specifications، info`, `${name}/`, `  {slug}/feature.png      ← تصویر شاخص، بدون پس‌زمینه، تراز ۱۲۸۰×۱۲۸۰`, `  {slug}/gallery_1.png … gallery_n.png`, `${name}.zip`];
  return `<div class="grid" style="grid-template-columns:1fr 1fr;gap:16px"><div class="card"><div class="card-h"><h3>درخت فایل بسته‌ی خروجی</h3><span class="sub">مرجع: ساختار خروجی‌های پیشین</span></div><div class="card-b"><pre class="code" style="min-height:0">${esc(tree.join('\n'))}</pre>${info ? `<div class="section-title">برگه‌ی info</div><div class="kv small">${info.map(([k, v]) => `<div>${esc(k)}</div><div class="${/[a-z{]/i.test(String(v)) ? 'ltr' : ''}" style="${/[a-z{]/i.test(String(v)) ? 'text-align:right' : ''}">${esc(String(v))}</div>`).join('')}</div>` : ''}</div></div><div class="card"><div class="card-h"><h3>نمونه‌ی ردیف JSON</h3><span class="sub">${fa(n)} ردیف</span></div><div class="card-b"><pre class="code" style="min-height:0;max-height:520px">${esc(JSON.stringify(sample || {}, null, 2).slice(0, 6000))}</pre></div></div></div>`;
}

route(/^#\/p\/queue$/, (c) => { c.innerHTML = productSubnav('queue') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'صف و زمان‌بندی', sub: 'استخراج‌های دوره‌ای و صف اجرای بانک‌ها.' }) + `<div class="card">${tableHTML([{ label: 'کار', r: (j) => `<b class="small">${esc(j.n)}</b>` }, { label: 'زمان‌بندی', r: (j) => `<span class="ltr small">${esc(j.cron)}</span>` }, { label: 'بعدی', r: (j) => j.next }, { label: 'وضعیت', r: (j) => j.st }], [{ id: 1, n: 'فیلتر کابین — دیجی‌کالا', cron: '0 2 * * *', next: 'امشب ۰۲:۰۰', st: '<span class="chip ok">زنده</span>' }, { id: 2, n: 'لنت ترمز — اسنپ‌شاپ', cron: '0 3 * * 6', next: 'شنبه ۰۳:۰۰', st: '<span class="chip">در صف</span>' }])}</div>`; }, 'products');
route(/^#\/p\/sources$/, (c) => { c.innerHTML = productSubnav('src') + pageHead({ crumb: ['محصولات', 'داده‌های خام'], title: 'منابع و اسکرپرها', sub: 'همان منابع پیشین با کالیبراسیون زنده. منابع خدمات هم در «منابع و ورود داده» دیده می‌شوند.' }) + `<div class="grid g2">${DB.sources.filter((s) => s.kind === 'product').map((s) => `<div class="card card-b"><div class="row"><span class="dot" style="background:var(--${s.ok ? 'ok' : 'err'})"></span><b>${esc(s.n)}</b><span class="tiny muted ltr">${esc(s.dom)}</span><span class="grow"></span><span class="chip">${esc(s.strat)}</span></div><div class="small muted mt8">${fa(s.items)} محصول • آخرین اجرا ${ago(s.last)}</div>${s.err ? `<div class="alert err small mt8">${icon('alert', 15)}<div>${esc(s.err)}</div></div>` : ''}</div>`).join('')}</div>`; }, 'products');

route(/^#\/p\/clean(?:\/([\w-]+))?$/, (c, wid) => {
  if (!wid) {
    c.innerHTML = productSubnav('clean') + pageHead({ crumb: ['محصولات', 'ویرایشگر داده‌ها'], title: 'بانک‌های تمیز', sub: 'بانک تمیز از یک یا چند بانک خام ساخته می‌شود و محل ویرایش، تکمیل با AI و ارزیابی محصولات است. داده‌ی خام دست نمی‌خورد.' })
      + `<div class="grid g2">${DB.cleanbanks.all().map((w) => { const rs = w.recs.map((id) => DB.products.get(id)).filter(Boolean); return `<a class="card card-b" href="#/p/clean/${w.id}" style="color:inherit"><div class="row"><b>${esc(w.n)}</b><span class="grow"></span><span class="chip ltr">${esc(w.id)}</span></div><div class="small muted mt8">از ${w.from.map(esc).join('، ')} • ${fa(rs.length)} محصول</div><div class="stack mt12" style="height:10px">${STAGES.map((s) => { const k = rs.filter((r) => r.stage === s.k).length; return k ? `<i style="width:${(k / rs.length) * 100}%;background:${s.c}" title="${s.n}: ${faDigits(k)}"></i>` : ''; }).join('')}</div></a>`; }).join('')}</div>`;
    return;
  }
  const w = DB.cleanbanks.get(wid); if (!w) { c.innerHTML = emptyBox('بانک تمیز پیدا نشد'); return; }
  let sel = new Set();
  const draw = () => {
    const rs = w.recs.map((id) => DB.products.get(id)).filter(Boolean);
    c.innerHTML = productSubnav('clean') + pageHead({ crumb: ['محصولات', ['بانک‌های تمیز', '#/p/clean'], esc(w.id)], title: esc(w.n), sub: `از بانک خام ${w.from.map((x) => `<a href="#/p/datasets/${x}">${esc(x)}</a>`).join('، ')} • ${fa(rs.length)} محصول`, acts: `<button class="btn" data-act="ai">${icon('sparkles', 16)} تکمیل گروهی با AI</button><button class="btn primary" data-act="toCat">${icon('rocket', 16)} افزودن به کاتالوگ</button>` })
      + `<div class="card">${tableHTML([{ label: '', w: '52px', r: (r) => recThumb(r) }, { label: 'محصول', r: (r) => `<a href="#/r/${r.id}/info"><b>${esc(r.title)}</b></a><div class="tiny muted ltr" style="text-align:right">${esc(r.slug)}</div>` }, { label: 'برند', r: (r) => esc(r.brand || '—') }, { label: 'دسته', r: (r) => `<span class="small">${catPath(r.cat)}</span>` }, { label: 'سازگاری', r: (r) => r.compat?.mode === 'none' ? '<span class="chip warn">تعیین نشده</span>' : fa(Compat.count(r)) }, { label: 'مرحله', r: (r) => stageBadge(r.stage) }, { label: 'امتیاز', r: (r) => { const e = Eval.run(r); return `<b style="color:${e.blocked ? 'var(--err)' : e.score >= 80 ? 'var(--ok)' : 'var(--warn)'}">${fa(e.score)}</b>`; } }], rs, { sel })}</div>`;
  };
  bind(c, { sel: (el) => { el.checked ? sel.add(el.dataset.id) : sel.delete(el.dataset.id); }, selAll: () => {}, ai: () => toast('تکمیل گروهی در صف AI رفت (توضیح، سازگاری پیشنهادی).'), toCat: () => go('#/p/catalogs') });
  draw();
}, 'products');

route(/^#\/p\/review$/, (c) => {
  const rs = DB.products.all().filter((r) => ['review', 'fix'].includes(r.stage));
  c.innerHTML = productSubnav('review') + pageHead({ crumb: ['محصولات', 'ویرایشگر داده‌ها'], title: 'صف بازبینی محصولات', sub: 'محصولاتی که به بازبینی فرستاده شده‌اند یا معیار اجباری را رد کرده‌اند.' })
    + `<div class="card">${tableHTML([{ label: '', w: '52px', r: (r) => recThumb(r) }, { label: 'محصول', r: (r) => `<a href="#/r/${r.id}/eval"><b>${esc(r.title)}</b></a>` }, { label: 'مرحله', r: (r) => stageBadge(r.stage) }, { label: 'دلیل', r: (r) => `<span class="small muted">${esc(Eval.run(r).results.filter((x) => !x.pass).map((x) => x.c.n).slice(0, 2).join('، ') || '—')}</span>` }], rs, { empty: 'صف خالی است' })}</div>`;
}, 'products');

route(/^#\/p\/dupes$/, (c) => {
  const nm = (id) => DB.products.get(id)?.title || DB.rawbanks.all().flatMap((b) => b.items).find((x) => x.id === id)?.title || id;
  c.innerHTML = productSubnav('dupes') + pageHead({ crumb: ['محصولات', 'ویرایشگر داده‌ها'], title: 'محصولات تکراری', sub: 'جفت‌های مشکوک با امتیاز شباهت و داوری AI. ادغام، ریویژن و امکان بازگردانی دارد.' })
    + `<div class="card">${tableHTML([{ label: 'الف', r: (d) => esc(nm(d.a)) }, { label: 'ب', r: (d) => esc(nm(d.b)) }, { label: 'شباهت', r: (d) => `<b>${fa(Math.round(d.score * 100))}٪</b>` }, { label: 'داوری AI', r: (d) => `<span class="small muted">${esc(d.why)}</span>` }, { label: '', r: (d) => `<button class="btn xs" data-act="mg">ادغام</button> <button class="btn xs ghost" data-act="nd">تکراری نیست</button>` }], DB.dupes)}</div>`;
  bind(c, { mg: () => toast('ادغام شد؛ ریویژن ثبت شد و قابل بازگردانی است.'), nd: () => toast('علامت «تکراری نیست» خورد.') });
}, 'products');

route(/^#\/p\/images$/, (c) => { P.media(c, new URLSearchParams('tab=folder'), 'bg'); }, 'products');

route(/^#\/p\/catalogs$/, (c) => {
  const draw = () => {
    c.innerHTML = productSubnav('cats') + pageHead({ crumb: ['محصولات', 'کاتالوگ محصولات'], title: 'کاتالوگ‌ها و انتشارها', sub: 'هر کاتالوگ مجموعه‌ای از محصولات بانک‌های تمیز با یک الگوی خروجی است. انتشار تغییرناپذیر است و نسبت به انتشار قبل diff دارد.', acts: `<button class="btn primary" data-act="pub">${icon('rocket', 16)} انتشار تازه</button>` })
      + `<div class="grid g2">${DB.pcatalogs.all().map((k) => { const rs = k.recs.map((id) => DB.products.get(id)).filter(Boolean); return `<div class="card card-b"><div class="row"><b>${esc(k.n)}</b><span class="grow"></span><span class="chip ltr">${esc(k.id)}</span></div><div class="small muted mt8">${esc(k.d)}</div><div class="row wrap gap8 mt12"><span class="chip">${fa(rs.length)} محصول</span><span class="chip ok">${fa(rs.filter((r) => r.stage === 'live').length)} منتشرشده</span><span class="chip">${fa(rs.filter((r) => r.stage === 'ready').length)} آماده</span><span class="chip brand">الگو: ${esc(DB.templates.get(k.tpl)?.n || k.tpl)}</span></div><div class="section-title">انتشارها</div>${k.rels.length ? k.rels.map((r) => `<div class="row small"><span class="chip brand">${esc(r)}</span><span class="grow">${esc(DB.releases.get(r)?.n || '')}</span><span class="muted">${fdate(DB.releases.get(r)?.ts || Date.now())}</span></div>`).join('') : '<div class="small muted">هنوز منتشر نشده</div>'}<div class="row mt12"><a class="btn sm" href="#/c/product?view=table">مرور محصولات</a><a class="btn sm" href="#/p/outputs">${icon('archive', 13)} بسته‌های خروجی</a></div></div>`; }).join('')}</div>`;
  };
  bind(c, { pub: () => go('#/outputs?wizard=1') });
  draw();
}, 'products');

route(/^#\/p\/outputs$/, (c) => {
  const S = window.SAMPLE_DK;
  c.innerHTML = productSubnav('out') + pageHead({ crumb: ['محصولات', 'کاتالوگ محصولات'], title: 'خروجی‌ها', sub: 'مرجع کامل خروجی گرفتن از داده‌های خام: هر بسته فایل‌های JSON، CSV و Excel (برگه‌های products، specifications و info) به‌همراه پوشه‌ی تصاویر بدون پس‌زمینه و ترازشده به ازای هر اسلاگ، و یک ZIP. خدمات و پکیج‌ها هم بسته‌ی خروجی را با همین ساختار می‌سازند.' })
    + `<div class="card mb12">${tableHTML([{ label: 'بسته', r: (x) => `<b class="ltr">${esc(x.n)}</b>` }, { label: 'منبع', r: (x) => x.src }, { label: 'ردیف', num: true, r: (x) => fa(x.rows) }, { label: 'تصویر', num: true, r: (x) => fa(x.img) }, { label: 'زمان', r: (x) => x.t }, { label: '', r: () => '<span class="chip ok">ZIP</span> <span class="chip">JSON</span> <span class="chip">CSV</span> <span class="chip">XLSX</span>' }], [{ id: 1, n: S?.name || 'digikala__aman__6items__1405-08-27_0321', src: 'بانک DS-14050827-0321-F954', rows: 6, img: 31, t: '۷ آذر ۱۴۰۵، ۰۵:۱۵' }])}</div>`
    + outputPackageHTML(S?.name || 'export', S?.items.length || 0, S?.info, S?.items[0], false);
}, 'products');
