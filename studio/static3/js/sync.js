/* همگام‌سازی با سرور: جانشین ذخیره‌ی مرورگر پروتوتایپ. رابط دقیقاً همان پروتوتایپ است؛ فقط Store حالا وضعیت را روی سرور
   نگه می‌دارد تا همه‌ی کاربران یک داده را ببینند.
   - load هم‌زمان است: وضعیت در window.BOOT (از /v3/boot.js) پیش از ساخت برنامه رسیده است.
   - save تفاوت با آخرین نسخه‌ی همگام را به‌صورت «عملیات» می‌فرستد (رکوردبه‌رکورد)، نه کل مقدار؛ پس ویرایش هم‌زمان دو نفر
     روی دو رکورد هم را پاک نمی‌کند.
   - هر چند ثانیه تغییرات دیگران گرفته و روی مجموعه‌ها اعمال می‌شود. */
'use strict';
const Sync = (() => {
  const B = window.BOOT || { auth: false, kv: {}, seq: 0 };
  const mem = {}, last = {}, dirty = new Set();
  let seq = B.seq || 0, timer = null, inflight = false, failed = 0;
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const LOCAL = /^(theme|session|featSeeded)$/;           // فقط همین مرورگر
  const PER_USER = /^(cview:|vview|dash:|s3d)/;           // مال هر کاربر، روی سرور
  const me = () => (B.me && B.me.id) || null;
  const sk = (n) => (PER_USER.test(n) ? `user:${me()}:${n}` : n);
  for (const [k, v] of Object.entries(B.kv || {})) { mem[k] = v; last[k] = clone(v); }

  function ops(k) {
    const a = last[k], b = mem[k];
    if (k.startsWith('col:')) {
      const A = a || { u: {}, a: [], d: [] }, Bv = b || { u: {}, a: [], d: [] };
      const u = {}; let n = 0;
      for (const [id, p] of Object.entries(Bv.u || {})) if (JSON.stringify(p) !== JSON.stringify((A.u || {})[id])) { u[id] = p; n++; }
      for (const id of Object.keys(A.u || {})) if (!(id in (Bv.u || {}))) { u[id] = null; n++; }
      const am = new Map((A.a || []).map((x) => [x.id, JSON.stringify(x)]));
      const add = (Bv.a || []).filter((x) => am.get(x.id) !== JSON.stringify(x));
      const del = (Bv.d || []).filter((x) => !(A.d || []).includes(x));
      const undel = (A.d || []).filter((x) => !(Bv.d || []).includes(x));
      if (!n && !add.length && !del.length && !undel.length) return [];
      return [{ k, op: 'col', u, a: add, d: del, undel }];
    }
    if (Array.isArray(b) && b.every((x) => x && typeof x === 'object' && 'id' in x)) {
      const have = new Set((a || []).map((x) => x && x.id));
      const fresh = b.filter((x) => !have.has(x.id));
      if (!fresh.length && (a || []).length <= b.length) return [];
      if (fresh.length) return [{ k, op: 'prepend', v: fresh, cap: Math.max(b.length, 50) }];
      return [{ k, op: 'set', v: b }];
    }
    if (b && typeof b === 'object' && !Array.isArray(b) && a && typeof a === 'object' && !Array.isArray(a)) {
      const v = {}; let n = 0;
      for (const [kk, x] of Object.entries(b)) if (JSON.stringify(x) !== JSON.stringify(a[kk])) { v[kk] = x; n++; }
      for (const kk of Object.keys(a)) if (!(kk in b)) { v[kk] = null; n++; }
      return n ? [{ k, op: 'merge', v }] : [];
    }
    return JSON.stringify(a) === JSON.stringify(b) ? [] : [{ k, op: 'set', v: b }];
  }

  async function flush() {
    timer = null;
    if (!B.auth || inflight || !dirty.size) return;
    const keys = [...dirty]; dirty.clear();
    const all = [], snap = {};
    for (const k of keys) { snap[k] = clone(mem[k]); all.push(...ops(k)); }
    if (!all.length) return;
    inflight = true;
    try {
      const r = await fetch('/api/v3/ui/ops', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Studio-Client': 'ui' }, body: JSON.stringify({ ops: all }) });
      if (r.status === 401 || r.status === 403) { location.reload(); return; }
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
      for (const k of keys) last[k] = snap[k];
      failed = 0;
    } catch (e) {
      keys.forEach((k) => dirty.add(k)); failed++;
      if (failed === 1 || failed % 10 === 0) try { toast('ذخیره روی سرور ممکن نشد؛ دوباره تلاش می‌شود. ' + (e.message || ''), { icon: 'alert' }); } catch (x) { /* */ }
    } finally { inflight = false; if (dirty.size) schedule(failed ? 3000 : 300); }
  }
  const schedule = (ms = 300) => { if (!timer) timer = setTimeout(flush, ms); };

  function applyRemote(kv) {
    const cols = [];
    for (const [k, v] of Object.entries(kv)) {
      if (dirty.has(k)) continue; // تغییر محلی هنوز نرفته؛ پس از ارسال، نسخه‌ی ادغام‌شده می‌رسد
      mem[k] = v; last[k] = clone(v);
      if (k.startsWith('col:')) cols.push(k.slice(4));
      if (k === 'revs' && typeof Rev !== 'undefined') Rev.list = clone(v);
      if (k === 'logs' && typeof Log !== 'undefined') Log.list = clone(v);
      if (k === 'catsnap' && typeof CAT !== 'undefined') for (const [id, s] of Object.entries(v || {})) CAT.set(id, s);
    }
    for (const n of cols) { const c = typeof DB !== 'undefined' && DB[n]; if (c && c.ov) { c.ov = clone(mem['col:' + n]); c.rebuild(); if (['brands', 'models', 'units'].includes(n)) Veh.index(); Bus.emit('data', n); } }
    // مرحله‌ها جدا ذخیره می‌شوند؛ پس از بازسازی مجموعه‌ها دوباره روی رکوردها گذاشته شوند
    if (('stages' in kv || cols.some((n) => ['services', 'packages', 'products'].includes(n))) && typeof DB !== 'undefined' && DB.services)
      for (const [id, s] of Object.entries(mem.stages || {})) { const c = colOf(id); const r = c && c.get(id); if (r) { r.stage = s.stage; r.rel = s.rel; r.dirty = s.dirty; } }
    return cols.length || Object.keys(kv).length;
  }

  async function poll() {
    if (!B.auth || document.hidden) return;
    try {
      const r = await fetch('/api/v3/ui/changes?since=' + seq, { headers: { 'X-Studio-Client': 'ui' } });
      if (r.status === 401) { location.reload(); return; }
      const res = await r.json();
      const keys = Object.keys(res.kv || {});
      seq = res.seq;
      if (!keys.length) return;
      if (keys.includes('datapack')) { location.reload(); return; } // داده‌ی پایه با بسته‌ی داده جایگزین شد
      applyRemote(res.kv);
      const busy = document.querySelector('.overlay, .drawer, .modal') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if (!busy && typeof render === 'function') render();
    } catch (e) { /* شبکه */ }
  }
  setInterval(poll, 4000);
  addEventListener('beforeunload', () => { if (dirty.size) flush(); });

  // جانشین Store پروتوتایپ (همان رابط load/save)
  Store.load = function (n, d) {
    if (LOCAL.test(n)) { try { const v = localStorage.getItem(this.key + n); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    const k = sk(n);
    return k in mem ? clone(mem[k]) : d;
  };
  Store.save = function (n, v) {
    if (LOCAL.test(n)) { try { localStorage.setItem(this.key + n, JSON.stringify(v)); } catch (e) { /* */ } return; }
    const k = sk(n);
    mem[k] = clone(v);
    if (B.auth) { dirty.add(k); schedule(); }
  };
  Store.reset = function () { /* داده روی سرور است و با «بازنشانی» پاک نمی‌شود */ };

  return {
    boot: B, flush, poll, me: () => B.me, pending: () => [...dirty], seq: () => seq,
    async login(un, pw) {
      const r = await fetch('/api/v3/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Studio-Client': 'ui' }, body: JSON.stringify({ un, pw }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'ورود ناموفق بود.');
      return j.me;
    },
    async logout() { await flush(); await fetch('/api/v3/auth/logout', { method: 'POST', headers: { 'X-Studio-Client': 'ui' } }); },
    async api(path, opts = {}) {
      const r = await fetch(path, { method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', 'X-Studio-Client': 'ui' }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
      const ct = r.headers.get('content-type') || '';
      const j = ct.includes('json') ? await r.json() : await r.text();
      if (!r.ok) throw new Error((j && j.error) || 'خطای ' + r.status);
      return j;
    },
  };
})();

/* کار واقعی پس‌زمینه در مرکز فعالیت‌ها: هر مورد با یک درخواست واقعی؛ با اولین خطای قطعی (مثلاً نبودن اتصال AI) می‌ایستد. */
function aiRun(title, items, fn, onDone) {
  const j = Jobs.start({ type: 'ai', title, total: Math.max(1, items.length), speed: 0 });
  (async () => {
    let errs = 0;
    for (let i = 0; i < items.length; i++) {
      if (j.status === 'stop' || j.status === 'cancel') break;
      while (j.status === 'pause') await new Promise((r) => setTimeout(r, 500));
      try { const m = await fn(items[i], i); if (m) j.log.push(m); errs = 0; }
      catch (e) {
        errs++; j.log.push('خطا: ' + (e.message || e));
        if (/اتصال|401|402|403|404|سهمیه|quota/i.test(e.message || '') || errs >= 3) { j.status = 'err'; j.err = e.message; toast(e.message, { icon: 'alert' }); break; }
      }
      j.done = i + 1; Bus.emit('jobs');
    }
    if (j.status === 'run') j.status = 'ok';
    j.ended = Date.now(); Bus.emit('jobs'); onDone && onDone();
  })();
  return j;
}

/* کاری که در این رابط هنوز به سرویس وصل نشده: به‌جای نتیجه‌ی نمایشی، پیام روشن و راه جایگزین (رابط نسخه‌ی پیشین). */
function notReady(what, legacy) {
  modal({ title: what, size: 'sm', body: `<div class="small" style="line-height:2">«${esc(what)}» در این نسخه هنوز در این رابط به سرویس وصل نشده است و نتیجه‌ی ساختگی نمی‌سازد.${legacy ? ` همین کار در رابط نسخه‌ی پیشین کامل انجام می‌شود.` : ''}</div>`,
    foot: [...(legacy ? [{ label: 'باز کردن در رابط پیشین', cls: 'primary', on: () => window.open('/legacy' + legacy, '_blank') }] : []), { label: 'بستن' }] });
}
