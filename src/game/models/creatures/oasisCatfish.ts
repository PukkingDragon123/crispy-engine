// The land catfish (~3.3 m), an SDF sculpt on the critter kit (enemies/critterKit.ts, enemies/sdf.ts):
// a pot-bellied walking catfish on four stumpy, webbed legs, the King's footsoldiers. Built for the
// horde's 'lizard' skeleton (waddling trot, tail swish, gulping jaw). Body and legs on a 1/34 grid,
// the head on 1/36, the barbels on 1/56, the eyes on 1/84.
//  - Anatomy: a deep, sagging belly and a humped nape; a broad flat head wider than the body, gill
//    covers lapping over the shoulders, thick fleshy lips round a huge gape lined with brushy
//    tooth pads, small glossy eyes set low on the sides; long maxillary barbels, a nasal pair and
//    four chin barbels; a spined dorsal fin, serrated pectoral spines with their fins, an anal fin
//    and a broad rounded tail fin with real rays; stumpy legs with four webbed, clawed toes.
//  - Texture (CONTRACT.md rule 4): scaleless skin with designed dark spots over a counter-shaded
//    back, a dotted pale lateral line, creased skin round the head and leg joints, a pale belly with
//    fine transverse folds, ringed barbels, fins with lit rays and darker membranes.
// Variant 1 is an olive morph. Alpha ("The Bailiff"): near-black with a pale belly, a gold ring on
// each barbel and a lily pad slapped on its head.
//
// Rig (faces +Z): body (root) ─ head ─ jaw, eye_l, eye_r, whisker_l, whisker_r
//                            ├ leg_fl ─ foot_fl (… fr; leg_bl ─ foot_bl … br)
//                            └ tail1 ─ tail2 ─ tail3
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, boxOf, spots, fanFin, tubeF, torusF, rings, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, capF, ellF, smin, smax, frac, tone, shd, lit, faceUV, carve, boxAround, grain, add, L3 } from '../enemies/sdf';

export interface CatfishOpts {
  alpha?: boolean;
  variant?: number;
}

const VS = 1 / 34, HVS = 1 / 36, BVS = 1 / 56, EVS = 1 / 84;
const NECK = 0.68, JAW_Z = 0.86, T1 = -0.42, T2 = -0.86, T3 = -1.18, PED = -1.4;
const lipY = (x: number, z: number) => 0.55 - 0.08 * x * x - Math.max(0, 1.2 - z) * 0.05;
const inMouth = (x: number, y: number, z: number, s = 1) => (x / (0.42 * s)) ** 2 + ((y - 0.54) / (0.13 * s)) ** 2 + ((z - 1.07) / (0.4 * s)) ** 2 < 1;

