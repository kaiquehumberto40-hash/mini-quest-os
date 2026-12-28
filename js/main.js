// Ponto de entrada: monta o sistema e liga permissões, mundos, apps e jogos.
import * as THREE from 'three';
import { settings, set, on, emit } from './core/state.js';
import { Engine } from './core/engine.js';
import { DeviceCamera } from './core/camera.js';
import { Pointers } from './core/pointers.js';
import { initAudio, setListener, setAmbience, sfx } from './core/audio.js';
import { Hands } from './hands/hands.js';
import { Shell, WindowManager } from './ui/shell.js';
import { Keyboard } from './ui/keyboard.js';
import { appById, WORLDS } from './apps/registry.js';
import { WorldHost } from './worlds/host.js';

const $ = (id) => document.getElementById(id);

class OS {
  constructor() {
    this.engine = new Engine($('view')); this.pointers = new Pointers(this.engine); this.camera = new DeviceCamera(); this.hands = new Hands(this, this.camera.video);
    this.windows = new WindowManager(this); this.keyboard = new Keyboard(this); this.world = new WorldHost(this); this.shell = new Shell(this); this.immersive = null; this.updaters = new Set(); this.objects = null;
    this.camera.onchange = () => { this.engine.setVideo(this.camera.on ? this.camera.video : null, this.camera.front); this.world.sync(); this.changed(); if (this.camera.error) this.notify('Câmera', this.camera.error, { icon: 'cam', force: true }); };
    on('system-gesture', () => { if (this.immersive || this.windows.visible.length) this.shell.goHome(); else this.launch('store'); });
    on('hands', (s) => { this.changed(); if (s === 'ativo') this.notify('Mãos prontas', 'Junte polegar e indicador para clicar.', { icon: 'hand' }); if (s === 'erro') this.notify('Mãos indisponíveis', 'Use toque ou olhar. ' + (this.hands.tracker.error || ''), { icon: 'hand', force: true }); });
    on('set:camLens', () => { if (this.camera.on) this.camera.start(); }); on('set:engine', () => { const T = this.hands.tracker; try { localStorage.removeItem('mqos.hands.pick2'); } catch {} if (T.ready) { T.stop(); T.start(); } });
    on('fatal', (m) => this.fatal(m)); on('xr', (s) => { document.body.classList.toggle('xr', !!s); this.world.sync(); }); on('set:stereo', (v) => { document.body.classList.toggle('stereo', v); this.wake(); });
    $('exit').addEventListener('click', () => this.engine.xrMode ? this.engine.renderer.xr.getSession()?.end() : this.setStereo(false));
  }
  notify(...a) { this.shell.notify(...a); }
  changed() { this.shell?.dock.redraw(); this.shell?.quick.redraw(); emit('changed'); }
  fatal(m) { $('start').hidden = false; $('start').classList.add('err'); $('msg').textContent = m; $('go').textContent = 'Recarregar'; $('go').onclick = () => location.reload(); }
  async wake() { try { if (!document.hidden && navigator.wakeLock) this.lock = await navigator.wakeLock.request('screen'); } catch {} }

  // ---- modos
  async setPassthrough(v) { if (v) { set('passthrough', true); if (!this.camera.on) await this.camera.start(); } else { set('passthrough', false); if (!settings.handsOn) this.camera.stop(); } this.engine.resize(); this.world.sync(); this.changed(); }
  setStereo(v) { set('stereo', v); if (v && this.engine.w < this.engine.h) this.notify('Gire o iPhone', 'O VR Box usa o aparelho deitado.', { icon: 'vr', force: true }); this.changed(); }
  async setHands(v) { set('handsOn', v); if (v) { if (!this.camera.on) await this.camera.start(); if (this.camera.on) this.hands.tracker.start(); } else { this.hands.tracker.stop(); if (!settings.passthrough) this.camera.stop(); } this.changed(); }
  recenter() { this.engine.tracker.recenter(); this.engine.tracker.update(1); this.engine.viewQuat.copy(this.engine.tracker.quat); this.engine.viewDir.set(0, 0, -1).applyQuaternion(this.engine.viewQuat); this.shell.closePanels(); this.shell.homeYaw = 0; this.shell.snap = true; this.windows.arrange(); this.immersive?.api.recenter?.(); }
  setWorld(id) { if (!WORLDS.some(w => w.id === id)) return; set('world', id); if (settings.passthrough) set('passthrough', false); return this.engine.blink(() => this.world.load(id)); }

