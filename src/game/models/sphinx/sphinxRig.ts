// THE SPHINX — the living colossus that guards the river gate of the Nile (wave-50 gate boss),
// sculpted to the art rules in models/CONTRACT.md ("Character and boss art rules") with the
// plane-grouped tones of enemies/sdf.ts. About 20.4 m to the uraeus and 35 m nose to tail tip.
//
// Three big shapes:
//  - the lion: a massive colossus in a stalking crouch. A deep barrel chest and a heavy shoulder
//    hump, short thick forelegs on big paws, the back sloping down to low, bunched haunches, the
//    hind legs folded under it, the tail curling on the ground. A carved mane of flame locks
//    ruffs the neck and shoulders behind the nemes; a broad usekh of gold, lapis and carnelian
//    holds the carnelian sun on the chest.
//  - the pharaoh's head, scaled up so the face reads: a strong square jaw, a calm stern mouth,
//    a straight nose, heavy lids over big glowing amber eyes (modelled, slit pupils; the boss
//    swaps in high-resolution eyeballs at runtime), kohl and gold liner, a plaited false beard.
//  - the nemes: wide gold and lapis bands, each engraved along its edge and its centre, a gold
//    headband with lapis inlay and a rearing gold uraeus; the striped lappets fall onto the chest.
// The stone: weathered limestone in large ashlar blocks (one voxel joints), a bedding line along
// every course and chisel strokes dressing alternate blocks; carved faces keep the horizontal
// bedding of the rock. A few long designed cracks (flagged emissive: the boss shader keeps them
// dark until the statue breaks) and five CRACK SITES, their own parts, whose seams open into
// glowing sunlight as it takes damage. No per-voxel noise anywhere.
//
// Rig (all parts authored in place: rest frames are rig axes; faces +Z, left = +X):
//   hips (root) → belly → chest → neck → head → jaw, brow_l/_r, eye_l/_r, lappet_l/_r
//   chest → gem, arm_l → fore_l → paw_l → toe1_l..toe4_l   (same _r)
//   hips → thigh_l → shin_l → foot_l (same _r), hips → tail1 → … → tail8
//   crack sites: crack_flank (belly), crack_back (belly), crack_shoulder (arm_r),
//   crack_haunch (thigh_r), crack_brow (head)
// meta.j holds rest joints in rig-local metres for the boss's IK and FX.
import {
  SRig, Grid, VoxelModel, VF, type V3, type RigSpec, type Field, type Paint,
  clamp01, sstep, h3, vn, cellEdge, pk, norm, add, sub, mirX, ell, ellV, cone, coneV, rbox, tube, smin, smax, bounds, castOnto,
} from './kit';
import { tone, type Ramp } from '../enemies/sdf';
import { mix } from '../../../engine/voxel/VoxelModel';

/** body voxels per metre; the head family, paws and gem are rebuilt at SPHINX_HI_S, the eyes at 20 */
export const SPHINX_S = 5.5;
export const SPHINX_HI_S = 7.5;
/** the parts built at the high resolution */
export const SPHINX_HI = ['head', 'jaw', 'brow_l', 'brow_r', 'lappet_l', 'lappet_r', 'crack_brow', 'gem', 'paw_l', 'paw_r', 'toe1_l', 'toe2_l', 'toe3_l', 'toe4_l', 'toe1_r', 'toe2_r', 'toe3_r', 'toe4_r'];
let S = SPHINX_S;
/** the head is sculpted in its own units and scaled up by this (1.3x the old head, so the face reads) */
const HS = 1.62;

// ----------------------------------------------------------------------------- palette (plane-grouped ramps)
const LIME_A: Ramp = { hi: 0xf3e5c4, lt: 0xe5d1a8, base: 0xd3bb8f, sh: 0xb0936a, dk: 0x7c6145 };
const LIME_B: Ramp = { hi: 0xeedab4, lt: 0xdcc398, base: 0xc8ad82, sh: 0xa58760, dk: 0x71573c };
const GOLD: Ramp = { hi: 0xffe8a4, lt: 0xf3c862, base: 0xdaa33c, sh: 0xa87322, dk: 0x6b4614 };
const LAPIS: Ramp = { hi: 0x7398dc, lt: 0x416bbc, base: 0x2d509c, sh: 0x1f3b78, dk: 0x14244c };
const CARN: Ramp = { hi: 0xf2906a, lt: 0xd65a3c, base: 0xb23c28, sh: 0x86281a, dk: 0x50160c };
const OCHRE: Ramp = { hi: 0xe6b494, lt: 0xd49c7c, base: 0xbd8264, sh: 0x9a644a, dk: 0x6a4030 };
const KOHL = 0x1d1a22;
const MOUTH = { gum: 0x5e2c24, deep: 0x2c120e, teeth: 0xece0c2, teethD: 0xc9b894 };
/** seam voxels carry their open colour; the boss shader keeps them dark until they open */
const SEAM = { core: 0xffd98a, hot: 0xffad42, edge: 0xf07a2c };
const GEM = { white: 0xfff0d8, hi: 0xff9a66, base: 0xe0442c, deep: 0x8e1a12, dark: 0x4a0a08 };
const EYE = { sclera: 0xeadcc0, scleraD: 0xc8b08a, iris0: 0xffc850, iris1: 0xf8a028, iris2: 0xd8721a, ring: 0x6e2a06, pupil: 0x140804, glint: 0xfff8e8 };

const frac = (v: number) => v - Math.floor(v);
const T = (r: Ramp, nx: number, ny: number, nz: number, b = 0) => tone(r, [nx, ny, nz], b);
/** one tone darker on the same ramp (engraved lines, bedding, chisel strokes) */
const dn = (r: Ramp, c: number) => (c === r.hi ? r.lt : c === r.lt ? r.base : c === r.base ? r.sh : r.dk);
const goldPk = (c: number) => pk(c, VF.METAL);

// ----------------------------------------------------------------------------- landmarks (rest pose, metres)
export const SJ = {
  hips: [0, 8.2, -9.6] as V3,
  belly: [0, 8.8, -3.4] as V3,
  chest: [0, 9.3, 2.2] as V3,
  neck: [0, 12.0, 6.4] as V3,
  head: [0, 13.1, 9.1] as V3,
  sh: [4.0, 8.9, 5.4] as V3,
  el: [4.6, 4.8, 3.2] as V3,
  wr: [4.4, 1.7, 6.3] as V3,
  paw: [4.4, 0, 8.3] as V3,
  hp: [3.6, 8.0, -10.0] as V3,
  kn: [4.3, 4.6, -6.2] as V3,
  hk: [4.0, 1.9, -12.6] as V3,
  ank: [4.0, 0.9, -11.2] as V3,
  hpaw: [4.0, 0, -10.0] as V3,
};
/** head centre: the origin of head-local (u, v, w) */
export const HC: V3 = [0, 14.9, 10.6];
const JAW_HINGE: V3 = [0, -0.95, 0.15];
const EYE_C: V3 = [0.86, 0.22, 1.74];
export const EYE_R = 0.37 * HS;
const TAIL: V3[] = [[0, 9.6, -13.4], [0, 8.8, -15.0], [0, 7.5, -16.2], [0, 6.0, -16.9], [0, 4.5, -17.3], [0.3, 3.1, -17.5], [0.7, 1.9, -17.9], [1.1, 1.15, -18.9], [1.6, 0.95, -20.3]];
const TAIL_R = [0.95, 0.86, 0.78, 0.7, 0.62, 0.56, 0.52, 0.48, 0.46];
const TOE_X = [-1.3, -0.44, 0.44, 1.3];
const TOE_L = [1.1, 1.38, 1.38, 1.15];
const fromH = (p: V3): V3 => [p[0] * HS + HC[0], p[1] * HS + HC[1], p[2] * HS + HC[2]];

