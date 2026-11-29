// SEBEKHOTEP, Jaw of the Nile: Cleopatra's crocodile-headed river champion (an original
// Sobek-flavoured design), sculpted to the art rules in models/CONTRACT.md with the SDF method of
// enemies/sethos.ts. True scale at 1/34 m: 4.5 m to the plumes, 3.8 m to the skull, a 3.9 m glaive.
//
// Three big shapes:
//  - the head: a long, flat, tapered crocodile snout with a swollen nose and a nostril mound,
//    raised eye turrets with yellow slit-pupil eyes (modelled), heavy jowls, an interlocking
//    jagged tooth line along both lips; a gold diadem with a uraeus, a sun disc and two tall
//    banded lapis-and-gold plumes.
//  - the body: a heavy torso pitched forward over short, bent, wide-set legs, rows of keeled
//    osteoderms down the back and the tail, square scales on the flanks and limbs, a pale ochre
//    belly in transverse scale rows; a broad gold-and-lapis usekh; a pleated white shendyt.
//  - the glaive: an ebony shaft ringed in gold, a gold crocodile-head socket, a long curved gold
//    blade with a lapis channel.
// Palette: deep olive and pale ochre skin; gold and lapis only on the diadem, collar and glaive;
// white linen. The enraged form (`enraged`) bares the teeth (the jaw sculpted open), its eyes burn
// red, the sun disc runs red, the collar is torn away on one side, a plume is snapped and the
// back osteoderms are broken off over glowing wounds.
// Rig: pelvis (root) > torso > head > jaw, eye_l/_r, brow_l/_r; torso > arm_l/_r > fore_l/_r
// (> weapon on the right); pelvis > thigh_l/_r > shin_l/_r; pelvis > tail1 > tail2 > tail3 > tail4.
// meta.hit lists the hit spheres (bosses/Crocodile.ts).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, VF } from '../enemies/real/sculpt';
import { F, GLOW, L3, Ramp, Un, V, add, boxAround, capF, carve, ellF, facets, frac, lerp, loft, mul, nrm, rast, smax, smin, sstep, sub, toLocal, tone } from '../enemies/sdf';
import { bossExpressions } from '../enemies/tk';
import { GOLD, LAPIS, METAL_FL, bbox, braid, dn, hammered, rampSet, scaleCell } from './sdfBoss';

export const CROC_VS = 1 / 34;
const VS = CROC_VS;

const OLIVE: Ramp = { hi: 0xa2a866, lt: 0x80884a, base: 0x626a38, sh: 0x464d28, dk: 0x272d16 };
const BELLY: Ramp = { hi: 0xf4e6b8, lt: 0xe4d29c, base: 0xcfb980, sh: 0xab9660, dk: 0x6e603c };
const TOOTH: Ramp = { hi: 0xfffaf0, lt: 0xf4ecd8, base: 0xe2d6b8, sh: 0xbcae8c, dk: 0x7a6e56 };
const MOUTH: Ramp = { hi: 0xf8e6a8, lt: 0xf0d890, base: 0xdcc070, sh: 0xb09650, dk: 0x6e5a2c };
const LINEN: Ramp = { hi: 0xfdfaf0, lt: 0xf2ecdc, base: 0xe2d9c2, sh: 0xc4b99c, dk: 0x8c836a };
const EBONY: Ramp = { hi: 0x6a5240, lt: 0x4c3a2c, base: 0x34271e, sh: 0x221912, dk: 0x120c08 };
const WOUND = { glow: 0xff6a2a, deep: 0x7a2418 };
const GOLDS = rampSet(GOLD);

// ---------------------------------------------------------------- joints (metres, rig space; left = +x)
const P: V = [0, 1.62, -0.1];
const H: V = [0.44, 1.55, -0.08];
const K: V = [0.6, 0.9, 0.24];
const A: V = [0.64, 0.24, -0.12];
const W: V = [0, 1.86, -0.04];
const S: V = [0.86, 3.02, 0.62];
const E: V = [1.18, 2.36, 0.56];
const WR: V = [1.14, 1.8, 0.96];
const N: V = [0, 3.26, 0.94];
const hw = (p: V): V => add(N, p);
/** the torso's long axis (pelvis to neck), leaning forward, and its forward normal */
const AX = nrm([0, 1.6, 0.85]);
const FWD = nrm([0, -0.85, 1.6]);
const TP: V[] = [[0, 1.52, -0.45], [0.06, 1.22, -1.15], [0.18, 0.78, -1.85], [0.32, 0.38, -2.55], [0.46, 0.12, -3.3], [0.54, 0.06, -3.8]];
const EYE_R = 0.095;
const eyeC = (s: number): V => hw([s * 0.175, 0.365, 0.37]);
const JAW_HINGE = hw([0, -0.02, 0.16]);

