// RA, THE SUN KING (Nile stage, wave 100) + his fire falcons, sunfire meteors,
// the obsidian spires they cool into and the eclipse moon.
//
// Ra comes down as the sun itself: a ~30 m falcon-headed god (35 m to the top of his disc),
// sculpted at 1/5 m voxels with the bird kit (birdkit.ts), to the art rules in models/CONTRACT.md:
//  - the head is the focus: a big peregrine head (re-sculpted at 1/6.5 m for close shots) that sits
//    under the disc, never behind it. A dark hood and a broad malar stripe over pale gold cheeks
//    and throat, a short hooked gold beak with a burnt horn tip, the falcon's tomial tooth, a yellow
//    cere with a nostril tubercle, a lower mandible on `jaw`, heavy feathered brow shelves on
//    `brow_l/_r`, big modelled eyes (1/13 m: a black pupil in a white-hot corona, a molten gold iris
//    with radial fibres, a light catch) in raised gold eye rings, a gold kohl line behind each eye,
//    a crest of flame feathers laid back over the crown and dark hackles down the nape;
//  - layered plumage: scapulars over the wing roots, median and greater coverts, then tertials,
//    secondaries and the primary fan. Every feather has a lit rachis, herringbone barbs and a dark
//    margin, and grades gold at the root through fire to ember at the edge and tip (the boss shader
//    boils the fire and tears the reddest tips away);
//  - engraved gold armour: a usekh collar (gold, beaded lapis, carnelian drops) over a barred
//    falcon breast, a cuirass of chased hammered plates, feather pauldrons, armbands, bracers and a
//    pleated shendyt with a glyph hem; the arms and hands are living fire with flame flutes;
//  - a strong lower body: feathered trousers, engraved greaves, yellow scaled feet with hooked
//    obsidian talons, a fanned tail and a long train of tail plumes;
//  - the sun disc high behind the head: a gold rim with 24 rays and coronal loops round a plasma
//    lens (`core`, the weak point), the uraeus cobra rearing at its foot.
//
// Rig (all parts authored in place: rest frames aligned with rig space; faces
// +Z, left = +X, origin = the ground under the talons, 0 m):
//   pelvis (root, kilt) → tail1 → tail2 → tail3 → tail4 · pelvis → tailfan
//   pelvis → thigh_l → shin_l → foot_l
//   pelvis → torso → head → jaw, eye_l/_r, brow_l/_r
//   torso → disc → core, uraeus
//   torso → arm_l → fore_l → hand_l → fing1..4_l → tip1..4_l, thumb_l → thumbtip_l
//   torso → wing_l → wing2_l → wing3_l   (arm, forearm, hand: the wing folds at both joints)
// meta.ik holds rest joints (rig-local metres) and finger / thumb / wrist axes
// for the boss's arm IK; meta.wing the wing joints; meta.hd the 1/6.5 m head
// and 1/13 m eye builders' pivots.
import { TRig, VoxelModel, VF } from './tk';
import type { RigSpec, V3 } from './tk';
import { glyphBand, loft } from './sdf';
import {
  Grid, sculpt as sculptK, pk, Pv, clamp01, sstep, h3, norm, cross, dot, add, sub, lerp3, ell, ellV, cone, coneV, segT, smin, smax,
  bounds, growBox, feather, featherD, feathersF, ownFeather, featherCode, buildWing, wingSeg, scallop, scute, frac, FO, K, toneN, dnR, upR,
} from './birdkit';
import type { Field, Paint, Feather, Ramp5 } from './birdkit';

/** voxels per metre of the body rig */
export const RA_S = 5;
const S = RA_S;
const VS = 1 / S;
const XS = 0.5 / S;
/** the close-up head and the eyes */
export const RA_HEAD_S = 6.5;
export const RA_EYE_S = 13;

// ----------------------------------------------------------------------------- palette
const GOLD = { white: 0xfff3c4, hi: 0xffd66a, base: 0xe9aa2e, shade: 0xb97a1a, dark: 0x7c4c0e, deep: 0x4a2a08 };
/** molten seams: never red (red is the flame-tip colour the shader tears) */
const MOLTEN = { white: 0xfffbe8, yellow: 0xffe27c, amber: 0xffc040, orange: 0xffa23a };
/** solar plasma, hot to cool; the last two are flame tips (the shader flickers them away) */
const PLASMA = [0xfff7d8, 0xffe9a6, 0xffd36c, 0xffb444, 0xff962e, 0xfb7622, 0xe0501a, 0xb2321a];
const OBSIDIAN = { hi: 0x51485e, base: 0x2c2636, shade: 0x1a1621, deep: 0x0c0a10 };
const LAPIS = { hi: 0x5b86e0, base: 0x2c52b2, shade: 0x1b3479 };
const SOCKET = 0x1a0d08;
const STONE = { hi: 0x5a5060, base: 0x2e2834, shade: 0x1d1922, deep: 0x100d14 };
const MOON = { hi: 0x7a7480, base: 0x4c4854, shade: 0x34313c, deep: 0x1c1a22 };
/** engraved gold; the feather ramps (gold root, fire, ember); the falcon's hood, face, beak, horn, cere */
const GLD: Ramp5 = { hi: 0xfff0b8, lt: 0xffd166, base: 0xe9a630, sh: 0xb0721a, dk: 0x6c400c };
const FGO: Ramp5 = { hi: 0xffe7a0, lt: 0xffca5e, base: 0xf0a43a, sh: 0xc0781e, dk: 0x7a4410 };
const FIR: Ramp5 = { hi: 0xffd47a, lt: 0xffa846, base: 0xf47e2a, sh: 0xc8521a, dk: 0x8a320e };
const EMB: Ramp5 = { hi: 0xff7a3a, lt: 0xf0541c, base: 0xd63812, sh: 0xa8240e, dk: 0x701608 };
/** the reddest ember: the very tips of flight feathers only (the boss shader tears these away) */
const TEAR = 0xc4180a;
const HOOD: Ramp5 = { hi: 0x7c5a4c, lt: 0x5c3e36, base: 0x40282a, sh: 0x2a1a1e, dk: 0x170d10 };
const FACE: Ramp5 = { hi: 0xfff6dc, lt: 0xffe6b0, base: 0xf4cf8a, sh: 0xcf9f5c, dk: 0x8e6430 };
const BEAKR: Ramp5 = { hi: 0xfff0b0, lt: 0xf6cf6a, base: 0xdca83c, sh: 0xa87422, dk: 0x5e3c10 };
const HORN: Ramp5 = { hi: 0x6a6276, lt: 0x4a4456, base: 0x302c3a, sh: 0x1e1b26, dk: 0x0e0c12 };
const CERE: Ramp5 = { hi: 0xfffbb0, lt: 0xffe66a, base: 0xf6c834, sh: 0xc4901a, dk: 0x7c5808 };
const LAP: Ramp5 = { hi: 0x7398dc, lt: 0x416bbc, base: 0x2d509c, sh: 0x1f3b78, dk: 0x14244c };
const CRN: Ramp5 = { hi: 0xf2906a, lt: 0xd65a3c, base: 0xb23c28, sh: 0x86281a, dk: 0x50160c };
const EYE = { pupil: 0x060304, corona: 0xffd25a, iris0: 0xf8a632, iris1: 0xe0761a, iris2: 0xb04a10, fibre: 0xffc85a, limbal: 0x3a0e06, back: 0x2a0e08, glint: 0xffffff };
const MET = VF.SOLID | VF.METAL;
const EMI = VF.EMISSIVE;

// ----------------------------------------------------------------------------- noise (the sun's own surface only)
/** smooth value noise on a unit lattice, 0..1 */
function vn(x: number, y: number, z: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const a = h3(ix, iy, iz, s), b = h3(ix + 1, iy, iz, s), c = h3(ix, iy + 1, iz, s), d = h3(ix + 1, iy + 1, iz, s);
  const e = h3(ix, iy, iz + 1, s), f = h3(ix + 1, iy, iz + 1, s), g = h3(ix, iy + 1, iz + 1, s), h = h3(ix + 1, iy + 1, iz + 1, s);
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx, ef = e + (f - e) * fx, gh = g + (h - g) * fx;
  const lo = ab + (cd - ab) * fy, hi = ef + (gh - ef) * fy;
  return lo + (hi - lo) * fz;
}
/** 2D cellular noise: [F1, F2 - F1] on a unit lattice */
function cell2(u: number, v: number, seed: number): [number, number] {
  const iu = Math.floor(u), iv = Math.floor(v);
  let f1 = 9, f2 = 9;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const cu = iu + a, cv = iv + b;
      const dd = (u - cu - h3(cu, cv, 1, seed)) ** 2 + (v - cv - h3(cu, cv, 2, seed)) ** 2;
      if (dd < f1) {
        f2 = f1;
        f1 = dd;
      } else if (dd < f2) f2 = dd;
    }
  return [Math.sqrt(f1), Math.sqrt(f2) - Math.sqrt(f1)];
}
const P = (m: V3) => Pv(m, S);
/** rig-local metres of a metric point (what the boss reads from meta) */
const RL = (m: V3): V3 => [m[0] + XS, m[1], m[2]];
const sculpt = (m: VoxelModel, box: number[], f: Field, paint: Paint, s = S) => sculptK(m, box, f, paint, s);

