// UI KIT: the game's UI pieces, modelled in Blender (tools/blender/ui_kit.py -> models/ui/ui_kit.glb) and
// read here by their node names. Everything is in kit metres (x right, y up, the face toward +z).
//
//   const kit = await UiKit.load();            // once; never rejects (a carved stand-in kit if the glb fails)
//   kit.frame('wood', 1.6, 1.0).setTitle('LEDGER')   // 9-slice: corners never stretch, edges tile, the inset
//                                              // rescales with a burnt edge; wood wears a brass title plate,
//                                              // stone a winged-sun crest
//   kit.button('NEW RUN', { arrow: 1 })        // a plank: idle / hover (glint, ember edges) / pressed, a 3D
//                                              // Alagard label in a carved letter bed, inked round its edge
//   kit.text('THE NILE', { size: 0.08, style: 'gilt' })
//   kit.strip('rib', 0.8)  kit.strip('plq', 0.6)  kit.strip('tip', 0.5)  kit.divider('gilt', 0.75)
//   kit.tarot()  kit.medallion()  kit.coinRim()  kit.slider(0.6)  kit.toggle()  kit.logo()
//   kit.piece('key_l') / 'key_m_0'             // the carved key cap (ivory in a brass bezel; KitBake.key sets it)
//   kit.piece('card_back')                     // the tarot back's winged scarab, lotus fans, stars (KitCard)
//   new UiStage({ mode: 'ortho', pxPerUnit: 400 })   // a lit overlay scene for the kit (HUD, pause, results)
//
// Pixel-art textures stay crisp (NearestFilter up close, nearest-mip-linear far away). Metal pieces reflect a
// small built-in studio environment, so gold reads as gold in any scene. Glints are a shader band swept across
// a piece in its own frame (KitGlint), masked by metalness, so gilt and brass catch it and wood barely does.
import * as THREE from 'three';
import { text3dCanvas } from '../Text3D';
import { PAL, RAMP, TYPE_COL, UI_LIGHT } from './Palette';

export const UI_KIT_URL = 'models/ui/ui_kit.glb';

export type FrameKind = 'wood' | 'stone';
export type BtnState = 'idle' | 'hover' | 'press';
export type StripKind = 'rib' | 'plq' | 'sld' | 'tip' | 'cart';
export type InkStyle = 'gilt' | 'ink' | 'cream' | 'blood' | 'ember' | 'river' | 'jade' | 'bone';

interface FrameMeta {
  C: number;
  R: number;
  S: number;
  inset: number;
  fz: number;
  edges: number;
  fill: string;
  tile: number;
  /** edges carved per side (bottom, left, right variants: `<pre>_edge_<b|l|r>_<i>`) */
  sides?: boolean;
  /** the wood frame's brass title plate: w, h, centre below the top edge, its face z */
  title?: number[];
  /** the stone frame's winged sun: w, h */
  crest?: number[];
  /** the inset's burnt edge colour (a multiplier) */
  burn?: number[];
}
interface StripMeta { H: number; S: number; mids: number; [k: string]: number }
export interface KitMeta {
  D: number;
  wood: FrameMeta;
  stone: FrameMeta;
  btn: { H: number; Z: number; S: number; cap: number; tip: number; ch: number; mids: number; bed?: number[] };
  rib: StripMeta;
  plq: StripMeta;
  sld: StripMeta & { rodY: number; rodZ: number };
  tip: StripMeta;
  /** the run HUD notes' lapis cartouche tab (ui_kit.py CART) */
  cart: StripMeta;
  div: { S: number; mids: number };
  /** window: the art rectangle inside the border (x0, y0, x1, y1; the nameplate and the arch's spandrels lie over it);
   *  arch: half width, spring height, apex height; name / num: x, y, w, h, z of the label slots */
  tarot: { W: number; H: number; window: number[]; name: number[]; num: number[]; arch?: number[] };
  medallion: { r: number; well: number; z: number };
  coin: { r: number; inner: number };
  toggle: { r: number; step: number; loaded: number[] };
  glyph: { cap: number; base: number; space: number; depth: number; outline?: number };
  logo: { w: number; h: number };
  /** the carved key cap (3-slice: key_l, key_m_0..): height, segment, end length, face z */
  key?: { H: number; S: number; end: number; Z: number; mids: number };
}

/** the kit's numbers when the glb is not there (the same as ui_kit.py writes) */
const DEFAULT_META: KitMeta = {
  D: 256,
  wood: { C: 0.2, R: 0.1, S: 0.25, inset: 0.09, fz: 0.012, edges: 3, fill: 'pw_fill', tile: 1.5, title: [0.34, 0.07, -0.05, 0.062], burn: [0.6, 0.4, 0.24] },
  stone: { C: 0.2, R: 0.12, S: 0.25, inset: 0.11, fz: 0.012, edges: 3, fill: 'ps_fill', tile: 1.5, sides: true, crest: [0.6, 0.16], burn: [0.7, 0.52, 0.32] },
  btn: { H: 0.2, Z: 0.05, S: 0.2, cap: 0.07, tip: 0.11, ch: 0.012, mids: 2, bed: [0.044, 0.156, 0.006] },
  rib: { H: 0.16, S: 0.25, mids: 2 },
  plq: { H: 0.14, S: 0.2, mids: 2 },
  sld: { H: 0.07, S: 0.2, mids: 2, rodY: -0.035, rodZ: 0.018 },
  tip: { H: 0.14, S: 0.2, mids: 2 },
  cart: { H: 0.12, S: 0.2, mids: 2 },
  div: { S: 0.25, mids: 2 },
  tarot: {
    W: 0.62,
    H: 1.0,
    window: [-0.246, -0.436, 0.246, 0.436],
    arch: [0.246, 0.354, 0.43],
    name: [0, -0.428, 0.3, 0.045, 0.0315],
    num: [0, 0.458, 0.046, 0.026, 0.04],
  },
  medallion: { r: 0.12, well: 0.078, z: 0.012 },
  coin: { r: 0.1, inner: 0.08 },
  toggle: { r: 0.07, step: 60, loaded: [0, 2, 4] },
  glyph: { cap: 0.733, base: 0, space: 0.33, depth: 0.112, outline: 0.04 },
  logo: { w: 3.4, h: 0.8 },
  key: { H: 0.14, S: 0.1, end: 0.05, Z: 0.035, mids: 2 },
};

/** the label inks: paint on wood, or gilt (the kit's own gold leaf) */
const INKS: Record<Exclude<InkStyle, 'gilt'>, { c: number; r: number; m: number; e: number }> = {
  ink: { c: PAL.sepia, r: 0.7, m: 0, e: 0x5a2a10 },
  cream: { c: 0xfff0d0, r: 0.55, m: 0, e: 0xffd08a },
  blood: { c: RAMP.blood[3], r: 0.45, m: 0, e: RAMP.blood[5] },
  ember: { c: 0xff8a3a, r: 0.45, m: 0, e: 0xffb060 },
  river: { c: RAMP.soul[2], r: 0.4, m: 0.2, e: RAMP.soul[4] },
  jade: { c: RAMP.turquoise[3], r: 0.4, m: 0.1, e: RAMP.turquoise[5] },
  bone: { c: RAMP.bone[4], r: 0.6, m: 0, e: 0xffe8b0 },
};

// ======================================================================= the glint (a swept light band)
export interface GlintU {
  uGlintM: { value: THREE.Matrix4 };
  /** x: band position (frame units, along x + 0.55 y), y: half width, z: strength, w: how much non-metal catches it */
  uGlint: { value: THREE.Vector4 };
  uGlintCol: { value: THREE.Color };
}

