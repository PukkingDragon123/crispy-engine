// The tarot cards (Rider–Waite compositions) as real 3D dioramas — the bar's
// three skills + ultimate, and the two plain moves (grapple, the claw):
// the player's own Sundown rig posed for each card, the game's models as set
// dressing, sculpted set pieces from props/tarot.ts, then photographed by the
// CardStudio like a movie poster: a low hero camera with a dutch roll, foreground
// framing at the lens (framing()), secondary characters, key/rim/kicker light and
// the cinema finish (cine(): haze, god rays, shallow focus, grade, ink, pixel grid).
// posterCam/framing/cine are shared with the skill posters (ui/SkillArt).
//   Q hook      XII  THE HANGED MAN — hung by one ankle from the living tau tree
//   E scorpions I    THE MAGICIAN   — revolver to the sky, the four suits on the table
//   C swarm     XVI  THE TOWER      — the struck watchtower, falling headfirst
//   G dung      XIX  THE SUN        — the dung-sun held overhead like Khepri
//   F claw      VIII STRENGTH       — the scorpion claw's lunge and snap before Sekhmet
//   X roses     VI   THE LOVERS     — Guns N' Roses: back to back with the thorned rose
//   Z ult       XIII DEATH          — Stairway to Serket (the card of transformation): riding the pale camel with the black banner
import * as THREE from 'three';
import { buildRigGeo, clearRigCache, RigGeo, RigInstance, RigSpec } from '../../engine/voxel/Rig';
import { makeVoxelMaterial, VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import type { VoxelModel } from '../../engine/voxel/VoxelModel';
import { modelEntry } from '../models/lookup';
import * as TP from '../models/props/tarot';
import { deadBush } from '../models/props/flora';
import { roseVineRig } from '../models/props/roses';
import type { Cine, Shot } from './CardStudio';

type V3 = [number, number, number];
type V3x4 = [number, number, number, number];

/** particle theme played when the card is used / glints while it is ready */
export type TarotFx = 'rope' | 'venom' | 'storm' | 'sun' | 'kick' | 'death';

export interface TarotDef {
  key: string;
  num: string;
  title: string;
  fx: TarotFx;
  /** particle colours on use */
  burst: number[];
  scene: (k: Kit) => Generator<void, Shot, void>;
}

// ------------------------------------------------------------------ kit

type Src = string | { model: VoxelModel; voxelSize: number; pivot?: V3 | 'bottom' | 'center' };

/** builds diorama pieces from the game's registries and set pieces; owns everything it builds */
export class Kit {
  mat: VoxelMaterial;
  glow: VoxelMaterial;
  /** Sundown and his iron: the stinger's venom and the glints held low, so a close shot never blooms them into a ball of light */
  gunMat: VoxelMaterial;
  private geos: THREE.BufferGeometry[] = [];
  private rigs = new Map<string, RigGeo>();
  private mats: THREE.Material[] = [];
  constructor(public heroSpec: RigSpec | null, public heroKey: string, public gunSpec: RigSpec | null) {
    this.mat = makeVoxelMaterial({ fog: true });
    this.glow = makeVoxelMaterial({ fog: true, emissiveStrength: 2.2 });
    (this.glow.userData as any).noShadow = true;
    this.gunMat = makeVoxelMaterial({ fog: true, emissiveStrength: 0.35 });
  }

  /** a static mesh from a registry key or a set piece (scale baked into the voxel size) */
  mesh(src: Src, scale = 1, mat?: THREE.Material): THREE.Mesh | null {
    let m: { model: VoxelModel; voxelSize: number; pivot?: V3 | 'bottom' | 'center' } | null = null;
    try {
      if (typeof src === 'string') {
        const r = modelEntry(src)?.() as any;
        if (r?.model) m = r;
        else if (r?.base) m = { model: r.base, voxelSize: r.voxelSize };
      } else m = src;
    } catch (e) {
      console.warn('[tarot] model failed', src, e);
    }
    if (!m) return null;
    const geo = buildVoxelGeometry(m.model, { voxelSize: m.voxelSize * scale, pivot: m.pivot ?? 'bottom' });
    this.geos.push(geo);
    return new THREE.Mesh(geo, mat ?? this.mat);
  }

  /** a rig from the registries (geometry cached under a card key, freed in dispose) */
  rig(key: string, scale = 1, mat?: VoxelMaterial): RigInstance | null {
    try {
      const spec = modelEntry(key)?.() as RigSpec | undefined;
      if (!spec?.parts) return null;
      const ck = key + ':tarot';
      const geo = buildRigGeo(spec, ck);
      this.rigs.set(ck, geo);
      const r = new RigInstance(geo, { material: mat ?? this.mat });
      r.root.scale.setScalar(scale);
      return r;
    } catch (e) {
      console.warn('[tarot] rig failed', key, e);
      return null;
    }
  }

  /** the player's Sundown (their outfit) with their revolver in hand */
  hero(gun = true): { rig: RigInstance; pose: Poser } | null {
    if (!this.heroSpec) return null;
    const rig = new RigInstance(buildRigGeo(this.heroSpec, this.heroKey), { material: this.gunMat });
    if (gun && this.gunSpec) {
      const g = new RigInstance(buildRigGeo(this.gunSpec, this.gunSpec.name + ':player'), { material: this.gunMat });
      const holder = new THREE.Group();
      holder.rotation.x = Math.PI / 2; // barrel along the forearm, out of the fist
      holder.add(g.root);
      if (!rig.attach('hand_r', holder)) rig.nodes['fore_r']?.add(holder);
    }
    return { rig, pose: new Poser(rig) };
  }

  /** an emissive material of a given strength, no shadows (owned, freed with the diorama) */
  glowMat(strength: number) {
    const m = makeVoxelMaterial({ fog: true, emissiveStrength: strength });
    (m.userData as any).noShadow = true;
    this.mats.push(m);
    return m;
  }

  /** an extra lit material owned by the kit (freed with the diorama) */
  material(tint?: V3) {
    const m = makeVoxelMaterial({ fog: true });
    if (tint) m.userData.tint.value.setRGB(...tint);
    this.mats.push(m);
    return m;
  }

  /** free one diorama's geometry (the shared materials and their shader programs stay) */
  flush() {
    for (const g of this.geos) g.dispose();
    this.geos = [];
    for (const [k, rg] of this.rigs) {
      for (const p of rg.parts) p.geo.dispose();
      for (const set of Object.values(rg.exprGeos)) for (const g of Object.values(set)) g.dispose();
      clearRigCache(k);
    }
    this.rigs.clear();
    for (const m of this.mats) m.dispose();
    this.mats = [];
  }

  dispose() {
    this.flush();
    this.mat.dispose();
    this.glow.dispose();
    this.gunMat.dispose();
  }
}

// ------------------------------------------------------------------ posing

/** bone directions at rest (part space = rig space at rest), from the joint layout */
const REST: Record<string, V3> = {
  arm_l: [0, -1, 0],
  fore_l: [1, -11.5, 0],
  arm_r: [0, -1, 0],
  fore_r: [-1, -11.5, 0],
  thigh_l: [-0.5, -8.5, 0],
  shin_l: [0, -1, 0],
  thigh_r: [0.5, -8.5, 0],
  shin_r: [0, -1, 0],
};

const _q = new THREE.Quaternion();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _r = new THREE.Vector3();
const _h = new THREE.Vector3();

/**
 * Poses a rig by pointing bones at directions given in the rig's own frame
 * (+Z the way it faces, +X its left, +Y up) — parents first.
 */
export class Poser {
  constructor(public r: RigInstance) {}
  private chain(node: THREE.Object3D, out: THREE.Quaternion) {
    out.identity();
    const list: THREE.Object3D[] = [];
    for (let n = node.parent; n && n !== this.r.root; n = n.parent) list.push(n);
    for (let i = list.length - 1; i >= 0; i--) out.multiply(list[i].quaternion);
    return out;
  }
  /** point a limb along dir; bones more than ~100° from rest swing through `via` (default: the front) */
  aim(part: string, dir: V3, twist = 0, via: V3 = [0, 0, 1], rest = REST[part]) {
    const n = this.r.nodes[part];
    if (!n || !rest) return this;
    const inv = this.chain(n, _q).invert();
    const d = _v.set(...dir).normalize().applyQuaternion(inv);
    const r = _r.set(...rest).normalize();
    if (r.dot(d) < -0.2) {
      const h = _h.set(...via).normalize().applyQuaternion(inv);
      _q1.setFromUnitVectors(r, h);
      _q2.setFromUnitVectors(h, d);
      n.quaternion.copy(_q2.multiply(_q1));
    } else n.quaternion.setFromUnitVectors(r, d);
    if (twist) n.quaternion.multiply(_q1.setFromAxisAngle(r, twist));
    return this;
  }
  rot(part: string, x: number, y = 0, z = 0) {
    this.r.nodes[part]?.rotation.set(x, y, z);
    return this;
  }
  /** world position of a point given in a part's local frame (metres) */
  at(part: string, local: V3 = [0, 0, 0]) {
    const n = this.r.nodes[part];
    this.r.root.updateMatrixWorld(true);
    return n ? n.localToWorld(new THREE.Vector3(...local)) : this.r.root.getWorldPosition(new THREE.Vector3());
  }
  socket(name: string) {
    this.r.root.updateMatrixWorld(true);
    return this.r.sockets[name]?.getWorldPosition(new THREE.Vector3()) ?? this.at('pelvis');
  }
}

/** lowest point of the visible meshes, in world space */
function lowestY(o: THREE.Object3D) {
  o.updateMatrixWorld(true);
  const b = new THREE.Box3();
  o.traverseVisible((c) => {
    if ((c as THREE.Mesh).isMesh) b.expandByObject(c);
  });
  return b.isEmpty() ? 0 : b.min.y;
}

const place = (o: THREE.Object3D | null | undefined, parent: THREE.Object3D, p: V3, ry = 0, rx = 0, rz = 0) => {
  if (!o) return o;
  o.position.set(...p);
  o.rotation.set(rx, ry, rz);
  parent.add(o);
  return o;
};

/** the camera for a 66×88 art window: look at a point from yaw/pitch/distance */
function cam(look: V3, yaw: number, pitch: number, dist: number, fov: number, roll = 0): Shot['cam'] {
  return {
    pos: [look[0] + Math.sin(yaw) * Math.cos(pitch) * dist, look[1] + Math.sin(pitch) * dist, look[2] + Math.cos(yaw) * Math.cos(pitch) * dist],
    look,
    fov,
    roll,
  };
}

/** a sand bed with a few dead bushes and pebbles at its rim */
function* ground(k: Kit, root: THREE.Object3D, w: number, d: number, seed: number, tint = 0, bushes = 2, crest = 0): Generator<void, ReturnType<typeof TP.duneBed>, void> {
  const bed = TP.duneBed(w, d, seed, tint, crest);
  place(k.mesh(bed), root, [0, 0, 0]);
  yield;
  for (let i = 0; i < bushes; i++) {
    const b = deadBush(seed * 7 + i);
    const x = (i % 2 ? 1 : -1) * (w * 0.28 + i * 0.4), z = -d * 0.18 - i * 0.6;
    place(k.mesh(b, 1.2), root, [x, bed.heightAt(x, z) - 0.04, z], i * 1.7);
  }
  return bed;
}

// ------------------------------------------------------------------ the six dioramas

function* hangedMan(k: Kit): Generator<void, Shot, void> {
  const root = new THREE.Group();
  const bed = yield* ground(k, root, 10, 16, 3, 0xc6b0d0, 2, 0.35);
  const g0 = bed.heightAt(0, 0.3);
  // the living tau tree, trunk standing behind the beam
  const tree = TP.tauTree(3, 18);
  const ts = 0.74;
  place(k.mesh(tree, ts), root, [0, g0 - 0.05, 0]);
  const beamY = g0 - 0.05 + tree.meta.beamY * ts;
  yield;
  const h = k.hero(false);
  if (h) {
    const { rig, pose } = h;
    root.add(rig.root);
    // figure-four legs, hands bound behind the back, calm face toward us
    pose.rot('torso', 0.04, 0, 0).rot('head', -0.1, 0, 0.05);
    pose.aim('thigh_r', [0.03, -1, 0.02]).aim('shin_r', [0.02, -1, 0]);
    pose.aim('thigh_l', [0.8, -0.52, -0.22]).aim('shin_l', [-0.9, -0.1, -0.42]);
    pose.aim('arm_r', [-0.5, -0.68, -0.52]).aim('fore_r', [0.86, 0.26, -0.44]);
    pose.aim('arm_l', [0.5, -0.68, -0.52]).aim('fore_l', [-0.86, 0.26, -0.44]);
    rig.setPartVisible('hat', false);
    // hang upside down by the right ankle under the middle of the beam
    rig.root.rotation.set(0, 0.1, Math.PI);
    const ankle = pose.at('shin_r', [0, -0.35, 0.02]);
    const rope = TP.hangingRope(0.22);
    const hitch = beamY - 0.07 - Math.abs(rope.meta.hitchY) + 0.03;
    rig.root.position.set(-ankle.x, hitch - ankle.y, 0.12 - ankle.z);
    place(k.mesh(rope), root, [0, beamY - 0.07, 0.12]);
    // the corona around the skull, soft enough to keep the face
    const skull = pose.at('head', [0, 0.22, 0.02]);
    place(k.mesh(TP.coronaHalo(2), 1.3, k.glowMat(0.75)), root, [skull.x, skull.y, skull.z - 0.16]);
    // his hat fallen in the sand below
    const hi = rig.geo.index['hat'];
    if (hi !== undefined) {
      const hat = new THREE.Mesh(rig.geo.parts[hi].geo, k.mat);
      place(hat, root, [0.5, bed.heightAt(0.5, 0.75) - 0.04, 0.75], 0.6, 0.12, 2.75);
    }
  }
  yield;
  place(k.mesh('skull_cow', 0.3), root, [-0.7, bed.heightAt(-0.7, 0.9) - 0.03, 0.9], 0.7);
  // the vultures already circling the tree
  for (const [x, y, z, ry] of [[-1.5, 3.3, -2.2, 0.8], [1.7, 2.9, -3.4, -2.2]] as V3x4[]) {
    const v = k.rig('vulture', 0.7);
    if (v) place(v.root, root, [x, y, z], ry, 0.15, 0.25);
  }
  // low under the beam, looking up past him into a low sun behind the tree
  const c = cam([0.05, 1.4, 0.1], 0.2, -0.28, 3.0, 42, -0.06);
  framing(k, root, c, 66 / 88, [{ src: 'dry_bush_2', u: -1.0, v: -1, d: 0.9, ground: true, s: 0.5 }, { src: 'rock_small_1', u: 1.0, v: -1, d: 1.0, ground: true }], bed.heightAt);
  return {
    root,
    cam: c,
    sky: { zenith: 0x163a7a, mid: 0x4a72b0, horizon: 0xf6b48a, ground: 0xb08860, sunDir: [0.22, 0.3, -1], sunColor: 0xffcc96, sunSize: 0.045, sunGlow: 0.36, sunGain: 1.1, clouds: 0.34, cloudLit: 0xfff0e0, cloudShade: 0x7e8cb4, cloudScale: 1.1, seed: 4, gain: 0.8 },
    key: { dir: [-0.55, 0.65, 0.75], color: 0xfff0dc, intensity: 2.7, center: [0, 1.2, 0], radius: 3.5 },
    hemi: { sky: 0x5a7ab8, ground: 0x7a5a3a, intensity: 0.55 },
    rim: { dir: [0.3, 0.35, -1], color: 0xffc890, intensity: 3.4 },
    kicker: { dir: [-0.85, 0.15, -0.5], color: 0x9ab8ff, intensity: 1.1 },
    lamps: [{ pos: [0, 0.5, 0.7], color: 0xffd36b, intensity: 2.2, distance: 2 }],
    grade: { sat: 1.16, contrast: 1.22, shadowTint: 0xb8c8ff, highTint: 0xfff0dc, vignette: 0.6 },
    cine: cine({ rays: { strength: 1.3 }, dof: { focus: [0, 1.0, 0.12] } }),
  };
}

function* magician(k: Kit): Generator<void, Shot, void> {
  const root = new THREE.Group();
  const bed = yield* ground(k, root, 10, 16, 5, 0xd08a40, 0, 0.35);
  const g0 = bed.heightAt(0, 0);
  const h = k.hero(true);
  if (h) {
    const { rig, pose } = h;
    root.add(rig.root);
    pose.rot('torso', -0.05, 0.1, 0.03).rot('head', 0.06, 0.08, -0.03);
    // as above: the revolver raised to the sky
    pose.aim('arm_r', [-0.22, 0.97, 0.1], 0.4).aim('fore_r', [-0.08, 1, 0.16]);
    // so below: the other hand points to the earth
    pose.aim('arm_l', [0.36, -0.88, 0.3]).aim('fore_l', [0.42, -0.8, 0.44]);
    pose.aim('thigh_l', [0.12, -1, 0.02]).aim('shin_l', [0.06, -1, 0]);
    pose.aim('thigh_r', [-0.1, -1, 0]).aim('shin_r', [-0.05, -1, 0]);
    rig.root.position.set(0, g0 - lowestY(rig.root), -0.1);
    // Pinch rides the left shoulder
    const p = k.rig('pinch', 0.86);
    if (p) {
      p.root.rotation.set(0.05, 0.55, 0);
      p.root.position.set(0.02, 0.02, 0);
      if (!rig.attach('shoulder_l', p.root)) root.add(p.root);
    }
    // the lemniscate floats over the hat
    const top = pose.at('head', [0, 0.62, 0]);
    place(k.mesh(TP.lemniscate('venom'), 1.3, k.glowMat(1.6)), root, [top.x + 0.06, top.y + 0.36, top.z + 0.05]);
  }
  yield;
  // the table of the four suits: cups, wands, swords, pentacles — as the west knows them
  const tz = 0.82;
  place(k.mesh('table', 1), root, [0, g0 - 0.02, tz]);
  const ty = g0 - 0.02 + 0.92;
  place(k.mesh('bottle', 0.55), root, [-0.48, ty, tz + 0.18], 0.4);
  place(k.mesh('dynamite', 0.52), root, [-0.18, ty, tz + 0.24], -0.3, 0, 0.14);
  place(k.mesh('dagger', 0.55), root, [0.15, ty + 0.3, tz + 0.2], 0.2, 0, Math.PI - 0.08);
  place(k.mesh('gold_coin', 0.52), root, [0.47, ty - 0.005, tz + 0.26], -0.35, 0.08);
  yield;
  // prickly-pear blossoms in the foreground (the Magician's garden)
  place(k.mesh('cactus_prickly_1', 0.52), root, [-1.05, bed.heightAt(-1.05, 1.75) - 0.04, 1.75], 0.5);
  place(k.mesh('cactus_prickly_2', 0.56), root, [1.02, bed.heightAt(1.02, 1.6) - 0.04, 1.6], -0.6);
  // his brood answers the call: little scorpions boiling out of the sand round the table
  for (let i = 0; i < 5; i++) {
    const p = k.rig('pinch', 0.55 + (i % 2) * 0.12);
    const a = -1.2 + i * 0.6;
    if (p) place(p.root, root, [Math.sin(a) * 1.25, bed.heightAt(Math.sin(a) * 1.25, 0.2 + Math.cos(a) * 0.4) + 0.05, 0.2 + Math.cos(a) * 0.4 - 0.5], a + Math.PI);
  }
  // from under the table's edge, up the raised iron into the sun
  const c = cam([0, 1.5, 0.35], -0.12, -0.26, 3.2, 42, 0.05);
  return {
    root,
    cam: c,
    sky: { zenith: 0x1a3a6a, mid: 0x5a6a86, horizon: 0xfcc06a, ground: 0xa06c40, sunDir: [-0.14, 0.52, -1], sunColor: 0xfff0a8, sunSize: 0.035, sunGlow: 0.2, sunGain: 1.0, clouds: 0.16, cloudLit: 0xffd890, cloudShade: 0x4a4a6a, cloudScale: 1.3, seed: 2, gain: 0.8 },
    key: { dir: [-0.6, 0.6, 0.85], color: 0xfff0d6, intensity: 2.6, center: [0, 1, 0.4], radius: 3.2 },
    hemi: { sky: 0x6a80b0, ground: 0x7a4a2a, intensity: 0.55 },
    rim: { dir: [0.3, 0.45, -1], color: 0xffd27a, intensity: 3.4 },
    kicker: { dir: [-0.85, 0.2, -0.5], color: 0x9dff3a, intensity: 1.0 },
    grade: { sat: 1.16, contrast: 1.22, shadowTint: 0xb8ccff, highTint: 0xfff0d0, vignette: 0.6 },
    cine: cine({ teal: 0.55, rays: { strength: 0.8 } }),
  };
}

function* tower(k: Kit): Generator<void, Shot, void> {
  const root = new THREE.Group();
  // a rocky crag carrying the tower
  place(k.mesh(TP.mesa(5, 10, 1.9, 1 / 10)), root, [1.4, -0.3, -11.8], 0.3);
  yield;
  place(k.mesh('rock_large_2', 1.3), root, [-1.2, 0.9, -9.8], 2.1);
  place(k.mesh('rock_large_3', 1.1), root, [3.6, 0.8, -9.6], 4.0);
  yield;
  // the watchtower: its roof blown off by the bolt, burning
  let fireAt: V3 = [1.6, 10, -12];
  const wt = modelEntry('watchtower')?.() as { model: VoxelModel; voxelSize: number } | undefined;
  const towerY = 1.6;
  if (wt?.model) {
    const b = wt.model.bounds();
    const cut = b.maxY - Math.round(1.7 / wt.voxelSize);
    wt.model.carveWhere((x, y, z) => y > cut + Math.sin(x * 0.7 + z * 0.4) * 3 + Math.cos(z * 1.3) * 2);
    place(k.mesh(wt), root, [1.6, towerY, -12], -0.35);
    const topY = towerY + (cut - b.minY) * wt.voxelSize;
    place(k.mesh(TP.flames(4, 1.7), 1.9, k.glow), root, [1.6, topY - 0.5, -12]);
    place(k.mesh(TP.flames(9, 1.2), 1.4, k.glow), root, [2.5, topY - 0.9, -11.4]);
    place(k.mesh(TP.lightningBolt(3, 4.2), 2.3, k.glow), root, [3.0, topY + 9.4, -12.4], 0, 0, 0.08);
    place(k.mesh(TP.embers(5, 28, 6, 8), 1, k.glow), root, [0.6, topY - 3.8, -8.5]);
    fireAt = [1.6, topY + 0.2, -12];
    yield;
  }
  // Sundown, thrown from the tower: falling headfirst toward us, arms flung wide
  const h = k.hero(true);
  if (h) {
    const { rig, pose } = h;
    root.add(rig.root);
    pose.rot('torso', -0.22, 0.1, 0.05).rot('head', -0.5, 0.2, 0);
    pose.aim('arm_r', [-0.92, 0.34, 0.18]).aim('fore_r', [-0.9, 0.36, 0.25]);
    pose.aim('arm_l', [0.92, 0.36, 0.14]).aim('fore_l', [0.86, 0.46, 0.22]);
    pose.aim('thigh_r', [-0.35, -0.82, -0.45]).aim('shin_r', [-0.16, -0.45, -0.88]);
    pose.aim('thigh_l', [0.28, -0.95, 0.12]).aim('shin_l', [0.24, -0.96, -0.12]);
    rig.setPartVisible('hat', false);
    rig.root.rotation.set(0.2, 0.3, Math.PI - 0.32);
    rig.root.position.set(-0.2, 6.05, 2.6);
    const hi = rig.geo.index['hat'];
    if (hi !== undefined) place(new THREE.Mesh(rig.geo.parts[hi].geo, k.mat), root, [0.9, 6.6, 1.9], 0.8, 0.7, 2.4);
  }
  yield;
  // the scarab swarm pours out of the burning tower around him
  const sc = k.rig('scarab', 0.3);
  if (sc) {
    const geo = sc.geo;
    for (let i = 0; i < 18; i++) {
      const r = new RigInstance(geo, { material: k.mat });
      const a = i * 2.39996;
      const rr = 0.9 + (i % 6) * 0.42;
      r.root.scale.setScalar(0.3 + (i % 3) * 0.08);
      r.nodes['wing_l']?.rotation.set(-0.35, 0, 1.05);
      r.nodes['wing_r']?.rotation.set(-0.35, 0, -1.05);
      place(r.root, root, [0.4 + Math.cos(a) * rr * 1.25, 6.2 + Math.sin(a) * rr * 0.85 + (i % 4) * 0.3, -1.2 - (i % 4) * 1.4], a + 1.2, -0.5 + (i % 2) * 0.3, Math.sin(a) * 0.4);
    }
  }
  // from the rocks at the crag's foot, up at him falling out of the fire
  const c = cam([0.5, 5.4, -1.8], 0.1, -0.24, 9.0, 46, 0.07);
  return {
    root,
    cam: c,
    sky: { zenith: 0x04060e, mid: 0x10142c, horizon: 0x2a1e34, ground: 0x140e16, sunDir: [0.3, 0.55, -1], sunColor: 0x9ab8ff, sunSize: 0, sunGlow: 0.25, sunGain: 0.6, clouds: 0.7, cloudLit: 0x5a5a84, cloudShade: 0x121322, cloudScale: 0.9, stars: 0.5, seed: 9, gain: 0.9 },
    key: { dir: [0.45, 0.85, 0.35], color: 0xcfe0ff, intensity: 2.2, center: [0.8, 5, -5], radius: 11 },
    hemi: { sky: 0x2c3356, ground: 0x1a1014, intensity: 0.55 },
    rim: { dir: [0.25, 0.4, -1], color: 0xff8a3a, intensity: 3.2 },
    kicker: { dir: [-0.8, 0.1, -0.5], color: 0x6a9aff, intensity: 1.2 },
    cine: cine({ teal: 0.6, rays: { at: fireAt, strength: 1.3, threshold: 1.2 }, haze: { density: 0.008, start: 6 }, dof: { focus: [-0.2, 6.0, 2.6], blur: 1.1 } }),
    lamps: [
      { pos: [1.6, 11.6, -11.2], color: 0xff7a2a, intensity: 90, distance: 26 },
      { pos: [0.2, 6.6, 3.6], color: 0xffa050, intensity: 7, distance: 6 },
    ],
    fog: { color: 0x151628, near: 16, far: 70 },
    grade: { sat: 1.14, contrast: 1.14, shadowTint: 0xd8deff, highTint: 0xfff0dc, vignette: 0.62, bloom: [0.45, 0.45, 1.6] },
    env: 0.3,
  };
}

function* sun(k: Kit): Generator<void, Shot, void> {
  const root = new THREE.Group();
  const bed = yield* ground(k, root, 14, 14, 8, 0xd8a050, 1, 0);
  const g0 = bed.heightAt(0, 0.3);
  // the great sun with its face, rays alternating straight and wavy: huge, blazing gold, filling the sky over him
  const sunMat = k.glowMat(0.26);
  sunMat.userData.tint.value.setRGB(0.56, 0.92, 0.0);
  place(k.mesh(TP.sunFace(), 1.6, sunMat), root, [0, SUN_AT[1], SUN_AT[2]]);
  yield;
  // sunflowers looking over the mudbrick wall
  place(k.mesh(TP.mudWall(6.2, 1.15, 2)), root, [0, bed.heightAt(0, -1.9) - 0.06, -1.9]);
  yield;
  for (let i = 0; i < 6; i++) {
    const x = -2.3 + i * 0.92 + (i % 2) * 0.12;
    place(k.mesh(TP.sunflower(i + 2, 1.55 + (i % 3) * 0.22)), root, [x, bed.heightAt(x, -2.35) - 0.05, -2.35], (i - 2.5) * 0.12);
  }
  yield;
  const h = k.hero(false);
  if (h) {
    const { rig, pose } = h;
    root.add(rig.root);
    // Khepri's labour: the sun held up over the bare skull (the hat lies by his boots)
    rig.setPartVisible('hat', false);
    pose.rot('torso', -0.08, 0, 0).rot('head', -0.32, 0, 0);
    pose.aim('arm_r', [-0.2, 0.98, 0.06]).aim('fore_r', [0.26, 0.96, 0.08]);
    pose.aim('arm_l', [0.2, 0.98, 0.06]).aim('fore_l', [-0.26, 0.96, 0.08]);
    pose.aim('thigh_l', [0.26, -0.96, 0.04]).aim('shin_l', [0.12, -1, 0]);
    pose.aim('thigh_r', [-0.26, -0.96, 0.04]).aim('shin_r', [-0.12, -1, 0]);
    rig.root.position.set(0.1, 0, 0.3);
    rig.root.position.y = g0 - lowestY(rig.root);
    const hr = pose.socket('hand_r'), hl = pose.socket('hand_l');
    place(k.mesh('dung_ball', 0.74), root, [(hr.x + hl.x) / 2, Math.max(hr.y, hl.y) - 0.06, (hr.z + hl.z) / 2 - 0.02], 0.4);
    const hi = rig.geo.index['hat'];
    if (hi !== undefined) place(new THREE.Mesh(rig.geo.parts[hi].geo, k.mat), root, [0.72, bed.heightAt(0.72, 0.7) - 0.04, 0.7], -0.5, 0.1, 2.9);
  }
  yield;
  // a little dumb scarab rolling its own sun across the sand
  const ds = k.rig('dumb_scarab', 0.6);
  if (ds) {
    place(ds.root, root, [-0.78, bed.heightAt(-0.78, 1.0) - 0.02, 1.0], 1.35);
    place(k.mesh('dung_ball', 0.38), root, [-0.3, bed.heightAt(-0.3, 1.1) - 0.03, 1.1], 0.8);
  }
  // from the sand at his boots, looking up: the dung-sun he lifts rides just under the great sun's chin, the god's
  // face blazing over him and its light pouring down round his silhouette
  const c = cam([0.05, 2.75, -0.8], 0.06, -0.42, 4.9, 50, -0.05);
  framing(k, root, c, 66 / 88, [{ src: () => k.mesh(TP.sunflower(9, 1.1)), u: -1.0, v: -1, d: 1.3, ground: true, s: 0.42 }, { src: () => k.mesh(TP.sunflower(12, 0.9)), u: 1.02, v: -1, d: 1.1, ground: true, s: 0.4 }], bed.heightAt);
  const sd: V3 = [SUN_AT[0] - c.pos[0], SUN_AT[1] - c.pos[1], SUN_AT[2] - c.pos[2]];
  return {
    root,
    cam: c,
    // a deep blue zenith burning down to a gold horizon; the sky's own glow sits right behind the god's face
    sky: { zenith: 0x082470, mid: 0x2e6cc8, horizon: 0xffc468, ground: 0xc8904a, sunDir: sd, sunColor: 0xffc860, sunSize: 0, sunGlow: 0.3, sunGain: 1.1, clouds: 0.22, cloudLit: 0xffe0b0, cloudShade: 0x4a62a8, cloudScale: 1.4, seed: 6, gain: 0.8 },
    key: { dir: [-0.45, 0.6, 0.8], color: 0xffeccc, intensity: 2.4, center: [0, 1.2, -0.6], radius: 4.5 },
    hemi: { sky: 0x4a78c8, ground: 0x8a5a30, intensity: 0.38 },
    rim: { dir: [0, 0.6, -1], color: 0xffc040, intensity: 4.2 },
    kicker: { dir: [-0.85, 0.15, -0.5], color: 0x7aa8ff, intensity: 1.1 },
    lamps: [{ pos: [0, 3.2, -1.6], color: 0xffb040, intensity: 6, distance: 4.5 }],
    grade: { sat: 1.3, contrast: 1.22, shadowTint: 0xb4c0ff, highTint: 0xfff4c8, vignette: 0.62 },
    cine: cine({ teal: 0.3, rays: { at: SUN_AT, strength: 0.6, threshold: 2.2, length: 0.8 }, haze: { scatter: 0.2 }, dof: { blur: 0.7 } }),
    env: 0,
  };
}
/** where the great sun hangs in THE SUN's diorama */
const SUN_AT: V3 = [0, 7.6, -5.6];

function* strength(k: Kit): Generator<void, Shot, void> {
  const root = new THREE.Group();
  const bed = yield* ground(k, root, 12, 18, 11, 0xd8a050, 2, 0.45);
  // the lion goddess watches
  place(k.mesh('statue_sekhmet', 1), root, [1.35, bed.heightAt(1.35, -7.2) - 0.1, -7.2], -0.3);
  yield;
  const yaw = 1.12;
  const h = k.hero(true);
  if (h) {
    const { rig, pose } = h;
    root.add(rig.root);
    // the claw's lunge: a deep stride, the torso driving the claw shoulder in, the claw thrust out at chest height
    // and snapped shut, the gun hand flung back for balance
    pose.rot('torso', 0.2, -0.42, -0.06).rot('head', 0.0, 0.32, 0.04);
    pose.aim('thigh_l', [0.1, -0.62, 0.78]).aim('shin_l', [0.04, -0.98, 0.18]);
    pose.aim('thigh_r', [-0.08, -0.8, -0.6]).aim('shin_r', [-0.02, -0.62, -0.78]);
    pose.aim('arm_l', [0.08, 0.02, 1]).aim('fore_l', [-0.02, 0.06, 1]);
    pose.rot('chela_l', -0.1, 0, 0).rot('chelaf_l', 0, 0, 0.12);
    pose.aim('arm_r', [-0.62, -0.25, -0.74], 0.6).aim('fore_r', [-0.5, 0.15, -0.85]);
    rig.root.rotation.set(0, yaw, 0);
    rig.root.position.set(-0.85, 0, 0.35);
    rig.root.position.y = bed.heightAt(-0.85, 0.35) - lowestY(rig.root);
    // the husk takes the claw in the chest and is launched
    const claw = pose.socket('hand_l');
    const hk = k.rig('husk', 0.78);
    if (hk) {
      const hp = new Poser(hk);
      hp.rot('torso', 0.4, 0, 0).rot('head', -0.6, 0.25, 0);
      hp.aim('arm_l', [0.55, 0.45, 0.7]).aim('fore_l', [0.3, 0.72, 0.62]);
      hp.aim('arm_r', [-0.55, 0.5, 0.68]).aim('fore_r', [-0.35, 0.72, 0.6]);
      hp.aim('thigh_l', [0.2, -0.5, 0.84]).aim('shin_l', [0.1, -0.88, 0.45]);
      hp.aim('thigh_r', [-0.15, -0.65, 0.74]).aim('shin_r', [-0.05, -0.94, 0.34]);
      hk.root.rotation.set(-0.85, yaw + Math.PI, 0.15, 'YXZ');
      root.add(hk.root);
      hk.root.position.set(0, 0, 0);
      const chest = hp.at('torso', [0, 0.28, 0.1]);
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      hk.root.position.set(claw.x + fx * 0.16 - chest.x, claw.y - 0.02 - chest.y, claw.z + fz * 0.16 - chest.z);
    }
    const top = pose.at('head', [0, 0.66, 0]);
    place(k.mesh(TP.lemniscate('gold'), 1.3, k.glowMat(2.6)), root, [top.x + 0.05, top.y + 0.24, top.z + 0.1], -0.3);
    // the sand the lunge throws up
    place(k.mesh(TP.dustSpray(8, 60, [0.8, 0.5, 0.2], 0.6, 0.8)), root, [claw.x, claw.y - 0.1, claw.z]);
  }
  // low and close on the diagonal of the lunge, the statue of the lioness backlit far behind
  const c = cam([-0.3, 1.3, -0.6], 0.34, -0.22, 4.0, 44, -0.1);
  framing(k, root, c, 66 / 88, [{ src: 'rock_small_3', u: -1.0, v: -1, d: 1.0, ground: true }, { src: 'skull_cow', u: 1.0, v: -1, d: 1.1, ground: true, s: 0.3, ry: 2.2 }], bed.heightAt);
  return {
    root,
    cam: c,
    sky: { zenith: 0x1a3a6a, mid: 0x5a6a86, horizon: 0xf8c06a, ground: 0xa06c40, sunDir: [0.36, 0.24, -1], sunColor: 0xfff2c0, sunSize: 0.045, sunGlow: 0.38, sunGain: 1.1, clouds: 0.24, cloudLit: 0xfff2d0, cloudShade: 0xe0a040, cloudScale: 1.2, seed: 12, gain: 0.8 },
    key: { dir: [-0.6, 0.6, 0.75], color: 0xfff0d0, intensity: 2.7, center: [0, 1.2, -1], radius: 5.5 },
    hemi: { sky: 0x6a80b0, ground: 0x7a4a2a, intensity: 0.55 },
    rim: { dir: [0.4, 0.4, -1], color: 0xffc060, intensity: 3.4 },
    kicker: { dir: [-0.85, 0.15, -0.5], color: 0xffe0b0, intensity: 1.0 },
    grade: { sat: 1.16, contrast: 1.22, shadowTint: 0xb8ccff, highTint: 0xfff0d0, vignette: 0.6 },
    cine: cine({ teal: 0.5, rays: { strength: 1.2 } }),
  };
}

function* death(k: Kit): Generator<void, Shot, void> {
  const root = new THREE.Group();
  const bed = yield* ground(k, root, 14, 14, 13, 0x8a5a7a, 2, 0);
  // two obelisks on the horizon, the sun going down between them
  place(k.mesh('obelisk', 1), root, [2.0, -0.2, -19], 0.2);
  place(k.mesh('obelisk', 0.92), root, [5.5, -0.2, -20], -0.1);
  yield;
  // the pale camel
  const camel = k.rig('camel', 1, k.material([1.28, 1.24, 1.22]));
  const cy = -1.05;
  if (camel) {
    camel.nodes['leg_fl']?.rotation.set(-0.38, 0, 0);
    camel.nodes['leg_fr']?.rotation.set(0.16, 0, 0);
    camel.nodes['leg_bl']?.rotation.set(0.22, 0, 0);
    camel.nodes['leg_br']?.rotation.set(-0.2, 0, 0);
    camel.nodes['neck']?.rotation.set(-0.08, 0.1, 0);
    camel.nodes['head']?.rotation.set(0.12, 0.15, 0);
    camel.root.rotation.set(0, cy, 0);
    root.add(camel.root);
    camel.root.position.set(-0.55, 0, 0);
    camel.root.position.y = bed.heightAt(-0.55, 0) - lowestY(camel.root) - 0.03;
  }
  yield;
  const h = k.hero(true);
  if (h && camel) {
    const { rig, pose } = h;
    // in the saddle, turned toward us, the banner in the left fist
    pose.rot('torso', 0.02, 0.72, 0).rot('head', 0.1, 0.32, -0.04);
    pose.aim('thigh_l', [0.5, -0.22, 0.84]).aim('shin_l', [0.24, -0.97, -0.06]);
    pose.aim('thigh_r', [-0.5, -0.22, 0.84]).aim('shin_r', [-0.24, -0.97, -0.06]);
    pose.aim('arm_l', [0.62, -0.5, 0.6]).aim('fore_l', [0.25, 0.25, 0.93]);
    pose.aim('arm_r', [-0.35, -0.85, 0.4], 0.3).aim('fore_r', [-0.2, -0.45, 0.87]);
    const seat = camel.sockets['saddle'];
    const holder = new THREE.Group();
    (seat ?? camel.root).add(holder);
    holder.add(rig.root);
    rig.root.position.set(0, -((h.rig.geo.spec.meta?.hipY as number) ?? 0.67) + 0.02, 0);
    root.updateMatrixWorld(true);
    // the black banner, pole upright through the fist, cloth streaming back
    const fist = pose.socket('hand_l');
    place(k.mesh(TP.deathBanner()), root, [fist.x, fist.y - 1.05, fist.z], cy + Math.PI / 2, 0, 0.04);
  }
  yield;
  // the fallen king before the hooves, his crown rolled away
  const mum = k.rig('mummy', 0.95);
  if (mum) {
    const mp = new Poser(mum);
    mp.aim('arm_l', [0.95, -0.25, 0.15]).aim('fore_l', [0.9, 0.1, 0.4]);
    mp.aim('arm_r', [-0.9, -0.4, 0.1]).aim('fore_r', [-0.6, -0.75, 0.2]);
    mp.aim('thigh_l', [0.2, -1, 0]).aim('shin_l', [0.1, -1, 0]);
    mp.aim('thigh_r', [-0.15, -1, 0.1]).aim('shin_r', [-0.1, -1, -0.1]);
    mp.rot('head', 0, 0.7, 0);
    mum.root.rotation.set(-Math.PI / 2, -1.35, 0, 'YXZ');
    root.add(mum.root);
    mum.root.position.set(-0.55, bed.heightAt(-0.55, 2.5) + 0.2, 2.5);
    place(k.mesh('att_bone_crown', 1.5), root, [1.25, bed.heightAt(1.25, 2.7) + 0.01, 2.7], 0.6, 0.35, 0.3);
  }
  // a carrion bird over the banner
  const v = k.rig('vulture', 0.8);
  if (v) place(v.root, root, [1.4, 4.4, -1.6], -2.0, 0.2, -0.2);
  // low behind the fallen king: the pale rider rears up against the sun between the obelisks
  const c = cam([0.2, 2.0, 0.3], 0.1, -0.2, 7.0, 40, -0.05);
  return {
    root,
    cam: c,
    sky: { zenith: 0x0c0a24, mid: 0x2e2250, horizon: 0xf38a3c, ground: 0x3a2a3a, sunDir: [0.135, 0.06, -1], sunColor: 0xffb060, sunSize: 0.07, sunGlow: 0.26, sunGain: 0.75, clouds: 0.3, cloudLit: 0xff9a5a, cloudShade: 0x40203a, cloudScale: 1.0, seed: 13, gain: 0.8 },
    key: { dir: [-0.6, 0.5, 0.7], color: 0xffc4a0, intensity: 2.0, center: [0, 1.5, 0.8], radius: 5 },
    hemi: { sky: 0x6a4a8a, ground: 0x3a2028, intensity: 0.65 },
    rim: { dir: [0.15, 0.25, -1], color: 0xff8a40, intensity: 4.0 },
    kicker: { dir: [-0.85, 0.12, -0.5], color: 0x8a86ff, intensity: 1.2 },
    grade: { sat: 1.14, contrast: 1.2, shadowTint: 0xb0b8ff, highTint: 0xffeedc, vignette: 0.6 },
    cine: cine({ teal: 0.45, rays: { strength: 1.0, threshold: 1.3 }, haze: { density: 0.004 }, dof: { focus: [-0.5, 2.0, 0] } }),
  };
}

// ------------------------------------------------------------------ the movie-poster kit

/** a poster lens: yaw/pitch around the subject (negative pitch: the low hero angle), field of view, how much of the
 * frame height the subject fills, a Dutch roll, and where the subject sits (sx, sy: NDC, the thirds) */
export interface Lens {
  yaw: number;
  pitch: number;
  fov: number;
  fill: number;
  roll?: number;
  sx?: number;
  sy?: number;
  /** fixed distance instead of fitting */
  dist?: number;
  /** lowest the lens may sit above the sand (m) */
  minH?: number;
}

/** the visible meshes' box */
export function boxOf(objs: THREE.Object3D[], into = new THREE.Box3()) {
  into.makeEmpty();
  for (const o of objs) {
    o.updateMatrixWorld(true);
    o.traverseVisible((c) => {
      if ((c as THREE.Mesh).isMesh) into.expandByObject(c);
    });
  }
  if (into.isEmpty()) into.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.7, 0.5));
  return into;
}

