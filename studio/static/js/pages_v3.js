// نسخه‌ی ۳: خودروها (سه‌ستونه + پرونده)، کاتالوگ خدمات و پکیج‌ها (مرور گروهی، جدول، صفحه‌ی رکورد با نسخه‌ی نهایی و کارگاه)،
// دسته‌بندی‌ها، مجموعه‌های خودرو و قیمت استانی. همه از مسیرهای /api/v3 استفاده می‌کنند.
import { api, icon, esc, attr, fa, num, okToast, errToast, openLayer, confirmDlg, promptDlg, emptyState, debounce, S, go, jdate } from './core.js';

const STAGE = { raw: ['خام', 's-raw'], editing: ['در حال تکمیل', 's-edit'], review: ['در بازبینی', 's-review'], fix: ['نیازمند اصلاح', 's-fix'],
  ready: ['آماده‌ی انتشار', 's-ready'], catalog: ['در کاتالوگ', 's-cat'] };
const stageChip = (s) => `<span class="stage ${STAGE[s]?.[1] || ''}">${STAGE[s]?.[0] || esc(s)}</span>`;
const KIND = { service: { one: 'خدمت', many: 'خدمات' }, package: { one: 'پکیج', many: 'پکیج‌ها' } };
const LV = { brand: 'برند', model: 'مدل', trim: 'تیپ' };
const SRC = { file: 'فایل', manual: 'دستی', ai: 'پیشنهاد AI', legacy: 'نسخه‌ی پیشین' };
const fromLabel = { brand: 'ارث از برند', model: 'ارث از مدل', trim: '' };
const dl = async (path, body) => {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Studio-Client': 'ui' }, body: JSON.stringify(body) } : { headers: { 'X-Studio-Client': 'ui' } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `خطای ${res.status}`);
  const name = (res.headers.get('content-disposition') || '').match(/filename="?([^"]+)"?/)?.[1] || 'export';
  const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = name; a.click();
};

// ---------------------------------------------------------------------------------------------- خودروها
const VS = { brand: null, model: null, q: '', gap: '', attrs: null, page: 1 };
async function attrsDefs() { if (!VS.attrs) VS.attrs = await api('/api/v3/vehicle-attributes'); return VS.attrs; }

