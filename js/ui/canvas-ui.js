// Kit de interface em canvas: como vira textura 3D, funciona igual no toque, no olhar e nas mãos.
import { settings } from '../core/state.js';
import { drawIcon } from './icons.js';

export const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif';
export const THEMES = {
  noite: { name: 'Noite', a: 'rgba(26,32,48,.95)', b: 'rgba(12,16,27,.96)', card: 'rgba(255,255,255,.075)', hi: 'rgba(255,255,255,.17)', text: '#f3f7ff', dim: '#a3b1c9', line: 'rgba(170,205,255,.22)' },
  holo: { name: 'Holograma', a: 'rgba(8,44,84,.72)', b: 'rgba(3,18,44,.78)', card: 'rgba(110,200,255,.13)', hi: 'rgba(130,215,255,.28)', text: '#eaf8ff', dim: '#9ccbe8', line: 'rgba(110,215,255,.55)' },
  claro: { name: 'Claro', a: 'rgba(250,252,255,.96)', b: 'rgba(224,231,242,.96)', card: 'rgba(24,44,84,.075)', hi: 'rgba(24,44,84,.16)', text: '#10192b', dim: '#53617a', line: 'rgba(255,255,255,.95)' },
  oled: { name: 'Preto', a: 'rgba(0,0,0,.97)', b: 'rgba(0,0,0,.97)', card: 'rgba(255,255,255,.1)', hi: 'rgba(255,255,255,.22)', text: '#ffffff', dim: '#a4a4ac', line: 'rgba(255,255,255,.18)' },
};
export const ACCENTS = ['#3d8bff', '#19c6e6', '#7a6bff', '#e0559f', '#f07a3c', '#28b87a'];
export const theme = () => THEMES[settings.theme] || THEMES.noite;