// ----------------------------------------------------------------------------- the stone: ashlar blocks
interface StoneK {
  /** course height and block length (metres) */
  course?: number;
  len?: number;
}
/** designed cracks: polylines in a side view ((z, y) on the flanks, side +1 left / -1 right) or the top ((x, z)) */
const CRACKS: { side: number; top?: boolean; pts: [number, number][] }[] = [
  { side: 1, pts: [[6.4, 13.4], [5.9, 12.2], [6.3, 11.2], [5.6, 10.0], [5.8, 8.8], [5.3, 7.9]] },
  { side: 1, pts: [[5.9, 12.2], [6.8, 11.6], [7.1, 10.6]] },
  { side: 1, pts: [[-9.3, 11.3], [-9.9, 10.1], [-9.5, 9.1], [-10.4, 7.9], [-10.1, 6.8]] },
  { side: -1, pts: [[-0.9, 12.2], [-1.5, 11.0], [-1.1, 10.0], [-2.1, 8.9], [-1.9, 7.8], [-2.7, 6.7]] },
  { side: -1, pts: [[-1.5, 11.0], [-0.4, 10.3]] },
  { side: 0, top: true, pts: [[0.9, -7.0], [0.4, -5.7], [1.1, -4.4], [0.7, -3.0], [1.3, -1.9]] },
];
const crackBox = CRACKS.map((c) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [a, q] of c.pts) {
    b[0] = Math.min(b[0], a - 0.4);
    b[1] = Math.min(b[1], q - 0.4);
    b[2] = Math.max(b[2], a + 0.4);
    b[3] = Math.max(b[3], q + 0.4);
  }
  return b;
});
function segDist(a: number, b: number, p: [number, number], q: [number, number]) {
  const dx = q[0] - p[0], dy = q[1] - p[1];
  const t = clamp01(((a - p[0]) * dx + (b - p[1]) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(a - p[0] - dx * t, b - p[1] - dy * t);
}
function onCrack(x: number, y: number, z: number, nx: number, ny: number) {
  for (let i = 0; i < CRACKS.length; i++) {
    const c = CRACKS[i];
    let a: number, b: number;
    if (c.top) {
      if (ny < 0.45) continue;
      a = x;
      b = z;
    } else {
      if (nx * c.side < 0.3) continue;
      a = z;
      b = y;
    }
    const bx = crackBox[i];
    if (a < bx[0] || a > bx[2] || b < bx[1] || b > bx[3]) continue;
    for (let k = 0; k < c.pts.length - 1; k++) if (segDist(a, b, c.pts[k], c.pts[k + 1]) < 0.62 / S) return true;
  }
  return false;
}
/** limestone ashlar: one-voxel joints, a bedding line along each course, chisel strokes on dressed blocks */
function stone(x: number, y: number, z: number, nx: number, ny: number, nz: number, k: StoneK = {}): number {
  if (onCrack(x, y, z, nx, ny)) return pk(SEAM.edge, VF.EMISSIVE);
  const C = k.course ?? 1.45, L = k.len ?? 2.9, px = 1 / S;
  const row = Math.floor(y / C), fy = y - row * C;
  const flank = Math.abs(nx) >= Math.abs(nz);
  const along = (flank ? z : x + 0.37) + (row & 1) * L * 0.5;
  const col = Math.floor(along / L), fa = along - col * L;
  const hb = h3(row, col, flank ? 3 : 5, 11);
  const R = hb < 0.5 ? LIME_A : LIME_B;
  const c = T(R, nx, ny, nz, 0.02);
  if (fy < px * 1.02 && Math.abs(ny) < 0.86) return pk(R.dk);
  if (fa < px * 1.02 && Math.abs(ny) < 0.86) return pk(R.dk);
  if (Math.abs(fy - C * 0.5) < px * 0.51) return pk(dn(R, c));
  // the finish, a half step darker so it reads as tooling and bedding, not speckle
  const soft = mix(c, dn(R, c), 0.5);
  if ((hb * 7) % 1 < 0.55) {
    // a dressed block: long diagonal chisel strokes, alternating direction block to block
    const dir = (row + col) & 1 ? 1 : -1;
    if (frac((fa + dir * fy * 0.9) / 1.0) * 1.0 < px * 0.8) return pk(soft);
  } else if (Math.abs(fy - C * 0.25) < px * 0.51 || Math.abs(fy - C * 0.75) < px * 0.51) {
    // a bedded block: two more fine bedding lines
    return pk(soft);
  }
  return pk(c);
}
/** carved faces (the face, the ears, the beard): the horizontal bedding of the rock, finer */
function faceStone(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const c = T(LIME_A, nx, ny, nz, 0.06);
  void x;
  void z;
  // soft bedding lines a half step darker, so the face stays clean
  if (Math.abs(ny) < 0.8 && frac(y / 0.9) * 0.9 < 0.95 / S) return pk(mix(c, dn(LIME_A, c), 0.55));
  return pk(c);
}

// ----------------------------------------------------------------------------- crack sites
export interface CrackSite {
  name: string;
  part: string;
  c: V3;
  r: number;
  seed: number;
  dir: V3;
}
const SITES: CrackSite[] = [];
/** seam pattern inside a site: a jagged main fracture plus a cellular web that thins toward the rim */
function seamAt(s: CrackSite, x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const qx = x - s.c[0], qy = y - s.c[1], qz = z - s.c[2];
  const r = Math.hypot(qx, qy, qz);
  if (r > s.r) return 0;
  const k = 1 - r / s.r;
  const t = qx * s.dir[0] + qy * s.dir[1] + qz * s.dir[2];
  const px = ny * s.dir[2] - nz * s.dir[1], py = nz * s.dir[0] - nx * s.dir[2], pz = nx * s.dir[1] - ny * s.dir[0];
  const j = (vn(t * 1.6 + s.seed, 0, 0, 51) - 0.5) * 0.9 + (vn(t * 4.2 + s.seed, 1, 0, 52) - 0.5) * 0.25;
  const lx = qx - s.dir[0] * t - px * j, ly = qy - s.dir[1] * t - py * j, lz = qz - s.dir[2] * t - pz * j;
  const lat = Math.hypot(lx, ly, lz);
  if (lat < 0.09 + 0.1 * k) return lat < 0.06 ? 2 : 1;
  const e = cellEdge(x * 1.1 + s.seed, y * 1.1, z * 1.1, 70 + s.seed);
  return e < 0.05 * Math.sqrt(k) ? 1 : 0;
}
function sitePaint(s: CrackSite, base: Paint): Paint {
  return (x, y, z, nx, ny, nz) => {
    const m = seamAt(s, x, y, z, nx, ny, nz);
    if (m === 2) return pk(SEAM.core, VF.EMISSIVE);
    if (m === 1) return pk(SEAM.hot, VF.EMISSIVE);
    return base(x, y, z, nx, ny, nz);
  };
}

// ----------------------------------------------------------------------------- the mane: flame locks round the neck
const MA: V3 = [0, 11.0, 4.0];
const MD = norm([0, 3.4, 5.6]);
const MU = norm([0, 5.6, -3.4]);
const ROW = 1.0, LOCK = 0.9;
/** lock coordinates: s across the lock (-0.5..0.5), q along it (0 at the tip, 1 at the root), its half width */
function lockAt(x: number, y: number, z: number): [number, number, number, number] {
  const px = x - MA[0], py = y - MA[1], pz = z - MA[2];
  const t = py * MD[1] + pz * MD[2];
  const wy = py - MD[1] * t, wz = pz - MD[2] * t;
  const th = Math.atan2(px, wy * MU[1] + wz * MU[2]);
  const row = Math.floor(t / ROW), q = t / ROW - row;
  const a = (th * 3.2) / LOCK + (row & 1) * 0.5;
  const s = frac(a) - 0.5;
  const hw = 0.5 * Math.sqrt(clamp01(q / 0.38));
  return [s, q, hw, t];
}
/** where the mane covers the body (torso and neck), 0..1 */
function maneMask(x: number, y: number, z: number) {
  const r = collarR(x, y, z);
  if (r > 6.3) return 0;
  if (z > 5.0 && y < 12.7 && r > 2.0) return 0; // the collar's ground
  const [, , , t] = lockAt(x, y, z);
  return sstep(6.3, 5.6, r) * sstep(0.2, 0.9, t);
}
function maneBump(x: number, y: number, z: number) {
  const m = maneMask(x, y, z);
  if (m <= 0) return 0;
  const [s, , hw] = lockAt(x, y, z);
  if (hw < 0.02) return 0;
  return 0.24 * m * Math.max(0, 1 - (s / hw) ** 2);
}
function manePaint(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const [s, q, hw] = lockAt(x, y, z);
  const c = T(LIME_A, nx, ny, nz, 0.04);
  if (Math.abs(s) > hw - 0.1 || q < 0.07) return pk(LIME_A.dk);
  if (Math.abs(s) < 0.07 && q > 0.3) return pk(dn(LIME_A, c));
  if (q > 0.62 && Math.abs(Math.abs(s) - hw * 0.55) < 0.06) return pk(dn(LIME_A, c));
  return pk(c);
}

// ----------------------------------------------------------------------------- torso
const NB: V3 = [0, 11.9, 6.8]; // the collar wraps around this point (neck base)
let GEM_C: V3 = [0, 9.2, 8.4];
function torsoBase(x: number, y: number, z: number) {
  const ax = Math.abs(x);
  let d = ell(x, y, z, 0, 9.1, 3.6, 4.6, 5.0, 4.6); // the barrel chest
  d = smin(d, ell(ax, y, z, 2.8, 11.6, 4.4, 1.9, 2.6, 2.9), 1.4); // the shoulder blades: the hump
  d = smin(d, ell(x, y, z, 0, 12.2, 3.0, 2.2, 1.7, 3.4), 1.2); // the withers
  d = smin(d, ell(x, y, z, 0, 8.9, -2.0, 4.0, 3.9, 4.6), 2.2); // the ribs
  d = smin(d, ell(x, y, z, 0, 8.9, -6.4, 3.3, 2.9, 3.0), 2.0); // the waist
  d = smin(d, ell(x, y, z, 0, 8.2, -10.4, 3.8, 3.4, 3.8), 2.2); // the croup, low
  d = smin(d, ell(x, y, z, 0, 6.4, 6.4, 2.8, 2.5, 2.2), 1.6); // the brisket under the neck
  // the belly tucked up between the chest and the hind legs, the spine furrow
  d = smax(d, -ell(x, y, z, 0, 2.9, -4.6, 4.8, 2.4, 5.0), 1.4);
  d = smax(d, -ell(x, y, z, 0, 12.5, -2.5, 0.4, 0.45, 4.5), 0.5);
  return d;
}
const collarR = (x: number, y: number, z: number) => Math.hypot(x - NB[0], (y - NB[1]) * 1.05, (z - NB[2]) * 0.8);
function collarMask(x: number, y: number, z: number) {
  const r = collarR(x, y, z);
  return z > 5.0 && y < 12.7 ? sstep(2.2, 2.35, r) * (1 - sstep(4.55, 4.7, r)) : 0;
}
/** the gem's gold bezel: a raised ring around the stone */
const bezelF = (x: number, y: number, z: number) => {
  const r = Math.hypot((x - GEM_C[0]) / 1.12, (y - GEM_C[1]) / 1.36);
  return Math.hypot((r - 1.0) * 1.2, z - (GEM_C[2] - 0.05)) - 0.22;
};
function torsoF(x: number, y: number, z: number) {
  let d = torsoBase(x, y, z);
  if (d > 1.2) return d;
  d = smin(d, ell(x, y, z, GEM_C[0], GEM_C[1], GEM_C[2] - 0.45, 1.3, 1.55, 0.5), 0.3);
  d = Math.min(d, bezelF(x, y, z));
  d -= 0.2 * collarMask(x, y, z);
  return d - maneBump(x, y, z);
}
function torsoPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  if (bezelF(x, y, z) < 0.12) {
    // the bezel: gold, cut into lapis cells round the stone
    const a = Math.atan2(y - GEM_C[1], x - GEM_C[0]);
    if (nz > 0.5 && frac(a * 1.6) < 0.32) return pk(T(LAPIS, nx, ny, nz));
    return goldPk(T(GOLD, nx, ny, nz, 0.1));
  }
  if (Math.hypot((x - GEM_C[0]) / 1.3, (y - GEM_C[1]) / 1.55) < 1.0 && z > GEM_C[2] - 0.9) return goldPk(GOLD.sh);
  if (collarMask(x, y, z) > 0.5) {
    // the usekh: five bands, gold / lapis beads / gold / carnelian beads / gold drops, each gold band engraved
    const r = collarR(x, y, z);
    const t = (r - 2.3) / 0.46, ri = Math.max(0, Math.min(4, Math.floor(t))), f = t - ri;
    const ang = Math.atan2(x, -(y - NB[1]));
    const px = 1 / S;
    if (f * 0.46 < px * 0.9) return goldPk(GOLD.dk);
    if (ri === 0 || ri === 2) {
      const c = T(GOLD, nx, ny, nz, 0.1);
      return goldPk(Math.abs(f - 0.5) * 0.46 < px * 0.5 ? dn(GOLD, c) : c);
    }
    if (ri === 4) {
      // drop beads: gold and carnelian teardrops hanging off the last row
      const k = Math.floor(ang * 4.6), fa = frac(ang * 4.6);
      const w = 0.42 * (1 - f * 0.7);
      if (Math.abs(fa - 0.5) > w) return pk(T(LIME_A, nx, ny, nz));
      return k & 1 ? pk(T(CARN, nx, ny, nz, 0.1)) : goldPk(T(GOLD, nx, ny, nz, 0.1));
    }
    // bead rows: tube beads split by dark gaps
    const R = ri === 1 ? LAPIS : CARN;
    const n = ri === 1 ? 6.5 : 7.5;
    if (frac(ang * n + ri * 0.5) < 0.16) return pk(R.dk);
    return pk(T(R, nx, ny, nz, 0.1));
  }
  if (maneMask(x, y, z) > 0.35) return manePaint(x, y, z, nx, ny, nz);
  return stone(x, y, z, nx, ny, nz);
}

// ----------------------------------------------------------------------------- neck
function neckF(x: number, y: number, z: number) {
  let d = cone(x, y, z, 0, 11.0, 5.2, 0, 13.8, 9.2, 3.0, 2.5);
  d = smin(d, ell(x, y, z, 0, 12.4, 8.0, 2.3, 2.2, 1.8), 1.0);
  if (d > 1) return d;
  return d - maneBump(x, y, z);
}
function neckPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  if (collarMask(x, y, z) > 0.5) return torsoPaint(x, y, z, nx, ny, nz);
  if (maneMask(x, y, z) > 0.2) return manePaint(x, y, z, nx, ny, nz);
  return stone(x, y, z, nx, ny, nz);
}

