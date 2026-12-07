// CLEOPATRA, AVATAR OF RA (wave 75 of the Nile): a tall, graceful queen, about 3 m to the crown of
// her head and 3.7 m to the corona of her sun disc, on the SDF kit (enemies/sdf.ts, CB from
// enemies/critterKit.ts): the body at 1/44 m, the veiled head at 1/52 m, the crown, hands and
// feet at 1/64 m.
// She is veiled head to foot in ivory silk (her face is sunlight, docs/LORE.md): the face is only a
// shape under the silk, a thin seam of warm light where the veil crosses the eyes. What little of
// her body shows (hands, feet) is shadow, like every human in dustUP, so the gold reads against it.
// Regalia, all designed texture (CONTRACT.md rule 4):
//  - a gold vulture crown: the vulture's body over the crown of the hood, feathered wings in rows of
//    gold with lapis, carnelian and turquoise tips wrapping the temples, its head at the brow beside
//    the rearing uraeus (ruby eyes, a jewelled hood); a modius, lyre horns and the sun disc with a
//    corona of rays (sun_disc, rays);
//  - a broad usekh collar in bead rows with drop pendants, a sun pectoral over the heart;
//  - a crossover bodice in fine knife pleats, a gold girdle with a winged-sun clasp, a floor-length
//    plissé gown in big folds and fine pleats, a hem of gold bands and a lotus frieze;
//  - a faience bead-net apron (its own part), bell sleeves with gold hems, vulture-wing armlets,
//    cuffs, rings and gilded nails; feet en pointe with gold anklets.
// The simulated silk (veil, sleeve streamers, sash ribbons, skirt panels) is added by the boss.
// Rig (authored in place; faces +Z, left +X):
//   pelvis (root) → torso → head → crown → cobra, sun_disc → rays
//   torso → arm_l → fore_l → hand_l → fing_l, thumb_l (and _r)
//   pelvis → skirt → skirt_lo → foot_l / foot_r · pelvis → apron
import { type F, type Paint, type V, Un, add, capF, clamp, dot, ellF, frac, L3, lerp, lit, loft, mul, nrm, shd, smin, sstep, sub, tex, tone } from '../enemies/sdf';
import { GOLD, LAPIS, CARN, hammered, scaleCell } from '../nile/sdfBoss';
import { CB, tubeF, R5 } from '../enemies/critterKit';
import type { RigSpec } from '../../../engine/voxel/Rig';
import { cutRast, pleat, beadAt, flagsBy, TURQ, INK, type CutBone } from './courtKit';

const VS = 1 / 44;
const HVS = 1 / 64;
const SILK = R5(0xfffaee, 0xf7eedb, 0xeadcc0, 0xcdb894, 0x8e7a5a);
const SUN = { core: 0xfff4d0, hi: 0xffd880, base: 0xf7a840, dk: 0xc8641c };
const RUBY = 0xff3a24;
const MET = new Set<number>([GOLD.hi, GOLD.lt, GOLD.base, GOLD.sh, GOLD.dk]);
const flOf = flagsBy(MET, new Set([SUN.core, SUN.hi, RUBY]), new Set([SUN.base, SUN.dk]));

// ---------------------------------------------------------------------------- landmarks (metres)
export const CLEO = {
  pelvis: [0, 1.62, 0] as V,
  torso: [0, 1.9, 0] as V,
  head: [0, 2.5, -0.01] as V,
  crown: [0, 2.95, 0] as V,
  cobra: [0, 2.94, 0.13] as V,
  disc: [0, 3.3, -0.11] as V,
  sh: [0.27, 2.43, -0.02] as V,
  el: [0.38, 1.96, -0.04] as V,
  wr: [0.45, 1.53, 0.02] as V,
  skirt: [0, 1.45, 0] as V,
  knee: [0, 0.86, 0.0] as V,
  foot: [0.075, 0.26, 0.03] as V,
  heart: [0, 2.16, 0.02] as V,
  height: 3.0,
};
const ARM_DIR = nrm(sub(CLEO.wr, CLEO.el));
const KN: V = add(CLEO.wr, mul(ARM_DIR, 0.15));
const TB: V = add(add(CLEO.wr, mul(ARM_DIR, 0.045)), [0, 0, 0.03]);
const fx = (p: V, s: number): V => [p[0] * s, p[1], p[2]];

