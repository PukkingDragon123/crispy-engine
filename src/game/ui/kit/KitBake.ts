// KIT BAKE: the Blender UI kit (UiKit) photographed into canvases for the 2D UI layers (the run HUD's canvas,
// the shop's canvas, DOM boards). A bake is a real render of the kit's pieces (a 9-slice frame at its size, a
// plaque or a ribbon at its length, a medallion, a coin rim, the tarot frame, a plank button in one of its
// states with its 3D Alagard label), lit by a small bright studio, supersampled, then finished like the
// game's other 2D art: a thin dark ink contour round its silhouette and a soft cast shadow. Bakes are cached
// by size (callers round sizes so a changing figure reuses one), drawn 1:1 at device resolution, and cost
// no draw calls once painted into a canvas.
//
//   const p = KitBake.frame('wood', 120, 60, K, { title: 'LEDGER' });   // null until the kit has loaded
//   if (p) drawKit(c, p, x, y);                                          // (x, y): the panel's top-left, UI px
//   p.inner                                                              // where words go (UI px, from x, y)
import * as THREE from 'three';
import { UiKit, type BtnState, type FrameKind, type InkStyle, patchCloth, patchGlint, uiLights } from './UiKit';
import { PAL, css } from './Palette';

export interface KitPanel {
  /** the bake at device resolution: the panel plus a margin `m` (UI px) all round for its ink and shadow */
  cv: HTMLCanvasElement;
  /** the panel's size (UI px) */
  w: number;
  h: number;
  m: number;
  /** device px per UI px */
  k: number;
  /** the content area (UI px, from the panel's top-left) */
  inner: { x: number; y: number; w: number; h: number };
}

export type Rect = [number, number, number, number];
interface Built {
  obj: THREE.Object3D;
  /** the nominal rect (kit metres) that maps onto the panel's w x h */
  rect: Rect;
  /** the content rect (kit metres) */
  inner?: Rect;
  dispose?: () => void;
}

const cache = new Map<string, KitPanel>();
/** the inked stamp prints (KitBake.stamp) */
const stampPrints = new Map<string, KitPanel>();
const MAX = 360;
/** bakes per frame (each one reads its pixels back) */
const BUDGET = 4;
/** and the pixels read back per frame: a big panel takes a frame to itself, so a screen of new pieces bakes over a
 *  few frames instead of stalling one (the first bake of a frame always goes ahead) */
const PX_BUDGET = 1.1e6;
let budgetFrame = -1;
let spent = 0;
let spentPx = 0;
/** the last frame a bake had to wait for a later one */
let deferred = -9;

const eng = () => (window as unknown as { __engine?: { renderer?: THREE.WebGLRenderer; frame?: number } }).__engine;

/** the kit once loaded (starts the load otherwise) */
function kit(): UiKit | null {
  const k = UiKit.peek();
  if (!k) void UiKit.load();
  return k;
}

// ------------------------------------------------------------------ the studio
let studio: { scene: THREE.Scene; cam: THREE.OrthographicCamera; root: THREE.Group; rt: THREE.WebGLRenderTarget } | null = null;
function getStudio() {
  if (studio) return studio;
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  // bright, clean: a warm key high left, a cool fill low right, a warm rim from behind; no tone mapping here,
  // so the levels sit a little under the stage's
  scene.add(...uiLights(0.8));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 20);
  cam.position.set(0, 0, 10);
  const rt = new THREE.WebGLRenderTarget(4, 4, { generateMipmaps: false, depthBuffer: true });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  studio = { scene, cam, root, rt };
  return studio;
}

