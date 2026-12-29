// THE HUD SET: the run HUD's frame, modelled in Blender (tools/blender/hud_set.py -> models/ui/hud_set.glb) and
// drawn here as live 3D in the HUD's orthographic CSS-pixel camera. One connected Egyptian set, no round shapes:
//
//  • THE HEADER, top left: a winged cartouche (a battered sandstone rank block under a painted cavetto cornice,
//    its rank on a sunk lapis panel; the onyx bounty bar with an obelisk tip and a shen tie bar; the molten-gold
//    inlay below it filling toward the next rank; a falcon's wing hanging under it), and under it THE COUNTERS: a
//    compact two-by-two cluster of stepped cartouche cells (gold, the next boss, the next zone, blueprints), each
//    with a square stepped well and an onyx figure strip. The purse's well holds a pyramid of three sculpted gold
//    deben ingots. Behind the revolver cylinder (Hud3D) stands its seat: a hexagonal sun-seal with six obelisk rays.
//  • THE VITALS, bottom left, one unit on one carved base (a stepped footing, battered end blocks, a sunk band of
//    hieroglyphs): THE HEART (health), a stylized anatomical heart in banded carnelian (the ventricles tapering to
//    a gilt apex, two atrial lobes, the gilt aortic arch, pulmonary trunk and vena cava banded in lapis, a gilt
//    coronary band), soul light pulsing through its chambers' windows with every beat (faster when low; it cracks and
//    leaks soul when nearly gone), feeding the soul through a banded gilt vessel into the mouth of the soul reliquary
//    (its glass and the soul liquid are HudVessels' shader quad, an obelisk cap at the far end); a stepped onyx plate
//    carries the soul's figure. STAMINA is SERKET'S TAIL rising out of a socket on the reliquary's end cap and arched
//    low over the glass like a scorpion's tail over its back, the sting hooked down over the soul: seven bone-chitin
//    segments and the telson, their venom windows lit poison green from the base toward the stinger, which drips
//    when full.
//  • THE DAWN PIECE, top right: a compact stepped lintel with a cornice, the big lapis countdown cartouche and a
//    stepped niche the soul hourglass stands in; two angular wells hang under it for the omen and the road.
// Type and pictures are drawn by the 2D layers over the frame (Hud, ProgressLadder, DayPlaque, OmenBadge), at the
// places frameLayout() gives them. The whole frame is two meshes (one behind the 2D canvas, one in front with the
// tail and the reliquary's lid and cap): every piece rides its own spring through a uniform array (aPart), so
// slots lift on hover, pop and glint when their value rises, the wing flares on a rank-up, the tail sways, whips
// when stamina is spent and lights back up in a running wave as it returns.
import * as THREE from 'three';
import { UiKit, uiLights } from './kit/UiKit';

export const HUD_SET_URL = 'models/ui/hud_set.glb';

// ======================================================================= the pieces' numbers (hud_set.py)
const TSEG = 15; // a tail segment
const NSEG = 7;
const NP = 20;

// ======================================================================= layout (HUD px)
/** the soul's figure plate's size against its piece (smaller than the vessel art), the cap's, the heart's */
const HPK = 0.85;
const LIDK = 1.45;
const HEARTK = 1.3;
/** the heart's beat pivot (its local px) */
const HEART_PIV: [number, number] = [-31, -2];
/** Serket's tail: its segments' size, the root's heading and the curl at each joint (radians, mesh y up:
 *  anticlockwise). Like a scorpion's tail over its back it rises from the end cap, bends over at once and runs low
 *  along above the glass, then hooks the sting down over the soul: it stays inside the vitals band (about the
 *  reliquary's height) and never reaches up into the playfield or closes into a ring */
const TAILK = 1.0;
const TAIL_A0 = (100 * Math.PI) / 180;
const TAIL_CURL = [40, 26, 12, 2, 4, 22, 48].map((d) => (d * Math.PI) / 180);
/** the seal binding a sealed tarot card (hud_set.py SEAL_Y): its line below the card's centre (HUD-set px) */
export const SEAL_Y = -24;
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface FrameLayout {
  k: number;
  /** the header's origin (the rank block's top left) */
  hx: number;
  hy: number;
  /** the rank's lapis panel, the bounty's text box (right aligned), the progress inlay's left end */
  rank: Rect;
  bounty: Rect;
  fill: { x: number; y: number };
  wing: { x: number; y: number };
  /** each counter cell: its origin (its left end, centre line), its well (centre, size) and its figure strip */
  slots: { x: number; y: number; well: { x: number; y: number; s: number }; strip: Rect; box: Rect }[];
  /** the vitals: the base's bottom left, the glass (mouth, end, axis, belly half-height), the figure's plate
   *  (its origin and its onyx face), the tail's root (in the end cap's socket), the cradles */
  vx: number;
  vb: number;
  glass: { x0: number; x1: number; cy: number; R: number };
  hpAt: { x: number; y: number };
  hp: Rect;
  tail: { x: number; y: number };
  cradles: number[];
  vitals: Rect;
  /** the dawn piece's origin (top right), its countdown cartouche, the hourglass niche, the wells */
  px: number;
  py: number;
  tag: Rect;
  niche: { x: number; y: number; h: number };
  wells: { x: number; y: number; s: number }[];
  pylon: Rect;
  /** the header and the counters' cluster as boxes (UiLayout, keep-outs) */
  head: Rect;
  column: Rect;
}

