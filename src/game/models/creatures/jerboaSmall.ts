// The little desert jerboa: a fist-sized, round, fluffy hopper (≈ 0.4 m to the ear tips, the tail
// twice its body). The giant jerboa's own sculpt (creatures/jerboa.ts: one cast, one style) with the
// head, ears and eyes drawn 1.7x larger, then scaled to a pup: sandy coat over a cream belly and the
// white hip stripe, huge glossy modelled eyes in dark lid rims and cream rings, a pink nose, buck
// teeth, long whiskers, two vast veined ears, tiny pink hands, kangaroo legs on bristle-combed
// snowshoe feet, and the black-and-white feathered tail flag.
//
// RIG (faces +Z, LEFT = +X, origin on the ground between the feet):
//   hips (root) → chest → head → ear_l, ear_r, eye_l, eye_r
//   chest → arm_l, arm_r;  hips → thigh_l → shin_l → foot_l (and _r);  hips → tail1 → tail2 → tail3
// `JerboaPupAnim` poses it: sit (sniffing, ear swivels), upright (periscope),
// wash (paws rubbing the face, eyes squeezed shut), hop (crouch → kick → tuck →
// land), crouch (scared, ears flat).
import type { RigInstance } from '../../../engine/voxel/Rig';
import type { RigSpec } from '../../../engine/voxel/Rig';
import { jerboaSculpt } from './jerboa';

let pup: RigSpec | null = null;
/** the little ambient jerboa (≈ 0.4 m to the ear tips) */
export function jerboaPupRig(): RigSpec {
  return (pup ??= jerboaSculpt({ name: 'jerboa_pup', pup: true, S: 0.1, HS: 1.7, VS: 1 / 150, HVS: 1 / 190, EVS: 1 / 380 }));
}

// ============================================================================ animation
const damp = (a: number, b: number, l: number, dt: number) => a + (b - a) * (1 - Math.exp(-l * dt));
type Tri = [number, number, number];
const NAMES = ['hips', 'chest', 'head', 'ear_l', 'ear_r', 'arm_l', 'arm_r', 'thigh_l', 'thigh_r', 'shin_l', 'shin_r', 'foot_l', 'foot_r', 'tail1', 'tail2', 'tail3'];
export type PupMode = 'sit' | 'upright' | 'wash' | 'hop' | 'crouch';

