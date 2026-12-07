// THE BEAST-HEADED SOLDIERS: one SDF sculpt kit (the method of enemies/undead.ts, the kit in
// enemies/sdf.ts) for Anubis's jackal warriors and archers and Cleopatra's Nile army (wolf
// legionary, jackal spearman, hippo shieldbearer, falcon archer, baboon cannoneer, ram drummer).
//  - Two grids. The body is sculpted at 1/64 m (the undead's grid); the head, jaw, eyes and brows
//    are separate parts on a finer 1/110 m grid (PartSpec.vs), so faces read up close.
//  - Anatomy: a deep ribcage with pectorals, lats and trapezius, a muscled neck, glutes, quads and
//    hamstrings; digitigrade legs (knee, long shank, raised hock, metatarsus, padded paw with
//    toes and claws), hoofed legs (fetlock, pastern, cloven hoof), bird legs (feather trousers, a
//    scaled tarsus, three toes and a hallux with talons) or plantigrade legs; deltoid, biceps,
//    triceps and forearm masses; fists closed round their grips with knuckles and claws or nails.
//  - Heads are real animal heads, each a named set of planes: the canid head (cranium, brow
//    shelf, zygomatic arch, cheek ruff, a tapering muzzle with flews, nose leather and nostrils, a
//    canine lower jaw, teeth, tall cupped ears with inner fur), the hamadryas baboon (brow torus,
//    deep-set eyes, a long ridged muzzle with terminal nostrils, a silver mane), the ram (Roman
//    nose, spiral horns with growth rings, wool poll, horizontal pupils), the hippo (lip pads,
//    nostril and eye knobs, tusks, small ears), the falcon (hooked beak, yellow cere and eye ring,
//    dark malar stripe). Eyes are modelled: iris, pupil and a light catch.
//  - Designed texture everywhere (CONTRACT.md rule 4): fur locks with partings and lit crests, a
//    black-tipped saddle on the jackals, wool curls, hide folds, feather scallops and bars; linen
//    pleats, layered linothorax with stitching, bronze scales, leather grain and tooling, painted
//    shield fields with an emblem, hammered bronze and gold, horn bands on the bows.
//  - One army kit and palette logic: white linen, ox-blood leather, bronze (gold for alphas), red
//    and blue unit bands; each species keeps its own coat and head.
// Part names follow the humanoid animation (pelvis, torso, head, jaw, eye_*, brow_*, arm_*, fore_*,
// thigh_*, shin_*, coat, tail) plus weapon, shield, bow, drum and stick_l.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, VF } from './real/sculpt';
import { type Box, type F, type Ramp, type V, GLOW, METAL, L3, Un, add, boxAround, capF, carve, clamp, cross, dot, ellF, faceUV, frac, fx, grain, hammer, lerp, lit, locks, loft, mul, nrm, rast, shd, smax, smin, sstep, sub, toLocal, toWorld, tone, tri } from './sdf';
import { GOLD, LAPIS, CARN, bbox } from '../nile/sdfBoss';
import { fistF } from './bossHD';
import { defaultExpressions } from '../toon/humanoid';
import { scallop, scute } from './birdkit';

export const BK_VS = 1 / 64;
export const BK_HVS = 1 / 110;
/** the grids of the rig being built (a very large species may use coarser ones to stay in budget) */
let VS = BK_VS, HVS = BK_HVS;
const EXPR = ['neutral', 'angry', 'snarl', 'hurt', 'surprised', 'laugh', 'dead', 'stunned'];
const memo = new Map<string, RigSpec>();
const once = (key: string, make: () => RigSpec) => memo.get(key) ?? (memo.set(key, make()), memo.get(key)!);

// ====================================================================== palette
const R5 = (hi: number, lt: number, base: number, sh: number, dk: number): Ramp => ({ hi, lt, base, sh, dk });
// coats
const TAWNY = R5(0xf4ca8c, 0xe0aa62, 0xc68a44, 0x96622c, 0x5e3a18);
const SAND = R5(0xf6dcaa, 0xe6c286, 0xcca464, 0x9c7a44, 0x62482a);
const SADDLE = R5(0x7a6650, 0x56463a, 0x382c24, 0x241c17, 0x120e0b);
const CREAM = R5(0xfff6e2, 0xf4e4c4, 0xe0c9a0, 0xb49a72, 0x7a6446);
const RUFUS = R5(0xeca462, 0xd2823e, 0xac6028, 0x7c401a, 0x4a240c);
const GINGER = R5(0xf6b070, 0xe48c46, 0xc46a2a, 0x8e461a, 0x58280c);
const SILVBLK = R5(0xc8c4bc, 0x8c8880, 0x3a3634, 0x242120, 0x100f0e);
const GREY = R5(0xdcd6cc, 0xb8b0a4, 0x928a7e, 0x686158, 0x3e3a34);
const WOLFDK = R5(0x6e6860, 0x4e4a44, 0x36322e, 0x23201e, 0x121110);
const BUFF = R5(0xecd6ac, 0xd6b88a, 0xb89668, 0x886c48, 0x54422c);
const ASH = R5(0xa8a49c, 0x86827a, 0x66625c, 0x48453f, 0x2a2824);
const GBUFF = R5(0xdac8a6, 0xbea984, 0x9c8764, 0x706046, 0x443a2a);
const CHAR = R5(0x6c625a, 0x4c443e, 0x332d29, 0x221e1b, 0x110f0d);
const SNOW = R5(0xffffff, 0xf4f2ee, 0xdedad2, 0xb4b0a6, 0x7a766e);
const MANE = R5(0xf2eee6, 0xd8d2c6, 0xb6ae9e, 0x8a8274, 0x56504a);
const OLIVE = R5(0xb8ae98, 0x9a907a, 0x7c725e, 0x5a5242, 0x363026);
const FACE = R5(0xe8b4a6, 0xd09888, 0xb47a6c, 0x86564c, 0x4e2e2a);
const PALM = R5(0x7a6e66, 0x5c524c, 0x433a36, 0x2e2826, 0x181414);
const WOOL = R5(0xfdf6e8, 0xf0e4cc, 0xdacaa8, 0xac9a78, 0x6e604a);
const HAIR = R5(0xf0dab6, 0xdcc094, 0xc0a070, 0x8e744c, 0x58462e);
const HORN = R5(0xf2e6c8, 0xdac8a2, 0xb8a27a, 0x887454, 0x504432);
const HOOF = R5(0x7a6a5e, 0x5a4c42, 0x3e342e, 0x2a221e, 0x141010);
const HIPPO = R5(0xbcaaae, 0x9a868c, 0x78656e, 0x56464e, 0x32282e);
const HPINK = R5(0xf4bcac, 0xde988a, 0xbe766a, 0x8e524a, 0x58322c);
const SLATE = R5(0xa2acbc, 0x7c8696, 0x5c6674, 0x404854, 0x242a32);
const BARRED = R5(0xfff4e2, 0xf2e2c6, 0xdcc8a4, 0xae9a78, 0x6e5e46);
const RUFT = R5(0xf2c696, 0xdca872, 0xbe8852, 0x8e6036, 0x58381c);
const YEL = R5(0xfff2a4, 0xf8d65a, 0xe2b22a, 0xaa7c14, 0x6a4a08);
const BEAK = R5(0xaab4c6, 0x808ca4, 0x5c6680, 0x3c445c, 0x1e2234);
const TALON = R5(0x5a5650, 0x3e3a36, 0x282624, 0x1a1817, 0x0c0b0a);
// the army kit
const KILT = R5(0xfdfaf0, 0xf1ead6, 0xdcd2b6, 0xb2a788, 0x746c54);
const LEATH = R5(0xb47650, 0x925a38, 0x704026, 0x502c1a, 0x2e180c);
const RAW = R5(0xeccf9c, 0xd2b07a, 0xb2905c, 0x866842, 0x523e24);
const BRONZE = R5(0xffdca4, 0xeaae66, 0xc4843e, 0x8e5a26, 0x523210);
const WOOD = R5(0xa67c50, 0x865f3a, 0x684628, 0x4a311b, 0x2a1b0e);
const PAINT = R5(0xf4d8a0, 0xe2bc7c, 0xc89e5c, 0x9a743e, 0x5e4422); // ochre shield field
const BLACK = R5(0x4a4446, 0x302c2e, 0x1e1b1c, 0x141213, 0x0a0909);
const TURQ = R5(0x8eeadb, 0x4ccab8, 0x2a9e8e, 0x1c7066, 0x0e403a);
const NOSE = 0x141012, NOSE_HI = 0x5a5258, MOUTH = 0x5a1e22, GUM = 0x8a3a3e, TONGUE = 0xb0505a, IVORY = 0xf2e8d0, IVORY_SH = 0xcfc2a0;
const CATCH = 0xffffff, EMBER = 0xffb040;
interface Iris { lt: number; base: number; dk: number; pupil: number }
const AMBER: Iris = { lt: 0xffd27a, base: 0xe89a26, dk: 0x8a4c0e, pupil: 0x0a0606 };
const GOLDEYE: Iris = { lt: 0xfff0a0, base: 0xe8c040, dk: 0x8a6a14, pupil: 0x0a0806 };
const BROWNEYE: Iris = { lt: 0xc88a4a, base: 0x8a5426, dk: 0x46260e, pupil: 0x080404 };
const DARKEYE: Iris = { lt: 0x5a3a26, base: 0x2e1c12, dk: 0x140c08, pupil: 0x040202 };

const METALS = new Set<number>();
for (const r of [GOLD, BRONZE]) for (const c of [r.hi, r.lt, r.base, r.sh, r.dk]) METALS.add(c);
const GLOWS = new Set<number>([CATCH, EMBER]);
const EMIS = new Set<number>();
for (const e of [AMBER, GOLDEYE, BROWNEYE, DARKEYE]) EMIS.add(e.lt).add(e.base);
const flOf = (c: number) => (GLOWS.has(c) ? GLOW : EMIS.has(c) ? VF.SOLID | VF.EMISSIVE : METALS.has(c) ? METAL : 0);

// ====================================================================== small helpers
const segBox = (a: V, b: V, r: number): Box => [[Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]];
const axis = (a: V, b: V) => {
  const u = nrm(sub(b, a));
  return (p: V) => dot(sub(p, a), u);
};
/** the surface plane of a local point with a local normal (fur locks, scales) */
const uvOf = (q: V, n: V): [number, number] => faceUV(q[0], q[1], q[2], n);

// ====================================================================== the rig builder: a body grid plus a finer head grid
class KB extends RBm {
  fine = new Set<string>();
  constructor(name: string) {
    super(name, VS);
  }
  /** a part on the head grid, pivot in metres */
  ph(name: string, parent: string, pivot: V): Sc {
    this.fine.add(name);
    return new Sc(this.part(name, parent, [pivot[0] / HVS, pivot[1] / HVS, pivot[2] / HVS]), HVS);
  }
  /** a socket in metres on any part */
  sk(name: string, part: string, at: V) {
    const v = this.fine.has(part) ? HVS : VS;
    this.socket(name, part, [at[0] / v, at[1] / v, at[2] / v]);
  }
  out(meta: Record<string, unknown>): RigSpec {
    const spec = this.build(meta);
    const k = HVS / VS;
    for (const p of spec.parts) {
      if (!this.fine.has(p.name)) continue;
      p.vs = HVS;
      if (!p.parent || !this.fine.has(p.parent)) p.attach = [p.pivot[0] * k, p.pivot[1] * k, p.pivot[2] * k];
    }
    return spec;
  }
  topY() {
    let top = 0;
    for (const p of this.parts) {
      const v = this.fine.has(p.name) ? HVS : VS;
      p.model.forEach((_x, y) => void (top = Math.max(top, (y + 1) * v)));
    }
    return top;
  }
}

// ====================================================================== the figure (metres; left = +X, faces +Z)
/** joints, left side; Pw = the ball of the foot, Hk = the hock (digitigrade) or the ankle */
export interface BJ {
  Pw: V; Hk: V; K: V; H: V; P: V; W: V; C: V; S: V; NB: V; N: V;
  E: V; Wr: V; Er: V; Wrr: V; pitch: number;
}
const scaleJ = (j: BJ, k: number, o: Partial<BJ> = {}): BJ => {
  const m = (p: V): V => [p[0] * k, p[1] * k, p[2] * k];
  const r = { Pw: m(j.Pw), Hk: m(j.Hk), K: m(j.K), H: m(j.H), P: m(j.P), W: m(j.W), C: m(j.C), S: m(j.S), NB: m(j.NB), N: m(j.N), E: m(j.E), Wr: m(j.Wr), Er: m(j.Er), Wrr: m(j.Wrr), pitch: j.pitch };
  return { ...r, ...o };
};
const armJ = (J: BJ, s: number) => (s > 0 ? { S: J.S, E: J.E, Wr: J.Wr } : { S: fx(J.S, -1), E: J.Er, Wr: J.Wrr });
/** the lean jackal warrior: about 1.8 m to the crown, 2 m to the ear tips */
const JACKAL_J: BJ = {
  Pw: [0.112, 0.03, 0.12], Hk: [0.118, 0.175, -0.085], K: [0.124, 0.525, 0.09], H: [0.1, 0.95, -0.01], P: [0, 0.98, -0.02], W: [0, 1.1, -0.01],
  C: [0, 1.33, 0.02], S: [0.19, 1.47, 0.0], NB: [0, 1.5, -0.01], N: [0, 1.585, 0.07],
  E: [0.232, 1.19, -0.05], Wr: [0.25, 0.955, 0.05], Er: [-0.232, 1.19, -0.04], Wrr: [-0.25, 0.96, 0.08], pitch: 0.1,
};

type LegKind = 'digi' | 'hoof' | 'bird' | 'plant';
interface BO { bulk: number; chest: number; belly: number; neck: number; hip: number; arm: number; leg: number; legs: LegKind; toes?: number }
interface Body { TF: F; PF: F; leg: { th: F; sh: F; nail: F }[]; arm: { up: F; fo: F }[] }

