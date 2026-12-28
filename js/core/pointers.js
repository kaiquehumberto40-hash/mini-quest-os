// Ponteiros unificados: mão, olhar, toque, mouse e controles WebXR usam os mesmos eventos.
import * as THREE from 'three';
import { settings } from './state.js';
import { sfx } from './audio.js';

const ray = new THREE.Raycaster(), V = () => new THREE.Vector3();
const DWELL = 1.15;

export class Pointer {
  constructor(id, kind) {
    this.id = id; this.kind = kind; this.origin = V(); this.dir = new THREE.Vector3(0, 0, -1); this.quat = new THREE.Quaternion();
    this.depth = 0.5; this.active = false; this.press = false; this.down = false; this.target = null; this.hit = null; this.captured = null;
    this.hist = []; this.dwell = 0; this.dwellKey = null; this.canDwell = false; this.fist = false; this.color = 0x8fd0ff;
  }
  at(d, out = V()) { return out.copy(this.dir).multiplyScalar(d).add(this.origin); }
}

export class Pointers {
  constructor(engine) {
    this.engine = engine; this.targets = new Set(); this.map = new Map(); this.inGesture = false; this.pendingTap = null; this.onAnyTap = null; this.lastHand = -9; this.time = 0;
    this.gaze = this.get('gaze', 'gaze'); this.#cursors(); this.#dom();
  }
  add(t) { this.targets.add(t); return () => this.remove(t); }
  remove(t) {
    this.targets.delete(t);
    for (const p of this.map.values()) { if (p.captured === t) { p.captured = null; p.down = p.press; } if (p.target === t) { p.target = null; p.hit = null; } }
  }
  get(id, kind) { let p = this.map.get(id); if (!p) { p = new Pointer(id, kind); this.map.set(id, p); } return p; }
  list() { return [...this.map.values()].filter(p => p.active); }

