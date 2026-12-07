// Desert rain frogs (Breviceps macrops): round, squishy, grumpy-mouthed and
// adorable. The mama has a big mouth and a long sticky rigged tongue, and wears a
// big fabulous lilac curly wig (also a hat for the hunter: `frogWigHat()`), pearls
// and a tiny purse. Also a little desert moth for her to catch (`desertMothRig`).
//
// Also hosts the small realistic-creature kit shared by frog / lizard / snake /
// quest NPC models (CRig + geometric shape helpers + natural texture helpers).
//
// KIT CONVENTIONS: every part is sculpted in ONE shared rig grid (voxel units),
// origin on the ground, faces +Z, character LEFT = +X. Shapes take GEOMETRIC
// coordinates; voxel i has its centre at i + 0.5. The body mirror plane is
// geometric x = 0 (voxels -1 and 0 are mirror images): mirror index i -> -1 - i,
// pivot x -> -x. Pivot == attach == joint (geometric), so parts are just cut
// from the same space.
import { VoxelModel, VF } from '../../../engine/voxel/VoxelModel';
import type { RigSpec, V3, PartSpec, SocketSpec, ExpressionSpec } from '../../../engine/voxel/Rig';
import { hash3, noise } from '../../../engine/math/rand';

export { VoxelModel, VF };
export type { V3, RigSpec };
export type Col = number | ((x: number, y: number, z: number) => number | null);

// ============================================================== rig builder
interface CPart {
  name: string;
  parent?: string;
  pivot: V3;
  rest?: V3;
  model: VoxelModel;
  /** the part's own voxel size (m) when it differs from the rig's; its voxels and pivot are on that grid */
  vs?: number;
}
const LR = /_l(\d*)$|_(f|b)l$/;

export class CRig {
  parts: CPart[] = [];
  sockets: Record<string, SocketSpec> = {};
  constructor(public name: string, public vs: number) {}
  /** a part; `vs` gives it its own voxel grid (pivot and voxels then in that grid's units) */
  part(name: string, parent: string | undefined, pivot: V3, rest?: V3, vs?: number): VoxelModel {
    const model = new VoxelModel(name);
    this.parts.push({ name, parent, pivot, rest, model, vs: vs && vs !== this.vs ? vs : undefined });
    return model;
  }
  m(name: string): VoxelModel {
    const p = this.parts.find((q) => q.name === name);
    if (!p) throw new Error(`[${this.name}] no part ${name}`);
    return p.model;
  }
  has(name: string) {
    return this.parts.some((q) => q.name === name);
  }
  pivot(name: string): V3 {
    const p = this.parts.find((q) => q.name === name);
    if (!p) throw new Error(`[${this.name}] no part ${name}`);
    return p.pivot;
  }
  socket(name: string, part: string, at: V3, rot?: V3) {
    this.sockets[name] = { part, at, rot };
  }
  /** mirror a left part (x>0) to a new right part (parent name mapped by `pmap`) */
  mirror(src: string, dst: string, parent?: string) {
    const p = this.parts.find((q) => q.name === src);
    if (!p) throw new Error(`[${this.name}] no part ${src}`);
    const m = new VoxelModel(dst);
    p.model.forEach((x, y, z, c, f) => m.set(-1 - x, y, z, c, f));
    this.parts.push({ name: dst, parent: parent ?? p.parent, pivot: [-p.pivot[0], p.pivot[1], p.pivot[2]], rest: p.rest ? [p.rest[0], -p.rest[1], -p.rest[2]] : undefined, model: m, vs: p.vs });
    return m;
  }
  /** move every voxel matching pred from one part to another (cutting regions out of a sculpted mass) */
  move(from: string, to: string, pred: (x: number, y: number, z: number) => boolean) {
    const a = this.m(from), b = this.m(to);
    const mv: [number, number, number, number, number][] = [];
    a.forEach((x, y, z, c, f) => {
      if (pred(x, y, z)) mv.push([x, y, z, c, f]);
    });
    for (const [x, y, z, c, f] of mv) {
      a.del(x, y, z);
      b.set(x, y, z, c, f || VF.SOLID);
    }
    return mv.length;
  }
  build(meta: Record<string, any> = {}): RigSpec {
    const parts: PartSpec[] = this.parts.map((p) => {
      // attach is in the parent's grid units
      const pv = p.vs ?? this.vs, par = p.parent ? this.parts.find((q) => q.name === p.parent) : undefined;
      const k = pv / ((par?.vs ?? this.vs) || pv);
      const spec: PartSpec = { name: p.name, model: p.model, pivot: p.pivot, parent: p.parent, attach: [p.pivot[0] * k, p.pivot[1] * k, p.pivot[2] * k], rest: p.rest };
      if (p.vs) spec.vs = p.vs;
      return spec;
    });
    for (const p of parts) if (p.model.count === 0) p.model.set(Math.floor(p.pivot[0]), Math.floor(p.pivot[1]), Math.floor(p.pivot[2]), 0x2a1a10);
    return { name: this.name, voxelSize: this.vs, parts, sockets: this.sockets, meta };
  }
}
void LR;

// ============================================================== colour helpers
export const rgbOf = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export function mixc(a: number, b: number, t: number) {
  const [ar, ag, ab] = rgbOf(a), [br, bg, bb] = rgbOf(b);
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return ((Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k)) >>> 0;
}
export function mulc(c: number, f: number) {
  const [r, g, b] = rgbOf(c);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return ((cl(r) << 16) | (cl(g) << 8) | cl(b)) >>> 0;
}
/** per-voxel brightness jitter (deterministic) */
export const jit = (c: number, x: number, y: number, z: number, amt = 0.06, seed = 0) => mulc(c, 1 + (hash3(x + seed * 17, y - seed * 5, z + seed * 3) - 0.5) * 2 * amt);
/** smooth 3D value in [0,1] */
export const n01 = (x: number, y: number, z: number, f: number, seed = 0) => noise.n3(x * f + seed * 13.1, y * f - seed * 7.7, z * f + seed * 3.3) * 0.5 + 0.5;
const res = (c: Col, x: number, y: number, z: number) => (typeof c === 'number' ? c : c(x, y, z));

// ============================================================== shapes (geometric coords)
/** rotate offset by the inverse of euler (yaw Y, pitch X, roll Z) so shapes can be oriented */
function inv(p: V3, r: V3): V3 {
  let [x, y, z] = p;
  let c = Math.cos(-r[1]), s = Math.sin(-r[1]);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(-r[0]);
  s = Math.sin(-r[0]);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(-r[2]);
  s = Math.sin(-r[2]);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}
export interface ShapeOpts {
  rot?: V3;
  fl?: number;
  /** filter by normalized local coords (each in [-1,1]) and voxel index */
  keep?: (lx: number, ly: number, lz: number, x: number, y: number, z: number) => boolean;
  carve?: boolean;
  /** only fill empty cells (don't overwrite) */
  under?: boolean;
}
/** ellipsoid (optionally rotated) around geometric centre c with radii r */
export function ell(m: VoxelModel, c: V3, r: V3, col: Col, o: ShapeOpts = {}) {
  const R = Math.max(r[0], r[1], r[2]) + 1;
  for (let i = Math.floor(c[0] - R); i <= Math.ceil(c[0] + R); i++)
    for (let j = Math.floor(c[1] - R); j <= Math.ceil(c[1] + R); j++)
      for (let k = Math.floor(c[2] - R); k <= Math.ceil(c[2] + R); k++) {
        let p: V3 = [i + 0.5 - c[0], j + 0.5 - c[1], k + 0.5 - c[2]];
        if (o.rot) p = inv(p, o.rot);
        const lx = p[0] / r[0], ly = p[1] / r[1], lz = p[2] / r[2];
        if (lx * lx + ly * ly + lz * lz > 1) continue;
        if (o.keep && !o.keep(lx, ly, lz, i, j, k)) continue;
        if (o.carve) {
          m.del(i, j, k);
          continue;
        }
        if (o.under && m.has(i, j, k)) continue;
        const cc = res(col, i, j, k);
        if (cc !== null) m.set(i, j, k, cc, o.fl);
      }
  return m;
}
/** capsule / cone from a to b with radius r0 -> r1 */
export function cap(m: VoxelModel, a: V3, b: V3, r0: number, r1: number, col: Col, o: ShapeOpts = {}) {
  const R = Math.max(r0, r1) + 1;
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-6;
  for (let i = Math.floor(Math.min(a[0], b[0]) - R); i <= Math.ceil(Math.max(a[0], b[0]) + R); i++)
    for (let j = Math.floor(Math.min(a[1], b[1]) - R); j <= Math.ceil(Math.max(a[1], b[1]) + R); j++)
      for (let k = Math.floor(Math.min(a[2], b[2]) - R); k <= Math.ceil(Math.max(a[2], b[2]) + R); k++) {
        const px = i + 0.5 - a[0], py = j + 0.5 - a[1], pz = k + 0.5 - a[2];
        const t = Math.max(0, Math.min(1, (px * d[0] + py * d[1] + pz * d[2]) / L2));
        const qx = px - d[0] * t, qy = py - d[1] * t, qz = pz - d[2] * t;
        const rr = r0 + (r1 - r0) * t;
        if (qx * qx + qy * qy + qz * qz > rr * rr) continue;
        if (o.keep && !o.keep(t, 0, 0, i, j, k)) continue;
        if (o.carve) {
          m.del(i, j, k);
          continue;
        }
        if (o.under && m.has(i, j, k)) continue;
        const cc = res(col, i, j, k);
        if (cc !== null) m.set(i, j, k, cc, o.fl);
      }
  return m;
}
/** chain of cones through points with per-point radius */
export function tube(m: VoxelModel, pts: V3[], radii: number[], col: Col, o: ShapeOpts = {}) {
  for (let i = 0; i < pts.length - 1; i++) cap(m, pts[i], pts[i + 1], radii[i], radii[i + 1], col, o);
  return m;
}
/** axis-aligned box over voxels whose centres lie inside [a, b] */
export function box(m: VoxelModel, a: V3, b: V3, col: Col, o: ShapeOpts = {}) {
  for (let i = Math.floor(Math.min(a[0], b[0])); i <= Math.ceil(Math.max(a[0], b[0])); i++)
    for (let j = Math.floor(Math.min(a[1], b[1])); j <= Math.ceil(Math.max(a[1], b[1])); j++)
      for (let k = Math.floor(Math.min(a[2], b[2])); k <= Math.ceil(Math.max(a[2], b[2])); k++) {
        const x = i + 0.5, y = j + 0.5, z = k + 0.5;
        if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0]) || y < Math.min(a[1], b[1]) || y > Math.max(a[1], b[1]) || z < Math.min(a[2], b[2]) || z > Math.max(a[2], b[2])) continue;
        if (o.keep && !o.keep(0, 0, 0, i, j, k)) continue;
        if (o.carve) {
          m.del(i, j, k);
          continue;
        }
        if (o.under && m.has(i, j, k)) continue;
        const cc = res(col, i, j, k);
        if (cc !== null) m.set(i, j, k, cc, o.fl);
      }
  return m;
}