function bodyF(J: BJ, o: BO): Body {
  const b = o.bulk, ba = o.arm, bl = o.leg;
  const { C, S, NB, N, W, P, H } = J;
  const big: F[] = [
    ellF([0, W[1] + 0.03, W[2]], [0.112 * b * o.belly, 0.1, 0.086 * b * o.belly]), // waist and belly
    ellF(C, [0.148 * b, 0.165, 0.116 * b * o.chest], [-0.06, 0, 0]), // ribcage
    ellF([0, C[1] + 0.1, C[2] - 0.012], [0.158 * b, 0.088, 0.104 * b]), // upper chest and back
    capF([0, NB[1] - 0.05, NB[2] - 0.01], add(N, [0, 0.0, -0.035]), 0.062 * o.neck, 0.05 * o.neck), // neck
  ];
  for (const s of [1, -1]) {
    big.push(ellF([s * 0.1 * b, S[1] + 0.008, S[2] - 0.03], [0.085 * b, 0.048, 0.066 * b])); // trapezius
    big.push(ellF([s * (S[0] + 0.004), S[1] - 0.008, S[2]], [0.058 * ba, 0.058, 0.062 * ba])); // the shoulder
    big.push(ellF([s * 0.07 * b, C[1] + 0.06, C[2] + 0.082 * b * o.chest], [0.074 * b, 0.056, 0.04 * b], [0.12, 0, s * -0.14])); // pectoral
    big.push(ellF([s * 0.116 * b, C[1] - 0.025, C[2] - 0.035], [0.05 * b, 0.12, 0.072 * b])); // lats
    big.push(capF([s * 0.026, N[1] - 0.02, N[2] - 0.005], [s * 0.03, NB[1] - 0.03, C[2] + 0.09], 0.02 * o.neck, 0.017 * o.neck)); // neck muscle
  }
  const TF = Un(0.034, big);
  const pf: F[] = [ellF([0, P[1] + 0.01, P[2] - 0.008], [0.128 * b * o.hip, 0.088, 0.094 * b])];
  for (const s of [1, -1]) pf.push(ellF(fx(H, s), [0.07 * bl, 0.07, 0.07 * bl]), ellF([s * 0.066 * b * o.hip, H[1] - 0.012, H[2] - 0.068 * bl], [0.07 * bl, 0.082, 0.06 * bl]));
  const PF = Un(0.03, pf);
  const leg: Body['leg'] = [];
  for (const s of [1, -1]) {
    const Hs = fx(H, s), Ks = fx(J.K, s), Hk = fx(J.Hk, s), Pw = fx(J.Pw, s);
    const bird = o.legs === 'bird';
    const kb = bird ? 1.22 : 1;
    const th = Un(0.03, [capF(Hs, Ks, 0.074 * bl * kb, 0.05 * bl), ellF(add(L3(Hs, Ks, 0.38), [0, 0, 0.03 * bl]), [0.058 * bl * kb, 0.15, 0.06 * bl * kb]), ellF(add(L3(Hs, Ks, 0.3), [s * 0.012, 0, -0.034 * bl]), [0.055 * bl * kb, 0.14, 0.055 * bl * kb]), ellF(Ks, [0.05 * bl, 0.05, 0.054 * bl])]);
    const nails: F[] = [];
    let sh: F;
    if (o.legs === 'plant') {
      // column shin to the ankle (Hk), a sole forward to the toes (Pw)
      const calf = ellF(add(L3(Ks, Hk, 0.3), [0, 0, -0.032 * bl]), [0.05 * bl, 0.13, 0.05 * bl]);
      const heel = ellF(add(Hk, [0, -0.02, -0.03]), [0.045 * bl, 0.045, 0.05 * bl]);
      const sole = loft([add(Hk, [0, -0.03, -0.05]), add(Hk, [0, -0.06, 0.03]), add(Pw, [0, 0.015, -0.03])], (t) => lerp(0.05, 0.058, t) * bl, (t) => lerp(0.05, 0.028, t) * bl, { n: 2.4, N: 20 });
      const toes: F[] = [];
      const nT = o.toes ?? 5;
      for (let i = 0; i < nT; i++) {
        const ox = (i - (nT - 1) / 2) * (0.1 / nT) * bl * 1.1;
        const big = nT === 5 && i === (s > 0 ? 0 : 4);
        const a = add(Pw, [ox * 0.9, 0.018, -0.02]), e = add(Pw, [ox * (big ? 1.5 : 1.05), 0.012, big ? 0.02 : 0.045 * bl]);
        toes.push(capF(a, e, (nT === 4 ? 0.024 : 0.013) * bl, (nT === 4 ? 0.022 : 0.011) * bl));
        nails.push(capF(add(e, [0, 0.004, 0.006]), add(e, [0, 0.0, 0.014]), (nT === 4 ? 0.018 : 0.008) * bl, 0.006 * bl));
      }
      sh = Un(0.02, [ellF(Ks, [0.05 * bl, 0.048, 0.052 * bl]), capF(Ks, Hk, 0.05 * bl, 0.036 * bl), calf, heel, sole.f, ...toes]);
    } else {
      const calf = ellF(add(L3(Ks, Hk, 0.28), [0, 0, -0.03 * bl]), [0.044 * bl, 0.11, 0.046 * bl]);
      const hock = ellF(add(Hk, [0, 0, -0.012]), [0.03 * bl, 0.034, 0.034 * bl]);
      const ach = capF(add(Hk, [0, 0.01, -0.03 * bl]), add(L3(Ks, Hk, 0.45), [0, 0, -0.048 * bl]), 0.012 * bl, 0.018 * bl);
      const fs: F[] = [ellF(Ks, [0.05 * bl, 0.048, 0.052 * bl]), capF(Ks, Hk, 0.046 * bl * kb, 0.03 * bl), calf, hock, ach];
      if (bird) fs.push(ellF(add(L3(Ks, Hk, 0.3), [0, 0, -0.01]), [0.06 * bl, 0.13, 0.062 * bl])); // feather trousers
      if (o.legs === 'digi') {
        fs.push(capF(Hk, add(Pw, [0, 0.035, -0.035]), 0.026 * bl, 0.021 * bl), ellF(add(Pw, [0, 0.02, -0.012]), [0.042 * bl, 0.028, 0.055 * bl]));
        for (let i = 0; i < 4; i++) {
          const ox = (i - 1.5) * 0.021 * bl;
          const e = add(Pw, [ox * 1.1, 0.014, 0.055 * bl]);
          fs.push(capF(add(Pw, [ox * 0.8, 0.022, 0.0]), e, 0.016 * bl, 0.014 * bl));
          nails.push(capF(add(e, [0, -0.002, 0.006]), add(e, [ox * 0.1, -0.012, 0.026 * bl]), 0.0075 * bl, 0.0035));
        }
      } else if (o.legs === 'hoof') {
        const fet = add(Pw, [0, 0.07, -0.04]);
        fs.push(capF(Hk, fet, 0.024 * bl, 0.022 * bl), ellF(fet, [0.03 * bl, 0.03, 0.03 * bl]), capF(fet, add(Pw, [0, 0.045, -0.005]), 0.024 * bl, 0.026 * bl));
        for (const t of [1, -1]) {
          const hf = ellF(add(Pw, [t * 0.018 * bl, 0.025, 0.012]), [0.02 * bl, 0.028, 0.042 * bl], [0.25, 0, 0]);
          nails.push((x, y, z) => Math.max(hf(x, y, z), -y));
        }
      } else {
        // bird: the scaled tarsus, three toes forward and the hallux back, curved talons
        const ank = add(Pw, [0, 0.035, -0.035]);
        fs.push(capF(Hk, ank, 0.022 * bl, 0.019 * bl), ellF(ank, [0.03 * bl, 0.024, 0.032 * bl]));
        for (const [ox, len, back] of [[-0.03, 0.085, 0], [0, 0.1, 0], [0.03, 0.085, 0], [0.004, 0.055, 1]] as [number, number, number][]) {
          const d = back ? -1 : 1;
          const a = add(ank, [ox * 0.3, -0.015, 0]), m = add(ank, [ox * 0.8 * bl, -0.025, d * len * 0.55 * bl]), e = add(ank, [ox * 1.1 * bl, -0.025, d * len * bl]);
          fs.push(capF(a, m, 0.013 * bl, 0.011 * bl), capF(m, e, 0.011 * bl, 0.009 * bl), ellF(m, [0.012 * bl, 0.011, 0.012 * bl]));
          nails.push(capF(e, add(e, [0, -0.012, d * 0.016 * bl]), 0.008 * bl, 0.003), capF(add(e, [0, -0.012, d * 0.016 * bl]), add(e, [0, -0.026, d * 0.012 * bl]), 0.004, 0.0025));
        }
      }
      sh = Un(0.02, fs);
    }
    const nailU = nails.length ? Un(0, nails) : (() => 1) as F;
    const shG: F = (x, y, z) => Math.max(Math.min(sh(x, y, z), nailU(x, y, z)), -y);
    leg.push({ th, sh: shG, nail: nailU });
  }
  const arm: Body['arm'] = [];
  for (const s of [1, -1]) {
    const { S: Sa, E, Wr } = armJ(J, s);
    const up = Un(0.025, [ellF(add(Sa, [s * 0.014, 0.004, 0]), [0.062 * ba, 0.062, 0.066 * ba]), capF(Sa, E, 0.05 * ba, 0.037 * ba), ellF(add(L3(Sa, E, 0.46), [0, 0, 0.024 * ba]), [0.04 * ba, 0.1, 0.04 * ba]), ellF(add(L3(Sa, E, 0.4), [s * 0.004, 0, -0.024 * ba]), [0.044 * ba, 0.11, 0.044 * ba])]);
    const fo = Un(0.02, [ellF(add(E, [0, 0, -0.012]), [0.038 * ba, 0.038, 0.04 * ba]), capF(E, Wr, 0.041 * ba, 0.027 * ba), ellF(add(L3(E, Wr, 0.27), [s * 0.008, 0, 0.008]), [0.045 * ba, 0.085, 0.043 * ba])]);
    arm.push({ up, fo });
  }
  return { TF, PF, leg, arm };
}

// ====================================================================== coats (fur, wool, hide, feathers)
interface Coat {
  kind: 'fur' | 'wool' | 'hide' | 'feather';
  main: Ramp; dark: Ramp; pale: Ramp; limb: Ramp; tip: Ramp;
  grizzle?: Ramp; // the lit crest of a lock on the dark saddle (black-tipped fur)
  lock: [number, number];
  saddle: boolean;
  stripe?: boolean; // the side-striped jackal's pale flank line edged in black
  hand: Ramp; // bare palms and fingers
  nail: Ramp;
}
type Zone = 'main' | 'dark' | 'pale' | 'limb' | 'tip';
function coatC(C: Coat, p: V, n: V, zone: Zone, vs = VS): number {
  const R = zone === 'dark' ? C.dark : zone === 'pale' ? C.pale : zone === 'limb' ? C.limb : zone === 'tip' ? C.tip : C.main;
  const c = tone(R, n, 0.04);
  const [a, b] = faceUV(p[0], p[1], p[2], n);
  if (C.kind === 'fur') {
    const k = locks(a, b, vs, C.lock[0], C.lock[1]);
    if (k === 1) return shd(R, c);
    if (k === 2) return zone === 'dark' && C.grizzle ? tone(C.grizzle, n, 0.12) : lit(R, c);
    return c;
  }
  if (C.kind === 'wool') {
    // boucle curls: a staggered grid of round curls, a lit crown and a shadowed ring
    const A = a / vs, B = b / vs, row = Math.floor(B / 3);
    const fa = frac((A + (row & 1) * 1.5) / 3) * 3 - 1.5, fb = B - row * 3 - 1.5;
    const d = Math.hypot(fa, fb);
    return d < 0.6 ? lit(R, c) : d > 1.25 ? shd(R, c) : c;
  }
  if (C.kind === 'hide') {
    // folds across the form and pores between them
    const B = b / vs + Math.sin(a * 41) * 0.7, f = B - Math.floor(B / 7) * 7;
    if (f < 1) return shd(R, c);
    if (f < 2) return lit(R, c);
    const A = a / vs + (Math.floor(B / 7) & 1) * 3;
    return frac(A / 6) < 0.17 && f > 4 && f < 5 ? shd(R, c) : c;
  }
  const k = scallop(a, b, vs, 4, 4, zone === 'pale');
  if (k === 3) return R.dk === C.pale.dk ? C.dark.sh : shd(R, shd(R, c));
  return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
}

// ====================================================================== heads
interface EyeD { c: V; r: V; rot: V; iris: Iris; pupil: 'round' | 'bar' | 'big'; lid: number; lidW: number }
interface HeadD {
  f: F; jaw: F; jawPivot: V;
  paint: (q: V, nl: V, n: V, jaw: boolean, d: number) => number;
  eye: EyeD;
  brow: { a: V; b: V; r: number; col: (n: V) => number };
  box: [V, V]; top: number; mouth: V; hit: [V, number];
  teeth?: F; // upper teeth (local), painted ivory into the head
}
interface HeadOut { loc: (x: number, y: number, z: number) => V; wld: (q: V) => V; eyeC: V; browC: V; jawP: V; hd: Sc; L: (f: F) => F; box: Box; D: HeadD }
function buildHead(rb: KB, J: BJ, D: HeadD): HeadOut {
  const loc = toLocal(J.N, [J.pitch, 0, 0]), wld = toWorld(J.N, [J.pitch, 0, 0]);
  const L = (f: F): F => (x, y, z) => {
    const q = loc(x, y, z);
    return f(q[0], q[1], q[2]);
  };
  const o0 = loc(0, 0, 0);
  const ln = (n: V): V => sub(loc(n[0], n[1], n[2]), o0);
  const hd = rb.ph('head', 'torso', J.N);
  const jawP = wld(D.jawPivot);
  const jw = rb.ph('jaw', 'head', jawP);
  const [lo, hi] = D.box;
  const corners: V[] = [];
  for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) corners.push(wld([x, y, z]));
  const box = bbox(corners, 0.01);
  const eyeRot = (s: number): V => [D.eye.rot[0], s * D.eye.rot[1], s * D.eye.rot[2]];
  const sockets = [1, -1].map((s) => ellF(fx(D.eye.c, s), mul(D.eye.r, 1.12), eyeRot(s)));
  const rims = [1, -1].map((s) => ellF(fx(D.eye.c, s), add(mul(D.eye.r, 1.12), [D.eye.lidW, D.eye.lidW, D.eye.lidW]), eyeRot(s)));
  const HF = L(D.f), JF = L(D.jaw);
  const teeth = D.teeth, TT = teeth ? L(teeth) : null;
  rast(hd, box, (x, y, z) => {
    const d = smax(HF(x, y, z), -JF(x, y, z), 0.002);
    return TT ? Math.min(d, TT(x, y, z)) : d;
  }, (x, y, z, n, d) => {
    const q = loc(x, y, z);
    if (teeth && teeth(q[0], q[1], q[2]) < 0.0015) return n[1] > 0.3 ? IVORY : IVORY_SH;
    if (Math.min(rims[0](q[0], q[1], q[2]), rims[1](q[0], q[1], q[2])) < 0) return D.eye.lid;
    return D.paint(q, ln(n), n, false, d);
  }, flOf);
  for (const e of sockets) carve(hd, box, L(e));
  rast(jw, box, JF, (x, y, z, n, d) => D.paint(loc(x, y, z), ln(n), n, true, d), flOf);
  // modelled eyes: iris, pupil, a light catch
  let eyeC: V = [0, 0, 0];
  for (const s of [1, -1]) {
    const ec = fx(D.eye.c, s), rot = eyeRot(s);
    const eL = toLocal(ec, rot);
    const ew = wld(ec);
    if (s > 0) eyeC = ew;
    const ep = rb.ph(s > 0 ? 'eye_l' : 'eye_r', 'head', ew);
    const R = D.eye.r, I = D.eye.iris;
    rast(ep, boxAround(ew, 0.06), L(ellF(ec, R, rot)), (x, y, z) => {
      const q = loc(x, y, z);
      const l = eL(q[0], q[1], q[2]);
      if (l[2] < -R[2] * 0.2) return I.dk;
      const u = l[0] / R[0], v = l[1] / R[1];
      if (u * s > 0.12 && u * s < 0.62 && v > 0.18 && v < 0.75) return CATCH;
      const r = Math.hypot(u, v);
      if (D.eye.pupil === 'bar' ? Math.abs(v) < 0.2 && Math.abs(u) < 0.62 : r < (D.eye.pupil === 'big' ? 0.42 : 0.32)) return I.pupil;
      return r < 0.62 ? I.lt : r < 0.86 ? I.base : I.dk;
    }, flOf);
  }
  // brows: a ridge of fur or skin over each eye (the expression parts)
  let browC: V = [0, 0, 0];
  for (const s of [1, -1]) {
    const a = fx(D.brow.a, s), b = fx(D.brow.b, s);
    const bc = wld(L3(a, b, 0.5));
    if (s > 0) browC = bc;
    const bp = rb.ph(s > 0 ? 'brow_l' : 'brow_r', 'head', bc);
    const inner = capF(a, b, D.brow.r, D.brow.r * 0.9), outer = capF(add(a, [0, 0.004, 0.003]), add(b, [0, 0.004, 0.003]), D.brow.r + 0.006, D.brow.r * 0.9 + 0.006);
    rast(bp, boxAround(bc, 0.07), L(outer), (x, y, z, n) => {
      const q = loc(x, y, z);
      if (inner(q[0], q[1], q[2]) < 0.0005) return null;
      const ax = L3(a, b, clamp(dot(sub(q, a), sub(b, a)) / dot(sub(b, a), sub(b, a)), 0, 1));
      if (q[1] - ax[1] < 0.001) return null;
      return D.brow.col(n);
    }, flOf);
  }
  return { loc, wld, eyeC, browC, jawP, hd, L, box, D };
}

/** the lower jaw where it sits inside the upper head: gum and tongue only on its top (seen when it opens),
 *  a thin dark lip line on its sides, so a closed mouth reads closed */
const jawIn = (dh: number, d: number, nl: V, lip: number, deep = -0.004): number | null =>
  dh >= deep ? null : nl[1] > 0.55 ? (d > -0.006 ? GUM : TONGUE) : dh > deep - 0.004 ? lip : null;

/** fur painted on a head-local point (locks on the head grid) */
const furH = (R: Ramp, q: V, nl: V, n: V, w = 3, h = 5, bias = 0.04) => {
  const c = tone(R, n, bias);
  const [a, b] = uvOf(q, nl);
  const k = locks(a, b, HVS, w, h);
  return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
};

