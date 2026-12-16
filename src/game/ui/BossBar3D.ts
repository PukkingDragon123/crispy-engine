// THE BOSS BAR, LIVE: every boss gets its own hand-made bar in the 3D HUD layer, built from the Blender pieces in
// models/ui/boss_bars.glb (tools/blender/boss_bars.py) and merged into a few draw calls.
//
//  • the NAME is the hero: big 3D Alagard letters centred over the bar, carved deep, in the family's metal (gilt,
//    silver, green bronze, red gold...) with an ink line and a hard drop shadow, a glint sweeping them and a faint
//    glow of the family's light; the epithet in small cream letters under the bar
//  • the BODY: a slim, long casing (a bead and a moulded lip each side of a glass tube, an inlay band between) in the
//    family's materials, a living sculpted finial at each end that moves in the vertex shader (one draw call):
//    Ra's falcon wings flare and his rays burst, Sebek's bronze jaw snaps on big hits and his tail sways, the
//    warship's ram and swinging anchor (its rivets pop), Khonsu's crescent rocks round a breathing moon, Cleopatra's
//    cobras rear and strike, the Set beasts toss their heads, the sphinx's paws flex their claws, the Olm's crystals
//    pulse, the thorns bristle, the lotus opens; the rest share a plainer casing with spear points and a swinging ring
//  • the HEALTH: a glass tube of swirling liquid in the boss's colour, drawn on the HUD's pixel grid (currents,
//    bubbles or embers or murk, a wobbling meniscus); a lagging chip trail, a hit flash
//  • PHASE GEMS: cut stones set across the casing at the boss's thresholds; they crack as the liquid nears them and
//    shatter when the phase breaks: a shockwave ripples along the bar, the finials flare, the name flashes
//  • low health: an ominous pulse, heat shimmering off the tube and through the name
//  • on arrival the bar slams down and is forged left to right (a molten seam), the finials unfold and the liquid
//    pours in; when the boss falls it cracks and crumbles away in voxel chunks; an escape lifts it out of sight
// Hud lays it out (bossBarLayout, HUD px); Hud3D draws it (update).
import * as THREE from 'three';
import { UiKit, mergeKit, disposeMerged, patchGlint, type GlintU, type KitText } from './kit/UiKit';
import { bossTheme, type BossBarState } from './BossBar';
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
  /** the heat colour of the forge seam, the crumble edges, the name's glow and the shimmer */
  heat: number;
  /** shard colours (the body's materials) */
  shard: number[];
  /** the phase gems' stone */
  gem: number;
  /** the name's metal: a tint and how far the gilt takes it (0 keeps the gold) */
  metal: [number, number, number, number];
}
const L = (liq: RGB[], hot: RGB[], heat: number, shard: number[], gem: number, metal: Look['metal']): Look => ({ liq, hot, heat, shard, gem, metal });
const GOLD: Look['metal'] = [1, 1, 1, 0];
/** what lives in each family's liquid: 0 embers and sparks, 1 river murk, 2 bubbles, 3 motes, 4 glittering sand */
const FX: Record<BarFam, number> = { sun: 0, moon: 3, cobra: 2, croc: 1, set: 0, sphinx: 4, iron: 0, cave: 3, thorn: 0, oasis: 2, mini: 0, star: 0 };
/** the chip trail's bruise: a colour that stands off the liquid (bone white on the red liquids, crimson on the rest) */
const CHIP: Record<BarFam, number> = { sun: 0xe0362a, moon: 0xe0362a, cobra: 0xfff0d0, croc: 0xe0362a, set: 0xfff0d0, sphinx: 0xe0362a, iron: 0xfff0d0, cave: 0xe0362a, thorn: 0xfff0d0, oasis: 0xe0362a, mini: 0xe0362a, star: 0xffffff };
const HOT_RED: RGB[] = [[60, 6, 4], [150, 20, 12], [226, 60, 26], [255, 150, 60], [255, 236, 190]];
const LOOKS: Record<BarFam, Look> = {
  sun: L([[96, 30, 4], [196, 84, 10], [246, 152, 28], [255, 214, 92], [255, 250, 214]], HOT_RED, 0xff8a24, [0xf4c84a, 0xdaa42e, 0xb0781c, 0xff9a2a], 0xd25e26, GOLD),
  moon: L([[18, 24, 74], [44, 74, 168], [112, 156, 232], [196, 220, 255], [246, 250, 255]], [[40, 12, 70], [96, 40, 168], [168, 110, 240], [226, 196, 255], [255, 248, 255]], 0x9cc8ff, [0xc6ccdc, 0x96a0b6, 0x2a4690, 0xf6f8ff], 0x4064b4, [0.84, 0.9, 1.08, 1]),
  cobra: L([[72, 8, 18], [150, 22, 34], [216, 64, 52], [250, 142, 96], [255, 228, 196]], [[40, 10, 60], [110, 24, 96], [200, 60, 120], [255, 150, 170], [255, 236, 240]], 0xffb050, [0xf4c84a, 0x2a4690, 0xac3e18, 0x46b496], 0x46b496, GOLD),
  croc: L([[10, 38, 22], [28, 88, 40], [70, 150, 58], [152, 212, 92], [228, 250, 192]], [[60, 40, 6], [140, 100, 14], [214, 170, 30], [250, 226, 90], [255, 250, 210]], 0xd8c040, [0x6e8236, 0x4c622a, 0xd2c4a4, 0x328a6e], 0xd25e26, [0.84, 1.0, 0.5, 0.32]),
  set: L([[52, 6, 6], [122, 14, 12], [196, 36, 24], [250, 98, 60], [255, 212, 172]], [[30, 4, 20], [96, 10, 40], [190, 30, 70], [255, 110, 120], [255, 220, 226]], 0xff5a2a, [0x80281a, 0xa23c26, 0x5c1a12, 0xf4c84a], 0xcc4430, [1.08, 0.7, 0.5, 0.5]),
  sphinx: L([[70, 40, 10], [150, 98, 30], [214, 162, 70], [244, 214, 132], [255, 248, 216]], HOT_RED, 0xffb040, [0xcca874, 0xb08c5c, 0x8e6a44, 0x4064b4], 0x4064b4, [1.04, 0.9, 0.66, 0.3]),
  iron: L([[60, 14, 4], [160, 50, 10], [240, 112, 24], [255, 182, 70], [255, 242, 196]], [[80, 10, 4], [200, 40, 10], [255, 110, 30], [255, 200, 90], [255, 255, 230]], 0xff7a1e, [0x404048, 0x585862, 0xb8862c, 0x9c7c4a], 0xd25e26, [1.02, 0.86, 0.62, 0.25]),
  cave: L([[34, 26, 66], [84, 76, 156], [146, 168, 228], [204, 238, 250], [246, 255, 255]], [[60, 16, 60], [150, 40, 120], [230, 110, 180], [255, 190, 220], [255, 244, 250]], 0x9ad8ff, [0xc2bec4, 0xa09ca6, 0x4494d0, 0xb2eafa], 0x76c6ec, [0.84, 0.96, 1.06, 0.9]),
  thorn: L([[52, 8, 8], [122, 18, 16], [192, 42, 30], [238, 104, 82], [255, 204, 184]], HOT_RED, 0xff6a2a, [0x885022, 0xaa6e34, 0x845c32, 0xd0ae78], 0xcc4430, [1.06, 0.82, 0.56, 0.4]),
  oasis: L([[6, 40, 52], [16, 100, 112], [40, 170, 170], [120, 230, 210], [222, 255, 246]], [[6, 60, 30], [20, 130, 70], [60, 200, 120], [160, 250, 190], [236, 255, 240]], 0x7cf2d4, [0xcca874, 0x46b496, 0xe494aa, 0xf4c84a], 0x46b496, [0.92, 1.0, 0.86, 0.2]),
  mini: L([[70, 30, 8], [150, 70, 16], [214, 132, 40], [246, 200, 100], [255, 246, 212]], HOT_RED, 0xff8a2a, [0x404048, 0x585862, 0xb8862c, 0xdcaa40], 0xd25e26, GOLD),
  // the bounty rail: molten reward gold
  star: L([[92, 52, 6], [178, 112, 14], [236, 176, 40], [255, 226, 112], [255, 252, 224]], HOT_RED, 0xffc040, [0xf4c84a, 0xdaa42e, 0xc6ccd4, 0xfff0b0], 0xd25e26, GOLD),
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
  /** the bounty rail's (taller) body and medallion */
  H: number;
  TH: number;
  S: number;
  PR: number;
  MR: number;
  /** a boss's slim casing */
  BH: number;
  BTH: number;
  BS: number;
  bounds: Record<string, [number, number, number, number]>;
  /** each living part's pivot, in its piece's frame */
  rig: Record<string, [number, number]>;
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
  has(name: string) {
    return this.nodes.has(name);
  }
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
  /** a finial's whole extent with its living parts (bar space from its end: the left one reaches into -x) */
  end(fam: BarFam, side: 'l' | 'r'): [number, number, number, number] {
    const own = side === 'l' && this.has(`bb_${fam}_l`);
    const base = own ? `bb_${fam}_l` : `bb_${fam}_r`;
    const b: [number, number, number, number] = [9, 9, -9, -9];
    for (const p of PARTS) {
      if (!this.has(base + p)) continue;
      const q = this.bounds(base + p);
      b[0] = Math.min(b[0], q[0]);
      b[1] = Math.min(b[1], q[1]);
      b[2] = Math.max(b[2], q[2]);
      b[3] = Math.max(b[3], q[3]);
    }
    return side === 'l' && !own ? [-b[2], b[1], -b[0], b[3]] : b;
  }
}
const PARTS = ['', '_a', '_b', '_c'];

