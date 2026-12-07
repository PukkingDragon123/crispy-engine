// The critter kit: the small SDF tools the desert critters share (dune worm, thorny devil, ruin
// tarantula; enemies/real/worm.ts, enemies/lizard.ts, enemies/ruinSpider.ts). Built on the SDF
// sculpt kit (enemies/sdf.ts) like the undead and the beastkin:
//  - CB: a rig builder in metres where every part may carry its own voxel size (fine-grid heads)
//    and a rest rotation; parts with a rest rotation are rasterised in their own local frame, so a
//    hinge can open about any axis the animator drives.
//  - eyeF/eyePaint: modelled eyes (an eyeball with iris, pupil, a dark limbal ring and a light catch).
// Art rules: models/CONTRACT.md ("Character and boss art rules"): rich designed texture, 2-3 tones per
// material, no per-voxel speckle.
import type { PartSpec, RigSpec, SocketSpec } from '../../../engine/voxel/Rig';
import { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { Sc, VF } from './real/sculpt';
import { type Box, type F, type Paint, type Ramp, type V, add, dot, nrm, rast, sub, ihash, frac } from './sdf';

export const R5 = (hi: number, lt: number, base: number, sh: number, dk: number): Ramp => ({ hi, lt, base, sh, dk });
export interface Iris { lt: number; base: number; dk: number; pupil: number }
export const CATCH = 0xfff8ee;

/** a 3x3 rotation (row-major) as three.js composes Euler 'XYZ': R = Rx Ry Rz */
export function eulerM(r: V): number[] {
  const [a, b, c] = r;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  const X = [1, 0, 0, 0, ca, -sa, 0, sa, ca], Y = [cb, 0, sb, 0, 1, 0, -sb, 0, cb], Z = [cc, -sc, 0, sc, cc, 0, 0, 0, 1];
  return mm(X, mm(Y, Z));
}
export function mm(P: number[], Q: number[]): number[] {
  const o: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(P[i * 3] * Q[j] + P[i * 3 + 1] * Q[3 + j] + P[i * 3 + 2] * Q[6 + j]);
  return o;
}
export const mv = (M: number[], v: V): V => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
export const mtv = (M: number[], v: V): V => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];

interface CPart { name: string; parent?: string; pivot: V; vs: number; rest?: V; R: number[]; model: VoxelModel; s: Sc }

