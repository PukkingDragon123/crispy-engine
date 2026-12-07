// Real toads for the hideout hearth: Mama Toad, who knits by the fire in her rocking chair, and her
// toadlets. SDF sculpts on the critter kit (enemies/critterKit.ts, creatures/faunaKit.ts), sculpted in
// "toad units" (T: 1/100 of the snout-vent length) in the toad's natural sit, then posed: Mama's trunk
// is pitched back about the rump into her chair and her head bowed over the knitting.
//  - Anatomy: a heavy squat body with a sacral hump and broad flanks settling onto a pale belly; a
//    broad flat head with bony cranial crests and a blunt snout; big golden eyes with horizontal
//    pupils and reticulated irises under heavy hooded upper lids, a real lower lid that rises to blink;
//    kidney-shaped parotoid glands behind the eyes, peppered with pores; a ringed tympanum; stout arms
//    on in-turned hands, long folded hind legs with five long webbed toes.
//  - Texture (CONTRACT.md rule 4): modelled warts on the back, head and legs (dark keratin or pale
//    tips, a lit flank), soft dark blotches between them, a dark stripe from the eye through the
//    tympanum, a pale upper-lip stripe and the dark mouth line, barred legs, a granular cream belly.
//  - Mama is a grandmother through her pose and her things: a crocheted shell-stitch shawl with lace
//    holes and a fringe, half-moon wire spectacles low on her snout with a beaded chain, two birch
//    needles with walnut knobs and brass caps, and a striped scarf on the go.
// RIG (faces +Z, LEFT = +X, origin on the ground / seat under the body):
//   body (root) -> head -> jaw -> throat; head -> eye_l / eye_r (golden globes; aim them by rotating),
//   lid_l / lid_r (lower lids: blink = rotate about meta.blink.l / r by up to meta.blink.close),
//   [mama] specs -> lenses; body -> belly (breathing), arm_l -> fore_l (forearm and hand; [mama] the
//   needle, and knit on the left one); body -> thigh_l -> shin_l -> foot_l (and _r); [mama] body -> shawl
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF, mulRGB } from '../enemies/real/sculpt';
import { R5, CATCH, pebble, torusF } from '../enemies/critterKit';
import { type V, type Ramp, ellF, capF, smin, smax, tone, tex, faceUV, frac, clamp, nrm, cross, dot, sub, add, mul, L3, sstep } from '../enemies/sdf';
import { CB, smU, bumps, chain } from './faunaKit';

// ================================================================ palettes
interface ToadPal { base: number; light: number; dark: number; rim: number; flank: number; belly: number; wart: number; tipDark: number; tipLight: number; parotoid: number; band: number; legUnder: number; lid: number; stripe: number }
const MAMA_PAL: ToadPal = { base: 0x76683f, light: 0xa48a54, dark: 0x4b412b, rim: 0x3c3323, flank: 0x96805a, belly: 0xe0d5b8, wart: 0xa2814f, tipDark: 0x4a301e, tipLight: 0xc9ac74, parotoid: 0x8c7748, band: 0x43372a, legUnder: 0xc6ad7a, lid: 0x8e7c58, stripe: 0xb5a36c };
const BABY_PALS: ToadPal[] = [
  { ...MAMA_PAL, base: 0x7c7346, light: 0xa69658, dark: 0x4e4a2e, wart: 0x9e8a52, parotoid: 0x8a8050 }, // olive
  { ...MAMA_PAL, base: 0x8a6438, light: 0xb08850, dark: 0x553a22, rim: 0x432c1a, flank: 0xa07c56, wart: 0xae7c48, parotoid: 0x96703e, tipDark: 0x5a2c18 }, // rusty brown
  { ...MAMA_PAL, base: 0x6c6452, light: 0x948a70, dark: 0x463f34, rim: 0x37312a, flank: 0x8c826c, wart: 0x948670, parotoid: 0x7c735c, tipLight: 0xd4c8a8 }, // grey-brown
  { ...MAMA_PAL, base: 0x8a7a44, light: 0xbaa060, dark: 0x5a4a2a, flank: 0xa8905e, wart: 0xb89858, parotoid: 0x9a8650, stripe: 0xd2c080 }, // ochre
];
const ramp = (c: number): Ramp => R5(mulRGB(c, 1.32), mulRGB(c, 1.15), c, mulRGB(c, 0.8), mulRGB(c, 0.6));
const EYE = { gold: 0xd6a03a, goldHi: 0xf0c868, vein: 0x6c4416, limbus: 0x3e2c14, globe: 0x2a2018, pupil: 0x0a0806 };
const MOUTH = 0xc27468;
const SHAWL = { rose: ramp(0x9e4a40), cream: ramp(0xdccfae), mustard: ramp(0xc4943c) };
const GOLD = R5(0xfff0b0, 0xe8c872, 0xc9a254, 0x9a7a34, 0x5e4618);
const BIRCH = R5(0xfff0c8, 0xf0d8a0, 0xdcbc80, 0xc0a064, 0x8a7046);
const KNIT = [ramp(0xd0a040), ramp(0xa8482c), ramp(0xe4d6b4), ramp(0x5a6e8a)];

const rotX = (v: V, a: number): V => {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
};

interface ToadCfg { name: string; u: number; vs: number; hvs: number; evs: number; pal: ToadPal; eyeT: number; mama: boolean; seed: number; wart: [number, number, number] }

