// Peças comuns dos ambientes: materiais, texturas procedurais e fusão de malhas estáticas.
import * as THREE from 'three';
export const C = (h) => new THREE.Color(h);
export const std = (color, rough = 0.8, metal = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...o });
export const glow = (color, k = 1, o = {}) => new THREE.MeshBasicMaterial({ color: C(color).multiplyScalar(k), ...o });
export function add(g, geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; }
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 20, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
/** Caixa com cantos arredondados. */
export function rbox(w, h, d, r = 0.05, seg = 2) {
  const S = [w, h, d], n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(); r = Math.min(r, w / 2, h / 2, d / 2);
  for (let i = 0; i < p.count; i++) {
    // As linhas centrais da malha separam o miolo plano dos cantos curvos.
    const u = [0, 1, 2].map(k => p.getComponent(i, k) * n), core = u.map((q, k) => Math.sign(q) * (S[k] / 2 - r));
    v.set(...u.map(q => Math.sign(q) * (Math.abs(q) - 0.5) / seg)).normalize(); p.setXYZ(i, core[0] + v.x * r, core[1] + v.y * r, core[2] + v.z * r); N.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
export function canvasTex(w, h, draw, { repeat, srgb = true } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; }
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function sky(top, mid, low, { r = 120, sun, sunCol = '#fff' } = {}) {
  return Object.assign(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: C(top) }, b: { value: C(mid) }, c: { value: C(low) }, s: { value: (sun || new THREE.Vector3(0, -1, 0)).clone().normalize() }, k: { value: C(sunCol) }, on: { value: sun ? 1 : 0 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 a,b,c,s,k;uniform float on;varying vec3 d;void main(){vec3 n=normalize(d);float h=n.y;vec3 q=h>0.?mix(b,a,pow(h,.55)):mix(b,c,pow(-h,.4));float z=max(dot(n,s),0.);q+=on*k*(pow(z,900.)*3.+pow(z,40.)*.35+pow(z,6.)*.14);gl_FragColor=vec4(q,1.);
      #include <colorspace_fragment>
      }` })), { renderOrder: -500, frustumCulled: false });
}
export function stars(n = 1200, r = 100, seed = 3, size = 1.7, half = false) { const R = rng(seed), p = [], c = []; for (let i = 0; i < n; i++) { let y = R() * 2 - 1; if (half) y = Math.abs(y) * 0.95 + 0.03; const a = R() * 6.283, s = Math.sqrt(1 - y * y), b = 0.35 + R() ** 3 * 0.9; p.push(Math.cos(a) * s * r, y * r, Math.sin(a) * s * r); c.push(b * (0.8 + R() * 0.3), b * 0.95, b * (0.9 + R() * 0.3)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, depthWrite: false })); m.renderOrder = -490; return m; }
export function blob(g, x, z, w, d, o = 0.5, y = 0.006) { blob.t ||= canvasTex(64, 64, (c) => { const q = c.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }); const m = add(g, new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blob.t, transparent: true, opacity: o, depthWrite: false }), x, y, z, 0, -Math.PI / 2); m.userData.keep = true; return m; }
export function lights(g, sky, ground, hi, sun, si, pos) { g.add(new THREE.HemisphereLight(sky, ground, hi)); const d = new THREE.DirectionalLight(sun, si); d.position.set(...pos); g.add(d); return d; }
/** Junta malhas estáticas de mesmo material em um único draw call. */
export function mergeStatic(root) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map();
  root.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.keep || o.userData.dyn || Array.isArray(o.material) || o.material.isShaderMaterial) return; for (let p = o.parent; p && p !== root; p = p.parent) if (p.userData.dyn) return; (by.get(o.material) || by.set(o.material, []).get(o.material)).push(o); });
  for (const [mat, list] of by) {
    if (list.length < 2) continue; let n = 0; const gs = list.map(o => { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld)); n += g.attributes.position.count; return g; }); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let i = 0;
    for (const g of gs) { P.set(g.attributes.position.array, i * 3); N.set(g.attributes.normal.array, i * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, i * 2); i += g.attributes.position.count; g.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); list.forEach(o => { o.removeFromParent(); o.geometry.dispose(); }); root.add(new THREE.Mesh(g, mat));
  }
}
export function disposeTree(root) { root.traverse(o => { o.userData.dispose?.(); if (o.geometry) o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach(m => { for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k] && m[k] !== blob.t && !m[k].userData.shared) m[k].dispose(); m.dispose(); }); o.dispose?.(); }); }
