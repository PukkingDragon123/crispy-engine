// The oasis crocodile (~4.4 m Nile croc), an SDF sculpt on the critter kit (enemies/critterKit.ts,
// enemies/sdf.ts), built for the 'lizard' skeleton of the horde renderer (sprawled trot, swishing
// tail, snapping jaw). Body and legs on a 1/42 grid, the head on 1/60, the eyes on 1/110.
//  - Anatomy: a low, heavy trunk with shoulder and hip masses and a flat belly; a long tapering
//    snout with a nostril dome, raised orbits under heavy lids, jaw-muscle cheeks and a lip line
//    that rises toward the back of the gape; interlocking ivory teeth (the 4th lower tooth shows
//    outside the upper jaw); sprawled legs with five clawed fingers and four webbed toes; a
//    laterally flattened tail whose double crest merges into one.
//  - Texture (CONTRACT.md rule 4): rows of square keeled osteoderms down the back (the keels are
//    modelled), pebbled scales on the flanks and legs, square ventral scutes on the pale belly,
//    dark transverse bands across the back and tail, pitted dermal texture and sense-organ dots on
//    the snout, a pale yellow mouth.
// Alpha ("Sobek's Favourite"): darker, scarred, gold temple rings with lapis beads and a gold bangle
// on the foreleg, as the old priests dressed their sacred crocs.
//
// Rig (faces +Z): body (root) ─ head ─ jaw, eye_l, eye_r
//                            ├ leg_fl ─ foot_fl (… fr; leg_bl ─ foot_bl … br)
//                            └ tail1 ─ tail2 ─ tail3
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, boxOf, surfY, torusF, pebble, spots, type Iris } from '../enemies/critterKit';
import { scute } from '../enemies/birdkit';
import { type F, type V, type Ramp, capF, ellF, smin, smax, frac, tone, shd, lit, faceUV, carve, boxAround, punct, add, mul, L3 } from '../enemies/sdf';

export interface CrocOpts {
  alpha?: boolean;
}

const VS = 1 / 42, HVS = 1 / 60, EVS = 1 / 110;
const NECK = 0.82, JAW_Z = 0.94, T1 = -0.72, T2 = -1.34, T3 = -1.86, TIP = -2.42;
/** where the jaws meet (rises toward the back of the gape) */
const lipY = (z: number) => 0.335 + Math.max(0, 1.12 - z) * 0.28;
/** half-width of the snout at z */
const snoutW = (z: number) => Math.max(0.05, 0.19 - (z - 1.05) * 0.1);

interface CPal { back: Ramp; band: Ramp; flank: Ramp; belly: Ramp; claw: number; mouth: number; gum: number; tongue: number; tooth: Ramp; scar: number; iris: Iris }
const TOOTH = R5(0xfffbee, 0xf6ecd2, 0xe4d4b0, 0xbca884, 0x7e6c50);
const NORMAL: CPal = {
  back: R5(0x9aa262, 0x7a8448, 0x5c6634, 0x424a24, 0x272c14),
  band: R5(0x646a3a, 0x4c522a, 0x383d1e, 0x282b14, 0x16180a),
  flank: R5(0xc8c07c, 0xaca460, 0x8c8648, 0x686434, 0x403e1e),
  belly: R5(0xfaf2cc, 0xeee2b2, 0xdacc96, 0xb6a674, 0x7c704c),
  claw: 0x2e261a, mouth: 0xeedca4, gum: 0xd8a088, tongue: 0xc88a7a, tooth: TOOTH, scar: 0xb8a284,
  iris: { lt: 0xeed878, base: 0xb4982e, dk: 0x4a3a10, pupil: 0x070504 },
};
const ALPHA: CPal = {
  back: R5(0x6e7448, 0x545a34, 0x3e4424, 0x2c3018, 0x181a0c),
  band: R5(0x40442a, 0x30341e, 0x232616, 0x181a0e, 0x0c0d06),
  flank: R5(0x9c9666, 0x807a4c, 0x646038, 0x484426, 0x2a2814),
  belly: R5(0xeee4bc, 0xe0d4a4, 0xcabc8a, 0xa69668, 0x6e6244),
  claw: 0x1a140e, mouth: 0xe6d098, gum: 0xd0947c, tongue: 0xbc7c6c, tooth: TOOTH, scar: 0xb49c80,
  iris: { lt: 0xf8c860, base: 0xd0741c, dk: 0x5a240a, pupil: 0x070302 },
};
const GOLD = R5(0xfff2b8, 0xf2cc66, 0xd2a23a, 0x9c6c1c, 0x5c3c0e);

