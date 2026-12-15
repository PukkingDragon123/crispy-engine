// Ragdolls for the instanced horde: a light position-based (PBD) multi-body ragdoll built over a
// rig's own parts. Every structural part (pelvis, torso, head, upper and lower limbs, tail and spine
// segments, wings, claws) becomes a rigid body (its voxel box: centre of mass, mass from volume, a
// scalar inertia); the rest (eyes, jaw, hat, gear) ride welded to the nearest body. Joints pin each
// child's pivot to its parent, angle limits (per joint kind, measured from the rig's rest pose) keep
// elbows and knees anatomical, and the corners of every box collide with the terrain, so bodies roll,
// slide and settle. A short "active" phase holds the death pose with a fading muscle drive before the
// body goes limp. Settled (or old) ragdolls freeze to static matrices, lie a while, then sink and fade.
//
// Pooled (no allocation after warm-up), capped (MAX_ACTIVE simulate, MAX_ALL drawn) and drawn as
// whole rigs through RigBatch.pushWorld (one draw per rig and LOD, the shadow LOD included).
import * as THREE from 'three';
import type { RigGeo } from '../../engine/voxel/Rig';

/** ragdolls simulating at once; a new one freezes the oldest */
export const MAX_ACTIVE = 24;
/** ragdolls lying around (active + frozen); beyond this the oldest are hurried into the sand */
const MAX_ALL = 64;
/** bodies per ragdoll (the biggest structural parts; the rest weld) */
const MAX_BODIES = 22;
const G = 20;

/** parts that become rigid bodies */
const STRUCT = /^(pelvis|hips|root|body|torso|chest|spine|abdomen|thorax|belly|waist|neck|head|arm|fore|upper|hand|thigh|shin|calf|leg|tib|paw|foot|tail|seg|wing|pincer|chela|claw|stinger|board|coat|cape|rattle)/;
/** parts that always ride welded (face and small gear) */
const WELD = /^(eye|brow|jaw|lid|pupil|tongue|teeth|tooth|mouth|lip|nose|beard|whisker|iris|fang|mandible|antenna|ear|hat|horn|crown|gun|weapon|shield|bow|fuse)/;

/** rotation-vector box limits relative to the rest pose [xmin, xmax, ymin, ymax, zmin, zmax] */
function limitsFor(name: string): number[] {
  if (/^head/.test(name)) return [-0.8, 0.8, -0.9, 0.9, -0.5, 0.5];
  if (/^neck/.test(name)) return [-0.6, 0.6, -0.6, 0.6, -0.5, 0.5];
  if (/^(torso|chest|spine|abdomen|thorax|belly|waist)/.test(name)) return [-0.6, 0.6, -0.5, 0.5, -0.4, 0.4];
  // elbow: the hand folds forward (negative x); knee: the foot folds back (positive x)
  if (/^fore/.test(name)) return [-2.5, 0.3, -0.3, 0.3, -0.35, 0.35];
  if (/^(shin|calf)_?[lr]?$/.test(name)) return [-0.3, 2.5, -0.3, 0.3, -0.3, 0.3];
  if (/^thigh/.test(name)) return [-2.0, 0.6, -0.6, 0.6, -0.9, 0.9];
  if (/^arm/.test(name)) return [-2.2, 1.0, -1.0, 1.0, -1.4, 1.4];
  if (/^(tail|seg|rattle|stinger)/.test(name)) return [-0.45, 0.45, -0.45, 0.45, -0.45, 0.45];
  if (/^(leg|paw|foot|tib|shin_|hand)/.test(name)) return [-1.1, 1.1, -0.8, 0.8, -1.1, 1.1];
  if (/^wing/.test(name)) return [-1.4, 1.4, -1.0, 1.0, -1.4, 1.4];
  if (/^(pincer|chela|claw)/.test(name)) return [-0.6, 0.6, -0.6, 0.6, -0.6, 0.6];
  if (/^(coat|cape)/.test(name)) return [-0.5, 1.2, -0.3, 0.3, -0.5, 0.5];
  return [-0.8, 0.8, -0.8, 0.8, -0.8, 0.8];
}