export const V3Vehicles = {
  title: 'خودروها',
  crumb: 'محور کاتالوگ: برند ← مدل ← تیپ، با طبقه‌بندی‌ها و ویژگی‌های فنی و منبع هر مقدار',
  top: () => `<button class="btn" data-act="vs-import">${icon('upload', 16)} ورود فایل خودروها</button>
    <a class="btn" href="#/v3/vehicle-attrs">${icon('layers', 16)} طبقه‌بندی‌ها و ویژگی‌ها</a><a class="btn" href="#/v3/vsets">${icon('filter', 16)} مجموعه‌ها</a>`,
  async render() {
    const q = await api('/api/v3/vehicles/quality');
    VS.attrs = null;
    return `<div class="kpis">
      <div class="kpi"><span>واحد خودرو</span><b>${num(q.units)}</b></div>
      <div class="kpi click" data-act="vs-gap" data-g="dims"><span>طبقه‌بندی کامل</span><b>${num(q.dims_complete)}</b></div>
      <div class="kpi click" data-act="vs-gap" data-g="attrs"><span>بدون ویژگی فنی</span><b>${num(q.units - q.with_tech)}</b></div>
      <div class="kpi click" data-act="vs-gap" data-g="proposed"><span>پیشنهاد در انتظار تأیید</span><b>${num(q.proposed)}</b></div>
      <div class="kpi"><span>مدل‌های نیازمند بازبینی</span><b>${num(q.review_models)}</b></div></div>
      <div class="card mt16"><div class="card-h"><input class="inp" style="flex:1" placeholder="جست‌وجوی برند، مدل یا تیپ (مثلاً «پژو ۲۰۶» یا hilux)…" data-input="vs-q" value="${attr(VS.q)}">
        <select class="inp sm" style="width:190px" data-change="vs-gapsel">${[['', 'همه'], ['dims', 'طبقه‌بندی ناقص'], ['attrs', 'بدون ویژگی فنی'], ['proposed', 'پیشنهاد AI']].map(([k, t]) => `<option value="${k}" ${VS.gap === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="v3cols"><div id="vs-brands" class="v3col"></div><div id="vs-models" class="v3col"></div><div id="vs-units" class="v3col wide"></div></div></div>`;
  },
  async mount() { await this.brands(); if (VS.brand) await this.models(VS.brand); await this.units(); },
  async brands() {
    const bs = await api('/api/vehicles/brands');
    const el = document.getElementById('vs-brands');
    el.innerHTML = `<div class="v3col-h">برندها <span class="muted xs">${fa(bs.length)}</span></div>` + bs.map((b) =>
      `<button class="v3row ${VS.brand === b.id ? 'on' : ''}" data-act="vs-brand" data-id="${b.id}"><b>${esc(b.name)}</b><span class="xs muted ltr">${esc(b.name_en)}</span><span class="grow"></span><span class="xs muted">${fa(b.models)}</span></button>`).join('');
  },
  async models(bid) {
    const t = await api(`/api/vehicles/brands/${bid}/tree`);
    document.getElementById('vs-models').innerHTML = `<div class="v3col-h">مدل‌های ${esc(t.name || '')}</div>` + (t.models || []).map((m) =>
      `<button class="v3row ${VS.model === m.id ? 'on' : ''}" data-act="vs-model" data-id="${m.id}"><b>${esc(m.name)}</b><span class="xs muted ltr">${esc(m.name_en)}</span><span class="grow"></span><span class="xs muted">${fa((m.trims || []).length || 0)} تیپ</span></button>`).join('');
  },
  async units() {
    const p = new URLSearchParams({ size: 60, page: VS.page });
    if (VS.q) p.set('q', VS.q);
    if (VS.gap) p.set('gap', VS.gap);
    if (VS.model) p.set('model_id', VS.model); else if (VS.brand) p.set('brand_id', VS.brand);
    const r = await api('/api/v3/vehicles?' + p);
    const el = document.getElementById('vs-units');
    if (!el) return;
    const key = (u, k) => u.spec.find((s) => s.key === k)?.display || '—';
    el.innerHTML = `<div class="v3col-h">${VS.brand || VS.q || VS.gap ? 'خودروها' : 'همه‌ی خودروها'} <span class="muted xs">${fa(r.total)}</span></div>` + (r.items.length ? `<table class="tbl"><thead><tr><th>خودرو</th><th>بدنه</th><th>تیپ کارواش</th><th>کامل بودن</th></tr></thead><tbody>${r.items.map((u) =>
      `<tr class="click" data-act="vs-open" data-k="${u.key}"><td><b>${esc(u.title)}</b>${u.generic ? ' <span class="tag">عمومی</span>' : ''}<div class="xs muted ltr">${esc(u.path)}</div></td><td>${esc(key(u, 'body'))}</td><td>${esc(key(u, 'carwash'))}</td>
       <td style="width:110px"><div class="prog"><i style="width:${u.completeness}%"></i></div><span class="xs muted">${fa(u.completeness)}٪</span></td></tr>`).join('')}</tbody></table>` : emptyState('car', 'خودرویی نیست', 'فیلتر را عوض کنید.'))
      + (r.total > r.size ? `<div class="pager"><button class="btn xs" data-act="vs-page" data-p="${VS.page - 1}" ${VS.page <= 1 ? 'disabled' : ''}>قبلی</button><span class="xs">صفحه‌ی ${fa(VS.page)} از ${fa(Math.ceil(r.total / r.size))}</span><button class="btn xs" data-act="vs-page" data-p="${VS.page + 1}" ${VS.page * r.size >= r.total ? 'disabled' : ''}>بعدی</button></div>` : '');
  },
  act: {
    'vs-brand': async (el) => { VS.brand = +el.dataset.id; VS.model = null; VS.page = 1; await V3Vehicles.brands(); await V3Vehicles.models(VS.brand); await V3Vehicles.units(); },
    'vs-model': async (el) => { VS.model = +el.dataset.id; VS.page = 1; await V3Vehicles.models(VS.brand); await V3Vehicles.units(); },
    'vs-open': (el) => go('#/v3/vehicles/' + el.dataset.k),
    'vs-page': async (el) => { VS.page = +el.dataset.p; await V3Vehicles.units(); },
    'vs-gap': async (el) => { VS.gap = el.dataset.g; VS.page = 1; await V3Vehicles.units(); },
    'vs-import': async () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        const data_url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
        const res = await api('/api/v3/vehicles/import-specs', { body: { data_url } });
        okToast(`${fa(res.rows)} ردیف، ${fa(res.values)} مقدار وارد شد`); go('#/v3/vehicles');
      };
      inp.click();
    },
  },
  input: { 'vs-q': debounce(async (el) => { VS.q = el.value.trim(); VS.page = 1; await V3Vehicles.units(); }, 300) },
  change: { 'vs-gapsel': async (el) => { VS.gap = el.value; VS.page = 1; await V3Vehicles.units(); } },
};

const VP = { tab: 'spec', province: '' };
export const V3Vehicle = {
  title: 'پرونده‌ی خودرو',
  crumb: 'مشخصات، محصولات، خدمات و پکیج‌های سازگار با قیمت مخصوص همین خودرو',
  top: () => `<a class="btn" href="#/v3/vehicles">${icon('chevronRight', 16)} خودروها</a>`,
  async render(p) {
    const [u, prof, defs] = await Promise.all([api('/api/v3/vehicles/' + p.key), api(`/api/v3/vehicles/${p.key}/profile${VP.province ? '?province=' + VP.province : ''}`), attrsDefs()]);
    VP.u = u; VP.defs = defs;
    const tabs = [['spec', 'مشخصات'], ['service', 'خدمات', prof.services.length], ['package', 'پکیج‌ها', prof.packages.length], ['product', 'محصولات سازگار', prof.products.count]];
    let body = '';
    if (VP.tab === 'spec') {
      const card = (s) => {
        const d = defs.find((a) => a.key === s.key) || {};
        const editor = s.kind === 'dim' ? `<select class="inp sm" data-change="vp-set" data-k="${s.key}" data-lv="${d.level}"><option value="">خالی</option>${(d.values || []).map((v) => `<option value="${attr(v.slug)}" ${v.slug === s.value ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`
          : d.type === 'enum' ? `<select class="inp sm" data-change="vp-set" data-k="${s.key}" data-lv="${d.level}"><option value="">خالی</option>${(d.options || []).map((o) => `<option ${o === s.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
            : `<input class="inp sm ltr" data-change="vp-set" data-k="${s.key}" data-lv="${d.level}" value="${attr(s.value ?? '')}" placeholder="خالی">`;
        const src = s.value == null ? (d.hint || 'هنوز تکمیل نشده') : [fromLabel[s.from], s.status !== 'ok' ? 'پیشنهاد AI، در انتظار تأیید' : SRC[s.source] || s.source, s.source_ref].filter(Boolean).join('، ');
        return `<div class="vcell ${s.value == null ? 'empty' : ''} ${s.status && s.status !== 'ok' ? 'prop' : ''}"><div class="xs muted">${esc(s.name)}${s.unit ? ` (${esc(s.unit)})` : ''} <span class="tag">${LV[d.level] || ''}</span></div>${editor}<div class="xs muted">${esc(src)}</div></div>`;
      };
      body = `<div class="card-b"><h4 class="mt0">طبقه‌بندی‌ها</h4><div class="vgrid">${u.spec.filter((s) => s.kind === 'dim').map(card).join('')}</div>
        <h4>ویژگی‌های فنی</h4><div class="vgrid">${u.spec.filter((s) => s.kind === 'attr').map(card).join('')}</div>
        <div class="hint mt8">ویژگی سطح «مدل» به همه‌ی تیپ‌ها ارث می‌رسد و هر تیپ می‌تواند آن را بازنویسی کند. هر تغییر ریویژن دارد.</div>
        ${u.review ? `<div class="alert warn mt16">${icon('alert', 18)}<div>این مدل در برگه‌ی بازبینی فایل منبع است: ${esc(u.review.empty_cols || '')} ${esc(u.review.note || '')}</div></div>` : ''}</div>`;
    } else if (VP.tab === 'product') {
      body = prof.products.items.length ? `<table class="tbl"><tbody>${prof.products.items.map((x) => `<tr><td>${esc(x.title)}</td><td>${x.all ? '<span class="tag">همه‌ی خودروها</span>' : ''}</td><td>${esc(x.status)}</td></tr>`).join('')}</tbody></table>`
        : emptyState('box', 'محصولی نیست', 'سازگاری محصولات از بانک‌های تمیز (مسیر کار محصولات) می‌آید.');
    } else {
      const list = VP.tab === 'service' ? prof.services : prof.packages;
      body = `<table class="tbl"><thead><tr><th>${KIND[VP.tab].one}</th><th>گروه</th><th>قیمت برای این خودرو</th><th>چرا این‌جاست</th><th>مرحله</th></tr></thead><tbody>${list.map((x) =>
        `<tr class="click" data-act="vp-rec" data-k="${VP.tab}" data-id="${x.id}"><td><b>${esc(x.title)}</b></td><td class="small">${esc(x.group || '')}</td><td class="small">${esc(x.price)}</td><td class="xs muted">${esc(x.why)}</td><td>${stageChip(x.stage)}</td></tr>`).join('')}</tbody></table>`;
    }
    const meta = await api('/api/v3/catalog/meta');
    return `<div class="card"><div class="card-b flex">${icon('car', 36)}<div class="grow"><div class="xs muted">${esc(u.brand)} / ${esc(u.model)}${u.trim ? ' / ' + esc(u.trim) : ''}</div><h2 class="mt0" style="margin:2px 0">${esc(u.title)}</h2>
        <div class="xs muted ltr">${esc(u.name_en)} — ${esc(u.path)}</div></div><div style="text-align:center"><div class="xs muted">کامل بودن</div><b style="font-size:22px">${fa(u.completeness)}٪</b></div></div>
      ${u.siblings.length > 1 ? `<div class="card-b" style="padding-top:0"><div class="flex wrap">${u.siblings.map((s) => `<a class="tag ${s.key === u.key ? 'p' : ''}" href="#/v3/vehicles/${s.key}">${esc(s.trim)}</a>`).join('')}</div></div>` : ''}
      ${prof.warnings.length ? `<div class="card-b" style="padding-top:0"><div class="alert warn">${icon('alert', 18)}<div>${prof.warnings.map(esc).join('<br>')}</div></div></div>` : ''}
      <div class="tabs">${tabs.map(([k, t, n]) => `<button class="${VP.tab === k ? 'on' : ''}" data-act="vp-tab" data-k="${k}">${t}${n != null ? ` <span class="tag">${fa(n)}</span>` : ''}</button>`).join('')}
        <span class="grow"></span>${VP.tab === 'service' || VP.tab === 'package' ? `<select class="inp sm" style="width:170px;margin:6px" data-change="vp-prov"><option value="">قیمت سراسری</option>${meta.provinces.map((p_) => `<option value="${p_.slug}" ${VP.province === p_.slug ? 'selected' : ''}>${esc(p_.name)}</option>`).join('')}</select>` : ''}</div>
      ${body}</div>`;
  },
  act: {
    'vp-tab': (el) => { VP.tab = el.dataset.k; rerender(); },
    'vp-rec': (el) => go(`#/v3/${el.dataset.k}/${el.dataset.id}`),
  },
  change: {
    'vp-set': async (el) => {
      const u = VP.u; const lv = el.dataset.lv;
      const id = lv === 'trim' ? (u.trim_id || u.model_id) : lv === 'model' ? u.model_id : u.brand_id;
      const level = lv === 'trim' && !u.trim_id ? 'model' : lv;
      try { await api(`/api/v3/vehicles/${level}/${id}/attrs`, { body: { values: { [el.dataset.k]: el.value } } }); okToast(`ذخیره شد (${LV[level]})`); window.dispatchEvent(new HashChangeEvent('hashchange')); }
      catch (e) { errToast(e); }
    },
    'vp-prov': (el) => { VP.province = el.value; window.dispatchEvent(new HashChangeEvent('hashchange')); },
  },
};

export const V3Attrs = {
  title: 'طبقه‌بندی‌ها و ویژگی‌ها',
  crumb: 'مشخصه‌های خودرو داده‌اند، نه کد؛ مشخصه‌ی تازه فوراً در سازگاری، قیمت و خروجی قابل استفاده است',
  top: () => `<button class="btn primary" data-act="va-new">${icon('plus', 16)} مشخصه‌ی تازه</button>`,
  async render() {
    const defs = await api('/api/v3/vehicle-attributes'); VS.attrs = defs;
    const dims = defs.filter((a) => a.kind === 'dim'), tech = defs.filter((a) => a.kind === 'attr');
    return `<div class="grid2"><div class="card"><div class="card-h"><h3>طبقه‌بندی‌ها</h3><span class="xs muted">فهرست کنترل‌شده</span></div><div class="card-b">${dims.map((d) =>
      `<details class="mt8"><summary class="flex"><b>${esc(d.name)}</b><span class="tag ltr">${esc(d.key)}</span><span class="grow"></span><span class="xs muted">${fa(d.values.length)} مقدار، ${fa(d.filled)} خودرو</span></summary>
       <div class="flex wrap mt8">${d.values.map((v) => `<span class="tag ${v.review ? 'warn-tag' : ''}" title="${attr(v.name_en)}">${esc(v.name)}${v.review ? ' — بازبینی' : ''} <button class="btn xs ghost" data-act="va-merge" data-k="${d.key}" data-id="${v.id}" title="ادغام در مقدار دیگر">${icon('merge', 12)}</button></span>`).join('')}
       <button class="btn xs" data-act="va-addv" data-k="${d.key}">${icon('plus', 12)} مقدار</button></div></details>`).join('')}</div></div>
      <div class="card"><div class="card-h"><h3>ویژگی‌های فنی</h3><span class="xs muted">با ارث برند ← مدل ← تیپ</span></div><table class="tbl"><thead><tr><th>ویژگی</th><th>نوع</th><th>سطح</th><th>پر شده</th></tr></thead><tbody>${tech.map((a) =>
        `<tr><td><b>${esc(a.name)}</b>${a.unit ? ` <span class="xs muted">(${esc(a.unit)})</span>` : ''}${a.options.length ? `<div class="xs muted">${a.options.map(esc).join('، ')}</div>` : ''}</td><td>${{ enum: 'فهرست', number: 'عدد', bool: 'بله/خیر', text: 'متن' }[a.type]}</td><td>${LV[a.level]}</td><td>${num(a.filled)}</td></tr>`).join('')}</tbody></table></div></div>`;
  },
  act: {
    'va-new': async () => {
      const l = openLayer('modal', `<div class="card-h"><h3>مشخصه‌ی تازه</h3></div><div class="card-b form-grid">
        <div class="field"><label>نام فارسی</label><input class="inp" name="name"></div><div class="field"><label>کلید انگلیسی</label><input class="inp ltr" name="key"></div>
        <div class="field"><label>نوع</label><select class="inp" name="kind"><option value="attr">ویژگی فنی</option><option value="dim">طبقه‌بندی</option></select></div>
        <div class="field"><label>نوع مقدار</label><select class="inp" name="type"><option value="enum">فهرست</option><option value="number">عدد</option><option value="bool">بله/خیر</option><option value="text">متن</option></select></div>
        <div class="field"><label>سطح پیش‌فرض</label><select class="inp" name="level"><option value="trim">تیپ</option><option value="model">مدل</option><option value="brand">برند</option></select></div>
        <div class="field"><label>گزینه‌ها (با ، جدا)</label><input class="inp" name="options"></div></div>
        <div class="drawer-f"><button class="btn" data-close>انصراف</button><button class="btn primary" data-ok>ساخت</button></div>`);
      l.box.querySelector('[data-ok]').onclick = async () => {
        const v = Object.fromEntries([...l.box.querySelectorAll('[name]')].map((e) => [e.name, e.value]));
        v.options = v.options ? v.options.split(/[،,]/).map((x) => x.trim()).filter(Boolean) : [];
        try { await api('/api/v3/vehicle-attributes', { body: v }); l.close(); okToast('ساخته شد'); window.dispatchEvent(new HashChangeEvent('hashchange')); } catch (e) { errToast(e); }
      };
    },
    'va-addv': async (el) => {
      const name = await promptDlg('مقدار تازه', 'نام فارسی'); if (!name) return;
      const en = await promptDlg('مقدار تازه', 'نام یا اسلاگ انگلیسی'); if (!en) return;
      await api(`/api/v3/vehicle-attributes/${el.dataset.k}/values`, { body: { name, name_en: en } }); okToast('افزوده شد'); window.dispatchEvent(new HashChangeEvent('hashchange'));
    },
    'va-merge': async (el) => {
      const d = (VS.attrs || []).find((a) => a.key === el.dataset.k);
      const src = d.values.find((v) => v.id === +el.dataset.id);
      const l = openLayer('modal', `<div class="card-h"><h3>ادغام «${esc(src.name)}»</h3></div><div class="card-b"><div class="field"><label>در کدام مقدار ادغام شود؟</label><select class="inp" data-v>${d.values.filter((v) => v.id !== src.id).map((v) => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select><div class="hint">همه‌ی خودروهای این مقدار به مقدار مقصد می‌روند.</div></div></div>
        <div class="drawer-f"><button class="btn" data-close>انصراف</button><button class="btn primary" data-ok>ادغام</button></div>`);
      l.box.querySelector('[data-ok]').onclick = async () => { const r = await api(`/api/v3/vehicle-attributes/${d.key}/values`, { body: { id: src.id, merge_into: +l.box.querySelector('[data-v]').value } }); l.close(); okToast(`${fa(r.merged)} خودرو منتقل شد`); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    },
  },
};

// ---------------------------------------------------------------------------------------------- ویرایشگر قاعده‌ی سازگاری
const EXAMPLES = [
  ['همه‌ی خودروها (مثل کارشناسی)', { mode: 'all' }],
  ['گیربکس اتوماتیک', { mode: 'rules', groups: [[{ t: 'attr', k: 'transmission', v: ['اتوماتیک', 'CVT', 'دوکلاچه'] }]], exclude: [] }],
  ['وانت (چادر بار)', { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['pick-up'] }]], exclude: [] }],
  ['وانت و شاسی‌بلند، به‌جز برقی', { mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['pick-up', 'suv'] }]], exclude: [{ t: 'attr', k: 'fuel', v: ['برقی'] }] }],
];
export async function compatEditor(rule0, onSave, opts = {}) {
  const defs = await attrsDefs();
  const sets = await api('/api/v3/vehicle-sets');
  let rule = JSON.parse(JSON.stringify(rule0 || { mode: 'all' }));
  const l = openLayer('modal', '<div id="ce"></div>', { wide: true });
  const box = l.box.querySelector('#ce');
  const condRow = (c, gi, ci, ex) => {
    const where = `data-g="${gi}" data-i="${ci}" data-x="${ex ? 1 : 0}"`;
    const keys = defs.filter((a) => (c.t === 'dim' ? a.kind === 'dim' : a.kind === 'attr'));
    const d = defs.find((a) => a.key === c.k);
    let vals = '';
    if (c.t === 'veh') vals = `${(c.v || []).map((s, si) => `<span class="tag p">${esc(s.label || (s.slug || s.l + s.id))} <button class="btn xs ghost" data-ce="vdel" ${where} data-si="${si}">×</button></span>`).join('')}
      <input class="inp sm" style="width:220px" placeholder="جست‌وجوی خودرو برای افزودن…" data-ce-q ${where}><div class="ce-res" ${where}></div>`;
    else if (d) vals = (c.t === 'dim' ? d.values.map((v) => [v.slug, v.name]) : (d.options || []).map((o) => [o, o])).map(([k, n]) =>
      `<label class="tag ${c.v.includes(k) ? 'p' : ''}"><input type="checkbox" data-ce="val" ${where} value="${attr(k)}" ${c.v.includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join(' ') || `<input class="inp sm" data-ce="num" ${where} value="${attr((c.v || []).join(','))}" placeholder="مقدار">`;
    return `<div class="ce-row"><select class="inp sm" style="width:130px" data-ce="type" ${where}>${[['dim', 'طبقه‌بندی'], ['attr', 'ویژگی فنی'], ['veh', 'خودروی مشخص']].map(([k, t]) => `<option value="${k}" ${c.t === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      ${c.t !== 'veh' ? `<select class="inp sm" style="width:150px" data-ce="key" ${where}>${keys.map((a) => `<option value="${a.key}" ${a.key === c.k ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : ''}
      <div class="grow flex wrap">${vals}</div><button class="btn xs ghost" data-ce="cdel" ${where}>${icon('x', 14)}</button></div>`;
  };
  const draw = async () => {
    let pv = null;
    try { pv = rule.mode === 'derived' ? null : await api('/api/v3/compat/preview', { body: { rule } }); } catch (e) { pv = { error: e.message }; }
    box.innerHTML = `<div class="card-h"><h3>سازگاری با خودرو</h3><span class="grow"></span><select class="inp sm" style="width:230px" data-ce="example"><option value="">نمونه‌های آماده…</option>${EXAMPLES.map((e, i) => `<option value="${i}">${esc(e[0])}</option>`).join('')}</select></div>
      <div class="card-b"><div class="seg">${[['all', 'همه'], ['rules', 'شرطی'], ['set', 'مجموعه'], ...(opts.derived ? [['derived', 'برگرفته از اجزا']] : []), ['none', 'تعریف‌نشده']].map(([k, t]) => `<button class="${rule.mode === k ? 'on' : ''}" data-ce="mode" data-k="${k}">${t}</button>`).join('')}</div>
      ${rule.mode === 'set' ? `<div class="field mt16"><label>مجموعه‌ی خودرو</label><select class="inp" data-ce="set">${sets.map((s) => `<option value="${s.id}" ${rule.set_id === s.id ? 'selected' : ''}>${esc(s.name)} (${fa(s.count)})</option>`).join('')}</select></div>` : ''}
      ${['rules', 'derived'].includes(rule.mode) ? `${(rule.groups || []).map((g, gi) => `<div class="ce-group mt16"><div class="flex"><b class="small">گروه ${fa(gi + 1)}</b><span class="xs muted">همه‌ی شرط‌ها برقرار باشند</span><span class="grow"></span><button class="btn xs ghost" data-ce="gdel" data-g="${gi}">حذف گروه</button></div>
        ${g.map((c, ci) => condRow(c, gi, ci, false)).join('')}<button class="btn xs mt8" data-ce="cadd" data-g="${gi}">${icon('plus', 12)} شرط (و)</button></div>${gi < rule.groups.length - 1 ? '<div class="ce-or">یا</div>' : ''}`).join('')}
        <button class="btn sm mt8" data-ce="gadd">${icon('plus', 14)} گروه (یا)</button>
        <div class="ce-group ex mt16"><b class="small">استثناها</b>${(rule.exclude || []).map((c, ci) => condRow(c, 0, ci, true)).join('')}<div><button class="btn xs mt8" data-ce="xadd">${icon('plus', 12)} استثنا</button></div></div>` : ''}
      ${pv && !pv.error ? `<div class="alert ${pv.count ? 'p' : 'warn'} mt16"><div><b>${fa(pv.count)} خودرو</b> — ${esc(pv.text)}${pv.warnings.length ? '<br>' + pv.warnings.map(esc).join('<br>') : ''}<div class="xs mt8">${pv.sample.map(esc).join('، ')}</div></div></div>` : pv?.error ? `<div class="alert err mt16">${esc(pv.error)}</div>` : rule.mode === 'derived' ? '<div class="alert p mt16">اشتراک سازگاری اجزای اجباری؛ گروه‌های شرط (اگر باشند) آن را محدودتر می‌کنند.</div>' : ''}</div>
      <div class="drawer-f"><button class="btn" data-close>انصراف</button><button class="btn" data-ce="saveset">ذخیره به‌عنوان مجموعه</button><button class="btn primary" data-ce="save">اعمال</button></div>`;
  };
  const cond = (el) => (el.dataset.x === '1' ? rule.exclude : rule.groups[+el.dataset.g])[+el.dataset.i];
  box.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-ce]'); if (!el || el.tagName === 'SELECT' || el.type === 'checkbox') return;
    const k = el.dataset.ce;
    if (k === 'mode') { rule.mode = el.dataset.k; rule.groups = rule.groups || [[]]; rule.exclude = rule.exclude || []; if (rule.mode === 'set') rule.set_id = sets[0]?.id; }
    else if (k === 'gadd') rule.groups.push([{ t: 'dim', k: 'body', v: [] }]);
    else if (k === 'gdel') rule.groups.splice(+el.dataset.g, 1);
    else if (k === 'cadd') rule.groups[+el.dataset.g].push({ t: 'dim', k: 'body', v: [] });
    else if (k === 'xadd') rule.exclude.push({ t: 'veh', v: [] });
    else if (k === 'cdel') (el.dataset.x === '1' ? rule.exclude : rule.groups[+el.dataset.g]).splice(+el.dataset.i, 1);
    else if (k === 'vdel') cond(el).v.splice(+el.dataset.si, 1);
    else if (k === 'vadd') { const c = cond(el); c.v.push({ l: el.dataset.l, id: +el.dataset.id, label: el.dataset.label }); }
    else if (k === 'save') { l.close(); rule.groups = (rule.groups || []).filter((g) => g.length); onSave(rule); return; }
    else if (k === 'saveset') { const n = await promptDlg('ذخیره به‌عنوان مجموعه', 'نام مجموعه'); if (n) { await api('/api/v3/vehicle-sets', { body: { name: n, rule } }); okToast('مجموعه ذخیره شد'); } return; }
    else return;
    draw();
  });
  box.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-ce]'); if (!el) return;
    const k = el.dataset.ce;
    if (k === 'type') { const c = cond(el); c.t = el.value; c.v = []; c.k = el.value === 'dim' ? 'body' : el.value === 'attr' ? 'transmission' : undefined; }
    else if (k === 'key') { const c = cond(el); c.k = el.value; c.v = []; }
    else if (k === 'val') { const c = cond(el); c.v = el.checked ? [...new Set([...c.v, el.value])] : c.v.filter((x) => x !== el.value); }
    else if (k === 'num') { const c = cond(el); c.v = el.value.split(',').map((x) => x.trim()).filter(Boolean); }
    else if (k === 'set') rule.set_id = +el.value;
    else if (k === 'example') { if (el.value === '') return; rule = JSON.parse(JSON.stringify(EXAMPLES[+el.value][1])); }
    else return;
    draw();
  });
  box.addEventListener('input', debounce(async (ev) => {
    const el = ev.target.closest('[data-ce-q]'); if (!el) return;
    const res = el.parentElement.querySelector('.ce-res');
    if (el.value.trim().length < 2) { res.innerHTML = ''; return; }
    const r = await api('/api/v3/vehicles?size=12&q=' + encodeURIComponent(el.value.trim()));
    const where = `data-g="${el.dataset.g}" data-i="${el.dataset.i}" data-x="${el.dataset.x}"`;
    const seen = new Set();
    const rows = [];
    r.items.forEach((u) => {
      if (!seen.has('b' + u.brand_id)) { seen.add('b' + u.brand_id); rows.push(['b', u.brand_id, 'همه‌ی ' + u.brand, 'برند']); }
      if (!seen.has('m' + u.model_id)) { seen.add('m' + u.model_id); rows.push(['m', u.model_id, `${u.brand} ${u.model}`, 'مدل']); }
      if (u.trim_id) rows.push(['t', u.trim_id, u.title, 'تیپ']);
    });
    res.innerHTML = rows.slice(0, 15).map(([lv, id, label, t]) => `<button class="v3row" data-ce="vadd" ${where} data-l="${lv}" data-id="${id}" data-label="${attr(label)}">${esc(label)}<span class="grow"></span><span class="xs muted">${t}</span></button>`).join('');
  }, 250));
  draw();
}

