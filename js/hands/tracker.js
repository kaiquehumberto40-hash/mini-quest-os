// Alimenta o MediaPipe com quadros da câmera. Worker quando dá; senão, thread principal.
// No modo automático começa na CPU, testa a GPU em paralelo e só troca se ela for mais rápida e der o mesmo resultado.
import { settings, load, save } from '../core/state.js';

const PICK = 'mqos.hands.pick', TRY = 'mqos.hands.try', SIDE = 384, median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
export class HandTracker {
  constructor(video) { this.video = video; this.status = 'desligado'; this.ready = false; this.busy = false; this.ms = 0; this.rate = 0; this.onresult = () => {}; this.onstatus = () => {}; this.n = 0; this.t0 = 0; this.lastT = -1; this.trial = null; }
  #st(s) { this.status = s; this.onstatus(s); }
  #first() {
    if (settings.engine !== 'auto') return settings.engine;
    if (load(TRY, 0)) { save(TRY, 0); save(PICK, 'CPU'); } // a página caiu durante o teste da GPU: não insiste
    return load(PICK, null) || 'CPU';
  }
  async start() {
    if (this.ready || this.starting) return; this.starting = true; this.error = ''; this.#st('carregando'); let d = this.#first(); const job = this.job = (this.job || 0) + 1;
    try {
      try {
        if (d === 'GPU') { save(TRY, 1); setTimeout(() => save(TRY, 0), 8000); }
        try { this.worker = await this.#spawn(d); } catch (e) { if (d !== 'GPU') throw e; d = 'CPU'; save(TRY, 0); save(PICK, d); this.worker = await this.#spawn(d); }
        this.mode = 'worker';
      } catch (e) { console.warn('Worker de mãos indisponível, usando a thread principal:', e.message); this.worker = null; d = 'CPU'; await this.#main(); this.mode = 'principal'; }
      if (job !== this.job) { this.worker?.terminate(); this.worker = null; } else { this.delegate = d; this.hist = []; this.ready = true; this.#watch(); this.#st('ativo'); }
    } catch (e) { this.error = e.message; this.#st('erro'); console.error('Rastreamento de mãos:', e); }
    this.starting = false;
  }
  stop() { this.job = (this.job || 0) + 1; this.#endTrial(); this.worker?.terminate(); this.worker = null; this.lm?.close(); this.lm = null; this.ready = this.busy = false; this.#st('desligado'); }
  /** Marca quando a câmera entrega imagem nova. */
  #watch() { const v = this.video; if (!v.requestVideoFrameCallback || this.watching) return; this.watching = true; const f = () => { this.fresh = true; if (this.ready) v.requestVideoFrameCallback(f); else this.watching = false; }; v.requestVideoFrameCallback(f); }
  #spawn(delegate) {
    return new Promise((ok, no) => {
      if (typeof OffscreenCanvas === 'undefined') return no(new Error('sem OffscreenCanvas'));
      const w = new Worker(new URL('./worker.js', import.meta.url)); let up = false, errs = 0; const fail = (e) => { clearTimeout(to); w.terminate(); no(e); }, to = setTimeout(() => fail(new Error('tempo esgotado')), 60000);
      w.onerror = (e) => { if (!up) fail(new Error(e.message || 'falha no worker')); };
      w.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { up = true; clearTimeout(to); ok(w); return; }
        if (!up) { fail(new Error(m.message)); return; }
        if (this.trial?.w === w) { this.#judge(m); return; } if (this.worker !== w) return;
        this.busy = false; if (m.type === 'result') { errs = 0; this.#done(m); return; }
        if (++errs > 12) { this.stop(); if (this.delegate === 'GPU' && settings.engine === 'auto') { save(PICK, 'CPU'); this.start(); } else { this.error = m.message; this.#st('erro'); } }
      };
      w.postMessage({ type: 'init', delegate });
    });
  }
  async #main() {
    const base = new URL('../../vendor/mediapipe/', import.meta.url).href;
    if (!window.MPVision) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = base + 'vision.js'; s.onload = ok; s.onerror = () => no(new Error('não foi possível baixar o MediaPipe')); document.head.append(s); });
    this.lm = await window.MPVision.HandLandmarker.createFromOptions({ wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' }, { baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
  }
  // ---- escolha automática CPU/GPU
  async #startTrial() {
    this.tried = true; const job = this.job; save(TRY, 1); this.ontrial?.(); try { const w = await this.#spawn('GPU'); if (job !== this.job) { w.terminate(); save(TRY, 0); return; } this.trial = { w, ms: [], diff: [] }; } catch { save(TRY, 0); save(PICK, 'CPU'); }
  }
  #endTrial() { if (!this.trial) return; this.trial.w.terminate(); this.trial = null; save(TRY, 0); }
  #judge(m) {
    const T = this.trial; this.busy = false; if (m.type !== 'result') { this.#endTrial(); save(PICK, 'CPU'); return; }
    T.count = (T.count || 0) + 1; const a = this.lastRes?.landmarks[0], near = a && m.landmarks.length ? Math.min(...m.landmarks.map(b => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y))))) : null;
    if (T.count > 4) { T.ms.push(m.ms); if (a) T.diff.push(near ?? 1); } if (T.ms.length < 16) return;
    const good = T.diff.length >= 8 && median(T.diff) < 0.06, fast = median(T.ms) < median(this.hist) * 0.75;
    if (T.diff.length < 8) { this.#endTrial(); this.tried = false; this.hist = []; return; } // a mão saiu de vista: tenta de novo depois
    if (good && fast) { const old = this.worker; this.worker = T.w; this.trial = null; old.terminate(); this.delegate = 'GPU'; this.ms = median(T.ms); save(PICK, 'GPU'); setTimeout(() => save(TRY, 0), 8000); } else { this.#endTrial(); save(PICK, 'CPU'); }
  }
  /** Chamado a cada quadro e logo após cada resultado; só processa imagem nova. */
  async tick(now) {
    const v = this.video; if (!this.ready || this.busy || !v.videoWidth || v.readyState < 2) return; if (this.watching ? !this.fresh : v.currentTime === this.lastT) return;
    if (!this.worker && now - (this.lastRun || 0) < 45) return; this.lastRun = now; this.lastT = v.currentTime; this.fresh = false;
    const k = Math.min(1, SIDE / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
    this.cv ||= document.createElement('canvas'); if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.cx = this.cv.getContext('2d', { alpha: false }); }
    this.cx.drawImage(v, 0, 0, w, h);
    try {
      if (this.worker) { this.busy = true; const T = this.trial, sh = T && (this.turn = !this.turn), bmp = await createImageBitmap(this.cv), to = sh && this.trial === T ? T.w : this.worker; if (to) to.postMessage({ type: 'frame', bmp, t: now }, [bmp]); else bmp.close(); }
      else { const t0 = performance.now(), r = this.lm.detectForVideo(this.cv, now); this.#done({ landmarks: r.landmarks, world: r.worldLandmarks, handed: r.handedness.map(q => q[0]), ms: performance.now() - t0, t: now }); }
    } catch (e) { this.busy = false; if (!this._w) { this._w = 1; console.warn('Quadro de mão perdido:', e); } }
  }
  #done(m) {
    this.ms = this.ms * 0.8 + m.ms * 0.2; this.n++; if (m.t - this.t0 > 1000) { this.rate = Math.round(this.n * 1000 / (m.t - this.t0)); this.n = 0; this.t0 = m.t; }
    m.vw = this.video.videoWidth; m.vh = this.video.videoHeight; this.lastRes = m; if (m.landmarks.length) { this.hist.push(m.ms); if (this.hist.length > 30) this.hist.shift(); }
    if (this.worker && settings.engine === 'auto' && !this.tried && !this.trial && this.delegate === 'CPU' && !load(PICK, null) && this.hist.length >= 30 && median(this.hist) > 14) this.#startTrial();
    this.onresult(m); if (this.worker) this.tick(performance.now());
  }
}
