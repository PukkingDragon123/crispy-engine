// Shared sculpt helpers for Cleopatra's court (lions, guard, queen, barge), on the SDF kit
// (enemies/sdf.ts) and the per-part-grid rig builder (enemies/critterKit.ts CB):
//  - cutRast: sculpt one continuous SDF on the rig grid, then hand each voxel to the part of its
//    nearest bone (buried voxels near a joint go to the runner-up too, so a bend never opens a gap).
//  - designed surface patterns (CONTRACT.md rule 4): short-hair fur strokes, linen pleats, bead rows
//    for the broad usekh collars. Structured lines one tone apart, never per-voxel noise.
import { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { Sc, VF } from '../enemies/real/sculpt';
import type { CB } from '../enemies/critterKit';
import { rast, frac, type Box, type F, type Paint, type Ramp, type V } from '../enemies/sdf';

export const TURQ: Ramp = { hi: 0x9ef0e0, lt: 0x56cfbc, base: 0x2ea493, sh: 0x1d7468, dk: 0x0f443c };
/** the shadow-figure body: near-black, cool, with a faint plane ramp so the anatomy still reads */
export const INK: Ramp = { hi: 0x2c2832, lt: 0x221f27, base: 0x18161c, sh: 0x111015, dk: 0x0a090c };

export interface CutBone {
  part: string;
  a: V;
  b: V;
  r: number;
  only?: (x: number, y: number, z: number) => boolean;
}
const segD = (x: number, y: number, z: number, a: V, b: V) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1e-9)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t);
};
const buried = (m: VoxelModel, i: number, j: number, k: number) =>
  m.has(i + 2, j, k) && m.has(i - 2, j, k) && m.has(i, j + 2, k) && m.has(i, j - 2, k) && m.has(i, j, k + 2) && m.has(i, j, k - 2);

/** rasterise f on the rig grid (all target parts share `vs` and have no rest rotation) and cut it by bones */
export function cutRast(cb: CB, vs: number, box: Box, f: F, paint: Paint, fl: number | ((c: number, x: number, y: number, z: number) => number), bones: CutBone[], slack = 1.35) {
  const s = new Sc(new VoxelModel('cut'), vs);
  rast(s, box, f, paint, fl);
  const tgt = bones.map((b) => cb.get(b.part).s.m);
  s.m.forEach((i, j, k, c, f2) => {
    const x = (i + 0.5) * vs, y = (j + 0.5) * vs, z = (k + 0.5) * vs;
    let best = -1, bd = 1e9, sec = -1, sd = 1e9;
    for (let q = 0; q < bones.length; q++) {
      const b = bones[q];
      if (b.only && !b.only(x, y, z)) continue;
      const d = segD(x, y, z, b.a, b.b) / b.r;
      if (d < bd) {
        sec = best;
        sd = bd;
        best = q;
        bd = d;
      } else if (d < sd) {
        sec = q;
        sd = d;
      }
    }
    if (best < 0) return;
    tgt[best].set(i, j, k, c, f2);
    if (sec >= 0 && sd < bd * slack && bones[sec].part !== bones[best].part && buried(s.m, i, j, k)) tgt[sec].set(i, j, k, c, f2);
  });
}

/** short-hair fur: staggered strokes `len` voxels long running along `along`, a row every `row`
 *  voxels across; 1 on a stroke (one tone down), 2 on the lit lip beside its root */
export function fur(across: number, along: number, vs: number, len = 6, row = 4): number {
  const B = across / vs, r = Math.floor(B / row), fb = B - r * row;
  const P = len + 3;
  const A = along / vs + ((r * 5) % 7) * P * 0.29, fa = A - Math.floor(A / P) * P;
  if (fb < 1 && fa < len) return 1;
  if (fb >= 1 && fb < 2 && fa < len * 0.4) return 2;
  return 0;
}
/** knife pleats across `a` (metres): a shadowed fold every `p` voxels with a lit crest beside it */
export function pleat(a: number, vs: number, p = 4): number {
  const A = frac(a / (p * vs)) * p;
  return A < 1 ? 1 : A < 2 ? 2 : 0;
}
/** a bead row index and whether this voxel sits on the gap between two beads:
 *  `v` across the band (metres from its edge, rows `rh` voxels tall), `u` along it (beads `bw` long) */
export function beadAt(u: number, v: number, vs: number, rh = 2, bw = 2): [number, boolean] {
  const row = Math.floor(v / (rh * vs));
  const U = u / vs + (row & 1) * bw * 0.5;
  return [row, frac(U / bw) * bw < 0.75];
}
/** colour flags: metal for the gold set, glow for the glow set, solid otherwise */
export const flagsBy = (metal: Set<number>, glow?: Set<number>, emis?: Set<number>) => (c: number) =>
  glow?.has(c) ? VF.SOLID | VF.EMISSIVE | VF.GLOW : emis?.has(c) ? VF.SOLID | VF.EMISSIVE : metal.has(c) ? VF.SOLID | VF.METAL : VF.SOLID;
