// The Nile's current, past the plain channel profile: what the rocks do to the water and
// what bosses, blasts and hulls can do to it for a while.
//
//  - Rocks (granite cataract rocks, river boulders, obsidian in the burnt river) are
//    obstacles in the flow. Around each one the current follows potential flow past a
//    cylinder (it splits at the upstream face, races round the flanks at up to twice its
//    speed), and behind it a widening wake opens: slack water with a reverse eddy right
//    in the lee and vortices shed alternately off each flank (a von Karman street) that
//    drift downstream. Submerged rocks split it less. NileGen places the rocks; their
//    flow frame (the undisturbed current at the rock) is fixed when the water is built.
//  - Dynamic disturbances, for bosses and big impacts:
//      addVortex(x, z, radius, strength, life)  a whirlpool: the surface sags into a
//        funnel, everything afloat is swept round it and drawn in;
//      pushWave(x, z, opts)  an expanding ring wave (a slam, a breach, a hull's surge):
//        a crest with a trough behind it that lifts and shoves what floats outward;
//        give it a direction for a one-sided surge.
//    Both are drawn by the river shader (uniform arrays) and felt by every CPU query, so
//    the board, enemies, boats and debris ride exactly what is drawn.
import * as THREE from 'three';

export interface NileRock {
  x: number;
  z: number;
  /** radius at the waterline (m) */
  r: number;
  /** top of the stone (m, world) */
  top: number;
  /** river bed under it (m) */
  bed: number;
  /** 0 granite (cataract) 1 river boulder 2 obsidian (the burnt river) */
  kind: 0 | 1 | 2;
  yaw: number;
  /** model scale (base radius, m), vertical stretch, variant and base height (NileLife draws them) */
  scale: number;
  sy: number;
  variant: number;
  y: number;
  /** the undisturbed current at the rock: unit direction and speed (filled when the water is built) */
  tx: number;
  tz: number;
  sp: number;
}

export interface VortexOpts {
  /** seconds (default 6) */
  life?: number;
  /** how deep the funnel sags (m, default from strength) */
  depth?: number;
  /** drift with the current (0..1, default 0.4) */
  drift?: number;
}
export interface WaveOpts {
  /** crest height (m, default 0.6) */
  amp?: number;
  /** ring speed (m/s, default 7) */
  speed?: number;
  /** crest width (m, default 2.6) */
  width?: number;
  /** seconds (default 2.6) */
  life?: number;
  /** one-sided surge: unit direction and lobe sharpness (default isotropic) */
  dirX?: number;
  dirZ?: number;
  spread?: number;
}

interface Vortex {
  x: number;
  z: number;
  r: number;
  s: number;
  dep: number;
  drift: number;
  age: number;
  life: number;
  k: number;
  id: number;
}
interface Ring {
  x: number;
  z: number;
  amp: number;
  c: number;
  w: number;
  age: number;
  life: number;
  dx: number;
  dz: number;
  spread: number;
  /** current amplitude after fade and spreading */
  a: number;
}

export const MAX_VORT = 6;
export const MAX_RING = 6;
const CELL = 12;
/** a rock's reach into the current, in radii */
const REACH = 7.5;

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface FlowOut {
  fx: number;
  fz: number;
  /** whitewater measure (0..~1.5): foam, spray */
  white: number;
  /** inside a rock (no water) */
  inside: boolean;
}
export interface DynOut {
  fx: number;
  fz: number;
  h: number;
}

