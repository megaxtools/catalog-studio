/* بوم بصری مشترک برای جریان کار و طراح اسکیما: کشیدن گره‌ها، وصل کردن درگاه‌ها، جابه‌جایی و بزرگ‌نمایی.
   گره‌ها و پیوندها مال صفحه‌ی صدازننده‌اند؛ بوم فقط نمایش و تعامل را انجام می‌دهد. */
(function () {
  const P = window.P;
  P.Canvas = function (stage, opt) {
    const self = this;
    let pan = { x: opt.pan ? opt.pan.x : 30, y: opt.pan ? opt.pan.y : 20 }, zoom = 1, sel = null, selLink = null;
    stage.innerHTML = `<div class="world"><svg class="links"></svg><div class="nodes"></div></div><div class="canvas-tools">
      <button class="btn xs" data-cv="zin">+</button><button class="btn xs" data-cv="zout">−</button><button class="btn xs" data-cv="fit">نمای کامل</button></div>`;
    const world = stage.querySelector('.world'), svg = stage.querySelector('svg.links'), layer = stage.querySelector('.nodes');
    const apply = () => { world.style.transform = `translate(${pan.x}px,${pan.y}px) scale(${zoom})`; };
    const pt = (ev) => { const r = stage.getBoundingClientRect(); return { x: (ev.clientX - r.left - pan.x) / zoom, y: (ev.clientY - r.top - pan.y) / zoom }; };

    const portPos = (el) => {
      const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
      return { x: (r.left + r.width / 2 - s.left - pan.x) / zoom, y: (r.top + r.height / 2 - s.top - pan.y) / zoom, side: el.dataset.side || (el.classList.contains('out') ? 'right' : 'left') };
    };
    const ctrl = (p, d) => ({ right: [p.x + d, p.y], left: [p.x - d, p.y], top: [p.x, p.y - d], bottom: [p.x, p.y + d] }[p.side]);
    const pathD = (a, b) => { const d = Math.max(40, Math.hypot(b.x - a.x, b.y - a.y) / 2.4); const c1 = ctrl(a, d), c2 = ctrl(b, d); return `M${a.x},${a.y} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${b.x},${b.y}`; };
    const findPort = (nid, port, dir) => layer.querySelector(`.gnode[data-id="${nid}"] .port.${dir}[data-port="${port}"]`) || layer.querySelector(`.gnode[data-id="${nid}"] .port.${dir}`);

    self.drawLinks = () => {
      svg.innerHTML = opt.links().map((l, i) => {
        const a = findPort(l.a, l.ap, 'out'), b = findPort(l.b, l.bp, 'in');
        if (!a || !b) return '';
        const pa = portPos(a), pb = portPos(b);
        const lab = opt.linkLabel ? opt.linkLabel(l) : '';
        return `<path d="${pathD(pa, pb)}" data-li="${i}" class="${selLink === i ? 'on' : ''}"/>${lab ? `<text x="${(pa.x + pb.x) / 2}" y="${(pa.y + pb.y) / 2 - 4}" text-anchor="middle">${P.esc(lab)}</text>` : ''}`;
      }).join('');
    };
    self.render = () => {
      layer.innerHTML = opt.nodes().map((n) => `<div class="gnode ${sel === n.id ? 'on' : ''} ${opt.nodeClass ? opt.nodeClass(n) : ''}" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px">${opt.renderNode(n)}</div>`).join('');
      self.drawLinks();
    };
    self.select = (id) => { sel = id; selLink = null; layer.querySelectorAll('.gnode').forEach((g) => g.classList.toggle('on', g.dataset.id === id)); self.drawLinks(); opt.onSelect && opt.onSelect(id); };
    self.highlight = (map) => { layer.querySelectorAll('.gnode').forEach((g) => { g.classList.remove('run', 'fail'); if (map[g.dataset.id]) g.classList.add(map[g.dataset.id]); }); };

    // کشیدن گره، پیوند تازه و جابه‌جایی صفحه
    let drag = null;
    stage.addEventListener('mousedown', (ev) => {
      const port = ev.target.closest('.port.out');
      const node = ev.target.closest('.gnode');
      const path = ev.target.closest('path[data-li]');
      if (ev.target.closest('.canvas-tools')) return;
      if (path) { selLink = +path.dataset.li; sel = null; self.render(); opt.onSelect && opt.onSelect(null); return; }
      if (port && node) { ev.preventDefault(); drag = { t: 'link', from: node.dataset.id, port: port.dataset.port || 'out', a: portPos(port) }; return; }
      if (node && ev.target.closest('.gh')) {
        const n = opt.nodes().find((x) => x.id === node.dataset.id); const p = pt(ev);
        drag = { t: 'node', n, dx: p.x - n.x, dy: p.y - n.y, el: node, moved: false }; self.select(n.id); return;
      }
      if (node) { self.select(node.dataset.id); return; }
      drag = { t: 'pan', sx: ev.clientX - pan.x, sy: ev.clientY - pan.y }; selLink = null; self.select(null);
    });
    window.addEventListener('mousemove', (ev) => {
      if (!drag || !stage.isConnected) return;
      if (drag.t === 'node') { const p = pt(ev); drag.n.x = Math.round(p.x - drag.dx); drag.n.y = Math.round(p.y - drag.dy); drag.el.style.left = drag.n.x + 'px'; drag.el.style.top = drag.n.y + 'px'; drag.moved = true; self.drawLinks(); }
      else if (drag.t === 'pan') { pan.x = ev.clientX - drag.sx; pan.y = ev.clientY - drag.sy; apply(); }
      else if (drag.t === 'link') { const p = pt(ev); self.drawLinks(); svg.insertAdjacentHTML('beforeend', `<path class="tmp" d="${pathD(drag.a, { x: p.x, y: p.y, side: 'left' })}"/>`); }
    });
    window.addEventListener('mouseup', (ev) => {
      if (!drag || !stage.isConnected) { drag = null; return; }
      if (drag.t === 'link') {
        const inp = ev.target.closest && ev.target.closest('.port.in'); const node = inp && inp.closest('.gnode');
        if (inp && node && node.dataset.id !== drag.from) opt.connect({ a: drag.from, ap: drag.port, b: node.dataset.id, bp: inp.dataset.port || 'in' });
        self.drawLinks();
      }
      if (drag.t === 'node' && drag.moved) opt.onChange && opt.onChange();
      drag = null;
    });
    stage.addEventListener('wheel', (ev) => { ev.preventDefault(); const r = stage.getBoundingClientRect(); const mx = ev.clientX - r.left, my = ev.clientY - r.top; const z = Math.min(1.6, Math.max(0.4, zoom * (ev.deltaY < 0 ? 1.1 : 0.9))); pan.x = mx - ((mx - pan.x) * z) / zoom; pan.y = my - ((my - pan.y) * z) / zoom; zoom = z; apply(); }, { passive: false });
    stage.addEventListener('click', (ev) => { const b = ev.target.closest('[data-cv]'); if (!b) return; if (b.dataset.cv === 'zin') zoom = Math.min(1.6, zoom * 1.15); if (b.dataset.cv === 'zout') zoom = Math.max(0.4, zoom / 1.15); if (b.dataset.cv === 'fit') { self.fit(); return; } apply(); self.drawLinks(); });
    stage.addEventListener('dragover', (ev) => ev.preventDefault());
    stage.addEventListener('drop', (ev) => { ev.preventDefault(); const t = ev.dataTransfer.getData('text/plain'); if (t && opt.onDrop) { const p = pt(ev); opt.onDrop(t, Math.round(p.x - 90), Math.round(p.y - 16)); } });
    const onKey = (ev) => {
      if (!stage.isConnected) { window.removeEventListener('keydown', onKey); return; }
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        if (selLink != null && opt.deleteLink) { opt.deleteLink(selLink); selLink = null; self.render(); }
        else if (sel && opt.deleteNode) { opt.deleteNode(sel); sel = null; self.render(); opt.onSelect && opt.onSelect(null); }
      }
    };
    window.addEventListener('keydown', onKey);
    self.fit = () => {
      const ns = [...layer.querySelectorAll('.gnode')]; if (!ns.length) return;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      ns.forEach((g) => { const x = parseFloat(g.style.left), y = parseFloat(g.style.top); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + g.offsetWidth); y1 = Math.max(y1, y + g.offsetHeight); });
      const W = stage.clientWidth, H = stage.clientHeight;
      zoom = Math.max(0.45, Math.min(1, (W - 50) / (x1 - x0), (H - 70) / (y1 - y0)));
      pan = { x: (W - (x1 - x0) * zoom) / 2 - x0 * zoom, y: 50 - y0 * zoom };
      apply(); self.drawLinks();
    };
    apply(); self.render(); requestAnimationFrame(() => self.fit());
    window.addEventListener('resize', () => stage.isConnected && self.drawLinks());
    return self;
  };
  // پالت کشیدنی
  P.paletteItem = (type, label, color) => `<div class="pal-item" draggable="true" data-pal="${type}" ondragstart="event.dataTransfer.setData('text/plain','${type}')"><i style="background:${color}"></i>${label}</div>`;
})();
