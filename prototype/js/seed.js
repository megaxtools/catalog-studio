/* ساخت پایگاه داده‌ی پروتوتایپ از داده‌ی مرجع (window.MC) + پیکربندی پیش‌فرض */
'use strict';
const liList = (html) => String(html || '').match(/<li>([\s\S]*?)<\/li>/g)?.map((x) => x.replace(/<[^>]+>/g, '').trim()) || String(html || '').split('\n').map((x) => x.replace(/^[-•]\s*/, '').trim()).filter(Boolean);
const PERIOD = '۱۴۰۵ نیمه‌ی اول';

function buildTaxonomy() {
  const T = MC.taxonomy;
  DB.tax = new Col('tax', T.nodes.map((n) => ({ ...n })));
  DB.rels = new Col('rels', T.edges.filter((e) => e[2] !== 'pkg').map(([a, b, t], i) => ({ id: 'e' + i, a, b, t, src: 'import' })));
  DB.reltypes = new Col('reltypes', [
    { id: 'compat', n: 'سازگاری با خودرو', from: 'محصول، خدمت', to: 'خودرو', card: 'چند به چند', origin: 'computed', color: '#16D4B1', logic: 'از «قاعده‌ی سازگاری» هر رکورد محاسبه می‌شود (همه، طبقه، ویژگی، خودروی مشخص، مجموعه). خود پیوندها ذخیره و ایندکس می‌شوند تا پرونده‌ی خودرو سریع باشد.', out: 'compatible_vehicles', edit: 'از ویرایشگر سازگاری هر رکورد' },
    { id: 'pkgcompat', n: 'سازگاری پکیج', from: 'پکیج', to: 'خودرو', card: 'چند به چند', origin: 'computed', color: '#13DB7A', logic: 'اشتراک سازگاری اجزای اجباری پکیج؛ اگر پکیج قاعده‌ی محدودکننده داشته باشد با آن هم اشتراک گرفته می‌شود. اجزای اختیاری اثری ندارند.', out: 'compatible_vehicles', edit: 'از اجزای پکیج یا قاعده‌ی محدودکننده' },
    { id: 'comp', n: 'جزء پکیج', from: 'پکیج', to: 'خدمت، جایگاه کالا', card: 'یک به چند', origin: 'manual', color: '#4F39F6', logic: 'هر پکیج از خدمات و جایگاه‌های کالا ساخته می‌شود؛ اجباری یا اختیاری، با تعداد. در عرضه، کسب‌وکار برای هر جایگاه یک کالای مشخص انتخاب می‌کند.', out: 'services / products', edit: 'زبانه‌ی «اجزا» در پکیج' },
    { id: 'member', n: 'عضویت در زیردسته', from: 'خدمت', to: 'زیردسته‌ی کسب‌وکاری', card: 'چند به یک', origin: 'manual', color: '#FF7940', logic: 'هر خدمت دقیقاً یک زیردسته‌ی اصلی دارد؛ گروه از روی زیردسته معلوم است. ارجاع با شناسه است، پس تغییر نام چیزی را نمی‌شکند.', out: 'category_slug', edit: 'فیلد «زیردسته» در خدمت یا کشیدن در درخت' },
    { id: 'pcat', n: 'دسته‌ی محصول', from: 'محصول', to: 'دسته‌ی کالا', card: 'چند به یک', origin: 'manual', color: '#3884FF', logic: 'جای هر محصول در درخت کالا؛ هنگام اسکرپ از breadcrumb منبع پیشنهاد می‌شود.', out: 'category_slug', edit: 'فیلد «دسته» در محصول' },
    { id: 'use', n: 'کالای مصرفی', from: 'زیردسته‌ی کسب‌وکاری', to: 'دسته‌ی کالا', card: 'چند به چند', origin: 'import', color: '#EE2CD1', logic: 'کالایی که در خدمات این زیردسته مصرف می‌شود. در پکیج‌سازی به‌عنوان جایگاه کالا پیشنهاد می‌شود.', out: 'consumable_categories', edit: 'همین صفحه یا درخت دسته‌ها' },
    { id: 'inst', n: 'کالای نصبی', from: 'زیردسته‌ی کسب‌وکاری', to: 'دسته‌ی کالا', card: 'چند به چند', origin: 'import', color: '#F13070', logic: 'قطعه‌ای که در خدمت نصب می‌شود؛ پیشنهاد «خرید + نصب» در مگا کارز از همین می‌آید.', out: 'installable_categories', edit: 'همین صفحه' },
    { id: 'equip', n: 'تجهیزات اجرا', from: 'زیردسته‌ی کسب‌وکاری', to: 'دسته‌ی کالا', card: 'چند به چند', origin: 'import', color: '#71717A', logic: 'ابزار لازم کسب‌وکار برای ارائه‌ی خدمت (مثل جک و خرک). در کاتالوگ مشتری نمی‌آید.', out: '—', edit: 'همین صفحه' },
    { id: 'xs', n: 'پیشنهاد جانبی', from: 'زیردسته‌ی کسب‌وکاری', to: 'دسته‌ی کالا', card: 'چند به چند', origin: 'import', color: '#FFCF33', logic: 'فروش مکمل در کنار خدمت.', out: 'cross_sell_categories', edit: 'همین صفحه' },
    { id: 'sells', n: 'سبد فروشنده', from: 'نوع فروشنده', to: 'گروه کالا', card: 'چند به چند', origin: 'import', color: '#3556DB', logic: 'گروه‌های کالایی که هر نوع فروشنده به‌صورت پیش‌فرض می‌فروشد.', out: 'default_groups', edit: 'همین صفحه' },
    { id: 'adj', n: 'گروه همسایه', from: 'نوع فروشنده', to: 'گروه کالا', card: 'چند به چند', origin: 'import', color: '#49D1FF', logic: 'گروه‌هایی که با درخواست فروشنده خودکار باز می‌شوند.', out: 'adjacent_groups', edit: 'همین صفحه' },
    { id: 'parent', n: 'زیرمجموعه‌ی گروه', from: 'زیرگروه یا دسته‌ی کالا', to: 'گروه', card: 'چند به یک', origin: 'manual', color: '#A1A1AA', logic: 'جای هر زیرگروه یا دسته در درخت؛ با کشیدن در صفحه‌ی دسته‌بندی‌ها عوض می‌شود و رکوردهای زیرش همراهش می‌روند.', out: 'parent_slug', edit: 'کشیدن در درخت دسته‌بندی‌ها' },
    { id: 'pkggrp', n: 'گروه پکیج', from: 'پکیج', to: 'گروه کسب‌وکاری', card: 'چند به یک', origin: 'import', color: '#EE2CD1', logic: 'هر پکیج در یکی از گروه‌های G01 تا G07 کاتالوگ پکیج‌ها ۱.۱ است.', out: 'group.code', edit: 'فیلد «گروه» در پکیج' },
    { id: 'related', n: 'خدمات مرتبط', from: 'خدمت', to: 'خدمت', card: 'چند به چند', origin: 'import', color: '#A1A1AA', logic: 'پیشنهاد متقابل در صفحه‌ی خدمت؛ AI هم پیشنهاد می‌دهد (تا تأیید، «پیشنهاد»).', out: 'related_services', edit: 'زبانه‌ی ارتباطات خدمت' },
    { id: 'pvar', n: 'متغیر قیمت وابسته به خودرو', from: 'متغیر قیمت', to: 'طبقه یا ویژگی خودرو', card: 'یک به یک', origin: 'manual', color: '#C98A00', logic: 'مثلاً «تیپ کارواش (اتحادیه)» به طبقه‌ی «تیپ کارواش» وصل است؛ قیمت هر خودرو از خانه‌ی جدول همان مقدار خوانده می‌شود.', out: 'service_variables', edit: 'صفحه‌ی قیمت‌گذاری' },
  ]);
}

function compatSuggest(title) {
  const r = (groups) => ({ mode: 'rules', groups, exclude: [], sug: true });
  if (/اتوماتیک/.test(title) && !/کارواش/.test(title)) return r([[{ t: 'attr', k: 'transmission', v: ['اتوماتیک', 'CVT', 'دوکلاچه'] }]]);
  if (/دو دیفرانسیل/.test(title)) return r([[{ t: 'attr', k: 'drive', v: ['چهارچرخ'] }]]);
  if (/چادر|وینچ|آفرود/.test(title)) return r([[{ t: 'dim', k: 'body', v: ['وانت', 'شاسی بلند'] }]]);
  if (/گازسوز|دوگانه|CNG/.test(title)) return r([[{ t: 'attr', k: 'fuel', v: ['دوگانه‌سوز'] }]]);
  if (/هیبرید|برقی و هیبرید/.test(title)) return r([[{ t: 'attr', k: 'fuel', v: ['هیبرید', 'هیبرید پلاگین', 'برقی'] }]]);
  if (/خودروهای خاص/.test(title)) return r([[{ t: 'dim', k: 'economic', v: ['لوکس'] }]]);
  return null;
}

