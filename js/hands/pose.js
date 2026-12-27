// Mão direita de referência (metros; dedos em +Y, dorso em +Z) e poses sintéticas.
export const REST = [
  [0, 0, 0], [-0.027, 0.022, -0.007], [-0.054, 0.048, -0.013], [-0.076, 0.072, -0.017], [-0.093, 0.094, -0.019],
  [-0.028, 0.092, 0], [-0.036, 0.134, 0], [-0.041, 0.159, 0], [-0.045, 0.181, 0],
  [-0.004, 0.096, 0.002], [-0.005, 0.141, 0.002], [-0.005, 0.170, 0.002], [-0.005, 0.194, 0.002],
  [0.019, 0.090, 0], [0.026, 0.131, 0], [0.031, 0.158, 0], [0.035, 0.181, 0],
  [0.040, 0.078, -0.003], [0.053, 0.108, -0.003], [0.061, 0.128, -0.003], [0.068, 0.147, -0.003],
];
export const toV = (a) => a.map(([x, y, z]) => ({ x, y, z }));

/** Cinemática simples: curl por dedo (0 esticado … 1 fechado) + pinça. */
export function synthPose({ curl = [0, 0, 0, 0, 0], pinch = 0, left = false } = {}) {
  const p = toV(REST);
  for (let f = 1; f < 5; f++) {
    const b = 1 + f * 4; let ang = 0;
    for (let k = 1; k < 4; k++) {
      ang += curl[f] * [1.45, 1.75, 1.05][k - 1]; const a = REST[b + k - 1], c = REST[b + k], dx = c[0] - a[0], L = Math.hypot(c[1] - a[1], c[2] - a[2]);
      p[b + k] = { x: p[b + k - 1].x + dx * (1 - curl[f] * 0.7), y: p[b + k - 1].y + Math.cos(ang) * L, z: p[b + k - 1].z - Math.sin(ang) * L };
    }
  }
  if (curl[0]) for (let k = 2; k < 5; k++) { const w = curl[0] * (k - 1) / 3; p[k].x += w * 0.075; p[k].z -= w * 0.04; p[k].y += w * -0.01; }
  if (pinch) {
    const m = { x: (p[8].x + p[4].x) / 2, y: (p[8].y + p[4].y) / 2 - 0.004, z: (p[8].z + p[4].z) / 2 - 0.022 };
    for (const [chain, off] of [[[2, 3, 4], -0.007], [[6, 7, 8], 0.007]]) { const tip = p[chain[2]], d = { x: m.x - tip.x, y: m.y + off - tip.y, z: m.z - tip.z }; chain.forEach((j, i) => { const w = pinch * [0.3, 0.68, 1][i]; p[j].x += d.x * w; p[j].y += d.y * w; p[j].z += d.z * w; }); }
  }
  if (left) p.forEach(q => { q.x = -q.x; });
  return p;
}