// ======================================================================= layout (Hud, HUD px)
const NAME = 0.094; // the name's cap height (kit m)
const NAME_GAP = 0.022; // from the casing's top to the letters' foot
const EPI = 0.041; // the epithet's cap height
const BAR_PX = 165; // HUD px per kit metre on a boss's bar (k = 1)
const HAZE = 0.06; // the shimmer's reach over the tube (kit m)
const RAIL_MEDK = 1.2; // the bounty rail's star medallion over its plank
const NAME_RAIL = 0.082;

export interface BossBarAnchor {
  st: BossBarState;
  fam: BarFam;
  mini: boolean;
  /** the casing's start (a boss) or the medallion's centre (the rail), HUD px, and HUD px per kit metre */
  mx: number;
  my: number;
  sc: number;
  /** the body's length (kit m) */
  len: number;
  top: number;
  bottom: number;
  /** the whole bar's left and right ends and its centre (HUD px; the finials included) */
  x0?: number;
  x1?: number;
  cx?: number;
  /** the HUD's bounty rail, not a boss: the rank on the star, no name, epithet or gems; money pouring in
   * sparkles, a rank-up empties it with a flash */
  rail?: boolean;
}

/**
 * where the bar goes (null until its pieces have loaded: the painted bar stands in). About 55% of the screen
 * wide at the top centre; it keeps clear of the bounty rail on the left (room: twice the distance from cx to the
 * rail's right end), sliding a little right of centre when it must, and drops under the rail when there is no room
 */
export function bossBarLayout(st: BossBarState, cx: number, y: number, W: number, k: number, room: number, below: number): BossBarAnchor | null {
  const kit = BarKit.loaded;
  if (!kit || !UiKit.peek()) {
    void BarKit.load();
    return null;
  }
  const fam = bossFamily(st);
  const mini = fam === 'mini';
  const M = kit.meta;
  const sc = BAR_PX * k;
  const E0 = kit.end(fam, 'l'), E1 = kit.end(fam, 'r');
  const margin = 8;
  let lo = cx - room / 2, hi = W - margin;
  if (hi - lo < 230) {
    y = below;
    lo = margin;
  }
  const bw = Math.min(Math.round(W * (mini ? 0.47 : 0.55)), hi - lo);
  let c = cx;
  if (c - bw / 2 < lo) c = lo + bw / 2;
  if (c + bw / 2 > hi) c = hi - bw / 2;
  const left = -E0[0] * sc, right = E1[2] * sc;
  const len = Math.max(0.6, (bw - left - right) / sc);
  const span = left + len * sc + right;
  const up = Math.max(E0[3], E1[3], M.BH + NAME_GAP + NAME + 0.012) * sc;
  const down = Math.max(-E0[1], -E1[1], M.BH + 0.012 + EPI + 0.006) * sc;
  const my = Math.round(y + 2 + up);
  const x0 = c - span / 2;
  return { st, fam, mini, mx: Math.round(x0 + left), my, sc, len, top: my - up, bottom: Math.round(my + down), x0: Math.round(x0), x1: Math.round(x0 + span), cx: Math.round(c) };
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
  /** the phase-break shockwave: x its origin, y how far it has run (kit m), z its swell, w its glow */
  uWave: { value: THREE.Vector4 };
  /** the living parts: their pivots (xy) and poses (angle, scale, dx, dy) */
  uRigP: { value: THREE.Vector4[] };
  uRigA: { value: THREE.Vector4[] };
  /** the heat shimmer through the name (0..1) and the clock */
  uHaze: { value: number };
  uT: { value: number };
  /** the name's metal: rgb tint, a: how far */
  uTint: { value: THREE.Vector4 };
}
const NRIG = 6;

/** dye nothing; the body's forge seam, crumble, flash, shockwave and (rig) living parts, on a standard material.
 * rig: the merged casing (its aRig attribute: which living part a vertex rides); name: the hero letters (their
 * metal tint and the heat shimmer) */
