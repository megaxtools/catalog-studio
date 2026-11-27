/* طراحی و خروجی: طراح بصری اسکیما، قالب‌های خروجی و انتشار */
(function () {
  const P = window.P, V = P.V, esc = P.esc, E = P.E;
  const SC = () => P.S.persist.schemas;
  const kindName = (k) => (E.KINDS[k] ? E.KINDS[k].pl : k === 'vehicle' ? 'خودروها' : k === 'compat' ? 'سازگاری' : k);
  const srcDef = (k) => P.SOURCES.find((s) => s[0] === k) || P.SOURCES[0];

  P.pages.schemas = {
    title: 'طراح اسکیما', crumb: 'ساختار داده‌ی هر بخش در هر مرحله، و منبع تأمین هر فیلد', sec: 'schemas',
    top: () => `<button class="btn primary sm" data-act="snew" ${P.can('schemas', 'create') ? '' : 'disabled'}>${P.icon('plus')} اسکیمای تازه</button>`,
    render() {
      const kinds = ['service', 'product', 'package'];
      return kinds.map((k) => `<div class="card ${k !== 'service' ? 'mt' : ''}"><div class="card-h"><h3>${P.icon(E.KINDS[k].icon)} ${E.KINDS[k].pl}</h3><span class="sub">هر مرحله اسکیمای خودش را دارد</span></div>
        <div class="card-b"><div class="grid g5">${P.STAGES.map(([st, n]) => { const s = SC().find((x) => x.kind === k && x.stage === st);
          return `<div class="ptype ${s ? '' : ''}" ${s ? `data-act="go" data-h="#/schemas/${s.id}"` : `data-act="screate" data-k="${k}" data-st="${st}"`}><div class="row"><b>${n}</b><span class="sp"></span>${s ? P.chip('ok', 'تعریف‌شده') : '<span class="tag">خالی</span>'}</div><span>${s ? `${P.fa(s.nodes.filter((x) => x.block).reduce((a, b) => a + b.fields.length, 0))} فیلد، ${P.fa(s.nodes.filter((x) => x.src).length)} منبع` : 'برای ساختن کلیک کنید'}</span></div>`; }).join('')}</div></div></div>`).join('') +
        `<div class="alert p mt">اسکیمای هر مرحله تعیین می‌کند رکورد در آن مرحله چه فیلدهایی دارد، کدام اجباری‌اند و هر فیلد از کجا پر می‌شود (بانک خودرو، دسته‌ها، استودیوی تصویر، AI، قیمت‌گذاری یا داده‌ی خام). خروجی‌ها از اسکیمای «کاتالوگ نهایی» ساخته می‌شوند و هر قالب خروجی می‌تواند نام و شکل فیلدها را عوض کند.</div>`;
    },
    act: {
      go: (el) => P.go(el.dataset.h),
      screate: (el) => { const st = P.STAGES.find((x) => x[0] === el.dataset.st)[1]; const s = { id: P.uid('sch'), n: `${E.KINDS[el.dataset.k].n} — ${st}`, kind: el.dataset.k, stage: el.dataset.st, nodes: [{ id: 'b1', block: 'بلوک تازه', x: 370, y: 30, fields: [{ k: 'title', n: 'عنوان', t: 'text', req: true }] }], links: [] }; SC().push(s); P.save(); P.go('#/schemas/' + s.id); },
      snew: () => P.toast('یک خانه‌ی خالی در جدول مراحل را بزنید'),
    },
  };

  let cv = null;
  const sui = (P.S.ui.sch = { sel: null, fsel: null, view: 'canvas' });
  const cur = () => SC().find((s) => s.id === P.params().id);
  const nodeHtml = (n) => {
    if (n.src) { const d = srcDef(n.src); return `<div class="gh" style="background:${d[2]}12"><i style="background:${d[2]}"></i>${esc(d[1])}</div><div class="gb">${esc(n.cfg.n || '')}${n.cfg.mode ? `<div class="xs muted">${(P.MEDIA_MODES.find((m) => m[0] === n.cfg.mode) || [0, ''])[1]}، ${P.fa(n.cfg.count || 1)} تصویر</div>` : ''}</div><span class="port out s-left" data-side="left" data-port="out"></span>`; }
    return `<span class="port in s-right" data-side="right" data-port="in"></span><div class="gh" style="${n.out ? 'background:#18181b;color:#fff' : ''}"><i style="background:${n.out ? '#c9c1fe' : '#4f39f6'}"></i>${esc(n.block)}<span class="sp"></span><span class="xs" style="opacity:.6">${P.fa(n.fields.length)}</span></div>
      ${n.fields.map((f) => `<div class="fld" data-f="${esc(f.k)}"><span class="port in s-right" data-side="right" data-port="${esc(f.k)}"></span>${f.req ? '<span class="req">*</span>' : ''}<span>${esc(f.n)}</span><span class="ty">${esc(f.t)}</span>${n.out ? '' : `<span class="port out s-left" data-side="left" data-port="${esc(f.k)}"></span>`}</div>`).join('')}
      ${n.out ? '' : '<span class="port out s-left" data-side="left" data-port="out"></span>'}`;
  };
  const toLinks = (s) => s.links.map(([a, b, f]) => ({ a, ap: 'out', b, bp: f || 'in' }));
  const sample = (s) => {
    const list = E.KINDS[s.kind] ? E.list(s.kind) : [];
    return list.find((e) => (e.media || []).length && e.status === 'approved') || list[0];
  };
  const recordFor = (s, e) => {
    if (!e) return {};
    const out = {};
    const cat = P.S.persist.taxonomy.find((t) => t.id === e.cat);
    const map = { title: e.title, slug: e.slug, short: e.fields.short, long: e.fields.long, category: cat ? cat.s : null, category_slug: cat ? cat.s : null, group: cat ? cat.p : e.group,
      feature: (e.media || [])[0] ? `images/${e.slug}/feature.png` : null, gallery: (e.media || []).slice(1).map((m, i) => `images/${e.slug}/gallery_${i + 1}.png`), image_keys: (e.media || []).map((m, i) => (i ? `gallery_${i}` : 'feature')),
      includes: e.fields.inc, excludes: e.fields.exc, user_dos: e.fields.udo, user_donts: e.fields.udont, vendor_dos: e.fields.vdo, specs: e.fields.specs || [],
      compatible_vehicles: e.compat.mode === 'all' ? { all: true } : { all: false, rule: P.Compat.text(e.compat), count: P.Compat.resolve(e.compat, e).length },
      compatibility: e.compat.mode === 'all' ? { mode: 'all_vehicles' } : { mode: 'rules', rule: e.compat },
      price: e.price, pricing_mode: e.price && e.price.vendor && e.price.vendor.editable ? 'vendor_set' : 'regulated',
      min_price: e.price && e.price.base && e.price.base.values ? e.price.base.values.min || e.price.base.values.amount || null : null,
      services: (e.components || []).filter((c) => c.kind === 'service').map((c) => ({ slug: c.slug, required: c.req })),
      product_items: (e.components || []).filter((c) => c.kind === 'product').map((c) => ({ category: c.slot || c.slug, required: c.req })),
      offer_title: e.fields.titleTpl, brand: e.fields.brand };
    s.nodes.filter((n) => n.block).forEach((n) => { if (!n.out || true) n.fields.forEach((f) => { if (n.out || !s.nodes.some((x) => x.out)) out[f.k] = map[f.k] === undefined ? null : map[f.k]; }); });
    return out;
  };
  P.pages.schema = {
    title: (p) => { const s = SC().find((x) => x.id === p.id); return s ? s.n : 'اسکیما'; },
    crumb: 'بلوک‌ها و فیلدها را ویرایش کنید؛ منبع را از پالت بکشید و از درگاه چپ آن به فیلد مقصد وصل کنید', sec: 'schemas',
    top: () => `<a class="btn sm" href="#/schemas">${P.icon('chev')} همه‌ی اسکیماها</a><div class="seg"><button class="${sui.view === 'canvas' ? 'on' : ''}" data-act="sview" data-k="canvas">بوم</button><button class="${sui.view === 'json' ? 'on' : ''}" data-act="sview" data-k="json">پیش‌نمایش خروجی</button></div><button class="btn primary sm" data-act="ssave">${P.icon('check')} ذخیره (نسخه‌ی تازه)</button>`,
    render() {
      const s = cur(); if (!s) return '<div class="card"><div class="empty">پیدا نشد</div></div>';
      if (sui.view === 'json') { const e = sample(s); return `<div class="grid g2"><div class="card"><div class="card-h"><h3>رکورد نمونه</h3><span class="sub">${esc(e ? e.title : '—')}</span></div><div class="card-b"><div class="json">${P.jsonHtml(recordFor(s, e))}</div></div></div>
        <div class="card"><div class="card-h"><h3>قواعد</h3></div><div class="card-b small stack"><div>هر فیلد بلوک «خروجی» (اگر باشد) یا همه‌ی فیلدها در خروجی می‌آیند. نوع JSON هر مقدار از نوع فیلد می‌آید.</div><div>هر انتشار، snapshot همین اسکیما را نگه می‌دارد؛ تغییر بعدی اسکیما انتشارهای قبلی را خراب نمی‌کند.</div><div>فیلد اجباری خالی، ارزیابی را رد می‌کند و رکورد وارد خروجی نمی‌شود.</div></div></div></div>`; }
      return `<div class="canvas-wrap"><div class="palette"><h4>منابع داده</h4>${P.SOURCES.map(([k, n, c]) => P.paletteItem('src:' + k, n, c)).join('')}<h4>ساختار</h4>${P.paletteItem('block', 'بلوک فیلدها', '#4f39f6')}${P.paletteItem('out', 'بلوک خروجی', '#18181b')}
        <h4>انواع فیلد</h4><div class="tags">${P.FIELD_TYPES.map((t) => `<span class="tag ltr">${t}</span>`).join('')}</div></div>
        <div class="stage" id="stage"></div><div class="inspector" id="insp"></div></div>`;
    },
    mount() {
      const s = cur(); if (!s || sui.view !== 'canvas') return;
      sui.sel = null;
      cv = new P.Canvas(document.getElementById('stage'), {
        nodes: () => s.nodes, links: () => toLinks(s), renderNode: nodeHtml,
        linkLabel: () => '',
        connect: (l) => { s.links.push([l.a, l.b, l.bp === 'in' ? undefined : l.bp]); cv.drawLinks(); },
        deleteLink: (i) => s.links.splice(i, 1),
        deleteNode: (id) => { s.nodes = s.nodes.filter((n) => n.id !== id); s.links = s.links.filter((l) => l[0] !== id && l[1] !== id); },
        onSelect: (id) => { sui.sel = id; this.insp(); },
        onDrop: (t, x, y) => {
          const n = t.startsWith('src:') ? { id: P.uid('src'), src: t.slice(4), x, y, cfg: { n: srcDef(t.slice(4))[1] } } : { id: P.uid('b'), block: t === 'out' ? 'خروجی تازه' : 'بلوک تازه', out: t === 'out', x, y, fields: [{ k: 'field_1', n: 'فیلد ۱', t: 'text' }] };
          s.nodes.push(n); cv.render(); cv.select(n.id);
        },
      });
      this.insp();
    },
    insp() {
      const s = cur(), el = document.getElementById('insp'); if (!el) return;
      const n = s.nodes.find((x) => x.id === sui.sel);
      if (!n) { el.innerHTML = `<h3>${esc(s.n)}</h3><div class="kv"><dt>بخش</dt><dd>${kindName(s.kind)}</dd><dt>مرحله</dt><dd>${P.STAGES.find((x) => x[0] === s.stage)[1]}</dd><dt>بلوک‌ها</dt><dd>${P.fa(s.nodes.filter((x) => x.block).length)}</dd><dt>منابع</dt><dd>${P.fa(s.nodes.filter((x) => x.src).length)}</dd></div><div class="hint mt">یک بلوک یا منبع را انتخاب کنید. پیوند را با کلیک انتخاب و با Delete حذف کنید.</div>`; return; }
      if (n.src) {
        const d = srcDef(n.src);
        el.innerHTML = `<h3>${esc(d[1])}</h3><div class="field"><label>شرح</label><input class="inp sm" data-change="scfg" data-k="n" value="${esc(n.cfg.n || '')}"></div>
          ${n.src === 'media' ? `<div class="field mt-s"><label>نوع تصویر</label><select class="inp sm" data-change="scfg" data-k="mode">${P.opts(P.MEDIA_MODES.map(([k, x]) => [k, x]), n.cfg.mode)}</select></div><div class="field mt-s"><label>تعداد</label><input class="inp sm ltr" type="number" data-change="scfg" data-k="count" value="${n.cfg.count || 1}"></div>` : ''}
          ${n.src === 'ai' ? `<div class="field mt-s"><label>دستور تولید</label><textarea class="inp sm" data-change="scfg" data-k="prompt">${esc(n.cfg.prompt || '')}</textarea></div>` : ''}
          ${n.src === 'vehicles' ? '<div class="hint mt-s">فیلد مقصد از ویرایشگر سازگاری پر می‌شود (همه، شرط، خودروی مشخص یا برگرفته از اجزا).</div>' : ''}
          <div class="lbl mt">وصل به</div><div class="tags mt-s">${s.links.filter((l) => l[0] === n.id).map((l) => `<span class="tag">${esc((s.nodes.find((x) => x.id === l[1]) || {}).block || '')}: ${esc(l[2] || '')}</span>`).join('') || '<span class="hint">هنوز وصل نیست</span>'}</div>
          <button class="btn danger sm mt" data-act="sndel">${P.icon('trash', 14)} حذف</button>`;
        return;
      }
      el.innerHTML = `<h3>${n.out ? 'بلوک خروجی' : 'بلوک'}</h3><div class="field"><label>نام بلوک</label><input class="inp sm" data-change="sbname" value="${esc(n.block)}"></div>
        <div class="lbl mt">فیلدها</div>${n.fields.map((f, i) => `<div class="rule-group mt-s" style="padding:8px"><div class="row" style="gap:6px"><input class="inp sm" style="flex:1" data-change="sf" data-i="${i}" data-k="n" value="${esc(f.n)}"><button class="btn ghost xs icon" data-act="sfdel" data-i="${i}">${P.icon('x', 13)}</button></div>
          <div class="row mt-s" style="gap:6px"><input class="inp sm ltr mono" style="flex:1" data-change="sf" data-i="${i}" data-k="k" value="${esc(f.k)}"><select class="inp sm ltr" style="width:110px" data-change="sf" data-i="${i}" data-k="t">${P.opts(P.FIELD_TYPES.map((t) => [t, t]), f.t)}</select></div>
          <label class="check small mt-s"><input type="checkbox" data-change="sf" data-i="${i}" data-k="req" ${f.req ? 'checked' : ''}> اجباری</label></div>`).join('')}
        <button class="btn sm mt-s" data-act="sfadd">${P.icon('plus', 14)} فیلد تازه</button><button class="btn danger sm mt" data-act="sndel">${P.icon('trash', 14)} حذف بلوک</button>`;
    },
    act: {
      sview: (el) => { sui.view = el.dataset.k; P.rerender(); },
      ssave: () => { const s = cur(); s.rev = (s.rev || 1) + 1; P.log('ذخیره‌ی اسکیما', s.n); P.save(); P.toast(`نسخه‌ی ${P.fa(s.rev)} اسکیما ذخیره شد`, 'ok'); },
      sfadd: () => { const n = cur().nodes.find((x) => x.id === sui.sel); n.fields.push({ k: 'field_' + (n.fields.length + 1), n: 'فیلد تازه', t: 'text' }); cv.render(); cv.select(n.id); },
      sfdel: (el) => { const n = cur().nodes.find((x) => x.id === sui.sel); n.fields.splice(+el.dataset.i, 1); cv.render(); cv.select(n.id); },
      sndel: () => { const s = cur(); s.nodes = s.nodes.filter((n) => n.id !== sui.sel); s.links = s.links.filter((l) => l[0] !== sui.sel && l[1] !== sui.sel); sui.sel = null; cv.render(); P.pages.schema.insp(); },
    },
    change: {
      sbname: (el) => { const n = cur().nodes.find((x) => x.id === sui.sel); n.block = el.value; cv.render(); cv.select(n.id); },
      sf: (el) => { const n = cur().nodes.find((x) => x.id === sui.sel); const f = n.fields[+el.dataset.i]; f[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; cv.render(); cv.select(n.id); },
      scfg: (el) => { const n = cur().nodes.find((x) => x.id === sui.sel); n.cfg[el.dataset.k] = el.value; cv.render(); cv.select(n.id); },
    },
  };

  /* ---------------- خروجی و انتشار ---------------- */
  P.pages.outputs = {
    title: 'خروجی و انتشار', crumb: 'قالب‌های خروجی برای پنل ادمین مگا کارز؛ هر انتشار تغییرناپذیر و با مقایسه', sec: 'outputs',
    top: () => `<button class="btn primary sm" data-act="release" ${P.can('outputs', 'publish') ? '' : 'disabled'}>${P.icon('out')} انتشار تازه</button>`,
    render() {
      const O = P.S.persist.outputs, R = P.S.persist.releases;
      const countFor = (o) => (E.KINDS[o.kind] ? E.list(o.kind).filter((e) => o.statuses.includes(e.status)).length : o.kind === 'vehicle' ? V.units.length : E.list('service').filter((e) => ['approved', 'published'].includes(e.status)).length);
      return `<div class="grid g-side"><div class="card"><div class="card-h"><h3>قالب‌های خروجی</h3><span class="sub">هر قالب: بخش، اسکیما، شکل فایل، مسیر و فیلتر وضعیت</span><span class="sp"></span><button class="btn sm" data-act="onew">${P.icon('plus', 14)} قالب تازه</button></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>قالب</th><th>بخش</th><th>شکل</th><th>مسیر</th><th>وضعیت‌های واردشونده</th><th>تعداد</th><th></th></tr></thead><tbody>
          ${O.map((o) => `<tr><td><b>${esc(o.n)}</b><div class="xs muted">${o.schema ? esc((SC().find((s) => s.id === o.schema) || {}).n || '') : 'ساختار ثابت'}</div></td><td>${kindName(o.kind)}</td><td><span class="tag ltr">${o.format}</span></td><td class="ltr mono xs">${esc(o.path)}</td>
            <td class="xs">${o.statuses.map(P.statusName).join('، ') || 'همه'}</td><td>${P.num(countFor(o))}</td><td><button class="btn xs" data-act="oprev" data-id="${o.id}">پیش‌نمایش</button></td></tr>`).join('')}
          </tbody></table></div></div>
          <div class="card"><div class="card-h"><h3>انتشارها</h3></div><div class="card-b tight">${R.map((r) => `<div class="entity-row"><span class="tag p">r${P.fa(r.n)}</span><div><b>${esc(r.title)}</b><div class="xs muted">${P.jtime(r.at)}، ${esc(r.by)}</div></div><span class="sp"></span><span class="xs">${P.fa(r.files)} فایل، ${P.num(r.items)} رکورد</span>${r.diff ? `<span class="tag">+${P.fa(r.diff.add)} −${P.fa(r.diff.rem)} ~${P.fa(r.diff.chg)}</span>` : ''}</div>`).join('') || '<div class="empty">هنوز انتشاری نیست</div>'}</div>
            <div class="card-b"><div class="hint">هر انتشار: فایل‌ها + manifest + ZIP، snapshot اسکیماها و قالب، و فهرست تغییرات نسبت به انتشار قبلی. ارسال مستقیم به API پنل ادمین در فاز بعد.</div></div></div></div>`;
    },
    act: {
      oprev: (el) => {
        const o = P.S.persist.outputs.find((x) => x.id === el.dataset.id);
        let data;
        if (o.kind === 'vehicle') data = V.units.slice(0, 3).map((u) => { const m = V.model.get(u.m), b = V.brand.get(m.b); return { brand_slug: b.s, model_slug: m.s, type_slug: u.s || null, title: V.label(u), ...Object.fromEntries(V.dims.map((d) => [d.col, (V.dimVal(u, d.k) || {}).s || null])), ...Object.fromEntries(V.ATTRS.map((a) => [a.k, (V.attr(u, a.k) || {}).v || null])) }; });
        else if (o.kind === 'compat') data = 'vehicle_slug,service_slug,price\n' + E.list('service').slice(0, 3).flatMap((e) => P.Compat.resolve(e.compat, e).slice(0, 2).map((u) => `${V.brand.get(V.model.get(u.m).b).s}/${V.model.get(u.m).s}${u.s ? '/' + u.s : ''},${e.slug},"${P.Price.fmt(P.Price.forUnit(e.price, u)) || ''}"`)).join('\n');
        else { const s = SC().find((x) => x.id === o.schema); data = E.list(o.kind).filter((e) => o.statuses.includes(e.status)).slice(0, 2).map((e) => recordFor(s, e)); }
        P.openLayer('modal', `${P.modalHead('پیش‌نمایش: ' + esc(o.n), `<span class="ltr">${esc(o.path)}</span>`)}<div class="card-b"><div class="json">${typeof data === 'string' ? esc(data) : P.jsonHtml(data)}</div></div>`, { wide: true });
      },
      onew: () => P.toast('در نسخه‌ی اصلی: انتخاب بخش، اسکیما، شکل فایل (JSON، Excel، CSV)، نام فیلدهای خروجی، مسیر و فیلترها'),
      release: () => {
        const R = P.S.persist.releases; const n = R.length + 1;
        const items = ['product', 'service', 'package'].reduce((a, k) => a + E.list(k).filter((e) => ['approved', 'ready', 'published'].includes(e.status)).length, 0);
        R.unshift({ n, title: 'کاتالوگ مگا کارز', at: P.now(), by: P.me().n, files: P.S.persist.outputs.length + 2, items, diff: n > 1 ? { add: 3, rem: 0, chg: 5 } : null });
        P.log('انتشار کاتالوگ', 'r' + n); P.save(); P.toast(`انتشار r${P.fa(n)} ساخته شد`, 'ok'); P.rerender();
      },
    },
  };
})();
