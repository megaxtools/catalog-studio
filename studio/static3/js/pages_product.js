/* نسخه‌ی ۳.۵ — ویرایش کامل هر محصول بانک تمیز و ویرایشگر تصویر واقعی در رابط تازه.
   صفحه‌ی محصول: اطلاعات (فیلدهای هسته، برند و دسته از فهرست مرجع، سازگاری خودرو، همه‌ی فیلدهای اسکیما، AI)، تصاویر
   (بارگذاری، لینک، AI، ترتیب، شاخص، حذف پس‌زمینه، ویرایش)، نسخه‌ها (ریویژن و بازگردانی) و داده‌ی خام.
   ویرایشگر تصویر همان چیدمان «استودیوی تصویر» پروتوتایپ است و همان «دستور ویرایش» غیرمخرب سرور (image_editor) را می‌سازد:
   مختصات پاک‌کن و برش در فضای تصویر اصلیِ چرخیده/قرینه‌شده است و فیلترها معادل CSS مرورگرند، پس پیش‌نمایش و نتیجه یکی است. */
'use strict';

const WBP = (id, sub = '', opts) => PIPE(`wb/products/${id}${sub}`, opts);
const imgUrl = (p, im, kind = 'final') => `/api/v3/wbimg/${p.id}/${im.id}/${kind}?v=${encodeURIComponent(p.updated_at || '')}`;
const toLines = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join('\n') : v == null ? '' : String(v));
const ACTOR_FA = { ui: 'رابط', mcp: 'ایجنت', api: 'API', ai: 'هوش مصنوعی', workflow: 'جریان کار', system: 'سیستم', import: 'ورود' };
const fileToDataUrl = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('فایل خوانده نشد.')); r.readAsDataURL(f); });

/* ---------- ورودی هر ستون اسکیما (همان قالب مقدار رابط پیشین) ---------- */
function colField(col, v) {
  const inp = col.input || 'text';
  if (inp === 'bullet_groups') {
    const val = v && typeof v === 'object' ? v : {};
    return `<div class="grid g2">${(col.groups || []).map((g) => `<div class="field"><label>${esc(g.label)} <span class="tiny muted ltr">${esc(g.key)}</span></label><textarea class="inp" rows="4" data-bg="${esc(g.key)}" placeholder="هر خط یک بولت">${esc(toLines(val[g.key]))}</textarea></div>`).join('')}</div>`;
  }
  if (inp === 'group') {
    const val = v && typeof v === 'object' ? v : {};
    return `<div class="grid g4">${(col.subkeys || []).map((s) => `<div class="field"><label class="tiny ltr">${esc(s)}</label><input class="inp ltr" data-sub="${esc(s)}" value="${esc(val[s] ?? '')}" inputmode="decimal"></div>`).join('')}</div>`;
  }
  if (inp === 'specs' || inp === 'json' || inp === 'vehicles') return `<textarea class="inp ltr" rows="${inp === 'specs' ? 7 : 3}" data-json ${inp === 'vehicles' ? 'readonly' : ''}>${esc(v === undefined || v === null || v === '' ? '' : JSON.stringify(v, null, 2))}</textarea>${inp === 'specs' ? '<div class="tiny muted mt8">فهرست مشخصات به‌شکل JSON؛ هر ردیف group، name و value.</div>' : inp === 'vehicles' ? '<div class="tiny muted mt8">سازگاری از کادر «سازگاری با خودرو» بالا ویرایش می‌شود.</div>' : ''}`;
  if (inp === 'images') return `<textarea class="inp ltr" rows="3" data-lines>${esc(toLines(v))}</textarea><div class="tiny muted mt8">هر خط لینک یک تصویر.</div>`;
  if (inp === 'bool') return `<select class="inp" data-text><option value="false" ${String(v) !== 'true' ? 'selected' : ''}>خیر (false)</option><option value="true" ${String(v) === 'true' ? 'selected' : ''}>بله (true)</option></select>`;
  if (inp === 'longtext' || inp === 'bullets') return `<textarea class="inp" rows="${inp === 'bullets' ? 4 : 5}" data-text ${inp === 'bullets' ? 'placeholder="هر خط یک بولت"' : ''}>${esc(toLines(v))}</textarea>`;
  const ltr = ['auto', 'mapping', 'constant'].includes(col.kind) || inp === 'image' || inp === 'number';
  return `<input class="inp ${ltr ? 'ltr' : ''}" data-text value="${esc(typeof v === 'object' && v !== null ? JSON.stringify(v) : v ?? '')}">`;
}
function colRead(el, col) {
  const inp = col.input || 'text';
  if (inp === 'bullet_groups') { const o = {}; $$('[data-bg]', el).forEach((t) => { o[t.dataset.bg] = t.value.split('\n').map((x) => x.replace(/^[•\-*]\s*/, '').trim()).filter(Boolean); }); return o; }
  if (inp === 'group') { const o = {}; $$('[data-sub]', el).forEach((t) => { o[t.dataset.sub] = t.value.trim(); }); return o; }
  const j = $('[data-json]', el);
  if (j) { if (!j.value.trim()) return ''; try { return JSON.parse(j.value); } catch (e) { throw new Error(`JSON ستون «${col.label || col.key}» معتبر نیست.`); } }
  const l = $('[data-lines]', el); if (l) return l.value.split('\n').map((x) => x.trim()).filter(Boolean);
  const t = $('[data-text]', el); return t ? t.value : '';
}

