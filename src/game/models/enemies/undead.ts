// THE DESERT DEAD: one shared SDF sculpt kit (the method of enemies/bossHD.ts and khonsuHD.ts, the kit
// in enemies/sdf.ts) and the four undead built from it, all on one grid (1/64 m) at true size, so the
// in-game scale stays 1 (alphas 1.32).
//  - The kit: a gaunt figure (joints in metres) with real anatomy under every surface: a ribcage with
//    rib relief and a sternum, clavicles, shoulder blades, a knobbed spine, neck tendons, a sunken
//    belly, iliac crests, knobby knees with kneecaps, shin ridges, ankle bones, Achilles tendons, two
//    forearm bones, bony hands with jointed fingers and long bony feet. A real skull (vault, brow
//    ridges, cheekbones and arches, maxilla, pear-shaped nasal cavity, deep orbits, temple hollows,
//    sutures, teeth, a hinged mandible) with a modelled ember deep in each glowing socket.
//    Surfaces: helical linen strips that overlap like shingles (a lit lip, a shadow under the next
//    strip, a weave tick, older strips), torn gaps that show the dried flesh and ribs beneath, resin
//    stains with a tide line, dust toward the feet; dried hide drawn tight over bone (creases, leather
//    grain, lit where it is stretched over a knob), sinew; loose frayed strips rigged to sway.
//  - Cursed Mummy (~1.72 m): hunched and gaunt, swaddled, the skull showing through the eye band and
//    one side of the jaw, a faded painted collar and a glowing carnelian heart amulet (`heart`).
//  - Bandage Whipper (~1.88 m): the same wrapped body, taller, the right arm bare bone (he unwrapped it
//    for the whip) and longer, the bandage whip rigged in four links from his fist.
//  - Sand Husk (~1.72 m): a sun-dried corpse, umber hide drumskin-tight over skull and ribs, the left
//    flank split open on the ribs with sinew strung across, drawn-back lips, collapsed nose, a torn
//    rust work shirt (v0), a ragged duster (v1) or a bandolier and a forearm stripped to bone (v2),
//    torn canvas trousers and a rope belt. Alpha: ash-dark hide, a horned bone crown, bone spurs and a
//    tattered oxblood cloak.
//  - Curse Priest (~1.82 m): upright, a bare skull face with painted kohl, moon-blue embers, a linen
//    skullcap with a gold band and a braided sidelock, dried bare chest, wrapped limbs, a leopard-skin
//    sash with designed rosettes and a hanging paw, the tail rigged, a pleated shendyt with a starched
//    apron, papyrus sandals and an engraved was-sceptre with a glowing moonstone amulet (`orb`).
// Part names follow the humanoid animation (pelvis, torso, head, jaw, eye_*, brow_*, arm_*, fore_*,
// thigh_*, shin_*, plus coat, hat, weapon, tail, bandage1-4 and whip..whip4, which anim/enemyAnim.ts
// sways). meta.headFrac is where the head starts for headshots (enemies/Enemies.ts).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, VF, mix, mulRGB } from './real/sculpt';
import { type Box, type F, type Paint, type Ramp, type V, GLOW, METAL, L3, Un, add, boxAround, capF, clamp, cross, dot, ellF, faceUV, frac, fx, grad, grain, hammer, ihash, lerp, lit, locks, loft, mul, nrm, rast, shd, smax, smin, sstep, sub, toLocal, toWorld, tone, tri } from './sdf';
import { GOLD, LAPIS, CARN, bbox } from '../nile/sdfBoss';
import { fistF } from './bossHD';
import { defaultExpressions } from '../toon/humanoid';

export const UNDEAD_VS = 1 / 64;
const VS = UNDEAD_VS;
const EXPR = ['neutral', 'angry', 'hurt', 'surprised', 'dead', 'stunned'];
const memo = new Map<string, RigSpec>();
const once = (key: string, make: () => RigSpec) => memo.get(key) ?? (memo.set(key, make()), memo.get(key)!);

// ====================================================================== palette
const LIN: Ramp = { hi: 0xeae0c4, lt: 0xd6c8a4, base: 0xbcab84, sh: 0x91805d, dk: 0x5c4e37 }; // aged linen
const LIN_OLD: Ramp = { hi: 0xd2c19a, lt: 0xbaa67c, base: 0x9f8a62, sh: 0x786444, dk: 0x48392a }; // older strips
const LIN_RES: Ramp = { hi: 0xcfb688, lt: 0xb4986a, base: 0x977a4e, sh: 0x6e5634, dk: 0x42321e }; // resin-soaked
const LIN_GRY: Ramp = { hi: 0xe9e5d8, lt: 0xd2ccb8, base: 0xb6ae96, sh: 0x8b846e, dk: 0x5a5444 }; // ash-pale
const RES = { base: 0x6a4826, sh: 0x48301a };
const DUST = 0xc8a878;
const FLESH: Ramp = { hi: 0x8a6444, lt: 0x6e4c32, base: 0x553824, sh: 0x3c2618, dk: 0x22150c };
const BONE: Ramp = { hi: 0xf4e8cc, lt: 0xe2d0a8, base: 0xc8b088, sh: 0x987e58, dk: 0x5a462e };
const IVR: Ramp = { hi: 0xf6ecd0, lt: 0xe8d8b0, base: 0xd2bc8c, sh: 0xa08658, dk: 0x5e4a2c };
const HIDE: Ramp = { hi: 0x9a7250, lt: 0x7c5638, base: 0x613f28, sh: 0x462c1b, dk: 0x2a190f };
const HIDE_A: Ramp = { hi: 0x8e7c6a, lt: 0x6e5e50, base: 0x54463b, sh: 0x3a3029, dk: 0x201a16 };
const SINEW: Ramp = { hi: 0xb45c44, lt: 0x92402e, base: 0x722c20, sh: 0x521c14, dk: 0x300e08 };
const RUST: Ramp = { hi: 0xc07448, lt: 0x9e5836, base: 0x7e4028, sh: 0x5c2c1a, dk: 0x36180e };
const TRS: Ramp = { hi: 0x8a7a5c, lt: 0x6c5f48, base: 0x534936, sh: 0x3a3226, dk: 0x221d16 };
const DUSTER: Ramp = { hi: 0x98724e, lt: 0x7a583a, base: 0x5e422a, sh: 0x432e1c, dk: 0x26190e };
const LEATH: Ramp = { hi: 0xaa7c4c, lt: 0x8c6036, base: 0x6e4826, sh: 0x50321a, dk: 0x2e1c0c };
const BRASS: Ramp = { hi: 0xfff0b0, lt: 0xe8c870, base: 0xc49a44, sh: 0x8a6626, dk: 0x4a3410 };
const ROPE: Ramp = { hi: 0xdcc08a, lt: 0xbe9e68, base: 0x9e7e4c, sh: 0x765c34, dk: 0x48361c };
const CLOAK: Ramp = { hi: 0x96483a, lt: 0x783628, base: 0x5c261c, sh: 0x401912, dk: 0x240c08 };
const HAIR: Ramp = { hi: 0x6e5c4a, lt: 0x4e4032, base: 0x362c22, sh: 0x241c16, dk: 0x120e0a };
const LEO: Ramp = { hi: 0xf4cc80, lt: 0xe0ae60, base: 0xc48c42, sh: 0x94642a, dk: 0x5c3c16 };
const ROS = 0x2c1c0e;
const KILT: Ramp = { hi: 0xfbf7ea, lt: 0xefe7d2, base: 0xd9cfb4, sh: 0xb0a586, dk: 0x726a52 };
const NIGHT: Ramp = { hi: 0x5c66aa, lt: 0x444e8c, base: 0x323a6e, sh: 0x22284e, dk: 0x12162e };
const EBONY: Ramp = { hi: 0x5e4838, lt: 0x46342a, base: 0x32241c, sh: 0x221812, dk: 0x120c08 };
const SILV: Ramp = { hi: 0xf2f6fc, lt: 0xd6deec, base: 0xb2bdd2, sh: 0x8590aa, dk: 0x545f78 };
const IRON: Ramp = { hi: 0x9aa0a6, lt: 0x767c84, base: 0x565b62, sh: 0x3a3e44, dk: 0x1e2024 };
const TURQ: Ramp = { hi: 0x8eeadb, lt: 0x4ccab8, base: 0x2a9e8e, sh: 0x1c7066, dk: 0x0e403a };
const PAPY: Ramp = { hi: 0xe8d29a, lt: 0xd0b478, base: 0xb09458, sh: 0x84693a, dk: 0x52401e };
interface Glow { core: number; hi: number; base: number; dk: number; sock: number }
const EMB: Glow = { core: 0xfff3c4, hi: 0xffb347, base: 0xf0581a, dk: 0x7c1c08, sock: 0x5e1c0a };
const EMB_R: Glow = { core: 0xffe6d0, hi: 0xff6a3a, base: 0xe0201a, dk: 0x6a0a08, sock: 0x500c08 };
const EMB_H: Glow = { core: 0xfff0b8, hi: 0xffc050, base: 0xd88a20, dk: 0x6a3a08, sock: 0x4e2a0a };
const MOON: Glow = { core: 0xf4ffff, hi: 0xa8eaff, base: 0x4ab6f0, dk: 0x16588a, sock: 0x0e2c4a };
const BLK = 0x140b06, GUM = 0x3a1810;

const METALS = new Set<number>();
for (const r of [GOLD, BRASS, SILV, IRON]) for (const c of [r.hi, r.lt, r.base, r.sh, r.dk]) METALS.add(c);
const GLOWS = new Set<number>();
const EMIS = new Set<number>();
for (const g of [EMB, EMB_R, EMB_H, MOON]) {
  for (const c of [g.core, g.hi, g.base]) GLOWS.add(c);
  EMIS.add(g.dk);
}
const flOf = (c: number) => (GLOWS.has(c) ? GLOW : EMIS.has(c) ? VF.SOLID | VF.EMISSIVE : METALS.has(c) ? METAL : 0);

// ====================================================================== small helpers
const segBox = (a: V, b: V, r: number): Box => [[Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]];
const uBox = (a: Box, b: Box): Box => [[Math.min(a[0][0], b[0][0]), Math.min(a[0][1], b[0][1]), Math.min(a[0][2], b[0][2])], [Math.max(a[1][0], b[1][0]), Math.max(a[1][1], b[1][1]), Math.max(a[1][2], b[1][2])]];
/** first z from the front where f - off <= 0 at (x, y) */
function frontZ(f: F, x: number, y: number, off = 0) {
  for (let z = 0.5; z > -0.4; z -= 0.003) if (f(x, y, z) - off <= 0) return z;
  return 0;
}
/** an orthonormal frame about o: world point -> local [u, v, w] */
function frame(o: V, u: V, v: V, w: V) {
  return (x: number, y: number, z: number): V => {
    const d: V = [x - o[0], y - o[1], z - o[2]];
    return [dot(d, u), dot(d, v), dot(d, w)];
  };
}
const flat = (r: Ramp, n: V, bias = 0) => {
  const l = dot(n, [0.25, 0.9, 0.42]) + bias;
  return l < -0.2 ? r.sh : l > 0.82 ? r.lt : r.base;
};

// ====================================================================== the figure (metres; left = +X, faces +Z)
export interface UJ {
  A: V; K: V; H: V; P: V; W: V; C: V; S: V; NB: V; N: V;
  E: V; Wr: V; Er: V; Wrr: V;
  hunch: number; pitch: number; hsc: number;
}
type UJIn = Omit<UJ, 'Er' | 'Wrr'> & { Er?: V; Wrr?: V };
function mkJ(j: UJIn, k: number): UJ {
  const m = (p: V): V => [p[0] * k, p[1] * k, p[2] * k];
  return { A: m(j.A), K: m(j.K), H: m(j.H), P: m(j.P), W: m(j.W), C: m(j.C), S: m(j.S), NB: m(j.NB), N: m(j.N), E: m(j.E), Wr: m(j.Wr), Er: m(j.Er ?? fx(j.E, -1)), Wrr: m(j.Wrr ?? fx(j.Wr, -1)), hunch: j.hunch, pitch: j.pitch, hsc: j.hsc * k };
}
const armJ = (J: UJ, s: number) => (s > 0 ? { S: J.S, E: J.E, Wr: J.Wr } : { S: fx(J.S, -1), E: J.Er, Wr: J.Wrr });

