// Base dos jogos: introdução, placar, pausa, fim e recorde.
import * as THREE from 'three';
import { Panel } from '../ui/window.js';
import { load, save } from '../core/state.js';
import { sfx } from '../core/audio.js';
import { around, yawNow } from '../ui/shell.js';
import { disposeTree } from '../worlds/util.js';
import { glowTex } from '../hands/model.js';
export class Game {
  constructor(os, { id, title, how, icon }) {
    Object.assign(this, { os, id, title, how, icon }); this.group = new THREE.Group(); this.e = os.engine; this.yaw = yawNow(this.e); this.state = 'intro'; this.best = load('mqos.best.' + id, 0); this.score = 0; this.stats = () => []; this.cleanup = []; this.result = '';
    this.hud = new Panel(os, { w: 860, h: 104, chrome: false, overlay: true, title: id + '-hud', unit: 0.0009, radius: 52, order: 10, priority: 2, draw: (u, w) => this.#hud(u, w) }); this.hud.goal = 0;
    this.card = new Panel(os, { w: 720, h: 470, chrome: false, overlay: true, title: id + '-card', unit: 0.00115, order: 12, priority: 2, draw: (u, w, h) => this.#card(u, w, h) }); this.layout();
  }
  layout() { const e = this.e, d = 1.35, dc = 1.25; this.hud.place(around(e, this.yaw, 0, Math.atan(e.tanV * 0.8), d), Math.min(1, 2 * d * e.tanH * 0.9 / (860 * 0.0009))); this.card.place(around(e, this.yaw, 0, 0, dc), Math.min(1.1, 2 * dc * e.tanH * 0.9 / (720 * 0.00115), 2 * dc * e.tanV * 0.86 / (470 * 0.00115))); }
  /** Posição relativa ao jogador: x direita, y a partir dos olhos, z negativo à frente. */
  at(x, y, z) { return new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(this.e.viewPos); }
  #hud(ui, w) { const s = this.stats(), bw = (w - 240) / s.length; s.forEach(([l, v, c], i) => { const x = 46 + i * bw; ui.text(l, x, 34, { size: 17, color: ui.t.dim }); ui.text(v, x, 67, { size: 34, weight: 700, color: c || ui.t.text, max: bw - 14 }); }); ui.button('pz', w - 180, 17, 70, 70, { icon: 'pause', r: 35 }, () => this.pause()); ui.button('ex', w - 98, 17, 70, 70, { icon: 'x', r: 35 }, () => this.os.stopImmersive()); }
  #card(ui, w, h) {
    const c = w / 2, over = this.state === 'over'; ui.text(over ? this.result || 'Fim de jogo' : this.state === 'pause' ? 'Pausado' : this.title, c, 66, { size: 44, weight: 700, align: 'center', max: w - 60 });
    if (over) { ui.text(this.score.toLocaleString('pt-BR'), c, 178, { size: 104, weight: 700, align: 'center' }); ui.text(this.record ? 'Novo recorde!' : 'Recorde: ' + this.best.toLocaleString('pt-BR'), c, 262, { size: 25, align: 'center', color: this.record ? '#ffd257' : ui.t.dim, weight: 600 }); } else { ui.para(this.how, 60, 108, w - 120, { size: 24, align: 'center', color: ui.t.text, lh: 1.45, max: 6 }); if (this.best) ui.text('Recorde: ' + this.best.toLocaleString('pt-BR'), c, h - 142, { size: 21, align: 'center', color: ui.t.dim }); }
    const pz = this.state === 'pause'; ui.button('go', 50, h - 112, w - 330, 78, { icon: 'play', label: pz ? 'Continuar' : over ? 'Jogar de novo' : 'Jogar', kind: 'primary', size: 26 }, () => pz ? this.resume() : this.begin()); ui.button('ex', w - 264, h - 112, 214, 78, { label: 'Sair', size: 24 }, () => this.os.stopImmersive());
  }
  begin() { this.yaw = yawNow(this.e); this.layout(); this.score = 0; this.record = false; this.state = 'play'; this.card.hide(); this.hud.show(); this.start(); sfx('win'); }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.card.show(); } resume() { this.state = 'play'; this.card.hide(); }
  end(txt, won) { if (this.state !== 'play') return; this.state = 'over'; this.result = txt; this.score = Math.round(this.score); if (this.score > this.best) { this.best = this.score; this.record = true; save('mqos.best.' + this.id, this.best); } sfx(won ? 'win' : 'boom'); this.hud.hide(); this.card.show(); }
  recenter() { this.yaw = yawNow(this.e); this.layout(); this.relayout?.(); }
  update(dt, t) { this.hud.update(dt); this.card.update(dt); this.frame?.(dt, t); if (this.state === 'play') { this.step(dt, t); this._h = (this._h || 0) + dt; if (this._h > 0.12) { this._h = 0; this.hud.redraw(); } } this.fx?.update(dt); }
  dispose() { this.cleanup.forEach(f => f()); this.hud.dispose(); this.card.dispose(); disposeTree(this.group); }
}
/** Partículas agrupadas em um único draw call. */
export class Sparks {
  constructor(parent, n = 320, size = 0.05) { this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.v = [...Array(n)].map(() => ({ v: new THREE.Vector3(), l: 0, m: 1, c: new THREE.Color() })); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); this.o = new THREE.Points(g, new THREE.PointsMaterial({ size, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.o.material.map.userData.shared = true; this.o.frustumCulled = false; this.o.renderOrder = 50; parent.add(this.o); this.p.fill(-999); }
  burst(pos, color, n = 24, sp = 1, life = 0.7, g = -1) { for (let k = 0; k < n; k++) { const i = this.i = (this.i + 1) % this.n, q = this.v[i]; pos.toArray(this.p, i * 3); q.v.randomDirection().multiplyScalar(sp * (0.3 + Math.random())); q.l = q.m = life * (0.5 + Math.random() * 0.6); q.c.set(color); q.g = g; } }
  update(dt) { let any = false; for (let i = 0; i < this.n; i++) { const q = this.v[i]; if (q.l <= 0) continue; any = true; q.l -= dt; q.v.y += q.g * dt; q.v.multiplyScalar(1 - dt * 1.5); this.p[i * 3] += q.v.x * dt; this.p[i * 3 + 1] += q.v.y * dt; this.p[i * 3 + 2] += q.v.z * dt; const f = Math.max(0, q.l / q.m); this.c[i * 3] = q.c.r * f; this.c[i * 3 + 1] = q.c.g * f; this.c[i * 3 + 2] = q.c.b * f; if (q.l <= 0) this.p[i * 3 + 1] = -999; } if (any || this.was) { this.o.geometry.attributes.position.needsUpdate = this.o.geometry.attributes.color.needsUpdate = true; } this.was = any; }
}
/** Distância de um ponto ao raio do ponteiro. */
export const rayDist = (p, v) => { const d = v.clone().sub(p.origin), t = Math.max(0, d.dot(p.dir)); return d.addScaledVector(p.dir, -t).length(); };
