// Text that lives in the 3D world: dialogue lines that type themselves out next
// to the speaker, location titles, clickable response plaques. Alagard typography
// on a canvas texture, billboarded toward the camera, drawn on top with a gentle
// float and fade. Crisp, never glowing (CLAUDE.md "much less glow", STYLE.md type):
//   - set on a pixel grid: Alagard at a whole multiple of its 16 px size, picked from
//     the words' size on screen (one texel about one screen pixel), coverage thresholded
//     to hard pixels, re-set when the camera brings them much nearer or farther
//   - a 1 UI px ink line round every letter, a hard drop shadow down-right, a one
//     font-pixel highlight on the top of each stroke and a touch of shade at its foot
//   - sampled sharp (texel interiors solid, edges eased over one screen pixel), drawn
//     on the post stack's TEXT_LAYER over the finished image at full resolution, so no
//     bloom, blur, fog or grain ever touches them
import * as THREE from 'three';
import { TEXT_LAYER, textLayer } from '../../engine/render/Post';
import { PAL, css } from '../ui/kit/Palette';

export interface FloatTextOpts {
  /** world height of one text line (m) */
  size?: number;
  color?: string;
  /** (kept for old callers: words no longer glow, see the header) */
  glow?: string;
  /** (a first guess of the canvas pixels per line: the type is re-set to its size on screen) */
  px?: number;
  /** characters per second for the typewriter (0 = instant) */
  cps?: number;
  /** wrap after this many characters */
  wrap?: number;
  align?: 'center' | 'left';
  /** (kept for old callers: the words are drawn over the finished image in their own colours) */
  hdr?: number;
}

export class FloatText3D {
  mesh: THREE.Mesh;
  private cv = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;
  private full = '';
  private shown = -1;
  private prog = 0;
  private lines: string[] = [];
  private fade = 0;
  private fadeTarget = 1;
  private t = Math.random() * 10;
  anchor = new THREE.Vector3();
  hover = 0;
  /** extra scale (a caller keeping the words at a minimum size on screen) */
  zoom = 1;
  private disposed = false;
  private base = new THREE.Vector2(1, 1);
  private o: Required<FloatTextOpts>;
  /** the grid: Alagard at 16 * m px; ink line and shadow in texels; each line's left edge and pitch */
  private m = 2;
  private ink = 2;
  private lx: number[] = [];
  private pitch = 40;
  private pad = 5;
  private fontOk = false;
  /** drawn at least once (its world matrix holds the scale it was really shown at) */
  private seen = false;