/** rig builder in metres; parts may have their own voxel size and a rest rotation */
export class CB {
  parts: CPart[] = [];
  sockets: Record<string, { part: string; at: V }> = {};
  constructor(public name: string, public vs: number) {}
  get(name: string) {
    const p = this.parts.find((q) => q.name === name);
    if (!p) throw new Error(`[${this.name}] no part ${name}`);
    return p;
  }
  /** a part; `rest` is its Euler XYZ rest rotation relative to its parent */
  p(name: string, parent: string | undefined, pivot: V, vs = this.vs, rest?: V): Sc {
    const model = new VoxelModel(name);
    const s = new Sc(model, vs);
    const pr = parent ? this.get(parent).R : [1, 0, 0, 0, 1, 0, 0, 0, 1];
    this.parts.push({ name, parent, pivot, vs, rest, R: rest ? mm(pr, eulerM(rest)) : pr, model, s });
    return s;
  }
  /** rasterise a rig-space SDF into a part: parts with a (chained) rest rotation are filled in their local frame */
  rast(name: string, box: Box, f: F, paint: Paint, fl: number | ((c: number, x: number, y: number, z: number) => number) = 0, only?: (x: number, y: number, z: number) => boolean) {
    const P = this.get(name);
    const R = P.R, c = P.pivot;
    const ident = R[0] === 1 && R[4] === 1 && R[8] === 1;
    if (ident) return rast(P.s, box, f, paint, fl, only);
    const W = (x: number, y: number, z: number): V => add(c, mv(R, [x - c[0], y - c[1], z - c[2]]));
    // the local box around the rotated world box
    const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
    for (const x of [box[0][0], box[1][0]]) for (const y of [box[0][1], box[1][1]]) for (const z of [box[0][2], box[1][2]]) {
      const q = add(c, mtv(R, [x - c[0], y - c[1], z - c[2]]));
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], q[k]);
        hi[k] = Math.max(hi[k], q[k]);
      }
    }
    rast(P.s, [lo, hi], (x, y, z) => {
      const w = W(x, y, z);
      return f(w[0], w[1], w[2]);
    }, (x, y, z, n, d) => {
      const w = W(x, y, z);
      return paint(w[0], w[1], w[2], mv(R, n), d);
    }, typeof fl === 'number' ? fl : (col, x, y, z) => {
      const w = W(x, y, z);
      return fl(col, w[0], w[1], w[2]);
    }, only ? (x, y, z) => {
      const w = W(x, y, z);
      return only(w[0], w[1], w[2]);
    } : undefined);
  }
  sock(name: string, part: string, at: V) {
    this.sockets[name] = { part, at };
  }
  build(meta: Record<string, unknown>): RigSpec {
    const parts: PartSpec[] = this.parts.map((p) => {
      const pp = p.parent ? this.get(p.parent) : null;
      const av = pp ? pp.vs : p.vs;
      if (p.model.count === 0) p.model.set(Math.floor(p.pivot[0] / p.vs), Math.floor(p.pivot[1] / p.vs), Math.floor(p.pivot[2] / p.vs), 0x2a1e18);
      const spec: PartSpec = { name: p.name, model: p.model, pivot: [p.pivot[0] / p.vs, p.pivot[1] / p.vs, p.pivot[2] / p.vs], parent: p.parent, attach: [p.pivot[0] / av, p.pivot[1] / av, p.pivot[2] / av], rest: p.rest };
      if (p.vs !== this.vs) spec.vs = p.vs;
      return spec;
    });
    const sockets: Record<string, SocketSpec> = {};
    for (const [k, s] of Object.entries(this.sockets)) {
      const P = this.get(s.part);
      const q = add(P.pivot, mtv(P.R, sub(s.at, P.pivot)));
      sockets[k] = { part: s.part, at: [q[0] / P.vs, q[1] / P.vs, q[2] / P.vs] };
    }
    return { name: this.name, voxelSize: this.vs, parts, sockets, meta };
  }
  /** the highest filled point in metres (rest pose, unrotated parts) */
  topY() {
    let top = 0;
    for (const p of this.parts) {
      const c = p.pivot, R = p.R;
      p.model.forEach((x, y, z) => {
        const q = mv(R, [(x + 0.5) * p.vs - c[0], (y + 0.5) * p.vs - c[1], (z + 0.5) * p.vs - c[2]]);
        top = Math.max(top, c[1] + q[1] + p.vs * 0.5);
      });
    }
    return top;
  }
}

/** a modelled eye: ellipsoid radius r looking along fwd; paints sclera/iris/pupil/limbal ring and a light catch */
export function eyePaint(c: V, r: number, fwd: V, I: Iris, o: { catchSide?: number; pupil?: number; slit?: boolean; sclera?: number } = {}): Paint {
  const f = nrm(fwd);
  const up0: V = Math.abs(f[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  const side = nrm([up0[1] * f[2] - up0[2] * f[1], up0[2] * f[0] - up0[0] * f[2], up0[0] * f[1] - up0[1] * f[0]]);
  const up = nrm([f[1] * side[2] - f[2] * side[1], f[2] * side[0] - f[0] * side[2], f[0] * side[1] - f[1] * side[0]]);
  const cs = o.catchSide ?? 1;
  return (x, y, z) => {
    const d = sub([x, y, z], c);
    const w = dot(d, f) / r;
    if (w < 0.15) return o.sclera ?? I.dk;
    const u = dot(d, side) / r, v = dot(d, up) / r;
    if (u * cs > 0.08 && u * cs < 0.5 && v > 0.16 && v < 0.62) return CATCH;
    const rr = Math.hypot(u, v);
    const pr = o.pupil ?? 0.34;
    if (o.slit ? Math.abs(u) < pr * 0.35 && Math.abs(v) < 0.7 : rr < pr) return I.pupil;
    return rr < 0.58 ? I.lt : rr < 0.8 ? I.base : I.dk;
  };
}
/** flags for an eye's colours: glossy, the iris lit softly from within (the catch is plain white, so it never blooms) */
export const eyeFlags = (I: Iris) => (c: number) => (c === I.lt || c === I.base ? VF.SOLID | VF.EMISSIVE | VF.METAL : VF.SOLID | VF.METAL);

/** the smallest box around a set of points, padded by m */
export const boxOf = (pts: V[], m: number): Box => {
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], p[k] - m);
    hi[k] = Math.max(hi[k], p[k] + m);
  }
  return [lo, hi];
};

