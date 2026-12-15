/* منطق دامنه: خودروها، کاتالوگ سه‌لایه، سازگاری، قیمت، ارزیابی، نقش‌ها، کارهای پس‌زمینه، ریویژن و لاگ */
'use strict';
const STAGES = [
  { k: 'raw', n: 'خام', cls: 'st-raw', c: '#A1A1AA', d: 'تازه وارد شده؛ پیش‌نویس هنوز همان داده‌ی خام است' },
  { k: 'work', n: 'در حال تکمیل', cls: 'st-work', c: '#2563EB', d: 'پردازش یا ویرایش شده، هنوز به بازبینی نرفته' },
  { k: 'review', n: 'در بازبینی', cls: 'st-review', c: '#E5A400', d: 'در صف بازبین' },
  { k: 'fix', n: 'نیازمند اصلاح', cls: 'st-fix', c: '#E1143A', d: 'معیار اجباری رد شده یا بازبین برگردانده' },
  { k: 'ready', n: 'آماده‌ی انتشار', cls: 'st-ready', c: '#10A36B', d: 'تأییدشده؛ در انتشار بعدی می‌آید' },
  { k: 'live', n: 'در کاتالوگ', cls: 'st-live', c: '#4F39F6', d: 'نسخه‌ی کاتالوگ دارد و از آن به بعد تغییری نکرده' },
];
const ORIGINS = {
  scrape: ['اسکرپ', 'globe'], file: ['فایل', 'file'], ai: ['تولید AI', 'sparkles'], manual: ['دستی', 'edit'], mcp: ['ایجنت (MCP)', 'cpu'], v21: ['درون‌ریزی از نسخه‌های پیشین', 'archive'], api: ['API', 'code'],
};
const KINDS = {
  product: { n: 'محصول', p: 'محصولات', ic: 'box', col: 'products', route: '#/c/product' },
  service: { n: 'خدمت', p: 'خدمات', ic: 'wrench', col: 'services', route: '#/c/service' },
  package: { n: 'پکیج', p: 'پکیج‌ها', ic: 'gift', col: 'packages', route: '#/c/package' },
};

const NAV = [
  ['dash', 'پیشخوان', 'home', '#/'], ['activity', 'مرکز فعالیت‌ها', 'activity', '#/activity'], ['review', 'صف بازبینی', 'check', '#/review'],
  ['@', 'خودرو'], ['vehicles', 'خودروها', 'car', '#/vehicles'], ['vattrs', 'طبقه‌بندی‌ها و ویژگی‌ها', 'sliders', '#/vehicle-attrs'], ['vsets', 'گروه‌های خودرو', 'layers', '#/vsets'],
  ['@', 'کاتالوگ'], ['products', 'محصولات', 'box', '#/c/product'], ['services', 'خدمات', 'wrench', '#/c/service'], ['packages', 'پکیج‌ها', 'gift', '#/c/package'],
  ['@', 'ساختار'], ['taxonomy', 'دسته‌بندی‌ها', 'tree', '#/taxonomy'], ['relations', 'نقشه‌ی ارتباطات', 'graph', '#/relations'], ['visual', 'ویرایشگر بصری', 'flow', '#/visual'], ['pricing', 'قیمت‌گذاری', 'money', '#/pricing'],
  ['@', 'پردازش'], ['sources', 'منابع و ورود داده', 'db', '#/sources'], ['workflows', 'جریان‌های کار', 'flow', '#/workflows'], ['evaluation', 'چارچوب‌های ارزیابی', 'shield', '#/evaluation'],
  ['@', 'طراحی و خروجی'], ['schemas', 'اسکیماها', 'columns', '#/schemas'], ['media', 'استودیوی تصویر', 'image', '#/media'], ['studio3d', 'استودیوی سه‌بعدی', 'cube', '#/3d'], ['outputs', 'خروجی و انتشار', 'rocket', '#/outputs'],
  ['@', 'هوش مصنوعی و اتصال'], ['ai', 'هوش مصنوعی', 'sparkles', '#/ai'], ['mcp', 'اتصال ایجنت‌ها (MCP)', 'cpu', '#/mcp'], ['api', 'API و Webhook', 'webhook', '#/api'],
  ['@', 'سیستم'], ['users', 'کاربران و نقش‌ها', 'users', '#/users'], ['modules', 'ماژول‌ها', 'puzzle', '#/modules'], ['revisions', 'ریویژن‌ها', 'history', '#/revisions'], ['logs', 'گزارش‌ها (لاگ)', 'scroll', '#/logs'], ['backups', 'پشتیبان‌گیری', 'archive', '#/backups'], ['settings', 'تنظیمات', 'settings', '#/settings'], ['help', 'مرکز راهنما', 'book', '#/help'],
];
const SECTIONS = NAV.filter((n) => n[0] !== '@');
const ACTIONS = [['view', 'دیدن'], ['create', 'ساختن'], ['edit', 'ویرایش'], ['approve', 'تأیید'], ['publish', 'انتشار'], ['delete', 'حذف'], ['io', 'درون‌ریزی/برون‌ریزی']];

const DB = {};
const RAW = { services: new Map(), packages: new Map(), products: new Map() };
// نسخه‌ی کاتالوگ نهایی هر رکورد، همان شکلی که با پوشه‌ی تصاویر به پنل می‌رود (services.json، service-packages.json یا عکس فوری انتشار)
const CAT = new Map();