const UP = new THREE.Vector3(0, 1, 0);

/** a movie-poster camera on a box: fitted from the lens's angle, the subject moved onto its thirds point, rolled, never under the sand */
export function posterCam(box: THREE.Box3, o: Lens, aspect: number, hAt?: (x: number, z: number) => number): Shot['cam'] {
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const w = Math.abs(size.x * Math.cos(o.yaw)) + Math.abs(size.z * Math.sin(o.yaw));
  const d = Math.abs(size.x * Math.sin(o.yaw)) + Math.abs(size.z * Math.cos(o.yaw));
  const h = size.y * Math.cos(o.pitch) + d * Math.abs(Math.sin(o.pitch));
  const t = Math.tan((o.fov * Math.PI) / 360);
  const dist = o.dist ?? Math.max(h / (2 * t * o.fill), w / (2 * t * aspect * o.fill)) + d / 2;
  const pos = new THREE.Vector3(c.x + Math.sin(o.yaw) * Math.cos(o.pitch) * dist, c.y + Math.sin(o.pitch) * dist, c.z + Math.cos(o.yaw) * Math.cos(o.pitch) * dist);
  if (hAt) pos.y = Math.max(pos.y, hAt(pos.x, pos.z) + (o.minH ?? 0.18));
  const fwd = c.clone().sub(pos).normalize();
  const right = fwd.clone().cross(UP).normalize();
  const up = right.clone().cross(fwd);
  const D = pos.distanceTo(c);
  const look = c.clone().addScaledVector(right, -(o.sx ?? 0) * D * t * aspect).addScaledVector(up, -(o.sy ?? 0) * D * t);
  return { pos: [pos.x, pos.y, pos.z], look: [look.x, look.y, look.z], fov: o.fov, roll: o.roll ?? 0 };
}