interface Body {
  TF: F; // the trunk with rib relief
  TF0: F; // the trunk without ribs (wraps bridge them)
  ribU: (p: V) => number;
  ribM: (p: V) => number;
  PF: F;
  leg: { th: F; sh: F; ft: F; bone: F }[];
  arm: { up: F; fo: F; bone: F }[];
  tight: F; // bony landmarks the skin is drawn tight over
  tendon: F;
}
/** the gaunt body: every bone and the little that is left on it */
function bodyF(J: UJ, o: { rib: number; belly: number; tendon?: number }): Body {
  const { C, S, NB, N, W, P, H } = J;
  const hu = J.hunch;
  const tr = o.tendon ?? 0.0095;
  const big: F[] = [
    ellF([0, W[1] + 0.02, W[2] - 0.008], [0.106, 0.085, 0.077]), // lumbar waist
    ellF([0, W[1] + 0.12, W[2] + 0.0], [0.116, 0.085, 0.08]), // the belly under the ribs
    ellF(C, [0.142, 0.17, 0.112], [hu, 0, 0]), // ribcage
    ellF([0, C[1] + 0.105, C[2] - 0.035], [0.135, 0.092, 0.094], [hu, 0, 0]), // upper chest and back
    capF([0, NB[1] - 0.03, NB[2] - 0.005], N, 0.045, 0.034), // the thin neck
  ];
  const fine: F[] = [capF([0, C[1] + 0.12, C[2] + 0.1], [0, C[1] - 0.06, C[2] + 0.112], 0.014, 0.012)]; // sternum
  const tightL: F[] = [];
  const tendons: F[] = [];
  for (const s of [1, -1]) {
    big.push(ellF([s * 0.1, S[1] + 0.0, S[2] - 0.028], [0.08, 0.04, 0.064])); // trapezius
    big.push(ellF([s * 0.075, C[1] + 0.07, C[2] - 0.1], [0.066, 0.085, 0.032], [hu, 0, s * 0.25])); // shoulder blade
    big.push(ellF(add(fx(S, s), [s * 0.012, 0, 0]), [0.05, 0.048, 0.054])); // the shoulder
    const cl = capF([s * 0.018, NB[1] - 0.028, C[2] + 0.104], [s * (S[0] - 0.015), S[1] + 0.012, S[2] + 0.02], 0.012, 0.011); // collarbone
    fine.push(cl);
    tightL.push(cl);
    const nt = capF([s * 0.028, N[1] - 0.012, N[2] + 0.008], [s * 0.022, NB[1] - 0.034, C[2] + 0.098], tr * 1.1, tr); // neck tendon
    fine.push(nt);
    tendons.push(nt);
  }
  // the spine: a knob per vertebra down the curved back
  const b0: V = [0, W[1] - 0.01, W[2] - 0.074], b1: V = [0, C[1] + 0.02, C[2] - 0.12 - hu * 0.03], b2: V = [0, NB[1] - 0.02, NB[2] - 0.046];
  for (let i = 0; i <= 11; i++) {
    const t = i / 11;
    const p = L3(L3(b0, b1, t), L3(b1, b2, t), t);
    const v = ellF(p, [0.016, 0.0125, 0.013]);
    fine.push(v);
    tightL.push(v);
  }
  const bigU = Un(0.04, big), fineU = Un(0.012, fine);
  const hollow = ellF([0, W[1] + 0.09, W[2] + 0.165], [0.095, 0.07, 0.075]);
  const TF0: F = (x, y, z) => smax(smin(bigU(x, y, z), fineU(x, y, z), 0.016), -hollow(x, y, z), o.belly);
  const ribU = (p: V) => (p[1] - C[1] + 0.42 * Math.abs(p[0]) - 0.3 * Math.max(0, C[2] - p[2])) / 0.05;
  const ribM = (p: V) => {
    const front = p[2] > C[2] + 0.02;
    if (front && Math.abs(p[0]) < 0.024) return 0;
    const lo = front ? C[1] - 0.045 - 0.85 * Math.abs(p[0]) : C[1] - 0.16;
    return sstep(lo, lo + 0.03, p[1]) * (1 - sstep(C[1] + 0.09, C[1] + 0.14, p[1]));
  };
  const TF: F = (x, y, z) => {
    const d = TF0(x, y, z);
    if (d > 0.03 || d < -0.03) return d;
    const p: V = [x, y, z];
    const m = ribM(p);
    return m > 0 ? d + o.rib * m * sstep(0.3, 0.88, tri(ribU(p))) : d;
  };
  // pelvis
  const pf: F[] = [ellF([0, P[1] - 0.005, P[2] - 0.01], [0.128, 0.07, 0.082])];
  for (const s of [1, -1]) {
    const il = ellF([s * 0.095, P[1] + 0.03, P[2]], [0.048, 0.042, 0.06], [0, 0, s * 0.35]); // iliac crest
    pf.push(il, ellF(fx(H, s), [0.066, 0.064, 0.066]), ellF([s * 0.058, H[1] - 0.005, H[2] - 0.062], [0.064, 0.07, 0.055]));
    tightL.push(il);
  }
  const PF = Un(0.028, pf);
  // legs
  const leg: Body['leg'] = [];
  for (const s of [1, -1]) {
    const Hs = fx(H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    const th = Un(0.026, [capF(Hs, Ks, 0.064, 0.045), ellF(add(L3(Hs, Ks, 0.32), [0, 0, 0.018]), [0.054, 0.16, 0.056]), ellF(add(L3(Hs, Ks, 0.42), [s * 0.008, 0, -0.02]), [0.046, 0.15, 0.05]), ellF(add(Ks, [0, 0.035, 0]), [0.05, 0.045, 0.05])]);
    const pat = ellF(add(Ks, [0, 0.012, 0.042]), [0.028, 0.03, 0.02]);
    const ridge = capF(add(Ks, [0, -0.05, 0.032]), add(As, [0, 0.09, 0.024]), 0.015, 0.011);
    const mal = [ellF(add(As, [s * 0.024, 0.008, -0.004]), [0.016, 0.02, 0.018]), ellF(add(As, [-s * 0.02, 0.016, 0]), [0.015, 0.018, 0.017])];
    const ach = capF(add(As, [0, 0.015, -0.042]), add(L3(Ks, As, 0.55), [0, 0, -0.03]), tr * 1.1, tr * 1.45);
    const sh = Un(0.02, [pat, ellF(add(Ks, [0, -0.02, 0]), [0.048, 0.04, 0.046]), capF(add(Ks, [0, -0.03, 0]), As, 0.04, 0.026), ridge, ellF(add(L3(Ks, As, 0.27), [s * 0.004, 0, -0.028]), [0.038, 0.1, 0.04]), ...mal, ach]);
    tightL.push(pat, ridge, ...mal);
    tendons.push(ach);
    // the foot: a long bony sole and five toes
    const yaw = s * 0.12, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const at = (q: V): V => [As[0] + cy * q[0] + sy * q[2], q[1], As[2] - sy * q[0] + cy * q[2]];
    const sole = loft([at([0, 0.045, -0.058]), at([0, 0.05, 0.02]), at([s * 0.006, 0.032, 0.11]), at([s * 0.01, 0.022, 0.15])], (t) => lerp(0.032, 0.047, t), (t) => lerp(0.046, 0.019, t), { n: 2.4, wedge: 0.1, N: 24 });
    const toes: F[] = [];
    for (let i = 0; i < 5; i++) {
      const ox = s * (-0.027 + i * 0.0135);
      const t = capF(at([ox, 0.022, 0.13]), at([ox * 1.12, 0.016, 0.19 - i * 0.009]), i === 0 ? 0.0135 : 0.0098, i === 0 ? 0.011 : 0.0082);
      toes.push(t);
      tightL.push(t);
    }
    const ft = Un(0.012, [(x, y, z) => Math.max(sole.f(x, y, z), -y), ...toes]);
    leg.push({ th, sh, ft, bone: capF(Hs, Ks, 0.022, 0.018) });
  }
  // arms
  const arm: Body['arm'] = [];
  for (const s of [1, -1]) {
    const { S: Sa, E, Wr } = armJ(J, s);
    const up = Un(0.022, [ellF(add(Sa, [s * 0.012, 0, 0]), [0.048, 0.047, 0.05]), capF(Sa, E, 0.038, 0.03), ellF(add(L3(Sa, E, 0.42), [0, 0, 0.012]), [0.034, 0.095, 0.034]), ellF(add(L3(Sa, E, 0.45), [0, 0, -0.016]), [0.032, 0.09, 0.03]), ellF(add(E, [0, 0.012, 0]), [0.034, 0.03, 0.033])]);
    const ole = ellF(add(E, [0, -0.005, -0.026]), [0.02, 0.026, 0.02]);
    const wk = ellF(Wr, [0.024, 0.017, 0.02]);
    const fo = Un(0.016, [ole, capF(add(E, [0, -0.01, 0.004]), Wr, 0.03, 0.02), capF(add(E, [-s * 0.006, -0.012, -0.016]), add(Wr, [-s * 0.004, 0.004, -0.012]), 0.02, 0.015), ellF(add(L3(E, Wr, 0.24), [s * 0.004, 0, 0.008]), [0.032, 0.075, 0.03]), wk]);
    tightL.push(ole, wk);
    arm.push({ up, fo, bone: capF(Sa, E, 0.02, 0.016) });
  }
  const tightU = Un(0, tightL), tendU = Un(0, tendons);
  return { TF, TF0, ribU, ribM, PF, leg, arm, tight: tightU, tendon: tendU };
}

// ====================================================================== hands
export interface Hand { f: F; nail: F; loc: (x: number, y: number, z: number) => V; tipV: number }
/** an open bony hand hanging from the wrist along dDown: palm toward the body, jointed fingers that
 *  fan and curl, knuckle knobs, nails (or claws); k scales it (hands are a little chunky) */
export function handOpen(Wr: V, dDown: V, s: number, o: { curl: number; spread: number; k: number; claw: number }): Hand {
  const d = nrm(dDown);
  const p0: V = [-s, 0, 0.12];
  const w = nrm(sub(p0, mul(d, dot(p0, d))));
  let a = cross(d, w);
  if (a[2] < 0) a = mul(a, -1);
  const toL = frame(Wr, a, d, w);
  const k = o.k;
  const fs: F[] = [ellF([0, 0.046 * k, 0.002 * k], [0.035 * k, 0.046 * k, 0.0145 * k]), capF([0, -0.006 * k, 0], [0, 0.03 * k, 0.002 * k], 0.021 * k, 0.023 * k)];
  const nails: F[] = [];
  const LEN = [0.95, 1.05, 0.98, 0.8], L = [0.041, 0.027, 0.021], R = [0.0098, 0.0089, 0.008], CU = [0.2, 0.42, 0.36];
  let tipV = 0;
  for (let i = 0; i < 4; i++) {
    let p: V = [k * (0.025 - i * 0.0168), k * (0.088 - Math.abs(i - 1.2) * 0.0045 - (i === 3 ? 0.008 : 0)), 0];
    const ph = (1.4 - i) * 0.13 * o.spread;
    const cu = o.curl * (1 + 0.2 * Math.sin(i * 2.3 + s));
    fs.push(ellF(p, [0.0118 * k, 0.0108 * k, 0.0118 * k]));
    let th = 0;
    for (let j = 0; j < 3; j++) {
      th += CU[j] * cu;
      const dir: V = [Math.sin(ph), Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th)];
      const q = add(p, mul(dir, L[j] * LEN[i] * k));
      fs.push(capF(p, q, R[j] * k, R[Math.min(2, j + 1)] * k * 0.95));
      if (j < 2) fs.push(ellF(q, [R[j] * 1.2 * k, R[j] * 1.05 * k, R[j] * 1.2 * k]));
      else nails.push(capF(q, add(q, mul(dir, (0.006 + o.claw) * k)), R[2] * 0.85 * k, 0.0025 * k));
      tipV = Math.max(tipV, q[1]);
      p = q;
    }
  }
  {
    let p: V = [0.03 * k, 0.026 * k, 0.012 * k];
    fs.push(capF([0.012 * k, 0.012 * k, 0.004 * k], p, 0.016 * k, 0.0128 * k));
    let dir = nrm([0.48, 0.8, 0.3]);
    for (let j = 0; j < 2; j++) {
      const q = add(p, mul(dir, (j ? 0.026 : 0.034) * k));
      fs.push(capF(p, q, (j ? 0.0105 : 0.012) * k, (j ? 0.0092 : 0.0105) * k));
      if (j === 0) fs.push(ellF(q, [0.0125 * k, 0.0115 * k, 0.0125 * k]));
      else nails.push(capF(q, add(q, mul(dir, (0.006 + o.claw * 0.8) * k)), 0.008 * k, 0.0025 * k));
      dir = nrm(add(dir, [0, 0, 0.3]));
      p = q;
    }
  }
  const fl = Un(0.0045 * k, fs), nl = Un(0, nails);
  return {
    f: (x, y, z) => {
      const q = toL(x, y, z);
      return Math.min(fl(q[0], q[1], q[2]), nl(q[0], q[1], q[2]));
    },
    nail: (x, y, z) => {
      const q = toL(x, y, z);
      return nl(q[0], q[1], q[2]);
    },
    loc: toL,
    tipV,
  };
}

// ====================================================================== the skull (head-local metres: origin at the skull base, +Z forward)
interface Skull {
  s0: F; skull: F; orb: F[]; nasal: F; teeth: F; jaw0: F; jaw: F; teethLo: F; cheek: F[]; brow: [V, V][]; eye: V[];
}
function skullSDF(): Skull {
  const fs: F[] = [ellF([0, 0.1, -0.006], [0.07, 0.079, 0.093]), ellF([0, 0.094, 0.034], [0.064, 0.064, 0.06]), ellF([0, 0.072, -0.054], [0.056, 0.054, 0.05]), ellF([0, 0.006, 0.07], [0.036, 0.028, 0.03]), ellF([0, 0.064, 0.091], [0.014, 0.012, 0.01])];
  const cheek: F[] = [], brow: [V, V][] = [], eye: V[] = [];
  for (const s of [1, -1]) {
    const ck = capF([s * 0.033, 0.03, 0.08], [s * 0.06, 0.033, 0.04], 0.0135, 0.011);
    cheek.push(ck);
    const bo: V = [s * 0.054, 0.068, 0.072], bi: V = [s * 0.01, 0.066, 0.091];
    brow.push([bo, bi]);
    eye.push([s * 0.031, 0.045, 0.073]);
    fs.push(ck, capF([s * 0.06, 0.033, 0.04], [s * 0.064, 0.037, -0.008], 0.0095, 0.0075), capF(bo, bi, 0.0115, 0.0105), ellF([s * 0.054, 0.02, -0.022], [0.013, 0.02, 0.014]));
  }
  const s0 = Un(0.016, fs);
  const orb = [1, -1].map((s) => ellF([s * 0.031, 0.046, 0.092], [0.023, 0.021, 0.03]));
  const nasal = capF([0, 0.042, 0.1], [0, 0.016, 0.102], 0.0045, 0.0105);
  const temple = [1, -1].map((s) => ellF([s * 0.078, 0.062, 0.022], [0.016, 0.026, 0.03]));
  const skull: F = (x, y, z) => {
    let d = s0(x, y, z);
    if (d > 0.03) return d;
    d = smax(d, -orb[0](x, y, z), 0.005);
    d = smax(d, -orb[1](x, y, z), 0.005);
    d = smax(d, -nasal(x, y, z), 0.004);
    d = smax(d, -temple[0](x, y, z), 0.01);
    return smax(d, -temple[1](x, y, z), 0.01);
  };
  const arch = (yc: number, h: number, rx: number, rz: number, cz: number): F => (x, y, z) => {
    const r = Math.hypot(x / rx, (z - cz) / rz);
    return Math.max(Math.abs((r - 1) * Math.min(rx, rz)) - 0.0068, Math.abs(y - yc) - h, cz + 0.004 - z);
  };
  const teeth = arch(-0.016, 0.0095, 0.03, 0.046, 0.04);
  const jf: F[] = [ellF([0, -0.05, 0.068], [0.024, 0.014, 0.013])];
  for (const s of [1, -1]) jf.push(capF([s * 0.05, 0.03, 0.002], [s * 0.049, -0.035, 0.012], 0.011, 0.0125), capF([s * 0.049, -0.035, 0.012], [s * 0.016, -0.05, 0.066], 0.0125, 0.012), capF([s * 0.048, -0.005, 0.02], [s * 0.045, 0.02, 0.032], 0.007, 0.005));
  const jaw0 = Un(0.012, jf);
  const teethLo = arch(-0.036, 0.0075, 0.027, 0.04, 0.042);
  const jaw: F = (x, y, z) => Math.min(jaw0(x, y, z), teethLo(x, y, z));
  return { s0, skull, orb, nasal, teeth, jaw0, jaw, teethLo, cheek, brow, eye };
}
/** teeth: ivory, a dark gap between each, a darker gum line at the root */
function teethC(q: V, n: V, upper: boolean, gold = false): number {
  const a = Math.atan2(q[0], q[2] - 0.04);
  if (frac(a / 0.5 + 0.5) < 0.3) return BLK;
  if (upper ? q[1] > -0.0085 : q[1] < -0.041) return GUM;
  if (gold && a > 0.2 && a < 0.7) return tone(GOLD, n, 0.2);
  return tone(IVR, n, 0.1);
}
/** bare bone of the skull: plane tones, the zig-zag sutures, dark sockets glowing round the ember */
function skullC(S: Skull, q: V, n: V, G: Glow, R: Ramp = BONE): number {
  for (let i = 0; i < 2; i++) {
    const d = S.orb[i](q[0], q[1], q[2]);
    if (d < 0.0045) {
      const e = S.eye[i];
      if (q[2] > 0.096) return R.sh; // the rim
      return Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) < 0.019 ? G.sock : BLK;
    }
  }
  if (S.nasal(q[0], q[1], q[2]) < 0.004) return BLK;
  if (S.teeth(q[0], q[1], q[2]) < 0.002) return teethC(q, n, true);
  const c = tone(R, n, 0.04);
  // sutures: coronal across the crown, sagittal down the middle behind it
  if (q[1] > 0.09 && Math.abs(q[2] - 0.022 - 0.0035 * tri(q[0] / 0.011)) < 0.0034) return shd(R, shd(R, c));
  if (q[1] > 0.15 && q[2] < 0.02 && Math.abs(q[0] - 0.003 * tri(q[2] / 0.011)) < 0.0034) return shd(R, shd(R, c));
  if (n[1] < -0.55) return shd(R, c);
  return c;
}

// ====================================================================== linen
type Strip = (p: V) => [number, number, number];
const WT = 0.08, REL = 0.015;
/** a strip's relief: flat, its lower edge standing one voxel proud over the strip below */
const lip = (fr: number) => REL * (1 - sstep(0.18, 0.42, fr));
/** helical strips round a limb wrapped from a (distal) up to b: [strip, fraction up the strip, along (m)] */
function helix(a: V, b: V, w: number, turn: number, seed: number): Strip {
  const u = nrm(sub(b, a));
  const ref: V = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = nrm(sub(ref, mul(u, dot(ref, u)))), e2 = cross(u, e1);
  return (p) => {
    const d = sub(p, a), t = dot(d, u);
    const th = Math.atan2(dot(d, e2), dot(d, e1));
    const k = (t + (th / (Math.PI * 2)) * w * turn) / w + seed * 0.37;
    const kf = Math.floor(k);
    return [kf, k - kf, th * 0.045];
  };
}
/** flat bands across the body along dir (the trunk, the feet) */
function bands(dir: V, w: number, seed: number, wob = 0.006): Strip {
  const D = nrm(dir);
  return (p) => {
    const az = Math.atan2(p[2], p[0]);
    const k = (dot(p, D) + wob * Math.sin(az * 2 + seed)) / w + seed * 0.29;
    const kf = Math.floor(k);
    return [kf, k - kf, az * 0.12];
  };
}
/** a linen strip's colour: plane tone, an older strip here and there, the lit lower lip, the shadow
 *  under the next strip's edge, and a weave tick down its middle */
