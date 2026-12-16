// THE BOSS BAR, LIVE: every boss gets its own hand-made bar in the 3D HUD layer, built from the Blender pieces in
// models/ui/boss_bars.glb (tools/blender/boss_bars.py) and merged into a few draw calls.
//
//  • the BODY: two moulded rails round a glass tube, dressed in the boss family's materials (molten gold and
//    falcon wings for Ra, silver and lapis under a crescent for Khonsu, a lapis and carnelian uraeus for
//    Cleopatra, Sebek's green bronze jaws and teeth, red granite and the Set beast for Sethos, the Sphinx's
//    weathered nemes, riveted iron, rope and brass for the Ironclad and the flagship, pale stone and crystal
//    for the Olm, a crown of thorns for Thornback, a lotus for the Oasis King; a smaller iron and brass bar for
//    the rest), a themed finial at the right end
//  • the PORTRAIT: a cinematic photograph of the boss's own rig (CardStudio: hero angle, rim light, ink),
//    cached in the print store, set in the medallion at the left end
//  • the HEALTH: a glass tube of swirling liquid in the boss's colour, drawn on the HUD's pixel grid like the
//    soul vessel (currents, bubbles, a wobbling meniscus); a lagging chip trail, a hit flash, an enrage pulse
//  • PHASE SEALS clamped across the tube at the boss's thresholds: they crack as the liquid nears them and
//    shatter into voxel shards when the phase breaks
//  • the NAME in 3D Alagard gilt with a glint sweep; the epithet on a dyed silk ribbon under the bar
//  • on arrival the bar slams down and is forged left to right (a molten seam), the liquid pouring in behind;
//    when the boss falls it cracks and crumbles away in voxel chunks; an escape lifts it out of sight
// Hud lays it out (bossBarLayout, HUD px); Hud3D draws it (update, and pump for the portrait photograph).
import * as THREE from 'three';
import { UiKit, mergeKit, disposeMerged, patchGlint, type GlintU, type KitText } from './kit/UiKit';
import { bossTheme, type BossBarState } from './BossBar';
import { CardStudio, Prints, type Shot } from './CardStudio';
import { RigInstance, type RigGeo } from '../../engine/voxel/Rig';
import { makeVoxelMaterial, type VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { uiSfx } from './HudKit';

export const BOSS_BARS_URL = 'models/ui/boss_bars.glb';

export type BarFam = 'sun' | 'moon' | 'cobra' | 'croc' | 'set' | 'sphinx' | 'iron' | 'cave' | 'thorn' | 'oasis' | 'mini' | 'star';

const FAM_BY_NAME: [RegExp, BarFam][] = [
  [/cleopatra|daughter of the sun/i, 'cobra'],
  [/khonsu/i, 'moon'],
  [/^ra$|sun king/i, 'sun'],
  [/sebek|crocodile|jaw of the nile/i, 'croc'],
  [/seth|avatar of set|red god/i, 'set'],
  [/sphinx/i, 'sphinx'],
  [/ironclad|leviathan|flagship/i, 'iron'],
  [/\bolm\b|glass hollow/i, 'cave'],
  [/thornback/i, 'thorn'],
  [/oasis king/i, 'oasis'],
];
export function bossFamily(st: BossBarState): BarFam {
  if (st.family) return st.family as BarFam;
  for (const [re, f] of FAM_BY_NAME) if (re.test(st.name) || re.test(st.title ?? '')) return f;
  return 'mini';
}

type RGB = [number, number, number];
interface Look {
  /** the liquid, dark to light (five steps), and the hotter one after the last phase */
  liq: RGB[];
  hot: RGB[];
  /** the ribbon's dye */
  cloth: number;
  /** the heat colour of the forge seam and the crumble edges */
  heat: number;
  /** shard colours (the body's materials) */
  shard: number[];
  /** the portrait's sky and rim */
  sky: [number, number, number];
  rim: number;
}
const L = (liq: RGB[], hot: RGB[], cloth: number, heat: number, shard: number[], sky: [number, number, number], rim: number): Look => ({ liq, hot, cloth, heat, shard, sky, rim });
/** what lives in each family's liquid: 0 embers and sparks, 1 river murk, 2 bubbles, 3 motes, 4 glittering sand */
const FX: Record<BarFam, number> = { sun: 0, moon: 3, cobra: 2, croc: 1, set: 0, sphinx: 4, iron: 0, cave: 3, thorn: 0, oasis: 2, mini: 0, star: 0 };
/** the chip trail's bruise: a colour that stands off the liquid (bone white on the red liquids, crimson on the rest) */
const CHIP: Record<BarFam, number> = { sun: 0xe0362a, moon: 0xe0362a, cobra: 0xfff0d0, croc: 0xe0362a, set: 0xfff0d0, sphinx: 0xe0362a, iron: 0xfff0d0, cave: 0xe0362a, thorn: 0xfff0d0, oasis: 0xe0362a, mini: 0xe0362a, star: 0xffffff };
const HOT_RED: RGB[] = [[60, 6, 4], [150, 20, 12], [226, 60, 26], [255, 150, 60], [255, 236, 190]];
const LOOKS: Record<BarFam, Look> = {
  sun: L([[96, 30, 4], [196, 84, 10], [246, 152, 28], [255, 214, 92], [255, 250, 214]], HOT_RED, 0xa8261a, 0xff8a24, [0xf4c84a, 0xdaa42e, 0xb0781c, 0xff9a2a], [0x3a1406, 0xd8602a, 0xffd890], 0xffc070),
  moon: L([[18, 24, 74], [44, 74, 168], [112, 156, 232], [196, 220, 255], [246, 250, 255]], [[40, 12, 70], [96, 40, 168], [168, 110, 240], [226, 196, 255], [255, 248, 255]], 0x23367e, 0x9cc8ff, [0xc6ccdc, 0x96a0b6, 0x2a4690, 0xf6f8ff], [0x060a1e, 0x1c2c64, 0x6a86c8], 0xbcd8ff),
  cobra: L([[72, 8, 18], [150, 22, 34], [216, 64, 52], [250, 142, 96], [255, 228, 196]], [[40, 10, 60], [110, 24, 96], [200, 60, 120], [255, 150, 170], [255, 236, 240]], 0x1f3a8a, 0xffb050, [0xf4c84a, 0x2a4690, 0xac3e18, 0x46b496], [0x1a0a26, 0x6a2a5a, 0xf0a860], 0xffcf80),
  croc: L([[10, 38, 22], [28, 88, 40], [70, 150, 58], [152, 212, 92], [228, 250, 192]], [[60, 40, 6], [140, 100, 14], [214, 170, 30], [250, 226, 90], [255, 250, 210]], 0x2c5a26, 0xd8c040, [0x6e8236, 0x4c622a, 0xd2c4a4, 0x328a6e], [0x06140e, 0x1e4a38, 0x9ab06a], 0xd8e890),
  set: L([[52, 6, 6], [122, 14, 12], [196, 36, 24], [250, 98, 60], [255, 212, 172]], [[30, 4, 20], [96, 10, 40], [190, 30, 70], [255, 110, 120], [255, 220, 226]], 0x6e0e0c, 0xff5a2a, [0x80281a, 0xa23c26, 0x5c1a12, 0xf4c84a], [0x140404, 0x6a140c, 0xd86a3a], 0xff8a5a),
  sphinx: L([[70, 40, 10], [150, 98, 30], [214, 162, 70], [244, 214, 132], [255, 248, 216]], HOT_RED, 0x23408a, 0xffb040, [0xcca874, 0xb08c5c, 0x8e6a44, 0x4064b4], [0x2a1a10, 0xb07a40, 0xffe0a0], 0xffe0a8),
  iron: L([[60, 14, 4], [160, 50, 10], [240, 112, 24], [255, 182, 70], [255, 242, 196]], [[80, 10, 4], [200, 40, 10], [255, 110, 30], [255, 200, 90], [255, 255, 230]], 0x5a1a10, 0xff7a1e, [0x404048, 0x585862, 0xb8862c, 0x9c7c4a], [0x161210, 0x5a3424, 0xd88a4a], 0xffb070),
  cave: L([[34, 26, 66], [84, 76, 156], [146, 168, 228], [204, 238, 250], [246, 255, 255]], [[60, 16, 60], [150, 40, 120], [230, 110, 180], [255, 190, 220], [255, 244, 250]], 0x3c3a6a, 0x9ad8ff, [0xc2bec4, 0xa09ca6, 0x4494d0, 0xb2eafa], [0x0a0a18, 0x26244a, 0x7aa0c8], 0xa8e0ff),
  thorn: L([[52, 8, 8], [122, 18, 16], [192, 42, 30], [238, 104, 82], [255, 204, 184]], HOT_RED, 0x5a1610, 0xff6a2a, [0x885022, 0xaa6e34, 0x845c32, 0xd0ae78], [0x1a0c06, 0x6a3418, 0xe0a060], 0xffc890),
  oasis: L([[6, 40, 52], [16, 100, 112], [40, 170, 170], [120, 230, 210], [222, 255, 246]], [[6, 60, 30], [20, 130, 70], [60, 200, 120], [160, 250, 190], [236, 255, 240]], 0x146a64, 0x7cf2d4, [0xcca874, 0x46b496, 0xe494aa, 0xf4c84a], [0x08201e, 0x1e6a62, 0xd8e8a8], 0xd8ffe8),
  mini: L([[70, 30, 8], [150, 70, 16], [214, 132, 40], [246, 200, 100], [255, 246, 212]], HOT_RED, 0x8a2a18, 0xff8a2a, [0x404048, 0x585862, 0xb8862c, 0xdcaa40], [0x1a1008, 0x6a3a1a, 0xe0a060], 0xffc080),
  // the bounty rail: molten reward gold
  star: L([[92, 52, 6], [178, 112, 14], [236, 176, 40], [255, 226, 112], [255, 252, 224]], HOT_RED, 0x8a2a18, 0xffc040, [0xf4c84a, 0xdaa42e, 0xc6ccd4, 0xfff0b0], [0x1a1008, 0x6a3a1a, 0xe0a060], 0xffd890),
};
/** a miniboss keeps its old theme's colour in the liquid */
function lookOf(fam: BarFam, st: BossBarState): Look {
  const lk = LOOKS[fam];
  if (fam !== 'mini') return lk;
  const th = bossTheme(st);
  const hex = (s: string): RGB => {
    const v = parseInt(s.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  };
  const ramp = (r: string[]): RGB[] => {
    const a = r.map(hex);
    const top = a[3].map((c) => Math.round(c + (255 - c) * 0.6)) as RGB;
    return [a[0].map((c) => Math.round(c * 0.55)) as RGB, a[0], a[1], a[2], top];
  };
  return { ...lk, liq: ramp(th.fill), hot: ramp(th.hot) };
}

// ======================================================================= the pieces
interface BarMeta {
  H: number;
  TH: number;
  S: number;
  PR: number;
  MR: number;
  bounds: Record<string, [number, number, number, number]>;
}
class BarKit {
  private static pending: Promise<BarKit | null> | null = null;
  static loaded: BarKit | null = null;
  static load(): Promise<BarKit | null> {
    if (!BarKit.pending)
      BarKit.pending = (async () => {
        try {
          const [{ GLTFLoader }, kit] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), UiKit.load()]);
          const gltf = await new GLTFLoader().loadAsync(BOSS_BARS_URL);
          const nodes = new Map<string, THREE.Object3D>();
          let meta: BarMeta | null = null;
          let atlas: THREE.MeshStandardMaterial | null = null;
          for (const o of [...gltf.scene.children]) {
            if (o.name === 'bb_meta') {
              meta = JSON.parse(String(o.userData.kit));
              continue;
            }
            nodes.set(o.name, o);
            o.traverse((c) => {
              const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
              if (!m) return;
              atlas ??= m;
              for (const t of [m.map, m.roughnessMap, m.metalnessMap, m.emissiveMap]) {
                if (!t) continue;
                t.magFilter = THREE.NearestFilter;
                t.minFilter = THREE.NearestMipmapLinearFilter;
                t.anisotropy = 4;
                t.needsUpdate = true;
              }
              m.envMap = kit.env;
              m.envMapIntensity = 1.15;
            });
          }
          if (!meta || !atlas) throw new Error('boss bars glb has no meta');
          return (BarKit.loaded = new BarKit(nodes, meta, atlas));
        } catch (e) {
          console.warn('[bossbar] glb failed, the painted bar stays', e);
          return null;
        }
      })();
    return BarKit.pending;
  }
  constructor(private nodes: Map<string, THREE.Object3D>, readonly meta: BarMeta, readonly atlas: THREE.MeshStandardMaterial) {}
  piece(name: string) {
    const s = this.nodes.get(name);
    if (!s) return new THREE.Group();
    const c = s.clone(true);
    c.position.set(0, 0, 0);
    c.rotation.set(0, 0, 0);
    c.scale.set(1, 1, 1);
    return c;
  }
  bounds(name: string): [number, number, number, number] {
    return this.meta.bounds[name] ?? [-0.2, -0.2, 0.2, 0.2];
  }
}