/** a primitive of an organic implicit form */
export interface Prim {
  c: V3;
  r: V3;
  rot?: V3;
  /** smooth subtraction instead of union */
  sub?: boolean;
  /** per-primitive smoothing (defaults to the blob's k) */
  k?: number;
}
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** approximate signed distance of the smooth union of prims at geometric point p (voxel units) */
export function blobSdf(prims: Prim[], k: number, px: number, py: number, pz: number) {
  let d = 1e9;
  let first = true;
  for (const q of prims) {
    let v: V3 = [px - q.c[0], py - q.c[1], pz - q.c[2]];
    if (q.rot) v = inv(v, q.rot);
    const lx = v[0] / q.r[0], ly = v[1] / q.r[1], lz = v[2] / q.r[2];
    const di = (Math.sqrt(lx * lx + ly * ly + lz * lz) - 1) * Math.min(q.r[0], q.r[1], q.r[2]);
    if (q.sub) d = smax(d, -di, q.k ?? k);
    else if (first) d = di;
    else d = smin(d, di, q.k ?? k);
    if (!q.sub) first = false;
  }
  return d;
}
/**
 * organic form: smooth union of ellipsoids (+ smooth subtractions) with an
 * optional displacement field (positive = push inward: creases, lumps).
 * Never a bare primitive: everything melts together like flesh.
 */
export function blob(m: VoxelModel, prims: Prim[], col: Col, o: { k: number; disp?: (x: number, y: number, z: number) => number; keep?: (x: number, y: number, z: number) => boolean; fl?: number; carve?: boolean; under?: boolean }) {
  let lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
  for (const q of prims) {
    if (q.sub) continue;
    const R = Math.max(q.r[0], q.r[1], q.r[2]) + o.k + 2;
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], q.c[a] - R);
      hi[a] = Math.max(hi[a], q.c[a] + R);
    }
  }
  for (let i = Math.floor(lo[0]); i <= Math.ceil(hi[0]); i++)
    for (let j = Math.floor(lo[1]); j <= Math.ceil(hi[1]); j++)
      for (let kk = Math.floor(lo[2]); kk <= Math.ceil(hi[2]); kk++) {
        if (o.keep && !o.keep(i, j, kk)) continue;
        let d = blobSdf(prims, o.k, i + 0.5, j + 0.5, kk + 0.5);
        if (d > 3) continue;
        if (o.disp) d += o.disp(i + 0.5, j + 0.5, kk + 0.5);
        if (d > 0) continue;
        if (o.carve) {
          m.del(i, j, kk);
          continue;
        }
        if (o.under && m.has(i, j, kk)) continue;
        const cc = res(col, i, j, kk);
        if (cc !== null) m.set(i, j, kk, cc, o.fl);
      }
  return m;
}
/** lumpy-flesh displacement: low-frequency lumps + finer warts (voxel units) */
export const lumps = (amp: number, freq: number, seed = 0, wart = 0, wf = 2.4) => (x: number, y: number, z: number) => {
  let d = noise.n3(x * freq + seed, y * freq - seed * 0.7, z * freq + seed * 0.3) * amp;
  if (wart > 0) {
    // smooth rounded warts (a soft bump profile, not single-voxel spikes)
    const w = noise.n3(x * freq * wf - seed, y * freq * wf, z * freq * wf + seed);
    if (w > 0.45) {
      const t = Math.min(1, (w - 0.45) / 0.35);
      d -= wart * t * t * (3 - 2 * t); // smoothstep dome
    }
  }
  return d;
};

/** repaint voxels that satisfy pred (keeps flags unless given) */
export function paint(m: VoxelModel, pred: (x: number, y: number, z: number, c: number) => boolean, col: Col, fl?: number) {
  const hits: [number, number, number, number][] = [];
  m.forEach((x, y, z, c, f) => {
    if (pred(x, y, z, c)) hits.push([x, y, z, fl ?? f]);
  });
  for (const [x, y, z, f] of hits) {
    const cc = res(col, x, y, z);
    if (cc !== null) m.set(x, y, z, cc, f || VF.SOLID);
  }
  return m;
}
export const exposed = (m: VoxelModel, x: number, y: number, z: number) => !m.has(x + 1, y, z) || !m.has(x - 1, y, z) || !m.has(x, y + 1, z) || !m.has(x, y - 1, z) || !m.has(x, y, z + 1) || !m.has(x, y, z - 1);

/**
 * natural finishing pass: sky-lit tops a touch lighter, undersides darker,
 * concave cells (open on few sides) slightly darkened. Subtle — the renderer's
 * lighting and AO do the heavy lifting.
 */
export function finish(m: VoxelModel, o: { top?: number; under?: number; skip?: (c: number) => boolean } = {}) {
  const top = o.top ?? 1.05, under = o.under ?? 0.86;
  const out: [number, number, number, number, number][] = [];
  m.forEach((x, y, z, c, f) => {
    if (o.skip?.(c)) return;
    const up = !m.has(x, y + 1, z), dn = !m.has(x, y - 1, z);
    if (up && !dn) out.push([x, y, z, mulc(c, top), f]);
    else if (dn && !up) out.push([x, y, z, mulc(c, under), f]);
  });
  for (const [x, y, z, c, f] of out) m.set(x, y, z, c, f);
  return m;
}

/**
 * 3D majority filter on occupancy: removes 1-voxel spikes and fills pits so
 * organic sculpts get clean, readable silhouettes (great under cel outlines).
 * New voxels copy a filled neighbour's colour.
 */
export function smoothVox(m: VoxelModel, iterations = 1, thresh = 13) {
  for (let it = 0; it < iterations; it++) {
    const cand = new Set<number>();
    const K = (x: number, y: number, z: number) => ((x + 512) << 20) | ((y + 512) << 10) | (z + 512);
    m.forEach((x, y, z) => {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) cand.add(K(x + dx, y + dy, z + dz));
    });
    const add: [number, number, number, number, number][] = [];
    const del: [number, number, number][] = [];
    for (const k of cand) {
      const x = ((k >>> 20) & 1023) - 512, y = ((k >>> 10) & 1023) - 512, z = (k & 1023) - 512;
      let n = 0;
      let nc = -1, nf = VF.SOLID;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            if (!dx && !dy && !dz) continue;
            const v = m.get(x + dx, y + dy, z + dz);
            if (v === undefined) continue;
            n++;
            if (nc < 0 || (!dx && !dz)) {
              nc = v & 0xffffff;
              nf = v >>> 24;
            }
          }
      const has = m.has(x, y, z);
      if (has && n < thresh - 4) del.push([x, y, z]);
      else if (!has && n >= thresh + 4 && nc >= 0 && y >= 0) add.push([x, y, z, nc, nf]);
    }
    for (const [x, y, z] of del) m.del(x, y, z);
    for (const [x, y, z, c, f] of add) m.set(x, y, z, c, f || VF.SOLID);
  }
  return m;
}

/** drop interior voxels (keeps a shell `keep` voxels thick) — less memory, same look */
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

/** add 1-voxel outward bumps on exposed surface voxels (warty / granular skin) */
export function bumps(m: VoxelModel, centre: V3, density: number, col: (x: number, y: number, z: number, c: number) => number, seed = 1, pred?: (x: number, y: number, z: number) => boolean) {
  const add: [number, number, number, number, number][] = [];
  m.forEach((x, y, z, c, f) => {
    if (hash3(x * 3 + seed, y * 5 - seed, z * 7 + seed * 2) > density) return;
    if (pred && !pred(x, y, z)) return;
    const nx = x + 0.5 - centre[0], ny = y + 0.5 - centre[1], nz = z + 0.5 - centre[2];
    const l = Math.hypot(nx, ny, nz) || 1;
    const ox = Math.round(nx / l), oy = Math.round(ny / l), oz = Math.round(nz / l);
    if (m.has(x + ox, y + oy, z + oz)) return;
    if (!exposed(m, x, y, z)) return;
    add.push([x + ox, y + oy, z + oz, col(x, y, z, c), f]);
  });
  for (const [x, y, z, c, f] of add) if (y >= 0) m.set(x, y, z, c, f);
  return m;
}

/** glossy wet eye: dark (or tinted) globe, optional iris ring + pupil, catchlights */
export function wetEye(m: VoxelModel, c: V3, r: number, fwd: V3, o: { sclera?: number; iris?: number; pupil?: number; irisR?: number; pupilR?: number; slit?: boolean; cloudy?: number } = {}) {
  const f = (() => {
    const l = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1;
    return [fwd[0] / l, fwd[1] / l, fwd[2] / l] as V3;
  })();
  const scl = o.sclera ?? 0x1b120d;
  const iris = o.iris ?? 0x4a3020;
  const pupil = o.pupil ?? 0x070504;
  const irisR = o.irisR ?? 0.78, pupilR = o.pupilR ?? 0.42;
  ell(m, c, [r, r, r], (x, y, z) => {
    const px = x + 0.5 - c[0], py = y + 0.5 - c[1], pz = z + 0.5 - c[2];
    const l = Math.hypot(px, py, pz) || 1;
    const along = (px * f[0] + py * f[1] + pz * f[2]) / l; // 1 = looking straight out
    // lateral offset from the gaze axis (for the slit pupil: vertical ellipse)
    const ax = px - f[0] * along * l, ay = py - f[1] * along * l, az = pz - f[2] * along * l;
    const lat = Math.hypot(ax, az) / r, vert = Math.abs(ay) / r;
    let col = scl;
    if (along > 0.2) {
      const ring = Math.sqrt(Math.max(0, 1 - along * along));
      if (ring < irisR) col = mixc(iris, mulc(iris, 0.6), n01(x, y, z, 0.9, 3));
      const pd = o.slit ? Math.hypot(lat * 2.6, vert * 0.85) : ring / pupilR;
      if (o.slit ? pd < 0.55 && along > 0.55 : pd < 1) col = pupil;
    }
    if (o.cloudy) col = mixc(col, 0xc8ccc8, o.cloudy * (0.6 + hash3(x, y, z) * 0.4));
    return col;
  }, { fl: VF.METAL });
  // catchlights: upper-front-outer
  const hl: V3 = [c[0] + f[0] * r * 0.72 + Math.sign(c[0] || 1) * r * 0.18, c[1] + r * 0.42, c[2] + f[2] * r * 0.72];
  const hi = Math.floor(hl[0]), hj = Math.floor(hl[1]), hk = Math.floor(hl[2]);
  if (m.has(hi, hj, hk)) m.set(hi, hj, hk, 0xffffff, VF.SOLID);
  if (r >= 3 && m.has(hi, hj - 1, hk)) m.set(hi, hj - 1, hk, 0xe8eef2, VF.SOLID);
  return m;
}

