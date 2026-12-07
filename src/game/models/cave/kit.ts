// Shared sculpting tools for the sand cave (models/cave/*), on the SDF sculpt kit (enemies/sdf.ts):
//  - faceted crystals: hexagonal prisms with a pyramidal termination, each facet one flat tone from
//    the painted key light, lit facet edges, and inner growth bands that glow (horizontal rings up the
//    prism, nested triangles on the tip facets), rooted in rock, flesh or shell;
//  - crystal sprays (a spire with leaning satellites) and their union;
//  - a 2D polygon distance for membranes and sheets, scalloped edges;
//  - jointed limb chains (round cones with knuckles) that report where along the limb a point is.
// Art rules: models/CONTRACT.md, "Character and boss art rules" (rule 4: designed texture, 2-3 tones
// per material, no per-voxel speckle).
import { VF, mix, hash3 } from '../enemies/real/rk';
import type { Sc } from '../enemies/real/rk';
import { type V, type F, type Paint, type Box, nrm, cross, dot, sub, add, mul, clamp, frac, LD, smin, capF, ellF, L3 } from '../enemies/sdf';

export interface CrystalPal {
  /** shadowed facets and the buried root */
  deep: number;
  /** facets turned half away from the light */
  mid: number;
  /** lit facets and facet edges (glows) */
  light: number;
  /** growth bands and the tip (glows) */
  core: number;
}

export const CRYSTAL: Record<'cyan' | 'violet' | 'teal' | 'rose', CrystalPal> = {
  cyan: { deep: 0x124a66, mid: 0x1a86ae, light: 0x5cd6f4, core: 0xc8f8ff },
  violet: { deep: 0x34185e, mid: 0x6a36b4, light: 0xb08cf0, core: 0xeedcff },
  teal: { deep: 0x0e4440, mid: 0x168e80, light: 0x66e0c6, core: 0xd2fff2 },
  rose: { deep: 0x521a3e, mid: 0xa0406e, light: 0xf28cbc, core: 0xffe0f0 },
};
const CRY_GLOW = new Set<number>();
const CRY_SOFT = new Set<number>();
for (const p of Object.values(CRYSTAL)) {
  CRY_GLOW.add(p.light).add(p.core);
  CRY_SOFT.add(p.deep).add(p.mid);
}
/** voxel flags for a crystal colour (0 when it is not one) */
export const cryFlags = (c: number) => (CRY_GLOW.has(c) ? VF.SOLID | VF.EMISSIVE | VF.SOFTAO : CRY_SOFT.has(c) ? VF.SOLID | VF.SOFTAO : 0);

export interface Cry {
  f: F;
  paint: Paint;
  c: V;
  R: number;
}

/**
 * One crystal growing from `base` along `dir`: `len` long, `r` across the flats. The root sinks a
 * little below `base` so it reads as grown out of whatever it sits in.
 */