class Spr {
  x = 0;
  v = 0;
  constructor(public k = 120, public c = 9) {}
  step(target: number, dt: number) {
    // semi-implicit Euler in small steps: one long frame (a hitch, a tab come back) must never blow it up
    // (a stiff squash spring stepped by a whole second once threw a pup's scale to 1e17, a giant on screen)
    dt = Math.min(dt, 0.1);
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (this.k * (target - this.x) - this.c * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export class JerboaPupAnim {
  t = Math.random() * 10;
  mode: PupMode = 'sit';
  /** hop progress 0..1 (set by the owner while hopping) */
  hopK = 0;
  /** head yaw toward something (rad) */
  look = 0;
  private cur: Record<string, Tri> = {};
  private tgt: Record<string, Tri> = {};
  private ears = [new Spr(90, 7), new Spr(90, 7), new Spr(70, 6), new Spr(70, 6)];
  private tail = [new Spr(50, 6), new Spr(40, 5)];
  private sniff = 0;
  private nextSniff = 1;
  private swivel = [0, 0];
  private nextSwivel = 1;
  private lookCur = 0;
  private sq = new Spr(260, 13);
  private wasAir = false;
  private hipsY0: number;
  constructor(public rig: RigInstance) {
    for (const n of NAMES) {
      this.cur[n] = [0, 0, 0];
      this.tgt[n] = [0, 0, 0];
    }
    this.hipsY0 = rig.nodes['hips']?.position.y ?? 0;
  }
  private set(n: string, x: number, y = 0, z = 0) {
    this.tgt[n] = [x, y, z];
  }

  update(dt: number) {
    const t = (this.t += dt);
    for (const n of NAMES) this.tgt[n] = [0, 0, 0];
    let l = 12;
    let earBack = 0, earOut = 0, tailLift = 0, eyeSq = 1, crouch = 0;
    // sniffing: quick nose-bob bursts; ears swivel independently toward sounds
    this.nextSniff -= dt;
    if (this.nextSniff <= 0) {
      this.nextSniff = 0.8 + Math.random() * 2.5;
      this.sniff = 0.5;
    }
    this.sniff = Math.max(0, this.sniff - dt);
    this.nextSwivel -= dt;
    if (this.nextSwivel <= 0) {
      this.nextSwivel = 0.6 + Math.random() * 2;
      this.swivel = [(Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9];
    }
    const sniffBob = this.sniff > 0 ? Math.sin(t * 38) * 0.05 : 0;
    switch (this.mode) {
      case 'sit':
        this.set('chest', Math.sin(t * 2.2) * 0.02);
        this.set('head', sniffBob + Math.sin(t * 0.9) * 0.04, 0, Math.sin(t * 0.6) * 0.05);
        this.set('arm_l', -0.15);
        this.set('arm_r', -0.15);
        break;
      case 'upright':
        // up on the haunches like a periscope, paws tucked to the chest, ears tall
        this.set('hips', -0.35);
        this.set('chest', -0.45);
        this.set('head', 0.55 + sniffBob);
        this.set('thigh_l', 0.35);
        this.set('thigh_r', 0.35);
        this.set('shin_l', -0.2);
        this.set('shin_r', -0.2);
        this.set('arm_l', -0.6, 0, -0.1);
        this.set('arm_r', -0.6, 0, 0.1);
        earBack = -0.2;
        tailLift = -0.1;
        break;
      case 'wash': {
        // paws up to the face, rubbing in little circles, head tilting into it, eyes squeezed shut
        const rub = Math.sin(t * 15), tilt = Math.sin(t * 2.6);
        this.set('hips', -0.25);
        this.set('chest', -0.3);
        this.set('head', 0.38 + Math.abs(rub) * 0.06, 0, tilt * 0.22);
        this.set('arm_l', -1.35 + rub * 0.3, 0.2, -0.25 + Math.cos(t * 15) * 0.15);
        this.set('arm_r', -1.35 - rub * 0.3, -0.2, 0.25 - Math.cos(t * 15) * 0.15);
        this.set('thigh_l', 0.2);
        this.set('thigh_r', 0.2);
        earBack = 0.35 + tilt * 0.1;
        earOut = 0.15;
        eyeSq = 0.15;
        l = 18;
        break;
      }
      case 'hop': {
        const k = this.hopK;
        if (k < 0.18) {
          // crouch to spring
          const c = k / 0.18;
          this.set('hips', 0.25 * c);
          this.set('thigh_l', -0.3 * c);
          this.set('thigh_r', -0.3 * c);
          crouch = c;
        } else if (k < 0.78) {
          // kick: legs whip back straight, tail streams, ears trail
          const a = (k - 0.18) / 0.6;
          this.set('hips', 0.3 - a * 0.55);
          this.set('chest', -0.1);
          this.set('head', 0.15);
          const ext = a < 0.4 ? 1 : 1 - (a - 0.4) / 0.6;
          this.set('thigh_l', 1.0 * ext - 0.6 * (1 - ext));
          this.set('thigh_r', 1.0 * ext - 0.6 * (1 - ext));
          this.set('shin_l', -0.6 * ext);
          this.set('shin_r', -0.6 * ext);
          this.set('foot_l', 0.9 * ext);
          this.set('foot_r', 0.9 * ext);
          this.set('arm_l', -0.7);
          this.set('arm_r', -0.7);
          earBack = 0.7;
          tailLift = 0.45;
          l = 26;
        } else {
          const c = (k - 0.78) / 0.22;
          this.set('hips', -0.25 * (1 - c));
          this.set('thigh_l', -0.4 * (1 - c));
          this.set('thigh_r', -0.4 * (1 - c));
          earBack = 0.3 * (1 - c);
          l = 22;
        }
        const air = k > 0.2 && k < 0.8;
        if (this.wasAir && !air) this.sq.v -= 3.5;
        this.wasAir = air;
        break;
      }
      case 'crouch':
        this.set('hips', 0.2);
        this.set('chest', 0.25);
        this.set('head', -0.1);
        earBack = 1.0;
        tailLift = -0.3;
        crouch = 0.8;
        eyeSq = 1.1;
        break;
    }
    // head look
    this.lookCur = damp(this.lookCur, Math.max(-1, Math.min(1, this.look)), 5, dt);
    const th = this.tgt['head'];
    this.tgt['head'] = [th[0], th[1] + this.lookCur, th[2]];
    for (const n of NAMES) {
      const c = this.cur[n], g = this.tgt[n];
      for (let i = 0; i < 3; i++) c[i] = damp(c[i], g[i], l, dt);
    }
    const N = this.rig.nodes;
    for (const n of NAMES) {
      if (n.startsWith('ear') || n.startsWith('tail')) continue;
      const c = this.cur[n];
      N[n]?.rotation.set(c[0], c[1], c[2]);
    }
    // floppy ears (springs) + swivels
    for (let e = 0; e < 2; e++) {
      const s = e === 0 ? 1 : -1;
      const p = this.ears[e].step(-earBack, dt);
      const o = this.ears[e + 2].step(earOut + this.swivel[e] * 0.4, dt);
      N[e === 0 ? 'ear_l' : 'ear_r']?.rotation.set(p, this.swivel[e] * 0.6, -s * o);
    }
    // tail: lazy sway on the sand, lifts as a counterweight when hopping
    const tl = this.tail[0].step(tailLift, dt), ts = this.tail[1].step(Math.sin(t * 1.3) * 0.25, dt);
    N['tail1']?.rotation.set(-tl * 0.6, ts * 0.6, 0);
    N['tail2']?.rotation.set(-tl * 0.5, ts * 0.8, 0);
    N['tail3']?.rotation.set(-tl * 0.3 + Math.sin(t * 2.1) * 0.05, ts, 0);
    // eyes squeezed shut while washing, breathing, landing squash
    for (const n of ['eye_l', 'eye_r']) N[n]?.scale.set(1, damp(N[n]?.scale.y ?? 1, eyeSq, 14, dt), 1);
    const sq = this.sq.step(0, dt);
    const br = Math.sin(t * 5.5) * 0.015;
    if (N['hips']) N['hips'].position.y = this.hipsY0 - crouch * 0.02;
    this.rig.root.scale.set(1 - sq * 0.08 + br * 0.3, 1 + sq * 0.12 + br * 0.4, 1 - sq * 0.08);
  }
}
