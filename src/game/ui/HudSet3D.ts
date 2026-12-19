// THE HUD SET: the run HUD's frame, modelled in Blender (tools/blender/hud_set.py -> models/ui/hud_set.glb) and
// drawn here as live 3D in the HUD's orthographic CSS-pixel camera. One connected Egyptian set, no round shapes:
//
//  • THE LEFT PYLON RAIL: a winged cartouche header (a battered sandstone rank block under a painted cavetto
//    cornice, its rank on a sunk lapis panel; the onyx bounty bar with an obelisk tip and a shen tie bar; the
//    molten-gold inlay below it filling toward the next rank; a falcon's wing hanging under it), a papyrus-umbel
//    capital and a bundled-papyrus column running down the left edge, and four stepped cartouche SLOTS on
//    corbels off the column (gold, the next boss, the next zone, blueprints), each with a square stepped well and an
//    onyx figure strip. The purse's well holds three sculpted gold deben ingots.
//  • THE VITALS: the column's foot lands on a stepped plinth. On it lies the soul reliquary (its glass and the
//    soul liquid are HudVessels' shader quad) stoppered by a falcon-head canopic lid with an obelisk cap at the far
//    end; a stepped onyx plate carries the soul's figure. STAMINA is SERKET'S TAIL lying along the plinth: seven
//    bone-chitin segments and the telson, their venom windows lit from the base toward the stinger.
//  • THE TOP-RIGHT PYLON: a stepped lintel with a cornice, the DAY cartouche, the lapis countdown strip and a
//    stepped niche the soul hourglass stands in; two angular wells hang under it for the omen and the road.
// Type and pictures are drawn by the 2D layers over the frame (Hud, ProgressLadder, DayPlaque, OmenBadge), at the
// places frameLayout() gives them. The whole frame is two meshes (one behind the 2D canvas, one in front with the
// tail and the reliquary's lid and cap): every piece rides its own spring through a uniform array (aPart), so
// slots lift on hover, pop and glint when their value rises, the wing flares on a rank-up, the tail sways, whips
// when stamina is spent and lights back up in a running wave as it returns.
import * as THREE from 'three';
import { UiKit } from './kit/UiKit';

export const HUD_SET_URL = 'models/ui/hud_set.glb';

// ======================================================================= the pieces' numbers (hud_set.py)
const SEG = 24; // a column segment
const TSEG = 15; // a tail segment
const NSEG = 7;
const NP = 16;

// ======================================================================= layout (HUD px)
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
  /** the column's centre x, the capital's origin y, the column's top and the foot's top */
  colX: number;
  capY: number;
  colTop: number;
  footY: number;
  /** each slot: its origin (the corbel's left end, centre line), its well (centre, size) and its figure strip */
  slots: { x: number; y: number; well: { x: number; y: number; s: number }; strip: Rect; box: Rect }[];
  /** the vitals: the plinth's bottom left, the glass (mouth, end, axis, radius), the figure's plate, the tail's root */
  vx: number;
  vb: number;
  glass: { x0: number; x1: number; cy: number; R: number };
  hp: Rect;
  tail: { x: number; y: number };
  vitals: Rect;
  /** the pylon's origin (top right), its DAY cartouche, countdown strip, the hourglass niche, the wells */
  px: number;
  py: number;
  day: Rect;
  tag: Rect;
  niche: { x: number; y: number; h: number };
  wells: { x: number; y: number; s: number }[];
  pylon: Rect;
  /** the left rail's header and column of slots as boxes (UiLayout, keep-outs) */
  head: Rect;
  column: Rect;
}

