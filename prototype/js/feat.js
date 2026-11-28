/* تصویر شاخص برای هر نود: برند، مدل، تیپ، طبقه و مقدارش، ویژگی، مجموعه، گروه و زیردسته، رکورد کاتالوگ و … */
'use strict';
const FEAT_KINDS = { brand: 'برند خودرو', model: 'مدل خودرو', unit: 'تیپ خودرو', dim: 'طبقه‌ی خودرو', dimv: 'مقدار طبقه', attr: 'ویژگی خودرو', attrv: 'مقدار ویژگی', vset: 'مجموعه‌ی خودرو', tax: 'گروه یا دسته', service: 'خدمت', package: 'پکیج', product: 'محصول', reltype: 'نوع رابطه' };
const Feat = {
  c: null,
  col() { return this.c || (this.c = new Col('feat', [])); },
  key: (kind, id) => kind + '|' + id,
  get(kind, id) { return this.col().get(this.key(kind, id)); },
  set(kind, id, v) { const k = this.key(kind, id); const cur = this.get(kind, id); const rec = { id: k, kind, ref: id, ...v, by: Auth.user?.name || 'سیستم', ts: Date.now() }; if (cur) this.col().update(k, rec); else this.col().add(rec); Rev.add({ ent: 'feat', id: k, title: `تصویر شاخص ${FEAT_KINDS[kind] || kind}`, changes: [{ f: 'تصویر شاخص', from: cur ? 'داشت' : '—', to: v.src ? 'بارگذاری' : v.gen ? 'تولید AI (' + v.gen.mode + ')' : '—' }] }); this.refresh(kind, id); },
  clear(kind, id) { const k = this.key(kind, id); if (this.get(kind, id)) this.col().remove(k); this.refresh(kind, id); },
  count(kind) { return this.col().all().filter((x) => !kind || x.kind === kind).length; },
  refresh(kind, id) { const k = CSS.escape(this.key(kind, id)); $$(`[data-feats="${k}"]`).forEach((el) => { el.outerHTML = featImg(kind, id, parseInt(el.style.width) || 40, { label: el.dataset.featLabel, ic: el.dataset.featIc, static: true }); }); $$(`.fi[data-feat="${k}"]`).forEach((el) => { el.outerHTML = featImg(kind, id, parseInt(el.style.width) || 40, { label: el.dataset.featLabel, ic: el.dataset.featIc, round: el.classList.contains('round') }); }); Bus.emit('feat', { kind, id }); },
};
function featInner(kind, id, size, ic) {
  const f = Feat.get(kind, id);
  if (f?.src) return `<img src="${f.src}" alt="">`;
  if (f?.gen) return clayIcon(f.gen.seed, f.gen.mode === '3d' ? 'clay' : f.gen.mode, f.gen.ic || ic);
  return `<span class="fi-empty">${icon(ic, Math.max(12, Math.round(size * 0.42)))}</span>`;
}
function featImg(kind, id, size = 40, o = {}) {
  const ic = o.ic || 'image', f = Feat.get(kind, id);
 if (o.static) return `<span class="fi ${f ? 'has' : ''} static" style="width:${size}px;height:${size}px" data-feats="${esc(Feat.key(kind, id))}" data-feat-label="${esc(o.label || '')}" data-feat-ic="${ic}">${featInner(kind, id, size, ic)}</span>`;
  return `<span class="fi ${f ? 'has' : ''} ${o.round ? 'round' : ''}" style="width:${size}px;height:${size}px" data-feat="${esc(Feat.key(kind, id))}" data-feat-label="${esc(o.label || '')}" data-feat-ic="${ic}" title="تصویر شاخص${o.label ? ' «' + esc(o.label) + '»' : ''} — برای تغییر کلیک کنید">${featInner(kind, id, size, ic)}</span>`;
}
function resizeToDataURL(file, max = 512) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); let out = cv.toDataURL('image/webp', 0.86); if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/png'); res(out); }; img.onerror = rej; img.src = fr.result; };
    fr.onerror = rej; fr.readAsDataURL(file);
  });
}
function openFeatPicker(kind, id, label, ic) {
  let tab = 'ai', mode = 'clay', seeds = [], pick = null;
  const f0 = Feat.get(kind, id);
  const m = modal({ title: 'تصویر شاخص', sub: `${esc(FEAT_KINDS[kind] || kind)}: <b>${esc(label || id)}</b>`, size: 'lg', body: '<div id="fp"></div>' });
  const B = $('#fp', m.body);
  const draw = () => {
    B.innerHTML = `<div class="row gap16 mb12"><div class="fi big ${f0 ? 'has' : ''}" style="width:96px;height:96px">${featInner(kind, id, 96, ic)}</div><div class="grow small muted" style="line-height:1.9">هر نود (برند، مدل، تیپ، طبقه، ویژگی، گروه، زیردسته، رکورد…) یک تصویر شاخص جدا دارد که در فهرست‌ها، مرور گروهی و خروجی (فیلد <span class="ltr">image</span> هر نود) استفاده می‌شود. ${f0 ? `فعلی: ${f0.src ? 'بارگذاری‌شده' : 'تولید AI'} • ${esc(f0.by)} • ${ago(f0.ts)}` : 'هنوز تصویر شاخص ندارد.'}</div></div>`
      + tabsHTML([['ai', 'تولید با هوش مصنوعی'], ['upload', 'بارگذاری'], ['3d', 'از استودیوی سه‌بعدی']], tab) + '<div id="fpb"></div>';
    const T = $('#fpb', B);
    if (tab === 'upload') T.innerHTML = `<label class="drop" style="display:grid;place-items:center;gap:6px;border:2px dashed var(--line-2);border-radius:14px;padding:28px;cursor:pointer;text-align:center">${icon('upload', 26)}<b class="small">فایل تصویر را این‌جا رها کنید یا کلیک کنید</b><span class="tiny muted">PNG، JPG، WEBP یا SVG • بزرگ‌تر از ۵۱۲ پیکسل کوچک می‌شود • در نسخه‌ی اصلی، حذف پس‌زمینه و تراز روی آن اجرا می‌شود</span><input type="file" accept="image/*" id="fpf" hidden></label>`;
    else if (tab === 'ai') T.innerHTML = `<div class="grid g2"><div class="field"><label>سبک</label>${seg([['clay', 'سه‌بعدی Soft Clay'], ['real', 'واقع‌گرا'], ['fancy', 'فانتزی']], mode, 'fmode')}</div><div class="field"><label>هارنس</label><select class="inp sm">${DB.harness.all().filter((h) => h.kind === 'image').map((h) => `<option>${esc(h.n)}</option>`).join('')}</select></div></div><div class="field"><label>پرامپت (خودکار از نام نود)</label><div class="inwrap"><textarea class="inp" rows="2" id="fpp">${esc(label || '')}${kind === 'brand' ? ' — لوگوی ساده‌شده‌ی سه‌بعدی' : kind === 'unit' || kind === 'model' ? ' — خودروی سه‌رخ، پس‌زمینه‌ی خنثی' : ''}</textarea></div></div><button class="btn ai-btn" data-act="fgen">${icon('sparkles', 15)} تولید سه گزینه</button>${seeds.length ? `<div class="row gap12 mt12">${seeds.map((s, i) => `<button class="fi pick ${pick === i ? 'on' : ''}" style="width:120px;height:120px" data-act="fpick" data-i="${i}">${clayIcon(s, mode, ic)}</button>`).join('')}</div><div class="tiny muted mt8">پیش‌نمایش نمایشی؛ در نسخه‌ی اصلی، اتصال تصویر فعال و هارنس انتخابی خروجی را می‌سازند.</div>` : ''}`;
    else T.innerHTML = `<div class="alert info small">${icon('cube', 16)}<div>استودیوی سه‌بعدی روی سرور جدا اجرا می‌شود. این گزینه برای «${esc(label || id)}» یک صحنه با المان پیش‌نهادی می‌سازد، رندر PNG شفاف می‌گیرد و نتیجه را این‌جا برمی‌گرداند.</div></div><div class="row mt12"><button class="btn primary" data-act="f3d">${icon('cube', 15)} ساخت و رندر در استودیوی سه‌بعدی</button><a class="btn" href="#/3d?node=${encodeURIComponent(kind + '|' + id)}&label=${encodeURIComponent(label || '')}">باز کردن در استودیو (نمای کامل)</a></div>`;
    const inp = $('#fpf', B);
    if (inp) { inp.onchange = async () => { const fl = inp.files[0]; if (!fl) return; try { const src = await resizeToDataURL(fl); Feat.set(kind, id, { src, gen: null, name: fl.name }); toast('تصویر شاخص بارگذاری شد.'); m.close(); } catch (e) { toast('خواندن تصویر ممکن نشد.', { icon: 'alert' }); } }; const dz = inp.closest('.drop'); dz.ondragover = (e) => e.preventDefault(); dz.ondrop = (e) => { e.preventDefault(); const fl = e.dataTransfer.files[0]; if (fl) { const dt = new DataTransfer(); dt.items.add(fl); inp.files = dt.files; inp.onchange(); } }; }
  };
  let foot = $('.modal-f', m.el); if (!foot) { foot = document.createElement('div'); foot.className = 'modal-f'; $('.modal', m.el).appendChild(foot); }
  foot.innerHTML = `${f0 ? `<button class="btn ghost danger" data-x2="del">${icon('trash', 14)} حذف تصویر شاخص</button><span class="grow"></span>` : '<span class="grow"></span>'}<button class="btn" data-x2="close">بستن</button><button class="btn primary" data-x2="save">ثبت گزینه‌ی انتخابی</button>`;
  foot.onclick = (e) => { const b = e.target.closest('[data-x2]'); if (!b) return; const a = b.dataset.x2; if (a === 'close') m.close(); if (a === 'del') { Feat.clear(kind, id); toast('حذف شد.'); m.close(); } if (a === 'save') { if (pick == null) { toast('اول یک گزینه تولید و انتخاب کنید.'); return; } Feat.set(kind, id, { src: null, gen: { seed: seeds[pick], mode, ic } }); toast('تصویر شاخص ثبت شد.'); m.close(); } };
  bind(B, {
    tab: (el) => { tab = el.dataset.v; draw(); }, fmode: (el) => { mode = el.dataset.v; seeds = []; pick = null; draw(); },
    fgen: (el) => { el.disabled = true; el.innerHTML = 'در حال تولید…'; setTimeout(() => { const base = ($('#fpp', B)?.value || label || id) + Date.now(); seeds = [0, 1, 2].map((i) => base + ':' + i); pick = 0; draw(); }, 700); },
    fpick: (el) => { pick = +el.dataset.i; draw(); },
    f3d: (el) => { el.disabled = true; el.innerHTML = 'در حال رندر در استودیوی سه‌بعدی…'; const j = Jobs.quick('image', `رندر سه‌بعدی تصویر شاخص «${label || id}»`); setTimeout(() => { j.done(); Feat.set(kind, id, { src: null, gen: { seed: 'r3d' + label + Date.now(), mode: '3d', ic } }); toast('رندر سه‌بعدی ثبت شد.', { icon: 'cube' }); m.close(); }, 1300); },
  });
  draw();
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-feat]'); if (!el || el.closest('.modal') || el.closest('.drawer')) return;
  e.preventDefault(); e.stopPropagation();
  const [kind, id] = el.dataset.feat.split('|');
  openFeatPicker(kind, id, el.dataset.featLabel, el.dataset.featIc);
}, true);
