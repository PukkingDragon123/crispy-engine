// CLEOPATRA'S ROYAL GUARD: a 2.5 m shadow (every human in dustUP is a fully black, featureless
// shadow figure). The body is pure shadow: an elegant, athletic sculpt on the SDF kit (enemies/sdf.ts,
// CB from enemies/critterKit.ts) with real anatomy (a tapered skull and jaw, a neck sloping into the
// trapezius, deltoids, pectorals and lats over a narrow waist, glutes, quadriceps, calves, heels)
// in the READY pose: elbows bent, forearms forward, the shield held square, the khepesh raised.
// Only the gear carries colour, and it reads through shape:
//  - a nemes headcloth in gold and lapis stripes with a gold brow band, flaring wings, two striped
//    lappets on the chest (ear_l/_r, so they sway) and a gold-banded queue down the back;
//  - a broad usekh collar in bead rows (gold, lapis, carnelian, turquoise) with gold drop pendants;
//  - gold armlets, leather bracers with gold edges, a gold belt with a lapis cartouche, sandals;
//  - a pleated white linen shendyt kilt and a stiff striped apron (its own part, it swings);
//  - a tall round-topped cowhide shield with a riveted gold rim and a winged sun boss;
//  - a bronze khepesh with a gold-inlaid fuller and a leather-wrapped grip.
// Body 1/48 m; head, nemes, lappets and the khepesh 1/64 m.
// Rig: pelvis (root) → torso → head → jaw, ear_l/_r · torso → arm_l → fore_l → shield
//   torso → arm_r → fore_r → weapon · pelvis → thigh_l → shin_l (and _r) · pelvis → apron
// Sockets: cape_anchor, shield_face, blade, mouth, head_top.
import { CB, R5 } from '../enemies/critterKit';
import { type Box, type F, type Paint, type V, Un, facets, add, boxF, capF, clamp, cross, dot, ellF, faceUV, frac, grain, L3, lerp, loft, mul, nrm, shd, sstep, sub, tex, tone, hammer } from '../enemies/sdf';
import { GOLD, LAPIS, CARN, hammered } from '../nile/sdfBoss';
import type { RigSpec } from '../../../engine/voxel/Rig';
import { cutRast, pleat, beadAt, flagsBy, TURQ, INK, type CutBone } from './courtKit';

const VS = 1 / 48;
const HVS = 1 / 64;
const KILT = R5(0xfffcf2, 0xf4eedc, 0xe2d8bc, 0xbcb092, 0x7c7258);
const LEATH = R5(0xb47650, 0x925a38, 0x704026, 0x502c1a, 0x2e180c);
const BRONZE = R5(0xffdca4, 0xeaae66, 0xc4843e, 0x8e5a26, 0x523210);
const HIDE = R5(0xfaf0dc, 0xecdcbc, 0xd6c29a, 0xae9672, 0x74624a);
const HIDE_B = R5(0x9a6a48, 0x7a4e32, 0x5c3622, 0x402416, 0x24140a);
const WOOD = R5(0xa67c50, 0x865f3a, 0x684628, 0x4a311b, 0x2a1b0e);
const MET = new Set<number>([...[GOLD, BRONZE].flatMap((r) => [r.hi, r.lt, r.base, r.sh, r.dk])]);
const flOf = flagsBy(MET);

const HIP: V = [0.13, 1.2, 0], KNEE: V = [0.135, 0.66, 0.03], ANK: V = [0.125, 0.11, -0.01];
const SH: V = [0.29, 1.95, -0.02], EL: V = [0.33, 1.52, -0.04], WR: V = [0.33, 1.47, 0.29], FIST: V = [0.33, 1.46, 0.37];
const HEAD_P: V = [0, 2.08, 0], JAW_P: V = [0, 2.2, 0.07];
const fx = (p: V, s: number): V => [p[0] * s, p[1], p[2]];

