// Gestos calculados só pela geometria dos 21 pontos (funções puras, testáveis).
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

export function newGesture() { return { pinch: 0, pinching: false, fist: false, open: false, point: false, name: 'nenhum', ext: [0, 0, 0, 0, 0] }; }

/** Soma dos cossenos das dobras → 1 dedo esticado, 0 dobrado. */
function extension(p, [a, b, c, d]) {
  const dir = (i, j) => { const v = { x: p[j].x - p[i].x, y: p[j].y - p[i].y, z: p[j].z - p[i].z }, l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
  const u = dir(a, b), v = dir(b, c), w = dir(c, d), m = dir(0, a), dot = (q, r) => q.x * r.x + q.y * r.y + q.z * r.z;
  return Math.max(0, Math.min(1, (dot(u, v) + dot(v, w) + dot(m, u) - 0.6) / 2.1));
}
export function classify(p, prev = newGesture(), sens = 0.5) {
  const s = dist(p[0], p[9]) || 1e-6, ratio = dist(p[4], p[8]) / s, on = 0.28 + 0.18 * sens, off = on + 0.17;
  const ext = [Math.max(0, Math.min(1, (dist(p[4], p[17]) / s - 0.75) / 0.5)), ...FINGERS.map(f => extension(p, f))];
  const reach = i => dist(p[i], p[0]) / s;
  const curled = [8, 12, 16, 20].filter(i => reach(i) < 1.12).length;
  const g = { ext, ratio };
  g.fist = prev.fist ? curled >= 3 : curled === 4;
  const indexOut = reach(8) > 1.02;
  g.pinching = prev.pinching ? ratio < off && !(curled === 4 && !indexOut) : ratio < on && indexOut && !g.fist;
  g.pinch = Math.max(0, Math.min(1, 1 - (ratio - on) / 0.55));
  g.point = !g.pinching && ext[1] > 0.7 && ext[2] < 0.5 && ext[3] < 0.5 && ext[4] < 0.6;
  g.open = !g.pinching && ext.slice(1).every(e => e > 0.68);
  g.name = g.pinching ? 'pinça' : g.fist ? 'fechada' : g.point ? 'apontando' : g.open ? 'aberta' : 'relaxada';
  return g;
}
/** Distância da mão (m) comparando o tamanho real com o tamanho projetado. `u` = tangentes de visão. */
export function estimateDepth(world, u) {
  let wx = 0, wy = 0, ux = 0, uy = 0; const n = world.length;
  for (let i = 0; i < n; i++) { wx += world[i].x / n; wy += world[i].y / n; ux += u[i].x / n; uy += u[i].y / n; }
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) { a += (world[i].x - wx) ** 2 + (world[i].y - wy) ** 2; b += (u[i].x - ux) ** 2 + (u[i].y - uy) ** 2; }
  return b > 0 ? Math.min(1.4, Math.max(0.12, Math.sqrt(a / b))) : 0.45;
}
