// Troca de ambientes, iluminação da realidade mista e objetos decorativos persistentes.
import * as THREE from 'three';
import { setAmbience } from '../core/audio.js';
import { settings } from '../core/state.js';
import { disposeTree, lights, sky, glow, add } from './util.js';
const LOAD = { quarto: () => import('./quarto.js'), estacao: () => import('./estacao.js'), minimal: () => import('./minimal.js'), neon: () => import('./neon.js'), arcade: () => import('./arcade.js') };
export class WorldHost {
  constructor(os) {
    this.os = os; this.cur = null; this.override = null; this.mr = new THREE.Group(); lights(this.mr, 0xffffff, 0x8a90a0, 1.5, 0xffffff, 1.6, [1.5, 4, 2]); this.mr.visible = false; os.engine.scene.add(this.mr);
    // Ambiente de reflexo: um estúdio simples pré-filtrado, para metais e vidros.
    const s = new THREE.Scene(); s.add(sky('#5f7fb0', '#c9d8ee', '#1b2233', { r: 10 })); add(s, new THREE.PlaneGeometry(4, 4), glow('#ffffff', 5), 0, 6, 0, 0, Math.PI / 2); add(s, new THREE.PlaneGeometry(2, 5), glow('#9cc8ff', 4), -6, 1, 1, Math.PI / 2); add(s, new THREE.PlaneGeometry(2, 5), glow('#ffd0a0', 3), 6, 1, -1, -Math.PI / 2);
    const g = new THREE.PMREMGenerator(os.engine.renderer); os.engine.scene.environment = g.fromScene(s, 0.03).texture; os.engine.scene.environmentIntensity = 0.55; g.dispose(); disposeTree(s);
  }
  get ambience() { return this.override ? this.override.ambience : this.os.engine.mr ? null : this.cur?.ambience; }
  async load(id) {
    const m = await (LOAD[id] || LOAD.quarto)(); if (this.cur) { this.cur.group.removeFromParent(); disposeTree(this.cur.group); }
    this.cur = m.default(this.os); this.os.engine.scene.add(this.cur.group); this.sync(); setAmbience(this.ambience);
  }
  async restoreObjects() { const { Decor } = await import('../apps/decor.js'); this.os.objects = new Decor(this.os); this.os.updaters.add((dt, t) => this.os.objects.update(dt, t)); }
  /** Jogos podem trazer o próprio cenário; em realidade mista a sala real continua visível. */
  setOverride(w) { this.override = w; if (this.os.objects) this.os.objects.group.visible = !this.os.immersive; this.sync(); setAmbience(this.ambience); }
  sync() {
    const e = this.os.engine, mr = e.mr, own = !!this.override && !mr; this.mr.visible = mr; if (this.cur) this.cur.group.visible = !mr && !own; const c = mr ? null : own ? this.override.background : this.cur?.background;
    e.scene.background = e.xrMode === 'immersive-ar' ? null : new THREE.Color(c ?? 0x05070d); e.scene.fog = !mr && !own && this.cur?.fog ? this.cur.fog : null; if (this._mr !== mr) { this._mr = mr; e.resize(); setAmbience(this.ambience); }
  }
  update(dt, t) { if (this.cur?.group.visible) this.cur.update?.(dt, t); }
}