  constructor(text: string, opts: FloatTextOpts = {}) {
    this.o = { size: 0.32, color: '#fff3d6', glow: '#ffb070', px: 64, cps: 38, wrap: 34, align: 'center', hdr: 1.5, ...opts };
    this.m = Math.max(1, Math.round(this.o.px / 32));
    this.c = this.cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, opacity: 0 });
    this.mat.onBeforeCompile = sharpTexels;
    this.mat.customProgramCacheKey = () => 'ft3d-sharp';
    this.mat.color.setScalar(this.level());
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.renderOrder = 990;
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(TEXT_LAYER);
    this.mesh.onBeforeRender = () => {
      this.seen = true;
    };
    textLayer.live++;
    this.setText(text);
  }

  setText(text: string, instant = false) {
    this.full = text;
    this.lines = wrapText(text, this.o.wrap);
    this.prog = instant || this.o.cps <= 0 ? text.length : 0;
    this.layout();
  }

  /** size the canvas for the whole text on the current grid (so the plane never jumps while typing) */
  private layout() {
    this.fontOk = fontReady();
    // never a canvas past 2048 texels a side: a huge line steps down a size
    for (;;) {
      const m = this.m, f = 16 * m;
      this.c.font = `${f}px Alagard`;
      const ws = this.lines.map((l) => Math.ceil(this.c.measureText(l).width));
      this.pad = this.ink * 2 + 1;
      this.pitch = Math.round(f * 1.25) + this.ink * 2;
      const W = Math.max(...ws, 8) + this.pad * 2, H = this.lines.length * this.pitch + this.pad * 2;
      if ((W > 2048 || H > 2048) && m > 1) {
        this.m--;
        continue;
      }
      this.lx = ws.map((w) => (this.o.align === 'center' ? Math.round((W - w) / 2) : this.pad));
      if (W !== this.cv.width || H !== this.cv.height) {
        this.cv.width = W;
        this.cv.height = H;
        // the GPU copy has fixed storage (texStorage2D): a bigger canvas cannot be uploaded into it
        // (GL_INVALID_VALUE, the old words stay on screen), so free it and let three allocate anew
        this.tex.dispose();
      }
      // one em of 16 * m texels stands for size / 1.2 metres (the lines' authored size)
      const k = this.o.size / (19.2 * m);
      this.base.set(W * k, H * k);
      break;
    }
    this.mesh.scale.set(this.base.x, this.base.y, 1);
    this.shown = -1;
    this.draw();
  }

  get done() {
    return this.prog >= this.full.length;
  }
  skipTyping() {
    this.prog = this.full.length;
  }
  show(on = true) {
    this.fadeTarget = on ? 1 : 0;
  }
  get visibleAmount() {
    return this.fade;
  }
  /** the whole text's size in the world (m), zoom included */
  get width() {
    return this.base.x * this.zoom;
  }
  get height() {
    return this.base.y * this.zoom;
  }

  /** the face's brightness: its own colour, a little lifted under the pointer */
  private level() {
    return 1 + this.hover * 0.15;
  }

  /**
   * Set the typed part on the grid: the letters as hard pixels (Alagard's coverage thresholded), then per pixel the
   * face (a top-lit row, the colour, a shaded foot), the ink line round them and the hard shadow down-right.
   */
  private draw() {
    const n = Math.floor(this.prog);
    if (n === this.shown) return;
    this.shown = n;
    const W = this.cv.width, H = this.cv.height, m = this.m, ink = this.ink;
    const g = scratch(W, H);
    g.clearRect(0, 0, W, H);
    g.font = `${16 * m}px Alagard`;
    g.textBaseline = 'top';
    g.textAlign = 'left';
    g.fillStyle = '#fff';
    let left = n;
    this.lines.forEach((line, i) => {
      if (left <= 0) return;
      g.fillText(line.slice(0, left), this.lx[i], this.pad + i * this.pitch);
      left -= line.length + 1;
    });
    const N = W * H;
    const src = g.getImageData(0, 0, W, H).data;
    const on = buf(0, N), row = buf(1, N), dil = buf(2, N);
    for (let i = 0; i < N; i++) on[i] = src[i * 4 + 3] >= 110 ? 1 : 0;
    // the ink line: the letters grown by `ink` texels each way (a square pen, so corners stay cut, never round)
    for (let y = 0; y < H; y++)
      for (let x = 0, r = y * W; x < W; x++) {
        let v = 0;
        for (let d = -ink; d <= ink && !v; d++) {
          const xx = x + d;
          if (xx >= 0 && xx < W) v = on[r + xx];
        }
        row[r + x] = v;
      }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let v = 0;
        for (let d = -ink; d <= ink && !v; d++) {
          const yy = y + d;
          if (yy >= 0 && yy < H) v = row[yy * W + x];
        }
        dil[y * W + x] = v;
      }
    const img = this.c.createImageData(W, H);
    const d = img.data;
    const P = palette(this.o.color);
    const put = (i: number, c: number[], a: number) => {
      d[i * 4] = c[0];
      d[i * 4 + 1] = c[1];
      d[i * 4 + 2] = c[2];
      d[i * 4 + 3] = a;
    };
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (on[i]) {
          // one font pixel of light along the top of every stroke, one of shade at its foot
          const top = y < m || !on[i - m * W];
          const foot = y >= H - m || !on[i + m * W];
          put(i, top ? P.hi : foot ? P.lo : P.face, 255);
        } else if (dil[i]) put(i, P.ink, 255);
        else if (x >= ink && y >= ink && dil[i - ink * W - ink]) put(i, P.shadow, 115);
      }
    this.c.putImageData(img, 0, 0);
    this.tex.needsUpdate = true;
  }

  /**
   * Keep the grid matched to the words' size on screen: about one texel a screen pixel, a font pixel a whole number
   * of texels, the ink line one UI px (STYLE.md). Re-set only when the size has moved well away from the grid.
   */
  private fitGrid(camera: THREE.Camera, dist: number) {
    const cam = camera as THREE.PerspectiveCamera;
    const e5 = cam.projectionMatrix.elements[5];
    const persp = cam.projectionMatrix.elements[15] === 0;
    const vh = window.innerHeight || 720;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    // measured off the plane as it was last drawn, so a caller's own scaling after update() (a fit to the camera
    // distance, a parent's scale) counts too; before its first draw, from the words' own size
    let em = (this.o.size * this.zoom) / 1.2;
    if (this.seen) {
      _v.setFromMatrixPosition(this.mesh.matrixWorld);
      em = (_s.setFromMatrixScale(this.mesh.matrixWorld).y / Math.max(1e-6, this.base.y)) * (this.o.size / 1.2);
    } else {
      _v.copy(this.mesh.position);
      if (this.mesh.parent) _v.applyMatrix4(this.mesh.parent.matrixWorld);
    }
    _v.applyMatrix4(cam.matrixWorldInverse);
    const depth = persp ? Math.max(0.05, -_v.z || dist) : 1;
    // device px a font pixel spans (one em, 16 font pixels)
    em *= ((e5 * vh * 0.5) / depth) * dpr;
    const P = em / 16;
    if (!Number.isFinite(P) || P <= 0) return;
    let m = this.m;
    if (Math.abs(P - m) > 0.7 || m < 1) m = Math.max(1, Math.min(8, Math.round(P)));
    const q = P / m; // device px a texel spans
    const ink = Math.max(1, Math.min(4, Math.round((uiScale() * dpr) / Math.max(0.25, q))));
    if (m !== this.m || ink !== this.ink || (!this.fontOk && fontReady())) {
      this.m = m;
      this.ink = ink;
      this.layout();
    }
  }

  update(dt: number, camera: THREE.Camera, onChar?: (ch: string, index: number, text: string) => void) {
    this.t += dt;
    if (this.prog < this.full.length) {
      const before = Math.floor(this.prog);
      this.prog = Math.min(this.full.length, this.prog + dt * this.o.cps);
      if (Math.floor(this.prog) !== before && onChar && this.full[Math.floor(this.prog) - 1] !== ' ') onChar(this.full[Math.floor(this.prog) - 1], Math.floor(this.prog) - 1, this.full);
    }
    this.fade += (this.fadeTarget - this.fade) * Math.min(1, dt * 6);
    this.mesh.position.copy(this.anchor);
    this.mesh.position.y += Math.sin(this.t * 1.4) * 0.05;
    // near-lens fade: drawn on top of everything, so a line the camera brushes past (a bark
    // during the bullet-cam or a rank-up fly-by) would fill the screen with pale slabs
    _w.copy(this.mesh.position);
    if (this.mesh.parent) _w.applyMatrix4(this.mesh.parent.matrixWorld);
    const d = _w.distanceTo(_c.setFromMatrixPosition(camera.matrixWorld));
    const h = this.o.size;
    const lens = Math.min(1, Math.max(0, (d - (h + 0.3)) / (1.2 * h + 0.3)));
    this.mat.opacity = this.fade * lens;
    this.mesh.visible = this.fade * lens > 0.01;
    if (this.mesh.visible) this.fitGrid(camera, d);
    this.draw();
    this.mesh.quaternion.copy(camera.quaternion);
    const s = (1 + this.hover * 0.12) * (0.92 + 0.08 * this.fade) * this.zoom;
    this.mesh.scale.set(this.base.x * s, this.base.y * s, 1);
    this.mat.color.setScalar(this.level());
  }

  dispose() {
    if (!this.disposed) textLayer.live--;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.tex.dispose();
    this.mat.dispose();
    this.mesh.geometry.dispose();
  }
}

