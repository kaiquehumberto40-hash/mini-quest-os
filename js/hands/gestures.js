// Gestos calculados só pela geometria dos 21 pontos (funções puras, testáveis).
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

export function newGesture() { return { pinch: 0, pinching: false, ratio: 1, hi: 0, min: 1, side: 1, sideHi: 0, tap: false, fist: false, open: false, point: false, name: 'nenhum', ext: [0, 0, 0, 0, 0] }; }

/** Soma dos cossenos das dobras → 1 dedo esticado, 0 dobrado. */
function extension(p, [a, b, c, d]) {
  const dir = (i, j) => { const v = { x: p[j].x - p[i].x, y: p[j].y - p[i].y, z: p[j].z - p[i].z }, l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
  const u = dir(a, b), v = dir(b, c), w = dir(c, d), m = dir(0, a), dot = (q, r) => q.x * r.x + q.y * r.y + q.z * r.z;
  return Math.max(0, Math.min(1, (dot(u, v) + dot(v, w) + dot(m, u) - 0.6) / 2.1));
}
/** Distância do ponto ao segmento a–b, com a profundidade pesando menos. */
function toSeg(p, a, b) { const k = 0.6, d = [b.x - a.x, b.y - a.y, (b.z - a.z) * k], q = [p.x - a.x, p.y - a.y, (p.z - a.z) * k], t = Math.max(0, Math.min(1, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t); }
export function classify(p, prev = newGesture(), sens = 0.5, thumb = true) {
  const s = dist(p[0], p[9]) || 1e-6, // A profundidade é a parte menos confiável de uma câmera só: pesa menos na distância entre os dedos.
    gap = (i) => Math.hypot(p[4].x - p[i].x, p[4].y - p[i].y, (p[4].z - p[i].z) * 0.6) / s, ratio = gap(8), on = 0.32 + 0.2 * sens, off = on + 0.14;
  const ext = [Math.max(0, Math.min(1, (dist(p[4], p[17]) / s - 0.75) / 0.5)), ...FINGERS.map(f => extension(p, f))];
  const reach = i => dist(p[i], p[0]) / s;
  const curled = [8, 12, 16, 20].filter(i => reach(i) < 1.12).length;
  const g = { ext, ratio };
  // Pinça vale com os outros dedos dobrados ou não. Fecha ao encostar ou num fechamento rápido; solta ao abrir um pouco.
  // No punho e na mão de lado o polegar encosta no meio do indicador, não na ponta.
  const indexOut = dist(p[8], p[5]) / s > 0.36 && ratio < gap(6), quick = prev.hi - ratio > 0.28 && ratio < on + 0.12;
  g.hi = Math.max(ratio, prev.hi - 0.04);
  // Ao soltar, os dedos ainda estão perto: só clica de novo se abrirem de verdade ou voltarem a fechar (evita clique duplo).
  const held = !prev.pinching && prev.low > 0 && ratio < off && ratio > prev.low - 0.1;
  // Toque do polegar em qualquer ponto do indicador ou do médio. Só vale se ele estava longe e encostou agora.
  g.side = Math.min(toSeg(p[4], p[5], p[6]), toSeg(p[4], p[6], p[7]), toSeg(p[4], p[7], p[8]), toSeg(p[4], p[10], p[11]), toSeg(p[4], p[11], p[12])) / s;
  g.sideHi = Math.max(g.side, (prev.sideHi || 0) - 0.03); const tap = thumb && ext[1] > 0.6 && Math.abs(ext[1] - (prev.ext?.[1] ?? 0)) < 0.2 && g.side < 0.13 + 0.1 * sens && g.sideHi - g.side > 0.2;
  g.pinching = prev.pinching ? ratio < off && !(curled === 4 && ext[1] < 0.2) && !(ratio > prev.min + 0.2 && ratio > on * 0.85) : !prev.fist && indexOut && !held && (ratio < on || quick);
  g.tap = prev.tap ? g.side < Math.max(0.3, prev.side0 + 0.14) : !prev.pinching && !g.pinching && !prev.fist && tap; g.side0 = prev.tap ? Math.min(prev.side0, g.side) : g.side;
  if (g.tap) g.pinching = true; else if (prev.tap) g.pinching = false;
  if (g.pinching || prev.pinching) g.sideHi = g.side; // depois de um clique, o polegar precisa se afastar antes de valer outro toque
  g.min = g.pinching ? Math.min(ratio, prev.pinching ? prev.min : 1) : 1; if (prev.pinching && !g.pinching) g.hi = ratio;
  g.low = g.pinching ? 0 : prev.pinching ? ratio : held ? Math.max(prev.low, ratio) : 0;
  g.fist = !g.pinching && (prev.fist ? curled >= 3 : curled === 4);
  g.pinch = Math.max(0, Math.min(1, 1 - (ratio - on) / 0.55));
  if (g.tap) g.pinch = 1;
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