/** a framing piece set in front of the lens: at depth d (m), at (u, v) on the frame (NDC), resting on the sand if `ground` */
export interface Fg {
  src: Src | (() => THREE.Object3D | null | undefined);
  u: number;
  v: number;
  d: number;
  s?: number;
  ry?: number;
  rx?: number;
  rz?: number;
  ground?: boolean;
  mat?: THREE.Material;
  /** keep its own colours (default: a dark, clean silhouette the lens melts) */
  lit?: boolean;
}

/** the camera's frame (right, up, forward), roll included */
export function camFrame(cam: Shot['cam']) {
  const pos = new THREE.Vector3(...cam.pos);
  const fwd = new THREE.Vector3(...cam.look).sub(pos).normalize();
  const r0 = fwd.clone().cross(UP).normalize();
  const u0 = r0.clone().cross(fwd);
  const a = cam.roll ?? 0;
  const right = r0.clone().multiplyScalar(Math.cos(a)).addScaledVector(u0, Math.sin(a));
  const up = u0.clone().multiplyScalar(Math.cos(a)).addScaledVector(r0, -Math.sin(a));
  return { pos, fwd, right, up };
}

/** set foreground framing pieces (rocks, skulls, bottles, vines) close to the lens, where the depth of field melts them */
export function framing(k: Kit, root: THREE.Object3D, cam: Shot['cam'], aspect: number, items: Fg[], hAt?: (x: number, z: number) => number) {
  const { pos, fwd, right, up } = camFrame(cam);
  const t = Math.tan((cam.fov * Math.PI) / 360);
  for (const it of items) {
    const p = pos.clone().addScaledVector(fwd, it.d).addScaledVector(right, it.u * it.d * t * aspect).addScaledVector(up, it.v * it.d * t);
    if (it.ground && hAt) p.y = hAt(p.x, p.z) - 0.04;
    // a framing piece reads as a dark shape at the glass, not a lit brown lump: it takes a deep shade material
    const shade = it.mat || it.lit ? null : k.material([0.2, 0.17, 0.16]);
    const o = typeof it.src === 'function' ? it.src() : k.mesh(it.src, it.s ?? 1, it.mat ?? shade ?? undefined);
    if (o) {
      if (shade && typeof it.src === 'function')
        o.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.isMesh && !((m.material as THREE.Material).userData as { noShadow?: boolean })?.noShadow) m.material = shade;
        });
      if (typeof it.src === 'function' && it.s) o.scale.multiplyScalar(it.s);
      place(o, root, [p.x, p.y, p.z], it.ry ?? 0, it.rx ?? 0, it.rz ?? 0);
    }
  }
}

