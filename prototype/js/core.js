/* هسته‌ی پروتوتایپ: کمک‌تابع‌ها، آیکون‌ها، وضعیت ذخیره‌شده، لایه‌ها و پیام‌ها.
   پروتوتایپ بدون سرور اجرا می‌شود؛ تغییرات فقط در مرورگر همین کاربر (localStorage) می‌ماند. */
(function () {
  const P = (window.P = window.P || {});

  P.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  P.fa = (v) => String(v == null ? '' : v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  P.num = (n) => (n == null || n === '' || isNaN(n) ? '—' : P.fa(Number(n).toLocaleString('en-US').replace(/,/g, '٬')));
  P.toman = (n) => (n == null || n === '' ? '—' : P.num(n) + ' تومان');
  // یکسان‌سازی برای جست‌وجو: رقم فارسی به لاتین، ی و ک عربی، حروف کوچک
  P.norm = (s) => String(s == null ? '' : s).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase();
  P.uid = (p = 'id') => p + '-' + Math.random().toString(36).slice(2, 9);
  P.clone = (o) => JSON.parse(JSON.stringify(o));
  P.by = (k) => (a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0);
  P.now = () => new Date().toISOString();
  P.jdate = (iso) => {
    try { return new Date(iso || Date.now()).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return ''; }
  };
  P.jtime = (iso) => {
    try { return new Date(iso || Date.now()).toLocaleString('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  };

  /* ---------- آیکون‌ها (سبک Lucide، خطی) ---------- */
  const IC = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    car: '<path d="M5 17h14M6 17v2M18 17v2M4 13l2-6h12l2 6v4H4z"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M12 8s-1-5-4-5a2 2 0 0 0 0 4h4m0-4s1-5 4-5a2 2 0 0 1 0 4h-4"/>',
    tree: '<rect x="3" y="3" width="6" height="5" rx="1"/><rect x="15" y="10" width="6" height="5" rx="1"/><rect x="15" y="17" width="6" height="4" rx="1"/><path d="M6 8v4h9M6 12v7h9"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
    flow: '<rect x="3" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="16" width="7" height="5" rx="1.5"/><path d="M6.5 8v5a3 3 0 0 0 3 3H14"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13v1M15 13v1M9 17h6"/>',
    plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    chev: '<path d="m15 6-6 6 6 6"/>',
    chevd: '<path d="m6 9 6 6 6-6"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    out: '<path d="M14 3h7v7M21 3l-9 9M19 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"/>',
    money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
    cube: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
    store: '<path d="M3 9 5 4h14l2 5M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v7h14v-7"/>',
  };
  P.icon = (n, s = 18) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[n] || IC.box}</svg>`;

  /* ---------- ذخیره‌ی محلی (با try/catch؛ نبودِ آن پروتوتایپ را از کار نمی‌اندازد) ---------- */
  const KEY = 'mcs3.proto.v1';
  P.load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  P.save = () => { try { localStorage.setItem(KEY, JSON.stringify(P.S.persist)); } catch (e) { /* بی‌صدا */ } };
  P.reset = () => { try { localStorage.removeItem(KEY); } catch (e) {} location.hash = '#/'; location.reload(); };

  /* ---------- لایه‌ها ---------- */
  P.closeLayers = () => document.querySelectorAll('.layer-bg').forEach((l) => l.remove());
  P.openLayer = (kind, html, opt = {}) => {
    const bg = document.createElement('div');
    bg.className = 'layer-bg' + (kind === 'drawer' ? ' drawer-bg' : '');
    bg.innerHTML = kind === 'drawer' ? `<div class="drawer">${html}</div>` : `<div class="modal ${opt.wide ? 'wide' : ''}">${html}</div>`;
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) bg.remove(); });
    document.body.appendChild(bg);
    const f = bg.querySelector('input:not([type=checkbox]),textarea,select');
    if (f && !opt.nofocus) setTimeout(() => f.focus(), 30);
    return bg;
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const ls = document.querySelectorAll('.layer-bg'); if (ls.length) ls[ls.length - 1].remove(); } });
  P.modalHead = (title, sub) => `<div class="card-h"><h3>${title}</h3>${sub ? `<span class="sub">${sub}</span>` : ''}<span class="sp"></span><button class="btn ghost sm icon" data-act="close-layer">${P.icon('x')}</button></div>`;
  P.confirm = (msg, onYes, yes = 'تأیید') => {
    const l = P.openLayer('modal', `${P.modalHead('تأیید')}<div class="card-b">${msg}</div><div class="modal-f"><button class="btn primary" data-yes>${yes}</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
    l.querySelector('[data-yes]').onclick = () => { l.remove(); onYes(); };
  };
  P.prompt = (title, value, onOk, hint) => {
    const l = P.openLayer('modal', `${P.modalHead(title)}<div class="card-b"><div class="field"><input class="inp" value="${P.esc(value || '')}">${hint ? `<span class="hint">${hint}</span>` : ''}</div></div><div class="modal-f"><button class="btn primary" data-ok>ذخیره</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
    const i = l.querySelector('input');
    const go = () => { const v = i.value.trim(); if (!v) return; l.remove(); onOk(v); };
    l.querySelector('[data-ok]').onclick = go;
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  };
  P.toast = (msg, kind = '') => {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + kind; t.textContent = msg; box.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  };

  /* ---------- کمک‌های نمایش ---------- */
  P.chip = (cls, txt) => `<span class="chip ${cls}"><span class="dot"></span>${txt}</span>`;
  P.stat = (icon, val, label, cls = '') => `<div class="card stat"><div class="bub ${cls}">${P.icon(icon, 22)}</div><div><b>${val}</b><span>${label}</span></div></div>`;
  P.tabs = (items, on, act = 'tab') => `<div class="tabs">${items.map(([k, t, extra]) => `<button class="${k === on ? 'on' : ''}" data-act="${act}" data-k="${k}">${t}${extra != null ? ` <span class="tag">${extra}</span>` : ''}</button>`).join('')}</div>`;
  P.opts = (list, sel) => list.map(([v, t]) => `<option value="${P.esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${P.esc(t)}</option>`).join('');
  P.jsonHtml = (o) => P.esc(JSON.stringify(o, null, 2))
    .replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="k">$1</span>$2')
    .replace(/(:\s*)(&quot;.*?&quot;)/g, '$1<span class="s">$2</span>')
    .replace(/(:\s*)(-?\d+(\.\d+)?)/g, '$1<span class="n">$2</span>');
  P.pager = (total, page, size, act = 'page') => {
    const pages = Math.max(1, Math.ceil(total / size));
    return `<div class="pager"><span>${P.num(total)} مورد</span><span class="sp"></span>
      <button class="btn xs" data-act="${act}" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>قبلی</button>
      <span>صفحه‌ی ${P.fa(page)} از ${P.fa(pages)}</span>
      <button class="btn xs" data-act="${act}" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>بعدی</button></div>`;
  };
  P.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
})();
