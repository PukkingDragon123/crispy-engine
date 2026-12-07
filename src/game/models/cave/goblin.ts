// Sand-cave crystal goblins: sinewy, hunched cave-dwellers about 1.2 m tall. SDF sculpt on the
// critter kit (enemies/critterKit.ts) and the cave kit (cave/kit.ts); goblins, not people, so no
// shadow-figure rule.
//  - Body: a hunched spine with a hump over the shoulders, a narrow chest with the ribs standing out
//    on the flanks, a slack belly, spine knobs, stringy limbs with knobbed elbows and knees.
//    Skin texture: leathery creases running down the limbs, crease rings at every joint, warty
//    tubercles over the shoulders and scalp, veins down the forearms, a paler belly.
//  - Head (fine grid): a long skull, a heavy brow bar, sunken temples and high cheekbones, big
//    deep-set modelled eyes with eyeshine, bagged lower lids, a long hooked nose with flared alae,
//    a wide lipless mouth of crooked teeth; the jaw (its own part) juts in an underbite with two
//    tusks. Long ragged ears (ear_l / ear_r) swept back, cupped, notched. Lank strands of hair.
//  - Crystals grow out of them: a spray from the upper back, shards down the spine, points through
//    the scalp and the elbows (faceted, with glowing growth bands).
//  - Kit: a twisted rope belt, a stitched hide loincloth with ragged hems, a pouch, wrapped bracers
//    and shin wraps.
//   spear goblin: an ash-wood spear with a lashed crystal point and a bone charm.
//   slinger: a sling (two cords, a hide cradle, a glowing stone), a bandolier of stones, a stone bag.
//   alpha (the Geode King): darker, glowing violet vein tattoos, a crown of crystals through the
//          scalp, a necklace of vertebrae and two little skulls, a violet-tipped war spear.
// Rig (humanoid convention): pelvis (root) > torso > head > jaw, ear_l, ear_r; torso > arm_l > fore_l
// (+ _r); pelvis > thigh_l > shin_l (+ _r); fore_r > weapon. Socket hand_r.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF, mulRGB } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, boxOf, pebble, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, ellF, capF, smin, smax, Un, tone, tex, frac, tri, clamp, add, sub, mul, nrm, cross, dot, grain, locks, weave, stitch, boxAround, L3 } from '../enemies/sdf';
import { CRYSTAL, cryFlags, crystalS, sprayS, cryUnion, chainF, around, furOff, type Cry } from './kit';

export interface CaveGoblinOpts {
  alpha?: boolean;
  variant?: number;
  slinger?: boolean;
}

const VS = 1 / 64, HVS = 1 / 120, AVS = 1 / 80, WVS = 1 / 80;

interface Pal { skin: Ramp; belly: Ramp; iris: Iris; cry: keyof typeof CRYSTAL; hair: Ramp }
const PALS: Pal[] = [
  { skin: R5(0xbcc4a0, 0x9aa480, 0x7a8462, 0x586246, 0x343c2a), belly: R5(0xd8d4b0, 0xbcb894, 0x9c9876, 0x747258, 0x48463a), iris: { lt: 0xecf27a, base: 0xc2cc3a, dk: 0x5a6012, pupil: 0x050604 }, cry: 'cyan', hair: R5(0x5a5448, 0x403c34, 0x2c2a24, 0x1e1c18, 0x100e0c) },
  { skin: R5(0xbab2ca, 0x9890ac, 0x787090, 0x56506a, 0x332f40), belly: R5(0xd6cedc, 0xbab2c2, 0x9a92a4, 0x726a7c, 0x46404e), iris: { lt: 0xffd88a, base: 0xe8a63a, dk: 0x6e4410, pupil: 0x060404 }, cry: 'violet', hair: R5(0x4e4652, 0x38323c, 0x26222a, 0x1a161c, 0x0c0a0e) },
];
const ALPHA: Pal = { skin: R5(0x868c9c, 0x666c7e, 0x4c5262, 0x343846, 0x1c1e28), belly: R5(0xa2a4b2, 0x868896, 0x6a6c7a, 0x4c4e5a, 0x2c2e36), iris: { lt: 0xffb07a, base: 0xff6a2a, dk: 0x7a2408, pupil: 0x060202 }, cry: 'violet', hair: R5(0x3a3640, 0x2a262e, 0x1c1a20, 0x121014, 0x08060a) };
const LEATH = R5(0xd0a272, 0xae8052, 0x8a6038, 0x624226, 0x3a2614);
const ROPE = R5(0xe0c890, 0xc2a670, 0xa08452, 0x76603a, 0x4a3c24);
const WOOD = R5(0xbc9466, 0x9a7448, 0x78562e, 0x563c1e, 0x322210);
const BONE = R5(0xfff4dc, 0xf0e0c0, 0xd8c49e, 0xa8946e, 0x6c5c44);
const EARIN = R5(0xe4b0a4, 0xc89488, 0xa8766c, 0x7e564e, 0x4e3430);
const TOOTH = 0xe8dcb4, TOOTH_SH = 0xbcae84, CLAW = 0x221c18, CLAW_HI = 0x5a5048, GUM = 0x6a2e30, MOUTH = 0x2a1012;

