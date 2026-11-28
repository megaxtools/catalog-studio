/* استودیوی تصویر: ابزارهای نسخه‌ی پیشین (پردازش پوشه، حذف پس‌زمینه، تراز، ویرایشگر) + اتصال بصری و فرمانی به استودیوی سه‌بعدی */
'use strict';
const SAMPLE_PICS = () => { const S = window.SAMPLE_DK; if (!S) return []; return [...new Set(S.items.map((x) => (x.featured_images || '').split('/')[1]).filter(Boolean))].map((f) => ({ n: f, src: `assets/sample/aman/${f}/feature.webp` })); };

route(/^#\/media(?:\?(.*))?$/, (c, q) => P.media(c, new URLSearchParams(q || '')), 'media');
P.media = (c, qs, subnav) => {
  let tab = qs.get('tab') || 'folder', mode = 'clay', sel = new Set();
  let kind = ['service', 'package', 'product'].sort((a, b) => DB[KINDS[b].col].all().filter((r) => !(r.images || []).length).length - DB[KINDS[a].col].all().filter((r) => !(r.images || []).length).length)[0];
  const all = () => [DB.services, DB.packages, DB.products].flatMap((x) => x.all());
  const st = DB.settings;
  const draw = () => {
    const missing = DB[KINDS[kind].col].all().filter((r) => !(r.images || []).length);
    const pend = all().filter((r) => (r.images || []).some((i) => !i.ok));
    const jobs = Jobs.list.filter((j) => j.type === 'image');
    c.innerHTML = (subnav ? productSubnav(subnav) : '') + pageHead({ crumb: ['تصویر', 'استودیوی تصویر'], title: 'استودیوی تصویر', sub: 'همه‌ی ابزارهای تصویر نسخه‌ی پیشین این‌جاست: پردازش پوشه، حذف پس‌زمینه، تراز روی بوم و ویرایشگر. فقط «استودیوی سه‌بعدی» روی سرور جدا اجرا می‌شود و از همین‌جا، هم با فرمان و هم به‌صورت بصری، با آن کار می‌کنید.', acts: `<a class="btn primary" href="#/3d">${icon('cube', 16)} استودیوی سه‌بعدی</a>` })
      + tabsHTML([['folder', 'پردازش پوشه‌ی تصاویر'], ['editor', 'ویرایشگر تصویر'], ['align', 'حذف پس‌زمینه و تراز'], ['missing', 'بی‌تصویرها'], ['approve', 'تأیید طراح', pend.length], ['queue', 'صف تولید', jobs.length], ['feat', 'تصویر شاخص نودها', Feat.count()]], tab) + '<div id="mv"></div>';
    const V = $('#mv', c);
    if (tab === 'folder') {
      const pics = SAMPLE_PICS();
      V.innerHTML = `<div class="grid" style="grid-template-columns:360px 1fr;gap:16px"><div class="card card-b"><div class="field"><label>پوشه‌ی ورودی</label><input class="inp ltr" value="/data/inbox/aman-cabin-filters"></div><div class="field"><label>پوشه‌ی خروجی</label><input class="inp ltr" value="/data/exports/aman-cabin-filters"></div><label class="chk small"><input type="checkbox" checked> حذف پس‌زمینه (rembg، موتور ONNX داخلی)</label><label class="chk small"><input type="checkbox" checked> تراز روی بوم ${esc(st.canvas)}</label><label class="chk small"><input type="checkbox" checked> نگه‌داری تصویر خام</label><div class="grid g2 mt8"><div class="field"><label>فاصله از لبه‌ها (px)</label><input class="inp ltr" value="60/60/60/60"></div><div class="field"><label>قالب</label><select class="inp"><option>png</option><option>webp</option></select></div></div><div class="field"><label>نام‌گذاری</label><input class="inp ltr" value="{slug}/feature.png • {slug}/gallery_{n}.png"></div><button class="btn primary" data-act="runFolder">${icon('play', 15)} پردازش پوشه</button></div><div class="card"><div class="card-h"><h3>آخرین اجرا</h3><span class="sub">بسته‌ی digikala__aman • ۳۱ تصویر • ۰ خطا</span></div><div class="card-b"><div class="bgrid" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${pics.map((p) => `<div><div class="ba"><span style="background:#d9d6cf"><img src="${p.src}" style="width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply"></span><span><img src="${p.src}" style="width:100%;height:100%;object-fit:contain"></span></div><div class="tiny muted ltr ellipsis mt8">${esc(p.n)}/feature.png</div></div>`).join('')}</div><div class="note mt8">چپ: ورودی (نمایش با پس‌زمینه)؛ راست: بدون پس‌زمینه و ترازشده. تصاویر از بسته‌ی خروجی واقعی شما.</div></div></div></div>`;
    } else if (tab === 'editor') {
      V.innerHTML = `<div class="ie-wrap"><div class="ie-stage"><canvas id="iec" width="640" height="640"></canvas></div><div class="card card-b"><div class="field"><label>تصویر</label><select class="inp sm" id="iesrc">${SAMPLE_PICS().map((p) => `<option value="${p.src}">${esc(p.n.slice(0, 40))}</option>`).join('')}<option value="clay">آیکون سه‌بعدی یک خدمت</option></select></div><div class="field"><label>ابزار</label>${seg([['erase', 'پاک‌کن', 'eraser'], ['crop', 'برش', 'crop'], ['none', 'پیش‌نمایش', 'eye']], 'erase', 'ietool')}</div><div class="row gap4 mb12"><button class="btn sm icon" data-act="ierl" title="چرخش پادساعت‌گرد">${icon('refresh', 15)}</button><button class="btn sm icon" data-act="ierr" title="چرخش ساعت‌گرد">${icon('rotate', 15)}</button><button class="btn sm icon" data-act="iefh" title="قرینه‌ی افقی">${icon('flip', 15)}</button><button class="btn sm" data-act="ienocrop">${icon('crop', 14)} حذف برش</button><button class="btn sm ghost" data-act="iereset">${icon('x', 14)} بازنشانی</button></div>${[['hue', 'رنگ (Hue)', -180, 180, 0], ['sat', 'اشباع رنگ', 0, 300, 100], ['bri', 'روشنایی', 0, 300, 100], ['con', 'کنتراست', 0, 300, 100]].map(([k, l, a, b, v]) => `<div class="field"><label>${l} <b data-iev="${k}">${fa(v)}</b></label><input type="range" min="${a}" max="${b}" value="${v}" data-in="ieadj" data-k="${k}"></div>`).join('')}<div class="field"><label>پس‌زمینه</label>${seg([['none', 'شفاف'], ['#ffffff', 'سفید'], ['#F4F4F5', 'خاکستری']], 'none', 'iebg')}</div><div class="row"><button class="btn primary" data-act="iesave">ذخیره (دستور غیرمخرب)</button></div><pre class="code mt12" id="ierec" style="min-height:0;font-size:11px"></pre></div></div>`;
      imageEditor(V);
    } else if (tab === 'align') {
      V.innerHTML = `<div class="grid g2"><div class="card card-b"><div class="section-title" style="margin-top:0">حذف پس‌زمینه</div><div class="kv small"><div>موتور</div><div>rembg (ONNX داخلی؛ مدل‌ها در data/models)</div><div>مدل</div><div class="ltr" style="text-align:right">isnet-general-use • u2net</div><div>پشتیبان</div><div>AI تصویر (اختیاری) برای موارد سخت</div></div><div class="section-title">تراز</div><div class="grid g2"><div class="field"><label>بوم</label><input class="inp ltr" value="${esc(st.canvas)}"></div><div class="field"><label>حاشیه (بالا/راست/پایین/چپ)</label><input class="inp ltr" value="60/60/60/60"></div><div class="field"><label>تریم</label><select class="inp"><option>خودکار</option><option>بدون تریم</option></select></div><div class="field"><label>قالب</label><select class="inp"><option>png</option><option>webp</option></select></div></div><div class="note">همان قواعد تراز نسخه‌ی پیشین: تریم، سپس حاشیه‌ی ثابت روی بوم با حفظ نسبت ابعاد.</div></div><div class="card card-b"><div class="small muted mb8">پیش‌نمایش تراز</div><div class="ba" style="max-width:420px">${SAMPLE_PICS().slice(0, 2).map((p) => `<span><img src="${p.src}" style="width:100%;height:100%;object-fit:contain;padding:${Math.round(60 / 1280 * 200)}px"></span>`).join('')}</div></div></div>`;
    } else if (tab === 'missing') V.innerHTML = `<div class="card"><div class="toolbar">${seg(Object.entries(KINDS).map(([k, x]) => [k, x.p]), kind, 'kind')}<span class="grow"></span>${seg([['clay', 'سه‌بعدی Soft Clay'], ['real', 'واقع‌گرا'], ['fancy', 'فانتزی']], mode, 'mode')}<button class="btn primary sm" data-act="order" ${sel.size ? '' : 'disabled'}>${icon('cube', 14)} سفارش به استودیوی سه‌بعدی برای ${fa(sel.size)} رکورد</button></div>${tableHTML([{ label: 'رکورد', r: (r) => `<a href="#/r/${r.id}/images">${esc(r.title)}</a>` }, { label: 'دسته', r: (r) => esc(catPath(r.cat)) }, { label: 'مرحله', r: (r) => stageBadge(r.stage) }, { label: 'نوع پیشنهادی', r: (r) => r.kind === 'product' ? 'واقع‌گرا × ۲' : 'سه‌بعدی × ۱' }], missing, { sel, empty: 'همه‌ی رکوردهای این بخش تصویر دارند' })}</div>`;
    else if (tab === 'approve') V.innerHTML = pend.length ? `<div class="gallery">${pend.slice(0, 40).map((r) => `<div class="gcard"><div class="gimg">${recImg(r, r.images.find((i) => !i.ok))}</div><div class="gb"><b class="small ellipsis">${esc(r.title)}</b><div class="tiny muted">هارنس «هویت مگا کارز»</div><div class="row mt8"><button class="btn xs primary" data-act="ok" data-id="${r.id}">${icon('check', 12)} تأیید</button><button class="btn xs" data-act="edit" data-id="${r.id}">${icon('edit', 12)} ویرایشگر</button><button class="btn xs ghost danger" data-act="rej" data-id="${r.id}">${icon('x', 12)}</button></div></div></div>`).join('')}</div><div class="row mt12"><button class="btn" data-act="okAll">${icon('check', 15)} تأیید همه‌ی ${fa(pend.length)} تصویر</button></div>` : `<div class="card">${emptyBox('تصویری در انتظار تأیید نیست')}</div>`;
    else if (tab === 'queue') V.innerHTML = `<div class="card">${jobs.length ? jobs.map((j) => jobRow(j)).join('') : emptyBox('صف خالی است')}</div>`;
    else {
      const rows = Feat.col().all();
      V.innerHTML = `<div class="card"><div class="card-h"><h3>تصویر شاخص نودها</h3><span class="sub">هر نود (برند، مدل، تیپ، طبقه، ویژگی، گروه، زیردسته، رکورد…) تصویر شاخص جدا دارد؛ روی هر تصویر شاخص در هر صفحه کلیک کنید تا بارگذاری یا تولید کنید.</span></div>${tableHTML([{ label: '', w: '56px', r: (x) => featImg(x.kind, x.ref, 44, { label: x.ref }) }, { label: 'نود', r: (x) => `${esc(FEAT_KINDS[x.kind] || x.kind)} • <span class="ltr small">${esc(x.ref)}</span>` }, { label: 'منشأ', r: (x) => x.src ? 'بارگذاری' : x.gen?.mode === '3d' ? 'استودیوی سه‌بعدی' : 'AI' }, { label: 'ثبت', r: (x) => `${esc(x.by)} • ${ago(x.ts)}` }], rows, { empty: 'هنوز تصویر شاخصی ثبت نشده؛ مثلاً در «خودروها» روی تصویر یک برند کلیک کنید.' })}</div>`;
    }
  };
  const approve = (r) => colOf(r.id).update(r.id, { images: r.images.map((i) => ({ ...i, ok: true })) });
  bind(c, {
    tab: (el) => { tab = el.dataset.v; draw(); }, kind: (el) => { kind = el.dataset.v; sel.clear(); draw(); }, mode: (el) => { mode = el.dataset.v; draw(); },
    sel: (el) => { el.checked ? sel.add(el.dataset.id) : sel.delete(el.dataset.id); draw(); },
    selAll: (el) => { const ids = DB[KINDS[kind].col].all().filter((r) => !(r.images || []).length).map((r) => r.id); el.checked ? ids.forEach((i) => sel.add(i)) : sel.clear(); draw(); },
    runFolder: () => { Jobs.start({ type: 'image', title: 'پردازش پوشه‌ی aman-cabin-filters', total: 31, speed: 3, onStep: (i) => i % 5 === 0 ? `حذف پس‌زمینه و تراز: ${faDigits(i + 1)}/۳۱` : null }); toast('پردازش پوشه شروع شد.'); },
    order: () => { const ids = [...sel]; Jobs.start({ type: 'image', title: `استودیوی سه‌بعدی: ${fa(ids.length)} تصویر ${mode === 'clay' ? 'سه‌بعدی' : mode === 'real' ? 'واقع‌گرا' : 'فانتزی'}`, total: ids.length, speed: 2, onStep: (i) => { const r = colOf(ids[i])?.get(ids[i]); if (!r) return null; colOf(r.id).update(r.id, { images: [{ key: `${mode}-${r.slug}.png`, mode, src: 'media', ok: false }] }); return `«${r.title}» ← catalog.preset ← render.png ← در انتظار تأیید طراح`; } }); sel.clear(); toast('سفارش به استودیوی سه‌بعدی رفت.'); tab = 'queue'; draw(); },
    ok: (el) => { approve(colOf(el.dataset.id).get(el.dataset.id)); toast('تأیید شد.'); draw(); }, okAll: () => { all().filter((r) => (r.images || []).some((i) => !i.ok)).forEach(approve); toast('همه تأیید شد.'); draw(); },
    edit: () => { tab = 'editor'; draw(); },
    rej: (el) => { colOf(el.dataset.id).update(el.dataset.id, { images: [] }); toast('رد شد.'); draw(); },
  });
  App.unsub.push(Bus.on('jobs', debounce(() => { if (tab === 'queue' || tab === 'approve') draw(); }, 700)));
  draw();
};

/* ویرایشگر تصویر غیرمخرب (همتای ویرایشگر پیشین): پاک‌کن، برش، چرخش، قرینه، رنگ/اشباع/روشنایی/کنتراست، پس‌زمینه */
function imageEditor(V) {
  const cv = $('#iec', V), ctx = cv.getContext('2d');
  const EMPTY = () => ({ rotate: 0, flip_h: false, erase: [], crop: null, adjust: { hue: 0, sat: 100, bri: 100, con: 100 }, bg: null });
  let R = EMPTY(), tool = 'erase', img = new Image(), drag = null;
  const load = (src) => { R = EMPTY(); img = new Image(); img.onload = paint; img.src = src === 'clay' ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(clayIcon('svc-editor', 'clay', 'wrench').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" ')) : src; };
  const paint = () => {
    ctx.clearRect(0, 0, 640, 640);
    if (R.bg) { ctx.fillStyle = R.bg; ctx.fillRect(0, 0, 640, 640); }
    ctx.save(); ctx.translate(320, 320); ctx.rotate((R.rotate * Math.PI) / 180); if (R.flip_h) ctx.scale(-1, 1);
    ctx.filter = `hue-rotate(${R.adjust.hue}deg) saturate(${R.adjust.sat}%) brightness(${R.adjust.bri}%) contrast(${R.adjust.con}%)`;
    const k = Math.min(600 / (img.width || 1), 600 / (img.height || 1)); ctx.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k); ctx.restore(); ctx.filter = 'none';
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const s of R.erase) { ctx.lineWidth = s.w; ctx.beginPath(); s.p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); } ctx.restore();
    if (R.bg && R.erase.length) { ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = R.bg; ctx.fillRect(0, 0, 640, 640); ctx.restore(); }
    if (R.crop) { ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, 640, 640); ctx.clearRect(R.crop.x, R.crop.y, R.crop.w, R.crop.h); ctx.restore(); ctx.drawImage(cv, R.crop.x, R.crop.y, R.crop.w, R.crop.h, R.crop.x, R.crop.y, R.crop.w, R.crop.h); ctx.strokeStyle = '#4F39F6'; ctx.lineWidth = 2; ctx.strokeRect(R.crop.x, R.crop.y, R.crop.w, R.crop.h); }
    $('#ierec', V).textContent = JSON.stringify({ rotate: R.rotate, flip_h: R.flip_h, erase: R.erase.length + ' stroke', crop: R.crop, adjust: R.adjust, bg: R.bg }, null, 1);
  };
  const pt = (e) => { const b = cv.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 640, ((e.clientY - b.top) / b.height) * 640]; };
  cv.onmousedown = (e) => { const p = pt(e); if (tool === 'erase') { drag = { s: { w: 26, p: [p] } }; R.erase.push(drag.s); } else if (tool === 'crop') drag = { start: p }; };
  cv.onmousemove = (e) => { if (!drag) return; const p = pt(e); if (drag.s) drag.s.p.push(p); else { const [x0, y0] = drag.start; R.crop = { x: Math.min(x0, p[0]), y: Math.min(y0, p[1]), w: Math.abs(p[0] - x0), h: Math.abs(p[1] - y0) }; } paint(); };
  addEventListener('mouseup', () => { drag = null; });
  bind(V, {
    ietool: (el) => { tool = el.dataset.v; $$('[data-act=ietool]', V).forEach((b) => b.classList.toggle('on', b === el)); },
    ierl: () => { R.rotate = (R.rotate + 270) % 360; paint(); }, ierr: () => { R.rotate = (R.rotate + 90) % 360; paint(); }, iefh: () => { R.flip_h = !R.flip_h; paint(); },
    ienocrop: () => { R.crop = null; paint(); }, iereset: () => { R = EMPTY(); paint(); },
    ieadj: (el) => { R.adjust[el.dataset.k] = +el.value; $(`[data-iev=${el.dataset.k}]`, V).textContent = fa(+el.value); paint(); },
    iebg: (el) => { R.bg = el.dataset.v === 'none' ? null : el.dataset.v; $$('[data-act=iebg]', V).forEach((b) => b.classList.toggle('on', b === el)); paint(); },
    iesave: () => toast('دستور ویرایش ذخیره شد؛ تصویر اصلی دست نخورد و نسخه‌ی ویرایش‌شده در زنجیره‌ی تصویر ثبت شد.'),
  });
  $('#iesrc', V).onchange = (e) => load(e.target.value);
  load($('#iesrc', V).value);
}

