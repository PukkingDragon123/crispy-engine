// The working Nile: the people, boats, beasts and drift that make the river live.
//  - Rocks: NileGen's granite cataract ledges, rock islands and river boulders drawn as
//    pixel-textured sculpted blocks, with colliders (obstacles, cover). NileFlow bends
//    the current round them; the river shader paints their foam collars and wakes.
//  - Shadow workers (every human is a black, featureless shadow), each on a procedural
//    work loop: farmers lifting shadufs and hoeing and reaping the fields, fishermen
//    casting nets from papyrus skiffs, boatmen poling feluccas, brick makers treading,
//    carrying, moulding and stacking mud bricks, a haul crew dragging a colossus on its
//    sledge while a man pours water before the runners, washerwomen beating linen at the
//    bank, porters and scribes counting grain at a granary, builders on a temple works
//    (basket carriers up the ramp, masons, a man on the scaffold, a lever crew).
//    Combat scares them: shots and enemies close by make them duck, a fight on top of
//    them or a blast sends them running; they come back when it is quiet. In the burnt
//    river they are fleeing ghosts; when Ra's fire sweeps the valley they turn to smoke.
//  - Ibis flocks and grey herons fishing the shallows (they take off when the hunter
//    comes near), hippos wallowing (ear flicks, yawns, dives).
//  - The current carries the debris (palm logs, lotus, papyrus rafts), the fishing
//    skiffs and feluccas, and the enemies wading or swimming in it.
// Self-registering like WorldLife: RunScene constructs it on the Nile stage; it ticks on
// the engine's after-update hook and removes itself when its world is disposed.
import * as THREE from 'three';
import type { Ctx } from '../Ctx';
import type { NileSite } from './NileGen';
import type { NileWater } from './NileWater';
import type { NileRock } from './NileFlow';
import { burnAt } from './NileBurn';
import { InstRig, InstBatch, crowdMaterial, place } from './NileCrowd';
import { buildRigGeo } from '../../engine/voxel/Rig';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { downsampleModel } from '../../engine/voxel/VoxelModel';
import { sharedVoxelMaterial, makeVoxelMaterial, globalUniforms } from '../../engine/render/VoxelMaterial';
import { buildSkinGeometry, type SkinHint } from './BlockSkin';
import { pixelAtlas, PIXEL_GLSL } from './PixelTex';
import { shadowHumanRig } from '../models/shadowHuman';
import * as W from '../models/props/nileWorks';
import { ibisRig, heronRig, riverHippoRig } from '../models/props/nileFauna';
import { rnd } from '../../engine/math/rand';

interface PlayerLike {
  pos: THREE.Vector3;
  alive: boolean;
  board?: { vel: THREE.Vector3 };
}
type V3 = [number, number, number];
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (t: number) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
/** keyframe ramp: value at t through (time, value) pairs, eased */
const keys = (t: number, k: number[]) => {
  if (t <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) if (t <= k[i]) return k[i - 1] + (k[i + 1] - k[i - 1]) * ease((t - k[i - 2]) / (k[i] - k[i - 2]));
  return k[k.length - 1];
};
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();
const _cam = new THREE.Vector3();
/** static pieces this far (m, ground plane) from the hunter can still throw a shadow into the sun's shadow map */
const SHADOW_REACH = 110;
const _ws = { h: 0, depth: 0, fx: 0, fz: 0, gx: 0, gz: 0, lava: 0, molten: false, amp: 0 };

/** a tool's grip frame in the hand: tool +z along `z`, tool +y along `y` (hand space), offset */
function grip(z: V3, y: V3, off: V3 = [0, 0, 0]) {
  const Z = new THREE.Vector3(...z).normalize(), Y = new THREE.Vector3(...y).normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  Y.crossVectors(Z, X);
  return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(off[0], off[1], off[2]);
}
const GRIPS: Record<string, THREE.Matrix4> = {
  hoe: grip([0, -0.95, -0.3], [0, -0.3, 0.95], [0, -0.04, 0.02]),
  sickle: grip([0, -0.6, 0.8], [0, 0.8, 0.6], [0, -0.04, 0.03]),
  mallet: grip([0, -0.5, 0.86], [0, 0.86, 0.5], [0, -0.04, 0.03]),
  staff: grip([0, 1, 0], [0, 0, -1], [0, -0.04, 0.02]),
  jar: grip([0, 0, 1], [0, 1, 0], [0, -0.1, 0.06]),
  cloth: grip([0, -1, 0.1], [0, 0.1, 1], [0, -0.05, 0.04]),
  palette: grip([0, 0, 1], [0, 1, 0], [0, -0.05, 0.05]),
  mould: grip([1, 0, 0], [0, 1, 0], [-0.12, -0.1, 0.12]),
  brick: grip([1, 0, 0], [0, 1, 0], [-0.16, -0.1, 0.1]),
  basket: grip([0, 0, 1], [0, 1, 0], [0, 0.06, 0]),
  sack: grip([0, 0, 1], [0, 1, 0], [0.14, 0.24, 0.02]),
};

// ------------------------------------------------------------------ the pose buffer
class Poser {
  ang: Float32Array;
  idx: Record<string, number>;
  /** root: drop (m), lean (pitch), roll, extra yaw */
  drop = 0;
  pitch = 0;
  roll = 0;
  yaw = 0;
  constructor(rig: InstRig) {
    this.ang = new Float32Array(rig.n * 3);
    this.idx = rig.index;
  }
  reset() {
    this.ang.fill(0);
    this.drop = this.pitch = this.roll = this.yaw = 0;
  }
  a(name: string, x: number, y = 0, z = 0) {
    const i = this.idx[name];
    if (i === undefined) return;
    this.ang[i * 3] += x;
    this.ang[i * 3 + 1] += y;
    this.ang[i * 3 + 2] += z;
  }
  /** a left/right pair (the right side mirrored) */
  lr(base: string, x: number, y = 0, z = 0) {
    this.a(base + '_l', x, y, z);
    this.a(base + '_r', x, -y, -z);
  }
}
/** a walk (or, with run > 0, a run) on the buffer; returns the root bob (m) */
function walk(ps: Poser, ph: number, amp: number, run = 0) {
  const s = Math.sin(ph), c = Math.cos(ph);
  const k = 1 + run * 0.6;
  ps.a('thigh_l', -0.42 * s * amp * k - run * 0.2);
  ps.a('thigh_r', 0.42 * s * amp * k - run * 0.2);
  ps.a('shin_l', Math.max(0, c) * 0.75 * amp * k + 0.08 + run * 0.35);
  ps.a('shin_r', Math.max(0, -c) * 0.75 * amp * k + 0.08 + run * 0.35);
  ps.a('arm_l', 0.26 * s * amp * (1 + run * 1.6));
  ps.a('arm_r', -0.26 * s * amp * (1 + run * 1.6));
  ps.a('fore_l', -0.2 * amp - run * 1.1);
  ps.a('fore_r', -0.2 * amp - run * 1.1);
  ps.a('pelvis', 0, 0.08 * s * amp);
  ps.a('torso', 0.04 * amp + run * 0.28, -0.1 * s * amp);
  ps.a('robe', 0.03 * s * amp, 0, 0.02 * c * amp);
  ps.a('tail', 0.15 * amp + run * 0.4, 0, 0.04 * s * amp);
  return Math.abs(c) * 0.025 * amp * (1 + run * 2.5);
}
function crouch(ps: Poser, hipY: number, k: number, shake: number) {
  // ducking: knees down, curled over, hands clasped over the head
  ps.lr('thigh', -1.7 * k, 0, 0.16 * k);
  ps.lr('shin', 2.3 * k);
  ps.a('torso', 0.8 * k + shake);
  ps.a('head', 0.45 * k);
  ps.lr('arm', -2.4 * k, 0, 0.4 * k);
  ps.lr('fore', -1.9 * k);
  ps.drop += hipY * 0.5 * k;
}
function kneel(ps: Poser, hipY: number) {
  ps.lr('thigh', -1.5, 0, 0.06);
  ps.lr('shin', 2.75);
  ps.drop += hipY * 0.66;
}
function seatCross(ps: Poser, hipY: number) {
  ps.a('thigh_l', -1.45, 0, 0.75);
  ps.a('thigh_r', -1.45, 0, -0.75);
  ps.lr('shin', 2.25, 0, 0);
  ps.drop += hipY * 0.84;
}

// ------------------------------------------------------------------ runtime records
type FigState = 'work' | 'duck' | 'flee' | 'cower' | 'back' | 'smoke';
interface Fig {
  site: SiteRT;
  role: string;
  woman: boolean;
  /** placement now */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** where the job keeps it (world) */
  hx: number;
  hz: number;
  hyaw: number;
  ph: number;
  st: FigState;
  t: number;
  tx: number;
  tz: number;
  ghost: boolean;
  /** on a boat (its deck frame) */
  boat: Boat | null;
  /** local station on the boat (m) */
  bx: number;
  bz: number;
  tools: { id: W.ToolId; hand: 'hand_l' | 'hand_r' | 'head_top' | 'back' }[];
  /** extra matrix from the job (a net in the air, a pole) */
  seed: number;
  fade: number;
}
interface SiteRT {
  s: NileSite;
  figs: Fig[];
  /** site frame */
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  clock: number;
  /** 0 calm, 1 duck, 2 flee */
  danger: number;
  calm: number;
  tx: number;
  tz: number;
  dist: number;
  /** haul: progress (m) along the track; build/brick: free state */
  prog: number;
  rest: number;
  phi: number;
  psi: number;
  tip: number;
  len: number;
}
interface Boat {
  kind: 'skiff' | 'felucca';
  site: SiteRT;
  x: number;
  z: number;
  y: number;
  yaw: number;
  vx: number;
  vz: number;
  pitch: number;
  roll: number;
  /** felucca lane: arc length, direction (+1 downstream), across fraction */
  s: number;
  dir: number;
  u: number;
  turn: number;
  /** a skiff's station */
  hx: number;
  hz: number;
  net: { t: number; x: number; z: number; ox: number; oz: number; open: number; y: number; live: boolean };
  pole: { on: boolean; top: THREE.Vector3; bot: THREE.Vector3 };
}
interface Bird {
  kind: 'ibis' | 'heron';
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  st: 'feed' | 'stand' | 'fly' | 'land';
  t: number;
  ph: number;
  hx: number;
  hz: number;
  hy: number;
  tx: number;
  tz: number;
  ty: number;
  perch: boolean;
  next: number;
}
interface Hippo {
  x: number;
  z: number;
  yaw: number;
  dive: number;
  st: 'wallow' | 'yawn' | 'under' | 'rise';
  t: number;
  ear: number;
  ph: number;
  hx: number;
  hz: number;
}
interface Floater {
  kind: 0 | 1 | 2;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  wy: number;
  ph: number;
  r: number;
}

let skinMat: THREE.Material | null = null;
const skinMaterial = () => (skinMat ??= makeVoxelMaterial({ pixel: { tex: pixelAtlas(), glsl: PIXEL_GLSL, near: 62, far: 110 } }));
const geoOf = (nm: W.NM, skin?: SkinHint) =>
  skin ? buildSkinGeometry(nm.model, { voxelSize: nm.voxelSize, pivot: nm.pivot ?? 'bottom', hint: skin }) : buildVoxelGeometry(nm.model, { voxelSize: nm.voxelSize, pivot: nm.pivot ?? 'bottom' });
const geoFar = (nm: W.NM, f = 2) => {
  const ds = downsampleModel(nm.model, f, 0.3);
  const pv = nm.pivot;
  return buildVoxelGeometry(ds, { voxelSize: nm.voxelSize * f, pivot: pv === 'bottom' || !pv ? 'bottom' : [pv[0] / f, pv[1] / f, pv[2] / f] });
};