/* ================= خودروها ================= */
const ATTR_DEFS = [
  { id: 'year_from', n: 'سال شروع تولید', t: 'num', unit: 'میلادی', lvl: 'model', why: 'سازگاری قطعه بر اساس سال' },
  { id: 'year_to', n: 'سال پایان تولید', t: 'num', unit: 'میلادی', lvl: 'model', why: 'فیلتر خودروهای قدیمی' },
  { id: 'fuel', n: 'نوع سوخت', t: 'enum', opts: ['بنزین', 'دیزل', 'دوگانه‌سوز', 'هیبرید', 'هیبرید پلاگین', 'برقی'], lvl: 'unit', why: 'خدمات CNG، برقی و هیبرید' },
  { id: 'transmission', n: 'نوع گیربکس', t: 'enum', opts: ['دستی', 'اتوماتیک', 'CVT', 'دوکلاچه'], lvl: 'unit', why: 'تعمیر و تعویض روغن گیربکس اتوماتیک' },
  { id: 'cylinders', n: 'تعداد سیلندر', t: 'enum', opts: ['۳', '۴', '۶', '۸'], lvl: 'unit', why: 'متغیر قیمت پکیج روغن و فیلترها' },
  { id: 'engine_cc', n: 'حجم موتور', t: 'num', unit: 'سی‌سی', lvl: 'unit', why: 'انتخاب قطعه' },
  { id: 'oil_l', n: 'حجم روغن موتور', t: 'num', unit: 'لیتر', lvl: 'unit', why: 'فرمول قیمت پکیج «روغن با کالا»' },
  { id: 'drive', n: 'دیفرانسیل', t: 'enum', opts: ['جلو', 'عقب', 'چهارچرخ'], lvl: 'unit', why: 'تعمیر گیربکس دو دیفرانسیل، آفرود' },
  { id: 'aspiration', n: 'تنفس موتور', t: 'enum', opts: ['تنفس طبیعی', 'توربو', 'سوپرشارژ'], lvl: 'unit', why: 'قطعات توربو' },
  { id: 'doors', n: 'تعداد درب', t: 'enum', opts: ['۲', '۳', '۴', '۵'], lvl: 'model', why: 'قطعات بدنه' },
];