function linenC(R: Ramp, old: Ramp, n: V, k: number, fr: number, s: number, seed: number): number {
  const h = ihash(k, seed, 7);
  const RR = h < 0.2 ? old : R;
  const c = tone(RR, n, 0.05);
  if (fr > 0.79) return shd(RR, c);
  if (fr < 0.21) return lit(RR, c);
  if (fr > 0.45 && fr < 0.6 && frac(s / (6 * VS) + h * 3) < 0.2) return shd(RR, c);
  return c;
}
/** resin stains with a darker tide line, and dust settled in two steps toward the feet */
function soil(c: number, p: V, stains: F[], dust = true): number {
  for (const st of stains) {
    const d = st(p[0], p[1], p[2]);
    if (d < 0) {
      c = d > -0.009 ? mix(c, RES.sh, 0.5) : mix(c, RES.base, 0.36);
      break;
    }
  }
  if (dust) {
    if (p[1] < 0.16) c = mix(c, DUST, 0.38);
    else if (p[1] < 0.36) c = mix(c, DUST, 0.17);
  }
  return c;
}
/** dried flesh where the wraps are torn: grain, and the ribs showing through on the chest */
function fleshC(R: Ramp, n: V, p: V, ribs: { u: (p: V) => number; m: (p: V) => number } | null): number {
  const c = tone(R, n, 0.08);
  if (ribs && ribs.m(p) > 0.3) {
    const g = tri(ribs.u(p));
    if (g > 0.62) return shd(R, shd(R, c));
    if (g < 0.22) return lit(R, c);
  }
  const [a, b] = faceUV(p[0], p[1], p[2], n);
  return grain(a, b, VS, 7, 10) === 1 ? shd(R, c) : c;
}
interface Tear { f: F; ribs?: boolean }
interface WrapO {
  R: Ramp; old: Ramp; seed: number; stains: F[];
  tears?: Tear[];
  ribs?: { u: (p: V) => number; m: (p: V) => number };
  /** paint laid over the strips (a painted collar): null keeps the linen */
  over?: (p: V, n: V, k: number, fr: number) => number | null;
}
/** a wrapped body part: shingled strips over the body, torn gaps sunk to the flesh beneath */
function wrapPart(sc: Sc, box: Box, body: F, st: Strip, o: WrapO) {
  const tears = o.tears ?? [];
  const thr = (k: number) => (ihash(k, o.seed, 3) - 0.5) * 0.026;
  const torn = (k: number, p: V) => {
    for (const t of tears) if (t.f(p[0], p[1], p[2]) < thr(k)) return t;
    return null;
  };
  const f: F = (x, y, z) => {
    const d = body(x, y, z);
    if (d > 0.045 || d < -0.045) return d - 0.01;
    const p: V = [x, y, z];
    const [k, fr] = st(p);
    if (tears.length && torn(k, p)) return d + 0.007;
    return d - 0.005 - lip(fr);
  };
  rast(sc, box, f, (x, y, z) => {
    const p: V = [x, y, z];
    const n = grad(body, x, y, z, 0.012); // the smooth body normal: strips read as bands, not steps
    const [k, fr, s] = st(p);
    if (tears.length) {
      const t = torn(k, p);
      if (t) return fleshC(FLESH, n, p, t.ribs && o.ribs ? o.ribs : null);
      for (const t2 of tears) if (t2.f(x, y, z) < thr(k) + 0.011) return shd(o.R, shd(o.R, tone(o.R, n))); // the torn edge
    }
    if (o.over) {
      const c = o.over(p, n, k, fr);
      if (c !== null) return c;
    }
    return soil(linenC(o.R, o.old, n, k, fr, s, o.seed), p, o.stains);
  }, flOf);
}
/** a loose strip hanging from a part: a thin loft that frays into threads at its end */
function looseStrip(rb: RBm, name: string, parent: string, pts: V[], w: number, R: Ramp, seed: number, ref: V, stains: F[] = []) {
  const sc = rb.pm(name, parent, pts[0]);
  const th = 0.0115;
  const Wf = (t: number) => w * (1 - 0.25 * t) * (t < 0.08 ? 0.75 + 3 * t : 1);
  const lf = loft(pts, Wf, () => th, { n: 4, ref, N: 28 });
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i], pts[i - 1]));
  const nT = Math.max(2, Math.round(w / (1.5 * VS)));
  const f: F = (x, y, z) => {
    const d = lf.f(x, y, z);
    if (d > 0.02) return d;
    const [t, u] = lf.at(x, y, z);
    if (t > 0.8) {
      const a = clamp((u / Wf(t)) * 0.5 + 0.5, 0, 0.999) * nT;
      const ti = Math.floor(a);
      if (t > 0.86 + 0.14 * ihash(ti, seed, 5)) return Math.max(d, 0.004);
      if (a - ti < 0.3) return Math.max(d, 0.003);
    }
    return d;
  };
  rast(sc, bbox(pts, w + 0.03), f, (x, y, z, n) => {
    const [t, u] = lf.at(x, y, z);
    const c = tone(R, n, 0.02);
    const e = Math.abs(u) / Wf(t);
    let out = e > 0.78 ? shd(R, c) : e < 0.2 && frac((t * len) / (3 * VS) + seed) < 0.5 ? lit(R, c) : c;
    if (t > 0.8) out = shd(R, out);
    return soil(out, [x, y, z], stains);
  }, flOf);
  return sc;
}

// ====================================================================== hide
/** dried hide: plane tone, wavy creases across the grain, leather grain between, lit where it is
 *  drawn tight over a knob of bone, sinew red on the tendons */
function hideC(R: Ramp, n: V, p: V, B: Body, along: number): number {
  if (B.tendon(p[0], p[1], p[2]) < 0.0035) {
    const c = tone(SINEW, n, 0.08);
    return frac(along / (2 * VS)) < 0.34 ? lit(SINEW, c) : c;
  }
  const c = tone(R, n, 0.06);
  const [a, b] = faceUV(p[0], p[1], p[2], n);
  if (frac((along + 0.008 * Math.sin(a * 55 + b * 20)) / (7 * VS)) < 0.15) return shd(R, c);
  if (B.tight(p[0], p[1], p[2]) < 0.007) return lit(R, c);
  return grain(a, b, VS, 8, 11) === 1 ? shd(R, c) : c;
}

// ====================================================================== the head
interface HeadO {
  mode: 'wrap' | 'hide' | 'bone';
  G: Glow;
  seed: number;
  L?: Ramp; Lold?: Ramp; stains?: F[];
  jawGap?: number; // wrap: the side whose jaw is bare (1 left, -1 right, 0 none)
  band?: Ramp; // wrap: a metal band round the brow
  skin?: Ramp;
  tear?: [V, V]; // hide: a patch torn off the cranium (centre, radii)
  hair?: boolean;
  kohl?: boolean;
  goldTooth?: boolean;
}
interface HeadOut { loc: (x: number, y: number, z: number) => V; wld: (q: V) => V; eyeC: V; browC: V; jawP: V; S: Skull; L: (f: F) => F; box: Box }
function headBuild(rb: RBm, J: UJ, o: HeadO): HeadOut {
  const N = J.N, hsc = J.hsc;
  const loc0 = toLocal(N, [J.pitch, 0, 0]), wld0 = toWorld(N, [J.pitch, 0, 0]);
  const loc = (x: number, y: number, z: number): V => mul(loc0(x, y, z), 1 / hsc);
  const wld = (q: V): V => wld0(mul(q, hsc));
  const L = (f: F): F => (x, y, z) => {
    const q = loc(x, y, z);
    return f(q[0], q[1], q[2]) * hsc;
  };
  const S = skullSDF();
  const hd = rb.pm('head', 'torso', N);
  const jawP = wld([0, 0.03, 0.004]);
  const jw = rb.pm('jaw', 'head', jawP);
  const box: Box = [add(N, [-0.2, -0.14, -0.2]), add(N, [0.2, 0.32, 0.26])];
  const R = o.L ?? LIN, Ro = o.Lold ?? LIN_OLD, stains = o.stains ?? [];
  const SK = o.skin ?? HIDE;
  let headF: F, jawF: F, headP: Paint, jawP2: Paint;
  if (o.mode === 'wrap') {
    // ---- linen strips over the skull, tilted so they cross the crown; the eye band and one side of the
    //      jaw are torn away down to the bone
    const dirH = nrm([0, 0.82, 0.57]);
    const hst = (q: V): [number, number, number] => {
      const az = Math.atan2(q[0], q[2]);
      const k = (dot(q, dirH) - 0.071 + 0.004 * Math.sin(az * 3 + o.seed)) / 0.05;
      const kf = Math.floor(k);
      return [kf, k - kf, az * 0.08];
    };
    const js = o.jawGap ?? 0;
    const lim = (k: number, q: V) => {
      if (q[2] < 0.0) return -1;
      if (k === 0 || k === -1) return 0.95 + 0.4 * ihash(k, o.seed, 3);
      return -1;
    };
    const gap = (k: number, q: V) => {
      const az = Math.atan2(q[0], q[2]);
      const l = lim(k, q);
      if (l > 0 && Math.abs(az) < l) return true;
      if (js && (k === -2 || k === -3)) return az * js > -0.25 + 0.3 * ihash(k, o.seed, 5) && az * js < 1.3 && q[2] > 0.0;
      return false;
    };
    const wrapAt = (q: V, base: F, bare: F) => {
      const [k, fr] = hst(q);
      if (gap(k, q)) return bare(q[0], q[1], q[2]);
      return base(q[0], q[1], q[2]) - 0.0055 - 0.0095 * (1 - sstep(0.18, 0.42, fr));
    };
    const bareHead: F = (x, y, z) => Math.min(S.skull(x, y, z), S.teeth(x, y, z));
    headF = (x, y, z) => wrapAt([x, y, z], S.s0, bareHead);
    jawF = (x, y, z) => wrapAt([x, y, z], S.jaw0, S.jaw);
    const sN = L(S.s0);
    const lin = (q: V, _n: V, x: number, y: number, z: number) => {
      const n = grad(sN, x, y, z, 0.01);
      const [k, fr, s] = hst(q);
      const az = Math.atan2(q[0], q[2]);
      const l = lim(k, q);
      if (l > 0 && Math.abs(az) < l + 0.16) return shd(R, tone(R, n, -0.1)); // the frayed end of a torn strip
      if (o.band && q[1] > 0.1 && q[1] < 0.128) return Math.abs(q[1] - 0.114) < 0.004 ? o.band.dk : hammer(o.band, tone(o.band, n, 0.15), x, y, z, n, 0.04);
      return soil(linenC(R, Ro, n, k, fr, s, o.seed), [x, y, z], stains, false);
    };
    headP = (x, y, z, n) => {
      const q = loc(x, y, z);
      const [k] = hst(q);
      return gap(k, q) ? skullC(S, q, n, o.G) : lin(q, n, x, y, z);
    };
    jawP2 = (x, y, z, n) => {
      const q = loc(x, y, z);
      const [k] = hst(q);
      if (!gap(k, q)) return lin(q, n, x, y, z);
      if (S.teethLo(q[0], q[1], q[2]) < 0.002) return teethC(q, n, false);
      return tone(BONE, n, -0.04);
    };
  } else if (o.mode === 'hide') {
    // ---- hide drumskin-tight over the skull: it sinks into the sockets and the temples, the nose has
    //      rotted to the cavity, the lips have dried back off the teeth, the ears are shrivelled
    const orbS = [1, -1].map((s) => ellF([s * 0.031, 0.046, 0.094], [0.021, 0.019, 0.028]));
    const cheekH = [1, -1].map((s) => ellF([s * 0.05, -0.002, 0.062], [0.02, 0.022, 0.025]));
    const lipCut = ellF([0, -0.018, 0.094], [0.031, 0.0115, 0.03]);
    const lipU = capF([-0.03, -0.004, 0.078], [0.03, -0.004, 0.078], 0.0055, 0.0055);
    const ears = [1, -1].map((s) => ellF([s * 0.069, 0.044, -0.012], [0.009, 0.021, 0.015]));
    const nub = ellF([0, 0.036, 0.104], [0.009, 0.008, 0.007]);
    const tearF = o.tear ? ellF(o.tear[0], o.tear[1]) : null;
    const lipL = capF([-0.026, -0.046, 0.066], [0.026, -0.046, 0.066], 0.0055, 0.0055);
    const lipCutL = ellF([0, -0.036, 0.09], [0.029, 0.0095, 0.03]);
    headF = (x, y, z) => {
      if (tearF && tearF(x, y, z) < 0) return Math.min(S.skull(x, y, z) + 0.001, S.teeth(x, y, z));
      let d = S.s0(x, y, z) - 0.0035;
      if (d > 0.03) return d;
      for (let i = 0; i < 2; i++) d = smax(d, -orbS[i](x, y, z), 0.006);
      d = smax(d, -S.nasal(x, y, z), 0.004);
      for (let i = 0; i < 2; i++) d = smax(d, -cheekH[i](x, y, z), 0.012);
      d = smax(d, -lipCut(x, y, z), 0.004);
      d = smin(d, Math.min(ears[0](x, y, z), ears[1](x, y, z), lipU(x, y, z)), 0.006);
      d = Math.min(d, nub(x, y, z));
      return Math.min(d, S.teeth(x, y, z));
    };
    jawF = (x, y, z) => Math.min(smin(smax(S.jaw0(x, y, z) - 0.0035, -lipCutL(x, y, z), 0.004), lipL(x, y, z), 0.005), S.teethLo(x, y, z));
    const wr = (q: V, n: V, c: number) => {
      // wrinkles: across the forehead, radial at the outer eye corners, down the cheeks
      if (q[1] > 0.075 && q[2] > 0.035 && frac(q[1] / (3.2 * VS / hsc)) < 0.28) return shd(SK, c);
      for (const s of [1, -1]) {
        const dx = q[0] - s * 0.052, dy = q[1] - 0.046;
        if (dx * s > 0 && Math.hypot(dx, dy) < 0.022 && frac(Math.atan2(dy, dx * s) / 0.5) < 0.3) return shd(SK, c);
      }
      if (q[1] < 0.03 && q[1] > -0.04 && frac(q[0] / (3 * VS / hsc)) < 0.25 && Math.abs(q[0]) > 0.02) return shd(SK, c);
      void n;
      return c;
    };
    headP = (x, y, z, n) => {
      const q = loc(x, y, z);
      if (tearF && tearF(q[0], q[1], q[2]) < 0.002) return tearF(q[0], q[1], q[2]) > -0.007 ? SK.dk : skullC(S, q, n, o.G);
      for (let i = 0; i < 2; i++)
        if (orbS[i](q[0], q[1], q[2]) < 0.004) {
          const e = S.eye[i];
          return Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) < 0.018 ? o.G.sock : q[2] > 0.094 ? SK.dk : BLK;
        }
      if (S.nasal(q[0], q[1], q[2]) < 0.005) return BLK;
      if (S.teeth(q[0], q[1], q[2]) < 0.002 && lipU(q[0], q[1], q[2]) > 0.001) return teethC(q, n, true, o.goldTooth);
      if (lipU(q[0], q[1], q[2]) < 0.002) return shd(SK, tone(SK, n, 0.1));
      if (Math.min(ears[0](q[0], q[1], q[2]), ears[1](q[0], q[1], q[2])) < 0.002) return frac(q[1] / (2.5 * VS / hsc)) < 0.35 ? SK.sh : tone(SK, n, 0);
      let c = tone(SK, n, 0.06);
      // stretched tight over the brow ridges, the cheekbones and the nasal bridge
      const tight = Math.min(capF(S.brow[0][0], S.brow[0][1], 0.0115, 0.0105)(q[0], q[1], q[2]), capF(S.brow[1][0], S.brow[1][1], 0.0115, 0.0105)(q[0], q[1], q[2]), S.cheek[0](q[0], q[1], q[2]), S.cheek[1](q[0], q[1], q[2]));
      if (tight < 0.006) c = lit(SK, c);
      if (o.hair && q[1] > 0.1 && q[2] < -0.02) return frac(q[0] / (2 * VS / hsc)) < 0.4 ? HAIR.sh : tone(HAIR, n, 0.1);
      return wr(q, n, c);
    };
    jawP2 = (x, y, z, n) => {
      const q = loc(x, y, z);
      if (S.teethLo(q[0], q[1], q[2]) < 0.002 && lipL(q[0], q[1], q[2]) > 0.001) return teethC(q, n, false);
      if (lipL(q[0], q[1], q[2]) < 0.002) return shd(SK, tone(SK, n, 0.1));
      const c = tone(SK, n, 0.0);
      return frac(q[1] / (3 * VS / hsc)) < 0.25 ? shd(SK, c) : c;
    };
  } else {
    // ---- bare bone (the priest): painted kohl round the sockets and out to the temples
    headF = (x, y, z) => Math.min(S.skull(x, y, z), S.teeth(x, y, z));
    jawF = S.jaw;
    const wings = [1, -1].map((s) => capF([s * 0.05, 0.04, 0.084], [s * 0.074, 0.05, 0.04], 0.0045, 0.0035));
    headP = (x, y, z, n) => {
      const q = loc(x, y, z);
      if (o.kohl) {
        for (let i = 0; i < 2; i++) {
          const d = S.orb[i](q[0], q[1], q[2]);
          if (d >= 0.0045 && d < 0.0095 && q[2] > 0.084 && q[1] < S.eye[i][1] - 0.012) return EBONY.dk;
          if (wings[i](q[0], q[1], q[2]) < 0.002) return EBONY.dk;
        }
      }
      return skullC(S, q, n, o.G);
    };
    jawP2 = (x, y, z, n) => {
      const q = loc(x, y, z);
      if (S.teethLo(q[0], q[1], q[2]) < 0.002) return teethC(q, n, false);
      return tone(BONE, n, -0.04);
    };
  }
  rast(hd, box, L(headF), headP, flOf);
  rast(jw, box, L(jawF), jawP2, flOf);
  // ---- lank hair (husk v1): strands from the back of the scalp
  if (o.hair) {
    for (let i = 0; i < 7; i++) {
      const a = -1.9 + i * 0.6 + ihash(i, 3, 3) * 0.2;
      const r0: V = [Math.sin(a) * 0.066, 0.1 + ihash(i, 5, 1) * 0.02, -0.01 + Math.cos(a) * 0.08];
      if (r0[2] > 0.03) continue;
      const pts: V[] = [r0, add(r0, [Math.sin(a) * 0.012, -0.05, -0.012]), add(r0, [Math.sin(a) * 0.016, -0.1 - ihash(i, 2, 2) * 0.04, -0.008])].map(wld);
      const lf = loft(pts, (t) => lerp(0.011, 0.005, t), () => 0.0065, { n: 2, N: 16 });
      rast(hd, bbox(pts, 0.03), lf.f, (_x, _y, _z, n) => (i & 1 ? tone(HAIR, n, 0.1) : shd(HAIR, tone(HAIR, n, 0.1))));
    }
  }
  // ---- the ember deep in each socket
  let eyeC: V = [0, 0, 0];
  for (let i = 0; i < 2; i++) {
    const e = S.eye[i];
    const ec = wld(e);
    if (i === 0) eyeC = ec;
    const ep = rb.pm(i === 0 ? 'eye_l' : 'eye_r', 'head', ec);
    const er: V = [0.0118, 0.0108, 0.0098];
    rast(ep, boxAround(ec, 0.05), L(ellF(e, er)), (x, y, z) => {
      const q = sub(loc(x, y, z), e);
      if (q[2] < -0.005) return o.G.dk;
      const r = Math.hypot(q[0] / er[0], q[1] / er[1]);
      return r < 0.45 ? o.G.core : r < 0.8 ? o.G.hi : o.G.base;
    }, GLOW);
  }
  // ---- brows: a cap over each brow ridge (the expression parts)
  let browC: V = [0, 0, 0];
  for (let i = 0; i < 2; i++) {
    const [bo, bi] = S.brow[i];
    const bc = wld(L3(bo, bi, 0.5));
    if (i === 0) browC = bc;
    const bp = rb.pm(i === 0 ? 'brow_l' : 'brow_r', 'head', bc);
    const bF = capF(bo, bi, 0.0115, 0.0105), bF2 = capF(add(bo, [0, 0.004, 0.003]), add(bi, [0, 0.004, 0.003]), 0.0148, 0.0138);
    rast(bp, boxAround(bc, 0.08), L(bF2), (x, y, z, n) => {
      const q = loc(x, y, z);
      if (bF(q[0], q[1], q[2]) < 0.0015) return null;
      const ax = L3(bo, bi, clamp((bo[0] - q[0]) / (bo[0] - bi[0]), 0, 1));
      if (q[1] - ax[1] < 0.002) return null;
      if (o.mode === 'hide') return lit(SK, tone(SK, n, 0.05));
      return tone(BONE, n, 0.0);
    });
  }
  return { loc, wld, eyeC, browC, jawP, S, L, box };
}

