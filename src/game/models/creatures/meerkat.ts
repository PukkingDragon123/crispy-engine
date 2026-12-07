// Meerkats (Suricata suricatta) for the meerkat colony: lean upright sentinels
// with tan fur, dark transverse back bands, a pale belly, dark eye patches
// around big glossy modelled eyes, small dark crescent ears and a black-tipped
// tail that props them up like a tripod. Everything is an organic implicit
// sculpt (smooth unions), every moving piece is its own rig part.
//
// The four Beatles of the burrow ("Sgt. Peppercorn's Lonely Burrows Club Band")
// wear marching-band jackets in lime, sky blue, scarlet and pink with gold
// frogging, fringed gold epaulettes, contrast collars and cuffs, mop-top
// fringes and moustaches, and each carries a tiny instrument. A loving homage:
// no logos, no likenesses — just meerkats.
//
// RIG (faces +Z, LEFT = +X, origin on the ground between the feet; body 1/200 m, head 1/340, eyes 1/500):
//   hips (root) → chest → neck → head → jaw, ear_l/ear_r, eye_l/eye_r
//   chest → arm_l → paw_l, arm_r → paw_r (+ `instrument` on chest for the band)
//   hips → thigh_l → shin_l → foot_l (and _r); hips → tail1 → tail2 → tail3
// Rest pose = the natural sentinel stance (upright, forepaws in front of the
// belly, tail on the ground behind). meta.playPose holds the arm/paw rotations
// that put the band's paws on their instruments.
import { VoxelModel, VF, V3, RigSpec, ell, line, mixc, h01, rotXYZ, invXYZ, add3, sub3, scl3, dot3, cross3, norm3, lerp3, sstep, memoBy } from './ckit';
import { R5 } from '../enemies/critterKit';
import { ellF, capF, smin, smax, tone, tex, faceUV, locks, weave, frac, sub, dot, nrm, add } from '../enemies/sdf';
import { CB, cutF, plane, smU, furC, eyePart, chain } from './faunaKit';

export type BeatleId = 'lime' | 'sky' | 'scarlet' | 'pink';
export type InstrumentKind = 'acoustic' | 'bass' | 'electric' | 'drum';

export interface BeatleInfo {
  id: BeatleId;
  name: string;
  jacket: number;
  trim: number;
  hair: number;
  stache: 'walrus' | 'neat' | 'handlebar' | 'droop';
  instrument: InstrumentKind;
}
export const BAND_NAME = "Sgt. Peppercorn's Lonely Burrows Club Band";
export const BEATLES: Record<BeatleId, BeatleInfo> = {
  lime: { id: 'lime', name: 'Meer Lennon', jacket: 0x9ccb3c, trim: 0xe0563f, hair: 0x5a3a20, stache: 'walrus', instrument: 'acoustic' },
  sky: { id: 'sky', name: 'Paul McBurrowny', jacket: 0x58a6e0, trim: 0xf2a636, hair: 0x4a2f1e, stache: 'neat', instrument: 'bass' },
  scarlet: { id: 'scarlet', name: 'George Harrisand', jacket: 0xe24c36, trim: 0x2a2630, hair: 0x6a4222, stache: 'handlebar', instrument: 'electric' },
  pink: { id: 'pink', name: 'Ringo Starrkat', jacket: 0xe45aa8, trim: 0xf4c63a, hair: 0x3e2a1c, stache: 'droop', instrument: 'drum' },
};
export const BEATLE_IDS: BeatleId[] = ['lime', 'sky', 'scarlet', 'pink'];

// ------------------------------------------------------------------ grid
const VS = 1 / 200;
/** design metres -> final metres (≈ 0.40 m standing) */
export const MEERKAT_K = 1.08;
const UNIT = MEERKAT_K / VS; // voxel units per design metre
const U = (m: number) => m * UNIT;
const P = (x: number, y: number, z: number): V3 => [x * UNIT, y * UNIT, z * UNIT];
const Pv = (v: V3): V3 => [v[0] * UNIT, v[1] * UNIT, v[2] * UNIT];
/** voxel index -> design metres at the cell centre */
const D = (i: number) => (i + 0.5) / UNIT;
const mirX = (v: V3): V3 => [-v[0], v[1], v[2]];

// ------------------------------------------------------------------ coats
interface Coat {
  tan: number;
  tanL: number;
  tanD: number;
  band: number;
  pale: number;
  paleD: number;
  crown: number;
  patch: number;
  ear: number;
  earIn: number;
  skin: number;
  claw: number;
  nose: number;
  tip: number;
}
const COATS: Coat[] = [
  // 0: classic warm tan
  { tan: 0xc99b62, tanL: 0xdab27b, tanD: 0xa67c4b, band: 0x684a2e, pale: 0xe2c595, paleD: 0xcdab7a, crown: 0xab7f4e, patch: 0x2a1b12, ear: 0x2c1f17, earIn: 0x4e3828, skin: 0x6c5242, claw: 0x231912, nose: 0x1b130f, tip: 0x1d1511 },
  // 1: cooler grey-fawn
  { tan: 0xbe9a6e, tanL: 0xd2b38c, tanD: 0x9a7a54, band: 0x5b4431, pale: 0xdcc6a0, paleD: 0xc4ab84, crown: 0xa07e58, patch: 0x281c14, ear: 0x2a1f18, earIn: 0x4a382a, skin: 0x665040, claw: 0x221a14, nose: 0x1a130f, tip: 0x1b1511 },
  // 2: rich russet (Mama Mim, the trader)
  { tan: 0xc6915a, tanL: 0xd9aa72, tanD: 0xa27144, band: 0x613f28, pale: 0xe6c592, paleD: 0xd0a874, crown: 0xa2703f, patch: 0x281910, ear: 0x2b1d14, earIn: 0x503626, skin: 0x6e5040, claw: 0x221810, nose: 0x1a120e, tip: 0x1c140f },
];

