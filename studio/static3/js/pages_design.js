/* طراحی و خروجی: اسکیماها (سطری/بوم/متن)، استودیوی تصویر، خروجی و انتشار */
'use strict';
const FTYPES = { text: 'متن', longtext: 'متن بلند', number: 'عدد', money: 'مبلغ (تومان)', enum: 'گزینه‌ای', ref: 'ارجاع', images: 'تصاویر', image: 'تصویر', specs: 'جدول مشخصات', bullets: 'فهرست', json: 'ساختار', vehicles: 'فهرست خودرو', bool: 'بله/خیر' };
const SRC_NODES = {
  record: ['پیش‌نویس کاری', '#4F39F6', ['title', 'slug', 'short', 'long', 'vendorDesc', 'specs', 'udo', 'vdo', 'brand', 'pkgKind', 'inc', 'exc']],
  raw: ['داده‌ی خام', '#71717A', ['title', 'text', 'price', 'url', 'specs']],
  taxonomy: ['دسته‌بندی', '#FF7940', ['category', 'pcat', 'group']],
  catalog: ['ساختار پکیج', '#EE2CD1', ['comps', 'slots']],
  price: ['لایه‌ی قیمت', '#C98A00', ['mode', 'model', 'min', 'table', 'guide', 'rules.maxDisc']],
  compat: ['سازگاری', '#16D4B1', ['mode', 'class_ids', 'expanded', 'rule']],
  media: ['استودیوی تصویر', '#EE2CD1', ['clay×1', 'real×2', 'fancy×1']],
  ai: ['تولید AI', '#7C3AED', ['if_empty', 'rewrite', 'always']],
  system: ['سیستم', '#3556DB', ['id', 'updated_at', 'release']],
  const: ['مقدار ثابت', '#71717A', ['at_vendor', 'true', 'active']],
};
const srcSplit = (s) => { if (!s) return [null, null]; if (s === 'system') return ['system', 'id']; const i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; };
const srcLabel = (s) => { const [n, p] = srcSplit(s); return n ? `${SRC_NODES[n]?.[0] || n} › ${p}` : '<span class="faint">بدون منبع</span>'; };
function schemaValue(f, r) {
  const [n, p] = srcSplit(f.src);
  if (!r) return null;
  if (n === 'record') return r[p] ?? null;
  if (n === 'raw') { const raw = recordOut(r, 'raw'); return raw[p] ?? raw.source_title ?? null; }
  if (n === 'taxonomy') return DB.tax.get(r.cat)?.s || null;
  if (n === 'catalog') return p === 'comps' ? (r.comps || []).map((c) => c.slug) : (r.slots || []).map((s) => s.catSlug);
  if (n === 'price') { const it = Price.item(r); if (!r.price?.on) return null; return p === 'mode' ? (it?.model === 'free_min' ? 'from_min' : it?.model) : p === 'min' ? it?.vals?.min ?? null : p === 'table' ? it?.table || null : p === 'rules.maxDisc' ? r.price.rules?.maxDisc ?? null : p === 'guide' ? (it?.vals || null) : it?.model; }
  if (n === 'compat') return p === 'mode' ? (r.compat?.mode === 'all' ? 'all_vehicles' : 'class') : p === 'class_ids' ? r.compat?.legacy || [] : p === 'rule' ? r.compat : `${faDigits(Compat.count(r))} خودرو`;
  if (n === 'media') return (r.images || []).map((i) => i.key);
  if (n === 'ai') return r[f.k] || r.short || '(در صورت خالی بودن با AI تولید می‌شود)';
  if (n === 'system') return p === 'id' ? r.id : r.rel || null;
  if (n === 'const') return p;
  return null;
}

