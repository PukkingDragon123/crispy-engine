// The bird sculpt kit (Ra, his fire falcons, the lappet-faced vulture). Shared pieces:
//  - a dense SDF grid that paints only its surface cells, with a normal taken from the occupancy
//    (Grid, sculpt), in metres, on the TRig convention (metric x = 0 is the middle of voxel column 0);
//  - the feather primitive: a curved, tapered vane with a raised rachis, a rounded tip and, for the
//    outer primaries, an emarginated "finger" tip;
//  - a layered wing builder: a thick, curved leading edge (marginal coverts), median and greater
//    covert rows, secondaries, tertials, scapulars, fanned primaries with their coverts, the alula;
//  - designed textures (CONTRACT.md rule 4): barbs in a herringbone off the shaft, the lit rachis, a
//    dark margin on every exposed feather edge, contour-feather scallops, scutes and skin folds.
//    Lines and cells one tone apart, laid out in the surface's own frame, never per-voxel noise.
import { VoxelModel, VF } from '../../../engine/voxel/VoxelModel';
import { loft } from './sdf';

export type V3 = [number, number, number];
export type Field = (x: number, y: number, z: number) => number;
/** returns a packed colour (flags << 24 | rgb), or a negative number to leave the cell empty */
export type Paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;
export interface Ramp5 {
  hi: number;
  lt: number;
  base: number;
  sh: number;
  dk: number;
}

// ====================================================================== maths
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const frac = (v: number) => v - Math.floor(v);
export function sstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function h3(x: number, y: number, z: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const pk = (c: number, f: number = VF.SOLID) => ((f << 24) | (c & 0xffffff)) >>> 0;
/** voxel-space pivot of a metric point (TRig convention) */
export const Pv = (m: V3, s: number): V3 => [m[0] * s + 0.5, m[1] * s, m[2] * s];

// ====================================================================== distance fields (metres)
export function ell(px: number, py: number, pz: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) {
  const x = (px - cx) / rx, y = (py - cy) / ry, z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z);
  const k1 = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
export const ellV = (px: number, py: number, pz: number, c: V3, r: V3) => ell(px, py, pz, c[0], c[1], c[2], r[0], r[1], r[2]);
/** round cone between a and b (radius lerps along the segment) */
export function cone(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const t = clamp01((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz || 1));
  const dx = pax - bax * t, dy = pay - bay * t, dz = paz - baz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
}
export const coneV = (px: number, py: number, pz: number, a: V3, b: V3, ra: number, rb: number) => cone(px, py, pz, a[0], a[1], a[2], b[0], b[1], b[2], ra, rb);
/** parameter t of the closest point on segment ab */
export function segT(px: number, py: number, pz: number, a: V3, b: V3) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  return clamp01(((px - a[0]) * bax + (py - a[1]) * bay + (pz - a[2]) * baz) / (bax * bax + bay * bay + baz * baz || 1));
}
export function smin(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export function smax(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}
/** a chain of round cones through points with radii */
export function chainD(x: number, y: number, z: number, pts: V3[], r: number[]) {
  let d = 1e9;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, coneV(x, y, z, pts[i], pts[i + 1], r[i], r[i + 1]));
  return d;
}
export function bounds(pts: V3[], r: number): number[] {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const p of pts)
    for (let a = 0; a < 3; a++) {
      b[a] = Math.min(b[a], p[a] - r);
      b[a + 3] = Math.max(b[a + 3], p[a] + r);
    }
  return b;
}
export function growBox(b: number[], o: number[]) {
  for (let a = 0; a < 3; a++) {
    b[a] = Math.min(b[a], o[a]);
    b[a + 3] = Math.max(b[a + 3], o[a + 3]);
  }
  return b;
}