// ---------------------------------------------------------------- the canid head (jackals, wolf)
interface CanidCoat { main: Ramp; dark: Ramp; pale: Ramp; ear: Ramp; earIn: Ramp; band?: [Ramp, Ramp] }
interface CanidO { len: number; wid: number; ear: number; earW: number; ruff: number; coat: CanidCoat; iris: Iris }
function canidHead(o: CanidO): HeadD {
  const w = o.wid, l = o.len, ea = o.ear, C = o.coat;
  const zN = 0.064 + 0.2 * l; // the nose tip
  const cran: F = (x, y, z) => smax(ellF([0, 0.076, -0.012], [0.062 * w, 0.06, 0.085])(x, y, z), y - 0.128, 0.03);
  const parts: F[] = [cran, ellF([0, 0.05, -0.068], [0.05 * w, 0.05, 0.045]), ellF([0, 0.02, -0.03], [0.046 * w, 0.042, 0.05])];
  const ruffs: F[] = [];
  for (const s of [1, -1]) {
    parts.push(capF([s * 0.047 * w, 0.042, 0.062], [s * 0.06 * w, 0.05, -0.014], 0.018, 0.024)); // zygomatic arch
    parts.push(capF([s * 0.053 * w, 0.099, 0.04], [s * 0.016, 0.097, 0.086], 0.013, 0.011)); // brow shelf
    const rf = ellF([s * 0.056 * w, 0.028, -0.014], [0.03 * o.ruff, 0.046 * o.ruff, 0.052 * o.ruff], [0, s * 0.3, s * 0.2]); // cheek ruff
    parts.push(rf);
    ruffs.push(rf);
  }
  const snout = loft([[0, 0.071, 0.05], [0, 0.065, 0.064 + 0.07 * l], [0, 0.058, 0.064 + 0.13 * l], [0, 0.051, 0.064 + 0.175 * l], [0, 0.048, zN - 0.004]], (t) => lerp(0.041 * w, 0.0165, Math.pow(t, 0.8)), (t) => lerp(0.042, 0.021, t), { n: 2.4, wedge: 0.22 });
  const flews = [1, -1].map((s) => loft([[s * 0.031 * w, 0.034, 0.07], [s * 0.025, 0.028, 0.064 + 0.1 * l], [s * 0.017, 0.026, 0.064 + 0.18 * l]], () => 0.011, (t) => lerp(0.022, 0.014, t), { n: 2.2, N: 20 }).f);
  const nose = ellF([0, 0.048, zN - 0.007], [0.0175, 0.0145, 0.0165]);
  const skull = Un(0.03, parts);
  const muzzle = Un(0.016, [snout.f, ...flews, nose]);
  const headF: F = (x, y, z) => smin(skull(x, y, z), muzzle(x, y, z), 0.035);
  // tall cupped ears, turned a little out
  const ears = [1, -1].map((s) => {
    const B: V = [s * 0.036 * w, 0.106, -0.03];
    const pts: V[] = [B, add(B, [s * 0.01, 0.055 * ea, -0.012]), add(B, [s * 0.022, 0.11 * ea, -0.024]), add(B, [s * 0.03, 0.158 * ea, -0.032])];
    const yaw = 0.35, ref: V = [Math.cos(yaw), 0, -s * Math.sin(yaw)], fwd: V = [s * Math.sin(yaw), 0, Math.cos(yaw)];
    const ear = loft(pts, (t) => lerp(0.043 * o.earW, 0.004, Math.pow(t, 0.8)), (t) => lerp(0.022, 0.009, t), { ref, n: 2.2, N: 24 });
    const off = [0.018, 0.015, 0.011, 0.008];
    const cup = loft(pts.map((p, i) => add(p, mul(fwd, off[i]))), (t) => lerp(0.03 * o.earW, 0.001, Math.pow(Math.min(t, 0.9), 0.8)), (t) => lerp(0.012, 0.005, t), { ref, n: 2.2, N: 24 });
    return { ear, cup };
  });
  const earF: F = (x, y, z) => Math.min(smax(ears[0].ear.f(x, y, z), -ears[0].cup.f(x, y, z), 0.003), smax(ears[1].ear.f(x, y, z), -ears[1].cup.f(x, y, z), 0.003));
  const f: F = (x, y, z) => smin(headF(x, y, z), earF(x, y, z), 0.01);
  // the canine lower jaw on its hinge
  const jawL = loft([[0, 0.012, 0.0], [0, -0.003, 0.064 + 0.06 * l], [0, -0.003, 0.064 + 0.13 * l], [0, 0.007, 0.064 + 0.172 * l]], (t) => lerp(0.046 * w, 0.0145, t), (t) => lerp(0.026, 0.0115, t), { n: 2.3, wedge: -0.12, N: 24 });
  const jaw = Un(0.018, [jawL.f, ...[1, -1].map((s) => ellF([s * 0.044 * w, 0.024, 0.012], [0.022, 0.034, 0.04]))]);
  const teethL: F[] = [];
  for (const s of [1, -1]) {
    teethL.push(capF([s * 0.019, 0.03, 0.064 + 0.152 * l], [s * 0.018, 0.009, 0.064 + 0.158 * l], 0.0062, 0.0022)); // upper canine
    teethL.push(capF([s * 0.024, 0.03, 0.064 + 0.08 * l], [s * 0.022, 0.016, 0.064 + 0.1 * l], 0.0055, 0.002)); // carnassial
  }
  const teeth = Un(0, teethL);
  const EYE: V = [0.037 * w, 0.08, 0.09];
  const kohl = capF([0.024 * w, 0.072, 0.105], [0.012, 0.062, 0.13], 0.0042, 0.003); // the tear line down toward the muzzle
  const kohlB = capF([0.052 * w, 0.082, 0.078], [0.068 * w, 0.088, 0.045], 0.0045, 0.003); // the sweep back to the temple
  const paint = (q: V, nl: V, n: V, isJaw: boolean, d: number): number => {
    const ax = Math.abs(q[0]);
    const Q: V = [ax, q[1], q[2]];
    if (!isJaw) {
      if (nose(q[0], q[1], q[2]) < 0.0035) {
        if (Math.abs(ax - 0.008) < 0.004 && q[2] > zN - 0.012 && q[1] < 0.05) return 0x050404; // nostrils
        return nl[1] > 0.5 ? NOSE_HI : NOSE;
      }
      const dj = jaw(q[0], q[1], q[2]);
      if (dj < 0.006) return d > -0.012 && nl[1] > -0.6 ? NOSE : MOUTH; // black lip line, the palate
      if (kohl(Q[0], Q[1], Q[2]) < 0 || kohlB(Q[0], Q[1], Q[2]) < 0) return NOSE;
      // ears: the back in the ear colour with dark tips and rims, the cup full of pale fur
      const ei = q[0] > 0 ? 0 : 1;
      const E = ears[ei];
      if (E.ear.f(q[0], q[1], q[2]) < 0.004 && q[1] > 0.1) {
        const [t, u] = E.ear.at(q[0], q[1], q[2]);
        const wdt = lerp(0.043 * o.earW, 0.004, Math.pow(t, 0.8));
        const dc = E.cup.f(q[0], q[1], q[2]);
        if (dc < 0.006 && t > 0.08) {
          const [ct, cu] = E.cup.at(q[0], q[1], q[2]);
          if (Math.abs(cu) < 0.006 && ct < 0.7) return shd(C.earIn, C.earIn.sh);
          const k = locks(cu + 0.02, ct * 0.16, HVS, 2, 4);
          return k === 1 ? C.earIn.sh : k === 2 ? C.earIn.hi : tone(C.earIn, n, 0.1);
        }
        if (t > 0.86 || Math.abs(u) > wdt * 0.82) return tone(C.dark, n, 0.05);
        return furH(C.ear, q, nl, n, 2, 4);
      }
      // a gold and lapis band round the crown (jackal warriors)
      if (C.band && q[1] > 0.106 && q[1] < 0.121 && q[2] < 0.07 && q[2] > -0.1) {
        const seg = Math.floor((Math.atan2(q[0], q[2] + 0.02) + 4) / 0.22);
        return q[1] > 0.118 || q[1] < 0.109 ? C.band[0].sh : seg % 3 === 0 ? tone(C.band[1], n, 0.1) : hammer(C.band[0], tone(C.band[0], n, 0.1), q[0], q[1], q[2], nl, 0.02);
      }
    } else {
      const dh = f(q[0], q[1], q[2]);
      const m = jawIn(dh, d, nl, NOSE);
      if (m !== null) return m;
      if (q[1] > 0.012 && Math.abs(ax - 0.018) < 0.006 && q[2] > 0.064 + 0.1 * l && dh < 0.006) return IVORY; // lower canines and teeth
      if (dh < 0.004 && nl[1] > -0.2) return NOSE; // lower lip line
    }
    // the face map: a pale mask under the eye line, down the cheeks, the flews, chin and throat
    const muzzleSide = q[2] > 0.06 && q[1] < 0.052 - 0.08 * Math.max(0, q[2] - 0.1) && ax > 0.006;
    const cheek = q[1] < 0.058 && q[2] > -0.02 && q[2] < 0.1 && nl[1] < 0.4;
    const ruff = Math.min(ruffs[0](q[0], q[1], q[2]), ruffs[1](q[0], q[1], q[2])) < 0.006;
    if (isJaw || muzzleSide || cheek || q[1] < 0.03) {
      // whisker pads: rows of dark follicles on the pale flews
      if (!isJaw && muzzleSide && q[2] > 0.1 && q[2] < zN - 0.02 && q[1] > 0.026 && q[1] < 0.046) {
        const r = Math.floor((q[1] - 0.026) / 0.0068);
        if (frac((q[2] + r * 0.006) / 0.018) < 0.3 && r < 3) return shd(C.pale, C.pale.sh);
      }
      return furH(C.pale, q, nl, n, 2, 4, 0.08);
    }
    if (ruff) return furH(q[1] < 0.03 ? C.pale : C.main, q, nl, n, 2, 6, 0.06);
    // the top of the snout: a grizzled dark stripe down the bridge
    if (q[2] > 0.07 && ax < 0.009 + 0.004 * (1 - clamp((q[2] - 0.07) / 0.15, 0, 1))) return furH(C.dark, q, nl, n, 2, 4);
    // pale spots over the eyes
    if (Math.hypot(ax - EYE[0] * 0.92, q[1] - 0.1, q[2] - 0.078) < 0.012) return furH(C.pale, q, nl, n, 2, 3);
    return furH(C.main, q, nl, n, 3, 5);
  };
  return {
    f, jaw, jawPivot: [0, 0.034, -0.006], paint, teeth,
    eye: { c: EYE, r: [0.0178, 0.0118, 0.012], rot: [-0.04, 0.42, -0.16], iris: o.iris, pupil: 'round', lid: NOSE, lidW: 0.0042 },
    brow: { a: [0.054 * w, 0.1, 0.046], b: [0.018, 0.097, 0.088], r: 0.008, col: (n) => tone(C.main, n, 0.1) },
    box: [[-0.16, -0.08, -0.16], [0.16, 0.12 + 0.17 * ea, zN + 0.03]], top: 0.13, mouth: [0, 0.02, zN - 0.02], hit: [[0, 0.07, 0.03], 0.13],
  };
}

// ---------------------------------------------------------------- the hamadryas baboon
function baboonHead(): HeadD {
  const cran: F = (x, y, z) => smax(ellF([0, 0.08, -0.035], [0.062, 0.06, 0.072])(x, y, z), y - 0.134, 0.03);
  const parts: F[] = [cran, ellF([0, 0.04, -0.06], [0.05, 0.05, 0.05]), capF([-0.04, 0.098, 0.055], [0.04, 0.098, 0.055], 0.016, 0.016)];
  for (const s of [1, -1]) {
    parts.push(capF([s * 0.045, 0.05, 0.05], [s * 0.058, 0.06, -0.02], 0.02, 0.024)); // cheekbone
    parts.push(ellF([s * 0.072, 0.05, -0.035], [0.04, 0.072, 0.07], [0, s * 0.4, s * 0.25])); // the flared cheek mane
  }
  parts.push(ellF([0, 0.118, -0.05], [0.07, 0.04, 0.07])); // crown hair
  const muz = loft([[0, 0.078, 0.045], [0, 0.066, 0.11], [0, 0.054, 0.165], [0, 0.047, 0.212]], (t) => lerp(0.038, 0.022, Math.pow(t, 0.9)), (t) => lerp(0.042, 0.027, t), { n: 2.6, wedge: 0.18, N: 24 });
  const ridges = [1, -1].map((s) => capF([s * 0.03, 0.068, 0.08], [s * 0.025, 0.056, 0.19], 0.011, 0.008));
  const pad = ellF([0, 0.047, 0.214], [0.024, 0.024, 0.012]);
  const f = Un(0.02, [Un(0.03, parts), muz.f, ...ridges, pad]);
  const jawL = loft([[0, 0.016, 0.02], [0, 0.0, 0.11], [0, 0.008, 0.2]], (t) => lerp(0.044, 0.025, t), (t) => lerp(0.026, 0.017, t), { n: 2.3, N: 20 });
  const jaw = Un(0.016, [jawL.f, ...[1, -1].map((s) => ellF([s * 0.042, 0.03, 0.02], [0.02, 0.032, 0.04]))]);
  const teeth = Un(0, [1, -1].map((s) => capF([s * 0.019, 0.03, 0.175], [s * 0.018, 0.0, 0.182], 0.0072, 0.0022)));
  const paint = (q: V, nl: V, n: V, isJaw: boolean, d: number): number => {
    const ax = Math.abs(q[0]);
    if (!isJaw) {
      if (jaw(q[0], q[1], q[2]) < 0.006) return d > -0.01 && nl[1] > -0.6 ? FACE.dk : MOUTH;
      if (pad(q[0], q[1], q[2]) < 0.003) return Math.abs(ax - 0.011) < 0.005 && q[1] > 0.04 && q[1] < 0.054 ? 0x1a0a08 : tone(FACE, n, 0.1); // terminal nostrils
    } else {
      const dh = f(q[0], q[1], q[2]);
      const m = jawIn(dh, d, nl, FACE.dk);
      if (m !== null) return m;
      if (dh < 0.004 && nl[1] > -0.2) return FACE.dk;
    }
    // the bare pink face: the muzzle with its ridges and grooves, round the eyes, the brow
    const bare = q[2] > 0.035 && (q[1] < 0.1 + 0.02 * (q[2] - 0.035) / 0.1 || q[2] > 0.08) && ax < 0.05 - Math.max(0, 0.06 - q[2]) * 0.4;
    if (bare || isJaw) {
      const c = tone(FACE, n, 0.08);
      if (!isJaw && q[2] > 0.09 && q[2] < 0.2 && nl[1] > -0.2 && ax > 0.012 && frac(q[1] / 0.0095 + ax * 30) < 0.28) return shd(FACE, c); // the muzzle grooves
      if (!isJaw && q[1] > 0.09 && q[2] > 0.04 && frac(q[1] / 0.008) < 0.3) return shd(FACE, c); // brow wrinkles
      return c;
    }
    // silver hair flowing back off the face and down the cheeks
    return furH(MANE, q, nl, n, 3, 7, 0.06);
  };
  return {
    f, jaw, jawPivot: [0, 0.042, -0.01], paint, teeth,
    eye: { c: [0.024, 0.082, 0.072], r: [0.0128, 0.0095, 0.011], rot: [0.05, 0.18, -0.06], iris: BROWNEYE, pupil: 'round', lid: FACE.dk, lidW: 0.004 },
    brow: { a: [0.046, 0.1, 0.06], b: [0.008, 0.1, 0.07], r: 0.011, col: (n) => tone(FACE, n, 0.06) },
    box: [[-0.16, -0.07, -0.16], [0.16, 0.18, 0.26]], top: 0.16, mouth: [0, 0.02, 0.2], hit: [[0, 0.07, 0.03], 0.13],
  };
}