// ====================================================================== rig finish
function finishRig(rb: RBm, J: UJ, H: HeadOut, kind: string, o: { alpha: boolean; variant?: number; radius: number; eye: Glow; extra?: Record<string, unknown>; skip?: RegExp; chest: V }): RigSpec {
  let top = 0;
  for (const p of rb.parts) if (!o.skip || !o.skip.test(p.name)) p.model.forEach((_x, y) => void (top = Math.max(top, y + 1)));
  const height = top * VS;
  const chin = H.wld([0, -0.064, 0.068])[1];
  const hand = (s: number) => {
    const a = armJ(J, s);
    return add(a.Wr, mul(nrm(sub(a.Wr, a.E)), 0.07));
  };
  rb.sockM('hand_l', 'fore_l', hand(1));
  rb.sockM('hand_r', 'fore_r', hand(-1));
  rb.sockM('head_top', 'head', H.wld([0, 0.18, 0]));
  rb.sockM('hat_top', 'head', H.wld([0, 0.18, 0]));
  rb.sockM('mouth', 'jaw', H.wld([0, -0.03, 0.09]));
  rb.sockM('chest', 'torso', o.chest);
  rb.sockM('back', 'torso', [0, J.C[1], J.C[2] - 0.14]);
  rb.sockM('eye_tip_l', 'head', H.wld([0.031, 0.045, 0.1]));
  rb.sockM('eye_tip_r', 'head', H.wld([-0.031, 0.045, 0.1]));
  rb.sockM('cape_anchor', 'torso', [0, J.S[1] - 0.02, J.C[2] - 0.13]);
  const mv = (p: V): V => [p[0], p[1], p[2]];
  const off = (p: V, q: V): [number, number, number] => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  // hit spheres (metres, offset from the node's pivot), as the boss sculpts carry them
  const hit = [
    { node: 'head', part: 'head', offset: off(H.wld([0, 0.07, 0.012]), J.N), r: 0.13 * (J.hsc / 1.22), weak: 2 },
    { node: 'torso', part: 'torso', offset: off(J.C, J.W), r: 0.17 },
    { node: 'pelvis', part: 'torso', offset: [0, 0, 0], r: 0.15 },
    ...(rb.sockets['heart'] ? [{ node: 'torso', part: 'heart', offset: off(o.chest, J.W), r: 0.05, weak: 1.5 }] : []),
  ];
  return rb.build({
    hit,
    kind,
    alpha: o.alpha,
    variant: o.variant ?? 0,
    height,
    hatTop: height,
    skullTop: H.wld([0, 0.18, 0])[1],
    radius: o.radius,
    headY: H.eyeC[1],
    headFrac: clamp((chin - 0.03) / height, 0.6, 0.9),
    hipY: J.H[1],
    kneeY: J.K[1],
    shoulderY: J.S[1],
    elbowY: J.E[1],
    handY: J.Wr[1] - 0.07,
    upperArmLen: Math.hypot(...sub(J.S, J.E)),
    foreArmLen: Math.hypot(...sub(J.E, J.Wr)) + 0.07,
    legLen: J.H[1],
    facePivots: { eye_l: mv(H.eyeC), eye_r: fx(H.eyeC, -1), brow_l: mv(H.browC), brow_r: fx(H.browC, -1), jaw: mv(H.jawP) },
    eyes: 'voxel',
    eyeColor: o.eye.base,
    expressions: defaultExpressions(EXPR),
    ...(o.extra ?? {}),
  });
}

// ====================================================================== shared wrapped body (mummy, whipper)
interface WrappedO {
  R: Ramp; old: Ramp; seed: number; stains: F[]; tears: (Tear & { part: string })[];
  boneArmR?: boolean;
  over?: WrapO['over'];
  goldTips?: boolean;
  skipHandR?: boolean;
}
function wrappedBody(rb: RBm, J: UJ, B: Body, o: WrappedO) {
  const tearsOf = (part: string) => o.tears.filter((t) => t.part === part);
  const base = { R: o.R, old: o.old, stains: o.stains, ribs: { u: B.ribU, m: B.ribM } };
  const pel = rb.sc('pelvis'), tor = rb.sc('torso');
  // ---- trunk: bands rising to the left over the chest, crossing the other way over the belly, a
  //      binding band where they meet, the strips over the shoulders running front to back
  const up = bands([0.22, 1, -0.32], WT, o.seed), dn = bands([-0.2, 1, 0.18], WT, o.seed + 3);
  const yc = J.C[1] - 0.05;
  const trunkSt: Strip = (p) => (p[1] > yc ? up(p) : dn(p));
  wrapPart(tor, [[-0.32, J.W[1] - 0.12, -0.26], [0.32, J.N[1] + 0.05, 0.3]], B.TF, trunkSt, { ...base, seed: o.seed, tears: tearsOf('torso'), over: o.over });
  const strap: F = (x, y, z) => Math.max(B.TF0(x, y, z) - REL - 0.016, Math.abs(y - yc - 0.012 * Math.sin(Math.atan2(z, x) * 2)) - 0.024);
  rast(tor, [[-0.3, yc - 0.06, -0.26], [0.3, yc + 0.06, 0.3]], strap, (x, y, z, n) => {
    const e = Math.abs(y - yc - 0.012 * Math.sin(Math.atan2(z, x) * 2));
    const c = tone(o.R, n, 0.08);
    return soil(e > 0.017 ? shd(o.R, c) : e < 0.006 ? lit(o.R, c) : frac(Math.atan2(z, x) * 9) < 0.12 ? shd(o.R, c) : c, [x, y, z], o.stains, false);
  });
  wrapPart(pel, [[-0.28, J.P[1] - 0.2, -0.22], [0.28, J.W[1] + 0.06, 0.2]], B.PF, bands([0.15, 1, 0.1], WT, o.seed + 5), { ...base, seed: o.seed + 5, tears: tearsOf('pelvis') });
  // ---- limbs: helical strips
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1, sd = s > 0 ? 'l' : 'r';
    const Hs = fx(J.H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    const lg = B.leg[i];
    wrapPart(rb.sc('thigh_' + sd), segBox(Hs, Ks, 0.13), lg.th, helix(Ks, Hs, WT, s, 2 + i), { ...base, seed: o.seed + 11 + i, tears: tearsOf('thigh_' + sd) });
    const shin = rb.sc('shin_' + sd);
    wrapPart(shin, segBox(Ks, add(As, [0, -0.02, 0]), 0.11), lg.sh, helix(As, Ks, WT, -s, 5 + i), { ...base, seed: o.seed + 13 + i, tears: tearsOf('shin_' + sd) });
    wrapPart(shin, [add(As, [-0.12, -0.08, -0.12]), add(As, [0.12, 0.08, 0.28])], lg.ft, bands([0, 0.55, 0.85], 0.05, o.seed + 7 + i, 0), { ...base, seed: o.seed + 17 + i });
    const { S: Sa, E, Wr } = armJ(J, s);
    const am = rb.sc('arm_' + sd), fo = rb.sc('fore_' + sd);
    if (s < 0 && o.boneArmR) continue;
    wrapPart(am, segBox(Sa, E, 0.1), B.arm[i].up, helix(E, Sa, WT, s, 8 + i), { ...base, seed: o.seed + 19 + i, tears: tearsOf('arm_' + sd) });
    wrapPart(fo, segBox(E, Wr, 0.085), B.arm[i].fo, helix(Wr, E, WT * 0.9, -s, 11 + i), { ...base, seed: o.seed + 23 + i, tears: tearsOf('fore_' + sd) });
    if (s < 0 && o.skipHandR) continue;
    // a wrapped hand: bands across the fingers, the dried fingertips and nails bare (or capped in gold)
    const hn = handOpen(Wr, add(sub(Wr, E), [0, 0, 0.06]), s, { curl: 1.15, spread: 1.0, k: 1.2, claw: 0.002 });
    rast(fo, boxAround(add(Wr, [0, -0.1, 0.02]), 0.17), hn.f, (x, y, z, n) => {
      const q = hn.loc(x, y, z);
      if (hn.nail(x, y, z) < 0.002) return o.goldTips ? tone(GOLD, n, 0.2) : tone(BONE, n, -0.1);
      if (q[1] > hn.tipV - 0.012) return o.goldTips ? flat(GOLD, n, 0.1) : tone(FLESH, n, 0.1);
      const k = q[1] / 0.021 + q[0] * 6;
      const fr = frac(k);
      const c = tone(o.R, n, 0.04);
      return soil(fr > 0.78 ? shd(o.R, c) : fr < 0.2 ? lit(o.R, c) : c, [x, y, z], o.stains, false);
    }, flOf);
  }
}
/** a carnelian heart amulet on a cord, glowing: the `heart` socket */
function heartAmulet(sc: Sc, B: Body, J: UJ, G: Glow, gold: Ramp = GOLD) {
  const y = J.C[1] + 0.03;
  const z = frontZ(B.TF0, 0, y, -0.02) + 0.014;
  const c: V = [0, y, z];
  rast(sc, boxAround(c, 0.08), ellF(c, [0.024, 0.03, 0.011]), (_x, _y, _z, n) => tone(gold, n, 0.15), METAL);
  rast(sc, boxAround(c, 0.08), ellF(add(c, [0, -0.002, 0.007]), [0.016, 0.021, 0.008]), (x, yy) => (Math.hypot(x, yy - y + 0.004) < 0.009 ? G.core : yy > y + 0.006 ? G.hi : G.base), GLOW);
  rast(sc, boxAround(c, 0.08), ellF(add(c, [0, 0.033, 0]), [0.008, 0.008, 0.006]), (_x, _y, _z, n) => tone(gold, n, 0.2), METAL);
  // the cord up round the neck
  for (const s of [1, -1]) {
    const a: V = add(c, [s * 0.004, 0.036, -0.002]), b: V = [s * 0.05, J.NB[1] - 0.01, frontZ(B.TF0, s * 0.05, J.NB[1] - 0.01) + 0.004];
    rast(sc, segBox(a, b, 0.03), capF(a, b, 0.0062, 0.0062), (x, yy, zz, n) => (frac((yy + zz) / (2 * VS)) < 0.5 ? ROPE.sh : tone(ROPE, n)));
  }
  return c;
}

// ====================================================================== CURSED MUMMY
const MUMMY_J: UJIn = { A: [0.112, 0.07, -0.03], K: [0.118, 0.47, 0.05], H: [0.097, 0.88, -0.012], P: [0, 0.915, -0.015], W: [0, 1.01, -0.03], C: [0, 1.25, 0.03], S: [0.18, 1.395, 0.05], NB: [0, 1.42, 0.01], N: [0, 1.485, 0.1], E: [0.215, 1.12, 0.03], Wr: [0.235, 0.875, 0.12], hunch: 0.3, pitch: 0.02, hsc: 1.22 };

/** a faded painted usekh collar on the strips: rows of gold ochre, lapis, carnelian and turquoise,
 *  a teardrop fringe, worn off in patches */
function paintedCollar(J: UJ, seed: number, gold = false): WrapO['over'] {
  const cy = J.NB[1] + 0.005, cz = J.NB[2];
  const flakes = [ellF([0.07, cy - 0.12, 0.1], [0.04, 0.03, 0.06]), ellF([-0.12, cy - 0.07, 0.08], [0.03, 0.04, 0.06]), ellF([0.0, cy - 0.17, 0.1], [0.05, 0.02, 0.06])];
  const rows = gold ? [GOLD, LAPIS, GOLD, CARN, GOLD, TURQ] : [GOLD, LAPIS, CARN, TURQ, GOLD];
  return (p, n, _k, fr) => {
    if (p[2] < cz - 0.02 || p[1] < J.C[1] - 0.06) return null;
    const r = Math.hypot(p[0] * 0.95, (p[1] - cy) * 1.25);
    const ph = Math.atan2(p[0], cy - p[1]);
    const r1 = 0.2 + 0.024 * Math.max(0, Math.cos(frac(ph * 4.5) * Math.PI * 2 - Math.PI) * 0.5 + 0.5) * (frac(ph * 4.5) > 0.2 && frac(ph * 4.5) < 0.8 ? 1 : 0);
    if (r < 0.075 || r > r1) return null;
    if (!gold) for (const f of flakes) if (f(p[0], p[1], p[2]) < 0) return null;
    const ri = Math.min(rows.length - 1, Math.floor(((r - 0.075) / (0.2 - 0.075)) * rows.length));
    const Rr = r > 0.2 ? rows[0] : rows[ri];
    let c = tone(Rr, n, 0.1);
    if (frac(((r - 0.075) / (0.2 - 0.075)) * rows.length) < 0.16) c = Rr.dk; // the string line between rows
    else if (frac((r * ph) / (3 * VS)) < 0.3) c = shd(Rr, c); // the gap between beads
    if (fr > 0.79) c = shd(Rr, c);
    void seed;
    return gold ? c : mix(c, tone(LIN, n, 0.05), 0.3); // faded into the linen
  };
}

function buildMummy(v: number, alpha: boolean): RigSpec {
  const J = mkJ(MUMMY_J, 1);
  const B = bodyF(J, { rib: 0.01, belly: 0.02 });
  const rb = new RBm(`mummy${alpha ? '_alpha' : ''}_v${v}`, VS);
  const R = alpha ? LIN : v === 1 ? LIN_RES : v === 2 ? LIN_GRY : LIN;
  const G = alpha ? EMB_R : EMB;
  const seed = 5 + v * 7 + (alpha ? 3 : 0);
  const stains: F[] = [ellF([0.06, 1.17, 0.13], [0.06, 0.08, 0.05]), ellF([-0.1, 0.96, 0.08], [0.07, 0.05, 0.07]), ellF([0.15, 0.62, 0.07], [0.05, 0.09, 0.05]), ellF([-0.24, 1.02, 0.05], [0.05, 0.08, 0.05]), ellF([0.02, 1.32, -0.13], [0.09, 0.07, 0.06]), ellF([-0.12, 0.3, 0.06], [0.05, 0.07, 0.06])];
  rb.pm('pelvis', undefined, J.P);
  rb.pm('torso', 'pelvis', J.W);
  const H = headBuild(rb, J, { mode: 'wrap', G, seed, L: R, stains, jawGap: v === 1 ? 1 : v === 2 ? 0 : -1, band: alpha || v === 2 ? GOLD : undefined });
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const a = armJ(J, s);
    rb.pm('arm_' + sd, 'torso', a.S);
    rb.pm('fore_' + sd, 'arm_' + sd, a.E);
  }
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    rb.pm('thigh_' + sd, 'pelvis', fx(J.H, s));
    rb.pm('shin_' + sd, 'thigh_' + sd, fx(J.K, s));
  }
  const tears: (Tear & { part: string })[] = [
    { part: 'torso', f: ellF([0.08, J.C[1] - 0.01, J.C[2] + 0.1], [0.06, 0.07, 0.07]), ribs: true },
    { part: 'thigh_r', f: ellF([-0.155, 0.68, 0.03], [0.045, 0.07, 0.06]) },
    { part: 'shin_l', f: ellF([0.13, 0.3, 0.07], [0.04, 0.05, 0.05]) },
    { part: 'fore_r', f: ellF(add(L3(J.Er, J.Wrr, 0.4), [0, 0, -0.03]), [0.035, 0.05, 0.035]) },
  ];
  wrappedBody(rb, J, B, { R, old: LIN_OLD, seed, stains, tears, over: v === 1 ? undefined : paintedCollar(J, seed, alpha), goldTips: alpha });
  const tor = rb.sc('torso');
  const heart = heartAmulet(tor, B, J, G);
  if (alpha) {
    // a raised gold collar over the painted one: hammered rows on the shoulders
    const cy = J.NB[1] + 0.005;
    rast(tor, [[-0.3, J.C[1] - 0.04, -0.05], [0.3, J.N[1], 0.3]], (x, y, z) => {
      const r = Math.hypot(x * 0.95, (y - cy) * 1.25);
      return Math.max(B.TF0(x, y, z) - REL - 0.017, Math.abs(r - 0.135) - 0.06, J.C[2] - 0.03 - z);
    }, (x, y, z, n) => {
      const r = Math.hypot(x * 0.95, (y - cy) * 1.25);
      const row = Math.floor((r - 0.075) / 0.024);
      if (frac((r - 0.075) / 0.024) < 0.2) return GOLD.dk;
      return row % 2 ? (frac(Math.atan2(x, cy - y) * (9 + row * 2)) < 0.2 ? LAPIS.dk : tone(LAPIS, n, 0.1)) : hammer(GOLD, tone(GOLD, n, 0.15), x, y, z, n, 0.03);
    }, flOf);
  }
  // ---- loose ends that sway (anim: bandage1-4)
  const P0 = H.wld([0.02, 0.07, -0.09]);
  looseStrip(rb, 'bandage1', 'head', [P0, add(P0, [0.01, -0.08, -0.045]), add(P0, [0, -0.19, -0.055]), add(P0, [0.02, -0.31, -0.045])], 0.046, R, seed + 1, [1, 0, 0], stains);
  const w0 = add(L3(J.E, J.Wr, 0.72), [0.034, 0, -0.012]);
  looseStrip(rb, 'bandage2', 'fore_l', [w0, add(w0, [0.012, -0.1, -0.022]), add(w0, [0.004, -0.2, -0.03]), add(w0, [0.016, -0.3, -0.02])], 0.04, R, seed + 2, [0, 0, 1], stains);
  const h0: V = [-0.15, J.P[1] - 0.03, 0.035];
  looseStrip(rb, 'bandage3', 'pelvis', [h0, [-0.17, 0.76, 0.045], [-0.176, 0.63, 0.035], [-0.17, 0.5, 0.055]], 0.05, R, seed + 3, [0, 0, 1], stains);
  const aR = armJ(J, -1);
  const a0 = add(L3(aR.S, aR.E, 0.35), [-0.04, 0, -0.025]);
  looseStrip(rb, 'bandage4', 'arm_r', [a0, add(a0, [-0.012, -0.09, -0.02]), add(a0, [-0.004, -0.17, -0.03]), add(a0, [-0.014, -0.25, -0.022])], 0.04, R, seed + 4, [0, 0, 1], stains);
  rb.sockM('heart', 'torso', add(heart, [0, 0, 0.012]));
  return finishRig(rb, J, H, 'mummy', { alpha, variant: v, radius: 0.36, eye: G, chest: heart, skip: /^bandage/, extra: { armor: true, weakPoint: 'heart' } });
}