interface FPal { back: Ramp; side: Ramp; belly: Ramp; lip: Ramp; fin: Ramp; mouth: number; pad: number; gullet: number; iris: Iris; barbel: Ramp }
const BELLY = R5(0xfbf3d8, 0xeee4c2, 0xdad0a8, 0xb4a882, 0x7a7056);
const PALS: FPal[] = [
  {
    back: R5(0x7a7454, 0x5e5940, 0x48442f, 0x332f20, 0x1e1c12), side: R5(0xb6ad86, 0x988f68, 0x7a734f, 0x5a543a, 0x383421), belly: BELLY,
    lip: R5(0xe2cab8, 0xcdb2a0, 0xb09484, 0x86705f, 0x4e4036), fin: R5(0x9a9070, 0x7a7254, 0x5e573e, 0x433e2b, 0x28251a),
    mouth: 0xe2a2a2, pad: 0xf2dcca, gullet: 0x5a2028, iris: { lt: 0xe8c060, base: 0xa87a24, dk: 0x48300c, pupil: 0x060404 }, barbel: R5(0x8a8064, 0x6c6450, 0x524c3c, 0x3a3628, 0x221f16),
  },
  {
    back: R5(0x767e4c, 0x5c6438, 0x464d2a, 0x31371d, 0x1d2110), side: R5(0xb6b680, 0x989862, 0x7a7c4a, 0x5a5c36, 0x383a20), belly: BELLY,
    lip: R5(0xdccab2, 0xc8b29a, 0xac9680, 0x84705c, 0x4c4034), fin: R5(0x949868, 0x76794e, 0x5a5e3a, 0x40432a, 0x26281a),
    mouth: 0xdea0a0, pad: 0xf0dcc6, gullet: 0x56202a, iris: { lt: 0xe8c860, base: 0xa88a28, dk: 0x48380c, pupil: 0x060404 }, barbel: R5(0x868660, 0x6a6a4a, 0x505236, 0x383a26, 0x202214),
  },
];
const ALPHA: FPal = {
  back: R5(0x4a463a, 0x36332a, 0x26241e, 0x1a1915, 0x0e0d0b), side: R5(0x7a7262, 0x5e584a, 0x464236, 0x312e26, 0x1c1a15), belly: R5(0xefe6c6, 0xe0d6b2, 0xcac09a, 0xa49a76, 0x6c6450),
  lip: R5(0xb8a698, 0x9c8a7c, 0x806e62, 0x5c4e44, 0x342c26), fin: R5(0x5e584a, 0x48443a, 0x36322a, 0x25231d, 0x141310),
  mouth: 0xd89496, pad: 0xecd4c2, gullet: 0x4a1820, iris: { lt: 0xf0a050, base: 0xb8461a, dk: 0x501a08, pupil: 0x060303 }, barbel: R5(0x5c5648, 0x44403a, 0x322f2a, 0x22201c, 0x121110),
};
const GOLD = R5(0xfff2b8, 0xf2cc66, 0xd2a23a, 0x9c6c1c, 0x5c3c0e);
const PAD = R5(0xa8d07a, 0x84b456, 0x62943c, 0x46722a, 0x2a4a18);

