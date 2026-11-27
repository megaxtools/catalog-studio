/* مدل دامنه‌ی پروتوتایپ: بانک خودروها، سازگاری، قیمت‌گذاری، ارزیابی، دسترسی‌ها و پیکربندی‌های پیش‌فرض.
   همان منطقی که سند docs/v3 توصیف می‌کند، در ساده‌ترین شکل اجرایی. */
(function () {
  const P = window.P;
  const SEED = window.SEED;
  const V = (P.V = {});

  /* ================= بانک خودروها ================= */
  V.brands = SEED.vehicles.brands;
  V.models = SEED.vehicles.models;
  V.units = SEED.vehicles.units;
  V.dims = SEED.vehicles.dims; // طبقه‌بندی‌های موجود در فایل خودروها
  V.brand = new Map(V.brands.map((b) => [b.id, b]));
  V.model = new Map(V.models.map((m) => [m.id, m]));
  V.unit = new Map(V.units.map((u) => [u.id, u]));
  V.modelsOf = new Map();
  V.models.forEach((m) => { if (!V.modelsOf.has(m.b)) V.modelsOf.set(m.b, []); V.modelsOf.get(m.b).push(m); });
  V.unitsOf = new Map();
  V.units.forEach((u) => { if (!V.unitsOf.has(u.m)) V.unitsOf.set(u.m, []); V.unitsOf.get(u.m).push(u); });
  V.dimIndex = Object.fromEntries(V.dims.map((d, i) => [d.k, i]));

  // ویژگی‌های تازه‌ی نسخه‌ی ۳ (در منبع نیستند؛ خالی شروع می‌شوند و با ورود، AI یا دستی تکمیل می‌شوند)
  V.ATTRS = [
    { k: 'year_from', n: 'سال شروع تولید', type: 'number', level: 'model', unit: 'میلادی' },
    { k: 'year_to', n: 'سال پایان تولید', type: 'number', level: 'model', unit: 'میلادی', hint: 'خالی یعنی هنوز تولید می‌شود' },
    { k: 'fuel', n: 'نوع سوخت', type: 'enum', level: 'trim', values: ['بنزین', 'دیزل', 'دوگانه‌سوز', 'هیبرید', 'هیبرید پلاگین', 'برقی'] },
    { k: 'transmission', n: 'نوع گیربکس', type: 'enum', level: 'trim', values: ['دستی', 'اتوماتیک', 'CVT', 'دوکلاچه'] },
    { k: 'cylinders', n: 'تعداد سیلندر', type: 'enum', level: 'trim', values: ['۳', '۴', '۵', '۶', '۸', '۱۰', '۱۲'] },
    { k: 'engine_cc', n: 'حجم موتور', type: 'number', level: 'trim', unit: 'سی‌سی' },
    { k: 'drive', n: 'دیفرانسیل', type: 'enum', level: 'trim', values: ['جلو', 'عقب', 'چهارچرخ'] },
    { k: 'aspiration', n: 'تنفس موتور', type: 'enum', level: 'trim', values: ['تنفس طبیعی', 'توربو', 'سوپرشارژ'] },
    { k: 'oil_capacity', n: 'حجم روغن موتور', type: 'number', level: 'trim', unit: 'لیتر' },
    { k: 'doors', n: 'تعداد درب', type: 'enum', level: 'model', values: ['۲', '۳', '۴', '۵'] },
  ];
  V.attrDef = Object.fromEntries(V.ATTRS.map((a) => [a.k, a]));

  V.dimVal = (u, k) => { const i = u.d[V.dimIndex[k]]; return i >= 0 ? V.dims[V.dimIndex[k]].values[i] : null; };
  // ویژگی فنی با ارث‌بری: تیپ ← مدل ← برند
  V.attr = (u, k) => {
    const va = P.S.persist.vattrs;
    const own = va['u' + u.id] && va['u' + u.id][k];
    if (own != null && own !== '') return { v: own, from: 'تیپ' };
    const m = va['m' + u.m] && va['m' + u.m][k];
    if (m != null && m !== '') return { v: m, from: 'مدل' };
    const b = va['b' + V.model.get(u.m).b] && va['b' + V.model.get(u.m).b][k];
    if (b != null && b !== '') return { v: b, from: 'برند' };
    return null;
  };
  V.label = (u, short) => {
    const m = V.model.get(u.m), b = V.brand.get(m.b);
    return short ? `${m.n}${u.n ? ' ' + u.n : ''}` : `${b.n} ${m.n}${u.n ? ' ' + u.n : ''}`;
  };
  V.selLabel = (s) => {
    if (s.l === 'b') return 'همه‌ی ' + V.brand.get(s.id).n;
    if (s.l === 'm') { const m = V.model.get(s.id); return `${V.brand.get(m.b).n} ${m.n}`; }
    return V.label(V.unit.get(s.id));
  };
  V.completeness = (u) => {
    const dimsFilled = V.dims.filter((d) => V.dimVal(u, d.k)).length;
    const attrsFilled = V.ATTRS.filter((a) => V.attr(u, a.k)).length;
    return { dims: dimsFilled, attrs: attrsFilled, total: Math.round(((dimsFilled + attrsFilled) / (V.dims.length + V.ATTRS.length)) * 100) };
  };

  /* ================= سازگاری ================= */
  const C = (P.Compat = {});
  // شکل: {mode:'all'} | {mode:'none'} | {mode:'rules', groups:[[cond]], exclude:[cond]} | {mode:'derived'}
  // cond: {t:'dim',k,v:[slug]} | {t:'attr',k,v:[value]} | {t:'veh',v:[{l:'b'|'m'|'u',id}]}
  C.match = (u, c) => {
    if (c.t === 'dim') { const v = V.dimVal(u, c.k); return !!v && c.v.includes(v.s); }
    if (c.t === 'attr') { const a = V.attr(u, c.k); return !!a && c.v.map(String).includes(String(a.v)); }
    if (c.t === 'veh') return c.v.some((s) => (s.l === 'u' ? s.id === u.id : s.l === 'm' ? s.id === u.m : s.id === V.model.get(u.m).b));
    return false;
  };
  const cache = new Map();
  C.resolve = (spec, ent) => {
    if (!spec || spec.mode === 'all') return V.units;
    if (spec.mode === 'none') return [];
    if (spec.mode === 'derived' && ent) return C.derived(ent).units;
    const key = JSON.stringify(spec) + '|' + P.S.persist.vattrsRev;
    if (cache.has(key)) return cache.get(key);
    const groups = (spec.groups || []).filter((g) => g.length);
    const res = V.units.filter((u) => (groups.length ? groups.some((g) => g.every((c) => C.match(u, c))) : true) && !(spec.exclude || []).some((c) => C.match(u, c)));
    cache.set(key, res);
    return res;
  };
  C.condText = (c) => {
    if (c.t === 'dim') { const d = V.dims[V.dimIndex[c.k]]; return `${d.title}: ${c.v.map((s) => (d.values.find((x) => x.s === s) || { n: s }).n).join(' یا ')}`; }
    if (c.t === 'attr') return `${V.attrDef[c.k].n}: ${c.v.join(' یا ')}`;
    if (c.t === 'veh') return c.v.length <= 3 ? c.v.map(V.selLabel).join('، ') : `${c.v.slice(0, 3).map(V.selLabel).join('، ')} و ${P.fa(c.v.length - 3)} مورد دیگر`;
    return '';
  };
  C.text = (spec) => {
    if (!spec || spec.mode === 'all') return 'همه‌ی خودروها';
    if (spec.mode === 'none') return 'تعریف‌نشده';
    if (spec.mode === 'derived') return 'برگرفته از اجزای پکیج';
    const g = (spec.groups || []).filter((x) => x.length).map((x) => x.map(C.condText).join(' و ')).join(' | یا | ');
    const ex = (spec.exclude || []).map(C.condText).join('، ');
    return (g || 'همه') + (ex ? ` (به‌جز ${ex})` : '');
  };
  // سازگاری پکیج = اشتراک سازگاری اجزای اجباری، به‌علاوه‌ی محدودیت خود پکیج
  C.derived = (pkg) => {
    let set = null;
    const parts = [];
    (pkg.components || []).filter((c) => c.req).forEach((c) => {
      const e = P.E.get(c.kind, c.ref);
      if (!e) return;
      const us = C.resolve(e.compat, e);
      parts.push({ c, e, n: us.length });
      const ids = new Set(us.map((u) => u.id));
      set = set ? new Set([...set].filter((x) => ids.has(x))) : ids;
    });
    let units = set ? V.units.filter((u) => set.has(u.id)) : V.units;
    if (pkg.compat && pkg.compat.mode === 'rules') {
      const own = new Set(C.resolve(pkg.compat).map((u) => u.id));
      units = units.filter((u) => own.has(u.id));
    }
    return { units, parts };
  };

  /* ================= قیمت‌گذاری ================= */
  const PR = (P.Price = {});
  PR.TYPES = [
    { k: 'fixed', n: 'قیمت ثابت', d: 'یک مبلغ مشخص', f: [['amount', 'مبلغ']] },
    { k: 'approved', n: 'نرخ مصوب', d: 'مبلغ رسمی؛ کسب‌وکار فقط تخفیف یا VIP می‌دهد', f: [['amount', 'نرخ مصوب'], ['source', 'مرجع نرخ', 'text']] },
    { k: 'tolerance', n: 'قیمت با تلرانس', d: 'مبلغ پایه با درصد مجاز بالا و پایین', f: [['amount', 'مبلغ پایه'], ['tol', 'تلرانس (درصد)', 'pct']] },
    { k: 'range', n: 'بازه‌ی قیمت', d: 'حداقل تا حداکثر', f: [['min', 'حداقل'], ['max', 'حداکثر']] },
    { k: 'average', n: 'میانگین قیمت', d: 'میانگین از نمونه‌های بازار، با کمینه و بیشینه', f: [['avg', 'میانگین'], ['min', 'کمینه'], ['max', 'بیشینه'], ['samples', 'تعداد نمونه', 'int']] },
    { k: 'discount', n: 'قیمت تخفیف‌دار', d: 'قیمت پایه و تخفیف درصدی یا مبلغی', f: [['amount', 'قیمت پایه'], ['off', 'تخفیف (درصد)', 'pct'], ['until', 'تا تاریخ', 'text']] },
    { k: 'vip', n: 'قیمت ویژه (VIP)', d: 'قیمت پایه به‌علاوه‌ی مازاد VIP با شرح خدمات بیشتر', f: [['amount', 'قیمت پایه'], ['extra', 'مازاد VIP'], ['desc', 'شرح خدمات مازاد', 'text']] },
    { k: 'guide', n: 'راهنمای قیمت', d: 'بدون الزام به قیمت دقیق؛ فقط راهنما برای کسب‌وکار', f: [['min', 'از'], ['max', 'تا'], ['note', 'توضیح راهنما', 'text']] },
    { k: 'visit', n: 'قیمت ویزیت', d: 'فقط هزینه‌ی نوبت و ویزیت؛ هزینه‌ی کار در محل', f: [['amount', 'هزینه‌ی ویزیت'], ['note', 'توضیح', 'text']] },
    { k: 'quote', n: 'استعلامی', d: 'قیمت پس از بازدید یا عیب‌یابی اعلام می‌شود', f: [['note', 'توضیح', 'text']] },
    { k: 'labor_products', n: 'اجرت + کالا', d: 'اجرت کار به‌علاوه‌ی قیمت کالاهای انتخاب‌شده ضرب در تعداد', f: [['labor_min', 'اجرت از'], ['labor_max', 'اجرت تا']] },
    { k: 'sum', n: 'مجموع اجزا', d: 'جمع قیمت اجزا با تخفیف اختیاری', f: [['off', 'تخفیف بسته (درصد)', 'pct']] },
    { k: 'formula', n: 'فرمول', d: 'محاسبه از متغیرها؛ مثلاً حجم روغن × قیمت هر لیتر + اجرت', f: [['expr', 'فرمول', 'mono']] },
  ];
  PR.type = (k) => PR.TYPES.find((t) => t.k === k) || PR.TYPES[0];
  // متغیرهای قیمت: هر متغیر به یک طبقه‌بندی یا ویژگی خودرو، یا فهرست دستی وصل است
  PR.defaultVars = () => [
    { k: 'carwash-type', n: 'تیپ کارواش (اتحادیه)', src: { t: 'dim', k: 'carwash' } },
    { k: 'inspection-type', n: 'تیپ کارشناسی', src: { t: 'dim', k: 'inspection' } },
    { k: 'build-origin', n: 'اصالت ساخت خودرو', src: { t: 'dim', k: 'origin' } },
    { k: 'price-group', n: 'گروه قیمتی', src: { t: 'dim', k: 'economic' }, note: 'نگاشت پیشنهادی؛ تأیید شود' },
    { k: 'body-class', n: 'کلاس بدنه', src: { t: 'dim', k: 'body' } },
    { k: 'cylinder-count', n: 'تعداد سیلندر', src: { t: 'attr', k: 'cylinders' } },
    { k: 'fuel-type', n: 'نوع سوخت', src: { t: 'attr', k: 'fuel' } },
    { k: 'wash-scope', n: 'دامنه‌ی شست‌وشو', src: { t: 'list', values: ['روشویی', 'روشویی و توشویی', 'کامل'] } },
  ];
  PR.varValues = (v) => {
    if (!v) return [];
    if (v.src.t === 'dim') return V.dims[V.dimIndex[v.src.k]].values.map((x) => ({ s: x.s, n: x.n }));
    if (v.src.t === 'attr') return (V.attrDef[v.src.k].values || []).map((x) => ({ s: x, n: x }));
    return (v.src.values || []).map((x) => ({ s: x, n: x }));
  };
  PR.varOfUnit = (v, u) => {
    if (v.src.t === 'dim') { const d = V.dimVal(u, v.src.k); return d && d.s; }
    if (v.src.t === 'attr') { const a = V.attr(u, v.src.k); return a && String(a.v); }
    return null;
  };
  PR.fmt = (sp) => {
    if (!sp || !sp.type) return 'تعریف‌نشده';
    const v = sp.values || {};
    switch (sp.type) {
      case 'fixed': return P.toman(v.amount);
      case 'approved': return `${P.toman(v.amount)} (مصوب)`;
      case 'tolerance': return `${P.toman(v.amount)} ± ${P.fa(v.tol || 0)}٪`;
      case 'range': case 'guide': { const g = sp.type === 'guide' ? ' (راهنما)' : ''; if (v.min != null && v.max != null) return `${P.num(v.min)} تا ${P.num(v.max)} تومان${g}`; if (v.min != null) return `از ${P.num(v.min)} تومان${g}`; if (v.max != null) return `تا ${P.num(v.max)} تومان${g}`; return sp.type === 'guide' ? 'راهنما بدون عدد' : '—'; }
      case 'average': return `میانگین ${P.toman(v.avg)}`;
      case 'discount': return `${P.toman(Math.round((v.amount || 0) * (1 - (v.off || 0) / 100)))} (${P.fa(v.off || 0)}٪ تخفیف)`;
      case 'vip': return `${P.toman(v.amount)} + VIP ${P.num(v.extra)}`;
      case 'visit': return `ویزیت ${P.toman(v.amount)}`;
      case 'quote': return 'استعلامی';
      case 'labor_products': return `اجرت ${P.num(v.labor_min)} تا ${P.num(v.labor_max)} + کالا`;
      case 'sum': return `مجموع اجزا${v.off ? ` با ${P.fa(v.off)}٪ تخفیف` : ''}`;
      case 'formula': return 'فرمول: ' + (v.expr || '');
    }
    return '';
  };
  PR.text = (pr) => {
    if (!pr) return 'تعریف‌نشده';
    if (pr.axis) {
      const v = P.S.persist.priceVars.find((x) => x.k === pr.axis);
      const cells = Object.values(pr.table || {}).filter((c) => c && c.type);
      return `وابسته به ${v ? v.n : pr.axis} (${P.fa(cells.length)} مقدار)`;
    }
    return PR.fmt(pr.base);
  };
  PR.forUnit = (pr, u) => {
    if (!pr) return null;
    if (pr.axis) {
      const v = P.S.persist.priceVars.find((x) => x.k === pr.axis);
      const val = v && PR.varOfUnit(v, u);
      const cell = val != null && pr.table && pr.table[val];
      return cell && cell.type ? cell : pr.table && pr.table['*'] && pr.table['*'].type ? pr.table['*'] : null;
    }
    return pr.base;
  };
  PR.defined = (pr) => !!pr && (pr.axis ? Object.values(pr.table || {}).some((c) => c && c.type) : !!(pr.base && pr.base.type));

  /* ================= دسترسی‌ها ================= */
  P.SECTIONS = [
    ['dashboard', 'پیشخوان'], ['vehicles', 'بانک خودروها'], ['product', 'محصولات'], ['service', 'خدمات'], ['package', 'پکیج‌ها'],
    ['taxonomy', 'گروه‌ها و دسته‌ها'], ['pricing', 'قیمت‌گذاری'], ['media', 'استودیوی تصویر'], ['workflows', 'جریان‌های کار'],
    ['evaluation', 'چارچوب‌های ارزیابی'], ['schemas', 'اسکیماها'], ['outputs', 'خروجی و انتشار'], ['import', 'ورود داده'],
    ['users', 'کاربران و نقش‌ها'], ['settings', 'تنظیمات و اتصال‌ها'],
  ];
  P.ACTIONS = [['view', 'دیدن'], ['create', 'ساختن'], ['edit', 'ویرایش'], ['approve', 'تأیید'], ['publish', 'انتشار'], ['delete', 'حذف']];
  const allPerm = () => Object.fromEntries(P.SECTIONS.map(([s]) => [s, P.ACTIONS.map(([a]) => a)]));
  P.defaultRoles = () => [
    { id: 'super', n: 'مدیر کل', d: 'دسترسی کامل؛ قابل ویرایش یا حذف نیست', locked: true, perms: allPerm() },
    { id: 'editor', n: 'ویراستار محتوا', d: 'ویرایش محصولات، خدمات و پکیج‌ها؛ بدون تأیید و انتشار', perms: {
      dashboard: ['view'], vehicles: ['view'], product: ['view', 'create', 'edit'], service: ['view', 'create', 'edit'], package: ['view', 'create', 'edit'],
      taxonomy: ['view'], pricing: ['view'], media: ['view', 'create'], evaluation: ['view'], import: ['view', 'create'] } },
    { id: 'reviewer', n: 'بازبین و تأییدکننده', d: 'بررسی صف بازبینی و تأیید رکوردها', perms: {
      dashboard: ['view'], vehicles: ['view'], product: ['view', 'approve'], service: ['view', 'approve'], package: ['view', 'approve'],
      taxonomy: ['view'], pricing: ['view'], evaluation: ['view'], outputs: ['view'] } },
    { id: 'pricing', n: 'کارشناس قیمت', d: 'تعریف مدل‌ها و جدول‌های قیمت', perms: {
      dashboard: ['view'], vehicles: ['view'], product: ['view', 'edit'], service: ['view', 'edit'], package: ['view', 'edit'], pricing: ['view', 'create', 'edit', 'approve'] } },
    { id: 'designer', n: 'طراح تصویر', d: 'تولید و انتخاب تصاویر شاخص', perms: {
      dashboard: ['view'], product: ['view'], service: ['view'], package: ['view'], media: ['view', 'create', 'edit', 'approve', 'delete'] } },
    { id: 'vehdata', n: 'کارشناس داده‌ی خودرو', d: 'تکمیل بانک خودروها', perms: {
      dashboard: ['view'], vehicles: ['view', 'create', 'edit', 'approve'], import: ['view', 'create'] } },
  ];
  P.defaultUsers = () => [
    { id: 1, u: 'admin', n: 'مدیر سیستم', role: 'super', active: true },
    { id: 2, u: 'editor', n: 'ویراستار نمونه', role: 'editor', active: true },
    { id: 3, u: 'reviewer', n: 'بازبین نمونه', role: 'reviewer', active: true },
    { id: 4, u: 'designer', n: 'طراح نمونه', role: 'designer', active: true },
    { id: 5, u: 'cars', n: 'کارشناس خودرو نمونه', role: 'vehdata', active: false },
  ];
  P.me = () => P.S.persist.users.find((u) => u.id === P.S.persist.session);
  P.can = (sec, act = 'view') => {
    const u = P.me(); if (!u) return false;
    const r = P.S.persist.roles.find((x) => x.id === u.role); if (!r) return false;
    return (r.perms[sec] || []).includes(act);
  };

  /* ================= وضعیت‌ها و ارزیابی ================= */
  P.STATUSES = [
    ['raw', 'داده‌ی خام', 'idle'], ['review', 'در انتظار بررسی', 'wait'], ['fix', 'نیازمند اصلاح', 'err'],
    ['approved', 'تأییدشده', 'ok'], ['ready', 'آماده‌ی انتشار', 'info'], ['published', 'منتشرشده', 'run'],
  ];
  P.statusChip = (s) => { const x = P.STATUSES.find((t) => t[0] === s) || P.STATUSES[0]; return P.chip(x[2], x[1]); };
  P.statusName = (s) => (P.STATUSES.find((t) => t[0] === s) || P.STATUSES[0])[1];

  const EV = (P.Eval = {});
  EV.CHECKS = [
    ['filled', 'پر بودن فیلد'], ['min_len', 'حداقل طول متن'], ['min_count', 'حداقل تعداد'], ['compat', 'سازگاری تعریف‌شده'],
    ['compat_min', 'حداقل تعداد خودروی سازگار'], ['price', 'قیمت تعریف‌شده'], ['category', 'دسته‌ی تعیین‌شده'], ['forbidden', 'نبودن واژه‌ی ممنوع'], ['ai', 'داوری هوش مصنوعی'],
  ];
  EV.defaults = () => ({
    product: { pass: 80, human: true, criteria: [
      { id: 'c1', n: 'عنوان کامل', ck: 'min_len', f: 'title', v: 12, w: 10, block: true },
      { id: 'c2', n: 'حداقل دو تصویر', ck: 'min_count', f: 'media', v: 2, w: 20, block: true },
      { id: 'c3', n: 'توضیحات کامل', ck: 'min_len', f: 'long', v: 150, w: 15 },
      { id: 'c4', n: 'دسته‌ی کالا', ck: 'category', w: 10, block: true },
      { id: 'c5', n: 'خودروهای سازگار', ck: 'compat', w: 20, block: true },
      { id: 'c6', n: 'قیمت یا راهنمای قیمت', ck: 'price', w: 15 },
      { id: 'c7', n: 'واژه‌های ممنوع («شعبه»، نام رقبا)', ck: 'forbidden', v: 'شعبه', w: 10, block: true } ] },
    service: { pass: 80, human: true, criteria: [
      { id: 's1', n: 'عنوان', ck: 'min_len', f: 'title', v: 5, w: 10, block: true },
      { id: 's2', n: 'توضیح کوتاه', ck: 'min_len', f: 'short', v: 40, w: 10 },
      { id: 's3', n: 'شرح کامل', ck: 'min_len', f: 'long', v: 60, w: 10 },
      { id: 's4', n: 'زیردسته‌ی کسب‌وکاری', ck: 'category', w: 10, block: true },
      { id: 's5', n: 'دست‌کم سه قلم «شامل»', ck: 'min_count', f: 'inc', v: 3, w: 10 },
      { id: 's6', n: 'تصویر شاخص', ck: 'min_count', f: 'media', v: 1, w: 15, block: true },
      { id: 's7', n: 'مدل قیمت', ck: 'price', w: 15, block: true },
      { id: 's8', n: 'سازگاری با خودرو', ck: 'compat_min', v: 1, w: 10, block: true },
      { id: 's9', n: 'بایدها و نبایدهای مشتری', ck: 'min_count', f: 'udo', v: 1, w: 10 } ] },
    package: { pass: 85, human: true, criteria: [
      { id: 'p1', n: 'دست‌کم دو جزء', ck: 'min_count', f: 'components', v: 2, w: 20, block: true },
      { id: 'p2', n: 'قیمت پکیج', ck: 'price', w: 20, block: true },
      { id: 'p3', n: 'خودروی سازگار (از اجزا)', ck: 'compat_min', v: 1, w: 20, block: true },
      { id: 'p4', n: 'تصویر شاخص', ck: 'min_count', f: 'media', v: 1, w: 15 },
      { id: 'p5', n: 'توضیح پکیج', ck: 'min_len', f: 'long', v: 80, w: 15 },
      { id: 'p6', n: 'بایدها و نبایدها', ck: 'min_count', f: 'udo', v: 1, w: 10 } ] },
    vehicle: { pass: 70, human: false, criteria: [
      { id: 'v1', n: 'کلاس بدنه', ck: 'filled', f: 'dim:body', w: 15, block: true },
      { id: 'v2', n: 'تیپ کارواش', ck: 'filled', f: 'dim:carwash', w: 10 },
      { id: 'v3', n: 'تیپ کارشناسی', ck: 'filled', f: 'dim:inspection', w: 10 },
      { id: 'v4', n: 'نوع سوخت', ck: 'filled', f: 'attr:fuel', w: 15 },
      { id: 'v5', n: 'نوع گیربکس', ck: 'filled', f: 'attr:transmission', w: 15 },
      { id: 'v6', n: 'تعداد سیلندر', ck: 'filled', f: 'attr:cylinders', w: 10 },
      { id: 'v7', n: 'سال‌های تولید', ck: 'filled', f: 'attr:year_from', w: 15 },
      { id: 'v8', n: 'نام انگلیسی', ck: 'filled', f: 'en', w: 10 } ] },
  });
  EV.fieldVal = (e, f) => {
    if (f === 'media') return e.media || [];
    if (f === 'components') return e.components || [];
    if (f in (e.fields || {})) return e.fields[f];
    return e[f];
  };
  EV.check = (e, c, kind) => {
    if (kind === 'vehicle') {
      const u = e; let v = null;
      if (c.f.startsWith('dim:')) v = V.dimVal(u, c.f.slice(4)); else if (c.f.startsWith('attr:')) v = V.attr(u, c.f.slice(5)); else if (c.f === 'en') v = V.model.get(u.m).en;
      return { ok: !!v, msg: v ? 'کامل' : 'خالی' };
    }
    const val = EV.fieldVal(e, c.f);
    switch (c.ck) {
      case 'filled': return { ok: !!(val && String(val).trim()), msg: val ? 'پر' : 'خالی' };
      case 'min_len': { const n = String(val || '').trim().length; return { ok: n >= c.v, msg: `${P.fa(n)} از ${P.fa(c.v)} نویسه` }; }
      case 'min_count': { const n = (val || []).length; return { ok: n >= c.v, msg: `${P.fa(n)} از ${P.fa(c.v)}` }; }
      case 'category': return { ok: !!e.cat, msg: e.cat ? 'تعیین‌شده' : 'ندارد' };
      case 'compat': return { ok: !!e.compat && e.compat.mode !== 'none', msg: P.Compat.text(e.compat) };
      case 'compat_min': { const n = P.Compat.resolve(e.compat, e).length; return { ok: n >= (c.v || 1), msg: `${P.num(n)} خودرو` }; }
      case 'price': return { ok: P.Price.defined(e.price), msg: P.Price.text(e.price) };
      case 'forbidden': { const words = String(c.v || '').split(/[،,]/).map((x) => x.trim()).filter(Boolean); const txt = [e.title, e.fields.short, e.fields.long].join(' '); const bad = words.filter((w) => txt.includes(w)); return { ok: !bad.length, msg: bad.length ? 'دارد: ' + bad.join('، ') : 'ندارد' }; }
      case 'ai': return { ok: true, msg: 'در پروتوتایپ شبیه‌سازی می‌شود' };
    }
    return { ok: true, msg: '' };
  };
  EV.run = (e, kind) => {
    const fw = P.S.persist.frameworks[kind];
    if (!fw) return { score: 0, results: [], status: 'raw' };
    let got = 0, tot = 0, blocked = false;
    const results = fw.criteria.map((c) => { const r = EV.check(e, c, kind); tot += c.w; if (r.ok) got += c.w; else if (c.block) blocked = true; return { c, ...r }; });
    const score = tot ? Math.round((got / tot) * 100) : 0;
    const status = blocked ? 'fix' : score >= fw.pass ? (fw.human ? 'review' : 'approved') : 'review';
    return { score, results, blocked, status };
  };

  /* ================= موجودیت‌های کاتالوگ ================= */
  const E = (P.E = {});
  E.KINDS = {
    product: { n: 'محصول', pl: 'محصولات', icon: 'box', tag: 'prd' },
    service: { n: 'خدمت', pl: 'خدمات', icon: 'wrench', tag: 'p' },
    package: { n: 'پکیج', pl: 'پکیج‌ها', icon: 'gift', tag: 'pkg' },
  };
  E.list = (k) => P.S.persist.ent[k];
  E.get = (k, id) => P.S.persist.ent[k].find((e) => e.id === id || e.slug === id);
  E.save = (e, note = 'ویرایش') => {
    const prev = e._snap ? JSON.parse(e._snap) : null;
    const snap = { title: e.title, status: e.status, cat: e.cat, fields: e.fields, compat: e.compat, price: e.price, components: e.components, media: (e.media || []).length };
    const changes = [];
    if (prev) Object.keys(snap).forEach((k) => { if (JSON.stringify(prev[k]) !== JSON.stringify(snap[k])) changes.push(k); });
    if (prev && !changes.length) return false;
    e.rev = (e.rev || 0) + 1;
    e.revs = e.revs || [];
    e.revs.unshift({ rev: e.rev, at: P.now(), by: (P.me() || {}).n || 'سیستم', note, changes });
    e._snap = JSON.stringify(snap);
    e.updated = P.now();
    P.log(note, `${E.KINDS[e.kind].n}: ${e.title}`);
    P.save();
    return true;
  };
  P.log = (action, target) => {
    const a = P.S.persist.activity;
    a.unshift({ at: P.now(), by: (P.me() || {}).n || 'سیستم', action, target });
    if (a.length > 300) a.length = 300;
  };

  /* ---------- ساخت داده‌ی اولیه از منبع ---------- */
  const tax = SEED.taxonomy.nodes;
  const catBySlug = Object.fromEntries(tax.filter((n) => n.k === 'category').map((n) => [n.s, n.id]));
  const pcatBySlug = Object.fromEntries(tax.filter((n) => n.k === 'pcat').map((n) => [n.s, n.id]));
  const svcRule = (x) => {
    const t = x.t;
    const R = (conds) => ({ mode: 'rules', groups: [conds], exclude: [] });
    if (/گیربکس اتوماتیک/.test(t)) return R([{ t: 'attr', k: 'transmission', v: ['اتوماتیک', 'CVT', 'دوکلاچه'] }]);
    if (/گیربکس دستی/.test(t)) return R([{ t: 'attr', k: 'transmission', v: ['دستی'] }]);
    if (/چادر|وینچ|آفرود/.test(t)) return R([{ t: 'dim', k: 'body', v: ['pick-up', 'suv'] }]);
    if (/هیبرید|برقی و هیبرید/.test(t) && /باتری|عیب/.test(t)) return R([{ t: 'attr', k: 'fuel', v: ['هیبرید', 'هیبرید پلاگین', 'برقی'] }]);
    if (/CNG|گازسوز/.test(t)) return R([{ t: 'attr', k: 'fuel', v: ['دوگانه‌سوز'] }]);
    if (/دو دیفرانسیل/.test(t)) return R([{ t: 'attr', k: 'drive', v: ['چهارچرخ'] }]);
    if (/خودروهای خاص/.test(t)) return R([{ t: 'dim', k: 'economic', v: ['luxury'] }]);
    return { mode: 'all' };
  };
  const svcPrice = (x, pkgRates) => {
    if (x.cat_s === 'carwash' && pkgRates) {
      const table = {};
      pkgRates.rates.forEach((r) => {
        const d = V.dims[V.dimIndex.carwash].values.find((v) => normV(v.n) === normV(r.value));
        if (d) table[d.s] = { type: x.pm === 'regulated' ? 'approved' : 'guide', values: x.pm === 'regulated' ? { amount: r.rate, source: 'اتحادیه' } : { min: r.rate, max: Math.round(r.rate * 1.4) } };
      });
      return { axis: 'carwash-type', table, vendor: { editable: x.pm !== 'regulated', maxDiscount: 30, vip: true }, period: '۱۴۰۵ نیمه‌ی اول', conf: 'low' };
    }
    if (x.cat_s === 'pre-purchase-inspection') {
      const table = { '*': { type: 'guide', values: { min: x.min, max: x.min * 2 } } };
      return { axis: 'inspection-type', table, vendor: { editable: true, maxDiscount: 20, vip: true }, period: '۱۴۰۵ نیمه‌ی اول', conf: 'low' };
    }
    const base = x.pm === 'regulated' ? { type: 'approved', values: { amount: x.min } } : x.min ? { type: 'guide', values: { min: x.min, max: null, note: 'حداقل قیمت کاتالوگ' } } : null;
    return { base, vendor: { editable: x.pm !== 'regulated', maxDiscount: 30, vip: true }, period: '۱۴۰۵ نیمه‌ی اول', conf: 'low' };
  };
  const normV = (x) => String(x).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\s|\u200c/g, '');
  const icon3d = (seed, kind) => ({ id: P.uid('img'), mode: '3d', kind, seed, by: 'استودیوی آیکون', at: P.now(), status: 'approved' });

  E.build = () => {
    const pk = SEED.packages;
    const washRates = (pk.find((p) => p.s === 'wash-and-vacuum') || {}).rates;
    const services = SEED.services.map((x, i) => ({
      id: 'S' + x.id, kind: 'service', slug: x.s, title: x.t, status: x.status === 'active' ? (i % 7 === 0 ? 'review' : 'approved') : 'raw', cat: x.cat,
      fields: { short: x.short, long: x.long, vendor: x.vendor, inc: x.inc, exc: x.exc, add: x.add, cond: x.cond, udo: [], udont: [], vdo: [], vdont: [], location: x.loc, pay: x.pay || 'full_online', visit: x.visit },
      compat: svcRule(x), price: svcPrice(x, washRates), components: [], media: i % 3 === 0 ? [icon3d(x.s, 'service')] : [], src: 'services.json', legacy: { compatibility_mode: x.compat, vehicle_class_ids: x.vcls },
    }));
    const products = SEED.products.map((x, i) => ({
      id: 'R' + (i + 1), kind: 'product', slug: x.s, title: x.n, status: i % 5 === 0 ? 'fix' : i % 3 === 0 ? 'review' : 'raw', cat: pcatBySlug[x.pcat] || null,
      fields: { short: '', long: '', unit: x.unit, brand: '', specs: [] },
      compat: { mode: 'none' }, price: { base: x.pg ? { type: 'range', values: { min: x.pg.min, max: x.pg.max } } : null, vendor: { editable: true } },
      components: [], media: i % 4 === 0 ? [{ id: P.uid('img'), mode: 'real', seed: x.s, by: 'استخراج‌شده', at: P.now(), status: 'approved' }] : [], src: 'packages.json (کالاهای کاتالوگ)',
    }));
    const svcBySlug = Object.fromEntries(services.map((s) => [s.slug, s.id]));
    const prdBySlug = Object.fromEntries(products.map((s) => [s.slug, s.id]));
    const packages = pk.map((x, i) => {
      const comps = [];
      x.services.forEach((s) => { comps.push({ kind: 'service', ref: svcBySlug[s.s] || null, name: s.n, slug: s.s, req: s.req, qty: 1 }); });
      x.products.forEach((sl) => { comps.push({ kind: 'product', ref: prdBySlug[sl.cps[0]] || null, name: sl.cat_n, slug: sl.cps[0], req: !!sl.req, qty: 1, slot: sl.cat }); });
      let price;
      if (x.rates) {
        const table = {};
        x.rates.rates.forEach((r) => {
          const d = V.dims[V.dimIndex.carwash].values.find((v) => normV(v.n) === normV(r.value));
          if (d) table[d.s] = { type: 'approved', values: { amount: r.rate, source: 'اتحادیه' } };
        });
        price = Object.keys(table).length ? { axis: 'carwash-type', table, vendor: { editable: false, maxDiscount: 30, vip: true } } : { base: { type: 'approved', values: { amount: x.rates.rates[0].rate } }, vendor: { editable: false } };
      } else if (x.price_model === 'labor_products') price = { base: { type: 'labor_products', values: { labor_min: (x.labor || {}).min, labor_max: (x.labor || {}).max } }, vendor: { editable: true } };
      else if (x.price_model === 'sum') price = { base: { type: 'sum', values: { off: 0 } }, vendor: { editable: true } };
      else price = { base: x.pricing_type === 'visit' ? { type: 'visit', values: { amount: 0, note: 'قیمت ویزیت؛ هزینه‌ی کار در محل' } } : { type: 'guide', values: { min: (x.labor || {}).min, max: (x.labor || {}).max } }, vendor: { editable: true } };
      return {
        id: 'K' + (i + 1), kind: 'package', slug: x.s, title: x.n, status: x.status === 'active' ? 'published' : i % 4 === 0 ? 'review' : 'approved',
        cat: null, group: x.g,
        fields: { short: x.short, long: x.desc, pkind: x.kind, titleTpl: x.title_tpl || `${x.n} مناسب {خودروهای انتخاب‌شده}`, udo: x.udo, udont: x.udont, vdo: x.vdo, vdont: x.vdont, dur: x.dur, svars: x.svars.map((v) => v.slug), seo_title: x.seo.title, seo_desc: x.seo.meta_description },
        compat: { mode: 'derived' }, price, components: comps, media: i % 2 === 0 ? [icon3d(x.s, 'package')] : [], src: 'packages.json',
      };
    });
    [...services, ...products, ...packages].forEach((e) => { e.rev = 1; e.revs = [{ rev: 1, at: P.now(), by: 'ورود اولیه', note: 'ورود از ' + e.src, changes: [] }]; e._snap = ''; });
    [...services, ...products, ...packages].forEach((e) => { e._snap = JSON.stringify({ title: e.title, status: e.status, cat: e.cat, fields: e.fields, compat: e.compat, price: e.price, components: e.components, media: (e.media || []).length }); });
    return { service: services, product: products, package: packages };
  };

  /* ---------- دسته‌بندی‌ها (قابل ویرایش) ---------- */
  P.buildTaxonomy = () => tax.filter((n) => ['group', 'category', 'pgroup', 'pcat', 'seller'].includes(n.k)).map((n, i) => ({ id: n.id, k: n.k, n: n.n, s: n.s, p: n.p === 'PTREE' || n.p === 'ROOT' ? null : n.p, al: n.al || [], ord: i }));
  P.REL_TYPES = [
    ['use', 'کالای مصرفی'], ['inst', 'کالای نصبی'], ['xs', 'پیشنهاد جانبی'], ['equip', 'تجهیزات اجرا'], ['sells', 'سبد پیش‌فرض فروشنده'],
    ['adj', 'گروه همسایه'], ['pkg', 'جزء پکیج'], ['related', 'خدمات مرتبط'],
  ];
  P.buildRelations = () => SEED.taxonomy.edges.filter((e) => ['use', 'inst', 'xs', 'equip', 'sells', 'adj'].includes(e[2])).map((e, i) => ({ id: 'L' + i, a: e[0], b: e[1], t: e[2] }));

  /* ---------- جریان‌های کار پیش‌فرض ---------- */
  P.NODE_TYPES = {
    trigger: { n: 'شروع', c: '#0f766e', items: [['on_import', 'ورود داده‌ی خام'], ['on_change', 'ویرایش رکورد'], ['on_status', 'تغییر وضعیت'], ['schedule', 'زمان‌بندی'], ['webhook_in', 'دریافت Webhook'], ['manual', 'اجرای دستی']] },
    action: { n: 'کار', c: '#4f39f6', items: [['scrape', 'استخراج از منبع'], ['ai_fill', 'تکمیل فیلد با AI'], ['media_gen', 'تولید تصویر (استودیوی تصویر)'], ['rembg', 'حذف پس‌زمینه و ترازبندی'], ['compat_suggest', 'پیشنهاد سازگاری'], ['price_calc', 'محاسبه‌ی قیمت'], ['set_field', 'تنظیم فیلد'], ['set_status', 'تغییر وضعیت'], ['add_catalog', 'افزودن به کاتالوگ'], ['export', 'ساخت خروجی'], ['webhook', 'فراخوانی Webhook'], ['notify', 'اعلان به کاربر']] },
    logic: { n: 'منطق', c: '#b45309', items: [['condition', 'شرط'], ['evaluate', 'ارزیابی با چارچوب'], ['foreach', 'برای هر مورد'], ['wait', 'انتظار']] },
    human: { n: 'انسان', c: '#be185d', items: [['review', 'بازبینی انسانی'], ['approve', 'تأیید نهایی']] },
  };
  P.nodeTypeOf = (op) => Object.entries(P.NODE_TYPES).find(([, t]) => t.items.some((i) => i[0] === op)) || ['action', P.NODE_TYPES.action];
  P.nodeName = (op) => { const [, t] = P.nodeTypeOf(op); return (t.items.find((i) => i[0] === op) || [op, op])[1]; };
  P.defaultWorkflows = () => [
    { id: 'wf1', n: 'پردازش محصول خام تا کاتالوگ', kind: 'product', active: true, nodes: [
      { id: 'n1', op: 'on_import', x: 40, y: 40, cfg: { source: 'هر منبع' } },
      { id: 'n2', op: 'scrape', x: 40, y: 150, cfg: { strategy: 'خودکار' } },
      { id: 'n3', op: 'condition', x: 40, y: 270, cfg: { expr: 'images >= 2', label: 'دست‌کم دو تصویر؟' } },
      { id: 'n4', op: 'set_status', x: 330, y: 270, cfg: { status: 'fix', note: 'کمبود تصویر' } },
      { id: 'n5', op: 'media_gen', x: 330, y: 380, cfg: { mode: 'real', count: 2 } },
      { id: 'n6', op: 'ai_fill', x: 40, y: 400, cfg: { field: 'long', prompt: 'توضیحات را با معیار مگا کارز بازنویسی کن' } },
      { id: 'n7', op: 'evaluate', x: 40, y: 510, cfg: { framework: 'product' } },
      { id: 'n8', op: 'condition', x: 40, y: 620, cfg: { expr: 'score >= 80', label: 'امتیاز ۸۰ یا بیشتر؟' } },
      { id: 'n9', op: 'set_status', x: 40, y: 730, cfg: { status: 'approved' } },
      { id: 'n10', op: 'review', x: 330, y: 620, cfg: { role: 'reviewer' } },
      { id: 'n11', op: 'add_catalog', x: 40, y: 840, cfg: { catalog: 'کاتالوگ محصولات' } } ],
      links: [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n6', 'yes'], ['n3', 'n4', 'no'], ['n4', 'n5'], ['n5', 'n6'], ['n6', 'n7'], ['n7', 'n8'], ['n8', 'n9', 'yes'], ['n8', 'n10', 'no'], ['n10', 'n9'], ['n9', 'n11']] },
    { id: 'wf2', n: 'تأیید خودکار خدمت', kind: 'service', active: true, nodes: [
      { id: 'n1', op: 'on_change', x: 40, y: 40, cfg: {} },
      { id: 'n2', op: 'condition', x: 40, y: 150, cfg: { expr: 'images >= 1', label: 'تصویر شاخص دارد؟' } },
      { id: 'n3', op: 'media_gen', x: 330, y: 150, cfg: { mode: '3d', count: 1 } },
      { id: 'n4', op: 'evaluate', x: 40, y: 270, cfg: { framework: 'service' } },
      { id: 'n5', op: 'condition', x: 40, y: 380, cfg: { expr: 'blocked == false', label: 'بدون خطای اجباری؟' } },
      { id: 'n6', op: 'review', x: 40, y: 490, cfg: { role: 'reviewer' } },
      { id: 'n7', op: 'set_status', x: 330, y: 380, cfg: { status: 'fix' } } ],
      links: [['n1', 'n2'], ['n2', 'n4', 'yes'], ['n2', 'n3', 'no'], ['n3', 'n4'], ['n4', 'n5'], ['n5', 'n6', 'yes'], ['n5', 'n7', 'no']] },
    { id: 'wf3', n: 'بازمحاسبه‌ی قیمت پکیج‌ها پس از تغییر قیمت کالا', kind: 'package', active: false, nodes: [
      { id: 'n1', op: 'on_change', x: 40, y: 40, cfg: { on: 'قیمت محصول' } },
      { id: 'n2', op: 'foreach', x: 40, y: 150, cfg: { over: 'پکیج‌های شامل این کالا' } },
      { id: 'n3', op: 'price_calc', x: 40, y: 260, cfg: {} },
      { id: 'n4', op: 'webhook', x: 40, y: 370, cfg: { url: 'https://example.local/hook' } } ],
      links: [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4']] },
  ];

  /* ---------- اسکیماها ---------- */
  P.STAGES = [['raw', 'خام'], ['processed', 'پردازش‌شده'], ['review', 'در حال بررسی'], ['approved', 'تأییدشده'], ['catalog', 'کاتالوگ نهایی']];
  P.FIELD_TYPES = ['text', 'longtext', 'bullets', 'number', 'money', 'bool', 'enum', 'image', 'images', 'specs', 'ref', 'vehicles', 'price', 'json'];
  P.SOURCES = [
    ['vehicles', 'بانک خودروها', '#0f766e'], ['taxonomy', 'گروه‌ها و دسته‌ها', '#0369a1'], ['media', 'استودیوی تصویر', '#be185d'],
    ['ai', 'هوش مصنوعی', '#7c3aed'], ['pricing', 'قیمت‌گذاری', '#b45309'], ['raw', 'داده‌ی خام', '#52525b'], ['catalog', 'کاتالوگ دیگر', '#c2410c'],
  ];
  P.defaultSchemas = () => [
    { id: 'sch-svc-cat', n: 'خدمت — کاتالوگ نهایی', kind: 'service', stage: 'catalog', nodes: [
      { id: 'src-ai', src: 'ai', x: 600, y: 30, cfg: { n: 'تولید متن' } },
      { id: 'src-tax', src: 'taxonomy', x: 600, y: 200, cfg: { n: 'زیردسته' } },
      { id: 'src-media', src: 'media', x: 600, y: 330, cfg: { n: 'آیکون سه‌بعدی', mode: '3d', count: 1 } },
      { id: 'src-veh', src: 'vehicles', x: 600, y: 470, cfg: { n: 'سازگاری' } },
      { id: 'src-price', src: 'pricing', x: 600, y: 590, cfg: { n: 'مدل قیمت' } },
      { id: 'b1', block: 'هویت خدمت', x: 320, y: 20, fields: [
        { k: 'title', n: 'عنوان', t: 'text', req: true }, { k: 'slug', n: 'اسلاگ', t: 'text', req: true },
        { k: 'short', n: 'توضیح کوتاه', t: 'longtext', req: true }, { k: 'long', n: 'شرح کامل', t: 'longtext' }] },
      { id: 'b2', block: 'دسته‌بندی', x: 320, y: 210, fields: [{ k: 'group', n: 'گروه کسب‌وکاری', t: 'ref', req: true }, { k: 'category', n: 'زیردسته', t: 'ref', req: true }] },
      { id: 'b3', block: 'تصاویر', x: 320, y: 330, fields: [{ k: 'feature', n: 'تصویر شاخص', t: 'image', req: true }, { k: 'gallery', n: 'گالری', t: 'images' }] },
      { id: 'b4', block: 'سازگاری و قیمت', x: 320, y: 460, fields: [{ k: 'compatible_vehicles', n: 'خودروهای سازگار', t: 'vehicles', req: true }, { k: 'price', n: 'قیمت', t: 'price', req: true }] },
      { id: 'b5', block: 'محتوای تکمیلی', x: 40, y: 20, fields: [{ k: 'includes', n: 'شامل', t: 'bullets' }, { k: 'excludes', n: 'شامل نمی‌شود', t: 'bullets' }, { k: 'user_dos', n: 'بایدهای مشتری', t: 'bullets' }, { k: 'user_donts', n: 'نبایدهای مشتری', t: 'bullets' }, { k: 'vendor_dos', n: 'بایدهای کسب‌وکار', t: 'bullets' }, { k: 'specs', n: 'جدول مشخصات', t: 'specs' }] },
      { id: 'out', block: 'خروجی پنل ادمین (JSON)', out: true, x: 40, y: 330, fields: [{ k: 'slug', n: 'slug', t: 'text' }, { k: 'title', n: 'title', t: 'text' }, { k: 'category_slug', n: 'category_slug', t: 'text' }, { k: 'image_keys', n: 'image_keys', t: 'images' }, { k: 'pricing_mode', n: 'pricing_mode', t: 'enum' }, { k: 'min_price', n: 'min_price', t: 'money' }, { k: 'compatibility', n: 'compatibility', t: 'json' }] } ],
      links: [['src-ai', 'b1', 'short'], ['src-ai', 'b5', 'includes'], ['src-tax', 'b2', 'category'], ['src-media', 'b3', 'feature'], ['src-veh', 'b4', 'compatible_vehicles'], ['src-price', 'b4', 'price'], ['b1', 'out', 'title'], ['b2', 'out', 'category_slug'], ['b3', 'out', 'image_keys'], ['b4', 'out', 'compatibility']] },
    { id: 'sch-svc-raw', n: 'خدمت — داده‌ی خام', kind: 'service', stage: 'raw', nodes: [
      { id: 'src-raw', src: 'raw', x: 600, y: 40, cfg: { n: 'اسکرپر یا فایل' } },
      { id: 'b1', block: 'داده‌ی خام', x: 320, y: 30, fields: [{ k: 'title', n: 'عنوان منبع', t: 'text', req: true }, { k: 'desc', n: 'متن منبع', t: 'longtext' }, { k: 'price_raw', n: 'قیمت منبع', t: 'text' }, { k: 'images', n: 'تصاویر منبع', t: 'images' }, { k: 'url', n: 'نشانی منبع', t: 'text' }] } ],
      links: [['src-raw', 'b1', 'title']] },
    { id: 'sch-prd-cat', n: 'محصول — کاتالوگ نهایی', kind: 'product', stage: 'catalog', nodes: [
      { id: 'src-veh', src: 'vehicles', x: 600, y: 40, cfg: { n: 'سازگاری از استخراج + پیشنهاد' } },
      { id: 'src-media', src: 'media', x: 600, y: 200, cfg: { n: 'تصویر واقعی', mode: 'real', count: 2 } },
      { id: 'b1', block: 'محصول', x: 320, y: 30, fields: [{ k: 'title', n: 'عنوان', t: 'text', req: true }, { k: 'brand', n: 'برند', t: 'ref', req: true }, { k: 'category', n: 'دسته‌ی کالا', t: 'ref', req: true }, { k: 'feature', n: 'تصویر شاخص', t: 'image', req: true }, { k: 'gallery', n: 'گالری', t: 'images' }, { k: 'specs', n: 'مشخصات فنی', t: 'specs' }, { k: 'compatible_vehicles', n: 'خودروهای سازگار', t: 'vehicles', req: true }] } ],
      links: [['src-veh', 'b1', 'compatible_vehicles'], ['src-media', 'b1', 'feature']] },
    { id: 'sch-pkg-cat', n: 'پکیج — کاتالوگ نهایی', kind: 'package', stage: 'catalog', nodes: [
      { id: 'src-cat', src: 'catalog', x: 600, y: 40, cfg: { n: 'خدمات و محصولات' } },
      { id: 'src-price', src: 'pricing', x: 600, y: 200, cfg: { n: 'مدل قیمت پکیج' } },
      { id: 'b1', block: 'پکیج', x: 320, y: 30, fields: [{ k: 'title', n: 'عنوان', t: 'text', req: true }, { k: 'services', n: 'خدمات', t: 'ref', req: true }, { k: 'product_items', n: 'اقلام کالا', t: 'ref' }, { k: 'compatible_vehicles', n: 'خودروهای سازگار (محاسبه‌شده)', t: 'vehicles', req: true }, { k: 'price', n: 'قیمت', t: 'price', req: true }, { k: 'offer_title', n: 'الگوی عنوان عرضه', t: 'text' }] } ],
      links: [['src-cat', 'b1', 'services'], ['src-price', 'b1', 'price']] },
  ];

  /* ---------- قالب‌های خروجی ---------- */
  P.defaultOutputs = () => [
    { id: 'o1', n: 'درون‌ریزی خدمات پنل ادمین', kind: 'service', format: 'json', schema: 'sch-svc-cat', path: 'services/services-import.json', statuses: ['approved', 'ready', 'published'] },
    { id: 'o2', n: 'کاتالوگ پکیج‌ها', kind: 'package', format: 'json', schema: 'sch-pkg-cat', path: 'packages/packages.json', statuses: ['approved', 'ready', 'published'] },
    { id: 'o3', n: 'محصولات مگا کارز (Excel)', kind: 'product', format: 'xlsx', schema: 'sch-prd-cat', path: 'products/products.xlsx', statuses: ['approved', 'ready'] },
    { id: 'o4', n: 'بانک خودرو برای پنل', kind: 'vehicle', format: 'json', schema: null, path: 'vehicles/vehicles.json', statuses: [] },
    { id: 'o5', n: 'ماتریس سازگاری خودرو و خدمت', kind: 'compat', format: 'csv', schema: null, path: 'compat/vehicle-service.csv', statuses: ['approved', 'published'] },
  ];

  /* ---------- وضعیت کل ---------- */
  P.S = { ui: {} };
  P.initState = () => {
    const saved = P.load();
    if (saved && saved.v === 3) { P.S.persist = saved; return; }
    P.S.persist = {
      v: 3, session: null, vattrs: {}, vattrsRev: 0, vreview: {},
      ent: E.build(), taxonomy: P.buildTaxonomy(), relations: P.buildRelations(), priceVars: PR.defaultVars(),
      frameworks: EV.defaults(), roles: P.defaultRoles(), users: P.defaultUsers(), workflows: P.defaultWorkflows(),
      schemas: P.defaultSchemas(), outputs: P.defaultOutputs(), releases: [], jobs: [], activity: [],
      vsets: [
        { id: 'vs1', n: 'وانت و شاسی‌بلند', d: 'برای خدمات آفرود و بار', spec: { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['pick-up', 'suv'] }]], exclude: [] } },
        { id: 'vs2', n: 'محصولات ایران‌خودرو و سایپا', d: 'گروه خودروهای داخلی', spec: { mode: 'rules', groups: [[{ t: 'dim', k: 'group', v: (V.dims[V.dimIndex.group].values.filter((x) => /ایران|سایپا/.test(x.n)).map((x) => x.s)) }]], exclude: [] } },
        { id: 'vs3', n: 'گیربکس اتوماتیک', d: 'به ویژگی گیربکس بانک خودرو وابسته است', spec: { mode: 'rules', groups: [[{ t: 'attr', k: 'transmission', v: ['اتوماتیک', 'CVT', 'دوکلاچه'] }]], exclude: [] } },
      ],
    };
    P.log('راه‌اندازی پروتوتایپ', 'ورود داده‌ی نمونه از docs/v3/sources');
  };
})();