  // ---- apps
  toggleApp(id) { const w = this.windows.list.find(q => q.appId === id); if (w && !w.min_ && this.windows.active === w) this.windows.minimize(w); else this.launch(id); }
  async launch(id, arg) {
    const app = appById(id); if (!app || this.loading === id) return; this.shell.closePanels(); const open = this.windows.list.find(w => w.appId === id); if (open) { this.windows.restore(open); open.spec.onArg?.(arg); return open; } if (this.immersive?.app === app) return;
    this.loading = id;
    try {
      const m = await app.load(); if (m.kind === 'immersive') return await this.#immerse(app, m);
      if (this.immersive) this.stopImmersive(); const spec = m.default(this, arg); return this.windows.open(app, spec);
    } catch (e) { console.error(e); this.notify('Não abriu: ' + app.name, navigator.onLine ? e.message : 'Sem internet para carregar este app.', { icon: app.icon, force: true }); } finally { this.loading = null; }
  }
  async #immerse(app, m) { sfx('open'); await this.engine.blink(async () => { this.stopImmersive(true); this.windows.minimizeAll(); this.keyboard.close(); const api = m.default(this); this.immersive = { app, api, hideDock: true }; this.engine.scene.add(api.group); await this.world.setOverride(m.world || null, api.group); }); this.changed(); return this.immersive; }
  stopImmersive(silent) { const i = this.immersive; if (!i) return; this.immersive = null; try { i.api.dispose(); } catch (e) { console.error(e); } i.api.group.removeFromParent(); this.world.setOverride(null); if (!silent) sfx('close'); this.changed(); }

  update(dt, t, frame) {
    this.hands.update(dt, t, frame); this.pointers.update(dt); this.world.update(dt, t); this.windows.update(dt); this.keyboard.panel.update(dt); this.shell.update(dt, t); this.immersive?.api.update(dt, t); for (const u of this.updaters) u(dt, t);
    if (this.engine.frame % 3 === 0) setListener(this.engine.viewPos, this.engine.viewDir, new THREE.Vector3(0, 1, 0).applyQuaternion(this.engine.viewQuat));
  }
}

function support() {
  try { const c = document.createElement('canvas'); if (!c.getContext('webgl2')) return 'Seu navegador não tem WebGL 2. Atualize o iOS para a versão 16.4 ou mais nova.'; } catch { return 'WebGL indisponível.'; }
  return '';
}
async function boot() {
  const bad = support(); if (bad) { $('msg').textContent = bad; $('go').disabled = true; return; }
  const os = window.mqos = new OS(); document.body.classList.toggle('stereo', settings.stereo);
  await os.world.load(settings.world); await os.world.restoreObjects(); os.engine.start((dt, t, f) => os.update(dt, t, f)); $('go').disabled = false; $('go').textContent = 'Entrar'; $('msg').textContent = window.isSecureContext ? '' : 'Abra por HTTPS para liberar câmera e sensores.';
  let entered = false;
  const enter = async (cam, stereo) => {
    if (entered) return; entered = true; initAudio(); const head = os.engine.tracker.enable(); // antes de qualquer await: o iOS exige o toque
    set('stereo', stereo); os.wake(); sfx('open'); const show = () => { if (os.started) return; os.started = true; $('start').classList.add('bye'); setTimeout(() => { $('start').hidden = true; }, 500); document.body.classList.add('in'); }; if (!cam) show(); else for (const b of ['go', 'govr', 'gotouch']) $(b).disabled = true;
    if (await head === false && 'ontouchstart' in window) os.notify('Sensor de movimento', os.engine.tracker.status.replace(/^./, c => c.toUpperCase()) + '. Arraste a tela para olhar em volta.', { icon: 'target', force: true });
    if (cam) { set('passthrough', settings.passthrough); $('msg').textContent = 'Permita o uso da câmera…';
      if (await os.camera.start() && settings.handsOn) { // aquece as mãos antes de abrir: assim nada trava durante o uso
        $('msg').textContent = 'Preparando as mãos… na primeira vez demora um pouco mais.'; await Promise.race([os.hands.tracker.start(), new Promise(r => setTimeout(r, 25000))]); }
      show(); } else { set('passthrough', false); }
    os.world.sync(); setAmbience(os.world.ambience); setTimeout(() => os.recenter(), 500);
    if (!settings.seenIntro) { set('seenIntro', true); setTimeout(() => os.notify('Bem-vindo ao Mini Quest OS', cam ? 'Pinça clica, pinça e arrasta move.' : 'Toque clica. Arraste o vazio para olhar em volta.', { icon: 'hand' }), 1500); }
  };
  $('go').onclick = () => enter(true, false); $('govr').onclick = () => enter(true, true); $('gotouch').onclick = () => enter(false, false);
  if (navigator.xr) for (const [mode, id] of [['immersive-ar', 'goar'], ['immersive-vr', 'goxr']]) navigator.xr.isSessionSupported(mode).then(ok => { if (!ok) return; const b = $(id); b.hidden = false; b.onclick = async () => { initAudio(); try { await os.engine.startXR(mode); entered = os.started = true; $('start').hidden = true; document.body.classList.add('in'); set('passthrough', mode === 'immersive-ar'); os.world.sync(); setAmbience(os.world.ambience); } catch (e) { $('msg').textContent = 'WebXR: ' + e.message; } }; }).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden && entered) os.wake(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Cache offline indisponível:', e.message));
}
boot().catch((e) => { console.error(e); $('msg').textContent = 'Falha ao iniciar: ' + e.message; });
