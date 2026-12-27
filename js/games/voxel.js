// Grade de blocos: dados puros (sem Three.js), com percurso de raio exato.
export class Voxels {
  constructor(n = 28, h = 20) { this.n = n; this.h = h; this.m = new Map(); }
  k(x, y, z) { return x + this.n * (z + this.n * y); } inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.n && z < this.n && y < this.h; }
  get(x, y, z) { return this.inside(x, y, z) ? this.m.get(this.k(x, y, z)) : undefined; } set(x, y, z, t) { if (!this.inside(x, y, z)) return false; if (t === undefined) this.m.delete(this.k(x, y, z)); else this.m.set(this.k(x, y, z), t); return true; }
  *each() { for (const [k, t] of this.m) { const y = Math.floor(k / (this.n * this.n)), r = k - y * this.n * this.n, z = Math.floor(r / this.n); yield [r - z * this.n, y, z, t]; } }
  /** o, d em unidades de bloco. Devolve bloco (ou chão) atingido e a face. */
  cast(o, d, max = 400) {
    const e = 1e-9, D = d.map(v => Math.abs(v) < e ? e : v), S = [this.n, this.h, this.n]; let t0 = 0, t1 = max, face = -1; for (let i = 0; i < 3; i++) { let a = -o[i] / D[i], b = (S[i] - o[i]) / D[i]; if (a > b) [a, b] = [b, a]; if (a > t0) { t0 = a; face = i; } t1 = Math.min(t1, b); }
    const floor = () => { const t = -o[1] / D[1], x = Math.floor(o[0] + D[0] * t), z = Math.floor(o[2] + D[2] * t); return D[1] < 0 && o[1] > 0 && t <= max && this.inside(x, 0, z) ? { x, y: -1, z, n: [0, 1, 0], t, floor: true } : null; }; if (t0 > t1) return floor();
    const p = o.map((v, i) => v + D[i] * (t0 + 1e-6)), c = p.map((v, i) => Math.min(S[i] - 1, Math.max(0, Math.floor(v)))), st = D.map(Math.sign), dt = D.map(v => Math.abs(1 / v)), tm = c.map((v, i) => ((st[i] > 0 ? v + 1 : v) - o[i]) / D[i]); let n = [0, 0, 0], t = t0; if (face >= 0) n[face] = -st[face];
    for (let i = 0; i < 300; i++) { if (this.get(...c) !== undefined) return { x: c[0], y: c[1], z: c[2], n, t }; const a = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : tm[1] < tm[2] ? 1 : 2; t = tm[a]; if (t > t1) break; c[a] += st[a]; tm[a] += dt[a]; n = [0, 0, 0]; n[a] = -st[a]; if (!this.inside(...c)) break; } return floor();
  }
  serialize() { return [...this.m].flat(); } restore(a) { this.m.clear(); if (Array.isArray(a)) for (let i = 0; i + 1 < a.length; i += 2) if (Number.isInteger(a[i]) && a[i] >= 0 && a[i] < this.n * this.n * this.h && Number.isInteger(a[i + 1])) this.m.set(a[i], a[i + 1]); }
}