export const V3Sets = {
  title: 'مجموعه‌های خودرو',
  crumb: 'قاعده‌های پرتکرار سازگاری با نام؛ رکوردی که به مجموعه ارجاع دهد با تغییر آن به‌روز می‌شود',
  top: () => `<button class="btn primary" data-act="set-new">${icon('plus', 16)} مجموعه‌ی تازه</button>`,
  async render() {
    const sets = await api('/api/v3/vehicle-sets');
    return sets.length ? `<div class="grid2">${sets.map((s) => `<div class="card"><div class="card-h"><h3>${esc(s.name)}</h3><span class="grow"></span><span class="tag p">${fa(s.count)} خودرو</span></div>
      <div class="card-b"><div class="small">${esc(s.text)}</div><div class="hint">${esc(s.description || '')}</div><div class="flex mt16"><button class="btn sm" data-act="set-edit" data-id="${s.id}">${icon('edit', 14)} ویرایش قاعده</button><button class="btn sm ghost danger" data-act="set-del" data-id="${s.id}">${icon('trash', 14)}</button></div></div></div>`).join('')}</div>`
      : emptyState('filter', 'هنوز مجموعه‌ای نیست', 'مثلاً «وانت و شاسی‌بلند» یا «گیربکس اتوماتیک» را بسازید تا در همه‌ی رکوردها با یک انتخاب استفاده شود.', '<button class="btn primary" data-act="set-new">از نمونه شروع کنید</button>');
  },
  act: {
    'set-new': async () => { const n = await promptDlg('مجموعه‌ی تازه', 'نام'); if (!n) return; compatEditor({ mode: 'rules', groups: [[{ t: 'dim', k: 'body', v: ['pick-up', 'suv'] }]], exclude: [] }, async (rule) => { await api('/api/v3/vehicle-sets', { body: { name: n, rule } }); okToast('ساخته شد'); window.dispatchEvent(new HashChangeEvent('hashchange')); }); },
    'set-edit': async (el) => { const s = (await api('/api/v3/vehicle-sets')).find((x) => x.id === +el.dataset.id); compatEditor(s.rule, async (rule) => { await api(`/api/v3/vehicle-sets/${s.id}`, { method: 'PUT', body: { rule } }); okToast('ذخیره شد'); window.dispatchEvent(new HashChangeEvent('hashchange')); }); },
    'set-del': async (el) => { if (await confirmDlg('حذف مجموعه', 'این مجموعه حذف شود؟ (قابل بازگردانی)', 'حذف', true)) { await api(`/api/v3/vehicle-sets/${el.dataset.id}`, { method: 'DELETE' }); window.dispatchEvent(new HashChangeEvent('hashchange')); } },
  },
};