/* ---------- انتخاب برند یا دسته از فهرست مرجع ---------- */
function refPicker(kind, cur, raw) {
  const n = kind === 'brand' ? 'برند' : 'دسته‌بندی';
  return new Promise((resolve) => {
    let done = false;
    const m = modal({ title: `انتخاب ${n}`, sub: raw ? `مقدار داده‌ی خام: «${esc(raw)}»` : '', body: `<input class="inp" id="rq" placeholder="جست‌وجوی ${n}…" value="${esc(raw || '')}"><div id="rl" class="mt12" style="max-height:52vh;overflow:auto"></div><div class="row mt12"><button class="btn sm ghost" data-act="none">بدون ${n}</button></div>` });
    const list = async () => {
      let rows = []; try { rows = await PIPE(`ref/${kind}?q=${encodeURIComponent($('#rq', m.body).value.trim())}`); rows = Array.isArray(rows) ? rows : rows.items || rows.rows || []; } catch (e) { $('#rl', m.body).innerHTML = errBox(e); return; }
      $('#rl', m.body).innerHTML = rows.length ? rows.slice(0, 80).map((r) => `<button class="btn ghost" style="width:100%;justify-content:flex-start;${r.id === cur ? 'background:var(--brand-soft)' : ''}" data-act="pick" data-id="${r.id}"><b>${esc(r.name)}</b><span class="tiny muted ltr">${esc(r.slug || '')}</span>${r.path ? `<span class="tiny muted">${esc(r.path)}</span>` : ''}</button>`).join('') : `<div class="small muted">موردی پیدا نشد. ${n} تازه را در «داده‌های مرجع» بسازید.</div>`;
    };
    let t = null; $('#rq', m.body).addEventListener('input', () => { clearTimeout(t); t = setTimeout(list, 250); });
    bind(m.body, { pick: (el) => { done = true; m.close(); resolve(+el.dataset.id); }, none: () => { done = true; m.close(); resolve(null); } });
    new MutationObserver((_, o) => { if (!document.body.contains(m.el)) { o.disconnect(); if (!done) resolve(undefined); } }).observe(document.body, { childList: true });
    list();
  });
}

/* ---------- سازگاری خودرو (بانک خودروها: برند، مدل، تیپ) ---------- */
function compatPicker(info, suggestion) {
  let all = !!info.all;
  let items = (info.items || []).map((x) => ({ t: x.t, id: x.id, label: x.display || x.label }));
  if (suggestion) { all = !!suggestion.value?.all; items = (suggestion.matches || []).map((x) => ({ t: x.t, id: x.id, label: x.display || x.label })); }
  return new Promise((resolve) => {
    let done = false;
    const m = modal({ title: 'سازگاری با خودرو', size: 'lg', sub: suggestion ? 'پیشنهاد هوش مصنوعی؛ پیش از ذخیره بررسی کنید.' : '', body: '<div id="cp"></div>' });
    const draw = () => {
      $('#cp', m.body).innerHTML = `<label class="chk"><input type="checkbox" data-ch="all" ${all ? 'checked' : ''}> سازگار با همه‌ی خودروها</label>
        ${all ? '' : `<div class="row wrap gap4 mt12">${items.map((x, i) => `<span class="chip brand">${esc(x.label)} <a href="#" data-act="rm" data-i="${i}">${icon('x', 11)}</a></span>`).join('') || '<span class="small muted">هنوز خودرویی انتخاب نشده است.</span>'}</div>
        <input class="inp mt12" id="vq" placeholder="جست‌وجوی برند، مدل یا تیپ (مثلاً «پژو ۲۰۶»)…"><div id="vr" class="mt8" style="max-height:40vh;overflow:auto"></div>`}
        <div class="row mt16"><button class="btn primary" data-act="ok">${icon('check', 15)} ذخیره</button><button class="btn" data-act="x">انصراف</button></div>`;
      const q = $('#vq', m.body); if (q) { let t = null; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 250); }); q.focus(); }
    };
    const search = async () => {
      const q = $('#vq', m.body)?.value.trim(); const box = $('#vr', m.body); if (!box) return; if (!q) { box.innerHTML = ''; return; }
      let rs = []; try { rs = await PIPE('vehicles/search?q=' + encodeURIComponent(q)); } catch (e) { box.innerHTML = errBox(e); return; }
      box.innerHTML = rs.slice(0, 40).map((r) => `<button class="btn ghost sm" style="width:100%;justify-content:flex-start" data-act="add" data-t="${r.t}" data-id="${r.id}" data-l="${esc(r.label)}"><span class="chip">${{ brand: 'برند', model: 'مدل', trim: 'تیپ' }[r.t]}</span> ${esc(r.label)}</button>`).join('') || '<div class="small muted">پیدا نشد.</div>';
    };
    bind(m.body, {
      all: (el) => { all = el.checked; draw(); },
      rm: (el) => { items.splice(+el.dataset.i, 1); draw(); },
      add: (el) => { if (!items.some((x) => x.t === el.dataset.t && x.id === +el.dataset.id)) items.push({ t: el.dataset.t, id: +el.dataset.id, label: el.dataset.l }); draw(); },
      ok: () => { done = true; m.close(); resolve(all || !items.length ? { all: true } : { all: false, items: items.map(({ t, id }) => ({ t, id })) }); },
      x: () => m.close(),
    });
    new MutationObserver((_, o) => { if (!document.body.contains(m.el)) { o.disconnect(); if (!done) resolve(undefined); } }).observe(document.body, { childList: true });
    draw();
  });
}