/** GLSL shared by the river's vertex and fragment shaders: the dynamic disturbances */
export const FLOW_GLSL = /* glsl */ `
uniform vec4 uVort[${MAX_VORT}];
uniform vec4 uRing[${MAX_RING}];
uniform vec4 uRingP[${MAX_RING}];
uniform float uDynN;
float dynH(vec2 p) {
  float h = 0.0;
  if (uDynN < 0.5) return 0.0;
  for (int i = 0; i < ${MAX_VORT}; i++) {
    vec4 v = uVort[i];
    if (v.z <= 0.0) continue;
    float d = distance(p, v.xy) / v.z;
    h -= abs(v.w) * exp(-d * d * 1.2);
  }
  for (int i = 0; i < ${MAX_RING}; i++) {
    vec4 r = uRing[i];
    vec4 q = uRingP[i];
    if (q.x <= 0.0) continue;
    vec2 d2 = p - r.xy;
    float d = length(d2);
    float lobe = 1.0;
    if (q.w > 0.0) lobe = pow(max(0.0, dot(d2 / max(d, 0.01), q.yz)), q.w);
    float xi = (d - r.z) / r.w;
    h += q.x * lobe * (exp(-xi * xi) - 0.4 * exp(-(xi + 1.8) * (xi + 1.8)));
  }
  return h;
}`;

export class FlowField {
  readonly rocks: NileRock[];
  private cells = new Map<number, number[]>();
  private vort: Vortex[] = [];
  private rings: Ring[] = [];
  private nextId = 1;
  /** flow time (s): the shed vortices march on it */
  t = 0;
  readonly u = {
    uVort: { value: Array.from({ length: MAX_VORT }, () => new THREE.Vector4()) },
    uRing: { value: Array.from({ length: MAX_RING }, () => new THREE.Vector4()) },
    uRingP: { value: Array.from({ length: MAX_RING }, () => new THREE.Vector4()) },
    uDynN: { value: 0 },
  };

  constructor(rocks: NileRock[], private level = 4) {
    this.rocks = rocks;
    rocks.forEach((rk, i) => {
      const R = rk.r * REACH;
      for (let j = Math.floor((rk.z - R) / CELL); j <= Math.floor((rk.z + R) / CELL); j++)
        for (let k = Math.floor((rk.x - R) / CELL); k <= Math.floor((rk.x + R) / CELL); k++) {
          const key = (k + 4096) * 8192 + j + 4096;
          let l = this.cells.get(key);
          if (!l) this.cells.set(key, (l = []));
          l.push(i);
        }
    });
  }

