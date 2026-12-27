import { load, save } from '../core/state.js';
export default function notes(os) {
  let list = load('mqos.notes', [{ t: 'Bem-vindo! Toque aqui para editar esta nota.', d: Date.now() }]), sel = 0; const put = () => { if (!save('mqos.notes', list)) os.notify('Notas', 'Sem espaço para salvar.', { icon: 'note', force: true }); };
  return { w: 900, h: 600, min: [640, 400], draw(ui, w, h, win) {
    const L = 270; ui.text('Notas', 34, 52, { size: 32, weight: 700 }); ui.button('add', L - 34, 24, 56, 56, { icon: 'plus', kind: 'primary' }, () => { list.unshift({ t: '', d: Date.now() }); sel = 0; put(); edit(); });
    const edit = () => os.keyboard.open({ value: list[sel].t, label: 'Escreva sua nota', owner: win, multiline: true, max: 4000, onInput: v => { list[sel].t = v; list[sel].d = Date.now(); put(); win.redraw(); } });
    ui.scroll('l', 24, 98, L, h - 122, (W) => { list.forEach((n, i) => { const y = i * 84, s = ui.region('n' + i, 0, y, W - 12, 76, { click: () => { sel = i; }, clickable: true }); ui.card(0, y, W - 12, 76, { r: 18, fill: i === sel || s.hover ? ui.t.hi : ui.t.card }); ui.text(n.t.split('\n')[0] || 'Nota vazia', 18, y + 28, { size: 20, weight: 600, max: W - 50 }); ui.text(new Date(n.d).toLocaleDateString('pt-BR'), 18, y + 55, { size: 16, color: ui.t.dim }); }); return list.length * 84; });
    const n = list[sel], x = L + 44; if (!n) { ui.text('Crie uma nota no +', (w + x) / 2, h / 2, { size: 24, color: ui.t.dim, align: 'center' }); return; }
    ui.button('ed', w - 270, 24, 150, 56, { icon: 'note', label: 'Editar', size: 20 }, edit); ui.button('rm', w - 108, 24, 74, 56, { icon: 'trash' }, () => { list.splice(sel, 1); sel = Math.max(0, sel - 1); put(); os.keyboard.close(); });
    ui.region('body', x, 98, w - x - 24, h - 122, { click: edit, clickable: true }); ui.scroll('t', x, 98, w - x - 24, h - 122, (W) => ui.para(n.t || 'Toque para escrever…', 6, 4, W - 24, { size: 24, color: n.t ? ui.t.text : ui.t.dim, lh: 1.5 }) + 20);
  } };
}