// ====================================================================== dense sculpting grid
export class Grid {
  readonly i0: number;
  readonly j0: number;
  readonly k0: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly occ: Uint8Array;
  /** metric origin of the sampled frame (local sculpts: the grid is centred on a pivot) */
  constructor(readonly s: number, box: number[], readonly o: V3 = [0, 0, 0]) {
    this.i0 = Math.floor((box[0] - o[0]) * s) - 2;
    this.j0 = Math.floor((box[1] - o[1]) * s) - 2;
    this.k0 = Math.floor((box[2] - o[2]) * s) - 2;
    this.nx = Math.ceil((box[3] - o[0]) * s) + 3 - this.i0;
    this.ny = Math.ceil((box[4] - o[1]) * s) + 3 - this.j0;
    this.nz = Math.ceil((box[5] - o[2]) * s) + 3 - this.k0;
    this.occ = new Uint8Array(this.nx * this.ny * this.nz);
  }
  X(i: number) {
    return (this.i0 + i) / this.s + this.o[0];
  }
  Y(j: number) {
    return (this.j0 + j + 0.5) / this.s + this.o[1];
  }
  Z(k: number) {
    return (this.k0 + k + 0.5) / this.s + this.o[2];
  }
  fill(f: Field) {
    const { nx, ny, nz, occ } = this;
    for (let k = 1; k < nz - 1; k++) {
      const z = this.Z(k);
      for (let j = 1; j < ny - 1; j++) {
        const y = this.Y(j);
        let n = 1 + nx * (j + ny * k);
        for (let i = 1; i < nx - 1; i++, n++) if (!occ[n] && f(this.X(i), y, z) < 0) occ[n] = 1;
      }
    }
  }
  /** drop stray specks: loose islands of fewer than `min` cells (thin vane tips that sampled apart from their feather) */
  despeckle(min = 10) {
    const { nx, ny, nz, occ } = this;
    const sxy = nx * ny;
    const seen = new Uint8Array(occ.length);
    const comp: number[] = [];
    for (let n0 = 0; n0 < occ.length; n0++) {
      if (!occ[n0] || seen[n0]) continue;
      comp.length = 0;
      comp.push(n0);
      seen[n0] = 1;
      for (let h = 0; h < comp.length && comp.length < min; h++) {
        const n = comp[h];
        for (let dz = -1; dz <= 1; dz++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const q = n + dx + nx * dy + sxy * dz;
              if (q >= 0 && q < occ.length && occ[q] && !seen[q]) {
                seen[q] = 1;
                comp.push(q);
              }
            }
      }
      if (comp.length < min) for (const n of comp) occ[n] = 0;
    }
  }
  /** surface cells get painted with an occupancy normal; interior cells stay plain fill (never meshed) */
  emit(m: VoxelModel, paint: Paint, inner = 0x1a0d08) {
    this.despeckle();
    const { nx, ny, nz, occ } = this;
    const sxy = nx * ny;
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const n = i + nx * (j + ny * k);
          if (!occ[n]) continue;
          let surf = false;
          for (let dz = -1; dz <= 1 && !surf; dz++)
            for (let dy = -1; dy <= 1 && !surf; dy++)
              for (let dx = -1; dx <= 1; dx++)
                if (!occ[n + dx + nx * dy + sxy * dz]) {
                  surf = true;
                  break;
                }
          if (!surf) {
            m.set(this.i0 + i, this.j0 + j, this.k0 + k, inner);
            continue;
          }
          let ax = 0, ay = 0, az = 0;
          for (let dz = -2; dz <= 2; dz++) {
            const kk = k + dz;
            if (kk < 0 || kk >= nz) continue;
            for (let dy = -2; dy <= 2; dy++) {
              const jj = j + dy;
              if (jj < 0 || jj >= ny) continue;
              for (let dx = -2; dx <= 2; dx++) {
                const ii = i + dx;
                if (ii < 0 || ii >= nx) continue;
                if (!occ[ii + nx * (jj + ny * kk)]) {
                  ax += dx;
                  ay += dy;
                  az += dz;
                }
              }
            }
          }
          const l = Math.hypot(ax, ay, az) || 1;
          const v = paint(this.X(i), this.Y(j), this.Z(k), ax / l, ay / l, az / l);
          if (v < 0) continue;
          m.set(this.i0 + i, this.j0 + j, this.k0 + k, v & 0xffffff, v >>> 24 || VF.SOLID);
        }
  }
}
export function sculpt(m: VoxelModel, box: number[], f: Field, paint: Paint, s: number, origin: V3 = [0, 0, 0]) {
  const g = new Grid(s, box, origin);
  g.fill(f);
  g.emit(m, paint);
  return g;
}

