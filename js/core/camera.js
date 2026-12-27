// Câmera do aparelho: permissão, escolha de lente e recuperação.
import { settings } from './state.js';

const MSG = {
  NotAllowedError: 'Permissão da câmera negada. No Safari: toque em “aA” › Ajustes do Site › Câmera › Permitir.',
  NotFoundError: 'Nenhuma câmera encontrada neste aparelho.',
  NotReadableError: 'A câmera está em uso por outro app.',
  SecurityError: 'A câmera exige HTTPS.',
};
export class DeviceCamera {
  constructor() {
    this.video = document.getElementById('cam'); this.stream = null; this.front = false; this.error = ''; this.hasUltra = false; this.onchange = () => {};
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !this.wanted) return;
      if (!this.stream || this.stream.getVideoTracks()[0]?.readyState === 'ended') this.start(); else this.video.play().catch(() => {});
    });
  }
  get on() { return !!this.stream; }
  async start() {
    this.wanted = true; const job = this.job = (this.job || 0) + 1; this.error = '';
    if (!navigator.mediaDevices?.getUserMedia) { this.error = window.isSecureContext ? 'Este navegador não dá acesso à câmera.' : MSG.SecurityError; return false; }
    this.#stopTracks();
    const size = { width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } };
    let s;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...size } });
      const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const ultra = list.find(d => /ultra/i.test(d.label) && !/front|frontal/i.test(d.label));
      this.hasUltra = !!ultra;
      if (settings.camLens === 'ultra' && ultra && s.getVideoTracks()[0].getSettings().deviceId !== ultra.deviceId) {
        s.getTracks().forEach(t => t.stop());
        s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: ultra.deviceId }, ...size } });
      }
    } catch (e) { s?.getTracks().forEach(t => t.stop()); this.error = MSG[e.name] || 'Câmera indisponível: ' + e.message; this.onchange(); return false; }
    if (job !== this.job) { s.getTracks().forEach(t => t.stop()); return false; }
    const track = s.getVideoTracks()[0], facing = track.getSettings().facingMode;
    // Webcam de PC não informa facingMode: ela aponta para o usuário.
    this.front = facing ? facing === 'user' : !/iphone|ipad|android/i.test(navigator.userAgent) && !/back|traseira|rear/i.test(track.label);
    this.stream = s; this.video.srcObject = s;
    track.addEventListener('ended', () => { if (this.stream === s) { this.stream = null; this.error = 'A câmera foi interrompida.'; this.onchange(); } });
    try { await this.video.play(); } catch {}
    if (!this.video.videoWidth) await new Promise(r => { this.video.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });
    this.video.onresize = () => this.onchange();
    this.onchange(); return true;
  }
  #stopTracks() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; }
  stop() { this.wanted = false; this.job = (this.job || 0) + 1; this.#stopTracks(); this.video.srcObject = null; this.onchange(); }
}