// ======================================================================= layout (Hud, HUD px)
const NAME = 0.1; // the name's cap height (kit m)
const MEDK = 1.32; // the medallion's scale on a major boss's bar (the portrait well grows with it)
const BIGK = 1.18; // a boss's bar over the kit's base scale: a taller tube, a bigger crest
const RAIL_MEDK = 1.2; // the bounty rail's star medallion over its plank
const RIBK = 0.55; // the ribbon's scale (the kit ribbon is 0.16 tall)
const RIB_H = 0.16 * RIBK;
const PX_PER_M = 146;

export interface BossBarAnchor {
  st: BossBarState;
  fam: BarFam;
  mini: boolean;
  /** the medallion's centre (HUD px) and HUD px per kit metre */
  mx: number;
  my: number;
  sc: number;
  /** the body's length (kit m, from the medallion's centre to the cap) */
  len: number;
  top: number;
  bottom: number;
  /** the whole bar's left and right ends (HUD px; the crest and the cap included) */
  x0?: number;
  x1?: number;
  /** the HUD's bounty rail, not a boss: the rank on the star, no portrait, name, ribbon or seals; money
   * pouring in sparkles, a rank-up empties it with a flash */
  rail?: boolean;
}

/** where the bar goes (null until its pieces have loaded: the painted bar stands in) */
export function bossBarLayout(st: BossBarState, cx: number, y: number, W: number, k: number, room: number, below: number): BossBarAnchor | null {
  const kit = BarKit.loaded;
  if (!kit || !UiKit.peek()) {
    void BarKit.load();
    return null;
  }
  const fam = bossFamily(st);
  const mini = fam === 'mini';
  const sc = PX_PER_M * k * (mini ? 0.96 : BIGK);
  const md = kit.bounds(`bb_${fam}_medal`).map((v) => v * (mini ? 1 : MEDK)), cp = kit.bounds(`bb_${fam}_cap`);
  // a boss's bar spans about half the screen (a miniboss's a little less)
  let bw = Math.round(Math.max(210, Math.min(mini ? 320 : 400, W * (mini ? 0.42 : 0.48))));
  if (bw > room) {
    if (room >= 180) bw = Math.floor(room);
    else y = below;
  }
  const left = -md[0] * sc, right = cp[2] * sc;
  const len = Math.max(0.7, (bw - left - right) / sc);
  const span = left + len * sc + right;
  const H = kit.meta.H;
  const up = Math.max(md[3], H + 0.014 + NAME * 1.05) * sc;
  const down = Math.max(-md[1], H + RIB_H - 0.012) * sc;
  const my = Math.round(y + 3 + up);
  const mx = Math.round(cx - span / 2 + left);
  return { st, fam, mini, mx, my, sc, len, top: my - up, bottom: Math.round(my + down), x0: Math.round(cx - span / 2), x1: Math.round(cx + span / 2) };
}

// ======================================================================= the shaders
interface BarU {
  [k: string]: THREE.IUniform;
  uBarInv: { value: THREE.Matrix4 };
  /** x: the forge front (bar x, kit m), y: its glow width, z: 1 while forging */
  uForge: { value: THREE.Vector4 };
  /** x: how far it has crumbled 0..1, y: chunk size, z / w: the bar's x extent */
  uCrumb: { value: THREE.Vector4 };
  /** rgb: heat colour, a: hit flash */
  uGlow: { value: THREE.Vector4 };
  uPulse: { value: number };
}

/** the bar's forge seam, crumble and flash, on any standard material under it */
/** dye the kit's red ribbon cloth to the boss colour: a softer key than the kit's patchCloth so the dark folds
 * and the shaded underside take the dye too (gilt and rope stay put: their green channel is too high) */
function patchRibbon(m: THREE.MeshStandardMaterial, hex: number) {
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
    float red = smoothstep(0.02, 0.1, cc.r - max(cc.g, cc.b) * 1.08) * (1.0 - smoothstep(0.62, 0.72, cc.g / max(cc.r, 1e-3)));
    float lum = dot(cc, vec3(0.5, 0.35, 0.15));
    diffuseColor.rgb = mix(cc, uCloth * lum * 2.7, red);
  }`
    );
  };
  const key = m.customProgramCacheKey?.() ?? '';
  m.customProgramCacheKey = () => key + '|bbrib';
  m.needsUpdate = true;
}

function patchBar(m: THREE.MeshStandardMaterial, U: BarU, glint = false) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBarP;\nuniform mat4 uBarInv;').replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
  {
    vec4 bp4 = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      bp4 = instanceMatrix * bp4;
    #endif
    vBarP = (uBarInv * modelMatrix * bp4).xyz;
  }`
    );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBarP;