/** where every piece of the frame sits this frame (HUD px; W x H the HUD, k its size factor, slide 0..1 out) */
export function frameLayout(W: number, H: number, k: number, slide: number): FrameLayout {
  const sl = slide * 240;
  const hx = 3 - sl, hy = 3;
  const K = (v: number) => v * k;
  const vx = 1 - sl, vb = H - 1;
  // (the reliquary rests in its two cradles on the plinth, the heart at its mouth: one unit)
  const glassCy = vb - K(35.8);
  const gx0 = vx + K(73), gx1 = vx + K(177);
  const hpx = gx1 + K(24), hpy = vb - K(15.8);
  const slots: FrameLayout['slots'] = [];
  // (two by two under the header: gold and the next boss, then the next zone and the blueprints)
  for (let i = 0; i < 4; i++) {
    const x = hx + K((i % 2) * 75), y = hy + K(66 + Math.floor(i / 2) * 26);
    slots.push({
      x, y,
      well: { x: x + K(12.5), y, s: K(18) },
      strip: { x: x + K(28), y: y - K(8), w: K(37), h: K(16) },
      box: { x: x - K(1), y: y - K(12), w: K(74), h: K(24) },
    });
  }
  const px = W - 1 + sl, py = 1;
  const pw = K(133.5);
  return {
    k, hx, hy,
    rank: { x: hx + K(4.5), y: hy + K(10), w: K(21), h: K(23) },
    bounty: { x: hx + K(33), y: hy + K(8), w: K(88), h: K(12) },
    fill: { x: hx + K(33), y: hy + K(26.5) },
    wing: { x: hx + K(31), y: hy + K(36) },
    slots,
    vx, vb,
    glass: { x0: gx0, x1: gx1, cy: glassCy, R: K(12) },
    hpAt: { x: hpx, y: hpy },
    hp: { x: hpx + K(3.4 * HPK), y: hpy - K(17.2 * HPK), w: K(50 * HPK), h: K(14.4 * HPK) },
    tail: { x: gx1 + K(3.2), y: glassCy - K(18.6) },
    cradles: [gx0 + K(24), gx1 - K(24)],
    vitals: { x: vx, y: vb - K(128), w: K(266), h: K(128) },
    px, py,
    tag: { x: px - K(124), y: py + K(17), w: K(74), h: K(21) },
    niche: { x: px - K(24), y: py + K(31), h: K(33) },
    wells: [
      { x: px - K(128), y: py + K(53), s: K(30) },
      { x: px - K(94), y: py + K(53), s: K(30) },
    ],
    pylon: { x: px - pw, y: py, w: pw, h: K(52) },
    head: { x: hx - K(1), y: hy, w: K(144), h: K(51) },
    column: { x: hx - K(1), y: hy + K(53), w: K(150), h: slots[3].y + K(12) - (hy + K(53)) },
  };
}

// ======================================================================= the set's pieces
class SetKit {
  private static pending: Promise<SetKit | null> | null = null;
  static loaded: SetKit | null = null;
  static load(): Promise<SetKit | null> {
    if (!SetKit.pending)
      SetKit.pending = (async () => {
        try {
          // (the UI kit's studio light comes when it is in: the frame does not wait for it)
          void UiKit.load();
          const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
          const gltf = await new GLTFLoader().loadAsync(HUD_SET_URL);
          const geos = new Map<string, THREE.BufferGeometry>();
          let atlas: THREE.MeshStandardMaterial | null = null;
          let pxm = 160;
          gltf.scene.updateMatrixWorld(true);
          for (const o of gltf.scene.children) {
            if (o.name === 'hs_meta') {
              pxm = JSON.parse(String(o.userData.kit)).PXM ?? pxm;
              continue;
            }
            o.traverse((c) => {
              const m = c as THREE.Mesh;
              if (!m.isMesh) return;
              const mat = m.material as THREE.MeshStandardMaterial;
              atlas ??= mat;
              const g = m.geometry.clone();
              g.applyMatrix4(m.matrixWorld);
              geos.set(o.name, g);
            });
          }
          if (!atlas) throw new Error('hud set glb has no pieces');
          const a = atlas as THREE.MeshStandardMaterial;
          for (const t of [a.map, a.roughnessMap, a.metalnessMap, a.emissiveMap]) {
            if (!t) continue;
            t.magFilter = THREE.NearestFilter;
            t.minFilter = THREE.NearestMipmapLinearFilter;
            t.anisotropy = 4;
            t.needsUpdate = true;
          }
          a.envMap = UiKit.peek()?.env ?? null;
          a.envMapIntensity = 1.15;
          // kit metres -> HUD px
          for (const g of geos.values()) g.scale(pxm, pxm, pxm);
          return (SetKit.loaded = new SetKit(geos, a, pxm));
        } catch (e) {
          console.warn('[hud] the HUD set failed to load', e);
          return null;
        }
      })();
    return SetKit.pending;
  }
  constructor(private geos: Map<string, THREE.BufferGeometry>, readonly atlas: THREE.MeshStandardMaterial, readonly pxm: number) {}
  geo(name: string) {
    return this.geos.get(name) ?? null;
  }
}

/** a piece of the set for another HUD layer (the tarot pile's seals): its geometry in HUD-set px and the set's atlas
 *  material (shared: clone it before changing it); null if the set failed to load */
export async function hudSetPiece(name: string) {
  const kit = await SetKit.load();
  const geo = kit?.geo(name);
  return kit && geo ? { geo, mat: kit.atlas, pxm: kit.pxm } : null;
}