// ----------------------------------------------------------------------------- shared paint
/** plasma colour by heat (1 = white-hot core, 0 = red flame tip): the sun's lens and meteors */
function plasma(heat: number, x: number, y: number, z: number, grain = 1, tips = false): number {
  const n = (vn(x * 0.9, y * 0.55, z * 0.9, 7) - 0.5) * 0.22 * grain;
  const h = Math.max(tips ? 0 : 0.3, clamp01(heat + n));
  const idx = Math.min(PLASMA.length - 1, Math.max(0, Math.round((1 - h) * (PLASMA.length - 1))));
  return pk(PLASMA[idx], h > 0.82 ? VF.GLOW : VF.EMISSIVE);
}
/** polished gold, lit from above, darker in recesses (the disc rim and the uraeus) */
function gold(ny: number, k = 0): number {
  const c = ny > 0.55 + k ? GOLD.hi : ny > -0.2 ? GOLD.base : ny > -0.65 ? GOLD.shade : GOLD.dark;
  return pk(c, VF.METAL);
}
const molten = (hot: boolean) => pk(hot ? MOLTEN.yellow : MOLTEN.amber, hot ? VF.GLOW : VF.EMISSIVE);
/** engraved gold: the plane tone, k 1 a chased line (one down), 2 a lit edge (one up), 3 a deep cut */
function eg(k: number, nx: number, ny: number, nz: number, b = 0.06) {
  const c = toneN(GLD, nx, ny, nz, b);
  return pk(k === 1 ? dnR(GLD, c) : k === 2 ? upR(GLD, c) : k === 3 ? dnR(GLD, dnR(GLD, c)) : c, MET);
}
/** hammered field: staggered dents, a dark lower lip and a bright upper rim (cell in metres) */
function dents(a: number, b: number, cell: number): number {
  const row = Math.floor(b / cell);
  const fa = frac(a / cell + (row & 1) * 0.5) - 0.5, fb = frac(b / cell) - 0.5;
  const d = Math.hypot(fa, fb);
  if (d < 0.18 || (d < 0.34 && fb < -0.1)) return 1;
  if (d < 0.36 && fb > 0.14) return 2;
  return 0;
}
/** living fire, designed: a heat stepped into the plasma ramp; k 1 a cooler flute, 2 a hot ridge */
function fire(heat: number, k = 0): number {
  const h = clamp01(heat + (k === 1 ? -0.16 : k === 2 ? 0.14 : 0));
  const idx = Math.min(PLASMA.length - 3, Math.max(0, Math.round((1 - h) * (PLASMA.length - 1))));
  return pk(PLASMA[idx], h > 0.86 ? VF.GLOW : VF.EMISSIVE);
}
/** flame flutes along a limb a→b: lines along it every p voxels in staggered dashes, hot ridges between */
function flute(x: number, y: number, z: number, a: V3, b: V3, p = 4): number {
  const ax = norm(sub(b, a));
  const t = segT(x, y, z, a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const rel = sub([x, y, z], lerp3(a, b, t));
  const ref: V3 = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = norm(cross(ax, ref)), e2 = cross(ax, e1);
  const r = Math.hypot(rel[0], rel[1], rel[2]);
  const A = (Math.atan2(dot(rel, e2), dot(rel, e1)) * r) / VS, col = Math.floor(A / p), fa = A - col * p;
  const B = (t * L) / VS + (col & 1) * 4;
  if (fa < 1 && frac(B / 9) < 0.72) return 1;
  if (fa >= p * 0.5 && fa < p * 0.5 + 1 && frac((B + 4) / 9) < 0.45) return 2;
  return 0;
}
/** a feather of fire: gold at the root, fire, ember at the margins and tip. g: 0 root .. 1 tip */
function fireFeather(f: Feather, vs: number, nx: number, ny: number, nz: number, g = FO[0], pitch = 3.2): number {
  const code = featherCode(f, vs, pitch);
  const flight = f.kind === K.PRI || f.kind === K.SEC || f.kind === K.TER || f.kind === K.TAIL || f.kind === K.CREST;
  const jit = (f.seed % 3) * 0.04;
  const gEnd = (flight ? 0.3 : 0.6) + jit, fEnd = (flight ? 0.8 : 1.2) - jit;
  const zone = g < gEnd ? 0 : g < fEnd ? 1 : 2;
  const R = zone === 0 ? FGO : zone === 1 ? FIR : EMB;
  const fl = zone === 0 ? MET : EMI;
  const c = toneN(R, nx, ny, nz, 0.05);
  if (code === 3) return zone === 0 ? pk(FGO.sh, MET) : pk(zone === 2 ? EMB.sh : FIR.sh, EMI);
  if (code === 2) return zone === 0 ? pk(FGO.hi, MET) : pk(FIR.hi, EMI);
  if (code === 1) return pk(dnR(R, c), fl);
  if (code === 4) return pk(upR(R, c), fl);
  if (zone === 2 && flight && g > 0.93) return pk(TEAR, EMI);
  return pk(c, fl);
}

// ============================================================================= landmarks (metric rig space)
const PELVIS_PIV: V3 = [0, 11.0, 0];
const TORSO_PIV: V3 = [0, 12.4, 0];
const HEAD_PIV: V3 = [0, 22.2, 0.9];
/** the head is sculpted in design units and grown by HS into the rig */
const HS = 1.7;
const SH: V3 = [4.9, 19.3, -0.2];
const EL: V3 = [7.3, 15.3, 0.7];
const WR: V3 = [8.5, 11.6, 2.5];
/** the disc sits high and behind: its rim clears the crown, so it frames the head and never hides it */
const DISC_C: V3 = [0, 34.6, -5.4];
const DISC_R = 4.6;
const W0: V3 = [2.3, 19.4, -2.4];
const W1: V3 = [9.6, 24.6, -3.3];
const W2: V3 = [16.8, 26.4, -3.1];
const WT: V3 = [21.4, 26.0, -3.25];
const HIP: V3 = [1.75, 9.0, 0.35];
const KNEE: V3 = [2.2, 6.2, 1.15];
const ANK: V3 = [2.3, 3.5, 0.4];
const FOOTB: V3 = [2.35, 2.3, 0.8];
/** the train of tail plumes: tail1..tail4 pivots and the tip */
const TRAIN: V3[] = [[0, 10.2, -2.35], [0, 7.75, -3.1], [0, 5.35, -3.65], [0, 2.95, -4.0], [0, 0.55, -4.2]];
/** head-local landmarks (design units, relative to HEAD_PIV) */
const EYE_L: V3 = [1.12, 2.8, 1.42];
const EYE_R = 0.52;
const EYE_AX = norm([0.6, 0.04, 1]);
const BROW_PIV: V3 = [1.0, 3.4, 1.45];
const JAW_PIV: V3 = [0, 1.9, 1.85];
const hp = (c: V3): V3 => add(HEAD_PIV, c, HS);
const hfS = (f: Field): Field => (x, y, z) => f(x / HS, y / HS, z / HS) * HS;
const hpS = (p: Paint): Paint => (x, y, z, nx, ny, nz) => p(x / HS, y / HS, z / HS, nx, ny, nz);

// ----------------------------------------------------------------------------- legs (left; mirrored)
// feathered trousers over the thigh, an engraved greave down the shin, a yellow scaled foot with
// three forward toes and a hallux, each curling down to a hooked obsidian talon
const TH_A = norm(sub(KNEE, HIP));
const TH_E1 = norm(cross(TH_A, [0, 0, 1])), TH_E2 = cross(TH_A, TH_E1);
const TROUSERS: Feather[] = (() => {
  const out: Feather[] = [];
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 10; i++) {
      const a = ((i + (k & 1) * 0.5) / 10) * Math.PI * 2;
      const o = norm(add(lerp3([0, 0, 0], TH_E1, Math.cos(a)), TH_E2, Math.sin(a)));
      const c = lerp3(HIP, KNEE, 0.15 + k * 0.24);
      const r = 1.62 - k * 0.14;
      out.push(feather(add(c, o, r - 0.25), norm(add(TH_A, o, 0.34 - k * 0.04)), o, 2.9 - k * 0.25, 1.5, 0.18, K.BODY, 800 + k * 10 + i, { curl: 0.04, pri: k }));
    }
  return out;
})();
const TROUSERS_F = feathersF(TROUSERS);
function thighF(x: number, y: number, z: number) {
  let d = coneV(x, y, z, HIP, KNEE, 1.7, 1.2);
  d = smin(d, ellV(x, y, z, lerp3(HIP, KNEE, 0.3), [1.75, 1.8, 1.7]), 0.6);
  return Math.min(d, TROUSERS_F(x, y, z));
}
function thighPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const f = ownFeather(TROUSERS, x, y, z, VS);
  if (f) return fireFeather(f, VS, nx, ny, nz, FO[0] * 0.8);
  const k = scallop(Math.atan2(dot(sub([x, y, z], HIP), TH_E2), dot(sub([x, y, z], HIP), TH_E1)) * 1.4, -segT(x, y, z, HIP, KNEE) * 3.2, VS, 5, 4);
  const c = toneN(FGO, nx, ny, nz);
  return pk(k === 1 ? dnR(FGO, c) : k === 2 ? upR(FGO, c) : c, MET);
}
const SH_FWD = norm([0.05, 0.25, 1]);
function shinF(x: number, y: number, z: number) {
  let d = coneV(x, y, z, KNEE, ANK, 1.12, 0.78);
  const t = segT(x, y, z, KNEE, ANK);
  // the greave: a shell over the front and sides, a gold boss over the knee
  if (t > 0.06 && t < 0.94) {
    const rel = sub([x, y, z], lerp3(KNEE, ANK, t));
    if (dot(norm(rel), SH_FWD) > -0.3) d = Math.min(d, coneV(x, y, z, KNEE, ANK, 1.27, 0.93) + 0.02 * Math.abs(Math.sin(t * Math.PI * 3)));
  }
  d = Math.min(d, ellV(x, y, z, add(KNEE, SH_FWD, 0.8), [0.9, 0.8, 0.55]));
  // the anklet: a gold band where the greave ends
  d = Math.min(d, Math.max(coneV(x, y, z, KNEE, ANK, 1.1, 0.97), -coneV(x, y, z, KNEE, ANK, 0.6, 0.6), Math.abs(t - 0.95) * 2.9 - 0.18));
  return d;
}
function shinPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const t = segT(x, y, z, KNEE, ANK), L = Math.hypot(...sub(ANK, KNEE));
  const rel = sub([x, y, z], lerp3(KNEE, ANK, t));
  const ang = Math.atan2(rel[0] - 0, dot(rel, SH_FWD));
  const boss = ellV(x, y, z, add(KNEE, SH_FWD, 0.8), [0.9, 0.8, 0.55]);
  if (boss < VS * 0.8) {
    // the knee boss: a sun rosette with a lapis heart
    const r = Math.hypot(x - KNEE[0] - SH_FWD[0] * 0.8, y - KNEE[1] - SH_FWD[1] * 0.8);
    if (r < 0.26) return pk(toneN(LAP, nx, ny, nz));
    return eg(r < 0.4 ? 1 : frac(Math.atan2(y - KNEE[1], x - KNEE[0]) * 1.9) < 0.3 ? 1 : 0, nx, ny, nz);
  }
  if (t > 0.9) return eg(frac((t * L) / (VS * 2)) < 0.5 ? 1 : 0, nx, ny, nz);
  if (coneV(x, y, z, KNEE, ANK, 1.12, 0.78) > VS * 0.4 && t > 0.06) {
    // engraved greave: rule lines top and bottom, a ridge down the front, lapis inlay columns, hammered fields
    const along = t * L, across = ang * 0.9;
    if (Math.abs(along - 0.35) < VS * 0.6 || Math.abs(along - (L - 0.45)) < VS * 0.6) return eg(1, nx, ny, nz);
    if (Math.abs(across) < VS * 0.6) return eg(2, nx, ny, nz);
    if (Math.abs(Math.abs(across) - 0.5) < VS * 0.6 && along > 0.5 && along < L - 0.6) return pk(toneN(LAP, nx, ny, nz), VF.SOLID);
    return eg(dents(across, along, 0.8), nx, ny, nz);
  }
  return fire(0.6, flute(x, y, z, KNEE, ANK));
}
interface Toe {
  p: V3[];
  r: number;
}
const TOES: Toe[] = [
  { d: norm([0.45, -0.42, 1]), l: 1.85 },
  { d: norm([0.04, -0.46, 1]), l: 2.15 },
  { d: norm([-0.4, -0.42, 1]), l: 1.8 },
  { d: norm([0.06, -0.36, -1]), l: 1.3 },
].map(({ d, l }) => {
  const j1 = add(FOOTB, d, l * 0.55);
  const d2 = norm(add(d, [0, -0.75, 0]));
  const j2 = add(j1, d2, l * 0.42);
  const d3 = norm(add(d2, [0, -0.9, 0]));
  const c1 = add(j2, d3, 0.5);
  const c2 = add(add(c1, [0, -0.4, 0]), [d[0], 0, d[2]], -0.2);
  return { p: [FOOTB, j1, j2, c1, c2], r: 0.46 };
});
function talonD(x: number, y: number, z: number, t: Toe) {
  return Math.min(coneV(x, y, z, t.p[2], t.p[3], t.r * 0.6, t.r * 0.36), coneV(x, y, z, t.p[3], t.p[4], t.r * 0.36, 0.05));
}
function footF(x: number, y: number, z: number) {
  let d = coneV(x, y, z, ANK, FOOTB, 0.78, 0.62);
  d = smin(d, ellV(x, y, z, FOOTB, [0.78, 0.52, 0.78]), 0.3);
  for (const t of TOES) {
    d = smin(d, coneV(x, y, z, t.p[0], t.p[1], t.r, t.r * 0.86), 0.25);
    d = smin(d, ellV(x, y, z, t.p[1], [t.r * 1.05, t.r * 0.95, t.r * 1.05]), 0.12);
    d = smin(d, coneV(x, y, z, t.p[1], t.p[2], t.r * 0.86, t.r * 0.7), 0.15);
    d = Math.min(d, talonD(x, y, z, t));
  }
  return d;
}
function footPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  for (const t of TOES)
    if (talonD(x, y, z, t) < VS * 0.6) {
      // obsidian talons: a lit ridge down the back of the hook
      const c = toneN(HORN, nx, ny, nz, 0.1);
      return pk(ny > 0.3 ? upR(HORN, c) : c, MET);
    }
  // yellow scaled skin: broad scutes across the top, reticulate cells on the sides, dark pads below
  let best = 9, a = 0, b = 0;
  const segs: [V3, V3][] = [[ANK, FOOTB]];
  for (const t of TOES) segs.push([t.p[0], t.p[1]], [t.p[1], t.p[2]]);
  for (const [p0, p1] of segs) {
    const d = coneV(x, y, z, p0, p1, 0, 0);
    if (d < best) {
      best = d;
      const tt = segT(x, y, z, p0, p1);
      const ax = norm(sub(p1, p0));
      const rel = sub([x, y, z], lerp3(p0, p1, tt));
      const e1 = norm(cross(ax, [0, 1, 0.001])), e2 = cross(ax, e1);
      a = Math.atan2(dot(rel, e2), dot(rel, e1)) * 0.45;
      b = tt * Math.hypot(...sub(p1, p0));
    }
  }
  const c = toneN(CERE, nx, ny, nz, -0.05);
  if (ny < -0.55) return pk(dnR(CERE, dnR(CERE, c)));
  const k = ny > 0.25 ? scute(a * 2, b, VS, 7, 2) : scute(a, b, VS, 3, 3);
  return pk(k === 1 ? dnR(CERE, c) : k === 2 ? upR(CERE, c) : c);
}

// ----------------------------------------------------------------------------- tail: the fanned rectrices and the train of plumes
const FAN: Feather[] = (() => {
  const out: Feather[] = [];
  const sp = [-0.98, -0.72, -0.47, -0.23, 0.23, 0.47, 0.72, 0.98];
  sp.forEach((a, i) => {
    const dir = norm([Math.sin(a) * 1.15, -Math.cos(a), -0.42]);
    out.push(feather([Math.sin(a) * 0.9, 10.3, -2.45 - Math.cos(a) * 0.2], dir, [0, 0.2, 1], 6.6 - Math.abs(a) * 1.5, 1.45, 0.2, K.TAIL, 500 + i, { curl: -0.04, bend: a * 0.05, pri: -Math.abs(a) }));
  });
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.32;
    out.push(feather([Math.sin(a) * 1.5, 11.0, -2.5], norm([Math.sin(a) * 0.5, -1, -0.32]), [0, 0.2, 1], 2.8, 1.3, 0.18, K.GC, 520 + i, { curl: -0.02 }));
  }
  return out;
})();
function trainFeathers(i: number): Feather[] {
  const a = TRAIN[i], b = TRAIN[i + 1];
  const dir = norm(sub(b, a)), L = Math.hypot(...sub(b, a));
  const out: Feather[] = [];
  const w = 1.3 - i * 0.12;
  for (const s of [-1, 1]) out.push(feather(add(a, [s * w * 0.32, 0, 0.05 * s]), norm(add(dir, [s * 0.05, 0, 0])), [0, 0.15, 1], (i === 3 ? L + 0.2 : L + 1.1), w, 0.19, K.TAIL, 540 + i * 4 + (s > 0 ? 1 : 0), { curl: -0.03, pri: s > 0 ? 0.1 : 0 }));
  out.push(feather(add(a, [0, 0.1, 0.22]), dir, [0, 0.15, 1], L * 0.8, w * 0.9, 0.17, K.TAIL, 560 + i, { pri: 0.5 }));
  return out;
}
/** the train's heat runs gold at the rump to ember at the tip */
const trainG = (y: number) => clamp01((TRAIN[0][1] - y) / (TRAIN[0][1] - TRAIN[4][1]));