/** jaw/brow expression set */
export function jawExpressions(map: Record<string, number>, brows?: Record<string, [number, number]>): Record<string, ExpressionSpec> {
  const out: Record<string, ExpressionSpec> = {};
  for (const [k, v] of Object.entries(map)) out[k] = { jaw: v, brow: brows?.[k] ?? [0, 0] };
  return out;
}

/** memoise a builder per argument key */
export function memo<A, R>(fn: (a: A) => R): (a?: A) => R {
  const cache = new Map<string, R>();
  return (a?: A) => {
    const k = JSON.stringify(a ?? null);
    let r = cache.get(k);
    if (!r) {
      r = fn((a ?? {}) as A);
      cache.set(k, r);
    }
    return r;
  };
}



// the rain frogs, wig and moth are SDF sculpts on the critter kit
import { mulRGB } from '../../../engine/voxel/VoxelModel';
import { CB, R5, CATCH, type Iris, eyePaint, eyeFlags, boxOf, tubeF } from './critterKit';
import { Sc } from './real/sculpt';
import { type F, type V, add, sub, mul, dot, cross, nrm, L3, frac, sstep, ellF, capF, grad, rast, carve, boxAround, tone, shd, lit, faceUV, locks, grain, punct } from './sdf';
// ============================================================== RAIN FROGS
// Desert rain frogs (Breviceps macrops), an SDF sculpt on the critter kit (enemies/critterKit.ts,
// enemies/sdf.ts): a round, squishy body that settles onto the sand, big glossy modelled eyes
// under soft rigged lids (`lid_l`/`lid_r`: they blink and pull into moods), a wide downturned mouth
// with a modelled jaw over a real mouth cavity (ridged palate, floor, gullet), tiny stubby legs.
// Texture (CONTRACT.md rule 4): granular skin (a staggered grid of lit tubercles), designed dorsal
// blotches outlined dark with a pale halo, a pale lateral band, a creamy granular belly, a soft
// round blush. Mama: a BIG mouth and a long sticky tongue, a 12-segment telescoping chain
// (`tongue1`..`tongue12` + `tongue_tip`, all pivoting at the root on the front of the mouth floor)
// that lies folded back along the floor at rest and flips out over the lip like a real frog's. She
// wears pearls, a little leather purse and a big fabulous lilac curly wig (`wig` + bouncy
// `ringlet_*` parts), the very wig the hunter can wear afterwards (`frogWigHat()`).
interface FrogPal {
  skin: number;
  lo: number;
  hi: number;
  belly: number;
  blush: number;
  lip: number;
}
const BABY_PALS: FrogPal[] = [
  { skin: 0xe2bc8c, lo: 0xc79c6c, hi: 0xf3dab4, belly: 0xfaf0e2, blush: 0xf5a496, lip: 0xf3dfc4 }, // sand peach
  { skin: 0xd4c8b6, lo: 0xb0a18e, hi: 0xede6da, belly: 0xfbf7f0, blush: 0xf2aaae, lip: 0xefe8dc }, // cream grey
  { skin: 0xdeaa6e, lo: 0xbe884e, hi: 0xf2cd98, belly: 0xf8ead4, blush: 0xf59e86, lip: 0xf3d9b4 }, // honey
  { skin: 0xd0c08e, lo: 0xab9d6c, hi: 0xe6dcb2, belly: 0xf6f2de, blush: 0xefa894, lip: 0xebe3c6 }, // olive sand
  { skin: 0xe6b4a0, lo: 0xc78e7a, hi: 0xf7d6c8, belly: 0xfcefe8, blush: 0xf8969e, lip: 0xf7ddd2 }, // rosy
];
const MAMA_PAL: FrogPal = { skin: 0xd8aa7a, lo: 0xb98a5c, hi: 0xeecba2, belly: 0xf7e9d6, blush: 0xf2988c, lip: 0xf2dcc0 };
/** mouth interior */
const MOUTH = { floor: 0xd8727e, palate: 0xc46474, ridge: 0xac5064, gullet: 0x5a1e28, gum: 0xe69a9c, line: 0x5a2c2a };
/** the wig: soft lilac "blue rinse" curls and a hot-pink satin bow with a pearl */
const WIG_R = R5(0xe4daf6, 0xcbbbec, 0xb39cdc, 0x9078c0, 0x664e92);
const BOW_R = R5(0xfaa4c6, 0xf07aa8, 0xe0528c, 0xb63a6c, 0x84244e);
const PEARL = R5(0xffffff, 0xfbf6f0, 0xeee4de, 0xd2c6c4, 0xa89c9c);
const FROG_EYE: Iris = { lt: 0xb88a46, base: 0x6a4420, dk: 0x2a180c, pupil: 0x050302 };
const BRASS = R5(0xfff0b0, 0xf0d070, 0xd0a440, 0x9a7020, 0x5a3e10);
const PURSE = R5(0xd8a860, 0xbc8a44, 0x9c6c30, 0x744e22, 0x4a3014);
/** a five-tone ramp round a base colour */
const ramp = (c: number, hi?: number) => R5(hi ?? mulRGB(c, 1.16), mulRGB(c, 1.07), c, mulRGB(c, 0.84), mulRGB(c, 0.62));

interface FrogCfg {
  name: string;
  vs: number;
  evs: number;
  /** lid grid */
  lvs: number;
  R: number;
  pal: FrogPal;
  eyeK: number;
  mama: boolean;
  seed: number;
}

/** granular skin: a staggered grid of tubercles, each a lit grain over a shaded one */
function granule(a: number, b: number, vs: number, p = 4): number {
  const B = b / vs, row = Math.floor(B / p), fb = B - row * p;
  const A = a / vs + (row & 1) * p * 0.5, fa = A - Math.floor(A / p) * p;
  if (fa >= 1) return 0;
  return fb >= 1 && fb < 2 ? 2 : fb < 1 ? 1 : 0;
}

// ---------------------------------------------------------------- the fabulous curly wig
/** how a wig sits on a head (in the wearer's units: metres for a rig, voxels for the hat) */
interface WigFit {
  /** head ellipsoid the wig sits on */
  hc: V3;
  hr: V3;
  /** curl radius */
  cr: number;
  /** keep the face clear: no hair where z > faceZ, y < browY and |x| < faceX */
  faceZ: number;
  browY: number;
  faceX: number;
  /** lowest the hair falls (back and sides) */
  hangY: number;
  /** ringlet length and curl radius */
  ringLen: number;
  ringR: number;
  /** where the bow sits (direction from the wig centre), its size and jaunty roll */
  bowDir: V3;
  bowS: number;
  bowRoll: number;
  seed: number;
}
const wigCentre = (f: WigFit): V3 => [f.hc[0], f.hc[1] + f.hr[1] * 0.3, f.hc[2] - f.hr[2] * 0.15];
/** ringlet anchors: [left front, left back, right front, right back] */
function wigRinglets(f: WigFit): V3[] {
  const [x0, y0, z0] = f.hc, [S, H, D] = f.hr;
  return [
    [x0 + S * 1.2, y0 - H * 0.48, z0 + D * 0.22],
    [x0 + S * 0.96, y0 - H * 0.6, z0 - D * 0.52],
    [x0 - S * 1.2, y0 - H * 0.48, z0 + D * 0.22],
    [x0 - S * 0.96, y0 - H * 0.6, z0 - D * 0.52],
  ];
}
/** a set curl on the bouffant: a round dome with one strand of hair coiled into it */
interface Curl {
  c: V;
  n: V;
  e1: V;
  e2: V;
  r: number;
  hand: number;
}
/** the parting shows a pale line of scalp */
const PART_C = 0xf4dcea;
/**
 * Sculpt the wig into s (units of s.vs): a teased bouffant whose top is combed into two smooth finger
 * waves either side of a clean centre parting (front hairline back to the crown); everywhere else it is
 * set in separate round curls (laid by a greedy spacing pass, so each one stands apart over a dark
 * crevice), each with one clear spiral coiled into its face. Corkscrew ringlets (true helical tubes,
 * into `rings[i]` when given) hang at the cheeks and nape, and a satin bow with a pearl sits on the side.
 */