function build(): RigSpec {
  const cb = new CB('cleo_guard', VS);
  cb.p('pelvis', undefined, [0, 1.22, 0]);
  cb.p('torso', 'pelvis', [0, 1.45, 0]);
  cb.p('head', 'torso', HEAD_P, HVS);
  cb.p('jaw', 'head', JAW_P, HVS);
  cb.p('apron', 'pelvis', [0, 1.4, 0.18]);
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    cb.p('arm' + sf, 'torso', fx(SH, s));
    cb.p('fore' + sf, 'arm' + sf, fx(EL, s));
    cb.p('thigh' + sf, 'pelvis', fx(HIP, s));
    cb.p('shin' + sf, 'thigh' + sf, fx(KNEE, s));
    cb.p('ear' + sf, 'head', [s * 0.1, 2.25, 0.0], HVS);
  }
  cb.p('shield', 'fore_l', FIST);
  cb.p('weapon', 'fore_r', fx(FIST, -1), HVS);

  // ------------------------------------------------------------------ the shadow body
  const trunk: F[] = [
    ellF([0, 1.2, -0.01], [0.17, 0.12, 0.125]), // pelvis
    ellF([0, 1.35, 0.0], [0.14, 0.12, 0.1]), // waist
    ellF([0, 1.46, 0.03], [0.15, 0.13, 0.11]), // abdomen
    ellF([0, 1.68, 0.0], [0.2, 0.2, 0.135], [-0.06, 0, 0]), // ribcage
    ellF([0, 1.85, -0.015], [0.235, 0.1, 0.13]), // upper chest and back
    capF([0, 1.95, -0.02], [0, 2.12, 0.015], 0.074, 0.064), // neck
  ];
  const limbs: F[] = [];
  for (const s of [1, -1]) {
    trunk.push(
      ellF([s * 0.1, 1.78, 0.095], [0.11, 0.075, 0.05], [0.1, 0, -s * 0.12]), // pectoral
      ellF([s * 0.16, 1.66, -0.035], [0.07, 0.17, 0.1]), // lat
      ellF([s * 0.12, 1.97, -0.045], [0.12, 0.05, 0.08]), // trapezius
      ellF([s * 0.08, 1.14, -0.07], [0.09, 0.11, 0.08]), // glute
      capF([s * 0.03, 2.1, 0.02], [s * 0.06, 1.92, 0.07], 0.02, 0.018), // sternocleidomastoid
    );
    const S = fx(SH, s), E = fx(EL, s), W = fx(WR, s), Fs = fx(FIST, s), H = fx(HIP, s), K = fx(KNEE, s), A = fx(ANK, s);
    limbs.push(
      ellF([s * 0.285, 1.93, -0.02], [0.085, 0.09, 0.09]), // deltoid
      capF(S, E, 0.07, 0.054),
      ellF(add(L3(S, E, 0.45), [0, 0, 0.035]), [0.055, 0.13, 0.055]), // biceps
      ellF(add(L3(S, E, 0.4), [0, 0, -0.035]), [0.056, 0.15, 0.055]), // triceps
      capF(E, W, 0.056, 0.04),
      ellF(add(L3(E, W, 0.3), [0, 0.012, 0]), [0.058, 0.058, 0.12]), // forearm
      ellF(Fs, [0.046, 0.054, 0.05]), // fist round the grip
      ellF(add(Fs, [0, 0.01, 0.035]), [0.04, 0.045, 0.022]), // knuckles
      capF(add(Fs, [-s * 0.035, 0.03, 0.01]), add(Fs, [-s * 0.03, 0.045, 0.045]), 0.016, 0.013), // thumb
      capF(H, K, 0.105, 0.064),
      ellF(add(L3(H, K, 0.4), [0, 0, 0.03]), [0.085, 0.2, 0.08]), // quadriceps
      ellF(add(L3(H, K, 0.45), [0, 0, -0.04]), [0.075, 0.19, 0.07]), // hamstrings
      ellF(K, [0.058, 0.06, 0.064]),
      capF(K, A, 0.058, 0.038),
      ellF(add(L3(K, A, 0.28), [0, 0, -0.04]), [0.06, 0.13, 0.06]), // calf
      ellF(add(A, [0, -0.055, -0.03]), [0.045, 0.05, 0.06]), // heel
      capF(add(A, [0, -0.07, 0.0]), [s * 0.13, 0.035, 0.2], 0.05, 0.034), // foot
    );
  }
  const TR = Un(0.05, trunk), LB = Un(0.03, limbs);
  const BODYS: F = (x, y, z) => {
    const a = TR(x, y, z), b = LB(x, y, z);
    const h = clamp(0.5 + (0.5 * (b - a)) / 0.04, 0, 1);
    return Math.max(lerp(b, a, h) - 0.04 * h * (1 - h), 0.008 - y);
  };
  const ink: Paint = (_x, _y, _z, n) => tone(INK, n, 0.05);
  const bones: CutBone[] = [
    { part: 'pelvis', a: [0, 1.08, -0.01], b: [0, 1.38, 0], r: 0.2 },
    { part: 'torso', a: [0, 1.42, 0], b: [0, 2.05, 0], r: 0.24 },
  ];
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const side = (x: number) => x * s > 0.02;
    bones.push(
      { part: 'arm' + sf, a: fx(SH, s), b: fx(EL, s), r: 0.085, only: (x) => x * s > 0.2 },
      { part: 'fore' + sf, a: fx(EL, s), b: fx(FIST, s), r: 0.07, only: (x) => x * s > 0.2 },
      { part: 'thigh' + sf, a: fx(HIP, s), b: fx(KNEE, s), r: 0.11, only: (x, y) => side(x) && y < 1.25 },
      { part: 'shin' + sf, a: fx(KNEE, s), b: [s * 0.13, 0.03, 0.18], r: 0.075, only: (x, y) => side(x) && y < 0.72 },
    );
  }
  const BB: Box = [[-0.5, 0, -0.3], [0.5, 2.16, 0.48]];
  cutRast(cb, VS, BB, BODYS, ink, 0, bones);

  // ------------------------------------------------------------------ worn gear: thickened body shells restricted to a region
  const gear = (t: number, region: F): F => (x, y, z) => Math.max(BODYS(x, y, z) - t, region(x, y, z));
  // usekh collar: bead rows round the neck over the chest, shoulders and back
  const collR = (x: number, z: number) => Math.hypot(x, (z + 0.01) * 1.25);
  const collar = gear(0.014, (x, y, z) => Math.max(0.09 - collR(x, z), collR(x, z) - 0.25 - (z > 0 ? 0.02 : 0), 1.77 - y));
  const BEAD = [GOLD, LAPIS, CARN, GOLD, TURQ, LAPIS, GOLD, CARN, TURQ, GOLD];
  cutRast(cb, VS, [[-0.36, 1.74, -0.26], [0.36, 2.08, 0.26]], collar, (x, y, z, n) => {
    const r = collR(x, z);
    const [row, gap] = beadAt(Math.atan2(x, z) * r, r - 0.09, VS, 1, 2);
    const R = BEAD[clamp(row, 0, BEAD.length - 1)];
    if (row >= BEAD.length - 1) {
      // the outer row: gold drop pendants
      return frac((Math.atan2(x, z) * r) / (VS * 3)) < 0.34 ? tone(GOLD, n, 0.1) : tone(LAPIS, n);
    }
    const c = tone(R, n, 0.12);
    return gap && R !== GOLD ? shd(R, c) : c;
  }, flOf, bones);
  // gold armlets under the deltoids; leather bracers with gold edges on the forearms
  for (const s of [1, -1]) {
    const S = fx(SH, s), E = fx(EL, s), W = fx(WR, s);
    const ax = nrm(sub(E, S)), fa = nrm(sub(W, E));
    const armlet = gear(0.012, (x, y, z) => Math.abs(dot(sub([x, y, z], S), ax) - 0.17) - 0.028);
    const bracer = gear(0.012, (x, y, z) => Math.abs(dot(sub([x, y, z], E), fa) - 0.22) - 0.085);
    cutRast(cb, VS, [add(S, [-0.15, -0.3, -0.15]), add(S, [0.15, 0.05, 0.15])], armlet, (x, y, z, n) => {
      const t = dot(sub([x, y, z], S), ax) - 0.17;
      return Math.abs(t) > 0.018 ? shd(GOLD, tone(GOLD, n, 0.1)) : Math.abs(t) < 0.006 ? tone(LAPIS, n) : tone(GOLD, n, 0.1);
    }, flOf, bones);
    cutRast(cb, VS, [add(E, [-0.12, -0.15, -0.05]), add(W, [0.12, 0.12, 0.08])], bracer, (x, y, z, n) => {
      const t = dot(sub([x, y, z], E), fa) - 0.22;
      if (Math.abs(t) > 0.068) return tone(GOLD, n, 0.1);
      const [a, b] = faceUV(x, y, z, n);
      return tex(LEATH, tone(LEATH, n), grain(a, b, VS, 5, 6));
    }, flOf, bones);
  }
  // sandals: leather soles, gold straps over the instep
  for (const s of [1, -1]) {
    const A = fx(ANK, s);
    const sandal = gear(0.01, (x, y, z) => {
      const sole = y - 0.03;
      const strap = Math.min(Math.abs(z - (A[2] + 0.08)) - 0.016, Math.abs(y - 0.1) - 0.016 + (z < A[2] - 0.02 ? 1 : 0));
      return Math.max(Math.min(sole, strap), Math.abs(x - A[0]) - 0.09, y - 0.13);
    });
    cutRast(cb, VS, [[A[0] - 0.12, -0.01, -0.12], [A[0] + 0.12, 0.16, 0.3]], sandal, (_x, y, _z, n) => (y < 0.032 ? (y < 0.016 ? LEATH.dk : tone(LEATH, n)) : tone(GOLD, n, 0.1)), flOf, bones);
  }

  // ------------------------------------------------------------------ the shendyt kilt, gold belt and the apron
  const kiltF: F = (x, y, z) => {
    const t = clamp((1.36 - y) / 0.56, 0, 1);
    const rx = lerp(0.2, 0.29, t), rz = lerp(0.15, 0.25, t), zc = lerp(-0.005, 0.01, t);
    const q = Math.hypot(x / rx, (z - zc) / rz);
    const hem = 0.8 + 0.035 * Math.max(0, Math.cos(Math.atan2(x, z) - 0.6)); // the wrap rises over the left thigh
    return Math.max((q - 1) * Math.min(rx, rz), hem - y, y - 1.37);
  };
  const kiltBones: CutBone[] = [
    { part: 'pelvis', a: [0, 1.22, 0], b: [0, 1.4, 0], r: 0.22 },
    { part: 'thigh_l', a: [0.14, 1.12, 0.0], b: [0.15, 0.78, 0.03], r: 0.16, only: (x, y) => x > 0 && y < 1.1 },
    { part: 'thigh_r', a: [-0.14, 1.12, 0.0], b: [-0.15, 0.78, 0.03], r: 0.16, only: (x, y) => x < 0 && y < 1.1 },
  ];
  cutRast(cb, VS, [[-0.34, 0.76, -0.3], [0.34, 1.4, 0.32]], kiltF, (x, y, z, n) => {
    const a = Math.atan2(x, z);
    const c = tone(KILT, n, 0.06);
    // the wrap's overlapping edge runs down the front, hemmed in gold
    const edge = a - (0.35 + (1.36 - y) * 0.6);
    if (Math.abs(edge) < 0.05 && z > 0) return tone(GOLD, n, 0.1);
    if (y < 0.82 + 0.035 * Math.max(0, Math.cos(a - 0.6)) && Math.abs(edge) > 0.05) return shd(KILT, c); // rolled hem
    const r = Math.hypot(x, z);
    return tex(KILT, c, pleat(a * r * (1 + (1.36 - y) * 0.6), VS, 4));
  }, flOf, kiltBones);
  const belt = (x: number, y: number, z: number) => Math.max(kiltF(x, y, z) - 0.014, Math.abs(y - 1.335) - 0.038);
  cutRast(cb, VS, [[-0.3, 1.27, -0.26], [0.3, 1.4, 0.26]], belt, (x, y, z, n) => {
    if (z > 0.1 && Math.abs(x) < 0.05) return Math.abs(x) < 0.035 && Math.abs(y - 1.335) < 0.026 ? tone(LAPIS, n, 0.1) : tone(GOLD, n, 0.15); // cartouche
    const v = Math.abs(y - 1.335);
    return v > 0.026 ? shd(GOLD, tone(GOLD, n, 0.1)) : hammer(GOLD, tone(GOLD, n, 0.1), x, y, z, n, 0.045);
  }, flOf, [{ part: 'pelvis', a: [0, 1.3, 0], b: [0, 1.37, 0], r: 1 }]);
  // the stiff apron: a flared panel in gold and lapis stripes with a gold border
  const apronF: F = (x, y, z) => {
    const t = clamp((1.3 - y) / 0.48, 0, 1);
    const w = lerp(0.07, 0.13, t);
    const zf = 0.205 + t * 0.07;
    return Math.max(Math.abs(x) - w, Math.abs(z - zf) - 0.014, y - 1.3, 0.83 - y);
  };
  cb.rast('apron', [[-0.16, 0.8, 0.14], [0.16, 1.32, 0.32]], apronF, (x, y, _z, n) => {
    const t = clamp((1.3 - y) / 0.48, 0, 1), w = lerp(0.07, 0.13, t);
    if (Math.abs(x) > w - 0.022 || y < 0.855) return tone(GOLD, n, 0.12);
    if (y > 1.25) return tone(LAPIS, n);
    const X = Math.floor((x + w) / (VS * 2));
    const c = X % 3 === 1 ? tone(GOLD, n, 0.12) : X % 3 === 2 ? tone(CARN, n) : tone(LAPIS, n);
    return frac(y / (VS * 6)) < 0.17 ? (X % 3 === 1 ? GOLD.sh : c) : c;
  }, flOf);

  // ------------------------------------------------------------------ the head (shadow) and the nemes
  const head: F[] = [
    ellF([0, 2.305, -0.005], [0.098, 0.118, 0.112]), // cranium
    ellF([0, 2.33, 0.075], [0.085, 0.04, 0.05]), // brow
    capF([0, 2.315, 0.108], [0, 2.255, 0.13], 0.017, 0.02), // nose
    ellF([0.055, 2.27, 0.075], [0.035, 0.035, 0.04]), // cheekbone
    ellF([-0.055, 2.27, 0.075], [0.035, 0.035, 0.04]),
    capF([0, 2.23, 0.0], [0, 2.18, 0.085], 0.072, 0.042), // jaw
    ellF([0, 2.172, 0.1], [0.038, 0.032, 0.03]), // chin
    capF([0, 2.0, -0.02], [0, 2.18, 0.01], 0.068, 0.062), // neck
  ];
  const HD = Un(0.03, head);
  const jawOnly = (x: number, y: number, z: number) => y < 2.215 - Math.max(0, 0.06 - z) * 0.4 && z > 0.0 && Math.abs(x) < 0.085 && y > 2.12;
  const hb: Box = [[-0.2, 1.96, -0.2], [0.2, 2.46, 0.2]];
  const inkH: Paint = (_x, _y, _z, n) => tone(INK, n, 0.05);
  cb.rast('head', hb, HD, inkH, 0, (x, y, z) => !jawOnly(x, y, z));
  cb.rast('jaw', hb, HD, inkH, 0, jawOnly);
  // nemes: the crown cloth (front edge above the brow), flaring wings behind the jaw, a queue
  const crown = ellF([0, 2.318, -0.012], [0.124, 0.13, 0.135]);
  const nemesTop: F = (x, y, z) => Math.max(crown(x, y, z), 2.345 - y + Math.max(0, -z - 0.02) * 3, -(HD(x, y, z) - 0.002) - 0.03);
  const wings: F[] = [];
  for (const s of [1, -1]) {
    const w = loft([[s * 0.11, 2.35, 0.0], [s * 0.16, 2.2, -0.01], [s * 0.2, 2.06, -0.025]], (t) => lerp(0.085, 0.12, t), () => 0.018, { ref: [0, 0, 1], n: 3, N: 16 });
    wings.push(w.f);
  }
  const queue = capF([0, 2.24, -0.115], [0, 1.98, -0.14], 0.04, 0.026);
  const band = (x: number, y: number, z: number) => Math.max(crown(x, y, z) - 0.006, Math.abs(y - 2.352) - 0.011, -z - 0.04);
  const NEMES: F = (x, y, z) => Math.min(nemesTop(x, y, z), wings[0](x, y, z), wings[1](x, y, z), queue(x, y, z), band(x, y, z));
  cb.rast('head', [[-0.28, 1.94, -0.22], [0.28, 2.5, 0.2]], NEMES, (x, y, z, n) => {
    if (band(x, y, z) < HVS * 0.6) return Math.abs(x) < 0.02 && z > 0.08 ? tone(CARN, n, 0.1) : tone(GOLD, n, 0.15);
    if (queue(x, y, z) < HVS * 0.6) return frac(y / (HVS * 5)) < 0.4 ? tone(GOLD, n, 0.12) : tone(LAPIS, n);
    // stripes: gold and lapis bands down the cloth, an inked line between them
    const Y = (y - 2.35) / HVS;
    const k = ((Math.floor(-Y / 3) % 2) + 2) % 2;
    const R = k ? LAPIS : GOLD;
    const c = tone(R, n, 0.1);
    return frac(-Y / 3) < 0.34 && k === 0 ? shd(R, c) : c;
  }, flOf);
  // lappets: two ribbed bands falling over the chest in front of the shoulders (they sway)
  for (const s of [1, -1]) {
    const lp = loft([[s * 0.17, 2.1, 0.02], [s * 0.165, 1.96, 0.06], [s * 0.15, 1.82, 0.1]], (t) => lerp(0.052, 0.045, t), () => 0.016, { ref: [1, 0, 0], n: 3, N: 14 });
    cb.rast(s > 0 ? 'ear_l' : 'ear_r', [[s * 0.17 - 0.1, 1.76, -0.05], [s * 0.17 + 0.1, 2.16, 0.16]], lp.f, (x, y, z, n) => {
      const [t, u] = lp.at(x, y, z);
      if (t > 0.94) return tone(GOLD, n, 0.15);
      const k = Math.floor(y / (HVS * 3)) & 1;
      const R = k ? LAPIS : GOLD;
      const c = tone(R, n, 0.1);
      return Math.abs(u) > 0.04 ? shd(R, c) : c;
    }, flOf);
  }

  // ------------------------------------------------------------------ the shield: tall, round-topped, cowhide on a gold rim
  {
    const SC: V = [0.24, 1.44, 0.48];
    const N = nrm([0.6, 0, 1]), U: V = [0, 1, 0], X = nrm(cross(U, N));
    const loc = (x: number, y: number, z: number): V => {
      const d = sub([x, y, z], SC);
      return [dot(d, X), dot(d, U), dot(d, N)];
    };
    const Wd = 0.26, top = 0.5, bot = -0.44;
    const shape2 = (u: number, v: number) => {
      // a round top (semicircle) on straight sides that taper a little to the base
      if (v > top - Wd) return Math.hypot(u, v - (top - Wd)) - Wd;
      const w = lerp(Wd * 0.84, Wd, (v - bot) / (top - Wd - bot));
      return Math.max(Math.abs(u) - w, bot - v);
    };
    const shieldF: F = (x, y, z) => {
      const [u, v, w] = loc(x, y, z);
      const d2 = shape2(u, v);
      const bul = 0.03 * Math.max(0, 1 - (u * u) / (Wd * Wd));
      return Math.max(d2, Math.abs(w - bul * 0.5) - 0.02 - bul * 0.5);
    };
    const bossC: V = add(SC, add(mul(U, 0.3), mul(N, 0.045)));
    const boss: F = (x, y, z) => {
      const d = sub([x, y, z], bossC);
      const a = dot(d, N), r = Math.hypot(dot(d, X), dot(d, U));
      return Math.max(r - 0.075, Math.abs(a) - 0.02 + r * 0.12);
    };
    const wingF: F = (x, y, z) => {
      const [u, v, w] = loc(x, y, z);
      const au = Math.abs(u);
      const vy = v - 0.3 - 0.04 * Math.sin((au / 0.26) * Math.PI) + au * 0.08;
      return Math.max(au - 0.25, Math.abs(vy) - (0.045 - au * 0.09), Math.abs(w - 0.04) - 0.012, 0.05 - au);
    };
    const all: F = (x, y, z) => Math.min(shieldF(x, y, z), boss(x, y, z), wingF(x, y, z));
    cb.rast('shield', [sub(SC, [0.42, 0.62, 0.3]), add(SC, [0.42, 0.62, 0.3])], all, (x, y, z, n) => {
      const [u, v, w] = loc(x, y, z);
      if (boss(x, y, z) < VS * 0.7) {
        const d = sub([x, y, z], bossC), r = Math.hypot(dot(d, X), dot(d, U));
        return r < 0.03 ? tone(CARN, n, 0.15) : r > 0.062 ? shd(GOLD, tone(GOLD, n, 0.1)) : hammered(x, y, z, n, 0.03);
      }
      if (wingF(x, y, z) < VS * 0.7) {
        // feather rows across the wings
        const au = Math.abs(u);
        const c = frac(au / (VS * 3)) < 0.34 ? GOLD.sh : tone(GOLD, n, 0.12);
        return v < 0.3 - 0.02 && frac(au / (VS * 3)) > 0.34 ? tone(LAPIS, n) : c;
      }
      if (w < -0.005) {
        // the back: planked wood, a leather strap
        if (Math.abs(v) < 0.05) return tone(LEATH, n);
        return tex(WOOD, tone(WOOD, n), grain(u, v, VS, 5, 9));
      }
      const e = -shape2(u, v);
      if (e < 0.04) {
        // the gold rim with a row of rivets
        const along = v > top - Wd ? Math.atan2(v - (top - Wd), u) * Wd : v + Math.sign(u) * 3;
        return e > 0.016 && e < 0.034 && frac(along / (VS * 4)) < 0.25 ? GOLD.hi : tone(GOLD, n, 0.1);
      }
      // cowhide: irregular patches (one hide cell each), a dark rim round every patch
      const [edge, id] = facets(u + 3, v + 3, 0.5, 0.13);
      const patch = id < 0.38;
      const c = patch ? tone(HIDE_B, n) : tone(HIDE, n);
      return edge < VS * 0.7 && patch ? shd(HIDE_B, c) : c;
    }, flOf);
    cb.sock('shield_face', 'shield', add(SC, [0, 0.1, 0.1]));
  }

  // ------------------------------------------------------------------ the khepesh (bronze, gold-inlaid fuller, wrapped grip)
  {
    const G = fx(FIST, -1);
    const A = nrm([0, 1, 0.22]), side: V = nrm([1, 0, 0.9]);
    const Uv = nrm(cross(side, A)), Xv = nrm(cross(A, Uv));
    const w = (s: number, u: number, x = 0): V => add(G, add(mul(A, s), add(mul(Uv, u), mul(Xv, x))));
    const K = 1.45;
    const grip = capF(w(-0.1, 0), w(0.08, 0), 0.02, 0.018);
    const pommel = ellF(w(-0.11, 0), [0.026, 0.026, 0.026]);
    const guardF = capF(w(0.085, -0.03), w(0.085, 0.03), 0.012, 0.012);
    const neck = capF(w(0.085, 0), w(0.2 * K, 0.006), 0.016, 0.014);
    const cl: V[] = [w(0.19 * K, 0.006), w(0.3 * K, 0.06), w(0.4 * K, 0.065), w(0.47 * K, 0.0), w(0.48 * K, -0.1), w(0.44 * K, -0.16)];
    const HB = (t: number) => lerp(0.04, 0.095, Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) * (1 - sstep(0.75, 1, t) * 0.75);
    const blade = loft(cl, () => 0.007, HB, { ref: Xv, n: 2.2, N: 36 });
    const kF = Un(0.006, [grip, pommel, guardF, neck, blade.f]);
    cb.rast('weapon', [sub(G, [0.15, 0.2, 0.25]), add(G, [0.15, 0.82, 0.4])], kF, (x, y, z, n) => {
      const d = sub([x, y, z], G);
      const s = dot(d, A);
      if (grip(x, y, z) < HVS * 0.8 && s > -0.09 && s < 0.075) return frac(s / (HVS * 3)) < 0.34 ? LEATH.dk : tone(LEATH, n, 0.05);
      if (pommel(x, y, z) < HVS || guardF(x, y, z) < HVS) return tone(GOLD, n, 0.15);
      if (blade.f(x, y, z) < HVS * 0.8 && s > 0.19 * K) {
        const [t, , v] = blade.at(x, y, z);
        const H = HB(t);
        if (v < -H * 0.6) return BRONZE.hi; // the honed edge
        if (Math.abs(v + H * 0.05) < H * 0.16 && t > 0.08 && t < 0.78) return tone(GOLD, n, 0.2); // gold-inlaid fuller
        return tone(BRONZE, n, 0.1);
      }
      return tone(BRONZE, n, 0.1);
    }, flOf);
    cb.sock('blade', 'weapon', w(0.47 * K, -0.06));
  }

  cb.sock('cape_anchor', 'torso', [0, 1.98, -0.17]);
  cb.sock('mouth', 'head', [0, 2.2, 0.12]);
  cb.sock('head_top', 'head', [0, 2.45, 0.0]);
  return cb.build({
    kind: 'cleo_guard',
    shadow: true,
    height: 2.45,
    radius: 0.55,
    hipY: HIP[1],
    kneeY: KNEE[1],
    thigh: HIP[1] - KNEE[1],
    shin: KNEE[1] - ANK[1],
    hit: [
      { node: 'head', r: 0.2, part: 'head', weak: 1.6, offset: [0, 0.2, 0.08] },
      { node: 'torso', r: 0.34, part: 'torso', weak: 1, offset: [0, 0.27, 0] },
      { node: 'pelvis', r: 0.3, part: 'pelvis', weak: 0.9, offset: [0, -0.05, 0] },
      { node: 'shield', r: 0.5, part: 'shield', weak: 1, offset: [-0.13, 0, 0.16] },
    ],
    headFrac: 2.29 / 2.45,
  });
}

let CACHE: RigSpec | null = null;
/** Cleopatra's royal guard (a shadow figure in Egyptian guard gear) */
export function cleoGuardRig(): RigSpec {
  return (CACHE ??= build());
}