// ----------------------------------------------------------------------------- head (u, v, w = head-local)
/** a calm, stern mouth: level, the corners pressed down a touch */
const mouthLine = (u: number) => -1.29 - 0.045 * sstep(0.3, 0.66, Math.abs(u));
/** almond eye opening (2D, u/v): a vesica tilted so the outer corner rises a little */
function lens(u: number, v: number, s: number) {
  const a = 0.06 * s;
  const cu = u - s * EYE_C[0], cv = v - EYE_C[1];
  const ru = cu * Math.cos(a) + cv * Math.sin(a), rv = -cu * Math.sin(a) + cv * Math.cos(a);
  const R = 0.8, o = 0.54;
  return Math.max(Math.hypot(ru, rv + o) - R, Math.hypot(ru, rv - o) - R);
}
const inCavity = (u: number, v: number, w: number) => ell(u, v, w, 0, -1.32, 1.25, 0.86, 0.36, 0.95);
/** stone teeth with long canines: the upper row hangs from the palate, the lower stands on the jaw */
function upperTeethF(u: number, v: number, w: number) {
  let d = 9;
  for (let i = -3; i <= 3; i++) {
    const ui = i * 0.155, canine = Math.abs(i) === 3;
    const wt = 2.02 - 0.5 * ui * ui;
    d = Math.min(d, cone(u, v, w, ui, -1.0, wt - 0.05, ui, canine ? -1.47 : -1.32, wt, canine ? 0.085 : 0.07, canine ? 0.02 : 0.05));
  }
  return d;
}
function lowerTeethF(u: number, v: number, w: number) {
  let d = 9;
  for (let i = -3; i <= 3; i++) {
    const ui = i * 0.155, canine = Math.abs(i) === 3;
    const wt = 2.02 - 0.5 * ui * ui;
    d = Math.min(d, cone(u, v, w, ui, -1.66, wt - 0.1, ui, canine ? -1.2 : -1.36, wt - 0.06, canine ? 0.08 : 0.065, canine ? 0.02 : 0.045));
  }
  return d;
}
const teethF = (u: number, v: number, w: number) => Math.min(upperTeethF(u, v, w), lowerTeethF(u, v, w));
function beardF(u: number, v: number, w: number) {
  const b = cone(u, v, w, 0, -2.3, 1.78, 0, -3.45, 2.02, 0.42, 0.47) + 0.035 * Math.sin(v * 22);
  return Math.max(b, -(v + 3.45));
}
function faceF(u: number, v: number, w: number) {
  const au = Math.abs(u), s = u >= 0 ? 1 : -1;
  let d = ell(u, v, w, 0, 0.5, -0.35, 2.05, 2.25, 2.3);
  d = smin(d, ell(u, v, w, 0, 0.95, 0.85, 1.85, 1.15, 1.5), 0.5);
  d = smin(d, ell(u, v, w, 0, -0.25, 1.0, 1.95, 1.35, 1.5), 0.5);
  d = smin(d, ell(u, v, w, 0, -1.05, 1.28, 1.32, 0.75, 1.12), 0.5);
  // cheekbones and full cheeks
  d = smin(d, ell(au, v, w, 1.3, -0.02, 1.42, 0.62, 0.44, 0.75), 0.35);
  d = smin(d, ell(au, v, w, 1.08, -0.7, 1.45, 0.72, 0.68, 0.74), 0.5);
  // the strong jaw: broad angles and a square chin
  d = smin(d, ell(au, v, w, 1.18, -1.5, 0.95, 0.62, 0.62, 0.9), 0.45);
  d = smin(d, cone(au, v, w, 1.62, -0.95, 0.1, 0.8, -1.95, 1.4, 0.55, 0.5), 0.5);
  d = smin(d, ell(u, v, w, 0, -1.95, 1.55, 1.02, 0.62, 0.86), 0.45);
  // brow ridge and heavy upper lids
  d = smin(d, ell(au, v, w, 0.9, 0.64, 1.98, 0.78, 0.22, 0.44), 0.25);
  d = smin(d, ell(au, v, w, EYE_C[0], 0.42, 2.06, 0.66, 0.16, 0.34), 0.12);
  d = smin(d, ell(au, v, w, EYE_C[0], -0.03, 2.07, 0.58, 0.1, 0.26), 0.1);
  // the nose: straight and broad
  let nose = cone(u, v, w, 0, 0.55, 2.18, 0, -0.42, 2.9, 0.2, 0.34);
  nose = smin(nose, ell(au, v, w, 0.3, -0.5, 2.6, 0.28, 0.22, 0.25), 0.15);
  nose = smin(nose, ell(u, v, w, 0, -0.46, 2.95, 0.3, 0.26, 0.28), 0.15);
  d = smin(d, nose, 0.2);
  d = smax(d, -ell(au, v, w, 0.18, -0.64, 2.76, 0.08, 0.06, 0.11), 0.04);
  // lips, the philtrum, the level mouth line and its pressed corners
  d = smin(d, ell(u, v, w, 0, -1.12, 2.3, 0.64, 0.16, 0.3), 0.12);
  d = smin(d, ell(au, v, w, 0.17, -1.0, 2.36, 0.15, 0.08, 0.15), 0.06);
  d = smin(d, ell(u, v, w, 0, -1.46, 2.22, 0.58, 0.16, 0.28), 0.12);
  d = smax(d, -ell(u, v, w, 0, -0.86, 2.48, 0.06, 0.16, 0.07), 0.04);
  d = smax(d, -ell(au, v, w, 0.66, mouthLine(0.66), 2.05, 0.07, 0.08, 0.12), 0.04);
  // ears
  d = smin(d, ell(au, v, w, 2.02, 0.0, 0.2, 0.24, 0.62, 0.42), 0.15);
  d = smax(d, -ell(au, v, w, 2.18, 0.0, 0.3, 0.11, 0.4, 0.24), 0.05);
  // the eye sockets (the eyes are their own parts)
  d = smax(d, -Math.max(lens(u, v, s), 1.62 - w), 0.05);
  // the mouth: a closed cavity behind the lips, stone teeth inside
  d = smax(d, -inCavity(u, v, w), 0.06);
  d = Math.min(d, teethF(u, v, w));
  // the plaited false beard
  return smin(d, beardF(u, v, w), 0.2);
}
/** nemes: cap, flared wings, back fall and the braided tail */
function nemesF(u: number, v: number, w: number) {
  const au = Math.abs(u);
  let cap = ell(u, v, w, 0, 0.72, -0.3, 2.3, 2.45, 2.7);
  cap = Math.max(cap, (1.38 - v) * sstep(0.5, 1.2, w) * (1 - sstep(1.55, 1.95, au)));
  const outer = au - (2.25 + (1.3 - v) * 0.36), inner = 1.8 - au;
  const front = w - (0.95 - (1.4 - v) * 0.1), back = -1.6 - (1.4 - v) * 0.2 - w;
  const top = v - 1.55, bot = -2.2 - v;
  const wing = Math.max(outer, inner, front, back, top, bot);
  let d = smin(cap, wing, 0.6);
  d = smin(d, Math.max(ell(u, v, w, 0, -1.0, -1.75, 2.0, 1.9, 1.05), -3.1 - v), 0.6);
  d = smin(d, cone(u, v, w, 0, -0.9, -2.45, 0, -3.7, -3.05, 0.55, 0.42) - 0.04 * Math.max(0, Math.sin(v * 15)), 0.3);
  if (v > 1.38 && v < 1.78 && w > 0.6) d -= 0.07;
  return d;
}
function uraeusF(u: number, v: number, w: number) {
  let d = tube(u, v, w, [[0, 1.95, 0.4], [0, 2.07, 1.3], [0, 1.98, 2.05], [0, 2.25, 2.38], [0, 2.7, 2.45]], [0.12, 0.14, 0.14, 0.13, 0.12]);
  d = smin(d, ell(u, v, w, 0, 2.62, 2.43, 0.36, 0.5, 0.1), 0.08);
  d = smin(d, ell(u, v, w, 0, 3.06, 2.52, 0.13, 0.11, 0.2), 0.06);
  return d;
}
function headF(x: number, y: number, z: number) {
  const u = (x - HC[0]) / HS, v = (y - HC[1]) / HS, w = (z - HC[2]) / HS;
  return Math.min(faceF(u, v, w), nemesF(u, v, w), uraeusF(u, v, w)) * HS;
}
function inJaw(u: number, v: number, w: number) {
  if (w < -0.1 || Math.abs(u) > 1.75 || v > -0.6) return false;
  if (inCavity(u, v, w) < 0.15) {
    const up = upperTeethF(u, v, w), lo = lowerTeethF(u, v, w);
    if (Math.min(up, lo) < 0.06) return lo < up;
  }
  const line = mouthLine(u) + Math.max(0, 1.9 - w) * 0.18;
  return v < line;
}
/** the nemes bands: wide gold and lapis, an engraved line on each edge and down each centre */
function nemesPaint(u: number, v: number, w: number, nx: number, ny: number, nz: number): number {
  const au = Math.abs(u);
  const px = 1 / S;
  if (v > 1.38 && v < 1.78 && w > 0.6) {
    // the headband: gold, a row of lapis inlays, engraved rims
    const c = T(GOLD, nx, ny, nz, 0.1);
    if ((v - 1.38) * HS < px * 0.95 || (1.78 - v) * HS < px * 0.95) return goldPk(GOLD.dk);
    const a = Math.atan2(u, w);
    if (Math.abs(v - 1.58) * HS < 0.2 && Math.abs(frac(a * 3.4) - 0.5) < 0.33) return pk(T(LAPIS, nx, ny, nz, 0.1));
    return goldPk(c);
  }
  const back = w < -1.2 && v < -0.6;
  let coord: number, mPer: number;
  if (back) {
    coord = v / 0.6;
    mPer = 0.6 * HS;
  } else {
    const rr = Math.hypot(au, v - 0.25);
    coord = Math.atan2(au, v - 0.25) / 0.27 + 0.5;
    mPer = 0.27 * rr * HS;
  }
  const k = Math.floor(coord), f = coord - k, e = px / mPer;
  const gold = (k & 1) === 0;
  const R = gold ? GOLD : LAPIS;
  const c = T(R, nx, ny, nz, 0.06);
  const fl = gold ? VF.METAL : VF.SOLID;
  if (f < e * 0.95) return pk(R.dk, fl);
  if (Math.abs(f - 0.5) < e * 0.5) return pk(dn(R, c), fl);
  return pk(c, fl);
}
function headPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const u = (x - HC[0]) / HS, v = (y - HC[1]) / HS, w = (z - HC[2]) / HS;
  const au = Math.abs(u), s = u >= 0 ? 1 : -1;
  // inside the mouth: teeth, gums, and a throat like a furnace
  if (inCavity(u, v, w) < 0.1) {
    if (teethF(u, v, w) < 0.05) return pk(ny > 0.3 || ny < -0.3 ? MOUTH.teeth : MOUTH.teethD);
    if (w < 0.75) return pk(w < 0.5 ? SEAM.core : SEAM.hot, VF.GLOW);
    return pk(w < 1.3 ? MOUTH.deep : MOUTH.gum);
  }
  const fF = faceF(u, v, w), nF = nemesF(u, v, w), uF = uraeusF(u, v, w);
  if (uF < fF && uF < nF) {
    // the uraeus: gold scales in rings, a lapis-and-carnelian hood, tiny glowing eyes
    if (v > 2.98 && v < 3.1 && au > 0.06 && au < 0.12 && w > 2.55) return pk(GEM.hi, VF.GLOW);
    if (v > 2.2 && v < 3.0 && w > 2.45 && nz > 0.4) return pk((Math.floor(v * 7) + Math.floor(au * 9)) % 2 ? T(LAPIS, nx, ny, nz) : T(CARN, nx, ny, nz));
    const c = T(GOLD, nx, ny, nz, 0.12);
    return goldPk(frac((v + w) / 0.2) < 0.2 ? dn(GOLD, c) : c);
  }
  if (nF < fF - 0.02) return nemesPaint(u, v, w, nx, ny, nz);
  // the plaited beard: herringbone plaits
  if (v < -2.3 && beardF(u, v, w) < 0.06) {
    const c = T(LIME_A, nx, ny, nz, 0.04);
    if (v < -3.38) return pk(c);
    return pk(frac(v * 3.6 + au * 2.4) < 0.22 ? dn(LIME_A, c) : c);
  }
  // kohl liner, a gold inlay rim, the cosmetic line to the temple
  if (w > 1.55 && au < 1.62 && v > -0.4 && v < 0.78) {
    const l = lens(u, v, s);
    const upper = v > EYE_C[1] + 0.02;
    if (l > -0.03 && l < (upper ? 0.08 : 0.025)) return pk(KOHL);
    if (upper && l >= 0.08 && l < 0.12 && Math.abs(u) < EYE_C[0] + 0.2) return goldPk(GOLD.base);
    const t = clamp01((au - 1.3) / 0.62), lv = 0.3 + 0.1 * t;
    if (au > 1.3 && au < 1.95 && Math.abs(v - lv) < 0.055) return pk(KOHL);
    if (au > 1.3 && au < 1.95 && Math.abs(v - lv) < 0.085) return goldPk(GOLD.base);
  }
  // lips: the old red ochre paint, the mouth line in shadow
  if (w > 2.0 && au < 0.72 && v < -0.92 && v > -1.68) {
    if (Math.abs(v - mouthLine(u)) < 0.07) return pk(mix(MOUTH.deep, LIME_A.dk, 0.4));
    return pk(mix(T(LIME_A, nx, ny, nz, 0.06), T(OCHRE, nx, ny, nz, 0.05), 0.45));
  }
  return faceStone(x, y, z, nx, ny, nz);
}
/** cells newly exposed inside the face when the jaw drops */
function headInner(x: number, y: number, z: number) {
  const u = (x - HC[0]) / HS, v = (y - HC[1]) / HS, w = (z - HC[2]) / HS;
  if (Math.abs(u) < 1.6 && v < -0.7 && v > -1.9 && w > 0) return pk(MOUTH.deep);
  return pk(LIME_A.dk);
}
// brows: painted kohl arcs carved in relief (their own parts, so they lift and knit); level and calm
const BROW: V3[][] = [0, 1].map((side) => {
  const s = side === 0 ? 1 : -1;
  return [[s * 0.32, 0.66, 2.38], [s * 0.72, 0.78, 2.3], [s * 1.12, 0.8, 2.14], [s * 1.5, 0.72, 1.86]] as V3[];
});
const browF = (side: number) => (x: number, y: number, z: number) => tube((x - HC[0]) / HS, (y - HC[1]) / HS, (z - HC[2]) / HS, BROW[side], [0.1, 0.12, 0.11, 0.08]) * HS;
// lappets: banded strips of the nemes falling in front of the shoulders onto the chest
const LAP_T: V3 = [2.3, -1.9, 0.35], LAP_B: V3 = [1.85, -4.88, -1.95];
function lappetF(s: number) {
  const Tp = toLocal(LAP_T, s), B = toLocal(LAP_B, s);
  const ax = norm(sub(B, Tp)), L = Math.hypot(B[0] - Tp[0], B[1] - Tp[1], B[2] - Tp[2]);
  const nrm = norm([0, ax[2], -ax[1]]);
  return (x: number, y: number, z: number) => {
    const q = sub([(x - HC[0]) / HS, (y - HC[1]) / HS, (z - HC[2]) / HS], Tp);
    const t = q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2];
    const n = q[0] * nrm[0] + q[1] * nrm[1] + q[2] * nrm[2] - 0.08 * Math.sin((t / L) * Math.PI);
    const ux = q[0] - ax[0] * t - nrm[0] * n;
    const half = 0.62 + 0.1 * (t / L);
    return rbox(ux, n, t, 0, 0, L * 0.5, half, 0.16, L * 0.5, 0.08) * HS;
  };
}
function toLocal(p: V3, s: number): V3 {
  return [p[0] * s, p[1], p[2]];
}
function lappetPaint(_x: number, y: number, _z: number, nx: number, ny: number, nz: number) {
  const v = (y - HC[1]) / HS;
  const coord = v / 0.6, k = Math.floor(coord), f = coord - k, e = 1 / S / (0.6 * HS);
  const gold = (k & 1) === 0;
  const R = gold ? GOLD : LAPIS;
  const c = T(R, nx, ny, nz, 0.06);
  const fl = gold ? VF.METAL : VF.SOLID;
  if (f < e * 0.95) return pk(R.dk, fl);
  if (Math.abs(f - 0.5) < e * 0.5) return pk(dn(R, c), fl);
  return pk(c, fl);
}