// ------------------------------------------------------------------ skeleton (design metres)
const J = {
  hips: [0, 0.125, -0.006] as V3,
  chest: [0, 0.192, -0.002] as V3,
  neck: [0, 0.287, 0.006] as V3,
  head: [0, 0.32, 0.012] as V3,
  jaw: [0, 0.3262, 0.033] as V3,
  ear: [0.0245, 0.3455, 0.004] as V3,
  eye: [0.0168, 0.3475, 0.0295] as V3,
  shoulder: [0.029, 0.263, 0.012] as V3,
  elbow: [0.033, 0.226, 0.024] as V3,
  wrist: [0.026, 0.207, 0.046] as V3,
  grip: [0.0255, 0.1985, 0.0505] as V3,
  hip: [0.024, 0.108, -0.01] as V3,
  knee: [0.03, 0.062, 0.014] as V3,
  ankle: [0.027, 0.018, -0.012] as V3,
  toe: [0.027, 0.0045, 0.042] as V3,
  tail1: [0, 0.098, -0.04] as V3,
  tail2: [0, 0.052, -0.078] as V3,
  tail3: [0, 0.016, -0.118] as V3,
  tailMid: [0, 0.0095, -0.163] as V3,
  tailTip: [0, 0.0125, -0.205] as V3,
};
const EYE_R = 0.0122;
/** cute head: the whole head is sculpted 17% larger about the head joint */
const HS = 1.17;
const HJ = J.head;
const CUT_HC = 0.192; // hips | chest
const CUT_CN = 0.287; // chest | neck
const MOUTH_Y = 0.326; // jaw seam

/** play poses: arm/paw rotations that land the paws on each instrument */
const PLAY: Record<InstrumentKind, { arm_l: V3; arm_r: V3; paw_l: V3; paw_r: V3 }> = {
  acoustic: { arm_r: [-0.52, 0, 0.34], paw_r: [0.25, 0, 0], arm_l: [-1.02, 0, 0.3], paw_l: [0.5, 0, -0.2] },
  electric: { arm_r: [-0.52, 0, 0.34], paw_r: [0.25, 0, 0], arm_l: [-1.02, 0, 0.3], paw_l: [0.5, 0, -0.2] },
  bass: { arm_l: [-0.52, 0, -0.34], paw_l: [0.25, 0, 0], arm_r: [-1.02, 0, -0.3], paw_r: [0.5, 0, 0.2] },
  drum: { arm_l: [-0.62, 0, -0.1], paw_l: [0.55, 0, 0], arm_r: [-0.62, 0, 0.1], paw_r: [0.55, 0, 0] },
};

/** paw grip (design metres, rest frame) after posing arm + paw (forward kinematics) */
function gripAt(side: 1 | -1, arm: V3, paw: V3): V3 {
  const s = (v: V3) => (side > 0 ? v : mirX(v));
  const SH = s(J.shoulder), WR = s(J.wrist), G = s(J.grip);
  const wr = add3(SH, rotXYZ(sub3(WR, SH), arm));
  return add3(wr, rotXYZ(rotXYZ(sub3(G, WR), paw), arm));
}

// ------------------------------------------------------------------ the sculpt (SDF, critter kit)
/** a coat as ramps: tan back, pale front, the dark back bands, the eye patch, ears, skin */
const coatRamps = (c: Coat) => ({
  tan: R5(mixc(c.tanL, 0xffffff, 0.18), c.tanL, c.tan, c.tanD, mixc(c.tanD, c.band, 0.6)),
  pale: R5(mixc(c.pale, 0xffffff, 0.35), mixc(c.pale, 0xffffff, 0.15), c.pale, c.paleD, mixc(c.paleD, c.tanD, 0.6)),
  band: R5(mixc(c.band, c.tan, 0.5), mixc(c.band, c.tan, 0.25), c.band, mixc(c.band, 0x000000, 0.25), mixc(c.band, 0x000000, 0.5)),
  patch: R5(mixc(c.patch, c.tanD, 0.5), mixc(c.patch, c.tanD, 0.3), c.patch, mixc(c.patch, 0x000000, 0.3), 0x0a0605),
  skin: R5(mixc(c.skin, 0xffffff, 0.2), mixc(c.skin, 0xffffff, 0.1), c.skin, mixc(c.skin, 0x000000, 0.25), mixc(c.skin, 0x000000, 0.5)),
  crown: R5(c.tanL, c.tan, c.crown, mixc(c.crown, 0x000000, 0.2), mixc(c.crown, 0x000000, 0.4)),
});
const ramp = (c: number) => R5(mixc(c, 0xffffff, 0.3), mixc(c, 0xffffff, 0.14), c, mixc(c, 0x140810, 0.26), mixc(c, 0x140810, 0.5));
const GOLD = R5(0xfff0a0, 0xffde7a, 0xe8b440, 0xc08a26, 0x8a5e14);
const MIRIS = { lt: 0x7a4a26, base: 0x4c2c16, dk: 0x1e120a, pupil: 0x060404 };

export interface MeerkatOpts {
  /** coat variant: 0 classic, 1 grey-fawn, 2 russet (trader) */
  variant?: number;
  beatle?: BeatleId;
}