function toad(cfg: ToadCfg): RigSpec {
  const { u, mama, seed } = cfg;
  const pal = cfg.pal;
  const RB = ramp(pal.base), RF = ramp(pal.flank), RW = ramp(pal.wart), RBe = ramp(pal.belly), RP = ramp(pal.parotoid), RU = ramp(pal.legUnder), RL = ramp(pal.lid);
  const cb = new CB(cfg.name, cfg.vs);
  /** rig T-space <-> metres */
  const W = (p: V): V => mul(p, u);
  const Tp = (x: number, y: number, z: number): V => [x / u, y / u, z / u];
  const BOX = (a: V, b: V): [V, V] => [W(a), W(b)];

  // ---------------------------------------------------------------- pose
  const PIV: V = [0, 4, -40], NECK: V = [0, 30, 14];
  const A = mama ? -0.3 : 0, H = mama ? 0.2 : 0;
  let lift = 0;
  let NR: V = [0, 0, 0];
  const trunk = (v: V): V => { const r = rotX(sub(v, PIV), A); return [PIV[0] + r[0], PIV[1] + r[1] + lift, PIV[2] + r[2]]; };
  const head = (v: V): V => add(NR, rotX(sub(trunk(v), NR), H));
  const unTrunk = (p: V): V => add(PIV, rotX([p[0] - PIV[0], p[1] - lift - PIV[1], p[2] - PIV[2]], -A));
  const unHead = (p: V): V => unTrunk(add(NR, rotX(sub(p, NR), -H)));
  const dirT = (d: V, hd = false): V => rotX(d, A + (hd ? H : 0));
  NR = trunk(NECK);

  // ---------------------------------------------------------------- the forms (toad space, T units)
  const [wCell, wR, wAmp] = cfg.wart;
  const wart = (q: V) => bumps(q[0], q[1], q[2], wCell, wR, seed);
  const tE = [
    ellF([0, 21, -16], [33, 16.5, 30], [-0.28, 0, 0]), // main body
    ellF([0, 12, -19], [34, 11, 26]), // belly sagging onto the ground
    ellF([0, 25.5, 6], [27, 14, 16], [-0.35, 0, 0]), // chest and shoulders
    ellF([0, 30.5, -27], [17, 9, 12], [-0.2, 0, 0]), // sacral hump
    ellF([17, 17, -12], [15, 11, 22]), ellF([-17, 17, -12], [15, 11, 22]), // flanks
  ];
  const dorsal = (q: V) => clamp((q[1] - 13) / 8, 0, 1);
  const trunkD = (q: V) => smU(5, ...tE.map((f) => f(...q))) - wAmp * dorsal(q) * wart(q)[0];
  const EYE_T: V = [15.6, 39.6, 27.2], eR = cfg.eyeT;
  const TYMP: V = [19.6, 34.6, 14.2];
  const hE = [
    ellF([0, 31.5, 24], [22.5, 10.5, 17], [-0.12, 0, 0]), // broad flat skull
    ellF([0, 29.5, 37], [15.5, 8, 10.5], [0.12, 0, 0]), // blunt snout
    ellF([0, 25.5, 21], [23.5, 8.5, 14]), // jaws and cheeks
  ];
  const paro: ((x: number, y: number, z: number) => number)[] = [];
  for (const s of [1, -1]) {
    hE.push(ellF([s * 12.2, 42.6, 24.4], [6.8, 3.3, 8.6], [0.05, s * 0.25, 0])); // heavy hooded upper lid
    hE.push(capF([s * 6.5, 40.2, 35], [s * 8.6, 41.4, 26], 1.5, 1.9), capF([s * 8.6, 41.4, 26], [s * 12.8, 40, 17], 1.8, 1.4)); // cranial crests
    paro.push(ellF([s * 15.6, 38.6, 8.5], [7, 5.2, 10.5], [-0.12, s * 0.32, 0]), ellF([s * 18, 36.6, -1], [6, 4.6, 7.5], [-0.08, s * 0.46, 0]));
  }
  const nearTymp = (q: V) => Math.hypot(Math.abs(q[0]) - TYMP[0], q[1] - TYMP[1], q[2] - TYMP[2]);
  const headD = (q: V) => {
    let f = smU(2.6, ...hE.map((g) => g(...q)));
    f = smin(f, smU(2.2, ...paro.map((g) => g(...q))), 2.2);
    const wm = clamp((q[1] - 31) / 5, 0, 1) * clamp((nearTymp(q) - 3.5) / 2, 0, 1);
    f -= wAmp * 0.8 * wm * wart(q)[0];
    for (const s of [1, -1]) f = smax(f, -(Math.hypot(q[0] - s * EYE_T[0], q[1] - EYE_T[1], q[2] - EYE_T[2]) - eR * 1.02), 0.6);
    return f;
  };
  const mouthY = (z: number) => 25.3 + Math.max(0, z - 15) * 0.05;
  const throatE = ellF([0, 20.5, 30], [15.5, 6.5, 12.5]);
  const fT = (P: V) => trunkD(unTrunk(P));
  const fH = (P: V) => headD(unHead(P));
  const mass = (P: V) => smin(fT(P), fH(P), 3);

  // Mama sits on her seat: lift the trunk until its lowest point rests on y = 0
  if (mama) {
    let lo = Infinity;
    for (let x = -30; x <= 30; x += 6)
      for (let z = -80; z <= 30; z += 3)
        for (let y = -30; y < 30; y += 0.5) if (fT([x, y, z]) <= 0) { lo = Math.min(lo, y); break; }
    lift = -lo + 0.3;
    NR = trunk(NECK);
  }

  // ---------------------------------------------------------------- skin
  const flags = (c: number) => (c === GOLD.lt || c === GOLD.base || c === GOLD.sh || c === GOLD.hi ? VF.SOLID | VF.METAL : VF.SOLID);
  const skin = (P: V, x: number, y: number, z: number, n: V, d: number, vs: number): number => {
    if (d < -vs * 0.8) {
      // the inside of the mouth, seen when the jaw drops
      const q = unHead(P);
      return q[2] > 17 && Math.abs(q[1] - mouthY(q[2])) < (vs / u) * 1.6 ? MOUTH : RB.base;
    }
    const inHead = fH(P) < fT(P) + 0.5;
    const q = inHead ? unHead(P) : unTrunk(P);
    if (inHead && q[2] > 15) {
      const my = mouthY(q[2]);
      if (Math.abs(q[1] - my) < 0.55 && q[2] > 17) return pal.rim;
      if (q[1] < my) return tex(RBe, tone(RBe, n, 0.1), pebble(...faceUV(x, y, z, n), vs, 3, 3) === 1 ? 1 : 0);
      if (q[1] < my + 2.1 && q[2] > 19) return tone(ramp(pal.stripe), n, 0.1);
      for (const s of [1, -1]) {
        if (Math.hypot(q[0] - s * 3.4, q[1] - 34.2, q[2] - 45.2) < 1.1) return 0x241a12; // nostrils
        // the dark stripe from the eye back through the tympanum
        const a: V = [s * 17.5, 37.6, 22], b: V = [s * 21, 33.4, 4];
        const ab = sub(b, a), t = clamp(dot(sub(q, a), ab) / dot(ab, ab), 0, 1);
        const ds = Math.hypot(...sub(q, add(a, mul(ab, t))));
        const tp = nearTymp(q);
        if (tp < 3.6 && Math.sign(q[0]) === s) return tp < 2.6 ? tone(ramp(pal.dark), n, 0.3) : tone(RF, n, 0.4);
        if (ds < 1.9 && Math.abs(q[0]) > 12) return tone(ramp(pal.band), n, 0);
      }
    }
    // parotoids: peppered with pores
    if (Math.min(...paro.map((g) => g(...q))) < 0.6 && inHead) return bumps(q[0], q[1], q[2], 2.3, 0.9, seed + 9)[0] > 0.25 ? pal.rim : tone(RP, n, 0.05);
    if (q[1] < 13 && n[1] < 0.25) return tex(RBe, tone(RBe, n, 0.1), pebble(...faceUV(x, y, z, n), vs, 3, 3) === 1 ? 1 : 0);
    const dm = inHead ? clamp((q[1] - 31) / 5, 0, 1) : dorsal(q);
    const [wh, wid] = wart(q);
    if (dm * wh > 0.74) return wid > 0.55 ? pal.tipDark : pal.tipLight;
    if (dm * wh > 0.3) return tone(RW, n, 0.1);
    const blot = bumps(q[0], q[1], q[2], 11, 5.5, seed + 3)[0] > 0.3;
    const R = q[1] < 18 && !inHead ? RF : RB;
    return tone(R, n, blot ? -0.42 : 0.05);
  };
  const skinPaint = (vs: number) => (x: number, y: number, z: number, n: V, d: number) => skin(Tp(x, y, z), x, y, z, n, d, vs);

  // ---- Mama's crocheted shawl (part of the body sculpt, so it never doubles the skin under it):
  // shell stitch in rose, cream and mustard bands with lace holes; the fringe and beads are 'shawl'
  const ctr = trunk([0, 22, -16]);
  const hem = (phi: number) => 18 + 15 * Math.pow(Math.min(1.45, Math.abs(phi) / (Math.PI / 2)), 1.3) + lift;
  const zTop = (ax: number) => -5 + 17 * sstep(11, 25, ax);
  const cell = (P: V) => {
    const phi = Math.atan2(Math.abs(P[0] - ctr[0]), -(P[2] - ctr[2]));
    const rowV = P[1] - hem(phi), arc = phi * 30, row = Math.floor(rowV / 2.7);
    return { phi, rowV, row, fan: frac(arc / 4.6 + (row & 1) * 0.5), sub: frac(rowV / 2.7) };
  };
  const shawlD = (P: V, f: number) => {
    if (!mama) return 1e9;
    const qt = unTrunk(P), c = cell(P);
    if (c.row % 6 === 1 && c.fan < 0.16 && c.rowV > 3) return 1e9; // lacy openwork between the shells
    return Math.max(f - 2.2, qt[2] - zTop(Math.abs(qt[0])), -c.rowV);
  };
  const shawlPaint = (P: V, n: V) => {
    const qt = unTrunk(P), c = cell(P);
    let R: Ramp;
    if (c.rowV < 2.3) R = SHAWL.mustard;
    else if (qt[2] > zTop(Math.abs(qt[0])) - 2.4) R = SHAWL.cream;
    else {
      const band = c.row % 6;
      R = band < 2 ? SHAWL.cream : band === 5 ? SHAWL.mustard : SHAWL.rose;
    }
    const sc = Math.abs(c.fan - 0.5) * 2; // shell fans: a scalloped arc in each cell
    const k = c.sub < 0.2 ? 1 : Math.abs(c.sub - 0.55 - sc * 0.3) < 0.12 ? 2 : sc > 0.86 ? 1 : 0;
    return tex(R, tone(R, n, 0.1), k);
  };

  // ---------------------------------------------------------------- the mass, split into parts
  const big = BOX([-56, -3, -90], [56, 70, 72]);
  const headR = (P: V) => 15 - unHead(P)[2];
  const jawR = (P: V) => { const q = unHead(P); return Math.max(q[1] - mouthY(q[2]) - 0.2, 15 - q[2]); };
  const thrR = (P: V) => { const q = unHead(P); return Math.max(throatE(...q), q[1] - (mouthY(q[2]) - 4.5)); };
  const bellyR = (P: V) => { const q = unTrunk(P); return Math.max(q[1] - 9, Math.abs(q[0]) - 29, -36 - q[2], q[2] - 8); };
  const pBody = trunk([0, 18, -16]);
  cb.p('body', undefined, W(pBody));
  cb.rast('body', big, (x, y, z) => { const P = Tp(x, y, z), f = mass(P); return Math.max(Math.min(f, shawlD(P, f)), -headR(P), -bellyR(P)) * u; }, (x, y, z, n, d) => {
    const P = Tp(x, y, z);
    if (mama && d > -cfg.vs * 2.6 && mass(P) > -0.2 && shawlD(P, mass(P)) <= 0.3) return shawlPaint(P, n);
    return skin(P, x, y, z, n, d, cfg.vs);
  }, flags);
  cb.p('belly', 'body', W(trunk([0, 7, -16])));
  cb.rast('belly', big, (x, y, z) => { const P = Tp(x, y, z); return Math.max(mass(P), bellyR(P), -headR(P)) * u; }, skinPaint(cfg.vs), flags);
  cb.p('head', 'body', W(trunk([0, 30, 14])), cfg.hvs);
  cb.rast('head', big, (x, y, z) => {
    const P = Tp(x, y, z), f = mass(P), hr = headR(P);
    return Math.max(Math.min(Math.max(f, hr), Math.max(f + 2.5, hr - 3)), -jawR(P)) * u;
  }, skinPaint(cfg.hvs), flags);
  cb.p('jaw', 'head', W(head([0, 26.6, 15.5])), cfg.hvs);
  cb.rast('jaw', big, (x, y, z) => { const P = Tp(x, y, z); return Math.max(mass(P), jawR(P), -thrR(P)) * u; }, skinPaint(cfg.hvs), flags);
  cb.p('throat', 'jaw', W(head([0, 20.5, 29])), cfg.hvs);
  cb.rast('throat', big, (x, y, z) => { const P = Tp(x, y, z); return Math.max(mass(P), jawR(P), thrR(P)) * u; }, skinPaint(cfg.hvs), flags);

  // ---------------------------------------------------------------- eyes and lower lids
  const gazeT = nrm([0.62, 0.38, 0.69]);
  const gaze = nrm(dirT(gazeT, true));
  const ldT = nrm([0.3, -1, 0.42]);
  const ld = nrm(dirT(ldT, true));
  const eyeC = (s: number) => head([s * EYE_T[0], EYE_T[1], EYE_T[2]]);
  const toadEye = (c: V, r: number, fwd: V) => {
    const f = fwd, up0: V = [0, 1, 0];
    const side = nrm(cross(up0, f)), up = cross(f, side);
    return (x: number, y: number, z: number) => {
      const d = sub([x, y, z], c), w = dot(d, f) / r;
      if (w < 0.25) return EYE.globe;
      const a = dot(d, side) / r, b = dot(d, up) / r, rr = Math.hypot(a, b);
      if (a > 0.08 && a < 0.4 && b > 0.24 && b < 0.56) return CATCH;
      if ((a / 0.5) ** 2 + (b / 0.2) ** 2 < 1) return EYE.pupil; // the horizontal pupil
      if (rr > 0.86) return EYE.limbus;
      const ang = Math.atan2(b, a);
      if (Math.abs(frac(ang * 2.2 + rr * 3) - 0.5) < 0.09 || Math.abs(frac(rr * 4.2) - 0.5) < 0.07) return EYE.vein; // reticulation
      return rr < 0.56 ? EYE.goldHi : EYE.gold;
    };
  };
  const eyeFl = (c: number) => (c === EYE.gold || c === EYE.goldHi ? VF.SOLID | VF.METAL | VF.EMISSIVE : VF.SOLID | VF.METAL);
  const blink: Record<string, V> = {};
  let blinkClose = 0;
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const c = eyeC(s), gz: V = [s * gaze[0], gaze[1], gaze[2]], lax: V = [s * ld[0], ld[1], ld[2]];
    cb.p('eye' + sf, 'head', W(c), cfg.evs);
    cb.rast('eye' + sf, BOX(sub(c, [eR * 1.3, eR * 1.3, eR * 1.3]), add(c, [eR * 1.3, eR * 1.3, eR * 1.3])), ellF(W(c), [eR * u, eR * u, eR * u]), toadEye(W(c), eR * u, gz), eyeFl);
    // the lower lid: a skin cap under the globe that sweeps up over it
    const r0 = eR * 1.05, r1 = r0 + Math.max(eR * 0.26, (cfg.hvs / u) * 1.2), ch = Math.cos(1.08);
    cb.p('lid' + sf, 'head', W(c), cfg.hvs);
    cb.rast('lid' + sf, BOX(sub(c, [r1 + 1, r1 + 1, r1 + 1]), add(c, [r1 + 1, r1 + 1, r1 + 1])), (x, y, z) => {
      const v = sub(Tp(x, y, z), c), l = Math.hypot(...v) || 1e-6;
      return Math.max(Math.abs(l - (r0 + r1) / 2) - (r1 - r0) / 2, (ch - dot(v, lax) / l) * l) * u;
    }, (x, y, z, n) => {
      const v = sub(Tp(x, y, z), c), l = Math.hypot(...v) || 1e-6;
      return dot(v, lax) / l < Math.cos(0.92) ? pal.rim : tone(RL, n, 0.1);
    });
    blink[s > 0 ? 'l' : 'r'] = nrm(cross(lax, gz));
    blinkClose = Math.acos(clamp(dot(lax, gz), -1, 1)) * 0.92;
  }

  // ---------------------------------------------------------------- limbs: warty, barred, in-turned hands, webbed feet
  const SH = trunk([19, 20, 12]);
  let EL: V, WR: V, HAND: V;
  if (mama) {
    EL = add(SH, [6, -9, 5]);
    WR = add(SH, [-9, -4.5, 13]);
    HAND = add(SH, [-12.5, -3.2, 15.2]);
  } else {
    EL = [25.5, 12.5, 8.5];
    WR = [21, 3.4, 22];
    HAND = [20.4, 1.7, 25];
  }
  const HIP = trunk([15, 12, -36]);
  let KN: V, AN: V, MT: V;
  if (mama) {
    KN = [HIP[0] + 15, Math.max(9, HIP[1] - 2), HIP[2] + 27];
    AN = [KN[0] - 3, 5.4, KN[2] - 27];
    MT = [AN[0] + 4.5, 2.7, AN[2] + 15];
  } else {
    KN = [30, 13, -10];
    AN = [27, 5.4, -38];
    MT = [31.5, 2.7, -23];
  }
  const mn = Math.max(0.9, (cfg.vs / u) * 0.7);
  const hd = nrm(sub(HAND, WR)), hside = nrm(cross(hd, [0, 1, 0])), hup = cross(hside, hd);
  const fingers = mama
    ? [0, 1, 2, 3].map((k) => {
      const b = add(add(HAND, mul(hd, 2.4)), mul(hside, (k - 1.5) * 1.75)), m1 = add(add(b, mul(hd, 1.8)), mul(hup, 2.3)), t1 = add(add(m1, mul(hd, -1)), mul(hup, 0.7));
      return { f: chain([b, m1, t1], (t) => Math.max(mn, 1.3 - t * 0.3)), tip: t1 };
    })
    : [[-0.62, 5.6], [-0.28, 7.6], [0.08, 7], [0.42, 5]].map(([a, len]) => {
      const d = nrm([a, 0, Math.sqrt(1 - a * a)]), b = add(HAND, [0, 0, 1.5]);
      const tip = add(b, mul(d, len));
      return { f: chain([b, add(add(b, mul(d, len * 0.55)), [0, 0.45, 0]), tip], (t) => Math.max(mn, 1.4 - t * 0.35)), tip };
    });
  const toes = [[-0.5, 6.4], [-0.2, 9], [0.1, 11.6], [0.4, 14], [0.74, 8.6]].map(([a, len]) => {
    const b = add(MT, [0, -0.5, 0]), tip = add(b, [Math.sin(a) * len, -0.4, Math.cos(a) * len]);
    return { f: chain([b, add(L3(b, tip, 0.55), [0, 0.5, 0]), tip], (t) => Math.max(mn, 1.6 - t * 0.5)), tip, a, len };
  });
  const webs = toes.slice(0, 4).map((t, i) => {
    const a = (t.a + toes[i + 1].a) / 2, l = Math.min(t.len, toes[i + 1].len) * 0.45;
    return ellF(add(MT, [Math.sin(a) * l, -0.7, Math.cos(a) * l]), [Math.max(2.2, mn * 1.6), Math.max(0.6, mn * 0.8), l * 0.8], [0, a, 0]);
  });
  const limbPaint = (a: V, b: V, vs: number, tips: V[]) => (x: number, y: number, z: number, n: V, d: number) => {
    if (d < -vs * 2.6) return RB.base;
    const P = Tp(x, y, z);
    for (const tp of tips) if (Math.hypot(...sub(P, tp)) < 1.5) return n[1] > 0 ? pal.tipLight : pal.tipDark;
    if (n[1] < -0.15) return tone(RU, n, 0.2);
    const ab = sub(b, a), t = clamp(dot(sub(P, a), ab) / dot(ab, ab), 0, 1) * Math.hypot(...ab);
    const [wh, wid] = wart(P);
    if (wh > 0.74) return wid > 0.55 ? pal.tipDark : pal.tipLight;
    if (frac(t / 7.5) < 0.34) return tone(ramp(pal.band), n, 0.1);
    return wh > 0.3 ? tone(RW, n, 0.05) : tone(RB, n, 0.05);
  };
  const limb = (nm: string, parent: string, piv: V, f: (P: V) => number, paint: ReturnType<typeof limbPaint>, vs: number, lo: V, hi: V) => {
    cb.p(nm, parent, W(piv), vs);
    cb.rast(nm, [W(lo), W(hi)], (x, y, z) => {
      const P = Tp(x, y, z);
      return Math.max(f(P) - wAmp * 0.7 * wart(P)[0] * (P[1] > 6 ? 1 : 0), -(mass(P) + 2)) * u;
    }, paint, flags);
  };
  const fx = (p: V, s: number): V => [p[0] * s, p[1], p[2]];
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const M = (P: V): V => fx(P, s); // mirror a query into the left side
    const armF = (P: V) => { const q = M(P); return smin(capF(SH, EL, 5.6, 4.5)(...q), ellF(L3(SH, EL, 0.4), [5.8, 5.2, 5.8])(...q), 1.6); };
    const foreF = (P: V) => {
      const q = M(P);
      return smU(1.4, capF(EL, WR, 4.6, 3.4)(...q), ellF(L3(EL, WR, 0.3), [4.8, 4.6, 4.8])(...q), ellF(HAND, [4.4, 1.9, 4])(...q), ...fingers.map((g) => g.f(...q)[0]));
    };
    const thighF = (P: V) => { const q = M(P); return smin(capF(HIP, KN, 9.6, 6.3)(...q), ellF(L3(HIP, KN, 0.42), [10.4, 8.6, 11])(...q), 2.4); };
    const shinF = (P: V) => { const q = M(P); return smin(capF(KN, AN, 6, 3.8)(...q), ellF(L3(KN, AN, 0.3), [6.4, 6, 7.4])(...q), 2); };
    const footF = (P: V) => { const q = M(P); return Math.max(smU(1.2, capF(AN, MT, 3.6, 2.6)(...q), ...toes.map((t) => t.f(...q)[0]), ...webs.map((w) => w(...q))), -q[1] * 1); };
    const mp = (pt: V) => fx(pt, s);
    const bx = (pts: V[], m: number): [V, V] => {
      const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
      for (const p of pts.map(mp)) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - m); hi[k] = Math.max(hi[k], p[k] + m); }
      return [lo, hi];
    };
    const tipsM = (l: V[]) => l.map(mp);
    let b = bx([SH, EL], 8);
    limb('arm' + sf, 'body', mp(SH), armF, limbPaint(mp(SH), mp(EL), cfg.vs, []), cfg.vs, ...b);
    b = bx([EL, WR, HAND, ...fingers.map((g) => g.tip)], 7);
    limb('fore' + sf, 'arm' + sf, mp(EL), foreF, limbPaint(mp(EL), mp(WR), cfg.hvs, tipsM(fingers.map((g) => g.tip))), cfg.hvs, ...b);
    b = bx([HIP, KN], 13);
    limb('thigh' + sf, 'body', mp(HIP), thighF, limbPaint(mp(HIP), mp(KN), cfg.vs, []), cfg.vs, ...b);
    b = bx([KN, AN], 9);
    limb('shin' + sf, 'thigh' + sf, mp(KN), shinF, limbPaint(mp(KN), mp(AN), cfg.vs, []), cfg.vs, ...b);
    b = bx([AN, MT, ...toes.map((t) => t.tip)], 5);
    limb('foot' + sf, 'shin' + sf, mp(AN), footF, limbPaint(mp(AN), mp(MT), cfg.hvs, tipsM(toes.map((t) => t.tip))), cfg.hvs, ...b);
  }

  // ---------------------------------------------------------------- Mama's things
  const meta: Record<string, unknown> = {};
  const hug = (p: V, d: V, clear: number) => {
    for (let it = 0; it < 80 && mass(p) < clear; it++) p = add(p, mul(d, 0.4));
    return p;
  };
  if (mama) {
    const fvs = cfg.evs;
    // ---- the needles: polished birch, a walnut knob with a brass cap; crossed over the work
    const G = add(add(HAND, mul(hd, 3.3)), mul(hup, 1.4));
    const dN = nrm([-0.62, 0.56, 0.54]);
    const tip = add(G, mul(dN, 19)), butt = add(G, mul(dN, -10));
    const nr = Math.max(0.8, (fvs / u) * 0.7);
    for (const s of [1, -1]) {
      const m = (p: V) => fx(p, s);
      const nm = s > 0 ? 'fore_l' : 'fore_r';
      const nF = capF(m(butt), m(tip), nr, nr * 0.75), knob = ellF(m(butt), [nr * 2.1, nr * 2.1, nr * 2.1]), cap = ellF(m(sub(butt, mul(dN, nr * 1.5))), [nr * 1.5, nr * 1.5, nr * 1.5]);
      cb.rast(nm, BOX(sub(m(butt), [5, 5, 5]).map((v, k) => Math.min(v, m(tip)[k] - 2)) as V, add(m(butt), [5, 5, 5]).map((v, k) => Math.max(v, m(tip)[k] + 2)) as V), (x, y, z) => Math.min(nF(...Tp(x, y, z)), knob(...Tp(x, y, z)), cap(...Tp(x, y, z))) * u, (x, y, z, n) => {
        const P = Tp(x, y, z);
        if (cap(...P) < 0.3) return tone(GOLD, n, 0.1);
        if (knob(...P) < 0.3) return tone(ramp(0x5a3820), n, 0.1);
        return frac(dot(sub(P, m(butt)), [s * dN[0], dN[1], dN[2]]) / 3.2) < 0.3 ? BIRCH.sh : tone(BIRCH, n, 0.15);
      }, flags);
    }
    // ---- the work: a striped scarf hanging from the left needle against her belly (a knitted V stitch)
    cb.p('knit', 'fore_l', W(G), cfg.hvs);
    const ks = cb.get('knit').s;
    const hang = nrm([0.06, -1, -0.32]), across = nrm(cross(dN, hang));
    const Lk = 25, Wk = 14, st = (cfg.hvs / u) * 0.45;
    for (let a = 3.5; a <= 3.5 + Wk; a += st)
      for (let v = 0; v <= Lk; v += st) {
        let p = add(add(G, mul(dN, a)), mul(hang, v));
        p = add(p, mul(across, Math.sin(v * 0.25 + a * 0.15) * 0.5));
        for (let it = 0; it < 40 && mass(p) < 1.6; it++) p = add(p, [0, 0, 0.5]);
        const band = Math.floor(v / 5.2);
        let R = KNIT[band % 3];
        if (v < 1.2) R = KNIT[1];
        if (v > Lk - 1.6) R = KNIT[3];
        const cu = frac(a / 1.6), rv = frac(v / 1.3);
        const c = Math.abs(Math.abs(cu - 0.5) * 2 - rv) < 0.32 ? R.lt : cu < 0.12 ? R.sh : R.base;
        for (const off of [0, -0.9]) {
          const q = W(add(p, mul(across, off)));
          ks.m.set(ks.i(q[0]), ks.i(q[1]), ks.i(q[2]), off ? R.sh : c);
        }
      }
    meta.knit = { needleTip: W(tip) };

    // ---- half-moon wire spectacles low on her snout, a beaded chain round her neck
    const sp = head([0, 37.2, 45.4]);
    cb.p('specs', 'head', W(sp), fvs);
    cb.p('lenses', 'specs', W(sp), fvs);
    const rw = Math.max(0.5, (fvs / u) * 0.6), rl = 4.3, top = rl * 0.22;
    const upA = dirT([0, 1, -0.3], true);
    for (const s of [1, -1]) {
      const C = head([s * 7.1, 35.6, 44.6]), n = nrm(dirT([s * 0.18, 0.32, 0.93], true));
      const uu = nrm(sub(upA, mul(n, dot(upA, n)))), sd = cross(uu, n);
      const ring = torusF(C, n, rl, rw);
      const bar = capF(add(add(C, mul(uu, top)), mul(sd, -rl * 0.98)), add(add(C, mul(uu, top)), mul(sd, rl * 0.98)), rw, rw);
      const bx = BOX(sub(C, [7, 7, 7]), add(C, [7, 7, 7]));
      cb.rast('specs', bx, (x, y, z) => { const P = Tp(x, y, z); return Math.min(Math.max(ring(...P), dot(sub(P, C), uu) - top), bar(...P)) * u; }, (x, y, z, nn) => tone(GOLD, nn, 0.1), VF.SOLID | VF.METAL);
      cb.rast('lenses', bx, (x, y, z) => {
        const P = Tp(x, y, z), q = sub(P, C), dn = dot(q, n);
        return Math.max(Math.abs(dn) - 0.35, Math.hypot(q[0] - n[0] * dn, q[1] - n[1] * dn, q[2] - n[2] * dn) - (rl - 0.3), dot(q, uu) - (top - 0.3)) * u;
      }, () => 0xe6eef0);
    }
    const Pp = (sx: number, x: number, y: number, z: number) => head([sx * x, y, z]);
    const bridge = chain([Pp(1, 3.1, 36.6, 45.3), Pp(1, 1.3, 37.4, 45.7), Pp(-1, 1.3, 37.4, 45.7), Pp(-1, 3.1, 36.6, 45.3)].map((p) => hug(p, dirT([0, 1, 0.2], true), rw + 0.7)), () => rw);
    const arms = [1, -1].map((sx) => {
      const out = dirT([sx, 0.15, 0], true);
      return chain([Pp(sx, 11.4, 36.6, 43.6), Pp(sx, 18.6, 34.4, 37.2), Pp(sx, 24.6, 32.2, 27.6), Pp(sx, 25.4, 32, 18.4), Pp(sx, 24.6, 29.6, 15.4)].map((p, i) => (i ? hug(p, out, rw + 0.8) : p)), () => rw);
    });
    const pads = [1, -1].map((sx) => ellF(hug(Pp(sx, 3.4, 33.6, 45.6), dirT([sx * 0.2, 0.3, 1], true), 0.4), [1.1, 1.1, 0.9]));
    cb.rast('specs', BOX(add(sp, [-34, -16, -40]), add(sp, [34, 10, 6])), (x, y, z) => {
      const P = Tp(x, y, z);
      return Math.min(bridge(...P)[0], ...arms.map((g) => g(...P)[0]), ...pads.map((g) => g(...P))) * u;
    }, (x, y, z, n) => (Math.min(...pads.map((g) => g(...Tp(x, y, z)))) < 0.3 ? 0xe8e4d8 : tone(GOLD, n, 0.1)), VF.SOLID | VF.METAL);

    // ---- the crocheted shawl: shell stitch in rose, cream and mustard bands, lace holes, a fringe
    cb.p('shawl', 'body', W(pBody), cfg.vs);
    const sh = cb.get('shawl').s;
    for (let phi = -2.25; phi <= 2.25; phi += 0.06) {
      const y = hem(phi) + 0.2, d: V = [Math.sin(phi), 0, -Math.cos(phi)];
      let p: V = [ctr[0], y, ctr[2]];
      for (let it = 0; it < 200 && mass(p) < 1.35; it++) p = add(p, mul(d, 0.4));
      for (let it = 0; it < 200 && mass(p) > 1.35; it++) p = add(p, mul(d, -0.25));
      if (mass(p) > 2) continue;
      const k = Math.round(phi / 0.06);
      const R = k % 4 < 2 ? SHAWL.cream : SHAWL.rose, len = 5 + 2.6 * frac(k * 0.618);
      for (let t = 0; t < len; t += st) {
        const q: V = [p[0] + Math.sin(t * 0.4 + k) * 0.3, p[1] - t, p[2]];
        if (q[1] < 0.5 || mass(q) < 0.4) continue;
        const w = W(q);
        sh.m.set(sh.i(w[0]), sh.i(w[1]), sh.i(w[2]), t < 0.8 ? SHAWL.mustard.base : (k & 1) ? R.base : R.sh);
      }
    }
    // the bead chain from the temple ends, sagging across her chest
    const ends = [1, -1].map((sx) => Pp(sx, 24.6, 29.6, 15.4));
    const sag = add(L3(ends[0], ends[1], 0.5), add([0, -15, 0], dirT([0, 0, -16])));
    ends.forEach((e, i) => {
      const sx = i ? -1 : 1, mid = add(L3(e, sag, 0.5), [sx * 10, -3, 0]);
      const nb = Math.ceil(Math.hypot(...sub(sag, e)) / 1.6);
      for (let j = 1; j < nb; j++) {
        const t = j / nb;
        let p = add(add(mul(e, (1 - t) * (1 - t)), mul(mid, 2 * t * (1 - t))), mul(sag, t * t));
        p = hug(p, nrm(sub(p, ctr)), 2.9);
        const br = Math.max(0.75, (cfg.hvs / u) * 0.7);
        const bead = ellF(p, [br, br, br]);
        cb.rast('shawl', BOX(sub(p, [2, 2, 2]), add(p, [2, 2, 2])), (x, y, z) => bead(...Tp(x, y, z)) * u, () => (j % 3 === 0 ? 0x2a2026 : 0xf2ece2), VF.SOLID | VF.METAL);
      }
    });
    meta.lensPart = 'lenses';
  }

  // ---------------------------------------------------------------- finish
  const topY = cb.topY();
  cb.sock('head_top', 'head', [0, topY, W(head([0, 40, 24]))[2]]);
  cb.sock('mouth', 'jaw', W(head([0, 25, 44])));
  cb.sock('back', 'body', W(trunk([0, 36, -20])));
  return cb.build({
    kind: 'toad',
    height: topY,
    radius: 34 * u,
    length: 62 * u,
    eyes: { l: W(eyeC(1)), r: W(eyeC(-1)), radius: eR * u, gaze },
    /** lower-lid blink: rotate lid_l / lid_r about these axes (rig space) by up to `close` rad; sink the eye a touch */
    blink: { l: blink.l, r: blink.r, close: blinkClose },
    /** throat pulse: scale `throat` up to ~1.25; breathe: scale `belly` and the body's width */
    puffMax: 1.25,
    head: W(trunk([0, 30, 14])),
    ...meta,
    expressions: { neutral: { jaw: 0 }, happy: { jaw: 0.03 }, talk: { jaw: 0.1 } },
    defaultExpression: 'neutral',
  });
}

let mamaSpec: RigSpec | null = null;
/** Mama Toad (≈ 0.72 m snout to vent), sitting back in her chair with her knitting */
export const mamaToadRig = (_?: unknown): RigSpec =>
  (mamaSpec ??= toad({ name: 'mama_toad', u: 0.806 / 112, vs: 1 / 80, hvs: 1 / 100, evs: 1 / 170, pal: MAMA_PAL, eyeT: 5.6, mama: true, seed: 17, wart: [4.4, 2.4, 1.4] }));
const babies: Record<string, RigSpec> = {};
/** a toadlet (~15 cm), sitting; variant 0-3 = colour morph */
export const toadletRig = (o: { variant?: number }): RigSpec => {
  const v = (((o?.variant ?? 0) % BABY_PALS.length) + BABY_PALS.length) % BABY_PALS.length;
  return (babies[v] ??= toad({ name: 'toadlet_' + v, u: 0.345 / 230, vs: 1 / 300, hvs: 1 / 380, evs: 1 / 700, pal: BABY_PALS[v], eyeT: 6.4, mama: false, seed: 31 + v * 7, wart: [6.5, 3.4, 1.9] }));
};
