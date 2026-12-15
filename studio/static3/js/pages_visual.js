/* ویرایشگر بصری اطلاعات و رابطه‌ها (۳.۳)
   همه‌ی اجزای اصلی استودیو روی یک بوم: خدمات، محصولات، پکیج‌ها، گروه‌های خودرو، برند و مدل و تیپ خودرو، و دسته‌بندی‌ها.
   - گره را با جست‌وجو یا «همسایه‌ها» روی بوم بیاورید؛ روی گره بزنید تا در پنل کناری ویرایش شود.
   - از درگاه پایین یک گره به درگاه بالای گره‌ی دیگر بکشید تا رابطه ساخته شود؛ معنای رابطه از نوع دو گره می‌آید
     (پکیج ← خدمت = جزء پکیج، رکورد ← گروه خودرو = سازگاری، گروه ← گروه = گروهِ گروه‌ها، رکورد ← دسته = عضویت، …).
     برای جفت‌هایی که معنای ثابت ندارند، یکی از «نوع‌های رابطه» پرسیده می‌شود.
   - رابطه را انتخاب کنید و Delete بزنید تا حذف شود؛ گره با Delete فقط از بوم برداشته می‌شود و داده حذف نمی‌شود.
   همه‌ی تغییرها از همان مسیر ذخیره‌ی صفحه‌های اصلی می‌گذرند (ریویژن، همگام‌سازی، پل داده به سرور). */
'use strict';

const VIS = {
  types: {
    svc: ['خدمت', 'wrench', '#4F39F6', 'services'], pkg: ['پکیج', 'gift', '#EE2CD1', 'packages'], prd: ['محصول', 'box', '#FF7940', 'products'],
    vset: ['گروه خودرو', 'layers', '#16A34A', 'vsets'], brand: ['برند خودرو', 'car', '#2563EB', 'vehicles'], model: ['مدل خودرو', 'car', '#3556DB', 'vehicles'],
    unit: ['تیپ خودرو', 'car', '#6D28D9', 'vehicles'], tax: ['دسته‌بندی', 'tree', '#C98A00', 'taxonomy'],
  },
  edgeT: {
    comp: ['جزء پکیج', '#4F39F6'], slot: ['کالای پکیج', '#FF7940'], compat: ['سازگاری', '#16D4B1'], nest: ['گروهِ گروه', '#16A34A'],
    member: ['عضویت در دسته', '#C98A00'], parent: ['زیرشاخه', '#A16207'], rule: ['قاعده‌ی گروه', '#13DB7A'], vmodel: ['مدل برند', '#2563EB'], rel: ['رابطه', '#71717A'],
  },
  typeOf(id) {
    if (!id) return null;
    if (/^svc-/.test(id)) return DB.services.get(id) ? 'svc' : null;
    if (/^pkg-/.test(id)) return DB.packages.get(id) ? 'pkg' : null;
    if (/^prd-/.test(id)) return DB.products.get(id) ? 'prd' : null;
    if (DB.vsets.get(id)) return 'vset';
    if (DB.tax.get(id)) return 'tax';
    if (DB.brands.get(id)) return 'brand';
    if (DB.models.get(id)) return 'model';
    if (DB.units.get(id)) return 'unit';
    return null;
  },
  get(id) { const t = this.typeOf(id); return t === 'svc' ? DB.services.get(id) : t === 'pkg' ? DB.packages.get(id) : t === 'prd' ? DB.products.get(id) : t === 'vset' ? DB.vsets.get(id) : t === 'tax' ? DB.tax.get(id) : t === 'brand' ? DB.brands.get(id) : t === 'model' ? DB.models.get(id) : t === 'unit' ? DB.units.get(id) : null; },
  title(id) {
    const t = this.typeOf(id), x = this.get(id); if (!x) return id;
    if (t === 'unit') return Veh.name(x);
    if (t === 'model') return (Veh.bmap.get(x.b)?.n || '') + ' ' + x.n;
    return x.title || x.n || id;
  },
  href(id) {
    const t = this.typeOf(id);
    return { svc: '#/r/' + id, pkg: '#/r/' + id, prd: '#/r/' + id, vset: '#/vsets', tax: '#/taxonomy', brand: '#/vehicles', model: '#/vehicles', unit: '#/vehicles/u/' + id }[t] || '#/';
  },
  // همه‌ی رابطه‌های داده (برای همسایه‌یابی و نمایش)
  edges() {
    const out = [];
    const add = (from, to, t) => { if (from && to && from !== to) out.push({ from, to, t }); };
    const compatEdges = (id, rule) => {
      if (!rule) return;
      Compat.setRefs(rule).forEach((s) => add(id, s, 'compat'));
      [...(rule.groups || []).flat(), ...(rule.exclude || [])].forEach((c) => { if (c.t === 'veh') (c.v || []).forEach((x) => add(id, x.l === 'b' ? x.id : x.id, 'compat')); });
    };
    for (const r of DB.services.all()) { if (r.cat) add(r.id, r.cat, 'member'); compatEdges(r.id, r.compat); }
    for (const r of DB.products.all()) { if (r.cat) add(r.id, r.cat, 'member'); compatEdges(r.id, r.compat); }
    for (const r of DB.packages.all()) {
      if (r.grp && DB.tax.get(r.grp)) add(r.id, r.grp, 'member');
      (r.comps || []).forEach((c) => add(r.id, c.ref, 'comp'));
      (r.slots || []).forEach((sl) => (sl.items || []).forEach((p) => add(r.id, p, 'slot')));
      compatEdges(r.id, r.compat?.limit || (r.compat?.mode !== 'derived' ? r.compat : null));
    }
    for (const s of DB.vsets.all()) {
      Compat.setRefs(s.rule).forEach((c) => add(s.id, c, 'nest'));
      [...(s.rule?.groups || []).flat()].forEach((c) => { if (c.t === 'veh') (c.v || []).forEach((x) => add(s.id, x.id, 'rule')); });
    }
    for (const n of DB.tax.all()) if (n.p && DB.tax.get(n.p)) add(n.p, n.id, 'parent');
    for (const e of DB.rels.all()) add(e.a, e.b, 'rel:' + e.t);
    return out.filter((e) => this.typeOf(e.from) && this.typeOf(e.to));
  },
  key: (e) => `${e.from}>${e.to}>${e.t}`,
};