// ====================================================================== tones
/** the painted key light from the upper front, used only to group a ramp into planes */
const LK = norm([0.25, 0.9, 0.42]);
export function toneN(r: Ramp5, nx: number, ny: number, nz: number, bias = 0) {
  const l = nx * LK[0] + ny * LK[1] + nz * LK[2] + bias;
  return l > 0.86 ? r.hi : l > 0.45 ? r.lt : l < -0.45 ? r.sh : r.base;
}
/** one tone darker / lighter on the ramp */
export const dnR = (r: Ramp5, c: number) => (c === r.hi ? r.lt : c === r.lt ? r.base : c === r.base ? r.sh : r.dk);
export const upR = (r: Ramp5, c: number) => (c === r.dk ? r.sh : c === r.sh ? r.base : c === r.base ? r.lt : r.hi);

// ====================================================================== feathers
export const K = { SEC: 1, TER: 2, PRI: 3, GC: 4, MC: 5, PC: 6, AL: 7, SCAP: 8, TAIL: 9, CREST: 10, BODY: 11 } as const;
/** paint priority: the higher layer wins where vanes overlap */
const LAYER: Record<number, number> = { 1: 0, 2: 0.5, 3: 0, 4: 2, 5: 3, 6: 2, 7: 4, 8: 3, 9: 0, 10: 1, 11: 1 };
export interface Feather {
  b: V3;
  U: V3;
  V: V3;
  W: V3;
  len: number;
  wid: number;
  th: number;
  bend: number;
  curl: number;
  finger: number;
  kind: number;
  seed: number;
  /** wing segment (0 arm, 1 forearm, 2 hand) */
  seg: number;
  pri: number;
  box: number[];
}
/**
 * one feather rooted at b, growing along dir, its upper face toward n (the vane is laid in the plane
 * across n). bend sweeps the tip sideways (+V), curl lifts it toward n (negative: droops).
 */
export function feather(b: V3, dir: V3, n: V3, len: number, wid: number, th: number, kind: number, seed: number, o: { bend?: number; curl?: number; finger?: number; seg?: number; pri?: number } = {}): Feather {
  const U = norm(dir);
  const V = norm(cross(n, U));
  const W = cross(U, V);
  const bend = o.bend ?? 0, curl = o.curl ?? 0;
  const pts: V3[] = [];
  for (const t of [0, 0.5, 1])
    for (const s of [-1, 1]) pts.push(add(add(add(b, U, len * t), V, s * wid * 0.55 + bend * len * t * t), W, curl * len * t * t));
  return { b, U, V, W, len, wid, th, bend, curl, finger: o.finger ?? 0, kind, seed, seg: o.seg ?? 0, pri: (LAYER[kind] ?? 0) + (o.pri ?? 0), box: bounds(pts, th * 1.6 + wid * 0.1) };
}
/** scratch output of featherD: t along, |v| / half width, u (m along), v (m, signed), w (m, signed), half width (m) */
export const FO = [0, 0, 0, 0, 0, 0];
export function featherD(f: Feather, x: number, y: number, z: number, out?: number[]) {
  const dx = x - f.b[0], dy = y - f.b[1], dz = z - f.b[2];
  const u = dx * f.U[0] + dy * f.U[1] + dz * f.U[2];
  const t = clamp01(u / f.len);
  const v = dx * f.V[0] + dy * f.V[1] + dz * f.V[2] - f.bend * f.len * t * t;
  const w = dx * f.W[0] + dy * f.W[1] + dz * f.W[2] - f.curl * f.len * t * t;
  // outline: a narrow quill, a full vane, a rounded tip; fingers narrow to a slot at the end
  const tip = t > 0.72 ? Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)) : 1;
  let half = f.wid * 0.5 * (0.22 + 0.78 * sstep(0, 0.16, t)) * (0.35 + 0.65 * tip);
  if (f.finger > 0) half *= 1 - 0.5 * f.finger * sstep(0.5, 0.62, t);
  const tw = f.th * (1 - 0.45 * t) + (Math.abs(v) < f.wid * 0.07 ? f.th * 0.35 : 0);
  const du = Math.max(-u, u - f.len), dv = Math.abs(v) - half, dw = Math.abs(w) - tw;
  if (out) {
    out[0] = t;
    out[1] = half > 1e-5 ? Math.abs(v) / half : 1;
    out[2] = u;
    out[3] = v;
    out[4] = w;
    out[5] = half;
  }
  const ox = Math.max(du, 0), oy = Math.max(dv, 0), oz = Math.max(dw, 0);
  return Math.hypot(ox, oy, oz) + Math.min(Math.max(du, dv, dw), 0);
}
export function feathersF(list: Feather[]): Field {
  return (x, y, z) => {
    let d = 1e9;
    for (const f of list) {
      const b = f.box;
      if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
      d = Math.min(d, featherD(f, x, y, z));
    }
    return d;
  };
}
/** the feather that owns a surface cell: of those that contain it, the top layer (FO is filled) */
export function ownFeather(list: Feather[], x: number, y: number, z: number, slack: number): Feather | null {
  let best: Feather | null = null, bp = -1e9, bd = 1e9;
  for (const f of list) {
    const b = f.box;
    if (x < b[0] - slack || y < b[1] - slack || z < b[2] - slack || x > b[3] + slack || y > b[4] + slack || z > b[5] + slack) continue;
    const d = featherD(f, x, y, z);
    if (d > slack) continue;
    const p = f.pri + (d < slack * 0.5 ? 0 : -10);
    if (p > bp || (p === bp && d < bd)) {
      bp = p;
      bd = d;
      best = f;
    }
  }
  if (best) featherD(best, x, y, z, FO);
  return best;
}
/**
 * the designed feather surface, from FO: 0 vane, 1 barb groove, 2 the lit rachis, 3 the dark margin
 * (every exposed edge, so overlapping feathers read one by one), 4 a lit fringe just inside the margin.
 * Barbs run from the shaft toward the tip in a herringbone every `pitch` voxels.
 */