/** per rig: which parts simulate, their boxes, masses, rest rotations and limits */
interface Plan {
  n: number;
  parent: Int16Array;
  sim: Uint8Array;
  /** box centre in the part frame (m, unscaled) */
  com: Float32Array;
  /** box half extents, a little shrunk (m, unscaled) */
  half: Float32Array;
  mass: Float32Array;
  restQ: THREE.Quaternion[];
  lim: Float32Array;
  /** a typical body size (m): the sleep test and the impulse lever */
  size: number;
}
const plans = new WeakMap<RigGeo, Plan>();

function planFor(geo: RigGeo): Plan {
  let p = plans.get(geo);
  if (p) return p;
  const n = geo.parts.length;
  const com = new Float32Array(n * 3), half = new Float32Array(n * 3), mass = new Float32Array(n), lim = new Float32Array(n * 6);
  const parent = new Int16Array(n), sim = new Uint8Array(n);
  const restQ: THREE.Quaternion[] = [];
  let big = 0;
  const cand: number[] = [];
  geo.parts.forEach((pt, i) => {
    parent[i] = pt.parent;
    restQ.push(new THREE.Quaternion().setFromEuler(pt.rest));
    const g = pt.geo;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox!;
    const ok = Number.isFinite(bb.min.x) && bb.max.x >= bb.min.x;
    const cx = ok ? (bb.min.x + bb.max.x) / 2 : 0, cy = ok ? (bb.min.y + bb.max.y) / 2 : 0, cz = ok ? (bb.min.z + bb.max.z) / 2 : 0;
    const hx = ok ? Math.max(0.015, (bb.max.x - bb.min.x) * 0.5) : 0.03, hy = ok ? Math.max(0.015, (bb.max.y - bb.min.y) * 0.5) : 0.03, hz = ok ? Math.max(0.015, (bb.max.z - bb.min.z) * 0.5) : 0.03;
    com[i * 3] = cx;
    com[i * 3 + 1] = cy;
    com[i * 3 + 2] = cz;
    half[i * 3] = hx * 0.82;
    half[i * 3 + 1] = hy * 0.82;
    half[i * 3 + 2] = hz * 0.82;
    // voxel bodies are not solid boxes: a fill factor keeps thin limbs light against the trunk
    mass[i] = hx * hy * hz * 8 * 0.55;
    big = Math.max(big, hx, hy, hz);
    lim.set(limitsFor(pt.name), i * 6);
    if (pt.parent < 0) sim[i] = 1;
    else if (STRUCT.test(pt.name) && !WELD.test(pt.name)) cand.push(i);
  });
  // the biggest structural parts simulate; the rest weld
  cand.sort((a, b) => mass[b] - mass[a]);
  let roots = 0;
  for (let i = 0; i < n; i++) roots += sim[i];
  for (const i of cand.slice(0, Math.max(0, MAX_BODIES - roots - 1))) sim[i] = 1;
  p = { n, parent, sim, com, half, mass, restQ, lim, size: Math.max(0.1, big) };
  plans.set(geo, p);
  return p;
}

class Body {
  part = 0;
  parent = -1;
  x = new THREE.Vector3();
  q = new THREE.Quaternion();
  v = new THREE.Vector3();
  w = new THREE.Vector3();
  px = new THREE.Vector3();
  pq = new THREE.Quaternion();
  invM = 1;
  invI = 1;
  /** the joint: where this body's pivot sits in the parent body's frame, from the parent's COM (m) */
  anchor = new THREE.Vector3();
  /** this body's pivot from its own COM, body frame (m) */
  pivot = new THREE.Vector3();
  half = new THREE.Vector3();
  /** rest rotation parent body → this body, the death pose's offset from it (rotation vector) */
  restRel = new THREE.Quaternion();
  drive = new THREE.Vector3();
  lim: number[] = [0, 0, 0, 0, 0, 0];
  gy = 0;
  contact = false;
}

/** a holder the gore caps and jets ride on (the part's pivot frame) */
export interface RagView {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  life: number;
}