// قیمت مصوب استانی: سراسری از فایل؛ یک استان نمونه‌ی نمایشی برای نشان دادن جدول جدا (برچسب «نمونه»)
function demoProv(it) {
  if (!it.table) return {};
  const t = Object.fromEntries(Object.entries(it.table).map(([k, v]) => [k, { ...v, amount: v.amount ? Math.round(v.amount * 0.9 / 10000) * 10000 : v.amount }]));
  return { ESF: { table: t, src: 'union', demo: true, note: 'نمونه‌ی نمایشی: نرخ اتحادیه‌ی استان اصفهان', by: 'سیستم', ts: Date.now() - 864e5 } };
}
function buildServices() {
  const tax = DB.tax.all();
  const catBy = new Map(tax.filter((n) => n.k === 'category').map((n) => [n.s, n.id]));
  const iaBy = new Map(tax.filter((n) => n.k === 'service').map((n) => [n.s, n]));
  const approvedBySvc = new Map();
  for (const g of MC.packages.groups) for (const p of g.packages) if (p.approved_rates && p.services?.length === 1) approvedBySvc.set(p.services[0].slug, p.approved_rates);
  const out = [];
  for (const x of MC.services) {
    CAT.set('svc-' + x.id, { rel: 'r1', file: 'services.json', data: x });
    const ia = iaBy.get(x.slug) || {};
    const sug = compatSuggest(x.title);
    let compat = { mode: 'all', groups: [], exclude: [] };
    if (x.compatibility_mode === 'class') compat = { mode: 'all', groups: [], exclude: [], legacy: x.vehicle_class_ids };
    if (sug) compat = sug;
    const min = x.min_price != null ? Math.round(+x.min_price) : null;
    let items = [];
    if (x.pricing_mode === 'regulated') {
      const ar = approvedBySvc.get(x.slug);
      items = [{ id: 'p1', role: 'approved', model: 'approved', vals: { amount: min, ref: 'اتحادیه' }, period: PERIOD, src: 'file', conf: 'low' }];
      if (ar && /کارواش/.test(ar.variable)) items[0] = { ...items[0], axis: 'carwash', table: Object.fromEntries(ar.rates.map((r) => [r.value, { amount: r.rate }])) };
      items[0].byProv = demoProv(items[0]);
    } else items = [{ id: 'p1', role: 'base', model: 'min', vals: { min }, period: PERIOD, src: 'file', conf: 'low' }];
    const rec = {
      id: 'svc-' + x.id, kind: 'service', slug: x.slug, title: x.title, short: x.short_description || '', long: x.long_description || '', vendorDesc: x.vendor_description || '',
      cat: catBy.get(x.category_slug) || null, panelStatus: x.status, loc: x.location_type, visit: !!x.is_visit, reqVeh: !!x.requires_vehicle_at_booking, supp: !!x.allows_supplement_payment,
      images: (x.image_keys || []).map((k) => ({ key: k, mode: 'clay', src: 'panel', ok: true })),
      specs: (x.specifications || []).sort((a, b) => a.sort_order - b.sort_order).map((s) => ({ k: s.key, v: s.value, g: s.spec_group })),
      udo: liList(x.user_do_and_donts_description), vdo: liList(x.vendor_do_and_donts_description), udoT: x.user_do_and_donts_title || '', vdoT: x.vendor_do_and_donts_title || '',
      inc: ia.i || [], exc: ia.e || [], add: ia.a || [], cond: ia.c || [], pay: ia.pay || null,
      compat, price: { on: true, items, rules: { vendorSets: x.pricing_mode !== 'regulated', maxDisc: x.max_discount_percent, maxVip: x.max_vip_percent, visitOnly: !!x.is_visit, payment: 'reserve' } },
      origin: { t: 'file', name: 'MC_CAT_services v1.1.0', at: '۱۴۰۵/۰۹/۰۴' }, created: Date.now() - 864e5 * 3,
    };
    out.push(rec);
  }
  return out;
}

function buildProductsAndPackages() {
  const tax = DB.tax.all();
  const pcatBy = new Map(tax.filter((n) => n.k === 'pcat').map((n) => [n.s, n.id]));
  const grpBy = new Map(tax.filter((n) => n.k === 'group').map((n) => [n.id, n.id]));
  const svcBy = new Map(DB.services.all().map((s) => [s.slug, s.id]));
  const prods = new Map(), pkgs = [];
  for (const g of MC.packages.groups) for (const x of g.packages) {
    for (const sl of x.products || []) for (const cp of sl.catalog_products || []) if (!prods.has(cp.slug)) {
      CAT.set('prd-' + cp.slug, { rel: 'r1', file: 'service-packages.json (کالای کاتالوگ)', data: { ...cp, category: sl.category, category_name: sl.category_name, used_in_package: x.slug } });
      prods.set(cp.slug, {
        id: 'prd-' + cp.slug, kind: 'product', slug: cp.slug, title: cp.name, short: '', long: '', unit: cp.unit, brand: '', cat: pcatBy.get(sl.category) || null,
        images: [], specs: [], compat: { mode: 'all', groups: [], exclude: [] },
        price: { on: true, items: cp.price_guide ? [{ id: 'p1', role: 'guide', model: 'guide', vals: { min: cp.price_guide.min, max: cp.price_guide.max, note: 'راهنمای کاتالوگ' }, period: PERIOD, src: 'file', conf: 'low' }] : [], rules: { vendorSets: true } },
        origin: { t: 'file', name: 'MC_CAT_service-packages v1.1 (کالای کاتالوگ)', at: '۱۴۰۵/۰۸/۱۱' }, generic: true, created: Date.now() - 864e5 * 3,
      });
    }
    CAT.set('pkg-' + x.slug, { rel: 'r1', file: 'service-packages.json', data: x });
    const ud = x.user_dos_donts || {}, vd = x.vendor_dos_donts || {};
    let items = [];
    if (x.pricing_type === 'approved' && x.approved_rates) {
      const axis = /کارواش/.test(x.approved_rates.variable) ? 'carwash' : /اصالت/.test(x.approved_rates.variable) ? 'origin' : 'carwash';
      items = [{ id: 'p1', role: 'approved', model: 'approved', axis, table: Object.fromEntries(x.approved_rates.rates.map((r) => [r.value, { amount: r.rate }])), period: PERIOD, src: 'file', conf: 'low' }];
      items[0].byProv = demoProv(items[0]);
    } else if (x.price_model === 'labor_products') items = [{ id: 'p1', role: 'labor', model: 'labor_products', vals: { min: x.labor_guide?.min, max: x.labor_guide?.max }, period: PERIOD, src: 'file', conf: 'low' }];
    else if (x.price_model === 'sum') items = [{ id: 'p1', role: 'base', model: 'sum', vals: { off: 0 }, period: PERIOD, src: 'file', conf: 'low' }];
    else if (x.pricing_type === 'visit') items = [{ id: 'p1', role: 'visit', model: 'visit', vals: { fee: x.labor_guide?.min || null }, period: PERIOD, src: 'file', conf: 'low' }];
    else items = [{ id: 'p1', role: 'guide', model: 'guide', vals: { min: x.labor_guide?.min, max: x.labor_guide?.max }, period: PERIOD, src: 'file', conf: 'low' }];
    pkgs.push({
      id: 'pkg-' + x.slug, kind: 'package', slug: x.slug, title: x.name, short: x.short || '', long: x.description || '', grp: grpBy.get(x.group?.code) || x.group?.code, cat: x.group?.code,
      pkgKind: x.kind, panelStatus: x.status,
      comps: (x.services || []).map((s) => ({ ref: svcBy.get(s.slug) || null, slug: s.slug, n: s.name, req: !!s.required, qty: 1 })),
      slots: (x.products || []).map((sl) => ({ cat: pcatBy.get(sl.category), catSlug: sl.category, n: sl.category_name, req: !!sl.required, alt: sl.alternative_group, items: (sl.catalog_products || []).map((c) => 'prd-' + c.slug) })),
      extras: x.package_items || [], dur: x.duration_minutes, svars: x.service_variables || [], titleTpl: x.offer_title_template || '', titleEx: x.offer_title_example || '',
      udo: ud.do || [], udont: ud.dont || [], uba: ud.before_after || [], vdo: vd.do || [], vdont: vd.dont || [], seo: x.seo || {}, steps: x.offer_steps || [],
      images: [], compat: { mode: 'derived' },
      price: { on: true, items, rules: { vendorSets: x.pricing_type !== 'approved', visitOnly: x.pricing_type === 'visit', payment: x.pricing_type === 'visit' ? 'reserve' : 'full' } },
      origin: { t: 'file', name: 'MC_CAT_service-packages v1.1', at: '۱۴۰۵/۰۸/۱۱' }, created: Date.now() - 864e5 * 3,
    });
  }
  // محصولات نمونه‌ی اسکرپ‌شده (ساختگی، برای نمایش مرز «خام / کاری / کاتالوگ»)
  const m206 = DB.models.all().filter((m) => /^(206|207|رانا)/.test(m.n)).map((m) => ({ l: 'm', id: m.id }));
  const demo = [
    ['فیلتر روغن موتور مناسب پژو 206 تیپ 2 و 5 کد 1109', 'oil-filter', 385000, 3, 'فیلتر روغن', 'مناسب برای پژو ۲۰۶، ۲۰۷ و رانا', 'ready'],
    ['فیلتر هوا پژو 405 و پارس – بسته 1 عددی', 'air-filter', 290000, 1, 'فیلتر هوا', 'پژو ۴۰۵، پارس، سمند', 'fix'],
    ['روغن موتور 10W40 SN چهار لیتری', 'engine-oil', 1850000, 4, 'روغن موتور', 'خودروهای بنزینی', 'review'],
    ['لنت ترمز جلو پراید ۱۳۱ و ۱۱۱', 'brake-pad', 620000, 2, 'لنت ترمز', 'پراید ۱۳۱، ۱۱۱، ۱۴۱', 'work'],
    ['باتری 60 آمپر ساعت سیلد', 'battery', 4900000, 2, 'باتری', 'اغلب خودروهای سواری', 'raw'],
    ['شمع موتور ایریدیوم سری 4 عددی', 'spark-plug', 2400000, 0, 'شمع', 'پژو، سمند، دنا', 'raw'],
  ];
  const out = [...prods.values()];
  out.forEach((p, i) => { p.stage0 = i % 4 === 0 ? 'work' : 'raw'; });
  demo.forEach(([t, cat, price, nimg, cn, fit, st], i) => {
    const id = 'prd-demo-' + (i + 1), slug = 'demo-' + slugify(cat) + '-' + (i + 1);
    const raw = { source: 'دیجی‌کالا (نمونه‌ی ساختگی)', url: 'https://example.com/product/' + (1000 + i), title: t, price, images: Array.from({ length: nimg }, (_, k) => `image_${k + 1}.jpg`), breadcrumb: ['خودرو', 'لوازم یدکی', cn], specs: [['مناسب برای', fit], ['وزن', '—']], scraped_at: '۱۴۰۵/۰۹/۰۶ ۰۲:۱۴' };
    RAW.products.set(id, raw);
    const cleaned = st === 'raw' ? t : t.replace(/\s*–.*$/, '').replace(/کد \d+/, '').replace(/(\d)/g, (d) => FAD[d]).trim();
    out.push({
      id, kind: 'product', slug, title: cleaned, short: st === 'raw' ? '' : `${cn} با کیفیت استاندارد، مناسب ${fit}.`, long: ['ready', 'review'].includes(st) ? `${cleaned} برای ${fit}. پیش از خرید، مشخصات را با دفترچه‌ی خودرو تطبیق دهید. نصب این قطعه در کسب‌وکارهای مگا کارز هم قابل رزرو است.` : '',
      unit: 'عدد', brand: st === 'raw' ? '' : 'برند نمونه', cat: pcatBy.get(cat) || null,
      images: Array.from({ length: nimg }, (_, k) => ({ key: `image_${k + 1}.jpg`, mode: 'real', src: 'scrape', ok: st === 'ready' })),
      specs: [{ k: 'مناسب برای', v: fit, g: 'fit' }], compat: i === 0 ? { mode: 'rules', groups: [[{ t: 'veh', v: m206 }]], exclude: [], sug: false } : { mode: 'none', groups: [], exclude: [] },
      price: { on: true, items: [{ id: 'p1', role: 'guide', model: 'avg', vals: { avg: price, min: Math.round(price * 0.85), max: Math.round(price * 1.2), n: 6 }, period: PERIOD, src: 'scrape', conf: 'mid' }], rules: { vendorSets: true } },
      origin: { t: 'scrape', name: 'دیجی‌کالا — نمونه‌ی ساختگی پروتوتایپ', at: '۱۴۰۵/۰۹/۰۶' }, demo: true, stage0: st, created: Date.now() - 864e5,
    });
  });
  return { products: out, packages: pkgs };
}

