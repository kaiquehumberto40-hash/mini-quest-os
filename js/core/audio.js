// Áudio: efeitos sintetizados, som ambiente por mundo e fontes espaciais (PannerNode HRTF).
import { settings, on } from './state.js';

let ctx, master, sfxBus, musicBus, noiseBuf, amb = null;

export function initAudio() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  // iOS: sem isto a chave de silencioso corta o WebAudio.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ctx = new AC({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor();
  master = ctx.createGain(); sfxBus = ctx.createGain(); musicBus = ctx.createGain();
  sfxBus.connect(master); musicBus.connect(master); master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const apply = () => {
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(settings.volume, t, 0.05);
    sfxBus.gain.setTargetAtTime(settings.sfx, t, 0.05);
    musicBus.gain.setTargetAtTime(settings.ambience ? settings.music : 0, t, 0.2);
  };
  apply();
  for (const k of ['volume', 'sfx', 'music', 'ambience']) on('set:' + k, apply);
  ctx.resume().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
  });
}
export const audioCtx = () => ctx;
export const masterBus = () => master;

/** Atualiza a posição do ouvinte com a cabeça. */
export function setListener(pos, fwd, up) {
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z;
    l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
    l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z;
  } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
}
export function createPanner(pos, { ref = 1.5, rolloff = 0.7 } = {}) {
  const p = ctx.createPanner();
  p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = rolloff;
  movePanner(p, pos);
  return p;
}
export function movePanner(p, pos) {
  if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
}

function tone(out, { f = 440, f2 = f, type = 'sine', dur = 0.12, g = 0.2, at = 0 }) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), a = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(a); a.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function noise(out, { f = 1200, f2 = f, q = 1, dur = 0.2, g = 0.2, at = 0, type = 'bandpass' }) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain();
  s.buffer = noiseBuf; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(a); a.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
const SFX = {
  hover: (o) => tone(o, { f: 1500, f2: 1700, dur: 0.035, g: 0.035 }),
  click: (o) => { tone(o, { f: 880, f2: 1320, dur: 0.07, g: 0.14 }); noise(o, { f: 4000, dur: 0.02, g: 0.05 }); },
  key: (o) => { tone(o, { f: 620, f2: 700, dur: 0.045, g: 0.1 }); noise(o, { f: 3000, dur: 0.015, g: 0.06 }); },
  open: (o) => { tone(o, { f: 330, f2: 660, dur: 0.2, g: 0.1 }); tone(o, { f: 495, f2: 990, dur: 0.25, g: 0.08, at: 0.05 }); },
  close: (o) => { tone(o, { f: 660, f2: 300, dur: 0.18, g: 0.1 }); },
  grab: (o) => { tone(o, { f: 260, f2: 420, dur: 0.08, g: 0.16 }); },
  drop: (o) => { tone(o, { f: 420, f2: 220, dur: 0.1, g: 0.16 }); },
  snap: (o) => { tone(o, { f: 520, f2: 540, dur: 0.05, g: 0.18, type: 'triangle' }); tone(o, { f: 1040, dur: 0.12, g: 0.1, at: 0.04 }); noise(o, { f: 2500, dur: 0.03, g: 0.12 }); },
  bad: (o) => tone(o, { f: 200, f2: 130, dur: 0.22, g: 0.16, type: 'sawtooth' }),
  notify: (o) => { tone(o, { f: 784, dur: 0.16, g: 0.12 }); tone(o, { f: 1175, dur: 0.3, g: 0.12, at: 0.11 }); },
  win: (o) => [523, 659, 784, 1047].forEach((f, i) => tone(o, { f, dur: 0.35, g: 0.14, at: i * 0.1, type: 'triangle' })),
  hit: (o) => { noise(o, { f: 700, f2: 200, dur: 0.1, g: 0.35 }); tone(o, { f: 190, f2: 80, dur: 0.14, g: 0.3 }); },
  bounce: (o) => tone(o, { f: 280, f2: 150, dur: 0.09, g: 0.2 }),
  shatter: (o) => { noise(o, { f: 5200, f2: 1600, dur: 0.28, g: 0.22, q: 0.6 }); tone(o, { f: 1200, f2: 1900, dur: 0.15, g: 0.08 }); },
  laser: (o) => tone(o, { f: 1400, f2: 240, dur: 0.12, g: 0.07, type: 'square' }),
  boom: (o) => { noise(o, { f: 900, f2: 60, dur: 0.55, g: 0.5, type: 'lowpass' }); tone(o, { f: 110, f2: 32, dur: 0.45, g: 0.35 }); },
  coin: (o) => { tone(o, { f: 988, dur: 0.08, g: 0.12, type: 'triangle' }); tone(o, { f: 1319, dur: 0.24, g: 0.12, at: 0.07, type: 'triangle' }); },
};
/** Toca um efeito; com `pos` (Vector3) ele sai daquele ponto do espaço. */
export function sfx(name, pos) {
  if (!ctx || ctx.state !== 'running' || !SFX[name]) return;
  if (!pos) return void SFX[name](sfxBus);
  const p = createPanner(pos); p.connect(sfxBus); SFX[name](p);
  setTimeout(() => p.disconnect(), 1500);
}

/** Drone ambiente: acordes lentos com filtro; cada mundo tem o seu. */
export function setAmbience(spec) {
  if (!ctx) return;
  if (amb) { const a = amb; a.g.gain.setTargetAtTime(0, ctx.currentTime, 0.5); setTimeout(() => { a.nodes.forEach(n => n.stop()); a.g.disconnect(); }, 2500); amb = null; }
  if (!spec) return;
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(), nodes = [];
  g.gain.value = 0; g.gain.setTargetAtTime(spec.gain ?? 0.16, ctx.currentTime, 1.6);
  lp.type = 'lowpass'; lp.frequency.value = spec.cut ?? 700; lp.connect(g); g.connect(musicBus);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.06; lg.gain.value = (spec.cut ?? 700) * 0.4; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); nodes.push(lfo);
  spec.notes.forEach((f, i) => {
    const o = ctx.createOscillator(), a = ctx.createGain(), p = ctx.createStereoPanner?.();
    o.type = spec.type || 'triangle'; o.frequency.value = f; o.detune.value = (i % 2 ? 5 : -5); a.gain.value = 0.5 / spec.notes.length;
    o.connect(a); if (p) { p.pan.value = (i / (spec.notes.length - 1 || 1)) * 1.4 - 0.7; a.connect(p); p.connect(lp); } else a.connect(lp);
    o.start(); nodes.push(o);
  });
  if (spec.noise) { const s = ctx.createBufferSource(), a = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; a.gain.value = spec.noise; s.connect(a); a.connect(lp); s.start(); nodes.push(s); }
  amb = { g, nodes };
}
