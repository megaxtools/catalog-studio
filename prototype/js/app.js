/* پوسته‌ی برنامه: ورود، منو، نوار بالا، مسیریاب، جست‌وجوی سراسری، راهنما */
'use strict';
const App = { routes: [], cur: null, unsub: [] };
const route = (re, fn, sec) => App.routes.push({ re, fn, sec });
const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
const P = {}; // صفحه‌ها

function theme(t) { document.documentElement.dataset.theme = t; Store.save('theme', t); }

function boot() {
  theme(Store.load('theme', 'light'));
  buildAll();
  seedJobs();
  const sid = Store.load('session', null);
  const u = sid && DB.users.get(sid);
  if (u) Auth.user = u;
  addEventListener('hashchange', render);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (Auth.user) cmdk(); }
  });
  Bus.on('jobs', () => updateLive());
  render();
}

function seedJobs() {
  const svcNoImg = DB.services.all().filter((s) => !s.images.length);
  Jobs.start({ type: 'scrape', title: 'استخراج «فیلتر روغن» از دیجی‌کالا (صف زمان‌بندی)', total: 120, by: 'صف زمان‌بندی', step: 2, speed: 1.3, log: ['GET /search/category-oil-filter/?page=1 → 200', '۴۰ محصول در صفحه‌ی ۱'], onStep: (i) => i % 10 === 0 ? `صفحه‌ی ${faDigits(Math.floor(i / 40) + 1)}: محصول ${faDigits(i + 1)} — ذخیره در داده‌ی خام` : null });
  Jobs.start({ type: 'ai', title: 'پیشنهاد «نوع گیربکس» با AI — ۴۸ تیپ ایران‌خودرو', total: 48, by: 'جریان کار: تکمیل ویژگی‌های خودرو', speed: 1, onStep: (i) => `تیپ ${faDigits(i + 1)}: پیشنهاد با منبع ثبت شد (تأییدنشده)` });
  if (svcNoImg.length) Jobs.start({
    type: 'image', title: `تولید آیکون سه‌بعدی برای ${faDigits(svcNoImg.length)} خدمت بدون تصویر`, total: svcNoImg.length, by: 'فاطمه خدایی', speed: 2.2,
    onStep: (i) => { const s = svcNoImg[i]; if (!s) return null; DB.services.update(s.id, { images: [{ key: 'clay-' + s.slug + '.png', mode: 'clay', src: 'media', ok: false }] }); return `«${s.title}»: رندر Soft Clay ← در انتظار تأیید طراح`; },
  });
  Jobs.list.push({ id: 'jobdone1', type: 'release', title: 'انتشار r1 (پایه)', total: 1, done: 1, by: 'سیستم', status: 'ok', started: Date.now() - 864e5 * 3, ended: Date.now() - 864e5 * 3 + 9e4, log: ['۱۸۲ خدمت، ۶ پکیج', 'manifest.json ساخته شد'] });
  Jobs.list.push({ id: 'jobdone2', type: 'import', title: 'درون‌ریزی services.json و service-packages.json', total: 251, done: 251, by: 'مدیر سیستم', status: 'ok', started: Date.now() - 864e5 * 3 - 4e5, ended: Date.now() - 864e5 * 3, log: [] });
  Jobs.list.push({ id: 'jobdone3', type: 'ai', title: 'تکمیل توضیحات محصول (AvalAI)', total: 30, done: 11, by: 'زهرا قربانی', status: 'err', started: Date.now() - 4e6, ended: Date.now() - 39e5, log: ['۴۲۹: سهمیه‌ی روزانه تمام شد — کار متوقف شد'] });
}

