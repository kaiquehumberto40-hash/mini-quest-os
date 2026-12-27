// Shell do sistema: dock, tela inicial 3D, ajustes rápidos, notificações e janelas.
import * as THREE from 'three';
import { settings, set, on, load, save } from '../core/state.js';
import { sfx } from '../core/audio.js';
import { Grabbable } from '../core/pointers.js';
import { Panel, UNIT } from './window.js';
import { appById, WORLDS } from '../apps/registry.js';
import { drawAppIcon, appTile, labelSprite } from './appicon.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
export const hhmm = (d = new Date()) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** Ponto à frente do usuário: ângulos em rad relativos ao yaw. */
export function around(e, yaw, ang, pitch, d) { return V(-Math.sin(yaw + ang) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw + ang) * Math.cos(pitch)).multiplyScalar(d).add(e.viewPos); }
export const yawNow = (e) => Math.atan2(-e.viewDir.x, -e.viewDir.z);

export class WindowManager {
  constructor(os) { this.os = os; this.list = []; }
  open(app, spec) {
    const old = this.list.find(w => w.appId === app.id); if (old) { this.restore(old); return old; }
    if (this.list.length >= 6) this.close(this.list.find(w => w !== this.active) || this.list[0]);
    const k = settings.windowScale, e = this.os.engine, port = e.tanH < e.tanV * 0.8, W = spec.w || 960, H = spec.h || 640, W1 = port ? Math.max(spec.min?.[0] || 520, Math.min(W, 640)) : W, w = new Panel(this.os, { ...spec, w: Math.round(W1 * k), h: Math.round((port && W1 < W ? Math.max(H, W1 * 1.2) : H) * k), title: app.id }); w.appId = app.id; w.app = app; w.spec = spec; this.list.push(w); this.placeNew(w); this.focus(w); sfx('open', w.group.position); this.os.changed(); return w;
  }
  get visible() { return this.list.filter(w => w.goal > 0 && !w.min_); }
  comfort(w) { const e = this.os.engine; return THREE.MathUtils.clamp(Math.max(w.total * UNIT / 2 / (e.tanV * 0.74), w.w * UNIT / 2 / (e.tanH * 0.9)), 1.15, 3.6); }
  /** A janela nova fica na frente; as que estavam ali deslizam para os lados. */
  placeNew(w) {
    const e = this.os.engine, p = around(e, yawNow(e), 0, this.lift, this.comfort(w)), others = this.visible.filter(o => o !== w), dir = p.clone().sub(e.viewPos), half = Math.atan(w.w * UNIT / 2 / dir.length());
    if (others.some(o => { const v = o.group.position.clone().sub(e.viewPos); return v.angleTo(dir) < half + Math.atan(o.w * UNIT / 2 / v.length()) - 0.05; })) this.arrange(w); else w.place(p);
  }
  get lift() { return Math.atan(this.os.engine.tanV * 0.16); }
  /** Reorganiza todas à frente do usuário, com `first` no centro. */
  arrange(first = this.active) {
    const v = this.visible, e = this.os.engine, y = yawNow(e); let l = 0, r = 0; if (v.includes(first)) { v.splice(v.indexOf(first), 1); v.unshift(first); }
    v.forEach((w, i) => { const d = this.comfort(w), half = Math.atan(w.w * UNIT / 2 / d) + 0.04, a = i === 0 ? 0 : i % 2 ? -(r + half) : l + half, p = around(e, y, a, this.lift, d); if (i === 0) l = r = half; else if (i % 2) r += 2 * half; else l += 2 * half; if (w.opacity < 0.1) w.place(p); else w.glide(p); });
  }
  focus(w) { if (this.active === w) return; this.active = w; this.os.changed(); }
  minimize(w) { w.min_ = true; w.hide(); w.spec.onHide?.(); sfx('close'); if (this.active === w) this.active = this.visible.at(-1) || null; this.os.changed(); }
  restore(w) { const was = w.min_; w.min_ = false; w.show(); if (was || w.group.position.clone().sub(this.os.engine.viewPos).angleTo(this.os.engine.viewDir) > 0.9) this.placeNew(w); w.spec.onShow?.(); this.focus(w); sfx('open'); this.os.changed(); }
  close(w) { if (!w || w.closing) return; w.closing = true; this.list = this.list.filter(o => o !== w); w.hide(); sfx('close', w.group.position); if (this.os.keyboard.o?.owner === w) this.os.keyboard.close(); try { w.spec.onClose?.(); } catch (e) { console.error(e); } if (this.active === w) this.active = this.visible.at(-1) || null; setTimeout(() => w.dispose(), 450); (this.dying ||= new Set()).add(w); this.os.changed(); }
  minimizeAll() { this.visible.forEach(w => { w.min_ = true; w.hide(); w.spec.onHide?.(); }); this.active = null; this.os.changed(); }
  update(dt) { for (const w of this.list) { w.update(dt); if (!w.min_) w.spec.update?.(dt, w); } this.dying?.forEach(w => { if (w.dead) this.dying.delete(w); else w.update(dt); }); }
}

