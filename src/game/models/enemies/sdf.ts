// The SDF sculpt kit shared by the HD bosses (Sethos, the Pharaoh, the Dust Marshal): signed distance
// fields in metres (ellipsoids, round cones, rounded boxes, superellipse lofts along a curve, smooth
// unions), a block rasteriser that fills a part's voxels with a paint function (surface normal and
// depth in hand), carve/repaint passes, and the painted key light that groups tones into planes.
// The art rules this serves are in models/CONTRACT.md ("Character and boss art rules").
import { VF } from './real/sculpt';
import type { M3, Sc } from './real/sculpt';

export type V = M3;
export type F = (x: number, y: number, z: number) => number;
export type Paint = (x: number, y: number, z: number, n: V, d: number) => number | null;


// ====================================================================== maths
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const nrm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const L3 = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const fx = (p: V, s: number): V => [p[0] * s, p[1], p[2]];
export const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const frac = (v: number) => v - Math.floor(v);
export const tri = (u: number) => Math.abs(2 * frac(u) - 1);
export function smin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** R = Ry(r[1]) Rx(r[0]) Rz(r[2]) as a row-major 3x3 */
export function rotM(r: V): number[] {
  const cx = Math.cos(r[0]), sx = Math.sin(r[0]), cy = Math.cos(r[1]), sy = Math.sin(r[1]), cz = Math.cos(r[2]), sz = Math.sin(r[2]);
  const A = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  const B = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Cm = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const mm = (P: number[], Q: number[]) => {
    const o: number[] = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(P[i * 3] * Q[j] + P[i * 3 + 1] * Q[3 + j] + P[i * 3 + 2] * Q[6 + j]);
    return o;
  };
  return mm(Cm, mm(B, A));
}