// ----------------------------------------------------------------------------- forelegs (left-local; the right side is sculpted mirrored)
function armF(x: number, y: number, z: number) {
  const { sh, el } = SJ;
  let d = ell(x, y, z, 3.5, 10.8, 5.0, 1.35, 2.7, 2.2); // the scapula and deltoid
  d = smin(d, ellV(x, y, z, sh, [2.15, 2.15, 2.15]), 0.9);
  d = smin(d, coneV(x, y, z, sh, el, 2.1, 1.65), 1.0);
  d = smin(d, ell(x, y, z, 4.55, 6.5, 3.0, 1.55, 2.0, 1.6), 1.0); // the triceps behind the elbow
  d = smin(d, ell(x, y, z, 4.45, 7.3, 6.0, 1.45, 1.9, 1.3), 0.8); // the biceps in front
  return d;
}
function foreF(x: number, y: number, z: number) {
  const { el, wr } = SJ;
  let d = ellV(x, y, z, el, [1.65, 1.6, 1.65]);
  d = smin(d, coneV(x, y, z, el, wr, 1.68, 1.28), 0.9);
  d = smin(d, ell(x, y, z, 4.55, 3.9, 3.9, 1.4, 1.7, 1.3), 0.9); // the flexors behind
  d = smin(d, ell(x, y, z, 4.45, 3.3, 5.3, 1.2, 1.6, 1.0), 0.7); // the extensors in front
  return d;
}
function pawF(x: number, y: number, z: number) {
  const px = x - SJ.paw[0], py = y, pz = z - SJ.paw[2];
  const wide = 1 + 0.05 * pz;
  let d = rbox(px / wide, py, pz, 0, 0.86, -0.3, 1.85, 0.84, 1.9, 0.7);
  d = smin(d, ell(px, py, pz, 0, 1.3, -0.5, 1.65, 0.8, 1.7), 0.6);
  d = smin(d, ell(px, py, pz, -0.05, 1.85, -1.9, 1.35, 1.25, 1.3), 0.7);
  d = smin(d, ell(px, py, pz, 0, 1.0, -2.3, 0.7, 0.62, 0.52), 0.3);
  for (let k = 0; k < 4; k++) d = smin(d, ell(px, py, pz, TOE_X[k], 1.1, 1.1, 0.56, 0.52, 0.56), 0.3);
  d = smin(d, ell(px, py, pz, -1.9, 1.5, -1.3, 0.38, 0.46, 0.4), 0.2);
  d = smin(d, tube(px, py, pz, [[-2.02, 1.35, -1.05], [-2.1, 1.0, -0.8], [-2.04, 0.72, -0.72]], [0.18, 0.12, 0.05]), 0.05);
  return Math.max(d, -py);
}
interface Toe {
  K: V3;
  T: V3;
  claw: V3[];
}
function toeGeom(k: number): Toe {
  const K: V3 = [SJ.paw[0] + TOE_X[k], 1.0, SJ.paw[2] + 1.15];
  const Tp: V3 = [K[0] + TOE_X[k] * 0.12, 0.72, K[2] + TOE_L[k]];
  const claw: V3[] = [[Tp[0], 0.78, Tp[2] + 0.05], [Tp[0], 0.6, Tp[2] + 0.42], [Tp[0], 0.26, Tp[2] + 0.58]];
  return { K, T: Tp, claw };
}
function toeF(k: number): Field {
  const g = toeGeom(k);
  return (x, y, z) => {
    let d = coneV(x, y, z, g.K, g.T, 0.62, 0.52);
    d = smin(d, ell(x, y, z, (g.K[0] + g.T[0]) / 2, 0.34, (g.K[2] + g.T[2]) / 2 + 0.1, 0.46, 0.3, 0.54), 0.2);
    d = Math.min(d, tube(x, y, z, g.claw, [0.22, 0.15, 0.06]));
    return Math.max(d, -y);
  };
}
const legPaint = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => stone(x, y, z, nx, ny, nz, y < 3.4 ? { course: 0.95, len: 1.7 } : {});
/** gold claw caps: hammered bands */
function clawPaint(along: number, nx: number, ny: number, nz: number) {
  const c = T(GOLD, nx, ny, nz, 0.12);
  return goldPk(frac(along / 0.22) < 0.25 ? dn(GOLD, c) : c);
}
function toePaint(k: number): Paint {
  const g = toeGeom(k);
  return (x, y, z, nx, ny, nz) => {
    const ax = Math.abs(x);
    const tz = z - g.T[2];
    if (tz > 0.22 && Math.abs(ax - Math.abs(g.T[0])) < 0.28) return clawPaint(tz + y, nx, ny, nz);
    // the toe in three carved segments, a pad line under it
    const c = T(LIME_A, nx, ny, nz, 0.05);
    const seg = (z - g.K[2]) / (g.T[2] - g.K[2]);
    if (Math.abs(frac(seg * 2.2) - 0.5) > 0.44 && Math.abs(ny) < 0.8) return pk(LIME_A.dk);
    if (y < 0.4 && Math.abs(ny) < 0.6) return pk(dn(LIME_A, c));
    return pk(c);
  };
}
function pawPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  // the dewclaw's gold cap
  const px = Math.abs(x) - SJ.paw[0], pz = z - SJ.paw[2];
  if (px < -1.85 && y < 1.2 && pz > -1.2 && pz < -0.5) return clawPaint(y - pz, nx, ny, nz);
  return stone(x, y, z, nx, ny, nz, { course: 0.95, len: 1.7 });
}

