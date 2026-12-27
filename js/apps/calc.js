/** Avalia uma expressão com + − × ÷ respeitando precedência (sem eval). */
export function evaluate(s) {
  const tk = s.replace(/,/g, '.').match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[+−×÷()%-]/g) || []; let i = 0; const op = { '−': '-', '-': '-' };
  const atom = () => { let t = tk[i++]; if (op[t]) return -atom(); if (t === '+') return atom(); let v; if (t === '(') { v = sum(); if (tk[i] === ')') i++; } else v = parseFloat(t); while (tk[i] === '%') { v /= 100; i++; } return v; };
  const mul = () => { let v = atom(); while (tk[i] === '×' || tk[i] === '÷') v = tk[i++] === '×' ? v * atom() : v / atom(); return v; }; const sum = () => { let v = mul(); while (tk[i] === '+' || op[tk[i]]) v = tk[i++] === '+' ? v + mul() : v - mul(); return v; }; const v = sum(); return i < tk.length ? NaN : v;
}
const show = (v) => Number.isFinite(v) ? String(+v.toPrecision(12)).replace('.', ',') : 'Erro';
export default function calc() {
  let s = '', done = false; const K = [['C', '(', ')', '÷'], ['7', '8', '9', '×'], ['4', '5', '6', '−'], ['1', '2', '3', '+'], ['%', '0', ',', '=']];
  const tap = (k) => { if (k === 'C') s = ''; else if (k === 'del') s = done ? '' : s.slice(0, -1); else if (k === '=') { if (s) { s = show(evaluate(s)); done = true; return; } } else { if (s === 'Erro' || (done && /[\d,(]/.test(k))) s = ''; if (s.length < 40) s += k; } done = false; };
  return { w: 520, h: 700, min: [420, 560], draw(ui, w, h) { ui.card(28, 28, w - 56, 130, { r: 28 }); const v = evaluate(s); ui.text(s.slice(-18) || '0', w - 60, 80, { size: 48, weight: 600, align: 'right', max: w - 190 }); if (!done && /[+−×÷%]/.test(s) && Number.isFinite(v)) ui.text('= ' + show(v), w - 60, 130, { size: 22, color: ui.t.dim, align: 'right' }); ui.button('del', 40, 62, 62, 62, { icon: 'del', kind: 'ghost' }, () => tap('del')); const g = 12, bw = (w - 56 - g * 3) / 4, bh = (h - 206 - g * 4) / 5; K.forEach((r, j) => r.forEach((k, i) => ui.button(k, 28 + i * (bw + g), 178 + j * (bh + g), bw, bh, { label: k, size: 32, r: 26, kind: k === '=' ? 'primary' : 'soft', fill: i === 3 && k !== '=' ? ui.t.hi : null }, () => tap(k)))); } };
}