function render() {
  App.unsub.forEach((f) => f()); App.unsub = [];
  closeDrawer(); $$('.menu').forEach((m) => m.remove()); $$('.overlay').forEach((o) => o.remove());
  const app = $('#app');
  if (!Auth.user) { app.innerHTML = loginHTML(); bindLogin(); return; }
  if (!$('.shell')) app.innerHTML = shellHTML();
  const h = location.hash || '#/';
  let r = null, m = null;
  for (const x of App.routes) { m = h.match(x.re); if (m) { r = x; break; } }
  renderNav();
  const old = $('.content'); const c = old.cloneNode(false); old.replaceWith(c); c.scrollTop = 0;
  if (!r) { c.innerHTML = emptyBox('صفحه پیدا نشد', h); return; }
  if (r.sec && !Auth.can(r.sec, 'view')) { c.innerHTML = `<div class="card">${emptyBox('به این بخش دسترسی ندارید', `نقش «${Auth.role()?.n}» دسترسی «دیدن» این بخش را ندارد. از مدیر کل بخواهید آن را در «کاربران و نقش‌ها» فعال کند.`, '<a class="btn" href="#/">بازگشت به پیشخوان</a>')}</div>`; return; }
  App.cur = r.sec;
  try { r.fn(c, ...m.slice(1)); } catch (e) { console.error(e); c.innerHTML = `<div class="alert err">${icon('alert')}<div>خطا در ساخت صفحه: ${esc(e.message)}</div></div>`; }
  updateLive();
}

function shellHTML() {
  return `<div class="shell"><aside class="side"><div class="brandbox"><div class="logo">M</div><div><b>استودیوی کاتالوگ مگا</b><span>نسخه‌ی ۳ • پروتوتایپ بازنگری ۲</span></div></div><nav class="nav" id="nav"></nav><div class="side-foot" id="sidefoot"></div></aside>
  <div class="main"><div class="proto-band"><b>پروتوتایپ</b><span>داده‌ها از فایل‌های مرجع واقعی‌اند؛ تغییرات فقط در همین مرورگر ذخیره می‌شود. AI، اسکرپ و تولید تصویر شبیه‌سازی شده‌اند.</span><span class="grow"></span><a data-top="reset">بازنشانی داده</a></div>
  <header class="top"><div class="search" data-top="cmdk">${icon('search', 16)}<span>جست‌وجوی خودرو، خدمت، پکیج، محصول یا صفحه…</span><kbd>Ctrl K</kbd></div><span class="grow"></span>
  <button class="btn sm" data-top="live" id="livebtn">${icon('activity', 16)}<span id="livecnt">—</span></button>
  <button class="btn sm icon" data-top="theme" title="تم">${icon('moon', 16)}</button>
  <button class="btn sm icon" data-top="help" title="راهنمای این صفحه">${icon('help', 16)}</button></header>
  <main class="content"></main></div></div>`;
}