// ====================================================================== SDF primitives (metres)
/** an SDF that knows a bounding sphere, so unions can skip it when it cannot matter */
export type FB = F & { bc?: V; br?: number };
export function bound(f: F, c: V, r: number): FB {
  const g = f as FB;
  g.bc = c;
  g.br = r;
  return g;
}
export function ellF(c: V, r: V, rot?: V): F {
  const [cx, cy, cz] = c, [rx, ry, rz] = r;
  const M = rot ? rotM(rot) : null;
  const rm = Math.min(rx, ry, rz);
  const fn: F = (x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    if (M) {
      const qx = M[0] * px + M[3] * py + M[6] * pz, qy = M[1] * px + M[4] * py + M[7] * pz, qz = M[2] * px + M[5] * py + M[8] * pz;
      px = qx;
      py = qy;
      pz = qz;
    }
    const ax = px / rx, ay = py / ry, az = pz / rz, bx = ax / rx, by = ay / ry, bz = az / rz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    return k1 < 1e-9 ? -rm : (k0 * (k0 - 1)) / k1;
  };
  return bound(fn, c, Math.max(rx, ry, rz));
}
/** round cone a -> b, radius r0 -> r1 */
export function capF(a: V, b: V, r0: number, r1: number): F {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const L2 = bx * bx + by * by + bz * bz || 1e-9;
  const fn: F = (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * bx + py * by + pz * bz) / L2, 0, 1);
    const qx = px - bx * t, qy = py - by * t, qz = pz - bz * t;
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - (r0 + (r1 - r0) * t);
  };
  return bound(fn, L3(a, b, 0.5), Math.sqrt(L2) / 2 + Math.max(r0, r1));
}
/** rounded box (centre, half extents, corner radius), optional rotation */
export function boxF(c: V, h: V, r: number, rot?: V): F {
  const M = rot ? rotM(rot) : null;
  return (x, y, z) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2];
    if (M) {
      const qx = M[0] * px + M[3] * py + M[6] * pz, qy = M[1] * px + M[4] * py + M[7] * pz, qz = M[2] * px + M[5] * py + M[8] * pz;
      px = qx;
      py = qy;
      pz = qz;
    }
    const qx = Math.abs(px) - h[0] + r, qy = Math.abs(py) - h[1] + r, qz = Math.abs(pz) - h[2] + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
}
export interface Loft {
  f: F;
  /** [t along the curve 0..1, u across (side), v across (up), w along the tangent past the ends] */
  at(x: number, y: number, z: number): [number, number, number, number];
}
/** a superellipse section swept along a Catmull-Rom curve (snouts, jaws, ears, tails) */
export function loft(pts: V[], W: (t: number) => number, H: (t: number) => number, o: { ref?: V; n?: number; wedge?: number; N?: number } = {}): Loft {
  const N = o.N ?? 44;
  const Px = new Float64Array(N), Py = new Float64Array(N), Pz = new Float64Array(N);
  const T: V[] = [], S: V[] = [], U: V[] = [], L = new Float64Array(N);
  const P = (k: number) => pts[clamp(k, 0, pts.length - 1)];
  for (let i = 0; i < N; i++) {
    const g = (i / (N - 1)) * (pts.length - 1);
    const k = Math.min(pts.length - 2, Math.floor(g)), t = g - k;
    const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
    const cr = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t);
    Px[i] = cr(0);
    Py[i] = cr(1);
    Pz[i] = cr(2);
  }
  const ref = o.ref ?? [1, 0, 0];
  let maxR = 0;
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
    const t = nrm([Px[b] - Px[a], Py[b] - Py[a], Pz[b] - Pz[a]]);
    const s = nrm(sub(ref, mul(t, dot(ref, t))));
    T.push(t);
    S.push(s);
    U.push(cross(t, s));
    if (i > 0) L[i] = L[i - 1] + Math.hypot(Px[i] - Px[i - 1], Py[i] - Py[i - 1], Pz[i] - Pz[i - 1]);
    maxR = Math.max(maxR, W(i / (N - 1)) * 1.4, H(i / (N - 1)) * 1.4);
  }
  const Lt = L[N - 1] || 1e-6;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < N; i++) {
    x0 = Math.min(x0, Px[i]);
    y0 = Math.min(y0, Py[i]);
    z0 = Math.min(z0, Pz[i]);
    x1 = Math.max(x1, Px[i]);
    y1 = Math.max(y1, Py[i]);
    z1 = Math.max(z1, Pz[i]);
  }
  x0 -= maxR;
  y0 -= maxR;
  z0 -= maxR;
  x1 += maxR;
  y1 += maxR;
  z1 += maxR;
  const n = o.n ?? 2;
  const near = (x: number, y: number, z: number) => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < N; i++) {
      const dx = x - Px[i], dy = y - Py[i], dz = z - Pz[i];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bd) {
        bd = d2;
        bi = i;
      }
    }
    return bi;
  };
  const at = (x: number, y: number, z: number): [number, number, number, number] => {
    const i = near(x, y, z);
    const d: V = [x - Px[i], y - Py[i], z - Pz[i]];
    const w = dot(d, T[i]);
    const t = (L[i] + w) / Lt;
    return [clamp(t, 0, 1), dot(d, S[i]), dot(d, U[i]), t < 0 ? t * Lt : t > 1 ? (t - 1) * Lt : 0];
  };
  const f: F = (x, y, z) => {
    const ex = Math.max(x0 - x, 0, x - x1), ey = Math.max(y0 - y, 0, y - y1), ez = Math.max(z0 - z, 0, z - z1);
    if (ex + ey + ez > 0) return Math.sqrt(ex * ex + ey * ey + ez * ez) + 0.02;
    const [t, u, v, e] = at(x, y, z);
    const h = H(t);
    let w = W(t);
    if (o.wedge) w *= 1 - o.wedge * clamp(v / h, -1, 1);
    const q = Math.pow(Math.pow(Math.abs(u) / w, n) + Math.pow(Math.abs(v) / h, n), 1 / n);
    const ds = (q - 1) * Math.min(w, h);
    return e !== 0 ? Math.max(ds, Math.abs(e)) : ds;
  };
  return { f, at };
}
export function Un(k: number, fs: F[]): F {
  const B = fs as FB[];
  const fn: F = (x, y, z) => {
    let d = B[0](x, y, z);
    for (let i = 1; i < B.length; i++) {
      const g = B[i];
      if (g.bc) {
        const dx = x - g.bc[0], dy = y - g.bc[1], dz = z - g.bc[2];
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) - g.br! > d + k) continue;
      }
      d = smin(d, g(x, y, z), k);
    }
    return d;
  };
  return fn;
}
/** a frame: world point -> local point about pivot c (rotation R^T) */
export function toLocal(c: V, rot: V) {
  const M = rotM(rot);
  return (x: number, y: number, z: number): V => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    return [M[0] * px + M[3] * py + M[6] * pz, M[1] * px + M[4] * py + M[7] * pz, M[2] * px + M[5] * py + M[8] * pz];
  };
}
export function toWorld(c: V, rot: V) {
  const M = rotM(rot);
  return (q: V): V => [c[0] + M[0] * q[0] + M[1] * q[1] + M[2] * q[2], c[1] + M[3] * q[0] + M[4] * q[1] + M[5] * q[2], c[2] + M[6] * q[0] + M[7] * q[1] + M[8] * q[2]];
}

// ====================================================================== rasteriser
export type Box = [V, V];
export function grad(f: F, x: number, y: number, z: number, e: number): V {
  const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  return [gx / l, gy / l, gz / l];
}
/** fill every voxel of `box` inside f with paint(p, surface normal, depth); fl = voxel flags.
 *  Works in 4x4x4 blocks: a block whose centre is clearly outside is skipped, and one deep inside
 *  is filled solid in one colour without evaluating f per voxel. Parts stay solid on purpose: a
 *  hollowed part leaves sealed cavities whose walls the mesher still turns into hidden triangles. */