const Veh = {
  ver: 0,
  build() {
    const V = MC.vehicles;
    DB.brands = new Col('brands', V.brands.map(([id, s, n, en]) => ({ id: 'b' + id, s, n, en, al: [] })));
    DB.models = new Col('models', V.models.map(([id, b, s, n, en, rv]) => ({ id: 'm' + id, b: 'b' + b, s, n, en, rv, al: [] })));
    DB.units = new Col('units', V.units.map(([id, m, s, n, en, d, row]) => ({ id: 'u' + id, m: 'm' + m, s, n, en, d, row })));
    DB.dims = new Col('dims', V.dims.map((d) => ({ id: d.k, n: d.t, col: d.col, kind: 'dim', v: d.v.map(([s, n, en]) => ({ s, n, en })) })));
    // حذف طبقه نرم است: جایگاه هر طبقه در آرایه‌ی d خودروها ثابت می‌ماند (full)، ولی طبقه‌ی حذف‌شده جایی نمایش داده نمی‌شود (all)
    DB.dims.full = function () { return [...this.map.values()]; };
    DB.dims.all = function () { return this.full().filter((x) => !x.del); };
    DB.attrdefs = new Col('attrdefs', ATTR_DEFS.map((a) => ({ ...a, kind: 'attr' })));
    DB.vattr = new Col('vattr', []); // id = level:id → {vals:{k:{v,src,by,ts,sug}}}
    DB.vsets = new Col('vsets', [
      { id: 'vs1', n: 'وانت و شاسی‌بلند', rule: { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['وانت', 'شاسی بلند'] }]], exclude: [] }, ref: ['svc-174', 'svc-177'] },
      { id: 'vs2', n: 'گیربکس اتوماتیک', rule: { mode: 'rules', groups: [[{ t: 'attr', k: 'transmission', v: ['اتوماتیک', 'CVT', 'دوکلاچه'] }]], exclude: [] }, ref: ['svc-9'] },
      { id: 'vs3', n: 'محصولات ایران‌خودرو و سایپا', rule: { mode: 'rules', groups: [[{ t: 'dim', k: 'group', v: ['ایران‌خودرو', 'سایپا', 'اقتصادی سایپا', 'اقتصادی ایران‌خودرو'] }]], exclude: [] }, ref: [] },
      { id: 'vs4', n: 'خودروهای سواری بدون ون و وانت', rule: { mode: 'all', groups: [], exclude: [{ t: 'dim', k: 'body', v: ['ون', 'وانت'] }] }, ref: [] },
    ]);
    this.index();
  },
  index() {
    this.bmap = new Map(DB.brands.all().map((b) => [b.id, b]));
    this.mmap = new Map(DB.models.all().map((m) => [m.id, m]));
    this.byModel = new Map(); this.byBrand = new Map();
    for (const u of DB.units.all()) {
      const m = this.mmap.get(u.m); if (!m) continue;
      (this.byModel.get(u.m) || this.byModel.set(u.m, []).get(u.m)).push(u);
      (this.byBrand.get(m.b) || this.byBrand.set(m.b, []).get(m.b)).push(u);
    }
    this.ver++; Compat.cache.clear();
  },
  units() { return DB.units.all(); },
  model(u) { return this.mmap.get(u.m); },
  brand(u) { const m = this.model(u); return m && this.bmap.get(m.b); },
  name(u, short = false) {
    const m = this.model(u), b = m && this.bmap.get(m.b);
    if (!m) return '?';
    return (short ? '' : (b ? b.n + ' ' : '')) + m.n + (u.n ? ' ' + u.n : '');
  },
  path(u) { const m = this.model(u), b = m && this.bmap.get(m.b); return [b?.s, m?.s, u.s].filter(Boolean).join('/'); },
  dimVal(u, k) { const d = DB.dims.get(k); if (!d || d.del) return null; const i = (u.d || [])[DB.dims.full().findIndex((x) => x.id === k)]; return i >= 0 && d.v[i] && !d.v[i].del ? d.v[i] : null; },
  dimIdx(k) { return DB.dims.full().findIndex((x) => x.id === k); },
  setDim(u, k, valueIndex, by = 'ui') {
    const idx = this.dimIdx(k), d = [...(u.d || [])];
    const from = this.dimVal(u, k)?.n || '—';
    d[idx] = valueIndex; DB.units.update(u.id, { d, ['src_' + k]: { t: 'manual', by: Auth.user?.name, ts: Date.now() } });
    Rev.add({ ent: 'vehicle', id: u.id, title: this.name(DB.units.get(u.id)), changes: [{ f: DB.dims.get(k).n, from, to: DB.dims.get(k).v[valueIndex]?.n || '—' }], by });
    this.index();
  },
  attrRec(level, id) { return DB.vattr.get(level + ':' + id)?.vals || {}; },
  attr(u, k) {
    const own = this.attrRec('unit', u.id)[k]; if (own && own.v != null && own.v !== '') return { ...own, from: 'unit' };
    const m = this.model(u), mv = m && this.attrRec('model', m.id)[k]; if (mv && mv.v != null && mv.v !== '') return { ...mv, from: 'model' };
    const b = m && this.bmap.get(m.b), bv = b && this.attrRec('brand', b.id)[k]; if (bv && bv.v != null && bv.v !== '') return { ...bv, from: 'brand' };
    return null;
  },
  setAttr(level, id, k, v, src = 'manual', sug = false) {
    const key = level + ':' + id, cur = DB.vattr.get(key);
    const vals = { ...(cur?.vals || {}), [k]: { v, src, by: Auth.user?.name || 'سیستم', ts: Date.now(), sug } };
    if (cur) DB.vattr.update(key, { vals }); else DB.vattr.add({ id: key, vals });
    this.ver++; Compat.cache.clear();
  },
  completeness(u) {
    const dims = DB.dims.all(), attrs = DB.attrdefs.all();
    let f = 0; dims.forEach((d) => { if (this.dimVal(u, d.id)) f++; }); attrs.forEach((a) => { const x = this.attr(u, a.id); if (x && !x.sug) f++; });
    return pct(f, dims.length + attrs.length);
  },
  search(q, limit = 40) {
    q = normFa(q); if (!q) return [];
    const out = [];
    for (const u of DB.units.all()) { const n = normFa(this.name(u) + ' ' + (this.model(u)?.en || '') + ' ' + (u.en || '') + ' ' + this.path(u)); if (n.includes(q)) { out.push(u); if (out.length >= limit) break; } }
    return out;
  },
};