// ----------------------------------------------------------------------------- kilt (shendyt), belt; the hip mass inside
function kiltF(x: number, y: number, z: number) {
  if (y < 6.8 || y > 12.4) return 1;
  // a flared pleated skirt round the hips: wider at the hem, open at the bottom
  const k = clamp01((11.6 - y) / 4.2);
  const rx = 3.0 + 0.95 * k, rz = 2.4 + 0.75 * k;
  const th = Math.atan2(z / rz, x / rx);
  const pleat = 0.07 * Math.abs(Math.sin(th * 15));
  const rho = Math.hypot(x / rx, (z + 0.15) / rz);
  const shell = Math.abs(rho - 1 + pleat) * Math.min(rx, rz) - 0.26;
  const plate = Math.floor(((th + Math.PI) * 15) / Math.PI);
  const hem = 7.5 + 0.55 * h3(plate, 3, 1, 5) - 0.6 * Math.max(0, Math.cos(th - Math.PI / 2)); // longer at the front apron
  let d = Math.max(shell, hem - y, y - 11.9);
  // the belt: a thick gold band
  const belt = Math.max(Math.abs(Math.hypot(x / 3.05, (z + 0.1) / 2.45) - 1) * 2.6 - 0.36, Math.abs(y - 11.65) - 0.42);
  d = Math.min(d, belt);
  // the front apron (a trapezoid tab hanging below the belt)
  const ay = clamp01((11.3 - y) / 3.8);
  const apron = Math.max(Math.abs(x) - (0.85 + 0.55 * ay), Math.abs(z - (2.42 + 0.7 * ay)) - 0.2, y - 11.3, 7.05 - y);
  d = Math.min(d, apron);
  // the sun buckle
  d = Math.min(d, ell(x, y, z, 0, 11.65, 2.55, 0.62, 0.62, 0.3));
  // the hips inside: the thighs root into them
  return Math.min(d, ell(x, y, z, 0, 9.9, 0.15, 2.7, 1.6, 2.0));
}
function kiltPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  // buckle: a little sun with a white-hot centre and engraved rays
  const bd = Math.hypot(x, y - 11.65);
  if (z > 2.4 && bd < 0.66) return bd < 0.24 ? pk(MOLTEN.white, VF.GLOW) : bd < 0.36 ? molten(false) : eg(frac(Math.atan2(y - 11.65, x) * 1.6) < 0.35 ? 1 : 0, nx, ny, nz);
  if (Math.abs(y - 11.65) < 0.44 && Math.hypot(x / 3.05, (z + 0.1) / 2.45) > 0.85) {
    // belt: a row of lapis beads between gold rules, molten seams top and bottom
    if (Math.abs(y - 11.65) > 0.34) return molten(false);
    if (Math.abs(y - 11.65) > 0.22) return eg(Math.abs(y - 11.65) > 0.28 ? 2 : 0, nx, ny, nz);
    const u = (Math.atan2(z, x) + Math.PI) * 2.9, cu = frac(u / (3 * VS));
    return cu < 0.25 ? eg(1, nx, ny, nz) : pk(cu < 0.55 ? LAP.lt : LAP.base);
  }
  const ay = clamp01((11.3 - y) / 3.8);
  if (Math.abs(x) < 0.9 + 0.55 * ay && z > 2.2 && y < 11.3) {
    // apron: columns of gold, lapis and carnelian between gold rules, a molten line every row
    if (Math.abs(x) > 0.7 + 0.55 * ay) return eg(2, nx, ny, nz);
    const st = Math.floor((x + 2) / 0.4), band = Math.floor((11.3 - y) / 0.9);
    if ((11.3 - y) % 0.9 < 0.16) return molten(false);
    if (frac((x + 2) / 0.4) < 0.4) return eg(1, nx, ny, nz);
    return st % 3 === 0 ? pk(toneN(LAP, nx, ny, nz)) : st % 3 === 1 ? eg(0, nx, ny, nz) : pk(toneN(band % 2 ? CRN : LAP, nx, ny, nz));
  }
  if (y < 10.4 && Math.hypot(x / 3.0, (z + 0.15) / 2.4) < 0.9) return fire(0.7, (Math.floor(x / (VS * 3)) & 1) as 0 | 1);
  if (ny < -0.6) return molten(false);
  // pleated gold: each pleat a lit face and a shaded face with a cut line between; a glyph hem band
  const th = Math.atan2(z, x);
  const pl = ((th + Math.PI) * 15) / Math.PI, pf = frac(pl);
  const k = clamp01((11.6 - y) / 4.2);
  const hem = 7.5 + 0.55 * h3(Math.floor(pl), 3, 1, 5) - 0.6 * Math.max(0, Math.cos(th - Math.PI / 2));
  const R = 3.0 + 0.95 * k;
  if (y - hem < VS * 9 && y > hem) return eg(glyphBand(th * R, y - hem, VS, Math.floor(pl)) ? 3 : 0, nx, ny, nz, 0.1);
  if (pf < 0.1) return eg(3, nx, ny, nz);
  return eg(pf < 0.5 ? 2 : 1, nx, ny, nz, 0.1);
}

// ----------------------------------------------------------------------------- torso: collar, barred breast, cuirass, mantle
function torsoBase(x: number, y: number, z: number) {
  let d = ell(x, y, z, 0, 17.4, 0.15, 3.6, 3.3, 2.15); // ribcage
  if (d > 4.5) return d;
  d = smin(d, cone(x, y, z, 0, 12.0, 0.1, 0, 15.4, 0.25, 2.2, 2.75), 1.1); // abdomen: a narrow waist
  d = smin(d, ell(x, y, z, 0, 18.0, -1.2, 3.6, 2.9, 1.45), 1.0); // upper back
  for (let s = 1; s >= -1; s -= 2) {
    d = smin(d, ell(x, y, z, s * 1.95, 17.8, 1.4, 2.15, 1.7, 1.15), 0.9); // the breast: a deep keel of muscle under feathers
    d = smin(d, ell(x, y, z, s * 3.15, 16.6, -0.45, 1.3, 2.6, 1.5), 0.9); // lats: the V
    d = smin(d, ell(x, y, z, s * 4.85, 19.15, -0.15, 1.75, 1.65, 1.75), 0.9); // deltoid mass
    d = smin(d, cone(x, y, z, s * 1.0, 21.0, -0.65, s * 4.3, 19.85, -0.4, 1.3, 1.1), 0.9); // trapezius
    d = smin(d, ell(x, y, z, s * 2.25, 19.4, -2.35, 1.25, 1.45, 1.05), 0.7); // wing roots
  }
  d = smin(d, cone(x, y, z, 0, 19.6, -0.2, 0, 23.0, 0.9, 1.7, 1.25), 1.0); // neck
  return d;
}
/** the usekh collar: a draped shell of bands round the neck */
function collarR(x: number, y: number, z: number) {
  return Math.hypot(x, y - 20.6, (z - 0.25) / 0.92);
}
const COL_IN = 1.78, COL_OUT = 4.0;
const inCollar = (r: number, y: number) => r > COL_IN && r < COL_OUT && y < 21.3;
const inBreast = (x: number, y: number, z: number) => y > 13.9 && y < 20.2 && z > -0.2 && Math.abs(x) < 3.9;
function torsoF(x: number, y: number, z: number) {
  const base = torsoBase(x, y, z);
  if (base > 1.2) return base;
  let d = base;
  // the cuirass plates stand a little proud over the belly
  if (y > 12.0 && y < 13.9 && z > 0.6) d -= 0.12;
  // breast feathers: each scallop's tip a little proud
  if (inBreast(x, y, z) && scallop(x, y, VS, 5, 4) === 0) d -= 0.06;
  const r = collarR(x, y, z);
  if (inCollar(r, y)) d = Math.min(d, Math.max(base - 0.36, COL_IN - r, r - COL_OUT - 0.08 * Math.abs(Math.sin(Math.atan2(x, z) * 14))));
  return d;
}
function torsoPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const base = torsoBase(x, y, z);
  const r = collarR(x, y, z);
  if (inCollar(r, y) && base > -0.5) {
    // collar bands: engraved gold chevrons / lapis beads / gold rule / carnelian and turquoise drops / scalloped rim
    const th = Math.atan2(x, z), u = th * r;
    if (r < 2.45) return eg(frac((u + (r - COL_IN) * 1.2) / (VS * 4)) < 0.28 ? 1 : 0, nx, ny, nz);
    if (r < 2.6) return molten(false);
    if (r < 3.15) {
      const cu = frac(u / (VS * 3)), cr = (r - 2.6) / 0.55;
      if (cu < 0.3) return pk(LAP.dk);
      return pk(cr > 0.62 && cu > 0.5 ? LAP.hi : cr < 0.25 ? LAP.sh : LAP.lt);
    }
    if (r < 3.4) return eg(r < 3.22 ? 2 : 0, nx, ny, nz);
    const cu = frac(u / (VS * 4)), drop = Math.abs(cu - 0.5) * 2 < 1 - (r - 3.4) * 1.2;
    if (r > COL_OUT - 0.2) return molten(true);
    if (!drop) return eg(1, nx, ny, nz);
    return pk(toneN(Math.floor(u / (VS * 4)) % 3 === 0 ? { hi: 0x9ef0e2, lt: 0x5cd2c0, base: 0x34b8a6, sh: 0x1f8070, dk: 0x0e4a40 } : CRN, nx, ny, nz));
  }
  if (inBreast(x, y, z) && base > -0.5 && !(y > 12.0 && y < 13.9 && z > 0.6)) {
    // a falcon's barred breast: pale gold scallops, a dark bar near each tip, gilt shafts
    const side = Math.abs(nx) > 0.75;
    const k = scallop(side ? z : x, y + (side ? 0 : Math.abs(x) * 0.18), VS, 5, 4, true);
    const c = toneN(FACE, nx, ny, nz, 0.02);
    return pk(k === 1 ? dnR(FACE, c) : k === 3 ? HOOD.lt : k === 2 ? upR(FACE, c) : c, VF.SOFTAO);
  }
  if (y > 12.0 && y < 13.9 && z > 0.6) {
    // the cuirass: two rows of chased plates either side of a molten seam, hammered inside a border
    const row = (y - 12.0) / 0.95, f = frac(row), ax = Math.abs(x);
    if (ax < VS * 0.7) return molten(true);
    const col = ax < 1.35 ? 0 : 1, fx = col ? ax - 1.35 : ax;
    if (f < 0.1 || Math.abs(ax - 1.35) < VS * 0.6) return eg(3, nx, ny, nz);
    if (f < 0.24 || f > 0.86 || fx < VS * 1.6 || (col === 0 && ax > 1.35 - VS * 1.6)) return eg(f > 0.86 ? 2 : 1, nx, ny, nz);
    return eg(dents(x, y, 0.8), nx, ny, nz);
  }
  // the mantle and flanks: gold contour feathers flowing down
  const k = scallop(Math.abs(nx) > 0.7 ? z : x, y, VS, 5, 5);
  const c = toneN(FGO, nx, ny, nz);
  return pk(k === 1 ? dnR(FGO, c) : k === 2 ? upR(FGO, c) : c, MET);
}

// ----------------------------------------------------------------------------- arms
const PAUL = [0, 1, 2].map((i) => ({ c: [SH[0] + 0.35 + i * 0.25, SH[1] + 0.5 - i * 0.85, SH[2] - 0.05] as V3, r: [1.95 - i * 0.12, 1.25, 1.95 - i * 0.1] as V3 }));
const BAND_T = 0.62;
function armF(x: number, y: number, z: number) {
  let d = coneV(x, y, z, SH, EL, 1.35, 1.02);
  d = smin(d, ellV(x, y, z, lerp3(SH, EL, 0.38), [1.3, 1.75, 1.35]), 0.6); // biceps / triceps
  d = smin(d, ellV(x, y, z, SH, [1.55, 1.5, 1.55]), 0.6);
  // pauldron: three overlapping gold feather plates over the shoulder, lobed at the hem
  for (const p of PAUL) {
    const lobe = 0.12 * Math.abs(Math.sin(Math.atan2(z - p.c[2], x - p.c[0]) * 4));
    d = Math.min(d, Math.max(Math.abs(ellV(x, y, z, p.c, p.r)) - 0.17, p.c[1] - 0.55 + lobe - y, SH[0] - 0.9 - x));
  }
  // the armband
  const t = segT(x, y, z, SH, EL);
  if (Math.abs(t - BAND_T) < 0.08) d = Math.min(d, coneV(x, y, z, SH, EL, 1.5, 1.17));
  return d;
}
function armPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  for (let i = 0; i < PAUL.length; i++) {
    const p = PAUL[i];
    const e = ellV(x, y, z, p.c, p.r);
    if (Math.abs(e) < 0.3 && y > p.c[1] - 0.75 && x > SH[0] - 0.95) {
      // engraved feather plate: a molten hem, radial rib lines, a lit rim above the hem
      const lobe = 0.12 * Math.abs(Math.sin(Math.atan2(z - p.c[2], x - p.c[0]) * 4));
      const hy = y - (p.c[1] - 0.55 + lobe);
      if (hy < VS * 0.9) return molten(i === 0);
      if (hy < VS * 1.9) return eg(2, nx, ny, nz);
      const a = Math.atan2(z - p.c[2], x - p.c[0]) * 1.9;
      return eg(frac(a / (VS * 4)) < 0.25 ? 1 : 0, nx, ny, nz);
    }
  }
  const t = segT(x, y, z, SH, EL);
  if (Math.abs(t - BAND_T) < 0.08 && coneV(x, y, z, SH, EL, 1.35, 1.02) > 0.04) {
    const k = Math.abs(t - BAND_T) / 0.08;
    return k > 0.7 ? eg(2, nx, ny, nz) : k < 0.3 ? pk(toneN(LAP, nx, ny, nz)) : eg(1, nx, ny, nz);
  }
  return fire(0.6 + 0.08 * (1 - t), flute(x, y, z, SH, EL));
}
function foreF(x: number, y: number, z: number) {
  let d = coneV(x, y, z, EL, WR, 1.08, 0.78);
  d = smin(d, ellV(x, y, z, lerp3(EL, WR, 0.25), [1.15, 1.4, 1.15]), 0.5);
  // bracer
  const t = segT(x, y, z, EL, WR);
  if (t > 0.3 && t < 0.92) d = Math.min(d, coneV(x, y, z, EL, WR, 1.26, 0.98));
  return d;
}
function forePaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const t = segT(x, y, z, EL, WR);
  const inB = coneV(x, y, z, EL, WR, 1.08, 0.78) > 0.06;
  if (t > 0.3 && t < 0.92 && inB) {
    // the bracer: molten rims, gold rules, a lapis band, engraved chevrons pointing to the hand
    if (t < 0.34 || t > 0.88) return molten(true);
    if (t < 0.38 || t > 0.84) return eg(2, nx, ny, nz);
    const u = (t - 0.38) / 0.46, L = Math.hypot(...sub(WR, EL)) * 0.46;
    if (Math.abs(u - 0.5) < 0.1) return pk(toneN(LAP, nx, ny, nz));
    if (Math.abs(u - 0.5) < 0.15) return eg(1, nx, ny, nz);
    const rel = sub([x, y, z], lerp3(EL, WR, t));
    const a = Math.atan2(rel[2], rel[0]) * 1.1;
    return eg(frac((u * L + Math.abs(frac(a / (VS * 8)) - 0.5) * VS * 4) / (VS * 3)) < 0.34 ? 1 : 0, nx, ny, nz);
  }
  return fire(0.62, flute(x, y, z, EL, WR));
}