// ----------------------------------------------------------------------------- hind legs (left-local)
function thighF(x: number, y: number, z: number) {
  const { hp, kn } = SJ;
  let d = ell(x, y, z, 3.2, 8.4, -10.3, 2.0, 3.1, 3.5); // the haunch
  d = smin(d, coneV(x, y, z, hp, kn, 2.45, 1.55), 1.2);
  d = smin(d, ell(x, y, z, 4.0, 6.2, -7.6, 1.55, 2.0, 1.75), 1.0); // quadriceps
  d = smin(d, ell(x, y, z, 3.7, 6.6, -11.8, 1.6, 2.3, 1.75), 1.0); // hamstrings
  return d;
}
function shinF(x: number, y: number, z: number) {
  const { kn, hk } = SJ;
  let d = ellV(x, y, z, kn, [1.45, 1.45, 1.45]);
  d = smin(d, coneV(x, y, z, kn, hk, 1.42, 0.85), 0.9);
  d = smin(d, ell(x, y, z, 4.15, 4.4, -9.0, 1.2, 1.4, 1.8), 0.9); // the calf
  d = smin(d, coneV(x, y, z, [4.0, 3.8, -10.8], hk, 0.5, 0.45), 0.4); // the Achilles tendon
  return d;
}
function footF(x: number, y: number, z: number) {
  const { hk, hpaw } = SJ;
  const mt: V3 = [hpaw[0], 1.0, hpaw[2] - 0.7];
  let d = ellV(x, y, z, hk, [0.95, 0.95, 1.05]);
  d = smin(d, coneV(x, y, z, hk, mt, 0.9, 0.95), 0.6);
  const px = x - hpaw[0], py = y, pz = z - hpaw[2];
  d = smin(d, rbox(px, py, pz, 0, 0.72, -0.1, 1.55, 0.7, 1.6, 0.56), 0.6);
  d = smin(d, ell(px, py, pz, 0, 1.08, -0.3, 1.35, 0.66, 1.45), 0.5);
  for (let k = 0; k < 4; k++) {
    const tx = TOE_X[k] * 0.88, tl = TOE_L[k] * 0.82;
    d = smin(d, cone(px, py, pz, tx, 0.8, 1.05, tx * 1.1, 0.6, 1.05 + tl, 0.5, 0.42), 0.25);
    d = Math.min(d, tube(px, py, pz, [[tx * 1.1, 0.66, 1.1 + tl], [tx * 1.1, 0.48, 1.38 + tl], [tx * 1.1, 0.2, 1.5 + tl]], [0.2, 0.14, 0.06]));
  }
  return Math.max(d, -py);
}
function footPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const pz = z - SJ.hpaw[2];
  for (let k = 0; k < 4; k++) {
    const tx = TOE_X[k] * 0.88 * 1.1, tl = TOE_L[k] * 0.82;
    if (pz > 1.2 + tl && Math.abs(Math.abs(x) - SJ.hpaw[0] - tx) < 0.26) return clawPaint(pz + y, nx, ny, nz);
  }
  return legPaint(x, y, z, nx, ny, nz);
}