/* ================= سازگاری ================= */
const Compat = {
  cache: new Map(),
  match(u, c) {
    if (c.t === 'dim') { const v = Veh.dimVal(u, c.k); return !!v && c.v.includes(v.n); }
    if (c.t === 'attr') {
      const a = Veh.attr(u, c.k); if (!a || a.sug) return false;
      if (c.op === '>=') return Number(a.v) >= Number(c.v[0]);
      if (c.op === '<=') return Number(a.v) <= Number(c.v[0]);
      if (c.op === 'between') return Number(a.v) >= Number(c.v[0]) && Number(a.v) <= Number(c.v[1]);
      return c.v.includes(String(a.v));
    }
    if (c.t === 'veh') { const m = Veh.model(u); return c.v.some((x) => (x.l === 'u' && x.id === u.id) || (x.l === 'm' && x.id === u.m) || (x.l === 'b' && m && x.id === m.b)); }
    if (c.t === 'set') return (c.v || []).some((id) => this.setUnits(id).has(u.id));
    return false;
  },
  // گروه‌های خودرو تودرتو (۳.۳): هر گروه قاعده دارد و قاعده می‌تواند گروه‌های دیگر را در بر بگیرد (شرط «گروه خودرو» یا حالت «گروه»)
  scache: new Map(),
  setUnits(id, stack = []) {
    if (this.scache.has(id)) return this.scache.get(id);
    if (stack.includes(id)) return new Set();
    const s = DB.vsets.get(id); const out = s ? this.resolve(s.rule, null, [...stack, id]) : new Set();
    this.scache.set(id, out); return out;
  },
  setRefs(rule) {
    const ids = new Set(); if (!rule) return ids;
    if (rule.mode === 'set') (rule.sets || (rule.set ? [rule.set] : [])).forEach((x) => ids.add(x));
    [...(rule.groups || []).flat(), ...(rule.exclude || [])].forEach((c) => { if (c.t === 'set') (c.v || []).forEach((x) => ids.add(x)); });
    if (rule.limit) this.setRefs(rule.limit).forEach((x) => ids.add(x));
    return ids;
  },
  setChildren(id) { return [...this.setRefs(DB.vsets.get(id)?.rule)].filter((x) => DB.vsets.get(x)); },
  setParents(id) { return DB.vsets.all().filter((s) => this.setRefs(s.rule).has(id)).map((s) => s.id); },
  setUsedBy(id) { return [DB.services, DB.packages, DB.products].flatMap((c) => c.all()).filter((r) => this.setRefs(r.compat).has(id)); },
  wouldCycle(id, rule) {
    if (!id) return false;
    const seen = new Set(), todo = [...this.setRefs(rule)];
    while (todo.length) { const x = todo.pop(); if (x === id) return true; if (seen.has(x)) continue; seen.add(x); todo.push(...this.setRefs(DB.vsets.get(x)?.rule)); }
    return false;
  },
  setNames(ids) { return (ids || []).map((x) => '«' + (DB.vsets.get(x)?.n || '?') + '»'); },
  resolve(rule, rec, stack = []) {
    if (!rule) return new Set();
    if (rule.mode === 'set') {
      const out = new Set(); (rule.sets || (rule.set ? [rule.set] : [])).forEach((id) => this.setUnits(id, stack).forEach((x) => out.add(x)));
      if ((rule.exclude || []).length) for (const id of [...out]) { const u = DB.units.get(id); if (u && rule.exclude.some((c) => this.match(u, c))) out.delete(id); }
      return out;
    }
    if (rule.mode === 'derived') return this.derived(rec, rule);
    const key = Veh.ver + '|' + JSON.stringify(rule);
    if (this.cache.has(key)) return this.cache.get(key);
    const out = new Set();
    if (rule.mode !== 'none') {
      for (const u of Veh.units()) {
        let ok = rule.mode === 'all' || (rule.groups || []).some((g) => g.length && g.every((c) => this.match(u, c)));
        if (ok && (rule.exclude || []).some((c) => this.match(u, c))) ok = false;
        if (ok) out.add(u.id);
      }
    }
    this.cache.set(key, out); return out;
  },
  derived(rec, rule) {
    let set = null;
    const inter = (s) => { if (set === null) set = new Set(s); else set = new Set([...set].filter((x) => s.has(x))); };
    for (const c of rec.comps || []) if (c.req) { const r = DB.services.get(c.ref); if (r) inter(this.resolve(r.compat, r)); }
    for (const sl of rec.slots || []) if (sl.req) {
      const u = new Set(); (sl.items || []).forEach((pid) => { const p = DB.products.get(pid); if (p) this.resolve(p.compat, p).forEach((x) => u.add(x)); }); inter(u);
    }
    if (set === null) set = new Set(Veh.units().map((u) => u.id));
    if (rule.limit) { const l = this.resolve(rule.limit, rec); set = new Set([...set].filter((x) => l.has(x))); }
    return set;
  },
  count(rec) { return this.resolve(rec.compat, rec).size; },
  deps(rule, seen = new Set()) {
    const ks = new Set(); const scan = (c) => { if (c.t === 'attr') ks.add(c.k); };
    (rule?.groups || []).forEach((g) => g.forEach(scan)); (rule?.exclude || []).forEach(scan);
    this.setRefs(rule).forEach((id) => { if (seen.has(id)) return; seen.add(id); const s = DB.vsets.get(id); if (s) this.deps(s.rule, seen).forEach((d) => ks.add(d.k)); });
    return [...ks].map((k) => { const d = DB.attrdefs.get(k); const filled = Veh.units().filter((u) => { const a = Veh.attr(u, k); return a && !a.sug; }).length; return { k, n: d?.n || k, filled, total: Veh.units().length }; });
  },
  condText(c) {
    if (c.t === 'dim') return `${DB.dims.get(c.k)?.n || c.k} ∈ {${c.v.join('، ')}}`;
    if (c.t === 'attr') { const n = DB.attrdefs.get(c.k)?.n || c.k; if (c.op === '>=') return `${n} ≥ ${faDigits(c.v[0])}`; if (c.op === '<=') return `${n} ≤ ${faDigits(c.v[0])}`; if (c.op === 'between') return `${n} بین ${faDigits(c.v[0])} و ${faDigits(c.v[1])}`; return `${n} ∈ {${c.v.join('، ')}}`; }
    if (c.t === 'veh') return c.v.map((x) => x.l === 'b' ? 'همه‌ی ' + (Veh.bmap.get(x.id)?.n || '?') : x.l === 'm' ? (Veh.bmap.get(Veh.mmap.get(x.id)?.b)?.n || '') + ' ' + (Veh.mmap.get(x.id)?.n || '?') : Veh.name(DB.units.get(x.id) || {})).join('، ');
    if (c.t === 'set') return 'در گروه ' + (this.setNames(c.v).join(' یا ') || '…');
    return '';
  },
  describe(rule) {
    if (!rule) return 'تعریف نشده';
    if (rule.mode === 'all') return 'سازگار با همه‌ی خودروها' + ((rule.exclude || []).length ? '، به‌جز ' + rule.exclude.map((c) => this.condText(c)).join(' و ') : '');
    if (rule.mode === 'none') return 'سازگاری تعریف نشده است';
    if (rule.mode === 'set') { const n = this.setNames(rule.sets || (rule.set ? [rule.set] : [])); return (n.length > 1 ? 'گروه‌های ' : 'گروه ') + (n.join(' + ') || '…') + ((rule.exclude || []).length ? '، به‌جز ' + rule.exclude.map((c) => this.condText(c)).join(' و ') : ''); }
    if (rule.mode === 'derived') return 'برگرفته از اشتراک سازگاری اجزای اجباری' + (rule.limit ? '، محدودشده با قاعده‌ی خود پکیج' : '');
    const g = (rule.groups || []).map((gr) => gr.map((c) => this.condText(c)).join(' و ')).join(' — یا — ');
    return 'سازگار با خودروهایی که ' + (g || '…') + ((rule.exclude || []).length ? '؛ به‌جز ' + rule.exclude.map((c) => this.condText(c)).join(' و ') : '');
  },
  why(rec, u) {
    const r = rec.compat; if (!r) return '';
    if (r.mode === 'all') return 'همه‌ی خودروها';
    if (r.mode === 'derived') return 'از اجزای پکیج';
    if (r.mode === 'set') { const hit = (r.sets || [r.set]).find((id) => this.setUnits(id).has(u.id)); return 'گروه ' + (DB.vsets.get(hit)?.n || ''); }
    const g = (r.groups || []).find((gr) => gr.every((c) => this.match(u, c)));
    return g ? g.map((c) => this.condText(c)).join(' و ') : '';
  },
};

