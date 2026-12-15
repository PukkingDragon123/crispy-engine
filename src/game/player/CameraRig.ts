// Third-person over-the-shoulder camera with speed FOV, aim-down-sights zoom,
// terrain collision, trauma shake, a sprung recoil punch (pitch / yaw / roll /
// FOV) that kicks and recovers, aim-assist hooks (look friction + nudges) and
// blendable cinematic overrides. Ride feel (kept subtle): an FOV kick when the
// board surges, a little roll into carves, a pull-back through long airs, a dip
// on hard landings, the balance wobble, a pull-back while the rider is off the
// board, and a soft pan that frames an interactable while the board brakes by it.
import * as THREE from 'three';
import { clamp, damp, noise } from '../../engine/math/rand';

export interface CineShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  roll?: number;
}

/**
 * ADS framing: a clean over-the-right-shoulder view. FOV taken off (the zoom), the boom a touch
 * longer, the camera further out over the right shoulder and a little higher, so Sundown sits
 * small in the lower-left and the crosshair and the bodies ahead stay clear. Look sensitivity kept.
 */
export const ADS = { fov: 20, boom: -0.2, sens: 0.5, shoulder: 0.62, lift: 0.16 };

export class CameraRig {
  yaw = 0;
  pitch = -0.12;
  // tight over-the-shoulder framing (hero big in the lower-left third)
  dist = 2.65;
  height = 1.22;
  shoulder = 0.92;
  fov = 72;
  trauma = 0;
  /** legacy recoil accumulator (kick()); folded into the pitch spring */
  recoil = 0;
  roll = 0;
  aim = 0; // 0..1 aim blend
  /** 0..1 the focus aim settling in (held breath): a little more zoom, the speed widening tamed */
  steady = 0;
  scope = 0;
  /** aim assist: look-sensitivity multiplier (1 = none, lower = sticky) */
  assistSens = 1;
  cine: CineShot | null = null;
  cineBlend = 0;
  private cineTarget = 0;
  private cur = new THREE.Vector3();
  private look = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private smoothTarget = new THREE.Vector3();
  private first = true;
  // recoil springs (radians / degrees), critically-ish damped: a fast punch and a smooth return
  private recP = 0;
  private recPV = 0;
  private recY = 0;
  private recYV = 0;
  private recR = 0;
  private recRV = 0;
  private fovKick = 0;
  sensitivity = 0.0022;
  shakeScale = 1;
  // ---- ride feel (the player sets these each frame)
  /** the board's balance (-1..1) and stumble wobble (0..1): a small roll and sway */
  balance = 0;
  wobble = 0;
  /** 0..1 the rider is off the board (wipeout / recovery): the boom pulls back */
  wipe = 0;
  /** an interactable to frame (weight 0..1 eases the look toward it) */
  focus = new THREE.Vector3();
  focusW = 0;
  private airT = 0;
  private airK = 0;
  private dip = 0;
  private dipV = 0;
  private prevSpeed = 0;
  private surge = 0;
  private wipeK = 0;

  constructor(public camera: THREE.PerspectiveCamera, public groundAt: (x: number, z: number) => number) {}

  /** fit the follow framing to the hero's body: rig meta.cam { height, shoulder, dist } (absent: keep the defaults) */
  fitHero(meta: Record<string, unknown> | undefined) {
    const c = meta?.cam as { height?: number; shoulder?: number; dist?: number } | undefined;
    if (!c) return;
    if (typeof c.height === 'number') this.height = c.height;
    if (typeof c.shoulder === 'number') this.shoulder = c.shoulder;
    if (typeof c.dist === 'number') this.dist = c.dist;
  }

  addTrauma(t: number) {
    this.trauma = Math.min(1, this.trauma + t * this.shakeScale);
  }
  /** simple upward kick (radians-ish), kept for callers outside the gun */
  kick(r: number) {
    this.recPV += r * 38;
  }
  /** gun recoil: view punches up / sideways / rolls and pops the FOV, then springs back */
  punch(pitch: number, yaw = 0, fov = 0, roll = 0) {
    this.recPV += pitch * 44;
    this.recYV += yaw * 44;
    this.recRV += roll * 40;
    this.fovKick = Math.min(4, this.fovKick + fov);
  }
  /** a landing: the view dips with the impact (m/s into the ground) and springs back */
  land(impact: number) {
    this.dipV -= clamp((impact - 6) * 0.09, 0, 1.6);
  }
  /** aim assist / snap: turn the view directly (radians) */
  nudge(dYaw: number, dPitch: number) {
    this.yaw += dYaw;
    this.pitch = clamp(this.pitch + dPitch, -1.15, 0.85);
  }