export function featherCode(f: Feather, vs: number, pitch = 3.2): number {
  const t = FO[0], vn = FO[1], u = FO[2], v = FO[3], half = FO[5];
  const edge = half - Math.abs(v);
  if (edge < vs * 0.95 || f.len - u < vs * 0.95) return 3;
  if (Math.abs(v) < vs * 0.55 && t > 0.04 && t < 0.9) return 2;
  if (edge < vs * 1.9 && vn > 0.5) return 4;
  const s = u - Math.abs(v) * 1.25 + (v < 0 ? pitch * vs * 0.5 : 0);
  if (frac(s / (pitch * vs)) < 0.95 / pitch && t > 0.1) return 1;
  return 0;
}

// ====================================================================== wings
export interface WingSpec {
  /** shoulder, elbow, wrist, hand tip (where the outermost primary roots) */
  S: V3;
  E: V3;
  W: V3;
  T: V3;
  /** the dorsal normal (coverts lie on this side) and the trailing direction in the wing plane */
  N: V3;
  back: V3;
  /** secondary length, flight-feather width, vane half-thickness */
  chord: number;
  wid: number;
  th: number;
  nTer: number;
  nSec: number;
  nPri: number;
  /** primary length by index (0 innermost) */
  prim: (i: number) => number;
  /** primary direction: 0 = straight back, 1 = along the hand; inner and outer */
  fan: [number, number];
  /** emargination of the outer primaries (0 none, 1 deep fingers) and how many are fingered */
  finger: number;
  nFinger: number;
  /** leading-edge half-thickness and in-plane depth at the shoulder, wrist and tip */
  edgeT: [number, number, number];
  edgeD: [number, number, number];
  /** scapular length (0 none) */
  scap: number;
  /** droop of the flight feathers toward -N */
  droop: number;
  seed: number;
}
export interface Wing {
  feathers: Feather[];
  edge: { f: Field; at(x: number, y: number, z: number): [number, number, number, number] };
  /** the leading edge's points (S, the bowed mid, W, T) */
  le: V3[];
}
export function buildWing(w: WingSpec): Wing {
  const { S, E, W, T, N, back, chord, wid, th } = w;
  const fs: Feather[] = [];
  const hand = norm(sub(T, W));
  const leMid = add(lerp3(S, W, 0.5), back, -0.06 * chord);
  const le: V3[] = [S, leMid, W, lerp3(W, T, 0.55), T];
  // the leading edge: a thick, curved aerofoil pad over the arm and hand bones
  const ED = (t: number) => (t < 0.5 ? w.edgeD[0] + (w.edgeD[1] - w.edgeD[0]) * (t / 0.5) : w.edgeD[1] + (w.edgeD[2] - w.edgeD[1]) * ((t - 0.5) / 0.5));
  const ET = (t: number) => (t < 0.5 ? w.edgeT[0] + (w.edgeT[1] - w.edgeT[0]) * (t / 0.5) : w.edgeT[1] + (w.edgeT[2] - w.edgeT[1]) * ((t - 0.5) / 0.5));
  const cl: V3[] = le.map((p, i) => add(p, back, ED(i / (le.length - 1)) * 0.5));
  const edge = loft(cl, ET, (t) => ED(t) * 0.62, { ref: N, n: 2.2, N: 40 });
  const along = (a: V3, b: V3) => norm(sub(b, a));
  const dn = -w.droop;
  // tertials and secondaries: hung behind the arm and forearm, their roots under the greater coverts
  const rows: { a: V3; b: V3; n: number; seg: number; l0: number; l1: number; turn0: number; turn1: number; kind: number }[] = [
    { a: S, b: E, n: w.nTer, seg: 0, l0: chord * 1.02, l1: chord * 0.96, turn0: -0.32, turn1: -0.06, kind: K.TER },
    { a: E, b: W, n: w.nSec, seg: 1, l0: chord * 0.97, l1: chord, turn0: -0.04, turn1: 0.12, kind: K.SEC },
  ];
  for (const r of rows) {
    const ax = along(r.a, r.b), L = Math.hypot(...sub(r.b, r.a));
    const sp = L / Math.max(1, r.n);
    for (let i = 0; i < r.n; i++) {
      const s = (i + 0.5) / r.n;
      const bone = lerp3(r.a, r.b, s);
      const turn = r.turn0 + (r.turn1 - r.turn0) * s;
      const dir = norm(add(back, ax, turn));
      const L1 = r.l0 + (r.l1 - r.l0) * s + (h3(i, r.seg, 1, w.seed) - 0.5) * chord * 0.05;
      const k = r.kind;
      fs.push(feather(add(add(bone, back, ED(r.seg * 0.25 + s * 0.25) * 0.55), N, -th * 0.4 + i * th * 0.04), dir, N, L1, Math.max(sp * 1.75, wid * (k === K.TER ? 1.15 : 1)), th, k, w.seed + r.seg * 40 + i, { curl: dn, bend: -0.03, seg: r.seg, pri: i * 0.01 }));
      // greater coverts: one per flight feather, over its root
      fs.push(feather(add(add(bone, back, ED(r.seg * 0.25 + s * 0.25) * 0.3), N, th * 1.7), dir, N, L1 * 0.4, Math.max(sp * 1.6, wid * 0.9), th * 0.9, K.GC, w.seed + 100 + r.seg * 40 + i, { curl: dn * 0.6, seg: r.seg, pri: i * 0.01 }));
      // median coverts: every other one, a row nearer the edge
      if (i % 2 === 0) fs.push(feather(add(add(bone, back, ED(r.seg * 0.25 + s * 0.25) * 0.05), N, th * 3.1), dir, N, L1 * 0.24, Math.max(sp * 2.4, wid * 0.8), th * 0.85, K.MC, w.seed + 200 + r.seg * 40 + i, { curl: dn * 0.4, seg: r.seg, pri: i * 0.01 }));
    }
  }
  // primaries: fanned from back toward the hand axis, longest near the tip
  const hl = Math.hypot(...sub(T, W));
  for (let i = 0; i < w.nPri; i++) {
    const s = w.nPri > 1 ? i / (w.nPri - 1) : 0;
    const root = add(add(lerp3(W, T, 0.08 + 0.92 * s), back, ED(0.5 + s * 0.5) * 0.35), N, -th * 0.4 - (w.nPri - i) * th * 0.04);
    const fan = w.fan[0] + (w.fan[1] - w.fan[0]) * s;
    const dir = norm(lerp3(back, hand, fan));
    const fing = i >= w.nPri - w.nFinger ? w.finger * (0.6 + 0.4 * ((i - (w.nPri - w.nFinger)) / Math.max(1, w.nFinger - 1))) : 0;
    const L1 = w.prim(i);
    fs.push(feather(root, dir, N, L1, wid * (1 - fing * 0.12), th, K.PRI, w.seed + 300 + i, { curl: dn * (1 - fing) + fing * 0.06, bend: -0.03 - fing * 0.03, finger: fing, seg: 2, pri: -i * 0.01 }));
    // primary coverts
    fs.push(feather(add(add(root, back, -ED(0.5 + s * 0.5) * 0.15), N, th * 1.8), dir, N, L1 * 0.34, wid * 0.95, th * 0.9, K.PC, w.seed + 340 + i, { curl: dn * 0.5, seg: 2, pri: -i * 0.01 }));
  }
  // the alula: three small feathers at the wrist, along the leading edge
  for (let i = 0; i < 3; i++) fs.push(feather(add(add(W, N, th * 3.2 + i * th * 0.5), back, -ED(0.5) * 0.2), norm(add(hand, back, 0.15 + i * 0.12)), N, hl * (0.32 + i * 0.07), wid * 0.6, th * 0.8, K.AL, w.seed + 380 + i, { seg: 2 }));
  // scapulars: a cape of long feathers over the wing root
  if (w.scap > 0) {
    const ax = along(S, E);
    for (let i = 0; i < 5; i++) {
      const s = i / 4;
      fs.push(feather(add(add(S, ax, -w.scap * 0.12 + s * w.scap * 0.35), N, th * (4 + i * 0.3)), norm(add(back, ax, -0.25 + s * 0.3)), N, w.scap * (1 - s * 0.25), wid * 1.25, th, K.SCAP, w.seed + 400 + i, { curl: dn * 0.4, seg: 0, pri: i * 0.02 }));
    }
  }
  return { feathers: fs, edge, le };
}
/** the wing's feathers for one rig segment (seg numbers in `segs`) */
export const wingSeg = (w: Wing, segs: number[]) => w.feathers.filter((f) => segs.includes(f.seg));