// ====================================================================== BANDAGE WHIPPER
const WHIP_J: UJIn = { ...MUMMY_J, C: [0, 1.25, 0.02], S: [0.18, 1.4, 0.04], NB: [0, 1.425, 0.0], N: [0, 1.49, 0.085], Er: [-0.235, 1.105, 0.02], Wrr: [-0.29, 0.83, 0.1], hunch: 0.22 };

function buildWhipper(alpha: boolean): RigSpec {
  const J = mkJ(WHIP_J, 1.08);
  const B = bodyF(J, { rib: 0.01, belly: 0.02 });
  const rb = new RBm(`bandage_whipper${alpha ? '_alpha' : ''}`, VS);
  const R = alpha ? LIN : LIN_OLD, old = alpha ? LIN_OLD : LIN_RES;
  const G = alpha ? EMB_R : EMB;
  const seed = 43 + (alpha ? 5 : 0);
  const stains: F[] = [ellF([0.05, 1.3, 0.12], [0.07, 0.06, 0.05]), ellF([0.12, 0.98, 0.08], [0.06, 0.06, 0.06]), ellF([-0.1, 0.7, 0.06], [0.05, 0.08, 0.06]), ellF([0, 1.42, -0.14], [0.1, 0.07, 0.06])];
  rb.pm('pelvis', undefined, J.P);
  rb.pm('torso', 'pelvis', J.W);
  const H = headBuild(rb, J, { mode: 'wrap', G, seed, L: R, Lold: old, stains, jawGap: 1 });
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const a = armJ(J, s);
    rb.pm('arm_' + sd, 'torso', a.S);
    rb.pm('fore_' + sd, 'arm_' + sd, a.E);
  }
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    rb.pm('thigh_' + sd, 'pelvis', fx(J.H, s));
    rb.pm('shin_' + sd, 'thigh_' + sd, fx(J.K, s));
  }
  const tears: (Tear & { part: string })[] = [
    { part: 'torso', f: ellF([-0.07, J.C[1] - 0.03, J.C[2] + 0.1], [0.055, 0.065, 0.07]), ribs: true },
    { part: 'thigh_l', f: ellF([0.15, 0.74, 0.04], [0.045, 0.06, 0.06]) },
    { part: 'arm_l', f: ellF(add(L3(J.S, J.E, 0.55), [0.03, 0, 0.02]), [0.035, 0.045, 0.04]) },
  ];
  wrappedBody(rb, J, B, { R, old, seed, stains, tears, boneArmR: true, over: alpha ? paintedCollar(J, seed, true) : undefined });
  // ---- the lash arm: bare bone, the wraps torn off at the shoulder
  const aR = armJ(J, -1);
  const am = rb.sc('arm_r'), fo = rb.sc('fore_r');
  const hum = Un(0.012, [ellF(add(aR.S, [-0.01, 0, 0]), [0.034, 0.034, 0.036]), capF(aR.S, aR.E, 0.024, 0.02), ellF(add(aR.E, [0, 0.012, 0]), [0.032, 0.024, 0.028])]);
  rast(am, segBox(aR.S, aR.E, 0.08), hum, (x, y, z, n) => {
    const c = tone(BONE, n, 0.02);
    return frac(dot(sub([x, y, z], aR.S), nrm(sub(aR.E, aR.S))) / (3 * VS)) < 0.18 ? shd(BONE, c) : c;
  });
  const cuffU = helix(aR.E, aR.S, WT, -1, 9);
  const cuffT = (p: V) => dot(sub(p, aR.S), nrm(sub(aR.E, aR.S))) / Math.hypot(...sub(aR.E, aR.S));
  wrapPart(am, segBox(aR.S, aR.E, 0.1), (x, y, z) => Math.max(B.arm[1].up(x, y, z), cuffT([x, y, z]) - 0.22 - 0.08 * tri(Math.atan2(z - aR.S[2], x - aR.S[0]) * 1.6)), cuffU, { R, old, seed: seed + 9, stains });
  for (const t of [0.42, 0.58]) {
    const c = L3(aR.S, aR.E, t);
    rast(am, boxAround(c, 0.06), (x, y, z) => Math.max(Math.abs(Math.hypot(x - c[0], z - c[2]) - 0.023) - 0.006, Math.abs(y - c[1] - (x - c[0]) * 0.4) - 0.011), (_x, _y, _z, n) => shd(R, tone(R, n, 0.05)));
  }
  const ul = capF(add(aR.E, [0, -0.014, -0.022]), add(aR.Wr, [0, 0.004, -0.014]), 0.016, 0.012);
  const ra = capF(add(aR.E, [0.004, -0.012, 0.012]), add(aR.Wr, [0.002, 0, 0.014]), 0.0135, 0.016);
  rast(fo, segBox(aR.E, aR.Wr, 0.07), Un(0.006, [ul, ra, ellF(add(aR.E, [0, -0.004, -0.028]), [0.018, 0.022, 0.018]), ellF(aR.Wr, [0.024, 0.017, 0.022])]), (x, y, z, n) => {
    const c = tone(BONE, n, 0.02);
    return frac(dot(sub([x, y, z], aR.E), nrm(sub(aR.Wr, aR.E))) / (3 * VS)) < 0.18 ? shd(BONE, c) : c;
  });
  // the bone fist round the whip handle (the handle points forward and down, the lash leaves its tip)
  const dA = nrm(sub(aR.Wr, aR.E));
  const g = add(aR.Wr, mul(dA, 0.06));
  const ax = nrm([0.08, -0.4, 1]);
  const fst = fistF(g, ax, [-1, 0, 0.05], aR.Wr, 0.37);
  rast(fo, boxAround(g, 0.13), fst.f, (x, y, z, n) => {
    const c = tone(BONE, n, 0.04);
    return frac(dot(sub([x, y, z], g), ax) / (2.2 * VS)) < 0.22 ? shd(BONE, c) : c;
  });
  rast(fo, boxAround(g, 0.13), fst.tip, (_x, _y, _z, n) => tone(BONE, n, -0.2));
  // ---- the whip: a linen-bound handle, then a twisted bandage lash in four links to a frayed tip
  const wp = rb.pm('whip', 'fore_r', g);
  const hb = add(g, mul(ax, -0.045)), ht = add(g, mul(ax, 0.13));
  rast(wp, segBox(hb, ht, 0.04), capF(hb, ht, 0.017, 0.015), (x, y, z, n) => {
    const t = dot(sub([x, y, z], hb), ax);
    const c = tone(EBONY, n, 0.1);
    if (t > 0.155 || t < 0.006) return tone(BRASS, n, 0.15);
    return frac(t / (2 * VS) + Math.atan2(y - g[1], x - g[0]) / 6.28) < 0.4 ? tone(o2(R), n, 0.06) : c;
  }, flOf);
  const p1: V = [ht[0] - 0.025, 0.4, ht[2] + 0.07], p2: V = [ht[0] - 0.02, 0.035, ht[2] + 0.27], p3: V = [ht[0] + 0.05, 0.03, ht[2] + 0.68], p4: V = [ht[0] + 0.16, 0.036, ht[2] + 1.07];
  const links: [string, string, V[], number, number][] = [
    ['whip', 'fore_r', [ht, add(ht, [0.0, -0.08, 0.04]), add(L3(ht, p1, 0.6), [0.01, 0, 0.03]), p1], 0.0175, 0.016],
    ['whip2', 'whip', [p1, add(L3(p1, p2, 0.5), [0.0, 0, -0.01]), add(p2, [0, 0.05, -0.08]), p2], 0.016, 0.0145],
    ['whip3', 'whip2', [p2, add(L3(p2, p3, 0.5), [-0.02, 0.006, 0]), p3], 0.0145, 0.0125],
    ['whip4', 'whip3', [p3, add(L3(p3, p4, 0.5), [-0.01, 0.01, 0]), p4], 0.0125, 0.01],
  ];
  let twist = 0;
  for (const [name, parent, pts, r0, r1] of links) {
    const sc = name === 'whip' ? wp : rb.pm(name, parent, pts[0]);
    const lf = loft(pts, (t) => lerp(r0, r1, t), (t) => lerp(r0, r1, t), { n: 2, N: 28, ref: [1, 0, 0] });
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i], pts[i - 1]));
    const tw0 = twist;
    const last = name === 'whip4';
    rast(sc, bbox(pts, 0.05), last ? (x, y, z) => {
      const d = lf.f(x, y, z);
      const [t, u, vv] = lf.at(x, y, z);
      if (t > 0.86 && frac(Math.atan2(vv, u) / 2.09 + 0.1) < 0.35) return Math.max(d, 0.003); // the frayed tip splits in three
      return d;
    } : lf.f, (x, y, z, n) => {
      const [t, u, vv] = lf.at(x, y, z);
      const tw = frac((tw0 + t * len) / 0.045 + Math.atan2(vv, u) / (Math.PI * 2));
      const c = tone(R, n, 0.06);
      return soil(tw < 0.22 ? shd(R, c) : tw < 0.4 ? lit(R, c) : c, [x, y, z], stains, false);
    }, flOf);
    twist += len;
  }
  // ---- loose ends
  const P0 = H.wld([-0.02, 0.07, -0.09]);
  looseStrip(rb, 'bandage1', 'head', [P0, add(P0, [-0.01, -0.09, -0.045]), add(P0, [0, -0.22, -0.055]), add(P0, [-0.02, -0.36, -0.045])], 0.05, R, seed + 1, [1, 0, 0], stains);
  const w0 = add(L3(J.E, J.Wr, 0.7), [0.034, 0, -0.012]);
  looseStrip(rb, 'bandage2', 'fore_l', [w0, add(w0, [0.012, -0.1, -0.022]), add(w0, [0.004, -0.21, -0.03]), add(w0, [0.016, -0.32, -0.02])], 0.04, R, seed + 2, [0, 0, 1], stains);
  const s0 = add(aR.S, [-0.045, -0.05, -0.01]);
  looseStrip(rb, 'bandage3', 'arm_r', [s0, add(s0, [-0.015, -0.09, -0.02]), add(s0, [-0.006, -0.18, -0.03]), add(s0, [-0.02, -0.27, -0.02])], 0.045, R, seed + 3, [0, 0, 1], stains);
  const h0: V = [0.16, J.P[1] - 0.03, -0.02];
  looseStrip(rb, 'bandage4', 'pelvis', [h0, [0.18, 0.78, -0.01], [0.186, 0.66, -0.02], [0.18, 0.55, 0.0]], 0.05, R, seed + 4, [0, 0, 1], stains);
  const tor = rb.sc('torso');
  const heart = heartAmulet(tor, B, J, G);
  rb.sockM('heart', 'torso', add(heart, [0, 0, 0.012]));
  if (alpha) {
    // a nemes of gold and lapis stripes over the wrapped head
    const hat = rb.pm('hat', 'head', H.wld([0, 0.17, 0]));
    const S = H.S;
    const nem: F = (x, y, z) => {
      const cap = S.s0(x, y, z) - 0.03;
      const side = Math.max(Math.abs(x) - 0.105 - 0.05 * clamp((0.06 - y) / 0.14, 0, 1), -0.005 - z * 0.5 - 0.06, y - 0.16, -0.09 - y, Math.abs(z + 0.01) - 0.085);
      return smax(Math.min(cap, Math.max(side, -(Math.abs(x) - 0.078))), -(Math.max(Math.abs(x) - 0.072, -z + 0.035, y - 0.115)), 0.006);
    };
    rast(hat, H.box, H.L(nem), (x, y, z, n) => {
      const q = H.loc(x, y, z);
      if (q[1] > 0.112 && q[1] < 0.13 && q[2] > 0.04) return hammer(GOLD, tone(GOLD, n, 0.2), x, y, z, n, 0.04);
      return frac(q[1] / 0.026) < 0.5 ? flat(GOLD, n, 0.15) : frac(q[0] / (3 * VS)) < 0.34 ? LAPIS.sh : flat(LAPIS, n, 0.1);
    }, flOf);
  }
  return finishRig(rb, J, H, 'bandage_whipper', { alpha, radius: 0.34, eye: G, chest: heart, skip: /^(bandage|whip|hat)/, extra: { armor: true } });
}
const o2 = (R: Ramp) => (R === LIN ? LIN_OLD : LIN);

// ====================================================================== SAND HUSK
const HUSK_J: UJIn = { A: [0.11, 0.07, -0.025], K: [0.116, 0.475, 0.045], H: [0.096, 0.885, -0.01], P: [0, 0.92, -0.015], W: [0, 1.015, -0.025], C: [0, 1.255, 0.02], S: [0.178, 1.405, 0.035], NB: [0, 1.43, 0.0], N: [0, 1.495, 0.08], E: [0.222, 1.125, 0.0], Wr: [0.248, 0.875, 0.07], Er: [-0.225, 1.13, 0.01], Wrr: [-0.255, 0.885, 0.09], hunch: 0.24, pitch: 0.06, hsc: 1.22 };

/** a cloth layer over a body part: the body grown by th where on(p) holds */
function garment(sc: Sc, box: Box, body: F, th: number, on: (p: V) => boolean, paint: Paint) {
  rast(sc, box, (x, y, z) => body(x, y, z) - th, paint, flOf, (x, y, z) => on([x, y, z]));
}
/** a ragged hem: base height plus torn tatters round the body */
const hemY = (x: number, z: number, y0: number, amp: number, seed: number) => {
  const a = Math.atan2(x, z);
  const k = Math.floor(a * 3.2 + 10);
  return y0 + amp * tri(a * 3.2 + ihash(k, seed, 1) * 0.4) + amp * 0.8 * ihash(k, seed, 2);
};
/** cloth: plane tone, a weave, stitched seams and worn folds */
function clothC(R: Ramp, n: V, p: V, o: { stripe?: number; twill?: boolean; seam?: (p: V) => number }): number {
  const c = tone(R, n, 0.04);
  const [a, b] = faceUV(p[0], p[1], p[2], n);
  if (o.seam) {
    const s = o.seam(p);
    if (s < 0.6 * VS) return frac(p[1] / (3 * VS)) < 0.62 ? lit(R, c) : shd(R, c);
  }
  if (o.twill) return frac((a + b) / (3 * VS)) < 0.34 ? shd(R, c) : c;
  if (o.stripe && frac(a / (o.stripe * VS)) < 1 / o.stripe) return lit(R, c);
  const w = frac(b / (4 * VS) + Math.floor(a / (2 * VS)) * 0.5) < 0.25;
  return w ? shd(R, c) : c;
}
/** a rope: twisted strands */
function ropeAlong(sc: Sc, pts: V[], r: number) {
  const lf = loft(pts, () => r, () => r, { n: 2, N: 40 });
  rast(sc, bbox(pts, r + 0.02), lf.f, (x, y, z, n) => {
    const [t, u, vv] = lf.at(x, y, z);
    const tw = frac(t * 60 + Math.atan2(vv, u) / (Math.PI * 2));
    const c = tone(ROPE, n, 0.08);
    return tw < 0.3 ? shd(ROPE, c) : tw > 0.75 ? lit(ROPE, c) : c;
  });
}