export interface RagSpawn {
  geo: RigGeo;
  /** world matrices of every part (uniform scale), the pose to start from */
  W: THREE.Matrix4[];
  /** parts to include (1) — null: every part not hidden */
  mask: Uint8Array | null;
  hidden: Uint8Array | null;
  scale: number;
  tint: THREE.Color;
  /** linear velocity for every body */
  vel: { x: number; y: number; z: number };
  /** seconds it lies still after settling */
  linger: number;
  /** muscle drive holding the death pose at first (0 limp .. 1 stiff) and how long it lasts (s) */
  drive?: number;
  driveT?: number;
  /** whatever owns the drawing (the enemy's RigBatch) */
  owner: unknown;
}

export class Ragdoll {
  owner: unknown = null;
  geo!: RigGeo;
  plan!: Plan;
  bodies: Body[] = [];
  nb = 0;
  scale = 1;
  tint = new THREE.Color();
  /** per part: drawn (1) */
  draw = new Uint8Array(0);
  /** per part: the body that carries it (-1: not drawn) */
  carrier = new Int16Array(0);
  /** per part: welded local matrix relative to its carrier's frame */
  weld: THREE.Matrix4[] = [];
  /** world matrices to draw */
  mats: THREE.Matrix4[] = [];
  t = 0;
  life = 0;
  linger = 6;
  frozen = false;
  sleepT = 0;
  driveK = 0;
  driveT = 0.4;
  /** slope of the ground under it (dy/dx, dy/dz), resampled every frame */
  gx = 0;
  gz = 0;
  views = new Map<number, RagView>();
  /** hard landing this frame (m/s), for dust and thuds */
  impact = 0;
  /** world-space centre (root body) */
  get center() {
    return this.bodies[0].x;
  }
  /** parts' world matrix: rebuild from bodies (the frozen ones keep theirs) */
  private compose() {
    const n = this.plan.n, s = this.scale;
    const one = _s.set(s, s, s);
    for (let i = 0; i < this.nb; i++) {
      const b = this.bodies[i];
      _v.copy(b.pivot).applyQuaternion(b.q).add(b.x);
      this.mats[b.part].compose(_v, b.q, one);
    }
    for (let k = 0; k < n; k++) {
      const c = this.carrier[k];
      if (c < 0) continue;
      const cp = this.bodies[c].part;
      if (cp === k) continue;
      this.mats[k].multiplyMatrices(this.mats[cp], this.weld[k]);
    }
  }
  /** a gore holder riding part `k` (made on first ask, kept up to date while it lies) */
  view(k: number): RagView | null {
    if (k < 0 || k >= this.carrier.length || this.carrier[k] < 0) return null;
    let v = this.views.get(k);
    if (!v) {
      v = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: this.scale, life: Math.max(0.01, this.life) };
      this.views.set(k, v);
      this.mats[k].decompose(v.pos, v.quat, _s);
    }
    return v;
  }
  syncViews() {
    for (const [k, v] of this.views) {
      this.mats[k].decompose(v.pos, v.quat, _s);
      v.scale = this.scale;
      v.life = this.life;
    }
  }

  init(o: RagSpawn) {
    const geo = o.geo, plan = planFor(geo), n = plan.n;
    this.owner = o.owner;
    this.geo = geo;
    this.plan = plan;
    this.scale = o.scale;
    this.tint.copy(o.tint);
    this.t = 0;
    this.frozen = false;
    this.sleepT = 0;
    this.impact = 0;
    this.linger = o.linger;
    this.life = 1e9;
    this.driveK = o.drive ?? 0;
    this.driveT = o.driveT ?? 0.45;
    this.views.clear();
    if (this.draw.length < n) {
      this.draw = new Uint8Array(n);
      this.carrier = new Int16Array(n);
    }
    while (this.weld.length < n) this.weld.push(new THREE.Matrix4());
    while (this.mats.length < n) this.mats.push(new THREE.Matrix4());
    const inc = (k: number) => (o.mask ? o.mask[k] === 1 : true) && !(o.hidden && o.hidden[k]);
    // the root of an included subtree simulates even when it would weld (a severed hand, an ear)
    let nb = 0;
    const bodyOf = _bodyOf.length < n ? (_bodyOf = new Int16Array(n * 2)) : _bodyOf;
    for (let k = 0; k < n; k++) {
      bodyOf[k] = -1;
      this.draw[k] = inc(k) ? 1 : 0;
      this.carrier[k] = -1;
    }
    for (let k = 0; k < n; k++) {
      if (!this.draw[k]) continue;
      const pk = plan.parent[k];
      const subRoot = pk < 0 || !this.draw[pk];
      if ((plan.sim[k] || subRoot) && nb < MAX_BODIES + 2) {
        while (this.bodies.length <= nb) this.bodies.push(new Body());
        const b = this.bodies[nb];
        b.part = k;
        bodyOf[k] = nb;
        nb++;
      }
    }
    this.nb = nb;
    if (!nb) return false;
    // carriers: a welded part rides its nearest included ancestor body (parents come first in rig order)
    for (let k = 0; k < n; k++) {
      if (!this.draw[k]) continue;
      if (bodyOf[k] >= 0) this.carrier[k] = bodyOf[k];
      else {
        const pk = plan.parent[k];
        this.carrier[k] = pk >= 0 && this.draw[pk] ? this.carrier[pk] : -1;
        if (this.carrier[k] < 0) {
          this.draw[k] = 0;
          continue;
        }
        const cp = this.bodies[this.carrier[k]].part;
        this.weld[k].copy(o.W[cp]).invert().multiply(o.W[k]);
      }
    }
    // bodies from the pose
    const s = this.scale;
    let mSum = 0;
    for (let i = 0; i < nb; i++) mSum += plan.mass[this.bodies[i].part] * s * s * s;
    for (let i = 0; i < nb; i++) {
      const b = this.bodies[i], k = b.part;
      o.W[k].decompose(_p, b.q, _s);
      b.q.normalize();
      b.pivot.set(-plan.com[k * 3] * s, -plan.com[k * 3 + 1] * s, -plan.com[k * 3 + 2] * s);
      b.x.copy(b.pivot).negate().applyQuaternion(b.q).add(_p);
      b.half.set(plan.half[k * 3] * s, plan.half[k * 3 + 1] * s, plan.half[k * 3 + 2] * s);
      const m = Math.max(plan.mass[k] * s * s * s, mSum * 0.02) / Math.max(1e-6, mSum);
      b.invM = 1 / m;
      const hx = b.half.x, hy = b.half.y, hz = b.half.z;
      // a scalar inertia from the box (a little heavier than a solid box: steadier joints)
      b.invI = 1 / Math.max(1e-6, (m * (hx * hx + hy * hy + hz * hz) * 4) / 12 * 1.6);
      b.v.set(o.vel.x, o.vel.y, o.vel.z);
      b.w.set(0, 0, 0);
      b.px.copy(b.x);
      b.pq.copy(b.q);
      b.contact = false;
      const l = plan.lim;
      for (let j = 0; j < 6; j++) b.lim[j] = l[k * 6 + j];
      // the parent body: the nearest included ancestor that simulates
      let a = plan.parent[k];
      while (a >= 0 && (bodyOf[a] < 0 || !this.draw[a])) a = this.draw[a] ? plan.parent[a] : -1;
      b.parent = a >= 0 ? bodyOf[a] : -1;
    }
    for (let i = 0; i < nb; i++) {
      const b = this.bodies[i];
      if (b.parent < 0) continue;
      const pb = this.bodies[b.parent];
      // the joint as it is now: no error to start with
      _p.copy(b.pivot).applyQuaternion(b.q).add(b.x);
      b.anchor.copy(_p).sub(pb.x).applyQuaternion(_qi.copy(pb.q).invert());
      // rest rotation of the chain parent body → this body (welded parts in between included)
      b.restRel.copy(plan.restQ[b.part]);
      let k = plan.parent[b.part];
      while (k >= 0 && k !== pb.part) {
        b.restRel.premultiply(plan.restQ[k]);
        k = plan.parent[k];
      }
      // the death pose relative to rest (what the muscle drive holds for a moment)
      _qa.copy(pb.q).invert().multiply(b.q);
      _qb.copy(b.restRel).invert().multiply(_qa);
      logQ(_qb, b.drive);
      clampLim(b.drive, b.lim);
    }
    this.sampleGround();
    this.compose();
    return true;
  }

  /** a push on the body nearest `at` (its neighbours follow through the joints), plus a share for all */
  impulse(at: THREE.Vector3, dir: THREE.Vector3, mag: number, share = 0.3) {
    let best = 0, bd = 1e9;
    for (let i = 0; i < this.nb; i++) {
      const d = this.bodies[i].x.distanceToSquared(at);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    for (let i = 0; i < this.nb; i++) {
      const b = this.bodies[i];
      const k = i === best ? 1 : b.parent === best || this.bodies[best].parent === i ? 0.55 : share;
      b.v.addScaledVector(dir, mag * k);
    }
    // a twist from the lever: r × dir on the struck body
    const b = this.bodies[best];
    _v.subVectors(at, b.x).cross(dir).multiplyScalar(mag * 2.2 / Math.max(0.15, this.plan.size * this.scale));
    b.w.add(_v);
  }

  /** a blast: every body thrown out from the centre and up, falling off with distance */
  /**
   * Keep the camera clear: within `near` metres of it, the part of every body's velocity that
   * heads at the lens is turned back (a limb or a launched body flies past, never into the view).
   */
  steerFrom(cam: THREE.Vector3, near: number) {
    for (let i = 0; i < this.nb; i++) {
      const b = this.bodies[i];
      const nx = cam.x - b.x.x, nz = cam.z - b.x.z;
      const d = Math.hypot(nx, nz);
      if (d > near || d < 1e-3) continue;
      const ux = nx / d, uz = nz / d;
      const dot = b.v.x * ux + b.v.z * uz;
      if (dot > 0) {
        b.v.x -= ux * dot * 1.7;
        b.v.z -= uz * dot * 1.7;
      }
      if (d < 4) {
        b.v.x -= ux * (4 - d) * 0.8;
        b.v.z -= uz * (4 - d) * 0.8;
      }
    }
  }

  blast(c: THREE.Vector3, power: number, up: number) {
    for (let i = 0; i < this.nb; i++) {
      const b = this.bodies[i];
      _v.subVectors(b.x, c);
      _v.y = Math.max(0, _v.y) + 0.35;
      const d = _v.length();
      _v.divideScalar(d || 1);
      const k = (0.85 + Math.random() * 0.3) / (1 + d * 0.15);
      b.v.addScaledVector(_v, power * k);
      b.v.y += up * (0.8 + Math.random() * 0.4);
      b.w.x += (Math.random() - 0.5) * power * 1.4;
      b.w.y += (Math.random() - 0.5) * power * 0.8;
      b.w.z += (Math.random() - 0.5) * power * 1.4;
    }
  }

  /** spin every body a little (tumbling limbs) */
  spin(k: number) {
    for (let i = 0; i < this.nb; i++) {
      const b = this.bodies[i];
      b.w.x += (Math.random() - 0.5) * k;
      b.w.y += (Math.random() - 0.5) * k * 0.6;
      b.w.z += (Math.random() - 0.5) * k;
    }
  }

  groundAt: (x: number, z: number) => number = () => 0;
  private sampleGround() {
    const r = this.bodies[0].x;
    const g0 = this.groundAt(r.x, r.z);
    this.gx = clampN(this.groundAt(r.x + 0.5, r.z) - g0, 0.6) * 2;
    this.gz = clampN(this.groundAt(r.x, r.z + 0.5) - g0, 0.6) * 2;
    for (let i = 0; i < this.nb; i++) {
      const b = this.bodies[i];
      b.gy = i === 0 ? g0 : this.groundAt(b.x.x, b.x.z);
      if (!Number.isFinite(b.gy)) b.gy = g0;
    }
  }

  /** advance (false: it went bad and should be dropped) */
  step(dt: number) {
    this.t += dt;
    this.impact = 0;
    if (this.frozen) return true;
    this.sampleGround();
    const n = Math.max(2, Math.min(5, Math.ceil(dt / (1 / 150))));
    const h = dt / n;
    for (let s = 0; s < n; s++) this.sub(h);
    // sleep: nothing moving for a moment (or simply old)
    let e = 0;
    for (let i = 0; i < this.nb; i++) {
      const b = this.bodies[i];
      e = Math.max(e, b.v.lengthSq() + b.w.lengthSq() * 0.04);
    }
    if (!Number.isFinite(e)) return false;
    if (this.t > 0.5 && e < 0.06) this.sleepT += dt;
    else this.sleepT = 0;
    this.compose();
    if (this.sleepT > 0.45 || this.t > 5.5) this.freeze();
    return true;
  }

  freeze() {
    if (this.frozen) return;
    this.frozen = true;
    this.compose();
    this.life = this.linger;
  }

  /** sink the frozen matrices into the sand */
  sink(dy: number) {
    for (let k = 0; k < this.plan.n; k++) if (this.carrier[k] >= 0) this.mats[k].elements[13] -= dy;
  }

  private sub(h: number) {
    const B = this.bodies, nb = this.nb;
    const air = Math.exp(-0.15 * h);
    for (let i = 0; i < nb; i++) {
      const b = B[i];
      b.px.copy(b.x);
      b.pq.copy(b.q);
      b.v.y -= G * h;
      b.v.multiplyScalar(air);
      b.x.addScaledVector(b.v, h);
      rotQ(b.q, b.w.x * h, b.w.y * h, b.w.z * h);
    }
    // joints (twice: long chains stay together)
    for (let it = 0; it < 2; it++)
      for (let i = 0; i < nb; i++) {
        const c = B[i];
        if (c.parent >= 0) this.joint(B[c.parent], c);
      }
    // limits, and the fading death-pose drive
    const dk = this.driveK > 0 ? this.driveK * Math.max(0, 1 - this.t / this.driveT) : 0;
    for (let i = 0; i < nb; i++) {
      const c = B[i];
      if (c.parent >= 0) this.angle(B[c.parent], c, dk);
    }
    for (let i = 0; i < nb; i++) this.ground(B[i]);
    // velocities from the corrected positions
    const ih = 1 / h;
    for (let i = 0; i < nb; i++) {
      const b = B[i];
      b.v.subVectors(b.x, b.px).multiplyScalar(ih);
      _qa.copy(b.pq).invert().premultiply(b.q);
      if (_qa.w < 0) _qa.set(-_qa.x, -_qa.y, -_qa.z, -_qa.w);
      b.w.set(_qa.x, _qa.y, _qa.z).multiplyScalar(2 * ih);
      if (b.contact) {
        // rolling resistance and sand drag
        const k = Math.exp(-2.6 * h);
        b.w.multiplyScalar(k);
        b.v.x *= Math.exp(-1.2 * h);
        b.v.z *= Math.exp(-1.2 * h);
      }
      // a hard ceiling: nothing in here is a bullet
      const vl = b.v.lengthSq();
      if (vl > 900) b.v.multiplyScalar(30 / Math.sqrt(vl));
      const wl = b.w.lengthSq();
      if (wl > 1600) b.w.multiplyScalar(40 / Math.sqrt(wl));
    }
  }

  private joint(p: Body, c: Body) {
    const r1 = _r1.copy(c.anchor).applyQuaternion(p.q);
    const r2 = _r2.copy(c.pivot).applyQuaternion(c.q);
    _d.copy(c.x).add(r2).sub(p.x).sub(r1);
    const len = _d.length();
    if (len < 1e-5) return;
    _n.copy(_d).divideScalar(len);
    const a1 = _t.crossVectors(r1, _n).lengthSq(), a2 = _t2.crossVectors(r2, _n).lengthSq();
    const w = p.invM + p.invI * a1 + c.invM + c.invI * a2;
    const lam = len / w;
    _n.multiplyScalar(lam);
    p.x.addScaledVector(_n, p.invM);
    c.x.addScaledVector(_n, -c.invM);
    _t.crossVectors(r1, _n).multiplyScalar(p.invI);
    rotQ1(p.q, _t.x, _t.y, _t.z);
    _t.crossVectors(r2, _n).multiplyScalar(-c.invI);
    rotQ1(c.q, _t.x, _t.y, _t.z);
  }

  private angle(p: Body, c: Body, dk: number) {
    // the child's rotation off its rest pose, in the parent's rest frame
    _qa.copy(p.q).invert().multiply(c.q);
    _qb.copy(c.restRel).invert().multiply(_qa);
    logQ(_qb, _phi);
    _phiT.copy(_phi);
    clampLim(_phiT, c.lim);
    if (dk > 0) _phiT.lerp(c.drive, Math.min(1, dk));
    if (_phiT.distanceToSquared(_phi) < 1e-7) return;
    // world rotation taking the child to the target: p.q · restRel · exp(φt) · c.q⁻¹
    expQ(_phiT, _qb);
    _qa.copy(p.q).multiply(c.restRel).multiply(_qb).multiply(_qi.copy(c.q).invert());
    logQ(_qa, _d);
    const wc = c.invI, wp = p.invI, k = 1 / (wc + wp);
    rotQ(c.q, _d.x * wc * k, _d.y * wc * k, _d.z * wc * k);
    rotQ(p.q, -_d.x * wp * k, -_d.y * wp * k, -_d.z * wp * k);
  }

  private ground(b: Body) {
    b.contact = false;
    const hx = b.half.x, hy = b.half.y, hz = b.half.z;
    let hard = 0;
    for (let c = 0; c < 8; c++) {
      const r = _r1.set(c & 1 ? hx : -hx, c & 2 ? hy : -hy, c & 4 ? hz : -hz).applyQuaternion(b.q);
      const wx = b.x.x + r.x, wz = b.x.z + r.z;
      const gy = b.gy + this.gx * (wx - b.x.x) + this.gz * (wz - b.x.z) + 0.02;
      const d = gy - (b.x.y + r.y);
      if (d <= 0) continue;
      if (!b.contact) hard = Math.max(hard, -b.v.y);
      b.contact = true;
      // normal: lift the corner out
      const a = r.x * r.x + r.z * r.z;
      const lam = d / (b.invM + b.invI * a);
      b.x.y += lam * b.invM;
      rotQ1(b.q, -r.z * lam * b.invI, 0, r.x * lam * b.invI);
      // friction: undo the corner's slide over the sand this substep (up to a cone of the push)
      _r2.set(c & 1 ? hx : -hx, c & 2 ? hy : -hy, c & 4 ? hz : -hz);
      const pr = _t.copy(_r2).applyQuaternion(b.pq).add(b.px);
      // a corner that was already under the sand (a body seeded lying down) is lifted without a launch
      const d0 = gy - pr.y;
      if (d0 > 0) b.px.y += Math.min(d0, d) * ((lam * b.invM) / d);
      const cr = _t2.copy(_r2).applyQuaternion(b.q).add(b.x);
      const tx = cr.x - pr.x, tz = cr.z - pr.z;
      const tl = Math.hypot(tx, tz);
      if (tl < 1e-6) continue;
      const corr = Math.min(tl, d * 1.1 + 0.002);
      const ux = -tx / tl, uz = -tz / tl;
      // r × u, u = (ux, 0, uz)
      const cxr = r.y * uz, cyr = r.z * ux - r.x * uz, czr = -r.y * ux;
      const wt = b.invM + b.invI * (cxr * cxr + cyr * cyr + czr * czr);
      const lt = corr / wt;
      b.x.x += ux * lt * b.invM;
      b.x.z += uz * lt * b.invM;
      rotQ1(b.q, cxr * lt * b.invI, cyr * lt * b.invI, czr * lt * b.invI);
    }
    if (hard > 0) this.impact = Math.max(this.impact, hard);
  }
}

