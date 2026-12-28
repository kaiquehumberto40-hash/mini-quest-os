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
/** Preenche o tempo entre duas leituras: estima a velocidade e projeta a posição para agora. */
export class Motion {
  constructor() { this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.t = null; }
  reset() { this.t = null; this.v = [0, 0, 0]; }
  push(p, t) { const dt = this.t === null ? 0 : t - this.t; if (dt > 0.004) { const k = dt > 0.3 ? 0 : 0.85; this.v = p.map((q, i) => this.v[i] + ((q - this.p[i]) / dt - this.v[i]) * k); if (!k) this.v = [0, 0, 0]; } this.p = p; this.t = t; }
  /** Deslocamento previsto. Mão quase parada não é projetada, senão o tremor aumentaria. */
  lead(t, max = 0.15) { if (this.t === null) return [0, 0, 0]; const s = Math.hypot(...this.v), g = Math.min(1, Math.max(0, (s - 0.03) / 0.09)), d = Math.min(max, Math.max(0, t - this.t)) * g * 0.9; return this.v.map(v => v * d); }
}
