// Une rastreamento, filtros, gestos, modelo 3D e ponteiros de cada mão.
import * as THREE from 'three';
import { settings, on, emit } from '../core/state.js';
import { cameraTangents, CONVERGE } from '../core/engine.js';
import { HandTracker } from './tracker.js';
import { OneEuro, Motion } from './filters.js';
import { classify, newGesture, estimateDepth } from './gestures.js';
import { synthPose } from './pose.js';
import { HandModel } from './model.js';

const V = () => new THREE.Vector3(), N21 = [...Array(21).keys()];
// XRHand tem 25 juntas; estas são as equivalentes às 21 do MediaPipe.
const XRJ = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip', ...['index', 'middle', 'ring', 'pinky'].flatMap(f => ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(j => `${f}-finger-${j}`))];

class Hand {
  constructor(side, os) {
    this.side = side; this.model = new HandModel(side === 'left'); this.pts = N21.map(V); this.cam = N21.map(V); this.goal = N21.map(V); this.filters = N21.map(() => [new OneEuro(2.4, 60, 5), new OneEuro(2.4, 60, 5), new OneEuro(1.2, 6, 2)]); this.fd = new OneEuro(0.9, 1.2);
    this.motion = new Motion(); this.off = V(); this.flip = 0; this.gesture = newGesture(); this.fade = 0; this.seen = -1; this.visible = false; this.palm = V(); this.vel = V(); this.quat = new THREE.Quaternion(); this.depth = 0.45; this.pointer = os.pointers.get(side, 'hand'); this.pointer.color = side === 'left' ? 0xb79bff : 0x6fd6ff; this.pointer.hand = this;
    os.engine.scene.add(this.model.group);
  }
  reset() { this.filters.forEach(f => f.forEach(q => q.reset())); this.fd.reset(); this.motion.reset(); this.fresh = true; this.flip = 0; this.gesture = newGesture(); }
}
export class Hands {
  constructor(os, video) {
    this.os = os; this.tracker = new HandTracker(video); this.left = new Hand('left', os); this.right = new Hand('right', os); this.both = [this.left, this.right]; this.now = 0; this.menuT = 0; this.dim = 1;
    this.tracker.onresult = (m) => this.ingest(m); this.tracker.onstatus = (s) => emit('hands', s); this.tracker.wantFrame = () => os.engine.mr && !os.engine.xrMode && this.tracker.ms > 0 && this.tracker.ms < (os.engine.synced ? 65 : 48);
    const skin = () => this.both.forEach(h => h.model.skin(settings.handSkin)); skin(); on('set:handSkin', skin);
  }
  /** Recebe a detecção bruta e leva os pontos ao espaço da câmera, em metros. */
  ingest(m) {
    if (m.pic && m.landmarks.length) { this.os.engine.showFrame(m.pic); this.syncAt = this.now; }
    const front = this.os.engine.frontCam, { tx, ty } = cameraTangents(m.vw, m.vh, this.os.engine.camFovDeg), found = m.landmarks.map((lm, i) => {
      const w = m.world[i], u = lm.map(p => ({ x: (p.x - 0.5) * 2 * tx, y: (p.y - 0.5) * 2 * ty })); let label = m.handed[i]?.categoryName === 'Left' ? 'left' : 'right';
      if (settings.swapHands) label = label === 'left' ? 'right' : 'left'; return { w, u, label, score: m.handed[i]?.score || 0, d: estimateDepth(w, u) };
    });
    if (found.length === 2 && found[0].label === found[1].label) { // rótulo repetido: decide pela posição anterior
      const h = this[found[0].label], o = found[0].label === 'left' ? 'right' : 'left', e = (f) => Math.hypot(f.u[9].x * (front ? -1 : 1) - h.goal[9].x / h.depth, -f.u[9].y - h.goal[9].y / h.depth);
      const a = h.visible ? (e(found[0]) <= e(found[1]) ? 1 : 0) : (found[0].score >= found[1].score ? 1 : 0); found[a].label = o;
    }
    this.#keepSides(found, front);
    for (const f of found) {
      const h = this[f.label], t = m.t / 1000; if (this.now - h.seen > 0.6) h.reset(); const dt = h.fresh ? 0 : Math.max(0.005, t - h.t); h.t = t;
      let D = h.fd.next(f.d, dt); h.depth = front ? 0.45 : D; const mz = f.w.reduce((s, p) => s + p.z, 0) / 21, mir = front ? -1 : 1;
      f.w.forEach((p, i) => { const z = D + p.z - mz, z2 = front ? 0.45 - (p.z - mz) : z, F = h.filters[i]; h.goal[i].set(F[0].next(mir * f.u[i].x * z2, dt), F[1].next(-f.u[i].y * z2, dt), F[2].next(-z2, dt)); });
      const g = h.goal; h.motion.push(['x', 'y', 'z'].map(k => (g[0][k] + g[5][k] + g[9][k] + g[17][k]) / 4), t);
      if (h.fresh) { h.cam.forEach((c, i) => c.copy(h.goal[i])); h.fresh = false; h.offNew = true; }
      h.raw = f.w; h.gesture = classify(f.w, h.gesture, settings.pinchSens, settings.thumbTap); h.seen = this.now; h.fromXR = false;
    }
  }
  /** O rótulo esquerda/direita do modelo às vezes troca por um instante: a posição anterior tem prioridade. */
  #keepSides(found, front) {
    const alive = (h) => h.visible && !h.guided && !h.fromXR, gap = (f, h) => Math.hypot(f.u[9].x * (front ? -1 : 1) - h.goal[9].x / h.depth, -f.u[9].y - h.goal[9].y / h.depth), L = this.left, R = this.right;
    if (found.length === 2) { if (alive(L) && alive(R)) { const l = found.find(f => f.label === 'left'), r = found.find(f => f.label === 'right'); if (l && r && gap(l, R) + gap(r, L) < (gap(l, L) + gap(r, R)) * 0.6 && ++L.flip < 10) { l.label = 'right'; r.label = 'left'; } else L.flip = 0; } return; }
    const f = found[0]; if (!f) return; const own = this[f.label], other = own === L ? R : L;
    if (alive(other) && gap(f, other) < 0.3 && (!alive(own) || gap(f, other) < gap(f, own)) && ++other.flip < 10) f.label = other.side; else if (alive(own)) own.flip = 0;
  }
  #xr(frame) {
    const xr = this.os.engine.renderer.xr, s = xr.getSession(), ref = xr.getReferenceSpace(); if (!s || !frame) return;
    for (const src of s.inputSources) {
      const h = this[src.handedness]; if (!h) continue; h.xrSrc = src;
      if (src.hand && frame.getJointPose) {
        let ok = true; XRJ.forEach((j, i) => { const p = frame.getJointPose(src.hand.get(j), ref); if (p) h.pts[i].copy(p.transform.position); else ok = false; });
        if (ok) { h.seen = this.now; h.fromXR = true; h.gesture = classify(h.pts, h.gesture, settings.pinchSens, settings.thumbTap); }
      } else if (src.targetRaySpace) {
        const p = frame.getPose(src.targetRaySpace, ref), q = this.os.pointers.get('xr-' + src.handedness, 'xr'); q.active = !!p; q.near = true;
        if (p) { q.origin.copy(p.transform.position); q.quat.copy(p.transform.orientation); q.dir.set(0, 0, -1).applyQuaternion(q.quat); q.press = !!(src.gamepad?.buttons[0]?.pressed || src.gamepad?.buttons[1]?.pressed); }
      }
    }
  }
  /** Mão guiada: no modo toque, uma mão 3D acompanha o dedo/mouse (sem fingir rastreamento). */
  #guide(dt) {
    const h = this.right, p = this.os.pointers.list().find(q => q.kind === 'touch' || q.kind === 'mouse'); if (!settings.guideHand || !p || this.os.engine.stereo || (this.now - h.seen < 0.4 && !h.guided)) return;
    const k = h.gp = (h.gp ?? 0) + ((p.press ? 1 : 0) - (h.gp ?? 0)) * Math.min(1, dt * 18), pose = synthPose({ curl: [0, 0.18, 0.45, 0.55, 0.6], pinch: k }), tip = p.at(0.42), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, 0.15, 0.32)), w = V().set((pose[4].x + pose[8].x) / 2, (pose[4].y + pose[8].y) / 2, (pose[4].z + pose[8].z) / 2), Q = this.os.engine.viewQuat;
    pose.forEach((o, i) => h.pts[i].set(o.x - w.x, o.y - w.y, o.z - w.z).applyQuaternion(q).applyQuaternion(Q).add(tip)); h.gesture = classify(pose, h.gesture, settings.pinchSens, settings.thumbTap); h.seen = this.now; h.guided = true;
  }
  update(dt, t, frame) {
    this.now += dt; const e = this.os.engine; for (const h of this.both) if (h.guided && this.now - h.seen > 0.05) h.guided = false;
    if (e.xrMode) this.#xr(frame); else this.#guide(dt);
    if (settings.handsOn && !e.xrMode) this.tracker.tick(performance.now());
    if (e.synced && (this.now - this.syncAt > 0.25 || !e.mr)) e.showFrame(null);
    for (const h of this.both) {
      const vis = this.now - h.seen < 0.4, p = h.pointer; h.visible = vis; h.fade += ((vis ? 1 : 0) - h.fade) * Math.min(1, dt * (vis ? 12 : 9)); if (!vis && h.fade < 0.01) { h.fade = 0; h.steady = false; p.active = false; p.press = false; h.model.update(h.pts, t, 0, 0); continue; }
      if (!h.fromXR && !h.guided) { const k = e.synced ? 1 : 1 - Math.exp(-dt * 60), ld = V(); if (!e.synced) ld.fromArray(h.motion.lead(performance.now() / 1000, 0.08)).multiplyScalar(0.85); const gp = V(); h.cam.forEach((c, i) => { c.lerp(gp.copy(h.goal[i]).add(ld), k); h.pts[i].copy(c).applyQuaternion(e.viewQuat).add(e.viewPos); }); }
      const P = h.pts, palm = V().copy(P[0]).add(P[5]).add(P[9]).add(P[17]).multiplyScalar(0.25); if (dt > 0 && h.had) h.vel.lerp(palm.clone().sub(h.palm).divideScalar(dt), 0.35); else h.vel.set(0, 0, 0); h.had = vis; h.palm.copy(palm);
      const y = P[9].clone().sub(P[0]).normalize(), x = P[17].clone().sub(P[5]); if (h.side === 'left') x.negate(); const z = x.clone().cross(y).normalize(); x.crossVectors(y, z); h.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); h.normal = z; // z = dorso
      p.active = vis && !h.guided && !this.suspended; p.strength = h.gesture.pinch; p.depth = h.depth; p.quat.copy(h.quat); p.fist = h.gesture.fist; p.canDwell = h.gesture.point; p.near = h.fromXR;
      const grabbing = h.gesture.pinching || (h.gesture.fist && (p.captured?.fistable || (!p.captured && p.target?.fistable))); p.press = vis && grabbing;
      const G = h.gesture, tip = G.point && !G.pinching ? P[8].clone() : P[4].clone().add(P[8]).multiplyScalar(0.5); let aim = tip;
      if (!h.fromXR && !h.guided) { // a mira se apoia na palma: fechar a pinça não tira o cursor do lugar
        const iq = e.viewQuat.clone().invert(), o = tip.sub(palm).applyQuaternion(iq); if (h.offNew) { h.off.copy(o); h.offNew = false; } else if (!grabbing && G.ratio > 0.5) h.off.lerp(o, 1 - Math.exp(-dt * 7)); aim = h.off.clone().applyQuaternion(e.viewQuat).add(palm);
      }
      if (h.fromXR) { const sh = V().set(h.side === 'left' ? -0.17 : 0.17, -0.2, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-e.viewDir.x, -e.viewDir.z)).add(e.viewPos); p.origin.copy(aim); p.dir.copy(aim).sub(sh).normalize(); }
      else { p.origin.copy(e.viewPos); const d = aim.sub(e.viewPos).normalize(), a = p.dir.angleTo(d); if (h.guided || a > 0.5 || !h.steady) p.dir.copy(d); else p.dir.lerp(d, 1 - Math.exp(-dt * (9 + a * 700))).normalize(); h.steady = true; }
      let D = P; if (e.stereo && e.mr) { const s = CONVERGE / Math.max(0.15, h.palm.distanceTo(e.viewPos)); D = P.map(q => q.clone().sub(e.viewPos).multiplyScalar(s).add(e.viewPos)); } // alinha com o vídeo nos dois olhos
      h.model.update(D, t, h.gesture.pinch, h.fade * this.dim);
    }
    // Gesto de sistema: palma virada para você + pinça mantida abre/fecha a biblioteca.
    const m = this.both.find(h => h.visible && !h.guided && h.gesture.pinching && h.normal && h.normal.dot(h.palm.clone().sub(e.viewPos).normalize()) > 0.55 && !h.pointer.captured?.multi);
    if (m) { this.menuT += dt; if (this.menuT > 0.7 && !this.menuDone) { this.menuDone = true; emit('system-gesture'); } } else { this.menuT = 0; this.menuDone = false; }
  }
}