/* ================= قیمت ================= */
const PRICE_MODELS = [
  { k: 'fixed', n: 'قیمت ثابت', f: [['amount', 'مبلغ']], ex: 'کالای قیمت‌دار' },
  { k: 'min', n: 'آزاد با حداقل', f: [['min', 'حداقل']], ex: 'کسب‌وکار قیمت را تعیین می‌کند؛ کف قیمت از کاتالوگ' },
  { k: 'approved', n: 'قیمت مصوب', f: [['amount', 'مبلغ'], ['ref', 'مرجع نرخ', 'text']], ex: 'کارواش اتحادیه، کارشناسی' },
  { k: 'tolerance', n: 'قیمت با تلرانس', f: [['amount', 'مبلغ'], ['tol', 'تلرانس (٪)']], ex: 'قیمت هدف با انحراف مجاز' },
  { k: 'range', n: 'بازه‌ی قیمتی', f: [['min', 'حداقل'], ['max', 'حداکثر']], ex: 'روغن موتور ۵۰۰ هزار تا ۱۲ میلیون' },
  { k: 'avg', n: 'میانگین قیمت', f: [['avg', 'میانگین'], ['min', 'کمینه'], ['max', 'بیشینه'], ['n', 'تعداد نمونه']], ex: 'قیمت بازار از اسکرپ' },
  { k: 'discount', n: 'قیمت تخفیف‌دار', f: [['amount', 'قیمت پایه'], ['off', 'تخفیف (٪)'], ['until', 'تا تاریخ', 'text']], ex: 'کمپین' },
  { k: 'vip', n: 'قیمت ویژه (VIP)', f: [['plus', 'مازاد (٪)'], ['desc', 'شرح خدمات مازاد', 'text']], ex: 'نسخه‌ی VIP عرضه' },
  { k: 'guide', n: 'راهنمای قیمت', f: [['min', 'از'], ['max', 'تا'], ['note', 'توضیح', 'text']], ex: 'بدون الزام به قیمت دقیق' },
  { k: 'visit', n: 'هزینه‌ی ویزیت', f: [['fee', 'هزینه‌ی ویزیت']], ex: 'قیمت پس از دیدن خودرو' },
  { k: 'quote', n: 'استعلامی', f: [['note', 'توضیح', 'text']], ex: 'قیمت پس از عیب‌یابی' },
  { k: 'external', n: 'بیرون از کاتالوگ', f: [], ex: 'فروشنده قیمت را تعیین می‌کند' },
  { k: 'labor_products', n: 'اجرت + کالا', f: [['min', 'اجرت از'], ['max', 'اجرت تا']], ex: 'پکیج خدمت و کالا' },
  { k: 'sum', n: 'مجموع اجزا', f: [['off', 'تخفیف بسته (٪)']], ex: 'پکیج چند خدمت' },
  { k: 'formula', n: 'فرمول', f: [['expr', 'عبارت', 'text']], ex: 'oil_l * oil_unit_price + labor' },
];
const PROVINCES = [['THR', 'تهران'], ['ALB', 'البرز'], ['ESF', 'اصفهان'], ['KHR', 'خراسان رضوی'], ['FAR', 'فارس'], ['AZS', 'آذربایجان شرقی'], ['AZG', 'آذربایجان غربی'], ['ARD', 'اردبیل'], ['BSH', 'بوشهر'], ['CHB', 'چهارمحال و بختیاری'], ['KHJ', 'خراسان جنوبی'], ['KHS', 'خراسان شمالی'], ['KHZ', 'خوزستان'], ['ZNJ', 'زنجان'], ['SMN', 'سمنان'], ['SBL', 'سیستان و بلوچستان'], ['QZV', 'قزوین'], ['QOM', 'قم'], ['KRD', 'کردستان'], ['KRM', 'کرمان'], ['KRS', 'کرمانشاه'], ['KBA', 'کهگیلویه و بویراحمد'], ['GLS', 'گلستان'], ['GIL', 'گیلان'], ['LRS', 'لرستان'], ['MZN', 'مازندران'], ['MRK', 'مرکزی'], ['HRM', 'هرمزگان'], ['HMD', 'همدان'], ['YZD', 'یزد'], ['ILM', 'ایلام']];
const provName = (k) => PROVINCES.find((p) => p[0] === k)?.[1] || k;
const PRICE_ROLES = { base: 'پایه', approved: 'مصوب', discount: 'تخفیف', vip: 'VIP', guide: 'راهنما', visit: 'ویزیت', labor: 'اجرت' };
const Price = {
  model(k) { return PRICE_MODELS.find((m) => m.k === k) || { n: k, f: [] }; },
  valText(model, v = {}) {
    switch (model) {
      case 'fixed': case 'approved': return toman(v.amount);
      case 'min': return 'از ' + toman(v.min);
      case 'tolerance': return toman(v.amount) + ' ± ' + faDigits(v.tol || 0) + '٪';
      case 'range': case 'guide': case 'labor_products': return fa(v.min) + ' تا ' + toman(v.max);
      case 'avg': return 'میانگین ' + toman(v.avg);
      case 'discount': return toman(Math.round((v.amount || 0) * (1 - (v.off || 0) / 100))) + ` (${faDigits(v.off || 0)}٪ تخفیف)`;
      case 'vip': return '+' + faDigits(v.plus || 0) + '٪';
      case 'visit': return 'ویزیت ' + toman(v.fee);
      case 'quote': return 'استعلامی';
      case 'external': return 'بیرون از کاتالوگ';
      case 'sum': return 'مجموع اجزا' + (v.off ? ` − ${faDigits(v.off)}٪` : '');
      case 'formula': return 'فرمول';
      default: return '—';
    }
  },
  axisVal(u, axis) {
    if (!axis || !u) return null;
    if (DB.dims.get(axis)) return Veh.dimVal(u, axis)?.n || null;
    const a = Veh.attr(u, axis); return a && !a.sug ? String(a.v) : null;
  },
  item(rec) { return (rec.price?.items || [])[0]; },
  scope(it, prov) { const o = prov && it?.byProv?.[prov]; return o && (o.table || o.vals) ? o : it; },
  cell(it, u, prov) {
    if (!it) return null;
    const sc = this.scope(it, prov);
    if (it.axis && sc.table) {
      const v = this.axisVal(u, it.axis); const key = v && Object.keys(sc.table).find((k) => normFa(faDigits(k)) === normFa(faDigits(v)));
      return { model: it.model, vals: key ? sc.table[key] : (sc.table['*'] || null), key: key || null, prov: sc !== it ? prov : null };
    }
    if (sc !== it) return { model: it.model, vals: sc.vals, prov };
    if (it.axis && it.table) {
      const v = this.axisVal(u, it.axis); const key = v && Object.keys(it.table).find((k) => normFa(faDigits(k)) === normFa(faDigits(v)));
      return { model: it.model, vals: key ? it.table[key] : (it.table['*'] || null), key: key || null };
    }
    return { model: it.model, vals: it.vals };
  },
  forUnit(rec, u, prov) {
    if (!rec.price?.on) return { text: 'بدون قیمت در کاتالوگ', amount: null };
    const it = this.item(rec); if (!it) return { text: '—', amount: null };
    if (it.model === 'sum') {
      let tot = 0, ok = 0; for (const c of rec.comps || []) { const s = DB.services.get(c.ref); if (!s || !c.req) continue; const p = this.forUnit(s, u); if (p.amount) { tot += p.amount; ok++; } }
      const off = it.vals?.off || 0; return ok ? { text: 'از ' + toman(Math.round(tot * (1 - off / 100))), amount: Math.round(tot * (1 - off / 100)) } : { text: 'مجموع اجزا', amount: null };
    }
    if (it.model === 'labor_products') {
      let pmin = 0, pmax = 0; for (const sl of rec.slots || []) { if (!sl.req) continue; const p = DB.products.get(sl.items?.[0]); const g = p && this.item(p); if (g?.vals) { pmin += g.vals.min || 0; pmax += g.vals.max || 0; } }
      const v = it.vals || {}; return { text: `${fa((v.min || 0) + pmin)} تا ${toman((v.max || 0) + pmax)}`, amount: (v.min || 0) + pmin, sub: 'اجرت + کالا' };
    }
    const c = this.cell(it, u, prov);
    if (!c || !c.vals) return { text: it.axis ? 'برای این خودرو تعریف نشده' : '—', amount: null };
    const amt = c.vals.amount ?? c.vals.min ?? c.vals.fee ?? c.vals.avg ?? null;
    return { text: this.valText(c.model, c.vals), amount: amt, key: c.key, prov: c.prov };
  },
  provCount(rec) { return Object.keys(this.item(rec)?.byProv || {}).filter((k) => { const o = this.item(rec).byProv[k]; return o.table || o.vals; }).length; },
  summary(rec) {
    if (!rec.price?.on) return rec.kind === 'product' ? '<span class="faint">بیرون از کاتالوگ</span>' : '<span class="faint">ندارد</span>';
    const it = this.item(rec); if (!it) return '<span class="faint">—</span>';
    const pc = this.provCount(rec); if (pc) return this.summary({ ...rec, price: { ...rec.price, items: [{ ...it, byProv: null }] } }) + ` <span class="chip info" title="قیمت جدا برای ${faDigits(pc)} استان">${icon('map', 11)} ${fa(pc)} استان</span>`;
    if (it.axis && it.table) { const vals = Object.values(it.table).map((v) => v.amount ?? v.min).filter((x) => x != null); return vals.length ? `${fa(Math.min(...vals))} تا ${fa(Math.max(...vals))} <span class="tiny faint">بر اساس ${DB.dims.get(it.axis)?.n || DB.attrdefs.get(it.axis)?.n || it.axis}</span>` : '—'; }
    return this.valText(it.model, it.vals);
  },
};