route(/^#\/schemas(?:\/([\w-]+))?(?:\?(.*))?$/, (c, id) => P.schemas(c, id), 'schemas');
P.schemas = (c, sid) => {
  let cur = sid && DB.schemas.get(sid) ? sid : 'sc-svc-final', view = 'rows', sample = null, cv = null;
  const S = () => DB.schemas.get(cur);
  const saveF = (fields, note = 'ویرایش فیلدها') => { const s = S(); DB.schemas.update(cur, { fields, ver: s.ver + (s.dirty ? 0 : 1), dirty: true }); Rev.add({ ent: 'schema', id: cur, title: s.n, changes: [{ f: 'فیلدها', from: faDigits(s.fields.length), to: faDigits(fields.length) }], note }); };
  const sampleRec = () => sample || (S().kind === 'service' ? DB.services.get('svc-9') : S().kind === 'package' ? DB.packages.all()[0] : DB.products.all()[0]);
  const validate = () => { const s = S(), r = sampleRec(); return s.fields.filter((f) => f.req).filter((f) => { const v = schemaValue(f, r); return v == null || v === '' || (Array.isArray(v) && !v.length); }); };
  const outJSON = () => Object.fromEntries(S().fields.map((f) => [f.k, schemaValue(f, sampleRec())]));
  const draw = () => {
    const s = S(), errs = validate();
    c.innerHTML = pageHead({ crumb: ['طراحی و خروجی', 'اسکیماها'], title: 'اسکیماها', sub: 'اسکیما می‌گوید هر رکورد در هر مرحله چه فیلدهایی دارد و هر فیلد از کجا پر می‌شود. سه نما یک داده‌اند: سطری (مثل نسخه‌ی پیشین)، بوم بصری و متن JSON. قالب‌های خروجی روی اسکیما ساخته می‌شوند.', acts: `${seg([['rows', 'سطری', 'list'], ['canvas', 'بوم بصری', 'flow'], ['json', 'متن', 'code']], view, 'view')}${ioButtons('schemas')}<button class="btn primary" data-act="newS">${icon('plus', 16)} اسکیمای تازه</button>` })
      + `<div class="grid" style="grid-template-columns:${view === 'canvas' ? '220px 1fr 300px' : '260px 1fr 340px'};gap:12px"><div class="card"><div class="card-h"><h3>اسکیماها</h3></div><div class="card-b" style="padding:6px">${['product', 'service', 'package'].map((k) => `<div class="tiny muted b" style="padding:8px 8px 4px">${KINDS[k].p}</div>${DB.schemas.all().filter((x) => x.kind === k).map((x) => `<div class="vitem ${x.id === cur ? 'on' : ''}" data-act="pick" data-id="${x.id}"><div class="grow"><b class="small">${esc(x.n)}</b><div class="meta">${x.stage === 'raw' ? 'مرحله‌ی خام' : x.stage === 'final' ? 'کاتالوگ نهایی' : 'پیش‌نویس کاری'} • نسخه‌ی ${fa(x.ver)} • ${fa(x.fields.length)} فیلد</div></div></div>`).join('')}`).join('')}</div></div>
      <div class="card" style="overflow:hidden"><div class="card-h"><h3>${esc(s.n)}</h3><span class="sub">استفاده در: ${(s.used || []).map(esc).join('، ') || '—'}</span><div class="acts"><button class="btn sm" data-act="addF">${icon('plus', 14)} فیلد</button><button class="btn sm ai-btn" data-act="aiS">${icon('sparkles', 14)} پیشنهاد از نمونه</button></div></div><div id="sv"></div></div>
      <div class="card"><div class="card-h"><h3>پیش‌نمایش و اعتبارسنجی</h3></div><div class="card-b"><div class="field"><label>رکورد نمونه</label><input class="inp sm" placeholder="جست‌وجو…" data-in="sq"><div id="sqr" class="row wrap gap4 mt8"></div><div class="small mt8">${recThumb(sampleRec(), 22)} <b>${esc(sampleRec()?.title || '')}</b></div></div>${errs.length ? `<div class="alert err small">${icon('alert', 15)}<div>${fa(errs.length)} فیلد اجباری خالی است: ${errs.map((f) => esc(f.n)).join('، ')}</div></div>` : `<div class="alert ok small">${icon('check', 15)}<div>همه‌ی فیلدهای اجباری پر است.</div></div>`}<pre class="code" style="min-height:0;max-height:420px;font-size:11px">${esc(JSON.stringify(outJSON(), null, 2))}</pre></div></div></div>`;
    const V = $('#sv', c);
    if (view === 'rows') {
      const blocks = [...new Set(s.fields.map((f) => f.b))];
      V.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:30px"></th><th>بلوک</th><th>کلید خروجی</th><th>برچسب</th><th>نوع</th><th>منبع مقدار</th><th style="width:60px">اجباری</th><th style="width:40px"></th></tr></thead><tbody>${blocks.map((b) => s.fields.filter((f) => f.b === b).map((f, i) => `<tr draggable="true" data-fid="${f.id}"><td class="faint" style="cursor:grab">${icon('drag', 14)}</td><td>${i === 0 ? `<b class="small">${esc(b)}</b>` : ''}</td><td><input class="inp sm ltr" data-ch="fk" data-id="${f.id}" value="${esc(f.k)}"></td><td><input class="inp sm" data-ch="fn" data-id="${f.id}" value="${esc(f.n)}"></td><td><select class="inp sm" data-ch="ft" data-id="${f.id}">${Object.entries(FTYPES).map(([k, n]) => `<option value="${k}" ${k === f.t ? 'selected' : ''}>${n}</option>`).join('')}</select></td><td><select class="inp sm" data-ch="fs" data-id="${f.id}"><option value="">—</option>${Object.entries(SRC_NODES).map(([nk, [nn, , ports]]) => `<optgroup label="${nn}">${[...new Set([...ports, ...(srcSplit(f.src)[0] === nk ? [srcSplit(f.src)[1]] : [])])].map((p) => `<option value="${nk === 'system' && p === 'id' ? 'system' : nk + ':' + p}" ${(f.src === nk + ':' + p || (f.src === 'system' && nk === 'system' && p === 'id')) ? 'selected' : ''}>${nn} › ${p}</option>`).join('')}</optgroup>`).join('')}</select></td><td><input type="checkbox" data-ch="fr" data-id="${f.id}" ${f.req ? 'checked' : ''}></td><td><button class="btn xs ghost danger" data-act="delF" data-id="${f.id}">${icon('trash', 12)}</button></td></tr>`).join('')).join('')}</tbody></table></div><div class="card-b note">ردیف‌ها را بکشید تا ترتیب خروجی عوض شود. منبع «تولید AI» یعنی اگر فیلد خالی بود، قالب AI همان فیلد اجرا می‌شود.</div>`;
      let dragId = null;
      $$('tr[data-fid]', V).forEach((tr) => { tr.ondragstart = () => { dragId = tr.dataset.fid; }; tr.ondragover = (e) => { e.preventDefault(); tr.classList.add('dropok'); }; tr.ondragleave = () => tr.classList.remove('dropok'); tr.ondrop = (e) => { e.preventDefault(); const f = [...S().fields]; const from = f.findIndex((x) => x.id === dragId), to = f.findIndex((x) => x.id === tr.dataset.fid); if (from < 0 || to < 0 || from === to) return; const [m] = f.splice(from, 1); m.b = f[to > from ? to - 1 : to]?.b || m.b; f.splice(to, 0, m); saveF(f, 'جابه‌جایی فیلد'); draw(); }; });
    } else if (view === 'canvas') {
      V.innerHTML = `<div class="canvas-wrap" id="scv" style="height:620px"></div>`;
      const used = new Set(s.fields.map((f) => srcSplit(f.src)[0]).filter(Boolean));
      const srcs = Object.keys(SRC_NODES).filter((k) => used.has(k) || ['record', 'ai', 'media'].includes(k));
      let sy = 20; const portsOf = (k) => new Set([...SRC_NODES[k][2], ...s.fields.filter((f) => srcSplit(f.src)[0] === k).map((f) => srcSplit(f.src)[1])]).size; const nodes = srcs.map((k) => { const n = { id: 'src_' + k, kind: 'src', k, x: 20, y: sy }; sy += 60 + portsOf(k) * 27; return n; });
      const blocks = [...new Set(s.fields.map((f) => f.b))];
      let y = 20; blocks.forEach((b) => { nodes.push({ id: 'blk_' + b, kind: 'blk', b, x: 560, y, w: 280 }); y += 64 + s.fields.filter((f) => f.b === b).length * 27; });
      const edges = s.fields.filter((f) => f.src).map((f) => { const [n, p] = srcSplit(f.src); return { from: 'src_' + n, fp: p, to: 'blk_' + f.b, tp: f.k }; });
      const renderNode = (n) => n.kind === 'src' ? `<div class="nh"><span class="dot" style="background:${SRC_NODES[n.k][1]}"></span><span class="grow">${SRC_NODES[n.k][0]}</span></div><div class="nb" style="padding:4px 0">${[...new Set([...SRC_NODES[n.k][2], ...S().fields.filter((f) => srcSplit(f.src)[0] === n.k).map((f) => srcSplit(f.src)[1])])].map((p) => `<div class="cv-port-row"><span class="ltr tiny">${esc(p)}</span><span class="port out side" data-out data-port="${esc(p)}"></span></div>`).join('')}</div>` : `<div class="nh"><span class="ic" style="background:#4F39F622;color:#4F39F6">${icon('columns', 14)}</span><span class="grow">بلوک «${esc(n.b)}»</span></div><div class="nb" style="padding:4px 0">${S().fields.filter((f) => f.b === n.b).map((f) => `<div class="cv-port-row in"><span class="port in side" data-in data-port="${esc(f.k)}"></span><span class="grow small">${esc(f.n)}${f.req ? ' <b style="color:var(--err)">*</b>' : ''}</span><span class="ltr tiny faint">${esc(f.k)}</span></div>`).join('')}</div>`;
      cv = new Canvas($('#scv', V), { nodes, edges, renderNode, nodeW: 300, horiz: true, onChange: () => { const f = S().fields.map((x) => ({ ...x })); for (const x of f) { const e = edges.filter((e) => e.to === 'blk_' + x.b && e.tp === x.k).pop(); const ns = e ? (e.from === 'src_system' && e.fp === 'id' ? 'system' : e.from.slice(4) + ':' + e.fp) : null; x.src = ns; } saveF(f, 'اتصال منبع روی بوم'); setTimeout(() => { const keep = cv.view; draw(); }, 0); } });
      const note = document.createElement('div'); note.className = 'card-b note'; note.textContent = 'از درگاه سمت چپ هر منبع به درگاه فیلد بکشید تا منبعش عوض شود؛ پیوند را انتخاب و Delete کنید تا منبع فیلد خالی شود.'; V.appendChild(note);
    } else {
      const js = { $id: s.id, title: s.n, version: s.ver, entity: s.kind, stage: s.stage, fields: s.fields.map((f) => ({ block: f.b, key: f.k, label: f.n, type: f.t, source: f.src, required: f.req })) };
      V.innerHTML = `<div class="card-b"><textarea class="code" id="sjson" style="min-height:520px">${esc(JSON.stringify(js, null, 2))}</textarea><div class="row mt12"><button class="btn primary" data-act="applyJ">اعمال</button><button class="btn" data-act="cpJ">${icon('copy', 14)} کپی</button><span class="note">قالب استاندارد اسکیما؛ برای ایجنت‌ها (MCP) و درون‌ریزی همین متن به کار می‌رود.</span></div></div>`;
    }
  };
  const upd = (fid, patch) => { saveF(S().fields.map((f) => f.id === fid ? { ...f, ...patch } : f)); draw(); };
  bind(c, {
    view: (el) => { view = el.dataset.v; draw(); }, pick: (el) => { cur = el.dataset.id; sample = null; draw(); },
    fk: (el) => upd(el.dataset.id, { k: el.value.trim() }), fn: (el) => upd(el.dataset.id, { n: el.value }), ft: (el) => upd(el.dataset.id, { t: el.value }), fs: (el) => upd(el.dataset.id, { src: el.value || null }), fr: (el) => upd(el.dataset.id, { req: el.checked }),
    delF: (el) => { saveF(S().fields.filter((f) => f.id !== el.dataset.id), 'حذف فیلد'); draw(); },
    addF: () => { const f = S().fields; saveF([...f, { id: uid('f'), b: f[f.length - 1]?.b || 'عمومی', k: 'new_field', n: 'فیلد تازه', t: 'text', src: null, req: false }], 'افزودن فیلد'); draw(); },
    aiS: () => {
      // تحلیل واقعی یک نمونه‌ی JSON مقصد: کلیدهایی که در اسکیما نیستند با نوع برگرفته از مقدار پیشنهاد می‌شوند
      const typeOf = (v) => (typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'bool' : Array.isArray(v) ? (v.every((x) => typeof x === 'string') ? 'bullets' : 'json') : v && typeof v === 'object' ? 'json' : String(v ?? '').length > 120 ? 'longtext' : 'text');
      const m = modal({ title: 'پیشنهاد اسکیما از نمونه', size: 'lg', body: `<div class="field"><label>یک نمونه‌ی JSON از مقصد (مثلاً یک ردیف از فایل پنل) بچسبانید</label><textarea class="inp ltr code" rows="7" id="sjs" placeholder='{ "slug": "…", "title": "…" }'></textarea></div><div class="row"><button class="btn" data-act="an">${icon('search', 15)} تحلیل نمونه</button></div><div id="sres" class="mt12"></div>` });
      let sug = [];
      bind(m.body, {
        an: () => {
          let o; try { o = JSON.parse($('#sjs', m.body).value); } catch (e) { toast('JSON معتبر نیست.', { icon: 'alert' }); return; }
          if (Array.isArray(o)) o = o[0] || {};
          const have = new Set(S().fields.map((f) => f.k));
          const keys = Object.keys(o || {});
          sug = keys.filter((k) => !have.has(k)).map((k) => ({ k, t: typeOf(o[k]), ex: o[k] }));
          $('#sres', m.body).innerHTML = `<div class="alert ${sug.length ? 'brand' : 'ok'} small">${icon(sug.length ? 'sparkles' : 'check', 15)}<div>${fa(keys.length - sug.length)} کلید با فیلدهای موجود تطبیق شد؛ ${fa(sug.length)} فیلد تازه پیشنهاد می‌شود (نوع از مقدار نمونه).</div></div>${sug.map((x, i) => `<label class="chk small mt8"><input type="checkbox" data-i="${i}" checked> <span class="ltr">${esc(x.k)}</span> <span class="chip">${esc(x.t)}</span> <span class="tiny muted ltr">${esc(JSON.stringify(x.ex).slice(0, 80))}</span></label>`).join('')}${sug.length ? `<div class="row mt12"><button class="btn primary" data-act="addf">${icon('plus', 15)} افزودن فیلدهای انتخاب‌شده</button></div>` : ''}`;
        },
        addf: () => { const pick = $$('#sres input[data-i]', m.body).filter((x) => x.checked).map((x) => sug[+x.dataset.i]); if (!pick.length) return; saveF([...S().fields, ...pick.map((x) => ({ id: uid('f'), b: 'تازه', k: x.k, n: x.k, t: x.t, src: 'record:' + x.k, req: false }))], 'پیشنهاد از نمونه‌ی مقصد'); m.close(); toast(`${fa(pick.length)} فیلد افزوده شد؛ نام فارسی و منبع هر فیلد را کامل کنید.`, { icon: 'check' }); draw(); },
      });
    },
    newS: async () => { const n = await promptBox('اسکیمای تازه', 'نام', 'خدمت — پیش‌نویس کاری'); if (!n) return; const s = DB.schemas.add({ id: uid('sc'), kind: 'service', stage: 'work', n, ver: 1, used: [], fields: DB.schemas.get('sc-svc-final').fields.slice(0, 6).map((f) => ({ ...f, id: uid('f') })) }); cur = s.id; draw(); },
    applyJ: () => { try { const j = JSON.parse($('#sjson', c).value); saveF(j.fields.map((f) => ({ id: uid('f'), b: f.block, k: f.key, n: f.label, t: f.type, src: f.source, req: !!f.required })), 'ویرایش متنی'); DB.schemas.update(cur, { n: j.title }); toast('اعمال شد.'); draw(); } catch (e) { toast('JSON نامعتبر: ' + e.message, { icon: 'alert' }); } },
    cpJ: () => copyText($('#sjson', c).value),
    sq: debounce((el) => { const q = normFa(el.value); const col = DB[KINDS[S().kind].col]; $('#sqr', c).innerHTML = q.length < 2 ? '' : col.all().filter((r) => normFa(r.title).includes(q)).slice(0, 6).map((r) => `<button class="chip" style="border:0;cursor:pointer" data-act="spk" data-id="${r.id}">${esc(r.title)}</button>`).join(''); }, 200),
    spk: (el) => { sample = colOf(el.dataset.id).get(el.dataset.id); draw(); },
  });
  draw();
};

/* ---------- خروجی و انتشار ---------- */
route(/^#\/outputs(?:\?(.*))?$/, (c, q) => P.outputs(c, new URLSearchParams(q || '')), 'outputs');
P.outputs = (c, qs) => {
  let tab = qs.get('wizard') ? 'wizard' : 'templates', step = 0, wTpls = new Set(['tp1', 'tp2']), result = null;
  const recsFor = (t) => t.kind === 'vehicle' ? [] : DB[KINDS[t.kind].col].all();
  const pending = () => [...wTpls].flatMap((tid) => { const t = DB.templates.get(tid); return recsFor(t).filter((r) => r.stage === 'ready' || (r.stage === 'live' && r.dirty)); });
  const draw = () => {
    c.innerHTML = pageHead({ crumb: ['طراحی و خروجی', 'خروجی و انتشار'], title: 'خروجی و انتشار', sub: 'بسته‌ی خروجی همان ساختار خروجی‌های پیشین را دارد: JSON، CSV و Excel (با برگه‌های specifications و info) به‌همراه پوشه‌ی تصاویر و ZIP. فایل‌های services.json و service-packages.json فعلی، کاتالوگ نهایی r1 هستند. قالب خروجی = اسکیما + شکل فایل + مسیر و نام‌گذاری + فیلتر مرحله. انتشار گروهی همه‌ی «آماده‌ی انتشار»ها را با یک یا چند قالب در یک بسته‌ی نسخه‌دار (r۲، r۳…) می‌سازد و مرحله‌شان «منتشرشده» می‌شود. خروجی تکی هر رکورد از صفحه‌ی خودش است.', acts: `<button class="btn primary" data-act="wiz">${icon('rocket', 16)} انتشار گروهی تازه</button>` })
      + tabsHTML([['templates', 'قالب‌های خروجی', DB.templates.size], ['releases', 'انتشارها', DB.releases.size], ['wizard', 'جادوی انتشار']], tab) + '<div id="ov"></div>';
    const V = $('#ov', c);
    if (tab === 'templates') V.innerHTML = `<div class="grid g2">${DB.templates.all().map((t) => `<div class="card card-b"><div class="row"><b>${esc(t.n)}</b><span class="grow"></span><span class="chip ltr">${esc(t.fmt)}</span></div><div class="kv small mt8"><div>موجودیت</div><div>${t.kind === 'vehicle' ? 'خودروها' : KINDS[t.kind].p}</div><div>اسکیما</div><div>${t.schema ? `<a href="#/schemas/${t.schema}">${esc(DB.schemas.get(t.schema)?.n)}</a>` : 'ساختار ثابت'}</div><div>شکل سازگاری</div><div>${{ class: 'قالب پنل (کلاس)', expanded: 'فهرست خودروها', matrix: 'ماتریس', '-': '—' }[t.compat]}</div><div>قیمت</div><div>${{ base: 'حالت و حداقل', all: 'همه‌ی قلم‌ها و جدول نرخ', guide: 'راهنمای قیمت', 'per-vehicle': 'به ازای هر خودرو', '-': '—' }[t.price]}</div><div>مسیر فایل</div><div class="ltr" style="text-align:right">${esc(t.path)}</div>${t.imgs ? `<div>تصاویر</div><div class="ltr" style="text-align:right">${esc(t.imgs)}</div>` : ''}<div>فیلتر</div><div>${t.filter.length ? t.filter.map(stageBadge).join(' ') : 'همه'}</div></div><div class="row mt12"><button class="btn sm" data-act="prev" data-id="${t.id}">${icon('eye', 14)} پیش‌نمایش</button><button class="btn sm" data-act="dl" data-id="${t.id}">${icon('download', 14)} خروجی همین حالا</button></div></div>`).join('')}<div class="card card-b" style="border-style:dashed;display:grid;place-items:center;cursor:pointer" data-act="newT">${icon('plus', 20)}<div class="small">قالب تازه</div></div></div>`;
    else if (tab === 'releases') V.innerHTML = `<div class="card">${tableHTML([{ label: 'انتشار', r: (r) => `<b>${esc(r.n)}</b>` }, { label: 'زمان', r: (r) => fdate(r.ts) }, { label: 'سازنده', r: (r) => esc(r.by) }, { label: 'محتوا', r: (r) => Object.entries(r.counts).filter(([, v]) => v).map(([k, v]) => `${fa(v)} ${KINDS[k].n}`).join('، ') }, { label: 'تغییر', r: (r) => `<span style="color:var(--ok)">+${fa(r.diff.add)}</span> • <span style="color:var(--warn)">~${fa(r.diff.chg)}</span> • <span style="color:var(--err)">−${fa(r.diff.del)}</span>` }, { label: 'حجم', r: (r) => r.size }, { label: '', r: (r) => `${(r.files || []).map((x) => `<a class="btn xs" href="${x.files.zip}" title="${esc(x.name)}">${icon('download', 12)} ${KINDS[x.kind].n}</a>`).join(' ')} <button class="btn xs" data-act="man" data-id="${r.id}">manifest</button>` }], DB.releases.all().slice().reverse())}</div>`;
    else {
      const steps = ['انتخاب قالب‌ها', 'مرور تغییرات', 'اعتبارسنجی', 'انتشار'];
      const pd = pending(), evs = pd.map((r) => ({ r, e: Eval.run(r) })), bad = evs.filter((x) => x.e.blocked);
      const add = pd.filter((r) => !r.rel), chg = pd.filter((r) => r.rel);
      V.innerHTML = `<div class="card card-b"><div class="stepper mb12">${steps.map((s, i) => `${i ? '<span class="step-sep"></span>' : ''}<span class="step ${i < step ? 'done' : ''} ${i === step ? 'cur' : ''}"><span class="n">${i < step ? '✓' : faDigits(i + 1)}</span>${s}</span>`).join('')}</div>`
        + (step === 0 ? `<div class="grid g2">${DB.templates.all().filter((t) => t.kind !== 'vehicle').map((t) => { const n = recsFor(t).filter((r) => r.stage === 'ready' || (r.stage === 'live' && r.dirty)).length; return `<label class="example row" style="cursor:pointer"><input type="checkbox" data-ch="wt" data-id="${t.id}" ${wTpls.has(t.id) ? 'checked' : ''}><div class="grow"><b class="small">${esc(t.n)}</b><div class="tiny muted">${KINDS[t.kind].p} • ${t.fmt.toUpperCase()}</div></div><span class="chip ${n ? 'brand' : ''}">${fa(n)} آماده</span></label>`; }).join('')}</div><div class="note mt12">فقط رکوردهای «آماده‌ی انتشار» و رکوردهای منتشرشده‌ای که پیش‌نویس تازه دارند وارد بسته می‌شوند. برای آزمایش، چند رکورد را در فهرست به «آماده‌ی انتشار» ببرید.</div><div class="row mt12"><button class="btn primary" data-act="next" ${pd.length ? '' : 'disabled'}>ادامه (${fa(pd.length)} رکورد)</button></div>`
        : step === 1 ? `<div class="grid g3 mb12"><div class="card kpi"><div><b style="color:var(--ok)">+${fa(add.length)}</b><span>تازه</span></div></div><div class="card kpi"><div><b style="color:var(--warn)">~${fa(chg.length)}</b><span>تغییرکرده نسبت به ${esc(DB.releases.all().slice(-1)[0].id)}</span></div></div><div class="card kpi"><div><b style="color:var(--err)">−۰</b><span>حذف</span></div></div></div>${tableHTML([{ label: 'رکورد', r: (r) => `<a href="#/r/${r.id}/diff">${esc(r.title)}</a>` }, { label: 'نوع', r: (r) => KINDS[r.kind].n }, { label: 'تغییر', r: (r) => r.rel ? `<span class="chip warn">تغییر (${fa(Rev.of(r.id).length)} ریویژن)</span>` : '<span class="chip ok">تازه</span>' }, { label: 'مرحله', r: (r) => stageBadge(r.stage) }], pd.slice(0, 80))}<div class="row mt12"><button class="btn" data-act="back">قبلی</button><button class="btn primary" data-act="next">اعتبارسنجی</button></div>`
        : step === 2 ? `${bad.length ? `<div class="alert err">${icon('alert', 16)}<div>${fa(bad.length)} رکورد معیار اجباری را رد می‌کنند و از بسته کنار گذاشته می‌شوند: ${bad.slice(0, 6).map((x) => `<a href="#/r/${x.r.id}/eval">${esc(x.r.title)}</a>`).join('، ')}</div></div>` : `<div class="alert ok">${icon('check', 16)}<div>همه‌ی ${fa(pd.length)} رکورد اعتبارسنجی اسکیما و چارچوب ارزیابی را گذراندند.</div></div>`}<div class="kv small mt12"><div>بسته</div><div class="ltr" style="text-align:right">releases/r${fa(DB.releases.size + 1)}/</div><div>فایل‌ها</div><div>${[...wTpls].map((t) => `<span class="ltr chip">${esc(DB.templates.get(t).path)}</span>`).join(' ')} <span class="ltr chip">manifest.json</span></div><div>پس از انتشار</div><div>Webhook «release.created» به پنل ادمین</div></div><div class="row mt12"><button class="btn" data-act="back">قبلی</button><button class="btn primary" data-act="pub" ${pd.length - bad.length ? '' : 'disabled'}>${icon('rocket', 15)} انتشار ${fa(pd.length - bad.length)} رکورد</button></div>`
        : `<div class="alert ok">${icon('check', 16)}<div>${esc(result?.n || '')} ساخته شد: ${fa(result?.diff.add || 0)} تازه، ${fa(result?.diff.chg || 0)} تغییر. رکوردها «منتشرشده» شدند و نسخه‌ی کاتالوگشان قفل شد.</div></div><div class="row mt12 wrap">${(result?.files || []).map((x) => `<a class="btn primary" href="${x.files.zip}">${icon('download', 15)} ${esc(x.name)}.zip</a><a class="btn sm" href="${x.files.json}">JSON</a><a class="btn sm" href="${x.files.xlsx}">Excel</a>`).join('')}<button class="btn" data-act="man" data-id="${result?.id}">${icon('download', 15)} manifest</button><button class="btn" data-act="tabR">فهرست انتشارها</button></div>`) + '</div>';
    }
  };
  bind(c, {
    tab: (el) => { tab = el.dataset.v; draw(); }, wiz: () => { tab = 'wizard'; step = 0; draw(); }, tabR: () => { tab = 'releases'; draw(); },
    wt: (el) => { el.checked ? wTpls.add(el.dataset.id) : wTpls.delete(el.dataset.id); draw(); }, next: () => { step++; draw(); }, back: () => { step--; draw(); },
    pub: async (el) => {
      const pd = pending().filter((r) => !Eval.run(r).blocked), id = 'r' + (DB.releases.size + 1);
      if (el) el.disabled = true;
      let srv;
      try { await Sync.flush(); srv = await Sync.api('/api/v3/ui/release', { body: { ids: pd.map((r) => r.id), title: `${id} — انتشار گروهی` } }); }
      catch (e) { toast('انتشار ناموفق بود: ' + e.message, { icon: 'alert' }); if (el) el.disabled = false; return; }
      const counts = { service: 0, package: 0, product: 0 }; pd.forEach((r) => counts[r.kind]++);
      const add = pd.filter((r) => !r.rel).length;
      result = DB.releases.add({ id, n: `${id} — انتشار گروهی`, ts: Date.now(), by: Auth.user?.name || 'سیستم', counts, diff: { add, chg: pd.length - add, del: 0 }, tpls: [...wTpls], files: srv.releases, size: srv.releases.map((x) => `${KINDS[x.kind].p} r${faDigits(x.number)}`).join('، ') || '—' });
      Jobs.quick('release', `ساخت بسته‌ی ${id}`).done();
      const snaps = Store.load('catsnap', {}); pd.forEach((r) => { const tp = DB.templates.get([...wTpls].find((t) => DB.templates.get(t)?.kind === r.kind)); const snap = { rel: id, file: tp?.path || 'export.json', data: recordOut(colOf(r.id).get(r.id), 'work', tp?.compat === 'class' ? 'class' : 'expanded') }; CAT.set(r.id, snap); snaps[r.id] = snap; colOf(r.id).update(r.id, { rel: id, dirty: false }); setStage(colOf(r.id).get(r.id), 'live', 'انتشار ' + id); }); Store.save('catsnap', snaps);
      Log.add('ok', `انتشار ${id}: ${fa(pd.length)} رکورد`, 'system'); step = 3; draw();
    },
    man: (el) => { const r = DB.releases.get(el.dataset.id); download(`${r.id}-manifest.json`, JSON.stringify({ release: r.id, created_at: new Date(r.ts).toISOString(), by: r.by, counts: r.counts, diff: r.diff, templates: r.tpls.map((t) => DB.templates.get(t)?.path) }, null, 2)); },
    prev: (el) => { const t = DB.templates.get(el.dataset.id); const recs = recsFor(t).filter((r) => !t.filter.length || t.filter.includes(r.stage)).slice(0, 2); modal({ title: 'پیش‌نمایش «' + esc(t.n) + '»', size: 'xl', body: `${t.kind !== 'vehicle' ? outputPackageHTML(t.path.split('/').pop().replace('.json', ''), recsFor(t).length, null, null, t.kind !== 'product') : ''}<div class="section-title">نمونه‌ی ردیف‌ها</div><div class="small muted mb8">${fa(recsFor(t).filter((r) => !t.filter.length || t.filter.includes(r.stage)).length)} رکورد مطابق فیلتر • دو نمونه‌ی اول:</div><pre class="code" style="max-height:420px">${esc(JSON.stringify(t.kind === 'vehicle' ? DB.units.all().slice(0, 2).map((u) => ({ slug: u.s, name: Veh.name(u), path: Veh.path(u) })) : recs.map((r) => recordOut(r, 'work', t.compat === 'class' ? 'class' : 'expanded')), null, 2))}</pre>` }); },
    dl: (el) => { const t = DB.templates.get(el.dataset.id); const recs = recsFor(t).filter((r) => !t.filter.length || t.filter.includes(r.stage)); download(t.path.split('/').pop().replace('{category}', 'all').replace('.xlsx', '.json'), JSON.stringify(t.kind === 'vehicle' ? DB.units.all().map((u) => ({ slug: u.s, path: Veh.path(u) })) : recs.map((r) => recordOut(r, 'work', t.compat === 'class' ? 'class' : 'expanded')), null, 1)); Log.add('info', `خروجی قالب «${t.n}» (${fa(recs.length)} رکورد)`, 'ui'); },
    newT: () => modal({ title: 'قالب خروجی تازه', size: 'lg', body: `<div class="grid g2"><div class="field"><label>نام</label><input class="inp" id="tn" value="خدمات برای اپ مشتریان"></div><div class="field"><label>موجودیت</label><select class="inp" id="tk"><option value="service">خدمات</option><option value="package">پکیج‌ها</option><option value="product">محصولات</option></select></div><div class="field"><label>اسکیما</label><select class="inp" id="ts">${DB.schemas.all().map((s) => `<option value="${s.id}">${esc(s.n)}</option>`).join('')}</select></div><div class="field"><label>قالب فایل</label><select class="inp" id="tf"><option>json</option><option>csv</option><option>xlsx</option></select></div><div class="field"><label>مسیر</label><input class="inp ltr" id="tp" value="app/services.json"></div><div class="field"><label>نام تصویر</label><input class="inp ltr" id="ti" value="app/img/{slug}.webp"></div></div>`, foot: [{ label: 'ساخت', cls: 'primary', on: ({ body }) => { const v = (x) => $('#' + x, body).value; DB.templates.add({ id: uid('tp'), n: v('tn'), kind: v('tk'), schema: v('ts'), fmt: v('tf'), compat: 'expanded', price: 'base', filter: ['ready', 'live'], path: v('tp'), imgs: v('ti') }); draw(); } }, { label: 'انصراف' }] }),
  });
  draw();
};