function buildMeerkat(o: MeerkatOpts): RigSpec {
  const variant = o.variant ?? 0;
  const B = o.beatle ? BEATLES[o.beatle] : null;
  const cs = COATS[variant % COATS.length];
  const R = coatRamps(cs);
  const cb = new CB(B ? `meerkat_beatle_${B.id}` : `meerkat_${variant}`, VS);
  const K = MEERKAT_K;
  // design metres <-> rig metres (the head is sculpted HS larger about the head joint)
  const W = (p: V3): V3 => [p[0] * K, p[1] * K, p[2] * K];
  const WHd = (p: V3): V3 => W([HJ[0] + (p[0] - HJ[0]) * HS, HJ[1] + (p[1] - HJ[1]) * HS, HJ[2] + (p[2] - HJ[2]) * HS]);
  const Dd = (x: number, y: number, z: number): V3 => [x / K, y / K, z / K];
  const DH = (x: number, y: number, z: number): V3 => [HJ[0] + (x / K - HJ[0]) / HS, HJ[1] + (y / K - HJ[1]) / HS, HJ[2] + (z / K - HJ[2]) / HS];
  const HVS = VS / 1.7, EVS = VS / 2.5;
  const mr = (r: number) => Math.max(r, (0.62 * VS) / K);
  const metal = (c: number) => c === GOLD.hi || c === GOLD.lt || c === GOLD.base || c === GOLD.sh || c === GOLD.dk || c === cs.nose || c === 0xdadde4;
  const flags = (c: number) => (metal(c) ? VF.SOLID | VF.METAL : VF.SOLID);

  // ================================================================ torso (one sculpt, split at the joints)
  const tPr = [
    ellF([0, 0.15, 0.002], [0.041, 0.05, 0.038]), ellF([0, 0.113, -0.012], [0.043, 0.034, 0.037]),
    ellF([0.026, 0.099, -0.008], [0.023, 0.032, 0.029]), ellF([-0.026, 0.099, -0.008], [0.023, 0.032, 0.029]),
    ellF([0, 0.232, 0.002], [0.036, 0.055, 0.033]), ellF([0.022, 0.262, 0.002], [0.019, 0.02, 0.024]), ellF([-0.022, 0.262, 0.002], [0.019, 0.02, 0.024]),
    ellF([0, 0.276, 0.005], [0.026, 0.02, 0.025]), capF([0, 0.278, 0.004], [0, 0.33, 0.013], 0.0245, 0.0205),
  ];
  const torsoD = (p: V3) => smU(0.012, ...tPr.map((f) => f(...p)));
  // the Beatle's jacket: a cloth shell over the chest and upper hips, a standing collar, epaulettes, frogging
  const jacketOn = (p: V3) => !!B && p[1] >= 0.168 && p[1] < 0.286;
  const frontZ = (y: number) => { let z = 0.08; while (z > -0.02 && torsoD([0, y, z]) > 0) z -= 0.0005; return z; };
  const FROGS = [0.209, 0.223, 0.237, 0.251].map((fy) => ({ fy, z: frontZ(fy) }));
  const collar = (p: V3) => Math.max(Math.abs(Math.hypot(p[0], p[2] - 0.0055) - 0.0262) - 0.0032, Math.abs(p[1] - 0.2825) - 0.0085);
  const epaul = [1, -1].map((s) => ellF([s * 0.03, 0.2735, 0.003], [0.0145, 0.0052, 0.0165]));
  const fringe = [1, -1].flatMap((s) => [-0.012, -0.006, 0, 0.006, 0.012].map((z) => capF([s * 0.043, 0.272, 0.003 + z], [s * 0.046, 0.262, 0.003 + z], mr(0.0018), mr(0.0016))));
  const frogs = FROGS.flatMap(({ fy, z }) => [capF([-0.019, fy, z - 0.004], [0.019, fy, z - 0.004], mr(0.0022), mr(0.0022)), ellF([0, fy, z + 0.0015], [0.0035, 0.0035, 0.003])]);
  const dressD = (p: V3, t: number) => {
    if (!B) return 1;
    let f = jacketOn(p) ? t - 0.006 : 1;
    if (p[1] > 0.26) f = Math.min(f, collar(p), ...epaul.map((e) => e(...p)), ...fringe.map((e) => e(...p)));
    if (p[1] > 0.2 && p[1] < 0.26) f = Math.min(f, ...frogs.map((e) => e(...p)));
    return f;
  };
  const front = (p: V3) => Math.cos(Math.atan2(p[0], p[2] - (p[1] > 0.2 ? 0.003 : 0)));
  const coat = (p: V3, x: number, y: number, z: number, n: V3, vs: number) => {
    const fr = front(p), Y = p[1];
    // the pale front: a wavy edge (structured, never per voxel)
    const wob = Math.sin(Y * 260 + p[0] * 120) * 0.08;
    if (Y > 0.104 && Y < 0.292) {
      const narrow = Y < 0.13 ? (0.13 - Y) * 9 : 0;
      if (fr + wob > 0.6 + narrow) return furC(R.pale, x, y, z, n, vs, 3, 6, 0.1);
      if (fr + wob > 0.45 + narrow) return furC(R.pale, x, y, z, n, vs, 3, 6, -0.35);
    }
    // dark transverse bands across the back
    if (fr < -0.18 && Y > 0.112 && Y < 0.254) {
      const w = Math.sin(p[0] * 150 + variant) * 0.0022 + Math.sin(p[0] * 61) * 0.0016;
      const ph = frac((Y + w) / 0.0178);
      const fade = sstep(-0.18, -0.55, fr) * (1 - sstep(0.238, 0.254, Y));
      if (ph < 0.46 * fade) return furC(R.band, x, y, z, n, vs, 3, 6);
    }
    if (fr < -0.8 && Y > 0.244) return furC(R.tan, x, y, z, n, vs, 3, 6, -0.45);
    return furC(R.tan, x, y, z, n, vs, 3, 6);
  };
  const jacketR = B ? ramp(B.jacket) : R.tan, trimR = B ? ramp(B.trim) : R.tan, hairR = B ? ramp(B.hair) : R.tan;
  const dressPaint = (p: V3, x: number, y: number, z: number, n: V3): number | null => {
    if (!B) return null;
    if (p[1] > 0.26) {
      if (fringe.some((e) => e(...p) < 0.001) || epaul.some((e) => e(...p) < 0.001)) return frac(p[2] * 400) < 0.5 ? GOLD.lt : tone(GOLD, n, 0.1);
      if (collar(p) < 0.0012) return p[1] > 0.2885 ? tone(GOLD, n, 0.2) : tex(trimR, tone(trimR, n, 0.1), weave(...faceUV(x, y, z, n), VS));
    }
    if (p[1] > 0.2 && p[1] < 0.26) for (const fg of frogs) if (fg(...p) < 0.0008) return tone(GOLD, n, 0.15);
    if (!jacketOn(p)) return null;
    if (p[1] < 0.1735) return p[1] < 0.1705 ? tone(trimR, n, 0.1) : GOLD.base; // the hem band and its piping
    if (front(p) > 0.9 && Math.abs(p[0]) < 0.0026) return jacketR.dk; // the closure
    return tex(jacketR, tone(jacketR, n, 0.05), weave(...faceUV(x, y, z, n), VS, 3, 4));
  };
  const bodyW = (x: number, y: number, z: number) => { const p = Dd(x, y, z), t = torsoD(p); return Math.min(t, dressD(p, t)) * K; };
  const bodyPaint = (x: number, y: number, z: number, n: V3, d: number) => {
    if (d < -VS * 2.5) return R.tan.base;
    const p = Dd(x, y, z);
    if (B && (dressD(p, torsoD(p)) < 0.001 && torsoD(p) > -0.002)) { const c = dressPaint(p, x, y, z, n); if (c !== null) return c; }
    return coat(p, x, y, z, n, VS);
  };
  const tBox: [V3, V3] = [W([-0.07, 0.05, -0.06]), W([0.07, 0.345, 0.07])];
  cb.p('hips', undefined, W(J.hips));
  cb.rast('hips', tBox, (x, y, z) => Math.max(bodyW(x, y, z), y - CUT_HC * K), bodyPaint, flags);
  cb.p('chest', 'hips', W(J.chest));
  cb.rast('chest', tBox, (x, y, z) => cutF(Math.max(bodyW(x, y, z), y - CUT_CN * K), CUT_HC * K - y, 0.012 * K, VS * 1.6), bodyPaint, flags);
  cb.p('neck', 'chest', W(J.neck));
  cb.rast('neck', tBox, (x, y, z) => cutF(Math.max(bodyW(x, y, z), y - 0.335 * K), CUT_CN * K - y, 0.01 * K, VS * 1.6), bodyPaint, flags);

  // ================================================================ head + jaw (one sculpt, split along the mouth)
  const hPr = [
    ellF([0, 0.343, 0.012], [0.026, 0.0235, 0.026]), ellF([0.0125, 0.336, 0.028], [0.0155, 0.014, 0.017]), ellF([-0.0125, 0.336, 0.028], [0.0155, 0.014, 0.017]),
    capF([0, 0.3375, 0.03], [0, 0.3315, 0.071], 0.0148, 0.0058), ellF([0, 0.352, 0.026], [0.016, 0.008, 0.012]),
    capF([0, 0.3238, 0.033], [0, 0.3248, 0.064], 0.0076, 0.0046), capF([0, 0.318, 0.0], [0, 0.326, 0.018], 0.018, 0.017),
  ];
  const nose = ellF([0, 0.332, 0.0745], [0.0064, 0.005, 0.0044]);
  const eyeC = (s: number): V3 => [s * J.eye[0], J.eye[1], J.eye[2]];
  const eyeFw = (s: number): V3 => nrm([s * 0.34, 0.06, 1]);
  const earE = [1, -1].map((s) => ellF([s * 0.0283, 0.346, 0.003], [0.0049, 0.0097, 0.009], [0, -0.35 * s, 0.12 * s]));
  const earCup = [1, -1].map((s) => ellF([s * 0.0305, 0.346, 0.0062], [0.0024, 0.006, 0.0048], [0, -0.35 * s, 0.12 * s]));
  // the Beatle's mop-top (a shell over the crown, the fringe cut straight above the eyes) and moustache
  const hairZone = (p: V3) => {
    const ax = Math.abs(p[0]);
    if (p[2] > 0.016) return p[1] > 0.3595 - (ax < 0.0055 ? 0.0024 : 0);
    if (p[2] > -0.004) return p[1] > 0.3568;
    return p[1] > 0.3568 - (-0.004 - p[2]) * 1.6;
  };
  const headBase = (p: V3) => smin(smU(0.0082, ...hPr.map((f) => f(...p))), nose(...p), 0.002);
  const stachePts: Record<BeatleInfo['stache'], V3[][]> = {
    walrus: [[[0, 0.3285, 0.068], [0.008, 0.3275, 0.064], [0.0145, 0.322, 0.058], [0.016, 0.316, 0.055]]],
    neat: [[[0, 0.329, 0.068], [0.008, 0.3285, 0.064], [0.0125, 0.328, 0.059]]],
    handlebar: [[[0, 0.329, 0.068], [0.008, 0.328, 0.064], [0.016, 0.329, 0.058], [0.02, 0.334, 0.056]]],
    droop: [[[0, 0.329, 0.068], [0.008, 0.3275, 0.064], [0.013, 0.322, 0.06], [0.0135, 0.313, 0.058]]],
  };
  const stache = B ? stachePts[B.stache].flatMap((pts) => [1, -1].map((s) => chain(pts.map((q) => [q[0] * s, q[1], q[2]] as V3), (t) => mr(B.stache === 'walrus' ? 0.0036 - t * 0.0012 : 0.0026 - t * 0.0011)))) : [];
  const hairD = (p: V3, h: number) => {
    if (!B) return 1;
    let f = hairZone(p) ? h - (p[1] > 0.364 && p[2] < 0.03 ? 0.0065 : 0.0045) : 1;
    for (const st of stache) f = Math.min(f, st(...p)[0]);
    return f;
  };
  const headD = (p: V3) => {
    let f = headBase(p);
    f = smin(f, Math.min(...earE.map((e) => e(...p))), 0.003);
    for (const c of earCup) f = smax(f, -c(...p), 0.001);
    for (const s of [1, -1]) {
      const q = sub(p, eyeC(s)), fw = eyeFw(s);
      f = smax(f, -(Math.hypot(...q) - EYE_R * 1.03), 0.002);
      // the lid rim: a soft dark torus round each eye
      const h = dot(q, fw) - EYE_R * 0.3;
      const rad = Math.hypot(q[0] - fw[0] * dot(q, fw), q[1] - fw[1] * dot(q, fw), q[2] - fw[2] * dot(q, fw)) - EYE_R * 0.96;
      f = smin(f, Math.hypot(rad, h) - 0.0022, 0.002);
    }
    return Math.min(f, hairD(p, f));
  };
  const jawReg = (p: V3) => Math.max(p[1] - MOUTH_Y, 0.3165 - p[1], 0.031 - p[2]);
  const headPaint = (jaw: boolean) => (x: number, y: number, z: number, n: V3, d: number) => {
    if (d < -HVS * 2.5) return R.tan.base;
    const p = DH(x, y, z);
    if (B) {
      for (const st of stache) if (st(...p)[0] < 0.0008) return tone(ramp(0x2e1d12), n, 0.2);
      const hb = headBase(p);
      if (hairZone(p) && hb > -0.0005 && hairD(p, hb) < 0.0008) {
        const [a, b] = faceUV(x, y, z, n);
        return tex(hairR, tone(hairR, n, 0.1), locks(a, b, HVS, 3, 7));
      }
    }
    if (nose(...p) < 0.0008) return p[1] < 0.3305 && Math.abs(p[0]) < 0.0018 ? 0x0a0605 : cs.nose;
    // the mouth seam and the lip line
    if (Math.abs(p[1] - MOUTH_Y) < 0.0009 && p[2] > 0.05) return R.patch.sh; // a short mouth line under the nose
    for (let i = 0; i < 2; i++) if (earE[i](...p) < 0.001) return earCup[i](...p) < 0.0016 ? mixc(cs.earIn, cs.ear, 0.2) : tone(R.patch, n, 0.25);
    for (const s of [1, -1]) {
      const q = sub(p, eyeC(s)), r = Math.hypot(...q);
      if (r < EYE_R * 1.2 && dot(q, eyeFw(s)) > 0) return tone(R.patch, n, 0.1); // the lid rim
      // the dark mascara patch, slanting back toward the ear
      const pc: V3 = [s * 0.0185, 0.3466, 0.0262];
      const l = sub(p, pc);
      const ca = Math.cos(0.35 * s), sa = Math.sin(0.35 * s);
      const lx = l[0] * ca - l[2] * sa, lz = l[0] * sa + l[2] * ca;
      if ((lx / 0.013) ** 2 + ((l[1] + lx * 0.3 * s) / 0.0098) ** 2 + (lz / 0.0128) ** 2 <= 1) return furC(R.patch, x, y, z, n, HVS, 2, 4);
    }
    const ax = Math.abs(p[0]);
    const axis = 0.3375 - (p[2] - 0.03) * 0.146;
    if (p[2] > 0.027) return p[1] - axis > 0.0058 ? furC(R.tan, x, y, z, n, HVS, 2, 5, 0.15) : furC(R.pale, x, y, z, n, HVS, 2, 5, 0.15);
    if (p[1] < 0.3405 && p[2] > 0.006) return furC(R.pale, x, y, z, n, HVS, 2, 5, 0.1);
    if (p[1] > 0.355 || (ax < 0.006 && p[1] > 0.35 && p[2] > 0.012)) return furC(R.crown, x, y, z, n, HVS, 2, 5);
    return furC(p[1] < 0.334 ? R.pale : R.tan, x, y, z, n, HVS, 2, 5, -0.1);
  };
  const hBox: [V3, V3] = [WHd([-0.045, 0.3, -0.03]), WHd([0.045, 0.385, 0.082])];
  const hW = (x: number, y: number, z: number) => headD(DH(x, y, z)) * K * HS;
  cb.p('head', 'neck', W(J.head), HVS);
  cb.rast('head', hBox, (x, y, z) => Math.max(hW(x, y, z), -jawReg(DH(x, y, z)) * K * HS), headPaint(false), flags);
  cb.p('jaw', 'head', WHd(J.jaw), HVS);
  cb.rast('jaw', hBox, (x, y, z) => Math.max(hW(x, y, z), jawReg(DH(x, y, z)) * K * HS), headPaint(true), flags);
  for (const s of [1, -1]) eyePart(cb, s > 0 ? 'eye_l' : 'eye_r', 'head', WHd(eyeC(s)), EYE_R * HS * K, eyeFw(s), MIRIS, EVS, { pupil: 0.5, catchSide: s, sclera: 0x1a100b });
  // the ears are their own parts (they flick): re-cut them out of the head's ear mounds
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1;
    cb.p(s > 0 ? 'ear_l' : 'ear_r', 'head', WHd([s * J.ear[0], J.ear[1], J.ear[2]]), HVS);
    cb.rast(s > 0 ? 'ear_l' : 'ear_r', [WHd([s > 0 ? 0.015 : -0.042, 0.33, -0.012]), WHd([s > 0 ? 0.042 : -0.015, 0.362, 0.02])], (x, y, z) => {
      const p = DH(x, y, z);
      return smax(earE[i](...p) - 0.0006, -earCup[i](...p), 0.001) * K * HS;
    }, headPaint(false));
  }

  // ================================================================ forelimbs (sleeved for the band)
  const sleeve = (p: V3, a: number, wr: V3) => (B && Math.hypot(...sub(p, wr)) > 0.004 ? a - 0.0035 : 1);
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const fxs = (v: V3): V3 => [v[0] * s, v[1], v[2]];
    const sh = fxs(J.shoulder), el = fxs(J.elbow), wr = fxs(J.wrist);
    const armC = chain([add(sh, [0, 0.006, -0.002]), el, wr], (t) => mr(0.0094 - t * 0.0034));
    const armD = (p: V3) => { const a = armC(...p)[0]; return Math.min(a, sleeve(p, a, wr)); };
    const palm = ellF(fxs([0.0258, 0.2005, 0.049]), [0.0066, 0.0084, 0.0058], [0.5, 0, 0]);
    const wristC = capF(fxs([0.026, 0.206, 0.0465]), fxs([0.0258, 0.2, 0.049]), 0.0056, 0.0054);
    const claws = [0, 1, 2, 3].map((f) => capF(fxs([0.0218 + f * 0.0026, 0.1945, 0.051]), fxs([0.022 + f * 0.0026, 0.1902, 0.0532]), mr(0.0011), mr(0.001)));
    const pawD = (p: V3) => Math.min(smin(palm(...p), wristC(...p), 0.003), ...claws.map((c) => c(...p)));
    const armPaint = (x: number, y: number, z: number, n: V3, d: number) => {
      if (d < -VS * 2.5) return R.tan.base;
      const p = Dd(x, y, z);
      if (B && armC(...p)[0] > -0.001) {
        const dw = Math.hypot(...sub(p, wr));
        if (dw < 0.0095) return dw > 0.0075 ? GOLD.base : tone(trimR, n, 0.1); // the cuff and its piping
        return tex(jacketR, tone(jacketR, n, 0.05), weave(...faceUV(x, y, z, n), VS, 3, 4));
      }
      return p[2] > 0.022 || p[1] < 0.222 ? furC(R.pale, x, y, z, n, VS, 3, 5) : furC(R.tan, x, y, z, n, VS, 3, 5);
    };
    const pawPaint = (x: number, y: number, z: number, n: V3) => {
      const p = Dd(x, y, z);
      if (claws.some((c) => c(...p) < 0.0005)) return cs.claw;
      return tone(R.skin, n, 0.1);
    };
    const aBox: [V3, V3] = [W(add(sh, [-0.025, -0.08, -0.02])), W(add(sh, [0.025, 0.02, 0.06]))];
    const pw = plane(W(wr), nrm(sub(wr, el)));
    cb.p('arm' + sf, 'chest', W(sh));
    cb.rast('arm' + sf, aBox, (x, y, z) => Math.max(armD(Dd(x, y, z)) * K, pw(x, y, z) - 0.001), armPaint, flags);
    cb.p('paw' + sf, 'arm' + sf, W(wr));
    cb.rast('paw' + sf, aBox, (x, y, z) => smin(pawD(Dd(x, y, z)), cutF(armC(...Dd(x, y, z))[0], -pw(x, y, z) / K, 0.003, 0.002), 0.002) * K, pawPaint, flags);
  }

  // ================================================================ hind limbs
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const fxs = (v: V3): V3 => [v[0] * s, v[1], v[2]];
    const hp = fxs(J.hip), kn = fxs(J.knee), an = fxs(J.ankle);
    const thighC = capF(hp, kn, 0.018, 0.0118), shinC = capF(kn, an, 0.0098, 0.0069);
    const heel = ellF(fxs([0.027, 0.0112, -0.0128]), [0.0084, 0.011, 0.0118]), sole = capF(fxs([0.027, 0.0078, -0.008]), fxs([0.027, 0.005, 0.034]), 0.0082, 0.0056);
    const toes = [0, 1, 2, 3].map((t) => { const a = (t - 1.5) * 0.0042; return capF(fxs([0.027 + a * 0.6, 0.0052, 0.031]), fxs([0.027 + a, 0.0035, 0.046]), mr(0.0029), mr(0.0022)); });
    const footD = (p: V3) => Math.max(smU(0.004, heel(...p), sole(...p), ...toes.map((t) => t(...p))), -p[1]);
    const legPaint = (x: number, y: number, z: number, n: V3, d: number) => {
      if (d < -VS * 2.5) return R.tan.base;
      const p = Dd(x, y, z);
      return s * p[0] < 0.02 || n[2] > 0.5 ? furC(R.pale, x, y, z, n, VS, 3, 5, -0.15) : coat(p, x, y, z, n, VS);
    };
    const footPaint = (x: number, y: number, z: number, n: V3) => {
      const p = Dd(x, y, z);
      if (p[2] > 0.043) return cs.claw;
      if (p[1] < 0.004) return R.skin.sh;
      // furred tan over the instep, dark bare toes with a parting between each
      if (p[2] < 0.03) return n[1] > 0.2 ? furC(R.pale, x, y, z, n, VS, 3, 5, -0.1) : furC(R.tan, x, y, z, n, VS, 3, 5, -0.2);
      return frac((p[0] * s - 0.027) / 0.0042 + 0.5) < 0.2 ? R.skin.dk : tone(R.skin, n, 0.15);
    };
    const pk = plane(W(kn), nrm(sub(an, kn))), pa = plane(W(an), nrm(sub(an, kn)));
    const lBox: [V3, V3] = [W([s > 0 ? -0.005 : -0.06, -0.005, -0.045]), W([s > 0 ? 0.06 : 0.005, 0.16, 0.06])];
    cb.p('thigh' + sf, 'hips', W(hp));
    cb.rast('thigh' + sf, lBox, (x, y, z) => { const p = Dd(x, y, z); return Math.max(thighC(...p), -(torsoD(p) + 0.006), pk(x, y, z) / K - 0.002) * K; }, legPaint);
    cb.p('shin' + sf, 'thigh' + sf, W(kn));
    cb.rast('shin' + sf, lBox, (x, y, z) => cutF(Math.max(shinC(...Dd(x, y, z)) * K, pa(x, y, z)), -pk(x, y, z) + 0.002 * K, 0.006 * K, VS * 1.2), legPaint);
    cb.p('foot' + sf, 'shin' + sf, W(an));
    cb.rast('foot' + sf, lBox, (x, y, z) => footD(Dd(x, y, z)) * K, footPaint);
  }

  // ================================================================ tail: tan, darker on top, black tip
  {
    const TP: V3[] = [J.tail1, J.tail2, J.tail3, J.tailMid, J.tailTip];
    const tc = chain(TP, (t) => mr(0.0118 - t * 0.0092));
    const tPaint = (x: number, y: number, z: number, n: V3) => {
      const p = Dd(x, y, z);
      if (p[2] < -0.174) return tone(R.patch, n, 0.2);
      const [, t] = tc(...p);
      const top = n[1] > 0.4;
      const c = furC(top ? R.band : R.tan, x, y, z, n, VS, 3, 5, top ? 0.3 : 0);
      return frac(t * 24) < 0.18 ? tex(R.tan, c, 1) : c;
    };
    const names = ['tail1', 'tail2', 'tail3'];
    const pl = [0, 1, 2].map((i) => plane(W(TP[i]), nrm(sub(TP[Math.max(0, i - 1)], TP[i + 1]))));
    names.forEach((nm, i) => {
      cb.p(nm, i ? names[i - 1] : 'hips', W(TP[i]));
      cb.rast(nm, [W([-0.02, -0.005, -0.22]), W([0.02, 0.12, -0.025])], (x, y, z) => {
        let f = tc(...Dd(x, y, z))[0] * K;
        if (i < 2) f = Math.max(f, -pl[i + 1](x, y, z));
        f = Math.max(f, -y);
        return i ? cutF(f, pl[i](x, y, z), 0.006 * K, VS) : Math.max(f, pl[0](x, y, z) - 0.004);
      }, tPaint);
    });
  }

  // ================================================================ the band: instruments
  let playPose: (typeof PLAY)['acoustic'] | undefined;
  if (B) {
    playPose = PLAY[B.instrument];
    // the instrument builders draw on the 1/200 grid in voxel units (pivot == attach, shared space)
    const shim: InstRig = {
      part: (name, parent, piv) => cb.p(name, parent, [piv[0] * VS, piv[1] * VS, piv[2] * VS], VS).m,
      m: (name) => cb.get(name).model,
    };
    buildInstrument(shim, B, playPose);
  }

  cb.sock('mouth', 'head', WHd([0, 0.33, 0.077]));
  cb.sock('head_top', 'head', WHd([0, 0.372, 0.012]));
  cb.sock('paw_l', 'paw_l', W([0.0258, 0.195, 0.051]));
  cb.sock('paw_r', 'paw_r', W([-0.0258, 0.195, 0.051]));
  cb.sock('chest', 'chest', W([0, 0.235, 0.04]));
  return cb.build({
    kind: 'meerkat',
    height: 0.4,
    radius: 0.05,
    headY: (HJ[1] + (0.343 - HJ[1]) * HS) * MEERKAT_K,
    eyeY: (HJ[1] + (J.eye[1] - HJ[1]) * HS) * MEERKAT_K,
    beatle: B?.id,
    name: B?.name,
    instrument: B?.instrument,
    playPose,
  });
}
interface InstRig {
  part(name: string, parent: string, pivot: V3): VoxelModel;
  m(name: string): VoxelModel;
}