// ---------------------------------------------------------------- the ram
function ramHead(alpha: boolean): HeadD {
  const parts: F[] = [ellF([0, 0.082, -0.025], [0.058, 0.062, 0.075]), ellF([0, 0.04, -0.05], [0.046, 0.05, 0.05])];
  const face = loft([[0, 0.098, 0.02], [0, 0.092, 0.09], [0, 0.074, 0.16], [0, 0.052, 0.205]], (t) => lerp(0.046, 0.022, t), (t) => lerp(0.05, 0.03, t), { n: 2.3, wedge: 0.16, N: 24 });
  const roman = ellF([0, 0.088, 0.115], [0.028, 0.022, 0.06]);
  const muzzle = ellF([0, 0.046, 0.205], [0.025, 0.026, 0.022]);
  const earF = [1, -1].map((s) => ellF([s * 0.08, 0.048, 0.005], [0.04, 0.011, 0.018], [0, 0, s * -0.3]));
  // spiral horns: from the poll back and down round the ear, the tip forward under the eye
  const horns = [1, -1].map((s) => {
    const pts: V[] = [];
    const c: V = [s * 0.07, 0.07, -0.035];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, a = 1.75 + t * Math.PI * 2.05, r = lerp(0.075, 0.032, t);
      pts.push([c[0] + s * lerp(-0.02, 0.05, t), c[1] + Math.sin(a) * r, c[2] + Math.cos(a) * r * 1.05]);
    }
    return loft(pts, (t) => lerp(0.03, 0.009, t), (t) => lerp(0.026, 0.008, t), { ref: [s, 0, 0], n: 2.6, N: 48 });
  });
  const hornF: F = (x, y, z) => Math.min(horns[0].f(x, y, z), horns[1].f(x, y, z));
  const f: F = (x, y, z) => Math.min(Un(0.025, [...parts, face.f, roman, muzzle, ...earF])(x, y, z), hornF(x, y, z));
  const jaw = Un(0.016, [loft([[0, 0.022, 0.02], [0, 0.016, 0.12], [0, 0.024, 0.2]], (t) => lerp(0.04, 0.016, t), (t) => lerp(0.026, 0.014, t), { n: 2.3, N: 20 }).f, ...[1, -1].map((s) => ellF([s * 0.04, 0.03, 0.01], [0.018, 0.03, 0.04]))]);
  const H = alpha ? GOLD : HORN;
  const paint = (q: V, nl: V, n: V, isJaw: boolean, d: number): number => {
    const ax = Math.abs(q[0]);
    if (!isJaw) {
      const hi = q[0] > 0 ? 0 : 1;
      if (horns[hi].f(q[0], q[1], q[2]) < 0.003) {
        const [t, u, v] = horns[hi].at(q[0], q[1], q[2]);
        const c = alpha ? tone(GOLD, n, 0.12) : tone(HORN, n, 0.06);
        const ring = frac(t * 30 + Math.abs(u) * 6);
        if (ring < 0.16) return shd(H, shd(H, c)); // the growth rings
        if (ring < 0.3) return lit(H, c);
        return v > 0 && t < 0.8 ? shd(H, c) : c;
      }
      if (jaw(q[0], q[1], q[2]) < 0.006) return d > -0.01 && nl[1] > -0.6 ? HOOF.base : MOUTH;
      if (muzzle(q[0], q[1], q[2]) < 0.004 && q[2] > 0.2) {
        if (q[1] > 0.04 && q[1] < 0.06 && Math.abs(ax - 0.012 - (q[1] - 0.04) * 0.4) < 0.0035) return 0x2a1c16; // slit nostrils
        if (ax < 0.003 && q[1] < 0.045) return HAIR.dk; // the split lip
        return tone(HPINK, n, 0.04);
      }
      if (earF[hi](q[0], q[1], q[2]) < 0.004) return nl[1] < -0.2 ? tone(HPINK, n, 0) : furH(HAIR, q, nl, n, 2, 3);
      // the wool poll and the short-haired face
      if (q[1] > 0.112 - (q[2] > 0 ? 0 : 0.03) && q[2] < 0.06) {
        const [a, b] = uvOf(q, nl);
        const A = a / HVS, B = b / HVS, row = Math.floor(B / 3);
        const fa = frac((A + (row & 1) * 1.5) / 3) * 3 - 1.5, fb = B - row * 3 - 1.5;
        const dd = Math.hypot(fa, fb), c = tone(WOOL, n, 0.06);
        return dd < 0.6 ? lit(WOOL, c) : dd > 1.25 ? shd(WOOL, c) : c;
      }
    } else {
      const dh = f(q[0], q[1], q[2]);
      const m = jawIn(dh, d, nl, HOOF.base);
      if (m !== null) return m;
      if (dh < 0.004 && nl[1] > -0.2) return HOOF.base;
    }
    return furH(HAIR, q, nl, n, 2, 4, 0.06);
  };
  return {
    f, jaw, jawPivot: [0, 0.04, -0.01], paint,
    eye: { c: [0.044, 0.09, 0.055], r: [0.016, 0.012, 0.012], rot: [0.0, 0.85, -0.1], iris: GOLDEYE, pupil: 'bar', lid: HAIR.dk, lidW: 0.0035 },
    brow: { a: [0.052, 0.104, 0.045], b: [0.026, 0.106, 0.07], r: 0.008, col: (n) => tone(HAIR, n, 0.1) },
    box: [[-0.2, -0.06, -0.18], [0.2, 0.18, 0.25]], top: 0.15, mouth: [0, 0.03, 0.2], hit: [[0, 0.07, 0.03], 0.14],
  };
}

// ---------------------------------------------------------------- the hippo (a big head on a big body)
function hippoHead(): HeadD {
  const parts: F[] = [ellF([0, 0.11, -0.05], [0.12, 0.1, 0.11]), capF([0, 0.14, 0.0], [0, 0.12, 0.2], 0.075, 0.07), ellF([0, 0.08, 0.17], [0.15, 0.085, 0.13])];
  const knobs: F[] = [];
  for (const s of [1, -1]) {
    parts.push(ellF([s * 0.09, 0.05, 0.22], [0.085, 0.072, 0.1])); // lip pad
    const nk = ellF([s * 0.046, 0.15, 0.27], [0.036, 0.025, 0.03]); // nostril knob
    const ek = ellF([s * 0.075, 0.2, 0.04], [0.042, 0.036, 0.042]); // eye knob
    parts.push(nk, ek, ellF([s * 0.085, 0.235, -0.07], [0.022, 0.03, 0.016], [0.3, 0, s * -0.4])); // ear
    knobs.push(nk);
  }
  const f = Un(0.04, parts);
  const jaw = Un(0.03, [ellF([0, 0.005, 0.13], [0.15, 0.06, 0.16]), ...[1, -1].map((s) => ellF([s * 0.085, -0.002, 0.22], [0.075, 0.055, 0.075]))]);
  const tusks = [1, -1].map((s) => loft([[s * 0.088, 0.02, 0.24], [s * 0.084, 0.06, 0.27], [s * 0.07, 0.092, 0.272]], (t) => lerp(0.017, 0.005, t), (t) => lerp(0.017, 0.005, t), { n: 2, N: 16 }).f);
  const tuskF: F = (x, y, z) => Math.min(tusks[0](x, y, z), tusks[1](x, y, z));
  const jawT: F = (x, y, z) => Math.min(jaw(x, y, z), tuskF(x, y, z));
  const paint = (q: V, nl: V, n: V, isJaw: boolean, d: number): number => {
    const ax = Math.abs(q[0]);
    if (isJaw) {
      if (tuskF(q[0], q[1], q[2]) < 0.003) return q[1] > 0.08 ? IVORY : tone({ ...HORN, base: IVORY_SH }, n, 0.1);
      const dh = f(q[0], q[1], q[2]);
      const m = jawIn(dh, d, nl, HPINK.sh, -0.006);
      if (m !== null) return m;
      if (dh < 0.006 && nl[1] > -0.2) return HPINK.sh;
    } else {
      if (jaw(q[0], q[1], q[2]) < 0.008) return d > -0.012 && nl[1] > -0.6 ? HPINK.sh : MOUTH;
      if (Math.min(knobs[0](q[0], q[1], q[2]), knobs[1](q[0], q[1], q[2])) < 0.004 && nl[1] > 0.4 && Math.abs(ax - 0.046) < 0.012 && Math.abs(q[2] - 0.275) < 0.008) return 0x1a1012; // nostrils
    }
    // pink round the mouth, the eyes and in the folds; grey-mauve hide with folds and pores
    const pinkZ = (q[1] < 0.06 && q[2] > 0.12) || isJaw ? 1 - sstep(0.02, 0.07, q[1]) : 0;
    const R = pinkZ > 0.5 || (q[2] < 0.04 && q[1] < 0.03) ? HPINK : HIPPO;
    const c = tone(R, n, 0.05);
    const [a, b] = uvOf(q, nl);
    const B = b / HVS + Math.sin(a * 60) * 0.8, fl = B - Math.floor(B / 5) * 5;
    if (fl < 1) return shd(R, c);
    if (fl < 2) return lit(R, c);
    // whisker bristles on the lip pads
    if (q[2] > 0.17 && q[1] < 0.1 && frac(a / (3 * HVS)) < 0.34 && fl > 3) return shd(R, c);
    return c;
  };
  return {
    f, jaw: jawT, jawPivot: [0, 0.07, -0.04], paint,
    eye: { c: [0.078, 0.205, 0.06], r: [0.017, 0.013, 0.013], rot: [-0.3, 0.55, -0.2], iris: BROWNEYE, pupil: 'round', lid: HPINK.base, lidW: 0.005 },
    brow: { a: [0.1, 0.225, 0.04], b: [0.06, 0.228, 0.07], r: 0.01, col: (n) => tone(HIPPO, n, 0.08) },
    box: [[-0.24, -0.08, -0.2], [0.24, 0.28, 0.33]], top: 0.27, mouth: [0, 0.04, 0.28], hit: [[0, 0.1, 0.08], 0.22],
  };
}

// ---------------------------------------------------------------- the falcon
function falconHead(alpha: boolean): HeadD {
  const cran = ellF([0, 0.086, -0.005], [0.066, 0.068, 0.078]);
  const nape = ellF([0, 0.045, -0.045], [0.055, 0.06, 0.06]);
  const cheeks = [1, -1].map((s) => ellF([s * 0.045, 0.06, 0.035], [0.03, 0.04, 0.04]));
  const cere = ellF([0, 0.082, 0.078], [0.022, 0.019, 0.016]);
  const beak = loft([[0, 0.083, 0.075], [0, 0.08, 0.1], [0, 0.068, 0.122], [0, 0.048, 0.132], [0, 0.03, 0.124]], (t) => lerp(0.02, 0.003, Math.pow(t, 0.9)), (t) => lerp(0.022, 0.005, t), { n: 2.2, wedge: 0.4, N: 28 });
  const head = Un(0.02, [cran, nape, ...cheeks]);
  const f: F = (x, y, z) => Math.min(smin(head(x, y, z), cere(x, y, z), 0.008), beak.f(x, y, z));
  const jawL = loft([[0, 0.062, 0.06], [0, 0.058, 0.09], [0, 0.053, 0.113]], (t) => lerp(0.017, 0.004, t), (t) => lerp(0.008, 0.004, t), { n: 2.2, N: 16 });
  const jaw = Un(0.006, [jawL.f, ellF([0, 0.058, 0.055], [0.022, 0.012, 0.018])]);
  const EYE: V = [0.042, 0.087, 0.048];
  const paint = (q: V, nl: V, n: V, isJaw: boolean, d: number): number => {
    const ax = Math.abs(q[0]);
    if (isJaw) {
      const dh = f(q[0], q[1], q[2]);
      const m = jawIn(dh, d, nl, BEAK.dk, -0.003);
      if (m !== null) return m;
      return q[2] > 0.1 ? tone(BEAK, n, -0.1) : tone(YEL, n, 0);
    }
    if (jaw(q[0], q[1], q[2]) < 0.005 && q[2] > 0.06) return d > -0.006 ? BEAK.dk : MOUTH;
    if (beak.f(q[0], q[1], q[2]) < 0.002 && q[2] > 0.084) {
      const [t] = beak.at(q[0], q[1], q[2]);
      if (t > 0.72) return tone(BLACK, n, 0.1); // the dark hooked tip
      if (q[1] < 0.07 && q[2] > 0.1 && q[2] < 0.115 && nl[1] < 0.1) return BEAK.dk; // the tomial tooth notch
      return tone(BEAK, n, 0.04);
    }
    if (cere(q[0], q[1], q[2]) < 0.003) return Math.abs(ax - 0.008) < 0.004 && Math.abs(q[1] - 0.085) < 0.004 ? 0x1a1206 : tone(YEL, n, 0.06); // nostril in the cere
    // the dark malar stripe (the eye of Horus), the slate cap, pale cheeks and throat
    const malar = ax > 0.03 && q[1] < 0.088 && q[1] > 0.03 && q[2] > 0.02 && q[2] < 0.062 - (0.088 - q[1]) * 0.2;
    const cap = q[1] > 0.1 || q[2] < -0.03;
    const R = malar ? SLATE : cap ? SLATE : BARRED;
    const c = tone(malar ? { ...SLATE, base: SLATE.sh, lt: SLATE.base } : R, n, 0.05);
    const [a, b] = uvOf(q, nl);
    const k = scallop(a, b, HVS, 3, 3, false);
    if (k === 1) return shd(R, c);
    if (!cap && !malar && q[1] < 0.05 && frac(b / (4 * HVS)) < 0.22) return shd(R, c); // fine throat streaks
    if (alpha && cap && q[1] > 0.13 && q[2] > -0.01) return hammer(GOLD, tone(GOLD, n, 0.1), q[0], q[1], q[2], nl, 0.02);
    return k === 2 ? lit(R, c) : c;
  };
  return {
    f, jaw, jawPivot: [0, 0.066, 0.05], paint,
    eye: { c: EYE, r: [0.02, 0.02, 0.014], rot: [0, 0.62, -0.04], iris: DARKEYE, pupil: 'big', lid: YEL.base, lidW: 0.0062 },
    brow: { a: [0.05, 0.106, 0.04], b: [0.024, 0.104, 0.062], r: 0.008, col: (n) => tone(SLATE, n, 0.1) },
    box: [[-0.13, -0.04, -0.14], [0.13, 0.18, 0.17]], top: 0.155, mouth: [0, 0.06, 0.11], hit: [[0, 0.08, 0.02], 0.12],
  };
}

// ====================================================================== the army kit
interface KitO {
  metal: Ramp; band: [Ramp, Ramp]; seed: number;
  cuirass: 'scale' | 'linen' | 'leather' | 'plate' | 'harness' | 'none';
  kiltLen: number; flare: number; apron: 'linen' | 'leather';
  collar: boolean; bracers: boolean; greaves: boolean; wraps: boolean;
  strap?: 1 | -1; // a baldric over the left (1) or right (-1) shoulder
}
interface Ctx {
  rb: KB; J: BJ; B: Body; C: Coat; o: BO; K: KitO; H: HeadOut;
  tor: Sc; pel: Sc; coat: Sc; arms: { up: Sc; fo: Sc }[]; legs: { th: Sc; sh: Sc }[];
  grips: { g: V; a: V; b: V }[];
  alpha: boolean;
}
const leatherC = (R: Ramp, p: V, n: V) => {
  const c = tone(R, n, 0.04);
  const [a, b] = faceUV(p[0], p[1], p[2], n);
  const k = grain(a, b, VS, 6, 8);
  return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
};
const bronzeC = (R: Ramp, p: V, n: V, cell = 0.04) => hammer(R, tone(R, n, 0.1), p[0], p[1], p[2], n, cell);
/** pleated linen: pleats every three voxels round the form, a shadowed fold and a lit crest */
const pleatC = (p: V, n: V, zc: number) => {
  const c = tone(KILT, n, 0.02);
  const u = Math.atan2(p[0], p[2] - zc) * 0.16 / VS, f = frac(u / 3);
  return f < 0.3 ? shd(KILT, c) : f < 0.6 ? lit(KILT, c) : c;
};
/** woven bands of colour: a border of two colours with a zigzag between */
const bandC = (K: KitO, t: number, u: number, n: V) => {
  const z = frac(u / (4 * VS)), zz = Math.abs(z - 0.5) * 2;
  return t < 0.33 ? tone(K.band[0], n, 0.06) : t > 0.67 ? tone(K.band[1], n, 0.06) : zz > (t - 0.33) * 3 ? tone(K.band[0], n, 0.06) : tone(KILT, n, 0.06);
};

function kiltF(J: BJ, o: BO, K: KitO): { f: F; y0: number; y1: number; zc: number } {
  const b = o.bulk * o.hip;
  const y0 = J.W[1] - 0.012, y1 = J.H[1] - K.kiltLen, zc = J.P[2] - 0.022;
  return {
    y0, y1, zc,
    f: (x, y, z) => {
      const t = clamp((y0 - y) / (y0 - y1), 0, 1);
      const rx = (0.172 + 0.075 * K.flare * t) * b, rz = (0.122 + 0.05 * K.flare * t) * b;
      const e = (Math.hypot(x / rx, (z - zc) / rz) - 1) * Math.min(rx, rz);
      return Math.max(e, y - y0, y1 - y);
    },
  };
}