// ----------------------------------------------------------------------------- tail
const TUFT_C = add(TAIL[8], [0.45, 0.05, -0.9]);
function tailF(i: number): Field {
  const a = TAIL[i], b = TAIL[i + 1];
  return (x, y, z) => {
    let d = coneV(x, y, z, a, b, TAIL_R[i], TAIL_R[i + 1]);
    d = smin(d, ellV(x, y, z, a, [TAIL_R[i] * 1.04, TAIL_R[i] * 1.04, TAIL_R[i] * 1.04]), 0.2);
    if (i === TAIL.length - 2) {
      // the tuft: chiselled locks flaring like a flame
      const c = TUFT_C;
      let t = ellV(x, y, z, c, [0.95, 0.8, 1.35]);
      const ang = Math.atan2(y - c[1], x - c[0]);
      t += 0.12 * Math.max(0, Math.sin(ang * 7 + (z - c[2]) * 2.2));
      d = smin(d, t, 0.4);
    }
    return d;
  };
}
function tailPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const c = TUFT_C;
  if (Math.hypot(x - c[0], y - c[1], (z - c[2]) * 0.7) < 1.25) {
    const ang = Math.atan2(y - c[1], x - c[0]);
    const k = T(LIME_A, nx, ny, nz, 0.05);
    const g = Math.sin(ang * 7 + (z - c[2]) * 2.2);
    return pk(g < -0.55 ? LIME_A.dk : g > 0.85 ? dn(LIME_A, k) : k);
  }
  return stone(x, y, z, nx, ny, nz, { course: 0.95, len: 1.9 });
}

// ----------------------------------------------------------------------------- the gem and the rig's own (low-res) eyes
function gemF(x: number, y: number, z: number) {
  return ell(x, y, z, GEM_C[0], GEM_C[1], GEM_C[2] + 0.05, 0.98, 1.22, 0.62);
}
function gemPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  void nz;
  const dx = (x - GEM_C[0]) / 0.98, dy = (y - GEM_C[1]) / 1.22;
  const r = Math.hypot(dx, dy);
  if (r < 0.22 && dx < 0.05 && dy > -0.05) return pk(GEM.white, VF.GLOW);
  if (nx < -0.2 && ny > 0.3 && r > 0.4 && r < 0.6) return pk(GEM.hi, VF.GLOW);
  return pk(r < 0.5 ? GEM.hi : r < 0.82 ? GEM.base : GEM.deep, VF.GLOW);
}

