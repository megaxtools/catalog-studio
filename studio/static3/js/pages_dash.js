/* پیشخوان شخصی‌سازی‌پذیر و زنده، مرکز فعالیت‌ها، صف بازبینی */
'use strict';
const WIDGETS = {
  kpis: { n: 'نمای کلی', d: 'تعداد خودرو، محصول، خدمت و پکیج', s: 3, ic: 'grid' },
  live: { n: 'فعالیت زنده', d: 'کارهای در حال اجرا با پیشرفت لحظه‌ای', s: 2, ic: 'activity' },
  health: { n: 'سلامت سیستم', d: 'سرویس‌ها، صف، دیسک، پشتیبان', s: 1, ic: 'bolt' },
  pipeline: { n: 'قیف کاتالوگ', d: 'توزیع مراحل هر بخش از خام تا کاتالوگ', s: 2, ic: 'layers' },
  myqueue: { n: 'صف من', d: 'رکوردهایی که منتظر نقش شما هستند', s: 1, ic: 'check' },
  vquality: { n: 'کیفیت خودروها', d: 'کامل بودن طبقه‌ها و ویژگی‌ها', s: 1, ic: 'car' },
  aicost: { n: 'هزینه‌ی هوش مصنوعی', d: 'مصرف هر اتصال در برابر سقف', s: 1, ic: 'sparkles' },
  workflows: { n: 'جریان‌های کار', d: 'روشن‌ها و نتیجه‌ی آخرین اجرا', s: 1, ic: 'flow' },
  release: { n: 'آخرین انتشار', d: 'شماره، تاریخ و تغییرات در انتظار', s: 1, ic: 'rocket' },
  recent: { n: 'رویدادهای اخیر', d: 'گزارش تغییرات کاربران، ایجنت‌ها و سیستم', s: 2, ic: 'scroll' },
  shortcuts: { n: 'میان‌برها', d: 'کارهای پرتکرار', s: 1, ic: 'bolt' },
};
const DEFAULT_DASH = { admin: ['kpis', 'live', 'health', 'pipeline', 'myqueue', 'vquality', 'aicost', 'release', 'recent', 'workflows', 'shortcuts'], editor: ['kpis', 'myqueue', 'pipeline', 'live', 'shortcuts'], reviewer: ['myqueue', 'pipeline', 'live', 'recent'], vdata: ['vquality', 'live', 'recent'], pricing: ['kpis', 'live'], designer: ['live', 'kpis', 'shortcuts'] };

