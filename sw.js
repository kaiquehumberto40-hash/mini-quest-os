// Cache offline. Troque VERSION ao publicar mudanças.
const VERSION = 'mqos-3';
const CORE = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'vendor/three.module.min.js', 'js/main.js', 'assets/hand-sample.jpg', 'assets/icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mqos-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range') || u.pathname.endsWith('.mp4')) return;
  const big = u.pathname.includes('/vendor/'); // bibliotecas e modelo não mudam: cache primeiro
  e.respondWith((async () => { const c = await caches.open(VERSION), hit = await c.match(e.request, { ignoreSearch: true }); if (big && hit) return hit; try { const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; } catch (er) { if (hit) return hit; throw er; } })());
});