  pick(p) {
    ray.ray.origin.copy(p.origin); ray.ray.direction.copy(p.dir); ray.near = 0; ray.far = 200;
    let best = null, bt = null;
    for (const t of this.targets) {
      if (t.enabled && !t.enabled(p)) continue;
      const h = t.raycast(ray, p); if (!h) continue;
      const pr = (t.priority || 0) - (best ? bt.priority || 0 : 0);
      if (!best || pr > 0 || (pr === 0 && h.distance < best.distance)) { best = h; bt = t; }
    }
    return [bt, best];
  }
  process(p, dt = 0) {
    if (!p.active) { if (p.down || p.target) this.cancel(p); return; }
    if (p.captured) {
      ray.ray.origin.copy(p.origin); ray.ray.direction.copy(p.dir);
      const t = p.captured, h = t.raycast(ray, p, true); if (h) p.hit = h;
      if (p.press) t.move?.(p, h);
      else { p.down = false; p.captured = null; t.up?.(p, h); p.armed = false; p.dwell = 0; }
      return;
    }
    let [t, h] = this.pick(p);
    if (p.press && !p.down) {
      p.down = true;
      if (p.kind === 'hand' && p.hist.length) { // mira de instantes atrás: a pinça desloca os dedos ao fechar
        const now = p.dir.clone(); p.dir.copy(p.hist[0]); const r = this.pick(p); if (r[0]) { [t, h] = r; } p.dir.copy(now);
      }
      if (!t && p.kind === 'touch') for (const o of this.map.values()) if (o !== p && o.kind === 'touch' && o.captured?.multi) { t = o.captured; h = { distance: 1, point: p.at(o.hit?.distance || 1.5), second: true }; break; }
      this.#hover(p, t, h);
      if (t && t.down?.(p, h) !== false) p.captured = t; else p.look = true;
      return;
    }
    if (!p.press) { p.down = false; p.look = false; }
    this.#hover(p, p.kind === 'touch' ? null : t, h);
    // Mira parada não clica: algo que surgiu sob o olhar só vale depois que você mexer a cabeça ou a mão.
    if (!p.awake) { p.rest ??= p.dir.clone(); p.awake = p.rest.angleTo(p.dir) > 0.05; }
    if (p.canDwell && settings.dwell && !p.press && t && h.clickable) {
      const key = h.key ?? t;
      if (p.dwellKey !== key) { p.dwellKey = key; p.dwell = 0; p.armed = true; }
      if (p.armed && p.awake) { p.dwell += dt / DWELL; if (p.dwell >= 1) { p.armed = p.awake = false; p.rest = null; p.dwell = 0; if (t.down?.(p, h) !== false) t.up?.(p, h); } }
    } else { p.dwell = 0; if (!t) p.dwellKey = null; }
    p.hist.push(p.dir.clone()); if (p.hist.length > 11) p.hist.shift();
  }
  #hover(p, t, h) {
    if (p.target && p.target !== t) p.target.leave?.(p);
    p.target = t; p.hit = h; if (t) t.hover?.(p, h);
  }
  cancel(p) {
    if (p.captured) { p.captured.up?.(p, null); p.captured = null; }
    if (p.target) { p.target.leave?.(p); p.target = null; }
    p.down = p.press = false; p.hit = null; p.hist.length = 0; p.dwell = 0;
  }
  update(dt) {
    this.time += dt; const e = this.engine;
    let hands = false;
    for (const p of this.map.values()) if (p.active && (p.kind === 'hand' || p.kind === 'xr')) hands = true;
    if (hands) this.lastHand = this.time;
    const g = this.gaze;
    g.active = e.stereo && (g.down || this.time - this.lastHand > 0.8);
    if (!e.stereo) g.press = false;
    g.canDwell = true; g.origin.copy(e.viewPos); g.dir.copy(e.viewDir); g.quat.copy(e.viewQuat);
    for (const p of this.map.values()) {
      if (p.kind === 'touch' || p.kind === 'mouse') this.#aim(p);
      if (!p.active) { p.awake = false; p.rest = null; }
      this.process(p, dt);
    }
    this.#drawCursors(dt);
  }
  /** Executa algo que o navegador só libera durante um toque real (abrir aba, escolher arquivo, som). */
  gate(fn, notify) { if (this.inGesture) { fn(); return true; } this.pendingTap = fn; notify?.(); return false; }

  #aim(p) {
    if (p.sx === undefined) return;
    const c = this.engine.camera; c.updateWorldMatrix(true, false);
    p.origin.setFromMatrixPosition(c.matrixWorld);
    p.dir.set(p.sx, p.sy, 0.5).unproject(c).sub(p.origin).normalize(); p.quat.copy(this.engine.viewQuat);
  }
  #dom() {
    const c = this.engine.canvas, e = this.engine;
    const xy = (p, ev) => { p.sx = ev.clientX / e.w * 2 - 1; p.sy = 1 - ev.clientY / e.h * 2; };
    const run = (fn) => { this.inGesture = true; try { fn(); } catch (er) { console.error(er); } finally { this.inGesture = false; } };
    c.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); try { c.setPointerCapture(ev.pointerId); } catch {}
      if (e.stereo) { run(() => { this.gaze.active = true; this.gaze.press = true; this.process(this.gaze); }); return; }
      const mouse = ev.pointerType === 'mouse', p = this.get(mouse ? 'mouse' : 't' + ev.pointerId, mouse ? 'mouse' : 'touch');
      xy(p, ev); p.active = true; p.px = ev.clientX; p.py = ev.clientY; p.button = ev.button;
      if (mouse && ev.button === 2) { p.look = true; p.rlook = true; return; }
      p.press = true; this.#aim(p); run(() => this.process(p));
    });
    c.addEventListener('pointermove', (ev) => {
      if (e.stereo) return;
      const mouse = ev.pointerType === 'mouse', p = mouse ? this.get('mouse', 'mouse') : this.map.get('t' + ev.pointerId); if (!p) return;
      p.active = true; xy(p, ev);
      if (p.look || p.rlook) { const k = 2 * this.engine.tanV / e.h; e.tracker.look((ev.clientX - p.px) * k, (ev.clientY - p.py) * k); }
      p.px = ev.clientX; p.py = ev.clientY;
    });
    const end = (ev, cancel) => {
      const g = this.gaze;
      if (g.press) { run(() => { if (!cancel && this.pendingTap) this.#tap(); g.press = false; if (cancel) this.cancel(g); else this.process(g); }); return; }
      const mouse = ev.pointerType === 'mouse', id = mouse ? 'mouse' : 't' + ev.pointerId, p = this.map.get(id); if (!p) return;
      if (p.rlook) { p.rlook = p.look = false; return; }
      xy(p, ev); this.#aim(p);
      run(() => { if (!cancel && this.pendingTap) this.#tap(); p.press = false; if (cancel) this.cancel(p); else this.process(p); });
      if (!mouse) { this.cancel(p); this.map.delete(id); }
    };
    c.addEventListener('pointerup', (ev) => end(ev, false)); c.addEventListener('pointercancel', (ev) => end(ev, true));
    c.addEventListener('pointerleave', (ev) => { const p = this.map.get('mouse'); if (ev.pointerType === 'mouse' && p && !p.press) { this.cancel(p); p.active = false; } });
    c.addEventListener('contextmenu', (ev) => ev.preventDefault());
    c.addEventListener('wheel', (ev) => {
      ev.preventDefault(); const p = this.map.get('mouse'); if (!p) return;
      const t = p.captured || p.target; t?.wheel?.(p, ev.deltaY, p.hit);
    }, { passive: false });
    for (const t of ['touchstart', 'touchmove', 'gesturestart']) c.addEventListener(t, (ev) => ev.preventDefault(), { passive: false });
  }
  #tap() { const f = this.pendingTap; this.pendingTap = null; f(); }

  #cursors() {
    this.curs = new Map(); this.curGeo = new THREE.RingGeometry(0.62, 1, 32); this.dotGeo = new THREE.CircleGeometry(0.3, 20);
  }
  #cursor(p) {
    let c = this.curs.get(p.id);
    if (!c) {
      const mk = (g, col, o) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthTest: false, depthWrite: false })); m.renderOrder = 4000; return m; };
      c = new THREE.Group(); c.ring = mk(this.curGeo, 0xffffff, 0.9); c.dot = mk(this.dotGeo, p.color, 0.95); c.prog = mk(new THREE.RingGeometry(1.15, 1.5, 32, 1, 0, 0.01), 0x6fe3ff, 1);
      c.add(c.ring, c.dot, c.prog); this.engine.scene.add(c); this.curs.set(p.id, c);
    }
    return c;
  }
  #drawCursors(dt) {
    for (const p of this.map.values()) {
      if (p.kind === 'touch' || p.kind === 'mouse') continue;
      const c = this.#cursor(p), hd = p.hit && Number.isFinite(p.hit.distance) && p.hit.distance < 100;
      c.visible = p.active && (!!hd || p.kind === 'gaze'); if (!c.visible) continue;
      const d = hd ? Math.max(0.2, p.hit.distance - 0.015) : 1.8; p.at(d, c.position); c.quaternion.copy(this.engine.viewQuat);
      const s = d * 0.0105 * (p.down ? 0.62 : p.strength ? 1 - p.strength * 0.3 : 1); c.ring.scale.lerp(new THREE.Vector3(s, s, s), 0.4); c.dot.scale.setScalar(s * (p.down ? 1.5 : 1));
      const show = p.dwell > 0.12; c.prog.visible = show;
      if (show) { c.prog.geometry.dispose(); c.prog.geometry = new THREE.RingGeometry(1.15, 1.5, 32, 1, Math.PI / 2, -p.dwell * Math.PI * 2); c.prog.material.side = THREE.DoubleSide; c.prog.scale.setScalar(s); }
    }
  }
}