let buf = new Uint8Array(4);
/** render `obj` with the camera framing `view` (kit metres) into a W x H canvas (supersampled `ss` times) */
function shoot(r: THREE.WebGLRenderer, obj: THREE.Object3D, view: Rect, W: number, H: number, ss: number) {
  const S = getStudio();
  const RW = Math.min(4096, W * ss), RH = Math.min(4096, H * ss);
  if (S.rt.width !== RW || S.rt.height !== RH) S.rt.setSize(RW, RH);
  Object.assign(S.cam, { left: view[0], right: view[2], bottom: view[1], top: view[3] });
  S.cam.updateProjectionMatrix();
  S.root.add(obj);
  const prevRT = r.getRenderTarget();
  const prevCol = r.getClearColor(new THREE.Color()), prevA = r.getClearAlpha(), prevAuto = r.autoClear;
  r.setRenderTarget(S.rt);
  r.setClearColor(0x000000, 0);
  r.autoClear = true;
  r.clear(true, true, true);
  r.render(S.scene, S.cam);
  if (buf.length < RW * RH * 4) buf = new Uint8Array(RW * RH * 4);
  r.readRenderTargetPixels(S.rt, 0, 0, RW, RH, buf);
  r.setRenderTarget(prevRT);
  r.setClearColor(prevCol, prevA);
  r.autoClear = prevAuto;
  S.root.remove(obj);
  // flip, unpremultiply (edge samples resolve against a clear black)
  const big = document.createElement('canvas');
  big.width = RW;
  big.height = RH;
  const bc = big.getContext('2d')!;
  const img = bc.createImageData(RW, RH);
  const d = img.data;
  for (let y = 0; y < RH; y++) {
    const src = (RH - 1 - y) * RW * 4, dst = y * RW * 4;
    for (let x = 0; x < RW * 4; x += 4) {
      const a = buf[src + x + 3];
      d[dst + x + 3] = a;
      if (!a) continue;
      d[dst + x] = buf[src + x];
      d[dst + x + 1] = buf[src + x + 1];
      d[dst + x + 2] = buf[src + x + 2];
    }
  }
  bc.putImageData(img, 0, 0);
  if (ss === 1) return big;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const oc = out.getContext('2d')!;
  oc.imageSmoothingEnabled = true;
  oc.imageSmoothingQuality = 'high';
  oc.drawImage(big, 0, 0, W, H);
  return out;
}

/** the finish: a dark ink contour round the silhouette and a soft cast shadow (light from the upper left) */
function finish(src: HTMLCanvasElement, k: number, ink: boolean, shadow: boolean) {
  const W = src.width, H = src.height;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const c = out.getContext('2d')!;
  // the silhouette in ink
  const sil = document.createElement('canvas');
  sil.width = W;
  sil.height = H;
  const sc = sil.getContext('2d')!;
  sc.drawImage(src, 0, 0);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = css(PAL.ink);
  sc.fillRect(0, 0, W, H);
  // one grid pixel (1 UI px) of ink, like the HUD's 3D outline (docs/STYLE.md)
  const o = Math.max(1, Math.round(k));
  if (shadow) {
    c.save();
    c.shadowColor = 'rgba(20,10,4,0.5)';
    c.shadowBlur = 2.2 * k;
    c.shadowOffsetX = 1.1 * k;
    c.shadowOffsetY = 1.8 * k;
    c.drawImage(sil, 0, 0);
    c.restore();
  }
  if (ink) for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, o], [-o, o], [o, -o]]) c.drawImage(sil, dx, dy);
  c.drawImage(src, 0, 0);
  return out;
}

export interface BakeOpts {
  ink?: boolean;
  shadow?: boolean;
  /** extra margin (UI px) for pieces that stand out past the nominal rect */
  pad?: number;
}

/**
 * Bake a kit object: `build` makes it (kit metres) for `ppu` UI px per kit metre and names the rect that lands
 * on the panel's w x h. Null while the kit loads, or when this frame's bakes are spent (try again next frame).
 */
