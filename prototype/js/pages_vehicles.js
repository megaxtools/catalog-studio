/* پیشخوان، نقشه‌ی ارتباطات، بانک خودروها، پرونده‌ی خودرو، ویژگی‌ها و مجموعه‌های خودرو */
(function () {
  const P = window.P, V = P.V, esc = P.esc;
  const ui = (P.S.ui.veh = { q: '', brand: null, model: null, page: 1, dim: '', dimv: '', gap: '' });

  /* ---------------- پیشخوان ---------------- */
  P.pages.dashboard = {
    title: 'پیشخوان', crumb: 'نمای کلی کاتالوگ حول محور خودرو', sec: 'dashboard',
    render() {
      const ent = P.S.persist.ent;
      const stageRow = (k) => {
        const list = ent[k];
        return `<div class="pipeline">${P.STATUSES.map(([s, n]) => `<a class="stg" href="#/c/${k}" data-act="go" data-h="#/c/${k}" data-s="${s}" style="text-decoration:none"><b>${P.num(list.filter((e) => e.status === s).length)}</b><span class="muted">${n}</span></a>`).join('')}</div>`;
      };
      const comp = V.units.map(V.completeness);
      const fullDims = comp.filter((c) => c.dims === V.dims.length).length;
      const anyAttr = comp.filter((c) => c.attrs > 0).length;
      const reviewN = ['product', 'service', 'package'].reduce((a, k) => a + ent[k].filter((e) => e.status === 'review').length, 0);
      const fixN = ['product', 'service', 'package'].reduce((a, k) => a + ent[k].filter((e) => e.status === 'fix').length, 0);
      return `
        <div class="grid g5">
          ${P.stat('car', P.num(V.units.length), `خودرو (${P.num(V.brands.length)} برند، ${P.num(V.models.length)} مدل)`, 'veh')}
          ${P.stat('box', P.num(ent.product.length), 'محصول', 'prd')}
          ${P.stat('wrench', P.num(ent.service.length), 'خدمت')}
          ${P.stat('gift', P.num(ent.package.length), 'پکیج', 'pkg')}
          ${P.stat('check', P.num(reviewN), `در انتظار بررسی، ${P.num(fixN)} نیازمند اصلاح`, 'amber')}
        </div>
        <div class="grid g-side mt">
          <div class="stack">
            ${['product', 'service', 'package'].map((k) => `<div class="card"><div class="card-h"><h3>${P.icon(P.E.KINDS[k].icon)} چرخه‌ی ${P.E.KINDS[k].pl}</h3><span class="sub">از داده‌ی خام تا انتشار</span><span class="sp"></span><a class="btn sm ghost" href="#/c/${k}">مشاهده</a></div><div class="card-b">${stageRow(k)}</div></div>`).join('')}
            <div class="card"><div class="card-h"><h3>${P.icon('flow')} جریان‌های کار فعال</h3><span class="sp"></span><a class="btn sm ghost" href="#/workflows">همه</a></div>
              <div class="card-b tight">${P.S.persist.workflows.map((w) => `<div class="entity-row"><span>${esc(w.n)}</span><span class="tag">${P.E.KINDS[w.kind] ? P.E.KINDS[w.kind].pl : ''}</span><span class="sp"></span>${w.active ? P.chip('ok', 'فعال') : P.chip('idle', 'خاموش')}<a class="btn xs" href="#/workflows/${w.id}">باز کردن</a></div>`).join('')}</div></div>
          </div>
          <div class="stack">
            <div class="card"><div class="card-h"><h3>${P.icon('car')} کیفیت بانک خودروها</h3></div><div class="card-b col">
              <div class="row"><span>طبقه‌بندی کامل (۶ طبقه)</span><span class="sp"></span><b>${P.num(fullDims)} از ${P.num(V.units.length)}</b></div>
              <div class="prog ${fullDims / V.units.length > .8 ? 'ok' : 'warn'}"><i style="width:${(fullDims / V.units.length) * 100}%"></i></div>
              <div class="row"><span>دست‌کم یک ویژگی فنی</span><span class="sp"></span><b>${P.num(anyAttr)} از ${P.num(V.units.length)}</b></div>
              <div class="prog err"><i style="width:${Math.max(1, (anyAttr / V.units.length) * 100)}%"></i></div>
              <div class="alert warn">ویژگی‌های فنی (سال تولید، سوخت، گیربکس، سیلندر…) در فایل خودروها نیستند. تا تکمیل نشوند، خدماتی که به آن‌ها وابسته‌اند (مثل تعویض روغن گیربکس اتوماتیک) به هیچ خودرویی وصل نمی‌شوند.</div>
              <div class="row"><span>مدل‌های نیازمند بازبینی (برگه‌ی review)</span><span class="sp"></span><b>${P.num(V.models.filter((m) => m.rv).length)}</b></div>
              <a class="btn soft sm" href="#/vehicles">رفتن به بانک خودروها</a>
            </div></div>
            <div class="card"><div class="card-h"><h3>${P.icon('activity')} آخرین فعالیت‌ها</h3><span class="sp"></span><a class="btn sm ghost" href="#/activity">همه</a></div>
              <div class="card-b tight">${P.S.persist.activity.slice(0, 7).map((a) => `<div class="entity-row small"><span class="muted xs nowrap">${P.jtime(a.at)}</span><span><b>${esc(a.by)}</b>: ${esc(a.action)} <span class="muted">${esc(a.target || '')}</span></span></div>`).join('') || '<div class="empty">فعالیتی نیست</div>'}</div></div>
          </div>
        </div>`;
    },
  };

  /* ---------------- نقشه‌ی ارتباطات (معماری اطلاعات) ---------------- */
  P.pages.map = {
    title: 'نقشه‌ی ارتباطات', crumb: 'خودرو در مرکز؛ هر موجودیت از راه سازگاری، دسته و ترکیب به بقیه وصل است', sec: 'dashboard',
    render() {
      const ent = P.S.persist.ent, tx = P.S.persist.taxonomy;
      const box = (x, y, w, h, color, title, sub, href) => `<a href="${href}"><g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#fff" stroke="${color}" stroke-width="2"/><text x="${x + w / 2}" y="${y + 30}" text-anchor="middle" font-weight="800" font-size="15" fill="${color}">${title}</text><text x="${x + w / 2}" y="${y + 52}" text-anchor="middle" font-size="12" fill="#71717a">${sub}</text></g></a>`;
      const line = (x1, y1, x2, y2, label, dash) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#a5a1c9" stroke-width="2" ${dash ? 'stroke-dasharray="6 5"' : ''}/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 6}" text-anchor="middle" font-size="11.5" fill="#52525b" paint-order="stroke" stroke="#fbfbfd" stroke-width="5">${label}</text>`;
      return `<div class="card"><div class="card-b" style="overflow:auto">
        <svg viewBox="0 0 1100 620" style="width:100%;min-width:900px;font-family:inherit" direction="rtl">
          ${line(550, 300, 200, 120, 'سازگاری (قطعه با خودرو)')}${line(550, 300, 900, 120, 'سازگاری (خدمت با خودرو)')}${line(550, 300, 550, 500, 'سازگاری محاسبه‌شده')}
          ${line(200, 150, 550, 470, 'جزء پکیج (کالا)', 1)}${line(900, 150, 550, 470, 'جزء پکیج (خدمت)', 1)}
          ${line(1000, 120, 1040, 300, 'زیرمجموعه‌ی گروه کسب‌وکاری')}${line(100, 120, 60, 300, 'دسته‌ی کالا و برند')}
          ${line(312, 135, 788, 135, 'کالای مصرفی، نصبی، تجهیزات', 1)}
          ${box(440, 250, 220, 90, '#0f766e', 'بانک خودروها', `${P.num(V.units.length)} خودرو، ${P.num(V.dims.length + V.ATTRS.length)} ویژگی`, '#/vehicles')}
          ${box(90, 70, 220, 80, '#c2410c', 'محصولات', `${P.num(ent.product.length)} محصول`, '#/c/product')}
          ${box(790, 70, 220, 80, '#4f39f6', 'خدمات', `${P.num(ent.service.length)} خدمت`, '#/c/service')}
          ${box(440, 470, 220, 80, '#be185d', 'پکیج‌ها', `${P.num(ent.package.length)} پکیج`, '#/c/package')}
          ${box(930, 300, 160, 80, '#0369a1', 'گروه‌های کسب‌وکاری', `${P.num(tx.filter((t) => t.k === 'group').length)} گروه، ${P.num(tx.filter((t) => t.k === 'category').length)} زیردسته`, '#/taxonomy')}
          ${box(10, 300, 160, 80, '#0369a1', 'درخت کالا', `${P.num(tx.filter((t) => t.k === 'pcat').length)} دسته‌ی کالا`, '#/taxonomy')}
          ${box(230, 380, 170, 70, '#b45309', 'قیمت‌گذاری', 'مدل‌ها و متغیرها', '#/pricing')}
          ${box(700, 380, 170, 70, '#be185d', 'استودیوی تصویر', 'آیکون و تصویر شاخص', '#/media')}
          ${box(440, 30, 220, 70, '#52525b', 'اسکیما و خروجی', 'ساختار هر مرحله', '#/schemas')}
        </svg></div></div>
        <div class="grid g3 mt">
          <div class="card"><div class="card-b"><b>پرسش اصلی هر خودرو</b><p class="small muted">برای این خودرو چه قطعاتی سازگار است، چه خدماتی ارائه می‌شود، کدام پکیج‌ها معنا دارد و هرکدام چه قیمتی دارد؟ پاسخ در «پرونده‌ی خودرو».</p><a class="btn soft sm" href="#/vehicles/${V.units[0].id}">یک پرونده‌ی نمونه</a></div></div>
          <div class="card"><div class="card-b"><b>سازگاری چندشکلی</b><p class="small muted">همه، طبقه‌بندی (بدنه، تیپ کارواش…)، ویژگی فنی (گیربکس، سوخت…)، خودروهای مشخص، ترکیب شرط‌ها و استثنا. در پکیج‌ها از اجزا محاسبه می‌شود.</p><a class="btn soft sm" href="#/vsets">مجموعه‌های خودرو</a></div></div>
          <div class="card"><div class="card-b"><b>یک چارچوب برای همه</b><p class="small muted">محصول، خدمت و پکیج همه اسکیما، وضعیت، ارزیابی، جریان کار، AI، تصویر، تاریخچه و خروجی مشترک دارند.</p><a class="btn soft sm" href="#/schemas">طراح اسکیما</a></div></div>
        </div>`;
    },
  };

  /* ---------------- بانک خودروها ---------------- */
  const filterUnits = () => {
    let list = V.units;
    if (ui.brand) list = list.filter((u) => V.model.get(u.m).b === ui.brand);
    if (ui.model) list = list.filter((u) => u.m === ui.model);
    if (ui.dim && ui.dimv) list = list.filter((u) => { const d = V.dimVal(u, ui.dim); return d && d.s === ui.dimv; });
    if (ui.gap === 'dims') list = list.filter((u) => V.completeness(u).dims < V.dims.length);
    if (ui.gap === 'attrs') list = list.filter((u) => V.completeness(u).attrs === 0);
    if (ui.gap === 'review') list = list.filter((u) => V.model.get(u.m).rv);
    if (ui.q) { const q = P.norm(ui.q); list = list.filter((u) => P.norm(V.label(u) + ' ' + V.model.get(u.m).en + ' ' + u.en + ' ' + V.brand.get(V.model.get(u.m).b).en).includes(q)); }
    return list;
  };
  P.pages.vehicles = {
    title: 'بانک خودروها', crumb: 'برند، مدل و تیپ، با طبقه‌بندی‌ها و ویژگی‌های فنی', sec: 'vehicles',
    top: () => `<button class="btn ai sm" data-act="ai-fill">${P.icon('spark')} تکمیل ویژگی‌ها با AI</button><a class="btn sm" href="#/import">${P.icon('upload')} ورود فایل</a><button class="btn primary sm" data-act="add-veh" ${P.can('vehicles', 'create') ? '' : 'disabled'}>${P.icon('plus')} خودروی تازه</button>`,
    render() {
      const brands = V.brands.slice().sort((a, b) => a.n.localeCompare(b.n, 'fa'));
      return `<div class="grid g-list">
        <div class="card"><div class="card-h"><h3>برندها</h3><span class="sub">${P.num(V.brands.length)}</span></div>
          <div class="list-pane" id="bl">${`<div class="pick ${!ui.brand ? 'on' : ''}" data-act="brand" data-id="">همه‌ی برندها<span class="cnt">${P.num(V.units.length)}</span></div>` + brands.map((b) => `<div class="pick ${ui.brand === b.id ? 'on' : ''}" data-act="brand" data-id="${b.id}">${esc(b.n)} <span class="xs muted ltr">${esc(b.en)}</span><span class="cnt">${P.num((V.modelsOf.get(b.id) || []).reduce((a, m) => a + (V.unitsOf.get(m.id) || []).length, 0))}</span></div>`).join('')}</div></div>
        <div class="card"><div class="card-h">
            <div class="search" style="width:260px">${P.icon('search', 16)}<input class="inp sm" placeholder="جست‌وجوی برند، مدل یا تیپ" data-input="q" value="${esc(ui.q)}"></div>
            <select class="inp sm" style="width:150px" data-change="dim"><option value="">طبقه‌بندی…</option>${P.opts(V.dims.map((d) => [d.k, d.title]), ui.dim)}</select>
            ${ui.dim ? `<select class="inp sm" style="width:170px" data-change="dimv"><option value="">همه</option>${P.opts(V.dims[V.dimIndex[ui.dim]].values.map((v) => [v.s, v.n]), ui.dimv)}</select>` : ''}
            <select class="inp sm" style="width:190px" data-change="gap">${P.opts([['', 'همه‌ی رکوردها'], ['dims', 'طبقه‌بندی ناقص'], ['attrs', 'بدون ویژگی فنی'], ['review', 'نیازمند بازبینی']], ui.gap)}</select>
          </div><div id="vt"></div></div>
      </div>`;
    },
    mount() { this.table(); },
    table() {
      const list = filterUnits(); const size = 40; const page = Math.min(ui.page, Math.max(1, Math.ceil(list.length / size)));
      const rows = list.slice((page - 1) * size, page * size);
      document.getElementById('vt').innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>خودرو</th>${V.dims.slice(0, 4).map((d) => `<th>${d.title}</th>`).join('')}<th>کامل بودن</th><th></th></tr></thead><tbody>
        ${rows.map((u) => { const m = V.model.get(u.m), c = V.completeness(u); return `<tr class="click" data-act="open-veh" data-id="${u.id}"><td><b>${esc(V.brand.get(m.b).n)} ${esc(m.n)}</b> ${u.n ? `<span class="muted">${esc(u.n)}</span>` : '<span class="tag">بدون تیپ</span>'}<div class="xs muted ltr" style="text-align:right">${esc(V.brand.get(m.b).en)} ${esc(m.en)} ${esc(u.en)}</div></td>
          ${V.dims.slice(0, 4).map((d) => { const v = V.dimVal(u, d.k); return `<td>${v ? esc(v.n) : '<span class="muted">—</span>'}</td>`; }).join('')}
          <td style="width:130px"><div class="prog ${c.total > 70 ? 'ok' : c.total > 40 ? 'warn' : 'err'}"><i style="width:${c.total}%"></i></div><span class="xs muted">${P.fa(c.total)}٪</span></td>
          <td>${m.rv ? `<span class="chip wait" title="${esc(m.rv.empty || m.rv.note)}">بازبینی</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8"><div class="empty">خودرویی با این فیلتر نیست</div></td></tr>'}
      </tbody></table></div>${P.pager(list.length, page, size)}`;
    },
    act: {
      brand: (el) => { ui.brand = el.dataset.id ? +el.dataset.id : null; ui.model = null; ui.page = 1; document.querySelectorAll('#bl .pick').forEach((x) => x.classList.toggle('on', x === el)); P.pages.vehicles.table(); },
      page: (el) => { ui.page = +el.dataset.p; P.pages.vehicles.table(); },
      'open-veh': (el) => P.go('#/vehicles/' + el.dataset.id),
      'ai-fill': () => aiFillDialog(),
      'add-veh': () => P.toast('در نسخه‌ی اصلی: فرم برند، مدل و تیپ تازه با اسلاگ انگلیسی خودکار'),
    },
    input: { q: P.debounce((el) => { ui.q = el.value.trim(); ui.page = 1; P.pages.vehicles.table(); }) },
    change: {
      dim: (el) => { ui.dim = el.value; ui.dimv = ''; P.rerender(); },
      dimv: (el) => { ui.dimv = el.value; ui.page = 1; P.pages.vehicles.table(); },
      gap: (el) => { ui.gap = el.value; ui.page = 1; P.pages.vehicles.table(); },
    },
  };

  function aiFillDialog(scope) {
    const l = P.openLayer('modal', `${P.modalHead('تکمیل ویژگی‌های فنی با هوش مصنوعی', 'فقط پیشنهاد؛ ذخیره پس از تأیید کارشناس')}
      <div class="card-b stack">
        <div class="alert p">AI برای هر خودرو مقدار پیشنهادی، منبع و میزان اطمینان برمی‌گرداند. پیشنهادها در صف «تأیید ویژگی‌ها» می‌مانند و تا تأیید کارشناس داده‌ی خودرو در هیچ سازگاری یا خروجی استفاده نمی‌شوند. AI عدد یا مشخصه‌ای را که منبع معتبر ندارد نمی‌سازد.</div>
        <div class="field"><label>دامنه</label><select class="inp">${P.opts([['sel', scope ? 'همین خودرو' : 'نتیجه‌ی فیلتر فعلی'], ['brand', 'یک برند'], ['all', 'همه‌ی خودروهای ناقص']], 'sel')}</select></div>
        <div class="field"><label>ویژگی‌ها</label><div class="tags">${V.ATTRS.map((a) => `<label class="check tag"><input type="checkbox" ${['fuel', 'transmission', 'cylinders', 'year_from', 'year_to'].includes(a.k) ? 'checked' : ''}> ${a.n}</label>`).join('')}</div></div>
        <div class="field"><label>منابع مجاز</label><div class="tags"><label class="check tag"><input type="checkbox" checked> اسکرپر مشخصات خودرو</label><label class="check tag"><input type="checkbox" checked> دانش مدل AI با ذکر منبع</label><label class="check tag"><input type="checkbox"> فقط فایل‌های ورودی</label></div></div>
      </div><div class="modal-f"><button class="btn primary" data-go>ساخت کار AI</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
    l.querySelector('[data-go]').onclick = () => { l.remove(); P.S.persist.jobs.unshift({ id: P.uid('job'), kind: 'ai-vehicle', n: 'تکمیل ویژگی‌های فنی خودروها', at: P.now(), status: 'queued' }); P.log('ساخت کار AI', 'تکمیل ویژگی‌های فنی خودرو'); P.save(); P.toast('کار AI در صف قرار گرفت (شبیه‌سازی)', 'ok'); };
  }

  /* ---------------- پرونده‌ی خودرو ---------------- */
  const vui = (P.S.ui.vfile = { tab: 'spec' });
  const priceCell = (e, u) => { const sp = P.Price.forUnit(e.price, u); return sp ? P.Price.fmt(sp) : '<span class="muted">تعریف‌نشده</span>'; };
  P.pages.vehicle = {
    title: (p) => { const u = V.unit.get(+p.id); return u ? 'پرونده‌ی ' + V.label(u) : 'خودرو'; },
    crumb: 'همه‌چیز درباره‌ی این خودرو: مشخصات، قطعات، خدمات، پکیج‌ها و قیمت‌ها', sec: 'vehicles',
    top: () => `<a class="btn sm" href="#/vehicles">${P.icon('chev')} بانک خودروها</a>`,
    render(p) {
      const u = V.unit.get(+p.id); if (!u) return '<div class="card"><div class="empty">خودرو پیدا نشد</div></div>';
      const m = V.model.get(u.m), b = V.brand.get(m.b);
      const ent = P.S.persist.ent;
      const match = (k) => ent[k].filter((e) => P.Compat.resolve(e.compat, e).some((x) => x.id === u.id));
      const prods = match('product'), svcs = match('service'), pkgs = match('package');
      const ev = P.Eval.run(u, 'vehicle');
      const tab = vui.tab;
      const siblings = V.unitsOf.get(u.m) || [];
      let body = '';
      if (tab === 'spec') {
        body = `<div class="card-b stack">
          <div><div class="lbl">طبقه‌بندی‌ها <span class="muted xs">(از فایل vehicles-full)</span></div>
            <div class="grid g3 mt-s">${V.dims.map((d) => { const v = V.dimVal(u, d.k); return `<div class="attr-card ${v ? '' : 'empty-v'}"><div class="k">${d.title}</div><div class="v">${v ? esc(v.n) : 'خالی'}</div><div class="src ltr" style="text-align:right">${v ? esc(v.en) : ''}</div></div>`; }).join('')}</div></div>
          <div><div class="row"><div class="lbl">ویژگی‌های فنی</div><span class="sp"></span><button class="btn ai xs" data-act="ai-one">${P.icon('spark', 14)} پیشنهاد AI</button></div>
            <div class="grid g3 mt-s">${V.ATTRS.map((a) => { const v = V.attr(u, a.k); return `<div class="attr-card ${v ? '' : 'empty-v'}"><div class="k">${a.n}${a.unit ? ` (${a.unit})` : ''} <span class="tag" style="font-size:10px">سطح ${a.level === 'model' ? 'مدل' : 'تیپ'}</span></div>
              <div class="row" style="gap:6px">${a.type === 'enum' ? `<select class="inp sm" data-change="attr" data-k="${a.k}" data-lv="${a.level}" ${P.can('vehicles', 'edit') ? '' : 'disabled'}><option value="">خالی</option>${P.opts(a.values.map((x) => [x, x]), v ? v.v : '')}</select>` : `<input class="inp sm ltr" type="number" data-change="attr" data-k="${a.k}" data-lv="${a.level}" value="${v ? esc(v.v) : ''}" placeholder="خالی" ${P.can('vehicles', 'edit') ? '' : 'disabled'}>`}</div>
              <div class="src">${v ? 'از ' + v.from : (a.hint || 'هنوز تکمیل نشده')}</div></div>`; }).join('')}</div>
            <div class="hint mt-s">ویژگی سطح «مدل» روی همه‌ی تیپ‌ها اعمال می‌شود و هر تیپ می‌تواند آن را بازنویسی کند. هر تغییر ریویژن دارد.</div></div>
          ${m.rv ? `<div class="alert warn">این مدل در برگه‌ی بازبینی فایل منبع است: ${esc(m.rv.empty ? 'ستون‌های خالی: ' + m.rv.empty : '')} ${esc(m.rv.note || '')}</div>` : ''}
        </div>`;
      } else {
        const list = tab === 'product' ? prods : tab === 'service' ? svcs : pkgs;
        body = `<div class="card-b tight">${list.slice(0, 80).map((e) => `<div class="entity-row">${P.thumb(e)}<div style="min-width:0"><a href="#/c/${e.kind}/${e.id}"><b>${esc(e.title)}</b></a><div class="xs muted ellipsis">${esc(P.Compat.text(e.compat))}</div></div><span class="sp"></span><span class="small">${priceCell(e, u)}</span>${P.statusChip(e.status)}</div>`).join('') || `<div class="empty">${tab === 'product' ? 'هنوز محصولی برای این خودرو سازگاری ندارد. سازگاری محصولات از استخراج یا پیشنهاد AI می‌آید.' : 'موردی نیست'}</div>`}
          ${list.length > 80 ? `<div class="pager">و ${P.num(list.length - 80)} مورد دیگر</div>` : ''}</div>`;
      }
      return `<div class="card"><div class="vhead"><div class="vimg">${P.icon('car', 38)}</div><div style="min-width:0">
          <div class="crumbs"><a data-act="crumb-brand" data-id="${b.id}">${esc(b.n)}</a>${P.icon('chev', 12)}<span>${esc(m.n)}</span>${u.n ? P.icon('chev', 12) + `<span>${esc(u.n)}</span>` : ''}</div>
          <h2>${esc(V.label(u))}</h2><div class="xs muted ltr" style="text-align:right">${esc(b.en)} ${esc(m.en)} ${esc(u.en)} — <span class="mono">${esc(b.s)}/${esc(m.s)}${u.s ? '/' + esc(u.s) : ''}</span></div></div>
          <span class="sp"></span><div class="col" style="align-items:flex-end"><span class="xs muted">امتیاز کامل بودن</span><b style="font-size:22px">${P.fa(ev.score)}٪</b></div></div>
        ${siblings.length > 1 ? `<div class="card-b" style="padding-top:0"><div class="tags">${siblings.map((s) => `<a class="tag ${s.id === u.id ? 'veh' : ''}" href="#/vehicles/${s.id}">${esc(s.n || 'بدون تیپ')}</a>`).join('')}</div></div>` : ''}
        ${P.tabs([['spec', 'مشخصات'], ['product', 'قطعات و محصولات سازگار', P.num(prods.length)], ['service', 'خدمات قابل ارائه', P.num(svcs.length)], ['package', 'پکیج‌ها', P.num(pkgs.length)]], tab)}
        ${body}</div>`;
    },
    act: {
      tab: (el) => { vui.tab = el.dataset.k; P.rerender(); },
      'ai-one': () => aiFillDialog(true),
      'crumb-brand': (el) => { ui.brand = +el.dataset.id; P.go('#/vehicles'); },
    },
    change: {
      attr: (el) => {
        const u = V.unit.get(+P.params().id); const key = el.dataset.lv === 'model' ? 'm' + u.m : 'u' + u.id;
        const va = P.S.persist.vattrs; va[key] = va[key] || {};
        if (el.value === '') delete va[key][el.dataset.k]; else va[key][el.dataset.k] = el.value;
        P.S.persist.vattrsRev++; P.log('ویرایش ویژگی خودرو', `${V.label(u)}: ${V.attrDef[el.dataset.k].n}`); P.save();
        P.toast(`ذخیره شد؛ روی ${el.dataset.lv === 'model' ? 'همه‌ی تیپ‌های این مدل' : 'همین تیپ'}`, 'ok'); P.rerender();
      },
    },
  };

  P.thumb = (e) => {
    const k = P.E.KINDS[e.kind] || { icon: 'box' };
    const col = e.kind === 'service' ? '#4f39f6' : e.kind === 'package' ? '#be185d' : '#c2410c';
    if (e.media && e.media.length) return `<div class="thumb">${P.art(e.media[0].seed || e.slug, e.media[0].mode, col)}</div>`;
    return `<div class="thumb" style="background:var(--z-100);color:var(--z-400)">${P.icon(k.icon, 20)}</div>`;
  };
  // تصویر نمایشی (جانشین خروجی استودیوی تصویر در پروتوتایپ)
  P.art = (seed, mode, col = '#4f39f6') => {
    let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const pal = ['#4f39f6', '#8b7bff', '#f59e0b', '#10b981', '#ec4899', '#0ea5e9'];
    const a = pal[h % pal.length], b = pal[(h >> 3) % pal.length], r = 18 + (h % 14);
    if (mode === 'real') return `<svg viewBox="0 0 100 100"><defs><linearGradient id="g${h}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e4e4e7"/><stop offset="1" stop-color="#a1a1aa"/></linearGradient></defs><rect x="22" y="${30 - (h % 8)}" width="56" height="${44 + (h % 10)}" rx="${6 + (h % 6)}" fill="url(#g${h})"/><rect x="30" y="40" width="40" height="10" rx="3" fill="${col}" opacity=".85"/><ellipse cx="50" cy="86" rx="30" ry="4" fill="#00000018"/></svg>`;
    return `<svg viewBox="0 0 100 100"><defs><radialGradient id="r${h}" cx=".35" cy=".3"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="${a}"/><stop offset="1" stop-color="${col}"/></radialGradient></defs><ellipse cx="50" cy="86" rx="28" ry="5" fill="#00000014"/><rect x="${50 - r}" y="${48 - r}" width="${r * 2}" height="${r * 2}" rx="${r * .6}" fill="url(#r${h})"/><circle cx="${62 + (h % 10)}" cy="${34 + (h % 12)}" r="${8 + (h % 6)}" fill="${b}" opacity=".9"/><rect x="30" y="${60 + (h % 6)}" width="22" height="8" rx="4" fill="#fff" opacity=".7"/></svg>`;
  };

  /* ---------------- ویژگی‌ها و طبقه‌بندی‌ها ---------------- */
  P.pages.vattrs = {
    title: 'ویژگی‌ها و طبقه‌بندی‌های خودرو', crumb: 'هر ویژگی تازه بدون تغییر پایگاه داده اضافه می‌شود و در سازگاری، قیمت و خروجی قابل استفاده است', sec: 'vehicles',
    top: () => `<button class="btn primary sm" data-act="new-attr" ${P.can('vehicles', 'create') ? '' : 'disabled'}>${P.icon('plus')} ویژگی تازه</button>`,
    render() {
      return `<div class="grid g2">
        <div class="card"><div class="card-h"><h3>طبقه‌بندی‌ها</h3><span class="sub">فهرست کنترل‌شده؛ از فایل خودروها</span></div><div class="card-b tight">
          ${V.dims.map((d) => { const cnt = V.units.filter((u) => V.dimVal(u, d.k)).length; return `<details class="entity-row" style="display:block"><summary class="row" style="cursor:pointer"><b>${d.title}</b><span class="tag ltr">${d.col}</span><span class="sp"></span><span class="xs muted">${P.num(d.values.length)} مقدار، ${P.num(cnt)} خودرو</span></summary>
            <div class="tags mt-s">${d.values.map((v, i) => `<span class="tag" title="${esc(v.en)}">${esc(v.n)} <span class="xs muted">${P.num(V.units.filter((u) => u.d[V.dimIndex[d.k]] === i).length)}</span></span>`).join('')}</div></details>`; }).join('')}
        </div></div>
        <div class="card"><div class="card-h"><h3>ویژگی‌های فنی</h3><span class="sub">تازه در نسخه‌ی ۳</span></div><div class="card-b tight">
          <table class="tbl"><thead><tr><th>ویژگی</th><th>نوع</th><th>سطح</th><th>پر شده</th></tr></thead><tbody>
          ${V.ATTRS.map((a) => `<tr><td><b>${a.n}</b>${a.unit ? ` <span class="xs muted">(${a.unit})</span>` : ''}${a.values ? `<div class="xs muted">${a.values.join('، ')}</div>` : ''}</td><td>${a.type === 'enum' ? 'فهرست' : 'عدد'}</td><td>${a.level === 'model' ? 'مدل' : 'تیپ'}</td><td>${P.num(V.units.filter((u) => V.attr(u, a.k)).length)}</td></tr>`).join('')}
          </tbody></table></div>
          <div class="card-b"><div class="alert">ویژگی‌ها ارث‌بری دارند: برند ← مدل ← تیپ. مقدار هر سطح، سطح پایین‌تر را پر می‌کند مگر آن‌که تیپ مقدار خودش را داشته باشد.</div></div></div>
      </div>`;
    },
    act: { 'new-attr': () => P.prompt('نام ویژگی تازه', '', (v) => { V.ATTRS.push({ k: 'x' + V.ATTRS.length, n: v, type: 'enum', level: 'trim', values: ['دارد', 'ندارد'] }); V.attrDef['x' + (V.ATTRS.length - 1)] = V.ATTRS[V.ATTRS.length - 1]; P.toast('ویژگی اضافه شد (فقط در این نشست)', 'ok'); P.rerender(); }, 'مثلاً «سیستم ترمز ABS» یا «نوع چراغ»') },
  };

  /* ---------------- مجموعه‌های خودرو ---------------- */
  P.pages.vsets = {
    title: 'مجموعه‌های خودرو', crumb: 'شرط‌های سازگاری ذخیره‌شده برای استفاده‌ی دوباره در محصول، خدمت و پکیج', sec: 'vehicles',
    top: () => `<button class="btn primary sm" data-act="new-set">${P.icon('plus')} مجموعه‌ی تازه</button>`,
    render() {
      return `<div class="grid g3">${P.S.persist.vsets.map((s) => { const n = P.Compat.resolve(s.spec).length; return `<div class="card"><div class="card-h"><h3>${esc(s.n)}</h3><span class="sp"></span><span class="chip ${n ? 'veh' : 'err'}">${P.num(n)} خودرو</span></div>
        <div class="card-b"><div class="small">${esc(P.Compat.text(s.spec))}</div><div class="hint mt-s">${esc(s.d || '')}</div>
        ${!n ? '<div class="alert warn mt-s">هیچ خودرویی با این شرط نیست؛ احتمالاً ویژگی موردنیاز هنوز در بانک خودروها تکمیل نشده.</div>' : ''}
        <div class="btns mt"><button class="btn sm" data-act="edit-set" data-id="${s.id}">${P.icon('edit', 15)} ویرایش شرط</button></div></div></div>`; }).join('')}</div>`;
    },
    act: {
      'new-set': () => P.prompt('نام مجموعه', '', (v) => { const s = { id: P.uid('vs'), n: v, d: '', spec: { mode: 'rules', groups: [[]], exclude: [] } }; P.S.persist.vsets.push(s); P.save(); P.compatEditor(s.spec, () => { P.save(); P.rerender(); }); }),
      'edit-set': (el) => { const s = P.S.persist.vsets.find((x) => x.id === el.dataset.id); P.compatEditor(s.spec, (spec) => { s.spec = spec; P.save(); P.rerender(); }); },
    },
  };
})();
