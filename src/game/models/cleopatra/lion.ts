// CLEOPATRA'S TAMED LIONS: a dark-maned male ("Sekhem") and a lioness ("Bast's Daughter"), real,
// heavy, majestic big cats on the SDF kit (enemies/sdf.ts, CB from enemies/critterKit.ts).
//  - Two grids: the body at 1/36 m, the head, jaw, ears and eyes on a finer 1/72 m grid.
//  - Anatomy: a deep thorax and brisket, withers and a sloping back, scapula, deltoid and triceps
//    masses, a muscled forearm, a tucked loin, a heavy croup, quadriceps, gaskin and hock; broad
//    paws with four toes, a dewclaw and ivory claws; a tail ending in a black tuft.
//  - The head is a set of named planes: flat cranium, heavy brow ridges, wide zygomatic cheeks,
//    a long straight nose bridge, a broad boxy muzzle with whisker pads and hanging flews, a wide
//    T-shaped nose leather with nostrils, masseters and a deep chin; modelled amber eyes (iris,
//    round pupil, a light catch) in dark-rimmed sockets; canines that show when it roars.
//  - The male's mane is layered in real locks (six rows of lofted, tapering, curling locks), golden
//    at the face ruff, darkening to umber and near black over the shoulders and the bib.
//  - Designed texture (CONTRACT.md rule 4): short-hair strokes along the hair flow, countershaded
//    cream belly and inner legs, white muzzle and chin, whisker-spot rows, black lips and tear lines,
//    black-backed ears; strand lines down every mane lock; the queen's broad gold collar with lapis,
//    carnelian and turquoise bead rows and a sun medallion.
// Rig: hips (root) → chest → neck → head → jaw, mane (the face ruff), ear_l/_r, eye_l/_r
//   chest → leg_fl → shin_fl → paw_fl (and _fr) · hips → leg_bl → shin_bl → paw_bl (and _br)
//   hips → tail1 → tail2 → tail3 → tail4. Sockets: mouth, head_top, chest, back.
// meta: legF/legB (Court.ts gait IK), height, radius, length, hit (spheres), headFrac.
import { CB, eyePaint, eyeFlags, tubeF, R5, type Iris } from '../enemies/critterKit';
import { type Box, type F, type Paint, type V, type Ramp, Un, add, bound, boxF, capF, clamp, cross, dot, ellF, faceUV, frac, ihash, L3, lerp, lit, loft, mul, nrm, shd, smin, sstep, sub, tex, tone } from '../enemies/sdf';
import { GOLD, LAPIS, CARN, hammered } from '../nile/sdfBoss';
import { VF } from '../enemies/real/sculpt';
import type { RigSpec } from '../../../engine/voxel/Rig';
import { cutRast, fur, beadAt, flagsBy, TURQ, type CutBone } from './courtKit';

const VS = 1 / 36;
const HVS = 1 / 72;

const COAT_M = R5(0xeccb92, 0xd8ad6e, 0xc29254, 0x9a6c3c, 0x664424);
const COAT_F = R5(0xf2d6a2, 0xe0bb80, 0xc9a064, 0xa07848, 0x6a4c2c);
const CREAM = R5(0xfdf4e0, 0xf3e4c6, 0xe2cca4, 0xc0a67e, 0x8a7352);
const MANE_G = R5(0xf0c27c, 0xd8a058, 0xb67e3e, 0x8a582a, 0x5a3818);
const MANE_M = R5(0xbc8652, 0x946036, 0x704426, 0x4e2e18, 0x2e1a0e);
const MANE_D = R5(0x7e563a, 0x5a3a24, 0x3e2616, 0x2a190e, 0x160d07);
const BLK = R5(0x5c4c42, 0x40342e, 0x2c231f, 0x1d1714, 0x0f0c0a);
const NOSE = R5(0xc89082, 0xae7464, 0x925848, 0x6c3c32, 0x42221c);
const IVORY = R5(0xfffaec, 0xf2e8d0, 0xdccca8, 0xb4a27e, 0x7a6c50);
const MOUTH = R5(0xc8686e, 0xa84c54, 0x84343c, 0x5e2026, 0x3a1014);
const AMBER: Iris = { lt: 0xf6c84e, base: 0xd4942a, dk: 0x6c3a10, pupil: 0x0a0604 };
const MET = new Set<number>([GOLD.hi, GOLD.lt, GOLD.base, GOLD.sh, GOLD.dk]);
const flOf = flagsBy(MET);

export interface LionOpts {
  maned?: boolean;
}

