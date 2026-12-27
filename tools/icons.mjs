// Gera os ícones PNG do app sem dependências.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const rr = (x, y, w, h, r) => { const qx = Math.abs(x) - w + r, qy = Math.abs(y) - h + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
function png(n) {
  const raw = Buffer.alloc((n * 4 + 1) * n), aa = 2 / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1;
    let c = [10 + 26 * (1 - y), 16 + 30 * (1 - y) / 2, 44 + 50 * (1 - y) / 2];
    const mix = (d, col, k = 1) => { const a = Math.max(0, Math.min(1, .5 - d / aa)) * k; c = c.map((v, q) => v + (col[q] - v) * a); };
    const body = Math.max(rr(x, y, .66, .36, .26), -(Math.hypot(x, (y - .44) * 1.1) - .2));
    const g = Math.exp(-Math.max(body, 0) * 7) * .55; c = c.map((v, q) => v + ([50, 150, 255][q] - v) * g);
    mix(body, [235, 245, 255]);
    mix(Math.hypot(x + .3, y + .02) - .15, [20, 60, 160]); mix(Math.hypot(x - .3, y + .02) - .15, [20, 60, 160]);
    mix(Math.hypot(x + .3, y + .02) - .08, [80, 220, 255]); mix(Math.hypot(x - .3, y + .02) - .08, [80, 220, 255]);
    const o = j * (n * 4 + 1) + 1 + i * 4; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = 255;
  }
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), k = Buffer.alloc(4); l.writeUInt32BE(d.length); k.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, k]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const n of [180, 192, 512]) writeFileSync(`assets/icon-${n}.png`, png(n));
