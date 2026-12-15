// Physics-driven pose layers for the horde, added on top of the procedural animation (enemyAnim):
//  - active-ragdoll hit reactions: a hit kicks the struck part (and, fading, the joints above it)
//    with an angular impulse from the lever (where it landed) and the shot's direction; damped
//    springs pull every joint back into the animated pose, so a shoulder shot spins the arm back
//    and the torso twists after it, a headshot snaps the neck
//  - secondary motion: hats, coats, capes, tails, ears, plumes, chains, wraps and slung gear lag the
//    body's acceleration and turning on springs (hanging pieces swing, standing pieces tip)
//  - what a lost limb leaves: flags for the AI (no gun hand, no claws) and the gait (hop, crawl)
import * as THREE from 'three';
import type { Enemy } from '../enemies/Enemies';

/** lost-limb flags (Enemy.lost) */
export const LOST = { ARM_L: 1, ARM_R: 2, LEG_L: 4, LEG_R: 8, HEAD: 16, TAIL: 32, CLAW_L: 64, CLAW_R: 128, WING: 256 } as const;

/** loose pieces that swing with the body */
const SEC = /^(hat|coat|cape|tail$|tail_|ear_|plume|chain|bandage|wrap|scarf|hair|whip|lasso|poncho|skirt|kilt|loin|tassel|feather|mane|beard|braid|sash|cloth|flap|strap|rope|apron|veil|nemes|lappet|guitar|sack|purse|bow$|quiver|weed|antenna)/;

interface Plan {
  /** secondary parts and whether each hangs (+1) or stands (-1) from its pivot */
  sec: Int16Array;
  hang: Float32Array;
  /** response (bigger, looser pieces swing more) */
  gain: Float32Array;
}
const plans = new WeakMap<object, Plan>();
function planFor(e: Enemy): Plan {
  const key = e.batch as unknown as object;
  let p = plans.get(key);
  if (p) return p;
  const parts = e.batch.geo.parts;
  const sec: number[] = [], hang: number[] = [], gain: number[] = [];
  parts.forEach((pt, i) => {
    if (pt.parent < 0 || !SEC.test(pt.name)) return;
    const g = pt.geo;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox!;
    if (!Number.isFinite(bb.min.y)) return;
    const cy = (bb.min.y + bb.max.y) * 0.5;
    const len = Math.max(bb.max.y - bb.min.y, bb.max.z - bb.min.z, 0.05);
    sec.push(i);
    hang.push(cy < 0 ? 1 : -1);
    gain.push(Math.min(1.6, 0.55 + len * 1.6));
  });
  p = { sec: Int16Array.from(sec), hang: Float32Array.from(hang), gain: Float32Array.from(gain) };
  plans.set(key, p);
  return p;
}

/** per-enemy spring state */
export class PhysPose {
  /** hit springs: per part angle xyz + velocity xyz */
  r: Float32Array;
  awake = false;
  /** secondary springs: per secondary part pitch, pitch vel, roll, roll vel */
  s: Float32Array;
  pvx = 0;
  pvz = 0;
  pyaw = 0;
  init = false;
  constructor(n: number, nSec: number) {
    this.r = new Float32Array(n * 6);
    this.s = new Float32Array(Math.max(1, nSec) * 4);
  }
}

const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _t = new THREE.Vector3(), _c = new THREE.Vector3();

function state(e: Enemy) {
  if (!e.phys) e.phys = new PhysPose(e.batch.nParts, planFor(e).sec.length);
  return e.phys;
}

/**
 * A hit on part `i`: W are the world matrices of the current pose, `at` where it landed (null:
 * the part's centre), `dir` the push. power ~ 0.3 a light round .. 2 a blast.
 */
export function kickPart(e: Enemy, i: number, W: THREE.Matrix4[], at: THREE.Vector3 | null, dir: { x: number; y?: number; z: number }, power: number) {
  const parts = e.batch.geo.parts;
  if (i < 0 || i >= parts.length) return;
  const ph = state(e);
  ph.awake = true;
  const D = _t.set(dir.x, dir.y ?? 0, dir.z);
  if (D.lengthSq() < 1e-8) return;
  D.normalize();
  let k = i, f = 1;
  for (let lvl = 0; lvl < 3 && k >= 0; lvl++) {
    const Wk = W[k];
    Wk.decompose(_p, _q, _s);
    // the lever: from this joint to the impact (or the struck part's centre)
    if (at) _c.copy(at);
    else {
      const g = parts[i].geo;
      if (!g.boundingBox) g.computeBoundingBox();
      g.boundingBox!.getCenter(_c).applyMatrix4(W[i]);
    }
    _c.sub(_p);
    const lev = Math.min(1.2, _c.length());
    if (lev > 1e-4) {
      _c.cross(D).normalize().multiplyScalar(Math.min(1, 0.35 + lev * 1.4));
      // world torque axis into the joint's frame
      _c.applyQuaternion(_q.invert());
      const o = k * 6;
      const kick = 9 * power * f * (parts[k].parent < 0 ? 0.35 : 1);
      ph.r[o + 3] += _c.x * kick;
      ph.r[o + 4] += _c.y * kick * 0.6;
      ph.r[o + 5] += _c.z * kick;
    }
    k = parts[k].parent;
    f *= 0.42;
  }
  // loose gear jumps with the blow
  const P = planFor(e);
  for (let j = 0; j < P.sec.length; j++) {
    ph.s[j * 4 + 1] += (Math.random() - 0.3) * 3.2 * power * P.gain[j];
    ph.s[j * 4 + 3] += (Math.random() - 0.5) * 3.2 * power * P.gain[j];
  }
}