export function rast(s: Sc, box: Box, f: F, paint: Paint, fl: number | ((c: number, x: number, y: number, z: number) => number) = 0, only?: (x: number, y: number, z: number) => boolean) {
  const vs = s.vs, B = 4, bR = 2.6 * vs * 1.25 + vs * 0.5;
  const [lo, hi] = box;
  const i0 = s.i(lo[0]), i1 = s.i(hi[0]), j0 = s.i(lo[1]), j1 = s.i(hi[1]), k0 = s.i(lo[2]), k1 = s.i(hi[2]);
  for (let bi = i0; bi <= i1; bi += B)
    for (let bj = j0; bj <= j1; bj += B)
      for (let bk = k0; bk <= k1; bk += B) {
        const dc = f((bi + 2) * vs, (bj + 2) * vs, (bk + 2) * vs);
        if (dc > bR) continue;
        if (dc < -bR - 0.16) {
          const c = paint((bi + 2) * vs, (bj + 2) * vs, (bk + 2) * vs, [0, 1, 0], dc);
          if (c === null) continue;
          const flags = typeof fl === 'number' ? fl : fl(c, (bi + 2) * vs, (bj + 2) * vs, (bk + 2) * vs);
          for (let i = bi; i < Math.min(bi + B, i1 + 1); i++)
            for (let j = bj; j < Math.min(bj + B, j1 + 1); j++)
              for (let k = bk; k < Math.min(bk + B, k1 + 1); k++) if (!only || only((i + 0.5) * vs, (j + 0.5) * vs, (k + 0.5) * vs)) s.m.set(i, j, k, c, flags || undefined);
          continue;
        }
        for (let i = bi; i < Math.min(bi + B, i1 + 1); i++) {
          const x = (i + 0.5) * vs;
          for (let j = bj; j < Math.min(bj + B, j1 + 1); j++) {
            const y = (j + 0.5) * vs;
            for (let k = bk; k < Math.min(bk + B, k1 + 1); k++) {
              const z = (k + 0.5) * vs;
              const d = f(x, y, z);
              if (d > 0) continue;
              if (only && !only(x, y, z)) continue;
              const n: V = d > -vs * 2.4 ? grad(f, x, y, z, vs * 0.8) : [0, 1, 0];
              const c = paint(x, y, z, n, d);
              if (c === null) continue;
              const flags = typeof fl === 'number' ? fl : fl(c, x, y, z);
              s.m.set(i, j, k, c, flags || undefined);
            }
          }
        }
      }
}
/** carve voxels inside f */
export function carve(s: Sc, box: Box, f: F) {
  const vs = s.vs;
  for (let i = s.i(box[0][0]); i <= s.i(box[1][0]); i++)
    for (let j = s.i(box[0][1]); j <= s.i(box[1][1]); j++)
      for (let k = s.i(box[0][2]); k <= s.i(box[1][2]); k++) if (f((i + 0.5) * vs, (j + 0.5) * vs, (k + 0.5) * vs) <= 0) s.m.del(i, j, k);
}
/** repaint existing voxels where pred holds */
export function repaint(s: Sc, pred: (x: number, y: number, z: number) => boolean, col: (x: number, y: number, z: number, c: number) => number | null, fl?: number) {
  const vs = s.vs;
  const todo: [number, number, number, number, number][] = [];
  s.m.forEach((i, j, k, c, f) => {
    const x = (i + 0.5) * vs, y = (j + 0.5) * vs, z = (k + 0.5) * vs;
    if (!pred(x, y, z)) return;
    const n = col(x, y, z, c);
    if (n !== null) todo.push([i, j, k, n, fl ?? f]);
  });
  for (const [i, j, k, c, f] of todo) s.m.set(i, j, k, c, f);
}
export const boxAround = (c: V, r: number | V): Box => {
  const R: V = typeof r === 'number' ? [r, r, r] : r;
  return [sub(c, R), add(c, R)];
};

/** integer hash -> 0..1 */
export function ihash(x: number, y: number, z: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** shattered-statue facets: [distance to the nearest fracture, the facet's hash] */
export function facets(x: number, y: number, z: number, cell: number): [number, number] {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell), gz = Math.floor(z / cell);
  let d1 = Infinity, d2 = Infinity, id = 0;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const h = ihash(gx + i, gy + j, gz + k);
        const px = (gx + i + 0.15 + 0.7 * h) * cell, py = (gy + j + 0.15 + 0.7 * frac(h * 7.13)) * cell, pz = (gz + k + 0.15 + 0.7 * frac(h * 13.7)) * cell;
        const d = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = h;
        } else if (d < d2) d2 = d;
      }
  return [(Math.sqrt(d2) - Math.sqrt(d1)) / 2, id];
}

export interface Ramp {
  hi: number;
  lt: number;
  base: number;
  sh: number;
  dk: number;
}
/** the painted light: a soft key from the upper front, used only to group values into planes */
export const LD = nrm([0.25, 0.9, 0.42]);
export function tone(r: Ramp, n: V, bias = 0) {
  const l = dot(n, LD) + bias;
  return l > 0.9 ? r.hi : l > 0.52 ? r.lt : l < -0.4 ? r.sh : r.base;
}
export const metal = (r: Ramp) => (_x: number, _y: number, _z: number, n: V) => tone(r, n, 0.08);
export const METAL = VF.SOLID | VF.METAL;
export const GLOW = VF.SOLID | VF.EMISSIVE | VF.GLOW;