/** the poster finish with its defaults (haze, a shallow lens, teal-orange, grain, hatching, the pixel grid) */
export function cine(o: Partial<Cine> = {}): Cine {
  return {
    teal: 0.6,
    fringe: 0.7,
    grain: 0.016,
    hatch: 0.5,
    colors: 48,
    ...o,
    // depth fog only far back: the subject and the middle ground stay clear and contrasty
    haze: { density: 0.0035, falloff: 2, start: 10, scatter: 0.7, ...(o.haze ?? {}) },
    dof: { blur: 1.3, max: 3.5, ...(o.dof ?? {}) },
  };
}

/** frame a box from yaw/pitch so it fills `fill` of an `aspect` (w/h) picture */
export function fitCam(box: THREE.Box3, yaw: number, pitch: number, fov: number, aspect: number, fill: number): Shot['cam'] {
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const w = Math.abs(size.x * Math.cos(yaw)) + Math.abs(size.z * Math.sin(yaw));
  const d = Math.abs(size.x * Math.sin(yaw)) + Math.abs(size.z * Math.cos(yaw));
  const h = size.y * Math.cos(pitch) + d * Math.abs(Math.sin(pitch));
  const t = Math.tan((fov * Math.PI) / 360);
  const dist = Math.max(h / (2 * t * fill), w / (2 * t * aspect * fill)) + d / 2;
  return cam([c.x, c.y, c.z], yaw, pitch, dist, fov);
}