/* ---------- ویرایشگر تصویر (چیدمان پروتوتایپ، دستور ویرایش سرور) ---------- */
const IE_EMPTY = () => ({ rotate: 0, flip_h: false, flip_v: false, erase: [], crop: null, adjust: { hue: 0, saturation: 100, brightness: 100, contrast: 100 }, bg: null });
function mountImageEditor(host, { url, recipe, head = '', onSave, saveLabel = 'ذخیره (دستور غیرمخرب)' }) {
  const V = document.createElement('div'); host.replaceChildren(V);  // ریشه‌ی تازه در هر بار ساخت تا رویدادهای ویرایشگر قبلی نمانند
  const R = { ...IE_EMPTY(), ...(recipe || {}), adjust: { ...IE_EMPTY().adjust, ...((recipe || {}).adjust || {}) }, erase: [...((recipe || {}).erase || [])] };
  const redo = []; let tool = 'erase', brush = 40, src = null, base = null, erased = null, scale = 1, drag = null;
  V.innerHTML = `<div class="ie-wrap"><div class="ie-stage"><canvas id="iec"></canvas><div class="small muted" id="iemsg" style="position:absolute">در حال بارگذاری تصویر…</div></div><div class="card card-b">${head}
    <div class="field"><label>ابزار</label>${seg([['erase', 'پاک‌کن', 'eraser'], ['crop', 'برش', 'crop'], ['none', 'پیش‌نمایش', 'eye']], tool, 'ietool')}</div>
    <div class="field" id="iebr"><label>اندازه‌ی پاک‌کن <b data-iev="brush">${fa(brush)}</b></label><input type="range" min="4" max="400" value="${brush}" data-k="brush"></div>
    <div class="row gap4 mb12 wrap"><button class="btn sm icon" data-act="ierl" title="چرخش پادساعت‌گرد">${icon('refresh', 15)}</button><button class="btn sm icon" data-act="ierr" title="چرخش ساعت‌گرد">${icon('rotate', 15)}</button><button class="btn sm icon" data-act="iefh" title="قرینه‌ی افقی">${icon('flip', 15)}</button><button class="btn sm icon" data-act="iefv" title="قرینه‌ی عمودی" style="transform:rotate(90deg)">${icon('flip', 15)}</button><button class="btn sm icon" data-act="ieundo" title="برگشت پاک‌کن">${icon('chevR', 15)}</button><button class="btn sm icon" data-act="ieredo" title="دوباره">${icon('chevL', 15)}</button><button class="btn sm" data-act="ienocrop">${icon('crop', 14)} حذف برش</button><button class="btn sm ghost" data-act="iereset">${icon('x', 14)} بازنشانی</button></div>
    ${[['hue', 'رنگ (Hue)', -180, 180], ['saturation', 'اشباع رنگ', 0, 300], ['brightness', 'روشنایی', 0, 300], ['contrast', 'کنتراست', 0, 300]].map(([k, l, a, b]) => `<div class="field"><label>${l} <b data-iev="${k}">${fa(R.adjust[k])}</b></label><input type="range" min="${a}" max="${b}" value="${R.adjust[k]}" data-k="${k}"></div>`).join('')}
    <div class="field"><label>پس‌زمینه</label>${seg([['none', 'شفاف'], ['#ffffff', 'سفید'], ['#F4F4F5', 'خاکستری']], R.bg ? (['#ffffff', '#F4F4F5'].includes(R.bg) ? R.bg : 'none') : 'none', 'iebg')}</div>
    <div class="row"><button class="btn primary" data-act="iesave">${icon('check', 15)} ${saveLabel}</button></div><div class="tiny muted mt8" id="ieinfo"></div><pre class="code mt12" id="ierec" style="min-height:0;font-size:11px"></pre></div></div>`;
  const cv = $('#iec', V), ctx = cv.getContext('2d');
  const transformed = () => {
    const a = document.createElement('canvas'); a.width = src.width; a.height = src.height;
    const ax = a.getContext('2d'); ax.translate(R.flip_h ? a.width : 0, R.flip_v ? a.height : 0); ax.scale(R.flip_h ? -1 : 1, R.flip_v ? -1 : 1); ax.drawImage(src, 0, 0);
    const r = ((R.rotate % 360) + 360) % 360; if (!r) return a;
    const o = document.createElement('canvas'); o.width = r === 180 ? a.width : a.height; o.height = r === 180 ? a.height : a.width;
    const ox = o.getContext('2d');
    if (r === 90) { ox.translate(o.width, 0); ox.rotate(Math.PI / 2); } if (r === 180) { ox.translate(o.width, o.height); ox.rotate(Math.PI); } if (r === 270) { ox.translate(0, o.height); ox.rotate(-Math.PI / 2); }
    ox.drawImage(a, 0, 0); return o;
  };
  const stroke = (ex, s) => { ex.lineWidth = s.size; ex.beginPath(); s.points.forEach((p, i) => (i ? ex.lineTo(p[0], p[1]) : ex.moveTo(p[0], p[1]))); if (s.points.length === 1) ex.lineTo(s.points[0][0] + 0.01, s.points[0][1]); ex.stroke(); };
  const rebuild = () => {
    base = transformed(); erased = document.createElement('canvas'); erased.width = base.width; erased.height = base.height;
    const ex = erased.getContext('2d'); ex.drawImage(base, 0, 0); ex.globalCompositeOperation = 'destination-out'; ex.lineCap = 'round'; ex.lineJoin = 'round'; R.erase.forEach((s) => stroke(ex, s));
    scale = Math.min(620 / base.width, 520 / base.height, 4); cv.width = Math.round(base.width * scale); cv.height = Math.round(base.height * scale); paint();
  };
  const paint = () => {
    if (!base) return;
    ctx.clearRect(0, 0, cv.width, cv.height); ctx.save(); ctx.scale(scale, scale);
    if (R.bg) { ctx.fillStyle = R.bg; ctx.fillRect(0, 0, base.width, base.height); }
    ctx.filter = `hue-rotate(${R.adjust.hue}deg) saturate(${R.adjust.saturation}%) brightness(${R.adjust.brightness}%) contrast(${R.adjust.contrast}%)`;
    ctx.drawImage(erased, 0, 0); ctx.filter = 'none';
    const c = drag?.crop || R.crop;
    if (c) { ctx.fillStyle = 'rgba(15,15,30,.5)'; ctx.beginPath(); ctx.rect(0, 0, base.width, base.height); ctx.rect(c.x, c.y, c.w, c.h); ctx.fill('evenodd'); ctx.strokeStyle = '#4F39F6'; ctx.lineWidth = 2 / scale; ctx.setLineDash([8 / scale, 5 / scale]); ctx.strokeRect(c.x, c.y, c.w, c.h); }
    ctx.restore();
    $('#ieinfo', V).textContent = `${fa(base.width)}×${fa(base.height)} پیکسل${R.crop ? `، برش ${fa(Math.round(R.crop.w))}×${fa(Math.round(R.crop.h))}` : ''}، ${fa(R.erase.length)} خط پاک‌کن`;
    $('#ierec', V).textContent = JSON.stringify({ rotate: R.rotate, flip_h: R.flip_h, flip_v: R.flip_v, erase: R.erase.length + ' stroke', crop: R.crop && Object.fromEntries(Object.entries(R.crop).map(([k, v]) => [k, Math.round(v)])), adjust: R.adjust, bg: R.bg }, null, 1);
    $('#iebr', V).style.display = tool === 'erase' ? '' : 'none'; cv.style.cursor = tool === 'none' ? 'default' : 'crosshair';
  };
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(base.width, ((e.clientX - r.left) / r.width) * base.width)), Math.max(0, Math.min(base.height, ((e.clientY - r.top) / r.height) * base.height))]; };
  const round = (p) => p.map((x) => Math.round(x * 10) / 10);
  cv.addEventListener('pointerdown', (e) => { if (!base || tool === 'none') return; cv.setPointerCapture(e.pointerId); const p = pt(e); if (tool === 'erase') drag = { stroke: { size: brush, points: [round(p)] } }; else drag = { start: p, crop: { x: p[0], y: p[1], w: 0, h: 0 } }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return; const p = pt(e);
    if (drag.stroke) { const last = drag.stroke.points[drag.stroke.points.length - 1]; if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5) return; drag.stroke.points.push(round(p)); const ex = erased.getContext('2d'); ex.globalCompositeOperation = 'destination-out'; ex.lineCap = 'round'; ex.lineWidth = drag.stroke.size; ex.beginPath(); ex.moveTo(last[0], last[1]); ex.lineTo(p[0], p[1]); ex.stroke(); paint(); }
    else { const [sx, sy] = drag.start; drag.crop = { x: Math.min(sx, p[0]), y: Math.min(sy, p[1]), w: Math.abs(p[0] - sx), h: Math.abs(p[1] - sy) }; paint(); }
  });
  const end = () => { if (!drag) return; if (drag.stroke) { R.erase.push(drag.stroke); redo.length = 0; drag = null; rebuild(); return; } if (drag.crop && drag.crop.w > 6 && drag.crop.h > 6) R.crop = drag.crop; drag = null; paint(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  const geom = (fn) => { if (R.erase.length || R.crop) toast('پاک‌کن و برش با چرخش یا قرینه جابه‌جا می‌شوند و پاک شدند؛ اول بچرخانید، بعد پاک‌کن و برش.'); R.erase = []; R.crop = null; redo.length = 0; fn(); rebuild(); };
  bind(V, {
    ietool: (el) => { tool = el.dataset.v; $$('[data-act=ietool]', V).forEach((b) => b.classList.toggle('on', b === el)); paint(); },
    ierl: () => geom(() => { R.rotate = (R.rotate + 270) % 360; }), ierr: () => geom(() => { R.rotate = (R.rotate + 90) % 360; }),
    iefh: () => geom(() => { R.flip_h = !R.flip_h; }), iefv: () => geom(() => { R.flip_v = !R.flip_v; }),
    ieundo: () => { if (R.erase.length) { redo.push(R.erase.pop()); rebuild(); } }, ieredo: () => { if (redo.length) { R.erase.push(redo.pop()); rebuild(); } },
    ienocrop: () => { R.crop = null; paint(); },
    iereset: () => { Object.assign(R, IE_EMPTY()); $$('input[type=range][data-k]', V).forEach((x) => { if (x.dataset.k !== 'brush') { x.value = R.adjust[x.dataset.k]; $(`[data-iev=${x.dataset.k}]`, V).textContent = fa(x.value); } }); rebuild(); },
    iebg: (el) => { R.bg = el.dataset.v === 'none' ? null : el.dataset.v; $$('[data-act=iebg]', V).forEach((b) => b.classList.toggle('on', b === el)); paint(); },
    iesave: async (b) => {
      const out = { ...R, crop: R.crop ? { x: Math.round(R.crop.x), y: Math.round(R.crop.y), w: Math.round(R.crop.w), h: Math.round(R.crop.h) } : null };
      b.disabled = true; try { await onSave(out); } finally { b.disabled = false; }
    },
  });
  V.addEventListener('input', (e) => { const s = e.target.closest('input[type=range][data-k]'); if (!s) return; if (s.dataset.k === 'brush') brush = +s.value; else R.adjust[s.dataset.k] = +s.value; $(`[data-iev=${s.dataset.k}]`, V).textContent = fa(+s.value); paint(); });
  const im = new Image(); im.onload = () => { src = im; $('#iemsg', V)?.remove(); rebuild(); }; im.onerror = () => { $('#iemsg', V).textContent = 'تصویر بارگذاری نشد.'; }; im.src = url;
}
function openImageEditor({ url, recipe, title = 'ویرایش تصویر' }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({ title, size: 'xl', sub: 'غیرمخرب؛ فایل اصلی دست نمی‌خورد و هر ویرایش از نو روی آن اجرا می‌شود.', body: '<div id="iem"></div>' });
    mountImageEditor($('#iem', m.body), { url, recipe, saveLabel: 'ذخیره‌ی ویرایش', onSave: async (r) => { done = true; m.close(); resolve(r); } });
    new MutationObserver((_, o) => { if (!document.body.contains(m.el)) { o.disconnect(); if (!done) resolve(undefined); } }).observe(document.body, { childList: true });
  });
}