/** give a standard material a glint band; the caller sets uGlintM to the inverse of its frame's world matrix */
export function patchGlint(m: THREE.MeshStandardMaterial, u?: GlintU): GlintU {
  const U: GlintU = u ?? {
    uGlintM: { value: new THREE.Matrix4() },
    uGlint: { value: new THREE.Vector4(-99, 0.09, 0, 0.18) },
    uGlintCol: { value: new THREE.Color(1.0, 0.82, 0.5) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vGlW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlW;\nuniform mat4 uGlintM;\nuniform vec4 uGlint;\nuniform vec3 uGlintCol;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  {
    vec3 gp = (uGlintM * vec4(vGlW, 1.0)).xyz;
    float gd = (gp.x + gp.y * 0.55 - uGlint.x) / max(uGlint.y, 1e-4);
    float band = exp(-gd * gd) + 0.35 * exp(-(gd + 2.6) * (gd + 2.6));
    totalEmissiveRadiance += uGlintCol * band * uGlint.z * mix(uGlint.w, 1.0, metalnessFactor);
  }`
      );
  };
  m.customProgramCacheKey = () => 'uikit-glint';
  m.needsUpdate = true;
  return U;
}

/** a studio light for metal to reflect: a warm key high left, a cool fill right, a dark floor */
function studioEnv(): THREE.Texture {
  const W = 64, H = 32;
  const d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const v = 1 - j / (H - 1); // 1 at the zenith
      const az = (i / W) * Math.PI * 2;
      let r = 0.16 + v * 0.5, g = 0.12 + v * 0.42, b = 0.1 + v * 0.34;
      if (v < 0.5) {
        const k = Math.pow((0.5 - v) / 0.5, 0.7);
        r = r * (1 - k) + 0.09 * k;
        g = g * (1 - k) + 0.06 * k;
        b = b * (1 - k) + 0.045 * k;
      }
      const key = Math.exp(-((az - 2.2) ** 2) / 0.35 - ((v - 0.78) ** 2) / 0.02);
      const fill = Math.exp(-((az - 5.0) ** 2) / 0.6 - ((v - 0.6) ** 2) / 0.03);
      const rim = Math.exp(-((v - 0.52) ** 2) / 0.002) * 0.4;
      r += key * 1.4 + fill * 0.25 + rim * 0.9;
      g += key * 1.2 + fill * 0.34 + rim * 0.7;
      b += key * 0.95 + fill * 0.48 + rim * 0.5;
      const k4 = (j * W + i) * 4;
      d[k4] = Math.min(255, r * 200);
      d[k4 + 1] = Math.min(255, g * 200);
      d[k4 + 2] = Math.min(255, b * 200);
      d[k4 + 3] = 255;
    }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

type Mat = THREE.MeshStandardMaterial;
const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh === true;
const mats = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]) as Mat[];

/** swap every material under `root` for a (cached per source) clone; returns the clones */
function cloneMaterials(root: THREE.Object3D, fn?: (c: Mat, src: Mat) => void) {
  const map = new Map<THREE.Material, Mat>();
  root.traverse((o) => {
    if (!isMesh(o)) return;
    const next = mats(o).map((m) => {
      let c = map.get(m);
      if (!c) {
        c = m.clone();
        fn?.(c, m);
        map.set(m, c);
      }
      return c;
    });
    o.material = Array.isArray(o.material) ? next : next[0];
  });
  return [...map.values()];
}

// ======================================================================= the kit
export class UiKit {
  private static pending: Promise<UiKit> | null = null;
  private static loaded: UiKit | null = null;
  /** the kit, once loaded (null before) */
  static peek() {
    return UiKit.loaded;
  }
  /** load the glb once (later calls share the promise); a failed load gives the stand-in kit */
  static load(url = UI_KIT_URL): Promise<UiKit> {
    if (!UiKit.pending)
      UiKit.pending = (async () => {
        const t0 = performance.now();
        let kit: UiKit;
        try {
          const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
          const gltf = await new GLTFLoader().loadAsync(url);
          kit = UiKit.fromScene(gltf.scene);
        } catch (e) {
          console.warn('[uikit] glb failed, using the stand-in kit', e);
          kit = new UiKit(new Map(), DEFAULT_META, true);
        }
        kit.loadMs = Math.round(performance.now() - t0);
        UiKit.loaded = kit;
        return kit;
      })();
    return UiKit.pending;
  }

  private static fromScene(scene: THREE.Object3D) {
    const nodes = new Map<string, THREE.Object3D>();
    const maps = new Set<THREE.Texture>();
    let meta = DEFAULT_META;
    for (const o of [...scene.children]) {
      if (o.name === 'kit_meta') {
        try {
          meta = { ...DEFAULT_META, ...JSON.parse(String(o.userData.kit)) };
        } catch {
          /* keep the defaults */
        }
        continue;
      }
      nodes.set(o.name, o);
      o.traverse((c) => {
        if (!isMesh(c)) return;
        for (const m of mats(c)) for (const t of [m.map, m.roughnessMap, m.metalnessMap, m.emissiveMap]) if (t) maps.add(t);
      });
    }
    if (!nodes.has('btn_idle_m_0')) throw new Error('ui kit glb has no button pieces');
    for (const t of maps) {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    return new UiKit(nodes, meta, false);
  }

  readonly env = studioEnv();
  /** ms the glb took to fetch and parse */
  loadMs = 0;
  private inkMats = new Map<string, Mat>();

  private constructor(
    private nodes: Map<string, THREE.Object3D>,
    readonly meta: KitMeta,
    /** true when the glb did not load (pieces are carved stand-ins, type is painted) */
    readonly fallback: boolean
  ) {
    const seen = new Set<THREE.Material>();
    for (const n of nodes.values())
      n.traverse((o) => {
        if (!isMesh(o)) return;
        o.castShadow = o.receiveShadow = true;
        for (const m of mats(o)) {
          if (seen.has(m)) continue;
          seen.add(m);
          m.envMap = this.env;
          m.envMapIntensity = 1.1;
          // the insets tile
          if (m.map && (o.name.endsWith('_fill') || o.parent?.name.endsWith('_fill'))) {
            m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
            m.map.needsUpdate = true;
          }
        }
      });
  }

  has(name: string) {
    return this.nodes.has(name) || (this.fallback && standIn(name, this.meta) !== null);
  }

  /** a clone of a named piece (shares geometry and materials) */
  piece(name: string): THREE.Object3D {
    const src = this.nodes.get(name);
    if (src) {
      const c = src.clone(true);
      c.position.set(0, 0, 0);
      c.rotation.set(0, 0, 0);
      c.scale.set(1, 1, 1);
      return c;
    }
    let s = this.fallback ? standIn(name, this.meta) : null;
    if (!s) {
      console.warn('[uikit] no piece', name);
      s = new THREE.Group();
    }
    s.traverse((o) => {
      if (isMesh(o)) for (const m of mats(o)) m.envMap = this.env;
    });
    this.nodes.set(name, s);
    return this.piece(name);
  }

  // ---------------------------------------------------------------- builders
  frame(kind: FrameKind, w: number, h: number) {
    return new KitFrame(this, kind, w, h);
  }
  strip(kind: StripKind, w: number) {
    return new KitStrip(this, kind, w);
  }
  button(label: string, o: ButtonOpts = {}) {
    return new KitButton(this, label, o);
  }
  text(str: string, o: TextOpts = {}) {
    return new KitText(this, str, o);
  }
  divider(kind: 'gilt' | 'rope', len: number) {
    const g = new THREE.Group();
    const S = this.meta.div.S;
    const mid = kind === 'gilt' ? 0.12 : 0;
    const n = Math.max(1, Math.round((len - mid) / S));
    const k = (len - mid) / (n * S);
    let x = -len / 2;
    for (let i = 0; i < n; i++) {
      if (mid && i === Math.floor(n / 2)) {
        const m = this.piece('div_gilt_mid');
        m.position.set(x + mid / 2, -0.008 + 0.008, 0.004);
        g.add(m);
        x += mid;
      }
      const p = this.piece(`div_${kind}_m_${i % this.meta.div.mids}`);
      p.position.set(x, -0.008, 0);
      p.scale.x = k;
      g.add(p);
      x += S * k;
    }
    if (mid && n === 1) {
      const m = this.piece('div_gilt_mid');
      m.position.set(0, 0, 0.004);
      g.add(m);
    }
    for (const s of [-1, 1]) {
      const e = this.piece(`div_${kind}_end`);
      e.position.set((s * len) / 2, 0, 0);
      e.scale.x = -s;
      g.add(e);
    }
    return g;
  }
  tarot() {
    return new KitTarot(this);
  }
  /** a frame's inset alone at its size, centred, its edge burnt (parchment for wood, papyrus for stone): the
   *  sheet a card's words or a slip's figures sit on */
  inset(kind: FrameKind, w: number, h: number): THREE.Mesh {
    const M = this.meta[kind];
    const src = this.fallback ? null : firstMat(this.piece(M.fill));
    const mat = src ? this.fillMaterial(kind, src) : new THREE.MeshStandardMaterial({ color: kind === 'wood' ? 0xf2e2c0 : 0xe8d2a0, roughness: 0.9 });
    const mesh = new THREE.Mesh(burnFill(w, h, M.tile, 0, M.burn ?? [0.6, 0.4, 0.24]), mat);
    mesh.receiveShadow = true;
    mesh.userData.ownGeo = true;
    return mesh;
  }
  medallion() {
    return this.piece('medallion');
  }
  coinRim() {
    return this.piece('coin_rim');
  }
  slider(len: number) {
    return new KitSlider(this, len);
  }
  toggle() {
    return new KitToggle(this);
  }
  logo() {
    return new KitLogo(this);
  }

  /** a shared label material per ink (gilt: the kit's own gold) */
  inkMaterial(style: InkStyle): Mat {
    let m = this.inkMats.get(style);
    if (m) return m;
    if (style === 'gilt') {
      const src = this.nodes.get('gl_65');
      const base = src && isMesh(src) ? (mats(src)[0] as Mat) : null;
      m = base ? base.clone() : new THREE.MeshStandardMaterial({ color: 0xf4c84a, metalness: 1, roughness: 0.25 });
      // the atlas's emissive map is black under the glyphs: drop it so the letters can light up
      m.emissiveMap = null;
      m.emissive.setRGB(0, 0, 0);
      m.envMap = this.env;
      m.envMapIntensity = 1.9;
    } else {
      const s = INKS[style];
      m = new THREE.MeshStandardMaterial({ color: s.c, roughness: s.r, metalness: s.m, envMap: this.env, envMapIntensity: 0.7 });
    }
    this.inkMats.set(style, m);
    return m;
  }

  /** the letters' ink outline (shared) */
  outlineMaterial(): Mat {
    let m = this.inkMats.get('_outline');
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: 0x140a05, roughness: 0.85, metalness: 0 });
      this.inkMats.set('_outline', m);
    }
    return m;
  }

  /** an inset's material with its burnt edge (vertex colours), shared per frame kind */
  fillMaterial(kind: FrameKind, src: Mat): Mat {
    const key = '_fill_' + kind;
    let m = this.inkMats.get(key);
    if (!m) {
      m = src.clone();
      m.vertexColors = true;
      this.inkMats.set(key, m);
    }
    return m;
  }

  /** glyph metrics: advance (em) of a character, and the glyph's node (null for space or missing) */
  glyph(ch: string): { adv: number; node: string | null } {
    const nm = 'gl_' + ch.charCodeAt(0);
    const n = this.nodes.get(nm);
    if (n) return { adv: Number(n.userData.adv) || 0.5, node: nm };
    return { adv: ch === ' ' ? this.meta.glyph.space : 0.55, node: null };
  }
}

/**
 * Merge every mesh under `root` into one mesh per material, transforms baked in (relative to `root`): a
 * static kit assembly (a frame's corners, edges and inset, a card's front, back and boss) then costs one
 * draw call per material instead of one per piece. Mirrored pieces keep their faces outward. The result's
 * geometries are its own (dispose them with disposeMerged).
 */
export function mergeKit(root: THREE.Object3D): THREE.Group {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<THREE.Material, { geo: THREE.BufferGeometry; m: THREE.Matrix4 }[]>();
  root.traverse((o) => {
    if (!isMesh(o) || Array.isArray(o.material) || o.visible === false) return;
    const mat = o.material as THREE.Material;
    if ((mat as THREE.MeshBasicMaterial).visible === false) return;
    const m = inv.clone().multiply(o.matrixWorld);
    let l = groups.get(mat);
    if (!l) groups.set(mat, (l = []));
    l.push({ geo: o.geometry, m });
  });
  const out = new THREE.Group();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const [mat, list] of groups) {
    const hasCol = list.every((p) => p.geo.getAttribute('color'));
    const hasUv = list.every((p) => p.geo.getAttribute('uv'));
    let nv = 0, ni = 0;
    for (const p of list) {
      nv += p.geo.getAttribute('position').count;
      ni += p.geo.index ? p.geo.index.count : p.geo.getAttribute('position').count;
    }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    const uv = hasUv ? new Float32Array(nv * 2) : null, col = hasCol ? new Float32Array(nv * 3) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const p of list) {
      const P = p.geo.getAttribute('position'), N = p.geo.getAttribute('normal'), U = p.geo.getAttribute('uv'), C = p.geo.getAttribute('color');
      nm.getNormalMatrix(p.m);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(p.m);
        pos.set([v.x, v.y, v.z], (vo + i) * 3);
        if (N) {
          v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
          nor.set([v.x, v.y, v.z], (vo + i) * 3);
        }
        if (uv && U) uv.set([U.getX(i), U.getY(i)], (vo + i) * 2);
        if (col && C) col.set([C.getX(i), C.getY(i), C.getZ(i)], (vo + i) * 3);
      }
      const flip = p.m.determinant() < 0;
      const I = p.geo.index;
      const n = I ? I.count : P.count;
      for (let t = 0; t < n; t += 3) {
        const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2;
        idx[io++] = vo + a;
        idx[io++] = vo + (flip ? c : b);
        idx[io++] = vo + (flip ? b : c);
      }
      vo += P.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.userData.ownGeo = true;
    out.add(mesh);
  }
  return out;
}

/** free the geometries mergeKit made */
export function disposeMerged(g: THREE.Object3D) {
  g.traverse((o) => {
    if (isMesh(o) && o.userData.ownGeo) o.geometry.dispose();
  });
  g.removeFromParent();
}

/**
 * Recolour a kit material's cloth: texels whose red clearly leads (the kit ribbon's red silk) take `hex`
 * at their own lightness; gilt cords, ink and wood keep their colours. One program for every tint.
 */
export function patchCloth(m: THREE.MeshStandardMaterial, hex: number) {
  const u = { uCloth: { value: new THREE.Color(hex) } };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCloth;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
  {
    vec3 cc = diffuseColor.rgb;
    float red = smoothstep(0.08, 0.3, cc.r - max(cc.g, cc.b) * 1.25) * step(cc.g, cc.r * 0.62);
    float lum = dot(cc, vec3(0.5, 0.35, 0.15));
    diffuseColor.rgb = mix(cc, uCloth * lum * 2.6, red);
  }`
    );
  };
  const key = m.customProgramCacheKey?.() ?? '';
  m.customProgramCacheKey = () => key + '|cloth';
  m.needsUpdate = true;
  return u;
}