uniform vec4 uForge, uCrumb, uGlow;
uniform float uPulse;
float bbH(vec3 c){ return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
  float bbFx = vBarP.x - uForge.x;
  if (uForge.z > 0.5 && bbFx > 0.0) discard;
  float bbForge = uForge.z > 0.5 ? exp(-(bbFx * bbFx) / max(1e-6, uForge.y * uForge.y)) : 0.0;
  float bbEdge = 0.0;
  if (uCrumb.x > 0.0) {
    float hh = bbH(floor(vBarP / uCrumb.y));
    float sw = clamp((vBarP.x - uCrumb.z) / max(1e-3, uCrumb.w - uCrumb.z), 0.0, 1.0);
    float thr = uCrumb.x * 1.45 - (1.0 - sw) * 0.45;
    if (hh < thr) discard;
    bbEdge = smoothstep(0.14, 0.0, hh - thr);
  }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += uGlow.rgb * (bbForge * 2.6 + bbEdge * 1.8 + uPulse * 0.22) + vec3(1.0, 0.9, 0.72) * uGlow.a;`
      );
  };
  const key = m.customProgramCacheKey?.() ?? '';
  m.customProgramCacheKey = () => key + '|bossbar' + (glint ? 'g' : '');
  m.needsUpdate = true;
}

/** the seals crack from inside (a per-instance crack amount) */
function patchSeal(m: THREE.MeshStandardMaterial) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCrack;\nvarying float vCrack;\nvarying vec3 vSealP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCrack = aCrack;\n  vSealP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCrack;\nvarying vec3 vSealP;').replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
  if (vCrack > 0.01) {
    vec2 q = vSealP.xy / 0.04;
    float a = atan(q.y, q.x);
    float rr = length(q);
    float w = sin(a * 5.0 + sin(rr * 9.0) * 0.9) ;
    float w2 = sin(a * 3.0 - 1.3 + sin(rr * 13.0 + 2.0) * 0.7);
    float line = max(smoothstep(0.93, 1.0, abs(w)), smoothstep(0.95, 1.0, abs(w2)));
    float reach = step(rr, vCrack * 2.6);
    float glow = line * reach;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.03, 0.02), glow * 0.7);
    totalEmissiveRadiance += vec3(1.0, 0.72, 0.34) * glow * (0.6 + vCrack * 2.4) + vec3(1.0, 0.8, 0.5) * smoothstep(0.85, 1.0, vCrack) * 0.6;
  }`
    );
  };
  const key = m.customProgramCacheKey?.() ?? '';
  m.customProgramCacheKey = () => key + '|bbseal';
  m.needsUpdate = true;
}

const LIQ_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const LIQ_FRAG = /* glsl */ `
uniform vec2 uSize;     // the quad on the HUD's pixel grid
uniform vec2 uSpan;     // where the liquid starts and ends (quad px)
uniform float uFront, uTrail, uHold, uTime, uFlash, uLow, uHot, uCrack, uFill, uLean, uFx;
uniform vec3 uA[5];
uniform vec3 uB[5];
uniform vec3 uChip;
uniform vec4 uCrumb;    // amount, chunk (px)
varying vec2 vUv;

const vec3 INK = vec3(20.0, 12.0, 8.0) / 255.0;
const vec3 GL_H = vec3(236.0, 248.0, 244.0) / 255.0;
const vec3 GL_M = vec3(150.0, 186.0, 184.0) / 255.0;
const vec3 GL_D = vec3(70.0, 92.0, 98.0) / 255.0;

float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

vec3 liq(float i){
  int k = int(clamp(i, 0.0, 4.0));
  vec3 a = uA[0], b = uB[0];
  if (k == 1) { a = uA[1]; b = uB[1]; }
  else if (k == 2) { a = uA[2]; b = uB[2]; }
  else if (k == 3) { a = uA[3]; b = uB[3]; }
  else if (k == 4) { a = uA[4]; b = uB[4]; }
  vec3 r = mix(a, b, uHot);
  if (uLow > 0.0) r = mix(r, r * vec3(1.25, 0.82, 0.78) + vec3(0.06, 0.0, 0.0), uLow * (0.35 + 0.35 * sin(uTime * 8.0)));
  if (uFlash > 0.0) r = mix(r, vec3(1.0, 0.97, 0.92), uFlash * 0.45);
  return r;
}

// one particle per column cell, rising from the bottom through the liquid (cell width cw, speed rate)
float riser(vec2 pc, float cw, float seed, float rate, float y0, float y1, out float life){
  float c = floor(pc.x / cw);
  float ph = fract(uTime * rate * (0.6 + h21(vec2(c, seed)) * 0.8) + h21(vec2(c, seed + 1.0)));
  life = ph;
  float bx = c * cw + 1.0 + floor(h21(vec2(c, seed + 2.0)) * (cw - 2.0)) + floor(sin(ph * 6.2832 + c) * 1.2);
  float by = floor(mix(y1, y0, ph));
  return (abs(pc.x - (bx + 0.5)) < 0.6 && abs(pc.y - (by + 0.5)) < 0.6) ? 1.0 : 0.0;
}

void main(){
  vec2 p = floor(vec2(vUv.x, 1.0 - vUv.y) * uSize);
  vec2 pc = p + 0.5;
  // the glass is forged with the bar: nothing of the tube shows ahead of the pour
  if (pc.x > uFill + 3.0) discard;
  // (the quad starts under the medallion's rim: nothing of it shows in the portrait well)
  if (pc.x < uSpan.x - 1.0) discard;
  if (uCrumb.x > 0.0) {
    float hh = h21(floor(p / uCrumb.y) + 7.0);
    float sw = clamp(pc.x / uSize.x, 0.0, 1.0);
    if (hh < uCrumb.x * 1.45 - (1.0 - sw) * 0.45) discard;
  }
  float t = uTime;
  float h = uSize.y;
  float top = 1.0, bot = h - 2.0;        // the glass's inner rows
  float cy = (top + bot + 1.0) * 0.5;
  vec3 col;
  vec3 ink = mix(INK, vec3(0.55, 0.06, 0.04), max(uLow * (0.5 + 0.5 * sin(t * 8.0)), uFlash) * 0.8);
  if (p.y < top || p.y > bot) {
    col = ink;
  } else if (p.y == top) {
    // the glass catches the light along its top: a bright line broken by a travelling sparkle
    float sp = step(0.94, fract(pc.x * 0.031 - t * 0.21));
    col = mix(GL_M, GL_H, step(0.4, h21(vec2(floor(pc.x / 3.0), 3.0))) * 0.6 + sp);
  } else if (p.y == bot) {
    col = GL_D;
  } else {
    float x = pc.x;
    float q = clamp((pc.y - cy) / max(1.0, (bot - top) * 0.5), -1.0, 1.0);
    // the meniscus: a rounded front that sloshes and leans with the drain
    float front = min(uFront, uFill) - (1.0 - sqrt(max(0.0, 1.0 - q * q))) * 1.8 + sin(t * 5.3 + pc.y * 0.9) * 0.45 + uLean * (q + 1.0) * 0.8;
    // the surface: one row of air under the top glass, rolling
    float surf = top + 1.0 + step(0.55, sin(x * 0.29 + t * 2.4) * 0.5 + sin(x * 0.11 - t * 1.6) * 0.5);
    vec3 glass = mix(vec3(14.0, 11.0, 22.0) / 255.0, liq(0.0) * 0.6, 0.35);
    // the light of the liquid spills a little way into the empty glass ahead of the front
    float spill = x > front ? clamp(1.0 - (x - front) / 7.0, 0.0, 1.0) : 0.0;
    if (bayer4(p) < spill * 0.6) glass = mix(glass, liq(2.0), 0.45 + spill * 0.3);
    col = glass;
    if (x < front && pc.y >= surf) {
      float d = pc.y - surf;
      float li = 2.0;
      if (d < 1.0) li = 4.0 - step(0.5, h21(vec2(floor(x * 0.5 + t * 3.0), 1.0))) ;
      else {
        // swirling currents running toward the front; eddies roll in them
        float sp = 2.6 + uHot * 2.4 + uLow * 1.5;
        float n = sin(x * 0.23 - t * sp + sin(pc.y * 1.15 + t * 1.7 + x * 0.06) * 1.9);
        float e = sin(length(vec2(fract((x - t * 9.0) / 23.0) * 23.0 - 11.5, (pc.y - cy) * 2.2)) * 1.3 - t * 6.0);
        if (n > 0.78 || (e > 0.86 && d > 1.0)) li = 3.0;
        else if (n < -0.84) li = 1.0;
        // slow spiral vortices drifting down the tube: bright arms round a dark eye
        float cell = 30.0;
        float drift = t * 7.0;
        float vx = (floor((x + drift) / cell) + 0.5) * cell - drift;
        vec2 dv = vec2(x - vx, (pc.y - cy) * 2.4);
        float rr = length(dv);
        float arm = sin(atan(dv.y, dv.x) * 2.0 - rr * 0.5 + t * 3.4) * smoothstep(13.0, 3.0, rr);
        if (arm > 0.6) li = max(li, 3.0);
        else if (rr < 1.6 || arm < -0.72) li = min(li, 1.0);
        if (pc.y > bot - 1.0) li = min(li, 1.0);
        if (d > 1.0 && pc.y < bot - 1.0 && bayer4(p + vec2(floor(t * 4.0), 0.0)) < 0.08) li = max(li - 1.0, 1.0);
      }
      // what lives in the liquid, by family
      float lf;
      if (uFx < 0.5) {
        // EMBERS: hot sparks swept up through the liquid, a dim tail under each, twinkling gold stars in it
        if (riser(pc, 7.0, 11.0, 0.9 + uHot, surf, bot, lf) > 0.5) li = 4.0;
        else if (riser(pc + vec2(0.0, -1.0), 7.0, 11.0, 0.9 + uHot, surf, bot, lf) > 0.5 && lf < 0.85) li = max(li, 3.0);
        float tw = h21(vec2(floor(x / 5.0), floor(pc.y / 3.0)) + floor(t * 6.0));
        if (tw > 0.985 && d > 0.5) li = 4.0;
      } else if (uFx < 1.5) {
        // MURK: the river's silt rolling in dark clouds, weed flecks drifting, slow fat bubbles
        float m = sin(x * 0.09 - t * 0.9 + sin(pc.y * 0.7 + x * 0.05) * 1.4) + sin(x * 0.21 + t * 1.3 - pc.y * 0.4) * 0.6;
        if (m > 0.9 && d > 1.0) li = min(li, bayer4(p) < 0.5 ? 0.0 : 1.0);
        float fl = h21(vec2(floor((x + t * 4.0) / 3.0), floor(pc.y / 2.0)));
        if (fl > 0.975 && d > 1.0) li = 3.0;
        float b0 = riser(pc, 11.0, 21.0, 0.35, surf, bot, lf), b1 = riser(pc + vec2(1.0, 0.0), 11.0, 21.0, 0.35, surf, bot, lf);
        float b2 = riser(pc + vec2(0.0, 1.0), 11.0, 21.0, 0.35, surf, bot, lf);
        if (b0 > 0.5) li = 4.0;
        else if (b1 + b2 > 0.5) li = 3.0;
      } else if (uFx < 2.5) {
        // BUBBLES: streams of bubbles with a lit rim
        if (riser(pc, 6.0, 31.0, 0.8 + uHot, surf, bot, lf) > 0.5) li = 4.0;
        else if (riser(pc + vec2(-1.0, 0.0), 6.0, 31.0, 0.8 + uHot, surf, bot, lf) > 0.5) li = 3.0;
        if (riser(pc, 9.0, 41.0, 1.3, surf, bot, lf) > 0.5) li = 4.0;
      } else if (uFx < 3.5) {
        // MOTES: pale motes drifting and twinkling like dust in moonlight
        float mx = floor((x + t * 3.0) / 6.0), my = floor(pc.y / 2.0);
        float hh = h21(vec2(mx, my));
        if (hh > 0.93 && sin(t * 5.0 + hh * 40.0) > 0.2) li = 4.0;
        if (riser(pc, 10.0, 51.0, 0.5, surf, bot, lf) > 0.5) li = 4.0;
      } else {
        // SAND: grains glittering as they turn in the current
        float g = h21(vec2(floor((x + t * 5.0) / 2.0), floor(pc.y)) + floor(t * 9.0) * 0.37);
        if (g > 0.955 && d > 0.5) li = 4.0;
        else if (g < 0.04) li = min(li, 1.0);
      }
      // the meniscus: a white-hot leading edge with a glint running up and down it, its light ahead of it
      if (x > front - 1.0) li = 4.0;
      else if (x > front - 2.6) li = max(li, 3.0);
      col = liq(li);
      if (x > front - 1.0 && abs(pc.y - (cy + sin(t * 3.1) * (bot - top) * 0.4)) < 1.0) col = vec3(1.0, 0.99, 0.94);
      if (uFlash > 0.0 && x > front - 3.0) col = liq(4.0);
    } else if (x >= front && x < uTrail && pc.y >= top + 1.0) {
      // the chip: what was just lost, white hot at first, then a bruise that drains away from its far end,
      // cut off from the liquid by a dark seam
      float k = clamp((uTrail - x) / max(1.0, uTrail - front), 0.0, 1.0);
      vec3 cc = uHold > 0.0 ? vec3(1.0, 0.97, 0.9) : uChip;
      float sh = pc.y < top + 2.0 ? 1.18 : pc.y > bot - 1.0 ? 0.62 : 0.92 + 0.08 * sin(x * 0.4 - t * 6.0);
      cc *= sh;
      if (x < front + 1.0) cc = ink;
      else if (uHold <= 0.0 && x > uTrail - 2.5 && bayer4(p + floor(t * 8.0)) > 0.55) cc = glass;
      col = cc;
    }
  }
  // the death: cracks run through the glass
  if (uCrack > 0.0 && p.y >= top && p.y <= bot) {
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float ox = uSize.x * (0.08 + 0.16 * fi + 0.05 * h21(vec2(fi, 1.0)));
      float run = (pc.x - ox) * (h21(vec2(fi, 2.0)) > 0.5 ? 1.0 : -1.0);
      if (run < 0.0 || run > uCrack * (10.0 + 14.0 * h21(vec2(fi, 3.0)))) continue;
      float yy = cy + sin(run * 0.7 + fi * 3.0) * (bot - top) * 0.45;
      if (abs(pc.y - yy) < 0.6) col = mod(p.x + p.y, 3.0) < 1.0 ? GL_H : INK;
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const PORT_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uHas, uFlash, uLow, uTime, uIn;
uniform vec3 uRim;
varying vec2 vUv;
void main(){
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.0) discard;
  vec3 col;
  if (uHas > 0.5) {
    // a hair inside the ring, so the print's own edge never shows
    col = texture2D(uTex, (vUv - 0.5) * 0.94 + 0.5).rgb * 1.06;
    // set into the well: a thin crisp shadow under the ring, the family's light catching the top left
    col *= 1.0 - smoothstep(0.86, 1.0, r) * 0.45;
    col += uRim * smoothstep(0.84, 0.97, r) * max(0.0, dot(normalize(q + 1e-4), vec2(-0.6, 0.8))) * 0.55;
    col = mix(col * 0.2, col, uIn);
  } else {
    // waiting for the photograph: an enamel well lit from within by the family's light, slow rays turning
    // in it, on the same crisp pixel grid as the print that will replace it
    vec2 g = (floor(vUv * 34.0) + 0.5) / 34.0 * 2.0 - 1.0;
    float gr = length(g);
    float rays = 0.5 + 0.5 * sin(atan(g.y, g.x) * 8.0 + uTime * 0.7);
    float glow = smoothstep(1.0, 0.0, gr);
    col = mix(vec3(0.05, 0.035, 0.03), uRim * (0.3 + 0.22 * rays * glow), glow * (0.8 + 0.2 * sin(uTime * 1.3)));
    col *= 1.0 - smoothstep(0.78, 1.0, gr) * 0.55;
  }
  col = mix(col, col * vec3(1.4, 0.55, 0.45), uLow * (0.25 + 0.25 * sin(uTime * 8.0)));
  col = mix(col, vec3(1.0), uFlash * 0.55);
  gl_FragColor = vec4(col, 1.0);
}`;