/** Move/gira/escala um objeto com um ou dois ponteiros. */
export class Manip {
  constructor(obj, engine, o = {}) { this.obj = obj; this.engine = engine; this.o = { rotate: true, scale: [0.25, 5], face: false, minDist: 0.25, maxDist: 12, ...o }; this.grips = new Map(); this.goal = { p: V(), q: new THREE.Quaternion(), s: 1 }; }
  get held() { return this.grips.size > 0; }
  begin(p, point) { this.grips.set(p, { pt: (point || this.obj.getWorldPosition(V())).clone() }); this.#rebase(); }
  end(p) { this.grips.delete(p); if (this.grips.size) this.#rebase(true); }
  #rebase(recalc) {
    const o = this.obj; this.p0 = o.position.clone(); this.q0 = o.quaternion.clone(); this.s0 = o.scale.x;
    this.goal.p.copy(this.p0); this.goal.q.copy(this.q0); this.goal.s = this.s0; this.head0 = this.engine.viewQuat.clone();
    for (const [p, g] of this.grips) { if (g.cur && (recalc || this.grips.size > 1)) g.pt.copy(g.cur); g.dist = g.pt.distanceTo(p.origin); g.d0 = Math.max(0.05, p.depth); g.q = p.quat.clone(); g.pt0 = g.pt.clone(); }
  }
  wheel(p, dy) { const g = this.grips.get(p); if (g) g.dist = THREE.MathUtils.clamp(g.dist * Math.exp(-dy * 0.0012), this.o.minDist, this.o.maxDist); }
  update(dt) {
    if (!this.grips.size) return;
    const a = [...this.grips], G = this.goal, o = this.o;
    for (const [p, g] of a) { const k = p.kind === 'hand' && !p.near ? Math.pow(THREE.MathUtils.clamp(p.depth / g.d0, 0.4, 2.5), 1.8) : 1; g.cur = p.at(THREE.MathUtils.clamp(g.dist * k, o.minDist, o.maxDist), g.cur || V()); }
    const [p, g] = a[0], dq = new THREE.Quaternion();
    if (a.length === 1) {
      if (o.rotate) { if (p.kind === 'hand' || p.kind === 'xr') dq.copy(p.quat).multiply(g.q.clone().invert()); else dq.copy(this.engine.viewQuat).multiply(this.head0.clone().invert()); }
      G.p.copy(this.p0).sub(g.pt0).applyQuaternion(dq).add(g.cur); G.q.copy(dq).multiply(this.q0); G.s = this.s0;
    } else {
      const h = a[1][1], u0 = h.pt0.clone().sub(g.pt0), u = h.cur.clone().sub(g.cur), r = u.length() / Math.max(0.02, u0.length());
      G.s = THREE.MathUtils.clamp(this.s0 * r, o.scale[0], o.scale[1]);
      if (o.rotate) dq.setFromUnitVectors(u0.normalize(), u.normalize());
      const m0 = g.pt0.clone().add(h.pt0).multiplyScalar(0.5), m = g.cur.clone().add(h.cur).multiplyScalar(0.5);
      G.p.copy(this.p0).sub(m0).multiplyScalar(G.s / this.s0).applyQuaternion(dq).add(m); G.q.copy(dq).multiply(this.q0);
    }
    const k = 1 - Math.exp(-dt * (p.kind === 'hand' ? 16 : 40));
    this.obj.position.lerp(G.p, k); this.obj.scale.setScalar(this.obj.scale.x + (G.s - this.obj.scale.x) * k);
    if (o.face) this.obj.lookAt(this.engine.viewPos); else this.obj.quaternion.slerp(G.q, k);
    o.onMove?.(this.obj);
  }
}

/** Alvo pronto para objetos 3D que podem ser tocados, pegos, girados e soltos. */
export class Grabbable {
  constructor(obj, engine, o = {}) {
    this.obj = obj; this.o = o; this.multi = true; this.fistable = true; this.manip = new Manip(obj, engine, o); this.hovered = false; this.radius = o.radius; this.priority = o.priority || 0; this.press = new Map(); this.moved = false;
  }
  enabled(p) { return this.obj.visible && (!this.o.enabled || this.o.enabled(p)); }
  raycast(r, p, captured) {
    if (captured) return { distance: this.obj.getWorldPosition(V()).distanceTo(p.origin), point: this.obj.getWorldPosition(V()), clickable: !!this.o.onClick };
    const h = r.intersectObject(this.obj, true).find(i => !i.object.userData.noHit);
    if (h) return { distance: h.distance, point: h.point, object: h.object, clickable: !!this.o.onClick, key: this };
    if (p.kind === 'mouse' || this.o.noAssist) return null;
    // Assistência de mira: tolerância angular para dedos e olhar.
    const c = this.obj.getWorldPosition(V()), R = (this.radius || 0.05) * this.obj.scale.x, t = c.clone().sub(r.ray.origin).dot(r.ray.direction);
    if (t < 0.05) return null; const d = r.ray.distanceToPoint(c);
    return d < R + t * 0.035 ? { distance: t + 0.02 + d, point: r.ray.at(t, V()), clickable: !!this.o.onClick, key: this } : null;
  }
  hover(p, h) { if (!this.hovered) { this.hovered = true; this.o.onHover?.(true); if (p.kind !== 'touch') sfx('hover'); } }
  leave() { if (this.hovered) { this.hovered = false; this.o.onHover?.(false); } }
  down(p, h) {
    if (this.o.locked?.()) { this.press.set(p, { d: p.dir.clone(), t: performance.now(), lock: true }); return true; }
    this.press.set(p, { d: p.dir.clone(), t: performance.now(), pt: h.point.clone() });
    if (!this.o.onClick || this.press.size > 1) this.#grab();
  }
  #grab() {
    const first = !this.manip.held; for (const [p, s] of this.press) if (!s.on && !s.lock) { s.on = true; this.manip.begin(p, s.pt); }
    if (first) { this.o.onGrab?.(this, [...this.press.keys()][0]); if (!this.o.silent) sfx('grab', this.obj.getWorldPosition(V())); }
  }
  move(p) { const s = this.press.get(p); if (s && !s.on && !s.lock && (s.d.angleTo(p.dir) > (p.kind === 'hand' ? 0.1 : 0.045) || performance.now() - s.t > (p.kind === 'hand' ? 900 : 550))) this.#grab(); }
  up(p, h) {
    const s = this.press.get(p); this.press.delete(p); if (!s) return;
    if (!s.on) { if (h !== null) this.o.onClick?.(this, p); return; }
    this.manip.end(p); if (!this.manip.held) { if (!this.o.silent) sfx('drop', this.obj.getWorldPosition(V())); this.o.onRelease?.(this, p); }
  }
  wheel(p, dy) { this.manip.wheel(p, dy); }
  update(dt) { this.manip.update(dt); }
}
