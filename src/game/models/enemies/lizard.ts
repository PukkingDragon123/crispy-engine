// Thorny devils (Moloch horridus, scaled up to a 1.35 m desert enemy) and the "Old Thornback" miniboss.
// The devils are an SDF sculpt on the critter kit (enemies/critterKit.ts, the kit in enemies/sdf.ts);
// Old Thornback is its own sculpt in enemies/thornback.ts.
//  - Anatomy: a broad, low, rounded body with shoulder and hip masses and a flat belly; the
//    false-head knob on the nape with its two big spines; a short wide head with a downturned mouth
//    line, nostrils, a jaw, modelled golden eyes under a spiked brow, an occipital horn pair and a
//    temporal row; sprawled legs (upper arm or thigh, elbow or knee, forearm or shank) with five
//    splayed toes and dark claws (the hind toes point back); a ringed, tapering tail.
//  - Every spine is a cone on a rugose dark collar, horn-coloured to a pale tip; spines stand in
//    structured rows (two big dorsolateral rows, a fringe along each flank, rings round the tail).
//  - Texture (CONTRACT.md rule 4): the banded camouflage is the big shape: rust saddles outlined in
//    dark brown with a pale halo, ochre ground, a cream vertebral stripe from the knob to the tail,
//    a banded tail and legs, an eye bar on the head; overlapping scallop scales on every skin area.
// Variants 0-2 are colour morphs (ochre, grey-olive, red desert); the alpha is a dark-saddled
// old male with longer spines and an extra pair of crown spines.
//
// Rig (faces +Z):
//   body (root) ─ head ─ jaw, eye_l, eye_r, horn_l, horn_r (occipital pair), crown_l, crown_r (brow + temporal row)
//              ├ frill_l, frill_r (lateral fringe — rotate about Z to flare)
//              ├ leg_fl ─ foot_fl (… fr, bl, br)
//              └ tail1 ─ tail2 ─ tail3
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from './real/sculpt';
import { jawExpressions, memo } from './frog';
import { thornbackSculpt } from './thornback';
import { CB, R5, eyePaint, eyeFlags, boxOf, type Iris } from './critterKit';
import { scallop } from './birdkit';
import { type F, type V, type Ramp, capF, ellF, smin, smax, clamp, frac, tone, shd, lit, add, sub, mul, nrm, dot, grad, carve, boxAround, faceUV, L3 } from './sdf';

export interface LizardOpts {
  alpha?: boolean;
  variant?: number;
}

const VS = 1 / 80, HVS = 1 / 120;

interface LPal { base: Ramp; patch: Ramp; cream: Ramp; horn: Ramp; belly: Ramp; line: number; mouth: number; gum: number; iris: Iris }
const CREAM = R5(0xfff6dc, 0xf8e6c0, 0xe6cc9c, 0xbaa074, 0x7c684a);
const HORN = R5(0xfff6e0, 0xf2e0b8, 0xdcc08c, 0xae905e, 0x6e5838);
const BELLY = R5(0xfff2d6, 0xf4e2be, 0xe0c89c, 0xb69c74, 0x7a664a);
const GOLD: Iris = { lt: 0xf8d878, base: 0xd09a30, dk: 0x5a3a0e, pupil: 0x080503 };
const PALS: LPal[] = [
  { base: R5(0xf6d690, 0xe8be70, 0xcea052, 0x9e763a, 0x604624), patch: R5(0xe09460, 0xc87446, 0xa65632, 0x7a3a20, 0x4a2210), cream: CREAM, horn: HORN, belly: BELLY, line: 0x3a2214, mouth: 0x3a1a16, gum: 0xc87a70, iris: GOLD },
  { base: R5(0xe6dcbc, 0xcec29e, 0xb0a480, 0x847a5e, 0x524a3a), patch: R5(0xa8987a, 0x8a7a5e, 0x6c5e46, 0x4c4232, 0x2c261e), cream: CREAM, horn: R5(0xfaf2e2, 0xe6dac2, 0xccbc9c, 0x9e8e70, 0x625842), belly: BELLY, line: 0x2a2018, mouth: 0x341a18, gum: 0xbc7a72, iris: GOLD },
  { base: R5(0xf8c48a, 0xeca464, 0xd08446, 0xa05c2c, 0x62361a), patch: R5(0xc06a46, 0xa24c32, 0x7e3622, 0x582416, 0x34140a), cream: CREAM, horn: HORN, belly: BELLY, line: 0x341408, mouth: 0x3a1614, gum: 0xd07a6c, iris: GOLD },
];
const ALPHA: LPal = { base: R5(0xf0b878, 0xdc9856, 0xbc783a, 0x8c5424, 0x522e12), patch: R5(0x7a4a3a, 0x5c3428, 0x44241c, 0x2e1812, 0x180c08), cream: CREAM, horn: R5(0xfffaec, 0xf6e8c8, 0xe2cca0, 0xb49c72, 0x76644a), belly: BELLY, line: 0x1c0e08, mouth: 0x2e1210, gum: 0xc06a60, iris: { lt: 0xffc060, base: 0xd86a1c, dk: 0x6a2408, pupil: 0x080302 } };

