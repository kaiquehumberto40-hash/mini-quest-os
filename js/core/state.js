// Configurações persistentes + barramento de eventos.
const KEY = 'mqos.settings.v1';

export const DEFAULTS = {
  accent: '#3d8bff', theme: 'noite', handSkin: 'holo', world: 'quarto', passthrough: true,
  stereo: false, ipd: 0.063, lensK: 0.22, lensShift: 0, eyeFov: 74, brightness: 1,
  volume: 0.8, sfx: 0.8, music: 0.45, ambience: true,
  handsOn: true, swapHands: false, pinchSens: 0.5, engine: 'auto', thumbTap: true, guideHand: false,
  camLens: 'main', camFov: 66, camFovUltra: 100, dwell: true, quality: 'auto', notifications: true,
  windowScale: 1, pins: ['store', 'cinema', 'browser', 'cube', 'sandbox', 'settings'],
  home: ['store', 'cube', 'handball', 'space', 'sandbox', 'cinema', 'browser', 'solar', 'paint', 'settings'],
  homePos: {}, seenIntro: false,
};

const LIMITS = { ipd: [0.05, 0.075], lensK: [0, 0.6], lensShift: [-0.12, 0.12], eyeFov: [50, 100], brightness: [0.3, 1.4], volume: [0, 1], sfx: [0, 1], music: [0, 1], pinchSens: [0, 1], camFov: [45, 90], camFovUltra: [80, 120], windowScale: [0.7, 1.5] };

/** Junta o que foi salvo com os padrões, descartando valores inválidos. */
export function sanitize(saved) {
  const out = structuredClone(DEFAULTS);
  if (!saved || typeof saved !== 'object') return out;
  for (const k of Object.keys(DEFAULTS)) {
    const v = saved[k], d = DEFAULTS[k];
    if (v === undefined || v === null || typeof v !== typeof d || Array.isArray(v) !== Array.isArray(d)) continue;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) continue;
      out[k] = LIMITS[k] ? Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], v)) : v;
    } else out[k] = v;
  }
  return out;
}

export function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

const listeners = new Map();
export const settings = sanitize(typeof localStorage === 'undefined' ? null : load(KEY, null));

let timer = 0;
export function set(key, value) {
  if (settings[key] === value) return;
  settings[key] = value;
  clearTimeout(timer);
  timer = setTimeout(() => save(KEY, settings), 250);
  emit('set:' + key, value);
  emit('settings', key);
}
export function resetSettings() {
  const d = structuredClone(DEFAULTS);
  for (const k of Object.keys(d)) { settings[k] = d[k]; emit('set:' + k, d[k]); }
  emit('settings', '*');
  save(KEY, settings);
}
export function on(ev, fn) {
  if (!listeners.has(ev)) listeners.set(ev, new Set());
  listeners.get(ev).add(fn);
  return () => listeners.get(ev).delete(fn);
}
export function emit(ev, data) {
  for (const fn of [...(listeners.get(ev) || [])]) {
    try { fn(data); } catch (e) { console.error('[evento ' + ev + ']', e); }
  }
}
if (typeof addEventListener !== 'undefined') addEventListener('pagehide', () => save(KEY, settings));