  setCine(shot: CineShot | null, blendIn = true) {
    if (shot) this.cine = shot;
    this.cineTarget = shot ? 1 : 0;
    if (!blendIn) this.cineBlend = this.cineTarget;
  }

  mouse(dx: number, dy: number) {
    const s = this.sensitivity * (1 - this.aim * (1 - ADS.sens) - this.scope * 0.35) * clamp(this.assistSens, 0.35, 1);
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch - dy * s, -1.15, 0.85);
  }

  forward() {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
  }

  private springs(dt: number) {
    // sub-stepped so a hit-stop frame spike never explodes the spring
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i++) {
      this.recPV += (-260 * this.recP - 30 * this.recPV) * h;
      this.recP += this.recPV * h;
      this.recYV += (-220 * this.recY - 28 * this.recYV) * h;
      this.recY += this.recYV * h;
      this.recRV += (-300 * this.recR - 30 * this.recRV) * h;
      this.recR += this.recRV * h;
    }
    this.fovKick = damp(this.fovKick, 0, 13, dt);
    this.recoil = this.recP;
  }

  update(dt: number, target: THREE.Vector3, speed: number, airborne: boolean, lean: number) {
    // smooth target follow (lag grows with speed for sense of motion)
    if (this.first) {
      this.smoothTarget.copy(target);
      this.first = false;
    }
    const lag = clamp(18 - speed * 0.18, 9, 18);
    this.smoothTarget.x = damp(this.smoothTarget.x, target.x, lag, dt);
    this.smoothTarget.z = damp(this.smoothTarget.z, target.z, lag, dt);
    this.smoothTarget.y = damp(this.smoothTarget.y, target.y, airborne ? 6 : 12, dt);
    const T = this.smoothTarget;

    this.springs(dt);
    // ride feel: air pull-back (builds through a long air), landing dip spring, surge (speed gained fast)
    this.airT = airborne ? this.airT + dt : 0;
    this.airK = damp(this.airK, airborne ? clamp((this.airT - 0.25) / 0.7, 0, 1) : 0, airborne ? 2.5 : 5, dt);
    {
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = Math.min(dt, 0.1) / n;
      for (let i = 0; i < n; i++) {
        this.dipV += (-90 * this.dip - 13 * this.dipV) * h;
        this.dip += this.dipV * h;
      }
    }
    const accel = dt > 1e-4 ? (speed - this.prevSpeed) / dt : 0;
    this.prevSpeed = speed;
    this.surge = damp(this.surge, clamp((accel - 4) * 0.5, 0, 5), accel > 4 ? 8 : 2.5, dt);
    this.wipeK = damp(this.wipeK, this.wipe, 4, dt);
    const ride = 1 - this.aim * 0.8;
    const pitch = this.pitch + this.recP - this.dip * 0.05 * ride - this.airK * 0.05 * ride - this.wipeK * 0.08;
    const yaw = this.yaw + this.recY;
    const d = (this.dist + clamp(speed - 12, 0, 30) * 0.045 + (this.airK * 0.75 + this.wipeK * 1.5 + this.focusW * 0.5) * ride) * (1 - this.aim * ADS.boom - this.scope * 0.25);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const sh = this.shoulder * (1 + this.aim * ADS.shoulder);
    const head = this.tmp.set(T.x + rx * sh, T.y + this.height + this.aim * ADS.lift + (this.dip * 0.1 + this.airK * 0.22 + this.wipeK * 0.3) * ride, T.z + rz * sh);
    // desired camera position (behind, pitched)
    let cx = head.x - fx * cp * d, cy = head.y - sp * d, cz = head.z - fz * cp * d;
    // terrain collision: a dune rising behind him first lifts the boom (it keeps its length, so the
    // camera never collapses into the back of his head); only a wall too high to look over pulls it in
    {
      let need = 0;
      for (let i = 2; i <= 6; i++) {
        const k = i / 6;
        const px = head.x + (cx - head.x) * k, pz = head.z + (cz - head.z) * k;
        const py = head.y + (cy - head.y) * k;
        const g = this.groundAt(px, pz) + 0.45;
        if (py < g) need = Math.max(need, (g - py) / k);
      }
      cy += Math.min(need, 1.6);
    }
    for (let i = 1; i <= 6; i++) {
      const k = i / 6;
      const px = head.x + (cx - head.x) * k, py = head.y + (cy - head.y) * k, pz = head.z + (cz - head.z) * k;
      const g = this.groundAt(px, pz) + 0.45;
      if (py < g) {
        // pull camera up and in
        const kk = Math.max(0.25, k - 0.08);
        cx = head.x + (cx - head.x) * kk;
        cz = head.z + (cz - head.z) * kk;
        cy = Math.max(head.y + (cy - head.y) * kk, this.groundAt(cx, cz) + 0.5);
        break;
      }
    }
    cy = Math.max(cy, this.groundAt(cx, cz) + 0.45);
    // look target ahead along aim
    let lx = head.x + fx * cp * 30, ly = head.y + sp * 30 + 0.2, lz = head.z + fz * cp * 30;
    // framing an interactable: the look eases toward it (the rider nudges the yaw round to it)
    const fw = this.focusW * 0.45 * (1 - this.aim);
    if (fw > 0.001) {
      const F = this.focus;
      const fd = Math.hypot(F.x - head.x, F.z - head.z);
      const s30 = 30 / Math.max(3, fd);
      lx += (head.x + (F.x - head.x) * s30 - lx) * fw;
      ly += (head.y + (F.y - head.y) * s30 - ly) * fw;
      lz += (head.z + (F.z - head.z) * s30 - lz) * fw;
    }

    this.cineBlend = damp(this.cineBlend, this.cineTarget, 3.2, dt);
    if (this.cineBlend < 0.001 && this.cineTarget === 0) this.cine = null;
    const cb = this.cine ? this.cineBlend : 0;
    // the boom stiffens while aiming so the reticle does not swim
    const smoothK = 1 - Math.exp(-(30 + this.aim * 25) * dt);
    if (cb > 0 && this.cine) {
      const e = cb * cb * (3 - 2 * cb);
      this.cur.set(cx + (this.cine.pos.x - cx) * e, cy + (this.cine.pos.y - cy) * e, cz + (this.cine.pos.z - cz) * e);
      this.look.set(lx + (this.cine.look.x - lx) * e, ly + (this.cine.look.y - ly) * e, lz + (this.cine.look.z - lz) * e);
    } else {
      this.cur.lerp(_want.set(cx, cy, cz), smoothK);
      this.look.set(lx, ly, lz);
      // the eased boom never sinks into a dune that rises under it faster than it follows
      this.cur.y = Math.max(this.cur.y, this.groundAt(this.cur.x, this.cur.z) + 0.35);
    }
    const cam = this.camera;
    cam.position.copy(this.cur);
    cam.lookAt(this.look);
    // roll with carve lean (less while aiming) + recoil roll
    const tw = performance.now() / 1000;
    const sway = this.wobble * (Math.sin(tw * 9.5) * 0.6 + Math.sin(tw * 15.3) * 0.4) * 0.025;
    this.roll = damp(this.roll, (-lean * (0.06 + clamp(speed / 14, 0, 1) * 0.035) + this.balance * 0.035) * (1 - this.aim * 0.6), 4, dt);
    cam.rotateZ(sway * (1 - this.aim * 0.7));
    cam.rotateZ(this.roll + this.recR + (this.cine?.roll ?? 0) * cb);
    // shake
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    const s = this.trauma * this.trauma * (1 - this.aim * 0.4);
    if (s > 0.0001) {
      const t = performance.now() / 1000;
      cam.rotateX(noise.n2(t * 23, 1.7) * 0.06 * s);
      cam.rotateY(noise.n2(t * 23, 7.3) * 0.06 * s);
      cam.rotateZ(noise.n2(t * 19, 3.1) * 0.08 * s);
    }
    // FOV (ADS zooms; the shot punch pops it for a frame or two)
    const targetFov = cb > 0.5 && this.cine ? this.cine.fov : 72 + clamp(speed - 10, 0, 34) * 0.42 * (1 - this.aim * 0.6) - this.aim * ADS.fov - this.steady * 5 - this.scope * 26 + this.airK * 3 + this.surge * ride - this.focusW * 5 * ride;
    this.fov = damp(this.fov, targetFov, this.aim > 0.05 ? 11 : 6, dt);
    cam.fov = this.fov + this.fovKick * (1 - cb);
    cam.updateProjectionMatrix();
  }

  /** aim ray from camera through screen center */
  aimRay(origin: THREE.Vector3, dir: THREE.Vector3) {
    origin.copy(this.camera.position);
    this.camera.getWorldDirection(dir);
  }
}
const _want = new THREE.Vector3();