/* ================= ارزیابی ================= */
const CRIT_TYPES = {
  filled: 'پر بودن فیلد', minlen: 'حداقل طول متن', mincount: 'حداقل تعداد', compat: 'خودروی سازگار', price: 'قیمت تعریف‌شده', cat: 'دسته تعیین‌شده', img: 'حداقل تصویر', imgok: 'تصویر تأییدشده', forbidden: 'نبودن واژه‌ی ممنوع', ai: 'داوری هوش مصنوعی', dim: 'طبقه‌ی خودرو پر باشد', attr: 'ویژگی خودرو پر باشد',
};
const Eval = {
  fw(kind) { return DB.frameworks.all().find((f) => f.kind === kind); },
  val(rec, f) { return f.split('.').reduce((o, k) => o?.[k], rec); },
  check(rec, c) {
    const v = c.field ? this.val(rec, c.field) : null;
    switch (c.type) {
      case 'filled': return Array.isArray(v) ? v.length > 0 : !!String(v ?? '').trim();
      case 'minlen': return String(v || '').replace(/<[^>]+>/g, '').trim().length >= c.n;
      case 'mincount': return (v || []).length >= c.n;
      case 'compat': return Compat.count(rec) >= (c.n || 1);
      case 'price': return !!rec.price?.on && (rec.price.items || []).length > 0;
      case 'cat': return !!rec.cat;
      case 'img': return (rec.images || []).length >= (c.n || 1);
      case 'imgok': return (rec.images || []).some((i) => i.ok);
      case 'forbidden': { const t = normFa([rec.title, rec.short, rec.long].join(' ')); return !(c.words || []).some((w) => t.includes(normFa(w))); }
      case 'ai': { const t = String(rec.long || rec.short || ''); return t.length > 60 && !/شعبه|دیجی‌کالا|اسنپ/.test(t); }
      case 'dim': return !!Veh.dimVal(rec, c.field);
      case 'attr': { const a = Veh.attr(rec, c.field); return !!a && !a.sug; }
      default: return true;
    }
  },
  run(rec, fw = this.fw(rec.kind || 'vehicle')) {
    if (!fw) return { score: 100, results: [], blocked: false, suggest: 'ready' };
    const results = fw.crit.map((c) => ({ c, pass: this.check(rec, c) }));
    const tw = fw.crit.reduce((s, c) => s + (+c.w || 0), 0) || 1;
    const pw = results.filter((r) => r.pass).reduce((s, r) => s + (+r.c.w || 0), 0);
    const score = Math.round((pw / tw) * 100);
    const blocked = results.some((r) => !r.pass && r.c.req);
    const suggest = blocked ? 'fix' : score < fw.th ? 'review' : fw.human ? 'review' : 'ready';
    return { score, results, blocked, suggest, tw, pw };
  },
};

