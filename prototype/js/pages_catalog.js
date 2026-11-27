/* کاتالوگ: فهرست و ویرایشگر یکسان برای محصول، خدمت و پکیج؛ صف بازبینی */
(function () {
  const P = window.P, V = P.V, esc = P.esc, E = P.E;
  const LU = (P.S.ui.list = {});
  const lui = (k) => (LU[k] = LU[k] || { q: '', status: '', group: '', page: 1, sel: new Set() });
  const taxName = (id) => { const t = P.S.persist.taxonomy.find((x) => x.id === id); return t ? t.n : ''; };
  const groupOf = (e) => { if (e.group) return e.group; const t = P.S.persist.taxonomy.find((x) => x.id === e.cat); return t ? (t.k === 'category' ? t.p : t.p) : ''; };

  P.pages.dashboard.act = { go: (el) => { const k = el.dataset.h.split('/').pop(); lui(k).status = el.dataset.s || ''; lui(k).page = 1; P.go(el.dataset.h); } };

  /* ---------------- فهرست ---------------- */
  const filtered = (k) => {
    const u = lui(k);
    let list = E.list(k);
    if (u.status) list = list.filter((e) => e.status === u.status);
    if (u.group) list = list.filter((e) => groupOf(e) === u.group || e.cat === u.group);
    if (u.q) { const q = P.norm(u.q); list = list.filter((e) => P.norm(e.title + ' ' + e.slug).includes(q)); }
    return list;
  };
  P.pages.list = {
    title: (p) => E.KINDS[p.kind].pl, sec: (p) => p.kind,
    crumb: (p) => ({ product: 'قطعات و کالاها؛ سازگاری از استخراج، پیشنهاد و قاعده', service: 'خدمات قابل رزرو؛ زیر گروه‌های کسب‌وکاری', package: 'ترکیب خدمات و کالاها با قیمت و سازگاری محاسبه‌شده' }[p.kind]),
    top: (p) => `<a class="btn sm" href="#/import">${P.icon('upload')} ورود</a><button class="btn ai sm" data-act="ai-new">${P.icon('spark')} ساخت با AI</button><button class="btn primary sm" data-act="new" ${P.can(p.kind, 'create') ? '' : 'disabled'}>${P.icon('plus')} ${E.KINDS[p.kind].n} تازه</button>`,
    render(p) {
      const k = p.kind, u = lui(k), list = E.list(k);
      const groups = k === 'product' ? P.S.persist.taxonomy.filter((t) => t.k === 'pgroup') : P.S.persist.taxonomy.filter((t) => t.k === 'group');
      return `<div class="card"><div class="card-h">
          <div class="search" style="width:260px">${P.icon('search', 16)}<input class="inp sm" placeholder="جست‌وجو در عنوان و اسلاگ" data-input="q" value="${esc(u.q)}"></div>
          <div class="seg">${[['', 'همه', list.length], ...P.STATUSES.map(([s, n]) => [s, n, list.filter((e) => e.status === s).length])].map(([s, n, c]) => `<button class="${u.status === s ? 'on' : ''}" data-act="st" data-s="${s}">${n} <span class="xs muted">${P.num(c)}</span></button>`).join('')}</div>
          <select class="inp sm" style="width:220px" data-change="grp"><option value="">${k === 'product' ? 'همه‌ی گروه‌های کالا' : 'همه‌ی گروه‌های کسب‌وکاری'}</option>${P.opts(groups.map((g) => [g.id, g.n]), u.group)}</select>
        </div>
        <div class="card-h" id="bulk" style="display:none;background:var(--primary-50)"></div>
        <div id="lt"></div></div>`;
    },
    mount(v, p) { this.draw(p.kind); },
    draw(k) {
      const u = lui(k), list = filtered(k), size = 30;
      const page = Math.min(u.page, Math.max(1, Math.ceil(list.length / size)));
      const rows = list.slice((page - 1) * size, page * size);
      document.getElementById('lt').innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:30px"><input type="checkbox" data-change="selall"></th><th>عنوان</th><th>${k === 'product' ? 'دسته‌ی کالا' : k === 'package' ? 'گروه / نوع' : 'زیردسته'}</th><th>سازگاری</th><th>قیمت</th><th>ارزیابی</th><th>وضعیت</th></tr></thead><tbody>
        ${rows.map((e) => { const ev = P.Eval.run(e, k); const n = P.Compat.resolve(e.compat, e).length; return `<tr class="click ${u.sel.has(e.id) ? 'sel' : ''}" data-act="open" data-id="${e.id}">
          <td data-act="noop"><input type="checkbox" data-change="sel" data-id="${e.id}" ${u.sel.has(e.id) ? 'checked' : ''}></td>
          <td><div class="row">${P.thumb(e)}<div style="min-width:0"><b>${esc(e.title)}</b><div class="xs muted ltr" style="text-align:right">${esc(e.slug)}</div></div></div></td>
          <td class="small">${k === 'package' ? `${esc((P.S.persist.taxonomy.find((t) => t.id === e.group) || {}).n || '')}<div class="xs muted">${e.fields.pkind === 'mix' ? 'خدمت و کالا' : 'چند خدمت'}، ${P.fa(e.components.length)} جزء</div>` : esc(taxName(e.cat) || '—')}</td>
          <td class="small"><span class="chip ${n ? 'veh' : 'err'}">${P.num(n)}</span> <span class="xs muted">${esc(P.Compat.text(e.compat)).slice(0, 40)}</span></td>
          <td class="small">${esc(P.Price.text(e.price))}</td>
          <td style="width:110px"><div class="prog ${ev.blocked ? 'err' : ev.score >= 80 ? 'ok' : 'warn'}"><i style="width:${ev.score}%"></i></div><span class="xs muted">${P.fa(ev.score)}</span></td>
          <td>${P.statusChip(e.status)}</td></tr>`; }).join('') || '<tr><td colspan="7"><div class="empty">موردی نیست</div></td></tr>'}
      </tbody></table></div>${P.pager(list.length, page, size)}`;
      const b = document.getElementById('bulk');
      b.style.display = u.sel.size ? 'flex' : 'none';
      b.innerHTML = `<b>${P.num(u.sel.size)} مورد انتخاب شده</b><span class="sp"></span>
        <select class="inp sm" style="width:170px" data-change="bulkst"><option value="">تغییر وضعیت…</option>${P.opts(P.STATUSES.map(([s, n]) => [s, n]))}</select>
        <button class="btn sm" data-act="bulk-compat">${P.icon('car', 15)} سازگاری گروهی</button><button class="btn sm" data-act="bulk-eval">${P.icon('shield', 15)} ارزیابی</button>
        <button class="btn ai sm" data-act="bulk-ai">${P.icon('spark', 15)} AI گروهی</button><button class="btn sm" data-act="bulk-media">${P.icon('cube', 15)} تولید تصویر</button><button class="btn ghost sm" data-act="unsel">لغو</button>`;
    },
    act: {
      noop: () => {},
      open: (el, ev) => { if (ev.target.closest('input')) return; P.go(`#/c/${P.params().kind}/${el.dataset.id}`); },
      st: (el) => { const u = lui(P.params().kind); u.status = el.dataset.s; u.page = 1; P.rerender(); },
      page: (el) => { lui(P.params().kind).page = +el.dataset.p; P.pages.list.draw(P.params().kind); },
      unsel: () => { lui(P.params().kind).sel.clear(); P.pages.list.draw(P.params().kind); },
      new: () => { const k = P.params().kind; P.prompt(`عنوان ${E.KINDS[k].n} تازه`, '', (t) => {
        const e = { id: k[0].toUpperCase() + Date.now().toString(36), kind: k, slug: '', title: t, status: 'raw', cat: null, fields: { short: '', long: '', inc: [], exc: [], udo: [], udont: [], vdo: [], vdont: [] }, compat: { mode: k === 'package' ? 'derived' : 'none' }, price: { base: null, vendor: { editable: true } }, components: [], media: [], rev: 0, revs: [], src: 'دستی' };
        E.list(k).unshift(e); E.save(e, 'ساخت'); P.go(`#/c/${k}/${e.id}`); }); },
      'ai-new': () => aiNewDialog(P.params().kind),
      'bulk-eval': () => { const k = P.params().kind; let n = 0; lui(k).sel.forEach((id) => { const e = E.get(k, id); const r = P.Eval.run(e, k); if (e.status !== r.status) { e.status = r.status; E.save(e, 'ارزیابی گروهی'); n++; } }); P.toast(`${P.fa(n)} وضعیت با نتیجه‌ی ارزیابی به‌روز شد`, 'ok'); P.pages.list.draw(k); },
      'bulk-compat': () => { const k = P.params().kind; P.compatEditor({ mode: 'all' }, (spec) => { lui(k).sel.forEach((id) => { const e = E.get(k, id); e.compat = P.clone(spec); E.save(e, 'سازگاری گروهی'); }); P.toast('سازگاری گروهی ذخیره شد', 'ok'); P.pages.list.draw(k); }); },
      'bulk-ai': () => aiNewDialog(P.params().kind, true),
      'bulk-media': () => P.mediaDialog({ kind: P.params().kind, ids: [...lui(P.params().kind).sel] }),
    },
    input: { q: P.debounce((el) => { const u = lui(P.params().kind); u.q = el.value.trim(); u.page = 1; P.pages.list.draw(P.params().kind); }) },
    change: {
      grp: (el) => { const u = lui(P.params().kind); u.group = el.value; u.page = 1; P.pages.list.draw(P.params().kind); },
      sel: (el) => { const s = lui(P.params().kind).sel; el.checked ? s.add(el.dataset.id) : s.delete(el.dataset.id); P.pages.list.draw(P.params().kind); },
      selall: (el) => { const k = P.params().kind; const s = lui(k).sel; filtered(k).forEach((e) => (el.checked ? s.add(e.id) : s.delete(e.id))); P.pages.list.draw(k); },
      bulkst: (el) => { const k = P.params().kind; if (!el.value) return; if (['approved', 'ready', 'published'].includes(el.value) && !P.can(k, 'approve')) { P.toast('نقش شما اجازه‌ی تأیید ندارد', 'err'); return; } lui(k).sel.forEach((id) => { const e = E.get(k, id); e.status = el.value; E.save(e, 'تغییر وضعیت گروهی'); }); P.toast('وضعیت‌ها تغییر کرد', 'ok'); P.pages.list.draw(k); },
    },
  };

  function aiNewDialog(k, bulk) {
    const l = P.openLayer('modal', `${P.modalHead(bulk ? `هوش مصنوعی برای ${E.KINDS[k].pl}ِ انتخاب‌شده` : `ساخت ${E.KINDS[k].pl} با هوش مصنوعی`)}
      <div class="card-b stack">
        <div class="field"><label>${bulk ? 'کار' : 'شرح'}</label>${bulk ? `<select class="inp">${P.opts([['fill', 'تکمیل فیلدهای خالی طبق اسکیما'], ['rewrite', 'بازنویسی توضیحات با معیار مگا کارز'], ['compat', 'پیشنهاد سازگاری خودرو'], ['dos', 'نوشتن بایدها و نبایدها'], ['seo', 'عنوان و توضیح سئو']])}</select>` : `<textarea class="inp" placeholder="مثلاً: ۲۰ خدمت رایج تعمیر گیربکس اتوماتیک با شرح، شامل و شامل‌نشدن"></textarea>`}</div>
        <div class="field"><label>اسکیمای مقصد</label><select class="inp">${P.opts(P.S.persist.schemas.filter((s) => s.kind === k).map((s) => [s.id, s.n]))}</select></div>
        <div class="alert">خروجی AI به‌صورت پیشنهاد در وضعیت «داده‌ی خام» ثبت می‌شود و از جریان کار و ارزیابی همان بخش می‌گذرد. AI عدد، استاندارد یا مشخصه‌ی فنی بی‌منبع نمی‌سازد و نام یا قیمت رقبا را نمی‌آورد.</div>
      </div><div class="modal-f"><button class="btn primary" data-go>اجرا</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
    l.querySelector('[data-go]').onclick = () => { l.remove(); P.S.persist.jobs.unshift({ id: P.uid('job'), kind: 'ai-' + k, n: bulk ? `AI گروهی روی ${E.KINDS[k].pl}` : `ساخت ${E.KINDS[k].pl} با AI`, at: P.now(), status: 'queued' }); P.log('ساخت کار AI', E.KINDS[k].pl); P.save(); P.toast('کار AI در صف قرار گرفت (شبیه‌سازی)', 'ok'); };
  }

  /* ---------------- ویرایشگر ---------------- */
  const D = (P.S.ui.ed = { tab: 'info', draft: null, dirty: false, id: null });
  const getE = () => D.draft;
  const canEdit = () => P.can(P.params().kind, 'edit');
  const bullets = (key, label, hint) => `<div class="field full"><label>${label}</label><textarea class="inp" data-input="bul" data-k="${key}" ${canEdit() ? '' : 'disabled'}>${esc((D.draft.fields[key] || []).join('\n'))}</textarea><span class="hint">${hint || 'هر خط یک مورد'}</span></div>`;
  const txt = (key, label, long, hint) => `<div class="field ${long ? 'full' : ''}"><label>${label}</label>${long ? `<textarea class="inp" data-input="fld" data-k="${key}" data-ai="1" ${canEdit() ? '' : 'disabled'}>${esc(D.draft.fields[key] || '')}</textarea>` : `<input class="inp" data-input="fld" data-k="${key}" value="${esc(D.draft.fields[key] || '')}" ${canEdit() ? '' : 'disabled'}>`}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;

  const tabsFor = (e) => [['info', 'اطلاعات'], ...(e.kind === 'package' ? [['components', 'اجزای پکیج', P.fa(e.components.length)]] : []), ['compat', 'سازگاری', P.num(P.Compat.resolve(e.compat, e).length)], ['price', 'قیمت‌گذاری'], ['media', 'تصاویر', P.fa((e.media || []).length)], ['eval', 'ارزیابی'], ['flow', 'جریان کار'], ['history', 'تاریخچه', P.fa(e.rev || 0)]];
  const catOptions = (k) => {
    const T = P.S.persist.taxonomy;
    if (k === 'product') return T.filter((t) => t.k === 'pgroup').map((g) => `<optgroup label="${esc(g.n)}">${P.opts(T.filter((t) => t.k === 'pcat' && t.p === g.id).map((t) => [t.id, t.n]), D.draft.cat)}</optgroup>`).join('');
    return T.filter((t) => t.k === 'group').map((g) => `<optgroup label="${esc(g.n)}">${P.opts(T.filter((t) => t.k === 'category' && t.p === g.id).map((t) => [t.id, t.n]), D.draft.cat)}</optgroup>`).join('');
  };
  const body = {
    info() {
      const e = D.draft, k = e.kind;
      const rel = k === 'service' ? relationsOf(e) : '';
      return `<div class="card-b"><div class="form-grid">
        <div class="field"><label>عنوان</label><input class="inp" data-input="title" value="${esc(e.title)}" ${canEdit() ? '' : 'disabled'}></div>
        <div class="field"><label>اسلاگ انگلیسی</label><input class="inp ltr mono" data-input="slug" value="${esc(e.slug)}" ${canEdit() ? '' : 'disabled'}></div>
        ${k === 'package' ? `<div class="field"><label>گروه کسب‌وکاری</label><select class="inp" data-change="pgroup" ${canEdit() ? '' : 'disabled'}>${P.opts(P.S.persist.taxonomy.filter((t) => t.k === 'group').map((g) => [g.id, g.n]), e.group)}</select></div>
          <div class="field"><label>نوع پکیج</label><select class="inp" data-change="fsel" data-k="pkind" ${canEdit() ? '' : 'disabled'}>${P.opts([['svc', 'چند خدمت'], ['mix', 'خدمت و کالا']], e.fields.pkind)}</select></div>`
        : `<div class="field"><label>${k === 'product' ? 'دسته‌ی کالا' : 'زیردسته‌ی کسب‌وکاری'}</label><select class="inp" data-change="cat" ${canEdit() ? '' : 'disabled'}><option value="">انتخاب…</option>${catOptions(k)}</select><span class="hint">گروه از روی زیردسته معلوم می‌شود؛ ساختار در «گروه‌های کسب‌وکاری و دسته‌ها» قابل تغییر است.</span></div>
          ${k === 'product' ? `<div class="field"><label>برند کالا</label><input class="inp" data-input="fld" data-k="brand" value="${esc(e.fields.brand || '')}" placeholder="از فهرست مرجع برندها"></div>` : `<div class="field"><label>محل انجام</label><select class="inp" data-change="fsel" data-k="location" ${canEdit() ? '' : 'disabled'}>${P.opts([['at_vendor', 'در محل کسب‌وکار'], ['mobile', 'سیار (محل مشتری)'], ['both', 'هر دو']], e.fields.location)}</select></div>`}`}
        ${txt('short', 'توضیح کوتاه', true)}
        ${txt('long', k === 'package' ? 'شرح پکیج' : 'شرح کامل', true)}
        ${k === 'service' ? bullets('inc', 'شامل') + bullets('exc', 'شامل نمی‌شود') + bullets('add', 'افزودنی‌های پیشنهادی') + bullets('cond', 'شرایط') : ''}
        ${k === 'package' ? txt('titleTpl', 'الگوی عنوان عرضه', false, 'تا ۳ خودرو با نام، بعد «و n خودروی دیگر»') : ''}
        ${k !== 'product' ? bullets('udo', 'بایدهای مشتری') + bullets('udont', 'نبایدهای مشتری') + bullets('vdo', 'بایدهای کسب‌وکار') + bullets('vdont', 'نبایدهای کسب‌وکار') : ''}
        ${k === 'product' ? `<div class="field full"><label>مشخصات فنی</label><textarea class="inp" data-input="specs" placeholder="هر خط: نام = مقدار">${esc((e.fields.specs || []).map((s) => s.k + ' = ' + s.v).join('\n'))}</textarea><span class="hint">فقط از منبع؛ AI مشخصه‌ی بی‌منبع نمی‌سازد.</span></div>` : ''}
      </div>${rel}
      <div class="row mt"><span class="xs muted">منبع: ${esc(e.src || '—')}</span>${e.legacy && e.legacy.vehicle_class_ids && e.legacy.vehicle_class_ids.length ? `<span class="chip wait">کلاس خودروی قدیمی: ${P.fa(e.legacy.vehicle_class_ids.join('، '))} (نگاشت نشده)</span>` : ''}</div></div>`;
    },
    components() {
      const e = D.draft, der = P.Compat.derived(e);
      return `<div class="card-b stack">
        <div class="alert p">پکیج ترکیبی از خدمات و کالاهای کاتالوگ است. سازگاری پکیج از اشتراک اجزای اجباری محاسبه می‌شود و قیمت بر اساس مدل قیمت پکیج (مثلاً «اجرت + کالا» یا «مجموع اجزا») ساخته می‌شود.</div>
        <table class="tbl"><thead><tr><th>نوع</th><th>جزء</th><th>اجباری</th><th>تعداد</th><th>خودروی سازگار</th><th>قیمت جزء</th><th></th></tr></thead><tbody>
        ${e.components.map((c, i) => { const ce = c.ref && E.get(c.kind, c.ref); const n = ce ? P.Compat.resolve(ce.compat, ce).length : 0; return `<tr><td><span class="tag ${c.kind === 'service' ? 'p' : 'prd'}">${c.kind === 'service' ? 'خدمت' : 'کالا'}</span></td>
          <td>${ce ? `<a href="#/c/${c.kind}/${ce.id}">${esc(ce.title)}</a>` : `<span class="muted">${esc(c.name)} (در کاتالوگ پیدا نشد)</span>`}${c.slot ? `<div class="xs muted">جایگاه کالا: ${esc(c.name)}؛ کسب‌وکار کالای مشخص را انتخاب می‌کند</div>` : ''}</td>
          <td><input type="checkbox" data-change="creq" data-i="${i}" ${c.req ? 'checked' : ''} ${canEdit() ? '' : 'disabled'}></td>
          <td><input class="inp sm ltr" type="number" style="width:70px" data-change="cqty" data-i="${i}" value="${c.qty || 1}" ${canEdit() ? '' : 'disabled'}></td>
          <td>${ce ? `<span class="chip ${n ? 'veh' : 'err'}">${P.num(n)}</span>` : '—'}</td><td class="small">${ce ? esc(P.Price.text(ce.price)) : '—'}</td>
          <td><button class="btn ghost xs icon" data-act="cdel" data-i="${i}" ${canEdit() ? '' : 'disabled'}>${P.icon('trash', 14)}</button></td></tr>`; }).join('')}
        </tbody></table>
        <div class="btns"><button class="btn sm" data-act="cadd" data-k="service" ${canEdit() ? '' : 'disabled'}>${P.icon('plus', 14)} افزودن خدمت</button><button class="btn sm" data-act="cadd" data-k="product" ${canEdit() ? '' : 'disabled'}>${P.icon('plus', 14)} افزودن کالا</button><button class="btn ai sm" data-act="ai-comp">${P.icon('spark', 14)} پیشنهاد اجزا با AI</button></div>
        <div class="rule-group"><b>سازگاری محاسبه‌شده: <span class="chip ${der.units.length ? 'veh' : 'err'}">${P.num(der.units.length)} خودرو</span></b>
          <div class="small mt-s">${der.parts.map((p) => `${esc(p.e.title)}: ${P.num(p.n)}`).join(' ∩ ') || 'جزء اجباری ندارد؛ همه‌ی خودروها'}</div></div>
      </div>`;
    },
    compat() {
      const e = D.draft; const units = P.Compat.resolve(e.compat, e);
      const byBrand = {}; units.forEach((u) => { const b = V.brand.get(V.model.get(u.m).b).n; byBrand[b] = (byBrand[b] || 0) + 1; });
      return `<div class="card-b stack">
        <div class="row"><div><div class="lbl">قاعده‌ی فعلی</div><div>${esc(P.Compat.text(e.compat))}</div></div><span class="sp"></span>
          <button class="btn ai sm" data-act="compat-ai">${P.icon('spark', 15)} پیشنهاد AI</button><button class="btn primary sm" data-act="compat-edit" ${canEdit() ? '' : 'disabled'}>${P.icon('edit', 15)} ویرایش سازگاری</button></div>
        <div class="grid g3">${P.stat('car', P.num(units.length), 'خودروی سازگار', 'veh')}${P.stat('tag', P.num(Object.keys(byBrand).length), 'برند')}${P.stat('layers', P.num(new Set(units.map((u) => u.m)).size), 'مدل')}</div>
        ${!units.length && e.compat.mode === 'rules' ? '<div class="alert warn">با شرط فعلی هیچ خودرویی پیدا نشد. اگر شرط به ویژگی فنی (مثل گیربکس یا سوخت) وابسته است، آن ویژگی را در بانک خودروها تکمیل کنید.</div>' : ''}
        ${e.kind === 'product' ? '<div class="alert">در محصولات، سازگاری معمولاً از استخراج صفحه‌ی فروشگاه می‌آید (مثل نسخه‌ی ۲) و با «پیشنهاد سازگاری» از متن عنوان و مشخصات تکمیل می‌شود. پیشنهاد خودکار تا تأیید کارشناس علامت «تأییدنشده» دارد.</div>' : ''}
        <div><div class="lbl">پراکندگی برندها</div><div class="tags mt-s">${Object.entries(byBrand).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([b, n]) => `<span class="tag">${esc(b)} <b>${P.num(n)}</b></span>`).join('')}</div></div>
      </div>`;
    },
    price() { return P.priceEditor(D.draft, canEdit() || P.can('pricing', 'edit')); },
    media() {
      const e = D.draft;
      return `<div class="card-b stack">
        <div class="row"><div class="hint">عضو اول تصویر شاخص است. ${e.kind === 'product' ? 'برای محصولات تصویر واقعی ترجیح دارد؛ تصویر سه‌بعدی و فانتزی هم ممکن است.' : 'برای خدمات و پکیج‌ها آیکون سه‌بعدی سبک Clay استودیوی آیکون پیشنهاد می‌شود.'}</div><span class="sp"></span>
          <button class="btn sm">${P.icon('upload', 15)} بارگذاری</button><button class="btn sm">${P.icon('link', 15)} از نشانی</button><button class="btn primary sm" data-act="media-gen">${P.icon('cube', 15)} تولید با استودیوی تصویر</button></div>
        <div class="media-grid">${(e.media || []).map((m, i) => `<div class="media"><div class="pic">${P.art(m.seed || e.slug, m.mode, e.kind === 'service' ? '#4f39f6' : e.kind === 'package' ? '#be185d' : '#c2410c')}</div>
          <div class="meta"><div class="row">${i === 0 ? '<span class="tag p">شاخص</span>' : `<button class="btn xs" data-act="mfeat" data-i="${i}">شاخص کن</button>`}<span class="sp"></span><button class="btn ghost xs icon" data-act="mdel" data-i="${i}">${P.icon('trash', 13)}</button></div>
          <div class="xs muted">${{ '3d': 'سه‌بعدی Clay', real: 'واقع‌گرا', fantasy: 'فانتزی' }[m.mode] || m.mode}، ${esc(m.by || '')}</div></div></div>`).join('') || '<div class="empty">تصویری نیست</div>'}</div>
      </div>`;
    },
    eval() {
      const e = D.draft, ev = P.Eval.run(e, e.kind), fw = P.S.persist.frameworks[e.kind];
      return `<div class="card-b stack"><div class="row"><div class="stat" style="padding:0"><div class="bub ${ev.blocked ? 'amber' : ''}">${P.icon('shield', 22)}</div><div><b>${P.fa(ev.score)} از ۱۰۰</b><span>حد قبولی ${P.fa(fw.pass)}${fw.human ? '، با تأیید انسانی' : ''}</span></div></div><span class="sp"></span>
        <span>وضعیت پیشنهادی: ${P.statusChip(ev.status)}</span><button class="btn sm" data-act="apply-eval">اعمال وضعیت پیشنهادی</button><a class="btn ghost sm" href="#/evaluation">ویرایش چارچوب</a></div>
        <table class="tbl"><thead><tr><th>معیار</th><th>وزن</th><th>نتیجه</th><th>جزئیات</th></tr></thead><tbody>${ev.results.map((r) => `<tr><td>${esc(r.c.n)} ${r.c.block ? '<span class="tag" title="بدون آن تأیید ممکن نیست">اجباری</span>' : ''}</td><td>${P.fa(r.c.w)}</td><td>${r.ok ? P.chip('ok', 'قبول') : P.chip(r.c.block ? 'err' : 'wait', 'رد')}</td><td class="small muted">${esc(r.msg)}</td></tr>`).join('')}</tbody></table></div>`;
    },
    flow() {
      const e = D.draft; const wfs = P.S.persist.workflows.filter((w) => w.kind === e.kind);
      return `<div class="card-b stack"><div class="flow-steps">${P.STATUSES.map(([s, n], i) => `${i ? '<span class="arr">←</span>' : ''}<span class="fs ${e.status === s ? 'on' : ''}">${n}</span>`).join('')}</div>
        <div class="hint">تغییر وضعیت به «تأییدشده» و بعد از آن نیاز به دسترسی تأیید دارد؛ خطای اجباری ارزیابی جلوی تأیید را می‌گیرد مگر با تأیید مدیر.</div>
        ${wfs.map((w) => `<div class="rule-group row"><b>${esc(w.n)}</b>${w.active ? P.chip('ok', 'فعال') : P.chip('idle', 'خاموش')}<span class="sp"></span><a class="btn sm" href="#/workflows/${w.id}?e=${e.id}">${P.icon('play', 14)} اجرای آزمایشی روی همین رکورد</a></div>`).join('') || '<div class="empty">جریان کاری برای این بخش تعریف نشده</div>'}</div>`;
    },
    history() {
      const e = D.draft;
      return `<div class="card-b tight">${(e.revs || []).map((r) => `<div class="entity-row"><span class="tag">نسخه‌ی ${P.fa(r.rev)}</span><b>${esc(r.note)}</b><span class="small muted">${esc(r.by)}</span><span class="xs muted">${P.jtime(r.at)}</span><span class="sp"></span><span class="xs muted">${r.changes.length ? 'تغییر: ' + r.changes.map((c) => ({ title: 'عنوان', status: 'وضعیت', cat: 'دسته', fields: 'فیلدها', compat: 'سازگاری', price: 'قیمت', components: 'اجزا', media: 'تصاویر' }[c] || c)).join('، ') : ''}</span>${r.rev !== e.rev ? '<button class="btn xs">بازگردانی</button>' : '<span class="tag p">فعلی</span>'}</div>`).join('')}</div>`;
    },
  };
  function relationsOf(e) {
    if (!e.cat) return '';
    const rels = P.S.persist.relations.filter((r) => r.a === e.cat || r.b === e.cat);
    if (!rels.length) return '';
    const T = P.S.persist.taxonomy;
    return `<div class="rule-group mt"><b class="small">روابط زیردسته با درخت کالا</b> <span class="hint">از معماری اطلاعات ۳.۸؛ در «روابط موجودیت‌ها» قابل ویرایش</span><div class="tags mt-s">${rels.slice(0, 16).map((r) => { const o = T.find((t) => t.id === (r.a === e.cat ? r.b : r.a)); return o ? `<span class="tag prd">${esc((P.REL_TYPES.find((x) => x[0] === r.t) || [0, r.t])[1])}: ${esc(o.n)}</span>` : ''; }).join('')}</div></div>`;
  }

  P.pages.editor = {
    title: (p) => { const e = E.get(p.kind, p.id); return e ? e.title : 'پیدا نشد'; },
    crumb: (p) => `${E.KINDS[p.kind].pl}، ویرایشگر یکسان همه‌ی بخش‌ها`, sec: (p) => p.kind,
    top: (p) => `<a class="btn sm" href="#/c/${p.kind}">${P.icon('chev')} فهرست</a><button class="btn ai sm" data-act="ai-assist">${P.icon('spark')} هوش مصنوعی</button><span id="savebox"></span>`,
    render(p) {
      const e = E.get(p.kind, p.id); if (!e) return '<div class="card"><div class="empty">پیدا نشد</div></div>';
      if (D.id !== e.id) { D.id = e.id; D.draft = P.clone(e); D.dirty = false; D.tab = 'info'; }
      return `<div class="card"><div class="vhead">${P.thumb(D.draft)}<div style="min-width:0"><div class="crumbs"><span class="tag ${E.KINDS[e.kind].tag}">${E.KINDS[e.kind].n}</span><span class="ltr mono">${esc(e.slug)}</span><span>نسخه‌ی ${P.fa(e.rev || 0)}</span></div><h2 id="etitle">${esc(D.draft.title)}</h2></div><span class="sp"></span>
        <select class="inp sm" style="width:170px" data-change="status">${P.opts(P.STATUSES.map(([s, n]) => [s, n]), D.draft.status)}</select></div>
        <div id="etabs"></div><div id="eb"></div></div>`;
    },
    mount() { this.draw(); },
    draw(soft) {
      if (!soft) { document.getElementById('etabs').innerHTML = P.tabs(tabsFor(D.draft), D.tab); document.getElementById('eb').innerHTML = body[D.tab](); }
      document.getElementById('savebox').innerHTML = D.dirty ? `<button class="btn ghost sm" data-act="discard">انصراف</button> <button class="btn primary sm" data-act="save">${P.icon('check')} ذخیره (نسخه‌ی تازه)</button>` : '<span class="chip idle">ذخیره‌شده</span>';
    },
    act: Object.assign({
      tab: (el) => { D.tab = el.dataset.k; P.pages.editor.draw(); },
      save: () => { const p = P.params(); const list = E.list(p.kind); const i = list.findIndex((x) => x.id === D.id); const snapBefore = list[i]._snap; const ne = P.clone(D.draft); ne._snap = snapBefore; list[i] = ne; if (E.save(ne, 'ویرایش')) P.toast(`نسخه‌ی ${P.fa(ne.rev)} ذخیره شد`, 'ok'); D.draft = P.clone(ne); D.dirty = false; P.pages.editor.draw(); },
      discard: () => { D.id = null; P.rerender(); },
      'compat-edit': () => P.compatEditor(D.draft.compat, (s) => { D.draft.compat = s; dirty(); }, { derived: D.draft.kind === 'package' }),
      'compat-ai': () => P.toast('در نسخه‌ی اصلی: AI از عنوان، مشخصات و منبع استخراج، سازگاری پیشنهاد می‌دهد تا کارشناس تأیید کند'),
      'media-gen': () => P.mediaDialog({ kind: D.draft.kind, ids: [D.draft.id], onDone: (m) => { D.draft.media = [...(D.draft.media || []), ...m]; dirty(); } }),
      mfeat: (el) => { const m = D.draft.media.splice(+el.dataset.i, 1)[0]; D.draft.media.unshift(m); dirty(); },
      mdel: (el) => { D.draft.media.splice(+el.dataset.i, 1); dirty(); },
      'apply-eval': () => { const r = P.Eval.run(D.draft, D.draft.kind); D.draft.status = r.status; dirty(); P.rerender(); },
      cdel: (el) => { D.draft.components.splice(+el.dataset.i, 1); dirty(); },
      cadd: (el) => pickEntity(el.dataset.k, (x) => { D.draft.components.push({ kind: x.kind, ref: x.id, name: x.title, slug: x.slug, req: true, qty: 1 }); dirty(); }),
      'ai-comp': () => P.toast('در نسخه‌ی اصلی: AI از روابط «کالای مصرفی/نصبی» زیردسته، اجزای پیشنهادی را می‌آورد'),
      'ai-assist': () => P.toast('دستیار AI روی هر فیلد متنی (مثل نسخه‌ی ۲) و منوی AI برای کل رکورد'),
    }, P.priceActs(getE, (soft) => dirty(soft)).act),
    input: {
      title: (el) => { D.draft.title = el.value; document.getElementById('etitle').textContent = el.value; dirty(true); },
      slug: (el) => { D.draft.slug = el.value; dirty(true); },
      fld: (el) => { D.draft.fields[el.dataset.k] = el.value; dirty(true); },
      bul: (el) => { D.draft.fields[el.dataset.k] = el.value.split('\n').map((x) => x.trim()).filter(Boolean); dirty(true); },
      specs: (el) => { D.draft.fields.specs = el.value.split('\n').map((l) => l.split('=')).filter((a) => a[0].trim()).map((a) => ({ k: a[0].trim(), v: (a[1] || '').trim() })); dirty(true); },
    },
    change: Object.assign({
      status: (el) => {
        const k = D.draft.kind;
        if (['approved', 'ready', 'published'].includes(el.value) && !P.can(k, 'approve')) { P.toast('نقش شما اجازه‌ی تأیید ندارد', 'err'); el.value = D.draft.status; return; }
        const r = P.Eval.run(D.draft, k);
        if (['approved', 'ready', 'published'].includes(el.value) && r.blocked && P.me().role !== 'super') { P.toast('خطای اجباری ارزیابی؛ ابتدا رفع کنید', 'err'); el.value = D.draft.status; return; }
        D.draft.status = el.value; dirty();
      },
      cat: (el) => { D.draft.cat = el.value || null; dirty(true); },
      pgroup: (el) => { D.draft.group = el.value; dirty(true); },
      fsel: (el) => { D.draft.fields[el.dataset.k] = el.value; dirty(true); },
      creq: (el) => { D.draft.components[+el.dataset.i].req = el.checked; dirty(); },
      cqty: (el) => { D.draft.components[+el.dataset.i].qty = +el.value; dirty(true); },
    }, P.priceActs(getE, (soft) => dirty(soft)).change),
  };
  function dirty(soft) { D.dirty = true; P.pages.editor.draw(soft); }

  function pickEntity(kind, onPick) {
    const l = P.openLayer('modal', `${P.modalHead(`انتخاب ${E.KINDS[kind].n}`)}<div class="card-b"><div class="search">${P.icon('search', 16)}<input class="inp" placeholder="جست‌وجو"></div><div id="pl" style="max-height:380px;overflow:auto;margin-top:8px"></div></div>`);
    const draw = (q) => { l.querySelector('#pl').innerHTML = E.list(kind).filter((e) => !q || e.title.includes(q) || e.slug.includes(q)).slice(0, 60).map((e) => `<div class="pick" data-id="${e.id}">${esc(e.title)}<span class="cnt">${P.num(P.Compat.resolve(e.compat, e).length)} خودرو</span></div>`).join(''); };
    draw('');
    l.querySelector('input').addEventListener('input', (ev) => draw(ev.target.value.trim()));
    l.querySelector('#pl').addEventListener('click', (ev) => { const p = ev.target.closest('.pick'); if (!p) return; l.remove(); onPick(E.get(kind, p.dataset.id)); });
  }

  /* ---------------- صف بازبینی ---------------- */
  P.pages.review = {
    title: 'صف بازبینی', crumb: 'رکوردهایی که منتظر تصمیم انسانی‌اند، از همه‌ی بخش‌ها', sec: 'dashboard',
    render() {
      const items = ['product', 'service', 'package'].flatMap((k) => E.list(k).filter((e) => e.status === 'review' || e.status === 'fix').map((e) => ({ e, ev: P.Eval.run(e, k) })));
      return `<div class="card"><div class="card-h"><h3>${P.num(items.length)} مورد</h3><span class="sub">مرتب بر اساس امتیاز ارزیابی</span></div><div class="card-b tight">
        ${items.sort((a, b) => b.ev.score - a.ev.score).slice(0, 80).map(({ e, ev }) => `<div class="entity-row">${P.thumb(e)}<div style="min-width:0"><a href="#/c/${e.kind}/${e.id}"><b>${esc(e.title)}</b></a><div class="xs muted">${E.KINDS[e.kind].n}، ${ev.results.filter((r) => !r.ok).map((r) => r.c.n).slice(0, 3).join('، ') || 'همه‌ی معیارها قبول'}</div></div><span class="sp"></span>
          <span class="small">${P.fa(ev.score)}</span>${P.statusChip(e.status)}
          <button class="btn sm" data-act="rv" data-k="${e.kind}" data-id="${e.id}" data-s="fix">برگشت برای اصلاح</button><button class="btn primary sm" data-act="rv" data-k="${e.kind}" data-id="${e.id}" data-s="approved" ${ev.blocked ? 'disabled title="خطای اجباری دارد"' : ''}>تأیید</button></div>`).join('') || '<div class="empty">صف خالی است</div>'}</div></div>`;
    },
    act: { rv: (el) => { const k = el.dataset.k; if (el.dataset.s === 'approved' && !P.can(k, 'approve')) return P.toast('نقش شما اجازه‌ی تأیید ندارد', 'err'); const e = E.get(k, el.dataset.id); e.status = el.dataset.s; E.save(e, el.dataset.s === 'approved' ? 'تأیید در صف بازبینی' : 'برگشت برای اصلاح'); P.toast('ثبت شد', 'ok'); P.rerender(); } },
  };
})();