/**
 * THE NECK SLICER (a board move): Sundown inverted mid-backflip above a husk, the
 * sandboard's edge has carved a crescent of light round from the husk's neck, the
 * head flies off in a spray of sand and bone dust. `aspect` = picture w/h
 * (0.75 for a tarot window); 'scene' display for textures shown in the world.
 */
export function* neckSlicerShot(k: Kit, aspect = 66 / 88, display: 'screen' | 'scene' = 'screen'): Generator<void, Shot, void> {
  if (!k.heroSpec) {
    // baked outside a run (no player rig handed in): the default Sundown
    k.heroSpec = (modelEntry('cowboy_stetson_punk')?.() as RigSpec | undefined) ?? null;
    k.heroKey = 'cowboy_stetson_punk:player';
  }
  const root = new THREE.Group();
  const bed = yield* ground(k, root, 10, 14, 17, 0x9a6a6a, 2, 0.3);
  const focus: THREE.Object3D[] = [];
  // the husk, recoiling, its head taken clean off
  let N = new THREE.Vector3(0.45, 1.55, 0);
  const hk = k.rig('husk', 0.86);
  if (hk) {
    const hp = new Poser(hk);
    hp.rot('torso', -0.24, 0.12, 0.06);
    hp.aim('arm_l', [0.78, 0.5, 0.3]).aim('fore_l', [0.42, 0.88, 0.2]);
    hp.aim('arm_r', [-0.72, 0.42, 0.45]).aim('fore_r', [-0.3, 0.9, 0.3]);
    hp.aim('thigh_l', [0.18, -0.9, 0.35]).aim('shin_l', [0.12, -0.95, -0.25]);
    hp.aim('thigh_r', [-0.15, -0.95, -0.2]).aim('shin_r', [-0.1, -0.97, 0.1]);
    hk.root.rotation.set(0, -0.55, 0);
    root.add(hk.root);
    hk.root.position.set(0.45, 0, 0);
    hk.root.position.y = bed.heightAt(0.45, 0) - lowestY(hk.root);
    root.updateMatrixWorld(true);
    focus.push(hk.root);
    const head = hk.nodes['head'];
    if (head) {
      N = head.getWorldPosition(new THREE.Vector3());
      root.attach(head); // keeps its pose; now it flies on its own
      head.position.add(new THREE.Vector3(0.78, 0.6, 0.5));
      head.rotation.set(head.rotation.x + 0.8, head.rotation.y + 0.9, head.rotation.z - 1.4);
      focus.push(head);
    }
  }
  yield;
  // sand and bone dust spray out of the stump after the head
  place(k.mesh(TP.dustSpray(4, 80, [0.78, 0.6, 0.18], 0.55, 0.95)), root, [N.x, N.y - 0.02, N.z]);
  place(k.mesh(TP.dustSpray(9, 40, [-0.3, 0.9, 0.1], 0.7, 0.55)), root, [N.x, N.y - 0.04, N.z]);
  // Sundown, upside down over the top of the flip, the board on his boots
  const C = new THREE.Vector3(N.x - 0.45, N.y + 1.28, N.z + 0.28);
  let boardTip: THREE.Vector3 | null = null;
  const h = k.hero(true);
  if (h) {
    const { rig, pose } = h;
    pose.rot('torso', -0.2, 0.1, 0).rot('head', -0.42, 0.25, 0.12);
    pose.aim('arm_r', [-0.9, 0.4, -0.12]).aim('fore_r', [-0.84, 0.52, 0.14]);
    pose.aim('arm_l', [0.9, 0.36, -0.16]).aim('fore_l', [0.8, 0.56, 0.1]);
    pose.aim('thigh_l', [0.14, -0.97, 0.14]).aim('shin_l', [0.1, -0.98, -0.06]);
    pose.aim('thigh_r', [-0.14, -0.97, 0.14]).aim('shin_r', [-0.1, -0.98, -0.06]);
    // the board rides crosswise under the boots, as on the dunes
    const board = k.mesh('board_driftwood', 1);
    if (board) {
      board.rotation.y = Math.PI / 2;
      board.position.set(0, -0.06, 0.03);
      rig.root.add(board);
    }
    rig.root.rotation.set(0, 0.28, 2.75, 'ZYX');
    root.add(rig.root);
    const pel = pose.at('pelvis');
    rig.root.position.set(C.x - pel.x, C.y - pel.y, C.z - pel.z);
    root.updateMatrixWorld(true);
    boardTip = rig.root.localToWorld(new THREE.Vector3(-0.66, -0.06, 0.03));
    focus.push(rig.root);
  }
  yield;
  // the slash: a crescent of light spiralling from the cut round to the board's edge
  const a0 = Math.atan2(N.y - C.y, N.x - C.x);
  let a1 = a0 + 2.5;
  let r1 = 0.85;
  if (boardTip) {
    a1 = Math.atan2(boardTip.y - C.y, boardTip.x - C.x);
    while (a1 < a0) a1 += Math.PI * 2;
    r1 = Math.hypot(boardTip.x - C.x, boardTip.y - C.y);
  }
  const arc = k.mesh(TP.slashArc(Math.hypot(N.x - C.x, N.y - C.y) + 0.05, r1, a0 - 0.12, a1 - 0.05, 0.18), 1, k.glowMat(1.6));
  place(arc, root, [C.x, C.y, C.z]);
  if (arc) focus.push(arc);
  yield;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const o of focus)
    o.traverseVisible((c) => {
      if ((c as THREE.Mesh).isMesh) box.expandByObject(c);
    });
  box.min.y = Math.max(box.min.y, bed.heightAt(0, 0) - 0.15);
  const c = box.getCenter(new THREE.Vector3());
  const nc = posterCam(box, { yaw: 0.2, pitch: -0.22, fov: 40, fill: aspect < 1 ? 0.92 : 0.88, roll: 0.08 }, aspect, bed.heightAt);
  framing(k, root, nc, aspect, [{ src: 'rock_small_2', u: -1.0, v: -1, d: 1.0, ground: true }], bed.heightAt);
  return {
    root,
    cam: nc,
    sky: { zenith: 0x0c0a24, mid: 0x2e2050, horizon: 0xf07a36, ground: 0x3a2836, sunDir: [0.55, 0.05, -1], sunColor: 0xffa458, sunSize: 0.06, sunGlow: 0.3, sunGain: 1.3, clouds: 0.34, cloudLit: 0xff9a5a, cloudShade: 0x3a1a34, cloudScale: 1.1, seed: 17, gain: 0.82 },
    key: { dir: [-0.55, 0.65, 0.8], color: 0xffd4b0, intensity: 2.6, center: [c.x, c.y, c.z], radius: 3.5 },
    hemi: { sky: 0x6a4a8a, ground: 0x3a2028, intensity: 0.7 },
    rim: { dir: [0.4, 0.3, -1], color: 0xff8a40, intensity: 3.2 },
    lamps: [{ pos: [C.x + 0.9, C.y - 0.4, C.z + 0.8], color: 0xfff0c0, intensity: 5, distance: 3.5 }],
    kicker: { dir: [-0.85, 0.12, -0.5], color: 0x8a86ff, intensity: 1.1 },
    grade: { sat: 1.14, contrast: 1.2, shadowTint: 0xb0b8ff, highTint: 0xffeedc, vignette: 0.6, bloom: [0.38, 0.4, 1.6] },
    cine: cine({ teal: 0.45, rays: { strength: 1.2 }, dof: { focus: [c.x, c.y, c.z] } }),
    display,
  };
}