export class NileLife {
  private root = new THREE.Group();
  private hook = (dt: number) => this.update(dt);
  private off: (() => void)[] = [];
  private river: NileWater;
  private L: number;
  private burned: boolean;
  private sites: SiteRT[] = [];
  private figs: Fig[] = [];
  private boats: Boat[] = [];
  private birds: Bird[] = [];
  private hippos: Hippo[] = [];
  private floaters: Floater[] = [];
  private men!: InstRig;
  private women!: InstRig;
  private ghostRig!: InstRig;
  private ghostMat!: THREE.ShaderMaterial;
  private psMan!: Poser;
  private psWoman!: Poser;
  private hipMan = 0.9;
  private hipWoman = 0.85;
  private ibis: InstRig | null = null;
  private heron: InstRig | null = null;
  private hippo: InstRig | null = null;
  private psBird: Poser | null = null;
  private psHeron: Poser | null = null;
  private psHippo: Poser | null = null;
  private tools = new Map<string, InstBatch>();
  private dyn = new Map<string, InstBatch>();
  private danger: { x: number; z: number; r: number; t: number; hard: boolean }[] = [];
  private time = 0;
  private enemyT = 0;
  private frustum = new THREE.Frustum();
  /** the static batches (rocks, set pieces): culled to the view and the shadow map every frame */
  private fixed: InstBatch[] = [];
  private burnSeen = 0;

  constructor(private ctx: Ctx, private player: () => PlayerLike) {
    const world = ctx.world;
    const nile = world.nile;
    this.river = world.river!;
    this.L = world.sa.waterLevel;
    this.burned = !!nile?.burned;
    if (!nile || !this.river) {
      this.dyn.clear();
      return;
    }
    const t0 = performance.now();
    this.root.name = 'nileLife';
    world.group.add(this.root);
    this.buildRocks(nile.river.rocks);
    this.buildCrowds();
    for (const s of nile.sites) this.addSite(s);
    this.layoutStatics();
    this.spawnFloaters();
    ctx.engine.onAfterUpdate.push(this.hook);
    (window as unknown as { __nileLife: NileLife }).__nileLife = this; // dev handle (headless checks)
    this.off.push(ctx.events.on('explosion', (p: { x: number; z: number }, r: number) => this.danger.push({ x: p.x, z: p.z, r: Math.max(16, (r ?? 3) * 5), t: this.time, hard: true })));
    this.off.push(ctx.events.on('shot', () => {
      const p = this.player().pos;
      this.danger.push({ x: p.x, z: p.z, r: 16, t: this.time, hard: false });
    }));
    console.log(`[nile] life: ${this.sites.length} scenes, ${this.figs.length} workers, ${this.boats.length} boats, ${this.birds.length} birds, ${this.hippos.length} hippos, ${nile.river.rocks.length} rocks in ${(performance.now() - t0).toFixed(0)} ms`);
  }

  private dispose() {
    const h = this.ctx.engine.onAfterUpdate;
    const i = h.indexOf(this.hook);
    if (i >= 0) h.splice(i, 1);
    for (const f of this.off) f();
    this.men?.dispose();
    this.women?.dispose();
    this.ghostRig?.dispose();
    this.ibis?.dispose();
    this.heron?.dispose();
    this.hippo?.dispose();
    for (const b of this.tools.values()) b.dispose();
    for (const b of this.dyn.values()) b.dispose();
    this.root.removeFromParent();
  }