function initStages() {
  // انتشار پایه r1 = همان فایل‌های JSON نهایی (کاتالوگ فعلی پنل، همراه پوشه‌ی تصاویر). پیش‌نویس کاری روی آن‌ها کار می‌کند.
  const st = Store.load('stages', null);
  if (st) { for (const [id, v] of Object.entries(st)) { const c = colOf(id); if (c && c.get(id)) c.get(id).stage = v.stage, c.get(id).rel = v.rel, c.get(id).dirty = v.dirty; } return; }
  for (const r of DB.services.all()) {
    r.rel = 'r1'; r.dirty = !!r.compat.sug || Price.provCount(r) > 0;
    if (!r.dirty) { r.stage = 'live'; continue; }
    const e = Eval.run(r); r.stage = e.suggest === 'ready' ? 'review' : e.suggest;
    if (r.price.items[0]?.vals?.min > 1e8) r.stage = 'fix';
  }
  for (const r of DB.packages.all()) { r.rel = 'r1'; r.dirty = Price.provCount(r) > 0; r.stage = r.dirty ? 'review' : 'live'; }
  for (const r of DB.products.all()) { if (CAT.has(r.id)) { r.rel = 'r1'; r.stage = 'live'; r.dirty = false; } else { r.stage = r.stage0 || 'raw'; r.rel = null; } }
  saveStages();
}
function colOf(id) { return id.startsWith('svc-') ? DB.services : id.startsWith('pkg-') ? DB.packages : id.startsWith('prd-') ? DB.products : null; }
function saveStages() {
  const o = {}; for (const c of [DB.services, DB.packages, DB.products]) for (const r of c.all()) o[r.id] = { stage: r.stage, rel: r.rel, dirty: r.dirty };
  Store.save('stages', o);
}
function setStage(rec, stage, note = '') {
  const c = colOf(rec.id), from = rec.stage;
  c.update(rec.id, { stage, dirty: stage === 'live' ? false : rec.dirty });
  const r = c.get(rec.id); r.stage = stage; saveStages();
  Rev.add({ ent: rec.kind, id: rec.id, title: rec.title, changes: [{ f: 'مرحله', from: STAGES.find((s) => s.k === from)?.n, to: STAGES.find((s) => s.k === stage)?.n }], note });
}
function saveRecord(rec, patch, note = '') {
  const c = colOf(rec.id); const before = c.get(rec.id);
  const changes = Object.keys(patch).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(patch[k])).map((k) => ({ f: FIELD_LABELS[k] || k, from: shortVal(before[k]), to: shortVal(patch[k]) }));
  if (!changes.length) return false;
  const extra = {};
  if (before.stage === 'live') { extra.dirty = true; extra.stage = 'work'; } else if (before.stage === 'raw') extra.stage = 'work';
  c.update(rec.id, { ...patch, ...extra }); saveStages();
  Rev.add({ ent: rec.kind, id: rec.id, title: patch.title || before.title, changes, note });
  Log.add('info', `ویرایش ${KINDS[rec.kind]?.n || ''} «${before.title}» (${faDigits(changes.length)} فیلد)`, 'ui');
  return true;
}
const shortVal = (v) => { if (v == null) return '—'; if (Array.isArray(v)) return faDigits(v.length) + ' مورد'; if (typeof v === 'object') return 'ساختار'; const s = String(v); return s.length > 60 ? s.slice(0, 60) + '…' : s; };
const FIELD_LABELS = { title: 'عنوان', slug: 'اسلاگ', short: 'توضیح کوتاه', long: 'شرح کامل', vendorDesc: 'شرح برای کسب‌وکار', cat: 'دسته', images: 'تصاویر', compat: 'سازگاری', price: 'قیمت', specs: 'مشخصات', udo: 'بایدهای مشتری', vdo: 'بایدهای کسب‌وکار', inc: 'شامل', exc: 'شامل نمی‌شود', add: 'افزودنی‌ها', cond: 'شرایط', brand: 'برند', comps: 'اجزای خدمت', slots: 'جایگاه‌های کالا', unit: 'واحد' };