// ---------------------------------------------------------------------------------------------- کاتالوگ خدمات و پکیج‌ها
const CS = { view: 'browse', group: null, category: null, stage: '', q: '', sel: new Set(), page: 1 };
export const V3Catalog = {
  title: (p) => KIND[p.kind].many,
  crumb: 'سه لایه: داده‌ی خام، کارگاه ویرایش، نسخه‌ی کاتالوگ (انتشار)؛ فایل‌های فعلی پنل انتشار r1 هستند',
  top: (p) => `<button class="btn" data-act="c-export" data-fmt="xlsx">${icon('download', 16)} خروجی Excel</button><button class="btn" data-act="c-export" data-fmt="json">${icon('download', 16)} JSON</button>
    <button class="btn" data-act="c-release">${icon('rocket', 16)} انتشار</button><button class="btn primary" data-act="c-new">${icon('plus', 16)} ${KIND[p.kind].one} تازه</button>`,
  async render(p) {
    if (CS.kind !== p.kind) Object.assign(CS, { kind: p.kind, view: 'browse', group: null, category: null, stage: '', q: '', sel: new Set(), page: 1 });
    const meta = await api('/api/v3/catalog/meta'); CS.meta = meta;
    const list = await api(`/api/v3/catalog/${p.kind}?size=1`);
    return `<div class="stagebar">${meta.stages.map((s) => `<button class="${CS.stage === s.key ? 'on' : ''}" data-act="c-stage" data-k="${s.key}"><b>${num(list.stages[s.key])}</b>${stageChip(s.key)}</button>`).join('')}</div>
      <div class="card mt16"><div class="card-h"><div class="seg"><button class="${CS.view === 'browse' ? 'on' : ''}" data-act="c-view" data-k="browse">مرور گروهی</button><button class="${CS.view === 'table' ? 'on' : ''}" data-act="c-view" data-k="table">جدول</button></div>
        <input class="inp sm" style="flex:1" placeholder="جست‌وجو در عنوان و اسلاگ…" data-input="c-q" value="${attr(CS.q)}"><span id="c-crumb" class="small"></span></div><div id="c-body"></div></div>`;
  },
  async mount(view, p) { await this.body(p.kind); },
  async body(kind) {
    const el = document.getElementById('c-body'); if (!el) return;
    const crumb = document.getElementById('c-crumb');
    if (CS.view === 'browse' && !CS.group && !CS.q && !CS.stage) {
      const br = await api(`/api/v3/catalog/${kind}/browse`);
      crumb.innerHTML = '';
      el.innerHTML = `<div class="card-b"><div class="cardgrid">${br.map((g) => `<button class="gcard" data-act="c-group" data-id="${g.id ?? ''}"><div class="gimg">${g.image ? `<img src="${attr(g.image)}">` : icon(kind === 'service' ? 'tag' : 'package', 26)}</div><b>${esc(g.name)}</b>
        <span class="xs muted">${fa(g.total)} ${KIND[kind].one}، ${fa(g.catalog)} در کاتالوگ${g.editing ? `، ${fa(g.editing)} در کارگاه` : ''}</span></button>`).join('')}</div></div>`;
      return;
    }
    if (CS.view === 'browse' && CS.group && kind === 'service' && !CS.category && !CS.q && !CS.stage) {
      const br = await api(`/api/v3/catalog/${kind}/browse`);
      const g = br.find((x) => x.id === CS.group);
      crumb.innerHTML = `<a data-act="c-up" href="javascript:void 0">همه‌ی گروه‌ها</a> / ${esc(g?.name || '')}`;
      el.innerHTML = `<div class="card-b"><div class="cardgrid">${(g?.children || []).map((c) => `<button class="gcard" data-act="c-cat" data-id="${c.id}"><div class="gimg">${c.image ? `<img src="${attr(c.image)}">` : icon('layers', 24)}</div><b>${esc(c.name)}</b><span class="xs muted">${fa(c.total)} خدمت</span></button>`).join('')}</div></div>`;
      return;
    }
    const p = new URLSearchParams({ size: 50, page: CS.page });
    if (CS.stage) p.set('stage', CS.stage);
    if (CS.q) p.set('q', CS.q);
    if (CS.category) p.set('category_id', CS.category); else if (CS.group) p.set('group_id', CS.group);
    const r = await api(`/api/v3/catalog/${kind}?` + p);
    crumb.innerHTML = CS.group || CS.category ? `<a data-act="c-up" href="javascript:void 0">همه‌ی گروه‌ها</a>` : '';
    el.innerHTML = (CS.sel.size ? `<div class="bulkbar"><b>${fa(CS.sel.size)} انتخاب</b><span class="grow"></span>
        <select class="inp sm" style="width:170px" data-change="c-bulkstage"><option value="">تغییر مرحله…</option>${CS.meta.stages.filter((s) => s.key !== 'catalog').map((s) => `<option value="${s.key}">${s.label}</option>`).join('')}</select>
        <button class="btn sm" data-act="c-bulkcompat">${icon('car', 14)} سازگاری</button><button class="btn sm" data-act="c-export" data-fmt="xlsx" data-sel="1">${icon('download', 14)} خروجی انتخاب‌شده‌ها</button><button class="btn sm ghost" data-act="c-unsel">لغو</button></div>` : '')
      + `<table class="tbl"><thead><tr><th style="width:28px"></th><th>${KIND[kind].one}</th><th>دسته</th><th>مرحله</th><th>منشأ</th><th>سازگاری</th><th>قیمت</th></tr></thead><tbody>${r.items.map((x) =>
        `<tr class="click ${CS.sel.has(x.id) ? 'sel' : ''}" data-act="c-open" data-id="${x.id}"><td data-act="c-noop"><input type="checkbox" data-change="c-sel" data-id="${x.id}" ${CS.sel.has(x.id) ? 'checked' : ''}></td>
          <td><b>${esc(x.title)}</b>${x.unpublished ? ' <span class="xs" style="color:var(--warn)">تغییر منتشرنشده</span>' : ''}<div class="xs muted ltr">${esc(x.slug)}</div></td><td class="small">${esc(x.category || x.group || '—')}</td>
          <td>${stageChip(x.stage)}${x.release ? ` <span class="xs muted">${esc(x.release)}</span>` : ''}</td><td class="xs muted">${esc(x.origin_label)}</td><td class="small"><b>${num(x.compat_count)}</b> <span class="xs muted">${esc(x.compat_text).slice(0, 40)}</span></td><td class="xs">${esc(x.price_text)}</td></tr>`).join('')}</tbody></table>
      ${r.total > r.size ? `<div class="pager"><button class="btn xs" data-act="c-page" data-p="${CS.page - 1}" ${CS.page <= 1 ? 'disabled' : ''}>قبلی</button><span class="xs">${fa(r.total)} مورد، صفحه‌ی ${fa(CS.page)}</span><button class="btn xs" data-act="c-page" data-p="${CS.page + 1}" ${CS.page * r.size >= r.total ? 'disabled' : ''}>بعدی</button></div>` : `<div class="pager xs">${fa(r.total)} مورد</div>`}`;
  },
  act: {
    'c-noop': () => {},
    'c-view': (el) => { CS.view = el.dataset.k; V3Catalog.body(CS.kind); document.querySelectorAll('[data-act=c-view]').forEach((b) => b.classList.toggle('on', b === el)); },
    'c-stage': (el) => { CS.stage = CS.stage === el.dataset.k ? '' : el.dataset.k; CS.page = 1; document.querySelectorAll('[data-act=c-stage]').forEach((b) => b.classList.toggle('on', b.dataset.k === CS.stage)); V3Catalog.body(CS.kind); },
    'c-group': (el) => { CS.group = el.dataset.id ? +el.dataset.id : null; CS.category = null; if (!el.dataset.id || CS.kind === 'package') CS.view = 'table'; V3Catalog.body(CS.kind); },
    'c-cat': (el) => { CS.category = +el.dataset.id; V3Catalog.body(CS.kind); },
    'c-up': () => { CS.group = null; CS.category = null; CS.view = 'browse'; V3Catalog.body(CS.kind); },
    'c-page': (el) => { CS.page = +el.dataset.p; V3Catalog.body(CS.kind); },
    'c-open': (el, ev) => { if (ev.target.closest('input')) return; go(`#/v3/${CS.kind}/${el.dataset.id}`); },
    'c-unsel': () => { CS.sel.clear(); V3Catalog.body(CS.kind); },
    'c-new': async () => {
      const title = await promptDlg(`${KIND[CS.kind].one} تازه`, 'عنوان'); if (!title) return;
      const slug = await promptDlg(`${KIND[CS.kind].one} تازه`, 'اسلاگ انگلیسی', '', 'فقط حروف انگلیسی، عدد و خط تیره'); if (!slug) return;
      const r = await api(`/api/v3/catalog/${CS.kind}`, { body: { title, slug } }); go(`#/v3/${CS.kind}/${r.id}`);
    },
    'c-export': (el) => dl(`/api/v3/catalog/${CS.kind}/export`, { ids: el.dataset.sel ? [...CS.sel] : null, format: el.dataset.fmt, layer: 'draft' }).catch(errToast),
    'c-bulkcompat': () => compatEditor({ mode: 'all' }, async (rule) => { const r = await api(`/api/v3/catalog/${CS.kind}/bulk`, { body: { ids: [...CS.sel], ops: { compat: rule } } }); okToast(`${fa(r.updated)} رکورد به‌روز شد`); V3Catalog.body(CS.kind); }, { derived: CS.kind === 'package' }),
    'c-release': () => releaseWizard(CS.kind),
  },
  input: { 'c-q': debounce((el) => { CS.q = el.value.trim(); CS.page = 1; V3Catalog.body(CS.kind); }, 300) },
  change: {
    'c-sel': (el) => { el.checked ? CS.sel.add(+el.dataset.id) : CS.sel.delete(+el.dataset.id); V3Catalog.body(CS.kind); },
    'c-bulkstage': async (el) => { if (!el.value) return; const r = await api(`/api/v3/catalog/${CS.kind}/bulk`, { body: { ids: [...CS.sel], ops: { stage: el.value } } }); okToast(`${fa(r.updated)} از ${fa(r.total)} به‌روز شد`); if (r.errors.length) errToast(new Error(r.errors[0].error)); V3Catalog.body(CS.kind); },
  },
};

