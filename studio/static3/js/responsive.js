/* منوی کشویی موبایل (نسخه‌ی ۳.۸) — مشترک استودیو و پروتوتایپ. دکمه‌ی منو را به نوار بالا می‌افزاید و با رفتن به صفحه‌ی دیگر منو را می‌بندد. */
'use strict';
(() => {
  const burger = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  const close = () => document.body.classList.remove('nav-open');
  const ensure = () => {
    const top = document.querySelector('.shell .top');
    if (top && !top.querySelector('.nav-burger')) {
      const b = document.createElement('button');
      b.className = 'btn sm icon nav-burger'; b.type = 'button'; b.title = 'منو'; b.setAttribute('aria-label', 'منو'); b.innerHTML = burger;
      b.addEventListener('click', (e) => { e.stopPropagation(); document.body.classList.toggle('nav-open'); });
      top.insertBefore(b, top.firstChild);
    }
    if (document.querySelector('.shell') && !document.querySelector('.nav-scrim')) {
      const s = document.createElement('div'); s.className = 'nav-scrim'; s.addEventListener('click', close); document.body.appendChild(s);
    }
  };
  new MutationObserver(ensure).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('hashchange', close);
  document.addEventListener('click', (e) => { if (e.target.closest('.side .nav a')) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  ensure();
})();