function build(maned: boolean): RigSpec {
  const K = maned ? 1 : 0.9;
  const Wd = maned ? 1 : 0.92; // the lioness is slighter
  const k = (v: number) => v * K;
  const p = (x: number, y: number, z: number): V => [x * K, y * K, z * K];
  const m = (v: V, s: number): V => [v[0] * s, v[1], v[2]];
  const COAT = maned ? COAT_M : COAT_F;
  const cb = new CB(maned ? 'cleo_lion' : 'cleo_lioness', VS);

  // ------------------------------------------------------------------ landmarks (left; right mirrored)
  const S = p(0.17, 0.84, 0.44), EB = p(0.165, 0.5, 0.32), WR = p(0.15, 0.13, 0.43), PF = p(0.15, 0.055, 0.53), TF = p(0.15, 0.04, 0.62);
  const HP = p(0.15, 0.84, -0.84), KN = p(0.16, 0.54, -0.62), HK = p(0.15, 0.25, -0.95), PB = p(0.15, 0.05, -0.8), TB = p(0.15, 0.04, -0.71);
  const NECK_A = p(0, 0.94, 0.52), NECK_B = p(0, 1.06, 0.9), HEAD_P = p(0, 1.08, 0.92), JAW_P = p(0, 1.0, 1.04);
  const TAIL = [p(0, 0.95, -1.06), p(0, 0.9, -1.2), p(0, 0.74, -1.32), p(0, 0.55, -1.38), p(0, 0.38, -1.36), p(0, 0.27, -1.3)];
  const EYE = p(0.07, 1.137, 1.222), ER = k(0.021);
  const neckR = maned ? 1 : 0.82;
  const lipY = (z: number) => k(0.992) - Math.max(0, z - k(1.1)) * 0.06;

  // ------------------------------------------------------------------ parts
  cb.p('hips', undefined, p(0, 0.9, -0.5));
  cb.p('chest', 'hips', p(0, 0.88, -0.38));
  cb.p('neck', 'chest', NECK_A);
  cb.p('head', 'neck', HEAD_P, HVS);
  cb.p('jaw', 'head', JAW_P, HVS);
  cb.p('mane', 'head', HEAD_P);
  for (const s of [1, -1]) {
    const sf = s > 0 ? 'l' : 'r';
    cb.p('ear_' + sf, 'head', m(p(0.11, 1.24, 0.99), s), HVS);
    cb.p('eye_' + sf, 'head', m(EYE, s), HVS);
    cb.p('leg_f' + sf, 'chest', m(S, s));
    cb.p('shin_f' + sf, 'leg_f' + sf, m(EB, s));
    cb.p('paw_f' + sf, 'shin_f' + sf, m(WR, s));
    cb.p('leg_b' + sf, 'hips', m(HP, s));
    cb.p('shin_b' + sf, 'leg_b' + sf, m(KN, s));
    cb.p('paw_b' + sf, 'shin_b' + sf, m(HK, s));
  }
  cb.p('tail1', 'hips', TAIL[0]);
  cb.p('tail2', 'tail1', TAIL[2]);
  cb.p('tail3', 'tail2', TAIL[3]);
  cb.p('tail4', 'tail3', TAIL[4]);

  // ------------------------------------------------------------------ the body (one sculpt, cut by bones)
  const big: F[] = [
    ellF(p(0, 0.8, 0.3), [k(0.25) * Wd, k(0.32), k(0.4)]), // thorax
    ellF(p(0, 0.69, 0.52), [k(0.18) * Wd, k(0.24), k(0.17)]), // brisket
    ellF(p(0, 1.0, 0.36), [k(0.17) * Wd, k(0.12), k(0.26)]), // withers
    ellF(p(0, 0.79, -0.22), [k(0.215) * Wd, k(0.22), k(0.4)]), // barrel
    ellF(p(0, 0.62, -0.42), [k(0.14) * Wd, k(0.07), k(0.24)]), // pouch
    ellF(p(0, 0.93, -0.52), [k(0.19) * Wd, k(0.12), k(0.3)]), // loin
    ellF(p(0, 0.94, -0.86), [k(0.17) * Wd, k(0.11), k(0.2)]), // croup
    capF(NECK_A, NECK_B, k(0.2) * neckR, k(0.15) * neckR), // neck
    ellF(p(0, 0.86, 0.66), [k(0.13) * neckR, k(0.16), k(0.12)]), // throat
  ];
  for (const s of [1, -1]) {
    const q = (x: number, y: number, z: number) => p(x * s * Wd, y, z);
    big.push(
      ellF(q(0.16, 0.88, 0.42), [k(0.09), k(0.22), k(0.15)], [0.35, 0, 0.08 * s]), // scapula
      ellF(q(0.18, 0.86, 0.5), [k(0.08), k(0.1), k(0.09)]), // deltoid
      ellF(q(0.17, 0.64, 0.36), [k(0.085), k(0.14), k(0.09)]), // triceps
      ellF(q(0.18, 0.7, 0.45), [k(0.072), k(0.14), k(0.075)]), // biceps
      ellF(q(0.11, 0.82, -0.84), [k(0.14), k(0.22), k(0.24)]), // haunch
      ellF(q(0.14, 0.72, -0.64), [k(0.1), k(0.15), k(0.12)]), // quadriceps
      ellF(q(0.09, 0.66, -0.94), [k(0.1), k(0.16), k(0.13)]), // buttock
      capF(m(S, s), m(EB, s), k(0.112), k(0.084)),
      capF(m(EB, s), m(WR, s), k(0.074), k(0.056)),
      ellF(q(0.16, 0.4, 0.37), [k(0.068), k(0.13), k(0.072)]), // forearm
      capF(m(WR, s), m(add(PF, [0, k(0.02), -k(0.04)]), s), k(0.056), k(0.06)),
      capF(m(HP, s), m(KN, s), k(0.13), k(0.088)),
      ellF(q(0.15, 0.45, -0.82), [k(0.06), k(0.12), k(0.07)]), // gaskin
      capF(m(KN, s), m(HK, s), k(0.068), k(0.046)),
      capF(m(HK, s), m(add(PB, [0, k(0.03), -k(0.03)]), s), k(0.046), k(0.05)),
    );
  }
  const BODY = Un(k(0.05), big);
  // paws: tight unions so the toes stay separate
  const paw: F[] = [], claws: F[] = [];
  for (const s of [1, -1]) {
    for (const [pc, sz, front] of [[PF, 1, true], [PB, 0.88, false]] as [V, number, boolean][]) {
      const c = m(pc, s);
      paw.push(ellF(add(c, [0, k(0.005), -k(0.01)]), [k(0.08 * sz), k(0.055), k(0.095 * sz)]));
      for (const t of [-1.5, -0.5, 0.5, 1.5]) {
        const tc: V = [c[0] + t * k(0.036 * sz), k(0.042), c[2] + k(0.07 * sz) + (1.5 - Math.abs(t)) * k(0.012)];
        paw.push(ellF(tc, [k(0.025 * sz), k(0.04), k(0.034 * sz)]));
        if (front) claws.push(capF(add(tc, [0, k(0.012), k(0.024)]), add(tc, [0, -k(0.02), k(0.05)]), k(0.0085), k(0.0035)));
      }
      if (front) {
        const dc: V = [c[0] - s * k(0.06), k(0.15), c[2] - k(0.06)];
        paw.push(ellF(dc, [k(0.02), k(0.03), k(0.022)]));
        claws.push(capF(add(dc, [0, -k(0.01), k(0.012)]), add(dc, [-s * k(0.006), -k(0.04), k(0.03)]), k(0.007), k(0.003)));
      }
    }
  }
  const PAW = Un(k(0.012), paw);
  const CLAW = Un(0.002, claws);
  const tail = tubeF(TAIL, k(0.05), k(0.028), 20);
  const tipD = nrm(sub(TAIL[5], TAIL[4]));
  const tuftPts: V[] = [sub(TAIL[5], mul(tipD, k(0.03))), add(TAIL[5], [0, -k(0.06), -k(0.01)]), add(TAIL[5], [0, -k(0.15), k(0.01)])];
  const tuft = loft(tuftPts, (t) => k(0.058) * Math.sin(Math.PI * (0.18 + 0.82 * t)) + k(0.004), (t) => k(0.05) * Math.sin(Math.PI * (0.18 + 0.82 * t)) + k(0.004), { N: 14 });
  const F_BODY: F = (x, y, z) => Math.min(smin(smin(BODY(x, y, z), PAW(x, y, z), k(0.02)), tail.f(x, y, z), k(0.03)), CLAW(x, y, z), tuft.f(x, y, z));

  const coat = (x: number, y: number, z: number, n: V, d: number): number => {
    const X = x / K, Y = y / K, ax = Math.abs(X);
    if (d < -VS * 2.5) return COAT.sh;
    if (CLAW(x, y, z) < VS * 0.7) return tone(IVORY, n, 0.1);
    if (tuft.f(x, y, z) < VS * 0.7) {
      const [t, u] = tuft.at(x, y, z);
      const c = tone(BLK, n, 0.05);
      return frac(u / (VS * 2.2) + t * 1.5) < 0.4 ? shd(BLK, c) : t > 0.85 ? lit(BLK, c) : c;
    }
    if (y < k(0.022) && (PAW(x, y, z) < VS || Y < 0.015)) return tone(BLK, n); // pads
    const leg = Y < 0.56 && (ax > 0.07 || Y < 0.42);
    const tailZ = z < k(-1.08);
    let R: Ramp = COAT;
    const inner = leg && X * n[0] < -0.25 && ax < 0.2;
    if ((n[1] < -0.35 && Y > 0.45 && !tailZ) || inner || (Y < 0.85 && z > k(0.6) && n[2] > 0.3 && ax < 0.09)) R = CREAM;
    let c = tone(R, n);
    if (R === COAT && n[1] > 0.55 && Y > 0.98 && z < k(0.7)) c = shd(R, c); // the darker saddle
    let a: number, b: number;
    if (leg || tailZ) [a, b] = faceUV(x, y, z, n);
    else [a, b] = Math.abs(n[1]) > 0.7 ? [x, z] : [y, z];
    return tex(R, c, fur(a, b, VS, 6, 5));
  };

  const bones: CutBone[] = [
    { part: 'hips', a: p(0, 0.92, -1.02), b: p(0, 0.9, -0.48), r: k(0.24) },
    { part: 'chest', a: p(0, 0.86, -0.42), b: p(0, 0.86, 0.52), r: k(0.3) },
    { part: 'neck', a: p(0, 0.95, 0.5), b: p(0, 1.06, 0.88), r: k(0.22) },
    { part: 'tail1', a: TAIL[0], b: TAIL[2], r: k(0.06) },
    { part: 'tail2', a: TAIL[2], b: TAIL[3], r: k(0.05) },
    { part: 'tail3', a: TAIL[3], b: TAIL[4], r: k(0.045) },
    { part: 'tail4', a: TAIL[4], b: add(TAIL[5], [0, -k(0.14), 0]), r: k(0.06) },
  ];
  for (const s of [1, -1]) {
    const sf = s > 0 ? 'l' : 'r';
    const side = (x: number) => x * s > k(0.02);
    bones.push(
      { part: 'leg_f' + sf, a: m(S, s), b: m(EB, s), r: k(0.1), only: (x, y) => side(x) && y < k(0.95) },
      { part: 'shin_f' + sf, a: m(EB, s), b: m(WR, s), r: k(0.07), only: (x, y) => side(x) && y < k(0.58) },
      { part: 'paw_f' + sf, a: m(WR, s), b: m(TF, s), r: k(0.07), only: (x, y) => side(x) && y < k(0.2) },
      { part: 'leg_b' + sf, a: m(HP, s), b: m(KN, s), r: k(0.12), only: (x, y) => side(x) && y < k(0.95) },
      { part: 'shin_b' + sf, a: m(KN, s), b: m(HK, s), r: k(0.065), only: (x, y) => side(x) && y < k(0.6) },
      { part: 'paw_b' + sf, a: m(HK, s), b: m(TB, s), r: k(0.06), only: (x, y) => side(x) && y < k(0.3) },
    );
  }
  cutRast(cb, VS, [p(-0.45, -0.02, -1.55), p(0.45, 1.3, 1.0)], F_BODY, coat, flOf, bones);

  // ------------------------------------------------------------------ the head (fine grid)
  const hw = maned ? 1 : 0.95;
  const hq = (x: number, y: number, z: number) => p(x * hw, y, z);
  const head: F[] = [
    ellF(p(0, 1.14, 1.0), [k(0.15) * hw, k(0.135), k(0.17)]), // cranium
    ellF(p(0, 1.08, 0.9), [k(0.13) * hw, k(0.13), k(0.12)]), // occiput into the neck
    ellF(p(0, 1.178, 1.13), [k(0.112) * hw, k(0.072), k(0.11)]), // forehead plateau
    capF(p(0, 1.152, 1.2), p(0, 1.1, 1.395), k(0.056), k(0.047)), // nose bridge
    boxF(p(0, 1.035, 1.3), [k(0.084) * hw, k(0.068), k(0.1)], k(0.05)), // muzzle
    ellF(p(0, 1.078, 1.426), [k(0.048) * hw, k(0.03), k(0.022)]), // nose leather
    capF(p(0, 0.952, 1.08), p(0, 0.936, 1.3), k(0.074), k(0.056)), // lower jaw
    ellF(p(0, 0.94, 1.31), [k(0.054), k(0.038), k(0.05)]), // chin
    ellF(p(0, 0.93, 0.98), [k(0.1) * hw, k(0.08), k(0.12)]), // throat
  ];
  for (const s of [1, -1]) {
    head.push(
      ellF(hq(s * 0.062, 1.168, 1.205), [k(0.05), k(0.026), k(0.036)], [0, 0, -s * 0.2]), // brow ridge
      ellF(hq(s * 0.098, 1.085, 1.11), [k(0.07), k(0.07), k(0.1)]), // zygomatic cheek
      ellF(hq(s * 0.048, 1.005, 1.35), [k(0.056), k(0.05), k(0.068)]), // whisker pad / flews
      ellF(hq(s * 0.078, 0.985, 1.07), [k(0.06), k(0.075), k(0.1)]), // masseter
      capF(hq(s * 0.07, 0.97, 1.02), hq(s * 0.045, 0.94, 1.28), k(0.04), k(0.03)), // jaw line
    );
  }
  const HU = Un(k(0.034), head);
  const sock = (x: number, y: number, z: number) => Math.min(ellF(EYE, [ER * 1.22, ER * 1.05, ER * 1.1])(x, y, z), ellF(m(EYE, -1), [ER * 1.22, ER * 1.05, ER * 1.1])(x, y, z));
  const nostril = (x: number, y: number, z: number) => Math.min(ellF(p(0.022, 1.07, 1.445), [k(0.011), k(0.008), k(0.012)], [0, 0.4, 0])(x, y, z), ellF(p(-0.022, 1.07, 1.445), [k(0.011), k(0.008), k(0.012)], [0, -0.4, 0])(x, y, z));
  const F_HEAD: F = (x, y, z) => Math.max(HU(x, y, z), -sock(x, y, z), -nostril(x, y, z));
  const noseF = ellF(p(0, 1.078, 1.426), [k(0.05) * hw, k(0.032), k(0.026)]);
  const tear0 = p(0.046, 1.13, 1.24), tear1 = p(0.054, 1.07, 1.31);
  const segDist = (q: V, a: V, b: V) => {
    const ab = sub(b, a), t = clamp(dot(sub(q, a), ab) / dot(ab, ab), 0, 1);
    return Math.hypot(...sub(q, add(a, mul(ab, t))));
  };
  const headPaint = (jawPart: boolean): Paint => (x, y, z, n, d) => {
    const X = x / K, Y = y / K, Z = z / K, ax = Math.abs(X);
    const lip = lipY(z);
    if (d < -HVS * 2.2) {
      // only seen when the jaw opens: palate ridges above, tongue and gums below
      if (Z > 1.08 && Math.abs(y - lip) < k(0.035)) return jawPart ? (ax < 0.035 && Z < 1.34 ? tone(MOUTH, n, 0.2) : MOUTH.sh) : frac(z / (HVS * 3)) < 0.34 ? MOUTH.dk : MOUTH.sh;
      return COAT.sh;
    }
    const q: V = [x, y, z];
    if (noseF(x, y, z) < HVS * 0.6 && Z > 1.4) {
      const c = tone(NOSE, n, 0.05);
      if (ax < 0.006 && Y < 1.08) return NOSE.dk; // philtrum
      return nostril(x, y, z) < HVS * 1.5 ? BLK.sh : c;
    }
    // black lips along the mouth line
    if (Z > 1.2 && Math.abs(y - lip) < HVS * 0.75 && n[1] < 0.5) return tone(BLK, n);
    // eye rims: black liner round the socket, cream patches above and below
    const de = Math.min(Math.hypot((x - EYE[0]) / 1.22, y - EYE[1], (z - EYE[2]) / 1.1), Math.hypot((x + EYE[0]) / 1.22, y - EYE[1], (z - EYE[2]) / 1.1));
    if (de < ER * 1.05 + HVS * 1.8) return tone(BLK, n);
    const tl = Math.min(segDist(q, tear0, tear1), segDist(q, m(tear0, -1), m(tear1, -1)));
    if (tl < HVS * 0.9) return BLK.base;
    let R: Ramp = COAT;
    const muzzle = (Z > 1.26 && Y < 1.065 && ax < 0.11) || (jawPart && Z > 1.12) || (Y < 0.975 && Z > 1.0);
    const patch = Math.hypot(ax - 0.074, Y - 1.112, Z - 1.226) < 0.018 || Math.hypot(ax - 0.06, Y - 1.162, Z - 1.226) < 0.012;
    if (muzzle || patch) R = CREAM;
    let c = tone(R, n);
    // whisker-spot rows on the pads
    if (R === CREAM && !jawPart && Z > 1.29 && Z < 1.4 && ax > 0.03 && Y > 0.998 && Y < 1.05) {
      const gy = (Y - 0.998) / 0.017, gz = (Z - 1.29) / 0.024;
      if (Math.abs(gy - Math.round(gy)) < 0.3 && Math.abs(gz - Math.round(gz)) < 0.3 && (Math.round(gy) + Math.round(gz)) % 2 === 0) return BLK.lt;
    }
    if (R === COAT && ax < 0.042 && Y > 1.1 && Z > 1.22) c = shd(R, c); // the darker bridge
    // short hair flowing back from the nose
    const [a, b] = Math.abs(n[1]) > 0.6 ? [x, z] : Math.abs(n[0]) > 0.5 ? [y, z] : [x, y];
    return tex(R, c, fur(a, b, HVS, 5, 4));
  };
  const jawOnly = (x: number, y: number, z: number) => z > k(1.02) && y < lipY(z) && Math.abs(x) < k(0.12) * hw && y > k(0.86);
  const hb: Box = [p(-0.3, 0.84, 0.74), p(0.3, 1.32, 1.48)];
  cb.rast('head', hb, F_HEAD, headPaint(false), flOf, (x, y, z) => !jawOnly(x, y, z));
  cb.rast('jaw', hb, F_HEAD, headPaint(true), flOf, jawOnly);
  // canines (seen when it roars) and the incisor row
  for (const s of [1, -1]) {
    const up = capF([s * k(0.036), lipY(k(1.33)) + k(0.014), k(1.336)], [s * k(0.033), lipY(k(1.33)) - k(0.044), k(1.346)], k(0.011), k(0.004));
    cb.rast('head', [p(-0.06, 0.9, 1.3), p(0.06, 1.04, 1.38)], up, (_x, _y, _z, n) => tone(IVORY, n, 0.1));
    const lo = capF([s * k(0.03), lipY(k(1.3)) - k(0.014), k(1.3)], [s * k(0.028), lipY(k(1.3)) + k(0.034), k(1.306)], k(0.01), k(0.004));
    cb.rast('jaw', [p(-0.06, 0.9, 1.26), p(0.06, 1.04, 1.34)], lo, (_x, _y, _z, n) => tone(IVORY, n, 0.1));
  }
  // eyes: glossy amber globes with round pupils and a light catch
  for (const s of [1, -1]) {
    const c = m(EYE, s);
    const fwd = nrm([s * 0.34, 0.04, 1]);
    cb.rast(s > 0 ? 'eye_l' : 'eye_r', [sub(c, [ER * 1.5, ER * 1.5, ER * 1.5]), add(c, [ER * 1.5, ER * 1.5, ER * 1.5])], ellF(add(c, mul(fwd, -HVS * 0.3)), [ER, ER, ER]), eyePaint(c, ER, fwd, AMBER, { pupil: 0.3, catchSide: s }), eyeFlags(AMBER));
  }
  // ears: short and round, cupped forward, black backs with a pale centre
  for (const s of [1, -1]) {
    const ec = hq(s * (maned ? 0.132 : 0.122), maned ? 1.29 : 1.276, maned ? 1.0 : 0.99);
    const rot: V = [0.1, -s * 0.35, -s * 0.28];
    const shell = ellF(ec, [k(0.06), k(0.064), k(0.026)], rot);
    const cup = ellF(add(ec, mul(nrm([s * 0.3, 0.1, 1]), k(0.018))), [k(0.043), k(0.047), k(0.02)], rot);
    const ear: F = (x, y, z) => Math.max(shell(x, y, z), -cup(x, y, z), k(1.212) - y);
    cb.rast(s > 0 ? 'ear_l' : 'ear_r', [sub(ec, [k(0.09), k(0.09), k(0.07)]), add(ec, [k(0.09), k(0.09), k(0.07)])], ear, (x, y, z, n) => {
      const fwd = dot(n, nrm([s * 0.3, 0.1, 1]));
      if (cup(x, y, z) < HVS * 1.2 && fwd > -0.1) return frac((y - ec[1]) / (HVS * 2.5)) < 0.4 ? COAT.sh : CREAM.base; // inner fur lines
      if (fwd < -0.2) return Math.hypot(x - ec[0], y - ec[1] + k(0.008)) < k(0.024) ? tone(COAT, n) : tone(BLK, n); // black back, pale spot
      return y > ec[1] + k(0.04) ? tone(BLK, n) : tone(COAT, n);
    }, flOf);
  }

  // ------------------------------------------------------------------ the mane: rows of real locks
  interface Lock { f: F; at: (x: number, y: number, z: number) => [number, number, number, number]; R: Ramp; bc: V; br: number; w: number }
  const ruff: Lock[] = [], neckL: Lock[] = [], chestL: Lock[] = [];
  if (maned) {
    const A1: V = [0, 1.13, 0.95], A0: V = [0, 0.86, 0.46];
    const D = nrm(sub(A1, A0)), X: V = [1, 0, 0], Y = nrm(cross(D, X));
    const NR = 5;
    for (let r = 0; r < NR; r++) {
      const sr = r / (NR - 1);
      const C = L3(A1, A0, sr);
      const nr = 10 + r * 2;
      for (let i = 0; i < nr; i++) {
        const th = ((i + (r & 1) * 0.5) / nr) * Math.PI * 2 + 0.11;
        const h = ihash(r, i, 7), h2 = ihash(i, r, 3);
        const ss = Math.sin(th), cs = Math.cos(th);
        const radial = nrm(add(mul(X, cs), mul(Y, ss)));
        let rho = lerp(0.19, 0.27, sstep(0, 0.6, sr)) * (1 + 0.1 * Math.max(0, ss)) * (1 + 0.42 * Math.max(0, -ss) * sr);
        if (r === 0) rho *= 1 + 0.12 * Math.max(0, -ss); // the beard under the chin
        const root = add(C, mul(radial, rho - 0.035));
        const out = nrm(add(add(mul(radial, 1.15 - 0.45 * sr), mul(D, -(0.35 + 0.65 * sr))), [0, -0.3 - 0.3 * Math.max(0, -ss), 0]));
        const L = lerp(0.14, 0.31, sstep(0, 0.7, sr)) * (0.85 + 0.3 * h) * (ss < -0.3 ? 1.15 : 1);
        const pts: V[] = [root, add(add(root, mul(out, L * 0.35)), mul(radial, 0.035)), add(add(root, mul(out, L * 0.72)), [0, -0.02, 0]), add(add(root, mul(out, L)), add([0, -0.06 - 0.03 * h2, 0], mul(radial, -0.03)))];
        const w = lerp(0.058, 0.084, sr) * (0.9 + 0.2 * h2), th0 = 0.03;
        const T = nrm(add(mul(X, -ss), mul(Y, cs)));
        const lf = loft(pts, (t) => w * (1 - 0.82 * Math.pow(t, 1.5)) + 0.004, (t) => th0 * (1 - 0.6 * t) + 0.004, { ref: T, n: 2.2, N: 12 });
        const band = sr < 0.2 ? 0 : sr < 0.55 ? 1 : 2;
        const bandK = clamp(band + (h > 0.8 ? 1 : h < 0.15 ? -1 : 0), 0, 2);
        const R = [MANE_G, MANE_M, MANE_D][bandK];
        const bc = L3(pts[0], pts[3], 0.5), br = L * 0.6 + w + 0.06;
        const lk: Lock = { f: bound(lf.f, bc, br), at: lf.at, R, bc, br, w };
        (r <= 1 ? ruff : sr < 0.6 ? neckL : chestL).push(lk);
      }
    }
    const nearest = (ls: Lock[], x: number, y: number, z: number): [number, Lock | null] => {
      let bd = 1, bl: Lock | null = null;
      for (const l of ls) {
        const dx = x - l.bc[0], dy = y - l.bc[1], dz = z - l.bc[2];
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) - l.br > bd) continue;
        const d = l.f(x, y, z);
        if (d < bd) (bd = d), (bl = l);
      }
      return [bd, bl];
    };
    const lockPaint = (ls: Lock[]): Paint => (x, y, z, n, d) => {
      const [, l] = nearest(ls, x, y, z);
      if (!l) return MANE_D.dk;
      if (d < -VS * 2) return l.R.sh;
      const [t, u] = l.at(x, y, z);
      const c = tone(l.R, n, 0.04);
      const W = l.w * (1 - 0.82 * Math.pow(t, 1.5)) + 0.004;
      if (Math.abs(u) > W * 0.78) return shd(l.R, c); // the lock's parting
      if (l.R !== MANE_D && frac(u / (VS * 3.5) + 0.5) < 0.28) return shd(l.R, c); // strands
      if (t > 0.82) return lit(l.R, c);
      if (t < 0.12) return shd(l.R, c);
      return c;
    };
    const lockF = (ls: Lock[]): F => (x, y, z) => nearest(ls, x, y, z)[0];
    // the dark core between the locks
    const core = Un(0.06, [ellF([0, 1.08, 0.82], [0.26, 0.28, 0.24]), ellF([0, 0.9, 0.62], [0.22, 0.28, 0.2]), ellF([0, 1.0, 0.5], [0.23, 0.22, 0.2])]);
    const coreP: Paint = (_x, _y, _z, n) => tone(MANE_D, n, -0.25);
    cutRast(cb, VS, [[-0.45, 0.55, 0.25], [0.45, 1.42, 1.1]], core, coreP, 0, [bones[1], bones[2]]);
    const mb: Box = [[-0.62, 0.4, 0.05], [0.62, 1.62, 1.3]];
    cutRast(cb, VS, mb, lockF(chestL), lockPaint(chestL), 0, [bones[1], bones[2]]);
    cutRast(cb, VS, mb, lockF(neckL), lockPaint(neckL), 0, [bones[2]]);
    cb.rast('mane', mb, lockF(ruff), lockPaint(ruff), 0);
  }

  // ------------------------------------------------------------------ the queen's broad collar and sun medallion
  {
    const cc = maned ? ([0, 0.93, 0.6] as V) : L3(NECK_A, NECK_B, 0.32);
    const Dn = maned ? nrm(sub([0, 1.13, 0.95], [0, 0.86, 0.46])) : nrm(sub(NECK_B, NECK_A));
    const Xn: V = [1, 0, 0], Yn = nrm(cross(Dn, Xn));
    const rN = maned ? 0.285 : lerp(k(0.2), k(0.15), 0.32) * neckR + k(0.008);
    const Rx = rN * (maned ? 1.02 : 1.0), Ry = rN * (maned ? 1.05 : 1.08);
    const hwB = k(0.062), th = k(0.018);
    const frame = (x: number, y: number, z: number) => {
      const q = sub([x, y, z], cc);
      return [dot(q, Xn), dot(q, Yn), dot(q, Dn)];
    };
    const ring: F = (x, y, z) => {
      const [lx, ly, lh] = frame(x, y, z);
      const e = (Math.hypot(lx / Rx, ly / Ry) - 1) * Math.min(Rx, Ry);
      const qx = Math.abs(e) - th + 0.006, qy = Math.abs(lh) - hwB + 0.006;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.006;
    };
    const bot = add(cc, mul(Yn, -Ry - th));
    const nrmM = nrm([0, -0.3, 1]);
    const mc = add(add(bot, [0, -k(0.07), 0]), mul(nrmM, k(0.02)));
    const disc: F = (x, y, z) => {
      const q = sub([x, y, z], mc), a = dot(q, nrmM);
      return Math.max(Math.hypot(...sub(q, mul(nrmM, a))) - k(0.058), Math.abs(a) - k(0.012));
    };
    const cab = ellF(add(mc, mul(nrmM, k(0.012))), [k(0.025), k(0.025), k(0.025)]);
    const link = capF(bot, add(mc, [0, k(0.05), 0]), k(0.012), k(0.012));
    const col: F = (x, y, z) => Math.min(ring(x, y, z), disc(x, y, z), cab(x, y, z), link(x, y, z));
    const BEADS = [GOLD, LAPIS, CARN, TURQ, LAPIS, GOLD];
    const paint: Paint = (x, y, z, n) => {
      if (cab(x, y, z) < VS * 0.6) return tone(CARN, n, 0.15);
      if (disc(x, y, z) < VS * 0.7) {
        const q = sub([x, y, z], mc), a = dot(q, nrmM), rr = Math.hypot(...sub(q, mul(nrmM, a)));
        if (rr > k(0.046)) return shd(GOLD, tone(GOLD, n, 0.1));
        const ang = Math.atan2(q[1], q[0]);
        return frac((ang / (Math.PI * 2)) * 16) < 0.4 ? GOLD.sh : hammered(x, y, z, n, 0.03);
      }
      if (link(x, y, z) < VS * 0.6) return tone(GOLD, n, 0.1);
      const [lx, ly, lh] = frame(x, y, z);
      const u = Math.atan2(ly, lx) * rN;
      const [row, gap] = beadAt(u, lh + hwB, VS, 1, 2);
      const NRow = Math.ceil((2 * hwB) / VS);
      const R = row <= 0 || row >= NRow - 1 ? GOLD : BEADS[row % BEADS.length];
      const c = tone(R, n, 0.12);
      return gap && R !== GOLD ? shd(R, c) : c;
    };
    const box: Box = [sub(cc, [rN + 0.08, rN + 0.18, rN + 0.08]), add(cc, [rN + 0.08, rN + 0.08, rN + 0.12])];
    cutRast(cb, VS, box, col, paint, flOf, [bones[1], bones[2]]);
  }

  // ------------------------------------------------------------------ sockets and meta
  cb.sock('mouth', 'head', p(0, 0.99, 1.4));
  cb.sock('head_top', 'head', p(0, 1.3, 1.0));
  cb.sock('chest', 'chest', p(0, 0.78, 0.5));
  cb.sock('back', 'chest', p(0, 1.12, 0.1));
  const height = maned ? 1.36 : k(1.345);
  return cb.build({
    kind: 'lion',
    maned,
    height,
    radius: k(0.55),
    length: k(2.5),
    legF: { hip: S[1], upper: Math.hypot(EB[1] - S[1], EB[2] - S[2]), lower: Math.hypot(WR[1] - EB[1], WR[2] - EB[2]) },
    legB: { hip: HP[1], upper: Math.hypot(KN[1] - HP[1], KN[2] - HP[2]), lower: Math.hypot(HK[1] - KN[1], HK[2] - KN[2]) },
    hit: [
      { node: 'head', r: k(0.22), part: 'head', weak: 1.5, offset: [0, k(0.05), k(0.22)] },
      { node: 'neck', r: k(maned ? 0.36 : 0.24), part: 'neck', weak: 1, offset: [0, k(0.1), k(0.2)] },
      { node: 'chest', r: k(0.36), part: 'chest', weak: 1, offset: [0, -k(0.04), k(0.66)] },
      { node: 'hips', r: k(0.33), part: 'hips', weak: 0.9, offset: [0, -k(0.04), -k(0.3)] },
    ],
    headFrac: 0.88,
    noEyes: false,
  });
}

const cache = new Map<string, RigSpec>();
/** Cleopatra's tamed lion (male with mane) or lioness */
export function cleoLionRig(o: LionOpts = {}): RigSpec {
  const key = o.maned === false ? 'f' : 'm';
  let r = cache.get(key);
  if (!r) cache.set(key, (r = build(o.maned !== false)));
  return r;
}
void VF;