/** cast / receive shadows on every mesh under a kit object (a scene with a sun wants them) */
export function kitShadows(o: THREE.Object3D, cast = true, receive = true) {
  o.traverse((c) => {
    if (isMesh(c)) {
      c.castShadow = cast;
      c.receiveShadow = receive;
    }
  });
}

// ======================================================================= 9-slice frames
const h1 = (i: number) => {
  const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};

/** grid lines along an inset side: fine near the frame (where the burn is), coarse inside */
function burnAxis(L: number): number[] {
  if (L < 0.2) return Array.from({ length: 10 }, (_, i) => (L * i) / 9);
  const e = [0, 0.004, 0.01, 0.018, 0.03, 0.048, 0.072];
  const n = Math.max(2, Math.ceil((L - 0.144) / 0.05));
  const s = new Set<number>();
  for (const v of e) {
    s.add(+v.toFixed(6));
    s.add(+(L - v).toFixed(6));
  }
  for (let i = 0; i <= n; i++) s.add(+(0.072 + ((L - 0.144) * i) / n).toFixed(6));
  return [...s].sort((a, b) => a - b);
}

/**
 * The inset at its real size (the same as ui_kit.py's burn_fill): a gently cushioned sheet whose UVs keep the
 * texture's density, its vertex colours a soft inner shadow under the frame and an edge burnt brown in a
 * ragged band of fixed width, darker into the corners.
 */
