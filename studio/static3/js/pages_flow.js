/* پردازش: منابع و ورود داده، جریان‌های کار (طراح بصری + اجرای آزمایشی)، چارچوب‌های ارزیابی */
'use strict';
const NT = {
  trig_import: ['ورود داده‌ی خام', 'شروع', 'upload', '#3556DB', 'وقتی رکورد خام از اسکرپ، فایل یا MCP وارد شود', [['src', 'منبع', 'text']]],
  trig_edit: ['ویرایش رکورد', 'شروع', 'edit', '#3556DB', 'پس از هر ذخیره‌ی پیش‌نویس', []],
  trig_stage: ['تغییر مرحله', 'شروع', 'layers', '#3556DB', 'وقتی رکورد به مرحله‌ی مشخصی برود', [['stage', 'مرحله', 'stage']]],
  trig_cron: ['زمان‌بندی', 'شروع', 'clock', '#3556DB', 'اجرای دوره‌ای (cron)', [['cron', 'cron', 'text']]],
  trig_hook: ['Webhook ورودی', 'شروع', 'webhook', '#3556DB', 'ابزار بیرونی (مثل n8n) جریان را شروع می‌کند', []],
  trig_manual: ['اجرای دستی', 'شروع', 'play', '#3556DB', 'از فهرست یا صفحه‌ی رکورد', []],
  extract: ['استخراج از منبع', 'کار', 'globe', '#2563EB', 'لینک دسته را با اسکرپر و سیاست ضدمسدودی استخراج می‌کند و بانک داده‌ی خام می‌سازد', [['url', 'لینک (اختیاری)', 'text'], ['limit', 'سقف', 'text']]],
  bank: ['ساخت بانک تمیز', 'کار', 'inbox', '#2563EB', 'بانک داده‌ی خام را به بانک تمیز (ویرایش‌پذیر با ریویژن) می‌برد', [['rembg', 'حذف پس‌زمینه (1/0)', 'text']]],
  catalog: ['انتشار کاتالوگ محصولات', 'کار', 'rocket', '#4F39F6', 'محصولات آماده را در کاتالوگ با الگوی خروجی منتشر می‌کند (ZIP، Excel، JSON)', [['catalog_id', 'شناسه‌ی کاتالوگ (اختیاری)', 'text']]],
  ai_fill: ['تکمیل با AI', 'کار', 'sparkles', '#7C3AED', 'فیلدهای خالی یا انتخابی را با قالب و اسکیل تولید می‌کند', [['fields', 'فیلدها', 'text'], ['skill', 'اسکیل', 'text']]],
  gen_image: ['تولید تصویر', 'کار', 'image', '#EE2CD1', 'سفارش به استودیوی تصویر', [['mode', 'حالت', 'sel:clay,real,fancy'], ['count', 'تعداد', 'text']]],
  rembg: ['حذف پس‌زمینه و هم‌ترازی', 'کار', 'image', '#EE2CD1', 'زنجیره‌ی تصویر نسخه‌ی پیشین', []],
  compat_sug: ['پیشنهاد سازگاری', 'کار', 'car', '#16D4B1', 'از عنوان و مشخصات', []],
  price: ['محاسبه‌ی قیمت', 'کار', 'money', '#C98A00', 'قیمت پکیج‌ها از اجزا', []],
  setfield: ['تنظیم فیلد', 'کار', 'edit', '#71717A', 'مقدار ثابت یا فرمول', [['field', 'فیلد', 'text'], ['value', 'مقدار', 'text']]],
  stage: ['تغییر مرحله', 'کار', 'layers', '#10A36B', 'بردن رکورد به مرحله‌ی دیگر', [['stage', 'مرحله', 'stage']]],
  recompute: ['بازمحاسبه‌ی سازگاری', 'کار', 'refresh', '#16D4B1', 'پس از تغییر ویژگی‌های خودرو', []],
  add_release: ['افزودن به انتشار', 'کار', 'rocket', '#4F39F6', 'در انتشار بعدی', []],
  hook_out: ['فراخوانی Webhook', 'کار', 'webhook', '#3556DB', 'بدنه‌ی JSON رکورد', [['url', 'نشانی', 'text']]],
  notify: ['اعلان', 'کار', 'bell', '#71717A', 'به نقش یا کاربر', [['to', 'به', 'text'], ['msg', 'پیام', 'text']]],
  cond: ['شرط', 'منطق', 'filter', '#E5A400', 'دو خروجی «بله» و «خیر»', [['expr', 'عبارت', 'text']]],
  evaluate: ['ارزیابی با چارچوب', 'منطق', 'shield', '#10A36B', 'امتیاز و خطای اجباری را می‌سازد', [['fw', 'چارچوب', 'fw']]],
  foreach: ['برای هر مورد', 'منطق', 'list', '#E5A400', 'حلقه روی فهرست', []],
  wait: ['انتظار', 'منطق', 'clock', '#E5A400', 'تأخیر (ثانیه)', [['seconds', 'ثانیه', 'text']]],
  human: ['بازبینی انسانی', 'انسان', 'users', '#F13070', 'رکورد به صف نقش می‌رود و جریان منتظر می‌ماند', [['role', 'نقش', 'text']]],
};
const NCAT = ['شروع', 'کار', 'منطق', 'انسان'];
const nodeSummary = (n) => { const c = n.cfg || {}; if (n.type === 'cond') return `<span class="ltr">${esc(c.expr || '…')}</span>`; if (n.type === 'stage' || n.type === 'trig_stage') return '← ' + (STAGES.find((s) => s.k === c.stage)?.n || '…'); if (n.type === 'evaluate') return esc(DB.frameworks.get(c.fw)?.n || '…'); if (n.type === 'gen_image') return `${c.mode === 'real' ? 'واقع‌گرا' : c.mode === 'fancy' ? 'فانتزی' : 'سه‌بعدی'} × ${faDigits(c.count || 1)}`; if (n.type === 'ai_fill') return esc(c.fields || 'فیلدهای خالی') + (c.skill ? ' • ' + esc(c.skill) : ''); if (n.type === 'human') return esc(c.role || 'بازبین'); if (n.type === 'trig_cron') return `<span class="ltr">${esc(c.cron || '')}</span>`; return esc(NT[n.type]?.[4] || ''); };