// hand frame (left): +Z fingers, +Y back of the hand, +X outward (thumb on -X)
const HF = norm([0.18, -0.86, 0.48]);
const HU = norm(sub([1, 0, 0.1], [HF[0] * dot([1, 0, 0.1], HF), HF[1] * dot([1, 0, 0.1], HF), HF[2] * dot([1, 0, 0.1], HF)]));
const HL = cross(HU, HF);
const _h: V3 = [0, 0, 0];
function toHand(x: number, y: number, z: number) {
  const dx = x - WR[0], dy = y - WR[1], dz = z - WR[2];
  _h[0] = dx * HL[0] + dy * HL[1] + dz * HL[2];
  _h[1] = dx * HU[0] + dy * HU[1] + dz * HU[2];
  _h[2] = dx * HF[0] + dy * HF[1] + dz * HF[2];
  return _h;
}
const handVec = (c: V3): V3 => [HL[0] * c[0] + HU[0] * c[1] + HF[0] * c[2], HL[1] * c[0] + HU[1] * c[1] + HF[1] * c[2], HL[2] * c[0] + HU[2] * c[1] + HF[2] * c[2]];
const fromHand = (c: V3): V3 => add(WR, handVec(c));
const FINGERS = [
  { x: -0.56, z: 1.6, l1: 1.0, l2: 0.86, r0: 0.26, r1: 0.22, r2: 0.18, sp: -0.12 }, // index (thumb side)
  { x: -0.19, z: 1.7, l1: 1.08, l2: 0.92, r0: 0.27, r1: 0.23, r2: 0.19, sp: -0.03 },
  { x: 0.19, z: 1.66, l1: 1.02, l2: 0.88, r0: 0.26, r1: 0.22, r2: 0.18, sp: 0.05 },
  { x: 0.54, z: 1.5, l1: 0.84, l2: 0.72, r0: 0.23, r1: 0.19, r2: 0.16, sp: 0.15 }, // little
];
const REST_CURL: [number, number] = [0.32, 0.45];
const fdir = (sp: number, c: number): V3 => [Math.sin(sp) * Math.cos(c), -Math.sin(c), Math.cos(sp) * Math.cos(c)];
const THUMB = { b: [-0.66, -0.16, 0.45] as V3, d1: norm([-0.62, -0.32, 0.72]), l1: 0.72, d2: norm([-0.36, -0.46, 0.82]), l2: 0.6, r: [0.3, 0.25, 0.2] };
function palmF(x: number, y: number, z: number) {
  const h = toHand(x, y, z);
  let d = ell(h[0], h[1], h[2], 0, 0, 0.85, 0.8, 0.36, 0.95);
  d = smin(d, ell(h[0], h[1], h[2], 0, 0, 0.0, 0.62, 0.45, 0.6), 0.4);
  d = smin(d, ell(h[0], h[1], h[2], -0.5, -0.12, 0.55, 0.42, 0.34, 0.5), 0.3); // thumb pad
  return d;
}
function handPaint(x: number, y: number, z: number) {
  const h = toHand(x, y, z);
  if (h[2] < 0.25 && h[2] > -0.2) return molten(false); // the bracer's cuff glow at the wrist
  return fire(0.66, frac(h[0] / (VS * 3)) < 0.3 ? 1 : 0);
}
/** a finger segment with a gold talon on the last one */
function digit(a: V3, b: V3, ra: number, rb: number, claw: boolean): Field {
  const dir = norm(sub(b, a));
  const cTip = add(b, dir, 0.42);
  return (x, y, z) => {
    let d = coneV(x, y, z, a, b, ra, rb);
    d = smin(d, ell(x, y, z, a[0], a[1], a[2], ra * 1.1, ra, ra * 1.1), 0.15);
    if (claw) d = Math.min(d, coneV(x, y, z, b, cTip, rb * 0.95, 0.04));
    return d;
  };
}
function digitPaint(a: V3, b: V3, rb: number, claw: boolean): Paint {
  return (x, y, z, nx, ny, nz) => {
    if (claw && Math.hypot(x - b[0], y - b[1], z - b[2]) > rb * 0.75) return eg(ny > 0.4 ? 2 : 0, nx, ny, nz);
    const t = segT(x, y, z, a, b);
    if (Math.abs(t - 0.5) < 0.12) return eg(1, nx, ny, nz); // a gold ring on every segment
    return fire(0.68, flute(x, y, z, a, b, 3));
  };
}

// ----------------------------------------------------------------------------- wings (left; mirrored)
/** the wing plane faces forward: the fan is displayed behind him, the coverts toward the viewer */
const WN = norm([0.0, 0.08, 1]);
const WING = buildWing({
  S: W0, E: W1, W: W2, T: WT, N: WN, back: norm([0, -1, -0.12]),
  chord: 7.0, wid: 1.3, th: 0.2, nTer: 7, nSec: 7, nPri: 10,
  prim: (i) => [7.4, 8.0, 8.6, 9.2, 9.7, 10.1, 10.4, 10.5, 10.0, 9.0][i],
  fan: [0.1, 0.8], finger: 0.3, nFinger: 4,
  edgeT: [0.8, 0.6, 0.32], edgeD: [2.2, 1.7, 0.9], scap: 4.6, droop: 0.015, seed: 11,
});
const BONES: [V3, V3][] = [[W0, W1], [W1, W2], [W2, WT]];
const boneOf = (x: number, y: number, z: number) => {
  let bi = 0, bd = 1e9;
  for (let i = 0; i < 3; i++) {
    const d = coneV(x, y, z, BONES[i][0], BONES[i][1], 0, 0);
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  return bi;
};
const EDGE_LEN = Math.hypot(...sub(W2, W0)) + Math.hypot(...sub(WT, W2));
/** the leading edge: gold armour plates along the front, then marginal coverts flowing back */
function edgePaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const [t, , v] = WING.edge.at(x, y, z);
  const a = t * EDGE_LEN;
  if (v < -0.25) {
    // armour: segmented plates with molten joints, a lit ridge on the front edge
    const f = frac(a / 1.6);
    if (f < 0.08) return molten(true);
    return eg(f < 0.2 ? 2 : frac(a / (VS * 3)) < 0.3 ? 1 : 0, nx, ny, nz);
  }
  const k = scallop(a, -v, VS, 4, 3);
  const c = toneN(FGO, nx, ny, nz);
  return pk(k === 1 ? dnR(FGO, c) : k === 2 ? upR(FGO, c) : c, MET);
}
function wingPart(m: VoxelModel, seg: number) {
  const fs = wingSeg(WING, [seg]);
  const ff = feathersF(fs), ef = WING.edge.f;
  const box = bounds(BONES[seg], 2.6);
  for (const f of fs) growBox(box, f.box);
  const mine = (x: number, y: number, z: number) => boneOf(x, y, z) === seg;
  sculpt(m, box, (x, y, z) => Math.min(ff(x, y, z), mine(x, y, z) ? ef(x, y, z) : 1e9), (x, y, z, nx, ny, nz) => {
    const de = ef(x, y, z);
    const f = ownFeather(fs, x, y, z, VS);
    if (f && featherD(f, x, y, z) <= de + VS * 0.2 && !(de < -VS * 0.5)) return fireFeather(f, VS, nx, ny, nz);
    if (de < VS * 1.2) return edgePaint(x, y, z, nx, ny, nz);
    return f ? fireFeather(f, VS, nx, ny, nz) : pk(FIR.base, EMI);
  });
}

