// Mão 3D própria: um volume orgânico único (campo de distância → Surface Nets), com 16 ossos.
import * as THREE from 'three';
import { REST } from './pose.js';

const R = [0.016, 0.0145, 0.0128, 0.0112, 0.0096, 0.0112, 0.0099, 0.0089, 0.0077, 0.0112, 0.0101, 0.0091, 0.0079, 0.0106, 0.0095, 0.0086, 0.0074, 0.0097, 0.0084, 0.0075, 0.0066];
/** Ossos: 0 = palma; 1–3 polegar; 4–6 indicador; 7–9 médio; 10–12 anelar; 13–15 mínimo. */
export const BONES = [[0, 9]]; for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) BONES.push([1 + f * 4 + k, 2 + f * 4 + k]);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function cap(p, a, b, ra, rb) {
  const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2], u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2];
  const t = Math.max(0, Math.min(1, (x * u + y * v + z * w) / (u * u + v * v + w * w))); return [Math.hypot(x - u * t, y - v * t, z - w * t) - (ra + (rb - ra) * t), t];
}
const PALM = [[[-0.012, 0.004, 0], REST[5], 0.0165, 0.0135], [[-0.002, 0, 0.001], REST[9], 0.0175, 0.0137], [[0.008, 0, 0], REST[13], 0.0168, 0.013], [[0.015, 0.004, -0.001], REST[17], 0.0155, 0.0118], [[-0.006, 0.012, -0.007], REST[2], 0.0145, 0.0135], [[-0.011, -0.05, 0], [-0.009, 0.004, 0], 0.0165, 0.0155], [[0.011, -0.05, 0], [0.010, 0.004, 0], 0.0165, 0.0155], [[0.018, 0.022, -0.007], [0.028, 0.055, -0.006], 0.0125, 0.0105]];
const palmD = (p) => PALM.reduce((d, c) => smin(d, cap(p, ...c)[0], 0.012), 1);
function fingerD(p, f) { let d = 1; for (let k = 0; k < 3; k++) { const i = 1 + f * 4 + k; d = smin(d, cap(p, REST[i], REST[i + 1], R[i], R[i + 1])[0], 0.002); } return d; }
const sdf = (p) => { const m = palmD(p); let d = m; for (let f = 0; f < 5; f++) d = Math.min(d, smin(m, fingerD(p, f), f ? 0.006 : 0.012)); return d; };

let shared;
function buildGeometry() {
  if (shared) return shared;
  const h = 0.0031, lo = [-0.112, -0.052, -0.040], n = [66, 86, 22], [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), I = (x, y, z) => x + nx * (y + ny * z), P = (x, y, z) => [lo[0] + x * h, lo[1] + y * h, lo[2] + z * h];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) D[I(x, y, z)] = sdf(P(x, y, z));
  const vid = new Int32Array(D.length).fill(-1), pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = C.map(c => D[I(x + c[0], y + c[1], z + c[2])]); if (v.every(q => q > 0) || v.every(q => q <= 0)) continue;
    let a = 0, b = 0, c = 0, m = 0; for (const [i, j] of E) if ((v[i] > 0) !== (v[j] > 0)) { const t = v[i] / (v[i] - v[j]); a += C[i][0] + (C[j][0] - C[i][0]) * t; b += C[i][1] + (C[j][1] - C[i][1]) * t; c += C[i][2] + (C[j][2] - C[i][2]) * t; m++; }
    vid[I(x, y, z)] = pos.length / 3; pos.push(...P(x + a / m, y + b / m, z + c / m));
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = D[I(x, y, z)] <= 0;
    if (s !== D[I(x + 1, y, z)] <= 0) quad(vid[I(x, y - 1, z - 1)], vid[I(x, y, z - 1)], vid[I(x, y - 1, z)], vid[I(x, y, z)], !s);
    if (s !== D[I(x, y + 1, z)] <= 0) quad(vid[I(x - 1, y, z - 1)], vid[I(x, y, z - 1)], vid[I(x - 1, y, z)], vid[I(x, y, z)], s);
    if (s !== D[I(x, y, z + 1)] <= 0) quad(vid[I(x - 1, y - 1, z)], vid[I(x, y - 1, z)], vid[I(x - 1, y, z)], vid[I(x, y, z)], !s);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), info = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], e = 0.0012, d0 = sdf(p);
    const g = [0, 1, 2].map(k => { const q = [...p]; q[k] += e; return sdf(q) - d0; }), l = Math.hypot(...g) || 1; g.forEach((v, k) => { nor[i * 3 + k] = v / l; });
    const pm = palmD(p); let f = 0, best = 9; for (let k = 0; k < 5; k++) { const d = fingerD(p, k); if (d < best) { best = d; f = k; } }
    const c = [[0, pm]]; let near = 9, along = 0; for (let k = 0; k < 3; k++) { const j = 1 + f * 4 + k, [d, t] = cap(p, REST[j], REST[j + 1], R[j], R[j + 1]); c.push([1 + f * 3 + k, d]); if (d < near) { near = d; along = (k + t) / 3; } }
    const m = Math.min(...c.map(q => q[1])), w = c.map(([b, d]) => [b, Math.exp(-(d - m) / 0.0028)]), S = w.reduce((a, q) => a + q[1], 0);
    w.forEach(([b, v], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = v / S; });
    info[i * 3] = Math.max(0, Math.min(1, (p[1] + 0.05) / 0.25)); info[i * 3 + 1] = best < pm ? along : 0; info[i * 3 + 2] = best < pm ? f + 1 : 0;
  }
  return (shared = { pos: new Float32Array(pos), nor, si, sw, info, idx });
}
function geometryFor(left) {
  const s = buildGeometry(), g = new THREE.BufferGeometry(), pos = s.pos.slice(), nor = s.nor.slice(), idx = s.idx.slice();
  if (left) { for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; nor[i] *= -1; } for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(s.si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(s.sw, 4)); g.setAttribute('info', new THREE.BufferAttribute(s.info, 3)); g.setIndex(idx); return g;
}