  // ------------------------------------------------------------------ rocks
  private buildRocks(rocks: NileRock[]) {
    const groups = new Map<string, NileRock[]>();
    const cls = (rk: NileRock) => (rk.scale < 1.8 ? 0 : rk.scale < 3.3 ? 1 : 2);
    for (const rk of rocks) {
      if (rk.kind === 2) continue; // the obsidian spires are props (Props draws them)
      const kind = this.burned ? 2 : rk.kind;
      const key = `${rk.variant}:${cls(rk)}:${rk.sy < 1.4 ? 0 : 1}:${kind}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      g.push(rk);
      // a rock is a wall to the board and cover from fire
      this.ctx.world.colliders.circle(rk.x, rk.z, rk.r * 0.92, rk.bed - 0.5, rk.top, { data: { material: 'rock' }, tag: 'nileRock' });
    }
    for (const [key, list] of groups) {
      const [v, c, syc, kind] = key.split(':').map(Number);
      const nm = W.riverRock(v, W.ROCK_SIZES[c], W.ROCK_SY[syc], kind as 0 | 1 | 2, v * 3 + c);
      const b = new InstBatch(this.root, geoOf(nm, 'rock'), null, skinMaterial(), list.length, 1e9, 1e9, true);
      b.begin();
      for (const rk of list) {
        const sc = rk.scale / W.ROCK_SIZES[c];
        place(_m, rk.x, rk.y, rk.z, rk.yaw, 0, 0, sc, sc * (rk.sy / W.ROCK_SY[syc]), sc);
        b.add(_m, 0);
      }
      b.end();
      b.freeze();
      this.fixed.push(b);
    }
  }

  // ------------------------------------------------------------------ crowds and batches
  private buildCrowds() {
    const man = buildRigGeo(shadowHumanRig('man'));
    const woman = buildRigGeo(shadowHumanRig('woman'));
    const mat = crowdMaterial();
    this.ghostMat = crowdMaterial({ ghost: true });
    this.men = new InstRig(man, mat, 96, { mid: 24, far: 70, hide: 220, shadow: true });
    this.women = new InstRig(woman, mat, 32, { mid: 18, far: 60, hide: 200, shadow: true, nearDown: 1 });
    this.ghostRig = new InstRig(man, this.ghostMat, 48, { mid: 20, far: 60, hide: 200 });
    this.root.add(this.men.group, this.women.group, this.ghostRig.group);
    this.psMan = new Poser(this.men);
    this.psWoman = new Poser(this.women);
    this.hipMan = man.spec.meta?.hipY ?? 0.9;
    this.hipWoman = woman.spec.meta?.hipY ?? 0.85;
    const tl = (id: W.ToolId, cap: number) => {
      const nm = W.tool(id);
      this.tools.set(id, new InstBatch(this.root, geoOf(nm), null, sharedVoxelMaterial, cap, 1e9, 150, true));
    };
    for (const id of ['hoe', 'sickle', 'jar', 'basket', 'mould', 'mallet', 'palette', 'sack', 'brick', 'staff', 'cloth'] as W.ToolId[]) tl(id, 48);
    tl('pole', 32);
  }
  /** a per-frame instanced batch, built on first use */
  private batch(key: string, mk: () => W.NM, cap: number, o: { skin?: SkinHint; far?: number; hide?: number; lod?: boolean; shadow?: boolean } = {}) {
    let b = this.dyn.get(key);
    if (!b) {
      const nm = mk();
      b = new InstBatch(this.root, geoOf(nm, o.skin), o.lod ? geoFar(nm) : null, o.skin ? skinMaterial() : sharedVoxelMaterial, cap, o.far ?? 60, o.hide ?? 240, o.shadow ?? true);
      this.dyn.set(key, b);
    }
    return b;
  }
  /** a static placement: built once, laid out once */
  private statics = new Map<string, { b: InstBatch | null; mk: () => W.NM; o: { skin?: SkinHint; lod?: boolean }; mats: THREE.Matrix4[] }>();
  private stat(key: string, mk: () => W.NM, m: THREE.Matrix4, o: { skin?: SkinHint; lod?: boolean } = {}) {
    let s = this.statics.get(key);
    if (!s) this.statics.set(key, (s = { b: null, mk, o, mats: [] }));
    s.mats.push(m.clone());
  }
  private layoutStatics() {
    for (const [key, s] of this.statics) {
      if (s.b) continue;
      const nm = s.mk();
      s.b = new InstBatch(this.root, geoOf(nm, s.o.skin), s.o.lod ? geoFar(nm) : null, s.o.skin ? skinMaterial() : sharedVoxelMaterial, s.mats.length, 1e9, 1e9, true);
      s.b.begin();
      for (const m of s.mats) s.b.add(m, 0);
      s.b.end();
      s.b.freeze();
      this.fixed.push(s.b);
      this.dyn.set('static:' + key, s.b);
    }
  }

  // ------------------------------------------------------------------ scenes
  private local(st: SiteRT, lx: number, lz: number, out = { x: 0, z: 0 }) {
    out.x = st.s.x + st.rx * lx + st.fx * lz;
    out.z = st.s.z + st.rz * lx + st.fz * lz;
    return out;
  }
  private ground(x: number, z: number) {
    return this.ctx.world.groundAt(x, z);
  }
  private fig(st: SiteRT, role: string, lx: number, lz: number, yawOff = 0, woman = false, tools: Fig['tools'] = []): Fig {
    const p = this.local(st, lx, lz);
    const f: Fig = {
      site: st, role, woman, x: p.x, y: this.ground(p.x, p.z), z: p.z, yaw: st.s.yaw + yawOff, hx: p.x, hz: p.z, hyaw: st.s.yaw + yawOff, ph: rnd.next() * TAU, st: 'work', t: 0, tx: 0, tz: 0,
      ghost: st.s.job === 'ghost', boat: null, bx: 0, bz: 0, tools, seed: rnd.next(), fade: 1,
    };
    st.figs.push(f);
    this.figs.push(f);
    return f;
  }
  private addSite(s: NileSite) {
    const st: SiteRT = { s, figs: [], fx: Math.sin(s.yaw), fz: Math.cos(s.yaw), rx: Math.cos(s.yaw), rz: -Math.sin(s.yaw), clock: rnd.next() * 30, danger: 0, calm: 9, tx: 0, tz: 0, dist: 1e9, prog: 0, rest: 0, phi: 0, psi: 0, tip: 0, len: 0 };
    const M = new THREE.Matrix4();
    const y0 = s.y;
    switch (s.job) {
      case 'shaduf': {
        if (this.burned) return;
        place(M, s.x, y0 - 0.05, s.z, s.yaw);
        this.stat('shadufFrame', W.shadufFrame, M);
        const f = this.fig(st, 'shaduf', 0.5, 1.55, 0);
        f.y = y0;
        break;
      }
      case 'hoe': {
        if (this.burned) return;
        const crop = s.data?.ck ?? 0;
        for (let i = 0; i < 4; i++) {
          const reap = crop !== 1 && i >= 2;
          this.fig(st, reap ? 'reap' : 'hoe', -3.6 + i * 2.4, (i % 2) * 1.2 - 2, 0, false, [{ id: reap ? 'sickle' : 'hoe', hand: 'hand_r' }]);
        }
        break;
      }
      case 'fish':
      case 'felucca': {
        if (this.burned) return;
        const fel = s.job === 'felucca';
        const b: Boat = {
          kind: fel ? 'felucca' : 'skiff', site: st, x: s.x, z: s.z, y: this.L, yaw: s.yaw, vx: 0, vz: 0, pitch: 0, roll: 0, s: 0, dir: rnd.chance(0.5) ? 1 : -1, u: s.data?.u ?? 0.4, turn: 0, hx: s.x, hz: s.z,
          net: { t: rnd.next() * 11, x: 0, z: 0, ox: 0, oz: 0, open: 0, y: this.L, live: false }, pole: { on: false, top: new THREE.Vector3(), bot: new THREE.Vector3() },
        };
        if (fel) {
          const ch = this.ctx.world.nile!.river.channels[0];
          // the felucca's arc length on the main channel nearest its start
          let best = 0, bd = 1e9;
          for (let k = 0; k < ch.n; k += 4) {
            const d = (ch.x[k] - s.x) ** 2 + (ch.z[k] - s.z) ** 2;
            if (d < bd) {
              bd = d;
              best = ch.s[k];
            }
          }
          b.s = best;
        }
        this.boats.push(b);
        const crew: [string, number, number][] = fel ? [['punt', 0, 2.6], ['helm', 0.2, -3.6]] : [['pole', 0, -1.7], ['cast', 0, 1.3]];
        for (const [role, bx, bz] of crew) {
          const f = this.fig(st, role, 0, 0);
          f.boat = b;
          f.bx = bx;
          f.bz = bz;
          if (role === 'pole' || role === 'punt') f.tools = [];
        }
        break;
      }
      case 'brick': {
        if (this.burned) return;
        place(M, ...this.lp(st, -3, 2.2), st.s.yaw);
        this.stat('mudPit', W.mudPit, M);
        // rows of bricks drying in the sun, two stacks of dry ones
        for (let r = 0; r < 5; r++)
          for (let c = 0; c < 9; c++) {
            const p = this.local(st, 0.4 + c * 0.5, -2.2 + r * 0.6);
            place(M, p.x, this.ground(p.x, p.z) - 0.01, p.z, st.s.yaw + (rnd.next() - 0.5) * 0.08);
            this.stat(r < 2 ? 'brickWet' : 'brickDry', () => W.mudBrick(r < 2 ? 1 : 0), M);
          }
        for (const [lx, lz, k] of [[6.4, -2.6, 0], [6.6, 0.4, 1], [6.2, 3.0, 2]] as const) {
          place(M, ...this.lp(st, lx, lz), st.s.yaw + k * 0.3);
          this.stat('brickStack' + k, () => W.brickStack(k), M);
          const p = this.local(st, lx, lz);
          this.ctx.world.colliders.box(p.x, p.z, 0.8, 0.6, -(st.s.yaw + k * 0.3), this.ground(p.x, p.z) - 0.3, this.ground(p.x, p.z) + 1.3, { data: { material: 'rock' } });
        }
        this.fig(st, 'tread', -3, 2.2);
        this.fig(st, 'carry', -1.5, 2.6, 0, false, [{ id: 'basket', hand: 'head_top' }]);
        this.fig(st, 'mould', 0.2, 2.8, Math.PI / 2, false, [{ id: 'mould', hand: 'hand_r' }]);
        this.fig(st, 'stack', 4, 0, 0, false, [{ id: 'brick', hand: 'hand_r' }]);
        break;
      }
      case 'haul': {
        if (this.burned) return;
        st.len = Math.max(10, Math.hypot((s.data?.x1 ?? s.x) - s.x, (s.data?.z1 ?? s.z) - s.z) - 26);
        st.prog = rnd.next() * st.len * 0.6;
        for (let i = 0; i < 10; i++) {
          const side = i % 2 ? 1 : -1;
          // each hauler walks just outside his tow rope (the ropes splay out ahead of the sledge)
          const z = 7 + Math.floor(i / 2) * 3.6;
          const ropeX = 0.55 * (1 + (1.2 * (z - 2.8)) / 22);
          const f = this.fig(st, 'haul', side * (ropeX + 0.34), z, 0);
          f.bx = side * (ropeX + 0.34);
          f.bz = z;
        }
        const pour = this.fig(st, 'pour', 0, 0, 0, false, [{ id: 'jar', hand: 'hand_r' }]);
        pour.bx = 0.15;
        pour.bz = 1.45;
        const clap = this.fig(st, 'clap', 0, 0);
        clap.bx = 0;
        clap.bz = 0.62;
        for (const sd of [-1, 1]) {
          const j = this.fig(st, 'jarman', 0, 0, 0, false, [{ id: 'jar', hand: 'hand_l' }]);
          j.bx = sd * 2.3;
          j.bz = 0.5 + sd;
        }
        const ov = this.fig(st, 'overseer', 0, 0, 0, false, [{ id: 'staff', hand: 'hand_r' }]);
        ov.bx = 3.4;
        ov.bz = 5;
        // the sledge, the rough-hewn king and the tow ropes are posed per frame (they move)
        break;
      }
      case 'wash': {
        if (this.burned) return;
        const pos: [number, number][] = [[-1.6, 0.9], [0, 1.25], [1.7, 0.8]];
        pos.forEach(([lx, lz], i) => {
          this.fig(st, 'beat', lx, lz, 0, true, [{ id: 'cloth', hand: 'hand_r' }]);
          place(M, ...this.lp(st, lx, lz + 0.6), rnd.next() * TAU, 0, 0, 0.32, 0.2, 0.32);
          this.stat('beatStone' + (i % 2), () => W.riverRock(i % 2 ? 0 : 1, 1.2, 1, 1, 9 + i), M);
        });
        this.fig(st, 'laundry', 0, -3, Math.PI, true, [{ id: 'basket', hand: 'head_top' }]);
        for (let k = 0; k < 4; k++) {
          place(M, ...this.lp(st, -3.4 + k * 2.4 + (k % 2) * 0.3, -6 - (k % 2) * 1.8), st.s.yaw + (rnd.next() - 0.5) * 0.3);
          this.stat('linen' + (k % 2), () => W.linenSheet(k % 2), M);
        }
        break;
      }
      case 'granary': {
        if (this.burned) return;
        place(M, s.x, y0 - 0.05, s.z, s.yaw);
        this.stat('granary', () => W.granaryYard(0), M, { skin: 'mudbrick' });
        // colliders: the plinth and its three silos
        const c = this.local(st, 0, -1.6);
        this.ctx.world.colliders.box(c.x, c.z, 5.2, 2.4, -s.yaw, y0 - 0.5, y0 + 4.8, { data: { material: 'rock' } });
        this.fig(st, 'porter', 4.2, 7, 0, false, [{ id: 'sack', hand: 'back' }]);
        this.fig(st, 'porter', 5.2, 5.5, 0, false, [{ id: 'sack', hand: 'back' }]);
        this.fig(st, 'scribe', -2.4, 1.8, 1.1, false, [{ id: 'palette', hand: 'hand_l' }]);
        this.fig(st, 'scribe', -1.0, 2.4, 0.7, false, [{ id: 'palette', hand: 'hand_l' }]);
        this.fig(st, 'overseer', 0.6, 3.4, 0.4, false, [{ id: 'staff', hand: 'hand_r' }]);
        break;
      }
      case 'build': {
        if (this.burned) return;
        place(M, s.x, y0 - 0.05, s.z, s.yaw);
        this.stat('pylonWorks', () => W.pylonWorks(0), M, { skin: 'stone' });
        this.stat('worksRamp', W.worksRamp, M, { skin: 'mudbrick' });
        this.stat('worksScaffold', W.worksScaffold, M);
        const P = W.WORKS.pylon;
        const c = this.local(st, P.x, P.z);
        for (const sd of [-1, 1]) {
          const q = this.local(st, P.x + sd * 5.4, P.z);
          this.ctx.world.colliders.box(q.x, q.z, 3.6, P.hz, -s.yaw, y0 - 0.5, y0 + 6.6, { data: { material: 'rock' } });
        }
        void c;
        const r = this.local(st, W.WORKS.rampFoot[0], (W.WORKS.rampFoot[2] + W.WORKS.rampHead[2]) / 2);
        this.ctx.world.colliders.box(r.x, r.z, 1.8, (W.WORKS.rampFoot[2] - W.WORKS.rampHead[2]) / 2, -s.yaw, y0 - 0.5, y0 + 3.2, { data: { material: 'rock' } });
        for (let i = 0; i < 3; i++) {
          const f = this.fig(st, 'ramp', W.WORKS.rampFoot[0], W.WORKS.rampFoot[2] + 2, 0, false, [{ id: 'basket', hand: 'head_top' }]);
          f.ph = i / 3;
        }
        for (const m of W.WORKS.masons) this.fig(st, 'mason', m[0], m[2], Math.PI * 0.75, false, [{ id: 'mallet', hand: 'hand_r' }]);
        const d = this.fig(st, 'deck', W.WORKS.deck[0], W.WORKS.deck[2] + 0.2, Math.PI);
        d.y = y0 + W.WORKS.deck[1] + 0.09;
        for (const sd of [-1, 1]) this.fig(st, 'lever', W.WORKS.lever[0] + sd * 0.5, W.WORKS.lever[2] + 1.3, Math.PI);
        break;
      }
      case 'ghost': {
        const n = s.data?.n ?? 3;
        for (let i = 0; i < n; i++) {
          const f = this.fig(st, 'ghost', (rnd.next() - 0.5) * 8, (rnd.next() - 0.5) * 8, rnd.next() * TAU);
          f.ghost = true;
          f.t = rnd.next() * 6;
          this.ghostRun(f);
        }
        break;
      }
      case 'ibis':
      case 'heron': {
        if (this.burned) return;
        const n = s.data?.n ?? 1;
        for (let i = 0; i < n; i++) {
          const a = rnd.next() * TAU, r = s.job === 'ibis' ? 1 + rnd.next() * 4 : 0;
          const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
          const perch = !!s.data?.ck;
          const y = perch ? s.y : Math.max(this.ctx.world.sa.field.heightSmooth(x, z), this.L - 0.35);
          this.birds.push({ kind: s.job, x, y, z, yaw: rnd.next() * TAU, vx: 0, vy: 0, vz: 0, st: 'feed', t: rnd.next() * 4, ph: rnd.next() * TAU, hx: x, hz: z, hy: y, tx: x, tz: z, ty: y, perch, next: 2 + rnd.next() * 6 });
        }
        break;
      }
      case 'hippo': {
        if (this.burned) return;
        const n = s.data?.n ?? 2;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rnd.next(), r = 2 + rnd.next() * 3;
          const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
          this.hippos.push({ x, z, yaw: rnd.next() * TAU, dive: 0, st: 'wallow', t: 4 + rnd.next() * 10, ear: 0, ph: rnd.next() * TAU, hx: x, hz: z });
        }
        break;
      }
    }
    this.sites.push(st);
  }
  private lp(st: SiteRT, lx: number, lz: number): [number, number, number] {
    const p = this.local(st, lx, lz);
    return [p.x, this.ground(p.x, p.z) - 0.04, p.z];
  }
  private ghostRun(f: Fig) {
    // a fleeing ghost: a run of 20-34 m away from its site, then it frays to smoke and starts again
    const st = f.site;
    const a = rnd.next() * TAU;
    f.hx = st.s.x + Math.cos(a) * 3;
    f.hz = st.s.z + Math.sin(a) * 3;
    f.x = f.hx;
    f.z = f.hz;
    const b = a + (rnd.next() - 0.5) * 1.2, d = 20 + rnd.next() * 14;
    f.tx = f.hx + Math.cos(b) * d;
    f.tz = f.hz + Math.sin(b) * d;
    f.yaw = Math.atan2(f.tx - f.x, f.tz - f.z);
  }

  // ------------------------------------------------------------------ debris on the current
  private spawnFloaters() {
    if (this.burned) return;
    for (let i = 0; i < 30; i++) this.floaters.push({ kind: i < 6 ? 1 : i < 12 ? 2 : 0, x: 0, z: 0, vx: 0, vz: 0, yaw: rnd.next() * TAU, wy: 0, ph: rnd.next() * TAU, r: i < 6 ? 1.4 : i < 12 ? 1.0 : 0.4 });
    for (const f of this.floaters) f.x = NaN;
  }
  private placeFloater(f: Floater, px: number, pz: number, first: boolean) {
    const W2 = this.river;
    for (let k = 0; k < 24; k++) {
      const a = rnd.next() * TAU, r = first ? 12 + rnd.next() * 80 : 60 + rnd.next() * 40;
      let x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      W2.sample(x, z, _ws);
      if (_ws.depth < 0.7 || _ws.lava > 0.5) continue;
      // respawns favour the water upstream of the hunter, so drift comes down toward him
      if (!first && (x - px) * _ws.fx + (z - pz) * _ws.fz > 0) {
        x = px - (x - px) * 0.8;
        z = pz - (z - pz) * 0.8;
        W2.sample(x, z, _ws);
        if (_ws.depth < 0.7) continue;
      }
      f.x = x;
      f.z = z;
      f.vx = _ws.fx;
      f.vz = _ws.fz;
      return;
    }
    f.x = NaN;
  }
  private stepFloaters(dt: number, pl: PlayerLike) {
    if (!this.floaters.length) return;
    const W2 = this.river;
    const rocks = this.ctx.world.nile!.river.rocks;
    const B = [this.batch('lotus', W.lotusPad, 24, { hide: 150, shadow: false }), this.batch('palmLog', W.palmLog, 8, { hide: 200 }), this.batch('papyrusRaft', W.papyrusRaft, 8, { hide: 200 })];
    for (const b of B) b.begin();
    const pv = pl.board?.vel;
    for (const f of this.floaters) {
      if (Number.isNaN(f.x) || Math.hypot(f.x - pl.pos.x, f.z - pl.pos.z) > 130) {
        this.placeFloater(f, pl.pos.x, pl.pos.z, Number.isNaN(f.x));
        if (Number.isNaN(f.x)) continue;
      }
      const s = W2.sample(f.x, f.z, _ws);
      if (s.depth < 0.15) {
        f.x = NaN;
        continue;
      }
      // carried by the current (eddies, whirlpools and surge waves included), shoved by the board
      const k = Math.min(1, dt * (f.kind === 0 ? 1.2 : 0.7));
      f.vx += (s.fx - f.vx) * k;
      f.vz += (s.fz - f.vz) * k;
      const dx = f.x - pl.pos.x, dz = f.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d < f.r + 1.2 && d > 1e-3) {
        const push = (f.r + 1.2 - d) * (2 + Math.hypot(pv?.x ?? 0, pv?.z ?? 0) * 0.5);
        f.vx += (dx / d) * push * dt * 3;
        f.vz += (dz / d) * push * dt * 3;
        f.wy += (rnd.next() - 0.5) * push * dt * 3;
      }
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      // off the rocks: slide round them (a log can jam a while against one)
      const near = W2.flow.near(f.x, f.z);
      if (near)
        for (const i of near) {
          const rk = rocks[i];
          const ox = f.x - rk.x, oz = f.z - rk.z, od = Math.hypot(ox, oz), min = rk.r + f.r * 0.5;
          if (od < min && od > 1e-3) {
            f.x = rk.x + (ox / od) * min;
            f.z = rk.z + (oz / od) * min;
            const vn = (f.vx * ox + f.vz * oz) / od;
            if (vn < 0) {
              f.vx -= (vn * ox) / od;
              f.vz -= (vn * oz) / od;
            }
            f.wy += (ox * f.vz - oz * f.vx) * 0.05;
          }
        }
      // logs and rafts swing round to lie along the current, lotus spin in the eddies
      const sp = Math.hypot(f.vx, f.vz);
      if (f.kind !== 0 && sp > 0.2) f.yaw += wrapA(Math.atan2(f.vx, f.vz) - f.yaw) * Math.min(1, dt * 0.4);
      f.wy *= Math.exp(-dt * 0.8);
      f.yaw += f.wy * dt + (f.kind === 0 ? Math.sin(this.time * 0.3 + f.ph) * 0.1 * dt : 0);
      const bob = Math.sin(this.time * 1.4 + f.ph) * 0.02;
      place(_m, f.x, s.h + bob + (f.kind === 1 ? -0.1 : f.kind === 2 ? -0.02 : 0.01), f.z, f.yaw, -s.gz * 0.8 * Math.cos(f.yaw) - s.gx * 0.8 * Math.sin(f.yaw), s.gx * 0.8 * Math.cos(f.yaw) - s.gz * 0.8 * Math.sin(f.yaw));
      B[f.kind].add(_m, d);
    }
    for (const b of B) b.end();
  }

  // ------------------------------------------------------------------ the current on enemies
  private stepEnemies(dt: number) {
    this.enemyT += dt;
    const list = this.ctx.enemies?.list ?? [];
    const p = this.player().pos;
    for (const e of list) {
      if (!e.alive || e.flying || e.isBoss || (e as any).mount || (e as any).vessel) continue;
      const id = ((e as any).def?.id ?? '') as string;
      if (/boat|barge|cannon|ship|battery/i.test(id)) continue;
      if (Math.abs(e.pos.x - p.x) > 90 || Math.abs(e.pos.z - p.z) > 90) continue;
      const s = this.river.sample(e.pos.x, e.pos.z, _ws);
      if (s.depth < 0.45 || e.pos.y > s.h + 0.6) continue;
      // wading or swimming: the river pushes them along (harder in the deep, fast water)
      const k = Math.min(0.75, 0.25 + s.depth * 0.18);
      e.pos.x += s.fx * k * dt;
      e.pos.z += s.fz * k * dt;
    }
  }

  // ------------------------------------------------------------------ fear
  private stepDanger(dt: number) {
    const list = this.ctx.enemies?.list ?? [];
    const now = this.time;
    this.danger = this.danger.filter((d) => now - d.t < 4);
    for (const st of this.sites) {
      if (st.dist > 260) continue;
      // a fight close by makes them duck; one on top of them (or a blast) sends them running.
      // Further off they keep working: the river goes on living round the hunter's war.
      let lvl = 0, tx = st.tx, tz = st.tz;
      let best = 22;
      for (const e of list) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - st.s.x, e.pos.z - st.s.z);
        if (d < best) {
          best = d;
          tx = e.pos.x;
          tz = e.pos.z;
        }
      }
      if (best < 22) lvl = best < 10 ? 2 : 1;
      for (const d of this.danger) {
        const dd = Math.hypot(d.x - st.s.x, d.z - st.s.z);
        if (dd < d.r) {
          const hard = d.hard && dd < d.r * 0.6 && now - d.t < 1.5;
          lvl = Math.max(lvl, hard ? 2 : 1);
          if (hard || best >= 22) {
            tx = d.x;
            tz = d.z;
          }
        }
      }
      // Ra's fire sweeping the valley: everyone runs
      if (burnAt(st.s.x, st.s.z) > 0.02 && st.s.job !== 'ghost') {
        lvl = 2;
        const b = (this.ctx.world as any).burnState as { ox: number; oz: number } | undefined;
        if (b) {
          tx = b.ox;
          tz = b.oz;
        }
      }
      st.tx = tx;
      st.tz = tz;
      if (lvl > 0) {
        st.danger = Math.max(st.danger, lvl);
        st.calm = 0;
      } else {
        st.calm += dt;
        if (st.calm > (st.danger === 2 ? 6 : 2.5)) st.danger = 0;
      }
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number) {
    if (!this.ctx.world.group.parent) return this.dispose();
    const cam = this.ctx.camera;
    cam.getWorldPosition(_cam);
    cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(_m3.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const pl = this.player();
    // the sun's shadow map rides with the hunter (Env.update): what lies well outside it casts nothing into it
    // (every frame, paused too: the camera can still move)
    for (const b of this.fixed) b.cull(this.frustum, pl.pos.x, pl.pos.z, SHADOW_REACH);
    if (dt <= 0) return;
    this.time += dt;
    this.ghostMat.uniforms.uTime.value = globalUniforms.uTime.value;
    for (const st of this.sites) st.dist = Math.hypot(st.s.x - _cam.x, st.s.z - _cam.z);
    this.stepDanger(dt);
    this.stepEnemies(dt);
    this.stepFloaters(dt, pl);
    // the people
    this.men.begin();
    this.women.begin();
    this.ghostRig.begin();
    for (const b of this.tools.values()) b.begin();
    const D = (k: string) => this.dyn.get(k);
    for (const k of ['sweep', 'bucket', 'skiff', 'felucca', 'sail', 'net', 'sledge', 'colossus', 'ropes']) D(k)?.begin();
    for (const b of this.boats) this.stepBoat(b, dt);
    for (const st of this.sites) this.stepSite(st, dt);
    for (const f of this.figs) this.stepFig(f, dt, pl);
    for (const k of ['sweep', 'bucket', 'skiff', 'felucca', 'sail', 'net', 'sledge', 'colossus', 'ropes']) D(k)?.end();
    this.men.end();
    this.women.end();
    this.ghostRig.end();
    for (const b of this.tools.values()) b.end();
    this.stepBirds(dt, pl);
    this.stepHippos(dt, pl);
    if (this.burnSeen < 1) this.burnSeen = Math.max(this.burnSeen, (this.ctx.world as any).burnState?.k ?? 0);
  }

  // ------------------------------------------------------------------ boats
  private stepBoat(b: Boat, dt: number) {
    const R = this.river;
    const st = b.site;
    const s = R.sample(b.x, b.z, _ws);
    const scared = st.danger > 0;
    if (b.kind === 'skiff') {
      // drifting on the current, poled back to its fishing station
      const k = Math.min(1, dt * 0.6);
      b.vx += (s.fx * 0.8 - b.vx) * k;
      b.vz += (s.fz * 0.8 - b.vz) * k;
      const dx = b.hx - b.x, dz = b.hz - b.z, d = Math.hypot(dx, dz);
      b.pole.on = d > 3 && !scared;
      if (b.pole.on) {
        b.vx += (dx / d) * 1.6 * dt;
        b.vz += (dz / d) * 1.6 * dt;
      }
      // bow into the current
      const want = Math.hypot(s.fx, s.fz) > 0.2 ? Math.atan2(-s.fx, -s.fz) : b.yaw;
      b.yaw += wrapA(want - b.yaw) * Math.min(1, dt * 0.5);
    } else {
      // the felucca: down the river under sail mid-stream, back up poled through the slack water by the bank
      const nile = this.ctx.world.nile!;
      const ch = nile.river.channels[0];
      const sp0 = Math.hypot(s.fx, s.fz);
      const down = b.dir > 0;
      const ground = scared ? 0.4 : down ? sp0 * 0.9 + 1.4 : 1.1;
      b.s += ground * b.dir * dt;
      const s0 = st.s.data?.s0 ?? 0, s1 = st.s.data?.s1 ?? ch.s[ch.n - 1];
      if ((b.s > s1 && b.dir > 0) || (b.s < s0 && b.dir < 0)) {
        b.dir = -b.dir;
        b.turn = Math.PI;
      }
      const P = nile.river.pointAt(0, b.s, { x: 0, z: 0, tx: 0, tz: 0, hw: 0 });
      const side = Math.sign(st.s.data?.u ?? 1) || 1;
      let uT = (down ? 0.3 : 0.68) * side;
      // steer clear of rocks ahead
      const ax = P.x + P.tx * b.dir * 10, az = P.z + P.tz * b.dir * 10;
      const near = R.flow.near(ax, az);
      if (near) for (const i of near) {
        const rk = nile.river.rocks[i];
        const ru = ((rk.x - P.x) * -P.tz + (rk.z - P.z) * P.tx) / Math.max(1, P.hw);
        if (Math.abs(ru - uT) < (rk.r + 4) / Math.max(1, P.hw)) uT = ru > uT ? ru - (rk.r + 5) / P.hw : ru + (rk.r + 5) / P.hw;
      }
      b.u += (clamp(uT, -0.85, 0.85) - b.u) * Math.min(1, dt * 0.25);
      const nx = P.x - P.tz * b.u * P.hw, nz = P.z + P.tx * b.u * P.hw;
      b.vx = (nx - b.x) / Math.max(dt, 1e-3);
      b.vz = (nz - b.z) / Math.max(dt, 1e-3);
      if (Math.hypot(b.vx, b.vz) > 12) b.vx = b.vz = 0;
      b.x = nx;
      b.z = nz;
      const want = Math.atan2(P.tx * b.dir, P.tz * b.dir);
      b.yaw += wrapA(want - b.yaw) * Math.min(1, dt * (b.turn > 0 ? 0.5 : 1.2));
      b.turn = Math.max(0, b.turn - dt);
      b.pole.on = !down && !scared;
    }
    if (b.kind === 'skiff') {
      b.x += b.vx * dt;
      b.z += b.vz * dt;
    }
    // keep off the banks and the rocks
    const s2 = R.sample(b.x, b.z, _ws);
    if (s2.depth < 0.6) {
      const g = this.river.river.hit(b.x, b.z, { ch: 0, main: true, s: 0, u: 0, d: 0, e: 0, hw: 0, depth: 0, speed: 0, rough: 0, tx: 1, tz: 0 });
      if (g) {
        b.x -= -g.tz * Math.sign(g.u) * dt * 2;
        b.z -= g.tx * Math.sign(g.u) * dt * 2;
      }
    }
    // ride the swell: height, pitch and roll from the surface slope
    const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
    b.y = s2.h;
    b.pitch += (-(s2.gx * sy + s2.gz * cy) * 0.9 - b.pitch) * Math.min(1, dt * 3);
    b.roll += ((s2.gx * cy - s2.gz * sy) * 0.9 + Math.sin(this.time * 0.9 + st.clock) * 0.025 - b.roll) * Math.min(1, dt * 3);
    const sp = Math.hypot(b.vx - s2.fx, b.vz - s2.fz);
    if (sp > 0.6) R.wake(b.x, b.z, b.vx, b.vz, b.kind === 'felucca' ? 1.4 : 0.9);
    const dist = Math.hypot(b.x - _cam.x, b.z - _cam.z);
    if (dist > 280) return;
    place(_m, b.x, b.y, b.z, b.yaw, b.pitch, b.roll);
    if (b.kind === 'skiff') this.batch('skiff', () => W.papyrusSkiff(0), 16, { lod: true, far: 50, hide: 260 }).add(_m, dist);
    else {
      this.batch('felucca', () => W.feluccaHull(0), 12, { lod: true, far: 60, hide: 300 }).add(_m, dist);
      // the lateen yard and sail at the mast head, swung a little to the wind
      _m2.makeRotationY(0.25 * Math.sin(this.time * 0.2 + st.clock) + (b.dir > 0 ? 0.2 : -0.1));
      _m2.setPosition(0, 7.2, 1.25);
      _m3.multiplyMatrices(_m, _m2);
      this.batch('sail', W.feluccaSail, 12, { lod: true, far: 60, hide: 300 }).add(_m3, dist);
    }
  }
  /** a point in a boat's deck frame (world) */
  private onBoat(b: Boat, lx: number, ly: number, lz: number, out: THREE.Vector3) {
    place(_m2, b.x, b.y, b.z, b.yaw, b.pitch, b.roll);
    return out.set(lx, ly, lz).applyMatrix4(_m2);
  }

  // ------------------------------------------------------------------ scene clocks (shaduf sweep, haul progress)
  private stepSite(st: SiteRT, dt: number) {
    st.clock += dt;
    if (st.dist > 240) return;
    const s = st.s;
    if (s.job === 'shaduf') {
      const S = W.SHADUF;
      const T = 9, t = st.clock % T;
      const scared = st.danger > 0;
      const phDown = Math.asin(clamp((s.y + S.pivotY - this.L - S.rope - 0.05) / S.front, 0.05, 0.62));
      const up = -0.42;
      if (!scared) {
        st.phi = keys(t, [0, up, 2.2, phDown, 3.0, phDown, 5.0, -0.34, 7.4, -0.3, 9, up]);
        st.psi = keys(t, [0, 0, 5.0, 0, 6.4, 1.15, 7.4, 1.15, 9, 0]);
        st.tip = keys(t, [6.4, 0, 6.8, 1.3, 7.3, 1.3, 7.6, 0]);
      } else st.phi += (-0.5 - st.phi) * Math.min(1, dt * 1.5);
      // the sweep, its bucket hanging plumb from the tip
      const dist = st.dist;
      place(_m, s.x, s.y - 0.05, s.z, s.yaw);
      _m2.makeRotationY(st.psi);
      _m.multiply(_m2);
      _m2.makeTranslation(0, S.pivotY, 0);
      _m.multiply(_m2);
      _m2.makeRotationX(st.phi);
      _m.multiply(_m2);
      this.batch('sweep', W.shadufSweep, 24, { lod: true, far: 50, hide: 200 }).add(_m, dist);
      _v.set(0, 0.05, S.front).applyMatrix4(_m);
      place(_m2, _v.x, _v.y, _v.z, s.yaw + st.psi, 0, st.tip);
      this.batch('bucket', W.shadufBucket, 24, { hide: 160 }).add(_m2, dist);
      // water spilling from the full bucket, poured into the basin
      if (dist < 60) {
        const P = this.ctx.particles;
        const lift = t > 3 && t < 6.4, pour = st.tip > 0.6;
        if ((lift && rnd.chance(dt * 6)) || (pour && rnd.chance(dt * 30)))
          P.emit({ pos: { x: _v.x, y: _v.y - 1.4, z: _v.z }, count: pour ? 3 : 1, vel: { x: 0, y: -0.5, z: 0 }, spread: pour ? 0.5 : 0.1, gravity: 9, drag: 0.2, life: [0.25, 0.5], size: [0.05, 0.03], sprite: 'dot3', color: [0xdff6fa, 0x9ad8e4, 0xffffff] });
        if (t > 2.0 && t < 2.3 && rnd.chance(dt * 8)) this.river.splash(_v.x, _v.z, 0.35);
      }
    } else if (s.job === 'haul') {
      if (st.rest > 0) {
        st.rest -= dt;
        // the crew rest at the end of the track; when no one is looking the next block comes up
        _v.set(s.x, s.y + 2, s.z);
        if (st.rest <= 0 && (st.dist > 90 || !this.frustum.containsPoint(_v))) st.prog = 0;
        else if (st.rest <= 0) st.rest = 2;
      } else if (st.danger === 0) {
        st.prog += 0.28 * (0.75 + 0.25 * Math.max(0, Math.sin(st.clock * 2.6))) * dt;
        if (st.prog >= st.len) {
          st.prog = st.len;
          st.rest = 10;
        }
      }
      const p = this.local(st, 0, st.prog);
      const y = this.ground(p.x, p.z) - 0.02;
      place(_m, p.x, y, p.z, s.yaw);
      this.batch('sledge', W.sledge, 4, { lod: true, far: 60, hide: 260 }).add(_m, st.dist);
      _m2.makeTranslation(0, 0.38, -0.2);
      _m3.multiplyMatrices(_m, _m2);
      this.batch('colossus', W.roughColossus, 4, { lod: true, far: 60, hide: 300 }).add(_m3, st.dist);
      this.batch('ropes', () => W.towRopes(22), 4, { hide: 160 }).add(_m, st.dist);
    }
  }

  // ------------------------------------------------------------------ the people at work
  private stepFig(f: Fig, dt: number, pl: PlayerLike) {
    const st = f.site;
    if (st.dist > 240 && !f.boat) return;
    const woman = f.woman;
    const ps = woman ? this.psWoman : this.psMan;
    const hip = woman ? this.hipWoman : this.hipMan;
    ps.reset();
    const job = st.s.job;
    // fear: duck where they stand, or run from what is coming and cower until it is quiet
    if (f.st !== 'smoke' && !f.ghost) {
      if (burnAt(f.x, f.z) > 0.4) {
        // the fire catches them: they burn away into smoke
        f.st = 'smoke';
        f.ghost = true;
        f.t = 0;
        this.ctx.particles.emit({ pos: { x: f.x, y: f.y + 1, z: f.z }, count: 6, spread: 0.6, up: 1.2, life: [1, 2], size: [0.5, 1.4], sprite: ['puff0', 'puff1'], color: [0x2a2420, 0x4a3e36], alpha: 0.5, drag: 1 });
      } else if (st.danger === 2 && (f.st === 'work' || f.st === 'duck') && !f.boat) {
        this.fleeFrom(f, st.tx, st.tz);
      } else if (st.danger === 1 && f.st === 'work') {
        f.st = 'duck';
        f.t = 0;
      } else if (st.danger === 0 && (f.st === 'duck' || f.st === 'cower')) {
        f.st = f.st === 'duck' ? 'work' : 'back';
      }
    }
    f.t += dt;
    f.ph += dt;
    let moving = false;
    if (f.st === 'flee' || f.st === 'back' || f.st === 'smoke') {
      const tx = f.st === 'back' ? f.hx : f.tx, tz = f.st === 'back' ? f.hz : f.tz;
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
      const sp = f.st === 'back' ? 1.4 : 4.6;
      if (d > 0.4) {
        f.x += (dx / d) * Math.min(d, sp * dt);
        f.z += (dz / d) * Math.min(d, sp * dt);
        f.yaw += wrapA(Math.atan2(dx, dz) - f.yaw) * Math.min(1, dt * 8);
        moving = true;
        const bob = walk(ps, f.ph * (f.st === 'back' ? 6.5 : 11), 1, f.st === 'back' ? 0 : 1);
        ps.drop -= bob;
        if (f.st !== 'back') {
          // running scared: arms thrown up, looking back over the shoulder now and then
          ps.lr('arm', -1.2 - 0.6 * Math.sin(f.ph * 11), 0, 0.3);
          ps.a('head', -0.1, Math.sin(f.ph * 1.3) > 0.7 ? 1.0 : 0);
        }
      } else if (f.st === 'flee') {
        f.st = 'cower';
        f.t = 0;
      } else if (f.st === 'back') {
        f.st = 'work';
        f.yaw = f.hyaw;
      }
      if (f.st === 'smoke' && f.t > 4) {
        f.fade = 0;
        return;
      }
      f.y = this.ground(f.x, f.z);
    } else if (f.st === 'cower' || f.st === 'duck') {
      crouch(ps, hip, 1, Math.sin(f.ph * 23) * 0.03);
      if (f.boat) this.boatFrame(f);
    } else if (f.ghost) {
      this.ghostJob(f, ps, dt);
      moving = true;
    } else {
      this.job(f, ps, hip, dt, pl);
    }
    void moving;
    if (f.fade <= 0) return;
    // draw
    const dist = Math.hypot(f.x - _cam.x, f.z - _cam.z);
    place(_m, f.x, f.y - ps.drop, f.z, f.yaw + ps.yaw, ps.pitch, ps.roll);
    const rig = f.ghost ? this.ghostRig : woman ? this.women : this.men;
    if (f.ghost && woman) return;
    if (!rig.add(_m, ps.ang, dist)) return;
    if (f.ghost || dist > 120) return;
    for (const t of f.tools) {
      const b = this.tools.get(t.id);
      if (!b) continue;
      rig.socket(t.hand, _m2);
      const g = GRIPS[t.id];
      if (g) _m2.multiply(g);
      b.add(_m2, dist);
    }
  }
  private fleeFrom(f: Fig, tx: number, tz: number) {
    let a = Math.atan2(f.x - tx, f.z - tz);
    if (!Number.isFinite(a)) a = rnd.next() * TAU;
    for (let k = 0; k < 10; k++) {
      const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.45 + (rnd.next() - 0.5) * 0.3;
      const d = 14 + rnd.next() * 10;
      const x = f.x + Math.sin(b) * d, z = f.z + Math.cos(b) * d;
      if (this.river.isWater(x, z, 0.05) || !this.ctx.world.field.inBounds(x, z, 8)) continue;
      f.tx = x;
      f.tz = z;
      f.st = 'flee';
      f.t = 0;
      return;
    }
    f.st = 'duck';
  }
  private boatFrame(f: Fig) {
    const b = f.boat!;
    this.onBoat(b, f.bx, 0.24, f.bz, _v);
    f.x = _v.x;
    f.y = _v.y;
    f.z = _v.z;
    f.yaw = b.yaw + (f.role === 'helm' ? 0 : 0);
  }

  private job(f: Fig, ps: Poser, hip: number, dt: number, pl: PlayerLike) {
    const st = f.site;
    const t = f.ph;
    switch (f.role) {
      case 'shaduf': {
        // hands on the rope: hauling the bucket down, guiding it up, swinging it round to the basin
        const T = 9, k = st.clock % T;
        const reach = keys(k, [0, -2.7, 2.2, -1.0, 3.0, -1.0, 5.0, -2.3, 6.4, -1.9, 7.4, -1.4, 9, -2.7]);
        ps.lr('arm', reach, 0, 0.08);
        ps.lr('fore', -0.35);
        ps.a('torso', keys(k, [0, 0.05, 2.2, 0.38, 3.0, 0.4, 5, 0.1, 9, 0.05]));
        const bend = keys(k, [0, 0, 2.2, 0.5, 3.0, 0.5, 5, 0.1, 9, 0]);
        ps.lr('thigh', -bend * 0.6);
        ps.lr('shin', bend);
        ps.drop += bend * 0.12;
        ps.a('head', -0.35 + bend * 0.2);
        f.yaw = st.s.yaw + st.psi * 0.75;
        const p = this.local(st, 0.5, 1.55);
        f.x = p.x;
        f.z = p.z;
        f.y = this.ground(p.x, p.z);
        break;
      }
      case 'hoe':
      case 'reap': {
        // working down the row and back; the hoe swung up and driven in, the sickle in bent reaping
        const T = f.role === 'hoe' ? 1.4 : 2.2;
        const k = ((t / T) % 1 + 1) % 1;
        if (f.role === 'hoe') {
          ps.lr('arm', keys(k, [0, -0.7, 0.5, -2.5, 0.62, -0.75, 1, -0.6]), 0, 0.1);
          ps.lr('fore', -0.4);
          ps.a('torso', keys(k, [0, 0.72, 0.5, 0.16, 0.62, 0.78, 1, 0.72]));
          ps.lr('thigh', -0.3);
          ps.lr('shin', 0.45);
          ps.drop += 0.06;
          if (k > 0.6 && k < 0.64 && st.dist < 40 && rnd.chance(0.5)) this.ctx.fx.dust({ x: f.x + Math.sin(f.yaw) * 0.9, y: f.y + 0.05, z: f.z + Math.cos(f.yaw) * 0.9 }, 0.25, undefined, 1);
        } else {
          ps.a('torso', 0.95 + 0.1 * Math.sin(k * TAU));
          ps.a('head', 0.2);
          ps.a('arm_l', -1.3 + 0.2 * Math.sin(k * TAU), 0, -0.2);
          ps.a('fore_l', -0.6);
          ps.a('arm_r', keys(k, [0, -0.6, 0.4, -1.4, 0.55, -0.4, 1, -0.6]), 0, -0.25);
          ps.a('fore_r', -0.5);
          ps.lr('thigh', -0.55);
          ps.lr('shin', 0.8);
          ps.drop += 0.14;
        }
        // advance along the row, turn at its end
        const dir = Math.floor((st.clock * 0.12 + f.seed * 10) / 10) % 2 ? -1 : 1;
        const along = ((st.clock * 0.12 + f.seed * 10) % 10) * dir + (dir < 0 ? 10 : 0) - 5;
        const hl = (f.hx - st.s.x) * st.rx + (f.hz - st.s.z) * st.rz;
        const hzl = (f.hx - st.s.x) * st.fx + (f.hz - st.s.z) * st.fz;
        const p = this.local(st, hl, hzl + along);
        f.x = p.x;
        f.z = p.z;
        f.yaw = st.s.yaw + (dir < 0 ? Math.PI : 0);
        f.y = this.ground(f.x, f.z);
        break;
      }
      case 'pole':
      case 'punt': {
        const b = f.boat!;
        if (f.role === 'punt' && b.pole.on) {
          // punting: plant the pole at the bow, walk it aft leaning on it, lift and carry it forward again
          const T = 6, k = (st.clock % T) / T;
          const walkK = k < 0.65 ? k / 0.65 : 1 - (k - 0.65) / 0.35;
          f.bz = 2.6 - walkK * 4.6;
          const pushing = k < 0.65;
          const bob = walk(ps, st.clock * 5.5, 0.55);
          ps.drop -= bob;
          ps.a('torso', pushing ? 0.55 : 0.15);
          ps.lr('arm', pushing ? -1.25 : -2.3, 0, 0.12);
          ps.lr('fore', pushing ? -0.9 : -0.6);
          this.boatFrame(f);
          if (pushing) this.drawPole(f, b, -0.5);
        } else if (f.role === 'pole' && b.pole.on) {
          const k = (st.clock % 3.6) / 3.6;
          ps.a('torso', keys(k, [0, 0.15, 0.4, 0.6, 0.7, 0.6, 1, 0.15]));
          ps.lr('arm', keys(k, [0, -2.4, 0.4, -1.1, 0.7, -0.9, 1, -2.4]), 0, 0.12);
          ps.lr('fore', -0.7);
          this.boatFrame(f);
          this.drawPole(f, b, keys(k, [0, 0.6, 0.4, -0.6, 0.7, -1.2, 1, 0.6]));
        } else {
          // standing easy at the stern (or the sheet in hand under sail)
          ps.a('torso', 0.05);
          ps.a('arm_r', -2.2 + 0.1 * Math.sin(t), 0, -0.2);
          ps.a('fore_r', -0.4);
          ps.a('head', 0, Math.sin(t * 0.4) * 0.5);
          this.boatFrame(f);
        }
        break;
      }
      case 'helm': {
        seatCross(ps, hip * 0.6);
        ps.a('arm_r', -0.9, 0, 0.1);
        ps.a('fore_r', -0.5);
        ps.a('head', 0, Math.sin(t * 0.3) * 0.4);
        this.boatFrame(f);
        break;
      }
      case 'cast': {
        this.castNet(f, ps, dt);
        break;
      }
      case 'tread': {
        // treading straw into the mud: high-kneed steps round the pit
        const a = st.clock * 0.35 + f.seed * 6;
        const p = this.local(st, -3 + Math.cos(a) * 0.9, 2.2 + Math.sin(a) * 0.9);
        f.x = p.x;
        f.z = p.z;
        f.yaw = st.s.yaw + a + Math.PI;
        const bob = walk(ps, st.clock * 4.2, 1.25);
        ps.drop -= bob - 0.06;
        ps.a('torso', 0.25);
        ps.lr('arm', -0.3, 0, 0.25);
        f.y = this.ground(f.x, f.z);
        break;
      }
      case 'carry':
      case 'laundry':
      case 'porter': {
        // to and fro between two points with a load (basket on the head, sack on the shoulder)
        const A = f.role === 'carry' ? [-2.2, 2.4] : f.role === 'laundry' ? [0.2, -0.4] : [4.2 + f.seed, 7.5];
        const Bp = f.role === 'carry' ? [-0.2, 3.4] : f.role === 'laundry' ? [-1.5, -5.8] : [3.0, 3.6];
        const T = f.role === 'porter' ? 16 : 11;
        const k = ((st.clock + f.seed * T) % T) / T;
        const go = k < 0.42, back = k >= 0.5 && k < 0.92;
        const w = go ? k / 0.42 : k < 0.5 ? 1 : back ? 1 - (k - 0.5) / 0.42 : 0;
        const p = this.local(st, A[0] + (Bp[0] - A[0]) * w, A[1] + (Bp[1] - A[1]) * w);
        const dx = p.x - f.x, dz = p.z - f.z;
        f.x = p.x;
        f.z = p.z;
        if (Math.hypot(dx, dz) > 1e-3) f.yaw += wrapA(Math.atan2(dx, dz) - f.yaw) * Math.min(1, dt * 6);
        f.y = this.ground(f.x, f.z);
        const loaded = f.role === 'porter' ? go || k < 0.5 : true;
        if (go || back) ps.drop -= walk(ps, st.clock * 6.2, 0.9);
        if (f.role === 'porter') {
          f.tools = loaded && k < 0.46 ? [{ id: 'sack', hand: 'back' }] : [];
          if (k >= 0.42 && k < 0.5) {
            ps.a('torso', 0.5);
            ps.lr('arm', -1.6);
          } else if (loaded) {
            ps.a('arm_l', -2.6, 0, 0.3);
            ps.a('fore_l', -1.4);
          }
        } else {
          // a hand up to steady the basket
          ps.a('arm_r', -2.9, 0, -0.25);
          ps.a('fore_r', -1.2);
          if (k >= 0.42 && k < 0.5) ps.a('torso', 0.3);
        }
        break;
      }
      case 'mould': {
        // kneeling at the rows: mud slapped into the mould, pressed, the mould lifted off
        kneel(ps, hip);
        const k = ((st.clock / 3.2) % 1 + 1) % 1;
        ps.a('torso', keys(k, [0, 0.7, 0.4, 0.85, 0.7, 0.4, 1, 0.7]));
        ps.lr('arm', keys(k, [0, -0.9, 0.4, -0.5, 0.7, -1.5, 1, -0.9]), 0, 0.15);
        ps.lr('fore', keys(k, [0, -0.8, 0.4, -0.3, 0.7, -1.2, 1, -0.8]));
        f.x = f.hx;
        f.z = f.hz;
        f.y = this.ground(f.x, f.z);
        break;
      }
      case 'stack': {
        // pick a dry brick off the rows, carry it to the stack, lay it
        const T = 9, k = ((st.clock + f.seed * 5) % T) / T;
        const w = k < 0.15 ? 0 : k < 0.45 ? (k - 0.15) / 0.3 : k < 0.6 ? 1 : k < 0.9 ? 1 - (k - 0.6) / 0.3 : 0;
        const p = this.local(st, 3.2 + w * 2.6, -1.2 + w * 0.2);
        const dx = p.x - f.x, dz = p.z - f.z;
        f.x = p.x;
        f.z = p.z;
        if (Math.hypot(dx, dz) > 1e-3) f.yaw += wrapA(Math.atan2(dx, dz) - f.yaw) * Math.min(1, dt * 6);
        f.y = this.ground(f.x, f.z);
        const bend = k < 0.15 || (k >= 0.45 && k < 0.6) ? Math.sin(((k < 0.15 ? k / 0.15 : (k - 0.45) / 0.15)) * Math.PI) : 0;
        if (bend > 0) {
          ps.a('torso', bend * 1.0);
          ps.lr('thigh', -bend * 0.7);
          ps.lr('shin', bend * 1.0);
          ps.drop += bend * 0.2;
          ps.lr('arm', -bend * 1.2);
        } else {
          ps.drop -= walk(ps, st.clock * 6, 0.85);
          ps.lr('arm', -0.9, 0, -0.05);
          ps.lr('fore', -0.9);
        }
        f.tools = k > 0.15 && k < 0.5 ? [{ id: 'brick', hand: 'hand_r' }] : [];
        break;
      }
      case 'haul': {
        // leaning into the tow rope over the shoulder, stepping in time with the clapping
        const moving = st.rest <= 0 && st.danger === 0;
        const p = this.local(st, f.bx + 0.05 * Math.sin(st.clock + f.seed * 6), st.prog + f.bz);
        f.x = p.x;
        f.z = p.z;
        f.y = this.ground(f.x, f.z);
        f.yaw = st.s.yaw;
        if (moving) {
          // both hands on the rope at the inner side, leaning hard into it
          ps.drop -= walk(ps, st.clock * 2.6 * 1.6 + f.seed * 0.3, 0.7);
          ps.a('torso', 0.55, f.bx > 0 ? 0.25 : -0.25);
          ps.a('head', -0.45);
          ps.pitch = 0.1;
          const inner = f.bx > 0 ? -1 : 1;
          ps.lr('arm', -0.75, 0, 0);
          ps.a('arm_l', 0, 0, inner > 0 ? 0.05 : -0.35);
          ps.a('arm_r', 0, 0, inner > 0 ? 0.35 : -0.05);
          ps.lr('fore', -0.45);
        } else {
          // resting: hands on the knees, catching breath
          ps.a('torso', 0.7 + 0.04 * Math.sin(st.clock * 3 + f.seed * 9));
          ps.lr('arm', -0.7);
          ps.lr('thigh', -0.3);
          ps.lr('shin', 0.4);
        }
        break;
      }
      case 'pour':
      case 'clap':
      case 'jarman':
      case 'overseer': {
        if (st.s.job === 'haul') {
          const p = this.local(st, f.bx, st.prog + f.bz);
          f.x = p.x;
          f.z = p.z;
          f.y = this.ground(f.x, f.z) + (f.role === 'pour' ? 0.37 : f.role === 'clap' ? 0.88 : 0);
          f.yaw = st.s.yaw;
          const moving = st.rest <= 0 && st.danger === 0;
          if (f.role === 'pour') {
            // pouring water before the runners so the sledge slides on wet mud
            ps.a('torso', 0.55);
            ps.a('arm_r', -1.25, 0, -0.1);
            ps.a('fore_r', -0.3);
            ps.a('arm_l', -1.0);
            ps.a('fore_l', -0.9);
            if (moving && st.dist < 70) {
              this.rigSocketWorld(f, 'hand_r', _v);
              this.ctx.particles.emit({ pos: { x: _v.x + Math.sin(f.yaw) * 0.3, y: _v.y - 0.1, z: _v.z + Math.cos(f.yaw) * 0.3 }, count: 2, vel: { x: Math.sin(f.yaw) * 0.6, y: -0.4, z: Math.cos(f.yaw) * 0.6 }, spread: 0.15, gravity: 9, life: [0.3, 0.5], size: [0.05, 0.03], sprite: 'dot3', color: [0xdff6fa, 0x9ad8e4] });
            }
          } else if (f.role === 'clap') {
            // clapping the hauling rhythm, stood on the sledge's nose
            const c = Math.abs(Math.sin(st.clock * 2.6 * 1.6 * 0.5));
            ps.lr('arm', -1.2, 0, 0.25 * c);
            ps.lr('fore', -0.6 - 0.4 * c, 0.3 * c);
            ps.a('head', -0.2);
          } else {
            if (moving) ps.drop -= walk(ps, st.clock * 2.6 * 1.6, 0.6);
            if (f.role === 'jarman') {
              ps.a('arm_l', -2.7, 0, 0.3);
              ps.a('fore_l', -1.3);
            } else {
              ps.a('arm_l', Math.sin(st.clock * 0.7) > 0.6 ? -1.8 : -0.2);
              ps.a('head', 0, -0.8);
            }
          }
        } else if (f.role === 'overseer') {
          // the granary's overseer: leaning on his staff, now and then pointing out a porter
          f.x = f.hx;
          f.z = f.hz;
          f.y = this.ground(f.x, f.z);
          ps.a('arm_r', -0.5, 0, -0.1);
          ps.a('fore_r', -0.6);
          const g = Math.sin(st.clock * 0.35 + f.seed * 5);
          ps.a('arm_l', g > 0.5 ? -1.6 : -0.1, 0, 0.3);
          ps.a('head', 0, g * 0.6);
          f.yaw = f.hyaw + g * 0.4;
        }
        break;
      }
      case 'scribe': {
        // the seated scribe: palette on the lap, the reed pen moving, glancing up to count
        seatCross(ps, hip);
        ps.a('torso', 0.25);
        ps.a('arm_l', -0.9, 0, -0.1);
        ps.a('fore_l', -0.9, 0.4);
        ps.a('arm_r', -0.7 + 0.04 * Math.sin(st.clock * 9 + f.seed * 4), 0, 0.1);
        ps.a('fore_r', -1.1 + 0.06 * Math.sin(st.clock * 13), -0.3);
        const look = Math.sin(st.clock * 0.5 + f.seed * 7) > 0.6;
        ps.a('head', look ? -0.15 : 0.45, look ? 0.5 : 0);
        f.x = f.hx;
        f.z = f.hz;
        f.y = this.ground(f.x, f.z);
        break;
      }
      case 'beat': {
        // washing: kneeling at the water, the wet linen swung up and beaten on the stone
        kneel(ps, hip);
        const k = ((st.clock / 1.7 + f.seed) % 1 + 1) % 1;
        ps.a('torso', keys(k, [0, 0.7, 0.45, 0.25, 0.58, 0.85, 1, 0.7]));
        ps.a('arm_r', keys(k, [0, -0.6, 0.45, -2.2, 0.58, -0.45, 1, -0.6]), 0, -0.1);
        ps.a('fore_r', -0.5);
        ps.a('arm_l', -0.6, 0, 0.1);
        ps.a('fore_l', -0.8);
        f.x = f.hx;
        f.z = f.hz;
        f.y = this.ground(f.x, f.z);
        if (k > 0.57 && k < 0.6 && st.dist < 50) {
          const x = f.x + Math.sin(f.yaw) * 0.6, z = f.z + Math.cos(f.yaw) * 0.6;
          this.ctx.particles.emit({ pos: { x, y: f.y + 0.15, z }, count: 4, spread: 1.0, up: 1.4, gravity: 9, life: [0.3, 0.6], size: [0.05, 0.03], sprite: 'dot3', color: [0xeefcff, 0xbfeef4] });
        }
        break;
      }
      case 'ramp': {
        // a basket of rubble up the ramp on the head, tipped at the top, down again
        const [fx0, , fz0] = W.WORKS.rampFoot, [, hy, hz] = W.WORKS.rampHead;
        const T = 26, k = ((st.clock / T + f.ph * 0 + f.seed) % 1 + 1) % 1;
        let lz: number, lx = fx0 + (k < 0.5 ? -0.5 : 0.5), ly = 0, w = 0;
        if (k < 0.12) lz = fz0 + 3 - k / 0.12 * 3;
        else if (k < 0.45) {
          w = (k - 0.12) / 0.33;
          lz = fz0 + (hz - fz0) * w;
        } else if (k < 0.55) {
          lz = hz;
          w = 1;
        } else if (k < 0.88) {
          w = 1 - (k - 0.55) / 0.33;
          lz = fz0 + (hz - fz0) * w;
        } else lz = fz0 + ((k - 0.88) / 0.12) * 3;
        ly = hy * w;
        const p = this.local(st, lx, lz);
        const dx = p.x - f.x, dz = p.z - f.z;
        f.x = p.x;
        f.z = p.z;
        f.y = st.s.y + ly + (w > 0 ? 0.05 : this.ground(p.x, p.z) - st.s.y);
        if (Math.hypot(dx, dz) > 1e-3) f.yaw += wrapA(Math.atan2(dx, dz) - f.yaw) * Math.min(1, dt * 6);
        if (k >= 0.45 && k < 0.55) {
          ps.lr('arm', -2.8, 0, 0.2);
          ps.lr('fore', -0.8);
          ps.a('torso', 0.2);
        } else {
          ps.drop -= walk(ps, st.clock * 6, 0.85);
          ps.a('torso', w > 0 && k < 0.5 ? 0.3 : 0.05);
          ps.a('arm_r', -2.9, 0, -0.25);
          ps.a('fore_r', -1.2);
        }
        f.tools = k < 0.5 ? [{ id: 'basket', hand: 'head_top' }] : [];
        break;
      }
      case 'mason': {
        // squatting at a block, mallet on chisel
        ps.lr('thigh', -1.9, 0, 0.35);
        ps.lr('shin', 2.45);
        ps.drop += hip * 0.55;
        ps.a('torso', 0.5);
        const k = ((st.clock * 1.15 + f.seed) % 1 + 1) % 1;
        ps.a('arm_r', keys(k, [0, -0.7, 0.55, -1.7, 0.68, -0.6, 1, -0.7]), 0, -0.15);
        ps.a('fore_r', -0.8);
        ps.a('arm_l', -0.8, 0, 0.1);
        ps.a('fore_l', -0.9);
        f.x = f.hx;
        f.z = f.hz;
        f.y = this.ground(f.x, f.z);
        if (k > 0.67 && k < 0.7 && st.dist < 45) this.ctx.particles.emit({ pos: { x: f.x + Math.sin(f.yaw) * 0.55, y: f.y + 0.5, z: f.z + Math.cos(f.yaw) * 0.55 }, count: 3, spread: 1.2, up: 1.6, gravity: 12, life: [0.3, 0.7], size: [0.04, 0.02], sprite: 'dot3', color: [0xe8d0a8, 0xd4b088, 0xfff0d0] });
        break;
      }
      case 'deck': {
        // smoothing the face up on the scaffold
        const k = Math.sin(st.clock * 1.6 + f.seed * 3);
        ps.lr('arm', -2.0 + k * 0.4, 0, 0.1);
        ps.lr('fore', -0.6);
        ps.a('torso', 0.1, k * 0.2);
        break;
      }
      case 'lever': {
        // a lever crew rocking a block onto its rollers
        const k = Math.sin(st.clock * 2.6);
        ps.a('torso', 0.55 + 0.25 * k);
        ps.lr('arm', -1.1 + 0.3 * k);
        ps.lr('fore', -0.3);
        ps.lr('thigh', -0.3 - 0.2 * k);
        ps.lr('shin', 0.45 + 0.3 * k);
        ps.drop += 0.08 + 0.06 * k;
        f.x = f.hx;
        f.z = f.hz;
        f.y = this.ground(f.x, f.z);
        break;
      }
    }
    void pl;
  }
  /** a socket's world position on the figure just posed (before it is drawn, from its pose) */
  private rigSocketWorld(f: Fig, socket: string, out: THREE.Vector3) {
    const rig = f.woman ? this.women : this.men;
    const ps = f.woman ? this.psWoman : this.psMan;
    place(_m, f.x, f.y - ps.drop, f.z, f.yaw + ps.yaw, ps.pitch, ps.roll);
    rig.add(_m, ps.ang, 1e9, 0, true);
    rig.socket(socket, _m2);
    return out.setFromMatrixPosition(_m2);
  }
  /** the punt pole from the poler's hands down to the river bed */
  private drawPole(f: Fig, b: Boat, back: number) {
    const top = this.onBoat(b, f.bx + 0.25, 1.45, f.bz + 0.1, _v);
    const bot = this.onBoat(b, f.bx + 0.6, -2.0, f.bz + back * 2.2, _v2);
    _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bot.clone().sub(top).normalize());
    const mid = top.clone().add(bot).multiplyScalar(0.5);
    _m3.compose(mid, _q, new THREE.Vector3(1, 1, 1));
    this.tools.get('pole')?.add(_m3, Math.hypot(mid.x - _cam.x, mid.z - _cam.z));
  }
  /** the caster's loop: gather the net, swing, throw it open over the water, let it sink, haul it in */
  private castNet(f: Fig, ps: Poser, dt: number) {
    const b = f.boat!;
    const n = b.net;
    const st = f.site;
    this.boatFrame(f);
    if (st.danger > 0) {
      n.live = false;
      crouch(ps, this.hipMan, 0.7, 0);
      return;
    }
    n.t = (n.t + dt) % 11;
    const t = n.t;
    const twist = keys(t, [0, 0, 2, -0.7, 2.9, 0.9, 3.4, 0.4, 6.5, 0, 11, 0]);
    ps.a('torso', keys(t, [0, 0.5, 2, 0.35, 3, 0.2, 6.5, 0.3, 10, 0.55, 11, 0.5]), twist);
    ps.lr('arm', keys(t, [0, -1.0, 2, -1.3, 2.9, -2.1, 3.4, -1.5, 6.5, -1.2, 10, -0.9, 11, -1.0]), 0, 0.2);
    ps.lr('fore', -0.6 - 0.4 * Math.max(0, Math.sin(t * 5)) * (t > 6.5 && t < 10 ? 1 : 0));
    ps.lr('thigh', -0.35);
    ps.lr('shin', 0.5);
    ps.drop += 0.08;
    // the net
    const side = 0.6;
    const fwd = { x: Math.sin(b.yaw + side), z: Math.cos(b.yaw + side) };
    if (t < 2.95) {
      n.live = false;
    } else if (t < 3.75) {
      if (!n.live) {
        n.live = true;
        n.ox = f.x;
        n.oz = f.z;
        n.x = f.x + fwd.x * 5.5;
        n.z = f.z + fwd.z * 5.5;
      }
      const k = (t - 2.95) / 0.8;
      n.open = 0.2 + 0.8 * ease(k * 1.3);
      n.y = this.L + 1.6 + Math.sin(k * Math.PI) * 1.8 - k * 1.5;
      if (k > 0.95) this.river.splash(n.x, n.z, 0.6);
    } else if (t < 6.5) {
      n.open = 1;
      n.y = this.L - Math.min(0.35, (t - 3.75) * 0.15);
    } else if (t < 10.5) {
      const k = (t - 6.5) / 4;
      n.open = 1 - 0.8 * k;
      n.y = this.L - 0.35 + k * 0.6;
    } else n.live = false;
    if (n.live && st.dist < 140) {
      const k = t < 3.75 ? (t - 2.95) / 0.8 : t < 6.5 ? 1 : 1 - (t - 6.5) / 4;
      const x = n.ox + (n.x - n.ox) * k, z = n.oz + (n.z - n.oz) * k;
      place(_m, x, n.y, z, b.yaw + t * 0.3, 0, 0, n.open, 0.6 + 0.4 * n.open, n.open);
      this.batch('net', W.castNet, 16, { hide: 140, shadow: false }).add(_m, st.dist);
      if (t > 6.5 && t < 10.5 && rnd.chance(dt * 4)) this.ctx.particles.emit({ pos: { x, y: this.L + 0.05, z }, count: 2, spread: 0.8, up: 0.6, gravity: 8, life: [0.3, 0.5], size: [0.04, 0.03], sprite: 'dot3', color: [0xeefcff, 0xbfeef4] });
    }
  }
  private ghostJob(f: Fig, ps: Poser, dt: number) {
    // the burnt river's dead, still running from the fire
    const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz);
    if (d < 0.8 || Math.hypot(f.x - this.player().pos.x, f.z - this.player().pos.z) < 6) {
      this.ctx.particles.emit({ pos: { x: f.x, y: f.y + 1, z: f.z }, count: 5, spread: 0.6, up: 0.8, life: [0.8, 1.6], size: [0.5, 1.2], sprite: ['puff0', 'puff1'], color: [0x9aa4b4, 0xc8b8a8], alpha: 0.3, drag: 1 });
      this.ghostRun(f);
      return;
    }
    f.x += (dx / d) * 3.8 * dt;
    f.z += (dz / d) * 3.8 * dt;
    f.y = this.ground(f.x, f.z);
    f.yaw = Math.atan2(dx, dz);
    ps.drop -= walk(ps, f.ph * 10, 1, 1);
    ps.lr('arm', -2.4 - 0.5 * Math.sin(f.ph * 10), 0, 0.4);
    ps.a('head', -0.2, Math.sin(f.ph * 1.7) * 0.6);
  }

  // ------------------------------------------------------------------ birds
  private ensureBirds() {
    if (this.ibis || !this.birds.length) return;
    this.ibis = new InstRig(buildRigGeo(ibisRig()), sharedVoxelMaterial, 64, { mid: 16, far: 46, hide: 150, shadow: true, instFx: true });
    this.heron = new InstRig(buildRigGeo(heronRig()), sharedVoxelMaterial, 24, { mid: 18, far: 55, hide: 170, shadow: true, instFx: true });
    this.root.add(this.ibis.group, this.heron.group);
    this.psBird = new Poser(this.ibis);
    this.psHeron = new Poser(this.heron);
  }
  private landSpot(b: Bird, fromX: number, fromZ: number) {
    // somewhere else on the river's edge, down or up the reach, in the shallows
    const R = this.river;
    for (let k = 0; k < 30; k++) {
      const a = rnd.next() * TAU, r = 40 + rnd.next() * 60;
      const x = b.hx + Math.cos(a) * r, z = b.hz + Math.sin(a) * r;
      if (Math.hypot(x - fromX, z - fromZ) < 25) continue;
      const d = R.depthAt(x, z);
      if (d > 0.05 && d < 0.4) {
        b.tx = x;
        b.tz = z;
        b.ty = this.L - d + 0.0;
        return;
      }
    }
    b.tx = b.hx;
    b.tz = b.hz;
    b.ty = b.hy;
  }
  private stepBirds(dt: number, pl: PlayerLike) {
    if (!this.birds.length) return;
    this.ensureBirds();
    const I = this.ibis!, H = this.heron!;
    I.begin();
    H.begin();
    for (const b of this.birds) {
      const ibis = b.kind === 'ibis';
      const ps = ibis ? this.psBird! : this.psHeron!;
      const rig = ibis ? I : H;
      ps.reset();
      b.t += dt;
      b.ph += dt;
      const dp = Math.hypot(pl.pos.x - b.x, pl.pos.z - b.z);
      const scare = ibis ? 12 : 16;
      let skip = (1 << rig.index['wing_l']) | (1 << rig.index['wing_r']) | (1 << rig.index['hand_l']) | (1 << rig.index['hand_r']);
      if ((b.st === 'feed' || b.st === 'stand') && (dp < scare || this.danger.some((d) => Math.hypot(d.x - b.x, d.z - b.z) < d.r * 0.8 && this.time - d.t < 1))) {
        b.st = 'fly';
        b.t = 0;
        b.vy = 2.6;
        this.landSpot(b, pl.pos.x, pl.pos.z);
        if (dp < 40) this.ctx.sfx('whoosh', { x: b.x, y: b.y + 1, z: b.z }, 0.15, ibis ? 1.8 : 1.3);
        this.river.splash(b.x, b.z, 0.25);
      }
      if (b.st === 'fly' || b.st === 'land') {
        skip = 0;
        const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz) || 1;
        const sp = ibis ? 7.5 : 6;
        const alt = b.st === 'land' ? b.ty : Math.max(b.ty, this.L) + (ibis ? 7 : 9) * Math.min(1, d / 30);
        b.vx += ((dx / d) * sp - b.vx) * Math.min(1, dt * 1.2);
        b.vz += ((dz / d) * sp - b.vz) * Math.min(1, dt * 1.2);
        b.vy += ((alt - b.y) * 1.2 - b.vy) * Math.min(1, dt * 2);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.yaw += wrapA(Math.atan2(b.vx, b.vz) - b.yaw) * Math.min(1, dt * 3);
        if (d < 22) b.st = 'land';
        const flapF = ibis ? 4.2 : 2.4;
        const gliding = b.st === 'land' && d < 8;
        const fl = gliding ? 0.12 + 0.05 * Math.sin(b.ph * 3) : Math.sin(b.ph * flapF * TAU) * 0.95;
        ps.a('wing_l', 0, 0, fl);
        ps.a('wing_r', 0, 0, -fl);
        ps.a('hand_l', 0, 0, fl * 0.45);
        ps.a('hand_r', 0, 0, -fl * 0.45);
        // legs trailed behind, the neck out (the ibis) or folded back in an S (the heron)
        ps.lr('leg', 1.35);
        ps.lr('shin', 0.25);
        if (ibis) ps.a('neck', 0.9, 0, 0);
        else {
          ps.a('neck', -0.7);
          ps.a('head', 0.9);
        }
        ps.pitch = clamp(-b.vy * 0.06, -0.4, 0.4);
        if (gliding && d < 1.2) {
          b.st = 'feed';
          b.t = 0;
          b.vx = b.vz = b.vy = 0;
          b.y = b.ty;
          b.hx = b.x;
          b.hz = b.z;
          b.hy = b.y;
          this.river.splash(b.x, b.z, 0.3);
        }
      } else if (ibis) {
        // probing the mud: walking slow, the bill down and working
        if (b.t > b.next) {
          b.t = 0;
          b.next = 2 + rnd.next() * 5;
          b.st = b.st === 'feed' && rnd.chance(0.3) ? 'stand' : 'feed';
          const a = rnd.next() * TAU;
          b.tx = b.hx + Math.cos(a) * 3;
          b.tz = b.hz + Math.sin(a) * 3;
        }
        if (b.st === 'feed') {
          const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz);
          if (d > 0.2) {
            b.x += (dx / d) * 0.35 * dt;
            b.z += (dz / d) * 0.35 * dt;
            b.yaw += wrapA(Math.atan2(dx, dz) - b.yaw) * Math.min(1, dt * 3);
            const s = Math.sin(b.ph * 5);
            ps.a('leg_l', -0.35 * s);
            ps.a('leg_r', 0.35 * s);
            ps.a('shin_l', Math.max(0, s) * 0.6);
            ps.a('shin_r', Math.max(0, -s) * 0.6);
          }
          ps.a('neck', 1.85 + 0.1 * Math.sin(b.ph * 7));
          ps.a('head', 0.75 + 0.25 * Math.max(0, Math.sin(b.ph * 9)));
          ps.lr('shin', 0.2);
          ps.pitch = 0.36;
          ps.drop = 0.03;
        } else {
          ps.a('neck', -0.1);
          ps.a('head', 0.15, Math.sin(b.ph * 0.8) * 0.6);
        }
      } else {
        // the heron stalks: stock-still, the neck drawn back, then the strike
        const k = (b.t % 9) / 9;
        const strike = k > 0.86 && k < 0.92;
        ps.a('neck', strike ? 0.9 : keys(k, [0, -0.2, 0.6, 0.05, 0.86, 0.15, 0.92, 0.9, 1, -0.2]));
        ps.a('head', strike ? 0.5 : 0.2);
        if (strike && b.t % 9 < 8.0 + dt && !b.perch) this.river.splash(b.x + Math.sin(b.yaw) * 0.45, b.z + Math.cos(b.yaw) * 0.45, 0.2);
        if (k < 0.3 && !b.perch) {
          const s = Math.sin(b.ph * 2);
          ps.a('leg_l', -0.25 * s);
          ps.a('leg_r', 0.25 * s);
          b.x += Math.sin(b.yaw) * 0.08 * dt;
          b.z += Math.cos(b.yaw) * 0.08 * dt;
        }
        if (b.t > 18) {
          b.t = 0;
          b.yaw += (rnd.next() - 0.5) * 1.6;
        }
      }
      const dist = Math.hypot(b.x - _cam.x, b.z - _cam.z);
      place(_m, b.x, b.y - ps.drop, b.z, b.yaw, ps.pitch);
      rig.add(_m, ps.ang, dist, skip);
    }
    I.end();
    H.end();
  }

  // ------------------------------------------------------------------ hippos
  private stepHippos(dt: number, pl: PlayerLike) {
    if (!this.hippos.length) return;
    if (!this.hippo) {
      this.hippo = new InstRig(buildRigGeo(riverHippoRig()), sharedVoxelMaterial, 16, { mid: 30, far: 80, hide: 240, shadow: true, instFx: true });
      this.root.add(this.hippo.group);
      this.psHippo = new Poser(this.hippo);
    }
    const R = this.hippo, ps = this.psHippo!;
    R.begin();
    for (const h of this.hippos) {
      ps.reset();
      h.t -= dt;
      h.ph += dt;
      const dp = Math.hypot(pl.pos.x - h.x, pl.pos.z - h.z);
      if (h.st === 'wallow' && dp < 11) {
        h.st = 'yawn';
        h.t = 2.6;
      }
      if (h.t <= 0) {
        if (h.st === 'wallow') {
          h.st = rnd.chance(0.45) ? 'yawn' : 'under';
          h.t = h.st === 'yawn' ? 2.6 : 6 + rnd.next() * 6;
        } else if (h.st === 'yawn') {
          h.st = dp < 14 ? 'under' : 'wallow';
          h.t = h.st === 'under' ? 7 : 8 + rnd.next() * 12;
        } else if (h.st === 'under') {
          h.st = 'rise';
          h.t = 1.6;
          const a = rnd.next() * TAU;
          h.x = h.hx + Math.cos(a) * 3;
          h.z = h.hz + Math.sin(a) * 3;
        } else {
          h.st = 'wallow';
          h.t = 6 + rnd.next() * 10;
          // surfacing: a blow of spray from the nostrils
          const nx = h.x + Math.sin(h.yaw) * 2.5, nz = h.z + Math.cos(h.yaw) * 2.5;
          this.ctx.particles.emit({ pos: { x: nx, y: this.L + 0.4, z: nz }, count: 10, spread: 0.6, up: 2.6, gravity: 9, life: [0.4, 0.9], size: [0.06, 0.03], sprite: 'dot3', color: [0xffffff, 0xdff6fa] });
          this.river.splash(nx, nz, 0.5);
        }
      }
      const dive = h.st === 'under' ? 1 : h.st === 'rise' ? h.t / 1.6 : 0;
      h.dive += (dive - h.dive) * Math.min(1, dt * 1.5);
      if (h.st === 'yawn') {
        const k = 1 - h.t / 2.6;
        const open = Math.sin(Math.PI * clamp(k * 1.2, 0, 1));
        ps.a('head', -0.55 * open);
        ps.a('jaw', 1.15 * open);
      } else ps.a('head', -0.12 + Math.sin(h.ph * 0.6) * 0.04);
      // ear flicks
      h.ear -= dt;
      if (h.ear < -3 - rnd.next() * 4) h.ear = 0.25;
      const ef = h.ear > 0 ? Math.sin(h.ear * 25) * 0.6 : 0;
      ps.a('ear_l', 0, 0, ef);
      ps.a('ear_r', 0, 0, -ef);
      h.yaw += Math.sin(h.ph * 0.1) * 0.05 * dt;
      const s = this.river.sample(h.x, h.z, _ws);
      const y = s.h - 1.5 - h.dive * 1.3 + Math.sin(h.ph * 0.8) * 0.04;
      const dist = Math.hypot(h.x - _cam.x, h.z - _cam.z);
      place(_m, h.x, y, h.z, h.yaw);
      R.add(_m, ps.ang, dist);
      if (h.dive < 0.5 && rnd.chance(dt * 0.6)) this.river.wake(h.x, h.z, Math.sin(h.yaw) * 0.6, Math.cos(h.yaw) * 0.6, 1.6);
    }
    R.end();
  }
}