function buildHusk(v: number, alpha: boolean): RigSpec {
  const J = mkJ(HUSK_J, 1);
  const B = bodyF(J, { rib: 0.013, belly: 0.026, tendon: 0.0115 });
  const rb = new RBm(`husk${alpha ? '_alpha' : ''}_v${v}`, VS);
  const SK = alpha ? HIDE_A : HIDE;
  const G = alpha ? EMB_R : EMB_H;
  const seed = alpha ? 31 : 7 + v * 13;
  const pel = rb.pm('pelvis', undefined, J.P);
  const tor = rb.pm('torso', 'pelvis', J.W);
  const H = headBuild(rb, J, { mode: 'hide', G, seed, skin: SK, tear: v === 0 && !alpha ? [[0.045, 0.13, 0.01], [0.032, 0.03, 0.04]] : v === 2 ? [[-0.03, 0.15, -0.03], [0.04, 0.03, 0.04]] : undefined, hair: v === 1 && !alpha, goldTooth: v === 0 && !alpha });
  const arms: { up: Sc; fo: Sc }[] = [], legs: { th: Sc; sh: Sc }[] = [];
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const a = armJ(J, s);
    arms.push({ up: rb.pm('arm_' + sd, 'torso', a.S), fo: rb.pm('fore_' + sd, 'arm_' + sd, a.E) });
  }
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    legs.push({ th: rb.pm('thigh_' + sd, 'pelvis', fx(J.H, s)), sh: rb.pm('shin_' + sd, 'thigh_' + sd, fx(J.K, s)) });
  }
  // ---- the trunk: hide over the ribs; the left flank split open on the ribs, sinew strung across
  const flank = v === 2 && !alpha ? null : ellF([0.115, J.C[1] - 0.035, J.C[2] + 0.02], [0.06, 0.085, 0.1]);
  const TFt: F = flank ? (x, y, z) => {
    const d = B.TF(x, y, z);
    const fl = flank(x, y, z);
    if (fl > 0.004 || d > 0.03) return d;
    const p: V = [x, y, z];
    return d + 0.012 + 0.03 * B.ribM(p) * sstep(0.2, 0.7, tri(B.ribU(p)));
  } : B.TF;
  const trunkBox: Box = [[-0.32, J.W[1] - 0.12, -0.26], [0.32, J.N[1] + 0.05, 0.3]];
  rast(tor, trunkBox, TFt, (x, y, z, n) => {
    const p: V = [x, y, z];
    if (flank) {
      const fl = flank(x, y, z);
      if (fl < 0.004) {
        if (fl > -0.008) return SK.dk; // the torn lip
        const g = tri(B.ribU(p));
        return g > 0.5 ? 0x24100a : tone(BONE, n, 0.0); // rib crests, the dark cavity between
      }
      if (fl < 0.014) return lit(SK, tone(SK, n, 0.05)); // the curled edge of the hide
    }
    if (B.ribM(p) > 0.3) {
      const g = tri(B.ribU(p));
      const c = tone(SK, n, 0.06);
      if (g > 0.66) return shd(SK, c);
      if (g < 0.18) return lit(SK, c);
    }
    return hideC(SK, n, p, B, y + 0.25 * Math.abs(x));
  }, flOf);
  if (flank) {
    // sinew strung across the split
    const c0: V = [0.15, J.C[1] - 0.035, J.C[2] + 0.04];
    for (let i = 0; i < 3; i++) {
      const a: V = add(c0, [-0.01 + i * 0.012, 0.065, -0.02 + i * 0.025]), b: V = add(c0, [0.008 - i * 0.01, -0.07, 0.01 + i * 0.02]);
      const m = add(L3(a, b, 0.5), [0.012, 0, 0.0]);
      const lf = loft([a, m, b], () => 0.0068, () => 0.0058, { n: 2, N: 16 });
      rast(tor, bbox([a, b], 0.04), lf.f, (_x, _y, _z, n) => (i === 1 ? lit(SINEW, tone(SINEW, n)) : tone(SINEW, n, 0.05)));
    }
  }
  rast(pel, [[-0.28, J.P[1] - 0.2, -0.22], [0.28, J.W[1] + 0.06, 0.2]], B.PF, (x, y, z, n) => hideC(SK, n, [x, y, z], B, y));
  // ---- limbs: hide over the bones (v2: the right forearm stripped to the bone)
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const Hs = fx(J.H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    const lg = B.leg[i];
    const ax = (a: V, b: V) => (p: V) => dot(sub(p, a), nrm(sub(b, a)));
    const tA = ax(Hs, Ks), sA = ax(Ks, As);
    rast(legs[i].th, segBox(Hs, Ks, 0.13), lg.th, (x, y, z, n) => hideC(SK, n, [x, y, z], B, tA([x, y, z])), flOf);
    rast(legs[i].sh, segBox(Ks, add(As, [0, -0.02, 0]), 0.11), lg.sh, (x, y, z, n) => hideC(SK, n, [x, y, z], B, sA([x, y, z])), flOf);
    rast(legs[i].sh, [add(As, [-0.12, -0.08, -0.12]), add(As, [0.12, 0.08, 0.28])], lg.ft, (x, y, z, n) => {
      const c = hideC(SK, n, [x, y, z], B, z * 0.8 + y * 0.6);
      return y < 0.03 ? mix(c, DUST, 0.3) : c;
    }, flOf);
    const { S: Sa, E, Wr } = armJ(J, s);
    const uA = ax(Sa, E), fA = ax(E, Wr);
    rast(arms[i].up, segBox(Sa, E, 0.1), B.arm[i].up, (x, y, z, n) => hideC(SK, n, [x, y, z], B, uA([x, y, z])), flOf);
    const stripped = v === 2 && s < 0 && !alpha;
    if (stripped) {
      const ul = capF(add(E, [0, -0.014, -0.02]), add(Wr, [0, 0.004, -0.013]), 0.0125, 0.0095);
      const ra = capF(add(E, [0.004, -0.012, 0.012]), add(Wr, [0.002, 0, 0.013]), 0.0105, 0.013);
      const cuff = (p: V) => fA(p) < 0.05 + 0.02 * tri(Math.atan2(p[2] - E[2], p[0] - E[0]) * 1.6);
      rast(arms[i].fo, segBox(E, Wr, 0.07), (x, y, z) => (cuff([x, y, z]) ? B.arm[i].fo(x, y, z) : Un(0.006, [ul, ra, ellF(Wr, [0.024, 0.017, 0.022])])(x, y, z)), (x, y, z, n) => {
        const p: V = [x, y, z];
        if (cuff(p)) return fA(p) > 0.04 ? SK.dk : hideC(SK, n, p, B, fA(p));
        const c = tone(BONE, n, 0.02);
        return frac(fA(p) / (3 * VS)) < 0.18 ? shd(BONE, c) : c;
      }, flOf);
    } else rast(arms[i].fo, segBox(E, Wr, 0.085), B.arm[i].fo, (x, y, z, n) => hideC(SK, n, [x, y, z], B, fA([x, y, z])), flOf);
    // the claw hand: hide over the knuckles, tendons standing on the back, long dark nails
    const hn = handOpen(Wr, add(sub(Wr, E), [0, 0, 0.05]), s, { curl: 1.5, spread: 1.25, k: 1.2, claw: 0.012 });
    rast(arms[i].fo, boxAround(add(Wr, [0, -0.1, 0.02]), 0.17), hn.f, (x, y, z, n) => {
      if (hn.nail(x, y, z) < 0.002) return tone(alpha ? EBONY : { ...EBONY, base: 0x4a3626, lt: 0x5e4834 }, n, 0.1);
      const q = hn.loc(x, y, z);
      if (stripped) {
        const c = tone(BONE, n, 0.02);
        return frac(q[1] / (2.2 * VS)) < 0.2 ? shd(BONE, c) : c;
      }
      const c = tone(SK, n, 0.06);
      if (q[1] < 0.08 && q[2] < -0.004 && frac(q[0] / 0.0168 + 0.3) < 0.3) return lit(SK, c); // tendons on the back of the hand
      return frac(q[1] / (2.6 * VS)) < 0.2 ? shd(SK, c) : c;
    }, flOf);
  }
  // ---- trousers: torn canvas over the hips and thighs, a ragged hem, a patch, the knee worn through
  const hem = v === 2 ? 0.44 : 0.3;
  const kneeHole = v === 0 ? ellF([0.125, 0.47, 0.08], [0.04, 0.045, 0.05]) : null;
  const patch = ellF([-0.15, 0.7, 0.04], [0.045, 0.06, 0.06]);
  const seam = (p: V) => Math.abs(Math.abs(p[0]) - 0.15 - (p[1] - 0.7) * 0.06);
  const trs: Paint = (x, y, z, n) => {
    const p: V = [x, y, z];
    if (!alpha && v !== 1 && patch(x, y, z) < 0) return patch(x, y, z) > -0.006 ? (frac((x + y + z) / (2 * VS)) < 0.5 ? ROPE.lt : RUST.sh) : clothC(RUST, n, p, {});
    const c = clothC(alpha ? { ...TRS, base: 0x463c30 } : TRS, n, p, { twill: true, seam });
    return y < 0.3 ? mix(c, DUST, 0.25) : c;
  };
  garment(pel, [[-0.3, J.P[1] - 0.22, -0.24], [0.3, J.W[1] + 0.02, 0.22]], B.PF, 0.016, (p) => p[1] < J.W[1] - 0.005, trs);
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const Hs = fx(J.H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    garment(legs[i].th, segBox(Hs, Ks, 0.15), B.leg[i].th, 0.017, (p) => !kneeHole || s < 0 || kneeHole(p[0], p[1], p[2]) > 0, trs);
    garment(legs[i].sh, segBox(Ks, As, 0.13), (x, y, z) => smin(B.leg[i].sh(x, y, z), capF(Ks, As, 0.055, 0.05)(x, y, z), 0.02), 0.012, (p) => p[1] > hemY(p[0] - Ks[0], p[2] - Ks[2], hem, 0.05, seed + i) && (!kneeHole || s < 0 || kneeHole(p[0], p[1], p[2]) > 0), trs);
  }
  // the rope belt with a knot and a hanging end
  {
    const y = J.W[1] - 0.01;
    const pts: V[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = 0.006 * Math.sin(a * 7 + seed);
      pts.push([Math.sin(a) * (0.128 + r), y + 0.006 * Math.sin(a * 3), J.P[2] - 0.01 + Math.cos(a) * (0.1 + r)]);
    }
    ropeAlong(pel, pts, 0.0105);
    const k0: V = [0.07, y - 0.01, frontZ(B.PF, 0.07, y - 0.01, -0.03) + 0.01];
    rast(pel, boxAround(k0, 0.05), ellF(k0, [0.017, 0.015, 0.014]), (_x, _y, _z, n) => shd(ROPE, tone(ROPE, n, 0.1)));
    ropeAlong(pel, [k0, add(k0, [0.012, -0.06, 0.012]), add(k0, [0.004, -0.13, 0.014])], 0.0085);
  }
  // ---- garments by variant
  if (v === 0 && !alpha) {
    // a torn rust work shirt: open down the front, one sleeve to the elbow, the other torn off, holes
    const holes = [ellF([-0.08, J.C[1] - 0.06, -0.12], [0.04, 0.035, 0.06]), ellF([0.06, J.C[1] + 0.09, -0.12], [0.03, 0.03, 0.06]), ellF([-0.1, J.C[1] + 0.05, 0.1], [0.025, 0.03, 0.06])];
    const open = (p: V) => p[2] > J.C[2] && Math.abs(p[0] + 0.012) < 0.03 + 0.28 * Math.max(0, p[1] - (J.W[1] + 0.03)) * (p[1] > J.C[1] ? 0.55 : 1);
    const on = (p: V) => {
      if (p[1] < hemY(p[0], p[2], J.W[1] - 0.03, 0.035, seed) || p[1] > J.NB[1] + 0.012) return false;
      if (open(p) || (flank && flank(p[0], p[1], p[2]) < 0.03)) return false;
      for (const h of holes) if (h(p[0], p[1], p[2]) < 0) return false;
      return true;
    };
    const shirt: Paint = (x, y, z, n) => {
      const p: V = [x, y, z];
      for (const h of holes) if (h(x, y, z) < 0.008) return RUST.dk;
      const c = clothC(RUST, n, p, { stripe: 4, seam: (q) => Math.abs(Math.hypot(q[0], q[1] - J.NB[1] + 0.02) - 0.15) + (q[2] > J.C[2] ? 1 : 0) });
      return y < J.W[1] + 0.02 ? mix(c, DUST, 0.15) : c;
    };
    garment(tor, trunkBox, B.TF0, 0.014, on, shirt);
    // the button placket and three horn buttons on the left edge of the opening
    for (let i = 0; i < 3; i++) {
      const y = J.W[1] + 0.1 + i * 0.075;
      const x = 0.032 + 0.28 * Math.max(0, y - (J.W[1] + 0.03)) * (y > J.C[1] ? 0.55 : 1) - 0.012 + 0.012;
      const bp: V = [x, y, frontZ(B.TF0, x, y, -0.017) + 0.003];
      rast(tor, boxAround(bp, 0.03), ellF(bp, [0.0095, 0.0095, 0.006]), (bx, by) => (Math.hypot(bx - bp[0], by - bp[1]) < 0.004 ? IVR.sh : IVR.lt));
    }
    const aL = armJ(J, 1), aRr = armJ(J, -1);
    const uL = (p: V) => dot(sub(p, aL.S), nrm(sub(aL.E, aL.S))) / Math.hypot(...sub(aL.E, aL.S));
    const uR = (p: V) => dot(sub(p, aRr.S), nrm(sub(aRr.E, aRr.S))) / Math.hypot(...sub(aRr.E, aRr.S));
    garment(arms[0].up, segBox(aL.S, aL.E, 0.12), B.arm[0].up, 0.014, (p) => uL(p) < 0.12 + 0.1 * tri(Math.atan2(p[2] - aL.S[2], p[0] - aL.S[0]) * 1.4), shirt);
    garment(arms[1].up, segBox(aRr.S, aRr.E, 0.12), B.arm[1].up, 0.015, (p) => uR(p) < 0.82 + 0.1 * tri(Math.atan2(p[2] - aRr.S[2], p[0] - aRr.S[0]) * 1.4 + 0.3), shirt);
  }
  if (v === 1 && !alpha) {
    // a ragged duster: shoulders and long sleeves, open over the ribs, the skirt the swaying `coat`
    const on = (p: V) => {
      if (p[1] > J.NB[1] + 0.01) return false;
      if (p[2] > J.C[2] - 0.02 && Math.abs(p[0]) < 0.075 + 0.25 * Math.max(0, J.C[1] + 0.05 - p[1])) return false;
      if (flank && flank(p[0], p[1], p[2]) < 0.025 && p[2] > J.C[2] - 0.04) return false;
      return true;
    };
    const dPaint: Paint = (x, y, z, n) => {
      const p: V = [x, y, z];
      const c = clothC(DUSTER, n, p, { twill: true, seam: (q) => Math.abs(Math.abs(q[0]) - 0.13) + (q[2] > 0 ? 1 : 0) });
      return c;
    };
    garment(tor, trunkBox, B.TF0, 0.016, on, dPaint);
    // lapels
    for (const s of [1, -1]) {
      const lp = (y: number) => s * (0.075 + 0.25 * Math.max(0, J.C[1] + 0.05 - y));
      rast(tor, trunkBox, (x, y, z) => Math.max(B.TF0(x, y, z) - 0.028, Math.abs(x - lp(y) - s * 0.018) - 0.02, y - J.NB[1], J.W[1] + 0.02 - y, J.C[2] - z), (_x, y, _z, n) => (y > J.C[1] + 0.1 ? DUSTER.sh : shd(DUSTER, tone(DUSTER, n, 0.1))));
    }
    for (const s of [1, -1]) {
      const i = s > 0 ? 0 : 1;
      const a = armJ(J, s);
      const fu = (p: V) => dot(sub(p, a.E), nrm(sub(a.Wr, a.E))) / Math.hypot(...sub(a.Wr, a.E));
      garment(arms[i].up, segBox(a.S, a.E, 0.12), B.arm[i].up, 0.017, () => true, dPaint);
      garment(arms[i].fo, segBox(a.E, a.Wr, 0.1), (x, y, z) => smin(B.arm[i].fo(x, y, z), capF(a.E, a.Wr, 0.045, 0.042)(x, y, z), 0.02), 0.014, (p) => fu(p) < 0.78 + 0.12 * tri(Math.atan2(p[2] - a.E[2], p[0] - a.E[0]) * 1.5), dPaint);
    }
    const coat = rb.pm('coat', 'pelvis', [0, J.W[1] + 0.02, J.W[2] - 0.08]);
    const sk: F = (x, y, z) => {
      const t = clamp((J.W[1] + 0.02 - y) / 0.6, 0, 1);
      const rx = 0.15 + 0.07 * t, rz = 0.12 + 0.07 * t, cz = J.P[2] - 0.02 - 0.03 * t;
      const ring = Math.abs(Math.hypot(x / rx, (z - cz) / rz) - 1) * rz - 0.011;
      return Math.max(ring, y - J.W[1] - 0.02, 0.42 - y, z - cz - (0.04 + 0.5 * rz) + Math.abs(x) * 0.0, -(Math.abs(x) - 0.012) * (z < cz ? 1 : 0) - 0.0);
    };
    rast(coat, [[-0.3, 0.38, -0.32], [0.3, J.W[1] + 0.05, 0.2]], sk, (x, y, z, n) => {
      const c = clothC(DUSTER, n, [x, y, z], { twill: true });
      return y < 0.5 ? mix(c, DUST, 0.22) : c;
    }, flOf, (x, y, z) => y > hemY(x, z - J.P[2], 0.42, 0.06, seed + 4) && !(z < J.P[2] - 0.05 && Math.abs(x) < 0.012 + (J.W[1] - 0.2 - y) * 0.1));
  }
  if (v === 2 && !alpha) {
    // a bandolier from the right shoulder to the left hip: leather, cartridge loops, brass rounds
    const a: V = [-0.17, J.S[1] + 0.02, 0], b: V = [0.15, J.W[1] - 0.05, 0];
    const dir = nrm([b[0] - a[0], b[1] - a[1], 0]);
    const across = (p: V) => (p[0] - a[0]) * -dir[1] + (p[1] - a[1]) * dir[0];
    const alongB = (p: V) => (p[0] - a[0]) * dir[0] + (p[1] - a[1]) * dir[1];
    rast(tor, trunkBox, (x, y, z) => Math.max(B.TF(x, y, z) - 0.016, Math.abs(across([x, y, z])) - 0.026), (x, y, z, n) => {
      const p: V = [x, y, z];
      const c = tone(LEATH, n, 0.06);
      if (Math.abs(Math.abs(across(p)) - 0.021) < 0.004) return shd(LEATH, c);
      if (z > -0.02 && frac(alongB(p) / (2.4 * VS)) < 0.45 && Math.abs(across(p)) < 0.016) return tone(BRASS, n, 0.15);
      return c;
    }, flOf);
    rast(tor, trunkBox, (x, y, z) => Math.max(B.TF(x, y, z) - 0.024, Math.abs(across([x, y, z])) - 0.014, -z - 0.02, frac(alongB([x, y, z]) / (2.4 * VS)) > 0.5 ? 1 : -1), (_x, _y, _z, n) => tone(BRASS, n, 0.15), flOf);
  }
  if (alpha) {
    // ---- the alpha: a horned bone crown, bone spurs, a tattered oxblood cloak
    const crown = rb.pm('bone_crown', 'head', H.wld([0, 0.16, 0]));
    const S = H.S;
    const horns: F[] = [];
    const ridges: { lf: ReturnType<typeof loft>; len: number }[] = [];
    for (const s of [1, -1]) {
      const pts: V[] = [[s * 0.05, 0.13, 0.04], [s * 0.1, 0.17, 0.02], [s * 0.13, 0.24, -0.02], [s * 0.12, 0.31, -0.06], [s * 0.09, 0.35, -0.04]].map((q) => H.wld(q as V));
      const lf = loft(pts, (t) => lerp(0.028, 0.004, Math.pow(t, 0.9)), (t) => lerp(0.03, 0.004, Math.pow(t, 0.9)), { n: 2, N: 32 });
      horns.push(lf.f);
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i], pts[i - 1]));
      ridges.push({ lf, len });
    }
    for (let i = 0; i < 5; i++) {
      const z = 0.07 - i * 0.04;
      const b = [0, Math.sqrt(Math.max(0, 1 - ((z + 0.006) / 0.093) ** 2)) * 0.079 + 0.096, z] as V;
      const tip = add(b, [0, 0.035 - Math.abs(i - 1.5) * 0.006, -0.012]);
      horns.push(capF(H.wld(b), H.wld(tip), 0.0115, 0.002));
    }
    void S;
    const hf = Un(0.008, horns);
    rast(crown, [add(J.N, [-0.3, 0.05, -0.3]), add(J.N, [0.3, 0.55, 0.25])], hf, (x, y, z, n) => {
      for (const r of ridges) {
        if (r.lf.f(x, y, z) < 0.006) {
          const [t] = r.lf.at(x, y, z);
          const c = tone(BONE, n, 0.04);
          if (t > 0.8) return shd(BONE, shd(BONE, c));
          return frac((t * r.len) / (3 * VS)) < 0.3 ? shd(BONE, c) : c; // annulations
        }
      }
      return tone(BONE, n, 0.06);
    });
    // spurs: from the shoulders, the elbows and the knees
    for (const s of [1, -1]) {
      const i = s > 0 ? 0 : 1;
      const a = armJ(J, s);
      const sp = (sc: Sc, b: V, d: V, len: number, r: number) => rast(sc, boxAround(add(b, mul(d, len * 0.5)), len * 0.6 + 0.03), capF(b, add(b, mul(nrm(d), len)), r, 0.002), (x, y, z, n) => {
        const t = dot(sub([x, y, z], b), nrm(d)) / len;
        const c = tone(BONE, n, 0.05);
        return t > 0.75 ? shd(BONE, c) : frac(t * 5) < 0.18 ? shd(BONE, c) : c;
      });
      sp(arms[i].up, add(a.S, [s * 0.03, 0.035, -0.01]), [s * 0.5, 1, -0.3], 0.09, 0.016);
      sp(arms[i].up, add(a.S, [s * 0.045, 0.01, -0.035]), [s * 0.8, 0.5, -0.5], 0.065, 0.012);
      sp(arms[i].fo, add(a.E, [0, -0.01, -0.03]), [s * 0.2, 0.15, -1], 0.08, 0.014);
      sp(legs[i].sh, add(fx(J.K, s), [0, 0.0, 0.05]), [s * 0.15, 0.25, 1], 0.06, 0.013);
    }
    // the cloak: a mantle over the shoulders clasped with a bone pin, the drape the swaying `coat`
    const mantle = (p: V) => p[1] > J.C[1] + 0.02 + 0.06 * tri(Math.atan2(p[0], p[2]) * 2.2) && p[1] < J.N[1] - 0.04 && !(p[2] > J.C[2] && Math.abs(p[0]) < 0.06);
    const cpaint: Paint = (x, y, z, n) => {
      const p: V = [x, y, z];
      const c = clothC(CLOAK, n, p, {});
      return Math.abs(y - (J.C[1] + 0.04)) < 0.008 ? lit(CLOAK, c) : c;
    };
    garment(tor, trunkBox, B.TF0, 0.02, mantle, cpaint);
    for (const s of [1, -1]) garment(arms[s > 0 ? 0 : 1].up, segBox(armJ(J, s).S, armJ(J, s).E, 0.1), B.arm[s > 0 ? 0 : 1].up, 0.02, (p) => p[1] > J.S[1] - 0.07 + 0.03 * tri(p[2] * 18), cpaint);
    const pin: V = [0.0, J.C[1] + 0.1, frontZ(B.TF0, 0, J.C[1] + 0.1, -0.025) + 0.01];
    rast(tor, boxAround(pin, 0.06), capF(add(pin, [-0.04, 0.008, 0]), add(pin, [0.04, -0.008, 0]), 0.009, 0.006), (_x, _y, _z, n) => tone(BONE, n, 0.1));
    const coat = rb.pm('coat', 'torso', [0, J.S[1] - 0.01, J.C[2] - 0.12]);
    const zb = (y: number) => J.C[2] - 0.135 - 0.2 * clamp((J.S[1] - y) / 1.0, 0, 1) - 0.06 * clamp((J.C[1] - y) / 0.4, 0, 1);
    const hw = (y: number) => 0.17 + 0.12 * clamp((J.S[1] - y) / 1.0, 0, 1);
    const drape: F = (x, y, z) => {
      const fold = 0.014 * Math.sin(x * 60);
      return Math.max(Math.abs(z - zb(y) - fold - 0.06 * (x / hw(y)) ** 2) - 0.012, Math.abs(x) - hw(y), y - J.S[1] + 0.01, 0.28 - y);
    };
    rast(coat, [[-0.35, 0.25, -0.55], [0.35, J.S[1] + 0.02, 0.1]], drape, (x, y, z, n) => {
      const c = clothC(CLOAK, n, [x, y, z], {});
      const f = frac(x * 60 / (Math.PI * 2));
      const cc = f < 0.2 ? shd(CLOAK, c) : f > 0.45 && f < 0.6 ? lit(CLOAK, c) : c;
      if (y < 0.46 && y > 0.42) return frac(x / (3 * VS)) < 0.5 ? CARN.sh : GOLD.sh; // a faded border band
      return y < 0.5 ? mix(cc, DUST, 0.2) : cc;
    }, flOf, (x, y, z) => y > hemY(x, z + 0.3, 0.28, 0.08, seed + 9) && (y > 0.7 || ihash(Math.floor(x / 0.05), 3, seed) > 0.22 || y > 0.38));
  }
  // dust and a little sand on the feet
  return finishRig(rb, J, H, 'husk', { alpha, variant: v, radius: 0.33, eye: G, chest: [0, J.C[1] + 0.05, J.C[2] + 0.12], skip: /^(coat|bone_crown)/ });
}