const _w = new THREE.Vector3();
const _c = new THREE.Vector3();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

/**
 * Sharp texels at any scale: inside a texel the face is solid, across a texel edge it eases over one screen pixel
 * (no shimmer, no uneven pixel widths); shrunk below a texel a pixel, the mip chain takes over.
 */
function sharpTexels(sh: { fragmentShader: string }) {
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <map_fragment>',
    `#ifdef USE_MAP
  vec2 ftS = vec2(textureSize(map, 0));
  vec2 ftP = vMapUv * ftS;
  vec2 ftN = floor(ftP + 0.5);
  vec2 ftW = max(fwidth(ftP), vec2(1e-5));
  vec2 ftUv = (ftN + clamp((ftP - ftN) / ftW, -0.5, 0.5)) / ftS;
  diffuseColor *= textureGrad(map, ftUv, dFdx(vMapUv), dFdy(vMapUv));
#endif`
  );
}

/** screen px per UI px (the same steps as ui/InkPanel uiScale: 2 at 720p, 3 at 1080p) */
function uiScale() {
  const w = window.innerWidth || 1280, h = window.innerHeight || 720;
  return Math.max(1, Math.min(3, Math.min(Math.floor(h / 360 + 0.25), Math.floor(w / 560 + 0.15))));
}