function wigSculpt(s: Sc, f: WigFit, rings?: Sc[]) {
  const [x0, y0, z0] = f.hc, [S, H, D] = f.hr, cr = f.cr, vs = s.vs;
  const prims = [
    ellF([x0, y0 + H * 0.58, z0 - D * 0.1], [S * 1.36, H * 0.8, D * 1.28]),
    ellF([x0, y0 + H * 1.02, z0 - D * 0.18], [S * 0.95, H * 0.5, D * 0.9]),
    ellF([x0, y0 - H * 0.1, z0 - D * 0.55], [S * 1.26, H * 0.92, D * 0.74]),
    ellF([x0 + S * 1.1, y0 - H * 0.02, z0 - D * 0.04], [S * 0.52, H * 0.82, D * 0.74]),
    ellF([x0 - S * 1.1, y0 - H * 0.02, z0 - D * 0.04], [S * 0.52, H * 0.82, D * 0.74]),
    ellF([x0, y0 + H * 0.66, z0 + D * 0.66], [S * 1.0, H * 0.3, D * 0.42]),
  ];
  const clip = (x: number, y: number, z: number) => Math.max(-Math.max(f.faceZ - z, y - f.browY, Math.abs(x) - f.faceX), f.hangY - y);
  const mass: F = (x, y, z) => {
    let d = prims[0](x, y, z);
    for (let i = 1; i < prims.length; i++) d = smin(d, prims[i](x, y, z), cr * 1.2);
    return d;
  };
  // the combed top: membership of the parted, waved band (front of the crown, upper half, inside the temples)
  const bandW = (x: number, y: number, z: number) => sstep(S * 0.95, S * 0.62, Math.abs(x - x0)) * sstep(z0 - D * 0.5, z0 - D * 0.2, z) * sstep(y0 + H * 0.3, y0 + H * 0.62, y);
  const partZ = z0 - D * 0.28; // the parting runs from the front hairline back to here
  const waveP = cr * 1.8;
  const wave = (x: number) => Math.cos((Math.abs(x - x0) / waveP) * Math.PI * 2);
  /** under the curls: the teased cap, sunk so every curl stands proud; in the band, the raised waves and the parting */
  const cap: F = (x, y, z) => {
    const m = mass(x, y, z);
    if (m > cr * 2) return m;
    const w = bandW(x, y, z);
    let d = m + cr * 0.45 * (1 - w) - w * cr * (0.1 + 0.12 * wave(x));
    if (w > 0.55 && z > partZ && Math.abs(x - x0) < vs * 0.9) d += vs * 1.3; // the parting groove
    return d;
  };
  // curls: golden-angle candidates over the mass, kept only where they stand apart from the ones laid already
  const wc = wigCentre(f), far = Math.max(S, H, D) * 3;
  const curls: Curl[] = [];
  const NC = 900, gap = cr * 2.12;
  for (let i = 0; i < NC; i++) {
    const yy = 1 - (2 * (i + 0.5)) / NC, rr = Math.sqrt(1 - yy * yy), th = i * 2.399963;
    const dir: V = [Math.cos(th) * rr, yy, Math.sin(th) * rr];
    let p: V | null = null;
    for (let t = far; t > 0; t -= cr * 0.15) {
      const q = add(wc, mul(dir, t));
      if (mass(q[0], q[1], q[2]) < 0) {
        p = q;
        break;
      }
    }
    if (!p || clip(p[0], p[1], p[2]) > -cr * 0.25 || bandW(p[0], p[1], p[2]) > 0.2) continue;
    const n = grad(mass, p[0], p[1], p[2], cr * 0.2);
    const c = add(p, mul(n, -cr * 0.25));
    if (curls.some((C) => Math.hypot(C.c[0] - c[0], C.c[1] - c[1], C.c[2] - c[2]) < gap)) continue;
    const e1 = nrm(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), e2 = cross(n, e1);
    curls.push({ c, n, e1, e2, r: cr, hand: p[0] - x0 >= 0 ? 1 : -1 });
  }
  const turns = Math.max(1, Math.min(2, cr / (vs * 3.4))); // ~3.4 voxels between coils, so the spiral reads
  const loc = (C: Curl, x: number, y: number, z: number): V => {
    const q: V = [x - C.c[0], y - C.c[1], z - C.c[2]];
    return [dot(q, C.e1) / C.r, dot(q, C.e2) / C.r, dot(q, C.n) / C.r];
  };
  /** the coiled strand's groove: an Archimedean spiral from the centre of the curl out to its rim */
  const groove = (u: number, v: number, w: number, hand: number) => {
    const rho = Math.hypot(u, v);
    return w > 0.12 && rho > 0.1 && rho < 0.95 && frac(rho * turns - Math.atan2(v, u * hand) / (Math.PI * 2)) < 0.36;
  };
  const dome = (C: Curl, x: number, y: number, z: number) => {
    const [u, v, w] = loc(C, x, y, z);
    return (Math.hypot(u, v, w / 0.7) - 1) * C.r * 0.7;
  };
  const near = (x: number, y: number, z: number): [Curl | null, number] => {
    let best: Curl | null = null, bd = Infinity;
    for (const C of curls) {
      if (Math.abs(x - C.c[0]) > cr * 1.3 || Math.abs(y - C.c[1]) > cr * 1.3 || Math.abs(z - C.c[2]) > cr * 1.3) continue;
      const e = dome(C, x, y, z);
      if (e < bd) (bd = e), (best = C);
    }
    return [best, bd];
  };
  const hair: F = (x, y, z) => {
    let d = cap(x, y, z);
    const [C, e] = near(x, y, z);
    if (C && e < d) {
      const [u, v, w] = loc(C, x, y, z);
      d = e > -vs * 1.4 && groove(u, v, w, C.hand) ? Math.min(d, e + vs * 1.1) : e;
    }
    return Math.max(d, clip(x, y, z));
  };
  const hairPaint = (x: number, y: number, z: number, n: V, d: number) => {
    if (d < -vs * 2.5) return WIG_R.sh;
    const [C, e] = near(x, y, z);
    if (C && e < vs * 1.2) {
      const [u, v, w] = loc(C, x, y, z);
      if (groove(u, v, w, C.hand)) return WIG_R.dk; // the spiral
      if (w < 0.22) return WIG_R.sh; // the curl's under-rim
      if (Math.hypot(u, v) < 0.2 && n[1] > 0) return WIG_R.hi;
      return n[1] > 0.1 ? WIG_R.lt : WIG_R.base;
    }
    const w = bandW(x, y, z);
    if (w > 0.35) {
      if (z > partZ && Math.abs(x - x0) < vs * 1.9) return PART_C; // the parting
      if (frac((z + Math.abs(x - x0) * 0.65) / (vs * 3.2)) < 0.22) return WIG_R.sh; // combed strands sweeping out and back
      const wv = wave(x);
      return wv > 0.35 ? WIG_R.hi : wv > -0.4 ? WIG_R.lt : WIG_R.base; // the finger waves
    }
    return WIG_R.dk; // the crevices between curls
  };
  // the bow: two satin loops, a knot with a pearl, two tails
  const bn = nrm(f.bowDir);
  let bp: V = add(wc, mul(bn, far));
  for (let t = far; t > 0; t -= cr * 0.25) {
    const q = add(wc, mul(bn, t));
    if (mass(q[0], q[1], q[2]) < 0) {
      bp = q;
      break;
    }
  }
  const side0 = nrm(cross([0, 1, 0], bn)), up0 = cross(bn, side0);
  const cr0 = Math.cos(f.bowRoll), sr0 = Math.sin(f.bowRoll);
  const e1 = add(mul(side0, cr0), mul(up0, sr0)), e2 = add(mul(up0, cr0), mul(side0, -sr0));
  const bS = f.bowS;
  const bc = add(bp, mul(bn, bS * 0.45 + cr * 0.4));
  const bl = (x: number, y: number, z: number): V => {
    const q = sub([x, y, z], bc);
    return [dot(q, e1), dot(q, e2), dot(q, bn)];
  };
  const bow: F = (x, y, z) => {
    const [u, v, w] = bl(x, y, z);
    if (Math.abs(u) > bS * 2.4 || Math.abs(v) > bS * 2.4 || Math.abs(w) > bS * 1.4) return bS;
    let d = Infinity;
    for (const sg of [1, -1]) {
      const lu = u - sg * bS * 0.95, lv = v - bS * 0.12;
      const outer = (Math.hypot(lu / (bS * 0.95), lv / (bS * 0.62), w / (bS * 0.36)) - 1) * bS * 0.36;
      const hole = (Math.hypot((lu + sg * bS * 0.1) / (bS * 0.42), lv / (bS * 0.24)) - 1) * bS * 0.24;
      d = Math.min(d, Math.max(outer, -hole));
      d = Math.min(d, capF([sg * bS * 0.15, -bS * 0.1, 0], [sg * bS * 0.55, -bS * 1.25, -bS * 0.1], bS * 0.2, bS * 0.15)(u, v, w) + Math.max(0, Math.abs(w) - bS * 0.08) * 0.5);
    }
    return Math.min(d, (Math.hypot(u / (bS * 0.34), v / (bS * 0.3), w / (bS * 0.3)) - 1) * bS * 0.3);
  };
  const pearl = ellF(add(bc, mul(bn, bS * 0.32)), [bS * 0.17, bS * 0.17, bS * 0.17]);
  const bowPaint = (x: number, y: number, z: number, n: V) => {
    if (pearl(x, y, z) < vs * 0.6) return tone(PEARL, n, 0.2);
    const [u, v] = bl(x, y, z);
    const c = tone(BOW_R, n, 0.1);
    if (Math.hypot(u / (bS * 0.34), v / (bS * 0.3)) < 1.05) return shd(BOW_R, c); // the knot, pinched
    return frac(Math.atan2(v, Math.abs(u)) / 0.42) < 0.2 ? shd(BOW_R, c) : c; // satin folds fanning from the knot
  };
  rast(s, [[x0 - S * 2.4, f.hangY - vs * 2, z0 - D * 2.2], [x0 + S * 2.4, y0 + H * 2.2, z0 + D * 2.0]], (x, y, z) => Math.min(hair(x, y, z), bow(x, y, z), pearl(x, y, z)), (x, y, z, n, d) => {
    if (Math.min(bow(x, y, z), pearl(x, y, z)) < vs * 0.6) return bowPaint(x, y, z, n);
    return hairPaint(x, y, z, n, d);
  }, (c) => (c === PEARL.hi || c === PEARL.lt || c === PEARL.base ? VF.SOLID | VF.METAL : VF.SOLID | VF.SOFTAO));
  // corkscrew ringlets: a strand wound into a true helix, tapering to a curled tip
  wigRinglets(f).forEach((a, i) => {
    const t = rings?.[i] ?? s;
    const L = f.ringLen, rr = f.ringR, hand = i < 2 ? 1 : -1;
    const nT = Math.max(1.4, Math.min(2.6, L / (rr * 1.7)));
    const pts: V[] = [];
    for (let k = 0; k <= 28; k++) {
      const tt = k / 28, ang = hand * tt * nT * Math.PI * 2 + i * 1.3;
      const hr = rr * 0.55 * (1 - tt * 0.25);
      pts.push([a[0] + Math.cos(ang) * hr, a[1] + rr * 0.5 - L * tt, a[2] + Math.sin(ang) * hr]);
    }
    const tb = tubeF(pts, rr * 0.5, rr * 0.36, 90);
    rast(t, boxOf(pts, rr * 1.2), tb.f, (_x, _y, _z, n) => (n[1] > 0.35 ? WIG_R.lt : n[1] < -0.35 ? WIG_R.sh : WIG_R.base), VF.SOLID | VF.SOFTAO);
  });
}

/** the hunter's fit, in Sundown's design units (= classic 1/36 voxels): skull rows 48-63, ~13 wide, brows ~57, face front z 6 */
const SUNDOWN_WIG: WigFit = { hc: [0, 56, -0.5], hr: [6.6, 7.6, 7.0], cr: 2.5, faceZ: 1, browY: 58.6, faceX: 6.9, hangY: 46.5, ringLen: 5.2, ringR: 1.85, bowDir: [0.55, 0.7, 0.45], bowS: 2.3, bowRoll: -0.45, seed: 3 };
const scaleFit = (f: WigFit, k: number): WigFit => ({
  ...f,
  hc: [f.hc[0] * k, f.hc[1] * k, f.hc[2] * k],
  hr: [f.hr[0] * k, f.hr[1] * k, f.hr[2] * k],
  cr: f.cr * k,
  faceZ: f.faceZ * k,
  browY: f.browY * k,
  faceX: f.faceX * k,
  hangY: f.hangY * k,
  ringLen: f.ringLen * k,
  ringR: f.ringR * k,
  bowS: f.bowS * k,
});