// ====================================================================== surface patterns (metres in, codes out)
/**
 * contour feathers: staggered rows of round-tipped feathers flowing toward -b, `w` x `h` voxels.
 * 1 = the dark tip edge, 2 = the lit shaft, 3 = a bar near the tip (barred plumage)
 */
export function scallop(a: number, b: number, vs: number, w = 4, h = 4, bar = false): number {
  const B = b / vs, row = Math.floor(B / h), fb = B - row * h;
  const A = a / vs + (row & 1) * w * 0.5, fa = A - Math.floor(A / w) * w - w / 2;
  const edge = ((fa * fa) / ((w * w) / 4)) * h * 0.45;
  if (fb >= edge && fb < edge + 1) return 1;
  if (bar && fb >= edge + 1 && fb < edge + 2 && Math.abs(fa) < w * 0.3) return 3;
  if (Math.abs(fa) < 0.5 && fb > edge + 1.5 && fb < h - 0.3) return 2;
  return 0;
}
/** scutes: rows of `h` tall plates, `w` wide, staggered; 1 = a gap line, 2 = the plate's lit top lip */
export function scute(a: number, b: number, vs: number, w = 4, h = 3): number {
  const B = b / vs, row = Math.floor(B / h), fb = B - row * h;
  const A = a / vs + (row & 1) * w * 0.5, fa = A - Math.floor(A / w) * w;
  if (fb < 1 || fa < 1) return 1;
  if (fb >= h - 1) return 2;
  return 0;
}
/** skin folds round a neck or limb: wavy rings every `p` voxels; 1 = the crease, 2 = the lit lip above it */
export function folds(b: number, ang: number, vs: number, p = 3, wav = 0.8): number {
  const B = b / vs + Math.sin(ang * 3) * wav + Math.sin(ang * 7 + 1) * wav * 0.4;
  const f = B - Math.floor(B / p) * p;
  return f < 1 ? 1 : f < 2 ? 2 : 0;
}
