import * as THREE from 'three';
import { Game, Sparks, rayDist } from './game.js';
import { LEVELS, COLORS, cells, supported } from './levels.js';
import { Grabbable } from '../core/pointers.js';
import { sfx } from '../core/audio.js';
import { rbox, std, glow, add, cyl, lights } from '../worlds/util.js';
import { mmss } from '../apps/clock.js';
export const kind = 'immersive'; const S = 0.1, key = (c) => `${c.x},${c.y},${c.z}`;
class CubeMaster extends Game {
  constructor(os) {
    super(os, { id: 'cube', title: 'Cube Master', icon: 'cube', how: 'Monte o holograma. Pegue um cubo da cor certa com a pinça (ou o dedo), leve até o espaço igual e solte. Comece pela base. Gire a mesa pelo anel azul.' }); lights(this.group, 0xffffff, 0x8890b0, 0.7, 0xffffff, 0.9, [1, 3, 2]);
    this.table = new THREE.Group(); this.group.add(this.table); this.spin = new THREE.Group(); this.table.add(this.spin); this.geo = rbox(S * 0.96, S * 0.96, S * 0.96, 0.011); this.mats = {}; this.ghosts = {}; for (const [k, c] of Object.entries(COLORS)) { this.mats[k] = std(c, 0.32, 0.05); this.ghosts[k] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.36, depthWrite: false }); } this.lineM = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }); this.edge = new THREE.EdgesGeometry(new THREE.BoxGeometry(S * 0.96, S * 0.96, S * 0.96));
    add(this.spin, cyl(0.375, 0.36, 0.03, 48), std('#1c2645', 0.35, 0.6), 0, -0.018, 0); const grid = new THREE.GridHelper(0.5, 5, 0x5fa8ff, 0x35508c); grid.position.y = 0.0005; this.spin.add(grid); this.ring = add(this.spin, new THREE.TorusGeometry(0.4, 0.016, 12, 64), glow('#3f9cff', 1.3), 0, -0.012, 0, 0, Math.PI / 2); add(this.spin, new THREE.SphereGeometry(0.03, 20, 14), glow('#bfe2ff', 1.2), 0, -0.012, 0.4);
    this.content = new THREE.Group(); this.spin.add(this.content); this.fx = new Sparks(this.group, 260, 0.045); this.loose = new Set(); this.level = 0; this.time = 0; this.filled = new Map(); this.stats = () => [['Fase', `${this.level + 1}/${LEVELS.length} ${LEVELS[this.level].name}`], ['Tempo', mmss(this.time * 1000), this.time < 11 ? '#ff7d7d' : null], ['Pontos', this.score]];
    const self = this, pl = new THREE.Plane(), v = new THREE.Vector3(); this.ringT = { enabled: () => this.state === 'play', raycast(r, p, cap) { pl.set(new THREE.Vector3(0, 1, 0), -self.table.position.y + 0.012); if (!r.ray.intersectPlane(pl, v)) return null; const l = Math.hypot(v.x - self.table.position.x, v.z - self.table.position.z); return cap || (l > 0.375 && l < 0.45) ? { distance: v.distanceTo(r.ray.origin), point: v.clone() } : null; }, ang: (q) => Math.atan2(q.x - self.table.position.x, q.z - self.table.position.z), hover: () => self.ring.scale.setScalar(1.03), leave: () => self.ring.scale.setScalar(1), down(p, h) { this.a = this.ang(h.point); this.r0 = self.spin.rotation.y; }, move(p, h) { if (h) self.spin.rotation.y = this.r0 + this.ang(h.point) - this.a; }, up() { sfx('drop'); } }; os.pointers.add(this.ringT); this.cleanup.push(() => { os.pointers.remove(this.ringT); this.#clear(); }); this.relayout(); this.#load(0);
  }
  relayout() { const e = this.e, d = THREE.MathUtils.clamp(Math.max(0.36 / (e.tanV * 0.72), 0.56 / (e.tanH * 0.92)), 0.8, 2.4); this.table.position.copy(this.at(0, -d * e.tanV * 0.62, -d)); this.table.rotation.y = this.yaw; }
  #clear() { for (const c of [...this.loose, ...(this.disp || [])]) { this.os.pointers.remove(c.g); c.m.removeFromParent(); } this.loose.clear(); this.disp = []; }
  #load(i) {
    this.#clear(); this.content.clear(); this.level = i; this.cells = cells(LEVELS[i]); this.filled = new Map(); this.spin.rotation.y = 0.45; for (const c of this.cells) { c.pos = new THREE.Vector3((c.x - 2) * S, (c.y + 0.5) * S, (c.z - 2) * S); c.ghost = new THREE.Mesh(this.geo, this.ghosts[c.c]); c.ghost.position.copy(c.pos); c.line = new THREE.LineSegments(this.edge, this.lineM); c.line.position.copy(c.pos); this.content.add(c.ghost, c.line); }
    const cols = [...new Set(this.cells.map(c => c.c))]; cols.forEach((c, k) => { const side = k % 2 ? 1 : -1, row = Math.floor(k / 2), n = Math.ceil(cols.length / 2); this.#dispense(c, new THREE.Vector3(side * 0.53, 0.06 + (n - 1 - row) * 0.15, 0.05)); }); this.time = 22 + this.cells.length * 7;
  }
  #dispense(c, home) {
    const m = new THREE.Mesh(this.geo, this.mats[c]), q = { c, m, home: home.clone(), born: 0 }; this.table.updateMatrixWorld(true); m.position.copy(home).applyMatrix4(this.table.matrixWorld); m.rotation.y = this.yaw + 0.5; m.scale.setScalar(0.01); this.group.add(m); (this.disp ||= []).push(q);
    q.g = new Grabbable(m, this.e, { radius: 0.06, scale: [1, 1], minDist: 0.3, maxDist: 3, enabled: () => this.state === 'play', onGrab: () => { const k = this.disp.indexOf(q); if (k >= 0) { this.disp.splice(k, 1); this.loose.add(q); if (this.#left(c) > this.#held(c)) this.#dispense(c, q.home); } q.back = false; }, onRelease: (g, p) => this.#drop(q) }); this.os.pointers.add(q.g);
  }
  #left(c) { return this.cells.filter(k => k.c === c && !this.filled.has(key(k))).length; } #held(c) { return [...this.loose].filter(q => q.c === c).length; }
  #target(q, p) { if (!p) return null; let best = null, bs = 0.075; for (const c of this.cells) { if (c.c !== q.c || this.filled.has(key(c)) || !supported(c, this.filled)) continue; const w = this.content.localToWorld(c.pos.clone()), s = rayDist(p, w) + Math.abs(w.distanceTo(p.origin) - this.table.position.distanceTo(p.origin)) * 0.06; if (s < bs) { bs = s; best = c; } } return best; }
  #drop(q) {
    const c = q.aim; q.aim = null; if (!c || this.filled.has(key(c)) || !supported(c, this.filled)) { q.back = true; sfx('bad', q.m.position); return; } this.loose.delete(q); this.os.pointers.remove(q.g); this.content.attach(q.m); q.m.position.copy(c.pos); q.m.rotation.set(0, 0, 0); q.m.scale.setScalar(1); c.ghost.visible = c.line.visible = false; this.filled.set(key(c), q.c); this.score += 50; const w = this.content.localToWorld(c.pos.clone()); this.fx.burst(w, COLORS[q.c], 20, 0.5, 0.6); sfx('snap', w);
    if (this.filled.size === this.cells.length) { this.score += Math.round(this.time) * 10; this.fx.burst(this.table.position.clone().add(new THREE.Vector3(0, 0.25, 0)), '#ffe08a', 120, 1.3, 1.2); sfx('win'); if (this.level + 1 >= LEVELS.length) this.end('Você montou tudo!', true); else { this.next = 1.6; } }
  }
  start() { this.relayout(); this.next = 0; this.#load(0); }
  frame(dt, t) { const on = this.state === 'play'; this.content.visible = on || this.state === 'over'; this.lineM.opacity = 0.45 + Math.sin(t * 3) * 0.2; for (const q of this.disp || []) { q.m.visible = on; q.born = Math.min(1, q.born + dt * 4); q.m.scale.setScalar(q.born * (1 + (q.g.hovered ? 0.1 : 0))); q.m.rotation.y += dt * 0.4; q.g.update(dt); } }
  step(dt) {
    if (this.next > 0) { this.spin.rotation.y += dt * 2.4; this.next -= dt; if (this.next <= 0) this.#load(this.level + 1); return; } this.time -= dt; if (this.time <= 0) { this.time = 0; this.end('O tempo acabou'); return; }
    for (const c of this.cells) c.hot = false; for (const q of this.loose) { q.g.update(dt); if (q.g.manip.held) { const p = [...q.g.manip.grips.keys()][0]; q.aim = this.#target(q, p); if (q.aim) { q.aim.hot = true; q.m.position.lerp(this.content.localToWorld(q.aim.pos.clone()), 0.55); q.m.quaternion.slerp(this.content.getWorldQuaternion(new THREE.Quaternion()), 0.5); } } else if (q.back) { q.m.position.lerp(this.table.localToWorld(q.home.clone()), Math.min(1, dt * 9)); q.m.scale.multiplyScalar(1 - dt * 4); if (q.m.scale.x < 0.12) { this.os.pointers.remove(q.g); q.m.removeFromParent(); this.loose.delete(q); if (!this.disp.some(d => d.c === q.c)) this.#dispense(q.c, q.home); } } }
    for (const c of this.cells) if (c.ghost.visible) c.ghost.scale.setScalar(c.hot ? 1.08 : 1);
  }
}
export default (os) => new CubeMaster(os);