/** voxel size of the classic (1/36) wig hat; the HD hero (characters/sundown.ts) uses 1/54: pass `vpu` 54 */
export const FROG_WIG_VS = 1 / 36;
/** the hat joint `J.hat` in design units (= classic voxels). Voxel coords on a grid: `frogWigPivot(vpu)` */
export const FROG_WIG_PIVOT: V3 = [0, 59, -1];
/** `HAT_TOP` entry for the wig, in design units (the top of the bouffant) */
export const FROG_WIG_TOP = 69;
/** the hat part's pivot/attach in voxel coords of a `vpu` voxels-per-metre grid (36 classic, 54 HD) */
export const frogWigPivot = (vpu = 36): V3 => [FROG_WIG_PIVOT[0] * (vpu / 36), FROG_WIG_PIVOT[1] * (vpu / 36), FROG_WIG_PIVOT[2] * (vpu / 36)];
const wigHatBase = memo((o: { vpu: number }): VoxelModel => {
  const m = new VoxelModel('hat');
  // sculpted straight in the hat grid's voxel units (a unit-size sculptor): curls stay one style at any grid
  wigSculpt(new Sc(m, 1), scaleFit(SUNDOWN_WIG, o.vpu / 36));
  return m;
});
/**
 * Mama Rain Frog's big fabulous curly wig as a hat for the hunter: lilac bouffant,
 * corkscrew ringlets, satin bow with a pearl. Authored exactly like the hats in
 * characters/: part `hat`, parent `head`, pivot = attach = the hat joint.
 * - classic skeleton.ts (1/36): `frogWigHat()` / `frogWigHat(36)`, pivot `FROG_WIG_PIVOT`.
 * - HD sundown.ts (1/54, `Sc` grid = design x 1.5): `frogWigHat(54)`, pivot `frogWigPivot(54)` (= `vx(J.hat)`).
 * `HAT_TOP.wig = FROG_WIG_TOP` (design units) in both. Returns a fresh copy.
 */
export function frogWigHat(vpu = 36): VoxelModel {
  return wigHatBase({ vpu }).clone();
}

