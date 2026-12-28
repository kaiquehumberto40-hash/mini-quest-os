// Renderizador: mono, estéreo (VR Box, com correção de lente) e WebXR quando existir.
import * as THREE from 'three';
import { settings, on, emit } from './state.js';
import { HeadTracker } from './head.js';

export const EYE_HEIGHT = 1.6;
export const CONVERGE = 1.15; // distância virtual do vídeo da câmera em estéreo (m)

/** Tangentes do meio-campo de visão da câmera real, a partir do FOV do lado maior. */
export function cameraTangents(w, h, longFovDeg) {
  const t = Math.tan(longFovDeg * Math.PI / 360), m = Math.max(w, h);
  return { tx: t * w / m, ty: t * h / m };
}
/** FOV vertical virtual para que o vídeo cubra a tela sem bordas e sem distorcer a escala. */
export function coverFov(tx, ty, aspect) { return Math.atan(Math.min(ty, tx / aspect)) * 360 / Math.PI; }

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070d);
    this.head = new THREE.Group(); this.head.position.y = EYE_HEIGHT; this.scene.add(this.head);
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.03, 260); this.head.add(this.camera);
    this.eyes = [new THREE.PerspectiveCamera(70, 1, 0.03, 260), new THREE.PerspectiveCamera(70, 1, 0.03, 260)];
    this.eyes.forEach(e => this.head.add(e));
    this.tracker = new HeadTracker();
    this.viewPos = new THREE.Vector3(0, EYE_HEIGHT, 0); this.viewQuat = new THREE.Quaternion(); this.viewDir = new THREE.Vector3(0, 0, -1);
    this.video = null; this.camFovDeg = 66; this.frontCam = false; this.ratio = 1; this.fps = 60; this.frame = 0; this.xrMode = null;
    this.#passthrough(); this.#lens(); this.#fade();
    this.resize();
    addEventListener('resize', () => this.resize());
    screen.orientation?.addEventListener?.('change', () => setTimeout(() => this.resize(), 120));
    for (const k of ['stereo', 'eyeFov', 'quality', 'passthrough', 'camFov', 'camFovUltra']) on('set:' + k, () => this.resize());
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); emit('fatal', 'O Safari encerrou o contexto gráfico (memória). Recarregue a página.'); });
  }
  #passthrough() {
    this.pt = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, flip: { value: 0 }, edge: { value: 0 }, bright: { value: 1 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D map;uniform float flip,edge,bright;varying vec2 u;
        void main(){vec2 p=vec2(mix(u.x,1.-u.x,flip),u.y);vec3 c=sRGBTransferEOTF(texture2D(map,p)).rgb*bright;
        vec2 d=min(u,1.-u);float m=mix(1.,smoothstep(0.,.07,min(d.x,d.y)),edge);
        gl_FragColor=vec4(c*m,1.);
        #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    }));
    this.pt.frustumCulled = false; this.pt.renderOrder = -1000; this.pt.visible = false; this.pt.position.z = -CONVERGE;
    this.head.add(this.pt);
  }
  #lens() {
    this.lensScene = new THREE.Scene(); this.lensCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.lensMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, k: { value: 0 }, shift: { value: 0 }, asp: { value: 1 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      // Barril: compensa o efeito almofada das lentes do VR Box.
      fragmentShader: `uniform sampler2D map;uniform float k,shift,asp;varying vec2 u;
        void main(){float e=step(.5,u.x);vec2 p=vec2(u.x*2.-e,u.y)-.5;p.x+=mix(-shift,shift,e);
        vec2 q=vec2(p.x*asp,p.y);float r=dot(q,q)*4.;p*=(1.+k*r+k*.35*r*r)/(1.+k*.55);
        vec2 s=p+.5;vec2 a=min(s,1.-s);float m=smoothstep(0.,.012,min(a.x,a.y));
        gl_FragColor=vec4(texture2D(map,vec2((clamp(s.x,.001,.999)+e)*.5,s.y)).rgb*m,1.);
        #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lensMat); m.frustumCulled = false; this.lensScene.add(m);
  }
  #fade() {
    this.fadeMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0x02040a, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false }));
    this.fadeMesh.renderOrder = 5000; this.fadeMesh.frustumCulled = false; this.fadeMesh.visible = false; this.head.add(this.fadeMesh); this.fadeTo = 0;
  }
  /** Escurece, executa `fn` e volta — usado nas trocas de ambiente. */
  async blink(fn) {
    this.fadeTo = 1; await new Promise(r => setTimeout(r, 260));
    try { await fn(); } finally { this.fadeTo = 0; }
  }
  get stereo() { return settings.stereo && !this.xrMode; }
  get mr() { return this.xrMode ? this.xrMode === 'immersive-ar' : settings.passthrough && !!this.video; }

  setVideo(video, front) {
    this.video = video; this.frontCam = !!front;
    this.live?.dispose(); this.live = null; this.synced = false; this.pt.material.uniforms.map.value = null;
    if (video) { const t = new THREE.VideoTexture(video); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.pt.material.uniforms.map.value = this.live = t; }
    this.resize();
  }
  /** Mostra o quadro da câmera em que as mãos foram lidas; sem mãos (null), volta ao vídeo ao vivo. */
  showFrame(cv) {
    const u = this.pt.material.uniforms.map; if (!cv) { if (this.synced) { this.synced = false; u.value = this.live; } return; }
    if (this.still?.image.width !== cv.width || this.still?.image.height !== cv.height) { this.still?.dispose(); this.still = new THREE.CanvasTexture(cv); this.still.generateMipmaps = false; this.still.minFilter = THREE.LinearFilter; }
    this.still.image = cv; this.still.needsUpdate = true; u.value = this.still; this.synced = true;
  }
  resize() {
    if (this.xrMode) return;
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), dpr = window.devicePixelRatio || 1;
    this.baseRatio = Math.min(dpr, { baixa: 1, media: 1.5, alta: 2.5 }[settings.quality] || (matchMedia('(pointer: coarse)').matches ? 1.6 : 2));
    this.renderer.setPixelRatio(this.baseRatio * this.ratio); this.renderer.setSize(w, h, false);
    this.w = w; this.h = h;
    this.camFovDeg = settings.camLens === 'ultra' ? settings.camFovUltra : settings.camFov;
    const vw = this.video?.videoWidth || 4, vh = this.video?.videoHeight || 3, { tx, ty } = cameraTangents(vw, vh, this.camFovDeg);
    this.tan = { tx, ty };
    this.pt.scale.set(2 * tx * CONVERGE, 2 * ty * CONVERGE, 1);
    this.pt.material.uniforms.flip.value = this.frontCam ? 1 : 0;
    const asp = w / h;
    this.camera.aspect = asp;
    this.camera.fov = this.mr ? coverFov(tx, ty, asp) : (asp > 1 ? 62 : 78);
    this.camera.updateProjectionMatrix();
    this.pt.material.uniforms.edge.value = this.stereo ? 1 : 0;
    for (const e of this.eyes) { e.aspect = asp / 2; e.fov = settings.eyeFov; e.updateProjectionMatrix(); }
    const v = this.stereo ? this.eyes[0] : this.camera;
    this.tanV = Math.tan(v.fov * Math.PI / 360); this.tanH = this.tanV * v.aspect;
    if (this.stereo) {
      const pw = Math.round(w * this.baseRatio * this.ratio), ph = Math.round(h * this.baseRatio * this.ratio);
      if (!this.rt || this.rt.width !== pw || this.rt.height !== ph) {
        this.rt?.dispose();
        this.rt = new THREE.WebGLRenderTarget(pw, ph, { samples: 4, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace });
        this.lensMat.uniforms.map.value = this.rt.texture;
      }
      this.lensMat.uniforms.asp.value = asp / 2;
    } else if (this.rt) { this.rt.dispose(); this.rt = null; }
    emit('view');
  }
  start(update) {
    let last = performance.now(), acc = 0, n = 0, lowT = 0, highT = 0;
    this.renderer.setAnimationLoop((now, xrFrame) => {
      const raw = Math.max(0, now - last) / 1000; last = now;
      const dt = Math.min(raw, 0.05); this.frame++; acc += raw; n++;
      if (acc >= 0.5) {
        this.fps = Math.round(n / acc); acc = 0; n = 0;
        // Resolução adaptativa: baixa rápido se cair, sobe devagar se sobrar.
        if (settings.quality === 'auto' && !this.xrMode && !document.hidden) {
          // Se baixar não ajudar (ex.: modo de pouca energia trava em 30 fps), devolve a nitidez.
          if (this.probe && ++this.probe.n >= 4) { const p = this.probe; this.probe = null; if (this.fps < p.fps * 1.12) { this.ratio = p.ratio; this.hold = now + 60000; this.resize(); } }
          if (this.fps < 52) { lowT++; highT = 0; } else if (this.fps >= 57) { highT++; lowT = 0; } else { lowT = highT = 0; }
          if (lowT >= 2 && !this.probe && this.ratio > 0.55 && now > (this.hold || 0)) { this.probe = { fps: this.fps, ratio: this.ratio, n: 0 }; this.ratio = Math.max(0.55, this.ratio - 0.15); lowT = 0; this.resize(); }
          else if (highT >= 16 && this.ratio < 1) { this.ratio = Math.min(1, this.ratio + 0.06); highT = 0; this.resize(); }
        }
      }
      this.#pose(dt);
      try { update(dt, now / 1000, xrFrame); } catch (e) { if (!this._err || this._err !== e.message) { this._err = e.message; console.error(e); emit('error', e); } }
      this.#render();
    });
  }
  #pose(dt) {
    if (this.xrMode) {
      this.head.position.set(0, 0, 0); this.head.quaternion.identity();
      const c = this.renderer.xr.getCamera(); c.getWorldPosition(this.viewPos); c.getWorldQuaternion(this.viewQuat);
    } else {
      this.tracker.update(dt);
      this.head.position.set(0, EYE_HEIGHT, 0); this.head.quaternion.copy(this.tracker.quat);
      this.viewPos.copy(this.head.position); this.viewQuat.copy(this.head.quaternion);
    }
    this.viewDir.set(0, 0, -1).applyQuaternion(this.viewQuat);
    const m = this.fadeMesh.material; m.opacity += (this.fadeTo - m.opacity) * Math.min(1, dt * 14); this.fadeMesh.visible = m.opacity > 0.01;
    this.pt.visible = this.mr && !this.xrMode; this.pt.material.uniforms.bright.value = settings.brightness;
  }
  #render() {
    const r = this.renderer;
    if (this.stereo && this.rt) {
      const w = this.rt.width, h = this.rt.height, half = Math.floor(w / 2);
      this.lensMat.uniforms.k.value = settings.lensK; this.lensMat.uniforms.shift.value = settings.lensShift;
      r.setRenderTarget(this.rt); this.rt.scissorTest = true;
      for (let i = 0; i < 2; i++) {
        this.eyes[i].position.x = (i ? 1 : -1) * settings.ipd / 2;
        this.rt.viewport.set(i * half, 0, half, h); this.rt.scissor.set(i * half, 0, half, h);
        r.setRenderTarget(this.rt); r.render(this.scene, this.eyes[i]);
      }
      r.setRenderTarget(null); r.render(this.lensScene, this.lensCam);
    } else r.render(this.scene, this.camera);
  }
  /** Sessão WebXR real (Quest Browser, Vision Pro, Android). O iPhone não oferece isto. */
  async startXR(mode) {
    const s = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'bounded-floor'] });
    const xr = this.renderer.xr; xr.enabled = true; xr.setReferenceSpaceType('local-floor');
    this.renderer.setRenderTarget(null); this.xrMode = mode;
    try { await xr.setSession(s); } catch (e) { this.xrMode = null; xr.enabled = false; s.end().catch(() => {}); throw e; }
    this.tanV = this.tanH = 0.9;
    s.addEventListener('end', () => { this.xrMode = null; xr.enabled = false; this.camera.position.set(0, 0, 0); this.camera.quaternion.identity(); this.camera.scale.set(1, 1, 1); this.resize(); emit('xr', null); });
    emit('xr', s); emit('view'); return s;
  }
}