  /** rocks whose reach covers a point */
  near(x: number, z: number): number[] | undefined {
    return this.cells.get((Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096);
  }

  /** the rock nearest a point, measured in radii from its rim, within its reach (for the shader frame) */
  nearestRock(x: number, z: number): NileRock | null {
    const l = this.near(x, z);
    if (!l) return null;
    let best: NileRock | null = null, bd = REACH;
    for (const i of l) {
      const r = this.rocks[i];
      const d = Math.hypot(x - r.x, z - r.z) / r.r;
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    return best;
  }

  /**
   * The rocks' disturbance added to the plain current (fx, fz) at a point. `shed` adds the
   * time-varying vortex street (off for the static mesh bake).
   */
  rockFlow(x: number, z: number, fx: number, fz: number, out: FlowOut, shed = true): FlowOut {
    out.fx = fx;
    out.fz = fz;
    out.white = 0;
    out.inside = false;
    const l = this.near(x, z);
    if (!l) return out;
    for (const i of l) {
      const rk = this.rocks[i];
      const R = rk.r, sp = rk.sp;
      if (sp < 0.05) continue;
      const px = x - rk.x, pz = z - rk.z;
      const r2 = px * px + pz * pz;
      if (r2 > R * R * REACH * REACH) continue;
      const Tx = rk.tx, Tz = rk.tz, Nx = -Tz, Nz = Tx;
      const a = px * Tx + pz * Tz, b = px * Nx + pz * Nz;
      const r = Math.sqrt(r2);
      if (r < R) {
        out.inside = true;
        out.fx = out.fz = 0;
        out.white = Math.max(out.white, 1);
        return out;
      }
      // how far the stone stands into the stream (a sunken rock splits it less)
      const sub = Math.min(1, Math.max(0.3, (rk.top - this.level + 0.3) / 0.6 + 0.3));
      const fade = ss(R * REACH, R * REACH * 0.55, r) * sub;
      const R2 = R * R, r4 = r2 * r2;
      // potential flow past a cylinder: split at the face, racing round the flanks
      let du = -sp * (R2 * (a * a - b * b)) / r4;
      let dv = -sp * (2 * R2 * a * b) / r4;
      if (a > 0) {
        // the wake: slack water widening downstream, a reverse eddy in the lee, shed vortices
        const wd = R * (1 + (0.14 * a) / R);
        const lw = Math.exp(-((b / wd) ** 2)) * ss(R * 0.3, R * 1.1, a) * Math.exp(-(a - R) / (5 * R));
        du -= sp * lw * (0.35 + 1.15 * Math.exp(-(a - R) / (2.2 * R)));
        if (shed) dv += sp * 0.45 * lw * Math.sin(((a - 0.8 * sp * this.t) / (4.5 * R)) * 6.2831853);
        out.white = Math.max(out.white, lw * Math.exp(-(a - R) / (3 * R)) * Math.min(1.4, sp / 3) * sub);
      } else if (r < R * 1.8) out.white = Math.max(out.white, ((1.8 * R - r) / (0.8 * R)) * Math.min(1.4, sp / 3) * sub);
      out.fx += (du * Tx + dv * Nx) * fade;
      out.fz += (du * Tz + dv * Nz) * fade;
    }
    return out;
  }

  /** the whirlpools and surge waves at a point: extra current and surface height */
  dyn(x: number, z: number, out: DynOut): DynOut {
    out.fx = out.fz = out.h = 0;
    for (const v of this.vort) {
      if (v.k <= 0) continue;
      const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz);
      const R = v.r;
      if (d > R * 3.2 || d < 1e-3) continue;
      const prof = (d < R ? d / R : R / d) * ss(R * 3.2, R * 1.4, d) * v.k;
      const vt = v.s * prof, vr = -Math.abs(v.s) * 0.24 * prof;
      out.fx += (-dz / d) * vt + (dx / d) * vr;
      out.fz += (dx / d) * vt + (dz / d) * vr;
      const q = d / R;
      out.h -= v.dep * v.k * Math.exp(-q * q * 1.2);
    }
    for (const g of this.rings) {
      if (g.a <= 0) continue;
      const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz) || 1e-3;
      const Rr = g.c * g.age;
      const xi = (d - Rr) / g.w;
      if (xi > 3 || xi < -4.5) continue;
      const lobe = g.spread > 0 ? Math.pow(Math.max(0, (dx * g.dx + dz * g.dz) / d), g.spread) : 1;
      const crest = Math.exp(-xi * xi);
      out.h += g.a * lobe * (crest - 0.4 * Math.exp(-((xi + 1.8) ** 2)));
      const push = g.c * 0.6 * (g.a / Math.max(0.05, g.amp)) * Math.min(1.6, g.amp * 1.6) * lobe * crest;
      out.fx += (dx / d) * push;
      out.fz += (dz / d) * push;
    }
    return out;
  }

  get busy() {
    return this.vort.length > 0 || this.rings.length > 0;
  }