// ------------------------------------------------------------------ instruments
function buildInstrument(rig: InstRig, B: BeatleInfo, pose: (typeof PLAY)['acoustic']) {
  const GL = gripAt(1, pose.arm_l, pose.paw_l);
  const GR = gripAt(-1, pose.arm_r, pose.paw_r);
  if (B.instrument === 'drum') return buildDrum(rig, GL, GR, pose);
  const lefty = B.instrument === 'bass';
  const S = lefty ? GL : GR; // strumming paw
  const F = lefty ? GR : GL; // fretting paw
  const u = norm3(sub3(F, S));
  const f0 = norm3([0, 0.3, 1]);
  const n = norm3(sub3(f0, scl3(u, dot3(f0, u))));
  const v = cross3(n, u);
  const O = sub3(S, scl3(n, 0.0056));
  const fretAt = Math.hypot(...sub3(F, S));
  const neckEnd = Math.max(0.074, fretAt + 0.024);
  const kind = B.instrument;
  const inst = rig.part('instrument', 'chest', Pv(O));
  // bounding box (design metres)
  const corners: V3[] = [];
  for (const a of [-0.05, neckEnd + 0.022]) for (const b of [-0.032, 0.032]) for (const c of [-0.016, 0.006]) corners.push(add3(O, add3(scl3(u, a), add3(scl3(v, b), scl3(n, c)))));
  const lo = [0, 1, 2].map((a) => Math.floor(U(Math.min(...corners.map((p) => p[a])))) - 1);
  const hi = [0, 1, 2].map((a) => Math.ceil(U(Math.max(...corners.map((p) => p[a])))) + 1);
  const el = (x: number, y: number, a: number, b: number) => (Math.hypot(x / a, y / b) - 1) * Math.min(a, b);
  const sminf = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  const bodyD = (pu: number, pv: number) => {
    if (kind === 'bass') {
      let d = sminf(el(pu + 0.019, pv, 0.02, 0.021), el(pu - 0.013, pv, 0.0145, 0.0165), 0.006);
      d = Math.max(d, -(Math.hypot(pu + 0.003, Math.abs(pv) - 0.0238) - 0.0082)); // violin waist
      return d;
    }
    return sminf(el(pu + 0.022, pv, 0.022, 0.026), el(pu - 0.009, pv, 0.016, 0.02), 0.008);
  };
  const thick = kind === 'electric' ? 0.0085 : kind === 'bass' ? 0.011 : 0.012;
  const top = kind === 'acoustic' ? 0xe7bf78 : kind === 'electric' ? 0xf0e6d0 : 0xe2a046;
  const sides = kind === 'acoustic' ? 0x8a4a26 : kind === 'electric' ? 0xd8ccb2 : 0x5a2a12;
  for (let i = lo[0]; i <= hi[0]; i++)
    for (let j = lo[1]; j <= hi[1]; j++)
      for (let k = lo[2]; k <= hi[2]; k++) {
        const q = sub3([D(i), D(j), D(k)], O);
        const pu = dot3(q, u), pv = dot3(q, v), pn = dot3(q, n);
        let c: number | null = null, fl: number = VF.SOLID;
        const bd = bodyD(pu, pv);
        if (bd <= 0 && pn >= -thick && pn <= 0.0005) {
          const face = pn > -0.0026;
          if (!face) c = sides;
          else if (bd > -0.0034) c = kind === 'electric' ? 0x2a2420 : 0xf4ead4; // binding
          else {
            c = top;
            if (kind === 'bass') {
              // sunburst: amber centre to dark umber edge
              const r = Math.hypot((pu + 0.004) / 0.03, pv / 0.022);
              c = mixc(mixc(0xf2b850, 0xb4521c, sstep(0.45, 0.9, r)), 0x3a1a0c, sstep(0.88, 1.15, r));
              if (pu > -0.02 && pu < 0.006 && pv < -0.004 && pv > -0.016) c = 0xf0e6cc; // cream pickguard
            } else if (kind === 'acoustic') {
              if (((Math.floor(pv * 900) % 5) + 5) % 5 === 0) c = mixc(top, 0xc89858, 0.5); // spruce grain
              const dh = Math.hypot(pu - 0.004, pv);
              if (dh < 0.0064) c = 0x150c08;
              else if (dh < 0.0086) c = 0x4a2c18;
            } else {
              if (pu > -0.034 && pu < 0.012 && pv > 0.004 && pv < 0.021) c = 0x8a2a1c; // tortoise pickguard
            }
          }
        }
        // bridge (acoustic / bass) and pickups (electric), raised above the top
        if (pn > -0.001 && pn < 0.0032 && bd < -0.002) {
          if (kind !== 'electric' && pu > -0.031 && pu < -0.0255 && Math.abs(pv) < 0.009) c = 0x2a1a10;
          if (kind !== 'acoustic' && Math.abs(pv) < 0.0085 && ((pu > -0.016 && pu < -0.011) || (kind === 'electric' && pu > -0.004 && pu < 0.001))) {
            c = 0xd0d4dc;
            fl = VF.METAL;
          }
        }
        // neck + fretboard
        if (pu > 0.018 && pu < neckEnd && Math.abs(pv) < 0.0044 + (pu < 0.026 ? 0.001 : 0) && pn > -0.0078 && pn < 0.0006) {
          c = pn > -0.0026 ? 0x2e1c12 : 0x7a4a2a;
          if (pn > -0.0026 && Math.abs(pv) < 0.0016 && [0.04, 0.05, 0.062].some((t) => Math.abs(pu - t) < 0.0018)) c = 0xf4ecdc; // pearl dots
        }
        // headstock, tilted back, with silver tuning pegs
        const hu = pu - neckEnd;
        if (hu >= 0 && hu < 0.018 && Math.abs(pv) < 0.0064 && pn > -0.0064 - hu * 0.2 && pn < 0.0004 - hu * 0.2) c = 0x2a1810;
        if (hu > 0.003 && hu < 0.016 && Math.abs(Math.abs(pv) - 0.0085) < 0.0018 && Math.abs(pn + 0.003 + hu * 0.2) < 0.0022 && (Math.floor(hu / 0.0046) & 1) === 0) {
          c = 0xdadde4;
          fl = VF.METAL;
        }
        // strings: a fine bright line from the bridge to the nut
        if (Math.abs(pv) < 0.0021 && pn > 0.0004 && pn < 0.0044 && pu > -0.028 && pu < neckEnd && c === null) {
          c = 0xece6d4;
          fl = VF.METAL;
        }
        if (c !== null) inst.set(i, j, k, c, fl);
      }
}

