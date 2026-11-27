/* پردازش و اتوماسیون: جریان‌های کار (بوم بصری و اجرای آزمایشی)، چارچوب‌های ارزیابی، مرکز ورود داده */
(function () {
  const P = window.P, V = P.V, esc = P.esc, E = P.E;
  const WF = () => P.S.persist.workflows;
  const kindName = (k) => (E.KINDS[k] ? E.KINDS[k].pl : k === 'vehicle' ? 'خودروها' : k);

  P.pages.workflows = {
    title: 'جریان‌های کار', crumb: 'موتور اتوماسیون داخلی: هر بخش، از داده‌ی خام تا انتشار', sec: 'workflows',
    top: () => `<button class="btn primary sm" data-act="wnew" ${P.can('workflows', 'create') ? '' : 'disabled'}>${P.icon('plus')} جریان تازه</button>`,
    render() {
      return `<div class="grid g3">${WF().map((w) => `<div class="card"><div class="card-h"><h3>${esc(w.n)}</h3><span class="sp"></span>${w.active ? P.chip('ok', 'فعال') : P.chip('idle', 'خاموش')}</div>
        <div class="card-b"><div class="tags"><span class="tag">${kindName(w.kind)}</span><span class="tag">${P.fa(w.nodes.length)} گام</span><span class="tag">شروع: ${esc(P.nodeName(w.nodes[0].op))}</span></div>
        <div class="flow-steps mt">${w.nodes.slice(0, 6).map((n, i) => `${i ? '<span class="arr">←</span>' : ''}<span class="fs">${esc(P.nodeName(n.op))}</span>`).join('')}${w.nodes.length > 6 ? '<span class="arr">…</span>' : ''}</div>
        <div class="btns mt"><a class="btn sm primary" href="#/workflows/${w.id}">${P.icon('edit', 15)} طراحی</a><button class="btn sm" data-act="wtog" data-id="${w.id}">${w.active ? 'خاموش کن' : 'روشن کن'}</button></div></div></div>`).join('')}
        <div class="card"><div class="card-b stack"><b>درباره‌ی موتور جریان کار</b><div class="small muted">رویدادها (ورود، ویرایش، تغییر وضعیت، زمان‌بندی، Webhook) جریان را شروع می‌کنند. هر گام یک کار استودیو (AI، تصویر، ارزیابی، وضعیت، خروجی) یا شرط و بازبینی انسانی است. ابزارهای بیرونی مثل n8n از راه Webhook و API وصل می‌شوند، ولی لازم نیستند.</div></div></div></div>`;
    },
    act: {
      wtog: (el) => { const w = WF().find((x) => x.id === el.dataset.id); w.active = !w.active; P.log(w.active ? 'روشن کردن جریان' : 'خاموش کردن جریان', w.n); P.save(); P.rerender(); },
      wnew: () => P.prompt('نام جریان تازه', '', (n) => { const w = { id: P.uid('wf'), n, kind: 'service', active: false, nodes: [{ id: 'n1', op: 'manual', x: 60, y: 40, cfg: {} }], links: [] }; WF().push(w); P.save(); P.go('#/workflows/' + w.id); }),
    },
  };

  /* ---------------- طراح جریان کار ---------------- */
  let cv = null;
  const wui = (P.S.ui.wf = { sel: null, log: null });
  const cur = () => WF().find((w) => w.id === P.params().id);
  const nodeHtml = (n) => {
    const [tk, t] = P.nodeTypeOf(n.op);
    const cond = n.op === 'condition' || n.op === 'evaluate' && false;
    const desc = n.op === 'condition' ? n.cfg.label || n.cfg.expr : n.op === 'set_status' ? 'وضعیت: ' + P.statusName(n.cfg.status) : n.op === 'media_gen' ? (P.MEDIA_MODES.find((m) => m[0] === n.cfg.mode) || [0, ''])[1] + '، ' + P.fa(n.cfg.count || 1) + ' تصویر' : n.op === 'evaluate' ? 'چارچوب ' + kindName(n.cfg.framework) : n.op === 'ai_fill' ? 'فیلد: ' + (n.cfg.field || '') : n.op === 'review' ? 'نقش: ' + ((P.S.persist.roles.find((r) => r.id === n.cfg.role) || {}).n || '') : Object.values(n.cfg || {})[0] || '';
    return `${tk !== 'trigger' ? '<span class="port in s-top" data-side="top" data-port="in"></span>' : ''}
      <div class="gh"><i style="background:${t.c}"></i>${esc(P.nodeName(n.op))}<span class="sp"></span><span class="xs muted">${t.n}</span></div><div class="gb">${esc(desc)}</div>
      ${cond ? '' : ''}${n.op === 'condition' ? '<span class="port out s-bottom p2 yes" data-side="bottom" data-port="yes" title="بله"></span><span class="port out s-right no" data-side="right" data-port="no" title="خیر" style="top:50%"></span>' : '<span class="port out s-bottom" data-side="bottom" data-port="out"></span>'}`;
  };
  const toLinks = (w) => w.links.map(([a, b, lab]) => ({ a, ap: lab || 'out', b, bp: 'in' }));
  P.pages.workflow = {
    title: (p) => { const w = WF().find((x) => x.id === p.id); return w ? w.n : 'جریان کار'; },
    crumb: 'گام‌ها را از پالت بکشید، از درگاه پایین هر گام به بالای گام بعد وصل کنید؛ Delete پیوند یا گام انتخاب‌شده را حذف می‌کند', sec: 'workflows',
    top: (p) => `<a class="btn sm" href="#/workflows">${P.icon('chev')} فهرست</a><select class="inp sm" style="width:150px" data-change="wkind">${P.opts([['product', 'محصولات'], ['service', 'خدمات'], ['package', 'پکیج‌ها'], ['vehicle', 'خودروها']], (WF().find((x) => x.id === p.id) || {}).kind)}</select><button class="btn soft sm" data-act="wrun">${P.icon('play', 15)} اجرای آزمایشی</button><button class="btn primary sm" data-act="wsave">${P.icon('check')} ذخیره</button>`,
    render() {
      const w = cur(); if (!w) return '<div class="card"><div class="empty">پیدا نشد</div></div>';
      return `<div class="canvas-wrap"><div class="palette">${Object.entries(P.NODE_TYPES).map(([k, t]) => `<h4>${t.n}</h4>${t.items.map(([op, n]) => P.paletteItem(op, n, t.c)).join('')}`).join('')}</div>
        <div class="stage" id="stage"></div><div class="inspector" id="insp"></div></div>`;
    },
    mount(view, p) {
      const w = cur(); if (!w) return;
      wui.sel = null; wui.log = null;
      cv = new P.Canvas(document.getElementById('stage'), {
        nodes: () => w.nodes, links: () => toLinks(w), renderNode: nodeHtml,
        linkLabel: (l) => (l.ap === 'yes' ? 'بله' : l.ap === 'no' ? 'خیر' : ''),
        connect: (l) => { w.links = w.links.filter((x) => !(x[0] === l.a && (x[2] || 'out') === l.ap)); w.links.push([l.a, l.b, l.ap === 'out' ? undefined : l.ap]); cv.drawLinks(); },
        deleteLink: (i) => w.links.splice(i, 1),
        deleteNode: (id) => { w.nodes = w.nodes.filter((n) => n.id !== id); w.links = w.links.filter((l) => l[0] !== id && l[1] !== id); },
        onSelect: (id) => { wui.sel = id; this.insp(); },
        onDrop: (op, x, y) => { const n = { id: 'n' + Date.now().toString(36), op, x, y, cfg: op === 'condition' ? { expr: 'score >= 80', label: 'شرط تازه' } : op === 'set_status' ? { status: 'review' } : {} }; w.nodes.push(n); cv.render(); cv.select(n.id); },
      });
      if (p.q && p.q.e) setTimeout(() => this.run(p.q.e), 50);
      this.insp();
    },
    insp() {
      const w = cur(), el = document.getElementById('insp'); if (!el) return;
      const n = w.nodes.find((x) => x.id === wui.sel);
      const logHtml = wui.log ? `<h3 class="mt">نتیجه‌ی اجرای آزمایشی</h3><div class="hint">روی: ${esc(wui.log.title)}</div><div class="runlog">${wui.log.steps.map((s) => `<div class="st"><span>${s.ok === false ? '❌' : s.ok === 'wait' ? '⏸️' : '✅'}</span><div><b>${esc(s.n)}</b><div class="xs muted">${esc(s.msg || '')}</div></div></div>`).join('')}</div>` : '';
      if (!n) { el.innerHTML = `<h3>${esc(w.n)}</h3><div class="field"><label>نام</label><input class="inp sm" data-change="wname" value="${esc(w.n)}"></div><div class="hint mt-s">یک گام را برای تنظیم انتخاب کنید. با «اجرای آزمایشی»، جریان روی یک رکورد واقعی از همین بخش شبیه‌سازی می‌شود بدون آن‌که چیزی ذخیره شود.</div>
        <div class="field mt"><label>رکورد آزمایشی</label><select class="inp sm" id="wsample">${P.opts((E.KINDS[w.kind] ? E.list(w.kind) : []).slice(0, 60).map((e) => [e.id, e.title]))}</select></div>${logHtml}`; return; }
      const [, t] = P.nodeTypeOf(n.op);
      const f = (k, label, type = 'text', opts) => `<div class="field mt-s"><label>${label}</label>${opts ? `<select class="inp sm" data-change="ncfg" data-k="${k}">${P.opts(opts, n.cfg[k])}</select>` : type === 'area' ? `<textarea class="inp sm" data-change="ncfg" data-k="${k}">${esc(n.cfg[k] || '')}</textarea>` : `<input class="inp sm ${type === 'mono' ? 'ltr mono' : ''}" data-change="ncfg" data-k="${k}" value="${esc(n.cfg[k] == null ? '' : n.cfg[k])}">`}</div>`;
      let cfg = '';
      if (n.op === 'condition') cfg = f('label', 'عنوان شرط') + f('expr', 'عبارت شرط', 'mono') + '<div class="hint">متغیرها: images، score، blocked، status، compat (تعداد خودرو)، price (دارد/ندارد)، و هر فیلد رکورد مثل fields.long.length</div>';
      else if (n.op === 'set_status') cfg = f('status', 'وضعیت تازه', 'text', P.STATUSES.map(([s, x]) => [s, x])) + f('note', 'یادداشت');
      else if (n.op === 'media_gen') cfg = f('mode', 'نوع تصویر', 'text', P.MEDIA_MODES.map(([k, x]) => [k, x])) + f('count', 'تعداد');
      else if (n.op === 'ai_fill') cfg = f('field', 'فیلد') + f('prompt', 'دستور', 'area');
      else if (n.op === 'evaluate') cfg = f('framework', 'چارچوب', 'text', [['product', 'محصولات'], ['service', 'خدمات'], ['package', 'پکیج‌ها'], ['vehicle', 'خودروها']]);
      else if (n.op === 'review' || n.op === 'approve') cfg = f('role', 'نقش بازبین', 'text', P.S.persist.roles.map((r) => [r.id, r.n])) + f('sla', 'مهلت (ساعت)');
      else if (n.op === 'webhook' || n.op === 'webhook_in') cfg = f('url', 'نشانی', 'mono') + '<div class="hint">برای اتصال به n8n یا هر سرویس دیگر</div>';
      else if (n.op === 'schedule') cfg = f('cron', 'زمان‌بندی', 'mono');
      else cfg = Object.keys(n.cfg || {}).map((k) => f(k, k)).join('') || '<div class="hint">این گام تنظیم ندارد.</div>';
      el.innerHTML = `<h3><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${t.c}"></i> ${esc(P.nodeName(n.op))}</h3>${cfg}<button class="btn danger sm mt" data-act="ndel">${P.icon('trash', 14)} حذف گام</button>${logHtml}`;
    },
    run(eid) {
      const w = cur(); const kind = w.kind;
      const sel = document.getElementById('wsample');
      const e = E.KINDS[kind] ? P.clone(E.get(kind, eid || (sel && sel.value) || E.list(kind)[0].id)) : null;
      if (!e) { P.toast('برای این بخش رکورد آزمایشی نیست'); return; }
      const steps = [], hl = {}; let node = w.nodes.find((n) => P.nodeTypeOf(n.op)[0] === 'trigger') || w.nodes[0]; let guard = 0; let ev = null;
      const ctx = () => ({ images: (e.media || []).length, score: ev ? ev.score : 0, blocked: ev ? ev.blocked : false, status: e.status, compat: P.Compat.resolve(e.compat, e).length, price: P.Price.defined(e.price), fields: e.fields });
      while (node && guard++ < 30) {
        let msg = '', ok = true, port = 'out';
        if (node.op === 'condition') { let r = false; try { r = !!Function(...Object.keys(ctx()), 'return (' + node.cfg.expr + ')')(...Object.values(ctx())); } catch (x) { msg = 'عبارت نامعتبر'; ok = false; } port = r ? 'yes' : 'no'; msg = msg || `${node.cfg.expr} ← ${r ? 'بله' : 'خیر'}`; }
        else if (node.op === 'evaluate') { ev = P.Eval.run(e, node.cfg.framework || kind); msg = `امتیاز ${P.fa(ev.score)}${ev.blocked ? '، خطای اجباری دارد' : ''}`; }
        else if (node.op === 'set_status') { e.status = node.cfg.status; msg = 'وضعیت ← ' + P.statusName(e.status); }
        else if (node.op === 'media_gen') { const c = +node.cfg.count || 1; for (let i = 0; i < c; i++) e.media = [...(e.media || []), { mode: node.cfg.mode, seed: e.slug + i }]; msg = `${P.fa(c)} تصویر (شبیه‌سازی)`; }
        else if (node.op === 'ai_fill') { msg = `فیلد ${node.cfg.field || ''} با AI پیشنهاد شد (شبیه‌سازی)`; if (node.cfg.field && (e.fields[node.cfg.field] || '').length < 160) e.fields[node.cfg.field] = (e.fields[node.cfg.field] || '') + ' '.repeat(160); }
        else if (node.op === 'review' || node.op === 'approve') { ok = 'wait'; msg = 'منتظر تصمیم انسانی؛ در صف بازبینی قرار می‌گیرد'; }
        else msg = 'انجام شد (شبیه‌سازی)';
        steps.push({ n: P.nodeName(node.op), msg, ok }); hl[node.id] = ok === false ? 'fail' : 'run';
        if (ok === 'wait') break;
        const nx = w.links.find((l) => l[0] === node.id && (l[2] || 'out') === port) || (port === 'out' ? null : null);
        node = nx ? w.nodes.find((n) => n.id === nx[1]) : null;
      }
      steps.push({ n: 'پایان', msg: 'وضعیت نهایی: ' + P.statusName(e.status), ok: true });
      wui.log = { title: e.title, steps }; wui.sel = null; cv.highlight(hl); this.insp();
    },
    act: {
      wsave: () => { P.log('ذخیره‌ی جریان کار', cur().n); P.save(); P.toast('جریان کار ذخیره شد', 'ok'); },
      wrun: () => P.pages.workflow.run(),
      ndel: () => { const w = cur(); w.nodes = w.nodes.filter((n) => n.id !== wui.sel); w.links = w.links.filter((l) => l[0] !== wui.sel && l[1] !== wui.sel); wui.sel = null; cv.render(); P.pages.workflow.insp(); },
    },
    change: {
      ncfg: (el) => { const n = cur().nodes.find((x) => x.id === wui.sel); n.cfg[el.dataset.k] = el.value; cv.render(); cv.select(n.id); },
      wname: (el) => { cur().n = el.value; document.getElementById('pt').textContent = el.value; },
      wkind: (el) => { cur().kind = el.value; P.pages.workflow.insp(); },
    },
  };

  /* ---------------- چارچوب‌های ارزیابی ---------------- */
  const eui = (P.S.ui.ev = { k: 'service' });
  P.pages.evaluation = {
    title: 'چارچوب‌های ارزیابی', crumb: 'معیارهای تأیید هر بخش؛ نتیجه، وضعیت رکورد را پیشنهاد می‌دهد', sec: 'evaluation',
    render() {
      const k = eui.k, fw = P.S.persist.frameworks[k], ed = P.can('evaluation', 'edit');
      const recs = k === 'vehicle' ? V.units.slice(0, 600) : E.list(k);
      const res = recs.map((e) => P.Eval.run(e, k));
      const dist = {}; res.forEach((r) => (dist[r.status] = (dist[r.status] || 0) + 1));
      const failBy = fw.criteria.map((c) => [c, res.filter((r) => !r.results.find((x) => x.c.id === c.id).ok).length]);
      return `<div class="row mb"><div class="seg">${[['product', 'محصولات'], ['service', 'خدمات'], ['package', 'پکیج‌ها'], ['vehicle', 'خودروها']].map(([x, n]) => `<button class="${k === x ? 'on' : ''}" data-act="ek" data-k="${x}">${n}</button>`).join('')}</div></div>
        <div class="grid g-side"><div class="card"><div class="card-h"><h3>معیارها</h3><span class="sp"></span>
            <label class="row small">حد قبولی <input class="inp sm ltr" type="number" style="width:70px" data-change="epass" value="${fw.pass}" ${ed ? '' : 'disabled'}></label>
            <label class="check small"><input type="checkbox" data-change="ehuman" ${fw.human ? 'checked' : ''} ${ed ? '' : 'disabled'}> تأیید نهایی انسانی</label></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>معیار</th><th>نوع بررسی</th><th>فیلد / مقدار</th><th>وزن</th><th>اجباری</th><th>رد شده</th><th></th></tr></thead><tbody>
          ${failBy.map(([c, n], i) => `<tr><td><input class="inp sm" data-change="ec" data-i="${i}" data-f="n" value="${esc(c.n)}" ${ed ? '' : 'disabled'}></td>
            <td><select class="inp sm" data-change="ec" data-i="${i}" data-f="ck" ${ed ? '' : 'disabled'}>${P.opts(P.Eval.CHECKS, c.ck)}</select></td>
            <td class="row" style="gap:4px"><input class="inp sm ltr" style="width:110px" data-change="ec" data-i="${i}" data-f="f" value="${esc(c.f || '')}" placeholder="فیلد" ${ed ? '' : 'disabled'}><input class="inp sm ltr" style="width:70px" data-change="ec" data-i="${i}" data-f="v" value="${esc(c.v == null ? '' : c.v)}" placeholder="مقدار" ${ed ? '' : 'disabled'}></td>
            <td><input class="inp sm ltr" type="number" style="width:64px" data-change="ec" data-i="${i}" data-f="w" value="${c.w}" ${ed ? '' : 'disabled'}></td>
            <td><input type="checkbox" data-change="ec" data-i="${i}" data-f="block" ${c.block ? 'checked' : ''} ${ed ? '' : 'disabled'}></td>
            <td>${P.num(n)} <span class="xs muted">از ${P.num(recs.length)}</span></td><td><button class="btn ghost xs icon" data-act="edel" data-i="${i}" ${ed ? '' : 'disabled'}>${P.icon('trash', 13)}</button></td></tr>`).join('')}
          </tbody></table></div><div class="card-b"><button class="btn sm" data-act="eadd" ${ed ? '' : 'disabled'}>${P.icon('plus', 14)} معیار تازه</button> <button class="btn ai sm">${P.icon('spark', 14)} معیار داوری AI</button></div></div>
          <div class="stack"><div class="card"><div class="card-h"><h3>نتیجه روی داده‌ی فعلی</h3><span class="sub">${P.num(recs.length)} رکورد</span></div><div class="card-b stack">
            ${P.STATUSES.filter(([s]) => dist[s]).map(([s, n, c]) => `<div class="row">${P.chip(c, n)}<span class="sp"></span><b>${P.num(dist[s])}</b></div><div class="prog"><i style="width:${(dist[s] / recs.length) * 100}%"></i></div>`).join('')}
            <div class="hint">قاعده: خطای اجباری ← «نیازمند اصلاح»؛ امتیاز کمتر از حد ← «در انتظار بررسی»؛ قبول و بدون تأیید انسانی ← «تأییدشده».</div></div></div>
            <div class="card"><div class="card-b small"><b>چرخه‌ی وضعیت</b><div class="flow-steps mt-s">${P.STATUSES.map(([s, n], i) => `${i ? '<span class="arr">←</span>' : ''}<span class="fs">${n}</span>`).join('')}</div></div></div></div></div>`;
    },
    act: {
      ek: (el) => { eui.k = el.dataset.k; P.rerender(); },
      eadd: () => { P.S.persist.frameworks[eui.k].criteria.push({ id: P.uid('c'), n: 'معیار تازه', ck: 'filled', f: 'short', w: 10 }); P.save(); P.rerender(); },
      edel: (el) => { P.S.persist.frameworks[eui.k].criteria.splice(+el.dataset.i, 1); P.save(); P.rerender(); },
    },
    change: {
      ec: (el) => { const c = P.S.persist.frameworks[eui.k].criteria[+el.dataset.i]; const f = el.dataset.f; c[f] = el.type === 'checkbox' ? el.checked : f === 'w' ? +el.value : f === 'v' && el.value !== '' && !isNaN(el.value) ? +el.value : el.value; P.log('ویرایش چارچوب ارزیابی', kindName(eui.k)); P.save(); P.rerender(); },
      epass: (el) => { P.S.persist.frameworks[eui.k].pass = +el.value; P.save(); P.rerender(); },
      ehuman: (el) => { P.S.persist.frameworks[eui.k].human = el.checked; P.save(); P.rerender(); },
    },
  };

  /* ---------------- مرکز ورود داده ---------------- */
  P.pages.import = {
    title: 'ورود داده', crumb: 'هر راه ورود، برای هر بخش؛ همه به «داده‌ی خام» می‌رسند و از جریان کار عبور می‌کنند', sec: 'import',
    render() {
      const card = (ic, t, d, btn, act) => `<div class="card"><div class="card-b stack"><div class="row"><div class="stat" style="padding:0"><div class="bub">${P.icon(ic, 22)}</div></div><b>${t}</b></div><div class="small muted">${d}</div><button class="btn sm ${act === 'migrate' ? 'primary' : ''}" data-act="${act}">${btn}</button></div></div>`;
      return `<div class="grid g3">
        ${card('file', 'فایل (Excel، CSV، JSON)', 'برای هر بخش (خودرو، محصول، خدمت، پکیج، دسته، قیمت) فایل نمونه و راهنمای ستون دارد؛ سرستون‌ها خودکار یا با AI نگاشت می‌شوند.', 'ورود فایل', 'file')}
        ${card('globe', 'اسکرپر', 'استخراج از صفحه‌ی دسته‌بندی یا محصول فروشگاه‌ها و سایت‌های خدمات، با راهبردهای نسخه‌ی ۲ (HTML، مرورگر، AI). برای خدمات هم قابل استفاده است.', 'استخراج تازه', 'scrape')}
        ${card('spark', 'تولید با هوش مصنوعی', 'ساخت داده‌ی خام بدون منبع بیرونی، بر اساس شرح و اسکیمای مقصد؛ همیشه با برچسب «تولید AI» و نیازمند بازبینی.', 'شروع', 'ai')}
        ${card('bot', 'ایجنت‌ها از راه MCP', 'ایجنت‌ها (Claude، Codex و …) با ابزارهای MCP همان کارهای رابط را انجام می‌دهند: ورود، ویرایش، تصویر، ارزیابی، خروجی.', 'تنظیمات MCP', 'mcp')}
        ${card('plug', 'API', 'هر کاری از رابط با API هم ممکن است؛ کلید API برای هر کاربر یا سرویس، با همان دسترسی نقش.', 'مستندات API', 'api')}
        ${card('history', 'انتقال از نسخه‌ی ۲.۱', 'محصولات، بانک‌های تمیز، خودروها، برندها، دسته‌ها، اسکیماها، الگوها و ریویژن‌ها از پایگاه داده‌ی ۲.۱ منتقل می‌شوند؛ نسخه‌ی قبلی دست نمی‌خورد.', 'جادوی انتقال', 'migrate')}
      </div>
      <div class="card mt"><div class="card-h"><h3>کارهای اخیر</h3></div><div class="card-b tight">${P.S.persist.jobs.slice(0, 15).map((j) => `<div class="entity-row"><span>${esc(j.n)}</span><span class="sp"></span><span class="xs muted">${P.jtime(j.at)}</span>${j.status === 'done' ? P.chip('ok', 'انجام شد') : P.chip('run', 'در صف')}</div>`).join('') || '<div class="empty">کاری نیست</div>'}</div></div>`;
    },
    act: {
      file: () => {
        const l = P.openLayer('modal', `${P.modalHead('ورود فایل')}<div class="card-b stack">
          <div class="field"><label>بخش مقصد</label><select class="inp">${P.opts([['vehicle', 'بانک خودروها (برند، مدل، تیپ و ویژگی‌ها)'], ['service', 'خدمات'], ['package', 'پکیج‌ها'], ['product', 'محصولات'], ['taxonomy', 'گروه‌ها و دسته‌ها'], ['price', 'جدول قیمت']], 'service')}</select></div>
          <div class="rule-group" style="text-align:center;padding:28px">${P.icon('upload', 28)}<div>فایل را این‌جا رها کنید</div><div class="hint">xlsx، csv یا json — نمونه‌ی همین فایل‌ها در docs/v3/sources</div></div>
          <div class="btns"><button class="btn sm">دریافت فایل نمونه</button><button class="btn sm">راهنمای ستون‌ها</button><button class="btn ai sm">${P.icon('spark', 14)} نگاشت سرستون با AI</button></div>
          <div class="alert">پیش از ورود، پیش‌نمایش نگاشت، ردیف‌های تکراری (بر اساس اسلاگ) و ردیف‌های نیازمند بازبینی نشان داده می‌شود. ورود افزایشی است و چیزی را پاک نمی‌کند.</div></div>
          <div class="modal-f"><button class="btn primary" data-act="close-layer">تحلیل فایل</button><button class="btn" data-act="close-layer">انصراف</button></div>`);
        return l;
      },
      scrape: () => P.toast('همان استخراج نسخه‌ی ۲ با منابع و راهبردها؛ مقصد می‌تواند هر بخش باشد'),
      ai: () => P.toast('از دکمه‌ی «ساخت با AI» در فهرست هر بخش'),
      mcp: () => P.go('#/settings'), api: () => P.go('#/settings'),
      migrate: () => {
        const steps = [['اتصال به پایگاه داده‌ی ۲.۱', 'data/studio.db (فقط خواندنی)'], ['بانک خودروها', '۱۸۶ برند، مدل‌ها و تیپ‌ها؛ تطبیق با اسلاگ'], ['برندها و دسته‌های مرجع', 'ref_brands، ref_categories ← درخت کالا'], ['بانک‌های تمیز و محصولات', 'wb_products با سازگاری، تصاویر و ریویژن‌ها'], ['داده‌ی خام', 'datasets و items بدون تغییر'], ['اسکیماها و الگوهای خروجی', 'به اسکیمای مرحله‌ی «کاتالوگ» محصولات'], ['گزارش', 'موارد تطبیق‌نیافته برای بازبینی']];
        P.openLayer('modal', `${P.modalHead('انتقال از نسخه‌ی ۲.۱')}<div class="card-b stack">${steps.map(([t, d], i) => `<div class="row"><span class="tag p">${P.fa(i + 1)}</span><div><b>${t}</b><div class="hint">${d}</div></div></div>`).join('')}
          <div class="alert ok">انتقال قابل تکرار است: اجرای دوباره فقط موارد تازه یا تغییرکرده را می‌آورد و برای هر رکورد شناسه‌ی نسخه‌ی ۲ نگه داشته می‌شود.</div></div><div class="modal-f"><button class="btn primary" data-act="close-layer">شروع (در نسخه‌ی اصلی)</button><button class="btn" data-act="close-layer">بستن</button></div>`);
      },
    },
  };
})();