// ----------------------------------------------------------------------------- head (head-local design units; built twice: body rig 1/5 m, close-up 1/6.5 m)
/** the texture voxel in head design units (set before each head build) */
let HVS = VS / HS;
/** the upper mandible's core line: a short deep beak hooking down to the point */
const BEAK_L = loft([[0, 2.4, 1.92], [0, 2.52, 2.4], [0, 2.46, 2.88], [0, 2.22, 3.28], [0, 1.82, 3.5], [0, 1.4, 3.46], [0, 1.14, 3.28]], (t) => 0.56 - 0.48 * Math.pow(t, 0.8), (t) => 0.55 - 0.44 * Math.pow(t, 0.75), { ref: [1, 0, 0], n: 2.2, wedge: 0.3, N: 40 });
const JAW_L = loft([[0, 1.86, 1.92], [0, 1.83, 2.5], [0, 1.75, 2.9], [0, 1.64, 3.14]], (t) => 0.5 - 0.36 * t, (t) => 0.2 - 0.1 * t, { ref: [1, 0, 0], n: 2.2, N: 24 });
const CERE_C: V3 = [0, 2.58, 1.96], CERE_RAD: V3 = [0.64, 0.46, 0.42];
const NOSTRIL = (s: number): V3 => [s * 0.28, 2.66, 2.24];
const TOOTH = (s: number): [V3, V3] => [[s * 0.2, 2.02, 3.2], [s * 0.15, 1.76, 3.29]];
const NOTCH = (s: number): V3 => [s * 0.24, 1.9, 2.98];
const EZ = EYE_AX;
const EX = norm(cross([0, 1, 0], EZ));
const EY = cross(EZ, EX);
/** eye-local frame: +Z along the left eye's gaze axis */
function eyeLocal(x: number, y: number, z: number): V3 {
  return [x * EX[0] + y * EX[1] + z * EX[2], x * EY[0] + y * EY[1] + z * EY[2], x * EZ[0] + y * EZ[1] + z * EZ[2]];
}
const eyeQ = (x: number, y: number, z: number) => eyeLocal(Math.abs(x) - EYE_L[0], y - EYE_L[1], z - EYE_L[2]);
/** the raised gold eye ring (a torus round the socket) */
function ringD(x: number, y: number, z: number) {
  const q = eyeQ(x, y, z);
  return Math.hypot(Math.hypot(q[0], q[1]) - EYE_R * 1.17, q[2] - 0.06) - 0.11;
}
function skullD(x: number, y: number, z: number) {
  let d = smax(ell(x, y, z, 0, 2.85, -0.15, 1.55, 1.6, 1.95), y - 4.25, 0.4); // cranium: a broad, flat-topped crown
  d = smin(d, ell(x, y, z, 0, 3.0, 0.95, 1.1, 1.05, 1.25), 0.7); // forehead sloping into the cere
  d = smin(d, ell(x, y, z, 0, 2.2, -1.2, 1.35, 1.5, 1.2), 0.6); // nape
  for (let s = 1; s >= -1; s -= 2) {
    d = smin(d, ell(x, y, z, s * 0.92, 1.95, 0.7, 0.78, 0.95, 1.05), 0.6); // cheeks
    d = smin(d, ell(x, y, z, s * 1.02, 2.8, 1.3, 0.72, 0.74, 0.74), 0.4); // the orbit round the big eye
    d = smin(d, cone(x, y, z, s * 1.5, 3.32, 0.8, s * 0.6, 3.2, 1.95, 0.26, 0.17), 0.3); // brow ridge under the shelf
  }
  d = smin(d, cone(x, y, z, 0, -0.2, -0.3, 0, 1.5, 0.35, 1.25, 1.2), 0.8); // throat
  return d;
}
/** crest: flame feathers laid back over the crown; hackles: dark nape feathers in three rows */
const CREST: Feather[] = (() => {
  const out: Feather[] = [];
  for (let i = 0; i < 5; i++) {
    const s = i - 2;
    out.push(feather([s * 0.36, 4.05 - Math.abs(s) * 0.12, 0.55 - Math.abs(s) * 0.2], norm([s * 0.16, 0.1, -1]), [0, 1, 0.1], 2.9 - Math.abs(s) * 0.4, 0.72, 0.1, K.CREST, 600 + i, { curl: -0.08, bend: s * 0.03, pri: -Math.abs(s) * 0.1 }));
  }
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 7; i++) {
      const a = -1.15 + ((i + (k & 1) * 0.5) / 6.5) * 2.3;
      const o = norm([Math.sin(a), 0.25, -Math.cos(a)]);
      out.push(feather([Math.sin(a) * (1.35 - k * 0.08), 3.25 - k * 0.72, -0.45 - Math.cos(a) * (1.1 - k * 0.05)], norm([Math.sin(a) * 0.22, -0.75, -0.5]), o, 1.55 - k * 0.15, 0.78, 0.09, K.BODY, 640 + k * 10 + i, { curl: 0.03, pri: k * 0.2 }));
    }
  return out;
})();
const CREST_F = feathersF(CREST);
function headF(x: number, y: number, z: number) {
  let d = skullD(x, y, z);
  d = Math.min(d, smin(BEAK_L.f(x, y, z), ell(x, y, z, CERE_C[0], CERE_C[1], CERE_C[2], CERE_RAD[0], CERE_RAD[1], CERE_RAD[2]), 0.12));
  for (let s = 1; s >= -1; s -= 2) {
    const [a, b] = TOOTH(s);
    d = Math.min(d, cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], 0.12, 0.04)); // the tomial tooth
    d = smax(d, -ellV(x, y, z, NOTCH(s), [0.15, 0.11, 0.13]), 0.03); // the notch behind it
    const n = NOSTRIL(s);
    d = smax(d, -ellV(x, y, z, n, [0.13, 0.12, 0.14]), 0.03); // nostril
    d = Math.min(d, ellV(x, y, z, add(n, [0, 0, -0.02]), [0.055, 0.055, 0.06])); // its tubercle
    d = smax(d, -ell(x, y, z, s * EYE_L[0], EYE_L[1], EYE_L[2], EYE_R * 1.05, EYE_R * 1.05, EYE_R * 1.05), 0.08); // eye socket
  }
  d = Math.min(d, ringD(x, y, z));
  // the gape: cut a slot for the lower mandible so the jaw can open
  if (z > 1.7 && y < 2.15) d = smax(d, -(JAW_L.f(x, y, z) - 0.02), 0.04);
  return Math.min(d, CREST_F(x, y, z));
}
const malarD = (x: number, y: number, z: number) => {
  // the broad dark moustache stripe: a teardrop down the cheek from under the eye (side view)
  const ax = Math.abs(x);
  if (ax < 0.35) return 9;
  const t = clamp01(((y - 2.3) * (1.25 - 2.3) + (z - 1.62) * (1.18 - 1.62)) / ((1.25 - 2.3) ** 2 + (1.18 - 1.62) ** 2));
  return Math.hypot(y - (2.3 + (1.25 - 2.3) * t), z - (1.62 + (1.18 - 1.62) * t)) - (0.4 - 0.1 * t);
};
function plumeTex(R: Ramp5, x: number, y: number, z: number, nx: number, ny: number, nz: number, w: number, h: number, bar: boolean, fl: number = VF.SOFTAO) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  const [a, b] = ay > ax && ay > az ? [x, z] : ax > az ? [y, z + y * 0.3] : [x, y];
  const k = scallop(a, b, HVS, w, h, bar);
  const c = toneN(R, nx, ny, nz, 0.04);
  return pk(k === 1 ? dnR(R, c) : k === 2 ? upR(R, c) : k === 3 ? (R === HOOD ? GLD.sh : dnR(R, dnR(R, c))) : c, k === 3 && R === HOOD ? MET : fl);
}
function headPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  if (CREST_F(x, y, z) < HVS && skullD(x, y, z) > -HVS * 0.5) {
    const f = ownFeather(CREST, x, y, z, HVS);
    if (f) {
      if (f.kind === K.CREST) return fireFeather(f, HVS, nx, ny, nz);
      const code = featherCode(f, HVS, 3);
      const c = toneN(HOOD, nx, ny, nz, 0.05);
      return code === 3 ? pk(GLD.sh, MET) : code === 4 ? pk(GLD.dk, MET) : code === 2 ? pk(upR(HOOD, c)) : code === 1 ? pk(dnR(HOOD, c)) : pk(c);
    }
  }
  const ax = Math.abs(x), s = x >= 0 ? 1 : -1;
  // the eye ring: raised gold, a dark inner lip, beaded segments
  if (ringD(x, y, z) < HVS * 0.8) {
    const q = eyeQ(x, y, z);
    if (Math.hypot(q[0], q[1]) < EYE_R * 1.06) return pk(SOCKET);
    return eg(frac((Math.atan2(q[1], q[0]) * EYE_R * 1.2) / (HVS * 3)) < 0.3 ? 1 : 0, nx, ny, nz, 0.1);
  }
  if (Math.hypot(...eyeQ(x, y, z)) < EYE_R * 1.2) return pk(SOCKET);
  // the beak: gold horn with growth lines along it, a lit culmen, a burnt horn hook, a dark cutting edge
  const bk = BEAK_L.f(x, y, z);
  const [ta, tb] = TOOTH(s);
  if (cone(x, y, z, ta[0], ta[1], ta[2], tb[0], tb[1], tb[2], 0.12, 0.04) < HVS * 0.7) return pk(toneN(HORN, nx, ny, nz));
  const cer = ell(x, y, z, CERE_C[0], CERE_C[1], CERE_C[2], CERE_RAD[0], CERE_RAD[1], CERE_RAD[2]);
  if (bk < HVS * 0.8 && z > 1.95 && cer > HVS * 0.5) {
    const [t, , v] = BEAK_L.at(x, y, z);
    const H = 0.55 - 0.44 * Math.pow(t, 0.75);
    if (v < -H + HVS * 0.9 && t < 0.72 && Math.abs(nx) > 0.45) return pk(BEAKR.dk, MET); // the tomium
    if (t > 0.78) return pk(toneN(HORN, nx, ny, nz, 0.1));
    if (t > 0.72) return pk(BEAKR.dk, MET);
    const c = toneN(BEAKR, nx, ny, nz, 0.05);
    if (ax < HVS * 0.7 && ny > 0.3) return pk(BEAKR.hi, MET);
    return pk(frac(v / (HVS * 3)) < 0.32 ? dnR(BEAKR, c) : c, MET);
  }
  // the cere: bright yellow skin with fine wrinkles across it; the nostril and its tubercle
  if (cer < HVS * 0.9 || (bk < HVS && z <= 1.95)) {
    const n = NOSTRIL(s);
    if (ellV(x, y, z, add(n, [0, 0, -0.02]), [0.055, 0.055, 0.06]) < HVS * 0.6) return pk(CERE.hi);
    if (ellV(x, y, z, n, [0.17, 0.16, 0.18]) < 0) return pk(CERE.dk);
    const c = toneN(CERE, nx, ny, nz, 0.05);
    return pk(frac(z / (HVS * 2.5)) < 0.34 ? dnR(CERE, c) : c);
  }
  // inside the mouth: a furnace
  if (JAW_L.f(x, y, z) < 0.12 && y < 2.0 && z > 1.8) return pk(MOLTEN.orange, VF.GLOW);
  // the god's kohl line: gold, running back from the eye (the wedjat)
  const ky = EYE_L[1] - 0.06 + (EYE_L[2] - z) * 0.06;
  if (ax > 0.85 && Math.abs(y - ky) < HVS * 0.9 && z < EYE_L[2] - 0.7 && z > EYE_L[2] - 1.9) return eg(0, nx, ny, nz);
  // plumage zones: the dark hood (crown, nape, behind the eye) and malar stripe; pale gold cheeks and throat
  const hood = y > EYE_L[1] + 0.3 + 0.1 * (z - 1.2) || (z < 0.3 && y > 2.15) || z < -0.35 || malarD(x, y, z) < 0;
  if (hood) return plumeTex(HOOD, x, y, z, nx, ny, nz, 4, 3, true, VF.SOLID);
  return plumeTex(FACE, x, y, z, nx, ny, nz, 5, 4, false);
}
function jawF(x: number, y: number, z: number) {
  return Math.max(JAW_L.f(x, y, z), y - 2.06);
}
function jawPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  if (ny > 0.55) return pk(MOLTEN.orange, VF.GLOW); // tongue-side: the furnace
  const [t] = JAW_L.at(x, y, z);
  if (t > 0.72) return pk(toneN(HORN, nx, ny, nz));
  const c = toneN(BEAKR, nx, ny, nz);
  return pk(frac(z / (HVS * 3)) < 0.3 ? dnR(BEAKR, c) : c, MET);
}
/** the brow shelf over the left eye (its own part: it glares): dark feathers, a gold lower lip */
const BROW_A: V3 = [1.55, 3.48, 0.85], BROW_B: V3 = [0.58, 3.34, 2.02];
function browF(x: number, y: number, z: number) {
  return cone(x, y, z, BROW_A[0], BROW_A[1], BROW_A[2], BROW_B[0], BROW_B[1], BROW_B[2], 0.33, 0.22);
}
function browPaint(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  if (ny < -0.35) return eg(ny < -0.7 ? 1 : 0, nx, ny, nz, 0.2);
  return plumeTex(HOOD, x, y, z, nx, ny, nz, 3, 3, true, VF.SOLID);
}
const HEAD_BOX = [-2.15, -1.3, -3.6, 2.15, 4.75, 3.85];

// ----------------------------------------------------------------------------- the eye (eye-local design units: +Z the gaze)
function eyeF(x: number, y: number, z: number) {
  const r = Math.hypot(x, y, z);
  // the cornea bulges a little over the iris
  const th = Math.acos(clamp01(z / (r || 1)));
  return r - EYE_R - (th < 0.7 ? 0.035 * Math.cos(th * 2.2) : 0);
}
function eyePaint(x: number, y: number, z: number) {
  const r = Math.hypot(x, y, z) || 1;
  const th = Math.acos(Math.max(-1, Math.min(1, z / r)));
  const az = Math.atan2(y, x);
  // the light catch: a bright window up toward the beak, a small second one below it
  if (Math.hypot(th - 0.42, (az - 2.2) * 0.36) < 0.085 || Math.hypot(th - 0.5, (az + 2.3) * 0.36) < 0.04) return pk(EYE.glint, VF.GLOW);
  if (th < 0.3) return pk(EYE.pupil);
  if (th < 0.34) return pk(EYE.corona, VF.GLOW); // the eclipse corona round the pupil
  if (th < 0.66) {
    // a molten iris: three rings, radial fibres every few degrees
    const f = (th - 0.34) / 0.32;
    if (frac((az * 22) / (Math.PI * 2) + Math.floor(f * 3) * 0.5) < 0.16) return pk(EYE.fibre, VF.GLOW);
    return pk(f < 0.33 ? EYE.iris0 : f < 0.7 ? EYE.iris1 : EYE.iris2, VF.GLOW);
  }
  if (th < 0.74) return pk(EYE.limbal, VF.EMISSIVE);
  return pk(EYE.back);
}