async function releaseWizard(kind) {
  const pv = await api(`/api/v3/catalog/${kind}/releases`, { body: { preview: true } });
  const rels = await api(`/api/v3/catalog/${kind}/releases`);
  const l = openLayer('modal', `<div class="card-h"><h3>انتشار r${fa(pv.next)} ${KIND[kind].many}</h3></div><div class="card-b">
    <div class="kpis"><div class="kpi"><span>در انتشار</span><b>${num(pv.count)}</b></div><div class="kpi"><span>تازه</span><b>${num(pv.added.length)}</b></div><div class="kpi"><span>تغییرکرده</span><b>${num(pv.changed.length)}</b></div><div class="kpi"><span>حذف</span><b>${num(pv.removed.length)}</b></div></div>
    <div class="hint mt8">فقط رکوردهای «آماده‌ی انتشار» با پیش‌نویسشان می‌آیند؛ رکوردهای منتشرشده‌ای که در کارگاه‌اند با همان نسخه‌ی قبلی می‌مانند. ${fa(pv.not_ready.length)} رکورد هنوز آماده نیست.</div>
    ${pv.changed.length ? `<div class="small mt8">تغییرکرده: ${pv.changed.slice(0, 12).map((s) => `<span class="tag ltr">${esc(s)}</span>`).join(' ')}</div>` : ''}
    <div class="field mt16"><label>عنوان انتشار</label><input class="inp" data-t value="انتشار r${fa(pv.next)}"></div>
    <h4>انتشارهای قبلی</h4>${rels.map((r) => `<div class="flex small"><span class="tag p">r${fa(r.number)}</span>${esc(r.title)}<span class="grow"></span><span class="xs muted">${fa(r.stats.count)} رکورد، ${jdate(r.created_at)}</span><a class="btn xs" href="/api/v3/catalog/${kind}/releases/${r.number}/file">${icon('download', 12)} ZIP</a></div>`).join('')}</div>
    <div class="drawer-f"><button class="btn" data-close>انصراف</button><button class="btn primary" data-ok ${pv.added.length + pv.changed.length + pv.removed.length ? '' : 'disabled'}>ساخت انتشار</button></div>`);
  l.box.querySelector('[data-ok]').onclick = async () => { const r = await api(`/api/v3/catalog/${kind}/releases`, { body: { title: l.box.querySelector('[data-t]').value } }); l.close(); okToast(`انتشار r${fa(r.number)} ساخته شد`); window.dispatchEvent(new HashChangeEvent('hashchange')); };
}

