// Alimenta o MediaPipe com quadros da câmera. Worker quando dá; senão, thread principal.
import { settings } from '../core/state.js';

export class HandTracker {
  constructor(video) { this.video = video; this.status = 'desligado'; this.ready = false; this.busy = false; this.ms = 0; this.rate = 0; this.onresult = () => {}; this.onstatus = () => {}; this.n = 0; this.t0 = 0; this.lastT = -1; }
  #st(s) { this.status = s; this.onstatus(s); }
  async start() {
    if (this.ready || this.starting) return; this.starting = true; this.#st('carregando');
    try {
      try { await this.#worker(); this.mode = 'worker'; } catch (e) { console.warn('Worker de mãos indisponível, usando a thread principal:', e.message); this.worker?.terminate(); this.worker = null; await this.#main(); this.mode = 'principal'; }
      this.ready = true; this.#st('ativo');
    } catch (e) { this.error = e.message; this.#st('erro'); console.error('Rastreamento de mãos:', e); }
    this.starting = false;
  }
  stop() { this.worker?.terminate(); this.worker = null; this.lm?.close(); this.lm = null; this.ready = this.busy = false; this.#st('desligado'); }
  #worker() {
    return new Promise((ok, no) => {
      if (typeof OffscreenCanvas === 'undefined') return no(new Error('sem OffscreenCanvas'));
      const w = this.worker = new Worker(new URL('./worker.js', import.meta.url)), to = setTimeout(() => no(new Error('tempo esgotado')), 60000); let up = false, errs = 0;
      w.onerror = (e) => { clearTimeout(to); if (!up) no(new Error(e.message || 'falha no worker')); };
      w.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { up = true; clearTimeout(to); ok(); } else if (m.type === 'result') { errs = 0; this.busy = false; this.#done(m); }
        else if (m.type === 'error') { this.busy = false; clearTimeout(to); if (!up) no(new Error(m.message)); else if (++errs > 20) { this.error = m.message; this.stop(); this.#st('erro'); } }
      };
      w.postMessage({ type: 'init', delegate: settings.delegate });
    });
  }
  async #main() {
    const base = new URL('../../vendor/mediapipe/', import.meta.url).href;
    if (!window.MPVision) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = base + 'vision.js'; s.onload = ok; s.onerror = () => no(new Error('não foi possível baixar o MediaPipe')); document.head.append(s); });
    this.lm = await window.MPVision.HandLandmarker.createFromOptions({ wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' }, { baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: settings.delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5 });
  }
  /** Chamado a cada quadro renderizado; só processa quando há imagem nova. */
  async tick(now) {
    const v = this.video; if (!this.ready || this.busy || !v.videoWidth || v.readyState < 2 || v.currentTime === this.lastT) return;
    if (!this.worker && now - (this.lastRun || 0) < 45) return; this.lastRun = now; this.lastT = v.currentTime;
    const k = Math.min(1, 512 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
    this.cv ||= document.createElement('canvas'); if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.cx = this.cv.getContext('2d'); }
    this.cx.drawImage(v, 0, 0, w, h);
    try {
      if (this.worker) { this.busy = true; const bmp = await createImageBitmap(this.cv); if (this.worker) this.worker.postMessage({ type: 'frame', bmp, t: now }, [bmp]); else bmp.close(); }
      else { const t0 = performance.now(), r = this.lm.detectForVideo(this.cv, now); this.#done({ landmarks: r.landmarks, world: r.worldLandmarks, handed: r.handedness.map(q => q[0]), ms: performance.now() - t0, t: now }); }
    } catch (e) { this.busy = false; if (!this._w) { this._w = 1; console.warn('Quadro de mão perdido:', e); } }
  }
  #done(m) { this.ms = this.ms * 0.8 + m.ms * 0.2; this.n++; if (m.t - this.t0 > 1000) { this.rate = Math.round(this.n * 1000 / (m.t - this.t0)); this.n = 0; this.t0 = m.t; } m.vw = this.video.videoWidth; m.vh = this.video.videoHeight; this.onresult(m); }
}