function burnFill(fw: number, fh: number, tile: number, fz: number, burn: number[]) {
  const xs = burnAxis(fw), ys = burnAxis(fh);
  const nx = xs.length, ny = ys.length;
  const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), col = new Float32Array(nx * ny * 3);
  let k = 0;
  for (const y of ys)
    for (const x of xs) {
      const u = (x / fw) * 2 - 1, v = (y / fh) * 2 - 1;
      pos[k * 3] = x - fw / 2;
      pos[k * 3 + 1] = y - fh / 2;
      pos[k * 3 + 2] = fz + 0.0015 * (1 - u ** 4) * (1 - v ** 4);
      uv[k * 2] = x / tile;
      uv[k * 2 + 1] = y / tile;
      const dx = Math.min(x, fw - x), dy = Math.min(y, fh - y);
      const [d, a, sd] = dx < dy ? [dx, y, x < fw / 2 ? 0 : 1] : [dy, x, y < fh / 2 ? 2 : 3];
      const c = a / 0.04, i = Math.floor(c);
      let f = c - i;
      f = f * f * (3 - 2 * f);
      const w = h1(i + sd * 17) * (1 - f) + h1(i + 1 + sd * 17) * f;
      const b = Math.min(1, Math.max(0, 1 - Math.max(0, d - 0.003) / (0.026 + 0.03 * w))) ** 2;
      const kk = (1 - 0.3 * Math.exp(-d / 0.008)) * (1 - 0.14 * Math.exp(-(dx + dy) / 0.05));
      for (let j = 0; j < 3; j++) col[k * 3 + j] = (1 - b * 0.8 + b * 0.8 * burn[j]) * kk;
      k++;
    }
  const idx: number[] = [];
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      idx.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function firstMat(o: THREE.Object3D): Mat | null {
  let r: Mat | null = null;
  o.traverse((c) => {
    if (!r && isMesh(c)) r = mats(c)[0];
  });
  return r as Mat | null;
}

export class KitFrame {
  readonly group = new THREE.Group();
  w = 0;
  h = 0;
  /** the engraved title on the wood frame's brass plate (see setTitle) */
  title: KitText | null = null;
  private titleStr = '';
  private parts = new THREE.Group();
  constructor(private kit: UiKit, readonly kind: FrameKind, w: number, h: number) {
    this.group.add(this.parts);
    this.resize(w, h);
  }
  get m() {
    return this.kit.meta[this.kind];
  }
  /** the inset's size (where content goes; kit metres, centred) */
  get inner() {
    return { w: this.w - 2 * this.m.R, h: this.h - 2 * this.m.R };
  }
  /** the crown's size against its natural one (a big board wears a big title plate) */
  crownScale = 1;
  /** engrave a title on the wood frame's brass plate (no-op for stone, or a frame too narrow for the plate);
   *  `scale` grows the plate (and its type) past its natural size */
  setTitle(s: string, scale?: number) {
    this.titleStr = s;
    if (scale) this.crownScale = scale;
    return this.resize(this.w, this.h);
  }
  /** rebuild for a new size: corners keep their size, edges tile (stretching at most a little), the inset rescales */
  resize(w: number, h: number) {
    const { C, S, inset, tile, edges } = this.m;
    w = Math.max(w, 2 * C + 0.02);
    h = Math.max(h, 2 * C + 0.02);
    this.w = w;
    this.h = h;
    for (const c of [...this.parts.children]) {
      c.traverse((o) => {
        if (isMesh(o) && o.userData.ownGeo) o.geometry.dispose();
      });
      this.parts.remove(c);
    }
    this.title = null;
    const pre = this.kind === 'wood' ? 'pw' : 'ps';
    const add = (name: string, x: number, y: number, sx: number, sy: number, rot = 0) => {
      const p = this.kit.piece(name);
      p.position.set(x, y, 0);
      p.scale.set(sx, sy, 1);
      p.rotation.z = rot;
      this.parts.add(p);
      return p;
    };
    // the sides' own carvings (so the stone's hieroglyphs stand upright all round), else the top edge's
    const sided = !!this.m.sides && this.kit.has(`${pre}_edge_b_0`);
    const edge = (side: '' | 'b' | 'l' | 'r', i: number) => (side && sided ? `${pre}_edge_${side}_${i % edges}` : `${pre}_edge_${i % edges}`);
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add(pre + '_corner', (-sx * w) / 2, (sy * h) / 2, sx, sy);
    const run = (L: number) => {
      const n = Math.max(1, Math.round(L / S));
      return { n, k: L / (n * S) };
    };
    const hx = run(w - 2 * C), hy = run(h - 2 * C);
    for (let i = 0; i < hx.n; i++) {
      const x = -w / 2 + C + i * S * hx.k;
      add(edge('', i * 7), x, h / 2, hx.k, 1);
      add(edge('b', i * 7 + 1), x, -h / 2, hx.k, -1);
    }
    for (let i = 0; i < hy.n; i++) {
      add(edge('l', i * 7 + 2), -w / 2, -h / 2 + C + i * S * hy.k, hy.k, 1, Math.PI / 2);
      add(edge('r', i * 7 + 3), w / 2, h / 2 - C - i * S * hy.k, hy.k, 1, -Math.PI / 2);
    }
    // the crown at the top centre: the wood's brass title plate, the stone's winged sun (shrunk to fit)
    const wood = this.kind === 'wood';
    const crown = wood ? 'pw_title' : 'ps_crest';
    const cw = (wood ? this.m.title?.[0] : this.m.crest?.[0]) ?? 0;
    if (cw && this.kit.has(crown)) {
      const k = Math.min(this.crownScale, (w - 2 * (wood ? 0.14 : C)) / cw);
      if (k > 0.42) {
        const c = add(crown, 0, h / 2, k, k);
        c.scale.z = k;
        if (wood && this.titleStr && this.m.title) {
          const t = this.m.title;
          const tx = this.kit.text(this.titleStr, { size: 0.03 * k, style: 'ink' });
          const room = (t[0] - 0.1) * k;
          if (tx.width > room) tx.group.scale.set(room / tx.width, room / tx.width, 1);
          tx.group.position.set(0, h / 2 + t[2] * k, t[3] * k + 0.0004);
          this.parts.add(tx.group);
          this.title = tx;
        }
      }
    }
    // the inset: built at its size, its edge burnt (or the glb's sheet rescaled when the kit is the stand-in)
    const fw = w - 2 * inset, fh = h - 2 * inset;
    const f = this.kit.piece(this.m.fill);
    const src = this.kit.fallback ? null : firstMat(f);
    if (src) {
      const mesh = new THREE.Mesh(burnFill(fw, fh, tile, this.m.fz, this.m.burn ?? [0.6, 0.4, 0.24]), this.kit.fillMaterial(this.kind, src));
      mesh.receiveShadow = true;
      mesh.userData.ownGeo = true;
      mesh.userData.fill = true;
      this.parts.add(mesh);
      return this;
    }
    f.traverse((o) => {
      if (!isMesh(o)) return;
      const g = o.geometry.clone();
      const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
      if (uv) {
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * fw) / tile, (uv.getY(i) * fh) / tile);
        uv.needsUpdate = true;
      }
      o.geometry = g;
      o.userData.fill = true;
      o.userData.ownGeo = true;
    });
    f.scale.set(fw, fh, 1);
    this.parts.add(f);
    return this;
  }
  dispose() {
    this.parts.traverse((o) => {
      if (isMesh(o) && o.userData.ownGeo) o.geometry.dispose();
    });
    this.group.removeFromParent();
  }
}