function renderNav() {
  const h = location.hash || '#/';
  const counts = { services: DB.services.size, packages: DB.packages.size, products: DB.products.size, vehicles: DB.units.size, review: reviewQueue().length };
  let html = '', pending = null;
  for (const n of NAV) {
    if (n[0] === '@') { pending = n[1]; continue; }
    if (!Auth.can(n[0], 'view')) continue;
    if (pending) { html += `<div class="nav-sec">${pending}</div>`; pending = null; }
    const on = n[3] === '#/' ? (h === '#/' || h === '#' || h === '') : (h === n[3] || h.startsWith(n[3] + '/') || h.startsWith(n[3] + '?'));
    const extra = n[0] === 'activity' ? `<span class="live" id="navlive"></span>` : counts[n[0]] != null ? `<span class="cnt">${fa(counts[n[0]])}</span>` : '';
    html += `<a href="${n[3]}" class="${on ? 'on' : ''}">${icon(n[2], 18)}<span>${n[1]}</span>${extra}</a>`;
  }
  $('#nav').innerHTML = html;
  const u = Auth.user, r = Auth.role();
  $('#sidefoot').innerHTML = `${avatar(u, 34)}<div class="grow"><b class="small">${esc(u.name)}</b><div class="tiny muted">${Auth.viewAs ? `<span class="chip warn">مشاهده با نقش «${esc(r?.n)}»</span>` : esc(r?.n)}</div></div><button class="btn ghost sm icon" data-top="user">${icon('more', 18)}</button>`;
  if (!App.bound) {
    App.bound = true;
    document.body.addEventListener('click', (e) => {
      const t = e.target.closest('[data-top]'); if (!t) return;
      const k = t.dataset.top;
      if (k === 'cmdk') cmdk();
      if (k === 'theme') theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      if (k === 'help') openHelp();
      if (k === 'live') go('#/activity');
      if (k === 'reset') confirmBox('همه‌ی تغییرات این مرورگر پاک و داده‌ی نمونه دوباره بار شود؟', 'بازنشانی').then((ok) => { if (ok) { Store.reset(); location.hash = '#/'; location.reload(); } });
      if (k === 'user') menu(t, [
        ...(Auth.viewAs ? [{ label: 'پایان مشاهده با نقش دیگر', icon: 'eye', on: () => { Auth.viewAs = null; render(); } }, '-'] : []),
        { label: 'تغییر رمز', icon: 'key', on: () => toast('در پروتوتایپ رمز ذخیره نمی‌شود.') },
        { label: document.documentElement.dataset.theme === 'dark' ? 'تم روشن' : 'تم تاریک', icon: 'moon', on: () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark') },
        { label: 'مرکز راهنما', icon: 'book', on: () => go('#/help') }, '-',
        { label: 'خروج', icon: 'logout', danger: true, on: () => { Auth.logout(); $('#app').innerHTML = ''; render(); } },
      ]);
    });
  }
}

function updateLive() {
  const n = Jobs.running().length, el = $('#livecnt');
  if (el) el.innerHTML = n ? `${fa(n)} کار در حال اجرا` : 'بدون کار فعال';
  const b = $('#livebtn'); if (b) b.classList.toggle('soft', n > 0);
  const nl = $('#navlive'); if (nl) nl.style.display = n ? '' : 'none';
}

/* ---------- ورود ---------- */
function loginHTML() {
  const us = DB.users.all().filter((u) => u.on);
  return `<div class="login"><div class="box"><div class="art"><div class="logo" style="background:#fff;color:#4F39F6">M</div><h2>استودیوی کاتالوگ مگا ۳</h2><p>کاتالوگ محصولات، خدمات و پکیج‌های مگا کارز، حول محور خودرو؛ از داده‌ی خام تا انتشار برای پنل ادمین.</p><div class="mt12 small" style="opacity:.9;line-height:2">${fa(DB.units.size)} خودرو • ${fa(DB.services.size)} خدمت • ${fa(DB.packages.size)} پکیج • ${fa(DB.products.size)} محصول</div><div class="grow"></div><p class="tiny">پروتوتایپ بازنگری ۲ — آذر ۱۴۰۵</p></div>
  <div class="frm"><h3 style="margin:0 0 4px">ورود</h3><p class="small muted" style="margin:0 0 18px">با نام کاربری و رمزی که مدیر کل برایتان ساخته است.</p>
  <div class="field"><label>نام کاربری</label><input class="inp ltr" id="lg-un" value="admin"></div><div class="field"><label>رمز عبور</label><input class="inp ltr" type="password" id="lg-pw" value="••••••"></div>
  <button class="btn primary" style="width:100%;justify-content:center" id="lg-go">ورود</button><div class="small muted mt8">پس از ۵ تلاش ناموفق، ورود ۱۵ دقیقه قفل می‌شود. در پروتوتایپ هر رمزی پذیرفته است.</div>
  <div class="section-title">ورود سریع با نقش‌های نمونه</div><div class="quick">${us.map((u) => `<button data-u="${u.id}">${avatar(u)}<div><b class="small">${esc(u.name)}</b><div class="tiny muted">${esc(DB.roles.get(u.role)?.n)}</div></div></button>`).join('')}</div></div></div></div>`;
}
function bindLogin() {
  $('#lg-go').onclick = () => { const u = DB.users.all().find((x) => x.un === $('#lg-un').value.trim() && x.on); if (!u) { toast('نام کاربری پیدا نشد یا غیرفعال است.', { icon: 'alert' }); return; } Auth.login(u); render(); };
  $$('.quick button').forEach((b) => { b.onclick = () => { Auth.login(DB.users.get(b.dataset.u)); render(); }; });
}

/* ---------- جست‌وجوی سراسری ---------- */
function cmdk() {
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = `<div class="cmdk"><input placeholder="نام خودرو، خدمت، پکیج، محصول یا صفحه…" autofocus><div class="res"></div></div>`;
  document.body.appendChild(ov);
  const inp = $('input', ov), res = $('.res', ov); let items = [], cur = 0;
  const close = () => ov.remove();
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  const draw = () => {
    const q = normFa(inp.value); items = [];
    SECTIONS.filter(([k, n]) => Auth.can(k) && (!q || normFa(n).includes(q))).slice(0, q ? 6 : 8).forEach(([k, n, ic, h]) => items.push({ ic, t: n, s: 'صفحه', h }));
    if (q.length > 1) {
      for (const [kk, c] of [['service', DB.services], ['package', DB.packages], ['product', DB.products]]) c.all().filter((r) => normFa(r.title + ' ' + r.slug).includes(q)).slice(0, 5).forEach((r) => items.push({ ic: KINDS[kk].ic, t: r.title, s: KINDS[kk].n + ' • ' + STAGES.find((x) => x.k === r.stage)?.n, h: `#/r/${r.id}` }));
      Veh.search(q, 6).forEach((u) => items.push({ ic: 'car', t: Veh.name(u), s: 'خودرو • ' + Veh.path(u), h: `#/vehicles/u/${u.id}` }));
    }
    cur = 0;
    res.innerHTML = items.map((it, i) => `<div class="it ${i === cur ? 'on' : ''}" data-i="${i}">${icon(it.ic, 18)}<div class="grow"><div>${esc(it.t)}</div><div class="tiny muted">${esc(it.s)}</div></div></div>`).join('') || '<div class="empty">نتیجه‌ای نیست</div>';
  };
  inp.oninput = draw; draw(); setTimeout(() => inp.focus(), 20);
  res.onclick = (e) => { const it = e.target.closest('.it'); if (it) { close(); go(items[+it.dataset.i].h); } };
  inp.onkeydown = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { cur = clamp(cur + (e.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1); $$('.it', res).forEach((x, i) => x.classList.toggle('on', i === cur)); e.preventDefault(); }
    if (e.key === 'Enter' && items[cur]) { close(); go(items[cur].h); }
  };
}

/* ---------- راهنمای هر صفحه ---------- */
function openHelp(key = App.cur) {
  const a = HELP[key] || HELP.dash;
  drawer({ title: a.t, sub: 'راهنمای این صفحه', body: `<div class="help-body">${a.b}</div><div class="sep"></div><a class="btn sm" href="#/help/${key}">${icon('book', 16)} باز کردن در مرکز راهنما</a>` });
}
document.addEventListener('click', (e) => { const h = e.target.closest('[data-act="help"]'); if (h) { e.preventDefault(); e.stopPropagation(); openHelp(); } }, true);

/* ---------- کمک‌تابع‌های کاتالوگ مشترک بین صفحه‌ها ---------- */
function reviewQueue() { return [DB.services, DB.packages, DB.products].flatMap((c) => c.all().filter((r) => r.stage === 'review' || r.stage === 'fix')); }
function catName(id) { const n = id && DB.tax.get(id); return n ? n.n : '<span class="faint">—</span>'; }
function catPath(id) { const n = id && DB.tax.get(id); if (!n) return '—'; const p = DB.tax.get(n.p); return (p && p.k !== 'root' && !['PTREE', 'ROOT'].includes(p.id) ? p.n + ' › ' : '') + n.n; }
function recThumb(r, s = 36) {
  if (Feat.get(r.kind, r.id)) return featImg(r.kind, r.id, s, { label: r.title, ic: KINDS[r.kind]?.ic });
  const img = (r.images || [])[0];
  const glyph = r.kind === 'package' ? 'gift' : r.kind === 'product' ? 'box' : 'wrench';
  return `<span class="thumb" style="width:${s}px;height:${s}px">${img ? clayIcon(r.slug + (img.key || ''), img.mode, glyph) : icon(KINDS[r.kind]?.ic || 'box', 18)}</span>`;
}
const originChip = (o) => { const x = ORIGINS[o?.t] || ORIGINS.manual; return `<span class="chip" title="${esc(o?.name || '')}">${icon(x[1], 12)}${x[0]}</span>`; };

addEventListener('DOMContentLoaded', boot);
