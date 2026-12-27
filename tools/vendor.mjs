// Copia/minifica as dependências do npm para /vendor (o site não usa CDN).
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const mp = 'node_modules/@mediapipe/tasks-vision/';
await mkdir('vendor/mediapipe', { recursive: true });
await build({ entryPoints: ['node_modules/three/build/three.module.js'], bundle: true, minify: true, format: 'esm', target: 'safari16.4', legalComments: 'inline', outfile: 'vendor/three.module.min.js' });
await build({ entryPoints: [mp + 'vision_bundle.mjs'], bundle: true, minify: true, format: 'iife', globalName: 'MPVision', target: 'safari16.4', outfile: 'vendor/mediapipe/vision.js' });
await copyFile(mp + 'wasm/vision_wasm_internal.js', 'vendor/mediapipe/vision_wasm_internal.js');
await copyFile(mp + 'wasm/vision_wasm_internal.wasm', 'vendor/mediapipe/vision_wasm_internal.wasm');
await copyFile(mp + 'LICENSE', 'vendor/mediapipe/LICENSE');
await copyFile('node_modules/three/LICENSE', 'vendor/three.LICENSE');
// Modelo das mãos: versão fixa, conferida pelo hash.
const MODEL = 'vendor/mediapipe/hand_landmarker.task', URL_ = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', HASH = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
const ok = (b) => createHash('sha256').update(b).digest('hex') === HASH;
if (!ok(await readFile(MODEL).catch(() => ''))) { const r = await fetch(URL_); if (!r.ok) throw new Error('Modelo: HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (!ok(b)) throw new Error('Modelo com hash inesperado'); await writeFile(MODEL, b); }
console.log('vendor ok');
