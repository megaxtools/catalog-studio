/* رابط موبایل (نسخه‌ی ۳.۸) — مشترک استودیو و پروتوتایپ (همین فایل در prototype/js هم هست).
   ۱) دکمه‌ی منو در نوار بالا و منوی کناری کشویی؛
   ۲) نوار پایین موبایل: پیشخوان، خودروها، کاتالوگ (محصولات، خدمات، پکیج‌ها)، صف بازبینی و «بیشتر» (همه‌ی بخش‌ها)؛
      هر دکمه فقط وقتی دیده می‌شود که نقش کاربر به آن بخش دسترسی داشته باشد؛
   ۳) جدول‌ها در صفحه‌ی باریک به کارت تبدیل می‌شوند (برچسب هر خانه از سرستون). */
'use strict';
(() => {
  const SVG = (d, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const ic = (n, d, s) => (typeof icon === 'function' ? icon(n, s || 22) : SVG(d, s));
  const MENU = 'M4 6h16M4 12h16M4 18h16';
  const can = (sec) => { try { return typeof Auth === 'undefined' || !Auth.can || Auth.can(sec, 'view'); } catch (e) { return true; } };
  const hash = () => location.hash || '#/';
  const close = () => document.body.classList.remove('nav-open');
  const closeSheet = () => { const s = document.querySelector('.bnav-sheet'); if (s) s.remove(); document.querySelectorAll('.bnav a.open').forEach((a) => a.classList.remove('open')); };
  const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

  // بخش‌های کاتالوگ در برگه‌ی «کاتالوگ» نوار پایین
  const CATS = [['products', 'محصولات', 'box', '#/c/product'], ['services', 'خدمات', 'wrench', '#/c/service'], ['packages', 'پکیج‌ها', 'gift', '#/c/package'], ['taxonomy', 'دسته‌بندی‌ها', 'tree', '#/taxonomy']];
  const ITEMS = () => [
    { k: 'dash', n: 'پیشخوان', i: 'home', href: '#/', on: (h) => h === '#/' || h === '#' },
    { k: 'vehicles', n: 'خودروها', i: 'car', href: '#/vehicles', on: (h) => /^#\/(vehicles|vehicle-attrs|vsets|v\/)/.test(h) },
    { k: 'catalog', n: 'کاتالوگ', i: 'layers', sheet: true, on: (h) => /^#\/(c\/|p\/|taxonomy)/.test(h), show: () => CATS.some((c) => can(c[0])) },
    { k: 'review', n: 'صف بازبینی', i: 'check', href: '#/review', on: (h) => h.startsWith('#/review'), badge: () => { try { return typeof reviewQueue === 'function' ? reviewQueue().length : 0; } catch (e) { return 0; } } },
    { k: 'more', n: 'بیشتر', i: 'menu', more: true, on: () => false, show: () => true },
  ];

  const renderBnav = () => {
    const shell = document.querySelector('.shell');
    if (!shell) return;
    let bar = shell.querySelector(':scope > .bnav');
    if (!bar) {
      bar = document.createElement('nav'); bar.className = 'bnav'; bar.setAttribute('aria-label', 'ناوبری پایین');
      bar.addEventListener('click', (e) => {
        const a = e.target.closest('a'); if (!a) return;
        if (a.dataset.k === 'more') { e.preventDefault(); closeSheet(); document.body.classList.toggle('nav-open'); return; }
        if (a.dataset.k === 'catalog') { e.preventDefault(); e.stopPropagation(); close(); if (document.querySelector('.bnav-sheet')) closeSheet(); else openSheet(a); return; }
        closeSheet(); close();
      });
      shell.appendChild(bar);
    }
    const h = hash();
    const html = ITEMS().filter((it) => (it.show ? it.show() : can(it.k))).map((it) => {
      const b = it.badge ? it.badge() : 0;
      return `<a href="${it.href || '#'}" data-k="${it.k}" class="${it.on(h) ? 'on' : ''}" ${it.on(h) ? 'aria-current="page"' : ''}><span class="bi">${it.i === 'menu' ? SVG(MENU) : ic(it.i)}${b ? `<span class="bb">${fa(b > 99 ? '99+' : b)}</span>` : ''}</span><span class="bl">${it.n}</span></a>`;
    }).join('');
    if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; }
  };

  const openSheet = (a) => {
    closeSheet(); a.classList.add('open');
    const s = document.createElement('div'); s.className = 'bnav-sheet';
    const h = hash();
    s.innerHTML = `<div class="bs-h">کاتالوگ</div>` + CATS.filter((c) => can(c[0])).map((c) => `<a href="${c[3]}" class="${h === c[3] || h.startsWith(c[3] + '/') || (c[0] === 'products' && h.startsWith('#/p/')) ? 'on' : ''}">${ic(c[2], '', 20)}<span>${c[1]}</span></a>`).join('');
    s.addEventListener('click', (e) => { if (e.target.closest('a')) closeSheet(); });
    document.body.appendChild(s);
  };

  // جدول‌ها: برچسب هر خانه از سرستون (برای نمای کارتی در صفحه‌ی باریک)
  const labelTables = () => {
    document.querySelectorAll('.main table.tbl:not([data-rl])').forEach((t) => {
      t.dataset.rl = '1';
      if (t.querySelector('tbody input:not([type=checkbox]), tbody select, tbody textarea') || t.closest('[data-nocards]')) return;
      const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      if (!heads.length) return;
      t.classList.add('tcard');
      t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (heads[i] && !td.hasAttribute('data-l')) td.setAttribute('data-l', heads[i]); }));
    });
  };

  const ensure = () => {
    const top = document.querySelector('.shell .top');
    if (top && !top.querySelector('.nav-burger')) {
      const b = document.createElement('button');
      b.className = 'btn sm icon nav-burger'; b.type = 'button'; b.title = 'منو'; b.setAttribute('aria-label', 'منو'); b.innerHTML = SVG(MENU, 18);
      b.addEventListener('click', (e) => { e.stopPropagation(); closeSheet(); document.body.classList.toggle('nav-open'); });
      top.insertBefore(b, top.firstChild);
    }
    if (document.querySelector('.shell') && !document.querySelector('.nav-scrim')) {
      const s = document.createElement('div'); s.className = 'nav-scrim'; s.addEventListener('click', close); document.body.appendChild(s);
    }
    renderBnav();
    labelTables();
  };
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; ensure(); }); };
  new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('hashchange', () => { close(); closeSheet(); later(); });
  document.addEventListener('click', (e) => { if (e.target.closest('.side .nav a')) close(); if (!e.target.closest('.bnav-sheet, .bnav')) closeSheet(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); closeSheet(); } });
  ensure();
})();