export function rr(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

export class UI {
  constructor(ctx, host) { this.c = ctx; this.host = host; this.regions = []; this.scrolls = {}; this.hot = new Set(); this.down = null; }
  begin() { this.regions = []; this.ox = 0; this.oy = 0; this.clip = null; this.inScroll = null; }
  get t() { return theme(); }
  font(size, weight = 500) { this.c.font = `${weight} ${size}px ${FONT}`; }
  text(s, x, y, { size = 24, weight = 500, color = this.t.text, align = 'left', max } = {}) {
    const c = this.c; this.font(size, weight); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; s = String(s);
    if (max && c.measureText(s).width > max) { let a = 0, b = s.length; while (a < b) { const m = (a + b + 1) >> 1; if (c.measureText(s.slice(0, m) + '…').width <= max) a = m; else b = m - 1; } s = s.slice(0, a).trimEnd() + '…'; }
    c.fillText(s, x, y); return c.measureText(s).width;
  }
  lines(s, w, size, weight = 400) {
    this.font(size, weight); const out = [];
    for (const par of String(s).split('\n')) {
      let l = '';
      for (let word of par.split(' ')) {
        while (this.c.measureText(word).width > w && word.length > 1) { let n = word.length - 1; while (n > 1 && this.c.measureText(word.slice(0, n)).width > w) n--; if (l) { out.push(l); l = ''; } out.push(word.slice(0, n)); word = word.slice(n); }
        const k = l ? l + ' ' + word : word; if (this.c.measureText(k).width > w && l) { out.push(l); l = word; } else l = k;
      }
      out.push(l);
    }
    return out;
  }
  para(s, x, y, w, { size = 22, weight = 400, color = this.t.dim, lh = 1.4, max = 99, align = 'left' } = {}) {
    let L = this.lines(s, w, size, weight); if (L.length > max) { L = L.slice(0, max); L[max - 1] = L[max - 1].replace(/.{1,2}$/, '') + '…'; }
    L.forEach((l, i) => this.text(l, align === 'center' ? x + w / 2 : x, y + size * lh * (i + 0.5), { size, weight, color, align })); return L.length * size * lh;
  }
  icon(n, x, y, s = 30, col = this.t.text, w) { drawIcon(this.c, n, x, y, s, col, w); }
  card(x, y, w, h, { r = 22, fill = this.t.card, stroke } = {}) { rr(this.c, x, y, w, h, r); if (fill) { this.c.fillStyle = fill; this.c.fill(); } if (stroke) { this.c.strokeStyle = stroke; this.c.lineWidth = 2; this.c.stroke(); } }
  image(img, x, y, w, h, { r = 16, cover = true } = {}) {
    const iw = img.videoWidth || img.naturalWidth || img.width, ih = img.videoHeight || img.naturalHeight || img.height; if (!iw) return;
    const c = this.c, k = cover ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih); c.save(); rr(c, x, y, w, h, r); c.clip(); c.drawImage(img, x + (w - iw * k) / 2, y + (h - ih * k) / 2, iw * k, ih * k); c.restore();
  }
  /** Registra uma área interativa. */
  region(id, x, y, w, h, o = {}) {
    let X = x + this.ox, Y = y + this.oy, W = w, H = h;
    if (this.clip) { const k = this.clip, x2 = Math.min(X + W, k.x + k.w), y2 = Math.min(Y + H, k.y + k.h); const fx = X, fy = Y; X = Math.max(X, k.x); Y = Math.max(Y, k.y); W = x2 - X; H = y2 - Y; if (W <= 0 || H <= 0) return { hover: false, down: false }; o.fx = fx; o.fw = w; o.fy = fy; }
    this.regions.push({ id, x: X, y: Y, w: W, h: H, fx: X, fw: W, ...o, scroll: this.inScroll }); return { hover: this.hot.has(id), down: this.down === id };
  }
  button(id, x, y, w, h, o, click) {
    if (typeof o === 'string') o = { label: o };
    const { label, icon, kind = 'soft', size = 22, r = Math.min(h / 2, 26), disabled, align = 'center', sub } = o, s = disabled ? {} : this.region(id, x, y, w, h, { click, clickable: true });
    const c = this.c, k = s.down ? 0.97 : 1; c.save(); c.translate(x + w / 2, y + h / 2); c.scale(k, k); c.translate(-x - w / 2, -y - h / 2); if (disabled) c.globalAlpha = 0.38;
    const on = kind === 'primary' || o.active, fill = on ? settings.accent : kind === 'danger' ? '#d13d4b' : kind === 'ghost' ? (s.hover ? this.t.hi : null) : s.hover ? this.t.hi : this.t.card;
    this.card(x, y, w, h, { r, fill: o.fill || fill }); if (s.hover && (on || o.fill || kind === 'danger')) this.card(x, y, w, h, { r, fill: 'rgba(255,255,255,.16)' }); if (s.hover) this.card(x + 1, y + 1, w - 2, h - 2, { r, fill: null, stroke: 'rgba(255,255,255,.55)' });
    const col = o.color || (on || kind === 'danger' ? '#fff' : this.t.text), is = o.iconSize || Math.min(h * 0.46, 34);
    if (icon && !label) this.icon(icon, x + w / 2, y + h / 2, is, col);
    else if (align === 'left') { let tx = x + 22; if (icon) { this.icon(icon, tx + is / 2, y + h / 2, is, col); tx += is + 16; } this.text(label, tx, y + h / 2 - (sub ? size * 0.55 : 0), { size, weight: 600, color: col, max: x + w - tx - 14 }); if (sub) this.text(sub, tx, y + h / 2 + size * 0.62, { size: size * 0.8, color: on ? 'rgba(255,255,255,.85)' : this.t.dim, max: x + w - tx - 14 }); }
    else { this.font(size, 600); const g = icon ? is + 10 : 0, tw = Math.min(c.measureText(label).width, w - 24 - g), sx = x + (w - tw - g) / 2; if (icon) this.icon(icon, sx + is / 2, y + h / 2, is, col); this.text(label, sx + g, y + h / 2, { size, weight: 600, color: col, max: w - 20 - g }); }
    c.restore(); return s;
  }
  slider(id, x, y, w, v, { icon, label, fmt, h = 56 } = {}, change) {
    v = Math.max(0, Math.min(1, v)); const top = label ? 34 : 0; if (label) { this.text(label, x + 2, y + 14, { size: 20, weight: 600 }); if (fmt) this.text(fmt(v), x + w - 2, y + 14, { size: 20, color: this.t.dim, align: 'right' }); }
    const by = y + top, s = this.region(id, x, by, w, h, { drag: (lx, ly, ev) => ev !== 'up' && change(Math.max(0, Math.min(1, (lx - h / 2) / (w - h)))), wheel: (d) => change(Math.max(0, Math.min(1, v - Math.sign(d) * 0.05))) });
    this.card(x, by, w, h, { r: h / 2 }); const fw = h + (w - h) * v; this.card(x, by, fw, h, { r: h / 2, fill: settings.accent });
    this.c.beginPath(); this.c.arc(x + fw - h / 2, by + h / 2, h / 2 - (s.hover || s.down ? 5 : 8), 0, 7); this.c.fillStyle = '#fff'; this.c.fill(); if (icon) this.icon(icon, x + fw - h / 2, by + h / 2, h * 0.4, '#14233f', 2.2); return top + h;
  }
  toggle(id, x, y, w, label, v, change, { sub, h = 72 } = {}) {
    const s = this.region(id, x, y, w, h, { click: () => change(!v), clickable: true }); this.card(x, y, w, h, { fill: s.hover ? this.t.hi : this.t.card });
    this.text(label, x + 22, y + h / 2 - (sub ? 12 : 0), { size: 22, weight: 600, max: w - 130 }); if (sub) this.text(sub, x + 22, y + h / 2 + 16, { size: 17, color: this.t.dim, max: w - 130 });
    const tx = x + w - 88, ty = y + h / 2 - 18; this.card(tx, ty, 66, 36, { r: 18, fill: v ? settings.accent : 'rgba(128,140,160,.45)' }); this.c.beginPath(); this.c.arc(tx + (v ? 48 : 18), ty + 18, 14, 0, 7); this.c.fillStyle = '#fff'; this.c.fill();
  }
  segmented(id, x, y, w, opts, val, change, { h = 58, size = 20 } = {}) {
    this.card(x, y, w, h, { r: h / 2 }); const bw = w / opts.length;
    opts.forEach(([k, l], i) => { const s = this.region(id + k, x + i * bw, y, bw, h, { click: () => change(k), clickable: true }); if (k === val || s.hover) this.card(x + i * bw + 5, y + 5, bw - 10, h - 10, { r: h / 2, fill: k === val ? settings.accent : this.t.hi }); this.text(l, x + (i + 0.5) * bw, y + h / 2, { size, weight: 600, align: 'center', color: k === val ? '#fff' : this.t.text, max: bw - 16 }); });
  }
  /** Lista rolável: `draw(larguraÚtil)` devolve a altura do conteúdo. */
  scroll(id, x, y, w, h, draw) {
    const s = this.scrolls[id] ||= { y: 0, max: 0, v: 0 }; s.h = h; this.regions.push({ id: 'sc:' + id, x, y, w, h, scroll: id });
    const c = this.c, P = [this.ox, this.oy, this.clip, this.inScroll]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y - s.y); this.ox = x; this.oy = y - s.y; this.clip = { x, y, w, h }; this.inScroll = id;
    const H = draw(w) || 0; c.restore(); [this.ox, this.oy, this.clip, this.inScroll] = P; s.max = Math.max(0, H - h); if (s.y > s.max) { s.y = s.max; this.host.redraw(); }
    if (s.max > 0) { const bh = Math.max(40, h * h / H); this.card(x + w - 7, y + (h - bh) * (s.y / s.max), 6, bh, { r: 3, fill: this.t.hi }); }
  }
  at(x, y) { for (let i = this.regions.length - 1; i >= 0; i--) { const r = this.regions[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r; } return null; }
}
