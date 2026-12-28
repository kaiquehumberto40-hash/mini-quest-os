// Janela 3D: canvas → textura, com barra de arrastar, redimensionar, minimizar e fechar.
import * as THREE from 'three';
import { settings, on } from '../core/state.js';
import { sfx } from '../core/audio.js';
import { Manip } from '../core/pointers.js';
import { UI, theme, rr } from './canvas-ui.js';

export const UNIT = 0.00133; // metros por unidade lógica
const BAR = 64, SS = 1.35, V = () => new THREE.Vector3();
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

export class Panel {
  /** draw(ui, w, h, painel); chrome=false para painéis do sistema. */
  constructor(os, { w = 960, h = 640, draw, chrome = true, unit = UNIT, bg = true, title = '', min = [520, 380], max = [1500, 980], order = 0, priority = 0, onClose, onResize, radius = 40, face = true, overlay = false }) {
    Object.assign(this, { os, w, h, drawFn: draw, chrome, unit, bg, title, min, max, onClose, onResize, radius, priority, face });
    this.canvas = document.createElement('canvas'); this.ctx = this.canvas.getContext('2d'); this.ui = new UI(this.ctx, this);
    this.group = new THREE.Group(); this.multi = true; this.dirty = true; this.opacity = 0; this.goal = 1; this.sc = 1; this.press = new Map(); this.regionHover = new Map(); this.dead = false; this.timers = new Set();
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: !overlay, side: THREE.DoubleSide, uniforms: { map: { value: null }, o: { value: 0 }, b: { value: 1 } }, vertexShader: VS,
      fragmentShader: `uniform sampler2D map;uniform float o,b;varying vec2 u;void main(){vec4 c=texture2D(map,u);if(c.a<.004)discard;gl_FragColor=vec4(c.rgb*b,c.a*o);
        #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); this.mesh.renderOrder = 100 + order; this.group.add(this.mesh); os.engine.scene.add(this.group);
    this.manip = new Manip(this.group, os.engine, { rotate: false, face, scale: [0.45, 2.2], minDist: 0.6, maxDist: 7 });
    this.off = [on('settings', () => this.redraw())]; os.pointers.add(this); this.alloc();
  }
  get total() { return this.h + (this.chrome ? BAR : 0); }
  alloc() {
    const T = this.total; this.canvas.width = Math.round(this.w * SS); this.canvas.height = Math.round(T * SS); this.tex?.dispose();
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.tex.premultiplyAlpha = false; this.mat.uniforms.map.value = this.tex;
    this.mesh.scale.set(this.w * this.unit, T * this.unit, 1); this.dirty = true;
  }
  resize(w, h) { this.w = Math.round(THREE.MathUtils.clamp(w, this.min[0], this.max[0])); this.h = Math.round(THREE.MathUtils.clamp(h, this.min[1], this.max[1])); this.alloc(); this.onResize?.(this.w, this.h); }
  redraw() { this.dirty = true; }
  every(ms, fn) { const t = setInterval(() => { fn?.(); this.redraw(); }, ms); this.timers.add(t); return t; }
  paint() {
    this.dirty = false; const c = this.ctx, ui = this.ui, t = theme(); c.setTransform(SS, 0, 0, SS, 0, 0); c.clearRect(0, 0, this.w, this.total); ui.begin();
    if (this.bg) { const g = c.createLinearGradient(0, 0, this.w * 0.3, this.h); g.addColorStop(0, t.a); g.addColorStop(1, t.b); rr(c, 2, 2, this.w - 4, this.h - 4, this.radius); c.fillStyle = g; c.fill(); const l = c.createLinearGradient(0, 0, 0, this.h); l.addColorStop(0, t.line); l.addColorStop(1, 'rgba(120,160,220,.07)'); c.strokeStyle = l; c.lineWidth = 2.5; c.stroke(); }
    c.save(); try { this.drawFn(ui, this.w, this.h, this); } catch (e) { console.error('[painel ' + this.title + ']', e); ui.begin(); c.restore(); c.save(); ui.text('Algo deu errado: ' + e.message, 40, 80, { size: 22, max: this.w - 80 }); } c.restore();
    if (this.chrome) this.#bar(c, ui, t);
    this.tex.needsUpdate = true;
  }
  #bar(c, ui, t) {
    const y = this.h + 10, m = this.w / 2, solid = 'rgba(18,24,38,.9)', s = ui.region('$drag', m - 190, this.h + 2, 270, BAR - 4, { sys: 'drag' });
    ui.card(m - 180, y + 14, 250, 14, { r: 7, fill: s.hover || this.manip.held ? '#fff' : 'rgba(255,255,255,.55)' });
    for (const [id, ic, x, fn] of [['$min', 'min', m + 88, () => this.os.windows.minimize(this)], ['$close', 'x', m + 140, () => this.os.windows.close(this)]]) { const h = ui.region(id, x, y - 4, 48, 48, { click: fn, clickable: true }); ui.card(x + 2, y - 2, 44, 44, { r: 22, fill: h.hover ? (id === '$close' ? '#d13d4b' : settings.accent) : solid }); ui.icon(ic, x + 24, y + 20, 22, '#fff', 2.4); }
    const r = ui.region('$size', this.w - 84, this.h - 34, 84, BAR + 32, { sys: 'size' }); c.strokeStyle = r.hover || this.sizing ? '#fff' : 'rgba(255,255,255,.55)'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.arc(this.w - 40, this.h - 34, 50, 0.25, 1.32); c.stroke();
  }
  // ---- alvo de ponteiro
  enabled() { return this.goal > 0 && this.opacity > 0.4 && this.group.visible; }
  local(point) { const p = this.mesh.worldToLocal(point.clone()); return [(p.x + 0.5) * this.w, (0.5 - p.y) * this.total]; }
  raycast(r, p, captured) {
    this.mesh.updateWorldMatrix(true, false); const n = new THREE.Vector3(0, 0, 1).transformDirection(this.mesh.matrixWorld), o = this.mesh.getWorldPosition(V()), dn = r.ray.direction.dot(n);
    if (Math.abs(dn) < 1e-4) return null; const d = o.sub(r.ray.origin).dot(n) / dn; if (d < 0.02) return null;
    const point = r.ray.at(d, V()), [x, y] = this.local(point); if (!captured && (x < 0 || y < 0 || x > this.w || y > this.total)) return null;
    const reg = this.ui.at(x, y); if (!captured && !reg && (!this.bg || y > this.h)) return null;
    return { distance: d, point, x, y, region: reg, clickable: !!reg?.clickable, key: this.title + reg?.id };
  }
  #hot() { const s = new Set([...this.regionHover.values()]); const a = [...s].join(), b = [...this.ui.hot].join(); if (a !== b) { this.ui.hot = s; this.redraw(); return true; } }
  hover(p, h) { const id = h.region?.click || h.region?.drag || h.region?.sys ? h.region.id : null, prev = this.regionHover.get(p); if (id === prev) return; if (id) this.regionHover.set(p, id); else this.regionHover.delete(p); if (this.#hot() && id && p.kind !== 'touch') sfx('hover'); }
  leave(p) { this.regionHover.delete(p); this.#hot(); }
  down(p, h) {
    this.os.windows.focus(this); const r = h.region, s = { x: h.x, y: h.y, r, lx: h.x, ly: h.y, p }; this.press.set(p, s);
    if (h.second || (this.chrome && this.press.size === 2 && ![...this.press.values()].some(q => q.mode === 'slide'))) { for (const q of this.press.values()) { if (!q.held) { q.held = true; q.mode = 'move'; this.manip.begin(q.p, q === s ? h.point : q.point); } } sfx('grab'); return; }
    s.point = h.point.clone(); this.ui.down = r?.id || null; this.redraw();
    if (r?.sys === 'drag') { s.mode = 'move'; s.held = true; this.manip.begin(p, h.point); sfx('grab'); }
    else if (r?.sys === 'size') { s.mode = 'size'; this.sizing = true; s.w0 = this.w; s.h0 = this.h; const g = this.group; s.tl = this.mesh.localToWorld(new THREE.Vector3(-0.5, 0.5, 0)); s.q = g.quaternion.clone(); sfx('grab'); }
    else if (r?.drag) { s.mode = 'slide'; r.drag(h.x - r.fx, h.y - r.y, 'down', p); }
  }
  move(p, h) {
    const s = this.press.get(p); if (!s || !h || s.held) return;
    if (s.mode === 'size') { const inv = s.q.clone().invert(), v = h.point.clone().sub(s.tl).applyQuaternion(inv).divideScalar(this.unit * this.group.scale.x); s.nw = THREE.MathUtils.clamp(v.x + 20, ...[this.min[0], this.max[0]]); s.nh = THREE.MathUtils.clamp(-v.y - 6, this.min[1], this.max[1]); this.mesh.scale.set(s.nw * this.unit, (s.nh + BAR) * this.unit, 1); this.#anchor(s, s.nw, s.nh + BAR); return; }
    if (s.mode === 'slide') { const r = this.ui.regions.find(q => q.id === s.r.id) || s.r; r.drag?.(h.x - r.fx, h.y - r.y, 'move', p); return; }
    const sc = s.r?.scroll && this.ui.scrolls[s.r.scroll];
    if (sc && (s.mode === 'scroll' || Math.abs(h.y - s.y) > (p.kind === 'hand' ? 40 : 16))) { s.mode = 'scroll'; this.ui.down = null; const d = s.ly - h.y; sc.y = THREE.MathUtils.clamp(sc.y + d, 0, sc.max); sc.v = d * 0.6 + sc.v * 0.4; this.redraw(); }
    s.lx = h.x; s.ly = h.y;
  }
  #anchor(s, w, h) { const c = new THREE.Vector3(w * this.unit / 2, -h * this.unit / 2, 0).multiplyScalar(this.group.scale.x).applyQuaternion(s.q); this.group.position.copy(s.tl).add(c); }
  up(p, h) {
    const s = this.press.get(p); this.press.delete(p); if (!s) return; this.ui.down = null; this.redraw();
    if (s.held) { this.manip.end(p); if (!this.manip.held) this.#commitScale(); return; }
    if (s.mode === 'size') { this.sizing = false; if (s.nw) { this.resize(s.nw, s.nh); this.#anchor(s, this.w, this.total); } sfx('drop'); return; }
    if (s.mode === 'slide') { s.r.drag(NaN, NaN, 'up', p); return; }
    if (s.mode === 'scroll') return;
    // Abrir a pinça balança a mão: um pequeno desvio ainda conta como clique.
    const same = h && (h.region?.id === s.r?.id || (p.kind === 'hand' && Math.hypot(h.x - s.x, h.y - s.y) < 70));
    if (same && s.r?.click) { const r = this.ui.regions.find(q => q.id === s.r.id) || s.r; sfx(s.r.snd || 'click'); (r.click || s.r.click)(h.x - s.r.x, h.y - s.r.y); this.redraw(); }
  }
  /** Fim do gesto de duas mãos: a escala vira tamanho real, com o conteúdo refeito em nitidez total. */
  #commitScale() { sfx('drop'); const k = this.group.scale.x / this.sc; if (Math.abs(k - 1) < 0.02) return; this.group.scale.setScalar(this.sc); this.resize(this.w * k, this.h * k); }
  wheel(p, dy, h) { if (this.manip.held) { this.manip.wheel(p, dy); return; } const r = h?.region; if (r?.wheel) { r.wheel(dy); this.redraw(); return; } const s = r?.scroll && this.ui.scrolls[r.scroll]; if (s) { s.y = THREE.MathUtils.clamp(s.y + dy, 0, s.max); this.redraw(); } }

  glide(pos) { this.to = pos.clone(); }
  place(pos, scale = 1) { this.to = null; this.group.position.copy(pos); this.sc = scale; this.group.scale.setScalar(scale); if (this.face) this.group.lookAt(this.os.engine.viewPos); }
  show() { this.goal = 1; this.group.visible = true; this.redraw(); }
  hide() { this.goal = 0; }
  update(dt) {
    if (this.opacity !== this.goal) { const d = this.goal - this.opacity; this.opacity = Math.abs(d) < 0.01 ? this.goal : this.opacity + d * Math.min(1, dt * 13); this.mat.uniforms.o.value = this.opacity; const k = 0.86 + 0.14 * this.opacity; if (!this.sizing) this.mesh.scale.set(this.w * this.unit * k, this.total * this.unit * k, 1); this.group.visible = this.opacity > 0.01; }
    this.mat.uniforms.b.value = settings.brightness; this.manip.update(dt);
    if (this.to) { const g = this.group; if (this.manip.held || this.sizing || g.position.distanceTo(this.to) < 0.002) this.to = null; else { g.position.lerp(this.to, Math.min(1, dt * 9)); g.lookAt(this.os.engine.viewPos); } }
    for (const id in this.ui.scrolls) { const s = this.ui.scrolls[id]; if (Math.abs(s.v) > 0.3 && ![...this.press.values()].some(q => q.mode === 'scroll')) { s.y = THREE.MathUtils.clamp(s.y + s.v, 0, s.max); s.v *= Math.exp(-dt * 5); this.redraw(); } }
    // Só um painel redesenhado por quadro: textura de canvas é o que mais pesa no iPhone.
    if (this.dirty && this.group.visible) { const f = this.os.engine.frame, now = performance.now(); this.wait ??= now; if (Panel.busy !== f || now - this.wait > 90) { Panel.busy = f; this.wait = undefined; this.paint(); } }
  }
  dispose() {
    if (this.dead) return; this.dead = true; this.off.forEach(f => f()); this.timers.forEach(clearInterval); this.os.pointers.remove(this); this.group.removeFromParent(); this.tex.dispose(); this.mat.dispose(); this.mesh.geometry.dispose(); this.canvas.width = this.canvas.height = 1;
  }
}
