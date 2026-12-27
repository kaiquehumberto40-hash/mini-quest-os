// Só para testes: injeta mãos sintéticas no mesmo caminho dos dados do MediaPipe.
import { synthPose } from '../js/hands/pose.js';
import { cameraTangents } from '../js/core/engine.js';
let specs = [];
export const feed = (s) => { specs = s; };
/** Põe o ponto de pinça da mão na direção (tangentes) x,y da câmera. */
export const aim = (x, y, pinch = 0, o = {}) => ({ x, y, d: 0.42, pose: { curl: [0, 0.15, 0.4, 0.5, 0.55], pinch, ...o.pose }, aim: true, ...o });
setInterval(() => {
  const os = window.mqos; if (!specs.length || !os) return; const { tx, ty } = cameraTangents(1280, 960, os.engine.camFovDeg), m = { world: [], landmarks: [], handed: [], t: performance.now(), vw: 1280, vh: 960 };
  for (const h of specs) { const p = synthPose({ ...h.pose, left: h.left }), c = Math.cos(h.roll || 0), n = Math.sin(h.roll || 0), w = p.map(q => ({ x: q.x * c - q.y * n, y: -(q.x * n + q.y * c), z: -q.z })), D = h.d, ox = h.aim ? (w[4].x + w[8].x) / 2 : 0, oy = h.aim ? (w[4].y + w[8].y) / 2 : 0; m.world.push(w); m.landmarks.push(w.map(q => ({ x: 0.5 + ((q.x - ox) / D + h.x) / (2 * tx), y: 0.5 + ((q.y - oy) / D - h.y) / (2 * ty), z: 0 }))); m.handed.push({ categoryName: h.left ? 'Left' : 'Right', score: 0.9 }); }
  os.hands.ingest(m);
}, 33);
