// Regras puras: mãos, jogos, calculadora, navegador, cabeça e ajustes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OneEuro, Motion } from '../js/hands/filters.js';
import { classify, estimateDepth } from '../js/hands/gestures.js';
import { synthPose } from '../js/hands/pose.js';
import { sanitize, DEFAULTS } from '../js/core/state.js';
import { orientationToQuat, yawOf } from '../js/core/head.js';
import { LEVELS, cells, supported } from '../js/games/levels.js';
import { Voxels } from '../js/games/voxel.js';
import { evaluate } from '../js/apps/calc.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('gestos: aberta, pinça, fechada e apontando nas duas mãos', () => {
  for (const left of [false, true]) {
    const g = (o) => classify(synthPose({ ...o, left }));
    assert.equal(g({}).name, 'aberta');
    assert.equal(g({ curl: [0, 0.15, 0.4, 0.5, 0.55], pinch: 1 }).name, 'pinça');
    assert.equal(g({ curl: [1, 1, 1, 1, 1] }).name, 'fechada');
    assert.equal(g({ curl: [0.8, 0, 1, 1, 1] }).name, 'apontando');
  }
});
test('pinça tem folga: não pisca no limite', () => {
  let g; const seq = [];
  for (const p of [0, 0.5, 1, 0.9, 0.8]) { g = classify(synthPose({ curl: [0, 0.15, 0.4, 0.5, 0.55], pinch: p }), g); seq.push(g.pinching); }
  assert.equal(seq[0], false); assert.deepEqual(seq.slice(2), [true, true, true]);
});
test('distância da mão sai do tamanho na imagem', () => {
  const w = synthPose(); for (const d of [0.25, 0.45, 0.8]) near(estimateDepth(w, w.map(p => ({ x: p.x / d, y: p.y / d }))), d, 1e-6);
});
test('One Euro tira tremor e acompanha movimento', () => {
  const f = new OneEuro(); let v = 0, max = 0;
  for (let i = 0; i < 200; i++) { v = f.next(i % 2 ? 0.002 : -0.002, 1 / 30); if (i > 20) max = Math.max(max, Math.abs(v)); }
  assert.ok(max < 0.0015); for (let i = 0; i < 40; i++) v = f.next(1, 1 / 30); near(v, 1, 0.02);
});
test('ajustes salvos inválidos voltam ao padrão', () => {
  assert.deepEqual(sanitize('lixo'), DEFAULTS);
  const s = sanitize({ volume: 9, ipd: 'x', pins: 'store', theme: 'claro', invasor: 1 });
  assert.equal(s.volume, 1); assert.equal(s.ipd, DEFAULTS.ipd); assert.deepEqual(s.pins, DEFAULTS.pins); assert.equal(s.theme, 'claro'); assert.ok(!('invasor' in s));
});
test('giroscópio: iPhone em pé e deitado olham para o horizonte', () => {
  const dir = (...a) => new THREE.Vector3(0, 0, -1).applyQuaternion(orientationToQuat(...a));
  near(dir(0, 90, 0, 0).y, 0); near(dir(0, 90, 0, 0).z, -1); near(dir(0, 0, -90, 90).y, 0, 1e-6);
  near(yawOf(orientationToQuat(40, 90, 0, 0)), 40 * Math.PI / 180, 1e-6);
});
test('Cube Master: toda fase pode ser montada', () => {
  for (const l of LEVELS) {
    let rest = cells(l); const done = new Set(); assert.ok(rest.length > 3);
    while (rest.length) { const ok = rest.filter(c => supported(c, done)); assert.ok(ok.length, 'fase impossível: ' + l.name); ok.forEach(c => done.add(`${c.x},${c.y},${c.z}`)); rest = rest.filter(c => !ok.includes(c)); }
  }
});
test('Sandbox: raio acha a face certa e o mundo salva e volta', () => {
  const v = new Voxels(8, 8); v.set(3, 0, 3, 2); const h = v.cast([3.5, 5, 3.5], [0, -1, 0]);
  assert.deepEqual([h.x, h.y, h.z], [3, 0, 3]); assert.deepEqual(h.n.map(Math.abs), [0, 1, 0]);
  assert.equal(v.cast([6.5, 5, 6.5], [0, -1, 0]).floor, true); assert.equal(v.cast([3.5, 5, 3.5], [0, 1, 0]), null);
  assert.equal(v.set(99, 0, 0, 1), false); const o = new Voxels(8, 8); o.restore(JSON.parse(JSON.stringify(v.serialize()))); assert.equal(o.get(3, 0, 3), 2); o.restore('x'); assert.equal(o.m.size, 0);
});
test('calculadora respeita a ordem das contas', () => {
  for (const [s, r] of [['2+3×4', 14], ['(2+3)×4', 20], ['10−4−3', 3], ['8÷4÷2', 1], ['50%', 0.5], ['1,5+1', 2.5], ['−3+5', 2]]) near(evaluate(s), r);
  assert.equal(evaluate('1÷0'), Infinity); assert.ok(Number.isNaN(evaluate('2+')));
});
test('navegador: endereço ou busca, sites bloqueados e perspectiva', async () => {
  const { parseAddress, isBlocked, quadMatrix } = await import('../js/apps/browser.js');
  assert.equal(parseAddress('threejs.org').url, 'https://threejs.org/'); assert.equal(parseAddress('http://a.com/x').url, 'https://a.com/x');
  assert.equal(parseAddress('como animar em 2d').t, 'search'); assert.equal(parseAddress('  '), null); assert.notEqual(parseAddress('javascript:alert(1)').t, 'url');
  assert.ok(isBlocked('https://m.youtube.com/')); assert.ok(isBlocked('https://www.google.com.br/')); assert.ok(!isBlocked('https://pt.wikipedia.org/')); assert.ok(!isBlocked('https://netflix.com.exemplo.org/'));
  const q = [[10, 20], [210, 40], [190, 160], [30, 140]], m = quadMatrix(400, 300, q);
  [[0, 0], [400, 0], [400, 300], [0, 300]].forEach(([x, y], i) => { const w = m[3] * x + m[7] * y + m[15]; near((m[0] * x + m[4] * y + m[12]) / w, q[i][0], 1e-6); near((m[1] * x + m[5] * y + m[13]) / w, q[i][1], 1e-6); });
});
test('pinça com os outros dedos dobrados é pinça, não mão fechada', () => {
  let g; for (const pinch of [0, 0.5, 1, 1]) g = classify(synthPose({ curl: [0.2, 0.55, 1, 1, 1], pinch }), g); assert.equal(g.name, 'pinça');
  for (const pinch of [0.6, 0.2, 0]) g = classify(synthPose({ curl: [0.2, 0.2, 1, 1, 1], pinch }), g); assert.equal(g.pinching, false);
});
test('erro de profundidade entre os dedos não impede a pinça', () => {
  const p = synthPose({ curl: [0, 0.15, 0.4, 0.5, 0.55], pinch: 1 }); p[8].z += 0.02; assert.equal(classify(p).name, 'pinça');
});
test('previsão: a mão a 12 leituras/s acompanha o movimento real', () => {
  const real = t => [0.15 * Math.sin(t * 4), 0, 0], lat = 0.06, step = 1 / 12, m = new Motion(); let next = 0, q = [], old = 0, x = 0, last = 0, e1 = 0, e2 = 0, n = 0;
  for (let t = 0; t < 6; t += 1 / 60) {
    if (t >= next) { q.push(t); next += step; } while (q.length && q[0] + lat <= t) { last = q.shift(); m.push(real(last), last); }
    x += (m.p[0] + m.lead(t)[0] - x) * (1 - Math.exp(-32 / 60)); old += (m.p[0] - old) * (1 - Math.exp(-26 / 60)); if (t > 1) { e1 += (x - real(t)[0]) ** 2; e2 += (old - real(t)[0]) ** 2; n++; }
  }
  assert.ok(Math.sqrt(e1 / n) < Math.sqrt(e2 / n) * 0.5, `${Math.sqrt(e1 / n)} vs ${Math.sqrt(e2 / n)}`);
});
test('mão parada não é projetada', () => { const m = new Motion(); for (let i = 0; i < 20; i++) m.push([i % 2 ? 0.0004 : 0, 0, 0], i / 15); assert.ok(Math.abs(m.lead(20 / 15)[0]) < 0.0005); });
test('polegar: encostar no lado do indicador clica; polegar já encostado não', () => {
  const pose = (k) => { const p = synthPose({ curl: [0, 0, 1, 1, 1] }), a = p[4], b = { x: p[6].x - 0.008, y: p[6].y, z: p[6].z - 0.008 }; p[4] = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }; return p; };
  let g; const run = (ks, on = true) => { for (const k of ks) g = classify(pose(k), g, 0.5, on); return g; };
  assert.equal(run([0, 0, 0.5, 1]).pinching, true); assert.equal(run([1, 1, 1]).pinching, true); assert.equal(run([0.5, 0.2, 0]).pinching, false);
  g = undefined; assert.equal(run([1, 1, 1, 1]).pinching, false); g = undefined; assert.equal(run([0, 0.5, 1], false).pinching, false);
});
test('fechar a mão não vira clique do polegar', () => { let g; for (const c of [0, 0.3, 0.6, 1, 1]) g = classify(synthPose({ curl: [c, c, c, c, c] }), g); assert.notEqual(g.tap, true); assert.equal(g.name, 'fechada'); });
test('pinça tremida e aberta devagar dá um clique só, nunca dois', () => {
  let s = 7; const R = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 - 0.5; }, path = [0, 0, 0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1, 1, 1, 0.85, 0.7, 0.55, 0.4, 0.25, 0.1, 0, 0, 0];
  for (let n = 0; n < 300; n++) { let g, k = 0, on = false; for (const pinch of path) { g = classify(synthPose({ curl: [0.2, 0.55, 1, 1, 1], pinch }).map(q => ({ x: q.x + R() * 0.003, y: q.y + R() * 0.003, z: q.z + R() * 0.014 })), g); if (g.pinching && !on) k++; on = g.pinching; } assert.equal(k, 1); }
});
