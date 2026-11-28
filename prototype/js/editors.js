/* ویرایشگرهای مشترک: سازگاری، قیمت، درون‌ریزی/برون‌ریزی، خروجی رکورد */
'use strict';
const COMPAT_EXAMPLES = [
  ['همه‌ی خودروها', { mode: 'all', groups: [], exclude: [] }],
  ['گیربکس اتوماتیک', { mode: 'rules', groups: [[{ t: 'attr', k: 'transmission', v: ['اتوماتیک', 'CVT', 'دوکلاچه'] }]], exclude: [] }],
  ['وانت و شاسی‌بلند', { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['وانت', 'شاسی بلند'] }]], exclude: [] }],
  ['فقط پژو ۲۰۶', () => ({ mode: 'rules', groups: [[{ t: 'veh', v: DB.models.all().filter((m) => /^206/.test(m.n)).map((m) => ({ l: 'm', id: m.id })) }]], exclude: [] })],
  ['سواری بدون ون و وانت', { mode: 'all', groups: [], exclude: [{ t: 'dim', k: 'body', v: ['ون', 'وانت'] }] }],
];

function compatEditor(rule0, rec, onSave, { title = 'ویرایش سازگاری', allowDerived = false, allowSet = true } = {}) {
  let r = JSON.parse(JSON.stringify(rule0 || { mode: 'all', groups: [], exclude: [] }));
  r.groups = r.groups || []; r.exclude = r.exclude || [];
  const m = modal({ title, size: 'xl', sub: rec ? esc(rec.title) : '', body: '<div class="grid" style="grid-template-columns:1fr 340px;gap:20px"><div id="ce-l"></div><div id="ce-r"></div></div>', foot: [{ label: 'ذخیره', cls: 'primary', on: () => { delete r.sug; onSave(r); } }, { label: 'انصراف' }] });
  const L = $('#ce-l', m.body), R = $('#ce-r', m.body);
  const condHTML = (c, gi, ci, ex) => {
    const where = `data-g="${gi}" data-c="${ci}" data-ex="${ex ? 1 : 0}"`;
    let body = '';
    if (c.t === 'dim') {
      const d = DB.dims.get(c.k);
      body = `<select class="inp sm" style="width:150px" data-ch="ck" ${where}>${DB.dims.all().map((x) => `<option value="${x.id}" ${x.id === c.k ? 'selected' : ''}>${x.n}</option>`).join('')}</select><span class="small muted">یکی از</span><div class="row wrap gap4 grow">${(d?.v || []).map((v) => `<label class="chip" style="cursor:pointer"><input type="checkbox" data-ch="cv" ${where} value="${esc(v.n)}" ${c.v.includes(v.n) ? 'checked' : ''}>${esc(v.n)}</label>`).join('')}</div>`;
    } else if (c.t === 'attr') {
      const d = DB.attrdefs.get(c.k);
      body = `<select class="inp sm" style="width:150px" data-ch="ck" ${where}>${DB.attrdefs.all().map((x) => `<option value="${x.id}" ${x.id === c.k ? 'selected' : ''}>${x.n}</option>`).join('')}</select>` + (d?.t === 'num' ? `<select class="inp sm" style="width:90px" data-ch="op" ${where}><option value=">=" ${c.op === '>=' ? 'selected' : ''}>≥</option><option value="<=" ${c.op === '<=' ? 'selected' : ''}>≤</option><option value="between" ${c.op === 'between' ? 'selected' : ''}>بین</option></select><input class="inp sm ltr" style="width:90px" data-ch="n0" ${where} value="${esc(c.v[0] || '')}">${c.op === 'between' ? `<input class="inp sm ltr" style="width:90px" data-ch="n1" ${where} value="${esc(c.v[1] || '')}">` : ''}` : `<span class="small muted">یکی از</span><div class="row wrap gap4 grow">${(d?.opts || []).map((v) => `<label class="chip" style="cursor:pointer"><input type="checkbox" data-ch="cv" ${where} value="${esc(v)}" ${c.v.includes(v) ? 'checked' : ''}>${esc(v)}</label>`).join('')}</div>`);
    } else {
      body = `<div class="row wrap gap4 grow">${c.v.map((x, i) => `<span class="chip brand">${esc(Compat.condText({ t: 'veh', v: [x] }))} <span class="tag-x" data-act="vx" ${where} data-i="${i}">${icon('x', 12)}</span></span>`).join('')}<input class="inp sm" style="width:200px" placeholder="جست‌وجوی برند، مدل یا تیپ…" data-in="vq" ${where}></div><div class="vq-res" ${where} style="width:100%"></div>`;
    }
    return `<div class="cond"><span class="chip">${c.t === 'dim' ? 'طبقه' : c.t === 'attr' ? 'ویژگی' : 'خودروی مشخص'}</span>${body}<button class="btn xs icon ghost" data-act="cdel" ${where}>${icon('trash', 13)}</button></div>`;
  };
  const addRow = (gi, ex) => `<div class="row gap4"><span class="tiny muted">افزودن شرط:</span><button class="btn xs" data-act="cadd" data-g="${gi}" data-ex="${ex ? 1 : 0}" data-t="dim">طبقه</button><button class="btn xs" data-act="cadd" data-g="${gi}" data-ex="${ex ? 1 : 0}" data-t="attr">ویژگی فنی</button><button class="btn xs" data-act="cadd" data-g="${gi}" data-ex="${ex ? 1 : 0}" data-t="veh">خودروی مشخص</button></div>`;
  const drawL = () => {
    const modes = [['all', 'همه‌ی خودروها'], ['rules', 'شرطی'], ...(allowSet ? [['set', 'مجموعه‌ی خودرو']] : []), ...(allowDerived ? [['derived', 'برگرفته از اجزا']] : []), ['none', 'تعریف‌نشده']];
    let body = '';
    if (r.mode === 'rules') body = r.groups.map((g, gi) => `<div class="ruleg">${gi ? '' : ''}<div class="row between mb8"><b class="small">گروه ${fa(gi + 1)} <span class="muted">(همه‌ی شرط‌ها باید برقرار باشد)</span></b><button class="btn xs ghost danger" data-act="gdel" data-g="${gi}">حذف گروه</button></div>${g.map((c, ci) => condHTML(c, gi, ci, false)).join('')}${addRow(gi, false)}</div>${gi < r.groups.length - 1 ? '<div class="or">— یا —</div>' : ''}`).join('') + `<button class="btn sm mt12" data-act="gadd">${icon('plus', 14)} گروه شرط تازه (یا)</button>`;
    if (r.mode === 'set') body = `<div class="field"><label>مجموعه</label><select class="inp" data-ch="set">${DB.vsets.all().map((s) => `<option value="${s.id}" ${s.id === r.set ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select></div><div class="note">«ارجاع» یعنی با تغییر مجموعه، این رکورد هم به‌روز می‌شود. برای مستقل‌کردن، «کپی قاعده» را بزنید.</div><button class="btn sm mt8" data-act="copyset">کپی قاعده‌ی مجموعه در همین رکورد</button>`;
    if (r.mode === 'derived') body = `<div class="alert info">${icon('info', 16)}<div>سازگاری پکیج = اشتراک سازگاری اجزای اجباری. اجزای اختیاری اثری ندارند. می‌توانید یک قاعده‌ی محدودکننده هم اضافه کنید.</div></div><label class="chk mt12"><input type="checkbox" data-ch="lim" ${r.limit ? 'checked' : ''}> محدود کردن با قاعده‌ی خود پکیج</label>${r.limit ? `<div class="mt8 note">قاعده‌ی محدودکننده: ${esc(Compat.describe(r.limit))}</div><button class="btn sm mt8" data-act="editlim">ویرایش قاعده‌ی محدودکننده</button>` : ''}`;
    if (r.mode === 'none') body = `<div class="alert warn">${icon('alert', 16)}<div>رکوردی که سازگاری ندارد در هیچ پرونده‌ی خودرویی نمی‌آید و ارزیابی‌اش رد می‌شود.</div></div>`;
    const excl = ['all', 'rules'].includes(r.mode) ? `<div class="section-title">استثناها (به‌جز)</div><div class="ruleg">${r.exclude.map((c, ci) => condHTML(c, 0, ci, true)).join('') || '<div class="small muted mb8">بدون استثنا</div>'}${addRow(0, true)}</div>` : '';
    L.innerHTML = `<div class="row between mb12">${seg(modes, r.mode, 'mode')}<button class="btn sm ai-btn" data-act="sug">${icon('sparkles', 15)} پیشنهاد از عنوان</button></div><div class="row wrap gap4 mb12"><span class="tiny muted">نمونه‌های آماده:</span>${COMPAT_EXAMPLES.map(([n], i) => `<button class="chip" style="border:0;cursor:pointer" data-act="ex" data-i="${i}">${n}</button>`).join('')}</div>${body}${excl}`;
  };
  const drawR = () => {
    const set = Compat.resolve(r, rec || { comps: [], slots: [] });
    const names = [...set].slice(0, 8).map((id) => Veh.name(DB.units.get(id)));
    const deps = Compat.deps(r);
    R.innerHTML = `<div class="card card-b"><div class="small muted">خودروهای سازگار</div><div style="font-size:30px;font-weight:800">${fa(set.size)}</div><div class="small muted">از ${fa(DB.units.size)} واحد خودرو</div><div class="sep"></div><div class="sentence">${esc(Compat.describe(r))}</div>${deps.map((d) => `<div class="alert warn small mt12">${icon('alert', 16)}<div>این قاعده به «${d.n}» وابسته است که فقط برای ${fa(d.filled)} خودرو ثبت شده؛ بقیه فعلاً سازگار حساب نمی‌شوند.</div></div>`).join('')}${r.legacy ? `<div class="alert warn small mt12">${icon('alert', 16)}<div>سازگاری قدیمی «کلاس ${r.legacy.map(faDigits).join('، ')}» هنوز به طبقه‌ای نگاشت نشده است.</div></div>` : ''}<div class="section-title">نمونه</div><div class="small" style="line-height:2">${names.map(esc).join('، ') || '<span class="faint">—</span>'}${set.size > 8 ? ' و …' : ''}</div><button class="btn sm mt12" data-act="saveset">${icon('layers', 14)} ذخیره به‌عنوان مجموعه</button></div>`;
  };
  const draw = () => { drawL(); drawR(); };
  const C = (el) => { const g = +el.dataset.g, ci = +el.dataset.c, ex = el.dataset.ex === '1'; return ex ? r.exclude[ci] : r.groups[g][ci]; };
  bind(m.body, {
    mode: (el) => { r.mode = el.dataset.v; if (r.mode === 'rules' && !r.groups.length) r.groups = [[{ t: 'dim', k: 'body', v: [] }]]; if (r.mode === 'set' && !r.set) r.set = DB.vsets.all()[0]?.id; draw(); },
    ex: (el) => { const e = COMPAT_EXAMPLES[+el.dataset.i][1]; r = JSON.parse(JSON.stringify(typeof e === 'function' ? e() : e)); draw(); },
    gadd: () => { r.groups.push([{ t: 'dim', k: 'body', v: [] }]); draw(); },
    gdel: (el) => { r.groups.splice(+el.dataset.g, 1); draw(); },
    cadd: (el) => { const c = el.dataset.t === 'dim' ? { t: 'dim', k: 'body', v: [] } : el.dataset.t === 'attr' ? { t: 'attr', k: 'transmission', v: [] } : { t: 'veh', v: [] }; if (el.dataset.ex === '1') r.exclude.push(c); else r.groups[+el.dataset.g].push(c); draw(); },
    cdel: (el) => { if (el.dataset.ex === '1') r.exclude.splice(+el.dataset.c, 1); else r.groups[+el.dataset.g].splice(+el.dataset.c, 1); draw(); },
    ck: (el) => { const c = C(el); c.k = el.value; c.v = []; delete c.op; if (c.t === 'attr' && DB.attrdefs.get(c.k)?.t === 'num') { c.op = '>='; } draw(); },
    cv: (el) => { const c = C(el); c.v = el.checked ? [...c.v, el.value] : c.v.filter((x) => x !== el.value); drawR(); },
    op: (el) => { C(el).op = el.value; draw(); }, n0: (el) => { C(el).v[0] = el.value; drawR(); }, n1: (el) => { C(el).v[1] = el.value; drawR(); },
    vq: debounce((el) => {
      const box = el.parentElement.parentElement.querySelector('.vq-res'); const q = normFa(el.value); if (q.length < 2) { box.innerHTML = ''; return; }
      const bs = DB.brands.all().filter((b) => normFa(b.n + ' ' + b.en).includes(q)).slice(0, 3), ms = DB.models.all().filter((x) => normFa(x.n + ' ' + x.en + ' ' + (Veh.bmap.get(x.b)?.n || '')).includes(q)).slice(0, 5), us = Veh.search(q, 5);
      const where = `data-g="${el.dataset.g}" data-c="${el.dataset.c}" data-ex="${el.dataset.ex}"`;
      box.innerHTML = `<div class="row wrap gap4 mt8">${bs.map((b) => `<button class="chip" style="border:0;cursor:pointer" data-act="vpick" ${where} data-l="b" data-id="${b.id}">برند: ${esc(b.n)}</button>`).join('')}${ms.map((x) => `<button class="chip" style="border:0;cursor:pointer" data-act="vpick" ${where} data-l="m" data-id="${x.id}">مدل: ${esc(Veh.bmap.get(x.b)?.n)} ${esc(x.n)}</button>`).join('')}${us.map((u) => `<button class="chip" style="border:0;cursor:pointer" data-act="vpick" ${where} data-l="u" data-id="${u.id}">تیپ: ${esc(Veh.name(u))}</button>`).join('')}</div>`;
    }, 200),
    vpick: (el) => { const c = C(el); if (!c.v.some((x) => x.id === el.dataset.id)) c.v.push({ l: el.dataset.l, id: el.dataset.id }); draw(); },
    vx: (el) => { C(el).v.splice(+el.dataset.i, 1); draw(); },
    set: (el) => { r.set = el.value; drawR(); },
    copyset: () => { const s = DB.vsets.get(r.set); if (s) { r = JSON.parse(JSON.stringify(s.rule)); draw(); } },
    lim: (el) => { r.limit = el.checked ? { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: [] }]], exclude: [] } : null; draw(); },
    editlim: () => compatEditor(r.limit, null, (x) => { r.limit = x; draw(); }, { title: 'قاعده‌ی محدودکننده‌ی پکیج' }),
    sug: () => { const s = rec && compatSuggest(rec.title); if (s) { r = s; toast('پیشنهاد AI بار شد؛ پیش از ذخیره بررسی کنید.', { icon: 'sparkles' }); } else toast('در عنوان نشانه‌ای برای محدود کردن سازگاری نبود؛ «همه‌ی خودروها» پیشنهاد می‌شود.', { icon: 'sparkles' }); draw(); },
    saveset: async () => { const n = await promptBox('مجموعه‌ی خودرو', 'نام مجموعه', ''); if (!n) return; const s = DB.vsets.add({ id: uid('vs'), n, rule: JSON.parse(JSON.stringify(r)), ref: rec ? [rec.id] : [] }); toast(`مجموعه‌ی «${esc(s.n)}» ساخته شد.`); },
  });
  draw();
}

/* ---------- ویرایشگر لایه‌ی قیمت ---------- */
function axisOptions(axis) { if (!axis) return []; const d = DB.dims.get(axis); if (d) return d.v.map((v) => v.n); return DB.attrdefs.get(axis)?.opts || []; }
function priceEditor(rec, onSave) {
  const p = JSON.parse(JSON.stringify(rec.price || { on: true, items: [], rules: {} }));
  p.rules = p.rules || {};
  let pv = DB.units.all().find((u) => /206/.test(Veh.model(u)?.n || '')) || DB.units.all()[0], pvProv = '';
  const psc = {}; // استان انتخاب‌شده برای ویرایش هر قلم
  const SC = (i) => { const it = p.items[i], k = psc[i]; if (!k) return it; it.byProv = it.byProv || {}; return (it.byProv[k] = it.byProv[k] || {}); };
  const provBlock = (it, i) => { const has = Object.keys(it.byProv || {}).filter((k) => it.byProv[k].table || it.byProv[k].vals); const k = psc[i] || ''; return `<div class="section-title" style="margin-top:14px">${icon('map', 14)} قیمت به تفکیک استان <span class="tiny muted">— برای نرخ‌های مصوب اتحادیه‌ها که در هر استان فرق دارد</span></div><div class="provgrid"><button class="${!k ? 'on' : ''} has" data-act="psel" data-i="${i}" data-v=""><span>سراسری (پیش‌فرض)</span><b>${icon('check', 12)}</b></button>${PROVINCES.map(([c, n]) => `<button class="${has.includes(c) ? 'has' : ''} ${k === c ? 'on' : ''}" data-act="psel" data-i="${i}" data-v="${c}"><span>${n}</span>${has.includes(c) ? `<span class="tiny">${it.byProv[c].demo ? 'نمونه' : 'جدا'}</span>` : '<span class="tiny faint">ارث</span>'}</button>`).join('')}</div>${k ? `<div class="alert ${has.includes(k) ? 'brand' : 'info'} small mt8">${icon('map', 15)}<div class="grow">${has.includes(k) ? `استان «${provName(k)}» جدول جدا دارد${it.byProv[k].demo ? ' (نمونه‌ی نمایشی)' : ''}. خانه‌های خالی از سراسری ارث می‌برند.` : `استان «${provName(k)}» هنوز از قیمت سراسری ارث می‌برد. با ویرایش هر خانه یا دکمه‌های زیر جدول جدا ساخته می‌شود.`}</div><button class="btn xs" data-act="pcopy" data-i="${i}">کپی از سراسری</button><button class="btn xs" data-act="ppct" data-i="${i}">٪ تغییر نسبت به سراسری</button>${has.includes(k) ? `<button class="btn xs ghost danger" data-act="pdel" data-i="${i}">حذف (ارث از سراسری)</button>` : ''}</div>` : ''}`; };
  const m = modal({ title: 'لایه‌ی قیمت', sub: esc(rec.title), size: 'xl', body: '<div class="grid" style="grid-template-columns:1fr 320px;gap:20px"><div id="pe-l"></div><div id="pe-r"></div></div>', foot: [{ label: 'ذخیره', cls: 'primary', on: () => onSave(p) }, { label: 'انصراف' }] });
  const L = $('#pe-l', m.body), R = $('#pe-r', m.body);
  const fieldsHTML = (model, vals, path) => Price.model(model).f.map(([k, n, t]) => `<div class="field" style="margin:0"><label class="tiny">${n}</label><input class="inp sm ${t === 'text' ? '' : 'ltr'}" data-ch="val" data-path="${path}" data-k="${k}" value="${esc(vals?.[k] ?? '')}"></div>`).join('') || '<span class="small muted">مقدار ندارد</span>';
  const drawL = () => {
    L.innerHTML = `<div class="row between mb12"><label class="row">${sw(p.on, 'on')}<b>لایه‌ی قیمت برای این رکورد</b></label><span class="small muted">${rec.kind === 'product' ? 'پیش‌فرض محصولات: قیمت بیرون از کاتالوگ' : ''}</span></div>`
      + (p.on ? p.items.map((it, i) => `<div class="card card-b mb12"><div class="row gap12 wrap"><div class="field" style="margin:0;width:120px"><label class="tiny">نقش</label><select class="inp sm" data-ch="role" data-i="${i}">${Object.entries(PRICE_ROLES).map(([k, n]) => `<option value="${k}" ${k === it.role ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field" style="margin:0;width:170px"><label class="tiny">مدل قیمت</label><select class="inp sm" data-ch="model" data-i="${i}">${PRICE_MODELS.map((x) => `<option value="${x.k}" ${x.k === it.model ? 'selected' : ''}>${x.n}</option>`).join('')}</select></div><div class="field" style="margin:0;width:190px"><label class="tiny">وابسته به</label><select class="inp sm" data-ch="axis" data-i="${i}"><option value="">همه‌ی خودروها یکسان</option><optgroup label="طبقه‌ی خودرو">${DB.dims.all().map((d) => `<option value="${d.id}" ${d.id === it.axis ? 'selected' : ''}>${d.n}</option>`).join('')}</optgroup><optgroup label="ویژگی فنی">${DB.attrdefs.all().filter((a) => a.t === 'enum').map((d) => `<option value="${d.id}" ${d.id === it.axis ? 'selected' : ''}>${d.n}</option>`).join('')}</optgroup></select></div><span class="grow"></span><button class="btn xs ghost danger" data-act="del" data-i="${i}">${icon('trash', 13)}</button></div>`
        + (['approved', 'fixed', 'min', 'tolerance', 'range'].includes(it.model) || Object.keys(it.byProv || {}).length ? provBlock(it, i) : '')
        + (it.axis ? `<div class="tbl-wrap mt12" style="max-height:260px"><table class="tbl"><thead><tr><th>${DB.dims.get(it.axis)?.n || DB.attrdefs.get(it.axis)?.n}</th><th>مقدار ${psc[i] ? '— ' + provName(psc[i]) : '— سراسری'}</th></tr></thead><tbody>${[...axisOptions(it.axis), '*'].map((v) => { const key = Object.keys(it.table || {}).find((k) => normFa(faDigits(k)) === normFa(faDigits(v))) || v; const own = SC(i).table?.[key]; return `<tr><td>${v === '*' ? '<span class="muted">بقیه (پیش‌فرض)</span>' : esc(v)}</td><td><div class="row gap4">${fieldsHTML(it.model, own || (psc[i] ? null : it.table?.[key]), i + '|' + key)}${psc[i] && !own && it.table?.[key] ? `<span class="tiny faint">ارث: ${Price.valText(it.model, it.table[key])}</span>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="row gap12 mt12">${fieldsHTML(it.model, SC(i).vals || (psc[i] ? null : it.vals), i + '|')}</div>`)
        + `<div class="row gap12 mt12 small"><span class="muted">دوره:</span><input class="inp sm" style="width:150px" data-ch="period" data-i="${i}" value="${esc(it.period || '')}"><span class="muted">منبع:</span><select class="inp sm" style="width:120px" data-ch="src" data-i="${i}">${[['file', 'فایل'], ['union', 'اتحادیه'], ['scrape', 'اسکرپ بازار'], ['manual', 'دستی'], ['ai', 'AI']].map(([k, n]) => `<option value="${k}" ${k === it.src ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="muted">اطمینان:</span><select class="inp sm" style="width:100px" data-ch="conf" data-i="${i}">${[['low', 'کم'], ['mid', 'متوسط'], ['high', 'زیاد']].map(([k, n]) => `<option value="${k}" ${k === it.conf ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>`).join('') + `<button class="btn sm" data-act="add">${icon('plus', 14)} قلم قیمت تازه (مثلاً تخفیف یا VIP)</button>`
        + `<div class="section-title">قواعد عرضه برای کسب‌وکار</div><div class="grid g2"><label class="row small">${sw(p.rules.vendorSets, 'r_vs')} کسب‌وکار قیمت را تعیین می‌کند</label><label class="row small">${sw(p.rules.visitOnly, 'r_vo')} «فقط هزینه‌ی ویزیت» مجاز است</label><div class="field"><label>سقف تخفیف (٪)</label><input class="inp sm ltr" data-ch="r_md" value="${esc(p.rules.maxDisc ?? '')}"></div><div class="field"><label>سقف افزایش VIP (٪)</label><input class="inp sm ltr" data-ch="r_mv" value="${esc(p.rules.maxVip ?? '')}"></div><div class="field"><label>نوع پرداخت</label><select class="inp sm" data-ch="r_pay"><option value="full" ${p.rules.payment === 'full' ? 'selected' : ''}>کامل آنلاین</option><option value="reserve" ${p.rules.payment === 'reserve' ? 'selected' : ''}>فقط هزینه‌ی رزرو</option></select></div></div>` : `<div class="alert info">${icon('info', 16)}<div>این رکورد در کاتالوگ قیمت ندارد. اسکیمای خروجی فیلد قیمت را خالی می‌گذارد و کسب‌وکار قیمت را در پنل خودش تعیین می‌کند.</div></div>`);
  };
  const drawR = () => {
    const pr = Price.forUnit({ ...rec, price: p }, pv, pvProv);
    R.innerHTML = `<div class="card card-b"><div class="small muted mb8">پیش‌نمایش برای یک خودرو</div><input class="inp sm" placeholder="جست‌وجوی خودرو…" data-in="pvq"><div id="pvres" class="row wrap gap4 mt8"></div><div class="field mt8"><label class="tiny">استان</label><select class="inp sm" data-ch="pvp"><option value="">سراسری</option>${PROVINCES.map(([c, n]) => `<option value="${c}" ${c === pvProv ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="sep"></div><b>${esc(Veh.name(pv))}</b><div class="tiny muted">${Veh.dimVal(pv, 'carwash')?.n || ''} • ${Veh.dimVal(pv, 'origin')?.n || ''}</div><div style="font-size:20px;font-weight:800;margin-top:10px">${pr.text}</div>${pr.key ? `<div class="tiny muted">خانه‌ی جدول: ${esc(pr.key)}</div>` : ''}<div class="tiny muted">${pr.prov ? 'جدول استانی «' + provName(pr.prov) + '»' : pvProv ? 'این استان جدول جدا ندارد؛ از سراسری' : 'قیمت سراسری'}</div><div class="sep"></div><div class="small muted">در خروجی «درون‌ریزی خدمات پنل» این لایه به <span class="ltr">pricing_mode / min_price / max_discount_percent</span> نگاشت می‌شود.</div></div>`;
  };
  const draw = () => { drawL(); drawR(); };
  bind(m.body, {
    on: () => { p.on = !p.on; if (p.on && !p.items.length) p.items.push({ id: uid('p'), role: 'base', model: 'fixed', vals: {}, period: PERIOD, src: 'manual', conf: 'mid' }); draw(); },
    add: () => { p.items.push({ id: uid('p'), role: 'discount', model: 'discount', vals: {}, period: PERIOD, src: 'manual', conf: 'mid' }); draw(); },
    del: (el) => { p.items.splice(+el.dataset.i, 1); draw(); },
    role: (el) => { p.items[+el.dataset.i].role = el.value; },
    model: (el) => { const it = p.items[+el.dataset.i]; it.model = el.value; draw(); },
    axis: (el) => { const it = p.items[+el.dataset.i]; it.axis = el.value || null; if (it.axis) { it.table = it.table || {}; } else delete it.table; draw(); },
    val: (el) => { const [i, key] = el.dataset.path.split('|'); const it = p.items[+i]; const t = Price.model(it.model).f.find((f) => f[0] === el.dataset.k)?.[2]; const v = t === 'text' ? el.value : (el.value === '' ? null : Number(String(el.value).replace(/[^\d.]/g, ''))); const tg = SC(+i); if (psc[+i]) Object.assign(tg, { src: 'manual', by: Auth.user?.name, ts: Date.now(), demo: false }); if (key) { tg.table = tg.table || {}; tg.table[key] = { ...(tg.table[key] || {}), [el.dataset.k]: v }; } else tg.vals = { ...(tg.vals || {}), [el.dataset.k]: v }; drawR(); },
    psel: (el) => { psc[+el.dataset.i] = el.dataset.v; drawL(); },
    pcopy: (el) => { const i = +el.dataset.i, it = p.items[i]; it.byProv = it.byProv || {}; it.byProv[psc[i]] = { table: it.table ? JSON.parse(JSON.stringify(it.table)) : undefined, vals: it.vals ? { ...it.vals } : undefined, src: 'manual', by: Auth.user?.name, ts: Date.now() }; drawL(); drawR(); },
    ppct: async (el) => { const i = +el.dataset.i, it = p.items[i]; const v = await promptBox('تغییر درصدی نسبت به سراسری', `برای استان «${provName(psc[i])}» (مثلاً -10 یا 15)`, '-10'); if (v == null) return; const k = 1 + (+String(v).replace(/[^\d.-]/g, '') || 0) / 100; const r = (x) => x == null ? x : Math.round((x * k) / 10000) * 10000; it.byProv = it.byProv || {}; it.byProv[psc[i]] = { table: it.table ? Object.fromEntries(Object.entries(it.table).map(([a, b]) => [a, { ...b, amount: r(b.amount), min: r(b.min) }])) : undefined, vals: it.vals ? Object.fromEntries(Object.entries(it.vals).map(([a, b]) => [a, typeof b === 'number' ? r(b) : b])) : undefined, src: 'manual', by: Auth.user?.name, ts: Date.now() }; drawL(); drawR(); },
    pdel: (el) => { const i = +el.dataset.i; delete p.items[i].byProv[psc[i]]; drawL(); drawR(); },
    pvp: (el) => { pvProv = el.value; drawR(); },
    period: (el) => { p.items[+el.dataset.i].period = el.value; }, src: (el) => { p.items[+el.dataset.i].src = el.value; }, conf: (el) => { p.items[+el.dataset.i].conf = el.value; },
    r_vs: () => { p.rules.vendorSets = !p.rules.vendorSets; drawL(); }, r_vo: () => { p.rules.visitOnly = !p.rules.visitOnly; drawL(); },
    r_md: (el) => { p.rules.maxDisc = el.value ? +el.value : null; }, r_mv: (el) => { p.rules.maxVip = el.value ? +el.value : null; }, r_pay: (el) => { p.rules.payment = el.value; },
    pvq: debounce((el) => { $('#pvres', R).innerHTML = Veh.search(el.value, 6).map((u) => `<button class="chip" style="border:0;cursor:pointer" data-act="pv" data-id="${u.id}">${esc(Veh.name(u))}</button>`).join(''); }, 200),
    pv: (el) => { pv = DB.units.get(el.dataset.id); drawR(); },
  });
  draw();
}

/* ---------- درون‌ریزی / برون‌ریزی مشترک ---------- */
const IO_SPECS = {
  vehicles: { n: 'خودروها', key: 'brand_slug + model_slug + type_slug', cols: [['brand', 'برند (فارسی)', true, 'پژو'], ['brand_en', 'برند (انگلیسی)', false, 'Peugeot'], ['brand_slug', 'اسلاگ برند', true, 'peugeot'], ['model', 'مدل', true, '206'], ['model_slug', 'اسلاگ مدل', true, '206'], ['type', 'تیپ', false, 'تیپ 5'], ['type_slug', 'اسلاگ تیپ', false, 'type-5'], ['body_type', 'کلاس بدنه', false, 'هاچ‌بک'], ['carwash_type', 'تیپ کارواش', false, 'تیپ 2'], ['inspection_type', 'تیپ کارشناسی', false, 'محصولات ایران خودرو …'], ['transmission', 'نوع گیربکس', false, 'دستی'], ['fuel', 'نوع سوخت', false, 'بنزین']], rows: () => DB.units.all().slice(0, 300).map((u) => ({ brand: Veh.brand(u)?.n, brand_slug: Veh.brand(u)?.s, model: Veh.model(u)?.n, model_slug: Veh.model(u)?.s, type: u.n, type_slug: u.s, body_type: Veh.dimVal(u, 'body')?.n || '', carwash_type: Veh.dimVal(u, 'carwash')?.n || '', transmission: Veh.attr(u, 'transmission')?.v || '' })) },
  dims: { n: 'طبقه‌ها و مقادیرشان', key: 'dimension + slug', cols: [['dimension', 'کلید طبقه', true, 'body'], ['value', 'مقدار فارسی', true, 'شاسی بلند'], ['value_en', 'مقدار انگلیسی', false, 'SUV'], ['slug', 'اسلاگ', true, 'suv']], rows: () => DB.dims.all().flatMap((d) => d.v.map((v) => ({ dimension: d.id, value: v.n, value_en: v.en, slug: v.s }))) },
  services: { n: 'خدمات', key: 'slug', cols: [['slug', 'اسلاگ', true, 'engine-oil-change'], ['title', 'عنوان', true, 'تعویض روغن موتور'], ['category_slug', 'زیردسته', true, 'oil-change'], ['short_description', 'توضیح کوتاه', false, '…'], ['pricing_mode', 'حالت قیمت', false, 'vendor_set'], ['min_price', 'حداقل قیمت', false, '210000']], rows: () => DB.services.all().map((s) => ({ slug: s.slug, title: s.title, category_slug: DB.tax.get(s.cat)?.s, short_description: s.short, stage: s.stage })) },
  packages: { n: 'پکیج‌ها', key: 'slug', cols: [['slug', 'اسلاگ', true, 'oil-and-filters-package'], ['name', 'نام', true, 'پکیج تعویض روغن و فیلترها'], ['group', 'گروه', true, 'G01'], ['services', 'اجزای خدمت (JSON)', true, '[{"slug":"engine-oil-change","required":true}]'], ['price_model', 'مدل قیمت', true, 'sum']], rows: () => DB.packages.all().map((p) => ({ slug: p.slug, name: p.title, group: p.grp, services: p.comps.map((c) => ({ slug: c.slug, required: c.req })), stage: p.stage })) },
  products: { n: 'محصولات (داده‌ی خام)', key: 'source_url یا slug', cols: [['title', 'عنوان', true, 'فیلتر روغن …'], ['price', 'قیمت', false, '385000'], ['category', 'دسته', false, 'oil-filter'], ['brand', 'برند', false, '—'], ['images', 'تصاویر (با ; جدا)', false, 'a.jpg;b.jpg'], ['compat_text', 'متن سازگاری', false, 'پژو ۲۰۶، ۲۰۷']], rows: () => DB.products.all().map((p) => ({ slug: p.slug, title: p.title, category: DB.tax.get(p.cat)?.s, brand: p.brand, stage: p.stage })) },
  taxonomy: { n: 'گروه‌ها و دسته‌ها', key: 'id', cols: [['id', 'شناسه', true, 'G01-C01'], ['kind', 'نوع گره', true, 'category'], ['name', 'نام', true, 'تعویض روغن'], ['slug', 'اسلاگ', true, 'oil-change'], ['parent', 'والد', true, 'G01']], rows: () => DB.tax.all().filter((n) => ['group', 'category', 'pgroup', 'pcat', 'seller'].includes(n.k)).map((n) => ({ id: n.id, kind: n.k, name: n.n, slug: n.s, parent: n.p })) },
  relations: { n: 'روابط', key: 'type + from + to', cols: [['type', 'نوع رابطه', true, 'use'], ['from', 'از (شناسه)', true, 'G01-C01'], ['to', 'به (شناسه)', true, 'P01-C01'], ['note', 'یادداشت', false, '']], rows: () => DB.rels.all().slice(0, 400).map((e) => ({ type: e.t, from: e.a, to: e.b })) },
  reltypes: { n: 'نوع‌های رابطه', key: 'id', cols: [['id', 'کلید', true, 'consumes'], ['name', 'نام', true, 'کالای مصرفی'], ['from', 'از', true, 'زیردسته'], ['to', 'به', true, 'دسته‌ی کالا'], ['logic', 'منطق', false, '…']], rows: () => DB.reltypes.all().map((t) => ({ id: t.id, name: t.n, from: t.from, to: t.to, origin: t.origin, logic: t.logic })) },
  prices: { n: 'جدول‌های قیمت', key: 'record + axis_value', cols: [['record', 'اسلاگ رکورد', true, 'wash-and-vacuum'], ['axis', 'متغیر', false, 'carwash'], ['axis_value', 'مقدار متغیر', false, 'تیپ ۱'], ['model', 'مدل قیمت', true, 'approved'], ['amount', 'مبلغ (تومان)', true, '500000'], ['period', 'دوره', false, '۱۴۰۵ نیمه‌ی اول']], rows: () => DB.packages.all().filter((p) => p.price.items[0]?.table).flatMap((p) => Object.entries(p.price.items[0].table).map(([k, v]) => ({ record: p.slug, axis: p.price.items[0].axis, axis_value: k, model: 'approved', amount: v.amount, period: p.price.items[0].period }))) },
  vsets: { n: 'مجموعه‌های خودرو', key: 'id', cols: [['id', 'شناسه', true, 'vs1'], ['name', 'نام', true, 'وانت و شاسی‌بلند'], ['rule', 'قاعده (JSON)', true, '{"mode":"rules",…}']], rows: () => DB.vsets.all().map((s) => ({ id: s.id, name: s.n, rule: s.rule })) },
  workflows: { n: 'جریان‌های کار', key: 'id', cols: [['id', 'شناسه', true, 'wf1'], ['definition', 'تعریف کامل (JSON)', true, '{…}']], rows: () => DB.workflows.all() },
  frameworks: { n: 'چارچوب‌های ارزیابی', key: 'id', cols: [['id', 'شناسه', true, 'fw-service'], ['criteria', 'معیارها (JSON)', true, '[…]']], rows: () => DB.frameworks.all() },
  schemas: { n: 'اسکیماها', key: 'id', cols: [['id', 'شناسه', true, 'sc-svc-final'], ['fields', 'فیلدها (JSON)', true, '[…]']], rows: () => DB.schemas.all() },
  roles: { n: 'نقش‌ها و دسترسی‌ها', key: 'id', cols: [['id', 'شناسه', true, 'editor'], ['name', 'نام', true, 'ویراستار'], ['perms', 'ماتریس (JSON)', true, '{…}']], rows: () => DB.roles.all() },
};
function ioDialog(key, startTab = 'import') {
  const s = IO_SPECS[key]; if (!s) return;
  let tab = startTab, fmt = 'json', step = 0;
  const m = modal({ title: `درون‌ریزی و برون‌ریزی — ${s.n}`, size: 'lg', body: '<div id="io"></div>' });
  const box = $('#io', m.body);
  const sample = () => s.cols.reduce((o, [k, , , ex]) => ({ ...o, [k]: ex }), {});
  const draw = () => {
    const spec = `<div class="section-title">استاندارد ستون‌ها</div>${tableHTML([{ label: 'ستون', r: (c) => `<span class="ltr">${c[0]}</span>` }, { label: 'معنا', r: (c) => c[1] }, { label: 'اجباری', r: (c) => c[2] ? '<span class="chip err">بله</span>' : '<span class="faint">—</span>' }, { label: 'نمونه', r: (c) => `<span class="small muted">${esc(c[3])}</span>` }], s.cols.map((c, i) => ({ id: i, ...c })))}<div class="note mt8">کلید تطبیق: <span class="ltr">${esc(s.key)}</span> — رکورد موجود به‌روزرسانی می‌شود، چیزی بی‌پرسش حذف نمی‌شود.</div>`;
    if (tab === 'import') {
      box.innerHTML = tabsHTML([['import', 'درون‌ریزی'], ['export', 'برون‌ریزی']], tab) + (step === 0 ? `<div class="grid g2"><div class="card card-b"><b>۱. فایل نمونه را بگیرید</b><p class="small muted">Excel (با برگه‌ی راهنما)، CSV یا JSON، پرشده با نمونه‌ی واقعی.</p><div class="row"><button class="btn sm" data-act="smp" data-f="csv">CSV</button><button class="btn sm" data-act="smp" data-f="json">JSON</button><button class="btn sm" data-act="smp" data-f="xlsx">Excel</button></div></div><div class="card card-b"><b>۲. فایل خودتان را انتخاب کنید</b><p class="small muted">ستون‌ها خودکار تشخیص داده و نگاشت می‌شوند؛ برای سرستون‌های ناآشنا از AI کمک بگیرید.</p><label class="btn primary sm">${icon('upload', 15)} انتخاب فایل<input type="file" hidden data-ch="file" accept=".csv,.json,.xlsx"></label> <button class="btn sm" data-act="fake">استفاده از نمونه</button></div></div>${spec}`
        : `<div class="alert ok">${icon('check', 16)}<div>فایل خوانده شد: ${fa(12)} ردیف. ستون‌ها نگاشت شدند؛ ۱ ستون ناشناخته («یادداشت فروشنده») نگه داشته می‌شود.</div></div><div class="grid g4 mt12">${[['تازه', 7, 'ok'], ['تغییرکرده', 4, 'info'], ['تکراری بی‌تغییر', 0, ''], ['مشکل‌دار', 1, 'err']].map(([l, n, c]) => `<div class="card card-b"><div class="small muted">${l}</div><b style="font-size:20px">${fa(n)}</b></div>`).join('')}</div><div class="alert err mt12">${icon('alert', 16)}<div>ردیف ۹: ستون اجباری «${esc(s.cols[0][1])}» خالی است؛ وارد نمی‌شود.</div></div><div class="row mt16"><button class="btn primary" data-act="go">${icon('upload', 15)} ورود ${fa(11)} ردیف در پس‌زمینه</button><button class="btn" data-act="back">بازگشت</button></div>`);
    } else {
      const rows = s.rows();
      box.innerHTML = tabsHTML([['import', 'درون‌ریزی'], ['export', 'برون‌ریزی']], tab) + `<div class="row mb12">${seg([['json', 'JSON'], ['csv', 'CSV'], ['xlsx', 'Excel']], fmt, 'fmt')}<span class="grow"></span><span class="small muted">${fa(rows.length)} ردیف</span><button class="btn primary sm" data-act="dl">${icon('download', 15)} دانلود</button></div><pre class="code" style="min-height:0;max-height:300px">${esc(fmt === 'csv' ? toCSV(rows.slice(0, 20).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v])))) : JSON.stringify(rows.slice(0, 3), null, 2))}</pre><div class="note mt8">پیش‌نمایش چند ردیف اول. همین ستون‌ها دوباره قابل درون‌ریزی‌اند.</div>`;
    }
  };
  bind(m.body, {
    tab: (el) => { tab = el.dataset.v; draw(); }, fmt: (el) => { fmt = el.dataset.v; draw(); },
    smp: (el) => { const f = el.dataset.f; const rows = [sample()]; if (f === 'csv') download(`${key}-sample.csv`, toCSV(rows), 'text/csv'); else if (f === 'json') download(`${key}-sample.json`, JSON.stringify(rows, null, 2)); else { download(`${key}-sample.csv`, toCSV(rows), 'text/csv'); toast('در پروتوتایپ نسخه‌ی CSV فایل Excel دانلود شد.'); } },
    file: () => { step = 1; draw(); }, fake: () => { step = 1; draw(); }, back: () => { step = 0; draw(); },
    go: () => { m.close(); Jobs.start({ type: 'import', title: `درون‌ریزی ${s.n} (۱۱ ردیف)`, total: 11, speed: 2, onStep: (i) => `ردیف ${faDigits(i + 1)} ← ${key === 'products' ? 'داده‌ی خام' : 'اعمال و ریویژن'}` }); toast('درون‌ریزی در مرکز فعالیت‌ها شروع شد.'); },
    dl: () => { const rows = s.rows(); if (fmt === 'csv' || fmt === 'xlsx') download(`${key}.csv`, toCSV(rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v])))), 'text/csv'); else download(`${key}.json`, JSON.stringify(rows, null, 2)); Log.add('info', `برون‌ریزی ${s.n} (${fa(rows.length)} ردیف، ${fmt})`, 'ui'); },
  });
  draw();
}
const ioButtons = (key) => `<button class="btn" data-io="${key}" data-tab="import">${icon('upload', 16)} درون‌ریزی</button><button class="btn" data-io="${key}" data-tab="export">${icon('download', 16)} برون‌ریزی</button>`;
document.addEventListener('click', (e) => { const b = e.target.closest('[data-io]'); if (b) { e.preventDefault(); ioDialog(b.dataset.io, b.dataset.tab); } });

/* ---------- خروجی رکورد(ها) ---------- */
function recordOut(r, layer, shape) {
  if (layer === 'raw') return RAW.products.get(r.id) || RAW.services.get(r.id) || RAW.packages.get(r.id) || { note: CAT.has(r.id) ? 'داده‌ی خام ندارد؛ از کاتالوگ نهایی وارد شده است' : 'داده‌ی خام ندارد (ساخت دستی)' };
  if (layer === 'catalog') return CAT.get(r.id)?.data || { note: 'این رکورد هنوز در کاتالوگ نهایی نیست' };
  const units = [...Compat.resolve(r.compat, r)];
  const compat = shape === 'rule' ? r.compat : shape === 'class' ? { compatibility_mode: r.compat?.mode === 'all' ? 'all_vehicles' : 'class', vehicle_class_ids: r.compat?.legacy || [] } : (r.compat?.mode === 'all' ? 'all' : units.slice(0, 50).map((id) => Veh.path(DB.units.get(id))));
  const it = Price.item(r);
  const base = { id: r.id, kind: r.kind, slug: r.slug, title: r.title, short_description: r.short, long_description: r.long, category_slug: DB.tax.get(r.cat)?.s || null, images: (r.images || []).map((i) => i.key), compatibility: compat, compatible_count: units.length, price: r.price?.on ? { model: it?.model, role: it?.role, axis: it?.axis || null, values: it?.table || it?.vals || null, period: it?.period, vendor_rules: r.price.rules } : null, stage: r.stage, release: r.rel || null };
  if (r.kind === 'service') Object.assign(base, { specifications: r.specs, includes: r.inc, excludes: r.exc, user_dos: r.udo, vendor_dos: r.vdo });
  if (r.kind === 'package') Object.assign(base, { package_kind: r.pkgKind, services: r.comps.map((c) => ({ slug: c.slug, required: c.req })), products: r.slots.map((s) => ({ category: s.catSlug, required: s.req, catalog_products: s.items.map((i) => i.replace('prd-', '')) })), duration_minutes: r.dur });
  if (r.kind === 'product') Object.assign(base, { brand: r.brand, unit: r.unit, specifications: r.specs });
  return base;
}
function exportDialog(recs) {
  let fmt = 'json', layer = 'work', shape = 'expanded', imgs = true;
  const kind = recs[0]?.kind;
  const tpls = DB.templates.all().filter((t) => t.kind === kind);
  const m = modal({ title: recs.length === 1 ? `خروجی «${esc(recs[0].title)}»` : `خروجی ${fa(recs.length)} ${KINDS[kind]?.n || 'رکورد'}`, size: 'lg', body: '<div id="ex"></div>' });
  const draw = () => {
    const out = recs.length === 1 ? recordOut(recs[0], layer, shape) : recs.slice(0, 2).map((r) => recordOut(r, layer, shape));
    $('#ex', m.body).innerHTML = `<div class="grid g2"><div class="field"><label>قالب فایل</label>${seg([['json', 'JSON'], ['csv', 'CSV'], ['xlsx', 'Excel']], fmt, 'fmt')}</div><div class="field"><label>لایه</label>${seg([['work', 'پیش‌نویس کاری'], ['raw', 'داده‌ی خام'], ['catalog', 'آخرین نسخه‌ی کاتالوگ']], layer, 'layer')}</div><div class="field"><label>شکل سازگاری</label>${seg([['expanded', 'فهرست خودروها'], ['rule', 'قاعده'], ['class', 'قالب پنل']], shape, 'shape')}</div><div class="field"><label>اسکیما یا قالب</label><select class="inp sm"><option>همه‌ی فیلدهای لایه</option>${tpls.map((t) => `<option>قالب: ${esc(t.n)}</option>`).join('')}</select></div></div><label class="chk mb12"><input type="checkbox" data-ch="imgs" ${imgs ? 'checked' : ''}> همراه فایل تصاویر (ZIP)</label><pre class="code" style="min-height:0;max-height:320px">${esc(JSON.stringify(out, null, 2))}</pre><div class="row mt12"><button class="btn primary" data-act="dl">${icon('download', 15)} دانلود</button><button class="btn" data-act="cp">${icon('copy', 15)} کپی</button><span class="note">خروجی تکی انتشار نیست و مرحله را عوض نمی‌کند؛ در گزارش‌ها ثبت می‌شود.</span></div>`;
  };
  bind(m.body, {
    fmt: (el) => { fmt = el.dataset.v; draw(); }, layer: (el) => { layer = el.dataset.v; draw(); }, shape: (el) => { shape = el.dataset.v; draw(); }, imgs: (el) => { imgs = el.checked; },
    dl: () => { const data = recs.map((r) => recordOut(r, layer, shape)); const name = recs.length === 1 ? recs[0].slug : `${kind}-${recs.length}`; if (fmt === 'json') download(name + '.json', JSON.stringify(recs.length === 1 ? data[0] : data, null, 2)); else download(name + '.csv', toCSV(data.map((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v])))), 'text/csv'); Log.add('info', `خروجی ${fa(recs.length)} ${KINDS[kind]?.n} (${fmt}، لایه‌ی ${layer})`, 'ui'); },
    cp: () => copyText(JSON.stringify(recs.length === 1 ? recordOut(recs[0], layer, shape) : recs.map((r) => recordOut(r, layer, shape)), null, 2)),
  });
  draw();
}