// ======================================================================= one bar
interface Shard {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  wx: number;
  wy: number;
  s: number;
  t: number;
  life: number;
  col: THREE.Color;
  /** gravity (an ember floats up: negative) */
  g: number;
}
const MAX_SHARDS = 180;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const ease = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const easeBack = (x: number) => {
  x = Math.max(0, Math.min(1, x));
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};

class BarInstance {
  readonly root = new THREE.Group();
  private bodyRoot = new THREE.Group();
  private body: THREE.Group | null = null;
  private label: THREE.Group | null = null;
  private labelKey = '';
  private labelMats: THREE.Material[] = [];
  private nameMat: THREE.MeshStandardMaterial | null = null;
  private glintU: GlintU = {
    uGlintM: { value: new THREE.Matrix4() },
    uGlint: { value: new THREE.Vector4(-99, 0.06, 0, 0.0) },
    uGlintCol: { value: new THREE.Color(1.0, 0.86, 0.55) },
  };
  private U: BarU;
  private bodyMat: THREE.MeshStandardMaterial;
  private sealMat: THREE.MeshStandardMaterial;
  private seals: THREE.InstancedMesh | null = null;
  private sealCrack: THREE.InstancedBufferAttribute | null = null;
  private sealState: { f: number; broken: boolean; t: number }[] = [];
  private liquid: THREE.Mesh;
  private liqU: Record<string, THREE.IUniform>;
  private portrait: THREE.Mesh;
  private portU: Record<string, THREE.IUniform>;
  private shardMesh: THREE.InstancedMesh;
  private shards: Shard[] = [];
  private bodyKey = '';
  readonly key: string;
  readonly look: Look;
  /** the medallion's scale (a miniboss keeps it at 1) */
  private medk = 1;
  // state
  private t = 0;
  private intro = 0;
  private out = -1;
  private died = false;
  private shown = 1;
  private trail = 1;
  private hold = 0;
  private lastFrac = -1;
  private flash = 0;
  private shake = 0;
  private lastPhase = 0;
  private stampT = 9;
  private stamp = '';
  private glintT = 0;
  private nextGlint = 1.0;
  private slammed = false;
  private lastA: BossBarAnchor;
  private tubeX0 = 0.13;
  private tubeX1 = 1;
  portraitWanted = true;
  private portIn = 0;
  done = false;
  private rail = false;
  private emberT = 0.5;
  private awayT = 0;

