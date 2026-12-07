// Giant cave bat (+ alpha "the Night Mother"): a heavy leaf-nosed bat, wingspan ~3.3 m. SDF sculpt on
// the critter kit (enemies/critterKit.ts) and the cave kit (cave/kit.ts).
//  - Body: a deep keeled chest with pectoral masses, a short neck and a tapering rump, all under
//    layered fur locks (real relief) flowing back, a paler scalloped mantle over the neck and
//    shoulders, a paler belly.
//  - Head (fine grid): domed braincase, puffed furred cheeks, brow tufts, a short bare muzzle with a
//    horseshoe nose pad round two nostrils and a ribbed spear-shaped nose leaf standing above it,
//    lips, upper canines and incisors, modelled eyes in a ring of bare skin. Jaw: lower lip, the
//    V-shaped chin warts of a spear-nosed bat, lower canines, tongue, throat fur.
//  - Ears (ear_l / ear_r): big cupped leaves with transverse ribs on the pink inner face, a darker
//    rim, a tragus, furred roots.
//  - Wings: a furred upper arm and a bony forearm; at the wrist a hooked thumb claw, digit II along
//    the leading edge, digits III, IV and V with knuckles. The membrane sags between the bones and
//    carries elastin fibres (arcs round the wrist in the hand, spanwise lines in the arm), blood
//    vessels running beside every bone, a pale hem and a furred root by the body; the trailing edge
//    is scalloped finger to finger and on to the ankle.
//  - Legs that point back, clawed feet for roosting, a tail inside a scalloped tail membrane.
//   v0 sooty brown, tawny mantle; v1 ash grey, silver mantle.
//   alpha: near-black with frosted silver lock tips, blood-red glowing eyes, torn membranes with
//          scarred rims, violet crystals grown through the shoulders and along the forearms.
// Rig (bird convention, so the flyer animator flaps it):
//   body (root) > head > jaw, ear_l, ear_r; body > wing_l > wing2_l (hand); body > leg_l > foot_l;
//   body > tail. Mirrored _r.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, ellF, capF, smin, smax, Un, tone, tex, locks, frac, tri, clamp, nrm, cross, dot, sub, add, mul, boxAround } from '../enemies/sdf';
import { CRYSTAL, cryFlags, crystalS, cryUnion, polyD, scallop, chainF, furOff, type Cry } from './kit';

export interface CaveBatOpts {
  alpha?: boolean;
  variant?: number;
}

const VS = 1 / 60, HVS = 1 / 110, WVS = 1 / 64, FVS = 1 / 90;

interface Pal { fur: Ramp; mant: Ramp; belly: Ramp; skin: Ramp; earIn: Ramp; mem: Ramp; bone: Ramp; vein: number; scar: number; iris: Iris; frost?: number }
const PALS: Pal[] = [
  {
    fur: R5(0x8a6a52, 0x6a503e, 0x4e3a2e, 0x362820, 0x1e1612), mant: R5(0xf0c486, 0xd8a462, 0xb88446, 0x8a5e2e, 0x553818), belly: R5(0xb08a66, 0x94704e, 0x76573c, 0x56402c, 0x34261a),
    skin: R5(0x8a6e68, 0x6c5452, 0x52403e, 0x3a2c2a, 0x201616), earIn: R5(0xe0b0a6, 0xc49088, 0xa2706a, 0x7a504c, 0x4a3230), mem: R5(0x7a5248, 0x5e3e38, 0x48302c, 0x34221e, 0x1e1412),
    bone: R5(0xc0a898, 0xa08878, 0x7e685a, 0x5c4a40, 0x362a24), vein: 0x8e3c32, scar: 0xb8968a, iris: { lt: 0xe8a858, base: 0xb06c2a, dk: 0x4e2c10, pupil: 0x060404 },
  },
  {
    fur: R5(0x949090, 0x767272, 0x5a5656, 0x3e3b3a, 0x22201f), mant: R5(0xf4f0ea, 0xdad4ca, 0xb8b2a8, 0x8e887e, 0x5a564e), belly: R5(0xbcb6ae, 0x9e9890, 0x807a72, 0x5e5852, 0x38342e),
    skin: R5(0x867474, 0x6a5a5a, 0x504444, 0x383030, 0x201a1a), earIn: R5(0xdcb0b0, 0xc09292, 0x9e7274, 0x765254, 0x483234), mem: R5(0x6a5458, 0x524044, 0x3e3034, 0x2c2226, 0x181214),
    bone: R5(0xbcb2aa, 0x9c928a, 0x7a726a, 0x5a544e, 0x34302c), vein: 0x844046, scar: 0xb0a0a0, iris: { lt: 0xd8c068, base: 0x9a7c2e, dk: 0x443412, pupil: 0x060404 },
  },
];
const ALPHA: Pal = {
  fur: R5(0x5e5a66, 0x46424c, 0x302c36, 0x1e1c22, 0x0e0c10), mant: R5(0xe8e8f2, 0xc8c8d4, 0xa2a2b0, 0x767684, 0x4a4a54), belly: R5(0x6e6a74, 0x56525c, 0x403c46, 0x2a282e, 0x141218),
  skin: R5(0x6a5860, 0x50424a, 0x3a3036, 0x282024, 0x141012), earIn: R5(0xbc8490, 0x9c6a74, 0x7c5058, 0x5a383e, 0x382226), mem: R5(0x584a50, 0x44383e, 0x30282c, 0x221c1e, 0x100c0e),
  bone: R5(0x9a8e96, 0x7c7078, 0x5e545c, 0x443c42, 0x262024), vein: 0x9a1e24, scar: 0xa8909a, iris: { lt: 0xff6a3a, base: 0xd81a14, dk: 0x5a0606, pupil: 0x0a0202 }, frost: 0xc4c6d4,
};
const TOOTH = 0xf4ecda, TOOTH_SH = 0xcfc2a6, CLAW = 0x1c1614, CLAW_HI = 0x5a4e4a, NOSTRIL = 0x140c0c, GUM = 0x8a3a42, TONGUE = 0xc06a72;

