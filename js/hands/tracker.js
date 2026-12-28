// Alimenta o MediaPipe com quadros da câmera. Worker quando dá; senão, thread principal.
// No modo automático compara CPU e GPU numa imagem fixa, antes de começar, e guarda a melhor.
import { settings, load, save } from '../core/state.js';

const PICK = 'mqos.hands.pick2', TRY = 'mqos.hands.try', SIDE = 384;
export class HandTracker {
  constructor(video) { this.video = video; this.status = 'desligado'; this.ready = false; this.busy = false; this.ms = 0; this.rate = 0; this.onresult = () => {}; this.onstatus = () => {}; this.n = 0; this.t0 = 0; this.lastT = -1; this.frames = [0, 1].map(() => document.createElement('canvas')); this.seenAt = -1e9; }
  get frameSide() { return matchMedia('(pointer: coarse)').matches ? 960 : 1280; }
  #st(s) { this.status = s; this.onstatus(s); }
  #first() {
    if (settings.engine !== 'auto') return settings.engine;
    if (load(TRY, 0)) { save(TRY, 0); save(PICK, 'CPU'); } // a página caiu durante o teste da GPU: não insiste
    return load(PICK, null) || 'auto';
  }
  async start() {
    if (this.ready || this.starting) return; this.starting = true; this.error = ''; this.#st('carregando'); let d = this.#first(); const job = this.job = (this.job || 0) + 1;
    try {
      try {
        if (d !== 'CPU') { // marca a tentativa: se a GPU derrubar a página, a próxima vez vai direto na CPU
          save(TRY, 1); const g = await this.#spawn('GPU').catch(() => null); save(TRY, 0);
          if (d === 'auto') { const c = g?.ok && g.ms < 14 ? null : await this.#spawn('CPU'), gpu = !!g?.ok && (!c || g.ms < c.ms * 0.85); (gpu ? c : g)?.w.terminate(); this.bench = { GPU: g?.ms, CPU: c?.ms }; this.worker = (gpu ? g : c).w; d = gpu ? 'GPU' : 'CPU'; save(PICK, d); }
          else if (g?.ok) this.worker = g.w; else { g?.w.terminate(); save(PICK, d = 'CPU'); }
        }
        if (d === 'CPU' && !this.worker) this.worker = (await this.#spawn('CPU')).w;
        this.mode = 'worker';
      } catch (e) { console.warn('Worker de mãos indisponível, usando a thread principal:', e.message); this.worker = null; d = 'CPU'; await this.#main(); this.mode = 'principal'; }
      if (job !== this.job) { this.worker?.terminate(); this.worker = null; } else { this.delegate = d; this.ready = true; this.#watch(); this.#st('ativo'); }
    } catch (e) { this.error = e.message; this.#st('erro'); console.error('Rastreamento de mãos:', e); }
    this.starting = false;
  }
  stop() { this.job = (this.job || 0) + 1; this.worker?.terminate(); this.worker = null; this.lm?.close(); this.lm = null; this.ready = this.busy = false; this.#st('desligado'); }
  /** Marca quando a câmera entrega imagem nova. */
  #watch() { const v = this.video; if (!v.requestVideoFrameCallback || this.watching) return; this.watching = true; const f = () => { this.fresh = true; if (this.ready) v.requestVideoFrameCallback(f); else this.watching = false; }; v.requestVideoFrameCallback(f); }
  #spawn(delegate) {
    return new Promise((ok, no) => {
      if (typeof OffscreenCanvas === 'undefined') return no(new Error('sem OffscreenCanvas'));
      const w = new Worker(new URL('./worker.js', import.meta.url)); let up = false, errs = 0; const fail = (e) => { clearTimeout(to); w.terminate(); no(e); }, to = setTimeout(() => fail(new Error('tempo esgotado')), 60000);
      w.onerror = (e) => { if (!up) fail(new Error(e.message || 'falha no worker')); };
      w.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { up = true; clearTimeout(to); ok({ w, ok: m.ok, ms: m.ms }); return; }
        if (!up) { fail(new Error(m.message)); return; }
        if (this.worker !== w) return;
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
  /** Chamado a cada quadro e logo após cada resultado; só processa imagem nova. */
  async tick(now) {
    const v = this.video; if (!this.ready || this.busy || !v.videoWidth || v.readyState < 2) return; if (this.watching ? !this.fresh : v.currentTime === this.lastT) return;
    if (!this.worker && now - (this.lastRun || 0) < 45) return; this.lastRun = now; this.lastT = v.currentTime; this.fresh = false;
    const k = Math.min(1, SIDE / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
    this.cv ||= document.createElement('canvas'); if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.cx = this.cv.getContext('2d', { alpha: false }); }
    // Com mão à vista, guarda o quadro inteiro: ele aparece junto com a mão lida nele, e os dois ficam colados.
    let src = v, pic = null; if (this.wantFrame?.() && now - this.seenAt < 400) { pic = this.frames[this.fi = 1 - (this.fi || 0)]; const q = Math.min(1, this.frameSide / Math.max(v.videoWidth, v.videoHeight)), fw = Math.round(v.videoWidth * q), fh = Math.round(v.videoHeight * q); if (pic.width !== fw || pic.height !== fh) { pic.width = fw; pic.height = fh; } (pic.cx ||= pic.getContext('2d', { alpha: false })).drawImage(v, 0, 0, fw, fh); src = pic; }
    this.pic = pic; this.cx.drawImage(src, 0, 0, w, h);
    try {
      if (this.worker) { this.busy = true; const bmp = await createImageBitmap(this.cv); if (this.worker) this.worker.postMessage({ type: 'frame', bmp, t: now }, [bmp]); else bmp.close(); }
      else { const t0 = performance.now(), r = this.lm.detectForVideo(this.cv, now); this.#done({ landmarks: r.landmarks, world: r.worldLandmarks, handed: r.handedness.map(q => q[0]), ms: performance.now() - t0, t: now }); }
    } catch (e) { this.busy = false; if (!this._w) { this._w = 1; console.warn('Quadro de mão perdido:', e); } }
  }
  #done(m) {
    this.ms = this.ms * 0.8 + m.ms * 0.2; this.n++; if (m.t - this.t0 > 1000) { this.rate = Math.round(this.n * 1000 / (m.t - this.t0)); this.n = 0; this.t0 = m.t; }
    m.vw = this.video.videoWidth; m.vh = this.video.videoHeight; m.pic = this.pic; this.lastRes = m; if (m.landmarks.length) this.seenAt = m.t;
    this.onresult(m); if (this.worker) this.tick(performance.now());
  }
}
