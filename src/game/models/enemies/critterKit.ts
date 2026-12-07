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
import { type Box, type F, type Paint, type Ramp, type V, add, dot, nrm, rast, sub } from './sdf';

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
  rast(name: string, box: Box, f: F, paint: Paint, fl: number | ((c: number, x: number, y: number, z: number) => number) = 0) {
    const P = this.get(name);
    const R = P.R, c = P.pivot;
    const ident = R[0] === 1 && R[4] === 1 && R[8] === 1;
    if (ident) return rast(P.s, box, f, paint, fl);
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
    });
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
