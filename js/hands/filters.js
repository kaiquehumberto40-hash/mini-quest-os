// Filtro One Euro: tira o tremor parado sem atrasar movimentos rápidos.
export class OneEuro {
  constructor(minCut = 1.4, beta = 6, dCut = 1) { this.mc = minCut; this.b = beta; this.dc = dCut; this.x = null; this.dx = 0; }
  static a(cut, dt) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  reset() { this.x = null; this.dx = 0; }
  next(v, dt) {
    if (this.x === null || !(dt > 0)) { this.x = this.x ?? v; return this.x; }
    const d = (v - this.x) / dt; this.dx += (d - this.dx) * OneEuro.a(this.dc, dt);
    return (this.x += (v - this.x) * OneEuro.a(this.mc + this.b * Math.abs(this.dx), dt));
  }
}