/** paint a modelled eye ball (any resolution): a big glowing amber iris with radial streaks, a cat slit, a glint */
export function paintEye(dx: number, dy: number, dz: number, r: number, kind: 'slit' | 'wide' | 'shut', side: number): number {
  void r;
  const l = Math.hypot(dx, dy, dz) || 1;
  const fx = dx / l, fy = dy / l, fz = dz / l;
  if (kind === 'shut') return pk(fz > 0.2 ? (fy > 0 ? LIME_A.base : LIME_A.sh) : LIME_A.dk);
  const iris = 0.6; // cos of the iris' half angle: a big iris, clipped top and bottom by the lids
  if (fz < iris) return pk(fz < 0.1 ? EYE.scleraD : fy < -0.35 ? EYE.scleraD : EYE.sclera);
  const rr = Math.hypot(fx, fy) / Math.sqrt(1 - iris * iris);
  const pw = kind === 'slit' ? 0.075 : 0.27, ph = kind === 'slit' ? 0.62 : 0.4;
  if ((fx / pw) ** 2 + (fy / ph) ** 2 < 1) return pk(EYE.pupil);
  if (Math.hypot(fx + side * 0.24, fy - 0.3) < 0.09) return pk(EYE.glint, VF.GLOW);
  if (rr > 0.92) return pk(EYE.ring, VF.GLOW);
  const streak = frac((Math.atan2(fy, fx) / (Math.PI * 2)) * 14) < 0.34;
  const c = rr < 0.38 ? EYE.iris0 : rr < 0.68 ? (streak ? EYE.iris1 : EYE.iris0) : streak ? EYE.iris2 : EYE.iris1;
  return pk(c, VF.GLOW);
}
/** a high-resolution modelled eye (pivot = the eyeball's centre, looking down +Z) */
export function sphinxEyeModel(kind: 'slit' | 'wide' | 'shut', side: number, S_eye = 20): { model: VoxelModel; voxelSize: number } {
  const m = new VoxelModel('sphinx_eye_' + kind);
  const R = EYE_R * S_eye;
  const n = Math.ceil(R) + 1;
  for (let i = -n; i < n; i++)
    for (let j = -n; j < n; j++)
      for (let k = -n; k < n; k++) {
        const x = i + 0.5, y = j + 0.5, z = k + 0.5;
        if (x * x + y * y + z * z > R * R) continue;
        const v = paintEye(x, y, z, R, kind, side);
        m.set(i, j, k, v & 0xffffff, v >>> 24);
      }
  return { model: m, voxelSize: 1 / S_eye };
}

// ----------------------------------------------------------------------------- the colossus
function sculptInto(f: Field, box: number[], route: { part: (x: number, y: number, z: number) => VoxelModel | null; plug?: (x: number, y: number, z: number) => VoxelModel | null }, paint: Paint, inner?: (x: number, y: number, z: number) => number) {
  const g = new Grid(S, box);
  g.fill(f);
  g.emit(route, paint, inner);
}
/** route a cell into a crack site of `part` if it lies inside one */
function siteOf(part: string, x: number, y: number, z: number, models: Record<string, VoxelModel>): VoxelModel | null {
  for (const s of SITES) {
    if (s.part !== part) continue;
    if ((x - s.c[0]) ** 2 + (y - s.c[1]) ** 2 + (z - s.c[2]) ** 2 < s.r * s.r) return models[s.name];
  }
  return null;
}
function paintWithSites(part: string, base: Paint): Paint {
  const mine = SITES.filter((s) => s.part === part).map((s) => ({ s, p: sitePaint(s, base) }));
  return (x, y, z, nx, ny, nz) => {
    for (const { s, p } of mine) if ((x - s.c[0]) ** 2 + (y - s.c[1]) ** 2 + (z - s.c[2]) ** 2 < s.r * s.r) return p(x, y, z, nx, ny, nz);
    return base(x, y, z, nx, ny, nz);
  };
}

export interface SphinxBuildOpts {
  /** voxels per metre */
  S?: number;
  /** sculpt only these parts (the rest stay empty) */
  only?: string[];
  /** skip these parts */
  skip?: string[];
}