/** one piece placed into a merged mesh: its part, its role (1 a tail window, 2 the telson's window, 3 the molten
 *  inlay), a local offset and an optional stretch */
interface Place {
  name: string;
  part: number;
  role?: number;
  at?: [number, number];
  sy?: number;
  /** a lift off the set's back plane (set px): a piece that sits on another's floor */
  z?: number;
}
function mergeParts(kit: SetKit, list: Place[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], prt: number[] = [], idx: number[] = [];
  for (const p of list) {
    const g = kit.geo(p.name);
    if (!g) continue;
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), U = g.getAttribute('uv');
    const base = pos.length / 3;
    const [ox, oy] = p.at ?? [0, 0];
    const sy = p.sy ?? 1;
    const oz = p.z ?? 0;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i) + ox, P.getY(i) * sy + oy, P.getZ(i) + oz);
      if (N) {
        const nx = N.getX(i), ny = N.getY(i) / sy, nz = N.getZ(i);
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l);
      } else nor.push(0, 0, 1);
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      prt.push(p.part, p.role ?? 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) idx.push(base + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('aPart', new THREE.Float32BufferAttribute(prt, 2));
  out.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  return out;
}

interface PartU {
  /** offset x, y (HUD px, y up), rotation, scale */
  uA: { value: THREE.Vector4[] };
  /** pivot x, y (local), glow, venom lit 0..1 */
  uB: { value: THREE.Vector4[] };
  /** glint position (local x + y * 0.6), flash, stretch x, stretch y */
  uC: { value: THREE.Vector4[] };
  uGlowC: { value: THREE.Color };
  uT: { value: number };
}
const vecs = (x = 0, y = 0, z = 0, w = 0) => Array.from({ length: NP }, () => new THREE.Vector4(x, y, z, w));

function patchParts(m: THREE.MeshStandardMaterial, U: PartU) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aPart;
uniform vec4 uA[${NP}];
uniform vec4 uB[${NP}];
uniform vec4 uC[${NP}];
varying vec2 vLoc;
varying vec4 vPB;
varying vec4 vPC;
varying float vRole;
vec2 hsRot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
  int hsId = int(aPart.x + 0.5);
  vec4 hsA = uA[hsId];
  objectNormal.xy = hsRot(objectNormal.xy, hsA.z);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  {
    vec4 hsB = uB[hsId];
    vec4 hsC = uC[hsId];
    vLoc = transformed.xy;
    vPB = hsB;
    vPC = hsC;
    vRole = aPart.y;
    vec2 d = (transformed.xy - hsB.xy) * vec2(hsC.z, hsC.w) * hsA.w;
    transformed.xy = hsA.xy + hsB.xy + hsRot(d, hsA.z);
    transformed.z *= hsA.w;
  }`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uGlowC;
uniform float uT;
varying vec2 vLoc;
varying vec4 vPB;
varying vec4 vPC;
varying float vRole;
float hsSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(1e-4, dot(ba, ba)), 0.0, 1.0); return length(pa - ba * h); }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  {
    // the venom windows: lit up to their share of stamina, from the rear joint forward
    vec3 ven = vec3(0.03, 0.62, 0.01);
    if (vRole > 5.5) {
      // the carnelian heart: a faint warm glow through the stone with the beat; nearly gone, cracks that glow with
      // the soul it leaks
      totalEmissiveRadiance += vec3(0.9, 0.3, 0.08) * 0.07 * vPB.w;
      if (vPB.z > 0.001 && dot(diffuseColor.rgb, vec3(0.33)) > 0.06) {
        vec2 p = vLoc;
        float d = 99.0;
        float c = vPB.z * 3.2;
        #define CRK(a, b, at) if (c > at) d = min(d, hsSeg(p, a, mix(a, b, clamp(c - at, 0.0, 1.0))));
        CRK(vec2(-24.2, 5.0), vec2(-22.8, 0.8), 0.0)
        CRK(vec2(-22.8, 0.8), vec2(-24.6, -3.6), 0.5)
        CRK(vec2(-24.6, -3.6), vec2(-25.6, -7.4), 1.0)
        CRK(vec2(-25.6, -7.4), vec2(-29.0, -12.6), 1.5)
        CRK(vec2(-42.2, 2.2), vec2(-40.6, -2.2), 0.9)
        CRK(vec2(-40.6, -2.2), vec2(-42.4, -5.6), 1.5)
        CRK(vec2(-42.4, -5.6), vec2(-40.2, -9.4), 2.0)
        CRK(vec2(-33.4, -13.4), vec2(-35.2, -16.0), 2.3)
        float pl = 0.75 + 0.25 * sin(uT * 7.0);
        if (d < 2.0) diffuseColor.rgb *= 0.25;
        if (d < 1.0) totalEmissiveRadiance += mix(vec3(0.3, 0.8, 1.0), vec3(1.0), 1.0 - d) * 1.8 * pl;
      }
    } else if (vRole > 4.5) {
      // the veins: soul light, brightest on the beat
      metalnessFactor = 0.0;
      roughnessFactor = 0.7;
      totalEmissiveRadiance += vec3(0.28, 0.75, 1.0) * (0.25 + 0.95 * vPB.w);
    } else if (vRole > 3.5) {
      // a venom drop: always lit, deep poison green
      metalnessFactor = 0.0;
      roughnessFactor = 0.9;
      diffuseColor.rgb = ven * 0.3;
      totalEmissiveRadiance += ven * 1.1;
    } else if (vRole > 0.5 && vRole < 2.5) {
      float x0 = vRole < 1.5 ? 2.0 : 1.0, x1 = vRole < 1.5 ? 12.0 : 11.4;
      bool on = vLoc.x < mix(x0, x1, clamp(vPB.w, 0.0, 1.0)) && vPB.w > 0.001;
      // (the glass is lit from inside: no studio reflections washing the venom pale)
      metalnessFactor = 0.0;
      roughnessFactor = 0.95;
      if (on) {
        // lit venom: deep green glass with a bright core streak that runs along the window
        float sw = 0.8 + 0.2 * sin(uT * 3.4 + vLoc.x * 0.7 + vLoc.y * 0.9);
        float core = 1.0 - smoothstep(0.4, 1.6, abs(vLoc.y - 0.5));
        // (kept below the tone curve's shoulder so it stays a saturated poison green, never mint)
        diffuseColor.rgb = ven * 0.12;
        totalEmissiveRadiance += ven * (0.62 + 0.5 * core) * sw + vec3(0.1, 0.5, 0.0) * core * 0.18 * sw;
      } else diffuseColor.rgb = vec3(0.03, 0.06, 0.03);
    }
    // the molten inlay breathes
    if (vRole > 2.5 && vRole < 3.5) totalEmissiveRadiance += vec3(1.0, 0.5, 0.1) * (0.45 + 0.15 * sin(uT * 2.3 + vLoc.x * 0.15));
    // a glint sweeping a piece (metal catches it) and its glow when it pops
    float band = 1.0 - smoothstep(0.0, 5.0, abs(vLoc.x + vLoc.y * 0.6 - vPC.x));
    float metal = 0.25 + 0.75 * metalnessFactor;
    if (vRole < 4.5) totalEmissiveRadiance += uGlowC * (vPB.z * 0.45 * metal + band * metal * 1.1);
    totalEmissiveRadiance += vec3(1.0) * vPC.y * 0.7;
  }`
      );
  };
  m.customProgramCacheKey = () => 'hudset-parts-3';
}