/* ================= نقش‌ها و کاربران ================= */
const LEVEL_RANK = { none: 0, view: 1, edit: 2, full: 3 };
const ACTION_LEVEL = { view: 'view', create: 'edit', edit: 'edit', io: 'edit', approve: 'full', publish: 'full', delete: 'full' };
const allPerms = () => Object.fromEntries(SECTIONS.map(([k]) => [k, ACTIONS.map(([a]) => a)]));
const permsFor = (map) => Object.fromEntries(SECTIONS.map(([k]) => [k, map[k] || (['dash', 'activity', 'help'].includes(k) ? ['view'] : [])]));
const Auth = {
  user: null,
  role() { return DB.roles.get(this.viewAs || this.user?.role); },
  // سطح هر بخش: none | view | edit | full (۳.۳)؛ هر کار رابط به یک سطح نیاز دارد (ACTION_LEVEL)
  level(sec) { const r = this.role(); if (!r) return 'none'; if (r.lock) return 'full'; if (r.lv) return r.lv[sec] || 'none'; const p = r.perms?.[sec] || []; return p.some((x) => ['approve', 'publish', 'delete'].includes(x)) ? 'full' : p.some((x) => ['create', 'edit', 'io'].includes(x)) ? 'edit' : p.length ? 'view' : 'none'; },
  can(sec, act = 'view') { const need = ACTION_LEVEL[act] || 'view'; return LEVEL_RANK[this.level(sec)] >= LEVEL_RANK[need]; },
  login(u) { this.user = u; this.viewAs = null; DB.users.update(u.id, { last: Date.now() }); Log.add('info', `ورود ${u.name} (${u.un})`, 'ui'); },
  logout() { this.user = null; Store.save('session', null); },
};