/** the highest point of f's surface over (x, z), searching down from y1 to y0 (null when it misses) */
export function surfY(f: F, x: number, z: number, y1: number, y0: number, step = 0.006): number | null {
  let y = y1;
  for (; y > y0; y -= step) if (f(x, y, z) <= 0) break;
  if (y <= y0) return null;
  let lo = y, hi = y + step;
  for (let i = 0; i < 8; i++) {
    const m = (lo + hi) / 2;
    if (f(x, m, z) <= 0) lo = m;
    else hi = m;
  }
  return lo;
}
/** a torus about `axis` (unit) through c: ring radius R, tube radius r */
export function torusF(c: V, axis: V, R: number, r: number): F {
  const a = nrm(axis);
  return (x, y, z) => {
    const p = sub([x, y, z], c);
    const h = dot(p, a);
    const q = Math.hypot(p[0] - a[0] * h, p[1] - a[1] * h, p[2] - a[2] * h) - R;
    return Math.hypot(q, h) - r;
  };
}
// ---------------------------------------------------------------- designed skin patterns
// Each takes plane coordinates in metres (faceUV) and the voxel size; 0 plain, 1 a groove (one tone
// down), 2 a lit lip (one tone up), 3 a deep mark (two tones down). Cells are a few voxels across,
// so no flat area grows past ~6 voxels, and every cell carries the same few designed marks.
/** pebbled scales: staggered round cells w x h with a dark groove and a lit upper lip */
export function pebble(a: number, b: number, vs: number, w = 4, h = 4): number {
  const B = b / vs, row = Math.floor(B / h), fb = B - row * h - h / 2;
  const A = a / vs + (row & 1) * w * 0.5, fa = A - Math.floor(A / w) * w - w / 2;
  const r = Math.hypot(fa / (w / 2), fb / (h / 2));
  if (r > 0.94) return 1;
  if (fb > h * 0.1 && fb < h * 0.36 && Math.abs(fa) < w * 0.2) return 2;
  return 0;
}
/** spots on a staggered grid (`cell` voxels): each cell holds one round spot whose size and offset
 *  are set per cell (never per voxel); 1 inside a spot, 2 on a pale halo ring when `halo` */
export function spots(a: number, b: number, vs: number, cell = 7, r = 1.7, halo = false, seed = 0): number {
  const B = b / vs, row = Math.floor(B / cell);
  const A = a / vs + (row & 1) * cell * 0.5, col = Math.floor(A / cell);
  const h = ihash(col, row, seed), h2 = ihash(row, col, seed + 7);
  const cx = col * cell + cell * (0.3 + 0.4 * h), cy = row * cell + cell * (0.3 + 0.4 * h2);
  const rr = r * (0.75 + 0.5 * frac(h * 5.3));
  const d = Math.hypot(A - cx, B - cy);
  if (d < rr) return 1;
  if (halo && d < rr + 1) return 2;
  return 0;
}
/** annuli round a limb or barbel: s = distance along it (metres); 1 on a dark ring every p voxels */
export const rings = (s: number, vs: number, p = 4) => (frac(s / (vs * p)) < 1 / p ? 1 : 0);
/** a fin: a membrane fanned from base B out to the ray tips (in order round the fan), `th` half
 *  thick, its free edge scalloped between the rays. `at` gives [where between two rays (0 or 1 on
 *  a ray), how far out (0 base, 1 edge), the gap's width in metres there] for painting rays */
