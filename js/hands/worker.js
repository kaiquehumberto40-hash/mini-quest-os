// Worker clássico: o MediaPipe roda fora da thread de renderização.
// Dois detectores: "duo" procura até duas mãos (caro: enquanto falta uma, procura em todo quadro);
// "solo" só acompanha a mão que já está à vista e custa menos da metade.
importScripts('../../vendor/mediapipe/vision.js');
let duo = null, solo = null, last = 0, mode = 'duo', ones = 0, probe = 0, conf = null;
const make = (n) => MPVision.HandLandmarker.createFromOptions({ wasmLoaderPath: conf.base + 'vision_wasm_internal.js', wasmBinaryPath: conf.base + 'vision_wasm_internal.wasm' }, {
  baseOptions: { modelAssetPath: conf.base + 'hand_landmarker.task', delegate: conf.delegate }, runningMode: 'VIDEO', numHands: n,
  minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4,
});
// Na CPU, entregar os pixels prontos evita uma volta pela placa de vídeo (cerca de 35% mais rápido).
let cv = null, cx = null;
function input(bmp) {
  if (conf.delegate !== 'CPU') return bmp; if (!cv || cv.width !== bmp.width || cv.height !== bmp.height) { cv = new OffscreenCanvas(bmp.width, bmp.height); cx = cv.getContext('2d', { willReadFrequently: true }); }
  cx.drawImage(bmp, 0, 0); return cx.getImageData(0, 0, bmp.width, bmp.height);
}
function detect(img, t) {
  if (mode === 'solo') {
    // De tempos em tempos confere se a outra mão apareceu.
    if (t - probe > 1200) { probe = t; const r = duo.detectForVideo(img, t); if (r.landmarks.length !== 1) { mode = 'duo'; ones = 0; } return r; }
    const r = solo.detectForVideo(img, t); if (r.landmarks.length) return r; mode = 'duo'; ones = 0; return duo.detectForVideo(img, t);
  }
  const r = duo.detectForVideo(img, t); ones = r.landmarks.length === 1 ? ones + 1 : 0;
  if (ones >= 2 && solo) { mode = 'solo'; probe = t; }
  return r;
}
onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try { conf = { base: new URL('../../vendor/mediapipe/', self.location.href).href, delegate: m.delegate }; duo = await make(2); solo = await make(1).catch(() => null); // sem memória para o segundo: segue só com o duo
      // Aquece os dois numa imagem fixa: a primeira leitura é a que trava, então acontece aqui, antes de você entrar.
      const pic = await createImageBitmap(await (await fetch(new URL('../../assets/hand-sample.jpg', self.location.href))).blob()), ms = []; let ok = false;
      for (let i = 0; i < 3; i++) duo.detectForVideo(input(pic), last += 33);
      for (let i = 0; i < 14; i++) { const t0 = performance.now(), l = (solo || duo).detectForVideo(input(pic), last += 33).landmarks[0]; if (i > 3) ms.push(performance.now() - t0); ok = !!l && Math.hypot(l[12].x - 0.486, l[12].y - 0.2) < 0.06 && Math.hypot(l[4].x - 0.26, l[4].y - 0.43) < 0.07; }
      pic.close(); postMessage({ type: 'ready', ok, ms: ms.sort((a, b) => a - b)[ms.length >> 1] }); } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); }
  } else if (m.type === 'frame') {
    try {
      const t0 = performance.now(); last = Math.max(last + 1, m.t); const r = detect(input(m.bmp), last);
      postMessage({ type: 'result', landmarks: r.landmarks, world: r.worldLandmarks, handed: r.handedness.map(h => h[0]), ms: performance.now() - t0, t: m.t, solo: mode === 'solo' });
    } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); } finally { m.bmp.close(); }
  }
};