export function crystalS(base: V, dir: V, len: number, r: number, pal: CrystalPal, vs: number, o: { tip?: number; twist?: number; seed?: number } = {}): Cry {
  const d = nrm(dir);
  const ref: V = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u0 = nrm(cross(d, ref)), w0 = cross(d, u0);
  const seed = o.seed ?? 0;
  const tw = o.twist ?? hash3(seed * 7 + 1, 3, 5) * 1.05;
  const U = add(mul(u0, Math.cos(tw)), mul(w0, Math.sin(tw))), W = sub(mul(w0, Math.cos(tw)), mul(u0, Math.sin(tw)));
  const tipLen = len * (o.tip ?? 0.3), L0 = len - tipLen;
  const S3 = Math.sqrt(3) / 2;
  const P = 6 + Math.floor(hash3(seed, 11, 2) * 3);
  const loc = (x: number, y: number, z: number) => {
    const q: V = [x - base[0], y - base[1], z - base[2]];
    const t = dot(q, d), a = dot(q, U), b = dot(q, W);
    const hx = Math.max(Math.abs(a), Math.abs(a * 0.5 + b * S3), Math.abs(a * 0.5 - b * S3));
    const rr = r * (1 - (0.1 * Math.max(0, t)) / len);
    return { t, a, b, hx, rr };
  };
  const kT = 1 / Math.sqrt(1 + (r / tipLen) ** 2);
  const f: F = (x, y, z) => {
    const { t, hx, rr } = loc(x, y, z);
    const side = hx - rr;
    const tip = (hx / rr + (t - L0) / tipLen - 1) * rr * kT;
    return Math.max(side, tip, -t - r * 0.6);
  };
  const paint: Paint = (x, y, z) => {
    const { t, a, b, hx, rr } = loc(x, y, z);
    if (t < len * 0.08) return pal.deep;
    const ang = Math.atan2(b, a);
    const sec = Math.round(ang / (Math.PI / 3));
    const fa = sec * (Math.PI / 3), da = Math.abs(ang - fa);
    const rad = Math.hypot(a, b);
    const Nf = add(mul(U, Math.cos(fa)), mul(W, Math.sin(fa)));
    const onTip = t > L0 && hx / rr + (t - L0) / tipLen > 0.93;
    const N = onTip ? nrm(add(mul(Nf, 1 / rr), mul(d, 1 / tipLen))) : Nf;
    const l = dot(N, LD);
    // facet edges (corners of the hexagon, ridges of the termination) catch the light
    if ((Math.PI / 6 - da) * rad < vs * 0.85) return onTip ? pal.core : pal.light;
    if (onTip) {
      if (t > len - tipLen * 0.22) return pal.core;
      const lev = ((1 - hx / rr) * tipLen) / (vs * P * 0.7);
      if (frac(lev + seed * 0.37) < 0.2) return pal.core;
      return l > 0.2 ? pal.light : pal.mid;
    }
    // growth bands: a ring every P voxels up the prism, the lower ones fainter
    const g = t / (vs * P) + seed * 0.29;
    if (t > len * 0.16 && frac(g) < 1 / P + 0.04) return t > len * 0.45 ? pal.core : pal.light;
    if (t < len * 0.2) return l > 0.45 ? pal.mid : pal.deep;
    return l > 0.45 ? pal.light : l > -0.2 ? pal.mid : pal.deep;
  };
  const c = L3(base, add(base, mul(d, len)), 0.5);
  return { f, paint, c, R: len * 0.5 + r * 1.3 };
}

/** a spray: a big central spire and smaller satellites leaning outward, all rooted round `c` */
export function sprayS(c: V, up: V, size: number, pal: CrystalPal, vs: number, seed: number, n = 5, o: { spread?: number; alt?: CrystalPal; thick?: number } = {}): Cry[] {
  const d = nrm(up);
  const ref: V = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = nrm(cross(d, ref)), w = cross(d, u);
  const spread = o.spread ?? 0.7;
  const th = o.thick ?? 1;
  const out: Cry[] = [crystalS(c, d, size, size * 0.15 * th, pal, vs, { seed })];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + hash3(seed, k, 3) * 0.9;
    const tilt = 0.3 + hash3(k, seed, 5) * spread;
    const ca = Math.cos(a), sa = Math.sin(a);
    const side = add(mul(u, ca), mul(w, sa));
    const dir = add(d, mul(side, tilt));
    const L = size * (0.32 + hash3(k, 7, seed) * 0.4);
    const b = add(c, mul(side, size * 0.07));
    out.push(crystalS(b, dir, L, L * (0.15 + hash3(k, 1, seed) * 0.05) * th, k % 2 && o.alt ? o.alt : pal, vs, { seed: seed + k * 3 + 1 }));
  }
  return out;
}

/** the union of crystals: the field, the painter (nearest crystal paints) and a box round them */
export function cryUnion(list: Cry[]): { f: F; paint: Paint; box: Box } {
  const f: F = (x, y, z) => {
    let m = 1;
    for (const c of list) {
      if (Math.hypot(x - c.c[0], y - c.c[1], z - c.c[2]) - c.R > m) continue;
      m = Math.min(m, c.f(x, y, z));
    }
    return m;
  };
  const paint: Paint = (x, y, z, n, dd) => {
    // ties go to the earlier (bigger) crystal, so near-coplanar faces do not alternate voxel by voxel
    const vs = list.map((c) => c.f(x, y, z));
    const bd = Math.min(...vs);
    const bi = vs.findIndex((v) => v < bd + 0.01);
    return list[bi].paint(x, y, z, n, dd);
  };
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const c of list) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], c.c[k] - c.R)), (hi[k] = Math.max(hi[k], c.c[k] + c.R));
  return { f, paint, box: [lo, hi] };
}