function safeExpr(expr, vars) {
  let s = String(expr || '').replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\s+/g, '!');
  if (!/^[\w\s><=!&|().]+$/.test(s)) return { ok: false, err: 'عبارت مجاز نیست' };
  try { const f = new Function(...Object.keys(vars), '"use strict";return (' + s + ');'); return { ok: true, v: !!f(...Object.values(vars)) }; } catch (e) { return { ok: false, err: 'عبارت نامعتبر' }; }
}

route(/^#\/workflows$/, (c) => P.workflows(c), 'workflows');
P.workflows = (c) => {
  let ST = {}, TASKS = '';  // آمار واقعی اجراها و وظیفه‌های باز از سرور
  const load = async () => { try { const r = await Sync.api('/api/v3/workflows'); ST = Object.fromEntries(r.map((w) => [w.id, w])); TASKS = await wfTasksHTML(); } catch (e) { /* ماژول خاموش */ } draw(); };
  const draw = () => {
    c.innerHTML = pageHead({ crumb: ['پردازش', 'جریان‌های کار'], title: 'جریان‌های کار', sub: 'موتور اتوماسیون داخلی برای هر بخش و میان بخش‌ها: از داده‌ی خام تا کاتالوگ. ابزار بیرونی (مثل n8n) از راه Webhook و API وصل می‌شود.', acts: `${ioButtons('workflows')}<button class="btn primary" data-act="new">${icon('plus', 16)} جریان تازه</button>` })
      + `<div class="card mb12">${tableHTML([
        { label: 'جریان', r: (w) => `<a href="#/workflows/${w.id}"><b>${esc(w.n)}</b></a><div class="tiny muted">${esc(w.desc)}</div>` },
        { label: 'بخش', r: (w) => w.kind === 'vehicle' ? 'خودروها' : KINDS[w.kind]?.p || '—' },
        { label: 'رویداد شروع', r: (w) => `<span class="small">${esc(w.trigger)}</span>` },
        { label: 'گام', num: true, r: (w) => fa(w.nodes.length) },
        { label: 'آخرین اجرا', r: (w) => { const x = ST[w.id], l = x?.last_run; return l ? `<a class="small" href="#" data-act="runs" data-id="${w.id}">${ago(tsOf(l.started_at))} • ${chipOf(RUN_ST, l.status)} • <span style="color:var(--ok)">${fa(l.stats?.ok || 0)} موفق</span>${l.stats?.fail ? ` • <span style="color:var(--err)">${fa(l.stats.fail)} خطا</span>` : ''} • ${fa(x.runs)} اجرا</a>` : '<span class="faint small">هنوز اجرا نشده</span>'; } },
        { label: '', w: '90px', r: (w) => `<button class="btn xs" data-act="runw" data-id="${w.id}">${icon('play', 12)} اجرا</button>` },
        { label: 'روشن', w: '60px', r: (w) => sw(w.on, 'tog', `data-id="${w.id}"`) },
      ], DB.workflows.all())}</div>${TASKS}
      <div class="section-title">نمونه‌های آماده (با یک کلیک کپی کنید)</div><div class="grid g4">${DB.wftemplates.map(([id, n, d]) => `<div class="example"><div class="eh">${icon('flow', 14)} الگو</div><b class="small">${n}</b><div class="tiny muted mt8">${d}</div><button class="btn xs mt8" data-act="tpl" data-id="${id}">استفاده از الگو</button></div>`).join('')}</div>`;
  };
  bind(c, {
    runw: (el) => runDialog({ wid: el.dataset.id }),
    runs: async (el) => { let rs = []; try { rs = await Sync.api('/api/v3/workflows/runs?wf=' + el.dataset.id); } catch (e) { toast(e.message, { icon: 'alert' }); return; } const d = drawer({ title: 'اجراهای جریان', body: tableHTML([{ label: 'اجرا', r: (r) => `<a href="#" data-act="r1" data-id="${r.id}">#${fa(r.id)}</a>` }, { label: 'محرک', r: (r) => esc(r.trigger) }, { label: 'وضعیت', r: (r) => chipOf(RUN_ST, r.status) }, { label: 'موفق/خطا', r: (r) => `${fa(r.stats?.ok || 0)} / ${fa(r.stats?.fail || 0)}` }, { label: 'شروع', r: (r) => fdate(tsOf(r.started_at)) }], rs) }); bind(d.body, { r1: (x) => runDrawer(+x.dataset.id) }); },
    tog: (el) => { const w = DB.workflows.get(el.dataset.id); DB.workflows.update(w.id, { on: !w.on }); toast(`«${esc(w.n)}» ${!w.on ? 'روشن' : 'خاموش'} شد.`); draw(); },
    new: () => { const w = DB.workflows.add({ id: uid('wf'), n: 'جریان تازه', kind: 'service', on: false, trigger: 'اجرای دستی', runs: 0, last: null, desc: '', nodes: [{ id: 'n1', type: 'trig_manual', x: 380, y: 30, cfg: {} }], edges: [] }); go('#/workflows/' + w.id); },
    tpl: (el) => { const src = DB.workflows.get(el.dataset.id) || DB.workflows.get('wf2'); const w = DB.workflows.add({ ...JSON.parse(JSON.stringify(src)), id: uid('wf'), n: src.n + ' (کپی)', on: false, runs: 0, last: null }); go('#/workflows/' + w.id); },
  });
  draw(); load(); live(c, load, 8000);
};

route(/^#\/workflows\/([\w-]+)(?:\?(.*))?$/, (c, id, q) => P.workflow(c, id, new URLSearchParams(q || '')), 'workflows');
P.workflow = (c, id, qs) => {
  const w0 = DB.workflows.get(id); if (!w0) { c.innerHTML = emptyBox('جریان پیدا نشد'); return; }
  const w = JSON.parse(JSON.stringify(w0));
  const nodes = w.nodes.map((n) => ({ ...n })), edges = w.edges.map((e) => Array.isArray(e) ? { from: e[0], to: e[1], fp: e[2] || 'out', label: e[2] === 'yes' ? 'بله' : e[2] === 'no' ? 'خیر' : '' } : e);
  let view = 'canvas', sel = null, cv = null, testRec = qs.get('test') ? colOf(qs.get('test'))?.get(qs.get('test')) : null, testLog = null, dirty = false;
  const save = () => { DB.workflows.update(id, { nodes: nodes.map((n) => ({ ...n })), edges: edges.map((e) => [e.from, e.to, e.fp === 'out' ? undefined : e.fp].filter((x) => x !== undefined)), n: w.n, desc: w.desc, trigger: w.trigger, kind: w.kind }); Rev.add({ ent: 'workflow', id, title: w.n, changes: [{ f: 'گراف', from: '—', to: `${faDigits(nodes.length)} گام، ${faDigits(edges.length)} پیوند` }] }); dirty = false; toast('جریان ذخیره شد (نسخه‌ی تازه؛ اجراهای در حال انجام با نسخه‌ی قبلی ادامه می‌دهند).'); draw(); };
  const renderNode = (n) => { const t = NT[n.type] || ['?', '', 'info', '#999', '']; const isCond = n.type === 'cond'; const isStart = t[1] === 'شروع'; return `${isStart ? '' : '<span class="port in" data-in data-port="in"></span>'}<div class="nh"><span class="ic" style="background:${t[3]}22;color:${t[3]}">${icon(t[2], 14)}</span><span class="grow">${t[0]}</span><span class="tiny faint">${t[1]}</span></div><div class="nb">${nodeSummary(n)}</div>${isCond ? '<span class="port out yes" data-out data-port="yes" title="بله"></span><span class="port out no" data-out data-port="no" title="خیر"></span>' : '<span class="port out" data-out data-port="out"></span>'}`; };
  const runTest = () => {
    if (!testRec) return;
    const ev = Eval.run(testRec), vars = { images: (testRec.images || []).length, score: ev.score, blocked: ev.blocked, compat: Compat.count(testRec), price: !!testRec.price?.on, stage: 0 };
    const hitN = new Set(), hitE = new Set(), log = [];
    let cur = nodes.find((n) => NT[n.type]?.[1] === 'شروع'), guard = 0;
    while (cur && guard++ < 30) {
      hitN.add(cur.id); const t = NT[cur.type];
      let port = 'out', msg = '';
      if (cur.type === 'cond') { const r = safeExpr(cur.cfg?.expr, vars); port = r.ok && r.v ? 'yes' : 'no'; msg = r.ok ? `${cur.cfg?.expr} ← ${r.v ? 'بله' : 'خیر'}` : r.err; }
      else if (cur.type === 'evaluate') msg = `امتیاز ${faDigits(ev.score)}${ev.blocked ? '، خطای اجباری' : ''}`;
      else if (cur.type === 'gen_image') { vars.images += +(cur.cfg?.count || 1); msg = `${faDigits(cur.cfg?.count || 1)} تصویر (شبیه‌سازی) ← تصاویر: ${faDigits(vars.images)}`; }
      else if (cur.type === 'stage') msg = '← ' + (STAGES.find((s) => s.k === cur.cfg?.stage)?.n || '');
      else if (cur.type === 'human') msg = 'به صف «' + (cur.cfg?.role || 'بازبین') + '» می‌رود و منتظر تصمیم می‌ماند';
      else msg = t[4];
      log.push({ n: t[0], msg, ok: !(cur.type === 'cond' && port === 'no') });
      const ei = edges.findIndex((e) => e.from === cur.id && (e.fp || 'out') === port);
      if (ei < 0) break; hitE.add(ei); cur = nodes.find((n) => n.id === edges[ei].to);
    }
    testLog = log; cv.hit = { nodes: hitN, edges: hitE }; cv.render(); drawSide();
  };
  const drawSide = () => {
    const S = $('#wfside', c); if (!S) return;
    const n = nodes.find((x) => x.id === sel);
    if (testLog) { S.innerHTML = `<div class="card-h"><h3>اجرای آزمایشی</h3><div class="acts"><button class="btn xs" data-act="clearTest">${icon('x', 12)}</button></div></div><div class="card-b"><div class="row mb12">${recThumb(testRec, 28)}<a class="small b" href="#/r/${testRec.id}">${esc(testRec.title)}</a></div>${testLog.map((l, i) => `<div class="row small" style="align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--line)"><span class="chip ${l.ok ? 'ok' : 'warn'}">${faDigits(i + 1)}</span><div class="grow"><b>${esc(l.n)}</b><div class="tiny muted">${esc(l.msg)}</div></div></div>`).join('')}<div class="note mt8">بدون ذخیره؛ مسیر طی‌شده روی بوم سبز شده است.</div></div>`; return; }
    if (n) { const t = NT[n.type]; S.innerHTML = `<div class="card-h"><span class="ic" style="color:${t[3]}">${icon(t[2], 16)}</span><h3>${t[0]}</h3><div class="acts"><button class="btn xs ghost danger" data-act="delN">${icon('trash', 12)}</button></div></div><div class="card-b"><p class="small muted" style="margin-top:0">${t[4]}</p>${t[5].map(([k, l, ty]) => `<div class="field"><label>${l}</label>${ty === 'stage' ? `<select class="inp sm" data-ch="cfg" data-k="${k}">${STAGES.filter((s) => s.k !== 'live').map((s) => `<option value="${s.k}" ${n.cfg?.[k] === s.k ? 'selected' : ''}>${s.n}</option>`).join('')}</select>` : ty === 'fw' ? `<select class="inp sm" data-ch="cfg" data-k="${k}">${DB.frameworks.all().map((f) => `<option value="${f.id}" ${n.cfg?.[k] === f.id ? 'selected' : ''}>${esc(f.n)}</option>`).join('')}</select>` : ty.startsWith('sel:') ? `<select class="inp sm" data-ch="cfg" data-k="${k}">${ty.slice(4).split(',').map((o) => `<option ${n.cfg?.[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<div class="inwrap"><input class="inp sm ${k === 'expr' || k === 'cron' ? 'ltr' : ''}" data-ch="cfg" data-k="${k}" value="${esc(n.cfg?.[k] || '')}">${k === 'expr' ? `<button class="ai-in" data-act="exprAI" title="ساخت عبارت از جمله‌ی فارسی">${icon('sparkles', 14)}</button>` : ''}</div>`}</div>`).join('') || '<div class="small muted">تنظیمی ندارد.</div>'}${n.type === 'cond' ? `<div class="example mt8"><div class="eh">${icon('info', 13)} متغیرهای قابل استفاده</div><div class="tiny ltr" style="line-height:1.9">images • score • blocked • compat • price • stage • fields.*<br>images >= 2 &nbsp; score >= 80 and not blocked</div></div>` : ''}</div>`; return; }
    S.innerHTML = `<div class="card-h"><h3>تنظیمات جریان</h3></div><div class="card-b"><div class="field"><label>نام</label><input class="inp" data-ch="wn" value="${esc(w.n)}"></div><div class="field"><label>بخش</label><select class="inp" data-ch="wk">${[['product', 'محصولات'], ['service', 'خدمات'], ['package', 'پکیج‌ها'], ['vehicle', 'خودروها']].map(([k, l]) => `<option value="${k}" ${k === w.kind ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label>توضیح</label><textarea class="inp" rows="2" data-ch="wd">${esc(w.desc)}</textarea></div><div class="section-title">اجرای آزمایشی</div><input class="inp sm" placeholder="جست‌وجوی رکورد واقعی…" data-in="tq"><div id="tqr" class="row wrap gap4 mt8"></div><div class="section-title">اتصال بیرونی</div><div class="small">Webhook ورودی: <span class="ltr">/api/v3/hooks/${id}?t=••••</span></div></div>`;
  };
  const draw = () => {
    c.innerHTML = pageHead({ crumb: [['جریان‌های کار', '#/workflows'], esc(w.n)], title: esc(w.n), sub: esc(w.desc || ''), acts: `${seg([['canvas', 'بوم', 'flow'], ['json', 'متن (JSON)', 'code']], view, 'view')}<button class="btn" data-act="test">${icon('play', 16)} اجرای آزمایشی</button><button class="btn" data-act="run">${icon('bolt', 16)} اجرا روی رکوردها</button><button class="btn primary" data-act="save">ذخیره</button>` })
      + (view === 'canvas' ? `<div class="grid" style="grid-template-columns:220px 1fr 320px;gap:12px"><div class="card"><div class="card-h"><h3>گام‌ها</h3></div><div class="card-b palette" style="max-height:calc(100vh - 280px);overflow:auto">${NCAT.map((cat) => `<div class="tiny muted b mt8">${cat}</div>${Object.entries(NT).filter(([, t]) => t[1] === cat).map(([k, t]) => `<div class="pal-item" draggable="true" data-nt="${k}" title="${esc(t[4])}"><span style="color:${t[3]}">${icon(t[2], 15)}</span><div><div>${t[0]}</div></div></div>`).join('')}`).join('')}<div class="note mt12">گام را روی بوم بکشید؛ از درگاه پایین هر گام به درگاه بالای گام بعد وصل کنید. Delete برای حذف.</div></div></div><div class="card" style="overflow:hidden"><div class="canvas-wrap" id="cv"></div></div><div class="card" id="wfside"></div></div>`
        : `<div class="card card-b"><textarea class="code" id="wjson">${esc(JSON.stringify({ id, name: w.n, kind: w.kind, trigger: w.trigger, nodes: nodes.map(({ id: i, type, x, y, cfg }) => ({ id: i, type, x, y, cfg })), edges: edges.map((e) => ({ from: e.from, to: e.to, port: e.fp })) }, null, 2))}</textarea><div class="row mt12"><button class="btn primary" data-act="applyJson">اعمال متن</button><span class="note">هر دو نما یک داده‌اند؛ تغییر متن پس از اعتبارسنجی روی بوم هم دیده می‌شود.</span></div></div>`);
    if (view === 'canvas') {
      cv = new Canvas($('#cv', c), { nodes, edges, renderNode, nodeW: 220, onSelect: (n) => { sel = n?.id || null; testLog = null; drawSide(); }, onChange: () => { dirty = true; }, edgeClass: (e) => e.fp === 'no' ? 'no' : '', onDropNew: (t, x, y) => { const n = { id: uid('n'), type: t, x, y, cfg: {} }; nodes.push(n); sel = n.id; cv.sel = n.id; cv.render(); dirty = true; drawSide(); } });
      $$('[data-nt]', c).forEach((el) => { el.ondragstart = (e) => e.dataTransfer.setData('text/node', el.dataset.nt); });
      drawSide(); if (testRec) runTest();
    }
  };
  bind(c, {
    view: (el) => { view = el.dataset.v; draw(); }, save,
    test: () => { if (!testRec) { testRec = DB.products.all().find((p) => p.demo && p.stage === 'fix') || DB.services.all()[0]; if (w.kind === 'service') testRec = DB.services.get('svc-177') || DB.services.all()[0]; } runTest(); },
    clearTest: () => { testLog = null; cv.hit = null; cv.render(); drawSide(); },
    run: async () => { if (dirty) { save(); await Sync.flush(); } runDialog({ wid: id }); },
    delN: () => { const i = nodes.findIndex((n) => n.id === sel); nodes.splice(i, 1); for (let k = edges.length - 1; k >= 0; k--) if (edges[k].from === sel || edges[k].to === sel) edges.splice(k, 1); sel = null; cv.sel = null; cv.render(); drawSide(); dirty = true; },
    cfg: (el) => { const n = nodes.find((x) => x.id === sel); n.cfg = { ...(n.cfg || {}), [el.dataset.k]: el.value }; cv.render(); dirty = true; },
    exprAI: async () => { const s = await promptBox('ساخت عبارت با AI', 'شرط را به فارسی بنویسید', 'اگر امتیاز ۸۰ یا بیشتر بود و خطای اجباری نداشت'); if (!s) return; const n = nodes.find((x) => x.id === sel); n.cfg = { ...n.cfg, expr: /تصویر/.test(s) ? 'images >= 2' : /امتیاز/.test(s) ? 'score >= 80 and not blocked' : /خودرو/.test(s) ? 'compat >= 1' : 'not blocked' }; cv.render(); drawSide(); },
    wn: (el) => { w.n = el.value; dirty = true; }, wk: (el) => { w.kind = el.value; dirty = true; }, wd: (el) => { w.desc = el.value; dirty = true; },
    tq: debounce((el) => { const q = normFa(el.value); $('#tqr', c).innerHTML = q.length < 2 ? '' : [DB.products, DB.services, DB.packages].flatMap((x) => x.all()).filter((r) => normFa(r.title).includes(q)).slice(0, 6).map((r) => `<button class="chip" style="border:0;cursor:pointer" data-act="tpick" data-id="${r.id}">${esc(r.title)}</button>`).join(''); }, 200),
    tpick: (el) => { testRec = colOf(el.dataset.id).get(el.dataset.id); runTest(); },
    applyJson: () => { try { const j = JSON.parse($('#wjson', c).value); nodes.splice(0, nodes.length, ...j.nodes); edges.splice(0, edges.length, ...j.edges.map((e) => ({ from: e.from, to: e.to, fp: e.port || 'out', label: e.port === 'yes' ? 'بله' : e.port === 'no' ? 'خیر' : '' }))); w.n = j.name || w.n; toast('متن معتبر بود و اعمال شد.'); view = 'canvas'; draw(); } catch (e) { toast('JSON نامعتبر: ' + e.message, { icon: 'alert' }); } },
  });
  draw();
};

/* ---------- چارچوب‌های ارزیابی ---------- */
const CRIT_EXAMPLES = [['حداقل دو تصویر', 'img', null, 3, true, { n: 2 }], ['بدون نام رقیب', 'forbidden', null, 1, true, { words: ['دیجی‌کالا', 'اسنپ'] }], ['لحن مگا کارز (داوری AI)', 'ai', null, 2, false], ['تصویر تأییدشده', 'imgok', null, 2, false], ['دست‌کم ۱۰ خودروی سازگار', 'compat', null, 2, false, { n: 10 }]];
route(/^#\/evaluation(?:\?(.*))?$/, (c, q) => P.evaluation(c, new URLSearchParams(q || '')), 'evaluation');
P.evaluation = (c, qs) => {
  let fid = qs.get('fw') || 'fw-service', simId = null;
  const recsOf = (fw) => fw.kind === 'vehicle' ? DB.units.all() : DB[KINDS[fw.kind].col].all();
  const draw = () => {
    const fw = DB.frameworks.get(fid), recs = recsOf(fw);
    const evs = recs.map((r) => Eval.run(r, fw));
    const tw = fw.crit.reduce((s, x) => s + (+x.w || 0), 0) || 1;
    const dist = { fix: evs.filter((e) => e.suggest === 'fix').length, review: evs.filter((e) => e.suggest === 'review').length, ready: evs.filter((e) => e.suggest === 'ready').length };
    const sim = simId ? (fw.kind === 'vehicle' ? DB.units.get(simId) : colOf(simId)?.get(simId)) : recs[0];
    const se = sim && Eval.run(sim, fw);
    c.innerHTML = pageHead({ crumb: ['پردازش', 'چارچوب‌های ارزیابی'], title: 'چارچوب‌های ارزیابی', sub: 'هر چارچوب تعیین می‌کند یک رکورد برای «آماده‌ی انتشار» شدن چه باید داشته باشد. معیار اجباری مستقل از امتیاز تصمیم می‌گیرد؛ بقیه با وزنشان امتیاز می‌سازند.', acts: ioButtons('frameworks') })
      + tabsHTML(DB.frameworks.all().map((f) => [f.id, f.n]), fid, 'fw')
      + `<div class="grid g3 mb12"><div class="card card-b" style="grid-column:span 2"><div class="small muted">هدف چارچوب</div><div class="b mt8" style="line-height:1.9">${esc(fw.goal)}</div><div class="sep"></div><div class="row wrap gap16"><div><div class="small muted">فرمول</div><div class="mt8">امتیاز = ۱۰۰ × (مجموع وزن معیارهای قبول) ÷ ${fa(tw)}</div></div><div class="field" style="margin:0;width:220px"><label>حد قبولی: <b>${fa(fw.th)}</b></label><input type="range" min="50" max="100" value="${fw.th}" data-in="th"></div><label class="row small">${sw(fw.human, 'human')} تأیید انسانی پس از قبولی</label></div><div class="section-title">سهم هر معیار از ۱۰۰</div><div class="stack" style="height:18px">${fw.crit.map((x, i) => `<i style="width:${(x.w / tw) * 100}%;background:${ACCENTS[i % ACCENTS.length]}" title="${esc(x.n)}: ${fa(Math.round((x.w / tw) * 100))}"></i>`).join('')}</div><div class="legend mt8">${fw.crit.map((x, i) => `<span><i class="dot" style="background:${ACCENTS[i % ACCENTS.length]}"></i>${esc(x.n)} ${fa(Math.round((x.w / tw) * 100))}${x.req ? '*' : ''}</span>`).join('')}</div><div class="tiny muted mt8">* اجباری: اگر رد شود رکورد «نیازمند اصلاح» است، حتی با امتیاز بالا.</div></div>
      <div class="card card-b"><div class="small muted">اثر روی داده‌ی فعلی (${fa(recs.length)} رکورد)</div><div class="mt12">${barsHTML([['نیازمند اصلاح', dist.fix, 'var(--err)'], ['در بازبینی', dist.review, 'var(--warn)'], ['آماده‌ی انتشار', dist.ready, 'var(--ok)']])}</div><div class="section-title">بیشترین رد</div>${barsHTML(fw.crit.map((x) => [x.n, evs.filter((e) => !e.results.find((r) => r.c.id === x.id)?.pass).length, x.req ? 'var(--err)' : 'var(--warn)']).sort((a, b) => b[1] - a[1]).slice(0, 5))}</div></div>`
      + `<div class="grid" style="grid-template-columns:1fr 360px;gap:16px"><div class="card"><div class="card-h"><h3>معیارها</h3><div class="acts"><button class="btn sm" data-act="addc">${icon('plus', 14)} معیار</button></div></div>${tableHTML([
        { label: 'معیار', cls: 'ed', r: (x) => `<input class="inp sm" data-ch="cn" data-id="${x.id}" value="${esc(x.n)}">` },
        { label: 'نوع بررسی', r: (x) => `<select class="inp sm" data-ch="ct" data-id="${x.id}">${Object.entries(CRIT_TYPES).map(([k, n]) => `<option value="${k}" ${k === x.type ? 'selected' : ''}>${n}</option>`).join('')}</select>` },
        { label: 'فیلد / آستانه', r: (x) => `<div class="row gap4"><input class="inp sm ltr" style="width:90px" data-ch="cf" data-id="${x.id}" value="${esc(x.field || '')}" placeholder="field"><input class="inp sm ltr" style="width:56px" data-ch="cnn" data-id="${x.id}" value="${esc(x.n2 ?? x.n_ ?? (x.n != null && typeof x.n === 'number' ? x.n : (x.n || '').toString().match(/^\d+$/) ? x.n : '') ?? '')}" placeholder="n"></div>` },
        { label: 'وزن', w: '70px', r: (x) => `<input class="inp sm ltr" data-ch="cw" data-id="${x.id}" value="${x.w}">` },
        { label: 'اجباری', w: '60px', r: (x) => `<input type="checkbox" data-ch="cr" data-id="${x.id}" ${x.req ? 'checked' : ''}>` },
        { label: '', w: '40px', r: (x) => `<button class="btn xs ghost danger" data-act="delc" data-id="${x.id}">${icon('trash', 12)}</button>` },
      ], fw.crit)}<div class="card-b" style="border-top:1px solid var(--line)"><div class="small b mb8">معیارهای آماده</div><div class="row wrap gap4">${CRIT_EXAMPLES.map((e, i) => `<button class="chip ai" style="border:0;cursor:pointer" data-act="exc" data-i="${i}">+ ${e[0]}</button>`).join('')}</div></div></div>
      <div class="card"><div class="card-h"><h3>شبیه‌ساز امتیاز</h3></div><div class="card-b"><input class="inp sm" placeholder="جست‌وجوی رکورد…" data-in="sq"><div id="sqr" class="row wrap gap4 mt8"></div>${sim ? `<div class="sep"></div><b class="small">${esc(sim.title || Veh.name(sim))}</b><div style="font-size:30px;font-weight:800;color:${se.blocked ? 'var(--err)' : se.score >= fw.th ? 'var(--ok)' : 'var(--warn)'}">${fa(se.score)}</div>${se.results.map((r) => `<div class="row small" style="padding:4px 0;border-bottom:1px solid var(--line)"><span>${r.pass ? '✓' : '✗'}</span><span class="grow">${esc(r.c.n)}</span><span class="tiny muted">${r.pass ? '+' + fa(Math.round((r.c.w / tw) * 100)) : '۰'}</span></div>`).join('')}<div class="mt8 small">نتیجه: ${stageBadge(se.suggest)}</div>` : ''}</div></div></div>`;
  };
  const upd = (cid, patch) => { const fw = DB.frameworks.get(fid); DB.frameworks.update(fid, { crit: fw.crit.map((x) => x.id === cid ? { ...x, ...patch } : x) }); draw(); };
  bind(c, {
    fw: (el) => { fid = el.dataset.v; simId = null; draw(); },
    th: debounce((el) => { DB.frameworks.update(fid, { th: +el.value }); draw(); }, 120),
    human: () => { DB.frameworks.update(fid, { human: !DB.frameworks.get(fid).human }); draw(); },
    cn: (el) => upd(el.dataset.id, { n: el.value }), ct: (el) => upd(el.dataset.id, { type: el.value }), cf: (el) => upd(el.dataset.id, { field: el.value || null }),
    cnn: (el) => upd(el.dataset.id, { n2: el.value, ...(el.value ? { n: undefined } : {}), ...(el.value ? {} : {}) }),
    cw: (el) => upd(el.dataset.id, { w: +el.value || 0 }), cr: (el) => upd(el.dataset.id, { req: el.checked }),
    delc: (el) => { const fw = DB.frameworks.get(fid); DB.frameworks.update(fid, { crit: fw.crit.filter((x) => x.id !== el.dataset.id) }); draw(); },
    addc: () => { const fw = DB.frameworks.get(fid); DB.frameworks.update(fid, { crit: [...fw.crit, { id: uid('c'), n: 'معیار تازه', type: 'filled', field: 'title', w: 1, req: false }] }); draw(); },
    exc: (el) => { const [n, type, field, w, req, extra] = CRIT_EXAMPLES[+el.dataset.i]; const fw = DB.frameworks.get(fid); DB.frameworks.update(fid, { crit: [...fw.crit, { id: uid('c'), n, type, field, w, req, ...(extra || {}) }] }); draw(); },
    sq: debounce((el) => { const fw = DB.frameworks.get(fid); const q = normFa(el.value); $('#sqr', c).innerHTML = q.length < 2 ? '' : (fw.kind === 'vehicle' ? Veh.search(q, 6).map((u) => ({ id: u.id, t: Veh.name(u) })) : recsOf(fw).filter((r) => normFa(r.title).includes(q)).slice(0, 6).map((r) => ({ id: r.id, t: r.title }))).map((x) => `<button class="chip" style="border:0;cursor:pointer" data-act="spick" data-id="${x.id}">${esc(x.t)}</button>`).join(''); }, 200),
    spick: (el) => { simId = el.dataset.id; draw(); },
  });
  draw();
};

/* ---------- منابع و ورود داده ---------- */
route(/^#\/sources$/, (c) => P.sources(c), 'sources');
P.sources = (c) => {
  let tab = 'files', mstep = 0;
  const draw = () => {
    c.innerHTML = pageHead({ crumb: ['پردازش', 'منابع و ورود داده'], title: 'منابع و ورود داده', sub: 'همه‌ی راه‌های ورود به «داده‌ی خام» هر بخش: فایل (با استاندارد و نمونه)، اسکرپر، هوش مصنوعی، MCP و API، و درون‌ریزی از نسخه‌های پیشین. درون‌ریزی و برون‌ریزی هر ساختار در صفحه‌ی خودش هم هست.' })
      + tabsHTML([['files', 'درون‌ریزی فایل'], ['scrapers', 'اسکرپرها', DB.sources.length], ['policy', 'سیاست ضدمسدودی'], ['queue', 'صف و زمان‌بندی'], ['migrate', 'درون‌ریزی از نسخه‌های پیشین']], tab) + '<div id="sv"></div>';
    const V = $('#sv', c);
    if (tab === 'files') V.innerHTML = `<div class="grid g3">${Object.entries(IO_SPECS).map(([k, s]) => `<div class="card card-b"><div class="row"><b>${esc(s.n)}</b><span class="grow"></span><span class="chip">${fa(s.cols.length)} ستون</span></div><div class="tiny muted mt8">کلید تطبیق: <span class="ltr">${esc(s.key)}</span></div><div class="row mt12"><button class="btn sm" data-io="${k}" data-tab="import">${icon('upload', 14)} درون‌ریزی</button><button class="btn sm" data-io="${k}" data-tab="export">${icon('download', 14)} برون‌ریزی</button></div></div>`).join('')}</div>`;
    else if (tab === 'scrapers') V.innerHTML = `<div class="grid g2">${DB.sources.map((s) => `<div class="card card-b"><div class="row"><span class="dot" style="background:var(--${s.ok ? 'ok' : 'err'})"></span><b>${esc(s.n)}</b><span class="tiny muted ltr">${esc(s.dom)}</span><span class="grow"></span><span class="chip">${s.kind === 'service' ? 'خدمات' : 'محصولات'}</span></div><div class="small muted mt8">راهبرد: ${esc(s.strat)} • ${fa(s.items)} رکورد خام • آخرین اجرا ${ago(s.last)}</div>${s.err ? `<div class="alert err small mt8">${icon('alert', 15)}<div>${esc(s.err)}</div></div>` : ''}<div class="row mt12"><button class="btn sm" data-act="cal">${icon('target', 14)} کالیبره و آزمایش زنده</button><button class="btn sm primary" data-act="scrape" data-id="${s.id}">${icon('play', 14)} استخراج تازه</button></div></div>`).join('')}</div><div class="alert info mt12">${icon('info', 16)}<div>اسکرپرها همان موتور نسخه‌ی پیشین هستند (HTTP، Playwright، راهبرد AI). مقصد می‌تواند خدمات هم باشد؛ مثلاً صفحه‌ی خدمات اسنپ کارفیکس به داده‌ی خام خدمات می‌رود.</div></div>`;
    else if (tab === 'queue') V.innerHTML = `<div class="card card-b"><div class="small" style="line-height:2">صف و زمان‌بندی استخراج همان صف نسخه‌ی پیشین است و کارهای واقعی‌اش در رابط پیشین دیده و مدیریت می‌شود.</div><a class="btn sm mt8" href="/legacy#/queue" target="_blank">${icon('clock', 14)} باز کردن صف در رابط پیشین</a></div>`;
    else if (tab === 'policy') { V.innerHTML = '<div class="card card-b small muted">در حال خواندن…</div>'; Sync.api('/api/v3/scrape-policy').then((x) => { pol = x; drawPol(V); }).catch((e) => { V.innerHTML = `<div class="alert err">${icon('alert', 16)}<div>${esc(e.message)}</div></div>`; }); }
    else {
      const steps = ['انتخاب پوشه‌ی داده‌ی نسخه‌ی پیشین', 'بررسی نسخه و سلامت', 'گزارش پیش از انتقال', 'انتقال در پس‌زمینه', 'گزارش نهایی'];
      V.innerHTML = `<div class="card card-b"><div class="stepper mb12">${steps.map((s, i) => `${i ? '<span class="step-sep"></span>' : ''}<span class="step ${i < mstep ? 'done' : ''} ${i === mstep ? 'cur' : ''}"><span class="n">${i < mstep ? '✓' : faDigits(i + 1)}</span>${s}</span>`).join('')}</div>${mstep === 0 ? `<div class="field"><label>پوشه‌ی داده‌ی نسخه‌ی پیشین</label><input class="inp ltr" value="/srv/catalog-studio-2.1/data"></div><div class="note">نسخه‌ی پیشین فقط خوانده می‌شود و دست نمی‌خورد. انتقال تکرارپذیر است و هر رکورد شناسه‌ی نسخه‌ی پیشین (legacy_id) را نگه می‌دارد.</div><button class="btn primary mt12" data-act="mnext">بررسی</button>` : mstep === 1 ? `<div class="alert ok">${icon('check', 16)}<div>نسخه‌ی پیشین.۰ • studio.db سالم (WAL) • ۱۸ ماژول • ۴۱۲ مگابایت تصویر</div></div><button class="btn primary mt12" data-act="mnext">گزارش پیش از انتقال</button>` : mstep === 2 ? `${tableHTML([{ label: 'داده‌ی نسخه‌ی پیشین', r: (x) => `<span class="ltr">${x.a}</span>` }, { label: 'در نسخه‌ی ۳', r: (x) => x.b }, { label: 'تعداد', num: true, r: (x) => x.n }, { label: 'تطبیق‌نیافته', r: (x) => x.u ? `<span class="chip warn">${x.u}</span>` : '<span class="chip ok">—</span>' }], [{ id: 1, a: 'veh_brands/models/trims', b: 'خودروها (تطبیق اسلاگ با vehicles-full)', n: '۱۸۶ / ۱٬۲۶۵ / ۱٬۳۲۶', u: '۱۲ مدل' }, { id: 2, a: 'wb_products', b: 'پیش‌نویس کاری محصولات', n: 'نمونه: ۲٬۴۱۰', u: '' }, { id: 3, a: 'datasets / items', b: 'داده‌ی خام محصولات', n: 'نمونه: ۳٬۸۰۲', u: '' }, { id: 4, a: 'ref_brands / ref_categories', b: 'برندهای کالا / درخت کالا', n: 'نمونه: ۲۱۴ / ۹۶', u: '۹ دسته' }, { id: 5, a: 'cat_releases', b: 'انتشارهای گذشته (فقط خواندنی)', n: 'نمونه: ۷', u: '' }, { id: 6, a: 'revisions, activity, ai_calls', b: 'تاریخچه با برچسب «از نسخه‌ی پیشین»', n: 'نمونه: ۱۸٬۹۰۰', u: '' }])}<div class="note mt8">عددهای «نمونه» از داده‌ی واقعی نسخه‌ی پیشین شما خوانده می‌شوند؛ در پروتوتایپ ساختگی‌اند.</div><button class="btn primary mt12" data-act="mgo">${icon('play', 15)} شروع انتقال</button>` : mstep === 3 ? `<div class="alert info">${icon('activity', 16)}<div>انتقال در مرکز فعالیت‌ها در حال اجراست.</div></div><a class="btn mt12" href="#/activity">مرکز فعالیت‌ها</a> <button class="btn mt12" data-act="mnext">گزارش نهایی</button>` : `<div class="alert ok">${icon('check', 16)}<div>انتقال تمام شد. ۲۱ مورد تطبیق‌نیافته به صف بازبینی رفت.</div></div><button class="btn mt12" data-act="mreset">انتقال دوباره (فقط تغییرات)</button>`}</div>`;
    }
  };
  let pol = null;
  const canP = Auth.can('sources', 'edit');
  const drawPol = (V) => {
    const st = pol.settings || {};
    const num = (k, n, unit) => `<div class="field"><label>${n}</label><div class="row"><input class="inp ltr" data-pk="${k}" value="${esc(st[k] ?? '')}" ${canP ? '' : 'disabled'} style="width:120px"><span class="small muted">${unit}</span></div></div>`;
    const tog = (k, n) => `<label class="chk"><input type="checkbox" data-pk="${k}" ${st[k] ? 'checked' : ''} ${canP ? '' : 'disabled'}> ${n}</label>`;
    V.innerHTML = `<div class="grid" style="grid-template-columns:420px 1fr;gap:16px"><div class="card card-b"><div class="section-title" style="margin-top:0">رفتار اسکرپر با هر دامنه</div>
      <div class="grid g2">${num('delay_min_ms', 'تأخیر تصادفی از', 'میلی‌ثانیه')}${num('delay_max_ms', 'تا', 'میلی‌ثانیه')}${num('scrape_min_interval_ms', 'فاصله‌ی کمینه‌ی دو درخواست', 'میلی‌ثانیه')}${num('scrape_max_per_domain', 'درخواست هم‌زمان هر دامنه', 'عدد')}${num('scrape_backoff_max_s', 'بیشترین استراحت پس از مسدودی', 'ثانیه')}${num('scrape_circuit_after', 'کنار گذاشتن دامنه پس از', 'مسدودی پیاپی')}${num('scrape_circuit_minutes', 'مدت کنار گذاشتن', 'دقیقه')}${num('scrape_max_mb', 'سقف حجم هر پاسخ', 'مگابایت')}</div>
      <div class="mt8">${tog('scrape_rotate_ua', 'User-Agent واقعی و پایدار برای هر دامنه (عوض شدن پس از مسدودی)')}</div><div class="mt8">${tog('respect_robots', 'رعایت robots.txt و Crawl-delay منبع')}</div>
      <div class="field mt12"><label>پراکسی‌ها (چرخشی؛ با «،» جدا کنید)</label><input class="inp ltr" data-pk="scrape_proxies" value="${esc((st.scrape_proxies || []).join(', '))}" placeholder="http://user:pass@host:port" ${canP ? '' : 'disabled'}></div>
      ${canP ? `<button class="btn primary sm" data-act="psave">ذخیره</button>` : ''}
      <div class="note mt12">پس از پاسخ 429 یا 503 یا صفحه‌ی کپچا، همان دامنه به‌طور تصاعدی استراحت می‌کند (با احترام به Retry-After)، هویت مرورگر و پراکسی عوض می‌شود و پس از چند مسدودی پیاپی، دامنه مدتی کنار گذاشته می‌شود تا نشانی شما سیاه نشود. ${pol.ssrf_guard ? 'روی سرور، اسکرپر به نشانی‌های داخلی شبکه دسترسی ندارد.' : ''}</div></div>
      <div class="card"><div class="card-h"><h3>وضعیت دامنه‌ها</h3><span class="sub">از آخرین اجرای استودیو</span>${canP ? '<div class="acts"><button class="btn sm" data-act="preset" data-h="">پاک کردن همه</button></div>' : ''}</div>${tableHTML([{ label: 'دامنه', r: (d) => `<span class="ltr">${esc(d.host)}</span>` }, { label: 'درخواست', num: true, r: (d) => fa(d.requests) }, { label: 'موفق', num: true, r: (d) => fa(d.ok) }, { label: 'وضعیت', r: (d) => d.circuit_open_s ? `<span class="chip err">کنار گذاشته (${fa(Math.ceil(d.circuit_open_s / 60))} دقیقه)</span>` : d.cooldown_s ? `<span class="chip warn">استراحت ${fa(d.cooldown_s)} ثانیه</span>` : '<span class="chip ok">عادی</span>' }, { label: 'آخرین خطا', r: (d) => `<span class="small muted">${esc(d.last_error || '—')}</span>` }, { label: '', r: (d) => canP ? `<button class="btn xs" data-act="preset" data-h="${esc(d.host)}">بازنشانی</button>` : '' }], (pol.domains || []).map((d) => ({ ...d, id: d.host })), { empty: 'هنوز درخواستی از این اجرای استودیو ثبت نشده است' })}</div></div>`;
  };
  bind(c, {
    tab: (el) => { tab = el.dataset.v; draw(); },
    psave: async () => { const body = {}; $$('[data-pk]', c).forEach((el) => { const k = el.dataset.pk; body[k] = el.type === 'checkbox' ? el.checked : k === 'scrape_proxies' ? el.value.split(/[،,]/).map((x) => x.trim()).filter(Boolean) : Number(el.value); }); try { pol = await Sync.api('/api/v3/scrape-policy', { body }); toast('سیاست اسکرپ ذخیره شد.'); drawPol($('#sv', c)); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    preset: async (el) => { try { pol = await Sync.api('/api/v3/scrape-policy', { body: { reset: el.dataset.h } }); drawPol($('#sv', c)); } catch (e) { toast(e.message, { icon: 'alert' }); } },
    scrape: (el) => scrapeDialog(el.dataset.id),
    cal: () => toast('آزمایش زنده: لینک دسته و محصول ← کاوشگر داده ← «استفاده» برای هر فیلد (همان نسخه‌ی پیشین).'),
    mnext: () => { mstep++; draw(); }, mreset: () => { mstep = 0; draw(); },
    mgo: () => { toast('داده‌ی نسخه‌های پیشین در همین پایگاه داده است و هنگام اجرای استودیو خودکار مهاجرت داده می‌شود؛ کاری لازم نیست.', { icon: 'check' }); mstep = 3; draw(); },
  });
  draw();
};