// ----------------------------------------------------------------------------- the sun disc, its core and the uraeus
/** distance to the 24 tapered rays round the rim (long and short alternating), and the ray's fraction out */
function rayD(dx: number, dy: number, dz: number, out?: number[]) {
  const rho = Math.hypot(dx, dy), rr = rho - DISC_R;
  if (rr < 0 || rr > 2.6) return 9;
  const sector = ((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 24;
  const si = Math.floor(sector), sf = sector - si - 0.5;
  const L = si % 2 ? 1.15 : 1.95;
  const k = clamp01(rr / L);
  const across = Math.abs(sf) * ((Math.PI * 2 * rho) / 24);
  if (out) out[0] = k;
  return Math.max(across - 0.46 * (1 - k) - 0.04, Math.abs(dz) - 0.32 * (1 - k) - 0.08, rr - L);
}
function rimF(x: number, y: number, z: number) {
  const dx = x - DISC_C[0], dy = y - DISC_C[1], dz = z - DISC_C[2];
  const rho = Math.hypot(dx, dy);
  let d = Math.hypot(rho - DISC_R, dz * 1.2) - 0.5; // the rim
  d = Math.min(d, rayD(dx, dy, dz));
  // engraved inner lip
  d = Math.min(d, Math.max(Math.abs(rho - DISC_R + 0.55) - 0.12, Math.abs(dz - 0.35) - 0.42));
  return Math.min(d, promD(dx, dy, dz));
}
/** coronal prominences: plasma arches springing off the rim, in the disc plane */
const PROMS: [number, number, number][] = [
  [0.55, 0.95, 1.6],
  [2.1, 2.42, 1.3],
  [3.6, 4.1, 2.0],
  [5.3, 5.62, 1.2],
];
function promD(dx: number, dy: number, dz: number) {
  let d = 9;
  for (const [a0, a1, h] of PROMS) {
    const am = (a0 + a1) / 2, half = (a1 - a0) / 2;
    const ux = Math.cos(am), uy = Math.sin(am);
    const lx = dx - ux * DISC_R, ly = dy - uy * DISC_R;
    const ta = lx * -uy + ly * ux; // along the rim
    const tn = lx * ux + ly * uy; // outward
    if (tn < -0.4) continue;
    const chord = DISC_R * Math.sin(half);
    const arch = Math.hypot(ta / chord, tn / h);
    d = Math.min(d, Math.hypot((arch - 1) * Math.min(chord, h), dz * 0.9) - 0.26 + (tn < 0 ? -tn * 0.5 : 0));
  }
  return d;
}
const _ro = [0];
function rimPaint(x: number, y: number, z: number, _nx: number, ny: number, nz: number) {
  const dx = x - DISC_C[0], dy = y - DISC_C[1], dz = z - DISC_C[2];
  const rho = Math.hypot(dx, dy);
  if (rho > DISC_R + 0.42) {
    if (rayD(dx, dy, dz, _ro) < 0.1) return _ro[0] > 0.62 ? molten(true) : _ro[0] > 0.5 ? molten(false) : gold(ny);
    return plasma(0.35 + 0.4 * clamp01(1 - (rho - DISC_R) / 2.2), x, y, z, 1, true);
  }
  if (Math.abs(rho - DISC_R + 0.55) < 0.14 && dz > 0) return molten(true);
  // lapis cartouche cells round the front face of the rim
  const g = Math.floor((Math.atan2(dy, dx) + Math.PI) * 9);
  if (nz > 0.5 && Math.abs(rho - DISC_R) < 0.22 && g % 3 === 0) return pk(LAPIS.base);
  return gold(ny);
}
function coreF(x: number, y: number, z: number) {
  const dx = x - DISC_C[0], dy = y - DISC_C[1], dz = z - DISC_C[2];
  // a plasma lens bulging forward, its surface boiling in granules
  const g = cell2(dx * 1.4, dy * 1.4, 41);
  return ell(dx, dy, dz, 0, 0, 0.2, DISC_R - 0.45, DISC_R - 0.45, 1.05) - 0.06 * sstep(0, 0.2, g[1]);
}
function corePaint(x: number, y: number, z: number) {
  const dx = x - DISC_C[0], dy = y - DISC_C[1];
  const rho = Math.hypot(dx, dy) / (DISC_R - 0.45);
  // sunspots: dark umbra in an orange penumbra
  for (const [sx, sy, sr] of SPOTS) {
    const d = Math.hypot(dx - sx, dy - sy);
    if (d < sr * 0.45) return pk(0x3a1408, VF.EMISSIVE);
    if (d < sr) return pk(PLASMA[5], VF.EMISSIVE);
  }
  const g = cell2(dx * 1.4, dy * 1.4, 41);
  // limb darkening: white-hot middle, cooling toward the edge
  let heat = 1.08 - rho * rho * 0.55;
  if (g[1] < 0.12) heat -= 0.22; // granule lanes
  void z;
  return plasma(heat, x, y, z, 0.6);
}
const SPOTS: [number, number, number][] = [
  [-1.6, 1.1, 0.55],
  [-1.1, 1.5, 0.32],
  [1.9, -1.4, 0.42],
];
// uraeus: a gold cobra coiled round the foot of the disc, rearing in front of it
const URA_PATH: V3[] = (() => {
  const pts: V3[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 - 0.95 + (i / 12) * 0.95; // along the rim to the bottom centre
    pts.push([Math.cos(a) * (DISC_R + 0.25), DISC_C[1] + Math.sin(a) * (DISC_R + 0.25), DISC_C[2] + 0.75]);
  }
  pts.push([0, DISC_C[1] - DISC_R + 0.15, DISC_C[2] + 1.15]);
  pts.push([0, DISC_C[1] - DISC_R + 0.95, DISC_C[2] + 1.45]);
  pts.push([0, DISC_C[1] - DISC_R + 1.75, DISC_C[2] + 1.5]);
  return pts;
})();
const URA_HOOD: V3 = [0, DISC_C[1] - DISC_R + 1.95, DISC_C[2] + 1.45];
const URA_HEAD: V3 = [0, DISC_C[1] - DISC_R + 2.45, DISC_C[2] + 1.75];
function uraeusF(x: number, y: number, z: number) {
  let d = 9;
  const n = URA_PATH.length;
  for (let i = 0; i < n - 1; i++) {
    const r0 = 0.18 + 0.2 * (i / n), r1 = 0.18 + 0.2 * ((i + 1) / n);
    d = Math.min(d, coneV(x, y, z, URA_PATH[i], URA_PATH[i + 1], r0, r1));
  }
  d = smin(d, ell(x, y, z, URA_HOOD[0], URA_HOOD[1], URA_HOOD[2], 0.85, 1.0, 0.22), 0.25); // hood
  d = smin(d, ell(x, y, z, URA_HEAD[0], URA_HEAD[1], URA_HEAD[2], 0.32, 0.25, 0.5), 0.2); // head
  return d;
}
function uraeusPaint(x: number, y: number, z: number, _nx: number, ny: number, nz: number) {
  // eyes: two glowing points
  for (const s of [1, -1]) if (Math.hypot(x - s * 0.22, y - URA_HEAD[1] - 0.06, z - URA_HEAD[2] - 0.1) < 0.12) return pk(MOLTEN.white, VF.GLOW);
  if (ell(x, y, z, URA_HOOD[0], URA_HOOD[1], URA_HOOD[2], 0.86, 1.02, 0.24) < 0.06 && nz > 0.3) {
    // hood front: lapis and gold bands, a molten centre line
    if (Math.abs(x) < 0.1) return molten(true);
    return Math.floor((URA_HOOD[1] + 1 - y) * 3.2) % 2 ? pk(LAPIS.base) : gold(ny);
  }
  const sc = (y * 4 + x * 2) % 1;
  return sc < 0.15 ? pk(GOLD.shade, VF.METAL) : gold(ny);
}

// ============================================================================= the colossus

export function raRig(): RigSpec {
  const rig = new TRig('ra', VS);

  // ------------------------------------------------------------------ hips, kilt, legs
  sculpt(rig.part('pelvis', undefined, P(PELVIS_PIV)), [-4.4, 6.6, -3.6, 4.4, 12.6, 3.8], kiltF, kiltPaint);
  sculpt(rig.part('thigh_l', 'pelvis', P(HIP)), TROUSERS.reduce((b, f) => growBox(b, f.box), bounds([HIP, KNEE], 1.8)), thighF, thighPaint);
  sculpt(rig.part('shin_l', 'thigh_l', P(KNEE)), bounds([KNEE, ANK, add(KNEE, SH_FWD, 0.8)], 1.5), shinF, shinPaint);
  const footPts: V3[] = [ANK];
  for (const t of TOES) footPts.push(...t.p);
  sculpt(rig.part('foot_l', 'shin_l', P(ANK)), bounds(footPts, 0.7), footF, footPaint);

  // ------------------------------------------------------------------ tail: the train of plumes (tail1..4) and the fan
  for (let i = 0; i < 4; i++) {
    const fs = trainFeathers(i);
    const parent = i === 0 ? 'pelvis' : 'tail' + i;
    const box = bounds([TRAIN[i]], 0.8);
    for (const f of fs) growBox(box, f.box);
    const ff = feathersF(fs);
    sculpt(rig.part('tail' + (i + 1), parent, P(TRAIN[i])), box, ff, (x, y, z, nx, ny, nz) => {
      const f = ownFeather(fs, x, y, z, VS);
      return f ? fireFeather(f, VS, nx, ny, nz, trainG(y)) : pk(FIR.base, EMI);
    });
  }
  {
    const box = bounds([[0, 10.2, -2.2]], 1);
    for (const f of FAN) growBox(box, f.box);
    const ff = feathersF(FAN);
    sculpt(rig.part('tailfan', 'pelvis', P([0, 10.2, -2.2])), box, ff, (x, y, z, nx, ny, nz) => {
      const f = ownFeather(FAN, x, y, z, VS);
      return f ? fireFeather(f, VS, nx, ny, nz) : pk(FIR.base, EMI);
    });
  }
  sculpt(rig.part('torso', 'pelvis', P(TORSO_PIV)), [-7.0, 11.4, -4.2, 7.0, 22.6, 4.6], torsoF, torsoPaint);

  // ------------------------------------------------------------------ head (the close-up version is built by raHeadHD)
  // head-local metric fields (the head is designed at 1 and grown by HS)
  const local = (f: Field): Field => {
    const g = hfS(f);
    return (x, y, z) => g(x - HEAD_PIV[0], y - HEAD_PIV[1], z - HEAD_PIV[2]);
  };
  const localP = (p: Paint): Paint => {
    const g = hpS(p);
    return (x, y, z, nx, ny, nz) => g(x - HEAD_PIV[0], y - HEAD_PIV[1], z - HEAD_PIV[2], nx, ny, nz);
  };
  HVS = VS / HS;
  const hb = HEAD_BOX.map((v) => v * HS);
  sculpt(rig.part('head', 'torso', P(HEAD_PIV)), [hb[0], hb[1] + HEAD_PIV[1], hb[2] + HEAD_PIV[2], hb[3], hb[4] + HEAD_PIV[1], hb[5] + HEAD_PIV[2]], local(headF), localP(headPaint));
  sculpt(rig.part('jaw', 'head', P(hp(JAW_PIV))), bounds([hp([0, 1.75, 1.9]), hp([0, 1.42, 3.25])], 0.9), local(jawF), localP(jawPaint));
  const ec = hp(EYE_L);
  sculpt(rig.part('eye_l', 'head', P(ec)), bounds([ec], EYE_R * HS + 0.3), (x, y, z) => {
    const l = eyeLocal((x - ec[0]) / HS, (y - ec[1]) / HS, (z - ec[2]) / HS);
    return eyeF(l[0], l[1], l[2]) * HS;
  }, (x, y, z) => {
    const l = eyeLocal((x - ec[0]) / HS, (y - ec[1]) / HS, (z - ec[2]) / HS);
    return eyePaint(l[0], l[1], l[2]);
  });
  sculpt(rig.part('brow_l', 'head', P(hp(BROW_PIV))), bounds([hp(BROW_A), hp(BROW_B)], 0.8), local(browF), localP(browPaint));

  // ------------------------------------------------------------------ the sun disc
  const disc = rig.part('disc', 'torso', P(DISC_C));
  sculpt(disc, [DISC_C[0] - DISC_R - 2.4, DISC_C[1] - DISC_R - 2.4, DISC_C[2] - 1.4, DISC_C[0] + DISC_R + 2.4, DISC_C[1] + DISC_R + 2.4, DISC_C[2] + 1.2], (x, y, z) => {
    // the rim, and a back plate (the disc is solid from behind)
    const dx = x - DISC_C[0], dy = y - DISC_C[1], dz = z - DISC_C[2];
    const back = Math.max(Math.hypot(dx, dy) - DISC_R + 0.1, Math.abs(dz + 0.55) - 0.32);
    return Math.min(rimF(x, y, z), back);
  }, (x, y, z, nx, ny, nz) => {
    const dz = z - DISC_C[2];
    if (dz < -0.4 && Math.hypot(x - DISC_C[0], y - DISC_C[1]) < DISC_R - 0.3) {
      // the back plate: engraved gold rings with molten seams
      const r = Math.hypot(x - DISC_C[0], y - DISC_C[1]);
      return r % 1.1 < 0.2 ? molten(false) : eg(frac(Math.atan2(y - DISC_C[1], x - DISC_C[0]) * r / (VS * 4)) < 0.25 ? 1 : 0, nx, ny, nz);
    }
    return rimPaint(x, y, z, nx, ny, nz);
  });
  sculpt(rig.part('core', 'disc', P(DISC_C)), [DISC_C[0] - DISC_R, DISC_C[1] - DISC_R, DISC_C[2] - 1.0, DISC_C[0] + DISC_R, DISC_C[1] + DISC_R, DISC_C[2] + 1.4], coreF, corePaint);
  sculpt(rig.part('uraeus', 'disc', P(URA_PATH[12])), bounds([...URA_PATH, URA_HOOD, URA_HEAD], 1.1), uraeusF, uraeusPaint);

  // ------------------------------------------------------------------ arm, forearm, hand, fingers
  sculpt(rig.part('arm_l', 'torso', P(SH)), bounds([SH, EL], 2.3), armF, armPaint);
  sculpt(rig.part('fore_l', 'arm_l', P(EL)), bounds([EL, WR], 1.3), foreF, forePaint);
  const pc: V3[] = [];
  for (const cx of [-1.0, 1.0]) for (const cy of [-0.6, 0.6]) for (const cz of [-0.5, 2.0]) pc.push(fromHand([cx, cy, cz]));
  sculpt(rig.part('hand_l', 'fore_l', P(WR)), bounds(pc, 0.2), palmF, handPaint);
  const fingerAxes: V3[] = [];
  FINGERS.forEach((f, k) => {
    const Kn: V3 = [f.x, -0.05, f.z];
    const J = add(Kn, fdir(f.sp, REST_CURL[0]), f.l1);
    const T = add(J, fdir(f.sp, REST_CURL[0] + REST_CURL[1]), f.l2);
    const [Kr, Jr, Tr] = [fromHand(Kn), fromHand(J), fromHand(T)];
    sculpt(rig.part(`fing${k + 1}_l`, 'hand_l', P(Kr)), bounds([Kr, Jr], f.r0 + 0.4), digit(Kr, Jr, f.r0, f.r1, false), digitPaint(Kr, Jr, f.r1, false));
    const tdir = norm(sub(Tr, Jr));
    sculpt(rig.part(`tip${k + 1}_l`, `fing${k + 1}_l`, P(Jr)), bounds([Jr, add(Tr, tdir, 0.5)], f.r1 + 0.4), digit(Jr, Tr, f.r1, f.r2, true), digitPaint(Jr, Tr, f.r2, true));
    fingerAxes.push(handVec([Math.cos(f.sp), 0, -Math.sin(f.sp)]));
  });
  {
    const B = THUMB.b, J = add(B, THUMB.d1, THUMB.l1), T = add(J, THUMB.d2, THUMB.l2);
    const [Br, Jr, Tr] = [fromHand(B), fromHand(J), fromHand(T)];
    sculpt(rig.part('thumb_l', 'hand_l', P(Br)), bounds([Br, Jr], THUMB.r[0] + 0.4), digit(Br, Jr, THUMB.r[0], THUMB.r[1], false), digitPaint(Br, Jr, THUMB.r[1], false));
    const tdir = norm(sub(Tr, Jr));
    sculpt(rig.part('thumbtip_l', 'thumb_l', P(Jr)), bounds([Jr, add(Tr, tdir, 0.5)], THUMB.r[1] + 0.4), digit(Jr, Tr, THUMB.r[1], THUMB.r[2], true), digitPaint(Jr, Tr, THUMB.r[2], true));
  }
  const thumbAxis = handVec(norm(cross(THUMB.d1, norm([0.55, -0.55, 0.62]))));

  // ------------------------------------------------------------------ wings: arm, forearm, hand
  wingPart(rig.part('wing_l', 'torso', P(W0)), 0);
  wingPart(rig.part('wing2_l', 'wing_l', P(W1)), 1);
  wingPart(rig.part('wing3_l', 'wing2_l', P(W2)), 2);

  // ------------------------------------------------------------------ sockets, mirror, build
  const palm = fromHand([0, -0.5, 1.0]);
  rig.socket('core', 'core', P([DISC_C[0], DISC_C[1], DISC_C[2] + 1.25]));
  rig.socket('mouth', 'head', P(hp([0, 1.85, 3.3])));
  rig.socket('head_top', 'head', P(hp([0, 4.3, 0.2])));
  rig.socket('chest', 'torso', P([0, 17.6, 2.8]));
  rig.socket('hand_l', 'hand_l', P(palm));
  rig.socket('wingtip_l', 'wing3_l', P(add(WT, [3.5, -5.5, -1.5])));
  rig.socket('wingmid_l', 'wing2_l', P(add(lerp3(W1, W2, 0.5), [0, -4.5, -0.8])));
  rig.socket('tailtip', 'tail4', P(TRAIN[4]));
  rig.socket('talon_l', 'foot_l', P(TOES[1].p[4]));
  rig.socket('gaze_l', 'eye_l', P(add(ec, EYE_AX, EYE_R * HS)));
  rig.mirrorLR();

  const K0 = fromHand([0, -0.5, 1.6]);
  const ik = {
    shoulder: RL(SH),
    elbow: RL(EL),
    wrist: RL(WR),
    knuckle: RL(K0),
    palm: RL(palm),
    fist: RL(add(K0, handVec([0, -0.5, 0.1]))),
    handX: HL,
    handY: HU,
    handZ: HF,
    fingerAxes,
    thumbAxis,
    restCurl: REST_CURL,
  };
  return rig.build({
    kind: 'ra',
    boss: true,
    height: 34,
    radius: 6.5,
    ik,
    mirrorX: 1 / S,
    disc: RL(DISC_C),
    discR: DISC_R,
    headPivot: RL(HEAD_PIV),
    headS: HS,
    eyeCenter: RL(ec),
    eyeAxis: EYE_AX,
    eyeR: EYE_R * HS,
    chest: RL([0, 17.6, 1.2]),
    wing: { w0: RL(W0), w1: RL(W1), w2: RL(W2), wt: RL(WT) },
    leg: { hip: RL(HIP), knee: RL(KNEE), ankle: RL(ANK) },
    hd: { headS: RA_HEAD_S, eyeS: RA_EYE_S },
    defaultExpression: 'smug',
    expressions: {
      neutral: { jaw: 0, brow: [0, 0] },
      smug: { jaw: 0.02, brow: [0.06, -0.06] },
      angry: { jaw: 0.1, brow: [-0.16, 0.16] },
      hurt: { jaw: 0.24, brow: [0.12, -0.12] },
      laugh: { jaw: 0.3, brow: [0.1, -0.1] },
      stunned: { jaw: 0.22, brow: [0.2, -0.2] },
      enraged: { jaw: 0.34, brow: [-0.26, 0.26] },
      defeated: { jaw: 0.4, brow: [0.24, -0.24] },
    },
    noEyes: true,
  });
}

/**
 * The head at 1/6.5 m (the boss swaps it in over the body-rig head): head-local
 * voxels, pivot at the head pivot. The jaw and brows stay rig parts.
 */
export function raHeadHD(): { model: VoxelModel; voxelSize: number; pivot: V3 } {
  const m = new VoxelModel('ra_head_hd');
  const s = RA_HEAD_S;
  HVS = 1 / (s * HS);
  const g = new Grid(s, HEAD_BOX.map((v) => v * HS));
  g.fill(hfS(headF));
  g.emit(m, hpS(headPaint));
  HVS = VS / HS;
  return { model: m, voxelSize: 1 / s, pivot: Pv([0, 0, 0], s) };
}
/** a jaw at 1/6.5 m, jaw-pivot local */
export function raJawHD(): { model: VoxelModel; voxelSize: number; pivot: V3 } {
  const m = new VoxelModel('ra_jaw_hd');
  const s = RA_HEAD_S;
  const o = JAW_PIV;
  HVS = 1 / (s * HS);
  const g = new Grid(s, bounds([sub([0, 1.75, 1.9], o), sub([0, 1.42, 3.25], o)], 0.9).map((v) => v * HS));
  const f = hfS((x, y, z) => jawF(x + o[0], y + o[1], z + o[2]));
  const pnt = hpS((x, y, z, nx, ny, nz) => jawPaint(x + o[0], y + o[1], z + o[2], nx, ny, nz));
  g.fill(f);
  g.emit(m, pnt);
  HVS = VS / HS;
  return { model: m, voxelSize: 1 / s, pivot: Pv([0, 0, 0], s) };
}
/**
 * A modelled eye at 1/13 m, centred on the eyeball, sculpted in the left eye's
 * frame (+Z gaze); `right` mirrors it. The boss parents it to eye_l / eye_r.
 */
export function raEyeHD(right = false): { model: VoxelModel; voxelSize: number; pivot: V3 } {
  const m = new VoxelModel(right ? 'ra_eye_r_hd' : 'ra_eye_l_hd');
  const s = RA_EYE_S;
  const r = EYE_R * HS + 0.15;
  const g = new Grid(s, [-r, -r, -r, r, r, r]);
  const toE = (x: number, y: number, z: number) => eyeLocal((right ? -x : x) / HS, y / HS, z / HS);
  g.fill((x, y, z) => {
    const l = toE(x, y, z);
    return eyeF(l[0], l[1], l[2]) * HS;
  });
  g.emit(m, (x, y, z) => {
    const l = toE(x, y, z);
    return eyePaint(l[0], l[1], l[2]);
  });
  return { model: m, voxelSize: 1 / s, pivot: [0.5, 0, 0] };
}

// ============================================================================= the fire falcon
/**
 * A falcon of living flame, 2.1 m long, 4.5 m across, 1/36 m (bird kit). A sleek peregrine body
 * (a keeled breast barred in pale gold, a mantle of gold-fire scallops, a tapered rump), a dark
 * hooded head with a malar stripe, a hooked gold beak with a tomial tooth and a yellow cere, big
 * modelled eyes (black pupil, molten iris, a light catch) in gold rings; thick wings with a curved
 * leading edge, coverts in gold, secondaries and fingered primaries of fire; a fanned tail; yellow
 * scaled feet tucked under the tail with obsidian talons.
 * Bird convention: body (root), head, wing_l / wing_r (→ wtip_l / wtip_r), tail. Faces +Z.
 */
export function fireFalconRig(): RigSpec {
  const s = 36, vs = 1 / s;
  const rig = new TRig('ra_falcon', vs);
  const Pf = (m: V3) => Pv(m, s);
  const N: V3 = norm([-0.07, 1, 0]);
  const wing = buildWing({
    S: [0.17, 0.08, 0.2], E: [0.58, 0.12, 0.04], W: [1.0, 0.14, 0.16], T: [1.4, 0.13, 0.04], N, back: [0, 0, -1],
    chord: 0.72, wid: 0.19, th: 0.024, nTer: 3, nSec: 9, nPri: 10,
    prim: (i) => 0.6 + 0.4 * Math.sin(Math.min(1, (i + 1) / 9) * Math.PI * 0.5),
    fan: [0.12, 0.8], finger: 0.45, nFinger: 3,
    edgeT: [0.095, 0.068, 0.036], edgeD: [0.22, 0.16, 0.08], scap: 0.36, droop: 0.04, seed: 21,
  });
  const fp = (list: Feather[]): Paint => (x, y, z, nx, ny, nz) => {
    const f = ownFeather(list, x, y, z, vs);
    return f ? fireFeather(f, vs, nx, ny, nz, FO[0], 3) : pk(FIR.base, EMI);
  };
  // ---------------------------------------------------------------- body: keel, mantle, rump, feet
  const EYE_C: V3 = [0.083, 0.19, 0.84], ER = 0.058;
  const feet: [V3, V3, V3, V3][] = [];
  for (const sx of [1, -1])
    for (const [dx, l] of [[0.035, 0.12], [0, 0.14], [-0.035, 0.115]] as [number, number][]) {
      const a: V3 = [sx * 0.075, -0.2, -0.43], b: V3 = [sx * (0.075 + dx), -0.23, -0.43 - l];
      const c: V3 = add(b, [0, -0.035, -0.025]);
      feet.push([[sx * 0.08, -0.12, -0.28], a, b, c]);
    }
  const bodyF: Field = (x, y, z) => {
    let d = ell(x, y, z, 0, 0.0, 0.2, 0.25, 0.25, 0.4); // the keeled breast
    d = smin(d, ell(x, y, z, 0, -0.04, -0.12, 0.2, 0.19, 0.36), 0.1); // belly
    d = smin(d, ell(x, y, z, 0, 0.08, -0.04, 0.22, 0.11, 0.44), 0.1); // mantle
    d = smin(d, cone(x, y, z, 0, 0.01, -0.3, 0, 0.02, -0.58, 0.14, 0.075), 0.1); // rump
    d = smin(d, cone(x, y, z, 0, 0.06, 0.42, 0, 0.12, 0.62, 0.16, 0.13), 0.1); // neck
    for (const [h, a, b, c] of feet) {
      d = smin(d, cone(x, y, z, h[0], h[1], h[2], a[0], a[1], a[2], 0.05, 0.03), 0.04);
      d = Math.min(d, cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], 0.022, 0.016), cone(x, y, z, b[0], b[1], b[2], c[0], c[1], c[2], 0.014, 0.004));
    }
    return d;
  };
  sculpt(rig.part('body', undefined, Pf([0, 0, 0])), [-0.34, -0.36, -0.75, 0.34, 0.3, 0.72], bodyF, (x, y, z, nx, ny, nz) => {
    for (const [, a, b, c] of feet) {
      if (cone(x, y, z, b[0], b[1], b[2], c[0], c[1], c[2], 0.016, 0.004) < vs * 0.7) return pk(toneN(HORN, nx, ny, nz));
      if (cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], 0.024, 0.018) < vs * 0.7 || (y < -0.15 && z < -0.25)) return pk(frac(z / (vs * 2)) < 0.4 ? CERE.sh : toneN(CERE, nx, ny, nz));
    }
    // a pale gold barred breast below, a mantle of gold-fire scallops above
    const a = Math.atan2(x, y + 0.02) * 0.24;
    if (ny < 0.15 && z > -0.3) {
      const k = scallop(a, z, vs, 4, 3, true);
      const c = toneN(FACE, nx, ny, nz);
      return pk(k === 1 ? dnR(FACE, c) : k === 3 ? HOOD.lt : k === 2 ? upR(FACE, c) : c, VF.SOFTAO);
    }
    const k = scallop(a, z, vs, 4, 4);
    const R = z > 0.3 ? HOOD : FGO;
    const c = toneN(R, nx, ny, nz);
    return pk(k === 1 ? (R === FGO ? FIR.dk : dnR(R, c)) : k === 2 ? upR(R, c) : c, R === FGO ? MET : VF.SOLID);
  }, s);
  // ---------------------------------------------------------------- head: hood, malar, beak, cere, eyes
  const beak = loft([[0, 0.195, 0.9], [0, 0.205, 0.96], [0, 0.185, 1.01], [0, 0.15, 1.04], [0, 0.108, 1.035], [0, 0.078, 1.01]], (t) => 0.046 - 0.04 * Math.pow(t, 0.9), (t) => 0.046 - 0.038 * Math.pow(t, 0.8), { ref: [1, 0, 0], n: 2.2, wedge: 0.3, N: 30 });
  const lowJ = loft([[0, 0.142, 0.9], [0, 0.132, 0.96], [0, 0.122, 1.0]], (t) => 0.04 - 0.028 * t, (t) => 0.016 - 0.008 * t, { ref: [1, 0, 0], n: 2.2, N: 16 });
  const eyeAt = (x: number, y: number, z: number): V3 => sub([Math.abs(x), y, z], EYE_C);
  const skull: Field = (x, y, z) => {
    let d = smax(ell(x, y, z, 0, 0.19, 0.74, 0.135, 0.13, 0.165), y - 0.3, 0.04);
    d = smin(d, ell(x, y, z, 0, 0.2, 0.84, 0.095, 0.085, 0.1), 0.05); // forehead
    for (const sx of [1, -1]) {
      d = smin(d, ell(x, y, z, sx * 0.07, 0.13, 0.8, 0.07, 0.08, 0.09), 0.05); // cheeks
      d = smin(d, cone(x, y, z, sx * 0.11, 0.245, 0.78, sx * 0.055, 0.236, 0.88, 0.028, 0.02), 0.03); // brow shelf
    }
    return smin(d, cone(x, y, z, 0, 0.08, 0.6, 0, 0.13, 0.76, 0.13, 0.11), 0.05);
  };
  const cere: Field = (x, y, z) => ell(x, y, z, 0, 0.2, 0.9, 0.05, 0.038, 0.034);
  const headF: Field = (x, y, z) => {
    let d = Math.min(skull(x, y, z), smin(beak.f(x, y, z), cere(x, y, z), 0.01), lowJ.f(x, y, z));
    for (const sx of [1, -1]) {
      d = Math.min(d, cone(x, y, z, sx * 0.016, 0.152, 1.015, sx * 0.012, 0.128, 1.022, 0.01, 0.004)); // tomial tooth
      d = smax(d, -ell(x, y, z, sx * EYE_C[0], EYE_C[1], EYE_C[2], ER * 1.05, ER * 1.05, ER * 1.05), 0.01);
      d = smax(d, -ell(x, y, z, sx * 0.022, 0.205, 0.925, 0.01, 0.01, 0.012), 0.004); // nostril
    }
    // the eyeballs and their gold rings
    const q = eyeAt(x, y, z);
    d = Math.min(d, Math.hypot(q[0], q[1], q[2]) - ER, Math.hypot(Math.hypot(q[1], q[2] - 0.004) - ER * 1.12, q[0] - 0.012) - 0.011);
    return d;
  };
  sculpt(rig.part('head', 'body', Pf([0, 0.1, 0.6])), [-0.2, -0.02, 0.55, 0.2, 0.34, 1.08], headF, (x, y, z, nx, ny, nz) => {
    const q = eyeAt(x, y, z);
    const r = Math.hypot(q[0], q[1], q[2]);
    if (r < ER + vs * 0.6) {
      // the eye: looking out to the side and forward; black pupil, molten iris, a light catch
      const g = norm(q), ax = norm([1, 0.02, 0.45]);
      const c = dot(g, ax);
      if (c > 0.6 && g[1] > 0.32 && g[2] > 0.1) return pk(EYE.glint, VF.GLOW);
      if (c > 0.9) return pk(EYE.pupil);
      if (c > 0.6) return pk(c > 0.78 ? EYE.iris0 : EYE.iris2, VF.GLOW);
      return pk(EYE.back);
    }
    if (Math.hypot(Math.hypot(q[1], q[2] - 0.004) - ER * 1.12, q[0] - 0.012) < 0.011 + vs * 0.7) return eg(0, nx, ny, nz, 0.1);
    if (cone(x, y, z, 0.016 * Math.sign(x), 0.152, 1.015, 0.012 * Math.sign(x), 0.128, 1.022, 0.01, 0.004) < vs * 0.6) return pk(toneN(HORN, nx, ny, nz));
    if (cere(x, y, z) < vs * 0.6 && z < 0.93) return pk(Math.abs(x) > 0.012 && Math.abs(x) < 0.034 && Math.abs(y - 0.205) < 0.012 ? CERE.dk : toneN(CERE, nx, ny, nz));
    if (beak.f(x, y, z) < vs * 0.6 && z > 0.9) {
      const [t] = beak.at(x, y, z);
      return t > 0.62 ? pk(toneN(HORN, nx, ny, nz)) : pk(toneN(BEAKR, nx, ny, nz), MET);
    }
    if (lowJ.f(x, y, z) < vs * 0.6 && z > 0.9) return pk(z > 0.98 ? HORN.base : toneN(BEAKR, nx, ny, nz), MET);
    // the hood over crown, nape and malar; pale gold cheeks and throat
    const ax = Math.abs(x);
    const t = clamp01(((y - 0.17) * -0.1 + (z - 0.85) * -0.03) / (0.01 + 0.0009));
    const mal = ax > 0.03 && Math.hypot(y - (0.17 - 0.1 * t), z - (0.85 - 0.03 * t)) < 0.036 - 0.01 * t;
    const hood = y > 0.215 || z < 0.72 || mal;
    const R = hood ? HOOD : FACE;
    const k = scallop(ax > 0.06 ? y : x, z, vs, 3, 3);
    const c = toneN(R, nx, ny, nz, 0.04);
    return pk(k === 1 ? dnR(R, c) : c);
  }, s);
  // ---------------------------------------------------------------- wings and tail
  const segPart = (name: string, parent: string, piv: V3, list: Feather[], inner: boolean) => {
    const ff = feathersF(list), ef = wing.edge.f;
    const box = bounds([piv], 0.2);
    for (const f of list) growBox(box, f.box);
    growBox(box, bounds(inner ? wing.le.slice(0, 3) : wing.le.slice(2), 0.2));
    const W = wing.le[2];
    const mine = (x: number) => (inner ? x <= W[0] : x > W[0]);
    sculpt(rig.part(name, parent, Pf(piv)), box, (x, y, z) => Math.min(ff(x, y, z), mine(x) ? ef(x, y, z) : 1e9), (x, y, z, nx, ny, nz) => {
      const de = mine(x) ? ef(x, y, z) : 1e9;
      const f = ownFeather(list, x, y, z, vs);
      if (f && !(de < -vs * 0.5)) return fireFeather(f, vs, nx, ny, nz, FO[0], 3);
      const [t, , v] = wing.edge.at(x, y, z);
      if (v < -0.03) return eg(frac((t * 1.5) / (vs * 3)) < 0.3 ? 1 : 0, nx, ny, nz);
      const k = scallop(t * 1.5, -v, vs, 3, 3);
      const c = toneN(FGO, nx, ny, nz);
      return pk(k === 1 ? FIR.dk : k === 2 ? upR(FGO, c) : c, k === 1 ? EMI : MET);
    }, s);
  };
  segPart('wing_l', 'body', [0.17, 0.08, 0.2], wingSeg(wing, [0, 1]), true);
  segPart('wtip_l', 'wing_l', [1.0, 0.14, 0.16], wingSeg(wing, [2]), false);
  const tf: Feather[] = [];
  for (let i = 0; i < 12; i++) {
    const a = ((i - 5.5) / 5.5) * 0.3;
    tf.push(feather([Math.sin(a) * 0.06, 0.02, -0.5], norm([Math.sin(a), -0.03, -Math.cos(a)]), [0, 1, 0], 0.7 - Math.abs(a) * 0.3, 0.13, 0.022, K.TAIL, 730 + i, { curl: 0.02, pri: -Math.abs(i - 5.5) * 0.01 }));
  }
  for (let i = 0; i < 5; i++) tf.push(feather([(i - 2) * 0.035, 0.05, -0.47], norm([(i - 2) * 0.12, -0.05, -1]), [0, 1, 0], 0.28, 0.1, 0.02, K.GC, 750 + i, { pri: 1 }));
  const tbox = bounds([[0, 0.02, -0.5]], 0.1);
  for (const f of tf) growBox(tbox, f.box);
  sculpt(rig.part('tail', 'body', Pf([0, 0.02, -0.5])), tbox, feathersF(tf), fp(tf), s);
  rig.socket('beak', 'head', Pf([0, 0.08, 1.02]));
  rig.mirrorLR();
  return rig.build({ kind: 'ra_falcon', height: 0.75, radius: 0.7, length: 2.1, wingspan: 4.5 });
}