// ---------------------------------------------------------------- the frog
function frog(c: FrogCfg): RigSpec {
  const { R, pal, seed, mama, vs } = c;
  const cb = new CB(c.name, vs);
  const S = ramp(pal.skin, pal.hi), PATCH = ramp(pal.lo), BEL = ramp(pal.belly), LIP = ramp(pal.lip);
  const C: V3 = [0, R * 0.8, 0];
  const eyeR = R * c.eyeK;
  const eL: V3 = [R * 0.45, R * (mama ? 1.2 : 1.16), R * (mama ? 0.7 : 0.72)]; // bulging out of the face, frog-like
  const eR: V3 = [-eL[0], eL[1], eL[2]];
  const W = R * (mama ? 0.86 : 0.62); // mouth half-width: mama's is BIG
  const mouthY0 = C[1] - R * (mama ? 0.08 : 0.05);
  const droop = R * (mama ? 0.15 : 0.13);
  const mouthY = (x: number) => mouthY0 - droop * Math.min(1, (x / W) ** 2); // grumpy downturned line
  const zH = R * 0.06; // jaw hinge plane
  // ---------------------------------------------------------- the plump, squishy flesh mass
  const prims: F[] = [
    ellF([0, R * 0.82, -R * 0.04], [R, R * 0.8, R * 0.94]), // round main mass
    ellF([0, R * 0.42, R * 0.04], [R * 1.07, R * 0.42, R * 0.9]), // belly settling onto the sand
    ellF([R * 0.5, R * 0.64, R * 0.5], [R * 0.44, R * 0.36, R * 0.38]), // puffy cheeks
    ellF([-R * 0.5, R * 0.64, R * 0.5], [R * 0.44, R * 0.36, R * 0.38]),
    ellF([0, R * 0.58, -R * 0.6], [R * 0.82, R * 0.46, R * 0.42]), // rump
    ellF([0, R * 0.9, R * 0.6], [R * 0.42, R * 0.3, R * 0.34]), // short blunt snout
  ];
  for (const s of [1, -1]) prims.push(ellF([s * eL[0] * 0.97, eL[1] - eyeR * 0.22, eL[2] - eyeR * 0.4], [eyeR * 1.3, eyeR * 1.12, eyeR * 1.2])); // eye mounds
  const dimples = [1, -1].map((s) => ellF([s * W * 0.93, mouthY(W) + R * 0.01, R * (mama ? 0.6 : 0.68)], [R * 0.1, R * 0.08, R * 0.1]));
  /** the chin crease and (mama) granny's soft roll round the sides and back */
  const fold = (x: number, y: number, z: number) => {
    const chin = Math.exp(-(((y - R * 0.38) / (R * 0.045)) ** 2)) * R * (mama ? 0.07 : 0.03) * (z > R * 0.45 && Math.abs(x) < R * 0.7 ? 1 : 0);
    if (!mama) return chin;
    const side = Math.min(1, Math.max(0, (Math.abs(x) - R * 0.45) / (R * 0.3))) * (z < R * 0.55 ? 1 : 0.2);
    return chin + Math.exp(-(((y - R * 0.52) / (R * 0.05)) ** 2)) * R * 0.08 * side;
  };
  const massF: F = (x, y, z) => {
    let d = prims[0](x, y, z);
    for (let i = 1; i < prims.length; i++) d = smin(d, prims[i](x, y, z), R * 0.28);
    for (const p of dimples) d = smax(d, -p(x, y, z), R * 0.08);
    return Math.max(d + fold(x, y, z), -y);
  };
  // ---------------------------------------------------------- the parts are regions of the one mass
  const thr: V3 = [0, mouthY0 - R * 0.36, R * 0.62];
  const inJaw = (x: number, y: number, z: number) => z > zH && y < mouthY(x) && y > mouthY(x) - R * 0.3 && Math.abs(x) < W + R * 0.05;
  const inThroat = (x: number, y: number, z: number) => !inJaw(x, y, z) && (x / (R * 0.4)) ** 2 + ((y - thr[1]) / (R * 0.2)) ** 2 + ((z - thr[2]) / (R * 0.3)) ** 2 < 1;
  const inHead = (x: number, y: number, z: number) => !inJaw(x, y, z) && !inThroat(x, y, z) && z > -R * 0.04 && y >= mouthY(x);
  const inBelly = (x: number, y: number, z: number) => !inJaw(x, y, z) && !inThroat(x, y, z) && !inHead(x, y, z) && y < R * 0.44 && z > -R * 0.35 && Math.abs(x) < R * 0.95;
  const inBody = (x: number, y: number, z: number) => !inJaw(x, y, z) && !inThroat(x, y, z) && !inHead(x, y, z) && !inBelly(x, y, z);
  // the mouth cavity behind the lips
  const cav: V3 = [0, mouthY0 - R * 0.01, R * 0.4];
  const cavR: V3 = [W * 0.8, R * (mama ? 0.15 : 0.11), R * 0.46];
  const lipT = Math.max(vs * 2, R * 0.085);
  const inCav = (x: number, y: number, z: number, s = 1) => ((x - cav[0]) / (cavR[0] * s)) ** 2 + ((y - cav[1]) / (cavR[1] * s)) ** 2 + ((z - cav[2]) / (cavR[2] * s)) ** 2 <= 1;
  // ---------------------------------------------------------- skin: blotches, granules, lateral band, belly, blush
  const BL: [number, number, number, number][] = [[0.36, 0.22, 0.2, 0.16], [0.3, -0.32, 0.22, 0.17], [0.62, -0.06, 0.13, 0.18], [0, -0.62, 0.2, 0.14], [0, 0.18, 0.12, 0.1]];
  const blotch = (x: number, z: number) => {
    let best = 9;
    for (const [bx, bz, rx, rz] of BL) {
      const w = 1 + 0.1 * Math.sin((z / R - bz) * 14 + bx * 9) + 0.07 * Math.sin(Math.abs(x / R) * 17);
      best = Math.min(best, (Math.hypot((Math.abs(x) / R - bx) / rx, (z / R - bz) / rz) - w) * Math.min(rx, rz) * R);
    }
    return best < -vs * 1.1 ? 1 : best < 0 ? 2 : best < vs * 1.1 ? 3 : 0;
  };
  const blushC = mixc(pal.blush, pal.skin, 0.45);
  const skinPaint = (x: number, y: number, z: number, n: V, d: number): number => {
    if (d < -vs * 2.5) return inCav(x, y, z, 1.3) ? MOUTH.floor : S.base;
    const bandY = R * 0.47 + R * 0.025 * Math.sin((z / R) * 7 + x / R * 3);
    const [a, b] = faceUV(x, y, z, n);
    if (y < bandY) {
      const cc = tone(BEL, n, 0.35);
      return granule(a, b, vs, 3) === 2 ? lit(BEL, cc) : cc;
    }
    if (y < bandY + R * 0.07) return tone(ramp(mixc(pal.belly, pal.skin, 0.45)), n, 0.2); // pale lateral band
    const bl = Math.hypot(Math.abs(x) - R * 0.56, y - (mouthY0 + R * 0.1), z - R * 0.72);
    if (bl < R * 0.17 && n[2] > 0) return bl < R * 0.11 ? pal.blush : blushC;
    const k = n[1] > -0.2 ? blotch(x, z) : 0;
    if (k === 2) return PATCH.dk;
    const Rm = k === 1 ? PATCH : k === 3 ? ramp(pal.hi) : S;
    const cc = tone(Rm, n, 0.05);
    const g = granule(a, b, vs, mama ? 5 : 4);
    return g === 2 ? lit(Rm, cc) : g === 1 ? shd(Rm, cc) : cc;
  };
  /** the head and jaw add the mouth: a dark line at the lips, lips and gums on the seam, the cavity walls */
  const mouthPaint = (jaw: boolean) => (x: number, y: number, z: number, n: V, d: number): number => {
    if (inCav(x, y, z, 1.18) && d < -lipT * 0.5) {
      if (z < cav[2] - cavR[2] * 0.5) return MOUTH.gullet;
      return jaw ? MOUTH.floor : frac(z / (vs * 3)) < 0.34 ? MOUTH.ridge : MOUTH.palate;
    }
    const my = mouthY(x);
    if (z > zH && Math.abs(x) < W + R * 0.05 && Math.abs(y - my) < vs * 1.6) {
      if (n[2] > 0.25 && d > -vs * 1.5 && Math.abs(y - my) < vs * 0.9) return MOUTH.line;
      if (d < -vs * 1.2) return d > -lipT ? LIP.base : MOUTH.gum;
    }
    return skinPaint(x, y, z, n, d);
  };
  // ---------------------------------------------------------- the parts
  const box: [V, V] = [[-R * 1.3, -vs, -R * 1.1], [R * 1.3, R * 1.75, R * 1.25]];
  cb.p('body', undefined, [0, C[1], 0]);
  cb.p('head', 'body', [0, C[1] - R * 0.1, R * 0.04]);
  cb.p('jaw', 'body', [0, mouthY(W), zH]);
  cb.p('throat', 'jaw', [0, thr[1] + R * 0.12, thr[2] - R * 0.04]);
  cb.p('belly', 'body', [0, R * 0.36, R * 0.1]);
  rast(cb.get('body').s, box, massF, (x, y, z, n, d) => {
    if (z > zH - vs * 1.5 && Math.abs(y - mouthY0) < R * 0.17 && Math.abs(x) < W * 0.75 && d < -vs) return MOUTH.gullet; // the back wall of the mouth
    return skinPaint(x, y, z, n, d);
  }, 0, inBody);
  rast(cb.get('head').s, box, massF, mouthPaint(false), 0, inHead);
  rast(cb.get('jaw').s, box, massF, mouthPaint(true), 0, inJaw);
  rast(cb.get('throat').s, box, massF, (x, y, z, n) => {
    const cc = tone(BEL, n, 0.35);
    return frac(z / (vs * 3)) < 0.25 ? shd(BEL, cc) : cc; // the soft pouch, finely creased
  }, 0, inThroat);
  rast(cb.get('belly').s, box, massF, skinPaint, 0, inBelly);
  for (const nm of ['head', 'jaw']) carve(cb.get(nm).s, [sub(cav, cavR), add(cav, cavR)], (x, y, z) => (inCav(x, y, z) && massF(x, y, z) < -lipT ? -1 : 1));
  // nostrils on the snout
  const hd = cb.get('head').s;
  for (const s of [1, -1]) {
    const y = R * 0.98;
    const z = surfZ(massF, s * R * 0.11, y, R * 1.4);
    if (z !== null) carve(hd, boxAround([s * R * 0.11, y, z], R * 0.06), ellF([s * R * 0.11, y, z], [R * 0.028, R * 0.022, R * 0.03]));
  }
  // ---------------------------------------------------------- big glossy modelled eyes under soft rigged lids
  for (const e of [eL, eR]) carve(hd, boxAround(e, eyeR * 1.2), ellF(e, [eyeR * 0.98, eyeR * 0.98, eyeR * 0.98]));
  const look = (s: number): V => [0.45 * s, 0.24, 0.86];
  for (const s of [1, -1]) {
    const e = s > 0 ? eL : eR;
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    cb.p(nm, 'head', e, c.evs);
    cb.rast(nm, boxAround(e, eyeR * 1.2), ellF(e, [eyeR, eyeR, eyeR]), eyePaint(e, eyeR, look(s), FROG_EYE, { pupil: 0.44, catchSide: -s }), eyeFlags(FROG_EYE));
    // the lid: a soft skin cap hugging the globe (pivot = eye centre; +X rotation closes it)
    const ax = nrm(mama ? [-0.2 * s, 1, -0.45] : [-0.16 * s, 1, -0.6]);
    const half = mama ? 1.15 : 0.98;
    const r0 = eyeR * 1.03 + c.lvs * 0.3, r1 = r0 + Math.max(c.lvs * 2.2, eyeR * 0.2);
    const ch = Math.cos(half), chr = Math.cos(half - Math.max(0.1, (c.lvs * 1.6) / r1));
    const ln = s > 0 ? 'lid_l' : 'lid_r';
    cb.p(ln, 'head', e, c.lvs);
    cb.rast(ln, boxAround(e, r1 * 1.1), (x, y, z) => {
      const q = sub([x, y, z], e), l = Math.hypot(q[0], q[1], q[2]) || 1e-6;
      return Math.max(Math.abs(l - (r0 + r1) / 2) - (r1 - r0) / 2, (ch - dot(q, ax) / l) * l);
    }, (x, y, z, n) => {
      const q = sub([x, y, z], e), l = Math.hypot(q[0], q[1], q[2]) || 1e-6;
      if (dot(q, ax) / l < chr) return PATCH.sh; // the lid rim
      const cc = tone(S, n, 0.05);
      return frac(dot(q, ax) / l / 0.12) < 0.25 ? shd(S, cc) : cc; // soft lid creases
    });
  }
  // ---------------------------------------------------------- tiny stubby arms with round-padded fingers
  const pad = ramp(mixc(pal.hi, 0xf8dcd2, 0.5));
  const limbPaint = (x: number, y: number, z: number, n: V, d: number) => {
    if (d < -vs * 2.5) return S.base;
    if (n[1] < -0.3 || y < R * 0.16) return tone(ramp(mixc(pal.skin, pal.belly, 0.45)), n, 0.2);
    const cc = tone(S, n, 0.05);
    const [a, b] = faceUV(x, y, z, n);
    if (frac(Math.hypot(x, z) / (R * 0.16)) < 0.18) return shd(S, cc); // soft barring
    const g = granule(a, b, vs, 4);
    return g === 2 ? lit(S, cc) : cc;
  };
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const X = (p: V): V => [p[0] * s, p[1], p[2]];
    const sh = X([R * 0.52, R * 0.4, R * 0.5]), el = X([R * 0.62, R * 0.22, R * 0.58]), wr = X([R * 0.58, R * 0.1, R * 0.72]);
    cb.p('leg_f' + sd, 'body', sh);
    cb.rast('leg_f' + sd, boxOf([sh, el, wr], R * 0.2), (x, y, z) => smin(capF(sh, el, R * 0.14, R * 0.13)(x, y, z), capF(el, wr, R * 0.13, R * 0.1)(x, y, z), R * 0.05), limbPaint);
    cb.p('foot_f' + sd, 'leg_f' + sd, wr);
    const fing: { f: F; tip: F }[] = [];
    for (let i = 0; i < 4; i++) {
      const a = -0.6 + i * 0.4;
      const tip: V = [wr[0] + Math.sin(a) * R * 0.17 * s, R * 0.04, wr[2] + Math.cos(a) * R * 0.16];
      fing.push({ f: capF([wr[0], R * 0.07, wr[2] + R * 0.04], tip, R * 0.045, R * 0.04), tip: ellF(tip, [R * 0.058, R * 0.042, R * 0.058]) });
    }
    cb.rast('foot_f' + sd, boxAround(wr, R * 0.32), (x, y, z) => {
      let d = ellF([wr[0], wr[1] - R * 0.05, wr[2] + R * 0.04], [R * 0.13, R * 0.06, R * 0.12])(x, y, z);
      for (const g of fing) d = smin(d, Math.min(g.f(x, y, z), g.tip(x, y, z)), R * 0.03);
      return Math.max(d, -y);
    }, (x, y, z, n, d) => {
      for (const g of fing) if (g.tip(x, y, z) < vs * 0.5) return tone(pad, n, 0.2);
      return limbPaint(x, y, z, n, d);
    });
    // fat folded hind legs + splayed little feet
    const hip = X([R * 0.62, R * 0.46, -R * 0.42]), ank = X([R * 0.72, R * 0.12, -R * 0.34]);
    cb.p('leg_b' + sd, 'body', hip);
    const thigh = ellF(X([R * 0.76, R * 0.3, -R * 0.34]), [R * 0.28, R * 0.24, R * 0.38]), calf = ellF(X([R * 0.84, R * 0.18, -R * 0.12]), [R * 0.18, R * 0.14, R * 0.26]);
    cb.rast('leg_b' + sd, boxAround(X([R * 0.78, R * 0.3, -R * 0.25]), R * 0.55), (x, y, z) => Math.max(smin(thigh(x, y, z), calf(x, y, z), R * 0.12), -y), limbPaint);
    cb.p('foot_b' + sd, 'leg_b' + sd, ank);
    const toes: { f: F; tip: F }[] = [];
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.27;
      const tip: V = X([R * 0.74 + Math.sin(a) * R * 0.24, R * 0.035, R * 0.02 + Math.cos(a) * R * 0.23]);
      toes.push({ f: capF(X([R * 0.74, R * 0.05, R * 0.02]), tip, R * 0.042, R * 0.036), tip: ellF(tip, [R * 0.055, R * 0.038, R * 0.055]) });
    }
    cb.rast('foot_b' + sd, boxAround(X([R * 0.76, R * 0.1, -R * 0.02]), R * 0.4), (x, y, z) => {
      let d = ellF(X([R * 0.74, R * 0.05, -R * 0.04]), [R * 0.15, R * 0.055, R * 0.22])(x, y, z);
      for (const g of toes) d = smin(d, Math.min(g.f(x, y, z), g.tip(x, y, z)), R * 0.03);
      return Math.max(d, -y);
    }, (x, y, z, n, d) => {
      for (const g of toes) if (g.tip(x, y, z) < vs * 0.5) return tone(pad, n, 0.2);
      return limbPaint(x, y, z, n, d);
    });
  }

  // ---------------------------------------------------------- mama: tongue, pearls, purse, the wig
  let top = C[1] + R * 0.86;
  const m3 = (p: V3) => [p[0], p[1], p[2]];
  const meta: Record<string, unknown> = {};
  if (mama) {
    // the long sticky tongue, folded back along the mouth floor: nested telescoping segments
    const N = 12, L = R * 0.44;
    const tRoot: V3 = [0, mouthY0 - R * 0.075, R * 0.62];
    const TG = R5(0xfaa8b2, 0xf08896, 0xe27884, 0xc65a6a, 0x9a3c4c);
    for (let i = 1; i <= N; i++) {
      const k = (i - 1) / (N - 1);
      const nm = 'tongue' + i;
      cb.p(nm, i === 1 ? 'jaw' : 'tongue' + (i - 1), tRoot);
      const rx = R * (0.15 - 0.035 * k), ry = R * (0.068 - 0.014 * k);
      const zc = tRoot[2] - L / 2;
      cb.rast(nm, [[-rx - vs, tRoot[1] - ry - vs, tRoot[2] - L - vs], [rx + vs, tRoot[1] + ry + vs, tRoot[2] + vs]], (x, y, z) => {
        const dy = (y - tRoot[1]) / ry;
        const q = Math.hypot(x / rx, dy > 0 ? Math.pow(Math.abs(dy), 1.3) : dy, (z - zc) / (L * 0.52));
        return (q - 1) * ry;
      }, (x, y, z, n) => {
        if (y > tRoot[1] + ry * 0.3) {
          if (Math.abs(x) < vs * 0.75) return TG.sh; // the midline groove
          return punct(x, z, vs, 3) ? TG.lt : TG.base; // papillae
        }
        return n[1] < -0.3 ? TG.lt : tone(TG, n, 0);
      });
    }
    const tip: V3 = [tRoot[0], tRoot[1], tRoot[2] - L];
    cb.p('tongue_tip', 'tongue' + N, tip);
    const pads = [ellF([R * 0.06, tip[1], tip[2] - R * 0.07], [R * 0.12, R * 0.08, R * 0.12]), ellF([-R * 0.06, tip[1], tip[2] - R * 0.07], [R * 0.12, R * 0.08, R * 0.12])];
    cb.rast('tongue_tip', boxAround(tip, R * 0.26), (x, y, z) => smin(pads[0](x, y, z), pads[1](x, y, z), R * 0.06), (x, y, z, n) => {
      if (Math.abs(x) < vs * 0.8 && y > tip[1]) return TG.sh; // the cleft
      return n[1] > 0.5 ? (punct(x, z, vs, 3) ? TG.hi : TG.lt) : tone(TG, n, 0);
    }, VF.SOLID | VF.METAL);
    meta.tongue = { segments: N, segLen: L, root: m3(tRoot), reach: (N - 1) * 0.95 * L + L + R * 0.12 };
    // pearl necklace resting in the fat fold under the chin
    const pearls: V[] = [];
    for (let a = -1.2; a <= 1.201; a += 0.13) pearls.push([Math.sin(a) * R * 0.98, R * 0.36 + Math.abs(Math.sin(a)) * R * 0.2, Math.cos(a) * R * 0.95]);
    const pr = R * 0.062;
    cb.rast('belly', boxOf(pearls, pr * 1.5), (x, y, z) => {
      let d = Infinity;
      for (const p of pearls) d = Math.min(d, Math.hypot(x - p[0], y - p[1], z - p[2]) - pr);
      return d;
    }, (_x, _y, _z, n) => tone(PEARL, n, 0.15), VF.SOLID | VF.METAL);
    // purse dangling from her left wrist: a soft sagging leather bag, a stitched seam, strap and a brass clasp
    const wr: V = [R * 0.58, R * 0.1, R * 0.72];
    cb.p('purse', 'foot_fl', [wr[0] + R * 0.04, wr[1] + R * 0.12, wr[2] + R * 0.02]);
    const pc: V = [wr[0] + R * 0.14, wr[1] + R * 0.02, wr[2] + R * 0.12];
    const bag: F = (x, y, z) => smin(ellF(pc, [R * 0.07, R * 0.12, R * 0.16])(x, y, z), ellF([pc[0], pc[1] - R * 0.07, pc[2]], [R * 0.075, R * 0.07, R * 0.17])(x, y, z), R * 0.05);
    const strap = tubeF([[pc[0], pc[1] + R * 0.11, pc[2] - R * 0.09], [pc[0], pc[1] + R * 0.21, pc[2]], [pc[0], pc[1] + R * 0.11, pc[2] + R * 0.09]], R * 0.022, R * 0.022, 10);
    const clasp = ellF([pc[0] + R * 0.035, pc[1] + R * 0.1, pc[2]], [R * 0.05, R * 0.02, R * 0.03]);
    cb.rast('purse', boxAround(pc, R * 0.3), (x, y, z) => Math.min(bag(x, y, z), strap.f(x, y, z), clasp(x, y, z)), (x, y, z, n) => {
      if (clasp(x, y, z) < vs * 0.5) return tone(BRASS, n, 0.2);
      if (strap.f(x, y, z) < vs * 0.5) return PURSE.sh;
      const cc = tone(PURSE, n, 0.05);
      if (Math.abs(y - (pc[1] + R * 0.05)) < vs * 0.5 && frac(z / (vs * 3)) < 0.62) return PURSE.hi; // the stitched seam
      const [a, b] = faceUV(x, y, z, n);
      return grain(a, b, vs, 5, 7) === 1 ? shd(PURSE, cc) : cc;
    }, (col) => (col === BRASS.hi || col === BRASS.lt || col === BRASS.base || col === BRASS.sh ? VF.SOLID | VF.METAL : 0));
    // the big fabulous curly wig, with corkscrew ringlets that bounce
    const wf: WigFit = { hc: [0, R * 1.08, -R * 0.15], hr: [R * 0.7, R * 0.56, R * 0.78], cr: R * 0.165, faceZ: R * 0.1, browY: eL[1] + eyeR + R * 0.05, faceX: R * 0.86, hangY: R * 0.9, ringLen: R * 0.5, ringR: R * 0.11, bowDir: [0.6, 0.66, 0.45], bowS: R * 0.17, bowRoll: -0.45, seed: 5 };
    const WVS = 1 / 58; // the wig on its own finer grid, so every curl's spiral reads
    cb.p('wig', 'head', [0, R * 1.55, -R * 0.16], WVS);
    const rnames = ['ringlet_l1', 'ringlet_l2', 'ringlet_r1', 'ringlet_r2'];
    const rings = wigRinglets(wf).map((a, i) => cb.p(rnames[i], 'wig', a, WVS));
    wigSculpt(cb.get('wig').s, wf, rings);
    const wm = cb.get('wig').model, b = wm.bounds();
    top = (b.maxY + 1) * WVS;
    cb.sock('wig_top', 'wig', [0, top - R * 0.06, wf.hc[2] - wf.hr[2] * 0.18]);
    meta.wig = { top, width: (b.maxX - b.minX + 1) * WVS };
  } else {
    top = Math.max(top, eL[1] + eyeR * 1.3);
  }
  cb.sock('head_top', 'head', [0, top, 0]);
  cb.sock('mouth', 'jaw', [0, mouthY0, R * 0.95]);
  cb.sock('back', 'body', [0, C[1] + R * 0.3, -R * 0.95]);
  return cb.build({
    kind: 'frog',
    height: top,
    radius: R * 1.12,
    length: R * 2,
    bodyCenter: m3(C),
    eyes: { l: m3(eL), r: m3(eR), radius: eyeR },
    throatCenter: m3(thr),
    /** puff: scale the `throat` part up to ~1.6x; jiggle: scale `belly`; blink: rotate `lid_l`/`lid_r` +X ~1.9 rad */
    puffMax: 1.6,
    headFrac: 0.5,
    hit: [{ node: 'body', offset: [0, 0, 0], r: R * 1.05, part: 'torso' }],
    ...meta,
    expressions: jawExpressions(mama ? { neutral: 0, happy: 0.1, surprised: 0.42, scared: 0.26, laugh: 0.46, sing: 0.5, hurt: 0.18, sleepy: 0.02 } : { neutral: 0, happy: 0.1, surprised: 0.36, scared: 0.26, laugh: 0.34, sing: 0.42, hurt: 0.15, sleepy: 0.02 }),
    defaultExpression: 'neutral',
  });
}
/** the front-most point of f along +Z at (x, y), searching back from z1 */
function surfZ(f: F, x: number, y: number, z1: number): number | null {
  for (let z = z1; z > -z1; z -= z1 / 200) if (f(x, y, z) <= 0) return z;
  return null;
}