// ======================================================================= 3-slice strips (ribbon, plaque, slider track, tooltip)
export class KitStrip {
  readonly group = new THREE.Group();
  /** total length including the ends */
  length = 0;
  constructor(private kit: UiKit, readonly kind: StripKind, readonly w: number) {
    const m = kit.meta[kind];
    const n = Math.max(1, Math.round(w / m.S));
    const k = w / (n * m.S);
    const y = m.H / 2;
    const l = kit.piece(`${kind}_l`);
    l.position.set(-w / 2, y, 0);
    this.group.add(l);
    for (let i = 0; i < n; i++) {
      const p = kit.piece(`${kind}_m_${i % m.mids}`);
      p.position.set(-w / 2 + i * m.S * k, y, 0);
      p.scale.x = k;
      this.group.add(p);
    }
    const r = kit.piece(`${kind}_l`);
    r.position.set(w / 2, y, 0);
    r.scale.x = -1;
    this.group.add(r);
    this.length = w;
  }
}

// ======================================================================= type
export interface TextOpts {
  /** cap height, kit metres (default 0.08) */
  size?: number;
  style?: InkStyle;
  align?: 'left' | 'center' | 'right';
  /** depth scale of the letters (default 1: an eighth of the cap height) */
  depth?: number;
  /** own material (so this text can light up on its own); default shares the ink's material */
  own?: boolean;
  /** a thin dark ink line round each letter (the flat `go_` outlines laid behind it) */
  outline?: boolean;
}

export class KitText {
  readonly group = new THREE.Group();
  width = 0;
  height = 0;
  private mat: Mat;
  private str = '';
  private painted: THREE.Mesh | null = null;
  constructor(private kit: UiKit, str: string, private o: TextOpts = {}) {
    const base = kit.inkMaterial(o.style ?? 'gilt');
    this.mat = o.own ? base.clone() : base;
    this.set(str);
  }
  get text() {
    return this.str;
  }
  set(str: string) {
    if (str === this.str && this.group.children.length) return this;
    this.str = str;
    for (const c of [...this.group.children]) this.group.remove(c);
    if (this.painted) {
      (this.painted.material as THREE.MeshBasicMaterial).map?.dispose();
      this.painted.geometry.dispose();
      this.painted = null;
    }
    const size = this.o.size ?? 0.08;
    const G = this.kit.meta.glyph;
    const k = size / G.cap;
    this.height = size;
    if (this.kit.fallback) return this.paint(str, size);
    const row = new THREE.Group();
    let x = 0;
    for (const ch of str) {
      const gl = this.kit.glyph(ch);
      if (gl.node) {
        const p = this.kit.piece(gl.node);
        p.traverse((c) => {
          if (isMesh(c)) {
            c.material = this.mat;
            c.castShadow = true;
          }
        });
        p.position.set(x, -size / 2 - G.base * k, 0);
        p.scale.set(k, k, k * (this.o.depth ?? 1));
        row.add(p);
        const on = 'go_' + ch.charCodeAt(0);
        if (this.o.outline && this.kit.has(on)) {
          const q = this.kit.piece(on);
          q.traverse((c) => {
            if (isMesh(c)) {
              c.material = this.kit.outlineMaterial();
              c.castShadow = false;
              c.receiveShadow = true;
            }
          });
          q.position.set(x, -size / 2 - G.base * k, 0.0004);
          q.scale.set(k, k, 1);
          row.add(q);
        }
      }
      x += gl.adv * k;
    }
    this.width = x;
    const a = this.o.align ?? 'center';
    row.position.x = a === 'center' ? -x / 2 : a === 'right' ? -x : 0;
    this.group.add(row);
    return this;
  }
  /** the stand-in: Alagard painted on a plane (only when the glb did not load) */
  private paint(str: string, size: number) {
    const style = this.o.style ?? 'gilt';
    const face = style === 'gilt' ? TYPE_COL.gilt : '#' + INKS[style].c.toString(16).padStart(6, '0');
    const sp = text3dCanvas(str, { size: 32, face });
    const t = new THREE.CanvasTexture(sp.cv);
    t.magFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    const s = size / 22;
    const w = sp.cv.width * s, h = sp.cv.height * s;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    const a = this.o.align ?? 'center';
    m.position.set(a === 'center' ? 0 : a === 'right' ? -w / 2 : w / 2, 0, 0.002);
    this.group.add(m);
    this.painted = m;
    this.width = sp.w * s;
    return this;
  }
  /** light the letters (0..1): the ink warms and glows a little (gilt keeps a faint lift, so it reads as gold
   *  even against a low sun) */
  highlight(k: number) {
    if (!this.o.own) return;
    const s = this.o.style ?? 'gilt';
    this.mat.emissive.setHex(s === 'gilt' ? 0xffc060 : INKS[s].e);
    this.mat.emissiveIntensity = s === 'gilt' ? 0.14 + k * 0.3 : k * 0.5;
  }
  dispose() {
    if (this.o.own) this.mat.dispose();
    if (this.painted) {
      (this.painted.material as THREE.MeshBasicMaterial).map?.dispose();
      this.painted.geometry.dispose();
    }
    this.group.removeFromParent();
  }
}

// ======================================================================= buttons
export interface ButtonOpts {
  /** 0: a plain plank (origin at its centre); 1 / -1: a signpost arrow pointing right / left (origin at its butt end) */
  arrow?: -1 | 0 | 1;
  /** the plank's length between its ends (default: fits the label) */
  width?: number;
  style?: InkStyle;
  /** label cap height (default 0.4 of the plank's height) */
  size?: number;
  /** ink the label's edge (default true) */
  outline?: boolean;
}

/**
 * A plank button: three carved states (idle, hover with brass straps and a gilt inlay, pressed and dusty),
 * a 3D label, a glint that sweeps across on hover, a press that sinks it. Drive it with update(dt, hover,
 * down) in a UI stage, or set hover / press yourself (setHover, setPress) when the scene animates it.
 */
