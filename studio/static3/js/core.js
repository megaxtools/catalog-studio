/* استودیوی کاتالوگ مگا ۳ — پروتوتایپ بازنگری ۲ — هسته: کمک‌تابع‌ها، ذخیره، رابط مشترک */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FAD = '۰۱۲۳۴۵۶۷۸۹';
const faDigits = (s) => String(s ?? '').replace(/[0-9]/g, (d) => FAD[d]);
const fa = (n) => (n == null || n === '' || isNaN(n)) ? '—' : faDigits(Math.round(Number(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '٬'));
const toman = (n) => n == null ? '—' : fa(n) + ' تومان';
const pct = (a, b) => b ? Math.round((a / b) * 100) : 0;
const uid = (p = 'x') => p + '-' + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
const normFa = (s) => String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const fdate = (ts, withTime = true) => {
  try {
    const o = withTime ? { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { year: 'numeric', month: 'short', day: 'numeric' };
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', o).format(new Date(ts));
  } catch (e) { return new Date(ts).toLocaleString(); }
};
const ago = (ts) => {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'همین حالا';
  if (s < 3600) return faDigits(Math.round(s / 60)) + ' دقیقه پیش';
  if (s < 86400) return faDigits(Math.round(s / 3600)) + ' ساعت پیش';
  return faDigits(Math.round(s / 86400)) + ' روز پیش';
};
const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const download = (name, text, type = 'application/json') => {
  let framed = false; try { framed = window.top !== window; } catch (e) { framed = true; }
  if (framed) { const m = modal({ title: 'خروجی: ' + esc(name), size: 'lg', sub: 'در این نمایش، دانلود مستقیم مسدود است؛ متن را کپی کنید. در نسخه‌ی نصب‌شده فایل مستقیم دانلود می‌شود.', body: `<pre class="code" style="max-height:420px;white-space:pre-wrap">${esc(String(text).slice(0, 200000))}</pre>`, foot: [{ label: 'کپی', cls: 'primary', keep: true, on: () => copyText(String(text)) }, { label: 'بستن' }] }); return; }
  try {
    const b = new Blob([text], { type: type + ';charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  } catch (e) { toast('دانلود در این محیط ممکن نشد؛ متن را از پیش‌نمایش کپی کنید.'); }
};
const copyText = (t) => { try { navigator.clipboard.writeText(t); toast('کپی شد.'); } catch (e) { toast('کپی ممکن نشد.'); } };
const toCSV = (rows) => {
  if (!rows.length) return '';
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v) => { v = typeof v === 'object' && v !== null ? JSON.stringify(v) : (v ?? ''); v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return '﻿' + [keys.join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\n');
};

/* ---------- ذخیره‌ی محلی ---------- */
const Store = {
  key: 'mcs3r3:',
  load(n, d) { try { const v = localStorage.getItem(this.key + n); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  save(n, v) { try { localStorage.setItem(this.key + n, JSON.stringify(v)); } catch (e) { /* حافظه‌ی مرورگر در دسترس نیست */ } },
  reset() { try { Object.keys(localStorage).filter((k) => k.startsWith(this.key)).forEach((k) => localStorage.removeItem(k)); } catch (e) { } },
};

class Col {
  constructor(name, seed) { this.name = name; this.seed = seed; this.ov = Store.load('col:' + name, { u: {}, a: [], d: [] }); this.rebuild(); }
  rebuild() {
    this.map = new Map();
    const dead = new Set(this.ov.d);
    for (const r of [...this.seed, ...this.ov.a]) if (!dead.has(r.id)) this.map.set(r.id, this.ov.u[r.id] ? { ...r, ...this.ov.u[r.id] } : r);
  }
  all() { return [...this.map.values()]; }
  get(id) { return this.map.get(id); }
  get size() { return this.map.size; }
  update(id, patch) { this.ov.u[id] = { ...(this.ov.u[id] || {}), ...patch }; this.map.set(id, { ...this.map.get(id), ...patch }); this.persist(); Bus.emit('data', this.name); }
  add(r) { this.ov.a.push(r); this.map.set(r.id, r); this.persist(); Bus.emit('data', this.name); return r; }
  remove(id) { this.ov.d.push(id); this.map.delete(id); this.persist(); Bus.emit('data', this.name); }
  restore(id) { this.ov.d = this.ov.d.filter((x) => x !== id); this.rebuild(); this.persist(); }
  changed(id) { return !!this.ov.u[id]; }
  persist() { Store.save('col:' + this.name, this.ov); }
}

const Bus = {
  h: {},
  on(e, f) { (this.h[e] = this.h[e] || []).push(f); return () => { this.h[e] = this.h[e].filter((x) => x !== f); }; },
  emit(e, d) { (this.h[e] || []).forEach((f) => { try { f(d); } catch (err) { console.warn(err); } }); },
};

/* ---------- آیکون‌ها (خطی، ۲۴×۲۴) ---------- */
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  car: 'M5 17h14M6.5 17v2M17.5 17v2M3 13l2-5.5A2 2 0 0 1 6.9 6h10.2a2 2 0 0 1 1.9 1.5L21 13v4H3zM7 13.5h.01M17 13.5h.01',
  box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.3-.7-.7-2.3z',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S10.5 3 8 4s.5 4 4 4zm0 0s1.5-5 4-4-.5 4-4 4z',
  layers: 'm12 3 9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  graph: 'M6 6m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M18 6m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 18m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8 7.5l2.8 8M16 7.5l-2.8 8M8.5 6h7',
  tree: 'M4 4h6v5H4zM14 15h6v5h-6zM14 4h6v5h-6zM7 9v8.5h7M10 6.5h4',
  tag: 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM7.5 7.5h.01',
  money: 'M3 6h18v12H3zM12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M6 9v.01M18 15v.01',
  upload: 'M12 15V3M7 8l5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
  flow: 'M4 4h6v5H4zM14 15h6v5h-6zM7 9v3a2 2 0 0 0 2 2h8v1',
  shield: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6zM8.5 12l2.5 2.5 4.5-5',
  columns: 'M3 4h18v16H3zM3 9h18M9 9v11M15 9v11',
  image: 'M3 4h18v16H3zM8.5 9.5m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M21 15l-5-5-11 10',
  rocket: 'M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 13l2 2M15 3c3 0 6 3 6 6 0 3-4 7-8 9l-6-6c2-4 6-9 8-9zM15 9m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0',
  users: 'M9 8m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14a6.5 6.5 0 0 1 3 6',
  cpu: 'M6 6h12v12H6zM9 9h6v6H9zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
  key: 'M8 15m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10.8 12.2 20 3M17 6l3 3M14.5 8.5 16.5 10.5',
  plug: 'M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5',
  scroll: 'M8 3h11v15a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-2h11v2a3 3 0 0 0 3 3M8 3a3 3 0 0 0-3 3v10M11 8h5M11 12h5',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  puzzle: 'M9 3h4v2a1.5 1.5 0 0 0 3 0V3h4v6h-2a1.5 1.5 0 0 0 0 3h2v8h-6v-2a1.5 1.5 0 0 0-3 0v2H3v-6h2a1.5 1.5 0 0 0 0-3H3V3h6',
  settings: 'M12 15m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
  help: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01',
  book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v16H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5',
  search: 'M11 11m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M21 21l-5-5',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  cube: 'M12 2 3 7v10l9 5 9-5V7l-9-5zM3 7l9 5 9-5M12 12v10',
  folder: 'M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z',
  eraser: 'M16 3l5 5-11 11H5l-3-3L13 5zM9 19h12',
  crop: 'M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14',
  rotate: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  flip: 'M12 3v18M8 7 3 12l5 5M16 7l5 5-5 5',
  wand: 'M15 4V2M15 10V8M11 6h2M17 6h2M3 21l12-12',
  terminal: 'M4 17l6-6-6-6M12 19h8',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5 5h14l3 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z',
  pin: 'M12 17v5M9 3h6l-1 6 3 4H7l3-4z',
  pause: 'M8 5v14M16 5v14',
  minus: 'M5 12h14',
  chevL: 'M15 6l-6 6 6 6', chevR: 'M9 6l6 6-6 6', chevD: 'M6 9l6 6 6-6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  sparkles: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  play: 'M7 4l13 8-13 8z', pause: 'M7 4h4v16H7zM13 4h4v16h-4z', stop: 'M6 6h12v12H6z',
  refresh: 'M20 11a8 8 0 0 0-14.5-4.5L3 9M3 4v5h5M4 13a8 8 0 0 0 14.5 4.5L21 15M21 20v-5h-5',
  alert: 'M12 3 2 20h20zM12 10v4M12 17h.01',
  info: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 11v5M12 8h.01',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  kanban: 'M4 4h5v16H4zM10.5 4h5v10h-5zM17 4h4v7h-4z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  sun: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  db: 'M12 5m-8 0a8 3 0 1 0 16 0a8 3 0 1 0-16 0M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  globe: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  file: 'M6 2h9l5 5v15H6zM14 2v6h6',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  merge: 'M6 3v6a6 6 0 0 0 6 6h6M6 21V3M15 12l3 3-3 3',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
  clock: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  compare: 'M4 6h7v14H4zM13 4h7v14h-7z',
  drag: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  webhook: 'M10 6a4 4 0 1 1 6 3.5L13 15M8 18a4 4 0 1 1-1.5-7L10 6M16 18H10a4 4 0 1 1 7 3',
  target: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 12h.01',
};
const icon = (n, s = 18, cls = '') => `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n] || ICONS.info}"/></svg>`;

/* ---------- تصویر نمایشی سه‌بعدی (برای پروتوتایپ) ---------- */
const ACCENTS = ['#FF7940', '#FFCF33', '#13DB7A', '#16D4B1', '#49D1FF', '#3884FF', '#3556DB', '#EE2CD1', '#F13070', '#E1143A'];
function clayIcon(seed, mode = 'clay', glyph = 'wrench') {
  const h = hash(seed), acc = ACCENTS[h % ACCENTS.length], id = 'g' + h.toString(36);
  if (mode === 'real') {
    return `<svg viewBox="0 0 100 100"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ECECEF"/></linearGradient></defs><rect width="100" height="100" fill="url(#${id})"/><ellipse cx="50" cy="80" rx="26" ry="5" fill="#000" opacity=".08"/><rect x="33" y="${22 + (h % 8)}" width="34" height="${46 - (h % 8)}" rx="${6 + (h % 10)}" fill="#3A3A41"/><rect x="36" y="${30 + (h % 8)}" width="28" height="14" rx="3" fill="${acc}"/><rect x="39" y="${49 + (h % 6)}" width="22" height="3" rx="1.5" fill="#fff" opacity=".6"/></svg>`;
  }
  if (mode === 'fancy') {
    return `<svg viewBox="0 0 100 100"><defs><radialGradient id="${id}" cx=".3" cy=".25"><stop offset="0" stop-color="${acc}"/><stop offset="1" stop-color="#4F39F6"/></radialGradient></defs><rect width="100" height="100" fill="url(#${id})"/><circle cx="${30 + h % 40}" cy="30" r="18" fill="#fff" opacity=".18"/><circle cx="70" cy="${60 + h % 20}" r="24" fill="#fff" opacity=".12"/><g transform="translate(32 32) scale(1.5)" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[glyph] || ICONS.star}"/></g></svg>`;
  }
  return `<svg viewBox="0 0 100 100"><defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#F4F4F5"/><stop offset="1" stop-color="#DCDCE2"/></radialGradient><radialGradient id="${id}b" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#7B6BFF"/><stop offset="1" stop-color="#3B28D0"/></radialGradient></defs><rect width="100" height="100" fill="#F7F7F9"/><ellipse cx="50" cy="82" rx="30" ry="6" fill="#3A3A41" opacity=".12"/><rect x="20" y="22" width="60" height="58" rx="20" fill="url(#${id})"/><circle cx="50" cy="50" r="19" fill="url(#${id}b)"/><circle cx="${62 + (h % 6)}" cy="${32 + (h % 5)}" r="6" fill="${acc}"/><g transform="translate(41 41) scale(.75)" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[glyph] || ICONS.wrench}"/></g></svg>`;
}

/* ---------- رابط مشترک ---------- */
function bind(root, handlers) {
  if (!root) return;
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !root.contains(el)) return;
    const f = handlers[el.dataset.act];
    if (f) { e.preventDefault(); f(el, e); }
  });
  root.addEventListener('change', (e) => { const el = e.target.closest('[data-ch]'); if (el && handlers[el.dataset.ch]) handlers[el.dataset.ch](el, e); });
  root.addEventListener('input', (e) => { const el = e.target.closest('[data-in]'); if (el && handlers[el.dataset.in]) handlers[el.dataset.in](el, e); });
}

function toast(msg, opt = {}) {
  let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `${icon(opt.icon || 'check', 16)}<span class="grow">${msg}</span>${opt.undo ? '<a>بازگردانی</a>' : ''}`;
  if (opt.undo) t.querySelector('a').onclick = () => { opt.undo(); t.remove(); };
  box.appendChild(t); setTimeout(() => t.remove(), opt.ms || 3600);
}

function modal({ title, body = '', size = '', foot = [], onOpen, sub = '' }) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = `<div class="modal ${size}" role="dialog"><div class="modal-h"><div class="grow"><h3>${title}</h3>${sub ? `<div class="small muted">${sub}</div>` : ''}</div><button class="btn ghost icon sm" data-x>${icon('x')}</button></div><div class="modal-b"></div>${foot.length ? '<div class="modal-f"></div>' : ''}</div>`;
  const b = $('.modal-b', ov); if (typeof body === 'string') b.innerHTML = body; else b.appendChild(body);
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  $('[data-x]', ov).onclick = close;
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  const f = $('.modal-f', ov);
  foot.forEach((x) => { const btn = document.createElement('button'); btn.className = 'btn ' + (x.cls || ''); btn.innerHTML = x.label; btn.onclick = () => { const r = x.on ? x.on({ body: b, close }) : null; if (r !== false && !x.keep) close(); }; f.appendChild(btn); });
  document.body.appendChild(ov);
  if (onOpen) onOpen(b, close);
  return { el: ov, body: b, close };
}

function drawer({ title, body = '', wide = false, sub = '', onOpen, foot = '' }) {
  closeDrawer();
  const ov = document.createElement('div'); ov.className = 'drawer-ov';
  const d = document.createElement('div'); d.className = 'drawer' + (wide ? ' wide' : '');
  d.innerHTML = `<div class="modal-h"><div class="grow"><h3>${title}</h3>${sub ? `<div class="small muted">${sub}</div>` : ''}</div><button class="btn ghost icon sm" data-x>${icon('x')}</button></div><div class="modal-b" style="flex:1;overflow:auto"></div>${foot ? `<div class="modal-f" style="display:flex;gap:8px;flex-wrap:wrap">${foot}</div>` : ''}`;
  const b = $('.modal-b', d); if (typeof body === 'string') b.innerHTML = body; else b.appendChild(body);
  ov.onclick = closeDrawer; $('[data-x]', d).onclick = closeDrawer;
  document.body.append(ov, d);
  if (onOpen) onOpen(b);
  return { el: d, body: b };
}
function closeDrawer() { $$('.drawer,.drawer-ov').forEach((x) => x.remove()); }

function menu(anchor, items) {
  $$('.menu').forEach((m) => m.remove());
  const m = document.createElement('div'); m.className = 'menu';
  items.forEach((it) => {
    if (it === '-') { m.appendChild(document.createElement('hr')); return; }
    if (it.head) { const h = document.createElement('div'); h.className = 'mh'; h.textContent = it.head; m.appendChild(h); return; }
    const b = document.createElement('button'); b.innerHTML = `${it.icon ? icon(it.icon, 16) : ''}<span class="grow">${it.label}</span>${it.hint ? `<span class="tiny faint">${it.hint}</span>` : ''}`;
    if (it.danger) b.style.color = 'var(--err)';
    if (it.disabled) { b.disabled = true; b.style.opacity = .45; }
    b.onclick = () => { m.remove(); it.on && it.on(); };
    m.appendChild(b);
  });
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.top = Math.min(r.bottom + 4, innerHeight - h - 8) + 'px';
  m.style.left = clamp(r.left, 8, innerWidth - w - 8) + 'px';
  setTimeout(() => document.addEventListener('mousedown', function f(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', f); } }), 0);
}

function confirmBox(text, ok = 'تأیید', danger = false) {
  return new Promise((res) => {
    modal({ title: 'تأیید', size: 'sm', body: `<p style="line-height:1.9;margin:0">${text}</p>`, foot: [{ label: ok, cls: danger ? 'primary' : 'primary', on: () => res(true) }, { label: 'انصراف', on: () => res(false) }] });
  });
}
function promptBox(title, label, value = '', ok = 'ذخیره') {
  return new Promise((res) => {
    modal({ title, size: 'sm', body: `<div class="field"><label>${label}</label><input class="inp" id="pb-in" value="${esc(value)}"></div>`, onOpen: (b) => setTimeout(() => $('#pb-in', b).focus(), 30), foot: [{ label: ok, cls: 'primary', on: ({ body }) => res($('#pb-in', body).value.trim()) }, { label: 'انصراف', on: () => res(null) }] });
  });
}

const stageBadge = (st) => { const s = STAGES.find((x) => x.k === st) || STAGES[0]; return `<span class="badge ${s.cls}"><span class="d"></span>${s.n}</span>`; };
const sw = (on, act, extra = '') => `<button class="switch ${on ? 'on' : ''}" data-act="${act}" ${extra} aria-pressed="${on}"></button>`;
const seg = (opts, cur, act) => `<div class="seg">${opts.map(([k, l, ic]) => `<button class="${k === cur ? 'on' : ''}" data-act="${act}" data-v="${k}">${ic ? icon(ic, 14) : ''}${l}</button>`).join('')}</div>`;
const tabsHTML = (opts, cur, act = 'tab') => `<div class="tabs">${opts.map(([k, l, n]) => `<button class="${k === cur ? 'on' : ''}" data-act="${act}" data-v="${k}">${l}${n != null ? ` <span class="n">${fa(n)}</span>` : ''}</button>`).join('')}</div>`;
const emptyBox = (t, sub = '', act = '') => `<div class="empty"><div class="ic">${icon('box', 24)}</div><div class="b">${t}</div>${sub ? `<div class="small mt8">${sub}</div>` : ''}${act ? `<div class="mt12">${act}</div>` : ''}</div>`;
const progress = (p, cls = '') => `<div class="prog ${cls}"><i style="width:${clamp(p, 0, 100)}%"></i></div>`;
const avatar = (u, s = 30) => `<span class="av" style="width:${s}px;height:${s}px;background:${u?.color || '#4F39F6'}">${esc((u?.name || '?')[0])}</span>`;

function pageHead({ crumb = [], title, sub = '', acts = '', help = true }) {
  return `<div class="ph"><div class="grow"><div class="crumb">${crumb.map((c) => Array.isArray(c) ? `<a href="${c[1]}">${c[0]}</a>` : `<span>${c}</span>`).join(icon('chevL', 12))}</div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="acts">${acts}${help ? `<button class="btn icon" data-act="help" title="راهنمای این صفحه">${icon('help')}</button>` : ''}</div></div>`;
}

/* فیلد با دستیار هوش مصنوعی درون خودش (بازگشت قابلیت نسخه‌ی پیشین) */
function aiField(name, label, value, { multi = false, rows = 4, hint = '', ltr = false, ai = true, ctx = '' } = {}) {
  const inner = multi
    ? `<textarea class="inp ${ltr ? 'ltr' : ''}" rows="${rows}" data-f="${name}">${esc(value)}</textarea>`
    : `<input class="inp ${ltr ? 'ltr' : ''}" data-f="${name}" value="${esc(value)}">`;
  return `<div class="field"><label>${label}${hint ? `<span class="faint tiny">${hint}</span>` : ''}</label><div class="inwrap">${inner}${ai ? `<button class="ai-in" data-act="aiField" data-f="${name}" data-ctx="${esc(ctx)}" title="دستیار هوش مصنوعی">${icon('sparkles', 15)}</button>` : ''}</div></div>`;
}

const AI_ACTIONS = [
  ['generate', 'تولید از روی اطلاعات رکورد', 'sparkles'], ['rewrite', 'بازنویسی با لحن مگا کارز', 'refresh'], ['seo', 'بهینه‌سازی برای سئو', 'search'],
  ['shorter', 'کوتاه‌تر', 'chevD'], ['longer', 'کامل‌تر', 'plus'], ['fix', 'اصلاح نگارش (ی، ک، نیم‌فاصله)', 'check'], ['translate', 'ترجمه / اسلاگ انگلیسی', 'globe'], ['custom', 'دستور دلخواه…', 'edit'],
];
function aiSuggest(action, value, ctx = {}) {
  const t = ctx.title || 'این مورد';
  const v = String(value || '').trim();
  switch (action) {
    case 'generate': return ctx.field === 'slug' ? slugify(ctx.en || ctx.title || v) : ctx.field === 'title' ? `${t}` : `${t} در مگا کارز با ${ctx.group ? 'کسب‌وکارهای «' + ctx.group + '»' : 'کسب‌وکارهای معتبر'} نزدیک شما؛ با قیمت شفاف، زمان مشخص و امکان رزرو آنلاین. پیش از مراجعه مشخصات خودرو را ثبت کنید تا خدمت متناسب با همان خودرو پیشنهاد شود.`;
    case 'rewrite': return v ? v.replace(/شعبه/g, 'کسب‌وکار').replace(/\s+/g, ' ').replace(/\.?$/, '') + '؛ با رزرو آنلاین در مگا کارز.' : aiSuggest('generate', v, ctx);
    case 'seo': return ctx.field === 'title' ? `${t} | رزرو آنلاین و قیمت در مگا کارز` : `${t} با قیمت مشخص و رزرو آنلاین. مقایسه‌ی کسب‌وکارهای نزدیک، ثبت خودرو و دریافت خدمت بدون انتظار در مگا کارز.`.slice(0, 155);
    case 'shorter': return (v.split(/[.؛\n]/)[0] || v).trim();
    case 'longer': return v + (v ? ' ' : '') + 'مدت انجام، اقلام شامل و شرایط دریافت خدمت پیش از رزرو در همین صفحه آمده است.';
    case 'fix': return v.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ می /g, ' می‌').replace(/ ها /g, '‌ها ').replace(/\s+/g, ' ').trim();
    case 'translate': return slugify(ctx.en || v.replace(/[^\x00-\x7F]/g, ' ')) || slugify(t);
    default: return v;
  }
}
function openAiField(btn, onApply) {
  const f = btn.dataset.f;
  const input = btn.parentElement.querySelector('[data-f]');
  let ctx = {}; try { ctx = JSON.parse(btn.dataset.ctx || '{}'); } catch (e) { }
  ctx.field = f;
  menu(btn, [{ head: 'دستیار هوش مصنوعی' }, ...AI_ACTIONS.map(([k, l, ic]) => ({
    label: l, icon: ic, on: async () => {
      let instr = '';
      if (k === 'custom') { instr = await promptBox('دستور دلخواه', 'به هوش مصنوعی بگویید با این فیلد چه کند', 'کوتاه‌تر و رسمی‌تر بنویس'); if (!instr) return; }
      const run = Jobs.quick('ai', `تولید «${f}» با هوش مصنوعی`);
      let out = '';
      try { const r = await Sync.api('/api/v3/ui/ai', { body: { action: k, instruction: instr, value: input.value, ctx } }); if (!r.ok) throw new Error(r.error); out = Array.isArray(r.value) ? r.value.join('\n') : String(r.value ?? ''); }
      catch (e) { run.done(); toast(e.message || 'درخواست هوش مصنوعی ناموفق بود.', { icon: 'alert' }); return; }
      {
        run.done();
        modal({
          title: 'پیشنهاد هوش مصنوعی', sub: `قالب: «${f}» • هارنس: لحن مگا کارز • اسکیل: بدون ادعای بی‌منبع`, size: 'lg',
          body: `<div class="grid g2"><div><div class="small muted mb8">مقدار فعلی</div><div class="card card-b" style="min-height:90px;white-space:pre-wrap;line-height:1.9">${esc(input.value) || '<span class="faint">خالی</span>'}</div></div><div><div class="small mb8" style="color:#6D28D9">${icon('sparkles', 14)} پیشنهاد (قابل ویرایش)</div><textarea class="inp" id="ai-out" rows="6">${esc(out)}</textarea></div></div><div class="alert info mt12">${icon('info', 16)}<div>پیشنهاد با «اتصال پیش‌فرض متن» ساخته شد و درخواست در گزارش درخواست‌های هوش مصنوعی ثبت شده است. پیش از جایگزینی بازبینی کنید.</div></div>`,
          foot: [{ label: 'جایگزین کن', cls: 'primary', on: ({ body }) => { input.value = $('#ai-out', body).value; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); input.closest('.field')?.querySelector('label')?.insertAdjacentHTML('beforeend', '<span class="chip ai">AI</span>'); onApply && onApply(f, input.value); } }, { label: 'افزودن به انتها', on: ({ body }) => { input.value = (input.value + ' ' + $('#ai-out', body).value).trim(); input.dispatchEvent(new Event('change', { bubbles: true })); } }, { label: 'انصراف' }],
        });
      }
    },
  }))]);
}

/* جدول ساده با صفحه‌بندی */
function tableHTML(cols, rows, { sel = null, click = false, rowAttr = () => '', empty = 'موردی نیست' } = {}) {
  if (!rows.length) return emptyBox(empty);
  const head = `<tr>${sel ? `<th style="width:34px"><input type="checkbox" class="chk" data-act="selAll" ${rows.length && rows.every((r) => sel.has(r.id)) ? 'checked' : ''}></th>` : ''}${cols.map((c) => `<th style="${c.w ? 'width:' + c.w : ''}" class="${c.num ? 'num' : ''}">${c.label}</th>`).join('')}</tr>`;
  const body = rows.map((r) => `<tr class="${click ? 'click' : ''} ${sel && sel.has(r.id) ? 'sel' : ''}" data-id="${esc(r.id)}" ${rowAttr(r)}>${sel ? `<td data-stop><input type="checkbox" data-act="sel" data-id="${esc(r.id)}" ${sel.has(r.id) ? 'checked' : ''}></td>` : ''}${cols.map((c) => `<td class="${c.num ? 'num' : ''} ${c.cls || ''}">${c.r ? c.r(r) : esc(r[c.k])}</td>`).join('')}</tr>`).join('');
  return `<div class="tbl-wrap"><table class="tbl"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}
function pager(page, total, size, act = 'page') {
  const pages = Math.max(1, Math.ceil(total / size));
  return `<div class="pager"><span>${fa(Math.min(total, page * size + 1))}–${fa(Math.min(total, (page + 1) * size))} از ${fa(total)}</span><span class="grow"></span><button class="btn sm icon" data-act="${act}" data-v="${page - 1}" ${page <= 0 ? 'disabled' : ''}>${icon('chevR', 16)}</button><span>صفحه‌ی ${fa(page + 1)} از ${fa(pages)}</span><button class="btn sm icon" data-act="${act}" data-v="${page + 1}" ${page >= pages - 1 ? 'disabled' : ''}>${icon('chevL', 16)}</button></div>`;
}

/* نمودار میله‌ای افقی ساده */
const barsHTML = (rows, color = 'var(--brand)') => {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return `<div class="bars">${rows.map(([l, v, c]) => `<div class="r"><span class="ellipsis">${l}</span><div class="t"><i style="width:${(v / max) * 100}%;background:${c || color}"></i></div><span class="num small">${fa(v)}</span></div>`).join('')}</div>`;
};
