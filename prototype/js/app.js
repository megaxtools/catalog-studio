/* مسیریاب، منو، ورود و توزیع رویدادها */
(function () {
  const P = window.P;
  P.pages = P.pages || {};

  P.NAV = [
    ['', [['#/', 'home', 'پیشخوان', 'dashboard'], ['#/map', 'globe', 'نقشه‌ی ارتباطات', 'dashboard'], ['#/review', 'check', 'صف بازبینی', 'dashboard']]],
    ['محور: خودروها', [['#/vehicles', 'car', 'بانک خودروها', 'vehicles'], ['#/vehicle-attrs', 'layers', 'ویژگی‌ها و طبقه‌بندی‌ها', 'vehicles'], ['#/vsets', 'link', 'مجموعه‌های خودرو', 'vehicles']]],
    ['کاتالوگ', [['#/c/product', 'box', 'محصولات', 'product'], ['#/c/service', 'wrench', 'خدمات', 'service'], ['#/c/package', 'gift', 'پکیج‌ها', 'package']]],
    ['ساختار', [['#/taxonomy', 'tree', 'گروه‌های کسب‌وکاری و دسته‌ها', 'taxonomy'], ['#/relations', 'link', 'روابط موجودیت‌ها', 'taxonomy'], ['#/pricing', 'money', 'قیمت‌گذاری', 'pricing']]],
    ['پردازش و اتوماسیون', [['#/import', 'upload', 'ورود داده', 'import'], ['#/workflows', 'flow', 'جریان‌های کار', 'workflows'], ['#/evaluation', 'shield', 'چارچوب‌های ارزیابی', 'evaluation']]],
    ['طراحی و خروجی', [['#/schemas', 'db', 'طراح اسکیما', 'schemas'], ['#/media', 'cube', 'استودیوی تصویر', 'media'], ['#/outputs', 'out', 'خروجی و انتشار', 'outputs']]],
    ['سیستم', [['#/users', 'users', 'کاربران و نقش‌ها', 'users'], ['#/settings', 'plug', 'هوش مصنوعی، MCP و API', 'settings'], ['#/activity', 'activity', 'گزارش فعالیت', 'settings']]],
  ];

  const ROUTES = [
    [/^\/$/, 'dashboard'], [/^\/map$/, 'map'], [/^\/review$/, 'review'],
    [/^\/vehicles$/, 'vehicles'], [/^\/vehicles\/(\d+)$/, 'vehicle', ['id']], [/^\/vehicle-attrs$/, 'vattrs'], [/^\/vsets$/, 'vsets'],
    [/^\/c\/(product|service|package)$/, 'list', ['kind']], [/^\/c\/(product|service|package)\/([\w-]+)$/, 'editor', ['kind', 'id']],
    [/^\/taxonomy$/, 'taxonomy'], [/^\/relations$/, 'relations'], [/^\/pricing$/, 'pricing'],
    [/^\/import$/, 'import'], [/^\/workflows$/, 'workflows'], [/^\/workflows\/([\w-]+)$/, 'workflow', ['id']], [/^\/evaluation$/, 'evaluation'],
    [/^\/schemas$/, 'schemas'], [/^\/schemas\/([\w-]+)$/, 'schema', ['id']], [/^\/media$/, 'media'], [/^\/outputs$/, 'outputs'],
    [/^\/users$/, 'users'], [/^\/settings$/, 'settings'], [/^\/activity$/, 'activity'],
  ];

  let cur = null, curParams = {};
  P.page = () => cur;
  P.params = () => curParams;
  P.rerender = () => route(true);
  P.go = (h) => { if (location.hash === h) route(true); else location.hash = h; };

  const navHtml = () => P.NAV.map(([sec, items]) => `${sec ? `<div class="nav-sec">${sec}</div>` : ''}${items.map(([h, ic, t, perm]) => {
    const ok = P.can(perm, 'view');
    const on = location.hash === h || (h !== '#/' && location.hash.startsWith(h + '/')) || (h === '#/' && (location.hash === '' || location.hash === '#'));
    return `<a href="${ok ? h : 'javascript:void(0)'}" class="${on ? 'on' : ''} ${ok ? '' : 'locked'}" ${ok ? '' : 'title="نقش شما به این بخش دسترسی ندارد"'}>${P.icon(ic)}<span>${t}</span>${ok ? '' : `<span class="tag">${P.icon('lock', 12)}</span>`}</a>`;
  }).join('')}`).join('');

  function shell() {
    const u = P.me(); const r = P.S.persist.roles.find((x) => x.id === u.role);
    document.getElementById('app').innerHTML = `
      <div class="proto-band"><b>پروتوتایپ نسخه‌ی ۳</b><span>داده‌ها نمونه‌اند و فقط در همین مرورگر ذخیره می‌شوند.</span><span class="sp"></span>
        <a data-act="proto-reset">بازنشانی داده‌ی نمونه</a><a href="../docs/v3/README.md" target="_blank">اسناد محصول</a></div>
      <div class="shell">
        <aside class="side">
          <div class="brand"><div class="brand-mark">M</div><div><b>استودیوی کاتالوگ مگا</b><span>نسخه‌ی ۳ (پروتوتایپ)</span></div></div>
          <nav class="nav" id="nav">${navHtml()}</nav>
          <div class="side-foot"><div class="avatar">${P.esc(u.n[0])}</div><div style="min-width:0"><b class="ellipsis">${P.esc(u.n)}</b><span>${P.esc(r ? r.n : '')}</span></div><span class="sp"></span>
            <button class="btn ghost sm icon" data-act="logout" title="خروج">${P.icon('logout')}</button></div>
        </aside>
        <main class="main"><div class="topbar"><div><h1 id="pt"></h1><div class="crumb" id="pc"></div></div><span class="sp"></span><div class="btns" id="ptop"></div></div><div class="view" id="view"></div></main>
      </div>`;
  }

  function route(force) {
    if (!P.me()) return loginPage();
    if (!document.getElementById('view')) shell();
    P.closeLayers();
    const full = (location.hash || '#/').slice(1) || '/';
    const [h, qs] = full.split('?');
    let name = 'notfound', params = { q: Object.fromEntries(new URLSearchParams(qs || '')) };
    for (const [re, n, keys] of ROUTES) { const m = h.match(re); if (m) { name = n; (keys || []).forEach((k, i) => (params[k] = m[i + 1])); break; } }
    const pg = P.pages[name] || P.pages.notfound;
    if (pg.sec && !P.can(typeof pg.sec === 'function' ? pg.sec(params) : pg.sec, 'view')) { cur = P.pages.denied; curParams = params; }
    else { cur = pg; curParams = params; }
    document.getElementById('nav').innerHTML = navHtml();
    const t = typeof cur.title === 'function' ? cur.title(params) : cur.title;
    document.getElementById('pt').textContent = t;
    document.getElementById('pc').textContent = (typeof cur.crumb === 'function' ? cur.crumb(params) : cur.crumb) || '';
    document.getElementById('ptop').innerHTML = cur.top ? cur.top(params) : '';
    document.title = t + ' | استودیوی کاتالوگ مگا ۳';
    const view = document.getElementById('view');
    view.innerHTML = cur.render(params);
    if (!force) window.scrollTo(0, 0);
    if (cur.mount) cur.mount(view, params);
  }

  function loginPage() {
    document.getElementById('app').innerHTML = `<div class="login"><div class="card">
      <div class="brand"><div class="brand-mark">M</div><div><b>استودیوی کاتالوگ مگا</b><span>نسخه‌ی ۳ (پروتوتایپ)</span></div></div>
      <div class="card-b stack">
        <div class="field"><label>نام کاربری</label><input class="inp ltr" id="lu" value="admin" autocomplete="username"></div>
        <div class="field"><label>رمز عبور</label><input class="inp ltr" id="lp" type="password" value="demo" autocomplete="current-password"><span class="hint">در پروتوتایپ هر رمزی پذیرفته می‌شود.</span></div>
        <button class="btn primary" data-act="login" style="width:100%">ورود</button>
        <div><div class="lbl mb" style="margin-bottom:6px">ورود سریع با نقش‌های نمونه</div><div class="demo-users">
          ${P.S.persist.users.filter((u) => u.active).map((u) => { const r = P.S.persist.roles.find((x) => x.id === u.role); return `<button data-act="login-as" data-id="${u.id}"><span class="avatar">${P.esc(u.n[0])}</span><span><b>${P.esc(u.n)}</b><br><span class="xs muted">${P.esc(r.n)} — <span class="ltr">${u.u}</span></span></span></button>`; }).join('')}
        </div></div>
      </div></div></div>`;
    document.getElementById('lp').addEventListener('keydown', (e) => { if (e.key === 'Enter') GLOBAL.login(); });
  }

  const GLOBAL = {
    'close-layer': (el) => el.closest('.layer-bg').remove(),
    login: () => {
      const u = P.S.persist.users.find((x) => x.u === document.getElementById('lu').value.trim() && x.active);
      if (!u) return P.toast('کاربر پیدا نشد یا غیرفعال است', 'err');
      P.S.persist.session = u.id; P.log('ورود به سیستم', u.u); P.save(); route();
    },
    'login-as': (el) => { P.S.persist.session = +el.dataset.id; P.log('ورود به سیستم', P.me().u); P.save(); route(); },
    logout: () => { P.S.persist.session = null; P.save(); location.hash = '#/'; route(); },
    'proto-reset': () => P.confirm('همه‌ی تغییرات این مرورگر پاک و داده‌ی نمونه دوباره بارگذاری شود؟', P.reset, 'بازنشانی'),
    go: (el) => P.go(el.dataset.h),
  };
  const dispatch = (type, e) => {
    const attr = type === 'act' ? 'data-act' : type === 'change' ? 'data-change' : 'data-input';
    const el = e.target.closest(`[${attr}]`);
    if (!el) return;
    const k = el.getAttribute(attr);
    const fn = (cur && cur[type] && cur[type][k]) || (type === 'act' && GLOBAL[k]);
    if (fn) { if (type === 'act' && el.tagName === 'A') e.preventDefault(); fn(el, e); }
  };
  document.addEventListener('click', (e) => dispatch('act', e));
  document.addEventListener('change', (e) => dispatch('change', e));
  document.addEventListener('input', (e) => dispatch('input', e));
  window.addEventListener('hashchange', () => route());

  P.pages.notfound = { title: 'پیدا نشد', render: () => `<div class="card"><div class="empty">این صفحه وجود ندارد. <a href="#/">بازگشت به پیشخوان</a></div></div>` };
  P.pages.denied = { title: 'دسترسی ندارید', render: () => `<div class="card"><div class="empty">${P.icon('lock', 32)}<p>نقش شما اجازه‌ی دیدن این بخش را ندارد. مدیر کل می‌تواند در «کاربران و نقش‌ها» دسترسی بدهد.</p></div></div>` };

  window.addEventListener('DOMContentLoaded', () => { P.initState(); route(); });
})();