function build(): RigSpec {
  const P = CLEO;
  const cb = new CB('cleopatra', VS);
  cb.p('pelvis', undefined, P.pelvis);
  cb.p('torso', 'pelvis', P.torso);
  cb.p('head', 'torso', P.head, 1 / 52);
  cb.p('crown', 'head', P.crown, HVS);
  cb.p('cobra', 'crown', P.cobra, HVS);
  cb.p('sun_disc', 'crown', P.disc, HVS);
  cb.p('rays', 'sun_disc', P.disc, HVS);
  cb.p('skirt', 'pelvis', P.skirt);
  cb.p('skirt_lo', 'skirt', P.knee);
  cb.p('apron', 'pelvis', [0, 1.84, 0.12]);
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    cb.p('arm' + sf, 'torso', fx(P.sh, s));
    cb.p('fore' + sf, 'arm' + sf, fx(P.el, s));
    cb.p('hand' + sf, 'fore' + sf, fx(P.wr, s), HVS);
    cb.p('fing' + sf, 'hand' + sf, fx(KN, s), HVS);
    cb.p('thumb' + sf, 'hand' + sf, fx(TB, s), HVS);
    cb.p('foot' + sf, 'skirt_lo', fx(P.foot, s), HVS);
  }

  // ================================================================== bodice and gown
  const torsoF: F[] = [
    ellF([0, 2.2, -0.01], [0.185, 0.24, 0.128]), // ribcage
    ellF([0, 2.37, -0.02], [0.235, 0.08, 0.112]), // shoulder line
    ellF([0, 1.9, 0.0], [0.136, 0.12, 0.104]), // waist
    ellF([0, 1.74, 0.015], [0.17, 0.11, 0.125]),
    ellF([0, 1.6, -0.02], [0.24, 0.16, 0.165]), // hips
    capF([0, 2.38, -0.012], [0, 2.62, 0.012], 0.06, 0.054), // neck
  ];
  for (const s of [1, -1]) torsoF.push(ellF([s * 0.088, 2.16, 0.072], [0.084, 0.076, 0.07]), ellF([s * 0.26, 2.41, -0.02], [0.072, 0.072, 0.072]), ellF([s * 0.09, 1.58, -0.08], [0.12, 0.14, 0.11]));
  const BOD = Un(0.065, torsoF);
  const gT = (y: number) => clamp((1.62 - y) / 1.46, 0, 1);
  const gR = (y: number): V => {
    const t = gT(y);
    return [0.25 + 0.04 * t + 0.15 * t * t * t, 0.18 + 0.05 * t + 0.14 * t * t * t, -0.02 + 0.018 * Math.sin(t * Math.PI)];
  };
  const hemY = (a: number) => 0.15 + 0.04 * Math.sin(3 * a + 0.6) + 0.018 * Math.sin(7 * a + 1.3);
  const foldA = (a: number, t: number) => 0.6 * Math.sin(9 * a + 1.2 * t) + 0.4 * Math.sin(5 * a - 0.8 * t + 1.0);
  const amp = (t: number) => 0.003 + 0.028 * Math.pow(t, 1.4);
  const GOWN: F = (x, y, z) => {
    if (y > 1.7) return 0.2;
    const [rx, rz, zc] = gR(y), t = gT(y);
    const a = Math.atan2(x, z - zc);
    const q = Math.hypot(x / rx, (z - zc) / rz), mm = Math.min(rx, rz);
    let d = (q - 1) * mm - foldA(a, t) * amp(t);
    d = Math.max(d, hemY(a) - y);
    if (y < 0.3) d = Math.max(d, -((q - 1) * mm + 0.03 + amp(t))); // hollow only near the hem
    return d;
  };
  const BODY: F = (x, y, z) => smin(BOD(x, y, z), GOWN(x, y, z), 0.06);
  const LOTUS = [LAPIS, TURQ, CARN];
  const gownPaint: Paint = (x, y, z, n) => {
    const a = Math.atan2(x, z);
    const hy = hemY(a);
    if (y < 0.31 && n[1] < -0.2 && Math.hypot(x, z) < 0.3) return SILK.dk; // the inside of the hem
    let c = tone(SILK, n, 0.05);
    if (y < 1.7) {
      const t = gT(y), fo = foldA(a, t);
      const r = Math.hypot(x, z);
      // hem: a gold band, the lotus frieze, a gold rule
      const v = (y - hy) / VS;
      if (v < 3) return tone(GOLD, n, 0.12);
      if (v < 12) {
        const U = (a * r) / VS, cell = Math.floor(U / 7), cu = U - cell * 7 - 3.5, vv = v - 3;
        const flower = cell % 2 === 0;
        const inMotif = flower ? Math.abs(cu) < 0.6 + vv * 0.42 && vv < 8 && !(vv > 5.5 && Math.abs(cu) < 1) : Math.abs(cu) < 1.4 - Math.abs(vv - 4) * 0.25 && vv > 1 && vv < 7;
        if (inMotif) return tone(LOTUS[((cell % 3) + 3) % 3], n, 0.05);
        if (vv < 1 && Math.abs(cu) < 0.6) return tone(LAPIS, n); // stems
        return c;
      }
      if (v < 14) return tone(GOLD, n, 0.12);
      if (fo < -0.55 && t > 0.15) c = shd(SILK, c);
      else if (fo > 0.6 && t > 0.15) c = lit(SILK, c);
      return tex(SILK, c, pleat(a * r, VS, 5));
    }
    // the bodice: a crossover wrap in diagonal knife pleats
    const dg = z > 0 ? x * (y > 2.0 ? 0.75 : -0.75) + y : x * 3 + y * 0.2;
    return tex(SILK, c, pleat(dg, VS, 4));
  };
  const bodyBones: CutBone[] = [
    { part: 'torso', a: [0, 1.93, 0], b: [0, 2.7, 0], r: 1 },
    { part: 'pelvis', a: [0, 1.47, 0], b: [0, 1.93, 0], r: 1 },
    { part: 'skirt', a: [0, 0.86, 0], b: [0, 1.47, 0], r: 1 },
    { part: 'skirt_lo', a: [0, 0, 0], b: [0, 0.86, 0], r: 1 },
  ];
  cutRast(cb, VS, [[-0.58, 0.08, -0.5], [0.58, 2.66, 0.46]], BODY, gownPaint, flOf, bodyBones);

  // girdle with a winged-sun clasp
  const girdle: F = (x, y, z) => Math.max(BOD(x, y, z) - 0.014, Math.abs(y - 1.855 + z * 0.08) - 0.024);
  const clC: V = [0, 1.85, 0.12];
  const clasp: F = (x, y, z) => {
    const disc = Math.hypot(x, y - clC[1]) - 0.034;
    const ax = Math.abs(x);
    const wing = Math.max(ax - 0.14, Math.abs(y - clC[1] - 0.006 + ax * 0.14) - (0.02 - ax * 0.08));
    return Math.max(Math.min(disc, wing), Math.abs(z - clC[2] - 0.004) - 0.012);
  };
  cutRast(cb, VS, [[-0.22, 1.78, -0.18], [0.22, 1.94, 0.18]], (x, y, z) => Math.min(girdle(x, y, z), clasp(x, y, z)), (x, y, z, n) => {
    if (clasp(x, y, z) < VS * 0.7) {
      if (Math.hypot(x, y - clC[1]) < 0.024) return SUN.base;
      const f = Math.floor(Math.abs(x) / (VS * 2));
      return f % 3 === 0 ? tone(GOLD, n, 0.15) : f % 3 === 1 ? tone(TURQ, n) : tone(LAPIS, n);
    }
    const v = y - 1.855 + z * 0.08;
    return Math.abs(v) > 0.016 ? shd(GOLD, tone(GOLD, n, 0.1)) : frac(Math.atan2(x, z) * 5) < 0.5 ? tone(LAPIS, n) : tone(CARN, n);
  }, flOf, [bodyBones[1]]);

  // usekh collar over the chest, shoulders and back; a sun pectoral over the heart
  {
    const cR = (x: number, z: number) => Math.hypot(x, (z + 0.01) * 1.2);
    const r0 = 0.1, r1 = 0.29;
    const col: F = (x, y, z) => Math.max(BOD(x, y, z) - 0.016, r0 - cR(x, z), cR(x, z) - r1, 2.2 - y);
    const ROWS = [GOLD, LAPIS, GOLD, CARN, TURQ, GOLD, LAPIS, CARN, GOLD, TURQ, GOLD];
    const pc: V = [0, 2.13, 0.165];
    const pect: F = (x, y, z) => {
      const disc = Math.max(Math.hypot(x, y - pc[1]) - 0.05, Math.abs(z - pc[2]) - 0.014);
      const wing = Math.max(Math.abs(x) - 0.12, Math.abs(y - pc[1] + 0.01 + Math.abs(x) * 0.25) - (0.024 - Math.abs(x) * 0.1), Math.abs(z - pc[2] + Math.abs(x) * 0.35) - 0.01);
      return Math.min(disc, wing);
    };
    cutRast(cb, VS, [[-0.4, 2.0, -0.3], [0.4, 2.56, 0.3]], (x, y, z) => Math.min(col(x, y, z), pect(x, y, z)), (x, y, z, n) => {
      if (pect(x, y, z) < VS * 0.7) {
        const r = Math.hypot(x, y - pc[1]);
        if (r < 0.032 && z > pc[2]) return r < 0.016 ? SUN.core : SUN.hi;
        if (r < 0.05) return r > 0.04 ? shd(GOLD, tone(GOLD, n)) : tone(CARN, n, 0.1);
        return frac(Math.abs(x) / (VS * 2)) < 0.5 ? tone(GOLD, n, 0.15) : tone(LAPIS, n);
      }
      const r = cR(x, z);
      const [row, gap] = beadAt(Math.atan2(x, z) * r, r - r0, VS, 1, 2);
      if (row >= ROWS.length - 1) return frac((Math.atan2(x, z) * r) / (VS * 3)) < 0.4 ? tone(GOLD, n, 0.12) : tone(CARN, n);
      const R = ROWS[clamp(row, 0, ROWS.length - 1)];
      const c = tone(R, n, 0.12);
      return gap && R !== GOLD ? shd(R, c) : c;
    }, flOf, [bodyBones[0]]);
  }

  // the faience bead net: a diamond lattice over the front of the gown, beads at the crossings
  {
    const lat = (x: number, y: number) => {
      const P2 = 0.07;
      const u = x / P2, v = (1.82 - y) / P2;
      return [Math.min(Math.abs(frac(u + v) - 0.5), Math.abs(frac(u - v) - 0.5)) * P2, Math.hypot(frac(u + v + 0.5) - 0.5, frac(u - v + 0.5) - 0.5) * P2] as [number, number];
    };
    const netF: F = (x, y, z) => {
      if (y > 1.83 || y < 0.98 || z < 0) return 0.1;
      const w = 0.09 + (1.82 - y) * 0.18;
      const [l, cx] = lat(x, y);
      const sh = Math.abs(BODY(x, y, z) - 0.016) - 0.012;
      return Math.max(sh, Math.min(l - 0.007, cx - 0.014), Math.abs(x) - w, 1.0 + Math.abs(x) * 0.6 - y);
    };
    cb.rast('apron', [[-0.3, 0.95, -0.05], [0.3, 1.85, 0.36]], netF, (x, y, _z, n) => {
      const [, cx] = lat(x, y);
      if (cx < 0.016) {
        const k = Math.floor(x / 0.07 + 100) + Math.floor((1.82 - y) / 0.07);
        return tone([TURQ, LAPIS, CARN][((k % 3) + 3) % 3], n, 0.1);
      }
      return tone(GOLD, n, 0.12);
    }, flOf);
  }

  // ================================================================== arms: cap sleeve, armlet, bell sleeve; shadow hands
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const S = fx(P.sh, s), E = fx(P.el, s), W = fx(P.wr, s), AD = fx(ARM_DIR, s);
    const up = Un(0.04, [capF(S, E, 0.066, 0.054), ellF(add(L3(S, E, 0.2), [0, 0, 0]), [0.07, 0.11, 0.07])]);
    const ua = nrm(sub(E, S));
    cb.rast('arm' + sf, [add(S, [-0.14, -0.55, -0.14]), add(S, [0.14, 0.12, 0.14])], up, (x, y, z, n) => {
      const t = dot(sub([x, y, z], S), ua) / 0.48;
      if (t > 0.42 && t < 0.56) {
        // a vulture-wing armlet: feather rows in gold and lapis
        if (Math.abs(t - 0.49) > 0.055) return tone(GOLD, n, 0.1);
        return frac(Math.atan2(z - S[2], x - S[0]) * 3.2) < 0.5 ? tone(LAPIS, n) : tone(GOLD, n, 0.15);
      }
      return tex(SILK, tone(SILK, n, 0.05), pleat(Math.atan2(z - S[2], x - S[0]) * 0.07, VS, 3));
    }, flOf);
    // bell sleeve: flares from the elbow and opens over the wrist, gold hem and a lapis band
    const tip = add(W, mul(AD, 0.05));
    const bell = capF(E, tip, 0.054, 0.108);
    const hollow = capF(add(W, mul(AD, -0.14)), add(tip, mul(AD, 0.06)), 0.03, 0.09);
    const sleeve: F = (x, y, z) => {
      const t = clamp(dot(sub([x, y, z], E), AD) / 0.48, 0, 1);
      const a = Math.atan2(z - E[2], x - E[0]);
      return Math.max(bell(x, y, z) - Math.sin(a * 6 + t * 2) * t * 0.009, -hollow(x, y, z));
    };
    cb.rast('fore' + sf, [add(E, [-0.2, -0.6, -0.2]), add(E, [0.2, 0.1, 0.25])], sleeve, (x, y, z, n) => {
      const t = dot(sub([x, y, z], E), AD) / dot(sub(tip, E), AD);
      if (t > 0.9) return tone(GOLD, n, 0.12);
      if (t > 0.82 && t < 0.87) return tone(LAPIS, n);
      const a = Math.atan2(z - E[2], x - E[0]);
      const c = Math.sin(a * 6 + t * 2) * t < -0.4 ? shd(SILK, tone(SILK, n)) : tone(SILK, n, 0.05);
      return tex(SILK, c, pleat(a * 0.09, VS, 3));
    }, flOf);
    // the hand: slender palm and long fingers in a dancer's soft curl; shadow skin, gold on it
    const roll = Math.atan2(AD[0], -AD[1]);
    const palmC = add(W, mul(AD, 0.075));
    const palm = Un(0.018, [ellF(palmC, [0.022, 0.078, 0.044], [0, 0, roll]), capF(add(W, mul(AD, -0.02)), add(W, mul(AD, 0.03)), 0.028, 0.03)]);
    const cuff = capF(add(W, mul(AD, -0.012)), add(W, mul(AD, 0.024)), 0.035, 0.035);
    cb.rast('hand' + sf, [add(W, [-0.1, -0.16, -0.1]), add(W, [0.1, 0.06, 0.1])], (x, y, z) => Math.min(palm(x, y, z), cuff(x, y, z)), (x, y, z, n) => {
      if (cuff(x, y, z) < HVS * 0.8 && palm(x, y, z) > -HVS) return frac(Math.atan2(z - W[2], x - W[0]) * 1.3) < 0.5 ? tone(GOLD, n, 0.12) : tone(TURQ, n);
      return tone(INK, n, 0.05);
    }, flOf);
    const KNs = fx(KN, s);
    const lens = [0.09, 0.105, 0.1, 0.08];
    const fingers: { f: F; b0: V; L: number; j: number }[] = [];
    for (let j = 0; j < 4; j++) {
      const zo = (j - 1.5) * 0.021;
      const b0 = add(KNs, [0, 0, zo]);
      const curl = 0.02 + j * 0.004, L = lens[j];
      const m1 = add(add(b0, mul(AD, L * 0.55)), [-s * curl * 0.5, 0, 0]);
      const t1 = add(add(b0, mul(AD, L)), [-s * curl, 0, zo * 0.15]);
      fingers.push({ f: Un(0.006, [capF(b0, m1, 0.013, 0.011), capF(m1, t1, 0.011, 0.008)]), b0, L, j });
    }
    cb.rast('fing' + sf, [add(KNs, [-0.16, -0.16, -0.1]), add(KNs, [0.16, 0.06, 0.1])], (x, y, z) => Math.min(...fingers.map((g) => g.f(x, y, z))), (x, y, z, n) => {
      let best = fingers[0], bd = 9;
      for (const g of fingers) {
        const d = g.f(x, y, z);
        if (d < bd) (bd = d), (best = g);
      }
      const tt = Math.hypot(...sub([x, y, z], best.b0)) / best.L;
      if (tt > 0.86) return tone(GOLD, n, 0.2); // gilded nails
      if ((best.j === 1 || best.j === 3) && tt > 0.2 && tt < 0.32) return tone(GOLD, n, 0.12); // rings
      return tone(INK, n, 0.05);
    }, flOf);
    const TBs = fx(TB, s);
    const t1 = add(add(TBs, mul(AD, 0.05)), [-s * 0.01, 0, 0.035]), t2 = add(t1, mul(nrm([AD[0] - s * 0.2, AD[1], 0.5]), 0.04));
    const th = Un(0.006, [capF(TBs, t1, 0.015, 0.012), capF(t1, t2, 0.012, 0.009)]);
    cb.rast('thumb' + sf, [add(TBs, [-0.1, -0.12, -0.06]), add(TBs, [0.1, 0.06, 0.12])], th, (x, y, z, n) => (Math.hypot(...sub([x, y, z], TBs)) > 0.08 ? tone(GOLD, n, 0.2) : tone(INK, n, 0.05)), flOf);
    // feet en pointe beneath the hem: shadow, gold anklets and a toe ring
    const ank: V = [s * 0.075, 0.24, 0.02], ball: V = [s * 0.08, 0.08, 0.075], toe: V = [s * 0.082, 0.015, 0.1];
    const ft = Un(0.016, [capF([s * 0.075, 0.38, 0.0], ank, 0.034, 0.028), capF(ank, ball, 0.03, 0.025), capF(ball, toe, 0.024, 0.013), ellF([s * 0.072, 0.21, -0.012], [0.026, 0.032, 0.028])]);
    const anklet = (x: number, y: number, z: number) => Math.max(ft(x, y, z) - 0.008, Math.abs(y - 0.255) - 0.014);
    cb.rast('foot' + sf, [[s * 0.075 - 0.1, -0.01, -0.1], [s * 0.075 + 0.1, 0.42, 0.16]], (x, y, z) => Math.min(ft(x, y, z), anklet(x, y, z)), (x, y, z, n) => {
      if (anklet(x, y, z) < HVS * 0.6) return Math.abs(y - 0.255) < 0.004 ? tone(CARN, n) : tone(GOLD, n, 0.12);
      if (Math.abs(y - 0.045) < 0.007) return tone(GOLD, n, 0.15);
      return tone(INK, n, 0.05);
    }, flOf);
  }

  // ================================================================== the head: a face under silk, hood and veil
  const face = Un(0.024, [
    ellF([0, 2.81, 0.0], [0.13, 0.165, 0.152]),
    ellF([0, 2.872, 0.106], [0.1, 0.03, 0.046]), // brow
    capF([0, 2.852, 0.142], [0, 2.772, 0.184], 0.022, 0.028), // nose
    ellF([0.068, 2.79, 0.1], [0.05, 0.045, 0.05]),
    ellF([-0.068, 2.79, 0.1], [0.05, 0.045, 0.05]), // cheeks
    ellF([0, 2.672, 0.115], [0.05, 0.042, 0.04]), // chin
    ellF([0, 2.93, -0.03], [0.125, 0.075, 0.125]),
  ]);
  const hood = Un(0.08, [ellF([0, 2.64, -0.1], [0.19, 0.3, 0.13]), capF([0.11, 2.86, -0.03], [0.22, 2.5, -0.05], 0.06, 0.11), capF([-0.11, 2.86, -0.03], [-0.22, 2.5, -0.05], 0.06, 0.11), capF([0, 2.64, 0.0], [0, 2.48, 0.0], 0.1, 0.13)]);
  const curtain: F = (x, y, z) => {
    if (y > 2.8 || y < 2.46) return 0.2;
    const t = (2.8 - y) / 0.34;
    const zf = 0.17 - t * 0.1, hw = 0.06 + t * 0.12;
    return Math.max(z - zf - Math.cos((x / hw) * 1.4) * 0.006, -0.02 - t * 0.04 - z, Math.abs(x) - hw);
  };
  const hoodFold = (x: number, y: number, z: number) => Math.sin(Math.atan2(x, z + 0.02) * 7 + 0.6) * sstep(2.95, 2.6, y);
  const inFace = (x: number, y: number, z: number) => z > 0.07 && y > 2.6 && Math.abs(x) < 0.11;
  const HEAD: F = (x, y, z) => {
    let d = smin(face(x, y, z) - 0.006, hood(x, y, z), 0.07);
    d = smin(d, curtain(x, y, z), 0.035);
    return inFace(x, y, z) ? d : d - hoodFold(x, y, z) * 0.012;
  };
  cb.rast('head', [[-0.32, 2.4, -0.32], [0.32, 3.06, 0.28]], HEAD, (x, y, z, n) => {
    // a seam of sunlight where the veil crosses the eyes
    if (z > 0.1 && Math.abs(y - 2.835) < 0.008 && Math.abs(x) < 0.08 && n[2] > 0.3) return Math.abs(x) < 0.05 ? SUN.hi : SUN.base;
    let c = tone(SILK, n, 0.06);
    if (!inFace(x, y, z)) {
      const hf = hoodFold(x, y, z);
      if (hf < -0.5) c = shd(SILK, c);
      else if (hf > 0.6) c = lit(SILK, c);
      return tex(SILK, c, pleat(Math.atan2(x, z + 0.02) * 0.18, 1 / 52, 4));
    }
    if (curtain(x, y, z) < HVS && y < 2.79) return tex(SILK, c, pleat(x, 1 / 52, 4)); // the veil's fall
    return c;
  }, flOf);

  // ================================================================== the crown: vulture cap, uraeus, modius, horns, sun disc
  {
    // the vulture cap is a shell over the hood: its wings sweep down the temples and the back,
    // the lower edge a jewelled diadem; it never covers the veiled face
    const yEdge = (x: number, z: number) => {
      const a = Math.abs(Math.atan2(x, z));
      return 2.875 - 0.2 * sstep(0.45, 1.25, a) + 0.06 * sstep(2.3, 3.1, a);
    };
    const capR: F = (x, y, z) => {
      const h = HEAD(x, y, z);
      return Math.max(h - 0.03, -(h + 0.05), yEdge(x, z) - y); // thick shell: its hidden inner face stays small
    };
    const vx = 0.034;
    const vHead = Un(0.012, [capF([vx, 2.875, 0.15], [vx, 2.905, 0.2], 0.022, 0.017), ellF([vx, 2.91, 0.212], [0.017, 0.015, 0.021])]);
    const beak = capF([vx, 2.912, 0.228], [vx, 2.896, 0.244], 0.01, 0.004);
    const tail = loft([[0, 2.86, -0.2], [0, 2.78, -0.235], [0, 2.7, -0.245]], (t) => lerp(0.05, 0.08, t), () => 0.014, { ref: [1, 0, 0], n: 3, N: 12 });
    const band = (x: number, y: number, z: number) => Math.max(capR(x, y, z) - 0.006, y - yEdge(x, z) - 0.03);
    // the modius: a short gold drum on the crown, a band of uraei engraved round it
    const mod = (x: number, y: number, z: number) => Math.max(Math.hypot(x, (z + 0.02) * 1.05) - 0.105, Math.abs(y - 3.05) - 0.035);
    const horns: { f: F; pts: V[] }[] = [];
    for (const s of [1, -1]) {
      const tb = tubeF([[s * 0.06, 3.04, -0.07], [s * 0.17, 3.1, -0.1], [s * 0.23, 3.22, -0.11], [s * 0.225, 3.4, -0.11], [s * 0.15, 3.53, -0.105]], 0.028, 0.008, 22);
      horns.push({ f: tb.f, pts: tb.pts });
    }
    const mount = capF([0, 3.04, -0.08], [0, 3.12, -0.12], 0.034, 0.028);
    const CROWN: F = (x, y, z) => Math.min(capR(x, y, z), vHead(x, y, z), beak(x, y, z), tail.f(x, y, z), band(x, y, z), mod(x, y, z), horns[0].f(x, y, z), horns[1].f(x, y, z), mount(x, y, z));
    cb.rast('crown', [[-0.3, 2.62, -0.28], [0.3, 3.6, 0.26]], CROWN, (x, y, z, n) => {
      if (beak(x, y, z) < HVS * 0.7) return tone(GOLD, n, 0.2);
      if (vHead(x, y, z) < HVS * 0.7) {
        if (Math.hypot(Math.abs(x - vx) - 0.013, y - 2.916, z - 0.214) < 0.006) return tone(LAPIS, n); // inlaid eye
        return hammered(x, y, z, n, 0.025);
      }
      if (band(x, y, z) < HVS * 0.7 && y - yEdge(x, z) < 0.03) {
        const a = Math.atan2(x, z), v = y - yEdge(x, z);
        return v > 0.008 && v < 0.022 ? [tone(LAPIS, n), tone(CARN, n), tone(TURQ, n)][((Math.floor(a * 9) % 3) + 3) % 3] : tone(GOLD, n, 0.15);
      }
      if (mod(x, y, z) < HVS * 0.7) {
        const a = Math.atan2(x, z + 0.02);
        if (Math.abs(y - 3.05) > 0.026) return shd(GOLD, tone(GOLD, n, 0.1));
        const U = (a * 0.105) / HVS, cu = frac(U / 6) * 6, v = (y - 3.025) / HVS;
        return Math.abs(cu - 3) < (v > 4 ? 1.6 : 0.6) && v > 0 && v < 6 ? tone(CARN, n) : tone(GOLD, n, 0.15); // a frieze of tiny uraei
      }
      if (horns[0].f(x, y, z) < HVS || horns[1].f(x, y, z) < HVS) return frac((y + Math.abs(x) * 0.5) / (HVS * 4)) < 0.25 ? GOLD.sh : tone(GOLD, n, 0.15); // ribbed horns
      if (mount(x, y, z) < HVS) return tone(GOLD, n, 0.1);
      // feathers: rows of scallops flowing back and down from the brow, gold with inlaid tips
      const t = tail.f(x, y, z) < HVS ? 1 : 0;
      const a = Math.atan2(x, z), r = 0.17;
      const along = t ? -y : -(y - yEdge(x, z));
      const across = t ? x : Math.abs(a) * r;
      const cell = scaleCell(across, along + 1, HVS * 5, HVS * 4, HVS, 0.5);
      const rowI = Math.floor((along + 1) / (HVS * 4));
      const c = tone(GOLD, n, 0.12);
      if (cell === 1) return GOLD.dk;
      if (cell === 2) return [tone(LAPIS, n), tone(CARN, n), tone(TURQ, n)][((rowI % 3) + 3) % 3];
      return c;
    }, flOf);
    cb.sock('veil_anchor', 'head', [0, 2.95, -0.11]);
  }
  // the uraeus: a rearing gold cobra with a jewelled hood and ruby eyes
  {
    const body = tubeF([[0, 3.0, -0.07], [0, 3.02, 0.05], [0, 2.955, 0.135], [0, 3.02, 0.165], [0, 3.1, 0.172], [0, 3.15, 0.182]], 0.013, 0.016, 26);
    const hoodC = (x: number, y: number, z: number) => Math.max((Math.hypot(x / 0.05, (y - 3.085) / 0.064) - 1) * 0.05, Math.abs(z - 0.168 + x * x * 2) - 0.009);
    const hd = ellF([0, 3.158, 0.19], [0.018, 0.013, 0.025]);
    const eyeA = ellF([0.012, 3.165, 0.198], [0.005, 0.005, 0.005]), eyeB = ellF([-0.012, 3.165, 0.198], [0.005, 0.005, 0.005]);
    cb.rast('cobra', [[-0.08, 2.92, -0.1], [0.08, 3.2, 0.24]], (x, y, z) => Math.min(body.f(x, y, z), hoodC(x, y, z), hd(x, y, z), eyeA(x, y, z), eyeB(x, y, z)), (x, y, z, n) => {
      if (eyeA(x, y, z) < HVS * 0.5 || eyeB(x, y, z) < HVS * 0.5) return RUBY;
      if (hoodC(x, y, z) < HVS * 0.6 && z > 0.16) {
        if (n[2] < -0.3) return GOLD.sh;
        const r = Math.hypot(x / 0.05, (y - 3.085) / 0.064);
        if (r > 0.82 || Math.abs(x) < 0.007) return tone(GOLD, n, 0.15);
        const b = Math.floor((y - 3.02) / 0.016);
        return [tone(LAPIS, n), tone(CARN, n), tone(TURQ, n)][((b % 3) + 3) % 3];
      }
      return frac(body.at(x, y, z)[1] / (HVS * 3)) < 0.34 ? GOLD.sh : tone(GOLD, n, 0.12); // belly scutes
    }, flOf);
    cb.sock('cobra_mouth', 'cobra', [0, 3.155, 0.215]);
  }
  // the sun disc: a lens of molten light in a gold rim, and the corona of rays (turning)
  {
    const D = P.disc, R = 0.205;
    const lens: F = (x, y, z) => {
      const r = Math.hypot(x - D[0], y - D[1]);
      const th = 0.014 + 0.028 * Math.sqrt(Math.max(0, 1 - (r / R) ** 2));
      return Math.max(r - R, Math.abs(z - D[2]) - th);
    };
    cb.rast('sun_disc', [[D[0] - R - 0.02, D[1] - R - 0.02, D[2] - 0.06], [D[0] + R + 0.02, D[1] + R + 0.02, D[2] + 0.06]], lens, (x, y, _z, n) => {
      const r = Math.hypot(x - D[0], y - D[1]) / R;
      if (r > 0.88) return r > 0.95 ? shd(GOLD, tone(GOLD, n)) : tone(GOLD, n, 0.15);
      if (n[2] < -0.4) return hammered(x, y, _z, n, 0.04);
      if (r < 0.24) return SUN.core;
      const ring = frac(r * 7) < 0.22;
      return r < 0.55 ? (ring ? SUN.base : SUN.hi) : ring ? SUN.dk : SUN.base;
    }, flOf);
    const rays: F[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
      const L = i & 1 ? 0.06 : 0.12, r0 = 0.25;
      const dir: V = [Math.cos(a), Math.sin(a), 0];
      const base: V = [D[0] + dir[0] * r0, D[1] + dir[1] * r0, D[2] - 0.01];
      rays.push(loft([base, add(base, mul(dir, L * 0.5)), add(base, mul(dir, L))], (t) => 0.024 * (1 - t) + 0.003, () => 0.009, { ref: [-dir[1], dir[0], 0], n: 3, N: 8 }).f);
    }
    cb.rast('rays', [[D[0] - 0.42, D[1] - 0.42, D[2] - 0.05], [D[0] + 0.42, D[1] + 0.42, D[2] + 0.04]], (x, y, z) => Math.min(...rays.map((f) => f(x, y, z))), (x, y, _z, n) => {
      const r = Math.hypot(x - D[0], y - D[1]);
      return r > 0.33 ? SUN.hi : tone(GOLD, n, 0.15);
    }, flOf);
    cb.sock('disc', 'sun_disc', D);
    cb.sock('disc_front', 'sun_disc', [D[0], D[1], D[2] + 0.08]);
  }

  // ------------------------------------------------------------------ sockets and meta
  cb.sock('heart', 'torso', P.heart);
  cb.sock('chest_front', 'torso', [0, 2.16, 0.16]);
  cb.sock('head_top', 'head', [0, 3.0, 0]);
  cb.sock('face', 'head', [0, 2.82, 0.17]);
  cb.sock('skirt_f', 'pelvis', [0, 1.6, 0.2]);
  cb.sock('skirt_b', 'pelvis', [0, 1.6, -0.22]);
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r', AD = fx(ARM_DIR, s);
    cb.sock('sash' + sf, 'pelvis', [s * 0.13, 1.84, 0.1]);
    cb.sock('skirt' + sf, 'pelvis', [s * 0.26, 1.6, -0.02]);
    cb.sock('sleeve_a' + sf, 'fore' + sf, add(fx(P.el, s), [0.0, -0.05, -0.04]));
    cb.sock('sleeve_b' + sf, 'fore' + sf, add(add(fx(P.wr, s), mul(AD, 0.04)), [s * 0.02, 0, -0.08]));
    cb.sock('palm' + sf, 'hand' + sf, add(add(fx(P.wr, s), mul(AD, 0.09)), [-s * 0.03, 0, 0]));
    cb.sock('fingertip' + sf, 'fing' + sf, add(fx(KN, s), mul(AD, 0.1)));
  }
  return cb.build({
    kind: 'cleopatra',
    height: CLEO.height,
    radius: 0.5,
    armDir: ARM_DIR,
    defaultExpression: 'neutral',
    hit: [
      { node: 'head', r: 0.2, part: 'head', weak: 1.4, offset: [0, 0.31, 0] },
      { node: 'sun_disc', r: 0.24, part: 'disc', weak: 1.3, offset: [0, 0, 0] },
      { node: 'torso', r: 0.3, part: 'torso', weak: 1.0, offset: [0, 0.3, -0.05] },
      { node: 'pelvis', r: 0.32, part: 'body', weak: 0.9, offset: [0, 0, 0] },
      { node: 'skirt', r: 0.36, part: 'gown', weak: 0.7, offset: [0, -0.3, 0] },
      { node: 'skirt_lo', r: 0.42, part: 'gown', weak: 0.7, offset: [0, -0.4, 0] },
    ],
    headFrac: 2.81 / 3.0,
  });
}

let CACHE: RigSpec | null = null;
/** Cleopatra, Avatar of Ra */
export function cleopatraRig(): RigSpec {
  return (CACHE ??= build());
}
