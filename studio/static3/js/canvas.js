/* بوم بصری مشترک (جریان کار و اسکیما): کشیدن گره، اتصال درگاه‌ها، جابه‌جایی صفحه، بزرگ‌نمایی */
'use strict';
class Canvas {
  constructor(wrap, o) {
    this.w = wrap; this.o = o; this.nodes = o.nodes; this.edges = o.edges;
    this.view = o.view || { x: 40, y: 20, k: 0.85 }; this.sel = null; this.selE = null; this.hit = o.hit || null;
    wrap.innerHTML = `<div class="cv-layer"><svg class="cv-svg"></svg><div class="cv-nodes"></div></div><div class="cv-tools"><button class="btn sm icon" data-z="1" title="بزرگ‌نمایی">${icon('plus', 15)}</button><button class="btn sm icon" data-z="-1" title="کوچک‌نمایی">${icon('chevD', 15)}</button><button class="btn sm" data-z="0">اندازه‌ی مناسب</button></div>`;
    this.L = $('.cv-layer', wrap); this.S = $('.cv-svg', wrap); this.N = $('.cv-nodes', wrap);
    this.bindEvents(); this.render(); setTimeout(() => this.fit(), 30);
  }
  apply() { this.L.style.transform = `translate(${this.view.x}px,${this.view.y}px) scale(${this.view.k})`; }
  render() {
    this.N.innerHTML = this.nodes.map((n) => `<div class="cv-node ${this.sel === n.id ? 'sel' : ''} ${this.hit ? (this.hit.nodes.has(n.id) ? 'hit' : 'miss') : ''}" data-node="${n.id}" style="left:${n.x}px;top:${n.y}px;${n.w ? 'width:' + n.w + 'px' : ''}">${this.o.renderNode(n)}</div>`).join('');
    this.apply(); this.drawEdges();
  }
  portPos(nodeId, key) {
    const el = this.N.querySelector(`[data-node="${nodeId}"] [data-port="${key}"]`); const nd = this.nodes.find((n) => n.id === nodeId);
    if (!el || !nd) return null;
    const ne = this.N.querySelector(`[data-node="${nodeId}"]`);
    let x = el.offsetLeft + el.offsetWidth / 2, y = el.offsetTop + el.offsetHeight / 2, p = el.offsetParent;
    while (p && p !== ne) { x += p.offsetLeft; y += p.offsetTop; p = p.offsetParent; }
    return { x: nd.x + x, y: nd.y + y };
  }
  path(a, b, horiz) {
    if (horiz) { const dx = Math.max(40, Math.abs(b.x - a.x) / 2); return `M${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`; }
    const dy = Math.max(30, Math.abs(b.y - a.y) / 2); return `M${a.x} ${a.y} C ${a.x} ${a.y + dy}, ${b.x} ${b.y - dy}, ${b.x} ${b.y}`;
  }
  drawEdges(temp) {
    const h = this.o.horiz;
    this.S.innerHTML = this.edges.map((e, i) => { const a = this.portPos(e.from, e.fp || 'out'), b = this.portPos(e.to, e.tp || 'in'); if (!a || !b) return ''; const cls = [this.o.edgeClass ? this.o.edgeClass(e) : '', this.selE === i ? 'sel' : '', this.hit && this.hit.edges.has(i) ? 'hit' : ''].join(' '); return `<path d="${this.path(a, b, h)}" class="${cls}" data-edge="${i}"/>${e.label ? `<text x="${(a.x + b.x) / 2 + 6}" y="${(a.y + b.y) / 2}" font-size="11" fill="var(--muted)" font-family="IRANYekanX">${esc(e.label)}</text>` : ''}`; }).join('') + (temp ? `<path d="${this.path(temp.a, temp.b, h)}" style="stroke:var(--brand);stroke-dasharray:5 4"/>` : '');
  }
  toLocal(ev) { const r = this.w.getBoundingClientRect(); return { x: (ev.clientX - r.left - this.view.x) / this.view.k, y: (ev.clientY - r.top - this.view.y) / this.view.k }; }
  fit() {
    if (!this.nodes.length) return;
    const xs = this.nodes.map((n) => n.x), ys = this.nodes.map((n) => n.y), r = this.w.getBoundingClientRect();
    const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + (this.o.nodeW || 260), minY = Math.min(...ys) - 30, maxY = Math.max(...ys) + 180;
    const k = clamp(Math.min(r.width / (maxX - minX), r.height / (maxY - minY)), 0.35, 1.1);
    this.view = { k, x: (r.width - (maxX - minX) * k) / 2 - minX * k, y: 20 - minY * k + Math.max(0, (r.height - (maxY - minY) * k) / 2) }; this.apply();
  }
  bindEvents() {
    let mode = null, start = null, node = null, link = null;
    this.w.addEventListener('mousedown', (ev) => {
      const z = ev.target.closest('[data-z]'); if (z) { const d = +z.dataset.z; if (!d) this.fit(); else { this.view.k = clamp(this.view.k * (d > 0 ? 1.2 : 0.83), 0.3, 1.8); this.apply(); } return; }
      const out = ev.target.closest('[data-out]');
      if (out) { const nd = out.closest('[data-node]').dataset.node; link = { from: nd, fp: out.dataset.port, a: this.portPos(nd, out.dataset.port) }; mode = 'link'; ev.preventDefault(); return; }
      const ne = ev.target.closest('[data-node]');
      if (ne && !ev.target.closest('input,select,textarea,button')) { node = this.nodes.find((n) => n.id === ne.dataset.node); start = { mx: ev.clientX, my: ev.clientY, x: node.x, y: node.y, moved: false }; mode = 'node'; ev.preventDefault(); return; }
      const pe = ev.target.closest('[data-edge]');
      if (pe) { this.selE = +pe.dataset.edge; this.sel = null; this.render(); this.o.onSelect && this.o.onSelect(null, this.edges[this.selE]); return; }
      if (ev.target === this.w || ev.target.closest('.cv-layer') && !ne) { mode = 'pan'; start = { mx: ev.clientX, my: ev.clientY, x: this.view.x, y: this.view.y }; this.w.classList.add('panning'); }
    });
    const move = (ev) => {
      if (mode === 'pan') { this.view.x = start.x + ev.clientX - start.mx; this.view.y = start.y + ev.clientY - start.my; this.apply(); }
      if (mode === 'node') { const dx = (ev.clientX - start.mx) / this.view.k, dy = (ev.clientY - start.my) / this.view.k; if (Math.abs(dx) + Math.abs(dy) > 3) start.moved = true; node.x = Math.round((start.x + dx) / 10) * 10; node.y = Math.round((start.y + dy) / 10) * 10; const el = this.N.querySelector(`[data-node="${node.id}"]`); el.style.left = node.x + 'px'; el.style.top = node.y + 'px'; this.drawEdges(); }
      if (mode === 'link') { this.drawEdges({ a: link.a, b: this.toLocal(ev) }); }
    };
    const up = (ev) => {
      if (mode === 'node') { if (!start.moved) { this.sel = node.id; this.selE = null; this.render(); this.o.onSelect && this.o.onSelect(node); } else this.o.onChange && this.o.onChange(); }
      if (mode === 'link') { const inp = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-in]'); if (inp) { const to = inp.closest('[data-node]').dataset.node; if (to !== link.from) { this.edges.push({ from: link.from, fp: link.fp, to, tp: inp.dataset.port, label: link.fp === 'yes' ? 'بله' : link.fp === 'no' ? 'خیر' : '' }); this.o.onChange && this.o.onChange(); } } this.drawEdges(); }
      if (mode === 'pan') this.w.classList.remove('panning');
      mode = null;
    };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
    App.unsub.push(() => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); });
    this.w.addEventListener('wheel', (ev) => { ev.preventDefault(); const r = this.w.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top, k0 = this.view.k, k = clamp(k0 * (ev.deltaY < 0 ? 1.1 : 0.9), 0.3, 1.8); this.view.x = mx - (mx - this.view.x) * (k / k0); this.view.y = my - (my - this.view.y) * (k / k0); this.view.k = k; this.apply(); }, { passive: false });
    this.w.addEventListener('dragover', (ev) => ev.preventDefault());
    this.w.addEventListener('drop', (ev) => { ev.preventDefault(); const t = ev.dataTransfer.getData('text/node'); if (!t) return; const p = this.toLocal(ev); this.o.onDropNew && this.o.onDropNew(t, Math.round(p.x / 10) * 10, Math.round(p.y / 10) * 10); });
    const key = (ev) => { if (!document.body.contains(this.w)) return; if ((ev.key === 'Delete' || ev.key === 'Backspace') && !ev.target.closest('input,textarea,select')) { if (this.selE != null) { this.edges.splice(this.selE, 1); this.selE = null; } else if (this.sel) { const id = this.sel; this.nodes.splice(this.nodes.findIndex((n) => n.id === id), 1); for (let i = this.edges.length - 1; i >= 0; i--) if (this.edges[i].from === id || this.edges[i].to === id) this.edges.splice(i, 1); this.sel = null; } this.render(); this.o.onChange && this.o.onChange(); } };
    document.addEventListener('keydown', key); App.unsub.push(() => document.removeEventListener('keydown', key));
  }
}
