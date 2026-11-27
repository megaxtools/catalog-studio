/* ویرایشگرهای مشترک: سازگاری با خودرو و قیمت‌گذاری (برای محصول، خدمت، پکیج و مجموعه‌ی خودرو) */
(function () {
  const P = window.P, V = P.V, esc = P.esc;

  /* ================= ویرایشگر سازگاری ================= */
  P.compatEditor = (spec0, onSave, opt = {}) => {
    let spec = P.clone(spec0 || { mode: 'all' });
    if (spec.mode === 'rules') { spec.groups = spec.groups && spec.groups.length ? spec.groups : [[]]; spec.exclude = spec.exclude || []; }
    let vq = '', vtarget = null;
    const l = P.openLayer('modal', '<div id="ce"></div>', { wide: true, nofocus: true });
    const box = l.querySelector('#ce');

    const condRow = (c, gi, ci, ex) => {
      const typeSel = `<select class="inp sm" style="width:130px" data-c="ctype" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}">${P.opts([['dim', 'طبقه‌بندی'], ['attr', 'ویژگی فنی'], ['veh', 'خودروی مشخص']], c.t)}</select>`;
      let keySel = '', vals = '';
      if (c.t === 'dim') {
        const d = V.dims[V.dimIndex[c.k]] || V.dims[0];
        keySel = `<select class="inp sm" style="width:140px" data-c="ckey" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}">${P.opts(V.dims.map((x) => [x.k, x.title]), d.k)}</select>`;
        vals = `<div class="tags">${d.values.map((v) => `<label class="check tag ${c.v.includes(v.s) ? 'p' : ''}"><input type="checkbox" data-c="cval" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}" value="${esc(v.s)}" ${c.v.includes(v.s) ? 'checked' : ''}>${esc(v.n)}</label>`).join('')}</div>`;
      } else if (c.t === 'attr') {
        const a = V.attrDef[c.k] || V.ATTRS[2];
        keySel = `<select class="inp sm" style="width:140px" data-c="ckey" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}">${P.opts(V.ATTRS.filter((x) => x.type === 'enum').map((x) => [x.k, x.n]), a.k)}</select>`;
        vals = `<div class="tags">${(a.values || []).map((v) => `<label class="check tag ${c.v.includes(v) ? 'p' : ''}"><input type="checkbox" data-c="cval" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}" value="${esc(v)}" ${c.v.includes(v) ? 'checked' : ''}>${esc(v)}</label>`).join('')}</div>`;
      } else {
        vals = `<div class="tags">${c.v.map((s, si) => `<span class="tag veh x" data-c="vdel" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}" data-si="${si}">${esc(V.selLabel(s))} ×</span>`).join('')}<button class="btn xs soft" data-c="vpick" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}">${P.icon('plus', 13)} افزودن خودرو</button></div>`;
      }
      return `<div class="rule">${typeSel}${keySel}<div style="flex:1;min-width:260px">${vals}</div><button class="btn ghost xs icon" data-c="cdel" data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}" title="حذف شرط">${P.icon('x', 14)}</button></div>`;
    };
    const picker = () => {
      if (!vtarget) return '';
      const q = P.norm(vq); const out = [];
      if (q.length >= 2) {
        V.brands.forEach((b) => { if (P.norm(b.n + ' ' + b.en).includes(q)) out.push({ l: 'b', id: b.id, t: 'همه‌ی ' + b.n, k: 'برند' }); });
        V.models.forEach((m) => { const b = V.brand.get(m.b); if (P.norm(b.n + ' ' + m.n + ' ' + m.en).includes(q)) out.push({ l: 'm', id: m.id, t: `${b.n} ${m.n}`, k: 'مدل (همه‌ی تیپ‌ها)' }); });
        V.units.forEach((u) => { if (u.n && P.norm(V.label(u)).includes(q)) out.push({ l: 'u', id: u.id, t: V.label(u), k: 'تیپ' }); });
      }
      return `<div class="rule-group mt-s" style="background:#fff"><div class="row"><div class="search" style="flex:1">${P.icon('search', 16)}<input class="inp sm" data-c="vq" placeholder="نام برند، مدل یا تیپ (مثلاً ۲۰۶ یا پژو)" value="${esc(vq)}"></div><button class="btn sm" data-c="vclose">بستن</button></div>
        <div style="max-height:220px;overflow:auto;margin-top:6px">${out.slice(0, 40).map((o) => `<div class="pick" data-c="vadd" data-l="${o.l}" data-id="${o.id}">${esc(o.t)}<span class="cnt">${o.k}</span></div>`).join('') || `<div class="hint" style="padding:8px">${q.length < 2 ? 'دست‌کم دو حرف بنویسید.' : 'موردی پیدا نشد.'}</div>`}</div></div>`;
    };
    const draw = () => {
      const units = spec.mode === 'derived' ? [] : P.Compat.resolve(spec);
      const sets = P.S.persist.vsets;
      box.innerHTML = `${P.modalHead('سازگاری با خودرو', 'همه، طبقه‌بندی، ویژگی فنی، خودروی مشخص یا ترکیبی از آن‌ها')}
      <div class="card-b stack">
        <div class="row wrap"><div class="seg">${[['all', 'همه‌ی خودروها'], ['rules', 'با شرط'], ...(opt.derived ? [['derived', 'برگرفته از اجزا']] : []), ['none', 'تعریف‌نشده']].map(([k, t]) => `<button class="${spec.mode === k ? 'on' : ''}" data-c="mode" data-k="${k}">${t}</button>`).join('')}</div>
          <span class="sp"></span>${sets.length ? `<select class="inp sm" style="width:220px" data-c="useset"><option value="">استفاده از مجموعه‌ی ذخیره‌شده…</option>${P.opts(sets.map((s) => [s.id, s.n]))}</select>` : ''}</div>
        ${spec.mode === 'rules' ? `
          <div>${spec.groups.map((g, gi) => `<div class="rule-group"><div class="row"><b class="small">گروه شرط ${P.fa(gi + 1)}</b><span class="hint">همه‌ی شرط‌های این گروه باید برقرار باشند</span><span class="sp"></span>${spec.groups.length > 1 ? `<button class="btn ghost xs" data-c="gdel" data-g="${gi}">حذف گروه</button>` : ''}</div>
            ${g.map((c, ci) => condRow(c, gi, ci, false)).join('') || '<div class="hint">شرطی نیست؛ یعنی همه‌ی خودروها.</div>'}
            <button class="btn xs mt-s" data-c="cadd" data-g="${gi}">${P.icon('plus', 13)} شرط (و)</button></div>${gi < spec.groups.length - 1 ? '<div class="or">یا</div>' : ''}`).join('')}
            <button class="btn sm mt-s" data-c="gadd">${P.icon('plus', 14)} گروه تازه (یا)</button></div>
          <div class="rule-group" style="background:var(--err-bg);border-color:var(--err-bd)"><b class="small">استثناها</b> <span class="hint">خودروهایی که با هر کدام از این‌ها جور باشند حذف می‌شوند</span>
            ${spec.exclude.map((c, ci) => condRow(c, 0, ci, true)).join('')}
            <div><button class="btn xs mt-s" data-c="xadd">${P.icon('plus', 13)} استثنا</button></div></div>
          ${picker()}` : spec.mode === 'derived' ? '<div class="alert p">سازگاری پکیج از اشتراک سازگاری اجزای اجباری محاسبه می‌شود. برای محدودتر کردن، حالت «با شرط» را انتخاب کنید؛ نتیجه اشتراک هر دو خواهد بود.</div>'
          : spec.mode === 'none' ? '<div class="alert warn">بدون سازگاری، این رکورد از ارزیابی عبور نمی‌کند و در پرونده‌ی هیچ خودرویی دیده نمی‌شود.</div>' : '<div class="alert ok">برای همه‌ی خودروهای بانک قابل ارائه است.</div>'}
        ${spec.mode !== 'derived' ? `<div class="row"><span class="chip ${units.length ? 'veh' : 'err'}">${P.num(units.length)} خودرو</span><span class="small muted ellipsis">${esc(P.Compat.text(spec))}</span></div>
        <div class="tags">${units.slice(0, 18).map((u) => `<span class="tag">${esc(V.label(u))}</span>`).join('')}${units.length > 18 ? `<span class="tag">و ${P.num(units.length - 18)} خودروی دیگر</span>` : ''}</div>
        ${spec.mode === 'rules' && !units.length && JSON.stringify(spec).includes('"attr"') ? '<div class="alert warn">ویژگی فنی موردنیاز این شرط هنوز در بانک خودروها تکمیل نشده؛ پس از تکمیل، این رکورد خودکار به خودروهای مربوط وصل می‌شود.</div>' : ''}` : ''}
      </div><div class="modal-f"><button class="btn primary" data-c="save">اعمال</button>${opt.saveSet ? '' : '<button class="btn" data-c="saveset">ذخیره به‌عنوان مجموعه</button>'}<button class="btn" data-act="close-layer">انصراف</button></div>`;
      const qi = box.querySelector('[data-c=vq]'); if (qi && document.activeElement !== qi && vtarget) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
    };
    const getCond = (el) => (el.dataset.x === '1' ? spec.exclude : spec.groups[+el.dataset.g])[+el.dataset.i];
    l.addEventListener('click', (e) => {
      const el = e.target.closest('[data-c]'); if (!el) return;
      const c = el.dataset.c;
      if (c === 'mode') { spec.mode = el.dataset.k; if (spec.mode === 'rules') { spec.groups = spec.groups && spec.groups.length ? spec.groups : [[]]; spec.exclude = spec.exclude || []; } }
      else if (c === 'cadd') spec.groups[+el.dataset.g].push({ t: 'dim', k: 'body', v: [] });
      else if (c === 'gadd') spec.groups.push([{ t: 'dim', k: 'body', v: [] }]);
      else if (c === 'gdel') spec.groups.splice(+el.dataset.g, 1);
      else if (c === 'xadd') spec.exclude.push({ t: 'veh', v: [] });
      else if (c === 'cdel') (el.dataset.x === '1' ? spec.exclude : spec.groups[+el.dataset.g]).splice(+el.dataset.i, 1);
      else if (c === 'vpick') { vtarget = { g: el.dataset.g, i: el.dataset.i, x: el.dataset.x }; vq = ''; }
      else if (c === 'vclose') vtarget = null;
      else if (c === 'vadd') { const cond = getCond({ dataset: vtarget }); const s = { l: el.dataset.l, id: +el.dataset.id }; if (!cond.v.some((x) => x.l === s.l && x.id === s.id)) cond.v.push(s); }
      else if (c === 'vdel') getCond(el).v.splice(+el.dataset.si, 1);
      else if (c === 'save') { l.remove(); onSave(spec); return; }
      else if (c === 'saveset') { P.prompt('نام مجموعه‌ی خودرو', '', (n) => { P.S.persist.vsets.push({ id: P.uid('vs'), n, d: '', spec: P.clone(spec) }); P.save(); P.toast('مجموعه ذخیره شد', 'ok'); }); return; }
      else if (el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
      else return;
      draw();
    });
    l.addEventListener('change', (e) => {
      const el = e.target.closest('[data-c]'); if (!el) return;
      const c = el.dataset.c;
      if (c === 'ctype') { const cond = getCond(el); cond.t = el.value; cond.v = []; cond.k = el.value === 'dim' ? 'body' : el.value === 'attr' ? 'transmission' : undefined; }
      else if (c === 'ckey') { const cond = getCond(el); cond.k = el.value; cond.v = []; }
      else if (c === 'cval') { const cond = getCond(el); cond.v = el.checked ? [...new Set([...cond.v, el.value])] : cond.v.filter((x) => x !== el.value); }
      else if (c === 'useset') { const s = P.S.persist.vsets.find((x) => x.id === el.value); if (s) spec = P.clone(s.spec); }
      else return;
      draw();
    });
    l.addEventListener('input', P.debounce((e) => { if (e.target.dataset.c === 'vq') { vq = e.target.value; draw(); } }, 180));
    draw();
  };

  /* ================= ویرایشگر قیمت ================= */
  const fieldInputs = (sp, path, disabled) => {
    const t = P.Price.type(sp.type);
    return `<div class="row wrap" style="gap:8px">${t.f.map(([k, n, kind]) => `<label class="field" style="min-width:${kind === 'text' || kind === 'mono' ? 220 : 120}px;flex:${kind === 'text' || kind === 'mono' ? 2 : 1}"><span class="xs muted">${n}</span>
      <input class="inp sm ${kind === 'text' ? '' : 'ltr'} ${kind === 'mono' ? 'mono' : ''}" ${!kind || kind === 'pct' || kind === 'int' ? 'type="number"' : ''} data-change="pval" data-path="${path}" data-f="${k}" value="${esc((sp.values || {})[k] == null ? '' : sp.values[k])}" ${disabled ? 'disabled' : ''}></label>`).join('') || '<span class="hint">این مدل مقدار عددی ندارد.</span>'}</div>`;
  };
  P.priceEditor = (e, editable) => {
    const pr = e.price || (e.price = { base: null, vendor: { editable: true } });
    const vars = P.S.persist.priceVars;
    const axisVar = pr.axis && vars.find((v) => v.k === pr.axis);
    let main;
    if (axisVar) {
      const vals = [{ s: '*', n: 'پیش‌فرض (بقیه)' }, ...P.Price.varValues(axisVar)];
      main = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${esc(axisVar.n)}</th><th>مدل قیمت</th><th>مقادیر</th><th>خودرو</th></tr></thead><tbody>
        ${vals.map((v) => { const cell = (pr.table || {})[v.s] || {}; const n = v.s === '*' ? '' : P.num(V.units.filter((u) => P.Price.varOfUnit(axisVar, u) === v.s).length);
          return `<tr><td><b>${esc(v.n)}</b></td><td><select class="inp sm" style="width:150px" data-change="ptype" data-path="t:${esc(v.s)}" ${editable ? '' : 'disabled'}><option value="">— ندارد —</option>${P.opts(P.Price.TYPES.map((t) => [t.k, t.n]), cell.type)}</select></td>
          <td>${cell.type ? fieldInputs(cell, 't:' + v.s, !editable) : '<span class="hint">خالی؛ از ردیف پیش‌فرض استفاده می‌شود</span>'}</td><td class="num">${n}</td></tr>`; }).join('')}
      </tbody></table></div>${axisVar.src.t === 'attr' && !V.units.some((u) => P.Price.varOfUnit(axisVar, u)) ? '<div class="alert warn mt-s">این متغیر به ویژگی فنی خودرو وصل است که هنوز تکمیل نشده؛ فعلاً همه‌ی خودروها قیمت «پیش‌فرض» را می‌گیرند.</div>' : ''}`;
    } else {
      const base = pr.base || {};
      main = `<div class="grid g4">${P.Price.TYPES.map((t) => `<div class="ptype ${base.type === t.k ? 'on' : ''}" data-act="${editable ? 'pbase' : ''}" data-k="${t.k}"><b>${t.n}</b><span>${t.d}</span></div>`).join('')}</div>
        ${base.type ? `<div class="rule-group mt">${fieldInputs(base, 'base', !editable)}</div>` : ''}`;
    }
    const vend = pr.vendor || {};
    const sample = P.S.ui.priceSample || V.units[0].id;
    const su = V.unit.get(sample);
    const sp = P.Price.forUnit(pr, su);
    return `<div class="card-b stack">
      <div class="row wrap"><div class="field" style="width:280px"><label>قیمت وابسته به متغیر</label><select class="inp sm" data-change="paxis" ${editable ? '' : 'disabled'}><option value="">ندارد (یک قیمت برای همه)</option>${P.opts(vars.map((v) => [v.k, v.n + (v.note ? ' — ' + v.note : '')]), pr.axis)}</select><span class="hint">مثلاً نرخ مصوب کارواش بر اساس تیپ کارواش، یا کارشناسی بر اساس تیپ کارشناسی</span></div>
        <div class="field" style="width:200px"><label>دوره‌ی اعتبار</label><input class="inp sm" data-change="pmeta" data-f="period" value="${esc(pr.period || '')}" placeholder="مثلاً ۱۴۰۵ نیمه‌ی اول" ${editable ? '' : 'disabled'}></div>
        <div class="field" style="width:160px"><label>اطمینان قیمت</label><select class="inp sm" data-change="pmeta" data-f="conf" ${editable ? '' : 'disabled'}>${P.opts([['low', 'کم'], ['mid', 'متوسط'], ['high', 'زیاد']], pr.conf || 'low')}</select></div></div>
      ${main}
      <div class="rule-group"><b class="small">قواعد عرضه برای کسب‌وکار</b><div class="row wrap mt-s">
        <label class="check"><input type="checkbox" data-change="pvend" data-f="editable" ${vend.editable ? 'checked' : ''} ${editable ? '' : 'disabled'}> کسب‌وکار قیمت را خودش تعیین می‌کند</label>
        <label class="check"><input type="checkbox" data-change="pvend" data-f="vip" ${vend.vip ? 'checked' : ''} ${editable ? '' : 'disabled'}> نسخه‌ی VIP مجاز است</label>
        <label class="check"><input type="checkbox" data-change="pvend" data-f="visitOnly" ${vend.visitOnly ? 'checked' : ''} ${editable ? '' : 'disabled'}> «فقط دریافت هزینه‌ی ویزیت» مجاز است</label>
        <label class="row small">حداکثر تخفیف <input class="inp sm ltr" type="number" style="width:80px" data-change="pvend" data-f="maxDiscount" value="${esc(vend.maxDiscount == null ? '' : vend.maxDiscount)}" ${editable ? '' : 'disabled'}> درصد</label></div></div>
      <div class="alert p"><div style="flex:1"><b>پیش‌نمایش برای یک خودرو:</b>
        <select class="inp sm" style="width:260px;display:inline-block;margin:0 8px" data-change="psample">${P.opts(V.units.slice(0, 400).filter((u, i) => i % 4 === 0 || u.id === sample).map((u) => [u.id, V.label(u)]), sample)}</select>
        ${sp ? `<b>${P.Price.fmt(sp)}</b>` : '<span>قیمتی برای این خودرو تعریف نشده</span>'}</div></div>
    </div>`;
  };
  // رویدادهای ویرایشگر قیمت (در صفحه‌ی ویرایشگر استفاده می‌شوند)
  P.priceActs = (getE, redraw) => ({
    act: { pbase: (el) => { const e = getE(); e.price.base = { type: el.dataset.k, values: (e.price.base && e.price.base.values) || {} }; redraw(); } },
    change: {
      paxis: (el) => { const e = getE(); e.price.axis = el.value || undefined; e.price.table = e.price.table || {}; redraw(); },
      ptype: (el) => { const e = getE(); const k = el.dataset.path.slice(2); e.price.table = e.price.table || {}; e.price.table[k] = el.value ? { type: el.value, values: (e.price.table[k] || {}).values || {} } : undefined; redraw(); },
      pval: (el) => {
        const e = getE(); const path = el.dataset.path;
        const sp = path === 'base' ? e.price.base : e.price.table[path.slice(2)];
        const v = el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
        sp.values = sp.values || {}; sp.values[el.dataset.f] = v; redraw(true);
      },
      pmeta: (el) => { getE().price[el.dataset.f] = el.value; redraw(true); },
      pvend: (el) => { const e = getE(); e.price.vendor = e.price.vendor || {}; e.price.vendor[el.dataset.f] = el.type === 'checkbox' ? el.checked : Number(el.value); redraw(true); },
      psample: (el) => { P.S.ui.priceSample = +el.value; redraw(); },
    },
  });
})();