// VI THE LOVERS (Guns N' Roses): Sundown and the thorned desert rose, back to back. The vine rises
// behind him and bows its bloom over his shoulder; he holds the iron up by his cheek like a vow,
// his free hand reaching back to the stem. A rose-gold dusk, a corona where the Lovers' angel
// would be, and young vines breaking the sand at his boots.
function* lovers(k: Kit): Generator<void, Shot, void> {
  const root = new THREE.Group();
  const bed = yield* ground(k, root, 10, 16, 11, 0xc87a7a, 2, 0.3);
  const g0 = bed.heightAt(0, 0);
  const vine = (x: number, z: number, s: number, ry: number, bend: number, side: number) => {
    const r = new RigInstance(buildRigGeo(roseVineRig(), 'rose_vine'), { material: k.mat });
    r.root.scale.setScalar(s);
    r.nodes['stem2']?.rotation.set(bend, 0, side * 0.16);
    r.nodes['stem3']?.rotation.set(bend * 1.3, 0, side * 0.22);
    r.nodes['bloom']?.rotation.set(bend * 1.1, 0, 0);
    place(r.root, root, [x, bed.heightAt(x, z) - 0.03, z], ry);
    return r;
  };
  // the great rose behind him, arching forward over his right shoulder
  vine(-0.32, -0.42, 1.55, 0.25, 0.32, -1);
  yield;
  const h = k.hero(true);
  if (h) {
    const { rig, pose } = h;
    root.add(rig.root);
    pose.rot('torso', -0.02, -0.12, 0).rot('head', 0.04, 0.32, 0.02);
    // the iron held upright by his cheek
    pose.aim('arm_r', [-0.35, -0.75, 0.4]).aim('fore_r', [-0.05, 0.95, 0.3]);
    // the free hand reaching back to the stem
    pose.aim('arm_l', [0.45, -0.6, -0.6]).aim('fore_l', [0.3, -0.2, -0.9]);
    pose.aim('thigh_l', [0.12, -1, 0.1]).aim('shin_l', [0.05, -1, -0.04]).aim('thigh_r', [-0.16, -1, -0.04]).aim('shin_r', [-0.07, -1, 0]);
    rig.root.position.set(0.12, g0 - lowestY(rig.root), 0.1);
    // the corona of the Lovers' sun behind his head
    const top = pose.at('head', [0, 0.2, 0]);
    place(k.mesh(TP.coronaHalo(5), 1.5, k.glowMat(0.6)), root, [top.x - 0.25, top.y + 0.35, top.z - 0.7]);
  }
  yield;
  // young vines breaking the sand at his boots, a second rose leaning in from the other side
  vine(0.85, -0.2, 1.0, 2.6, -0.28, 1);
  vine(-0.75, 0.55, 0.42, 0.9, 0.2, 1);
  vine(0.5, 0.75, 0.34, 3.6, -0.3, -1);
  place(k.mesh('skull_cow', 0.3), root, [-1.0, bed.heightAt(-1.0, 1.2) - 0.03, 1.2], 0.6);
  // close and low: the bloom bows over his shoulder into the dusk sun, thorns at the lens
  const c = cam([0, 1.4, 0.1], 0.16, -0.22, 3.0, 42, 0.06);
  framing(k, root, c, 66 / 88, [{ src: () => vine(0, 0, 0.4, 2.2, 0.5, 1).root, u: -1.0, v: -1, d: 0.9, ground: true }], bed.heightAt);
  return {
    root,
    cam: c,
    sky: { zenith: 0x14103a, mid: 0x4a3070, horizon: 0xffa070, ground: 0x6a4a50, sunDir: [-0.2, 0.26, -1], sunColor: 0xffc8a0, sunSize: 0.05, sunGlow: 0.4, sunGain: 1.1, clouds: 0.28, cloudLit: 0xffb0a0, cloudShade: 0x6a2a4a, cloudScale: 1.2, seed: 11, gain: 0.82 },
    key: { dir: [-0.55, 0.6, 0.8], color: 0xffd8c0, intensity: 2.6, center: [0, 1.1, 0], radius: 3.4 },
    hemi: { sky: 0x7a6aa8, ground: 0x4a2a30, intensity: 0.6 },
    rim: { dir: [0.3, 0.4, -1], color: 0xff9a7a, intensity: 3.6 },
    kicker: { dir: [-0.85, 0.15, -0.5], color: 0x9a8aff, intensity: 1.1 },
    lamps: [{ pos: [-0.6, 1.9, 0.6], color: 0xff6a7a, intensity: 3.2, distance: 3 }],
    grade: { sat: 1.14, contrast: 1.2, shadowTint: 0xb4b8ff, highTint: 0xfff0e0, vignette: 0.6 },
    cine: cine({ teal: 0.4, rays: { strength: 1.2 } }),
  };
}