function buildConfig() {
  const C = (crit) => crit.map(([n, type, field, w, req, extra = {}]) => ({ id: uid('c'), n, type, field, w, req, ...extra }));
  DB.frameworks = new Col('frameworks', [
    { id: 'fw-service', kind: 'service', n: 'چارچوب خدمات', th: 80, human: true, goal: 'خدمتی که کاربر مگا کارز بتواند بدون پرسش اضافه رزرو کند و کسب‌وکار بداند دقیقاً چه چیزی را عرضه می‌کند.', crit: C([['عنوان', 'filled', 'title', 3, true], ['توضیح کوتاه دست‌کم ۴۰ نویسه', 'minlen', 'short', 2, false, { n: 40 }], ['شرح کامل دست‌کم ۱۲۰ نویسه', 'minlen', 'long', 2, false, { n: 120 }], ['زیردسته‌ی کسب‌وکاری', 'cat', null, 3, true], ['دست‌کم سه قلم «شامل»', 'mincount', 'inc', 2, false, { n: 3 }], ['تصویر شاخص', 'img', null, 3, true, { n: 1 }], ['مدل قیمت', 'price', null, 3, true], ['دست‌کم یک خودروی سازگار', 'compat', null, 3, true, { n: 1 }], ['بایدهای مشتری', 'mincount', 'udo', 1, false, { n: 1 }], ['بدون نام رقیب یا «شعبه»', 'forbidden', null, 1, true, { words: ['شعبه', 'دیجی‌کالا', 'اسنپ'] }]]) },
    { id: 'fw-product', kind: 'product', n: 'چارچوب محصولات', th: 80, human: false, goal: 'محصولی که خریدار بتواند با اطمینان از سازگاری با خودرویش انتخاب کند.', crit: C([['عنوان', 'filled', 'title', 3, true], ['دست‌کم دو تصویر', 'img', null, 3, true, { n: 2 }], ['تصویر تأییدشده', 'imgok', null, 2, false], ['توضیحات دست‌کم ۱۵۰ نویسه', 'minlen', 'long', 2, false, { n: 150 }], ['دسته‌ی کالا', 'cat', null, 3, true], ['برند', 'filled', 'brand', 2, true], ['مشخصات فنی', 'mincount', 'specs', 1, false, { n: 1 }], ['خودروهای سازگار', 'compat', null, 3, true, { n: 1 }], ['راهنمای قیمت', 'price', null, 1, false], ['بدون واژه‌ی ممنوع', 'forbidden', null, 1, true, { words: ['شعبه', 'دیجی‌کالا'] }]]) },
    { id: 'fw-package', kind: 'package', n: 'چارچوب پکیج‌ها', th: 85, human: true, goal: 'پکیجی که اجزا، قیمت و خودروهای سازگارش بدون ابهام از اجزا ساخته شود.', crit: C([['دست‌کم دو جزء', 'mincount', 'comps', 2, false, { n: 2 }], ['قیمت', 'price', null, 3, true], ['خودروی سازگار از اجزا', 'compat', null, 3, true, { n: 1 }], ['تصویر شاخص', 'img', null, 2, false, { n: 1 }], ['توضیح دست‌کم ۸۰ نویسه', 'minlen', 'long', 2, false, { n: 80 }], ['بایدهای مشتری', 'mincount', 'udo', 1, false, { n: 1 }]]) },
    { id: 'fw-vehicle', kind: 'vehicle', n: 'چارچوب خودروها', th: 70, human: false, goal: 'واحد خودرویی که خدمات و قطعات وابسته به مشخصه‌ها بتوانند درست به آن وصل شوند.', crit: C([['کلاس بدنه', 'dim', 'body', 3, true], ['تیپ کارواش', 'dim', 'carwash', 2, false], ['تیپ کارشناسی', 'dim', 'inspection', 2, false], ['نوع سوخت', 'attr', 'fuel', 2, false], ['نوع گیربکس', 'attr', 'transmission', 2, false], ['تعداد سیلندر', 'attr', 'cylinders', 1, false], ['سال شروع تولید', 'attr', 'year_from', 1, false]]) },
  ]);
  const N = (id, type, x, y, cfg = {}) => ({ id, type, x, y, cfg });
  DB.workflows = new Col('workflows', [
    { id: 'wf1', n: 'پردازش محصول خام تا کاتالوگ', kind: 'product', on: true, trigger: 'ورود داده‌ی خام', runs: 38, last: { ts: Date.now() - 18e5, ok: 12, fail: 1 }, desc: 'جریان نمونه‌ی مدیر محصول: استخراج، تصویر، توضیحات AI، ارزیابی، بازبینی.',
      nodes: [N('n1', 'trig_import', 380, 30, { src: 'هر اسکرپر محصول' }), N('n2', 'extract', 380, 130), N('n3', 'cond', 380, 230, { expr: 'images >= 2' }), N('n4', 'stage', 140, 340, { stage: 'fix' }), N('n5', 'gen_image', 140, 440, { mode: 'real', count: 2 }), N('n6', 'ai_fill', 380, 540, { fields: 'long, short', skill: 'لحن مگا کارز' }), N('n7', 'evaluate', 380, 640, { fw: 'fw-product' }), N('n8', 'cond', 380, 740, { expr: 'score >= 80 and not blocked' }), N('n9', 'human', 140, 850, { role: 'بازبین و تأییدکننده' }), N('n10', 'stage', 380, 950, { stage: 'ready' })],
      edges: [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n6', 'yes'], ['n3', 'n4', 'no'], ['n4', 'n5'], ['n5', 'n6'], ['n6', 'n7'], ['n7', 'n8'], ['n8', 'n10', 'yes'], ['n8', 'n9', 'no'], ['n9', 'n10']] },
    { id: 'wf2', n: 'تأیید خودکار خدمت', kind: 'service', on: true, trigger: 'ویرایش رکورد', runs: 211, last: { ts: Date.now() - 36e5, ok: 4, fail: 0 }, desc: 'نبود تصویر ← آیکون سه‌بعدی؛ ارزیابی؛ بدون خطای اجباری ← بازبینی.',
      nodes: [N('n1', 'trig_edit', 380, 30), N('n2', 'cond', 380, 130, { expr: 'images >= 1' }), N('n3', 'gen_image', 140, 240, { mode: 'clay', count: 1 }), N('n4', 'evaluate', 380, 350, { fw: 'fw-service' }), N('n5', 'cond', 380, 450, { expr: 'not blocked' }), N('n6', 'stage', 140, 560, { stage: 'fix' }), N('n7', 'stage', 620, 560, { stage: 'review' })],
      edges: [['n1', 'n2'], ['n2', 'n4', 'yes'], ['n2', 'n3', 'no'], ['n3', 'n4'], ['n4', 'n5'], ['n5', 'n7', 'yes'], ['n5', 'n6', 'no']] },
    { id: 'wf3', n: 'تکمیل ویژگی‌های خودرو', kind: 'vehicle', on: true, trigger: 'زمان‌بندی (هر شب ۰۲:۰۰)', runs: 7, last: { ts: Date.now() - 6e6, ok: 48, fail: 3 }, desc: 'هر شب ویژگی‌های خالی را با AI پیشنهاد می‌دهد و به صف تأیید کارشناس داده‌ی خودرو می‌فرستد.',
      nodes: [N('n1', 'trig_cron', 380, 30, { cron: '0 2 * * *' }), N('n2', 'ai_fill', 380, 140, { fields: 'fuel, transmission, cylinders', skill: 'بدون ادعای بی‌منبع' }), N('n3', 'human', 380, 250, { role: 'کارشناس داده‌ی خودرو' }), N('n4', 'recompute', 380, 360)],
      edges: [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4']] },
    { id: 'wf4', n: 'بازمحاسبه‌ی قیمت پکیج‌ها پس از تغییر قیمت کالا', kind: 'package', on: false, trigger: 'Webhook ورودی', runs: 0, last: null, desc: 'جریان میان‌بخشی: تغییر قیمت کالا ← محاسبه‌ی قیمت پکیج‌های وابسته ← اعلان.',
      nodes: [N('n1', 'trig_hook', 380, 30), N('n2', 'price', 380, 140), N('n3', 'notify', 380, 250, { to: 'کارشناس قیمت' })], edges: [['n1', 'n2'], ['n2', 'n3']] },
  ]);
  DB.wftemplates = [
    ['wf1', 'محصول خام تا کاتالوگ', 'نمونه‌ی کامل با شرط تصویر و ارزیابی'], ['wf2', 'تصویر خدمات بی‌تصویر', 'آیکون سه‌بعدی و ارسال به بازبینی'], ['wf3', 'تکمیل ویژگی‌های خودرو', 'پیشنهاد AI و صف تأیید'], ['rel', 'انتشار شبانه', 'هر شب، آماده‌ها را منتشر و Webhook بزن'],
  ];

  DB.schemas = new Col('schemas', [
    { id: 'sc-svc-final', kind: 'service', stage: 'final', n: 'خدمت — کاتالوگ نهایی (قالب درون‌ریزی پنل)', ver: 4, used: ['قالب «درون‌ریزی خدمات پنل»', 'مرحله‌ی آماده‌ی انتشار'], fields: [
      ['هویت', 'id', 'شناسه', 'number', 'system', true], ['هویت', 'slug', 'اسلاگ', 'text', 'record:slug', true], ['هویت', 'title', 'عنوان خدمت', 'text', 'record:title', true],
      ['محتوا', 'short_description', 'توضیح کوتاه', 'longtext', 'ai:if_empty', false], ['محتوا', 'long_description', 'شرح کامل', 'longtext', 'ai:if_empty', false], ['محتوا', 'vendor_description', 'شرح برای کسب‌وکار', 'longtext', 'record:vendorDesc', false],
      ['دسته', 'category_slug', 'زیردسته', 'ref', 'taxonomy:category', true], ['تصویر', 'image_keys', 'تصویر شاخص', 'images', 'media:clay×1', true],
      ['مشخصات', 'specifications', 'جدول مشخصات', 'specs', 'record:specs', false], ['بایدها', 'user_do_and_donts_description', 'بایدها و نبایدهای مشتری', 'bullets', 'record:udo', false], ['بایدها', 'vendor_do_and_donts_description', 'بایدها و نبایدهای کسب‌وکار', 'bullets', 'record:vdo', false],
      ['قیمت', 'pricing_mode', 'حالت قیمت', 'enum', 'price:mode', true], ['قیمت', 'min_price', 'حداقل قیمت', 'money', 'price:min', false], ['قیمت', 'max_discount_percent', 'سقف تخفیف', 'number', 'price:rules.maxDisc', false],
      ['سازگاری', 'compatibility_mode', 'حالت سازگاری', 'enum', 'compat:mode', true], ['سازگاری', 'vehicle_class_ids', 'کلاس‌های خودرو', 'json', 'compat:class_ids', false], ['عرضه', 'location_type', 'محل ارائه', 'enum', 'const:at_vendor', true],
    ].map(([b, k, n, t, src, req]) => ({ id: uid('f'), b, k, n, t, src, req })) },
    { id: 'sc-svc-raw', kind: 'service', stage: 'raw', n: 'خدمت — داده‌ی خام', ver: 1, used: ['ورود از فایل', 'اسکرپر خدمات'], fields: [['منبع', 'source_title', 'عنوان منبع', 'text', 'raw:title', true], ['منبع', 'source_text', 'متن منبع', 'longtext', 'raw:text', false], ['منبع', 'source_price', 'قیمت منبع', 'money', 'raw:price', false], ['منبع', 'source_url', 'نشانی', 'text', 'raw:url', false]].map(([b, k, n, t, src, req]) => ({ id: uid('f'), b, k, n, t, src, req })) },
    { id: 'sc-pkg-final', kind: 'package', stage: 'final', n: 'پکیج — کاتالوگ پکیج‌ها ۱.۱', ver: 2, used: ['قالب «کاتالوگ پکیج‌ها»'], fields: [['هویت', 'slug', 'اسلاگ', 'text', 'record:slug', true], ['هویت', 'name', 'نام', 'text', 'record:title', true], ['ساختار', 'kind', 'نوع', 'enum', 'record:pkgKind', true], ['ساختار', 'services', 'اجزای خدمت', 'json', 'catalog:comps', true], ['ساختار', 'products', 'جایگاه‌های کالا', 'json', 'catalog:slots', false], ['قیمت', 'price_model', 'مدل قیمت', 'enum', 'price:model', true], ['قیمت', 'approved_rates', 'نرخ‌های مصوب', 'json', 'price:table', false], ['سازگاری', 'compatible_vehicles', 'خودروهای سازگار', 'vehicles', 'compat:expanded', true], ['تصویر', 'image', 'تصویر شاخص', 'image', 'media:clay×1', false], ['سئو', 'seo', 'سئو', 'json', 'ai:if_empty', false]].map(([b, k, n, t, src, req]) => ({ id: uid('f'), b, k, n, t, src, req })) },
    { id: 'sc-prd-final', kind: 'product', stage: 'final', n: 'محصول — کاتالوگ مگا کارز', ver: 7, used: ['قالب «محصولات مگا کارز (Excel)»'], fields: [['هویت', 'slug', 'اسلاگ', 'text', 'record:slug', true], ['هویت', 'title', 'عنوان', 'text', 'record:title', true], ['هویت', 'brand_slug', 'برند', 'ref', 'record:brand', true], ['دسته', 'category_slug', 'دسته‌ی کالا', 'ref', 'taxonomy:pcat', true], ['محتوا', 'description', 'توضیحات', 'longtext', 'ai:rewrite', false], ['تصویر', 'images', 'تصاویر', 'images', 'media:real×2', true], ['مشخصات', 'specs', 'مشخصات فنی', 'specs', 'raw:specs', false], ['سازگاری', 'compatible_vehicles', 'خودروهای سازگار', 'vehicles', 'compat:expanded', true], ['قیمت', 'price_guide', 'راهنمای قیمت', 'json', 'price:guide', false]].map(([b, k, n, t, src, req]) => ({ id: uid('f'), b, k, n, t, src, req })) },
  ]);
  DB.templates = new Col('templates', [
    { id: 'tp1', n: 'درون‌ریزی خدمات پنل', kind: 'service', schema: 'sc-svc-final', fmt: 'json + csv + xlsx + zip', compat: 'class', price: 'base + prices_by_province', filter: ['ready', 'live'], path: 'services/services.json', imgs: 'services/images/{image_key}' },
    { id: 'tp2', n: 'کاتالوگ پکیج‌ها', kind: 'package', schema: 'sc-pkg-final', fmt: 'json + csv + xlsx + zip', compat: 'expanded', price: 'all', filter: ['ready', 'live'], path: 'packages/service-packages.json', imgs: 'packages/{slug}/feature.png' },
    { id: 'tp3', n: 'محصولات مگا کارز (بسته‌ی پیشین)', kind: 'product', schema: 'sc-prd-final', fmt: 'json + csv + xlsx + zip', compat: 'expanded', price: 'guide', filter: ['ready', 'live'], path: '{source}__{brand}__{n}items__{date}.json', imgs: '{name}/{slug}/feature.png • gallery_{n}.png' },
    { id: 'tp4', n: 'بانک خودرو برای پنل', kind: 'vehicle', schema: null, fmt: 'json', compat: '-', price: '-', filter: [], path: 'vehicles/vehicles.json', imgs: '' },
    { id: 'tp5', n: 'ماتریس سازگاری خودرو × خدمت', kind: 'service', schema: null, fmt: 'csv', compat: 'matrix', price: 'per-vehicle', filter: ['ready', 'live'], path: 'matrix/vehicle-service.csv', imgs: '' },
  ]);
  DB.releases = new Col('releases', [{ id: 'r1', n: 'r1 — کاتالوگ نهایی فعلی (services.json و service-packages.json با پوشه‌ی تصاویر)', ts: Date.now() - 864e5 * 3, by: 'سیستم', counts: { service: 184, package: 67, product: 49 }, diff: { add: 300, chg: 0, del: 0 }, tpls: ['tp1', 'tp2'], size: '۲٫۴ مگابایت + ۱۷۴ تصویر' }]);

  DB.roles = new Col('roles', [
    { id: 'admin', n: 'مدیر کل', d: 'دسترسی کامل؛ قفل', color: '#4F39F6', lock: true, perms: allPerms() },
    { id: 'editor', n: 'ویراستار محتوا', d: 'تکمیل و ویرایش کاتالوگ؛ بدون تأیید و انتشار', color: '#2563EB', perms: permsFor({ review: ['view'], vehicles: ['view'], products: ['view', 'create', 'edit', 'io'], services: ['view', 'create', 'edit', 'io'], packages: ['view', 'create', 'edit', 'io'], taxonomy: ['view'], relations: ['view'], media: ['view', 'create'], schemas: ['view'], evaluation: ['view'] }) },
    { id: 'reviewer', n: 'بازبین و تأییدکننده', d: 'صف بازبینی، تأیید یا برگشت', color: '#E5A400', perms: permsFor({ review: ['view', 'approve'], vehicles: ['view'], products: ['view', 'approve'], services: ['view', 'approve'], packages: ['view', 'approve'], evaluation: ['view'], outputs: ['view'] }) },
    { id: 'vdata', n: 'کارشناس داده‌ی خودرو', d: 'خودروها، طبقه‌ها، ویژگی‌ها و مجموعه‌ها', color: '#16A34A', perms: permsFor({ vehicles: ['view', 'create', 'edit', 'approve', 'delete', 'io'], vattrs: ['view', 'create', 'edit', 'delete', 'io'], vsets: ['view', 'create', 'edit', 'delete'], review: ['view'] }) },
    { id: 'pricing', n: 'کارشناس قیمت', d: 'قیمت‌گذاری و لایه‌ی قیمت رکوردها', color: '#C98A00', perms: permsFor({ pricing: ['view', 'create', 'edit', 'io'], services: ['view', 'edit'], packages: ['view', 'edit'], products: ['view', 'edit'], vehicles: ['view'] }) },
    { id: 'designer', n: 'طراح تصویر', d: 'استودیوی تصویر و هارنس‌های تصویر', color: '#EE2CD1', perms: permsFor({ media: ['view', 'create', 'edit', 'approve'], studio3d: ['view', 'create', 'edit'], services: ['view'], packages: ['view'], products: ['view'], ai: ['view'] }) },
  ]);
  DB.users = new Col('users', [
    { id: 'u1', name: 'مدیر سیستم', un: 'admin', role: 'admin', on: true, color: '#4F39F6', last: Date.now() - 3e5 },
    { id: 'u2', name: 'فاطمه خدایی', un: 'fati', role: 'designer', on: true, color: '#EE2CD1', last: Date.now() - 72e5 },
    { id: 'u3', name: 'زهرا قربانی', un: 'zari', role: 'editor', on: true, color: '#2563EB', last: Date.now() - 18e5 },
    { id: 'u4', name: 'محمد سمنانی', un: 'mohammad.semnani', role: 'reviewer', on: true, color: '#E5A400', last: Date.now() - 864e5 },
    { id: 'u5', name: 'کارشناس خودرو', un: 'vehicle.data', role: 'vdata', on: true, color: '#16A34A', last: null },
    { id: 'u6', name: 'کارشناس قیمت', un: 'pricing', role: 'pricing', on: false, color: '#C98A00', last: null },
  ]);

  DB.aiconns = new Col('aiconns', [
    { id: 'ai1', n: 'OpenAI', kind: 'OpenAI', url: 'https://api.openai.com/v1', text: 'gpt-4.1-mini', image: 'gpt-image-1', def: ['text', 'image'], ok: true, budget: 120, spent: 41 },
    { id: 'ai2', n: 'AvalAI', kind: 'سازگار با OpenAI', url: 'https://api.avalai.ir/v1', text: 'gpt-4o-mini', image: '', def: [], ok: false, err: 'سهمیه‌ی روزانه تمام شد (۴۲۹)', budget: 30, spent: 30 },
    { id: 'ai3', n: 'Gemini', kind: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta', text: 'gemini-2.5-flash', image: 'gemini-2.5-flash-image', def: [], ok: true, budget: 50, spent: 6 },
    { id: 'ai4', n: 'Claude', kind: 'Anthropic', url: 'https://api.anthropic.com', text: 'claude-sonnet', image: '', def: ['judge'], ok: true, budget: 60, spent: 12 },
  ]);
  DB.harness = new Col('harness', [
    { id: 'h1', n: 'هویت مگا کارز (تصویر)', kind: 'image', ins: '3D product icon, soft clay. Preserve silhouette, camera and composition. Neutrals 70%, #4F39F6 20%, one accent 10%. No text, no logos. Square, 10% margin.', neg: 'extra objects, changed silhouette, cropped subject, text, watermark', palette: ['#F4F4F5', '#3A3A41', '#4F39F6', '#FF7940', '#13DB7A', '#49D1FF', '#EE2CD1'], lockGeo: true, lockCam: true, used: 'استودیوی تصویر، خدمات و پکیج‌ها' },
    { id: 'h2', n: 'محصول واقعی (تصویر)', kind: 'image', ins: 'Photorealistic product on pure white, soft studio light, true colors and labels of the reference, no added props.', neg: 'background clutter, text overlay, fantasy lighting', palette: ['#FFFFFF'], lockGeo: true, lockCam: false, used: 'محصولات' },
    { id: 'h3', n: 'لحن مگا کارز (متن)', kind: 'text', ins: 'فارسی روان و دقیق؛ «کسب‌وکار» نه «شعبه»؛ جمله‌های کوتاه؛ بدون اغراق؛ بدون نام و قیمت رقبا؛ مشخصه‌ی فنی فقط با منبع.', neg: 'شعبه، بهترین، ارزان‌ترین، تضمینی', palette: [], used: 'همه‌ی فیلدهای متنی' },
  ]);
  DB.skills = new Col('skills', [
    { id: 'k1', n: 'تصویر شاخص کاتالوگ', ins: 'صحنه‌ی رندر مرجع است؛ همه‌ی اجزا حفظ شوند؛ برچسب و تزئین اضافه نشود.', kind: 'image' },
    { id: 'k2', n: 'سئوی خدمت', ins: 'عنوان سئو تا ۶۰ نویسه، توضیح متا تا ۱۵۵ نویسه، کلیدواژه‌ی اصلی در ابتدای عنوان.', kind: 'text' },
    { id: 'k3', n: 'بدون ادعای بی‌منبع', ins: 'هیچ عدد، استاندارد یا مشخصه‌ی فنی بدون منبع ننویس؛ اگر منبع نیست، فیلد را خالی بگذار و دلیل بیاور.', kind: 'text' },
    { id: 'k4', n: 'اسلاگ انگلیسی کبابی', ins: 'فقط حروف کوچک انگلیسی، عدد و خط تیره؛ بدون اسلاگ فارسی.', kind: 'text' },
  ]);
  DB.aitpl = new Col('aitpl', [
    { id: 't1', n: 'توضیح کوتاه خدمت', field: 'short', kind: 'service', conn: 'ai1', harness: 'h3', skills: ['k3'], prompt: 'برای خدمت «{title}» در زیردسته‌ی «{category}» یک توضیح یک‌جمله‌ای (۴۰ تا ۱۲۰ نویسه) بنویس.' },
    { id: 't2', n: 'شرح کامل خدمت', field: 'long', kind: 'service', conn: 'ai1', harness: 'h3', skills: ['k3'], prompt: 'شرح کامل خدمت «{title}» با اقلام شامل: {inc}. حداکثر ۳ پاراگراف.' },
    { id: 't3', n: 'سئوی خدمت', field: 'seo', kind: 'service', conn: 'ai1', harness: 'h3', skills: ['k2'], prompt: 'عنوان و توضیح متا برای «{title}».' },
    { id: 't4', n: 'توضیحات محصول', field: 'long', kind: 'product', conn: 'ai3', harness: 'h3', skills: ['k3'], prompt: 'توضیحات محصول «{title}» با مشخصات {specs}.' },
    { id: 't5', n: 'اسلاگ', field: 'slug', kind: '*', conn: 'ai1', harness: null, skills: ['k4'], prompt: 'اسلاگ انگلیسی برای «{title}».' },
    { id: 't6', n: 'پیشنهاد ویژگی خودرو', field: 'attrs', kind: 'vehicle', conn: 'ai4', harness: null, skills: ['k3'], prompt: 'برای {vehicle} مقدار {attr} را فقط با منبع پیشنهاد بده.' },
  ]);
  DB.airuns = [
    ['توضیح کوتاه خدمت', 'تعویض روغن گیربکس اتوماتیک', 'gpt-4.1-mini', 412, 1.8, 'ok'], ['پیشنهاد ویژگی خودرو', 'پژو ۲۰۶ تیپ ۵ — گیربکس', 'claude-sonnet', 690, 3.1, 'ok'], ['توضیحات محصول', 'فیلتر روغن موتور ۲۰۶', 'gemini-2.5-flash', 530, 2.2, 'ok'], ['شرح کامل خدمت', 'نصب چادر کمپی', 'gpt-4o-mini', 0, 0.4, 'err'], ['تصویر شاخص', 'روشویی و جارو', 'gpt-image-1', 0, 14.2, 'ok'],
  ].map(([tpl, rec, model, tok, sec, st], i) => ({ id: 'ar' + i, tpl, rec, model, tok, sec, st, ts: Date.now() - (i + 1) * 23e5 }));

  DB.mcp = {
    on: true, tools: 168, proto: '2025-06-18',
    clients: [['Claude Desktop', 'stdio', true], ['Claude Code', 'stdio / CLI', true], ['Cursor', 'stdio', false], ['Codex', 'stdio', false], ['Antigravity', 'stdio', false], ['OpenCode', 'stdio', false], ['Hermes Agent', 'HTTP', false], ['VS Code', 'stdio', false], ['Gemini CLI', 'stdio', false], ['LM Studio', 'stdio', false], ['ChatGPT', 'HTTPS عمومی', false], ['قالب عمومی', 'HTTP', false]],
    tokens: [{ id: 'tk1', n: 'ایجنت تکمیل خودرو', user: 'u5', last: Date.now() - 72e5, scope: 'کارشناس داده‌ی خودرو' }, { id: 'tk2', n: 'Claude Code — مدیر', user: 'u1', last: Date.now() - 3e5, scope: 'مدیر کل' }],
  };
  DB.mcptools = [
    ['vehicles_search', 'جست‌وجو و پیمایش خودروها', 'r', 'vehicles'], ['vehicle_profile', 'پرونده‌ی کامل یک خودرو', 'r', 'vehicles'], ['vehicle_upsert', 'افزودن یا ویرایش برند/مدل/تیپ', 'w', 'vehicles'], ['vehicle_set_attrs', 'ثبت ویژگی و طبقه', 'w', 'vehicles'], ['vehicle_merge', 'ادغام دو مدل یا تیپ', 'd', 'vehicles'], ['vehicle_ai_fill', 'تکمیل ویژگی‌ها با AI', 'w', 'vehicles'],
    ['catalog_list', 'فهرست محصول/خدمت/پکیج با فیلتر مرحله', 'r', 'catalog'], ['catalog_get', 'رکورد با سه لایه (خام، کاری، کاتالوگ)', 'r', 'catalog'], ['catalog_update', 'ویرایش پیش‌نویس کاری', 'w', 'catalog'], ['catalog_set_stage', 'تغییر مرحله', 'w', 'catalog'], ['catalog_export', 'خروجی تکی یا گروهی', 'r', 'catalog'], ['compat_set', 'تعریف قاعده‌ی سازگاری', 'w', 'catalog'], ['compat_preview', 'شمارش و نمونه‌ی خودروهای سازگار', 'r', 'catalog'], ['price_set', 'ویرایش لایه‌ی قیمت', 'w', 'pricing'], ['price_for_vehicle', 'قیمت یک رکورد برای یک خودرو', 'r', 'pricing'],
    ['taxonomy_tree', 'درخت دسته‌ها', 'r', 'taxonomy'], ['taxonomy_move', 'جابه‌جایی گره', 'w', 'taxonomy'], ['relation_upsert', 'ساخت یا ویرایش رابطه', 'w', 'relations'], ['reltype_define', 'تعریف نوع رابطه', 'w', 'relations'],
    ['evaluate', 'ارزیابی رکورد با چارچوب', 'r', 'evaluation'], ['workflow_run', 'اجرای جریان کار', 'w', 'workflows'], ['workflow_run_status', 'وضعیت اجرا', 'r', 'workflows'], ['image_order', 'سفارش تصویر به استودیوی تصویر', 'w', 'media'], ['release_create', 'ساخت انتشار', 'w', 'outputs'], ['import_file', 'درون‌ریزی فایل', 'w', 'sources'], ['scrape_start', 'شروع استخراج', 'w', 'sources'],
    ['activity_list', 'کارهای زنده و تمام‌شده', 'r', 'activity'], ['log_query', 'جست‌وجو در گزارش‌ها', 'r', 'logs'], ['revision_revert', 'بازگردانی یک ریویژن', 'd', 'revisions'], ['backup_create', 'پشتیبان دستی', 'w', 'backups'],
  ];
  DB.apikeys = [{ id: 'k1', n: 'پنل ادمین مگا کارز (خواندن)', role: 'reviewer', last: Date.now() - 864e5, exp: '۱۴۰۶/۰۱/۰۱', pre: 'mcs_live_7f2c' }, { id: 'k2', n: 'n8n (Webhook)', role: 'editor', last: null, exp: '—', pre: 'mcs_live_a91e' }];
  DB.hooks = [{ id: 'wh1', dir: 'out', ev: 'release.created', url: 'https://admin.megacars.ir/hooks/catalog', ok: 14, fail: 0, on: true }, { id: 'wh2', dir: 'out', ev: 'record.approved', url: 'https://n8n.local/webhook/approved', ok: 211, fail: 3, on: true }, { id: 'wh3', dir: 'in', ev: 'workflow:wf4', url: '/api/v3/hooks/wf4?t=••••', ok: 0, fail: 0, on: false }];
  DB.endpoints = [['GET', '/api/v3/vehicles', 'جست‌وجوی خودرو'], ['GET', '/api/v3/vehicles/{unit}/profile', 'پرونده‌ی خودرو'], ['PATCH', '/api/v3/vehicles/{level}/{id}', 'ویرایش خودرو'], ['GET', '/api/v3/{kind}', 'فهرست کاتالوگ (kind=products|services|packages)'], ['GET', '/api/v3/{kind}/{id}?layer=raw|work|catalog', 'رکورد در یک لایه'], ['PATCH', '/api/v3/{kind}/{id}', 'ویرایش پیش‌نویس'], ['POST', '/api/v3/{kind}/{id}/stage', 'تغییر مرحله'], ['POST', '/api/v3/{kind}/export', 'خروجی تکی یا گروهی'], ['POST', '/api/v3/import/{structure}', 'درون‌ریزی'], ['GET', '/api/v3/relations', 'روابط'], ['POST', '/api/v3/workflows/{id}/run', 'اجرای جریان'], ['POST', '/api/v3/releases', 'ساخت انتشار'], ['GET', '/api/v3/activity/stream', 'رویدادهای زنده (SSE)']];

  // L = ماژول نسخه‌ی پیشین (بدون تغییر)، N = ماژول تازه‌ی نسخه‌ی ۳ روی همان چارچوب ماژول‌ها
  DB.modules = new Col('modules', [
    ['core', 'هسته', 'پایگاه داده، ریویژن، کاربران، مرکز فعالیت‌ها', [], true, true, 'L'], ['raw', 'داده‌ی خام', 'بانک‌های داده‌ی خام تغییرناپذیر', ['core'], true, true, 'L'], ['editor', 'ویرایشگر داده‌ها', 'بانک‌های تمیز و صف بازبینی', ['raw'], true, true, 'L'], ['catalog', 'کاتالوگ و انتشار', 'کاتالوگ‌ها، انتشار تغییرناپذیر با diff', ['editor'], true, true, 'L'], ['templates', 'الگوها و اسکیماها', 'اسکیما، الگوی خروجی و درخت فایل، قواعد متن، نگاشت', ['core'], true, true, 'L'], ['refdata', 'داده‌های مرجع', 'برندها و دسته‌بندی‌ها', ['core'], true, true, 'L'],
    ['scraper', 'اسکرپر', 'منابع، کالیبراسیون، راهبرد AI', ['raw'], true, false, 'L'], ['queue', 'صف و زمان‌بندی', 'اجرای دوره‌ای', ['raw'], true, false, 'L'], ['ai', 'هوش مصنوعی', 'اتصال‌ها، قالب‌ها، هارنس‌ها، اسکیل‌ها', ['core'], true, false, 'L'], ['rembg', 'حذف پس‌زمینه', 'موتور ONNX داخلی', ['core'], true, false, 'L'], ['align', 'تراز تصویر', 'بوم ۱۲۸۰×۱۲۸۰', ['rembg'], true, false, 'L'], ['image_editor', 'ویرایشگر تصویر', 'دستور ویرایش غیرمخرب', ['core'], true, false, 'L'], ['quality', 'کیفیت', 'امتیاز کیفیت و دروازه', ['editor'], true, false, 'L'], ['dedup', 'تکراری‌ها', 'یافتن و ادغام', ['editor'], true, false, 'L'], ['vehicles', 'خودروها', 'بانک خودرو (پایه‌ی پیشین)', ['refdata'], true, false, 'L'], ['mcp', 'MCP', 'سرور ایجنت‌ها', ['core'], true, false, 'L'], ['legacy_export', 'خروجی‌های قدیمی', 'خروجی مستقیم و بسته‌های قدیمی', ['raw'], true, false, 'L'],
    ['catalog_core', 'چارچوب کاتالوگ چندموجودیتی', 'هسته‌ی توسعه‌پذیر: هر نوع موجودیت (محصول، خدمت، پکیج و آینده) با مراحل، لایه‌ها و اسکیما ثبت می‌شود', ['catalog', 'templates'], true, false, 'N'], ['services', 'خدمات', 'کاتالوگ خدمات', ['catalog_core'], true, false, 'N'], ['packages', 'پکیج‌ها', 'اجزا، سازگاری و قیمت محاسبه‌شده', ['services'], true, false, 'N'],
    ['vattrs', 'طبقه‌ها، ویژگی‌ها و مجموعه‌های خودرو', 'گسترش ماژول خودروها با منشأ داده', ['vehicles'], true, false, 'N'], ['compat', 'سازگاری قاعده‌محور', 'قاعده، استثنا، محاسبه‌ی پس‌زمینه', ['vattrs'], true, false, 'N'], ['taxonomy', 'گروه‌های کسب‌وکاری و روابط', 'درخت‌ها و نوع‌های رابطه', ['refdata'], true, false, 'N'], ['pricing', 'قیمت‌گذاری', 'مدل‌ها، متغیرها، دوره‌ها، قیمت استانی', ['catalog_core'], true, false, 'N'],
    ['workflows', 'جریان کار', 'موتور اتوماسیون داخلی', ['core'], true, false, 'N'], ['evaluation', 'چارچوب ارزیابی', 'گسترش ماژول کیفیت برای همه‌ی موجودیت‌ها', ['quality'], true, false, 'N'], ['feat', 'تصویر شاخص نودها', 'تصویر برای هر نود با بارگذاری یا AI', ['core'], true, false, 'N'], ['studio3d', 'اتصال استودیوی سه‌بعدی', 'نمای بصری و فرمان‌ها روی سرور جدا', ['ai'], true, false, 'N'], ['api', 'API و Webhook', 'دسترسی برنامه‌ای', ['core'], true, false, 'N'], ['migrate', 'درون‌ریزی از نسخه‌های پیشین', 'خروجی‌های نسخه‌ی ۱ تا پیشین', ['raw'], true, false, 'N'], ['video', 'ویرایشگر ویدیو', 'بعد از نسخه‌ی ۳', ['rembg'], false, false, 'N'],
  ].map(([id, n, d, req, on, core, g]) => ({ id, n, d, req, on, core: !!core, legacy: g === 'L', ver: g === 'L' ? 'پیشین' : '3.0.0', health: on ? 'ok' : 'off' })));
  DB.backups = [{ id: 'bk3', ts: Date.now() - 6e6, kind: 'خودکار', size: '۴۱۲ مگابایت', ok: true }, { id: 'bk2', ts: Date.now() - 92e6, kind: 'خودکار', size: '۴۰۹ مگابایت', ok: true }, { id: 'bk1', ts: Date.now() - 18e7, kind: 'دستی (پیش از درون‌ریزی نسخه‌ی پیشین)', size: '۳۸۸ مگابایت', ok: true }];
  DB.sources = [
    { id: 'src1', n: 'دیجی‌کالا', dom: 'digikala.com', kind: 'product', strat: 'HTTP + JSON', ok: true, last: Date.now() - 36e5, items: 1240 },
    { id: 'src2', n: 'اسنپ‌شاپ', dom: 'snappshop.ir', kind: 'product', strat: 'Playwright', ok: true, last: Date.now() - 2e8, items: 610 },
    { id: 'src3', n: 'تپسی گاراژ', dom: 'tapsi.ir/garage', kind: 'product', strat: 'HTTP', ok: false, err: 'تغییر ساختار صفحه؛ کالیبره کنید', last: Date.now() - 6e8, items: 302 },
    { id: 'src4', n: 'اسنپ کارفیکس', dom: 'snappcarfix.com', kind: 'service', strat: 'Playwright + AI', ok: true, last: Date.now() - 9e7, items: 87 },
  ];
  DB.settings = Store.load('settings', { name: 'استودیوی کاتالوگ مگا', currency: 'تومان', cal: 'شمسی', lock: 5, session: 12, canvas: '1280×1280', margin: 80, fmt: 'webp', notifyMail: true, mediaUrl: 'http://media-studio:4317', stageNames: STAGES.map((s) => s.n) });
}

/* خط تولید محصولات با ساختار پیشین: بانک داده‌ی خام ← بانک تمیز ← کاتالوگ ← انتشار؛ و بانک خام خدمات روی همان موتور */
function buildPipelines() {
  const cf = [
    ['فیلتر کابین خودرو امان مدل عطری مناسب برای سمند و سورن', 21099350, 6, 3, 'سمند، سورن'],
    ['فیلتر کابین خودرو امان مدل عطری مناسب برای پژو 405 و SLX', 21100428, 5, 3, 'پژو ۴۰۵، SLX'],
    ['فیلتر کابین خودرو امان مدل عطری مناسب برای پژو پارس و دنا', 21100437, 5, 3, 'پژو پارس، دنا'],
    ['فیلتر کابین خودرو امان مدل عطری مناسب برای وانت آریسان و آر دی', 21100451, 5, 3, 'وانت آریسان، آر دی'],
    ['فیلتر کابین خودرو امان مدل AFC 8002 عطری مناسب برای پژو 206 و 207', 20868411, 6, 1, 'پژو ۲۰۶، ۲۰۷'],
    ['گوشی موبایل شیائومی مدل Redmi Note 14 4G دو سیم کارت ظرفیت 256 گیگابایت و رم 8 گیگابایت', 17580036, 62, 12, ''],
  ].map(([t, dkp, nspec, nimg, fit], i) => ({ id: 'ri-cf-' + (i + 1), title: t, url: `https://www.digikala.com/product/dkp-${dkp}/`, brand: i === 5 ? 'شیائومی' : 'امان', specs: nspec, imgs: nimg, fit, st: 'complete', decision: i === 5 ? 'خارج از دسته (پیشنهاد رد)' : null,
    fields: { title: [t, 'extract'], slug: [slugify(t.replace(/[^\w\s]/g, ' ')) || 'cabin-filter-aman-' + (i + 1), 'auto'], category_slug: [i === 5 ? 'mobile' : 'cabin-filter', 'fixed'], brand_slug: [i === 5 ? 'xiaomi' : 'aman', 'map'], compatible_vehicles: [fit ? { all: false, vehicles: fit.split('، ') } : null, 'ref'], status: ['active', 'fixed'] } }));
  const dm = DB.products.all().filter((r) => r.demo).map((r, i) => { const raw = RAW.products.get(r.id) || {}; return { id: 'ri-cs-' + (i + 1), title: raw.title || r.title, url: raw.url, brand: '—', specs: (raw.specs || []).length, imgs: (raw.images || []).length, fit: '', st: r.stage === 'raw' ? 'partial' : 'complete', rec: r.id, fields: { title: [raw.title, 'extract'], price: [raw.price, 'extract'], category_slug: [DB.tax.get(r.cat)?.s || '', 'map'] } }; });
  const sv = [
    ['کارواش کامل داخل و بیرون خودرو', 'از ۳۵۰ هزار تومان', '۶۰ دقیقه', 'wash'],
    ['سرامیک بدنه نانو با ضمانت یک‌ساله', 'از ۹ میلیون تومان', '۲ روز', 'ceramic'],
    ['واکس و پولیش سه‌مرحله‌ای', 'از ۲٫۴ میلیون تومان', '۴ ساعت', 'polish'],
    ['صفرشویی موتور با بخار', 'از ۶۰۰ هزار تومان', '۴۵ دقیقه', 'engine'],
    ['دیتیلینگ کامل داخل کابین', 'از ۳ میلیون تومان', '۶ ساعت', 'interior'],
  ].map(([t, pr, du, k], i) => { const m = DB.services.all().find((x) => normFa(x.title).split(' ').filter((w) => w.length > 2).filter((w) => normFa(t).includes(w)).length >= 2); return { id: 'ri-sv-' + (i + 1), title: t, url: 'https://example.com/services/' + k, brand: '—', specs: 3, imgs: 2, st: 'complete', match: m?.id || null, fields: { title: [t, 'extract'], price_text: [pr, 'extract'], duration: [du, 'extract'], category_slug: [m ? DB.tax.get(m.cat)?.s : '', m ? 'map' : 'ai'] } }; });
  DB.rawbanks = new Col('rawbanks', [
    { id: 'DS-14050827-0321-F954', kind: 'product', src: 'دیجی‌کالا', n: 'فیلتر کابین امان', file: 'digikala__aman__6items__1405-08-27_0321', ts: Date.parse('2026-11-18T03:21:00+03:30'), schema: 'کاتالوگ مگا کارز - فیلتر کابین', status: 'done', items: cf, note: 'نمونه از تصویر ارسالی شما' },
    { id: 'DS-14050906-0214-A1C3', kind: 'product', src: 'دیجی‌کالا', n: 'لوازم مصرفی (نمونه‌ی ساختگی)', file: 'digikala__consumables__6items__1405-09-06_0214', ts: Date.now() - 864e5 * 0.6, schema: 'کاتالوگ مگا کارز - لوازم مصرفی', status: 'done', items: dm, clean: 'WB-01' },
    { id: 'DS-14050905-1102-S77B', kind: 'service', src: 'اسنپ کارفیکس', n: 'کارواش و دیتیلینگ (نمونه‌ی ساختگی)', file: 'snappcarfix__wash__5items__1405-09-05_1102', ts: Date.now() - 864e5 * 0.9, schema: 'خدمت — داده‌ی خام', status: 'done', items: sv },
  ]);
  DB.cleanbanks = new Col('cleanbanks', [
    { id: 'WB-01', n: 'لوازم مصرفی — فیلترها، روغن، لنت، باتری', from: ['DS-14050906-0214-A1C3'], recs: DB.products.all().filter((r) => r.demo).map((r) => r.id), ts: Date.now() - 864e5 * 0.5 },
  ]);
  DB.pcatalogs = new Col('pcatalogs', [
    { id: 'PC-01', n: 'کالاهای کاتالوگ پکیج‌ها', d: 'کالاهایی که در service-packages.json به جایگاه‌های پکیج وصل‌اند', tpl: 'tp2', recs: DB.products.all().filter((r) => CAT.has(r.id)).map((r) => r.id), rels: ['r1'] },
    { id: 'PC-02', n: 'لوازم مصرفی مگا کارز', d: 'محصولات اسکرپ‌شده‌ی بانک تمیز WB-01 پس از بازبینی', tpl: 'tp3', recs: DB.products.all().filter((r) => r.demo).map((r) => r.id), rels: [] },
  ]);
  // تصویر شاخص نمونه برای گروه‌ها (تولید AI نمایشی) تا مرور گروهی خالی نباشد
  if (!Store.load('featSeeded', false)) { DB.tax.all().filter((n) => n.k === 'group' || n.k === 'pgroup').forEach((n) => { Feat.col().add({ id: Feat.key('tax', n.id), kind: 'tax', ref: n.id, src: null, gen: { seed: n.s + n.id, mode: 'clay', ic: n.k === 'pgroup' ? 'box' : 'wrench' }, by: 'سیستم (نمونه‌ی AI)', ts: Date.now() - 864e5 }); }); Store.save('featSeeded', true); }
  DB.dupes = [
    { id: 'dp1', a: 'ri-cf-1', b: 'ri-cf-3', score: 0.62, why: 'برند و الگوی عنوان یکسان؛ خودروهای متفاوت — احتمالاً دو کالای جدا' },
    { id: 'dp2', a: 'prd-demo-1', b: 'prd-oil-filter-standard', score: 0.81, why: 'هر دو فیلتر روغن؛ یکی کالای عمومی کاتالوگ پکیج است' },
  ];
  DB.prules = [
    { id: 'tr1', kind: 'متن', n: 'حذف «ارسال رایگان» از عنوان', pat: 'ارسال رایگان', to: '', on: true },
    { id: 'tr2', kind: 'متن', n: 'یکسان‌سازی «پژو ۴۰۵»', pat: '405|۴۰۵', to: '۴۰۵', on: true },
    { id: 'tr3', kind: 'فیلتر', n: 'رد کالای غیرخودرویی', pat: 'گوشی|لپ‌تاپ|هدفون', to: 'رد', on: true },
  ];
  DB.pmaps = [
    { id: 'mp1', kind: 'برند', from: 'امان', to: 'aman', n: 12 }, { id: 'mp2', kind: 'برند', from: 'سرکان', to: 'sarkan', n: 7 },
    { id: 'mp3', kind: 'دسته', from: 'فیلتر هوای کابین', to: 'cabin-filter', n: 18 }, { id: 'mp4', kind: 'دسته', from: 'روغن موتور خودرو', to: 'engine-oil', n: 31 },
  ];
}

function buildAll() {
  Veh.build();
  buildTaxonomy();
  buildConfig();
  DB.services = new Col('services', buildServices());
  const pp = buildProductsAndPackages();
  DB.products = new Col('products', pp.products);
  DB.packages = new Col('packages', pp.packages);
  initStages();
  for (const [k, v] of Object.entries(Store.load('catsnap', {}))) CAT.set(k, v);
  buildPipelines();
  Rev.load(); Log.load();
}