export function caveBatRig(o: CaveBatOpts = {}): RigSpec {
  const alpha = !!o.alpha;
  const v = (((o.variant ?? 0) % PALS.length) + PALS.length) % PALS.length;
  const pal = alpha ? ALPHA : PALS[v];
  const cb = new CB(alpha ? 'cave_bat_alpha' : `cave_bat_v${v}`, VS);
  const BY = 0.56;
  const gloss = new Set([TOOTH, TOOTH_SH, CLAW, CLAW_HI]);
  const eyeFl = eyeFlags(pal.iris);
  const eyeCols = new Set([pal.iris.lt, pal.iris.base, pal.iris.dk, pal.iris.pupil, 0xfff8ee]);
  const flags = (c: number) => (eyeCols.has(c) ? (alpha && (c === pal.iris.lt || c === pal.iris.base) ? VF.SOLID | VF.GLOW : eyeFl(c)) : gloss.has(c) ? VF.SOLID | VF.METAL : cryFlags(c));
  /** fur on a ramp: lock texture, the alpha's crests frosted silver */
  const furC = (R: Ramp, n: V, a: number, b: number, vs: number, w = 4, h = 8) => {
    const c = tone(R, n, 0.05);
    const k = locks(a, b, vs, w, h);
    if (k === 2 && pal.frost && R === pal.fur) return pal.frost;
    return tex(R, c, k);
  };

  // ================================================================ body
  cb.p('body', undefined, [0, BY, 0]);
  const pec = [1, -1].map((s) => ellF([s * 0.072, BY - 0.012, 0.085], [0.07, 0.075, 0.095]));
  const shK = [1, -1].map((s) => ellF([s * 0.1, BY + 0.028, 0.07], [0.055, 0.05, 0.06]));
  const bodyBase = Un(0.05, [
    ellF([0, BY, 0.04], [0.125, 0.112, 0.15]), // chest
    ellF([0, BY - 0.015, -0.11], [0.098, 0.094, 0.15]), // belly
    ellF([0, BY - 0.022, -0.225], [0.072, 0.068, 0.08]), // rump
    ellF([0, BY + 0.036, 0.16], [0.084, 0.08, 0.075]), // neck
    ...pec, ...shK,
  ]);
  const bUV = (x: number, y: number, z: number): [number, number] => [Math.atan2(x, y - BY + 0.02) * 0.11, z];
  const mantleAt = (x: number, y: number, z: number) => {
    const [a] = bUV(x, y, z);
    return z + 0.035 * tri(a / (VS * 6)) > -0.01 && y > BY - 0.045 + Math.abs(x) * 0.25;
  };
  const bodyF: F = (x, y, z) => {
    const d = bodyBase(x, y, z);
    if (d > VS * 2) return d;
    const [a, b] = bUV(x, y, z);
    return d + furOff(locks(a, b, VS, mantleAt(x, y, z) ? 5 : 4, mantleAt(x, y, z) ? 7 : 9), VS);
  };
  const bodyCry: Cry[] = [];
  if (alpha) {
    for (const s of [1, -1]) {
      bodyCry.push(crystalS([s * 0.09, BY + 0.07, 0.07], [s * 0.6, 1, -0.25], 0.22, 0.028, CRYSTAL.violet, VS, { seed: 2 + s }));
      bodyCry.push(crystalS([s * 0.06, BY + 0.08, 0.0], [s * 0.3, 1, -0.5], 0.13, 0.02, CRYSTAL.violet, VS, { seed: 5 + s }));
    }
    for (let i = 0; i < 3; i++) bodyCry.push(crystalS([0, BY + 0.09, 0.01 - i * 0.07], [0, 1, -0.45], 0.14 - i * 0.03, 0.019, CRYSTAL.violet, VS, { seed: 9 + i }));
  }
  const bc = alpha ? cryUnion(bodyCry) : null;
  cb.rast('body', [[-0.2, BY - 0.15, -0.35], [0.2, BY + 0.34, 0.26]], (x, y, z) => (bc ? Math.min(bodyF(x, y, z), bc.f(x, y, z)) : bodyF(x, y, z)), (x, y, z, n, dd) => {
    if (bc && bc.f(x, y, z) < bodyF(x, y, z)) return bc.paint(x, y, z, n, dd);
    const [a, b] = bUV(x, y, z);
    if (bc && bc.f(x, y, z) < VS * 1.6) return tone(pal.skin, n); // scarred skin round the crystal roots
    if (mantleAt(x, y, z)) return furC(pal.mant, n, a, b, VS, 5, 7);
    if (y < BY - 0.055 && z > -0.2) return furC(pal.belly, n, a, b, VS, 4, 8);
    return furC(pal.fur, n, a, b, VS, 4, 9);
  }, flags);

  // ================================================================ head (fine grid)
  const HP: V = [0, BY + 0.03, 0.19];
  cb.p('head', 'body', HP, HVS);
  const EYE = [1, -1].map((s) => ({ c: [s * 0.046, BY + 0.083, 0.312] as V, r: 0.0158, f: [s * 0.55, 0.14, 1] as V, s }));
  const NOS: V = [0, BY + 0.05, 0.4];
  const cran = ellF([0, BY + 0.078, 0.25], [0.074, 0.07, 0.076]);
  const headBase = Un(0.025, [
    cran,
    capF(HP, [0, BY + 0.065, 0.245], 0.062, 0.066), // nape
    ...[1, -1].map((s) => ellF([s * 0.048, BY + 0.035, 0.29], [0.042, 0.036, 0.042])), // furred cheeks
    ellF([0, BY + 0.048, 0.335], [0.045, 0.036, 0.06]), // muzzle
    ellF([0, BY + 0.052, 0.375], [0.034, 0.03, 0.03]), // snout tip
    ...[1, -1].map((s) => ellF([s * 0.04, BY + 0.104, 0.298], [0.028, 0.013, 0.022])), // brow tufts
  ]);
  // nose leaf: a spear-shaped lancet leaning back over a horseshoe pad round the nostrils
  const LN = nrm([0, 0.32, 0.95]); // the lancet's face normal (it leans back)
  const LU = nrm(cross(LN, [1, 0, 0])); // up the lancet
  const L0: V = [0, BY + 0.064, 0.402], LL = 0.062;
  const lancet: F = (x, y, z) => {
    const q = sub([x, y, z], L0);
    const s = dot(q, LU), t = s / LL;
    const w = 0.024 * Math.pow(Math.max(0, 1 - t * t * t), 0.7) * (0.55 + 0.45 * Math.sin(clamp(t / 0.4, 0, 1) * Math.PI * 0.5));
    const th = 0.0045 + 0.004 * clamp(1 - Math.abs(x) / Math.max(w, 1e-3), 0, 1);
    return Math.max(Math.abs(dot(q, LN)) - th, Math.abs(x) - w, -s - 0.004, s - LL);
  };
  const shoe: F = (x, y, z) => {
    const q = sub([x, y, z], NOS);
    const rr = Math.hypot(x, q[1] + 0.004) - 0.021;
    return Math.max(Math.hypot(rr, q[2] - 0.004) - 0.0075, q[1] - 0.012);
  };
  const nostrils = [1, -1].map((s) => ellF([s * 0.011, NOS[1] - 0.001, NOS[2] + 0.012], [0.0065, 0.0055, 0.008]));
  const canines = [1, -1].map((s) => capF([s * 0.022, BY + 0.03, 0.368], [s * 0.02, BY + 0.002, 0.372], 0.0062, 0.0016));
  const incisors = [-1, 1].map((s) => capF([s * 0.007, BY + 0.03, 0.384], [s * 0.007, BY + 0.019, 0.386], 0.0045, 0.0028));
  const headF: F = (x, y, z) => {
    let d = headBase(x, y, z);
    for (const e of EYE) d = smax(d, -ellF(e.c, [e.r * 1.22, e.r * 1.15, e.r * 1.22])(x, y, z), 0.006);
    d = smax(d, BY + 0.026 - y + Math.max(0, 0.29 - z) * 2, 0.006); // the mouth line (the jaw sits below)
    d = smin(d, Math.min(lancet(x, y, z), shoe(x, y, z)), 0.004);
    for (const n of nostrils) d = smax(d, -n(x, y, z), 0.003);
    if (d > HVS * 2) return Math.min(d, ...canines.map((c) => c(x, y, z)), ...incisors.map((c) => c(x, y, z)));
    const [a, b] = [Math.atan2(x, y - BY - 0.06) * 0.07, z];
    const bare = z > 0.322 || (z > 0.29 && y < BY + 0.06 && Math.abs(x) < 0.03);
    if (!bare) d += furOff(locks(a, b, HVS, 3, 6), HVS) * 0.8;
    return Math.min(d, ...canines.map((c) => c(x, y, z)), ...incisors.map((c) => c(x, y, z)));
  };
  cb.rast('head', [[-0.1, BY - 0.02, 0.15], [0.1, BY + 0.17, 0.43]], headF, (x, y, z, n) => {
    for (const c of [...canines, ...incisors]) if (c(x, y, z) < 0.001) return n[1] > 0.3 || n[2] > 0.5 ? TOOTH : TOOTH_SH;
    for (const nn of nostrils) if (nn(x, y, z) < 0.003) return NOSTRIL;
    if (lancet(x, y, z) < 0.0015) {
      // the lancet: a lit central rib, grooves either side, a dark rim
      const q = sub([x, y, z], L0);
      const s = dot(q, LU);
      if (Math.abs(x) < HVS * 0.9 && s > 0.008) return pal.skin.lt;
      if (Math.abs(x) < HVS * 2 && s > 0.008) return pal.skin.sh;
      return frac(s / (HVS * 4)) < 0.25 ? pal.skin.sh : tone(pal.skin, n, 0.15);
    }
    if (shoe(x, y, z) < 0.0015) return n[1] > 0.2 ? pal.skin.lt : tone(pal.skin, n, 0.1);
    for (const e of EYE) {
      const de = Math.hypot(x - e.c[0], y - e.c[1], z - e.c[2]);
      if (de < e.r * 1.55) return de < e.r * 1.3 ? pal.skin.dk : tone(pal.skin, n, 0.2); // lid rim and a ring of bare skin
    }
    if (y < BY + 0.036 && z > 0.3) return y < BY + 0.03 ? GUM : tone(pal.skin, n, -0.1); // the lip line and gums
    if (z > 0.322 || (z > 0.29 && y < BY + 0.06 && Math.abs(x) < 0.03)) {
      // bare muzzle: fine wrinkles round the snout
      const ring = Math.hypot(x, y - NOS[1]);
      return frac(ring / (HVS * 3.5)) < 0.22 && n[2] < 0.9 ? tex(pal.skin, tone(pal.skin, n), 1) : tone(pal.skin, n, 0.05);
    }
    const R = y > BY + 0.088 && Math.abs(x) > 0.02 && z > 0.29 ? pal.fur : z < 0.24 && y < BY + 0.06 ? pal.mant : pal.fur;
    return furC(R, n, Math.atan2(x, y - BY - 0.06) * 0.07, z, HVS, 3, 6);
  }, flags);
  for (const e of EYE) cb.rast('head', boxAround(e.c, e.r * 1.3), ellF(e.c, [e.r, e.r, e.r]), eyePaint(e.c, e.r, e.f, pal.iris, { catchSide: -e.s, pupil: 0.42 }), flags);

  // ================================================================ jaw
  const JP: V = [0, BY + 0.026, 0.285];
  cb.p('jaw', 'head', JP, HVS);
  const warts: F[] = [];
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) warts.push(ellF([s * (0.004 + i * 0.0055), BY + 0.004 - i * 0.002, 0.388 - i * 0.008], [0.0042, 0.004, 0.004]));
  const lowCan = [1, -1].map((s) => capF([s * 0.014, BY + 0.02, 0.37], [s * 0.013, BY + 0.038, 0.371], 0.0052, 0.0015));
  const jawBase = Un(0.014, [
    ellF([0, BY + 0.013, 0.335], [0.04, 0.018, 0.055]),
    ellF([0, BY + 0.008, 0.37], [0.027, 0.016, 0.024]),
    capF(JP, [0, BY + 0.0, 0.31], 0.035, 0.034), // throat
  ]);
  const jawF: F = (x, y, z) => {
    let d = smin(jawBase(x, y, z), Math.min(...warts.map((w) => w(x, y, z))), 0.003);
    d = smax(d, y - BY - 0.024, 0.004);
    return Math.min(d, ...lowCan.map((c) => c(x, y, z)));
  };
  cb.rast('jaw', [[-0.07, BY - 0.04, 0.25], [0.07, BY + 0.06, 0.42]], jawF, (x, y, z, n) => {
    for (const c of lowCan) if (c(x, y, z) < 0.001) return n[1] > 0.3 ? TOOTH : TOOTH_SH;
    if (y > BY + 0.016 && Math.abs(x) < 0.026 && z < 0.37) return Math.abs(x) < 0.018 && Math.abs(x) > HVS * 0.8 ? TONGUE : GUM;
    for (const w of warts) if (w(x, y, z) < 0.0015) return n[1] > 0.2 ? pal.skin.lt : pal.skin.base;
    if (z > 0.33 || y > BY + 0.014) return tone(pal.skin, n, 0.05);
    return furC(pal.mant, n, x, z, HVS, 3, 5);
  }, flags);

  // ================================================================ ears
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'ear_l' : 'ear_r';
    const Eb: V = [s * 0.052, BY + 0.112, 0.252];
    cb.p(nm, 'head', Eb, HVS);
    const ev = nrm([s * 0.5, 1, -0.18]);
    const ew0 = nrm([s * 0.42, 0, 1]);
    const ew = nrm(sub(ew0, mul(ev, dot(ew0, ev))));
    const eu = cross(ev, ew);
    const EL = 0.155, EW = 0.056;
    const frame = (x: number, y: number, z: number) => {
      const q = sub([x, y, z], Eb);
      return [dot(q, eu), dot(q, ev), dot(q, ew)];
    };
    const Wd = (t: number) => EW * Math.pow(Math.max(0, 1 - Math.pow(clamp(t, 0, 1), 2.4)), 0.7) * (0.62 + 0.38 * Math.sin(clamp(t / 0.36, 0, 1) * Math.PI * 0.5));
    const cup = (su: number) => (0.62 * su * su) / EW;
    const tragus = capF(add(Eb, add(mul(ev, 0.028), mul(ew, 0.02))), add(Eb, add(mul(ev, 0.062), mul(ew, 0.026))), 0.0075, 0.002);
    const notch = alpha && s > 0 ? ellF(add(Eb, add(mul(ev, 0.1), mul(eu, EW * 0.7))), [0.014, 0.014, 0.03]) : null;
    const earF: F = (x, y, z) => {
      const [su, sv, sw] = frame(x, y, z);
      const sheet = (Math.abs(sw - cup(su)) - 0.0055) / Math.sqrt(1 + ((1.24 * su) / EW) ** 2);
      let d = Math.max(sheet, Math.abs(su) - Wd(sv / EL), -sv - 0.006, sv - EL);
      d = smin(d, ellF(add(Eb, mul(ev, 0.012)), [0.032, 0.028, 0.03])(x, y, z), 0.012); // furred root
      d = Math.min(d, tragus(x, y, z));
      if (notch) d = smax(d, -notch(x, y, z), 0.003);
      return d;
    };
    cb.rast(nm, boxAround(add(Eb, mul(ev, EL * 0.5)), [0.11, 0.11, 0.11]), earF, (x, y, z, n) => {
      if (tragus(x, y, z) < 0.001) return tone(pal.earIn, n, 0.1);
      const [su, sv, sw] = frame(x, y, z);
      if (sv < 0.035 && sw < cup(su) + 0.002) return furC(pal.fur, n, su, -sv, HVS, 3, 5);
      if (Math.abs(su) > Wd(sv / EL) - HVS * 1.3) return pal.skin.sh; // the rim
      if (sw > cup(su)) {
        // inner face: transverse ribs, each with a lit upper lip
        const r = frac(sv / (HVS * 5));
        const c = tone(pal.earIn, n, 0.1);
        return r < 0.2 ? tex(pal.earIn, c, 1) : r < 0.4 ? tex(pal.earIn, c, 2) : c;
      }
      return frac(sv / (HVS * 5)) < 0.2 ? tex(pal.skin, tone(pal.skin, n), 1) : tone(pal.skin, n, 0.05);
    }, flags);
  }

  // ================================================================ wings
  const y0 = (x: number) => BY + 0.056 + (x - 0.1) * 0.014;
  const P = (x: number, z: number, dy = 0.004): V => [x, y0(x) + dy, z];
  const S: V = [0.1, BY + 0.03, 0.07], E: V = P(0.36, -0.04, 0), Wr: V = P(0.76, 0.09);
  const tips: Record<string, V[]> = {
    d3: [Wr, P(1.14, 0.095), P(1.42, 0.03), P(1.64, -0.045)],
    d4: [Wr, P(1.08, -0.08), P(1.26, -0.28), P(1.34, -0.45)],
    d5: [Wr, P(0.96, -0.16), P(1.0, -0.36), P(0.99, -0.55)],
    d2: [Wr, P(0.98, 0.128), P(1.13, 0.112)],
  };
  const A: [number, number] = [0.15, -0.38];
  const T5: [number, number] = [0.72, -0.47];
  const handPoly: [number, number][] = [
    [0.74, 0.11], [0.9, 0.15], [1.0, 0.158], [1.14, 0.135], [1.42, 0.066], [1.665, -0.045],
    ...scallop([1.665, -0.045], [1.345, -0.46], [0.95, -0.05], 0.2),
    ...scallop([1.345, -0.46], [0.99, -0.56], [0.95, -0.05], 0.2),
    ...scallop([0.99, -0.56], T5, [0.6, -0.1], 0.14),
    [0.742, 0.07],
  ];
  const armPoly: [number, number][] = [
    [0.06, 0.15], [0.3, 0.135], [0.55, 0.125], [0.745, 0.125], [0.76, 0.07], T5,
    ...scallop(T5, A, [0.3, -0.1], 0.18, 8),
    [0.085, -0.3], [0.06, -0.1],
  ];
  const handD = polyD(handPoly), armD = polyD(armPoly);
  const holes = alpha
    ? [[0.42, -0.24, 0.045], [0.58, -0.36, 0.032], [0.3, -0.3, 0.026], [1.12, -0.22, 0.05], [1.3, -0.08, 0.034], [0.95, -0.4, 0.03]].map(([x, z, r]) => (px: number, pz: number) => Math.hypot(px - x, pz - z) - r * (1 + 0.3 * Math.sin(Math.atan2(pz - z, px - x) * 7 + x * 40)))
    : [];
  const holeD = (x: number, z: number) => holes.reduce((m, h) => Math.min(m, h(x, z)), 1);
  const segs2 = (pts: V[]) => pts.slice(0, -1).map((a, i) => [a, pts[i + 1]] as [V, V]);
  const bones2D = [...Object.values(tips).flatMap(segs2), [E, Wr] as [V, V]];
  const segD2 = (x: number, z: number, a: V, b: V) => {
    const ex = b[0] - a[0], ez = b[2] - a[2], wx = x - a[0], wz = z - a[2];
    const t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez), 0, 1);
    return Math.hypot(wx - ex * t, wz - ez * t);
  };
  const boneD = (x: number, z: number) => bones2D.reduce((m, [a, b]) => Math.min(m, segD2(x, z, a, b)), 1);
  const memH = (x: number, z: number) => {
    // a soft billow between the bones (smooth, no flat floor), easing off toward the trailing edge
    const b = clamp(boneD(x, z) / 0.22, 0, 1);
    return y0(x) - 0.016 * b * b * (3 - 2 * b);
  };
  const memF = (pd: (x: number, z: number) => number, furred: boolean): F => (x, y, z) => {
    const p = pd(x, z);
    if (p > 0.03) return p;
    const hem = p > -WVS * 1.4 ? WVS * 0.25 : 0;
    const fur = furred && x < 0.24 ? WVS * 0.6 : 0;
    return Math.max(Math.abs(y - memH(x, z)) - WVS * 0.78 - hem - fur, p, -holeD(x, z));
  };
  const vein = mixC(pal.vein, pal.mem.base, 0.45);
  const memPaint = (pd: (x: number, z: number) => number, hand: boolean) => (x: number, y: number, z: number, n: V): number => {
    const R = pal.mem;
    // shade from the membrane's own upper surface: in a slab this thin a voxel centre can sit below the
    // mid-plane, and its field gradient would point down and paint a dark window
    const e = WVS;
    const Nh = nrm([memH(x - e, z) - memH(x + e, z), 2 * e, memH(x, z - e) - memH(x, z + e)]);
    const c = tone(R, Nh, 0.02);
    if (holes.length && holeD(x, z) < WVS * 1.6) return pal.scar;
    if (pd(x, z) > -WVS * 1.5) return R.lt; // the hem
    if (!hand && x < 0.2 + 0.03 * tri(z / (WVS * 6))) return furC(pal.fur, n, z, -x, WVS, 4, 7);
    const db = boneD(x, z);
    // vessels meander beside the bones and fade toward the trailing edge
    const wob = db + WVS * 0.9 * Math.sin(x * 61 + z * 37) * Math.sin(x * 23 - z * 29);
    if (wob > WVS * 1.8 && wob < WVS * 2.5 && pd(x, z) < -0.06 && frac(x * 7 + z * 5) < 0.6) return vein;
    // elastin fibres: fine wavy strands running spanwise between the digits, one tone down
    const sp = hand ? Math.hypot(x - Wr[0], z - Wr[2]) : z + 0.08 * x;
    if (frac((sp + 0.012 * Math.sin((hand ? Math.atan2(z - Wr[2], x - Wr[0]) * 9 : x * 40))) / (WVS * 6)) < 0.15 && db > WVS * 3.5) return tex(R, c, 1);
    return c;
  };
  const boneCol = (along: number, joint: boolean, n: V) => (joint ? tone(pal.bone, n, 0.3) : frac(along / 0.11) < 0.06 ? pal.bone.sh : tone(pal.bone, n, -0.05));
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'l' : 'r';
    const M = (p: V): V => [p[0] * s, p[1], p[2]];
    // ---- arm: furred upper arm, forearm, the arm membrane
    cb.p(`wing_${nm}`, 'body', M(S), WVS);
    const upper = capF(S, E, 0.046, 0.026);
    const fore = chainF([E, P(0.58, 0.03, 0.002), Wr], [0.021, 0.019, 0.017], 0.006);
    const elb = ellF(E, [0.026, 0.026, 0.026]);
    const armMem = memF(armD, true);
    const armCry = alpha ? cryUnion([0, 1, 2].map((i) => crystalS(add(L3v(E, Wr, 0.3 + i * 0.22), [0, 0.012, 0]), [0.15, 1, 0.35 - i * 0.1], 0.13 - i * 0.025, 0.018, CRYSTAL.violet, WVS, { seed: 20 + i }))) : null;
    const armF: F = (x, y, z) => {
      const X = x * s;
      let d = Math.min(smin(upper(X, y, z), elb(X, y, z), 0.01), fore.f(X, y, z), armMem(X, y, z));
      if (armCry) d = Math.min(d, armCry.f(X, y, z));
      return d;
    };
    cb.rast(`wing_${nm}`, mirBox([[0.04, BY - 0.06, -0.55], [0.8, BY + 0.25, 0.2]], s), armF, (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      if (armCry && armCry.f(X, y, z) < 0.002) return armCry.paint(X, y, z, N, 0);
      if (upper(X, y, z) < 0.003) return furC(pal.fur, N, Math.atan2(y - BY, z) * 0.04, -X, WVS, 4, 7);
      if (elb(X, y, z) < 0.002) return tone(pal.bone, N, 0.3);
      if (fore.f(X, y, z) < 0.002) {
        const [, along] = fore.at(X, y, z);
        return boneCol(along, false, N);
      }
      return memPaint(armD, false)(X, y, z, N);
    }, flags);
    // ---- hand: thumb, digits II-V, the hand membrane
    cb.p(`wing2_${nm}`, `wing_${nm}`, M(Wr), WVS);
    const wristK = ellF(Wr, [0.026, 0.024, 0.026]);
    const thumb = chainF([Wr, P(0.8, 0.15, 0.008), P(0.825, 0.178, 0.0)], [0.014, 0.012, 0.011], 0.004);
    const claw = capF(P(0.825, 0.178, 0.0), P(0.83, 0.2, -0.022), 0.01, 0.003);
    const digs = Object.values(tips).map((pts) => chainF(pts, pts.map((_, i) => Math.max(0.0105, 0.016 - i * 0.002)), 0.004, 1.28));
    const handMem = memF(handD, false);
    const handF: F = (x, y, z) => {
      const X = x * s;
      let d = Math.min(wristK(X, y, z), thumb.f(X, y, z), claw(X, y, z), handMem(X, y, z));
      for (const g of digs) d = Math.min(d, g.f(X, y, z));
      return d;
    };
    cb.rast(`wing2_${nm}`, mirBox([[0.68, BY - 0.04, -0.62], [1.72, BY + 0.13, 0.24]], s), handF, (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      if (claw(X, y, z) < 0.002) return N[1] > 0.3 ? CLAW_HI : CLAW;
      if (wristK(X, y, z) < 0.002) return tone(pal.bone, N, 0.3);
      if (thumb.f(X, y, z) < 0.002) return boneCol(thumb.at(X, y, z)[1], false, N);
      for (const g of digs) {
        if (g.f(X, y, z) > 0.002) continue;
        const [i, along, t, L] = g.at(X, y, z);
        const joint = (t < 0.016 && i > 0) || t > L - 0.016;
        return boneCol(along, joint, N);
      }
      return memPaint(handD, true)(X, y, z, N);
    }, flags);

    // ---- leg (points back), clawed foot
    const H: V = [0.072, BY - 0.05, -0.2], K: V = [0.15, BY - 0.065, -0.29], Ak: V = [A[0], BY - 0.1, A[1]];
    cb.p(`leg_${nm}`, 'body', M(H));
    const leg = chainF([H, K, Ak], [0.034, 0.02, 0.014], 0.012);
    cb.rast(`leg_${nm}`, mirBox([[0.0, BY - 0.15, -0.44], [0.22, BY + 0.0, -0.14]], s), (x, y, z) => leg.f(x * s, y, z), (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      const [i, along] = leg.at(X, y, z);
      return i === 0 ? furC(pal.fur, N, Math.atan2(y - BY, X) * 0.03, along, VS, 3, 6) : boneCol(along, false, N);
    }, flags);
    cb.p(`foot_${nm}`, `leg_${nm}`, M(Ak), FVS);
    const pad = ellF(add(Ak, [0, -0.01, -0.022]), [0.022, 0.014, 0.028]);
    const toes = [-2, -1, 0, 1, 2].map((t) => {
      const dx = t * 0.0085;
      return chainF([add(Ak, [dx, -0.012, -0.036]), add(Ak, [dx * 1.25, -0.02, -0.062]), add(Ak, [dx * 1.3, -0.045, -0.07]), add(Ak, [dx * 1.3, -0.062, -0.056])], [0.0075, 0.0062, 0.005, 0.0028], 0.003, 1.05);
    });
    cb.rast(`foot_${nm}`, mirBox([[0.09, BY - 0.19, -0.48], [0.21, BY - 0.07, -0.33]], s), (x, y, z) => {
      const X = x * s;
      let d = pad(X, y, z);
      for (const t of toes) d = smin(d, t.f(X, y, z), 0.004);
      return d;
    }, (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      for (const t of toes) {
        if (t.f(X, y, z) > 0.0015) continue;
        const [i] = t.at(X, y, z);
        if (i >= 1) return N[1] > 0.2 || N[2] < -0.4 ? CLAW_HI : CLAW;
      }
      return frac(z / (FVS * 3)) < 0.3 ? pal.skin.sh : tone(pal.skin, N, 0.1);
    }, flags);
  }

  // ================================================================ tail + tail membrane
  const TP: V = [0, BY - 0.03, -0.27];
  cb.p('tail', 'body', TP, WVS);
  const tailBone = chainF([TP, [0, BY - 0.05, -0.37], [0, BY - 0.065, -0.47]], [0.017, 0.012, 0.0095], 0.006, 1.2);
  const uroPoly: [number, number][] = [[0.05, -0.27], [0.13, -0.35], [0.15, -0.38], ...scallop([0.15, -0.38], [0, -0.53], [0, -0.3], 0.16, 5), ...scallop([0, -0.53], [-0.15, -0.38], [0, -0.3], 0.16, 5), [-0.13, -0.35], [-0.05, -0.27]];
  const uroD = polyD(uroPoly);
  const uroH = (x: number, z: number) => BY - 0.045 + (z + 0.27) * 0.18 - 0.012 * clamp(Math.abs(x) / 0.1, 0, 1);
  const uroF: F = (x, y, z) => Math.max(Math.abs(y - uroH(x, z)) - WVS * 0.78 - (uroD(x, z) > -WVS * 1.4 ? WVS * 0.25 : 0), uroD(x, z));
  cb.rast('tail', [[-0.18, BY - 0.12, -0.57], [0.18, BY + 0.0, -0.24]], (x, y, z) => Math.min(tailBone.f(x, y, z), uroF(x, y, z)), (x, y, z, n) => {
    if (tailBone.f(x, y, z) < 0.002) return boneCol(tailBone.at(x, y, z)[1], false, n);
    if (uroD(x, z) > -WVS * 1.5) return pal.bone.lt; // the calcar-stiffened hem
    n = nrm([uroH(x - WVS, z) - uroH(x + WVS, z), 2 * WVS, uroH(x, z - WVS) - uroH(x, z + WVS)]);
    const c = tone(pal.mem, n, 0.2);
    return frac(Math.hypot(x, z + 0.27) / (WVS * 5)) < 0.2 ? tex(pal.mem, c, 1) : Math.abs(x) < WVS * 2.5 ? pal.vein : c;
  }, flags);

  // ================================================================ sockets + meta
  cb.sock('mouth', 'jaw', [0, BY + 0.01, 0.38]);
  cb.sock('head_top', 'head', [0, BY + 0.15, 0.25]);
  cb.sock('back', 'body', [0, BY + 0.11, -0.02]);
  const spec = cb.build({});
  const top = cb.topY();
  spec.meta = {
    height: top,
    radius: 0.75,
    wingspan: 3.3,
    kind: 'cave_bat',
    flying: true,
    headY: BY + 0.08,
    headFrac: (BY + 0.02) / top,
    hit: [
      { node: 'head', offset: [0, 0.05, 0.1], r: 0.1, part: 'head', weak: 1.5 },
      { node: 'body', offset: [0, 0, -0.04], r: 0.17, part: 'torso' },
    ],
  };
  return spec;
}

function L3v(a: V, b: V, t: number): V {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/** a box authored on the left (+x) mirrored to side s */
function mirBox(b: [V, V], s: number): [V, V] {
  return s > 0 ? b : [[-b[1][0], b[0][1], b[0][2]], [-b[0][0], b[1][1], b[1][2]]];
}

/** blend two colours */
function mixC(a: number, b: number, t: number): number {
  const ch = (k: number) => Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k;
  return ch(16) | ch(8) | ch(0);
}