/** every tarot card with a diorama: the bar's skills and ultimate, and the plain moves (the hideout book's Moves page looks moves up here by key) */
export const TAROT: TarotDef[] = [
  { key: 'Q', num: 'XII', title: 'THE HANGED MAN', fx: 'rope', burst: [0xffd36b, 0xfff3d6, 0xc9a66b, 0x8a6a3a], scene: hangedMan },
  { key: 'E', num: 'I', title: 'THE MAGICIAN', fx: 'venom', burst: [0x9dff3a, 0xd8ff9a, 0xfff3d6, 0x3a8a1a], scene: magician },
  { key: 'C', num: 'XVI', title: 'THE TOWER', fx: 'storm', burst: [0xffffff, 0xbfe0ff, 0xffb040, 0x2a2030], scene: tower },
  { key: 'G', num: 'XIX', title: 'THE SUN', fx: 'sun', burst: [0xffe08a, 0xffc63c, 0xfff6d0, 0x7a5530], scene: sun },
  { key: 'F', num: 'VIII', title: 'STRENGTH', fx: 'kick', burst: [0xf6dcac, 0xe9c48c, 0xffd36b, 0xfff3d6], scene: strength },
  // X: GUNS N' ROSES: Sundown and the thorned rose, back to back
  { key: 'X', num: 'VI', title: 'THE LOVERS', fx: 'kick', burst: [0xc8243a, 0xe8586a, 0x3f6f2a, 0xfff3d6], scene: lovers },
  { key: 'Z', num: 'XIII', title: 'DEATH', fx: 'death', burst: [0x9dff3a, 0xfff3d6, 0x1a1418, 0xd8ccb0], scene: death },
  { key: 'neck_slicer', num: '0', title: 'THE NECK SLICER', fx: 'kick', burst: [0xfff6d0, 0xffd36b, 0xe9c48c, 0xd8ccb0], scene: (k) => neckSlicerShot(k) },
];

const byKey = (k: string) => TAROT.find((d) => d.key === k)!;
/** the HUD ability bar: the four active skills (Magician, Tower, Sun, Lovers), then the big Death ultimate (Stairway to Serket, player/Ultimate ULT_CARD) */
export const TAROT_BAR: TarotDef[] = ['E', 'C', 'G', 'X', 'Z'].map(byKey);
/** plain moves (grapple XII, the claw VIII, the Neck Slicer): their cards live on the hideout skills book's Moves page */
export const TAROT_MOVES: TarotDef[] = ['Q', 'F', 'neck_slicer'].map(byKey);