// ---------------------------------------------------------------------------------------------- صفحه‌ی رکورد
const RS = { view: 'final', tab: 'info' };
const VIEWS = [['final', 'نسخه‌ی نهایی کاتالوگ'], ['workshop', 'کارگاه ویرایش'], ['raw', 'داده‌ی خام'], ['diff', 'تفاوت‌ها'], ['history', 'تاریخچه']];
const jsonView = (o) => `<pre class="jsonv ltr">${esc(JSON.stringify(o, null, 2))}</pre>`;
export const V3Record = {
  title: (p) => KIND[p.kind].one,
  crumb: (p) => `${KIND[p.kind].many} — صفحه‌ی رکورد با نسخه‌ی نهایی باز می‌شود؛ ویرایش فقط در کارگاه`,
  top: (p) => `<a class="btn" href="#/v3/${p.kind}">${icon('chevronRight', 16)} ${KIND[p.kind].many}</a><button class="btn" data-act="r-export">${icon('download', 16)} خروجی</button>`,
  async render(p) {
    if (RS.key !== p.kind + p.id) Object.assign(RS, { key: p.kind + p.id, view: 'final', tab: 'info' });
    const v = await api(`/api/v3/catalog/${p.kind}/${p.id}`); RS.v = v; RS.kind = p.kind;
    const s = v.summary;
    const steps = ['raw', 'editing', 'review', 'fix', 'ready', 'catalog'];
    let body = '';
    if (RS.view === 'final') body = v.final ? `<div class="card-b">${s.unpublished ? `<div class="alert warn">${icon('alert', 18)}<div>کارگاه تغییر منتشرنشده دارد. <a data-act="r-view" data-k="diff" href="javascript:void 0">دیدن تفاوت‌ها</a></div></div>` : ''}
        <div class="grid2 mt16">${finalCard(p.kind, v.final, v)}<div><div class="xs muted mb8">JSON دقیقی که در ${esc(v.final_release)} به پنل می‌رود</div>${jsonView(v.final)}</div></div></div>`
      : `<div class="card-b">${emptyState('rocket', 'هنوز منتشر نشده', 'این رکورد نسخه‌ی کاتالوگ ندارد؛ در کارگاه کامل و «آماده‌ی انتشار» کنید.')}</div>`;
    else if (RS.view === 'raw') body = `<div class="card-b">${v.raw.length ? v.raw.map((r) => `<div class="mb8"><b>${esc(r.source)}</b> <span class="xs muted">${esc(r.source_ref)} ${jdate(r.created_at)}</span>${jsonView(r.data)}</div>`).join('') : emptyState('database', 'داده‌ی خام ندارد', 'رکوردهای کاتالوگ فعلی (r1) داده‌ی خام ندارند؛ داده‌ی خام خدمات از بانک‌های خام (مثل اسکرپ) می‌آید.')}</div>`;
    else if (RS.view === 'diff') body = `<div class="card-b"><h4 class="mt0">پیش‌نویس در برابر نسخه‌ی نهایی</h4>${diffTable(v.diff)}${v.raw.length ? `<h4>پیش‌نویس در برابر داده‌ی خام</h4>${diffTable(v.diff_raw)}` : ''}</div>`;
    else if (RS.view === 'history') {
      const revs = await api(`/api/revisions?entity=c3_${p.kind}&entity_id=${v.record.id}`);
      body = `<table class="tbl"><tbody>${revs.map((r) => `<tr><td><span class="tag">نسخه‌ی ${fa(r.rev)}</span></td><td>${esc(r.action_label)}</td><td class="xs">${esc(r.note || '')}</td><td class="xs muted">${esc(r.actor)} ${esc(r.user || '')}</td><td class="xs muted">${jdate(r.created_at)}</td>
        <td class="xs">${(r.fields || []).map(esc).join('، ')}</td><td>${r.rev !== revs[0].rev ? `<button class="btn xs" data-act="r-restore" data-rev="${r.rev}">بازگردانی</button>` : '<span class="tag p">فعلی</span>'}</td></tr>`).join('')}</tbody></table>`;
    } else body = workshop(p.kind, v);
    return `<div class="card"><div class="card-b flex"><div class="grow"><div class="flex wrap"><span class="tag">${KIND[p.kind].one}</span>${stageChip(s.stage)}<span class="xs muted">${esc(s.origin_label)}</span>${s.release ? `<span class="xs muted">${esc(s.release)}</span>` : ''}</div>
        <h2 style="margin:6px 0 0">${esc(v.record.title)}</h2><div class="xs muted ltr">${esc(v.record.slug)}</div></div>
        <div class="steps6">${steps.map((k) => `<span class="${k === s.stage ? 'on ' + STAGE[k][1] : ''}">${STAGE[k][0]}</span>`).join('')}</div></div>
      <div class="tabs">${VIEWS.map(([k, t]) => `<button class="${RS.view === k ? 'on' : ''} ${k === 'workshop' ? 'ws' : ''}" data-act="r-view" data-k="${k}">${t}${k === 'diff' && v.diff.length ? ` <span class="tag">${fa(v.diff.length)}</span>` : ''}</button>`).join('')}</div>${body}</div>`;
  },
  act: {
    'r-view': (el) => { RS.view = el.dataset.k; rerender(); },
    'r-tab': (el) => { RS.tab = el.dataset.k; rerender(); },
    'r-export': () => dl(`/api/v3/catalog/${RS.kind}/export`, { ids: [RS.v.record.id], format: 'json', layer: RS.v.final ? 'final' : 'draft' }).catch(errToast),
    'r-restore': async (el) => { await api('/api/revisions/restore', { body: { entity: `c3_${RS.kind}`, entity_id: RS.v.record.id, rev: +el.dataset.rev } }); okToast('بازگردانده شد'); rerender(); },
    'r-save': async () => { await saveWorkshop(); },
    'r-stage': async (el) => { const r = await api(`/api/v3/catalog/${RS.kind}/stage`, { body: { ids: [RS.v.record.id], stage: el.dataset.k || el.value } }); if (r.errors.length) errToast(new Error(r.errors[0].error)); else okToast('مرحله تغییر کرد'); rerender(); },
    'r-compat': () => compatEditor(RS.v.record.compat, async (rule) => { await save({ compat: rule }, 'سازگاری'); }, { derived: RS.kind === 'package' }),
    'r-pitem': async () => { const it = { id: 'p' + (Date.now() % 100000), role: 'base', model: 'guide', values: {} }; await save({ price: { ...RS.v.record.price, items: [...(RS.v.record.price.items || []), it] } }, 'قلم قیمت'); },
    'r-pdel': async (el) => { const items = RS.v.record.price.items.filter((x) => x.id !== el.dataset.id); await save({ price: { ...RS.v.record.price, items } }, 'حذف قلم قیمت'); },
    'r-prov': async (el) => provinceDialog(el.dataset.id),
    'r-pfor': async () => {
      const q = await promptDlg('قیمت برای یک خودرو', 'نام خودرو', '', 'مثلاً پژو ۲۰۶'); if (!q) return;
      const u = (await api('/api/v3/vehicles?size=1&q=' + encodeURIComponent(q))).items[0]; if (!u) return errToast(new Error('خودرو پیدا نشد'));
      const pr = await api(`/api/v3/catalog/${RS.kind}/${RS.v.record.id}/price?unit=${u.key}`);
      openLayer('modal', `<div class="card-h"><h3>${esc(u.title)}</h3></div><div class="card-b">${pr.compatible ? pr.items.map((x) => `<div class="flex"><span class="tag">${esc(x.role_label || x.role)}</span><b>${esc(x.text)}</b><span class="xs muted">${esc(x.source)}</span></div>`).join('') : esc(pr.text)}</div><div class="drawer-f"><button class="btn" data-close>بستن</button></div>`);
    },
  },
  change: {
    'r-stagesel': (el) => el.value && V3Record.act['r-stage'](el),
    'r-pf': (el) => { const it = RS.v.record.price.items.find((x) => x.id === el.dataset.id); if (el.dataset.f === 'model' || el.dataset.f === 'role') it[el.dataset.f] = el.value; else it.values = { ...(it.values || {}), [el.dataset.f]: el.value === '' ? null : (isNaN(el.value) ? el.value : Number(el.value)) }; RS.dirty = true; showDirty(); },
    'r-field': () => { RS.dirty = true; showDirty(); },
  },
  input: { 'r-field': () => { RS.dirty = true; showDirty(); } },
};
function rerender() { window.dispatchEvent(new HashChangeEvent('hashchange')); }
function showDirty() { const b = document.getElementById('ws-save'); if (b) b.disabled = !RS.dirty; }
async function save(data, note) {
  try { RS.v = await api(`/api/v3/catalog/${RS.kind}/${RS.v.record.id}`, { method: 'PATCH', body: { ...data, note } }); okToast('در کارگاه ذخیره شد'); RS.dirty = false; rerender(); } catch (e) { errToast(e); }
}
async function saveWorkshop() {
  const box = document.getElementById('ws-form'); if (!box) return;
  const data = { values: {} };
  box.querySelectorAll('[data-fk]').forEach((e) => {
    const k = e.dataset.fk;
    if (k === 'title') data.title = e.value;
    else if (k === 'category_id' || k === 'group_id') data[k] = e.value ? +e.value : null;
    else if (e.dataset.list) data.values[k] = e.value.split('\n').map((x) => x.trim()).filter(Boolean);
    else data.values[k] = e.value;
  });
  if (RS.v.record.price) data.price = RS.v.record.price;
  await save(data, 'کارگاه');
}
function diffTable(d) {
  return d.length ? `<table class="tbl"><thead><tr><th>فیلد</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${d.map((c) => `<tr><td class="ltr xs">${esc(c.field)}</td><td class="dold">${esc(typeof c.old === 'string' ? c.old : JSON.stringify(c.old))}</td><td class="dnew">${esc(typeof c.new === 'string' ? c.new : JSON.stringify(c.new))}</td></tr>`).join('')}</tbody></table>`
    : '<div class="hint">تفاوتی نیست.</div>';
}
function finalCard(kind, f, v) {
  const rows = kind === 'service'
    ? [['دسته', f.category_slug], ['توضیح کوتاه', f.short_description], ['شرح', f.long_description], ['قیمت', `${f.pricing_mode === 'regulated' ? 'مصوب' : 'تعیین کسب‌وکار'}، حداقل ${num(Math.round(+f.min_price || 0))} تومان`], ['سازگاری', v.summary.compat_text], ['تصاویر', (f.image_keys || []).length ? fa(f.image_keys.length) : 'ندارد']]
    : [['گروه', f.group?.name], ['کوتاه', f.short], ['خدمات', (f.services || []).map((s) => s.name + (s.required ? '' : ' (اختیاری)')).join('، ')], ['کالاها', (f.products || []).map((p) => p.category_name).join('، ') || '—'], ['مدل قیمت', `${f.price_model}، ${f.pricing_type}`], ['سازگاری', `${v.summary.compat_text} (${fa(v.summary.compat_count)} خودرو)`]];
  return `<div class="finalcard">${rows.map(([k, x]) => `<div class="fr"><span class="xs muted">${k}</span><div>${esc(x ?? '—')}</div></div>`).join('')}</div>`;
}
const SVC_TEXT = [['short_description', 'توضیح کوتاه', 1], ['long_description', 'شرح کامل', 1], ['vendor_description', 'شرح برای کسب‌وکار', 1], ['user_do_and_donts_description', 'بایدها و نبایدهای مشتری', 1], ['vendor_do_and_donts_description', 'بایدها و نبایدهای کسب‌وکار', 1]];
const PKG_TEXT = [['short', 'توضیح کوتاه', 1], ['description', 'شرح', 1], ['offer_title_template', 'الگوی عنوان عرضه', 0], ['business_pricing_text', 'متن قیمت‌گذاری برای کسب‌وکار', 1]];
function workshop(kind, v) {
  const r = v.record, vals = r.values || {};
  const tabs = [['info', 'اطلاعات'], ...(kind === 'package' ? [['parts', 'اجزا']] : []), ['compat', 'سازگاری'], ['price', 'قیمت'], ['rel', 'ارتباطات']];
  let inner = '';
  if (RS.tab === 'info') {
    inner = `<div id="ws-form" class="form-grid"><div class="field full"><label>عنوان</label><input class="inp" data-fk="title" data-input="r-field" value="${attr(r.title)}"></div>
      ${(kind === 'service' ? SVC_TEXT : PKG_TEXT).map(([k, n, long]) => `<div class="field ${long ? 'full' : ''}"><label>${n}</label>${long ? `<textarea class="inp" rows="3" data-fk="${k}" data-input="r-field">${esc(vals[k] ?? '')}</textarea>` : `<input class="inp" data-fk="${k}" data-input="r-field" value="${attr(vals[k] ?? '')}">`}</div>`).join('')}</div>`;
  } else if (RS.tab === 'parts') {
    const c = r.components || {};
    inner = `<h4 class="mt0">خدمات</h4><table class="tbl"><tbody>${(c.services || []).map((s) => `<tr><td>${esc(s.name)}</td><td class="ltr xs">${esc(s.slug)}</td><td>${s.required ? '<span class="tag p">اجباری</span>' : '<span class="tag">اختیاری</span>'}</td></tr>`).join('')}</tbody></table>
      <h4>جایگاه‌های کالا</h4><table class="tbl"><tbody>${(c.products || []).map((p) => `<tr><td>${esc(p.category_name)}</td><td class="xs">${(p.catalog_products || []).map((x) => esc(x.name)).join('، ')}</td><td>${p.required ? '<span class="tag p">اجباری</span>' : '<span class="tag">اختیاری</span>'}</td></tr>`).join('') || '<tr><td class="muted">ندارد</td></tr>'}</tbody></table>`;
  } else if (RS.tab === 'compat') {
    inner = `<div class="flex"><div class="grow"><b>${esc(v.summary.compat_text)}</b><div class="xs muted">${fa(v.summary.compat_count)} خودرو</div></div><button class="btn primary" data-act="r-compat">${icon('edit', 14)} ویرایش سازگاری</button></div>
      ${r.compat?.legacy ? `<div class="alert warn mt16">${icon('alert', 18)}<div>کلاس قدیمی پنل (${esc(JSON.stringify(r.compat.legacy.vehicle_class_ids))}) هنوز به طبقه‌ی خودرو نگاشت نشده است.</div></div>` : ''}`;
  } else if (RS.tab === 'price') {
    const models = RS.meta?.price_models || [];
    inner = `<div class="flex"><b>اقلام قیمت</b><span class="grow"></span><button class="btn sm" data-act="r-pfor">${icon('car', 14)} قیمت برای یک خودرو</button><button class="btn sm" data-act="r-pitem">${icon('plus', 14)} قلم</button></div>
      <table class="tbl mt8"><thead><tr><th>نقش</th><th>مدل</th><th>مقدارها</th><th>استان‌ها</th><th></th></tr></thead><tbody>${(r.price.items || []).map((it) => `<tr>
        <td><select class="inp sm" data-change="r-pf" data-id="${it.id}" data-f="role">${Object.entries(RS.meta?.price_roles || {}).map(([k, n]) => `<option value="${k}" ${k === it.role ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
        <td><select class="inp sm" data-change="r-pf" data-id="${it.id}" data-f="model">${models.map((m) => `<option value="${m.key}" ${m.key === it.model ? 'selected' : ''}>${m.label}</option>`).join('')}</select></td>
        <td>${it.rows ? `<span class="xs">${esc(it.axis_label || it.axis || '')}: ${fa(it.rows.length)} نرخ</span>` : (models.find((m) => m.key === it.model)?.fields || []).map((f) => `<input class="inp sm ltr" style="width:110px" placeholder="${f}" data-change="r-pf" data-id="${it.id}" data-f="${f}" value="${attr(it.values?.[f] ?? '')}">`).join(' ')}</td>
        <td>${fa(Object.keys(it.provinces || {}).length)} <button class="btn xs" data-act="r-prov" data-id="${it.id}">قیمت استانی</button></td><td><button class="btn xs ghost" data-act="r-pdel" data-id="${it.id}">${icon('trash', 12)}</button></td></tr>`).join('')}</tbody></table>
      <div class="hint mt8">قیمت لایه‌ی اختیاری است؛ اسکیمای خروجی تعیین می‌کند کدام قلم به پنل برود. استانِ بی‌جدول و خانه‌ی خالی استانی از سراسری ارث می‌برد.</div>`;
  } else {
    const rel = v.relations || {};
    inner = `<div class="grid2"><div><h4 class="mt0">دسته</h4>${(rel.category || []).map((x) => esc(x.name)).join(' / ') || '—'}<h4>کالاهای مرتبط</h4><div class="flex wrap">${(rel.consumes || []).map((x) => `<span class="tag">${esc(x.name)}</span>`).join('') || '—'}</div></div>
      <div><h4 class="mt0">پکیج‌های شامل این خدمت</h4>${(rel.packages || []).map((x) => `<a class="tag p" href="#/v3/package/${x.id}">${esc(x.title)}</a>`).join(' ') || '—'}<h4>خدمات مرتبط</h4>${(rel.related || []).map((x) => `<a class="tag" href="#/v3/service/${x.id}">${esc(x.title)}</a>`).join(' ') || '—'}</div></div>`;
  }
  const checks = v.checks.map((c) => `<span class="xs ${c.ok ? '' : 'bad'}">${c.ok ? '✓' : '✗'} ${esc(c.label)}</span>`).join(' ');
  return `<div class="workshop"><div class="ws-note">${icon('edit', 16)} تغییرات این‌جا تا انتشار بعدی وارد کاتالوگ نهایی نمی‌شود.</div>
    <div class="flex wrap mt8">${checks}<span class="grow"></span><select class="inp sm" style="width:170px" data-change="r-stagesel"><option value="">تغییر مرحله…</option>${['editing', 'review', 'fix', 'ready'].map((k) => `<option value="${k}">${STAGE[k][0]}</option>`).join('')}</select>
    <button class="btn primary" id="ws-save" data-act="r-save" disabled>${icon('save', 14)} ذخیره در کارگاه</button></div>
    <div class="tabs mt8">${tabs.map(([k, t]) => `<button class="${RS.tab === k ? 'on' : ''}" data-act="r-tab" data-k="${k}">${t}</button>`).join('')}</div><div class="card-b">${inner}</div></div>`;
}
async function provinceDialog(itemId) {
  const meta = RS.meta || await api('/api/v3/catalog/meta');
  const it = RS.v.record.price.items.find((x) => x.id === itemId);
  const l = openLayer('modal', `<div class="card-h"><h3>قیمت استانی</h3></div><div class="card-b form-grid">
    <div class="field"><label>استان</label><select class="inp" data-p>${meta.provinces.map((p) => `<option value="${p.slug}">${esc(p.name)}${(it.provinces || {})[p.slug] ? ' ✓' : ''}</option>`).join('')}</select></div>
    <div class="field"><label>روش</label><select class="inp" data-m><option value="copy">کپی از سراسری</option><option value="percent">٪ تغییر نسبت به سراسری</option><option value="clear">حذف (بازگشت به سراسری)</option></select></div>
    <div class="field"><label>درصد (برای ٪ تغییر)</label><input class="inp ltr" type="number" data-pc value="10"></div></div>
    <div class="drawer-f"><button class="btn" data-close>انصراف</button><button class="btn primary" data-ok>اعمال</button></div>`);
  l.box.querySelector('[data-ok]').onclick = async () => {
    RS.v = await api(`/api/v3/catalog/${RS.kind}/${RS.v.record.id}/province-price`, { body: { item_id: itemId, province: l.box.querySelector('[data-p]').value, mode: l.box.querySelector('[data-m]').value, percent: +l.box.querySelector('[data-pc]').value } });
    l.close(); okToast('قیمت استانی ذخیره شد (در کارگاه)'); rerender();
  };
}
V3Record.mount = async () => { RS.meta = RS.meta || await api('/api/v3/catalog/meta'); RS.dirty = false; };

// ---------------------------------------------------------------------------------------------- دسته‌بندی‌ها
const TS = { tree: 'business', sel: null };
export const V3Taxonomy = {
  title: 'دسته‌بندی‌ها',
  crumb: 'گروه‌های کسب‌وکاری، درخت کالا و انواع فروشنده؛ جابه‌جایی با کشیدن و رها کردن، ادغام و حذف نرم با ریویژن',
  top: () => `<button class="btn primary" data-act="t-add">${icon('plus', 16)} ${TS.tree === 'business' ? 'گروه کسب‌وکاری' : TS.tree === 'product' ? 'گروه کالا' : 'نوع فروشنده'}</button>`,
  async render() {
    const tree = await api(`/api/v3/taxonomy/tree/${TS.tree}`);
    TS.nodes = tree;
    const node = (n) => `<div class="tx-node ${TS.sel === n.id ? 'on' : ''}" draggable="true" data-act="t-sel" data-id="${n.id}" data-kind="${n.kind}"><b>${esc(n.name)}</b><span class="xs muted ltr">${esc(n.slug)}</span><span class="grow"></span><span class="xs muted">${Object.entries(n.usage || {}).map(([k, x]) => `${fa(x)} ${k}`).join('، ')}</span></div>
      ${(n.children || []).length ? `<div class="tx-kids">${n.children.map(node).join('')}</div>` : ''}`;
    return `<div class="seg">${[['business', 'گروه‌های کسب‌وکاری'], ['product', 'درخت کالا'], ['seller', 'انواع فروشنده']].map(([k, t]) => `<button class="${TS.tree === k ? 'on' : ''}" data-act="t-tree" data-k="${k}">${t}</button>`).join('')}</div>
      <div class="split mt16" style="grid-template-columns:1fr 380px"><div class="card"><div class="card-b" id="tx-tree">${tree.map(node).join('')}</div></div><div class="card" id="tx-side">${emptyState('tree', 'یک گره را انتخاب کنید', 'برای جابه‌جایی زیردسته، آن را روی گروه دیگر بکشید.')}</div></div>`;
  },
  async mount() {
    if (TS.sel) await this.side(TS.sel);
    const el = document.getElementById('tx-tree'); let drag = null;
    el.addEventListener('dragstart', (e) => { const n = e.target.closest('.tx-node'); if (n) drag = n.dataset; });
    el.addEventListener('dragover', (e) => { if (drag) e.preventDefault(); });
    el.addEventListener('drop', async (e) => {
      e.preventDefault(); const n = e.target.closest('.tx-node'); if (!n || !drag || n.dataset.id === drag.id) return;
      try { await api(`/api/v3/taxonomy/${drag.id}/move`, { body: { parent_id: +n.dataset.id } }); okToast('جابه‌جا شد'); rerender(); } catch (err) { errToast(err); }
      drag = null;
    });
  },
  async side(id) {
    const n = await api(`/api/v3/taxonomy/${id}`);
    document.getElementById('tx-side').innerHTML = `<div class="card-h"><h3>${esc(n.name)}</h3><span class="tag">${esc(n.kind_label)}</span></div><div class="card-b">
      <div class="xs muted">${n.path.map((x) => esc(x.name)).join(' / ')}</div>
      <div class="field mt8"><label>نام</label><input class="inp" data-tf="name" value="${attr(n.name)}"></div><div class="field"><label>اسلاگ</label><input class="inp ltr" data-tf="slug" value="${attr(n.slug)}"></div>
      <div class="field"><label>نام‌های دیگر</label><input class="inp" data-tf="aliases" value="${attr(n.aliases.join('، '))}"></div><div class="field"><label>تصویر شاخص (نشانی)</label><input class="inp ltr" data-tf="image" value="${attr(n.image)}"></div>
      <div class="flex wrap mt8"><button class="btn primary sm" data-act="t-save" data-id="${n.id}">ذخیره</button>${['group', 'pgroup'].includes(n.kind) ? `<button class="btn sm" data-act="t-child" data-id="${n.id}" data-kind="${n.kind}">${icon('plus', 12)} زیرشاخه</button>` : ''}<button class="btn sm" data-act="t-merge" data-id="${n.id}" data-kind="${n.kind}">${icon('merge', 12)} ادغام</button><button class="btn sm ghost danger" data-act="t-del" data-id="${n.id}">${icon('trash', 12)}</button></div>
      ${Object.keys(n.usage).length ? `<div class="mt16 small">${Object.entries(n.usage).map(([k, x]) => `${fa(x)} ${k}`).join('، ')}</div>` : ''}
      ${n.relations.length ? `<h4>روابط</h4><div class="flex wrap">${n.relations.slice(0, 20).map((r) => `<span class="tag">${esc(r.type)}: ${esc(r.a_id === n.id ? r.b_name : r.a_name)}</span>`).join('')}</div>` : ''}</div>`;
  },
  act: {
    't-tree': (el) => { TS.tree = el.dataset.k; TS.sel = null; rerender(); },
    't-sel': (el) => { TS.sel = +el.dataset.id; document.querySelectorAll('.tx-node').forEach((x) => x.classList.toggle('on', x === el)); V3Taxonomy.side(TS.sel); },
    't-save': async (el) => {
      const v = Object.fromEntries([...document.querySelectorAll('[data-tf]')].map((e) => [e.dataset.tf, e.value]));
      v.aliases = v.aliases.split(/[،,]/).map((x) => x.trim()).filter(Boolean);
      try { await api(`/api/v3/taxonomy/${el.dataset.id}`, { method: 'PATCH', body: v }); okToast('ذخیره شد'); rerender(); } catch (e) { errToast(e); }
    },
    't-add': async () => {
      const name = await promptDlg('گره‌ی تازه', 'نام'); if (!name) return; const slug = await promptDlg('گره‌ی تازه', 'اسلاگ انگلیسی'); if (!slug) return;
      await api('/api/v3/taxonomy', { body: { kind: { business: 'group', product: 'pgroup', seller: 'seller' }[TS.tree], name, slug } }); rerender();
    },
    't-child': async (el) => {
      const name = await promptDlg('زیرشاخه', 'نام'); if (!name) return; const slug = await promptDlg('زیرشاخه', 'اسلاگ انگلیسی'); if (!slug) return;
      await api('/api/v3/taxonomy', { body: { kind: el.dataset.kind === 'group' ? 'category' : 'pcat', name, slug, parent_id: +el.dataset.id } }); rerender();
    },
    't-merge': async (el) => {
      const flat = await api(`/api/v3/taxonomy?tree=${TS.tree}`);
      const l = openLayer('modal', `<div class="card-h"><h3>ادغام</h3></div><div class="card-b"><div class="field"><label>در کدام گره ادغام شود؟</label><select class="inp" data-v>${flat.filter((x) => x.kind === el.dataset.kind && x.id !== +el.dataset.id).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><div class="hint">رکوردها، زیرشاخه‌ها و روابط منتقل می‌شوند و اسلاگ این گره نام دیگر مقصد می‌شود.</div></div></div>
        <div class="drawer-f"><button class="btn" data-close>انصراف</button><button class="btn primary" data-ok>ادغام</button></div>`);
      l.box.querySelector('[data-ok]').onclick = async () => { await api(`/api/v3/taxonomy/${el.dataset.id}/merge`, { body: { into: +l.box.querySelector('[data-v]').value } }); l.close(); TS.sel = null; okToast('ادغام شد'); rerender(); };
    },
    't-del': async (el) => {
      let r = await api(`/api/v3/taxonomy/${el.dataset.id}`, { method: 'DELETE' });
      if (!r.deleted && await confirmDlg('حذف گره', `${esc(r.message)}<div class="mt8">${Object.entries(r.usage).map(([k, x]) => `${fa(x)} ${k}`).join('، ')}</div>`, 'حذف (برگشت‌پذیر)', true)) r = await api(`/api/v3/taxonomy/${el.dataset.id}?force=1`, { method: 'DELETE' });
      if (r.deleted) { TS.sel = null; okToast('حذف شد'); rerender(); }
    },
  },
};

export const V3Provinces = {
  title: 'قیمت استانی',
  crumb: 'رکوردهای دارای نرخ مصوب × استان‌ها؛ استان بی‌جدول از نرخ سراسری ارث می‌برد',
  async render() {
    const [s, p] = await Promise.all([api('/api/v3/catalog/service/provinces'), api('/api/v3/catalog/package/provinces')]);
    const rows = [...s.rows.map((r) => ({ ...r, kind: 'service' })), ...p.rows.map((r) => ({ ...r, kind: 'package' }))];
    const provs = s.provinces;
    return rows.length ? `<div class="card"><div class="tbl-wrap"><table class="tbl matrix"><thead><tr><th>رکورد</th><th>محور نرخ</th>${provs.map((x) => `<th class="xs">${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) =>
      `<tr><td><a href="#/v3/${r.kind}/${r.id}">${esc(r.title)}</a></td><td class="xs">${esc(r.axis || 'سراسری')}</td>${provs.map((x) => `<td>${r.provinces.includes(x.slug) ? '<span class="tag p">جدول</span>' : '<span class="xs muted">ارث</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`
      : emptyState('tag', 'رکورد مصوبی نیست', 'نرخ مصوب در لایه‌ی قیمت هر رکورد تعریف می‌شود.');
  },
};