export function bake(key: string, w: number, h: number, k: number, build: (kit: UiKit) => Built, o: BakeOpts = {}): KitPanel | null {
  const ck = key + '|' + w + 'x' + h + '@' + k;
  const hit = cache.get(ck);
  if (hit) {
    cache.delete(ck);
    cache.set(ck, hit);
    return hit;
  }
  const K = kit();
  const e = eng();
  const r = e?.renderer;
  if (!K || !r) return null;
  const f = e?.frame ?? 0;
  if (f !== budgetFrame) {
    budgetFrame = f;
    spent = 0;
    spentPx = 0;
  }
  // (its read-back estimated before it is built: the nominal size, a margin, the supersampling)
  const ss0 = k < 1.6 ? 3 : 2;
  const px = (w + 8) * (h + 8) * k * k * ss0 * ss0;
  if (spent >= BUDGET || (spent > 0 && spentPx + px > PX_BUDGET)) {
    deferred = f;
    return null;
  }
  spent++;
  spentPx += px;
  let b: Built;
  try {
    b = build(K);
  } catch (err) {
    console.warn('[kitbake]', key, err);
    return null;
  }
  const [x0, y0, x1, y1] = b.rect;
  // (a builder keeps the rect true to w x h; a clamped one maps a little unevenly rather than off the panel)
  const ppu = w / (x1 - x0), ppv = h / (y1 - y0);
  // what stands out past the rect (volutes, crests, tacks) widens the margin
  const box = new THREE.Box3().setFromObject(b.obj);
  const over = Math.max(0, (x0 - box.min.x) * ppu, (box.max.x - x1) * ppu, (y0 - box.min.y) * ppv, (box.max.y - y1) * ppv);
  const m = Math.ceil(over + 3 + (o.pad ?? 0));
  const mu = m / ppu, mv = m / ppv;
  const W = Math.max(2, Math.round((w + 2 * m) * k)), H = Math.max(2, Math.round((h + 2 * m) * k));
  const ss = k < 1.6 ? 3 : 2;
  let cv: HTMLCanvasElement;
  try {
    const raw = shoot(r, b.obj, [x0 - mu, y0 - mv, x1 + mu, y1 + mv], W, H, ss);
    cv = finish(raw, k, o.ink ?? true, o.shadow ?? true);
  } catch (err) {
    console.warn('[kitbake] render', key, err);
    return null;
  } finally {
    b.dispose?.();
  }
  const ir = b.inner ?? b.rect;
  const p: KitPanel = {
    cv,
    w,
    h,
    m,
    k,
    inner: { x: (ir[0] - x0) * ppu, y: (y1 - ir[3]) * ppv, w: (ir[2] - ir[0]) * ppu, h: (ir[3] - ir[1]) * ppv },
  };
  cache.set(ck, p);
  if (cache.size > MAX) cache.delete(cache.keys().next().value!);
  return p;
}