function buildDrum(rig: InstRig, GL: V3, GR: V3, pose: (typeof PLAY)['drum']) {
  const mid = lerp3(GL, GR, 0.5);
  const Dc = add3(mid, [0, -0.033, 0.024]);
  const a = norm3([0, 1, 0.42]);
  const b1: V3 = [1, 0, 0];
  const b2 = norm3(cross3(a, b1));
  const R = 0.037, H = 0.0168;
  const drum = rig.part('instrument', 'chest', Pv(Dc));
  const lo = Pv(sub3(Dc, [R + 0.006, R + 0.006, R + 0.006])), hi = Pv(add3(Dc, [R + 0.006, R + 0.006, R + 0.006]));
  for (let i = Math.floor(lo[0]); i <= Math.ceil(hi[0]); i++)
    for (let j = Math.floor(lo[1]); j <= Math.ceil(hi[1]); j++)
      for (let k = Math.floor(lo[2]); k <= Math.ceil(hi[2]); k++) {
        const q = sub3([D(i), D(j), D(k)], Dc);
        const h = dot3(q, a);
        const rv = sub3(q, scl3(a, h));
        const rad = Math.hypot(...rv);
        if (Math.abs(h) > H || rad > R) continue;
        const th = Math.atan2(dot3(rv, b2), dot3(rv, b1));
        let c: number, fl: number = VF.SOLID;
        if (Math.abs(h) > H - 0.0042 && rad > R - 0.0052) {
          c = (Math.floor((th + 4) * 6) & 1) === 0 ? 0xe6b23c : 0xc8922a; // gold hoops with lugs
          fl = VF.METAL;
        } else if (Math.abs(h) > H - 0.0042) c = h > 0 ? 0xf2e8d2 : 0xe2d6bc; // heads
        else if (rad > R - 0.0048) {
          // red shell, gold rope tension zig-zag
          const s = ((th / (Math.PI * 2)) * 8 + 8) % 1;
          const tri = Math.abs(s - 0.5) * 2;
          const hh = (h + H - 0.0042) / (2 * (H - 0.0042));
          c = Math.abs(tri - hh) < 0.12 ? 0xf0cc60 : h01(i, j, k, 61) < 0.06 ? 0xd8423a : 0xc4302a;
        } else continue;
        drum.set(i, j, k, c, fl);
      }
  // neck cords from the hoops up to the collar
  for (const s of [1, -1]) line(drum, [Pv(add3(Dc, [s * (R - 0.004), 0.012, -0.012])), Pv([s * 0.034, 0.236, 0.038]), Pv([s * 0.019, 0.284, 0.028])], 0xe8c050, VF.METAL);
  // drumsticks in the paws, aimed at the drumhead (built in each paw's rest frame)
  for (const [side, G, arm, paw] of [[1, GL, pose.arm_l, pose.paw_l], [-1, GR, pose.arm_r, pose.paw_r]] as [1 | -1, V3, V3, V3][]) {
    const target = add3(add3(Dc, scl3(a, H)), [side * 0.012, 0, -0.004]);
    const toHead = sub3(target, G);
    const dWorld = norm3(toHead);
    const reach = Math.max(0.03, Math.min(0.05, Math.hypot(...toHead) - 0.002)); // tip rests on the drumhead
    const dRest = invXYZ(invXYZ(dWorld, arm), paw);
    const gRest = side > 0 ? J.grip : mirX(J.grip);
    const pm = rig.m(side > 0 ? 'paw_l' : 'paw_r');
    const butt = sub3(gRest, scl3(dRest, 0.008));
    const tip = add3(gRest, scl3(dRest, reach));
    line(pm, [Pv(butt), Pv(tip)], 0xe8cf9c);
    ell(pm, Pv(tip), [0.9, 0.9, 0.9], 0xf6ead0);
  }
}

// ------------------------------------------------------------------ public builders (memoised)
const build = memoBy((o: MeerkatOpts) => `${o.variant ?? 0}:${o.beatle ?? ''}`, buildMeerkat);
/** a plain meerkat (coat variant 0..2) */
export function meerkatRig(variant = 0): RigSpec {
  return build({ variant });
}
/** one of the four band members in costume with an instrument */
export function beatleMeerkatRig(id: BeatleId): RigSpec {
  return build({ variant: id === 'sky' ? 1 : 0, beatle: id });
}
