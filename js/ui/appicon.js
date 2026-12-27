// Ícone de app: ladrilho com degradê, usado no canvas e como objeto 3D da tela inicial.
import * as THREE from 'three';
import { drawIcon } from './icons.js';
import { rr } from './canvas-ui.js';
export function drawAppIcon(c, app, x, y, s) {
  const g = c.createLinearGradient(x, y, x + s * 0.7, y + s); g.addColorStop(0, app.col[0]); g.addColorStop(1, app.col[1]); rr(c, x, y, s, s, s * 0.27); c.fillStyle = g; c.fill();
  const l = c.createLinearGradient(0, y, 0, y + s * 0.6); l.addColorStop(0, 'rgba(255,255,255,.3)'); l.addColorStop(1, 'rgba(255,255,255,0)'); rr(c, x + s * 0.03, y + s * 0.03, s * 0.94, s * 0.94, s * 0.24); c.strokeStyle = l; c.lineWidth = s * 0.035; c.stroke(); drawIcon(c, app.icon, x + s / 2, y + s / 2, s * 0.56, '#fff', 1.9);
}
let geo;
function tile() {
  if (geo) return geo; const s = new THREE.Shape(), a = 0.5, r = 0.27; s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.absarc(a - r, -a + r, r, -Math.PI / 2, 0); s.lineTo(a, a - r); s.absarc(a - r, a - r, r, 0, Math.PI / 2); s.lineTo(-a + r, a); s.absarc(-a + r, a - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -a + r); s.absarc(-a + r, -a + r, r, Math.PI, Math.PI * 1.5);
  geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 10 }); geo.translate(0, 0, -0.06);
  const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 0.53) / 1.06, (p.getY(i) + 0.53) / 1.06); return geo;
}
export function appTile(app) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 192; const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 130, 192); g.addColorStop(0, app.col[0]); g.addColorStop(1, app.col[1]); c.fillStyle = g; c.fillRect(0, 0, 192, 192); drawIcon(c, app.icon, 96, 96, 104, '#fff', 1.9);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const face = new THREE.MeshBasicMaterial({ map: t }), side = new THREE.MeshBasicMaterial({ color: new THREE.Color(app.col[1]).lerp(new THREE.Color(app.col[0]), 0.35) });
  const m = new THREE.Mesh(tile(), [face, side]); m.userData.dispose = () => { t.dispose(); face.dispose(); side.dispose(); }; return m;
}
export function labelSprite(text, { size = 34, w = 320 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = 64; const c = cv.getContext('2d'); c.font = `600 ${size}px -apple-system, "Segoe UI", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const tw = Math.min(w, c.measureText(text).width + 32); rr(c, (w - tw) / 2, 6, tw, 52, 26); c.fillStyle = 'rgba(10,15,28,.55)'; c.fill(); c.fillStyle = '#fff'; c.fillText(text, w / 2, 33, w - 28);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w / 64, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.userData.noHit = true; m.userData.dispose = () => { t.dispose(); m.material.dispose(); m.geometry.dispose(); }; return m;
}