  constructor(private kit: BarKit, a: BossBarAnchor, private scene: THREE.Scene) {
    this.lastA = a;
    this.rail = !!a.rail;
    this.medk = a.mini ? 1 : this.rail ? RAIL_MEDK : MEDK;
    this.key = barKey(a.st);
    this.look = lookOf(a.fam, a.st);
    const heat = new THREE.Color(this.look.heat);
    this.U = {
      uBarInv: { value: new THREE.Matrix4() },
      uForge: { value: new THREE.Vector4(-1, 0.05, 1, 0) },
      uCrumb: { value: new THREE.Vector4(0, 0.016, -0.3, 2) },
      uGlow: { value: new THREE.Vector4(heat.r, heat.g, heat.b, 0) },
      uPulse: { value: 0 },
    };
    this.bodyMat = kit.atlas.clone();
    patchBar(this.bodyMat, this.U);
    this.sealMat = kit.atlas.clone();
    patchSeal(this.sealMat);
    patchBar(this.sealMat, this.U);
    this.root.add(this.bodyRoot);
    // the liquid
    const vec = (c: RGB) => new THREE.Vector3(c[0] / 255, c[1] / 255, c[2] / 255);
    this.liqU = {
      uSize: { value: new THREE.Vector2(100, 10) },
      uSpan: { value: new THREE.Vector2(0, 100) },
      uFront: { value: 0 },
      uTrail: { value: 0 },
      uHold: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uLow: { value: 0 },
      uHot: { value: 0 },
      uCrack: { value: 0 },
      uFill: { value: 0 },
      uLean: { value: 0 },
      uFx: { value: FX[a.fam] },
      uChip: { value: new THREE.Color(CHIP[a.fam]) },
      uA: { value: this.look.liq.map(vec) },
      uB: { value: this.look.hot.map(vec) },
      uCrumb: { value: new THREE.Vector4(0, 2, 0, 0) },
    };
    this.liquid = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({ vertexShader: LIQ_VERT, fragmentShader: LIQ_FRAG, uniforms: this.liqU, toneMapped: false })
    );
    this.liquid.frustumCulled = false;
    this.root.add(this.liquid);
    // the portrait
    this.portU = {
      uTex: { value: null },
      uHas: { value: 0 },
      uFlash: { value: 0 },
      uLow: { value: 0 },
      uTime: { value: 0 },
      uIn: { value: 0 },
      uRim: { value: new THREE.Color(this.look.rim) },
    };
    const PR = kit.meta.PR;
    this.portrait = new THREE.Mesh(new THREE.PlaneGeometry(2 * PR + 0.004, 2 * PR + 0.004), new THREE.ShaderMaterial({ vertexShader: LIQ_VERT, fragmentShader: PORT_FRAG, uniforms: this.portU, toneMapped: false }));
    // (in front of the first segment's channel, which starts under the medallion; still inside the ring's lip)
    this.portrait.position.z = 0.012;
    this.portrait.scale.setScalar(this.medk);
    this.portrait.frustumCulled = false;
    this.root.add(this.portrait);
    // voxel shards
    this.shardMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.35, envMapIntensity: 1 }), MAX_SHARDS);
    (this.shardMesh.material as THREE.MeshStandardMaterial).envMap = UiKit.peek()?.env ?? null;
    this.shardMesh.count = 0;
    this.shardMesh.frustumCulled = false;
    this.shardMesh.setColorAt(0, new THREE.Color());
    this.root.add(this.shardMesh);
    this.lastPhase = a.st.phase ?? 0;
    scene.add(this.root);
    this.build(a);
  }

  // ---------------------------------------------------------------- assembly
  private build(a: BossBarAnchor) {
    const kit = this.kit;
    const M = kit.meta;
    const fam = a.fam;
    const len = Math.round(a.len * 40) / 40;
    const phases = a.st.phases ?? [];
    const mk = this.medk;
    const md = kit.bounds(`bb_${fam}_medal`);
    this.tubeX0 = Math.max(M.MR, md[2]) * mk + 0.004;
    this.tubeX1 = len - 0.02;
    const bk = fam + '|' + len + '|' + phases.join(',');
    if (bk !== this.bodyKey) {
      this.bodyKey = bk;
      if (this.body) disposeMerged(this.body);
      const g = new THREE.Group();
      const med = kit.piece(`bb_${fam}_medal`);
      med.scale.setScalar(mk);
      g.add(med);
      const n = Math.max(1, Math.round(len / M.S));
      const k = len / (n * M.S);
      for (let i = 0; i < n; i++) {
        const p = kit.piece(`bb_${fam}_m`);
        p.position.x = i * M.S * k;
        p.scale.x = k;
        g.add(p);
      }
      const cap = kit.piece(`bb_${fam}_cap`);
      cap.position.x = len;
      g.add(cap);
      for (const f of phases) {
        const s = kit.piece(`bb_${fam}_stub`);
        s.position.x = this.tubeAt(f);
        g.add(s);
      }
      this.body = mergeKit(g);
      for (const c of this.body.children) {
        (c as THREE.Mesh).material = this.bodyMat;
        (c as THREE.Mesh).renderOrder = 1;
      }
      this.bodyRoot.add(this.body);
      // the seals
      if (this.seals) {
        this.seals.geometry.dispose();
        this.seals.removeFromParent();
        this.seals = null;
      }
      if (phases.length) {
        const sp = mergeKit(kit.piece(`bb_${fam}_seal`));
        const geo = ((sp.children[0] as THREE.Mesh)?.geometry ?? new THREE.BufferGeometry()).clone();
        disposeMerged(sp);
        this.sealCrack = new THREE.InstancedBufferAttribute(new Float32Array(phases.length), 1);
        geo.setAttribute('aCrack', this.sealCrack);
        this.seals = new THREE.InstancedMesh(geo, this.sealMat, phases.length);
        this.seals.frustumCulled = false;
        this.seals.renderOrder = 2;
        const ph = a.st.phase ?? 0;
        this.sealState = phases.map((f, i) => ({ f, broken: ph > i, t: 9 }));
        this.root.add(this.seals);
      } else this.sealState = [];
      // the liquid quad: from behind the portrait to under the cap's collar
      const x0 = M.PR * 0.8 * mk, x1 = len - 0.004;
      const hh = M.TH + 0.004;
      this.liquid.position.set((x0 + x1) / 2, 0, 0.0035);
      this.liquid.scale.set(x1 - x0, 2 * hh, 1);
      this.liqX0 = x0;
    }
    this.buildLabel(a);
  }
  private liqX0 = 0;

  /** a fraction of the boss's health -> bar x (kit m) */
  private tubeAt(f: number) {
    return this.tubeX0 + (this.tubeX1 - this.tubeX0) * Math.max(0, Math.min(1, f));
  }

  private buildLabel(a: BossBarAnchor, stamp = '') {
    const kit = UiKit.peek();
    if (!kit) return;
    const M = this.kit.meta;
    const name = a.st.name.toUpperCase();
    const sub = this.rail ? '' : stamp || a.st.title || '';
    const lk = name + '|' + sub + '|' + Math.round(a.len * 40) + (stamp ? '!' : '');
    if (lk === this.labelKey) return;
    this.labelKey = lk;
    if (this.label) disposeMerged(this.label);
    for (const m of this.labelMats) m.dispose();
    this.labelMats = [];
    const g = new THREE.Group();
    // the name stands on the top rail, after the crest: deep-cut gilt letters (a thick carved bevel) in their
    // ink line, over a hard dark drop shadow (the ink silhouettes again, set down-right and behind), so the gold
    // reads crisp against any sky
    const size = this.rail ? 0.082 * this.medk : NAME;
    const nm = kit.text(name, { size, style: 'gilt', own: true, outline: true, depth: 2.2 });
    const shadow = kit.text(name, { size, style: 'ink', outline: true, depth: 0.4 });
    const ol = kit.outlineMaterial();
    const drop: THREE.Object3D[] = [];
    shadow.group.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mm && mm !== ol) drop.push(o);
    });
    for (const o of drop) o.removeFromParent();
    const room = this.rail ? 0.086 * this.medk : this.tubeX1 - this.tubeX0 - 0.04;
    const fit = nm.width > room ? room / nm.width : 1;
    nm.group.scale.set(fit, fit, 1);
    shadow.group.scale.set(fit, fit, 1);
    const off = size * 0.085;
    // (the rail: the rank stands on the star's sunk boss)
    if (this.rail) nm.group.position.set(0, -0.002, 0.04);
    else nm.group.position.set((this.tubeX0 + this.tubeX1) / 2, M.H + 0.016 + NAME / 2, 0.012);
    shadow.group.position.copy(nm.group.position).add(new THREE.Vector3(off * 0.8, -off, -0.006));
    g.add(shadow.group, nm.group);
    let nameMat: THREE.Material | null = null;
    nm.group.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mm && mm !== ol) nameMat ??= mm;
    });
    // the epithet on a dyed silk ribbon hanging under the bar
    let ep: KitText | null = null;
    if (sub) {
      ep = kit.text(stamp ? sub : sub, { size: 0.085, style: stamp ? 'ember' : 'cream', outline: true });
      const tubeL = this.tubeX1 - this.tubeX0;
      const rw = Math.min(tubeL / RIBK - 0.06, ep.width + 0.2);
      const rib = kit.strip('rib', Math.max(0.3, rw));
      const rg = new THREE.Group();
      rg.add(rib.group);
      const tr = rw - 0.14;
      if (ep.width > tr) ep.group.scale.set(tr / ep.width, tr / ep.width, 1);
      ep.group.position.set(0, 0.002, 0.018);
      rg.add(ep.group);
      rg.scale.setScalar(RIBK);
      rg.position.set((this.tubeX0 + this.tubeX1) / 2, -M.H - RIB_H / 2 + 0.014, -0.018);
      g.add(rg);
    }
    const merged = mergeKit(g);
    nm.dispose();
    shadow.dispose();
    ep?.dispose();
    // own materials: the bar's crumble on everything, the name's glint, the ribbon dyed
    const swap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    for (const c of merged.children) {
      const mesh = c as THREE.Mesh;
      const src = mesh.material as THREE.MeshStandardMaterial;
      let m = swap.get(src);
      if (!m) {
        m = src.clone();
        const isName = src === nameMat;
        if (isName) {
          // a deeper, warmer leaf than the kit's (the pale sky washed it to beige): saturated gold in the faces,
          // bright where the bevel catches the key light
          m.color.multiply(new THREE.Color(1.0, 0.84, 0.5));
          m.roughness = Math.min(m.roughness, 0.3);
          m.envMapIntensity = 1.6;
          m.emissive.setRGB(0.2, 0.1, 0.01);
          patchGlint(m, this.glintU);
          this.nameMat = m;
        }
        if (src.side === THREE.DoubleSide || src.name === 'kit_ds') patchRibbon(m, this.look.cloth);
        patchBar(m, this.U, isName);
        swap.set(src, m);
        this.labelMats.push(m);
      }
      mesh.material = m;
      mesh.renderOrder = 3;
    }
    this.label = merged;
    this.root.add(merged);
  }

  // ---------------------------------------------------------------- the portrait
  setPortrait(cv: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    (this.portU.uTex.value as THREE.Texture | null)?.dispose();
    this.portU.uTex.value = t;
    this.portU.uHas.value = 1;
    this.portIn = 0;
    this.portraitWanted = false;
  }

  // ---------------------------------------------------------------- shards
  private burst(x: number, y: number, n: number, cols: number[], o: { spread?: number; up?: number; size?: number; life?: number; z?: number; g?: number; glow?: number } = {}) {
    for (let i = 0; i < n && this.shards.length < MAX_SHARDS; i++) {
      const sp = o.spread ?? 0.6;
      this.shards.push({
        x: x + (Math.random() - 0.5) * 0.02,
        y: y + (Math.random() - 0.5) * 0.02,
        z: (o.z ?? 0.04) + Math.random() * 0.02,
        vx: (Math.random() - 0.5) * sp,
        vy: (o.up ?? 0.5) + Math.random() * 0.5,
        vz: Math.random() * 0.3,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        wx: (Math.random() - 0.5) * 18,
        wy: (Math.random() - 0.5) * 18,
        s: (o.size ?? 0.011) * (0.6 + Math.random() * 0.8),
        t: 0,
        life: (o.life ?? 0.9) * (0.7 + Math.random() * 0.6),
        col: new THREE.Color(cols[(Math.random() * cols.length) | 0]).multiplyScalar(o.glow ?? 1),
        g: o.g ?? 2.6,
      });
    }
  }

  // ---------------------------------------------------------------- the frame
  /** the boss is gone: crumble (it fell) or lift away (it escaped) */
  end() {
    if (this.out >= 0) return;
    this.out = 0;
    this.died = !this.lastA.st.src?.escaped;
    if (this.died) uiSfx('counter_clang', 0.4, 0.55);
  }

  update(dt: number, a: BossBarAnchor | null, s: number, visible: boolean) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    if (a) {
      this.lastA = a;
      this.build(a);
    } else a = this.lastA;
    const st = a.st;
    const M = this.kit.meta;
    const frac = this.out >= 0 && this.died ? 0 : Math.max(0, Math.min(1, st.frac));
    // a cinematic up (the HUD away, the letterbox down): the arrival waits to be forged and a fall waits, cracked,
    // to crumble until the HUD is back, so both are seen (never longer than a long cutscene)
    const away = !visible || cineUp();
    this.awayT = away ? this.awayT + dt : 0;
    const hold = away && this.awayT < 30;
    // ------------------------------------------ arrival: the slam, then the forge
    if (!hold) this.intro = Math.min(1.6, this.intro + dt);
    else if (this.intro < 0.32 && !this.rail) {
      // (a cinematic cut in before the slam: it lands again when the HUD is back)
      this.intro = 0;
      this.slammed = false;
    }
    const drop = this.intro < 0.32 ? 1 - easeBack(this.intro / 0.32) : 0;
    if (!this.slammed && this.intro >= 0.3 && this.rail) this.slammed = true;
    if (!this.slammed && this.intro >= 0.3) {
      this.slammed = true;
      this.shake = 1.4;
      uiSfx('poster_slam', 0.35, 0.8);
      const md = this.kit.bounds(`bb_${a.fam}_medal`);
      for (let x = md[0]; x < a.len; x += 0.08) this.burst(x, -M.H, 2, [0xcdb48a, 0x9c8058, 0x6a5238], { up: 0.25, spread: 0.9, size: 0.009, life: 0.6, z: 0.0 });
    }
    const fk = ease((this.intro - 0.25) / 1.0);
    const md = this.kit.bounds(`bb_${a.fam}_medal`), cp = this.kit.bounds(`bb_${a.fam}_cap`);
    const xa = md[0] * this.medk - 0.05, xb = a.len + cp[2] + 0.05;
    const forging = this.intro < 1.3;
    this.U.uForge.value.set(xa + (xb - xa) * fk, 0.045, forging ? 1 : 0, 0);
    if (forging && fk > 0 && fk < 1 && Math.random() < dt * 40) this.burst(xa + (xb - xa) * fk, (Math.random() - 0.5) * 2 * M.H, 1, [this.look.heat, 0xffe0a0, 0xffffff], { up: 0.35, spread: 0.5, size: 0.006, life: 0.5 });
    // the liquid pours in behind the forge
    const fillX = this.intro < 1.3 ? xa + (xb - xa) * ease((this.intro - 0.45) / 0.95) : 99;
    if (this.intro > 0.55 && !this.glintT && this.nameMat) this.glintT = 0.001;
    // ------------------------------------------ hits, the chip trail
    // (the first reading sets the level: a rail at 0 or a bar rebuilt mid-fight shows no chip from a full start)
    if (this.lastFrac < 0) this.lastFrac = this.shown = this.trail = frac;
    if (this.rail && frac < this.lastFrac - 0.0004) {
      // a rank-up: the rail empties at once in a flash of gold, a shower off the star
      this.flash = 1;
      this.shown = this.trail = frac;
      this.burst(0, 0, 14, this.look.shard, { up: 0.45, spread: 1.2, size: 0.01, life: 0.8, z: 0.05 });
    } else if (this.rail && frac > this.lastFrac + 0.001 && this.intro > 0.5) {
      // reward pouring in: sparks off the climbing front
      this.burst(this.tubeAt(frac), (Math.random() - 0.5) * M.TH, 1 + Math.min(3, ((frac - this.lastFrac) * 80) | 0), [0xfff0b0, 0xffd36b, 0xffffff], { up: 0.35, spread: 0.6, size: 0.007, life: 0.5, z: 0.03 });
    } else if (frac < this.lastFrac - 0.0004 && this.intro > 0.5) {
      const dmg = this.lastFrac - frac;
      this.shake = Math.min(1.4, this.shake + 0.22 + dmg * 16);
      this.flash = 1;
      this.hold = 0.6;
      const fx = this.tubeAt(frac);
      if (Math.random() < 0.6 + dmg * 20) this.burst(fx, (Math.random() - 0.5) * M.TH, 1 + Math.min(4, (dmg * 60) | 0), [rgbHex(this.look.liq[3]), rgbHex(this.look.liq[4]), 0xe8f4f0], { up: 0.3, spread: 0.5, size: 0.007, life: 0.45, z: 0.03 });
    }
    if (frac > this.lastFrac) this.trail = Math.max(this.trail, frac);
    this.lastFrac = frac;
    this.shown += (frac - this.shown) * Math.min(1, dt * 14);
    this.hold -= dt;
    if (this.hold <= 0) this.trail = Math.max(this.shown, this.trail - dt * 0.3);
    if (this.trail < this.shown) this.trail = this.shown;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.shake = Math.max(0, this.shake - dt * 3.4);
    // ------------------------------------------ phases: seals crack as the liquid nears, then shatter
    const ph = st.phase ?? 0;
    const nph = this.sealState.length;
    if (ph > this.lastPhase) {
      this.lastPhase = ph;
      this.stampT = 0;
      const last = ph >= Math.max(nph, 1);
      this.stamp = last ? 'ENRAGED' : 'PHASE ' + (ROMAN[ph] ?? String(ph + 1));
      this.shake = 2;
      this.glintT = 0.001;
      uiSfx('counter_clang', 0.45, 0.6);
      this.buildLabel(a, this.stamp);
    }
    if (this.stampT < 9) {
      this.stampT += dt;
      if (this.stampT > 2.2) {
        this.stampT = 9;
        this.buildLabel(a);
      }
    }
    if (this.seals && this.sealCrack) {
      const m4 = new THREE.Matrix4();
      this.sealState.forEach((sl, i) => {
        const x = this.tubeAt(sl.f);
        let crack = Math.max(0, Math.min(0.75, (sl.f + 0.07 - frac) / 0.07)) * 0.75;
        let sc = 1;
        if (ph > i && !sl.broken) {
          sl.broken = true;
          sl.t = 0;
          uiSfx('gem_chime', 0.35, 0.7);
        }
        if (sl.broken) {
          sl.t += dt;
          crack = 1;
          if (sl.t < 0.22) sc = 1 + Math.sin(sl.t * 90) * 0.06;
          else {
            if (sl.t - dt < 0.22) {
              this.burst(x, 0, 26, [...this.look.shard, rgbHex(this.look.liq[3])], { up: 0.55, spread: 1.0, size: 0.012, life: 1.0, z: 0.05 });
              this.shake = Math.max(this.shake, 1.6);
            }
            sc = 0;
          }
        }
        if (this.out >= 0) sc = 0;
        this.sealCrack!.setX(i, crack);
        m4.makeScale(sc, sc, sc).setPosition(x, 0, 0);
        this.seals!.setMatrixAt(i, m4);
      });
      this.sealCrack.needsUpdate = true;
      this.seals.instanceMatrix.needsUpdate = true;
    }
    const hot = nph > 0 && ph >= nph ? 1 : 0;
    const low = this.shown < 0.25 && !this.rail ? 1 : 0;
    const pulse = (hot || low) && this.out < 0 ? 0.5 + 0.5 * Math.sin(this.t * 7.5) : 0;
    // ------------------------------------------ the end: crumble or lift away
    let lift = 0, sag = 0;
    if (this.out >= 0) {
      if (!(hold && this.out > 0.3)) this.out += dt;
      if (this.died) {
        const k = Math.max(0, (this.out - 0.35) / 1.4);
        this.U.uCrumb.value.set(k, 0.018, xa, xb);
        this.liqU.uCrumb.value.set(k, 2, 0, 0);
        this.liqU.uCrack.value = Math.min(1, this.out / 0.35);
        sag = ease(k) * 0.06;
        if (k > 0 && k < 1) {
          const thr = k * 1.45;
          const n = Math.min(6, Math.ceil(dt * 120));
          for (let i = 0; i < n; i++) {
            const u = Math.max(0, Math.min(1, (thr - Math.random() * 0.15 - 1) / -0.45 + (Math.random() - 0.5) * 0.3));
            const x = xa + (xb - xa) * (1 - u) * (thr < 1 ? 1 : Math.random());
            this.burst(x, (Math.random() - 0.5) * 2.4 * M.H, 1, this.look.shard, { up: 0.1, spread: 0.4, size: 0.014, life: 1.1, z: 0.02 });
          }
        }
        if (this.out > 2.6) this.done = true;
      } else {
        lift = ease(this.out / 0.6);
        if (this.out > 0.7) this.done = true;
      }
    }
    // ------------------------------------------ the glint along the name
    if (this.glintT > 0) {
      this.glintT += dt;
      const g = this.glintU.uGlint.value;
      g.x = -0.1 + this.glintT * 1.6;
      g.z = 1.6;
      if (this.glintT > 1.4) {
        this.glintT = 0;
        g.z = 0;
        this.nextGlint = 5 + Math.random() * 4;
      }
    } else if (this.out < 0) {
      this.nextGlint -= dt;
      if (this.nextGlint <= 0) this.glintT = 0.001;
    }
    // ------------------------------------------ place it
    const sh = this.shake * s;
    const px = a.mx * s + (Math.random() - 0.5) * 3 * sh;
    const py = -(a.my - drop * 70 - lift * (a.bottom + 30)) * s + (Math.random() - 0.5) * 2.4 * sh;
    this.root.position.set(px, py, 0);
    const SC = a.sc * s;
    const squash = this.intro > 0.28 && this.intro < 0.5 ? 1 - Math.sin(((this.intro - 0.28) / 0.22) * Math.PI) * 0.08 : 1;
    this.root.scale.set(SC, SC * squash, SC);
    this.root.rotation.set(-0.12 + Math.sin(this.t * 0.7) * 0.015, Math.sin(this.t * 0.5) * 0.02, -sag - this.shake * 0.006 * Math.sin(this.t * 40));
    this.root.visible = visible || this.out >= 0;
    this.root.updateMatrixWorld(true);
    this.U.uBarInv.value.copy(this.root.matrixWorld).invert();
    if (this.nameMat && this.label) this.glintU.uGlintM.value.copy(this.label.matrixWorld).invert();
    this.U.uGlow.value.w = this.flash * 0.18;
    this.U.uPulse.value = pulse * (hot ? 1 : 0.6);
    // ------------------------------------------ the liquid
    const L0 = this.liqX0;
    const qw = this.liquid.scale.x;
    const toPx = (x: number) => ((x - L0) / qw) * qw * a.sc;
    const lu = this.liqU;
    lu.uSize.value.set(Math.max(4, qw * a.sc), Math.max(6, Math.round(this.liquid.scale.y * a.sc)));
    lu.uSpan.value.set(toPx(this.tubeX0), toPx(this.tubeX1));
    lu.uFront.value = toPx(this.tubeAt(this.intro < 1.3 ? Math.min(this.shown, 1) : this.shown));
    lu.uTrail.value = toPx(this.tubeAt(this.trail));
    lu.uFill.value = toPx(fillX);
    lu.uHold.value = this.hold > 0.18 ? 1 : 0;
    lu.uTime.value = this.t;
    lu.uFlash.value = this.flash;
    lu.uLow.value = low * (this.out < 0 ? 1 : 0);
    lu.uHot.value += (hot - lu.uHot.value) * Math.min(1, dt * 3);
    lu.uLean.value = Math.max(-1, Math.min(1, (this.trail - this.shown) * 20));
    this.liquid.visible = fillX > this.tubeX0 - 0.1;
    // the hot families throw embers off the meniscus, a few a second (more when it boils)
    if (FX[a.fam] === 0 && !this.rail && this.out < 0 && this.intro > 1.3 && this.shown > 0.004) {
      this.emberT -= dt * (1 + hot * 1.5 + low);
      if (this.emberT <= 0) {
        this.emberT = 0.16 + Math.random() * 0.3;
        const lk = hot ? this.look.hot : this.look.liq;
        this.burst(this.tubeAt(this.shown) - 0.006, (Math.random() - 0.3) * M.TH, 1, [rgbHex(lk[4]), rgbHex(lk[3]), rgbHex(lk[3])], { up: 0.12, spread: 0.18, size: 0.0065, life: 0.9, z: 0.05, g: -0.35, glow: 1.9 });
      }
    }
    // ------------------------------------------ the portrait
    this.portIn = Math.min(1, this.portIn + dt * 1.5);
    this.portU.uIn.value = this.portIn;
    this.portU.uTime.value = this.t;
    this.portU.uFlash.value = this.flash * 0.5;
    this.portU.uLow.value = Math.max(low, hot) * (this.out < 0 ? 1 : 0);
    this.portrait.visible = this.U.uForge.value.x > -0.1 || !forging;
    if (this.out >= 0 && this.died) this.portrait.visible = this.out < 0.9;
    if (this.rail) this.portrait.visible = false;
    // ------------------------------------------ shards (bar space)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc3 = new THREE.Vector3();
    let n = 0;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const p = this.shards[i];
      p.t += dt;
      if (p.t > p.life) {
        this.shards.splice(i, 1);
        continue;
      }
      p.vy -= p.g * dt;
      if (p.g < 0) p.vx *= 1 - dt * 1.5;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.wx * dt;
      p.ry += p.wy * dt;
    }
    for (const p of this.shards) {
      const k = Math.min(1, (p.life - p.t) * 4);
      m4.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx, p.ry, 0)), sc3.setScalar(p.s * k));
      this.shardMesh.setMatrixAt(n, m4);
      this.shardMesh.setColorAt(n, p.col);
      n++;
    }
    this.shardMesh.count = n;
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;
    this.shardMesh.visible = n > 0;
  }

  dispose() {
    if (this.body) disposeMerged(this.body);
    if (this.label) disposeMerged(this.label);
    for (const m of this.labelMats) m.dispose();
    this.bodyMat.dispose();
    this.sealMat.dispose();
    this.seals?.geometry.dispose();
    this.liquid.geometry.dispose();
    (this.liquid.material as THREE.Material).dispose();
    (this.portU.uTex.value as THREE.Texture | null)?.dispose();
    this.portrait.geometry.dispose();
    (this.portrait.material as THREE.Material).dispose();
    this.shardMesh.geometry.dispose();
    (this.shardMesh.material as THREE.Material).dispose();
    this.root.removeFromParent();
  }
}