/* ---------- استودیوی سه‌بعدی (سرور جدا) — نمای بصری + فرمان‌ها ---------- */
const S3D_CMDS = [
  ['catalog.list', 'فهرست مدل‌های کاتالوگ سه‌بعدی', {}], ['catalog.preset', 'افزودن المان آماده به صحنه', { name: 'oil-can' }], ['palette.set', 'پالت رنگ', { accent: '#FF7940' }], ['camera.set', 'دوربین', { view: 'iso' }],
  ['lighting.set', 'نور', { preset: 'soft' }], ['background.set', 'پس‌زمینه', { color: 'transparent' }], ['node.material', 'متریال', { finish: 'clay' }], ['render.png', 'رندر PNG شفاف', { size: 1280 }],
  ['export.glb', 'خروجی GLB', {}], ['scene.undo', 'برگشت', {}], ['scene.redo', 'دوباره', {}], ['project.save', 'ذخیره‌ی پروژه', {}],
];
const S3D_ELEMS = { 'oil-can': ['ظرف روغن', 'drop'], filter: ['فیلتر', 'filter'], wrench: ['آچار', 'wrench'], car: ['خودرو', 'car'], gift: ['جعبه‌ی پکیج', 'gift'], tire: ['تایر', 'target'], battery: ['باتری', 'bolt'], spray: ['اسپری شست‌وشو', 'sparkles'] };
function scene3dSVG(S) {
  const ic = (S3D_ELEMS[S.el] || S3D_ELEMS.wrench)[1];
  const sk = S.cam === 'iso' ? 'skewY(-8) rotate(-6 200 150)' : S.cam === 'top' ? 'scale(1 .8) translate(0 30)' : '';
  const L = S.light === 'hard' ? 0.55 : 0.28;
  return `<svg viewBox="0 0 400 300">${S.bg === 'transparent' ? '<defs><pattern id="chk" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#eee"/><rect x="8" y="8" width="8" height="8" fill="#eee"/></pattern></defs><rect width="400" height="300" fill="url(#chk)"/>' : `<rect width="400" height="300" fill="${S.bg}"/>`}<defs><radialGradient id="cg" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".35" stop-color="${S.accent}"/><stop offset="1" stop-color="${S.accent}" stop-opacity=".75"/></radialGradient></defs><ellipse cx="200" cy="252" rx="${S.cam === 'top' ? 70 : 92}" ry="14" fill="#000" opacity="${L}"/><g transform="${sk}"><rect x="125" y="70" width="150" height="160" rx="${S.finish === 'gloss' ? 30 : 44}" fill="url(#cg)" stroke="#fff" stroke-opacity=".6" stroke-width="3"/><g transform="translate(155 105) scale(3.8)" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[ic] || ICONS.wrench}"/></g>${S.finish === 'gloss' ? '<ellipse cx="170" cy="95" rx="26" ry="10" fill="#fff" opacity=".55"/>' : ''}</g><text x="12" y="290" font-size="10" fill="#888" style="direction:ltr">${esc(S.cam)} • ${esc(S.light)} • ${esc(S.el)}</text></svg>`;
}
route(/^#\/3d(?:\?(.*))?$/, (c, q) => P.studio3d(c, new URLSearchParams(q || '')), 'studio3d');
P.studio3d = (c, qs) => {
  const target = qs.get('node') ? { key: qs.get('node'), label: qs.get('label') || qs.get('node') } : null;
  let S = Store.load('s3d', { el: 'wrench', accent: '#4F39F6', bg: 'transparent', cam: 'iso', light: 'soft', finish: 'clay' }), hist = [], logs = [['cm', '→ studio_status'], ['ok', '← { ok: true, version: "3.0.0", models: 48, harness: "هویت مگا کارز" }']], tab = 'visual', plan = [];
  const apply = (cmd, args = {}) => {
    hist.push({ ...S }); logs.push(['cm', `→ ${cmd} ${JSON.stringify(args)}`]);
    if (cmd === 'catalog.preset') S.el = args.name in S3D_ELEMS ? args.name : 'wrench';
    else if (cmd === 'palette.set') S.accent = args.accent || S.accent;
    else if (cmd === 'camera.set') S.cam = args.view || 'front';
    else if (cmd === 'lighting.set') S.light = args.preset || 'soft';
    else if (cmd === 'background.set') S.bg = args.color || 'transparent';
    else if (cmd === 'node.material') S.finish = args.finish || 'clay';
    else if (cmd === 'scene.undo') { hist.pop(); S = hist.pop() || S; }
    else if (cmd === 'catalog.list') { logs.push(['ok', '← ' + Object.keys(S3D_ELEMS).join(', ')]); }
    if (cmd === 'render.png') logs.push(['ok', `← render_${Date.now().toString(36)}.png (${args.size || 1280}×${args.size || 1280}, شفاف)`]);
    else if (cmd === 'export.glb') logs.push(['ok', '← scene.glb (2.4 MB)']);
    else if (cmd !== 'catalog.list') logs.push(['ok', '← ok']);
    Store.save('s3d', S); draw();
  };
  const planFrom = (t) => { const p = []; const n = normFa(t);
    for (const [k, [fa]] of Object.entries(S3D_ELEMS)) if (n.includes(normFa(fa))) p.push(['catalog.preset', { name: k }]);
    if (/روغن/.test(n) && !p.length) p.push(['catalog.preset', { name: 'oil-can' }]);
    if (/نارنجی/.test(n)) p.push(['palette.set', { accent: '#FF7940' }]); if (/بنفش|برند/.test(n)) p.push(['palette.set', { accent: '#4F39F6' }]); if (/سبز/.test(n)) p.push(['palette.set', { accent: '#13DB7A' }]);
    if (/سه ?رخ|ایزو/.test(n)) p.push(['camera.set', { view: 'iso' }]); if (/روبه ?رو/.test(n)) p.push(['camera.set', { view: 'front' }]); if (/بالا/.test(n)) p.push(['camera.set', { view: 'top' }]);
    if (/نرم/.test(n)) p.push(['lighting.set', { preset: 'soft' }]); if (/سخت|تند/.test(n)) p.push(['lighting.set', { preset: 'hard' }]);
    if (/شفاف/.test(n)) p.push(['background.set', { color: 'transparent' }]); if (/سفید/.test(n)) p.push(['background.set', { color: '#ffffff' }]);
    if (/براق/.test(n)) p.push(['node.material', { finish: 'gloss' }]);
    if (/رندر|png|تصویر/i.test(n)) p.push(['render.png', { size: 1280 }]);
    return p.length ? p : [['catalog.preset', { name: 'wrench' }], ['render.png', { size: 1280 }]]; };
  const draw = () => {
    c.innerHTML = pageHead({ crumb: ['تصویر', 'استودیوی سه‌بعدی'], title: 'استودیوی سه‌بعدی', sub: 'استودیوی سه‌بعدی مگا روی زیرساخت جدا اجرا می‌شود. این صفحه از راه API و MCP به آن وصل است: صحنه را می‌بینید، با فرمان یا جمله‌ی فارسی تغییرش می‌دهید و رندر را مستقیم تصویر رکورد یا تصویر شاخص هر نود می‌کنید.', acts: `<span class="chip ok"><span class="dot" style="background:var(--ok)"></span> وصل • ${esc(DB.settings.mediaUrl)}</span><button class="btn" data-act="full">${icon('cube', 16)} رابط کامل استودیو</button>` })
      + `<div class="grid" style="grid-template-columns:1.25fr 1fr;gap:16px"><div class="card card-b"><div class="scene3d">${scene3dSVG(S)}</div><div class="row wrap gap8 mt12">${Object.entries(S3D_ELEMS).map(([k, [n]]) => `<button class="btn sm ${S.el === k ? 'primary' : ''}" data-act="el" data-v="${k}">${n}</button>`).join('')}</div><div class="row wrap gap8 mt8">${ACCENTS.slice(0, 8).map((a) => `<button data-act="acc" data-v="${a}" style="width:26px;height:26px;border-radius:8px;border:2px solid ${S.accent === a ? 'var(--ink)' : 'transparent'};background:${a};cursor:pointer"></button>`).join('')}<span class="vs" style="width:1px;height:22px;background:var(--line)"></span>${seg([['front', 'روبه‌رو'], ['iso', 'سه‌رخ'], ['top', 'از بالا']], S.cam, 'cam')}${seg([['soft', 'نور نرم'], ['hard', 'نور سخت']], S.light, 'light')}${seg([['transparent', 'شفاف'], ['#ffffff', 'سفید']], S.bg, 'bg')}</div><div class="row mt12"><button class="btn primary" data-act="render">${icon('image', 15)} رندر PNG شفاف</button><button class="btn" data-act="undo">${icon('refresh', 15)} برگشت</button><span class="grow"></span><button class="btn" data-act="send">${icon('upload', 15)} ارسال رندر به…${target ? ' «' + esc(target.label) + '»' : ''}</button></div></div>
      <div class="card">${tabsHTML([['visual', 'دستیار فارسی'], ['cmd', 'فرمان‌ها'], ['batch', 'رندر گروهی']], tab)}<div class="card-b">${tab === 'visual' ? `<div class="field"><label>چه می‌خواهید؟</label><textarea class="inp" rows="2" id="ask">ظرف روغن نارنجی، سه‌رخ، نور نرم، پس‌زمینه‌ی شفاف و رندر بگیر</textarea></div><button class="btn ai-btn" data-act="plan">${icon('sparkles', 15)} پیشنهاد فرمان‌ها</button>${plan.length ? `<div class="section-title">فرمان‌های پیشنهادی (بازبینی و اعمال یکجا)</div>${plan.map(([k, a]) => `<div class="row small" style="padding:4px 0"><span class="tok">${k}</span><span class="ltr tiny muted">${esc(JSON.stringify(a))}</span></div>`).join('')}<button class="btn primary sm mt8" data-act="applyPlan">اعمال همه</button>` : ''}` : tab === 'cmd' ? `<div class="row wrap gap4 mb12">${S3D_CMDS.map(([k, d, a]) => `<button class="chip" style="border:0;cursor:pointer" data-act="cmd" data-k="${k}" data-a='${esc(JSON.stringify(a))}' title="${esc(d)}">${k}</button>`).join('')}</div><div class="inwrap"><input class="inp ltr" id="cmdin" placeholder='palette.set {"accent":"#13DB7A"}'></div><button class="btn sm mt8" data-act="runcmd">${icon('terminal', 14)} اجرا</button>` : `<div class="small muted mb8">برای رکوردهای بی‌تصویر، المان را از نام دسته پیشنهاد می‌دهد و با هارنس «هویت مگا کارز» رندر می‌گیرد.</div>${tableHTML([{ label: 'رکورد', r: (r) => esc(r.title) }, { label: 'المان پیشنهادی', r: (r) => /روغن/.test(r.title) ? 'ظرف روغن' : /فیلتر/.test(r.title) ? 'فیلتر' : /لاستیک|تایر/.test(r.title) ? 'تایر' : /باتری/.test(r.title) ? 'باتری' : /کارواش|شست/.test(r.title) ? 'اسپری شست‌وشو' : 'آچار' }], [DB.services, DB.packages].flatMap((x) => x.all()).filter((r) => !(r.images || []).length).slice(0, 8))}<button class="btn primary sm mt8" data-act="batch">${icon('play', 14)} رندر گروهی</button>`}<div class="section-title">کنسول</div><div class="console">${logs.slice(-40).map(([k, m]) => `<div class="${k}">${esc(m)}</div>`).join('')}</div></div></div></div>`;
    const cn = $('.console', c); if (cn) cn.scrollTop = cn.scrollHeight;
  };
  bind(c, {
    tab: (el) => { tab = el.dataset.v; draw(); },
    el: (el) => apply('catalog.preset', { name: el.dataset.v }), acc: (el) => apply('palette.set', { accent: el.dataset.v }),
    cam: (el) => apply('camera.set', { view: el.dataset.v }), light: (el) => apply('lighting.set', { preset: el.dataset.v }), bg: (el) => apply('background.set', { color: el.dataset.v }),
    render: () => apply('render.png', { size: 1280 }), undo: () => apply('scene.undo'),
    cmd: (el) => apply(el.dataset.k, JSON.parse(el.dataset.a || '{}')),
    runcmd: () => { const v = $('#cmdin', c).value.trim(); const m = v.match(/^([\w.]+)\s*(\{.*\})?$/); if (!m || !S3D_CMDS.some((x) => x[0] === m[1])) { logs.push(['er', `✗ فرمان ناشناخته: ${v}`]); draw(); return; } try { apply(m[1], m[2] ? JSON.parse(m[2]) : {}); } catch (e) { logs.push(['er', '✗ JSON نامعتبر']); draw(); } },
    plan: () => { plan = planFrom($('#ask', c).value); draw(); }, applyPlan: () => { const p = plan; plan = []; p.forEach(([k, a]) => apply(k, a)); },
    batch: () => { const rs = [DB.services, DB.packages].flatMap((x) => x.all()).filter((r) => !(r.images || []).length).slice(0, 8); Jobs.start({ type: 'image', title: `رندر گروهی سه‌بعدی (${fa(rs.length)})`, total: rs.length, speed: 2, onStep: (i) => { const r = rs[i]; if (!r) return null; colOf(r.id).update(r.id, { images: [{ key: `3d-${r.slug}.png`, mode: 'clay', src: 'media', ok: false }] }); return `«${r.title}»: catalog.preset ← render.png`; } }); toast('رندر گروهی شروع شد؛ نتیجه‌ها برای تأیید طراح می‌آیند.'); },
    full: () => modal({ title: 'رابط کامل استودیوی سه‌بعدی', size: 'xl', body: `<div class="alert info small mb12">${icon('info', 16)}<div>در نسخه‌ی اصلی، رابط استودیوی سه‌بعدی (${esc(DB.settings.mediaUrl)}) در همین پنجره جاسازی می‌شود و با توکن نشست کاربر وارد می‌شود. ایجنت‌ها از راه MCP استودیوی کاتالوگ به ابزارهای آن (scene.*، catalog.*، render.png، export.glb…) هم دسترسی دارند.</div></div><div class="grid" style="grid-template-columns:200px 1fr 220px;gap:10px;min-height:360px"><div class="card card-b small"><b>کاتالوگ مدل‌ها</b>${Object.values(S3D_ELEMS).map(([n]) => `<div class="mt8">${esc(n)}</div>`).join('')}</div><div class="scene3d">${scene3dSVG(S)}</div><div class="card card-b small"><b>ویژگی‌ها</b><div class="mt8">متریال: ${esc(S.finish)}</div><div class="mt8">نور: ${esc(S.light)}</div><div class="mt8">دوربین: ${esc(S.cam)}</div><div class="mt8">هارنس: هویت مگا کارز</div></div></div>` }),
    send: (el) => {
      const go3 = (kind, id, label) => { Feat.set(kind, id, { src: null, gen: { seed: 'r3d' + S.el + S.accent + Date.now(), mode: '3d', ic: (S3D_ELEMS[S.el] || [])[1] || 'wrench' } }); toast(`رندر به‌عنوان تصویر شاخص «${label}» ثبت شد.`, { icon: 'cube' }); };
      if (target) { const [k, i] = target.key.split('|'); go3(k, i, target.label); return; }
      menu(el, [{ head: 'ارسال رندر به' }, ...DB.services.all().filter((r) => !(r.images || []).length).slice(0, 6).map((r) => ({ label: 'تصویر شاخص خدمت: ' + r.title, on: () => go3('service', r.id, r.title) })), ...DB.tax.all().filter((n) => n.k === 'group').slice(0, 4).map((n) => ({ label: 'تصویر شاخص گروه: ' + n.n, on: () => go3('tax', n.id, n.n) }))]);
    },
  });
  draw();
};
