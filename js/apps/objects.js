import { KINDS } from './decor.js';
import { sfx } from '../core/audio.js';
import { ACCENTS } from '../ui/canvas-ui.js';
export default function objects(os) {
  let col = '#3fb6ff'; const cols = ['#3fb6ff', '#ff5470', '#ffb23e', '#38e0a0', '#a06bff', '#f2f4f9']; void ACCENTS;
  return { w: 760, h: 620, min: [600, 500], draw(ui, w, h, win) {
    const D = os.objects; ui.text('Objetos 3D', 36, 54, { size: 32, weight: 700 }); ui.text(`${D.items.length} no ambiente`, w - 36, 54, { size: 20, color: ui.t.dim, align: 'right' });
    cols.forEach((c, i) => { const x = 36 + i * 72, s = ui.region('c' + c, x, 88, 60, 60, { click: () => { col = c; }, clickable: true }); if (c === col || s.hover) ui.card(x, 88, 60, 60, { r: 30, fill: null, stroke: ui.t.text }); ui.card(x + 7, 95, 46, 46, { r: 23, fill: c }); });
    const n = 4, bw = (w - 72 - (n - 1) * 14) / n, bh = Math.min(150, (h - 310) / 2); Object.entries(KINDS).forEach(([k, d], i) => { const x = 36 + (i % n) * (bw + 14), y = 170 + Math.floor(i / n) * (bh + 14), s = ui.region('k' + k, x, y, bw, bh, { click: () => { if (D.spawn(k, col)) sfx('snap'); win.redraw(); }, clickable: true }); ui.card(x, y, bw, bh, { r: 26, fill: s.hover ? ui.t.hi : ui.t.card }); ui.icon(d.icon, x + bw / 2, y + bh / 2 - 16, Math.min(56, bh * 0.45), col); ui.text(d.name, x + bw / 2, y + bh - 24, { size: 19, weight: 600, align: 'center' }); });
    const y = h - 116; ui.button('rm', 36, y, 250, 54, { icon: 'trash', label: 'Remover último', size: 19, disabled: !D.sel }, () => { D.remove(D.sel); sfx('close'); }); ui.button('cl', 300, y, 200, 54, { label: 'Remover todos', size: 19, disabled: !D.items.length }, () => { D.clear(); }); ui.text('Pince para mover. Com as duas mãos, gire e aumente.', 36, h - 32, { size: 18, color: ui.t.dim, max: w - 72 });
  } };
}