/** enamel a papyrus inset night lapis: each texel takes the palette's lapis at its own lightness (grain kept) */
function patchLapis(m: THREE.MeshStandardMaterial) {
  const u = { uLapis: { value: new THREE.Color(PAL.lapis.m) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLapis;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
  diffuseColor.rgb = uLapis * (0.42 + 1.25 * dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));`
    );
  };
  m.customProgramCacheKey = () => 'kit-lapis';
  m.needsUpdate = true;
}

/** draw a bake with the panel's top-left at (x, y) in the context's logical (UI px) units */
export function drawKit(c: CanvasRenderingContext2D, p: KitPanel, x: number, y: number, alpha = 1, sx = 1) {
  if (alpha <= 0.01) return;
  const a = c.globalAlpha;
  c.globalAlpha = a * alpha;
  const sm = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = true;
  const W = (p.w + p.m * 2) * Math.abs(sx);
  c.drawImage(p.cv, x + (p.w * (1 - Math.abs(sx))) / 2 - p.m * Math.abs(sx), y - p.m, W, p.h + p.m * 2);
  c.imageSmoothingEnabled = sm;
  c.globalAlpha = a;
}

/** dispose everything a built object owns (geometry made at size, cloned materials) */
function freeAll(o: THREE.Object3D, mats: THREE.Material[] = []) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && m.userData.ownGeo) m.geometry.dispose();
  });
  for (const m of mats) m.dispose();
}

/** label widths in kit metres (a button's length, a line of type), measured once */
const widths = new Map<string, number>();
function measure(key: string, fn: () => number) {
  let v = widths.get(key);
  if (v === undefined) widths.set(key, (v = fn()));
  return v;
}

/** round a size so a figure that changes reuses its bake */
export const q = (v: number, step = 4) => Math.max(step, Math.ceil(v / step) * step);

// ------------------------------------------------------------------ the pieces
/** a strip's kit numbers: height, end length (each end reaches this far past the length) */
const STRIP_END: Record<string, number> = { plq: 0.09, rib: 0.2, tip: 0.05, sld: 0.035, cart: 0.1 };

export const KitBake = {
  /**
   * A 9-slice frame at w x h UI px: carved walnut with a parchment inset (a brass title plate when `title`),
   * or Egyptian gilt stone with a papyrus inset and a winged sun. `rail`: the frame's rail width in UI px.
   * `dark`: the inset stained to dark oiled leather (a case for glowing pieces laid over it); `stain`: the inset
   * dyed by an rgb multiplier instead; `lapis`: the inset enamelled night lapis (the palette's lapis, the papyrus
   * grain and its burnt edge kept), for light words on the gods' plates.
   */
  frame(kind: FrameKind, w: number, h: number, k: number, o: { title?: string; rail?: number; gilt?: boolean; dark?: boolean; stain?: [number, number, number]; lapis?: boolean } = {}) {
    w = Math.round(w);
    h = Math.round(h);
    return bake(`f:${kind}:${o.title ?? ''}:${o.rail ?? ''}:${o.gilt ? 1 : 0}:${o.dark ? 1 : 0}:${o.stain ?? ''}:${o.lapis ? 1 : 0}`, w, h, k, (K) => {
      const M = K.meta[kind];
      const rail = o.rail ?? (kind === 'wood' ? 6 : 7);
      // a small panel shrinks the frame until its corners fit
      const ppu = Math.min(rail / M.R, w / (2 * M.C + 0.03), h / (2 * M.C + 0.03));
      const f = K.frame(kind, w / ppu, h / ppu);
      if (o.title) f.setTitle(o.title);
      const W = f.w, H = f.h;
      const R = M.R;
      // gilt: the carved stone leafed in gold (its inset stays pale for dark words)
      const mats: THREE.Material[] = [];
      if (o.gilt) {
        const cl = new Map<THREE.Material, THREE.MeshStandardMaterial>();
        f.group.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh || m.userData.fill) return;
          const src = m.material as THREE.MeshStandardMaterial;
          let n = cl.get(src);
          if (!n) {
            n = src.clone();
            n.color.setRGB(1.42, 1.1, 0.5);
            n.metalness = 0.55;
            n.roughness = 0.34;
            cl.set(src, n);
            mats.push(n);
          }
          m.material = n;
        });
      }
      if (o.lapis) {
        const cl = new Map<THREE.Material, THREE.MeshStandardMaterial>();
        f.group.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh || !m.userData.fill) return;
          const src = m.material as THREE.MeshStandardMaterial;
          let n = cl.get(src);
          if (!n) {
            n = src.clone();
            n.roughness = 0.5;
            n.metalness = 0.05;
            patchLapis(n);
            cl.set(src, n);
            mats.push(n);
          }
          m.material = n;
        });
      } else if (o.dark || o.stain) {
        const st = o.stain ?? [0.22, 0.15, 0.11];
        const cl = new Map<THREE.Material, THREE.MeshStandardMaterial>();
        f.group.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh || !m.userData.fill) return;
          const src = m.material as THREE.MeshStandardMaterial;
          let n = cl.get(src);
          if (!n) {
            n = src.clone();
            n.color.multiply(new THREE.Color(st[0], st[1], st[2]));
            n.roughness = 0.62;
            cl.set(src, n);
            mats.push(n);
          }
          m.material = n;
        });
      }
      return { obj: f.group, rect: [-W / 2, -H / 2, W / 2, H / 2], inner: [-W / 2 + R, -H / 2 + R, W / 2 - R, H / 2 - R], dispose: () => (f.dispose(), mats.forEach((m) => m.dispose())) };
    });
  },

  /**
   * A 3-slice strip w x h UI px (its ends included): `plq` a walnut plaque with gilt beads and volutes, `rib` the
   * red silk ribbon with its swallowtails (`tint` dyes the silk), `tip` a torn paper slip (`tack`: its brass tack),
   * `cart` the run HUD notes' slim lapis cartouche tab (gilt ropes, obelisk tips).
   */
  strip(kind: 'plq' | 'rib' | 'tip' | 'cart', w: number, h: number, k: number, o: { tint?: number; tack?: boolean } = {}) {
    w = Math.round(w);
    h = Math.round(h);
    return bake(`s:${kind}:${o.tint ?? ''}:${o.tack ? 1 : 0}`, w, h, k, (K) => {
      const M = K.meta[kind];
      const ppu = h / M.H;
      const end = STRIP_END[kind];
      const L = Math.max(M.S * 0.5, w / ppu - 2 * end);
      const s = K.strip(kind, L);
      const g = new THREE.Group();
      g.add(s.group);
      const mats: THREE.Material[] = [];
      if (o.tint !== undefined) {
        const cl = new Map<THREE.Material, THREE.MeshStandardMaterial>();
        g.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh) return;
          const src = m.material as THREE.MeshStandardMaterial;
          let n = cl.get(src);
          if (!n) {
            n = src.clone();
            patchCloth(n, o.tint!);
            cl.set(src, n);
            mats.push(n);
          }
          m.material = n;
        });
      }
      if (o.tack && K.has('tip_tack')) {
        const t = K.piece('tip_tack');
        t.position.set(-L / 2 + 0.02, M.H * 0.18, 0.004);
        g.add(t);
      }
      const W = L + 2 * end;
      const pad = kind === 'rib' ? 0.05 : kind === 'plq' ? 0.03 : 0.02;
      return { obj: g, rect: [-W / 2, -M.H / 2, W / 2, M.H / 2], inner: [-L / 2 + pad, -M.H / 2, L / 2 - pad, M.H / 2], dispose: () => freeAll(g, mats) };
    });
  },

  /** a round piece d UI px across: the icon medallion (rope rim, studs, enamel well) or the reeded coin rim */
  medal(kind: 'medallion' | 'coin', d: number, k: number) {
    d = Math.round(d);
    return bake(`m:${kind}`, d, d, k, (K) => {
      const r = kind === 'medallion' ? K.meta.medallion.r : K.meta.coin.r;
      const well = kind === 'medallion' ? K.meta.medallion.well : K.meta.coin.inner;
      const p = kind === 'medallion' ? K.medallion() : K.coinRim();
      return { obj: p, rect: [-r, -r, r, r], inner: [-well, -well, well, well] };
    });
  },

  /**
   * Any one kit piece photographed whole (the loading track's scarab, the QTE's rope ring, an empty page's
   * ornament): its bounds fit into w x h UI px (centred, true to its aspect), turned by `roll` in its plane;
   * `rect` (kit metres) frames it explicitly instead, so overlays bake in register with the piece under them.
   * Null while the kit loads, when the kit has no such piece, or when this frame's bakes are spent.
   */
  piece(name: string, w: number, h: number, k: number, o: { roll?: number; ink?: boolean; shadow?: boolean; rect?: Rect } = {}) {
    const K0 = kit();
    if (!K0 || K0.fallback || !K0.has(name)) return null;
    w = Math.round(w);
    h = Math.round(h);
    const roll = o.roll ?? 0;
    return bake(`p:${name}:${roll.toFixed(3)}:${o.ink ?? 1}:${o.shadow ?? 1}:${o.rect ?? ''}`, w, h, k, (K) => {
      const g = new THREE.Group();
      const pc = K.piece(name);
      pc.rotation.z = roll;
      g.add(pc);
      g.updateMatrixWorld(true);
      // rect: frame several pieces alike (an overlay and the piece it lies on), in kit metres
      if (o.rect) return { obj: g, rect: o.rect };
      const b = new THREE.Box3().setFromObject(g);
      const cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2;
      let hw = (b.max.x - b.min.x) / 2, hh = (b.max.y - b.min.y) / 2;
      if (hw / hh > w / h) hh = (hw * h) / w;
      else hw = (hh * w) / h;
      return { obj: g, rect: [cx - hw, cy - hh, cx + hw, cy + hh] };
    }, { ink: o.ink, shadow: o.shadow });
  },

  /** the kit's gilt divider (a lotus boss between reeded gilt rods), w UI px long */
  rule(w: number, k: number) {
    const K0 = kit();
    if (!K0 || K0.fallback) return null;
    w = Math.round(w);
    const len = 0.6;
    const probe = K0.divider('gilt', len);
    const pb = new THREE.Box3().setFromObject(probe);
    const h = Math.max(4, Math.round((w * (pb.max.y - pb.min.y)) / (pb.max.x - pb.min.x)));
    return bake('rule', w, h, k, (K) => {
      const d = K.divider('gilt', len);
      const b = new THREE.Box3().setFromObject(d);
      return { obj: d, rect: [b.min.x, b.min.y, b.max.x, b.max.y] };
    });
  },

  /**
   * The DONE stamp's print, h UI px tall: the kit's rubber stamp (stamp_done) photographed face on, its raised
   * face taken as the ink (no contour, no shadow), then inked in red with the rubber's uneven pressure: grain
   * knocked out of it, heavier where the face stood highest. Cached; null until the kit and its bake are in.
   */
  stamp(h: number, k: number, ink = '#b01810') {
    h = Math.round(h);
    const ck = `${h}@${k}:${ink}`;
    const hit = stampPrints.get(ck);
    if (hit) return hit;
    const K0 = kit();
    if (!K0 || K0.fallback || !K0.has('stamp_done')) return null;
    const box = new THREE.Box3().setFromObject(K0.piece('stamp_done'));
    const w = Math.round((h * (box.max.x - box.min.x)) / (box.max.y - box.min.y));
    const p = KitBake.piece('stamp_done', w, h, k, { ink: false, shadow: false });
    if (!p) return null;
    const cv = document.createElement('canvas');
    cv.width = p.cv.width;
    cv.height = p.cv.height;
    const c = cv.getContext('2d')!;
    c.drawImage(p.cv, 0, 0);
    const img = c.getImageData(0, 0, cv.width, cv.height);
    const d = img.data;
    const col = new THREE.Color(ink);
    const R = col.r * 255, G = col.g * 255, B = col.b * 255;
    const hs = (x: number, y: number, s: number) => {
      let n = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    // smooth value noise for the rubber's pressure (a few UI px across)
    const vn = (x: number, y: number, f: number, s: number) => {
      const X = x * f, Y = y * f, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = hs(x0, y0, s), b = hs(x0 + 1, y0, s), cc = hs(x0, y0 + 1, s), dd = hs(x0 + 1, y0 + 1, s);
      return a + (b - a) * u + (cc - a) * v + (a - b - cc + dd) * u * v;
    };
    const f1 = 0.18 / k, f2 = 0.55 / k;
    for (let y = 0; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        const a = d[i + 3] / 255;
        if (a <= 0.02) continue;
        // the lit face (high) prints darker than the bevels' flanks
        const lum = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
        const press = 0.55 * vn(x, y, f1, 3) + 0.3 * vn(x, y, f2, 7) + 0.15 * hs(x, y, 11);
        let ia = a * Math.min(1, 0.45 + lum * 0.9);
        if (press < 0.24) ia *= 0.05;
        else if (press < 0.34) ia *= 0.55;
        const dk = 0.82 + 0.18 * hs(x >> 1, y >> 1, 5);
        d[i] = R * dk;
        d[i + 1] = G * dk;
        d[i + 2] = B * dk;
        d[i + 3] = Math.round(255 * Math.min(1, ia));
      }
    c.putImageData(img, 0, 0);
    const out: KitPanel = { ...p, cv };
    stampPrints.set(ck, out);
    return out;
  },

  /** the hero tarot frame, w x h UI px (h = w / 0.62 keeps it true); inner: its art window */
  tarot(w: number, h: number, k: number) {
    w = Math.round(w);
    h = Math.round(h);
    return bake('t', w, h, k, (K) => {
      const T = K.meta.tarot;
      const g = new THREE.Group();
      const f = K.piece('tarot_frame');
      f.scale.set(w / h / (T.W / T.H), 1, 1);
      g.add(f);
      const sx = f.scale.x;
      const win = T.window;
      return { obj: g, rect: [(-T.W / 2) * sx, -T.H / 2, (T.W / 2) * sx, T.H / 2], inner: [win[0] * sx, win[1], win[2] * sx, win[3]] };
    });
  },

  /**
   * A plank button h UI px tall in one of its carved states, its label in 3D Alagard type; `w` fixes its length
   * (else it fits the label). `glint` 0..1 sweeps the light band across it (a hover's glint, a frame at a time).
   * `tint` stains the plank (Thoth's lapis paint), `dim` darkens a locked or secondary one.
   */
  button(label: string, h: number, k: number, st: BtnState, o: { w?: number; style?: InkStyle; glint?: number; arrow?: -1 | 0 | 1; tint?: number; dim?: number } = {}) {
    h = Math.round(h);
    let wOut = 0;
    const key = `b:${label}:${st}:${o.style ?? ''}:${o.arrow ?? 0}:${o.glint === undefined ? '' : Math.round(o.glint * 8)}:${o.w ?? ''}:${o.tint ?? ''}:${o.dim ?? ''}`;
    // its width follows its label: measure once (metres from the kit) before the cache lookup
    const K = kit();
    if (!K) return null;
    const B = K.meta.btn;
    const ppu = h / B.H;
    const len = measure(`b:${label}:${o.style ?? ''}:${o.arrow ?? 0}:${o.w ?? ''}:${h}`, () => {
      const probe = K.button(label, { width: o.w ? o.w / ppu - B.cap * 2 : undefined, style: o.style, arrow: o.arrow ?? 0 });
      const L = probe.length;
      probe.dispose();
      return L;
    });
    wOut = Math.round(len * ppu);
    return bake(key, wOut, h, k, (K2) => {
      const b = K2.button(label, { width: o.w ? o.w / ppu - B.cap * 2 : undefined, style: o.style, arrow: o.arrow ?? 0 });
      b.proxy.visible = false;
      if (o.tint !== undefined) b.tint(o.tint);
      if (o.dim !== undefined) b.dim(o.dim);
      b.setHover(st === 'idle' ? 0 : 1);
      b.setPress(st === 'press' ? 1 : 0);
      b.update(0);
      if (st === 'hover') {
        // the ember edges at their steady glow, and the glint band where asked
        b.update(0.5);
        const L = b.length;
        const sw = o.glint ?? -1;
        (b as unknown as { glintU: { uGlint: { value: THREE.Vector4 } } }).glintU.uGlint.value.set(sw < 0 ? -99 : -0.3 + sw * (L + 0.6), 0.07, sw < 0 ? 0 : Math.sin(sw * Math.PI) * 1.6, 0.22);
      }
      if (st === 'press') b.body.position.z = -0.012;
      const L = b.length;
      const x0 = (o.arrow ?? 0) === 0 ? -L / 2 : (o.arrow ?? 0) > 0 ? 0 : -L;
      return { obj: b.group, rect: [x0, -B.H / 2, x0 + L, B.H / 2], dispose: () => b.dispose() };
    });
  },

  /**
   * A carved key cap h UI px tall (UiKit key_l / key_m: an ivory cap set in a worn brass bezel, its face dished),
   * its label cut into the face in 3D Alagard ink; at least square, longer for a long label. `lit` warms it
   * (the key the moment waits on, a hovered row): the bone glows a little, the label turns red. Null while the
   * kit loads, for a label the kit has no letters for, or when this frame's bakes are spent.
   */
  key(label: string, h: number, k: number, lit = false) {
    h = Math.round(h);
    const K = kit();
    if (!K || K.fallback || !K.has('key_l')) return null;
    for (const ch of label) if (ch !== ' ' && !K.glyph(ch).node) return null;
    const M = K.meta.key ?? { H: 0.14, S: 0.1, end: 0.05, Z: 0.035, mids: 2 };
    const ppu = h / M.H;
    const size = M.H * 0.5;
    const tw = measure(`k:${label}`, () => {
      const p = K.text(label, { size: 1, style: 'ink' });
      const v = p.width;
      p.dispose();
      return v;
    }) * size;
    const mid = Math.max(M.H - 2 * M.end + 0.035, tw + 0.026);
    const L = mid + 2 * M.end;
    return bake(`k:${label}:${lit ? 1 : 0}`, Math.round(L * ppu), h, k, (K2) => {
      const g = new THREE.Group();
      const n = Math.max(1, Math.round(mid / M.S));
      const sk = mid / (n * M.S);
      const l = K2.piece('key_l');
      l.position.set(-mid / 2, M.H / 2, 0);
      g.add(l);
      for (let i = 0; i < n; i++) {
        const p = K2.piece(`key_m_${i % M.mids}`);
        p.position.set(-mid / 2 + i * M.S * sk, M.H / 2, 0);
        p.scale.x = sk;
        g.add(p);
      }
      const r = K2.piece('key_l');
      r.position.set(mid / 2, M.H / 2, 0);
      r.scale.x = -1;
      g.add(r);
      const mats: THREE.Material[] = [];
      if (lit) {
        const cl = new Map<THREE.Material, THREE.MeshStandardMaterial>();
        g.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh) return;
          const src = m.material as THREE.MeshStandardMaterial;
          let nm = cl.get(src);
          if (!nm) {
            nm = src.clone();
            nm.emissiveMap = null;
            nm.emissive.setRGB(1.0, 0.62, 0.3);
            nm.emissiveIntensity = 0.16;
            cl.set(src, nm);
            mats.push(nm);
          }
          m.material = nm;
        });
      }
      const t = K2.text(label, { size, style: lit ? 'blood' : 'ink', outline: false, depth: 0.6 });
      t.group.position.set(0, -size * 0.04, M.Z - 0.0015);
      g.add(t.group);
      return { obj: g, rect: [-L / 2, -M.H / 2, L / 2, M.H / 2], dispose: () => (t.dispose(), freeAll(g, mats)) };
    }, { pad: 1 });
  },

  /** a line of 3D kit type (gilt, cream, ink...) h UI px tall (its cap height), for titles over a 2D layer */
  text(str: string, h: number, k: number, style: InkStyle = 'gilt', outline = true) {
    h = Math.round(h);
    const K = kit();
    if (!K) return null;
    const tw = measure(`x:${str}`, () => {
      const probe = K.text(str, { size: 1, style });
      const v = probe.width;
      probe.dispose();
      return v;
    });
    const w = Math.max(2, Math.round(tw * h));
    return bake(`x:${str}:${style}:${outline ? 1 : 0}`, w, h, k, (K2) => {
      const t = K2.text(str, { size: 1, style, outline });
      return { obj: t.group, rect: [-t.width / 2, -0.5, t.width / 2, 0.5], dispose: () => t.dispose() };
    }, { shadow: true, ink: !outline, pad: 2 });
  },

  /** the parchment (wood) or papyrus (stone) inset alone, burnt at its edge */
  sheet(kind: FrameKind, w: number, h: number, k: number) {
    w = Math.round(w);
    h = Math.round(h);
    return bake(`p:${kind}`, w, h, k, (K) => {
      const ppu = 220;
      const m = K.inset(kind, w / ppu, h / ppu);
      return { obj: m, rect: [-w / ppu / 2, -h / ppu / 2, w / ppu / 2, h / ppu / 2], dispose: () => m.geometry.dispose() };
    }, { ink: true });
  },

  /**
   * A lapis cartouche button h UI px tall (the gods' and the Duat's places: the kit's cart tab, gilt ropes and
   * stepped obelisk tips), its label in 3D gilt type laid on the lapis; `w` fixes its length (else it fits the
   * label). Hover lights the letters, warms the lapis and sweeps the glint (`glint` 0..1); press sinks the
   * letters; `dim` darkens a secondary or locked one.
   */
  cartButton(label: string, h: number, k: number, st: BtnState, o: { w?: number; style?: InkStyle; glint?: number; dim?: number } = {}) {
    h = Math.round(h);
    const K = kit();
    if (!K || K.fallback || !K.has('cart_l')) return null;
    const M = K.meta.cart;
    const ppu = h / M.H;
    const end = STRIP_END.cart;
    const cap = M.H * 0.4;
    const style = o.style ?? 'gilt';
    const tw = measure(`x:${label}`, () => {
      const probe = K.text(label, { size: 1, style });
      const v = probe.width;
      probe.dispose();
      return v;
    });
    const L = o.w ? Math.max(M.S * 0.5, o.w / ppu - 2 * end) : Math.max(M.S * 0.5, tw * cap + M.H * 0.55);
    const w = Math.round((L + 2 * end) * ppu);
    const gl = o.glint === undefined ? -1 : Math.round(o.glint * 8);
    return bake(`cb:${label}:${st}:${style}:${gl}:${o.dim ?? ''}:${o.w ?? ''}`, w, h, k, (K2) => {
      const g = new THREE.Group();
      const s = K2.strip('cart', L);
      g.add(s.group);
      const U = { uGlintM: { value: new THREE.Matrix4() }, uGlint: { value: new THREE.Vector4(-99, 0.06, 0, 0.3) }, uGlintCol: { value: new THREE.Color(1.0, 0.86, 0.55) } };
      const lift = (o.dim ?? 1) * (st === 'hover' ? 1.14 : st === 'press' ? 0.86 : 1);
      const mats: THREE.Material[] = [];
      const cl = new Map<THREE.Material, THREE.MeshStandardMaterial>();
      g.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        const src = m.material as THREE.MeshStandardMaterial;
        let n = cl.get(src);
        if (!n) {
          n = src.clone();
          n.color.multiplyScalar(lift);
          patchGlint(n, U);
          cl.set(src, n);
          mats.push(n);
        }
        m.material = n;
      });
      if (st === 'hover' && gl >= 0) {
        const sw = gl / 8;
        U.uGlint.value.set(-L / 2 - 0.15 + sw * (L + 0.3), 0.06, Math.sin(sw * Math.PI) * 1.5, 0.3);
      }
      const t = K2.text(label, { size: cap, style, own: true, outline: true });
      t.highlight(st === 'idle' ? 0 : 1);
      t.group.position.set(0, st === 'press' ? -0.002 : 0, st === 'press' ? 0.008 : 0.012);
      g.add(t.group);
      const W = L + 2 * end;
      return { obj: g, rect: [-W / 2, -M.H / 2, W / 2, M.H / 2], dispose: () => (t.dispose(), freeAll(g, mats)) };
    });
  },

  /** a bake waited for a later frame just now (a screen still filling in: hold its loading veil a moment) */
  busy() {
    return deferred >= (eng()?.frame ?? 0) - 1;
  },

  /** drop every bake (a new kit, a UI scale change) */
  clear() {
    cache.clear();
  },
};

/** the glint patch, for 3D kit pieces outside a button (re-exported for the HUD's cards) */
export { patchGlint };