// ====================================================================== CURSE PRIEST
const PRIEST_J: UJIn = { A: [0.105, 0.07, -0.01], K: [0.11, 0.48, 0.03], H: [0.095, 0.89, -0.005], P: [0, 0.925, -0.01], W: [0, 1.02, -0.015], C: [0, 1.265, 0.0], S: [0.178, 1.425, 0.0], NB: [0, 1.445, -0.012], N: [0, 1.505, 0.03], E: [0.205, 1.14, -0.025], Wr: [0.225, 0.885, 0.035], Er: [-0.215, 1.15, -0.01], Wrr: [-0.245, 0.99, 0.2], hunch: 0.08, pitch: -0.03, hsc: 1.22 };

/** leopard pelt: rosettes (a broken ring of spots round a darker centre) on a staggered grid */
function rosette(a: number, b: number): number {
  const cw = 6 * VS, row = Math.floor(b / cw);
  const A = a / cw + (row & 1) * 0.5 + ihash(row, 3, 1) * 0.3;
  const ci = Math.floor(A);
  const fa = (A - ci - 0.5) * cw, fb = (b / cw - row - 0.5) * cw;
  const r = Math.hypot(fa, fb) / VS;
  const ang = Math.atan2(fb, fa) + ihash(ci, row, 7) * 6.28;
  if (r < 1.15) return 1;
  if (r < 2.5 && frac((ang * 5) / 6.283) > 0.24) return 3;
  return 0;
}
function leoC(n: V, a: number, b: number): number {
  const k = rosette(a, b);
  const c = tone(LEO, n, 0.08);
  if (k === 3) return ROS;
  if (k === 1) return shd(LEO, c);
  return locks(a, b, VS, 4, 7) === 2 ? lit(LEO, c) : c;
}

