// The set kit for the trail rites (run/RiteEvents): a custom stage set (cine/Stage `set`) that builds
// real sculpted props and rigged figures in the stage frame, animates them on real time while the
// world is paused, hands the stage its speakers (their heads, voices and talk) and disposes itself
// when the scene is gone.
//   RiteSet.prop(key, r, f)        a static model from the registry on the sand (cached geometry)
//   RiteSet.fig(spec, r, f)        a rigged figure (voxel, shadow or petrified stone material) with a
//                                  base pose, gesture blends, breathing, a head that follows the hunter
//   RiteSet.speak(fig, voice)      makes it a speaker (line `who` = its index)
//   RiteSet.every(sec, fn)         a particle emitter or any timed beat
// Stage coordinates: [metres to the right, metres toward the hunter]; yaw 0 faces the hunter.
import * as THREE from 'three';
import type { StageSetKit, StageSetLive, StageSpeaker, ChoiceStage } from '../cine/Stage';
import { buildRigGeo, RigInstance, type RigSpec } from '../../engine/voxel/Rig';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { makeVoxelMaterial, type VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { VoxelModel, VF } from '../../engine/voxel/VoxelModel';
import { modelEntry } from '../models/lookup';
import { shadowHumanRig, shadowMaterial, type ShadowKind, type Pose } from '../models/shadowHuman';
import { hash3, noise, mix, mulRGB } from '../models/enemies/real/sculpt';
import type { VoiceId } from '../audio/Voice';
import { PUFF } from '../cine/CineKit';

type Phase = ChoiceStage['phase'];
const _v = new THREE.Vector3();
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ geometry (built once, never disposed)
const GEO = new Map<string, { geo: THREE.BufferGeometry; size: THREE.Vector3 }>();
export function staticGeo(key: string, pivot: 'bottom' | 'center' | 'origin' = 'bottom') {
  const ck = key + ':' + pivot;
  const hit = GEO.get(ck);
  if (hit) return hit;
  const e = modelEntry(key)?.() as { model?: VoxelModel; voxelSize?: number } | undefined;
  if (!e?.model) return null;
  const geo = buildVoxelGeometry(e.model, { voxelSize: e.voxelSize!, pivot: pivot === 'origin' ? [0, 0, 0] : pivot });
  geo.computeBoundingBox();
  const r = { geo, size: geo.boundingBox!.getSize(new THREE.Vector3()) };
  GEO.set(ck, r);
  return r;
}

// ------------------------------------------------------------------ petrified rigs (Medusa's garden)
const STONE = new Map<string, RigSpec>();
/** a stone copy of a rig: every voxel weathered marble-grey by its old brightness, lichen on the tops, rain streaks */
export function petrify(spec: RigSpec, seed = 0): RigSpec {
  const hit = STONE.get(spec.name + seed);
  if (hit) return hit;
  const parts = spec.parts.map((p) => {
    const m = new VoxelModel(p.model.name + '_stone');
    p.model.forEach((x, y, z, c) => {
      const lum = (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
      const n = noise.n3(x * 0.12 + seed, y * 0.12, z * 0.12);
      let col = mix(0x7a766e, 0xcac2b2, clamp(0.35 + lum * 0.55 + n * 0.18, 0, 1));
      if (hash3(x, z, seed) > 0.93) col = mulRGB(col, 0.84); // rain streaks run down in columns
      if (!p.model.has(x, y + 1, z) && noise.n3(x * 0.3, y * 0.3 + seed, z * 0.3) > 0.3) col = mix(col, 0x8a9a52, 0.55); // lichen
      m.set(x, y, z, col, VF.SOLID);
    });
    return { ...p, model: m };
  });
  const out: RigSpec = { ...spec, name: spec.name + '_stone' + seed, parts };
  STONE.set(spec.name + seed, out);
  return out;
}

// ------------------------------------------------------------------ a rigged figure
export interface FigOpts {
  yaw?: number;
  scale?: number;
  /** extra ground offset (m) */
  y?: number;
  mat?: 'voxel' | 'shadow' | 'stone';
  pose?: Pose;
  /** the head turns toward the hunter (0..1) */
  look?: number;
  /** breathing amount (0 for statues) */
  breathe?: number;
}
export class Fig {
  rig: RigInstance;
  root = new THREE.Group();
  rest = new Map<string, THREE.Euler>();
  pose: Pose;
  gesture: Pose | null = null;
  gW = 0;
  gWant = 0;
  talkT = 0;
  t = Math.random() * 10;
  height: number;
  /** per-frame extra animation (after the pose; add to rotations) */
  anim: ((f: Fig, t: number, rdt: number) => void) | null = null;
  private lookW: number;
  private breathe: number;
  private headY = 0;
  constructor(private set: RiteSet, spec: RigSpec, mat: THREE.Material, at: THREE.Vector3, yaw: number, o: FigOpts) {
    this.rig = new RigInstance(buildRigGeo(spec, spec.name + ':rite'), { material: mat as VoxelMaterial, castShadow: true });
    for (const p of this.rig.geo.parts) this.rest.set(p.name, p.rest.clone());
    this.rig.root.scale.setScalar(o.scale ?? 1);
    this.root.add(this.rig.root);
    this.root.position.copy(at);
    this.root.position.y += o.y ?? 0;
    this.root.rotation.y = yaw;
    this.pose = o.pose ?? {};
    this.lookW = o.look ?? 1;
    this.breathe = o.breathe ?? 1;
    this.height = ((spec.meta?.height as number) ?? 1.7) * (o.scale ?? 1);
    set.root.add(this.root);
    this.update(0);
  }
  node(n: string) {
    return this.rig.nodes[n] as THREE.Object3D | undefined;
  }
  /** blend a gesture in (w 1) or out (w 0) */
  gest(p: Pose | null, w = 1) {
    if (p) this.gesture = p;
    this.gWant = w;
  }
  /** add rotation to a joint on top of the pose (call from anim) */
  rot(n: string, x: number, y = 0, z = 0) {
    const o = this.rig.nodes[n];
    if (o) o.rotation.set(o.rotation.x + x, o.rotation.y + y, o.rotation.z + z);
  }
  /** world position of the head (or the top of the figure) */
  head(out: THREE.Vector3, lift = 0.05) {
    const h = this.rig.nodes['head'];
    if (h) h.getWorldPosition(out);
    else out.copy(this.root.position).add(_v.set(0, this.height * 0.88, 0));
    return out.add(_v.set(0, lift, 0));
  }
  update(rdt: number) {
    const t = (this.t += rdt);
    this.talkT = Math.max(0, this.talkT - rdt);
    this.gW += (this.gWant - this.gW) * Math.min(1, rdt * 4);
    const nodes = this.rig.nodes;
    // pose (+ gesture) over the rest pose
    for (const [n, node] of Object.entries(nodes)) {
      const r = this.rest.get(n);
      const a = this.pose[n], g = this.gesture?.[n];
      node.rotation.set((r?.x ?? 0) + (a?.[0] ?? 0) + (g?.[0] ?? 0) * this.gW, (r?.y ?? 0) + (a?.[1] ?? 0) + (g?.[1] ?? 0) * this.gW, (r?.z ?? 0) + (a?.[2] ?? 0) + (g?.[2] ?? 0) * this.gW);
    }
    // breathing, a head that follows the hunter, nods while talking
    const b = this.breathe;
    if (b > 0) {
      this.rot('torso', Math.sin(t * 1.3) * 0.022 * b);
      this.rot('arm_l', 0, 0, Math.sin(t * 1.3) * 0.015 * b);
      this.rot('arm_r', 0, 0, -Math.sin(t * 1.3) * 0.015 * b);
    }
    if (this.lookW > 0 && nodes['head']) {
      const hp = this.set.k.hunter;
      const p = this.root.position, yaw = this.root.rotation.y;
      const dx = hp.x - p.x, dz = hp.z - p.z;
      const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const want = clamp(Math.atan2(lx, Math.max(0.3, lz)), -0.9, 0.9) * this.lookW;
      this.headY += (want - this.headY) * Math.min(1, rdt * 3);
      this.rot('head', 0, this.headY * 0.7, 0);
    }
    if (this.talkT > 0) {
      const k = Math.min(1, this.talkT * 2);
      this.rot('head', Math.sin(t * 7.3) * 0.05 * k, 0, Math.sin(t * 3.1) * 0.03 * k);
      if (nodes['jaw']) this.rot('jaw', Math.abs(Math.sin(t * 12)) * 0.22 * k);
      this.rot('fore_r', -Math.abs(Math.sin(t * 2.2)) * 0.25 * k);
    }
    this.anim?.(this, t, rdt);
  }
  dispose() {
    this.root.removeFromParent();
  }
}

// ------------------------------------------------------------------ the set
export class RiteSet implements StageSetLive {
  root = new THREE.Group();
  figs: Fig[] = [];
  speakers: StageSpeaker[] = [];
  mat: VoxelMaterial;
  t = 0;
  phase: Phase = 'intro';
  picked = -1;
  private shMat: THREE.Material | null = null;
  private ticks: ((rdt: number, t: number) => void)[] = [];
  private gone = false;
  constructor(public k: StageSetKit) {
    this.mat = makeVoxelMaterial({ fog: true });
    k.ctx.scene.add(this.root);
  }
  get shadow() {
    return (this.shMat ??= shadowMaterial() as unknown as THREE.Material);
  }
  get particles() {
    return this.k.kit?.particles ?? null;
  }
  /** stage coordinates -> world on the ground */
  at(r: number, f: number, out = new THREE.Vector3()) {
    return this.k.at(r, f, out);
  }
  /** a static model standing on the sand */
  prop(key: string, r: number, f: number, o: { yaw?: number; scale?: number; size?: number; y?: number; tilt?: [number, number]; pivot?: 'bottom' | 'center' | 'origin' } = {}) {
    const g = staticGeo(key, o.pivot ?? 'bottom');
    if (!g) return null;
    const mesh = new THREE.Mesh(g.geo, this.mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.at(r, f, mesh.position);
    mesh.position.y += (o.y ?? 0) - 0.03;
    mesh.rotation.set(o.tilt?.[0] ?? 0, this.k.faceH + (o.yaw ?? 0), o.tilt?.[1] ?? 0, 'YXZ');
    const sc = o.size ? o.size / Math.max(g.size.x, g.size.y, g.size.z, 1e-3) : (o.scale ?? 1);
    mesh.scale.setScalar(sc);
    this.root.add(mesh);
    return mesh;
  }
  /** a static model held in a socket (or parented under any object) */
  hold(parent: THREE.Object3D | undefined, key: string, o: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: number; pivot?: 'bottom' | 'center' | 'origin' } = {}) {
    const g = staticGeo(key, o.pivot ?? 'origin');
    if (!g || !parent) return null;
    const mesh = new THREE.Mesh(g.geo, this.mat);
    mesh.castShadow = true;
    if (o.pos) mesh.position.set(...o.pos);
    if (o.rot) mesh.rotation.set(...o.rot);
    mesh.scale.setScalar(o.scale ?? 1);
    parent.add(mesh);
    return mesh;
  }
  /** a rigged figure (a registry key or a spec) */
  fig(spec: RigSpec | string, r: number, f: number, o: FigOpts = {}) {
    const s = typeof spec === 'string' ? (modelEntry(spec)?.() as RigSpec | undefined) : spec;
    if (!s?.parts) return null;
    const mat = o.mat === 'shadow' ? this.shadow : this.mat;
    const fig = new Fig(this, o.mat === 'stone' ? petrify(s, Math.round(r * 7 + f * 3)) : s, mat, this.at(r, f), this.k.faceH + (o.yaw ?? 0), { ...o, breathe: o.mat === 'stone' ? 0 : o.breathe, look: o.mat === 'stone' ? 0 : o.look });
    this.figs.push(fig);
    return fig;
  }
  /** a shadow human (every human is a black, featureless figure) */
  shadowFig(kind: ShadowKind, r: number, f: number, o: FigOpts & { height?: number } = {}) {
    return this.fig(shadowHumanRig(kind, o.height ? { height: o.height } : {}), r, f, { mat: 'shadow', ...o });
  }
  /** make a figure a speaker; returns its `who` index offset (add the stage's actor count, 0 here) */
  speak(fig: Fig | null, voice: VoiceId, o: { near?: number; lift?: number; head?: () => THREE.Vector3 } = {}) {
    const i = this.speakers.length;
    this.speakers.push({
      head: (out) => (o.head ? out.copy(o.head()) : fig ? fig.head(out, o.lift ?? 0.05) : out.copy(this.k.anchor).add(_v.set(0, 1.6, 0))),
      voice,
      near: o.near,
      talk: (sec) => {
        if (fig) fig.talkT = sec;
      },
    });
    return i;
  }
  /** run fn every `sec` seconds of real time (the first after one interval) */
  every(sec: number, fn: (t: number) => void) {
    let acc = 0;
    this.ticks.push((rdt, t) => {
      acc += rdt;
      while (acc >= sec) {
        acc -= sec;
        fn(t);
      }
    });
  }
  /** run fn every frame */
  tick(fn: (rdt: number, t: number) => void) {
    this.ticks.push(fn);
  }
  /** once, the moment an option is picked (i is its index) */
  onPick(fn: (i: number) => void) {
    let done = false;
    this.ticks.push(() => {
      if (!done && this.picked >= 0) {
        done = true;
        fn(this.picked);
      }
    });
  }
  // ---- particles that read as real: soft smoke, embers, motes
  smoke(p: THREE.Vector3, n = 1, col = [0x9a9088, 0x7a726a], size = 0.4) {
    this.particles?.emit({ pos: p, count: n, vel: { x: 0.1, y: 0.55, z: 0.05 }, spread: 0.1, life: [2.2, 3.6], size: [size * 0.3, size * 1.6], sprite: PUFF, color: col, alpha: 0.32, drag: 0.6, rot: 6, rotSpeed: 0.4, jitter: 0.05 });
  }
  embers(p: THREE.Vector3, n = 2, up = 1.4) {
    this.particles?.emit({ pos: p, count: n, vel: { x: 0, y: up, z: 0 }, spread: 0.35, life: [0.6, 1.4], size: [0.035, 0.008], sprite: ['spark', 'dot3'], additive: true, color: [0xffd070, 0xff8a30, 0xff5a20], gravity: -0.4, drag: 0.8, jitter: 0.06 });
  }
  flame(p: THREE.Vector3, r = 0.12) {
    this.particles?.emit({ pos: p, count: 2, vel: { x: 0, y: 1.1, z: 0 }, spread: r, life: [0.25, 0.5], size: [r * 1.2, r * 0.2], sprite: ['glow16', 'glow8'], additive: true, color: [0xffb040, 0xff7020, 0xffe090], drag: 1.5, jitter: r * 0.3 });
  }
  motes(p: THREE.Vector3, n: number, col: number | number[], spread = 1.5, additive = true) {
    this.particles?.emit({ pos: p, count: n, vel: { x: 0, y: 0.25, z: 0 }, spread, life: [1.6, 3], size: [0.03, 0.01], sprite: ['dot3', 'star4'], additive, color: col, gravity: -0.05, drag: 0.4, jitter: spread * 0.6 });
  }
  update(rdt: number, phase: Phase, picked: number) {
    if (this.gone) return;
    this.t += rdt;
    this.phase = phase;
    this.picked = picked;
    for (const f of this.figs) f.update(rdt);
    for (const fn of this.ticks) fn(rdt, this.t);
  }
  dispose() {
    if (this.gone) return;
    this.gone = true;
    for (const f of this.figs) f.dispose();
    this.figs = [];
    this.root.removeFromParent();
    this.mat.dispose();
    this.shMat?.dispose();
  }
}