// ---------------------------------------------------------------- 2D sheets
/** point-in-polygon on the plane (metres) */
export function inPoly(px: number, pz: number, poly: [number, number][]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi) inside = !inside;
  }
  return inside;
}
/** signed distance to a polygon on the plane: negative inside */
export function polyD(poly: [number, number][]) {
  return (px: number, pz: number) => {
    let m = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j], [bx, bz] = poly[i];
      const ex = bx - ax, ez = bz - az, wx = px - ax, wz = pz - az;
      const t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez || 1e-12), 0, 1);
      m = Math.min(m, Math.hypot(wx - ex * t, wz - ez * t));
    }
    return inPoly(px, pz, poly) ? -m : m;
  };
}
/** a scalloped edge from a to b, bowed toward `toward` by `depth` of the way (points after a, b included) */
export function scallop(a: [number, number], b: [number, number], toward: [number, number], depth: number, n = 6): [number, number][] {
  const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const c: [number, number] = [m[0] + (toward[0] - m[0]) * depth, m[1] + (toward[1] - m[1]) * depth];
  const out: [number, number][] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
}

// ---------------------------------------------------------------- jointed limbs
export interface Chain {
  f: F;
  /** [segment index, metres along the whole chain, metres along this segment, the segment length] */
  at(x: number, y: number, z: number): [number, number, number, number];
  J: V[];
}
/** round cones joint to joint, smooth-blended (k), with knuckle balls (knob x the joint radius) */
export function chainF(J: V[], R: number[], k = 0.01, knob = 1.12): Chain {
  const segs = J.slice(0, -1).map((a, i) => capF(a, J[i + 1], R[i], R[i + 1]));
  const knobs = J.slice(1, -1).map((c, i) => ellF(c, [R[i + 1] * knob, R[i + 1] * knob, R[i + 1] * knob]));
  const cum: number[] = [0];
  for (let i = 0; i < segs.length; i++) cum.push(cum[i] + Math.hypot(...sub(J[i + 1], J[i])));
  const f: F = (x, y, z) => {
    let d = segs[0](x, y, z);
    for (let i = 1; i < segs.length; i++) d = smin(d, segs[i](x, y, z), k);
    for (const kb of knobs) d = Math.min(d, kb(x, y, z));
    return d;
  };
  const at = (x: number, y: number, z: number): [number, number, number, number] => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < segs.length; i++) {
      const v = segs[i](x, y, z);
      if (v < bd) (bd = v), (bi = i);
    }
    const a = J[bi], b = J[bi + 1];
    const ab = sub(b, a), L = Math.hypot(...ab) || 1e-6;
    const t = clamp(dot(sub([x, y, z], a), ab) / L, 0, L);
    return [bi, cum[bi] + t, t, L];
  };
  return { f, at, J };
}

/** the angle round a segment a->b (radians) — for bands and stripes that wrap a limb */
export function around(a: V, b: V) {
  const u = nrm(sub(b, a));
  const s = nrm(Math.abs(u[1]) > 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]));
  const w = cross(s, u);
  return (p: V) => {
    const d = sub(p, a);
    return Math.atan2(dot(d, s), dot(d, w));
  };
}

/** fur relief: a lock pattern code turned into a surface offset (partings sink, crests rise) */
export const furOff = (k: number, vs: number) => (k === 1 ? vs * 0.55 : k === 2 ? -vs * 0.45 : 0);

/** a few wet highlight voxels on up-facing surfaces (kept for the flowstone column) */
export function wetGlints(s: Sc, chance: number, col = 0xffffff, seed = 0, pred: (x: number, y: number, z: number) => boolean = () => true) {
  const m = s.m;
  const todo: [number, number, number, number][] = [];
  m.forEach((x, y, z, c) => {
    if (m.has(x, y + 1, z)) return;
    if (hash3(x * 7 + seed, y * 3, z * 5) > chance) return;
    if (!pred(x, y, z)) return;
    todo.push([x, y, z, mix(c, col, 0.55)]);
  });
  for (const [x, y, z, c] of todo) m.set(x, y, z, c, VF.SOFTAO);
}