function armyKit(X: Ctx) {
  const { J, B, K, tor, pel, coat } = X;
  const M = K.metal;
  const kl = kiltF(J, X.o, K);
  // ---- the shendyt: pleated linen wrapped round the hips, a woven hem band, the back half rigged as `coat`
  const hemC = (p: V, n: V): number | null => {
    const h = p[1] - kl.y1;
    if (h < 3 * VS) return bandC(K, h / (3 * VS), Math.atan2(p[0], p[2] - kl.zc) * 0.16, n);
    return null;
  };
  const kiltPaint = (x: number, y: number, z: number, n: V) => {
    const p: V = [x, y, z];
    return hemC(p, n) ?? pleatC(p, n, kl.zc);
  };
  const kbox: Box = [[-0.4, kl.y1 - 0.02, -0.35], [0.4, kl.y0 + 0.02, 0.35]];
  rast(pel, kbox, kl.f, kiltPaint, flOf, (_x, _y, z) => z >= kl.zc);
  rast(coat, kbox, kl.f, kiltPaint, flOf, (_x, _y, z) => z < kl.zc);
  // the starched apron: a triangular panel proud of the front, radiating pleats, a coloured border
  const frontAt = (x: number, y: number) => {
    for (let z = 0.4; z > kl.zc; z -= 0.004) if (kl.f(x, y, z) <= 0) return z;
    return kl.zc;
  };
  for (let y = kl.y1 + VS; y < kl.y0 - VS; y += VS * 0.5) {
    const t = (kl.y0 - y) / (kl.y0 - kl.y1);
    const hw = lerp(0.035, 0.12, t) * X.o.bulk;
    for (let x = -hw; x <= hw; x += VS * 0.5) {
      const zf = frontAt(x, y) + 0.012;
      const p: V = [x, y, zf];
      const n: V = [0, 0.1, 1];
      const edge = hw - Math.abs(x) < 1.6 * VS;
      let c: number;
      if (K.apron === 'leather') c = edge ? tone(M, n, 0.1) : frac((y - kl.y1) / (5 * VS)) < 0.2 ? shd(LEATH, LEATH.base) : leatherC(LEATH, p, n);
      else c = edge ? tone(K.band[t > 0.5 ? 1 : 0], n, 0.06) : frac(Math.atan2(x, kl.y0 + 0.05 - y) / 0.075) < 0.3 ? shd(KILT, KILT.lt) : tone(KILT, n, 0.06);
      pel.m.set(pel.i(x), pel.i(y), pel.i(zf), c, flOf(c) || undefined);
    }
  }
  // ---- the belt: tooled leather with bronze plaques, a buckle plate with an engraved ankh
  const beltF: F = (x, y, z) => Math.max(Math.min(B.TF(x, y, z), B.PF(x, y, z)) - 0.014, Math.abs(y - (J.W[1] - 0.01)) - 0.024);
  rast(pel, [[-0.35, J.W[1] - 0.05, -0.3], [0.35, J.W[1] + 0.03, 0.3]], beltF, (x, y, z, n) => {
    const u = Math.atan2(x, z - kl.zc) * 0.16;
    const fy = (y - (J.W[1] - 0.034)) / 0.048;
    if (Math.abs(x) < 0.04 && z > 0) {
      const gx = Math.abs(x) / VS, gy = fy * 3;
      const ankh = (gx < 0.7 && gy > 0.6 && gy < 2.0) || (gy > 1.7 && gy < 2.2 && gx < 1.6) || (gy > 2.2 && Math.hypot(gx, gy - 2.6) > 0.5 && Math.hypot(gx, gy - 2.6) < 1.1);
      return ankh ? M.dk : bronzeC(M, [x, y, z], n, 0.03);
    }
    if (fy < 0.15 || fy > 0.85) return tone(LEATH, n, -0.1);
    if (frac(u / (6 * VS)) < 0.34) return bronzeC(M, [x, y, z], n, 0.03);
    return frac((u + (fy > 0.5 ? 1 : 0) * 2 * VS) / (4 * VS)) < 0.25 ? shd(LEATH, LEATH.base) : tone(LEATH, n, 0.02);
  }, flOf);
  // ---- the cuirass
  const bk = X.o.bulk;
  const top = (x: number, z: number) => {
    const ax = Math.abs(x);
    if (Math.abs(ax - 0.105 * bk) < 0.04 * bk) return J.S[1] + 0.03; // over the shoulders
    return z > J.C[2] ? J.C[1] + 0.07 - Math.max(0, 0.06 - ax) * 0.5 : J.C[1] + 0.1;
  };
  if (K.cuirass !== 'none' && K.cuirass !== 'harness') {
    const th = K.cuirass === 'plate' ? 0.02 : 0.015;
    const lo = J.W[1] - 0.005;
    const on = (x: number, y: number, z: number) => y > lo && y < top(x, z) && Math.abs(x) < J.S[0] + 0.02;
    rast(tor, [[-0.4, lo, -0.35], [0.4, J.S[1] + 0.1, 0.35]], (x, y, z) => B.TF(x, y, z) - th, (x, y, z, n) => {
      const p: V = [x, y, z];
      const t = top(x, z);
      if (t - y < 1.5 * VS || y - lo < 1.5 * VS) return K.cuirass === 'linen' ? tone(K.band[0], n, 0.06) : tone(LEATH, n, -0.05); // bound edges
      const [a, b] = faceUV(x, y, z, n);
      const c = tone(M, n, 0.1);
      if (K.cuirass === 'scale') {
        // overlapping round-bottomed scales, each row hung half a scale over from the one above
        const yy = (t - y) / VS, row = Math.floor(yy / 4), j = Math.floor(yy - row * 4);
        const i = Math.floor(((a / VS) % 6 + 6 + (row & 1) * 3) % 6);
        if (j === 0) return shd(M, c); // the shadow of the row above
        if (i === 0 || (j === 3 && (i === 1 || i === 5))) return M.dk; // the rounded edges
        if (j === 1 && (i === 2 || i === 3)) return lit(M, c); // the raised midrib
        return c;
      }
      if (K.cuirass === 'plate') {
        // lamellar bands of bronze, laced at the top edge, a riveted rib every few hands
        const yy = (t - y) / VS, row = Math.floor(yy / 5), j = yy - row * 5;
        if (j < 1) return M.dk;
        if (j < 2) return frac(a / (5 * VS)) < 0.2 ? tone(RAW, n, 0.1) : lit(M, c);
        if (j > 4 && frac(a / (5 * VS)) < 0.2) return lit(M, M.hi);
        return bronzeC(M, p, n, 0.05);
      }
      if (K.cuirass === 'linen') {
        // layered linothorax: horizontal laminations, stitched quilting, a red and a blue band
        const L = (y - lo) / VS, row = Math.floor(L / 6), fl = L - row * 6;
        if (row % 3 === 1 && fl > 1 && fl < 5) return tone(K.band[row % 2], n, 0.06);
        const c = tone(KILT, n, 0.03);
        if (fl < 1) return shd(KILT, c);
        if (Math.abs(fl - 3) < 0.5 && frac(a / (3 * VS)) < 0.62) return shd(KILT, c);
        return c;
      }
      // leather: tooled grain, rows of bronze studs
      const L = (y - lo) / VS;
      if (frac(L / 7) < 0.15 && frac(a / (3 * VS)) < 0.34) return bronzeC(M, p, n, 0.03);
      return leatherC(LEATH, p, n);
    }, flOf, on);
  }
  // ---- a baldric across the chest
  if (K.strap) {
    const s = K.strap;
    const nP = nrm([s * 0.75, 1, 0]), c0: V = [0, J.C[1] + 0.02, 0];
    rast(tor, [[-0.4, J.W[1], -0.35], [0.4, J.S[1] + 0.1, 0.35]], (x, y, z) => Math.max(B.TF(x, y, z) - 0.02, Math.abs(dot(sub([x, y, z], c0), nP)) - 0.024), (x, y, z, n) => {
      const dd = dot(sub([x, y, z], c0), nP);
      if (Math.abs(dd) > 0.017) return tone(LEATH, n, -0.12);
      const along = dot([x, y, z], nrm(cross(nP, [0, 0, 1])));
      return Math.abs(dd) < 0.005 && frac(along / (4 * VS)) < 0.3 ? bronzeC(K.metal, [x, y, z], n) : leatherC(LEATH, [x, y, z], n);
    }, flOf);
  }
  // ---- the usekh collar: rows of beads round the neck
  if (K.collar) {
    const ring = (x: number, z: number) => Math.hypot(x, (z - J.NB[2] - 0.01) * 1.25);
    rast(tor, [[-0.3, J.C[1], -0.3], [0.3, J.NB[1] + 0.04, 0.3]], (x, y, z) => B.TF(x, y, z) - 0.016, (x, y, z, n) => {
      const r = ring(x, z);
      // a gold neck band, a row of lapis tube beads on gold spacers, a fringe of carnelian and turquoise drops, a gold rim
      const ang = Math.atan2(x, z - J.NB[2]), s = (ang * r) / VS;
      if (r < 0.098) return r > 0.093 ? GOLD.dk : hammer(GOLD, tone(GOLD, n, 0.14), x, y, z, n, 0.02);
      if (r < 0.13) return frac(s / 4) < 0.25 ? tone(GOLD, n, 0.1) : r > 0.125 ? LAPIS.dk : tone(LAPIS, n, 0.12);
      if (r < 0.158) {
        const k = Math.floor(s / 3), fr = s / 3 - k;
        const D = k & 1 ? TURQ : CARN;
        return fr < 0.2 || (r > 0.15 && (fr < 0.35 || fr > 0.85)) ? D.dk : tone(D, n, 0.12);
      }
      return tone(GOLD, n, 0.1);
    }, flOf, (x, y, z) => {
      const r = ring(x, z);
      return r > 0.07 && r < 0.166 && y > J.C[1] + 0.03 && (z > J.C[2] - 0.02 || r < 0.12);
    });
  }
  // ---- bracers and greaves, linen wraps on the metatarsi
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const { E, Wr } = armJ(J, s);
    const fA = axis(E, Wr), Lf = Math.hypot(...sub(Wr, E));
    if (K.bracers) rast(X.arms[i].fo, segBox(E, Wr, 0.09), (x, y, z) => B.arm[i].fo(x, y, z) - 0.012, (x, y, z, n) => {
      const t = fA([x, y, z]) / Lf;
      if (t < 0.47 || t > 0.9) return tone(K.metal, n, 0.1);
      const inner = n[0] * s < -0.3;
      if (inner && frac(fA([x, y, z]) / (3 * VS)) < 0.34) return tone(RAW, n, 0.1); // the lacing
      return leatherC(LEATH, [x, y, z], n);
    }, flOf, (x, y, z) => {
      const t = fA([x, y, z]) / Lf;
      return t > 0.44 && t < 0.93;
    });
    const Ks = fx(J.K, s), Hk = fx(J.Hk, s), Pw = fx(J.Pw, s);
    if (K.greaves) {
      const sA = axis(Ks, Hk), Ls = Math.hypot(...sub(Hk, Ks));
      rast(X.legs[i].sh, segBox(Ks, Hk, 0.09), (x, y, z) => B.leg[i].sh(x, y, z) - 0.012, (x, y, z, n) => {
        const t = sA([x, y, z]) / Ls;
        if (t < 0.2 || t > 0.85) return tone(K.metal, n, 0.14);
        return Math.abs(x - s * Ks[0]) < VS ? M.sh : bronzeC(M, [x, y, z], n, 0.035);
      }, flOf, (x, y, z) => {
        const t = sA([x, y, z]) / Ls;
        return t > 0.16 && t < 0.88 && z > lerp(Ks[2], Hk[2], t) - 0.01;
      });
    }
    if (K.wraps) {
      const top = add(Hk, [0, 0.02, 0]), bot = add(Pw, [0, 0.05, -0.03]);
      const mA = axis(top, bot), Lm = Math.hypot(...sub(bot, top));
      rast(X.legs[i].sh, segBox(top, bot, 0.06), (x, y, z) => B.leg[i].sh(x, y, z) - 0.008, (x, y, z, n) => {
        const t = mA([x, y, z]);
        const u = t / VS + Math.atan2(x - top[0], z - top[2]) * 0.8;
        const f = frac(u / 3);
        return f < 0.3 ? shd(KILT, KILT.base) : f > 0.8 ? tone(K.band[0], n, 0.06) : tone(KILT, n, 0.04);
      }, flOf, (x, y, z) => {
        const t = mA([x, y, z]) / Lm;
        return t > 0.08 && t < 0.72;
      });
    }
  }
}

// ====================================================================== weapons and shields
function frameAt(o: V, a: V, side: V) {
  const A = nrm(a);
  const U = nrm(cross(side, A));
  const X = nrm(cross(A, U));
  return { o, A, U, X, w: (s: number, u: number, x = 0): V => add(o, add(mul(A, s), add(mul(U, u), mul(X, x)))), l: (p: V): V => { const d = sub(p, o); return [dot(d, A), dot(d, U), dot(d, X)]; } };
}
/** a wrapped grip: leather bands across the shaft */
const gripC = (t: number, n: V, M: Ramp) => (frac(t / (2 * VS)) < 0.4 ? shd(LEATH, LEATH.base) : frac(t / (9 * VS)) < 0.11 ? tone(M, n, 0.1) : tone(LEATH, n, 0.06));

function khopesh(rb: KB, part: string, parent: string, G: { g: V; a: V }, M: Ramp, side: V) {
  const sc = rb.pm(part, parent, G.g);
  const fr = frameAt(G.g, G.a, side);
  const grip = capF(fr.w(-0.075, 0), fr.w(0.07, 0), 0.016, 0.014);
  const pommel = ellF(fr.w(-0.08, 0), [0.02, 0.02, 0.02]);
  const neck = capF(fr.w(0.07, 0), fr.w(0.21, 0.005), 0.012, 0.011);
  const guard = capF(fr.w(0.07, -0.022), fr.w(0.07, 0.022), 0.009, 0.009);
  const cl: V[] = [fr.w(0.2, 0.004), fr.w(0.3, 0.034), fr.w(0.4, 0.034), fr.w(0.465, -0.004), fr.w(0.47, -0.058), fr.w(0.44, -0.09)];
  const blade = loft(cl, () => 0.0062, (t) => lerp(0.016, 0.034, Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) * (1 - sstep(0.75, 1, t) * 0.75), { ref: fr.X, n: 2.2, N: 40 });
  const f = Un(0.006, [grip, pommel, neck, guard, blade.f]);
  rast(sc, bbox([fr.w(-0.12, 0), fr.w(0.5, 0.06), fr.w(0.45, -0.12)], 0.06), f, (x, y, z, n) => {
    const p: V = [x, y, z];
    const l = fr.l(p);
    if (grip(x, y, z) < 0.002 && l[0] > -0.068) return gripC(l[0], n, M);
    if (blade.f(x, y, z) < 0.003 && l[0] > 0.19) {
      const [t, , v] = blade.at(x, y, z);
      const H = lerp(0.016, 0.034, Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) * (1 - sstep(0.75, 1, t) * 0.75);
      if (v < -H * 0.6) return lit(M, M.hi); // the honed outer edge
      if (Math.abs(v + H * 0.1) < H * 0.12 && t > 0.1 && t < 0.8) return M.sh; // the fuller
      return bronzeC(M, p, n, 0.025);
    }
    return bronzeC(M, p, n, 0.03);
  }, flOf);
  return fr.w(0.44, -0.09);
}

function spear(rb: KB, G: { g: V; a: V }, M: Ramp, side: V, o: { fwd: number; back: number; pennant: Ramp }) {
  const sc = rb.pm('weapon', 'fore_r', G.g);
  const fr = frameAt(G.g, G.a, side);
  const shaft = capF(fr.w(-o.back, 0), fr.w(o.fwd, 0), 0.0145, 0.013);
  const sock = capF(fr.w(o.fwd - 0.02, 0), fr.w(o.fwd + 0.07, 0), 0.017, 0.012);
  const leaf = loft([fr.w(o.fwd + 0.05, 0), fr.w(o.fwd + 0.13, 0), fr.w(o.fwd + 0.25, 0), fr.w(o.fwd + 0.33, 0)], () => 0.0068, (t) => Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.034 + 0.003, { ref: fr.X, n: 2, N: 28 });
  const butt = capF(fr.w(-o.back - 0.07, 0), fr.w(-o.back + 0.02, 0), 0.006, 0.015);
  const f = Un(0.004, [shaft, sock, leaf.f, butt]);
  rast(sc, bbox([fr.w(-o.back - 0.1, 0), fr.w(o.fwd + 0.36, 0)], 0.06), f, (x, y, z, n) => {
    const p: V = [x, y, z];
    const l = fr.l(p);
    if (l[0] > o.fwd + 0.06 || l[0] < -o.back + 0.015 || l[0] > o.fwd - 0.02) {
      if (l[0] > o.fwd + 0.06 && Math.abs(l[1]) < 0.004) return M.lt; // the midrib
      return bronzeC(M, p, n, 0.025);
    }
    if (Math.abs(l[0]) < 0.07) return gripC(l[0], n, M);
    if (l[0] > o.fwd - 0.11) return frac(l[0] / (2 * VS)) < 0.5 ? tone(o.pennant, n, 0.08) : tone(KILT, n, 0.06); // the binding
    const c = tone(WOOD, n, 0.04);
    return frac(l[2] / (2 * VS) + l[0] * 3) < 0.25 ? shd(WOOD, c) : c;
  }, flOf);
  // the pennant: a swallow-tailed linen flag below the blade socket, chevrons painted on it
  const P0 = o.fwd - 0.1;
  for (let s = 0; s < 0.2; s += VS * 0.5)
    for (let d = 0.016; d < 0.13; d += VS * 0.5) {
      const tail = s > 0.13 && Math.abs(d - 0.07) < (s - 0.13) * 0.8;
      if (tail) continue;
      const p = fr.w(P0 - s, -d, Math.sin(s * 22) * 0.008);
      const ch = frac((d * 0.8 + s) / 0.05);
      const c = ch < 0.35 ? o.pennant.base : ch < 0.5 ? KILT.sh : KILT.lt;
      sc.m.set(sc.i(p[0]), sc.i(p[1]), sc.i(p[2]), c);
    }
}