route(/^#\/visual(?:\?(.*))?$/, (c, q) => P.visual(c, new URLSearchParams(q || '')), 'visual');
P.visual = (c, qs) => {
  const canEdit = (id) => { const sec = VIS.types[VIS.typeOf(id)]?.[3]; return !!sec && Auth.can(sec, 'edit'); };
  const saved = Store.load('cview:visual', null) || { nodes: [], view: null };
  let nodes = (saved.nodes || []).filter((n) => VIS.typeOf(n.id)), sel = null, q = '', ft = '', all = VIS.edges(), cv = null, edges = [];
  const focus = qs.get('focus');
  const place = (id, near) => {
    if (nodes.some((n) => n.id === id) || !VIS.typeOf(id)) return;
    const row = { tax: 0, pkg: 1, svc: 2, prd: 2, vset: 3, brand: 4, model: 4, unit: 4 }[VIS.typeOf(id)] ?? 2;
    const inRow = nodes.filter((n) => n.row === row).length;
    const x = near ? near.x + ((inRow % 5) - 2) * 240 : 40 + inRow * 250, y = 30 + row * 170 + (near ? 0 : 0);
    nodes.push({ id, row, x: Math.round(x / 10) * 10, y });
  };
  const neighbors = (id) => { const nd = nodes.find((n) => n.id === id); all.filter((e) => e.from === id || e.to === id).slice(0, 40).forEach((e) => place(e.from === id ? e.to : e.from, nd)); };
  if (focus === 'vsets') { DB.vsets.all().forEach((s) => place(s.id)); }
  else if (focus) { place(focus); neighbors(focus); sel = focus; }
  if (!nodes.length) { const s = DB.services.all()[0], p = DB.packages.all().find((x) => (x.comps || []).length); if (p) { place(p.id); neighbors(p.id); } else if (s) { place(s.id); neighbors(s.id); } }
  const ids = () => new Set(nodes.map((n) => n.id));
  const buildEdges = () => { const S = ids(); edges = all.filter((e) => S.has(e.from) && S.has(e.to)).map((e) => ({ ...e, label: VIS.edgeT[e.t.split(':')[0]]?.[0] || '', fp: 'out', tp: 'in' })); };
  const persist = () => Store.save('cview:visual', { nodes: nodes.map(({ id, x, y, row }) => ({ id, x, y, row })) });
  const renderNode = (n) => {
    const t = VIS.typeOf(n.id), T = VIS.types[t] || ['?', 'info', '#999'], x = VIS.get(n.id) || {};
    const meta = t === 'svc' || t === 'pkg' || t === 'prd' ? `${stageBadge(x.stage)} <span class="tiny">${fa(Compat.count(x))} خودرو</span>` : t === 'vset' ? `${fa(Compat.setUnits(n.id).size)} خودرو` : t === 'tax' ? esc(x.k || '') : '';
    return `<span class="port in" data-in data-port="in"></span><div class="nh"><span class="ic" style="background:${T[2]}22;color:${T[2]}">${icon(T[1], 14)}</span><span class="grow ellipsis" style="max-width:170px">${esc(VIS.title(n.id))}</span></div><div class="nb">${T[0]}${meta ? ' • ' + meta : ''}</div><span class="port out" data-out data-port="out"></span>`;
  };
  const draw = () => {
    all = VIS.edges(); buildEdges();
    const types = Object.entries(VIS.types);
    c.innerHTML = pageHead({ crumb: ['ساختار', 'ویرایشگر بصری'], title: 'ویرایشگر بصری اطلاعات و رابطه‌ها', sub: 'خدمات، محصولات، پکیج‌ها، گروه‌های خودرو، خودروها و دسته‌بندی‌ها روی یک بوم. گره‌ها را بیاورید، برای ویرایش رویشان بزنید، با کشیدن از درگاه پایین به درگاه بالای گره‌ی دیگر رابطه بسازید و رابطه‌ی انتخاب‌شده را با Delete حذف کنید. همه‌ی تغییرها ریویژن دارند و برای همه‌ی کاربران همگام می‌شوند.', acts: `<button class="btn" data-act="nb" ${sel ? '' : 'disabled'}>${icon('graph', 16)} همسایه‌های گره‌ی انتخابی</button><button class="btn" data-act="layout">${icon('grid', 16)} چیدمان خودکار</button><button class="btn ghost" data-act="clear">${icon('x', 16)} پاک کردن بوم</button>` })
      + `<div class="grid" style="grid-template-columns:270px 1fr 330px;gap:14px;align-items:start">
        <div class="card"><div class="card-h"><h3>افزودن به بوم</h3></div><div class="card-b"><input class="inp sm" placeholder="جست‌وجوی خدمت، محصول، پکیج، گروه، خودرو، دسته…" data-in="vq" value="${esc(q)}"><div class="row wrap gap4 mt8">${[['', 'همه'], ...types.map(([k, v]) => [k, v[0]])].map(([k, n]) => `<button class="chip ${ft === k ? 'brand' : ''}" style="border:0;cursor:pointer" data-act="ft" data-v="${k}">${n}</button>`).join('')}</div><div id="vres" class="mt8"></div></div>
          <div class="card-b" style="border-top:1px solid var(--line)"><div class="small muted mb8">راهنمای رابطه‌ها</div>${Object.entries(VIS.edgeT).map(([, [n, col]]) => `<div class="row small" style="padding:2px 0"><span style="width:18px;height:3px;background:${col};border-radius:2px"></span>${n}</div>`).join('')}</div></div>
        <div class="card" style="overflow:hidden"><div id="vcv" class="canvas-wrap" style="height:680px"></div></div>
        <div class="card" id="vside"></div></div>`;
    cv = new Canvas($('#vcv', c), {
      nodes, edges, renderNode, nodeW: 230, view: saved.view || undefined,
      edgeClass: (e) => 've-' + (e.t || 'rel').split(':')[0],
      onSelect: (n, e) => { sel = n?.id || null; drawSide(e || null); $('[data-act=nb]', c).disabled = !sel; },
      onChange: () => onChange(),
    });
    drawRes(); drawSide(null);
  };
  const drawRes = () => {
    const box = $('#vres', c); if (!box) return;
    const Q = normFa(q);
    const pool = [
      ...(!ft || ft === 'svc' ? DB.services.all() : []), ...(!ft || ft === 'pkg' ? DB.packages.all() : []), ...(!ft || ft === 'prd' ? DB.products.all() : []),
      ...(!ft || ft === 'vset' ? DB.vsets.all() : []), ...(!ft || ft === 'tax' ? DB.tax.all() : []), ...(!ft || ft === 'brand' ? DB.brands.all() : []),
      ...(ft === 'model' ? DB.models.all() : []), ...(ft === 'unit' ? Veh.units() : []),
    ];
    const hits = pool.filter((x) => !Q || normFa(VIS.title(x.id) + ' ' + (x.s || x.slug || '') + ' ' + (x.en || '')).includes(Q)).slice(0, 30);
    box.innerHTML = hits.map((x) => { const t = VIS.typeOf(x.id), T = VIS.types[t]; const on = nodes.some((n) => n.id === x.id); return `<div class="vitem ${on ? 'on' : ''}" data-act="addn" data-id="${esc(x.id)}"><span class="dot" style="background:${T[2]}"></span><div class="grow"><b class="small">${esc(VIS.title(x.id))}</b><div class="meta">${T[0]}</div></div>${on ? icon('check', 14) : icon('plus', 14)}</div>`; }).join('') || '<div class="small muted">موردی پیدا نشد</div>';
  };
  const drawSide = (edge) => {
    const S = $('#vside', c); if (!S) return;
    if (edge) {
      const [k, rt] = (edge.t || 'rel').split(':');
      S.innerHTML = `<div class="card-h"><h3>رابطه</h3></div><div class="card-b"><div class="kv small"><div>نوع</div><div>${esc(VIS.edgeT[k]?.[0] || k)}${rt ? ' — ' + esc(DB.reltypes.get(rt)?.n || rt) : ''}</div><div>از</div><div>${esc(VIS.title(edge.from))}</div><div>به</div><div>${esc(VIS.title(edge.to))}</div></div><div class="note mt12">برای حذف این رابطه دکمه‌ی Delete را بزنید یا:</div><button class="btn sm danger mt8" data-act="edel" ${canEdit(edge.from) ? '' : 'disabled'}>${icon('trash', 14)} حذف رابطه</button></div>`;
      S.dataset.edge = VIS.key(edge); return;
    }
    delete S.dataset.edge;
    if (!sel) { S.innerHTML = `<div class="card-b"><div class="small muted" style="line-height:2">روی یک گره بزنید تا مشخصاتش این‌جا ویرایش شود.<br>${fa(nodes.length)} گره و ${fa(edges.length)} رابطه روی بوم.</div></div>`; return; }
    const t = VIS.typeOf(sel), x = VIS.get(sel), T = VIS.types[t], ed = canEdit(sel);
    const rel = all.filter((e) => e.from === sel || e.to === sel);
    let fields = '';
    if (['svc', 'pkg', 'prd'].includes(t)) fields = `<div class="field"><label>عنوان</label><input class="inp" id="vt" value="${esc(x.title)}" ${ed ? '' : 'disabled'}></div><div class="field"><label>توضیح کوتاه</label><textarea class="inp" id="vs" rows="3" ${ed ? '' : 'disabled'}>${esc(x.short || '')}</textarea></div><div class="kv small"><div>مرحله</div><div>${stageBadge(x.stage)}</div><div>سازگاری</div><div>${esc(Compat.describe(x.compat))}</div><div>خودرو</div><div>${fa(Compat.count(x))}</div></div>${ed ? `<div class="row wrap gap4 mt12"><button class="btn sm primary" data-act="save">ذخیره</button><button class="btn sm" data-act="compat">${icon('car', 14)} سازگاری</button></div>` : ''}`;
    else if (t === 'vset') fields = `<div class="field"><label>نام گروه</label><input class="inp" id="vt" value="${esc(x.n)}" ${ed ? '' : 'disabled'}></div><div class="sentence small">${esc(Compat.describe(x.rule))}</div><div class="kv small mt8"><div>خودرو</div><div>${fa(Compat.setUnits(sel).size)}</div></div>${ed ? `<div class="row wrap gap4 mt12"><button class="btn sm primary" data-act="save">ذخیره</button><button class="btn sm" data-act="vrule">${icon('sliders', 14)} قاعده</button></div>` : ''}`;
    else if (t === 'tax') fields = `<div class="field"><label>نام</label><input class="inp" id="vt" value="${esc(x.n)}" ${ed ? '' : 'disabled'}></div><div class="kv small"><div>اسلاگ</div><div class="ltr">${esc(x.s || '')}</div><div>شناسه</div><div class="ltr">${esc(x.id)}</div></div>${ed ? '<div class="row mt12"><button class="btn sm primary" data-act="save">ذخیره</button></div>' : ''}`;
    else fields = `<div class="kv small"><div>نام</div><div>${esc(VIS.title(sel))}</div>${t === 'unit' ? `<div>طبقه‌ها</div><div>${DB.dims.all().map((d) => esc(Veh.dimVal(x, d.id)?.n || '—')).join('، ')}</div>` : ''}</div>`;
    S.innerHTML = `<div class="card-h"><span class="ic" style="color:${T[2]}">${icon(T[1], 16)}</span><h3 class="ellipsis">${esc(VIS.title(sel))}</h3><span class="sub">${T[0]}</span></div><div class="card-b">${fields}<div class="row wrap gap4 mt12"><a class="btn sm" href="${VIS.href(sel)}">${icon('eye', 14)} صفحه‌ی کامل</a><button class="btn sm" data-act="nb">${icon('graph', 14)} همسایه‌ها</button><button class="btn sm ghost" data-act="hide">${icon('x', 14)} برداشتن از بوم</button></div>
      <div class="section-title">رابطه‌ها (${fa(rel.length)})</div>${rel.slice(0, 30).map((e) => { const o = e.from === sel ? e.to : e.from; return `<div class="row small" style="padding:3px 0"><span style="width:14px;height:3px;background:${VIS.edgeT[e.t.split(':')[0]]?.[1] || '#999'}"></span><span class="muted">${esc(VIS.edgeT[e.t.split(':')[0]]?.[0] || '')}</span><a style="cursor:pointer" data-act="addn" data-id="${esc(o)}">${esc(VIS.title(o))}</a></div>`; }).join('') || '<div class="small muted">رابطه‌ای نیست</div>'}</div>`;
  };
  // تفسیر رابطه‌ی تازه یا حذف‌شده بر اساس نوع دو گره
  const kindFor = (a, b) => {
    const A = VIS.typeOf(a), B = VIS.typeOf(b);
    if (['svc', 'prd', 'pkg'].includes(A) && B === 'vset') return 'compat';
    if (['svc', 'prd', 'pkg'].includes(A) && ['brand', 'model', 'unit'].includes(B)) return 'compat';
    if (A === 'vset' && B === 'vset') return 'nest';
    if (A === 'vset' && ['brand', 'model', 'unit'].includes(B)) return 'rule';
    if (A === 'pkg' && B === 'svc') return 'comp';
    if (A === 'pkg' && B === 'prd') return 'slot';
    if (['svc', 'prd', 'pkg'].includes(A) && B === 'tax') return 'member';
    if (A === 'tax' && B === 'tax') return 'parent';
    return null;
  };
  const vref = (id) => { const t = VIS.typeOf(id); return { l: t === 'brand' ? 'b' : t === 'model' ? 'm' : 'u', id }; };
  const recCol = (id) => colOf(id);
  const apply = async (from, to, kind, on) => {
    const rec = recCol(from)?.get(from);
    if (kind === 'compat' && rec) {
      let r = JSON.parse(JSON.stringify(rec.compat || { mode: 'all', groups: [], exclude: [] })); r.groups = r.groups || []; r.exclude = r.exclude || [];
      if (VIS.typeOf(to) === 'vset') {
        if (on) { if (r.mode === 'set') r.sets = [...new Set([...(r.sets || (r.set ? [r.set] : [])), to])]; else if (r.mode === 'rules') r.groups.push([{ t: 'set', v: [to] }]); else r = { mode: 'set', set: to, sets: [to], groups: [], exclude: r.exclude }; r.set = r.sets?.[0] || r.set; }
        else { if (r.mode === 'set') { r.sets = (r.sets || [r.set]).filter((x) => x !== to); r.set = r.sets[0]; if (!r.sets.length) r = { mode: 'none', groups: [], exclude: [] }; } r.groups = (r.groups || []).map((g) => g.map((c) => c.t === 'set' ? { ...c, v: c.v.filter((x) => x !== to) } : c).filter((c) => c.t !== 'set' || c.v.length)).filter((g) => g.length); }
      } else {
        if (on) { if (r.mode !== 'rules') r = { mode: 'rules', groups: [], exclude: r.exclude || [] }; r.groups.push([{ t: 'veh', v: [vref(to)] }]); }
        else r.groups = r.groups.map((g) => g.map((c) => c.t === 'veh' ? { ...c, v: c.v.filter((x) => x.id !== to) } : c).filter((c) => c.t !== 'veh' || c.v.length)).filter((g) => g.length);
      }
      if (rec.kind === 'package' && rec.compat?.mode === 'derived') { toast('سازگاری این پکیج برگرفته از اجزاست؛ از صفحه‌ی پکیج یک قاعده‌ی محدودکننده بگذارید.', { icon: 'info' }); return false; }
      saveRecord(rec, { compat: r }, on ? 'ویرایشگر بصری: افزودن سازگاری' : 'ویرایشگر بصری: حذف سازگاری'); return true;
    }
    if (kind === 'nest' || kind === 'rule') {
      const s = DB.vsets.get(from); let r = JSON.parse(JSON.stringify(s.rule || { mode: 'rules', groups: [], exclude: [] })); r.groups = r.groups || []; r.exclude = r.exclude || [];
      if (kind === 'nest') {
        if (on && Compat.wouldCycle(from, { mode: 'set', sets: [to] })) { toast('این کار دور می‌سازد: گروه مقصد خودش گروه مبدأ را در بر دارد.', { icon: 'alert' }); return false; }
        if (on) { if (r.mode === 'set') r.sets = [...new Set([...(r.sets || [r.set]), to])]; else if (r.mode === 'rules') r.groups.push([{ t: 'set', v: [to] }]); else r = { mode: 'set', set: to, sets: [to], groups: [], exclude: [] }; r.set = r.sets?.[0] || r.set; }
        else { if (r.mode === 'set') { r.sets = (r.sets || [r.set]).filter((x) => x !== to); r.set = r.sets[0]; } r.groups = r.groups.map((g) => g.map((c) => c.t === 'set' ? { ...c, v: c.v.filter((x) => x !== to) } : c).filter((c) => c.t !== 'set' || c.v.length)).filter((g) => g.length); }
      } else if (on) { if (r.mode !== 'rules') r = { mode: 'rules', groups: r.mode === 'set' ? [[{ t: 'set', v: r.sets || [r.set] }]] : [], exclude: r.exclude || [] }; r.groups.push([{ t: 'veh', v: [vref(to)] }]); }
      else r.groups = r.groups.map((g) => g.map((c) => c.t === 'veh' ? { ...c, v: c.v.filter((x) => x.id !== to) } : c).filter((c) => c.t !== 'veh' || c.v.length)).filter((g) => g.length);
      DB.vsets.update(from, { rule: r }); Rev.add({ ent: 'vset', id: from, title: s.n, changes: [{ f: 'قاعده (ویرایشگر بصری)', from: '', to: Compat.describe(r) }] }); return true;
    }
    if (kind === 'comp' && rec) {
      const s = DB.services.get(to); const comps = [...(rec.comps || [])];
      if (on) { if (!comps.some((x) => x.ref === to)) comps.push({ ref: to, slug: s.slug, n: s.title, req: true, qty: 1 }); } else { const i = comps.findIndex((x) => x.ref === to); if (i >= 0) comps.splice(i, 1); }
      saveRecord(rec, { comps }, on ? 'ویرایشگر بصری: افزودن جزء' : 'ویرایشگر بصری: حذف جزء'); return true;
    }
    if (kind === 'slot' && rec) {
      const p = DB.products.get(to); const slots = JSON.parse(JSON.stringify(rec.slots || []));
      if (on) { let sl = slots.find((x) => x.cat && x.cat === p.cat) || slots[0]; if (!sl) { sl = { cat: p.cat, catSlug: DB.tax.get(p.cat)?.s || '', n: DB.tax.get(p.cat)?.n || 'کالا', req: false, items: [] }; slots.push(sl); } if (!sl.items.includes(to)) sl.items.push(to); }
      else slots.forEach((sl) => { sl.items = (sl.items || []).filter((x) => x !== to); });
      saveRecord(rec, { slots }, on ? 'ویرایشگر بصری: افزودن کالا' : 'ویرایشگر بصری: حذف کالا'); return true;
    }
    if (kind === 'member' && rec) {
      const tn = DB.tax.get(to);
      if (rec.kind === 'package') saveRecord(rec, { grp: on ? to : null }, 'ویرایشگر بصری: گروه'); else saveRecord(rec, { cat: on ? to : null }, 'ویرایشگر بصری: دسته');
      if (on && tn) toast(`«${rec.title}» در «${tn.n}» قرار گرفت.`); return true;
    }
    if (kind === 'parent') {
      if (!on) { toast('هر شاخه باید والد داشته باشد؛ برای جابه‌جایی، به والد تازه وصلش کنید.', { icon: 'info' }); return false; }
      if (!(await confirmBox(`«${esc(VIS.title(to))}» زیر «${esc(VIS.title(from))}» برود؟`, 'جابه‌جایی'))) return false;
      DB.tax.update(to, { p: from }); Rev.add({ ent: 'tax', id: to, title: VIS.title(to), changes: [{ f: 'والد', from: '', to: VIS.title(from) }] }); return true;
    }
    return false;
  };
  const relPick = (a, b) => new Promise((res) => {
    const types = DB.reltypes.all().filter((t) => t.origin === 'manual' || t.origin === 'import');
    modal({ title: 'نوع رابطه', size: 'sm', body: `<div class="small mb8">«${esc(VIS.title(a))}» ← «${esc(VIS.title(b))}»</div><select class="inp" id="rt">${types.map((t) => `<option value="${t.id}">${esc(t.n)}</option>`).join('')}</select><div class="note mt8">این دو نوع گره معنای ثابتی با هم ندارند؛ یکی از نوع‌های رابطه‌ی «نقشه‌ی ارتباطات» را انتخاب کنید.</div>`,
      foot: [{ label: 'ساخت', cls: 'primary', on: ({ body }) => res($('#rt', body).value) }, { label: 'انصراف', on: () => res(null) }] });
  });
  let busy = false;
  const onChange = async () => {
    persist();
    if (busy) return; busy = true;
    try {
      const before = new Set(edges.map((e) => VIS.key(e)));
      const cur = cv.edges;
      // رابطه‌های تازه (بدون نوع)
      for (const e of cur.filter((x) => !x.t)) {
        if (!canEdit(e.from)) { toast('برای این بخش دسترسی ویرایش ندارید.', { icon: 'alert' }); continue; }
        const kind = kindFor(e.from, e.to);
        if (kind) { await apply(e.from, e.to, kind, true); continue; }
        const rt = await relPick(e.from, e.to);
        if (rt) { DB.rels.add({ id: uid('e'), a: e.from, b: e.to, t: rt, src: 'manual' }); Rev.add({ ent: 'rel', id: rt, title: DB.reltypes.get(rt)?.n || rt, changes: [{ f: 'رابطه', from: '', to: `${VIS.title(e.from)} ← ${VIS.title(e.to)}` }] }); }
      }
      // رابطه‌های حذف‌شده
      const now = new Set(cur.filter((x) => x.t).map((e) => VIS.key(e)));
      const onCanvas = ids();
      for (const k of before) if (!now.has(k)) {
        const [from, to, t] = k.split('>'); const [kind, rt] = t.split(':');
        if (!onCanvas.has(from) || !onCanvas.has(to)) continue; // گره از بوم برداشته شد؛ داده دست نمی‌خورد
        if (!canEdit(from)) { toast('برای این بخش دسترسی ویرایش ندارید.', { icon: 'alert' }); continue; }
        if (kind === 'rel') { const r = DB.rels.all().find((x) => x.a === from && x.b === to && x.t === rt); if (r) DB.rels.remove(r.id); }
        else await apply(from, to, kind, false);
      }
    } finally { busy = false; }
    all = VIS.edges(); buildEdges(); cv.edges = edges; cv.selE = null; cv.render(); drawSide(null);
  };
  bind(c, {
    vq: debounce((el) => { q = el.value; drawRes(); }, 200), ft: (el) => { ft = el.dataset.v; draw(); },
    addn: (el) => { place(el.dataset.id); sel = el.dataset.id; persist(); draw(); },
    nb: () => { if (sel) { neighbors(sel); persist(); draw(); } },
    hide: () => { nodes = nodes.filter((n) => n.id !== sel); sel = null; persist(); draw(); },
    clear: () => { nodes = []; sel = null; persist(); draw(); },
    layout: () => { const rows = {}; nodes.forEach((n) => { const r = n.row ?? 2; rows[r] = (rows[r] || 0) + 1; n.x = 40 + (rows[r] - 1) * 250; n.y = 30 + r * 170; }); persist(); draw(); },
    edel: () => { const k = $('#vside', c).dataset.edge; const i = cv.edges.findIndex((e) => VIS.key(e) === k); if (i >= 0) { cv.edges.splice(i, 1); onChange(); } },
    save: () => {
      const t = VIS.typeOf(sel), x = VIS.get(sel), v = $('#vt', c)?.value.trim();
      if (!v) { toast('نام خالی نمی‌شود.', { icon: 'alert' }); return; }
      if (['svc', 'pkg', 'prd'].includes(t)) saveRecord(x, { title: v, short: $('#vs', c).value }, 'ویرایشگر بصری');
      else if (t === 'vset') { DB.vsets.update(sel, { n: v }); Rev.add({ ent: 'vset', id: sel, title: v, changes: [{ f: 'نام', from: x.n, to: v }] }); }
      else if (t === 'tax') { DB.tax.update(sel, { n: v }); Rev.add({ ent: 'tax', id: sel, title: v, changes: [{ f: 'نام', from: x.n, to: v }] }); }
      toast('ذخیره شد.'); draw();
    },
    compat: () => { const x = VIS.get(sel); compatEditor(x.compat, x, (r) => { saveRecord(x, { compat: r }, 'ویرایشگر بصری: سازگاری'); draw(); }, { allowDerived: x.kind === 'package' }); },
    vrule: () => { const s = DB.vsets.get(sel); compatEditor(s.rule, null, (r) => { DB.vsets.update(s.id, { rule: r }); draw(); }, { title: 'قاعده‌ی گروه «' + esc(s.n) + '»', selfSet: s.id }); },
  });
  draw();
};