/* پیوند کوتاه به محصول (از انتشار، کاتالوگ و …): بانکش را پیدا می‌کند */
proute(/^#\/p\/product\/(\d+)$/, async (c, pid) => { try { const p = await PIPE('wb/products/' + pid); location.replace(`#/p/clean/wb-${p.bank_id}/p-${pid}`); } catch (e) { c.innerHTML = productSubnav('clean') + errBox(e); } }, 'products');

/* ---------- صفحه‌ی محصول بانک تمیز ---------- */
const WB_ACTIONS = { review: ['ارسال برای بازبینی', 'برای بازبینی فرستاده شد.'], approved: ['تأیید', 'تأیید شد.'], draft: ['لغو تأیید', 'به پیش‌نویس برگشت.'], rejected: ['رد', 'رد شد.'], archived: ['بایگانی', 'بایگانی شد.'] };
proute(/^#\/p\/clean\/wb-(\d+)\/p-(\d+)(?:\/(\w+))?$/, async (c, bid, pidS, tab0) => {
  const pid = +pidS; let tab = tab0 || 'info', p, bank, dirty = false;
  const ids = (window.WB_IDS && window.WB_IDS.bank === +bid) ? window.WB_IDS.ids : [];
  const canE = canP('products', 'edit'), canF = canP('products', 'full');
  const load = async () => { [p, bank] = await Promise.all([WBP(pid), bank ? Promise.resolve(bank) : PIPE('wb/banks/' + bid)]); };
  try { await load(); } catch (e) { c.innerHTML = productSubnav('clean') + errBox(e); return; }
  const fields = () => (bank.columns || []).filter((col) => !col.role && col.include !== false);
  const put = async (body, msg = 'ذخیره شد (نسخه‌ی تازه).') => { await WBP(pid, '', { method: 'PUT', body }); toast(msg, { icon: 'check' }); await load(); dirty = false; draw(); };

  const draw = () => {
    const i = ids.indexOf(pid), prev = ids[i - 1], next = ids[i + 1];
    const q = p.quality_detail || {};
    c.innerHTML = productSubnav('clean') + pageHead({ crumb: ['محصولات', 'بانک‌های تمیز', esc(bank.title || bank.code)], title: esc(p.title),
      sub: `${availChip(p.avail || 'active', p.avail_reason)} ${chipOf(WB_ST, p.status)} <span class="chip">نسخه‌ی ${fa(p.rev)}</span>${p.quality != null ? ` <span class="chip ${p.quality >= 80 ? 'ok' : p.quality >= 50 ? 'warn' : 'err'}">کیفیت ${fa(p.quality)}</span>` : ''} <span class="tiny muted ltr">${esc(p.uid)}</span>`,
      acts: `${prev ? `<a class="btn icon" href="#/p/clean/wb-${bid}/p-${prev}/${tab}" title="محصول قبلی">${icon('chevR', 16)}</a>` : ''}${next ? `<a class="btn icon" href="#/p/clean/wb-${bid}/p-${next}/${tab}" title="محصول بعدی">${icon('chevL', 16)}</a>` : ''}
        ${p.status === 'merged' ? '' : `${!['review', 'approved'].includes(p.status) && canE ? `<button class="btn" data-act="st" data-s="review">${WB_ACTIONS.review[0]}</button>` : ''}${p.status !== 'approved' ? `<button class="btn" data-act="st" data-s="approved" ${canF ? '' : 'disabled'} style="color:var(--ok)">${icon('check', 15)} تأیید</button>` : `<button class="btn" data-act="st" data-s="draft" ${canF ? '' : 'disabled'}>لغو تأیید</button>`}${p.status === 'review' ? `<button class="btn" data-act="st" data-s="rejected" ${canF ? '' : 'disabled'} style="color:var(--err)">رد</button>` : ''}<button class="btn icon" data-act="st" data-s="archived" ${canF ? '' : 'disabled'} title="بایگانی (برگشت‌پذیر)">${icon('archive', 15)}</button>`}
        <button class="btn" data-act="avail" ${canE ? '' : 'disabled'}>${icon('shield', 15)} وضعیت عرضه</button><a class="btn" href="#/p/clean/wb-${bid}">${icon('inbox', 15)} بانک</a>` })
      + (p.avail && p.avail !== 'active' ? `<div class="alert ${p.avail === 'blocked' ? 'err' : 'warn'} mb12">${icon('alert', 16)}<div>این محصول «${esc(p.avail_label)}» است${p.avail_reason ? `: ${esc(p.avail_reason)}` : ''} و وارد انتشار کاتالوگ نمی‌شود.</div></div>` : '')
      + tabsHTML([['info', 'اطلاعات'], ['images', 'تصاویر', p.images.length], ['revs', 'نسخه‌ها', p.revisions], ['raw', 'داده‌ی خام']], tab)
      + '<div id="pv"></div>';
    const V = $('#pv', c);
    if (tab === 'info') {
      V.innerHTML = `${(q.errors || []).length || (q.warnings || []).length ? `<div class="card card-b mb12">${(q.errors || []).map((e) => `<div class="alert err mb8">${icon('alert', 15)}<div>${esc(e.label)}</div></div>`).join('')}${(q.warnings || []).map((e) => `<div class="alert warn mb8">${icon('info', 15)}<div>${esc(e.label)}</div></div>`).join('')}</div>` : ''}
        <div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start">
        <div class="card card-b"><div class="section-title" style="margin-top:0">فیلدهای اصلی</div>
          <div class="field"><label>عنوان ${p.edited.title ? `<span class="chip">ویرایش‌شده (${esc(ACTOR_FA[p.edited.title] || p.edited.title)})</span>` : ''}</label><input class="inp" data-core="title" value="${esc(p.title)}"></div>
          <div class="field"><label>اسلاگ انگلیسی</label><input class="inp ltr" data-core="slug" value="${esc(p.slug)}"></div>
          <div class="section-title">فیلدهای اسکیمای «${esc(bank.schema?.name || '')}» <span class="grow"></span><button class="btn xs" data-act="aiempty" ${canE ? '' : 'disabled'}>${icon('sparkles', 12)} همه‌ی خالی‌ها با AI</button></div>
          ${fields().map((col) => `<div class="field" data-col="${esc(col.key)}"><label class="row"><span>${esc(col.label || col.key)} <span class="tiny muted ltr">${esc(col.key)}</span>${col.required ? ' <span style="color:var(--err)">*</span>' : ''}</span>${p.edited[col.key] ? `<span class="chip">ویرایش‌شده (${esc(ACTOR_FA[p.edited[col.key]] || p.edited[col.key])})</span>` : ''}<span class="grow"></span>${col.kind !== 'constant' ? `<button class="btn xs ghost" data-act="ai" data-k="${esc(col.key)}" ${canE ? '' : 'disabled'} title="تولید یا بازنویسی با هوش مصنوعی">${icon('sparkles', 12)} AI</button>` : ''}</label>${colField(col, p.v[col.key])}</div>`).join('')}
          <div class="field"><label>یادداشت</label><input class="inp" data-core="note" value="${esc(p.note || '')}"></div>
          <div class="row mt12"><button class="btn primary" data-act="save" ${canE ? '' : 'disabled'}>${icon('check', 15)} ذخیره</button><span class="note">هر ذخیره یک نسخه‌ی تازه می‌سازد و از «نسخه‌ها» برگشت‌پذیر است.</span></div></div>
        <div class="col">
          <div class="card card-b">${p.thumb || p.images[0] ? `<div class="ie-stage" style="min-height:0;padding:6px"><img src="${imgUrl(p, p.images[0])}" alt="" style="width:100%;aspect-ratio:1;object-fit:contain"></div>` : `<div class="empty small">${icon('image', 22)}<div>تصویری ندارد</div></div>`}<button class="btn sm mt8" data-act="tab" data-v="images">${icon('image', 14)} تصاویر (${fa(p.images.length)})</button></div>
          <div class="card card-b"><div class="small muted">${icon('tag', 13)} برند</div><div class="mt8">${p.brand ? `<b>${esc(p.brand.name)}</b> <span class="tiny muted ltr">${esc(p.brand.slug)}</span>` : `<span style="color:var(--warn)">انتخاب نشده</span>${p.brand_raw ? `<div class="tiny muted">در داده‌ی خام: «${esc(p.brand_raw)}»</div>` : ''}`}</div><button class="btn xs mt8" data-act="pick" data-k="brand" ${canE ? '' : 'disabled'}>${icon('edit', 12)} ${p.brand ? 'تغییر' : 'انتخاب از فهرست'}</button></div>
          <div class="card card-b"><div class="small muted">${icon('tree', 13)} دسته‌بندی</div><div class="mt8">${p.category ? `<b>${esc(p.category.name)}</b> <span class="tiny muted ltr">${esc(p.category.slug)}</span>` : `<span style="color:var(--warn)">انتخاب نشده</span>${p.category_raw ? `<div class="tiny muted">در داده‌ی خام: «${esc(p.category_raw)}»</div>` : ''}`}</div><button class="btn xs mt8" data-act="pick" data-k="category" ${canE ? '' : 'disabled'}>${icon('edit', 12)} ${p.category ? 'تغییر' : 'انتخاب از فهرست'}</button></div>
          <div class="card card-b"><div class="small muted">${icon('car', 13)} سازگاری با خودرو</div><div class="row wrap gap4 mt8">${p.compat_info.all ? '<span class="chip">همه‌ی خودروها</span>' : (p.compat_info.items || []).slice(0, 30).map((x) => `<span class="chip brand">${esc(x.display || x.label)}</span>`).join('')}</div>
            ${p.compat_auto ? `<div class="alert warn mt8">${icon('alert', 15)}<div class="grow small">پیشنهاد خودکار از متن؛ هنوز تأیید نشده است.</div><button class="btn xs primary" data-act="compatok" ${canE ? '' : 'disabled'}>تأیید</button></div>` : ''}
            <div class="row mt8"><button class="btn xs" data-act="compat" ${canE ? '' : 'disabled'}>${icon('edit', 12)} انتخاب خودروها</button><button class="btn xs ghost" data-act="compatai" ${canE ? '' : 'disabled'}>${icon('sparkles', 12)} پیشنهاد AI</button></div></div>
          <div class="card card-b tiny muted">ساخته‌شده ${fdate(tsOf(p.created_at))}<br>آخرین تغییر ${fdate(tsOf(p.updated_at))}</div>
        </div></div>`;
    } else if (tab === 'images') {
      V.innerHTML = `<div class="card card-b"><div class="row wrap mb12"><span class="small muted grow">تصویر اول = شاخص؛ ${fa(p.images.length)} تصویر. ویرایش‌ها غیرمخرب‌اند: حذف پس‌زمینه ← ویرایش ← ترازبندی.</span>
          <label class="btn sm ${canE ? '' : 'disabled'}">${icon('upload', 14)} بارگذاری<input type="file" accept="image/*" multiple data-ch="upload" hidden ${canE ? '' : 'disabled'}></label><button class="btn sm" data-act="img" data-a="url" ${canE ? '' : 'disabled'}>${icon('link', 14)} از لینک</button><button class="btn sm" data-act="img" data-a="generate" ${canE ? '' : 'disabled'}>${icon('sparkles', 14)} ساخت با AI</button><button class="btn sm ghost" data-act="img" data-a="reprocess" ${canE && p.images.length ? '' : 'disabled'}>${icon('refresh', 14)} ساخت دوباره‌ی همه</button></div>
        ${p.images.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px">${p.images.map((im, i) => `<div class="card" style="overflow:hidden;${i === 0 ? 'border-color:var(--brand)' : ''}"><a class="ie-stage" style="min-height:0;padding:6px;border:0;border-radius:0;display:block" href="${imgUrl(p, im)}" target="_blank"><img src="${imgUrl(p, im)}" alt="" style="width:100%;aspect-ratio:1;object-fit:contain;display:block"></a>
          <div class="card-b" style="padding:10px"><div class="tiny muted">${i === 0 ? '★ شاخص' : `گالری ${fa(i)}`}، ${fa(im.w || 0)}×${fa(im.h || 0)}${im.edited ? ' <span class="chip brand">ویرایش‌شده</span>' : ''}${im.origin === 'ai' ? ' <span class="chip ai">AI</span>' : ''}${im.error ? `<div style="color:var(--err)">${esc(im.error)}</div>` : ''}</div>
          <div class="row wrap gap4 mt8"><button class="btn xs primary" data-act="img" data-a="edit" data-i="${im.id}" ${canE ? '' : 'disabled'} title="برش، پاک‌کن، چرخش و رنگ">${icon('crop', 12)} ویرایش</button>
            ${i > 0 ? `<button class="btn xs icon" data-act="img" data-a="make_feature" data-i="${im.id}" title="شاخص شود" ${canE ? '' : 'disabled'}>${icon('star', 12)}</button><button class="btn xs icon" data-act="img" data-a="move" data-i="${im.id}" data-to="${i - 1}" title="جلوتر" ${canE ? '' : 'disabled'}>${icon('chevR', 12)}</button>` : ''}
            ${i < p.images.length - 1 ? `<button class="btn xs icon" data-act="img" data-a="move" data-i="${im.id}" data-to="${i + 1}" title="عقب‌تر" ${canE ? '' : 'disabled'}>${icon('chevL', 12)}</button>` : ''}
            <button class="btn xs icon ${im.use_rembg ? 'primary' : ''}" data-act="img" data-a="rembg" data-i="${im.id}" data-on="${im.use_rembg ? 0 : 1}" title="${im.use_rembg ? 'حذف پس‌زمینه روشن است' : 'حذف پس‌زمینه خاموش است'}" ${canE ? '' : 'disabled'}>${icon('eraser', 12)}</button>
            ${im.edited ? `<button class="btn xs icon" data-act="img" data-a="reset_edit" data-i="${im.id}" title="برگرداندن ویرایش" ${canE ? '' : 'disabled'}>${icon('refresh', 12)}</button>` : ''}
            <button class="btn xs icon" data-act="img" data-a="delete" data-i="${im.id}" title="حذف از محصول (از «نسخه‌ها» برگشت‌پذیر)" ${canE ? '' : 'disabled'} style="color:var(--err)">${icon('trash', 12)}</button></div></div></div>`).join('')}</div>` : `<div class="empty">${icon('image', 28)}<div>تصویری ندارد؛ بارگذاری کنید یا از لینک بیاورید.</div></div>`}</div>`;
    } else if (tab === 'revs') {
      V.innerHTML = loading;
      PIPE(`revisions?entity=product&entity_id=${pid}`).then((rs) => {
        V.innerHTML = `<div class="card">${tableHTML([
          { label: 'نسخه', r: (r) => `<b>${fa(r.rev)}</b>${r.rev === p.rev ? ' <span class="chip ok">فعلی</span>' : ''}` },
          { label: 'کار', r: (r) => `${esc(r.action_label || r.action)}${r.note ? `<div class="tiny muted">${esc(r.note)}</div>` : ''}` },
          { label: 'توسط', r: (r) => esc(r.user || ACTOR_FA[r.actor] || r.actor || '—') },
          { label: 'تغییرها', r: (r) => `<div class="tiny">${(r.changes || []).slice(0, 6).map((x) => `<div><b>${esc(x.field)}</b>: <span class="muted">${esc(String(typeof x.old === 'object' ? JSON.stringify(x.old) : x.old ?? '—').slice(0, 60))}</span> ← ${esc(String(typeof x.new === 'object' ? JSON.stringify(x.new) : x.new ?? '—').slice(0, 60))}</div>`).join('')}${(r.changes || []).length > 6 ? `<div class="muted">و ${fa(r.changes.length - 6)} مورد دیگر</div>` : ''}</div>` },
          { label: 'زمان', r: (r) => fdate(tsOf(r.created_at)) },
          { label: '', r: (r) => (r.rev !== p.rev ? `<button class="btn xs" data-act="restore" data-rev="${r.rev}" ${canF ? '' : 'disabled'}>بازگردانی</button>` : '') },
        ], rs, { empty: 'هنوز نسخه‌ای ثبت نشده' })}</div>`;
      }).catch((e) => { V.innerHTML = errBox(e); });
    } else {
      V.innerHTML = loading;
      WBP(pid, '/sources').then((src) => {
        V.innerHTML = `<div class="alert info mb12">${icon('info', 16)}<div>داده‌ی خام نسخه‌ی صفر محصول است و هیچ‌وقت تغییر نمی‌کند؛ این‌جا برای مقایسه با نسخه‌ی تمیز نمایش داده می‌شود.</div></div>${src.map((s) => `<div class="card card-b mb12"><div class="row wrap"><b class="small">${esc(s.source || 'منبع')}</b>${s.url ? `<a class="tiny ltr ellipsis" href="${esc(s.url)}" target="_blank" rel="noopener" style="max-width:420px">${esc(s.url)}</a>` : ''}${s.dataset_id ? `<a class="chip" href="#/p/datasets/ds-${s.dataset_id}">${icon('db', 11)} بانک خام</a>` : ''}</div>${s.data ? `<pre class="code mt8" style="max-height:460px;overflow:auto;white-space:pre-wrap">${esc(JSON.stringify(s.data, null, 2))}</pre>` : '<div class="small muted mt8">داده‌ی خام در دسترس نیست.</div>'}</div>`).join('') || '<div class="card card-b small muted">منبعی ثبت نشده است.</div>'}`;
      }).catch((e) => { V.innerHTML = errBox(e); });
    }
  };

  const collect = () => {
    const body = {}, values = {};
    for (const col of fields()) { const el = $(`[data-col="${CSS.escape(col.key)}"]`, c); if (!el) continue; const v = colRead(el, col); if (JSON.stringify(v ?? '') !== JSON.stringify(p.v[col.key] ?? '')) values[col.key] = v; }
    if (Object.keys(values).length) body.values = values;
    const g = (k) => $(`[data-core="${k}"]`, c).value;
    if (g('title').trim() !== p.title) body.title = g('title').trim();
    if (g('slug').trim() !== p.slug) body.slug = g('slug').trim();
    if (g('note') !== (p.note || '')) body.note = g('note');
    return body;
  };
  const guard = async (fn) => { try { await fn(); } catch (e) { toast(e.message, { icon: 'alert' }); } };
  c.addEventListener('input', (e) => { if (e.target.closest('[data-col],[data-core]')) dirty = true; });
  bind(c, {
    tab: (el) => { if (dirty && tab === 'info' && !window.confirm('تغییرهای ذخیره‌نشده از بین می‌روند. ادامه؟')) return; dirty = false; tab = el.dataset.v; history.replaceState(null, '', `#/p/clean/wb-${bid}/p-${pid}/${tab}`); draw(); },
    save: (b) => guard(async () => { const body = collect(); if (!Object.keys(body).length) { toast('تغییری نبود.'); return; } b.disabled = true; await put(body); }),
    st: (el) => guard(async () => {
      const s = el.dataset.s; let note;
      if (s === 'rejected') { note = window.prompt('دلیل رد (برای اپراتور):', ''); if (note === null) return; }
      if (s === 'archived' && !window.confirm('محصول از فهرست‌ها و کاتالوگ‌ها کنار گذاشته شود؟ (برگشت‌پذیر)')) return;
      await put({ status: s, ...(note ? { note } : {}) }, WB_ACTIONS[s][1]);
    }),
    avail: () => guard(async () => { const v = await availDialog({ cur: p.avail || 'active', col: 'products' }); if (!v) return; await PIPE('wb/products/status', { body: { ids: [pid], status: v.s, reason: v.reason } }); toast(`وضعیت: ${AVAIL_MAP[v.s][1]}`, { icon: 'check' }); await load(); draw(); }),
    pick: (el) => guard(async () => { const k = el.dataset.k; const r = await refPicker(k, p[`${k}_id`], p[`${k}_raw`]); if (r !== undefined) await put({ [k]: r }); }),
    compat: () => guard(async () => { const v = await compatPicker(p.compat_info); if (v !== undefined) await put({ compat: v }, 'سازگاری ذخیره شد.'); }),
    compatok: () => guard(() => put({ compat: p.compat }, 'سازگاری تأیید شد.')),
    compatai: (b) => guard(async () => { b.disabled = true; try { const s = await WBP(pid, '/compat-suggest', { body: { ai: true } }); const v = await compatPicker(p.compat_info, s); if (v !== undefined) await put({ compat: v }, 'سازگاری ذخیره شد.'); } finally { b.disabled = false; } }),
    ai: (b) => guard(async () => {
      const col = fields().find((x) => x.key === b.dataset.k); const ins = window.prompt(`دستور تولید «${col.label || col.key}» (اختیاری؛ خالی = دستور پیش‌فرض ستون):`, ''); if (ins === null) return;
      b.disabled = true; try { const r = await WBP(pid, '/ai', { body: { columns: [{ key: col.key, mode: 'overwrite', instruction: ins }] } }); if (!r.ok) throw new Error(r.error || 'تولید نشد.'); toast('تولید و ذخیره شد.', { icon: 'check' }); await load(); draw(); } finally { b.disabled = false; }
    }),
    aiempty: (b) => guard(async () => { b.disabled = true; try { const r = await WBP(pid, '/ai', { body: { columns: fields().filter((x) => x.kind !== 'constant').map((x) => ({ key: x.key, mode: 'fill_missing' })) } }); if (!r.ok) throw new Error(r.error || 'تولید نشد.'); toast(`${fa(Object.keys(r.generated || {}).length)} فیلد تکمیل شد.`, { icon: 'check' }); await load(); draw(); } finally { b.disabled = false; } }),
    restore: (el) => guard(async () => { if (!window.confirm(`محصول به نسخه‌ی ${fa(el.dataset.rev)} برگردد؟ (خودش یک نسخه‌ی تازه می‌سازد)`)) return; await PIPE('revisions/restore', { body: { entity: 'product', entity_id: pid, rev: +el.dataset.rev } }); toast('بازگردانده شد.', { icon: 'check' }); await load(); draw(); }),
    img: (el) => guard(async () => {
      const a = el.dataset.a, iid = +(el.dataset.i || 0), body = { image_id: iid };
      if (a === 'delete' && !window.confirm('تصویر از این محصول حذف شود؟ از «نسخه‌ها» برگشت‌پذیر است.')) return;
      if (a === 'move') body.to = +el.dataset.to;
      if (a === 'rembg') body.on = el.dataset.on === '1';
      if (a === 'reprocess') { body.all = true; body.image_id = p.images[0]?.id; }
      if (a === 'url') { const u = window.prompt('نشانی تصویر:', ''); if (!u) return; body.url = u; }
      if (a === 'generate') { const pr = window.prompt('توضیح تصویر (اختیاری؛ خالی = عکس محصول روی پس‌زمینه‌ی سفید):', ''); if (pr === null) return; if (pr) body.prompt = pr; }
      if (a === 'edit') { const im = p.images.find((x) => x.id === iid); const r = await openImageEditor({ url: imgUrl(p, im, 'base'), recipe: im.recipe, title: `ویرایش تصویر ${p.images.indexOf(im) === 0 ? 'شاخص' : 'گالری'} — ${esc(p.title)}` }); if (!r) return; body.recipe = r; }
      el.disabled = true;
      try { await WBP(pid, '/images/' + a, { body }); toast(a === 'edit' ? 'ویرایش ذخیره و تصویر نهایی دوباره ساخته شد.' : 'انجام شد.', { icon: 'check' }); await load(); draw(); } finally { el.disabled = false; }
    }),
    upload: (el) => guard(async () => { const fs = [...(el.files || [])]; if (!fs.length) return; for (const f of fs) await WBP(pid, '/images/upload', { body: { data_url: await fileToDataUrl(f), name: f.name } }); toast(`${fa(fs.length)} تصویر افزوده شد.`, { icon: 'check' }); await load(); draw(); }),
  });
  draw();
}, 'products');