export class KitButton {
  readonly group = new THREE.Group();
  /** the plank and its label (the part that sways and sinks) */
  readonly body = new THREE.Group();
  /** an invisible box for raycasts */
  readonly proxy: THREE.Mesh;
  label: KitText;
  length = 0;
  height: number;
  private states = {} as Record<BtnState, THREE.Group>;
  private glintU: GlintU;
  private mats: Mat[] = [];
  private plank = new THREE.Group();
  private hoverK = 0;
  private pressK = 0;
  private sweep = -1;
  private t = 0;
  private state: BtnState = 'idle';
  private dimK = 1;
  private tintC = new THREE.Color(1, 1, 1);
  constructor(private kit: UiKit, label: string, private o: ButtonOpts = {}) {
    const B = kit.meta.btn;
    this.height = B.H;
    this.group.add(this.body);
    this.body.add(this.plank);
    this.label = new KitText(kit, label, { size: o.size ?? B.H * 0.4, style: o.style ?? 'gilt', own: true, outline: o.outline ?? true });
    this.glintU = {
      uGlintM: { value: new THREE.Matrix4() },
      uGlint: { value: new THREE.Vector4(-99, 0.07, 0, 0.22) },
      uGlintCol: { value: new THREE.Color(1.0, 0.84, 0.52) },
    };
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ visible: false }));
    this.group.add(this.proxy);
    this.build();
  }

  /** change the label (the plank refits when it has no fixed width) */
  setLabel(s: string) {
    this.label.set(s);
    this.build();
  }

  private build() {
    const B = this.kit.meta.btn;
    for (const c of [...this.plank.children]) this.plank.remove(c);
    const arrow = this.o.arrow ?? 0;
    const pad = B.H * 0.32;
    const mid = Math.max(B.S * 0.6, this.o.width ?? this.label.width + 2 * pad);
    const n = Math.max(1, Math.round(mid / B.S));
    const k = mid / (n * B.S);
    const end = arrow ? B.tip : B.cap;
    this.length = B.cap + mid + end;
    // lay the plank out from its butt end at x = 0 (then centre it, or mirror it for a left arrow)
    for (const st of ['idle', 'hover', 'press'] as BtnState[]) {
      const g = new THREE.Group();
      const cap = this.kit.piece(`btn_${st}_l`);
      cap.position.x = B.cap;
      g.add(cap);
      for (let i = 0; i < n; i++) {
        const p = this.kit.piece(`btn_${st}_m_${(i + (st === 'press' ? 1 : 0)) % B.mids}`);
        p.position.x = B.cap + i * B.S * k;
        p.scale.x = k;
        g.add(p);
      }
      if (arrow) {
        const tip = this.kit.piece(`btn_${st}_tip`);
        tip.position.x = B.cap + mid;
        g.add(tip);
      } else {
        const r = this.kit.piece(`btn_${st}_l`);
        r.position.x = B.cap + mid;
        r.scale.x = -1;
        g.add(r);
      }
      g.position.y = B.H / 2;
      g.visible = st === this.state;
      this.states[st] = g;
      this.plank.add(g);
    }
    // one glint for the whole button (its own material clones)
    for (const m of this.mats) m.dispose();
    this.mats = cloneMaterials(this.plank, (c) => {
      patchGlint(c, this.glintU);
      c.color.copy(this.tintC).multiplyScalar(this.dimK);
      c.emissiveIntensity = 0;
    });
    const c = B.cap + mid / 2;
    if (arrow === 0) this.plank.position.x = -this.length / 2;
    else if (arrow < 0) this.plank.scale.x = -1;
    const cx = arrow === 0 ? c - this.length / 2 : arrow * c;
    // the label stands in the carved letter bed
    this.label.group.position.set(cx, 0, B.Z - (B.bed?.[2] ?? 0));
    if (!this.label.group.parent) this.body.add(this.label.group);
    const px = arrow === 0 ? 0 : (arrow * this.length) / 2;
    this.proxy.position.set(px, 0, B.Z / 2);
    this.proxy.scale.set(this.length, B.H, B.Z + 0.04);
  }

  /** show one of the three carved states */
  setState(st: BtnState) {
    if (st === this.state) return;
    this.state = st;
    for (const k of Object.keys(this.states) as BtnState[]) this.states[k].visible = k === st;
  }
  /** darken a locked button (1 = normal) */
  dim(k: number) {
    this.dimK = k;
    for (const m of this.mats) m.color.copy(this.tintC).multiplyScalar(k);
  }
  /** stain the plank (charred, sun-bleached, river-blue paint...) */
  tint(hex: number) {
    this.tintC.setHex(hex);
    this.dim(this.dimK);
    return this;
  }
  /** hover 0..1: the hover state, the label lights, a glint sweeps across when it first lights */
  setHover(h: number) {
    if (h > 0.5 && this.hoverK <= 0.5) this.sweep = 0;
    this.hoverK = h;
    this.label.highlight(h);
  }
  /** press 0..1: the pressed state (above a half) */
  setPress(p: number) {
    this.pressK = p;
  }
  /** per frame: state, glint (and, with hover / down given, the springs of a UI-stage button) */
  update(dt: number, hover?: boolean, down?: boolean) {
    this.t += dt;
    if (hover !== undefined) {
      const h = this.hoverK + ((hover ? 1 : 0) - this.hoverK) * (1 - Math.exp(-dt * 12));
      this.setHover(h);
      this.pressK += ((down ? 1 : 0) - this.pressK) * (1 - Math.exp(-dt * 26));
      const B = this.kit.meta.btn;
      this.body.position.z = h * 0.012 - this.pressK * 0.018;
      this.body.rotation.z = Math.sin(this.t * 6) * 0.01 * h;
      this.body.scale.setScalar(1 + h * 0.03 - this.pressK * 0.02);
      this.body.position.y = -this.pressK * B.H * 0.02;
    }
    this.setState(this.pressK > 0.5 ? 'press' : this.hoverK > 0.5 ? 'hover' : 'idle');
    // the glint: one quick sweep when hover begins, then a slow one every few seconds while hovered
    if (this.sweep >= 0) {
      this.sweep += dt / 0.55;
      if (this.sweep > 1) this.sweep = this.hoverK > 0.5 ? -2.2 : -1;
    } else if (this.sweep < -1) {
      this.sweep += dt / 1.6;
      if (this.sweep >= -1) this.sweep = this.hoverK > 0.5 ? 0 : -1;
    }
    const u = this.glintU.uGlint.value;
    const L = this.length;
    const s = Math.max(0, this.sweep);
    u.x = -0.3 + s * (L + 0.6);
    u.z = this.sweep >= 0 ? Math.sin(s * Math.PI) * 1.6 : 0;
    this.plank.updateWorldMatrix(true, false);
    // the band runs in the plank's own frame, from its butt end to its tip
    this.glintU.uGlintM.value.copy(this.plank.matrixWorld).invert();
    // the hovered plank's ember edges breathe and flicker
    const e = this.hoverK > 0.5 ? Math.min(1, (this.hoverK - 0.5) * 2.4) * (1.25 + 0.22 * Math.sin(this.t * 7.3) + 0.14 * Math.sin(this.t * 17.9 + 1.3)) : 0;
    for (const m of this.mats) m.emissiveIntensity = e;
  }
  dispose() {
    for (const m of this.mats) m.dispose();
    this.label.dispose();
    this.proxy.geometry.dispose();
    (this.proxy.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}

// ======================================================================= tarot frame, slider, toggle, logo
export class KitTarot {
  readonly group = new THREE.Group();
  readonly name: KitText;
  readonly num: KitText;
  /** the art window (kit metres, card-centred): x0, y0, x1, y1 */
  readonly window: number[];
  constructor(kit: UiKit) {
    const T = kit.meta.tarot;
    this.group.add(kit.piece('tarot_frame'));
    this.window = T.window;
    this.name = kit.text('', { size: T.name[3] * 0.62, style: 'gilt' });
    this.name.group.position.set(T.name[0], T.name[1], T.name[4]);
    this.num = kit.text('', { size: T.num[3] * 0.62, style: 'gilt' });
    this.num.group.position.set(T.num[0], T.num[1], T.num[4]);
    this.group.add(this.name.group, this.num.group);
    this.nameW = T.name[2];
    this.numW = T.num[2];
  }
  private nameW: number;
  private numW: number;
  set(name: string, num = '') {
    this.name.set(name);
    this.num.set(num);
    // a long name tucks into the plate, a long number into the sun's well
    const m = this.name.width > this.nameW ? this.nameW / this.name.width : 1;
    this.name.group.scale.set(m, m, 1);
    const n = this.num.width > this.numW ? this.numW / this.num.width : 1;
    this.num.group.scale.set(n, n, 1);
    return this;
  }
}

export class KitSlider {
  readonly group = new THREE.Group();
  readonly lever: THREE.Object3D;
  value = 0;
  private x = 0;
  private vx = 0;
  constructor(kit: UiKit, readonly len: number) {
    const s = kit.strip('sld', len);
    this.group.add(s.group);
    this.lever = kit.piece('sld_lever');
    const m = kit.meta.sld;
    this.lever.position.set(-len / 2, m.H / 2 + m.rodY, 0.012);
    this.group.add(this.lever);
  }
  set(v: number) {
    this.value = Math.min(1, Math.max(0, v));
    return this;
  }
  /** the lever slides to its value, leaning into the move */
  update(dt: number) {
    const target = -this.len / 2 + this.value * this.len;
    const a = (target - this.x) * 220 - this.vx * 24;
    this.vx += a * dt;
    this.x += this.vx * dt;
    this.lever.position.x = this.x;
    this.lever.rotation.z = Math.max(-0.5, Math.min(0.5, -this.vx * 0.6));
  }
}

export class KitToggle {
  readonly group = new THREE.Group();
  readonly cylinder: THREE.Object3D;
  on = false;
  private a = 0;
  private va = 0;
  constructor(kit: UiKit) {
    this.cylinder = kit.piece('tgl_cyl');
    this.group.add(this.cylinder, kit.piece('tgl_frame'));
  }
  set(on: boolean) {
    this.on = on;
    return this;
  }
  /** the cylinder turns one chamber (a loaded round under the marker when on), with a little overshoot */
  update(dt: number) {
    const target = this.on ? Math.PI / 3 : 0;
    const acc = (target - this.a) * 260 - this.va * 16;
    this.va += acc * dt;
    this.a += this.va * dt;
    this.cylinder.rotation.z = this.a;
  }
}

/** the carved, gilded logo with a slow light sweep */
export class KitLogo {
  readonly group = new THREE.Group();
  readonly width: number;
  readonly height: number;
  private u: GlintU;
  private mats: Mat[];
  private t = 0;
  /** seconds between sweeps */
  every = 6.5;
  constructor(kit: UiKit) {
    const p = kit.piece('logo');
    this.group.add(p);
    this.width = kit.meta.logo.w;
    this.height = kit.meta.logo.h;
    this.u = {
      uGlintM: { value: new THREE.Matrix4() },
      uGlint: { value: new THREE.Vector4(-99, 0.16, 0, 0.12) },
      uGlintCol: { value: new THREE.Color(1.0, 0.86, 0.6) },
    };
    this.mats = cloneMaterials(p, (c) => {
      patchGlint(c, this.u);
      // the logo hangs against the low sun: the gilt lives on its reflections
      c.envMapIntensity = c.metalness > 0.5 ? 1.9 : 1.2;
    });
    if (kit.fallback) {
      const tx = kit.text('dustUP', { size: 0.6, style: 'gilt' });
      tx.group.position.y = 0.4;
      this.group.add(tx.group);
    }
  }
  update(dt: number) {
    this.t += dt;
    const k = (this.t % this.every) / 1.7; // the sweep takes 1.7 s of each cycle
    const u = this.u.uGlint.value;
    const W = this.width;
    u.x = -W / 2 - 0.6 + Math.min(1, k) * (W + 1.6);
    u.z = k < 1 ? Math.sin(k * Math.PI) * 1.25 : 0;
    this.group.updateWorldMatrix(true, false);
    this.u.uGlintM.value.copy(this.group.matrixWorld).invert();
  }
  dispose() {
    for (const m of this.mats) m.dispose();
    this.group.removeFromParent();
  }
}

// ======================================================================= a stage for the kit (overlays)
export interface StageOpts {
  /** 'ortho': screen pixels (x right, y down, origin top-left); 'persp': a camera looking down -z at the root */
  mode?: 'ortho' | 'persp';
  /** screen pixels per kit metre (ortho) */
  pxPerUnit?: number;
  fov?: number;
}

/**
 * A lit scene for kit pieces drawn over the game (render() after the main pass). Ortho stages place things
 * in screen pixels (place()); a perspective stage frames `root` (kit metres) for parallax and tilt.
 */
export class UiStage {
  readonly scene = new THREE.Scene();
  readonly root = new THREE.Group();
  readonly camera: THREE.OrthographicCamera | THREE.PerspectiveCamera;
  readonly mode: 'ortho' | 'persp';
  pxPerUnit: number;
  private ray = new THREE.Raycaster();
  w = 1;
  h = 1;
  constructor(o: StageOpts = {}) {
    this.mode = o.mode ?? 'ortho';
    this.pxPerUnit = o.pxPerUnit ?? 400;
    this.camera = this.mode === 'ortho' ? new THREE.OrthographicCamera(0, 1, 0, -1, -50, 50) : new THREE.PerspectiveCamera(o.fov ?? 30, 1, 0.05, 50);
    this.scene.add(this.root);
    // bright, clean UI light: warm key high left, cool fill, a rim from behind
    // (one rig for every overlay UI scene: kit/Palette UI_LIGHT, docs/STYLE.md)
    this.scene.add(...uiLights(1));
  }
  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    if (this.camera instanceof THREE.OrthographicCamera) {
      Object.assign(this.camera, { left: 0, right: this.w, top: 0, bottom: -this.h });
      this.camera.updateProjectionMatrix();
    } else {
      this.camera.aspect = this.w / this.h;
      this.camera.position.set(0, 0, 3);
      this.camera.updateProjectionMatrix();
    }
  }
  /** put a kit object at screen pixels (ortho: top-left origin), scaled kit metres -> pixels */
  place(o: THREE.Object3D, xPx: number, yPx: number, scale = 1) {
    o.position.set(xPx, -yPx, 0);
    o.scale.setScalar(this.pxPerUnit * scale);
    if (!o.parent) this.root.add(o);
    return o;
  }
  /** the first hit among `targets` under a screen point (pixels) */
  pick(xPx: number, yPx: number, targets: THREE.Object3D[]) {
    this.ray.setFromCamera(new THREE.Vector2((xPx / this.w) * 2 - 1, -(yPx / this.h) * 2 + 1), this.camera);
    // an ortho ray starts mid-depth (z 0); start it at the near plane so pieces raised toward the camera are hit too
    if (this.camera instanceof THREE.OrthographicCamera) this.ray.ray.origin.z = this.camera.position.z - this.camera.near;
    return this.ray.intersectObjects(targets, false)[0]?.object ?? null;
  }
  render(r: THREE.WebGLRenderer) {
    const ac = r.autoClear;
    r.autoClear = false;
    r.clearDepth();
    r.render(this.scene, this.camera);
    r.autoClear = ac;
  }
}

