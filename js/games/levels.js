// Plantas do Cube Master: camadas de baixo para cima; cada caractere é uma cor.
export const COLORS = { v: '#ff5470', l: '#ff9f3e', a: '#ffd84a', g: '#36d694', b: '#3fa9ff', r: '#a06bff' };
export const LEVELS = [
  { name: 'Torre', map: [['.....', '.....', '..b..', '.....', '.....'], ['', '', '..b..'], ['', '', '..a..'], ['', '', '..v..']] },
  { name: 'Ponte', map: [['.....', '.....', 'l...l', '.....', '.....'], ['', '', 'l...l'], ['', '', 'aaaaa']] },
  { name: 'Pirâmide', map: [['.....', '.lll.', '.lal.', '.lll.', '.....'], ['', '', '..a..'], ['', '', '..v..']] },
  { name: 'Casa', map: [['.....', '.bbb.', '.b.b.', '.b.b.', '.....'], ['', '.bbb.', '.b.b.'], ['', '.vvv.', '.vvv.']] },
  { name: 'Robô', map: [['.....', '.....', '.r.r.', '.....', '.....'], ['', '', '.rrr.'], ['', '', 'gbabg'], ['', '', '.rrr.'], ['', '', '..v..']] },
  { name: 'Castelo', map: [['.....', '.bbb.', '.bab.', '.bbb.', '.....'], ['', '.b.b.', '..a..', '.b.b.'], ['', '.v.v.', '..a..', '.v.v.'], ['', '', '..g..']] },
];
export function cells(level) { const o = []; level.map.forEach((L, y) => L.forEach((row, z) => [...row].forEach((c, x) => { if (COLORS[c]) o.push({ x, y, z, c }); }))); return o; }
/** Uma peça só encaixa no chão ou encostada em outra já colocada. */
export function supported(c, filled) { return c.y === 0 || [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, d]) => filled.has(`${c.x + a},${c.y + b},${c.z + d}`)); }