/** where every piece of the frame sits this frame (HUD px; W x H the HUD, k its size factor, slide 0..1 out) */
export function frameLayout(W: number, H: number, k: number, slide: number): FrameLayout {
  const sl = slide * 240;
  const hx = 3 - sl, hy = 3;
  const K = (v: number) => v * k;
  const colX = hx + K(15);
  const capY = hy + K(41.4);
  const colTop = capY + K(13.6);
  const vx = 1 - sl, vb = H - 1;
  // (the foot hangs 12.5 px down from its top onto the plinth's top; the reliquary rests on the plinth)
  const footY = vb - K(15.8 + 12.5);
  const glassCy = vb - K(27);
  const gx0 = vx + K(56), gx1 = vx + K(156);
  const slots: FrameLayout['slots'] = [];
  for (let i = 0; i < 4; i++) {
    const x = colX + K(7), y = hy + K(66 + i * 28);
    slots.push({
      x, y,
      well: { x: x + K(19.5), y, s: K(19) },
      strip: { x: x + K(35), y: y - K(8), w: K(34), h: K(16) },
      box: { x: x - K(2), y: y - K(13), w: K(86), h: K(26) },
    });
  }
  const px = W - 1 + sl, py = 1;
  const pw = K(161.5);
  return {
    k, hx, hy,
    rank: { x: hx + K(4.5), y: hy + K(10), w: K(21), h: K(23) },
    bounty: { x: hx + K(33), y: hy + K(8), w: K(88), h: K(12) },
    fill: { x: hx + K(33), y: hy + K(26.5) },
    wing: { x: hx + K(31), y: hy + K(36) },
    colX, capY, colTop, footY,
    slots,
    vx, vb,
    glass: { x0: gx0, x1: gx1, cy: glassCy, R: K(7) },
    hp: { x: vx + K(176), y: vb - K(15.8) - K(17.2), w: K(50), h: K(14.4) },
    tail: { x: vx + K(31), y: vb - K(9) },
    vitals: { x: vx, y: vb - K(44), w: K(232), h: K(44) },
    px, py,
    day: { x: px - K(148), y: py + K(9.2), w: K(84), h: K(24.4) },
    tag: { x: px - K(153), y: py + K(36.4), w: K(101), h: K(12.4) },
    niche: { x: px - K(25), y: py + K(33.5), h: K(37) },
    wells: [
      { x: px - K(158), y: py + K(57), s: K(30) },
      { x: px - K(124), y: py + K(57), s: K(30) },
    ],
    pylon: { x: px - pw, y: py, w: pw, h: K(56) },
    head: { x: hx - K(1), y: hy, w: K(144), h: K(51) },
    column: { x: hx, y: hy + K(51), w: K(98), h: slots[3].y + K(13) - (hy + K(51)) },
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
          return (SetKit.loaded = new SetKit(geos, a));
        } catch (e) {
          console.warn('[hud] the HUD set failed to load', e);
          return null;
        }
      })();
    return SetKit.pending;
  }
  constructor(private geos: Map<string, THREE.BufferGeometry>, readonly atlas: THREE.MeshStandardMaterial) {}
  geo(name: string) {
    return this.geos.get(name) ?? null;
  }
}

/** one piece placed into a merged mesh: its part, its role (1 a tail window, 2 the telson's window, 3 the molten
 *  inlay), a local offset and an optional stretch */