export function sphinxRig(o: SphinxBuildOpts = {}): RigSpec {
  S = o.S ?? SPHINX_S;
  const want = (name: string) => (!o.only || o.only.includes(name)) && !(o.skip && o.skip.includes(name));
  const rig = new SRig('sphinx', S);
  const J = SJ;
  GEM_C = (() => {
    const p = castOnto(torsoBase, [0, 8.9, 16], [0, 0, -1]);
    return p ? [0, 8.9, p[2] + 0.05] : [0, 8.9, 8.3];
  })() as V3;
  // crack sites
  SITES.length = 0;
  const site = (name: string, part: string, f: Field, from: V3, dir: V3, r: number, seed: number, fdir: V3) => {
    const p = castOnto(f, from, dir, 20, 0.04) ?? from;
    SITES.push({ name, part, c: p, r, seed, dir: norm(fdir) });
  };
  site('crack_flank', 'belly', torsoBase, [10, 9.5, -2.6], [-1, 0, 0], 2.6, 1, [0.2, -0.9, 0.35]);
  site('crack_back', 'belly', torsoBase, [0, 18, -4.6], [0, -1, 0], 2.5, 2, [0.25, 0, 1]);
  site('crack_shoulder', 'arm_r', (x, y, z) => armF(-x, y, z), [-10, 10.2, 5.0], [1, 0, 0], 2.2, 3, [0.1, 0.95, -0.3]);
  site('crack_haunch', 'thigh_r', (x, y, z) => thighF(-x, y, z), [-10, 8.6, -10.2], [1, 0, 0], 2.4, 4, [0, 0.6, 0.8]);
  site('crack_brow', 'head', headF, fromH([1.1, 1.2, 4.5]), [0, 0, -1], 1.6, 5, [0.6, 0.8, 0]);

  // ------------------------------------------------------------ parts (parents first)
  const M: Record<string, VoxelModel> = {};
  const part = (name: string, parent: string | undefined, pivot: V3) => (M[name] = rig.part(name, parent, pivot));
  part('hips', undefined, J.hips);
  part('belly', 'hips', J.belly);
  part('chest', 'belly', J.chest);
  part('neck', 'chest', J.neck);
  part('head', 'neck', fromH([0, -1.1, -0.9]));
  part('jaw', 'head', fromH(JAW_HINGE));
  part('brow_l', 'head', fromH(BROW[0][0]));
  part('brow_r', 'head', fromH(BROW[1][0]));
  part('eye_l', 'head', fromH(EYE_C));
  part('eye_r', 'head', fromH(mirX(EYE_C)));
  part('lappet_l', 'head', fromH(LAP_T));
  part('lappet_r', 'head', fromH(mirX(LAP_T)));
  part('gem', 'chest', GEM_C);
  for (const sd of ['l', 'r']) {
    const s = sd === 'l' ? 1 : -1;
    const X = (p: V3): V3 => [p[0] * s, p[1], p[2]];
    part('arm_' + sd, 'chest', X(J.sh));
    part('fore_' + sd, 'arm_' + sd, X(J.el));
    part('paw_' + sd, 'fore_' + sd, X(J.wr));
    for (let k = 0; k < 4; k++) part(`toe${k + 1}_${sd}`, 'paw_' + sd, X(toeGeom(k).K));
    part('thigh_' + sd, 'hips', X(J.hp));
    part('shin_' + sd, 'thigh_' + sd, X(J.kn));
    part('foot_' + sd, 'shin_' + sd, X(J.hk));
  }
  for (let i = 0; i < TAIL.length - 1; i++) part('tail' + (i + 1), i === 0 ? 'hips' : 'tail' + i, TAIL[i]);
  for (const st of SITES) part(st.name, st.part, st.c);
  const only = (m: VoxelModel | null) => (m && want(m.name) ? m : null);

  // ------------------------------------------------------------ torso: one body cut in three, sealed with buried plugs
  const CUT_HB = -6.6, CUT_BC = 0.8;
  const torsoPart = (z: number) => (z < CUT_HB ? 'hips' : z < CUT_BC ? 'belly' : 'chest');
  if (['hips', 'belly', 'chest', 'crack_flank', 'crack_back'].some(want)) {
    const byPart: Record<string, Paint> = { hips: paintWithSites('hips', torsoPaint), belly: paintWithSites('belly', torsoPaint), chest: paintWithSites('chest', torsoPaint) };
    sculptInto(
      torsoF,
      [-5.1, 3.6, -14.8, 5.1, 14.8, 10.4],
      {
        part: (x, y, z) => {
          const p = torsoPart(z);
          return only(siteOf(p, x, y, z, M) ?? M[p]);
        },
        plug: (x, y, z) => {
          if (torsoBase(x, y, z) > -0.45) return null;
          if (z >= CUT_HB && z < CUT_HB + 1.1) return only(M.hips);
          if (z < CUT_HB && z > CUT_HB - 1.1) return only(M.belly);
          if (z >= CUT_BC && z < CUT_BC + 1.1) return only(M.belly);
          if (z < CUT_BC && z > CUT_BC - 1.1) return only(M.chest);
          return null;
        },
      },
      (x, y, z, nx, ny, nz) => byPart[torsoPart(z)](x, y, z, nx, ny, nz)
    );
  }
  if (want('neck')) sculptInto(neckF, [-3.6, 8.2, 3.0, 3.6, 16.6, 11.6], { part: () => M.neck }, neckPaint);
  // ------------------------------------------------------------ head, jaw (one face, split at the mouth), brows, lappets, eyes
  if (want('head') || want('jaw') || want('crack_brow'))
    sculptInto(
      headF,
      [HC[0] - 3.7 * HS, HC[1] - 4.6 * HS, HC[2] - 3.6 * HS, HC[0] + 3.7 * HS, HC[1] + 3.4 * HS, HC[2] + 3.4 * HS],
      {
        part: (x, y, z) => {
          if (inJaw((x - HC[0]) / HS, (y - HC[1]) / HS, (z - HC[2]) / HS)) return only(M.jaw);
          return only(siteOf('head', x, y, z, M) ?? M.head);
        },
      },
      paintWithSites('head', headPaint),
      headInner
    );
  for (const side of [0, 1]) {
    const sd = side === 0 ? 'l' : 'r', s = side === 0 ? 1 : -1;
    if (want('brow_' + sd)) {
      const pts = BROW[side].map(fromH);
      sculptInto(browF(side), bounds(pts, 0.4), { part: () => M['brow_' + sd] }, (_x, _y, _z, nx, ny, nz) => (ny > 0.55 ? pk(T(LAPIS, nx, ny, nz, -0.2)) : pk(KOHL)));
    }
    if (want('lappet_' + sd)) sculptInto(lappetF(s), bounds([fromH(toLocal(LAP_T, s)), fromH(toLocal(LAP_B, s))], 1.4), { part: () => M['lappet_' + sd] }, lappetPaint);
    if (want('eye_' + sd)) {
      // low-res stand-in eyes (the boss swaps in high-resolution ones)
      const ec = fromH(toLocal(EYE_C, s));
      sculptInto((x, y, z) => Math.hypot(x - ec[0], y - ec[1], z - ec[2]) - EYE_R, bounds([ec], EYE_R + 0.2), { part: () => M['eye_' + sd] }, (x, y, z) => paintEye(x - ec[0], y - ec[1], z - ec[2], EYE_R, 'slit', s));
    }
  }
  if (want('gem')) sculptInto(gemF, [GEM_C[0] - 1.2, GEM_C[1] - 1.4, GEM_C[2] - 0.8, GEM_C[0] + 1.2, GEM_C[1] + 1.4, GEM_C[2] + 0.9], { part: () => M.gem }, gemPaint);
  // ------------------------------------------------------------ legs (each side sculpted on its own, mirrored)
  for (const sd of ['l', 'r']) {
    const s = sd === 'l' ? 1 : -1;
    const F = (f: Field): Field => (x, y, z) => f(x * s, y, z);
    const B = (b: number[]) => (s > 0 ? b : [-b[3], b[1], b[2], -b[0], b[4], b[5]]);
    const limb = (name: string): { part: (x: number, y: number, z: number) => VoxelModel | null } => ({ part: (x, y, z) => only(siteOf(name, x, y, z, M) ?? M[name]) });
    if (want('arm_' + sd) || want('crack_shoulder')) sculptInto(F(armF), B([1.4, 3.6, 0.6, 6.9, 14.0, 8.6]), limb('arm_' + sd), paintWithSites('arm_' + sd, legPaint));
    if (want('fore_' + sd)) sculptInto(F(foreF), B([2.6, 0.2, 1.2, 6.6, 7.0, 7.9]), { part: () => M['fore_' + sd] }, legPaint);
    if (want('paw_' + sd)) sculptInto(F(pawF), B([1.9, -0.1, 5.3, 6.7, 3.6, 11.1]), { part: () => M['paw_' + sd] }, pawPaint);
    for (let k = 0; k < 4; k++) {
      if (!want(`toe${k + 1}_${sd}`)) continue;
      const g = toeGeom(k);
      sculptInto(F(toeF(k)), B(bounds([g.K, g.T, g.claw[2]], 0.8)), { part: () => M[`toe${k + 1}_${sd}`] }, toePaint(k));
    }
    if (want('thigh_' + sd) || want('crack_haunch')) sculptInto(F(thighF), B([0.9, 2.8, -14.4, 6.1, 12.0, -4.6]), limb('thigh_' + sd), paintWithSites('thigh_' + sd, legPaint));
    if (want('shin_' + sd)) sculptInto(F(shinF), B([2.4, 0.8, -13.8, 5.9, 6.4, -4.4]), { part: () => M['shin_' + sd] }, legPaint);
    if (want('foot_' + sd)) sculptInto(F(footF), B([1.9, -0.1, -13.8, 6.0, 3.2, -6.2]), { part: () => M['foot_' + sd] }, footPaint);
  }
  // ------------------------------------------------------------ tail
  for (let i = 0; i < TAIL.length - 1; i++) {
    if (!want('tail' + (i + 1))) continue;
    const b = bounds(i === TAIL.length - 2 ? [TAIL[i], TAIL[i + 1], add(TAIL[i + 1], [0.45, 0, -2.3])] : [TAIL[i], TAIL[i + 1]], TAIL_R[i] + 1.1);
    sculptInto(tailF(i), b, { part: () => M['tail' + (i + 1)] }, tailPaint);
  }

  // ------------------------------------------------------------ sockets
  rig.socket('mouth', 'head', fromH([0, -1.3, 2.4]));
  rig.socket('throat', 'head', fromH([0, -1.3, 0.8]));
  rig.socket('head_top', 'head', fromH([0, 3.1, 2.4]));
  rig.socket('gem', 'gem', [GEM_C[0], GEM_C[1], GEM_C[2] + 0.7]);
  rig.socket('back', 'belly', [0, 12.9, -3.4]);
  for (const sd of ['l', 'r']) {
    const s = sd === 'l' ? 1 : -1;
    rig.socket('paw_' + sd, 'paw_' + sd, [J.paw[0] * s, 1.1, J.paw[2] + 0.6]);
    rig.socket('hpaw_' + sd, 'foot_' + sd, [J.hpaw[0] * s, 0.5, J.hpaw[2]]);
  }
  rig.socket('tail_tip', 'tail8', add(TAIL[8], [0.45, 0, -1.6]));

  return rig.build({
    kind: 'sphinx',
    boss: true,
    height: +(HC[1] + 3.17 * HS).toFixed(2),
    radius: 6,
    length: 35,
    noEyes: true,
    S,
    j: {
      hips: J.hips, belly: J.belly, chest: J.chest, neck: J.neck, head: fromH([0, -1.1, -0.9]),
      sh: [J.sh, mirX(J.sh)], el: [J.el, mirX(J.el)], wr: [J.wr, mirX(J.wr)], paw: [J.paw, mirX(J.paw)],
      hp: [J.hp, mirX(J.hp)], kn: [J.kn, mirX(J.kn)], hk: [J.hk, mirX(J.hk)], hpaw: [J.hpaw, mirX(J.hpaw)],
      toes: [0, 1, 2, 3].map((k) => toeGeom(k).K),
      tail: TAIL,
      hc: HC,
      hs: HS,
      jaw: fromH(JAW_HINGE),
      eyes: [fromH(EYE_C), fromH(mirX(EYE_C))],
      eyeR: EYE_R,
      gem: GEM_C,
      mouth: fromH([0, -1.3, 2.4]),
      lappet: [fromH(LAP_T), fromH(mirX(LAP_T))],
      // hit-sphere centres for the torso masses (rig-local metres)
      neckC: [0, 12.5, 7.8],
      chestC: [0, 9.3, 4.0],
      bellyC: [0, 8.8, -2.4],
      hipsC: [0, 8.4, -10.2],
    },
    sites: SITES.map((st) => ({ name: st.name, part: st.part, c: st.c, r: st.r })),
    defaultExpression: 'neutral',
    expressions: {
      neutral: { jaw: 0, brow: [0, 0] },
      smug: { jaw: 0.02, brow: [0.08, -0.08] },
      angry: { jaw: 0.06, brow: [-0.14, 0.14] },
      hurt: { jaw: 0.12, brow: [0.1, -0.1] },
      laugh: { jaw: 0.22, brow: [0.14, -0.14] },
      stunned: { jaw: 0.16, brow: [0.2, -0.2] },
      enraged: { jaw: 0.1, brow: [-0.22, 0.22] },
      defeated: { jaw: 0.3, brow: [0.2, -0.2] },
    },
  });
}