export const SKINS = {
  holo: { name: 'Holográfica', body: 0x1158c8, rim: 0x6fdcff, line: 0x8ff0ff, o: 0.86, scan: 1, joint: 1, solid: 0 },
  neon: { name: 'Neon', body: 0x160a3a, rim: 0xff4fd0, line: 0x8b6bff, o: 0.72, scan: 0.35, joint: 1, solid: 0.1 },
  cristal: { name: 'Cristal', body: 0x9fc4ea, rim: 0xffffff, line: 0xbfe6ff, o: 0.42, scan: 0, joint: 0.35, solid: 0.35 },
  robo: { name: 'Robótica', body: 0x39455a, rim: 0x9db8e0, line: 0x32b8ff, o: 1, scan: 0, joint: 1, solid: 1 },
  ouro: { name: 'Dourada', body: 0xc78a22, rim: 0xffe2a0, line: 0xfff0c4, o: 1, scan: 0, joint: 0.4, solid: 1 },
  grafite: { name: 'Grafite', body: 0x1c222e, rim: 0x6f86ad, line: 0x3d8bff, o: 0.96, scan: 0, joint: 0.25, solid: 0.9 },
};
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
/** Matriz do osso: Y ao longo do osso, X no eixo de dobra. */
export function boneMatrix(a, b, ref, side, len, out) {
  _y.copy(b).sub(a); const L = _y.length() || 1e-5; _y.divideScalar(L); _x.copy(ref).addScaledVector(_y, -ref.dot(_y)); if (_x.lengthSq() < 1e-8) _x.set(_y.y, -_y.x, 0); _x.normalize(); _z.crossVectors(_x, _y);
  out.makeBasis(_x, _y, _z); out.scale(_z.set(side, len ? L / len : side, side)); return out.setPosition(a);
}
const frame = (p) => { const lat = p[17].clone().sub(p[5]).normalize(), up = p[9].clone().sub(p[0]).normalize(); return { lat, nor: lat.clone().cross(up).normalize() }; };