const fontReady = () => {
  try {
    return document.fonts?.check?.('16px Alagard') ?? true;
  } catch {
    return true;
  }
};

/** one shared scratch canvas the letters are set on before they are read back as hard pixels */
let scratchCv: HTMLCanvasElement | null = null;
let scratchG: CanvasRenderingContext2D | null = null;
function scratch(w: number, h: number) {
  if (!scratchCv) {
    scratchCv = document.createElement('canvas');
    scratchG = scratchCv.getContext('2d', { willReadFrequently: true })!;
  }
  if (scratchCv.width < w || scratchCv.height < h) {
    scratchCv.width = Math.max(scratchCv.width, w);
    scratchCv.height = Math.max(scratchCv.height, h);
  }
  return scratchG!;
}
const bufs: Uint8Array[] = [];
function buf(k: number, n: number) {
  if (!bufs[k] || bufs[k].length < n) bufs[k] = new Uint8Array(Math.max(n, 4096));
  const b = bufs[k];
  b.fill(0, 0, n);
  return b;
}

/** the face's colours (rgb 0..255): the caller's colour, its top-lit and shaded rows, the ink and the shadow */
const palCache = new Map<string, { face: number[]; hi: number[]; lo: number[]; ink: number[]; shadow: number[] }>();
function palette(color: string) {
  let p = palCache.get(color);
  if (!p) {
    const rgb = (c: THREE.Color) => [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
    const face = new THREE.Color().setStyle(color, THREE.NoColorSpace);
    const ink = new THREE.Color().setStyle(css(PAL.ink), THREE.NoColorSpace);
    p = {
      face: rgb(face),
      hi: rgb(face.clone().lerp(new THREE.Color(1, 1, 1), 0.38)),
      lo: rgb(face.clone().lerp(ink, 0.2)),
      ink: rgb(ink),
      shadow: rgb(new THREE.Color().setStyle(css(PAL.shadow), THREE.NoColorSpace)),
    };
    palCache.set(color, p);
  }
  return p;
}

function wrapText(text: string, max: number) {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if ((line + ' ' + w).trim().length > max && line) {
        out.push(line);
        line = w;
      } else line = (line + ' ' + w).trim();
    }
    out.push(line);
  }
  return out;
}