// ======================================================================= the stand-in kit (no glb)
const SI = {
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5e34, roughness: 0.8 }),
  pine: new THREE.MeshStandardMaterial({ color: 0xc89a60, roughness: 0.75 }),
  gilt: new THREE.MeshStandardMaterial({ color: 0xf0c050, roughness: 0.3, metalness: 1 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.5, metalness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xd8b888, roughness: 0.9 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0xaa2a22, roughness: 0.9, side: THREE.DoubleSide }),
  paper: new THREE.MeshStandardMaterial({ color: 0xf2e2c0, roughness: 0.9, side: THREE.DoubleSide }),
  lapis: new THREE.MeshStandardMaterial({ color: 0x2a4690, roughness: 0.3 }),
};

/** a bevelled slab from a rounded outline (x0..x1, y0..y1, z0..z1) */
function slab(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material, r = 0.008) {
  const w = x1 - x0, h = y1 - y0;
  const rr = Math.min(r, w / 3, h / 3);
  const s = new THREE.Shape();
  s.moveTo(x0 + rr, y0);
  s.lineTo(x1 - rr, y0);
  s.quadraticCurveTo(x1, y0, x1, y0 + rr);
  s.lineTo(x1, y1 - rr);
  s.quadraticCurveTo(x1, y1, x1 - rr, y1);
  s.lineTo(x0 + rr, y1);
  s.quadraticCurveTo(x0, y1, x0, y1 - rr);
  s.lineTo(x0, y0 + rr);
  s.quadraticCurveTo(x0, y0, x0 + rr, y0);
  const b = Math.min((z1 - z0) * 0.3, rr * 0.8);
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, z0);
  return new THREE.Mesh(g, mat);
}