/* ================= کارهای پس‌زمینه (زنده) ================= */
const JOB_TYPES = {
  scrape: ['استخراج', 'globe', '#2563EB'], ai: ['هوش مصنوعی', 'sparkles', '#7C3AED'], image: ['تولید تصویر', 'image', '#EE2CD1'], eval: ['ارزیابی', 'shield', '#10A36B'],
  compat: ['سازگاری', 'car', '#16D4B1'], flow: ['جریان کار', 'flow', '#FF7940'], release: ['انتشار', 'rocket', '#4F39F6'], import: ['درون‌ریزی', 'upload', '#3556DB'], backup: ['پشتیبان', 'archive', '#71717A'], review: ['بازبینی', 'check', '#E5A400'],
};
const Jobs = {
  list: [], timer: null,
  start({ type, title, total = 20, by = Auth.user?.name || 'سیستم', step = 1, speed = 1, onStep, onDone, log = [] }) {
    const j = { id: uid('job'), type, title, total, done: 0, by, status: 'run', started: Date.now(), log: [...log], onStep, onDone, step, speed };
    this.list.unshift(j); this.ensure(); Bus.emit('jobs'); Log.add('info', `شروع کار: ${title}`, 'job'); return j;
  },
  quick(type, title) { const j = this.start({ type, title, total: 1, speed: 0 }); return { done: () => { j.done = 1; j.status = 'ok'; j.ended = Date.now(); Bus.emit('jobs'); } }; },
  ensure() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      let any = false;
      for (const j of this.list) {
        if (j.status !== 'run' || !j.speed) continue; any = true;
        if (Math.random() > 0.8 / j.speed) continue;
        const prev = j.done; j.done = Math.min(j.total, j.done + j.step);
        if (j.onStep) for (let i = prev; i < j.done; i++) { const m = j.onStep(i); if (m) j.log.push(m); }
        if (j.log.length > 60) j.log.splice(0, j.log.length - 60);
        if (j.done >= j.total) { j.status = 'ok'; j.ended = Date.now(); j.log.push('✓ پایان کار'); Log.add('ok', `پایان کار: ${j.title}`, 'job'); try { j.onDone && j.onDone(j); } catch (e) { console.warn(e); } toast(`پایان: ${j.title}`, { icon: JOB_TYPES[j.type]?.[1] || 'check' }); }
      }
      Bus.emit('jobs');
      if (!any) { clearInterval(this.timer); this.timer = null; }
    }, 900);
  },
  running() { return this.list.filter((j) => j.status === 'run' || j.status === 'pause'); },
  pause(j) { j.status = j.status === 'pause' ? 'run' : 'pause'; this.ensure(); Bus.emit('jobs'); },
  cancel(j) { j.status = 'cancel'; j.ended = Date.now(); j.log.push('× لغو شد'); Bus.emit('jobs'); },
};

/* ================= ریویژن و لاگ ================= */
const Rev = {
  list: [],
  load() { this.list = Store.load('revs', []); },
  add({ ent, id, title, changes = [], by = 'ui', note = '' }) {
    const r = { id: uid('rev'), ent, rid: id, title, changes, by, user: Auth.user?.name || 'سیستم', ts: Date.now(), note, n: this.list.filter((x) => x.rid === id).length + 1 };
    this.list.unshift(r); if (this.list.length > 400) this.list.length = 400; Store.save('revs', this.list); return r;
  },
  of(id) { return this.list.filter((r) => r.rid === id); },
};
const Log = {
  list: [],
  load() { this.list = Store.load('logs', null) || []; },
  add(lvl, msg, ch = 'ui', extra = {}) { this.list.unshift({ id: uid('lg'), lvl, msg, ch, user: Auth.user?.name || 'سیستم', ts: Date.now(), ...extra }); if (this.list.length > 300) this.list.length = 300; Store.save('logs', this.list); Bus.emit('log'); },
  seed() {
    const t = Date.now(), m = 60000;
    return [
      ['info', 'ورود داده‌ی آغازین از فایل‌های مرجع: ۱۸۴ خدمت، ۶۷ پکیج، ۲٬۰۴۸ واحد خودرو', 'system', 240],
      ['ok', 'انتشار r1 (پایه) ساخته شد: ۱۸۲ خدمت و ۶ پکیج', 'system', 230],
      ['warn', 'خدمت «سرویس کامل خودرو»: حداقل قیمت ۸۰۰٬۰۰۰٬۰۰۰ تومان پرت است؛ به بازبینی رفت', 'flow', 220],
      ['warn', 'خدمت «روشویی»: سازگاری قدیمی «کلاس ۳، ۵، ۷» نگاشت نشده است', 'system', 215],
      ['info', 'MCP: ایجنت Claude Code با توکن «ایجنت تکمیل خودرو» وصل شد', 'mcp', 120],
      ['info', 'API: GET /api/v3/services?stage=ready (۲۰۰، ۴۸ میلی‌ثانیه)', 'api', 95],
      ['err', 'اتصال AvalAI: سهمیه‌ی روزانه تمام شد (۴۲۹)؛ کار «تکمیل توضیحات» متوقف شد', 'ai', 70],
      ['ok', 'پشتیبان روزانه ساخته شد (۴۱۲ مگابایت)', 'system', 60],
      ['info', 'جریان «پردازش محصول خام تا کاتالوگ» روی ۱۲ محصول اجرا شد', 'flow', 30],
    ].map(([lvl, msg, ch, ago], i) => ({ id: 'lg' + i, lvl, msg, ch, user: ch === 'mcp' ? 'ایجنت' : 'سیستم', ts: t - ago * m }));
  },
};

// هر تغییر در گروه‌ها یا خودروها نتیجه‌ی گروه‌های تودرتو را باطل می‌کند
Bus.on('data', (n) => { if (['vsets', 'units', 'vattr', 'dims', 'attrdefs'].includes(n)) { Compat.cache.clear(); Compat.scache.clear(); } });