const rgbHex = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2];
/** the engine's cinematic letterbox is down */
const cineUp = () => {
  const h = (window as unknown as { __engine?: { barTop?: HTMLElement } }).__engine?.barTop?.style.height;
  return !!h && parseFloat(h) > 0.5;
};
const barKey = (st: BossBarState) => `${st.id ?? 0}|${st.name}`;

// ======================================================================= the portrait photograph
const PORT_PX = 60;

/** a cinematic head-and-shoulders photograph of the boss's own rig */
function portraitShot(geo: RigGeo, look: Look, mat: VoxelMaterial): { shot: Shot; rig: RigInstance } {
  const rig = new RigInstance(geo, { material: mat, castShadow: true });
  const ex = (geo.spec.meta?.defaultExpression as string) ?? 'angry';
  try {
    rig.setExpression(ex);
  } catch {
    /* no expressions */
  }
  const root = new THREE.Group();
  root.add(rig.root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  rig.root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) box.expandByObject(o);
  });
  const size = box.getSize(new THREE.Vector3());
  const ctr = box.getCenter(new THREE.Vector3());
  // (a ship has no head: its prow is its face)
  const head = rig.nodes['head'] ?? rig.nodes['skull'] ?? rig.nodes['bow'] ?? null;
  // the head's own box (its skull, jaw, eyes and crown): a tight hero crop on the face
  const hb = new THREE.Box3();
  head?.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) hb.expandByObject(o);
  });
  let focus: THREE.Vector3, span: number;
  if (head && !hb.isEmpty()) {
    const hs = hb.getSize(new THREE.Vector3());
    const hc = hb.getCenter(new THREE.Vector3());
    // the face fills the well: a little of the crown and the jaw cut by the ring, never the whole body
    span = Math.max(0.35, Math.min(Math.max(size.x, size.y, size.z) * 0.5, Math.max(hs.y, hs.x * 0.85, hs.z * 0.6) * 1.12));
    focus = new THREE.Vector3(hc.x, hc.y - span * 0.04, hc.z);
  } else {
    span = Math.max(size.y, Math.max(size.x, size.z) * 0.6) * 0.62;
    focus = new THREE.Vector3(ctr.x, box.max.y - span * 0.52, ctr.z);
  }
  // a hero angle: a little low, three-quarters, looking up into the light
  const yaw = 0.5;
  const d = span * 3.4;
  const cam: [number, number, number] = [focus.x + Math.sin(yaw) * d, focus.y - span * 0.2, focus.z + Math.cos(yaw) * d];
  const fov = (2 * Math.atan((span * 0.54) / d) * 180) / Math.PI;
  const shot: Shot = {
    root,
    cam: { pos: cam, look: [focus.x, focus.y + span * 0.02, focus.z], fov },
    // (a bright sky behind the head: a dark face still cuts a clean silhouette against it)
    sky: { zenith: look.sky[1], mid: look.sky[2], horizon: look.sky[2], ground: look.sky[0], sunDir: [-0.5, 0.25, -1], sunColor: look.rim, sunSize: 0, sunGlow: 1.0, sunGain: 1.6, gain: 1.2 },
    // a bright key on the face, a hard coloured rim cutting the silhouette off the sky, a kicker on the far cheek
    key: { dir: [-0.5, 0.7, 0.75], color: 0xfff0d8, intensity: 3.8, center: [focus.x, focus.y, focus.z], radius: span },
    hemi: { sky: look.sky[2], ground: 0x3a2a18, intensity: 0.9 },
    rim: { dir: [0.8, 0.55, -0.85], color: look.rim, intensity: 7.0 },
    kicker: { dir: [-0.9, 0.15, -0.6], color: look.rim, intensity: 2.6 },
    grade: { exposure: 1.28, contrast: 1.14, sat: 1.18, vignette: 0.2, bloom: [0.32, 0.3, 1.2], grain: 0 },
    ink: { thick: 1.0 },
    env: 0.35,
    cine: { teal: 0.35, punch: 1, hatch: 0.35, colors: 48, grain: 0.02, fringe: 0, haze: { density: 0.01 } },
    display: 'screen',
  };
  return { shot, rig };
}