/**
 * Every ragdoll in a scene: pooled, capped, stepped and drawn. The owner hands in a ground sampler
 * and draws `list` (each ragdoll's `mats` / `draw` with its `owner`).
 */
export class Ragdolls {
  list: Ragdoll[] = [];
  private pool: Ragdoll[] = [];
  groundAt: (x: number, z: number) => number = () => 0;
  /** a hard landing (dust, thuds): the ragdoll and how hard (0..1.5) */
  onImpact: ((r: Ragdoll, k: number) => void) | null = null;

  get count() {
    return this.list.length;
  }
  get active() {
    let n = 0;
    for (const r of this.list) if (!r.frozen) n++;
    return n;
  }

  spawn(o: RagSpawn): Ragdoll | null {
    // over the cap: the oldest simulating one goes still where it is
    let act = 0;
    for (const r of this.list) if (!r.frozen) act++;
    if (act >= MAX_ACTIVE)
      for (const r of this.list)
        if (!r.frozen) {
          r.freeze();
          break;
        }
    if (this.list.length >= MAX_ALL) {
      // hurry the oldest lying ones into the sand
      for (let i = 0, m = this.list.length - MAX_ALL + 1; i < this.list.length && m > 0; i++) {
        const r = this.list[i];
        if (!r.frozen) r.freeze();
        if (r.life > 1.4) {
          r.life = 1.4;
          m--;
        }
      }
      if (this.list.length >= MAX_ALL + 8) this.release(0);
    }
    const r = this.pool.pop() ?? new Ragdoll();
    r.groundAt = this.groundAt;
    if (!r.init(o)) {
      this.pool.push(r);
      return null;
    }
    this.list.push(r);
    return r;
  }