function buildPriest(alpha: boolean): RigSpec {
  const J = mkJ(PRIEST_J, 1.04);
  const B = bodyF(J, { rib: 0.012, belly: 0.022 });
  const rb = new RBm(`curse_priest${alpha ? '_alpha' : ''}`, VS);
  const G = MOON;
  const seed = 61 + (alpha ? 4 : 0);
  const stains: F[] = [ellF([0.15, 0.62, 0.06], [0.05, 0.07, 0.05]), ellF([-0.24, 1.1, 0.0], [0.04, 0.07, 0.05])];
  const pel = rb.pm('pelvis', undefined, J.P);
  const tor = rb.pm('torso', 'pelvis', J.W);
  const H = headBuild(rb, J, { mode: 'bone', G, seed, kohl: true });
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const a = armJ(J, s);
    rb.pm('arm_' + sd, 'torso', a.S);
    rb.pm('fore_' + sd, 'arm_' + sd, a.E);
  }
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    rb.pm('thigh_' + sd, 'pelvis', fx(J.H, s));
    rb.pm('shin_' + sd, 'thigh_' + sd, fx(J.K, s));
  }
  // ---- the body: a dried bare chest over the ribs, wrapped limbs, a wrapped neck
  const trunkBox: Box = [[-0.32, J.W[1] - 0.12, -0.26], [0.34, J.N[1] + 0.05, 0.3]];
  const neckSt = bands([0, 1, 0.2], 0.05, seed);
  rast(tor, trunkBox, B.TF, (x, y, z, n) => {
    const p: V = [x, y, z];
    if (y > J.NB[1] - 0.025) {
      const [k, fr, s] = neckSt(p);
      return linenC(LIN, LIN_OLD, n, k, fr, s, seed);
    }
    if (B.ribM(p) > 0.3) {
      const g = tri(B.ribU(p));
      const c = tone(FLESH, n, 0.1);
      if (g > 0.66) return shd(FLESH, c);
      if (g < 0.2) return lit(FLESH, c);
    }
    return fleshC(FLESH, n, p, null);
  }, flOf);
  // a broad collar of turquoise and gold rows with a silver crescent pectoral
  const cy = J.NB[1] + 0.005;
  rast(tor, trunkBox, (x, y, z) => {
    const r = Math.hypot(x * 0.95, (y - cy) * 1.25);
    return Math.max(B.TF0(x, y, z) - 0.014, Math.abs(r - 0.105) - 0.032, J.C[2] - 0.03 - z);
  }, (x, y, z, n) => {
    const r = Math.hypot(x * 0.95, (y - cy) * 1.25);
    const row = Math.floor((r - 0.073) / 0.016);
    if (frac((r - 0.073) / 0.016) < 0.22) return GOLD.dk;
    if (row % 2 === 1) return frac(Math.atan2(x, cy - y) * 11) < 0.2 ? TURQ.dk : tone(TURQ, n, 0.1);
    return hammer(GOLD, tone(GOLD, n, 0.15), x, y, z, n, 0.03);
  }, flOf);
  const pc: V = [0, J.C[1] + 0.02, frontZ(B.TF0, 0, J.C[1] + 0.02, -0.01) + 0.008];
  rast(tor, boxAround(pc, 0.07), (x, y, z) => Math.max(Math.abs(Math.hypot(x, y - pc[1] - 0.012) - 0.034) - 0.009, Math.abs(z - pc[2]) - 0.007, y - pc[1] - 0.01), (_x, _y, _z, n) => tone(SILV, n, 0.15), flOf);
  rast(tor, boxAround(pc, 0.07), ellF(add(pc, [0, 0.012, 0.002]), [0.016, 0.016, 0.007]), (x, y) => (Math.hypot(x, y - pc[1] - 0.016) < 0.006 ? G.core : G.hi), GLOW);
  // the leopard sash: from the left shoulder across to the right hip, round the back
  const sa: V = [0.17, 1.46 * 1.04, 0], sb: V = [-0.16, 0.95 * 1.04, 0];
  const sd = nrm([sb[0] - sa[0], sb[1] - sa[1], 0]);
  const acr = (p: V) => (p[0] - sa[0]) * -sd[1] + (p[1] - sa[1]) * sd[0];
  const alo = (p: V) => (p[0] - sa[0]) * sd[0] + (p[1] - sa[1]) * sd[1];
  const SW = 0.056;
  const sash = (body: F): F => (x, y, z) => Math.max(body(x, y, z) - 0.018, Math.abs(acr([x, y, z])) - SW, J.W[1] - 0.06 - y);
  const sashP: Paint = (x, y, z, n) => {
    const p: V = [x, y, z];
    const e = SW - Math.abs(acr(p));
    if (e < 0.008) return frac(alo(p) / (2 * VS)) < 0.5 ? GOLD.base : GOLD.sh; // the braided gold edging
    return leoC(n, alo(p) + (z < 0 ? 0.37 : 0), acr(p));
  };
  rast(tor, trunkBox, sash(B.TF0), sashP, flOf);
  rast(pel, [[-0.3, J.P[1] - 0.2, -0.24], [0.3, J.W[1] + 0.06, 0.24]], sash((x, y, z) => B.PF(x, y, z) - 0.03), sashP, flOf);
  for (const s of [1, -1]) rast(rb.sc(s > 0 ? 'arm_l' : 'arm_r'), segBox(armJ(J, s).S, armJ(J, s).E, 0.1), (x, y, z) => (s > 0 ? Math.max(B.arm[0].up(x, y, z) - 0.018, Math.abs(acr([x, y, z])) - SW, J.S[1] - 0.06 - y) : 1), sashP, flOf);
  // the pelt's hanging forepaw at the left shoulder front
  {
    const p0: V = [0.13, J.C[1] + 0.09, frontZ(B.TF0, 0.13, J.C[1] + 0.09, -0.02) + 0.005];
    const pts: V[] = [p0, add(p0, [0.008, -0.07, 0.016]), add(p0, [0.006, -0.15, 0.022])];
    const lf = loft(pts, (t) => lerp(0.03, 0.022, t), () => 0.01, { n: 3, N: 20, ref: [1, 0, 0] });
    const paw = ellF(add(pts[2], [0, -0.012, 0.004]), [0.024, 0.018, 0.016]);
    const claws: F[] = [];
    for (let i = 0; i < 4; i++) claws.push(capF(add(pts[2], [(i - 1.5) * 0.011, -0.024, 0.012]), add(pts[2], [(i - 1.5) * 0.012, -0.036, 0.004]), 0.0045, 0.0015));
    rast(tor, bbox(pts, 0.06), Un(0.008, [lf.f, paw]), (x, y, z, n) => leoC(n, x * 0.7 + z, y), flOf);
    rast(tor, bbox(pts, 0.06), Un(0, claws), (_x, _y, _z, n) => tone(IVR, n, 0.0));
  }
  // the tail, rigged at the back of the right hip: spots, then dark rings to the tip
  {
    const t0: V = [-0.11, J.W[1] - 0.03, J.P[2] - 0.1];
    const pts: V[] = [t0, add(t0, [-0.03, -0.12, -0.045]), add(t0, [-0.035, -0.28, -0.04]), add(t0, [-0.02, -0.44, -0.02]), add(t0, [0.005, -0.52, 0.01])];
    const tl = rb.pm('tail', 'pelvis', t0);
    const lf = loft(pts, (t) => lerp(0.02, 0.013, t), (t) => lerp(0.02, 0.013, t), { n: 2, N: 32 });
    rast(tl, bbox(pts, 0.05), lf.f, (x, y, z, n) => {
      const [t] = lf.at(x, y, z);
      if (t > 0.88) return ROS;
      if (t > 0.55) return frac(t * 7.5) < 0.35 ? ROS : tone(LEO, n, 0.08);
      return leoC(n, t * 0.6, Math.atan2(z - pts[1][2], x - pts[1][0]) * 0.02);
    }, flOf);
  }
  // ---- the shendyt: pleated white linen over the hips, a gold and lapis belt, the starched apron
  const kTop = J.W[1] - 0.005, kBot = 0.58;
  const kR = (y: number) => {
    const t = clamp((kTop - y) / (kTop - kBot), 0, 1);
    return { rx: 0.152 + 0.075 * t, rz: 0.118 + 0.05 * t, cz: J.P[2] - 0.01 + 0.02 * t };
  };
  const kilt: F = (x, y, z) => {
    const { rx, rz, cz } = kR(y);
    return Math.max(Math.abs(Math.hypot(x / rx, (z - cz) / rz) - 1) * rz - 0.012, y - kTop, kBot - 0.03 - y);
  };
  const khem = (a: number) => kBot + 0.04 * (0.5 + 0.5 * Math.cos(a)) + 0.008 * tri(a * 9);
  rast(pel, [[-0.3, kBot - 0.05, -0.22], [0.3, kTop + 0.02, 0.24]], kilt, (x, y, z, n) => {
    const a = Math.atan2(x, z - kR(y).cz);
    const f = frac((a * 15) / Math.PI);
    const c = f < 0.5 ? tone(KILT, n, 0.22) : tone(KILT, n, -0.12);
    if (f < 0.08) return KILT.sh;
    return y < khem(a) + 0.012 ? shd(KILT, c) : c;
  }, flOf, (x, y, z) => y > khem(Math.atan2(x, z - kR(y).cz)));
  const belt: F = (x, y, z) => {
    const { rx, rz, cz } = kR(y);
    return Math.max(Math.abs(Math.hypot(x / (rx + 0.012), (z - cz) / (rz + 0.012)) - 1) * rz - 0.014, Math.abs(y - kTop + 0.025) - 0.024);
  };
  rast(pel, [[-0.3, kTop - 0.07, -0.22], [0.3, kTop + 0.02, 0.24]], belt, (x, y, z, n) => {
    const yy = y - kTop + 0.025;
    if (Math.abs(yy) < 0.008) return frac(Math.atan2(x, z) * 8) < 0.22 ? GOLD.base : tone(LAPIS, n, 0.1);
    if (Math.abs(Math.abs(yy) - 0.014) < 0.004) return GOLD.dk;
    return frac(Math.atan2(x, z) * 16 + (yy > 0 ? 0.5 : 0)) < 0.25 ? GOLD.sh : flat(GOLD, n, 0.1);
  }, flOf);
  const apZ = (y: number) => frontZ(kilt, 0, y) + 0.016;
  const az0 = apZ(kTop - 0.05), az1 = apZ(kBot + 0.06);
  const apW = (y: number) => lerp(0.13, 0.045, clamp((y - kBot) / (kTop - kBot), 0, 1));
  const apron: F = (x, y, z) => Math.max(Math.abs(x) - apW(y), Math.abs(z - lerp(az1, az0, clamp((y - kBot) / (kTop - kBot - 0.05), 0, 1)) - 0.006 * Math.abs(x) * 20) - 0.011, y - kTop + 0.05, kBot + 0.01 - y);
  rast(pel, [[-0.2, kBot - 0.02, az0 - 0.08], [0.2, kTop, az1 + 0.1]], apron, (x, y, _z, n) => {
    const e = apW(y) - Math.abs(x);
    if (e < 0.012 || y < kBot + 0.025) return e > 0.006 && y > kBot + 0.025 ? GOLD.dk : flat(GOLD, n, 0.2);
    const c = tone(KILT, n, 0.15);
    return frac(y / (3 * VS)) < 0.34 ? shd(KILT, c) : c; // starched horizontal pleats
  }, flOf);
  // ---- wrapped limbs, gold armlets, sandals
  const base = { R: LIN, old: LIN_OLD, stains };
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1, sdn = s > 0 ? 'l' : 'r';
    const Hs = fx(J.H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    const lg = B.leg[i];
    wrapPart(rb.sc('thigh_' + sdn), segBox(Hs, Ks, 0.13), lg.th, helix(Ks, Hs, WT * 1.15, s, 2 + i), { ...base, seed: seed + 11 + i });
    const shin = rb.sc('shin_' + sdn);
    wrapPart(shin, segBox(Ks, add(As, [0, -0.02, 0]), 0.11), lg.sh, helix(As, Ks, WT * 1.15, -s, 5 + i), { ...base, seed: seed + 13 + i });
    wrapPart(shin, [add(As, [-0.12, -0.08, -0.12]), add(As, [0.12, 0.08, 0.28])], (x, y, z) => Math.max(lg.ft(x, y, z), 0.022 - y), bands([0, 0.55, 0.85], 0.05, seed + 7 + i, 0), { ...base, seed: seed + 17 + i });
    // papyrus sandal: a woven sole and a strap over the instep to the big toe
    rast(shin, [add(As, [-0.12, -0.08, -0.12]), add(As, [0.12, 0.03, 0.3])], (x, y, z) => Math.max(lg.ft(x, 0.03, z) - 0.012, y - 0.024, -y), (x, _y, z, n) => (frac((z + x * 0.3) / (2 * VS)) < 0.5 ? shd(PAPY, tone(PAPY, n)) : tone(PAPY, n, 0.1)));
    const toe = add(As, [s * -0.02, 0.026, 0.14]);
    for (const k of [1, -1]) rast(shin, boxAround(As, 0.3), capF(toe, add(As, [k * 0.04, 0.04, 0.03]), 0.0075, 0.0075), (_x, _y, _z, n) => tone(PAPY, n, 0.05), 0, (x, y, z) => lg.ft(x, y, z) > -0.012);
    const { S: Sa, E, Wr } = armJ(J, s);
    const am = rb.sc('arm_' + sdn), fo = rb.sc('fore_' + sdn);
    wrapPart(am, segBox(Sa, E, 0.1), B.arm[i].up, helix(E, Sa, WT * 1.15, s, 8 + i), { ...base, seed: seed + 19 + i });
    wrapPart(fo, segBox(E, Wr, 0.085), B.arm[i].fo, helix(Wr, E, WT * 0.9, -s, 11 + i), { ...base, seed: seed + 23 + i });
    const at = L3(Sa, E, 0.35), ax = nrm(sub(E, Sa));
    rast(am, boxAround(at, 0.08), (x, y, z) => Math.max(B.arm[i].up(x, y, z) - 0.026, Math.abs(dot(sub([x, y, z], at), ax)) - 0.02), (x, y, z, n) => {
      const t = dot(sub([x, y, z], at), ax);
      return Math.abs(t) < 0.006 ? tone(LAPIS, n, 0.1) : Math.abs(Math.abs(t) - 0.012) < 0.003 ? GOLD.dk : hammer(GOLD, tone(GOLD, n, 0.15), x, y, z, n, 0.03);
    }, flOf);
    if (s > 0) {
      const hn = handOpen(Wr, add(sub(Wr, E), [0, 0, 0.05]), s, { curl: 1.05, spread: 0.9, k: 1.2, claw: 0.002 });
      rast(fo, boxAround(add(Wr, [0, -0.1, 0.02]), 0.17), hn.f, (x, y, z, n) => {
        if (hn.nail(x, y, z) < 0.002) return tone(BONE, n, -0.1);
        const q = hn.loc(x, y, z);
        const c = tone(FLESH, n, 0.1);
        return frac(q[1] / (2.6 * VS)) < 0.2 ? shd(FLESH, c) : c;
      }, flOf);
    }
  }
  // ---- the was-sceptre in the right fist: ebony, engraved spiral, gold bands, the Set-beast head,
  //      a forked foot, and a moonstone in a silver crescent hanging under the head
  const aR = armJ(J, -1);
  const g = add(aR.Wr, mul(nrm(sub(aR.Wr, aR.E)), 0.055));
  const fs = fistF(g, [0, -1, 0], [-1, 0, 0.12], aR.Wr, 0.37);
  const foR = rb.sc('fore_r');
  rast(foR, boxAround(g, 0.13), fs.f, (x, y, z, n) => {
    const c = tone(FLESH, n, 0.1);
    return frac(y / (2.4 * VS)) < 0.22 ? shd(FLESH, c) : c;
  }, flOf);
  rast(foR, boxAround(g, 0.13), fs.tip, (_x, _y, _z, n) => tone(BONE, n, -0.1));
  const wp = rb.pm('weapon', 'fore_r', g);
  const top = 2.06;
  const sb0: V = [g[0], 0.09, g[2]], sb1: V = [g[0], top, g[2]];
  rast(wp, [add(sb0, [-0.05, -0.1, -0.05]), add(sb1, [0.05, 0.02, 0.05])], capF(sb0, sb1, 0.016, 0.0145), (x, y, z, n) => {
    const bandK = frac((y - 0.2) / 0.3);
    if (bandK < 0.1 || y > top - 0.12) return Math.abs(bandK - 0.05) < 0.02 && y < top - 0.12 ? GOLD.dk : hammer(GOLD, tone(GOLD, n, 0.15), x, y, z, n, 0.03);
    const sp = frac(y / 0.07 + Math.atan2(z - g[2], x - g[0]) / (Math.PI * 2));
    return sp < 0.22 ? (sp < 0.11 ? GOLD.sh : EBONY.dk) : tone(EBONY, n, 0.1); // an inlaid spiral engraving
  }, flOf);
  // the forked foot
  for (const k of [1, -1]) rast(wp, boxAround(sb0, 0.12), capF(sb0, [g[0] + k * 0.026, 0.008, g[2] + 0.004], 0.0115, 0.008), (x, y, z, n) => (y < 0.03 ? GOLD.sh : tone(EBONY, n, 0.1)), flOf);
  // the was head: a slanted beast head with a long muzzle and two square ears
  const hp: V[] = [sb1, add(sb1, [0, 0.032, 0.012]), add(sb1, [0, 0.055, 0.05]), add(sb1, [0, 0.058, 0.115])];
  const head = loft(hp, (t) => lerp(0.017, 0.0085, t), (t) => lerp(0.02, 0.009, t), { n: 2.4, N: 24 });
  const ears = Un(0, [capF(add(sb1, [0.008, 0.05, 0.03]), add(sb1, [0.012, 0.09, 0.01]), 0.006, 0.0075), capF(add(sb1, [-0.008, 0.05, 0.03]), add(sb1, [-0.012, 0.09, 0.01]), 0.006, 0.0075)]);
  rast(wp, [add(sb1, [-0.06, -0.02, -0.04]), add(sb1, [0.06, 0.12, 0.16])], Un(0.006, [head.f, ears]), (x, y, z, n) => {
    const [t] = head.at(x, y, z);
    if (t > 0.35 && t < 0.42 && y > sb1[1] + 0.05) return G.base; // the beast's eye catches the moon
    return hammer(GOLD, tone(GOLD, n, 0.15), x, y, z, n, 0.03);
  }, flOf);
  const am: V = add(sb1, [0, -0.07, 0.07]);
  rast(wp, boxAround(am, 0.1), capF(add(sb1, [0, 0.0, 0.03]), add(am, [0, 0.03, 0]), 0.004, 0.004), (_x, y) => (frac(y / (2 * VS)) < 0.5 ? GOLD.base : GOLD.sh), flOf);
  rast(wp, boxAround(am, 0.1), (x, y, z) => Math.max(Math.abs(Math.hypot(x - am[0], y - am[1] + 0.006) - 0.034) - 0.0075, Math.abs(z - am[2]) - 0.007, y - am[1] + 0.004), (_x, _y, _z, n) => tone(SILV, n, 0.15), flOf);
  rast(wp, boxAround(am, 0.1), ellF(am, [0.022, 0.022, 0.012]), (x, y) => (Math.hypot(x - am[0] + 0.006, y - am[1] - 0.006) < 0.008 ? G.core : Math.hypot(x - am[0], y - am[1]) < 0.015 ? G.hi : G.base), GLOW);
  rb.sockM('orb', 'weapon', add(am, [0, 0, 0.014]));
  // ---- the skullcap: indigo linen with stitched seams and a gold band, a braided sidelock
  const hat = rb.pm('hat', 'head', H.wld([0, 0.17, 0]));
  const S = H.S;
  const capEdge = (q: V) => lerp(0.092, 0.03, sstep(0.03, -0.06, q[2]));
  const capF2: F = (x, y, z) => Math.max(S.s0(x, y, z) - 0.009, -(S.s0(x, y, z) + 0.004), capEdge([x, y, z]) - y);
  rast(hat, H.box, H.L(capF2), (x, y, z, n) => {
    const q = H.loc(x, y, z);
    if (q[1] - capEdge(q) < 0.014) return Math.abs(q[1] - capEdge(q) - 0.007) < 0.0025 ? GOLD.dk : hammer(GOLD, tone(GOLD, n, 0.15), x, y, z, n, 0.03);
    const a = Math.atan2(q[0], q[2]);
    if (frac(a / (Math.PI / 2) + 0.5) < 0.06) return frac(q[1] / (2 * VS / J.hsc)) < 0.5 ? NIGHT.hi : NIGHT.dk; // stitched seams from the crown
    const c = tone(NIGHT, n, 0.06);
    return frac(q[1] / (3 * VS / J.hsc)) < 0.3 ? shd(NIGHT, c) : c;
  }, flOf);
  {
    const pts: V[] = [[-0.07, 0.07, 0.012], [-0.08, 0.02, 0.022], [-0.079, -0.04, 0.03], [-0.074, -0.1, 0.034]].map((q) => H.wld(q as V));
    const lf = loft(pts, (t) => lerp(0.011, 0.007, t), (t) => lerp(0.01, 0.006, t), { n: 2, N: 24 });
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i], pts[i - 1]));
    rast(hat, bbox(pts, 0.04), lf.f, (x, y, z, n) => {
      const [t, u] = lf.at(x, y, z);
      if (t > 0.9) return tone(GOLD, n, 0.2);
      const c = tone(HAIR, n, 0.1);
      return frac((t * len) / (2.2 * VS) + Math.abs(u) / 0.01) < 0.4 ? lit(HAIR, c) : c; // braid chevrons
    }, flOf);
  }
  if (alpha) {
    // Khonsu's crown: a full moon in a silver crescent on a short gold post
    const c0 = H.wld([0, 0.19, -0.005]);
    const cc: V = add(c0, [0, 0.085, -0.01]);
    rast(hat, [add(cc, [-0.12, -0.12, -0.06]), add(cc, [0.12, 0.1, 0.06])], capF(c0, add(c0, [0, 0.03, -0.004]), 0.012, 0.01), (_x, _y, _z, n) => tone(GOLD, n, 0.2), METAL);
    rast(hat, [add(cc, [-0.12, -0.12, -0.06]), add(cc, [0.12, 0.1, 0.06])], (x, y, z) => Math.max(Math.abs(Math.hypot(x - cc[0], y - cc[1]) - 0.07) - 0.012, Math.abs(z - cc[2]) - 0.01, y - cc[1] - 0.025), (x, y, z, n) => hammer(SILV, tone(SILV, n, 0.15), x, y, z, n, 0.03), flOf);
    rast(hat, [add(cc, [-0.12, -0.12, -0.06]), add(cc, [0.12, 0.1, 0.06])], ellF(add(cc, [0, 0.006, 0.004]), [0.05, 0.05, 0.011]), (x, y) => (Math.hypot(x - cc[0] + 0.012, y - cc[1] - 0.018) < 0.016 ? G.core : G.hi), GLOW);
  }
  rb.sockM('heart', 'torso', add(pc, [0, 0.012, 0.01]));
  return finishRig(rb, J, H, 'curse_priest', { alpha, radius: 0.34, eye: G, chest: pc, skip: /^(weapon|hat|tail)/, extra: { weakPoint: 'heart' } });
}

// ====================================================================== entry points
export function mummyRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const a = !!o.alpha, v = (((o.variant ?? 0) % 3) + 3) % 3;
  return once(`mummy:${a}:${v}`, () => buildMummy(a ? 0 : v, a));
}
export function bandageWhipperRigHD(o: { alpha?: boolean } = {}): RigSpec {
  return once(`whip:${!!o.alpha}`, () => buildWhipper(!!o.alpha));
}
export function huskRigHD(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const a = !!o.alpha, v = (((o.variant ?? 0) % 3) + 3) % 3;
  return once(`husk:${a}:${v}`, () => buildHusk(a ? 0 : v, a));
}
export function cursePriestRigHD(o: { alpha?: boolean } = {}): RigSpec {
  return once(`priest:${!!o.alpha}`, () => buildPriest(!!o.alpha));
}
void uBox;