/** advance the springs and add them onto the animated pose (after animateEnemy) */
export function stepPhys(e: Enemy, dt: number, camDist: number) {
  if (dt <= 0) return;
  const ph = e.phys;
  const P = planFor(e);
  if (!ph && !P.sec.length) return;
  const st = state(e);
  const rot = e.rot;
  const n = Math.max(1, Math.ceil(dt / (1 / 90)));
  const h = Math.min(dt, 0.1) / n;
  // hit springs: ~3.2 Hz, a little overshoot (the joint swings back past its pose and settles)
  if (st.awake) {
    const W = (3.2 * Math.PI * 2) ** 2, C = 2 * 0.34 * 3.2 * Math.PI * 2;
    const r = st.r;
    let any = 0;
    for (let i = 0, m = r.length / 6; i < m; i++) {
      const o = i * 6;
      if (r[o] === 0 && r[o + 1] === 0 && r[o + 2] === 0 && r[o + 3] === 0 && r[o + 4] === 0 && r[o + 5] === 0) continue;
      for (let s = 0; s < n; s++)
        for (let a = 0; a < 3; a++) {
          r[o + 3 + a] += (-W * r[o + a] - C * r[o + 3 + a]) * h;
          r[o + a] += r[o + 3 + a] * h;
          if (r[o + a] > 0.95) {
            r[o + a] = 0.95;
            r[o + 3 + a] = Math.min(0, r[o + 3 + a]);
          } else if (r[o + a] < -0.95) {
            r[o + a] = -0.95;
            r[o + 3 + a] = Math.max(0, r[o + 3 + a]);
          }
        }
      const e2 = Math.abs(r[o]) + Math.abs(r[o + 1]) + Math.abs(r[o + 2]) + (Math.abs(r[o + 3]) + Math.abs(r[o + 4]) + Math.abs(r[o + 5])) * 0.05;
      if (e2 < 1e-4) r.fill(0, o, o + 6);
      else {
        any++;
        rot[o / 2] += r[o];
        rot[o / 2 + 1] += r[o + 1];
        rot[o / 2 + 2] += r[o + 2];
      }
    }
    st.awake = any > 0;
  }
  // secondary motion (near the camera only)
  if (!P.sec.length) return;
  const cy = Math.cos(e.yaw), sy = Math.sin(e.yaw);
  if (!st.init) {
    st.init = true;
    st.pvx = e.vel.x;
    st.pvz = e.vel.z;
    st.pyaw = e.yaw;
  }
  const ax = (e.vel.x - st.pvx) / dt, az = (e.vel.z - st.pvz) / dt;
  st.pvx = e.vel.x;
  st.pvz = e.vel.z;
  let dy = e.yaw - st.pyaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  st.pyaw = e.yaw;
  if (camDist > 45) return;
  const turn = dy / dt;
  // local acceleration (forward, side), clamped; turning throws loose pieces outward
  const af = Math.max(-25, Math.min(25, ax * sy + az * cy));
  const as = Math.max(-25, Math.min(25, ax * cy - az * sy)) + Math.max(-6, Math.min(6, turn * Math.hypot(e.vel.x, e.vel.z) * 0.6));
  const spd = Math.hypot(e.vel.x, e.vel.z);
  const Ws = (2.3 * Math.PI * 2) ** 2, Cs = 2 * 0.3 * 2.3 * Math.PI * 2;
  const s = st.s;
  for (let j = 0; j < P.sec.length; j++) {
    const i = P.sec[j], hg = P.hang[j], gk = P.gain[j];
    // hanging pieces trail back with speed and swing against acceleration; standing ones tip back
    const tx = (af * 0.022 + spd * 0.025 * (hg > 0 ? 1 : 0.4)) * hg * gk;
    const tz = -as * 0.02 * hg * gk;
    const o = j * 4;
    for (let k = 0; k < n; k++) {
      s[o + 1] += (Ws * (tx - s[o]) - Cs * s[o + 1]) * h;
      s[o] += s[o + 1] * h;
      s[o + 3] += (Ws * (tz - s[o + 2]) - Cs * s[o + 3]) * h;
      s[o + 2] += s[o + 3] * h;
    }
    s[o] = Math.max(-0.9, Math.min(0.9, s[o]));
    s[o + 2] = Math.max(-0.7, Math.min(0.7, s[o + 2]));
    rot[i * 3] += s[o];
    rot[i * 3 + 2] += s[o + 2];
  }
}
