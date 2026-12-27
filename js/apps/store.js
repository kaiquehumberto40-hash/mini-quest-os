// Mini Quest Store: catálogo, dock, tela inicial e ambientes.
import { APPS, CATS, WORLDS } from './registry.js';
import { settings, set } from '../core/state.js';
import { drawAppIcon } from '../ui/appicon.js';
export default function store(os, arg) {
  let tab = arg || 'todos', q = '';
  const tog = (k, id, max) => { const l = settings[k]; if (l.includes(id)) set(k, l.filter(x => x !== id)); else if (l.length >= max) os.notify('Espaço cheio', `Máximo de ${max}. Remova um atalho antes.`, { icon: 'pin', force: true }); else set(k, [...l, id]); };
  return { w: 1080, h: 690, min: [640, 420], onArg: a => { if (a) tab = a; }, draw(ui, w, h, win) {
    ui.text('Loja', 40, 58, { size: 38, weight: 700 }); ui.button('q', w - 330, 28, 290, 58, { icon: 'search', label: q || 'Buscar', align: 'left', size: 20 }, () => os.keyboard.open({ value: q, label: 'Nome do jogo ou app', owner: win, onInput: v => { q = v; win.redraw(); }, onDone: v => { q = v; win.redraw(); } })); if (q) ui.button('qx', w - 86, 34, 46, 46, { icon: 'x', kind: 'ghost' }, () => { q = ''; });
    ui.segmented('tab', 36, 104, w - 72, CATS, tab, v => { tab = v; win.ui.scrolls = {}; }, { size: w < 800 ? 16 : 20 });
    const s = q.trim().toLowerCase(), f = a => !s || (a.name + a.desc).toLowerCase().includes(s), items = [...(tab === 'worlds' ? [] : APPS.filter(a => a.id !== 'store' && (tab === 'todos' || a.cat === tab) && f(a))), ...(tab === 'worlds' || tab === 'todos' ? WORLDS.filter(f).map(a => ({ ...a, world: true })) : [])];
    ui.scroll('l' + tab, 30, 180, w - 60, h - 204, (W) => {
      if (!items.length) { ui.text('Nada encontrado para “' + q + '”.', W / 2, 90, { size: 24, color: ui.t.dim, align: 'center' }); return 180; }
      const n = Math.max(1, Math.floor(W / 460)), cw = (W - 16 - (n - 1) * 16) / n, ch = 158;
      items.forEach((a, i) => { const x = 6 + (i % n) * (cw + 16), y = 4 + Math.floor(i / n) * (ch + 16), on = a.world && settings.world === a.id && !settings.passthrough; ui.card(x, y, cw, ch, { r: 28 }); drawAppIcon(ui.c, a, x + 20, y + 22, 100); ui.text(a.name, x + 138, y + 38, { size: 25, weight: 700, max: cw - 156 }); ui.para(a.desc, x + 138, y + 54, cw - 156, { size: 17, max: 2, lh: 1.3 });
        ui.button('o' + a.id, x + 138, y + 106, 116, 42, { label: a.world ? (on ? 'Em uso' : 'Usar') : 'Abrir', kind: 'primary', size: 18 }, () => a.world ? os.setWorld(a.id) : os.launch(a.id));
        if (!a.world) { ui.button('d' + a.id, x + 264, y + 106, 48, 42, { icon: 'pin', active: settings.pins.includes(a.id), iconSize: 22 }, () => tog('pins', a.id, 7)); ui.button('h' + a.id, x + 320, y + 106, 48, 42, { icon: 'home', active: settings.home.includes(a.id), iconSize: 22 }, () => tog('home', a.id, 15)); } });
      const y = Math.ceil(items.length / n) * (ch + 16); if (tab !== 'worlds') ui.para('O alfinete fixa o app no dock. A casinha coloca o atalho 3D na tela inicial.', 8, y + 8, W - 16, { size: 17 }); return y + 50;
    });
  } };
}
