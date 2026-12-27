// Catálogo: cada app é um módulo carregado só quando é aberto.
export const CATS = [['todos', 'Tudo'], ['jogos', 'Jogos'], ['apps', 'Apps'], ['exp', 'Experiências'], ['tools', 'Ferramentas'], ['worlds', 'Ambientes']];
export const APPS = [
  { id: 'store', name: 'Loja', cat: 'apps', icon: 'store', col: ['#2f7bff', '#123a9e'], desc: 'Todos os jogos, apps e ambientes em um só lugar.', load: () => import('./store.js') },
  { id: 'cube', name: 'Cube Master', cat: 'jogos', icon: 'cube', col: ['#ff9a3c', '#c9420f'], desc: 'Pegue cubos com as mãos e monte a estrutura do holograma antes do tempo.', load: () => import('../games/cube.js') },
  { id: 'handball', name: 'Hand Ball', cat: 'jogos', icon: 'ball', col: ['#2fd08a', '#0b7a58'], desc: 'Rebata a bola com a mão e quebre todos os painéis da parede.', load: () => import('../games/handball.js') },
  { id: 'space', name: 'Space Defender', cat: 'jogos', icon: 'rocket', col: ['#8f6bff', '#3b1c9c'], desc: 'Pilote com a mão, desvie dos asteroides e pegue as células de energia.', load: () => import('../games/space.js') },
  { id: 'sandbox', name: 'Mini Sandbox', cat: 'jogos', icon: 'blocks', col: ['#ffcf3f', '#c47a00'], desc: 'Construa o que quiser com blocos 3D. Suas criações ficam salvas.', load: () => import('../games/sandbox.js') },
  { id: 'cinema', name: 'Cinema', cat: 'apps', icon: 'film', col: ['#ff4d6d', '#8f1238'], desc: 'Tela gigante com som espacial para os vídeos do seu iPhone.', load: () => import('./cinema.js') },
  { id: 'browser', name: 'Navegador', cat: 'apps', icon: 'globe', col: ['#27b6ff', '#0a5cab'], desc: 'Pesquise, leia artigos em VR, salve favoritos e abra sites.', load: () => import('./browser.js') },
  { id: 'notes', name: 'Notas', cat: 'apps', icon: 'note', col: ['#f7d154', '#b98a0c'], desc: 'Anotações rápidas salvas no aparelho.', load: () => import('./notes.js') },
  { id: 'solar', name: 'Sistema Solar', cat: 'exp', icon: 'planet', col: ['#ff8f5a', '#5a2ea6'], desc: 'Pegue, gire e aumente os planetas com as mãos.', load: () => import('./solar.js') },
  { id: 'paint', name: 'Pincel 3D', cat: 'exp', icon: 'brush', col: ['#ff6ad5', '#8a2be2'], desc: 'Desenhe no ar em volta de você.', load: () => import('./paint.js') },
  { id: 'objects', name: 'Objetos 3D', cat: 'exp', icon: 'gem', col: ['#4fe0d0', '#0f7f8f'], desc: 'Decore o ambiente real ou virtual com hologramas.', load: () => import('./objects.js') },
  { id: 'hands', name: 'Mãos', cat: 'tools', icon: 'hand', col: ['#58d0ff', '#1a4fc4'], desc: 'Aparência das mãos, teste de gestos e calibração.', load: () => import('./handsapp.js') },
  { id: 'calc', name: 'Calculadora', cat: 'tools', icon: 'calc', col: ['#7d8aa5', '#38435c'], desc: 'Contas rápidas com botões grandes.', load: () => import('./calc.js') },
  { id: 'clock', name: 'Relógio', cat: 'tools', icon: 'clock', col: ['#5b7cff', '#22308f'], desc: 'Cronômetro e timer com alarme.', load: () => import('./clock.js') },
  { id: 'settings', name: 'Ajustes', cat: 'tools', icon: 'gear', col: ['#8b98b3', '#465372'], desc: 'Interface, VR Box, câmera, mãos e áudio.', load: () => import('./settings.js') },
];
export const appById = (id) => APPS.find(a => a.id === id);
export const WORLDS = [
  { id: 'quarto', name: 'Quarto futurista', icon: 'home', col: ['#ff9d6b', '#2b3f8f'], desc: 'Sala aconchegante no topo de uma cidade à noite.' },
  { id: 'estacao', name: 'Estação espacial', icon: 'rocket', col: ['#6fb7ff', '#101c3f'], desc: 'Módulo em órbita, com a Terra na janela.' },
  { id: 'minimal', name: 'Sala minimalista', icon: 'sun', col: ['#f2e6d6', '#a9b8c9'], desc: 'Pavilhão claro com espelho d’água.' },
  { id: 'neon', name: 'Mundo neon', icon: 'world', col: ['#ff3fb4', '#2a0f6b'], desc: 'Grade infinita, sol retrô e montanhas de luz.' },
  { id: 'arcade', name: 'Espaço de jogos', icon: 'blocks', col: ['#38e0a0', '#1d2a66'], desc: 'Fliperamas, plataformas e placas luminosas.' },
];