// ============================================================================= sunfire meteor and the obsidian spire it cools into
/** a molten meteor ~2.6 m across: dark crust, white-hot cracks (1/8 m, centred) */
export function sunMeteorModel(seed = 0): { model: VoxelModel; voxelSize: number } {
  const s = 8;
  const R = (k: number) => h3(seed, k, 5, 73);
  const r0 = 1.25 + R(1) * 0.25;
  const f: Field = (x, y, z) => {
    let d = Math.hypot(x, y * 1.08, z) - r0;
    d += (vn(x * 1.4 + seed, y * 1.4, z * 1.4, 81) - 0.5) * 0.7 + (vn(x * 3.1, y * 3.1, z * 3.1, 82) - 0.5) * 0.22;
    // a leading face flattened by the fall
    d = smax(d, y - r0 * 0.75, 0.4);
    return d;
  };
  const m = new VoxelModel('ra_meteor');
  const g = new Grid(s, [-2.2, -2.2, -2.2, 2.2, 2.2, 2.2]);
  g.fill(f);
  g.emit(m, (x, y, z, _nx, ny) => {
    const ck = Math.abs(vn(x * 1.7 + 3, y * 1.7, z * 1.7, 83) - 0.5);
    if (ck < 0.05) return ck < 0.02 ? pk(MOLTEN.white, VF.GLOW) : pk(MOLTEN.yellow, VF.GLOW);
    if (ck < 0.08) return pk(PLASMA[4], VF.EMISSIVE);
    return pk(ny > 0.4 ? STONE.hi : ny > -0.3 ? STONE.base : STONE.shade);
  });
  return { model: m, voxelSize: 1 / s };
}
/** a jagged obsidian spire (cover in the eclipse): ~5 m tall, molten veins cooling in it; origin = ground under it */
export function obsidianSpireModel(seed = 0): { model: VoxelModel; voxelSize: number } {
  const s = 8;
  const R = (k: number) => h3(seed, k, 9, 37);
  const H = 4.6 + R(1) * 1.4;
  const blades: { a: number; lean: number; h: number; w: number }[] = [];
  for (let i = 0; i < 4; i++) blades.push({ a: R(10 + i) * 6.28, lean: 0.08 + R(20 + i) * 0.22, h: H * (0.55 + R(30 + i) * 0.45), w: 0.55 + R(40 + i) * 0.35 });
  const f: Field = (x, y, z) => {
    // a cluster of faceted shards round a main spire, splayed by the impact
    let d = 9;
    const main = Math.max(Math.abs(x * 0.9 + z * 0.3) + Math.abs(z * 0.9 - x * 0.3) - (1.25 * (1 - y / H) + 0.08), -y - 0.4, y - H);
    d = Math.min(d, main);
    for (const b of blades) {
      const ax = Math.cos(b.a), az = Math.sin(b.a);
      const px = x - ax * (0.6 + y * b.lean), pz = z - az * (0.6 + y * b.lean);
      const sh = Math.max(Math.abs(px * ax + pz * az) * 1.1 + Math.abs(-px * az + pz * ax) - (b.w * (1 - y / b.h) + 0.05), -y - 0.4, y - b.h);
      d = Math.min(d, sh);
    }
    // the splash crater lip of cooled rock
    d = Math.min(d, Math.max(Math.abs(Math.hypot(x, z) - 1.9) - 0.6 + y * 1.3, -y - 0.4, y - 0.5));
    return d + (vn(x * 2, y * 2, z * 2, 61 + seed) - 0.5) * 0.12;
  };
  const m = new VoxelModel('ra_spire');
  const g = new Grid(s, [-3.0, -0.4, -3.0, 3.0, H + 0.2, 3.0]);
  g.fill(f);
  g.emit(m, (x, y, z, nx, ny, nz) => {
    const ck = Math.abs(vn(x * 1.3, y * 0.9, z * 1.3, 64 + seed) - 0.5);
    if (ck < 0.035 && y < H * 0.7) return pk(ck < 0.015 ? MOLTEN.yellow : PLASMA[4], VF.EMISSIVE);
    // glassy facets: a bright edge where the facet faces the sky
    const facet = Math.abs(nx) + Math.abs(nz);
    if (ny > 0.5) return pk(OBSIDIAN.hi);
    return pk(facet > 1.15 ? OBSIDIAN.base : ny < -0.2 ? OBSIDIAN.deep : OBSIDIAN.shade);
  });
  return { model: m, voxelSize: 1 / s };
}
/** the eclipse moon: a cratered basalt disc slid across the sun disc (1/5 m, centred, faces +Z) */
export function eclipseMoonModel(): { model: VoxelModel; voxelSize: number } {
  const R = DISC_R + 0.6;
  const craters: [number, number, number][] = [];
  for (let i = 0; i < 14; i++) craters.push([(h3(i, 1, 2, 51) - 0.5) * R * 1.6, (h3(i, 3, 4, 51) - 0.5) * R * 1.6, 0.35 + h3(i, 5, 6, 51) * 0.9]);
  const f: Field = (x, y, z) => {
    let d = ell(x, y, z, 0, 0, 0, R, R, 1.2);
    for (const [cx, cy, cr] of craters) {
      const cd = Math.hypot(x - cx, y - cy);
      if (cd < cr * 1.3 && z > 0) d += 0.18 * (1 - sstep(0, cr, cd)) - 0.08 * Math.exp(-(((cd - cr) / 0.2) ** 2));
    }
    return d + (vn(x * 0.9, y * 0.9, z * 0.9, 52) - 0.5) * 0.18;
  };
  const m = new VoxelModel('ra_moon');
  const g = new Grid(S, [-R - 0.5, -R - 0.5, -1.5, R + 0.5, R + 0.5, 1.5]);
  g.fill(f);
  g.emit(m, (x, y, _z, _nx, ny) => {
    for (const [cx, cy, cr] of craters) if (Math.hypot(x - cx, y - cy) < cr * 0.75) return pk(MOON.deep);
    const n = vn(x * 0.5, y * 0.5, 0.5, 53);
    return pk(ny > 0.6 ? MOON.hi : n > 0.62 ? MOON.base : n < 0.38 ? MOON.deep : MOON.shade);
  });
  return { model: m, voxelSize: VS };
}