  addVortex(x: number, z: number, radius: number, strength: number, o: VortexOpts = {}) {
    if (this.vort.length >= MAX_VORT) this.vort.sort((a, b) => a.life - a.age - (b.life - b.age)).shift();
    const id = this.nextId++;
    this.vort.push({ x, z, r: Math.max(1, radius), s: strength, dep: o.depth ?? Math.min(1.6, Math.abs(strength) * 0.16 + radius * 0.04), drift: o.drift ?? 0.4, age: 0, life: o.life ?? 6, k: 0, id });
    return id;
  }
  /** move / retune a live whirlpool (a boss steering its maelstrom); false once it is gone */
  moveVortex(id: number, x: number, z: number, strength?: number, radius?: number) {
    const v = this.vort.find((q) => q.id === id);
    if (!v) return false;
    v.x = x;
    v.z = z;
    if (strength !== undefined) v.s = strength;
    if (radius !== undefined) v.r = Math.max(1, radius);
    return true;
  }
  /** end a whirlpool early (it spins down over a second) */
  endVortex(id: number) {
    const v = this.vort.find((q) => q.id === id);
    if (v) v.life = Math.min(v.life, v.age + 1);
  }
  pushWave(x: number, z: number, o: WaveOpts = {}) {
    if (this.rings.length >= MAX_RING) this.rings.shift();
    const dl = Math.hypot(o.dirX ?? 0, o.dirZ ?? 0);
    this.rings.push({ x, z, amp: o.amp ?? 0.6, c: o.speed ?? 7, w: Math.max(1.6, o.width ?? 2.6), age: 0, life: o.life ?? 2.6, dx: dl > 0 ? (o.dirX ?? 0) / dl : 0, dz: dl > 0 ? (o.dirZ ?? 0) / dl : 0, spread: dl > 0 ? o.spread ?? 2 : 0, a: 0 });
  }
  clearDynamics() {
    this.vort.length = 0;
    this.rings.length = 0;
  }

  /** advance (flowAt: the current at a point, for the whirlpools' drift) */
  update(dt: number, flowAt: (x: number, z: number) => { x: number; z: number }) {
    this.t += dt;
    for (let i = this.vort.length - 1; i >= 0; i--) {
      const v = this.vort[i];
      v.age += dt;
      if (v.age >= v.life) {
        this.vort.splice(i, 1);
        continue;
      }
      v.k = ss(0, 0.6, v.age) * ss(v.life, v.life - 1.2, v.age);
      if (v.drift > 0) {
        const f = flowAt(v.x, v.z);
        v.x += f.x * v.drift * dt;
        v.z += f.z * v.drift * dt;
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i];
      g.age += dt;
      if (g.age >= g.life) {
        this.rings.splice(i, 1);
        continue;
      }
      const f = 1 - g.age / g.life;
      g.a = g.amp * f * f * ss(0, 0.12, g.age) / Math.sqrt(1 + (g.c * g.age) / 6);
    }
    const U = this.u;
    for (let i = 0; i < MAX_VORT; i++) {
      const v = this.vort[i];
      U.uVort.value[i].set(v ? v.x : 0, v ? v.z : 0, v ? v.r : 0, v ? v.dep * v.k * (v.s < 0 ? -1 : 1) : 0);
    }
    for (let i = 0; i < MAX_RING; i++) {
      const g = this.rings[i];
      U.uRing.value[i].set(g ? g.x : 0, g ? g.z : 0, g ? g.c * g.age : 0, g ? g.w : 1);
      U.uRingP.value[i].set(g ? g.a : 0, g ? g.dx : 0, g ? g.dz : 0, g ? g.spread : 0);
    }
    U.uDynN.value = this.busy ? 1 : 0;
  }

  /** whirlpools now (the shader's spiral foam and NileLife's debris read them) */
  vortices(): readonly { x: number; z: number; r: number; s: number; k: number }[] {
    return this.vort;
  }
  waves(): readonly { x: number; z: number; age: number; c: number; a: number; w: number }[] {
    return this.rings;
  }
}

// ------------------------------------------------------------------ rock shapes (NileGen places by these, nileWorks sculpts them)
/** per variant: height over base radius, elongation along x */
export const ROCK_SHAPES: { h: number; ex: number }[] = [
  { h: 0.62, ex: 1.35 }, // a water-polished whaleback
  { h: 1.05, ex: 1.0 }, // a tall dome
  { h: 0.85, ex: 1.1 }, // a split boulder (a joint cleft down the middle)
  { h: 1.25, ex: 1.05 }, // a stacked pair
  { h: 0.46, ex: 1.6 }, // a low ledge slab
  { h: 1.42, ex: 0.9 }, // a pointed tooth
];
/** radius fraction of a rock at height fraction f (0 base .. 1 crown) */
export const rockProfile = (f: number) => (f <= 0 ? 1 : f >= 1 ? 0 : Math.pow(1 - Math.pow(f, 2.2), 0.5));