// ======================================================================= the HUD's boss bar
export class BossBar3D {
  private bar: BarInstance | null = null;
  private going: BarInstance[] = [];
  private job: { key: string; it: Generator<void, HTMLCanvasElement, void>; studio: CardStudio; mat: THREE.Material; bar: BarInstance } | null = null;
  private waitKey = '';
  private geo: RigGeo | null = null;
  private seen = 0;
  /** true while it owns the boss's bar (Hud skips the painted one) */
  get ready() {
    return !!BarKit.loaded && !!UiKit.peek();
  }

  constructor(private scene: THREE.Scene) {
    void BarKit.load();
  }

  update(dt: number, a: BossBarAnchor | null, s: number, visible: boolean) {
    const kit = BarKit.loaded;
    if (a && kit) {
      const key = barKey(a.st);
      if (this.bar && this.bar.key !== key) {
        this.bar.end();
        this.going.push(this.bar);
        this.bar = null;
      }
      if (!this.bar) {
        this.bar = new BarInstance(kit, a, this.scene);
        this.seen = 0;
      }
      this.geo = a.st.geo ?? null;
      this.seen += dt;
    } else if (this.bar) {
      this.bar.end();
      this.going.push(this.bar);
      this.bar = null;
    }
    this.bar?.update(dt, a, s, visible);
    for (let i = this.going.length - 1; i >= 0; i--) {
      const b = this.going[i];
      b.update(dt, null, s, visible);
      if (b.done) {
        b.dispose();
        this.going.splice(i, 1);
      }
    }
  }