/** the mama rain frog (big mouth, sticky tongue, big fabulous curly lilac wig, pearls, purse) ~0.9 m with the wig */
export const rainFrogMamaRig = memo((_: void): RigSpec => frog({ name: 'rain_frog_mama', vs: 1 / 52, evs: 1 / 72, lvs: 1 / 52, R: 30 / 70, pal: MAMA_PAL, eyeK: 0.28, mama: true, seed: 7 }));
/** a tiny rain froglet, ~0.19 m; variant 0-4 = colour morph */
export const rainFrogBabyRig = memo((o: { variant?: number } = {}): RigSpec => {
  const v = (((o?.variant ?? 0) % BABY_PALS.length) + BABY_PALS.length) % BABY_PALS.length;
  return frog({ name: 'rain_frog_baby_' + v, vs: 1 / 104, evs: 1 / 180, lvs: 1 / 150, R: 13 / 116, pal: BABY_PALS[v], eyeK: 0.38, mama: false, seed: 11 + v * 3 });
});

// ---------------------------------------------------------------- the moths she snaps out of the air
/** signed distance to a simple polygon in 2D (negative inside) */
function polyD(u: number, v: number, P: [number, number][]): number {
  let d = Infinity, sgn = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i];
    const ex = bx - ax, ey = by - ay, wx = u - ax, wy = v - ay;
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
    const c1 = v >= ay, c2 = v < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sgn = -sgn;
  }
  return sgn * d;
}
/**
 * A fluffy little desert moth, ~7 cm wingspan (parts `body`, `wing_l`, `wing_r`; flap = rotate the wings
 * about Z). Sculpted on a 1 mm grid: a furred head and thorax in layered backswept locks with a fluffy
 * collar, a segmented banded abdomen ending in a tuft, big glossy modelled compound eyes, feathered
 * (bipectinate) antennae, furry palps and six jointed legs. The wings have real thickness (3 voxels at
 * the root tapering to 1 at the margin) with raised veins on top, wavy cross lines, kidney and ring
 * spots, a pale subterminal zigzag and a chequered fringe; rosy hindwings tuck beneath.
 */