// ---------------------------------------------------------------- the skin patterns
/** keeled osteoderms on the back: [s along the spine, u across] cells; returns the relief height */
function osteoAt(x: number, y: number, z: number) {
  const q = sub([x, y, z], P);
  const s = q[1] * AX[1] + q[2] * AX[2];
  const b = q[1] * FWD[1] + q[2] * FWD[2];
  return { s, b, col: Math.round(x / 0.14), fu: x / 0.14 - Math.round(x / 0.14), row: Math.floor(s / 0.16), fs: frac(s / 0.16) - 0.5 };
}
function osteoBump(x: number, y: number, z: number, broken: boolean) {
  const o = osteoAt(x, y, z);
  if (o.b > -0.12 || Math.abs(x) > 0.56 || o.s < -0.1 || o.s > 1.75) return 0;
  if (broken && isBroken(o.row, o.col)) return -0.02;
  const fade = sstep(-0.12, -0.3, o.b) * (1 - sstep(0.44, 0.56, Math.abs(x)));
  const cell = Math.max(0, 1 - Math.max(Math.abs(o.fu) / 0.42, Math.abs(o.fs) / 0.4) ** 4);
  const keel = Math.abs(o.col) <= 2 ? 0.035 * Math.max(0, 1 - Math.abs(o.fu) / 0.16) * cell : 0;
  return fade * (0.03 * cell + keel);
}
/** the enraged form's broken scutes */
const isBroken = (row: number, col: number) => (row === 4 && col >= -1 && col <= 0) || (row === 6 && col === 1) || (row === 7 && col >= 1 && col <= 2) || (row === 9 && col === -2);
function skin(x: number, y: number, z: number, n: V, opts: { broken?: boolean; belly?: boolean } = {}): number {
  const o = osteoAt(x, y, z);
  if (o.b < -0.12 && Math.abs(x) < 0.56 && o.s > -0.1 && o.s < 1.75) {
    if (opts.broken && isBroken(o.row, o.col)) return Math.max(Math.abs(o.fu) / 0.42, Math.abs(o.fs) / 0.4) < 0.6 ? WOUND.glow : WOUND.deep;
    const c = tone(OLIVE, n, -0.02);
    if (Math.abs(o.fu) > 0.4 || Math.abs(o.fs) > 0.38) return OLIVE.dk;
    if (Math.abs(o.col) <= 2 && Math.abs(o.fu) < 0.12) return n[1] > 0.2 ? OLIVE.hi : OLIVE.lt; // the keel catches the light
    return c;
  }
  // the pale belly in front: transverse rows of square scales
  if (opts.belly && o.b > 0.05 && Math.abs(x) < 0.46) {
    const c = tone(BELLY, n, 0.05);
    const k = scaleCell(x + 0.5, o.s, 0.13, 0.1, VS, 0);
    return k === 1 ? BELLY.sh : k === 2 ? dn(BELLY, c) : c;
  }
  // square scales on the flanks and limbs
  const c = tone(OLIVE, n, 0.02);
  const k = scaleCell(Math.abs(n[0]) > Math.abs(n[2]) ? z : x, y, 0.11, 0.09, VS);
  return k === 1 ? dn(OLIVE, c) : c;
}
/** limb scales: rings of scales along a limb axis */
function limbSkin(p: V, a: V, b: V, n: V): number {
  const d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]);
  const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L;
  const ang = Math.atan2(p[0] - a[0], p[2] - a[2]);
  const c = tone(OLIVE, n, 0.04);
  return scaleCell(ang * 0.2, t, 0.1, 0.085, VS) === 1 ? dn(OLIVE, c) : c;
}

let memo: Record<string, RigSpec> = {};
export function crocChampionRig(o: { enraged?: boolean } = {}): RigSpec {
  const key = o.enraged ? 'e' : 'n';
  return (memo[key] ??= buildCroc(!!o.enraged));
}