interface Place {
  name: string;
  part: number;
  role?: number;
  at?: [number, number];
  sy?: number;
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
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i) + ox, P.getY(i) * sy + oy, P.getZ(i));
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
varying float vRole;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  {
    // the venom windows: lit up to their share of stamina, from the rear joint forward
    if (vRole > 0.5 && vRole < 2.5) {
      float x0 = vRole < 1.5 ? 2.4 : 1.0, x1 = vRole < 1.5 ? 12.4 : 11.4;
      bool on = vLoc.x < mix(x0, x1, clamp(vPB.w, 0.0, 1.0)) && vPB.w > 0.001;
      vec3 ven = vec3(0.22, 1.0, 0.06);
      // (the glass is lit from inside: no studio reflections washing the venom pale)
      metalnessFactor = 0.0;
      roughnessFactor = 0.95;
      if (on) {
        // lit venom: deep green glass with a bright core streak that runs along the window
        float sw = 0.8 + 0.2 * sin(uT * 3.4 + vLoc.x * 0.7 + vLoc.y * 0.9);
        float core = 1.0 - smoothstep(0.4, 1.6, abs(vLoc.y + 0.5));
        diffuseColor.rgb = ven * 0.22;
        totalEmissiveRadiance += ven * (1.0 + 0.8 * core) * sw;
      } else diffuseColor.rgb = vec3(0.05, 0.08, 0.04);
    }
    // the molten inlay breathes
    if (vRole > 2.5) totalEmissiveRadiance += vec3(1.0, 0.5, 0.1) * (0.45 + 0.15 * sin(uT * 2.3 + vLoc.x * 0.15));
    // a glint sweeping a piece (metal catches it) and its glow when it pops
    float band = 1.0 - smoothstep(0.0, 5.0, abs(vLoc.x + vLoc.y * 0.6 - vPC.x));
    float metal = 0.25 + 0.75 * metalnessFactor;
    totalEmissiveRadiance += uGlowC * (vPB.z * 0.45 * metal + band * metal * 1.1);
    totalEmissiveRadiance += vec3(1.0) * vPC.y * 0.7;
  }`
      );
  };
  m.customProgramCacheKey = () => 'hudset-parts-1';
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
}

const BACK = { rank: 0, bar: 1, fill: 2, wing: 3, col: 4, foot: 5, slot0: 6, ingot: 10, plinth: 11, hp: 12, pylon: 13, well0: 14 };
const FRONT = { stopper: 0, endcap: 1, seg0: 2, sting: 9 };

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
  private wellK = [new Spring(0), new Spring(0)];
  private hoverAt: { x: number; y: number } | null = null;
  private press: { x: number; y: number; t: number } | null = null;
  /** the piece the pointer is over (Hud reads it for the slot tags) */
  hover = -1;
  ready = false;

  constructor(private front: THREE.Scene) {
    this.back.add(new THREE.HemisphereLight(0xfff4e0, 0x6a4a30, 1.1));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
    key.position.set(-0.45, 0.8, 1).normalize();
    const fill = new THREE.DirectionalLight(0x9fc4ff, 0.5);
    fill.position.set(0.8, -0.2, 0.6);
    this.back.add(key, fill);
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
    const k = L.k;
    // the column runs from under the capital to the foot's top, its segments stretched a little to land exactly
    const len = Math.max(SEG, (L.footY - L.colTop) / k + 2);
    const n = Math.max(1, Math.round(len / SEG));
    const key = n + ':' + len.toFixed(0);
    if (key === this.buildKey && this.backMesh) return;
    this.buildKey = key;
    const sy = len / (n * SEG);
    // (the capital hangs from its origin; the shaft's segments run down from under it)
    const col: Place[] = [{ name: 'hs_capital', part: BACK.col }];
    for (let i = 0; i < n; i++) col.push({ name: 'hs_colseg', part: BACK.col, at: [0, -13.6 - i * SEG * sy], sy });
    const back: Place[] = [
      { name: 'hs_rank', part: BACK.rank },
      { name: 'hs_bar', part: BACK.bar },
      { name: 'hs_fill', part: BACK.fill, role: 3 },
      { name: 'hs_wing', part: BACK.wing },
      ...col,
      { name: 'hs_foot', part: BACK.foot },
      ...[0, 1, 2, 3].map((i) => ({ name: 'hs_slot', part: BACK.slot0 + i })),
      { name: 'hs_ingot', part: BACK.ingot },
      { name: 'hs_plinth', part: BACK.plinth },
      { name: 'hs_hp', part: BACK.hp },
      { name: 'hs_pylon', part: BACK.pylon },
      { name: 'hs_well', part: BACK.well0 },
      { name: 'hs_well', part: BACK.well0 + 1 },
    ];
    const front: Place[] = [{ name: 'hs_stopper', part: FRONT.stopper }, { name: 'hs_endcap', part: FRONT.endcap }];
    for (let i = 0; i < NSEG; i++) front.push({ name: 'hs_tseg', part: FRONT.seg0 + i }, { name: 'hs_twin', part: FRONT.seg0 + i, role: 1 });
    front.push({ name: 'hs_tsting', part: FRONT.sting }, { name: 'hs_tswin', part: FRONT.sting, role: 2 });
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
    for (let i = 0; i < 4; i++) if (inR(L.slots[i].box)) return BACK.slot0 + i;
    if (inR(L.head)) return BACK.rank;
    if (inR(L.pylon)) return BACK.pylon;
    if (inR(L.vitals)) return BACK.plinth;
    return -1;
  }

  update(dt: number, L: FrameLayout | null, st: FrameState | null, s: number, visible: boolean) {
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
    set(BACK.col, L.colX, L.capY, [0, 0]);
    set(BACK.foot, L.colX, L.footY - 0.0, [0, 0]);
    for (let i = 0; i < 4; i++) set(BACK.slot0 + i, L.slots[i].x, L.slots[i].y, [0, 0], 0, 1, 1, 2 * k);
    {
      const w = L.slots[0].well;
      set(BACK.ingot, w.x, w.y + 1.5 * k, [0, -1], 0, 1.35, 1.35);
    }
    set(BACK.plinth, L.vx, L.vb, [0, 0]);
    set(BACK.hp, L.vx + 172 * k, L.vb - 15.8 * k, [29, 10]);
    set(BACK.pylon, L.px, L.py, [-80, -26]);
    for (let i = 0; i < 2; i++) {
      const sc = this.wellK[i].step(st.wells[i] ? 1 : 0, dt, 180, 13);
      const w = L.wells[i];
      set(BACK.well0 + i, w.x, w.y, [15, 0], Math.sin(t * 1.1 + i * 1.7) * 0.03 * sc, Math.max(0.0001, sc), Math.max(0.0001, sc));
    }
    // (the plinth and the slots never shrink below the column: hover only lifts and grows them a little)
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
    fset(FRONT.stopper, L.glass.x0 + jx, L.glass.cy + jy, [0, 0], Math.sin(t * 0.9) * 0.01, 1, 0, P[BACK.hp].glow * 0.4);
    fset(FRONT.endcap, L.glass.x1 + jx, L.glass.cy + jy, [0, 0], 0, 1, 0, 0);
    // the tail: segments grow toward the telson; a slow wave sways it on the plinth
    let x = L.tail.x;
    for (let i = 0; i <= NSEG; i++) {
      const sc = 0.84 + 0.04 * i;
      const lit = Math.max(0, Math.min(1, this.stamShown * nW - i));
      const wv = this.wave >= 0 ? Math.max(0, 1 - Math.abs(this.wave - i) / 1.4) : 0;
      const sway = Math.sin(t * 2.1 - i * 0.7) * (0.018 + 0.012 * i / NSEG);
      const sting = i === NSEG;
      const r0 = sting ? (full ? 0.16 + Math.sin(t * 4) * 0.03 : -0.02) + sway * 2 : sway;
      fset(FRONT.seg0 + i, x, L.tail.y + Math.sin(t * 2.1 - i * 0.7) * 0.5 * k, [0, 0], r0, sc, lit, wv + (sting && full ? 0.35 + 0.25 * Math.sin(t * 5) : 0));
      x += TSEG * sc * k * 0.97;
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