export const desertMothRig = memo((_: void): RigSpec => {
  const rig = new CRig('desert_moth', 1 / 1000);
  const body = rig.part('body', undefined, [0, 0, 0]);
  const s1 = new Sc(body, 1);
  const FUR = R5(0xfbf3de, 0xece0c4, 0xd9c8a2, 0xbca47a, 0x8a7350);
  const BAND = R5(0xcaa87e, 0xae8c62, 0x94744e, 0x74583a, 0x4e3a26);
  const LEG = R5(0xd8c2a0, 0xbaa07c, 0x9c805e, 0x7a6046, 0x54402e);
  const MI: Iris = { lt: 0x8a6c48, base: 0x4c3a2a, dk: 0x1e1812, pupil: 0x0a0806 };
  // ------------------------------------------------ the furred body
  const headM = ellF([0, 0.6, 9.4], [2.5, 2.4, 2.1]);
  const collar = ellF([0, 1.3, 7.3], [3.4, 3.1, 1.7]);
  const thorax = ellF([0, 1.0, 3.6], [3.7, 3.5, 4.1]);
  const abdo: F = (x, y, z) => {
    const t = Math.max(0, Math.min(1, -z / 15));
    const r = 3.1 * (1 - 0.55 * t * t) + (z < -0.6 ? 0.32 * Math.cos((-z / 2.1) * Math.PI * 2) : 0);
    return Math.max(Math.hypot(x, (y - (0.2 - t * 1.2)) * 1.08) - r, -15.2 - z, z - 1.5);
  };
  const tuft = capF([0, -1.0, -14.6], [0, -1.2, -17.2], 1.5, 0.5);
  // layered locks: short backswept tufts over the collar and thorax, a forward tuft on the frons
  const locksL: F[] = [];
  for (let ring = 0; ring < 5; ring++)
    for (let a = 0; a < 9; a++) {
      const ang = -1.2 + (a / 8) * 2.4 + (ring & 1) * 0.13, zz = 7.6 - ring * 1.8;
      const rr = ring === 0 ? 3.0 : 3.3;
      const p: V = [Math.sin(ang) * rr, 1.1 + Math.cos(ang) * rr * 0.95, zz];
      const out: V = nrm([Math.sin(ang), Math.cos(ang), 0]);
      locksL.push(capF(p, add(p, add(mul(out, 0.9), [0, 0, -2.0])), 1.0, 0.35));
    }
  locksL.push(capF([0, 2.3, 10.2], [0, 2.9, 11.6], 1.1, 0.4));
  const furF: F = (x, y, z) => {
    let d = smin(smin(thorax(x, y, z), collar(x, y, z), 1.0), headM(x, y, z), 0.9);
    d = smin(d, abdo(x, y, z), 0.8);
    d = smin(d, tuft(x, y, z), 0.8);
    for (const l of locksL) d = Math.min(d, l(x, y, z));
    return d;
  };
  const eyes = [1, -1].map((s) => ({ s, c: [s * 2.05, 0.9, 10.0] as V, f: ellF([s * 2.05, 0.9, 10.0], [1.9, 1.9, 1.9]) }));
  // feathered antennae: a gently arched shaft with paired barbs swept toward the tip
  const ants = [1, -1].map((s) => tubeF([[s * 0.8, 2.6, 10.6], [s * 2.2, 5.0, 12.4], [s * 4.2, 7.2, 14.2], [s * 6.4, 8.4, 15.2]], 0.78, 0.62, 30));
  const barbs: F[] = [];
  ants.forEach((A, ai) => {
    const s = ai === 0 ? 1 : -1;
    for (let k = 0; k < 9; k++) {
      const t = 0.18 + k * 0.09, idx = Math.round(t * (A.pts.length - 1));
      const p = A.pts[idx], q = A.pts[Math.min(A.pts.length - 1, idx + 1)];
      const T = nrm(sub(q, p)), side = nrm(cross(T, [0, 1, 0]));
      const L = 2.5 * (1 - 0.55 * t);
      for (const e of [1, -1]) barbs.push(capF(p, add(p, mul(nrm(add(add(mul(side, e * s), mul(T, 0.55)), [0, -0.35, 0])), L)), 0.62, 0.55));
    }
  });
  const palps = [1, -1].map((s) => capF([s * 0.8, -0.6, 11.0], [s * 0.7, 0.5, 12.7], 0.9, 0.7));
  // six jointed legs: femur, tibia, tarsus; fore legs reach forward, hind legs back
  const legs: { f: F; a: V; b: V; seg: number }[] = [];
  for (const s of [1, -1])
    for (let i = 0; i < 3; i++) {
      const fz = [1.3, 0.1, -1.4][i];
      const H: V = [s * 1.7, -1.4, 5.0 - i * 1.6], K: V = [s * 4.5, -1.2, H[2] + fz * 1.7], A: V = [s * 5.8, -4.4, K[2] + fz * 1.5], Tt: V = [s * 6.5, -5.8, A[2] + fz * 0.9];
      legs.push({ f: capF(H, K, 0.9, 0.78), a: H, b: K, seg: 0 }, { f: capF(K, A, 0.78, 0.66), a: K, b: A, seg: 1 }, { f: capF(A, Tt, 0.64, 0.56), a: A, b: Tt, seg: 2 });
    }
  const all: F = (x, y, z) => {
    let d = furF(x, y, z);
    for (const e of eyes) d = Math.min(d, e.f(x, y, z));
    for (const a of ants) d = Math.min(d, a.f(x, y, z));
    for (const b of barbs) d = Math.min(d, b(x, y, z));
    for (const p of palps) d = Math.min(d, p(x, y, z));
    for (const l of legs) d = Math.min(d, l.f(x, y, z));
    return d;
  };
  const eyeP = eyes.map((e) => eyePaint(e.c, 1.9, [e.s * 0.85, 0.25, 0.48], MI, { catchSide: e.s, pupil: 0.3 }));
  rast(s1, [[-9, -7, -18.5], [9, 10.5, 17]], all, (x, y, z, n, d) => {
    for (let i = 0; i < 2; i++) if (eyes[i].f(x, y, z) < 0.45) return eyeP[i](x, y, z, n, d);
    for (const a of ants) if (a.f(x, y, z) < 0.45) return a.at(x, y, z)[0] > 0.9 ? BAND.dk : BAND.sh;
    for (const b of barbs) if (b(x, y, z) < 0.45) return BAND.lt;
    for (const l of legs)
      if (l.f(x, y, z) < 0.45) {
        if (l.seg === 0) return tone(FUR, n, -0.05); // hairy femur
        const t = dot(sub([x, y, z], l.a), nrm(sub(l.b, l.a)));
        return l.seg === 2 && frac(t / 1.3) < 0.4 ? LEG.dk : tone(LEG, n, 0.05); // ringed tarsi
      }
    for (const p of palps) if (p(x, y, z) < 0.45) return tone(FUR, n, -0.1);
    if (d < -2.4) return FUR.base;
    if (z < 0.8 && tuft(x, y, z) > 0.45) {
      const c = frac(-z / 2.1) < 0.36 ? tone(BAND, n, 0.05) : tone(FUR, n, -0.05); // banded abdomen segments
      return n[1] < -0.5 ? shd(FUR, c) : c;
    }
    const c = tone(FUR, n, 0.08);
    const [a, b] = faceUV(x, y, z, n);
    const k = locks(a, b, 1, 2, 4);
    return k === 1 ? shd(FUR, c) : k === 2 ? lit(FUR, c) : c;
  }, (col) => (col === MI.lt || col === MI.base ? VF.SOLID | VF.EMISSIVE | VF.METAL : col === MI.dk || col === MI.pupil || col === CATCH ? VF.SOLID | VF.METAL : VF.SOLID | VF.SOFTAO));
  // ------------------------------------------------ the wings: thick at the root, veined, patterned
  const R0: V3 = [2.4, 2.6, 5.4];
  const wl = rig.part('wing_l', 'body', R0);
  const FW: [number, number][] = [[0, 1.2], [8, 3.0], [18, 4.6], [27, 5.6], [31.5, 5.0], [33, 3.2], [31, -2], [27.5, -7.5], [23.5, -11.5], [16, -10.5], [8, -7.5], [2, -4.5], [0, -2.5]];
  const HW: [number, number][] = [[0.5, -2], [8, -6.5], [15.5, -9.5], [20, -12.5], [20.5, -15.5], [17, -18.5], [11, -19.5], [5.5, -16], [1.5, -10], [0, -5]];
  const VEINS = [0.1, -0.06, -0.2, -0.34, -0.48];
  const onVein = (u: number, v: number) => {
    const rho = Math.hypot(u, v), be = Math.atan2(v, u);
    return rho > 3.5 && VEINS.some((b) => Math.abs(be - b) * rho < 0.5);
  };
  const foreCol = (u: number, v: number, de: number) => {
    const rho = Math.hypot(u, v), be = Math.atan2(v, u);
    if (de > -1.3 && v > 1.2) return 0x8c6e4e; // the dark costa
    if (de > -1.1) return frac(be * 6) < 0.32 ? 0x8a6a4a : 0xf2e8d2; // chequered fringe
    const kid = Math.hypot((u - 14.5) / 2.2, (v + 1.6) / 3.0);
    if (kid < 1) return kid < 0.55 ? 0xe8d8b8 : 0x684a30; // kidney spot
    const orb = Math.hypot(u - 9.6, v - 0.2);
    if (orb < 1.4) return orb < 0.7 ? 0xe4d2ae : 0x6e5236; // ring spot
    if (Math.abs(rho - (9 + 0.8 * Math.sin(be * 9))) < 0.6) return 0x6a4e34; // antemedial line
    const pm = 19.5 + 1.0 * Math.sin(be * 12);
    if (Math.abs(rho - pm) < 0.6) return 0x6a4e34; // postmedial line
    if (Math.abs(rho - pm - 1.2) < 0.55) return 0xeadcbc; // its pale shadow
    if (Math.abs(rho - 25.5 - 0.8 * Math.sign(Math.sin(be * 16))) < 0.55) return 0xeee2c6; // subterminal zigzag
    if (onVein(u, v)) return 0xa28460;
    return rho < 9 ? 0xc9ad86 : rho > 22 ? 0xc0a07a : 0xd6c09a;
  };
  const hindCol = (u: number, v: number, de: number) => {
    const rho = Math.hypot(u, v);
    if (de > -1.0) return 0xf2e6da; // pale fringe
    if (de > -3.0) return 0x8e6858; // dark border band
    if (rho < 5) return 0xd6bc9c; // hairy base
    return rho > 6 && [-0.5, -0.8, -1.1].some((b) => Math.abs(Math.atan2(v, u) - b) * rho < 0.45) ? 0xd4ae9a : 0xe6c2ae;
  };
  for (let i = Math.floor(R0[0]); i <= R0[0] + 34; i++)
    for (let k = Math.floor(R0[2] - 21); k <= R0[2] + 7; k++) {
      const u = i + 0.5 - R0[0], v = k + 0.5 - R0[2];
      const df = polyD(u, v, FW), dh = polyD(u, v, HW);
      const fore = df < 0, hind = !fore && dh < 0;
      if (!fore && !hind) continue;
      const yc = R0[1] + 0.12 * u + 0.004 * u * u - (hind ? 1.3 : 0);
      const h = Math.max(0.5, 1.5 - 1.05 * Math.min(1, u / 30)) * (hind ? 0.85 : 1);
      const col = fore ? foreCol(u, v, df) : hindCol(u, v, dh);
      const under = mixc(col, 0xf2e8d4, 0.45);
      const j0 = Math.round(yc - h), j1 = Math.max(j0, Math.round(yc + h) - 1);
      for (let j = j0; j <= j1; j++) wl.set(i, j, k, j === j0 && j1 > j0 ? under : col);
      // raised veins and costa on the upper face, so the wing reads edge-on
      const costa = df > -1.3 && v > 1.2;
      if (fore && u < 26 && (costa || onVein(u, v))) wl.set(i, j1 + 1, k, costa ? 0x7c5e40 : 0x9a7c58);
    }
  rig.mirror('wing_l', 'wing_r');
  return rig.build({ kind: 'moth', span: 0.072 });
});