// ------------------------------------------------------------ the tail section (laterally flattened)
const TK: [number, number, number, number][] = [
  // z, half-width, half-height, axis y
  [-0.55, 0.3, 0.2, 0.35],
  [T1, 0.27, 0.19, 0.345],
  [T2, 0.18, 0.155, 0.33],
  [T3, 0.11, 0.12, 0.31],
  [TIP, 0.02, 0.035, 0.28],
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
  let d = (Math.hypot(x / w, (y - yc) / h) - 1) * Math.min(w, h);
  if (z < TIP) d = Math.max(d, TIP - z);
  return d;
};

function build(o: CrocOpts): RigSpec {
  const alpha = !!o.alpha;
  const P = alpha ? ALPHA : NORMAL;
  const cb = new CB(alpha ? 'oasis_croc_alpha' : 'oasis_croc', VS);

  // ------------------------------------------------------------ the banding and the skin
  /** dark transverse bands across the back and tail (wavy edges, broken at the spine) */
  const banded = (x: number, z: number) => {
    if (z > 0.62) return false;
    const p = z < T1 ? 0.3 : 0.34;
    const u = frac((z - 0.05 * Math.sin(x * 11 + z * 3)) / p);
    return u < (z < T1 ? 0.42 : 0.3);
  };
  const skin = (x: number, y: number, z: number, n: V, vs: number, bellyY: number): number => {
    const ax = Math.abs(x);
    if (y < bellyY && n[1] < -0.25) {
      // square ventral scutes in rows across the belly
      const c = tone(P.belly, n, 0.25);
      const k = scute(x, z, vs, 4, 5);
      return k === 1 ? shd(P.belly, c) : k === 2 ? lit(P.belly, c) : c;
    }
    const R = banded(x, z) ? P.band : y > bellyY + 0.12 || n[1] > 0.45 ? P.back : P.flank;
    let c = tone(R, n, 0.04);
    if (n[1] > 0.5 && ax < 0.27) {
      // the dorsal shield: square osteoderms in rows
      const k = scute(x, z, vs, 5, 5);
      return k === 1 ? shd(R, shd(R, c)) : k === 2 ? lit(R, c) : c;
    }
    const [a, b] = faceUV(x, y, z, n);
    const k = pebble(a, b, vs, 4, 4);
    if (k === 1) c = shd(R, c);
    else if (k === 2) c = lit(R, c);
    return c;
  };

  // ------------------------------------------------------------ body (root): trunk, neck, keeled shield
  cb.p('body', undefined, [0, 0.36, 0]);
  const trunk: F = (x, y, z) => {
    let d = ellF([0, 0.33, 0.05], [0.4, 0.2, 0.76])(x, y, z);
    d = smin(d, ellF([0, 0.28, 0.1], [0.45, 0.15, 0.6])(x, y, z), 0.08);
    d = smin(d, ellF([0, 0.37, 0.5], [0.33, 0.2, 0.3])(x, y, z), 0.08);
    d = smin(d, ellF([0, 0.36, -0.45], [0.32, 0.2, 0.32])(x, y, z), 0.08);
    d = smin(d, capF([0, 0.37, 0.55], [0, 0.39, 1.0], 0.24, 0.2)(x, y, z), 0.08);
    d = smax(d, 0.12 - y, 0.05);
    return smax(d, y - 0.53, 0.05);
  };
  // keeled osteoderms: four paramedian rows, plus the nuchal shield on the neck
  const keels: { f: F; c: V }[] = [];
  for (let zi = 0; zi < 13; zi++) {
    const z = 0.56 - zi * 0.1;
    for (const x of [0.07, 0.17]) for (const s of [1, -1]) {
      const y = surfY(trunk, s * x, z, 0.7, 0.2);
      if (y === null) continue;
      const big = x < 0.1;
      const c: V = [s * x, y + 0.004, z];
      keels.push({ f: ellF(c, [big ? 0.028 : 0.024, big ? 0.03 : 0.024, 0.042], [0.25, 0, 0]), c });
    }
  }
  for (const [x, z, r] of [[0.07, 0.7, 0.048], [0.07, 0.79, 0.044], [0.16, 0.72, 0.036]] as [number, number, number][])
    for (const s of [1, -1]) {
      const y = surfY(trunk, s * x, z, 0.8, 0.2);
      if (y !== null) keels.push({ f: ellF([s * x, y, z], [r, r * 0.75, r * 1.05]), c: [s * x, y, z] });
    }
  const nearKeel = (x: number, y: number, z: number, m: number) => keels.some((k) => Math.abs(x - k.c[0]) < 0.06 + m && Math.abs(z - k.c[2]) < 0.06 + m && Math.abs(y - k.c[1]) < 0.06 + m);
  cb.rast('body', [[-0.52, 0.06, -0.85], [0.52, 0.66, NECK]], (x, y, z) => {
    // the trunk plus the root of the tail, cut at the neck and at the first tail joint
    let d = Math.max(smin(trunk(x, y, z), Math.max(tailF(x, y, z), T1 - z), 0.08), z - NECK, T1 - z);
    if (nearKeel(x, y, z, 0.01)) for (const k of keels) d = smin(d, k.f(x, y, z), 0.012);
    return d;
  }, (x, y, z, n, d) => {
    if (d < -VS * 2.5) return P.back.base;
    if (y > 0.45 && nearKeel(x, y, z, 0)) for (const k of keels) if (k.f(x, y, z) < 0.012) return y > k.c[1] + 0.012 ? tone(P.back, n, 0.25) : tone(banded(x, z) ? P.band : P.back, n, 0.1);
    return skin(x, y, z, n, VS, 0.2);
  });

  // ------------------------------------------------------------ head (fine grid): skull, snout, orbits, teeth
  const HP: V = [0, 0.39, NECK];
  cb.p('head', 'body', HP, HVS);
  const EYE: V = [0.112, 0.538, 1.045], ER = 0.044;
  const skull: F = (x, y, z) => {
    let d = ellF([0, 0.41, 1.02], [0.22, 0.14, 0.22])(x, y, z);
    for (const s of [1, -1]) {
      d = smin(d, ellF([s * 0.15, 0.36, 0.98], [0.1, 0.11, 0.16])(x, y, z), 0.05); // jaw muscles
      d = smin(d, ellF([s * 0.105, 0.5, 1.03], [0.07, 0.058, 0.08])(x, y, z), 0.04); // raised orbits
    }
    d = smin(d, ellF([0, 0.355, 1.45], [0.16, 0.075, 0.5])(x, y, z), 0.08); // snout
    d = smin(d, ellF([0, 0.35, 1.86], [0.1, 0.064, 0.2])(x, y, z), 0.06); // the spatulate tip
    d = smin(d, ellF([0, 0.4, 1.98], [0.062, 0.036, 0.05])(x, y, z), 0.03); // nostril dome
    d = smin(d, ellF([0, 0.29, 1.38], [0.14, 0.05, 0.62])(x, y, z), 0.06); // lower jaw
    d = smin(d, ellF([0, 0.3, 1.0], [0.17, 0.07, 0.2])(x, y, z), 0.06);
    return Math.min(d, capF([0, 0.39, 0.7], [0, 0.4, 0.98], 0.21, 0.2)(x, y, z)); // the neck, reaching back into the body
  };
  // teeth: upper ones hang over the lower lip, lower ones stand between them; the 4th lower shows
  const upT: { f: F; a: V }[] = [], loT: { f: F; a: V }[] = [];
  for (let z = 1.0; z < 1.92; z += 0.062) for (const s of [1, -1]) {
    const w = snoutW(z) * 0.93, y = lipY(z), L = 0.03 + 0.016 * Math.sin(z * 9);
    const a: V = [s * w, y + 0.01, z];
    upT.push({ f: capF(a, [s * (w + 0.004), y - L, z + 0.004], 0.011, 0.003), a });
  }
  for (let z = 1.03; z < 1.92; z += 0.062) for (const s of [1, -1]) {
    const big = Math.abs(z - 1.71) < 0.03;
    const w = snoutW(z) * (big ? 1.0 : 0.88), y = lipY(z), L = big ? 0.06 : 0.026;
    const a: V = [s * w, y - 0.012, z];
    loT.push({ f: capF(a, [s * (w + (big ? 0.012 : 0)), y + L, z - 0.004], big ? 0.014 : 0.01, 0.003), a });
  }
  const teethF = (T: { f: F; a: V }[], x: number, y: number, z: number) => {
    let d = 1;
    for (const t of T) if (Math.abs(z - t.a[2]) < 0.04 && Math.abs(x - t.a[0]) < 0.05) d = Math.min(d, t.f(x, y, z));
    return d;
  };
  const toothPaint = (T: { f: F; a: V }[], x: number, y: number, z: number, n: V) => {
    for (const t of T) if (Math.abs(z - t.a[2]) < 0.04 && t.f(x, y, z) < 0.004) return Math.abs(y - t.a[1]) < 0.012 ? tone(P.tooth, n, -0.3) : tone(P.tooth, n, 0.2);
    return null;
  };
  const brow = (s: number) => capF([s * 0.072, 0.585, 0.99], [s * 0.138, 0.58, 1.1], 0.024, 0.018);
  const headF: F = (x, y, z) => {
    // above the lip line, plus the throat behind the jaw hinge
    let d = Math.max(skull(x, y, z), Math.min(lipY(z) - y, z - (JAW_Z - 0.04)));
    d = smin(d, brow(Math.sign(x) || 1)(x, y, z), 0.02);
    return Math.min(d, teethF(upT, x, y, z));
  };
  cb.rast('head', [[-0.32, 0.18, 0.7], [0.32, 0.64, 2.06]], headF, (x, y, z, n, d) => {
    if (d < -HVS * 2.5) return P.back.base;
    const tc = toothPaint(upT, x, y, z, n);
    if (tc !== null) return tc;
    const ax = Math.abs(x);
    const dl = y - lipY(z);
    if (Math.abs(dl) < HVS * 1.5 && n[1] < -0.35 && z > JAW_Z - 0.03) return ax > snoutW(z) * 0.82 ? P.gum : frac(z / (HVS * 4)) < 0.25 ? shd(P.belly, P.mouth) : P.mouth; // palate with transverse ridges
    if (z < 0.97 && y < 0.36) return skin(x, y, z, n, HVS, 0.2); // the neck
    if (brow(Math.sign(x) || 1)(x, y, z) < 0.004) {
      const c = tone(P.back, n, 0.1);
      return frac((z - 0.99) / (HVS * 3)) < 0.34 ? shd(P.back, c) : c; // scaled upper lid
    }
    if (Math.hypot(ax - EYE[0], y - EYE[1], z - EYE[2]) < ER * 1.35) return P.back.dk; // the lid rim round the eye
    if (n[1] > 0.55) {
      // skull table: a few big plates; the snout: pitted dermal bone
      const R = z < 1.15 ? P.back : P.flank;
      const c = tone(R, n, z < 1.15 ? 0.05 : -0.1);
      if (z < 1.15 && ax < 0.09) {
        const k = scute(x, z, HVS, 6, 6);
        return k === 1 ? shd(R, shd(R, c)) : k === 2 ? lit(R, c) : c;
      }
      if (spots(x, z, HVS, 9, 2.2, false, alpha ? 3 : 1) === 1) return shd(P.back, tone(P.back, n));
      return punct(x, z, HVS, 3) ? shd(R, c) : c;
    }
    // snout sides: yellow-olive with dark spots and a row of sense-organ dots above the lip
    const c = tone(P.flank, n, 0);
    const [a, b] = faceUV(x, y, z, n);
    if (dl < 0.03 && punct(a, b, HVS, 3)) return P.flank.dk;
    if (spots(a, b, HVS, 8, 1.8, false, alpha ? 5 : 2) === 1) return tone(P.band, n);
    return pebble(a, b, HVS, 3, 3) === 1 ? shd(P.flank, c) : c;
  });
  const hd = cb.get('head').s;
  for (const s of [1, -1]) {
    carve(hd, boxAround([s * EYE[0], EYE[1], EYE[2]], 0.06), ellF([s * EYE[0], EYE[1], EYE[2]], [ER * 1.08, ER * 1.08, ER * 1.08]));
    carve(hd, boxAround([s * 0.022, 0.43, 1.99], 0.03), ellF([s * 0.022, 0.432, 1.99], [0.009, 0.012, 0.013])); // nostrils
    carve(hd, boxAround([s * 0.16, 0.5, 0.95], 0.04), capF([s * 0.155, 0.505, 0.92], [s * 0.17, 0.5, 0.99], 0.008, 0.008)); // ear slits
  }

  // ------------------------------------------------------------ jaw
  cb.p('jaw', 'head', [0, 0.345, JAW_Z], HVS);
  cb.rast('jaw', [[-0.32, 0.16, JAW_Z - 0.05], [0.32, 0.5, 2.06]], (x, y, z) => {
    const d = Math.max(skull(x, y, z), y - lipY(z), JAW_Z - 0.04 - z);
    return Math.min(d, teethF(loT, x, y, z));
  }, (x, y, z, n, d) => {
    if (d < -HVS * 2.5) return P.belly.base;
    const tc = toothPaint(loT, x, y, z, n);
    if (tc !== null) return tc;
    const ax = Math.abs(x), dl = lipY(z) - y;
    if (Math.abs(dl) < HVS * 1.5 && n[1] > 0.35) return ax > snoutW(z) * 0.8 ? P.gum : ax < 0.06 && z < 1.5 ? P.tongue : P.mouth;
    if (n[1] < -0.3) {
      // throat and chin: small square scutes
      const c = tone(P.belly, n, 0.3);
      const k = scute(x, z, HVS, 5, 5);
      return k === 1 ? shd(P.belly, c) : c;
    }
    const c = tone(P.flank, n, 0);
    const [a, b] = faceUV(x, y, z, n);
    if (dl < 0.035 && punct(a, b, HVS, 3)) return P.flank.dk;
    if (spots(a, b, HVS, 8, 1.6, false, 9) === 1) return tone(P.band, n);
    return pebble(a, b, HVS, 3, 3) === 1 ? shd(P.flank, c) : c;
  });

  // ------------------------------------------------------------ eyes: golden, slit pupils
  for (const s of [1, -1]) {
    const c: V = [s * EYE[0], EYE[1], EYE[2]];
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    cb.p(nm, 'head', c, EVS);
    cb.rast(nm, boxAround(c, ER * 1.3), ellF(c, [ER, ER, ER]), eyePaint(c, ER, [s * 0.8, 0.45, 0.4], P.iris, { slit: true, pupil: 0.42, catchSide: -s }), eyeFlags(P.iris));
  }

  // ------------------------------------------------------------ legs: sprawled, clawed fingers, webbed toes
  const limb = (k: string, S: V, E: V, W: V, toes: number[], len: number, web: boolean, sz: number) => {
    for (const s of [1, -1]) {
      const side = s > 0 ? 'l' : 'r';
      const X = (p: V): V => [p[0] * s, p[1], p[2]];
      const Sx = X(S), Ex = X(E), Wx = X(W);
      const leg = `leg_${k}${side}`, foot = `foot_${k}${side}`;
      cb.p(leg, 'body', Sx);
      const upF: F = (x, y, z) => smin(capF(Sx, Ex, 0.088 * sz, 0.066 * sz)(x, y, z), ellF(L3(Sx, Ex, 0.45), [0.1 * sz, 0.078 * sz, 0.088 * sz])(x, y, z), 0.04);
      const limbPaint = (x: number, y: number, z: number, n: V, d: number) => {
        if (d < -VS * 2.5) return P.flank.base;
        if (n[1] < -0.3) return tone(P.belly, n, 0.2);
        const R = n[1] > 0.4 ? P.back : P.flank;
        const c = tone(R, n, 0.04);
        const [a, b] = faceUV(x, y, z, n);
        const q = pebble(a, b, VS, 4, 4);
        return q === 1 ? shd(R, c) : q === 2 ? lit(R, c) : c;
      };
      cb.rast(leg, boxOf([Sx, Ex], 0.14 * sz), upF, limbPaint);
      if (alpha && k === 'f' && s > 0) {
        const t = torusF(L3(Sx, Ex, 0.78), [Ex[0] - Sx[0], Ex[1] - Sx[1], Ex[2] - Sx[2]], 0.072, 0.017);
        cb.rast(leg, boxAround(L3(Sx, Ex, 0.78), 0.11), t, (x, y, z, n) => {
          const c = tone(GOLD, n, 0.1);
          return frac(Math.atan2(z - Ex[2], y - Ex[1]) * 3) < 0.15 ? shd(GOLD, c) : c;
        }, VF.SOLID | VF.METAL);
      }
      cb.p(foot, leg, Ex);
      const palm: V = [Wx[0], 0.035, Wx[2]];
      const dig: { f: F; claw: F }[] = [];
      for (const a of toes) {
        const dir: V = [Math.sin(a) * s, 0, Math.cos(a)];
        const b0 = add(palm, mul(dir, 0.04)), tip: V = add(add(palm, mul(dir, len)), [0, -0.012, 0]);
        const cl: V = add(tip, add(mul(dir, 0.034), [0, -0.016, 0]));
        dig.push({ f: capF(b0, tip, 0.022 * sz, 0.015 * sz), claw: capF(tip, cl, 0.011, 0.003) });
      }
      const a0 = Math.min(...toes), a1 = Math.max(...toes);
      const footF: F = (x, y, z) => {
        let d = smin(capF(Ex, Wx, 0.066 * sz, 0.048 * sz)(x, y, z), ellF(palm, [0.062 * sz, 0.03, 0.072 * sz])(x, y, z), 0.03);
        for (const g of dig) d = smin(d, g.f(x, y, z), 0.012);
        if (web) {
          const dx = (x - palm[0]) * s, dz = z - palm[2], th = Math.atan2(dx, dz), r = Math.hypot(dx, dz);
          if (th > a0 && th < a1) d = Math.min(d, Math.max(Math.abs(y - 0.026) - 0.01, r - len * 0.78));
        }
        for (const g of dig) d = Math.min(d, g.claw(x, y, z));
        return Math.max(d, -y);
      };
      cb.rast(foot, boxOf([Ex, Wx, palm], len + 0.1), footF, (x, y, z, n, d) => {
        for (const g of dig) if (g.claw(x, y, z) < 0.004) return P.claw;
        return limbPaint(x, y, z, n, d);
      });
    }
  };
  limb('f', [0.3, 0.3, 0.52], [0.52, 0.2, 0.5], [0.565, 0.06, 0.585], [-0.3, 0.15, 0.6, 1.05, 1.5], 0.09, false, 1);
  limb('b', [0.28, 0.3, -0.42], [0.55, 0.2, -0.46], [0.6, 0.06, -0.53], [0.7, 1.15, 1.6, 2.05], 0.125, true, 1.15);

  // ------------------------------------------------------------ tail: three links, a double crest that merges into one
  const crest: { f: F; c: V; h: number }[] = [];
  for (let z = -0.745; z > TIP + 0.08; z -= 0.075) {
    const [w, h, yc] = tailSec(z);
    const hh = 0.03 + h * 0.34;
    if (z > -1.55) for (const s of [1, -1]) {
      const c: V = [s * w * 0.5, yc + h * 0.84, z];
      crest.push({ f: ellF(add(c, [0, hh * 0.45, 0]), [0.016, hh, 0.04], [0.3, 0, s * 0.22]), c, h: hh });
    }
    else {
      const c: V = [0, yc + h * 0.96, z];
      crest.push({ f: ellF(add(c, [0, hh * 0.55, 0]), [0.016, hh * 1.2, 0.042], [0.3, 0, 0]), c, h: hh * 1.2 });
    }
  }
  const TP: [number, number][] = [[T1, T2], [T2, T3], [T3, TIP - 0.01]];
  let parent = 'body';
  for (let i = 0; i < 3; i++) {
    const nm = `tail${i + 1}`;
    const [z0, z1] = TP[i];
    const [w0, h0, y0] = tailSec(z0);
    cb.p(nm, parent, [0, y0, z0]);
    const stub = ellF([0, y0, z0], [w0 * 0.86, h0 * 0.86, w0 * 0.55]);
    const f: F = (x, y, z) => {
      let d = Math.max(tailF(x, y, z), z - z0, z1 - z);
      d = Math.min(d, stub(x, y, z)); // the joint ball reaches into the parent (inset, hidden at rest)
      for (const c of crest) if (c.c[2] < z0 + 0.03 && c.c[2] > z1 - 0.03 && Math.abs(z - c.c[2]) < 0.06) d = smin(d, c.f(x, y, z), 0.01);
      return d;
    };
    cb.rast(nm, [[-0.34, 0.12, z1 - 0.05], [0.34, 0.66, z0 + w0 * 0.6]], f, (x, y, z, n, d) => {
      if (d < -VS * 2.5) return P.back.base;
      for (const c of crest) if (Math.abs(z - c.c[2]) < 0.05 && c.f(x, y, z) < 0.006) {
        const R = banded(x, z) ? P.band : P.back;
        return y > c.c[1] + c.h * 0.9 ? tone(R, n, 0.3) : tone(R, n, 0.08);
      }
      const yc = tailSec(z)[2];
      return skin(x, y, z, n, VS, yc - 0.04);
    });
    parent = nm;
  }

  // ------------------------------------------------------------ the alpha: scars, gold temple rings with lapis beads
  if (alpha) {
    const scar = (s: ReturnType<CB['get']>['s'], pred: (x: number, y: number, z: number) => boolean) => {
      const vs = s.vs;
      const todo: [number, number, number][] = [];
      s.m.forEach((i, j, k) => {
        if (s.m.has(i, j + 1, k)) return;
        if (pred((i + 0.5) * vs, (j + 0.5) * vs, (k + 0.5) * vs)) todo.push([i, j, k]);
      });
      for (const [i, j, k] of todo) s.m.set(i, j, k, P.scar);
    };
    scar(hd, (x, y, z) => y > 0.38 && Math.abs(x - (z - 1.2) * 0.4) < HVS * 0.8 && z > 1.12 && z < 1.6);
    scar(cb.get('body').s, (x, y, z) => y > 0.45 && Math.abs(z - 0.1 - x * 0.6) < VS * 0.6 && Math.abs(x) < 0.24);
    for (const s of [1, -1]) {
      const c: V = [s * 0.208, 0.295, 0.93];
      cb.rast('head', boxAround(c, 0.08), torusF(c, [1, 0, 0], 0.036, 0.011), (x, y, z, n) => {
        const t = tone(GOLD, n, 0.1);
        return frac(Math.atan2(z - c[2], y - c[1]) * 2.4) < 0.18 ? shd(GOLD, t) : t;
      }, VF.SOLID | VF.METAL);
      const b: V = [s * 0.208, 0.247, 0.93];
      cb.rast('head', boxAround(b, 0.03), ellF(b, [0.014, 0.02, 0.014]), (_x, y) => (y > b[1] + 0.008 ? 0x5a8ae0 : 0x2a56b4), VF.SOLID | VF.METAL);
    }
  }

  // ------------------------------------------------------------ sockets + meta
  cb.sock('mouth', 'head', [0, 0.36, 1.7]);
  cb.sock('head_top', 'head', [0, 0.56, 1.05]);
  cb.sock('back', 'body', [0, 0.55, 0]);
  cb.sock('jaw_tip', 'jaw', [0, 0.3, 1.95]);
  const top = cb.topY();
  return cb.build({
    kind: 'croc',
    height: top,
    radius: 0.62,
    length: 4.4,
    headFrac: 0.7,
    hit: [
      { node: 'head', offset: [0, 0.0, 0.45], r: 0.24, part: 'head', weak: 1.5 },
      { node: 'body', offset: [0, 0, 0.1], r: 0.45, part: 'torso' },
      { node: 'tail1', offset: [0, 0, -0.3], r: 0.24, part: 'tail' },
    ],
    expressions: { neutral: { jaw: 0 }, angry: { jaw: 0.05 }, hurt: { jaw: 0.25 }, defeated: { jaw: 0.35 } },
  });
}

const cache = new Map<string, RigSpec>();
export function oasisCrocRig(o: CrocOpts = {}): RigSpec {
  const k = o.alpha ? 'a' : 'n';
  let r = cache.get(k);
  if (!r) cache.set(k, (r = build(o)));
  return r;
}