  private release(i: number) {
    const r = this.list[i];
    for (const v of r.views.values()) v.life = 0;
    r.views.clear();
    r.owner = null;
    this.list.splice(i, 1);
    this.pool.push(r);
  }

  update(dt: number) {
    if (dt <= 0) return;
    const step = Math.min(dt, 1 / 20);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i];
      r.groundAt = this.groundAt;
      if (!r.frozen) {
        if (!r.step(step)) {
          this.release(i);
          continue;
        }
        if (r.impact > 2.2 && this.onImpact) this.onImpact(r, Math.min(1.5, r.impact / 6));
      } else {
        r.t += dt;
        r.life -= dt;
        if (r.life <= 0) {
          this.release(i);
          continue;
        }
        // sink into the sand before dissolving
        if (r.life < 1.6) r.sink(dt * 0.22);
      }
      if (r.views.size) r.syncViews();
    }
  }

  clear() {
    while (this.list.length) this.release(this.list.length - 1);
  }
}

// ------------------------------------------------------------- quaternion helpers
const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();
const _t = new THREE.Vector3(), _t2 = new THREE.Vector3(), _r1 = new THREE.Vector3(), _r2 = new THREE.Vector3();
const _phi = new THREE.Vector3(), _phiT = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qi = new THREE.Quaternion();
let _bodyOf = new Int16Array(64);