function buildCroc(enraged: boolean): RigSpec {
  const rb = new RBm(enraged ? 'nile_crocodile_enraged' : 'nile_crocodile', VS);
  const EYE = enraged ? { iris: 0xff4a24, irisD: 0xb81c0c, ring: 0x5a0a04 } : { iris: 0xe8c832, irisD: 0xb08c1a, ring: 0x4a4010 };
  const DISC = enraged ? { core: 0xffb090, hi: 0xff5a2a, base: 0xd0280e } : { core: 0xfff2c0, hi: 0xffcf5a, base: 0xf09a26 };
  const fl = (c: number) => (GOLDS.has(c) ? METAL_FL : c === WOUND.glow ? GLOW : 0);

  // ---------------------------------------------------------------- pelvis: hips, the shendyt and its sash
  const pel = rb.pm('pelvis', undefined, P);
  const hipsF = Un(0.1, [ellF([0, 1.6, -0.12], [0.6, 0.34, 0.44]), ellF([0, 1.5, -0.42], [0.42, 0.3, 0.34])]);
  const KT = 1.86, KB = 1.1;
  const kiltR = (y: number): [number, number] => {
    const t = (KT - y) / (KT - KB);
    return [lerp(0.6, 0.86, t), lerp(0.47, 0.64, t)];
  };
  const pleat = (x: number, z: number) => Math.atan2(x, z + 0.08);
  const kilt: F = (x, y, z) => {
    if (y > KT + 0.1 || y < KB - 0.3) return 0.2;
    const [rx, rz] = kiltR(y);
    const a = pleat(x, z);
    const ripple = 0.022 * Math.abs(Math.sin(a * 13));
    let d = (Math.hypot(x / rx, (z + 0.08) / rz) - 1) * Math.min(rx, rz) - ripple;
    // the hem dips at the front apron and rises at the sides; ragged when enraged
    const hem = KB - 0.12 * sstep(0.5, 1, Math.cos(a)) + (enraged ? 0.07 * Math.max(0, Math.sin(a * 5 + 1)) : 0);
    d = smax(d, hem - y, 0.02);
    d = smax(d, y - KT, 0.02);
    return d;
  };
  const sash: F = (x, y, z) => {
    const [rx, rz] = kiltR(KT - 0.04);
    return smax((Math.hypot(x / (rx + 0.04), (z + 0.08) / (rz + 0.04)) - 1) * rz, Math.abs(y - (KT - 0.05)) - 0.055, 0.02);
  };
  const knot = Un(0.03, [ellF([0.12, KT - 0.07, 0.56], [0.08, 0.07, 0.06]), capF([0.13, KT - 0.1, 0.58], [0.17, KT - 0.42, 0.62], 0.05, 0.035), capF([0.1, KT - 0.1, 0.58], [0.06, KT - 0.34, 0.63], 0.045, 0.03)]);
  rast(pel, [[-1.0, 0.7, -1.0], [1.0, 2.05, 1.0]], (x, y, z) => Math.min(hipsF(x, y, z), kilt(x, y, z), sash(x, y, z), knot(x, y, z)), (x, y, z, n) => {
    const dk = kilt(x, y, z), ds = Math.min(sash(x, y, z), knot(x, y, z));
    if (ds < 0.012 && ds <= dk) {
      // the knotted linen sash: a woven stripe and its fold lines
      const c = tone(LINEN, n, 0.05);
      return Math.abs(y - (KT - 0.05)) < VS * 0.6 || frac((x + z) / 0.09) < 0.25 ? dn(LINEN, c) : c;
    }
    if (dk < 0.02) {
      // the pleats: a shadowed fold on every crease, a lit ridge between
      const a = pleat(x, z);
      const c = tone(LINEN, n, 0.06);
      const ph = frac((a * 13) / Math.PI);
      if (ph < 0.16) return LINEN.sh;
      if (ph > 0.5 && ph < 0.62) return up1(c);
      if (y < KB + 0.05 - 0.12 * sstep(0.5, 1, Math.cos(a))) return LINEN.sh; // the hem
      return c;
    }
    return skin(x, y, z, n, { broken: enraged });
  }, fl);
  function up1(c: number) {
    return c === LINEN.base ? LINEN.lt : c === LINEN.sh ? LINEN.base : LINEN.hi;
  }

  // ---------------------------------------------------------------- torso: the heavy forward-leaning chest, osteoderm back, usekh
  const tor = rb.pm('torso', 'pelvis', W);
  const neckTop = hw([0, -0.02, -0.06]);
  const torsoBase = Un(0.12, [
    ellF([0, 2.0, 0.1], [0.6, 0.46, 0.5]),
    ellF([0, 2.62, 0.44], [0.84, 0.62, 0.6]),
    ellF([0, 2.92, 0.36], [0.96, 0.38, 0.5]),
    capF([0, 2.86, 0.42], neckTop, 0.5, 0.36),
    ellF([0, 1.84, -0.02], [0.55, 0.3, 0.42]),
    ...[1, -1].map((s) => ellF([s * 0.42, 2.74, 0.72], [0.36, 0.3, 0.26])), // the pectorals
  ]);
  const torsoF: F = (x, y, z) => {
    const d = torsoBase(x, y, z);
    if (d > 0.15) return d;
    return d - osteoBump(x, y, z, enraged);
  };
  // the usekh: a layer over the chest and shoulders in a ring round the neck (torn away on one side when enraged)
  const NC: V = [0, 2.94, 0.66];
  const ringR = (x: number, y: number, z: number) => {
    const q = sub([x, y, z], NC);
    const t = q[1] * AX[1] + q[2] * AX[2];
    return Math.hypot(q[0], q[1] - AX[1] * t, q[2] - AX[2] * t);
  };
  const torn = (x: number, y: number, z: number) => enraged && x > 0.05 && Math.atan2(x, -(y - NC[1]) + (z - NC[2])) > 0.5 && Math.atan2(x, -(y - NC[1]) + (z - NC[2])) < 1.7;
  const collar: F = (x, y, z) => {
    const r = ringR(x, y, z);
    if (r > 0.75 || r < 0.2) return 0.3;
    if (torn(x, y, z)) return 0.3;
    if ((y - NC[1]) * FWD[1] + (z - NC[2]) * FWD[2] < -0.12) return 0.3; // front and shoulders only: the back keeps its osteoderms
    const below = (y - NC[1]) * AX[1] + (z - NC[2]) * AX[2];
    return smax(smax(torsoBase(x, y, z) - 0.05, Math.abs(r - 0.47) - 0.21, 0.02), below - 0.12, 0.03);
  };
  rast(tor, [[-1.2, 1.5, -0.7], [1.2, 3.6, 1.45]], (x, y, z) => Math.min(torsoF(x, y, z), collar(x, y, z)), (x, y, z, n) => {
    if (collar(x, y, z) < 0.015) {
      const r = ringR(x, y, z);
      const t = (r - 0.26) / 0.084, ri = Math.max(0, Math.min(4, Math.floor(t))), f = t - ri;
      const ang = Math.atan2(x, -(y - NC[1]) + (z - NC[2]));
      if (f * 0.084 < VS * 0.9) return GOLD.dk;
      if (ri === 0 || ri === 2 || ri === 4) {
        if (ri === 4) {
          // drop beads along the rim
          const fa = frac(ang * 4.2);
          return Math.abs(fa - 0.5) > 0.38 ? GOLD.dk : tone(GOLD, n, 0.12);
        }
        return braid(ang * r, (f - 0.5) * 2, n, 0.06);
      }
      if (frac(ang * (ri === 1 ? 6 : 8) + ri * 0.3) < 0.18) return LAPIS.dk;
      return tone(LAPIS, n, 0.1);
    }
    return skin(x, y, z, n, { broken: enraged, belly: true });
  }, fl);

  // ---------------------------------------------------------------- head: the skull table, eye turrets, the long snout
  const head = rb.pm('head', 'torso', N);
  const SU0 = hw([0, 0.14, 0.34]), SU1 = hw([0, 0.06, 1.62]);
  const Wu = (t: number) => 0.29 - 0.16 * sstep(0, 0.82, t) + 0.05 * sstep(0.78, 1, t);
  const Hu = (t: number) => lerp(0.16, 0.075, t) + 0.025 * sstep(0.8, 1, t);
  const snout = loft([SU0, SU1], Wu, Hu, { n: 2.8 });
  const cu = (t: number): V => L3(SU0, SU1, t);
  const cran = ellF(hw([0, 0.16, 0.12]), [0.34, 0.22, 0.36]);
  const cranF: F = (x, y, z) => smax(cran(x, y, z), y - (N[1] + 0.33), 0.04);
  const jowls = [1, -1].map((s) => ellF(hw([s * 0.26, 0.04, 0.2]), [0.13, 0.15, 0.22]));
  const turrets = [1, -1].map((s) => capF(hw([s * 0.16, 0.26, 0.33]), hw([s * 0.172, 0.37, 0.37]), 0.12, 0.1));
  const mound = ellF(hw([0, 0.125, 1.56]), [0.1, 0.055, 0.085]);
  const HB = Un(0.06, [cranF, snout.f, ...jowls, ...turrets, mound]);
  // the teeth: upper teeth hang outside the lower jaw, lower teeth rise outside the upper lip, interleaved
  const upperT: F[] = [];
  for (let i = 0; i < 14; i++) {
    const t = 0.1 + i * 0.064;
    const big = i === 3 || i === 9 ? 1.4 : 1;
    for (const s of [1, -1]) {
      const c = cu(t);
      const b: V = [s * (Wu(t) - 0.012), c[1] - Hu(t) + 0.01, c[2]];
      upperT.push(capF(b, add(b, [s * 0.012, -0.065 * big, 0.012]), 0.022 * big, 0.005));
    }
  }
  const upperTeeth = Un(0, upperT);
  const nostrils = [1, -1].map((s) => ellF(hw([s * 0.036, 0.185, 1.58]), [0.024, 0.02, 0.026]));
  const sockets = [1, -1].map((s) => ellF(eyeC(s), [EYE_R + 0.005, EYE_R + 0.01, EYE_R]));
  // the diadem: a gold band round the back of the skull, a uraeus between the turrets, the disc and two plumes
  const band: F = (x, y, z) => {
    const r = Math.hypot(x - N[0], (z - (N[2] + 0.04)) / 1.08);
    return Math.max(Math.abs(r - 0.35) - 0.04, Math.abs(y - (N[1] + 0.25)) - 0.05, z - (N[2] + 0.2));
  };
  const uraeus = Un(0.02, [capF(hw([0, 0.3, 0.24]), hw([0, 0.36, 0.42]), 0.035, 0.03), capF(hw([0, 0.36, 0.42]), hw([0, 0.46, 0.44]), 0.03, 0.025), ellF(hw([0, 0.44, 0.45]), [0.05, 0.06, 0.018])]);
  const DC = hw([0, 0.66, -0.12]);
  const disc: F = (x, y, z) => Math.max(Math.hypot(x - DC[0], y - DC[1]) - 0.19, Math.abs(z - DC[2]) - 0.035);
  const discMount = capF(hw([0, 0.3, -0.06]), add(DC, [0, -0.12, 0]), 0.06, 0.05);
  const plumes: { f: F; at: (x: number, y: number, z: number) => [number, number, number, number] }[] = [];
  for (const s of [1, -1]) {
    const snap = enraged && s > 0;
    const b0 = hw([s * 0.1, 0.5, -0.17]);
    const pts: V[] = snap ? [b0, hw([s * 0.12, 0.78, -0.2]), hw([s * 0.3, 0.86, -0.18])] : [b0, hw([s * 0.11, 0.84, -0.2]), hw([s * 0.14, 1.18, -0.25])];
    const pl = loft(pts, (t) => (snap ? 0.075 : 0.075 - 0.02 * t) * (t > 0.9 ? Math.sqrt(Math.max(0, (1 - t) / 0.1)) : 1) + 0.004, () => 0.02, { ref: [1, 0, 0], n: 2.4 });
    plumes.push({ f: pl.f, at: pl.at });
  }
  const plumeF: F = (x, y, z) => Math.min(plumes[0].f(x, y, z), plumes[1].f(x, y, z));
  const regalia: F = (x, y, z) => Math.min(band(x, y, z), uraeus(x, y, z), disc(x, y, z), discMount(x, y, z), plumeF(x, y, z));
  const headF: F = (x, y, z) => {
    let d = HB(x, y, z);
    d = smax(d, -Math.min(nostrils[0](x, y, z), nostrils[1](x, y, z)), 0.01);
    return Math.min(d, upperTeeth(x, y, z), regalia(x, y, z));
  };
  const hbox: [V, V] = [hw([-0.5, -0.3, -0.5]), hw([0.5, 1.3, 1.8])];
  rast(head, hbox, headF, (x, y, z, n) => {
    if (upperTeeth(x, y, z) < 0.01) return tone(TOOTH, n, 0.1);
    const dr = regalia(x, y, z);
    if (dr < 0.012) {
      if (disc(x, y, z) < 0.012) {
        const r = Math.hypot(x - DC[0], y - DC[1]);
        if (z > DC[2] + 0.02 && r < 0.14) return r < 0.06 ? DISC.core : r < 0.1 ? DISC.hi : DISC.base;
        return frac(Math.atan2(y - DC[1], x - DC[0]) * 2.6) < 0.2 ? GOLD.sh : tone(GOLD, n, 0.12);
      }
      if (plumeF(x, y, z) < 0.012) {
        const pl = plumes[x > 0 ? 0 : 1];
        const [t, u] = pl.at(x, y, z);
        const seg = t * 8.5, k = Math.floor(seg);
        if (frac(seg) < 0.14) return k & 1 ? LAPIS.dk : GOLD.dk;
        if (Math.abs(u) < VS * 0.6) return k & 1 ? LAPIS.sh : GOLD.sh; // the quill
        return k & 1 ? tone(LAPIS, n, 0.1) : tone(GOLD, n, 0.12);
      }
      if (uraeus(x, y, z) < 0.012) return y > N[1] + 0.4 ? tone(LAPIS, n, 0.1) : tone(GOLD, n, 0.15);
      // the band: a braided gold circlet
      return braid(Math.atan2(x, z - N[2]) * 0.35, ((y - (N[1] + 0.25)) / 0.05) * 1.0, n, 0.055);
    }
    const ds = snout.f(x, y, z);
    // turret rims and lids catch the light
    for (const s of [1, -1]) {
      const e = eyeC(s);
      const r = Math.hypot(x - e[0], y - e[1], z - e[2]);
      if (r < EYE_R + 0.045 && y > e[1] - 0.03) return r < EYE_R + 0.025 ? OLIVE.sh : tone(OLIVE, n, 0.2);
    }
    if (Math.min(nostrils[0](x, y, z), nostrils[1](x, y, z)) < 0.02) return OLIVE.dk;
    if (ds < 0.02 || mound(x, y, z) < 0.02) {
      const [t, u, v] = snout.at(x, y, z);
      // the lip line and the pale palate under the snout
      if (v < -Hu(t) * 0.72) return Math.abs(u) < Wu(t) - 0.03 ? tone(MOUTH, n, 0.1) : OLIVE.dk;
      const c = tone(OLIVE, n, 0.06);
      if (n[1] > 0.55) {
        // the snout top: rugose plates
        const [e] = facets(x * 1.0, y * 0.4, z * 1.0, 0.075);
        return e < 0.011 ? dn(OLIVE, c) : c;
      }
      const k = scaleCell(z, y, 0.07, 0.05, VS);
      return k === 1 ? dn(OLIVE, c) : c;
    }
    if (cranF(x, y, z) < 0.02 && n[1] > 0.5) {
      // the skull table: big sculptured plates
      const c = tone(OLIVE, n, 0.04);
      const [e] = facets(x, y * 0.3, z, 0.1);
      return e < 0.012 ? dn(OLIVE, c) : c;
    }
    if (y < N[1] - 0.04) {
      const c = tone(BELLY, n, 0.04);
      return frac(z / 0.07) < 0.3 ? dn(BELLY, c) : c;
    }
    const c = tone(OLIVE, n, 0.04);
    const k = scaleCell(z, y, 0.08, 0.06, VS);
    return k === 1 ? dn(OLIVE, c) : c;
  }, (c) => (GOLDS.has(c) ? METAL_FL : c === DISC.core || c === DISC.hi || c === DISC.base ? GLOW : 0));
  for (const f of sockets) carve(head, hbox, f);

  // ---------------------------------------------------------------- jaw: the long lower jaw and its teeth (sculpted open when enraged)
  const OPEN = enraged ? 0.42 : 0;
  const jaw = rb.pm('jaw', 'head', JAW_HINGE);
  const JL = toLocal(JAW_HINGE, [OPEN, 0, 0]);
  const J = (f: F): F => (x, y, z) => {
    const q = add(JL(x, y, z), JAW_HINGE);
    return f(q[0], q[1], q[2]);
  };
  const SL0 = hw([0, -0.02 - 0.08, 0.14]), SL1 = hw([0, 0.06 - 0.1 - 0.045 + 0.022, 1.6]);
  const Wl = (t: number) => (0.3 - 0.17 * sstep(0, 0.85, t) + 0.035 * sstep(0.8, 1, t)) * 0.99;
  const Hl = (t: number) => lerp(0.09, 0.045, t);
  const lower = loft([SL0, SL1], Wl, Hl, { n: 2.4 });
  const cl = (t: number): V => L3(SL0, SL1, t);
  const lowerT: F[] = [];
  for (let i = 0; i < 13; i++) {
    const t = 0.13 + i * 0.066;
    const big = i === 3 ? 1.5 : i === 8 ? 1.2 : 1;
    for (const s of [1, -1]) {
      const c = cl(t);
      const b: V = [s * (Wu(t + 0.01) + 0.004), c[1] + Hl(t) - 0.01, c[2]];
      lowerT.push(capF(b, add(b, [s * 0.01, 0.07 * big, 0.008]), 0.022 * big, 0.005));
    }
  }
  const lowerTeeth = Un(0, lowerT);
  const retro = ellF(hw([0, -0.1, 0.06]), [0.22, 0.1, 0.12]);
  const jawF: F = (x, y, z) => Math.min(smin(lower.f(x, y, z), retro(x, y, z), 0.06), lowerTeeth(x, y, z));
  rast(jaw, [hw([-0.5, -0.75, -0.2]), hw([0.5, 0.3, 1.85])], J(jawF), (x, y, z, n) => {
    const q = add(JL(x, y, z), JAW_HINGE);
    if (lowerTeeth(q[0], q[1], q[2]) < 0.01) return tone(TOOTH, n, 0.1);
    const [t, u, v] = lower.at(q[0], q[1], q[2]);
    if (v > Hl(t) * 0.55 && Math.abs(u) > Wl(t) - 0.05) return OLIVE.dk; // the lip line in shadow
    if (v > Hl(t) * 0.7 && Math.abs(u) < Wl(t) - 0.03) return Math.abs(u) < VS * 0.6 ? MOUTH.sh : Math.abs(u) > Wl(t) - 0.06 ? OLIVE.dk : tone(MOUTH, n, 0.1); // the tongue bed
    if (v < -Hl(t) * 0.3) {
      // the throat: transverse pale scale rows
      const c = tone(BELLY, n, 0.06);
      return frac((q[2] - N[2]) / 0.07) < 0.28 ? dn(BELLY, c) : c;
    }
    const c = tone(OLIVE, n, 0.04);
    const k = scaleCell(q[2], q[1], 0.07, 0.05, VS);
    return k === 1 ? dn(OLIVE, c) : c;
  });

  // ---------------------------------------------------------------- eyes: yellow (enraged: red-lit) with a vertical slit
  for (const s of [1]) {
    const ec = eyeC(s);
    const eye = rb.pm('eye_l', 'head', ec);
    const look = nrm([s * 0.55, 0.12, 0.83]);
    rast(eye, boxAround(ec, EYE_R + 0.05), ellF(ec, [EYE_R, EYE_R, EYE_R]), (x, y, z) => {
      const d = nrm(sub([x, y, z], ec));
      const f = d[0] * look[0] + d[1] * look[1] + d[2] * look[2];
      if (f < 0.25) return EYE.ring;
      const side = nrm([look[2], 0, -look[0]]);
      const sx = d[0] * side[0] + d[2] * side[2];
      if (Math.abs(sx) < 0.2 && Math.abs(d[1] - look[1] * f) < 0.7) return 0x140c04;
      if (d[1] > 0.6 && sx * s < -0.15 && f > 0.5) return 0xffffff; // the light catch
      return f > 0.7 ? EYE.iris : EYE.irisD;
    }, (c) => (c === 0x140c04 ? VF.SOLID : GLOW));
    // the heavy bony lid ridge over the turret (expressions tilt it)
    const brow = rb.pm('brow_l', 'head', add(ec, [0, EYE_R * 0.6, 0]));
    const bf = capF(add(ec, [s * 0.07, EYE_R + 0.02, -0.06]), add(ec, [-s * 0.07, EYE_R + 0.035, 0.07]), 0.04, 0.032);
    rast(brow, boxAround(ec, 0.25), bf, (x, y, z, n) => {
      const c = tone(OLIVE, n, 0.1);
      return frac((x + z) / 0.05) < 0.3 ? dn(OLIVE, c) : c;
    });
  }

  // ---------------------------------------------------------------- arms: thick scaly arms, clawed hands
  {
    const arm = rb.pm('arm_l', 'torso', S);
    const armF = Un(0.07, [ellF(add(S, [0.04, 0.04, 0]), [0.28, 0.27, 0.28]), capF(S, E, 0.24, 0.19), ellF(L3(S, E, 0.4), [0.22, 0.27, 0.21])]);
    // a shoulder shield of three big osteoderms
    const shield: F[] = [];
    for (let k = 0; k < 3; k++) shield.push(ellF(add(S, [0.1 + k * 0.02, 0.2 - k * 0.12, 0.02 - k * 0.04]), [0.2 - k * 0.02, 0.07, 0.17 - k * 0.02], [0, 0, -0.5 - k * 0.15]));
    const SH = Un(0.01, shield);
    rast(arm, bbox([S, E], 0.45), (x, y, z) => Math.min(armF(x, y, z), SH(x, y, z)), (x, y, z, n) => {
      if (SH(x, y, z) < 0.012 && armF(x, y, z) > 0.0) {
        if (enraged && y > S[1] + 0.04) return WOUND.deep;
        const c = tone(OLIVE, n, 0.08);
        return Math.abs(z - S[2]) < VS * 0.7 ? OLIVE.hi : c;
      }
      return limbSkin([x, y, z], S, E, n);
    }, fl);
    const fore = rb.pm('fore_l', 'arm_l', E);
    const foreF = Un(0.06, [ellF(E, [0.2, 0.2, 0.2]), capF(E, WR, 0.19, 0.15), ellF(L3(E, WR, 0.35), [0.19, 0.2, 0.18])]);
    // the open left hand: a broad palm, four thick clawed fingers spread
    const palm = ellF(add(WR, [0.02, -0.1, 0.03]), [0.1, 0.12, 0.08]);
    const fingers: F[] = [], claws: F[] = [];
    for (let k = 0; k < 4; k++) {
      const a = -0.6 + k * 0.42;
      const b = add(WR, [0.03 + Math.sin(a) * 0.05, -0.2, 0.03 + Math.cos(a) * 0.06]);
      const m = add(b, [Math.sin(a) * 0.06, -0.1, Math.cos(a) * 0.08]);
      const tp = add(m, [Math.sin(a) * 0.03, -0.06, Math.cos(a) * 0.07]);
      fingers.push(capF(b, m, 0.045, 0.038), capF(m, tp, 0.038, 0.03));
      claws.push(capF(tp, add(tp, [Math.sin(a) * 0.02, -0.05, Math.cos(a) * 0.04]), 0.025, 0.005));
    }
    const thumb = capF(add(WR, [-0.06, -0.1, 0.06]), add(WR, [-0.1, -0.18, 0.16]), 0.045, 0.034);
    const HF = Un(0.03, [palm, thumb, ...fingers]), CL = Un(0, claws);
    rast(fore, bbox([E, WR, add(WR, [0, -0.4, 0.2])], 0.36), (x, y, z) => Math.min(foreF(x, y, z), HF(x, y, z), CL(x, y, z)), (x, y, z, n) => {
      if (CL(x, y, z) < 0.01) return tone(TOOTH, n, -0.1);
      if (HF(x, y, z) < 0.01 && foreF(x, y, z) > 0.01) {
        const c = tone(OLIVE, n, 0.05);
        return frac((y - WR[1]) / 0.05) < 0.3 ? dn(OLIVE, c) : c;
      }
      return limbSkin([x, y, z], E, WR, n);
    }, fl);
  }

  // ---------------------------------------------------------------- legs: thick, bent, wide-set; webbed four-toed feet
  {
    const th = rb.pm('thigh_l', 'pelvis', H);
    const thF = Un(0.08, [ellF(H, [0.3, 0.3, 0.3]), capF(H, K, 0.3, 0.22), ellF(add(L3(H, K, 0.4), [0.04, 0, 0.04]), [0.3, 0.34, 0.3])]);
    rast(th, bbox([H, K], 0.5), thF, (x, y, z, n) => limbSkin([x, y, z], H, K, n));
    const sh = rb.pm('shin_l', 'thigh_l', K);
    const shF = Un(0.07, [ellF(K, [0.22, 0.22, 0.22]), capF(K, A, 0.21, 0.16), ellF(add(L3(K, A, 0.32), [0, 0, -0.06]), [0.2, 0.26, 0.2])]);
    const heel = ellF(add(A, [0, -0.1, 0.0]), [0.17, 0.13, 0.2]);
    const toes: F[] = [], toeClaws: F[] = [], web: F[] = [];
    const tips: V[] = [];
    for (let k = 0; k < 4; k++) {
      const a = -0.35 + k * 0.26;
      const b = add(A, [Math.sin(a) * 0.1, -0.14, 0.12]);
      const tp = add(A, [Math.sin(a) * 0.32, -0.19, 0.5 + (k === 1 || k === 2 ? 0.06 : 0)]);
      tips.push(tp);
      toes.push(capF(b, tp, 0.07, 0.045));
      toeClaws.push(capF(tp, add(tp, [Math.sin(a) * 0.02, -0.035, 0.08]), 0.032, 0.006));
    }
    for (let k = 0; k < 3; k++) web.push(capF(L3(add(A, [0, -0.17, 0.2]), tips[k], 0.6), L3(add(A, [0, -0.17, 0.2]), tips[k + 1], 0.6), 0.02, 0.02));
    const FT = Un(0.05, [heel, ...toes, ...web]), TC = Un(0, toeClaws);
    rast(sh, bbox([K, A, add(A, [0, -0.25, 0.65])], 0.42), (x, y, z) => Math.max(Math.min(shF(x, y, z), FT(x, y, z), TC(x, y, z)), -y), (x, y, z, n) => {
      if (TC(x, y, z) < 0.01) return tone(TOOTH, n, -0.1);
      if (FT(x, y, z) < 0.01 && y < A[1] - 0.02) {
        const c = tone(OLIVE, n, 0.05);
        return frac(z / 0.06) < 0.3 ? dn(OLIVE, c) : c;
      }
      return limbSkin([x, y, z], K, A, n);
    });
  }

  rb.mirrorLR();

  // ---------------------------------------------------------------- tail: a laterally flattened loft with a double crest that merges into one
  {
    const tl = loft(TP, (t) => lerp(0.4, 0.05, Math.pow(t, 0.9)), (t) => lerp(0.42, 0.1, t), { ref: [-1, 0, 0], n: 2.3 });
    const seg: number[] = [0];
    for (let i = 1; i < TP.length; i++) seg.push(seg[i - 1] + Math.hypot(...sub(TP[i], TP[i - 1])));
    const Lt = seg[seg.length - 1];
    const cut = [0, seg[1] / Lt, seg[2] / Lt, seg[3] / Lt, 2];
    const Ht = (t: number) => lerp(0.42, 0.1, t);
    const crest: F = (x, y, z) => {
      const [t, u, v] = tl.at(x, y, z);
      const top = Ht(t);
      if (v < top * 0.4 || t > 0.97) return 0.2;
      const uc = t < 0.5 ? 0.13 * (1 - t / 0.5) : 0;
      const spike = 0.11 * (1 - 0.65 * t) * (1 - frac((t * Lt) / 0.15));
      return Math.max(Math.abs(Math.abs(u) - uc) - 0.03 * (1 - 0.4 * t), v - (top + spike));
    };
    const TF: F = (x, y, z) => Math.min(tl.f(x, y, z), crest(x, y, z));
    for (let i = 0; i < 4; i++) {
      const part = rb.pm('tail' + (i + 1), i === 0 ? 'pelvis' : 'tail' + i, TP[i]);
      rast(part, bbox(TP, 0.62), TF, (x, y, z, n) => {
        const [t, u, v] = tl.at(x, y, z);
        const ring = frac((t * Lt) / 0.105);
        const c = tone(OLIVE, n, 0.04);
        if (crest(x, y, z) < 0.012 && v > Ht(t) * 0.85) return v > Ht(t) + 0.04 ? OLIVE.hi : ring < 0.3 ? OLIVE.dk : OLIVE.lt;
        if (v < -Ht(t) * 0.45) {
          const b = tone(BELLY, n, 0.04);
          return ring < 0.28 ? dn(BELLY, b) : b;
        }
        if (ring < 0.22) return dn(OLIVE, c);
        if (Math.abs(v) < VS * 0.7) return dn(OLIVE, c); // the lateral seam
        void u;
        return c;
      }, 0, (x, y, z) => {
        const t = tl.at(x, y, z)[0];
        return t >= cut[i] && t < cut[i + 1];
      });
    }
  }

  // ---------------------------------------------------------------- the glaive (right hand)
  {
    const HR: V = [-WR[0], WR[1], WR[2]];
    // the mirrored open hand gives way to the fist that grips the shaft
    carve(rb.sc('fore_r'), [add(HR, [-0.45, -0.6, -0.45]), add(HR, [0.45, 0.0, 0.6])], (x, y, z) => Math.max(Math.hypot(x - HR[0], y - HR[1], z - HR[2]) - 0.42, y - (HR[1] - 0.04)));
    const dir = nrm([0, 1, 0.12]);
    const B0 = add(add(HR, mul(dir, -1.55)), [0, 0, 0.05]), B1 = add(HR, mul(dir, 1.75));
    const wp = rb.pm('weapon', 'fore_r', HR);
    const shaft = capF(B0, B1, 0.042, 0.04);
    const ferrule = capF(add(B0, mul(dir, 0.12)), add(B0, mul(dir, -0.08)), 0.05, 0.02);
    // the crocodile-head socket biting the blade
    const sockC = add(B1, mul(dir, 0.04));
    const sock = Un(0.03, [ellF(sockC, [0.075, 0.1, 0.09]), capF(add(sockC, [0, 0.03, 0.04]), add(sockC, [0, 0.0, 0.2]), 0.06, 0.035)]);
    // the blade: rises and sweeps forward, a wide belly, the edge on the front
    const bp: V[] = [add(B1, mul(dir, 0.06)), add(B1, [0, 0.42, 0.08]), add(B1, [0, 0.82, 0.24]), add(B1, [0, 1.06, 0.46])];
    const blade = loft(bp, () => 0.02, (t) => (0.07 + 0.08 * Math.sin(Math.min(1, t * 1.25) * Math.PI)) * (t > 0.85 ? (1 - t) / 0.15 + 0.08 : 1), { ref: [-1, 0, 0], n: 2.2 });
    const bladeF: F = (x, y, z) => blade.f(x, y, z);
    // the grip: a lapis wrap above and below the fist
    const hands = Un(0.03, [ellF(add(HR, [0, -0.08, 0.02]), [0.12, 0.14, 0.11]), ...[0, 1, 2, 3].map((k) => capF(add(HR, [0.07, -0.02 - k * 0.055, -0.04]), add(HR, [-0.04, -0.02 - k * 0.055, 0.08]), 0.04, 0.036))]);
    const WF: F = (x, y, z) => Math.min(shaft(x, y, z), ferrule(x, y, z), sock(x, y, z), bladeF(x, y, z), hands(x, y, z));
    rast(wp, bbox([B0, B1, bp[3], HR], 0.3), WF, (x, y, z, n) => {
      if (hands(x, y, z) < 0.012 && shaft(x, y, z) > 0.004) {
        const c = tone(OLIVE, n, 0.05);
        return frac((y - HR[1]) / 0.055) < 0.25 ? dn(OLIVE, c) : c;
      }
      if (bladeF(x, y, z) < 0.012) {
        const [t, , v] = blade.at(x, y, z);
        const hw2 = 0.07 + 0.08 * Math.sin(Math.min(1, t * 1.25) * Math.PI);
        const c = tone(GOLD, n, 0.14);
        if (v > hw2 * 0.72) return GOLD.hi; // the honed edge
        if (Math.abs(v - hw2 * 0.55) < VS * 0.6) return GOLD.dk; // the engraved edge line
        if (Math.abs(v + hw2 * 0.15) < hw2 * 0.18 && t > 0.1 && t < 0.8) return tone(LAPIS, n, 0.1); // the lapis channel
        return c;
      }
      if (sock(x, y, z) < 0.012) {
        const c = tone(GOLD, n, 0.12);
        return frac((x + y + z) / 0.04) < 0.25 ? dn(GOLD, c) : c;
      }
      if (ferrule(x, y, z) < 0.012) return hammered(x, y, z, n, 0.05);
      // the shaft: ebony, gold rings, a lapis wrap round the grip
      const s = (y - B0[1]) / dir[1];
      const g = Math.abs(y - HR[1]);
      if (g < 0.34 && g > 0.16) return frac((y + Math.atan2(x - HR[0], z - HR[2]) * 0.02) / 0.05) < 0.5 ? tone(LAPIS, n, 0.1) : LAPIS.dk;
      if (frac(s / 0.4) < 0.09) return tone(GOLD, n, 0.15);
      const c = tone(EBONY, n, 0.1);
      return frac(s / 0.12) < 0.15 ? dn(EBONY, c) : c;
    }, fl);
    rb.sockM('blade_tip', 'weapon', bp[3]);
  }

  // ---------------------------------------------------------------- sockets, meta
  const mouthAt = hw([0, -0.04, 1.2]);
  rb.sockM('mouth', 'jaw', mouthAt);
  rb.sockM('cape_anchor', 'torso', [0, 3.05, -0.2]);
  rb.sockM('head_top', 'head', hw([0, 1.18, -0.22]));
  rb.sockM('eye_l', 'head', eyeC(1));
  rb.sockM('eye_r', 'head', eyeC(-1));
  let top = 0;
  for (const p of rb.parts)
    if (p.name !== 'weapon') p.model.forEach((_x, y) => void (top = Math.max(top, (y + 1) * VS)));
  const exprs = bossExpressions(0.45);
  if (enraged) for (const k of Object.keys(exprs)) exprs[k].jaw = Math.max(exprs[k].jaw, 0.12);
  return rb.build({
    height: +top.toFixed(2),
    radius: 1.25,
    kind: 'nile_crocodile',
    boss: true,
    eyes: 'voxel',
    headY: eyeC(1)[1],
    hit: [
      { node: 'head', r: 0.46, part: 'head', weak: 1.5, offset: sub(hw([0, 0.18, 0.26]), N) },
      { node: 'head', r: 0.3, part: 'head', weak: 1.5, offset: sub(hw([0, 0.06, 1.0]), N) },
      { node: 'torso', r: 0.9, part: 'torso', offset: sub([0, 2.55, 0.4], W) },
      { node: 'pelvis', r: 0.68, part: 'pelvis', offset: sub([0, 1.5, -0.1], P) },
      { node: 'tail1', r: 0.42, part: 'tail', offset: sub(L3(TP[0], TP[1], 0.5), TP[0]) },
      { node: 'tail2', r: 0.34, part: 'tail', offset: sub(L3(TP[1], TP[2], 0.5), TP[1]) },
    ],
    defaultExpression: enraged ? 'enraged' : 'angry',
    expressions: exprs,
  });
}