/** a mace: a wooden haft and a bronze pear head with six flanges */
function mace(rb: KB, G: { g: V; a: V }, M: Ramp, side: V) {
  const sc = rb.pm('weapon', 'fore_r', G.g);
  const fr = frameAt(G.g, G.a, side);
  const haft = capF(fr.w(-0.1, 0), fr.w(0.42, 0), 0.02, 0.017);
  const head = ellF(fr.w(0.47, 0), [0.06, 0.06, 0.06]);
  const fl: F[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const d: V = add(mul(fr.U, Math.cos(a)), mul(fr.X, Math.sin(a)));
    fl.push(capF(add(fr.w(0.41, 0), mul(d, 0.04)), add(fr.w(0.5, 0), mul(d, 0.072)), 0.009, 0.008));
  }
  const f = Un(0.01, [haft, head, ...fl, ellF(fr.w(0.55, 0), [0.022, 0.022, 0.022])]);
  rast(sc, bbox([fr.w(-0.14, 0), fr.w(0.6, 0)], 0.12), f, (x, y, z, n) => {
    const p: V = [x, y, z];
    const l = fr.l(p);
    if (l[0] > 0.38) return Math.min(...fl.map((g) => g(x, y, z))) < 0.002 ? lit(M, tone(M, n, 0.14)) : bronzeC(M, p, n, 0.03);
    if (Math.abs(l[0]) < 0.08) return gripC(l[0], n, M);
    const c = tone(WOOD, n, 0.04);
    return frac(l[0] / (5 * VS)) < 0.12 ? tone(M, n, 0.1) : frac(l[2] / (2 * VS) + l[0] * 4) < 0.25 ? shd(WOOD, c) : c;
  }, flOf);
}

// painted emblems for the shields (rows top first)
const EMBLEM: Record<string, string[]> = {
  eye: ['...#####...', '..#.....#..', '.#..###..#.', '###.###.###', '.#..###..#.', '..#######..', '.....#.....', '....#.#....', '...#...##..'],
  ankh: ['..###..', '.#...#.', '.#...#.', '..###..', '#######', '...#...', '...#...', '...#...', '...#...'],
  sun: ['.#.....#.', '..#####..', '.#######.', '#########', '#########', '.#######.', '..#####..', '.#.....#.'],
};
/** a shield strapped to the outer side of the left forearm, its face looking +X */
function shield(X: Ctx, o: { kind: 'egypt' | 'round' | 'tower'; h: number; w: number; emblem: keyof typeof EMBLEM; field: Ramp; studs?: boolean }) {
  const { J, K } = X;
  const M = K.metal;
  const c0 = add(L3(J.E, J.Wr, 0.5), [0.072, 0.0, 0.0]);
  const sc = X.rb.pm('shield', 'fore_l', c0);
  const hh = o.h / 2, hw = o.w / 2;
  const shape = (y: number, z: number) => {
    // 2D distance in the shield plane (y up, z across)
    if (o.kind === 'round') return Math.hypot(y, z) - hw;
    const top = hh - hw;
    if (y > top) return Math.hypot(y - top, z) - hw;
    return Math.max(Math.abs(z) - hw * (o.kind === 'egypt' ? 1 - 0.1 * clamp((top - y) / o.h, 0, 1) : 1), -hh - y);
  };
  const f: F = (x, y, z) => {
    const ly = y - c0[1], lz = z - c0[2];
    const d2 = shape(ly, lz);
    const bul = 0.012 * (1 - clamp((ly * ly + lz * lz) / (hh * hh), 0, 1));
    const rim = d2 > -0.022 ? 0.006 : 0;
    return Math.max(d2, Math.abs(x - c0[0] - 0.008 - bul * 0.5) - 0.012 - bul * 0.5 - rim);
  };
  const em = EMBLEM[o.emblem], eh = em.length, ew = em[0].length, cell = 2 * VS;
  rast(sc, [[c0[0] - 0.05, c0[1] - hh - 0.03, c0[2] - hw - 0.03], [c0[0] + 0.07, c0[1] + hh + 0.03, c0[2] + hw + 0.03]], f, (x, y, z, n) => {
    const ly = y - c0[1], lz = z - c0[2];
    const d2 = shape(ly, lz);
    if (x < c0[0] - 0.002) return d2 > -0.022 ? tone(M, n, 0) : tone(WOOD, n, 0.0); // the back: a wooden frame
    if (d2 > -0.022) {
      // a rawhide or bronze rim, stitched or riveted
      const u = Math.atan2(ly, lz) * hw;
      if (o.studs || o.kind === 'tower') return frac(u / (4 * VS)) < 0.3 ? lit(M, M.hi) : bronzeC(M, [x, y, z], n, 0.03);
      return frac(u / (3 * VS)) < 0.34 ? tone(RAW, n, 0.2) : tone(RAW, n, -0.05);
    }
    if (d2 > -0.022 - 3 * VS) return bandC(K, (d2 + 0.022 + 3 * VS) / (3 * VS), Math.atan2(ly, lz) * hw, n); // the woven border
    // the emblem, painted large at the centre
    const ex = Math.floor(lz / cell + ew / 2), ey = Math.floor(eh / 2 - (ly - (o.kind === 'round' ? 0 : hh * 0.18)) / cell);
    if (ex >= 0 && ex < ew && ey >= 0 && ey < eh && em[ey][ex] === '#') return o.emblem === 'sun' ? tone(CARN, n, 0.1) : tone(BLACK, n, 0.06);
    if (o.studs && frac(ly / (8 * VS)) < 0.13 && frac(lz / (8 * VS)) < 0.13) return lit(M, M.lt);
    // the field: painted ochre with a red and white register below the emblem
    const reg = ly + hh * 0.42;
    if (o.kind !== 'round' && reg < 0 && reg > -6 * VS) return frac(lz / (3 * VS) + (reg < -3 * VS ? 0.5 : 0)) < 0.5 ? tone(K.band[0], n, 0.06) : tone(KILT, n, 0.06);
    const c = tone(o.field, n, 0.04);
    return frac((lz + ly * 0.5) / (5 * VS)) < 0.12 ? shd(o.field, c) : c; // the brushed paint
  }, flOf);
}

function bow(X: Ctx, G: { g: V }, gold: boolean) {
  const sc = X.rb.pm('bow', 'fore_l', G.g);
  const g = G.g;
  // limbs along rest Z, the string and the recurved tips on the +Y side
  const P = (z: number, y: number): V => [g[0] + 0.005, g[1] + y, g[2] + z];
  const pts: V[] = [P(-0.6, 0.07), P(-0.55, 0.1), P(-0.42, 0.098), P(-0.22, 0.045), P(0, 0.0), P(0.22, 0.045), P(0.42, 0.098), P(0.55, 0.1), P(0.6, 0.07)];
  const limb = loft(pts, (t) => lerp(0.012, 0.016, Math.sin(t * Math.PI)), (t) => lerp(0.009, 0.019, Math.sin(t * Math.PI)), { ref: [1, 0, 0], n: 2.2, N: 60 });
  const string = capF(P(-0.565, 0.103), P(0.565, 0.103), 0.0085, 0.0085);
  const f: F = (x, y, z) => Math.min(limb.f(x, y, z), string(x, y, z));
  rast(sc, bbox([P(-0.65, 0), P(0.65, 0.14)], 0.04), f, (x, y, z, n) => {
    if (string(x, y, z) < 0.001 && limb.f(x, y, z) > 0.002) return KILT.hi;
    const [t, , v] = limb.at(x, y, z);
    const T = Math.abs(t - 0.5);
    if (T > 0.44) return gold ? hammer(GOLD, tone(GOLD, n, 0.1), x, y, z, n, 0.02) : tone(HORN, n, 0.1); // the tips
    if (T < 0.05) return gripC(z, n, LEATH); // the bound grip
    if (frac(T / 0.06) < 0.14) return gold ? tone(GOLD, n, 0.12) : tone(CARN, n, 0.06); // painted bindings
    return v > 0 ? tone(BLACK, n, 0.1) : tone(RAW, n, 0.06); // the horn belly, the bark-wrapped back
  }, flOf);
}

function quiver(X: Ctx, o: { fletch: Ramp }) {
  const { J, tor, K } = X;
  const a: V = [0.1, J.W[1] - 0.02, J.C[2] - 0.16], b: V = [-0.1, J.S[1] + 0.07, J.C[2] - 0.17];
  const body = capF(a, b, 0.044, 0.05);
  const qA = axis(a, b), Lq = Math.hypot(...sub(b, a));
  rast(tor, segBox(a, b, 0.07), body, (x, y, z, n) => {
    const t = qA([x, y, z]) / Lq;
    if (t > 0.95 || t < 0.06) return bronzeC(K.metal, [x, y, z], n, 0.03);
    if (Math.abs(t - 0.3) < 0.04 || Math.abs(t - 0.7) < 0.04) return frac(Math.atan2(x - a[0], z - a[2]) / 0.5) < 0.5 ? tone(K.band[0], n, 0.06) : tone(K.band[1], n, 0.06);
    return leatherC(LEATH, [x, y, z], n);
  }, flOf);
  // arrows: shafts with red-and-white fletching standing out of the mouth
  const dir = nrm(sub(b, a));
  for (let i = 0; i < 5; i++) {
    const off: V = [Math.cos(i * 1.3) * 0.022, Math.sin(i * 1.3) * 0.012, Math.sin(i * 2.1) * 0.022];
    const s0 = add(add(b, off), mul(dir, -0.02)), s1 = add(s0, mul(dir, 0.13 + (i & 1) * 0.02));
    rast(tor, segBox(s0, s1, 0.04), capF(s0, s1, 0.0065, 0.0065), (_x, _y, _z, n) => tone(WOOD, n, 0.1), flOf);
    const fl = loft([add(s1, mul(dir, -0.07)), add(s1, mul(dir, -0.005))], () => 0.003, (t) => lerp(0.016, 0.008, t), { ref: [1, 0, 0], n: 2, N: 8 });
    rast(tor, segBox(s0, s1, 0.04), fl.f, (x, y, z, n) => (frac(qA([x, y, z]) / (2 * VS)) < 0.5 ? tone(o.fletch, n, 0.1) : tone(KILT, n, 0.1)), flOf);
  }
}

/** the tail on the pelvis */
function tailP(X: Ctx, o: { kind: 'brush' | 'tuft' | 'stub' | 'fan' | 'wool' }) {
  const { J, C } = X;
  const base: V = [0, J.P[1] + 0.02, J.P[2] - 0.12 * X.o.bulk];
  const sc = X.rb.pm('tail', 'pelvis', base);
  if (o.kind === 'fan') {
    // tail feathers: a fan of banded rectrices down and back
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.1;
      const tip = add(base, [Math.sin(a) * 0.22, -0.34, -0.1 - Math.cos(a) * 0.04]);
      const fe = loft([add(base, [i * 0.008, -0.02, 0]), L3(base, tip, 0.5), tip], (t) => lerp(0.014, 0.022, t), () => 0.006, { ref: [0, 0, 1], n: 2, N: 16 });
      rast(sc, segBox(base, tip, 0.06), fe.f, (x, y, z, n) => {
        const [t, u] = fe.at(x, y, z);
        if (Math.abs(u) < 0.003) return lit(SLATE, SLATE.base);
        if (t > 0.88) return CREAM.base;
        return frac(t * 6) < 0.3 ? SLATE.dk : tone(SLATE, n, 0.04);
      }, flOf);
    }
    return;
  }
  const pts: V[] = o.kind === 'brush' ? [base, add(base, [0, -0.08, -0.08]), add(base, [0, -0.22, -0.14]), add(base, [0, -0.38, -0.12]), add(base, [0, -0.5, -0.06])]
    : o.kind === 'tuft' ? [base, add(base, [0, -0.04, -0.1]), add(base, [0, -0.2, -0.2]), add(base, [0, -0.45, -0.18]), add(base, [0, -0.66, -0.08])]
      : [base, add(base, [0, -0.03, -0.06]), add(base, [0, -0.09, -0.08])];
  const W = o.kind === 'brush' ? (t: number) => 0.024 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.034 - t * 0.012
    : o.kind === 'tuft' ? (t: number) => (t > 0.8 ? 0.012 + (t - 0.8) * 0.12 * (1 - (t - 0.8) * 4) : 0.013 - t * 0.004)
      : (t: number) => (o.kind === 'wool' ? 0.04 : 0.03) * (1 - t * 0.5);
  const tl = loft(pts, W, W, { n: 2, N: 30 });
  rast(sc, bbox(pts, 0.1), tl.f, (x, y, z, n) => {
    const [t] = tl.at(x, y, z);
    const p: V = [x, y, z];
    if (C.kind === 'hide') return coatC(C, p, n, t > 0.7 ? 'dark' : 'main');
    return coatC(C, p, n, t > (o.kind === 'tuft' ? 0.78 : 0.8) ? 'tip' : C.saddle && n[1] > -0.2 ? 'dark' : n[1] < -0.4 ? 'pale' : 'main');
  }, flOf);
}

// ====================================================================== the build
interface Grip { a: V; side?: V; reach?: number }
interface BeastSpec {
  name: string; kind: string; alpha: boolean; variant: number;
  /** body and head voxel sizes, default BK_VS / BK_HVS */
  vs?: number; hvs?: number;
  J: BJ; o: BO; C: Coat; head: HeadD; K: KitO;
  grip: [Grip, Grip]; // left, right
  hand: { k: number; claw: boolean };
  tail?: 'brush' | 'tuft' | 'stub' | 'fan' | 'wool';
  radius: number;
  bare?: boolean; // the fur torso shows (no cuirass): the saddle and the pale chest painted
  mane?: boolean; // the baboon's silver cape over the shoulders
  mantle?: boolean; // the falcon's scapular feathers over the shoulders
  gear: (X: Ctx) => void;
  extra?: Record<string, unknown>;
}

function zoneOf(X: { J: BJ; C: Coat }, part: string, p: V, n: V, s: number): Zone {
  const { J, C } = X;
  if (part === 'torso') {
    if (C.stripe) {
      const d = p[1] - (J.C[1] - 0.04 + p[2] * 0.3);
      if (Math.abs(p[0]) > 0.09 && Math.abs(d) < 0.012) return 'pale';
      if (Math.abs(p[0]) > 0.09 && Math.abs(d) < 0.026) return 'dark';
    }
    if (C.saddle && n[2] < -0.2 && p[1] > J.W[1] + 0.02) return 'dark';
    if (Math.abs(p[0]) < 0.075 && n[2] > 0.3) return 'pale';
    if (p[1] > J.NB[1] - 0.02 && n[2] > 0) return 'pale';
    return 'main';
  }
  if (part === 'pelvis') return n[2] < -0.2 && C.saddle ? 'dark' : 'main';
  if (part === 'arm') return n[0] * s < -0.35 ? 'pale' : C.saddle && n[2] < -0.5 ? 'dark' : 'main';
  if (part === 'fore') return n[0] * s < -0.35 ? 'pale' : 'limb';
  if (part === 'thigh') return n[0] * s < -0.4 ? 'pale' : 'main';
  return n[2] < -0.6 && C.kind === 'fur' ? 'dark' : 'limb';
}