function standIn(name: string, M: KitMeta): THREE.Object3D | null {
  const g = new THREE.Group();
  const fr = name.startsWith('pw_') ? M.wood : name.startsWith('ps_') ? M.stone : null;
  if (fr) {
    const rail = name.startsWith('pw_') ? SI.wood : SI.stone;
    if (name.endsWith('_corner')) {
      g.add(slab(0, fr.C, -fr.R, 0, 0, 0.05, rail), slab(0, fr.R, -fr.C, 0, 0, 0.05, rail), slab(0.004, fr.R * 0.6, -fr.R * 0.6, -0.004, 0.05, 0.056, SI.gilt));
    } else if (name.includes('_edge_')) g.add(slab(0, fr.S, -fr.R, 0, 0, 0.045, rail, 0.004));
    else if (name.endsWith('_fill')) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), name.startsWith('pw_') ? SI.paper : SI.stone);
      m.position.z = fr.fz;
      g.add(m);
    } else return null;
    return g;
  }
  const B = M.btn;
  if (name.startsWith('btn_')) {
    const hov = name.includes('hover');
    if (name.endsWith('_l')) g.add(slab(-B.cap, 0, -B.H, 0, 0, B.Z, SI.pine, 0.02), slab(-0.056, -0.042, -B.H - 0.003, 0.003, -0.003, B.Z + 0.004, hov ? SI.gilt : SI.iron, 0.002));
    else if (name.endsWith('_tip')) g.add(slab(0, B.tip, -B.H * 0.85, -B.H * 0.15, 0, B.Z, SI.pine, 0.04));
    else g.add(slab(0, B.S, -B.H, 0, 0, B.Z, SI.pine, 0.002));
    return g;
  }
  const strip = (['rib', 'plq', 'sld', 'tip'] as StripKind[]).find((k) => name.startsWith(k + '_'));
  if (strip) {
    const m = M[strip];
    const mat = strip === 'rib' ? SI.cloth : strip === 'tip' ? SI.paper : strip === 'plq' ? SI.wood : SI.pine;
    if (name === 'tip_tack') g.add(slab(-0.012, 0.012, -0.012, 0.012, 0, 0.008, SI.gilt, 0.012));
    else if (name === 'sld_lever') g.add(slab(-0.008, 0.008, 0, 0.1, 0.02, 0.032, SI.gilt, 0.004), slab(-0.014, 0.014, 0.1, 0.15, 0.02, 0.05, SI.wood, 0.012));
    else if (name.endsWith('_l')) g.add(slab(-0.05, 0, -m.H, 0, 0, 0.03, strip === 'plq' ? SI.gilt : mat, 0.02));
    else g.add(slab(0, m.S, -m.H, 0, 0, 0.022, mat, 0.002));
    return g;
  }
  if (name.startsWith('div_')) {
    const mat = name.includes('rope') ? SI.wood : SI.gilt;
    if (name.endsWith('_mid')) g.add(slab(-0.05, 0.05, -0.02, 0.02, 0, 0.012, SI.gilt, 0.02));
    else if (name.endsWith('_end')) g.add(slab(-0.03, 0, -0.008, 0.008, 0, 0.016, mat, 0.008));
    else g.add(slab(0, M.div.S, -0.006, 0.006, 0, 0.012, mat, 0.003));
    return g;
  }
  if (name === 'tarot_frame') {
    const T = M.tarot;
    const b = 0.045;
    g.add(slab(-T.W / 2, T.W / 2, T.H / 2 - b, T.H / 2, 0, 0.02, SI.gilt, 0.01), slab(-T.W / 2, T.W / 2, -T.H / 2, -T.H / 2 + b, 0, 0.02, SI.gilt, 0.01));
    g.add(slab(-T.W / 2, -T.W / 2 + b, -T.H / 2, T.H / 2, 0, 0.02, SI.gilt, 0.01), slab(T.W / 2 - b, T.W / 2, -T.H / 2, T.H / 2, 0, 0.02, SI.gilt, 0.01));
    g.add(slab(-0.2, 0.2, T.name[1] - 0.035, T.name[1] + 0.035, 0, 0.022, SI.lapis, 0.03));
    return g;
  }
  if (name === 'medallion' || name === 'coin_rim' || name === 'tgl_cyl' || name === 'tgl_frame') {
    const r = name === 'medallion' ? 0.12 : name === 'coin_rim' ? 0.1 : 0.07;
    // a turned boss: domed face, bevelled lip, a step down to a rolled rim and a chamfered back
    const prof = [
      [0, 0.024], [r * 0.38, 0.022], [r * 0.62, 0.017], [r * 0.7, 0.012], [r * 0.76, 0.016],
      [r * 0.9, 0.019], [r * 0.98, 0.014], [r, 0.006], [r * 0.95, 0], [0, 0],
    ].reverse().map(([x, y]) => new THREE.Vector2(x, y)); // lathe faces point outward when the profile climbs
    const geo = new THREE.LatheGeometry(prof, 8, Math.PI / 8); // an octagonal boss: no round UI (docs/STYLE.md)
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, name === 'tgl_cyl' ? SI.iron : SI.gilt);
    m.rotation.x = Math.PI / 2;
    if (name !== 'tgl_frame') g.add(m);
    return g;
  }
  if (name === 'logo') return g;
  return null;
}

/** the overlay UI light rig (kit/Palette UI_LIGHT) at a level (bakes without tone mapping take it at 0.8);
 *  `rim` false leaves the back light out (the HUD keeps its light count) */
export function uiLights(level = 1, rim = true): THREE.Light[] {
  const L = UI_LIGHT;
  const hemi = new THREE.HemisphereLight(L.hemi.sky, L.hemi.ground, L.hemi.i * (0.5 + 0.5 * level));
  const key = new THREE.DirectionalLight(L.key.c, L.key.i * level);
  key.position.set(...L.key.pos);
  const fill = new THREE.DirectionalLight(L.fill.c, L.fill.i * level);
  fill.position.set(...L.fill.pos);
  const out: THREE.Light[] = [hemi, key, fill];
  if (rim) {
    const r = new THREE.DirectionalLight(L.rim.c, L.rim.i * level);
    r.position.set(...L.rim.pos);
    out.push(r);
  }
  return out;
}