// ------------------------------------------------------------ the tail section
const TK: [number, number, number, number][] = [
  [-0.3, 0.36, 0.34, 0.62],
  [T1, 0.33, 0.32, 0.62],
  [T2, 0.2, 0.25, 0.61],
  [T3, 0.11, 0.17, 0.6],
  [PED, 0.055, 0.115, 0.6],
];
function tailSec(z: number): [number, number, number] {
  if (z >= TK[0][0]) return [TK[0][1], TK[0][2], TK[0][3]];
  for (let i = 0; i < TK.length - 1; i++) {
    const a = TK[i], b = TK[i + 1];
    if (z >= b[0]) {
      const t = (z - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
    }
  }
  const l = TK[TK.length - 1];
  return [l[1], l[2], l[3]];
}
const tailF: F = (x, y, z) => {
  const [w, h, yc] = tailSec(z);
  const d = (Math.hypot(x / w, (y - yc) / h) - 1) * Math.min(w, h);
  return z < PED - 0.04 ? Math.max(d, PED - 0.04 - z) : d;
};

function build(o: CatfishOpts): RigSpec {
  const alpha = !!o.alpha;
  const variant = ((o.variant ?? 0) % PALS.length + PALS.length) % PALS.length;
  const P = alpha ? ALPHA : PALS[variant];
  const cb = new CB(alpha ? 'oasis_catfish_alpha' : 'oasis_catfish' + (o.variant ? '_v' + o.variant : ''), VS);
  const seed = alpha ? 13 : 3 + variant * 4;

  // ------------------------------------------------------------ skin: spotted back, lateral line, pale creased belly
  const llY = (z: number) => 0.62 + Math.max(0, z - 0.2) * 0.12;
  const skin = (x: number, y: number, z: number, n: V, vs: number, bellyY: number): number => {
    if (y < bellyY && n[1] < 0.1) {
      const c = tone(P.belly, n, 0.3);
      return frac(z / (vs * 5)) < 0.2 ? shd(P.belly, c) : c; // soft transverse folds
    }
    const R = y > llY(z) + 0.1 || n[1] > 0.55 ? P.back : P.side;
    const c = tone(R, n, 0.04);
    if (Math.abs(y - llY(z)) < vs * 0.55 && n[1] < 0.5) return frac(z / (vs * 3)) < 0.55 ? lit(R, lit(R, c)) : c; // the lateral line
    const [a, b] = faceUV(x, y, z, n);
    const k = spots(a, b, vs, 7, 1.5, R === P.side, seed);
    return k === 1 ? shd(P.back, tone(P.back, n, -0.15)) : k === 2 ? lit(R, c) : c;
  };
  const finPaint = (fin: { at: (x: number, y: number, z: number) => [number, number, number] }, x: number, y: number, z: number, n: V, vs: number) => {
    const [s, r, gap] = fin.at(x, y, z);
    const c = tone(P.fin, n, 0.1);
    if (Math.min(s, 1 - s) * gap < vs * 0.55) return r > 0.9 ? lit(P.fin, c) : lit(P.fin, lit(P.fin, c)); // the rays
    if (r > 0.86) return lit(P.fin, c); // the free edge
    return frac(r * 6) < 0.12 ? shd(P.fin, c) : c; // ray segments
  };

  // ------------------------------------------------------------ body (root): deep sagging belly, humped nape, fins
  cb.p('body', undefined, [0, 0.6, 0]);
  const trunk: F = (x, y, z) => {
    let d = ellF([0, 0.62, 0.15], [0.48, 0.4, 0.72])(x, y, z);
    d = smin(d, ellF([0, 0.47, 0.25], [0.46, 0.3, 0.55])(x, y, z), 0.12);
    d = smin(d, ellF([0, 0.76, 0.42], [0.38, 0.27, 0.34])(x, y, z), 0.12);
    d = smin(d, Math.max(tailF(x, y, z), T1 - z), 0.1);
    return smax(d, 0.2 - y, 0.06);
  };
  const dorsal = fanFin([0, 0.98, 0.4], [[0, 1.3, 0.24], [0, 1.24, 0.12], [0, 1.16, 0.0], [0, 1.08, -0.1], [0, 1.0, -0.16]], 0.02, 0.18);
  const dSpine = capF([0, 0.96, 0.44], [0, 1.33, 0.24], 0.032, 0.008);
  const pect = [1, -1].map((s) => ({ s, fin: fanFin([s * 0.46, 0.46, 0.56], [[s * 0.86, 0.3, 0.32], [s * 0.82, 0.29, 0.2], [s * 0.72, 0.31, 0.11], [s * 0.6, 0.36, 0.12]], 0.018, 0.16), spine: capF([s * 0.46, 0.47, 0.6], [s * 0.9, 0.31, 0.32], 0.03, 0.01) }));
  const bodyF: F = (x, y, z) => {
    let d = Math.max(trunk(x, y, z), z - NECK - 0.02, T1 - z);
    if (y > 0.85 && Math.abs(x) < 0.08) d = Math.min(d, dorsal.f(x, y, z), dSpine(x, y, z));
    if (Math.abs(x) > 0.36 && y < 0.6) for (const p of pect) d = Math.min(d, p.fin.f(x, y, z), p.spine(x, y, z));
    return d;
  };
  cb.rast('body', [[-0.95, 0.12, T1 - 0.02], [0.95, 1.36, NECK + 0.04]], bodyF, (x, y, z, n, d) => {
    if (d < -VS * 2.5) return P.back.base;
    if (y > 0.92 && Math.abs(x) < 0.08) {
      if (dSpine(x, y, z) < 0.004) return frac(z / (VS * 2)) < 0.4 ? shd(P.back, tone(P.back, n)) : tone(P.back, n, 0.2);
      if (dorsal.f(x, y, z) < 0.004) return finPaint(dorsal, x, y, z, n, VS);
    }
    if (Math.abs(x) > 0.4 && y < 0.56) for (const p of pect) {
      if (p.spine(x, y, z) < 0.004) return frac(Math.abs(x) / (VS * 2)) < 0.4 ? P.back.dk : tone(P.side, n, 0.25); // the serrated spine
      if (p.fin.f(x, y, z) < 0.004) return finPaint(p.fin, x, y, z, n, VS);
    }
    return skin(x, y, z, n, VS, 0.38);
  });

  // ------------------------------------------------------------ head (fine grid): broad flat skull, gill covers, lips
  cb.p('head', 'body', [0, 0.62, NECK], HVS);
  const skull: F = (x, y, z) => {
    let d = ellF([0, 0.64, 1.0], [0.55, 0.28, 0.45])(x, y, z);
    d = smin(d, ellF([0, 0.6, 1.28], [0.5, 0.2, 0.3])(x, y, z), 0.1); // the broad snout
    for (const s of [1, -1]) d = smin(d, ellF([s * 0.36, 0.6, 0.8], [0.2, 0.25, 0.26])(x, y, z), 0.08); // gill covers
    d = smin(d, ellF([0, 0.8, 0.82], [0.3, 0.14, 0.3])(x, y, z), 0.1); // the nape
    return smax(d, y - 0.88, 0.08);
  };
  // the lips: fleshy rolls round the gape's outline
  const lipPts: { x: number; z: number }[] = [];
  for (let x = -0.46; x <= 0.461; x += 0.02) {
    let z = 1.7;
    const y = lipY(x, 1.3);
    while (z > 0.9 && skull(x, y, z) > 0) z -= 0.004;
    lipPts.push({ x, z });
  }
  const lipF = (up: number): F => (x, y, z) => {
    if (Math.abs(x) > 0.5) return 1;
    const i = Math.max(0, Math.min(lipPts.length - 1, Math.round((x + 0.46) / 0.02)));
    const L = lipPts[i];
    const yc = lipY(x, L.z) + up * 0.03;
    const r = 0.042 - Math.abs(x) * 0.03;
    return Math.hypot(y - yc, z - (L.z - 0.012), (x - L.x) * 0.3) - r;
  };
  const upLip = lipF(1), loLip = lipF(-1);
  const EYE: V = [0.48, 0.73, 1.16], ER = 0.058;
  const headF: F = (x, y, z) => {
    let d = smin(skull(x, y, z), upLip(x, y, z), 0.02);
    d = Math.max(d, Math.min(lipY(x, z) - y, z - (JAW_Z - 0.04)));
    return d;
  };
  const headPaint = (x: number, y: number, z: number, n: V, d: number, jaw: boolean) => {
    if (d < -HVS * 2.5) return jaw ? P.belly.base : P.back.base;
    const lipD = (jaw ? loLip : upLip)(x, y, z);
    if (lipD < HVS * 0.8 && !inMouth(x, y, z, 0.9)) {
      const c = tone(P.lip, n, 0.15);
      return frac(Math.atan2(x, 0.3) / 0.12) < 0.18 ? shd(P.lip, c) : c; // lip creases
    }
    if (inMouth(x, y, z, 1.12)) {
      // inside the gape: pink, with brushy tooth pads along the jaw rims and a dark gullet
      if (z < 0.82) return P.gullet;
      const rim = (x / 0.42) ** 2 + ((z - 1.07) / 0.4) ** 2;
      if (rim > 0.55 && frac(x / (HVS * 2)) < 0.5 && frac(z / (HVS * 2)) < 0.5) return P.pad;
      return P.mouth;
    }
    if (Math.hypot(Math.abs(x) - EYE[0], y - EYE[1], z - EYE[2]) < ER * 1.4) return P.back.dk; // the eye rim
    if (jaw || (n[1] < -0.2 && y < 0.6)) {
      const c = tone(P.belly, n, 0.3);
      const [a, b] = faceUV(x, y, z, n);
      return grain(a, b, HVS, 6, 8) === 1 ? shd(P.belly, c) : c;
    }
    const R = n[1] > 0.4 ? P.back : P.side;
    const c = tone(R, n, 0.05);
    const [a, b] = faceUV(x, y, z, n);
    // a groove round each gill cover
    const gc = Math.hypot((Math.abs(x) - 0.36) / 0.2, (y - 0.6) / 0.25, (z - 0.8) / 0.26);
    if (Math.abs(gc - 0.92) < 0.05 && z > 0.72) return shd(R, shd(R, c));
    const k = spots(a, b, HVS, 6, 1.3, false, seed + 1);
    if (k === 1) return shd(P.back, shd(P.back, c));
    const g = grain(a, b, HVS, 7, 9);
    return g === 1 ? shd(R, c) : g === 2 ? lit(R, c) : c;
  };
  cb.rast('head', [[-0.66, 0.3, 0.42], [0.66, 0.95, 1.66]], headF, (x, y, z, n, d) => headPaint(x, y, z, n, d, false));
  cb.p('jaw', 'head', [0, 0.55, JAW_Z], HVS);
  cb.rast('jaw', [[-0.66, 0.22, JAW_Z - 0.06], [0.66, 0.62, 1.66]], (x, y, z) => Math.max(smin(skull(x, y, z), loLip(x, y, z), 0.02), y - lipY(x, z), JAW_Z - 0.04 - z), (x, y, z, n, d) => headPaint(x, y, z, n, d, true));
  for (const nm of ['head', 'jaw']) {
    const s = cb.get(nm).s;
    carve(s, [[-0.5, 0.38, 0.6], [0.5, 0.7, 1.5]], (x, y, z) => (inMouth(x, y, z) && upLip(x, y, z) > 0 && loLip(x, y, z) > 0 ? -1 : 1));
  }
  for (const s of [1, -1]) carve(cb.get('head').s, boxAround([s * EYE[0], EYE[1], EYE[2]], 0.08), ellF([s * EYE[0], EYE[1], EYE[2]], [ER * 1.08, ER * 1.08, ER * 1.08]));

  // ------------------------------------------------------------ eyes (small, glossy, set low on the sides)
  for (const s of [1, -1]) {
    const c: V = [s * EYE[0], EYE[1], EYE[2]];
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    cb.p(nm, 'head', c, EVS);
    cb.rast(nm, boxAround(c, ER * 1.3), ellF(c, [ER, ER, ER]), eyePaint(c, ER, [s * 0.85, 0.3, 0.45], P.iris, { pupil: 0.44, catchSide: -s }), eyeFlags(P.iris));
  }

  // ------------------------------------------------------------ barbels: the long maxillary pair, nasal and chin barbels
  const barbelPaint = (b: { at: (x: number, y: number, z: number) => [number, number] }, x: number, y: number, z: number, n: V, vs: number) => {
    const [t, s] = b.at(x, y, z);
    const R = P.barbel;
    let c = tone(R, n, 0.1);
    if (t > 0.72) c = lit(R, c); // pale tips
    return rings(s, vs, 4) ? shd(R, c) : c;
  };
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'whisker_l' : 'whisker_r';
    const X = (x: number, y: number, z: number): V => [x * s, y, z];
    cb.p(nm, 'head', X(0.5, 0.585, 1.28), BVS);
    const w = tubeF([X(0.46, 0.585, 1.26), X(0.72, 0.6, 1.48), X(0.98, 0.52, 1.56), X(1.2, 0.38, 1.44), X(1.32, 0.24, 1.22)], 0.034, 0.011, 28);
    cb.rast(nm, boxOf(w.pts, 0.05), w.f, (x, y, z, n) => barbelPaint(w, x, y, z, n, BVS));
    if (alpha) {
      const c = w.pts[12], dir = add(w.pts[13], [-c[0], -c[1], -c[2]]);
      cb.rast(nm, boxAround(c, 0.06), torusF(c, dir, 0.03, 0.01), (_x, _y, _z, n) => tone(GOLD, n, 0.15), VF.SOLID | VF.METAL);
    }
    const nas = tubeF([X(0.2, 0.8, 1.32), X(0.24, 0.92, 1.27), X(0.3, 0.99, 1.13)], 0.02, 0.009, 10);
    cb.rast('head', boxOf(nas.pts, 0.04), nas.f, (x, y, z, n) => barbelPaint(nas, x, y, z, n, HVS));
    for (const [bx, bz] of [[0.3, 1.2], [0.12, 1.3]] as [number, number][]) {
      const ch = tubeF([X(bx, 0.42, bz), X(bx * 1.15, 0.3, bz + 0.06), X(bx * 1.25, 0.18, bz + 0.08)], 0.02, 0.008, 10);
      cb.rast('jaw', boxOf(ch.pts, 0.04), ch.f, (x, y, z, n) => barbelPaint(ch, x, y, z, n, HVS));
    }
  }

  // ------------------------------------------------------------ the alpha's lily pad hat
  if (alpha) {
    const pc: V = [0.02, 0.885, 0.95];
    cb.rast('head', boxAround(pc, [0.3, 0.08, 0.3]), (x, y, z) => {
      const dx = x - pc[0], dz = z - pc[2], r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
      const notch = Math.abs(a - 2.2) < 0.22 && r > 0.03 ? 0.02 : -1;
      return Math.max(Math.abs(y - (pc[1] + 0.012 + r * r * 0.25)) - 0.011, r - 0.26 - 0.006 * Math.sin(a * 9), notch);
    }, (x, _y, z, n) => {
      const dx = x - pc[0], dz = z - pc[2], r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
      const c = tone(PAD, n, 0.1);
      if (r > 0.235) return lit(PAD, c);
      if (r > 0.03 && frac(a / (Math.PI / 8)) < (HVS * 0.9) / r / (Math.PI / 8)) return shd(PAD, c); // radial veins
      return c;
    }, VF.SOLID | VF.SOFTAO);
  }

  // ------------------------------------------------------------ stumpy webbed legs
  const limb = (k: string, S: V, E: V, W: V, toes: number[]) => {
    for (const s of [1, -1]) {
      const side = s > 0 ? 'l' : 'r';
      const X = (p: V): V => [p[0] * s, p[1], p[2]];
      const Sx = X(S), Ex = X(E), Wx = X(W);
      const leg = `leg_${k}${side}`, foot = `foot_${k}${side}`;
      const paint = (x: number, y: number, z: number, n: V, d: number) => {
        if (d < -VS * 2.5) return P.side.base;
        if (n[1] < -0.3) return tone(P.belly, n, 0.2);
        const R = n[1] > 0.4 ? P.back : P.side;
        const c = tone(R, n, 0.05);
        const [a, b] = faceUV(x, y, z, n);
        if (spots(a, b, VS, 6, 1.2, false, seed + 3) === 1) return shd(P.back, shd(P.back, c));
        const g = grain(a, b, VS, 5, 6);
        return g === 1 ? shd(R, c) : c;
      };
      cb.p(leg, 'body', Sx);
      cb.rast(leg, boxOf([Sx, Ex], 0.2), (x, y, z) => smin(capF(Sx, Ex, 0.13, 0.095)(x, y, z), ellF(L3(Sx, Ex, 0.5), [0.135, 0.115, 0.125])(x, y, z), 0.05), paint);
      cb.p(foot, leg, Ex);
      const palm: V = [Wx[0], 0.045, Wx[2]];
      const dig: { f: F; claw: F; a: number }[] = [];
      for (const a of toes) {
        const dir: V = [Math.sin(a) * s, 0, Math.cos(a)];
        const b0: V = [palm[0] + dir[0] * 0.07, 0.04, palm[2] + dir[2] * 0.07], tip: V = [palm[0] + dir[0] * 0.2, 0.03, palm[2] + dir[2] * 0.2];
        dig.push({ f: capF(b0, tip, 0.034, 0.024), claw: capF(tip, [tip[0] + dir[0] * 0.05, 0.008, tip[2] + dir[2] * 0.05], 0.014, 0.004), a });
      }
      const a0 = Math.min(...toes), a1 = Math.max(...toes);
      cb.rast(foot, boxOf([Ex, palm], 0.32), (x, y, z) => {
        let d = smin(capF(Ex, [Wx[0], 0.08, Wx[2]], 0.095, 0.075)(x, y, z), ellF(palm, [0.11, 0.045, 0.12])(x, y, z), 0.05);
        for (const g of dig) d = smin(d, g.f(x, y, z), 0.02);
        const dx = (x - palm[0]) * s, dz = z - palm[2], th = Math.atan2(dx, dz), r = Math.hypot(dx, dz);
        if (th > a0 && th < a1) d = Math.min(d, Math.max(Math.abs(y - 0.035) - 0.012, r - 0.17 - 0.012 * Math.cos((th - a0) / (a1 - a0) * Math.PI * 2 * (toes.length - 1))));
        for (const g of dig) d = Math.min(d, g.claw(x, y, z));
        return Math.max(d, -y);
      }, (x, y, z, n, d) => {
        for (const g of dig) if (g.claw(x, y, z) < 0.004) return 0x2a2218;
        return paint(x, y, z, n, d);
      });
    }
  };
  limb('f', [0.4, 0.4, 0.45], [0.6, 0.27, 0.48], [0.65, 0.04, 0.58], [-0.1, 0.4, 0.9, 1.4]);
  limb('b', [0.38, 0.38, -0.2], [0.57, 0.26, -0.24], [0.62, 0.04, -0.18], [0.3, 0.8, 1.3, 1.8]);

  // ------------------------------------------------------------ tail: three links, anal fin, the broad tail fin
  const anal = fanFin([0, 0.38, -0.5], [[0, 0.22, -0.56], [0, 0.22, -0.72], [0, 0.26, -0.86], [0, 0.34, -0.92]], 0.018, 0.16);
  const caudal = fanFin([0, 0.6, PED + 0.02], [[0, 0.98, -1.74], [0, 0.82, -1.84], [0, 0.6, -1.82], [0, 0.4, -1.84], [0, 0.24, -1.74]], 0.02, 0.1);
  const TP: [number, number][] = [[T1, T2], [T2, T3], [T3, -1.9]];
  let parent = 'body';
  for (let i = 0; i < 3; i++) {
    const nm = `tail${i + 1}`;
    const [z0, z1] = TP[i];
    const [w0, h0, y0] = tailSec(z0);
    cb.p(nm, parent, [0, y0, z0]);
    const stub = ellF([0, y0, z0], [w0 * 0.86, h0 * 0.86, w0 * 0.55]);
    const fins = i === 0 ? [anal] : i === 2 ? [caudal] : [];
    cb.rast(nm, [[-0.4, 0.15, z1 - 0.04], [0.4, 1.02, z0 + w0 * 0.6]], (x, y, z) => {
      let d = Math.min(Math.max(tailF(x, y, z), z - z0, z1 - z), stub(x, y, z));
      if (Math.abs(x) < 0.06) for (const f of fins) d = Math.min(d, Math.max(f.f(x, y, z), z - z0, z1 - z));
      return d;
    }, (x, y, z, n, d) => {
      if (d < -VS * 2.5) return P.back.base;
      if (Math.abs(x) < 0.04) for (const f of fins) if (f.f(x, y, z) < 0.004 && tailF(x, y, z) > -0.004) return finPaint(f, x, y, z, n, VS);
      return skin(x, y, z, n, VS, tailSec(z)[2] - 0.12);
    });
    parent = nm;
  }

  // ------------------------------------------------------------ sockets + meta
  cb.sock('mouth', 'head', [0, 0.55, 1.2]);
  cb.sock('belly', 'body', [0, 0.45, 0.2]);
  cb.sock('head_top', 'head', [0, 0.88, 1.0]);
  cb.sock('back', 'body', [0, 0.95, 0]);
  const top = cb.topY();
  return cb.build({
    kind: 'catfish',
    height: top,
    radius: 0.75,
    length: 3.3,
    headFrac: 0.6,
    hit: [
      { node: 'head', offset: [0, 0.05, 0.35], r: 0.45, part: 'head', weak: 1.4 },
      { node: 'body', offset: [0, 0, 0.12], r: 0.55, part: 'torso' },
      { node: 'tail1', offset: [0, 0, -0.25], r: 0.3, part: 'tail' },
    ],
    expressions: { neutral: { jaw: 0 }, angry: { jaw: 0.08 }, hurt: { jaw: 0.3 }, defeated: { jaw: 0.4 } },
  });
}

const cache = new Map<string, RigSpec>();
export function oasisCatfishRig(o: CatfishOpts = {}): RigSpec {
  const k = (o.alpha ? 'a' : 'n') + (o.variant ?? 0);
  let r = cache.get(k);
  if (!r) cache.set(k, (r = build(o)));
  return r;
}