route(/^#\/?$/, (c) => P.dash(c), 'dash');
P.dash = (c) => {
  const key = 'dash:' + Auth.user.id;
  let layout = Store.load(key, null) || (DEFAULT_DASH[Auth.user.role] || DEFAULT_DASH.admin).map((id) => ({ id, s: WIDGETS[id].s }));
  let editing = false;
  const save = () => Store.save(key, layout);
  const draw = () => {
    c.innerHTML = pageHead({ crumb: ['پیشخوان'], title: `سلام ${esc(Auth.user.name)}`, sub: 'نمای زنده‌ی استودیو؛ ویجت‌ها را با «شخصی‌سازی» اضافه، حذف، جابه‌جا یا بزرگ و کوچک کنید.', acts: editing ? `<button class="btn" data-act="add">${icon('plus', 16)} افزودن ویجت</button><button class="btn" data-act="resetDash">پیش‌فرض نقش</button><button class="btn primary" data-act="edit">${icon('check', 16)} پایان شخصی‌سازی</button>` : `<button class="btn" data-act="edit">${icon('grid', 16)} شخصی‌سازی</button>` })
      + `<div class="wgrid" id="wgrid">${layout.map((w, i) => `<div class="w s${w.s} ${editing ? 'editing' : ''}" data-i="${i}" draggable="${editing}"><div class="w-ctl"><button class="btn xs icon" data-act="size" data-i="${i}" title="اندازه">${icon('columns', 14)}</button><button class="btn xs icon" data-act="rm" data-i="${i}" title="حذف">${icon('x', 14)}</button><span class="btn xs icon" title="کشیدن">${icon('drag', 14)}</span></div><div id="w-${w.id}">${widget(w.id)}</div></div>`).join('')}</div>`;
    if (editing) dnd();
  };
  const dnd = () => {
    let from = null;
    $$('.w', c).forEach((el) => {
      el.ondragstart = () => { from = +el.dataset.i; el.classList.add('drag'); };
      el.ondragend = () => el.classList.remove('drag');
      el.ondragover = (e) => e.preventDefault();
      el.ondrop = (e) => { e.preventDefault(); const to = +el.dataset.i; if (from == null || from === to) return; const [x] = layout.splice(from, 1); layout.splice(to, 0, x); save(); draw(); };
    });
  };
  bind(c, {
    edit: () => { editing = !editing; draw(); },
    rm: (el) => { layout.splice(+el.dataset.i, 1); save(); draw(); },
    size: (el) => { const w = layout[+el.dataset.i]; w.s = w.s >= 3 ? 1 : w.s + 1; save(); draw(); },
    resetDash: () => { layout = (DEFAULT_DASH[Auth.user.role] || DEFAULT_DASH.admin).map((id) => ({ id, s: WIDGETS[id].s })); save(); draw(); },
    add: () => {
      const have = new Set(layout.map((w) => w.id));
      const m = modal({ title: 'کتابخانه‌ی ویجت‌ها', size: 'lg', body: `<div class="grid g3">${Object.entries(WIDGETS).map(([id, w]) => `<div class="card card-b"><div class="row">${icon(w.ic, 18)}<b>${w.n}</b></div><p class="small muted">${w.d}</p><button class="btn sm ${have.has(id) ? '' : 'primary'}" data-w="${id}" ${have.has(id) ? 'disabled' : ''}>${have.has(id) ? 'در پیشخوان هست' : 'افزودن'}</button></div>`).join('')}</div>` });
      $$('[data-w]', m.body).forEach((b) => { b.onclick = () => { layout.push({ id: b.dataset.w, s: WIDGETS[b.dataset.w].s }); save(); m.close(); draw(); }; });
    },
    stagego: (el) => go(KINDS[el.dataset.k].route + '?stage=' + el.dataset.s),
  });
  draw();
  App.unsub.push(Bus.on('jobs', () => { const el = $('#w-live'); if (el) el.innerHTML = widget('live'); const h = $('#w-health'); if (h) h.innerHTML = widget('health'); }));
  App.unsub.push(Bus.on('log', () => { const el = $('#w-recent'); if (el) el.innerHTML = widget('recent'); }));
};

function jobRow(j, full = false) {
  const t = JOB_TYPES[j.type] || JOB_TYPES.flow, p = pct(j.done, j.total);
  const st = j.status === 'run' ? `<span class="chip info">${fa(p)}٪</span>` : j.status === 'pause' ? '<span class="chip warn">متوقف</span>' : j.status === 'ok' ? '<span class="chip ok">تمام شد</span>' : j.status === 'cancel' ? '<span class="chip">لغو شد</span>' : '<span class="chip err">خطا</span>';
  return `<div class="job"><div class="ic" style="background:${t[2]}1f;color:${t[2]}">${icon(t[1], 17)}</div><div class="grow"><div class="row between"><b class="small">${esc(j.title)}</b>${st}</div><div class="tiny muted">${t[0]} • ${esc(j.by)} • ${ago(j.started)}${j.total > 1 ? ` • ${fa(j.done)} از ${fa(j.total)}` : ''}</div>${j.status === 'run' || j.status === 'pause' ? `<div class="mt8">${progress(p, j.status === 'pause' ? 'warn' : '')}</div>` : ''}${full ? '' : (j.log.length && j.status === 'run' ? `<div class="tiny faint mt8 ellipsis">› ${esc(j.log[j.log.length - 1])}</div>` : '')}</div></div>`;
}

function widget(id) {
  const card = (title, body, acts = '', ic = WIDGETS[id]?.ic) => `<div class="card"><div class="card-h">${icon(ic, 17)}<h3>${title}</h3><div class="acts">${acts}</div></div>${body}</div>`;
  switch (id) {
    case 'kpis': {
      const k = (ic, col, n, l, sub, h) => `<a class="card kpi" href="${h}" style="color:inherit"><div class="ic" style="background:${col}1a;color:${col}">${icon(ic, 22)}</div><div><b>${fa(n)}</b><span>${l}</span><div class="tiny faint">${sub}</div></div></a>`;
      const att = DB.units.all().filter((u) => Veh.attr(u, 'transmission')).length;
      return `<div class="grid g4">${k('car', '#16D4B1', DB.units.size, 'خودرو', `${fa(DB.brands.size)} برند • ${fa(DB.models.size)} مدل • گیربکس ثبت‌شده: ${fa(att)}`, '#/vehicles')}${k('box', '#FF7940', DB.products.size, 'محصول', `${fa(DB.products.all().filter((r) => r.stage === 'raw').length)} هنوز خام`, '#/c/product')}${k('wrench', '#4F39F6', DB.services.size, 'خدمت', `${fa(DB.services.all().filter((r) => r.stage === 'live').length)} در کاتالوگ`, '#/c/service')}${k('gift', '#EE2CD1', DB.packages.size, 'پکیج', `${fa(DB.packages.all().filter((r) => r.stage === 'ready').length)} آماده‌ی انتشار`, '#/c/package')}</div>`;
    }
    case 'live': {
      const run = Jobs.running(), done = Jobs.list.filter((j) => !['run', 'pause'].includes(j.status)).slice(0, 3);
      return card('فعالیت زنده', `<div class="feed">${run.map((j) => jobRow(j)).join('') || '<div class="empty small">کاری در حال اجرا نیست</div>'}${done.length ? `<div class="tiny muted" style="padding:8px 16px;background:var(--panel-2)">اخیراً تمام‌شده</div>${done.map((j) => jobRow(j)).join('')}` : ''}</div>`, `<span class="chip ${run.length ? 'ok' : ''}">${run.length ? '<span class="dot" style="background:var(--ok)"></span> زنده' : 'آرام'}</span><a class="btn sm ghost" href="#/activity">همه</a>`);
    }
    case 'health': {
      const SY = Sync.boot.sys || {}, bad = (SY.modules || []).filter((m) => m.health === 'err');
      const rows = [['پایگاه داده', 'ok', `${SY.db?.engine || 'SQLite'} • ${fa(Math.round((SY.db?.size || 0) / 1048576))} مگابایت`], ['کارهای در حال اجرا', 'ok', `${fa(Jobs.running().length)} کار فعال`], ['ماژول‌ها', bad.length ? 'warn' : 'ok', bad.length ? `${fa(bad.length)} ماژول خطا دارد` : `${fa((SY.modules || []).filter((m) => m.on).length)} ماژول روشن`], ['هوش مصنوعی', SY.ai?.configured ? 'ok' : 'warn', SY.ai?.configured ? esc(SY.ai.name) : 'اتصالی تعریف نشده'], ['MCP', 'ok', `${fa(SY.mcp_tools || 0)} ابزار`], ['فضای دیسک', (SY.disk_free ?? 100) < 10 ? 'warn' : 'ok', SY.disk_free != null ? `${fa(SY.disk_free)}٪ آزاد` : '—'], ['آخرین پشتیبان', DB.backups.length ? 'ok' : 'warn', DB.backups.length ? ago(DB.backups[0].ts) : 'هنوز پشتیبانی نیست']];
      return card('سلامت سیستم', `<div class="card-b" style="padding-top:6px;padding-bottom:6px">${rows.map(([n, s, d]) => `<div class="row" style="padding:7px 0;border-bottom:1px solid var(--line)"><span class="dot" style="background:var(--${s === 'ok' ? 'ok' : 'warn'})"></span><span class="small grow">${n}</span><span class="tiny muted">${d}</span></div>`).join('')}</div>`, '<a class="btn sm ghost" href="#/modules">ماژول‌ها</a>');
    }
    case 'pipeline': {
      const row = (k) => { const all = DB[KINDS[k].col].all(); return `<div class="mb12"><div class="row between small mb8"><b>${icon(KINDS[k].ic, 15)} ${KINDS[k].p}</b><span class="muted">${fa(all.length)}</span></div><div class="stack">${STAGES.map((s) => { const n = all.filter((r) => r.stage === s.k).length; return n ? `<i style="width:${(n / all.length) * 100}%;background:${s.c}" title="${s.n}: ${fa(n)}"></i>` : ''; }).join('')}</div><div class="row wrap gap4 mt8">${STAGES.map((s) => { const n = all.filter((r) => r.stage === s.k).length; return `<button class="chip" style="border:0;cursor:pointer" data-act="stagego" data-k="${k}" data-s="${s.k}"><span class="dot" style="background:${s.c}"></span>${s.n} ${fa(n)}</button>`; }).join('')}</div></div>`; };
      return card('قیف کاتالوگ', `<div class="card-b">${row('product')}${row('service')}${row('package')}</div>`, '<span class="sub">از داده‌ی خام تا کاتالوگ</span>');
    }
    case 'myqueue': {
      const q = reviewQueue().slice(0, 6);
      return card('صف من', `<div>${q.map((r) => `<a class="job" href="#/r/${r.id}" style="color:inherit">${recThumb(r, 30)}<div class="grow"><div class="small b ellipsis">${esc(r.title)}</div><div class="tiny muted">${KINDS[r.kind].n} • امتیاز ${fa(Eval.run(r).score)}</div></div>${stageBadge(r.stage)}</a>`).join('') || '<div class="empty small">صف خالی است</div>'}</div>`, `<a class="btn sm ghost" href="#/review">${fa(reviewQueue().length)} مورد</a>`);
    }
    case 'vquality': {
      const us = DB.units.all(), full = us.filter((u) => DB.dims.all().every((d) => Veh.dimVal(u, d.id))).length, attr = us.filter((u) => DB.attrdefs.all().some((a) => Veh.attr(u, a.id))).length;
      return card('کیفیت خودروها', `<div class="card-b"><div class="row between small"><span>طبقه‌بندی کامل (۶ طبقه)</span><b>${fa(full)} از ${fa(us.length)}</b></div><div class="mt8 mb12">${progress(pct(full, us.length), 'ok')}</div><div class="row between small"><span>دست‌کم یک ویژگی فنی</span><b>${fa(attr)} از ${fa(us.length)}</b></div><div class="mt8 mb12">${progress(pct(attr, us.length), 'err')}</div><div class="alert warn small">${icon('alert', 16)}<div>ویژگی‌های فنی در فایل منبع نیستند؛ خدمات وابسته (گیربکس، سوخت) تا تکمیل آن‌ها به خودرویی وصل نمی‌شوند.</div></div></div>`, '<a class="btn sm ghost" href="#/vehicles?q=missing">رفتن</a>');
    }
    case 'aicost': return card('مصرف هوش مصنوعی', `<div class="card-b">${DB.aiconns.size ? '' : '<div class="small muted">هنوز اتصالی تعریف نشده است.</div>'}${DB.aiconns.all().map((a) => `<div class="mb12"><div class="row between small"><span>${esc(a.n)}</span><span class="muted">${fa(a.calls || 0)} درخواست، ${fa(a.tokens || 0)} توکن</span></div></div>`).join('')}</div>`, '<a class="btn sm ghost" href="#/ai">تنظیم</a>');
    case 'workflows': return card('جریان‌های کار', `<div>${DB.workflows.all().map((w) => `<a class="job" href="#/workflows/${w.id}" style="color:inherit"><span class="dot mt8" style="background:${w.on ? 'var(--ok)' : 'var(--faint)'}"></span><div class="grow"><div class="small b">${esc(w.n)}</div><div class="tiny muted">${w.last ? `آخرین اجرا ${ago(w.last.ts)} • ${fa(w.last.ok)} موفق${w.last.fail ? '، ' + fa(w.last.fail) + ' خطا' : ''}` : 'هنوز اجرا نشده'}</div></div></a>`).join('')}</div>`);
    case 'release': { const r = DB.releases.all().slice(-1)[0]; const pend = [DB.services, DB.packages, DB.products].reduce((s, c) => s + c.all().filter((x) => x.stage === 'ready').length, 0); return card('آخرین انتشار', `<div class="card-b"><b>${esc(r.n)}</b><div class="small muted mt8">${fdate(r.ts)} • ${esc(r.by)}</div><div class="sep"></div><div class="row between small"><span>آماده‌ی انتشار بعدی</span><b>${fa(pend)}</b></div><a class="btn primary sm mt12" href="#/outputs?wizard=1">${icon('rocket', 15)} ساخت انتشار</a></div>`); }
    case 'recent': return card('رویدادهای اخیر', `<div class="feed">${Log.list.slice(0, 8).map((l) => `<div class="job"><span class="dot mt8" style="background:var(--${l.lvl === 'err' ? 'err' : l.lvl === 'warn' ? 'warn' : l.lvl === 'ok' ? 'ok' : 'info'})"></span><div class="grow"><div class="small">${esc(l.msg)}</div><div class="tiny muted">${esc(l.user)} • ${LOG_CH[l.ch] || l.ch} • ${ago(l.ts)}</div></div></div>`).join('')}</div>`, '<a class="btn sm ghost" href="#/logs">همه</a>');
    case 'shortcuts': return card('میان‌برها', `<div class="card-b col">${[['#/c/service?new=1', 'plus', 'افزودن خدمت'], ['#/vehicles?add=1', 'car', 'افزودن خودرو'], ['#/media', 'image', 'تصویر برای بی‌تصویرها'], ['#/sources', 'upload', 'درون‌ریزی داده'], ['#/outputs?wizard=1', 'rocket', 'ساخت انتشار'], ['#/help/start', 'book', 'شروع سریع']].map(([h, ic, l]) => `<a class="btn" href="${h}" style="justify-content:flex-start">${icon(ic, 16)} ${l}</a>`).join('')}</div>`);
    default: return '';
  }
}
const LOG_CH = { ui: 'رابط', api: 'API', mcp: 'MCP', flow: 'جریان کار', job: 'کار پس‌زمینه', system: 'سیستم', ai: 'هوش مصنوعی' };

/* ---------- مرکز فعالیت‌ها ---------- */
route(/^#\/activity$/, (c) => P.activity(c), 'activity');
P.activity = (c) => {
  let tab = 'run', type = '', open = new Set(Jobs.running().slice(0, 1).map((j) => j.id));
  const draw = () => {
    const list = Jobs.list.filter((j) => (tab === 'all' || (tab === 'run' ? ['run', 'pause'].includes(j.status) : !['run', 'pause'].includes(j.status))) && (!type || j.type === type));
    c.innerHTML = pageHead({ crumb: ['کار روزانه', 'مرکز فعالیت‌ها'], title: 'مرکز فعالیت‌ها', sub: 'همه‌ی کارهای پس‌زمینه، زنده: استخراج، درون‌ریزی، تولید AI و تصویر، ارزیابی گروهی، بازمحاسبه‌ی سازگاری، جریان‌های کار، انتشار و پشتیبان.', acts: `<button class="btn" data-act="demo">${icon('play', 16)} اجرای یک کار نمونه</button>` })
      + `<div class="card"><div class="toolbar">${seg([['run', 'در حال اجرا'], ['done', 'تمام‌شده'], ['all', 'همه']], tab, 'tab')}<select class="inp sm" data-ch="type" style="width:180px"><option value="">همه‌ی انواع</option>${Object.entries(JOB_TYPES).map(([k, v]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${v[0]}</option>`).join('')}</select><span class="grow"></span><span class="small muted">${fa(list.length)} کار</span></div>
      <div>${list.map((j) => `<div style="border-bottom:1px solid var(--line)"><div class="row" style="padding-left:12px">${'<div class="grow" data-act="tog" data-id="' + j.id + '" style="cursor:pointer">' + jobRow(j, true) + '</div>'}${j.status === 'run' || j.status === 'pause' ? `<button class="btn sm icon" data-act="pause" data-id="${j.id}" title="${j.status === 'pause' ? 'ادامه' : 'توقف'}">${icon(j.status === 'pause' ? 'play' : 'pause', 15)}</button><button class="btn sm icon danger" data-act="cancel" data-id="${j.id}" title="لغو">${icon('stop', 15)}</button>` : ''}</div>${open.has(j.id) ? `<div style="padding:0 16px 14px 16px"><div class="kv small mb12"><div>شروع</div><div>${fdate(j.started)}</div><div>شروع‌کننده</div><div>${esc(j.by)}</div>${j.ended ? `<div>پایان</div><div>${fdate(j.ended)}</div>` : ''}</div><div class="logbox">${j.log.map((l) => `<div class="logline ${/✓/.test(l) ? 'ok' : /۴۲۹|خطا|×/.test(l) ? 'err' : ''}">${esc(l)}</div>`).join('') || '<div class="logline">—</div>'}</div></div>` : ''}</div>`).join('') || emptyBox('کاری در این فهرست نیست')}</div></div>`;
  };
  bind(c, {
    tab: (el) => { tab = el.dataset.v; draw(); }, type: (el) => { type = el.value; draw(); },
    tog: (el) => { open.has(el.dataset.id) ? open.delete(el.dataset.id) : open.add(el.dataset.id); draw(); },
    pause: (el) => Jobs.pause(Jobs.list.find((j) => j.id === el.dataset.id)),
    cancel: (el) => Jobs.cancel(Jobs.list.find((j) => j.id === el.dataset.id)),
    demo: () => { const j = Jobs.start({ type: 'eval', title: 'ارزیابی گروهی همه‌ی خدمات با چارچوب خدمات', total: DB.services.size, step: 8, speed: 2, onStep: (i) => { const r = DB.services.all()[i]; if (!r) return null; const e = Eval.run(r); return i % 24 === 0 ? `«${r.title}»: امتیاز ${faDigits(e.score)}` : null; } }); open.add(j.id); tab = 'run'; draw(); },
  });
  draw();
  App.unsub.push(Bus.on('jobs', draw));
};

/* ---------- صف بازبینی ---------- */
route(/^#\/review$/, (c) => P.review(c), 'review');
P.review = (c) => {
  let kind = '', st = '';
  const draw = () => {
    const rows = reviewQueue().filter((r) => (!kind || r.kind === kind) && (!st || r.stage === st)).map((r) => ({ ...r, ev: Eval.run(r) })).sort((a, b) => b.ev.score - a.ev.score);
    c.innerHTML = pageHead({ crumb: ['کار روزانه', 'صف بازبینی'], title: 'صف بازبینی', sub: 'رکوردهای «در بازبینی» و «نیازمند اصلاح» از هر سه بخش، مرتب بر اساس امتیاز ارزیابی. تأیید، رکورد را «آماده‌ی انتشار» می‌کند و برگشت با یادداشت به «نیازمند اصلاح» می‌برد.' })
      + `<div class="card"><div class="toolbar">${seg([['', 'همه'], ['service', 'خدمات'], ['package', 'پکیج‌ها'], ['product', 'محصولات']], kind, 'kind')}${seg([['', 'هر دو'], ['review', 'در بازبینی'], ['fix', 'نیازمند اصلاح']], st, 'st')}<span class="grow"></span><span class="small muted">${fa(rows.length)} مورد</span></div>
      ${tableHTML([
        { label: '', w: '50px', r: (r) => recThumb(r) },
        { label: 'رکورد', r: (r) => `<a href="#/r/${r.id}"><b>${esc(r.title)}</b></a><div class="tiny muted">${KINDS[r.kind].n} • ${catPath(r.cat)}</div>` },
        { label: 'مرحله', r: (r) => stageBadge(r.stage) },
        { label: 'امتیاز', r: (r) => `<b>${fa(r.ev.score)}</b> ${r.ev.blocked ? '<span class="chip err">خطای اجباری</span>' : ''}` },
        { label: 'ایرادها', r: (r) => r.ev.results.filter((x) => !x.pass).slice(0, 3).map((x) => `<span class="chip ${x.c.req ? 'err' : 'warn'}">${esc(x.c.n)}</span>`).join(' ') || '<span class="faint">—</span>' },
        { label: '', w: '220px', r: (r) => `<div class="row end"><button class="btn sm" data-act="back" data-id="${r.id}">برگشت</button><button class="btn sm primary" data-act="ok" data-id="${r.id}" ${!Auth.can(KINDS[r.kind].col, 'approve') || (r.ev.blocked && !Auth.role()?.lock) ? 'disabled' : ''}>تأیید</button></div>` },
      ], rows, { empty: 'صف بازبینی خالی است' })}</div>`;
  };
  const get = (id) => colOf(id).get(id);
  bind(c, {
    kind: (el) => { kind = el.dataset.v; draw(); }, st: (el) => { st = el.dataset.v; draw(); },
    ok: (el) => { const r = get(el.dataset.id); setStage(r, 'ready', 'تأیید در صف بازبینی'); toast(`«${r.title}» آماده‌ی انتشار شد.`, { undo: () => { setStage(get(r.id), r.stage); draw(); } }); draw(); },
    back: async (el) => { const r = get(el.dataset.id); const n = await promptBox('برگشت برای اصلاح', 'یادداشت برای ویراستار', 'توضیح کوتاه کامل شود'); if (n == null) return; setStage(r, 'fix', n); draw(); },
  });
  draw();
};