export function caveGoblinRig(o: CaveGoblinOpts = {}): RigSpec {
  const alpha = !!o.alpha;
  const sling = !!o.slinger;
  const v = (((o.variant ?? 0) % PALS.length) + PALS.length) % PALS.length;
  const pal = alpha ? ALPHA : PALS[v];
  const name = `cave_goblin${sling ? '_slinger' : ''}${alpha ? '_alpha' : ''}_v${v}`;
  const cb = new CB(name, VS);
  const seed = (alpha ? 41 : 5) + v * 13 + (sling ? 7 : 0);
  const cry = CRYSTAL[pal.cry];
  const SK = pal.skin;
  const eyeFl = eyeFlags(pal.iris);
  const eyeSet = new Set([pal.iris.lt, pal.iris.base, pal.iris.dk, pal.iris.pupil, 0xfff8ee]);
  const gloss = new Set([TOOTH, TOOTH_SH, CLAW, CLAW_HI]);
  const flags = (c: number) => (eyeSet.has(c) ? eyeFl(c) : gloss.has(c) ? VF.SOLID | VF.METAL : cryFlags(c));
  /** skin on a limb: creases running down it, crease rings at the joints */
  const limbSkin = (n: V, arc: number, along: number, vs: number, jointNear: boolean) => {
    const c = tone(SK, n, 0.08);
    if (jointNear) return frac(along / (vs * 2.5)) < 0.34 ? tex(SK, c, 1) : c;
    return tex(SK, c, grain(arc, along, vs, 6, 9));
  };
  const tattoo = (a: number, b: number, vs: number) => alpha && Math.abs(frac(a / (vs * 14) + tri(b / (vs * 10)) * 0.35) - 0.5) < 0.04;
  const ropeC = (s: number, arc: number, n: V, vs: number) => {
    const c = tone(ROPE, n, 0.1);
    return frac((s + arc * 0.8) / (vs * 3)) < 0.34 ? tex(ROPE, c, 1) : c;
  };

  // ================================================================ pelvis + belt + loincloth
  const HY = 0.5;
  cb.p('pelvis', undefined, [0, HY, 0]);
  const hips = Un(0.04, [ellF([0, HY + 0.035, -0.01], [0.11, 0.08, 0.085]), ...[1, -1].map((s) => ellF([s * 0.058, HY + 0.01, -0.04], [0.06, 0.065, 0.06]))]);
  const beltY = HY + 0.075;
  const belt: F = (x, y, z) => {
    const e = Math.hypot(x / 0.118, (z + 0.008) / 0.093) - 1;
    return Math.hypot(e * 0.1, y - beltY - 0.004 * Math.sin(Math.atan2(z, x) * 3)) - 0.012;
  };
  const knot = ellF([0.05, beltY - 0.005, 0.088], [0.022, 0.02, 0.016]);
  /** a hide flap: a curved sheet hanging from the belt, ragged along its hem */
  const flap = (zs: number, w: number, L: number, sd: number): F => (x, y, z) => {
    const t = (beltY - y) / L;
    const zc = zs * (0.093 + 0.025 * Math.sqrt(clamp(t, 0, 1)) + 0.02 * (x / w) ** 2);
    const hem = L * (1 - 0.12 * tri(x / 0.03 + sd));
    return Math.max(Math.abs(z - zc) - VS * 0.9, Math.abs(x) - w * (1 + 0.15 * t), y - beltY + 0.004, beltY - hem - y);
  };
  const flaps = [flap(1, 0.075, 0.2, seed * 0.1), flap(-1, 0.09, 0.17, seed * 0.3)];
  const pouch = ellF([0.12, beltY - 0.06, 0.03], [0.035, 0.045, 0.035]);
  const stoneBag = sling ? ellF([-0.125, beltY - 0.07, -0.02], [0.045, 0.055, 0.045]) : null;
  const bagStones = sling ? [0, 1, 2].map((k) => ellF([-0.12 + k * 0.014, beltY - 0.012, -0.03 + k * 0.012], [0.013, 0.013, 0.013])) : [];
  cb.rast('pelvis', [[-0.2, HY - 0.25, -0.2], [0.2, HY + 0.13, 0.2]], (x, y, z) => {
    let d = smin(hips(x, y, z), Math.min(belt(x, y, z), knot(x, y, z)), 0.004);
    for (const f of flaps) d = Math.min(d, f(x, y, z));
    d = smin(d, pouch(x, y, z), 0.008);
    if (stoneBag) d = smin(d, stoneBag(x, y, z), 0.008);
    for (const b of bagStones) d = Math.min(d, b(x, y, z));
    return d;
  }, (x, y, z, n) => {
    for (const b of bagStones) if (b(x, y, z) < 0.002) return n[1] > 0.3 ? cry.core : cry.light;
    if (belt(x, y, z) < 0.003 || knot(x, y, z) < 0.003) return ropeC(Math.atan2(z, x) * 0.1, y, n, VS);
    if (pouch(x, y, z) < 0.003 || (stoneBag && stoneBag(x, y, z) < 0.003)) {
      const c = tone(LEATH, n, 0.1);
      return Math.abs(z - 0.03 + (x - 0.12) * 0.2) < VS * 0.5 && stitch(y, VS) ? LEATH.lt : tex(LEATH, c, grain(x + z, y, VS, 5, 7));
    }
    for (const f of flaps) if (f(x, y, z) < 0.003) {
      const c = tone(LEATH, n, 0.1);
      if (Math.abs(Math.abs(x) - 0.055) < VS * 0.5 && stitch(y, VS)) return LEATH.hi; // sinew stitching
      if (beltY - y < 0.03) return tex(LEATH, c, 1);
      return tex(LEATH, c, grain(x, y, VS, 7, 10));
    }
    return limbSkin(n, x, z, VS, false);
  }, flags);

  // ================================================================ torso (hunched)
  const TP: V = [0, HY + 0.07, 0];
  cb.p('torso', 'pelvis', TP);
  const pecs = [1, -1].map((s) => ellF([s * 0.058, HY + 0.3, 0.095], [0.058, 0.042, 0.036]));
  const delts = [1, -1].map((s) => ellF([s * 0.148, HY + 0.345, 0.025], [0.05, 0.05, 0.052]));
  const torsoBase = Un(0.045, [
    ellF([0, HY + 0.15, 0.03], [0.1, 0.085, 0.085]), // slack belly
    ellF([0, HY + 0.28, 0.045], [0.128, 0.1, 0.095]), // ribcage
    ellF([0, HY + 0.355, 0.0], [0.15, 0.06, 0.085]), // trapezius / shoulders
    ellF([0, HY + 0.32, -0.055], [0.11, 0.085, 0.06]), // the hump
    capF([0, HY + 0.37, 0.05], [0, HY + 0.42, 0.11], 0.048, 0.042), // neck
    ...pecs, ...delts,
  ]);
  const knobs = [0, 1, 2, 3, 4, 5].map((s) => ellF([0, HY + 0.13 + s * 0.045, -0.072 - Math.sin(s * 0.55) * 0.038], [0.016, 0.013, 0.014]));
  const ribAt = (x: number, y: number) => Math.abs(x) > 0.07 && y > HY + 0.2 && y < HY + 0.35 && frac((y - HY - 0.2) / 0.028 - Math.abs(x) * 1.2) < 0.32;
  const torsoF: F = (x, y, z) => {
    let d = torsoBase(x, y, z);
    if (d < VS * 2 && ribAt(x, y) && z > -0.04) d -= VS * 0.5;
    for (const k of knobs) d = smin(d, k(x, y, z), 0.01);
    return d;
  };
  const tCry: Cry[] = [
    ...sprayS([0.05, HY + 0.34, -0.085], [0.35, 0.8, -0.7], alpha ? 0.3 : 0.22, cry, VS, seed, alpha ? 6 : 4, { spread: 0.6 }),
    ...[0, 1, 2].map((s) => crystalS([-0.03 + s * 0.02, HY + 0.18 + s * 0.05, -0.085], [-0.2, 0.6, -1], 0.08, 0.016, cry, VS, { seed: seed + s })),
  ];
  const tc = cryUnion(tCry);
  const necklace: F[] = [];
  const skulls: { c: V; f: F }[] = [];
  if (alpha) {
    for (let t = 0; t <= 14; t++) {
      const a = -1.15 + (t / 14) * 2.3;
      necklace.push(ellF([Math.sin(a) * 0.122, HY + 0.375 - Math.cos(a) * 0.06, Math.cos(a) * 0.1 + 0.04], [0.012, 0.009, 0.01]));
    }
    for (const s of [1, -1]) {
      const c: V = [s * 0.055, HY + 0.31, 0.142];
      skulls.push({ c, f: Un(0.008, [ellF(c, [0.02, 0.018, 0.017]), ellF(add(c, [0, -0.012, 0.014]), [0.011, 0.01, 0.014])]) });
    }
  }
  const bando: F[] = [];
  const bandoStones: V[] = [];
  if (sling) {
    for (let t = 0; t <= 26; t++) {
      const q = t / 26;
      const x = 0.135 - q * 0.27, y = HY + 0.37 - q * 0.22;
      const z = Math.sqrt(Math.max(0, 1 - (x / 0.15) ** 2)) * 0.1 + 0.05;
      if (t % 5 === 2) bandoStones.push([x, y, z + 0.012]);
    }
    bando.push((x, y, z) => {
      const q = clamp((0.135 - x) / 0.27, 0, 1);
      const yy = HY + 0.37 - q * 0.22;
      const zz = Math.sqrt(Math.max(0, 1 - (x / 0.15) ** 2)) * 0.1 + 0.05;
      return Math.max(Math.hypot(y - yy, Math.max(0, z - zz - 0.004)) - 0.014, Math.abs(x) - 0.15, zz - 0.012 - z);
    });
  }
  const bStones = bandoStones.map((p) => ellF(p, [0.012, 0.012, 0.01]));
  cb.rast('torso', [[-0.24, HY + 0.05, -0.28], [0.24, HY + 0.68, 0.22]], (x, y, z) => {
    let d = Math.min(torsoF(x, y, z), tc.f(x, y, z));
    for (const b of necklace) d = Math.min(d, b(x, y, z));
    for (const s of skulls) d = Math.min(d, s.f(x, y, z));
    for (const b of bando) d = Math.min(d, b(x, y, z));
    for (const b of bStones) d = Math.min(d, b(x, y, z));
    return d;
  }, (x, y, z, n, dd) => {
    if (tc.f(x, y, z) < torsoF(x, y, z) - 0.002) return tc.paint(x, y, z, n, dd);
    for (const b of bStones) if (b(x, y, z) < 0.002) return n[1] > 0.2 ? cry.core : cry.light;
    for (const b of bando) if (b(x, y, z) < 0.003) return tex(LEATH, tone(LEATH, n, 0.1), frac(x / (VS * 4)) < 0.25 ? 1 : 0);
    for (const s of skulls) if (s.f(x, y, z) < 0.003) {
      const q = sub([x, y, z], s.c);
      for (const sx of [1, -1]) if (Math.hypot(q[0] - sx * 0.009, q[1] - 0.002, q[2] - 0.012) < 0.0085) return BONE.dk; // sockets
      return tone(BONE, n, 0.1);
    }
    for (const b of necklace) if (b(x, y, z) < 0.003) return frac(Math.atan2(x, z) * 9) < 0.3 ? BONE.sh : tone(BONE, n, 0.1);
    if (tc.f(x, y, z) < VS * 1.8) return SK.sh; // the skin torn round the crystal roots
    for (const k of knobs) if (k(x, y, z) < 0.003) return tone(SK, n, 0.3);
    const c = tone(SK, n, 0.08);
    if (ribAt(x, y) && z > -0.04) return tex(SK, c, 2);
    if (ribAt(x, y + VS) && z > -0.04) return tex(SK, c, 1);
    const front = z > 0.02 && Math.abs(x) < 0.08 && y < HY + 0.24;
    if (tattoo(x, y, VS) && z > 0) return CRYSTAL.violet.light;
    if (front) return tex(pal.belly, tone(pal.belly, n, 0.08), frac((y - HY) / (VS * 5)) < 0.2 ? 1 : 0); // belly folds
    if (y > HY + 0.3 && z < 0.04) return tex(SK, c, pebble(x, z, VS, 3, 3)); // warty shoulders
    return tex(SK, c, grain(x, y, VS, 7, 10));
  }, flags);

  // ================================================================ head (fine grid)
  const HP: V = [0, HY + 0.415, 0.1];
  cb.p('head', 'torso', HP, HVS);
  const EYE = [1, -1].map((s) => ({ c: [s * 0.04, HY + 0.503, 0.214] as V, r: 0.023, s }));
  const brow = chainF([[-0.07, HY + 0.535, 0.198], [0, HY + 0.542, 0.222], [0.07, HY + 0.535, 0.198]], [0.017, 0.019, 0.017], 0.02, 1);
  const nose = chainF([[0, HY + 0.512, 0.228], [0, HY + 0.495, 0.262], [0, HY + 0.472, 0.292], [0, HY + 0.452, 0.294]], [0.014, 0.014, 0.017, 0.012], 0.012, 1);
  const alae = [1, -1].map((s) => ellF([s * 0.016, HY + 0.452, 0.278], [0.013, 0.011, 0.013]));
  const nostrils = [1, -1].map((s) => ellF([s * 0.011, HY + 0.445, 0.287], [0.0055, 0.0045, 0.0065]));
  const headBase = Un(0.022, [
    ellF([0, HY + 0.545, 0.095], [0.082, 0.085, 0.1]), // cranium
    ellF([0, HY + 0.53, 0.03], [0.07, 0.07, 0.06]), // occiput
    ellF([0, HY + 0.485, 0.172], [0.07, 0.07, 0.066]), // face
    capF(HP, [0, HY + 0.49, 0.1], 0.045, 0.06), // nape
    ...[1, -1].map((s) => ellF([s * 0.056, HY + 0.48, 0.2], [0.03, 0.02, 0.026])), // cheekbones
    ...[1, -1].map((s) => ellF([s * 0.042, HY + 0.478, 0.214], [0.026, 0.011, 0.012])), // lower lids
    ellF([0, HY + 0.445, 0.222], [0.062, 0.022, 0.036]), // upper lip / muzzle
  ]);
  const temples = [1, -1].map((s) => ellF([s * 0.084, HY + 0.51, 0.168], [0.02, 0.03, 0.03]));
  const upperTeeth: F[] = [];
  for (let t = -5; t <= 5; t++) {
    const x = t * 0.0105;
    const L = 0.008 + 0.009 * frac(Math.sin(t * 12.9 + seed) * 43758);
    const z = 0.252 - x * x * 3.2;
    upperTeeth.push(capF([x, HY + 0.446, z], [x + Math.sin(t * 3.7) * 0.003, HY + 0.443 - L, z + 0.002], 0.0055, 0.0032));
  }
  const hair: { f: F; c: Chain }[] = [];
  for (let h = 0; h < 8; h++) {
    const x = (h - 3.5) * 0.017;
    const c = chainF([[x, HY + 0.6, 0.06], [x * 1.25, HY + 0.56, -0.005], [x * 1.35, HY + 0.47, -0.02], [x * 1.4, HY + 0.4 - (h % 3) * 0.02, -0.01]], [0.0075, 0.007, 0.006, 0.0045], 0.004, 1);
    hair.push({ f: c.f, c });
  }
  const scalpN = alpha ? 7 : 3;
  const hCry: Cry[] = [];
  for (let s = 0; s < scalpN; s++) {
    const a = -0.9 + s * (1.8 / Math.max(1, scalpN - 1));
    const big = alpha ? (s === 3 ? 1.55 : 1) : 1;
    hCry.push(crystalS([Math.sin(a) * 0.062, HY + 0.6, 0.1 - Math.cos(a) * 0.015 + (alpha ? 0.02 : 0)], [Math.sin(a) * 0.55, 1, alpha ? -0.1 : -0.35], (alpha ? 0.15 : 0.075) * big, (alpha ? 0.02 : 0.013) * big, cry, HVS, { seed: seed + s * 3 }));
  }
  const hc = cryUnion(hCry);
  const headF: F = (x, y, z) => {
    let d = smin(headBase(x, y, z), Math.min(brow.f(x, y, z), nose.f(x, y, z)), 0.012);
    for (const a of alae) d = smin(d, a(x, y, z), 0.006);
    for (const t of temples) d = smax(d, -t(x, y, z), 0.015);
    for (const e of EYE) d = smax(d, -ellF(e.c, [e.r * 1.28, e.r * 1.2, e.r * 1.3])(x, y, z), 0.006);
    for (const nn of nostrils) d = smax(d, -nn(x, y, z), 0.003);
    d = smax(d, HY + 0.442 - y + Math.max(0, 0.17 - z) * 3, 0.005); // the mouth line, held a little open
    // forehead wrinkles and scalp warts as real relief
    if (d < HVS * 2 && z > 0.15 && y > HY + 0.55 && frac((y - HY) / (HVS * 4.5)) < 0.25) d += HVS * 0.45;
    for (const t of upperTeeth) d = Math.min(d, t(x, y, z));
    for (const h of hair) d = Math.min(d, h.f(x, y, z));
    return Math.min(d, hc.f(x, y, z));
  };
  cb.rast('head', [[-0.13, HY + 0.33, -0.06], [0.13, HY + 0.9, 0.32]], headF, (x, y, z, n, dd) => {
    if (hc.f(x, y, z) < 0.002) return hc.paint(x, y, z, n, dd);
    for (const t of upperTeeth) if (t(x, y, z) < 0.001) return n[2] > 0.5 ? TOOTH : TOOTH_SH;
    for (const h of hair) if (h.f(x, y, z) < 0.0015) return frac(h.c.at(x, y, z)[1] / (HVS * 3)) < 0.3 ? pal.hair.sh : tone(pal.hair, n, 0.1);
    for (const nn of nostrils) if (nn(x, y, z) < 0.003) return MOUTH;
    if (y < HY + 0.452 && z > 0.16 && Math.abs(x) < 0.066) return n[1] < -0.5 ? GUM : MOUTH;
    const c = tone(SK, n, 0.1);
    for (const e of EYE) {
      const de = Math.hypot(x - e.c[0], y - e.c[1], z - e.c[2]);
      if (de < e.r * 1.4) return SK.dk; // the lid rims
      if (de < e.r * 1.75 && y < e.c[1]) return frac((e.c[1] - y) / (HVS * 2.5)) < 0.4 ? tex(SK, c, 1) : c; // bags
    }
    if (hc.f(x, y, z) < HVS * 2.5) return SK.sh;
    if (brow.f(x, y, z) < 0.002) return frac(x / (HVS * 3)) < 0.3 && n[1] > 0 ? tex(SK, c, 1) : tex(SK, c, n[1] > 0.3 ? 2 : 0);
    if (nose.f(x, y, z) < 0.002) {
      const [, along] = nose.at(x, y, z);
      return n[1] < -0.3 ? tex(SK, c, 1) : frac(along / (HVS * 3)) < 0.2 ? tex(SK, c, 1) : c;
    }
    if (z > 0.15 && y > HY + 0.55 && frac((y - HY) / (HVS * 4.5)) < 0.25) return tex(SK, c, 1); // forehead wrinkles
    if (y > HY + 0.56 || z < 0.06) return tex(SK, c, pebble(Math.atan2(x, z - 0.1) * 0.09, y, HVS, 4, 4)); // warty scalp
    if (tattoo(x, y, HVS) && Math.abs(x) > 0.04) return CRYSTAL.violet.light;
    return tex(SK, c, grain(x, y, HVS, 7, 9));
  }, flags);
  const irisFor = pal.iris;
  for (const e of EYE) cb.rast('head', boxAround(e.c, e.r * 1.3), ellF(e.c, [e.r, e.r, e.r]), eyePaint(e.c, e.r, [e.s * 0.22, 0.04, 1], irisFor, { catchSide: -e.s, pupil: 0.6, slit: true, sclera: 0xd8cca0 }), flags);

  // ================================================================ jaw: underbite, tusks
  const JP: V = [0, HY + 0.455, 0.12];
  cb.p('jaw', 'head', JP, HVS);
  const tusks = [1, -1].map((s) => chainF([[s * 0.034, HY + 0.424, 0.243], [s * 0.039, HY + 0.455, 0.252], [s * 0.046, HY + 0.475, 0.246]], [0.0085, 0.006, 0.0025], 0.003, 1));
  const lowTeeth: F[] = [];
  for (let t = -3; t <= 3; t++) lowTeeth.push(capF([t * 0.0095, HY + 0.424, 0.25 - t * t * 0.001], [t * 0.0095, HY + 0.436 + (t & 1) * 0.003, 0.252 - t * t * 0.001], 0.0045, 0.003));
  const jawBase = Un(0.016, [
    ellF([0, HY + 0.418, 0.188], [0.062, 0.024, 0.06]),
    ellF([0, HY + 0.405, 0.234], [0.036, 0.026, 0.028]), // jutting chin
    ...[1, -1].map((s) => ellF([s * 0.056, HY + 0.43, 0.16], [0.024, 0.03, 0.04])), // jowls
    capF(JP, [0, HY + 0.41, 0.16], 0.04, 0.035),
  ]);
  cb.rast('jaw', [[-0.1, HY + 0.36, 0.07], [0.1, HY + 0.49, 0.28]], (x, y, z) => {
    let d = smax(jawBase(x, y, z), y - HY - 0.428, 0.004);
    for (const t of tusks) d = Math.min(d, t.f(x, y, z));
    for (const t of lowTeeth) d = Math.min(d, t(x, y, z));
    return d;
  }, (x, y, z, n) => {
    for (const t of tusks) if (t.f(x, y, z) < 0.001) return frac(t.at(x, y, z)[1] / (HVS * 2.5)) < 0.3 ? TOOTH_SH : TOOTH;
    for (const t of lowTeeth) if (t(x, y, z) < 0.001) return TOOTH_SH;
    if (y > HY + 0.422 && z < 0.245) return MOUTH;
    const c = tone(SK, n, 0.05);
    if (z > 0.2 && y < HY + 0.41) return tex(SK, c, pebble(x, y, HVS, 3, 3)); // a pitted chin
    return tex(SK, c, grain(x, z, HVS, 6, 8));
  }, flags);

  // ================================================================ ears: long, ragged, swept back
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'ear_l' : 'ear_r';
    const Eb: V = [s * 0.078, HY + 0.515, 0.1];
    cb.p(nm, 'head', Eb, HVS);
    const ev = nrm([s * 1, 0.32, -0.42]);
    const ew0: V = [0, 0.25, 1];
    const ew = nrm(sub(ew0, mul(ev, dot(ew0, ev))));
    const eu = cross(ev, ew);
    const EL = 0.25, EW = 0.05;
    const frame = (x: number, y: number, z: number) => {
      const q = sub([x, y, z], Eb);
      return [dot(q, eu), dot(q, ev), dot(q, ew)];
    };
    const Wd = (t: number, su: number) => {
      const tt = clamp(t, 0, 1);
      let w = EW * (0.75 + 0.35 * Math.sin(clamp(tt / 0.25, 0, 1) * Math.PI * 0.5)) * Math.pow(1 - tt, 0.85);
      // two notches torn from the upper rim
      if (su > 0) for (const nt of [0.42, 0.66]) w -= EW * 0.35 * Math.max(0, 1 - Math.abs(tt - nt) / 0.035);
      return w;
    };
    const cup = (su: number) => (0.5 * su * su) / EW;
    const earF: F = (x, y, z) => {
      const [su, sv, sw] = frame(x, y, z);
      const sheet = (Math.abs(sw - cup(su)) - 0.0065) / Math.sqrt(1 + (su / EW) ** 2);
      let d = Math.max(sheet, Math.abs(su) - Wd(sv / EL, su), -sv - 0.01, sv - EL);
      d = smin(d, ellF(add(Eb, mul(ev, 0.015)), [0.03, 0.035, 0.025])(x, y, z), 0.012);
      // the antihelix ridge down the middle of the cup
      d = smin(d, capF(add(Eb, add(mul(ev, 0.03), mul(ew, 0.006))), add(Eb, add(mul(ev, 0.16), mul(ew, 0.006))), 0.007, 0.003)(x, y, z), 0.005);
      return d;
    };
    cb.rast(nm, boxAround(add(Eb, mul(ev, EL * 0.5)), [0.16, 0.12, 0.14]), earF, (x, y, z, n) => {
      const [su, sv, sw] = frame(x, y, z);
      const c = tone(SK, n, 0.1);
      if (Math.abs(su) > Wd(sv / EL, su) - HVS * 1.2) return tex(SK, c, 1); // ragged rim
      if (sw > cup(su) + 0.002) {
        const ci = tone(EARIN, n, 0.1);
        return frac(sv / (HVS * 4)) < 0.22 ? tex(EARIN, ci, 1) : ci;
      }
      return tex(SK, c, grain(su, sv, HVS, 6, 9));
    }, flags);
  }

  // ================================================================ arms (left; mirrored) and hands
  const sh: V = [0.152, HY + 0.345, 0.03], el: V = [0.205, HY + 0.165, 0.06], wr: V = [0.235, HY + 0.0, 0.12];
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'l' : 'r';
    const M = (p: V): V => [p[0] * s, p[1], p[2]];
    cb.p(`arm_${nm}`, 'torso', M(sh), AVS);
    const upper = Un(0.02, [capF(sh, el, 0.04, 0.03), ellF(L3(sh, el, 0.45), [0.034, 0.05, 0.036]), ellF(add(L3(sh, el, 0.5), [0.01, 0, -0.02]), [0.028, 0.045, 0.028])]);
    const uA = around(sh, el);
    cb.rast(`arm_${nm}`, mirBox(boxOf([sh, el], 0.07), s), (x, y, z) => upper(x * s, y, z), (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      const along = Math.hypot(X - sh[0], y - sh[1], z - sh[2]);
      if (tattoo(uA([X, y, z]) * 0.035, along, AVS)) return CRYSTAL.violet.light;
      return limbSkin(N, uA([X, y, z]) * 0.035, along, AVS, along > 0.2);
    }, flags);
    cb.p(`fore_${nm}`, `arm_${nm}`, M(el), AVS);
    const fore = Un(0.018, [capF(el, wr, 0.033, 0.023), ellF(L3(el, wr, 0.25), [0.034, 0.045, 0.032]), ellF(el, [0.034, 0.032, 0.034])]);
    const fA = around(el, wr);
    const palm = ellF(add(wr, [0.004, -0.035, 0.012]), [0.022, 0.036, 0.032]);
    const fingers: Chain[] = [];
    for (let f = 0; f < 4; f++) {
      const fz = wr[2] - 0.018 + f * 0.015;
      fingers.push(chainF([[wr[0] + 0.006, wr[1] - 0.065, fz], [wr[0] + 0.009, wr[1] - 0.105, fz + 0.018], [wr[0] + 0.006, wr[1] - 0.128, fz + 0.04], [wr[0] + 0.002, wr[1] - 0.133, fz + 0.058]], [0.0105, 0.0095, 0.0085, 0.005], 0.004, 1.15));
    }
    fingers.push(chainF([[wr[0] - 0.012, wr[1] - 0.04, wr[2] + 0.028], [wr[0] - 0.018, wr[1] - 0.068, wr[2] + 0.052], [wr[0] - 0.016, wr[1] - 0.085, wr[2] + 0.07]], [0.011, 0.0095, 0.005], 0.004, 1.1));
    const bracer = (x: number, y: number, z: number) => {
      const q = sub([x, y, z], el), ax = nrm(sub(wr, el));
      const t = dot(q, ax);
      const r = Math.hypot(...sub(q, mul(ax, t)));
      return Math.max(r - (0.033 - t * 0.06) - 0.006, Math.abs(t - 0.095) - 0.04);
    };
    const elbowCry = crystalS(add(el, [0.02, 0.0, -0.03]), [0.3, 0.2, -1], 0.06, 0.012, cry, AVS, { seed: seed + 21 });
    cb.rast(`fore_${nm}`, mirBox(boxOf([el, wr, add(wr, [0, -0.14, 0.08])], 0.08), s), (x, y, z) => {
      const X = x * s;
      let d = Math.min(smin(fore(X, y, z), palm(X, y, z), 0.015), bracer(X, y, z), elbowCry.f(X, y, z));
      for (const f of fingers) d = smin(d, f.f(X, y, z), 0.006);
      return d;
    }, (x, y, z, n, dd) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      if (elbowCry.f(X, y, z) < 0.002) return elbowCry.paint(X, y, z, N, dd);
      for (const f of fingers) {
        if (f.f(X, y, z) > 0.002) continue;
        const [i, along, t, L] = f.at(X, y, z);
        if (i === f.J.length - 2 && t > L * 0.25) return N[1] > 0.2 ? CLAW_HI : CLAW;
        return limbSkin(N, X + z, along, AVS, t < 0.008 || t > L - 0.008);
      }
      if (bracer(X, y, z) < 0.003) {
        const q = sub([X, y, z], el), t = dot(q, nrm(sub(wr, el)));
        const c = tone(LEATH, N, 0.1);
        return frac((t + fA([X, y, z]) * 0.01) / (AVS * 4)) < 0.25 ? tex(LEATH, c, 1) : tex(LEATH, c, weave(fA([X, y, z]) * 0.03, t, AVS, 3, 4) === 2 ? 2 : 0);
      }
      const along = Math.hypot(X - el[0], y - el[1], z - el[2]);
      const arc = fA([X, y, z]) * 0.03;
      if (Math.abs(arc - 0.006 * Math.sin(along * 60)) < AVS * 0.5 && along > 0.04 && along < 0.14) return tex(SK, tone(SK, N, 0.08), 1); // a vein
      if (tattoo(arc, along, AVS)) return CRYSTAL.violet.light;
      return limbSkin(N, arc, along, AVS, along < 0.035);
    }, flags);
  }

  // ================================================================ legs (left; mirrored) and feet
  const hp: V = [0.075, HY - 0.01, 0], kn: V = [0.088, 0.285, 0.075], an: V = [0.09, 0.08, -0.012];
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'l' : 'r';
    const M = (p: V): V => [p[0] * s, p[1], p[2]];
    cb.p(`thigh_${nm}`, 'pelvis', M(hp));
    const thigh = Un(0.025, [capF(hp, kn, 0.054, 0.038), ellF(add(L3(hp, kn, 0.45), [0, 0, 0.018]), [0.045, 0.075, 0.04])]);
    const tA = around(hp, kn);
    cb.rast(`thigh_${nm}`, mirBox(boxOf([hp, kn], 0.08), s), (x, y, z) => thigh(x * s, y, z), (x, y, z, n) => {
      const X = x * s;
      const along = Math.hypot(X - hp[0], y - hp[1], z - hp[2]);
      return limbSkin([n[0] * s, n[1], n[2]], tA([X, y, z]) * 0.045, along, VS, along > 0.19);
    }, flags);
    cb.p(`shin_${nm}`, `thigh_${nm}`, M(kn), WVS);
    const shin = Un(0.02, [capF(kn, an, 0.038, 0.026), ellF(kn, [0.038, 0.04, 0.038]), ellF(add(L3(kn, an, 0.3), [0, 0, -0.02]), [0.032, 0.055, 0.03])]);
    const sA = around(kn, an);
    const heel = ellF([an[0], 0.035, an[2] - 0.012], [0.032, 0.03, 0.046]);
    const toes: Chain[] = [-1, 0, 1].map((t) => chainF([[an[0] + t * 0.02, 0.028, an[2] + 0.02], [an[0] + t * 0.032, 0.022, an[2] + 0.085], [an[0] + t * 0.038, 0.014, an[2] + 0.125], [an[0] + t * 0.04, 0.004, an[2] + 0.148]], [0.016, 0.014, 0.011, 0.005], 0.005, 1.12));
    toes.push(chainF([[an[0] - 0.026, 0.05, an[2] - 0.02], [an[0] - 0.036, 0.024, an[2] - 0.05], [an[0] - 0.036, 0.006, an[2] - 0.062]], [0.009, 0.007, 0.003], 0.003, 1));
    const wrapF = (x: number, y: number, z: number) => {
      const q = sub([x, y, z], kn), ax = nrm(sub(an, kn));
      const t = dot(q, ax);
      const r = Math.hypot(...sub(q, mul(ax, t)));
      return Math.max(r - (0.036 - t * 0.05) - 0.005, Math.abs(t - 0.14) - 0.055);
    };
    cb.rast(`shin_${nm}`, mirBox(boxOf([kn, an, [an[0], 0, an[2] + 0.16], [an[0], 0, an[2] - 0.08]], 0.07), s), (x, y, z) => {
      const X = x * s;
      let d = Math.min(smin(shin(X, y, z), heel(X, y, z), 0.025), wrapF(X, y, z));
      for (const t of toes) d = smin(d, t.f(X, y, z), 0.008);
      return Math.max(d, -y);
    }, (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      for (const t of toes) {
        if (t.f(X, y, z) > 0.002) continue;
        const [i, along, tt, L] = t.at(X, y, z);
        if (i === t.J.length - 2 && tt > L * 0.2) return N[1] > 0.2 ? CLAW_HI : CLAW;
        return limbSkin(N, X, along, WVS, tt < 0.008);
      }
      if (wrapF(X, y, z) < 0.003) {
        const q = sub([X, y, z], kn), t = dot(q, nrm(sub(an, kn)));
        const c = tone(LEATH, N, 0.1);
        return frac((t - sA([X, y, z]) * 0.012) / (WVS * 4)) < 0.25 ? tex(LEATH, c, 1) : c; // a spiral wrap
      }
      const along = Math.hypot(X - kn[0], y - kn[1], z - kn[2]);
      if (heel(X, y, z) < 0.003 && y < 0.05) return tex(SK, tone(SK, N, 0.05), pebble(X, z, WVS, 3, 3));
      return limbSkin(N, sA([X, y, z]) * 0.035, along, WVS, along < 0.04);
    }, flags);
  }

  // ================================================================ weapon (right hand)
  const grip: V = [-wr[0] - 0.004, wr[1] - 0.075, wr[2] + 0.03];
  cb.p('weapon', 'fore_r', grip, WVS);
  if (!sling) {
    const L = alpha ? 1.7 : 1.5;
    const butt: V = add(grip, [0, -L * 0.3, -0.06]);
    const top: V = add(grip, [0, L * 0.7, 0.14]);
    const ax = nrm(sub(top, butt));
    const shaft = capF(butt, top, 0.017, 0.015);
    const lash = [0.0, 0.86, 0.91].map((t) => L3(butt, top, t));
    const lashF = (x: number, y: number, z: number) => Math.min(...lash.map((p) => {
      const q = sub([x, y, z], p), t = dot(q, ax);
      return Math.max(Math.hypot(...sub(q, mul(ax, t))) - 0.024, Math.abs(t) - 0.022);
    }));
    const ch = L3(butt, top, 0.82);
    const cord = capF(ch, add(ch, [0.022, -0.08, 0.01]), 0.004, 0.004);
    const charm = ellF(add(ch, [0.022, -0.1, 0.01]), [0.016, 0.022, 0.012]);
    const head = crystalS(L3(butt, top, 0.93), ax, alpha ? 0.34 : 0.26, alpha ? 0.04 : 0.032, alpha ? CRYSTAL.violet : CRYSTAL.cyan, WVS, { seed: seed + 50, tip: 0.45 });
    cb.rast('weapon', boxOf([butt, add(top, mul(ax, 0.4)), add(ch, [0.03, -0.13, 0])], 0.06), (x, y, z) => Math.min(shaft(x, y, z), lashF(x, y, z), cord(x, y, z), charm(x, y, z), head.f(x, y, z)), (x, y, z, n, dd) => {
      if (head.f(x, y, z) < 0.002) return head.paint(x, y, z, n, dd);
      if (charm(x, y, z) < 0.003) return frac(y / (WVS * 2)) < 0.3 ? BONE.sh : tone(BONE, n, 0.1);
      const along = dot(sub([x, y, z], butt), ax);
      if (lashF(x, y, z) < 0.003 || cord(x, y, z) < 0.002) return ropeC(along, Math.atan2(x - grip[0], z - grip[2]) * 0.02, n, WVS);
      const c = tone(WOOD, n, 0.1);
      return tex(WOOD, c, grain(Math.atan2(x - grip[0], z - grip[2]) * 0.02, along, WVS, 4, 12));
    }, flags);
  } else {
    // the sling: two cords from the fist down to a hide cradle holding a glowing stone
    const pouch: V = add(grip, [-0.02, -0.3, 0.05]);
    const cords = [-0.015, 0.015].map((dz) => chainF([grip, add(grip, [-0.01, -0.15, 0.03 + dz]), add(pouch, [0, 0.028, dz * 2])], [0.0055, 0.005, 0.005], 0.003, 1));
    const cradle: F = (x, y, z) => smax(ellF(pouch, [0.032, 0.024, 0.045])(x, y, z), y - pouch[1] - 0.008, 0.006);
    const stone = ellF(add(pouch, [0, 0.012, 0]), [0.02, 0.02, 0.02]);
    cb.rast('weapon', boxOf([grip, pouch], 0.07), (x, y, z) => Math.min(...cords.map((c) => c.f(x, y, z)), cradle(x, y, z), stone(x, y, z)), (x, y, z, n) => {
      if (stone(x, y, z) < 0.002) return n[1] > 0.3 ? cry.core : cry.light;
      if (cradle(x, y, z) < 0.003) return tex(LEATH, tone(LEATH, n, 0.1), frac(z / (WVS * 3)) < 0.3 ? 1 : 0);
      return ropeC(y, x + z, n, WVS);
    }, flags);
  }
  cb.sock('hand_r', 'fore_r', grip);
  cb.sock('mouth', 'jaw', [0, HY + 0.42, 0.25]);
  cb.sock('head_top', 'head', [0, HY + 0.64, 0.1]);

  const spec = cb.build({});
  let top = 0;
  const hd = cb.get('head');
  hd.model.forEach((_x, y) => (top = Math.max(top, (y + 1) * HVS)));
  spec.meta = {
    height: top,
    radius: 0.32,
    kind: 'cave_goblin',
    alpha,
    slinger: sling,
    headY: HY + 0.5,
    headFrac: (HY + 0.4) / top,
    hit: [
      { node: 'head', offset: [0, 0.09, 0.08], r: 0.12, part: 'head', weak: 1.5 },
      { node: 'torso', offset: [0, 0.2, 0.02], r: 0.17, part: 'torso' },
      { node: 'pelvis', offset: [0, 0.0, 0], r: 0.14, part: 'torso' },
    ],
  };
  void locks;
  void furOff;
  return spec;
}

type Chain = ReturnType<typeof chainF>;
/** a box authored on the left (+x) mirrored to side s */
function mirBox(b: [V, V], s: number): [V, V] {
  return s > 0 ? b : [[-b[1][0], b[0][1], b[0][2]], [-b[0][0], b[1][1], b[1][2]]];
}
