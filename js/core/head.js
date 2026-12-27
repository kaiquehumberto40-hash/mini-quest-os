// Rotação da cabeça: giroscópio (3DoF) no iPhone, arrastar no toque/mouse.
import * as THREE from 'three';

const Q_CAM = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);

/** Converte ângulos do deviceorientation (graus) em quaternion de câmera. */
export function orientationToQuat(alpha, beta, gamma, screenAngle, out = new THREE.Quaternion()) {
  const r = Math.PI / 180;
  out.setFromEuler(new THREE.Euler(beta * r, alpha * r, -gamma * r, 'YXZ'));
  return out.multiply(Q_CAM).multiply(new THREE.Quaternion().setFromAxisAngle(Z, -screenAngle * r));
}
export function yawOf(q) {
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  if (Math.hypot(f.x, f.z) < 0.2) { f.set(0, f.y > 0 ? -1 : 1, 0).applyQuaternion(q); }
  return Math.atan2(-f.x, -f.z);
}

export class HeadTracker {
  constructor() {
    this.quat = new THREE.Quaternion(); this.raw = new THREE.Quaternion(); this.yaw = 0; this.pitch = 0;
    this.hasSensor = false; this.needCenter = true; this.status = 'inativo';
    this._on = (e) => {
      if (e.alpha === null || e.beta === null) return;
      const ang = screen.orientation?.angle ?? window.orientation ?? 0;
      orientationToQuat(e.alpha, e.beta, e.gamma, ang, this.raw);
      this.hasSensor = true; this.status = 'ativo';
      if (this.needCenter) { this.needCenter = false; this.yaw = -yawOf(this.raw); this.pitch = 0; this._snap = true; }
    };
  }
  /** Precisa ser chamado dentro de um toque (exigência do iOS). */
  async enable() {
    const D = window.DeviceOrientationEvent;
    if (!D) { this.status = 'sem sensor'; return false; }
    try {
      if (typeof D.requestPermission === 'function' && (await D.requestPermission()) !== 'granted') { this.status = 'permissão negada'; return false; }
    } catch (e) { this.status = 'erro: ' + e.message; return false; }
    window.removeEventListener('deviceorientation', this._on);
    window.addEventListener('deviceorientation', this._on);
    return true;
  }
  look(dx, dy) {
    this.yaw += dx;
    if (!this.hasSensor) this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch + dy));
  }
  recenter() { if (this.hasSensor) this.yaw = -yawOf(this.raw); else { this.yaw = 0; this.pitch = 0; } }
  update(dt) {
    const q = new THREE.Quaternion().setFromAxisAngle(Y, this.yaw);
    if (this.hasSensor) q.multiply(this.raw); else q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.pitch));
    // Filtro leve: some o tremor parado, sem atraso perceptível em giro rápido.
    const a = this.quat.angleTo(q), k = this._snap ? 1 : 1 - Math.exp(-dt * (18 + a * 400));
    this._snap = false; this.quat.slerp(q, k);
  }
}