interface Spine { a: V; b: V; r: number; f: F; c: V; R: number }
const spine = (a: V, dir: V, len: number, r: number): Spine => {
  const b = add(a, mul(nrm(dir), len));
  r *= 1.45;
  return { a, b, r, f: capF(a, b, r, Math.max(0.003, r * 0.1)), c: L3(a, b, 0.5), R: len * 0.5 + r };
};
const near = (s: Spine, x: number, y: number, z: number, m: number) => Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) < s.R + m;
/** the highest point of f's surface over (x, z), searching down from y1 */
function surfY(f: F, x: number, z: number, y1: number, y0: number): number | null {
  let y = y1;
  for (; y > y0; y -= 0.006) if (f(x, y, z) <= 0) break;
  if (y <= y0) return null;
  let lo = y, hi = y + 0.006;
  for (let i = 0; i < 8; i++) {
    const m = (lo + hi) / 2;
    if (f(x, m, z) <= 0) lo = m;
    else hi = m;
  }
  return lo;
}

function devil(name: string, pal: LPal, alpha: boolean): RigSpec {
  const K = alpha ? 1.1 : 1;
  const sK = alpha ? 1.4 : 1; // spine length
  const cb = new CB(name, VS);
  const metalHorn = (c: number) => (c === pal.horn.hi || c === pal.horn.lt ? VF.SOLID | VF.METAL : 0);

  // ------------------------------------------------------------ the camouflage
  // rust saddles (one per side at the shoulder, mid-back and hip, one on the nape), outlined dark with a pale halo
  const SAD: [number, number, number, number][] = [
    [0.115, 0.13, 0.075, 0.055], [0.13, -0.03, 0.085, 0.06], [0.11, -0.19, 0.075, 0.055], [0.06, 0.26, 0.05, 0.04],
  ];
  /** 0 ground, 1 saddle, 2 outline, 3 halo, 4 vertebral stripe */
  const camo = (x: number, z: number): number => {
    const ax = Math.abs(x);
    if (ax < 0.011 && z < 0.3 && z > -0.36) return 4;
    let best = 9;
    for (const [sx, sz, rx, rz] of SAD) {
      const w = 1 + 0.12 * Math.sin((z - sz) * 60 + sx * 40) + 0.08 * Math.sin(ax * 70);
      best = Math.min(best, (Math.hypot((ax - sx) / rx, (z - sz) / rz) - w) * Math.min(rx, rz));
    }
    if (best < -VS * 1.1) return 1;
    if (best < 0) return 2;
    if (best < VS * 1.2) return 3;
    return 0;
  };
  const skin = (x: number, y: number, z: number, n: V, belly = 0.06, scl = 1): number => {
    if (y < belly && n[1] < 0.2) {
      const c = tone(pal.belly, n, 0.2);
      return frac(z / (VS * 3.5)) < 0.25 ? shd(pal.belly, c) : c;
    }
    const k = camo(x, z);
    const R = k === 1 || k === 2 ? pal.patch : k === 3 || k === 4 ? pal.cream : pal.base;
    let c = tone(R, n, 0.04);
    if (k === 2) return shd(R, shd(R, c));
    const [a, b] = faceUV(x, y, z, n);
    if (scallop(a, -b, VS * scl, 5, 4) === 1) c = shd(R, c);
    return c;
  };
  /** a spine wears the colour of the patch it grows from, darkens in a collar at its base and pales to a horn tip */
  const spinePaint = (s: Spine, x: number, y: number, z: number, n: V) => {
    const ab = sub(s.b, s.a);
    const t = dot(sub([x, y, z], s.a), ab) / dot(ab, ab);
    const k = camo(s.a[0], s.a[2]);
    const R = k === 1 || k === 2 ? pal.patch : k === 3 || k === 4 ? pal.cream : pal.base;
    if (t < 0.14) return R.dk;
    if (t < 0.55) return tone(R, n, 0.05);
    if (t < 0.8) return tone(pal.horn, n, -0.25);
    return tone(pal.horn, n, 0.1);
  };

  // ------------------------------------------------------------ body: broad low torso, nape knob, tail root
  const BY = 0.14;
  cb.p('body', undefined, [0, BY, 0]);
  const torso: F = (x, y, z) => {
    let d = ellF([0, BY, -0.02], [0.225, 0.092, 0.3])(x, y, z);
    d = smin(d, ellF([0, BY + 0.01, 0.16], [0.18, 0.088, 0.13])(x, y, z), 0.06);
    d = smin(d, ellF([0, BY, -0.21], [0.17, 0.082, 0.12])(x, y, z), 0.06);
    d = smin(d, ellF([0, BY + 0.025, 0.25], [0.1, 0.075, 0.09])(x, y, z), 0.05); // neck
    d = smin(d, ellF([0, BY + 0.105, 0.255], [0.065, 0.055, 0.06])(x, y, z), 0.04); // the false head
    d = smin(d, capF([0, BY - 0.01, -0.28], [0, 0.12, -0.42], 0.08, 0.066)(x, y, z), 0.05);
    return smax(d, 0.045 - y, 0.03);
  };
  // dorsal spines in rows (bigger on the two dorsolateral rows), sized by the bands
  const bodySp: Spine[] = [];
  for (let zi = 0; zi < 9; zi++) {
    const z = 0.2 - zi * 0.058;
    for (let xi = 0; xi < 4; xi++) {
      const x = 0.028 + xi * 0.058 + (zi & 1 ? 0.026 : 0);
      if ((x / 0.215) ** 2 + ((z + 0.02) / 0.29) ** 2 > 0.92) continue;
      for (const s of [1, -1]) {
        const y = surfY(torso, s * x, z, 0.4, 0.05);
        if (y === null) continue;
        const p: V = [s * x, y - 0.006, z];
        const n = grad(torso, p[0], p[1] + 0.006, p[2], 0.004);
        const big = xi === 1 || (xi === 2 && zi % 2 === 0);
        const len = (big ? 0.062 : 0.038) * sK * (1 - Math.abs(z) * 0.5);
        bodySp.push(spine(p, [n[0] * 0.7, n[1] + 0.35, n[2] * 0.6 - 0.22], len, big ? 0.019 : 0.013));
      }
    }
  }
  // the false head carries two big spines
  for (const s of [1, -1]) bodySp.push(spine([s * 0.03, BY + 0.145, 0.255], [s * 0.35, 1, -0.15], 0.085 * sK, 0.022));
  const bodyF: F = (x, y, z) => {
    let d = torso(x, y, z);
    for (const s of bodySp) if (near(s, x, y, z, 0.02)) d = Math.min(d, s.f(x, y, z));
    return d;
  };
  cb.rast('body', [[-0.3, 0.02, -0.46], [0.3, 0.46, 0.38]], bodyF, (x, y, z, n) => {
    for (const s of bodySp) if (near(s, x, y, z, 0.004) && s.f(x, y, z) < 0.003) return spinePaint(s, x, y, z, n);
    if (Math.hypot(x, y - BY - 0.105, z - 0.255) < 0.075) {
      // the knob: cream-ringed, rust centre
      const c = tone(pal.patch, n, 0.05);
      return Math.abs(Math.hypot(x, z - 0.255) - 0.05) < VS * 0.8 ? lit(pal.cream, pal.cream.base) : c;
    }
    if (z < -0.3) {
      const c = tone(frac(-z / 0.07) < 0.5 ? pal.patch : pal.base, n, 0.05);
      return y < 0.07 ? tone(pal.belly, n, 0.2) : c;
    }
    return skin(x, y, z, n);
  }, metalHorn);

  // ------------------------------------------------------------ lateral fringe (rotates about Z to flare)
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'frill_l' : 'frill_r';
    const piv: V = [s * 0.17, 0.1, 0];
    cb.p(nm, 'body', piv);
    const sp: Spine[] = [];
    for (let i = 0; i < 12; i++) {
      const z = 0.19 - i * 0.04;
      const t = (z + 0.02) / 0.3;
      const xe = 0.225 * Math.sqrt(Math.max(0, 1 - t * t * 0.95)) - 0.012;
      for (const row of [0, 1]) {
        if (row === 1 && i % 2 === 1) continue;
        const a: V = [s * (xe - row * 0.012), 0.098 + row * 0.04, z + row * 0.02];
        const len = (row ? 0.04 : 0.058) * sK * (0.75 + 0.25 * Math.cos(t * 1.4));
        sp.push(spine(a, [s, row ? 0.55 : -0.12, -0.35], len, row ? 0.013 : 0.016));
      }
    }
    cb.rast(nm, [[s > 0 ? 0.12 : -0.36, 0.0, -0.36], [s > 0 ? 0.36 : -0.12, 0.25, 0.3]], (x, y, z) => {
      let d = 1;
      for (const q of sp) if (near(q, x, y, z, 0.02)) d = Math.min(d, q.f(x, y, z));
      return d;
    }, (x, y, z, n) => {
      for (const q of sp) if (near(q, x, y, z, 0.006)) return spinePaint(q, x, y, z, n);
      return tone(pal.horn, n);
    }, metalHorn);
  }

  // ------------------------------------------------------------ head (fine grid): short and wide, a jaw, eyes, horns
  const HP: V = [0, 0.15, 0.31];
  cb.p('head', 'body', HP, HVS);
  const mouthY = (z: number) => 0.112 + (z - 0.4) * 0.06 - Math.max(0, 0.38 - z) * 0.25;
  const skull: F = (x, y, z) => {
    let d = ellF([0, 0.155, 0.375], [0.098, 0.062, 0.095])(x, y, z);
    d = smin(d, ellF([0, 0.135, 0.448], [0.06, 0.045, 0.05])(x, y, z), 0.04); // snout
    for (const s of [1, -1]) {
      d = smin(d, ellF([s * 0.07, 0.125, 0.39], [0.04, 0.038, 0.055])(x, y, z), 0.03); // jowls
      d = smin(d, ellF([s * 0.06, 0.19, 0.39], [0.04, 0.025, 0.045])(x, y, z), 0.03); // brow shelf
    }
    d = smin(d, ellF([0, 0.15, 0.31], [0.08, 0.065, 0.06])(x, y, z), 0.04); // neck
    return smax(d, 0.085 - y, 0.02);
  };
  const jawReg: F = (x, y, z) => Math.max(y - mouthY(z), 0.335 - z);
  const nostril = (s: number) => ellF([s * 0.022, 0.155, 0.49], [0.007, 0.006, 0.01]);
  const EYE: V = [0.07, 0.188, 0.398], ER = 0.024;
  const hBox: [V, V] = [[-0.15, 0.06, 0.24], [0.15, 0.26, 0.52]];
  cb.rast('head', hBox, (x, y, z) => smax(skull(x, y, z), -jawReg(x, y, z), 0.002), (x, y, z, n) => {
    const dm = y - mouthY(z);
    if (dm < 0.006 && n[1] < -0.3) return pal.mouth; // roof of the mouth
    if (Math.abs(dm) < HVS * 1.2 && z > 0.36) return pal.line; // lip line
    const ax = Math.abs(x);
    // the eye bar: a dark stripe from the eye down to the jaw corner, and a pale crown
    if (Math.hypot(ax - EYE[0], y - EYE[1], z - EYE[2]) < ER * 1.45) return pal.patch.dk; // eyelid ring
    if (Math.abs((z - 0.398) * 0.9 + (y - 0.188) * 0.8) < 0.014 && y < 0.19 && ax > 0.055) return pal.patch.sh; // eye bar
    if (y > 0.2 && ax < 0.03) return tone(pal.cream, n, 0.1);
    const R = y < 0.11 ? pal.belly : ax > 0.075 && y < 0.15 ? pal.cream : pal.base;
    let c = tone(R, n, 0.05);
    const [a, b] = faceUV(x, y, z, n);
    if (scallop(a, -b, HVS, 4, 3) === 1) c = shd(R, c);
    return c;
  });
  const hd = cb.get('head').s;
  for (const s of [1, -1]) {
    carve(hd, boxAround([s * 0.022, 0.155, 0.49], 0.015), nostril(s));
    carve(hd, boxAround([s * EYE[0], EYE[1], EYE[2]], 0.03), ellF([s * EYE[0], EYE[1], EYE[2]], [ER * 1.12, ER * 1.12, ER * 1.12]));
  }
  // jaw
  cb.p('jaw', 'head', [0, 0.125, 0.345], HVS);
  cb.rast('jaw', hBox, (x, y, z) => Math.max(skull(x, y, z), jawReg(x, y, z)), (x, y, z, n) => {
    const dm = y - mouthY(z);
    if (dm > -0.006 && n[1] > 0.3) return Math.abs(x) < 0.03 ? 0xd88c86 : pal.gum; // tongue and gum, seen when it gapes
    if (dm > -HVS * 1.2) return pal.line;
    const c = tone(pal.belly, n, 0.2);
    return frac(z / (HVS * 4)) < 0.25 ? shd(pal.belly, c) : c;
  });
  // modelled eyes
  const tipM: V[] = [];
  for (const s of [1, -1]) {
    const c: V = [s * EYE[0], EYE[1], EYE[2]];
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    cb.p(nm, 'head', c, HVS);
    cb.rast(nm, boxAround(c, ER * 1.3), ellF(c, [ER, ER, ER]), eyePaint(c, ER, [s * 0.75, 0.3, 0.6], pal.iris, { catchSide: -s, pupil: 0.36 }), eyeFlags(pal.iris));
    const tip: V = [s * (EYE[0] - ER * 0.2), EYE[1] + ER * 0.05, EYE[2] + ER * 0.95];
    tipM.push(tip);
    cb.sock(s > 0 ? 'eye_tip_l' : 'eye_tip_r', nm, tip);
  }
  // occipital horn pair
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'horn_l' : 'horn_r';
    const a: V = [s * 0.038, 0.205, 0.335];
    cb.p(nm, 'head', a, HVS);
    const h = [spine(a, [s * 0.4, 0.85, -0.55], 0.085 * sK, 0.019)];
    cb.rast(nm, boxAround(L3(h[0].a, h[0].b, 0.5), 0.08), (x, y, z) => h[0].f(x, y, z), (x, y, z, n) => spinePaint(h[0], x, y, z, n), metalHorn);
  }
  // crown: the supraocular spine over each eye and the temporal row behind it
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'crown_l' : 'crown_r';
    cb.p(nm, 'head', [s * 0.075, 0.18, 0.36], HVS);
    const sp: Spine[] = [
      spine([s * 0.07, 0.205, 0.39], [s * 0.6, 0.85, -0.25], 0.07 * sK, 0.017),
      spine([s * 0.088, 0.175, 0.355], [s * 0.9, 0.5, -0.35], 0.05 * sK, 0.014),
      spine([s * 0.095, 0.15, 0.335], [s * 1, 0.25, -0.4], 0.045 * sK, 0.013),
      spine([s * 0.092, 0.125, 0.36], [s * 1, -0.1, -0.2], 0.035 * sK, 0.011),
    ];
    if (alpha) sp.push(spine([s * 0.05, 0.21, 0.36], [s * 0.2, 1, -0.4], 0.075, 0.016), spine([s * 0.09, 0.12, 0.42], [s * 1, -0.05, 0.2], 0.04, 0.012));
    cb.rast(nm, [[s > 0 ? 0.02 : -0.25, 0.08, 0.22], [s > 0 ? 0.25 : -0.02, 0.36, 0.5]], (x, y, z) => {
      let d = 1;
      for (const q of sp) d = Math.min(d, q.f(x, y, z));
      return d;
    }, (x, y, z, n) => {
      let best = sp[0], bd = 9;
      for (const q of sp) {
        const d = q.f(x, y, z);
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      return spinePaint(best, x, y, z, n);
    }, metalHorn);
  }

  // ------------------------------------------------------------ sprawled legs with five splayed toes
  const LEGS: { k: string; S: V; E: V; W: V; toes: number; back: boolean }[] = [
    { k: 'fl', S: [0.16, 0.13, 0.17], E: [0.28, 0.14, 0.21], W: [0.33, 0.035, 0.235], toes: 0.6, back: false },
    { k: 'bl', S: [0.14, 0.12, -0.2], E: [0.27, 0.14, -0.24], W: [0.32, 0.035, -0.3], toes: 0.4, back: true },
  ];
  for (const L of LEGS) for (const s of [1, -1]) {
    const side = s > 0 ? 'l' : 'r';
    const S = [s * L.S[0], L.S[1], L.S[2]] as V, E = [s * L.E[0], L.E[1], L.E[2]] as V, W = [s * L.W[0], L.W[1], L.W[2]] as V;
    const leg = `leg_${L.k[0]}${side}`, foot = `foot_${L.k[0]}${side}`;
    cb.p(leg, 'body', S);
    const sp: Spine[] = [
      spine(L3(S, E, 0.55), [s * 0.2, 1, L.back ? -0.4 : 0.1], 0.035 * sK, 0.013),
      spine(L3(E, W, 0.3), [s * 1, 0.4, L.back ? -0.4 : 0.2], 0.03 * sK, 0.011),
    ];
    const limb: F = (x, y, z) => {
      let d = smin(capF(S, E, 0.045, 0.034)(x, y, z), capF(E, W, 0.032, 0.022)(x, y, z), 0.02);
      for (const q of sp) d = Math.min(d, q.f(x, y, z));
      return d;
    };
    cb.rast(leg, boxOf([S, E, W], 0.1), limb, (x, y, z, n) => {
      for (const q of sp) if (q.f(x, y, z) < 0.003) return spinePaint(q, x, y, z, n);
      const along = Math.hypot(x - S[0], z - S[2]);
      const R = frac(along / 0.06) < 0.45 ? pal.patch : pal.base;
      let c = tone(y < 0.08 && n[1] < 0 ? pal.belly : R, n, 0.05);
      const [a, b] = faceUV(x, y, z, n);
      if (scallop(a, -b, VS, 3, 3) === 1) c = shd(R, c);
      return c;
    });
    // the foot (fine grid): a padded palm and five toes fanned out, claws dark
    cb.p(foot, leg, W, HVS);
    const out = s, fw = L.back ? -1 : 1;
    const toes: { f: F; claw: V }[] = [];
    for (let i = 0; i < 5; i++) {
      const phi = L.toes + (i - 2) * 0.4;
      const dir: V = [out * Math.cos(phi), 0, fw * Math.sin(phi)];
      const len = [0.04, 0.055, 0.068, 0.06, 0.045][i] * (L.back ? 1.15 : 1);
      const a0: V = add(W, [0, -0.01, 0]);
      const m: V = add(a0, add(mul(dir, len * 0.55), [0, 0.006, 0]));
      const t: V = add(a0, add(mul(dir, len), [0, -0.018, 0]));
      const cl: V = add(t, add(mul(dir, 0.016), [0, -0.008, 0]));
      toes.push({ f: (x, y, z) => smin(capF(a0, m, 0.011, 0.009)(x, y, z), capF(m, t, 0.009, 0.007)(x, y, z), 0.006), claw: cl });
      toes.push({ f: capF(t, cl, 0.0065, 0.002), claw: [9, 9, 9] });
    }
    const palm = ellF(add(W, [0, -0.012, 0]), [0.03, 0.017, 0.03]);
    cb.rast(foot, boxAround(W, 0.11), (x, y, z) => {
      let d = Math.max(palm(x, y, z), -y);
      for (const t of toes) d = smin(d, Math.max(t.f(x, y, z), -y - 0.002), 0.005);
      return d;
    }, (x, y, z, n) => {
      for (let i = 1; i < toes.length; i += 2) if (toes[i].f(x, y, z) < 0.002) return 0x2a1a10;
      const c = tone(n[1] < -0.2 ? pal.belly : pal.base, n, 0.05);
      return frac(Math.hypot(x - W[0], z - W[2]) / (HVS * 3)) < 0.3 ? shd(pal.base, c) : c;
    });
  }

  // ------------------------------------------------------------ ringed tail in three links
  const TP: V[] = [[0, 0.118, -0.38], [0, 0.098, -0.535], [0, 0.078, -0.69], [0, 0.05, -0.93]];
  const TR = [0.068, 0.05, 0.034, 0.009];
  let parent = 'body';
  for (let i = 0; i < 3; i++) {
    const nm = `tail${i + 1}`;
    const a = TP[i], b = TP[i + 1];
    cb.p(nm, parent, a);
    const sp: Spine[] = [];
    for (const rt of [0.3, 0.75]) {
      const c = L3(a, b, rt), r = TR[i] + (TR[i + 1] - TR[i]) * rt;
      const nS = i === 2 ? 4 : 6;
      for (let k = 0; k < nS; k++) {
        const g = -Math.PI * 0.62 + (k / (nS - 1)) * Math.PI * 1.24 + (rt > 0.5 ? 0.2 : 0);
        const dir: V = [Math.sin(g), Math.cos(g) * 0.9 + 0.2, -0.45];
        sp.push(spine(add(c, [Math.sin(g) * r * 0.9, Math.cos(g) * r * 0.9, 0]), dir, (0.042 - i * 0.008) * sK, 0.013 - i * 0.002));
      }
    }
    const last = i === 2;
    const tf: F = (x, y, z) => {
      let d = capF(a, b, TR[i], TR[i + 1])(x, y, z);
      if (!last) d = smax(d, b[2] - z, 0);
      d = smax(d, 0.004 - y, 0.01);
      for (const q of sp) if (near(q, x, y, z, 0.02)) d = Math.min(d, q.f(x, y, z));
      return d;
    };
    cb.rast(nm, boxOf([a, b], 0.13), tf, (x, y, z, n) => {
      for (const q of sp) if (near(q, x, y, z, 0.004) && q.f(x, y, z) < 0.003) return spinePaint(q, x, y, z, n);
      if (y < TP[i][1] * 0.55 && n[1] < -0.2) return tone(pal.belly, n, 0.2);
      const band = frac(-z / 0.075);
      const R = band < 0.42 ? pal.patch : band < 0.5 ? pal.cream : pal.base;
      let c = tone(R, n, 0.05);
      if (band > 0.38 && band < 0.42) c = shd(R, c);
      const [u, v] = faceUV(x, y, z, n);
      if (scallop(u, -v, VS, 3, 3) === 1) c = shd(R, c);
      return c;
    }, metalHorn);
    parent = nm;
  }

  // ------------------------------------------------------------ sockets + meta
  cb.sock('mouth', 'jaw', [0, 0.115, 0.49]);
  cb.sock('head_top', 'head', [0, 0.26, 0.37]);
  cb.sock('back', 'body', [0, 0.27, -0.02]);
  const spec = cb.build({});
  const top = cb.topY();
  spec.voxelSize *= K;
  for (const p of spec.parts) if (p.vs) p.vs *= K;
  const m3 = (p: V) => [p[0] * K, p[1] * K, p[2] * K];
  spec.meta = {
    kind: 'lizard',
    height: top * K,
    radius: 0.38 * K,
    length: 1.43 * K,
    /** blood squirt origin: voxel coords in the eye part's grid, plus metres in rest pose */
    eyeTip_l: [tipM[0][0] / HVS, tipM[0][1] / HVS, tipM[0][2] / HVS],
    eyeTip_r: [tipM[1][0] / HVS, tipM[1][1] / HVS, tipM[1][2] / HVS],
    eyeTipPart_l: 'eye_l',
    eyeTipPart_r: 'eye_r',
    eyeTipM_l: m3(tipM[0]),
    eyeTipM_r: m3(tipM[1]),
    /** frill flare: rotate frill_l about Z by -angle (frill_r +angle); horns can be raised about X */
    frillFlare: 0.5,
    headFrac: 0.45,
    hit: [
      { node: 'head', offset: [0, 0.02 * K, 0.07 * K], r: 0.11 * K, part: 'head', weak: 1.5 },
      { node: 'body', offset: [0, 0, 0], r: 0.27 * K, part: 'torso' },
      { node: 'tail1', offset: [0, 0, -0.1 * K], r: 0.08 * K, part: 'tail' },
    ],
    expressions: jawExpressions({ neutral: 0, angry: 0.18, snarl: 0.3, hurt: 0.15, stunned: 0.22, enraged: 0.35, defeated: 0.3, laugh: 0.2, smug: 0.05 }),
  };
  return spec;
}

/** thorny devil enemy (~1.35 m long, 0.42 m to the spine tips). variant 0-2 = camouflage morphs */
export const thornyLizardRig = memo((o: LizardOpts = {}): RigSpec => {
  if (o?.alpha) return devil('thorny_lizard_alpha', ALPHA, true);
  const v = (((o?.variant ?? 0) % PALS.length) + PALS.length) % PALS.length;
  return devil('thorny_lizard_' + v, PALS[v], false);
});
/** "Old Thornback": the 6 m horned-lizard patriarch with an old saguaro on its back (enemies/thornback.ts) */
export const thornbackRig = (): RigSpec => thornbackSculpt();