/** a damped spring (sub-stepped) */
class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, dt: number, k = 220, c = 16) {
    const n = Math.min(8, Math.ceil(dt / (1 / 120)));
    const h = Math.min(dt, 0.1) / Math.max(1, n);
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * k - this.v * c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

/** what the frame reacts to this frame (Hud fills it) */
export interface FrameState {
  rank: number;
  /** the bounty's share of the way to the next rank */
  frac: number;
  bounty: number;
  gold: number;
  /** the slots' figures (a rise pops and glints the slot) */
  figs: number[];
  /** stamina 0..1, and the dry count ('staminaEmpty') */
  stamina: number;
  empty: number;
  /** soul 0..1, a fresh hurt 0..1 */
  hp: number;
  hurt: number;
  /** the day's key (a new one glints the pylon) */
  day: string;
  /** which hanging wells hold a picture */
  wells: [boolean, boolean];
  /** 0..1 calm fade of the vitals */
  fade: number;
  /** how many counter cells under the header hold something (the cave keeps the purse only), and whether the dawn
   *  pylon has a count to show (not below ground): what has nothing to show folds away */
  cells?: number;
  pylon?: boolean;
}

const BACK = { rank: 0, bar: 1, fill: 2, wing: 3, slot0: 6, ingot: 10, plinth: 11, hp: 12, pylon: 13, well0: 14, cradle0: 16, cyl: 18 };
const FRONT = { heart: 0, endcap: 1, seg0: 2, sting: 9, drop: 10, arrow: 11, tag: 12, aorta: 13 };

/** the shop pointer (ui/ProgressLadder): where the winged arrow stands and turns, and its distance tag (HUD px) */
export interface CompassAnchor {
  x: number;
  y: number;
  /** heading: 0 up, clockwise (radians) */
  ang: number;
  alpha: number;
  tag: { x: number; y: number };
}

export class HudSet3D {
  /** the frame behind the 2D canvas (Hud3D renders it first) */
  readonly back = new THREE.Scene();
  private backMesh: THREE.Mesh | null = null;
  private frontMesh: THREE.Mesh | null = null;
  private bU: PartU = { uA: { value: vecs(0, 0, 0, 1) }, uB: { value: vecs() }, uC: { value: vecs(-999, 0, 1, 1) }, uGlowC: { value: new THREE.Color(1, 0.82, 0.48) }, uT: { value: 0 } };
  private fU: PartU = { uA: { value: vecs(0, 0, 0, 1) }, uB: { value: vecs() }, uC: { value: vecs(-999, 0, 1, 1) }, uGlowC: { value: new THREE.Color(0.4, 1, 0.2) }, uT: { value: 0 } };
  private kit: SetKit | null = null;
  private buildKey = '';
  private t = 0;
  // springs and states
  private sp = Array.from({ length: NP }, () => ({ y: new Spring(), r: new Spring(), s: new Spring(1), glow: 0, glint: -999, flash: 0, hover: 0 }));
  private fsp = Array.from({ length: NP }, () => ({ y: new Spring(), r: new Spring(), s: new Spring(1), flash: 0 }));
  private last: FrameState | null = null;
  private fillShown = 0;
  private stamShown = 1;
  private wave = -1;
  /** the tail's slow curl (full: tighter, the sting raised; low: it sags) */
  private curl = new Spring(0);
  /** the venom drop's life (s; negative: waiting), where it is and how fast it falls */
  private drip = { t: -1, x: 0, y: 0, v: 0 };
  private cmpK = new Spring(0);
  /** the heart's beat phase (beats) */
  private beat = 0;
  private cmpAng = 0;
  private cmpLast: CompassAnchor | null = null;
  private wellK = [new Spring(0), new Spring(0)];
  private cellK = [new Spring(1), new Spring(1), new Spring(1), new Spring(1)];
  private pylonK = new Spring(1);
  private shown = { cells: 4, pylon: true };
  private cylK = new Spring(0);
  /** the revolver cylinder (Hud3D): its centre and radius (HUD px); its seal sits behind it */
  cyl: { x: number; y: number; R: number; on: boolean } | null = null;
  private hoverAt: { x: number; y: number } | null = null;
  private press: { x: number; y: number; t: number } | null = null;
  /** the piece the pointer is over (Hud reads it for the slot tags) */
  hover = -1;
  ready = false;