function buildBeast(S: BeastSpec): RigSpec {
  VS = S.vs ?? BK_VS; HVS = S.hvs ?? BK_HVS;
  try {
    return buildBeastAt(S);
  } finally {
    VS = BK_VS; HVS = BK_HVS;
  }
}

function buildBeastAt(S: BeastSpec): RigSpec {
  const { J, o, C } = S;
  const B = bodyF(J, o);
  const rb = new KB(S.name);
  const pel = rb.pm('pelvis', undefined, J.P);
  const tor = rb.pm('torso', 'pelvis', J.W);
  const H = buildHead(rb, J, S.head);
  const arms: Ctx['arms'] = [], legs: Ctx['legs'] = [];
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const a = armJ(J, s);
    arms.push({ up: rb.pm('arm_' + sd, 'torso', a.S), fo: rb.pm('fore_' + sd, 'arm_' + sd, a.E) });
  }
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    legs.push({ th: rb.pm('thigh_' + sd, 'pelvis', fx(J.H, s)), sh: rb.pm('shin_' + sd, 'thigh_' + sd, fx(J.K, s)) });
  }
  const kl = kiltF(J, o, S.K);
  const coat = rb.pm('coat', 'pelvis', [0, kl.y0, kl.zc - 0.12 * o.bulk]);
  const Z = { J, C };
  // ---- trunk, pelvis
  rast(tor, [[-0.62, J.W[1] - 0.16, -0.5], [0.62, J.N[1] + 0.08, 0.5]], B.TF, (x, y, z, n) => {
    const p: V = [x, y, z];
    if (S.mane && y > J.C[1] - 0.02) return coatC({ ...C, lock: [3, 8] }, p, n, 'dark');
    if (S.mantle && y > J.C[1] + 0.02 && n[2] < 0.3) return coatC(C, p, n, 'main');
    const zn = zoneOf(Z, 'torso', p, n, 1);
    // the abdominal plates of a bare torso: six blocks under the pale belly fur
    if (S.bare && zn === 'pale' && y < J.C[1] - 0.06 && (Math.abs(x) < 1.2 * VS || frac((y - J.W[1]) / 0.05) < 0.16)) return shd(C.pale, C.pale.base);
    return coatC(C, p, n, zn);
  }, flOf);
  if (S.mane) {
    // the silver cape: long locks over the shoulders and down the back
    const cape = Un(0.04, [ellF([0, J.S[1] - 0.02, J.C[2] - 0.03], [0.2 * o.bulk, 0.11, 0.14]), ellF([0, J.C[1], J.C[2] - 0.07], [0.17 * o.bulk, 0.15, 0.1]), ...[1, -1].map((s) => ellF([s * 0.17, J.S[1] - 0.04, J.S[2]], [0.07, 0.09, 0.09]))]);
    rast(tor, [[-0.45, J.W[1], -0.4], [0.45, J.N[1] + 0.06, 0.35]], cape, (x, y, z, n) => coatC({ ...C, lock: [3, 9] }, [x, y, z], n, 'dark'), flOf, (x, y, z) => B.TF(x, y, z) > -0.03 && !(z > J.C[2] + 0.04 && Math.abs(x) < 0.1 && y < J.S[1]));
  }
  rast(pel, [[-0.6, J.H[1] - 0.3, -0.5], [0.6, J.W[1] + 0.08, 0.5]], B.PF, (x, y, z, n) => coatC(C, [x, y, z], n, zoneOf(Z, 'pelvis', [x, y, z], n, 1)), flOf);
  // ---- limbs
  const grips: Ctx['grips'] = [];
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const Hs = fx(J.H, s), Ks = fx(J.K, s), Hk = fx(J.Hk, s), Pw = fx(J.Pw, s);
    rast(legs[i].th, segBox(Hs, Ks, 0.15 * o.leg), B.leg[i].th, (x, y, z, n) => coatC(C, [x, y, z], n, zoneOf(Z, 'thigh', [x, y, z], n, s)), flOf);
    rast(legs[i].sh, [[Math.min(Ks[0], Pw[0]) - 0.13, -0.01, Math.min(Hk[2], Pw[2]) - 0.12], [Math.max(Ks[0], Pw[0]) + 0.13, Ks[1] + 0.08, Math.max(Ks[2], Pw[2]) + 0.16]], B.leg[i].sh, (x, y, z, n) => {
      const p: V = [x, y, z];
      if (B.leg[i].nail(x, y, z) < 0.002) return o.legs === 'hoof' ? tone(HOOF, n, 0.1) : tone(C.nail, n, 0.1);
      if (o.legs === 'bird' && y < Hk[1] - 0.01) {
        const [a, b] = faceUV(x, y, z, n);
        const k = scute(a, b, VS, 3, 2);
        const c = tone(YEL, n, 0.04);
        return k === 1 ? shd(YEL, c) : k === 2 ? lit(YEL, c) : c;
      }
      if ((o.legs === 'digi' || o.legs === 'plant') && y < 0.022 && n[1] < -0.3) return tone(PALM, n, 0); // pads
      return coatC(C, p, n, zoneOf(Z, 'shin', p, n, s));
    }, flOf);
    const { S: Sa, E, Wr } = armJ(J, s);
    rast(arms[i].up, segBox(Sa, E, 0.12 * o.arm), B.arm[i].up, (x, y, z, n) => {
      if (S.mantle && y > lerp(E[1], Sa[1], 0.35)) return coatC(C, [x, y, z], n, 'main');
      return coatC(C, [x, y, z], n, zoneOf(Z, 'arm', [x, y, z], n, s));
    }, flOf);
    if (S.mane) rast(arms[i].up, segBox(Sa, E, 0.12 * o.arm), (x, y, z) => B.arm[i].up(x, y, z) - 0.02, (x, y, z, n) => coatC({ ...C, lock: [3, 9] }, [x, y, z], n, 'dark'), flOf, (_x, y) => y > lerp(E[1], Sa[1], 0.45));
    rast(arms[i].fo, segBox(E, Wr, 0.1 * o.arm), B.arm[i].fo, (x, y, z, n) => coatC(C, [x, y, z], n, zoneOf(Z, 'fore', [x, y, z], n, s)), flOf);
    // the fist, closed round its grip
    const gp = S.grip[i];
    const d = nrm(sub(Wr, E));
    const k = S.hand.k;
    const ga = nrm(gp.a);
    const side = gp.side ?? [s, 0, 0];
    const bk = nrm(sub(side, mul(ga, dot(side, ga))));
    const g = add(Wr, mul(d, 0.072 * k / 0.42 * (gp.reach ?? 1)));
    grips.push({ g, a: ga, b: bk });
    const fist = fistF(g, ga, bk, Wr, k);
    rast(arms[i].fo, boxAround(g, 0.13 * k / 0.42), (x, y, z) => Math.min(fist.f(x, y, z), fist.tip(x, y, z)), (x, y, z, n) => {
      if (fist.tip(x, y, z) < 0.002) return S.hand.claw ? tone(C.nail, n, 0.1) : tone(C.nail, n, 0.2);
      if (dot(sub([x, y, z], g), bk) < -0.012 || n[1] < -0.6) return tone(C.hand, n, 0.04); // the palm side
      return coatC(C, [x, y, z], n, 'limb');
    }, flOf);
  }
  const X: Ctx = { rb, J, B, C, o, K: S.K, H, tor, pel, coat, arms, legs, grips, alpha: S.alpha };
  armyKit(X);
  if (S.tail) tailP(X, { kind: S.tail });
  S.gear(X);
  // ---- sockets and meta
  const hand = (s: number) => {
    const a = armJ(J, s);
    return add(a.Wr, mul(nrm(sub(a.Wr, a.E)), 0.07));
  };
  rb.sk('hand_l', 'fore_l', hand(1));
  rb.sk('hand_r', 'fore_r', hand(-1));
  rb.sk('head_top', 'head', H.wld([0, S.head.top, 0]));
  rb.sk('hat_top', 'head', H.wld([0, S.head.top, 0]));
  rb.sk('mouth', 'jaw', H.wld(S.head.mouth));
  rb.sk('chest', 'torso', [0, J.C[1] + 0.05, J.C[2] + 0.13 * o.bulk]);
  rb.sk('back', 'torso', [0, J.C[1], J.C[2] - 0.15 * o.bulk]);
  rb.sk('eye_tip_l', 'head', H.wld(add(S.head.eye.c, [0, 0, 0.012])));
  rb.sk('eye_tip_r', 'head', H.wld(add(fx(S.head.eye.c, -1), [0, 0, 0.012])));
  rb.sk('cape_anchor', 'torso', [0, J.S[1] - 0.02, J.C[2] - 0.14 * o.bulk]);
  const height = rb.topY();
  const chin = H.wld([0, -0.02, 0.08])[1];
  const off = (p: V, q: V): [number, number, number] => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const hit = [
    { node: 'head', part: 'head', offset: off(H.wld(S.head.hit[0]), J.N), r: S.head.hit[1], weak: 2 },
    { node: 'torso', part: 'torso', offset: off(J.C, J.W), r: 0.2 * o.bulk },
    { node: 'pelvis', part: 'torso', offset: [0, 0, 0], r: 0.17 * o.bulk },
  ];
  return rb.out({
    hit, kind: S.kind, alpha: S.alpha, variant: S.variant, height, hatTop: height, skullTop: H.wld([0, S.head.top, 0])[1], radius: S.radius,
    headY: H.eyeC[1], headFrac: clamp((chin - 0.03) / height, 0.55, 0.9), hipY: J.H[1], kneeY: J.K[1], shoulderY: J.S[1], elbowY: J.E[1], handY: J.Wr[1] - 0.07,
    upperArmLen: Math.hypot(...sub(J.S, J.E)), foreArmLen: Math.hypot(...sub(J.E, J.Wr)) + 0.07, legLen: J.H[1],
    facePivots: { eye_l: H.eyeC, eye_r: fx(H.eyeC, -1), brow_l: H.browC, brow_r: fx(H.browC, -1), jaw: H.jawP },
    eyes: 'voxel', eyeColor: S.head.eye.iris.base, expressions: defaultExpressions(EXPR), ...(S.extra ?? {}),
  });
}

// ====================================================================== the cast
const fur = (main: Ramp, dark: Ramp, pale: Ramp, limb: Ramp, tip: Ramp, o: Partial<Coat> = {}): Coat => ({ kind: 'fur', main, dark, pale, limb, tip, lock: [3, 5], saddle: true, hand: PALM, nail: BLACK, ...o });
const JACKAL_COATS: { C: Coat; head: CanidCoat }[] = [
  { C: fur(TAWNY, SADDLE, CREAM, RUFUS, SADDLE, { grizzle: TAWNY }), head: { main: TAWNY, dark: SADDLE, pale: CREAM, ear: RUFUS, earIn: CREAM } },
  { C: fur(SAND, SADDLE, CREAM, TAWNY, SADDLE, { grizzle: SAND }), head: { main: SAND, dark: SADDLE, pale: CREAM, ear: TAWNY, earIn: CREAM } },
  { C: fur(RUFUS, SADDLE, CREAM, RUFUS, SADDLE, { grizzle: GINGER }), head: { main: RUFUS, dark: SADDLE, pale: CREAM, ear: RUFUS, earIn: CREAM } },
];
// the alpha is Anubis's own colour: a black coat with tawny legs and a grizzled saddle, gold for bronze
const JACKAL_ALPHA = { C: fur(CHAR, SADDLE, TAWNY, TAWNY, SADDLE, { grizzle: SILVBLK }), head: { main: CHAR, dark: SADDLE, pale: TAWNY, ear: CHAR, earIn: TAWNY } };
const kitBase = (seed: number, alpha: boolean, o: Partial<KitO> = {}): KitO => ({
  metal: alpha ? GOLD : BRONZE, band: alpha ? [LAPIS, GOLD] : [CARN, LAPIS], seed, cuirass: 'none', kiltLen: 0.2, flare: 1, apron: 'linen', collar: false, bracers: true, greaves: false, wraps: false, ...o,
});
const JO: BO = { bulk: 1, chest: 1, belly: 0.9, neck: 1, hip: 1, arm: 1, leg: 1, legs: 'digi' };

/** Jackal Warrior: a lean golden jackal in a leather harness and linen shendyt, khopesh and shield */
export function jackalRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const alpha = !!o.alpha, v = ((((o.variant ?? 0) % 3) + 3) % 3);
  return once(`jackal${alpha ? '_a' : ''}${v}`, () => {
    const P = alpha ? JACKAL_ALPHA : JACKAL_COATS[v];
    const K = kitBase(11 + v, alpha, { collar: true, wraps: true, strap: 1 });
    const head = canidHead({ len: 1, wid: 1, ear: 1, earW: 1, ruff: 1, coat: { ...P.head, band: [alpha ? GOLD : BRONZE, LAPIS] }, iris: AMBER });
    return buildBeast({
      name: `jackal${alpha ? '_alpha' : ''}_v${v}`, kind: 'jackal', alpha, variant: v, J: scaleJ(JACKAL_J, 1.05), o: JO, C: P.C, head, K, bare: true,
      grip: [{ a: [0, 0, 1] }, { a: [0, -0.35, 1] }], hand: { k: 0.42, claw: true }, tail: 'brush', radius: 0.34,
      gear: (X) => {
        const tip = khopesh(X.rb, 'weapon', 'fore_r', X.grips[1], X.K.metal, [-1, 0, 0]);
        X.rb.sk('blade_tip', 'weapon', tip);
        shield(X, { kind: 'round', h: 0.46, w: 0.46, emblem: 'eye', field: alpha ? BLACK : PAINT });
        // a second baldric over the right shoulder: the harness crosses on the chest
        armyKit2Strap(X, -1);
      },
      extra: { blocksFront: true, shieldFacing: '+X', weaponRest: 'khopesh forward' },
    });
  });
}
function armyKit2Strap(X: Ctx, s: 1 | -1) {
  const K2: KitO = { ...X.K, strap: s, collar: false, cuirass: 'none', bracers: false, greaves: false, wraps: false };
  const nP = nrm([s * 0.75, 1, 0]), c0: V = [0, X.J.C[1] + 0.02, 0];
  rast(X.tor, [[-0.4, X.J.W[1], -0.35], [0.4, X.J.S[1] + 0.1, 0.35]], (x, y, z) => Math.max(X.B.TF(x, y, z) - 0.02, Math.abs(dot(sub([x, y, z], c0), nP)) - 0.024), (x, y, z, n) => {
    const dd = dot(sub([x, y, z], c0), nP);
    if (Math.abs(dd) > 0.017) return tone(LEATH, n, -0.12);
    const along = dot([x, y, z], nrm(cross(nP, [0, 0, 1])));
    return Math.abs(dd) < 0.005 && frac(along / (4 * VS)) < 0.3 ? bronzeC(K2.metal, [x, y, z], n) : leatherC(LEATH, [x, y, z], n);
  }, flOf);
  // a bronze disc where the straps cross on the chest
  const cc: V = [0, X.J.C[1] + 0.02, 0.4];
  for (let z = 0.4; z > 0; z -= 0.004) if (X.B.TF(0, cc[1], z) <= 0) {
    cc[2] = z + 0.024;
    break;
  }
  rast(X.tor, boxAround(cc, 0.05), ellF(cc, [0.034, 0.034, 0.012]), (x, y, z, n) => (Math.hypot(x - cc[0], y - cc[1]) < 0.012 ? X.K.band[1].base : bronzeC(X.K.metal, [x, y, z], n, 0.02)), flOf);
}

/** Jackal Archer: the jackal body with a composite bow, a quiver and a leather arm guard */
export function jackalArcherRigHD(o: { alpha?: boolean } = {}): RigSpec {
  const alpha = !!o.alpha;
  return once(`jarch${alpha ? '_a' : ''}`, () => {
    const P = alpha ? JACKAL_ALPHA : JACKAL_COATS[1];
    const K = kitBase(21, alpha, { collar: true, wraps: true, strap: -1, kiltLen: 0.17 });
    const head = canidHead({ len: 1.02, wid: 0.97, ear: 1.04, earW: 0.96, ruff: 0.9, coat: { ...P.head, band: [alpha ? GOLD : BRONZE, CARN] }, iris: AMBER });
    const J = scaleJ(JACKAL_J, 1.03);
    return buildBeast({
      name: alpha ? 'jackal_archer_alpha' : 'jackal_archer', kind: 'jackal_archer', alpha, variant: 0, J, o: { ...JO, bulk: 0.96 }, C: P.C, head, K, bare: true,
      grip: [{ a: [0, 0, 1] }, { a: [0, 0, 1] }], hand: { k: 0.41, claw: true }, tail: 'brush', radius: 0.3,
      gear: (X) => {
        bow(X, X.grips[0], alpha);
        quiver(X, { fletch: alpha ? GOLD : CARN });
      },
      extra: { bow: true },
    });
  });
}

