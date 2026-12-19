// Text that lives in the 3D world: dialogue lines that type themselves out next
// to the speaker, location titles, clickable response plaques. Alagard typography
// on a canvas texture, billboarded toward the camera, drawn on top with a gentle
// float and fade. Crisp, never glowing (CLAUDE.md "much less glow", STYLE.md type):
// an ink outline, a hard drop shadow down-right and a soft top-lit highlight on the
// face, and the words live on the post stack's TEXT_LAYER, laid over the image
// after the bloom, so no halo can ever catch them.
import * as THREE from 'three';
import { TEXT_LAYER, textLayer } from '../../engine/render/Post';
import { PAL, css, rgba } from '../ui/kit/Palette';

export interface FloatTextOpts {
  /** world height of one text line (m) */
  size?: number;
  color?: string;
  /** (kept for old callers: words no longer glow, see the header) */
  glow?: string;
  /** canvas pixels per line */
  px?: number;
  /** characters per second for the typewriter (0 = instant) */
  cps?: number;
  /** wrap after this many characters */
  wrap?: number;
  align?: 'center' | 'left';
  /** brightness against the scene's exposure (capped: the words sit after the bloom, never in it) */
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

  constructor(text: string, opts: FloatTextOpts = {}) {
    this.o = { size: 0.32, color: '#fff3d6', glow: '#ffb070', px: 64, cps: 38, wrap: 34, align: 'center', hdr: 1.5, ...opts };
    this.c = this.cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 });
    this.mat.color.setScalar(this.level());
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.renderOrder = 990;
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(TEXT_LAYER);
    textLayer.live++;
    this.setText(text);
  }

  setText(text: string, instant = false) {
    this.full = text;
    this.lines = wrapText(text, this.o.wrap);
    this.prog = instant || this.o.cps <= 0 ? text.length : 0;
    this.shown = -1;
    // size the canvas for the whole text so the plane never jumps while typing
    const px = this.o.px;
    this.c.font = `${px}px Alagard`;
    const w = Math.max(...this.lines.map((l) => this.c.measureText(l).width), 10) + px;
    const W = Math.ceil(w), H = Math.ceil(this.lines.length * px * 1.2 + px * 0.6);
    if (W !== this.cv.width || H !== this.cv.height) {
      this.cv.width = W;
      this.cv.height = H;
      // the GPU copy has fixed storage (texStorage2D): a bigger canvas cannot be uploaded into it
      // (GL_INVALID_VALUE, the old words stay on screen), so free it and let three allocate anew
      this.tex.dispose();
    }
    // one text line (px * 1.2 canvas pixels) is `size` metres tall
    const h = this.o.size * (this.cv.height / (px * 1.2));
    this.base.set(h * (this.cv.width / this.cv.height), h);
    this.mesh.scale.set(this.base.x, this.base.y, 1);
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

  /** the material's brightness: the caller's level, capped so the face never blows out to white */
  private level() {
    return Math.min(1.45, this.o.hdr) * (1 + this.hover * 0.22);
  }

  private draw() {
    const n = Math.floor(this.prog);
    if (n === this.shown) return;
    this.shown = n;
    const { px, color, align } = this.o;
    const c = this.c;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.font = `${px}px Alagard`;
    c.textBaseline = 'top';
    c.textAlign = align;
    c.lineJoin = 'miter';
    c.miterLimit = 2;
    c.shadowBlur = 0;
    const ink = Math.max(2, Math.round(px * 0.13));
    const off = Math.max(1, Math.round(px * 0.06));
    const hi = mixHex(color, '#ffffff', 0.42), lo = mixHex(color, css(PAL.ink), 0.16);
    let left = n;
    this.lines.forEach((line, i) => {
      if (left <= 0) return;
      const part = line.slice(0, left);
      left -= line.length + 1;
      const x = Math.round(align === 'center' ? this.cv.width / 2 : px * 0.5);
      const y = Math.round(px * 0.3 + i * px * 1.2);
      // a hard drop shadow down-right (no blur), the ink line round every letter, then the face: lit from above,
      // a soft highlight on the top of the strokes fading into the colour and a touch of shade at the foot
      c.lineWidth = ink;
      c.strokeStyle = c.fillStyle = rgba(PAL.shadow, 0.45);
      c.strokeText(part, x + off, y + off);
      c.fillText(part, x + off, y + off);
      c.strokeStyle = rgba(PAL.ink, 0.95);
      c.strokeText(part, x, y);
      const g = c.createLinearGradient(0, y + px * 0.1, 0, y + px * 0.95);
      g.addColorStop(0, hi);
      g.addColorStop(0.38, color);
      g.addColorStop(1, lo);
      c.fillStyle = g;
      c.fillText(part, x, y);
    });
    this.tex.needsUpdate = true;
  }

  update(dt: number, camera: THREE.Camera, onChar?: (ch: string, index: number, text: string) => void) {
    this.t += dt;
    if (this.prog < this.full.length) {
      const before = Math.floor(this.prog);
      this.prog = Math.min(this.full.length, this.prog + dt * this.o.cps);
      if (Math.floor(this.prog) !== before && onChar && this.full[Math.floor(this.prog) - 1] !== ' ') onChar(this.full[Math.floor(this.prog) - 1], Math.floor(this.prog) - 1, this.full);
    }
    this.draw();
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

/** '#rrggbb' (or any CSS colour three can read) mixed toward another */
function mixHex(a: string, b: string, t: number) {
  const A = new THREE.Color(a), B = new THREE.Color(b);
  return '#' + A.lerp(B, t).getHexString();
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