  constructor(private front: THREE.Scene) {
    // the overlay UI rig (kit/Palette UI_LIGHT), no back light (the HUD keeps its light count)
    this.back.add(...uiLights(1, false));
    void SetKit.load().then((k) => (this.kit = k));
    window.addEventListener('pointermove', this.onMove, { passive: true });
    window.addEventListener('pointerdown', this.onDown, { passive: true });
  }
  private onMove = (e: PointerEvent) => {
    this.hoverAt = document.pointerLockElement || e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY };
  };
  private onDown = (e: PointerEvent) => {
    if (document.pointerLockElement) return;
    this.press = { x: e.clientX, y: e.clientY, t: 0 };
  };

  private build(L: FrameLayout) {
    const kit = this.kit!;
    void L;
    if (this.buildKey === 'set' && this.backMesh) return;
    this.buildKey = 'set';
    const back: Place[] = [
      { name: 'hs_rank', part: BACK.rank },
      { name: 'hs_bar', part: BACK.bar },
      { name: 'hs_fill', part: BACK.fill, role: 3 },
      { name: 'hs_wing', part: BACK.wing },
      ...[0, 1, 2, 3].map((i) => ({ name: 'hs_slot', part: BACK.slot0 + i })),
      // (stood on the purse well's onyx floor, 5.4 set px up: sunk to the back plane, only the top bar showed)
      { name: 'hs_ingot', part: BACK.ingot, z: 5.4 },
      { name: 'hs_plinth', part: BACK.plinth },
      { name: 'hs_hp', part: BACK.hp },
      { name: 'hs_pylon', part: BACK.pylon },
      { name: 'hs_well', part: BACK.well0 },
      { name: 'hs_well', part: BACK.well0 + 1 },
      { name: 'hs_cradle', part: BACK.cradle0 },
      { name: 'hs_cradle', part: BACK.cradle0 + 1 },
      { name: 'hs_cylmount', part: BACK.cyl },
    ];
    // (the heart's muscle and its ink hull: role 6, its veins of soul light: role 5)
    const front: Place[] = [
      { name: 'hs_heart', part: FRONT.heart, role: 6 },
      { name: 'hs_heartv', part: FRONT.heart, role: 5 },
      { name: 'hs_aorta', part: FRONT.aorta },
      { name: 'hs_endcap', part: FRONT.endcap },
    ];
    for (let i = 0; i < NSEG; i++) front.push({ name: 'hs_tseg', part: FRONT.seg0 + i }, { name: 'hs_twin', part: FRONT.seg0 + i, role: 1 });
    front.push({ name: 'hs_tsting', part: FRONT.sting }, { name: 'hs_tswin', part: FRONT.sting, role: 2 });
    front.push({ name: 'hs_drop', part: FRONT.drop, role: 4 }, { name: 'hs_arrow', part: FRONT.arrow }, { name: 'hs_tag', part: FRONT.tag });
    const make = (list: Place[], U: PartU, scene: THREE.Scene, old: THREE.Mesh | null) => {
      if (old) {
        old.geometry.dispose();
        old.removeFromParent();
      }
      let mat = old?.material as THREE.MeshStandardMaterial | undefined;
      if (!mat) {
        mat = kit.atlas.clone();
        mat.envMap = kit.atlas.envMap;
        patchParts(mat, U);
      }
      const mesh = new THREE.Mesh(mergeParts(kit, list), mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      return mesh;
    };
    this.backMesh = make(back, this.bU, this.back, this.backMesh);
    this.frontMesh = make(front, this.fU, this.front, this.frontMesh);
    this.ready = true;
  }

  /** the slot (0..3) or piece the pointer is over, from the layout (css px -> HUD px) */
  private hit(L: FrameLayout, s: number, at: { x: number; y: number } | null) {
    if (!at) return -1;
    const x = at.x / s, y = at.y / s;
    const inR = (r: Rect) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    for (let i = 0; i < this.shown.cells; i++) if (inR(L.slots[i].box)) return BACK.slot0 + i;
    if (inR(L.head)) return BACK.rank;
    if (this.shown.pylon && inR(L.pylon)) return BACK.pylon;
    if (inR(L.vitals)) return BACK.plinth;
    return -1;
  }

  update(dt: number, L: FrameLayout | null, st: FrameState | null, s: number, visible: boolean, cmp: CompassAnchor | null = null) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    if (!this.kit || !L || !st) {
      if (this.backMesh) this.backMesh.visible = false;
      if (this.frontMesh) this.frontMesh.visible = false;
      return;
    }
    this.build(L);
    const bm = this.backMesh!, fm = this.frontMesh!;
    // the studio light, once the UI kit is in
    const env = UiKit.peek()?.env;
    if (env)
      for (const m of [bm.material, fm.material] as THREE.MeshStandardMaterial[])
        if (m.envMap !== env) {
          m.envMap = env;
          m.needsUpdate = true;
        }
    bm.visible = fm.visible = visible;
    if (!visible) return;
    bm.scale.setScalar(s);
    fm.scale.setScalar(s);
    const k = L.k;
    const prev = this.last ?? st;
    this.shown = { cells: Math.max(1, Math.min(4, st.cells ?? 4)), pylon: st.pylon ?? true };
    if (!this.last) {
      // (the first frame stands as the scene lays it out: a cell or pylon it keeps folded never shows folding,
      // which left two empty cell stubs up in the cave while slow first frames ran the fold)
      this.cellK.forEach((sp, i) => ((sp.x = i < this.shown.cells ? 1 : 0), (sp.v = 0)));
      this.pylonK.x = this.shown.pylon ? 1 : 0;
      this.pylonK.v = 0;
    }
    const A = this.bU.uA.value, Bv = this.bU.uB.value, C = this.bU.uC.value;
    const t = this.t;
    // ------------------------------------------------ reactions
    const P = this.sp;
    const pop = (i: number, amt = 1, glint = true) => {
      P[i].s.v += 3.2 * amt;
      P[i].y.v += 40 * amt;
      P[i].glow = Math.max(P[i].glow, amt);
      if (glint && P[i].glint < -50) P[i].glint = -30;
    };
    if (st.rank !== prev.rank) {
      pop(BACK.rank, 1.4);
      pop(BACK.bar, 0.6);
      P[BACK.wing].r.v -= 3.5;
      P[BACK.wing].glow = 1;
    }
    if (st.bounty > prev.bounty) {
      P[BACK.bar].glow = Math.max(P[BACK.bar].glow, 0.5);
      P[BACK.fill].glow = 1;
      if (P[BACK.bar].glint < -50) P[BACK.bar].glint = -30;
    }
    if (st.gold > prev.gold) {
      pop(BACK.slot0, 0.5, false);
      P[BACK.ingot].y.v += 90;
      P[BACK.ingot].r.v += (Math.random() - 0.5) * 6;
      P[BACK.ingot].glow = 1;
      if (P[BACK.slot0].glint < -50) P[BACK.slot0].glint = -30;
    }
    for (let i = 1; i < 4; i++) if ((st.figs[i] ?? 0) > (prev.figs[i] ?? 0)) pop(BACK.slot0 + i, 0.8);
    if (st.day !== prev.day) {
      pop(BACK.pylon, 0.5);
      P[BACK.pylon].glint = -60;
    }
    if (st.hurt > 0.5 && prev.hurt <= 0.5) {
      P[BACK.plinth].y.v -= 60;
      P[BACK.hp].y.v -= 80;
      P[BACK.hp].flash = 0.6;
    }
    if (st.hp > prev.hp + 0.01) P[BACK.hp].glow = 1;
    // hover and touch: the piece under the pointer lifts; a press springs it
    const hv = this.hit(L, s, this.hoverAt);
    this.hover = hv;
    if (this.press) {
      const hp = this.hit(L, s, this.press);
      if (hp >= 0) {
        P[hp].s.v -= 2.4;
        P[hp].glint = -30;
      }
      this.press = null;
    }
    // ------------------------------------------------ the back pieces
    const fy = (v: number) => -v; // HUD y (down) -> mesh y (up)
    const set = (i: number, x: number, y: number, piv: [number, number], extraR = 0, sx = 1, sy = 1, hoverLift = 0) => {
      const p = P[i];
      p.hover += ((hv === i ? 1 : 0) - p.hover) * Math.min(1, dt * 12);
      const yy = p.y.step(0, dt, 260, 14);
      const rr = p.r.step(0, dt, 200, 12);
      const ss = p.s.step(1 + p.hover * 0.035, dt, 300, 15);
      p.glow = Math.max(0, p.glow - dt * 1.6);
      p.flash = Math.max(0, p.flash - dt * 3);
      if (p.glint > -50) {
        p.glint += dt * 190;
        if (p.glint > 220) p.glint = -999;
      }
      A[i].set(x + p.hover * hoverLift, fy(y) + yy * 0.06 * k + p.hover * k * 1.2, rr * 0.05 + extraR, ss * k);
      Bv[i].set(piv[0], piv[1], Math.min(1, p.glow + p.hover * 0.25), 0);
      C[i].set(p.glint, p.flash, sx, sy);
    };
    set(BACK.rank, L.hx, L.hy, [15, -20]);
    set(BACK.bar, L.hx + 30 * k, L.hy + 14 * k, [0, 0]);
    // the inlay fills toward the next rank (a rank-up empties it at once)
    if (st.frac < this.fillShown - 0.3) this.fillShown = 0;
    this.fillShown += (st.frac - this.fillShown) * Math.min(1, dt * 4);
    set(BACK.fill, L.fill.x, L.fill.y, [0, 0], 0, Math.max(0.001, this.fillShown), 1);
    set(BACK.wing, L.wing.x, L.wing.y, [0, 0], Math.sin(t * 1.3) * 0.018);
    for (let i = 0; i < 4; i++) {
      // (a cell with nothing to show folds away into its left end)
      const f = Math.max(0.0001, this.cellK[i].step(i < this.shown.cells ? 1 : 0, dt, 200, 14));
      set(BACK.slot0 + i, L.slots[i].x, L.slots[i].y, [0, 0], 0, f, f, 2 * k);
    }
    {
      const w = L.slots[0].well;
      // the whole pyramid of three bars framed to fill the well's opening (about 15 set px across), centred in it
      set(BACK.ingot, w.x, w.y, [0, -0.7], 0, 1.0, 1.0);
    }
    {
      // the revolver cylinder's sun-seal sits behind it (built for a 19 px cylinder); it stays put while the
      // cylinder swings out to reload, and folds away with it
      const c = this.cyl;
      const sc = this.cylK.step(c && c.on ? 1 : 0, dt, 200, 14);
      const f = Math.max(0.0001, sc * ((c?.R ?? 19) / 19 / k));
      set(BACK.cyl, c?.x ?? 0, c?.y ?? 0, [0, 0], Math.sin(t * 0.6) * 0.02, f, f);
    }
    set(BACK.plinth, L.vx, L.vb, [0, 0]);
    set(BACK.hp, L.hpAt.x, L.hpAt.y, [29, 10], 0, HPK, HPK);
    for (let i = 0; i < 2; i++) set(BACK.cradle0 + i, L.cradles[i], L.glass.cy + L.glass.R, [0, 0]);
    // (the dawn pylon folds away where there is no dawn to count: below ground)
    const pk = Math.max(0.0001, this.pylonK.step(this.shown.pylon ? 1 : 0, dt, 200, 14));
    set(BACK.pylon, L.px, L.py, [-80, -26], 0, pk, pk);
    for (let i = 0; i < 2; i++) {
      const sc = this.wellK[i].step(st.wells[i] && this.shown.pylon ? 1 : 0, dt, 180, 13);
      const w = L.wells[i];
      set(BACK.well0 + i, w.x, w.y, [15, 0], Math.sin(t * 1.1 + i * 1.7) * 0.03 * sc, Math.max(0.0001, sc), Math.max(0.0001, sc));
    }
    this.bU.uT.value = t;

    // ------------------------------------------------ the front: the reliquary's lid and cap, Serket's tail
    const FA = this.fU.uA.value, FB = this.fU.uB.value, FC = this.fU.uC.value;
    const F = this.fsp;
    const stam = Math.max(0, Math.min(1, st.stamina));
    const spent = stam < this.stamShown - 0.004;
    const back = stam > this.stamShown + 0.004;
    if (spent) {
      // a whip: the stinger flicks, the tail kinks
      F[FRONT.sting].r.v += Math.min(14, 2 + (this.stamShown - stam) * 120);
      for (let i = 0; i < NSEG; i++) F[FRONT.seg0 + i].r.v += Math.sin(i * 1.3) * 2;
    }
    if (back && this.wave < 0 && stam - this.stamShown > 0.03) this.wave = 0;
    if (st.empty !== prev.empty) {
      for (let i = 0; i <= NSEG; i++) {
        F[FRONT.seg0 + i].flash = 1;
        F[FRONT.seg0 + i].y.v += (Math.random() - 0.5) * 120;
      }
    }
    // the lights follow quickly but not instantly (a drain flashes the windows it leaves)
    const before = this.stamShown;
    this.stamShown += (stam - this.stamShown) * Math.min(1, dt * (spent ? 14 : 6));
    const nW = NSEG + 1;
    for (let i = 0; i < nW; i++) {
      const a = Math.max(0, Math.min(1, before * nW - i)), b = Math.max(0, Math.min(1, this.stamShown * nW - i));
      if (a > 0.5 && b <= 0.5) F[FRONT.seg0 + i].flash = 1;
    }
    if (this.wave >= 0) {
      this.wave += dt * 14;
      if (this.wave > nW + 2) this.wave = -1;
    }
    const full = stam > 0.995;
    const fset = (i: number, x: number, y: number, piv: [number, number], r0: number, sc: number, lit: number, glow: number) => {
      const p = F[i];
      const yy = p.y.step(0, dt, 240, 12);
      const rr = p.r.step(0, dt, 160, 9);
      const ss = p.s.step(1, dt, 260, 14);
      p.flash = Math.max(0, p.flash - dt * 4);
      FA[i].set(x, fy(y) + yy * 0.05 * k, r0 + rr * 0.04, ss * sc * k);
      FB[i].set(piv[0], piv[1], glow, lit);
      FC[i].set(-999, p.flash, 1, 1);
    };
    const shake = st.hurt * 2.2 * k;
    const jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake;
    // THE HEART beats (lub-dub), faster as the soul runs low; soul light pulses through its veins with each beat;
    // nearly gone it cracks, the cracks glowing with the soul it leaks (HudVessels drips it)
    {
      const hp = Math.max(0, Math.min(1, st.hp));
      const low = Math.max(0, Math.min(1, (0.42 - hp) / 0.3));
      this.beat += dt * (1.05 + 1.6 * low);
      const f = this.beat % 1;
      const g = (c: number, w: number) => Math.exp(-(((f - c) / w) ** 2)) + Math.exp(-(((f - 1 - c) / w) ** 2));
      const b = g(0.0, 0.055) + 0.6 * g(0.24, 0.05);
      const crack = Math.max(0, Math.min(1, (0.24 - hp) / 0.18));
      const heal = P[BACK.hp].glow;
      fset(FRONT.heart, L.glass.x0 + jx, L.glass.cy + jy, HEART_PIV, Math.sin(t * 0.9) * 0.01, HEARTK * (1 + 0.065 * b), Math.min(1.4, 0.3 + 0.7 * b + heal * 0.6), crack);
      fset(FRONT.aorta, L.glass.x0 + jx, L.glass.cy + jy, [0, 0], 0, HEARTK * (1 + 0.012 * b), 0, 0);
    }
    fset(FRONT.endcap, L.glass.x1 + jx, L.glass.cy + jy, [0, 0], 0, LIDK, 0, 0);
    // SERKET'S TAIL rises out of the socket on the reliquary's end cap and arches low over the glass, the telson
    // hooked down over the soul; it breathes and sways, whips when stamina is spent, curls tighter and raises
    // the sting when full
    this.curl.step(full ? 1 : stam < 0.25 ? -1 : 0, dt, 40, 7);
    let x = L.tail.x, y = -L.tail.y;
    let a = TAIL_A0 + this.curl.x * 0.05;
    let tip: [number, number] | null = null;
    for (let i = 0; i <= NSEG; i++) {
      const sc = TAILK * (1.04 - 0.02 * i) * (i === NSEG ? 1.08 : 1);
      const lit = Math.max(0, Math.min(1, this.stamShown * nW - i));
      const wv = this.wave >= 0 ? Math.max(0, 1 - Math.abs(this.wave - i) / 1.4) : 0;
      const sting = i === NSEG;
      const p = F[FRONT.seg0 + i];
      const rr = p.r.step(0, dt, 160, 9) * 0.04;
      const yy = p.y.step(0, dt, 240, 12) * 0.04 * k;
      p.flash = Math.max(0, p.flash - dt * 4);
      const rot = a + rr;
      FA[FRONT.seg0 + i].set(x + jx * 0.5, y + yy, rot, sc * k);
      FB[FRONT.seg0 + i].set(0, 0, wv + (sting && full ? 0.3 + 0.25 * Math.sin(t * 5) : 0), lit);
      FC[FRONT.seg0 + i].set(-999, p.flash, 1, 1);
      if (sting) {
        // the aculeus tip (hs_tsting's local px) in the HUD's mesh space
        const lx = 13.4 * sc * k, ly = 15.6 * sc * k, c = Math.cos(rot), sn = Math.sin(rot);
        tip = [x + lx * c - ly * sn, y + yy + lx * sn + ly * c];
      }
      const L0 = TSEG * sc * k * 0.93;
      x += Math.cos(rot) * L0;
      y += Math.sin(rot) * L0;
      // the curl per joint: breathing, a sway running down the tail, the whip and the full-tail curl
      a += TAIL_CURL[Math.min(i, NSEG - 1)] * (1 + this.curl.x * 0.12) + Math.sin(t * 1.9 - i * 0.8) * 0.035 + rr * 0.6;
    }
    // the venom drop: when the tail is full a bead swells on the sting's point, falls and is gone
    {
      const d = this.drip;
      if (full && tip && d.t < 0) d.t = 0;
      let dsc = 0, dx = tip ? tip[0] : 0, dy = tip ? tip[1] : 0;
      if (d.t >= 0) {
        d.t += dt;
        if (d.t < 0.9) {
          dsc = Math.min(1, d.t / 0.9);
          d.x = dx;
          d.y = dy;
          d.v = 0;
        } else {
          d.v += 260 * k * dt;
          d.y -= d.v * dt;
          dx = d.x;
          dy = d.y;
          dsc = Math.max(0, 1 - (d.t - 0.9) / 0.5);
          if (d.t > 1.4) d.t = full ? -0.6 : -1;
        }
      } else if (d.t > -1) d.t = Math.min(-0.0001, d.t + dt);
      FA[FRONT.drop].set(dx, dy, 0, Math.max(0.0001, dsc * 1.3 * k));
      FB[FRONT.drop].set(0, 0, 0, 0);
      FC[FRONT.drop].set(-999, 0, 1, 1);
    }
    // the shop pointer: the winged arrow turns to the shop, the stepped tag under it carries the distance
    {
      const al = cmp ? cmp.alpha : 0;
      this.cmpK.step(al > 0.3 ? 1 : 0, dt, 160, 12);
      const sc = Math.max(0.0001, this.cmpK.x);
      if (cmp) this.cmpLast = cmp;
      const c0 = this.cmpLast;
      if (c0) {
        const want = Math.PI / 2 - c0.ang;
        this.cmpAng += Math.atan2(Math.sin(want - this.cmpAng), Math.cos(want - this.cmpAng)) * Math.min(1, dt * 9);
        FA[FRONT.arrow].set(c0.x, -c0.y + Math.sin(t * 3.1) * 0.6 * k, this.cmpAng, sc * 1.15 * k);
        FA[FRONT.tag].set(c0.tag.x, -c0.tag.y, Math.sin(t * 1.7) * 0.02, sc * k);
      } else {
        FA[FRONT.arrow].set(0, 0, 0, 0.0001);
        FA[FRONT.tag].set(0, 0, 0, 0.0001);
      }
      for (const i of [FRONT.arrow, FRONT.tag]) {
        FB[i].set(0, 0, 0, 0);
        FC[i].set(-999, 0, 1, 1);
      }
    }
    this.fU.uT.value = t;
    this.last = { ...st, figs: [...st.figs] };
  }

  dispose() {
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerdown', this.onDown);
    for (const m of [this.backMesh, this.frontMesh]) {
      if (!m) continue;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.removeFromParent();
    }
  }
}
