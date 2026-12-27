// Worker clássico: o MediaPipe roda fora da thread de renderização.
importScripts('../../vendor/mediapipe/vision.js');
let lm = null, last = 0;
onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try {
      const base = new URL('../../vendor/mediapipe/', self.location.href).href;
      lm = await MPVision.HandLandmarker.createFromOptions({ wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' }, {
        baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: m.delegate }, runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5,
      });
      postMessage({ type: 'ready' });
    } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); }
  } else if (m.type === 'frame') {
    try {
      const t0 = performance.now(); last = Math.max(last + 1, m.t); const r = lm.detectForVideo(m.bmp, last);
      postMessage({ type: 'result', landmarks: r.landmarks, world: r.worldLandmarks, handed: r.handedness.map(h => h[0]), ms: performance.now() - t0, t: m.t });
    } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); } finally { m.bmp.close(); }
  }
};