// ---------------------------------------------------------------- the Nile army
const NILE_J = (k: number, o: Partial<BJ> = {}) => scaleJ(JACKAL_J, k, o);

export function wolfLegionaryRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const alpha = !!o.alpha, v = ((((o.variant ?? 0) % 3) + 3) % 3);
  return once(`nwolf${alpha ? '_a' : ''}${v}`, () => {
    const mains = [GREY, BUFF, ASH];
    const main = alpha ? ASH : mains[v];
    const C = fur(main, alpha ? SILVBLK : WOLFDK, CREAM, v === 1 ? BUFF : GREY, WOLFDK, { grizzle: alpha ? SNOW : BUFF, lock: [3, 6] });
    const head = canidHead({ len: 0.86, wid: 1.2, ear: 0.7, earW: 1.12, ruff: 1.45, coat: { main, dark: C.dark, pale: CREAM, ear: main, earIn: CREAM }, iris: alpha ? GOLDEYE : AMBER });
    const J = NILE_J(1.03, { pitch: 0.14 });
    return buildBeast({
      name: `nile_wolf${alpha ? '_alpha' : ''}_v${v}`, kind: 'nile_wolf', alpha, variant: v, J, hvs: 1 / 104, o: { ...JO, bulk: 1.16, chest: 1.08, arm: 1.12, leg: 1.1 }, C, head,
      K: kitBase(31 + v, alpha, { cuirass: 'scale', greaves: true, collar: alpha }),
      grip: [{ a: [0, 0, 1] }, { a: [0, -0.35, 1] }], hand: { k: 0.45, claw: true }, tail: 'brush', radius: 0.36,
      gear: (X) => {
        khopesh(X.rb, 'weapon', 'fore_r', X.grips[1], X.K.metal, [-1, 0, 0]);
        shield(X, { kind: 'egypt', h: 0.62, w: 0.4, emblem: 'eye', field: v === 1 ? RUFUS : PAINT });
      },
      extra: { nile: true, blocksFront: true, shieldUp: true, weaponRest: 'khopesh' },
    });
  });
}

export function jackalSpearmanRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const alpha = !!o.alpha, v = ((((o.variant ?? 0) % 2) + 2) % 2);
  return once(`nspear${alpha ? '_a' : ''}${v}`, () => {
    // the side-striped jackal: grey-buff, a pale flank line edged in black, a white tail tip
    const main = alpha ? GINGER : v ? ASH : GBUFF;
    const C = fur(main, alpha ? SILVBLK : CHAR, CREAM, main, SNOW, { grizzle: alpha ? SNOW : GBUFF, stripe: !alpha, saddle: alpha });
    const head = canidHead({ len: 1.08, wid: 0.95, ear: 0.92, earW: 1.0, ruff: 0.85, coat: { main, dark: C.dark, pale: CREAM, ear: main, earIn: CREAM }, iris: AMBER });
    const J = NILE_J(1.07);
    return buildBeast({
      name: `nile_jackal_spear${alpha ? '_alpha' : ''}_v${v}`, kind: 'nile_jackal_spear', alpha, variant: v, J, o: { ...JO, bulk: 0.98 }, C, head,
      K: kitBase(41 + v, alpha, { cuirass: 'linen', collar: true, wraps: true, kiltLen: 0.22 }),
      grip: [{ a: [0, 0, 1] }, { a: [0, 0, 1] }], hand: { k: 0.42, claw: true }, tail: 'brush', radius: 0.33,
      gear: (X) => {
        spear(X.rb, X.grips[1], X.K.metal, [-1, 0, 0], { fwd: 0.95, back: 0.62, pennant: v ? LAPIS : CARN });
        shield(X, { kind: 'round', h: 0.34, w: 0.34, emblem: 'ankh', field: PAINT });
      },
      extra: { nile: true, melee: 'thrust', weaponRest: 'spear +Z' },
    });
  });
}

export function hippoShieldRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const alpha = !!o.alpha, v = ((((o.variant ?? 0) % 2) + 2) % 2);
  return once(`nhippo${alpha ? '_a' : ''}${v}`, () => {
    const C: Coat = { kind: 'hide', main: v ? { ...HIPPO, base: 0x6c5c62, lt: 0x8c7a80 } : HIPPO, dark: HIPPO, pale: HPINK, limb: HIPPO, tip: HIPPO, lock: [3, 5], saddle: false, hand: HPINK, nail: { ...HORN, base: IVORY_SH } };
    const J: BJ = scaleJ({
      Pw: [0.16, 0.03, 0.17], Hk: [0.16, 0.12, 0.0], K: [0.165, 0.56, 0.06], H: [0.14, 1.02, 0.0], P: [0, 1.06, -0.01], W: [0, 1.22, 0.02],
      C: [0, 1.52, 0.06], S: [0.3, 1.74, 0.02], NB: [0, 1.78, 0.02], N: [0, 1.92, 0.1],
      E: [0.38, 1.4, -0.04], Wr: [0.41, 1.12, 0.07], Er: [-0.38, 1.4, -0.02], Wrr: [-0.4, 1.13, 0.1], pitch: 0.05,
    }, 1.08);
    return buildBeast({
      name: `nile_hippo${alpha ? '_alpha' : ''}_v${v}`, kind: 'nile_hippo', alpha, variant: v, J, vs: 1 / 40, hvs: 1 / 80, o: { bulk: 1.85, chest: 1.1, belly: 1.25, neck: 2.2, hip: 1.05, arm: 1.75, leg: 1.85, legs: 'plant', toes: 4 }, C, head: hippoHead(),
      K: kitBase(51 + v, alpha, { cuirass: 'plate', greaves: true, kiltLen: 0.26, flare: 1.2 }),
      grip: [{ a: [0, 0, 1] }, { a: [0, -0.25, 1] }], hand: { k: 0.7, claw: false }, tail: 'stub', radius: 0.5,
      gear: (X) => {
        mace(X.rb, X.grips[1], X.K.metal, [-1, 0, 0]);
        shield(X, { kind: 'tower', h: 1.05, w: 0.56, emblem: 'sun', field: v ? RUFUS : PAINT, studs: true });
      },
      extra: { nile: true, blocksFront: true, shieldUp: true, heavy: true },
    });
  });
}

export function falconArcherRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const alpha = !!o.alpha, v = ((((o.variant ?? 0) % 2) + 2) % 2);
  return once(`nfalcon${alpha ? '_a' : ''}${v}`, () => {
    const C: Coat = { kind: 'feather', main: alpha ? { ...SLATE, base: 0x3e4654, lt: 0x5a6474 } : SLATE, dark: SLATE, pale: BARRED, limb: v ? RUFT : BARRED, tip: SLATE, lock: [3, 5], saddle: false, hand: YEL, nail: TALON };
    const J = NILE_J(0.95, { pitch: 0.06, N: [0, 1.515, 0.08], NB: [0, 1.435, 0.0] });
    return buildBeast({
      name: `nile_falcon${alpha ? '_alpha' : ''}_v${v}`, kind: 'nile_falcon', alpha, variant: v, J, o: { ...JO, bulk: 0.95, chest: 1.12, neck: 1.25, legs: 'bird' }, C, head: falconHead(alpha), mantle: true,
      K: kitBase(61 + v, alpha, { cuirass: 'leather', kiltLen: 0.17, bracers: true }),
      grip: [{ a: [0, 0, 1] }, { a: [0, 0, 1] }], hand: { k: 0.39, claw: true }, tail: 'fan', radius: 0.32,
      gear: (X) => {
        bow(X, X.grips[0], alpha);
        quiver(X, { fletch: alpha ? GOLD : SLATE });
      },
      extra: { nile: true, bow: true },
    });
  });
}

export function baboonGunnerRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const alpha = !!o.alpha, v = ((((o.variant ?? 0) % 2) + 2) % 2);
  return once(`nbaboon${alpha ? '_a' : ''}${v}`, () => {
    const C: Coat = { kind: 'fur', main: v ? { ...OLIVE, base: 0x8a7a5e } : OLIVE, dark: alpha ? { ...MANE, base: 0x9a9284, lt: 0xc2baa8 } : MANE, pale: MANE, limb: OLIVE, tip: MANE, lock: [3, 6], saddle: false, hand: PALM, nail: BLACK };
    // hunched: short plantigrade legs, long arms, the head pushed forward
    const J: BJ = {
      Pw: [0.11, 0.03, 0.15], Hk: [0.11, 0.09, -0.02], K: [0.13, 0.44, 0.1], H: [0.1, 0.8, -0.02], P: [0, 0.83, -0.03], W: [0, 0.95, 0.0],
      C: [0, 1.17, 0.05], S: [0.19, 1.3, 0.05], NB: [0, 1.33, 0.05], N: [0, 1.4, 0.13],
      E: [0.24, 1.0, 0.02], Wr: [0.26, 0.74, 0.1], Er: [-0.24, 1.0, 0.03], Wrr: [-0.26, 0.75, 0.12], pitch: -0.05,
    };
    return buildBeast({
      name: `nile_baboon${alpha ? '_alpha' : ''}_v${v}`, kind: 'nile_baboon', alpha, variant: v, J, o: { bulk: 1.08, chest: 1.05, belly: 1, neck: 1.2, hip: 0.95, arm: 1.12, leg: 1.05, legs: 'plant', toes: 5 }, C, head: baboonHead(), mane: true,
      K: kitBase(71 + v, alpha, { cuirass: 'leather', apron: 'leather', kiltLen: 0.15 }),
      grip: [{ a: [0, -0.4, 1] }, { a: [0, 0.5, 1] }], hand: { k: 0.43, claw: false }, tail: 'tuft', radius: 0.38,
      gear: (X) => {
        // the linstock: a bronze-shod staff with a forked head clamping a smouldering match
        const G = X.grips[1];
        const sc = X.rb.pm('weapon', 'fore_r', G.g);
        const fr = frameAt(G.g, G.a, [-1, 0, 0]);
        const staff = capF(fr.w(-0.42, 0), fr.w(0.55, 0), 0.013, 0.012);
        const fork = [1, -1].map((t) => loft([fr.w(0.54, 0), fr.w(0.6, t * 0.03), fr.w(0.66, t * 0.022)], () => 0.007, () => 0.007, { n: 2, N: 12 }).f);
        const match = capF(fr.w(0.6, 0.0), fr.w(0.69, 0.0), 0.008, 0.008);
        const f = Un(0.004, [staff, ...fork, match]);
        rast(sc, bbox([fr.w(-0.45, 0), fr.w(0.72, 0)], 0.06), f, (x, y, z, n) => {
          const l = fr.l([x, y, z]);
          if (match(x, y, z) < 0.002 && fork.every((g) => g(x, y, z) > 0.001)) return l[0] > 0.665 ? EMBER : frac(l[0] / (2 * VS)) < 0.5 ? 0x6a4a2a : 0x4a3220;
          if (l[0] > 0.53 || l[0] < -0.38) return bronzeC(X.K.metal, [x, y, z], n, 0.025);
          if (Math.abs(l[0]) < 0.07) return gripC(l[0], n, X.K.metal);
          const c = tone(WOOD, n, 0.04);
          return frac(l[0] / (6 * VS)) < 0.15 ? tone(X.K.band[0], n, 0.06) : frac(l[2] / (2 * VS) + l[0] * 3) < 0.25 ? shd(WOOD, c) : c;
        }, flOf);
        X.rb.sk('match', 'weapon', fr.w(0.7, 0));
        // powder flasks of gourd on the belt
        for (const s of [1, -1]) {
          const c: V = [s * 0.16, X.J.W[1] - 0.09, 0.06];
          rast(X.pel, boxAround(c, 0.08), Un(0.012, [ellF(c, [0.035, 0.05, 0.032]), capF(add(c, [0, 0.04, 0]), add(c, [0, 0.075, 0]), 0.012, 0.009)]), (x, y, z, n) => (y > c[1] + 0.06 ? bronzeC(X.K.metal, [x, y, z], n, 0.02) : frac((y - c[1]) / (3 * VS)) < 0.25 ? tone(X.K.band[0], n, 0.06) : tone(RAW, n, 0.06)), flOf);
        }
      },
      extra: { nile: true, gunner: true },
    });
  });
}

export function ramDrummerRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const alpha = !!o.alpha, v = ((((o.variant ?? 0) % 2) + 2) % 2);
  return once(`nram${alpha ? '_a' : ''}${v}`, () => {
    const C: Coat = { kind: 'wool', main: v ? { ...WOOL, base: 0xc8b48c, lt: 0xe0d0ac } : WOOL, dark: WOOL, pale: WOOL, limb: HAIR, tip: WOOL, lock: [3, 5], saddle: false, hand: PALM, nail: HOOF };
    const J = NILE_J(1.0, { pitch: 0.08 });
    return buildBeast({
      name: `nile_ram${alpha ? '_alpha' : ''}_v${v}`, kind: 'nile_ram', alpha, variant: v, J, hvs: 1 / 104, o: { ...JO, bulk: 1.1, chest: 1.05, belly: 1.05, neck: 1.25, legs: 'hoof' }, C, head: ramHead(alpha),
      K: kitBase(81 + v, alpha, { cuirass: 'scale', collar: true, kiltLen: 0.2, strap: -1 }),
      grip: [{ a: [0, -0.3, 1] }, { a: [0, -0.3, 1] }], hand: { k: 0.42, claw: false }, tail: 'wool', radius: 0.36,
      gear: (X) => {
        // the war drum on the belly: a barrel of staves, laced hide heads, bronze hoops
        const c: V = [0, X.J.W[1] - 0.06, 0.0];
        for (let z = 0.5; z > 0; z -= 0.004) if (X.B.PF(0, c[1], z) <= 0 || X.B.TF(0, c[1], z) <= 0) {
          c[2] = z + 0.215;
          break;
        }
        const dr = X.rb.pm('drum', 'pelvis', c);
        const L = 0.2;
        const f: F = (x, y, z) => {
          const t = clamp((x - c[0]) / L, -1, 1);
          const R = 0.17 + 0.025 * Math.cos(t * Math.PI * 0.5);
          return Math.max(Math.hypot(y - c[1], z - c[2]) - R, Math.abs(x - c[0]) - L);
        };
        rast(dr, boxAround(c, 0.26), f, (x, y, z, n) => {
          const t = (x - c[0]) / L, ang = Math.atan2(y - c[1], z - c[2]);
          const r = Math.hypot(y - c[1], z - c[2]);
          if (Math.abs(t) > 0.97) return r > 0.15 ? X.K.metal.base : r < 0.05 ? X.K.band[0].base : Math.abs(r - 0.1) < 0.012 ? X.K.band[1].base : RAW.base; // painted heads
          if (Math.abs(Math.abs(t) - 0.86) < 0.05) return bronzeC(X.K.metal, [x, y, z], n, 0.03); // hoops
          const lace = Math.abs(frac(ang * 2.2 + Math.abs(t) * 1.6) - 0.5) < 0.08 && Math.abs(t) < 0.8;
          if (lace) return tone(RAW, n, 0.2);
          return frac(ang * 4 / Math.PI) < 0.12 ? WOOD.dk : frac(ang * 2 / Math.PI) < 0.5 ? WOOD.base : WOOD.lt; // staves
        }, flOf);
        // beaters: a padded stick in each fist
        for (const [part, parent, i] of [['weapon', 'fore_r', 1], ['stick_l', 'fore_l', 0]] as [string, string, number][]) {
          const G = X.grips[i];
          const sc = X.rb.pm(part, parent, G.g);
          const fr = frameAt(G.g, G.a, [i ? -1 : 1, 0, 0]);
          const st = capF(fr.w(-0.06, 0), fr.w(0.3, 0), 0.011, 0.01), ball = ellF(fr.w(0.32, 0), [0.03, 0.03, 0.03]);
          rast(sc, bbox([fr.w(-0.08, 0), fr.w(0.36, 0)], 0.05), Un(0.006, [st, ball]), (x, y, z, n) => {
            const l = fr.l([x, y, z]);
            if (l[0] > 0.29) return frac(Math.atan2(l[1], l[2]) / 0.8) < 0.3 ? shd(RAW, RAW.base) : tone(RAW, n, 0.1);
            return Math.abs(l[0]) < 0.07 ? gripC(l[0], n, X.K.metal) : tone(WOOD, n, 0.06);
          }, flOf);
        }
      },
      extra: { nile: true, drummer: true },
    });
  });
}

void lit;
void tri;
void grain;
