// HD asset kit (ASSET-AUDIT pass): small shared helpers for the high-resolution rebuilds of
// pickups, boards, desert props and small creatures. Shapes are authored directly on the final
// fine grid (no resampling), surfaces get structured material texture (grain, weave, chitin,
// patina) from a few tones per material so the greedy mesher still merges long runs, and the
// renderer's AO, VoxelDetail pixel layer and the wear pass (models/wear.ts) do the rest.
import { VoxelModel, VF, mix, mulRGB } from '../../engine/voxel/VoxelModel';
import { hash3, noise } from '../../engine/math/rand';
import type { Ramp } from './style';

export type V3 = [number, number, number];
export type Mat = (x: number, y: number, z: number) => number;

/** a material library ColorFn (may return null) as a total Mat */
export const M = (f: (x: number, y: number, z: number) => number | null): Mat => (x, y, z) => f(x, y, z) ?? 0;
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const sst = (a: number, b: number, t: number) => {
  const k = clamp01((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** seeded simplex (-1..1) */
export const n3 = (x: number, y: number, z: number, seed = 0) => noise.n3(x + seed * 31.7, y - seed * 17.3, z + seed * 7.91);
/** seeded 3-octave fbm (-1..1) */
export function fbm(x: number, y: number, z: number, seed = 0) {
  return (n3(x, y, z, seed) + 0.5 * n3(x * 2.03, y * 2.03, z * 2.03, seed + 3) + 0.25 * n3(x * 4.1, y * 4.1, z * 4.1, seed + 6)) / 1.75;
}
/** quantised pick from a dark -> light tone list */
export function pick(t: readonly number[], v: number) {
  return t[Math.max(0, Math.min(t.length - 1, Math.floor(clamp01(v) * t.length)))];
}
export const rampT = (r: Ramp) => [r.dark, r.shade, r.base, r.hi];
/** five tones from one colour: cool deep shade to warm light */
export function tones5(base: number, spread = 0.22) {
  const warm = 0xfff2d8, cool = 0x2a2238;
  return [mix(base, cool, spread * 1.9), mix(base, cool, spread * 0.9), base, mix(base, warm, spread * 0.8), mix(base, warm, spread * 1.6)];
}

// ----------------------------------------------------------------- metals (flag with VF.METAL)
const GOLD_T = [0x6e4610, 0xa8701c, 0xd49a2a, 0xf0c048, 0xfff0a6];
const SILVER_T = [0x5a5e66, 0x868b94, 0xaab0b8, 0xcdd2d8, 0xf0f3f6];
const STEEL_T = [0x2e3036, 0x44474e, 0x5c6068, 0x7a7e86, 0xa2a6ae];
/** polished gold: broad soft sheen bands, darker tarnish in a few blooms */
export function goldM(seed = 0, polish = 0.6): Mat {
  return (x, y, z) => {
    const s = fbm(x * 0.09, y * 0.09, z * 0.09, seed);
    const t = n3(x * 0.25, y * 0.25, z * 0.25, seed + 2);
    if (t < -0.62) return GOLD_T[1];
    return pick(GOLD_T, 0.5 + s * 0.6 + (t > 0.5 ? polish * 0.25 : 0));
  };
}
export function silverM(seed = 0): Mat {
  return (x, y, z) => {
    const s = fbm(x * 0.1, y * 0.1, z * 0.1, seed);
    if (n3(x * 0.3, y * 0.3, z * 0.3, seed + 4) < -0.6) return SILVER_T[1];
    return pick(SILVER_T, 0.55 + s * 0.6);
  };
}
/** blued / brushed steel, brush lines along `axis` */
export function steelM(seed = 0, axis: 0 | 1 | 2 = 2): Mat {
  return (x, y, z) => {
    const a = axis === 0 ? x : axis === 1 ? y : z, u = axis === 0 ? y : x, v = axis === 2 ? y : z;
    const brush = n3(a * 0.04, u * 0.9, v * 0.9, seed);
    return pick(STEEL_T, 0.5 + brush * 0.45 + fbm(x * 0.08, y * 0.08, z * 0.08, seed + 1) * 0.3);
  };
}

// ----------------------------------------------------------------- shape helpers (voxel coords)
/** visit every voxel centre in a box */
export function each(lo: V3, hi: V3, fn: (x: number, y: number, z: number) => void) {
  for (let x = Math.floor(lo[0]); x <= Math.ceil(hi[0]); x++)
    for (let y = Math.floor(lo[1]); y <= Math.ceil(hi[1]); y++) for (let z = Math.floor(lo[2]); z <= Math.ceil(hi[2]); z++) fn(x, y, z);
}
/** ellipsoid (voxel centres within radii r of c) */
export function ell(m: VoxelModel, c: V3, r: V3, col: Mat | number, flags: number = VF.SOLID, keep?: (x: number, y: number, z: number) => boolean) {
  each([c[0] - r[0] - 1, c[1] - r[1] - 1, c[2] - r[2] - 1], [c[0] + r[0] + 1, c[1] + r[1] + 1, c[2] + r[2] + 1], (x, y, z) => {
    const dx = (x - c[0]) / r[0], dy = (y - c[1]) / r[1], dz = (z - c[2]) / r[2];
    if (dx * dx + dy * dy + dz * dz > 1 || (keep && !keep(x, y, z))) return;
    m.set(x, y, z, typeof col === 'number' ? col : col(x, y, z), flags);
  });
  return m;
}
/** tapered capsule a -> b */
export function cap(m: VoxelModel, a: V3, b: V3, ra: number, rb: number, col: Mat | number, flags: number = VF.SOLID) {
  const R = Math.max(ra, rb) + 1;
  const ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9;
  each([Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.min(a[2], b[2]) - R], [Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R, Math.max(a[2], b[2]) + R], (x, y, z) => {
    let t = ((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / L2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const r = ra + (rb - ra) * t;
    const dx = x - a[0] - ab[0] * t, dy = y - a[1] - ab[1] * t, dz = z - a[2] - ab[2] * t;
    if (dx * dx + dy * dy + dz * dz <= r * r) m.set(x, y, z, typeof col === 'number' ? col : col(x, y, z), flags);
  });
  return m;
}
/** capsule chain through pts, radius r(t) along the whole length */
export function tube(m: VoxelModel, pts: V3[], r: (t: number) => number, col: Mat | number, flags: number = VF.SOLID) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const tot = L[L.length - 1] || 1;
  for (let i = 1; i < pts.length; i++) cap(m, pts[i - 1], pts[i], r(L[i - 1] / tot), r(L[i] / tot), col, flags);
  return m;
}
/** Catmull-Rom through pts, n samples per span */
export function spline(pts: V3[], n = 6): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([f(0), f(1), f(2)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/** repaint every voxel whose colour is `tag` with mat (flags kept unless given) */
export function paintTag(m: VoxelModel, tag: number, mat: Mat, flags?: number) {
  const todo: [number, number, number, number][] = [];
  m.forEach((x, y, z, c, f) => {
    if (c === tag) todo.push([x, y, z, f]);
  });
  for (const [x, y, z, f] of todo) m.set(x, y, z, mat(x, y, z), flags ?? f);
  return m;
}
/** hollow a solid model down to a `keep`-voxel shell (fewer voxels, same mesh) */
export function hollow(m: VoxelModel, keep = 2) {
  const del: [number, number, number][] = [];
  m.forEach((x, y, z) => {
    for (let d = 1; d <= keep; d++)
      if (!m.has(x + d, y, z) || !m.has(x - d, y, z) || !m.has(x, y + d, z) || !m.has(x, y - d, z) || !m.has(x, y, z + d) || !m.has(x, y, z - d)) return;
    del.push([x, y, z]);
  });
  for (const [x, y, z] of del) m.del(x, y, z);
  return m;
}
/** soft hand shading: open undersides a step darker, exposed top rims a step lighter (keeps eyes / glow) */
export function softShade(m: VoxelModel, under = 0.88, top = 1.07) {
  const todo: [number, number, number, number, number][] = [];
  m.forEach((x, y, z, c, f) => {
    if (f & (VF.GLOW | VF.EMISSIVE)) return;
    if (!m.has(x, y - 1, z)) todo.push([x, y, z, mulRGB(c, under), f]);
    else if (!m.has(x, y + 1, z) && (!m.has(x + 1, y, z) || !m.has(x - 1, y, z) || !m.has(x, y, z + 1) || !m.has(x, y, z - 1))) todo.push([x, y, z, mulRGB(c, top), f]);
  });
  for (const [x, y, z, c, f] of todo) m.set(x, y, z, c, f);
  return m;
}
/** mirror a model across the x = 0 voxel plane (index x -> -1 - x) */
export function mirrorX(src: VoxelModel, name: string) {
  const o = new VoxelModel(name);
  src.forEach((x, y, z, c, f) => o.set(-1 - x, y, z, c, f));
  return o;
}
export const h3 = hash3;
export { VF, mix, mulRGB, VoxelModel };