export function fanFin(B: V, tips: V[], th: number, scal = 0.14): { f: F; at: (x: number, y: number, z: number) => [number, number, number] } {
  const u = nrm(sub(tips[0], B));
  const N = nrm([...(() => { const a = sub(tips[0], B), b = sub(tips[tips.length - 1], B); return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; })()] as V);
  const v: V = [N[1] * u[2] - N[2] * u[1], N[2] * u[0] - N[0] * u[2], N[0] * u[1] - N[1] * u[0]];
  const A = tips.map((t) => { const q = sub(t, B); return Math.atan2(dot(q, v), dot(q, u)); });
  const L = tips.map((t) => Math.hypot(...sub(t, B)));
  const loc = (x: number, y: number, z: number) => {
    const q = sub([x, y, z], B);
    return [dot(q, N), Math.atan2(dot(q, v), dot(q, u)), Math.hypot(dot(q, u), dot(q, v))];
  };
  const seg = (a: number) => {
    let i = 0;
    while (i < A.length - 2 && a > A[i + 1]) i++;
    const s = Math.min(1, Math.max(0, (a - A[i]) / (A[i + 1] - A[i] || 1e-6)));
    return [i, s];
  };
  const f: F = (x, y, z) => {
    const [h, a, r] = loc(x, y, z);
    const [i, s] = seg(a);
    const Lr = (L[i] + (L[i + 1] - L[i]) * s) * (1 - scal * Math.sin(Math.PI * s));
    const dA = Math.min(a - A[0], A[A.length - 1] - a) * Math.max(r, 0.01);
    return Math.max(Math.abs(h) - th, r - Lr, -dA);
  };
  const at = (x: number, y: number, z: number): [number, number, number] => {
    const [, a, r] = loc(x, y, z);
    const [i, s] = seg(a);
    const Lr = (L[i] + (L[i + 1] - L[i]) * s) * (1 - scal * Math.sin(Math.PI * s));
    return [s, r / Lr, (A[i + 1] - A[i]) * r];
  };
  return { f, at };
}
/** a barbel or whisker: a tapering tube along a Catmull-Rom curve; `at` gives [t along it 0..1, arc length m] */
export function tubeF(pts: V[], r0: number, r1: number, N = 24): { f: F; at: (x: number, y: number, z: number) => [number, number]; pts: V[] } {
  const P: V[] = [];
  const g = (k: number) => pts[Math.max(0, Math.min(pts.length - 1, k))];
  for (let i = 0; i < N; i++) {
    const s = (i / (N - 1)) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(s)), t = s - k;
    const p0 = g(k - 1), p1 = g(k), p2 = g(k + 1), p3 = g(k + 2);
    const cr = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t);
    P.push([cr(0), cr(1), cr(2)]);
  }
  const S = [0];
  for (let i = 1; i < N; i++) S.push(S[i - 1] + Math.hypot(...sub(P[i], P[i - 1])));
  const T = S[N - 1] || 1;
  const segs: { a: V; b: V; ra: number; rb: number }[] = [];
  for (let i = 0; i < N - 1; i++) segs.push({ a: P[i], b: P[i + 1], ra: r0 + (r1 - r0) * (S[i] / T), rb: r0 + (r1 - r0) * (S[i + 1] / T) });
  const near = (x: number, y: number, z: number) => {
    let bi = 0, bd = Infinity, bt = 0;
    for (let i = 0; i < segs.length; i++) {
      const { a, b } = segs[i];
      const ab = sub(b, a), ap = sub([x, y, z], a);
      const t = Math.max(0, Math.min(1, dot(ap, ab) / (dot(ab, ab) || 1e-9)));
      const d = Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - (segs[i].ra + (segs[i].rb - segs[i].ra) * t);
      if (d < bd) (bd = d), (bi = i), (bt = t);
    }
    return [bd, bi, bt];
  };
  return {
    f: (x, y, z) => near(x, y, z)[0],
    at: (x, y, z) => {
      const [, i, t] = near(x, y, z);
      const s = S[i] + (S[i + 1] - S[i]) * t;
      return [s / T, s];
    },
    pts: P,
  };
}