export class Shell {
  constructor(os) {
    this.os = os; this.notes = load('mqos.notifs', []).slice(0, 30); this.unread = 0; this.yaw = 0; this.running = new Set();
    this.dock = new Panel(os, { w: 1214, h: 128, chrome: false, unit: 0.00088, title: 'dock', priority: 1, order: 20, radius: 60, draw: (u, w, h) => this.#dock(u, w, h) });
    this.quick = new Panel(os, { w: 620, h: 690, chrome: false, unit: 0.00105, title: 'rapidos', priority: 1, order: 24, draw: (u, w, h) => this.#quick(u, w, h) }); this.quick.goal = 0;
    this.center = new Panel(os, { w: 620, h: 600, chrome: false, unit: 0.00105, title: 'notifs', priority: 1, order: 24, draw: (u, w, h) => this.#center(u, w, h) }); this.center.goal = 0;
    this.toast = new Panel(os, { w: 720, h: 128, chrome: false, unit: 0.00085, title: 'aviso', priority: 2, order: 40, radius: 58, draw: (u, w, h) => this.#toast(u, w, h) }); this.toast.goal = 0;
    this.hero = new Panel(os, { w: 760, h: 210, chrome: false, bg: false, title: 'hero', order: -5, draw: (u, w) => this.#hero(u, w) });
    this.home = new THREE.Group(); os.engine.scene.add(this.home); this.icons = []; this.buildHome();
    on('set:home', () => this.buildHome()); on('view', () => { this.snap = true; });
    this.dock.every(1000, () => this.hero.redraw());
  }
  get panels() { return [this.dock, this.quick, this.center, this.toast, this.hero]; }
  // ---- desenho
  #dock(ui, w, h) {
    const P = this.port, o = P ? -190 : 0; if (!P) { const s = ui.region('time', 22, 14, 178, 100, { click: () => this.toggle('quick'), clickable: true }); if (s.hover) ui.card(22, 14, 178, 100, { r: 48 }); const d = new Date(); ui.text(hhmm(d), 111, 52, { size: 38, weight: 700, align: 'center' }); ui.text(d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replaceAll('.', ''), 111, 88, { size: 18, color: ui.t.dim, align: 'center' }); }
    ui.button('home', o + 212, 24, 80, 80, { icon: 'home', r: 40, active: this.homeOn }, () => this.goHome()); ui.button('lib', o + 302, 24, 80, 80, { icon: 'grid', r: 40 }, () => this.os.launch('store'));
    ui.card(o + 396, 32, 2, 64, { r: 1, fill: ui.t.hi }); const run = [...this.os.windows.list.map(q => q.appId), ...(this.os.immersive ? [this.os.immersive.app.id] : [])], n = P ? 4 : 7, extra = [...new Set(run)].filter(id => !settings.pins.slice(0, n).includes(id)), ids = [...settings.pins.slice(0, Math.max(0, n - extra.length)), ...extra].filter(appById).slice(-n);
    ids.forEach((id, i) => { const x = o + 414 + i * 86, a = appById(id), r = ui.region('p' + id, x, 20, 80, 88, { click: () => this.os.toggleApp(id), clickable: true }), k = r.hover ? 4 : 0; drawAppIcon(ui.c, a, x + 5 - k / 2, 26 - k, 70 + k, 70 + k); if (run.includes(id)) ui.card(x + (this.os.windows.active?.appId === id ? 24 : 34), 104, this.os.windows.active?.appId === id ? 32 : 12, 6, { r: 3, fill: settings.accent }); });
    const x = w - 170; ui.button('bell', x - 6, 24, 80, 80, { icon: 'bell', r: 40 }, () => this.toggle('center')); if (this.unread) { ui.card(x + 46, 24, 30, 30, { r: 15, fill: '#e0405a' }); ui.text(this.unread > 9 ? '9+' : this.unread, x + 61, 40, { size: 17, weight: 700, color: '#fff', align: 'center' }); } ui.button('gear', x + 82, 24, 80, 80, { icon: 'gear', r: 40 }, () => P ? this.toggle('quick') : this.os.launch('settings'));
  }
  #quick(ui, w) {
    const os = this.os, e = os.engine, p = 28, bw = (w - p * 2 - 14) / 2, tile = (id, c, r, icon, label, sub, active, fn) => ui.button(id, p + c * (bw + 14), 28 + r * 98, bw, 86, { icon, label, sub, active, align: 'left', size: 21, r: 24 }, fn);
    tile('mr', 0, 0, 'cam', 'Passthrough', settings.passthrough ? (os.camera.on ? 'mundo real' : 'câmera desligada') : 'mundo virtual', settings.passthrough && os.camera.on, () => os.setPassthrough(!(settings.passthrough && os.camera.on)));
    tile('vr', 1, 0, 'vr', 'Modo VR Box', settings.stereo ? 'duas imagens' : 'tela inteira', settings.stereo, () => os.setStereo(!settings.stereo));
    tile('hand', 0, 1, 'hand', 'Mãos', os.hands.tracker.status, settings.handsOn && os.hands.tracker.ready, () => os.setHands(!settings.handsOn)); tile('snd', 1, 1, settings.volume ? 'vol' : 'mute', 'Som', settings.volume ? Math.round(settings.volume * 100) + '%' : 'mudo', settings.volume > 0, () => { if (settings.volume) { this.vol = settings.volume; set('volume', 0); } else set('volume', this.vol || 0.8); });
    tile('cen', 0, 2, 'target', 'Centralizar', 'olhar vira frente', false, () => os.recenter()); const wi = WORLDS.findIndex(q => q.id === settings.world); tile('wor', 1, 2, 'world', 'Ambiente', WORLDS[wi]?.name, false, () => os.setWorld(WORLDS[(wi + 1) % WORLDS.length].id));
    ui.slider('vol', p, 334, w - p * 2, settings.volume, { icon: 'vol', label: 'Volume', fmt: v => Math.round(v * 100) + '%' }, v => set('volume', v)); ui.slider('bri', p, 436, w - p * 2, (settings.brightness - 0.3) / 1.1, { icon: 'sun', label: 'Brilho', fmt: v => Math.round((v * 1.1 + 0.3) * 100) + '%' }, v => set('brightness', v * 1.1 + 0.3));
    ui.button('org', p, 552, bw, 60, { icon: 'grid', label: 'Organizar', size: 20 }, () => { os.windows.arrange(); this.quick.hide(); }); ui.button('all', p + bw + 14, 552, bw, 60, { icon: 'gear', label: 'Todos os ajustes', size: 20 }, () => { this.quick.hide(); os.launch('settings'); });
    ui.text(`${e.fps} fps  ·  cabeça: ${e.tracker.status}  ·  mãos: ${os.hands.tracker.ready ? os.hands.tracker.rate + ' Hz' : os.hands.tracker.status}`, w / 2, 650, { size: 17, color: ui.t.dim, align: 'center', max: w - 50 });
  }
  #center(ui, w, h) {
    ui.text('Notificações', 32, 50, { size: 30, weight: 700 }); if (this.notes.length) ui.button('clr', w - 172, 24, 144, 52, { label: 'Limpar', size: 19 }, () => { this.notes = []; save('mqos.notifs', []); });
    if (!this.notes.length) { ui.icon('bell', w / 2, 270, 64, ui.t.dim, 1.4); ui.text('Tudo em dia', w / 2, 340, { size: 24, color: ui.t.dim, align: 'center' }); return; }
    ui.scroll('n', 20, 92, w - 40, h - 116, (W) => { this.notes.forEach((n, i) => { const y = i * 98; ui.card(6, y, W - 20, 88); ui.icon(n.icon || 'bell', 46, y + 44, 32, settings.accent); ui.text(n.title, 82, y + 30, { size: 21, weight: 600, max: W - 200 }); ui.text(n.body, 82, y + 60, { size: 18, color: ui.t.dim, max: W - 120 }); ui.text(n.time, W - 34, y + 30, { size: 17, color: ui.t.dim, align: 'right' }); }); return this.notes.length * 98; });
  }
  #toast(ui, w, h) { const n = this.cur; if (!n) return; const s = ui.region('t', 0, 0, w, h, { click: () => { this.toast.hide(); n.action?.(); }, clickable: true }); if (s.hover) ui.card(4, 4, w - 8, h - 8, { r: 54 }); const two = ui.lines(n.body, w - 170, 19).length > 1; ui.card(22, 26, 76, 76, { r: 38, fill: settings.accent }); ui.icon(n.icon || 'bell', 60, 64, 36, '#fff'); ui.text(n.title, 118, two ? 32 : 46, { size: 23, weight: 700, max: w - 170 }); ui.para(n.body, 118, two ? 52 : 66, w - 170, { size: 19, max: 2, lh: 1.35 }); }
  #hero(ui, w) { const h = new Date().getHours(), c = ui.c; c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 18; ui.text(hhmm(), w / 2, 78, { size: 124, weight: 700, align: 'center', color: '#fff' }); ui.text(`${h < 5 || h >= 18 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde'}  ·  ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}`, w / 2, 172, { size: 28, weight: 600, align: 'center', color: '#fff' }); }
  // ---- ações
  toggle(k) { const p = this[k], o = k === 'quick' ? this.center : this.quick; if (p.goal) { p.hide(); sfx('close'); return; } o.hide(); if (k === 'center') { this.unread = 0; this.dock.redraw(); } const e = this.os.engine, d = 1.25, sc = Math.min(1, 2 * d * e.tanV * 0.86 / (p.h * p.unit), 2 * d * e.tanH * 0.9 / (p.w * p.unit)); p.place(around(e, yawNow(e), 0, 0.02, d), sc); p.show(); sfx('open'); }
  closePanels() { this.quick.hide(); this.center.hide(); }
  notify(title, body = '', { icon, action, force } = {}) { const n = { title, body, icon, action, time: hhmm() }; this.notes.unshift(n); this.notes.length = Math.min(30, this.notes.length); this.unread++; save('mqos.notifs', this.notes.map(({ action: _, ...r }) => r)); this.dock.redraw(); this.center.redraw(); if (settings.notifications || force) { this.cur = n; this.toastT = 3.5 + body.length * 0.045; this.toast.show(); sfx('notify'); } }
  goHome() { this.os.stopImmersive(); this.os.windows.minimizeAll(); this.closePanels(); this.yaw = yawNow(this.os.engine); this.homeYaw = this.yaw; this.layoutHome(true); }
  buildHome() {
    this.icons.forEach(i => { this.os.pointers.remove(i.g); i.root.removeFromParent(); i.tile.userData.dispose(); i.label.userData.dispose(); }); this.icons = [];
    for (const id of settings.home) {
      const app = appById(id); if (!app) continue; const root = new THREE.Group(), tile = appTile(app), label = labelSprite(app.name); tile.scale.setScalar(0.16); label.scale.setScalar(0.044); label.position.set(0, -0.122, 0.02); root.add(tile, label); this.home.add(root); const it = { id, root, tile, label, hov: 0, vis: 0 };
      it.g = new Grabbable(root, this.os.engine, { radius: 0.1, rotate: false, face: true, scale: [1, 1], minDist: 0.7, maxDist: 5, enabled: () => it.vis > 0.5, onHover: (h) => { it.h = h; }, onClick: () => this.os.launch(id), onRelease: () => { const p = root.position; set('homePos', { ...settings.homePos, [id]: [p.x, p.y, p.z].map(v => +v.toFixed(3)) }); if (!it.told) { it.told = 1; this.notify('Atalho fixado aqui', 'Ele continua neste lugar mesmo com janelas abertas.', { icon: 'pin' }); } } });
      this.os.pointers.add(it.g); this.icons.push(it);
    }
    this.layoutHome(true);
  }
  layoutHome(snap) {
    const e = this.os.engine; this.homeYaw ??= 0; const free = this.icons.filter(i => !settings.homePos[i.id]), port = e.tanH < e.tanV, cols = port ? 3 : 5, rows = Math.max(1, Math.ceil(free.length / cols)), needH = 0.42 + rows * 0.3 + 0.34, needW = cols * 0.27, d = THREE.MathUtils.clamp(Math.max(needH / 2 / (e.tanV * 0.94), needW / 2 / (e.tanH * 0.94)), 1.4, 5), top = needH / 2 - 0.02;
    this.hero.place(around(e, this.homeYaw, 0, Math.atan((top - 0.14) / d), d)); this.homeD = d;
    free.forEach((it, i) => { const c = i % cols, r = Math.floor(i / cols), n = Math.min(cols, free.length - r * cols), x = (c - (n - 1) / 2) * 0.27, y = top - 0.42 - r * 0.3; it.goal = around(e, this.homeYaw, -Math.atan(x / d), Math.atan(y / d), Math.hypot(d, x * 0.3)); if (snap) it.root.position.copy(it.goal); });
    for (const it of this.icons) { const p = settings.homePos[it.id]; if (p) { it.goal = V(...p); if (snap) it.root.position.copy(it.goal); } it.root.lookAt(e.viewPos); }
  }
  get homeOn() { return this.os.started && !this.os.windows.visible.length && !this.os.immersive; }
  update(dt, t) {
    const e = this.os.engine, y = yawNow(e), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); if (this.snap) { this.snap = false; this.layoutHome(true); this.dsnap = true; }
    // O dock espera você virar bastante antes de acompanhar.
    if (Math.abs(wrap(y - this.yaw)) > Math.min(0.75, Math.atan(e.tanH) * 0.8) || this.dsnap) this.follow = true; if (this.follow) { const d = wrap(y - this.yaw); this.yaw += this.dsnap ? d : d * Math.min(1, dt * 4.5); this.dsnap = false; if (Math.abs(d) < 0.02) this.follow = false; }
    const port = e.tanH < e.tanV * 0.8; if (port !== this.port) { this.port = port; this.dock.min = [300, 100]; this.dock.resize(port ? 752 : 1214, 128); }
    const dd = 1.28, lim = port ? 0.8 : 0.5, dw = this.dock.w * this.dock.unit, k = Math.min(1, 2 * dd * Math.cos(Math.min(lim, Math.atan(e.tanV))) * e.tanH * 0.94 / dw), hh = this.dock.h * this.dock.unit * k / 2, pit = -Math.min(lim, Math.atan(e.tanV - (hh + 0.02) / dd * (port ? 1.5 : 1.12))); if (!this.dock.manip.held) this.dock.place(around(e, this.yaw, 0, pit, dd), k); this.dock.goal = this.os.immersive?.hideDock || !this.os.started ? 0 : 1;
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toast.hide(); } if (this.toast.opacity > 0.01 || this.toast.goal) { const d = 1.05, p = around(e, y, 0, Math.asin(THREE.MathUtils.clamp(e.viewDir.y, -0.9, 0.9)) + Math.atan(e.tanV * 0.74), d), ks = Math.min(1, 2 * d * e.tanH * 0.8 / (720 * 0.00085)); if (this.toast.opacity < 0.05) this.toast.place(p, ks); else this.toast.place(this.toast.group.position.clone().lerp(p, Math.min(1, dt * 7)), ks); }
    const home = this.homeOn; this.hero.goal = home ? 1 : 0; if (this.quick.goal && e.frame % 30 === 0) this.quick.redraw();
    this.icons.forEach((it, i) => { const pin = settings.homePos[it.id], v = (home || (pin && !this.os.immersive)) ? 1 : 0; it.vis += (v - it.vis) * Math.min(1, dt * (9 - i * 0.3)); it.root.visible = it.vis > 0.02; if (!it.root.visible) return; it.g.update(dt); it.hov += ((it.h ? 1 : 0) - it.hov) * Math.min(1, dt * 12); it.tile.scale.setScalar(0.16 * it.vis * (1 + it.hov * 0.13)); it.tile.position.z = it.hov * 0.05; it.tile.rotation.y = Math.sin(t * 0.7 + i) * 0.06 + it.hov * Math.sin(t * 2.4) * 0.12; it.tile.position.y = Math.sin(t * 1.1 + i * 0.8) * 0.004; it.label.material.opacity = it.vis; it.label.scale.setScalar(0.044 * it.vis || 1e-4); if (!it.g.manip.held && it.goal && !pin) it.root.position.lerp(it.goal, Math.min(1, dt * 8)); });
    for (const p of this.panels) p.update(dt);
  }
  
}
export { UNIT };