  /** the portrait: from the print store, else photographed a slice a frame once the bar has landed */
  pump(r: THREE.WebGLRenderer) {
    const bar = this.bar;
    if (this.job) {
      if (this.job.bar !== bar) return this.endJob();
      const t0 = performance.now();
      try {
        let res = this.job.it.next();
        while (!res.done && performance.now() - t0 < 4) res = this.job.it.next();
        if (res.done) {
          Prints.put(this.job.key, res.value);
          bar?.setPortrait(res.value);
          this.endJob();
        }
      } catch (e) {
        console.warn('[bossbar] portrait failed', e);
        if (bar) bar.portraitWanted = false;
        this.endJob();
      }
      return;
    }
    if (!bar || !bar.portraitWanted || !this.geo || this.seen < 1.4) return;
    const geo = this.geo;
    const nm = String(geo.spec.name ?? '');
    // a boss still wearing its placeholder rig waits for the real one
    if (/placeholder|pending/i.test(nm) && this.seen < 25) return;
    const key = Prints.key('bossbar2', nm, bar.key.split('|')[1] ?? '', PORT_PX);
    const hit = Prints.get(key);
    if (hit) return bar.setPortrait(hit);
    if (this.waitKey === key) return;
    this.waitKey = key;
    void Prints.load(key).then((cv) => {
      if (this.bar !== bar) return;
      if (cv) return bar.setPortrait(cv);
      if (this.job) return;
      try {
        const mat = makeVoxelMaterial({ fog: false });
        const { shot } = portraitShot(geo, bar.look, mat);
        const studio = new CardStudio(r);
        this.job = { key, it: studio.shootSteps(shot, PORT_PX, PORT_PX, 3), studio, mat, bar };
      } catch (e) {
        console.warn('[bossbar] portrait setup failed', e);
        bar.portraitWanted = false;
      }
    });
  }

  private endJob() {
    if (!this.job) return;
    this.job.studio.dispose();
    this.job.mat.dispose();
    this.job = null;
  }

  dispose() {
    this.endJob();
    this.bar?.dispose();
    for (const b of this.going) b.dispose();
    this.going = [];
    this.bar = null;
  }
}

// ======================================================================= the bounty rail
/** where the HUD's bounty rail sits (HUD px): the star medallion's centre, the plank's length, the rank and the
 * share of the way to the next rank */
export interface RailAnchor {
  x: number;
  y: number;
  /** HUD px across the star medallion */
  d: number;
  /** HUD px from the medallion's centre to the cap */
  len: number;
  rank: number;
  frac: number;
}

/** the kit's medallion radius (kit m), once the pieces are in */
export const railReady = () => !!BarKit.loaded && !!UiKit.peek();

/** the bounty rail's extent (HUD px): its star medallion's left and top edges and its cap's right end */
export function railExtent(a: RailAnchor) {
  const kit = BarKit.loaded;
  if (!kit) return { left: a.x - a.d / 2, top: a.y - a.d / 2, right: a.x + a.len + 18 };
  const sc = a.d / (2 * kit.meta.MR);
  const md = kit.bounds('bb_star_medal');
  return { left: a.x + md[0] * RAIL_MEDK * sc, top: a.y - md[3] * RAIL_MEDK * sc, right: a.x + a.len + kit.bounds('bb_star_cap')[2] * sc };
}

/**
 * THE BOUNTY RAIL (top left of the HUD): the boss bar's machinery on the 'star' pieces (boss_bars.glb): a
 * carved gilt plank with rope rails and lapis and carnelian cells, a pressed tin star with ball tips pinned on
 * its medallion over two crossed revolver barrels, the rank in gilt on the star's sunk boss, and molten reward
 * gold in the glass that climbs to the next rank (sparks off the front as money comes in; a rank-up empties
 * it in a flash and a shower off the star). Forges in once when the HUD first shows.
 */
export class BountyRail3D {
  private bar: BarInstance | null = null;
  constructor(private scene: THREE.Scene) {
    void BarKit.load();
  }
  update(dt: number, a: RailAnchor | null, s: number, visible: boolean) {
    const kit = BarKit.loaded;
    if (!kit || !a || !UiKit.peek()) {
      if (this.bar) this.bar.root.visible = false;
      return;
    }
    const sc = a.d / (2 * kit.meta.MR);
    const st: BossBarState = { name: String(a.rank), frac: Math.max(0, Math.min(1, a.frac)) };
    const anc: BossBarAnchor = { st, fam: 'star', mini: false, rail: true, mx: a.x, my: a.y, sc, len: Math.max(0.3, a.len / sc), top: a.y - a.d / 2, bottom: a.y + a.d / 2 };
    if (!this.bar) this.bar = new BarInstance(kit, anc, this.scene);
    this.bar.update(dt, anc, s, visible);
  }
  dispose() {
    this.bar?.dispose();
    this.bar = null;
  }
}