function patchBar(m: THREE.MeshStandardMaterial, U: BarU, o: { rig?: boolean; name?: boolean; glint?: boolean } = {}) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    let vs = sh.vertexShader.replace(
      '#include <common>',
      `#include <common>
varying vec3 vBarP;
uniform mat4 uBarInv;
uniform vec4 uWave;
uniform float uHaze, uT;
${o.rig ? 'attribute vec3 aRig;\nuniform vec4 uRigP[' + NRIG + '];\nuniform vec4 uRigA[' + NRIG + '];' : ''}
vec2 bbRot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }`
    );
    if (o.rig)
      vs = vs
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
  int bbId = int(aRig.x + 0.5) - 1;
  if (bbId >= 0) objectNormal.xy = bbRot(objectNormal.xy, uRigA[bbId].x);`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  if (bbId >= 0) {
    vec4 bbP = uRigP[bbId];
    vec4 bbA = uRigA[bbId];
    transformed.xy = bbP.xy + bbRot(transformed.xy - bbP.xy, bbA.x) * bbA.y + bbA.zw;
    transformed.z *= mix(1.0, bbA.y, 0.5);
  }
  {
    // the shockwave swells the casing as it runs out both ways from the broken gem
    float wd = (abs(transformed.x - uWave.x) - uWave.y) / 0.07;
    float we = exp(-wd * wd) * uWave.z;
    transformed.y *= 1.0 + we;
    transformed.z += we * 0.03;
  }`
        );
    if (o.name)
      vs = vs.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  // heat shimmering through the letters
  transformed.x += sin(transformed.y * 150.0 + uT * 9.0) * uHaze * 0.0055;
  transformed.y += sin(transformed.x * 60.0 - uT * 7.0) * uHaze * 0.002;`
      );
    sh.vertexShader = vs.replace(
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
    let fs = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBarP;
uniform vec4 uForge, uCrumb, uGlow, uWave, uTint;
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
  }
  float bbWd = (abs(vBarP.x - uWave.x) - uWave.y) / 0.05;
  float bbWave = exp(-bbWd * bbWd) * uWave.w;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += uGlow.rgb * (bbForge * 2.6 + bbEdge * 1.8 + uPulse * 0.22 + bbWave * 1.6) + vec3(1.0, 0.9, 0.72) * (uGlow.a + bbWave * 0.5);`
      );
    if (o.name)
      fs = fs.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  {
    float l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    diffuseColor.rgb = mix(diffuseColor.rgb, l * uTint.rgb * 1.35, uTint.a);
  }`
      );
    sh.fragmentShader = fs;
  };
  const key = m.customProgramCacheKey?.() ?? '';
  m.customProgramCacheKey = () => key + '|bossbar' + (o.rig ? 'r' : '') + (o.name ? 'n' : '') + (o.glint ? 'g' : '');
  m.needsUpdate = true;
}

/** the gems crack from inside (a per-instance crack amount) */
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
  // the stone's own fire: a slow sparkle across its facets
  totalEmissiveRadiance += diffuseColor.rgb * 0.34 * step(0.016, vSealP.z);
  if (vCrack > 0.01) {
    vec2 q = vSealP.xy / vec2(0.011, 0.016);
    float a = atan(q.y, q.x);
    float rr = length(q);
    float w = sin(a * 5.0 + sin(rr * 9.0) * 0.9);
    float w2 = sin(a * 3.0 - 1.3 + sin(rr * 13.0 + 2.0) * 0.7);
    float line = max(smoothstep(0.93, 1.0, abs(w)), smoothstep(0.95, 1.0, abs(w2)));
    float glow = line * step(rr, vCrack * 2.6);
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
uniform vec2 uSize;     // the quad on the HUD's pixel grid (the shimmer's rows over the glass included)
uniform vec2 uSpan;     // where the liquid starts and ends (quad px)
uniform float uFront, uTrail, uHold, uTime, uFlash, uLow, uHot, uCrack, uFill, uLean, uFx, uHazeRows, uHaze;
uniform vec3 uA[5];
uniform vec3 uB[5];
uniform vec3 uChip, uHeat;
uniform vec3 uWave;     // the shockwave: origin, how far it has run (quad px), strength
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
  float t = uTime;
  if (pc.x > uFill + 3.0) discard;
  if (pc.x < uSpan.x - 1.0) discard;
  if (uCrumb.x > 0.0) {
    float hh = h21(floor(p / uCrumb.y) + 7.0);
    float sw = clamp(pc.x / uSize.x, 0.0, 1.0);
    if (hh < uCrumb.x * 1.45 - (1.0 - sw) * 0.45) discard;
  }
  // over the glass: heat shimmering up off the tube when the boss is nearly done, wavering one-pixel wisps that
  // rise and thin out, thickest over the liquid
  if (p.y < uHazeRows) {
    if (uHaze < 0.02) discard;
    float yy = uHazeRows - p.y;
    float cw = 7.0;
    float c = floor((pc.x + 2.0 * sin(t * 0.7)) / cw);
    float sd = h21(vec2(c, 5.0));
    float head = fract(t * (0.45 + sd * 0.5) + sd) * (uHazeRows + 8.0);
    float wx = c * cw + cw * 0.5 + sin(yy * 0.6 - t * 6.0 + sd * 6.28) * 1.4 + (sd - 0.5) * 2.5;
    float on = step(abs(pc.x - wx), 0.6) * step(yy, head) * step(head - 6.0 - sd * 4.0, yy);
    float over = pc.x < uFront + 6.0 ? 1.0 : 0.3;
    float a = on * uHaze * over * (1.0 - yy / (uHazeRows + 2.0));
    if (a < 0.06 || bayer4(p + vec2(0.0, floor(t * 10.0))) > a * 1.5) discard;
    gl_FragColor = vec4(mix(uHeat, vec3(1.0, 0.95, 0.85), yy < 3.0 ? 0.45 : 0.15), 1.0);
    return;
  }
  p.y -= uHazeRows;
  pc.y -= uHazeRows;
  float h = uSize.y - uHazeRows;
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
    // the surface: one row of air under the top glass, rolling (the shockwave throws it up as it passes)
    float wv = uWave.z > 0.0 ? abs(abs(x - uWave.x) - uWave.y) : 99.0;
    float surf = top + 1.0 + step(0.55, sin(x * 0.29 + t * 2.4) * 0.5 + sin(x * 0.11 - t * 1.6) * 0.5) - step(wv, 4.0) * uWave.z;
    vec3 glass = mix(vec3(14.0, 11.0, 22.0) / 255.0, liq(0.0) * 0.6, 0.35);
    float spill = x > front ? clamp(1.0 - (x - front) / 7.0, 0.0, 1.0) : 0.0;
    if (bayer4(p) < spill * 0.6) glass = mix(glass, liq(2.0), 0.45 + spill * 0.3);
    col = glass;
    if (x < front && pc.y >= surf) {
      float d = pc.y - surf;
      float li = 2.0;
      if (d < 1.0) li = 4.0 - step(0.5, h21(vec2(floor(x * 0.5 + t * 3.0), 1.0)));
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
      // the meniscus: a white-hot leading edge with a glint running up and down it
      if (x > front - 1.0) li = 4.0;
      else if (x > front - 2.6) li = max(li, 3.0);
      col = liq(li);
      if (x > front - 1.0 && abs(pc.y - (cy + sin(t * 3.1) * (bot - top) * 0.4)) < 1.0) col = vec3(1.0, 0.99, 0.94);
      if (uFlash > 0.0 && x > front - 3.0) col = liq(4.0);
    } else if (x >= front && x < uTrail && pc.y >= top + 1.0) {
      // the chip: what was just lost, white hot at first, then a bruise that drains away from its far end,
      // cut off from the liquid by a dark seam
      vec3 cc = uHold > 0.0 ? vec3(1.0, 0.97, 0.9) : uChip;
      float sh = pc.y < top + 2.0 ? 1.18 : pc.y > bot - 1.0 ? 0.62 : 0.92 + 0.08 * sin(x * 0.4 - t * 6.0);
      cc *= sh;
      if (x < front + 1.0) cc = ink;
      else if (uHold <= 0.0 && x > uTrail - 2.5 && bayer4(p + floor(t * 8.0)) > 0.55) cc = glass;
      col = cc;
    }
    // the shockwave's bright ring running through the tube
    if (wv < 3.0) col = mix(col, vec3(1.0, 0.98, 0.9), uWave.z * (1.0 - wv / 3.0) * 0.85);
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
/** a living part of a finial: which uniform slot, its side (+1 right, -1 the mirrored left) and its role */
interface RigPart {
  id: number;
  sgn: number;
  key: string;
}
const MAX_SHARDS = 180;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const ease = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const easeBack = (x: number) => {
  x = Math.max(0, Math.min(1, x));
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
/** a jaw's snap (0 shut, 1 wide): flung open, held a beat, slammed past shut, settling */
const snapCurve = (t: number) => (t < 0 ? 0 : t < 0.07 ? t / 0.07 : t < 0.12 ? 1 : t < 0.17 ? 1 - ((t - 0.12) / 0.05) * 1.1 : t < 0.34 ? -0.1 * (1 - (t - 0.17) / 0.17) : 0);

class BarInstance {
  readonly root = new THREE.Group();
  private bodyRoot = new THREE.Group();
  private body: THREE.Group | null = null;
  private label: THREE.Group | null = null;
  private labelKey = '';
  private labelMats: THREE.Material[] = [];
  private nameMat: THREE.MeshStandardMaterial | null = null;
  /** the name's extent along the bar (kit m), for the glint's sweep */
  private nameX: [number, number] = [0, 1];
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
  private shardMesh: THREE.InstancedMesh;
  private shards: Shard[] = [];
  private bodyKey = '';
  private rigs: RigPart[] = [];
  readonly key: string;
  readonly look: Look;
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
  private liqX0 = 0;
  private hazeRows = 0;
  done = false;
  private rail = false;
  private emberT = 0.5;
  private awayT = 0;
  // the finials' life
  private kick = 0;
  private snapT = 9;
  private flare = 0;
  private lowK = 0;
  private sw = 0;
  private swv = 0;
  private snapped = false;
  private nameFlash = 0;
  private wave = { x: 0, r: 0, k: 0 };

  constructor(private kit: BarKit, a: BossBarAnchor, private scene: THREE.Scene) {
    this.lastA = a;
    this.rail = !!a.rail;
    this.key = barKey(a.st);
    this.look = lookOf(a.fam, a.st);
    const heat = new THREE.Color(this.look.heat);
    const mt = this.look.metal;
    this.U = {
      uBarInv: { value: new THREE.Matrix4() },
      uForge: { value: new THREE.Vector4(-1, 0.05, 1, 0) },
      uCrumb: { value: new THREE.Vector4(0, 0.016, -0.3, 2) },
      uGlow: { value: new THREE.Vector4(heat.r, heat.g, heat.b, 0) },
      uPulse: { value: 0 },
      uWave: { value: new THREE.Vector4(0, 0, 0, 0) },
      uRigP: { value: Array.from({ length: NRIG }, () => new THREE.Vector4()) },
      uRigA: { value: Array.from({ length: NRIG }, () => new THREE.Vector4(0, 1, 0, 0)) },
      uHaze: { value: 0 },
      uT: { value: 0 },
      uTint: { value: new THREE.Vector4(mt[0], mt[1], mt[2], mt[3]) },
    };
    this.bodyMat = kit.atlas.clone();
    patchBar(this.bodyMat, this.U, { rig: !this.rail });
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
      uHazeRows: { value: 0 },
      uHaze: { value: 0 },
      uHeat: { value: heat.clone() },
      uWave: { value: new THREE.Vector3() },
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
    if (this.rail) this.buildRail(a);
    else this.buildBoss(a);
    this.buildLabel(a);
  }

  /** the bounty rail: the star medallion, the plank, its cap (the older, taller pieces) */
  private buildRail(a: BossBarAnchor) {
    const kit = this.kit;
    const M = kit.meta;
    const len = Math.round(a.len * 40) / 40;
    const md = kit.bounds('bb_star_medal');
    this.tubeX0 = Math.max(M.MR, md[2]) * RAIL_MEDK + 0.004;
    this.tubeX1 = len - 0.02;
    const bk = 'star|' + len;
    if (bk === this.bodyKey) return;
    this.bodyKey = bk;
    if (this.body) disposeMerged(this.body);
    const g = new THREE.Group();
    const med = kit.piece('bb_star_medal');
    med.scale.setScalar(RAIL_MEDK);
    g.add(med);
    const n = Math.max(1, Math.round(len / M.S));
    const k = len / (n * M.S);
    for (let i = 0; i < n; i++) {
      const p = kit.piece('bb_star_m');
      p.position.x = i * M.S * k;
      p.scale.x = k;
      g.add(p);
    }
    const cap = kit.piece('bb_star_cap');
    cap.position.x = len;
    g.add(cap);
    this.body = mergeKit(g);
    for (const c of this.body.children) {
      (c as THREE.Mesh).material = this.bodyMat;
      (c as THREE.Mesh).renderOrder = 1;
    }
    this.bodyRoot.add(this.body);
    // the liquid quad: from behind the medallion's well to under the cap's collar
    const x0 = M.PR * 0.8 * RAIL_MEDK, x1 = len - 0.004;
    const hh = M.TH + 0.004;
    this.liquid.position.set((x0 + x1) / 2, 0, 0.0035);
    this.liquid.scale.set(x1 - x0, 2 * hh, 1);
    this.liqX0 = x0;
    this.hazeRows = 0;
  }

  /** a boss's bar: the left finial, the casing, the right finial and the broken gems' clasps, merged into one
   * mesh; every vertex carries which living part it rides (aRig) */
  private buildBoss(a: BossBarAnchor) {
    const kit = this.kit;
    const M = kit.meta;
    const fam = a.fam;
    const len = Math.round(a.len * 40) / 40;
    const phases = a.st.phases ?? [];
    this.tubeX0 = 0.008;
    this.tubeX1 = len - 0.008;
    const bk = fam + '|' + len + '|' + phases.join(',');
    if (bk === this.bodyKey) return;
    this.bodyKey = bk;
    if (this.body) disposeMerged(this.body);
    const g = new THREE.Group();
    const temp: THREE.BufferGeometry[] = [];
    const tag = (o: THREE.Object3D, id: number) => {
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        const geo = m.geometry.clone();
        const n = geo.getAttribute('position').count;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) arr[i * 3] = id + 1;
        geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        m.geometry = geo;
        m.material = this.bodyMat;
        temp.push(geo);
      });
      g.add(o);
    };
    const n = Math.max(1, Math.round(len / M.BS));
    const k = len / (n * M.BS);
    for (let i = 0; i < n; i++) {
      const p = kit.piece(`bb_${fam}_m`);
      p.position.x = i * M.BS * k;
      p.scale.x = k;
      tag(p, -1);
    }
    // the finials and their living parts (a left one of its own, or the right one mirrored)
    this.rigs = [];
    const rigP = this.U.uRigP.value;
    let slot = 0;
    for (const side of ['l', 'r'] as const) {
      const own = side === 'l' && kit.has(`bb_${fam}_l`);
      const base = own ? `bb_${fam}_l` : `bb_${fam}_r`;
      const sgn = side === 'r' ? 1 : -1;
      for (let pi = 0; pi < PARTS.length; pi++) {
        const nm = base + PARTS[pi];
        if (!kit.has(nm)) continue;
        const p = kit.piece(nm);
        p.position.x = side === 'r' ? len : 0;
        if (side === 'l' && !own) p.scale.x = -1;
        let id = -1;
        if (pi > 0 && slot < NRIG) {
          id = slot++;
          const pv = kit.meta.rig[nm] ?? [0, 0];
          const px = side === 'r' ? len + pv[0] : own ? pv[0] : -pv[0];
          rigP[id].set(px, pv[1], 0, 0);
          this.rigs.push({ id, sgn, key: fam + side + PARTS[pi].slice(1) });
        }
        tag(p, id);
      }
    }
    for (const f of phases) {
      const s = kit.piece(`bb_${fam}_stub`);
      s.position.x = this.tubeAt(f);
      tag(s, -1);
    }
    this.body = mergeKit(g);
    for (const geo of temp) geo.dispose();
    for (const c of this.body.children) {
      const mesh = c as THREE.Mesh;
      const geo = mesh.geometry;
      const col = geo.getAttribute('color');
      if (col) {
        geo.setAttribute('aRig', col);
        geo.deleteAttribute('color');
      }
      mesh.material = this.bodyMat;
      mesh.renderOrder = 1;
    }
    this.bodyRoot.add(this.body);
    // the phase gems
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
    // the liquid quad: the casing's length, its glass, and the shimmer's rows over it
    const hh = M.BTH + 0.003;
    this.liquid.position.set(len / 2, HAZE / 2, 0.0035);
    this.liquid.scale.set(len, 2 * hh + HAZE, 1);
    this.liqX0 = 0;
    this.hazeRows = Math.round(HAZE * a.sc);
  }

  /** a fraction of the boss's health -> bar x (kit m) */
  private tubeAt(f: number) {
    return this.tubeX0 + (this.tubeX1 - this.tubeX0) * Math.max(0, Math.min(1, f));
  }

  private buildLabel(a: BossBarAnchor, stamp = '') {
    const kit = UiKit.peek();
    if (!kit) return;
    const M = this.kit.meta;
    const name = this.rail ? a.st.name : a.st.name.toUpperCase();
    // (a small screen keeps only the stamp: an epithet a few pixels tall would only smudge under the bar)
    const small = typeof window !== 'undefined' && window.innerHeight < 480;
    const sub = this.rail ? '' : stamp || (small ? '' : a.st.title || '');
    const lk = name + '|' + sub + '|' + Math.round(a.len * 40) + (stamp ? '!' : '');
    if (lk === this.labelKey) return;
    this.labelKey = lk;
    if (this.label) disposeMerged(this.label);
    for (const m of this.labelMats) m.dispose();
    this.labelMats = [];
    const g = new THREE.Group();
    // deep-cut letters (a thick carved bevel) in their ink line, over a hard dark drop shadow (the ink outlines
    // again, set down-right and behind), so the metal reads crisp against any sky
    const size = this.rail ? NAME_RAIL * RAIL_MEDK : NAME;
    const nm = kit.text(name, { size, style: 'gilt', own: true, outline: true, depth: this.rail ? 2.2 : 2.6 });
    const shadow = kit.text(name, { size, style: 'ink', outline: true, depth: 0.4 });
    const ol = kit.outlineMaterial();
    const drop: THREE.Object3D[] = [];
    shadow.group.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mm && mm !== ol) drop.push(o);
    });
    for (const o of drop) o.removeFromParent();
    const len = Math.round(a.len * 40) / 40;
    const room = this.rail ? 0.086 * RAIL_MEDK : len * 0.94;
    const fit = nm.width > room ? room / nm.width : 1;
    nm.group.scale.set(fit, fit, 1);
    shadow.group.scale.set(fit, fit, 1);
    const off = size * 0.085;
    // (the rail: the rank stands on the star's sunk boss)
    if (this.rail) nm.group.position.set(0, -0.002, 0.04);
    else nm.group.position.set(len / 2, M.BH + NAME_GAP + NAME / 2, 0.016);
    this.nameX = [nm.group.position.x - (nm.width * fit) / 2, nm.group.position.x + (nm.width * fit) / 2];
    shadow.group.position.copy(nm.group.position).add(new THREE.Vector3(off * 0.8, -off, -0.006));
    g.add(shadow.group, nm.group);
    let nameMat: THREE.Material | null = null;
    nm.group.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mm && mm !== ol) nameMat ??= mm;
    });
    // the epithet: small cream letters under the bar (a phase's stamp in ember while it lasts)
    let ep: KitText | null = null;
    if (sub) {
      ep = kit.text(sub, { size: EPI, style: stamp ? 'ember' : 'cream', outline: true, depth: 1.2 });
      const er = len * 0.8;
      if (ep.width > er) ep.group.scale.set(er / ep.width, er / ep.width, 1);
      ep.group.position.set(len / 2, -M.BH - 0.012 - EPI / 2, 0.012);
      g.add(ep.group);
    }
    const merged = mergeKit(g);
    nm.dispose();
    shadow.dispose();
    ep?.dispose();
    // own materials: the bar's forge and crumble on everything, the name's metal, glint and shimmer
    const swap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    for (const c of merged.children) {
      const mesh = c as THREE.Mesh;
      const src = mesh.material as THREE.MeshStandardMaterial;
      let m = swap.get(src);
      if (!m) {
        m = src.clone();
        const isName = src === nameMat;
        if (isName) {
          // a deep, saturated leaf, bright where the bevel catches the key light (then the family's metal)
          m.color.multiply(new THREE.Color(1.0, 0.78, 0.32));
          m.roughness = Math.min(m.roughness, 0.3);
          m.envMapIntensity = 1.05;
          // (out of the AgX curve: it greys a gold this bright; the leaf is graded by hand instead)
          m.toneMapped = false;
          m.emissive.setRGB(0.2, 0.1, 0.01);
          patchGlint(m, this.glintU);
          this.nameMat = m;
        }
        patchBar(m, this.U, { name: isName && !this.rail, glint: isName });
        swap.set(src, m);
        this.labelMats.push(m);
      }
      mesh.material = m;
      mesh.renderOrder = 3;
    }
    this.label = merged;
    this.root.add(merged);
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

  /** iron casings shed rivets when struck hard */
  private popRivets(n: number, a: BossBarAnchor) {
    if (a.fam !== 'iron' && a.fam !== 'mini') return;
    const M = this.kit.meta;
    for (let i = 0; i < n; i++) {
      const x = this.tubeX0 + Math.random() * (this.tubeX1 - this.tubeX0);
      const sg = Math.random() < 0.5 ? 1 : -1;
      this.burst(x, sg * (M.BH - 0.013), 1, [0xdcaa40, 0xb8862c, 0x585862], { up: 0.55 + sg * 0.2, spread: 0.7, size: 0.0075, life: 0.8, z: 0.03 });
    }
  }

  // ---------------------------------------------------------------- the finials' poses
  /** a living part's pose this frame (written for the right end; the mirrored left takes it mirrored) */
  private pose(r: RigPart, u: number, die: number, out: THREE.Vector4) {
    const t = this.t, kick = this.kick, fl = this.flare, low = this.lowK;
    const snap = snapCurve(this.snapT);
    const sway = 0.05 * Math.sin(t * 1.6 + (r.sgn > 0 ? 0 : 0.9));
    let ang = 0, scl = 1;
    switch (r.key) {
      case 'suna':
      case 'sunra':
      case 'sunla':
        // the upper wing: folded down at first, spread, flaring up on a phase and beating on hits
        ang = -(1 - u) * 1.1 + sway + fl * 0.5 + kick * 0.16 - die * 0.9;
        break;
      case 'sunrb':
      case 'sunlb':
        ang = (1 - u) * 1.1 - sway - fl * 0.5 - kick * 0.16 + die * 0.9;
        break;
      case 'sunrc':
      case 'sunlc':
        // the rays: grow out of the disc and burst on a phase
        ang = 0.1 * Math.sin(t * 0.55);
        scl = u * (1 + 0.05 * Math.sin(t * 2.3) + fl * 0.6 + kick * 0.14) * (1 - die * 0.6);
        break;
      case 'crocla':
        // Sebek's jaw (written as a right-facing jaw: opening turns it clockwise): breathing a little open,
        // snapping on big hits, chattering when he is nearly done, hanging open as he dies
        ang = -(0.035 + 0.025 * Math.sin(t * 0.9) + snap * 0.6 + low * 0.1 * Math.max(0, Math.sin(t * 11)) + die * 0.5);
        break;
      case 'crocra':
        // the tail: a slow lash, thrown by hits
        ang = 0.08 * Math.sin(t * 1.5) + this.sw * 0.9 + fl * 0.3 - (1 - u) * 0.7 - die * 0.4;
        break;
      case 'ironra':
        // the anchor swinging on its ring
        ang = this.sw * 1.1 + 0.06 * Math.sin(t * 1.2) + fl * 0.25 * Math.sin(t * 9);
        scl = 0.4 + 0.6 * u;
        break;
      case 'moonra':
      case 'moonla':
        ang = 0.06 * Math.sin(t * 0.8) + fl * 0.3 + kick * 0.08 - die * 0.5;
        scl = u;
        break;
      case 'moonrb':
      case 'moonlb':
        scl = u * (1 + 0.035 * Math.sin(t * 1.7) + fl * 0.3) * (1 - die * 0.5);
        break;
      case 'moonrc':
      case 'moonlc':
        // a star turning and twinkling
        ang = t * 0.7;
        scl = u * (0.8 + 0.3 * Math.max(0, Math.sin(t * 2.6)) + fl * 0.5) * (1 - die);
        break;
      case 'cobrara':
      case 'cobrala':
        // the cobra: rising out of its coil, swaying, rearing back on a phase, striking out on big hits
        ang = -(1 - u) * 1.2 + 0.06 * Math.sin(t * 1.3) + fl * 0.35 - snap * 0.45 - die * 1.0;
        scl = 1 + kick * 0.07 + fl * 0.1;
        break;
      case 'setra':
      case 'setla':
        // the Set beast tosses its head on hits, throws it back on a phase
        ang = -(1 - u) * 0.9 + 0.04 * Math.sin(t * 1.1) + kick * 0.22 + fl * 0.35 - snap * 0.15 - die * 0.8;
        break;
      case 'sphinxra':
      case 'sphinxla':
        // the toes flex and the claws come out
        ang = kick * 0.08 + fl * 0.1;
        scl = u * (1 + 0.025 * Math.sin(t * 1.4) + kick * 0.12 + fl * 0.25) * (1 - die * 0.4);
        break;
      case 'cavera':
      case 'cavela':
        ang = 0.03 * Math.sin(t * 0.9);
        scl = u * (1 + 0.04 * Math.sin(t * 2.1) + fl * 0.5 + kick * 0.12) * (1 - die * 0.5);
        break;
      case 'thornra':
      case 'thornla':
        ang = 0.04 * Math.sin(t * 1.3);
        scl = u * (1 + 0.03 * Math.sin(t * 2.6) + kick * 0.35 + fl * 0.55) * (1 - die * 0.5);
        break;
      case 'oasisra':
      case 'oasisla':
        scl = u * (1 + 0.05 * Math.sin(t * 1.2) + fl * 0.25 + kick * 0.06) * (1 - die * 0.6);
        break;
      case 'oasisrb':
      case 'oasislb':
        ang = 0.05 * Math.sin(t * 0.7);
        scl = u * (1 + 0.07 * Math.sin(t * 2 + 1) + fl * 0.4) * (1 - die * 0.6);
        break;
      case 'minira':
      case 'minila':
        // the ring swinging under the spear point
        ang = this.sw * 1.4 + 0.1 * Math.sin(t * 1.8);
        scl = u;
        break;
    }
    // nearly done: everything trembles
    ang += low * 0.035 * Math.sin(t * 31 + r.id * 1.7);
    out.set(r.sgn * ang, Math.max(0.001, scl), 0, 0);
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
    const BH = this.rail ? M.H : M.BH;
    const TH = this.rail ? M.TH : M.BTH;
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
    let xa: number, xb: number;
    if (this.rail) {
      const md = this.kit.bounds('bb_star_medal'), cp = this.kit.bounds('bb_star_cap');
      xa = md[0] * RAIL_MEDK - 0.05;
      xb = a.len + cp[2] + 0.05;
    } else {
      xa = this.kit.end(a.fam, 'l')[0] - 0.04;
      xb = a.len + this.kit.end(a.fam, 'r')[2] + 0.04;
    }
    const drop = this.intro < 0.32 ? 1 - easeBack(this.intro / 0.32) : 0;
    if (!this.slammed && this.intro >= 0.3 && this.rail) this.slammed = true;
    if (!this.slammed && this.intro >= 0.3) {
      this.slammed = true;
      this.shake = 1.5;
      uiSfx('poster_slam', 0.35, 0.8);
      for (let x = xa + 0.05; x < xb - 0.05; x += 0.07) this.burst(x, -BH, 2, [0xcdb48a, 0x9c8058, 0x6a5238], { up: 0.25, spread: 0.9, size: 0.008, life: 0.6, z: 0.0 });
    }
    const fk = ease((this.intro - 0.25) / 0.9);
    const forging = this.intro < 1.2;
    this.U.uForge.value.set(xa + (xb - xa) * fk, 0.045, forging ? 1 : 0, 0);
    if (forging && fk > 0 && fk < 1 && Math.random() < dt * 40) this.burst(xa + (xb - xa) * fk, (Math.random() - 0.5) * 2 * BH, 1, [this.look.heat, 0xffe0a0, 0xffffff], { up: 0.35, spread: 0.5, size: 0.006, life: 0.5 });
    // the liquid pours in behind the forge; the finials unfold as it passes them
    const fillX = this.intro < 1.3 ? xa + (xb - xa) * ease((this.intro - 0.4) / 0.9) : 99;
    const unfold = ease((this.intro - 0.45) / 0.75);
    if (this.intro > 0.55 && !this.glintT && this.nameMat) this.glintT = 0.001;
    if (!this.snapped && this.intro > 0.95 && !this.rail) {
      // Sebek greets you with a snap
      this.snapped = true;
      this.snapT = 0;
    }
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
      this.burst(this.tubeAt(frac), (Math.random() - 0.5) * TH, 1 + Math.min(3, ((frac - this.lastFrac) * 80) | 0), [0xfff0b0, 0xffd36b, 0xffffff], { up: 0.35, spread: 0.6, size: 0.007, life: 0.5, z: 0.03 });
    } else if (frac < this.lastFrac - 0.0004 && this.intro > 0.5) {
      const dmg = this.lastFrac - frac;
      this.shake = Math.min(1.4, this.shake + 0.2 + dmg * 16);
      this.flash = 1;
      this.hold = 0.6;
      this.kick = Math.min(1, this.kick + 0.35 + dmg * 14);
      this.swv += (0.5 + Math.min(2, dmg * 40)) * (Math.random() < 0.5 ? -1 : 1);
      // a big hit: the jaws snap, the cobras strike, the rivets pop
      if ((dmg >= 0.012 || (this.kick > 0.85 && this.snapT > 1.2)) && this.snapT > 0.4) {
        this.snapT = 0;
        this.popRivets(2 + ((Math.random() * 3) | 0), a);
      }
      const fx = this.tubeAt(frac);
      if (Math.random() < 0.6 + dmg * 20) this.burst(fx, (Math.random() - 0.5) * TH, 1 + Math.min(4, (dmg * 60) | 0), [rgbHex(this.look.liq[3]), rgbHex(this.look.liq[4]), 0xe8f4f0], { up: 0.3, spread: 0.5, size: 0.007, life: 0.45, z: 0.03 });
    }
    if (frac > this.lastFrac) this.trail = Math.max(this.trail, frac);
    this.lastFrac = frac;
    this.shown += (frac - this.shown) * Math.min(1, dt * 14);
    this.hold -= dt;
    if (this.hold <= 0) this.trail = Math.max(this.shown, this.trail - dt * 0.3);
    if (this.trail < this.shown) this.trail = this.shown;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.shake = Math.max(0, this.shake - dt * 3.4);
    this.kick = Math.max(0, this.kick - dt * 3.2);
    this.flare = Math.max(0, this.flare - dt * 0.75);
    this.nameFlash = Math.max(0, this.nameFlash - dt * 1.8);
    this.snapT += dt;
    // the swinging parts: a damped spring
    this.swv += (-this.sw * 26 - this.swv * 2.2) * dt;
    this.sw += this.swv * dt;
    // ------------------------------------------ phases: gems crack as the liquid nears, then shatter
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
      if (!nph) this.breakAt(a, this.tubeAt(frac));
    }
    if (this.stampT < 9) {
      this.stampT += dt;
      if (this.stampT > 2.4) {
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
          if (sl.t < 0.22) sc = 1 + Math.sin(sl.t * 90) * 0.08;
          else {
            if (sl.t - dt < 0.22) this.breakAt(a, x);
            sc = 0;
          }
        }
        if (this.out >= 0) sc = 0;
        this.sealCrack!.setX(i, crack);
        // (a broad lozenge: the stone reads as a gem set in the casing, not a divider)
        m4.makeScale(sc * 1.4, sc * 1.12, sc).setPosition(x, 0, 0);
        this.seals!.setMatrixAt(i, m4);
      });
      this.sealCrack.needsUpdate = true;
      this.seals.instanceMatrix.needsUpdate = true;
    }
    const hot = nph > 0 && ph >= nph ? 1 : 0;
    const low = this.shown < 0.25 && !this.rail ? 1 : 0;
    this.lowK += ((this.out < 0 ? low : 0) - this.lowK) * Math.min(1, dt * 3);
    const pulse = (hot || low) && this.out < 0 ? 0.5 + 0.5 * Math.sin(this.t * (low ? 5.2 : 7.5)) : 0;
    // ------------------------------------------ the end: crumble or lift away
    let lift = 0, sag = 0, die = 0;
    if (this.out >= 0) {
      if (!(hold && this.out > 0.3)) this.out += dt;
      if (this.died) {
        die = ease(this.out / 0.45);
        const k = Math.max(0, (this.out - 0.35) / 1.4);
        this.U.uCrumb.value.set(k, 0.016, xa, xb);
        this.liqU.uCrumb.value.set(k, 2, 0, 0);
        this.liqU.uCrack.value = Math.min(1, this.out / 0.35);
        sag = ease(k) * 0.06;
        if (k > 0 && k < 1) {
          const thr = k * 1.45;
          const n = Math.min(6, Math.ceil(dt * 120));
          for (let i = 0; i < n; i++) {
            const u = Math.max(0, Math.min(1, (thr - Math.random() * 0.15 - 1) / -0.45 + (Math.random() - 0.5) * 0.3));
            const x = xa + (xb - xa) * (1 - u) * (thr < 1 ? 1 : Math.random());
            this.burst(x, (Math.random() - 0.5) * 2.4 * BH, 1, this.look.shard, { up: 0.1, spread: 0.4, size: 0.013, life: 1.1, z: 0.02 });
          }
        }
        if (this.out > 2.6) this.done = true;
      } else {
        lift = ease(this.out / 0.6);
        if (this.out > 0.7) this.done = true;
      }
    }
    // ------------------------------------------ the shockwave
    const wv = this.wave;
    if (wv.k > 0) {
      wv.r += dt * 3.4;
      wv.k = Math.max(0, wv.k - dt * 1.3);
    }
    this.U.uWave.value.set(wv.x, wv.r, wv.k * 0.32, wv.k);
    // ------------------------------------------ the glint along the name
    if (this.glintT > 0) {
      this.glintT += dt;
      const g = this.glintU.uGlint.value;
      const [n0, n1] = this.nameX;
      g.x = n0 - 0.15 + (this.glintT / 1.2) * (n1 - n0 + 0.4);
      g.y = 0.07;
      g.z = 1.7;
      if (this.glintT > 1.2) {
        this.glintT = 0;
        g.z = 0;
        this.nextGlint = 4.5 + Math.random() * 4;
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
    this.root.rotation.set(-0.12 + Math.sin(this.t * 0.7) * 0.012, Math.sin(this.t * 0.5) * 0.015, -sag - this.shake * 0.005 * Math.sin(this.t * 40));
    this.root.visible = visible || this.out >= 0;
    this.root.updateMatrixWorld(true);
    this.U.uBarInv.value.copy(this.root.matrixWorld).invert();
    if (this.nameMat && this.label) this.glintU.uGlintM.value.copy(this.label.matrixWorld).invert();
    this.U.uGlow.value.w = this.flash * 0.18;
    this.U.uPulse.value = pulse * (hot ? 1 : 0.8) + this.lowK * 0.25;
    this.U.uT.value = this.t;
    this.U.uHaze.value = this.lowK;
    // the name: the family's faint glow, white-hot on a phase break, an ominous red throb when nearly done
    if (this.nameMat && !this.rail) {
      const e = this.nameMat.emissive;
      const hc = new THREE.Color(this.look.heat);
      const throb = this.lowK * (0.5 + 0.5 * Math.sin(this.t * 5.2));
      // a warm leaf of its own (the family's metal where it is tinted), so the gold never reads as grey on a pale sky
      const mt = this.look.metal;
      const lum = 0.19 * 1.35;
      e.setRGB(0.3 + (lum * mt[0] - 0.3) * mt[3], 0.17 + (lum * mt[1] - 0.17) * mt[3], 0.03 + (lum * mt[2] - 0.03) * mt[3]);
      e.r += hc.r * 0.06;
      e.g += hc.g * 0.06;
      e.b += hc.b * 0.05;
      e.lerp(new THREE.Color(1.0, 0.9, 0.7), Math.min(1, this.nameFlash));
      e.r += throb * 0.45;
      e.g += throb * 0.04;
    }
    // ------------------------------------------ the finials
    if (!this.rail) {
      const A = this.U.uRigA.value;
      for (const r of this.rigs) this.pose(r, unfold, die, A[r.id]);
    }
    // ------------------------------------------ the liquid
    const L0 = this.liqX0;
    const qw = this.liquid.scale.x;
    const toPx = (x: number) => (x - L0) * a.sc;
    const lu = this.liqU;
    const rows = Math.max(6, Math.round((this.liquid.scale.y - (this.rail ? 0 : HAZE)) * a.sc));
    lu.uSize.value.set(Math.max(4, qw * a.sc), rows + this.hazeRows);
    lu.uHazeRows.value = this.hazeRows;
    lu.uHaze.value = this.lowK * (this.out < 0 ? 1 : 0);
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
    (lu.uWave.value as THREE.Vector3).set(toPx(wv.x), wv.r * a.sc, wv.k);
    this.liquid.visible = fillX > this.tubeX0 - 0.1;
    // the hot families throw embers off the meniscus, a few a second (more when it boils)
    if (FX[a.fam] === 0 && !this.rail && this.out < 0 && this.intro > 1.3 && this.shown > 0.004) {
      this.emberT -= dt * (1 + hot * 1.5 + low * 1.5);
      if (this.emberT <= 0) {
        this.emberT = 0.16 + Math.random() * 0.3;
        const lk = hot ? this.look.hot : this.look.liq;
        this.burst(this.tubeAt(this.shown) - 0.006, (Math.random() - 0.3) * TH, 1, [rgbHex(lk[4]), rgbHex(lk[3]), rgbHex(lk[3])], { up: 0.12, spread: 0.18, size: 0.0065, life: 0.9, z: 0.05, g: -0.35, glow: 1.9 });
      }
    }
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

  /** a phase breaks at bar x: the gem bursts, a shockwave runs out both ways, the finials flare, the name flashes */
  private breakAt(a: BossBarAnchor, x: number) {
    const gem = this.look.gem;
    this.burst(x, 0, 26, [gem, gem, 0xffffff, ...this.look.shard.slice(0, 2), rgbHex(this.look.liq[3])], { up: 0.55, spread: 1.1, size: 0.011, life: 1.0, z: 0.05, glow: 1.3 });
    this.shake = Math.max(this.shake, 1.8);
    this.wave = { x, r: 0, k: 1 };
    this.flare = 1;
    this.nameFlash = 1.4;
    this.kick = 1;
    this.snapT = 0.02;
    this.swv += 1.6;
    this.flash = 1;
    this.popRivets(5, a);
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

// ======================================================================= the HUD's boss bar
export class BossBar3D {
  private bar: BarInstance | null = null;
  private going: BarInstance[] = [];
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
      if (!this.bar) this.bar = new BarInstance(kit, a, this.scene);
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

  dispose() {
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

/** the rail's pieces are in */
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
