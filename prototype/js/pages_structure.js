/* ساختار: گروه‌های کسب‌وکاری و دسته‌ها (درخت کشیدنی)، روابط، کتابخانه‌ی قیمت‌گذاری، استودیوی تصویر */
(function () {
  const P = window.P, V = P.V, esc = P.esc, E = P.E;
  const T = () => P.S.persist.taxonomy;

  /* ---------------- درخت دسته‌ها ---------------- */
  const tui = (P.S.ui.tax = { tree: 'svc', sel: null, open: {} });
  const childCount = (id) => {
    const ent = P.S.persist.ent;
    const t = T().find((x) => x.id === id);
    if (!t) return 0;
    if (t.k === 'category') return ent.service.filter((e) => e.cat === id).length;
    if (t.k === 'pcat') return ent.product.filter((e) => e.cat === id).length;
    if (t.k === 'group') return ent.service.filter((e) => { const c = T().find((x) => x.id === e.cat); return c && c.p === id; }).length + ent.package.filter((e) => e.group === id).length;
    return T().filter((x) => x.p === id).length;
  };
  const treeHtml = (pid, kinds) => T().filter((t) => t.p === pid && kinds.includes(t.k)).sort(P.by('ord')).map((t) => {
    const kids = T().filter((x) => x.p === t.id && kinds.includes(x.k));
    const open = tui.open[t.id] !== false;
    return `<div><div class="node ${tui.sel === t.id ? 'on' : ''}" draggable="${P.can('taxonomy', 'edit')}" data-tid="${t.id}" data-act="tsel" data-id="${t.id}">
      <span class="tw" data-act="ttog" data-id="${t.id}">${kids.length ? P.icon(open ? 'chevd' : 'chev', 13) : ''}</span><span class="grip">${P.icon('grip', 13)}</span>
      <span>${esc(t.n)}</span><span class="xs muted ltr">${esc(t.s)}</span><span class="cnt">${P.num(childCount(t.id))}</span></div>
      ${kids.length && open ? `<div class="kids">${treeHtml(t.id, kinds)}</div>` : ''}</div>`;
  }).join('');
  P.pages.taxonomy = {
    title: 'گروه‌های کسب‌وکاری و دسته‌ها', crumb: 'برای جابه‌جایی، هر شاخه را بکشید و روی شاخه‌ی دیگر رها کنید؛ هر تغییر نسخه دارد', sec: 'taxonomy',
    top: () => `<button class="btn ai sm" data-act="tai">${P.icon('spark')} پیشنهاد AI</button><button class="btn primary sm" data-act="tadd" ${P.can('taxonomy', 'create') ? '' : 'disabled'}>${P.icon('plus')} ${tui.tree === 'svc' ? 'گروه کسب‌وکاری تازه' : tui.tree === 'prd' ? 'گروه کالای تازه' : 'نوع فروشنده‌ی تازه'}</button>`,
    render() {
      const kinds = tui.tree === 'svc' ? ['group', 'category'] : tui.tree === 'prd' ? ['pgroup', 'pcat'] : ['seller'];
      const t = T().find((x) => x.id === tui.sel);
      return `<div class="row mb"><div class="seg">${[['svc', 'گروه‌های کسب‌وکاری و زیردسته‌ها'], ['prd', 'درخت کالا'], ['seller', 'انواع فروشنده']].map(([k, n]) => `<button class="${tui.tree === k ? 'on' : ''}" data-act="tree" data-k="${k}">${n}</button>`).join('')}</div></div>
        <div class="grid g-side"><div class="card"><div class="card-h"><h3>${tui.tree === 'svc' ? 'گروه‌ها و زیردسته‌ها' : tui.tree === 'prd' ? 'گروه‌ها و دسته‌های کالا' : 'انواع فروشنده'}</h3><span class="sub">از معماری اطلاعات ۳.۸؛ کاملاً قابل تغییر</span></div>
          <div class="card-b tree" id="tree">${treeHtml(tui.tree === 'seller' ? 'G09' : null, kinds) || treeHtml(null, kinds)}</div></div>
          <div class="card" style="position:sticky;top:80px">${t ? this.side(t) : '<div class="empty">یک شاخه را انتخاب کنید</div>'}</div></div>`;
    },
    side(t) {
      const kids = T().filter((x) => x.p === t.id);
      const svcs = t.k === 'category' ? E.list('service').filter((e) => e.cat === t.id) : [];
      const pkgs = t.k === 'group' ? E.list('package').filter((e) => e.group === t.id) : [];
      const rels = P.S.persist.relations.filter((r) => r.a === t.id || r.b === t.id);
      const ed = P.can('taxonomy', 'edit');
      return `<div class="card-h"><h3>${esc(t.n)}</h3><span class="tag">${{ group: 'گروه کسب‌وکاری', category: 'زیردسته', pgroup: 'گروه کالا', pcat: 'دسته‌ی کالا', seller: 'نوع فروشنده' }[t.k]}</span></div>
        <div class="card-b stack">
          <div class="field"><label>نام</label><input class="inp" data-change="tname" value="${esc(t.n)}" ${ed ? '' : 'disabled'}></div>
          <div class="field"><label>اسلاگ</label><input class="inp ltr mono" data-change="tslug" value="${esc(t.s)}" ${ed ? '' : 'disabled'}></div>
          <div class="field"><label>نام‌های دیگر (برای جست‌وجو و تطبیق)</label><input class="inp" data-change="tal" value="${esc((t.al || []).join('، '))}" ${ed ? '' : 'disabled'}></div>
          ${t.k === 'group' || t.k === 'pgroup' ? `<button class="btn sm" data-act="tchild" ${ed ? '' : 'disabled'}>${P.icon('plus', 14)} زیرشاخه‌ی تازه</button>` : ''}
          ${kids.length ? `<div><div class="lbl">زیرشاخه‌ها</div><div class="tags mt-s">${kids.map((k) => `<span class="tag">${esc(k.n)}</span>`).join('')}</div></div>` : ''}
          ${svcs.length ? `<div><div class="lbl">خدمات این زیردسته (${P.num(svcs.length)})</div><div class="tags mt-s">${svcs.map((e) => `<a class="tag p" href="#/c/service/${e.id}">${esc(e.title)}</a>`).join('')}</div></div>` : ''}
          ${pkgs.length ? `<div><div class="lbl">پکیج‌های این گروه (${P.num(pkgs.length)})</div><div class="tags mt-s">${pkgs.map((e) => `<a class="tag pkg" href="#/c/package/${e.id}">${esc(e.title)}</a>`).join('')}</div></div>` : ''}
          ${rels.length ? `<div><div class="lbl">روابط (${P.num(rels.length)})</div><div class="tags mt-s">${rels.slice(0, 20).map((r) => { const o = T().find((x) => x.id === (r.a === t.id ? r.b : r.a)); return o ? `<span class="tag">${esc((P.REL_TYPES.find((x) => x[0] === r.t) || [0, r.t])[1])}: ${esc(o.n)}</span>` : ''; }).join('')}</div><a class="btn ghost xs mt-s" href="#/relations">مدیریت روابط</a></div>` : ''}
          <button class="btn danger sm" data-act="tdel" ${P.can('taxonomy', 'delete') ? '' : 'disabled'}>${P.icon('trash', 14)} حذف</button>
          <div class="hint">جابه‌جایی یا حذف، ارجاع خدمات و پکیج‌ها را نمی‌شکند: پیش از اعمال، فهرست رکوردهای متأثر نشان داده می‌شود و همه‌چیز ریویژن دارد.</div>
        </div>`;
    },
    mount() {
      const tree = document.getElementById('tree'); let dragId = null;
      tree.addEventListener('dragstart', (e) => { const n = e.target.closest('.node'); if (n) { dragId = n.dataset.tid; e.dataTransfer.setData('text/plain', dragId); } });
      tree.addEventListener('dragover', (e) => { const n = e.target.closest('.node'); if (n && dragId) { e.preventDefault(); tree.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); n.classList.add('drop'); } });
      tree.addEventListener('drop', (e) => {
        e.preventDefault(); const n = e.target.closest('.node'); if (!n || !dragId || n.dataset.tid === dragId) return;
        const src = T().find((x) => x.id === dragId), dst = T().find((x) => x.id === n.dataset.tid);
        const parentKind = { category: 'group', pcat: 'pgroup' }[src.k];
        if (parentKind && dst.k === parentKind) { const from = T().find((x) => x.id === src.p); src.p = dst.id; P.log('جابه‌جایی دسته', `${src.n}: ${from ? from.n : ''} ← ${dst.n}`); P.toast(`«${src.n}» به «${dst.n}» منتقل شد`, 'ok'); }
        else if (dst.k === src.k) { src.p = dst.p; const sib = T().filter((x) => x.p === dst.p && x.k === dst.k).sort(P.by('ord')); sib.splice(sib.indexOf(src), 1); sib.splice(sib.indexOf(dst), 0, src); sib.forEach((x, i) => (x.ord = i)); P.log('تغییر ترتیب', src.n); }
        else { P.toast('این جابه‌جایی مجاز نیست', 'err'); return; }
        P.save(); dragId = null; P.rerender();
      });
    },
    act: {
      tree: (el) => { tui.tree = el.dataset.k; tui.sel = null; P.rerender(); },
      tsel: (el, ev) => { if (ev.target.closest('[data-act=ttog]')) return; tui.sel = el.dataset.id; P.rerender(); },
      ttog: (el) => { tui.open[el.dataset.id] = tui.open[el.dataset.id] === false; P.rerender(); },
      tadd: () => P.prompt('نام شاخه‌ی تازه', '', (n) => { const k = tui.tree === 'svc' ? 'group' : tui.tree === 'prd' ? 'pgroup' : 'seller'; const id = P.uid(k); T().push({ id, k, n, s: '', p: k === 'seller' ? 'G09' : null, al: [], ord: 999 }); tui.sel = id; P.log('ساخت شاخه', n); P.save(); P.rerender(); }),
      tchild: () => { const t = T().find((x) => x.id === tui.sel); P.prompt('نام زیرشاخه', '', (n) => { const k = t.k === 'group' ? 'category' : 'pcat'; const id = P.uid(k); T().push({ id, k, n, s: '', p: t.id, al: [], ord: 999 }); tui.sel = id; P.log('ساخت زیرشاخه', n); P.save(); P.rerender(); }); },
      tdel: () => { const t = T().find((x) => x.id === tui.sel); const n = childCount(t.id); P.confirm(`«${esc(t.n)}» حذف شود؟ ${n ? `<div class="alert warn mt-s">${P.fa(n)} رکورد به آن وصل است و بی‌دسته می‌شود (قابل بازگردانی).</div>` : ''}`, () => { P.S.persist.taxonomy = T().filter((x) => x.id !== t.id); P.log('حذف شاخه', t.n); tui.sel = null; P.save(); P.rerender(); }, 'حذف'); },
      tai: () => P.toast('در نسخه‌ی اصلی: AI زیردسته‌ی مناسب برای خدمات بی‌دسته، نام‌های دیگر و ادغام شاخه‌های تکراری را پیشنهاد می‌دهد'),
    },
    change: {
      tname: (el) => { const t = T().find((x) => x.id === tui.sel); t.n = el.value; P.log('تغییر نام شاخه', t.n); P.save(); P.rerender(); },
      tslug: (el) => { const t = T().find((x) => x.id === tui.sel); t.s = el.value; P.save(); },
      tal: (el) => { const t = T().find((x) => x.id === tui.sel); t.al = el.value.split(/[،,]/).map((x) => x.trim()).filter(Boolean); P.save(); },
    },
  };

  /* ---------------- روابط ---------------- */
  const rui = (P.S.ui.rel = { t: '' });
  P.pages.relations = {
    title: 'روابط موجودیت‌ها', crumb: 'زیردسته‌ی خدمات ↔ دسته‌ی کالا ↔ نوع فروشنده؛ پایه‌ی پیشنهاد اجزای پکیج و کالای جانبی', sec: 'taxonomy',
    top: () => `<button class="btn primary sm" data-act="radd" ${P.can('taxonomy', 'edit') ? '' : 'disabled'}>${P.icon('plus')} رابطه‌ی تازه</button>`,
    render() {
      const R = P.S.persist.relations.filter((r) => !rui.t || r.t === rui.t);
      const name = (id) => { const t = T().find((x) => x.id === id); return t ? t.n : id; };
      return `<div class="card"><div class="card-h"><div class="seg"><button class="${!rui.t ? 'on' : ''}" data-act="rt" data-k="">همه</button>${P.REL_TYPES.filter(([k]) => P.S.persist.relations.some((r) => r.t === k)).map(([k, n]) => `<button class="${rui.t === k ? 'on' : ''}" data-act="rt" data-k="${k}">${n} <span class="xs muted">${P.num(P.S.persist.relations.filter((r) => r.t === k).length)}</span></button>`).join('')}</div></div>
        <div class="tbl-wrap" style="max-height:640px"><table class="tbl"><thead><tr><th>از</th><th>نوع رابطه</th><th>به</th><th></th></tr></thead><tbody>
        ${R.slice(0, 300).map((r) => `<tr><td>${esc(name(r.a))}</td><td><span class="tag p">${esc((P.REL_TYPES.find((x) => x[0] === r.t) || [0, r.t])[1])}</span></td><td>${esc(name(r.b))}</td><td><button class="btn ghost xs icon" data-act="rdel" data-id="${r.id}" ${P.can('taxonomy', 'edit') ? '' : 'disabled'}>${P.icon('trash', 13)}</button></td></tr>`).join('')}
        </tbody></table></div>${R.length > 300 ? `<div class="pager">${P.num(R.length - 300)} رابطه‌ی دیگر</div>` : ''}</div>`;
    },
    act: {
      rt: (el) => { rui.t = el.dataset.k; P.rerender(); },
      rdel: (el) => { P.S.persist.relations = P.S.persist.relations.filter((r) => r.id !== el.dataset.id); P.log('حذف رابطه', ''); P.save(); P.rerender(); },
      radd: () => {
        const opts = (kinds) => T().filter((t) => kinds.includes(t.k)).map((t) => [t.id, t.n]);
        const l = P.openLayer('modal', `${P.modalHead('رابطه‌ی تازه')}<div class="card-b form-grid">
          <div class="field full"><label>از</label><select class="inp" id="ra">${P.opts(opts(['category', 'group', 'seller', 'pgroup']))}</select></div>
          <div class="field full"><label>نوع</label><select class="inp" id="rt">${P.opts(P.REL_TYPES)}</select></div>
          <div class="field full"><label>به</label><select class="inp" id="rb">${P.opts(opts(['pcat', 'pgroup', 'category']))}</select></div></div>
          <div class="modal-f"><button class="btn primary" data-ok>افزودن</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
        l.querySelector('[data-ok]').onclick = () => { P.S.persist.relations.unshift({ id: P.uid('L'), a: l.querySelector('#ra').value, b: l.querySelector('#rb').value, t: l.querySelector('#rt').value }); l.remove(); P.log('افزودن رابطه', ''); P.save(); P.rerender(); };
      },
    },
  };

  /* ---------------- کتابخانه‌ی قیمت‌گذاری ---------------- */
  P.pages.pricing = {
    title: 'قیمت‌گذاری', crumb: 'مدل‌های قیمت، متغیرهای وابسته به خودرو و پوشش قیمت در کاتالوگ؛ واحد پول: تومان', sec: 'pricing',
    top: () => `<button class="btn primary sm" data-act="vadd" ${P.can('pricing', 'create') ? '' : 'disabled'}>${P.icon('plus')} متغیر قیمت تازه</button>`,
    render() {
      const ent = P.S.persist.ent;
      const all = ['product', 'service', 'package'].flatMap((k) => ent[k]);
      const cnt = {}; all.forEach((e) => { const t = e.price && e.price.axis ? 'axis' : e.price && e.price.base ? e.price.base.type : 'none'; cnt[t] = (cnt[t] || 0) + 1; });
      return `<div class="grid g-side"><div class="stack">
        <div class="card"><div class="card-h"><h3>مدل‌های قیمت</h3><span class="sub">هر مدل برای محصول، خدمت و پکیج قابل استفاده است و در هر خانه‌ی جدول متغیر هم می‌نشیند</span></div>
          <div class="card-b"><div class="grid g3">${P.Price.TYPES.map((t) => `<div class="ptype"><div class="row"><b>${t.n}</b><span class="sp"></span><span class="tag">${P.num(cnt[t.k] || 0)}</span></div><span>${t.d}</span><div class="xs muted mt-s">فیلدها: ${t.f.map((f) => f[1]).join('، ') || '—'}</div></div>`).join('')}</div></div></div>
        <div class="card"><div class="card-h"><h3>ساختار کامل یک قیمت</h3></div><div class="card-b small">
          <ol style="margin:0;padding-inline-start:18px;line-height:2.1">
            <li><b>مدل پایه</b>: یکی از مدل‌های بالا با مقدارهایش.</li>
            <li><b>وابستگی به متغیر</b> (اختیاری): جدول قیمت بر اساس یک متغیر خودرو یا فهرست دستی؛ هر خانه مدل خودش را دارد و ردیف «پیش‌فرض» بقیه را پوشش می‌دهد.</li>
            <li><b>قواعد عرضه</b>: آیا کسب‌وکار قیمت را تعیین می‌کند، حداکثر تخفیف، مجاز بودن VIP و «فقط هزینه‌ی ویزیت».</li>
            <li><b>دوره‌ی اعتبار و اطمینان</b>: مثلاً «۱۴۰۵ نیمه‌ی اول»، اطمینان کم.</li>
            <li><b>در پکیج</b>: اجرت + کالاهای انتخابی × تعداد، یا مجموع اجزا با تخفیف، یا قیمت یکجا.</li>
          </ol><div class="hint mt-s">اسکیمای خروجی تعیین می‌کند کدام بخش از این ساختار و با چه نام‌هایی در فایل نهایی بیاید.</div></div></div>
      </div>
      <div class="card"><div class="card-h"><h3>متغیرهای قیمت</h3><span class="sub">${P.num(P.S.persist.priceVars.length)}</span></div><div class="card-b tight">
        ${P.S.persist.priceVars.map((v, i) => { const vals = P.Price.varValues(v); return `<div class="entity-row" style="display:block"><div class="row"><b>${esc(v.n)}</b><span class="tag ltr">${esc(v.k)}</span><span class="sp"></span><span class="xs muted">${v.src.t === 'dim' ? 'طبقه‌بندی: ' + V.dims[V.dimIndex[v.src.k]].title : v.src.t === 'attr' ? 'ویژگی فنی: ' + V.attrDef[v.src.k].n : 'فهرست دستی'}</span></div>
          <div class="tags mt-s">${vals.slice(0, 10).map((x) => `<span class="tag">${esc(x.n)}</span>`).join('')}${vals.length > 10 ? `<span class="tag">+${P.fa(vals.length - 10)}</span>` : ''}</div>${v.note ? `<div class="hint">${esc(v.note)}</div>` : ''}</div>`; }).join('')}
      </div></div></div>`;
    },
    act: { vadd: () => P.prompt('نام متغیر تازه', '', (n) => { P.S.persist.priceVars.push({ k: 'var-' + P.S.persist.priceVars.length, n, src: { t: 'list', values: ['مقدار ۱', 'مقدار ۲'] } }); P.save(); P.rerender(); }, 'مثلاً «نوع کارشناسی» یا «حجم روغن»') },
  };

  /* ---------------- استودیوی تصویر ---------------- */
  P.MEDIA_MODES = [
    ['3d', 'آیکون سه‌بعدی Clay', 'صحنه از المان‌های کتابخانه‌ی استودیو؛ رندر قطعی و یکدست (پیش‌فرض خدمات و پکیج‌ها)'],
    ['real', 'تصویر واقع‌گرا', 'تولید تصویر محصول واقعی از عنوان، مشخصات و تصویر منبع (پیش‌فرض محصولات)'],
    ['fantasy', 'تصویر فانتزی / خلاقانه', 'بازآفرینی رندر سه‌بعدی با مدل تصویر و پروفایل هویت بصری'],
  ];
  P.mediaDialog = ({ kind, ids, onDone }) => {
    const def = kind === 'product' ? 'real' : '3d';
    const first = E.get(kind, ids[0]);
    const l = P.openLayer('modal', `${P.modalHead('تولید تصویر با استودیوی تصویر مگا', ids.length > 1 ? `${P.fa(ids.length)} رکورد` : first ? first.title : '')}
      <div class="card-b stack">
        <div class="grid g3">${P.MEDIA_MODES.map(([k, n, d]) => `<label class="ptype ${k === def ? 'on' : ''}"><input type="radio" name="mm" value="${k}" ${k === def ? 'checked' : ''} hidden><b>${n}</b><span>${d}</span></label>`).join('')}</div>
        <div class="form-grid"><div class="field"><label>پروفایل هویت بصری (Harness)</label><select class="inp">${P.opts([['megacars', 'مگا کارز — Soft Clay ۷۰/۲۰/۱۰'], ['product-real', 'محصول واقعی — پس‌زمینه‌ی سفید'], ['campaign', 'کمپین']], 'megacars')}</select></div>
          <div class="field"><label>تعداد</label><select class="inp">${P.opts([[1, '۱'], [2, '۲'], [4, '۴']], kind === 'product' ? 2 : 1)}</select></div>
          <div class="field full"><label>پرامپت (خودکار از عنوان و توضیح؛ قابل ویرایش)</label><textarea class="inp">${esc(first ? `${first.title}. ${(first.fields.short || '').slice(0, 160)}` : '')}</textarea></div></div>
        ${first && kind !== 'product' ? `<div class="alert p">المان‌های پیشنهادی استودیو برای این عنوان: طرح آماده‌ی «${esc(first.title)}» در کاتالوگ استودیوی آیکون (catalog.preset) + المان‌های گروه. ایجنت می‌تواند از راه MCP صحنه را بچیند و رندر بگیرد.</div>` : ''}
        <div class="hint">تصاویر تولیدی با منبع، پرامپت، پروفایل و هش ثبت می‌شوند و تا تأیید طراح «پیشنهاد» می‌مانند. سپس حذف پس‌زمینه و ترازبندی ۱۲۸۰×۱۲۸۰ مثل نسخه‌ی ۲ اعمال می‌شود.</div>
      </div><div class="modal-f"><button class="btn primary" data-ok>${P.icon('cube', 15)} تولید</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
    l.querySelectorAll('.ptype').forEach((x) => x.addEventListener('click', () => { l.querySelectorAll('.ptype').forEach((y) => y.classList.remove('on')); x.classList.add('on'); x.querySelector('input').checked = true; }));
    l.querySelector('[data-ok]').onclick = () => {
      const mode = l.querySelector('input[name=mm]:checked').value; l.remove();
      const made = [];
      ids.forEach((id) => {
        const e = E.get(kind, id); if (!e) return;
        const m = { id: P.uid('img'), mode, seed: e.slug + Date.now() % 997, by: 'استودیوی تصویر', at: P.now(), status: 'proposed' };
        made.push(m);
        P.S.persist.jobs.unshift({ id: P.uid('job'), kind: 'media', n: `تصویر ${P.MEDIA_MODES.find((x) => x[0] === mode)[1]} برای ${e.title}`, at: P.now(), status: 'done', mode, ent: e.kind + ':' + e.id, seed: m.seed });
        if (!onDone) { e.media = [...(e.media || []), m]; E.save(e, 'تولید تصویر'); }
      });
      P.save(); if (onDone) onDone(made);
      P.toast(`${P.fa(made.length)} تصویر ساخته شد (نمایشی)`, 'ok');
    };
  };
  P.pages.media = {
    title: 'استودیوی تصویر', crumb: 'یکپارچه با استودیوی آیکون مگا ۳.۰ (سه‌بعدی، MCP و تولید تصویر AI)', sec: 'media',
    render() {
      const jobs = P.S.persist.jobs.filter((j) => j.kind === 'media');
      const need = ['service', 'package', 'product'].map((k) => [k, E.list(k).filter((e) => !(e.media || []).length).length]);
      return `<div class="grid g4">${need.map(([k, n]) => P.stat(E.KINDS[k].icon, P.num(n), `${E.KINDS[k].pl} بدون تصویر`, k === 'product' ? 'prd' : k === 'package' ? 'pkg' : '')).join('')}${P.stat('cube', P.num(jobs.length), 'تصویر تولیدشده در این نشست')}</div>
        <div class="grid g-side mt"><div class="card"><div class="card-h"><h3>تولیدهای اخیر</h3><span class="sp"></span><button class="btn sm" data-act="gen-missing" data-k="service">${P.icon('cube', 15)} تولید آیکون برای خدمات بی‌تصویر</button></div>
          <div class="card-b">${jobs.length ? `<div class="media-grid">${jobs.slice(0, 40).map((j) => `<div class="media"><div class="pic">${P.art(j.seed, j.mode)}</div><div class="meta"><div class="ellipsis small">${esc(j.n)}</div><div class="xs muted">${P.jtime(j.at)}</div></div></div>`).join('')}</div>` : '<div class="empty">هنوز تصویری در این نشست ساخته نشده. از ویرایشگر هر رکورد یا دکمه‌ی بالا شروع کنید.</div>'}</div></div>
          <div class="card"><div class="card-h"><h3>نحوه‌ی اتصال</h3></div><div class="card-b small stack">
            <div class="kv"><dt>سرویس</dt><dd>استودیوی مگا ۳.۰ (Node.js) کنار استودیوی کاتالوگ</dd><dt>ارتباط</dt><dd>HTTP و MCP با توکن محلی</dd><dt>ابزارها</dt><dd class="ltr">studio_command, studio_ai, studio_assets</dd><dt>حالت‌ها</dt><dd>رندر سه‌بعدی، تصویر AI از رندر و رفرنس</dd></div>
            <div class="alert">کاتالوگ برای هر رکورد «سفارش تصویر» می‌سازد: نوع، عنوان، توضیح، طرح آماده‌ی مرتبط و پروفایل. استودیو صحنه را می‌چیند یا تصویر AI می‌سازد و فایل را با شناسه‌ی سفارش برمی‌گرداند.</div>
            <div class="alert warn">رندر سه‌بعدی به مرورگر باز استودیو نیاز دارد (WebGL). روی سرور، یک مرورگر بی‌سر (headless) این کار را انجام می‌دهد.</div>
            ${P.MEDIA_MODES.map(([k, n, d]) => `<div><b>${n}</b><div class="hint">${d}</div></div>`).join('')}
          </div></div></div>`;
    },
    act: { 'gen-missing': (el) => { const k = el.dataset.k; P.mediaDialog({ kind: k, ids: E.list(k).filter((e) => !(e.media || []).length).slice(0, 12).map((e) => e.id) }); } },
  };
})();