/* ---------- ویرایشگر تصویر «استودیوی تصویر»: روی تصاویر واقعی محصولات بانک تمیز ---------- */
async function mediaEditor(V) {
  let banks = []; try { banks = (await Sync.api('/api/v3/scrape/overview')).banks; } catch (e) { V.innerHTML = errBox(e); return; }
  if (!banks.length) { V.innerHTML = `<div class="card card-b empty">${icon('image', 28)}<div>ویرایشگر روی تصاویر محصولات بانک‌های تمیز کار می‌کند. هنوز بانک تمیزی ندارید.</div><a class="btn mt12" href="#/p/datasets">بانک‌های داده‌ی خام</a></div>`; return; }
  let bid = banks[0].id, prods = [], p = null, iid = null;
  const draw = () => {
    const im = p?.images.find((x) => x.id === iid);
    const head = `<div class="field"><label>بانک تمیز</label><select class="inp sm" data-ch="mb">${banks.map((b) => `<option value="${b.id}" ${b.id === bid ? 'selected' : ''}>${esc(b.title || b.code)}</option>`).join('')}</select></div>
      <div class="field"><label>محصول</label><select class="inp sm" data-ch="mp">${prods.map((x) => `<option value="${x.id}" ${x.id === p?.id ? 'selected' : ''}>${esc(x.title.slice(0, 60))}</option>`).join('') || '<option>محصولی نیست</option>'}</select></div>
      ${p ? `<div class="field"><label>تصویر</label><select class="inp sm" data-ch="mi">${p.images.map((x, i) => `<option value="${x.id}" ${x.id === iid ? 'selected' : ''}>${i === 0 ? 'شاخص' : 'گالری ' + fa(i)}${x.edited ? ' (ویرایش‌شده)' : ''}</option>`).join('') || '<option>تصویری ندارد</option>'}</select></div><a class="small" href="#/p/clean/wb-${bid}/p-${p.id}/images">صفحه‌ی محصول ←</a>` : ''}`;
    if (!im) { V.innerHTML = `<div class="ie-wrap"><div class="ie-stage"><div class="small muted">${p ? 'این محصول تصویری ندارد.' : 'محصولی انتخاب نشده است.'}</div></div><div class="card card-b">${head}</div></div>`; bindHead(); return; }
    mountImageEditor(V, { url: imgUrl(p, im, 'base'), recipe: im.recipe, head, onSave: async (r) => {
      try { p = await WBP(p.id, '/images/edit', { body: { image_id: im.id, recipe: r } }); toast('دستور ویرایش ذخیره شد؛ تصویر اصلی دست نخورد و تصویر نهایی دوباره ساخته شد.', { icon: 'check' }); } catch (e) { toast(e.message, { icon: 'alert' }); }
    } });
    bindHead();
  };
  const bindHead = () => {
    const on = (k, fn) => { const s = $(`[data-ch=${k}]`, V); if (s) s.onchange = () => fn(+s.value); };
    on('mb', async (v) => { bid = v; await loadBank(); draw(); }); on('mp', async (v) => { await loadProd(v); draw(); }); on('mi', (v) => { iid = v; draw(); });
  };
  const loadProd = async (id) => { p = id ? await WBP(id) : null; iid = p?.images[0]?.id || null; };
  const loadBank = async () => { const r = await Sync.api(`/api/v3/pipe/wb/products?bank_id=${bid}&size=200`); prods = r.rows || []; await loadProd(prods[0]?.id); };
  try { await loadBank(); } catch (e) { V.innerHTML = errBox(e); return; }
  draw();
}
window.mountImageEditor = mountImageEditor; window.openImageEditor = openImageEditor; window.mediaEditor = mediaEditor;
