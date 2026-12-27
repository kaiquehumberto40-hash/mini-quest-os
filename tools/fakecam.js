// Só para testes: troca a câmera por uma imagem com leve movimento.
export async function install(url, { flip = false } = {}) {
  const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = 1280; c.height = 960; const x = c.getContext('2d'), k = Math.min(1280 / i.width, 960 / i.height) * 0.94; window.camDraw = true;
  setInterval(() => { const t = performance.now() / 1000; x.fillStyle = '#777'; x.fillRect(0, 0, 1280, 960); if (!window.camDraw) return; x.save(); if (flip) { x.translate(1280, 0); x.scale(-1, 1); } x.drawImage(i, (1280 - i.width * k) / 2 + Math.sin(t) * 25, (960 - i.height * k) / 2, i.width * k, i.height * k); x.restore(); }, 33);
  const s = c.captureStream(30), tr = s.getVideoTracks()[0], g = tr.getSettings.bind(tr); tr.getSettings = () => ({ ...g(), facingMode: 'environment' }); navigator.mediaDevices.getUserMedia = async () => s;
}
