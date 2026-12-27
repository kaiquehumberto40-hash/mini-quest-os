// Teclado virtual 3D: funciona com pinça, olhar, toque e também teclado físico/Bluetooth.
import * as THREE from 'three';
import { Panel } from './window.js';
import { settings } from '../core/state.js';
const L = ['1234567890', 'qwertyuiop', 'asdfghjklç', 'zxcvbnm'], S = ['1234567890', '@#$%&*()-+', '/:;.,!?"\'=', '_[]{}<>|'];
const ACC = { a: 'ã', o: 'õ', e: 'é', i: 'í', u: 'ú', 'ã': 'á', 'á': 'â', 'â': 'à', 'é': 'ê', 'õ': 'ó', 'ó': 'ô' };
export class Keyboard {
  constructor(os) {
    this.os = os; this.value = ''; this.shift = false; this.sym = false; this.o = null;
    this.panel = new Panel(os, { w: 880, h: 400, chrome: false, title: 'teclado', unit: 0.00105, priority: 1, order: 30, radius: 34, draw: (ui, w) => this.draw(ui, w) }); this.panel.goal = 0;
    addEventListener('keydown', (e) => { if (!this.o || e.metaKey || e.ctrlKey) return; if (e.key === 'Backspace') this.key('del'); else if (e.key === 'Enter') this.key('ok'); else if (e.key === 'Escape') this.close(); else if (e.key.length === 1) this.key(e.key); else return; e.preventDefault(); });
  }
  /** Abre o teclado; onInput a cada tecla, onDone ao confirmar. */
  open({ value = '', label = '', owner, multiline = false, max = 2000, onInput, onDone }) { this.o = { label, owner, multiline, max, onInput, onDone }; this.value = value; this.shift = false; this.sym = false; this.place(); this.panel.show(); this.tick ||= setInterval(() => this.o && this.panel.redraw(), 500); }
  place() { const e = this.os.engine, y = Math.atan2(-e.viewDir.x, -e.viewDir.z), d = 1.15, k = Math.min(1, 2 * d * e.tanH * 0.94 / (880 * 0.00105)), pit = Math.min(0.42, Math.atan(e.tanV * 0.5)); this.panel.place(new THREE.Vector3(-Math.sin(y) * d * Math.cos(pit), e.viewPos.y - Math.sin(pit) * d, -Math.cos(y) * d * Math.cos(pit)).add(new THREE.Vector3(e.viewPos.x, 0, e.viewPos.z)), k); }
  close() { this.o = null; this.panel.hide(); clearInterval(this.tick); this.tick = 0; }
  key(k) {
    const o = this.o; if (!o) return;
    if (k === 'del') this.value = [...this.value].slice(0, -1).join(''); else if (k === 'ok') { if (o.multiline) { this.value += '\n'; } else { const v = this.value; this.close(); o.onDone?.(v); return; } }
    else if (k === 'acc') { const a = [...this.value], c = a.pop(), l = c?.toLowerCase(), r = ACC[l]; if (r) this.value = a.join('') + (c === l ? r : r.toUpperCase()); }
    else if ([...this.value].length < o.max) this.value += k; o.onInput?.(this.value); this.panel.redraw();
  }
  draw(ui, w) {
    if (!this.o) return; const x0 = 22, W = w - 44; ui.card(x0, 18, W - 74, 54, { r: 16 }); const cur = Math.floor(performance.now() / 500) % 2 ? '|' : '', v = this.value.split('\n').pop();
    ui.text(v ? v.slice(-52) + cur : this.o.label, x0 + 18, 46, { size: 24, color: v ? ui.t.text : ui.t.dim, max: W - 110 }); ui.button('kx', w - 82, 18, 60, 54, { icon: 'down', r: 16 }, () => { const o = this.o; const val = this.value; this.close(); if (o.multiline) o.onDone?.(val); });
    const rows = this.sym ? S : L, kh = 56, g = 7, kw = (W - g * 9) / 10;
    rows.forEach((r, i) => { const y = 84 + i * (kh + g), off = i === 3 ? 1.5 * (kw + g) : 0; [...r].forEach((c, j) => { const ch = this.shift ? c.toUpperCase() : c; ui.button('k' + c, x0 + off + j * (kw + g), y, kw, kh, { label: ch, size: 25, r: 13 }, () => { this.key(ch); if (this.shift) this.shift = false; }); }); });
    const y3 = 84 + 3 * (kh + g), sw = 1.5 * (kw + g) - g; ui.button('ksh', x0, y3, sw, kh, { icon: 'shift', active: this.shift, r: 13 }, () => { this.shift = !this.shift; }); if (!this.sym) ui.button('kdel', x0 + 8.5 * (kw + g), y3, sw, kh, { icon: 'del', r: 13 }, () => this.key('del')); else ui.button('kdel', x0 + W - sw, y3, sw, kh, { icon: 'del', r: 13 }, () => this.key('del'));
    const y4 = 84 + 4 * (kh + g), b = [['ksy', this.sym ? 'abc' : '#+=', 1.5, () => { this.sym = !this.sym; }], ['kac', 'á ã', 1, () => this.key('acc')], ['kdot', '.', 1, () => this.key('.')], ['ksp', 'espaço', 4, () => this.key(' ')], ['kok', this.o.multiline ? 'nova linha' : 'OK', 2.5, () => this.key('ok')]]; let x = x0;
    for (const [id, l, n, f] of b) { const ww = n * (kw + g) - g; ui.button(id, x, y4, ww, kh - 4, { label: l, size: 20, r: 13, kind: id === 'kok' ? 'primary' : 'soft' }, f); x += ww + g; }
  }
}