export class HandModel {
  constructor(left) {
    this.left = left; const rest = REST.map(([x, y, z]) => new THREE.Vector3(left ? -x : x, y, z)); this.rest = rest; const f = frame(rest);
    this.len = BONES.map(([a, b]) => rest[a].distanceTo(rest[b])); this.palmLen = rest[0].distanceTo(rest[9]) + rest[5].distanceTo(rest[17]);
    const inv = BONES.map(([a, b], i) => boneMatrix(rest[a], rest[b], i >= 1 && i <= 3 ? f.nor : f.lat, 1, 0, new THREE.Matrix4()).invert());
    this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.skeleton = new THREE.Skeleton(this.bones, inv);
    const geo = geometryFor(left);
    this.u = { uBody: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uLine: { value: new THREE.Color() }, uO: { value: 1 }, uScan: { value: 1 }, uJoint: { value: 1 }, uSolid: { value: 0 }, uT: { value: 0 }, uPinch: { value: 0 }, uFade: { value: 0 } };
    const vs = `#include <common>
      #include <skinning_pars_vertex>
      attribute vec3 info;varying vec3 vN,vP,vI,vR;void main(){
      #include <skinbase_vertex>
      vec3 transformed=position;vec3 objectNormal=normal;
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      vec4 mv=modelViewMatrix*vec4(transformed,1.);vP=mv.xyz;vN=normalMatrix*objectNormal;vI=info;vR=position;gl_Position=projectionMatrix*mv;}`;
    this.pre = new THREE.SkinnedMesh(geo, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'void main(){gl_FragColor=vec4(0.);}', colorWrite: false }));
    this.mesh = new THREE.SkinnedMesh(geo, new THREE.ShaderMaterial({ vertexShader: vs, uniforms: this.u, transparent: true, depthWrite: false,
      fragmentShader: `uniform vec3 uBody,uRim,uLine;uniform float uO,uScan,uJoint,uSolid,uT,uPinch,uFade;varying vec3 vN,vP,vI,vR;
      float band(float x,float c,float w){return smoothstep(w,0.,abs(x-c));}
      void main(){vec3 n=normalize(vN),v=normalize(-vP);float ndv=clamp(dot(n,v),0.,1.),fr=pow(1.-ndv,2.2);
      vec3 l=normalize(vec3(.35,.8,.55));float dif=.35+.65*clamp(dot(n,l),0.,1.),sp=pow(clamp(dot(reflect(-l,n),v),0.,1.),38.);
      float finger=step(.5,vI.z),tip=finger*smoothstep(.8,1.,vI.y);
      float j=finger*(band(vI.y,.335,.028)+band(vI.y,.668,.028));
      vec2 h=vR.xy*vec2(150.,150.);float circ=(1.-finger)*(band(fract(length(vR.xy-vec2(-.002,.052))*58.),.5,.07)*smoothstep(.05,.02,length(vR.xy-vec2(-.002,.052)))+band(vR.y,-.004,.0011)+band(vR.y,-.010,.0007));
      float scan=.5+.5*sin(vR.y*1500.-uT*7.);float pulse=band(fract(uT*.42),vI.x,.055);float cuff=smoothstep(-.05,-.022,vR.y);
      vec3 c=uBody*mix(.55+.5*ndv,dif*1.15,uSolid)+uRim*fr*mix(1.25,.5,uSolid)+vec3(1.)*sp*mix(.3,.65,uSolid);
      c+=uLine*((j+circ)*uJoint*.85+pulse*.55*(1.-uSolid*.6)+scan*uScan*.12+tip*(.18+uPinch*1.7));
      float a=mix(uO*(.72+.28*fr)+.3*(j+circ)*uJoint+pulse*.2+sp*.3+tip*.2,1.,step(.99,uO))*uFade*cuff;gl_FragColor=vec4(c,clamp(a,0.,1.));
      #include <colorspace_fragment>
      }` }));
    this.group = new THREE.Group(); this.group.visible = false;
    for (const m of [this.pre, this.mesh]) { m.frustumCulled = false; m.bindMode = THREE.DetachedBindMode; m.bind(this.skeleton, new THREE.Matrix4()); this.group.add(m); }
    this.pre.renderOrder = 900; this.mesh.renderOrder = 901;
    // Bracelete holográfico preso ao pulso.
    this.ring = new THREE.Group(); const mat = (o) => new THREE.MeshBasicMaterial({ color: 0x58d0ff, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); this.ringMats = [mat(0.85), mat(0.35)];
    const a = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0011, 6, 48), this.ringMats[0]), b = new THREE.Mesh(new THREE.RingGeometry(0.039, 0.045, 36, 1, 0, 4.4), this.ringMats[1]); this.arc = b; this.ring.add(a, b); this.ring.renderOrder = 902; this.group.add(this.ring);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x7fe3ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.glow.renderOrder = 903; this.group.add(this.glow);
  }
  skin(id, accent) { const s = SKINS[id] || SKINS.holo, u = this.u; u.uBody.value.set(s.body); u.uRim.value.set(s.rim); u.uLine.value.set(id === 'holo' || !accent ? s.line : s.line); u.uO.value = s.o; u.uScan.value = s.scan; u.uJoint.value = s.joint; u.uSolid.value = s.solid; this.ringMats.forEach(m => m.color.set(s.line)); this.glow.material.color.set(s.line); }
  /** p: 21 Vector3 no mundo. */
  update(p, t, pinch, fade) {
    this.group.visible = fade > 0.01; if (!this.group.visible) return;
    const f = frame(p), side = (p[0].distanceTo(p[9]) + p[5].distanceTo(p[17])) / this.palmLen;
    BONES.forEach(([a, b], i) => boneMatrix(p[a], p[b], i >= 1 && i <= 3 ? f.nor : f.lat, side, this.len[i], this.bones[i].matrixWorld)); this.skeleton.update();
    const u = this.u; u.uT.value = t; u.uPinch.value = pinch; u.uFade.value = fade; this.pre.visible = fade > 0.5;
    _m.copy(this.bones[0].matrixWorld).decompose(this.ring.position, this.ring.quaternion, _x); this.ring.scale.setScalar(side); this.ring.translateY(-0.018 * side); this.ring.rotateX(Math.PI / 2); this.arc.rotation.z = t * 1.3; this.ringMats[0].opacity = 0.85 * fade; this.ringMats[1].opacity = 0.4 * fade;
    this.glow.position.copy(p[4]).add(p[8]).multiplyScalar(0.5); const g = Math.max(0, pinch - 0.45) * 1.8; this.glow.scale.setScalar((0.02 + 0.05 * g) * side); this.glow.material.opacity = g * fade;
  }
}
let gt; export function glowTex() { if (gt) return gt; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (gt = new THREE.CanvasTexture(c)); }