function clampN(v: number, m: number) {
  return v < -m ? -m : v > m ? m : v;
}

/** rotation vector of a quaternion (shortest way) */
function logQ(q: THREE.Quaternion, out: THREE.Vector3) {
  let x = q.x, y = q.y, z = q.z, w = q.w;
  if (w < 0) {
    x = -x;
    y = -y;
    z = -z;
    w = -w;
  }
  const s = Math.sqrt(x * x + y * y + z * z);
  if (s < 1e-7) return out.set(2 * x, 2 * y, 2 * z);
  const a = (2 * Math.atan2(s, w)) / s;
  return out.set(x * a, y * a, z * a);
}
function expQ(v: THREE.Vector3, out: THREE.Quaternion) {
  const th = v.length();
  if (th < 1e-7) return out.set(v.x * 0.5, v.y * 0.5, v.z * 0.5, 1).normalize();
  const s = Math.sin(th * 0.5) / th;
  return out.set(v.x * s, v.y * s, v.z * s, Math.cos(th * 0.5));
}
function clampLim(v: THREE.Vector3, l: number[]) {
  v.x = v.x < l[0] ? l[0] : v.x > l[1] ? l[1] : v.x;
  v.y = v.y < l[2] ? l[2] : v.y > l[3] ? l[3] : v.y;
  v.z = v.z < l[4] ? l[4] : v.z > l[5] ? l[5] : v.z;
}
/** q ← exp(rx, ry, rz) · q (a world-space rotation by a rotation vector) */
function rotQ(q: THREE.Quaternion, rx: number, ry: number, rz: number) {
  const th = Math.sqrt(rx * rx + ry * ry + rz * rz);
  if (th < 1e-9) return;
  if (th < 0.05) return rotQ1(q, rx, ry, rz);
  const s = Math.sin(th * 0.5) / th;
  _qi.set(rx * s, ry * s, rz * s, Math.cos(th * 0.5));
  q.premultiply(_qi).normalize();
}
/** first-order q ← q + ½ (r, 0) q, renormalised (small corrections) */
function rotQ1(q: THREE.Quaternion, rx: number, ry: number, rz: number) {
  const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
  q.set(qx + 0.5 * (rx * qw + ry * qz - rz * qy), qy + 0.5 * (-rx * qz + ry * qw + rz * qx), qz + 0.5 * (rx * qy - ry * qx + rz * qw), qw + 0.5 * (-rx * qx - ry * qy - rz * qz)).normalize();
}
