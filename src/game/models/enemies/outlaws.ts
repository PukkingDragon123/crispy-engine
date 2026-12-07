// THE SKELETON OUTLAWS: one SDF sculpt kit (the method of enemies/undead.ts and beastkin.ts, the kit in
// enemies/sdf.ts) for Set's revenant posse: the gunslinger, the dune outlaw on his sandboard, the
// mariachi, the sharpshooter, the shotgunner, Lasso Lucy, the tumbleweed bandit, the bomber, the
// cactus husk and the dung skeleton. All built at true size, so the in-game scale stays 1 (alphas 1.32).
//  - Grids, per part (PartSpec.vs): the body, clothes, legs and boots at 1/64 m; the skull, jaw, eyes,
//    brows, both arms and hands and the chest detail (ribs, sternum, spine, buttons, knots) at 1/110 m;
//    hats, guitars and the board's fittings at 1/80 m; revolvers and spurs at 1/160 m, long guns at 1/128.
//  - A clean, polished bone skeleton: a real skull (vault, brow ridges, cheekbones and zygomatic arches,
//    a pear-shaped nasal cavity, deep orbits, temple hollows, sutures and the temporal line, teeth and a
//    hinged mandible) with a modelled ember deep in each socket; a ribcage of separate ribs that slope
//    down to costal cartilage and a sternum, clavicles, a knobbed spine with cervical and lumbar
//    vertebrae, ilium blades and crests above the gun belt; humerus, radius and ulna, carpals and jointed
//    finger bones closed round a grip. Bone is painted in plane tones with engraved hatching at each step.
//  - Every material carries designed texture (CONTRACT.md rule 4): felt with brushing, stitched brims and
//    ribbon bands; leather grain, basket-weave tooling and stitched edges; pinstripe wool, warp-and-weft
//    canvas, denim; a printed bandana; serape stripes and diamonds; charro embroidery; engraved metal.
//  - The figure stands like a gunfighter: hips set, knees soft, a slight hunch, the head pushed forward
//    and tipped down, the gun hand loose by the holster.
// Part names follow the humanoid animation (pelvis, torso, head, jaw, eye_*, brow_*, arm_*, fore_*,
// thigh_*, shin_*) plus hat, gun (muzzle), gun_l, coat, board, guitar, lasso, weed, fuse (fuse_tip),
// ball, and bandage1-3 / tail for the parts anim/enemyAnim.ts sways (bandana tails, rope, flies).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, VF, mix } from './real/sculpt';
import { type Box, type F, type Paint, type Ramp, type V, GLOW, LD, METAL, L3, Un, add, boxAround, boxF, capF, carve, clamp, cross, dot, ellF, faceUV, frac, fx, grain, ihash, lerp, lit, loft, mul, nrm, rast, shd, smax, smin, sstep, sub, toLocal, toWorld, tone, tri } from './sdf';
import { GOLD, bbox } from '../nile/sdfBoss';
import { revolverInto, starInto } from './bossHD';
import { handOpen } from './undead';
import { defaultExpressions } from '../toon/humanoid';

export const OUTLAW_VS = 1 / 56;
const VS = OUTLAW_VS;
const HVS = 1 / 100;
const TVS = 1 / 80;
const GVS = 1 / 160;
const LVS = 1 / 100;
const FVS = 1 / 240;
const EXPR = ['neutral', 'angry', 'hurt', 'surprised', 'laugh', 'smug', 'dead', 'stunned', 'happy'];
const memo = new Map<string, RigSpec>();
const once = (key: string, make: () => RigSpec) => memo.get(key) ?? (memo.set(key, make()), memo.get(key)!);

// ====================================================================== palette
const R5 = (hi: number, lt: number, base: number, sh: number, dk: number): Ramp => ({ hi, lt, base, sh, dk });
const BONE = R5(0xfbf2de, 0xefdfbe, 0xd9c49c, 0xab9068, 0x64503a); // clean polished bone
const BONE_A = R5(0xece6da, 0xd2c8b6, 0xb2a690, 0x837864, 0x484032); // the alphas: ash bone
const CART = R5(0xf6e2b6, 0xe4c890, 0xc8a46a, 0x967444, 0x5a4426); // costal cartilage
const IVR = R5(0xfffaea, 0xf6ecd2, 0xe4d4b0, 0xb8a47e, 0x76664a);
const BLK = 0x120a06, GUM = 0x3a1810;
const F_BLK = R5(0x5c5452, 0x423c3b, 0x2e2a2a, 0x201d1d, 0x100e0e);
const F_BRN = R5(0xa07a58, 0x825e40, 0x64462e, 0x48321f, 0x2a1c10);
const F_GRY = R5(0xb0aaa2, 0x928c84, 0x726c66, 0x534e49, 0x302d2a);
const F_TAN = R5(0xe6c894, 0xccaa74, 0xac8a56, 0x80643a, 0x4c3a1e);
const F_PNK = R5(0xf8b4be, 0xe8909e, 0xcc6c7e, 0x9c4a5c, 0x5e2a38);
const F_PLUM = R5(0xb07890, 0x8a5670, 0x6a3c54, 0x4a283a, 0x2a1420);
const LEA = R5(0xb47c4c, 0x926036, 0x704626, 0x503018, 0x2e1a0c);
const LEA_DK = R5(0x62493a, 0x48362a, 0x32261d, 0x221a14, 0x110c09);
const LEA_RD = R5(0xb4523c, 0x8e3a2a, 0x6c2a1e, 0x4a1c14, 0x280c08);
const SUEDE = R5(0xd8a878, 0xbe8c5c, 0xa07044, 0x76502e, 0x463018);
const DENIM = R5(0x8aa2c0, 0x6a84a6, 0x4e6888, 0x364c66, 0x1e2c3e);
const CANV = R5(0xd2bf98, 0xb8a27a, 0x98835e, 0x725f42, 0x443826);
const SHIRT = R5(0xfaf5ea, 0xece3cf, 0xd6cab0, 0xaca084, 0x6c624e);
const RED = R5(0xec7a5e, 0xd25840, 0xae3c2c, 0x82281e, 0x4a140e);
const BLUE = R5(0x78a4e0, 0x5482c4, 0x3c62a2, 0x284476, 0x142446);
const TEAL = R5(0x7cd2c4, 0x50b2a4, 0x348e82, 0x22665e, 0x103a36);
const BLKC = R5(0x625e6a, 0x484450, 0x322f38, 0x222028, 0x121016);
const OIL = R5(0xa2845e, 0x846644, 0x664c30, 0x48341f, 0x281c10);
const SETRED = R5(0xc84a38, 0xa23226, 0x80241a, 0x5a1810, 0x320a06);
const WOOL = R5(0x9a948c, 0x7a756e, 0x5e5a54, 0x44413c, 0x262422);
const IRONR = R5(0x9aa0a6, 0x767c84, 0x565b62, 0x3a3e44, 0x1e2024);
const BRASS = R5(0xfff0b0, 0xe8c870, 0xc49a44, 0x8a6626, 0x4a3410);
const SILV = R5(0xffffff, 0xe4eaf2, 0xaab4c2, 0x6c7684, 0x3a4048);
const BLUED = R5(0x95a2b8, 0x66728a, 0x434d62, 0x2c3344, 0x161a24);
const WAL = R5(0xbc8452, 0x99643a, 0x784828, 0x543018, 0x2e1a0a);
const SPRUCE = R5(0xf8e0aa, 0xeac88a, 0xd0a86a, 0xa2804a, 0x624a2a);
const ROSEW = R5(0x965436, 0x763e24, 0x5a2c18, 0x3e1c0e, 0x220e06);
const ROPE = R5(0xecd6a4, 0xd0b47e, 0xb0925c, 0x84683e, 0x4e3e20);
const TWIG = R5(0xeed6a2, 0xd4b67c, 0xb4945a, 0x86683a, 0x4e3c1e);
const CACT = R5(0xa6d07a, 0x7cb052, 0x5c903c, 0x426c2a, 0x264218);
const AREO = R5(0xfffcec, 0xf4ecd4, 0xded2b2, 0xb2a684, 0x706850);
const DYN = R5(0xf47460, 0xdc5040, 0xbc362c, 0x8c241c, 0x54140e);
const DUNG = R5(0xa47c4e, 0x84603a, 0x66482c, 0x4a321e, 0x2a1c10);
const STRAW = R5(0xfff2b8, 0xf0d890, 0xd4b868, 0xa28848, 0x625028);
const FLY = R5(0x4a5c48, 0x2e3c30, 0x1c2620, 0x121a16, 0x080c0a);
const PETAL = R5(0xfff0f6, 0xffc4dc, 0xf490b8, 0xc85c88, 0x82304e);
const SUN = R5(0xfff8c0, 0xffe070, 0xf2b830, 0xb8801a, 0x6a4808);
interface Glow { core: number; hi: number; base: number; dk: number; sock: number }
const EMB: Glow = { core: 0xfff4c8, hi: 0xffb64a, base: 0xf25a1c, dk: 0x7c1c08, sock: 0x5e1c0a };
const EMB_R: Glow = { core: 0xffe8d4, hi: 0xff6c3c, base: 0xe2221a, dk: 0x6a0a08, sock: 0x500c08 };
const EMB_GD: Glow = { core: 0xfffbe2, hi: 0xffde70, base: 0xeaa622, dk: 0x6a4608, sock: 0x4a300a };
const EMB_G: Glow = { core: 0xf6ffd8, hi: 0xd4f264, base: 0x8ec222, dk: 0x3a5a08, sock: 0x24380a };
const SPARK = { core: 0xfffbd0, hi: 0xffd050, base: 0xff7a20 };
const WING = 0xdceaf6, WING_V = 0xa8bccc, FLYEYE = 0x9a2418;

const METALS = new Set<number>();
for (const r of [GOLD, BRASS, SILV, IRONR, BLUED]) for (const c of [r.hi, r.lt, r.base, r.sh, r.dk]) METALS.add(c);
const GLOWS = new Set<number>([SPARK.core, SPARK.hi, SPARK.base]);
const EMIS = new Set<number>();
for (const g of [EMB, EMB_R, EMB_GD, EMB_G]) {
  for (const c of [g.core, g.hi, g.base]) GLOWS.add(c);
  EMIS.add(g.dk);
}
const flOf = (c: number) => (GLOWS.has(c) ? GLOW : EMIS.has(c) ? VF.SOLID | VF.EMISSIVE : METALS.has(c) ? METAL : 0);

// ====================================================================== textures
const T3 = [0.9, 0.52, -0.4];
/** plane tone with engraved hatching: where the painted light crosses a tone step the two tones
 *  alternate in one-voxel lines along u, so each step reads as a hatch, never as noise */
function toneH(R: Ramp, n: V, u: number, vs: number, bias = 0, w = 0.07): number {
  const l = dot(n, LD) + bias;
  const C = [R.hi, R.lt, R.base, R.sh];
  for (let i = 0; i < 3; i++) if (Math.abs(l - T3[i]) < w) return frac(u / (2 * vs)) < 0.5 ? C[i] : C[i + 1];
  return l > 0.9 ? R.hi : l > 0.52 ? R.lt : l < -0.4 ? R.sh : R.base;
}
type Weave = 'plain' | 'stripe' | 'rib' | 'denim' | 'serge';
/** woven cloth: plane tone, the threads one tone off and laid along the grid so long runs still merge:
 *  plain weave (warp ribs, staggered weft ticks), a pinstripe, canvas ribs, denim, wool serge */
function clothC(R: Ramp, n: V, p: V, w: Weave, vs = VS, bias = 0.04): number {
  const c = tone(R, n, bias);
  const [a, b] = faceUV(p[0], p[1], p[2], n);
  const A = a / vs, B = b / vs;
  void B;
  if (w === 'stripe') return frac(A / 5) < 0.2 ? lit(R, c) : c;
  if (w === 'rib') return frac(A / 3) < 0.34 ? shd(R, c) : c;
  if (w === 'serge') return frac(A / 5) < 0.2 && c !== R.hi ? shd(R, c) : c;
  if (w === 'denim') return frac(A / 4) < 0.25 && c !== R.hi ? shd(R, c) : c;
  return frac(A / 6) < 0.17 && c !== R.hi ? shd(R, c) : c;
}
/** leather: plane tone and grain creases with a lit lip */
function leaC(R: Ramp, n: V, p: V, vs = VS, bias = 0.06): number {
  const c = tone(R, n, bias);
  const [a, b] = faceUV(p[0], p[1], p[2], n);
  const k = grain(a, b, vs, 6, 9);
  return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
}
/** basket-weave tooling: 4-voxel cells of three pressed lines, turned 90 degrees cell to cell */
function basket(R: Ramp, c: number, a: number, b: number, vs: number): number {
  const A = a / vs, B = b / vs, ca = Math.floor(A / 4), cb = Math.floor(B / 4);
  const along = (ca + cb) & 1 ? A : B;
  return frac(along / 4) * 4 < 1 ? shd(R, c) : c;
}
/** a dashed stitch along s: 2 on, 1 off */
const dash = (s: number, vs: number) => frac(s / (3 * vs)) < 0.62;
/** first z from the front where f + off <= 0 at (x, y): with off < 0, that far outside the surface */
function frontZ(f: F, x: number, y: number, off = 0) {
  for (let z = 0.5; z > -0.4; z -= 0.003) if (f(x, y, z) + off <= 0) return z;
  return 0;
}
const segBox = (a: V, b: V, r: number): Box => [[Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]];
/** position along a segment, metres from a */
const along = (a: V, b: V) => {
  const u = nrm(sub(b, a));
  return (p: V) => dot(sub(p, a), u);
};
/** angle round a limb axis a->b (0 = front, +pi/2 = the figure's left) */
const roundA = (a: V, b: V) => {
  const u = nrm(sub(b, a));
  const f = nrm(sub([0, 0, 1], mul(u, u[2])));
  const l = cross(u, f);
  return (p: V) => {
    const d = sub(p, a);
    return Math.atan2(dot(d, l), dot(d, f));
  };
};

// ====================================================================== the rig builder: parts on their own grids
class OB extends RBm {
  vsOf = new Map<string, number>();
  constructor(name: string) {
    super(name, VS);
  }
  /** a part with its pivot in metres on grid vs */
  p(name: string, parent: string | undefined, pivot: V, vs = VS): Sc {
    this.vsOf.set(name, vs);
    return new Sc(this.part(name, parent, [pivot[0] / vs, pivot[1] / vs, pivot[2] / vs]), vs);
  }
  get(name: string): Sc {
    return new Sc(this.m(name), this.vsOf.get(name) ?? VS);
  }
  sk(name: string, part: string, at: V) {
    const v = this.vsOf.get(part) ?? VS;
    this.socket(name, part, [at[0] / v, at[1] / v, at[2] / v]);
  }
  topY(skip?: RegExp) {
    let top = 0;
    for (const p of this.parts) {
      if (skip && skip.test(p.name)) continue;
      const v = this.vsOf.get(p.name) ?? VS;
      p.model.forEach((_x, y) => void (top = Math.max(top, (y + 1) * v)));
    }
    return top;
  }
  out(meta: Record<string, unknown>): RigSpec {
    const spec = this.build(meta);
    for (const p of spec.parts) {
      const v = this.vsOf.get(p.name) ?? VS;
      if (v !== VS) p.vs = v;
      if (!p.parent) continue;
      const k = v / (this.vsOf.get(p.parent) ?? VS);
      p.attach = [p.pivot[0] * k, p.pivot[1] * k, p.pivot[2] * k];
    }
    return spec;
  }
}

// ====================================================================== the figure (metres; left = +X, faces +Z)
export interface OJ {
  A: V; K: V; H: V; P: V; W: V; C: V; S: V; NB: V; N: V; E: V; Wr: V; Er: V; Wrr: V;
  hsc: number; pitch: number; hunch: number; b: number; toe: number; lift: number;
}
type JK = 'A' | 'K' | 'H' | 'P' | 'W' | 'C' | 'S' | 'NB' | 'N' | 'E' | 'Wr' | 'Er' | 'Wrr';
/** the gunfighter: 1.75 m to the crown, hips set, knees soft, a slight hunch, the head forward */
const BASE: Record<JK, V> = {
  A: [0.108, 0.088, -0.03], K: [0.113, 0.49, 0.026], H: [0.092, 0.9, -0.004], P: [0, 0.935, -0.012], W: [0, 1.04, -0.03],
  C: [0, 1.27, -0.006], S: [0.186, 1.44, -0.03], NB: [0, 1.462, -0.046], N: [0, 1.552, 0.022],
  E: [0.226, 1.176, -0.062], Wr: [0.252, 0.94, -0.004], Er: [-0.216, 1.176, -0.05], Wrr: [-0.244, 0.946, 0.056],
};
interface JO { k?: number; b?: number; lift?: number; hsc?: number; pitch?: number; hunch?: number; set?: Partial<Record<JK, V>> }
function mkJ(o: JO = {}): OJ {
  const k = o.k ?? 1, b = o.b ?? 1, lift = o.lift ?? 0;
  const s = { ...BASE, ...(o.set ?? {}) };
  const m = (p: V, wx = 1): V => [p[0] * k * wx, p[1] * k + lift, p[2] * k];
  return {
    A: m(s.A, b), K: m(s.K, b), H: m(s.H, b), P: m(s.P), W: m(s.W), C: m(s.C), S: m(s.S, b), NB: m(s.NB), N: m(s.N),
    E: m(s.E, b), Wr: m(s.Wr, b), Er: m(s.Er, b), Wrr: m(s.Wrr, b),
    hsc: (o.hsc ?? 1.12) * k, pitch: o.pitch ?? 0.06, hunch: o.hunch ?? 0.08, b, toe: 0.14, lift,
  };
}
const armJ = (J: OJ, s: number) => (s > 0 ? { S: J.S, E: J.E, Wr: J.Wr } : { S: fx(J.S, -1), E: J.Er, Wr: J.Wrr });

/** the clothing envelope: the smooth body a coat, shirt or trousers drapes over (no flesh is built) */
interface Env { T: F; P: F; th: F[]; sh: F[]; up: F[]; fo: F[] }
function envF(J: OJ): Env {
  const { C, S, NB, N, W, P, H, b } = J, hu = J.hunch;
  const big: F[] = [
    ellF([0, W[1] + 0.02, W[2] - 0.004], [0.106 * b, 0.09, 0.079 * b]),
    ellF([0, W[1] + 0.12, W[2] + 0.006], [0.118 * b, 0.09, 0.086 * b]),
    ellF(C, [0.146 * b, 0.17, 0.113 * b], [hu, 0, 0]),
    ellF([0, C[1] + 0.105, C[2] - 0.028], [0.14 * b, 0.092, 0.098 * b], [hu, 0, 0]),
    capF([0, NB[1] - 0.03, NB[2]], add(N, [0, -0.03, -0.03]), 0.052, 0.042),
  ];
  for (const s of [1, -1]) {
    big.push(ellF([s * 0.1 * b, S[1], S[2] - 0.02], [0.08 * b, 0.043, 0.066 * b]));
    big.push(ellF(add(fx(S, s), [s * 0.01, 0, 0]), [0.056, 0.053, 0.06]));
  }
  const T = Un(0.04, big);
  const pf: F[] = [ellF([0, P[1] - 0.004, P[2] - 0.01], [0.136 * b, 0.082, 0.094 * b])];
  for (const s of [1, -1]) pf.push(ellF(fx(H, s), [0.072, 0.07, 0.072]), ellF([s * 0.062 * b, H[1] - 0.012, H[2] - 0.066], [0.07, 0.076, 0.06]));
  const PF = Un(0.03, pf);
  const th: F[] = [], sh: F[] = [], up: F[] = [], fo: F[] = [];
  for (const s of [1, -1]) {
    const Hs = fx(H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    th.push(Un(0.026, [capF(Hs, Ks, 0.07, 0.05), ellF(add(L3(Hs, Ks, 0.32), [0, 0, 0.016]), [0.058, 0.15, 0.06])]));
    sh.push(Un(0.02, [ellF(Ks, [0.052, 0.046, 0.052]), capF(Ks, As, 0.05, 0.036), ellF(add(L3(Ks, As, 0.28), [0, 0, -0.026]), [0.046, 0.1, 0.048])]));
    const a = armJ(J, s);
    up.push(Un(0.022, [ellF(add(a.S, [s * 0.012, 0, 0]), [0.05, 0.049, 0.052]), capF(a.S, a.E, 0.044, 0.034), ellF(add(L3(a.S, a.E, 0.42), [0, 0, 0.01]), [0.038, 0.1, 0.038])]));
    fo.push(Un(0.018, [ellF(a.E, [0.036, 0.034, 0.036]), capF(a.E, a.Wr, 0.036, 0.026), ellF(L3(a.E, a.Wr, 0.25), [0.038, 0.08, 0.036])]));
  }
  return { T, P: PF, th, sh, up, fo };
}

// ====================================================================== bones
/** the ribcage, sternum, cartilage, clavicles and the spine from the sacrum to the skull (world metres) */
interface Cage { rib: F; cart: F; stern: F; spine: F; clav: F; ribU: (p: V) => number; box: Box }
function cageF(J: OJ, o: { front?: boolean } = {}): Cage {
  const { C, W, NB, N, S, b } = J;
  const loc = toLocal(C, [J.hunch, 0, 0]), wld = toWorld(C, [J.hunch, 0, 0]);
  interface Rib { yb: number; drop: number; rx: number; rz: number; pe: number }
  const R: Rib[] = [];
  for (let i = 0; i < 8; i++) {
    const t = Math.sin((Math.PI / 2) * Math.min(1, (i + 0.6) / 6.5));
    const rx = b * (0.07 + 0.064 * t), rz = b * (0.056 + 0.042 * t);
    const xe = i < 7 ? 0.026 + 0.011 * i : rx * 0.72;
    R.push({ yb: 0.13 - i * 0.039, drop: 0.04 + 0.055 * (i / 7), rx, rz, pe: Math.PI - Math.asin(clamp(xe / rx, 0, 0.99)) });
  }
  const ry = (r: Rib, ph: number) => r.yb + 0.008 * Math.sin(ph) - r.drop * Math.pow(ph / Math.PI, 1.6);
  const rp = (r: Rib, ph: number, s: number): V => [s * r.rx * Math.sin(ph), ry(r, ph), -r.rz * Math.cos(ph)];
  const P0 = o.front ? 0.9 : 0.16;
  const ty = 0.0118, tr = 0.0074;
  const ribD = (r: Rib, q: V) => {
    const ax = Math.abs(q[0]), s = q[0] >= 0 ? 1 : -1;
    const phi = Math.atan2(ax / r.rx, -q[2] / r.rz);
    if (phi > r.pe || phi < P0) {
      const e = rp(r, clamp(phi, P0, r.pe), s);
      return Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) - tr * 1.15;
    }
    const lr = r.rx * Math.sin(phi) ** 2 + r.rz * Math.cos(phi) ** 2;
    const dr = (Math.hypot(ax / r.rx, q[2] / r.rz) - 1) * lr;
    const dy = q[1] - ry(r, phi);
    return (Math.hypot(dr / tr, dy / ty) - 1) * tr;
  };
  const rib: F = (x, y, z) => {
    const q = loc(x, y, z);
    let d = 1;
    for (const r of R) if (Math.abs(q[1] - r.yb + r.drop * 0.5) < 0.12) d = Math.min(d, ribD(r, q));
    return d;
  };
  // the rib a point belongs to, as a coordinate: integer + fraction between rib centres (hatching)
  const ribU = (p: V) => {
    const q = loc(p[0], p[1], p[2]);
    return q[1] / 0.039;
  };
  // costal cartilage from each true rib's end up and in to the sternum's edge
  const zs = (y: number) => lerp(0.1, 0.077, (y + 0.075) / 0.21);
  const cs: F[] = [];
  for (let i = 0; i < 7; i++) {
    const r = R[i];
    for (const s of [1, -1]) {
      const e = rp(r, r.pe, s), ys = 0.115 - i * 0.03;
      const st: V = [s * 0.015, ys, zs(ys)];
      const m = add(L3(e, st, 0.5), [s * 0.006, -0.004 * i, 0.006]);
      cs.push(capF(e, m, tr * 1.05, tr), capF(m, st, tr, tr * 0.9));
    }
  }
  const cartL = Un(0.004, cs);
  const sternL = Un(0.006, [ellF([0, 0.118, 0.078], [0.028, 0.022, 0.0115]), ellF([0, 0.03, 0.091], [0.0175, 0.086, 0.0105], [-0.12, 0, 0]), capF([0, -0.056, 0.099], [0, -0.084, 0.096], 0.0075, 0.004)]);
  const cart: F = (x, y, z) => {
    const q = loc(x, y, z);
    return cartL(q[0], q[1], q[2]);
  };
  const stern: F = (x, y, z) => {
    const q = loc(x, y, z);
    return sternL(q[0], q[1], q[2]);
  };
  // clavicles: an S-curve from the manubrium out to the shoulder
  const cl: F[] = [];
  for (const s of [1, -1]) {
    const a = wld([s * 0.022, 0.128, 0.072]), e = add(fx(S, s), [-s * 0.028, 0.02, 0.022]);
    const m = add(L3(a, e, 0.45), [0, 0.004, 0.018]);
    cl.push(loft([a, m, e], () => 0.0085, () => 0.0095, { n: 2, N: 16, ref: [0, 1, 0] }).f, ellF(e, [0.016, 0.011, 0.016]));
  }
  const clav = Un(0.004, cl);
  // the spine: lumbar, thoracic (behind the ribs) and cervical vertebrae, each a body, a spinous
  // process sloping down the back and transverse processes; a gap (the disc) between each
  const sp: F[] = [];
  const b0: V = [0, W[1] - 0.05, W[2] - 0.035], b1 = wld([0, -0.04, -0.084]), b2: V = [0, NB[1] - 0.005, NB[2] - 0.028];
  const bez = (t: number) => L3(L3(b0, b1, t), L3(b1, b2, t), t);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = bez(t), tg = nrm(sub(bez(Math.min(1, t + 0.02)), bez(Math.max(0, t - 0.02))));
    const back = nrm(cross(tg, [1, 0, 0]));
    const lum = t < 0.3;
    const rb2 = lum ? 0.025 : lerp(0.02, 0.015, (t - 0.3) / 0.7);
    if (o.front && !lum) continue;
    sp.push(ellF(p, [rb2 * 1.1, 0.0105, rb2 * 0.9]));
    const sp0 = add(p, mul(back, rb2 * 0.8));
    sp.push(capF(sp0, add(sp0, add(mul(back, lum ? 0.026 : 0.02), [0, -0.012, 0])), lum ? 0.008 : 0.0065, 0.005));
    if (lum) sp.push(capF(add(p, [-0.048, 0.002, -0.012]), add(p, [0.048, 0.002, -0.012]), 0.0065, 0.0065));
  }
  // the neck
  const c0: V = [0, NB[1] - 0.012, NB[2] - 0.024], c1 = add(N, [0, -0.022, -0.026]);
  for (let i = 0; i < 4; i++) {
    const p = L3(c0, c1, (i + 0.5) / 4);
    sp.push(ellF(p, [0.017, 0.0095, 0.015]), capF(add(p, [-0.024, 0, -0.004]), add(p, [0.024, 0, -0.004]), 0.0055, 0.0055), capF(add(p, [0, 0, -0.014]), add(p, [0, -0.008, -0.03]), 0.006, 0.004));
  }
  const spine = Un(0.003, sp);
  const box: Box = [[-0.22 * b, W[1] - 0.1, C[2] - 0.17], [0.22 * b, N[1], C[2] + 0.15]];
  return { rib, cart, stern, spine, clav, ribU, box };
}
/** the pelvis: sacrum, ilium blades with a rolled crest and the hip sockets (coarse grid) */
function pelvisF(J: OJ): F {
  const { P, H, b } = J;
  const fs: F[] = [ellF([0, P[1] + 0.012, P[2] - 0.068], [0.042, 0.064, 0.022], [0.35, 0, 0])];
  for (const s of [1, -1]) {
    const pts: V[] = [[s * 0.032, P[1] + 0.06, P[2] - 0.075], [s * 0.098 * b, P[1] + 0.092, P[2] - 0.04], [s * 0.124 * b, P[1] + 0.075, P[2] + 0.02], [s * 0.104 * b, P[1] + 0.035, P[2] + 0.054]];
    fs.push(loft(pts, () => 0.012, () => 0.011, { n: 2, N: 20, ref: [0, 1, 0] }).f);
    const lo = pts.map((p) => add(p, [-s * 0.012, -0.045, 0]));
    fs.push(loft(lo, () => 0.04, () => 0.008, { n: 2.2, N: 20, ref: [0, 1, 0] }).f);
    fs.push(ellF(fx(H, s), [0.036, 0.036, 0.036]), capF(add(fx(H, s), [-s * 0.02, -0.02, 0.03]), [s * 0.012, P[1] - 0.06, P[2] + 0.056], 0.012, 0.011), capF(add(fx(H, s), [0, -0.03, -0.02]), [s * 0.045, P[1] - 0.095, P[2] - 0.02], 0.014, 0.012));
  }
  return Un(0.008, fs);
}
/** arm bones: humerus (head, shaft, deltoid tuberosity, condyles), radius and ulna apart, carpals */
function armBones(J: OJ, s: number): { up: F; fo: F } {
  const { S: Sa, E, Wr } = armJ(J, s);
  const dn = nrm(sub(Wr, E));
  const up = Un(0.01, [ellF(add(Sa, [s * 0.006, 0.004, 0]), [0.026, 0.026, 0.026]), capF(Sa, E, 0.0145, 0.0125), ellF(add(L3(Sa, E, 0.34), [s * 0.009, 0, 0.002]), [0.009, 0.03, 0.011]), capF(add(E, [s * 0.025, 0.012, -0.004]), add(E, [-s * 0.021, 0.012, -0.004]), 0.0135, 0.0125)]);
  const fo = Un(0.006, [
    capF(add(E, [-s * 0.004, -0.004, -0.022]), add(Wr, [-s * 0.015, 0.002, -0.008]), 0.011, 0.0075),
    ellF(add(E, [0, 0.006, -0.03]), [0.013, 0.017, 0.012]),
    capF(add(E, [s * 0.016, -0.016, 0.006]), add(Wr, [s * 0.013, 0.002, 0.008]), 0.0085, 0.0125),
    ellF(add(E, [s * 0.016, -0.012, 0.006]), [0.012, 0.009, 0.012]),
    ellF(add(Wr, mul(dn, 0.018)), [0.023, 0.014, 0.017]),
  ]);
  return { up, fo };
}
/** leg bones for the bare-legged: femur, kneecap, tibia and fibula (coarse grid) */
function legBones(J: OJ, s: number): { th: F; sh: F } {
  const Hs = fx(J.H, s), Ks = fx(J.K, s), As = fx(J.A, s);
  const th = Un(0.012, [ellF(add(Hs, [-s * 0.01, 0.01, 0]), [0.03, 0.03, 0.03]), capF(add(Hs, [s * 0.02, 0.0, 0]), add(Ks, [0, 0.04, 0]), 0.019, 0.017), ellF(add(Hs, [s * 0.036, -0.012, -0.004]), [0.02, 0.03, 0.02]), capF(add(Ks, [s * 0.026, 0.02, -0.004]), add(Ks, [-s * 0.026, 0.02, -0.004]), 0.024, 0.024)]);
  const sh = Un(0.01, [ellF(add(Ks, [0, 0.01, 0.034]), [0.02, 0.024, 0.014]), capF(add(Ks, [0, -0.012, 0]), add(Ks, [0, -0.012, 0]), 0.03, 0.03), capF(add(Ks, [0, -0.02, 0.006]), add(As, [0, 0.03, 0]), 0.019, 0.015), capF(add(Ks, [s * 0.03, -0.035, -0.012]), add(As, [s * 0.026, 0.02, -0.004]), 0.009, 0.0095), ellF(add(As, [0, 0.012, 0]), [0.032, 0.02, 0.03])]);
  return { th, sh };
}
/** bone: plane tones hatched along u (lines run along the bone), a lit cap on the knobs */
function boneC(R: Ramp, n: V, u: number, vs: number, knob = false): number {
  const c = toneH(R, n, u, vs, 0.06);
  return knob && n[1] > 0.35 ? lit(R, c) : c;
}
/** a closed bony fist round a grip (the bossHD fistF layout): metacarpals from the carpals to the
 *  knuckles, three phalanges per finger with knobbed joints, the thumb over the top of the grip */
function boneFist(g: V, a: V, b: V, wrist: V, k: number) {
  const c = nrm(cross(a, b));
  const cd = dot(sub(g, wrist), c) > 0 ? c : mul(c, -1);
  const P = (ka: number, kb: number, kc: number): V => add(g, add(mul(a, ka * k), add(mul(b, kb * k), mul(cd, kc * k))));
  const carp = P(0, 0.035, -0.105);
  const fs: F[] = [capF(wrist, carp, 0.026, 0.03), ellF(carp, [0.034, 0.03, 0.03])];
  const knobs: F[] = [];
  const R0 = 0.0085, RK = 0.0105;
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * 0.054;
    const k0 = P(o * 0.9, 0.07, -0.02), k1 = P(o, 0.078, 0.06), k2 = P(o, 0.004, 0.09), k3 = P(o, -0.06, 0.054), tip = P(o, -0.082, 0.02);
    fs.push(capF(P(o * 0.4, 0.04, -0.09), k0, R0 * 0.95, R0), capF(k0, k1, R0, R0 * 0.95), capF(k1, k2, R0 * 0.95, R0 * 0.9), capF(k2, k3, R0 * 0.9, R0 * 0.85), capF(k3, tip, R0 * 0.85, R0 * 0.6));
    knobs.push(ellF(k0, [RK, RK, RK]), ellF(k1, [RK * 0.95, RK * 0.95, RK * 0.95]), ellF(k2, [RK * 0.88, RK * 0.88, RK * 0.88]));
  }
  const t0 = P(-0.12, 0.05, -0.05), t1 = P(-0.12, -0.03, -0.01), t2 = P(-0.07, -0.07, 0.022);
  fs.push(capF(carp, t0, R0, R0 * 1.05), capF(t0, t1, R0 * 1.05, R0), capF(t1, t2, R0, R0 * 0.7));
  knobs.push(ellF(t0, [RK, RK, RK]), ellF(t1, [RK * 0.9, RK * 0.9, RK * 0.9]));
  const bones = Un(0.003, fs), kn = Un(0, knobs);
  return { f: (x: number, y: number, z: number) => Math.min(bones(x, y, z), kn(x, y, z)), knob: kn, box: boxAround(g, 0.16) };
}

// ====================================================================== the skull (head-local metres: origin at the skull base, +Z forward)
interface Skull { s0: F; skull: F; orb: F[]; nasal: F; teeth: F; jaw0: F; jaw: F; teethLo: F; cheek: F[]; brow: [V, V][]; browF: F[]; eye: V[]; fang: F | null }
interface SkO { brow?: number; cheek?: number; jawW?: number; chin?: number; fang?: boolean }
function skullSDF(o: SkO = {}): Skull {
  const bw = o.brow ?? 1, ck = o.cheek ?? 1, jw = o.jawW ?? 1, ch = o.chin ?? 1;
  const fs: F[] = [
    ellF([0, 0.1, -0.006], [0.07, 0.079, 0.093]), // the vault
    ellF([0, 0.094, 0.034], [0.064, 0.064, 0.06]), // frontal
    ellF([0, 0.072, -0.054], [0.056, 0.054, 0.05]), // occiput
    ellF([0, 0.007, 0.071], [0.036, 0.028, 0.03]), // maxilla
    ellF([0, 0.064, 0.091], [0.014, 0.012, 0.01]), // glabella
    capF([0, 0.054, 0.095], [0, 0.04, 0.102], 0.0075, 0.0055), // nasal bones
  ];
  const cheek: F[] = [], brow: [V, V][] = [], eye: V[] = [];
  for (const s of [1, -1]) {
    const c = capF([s * 0.034, 0.029, 0.082], [s * 0.062, 0.033, 0.042], 0.0145 * ck, 0.0115 * ck); // cheekbone
    cheek.push(c);
    const bo: V = [s * 0.056, 0.069, 0.071], bi: V = [s * 0.011, 0.066, 0.092];
    brow.push([bo, bi]);
    eye.push([s * 0.031, 0.045, 0.074]);
    fs.push(c, capF([s * 0.062, 0.033, 0.042], [s * 0.066, 0.037, -0.01], 0.0095, 0.0075)); // zygomatic arch
    fs.push(capF(bo, bi, 0.0125 * bw, 0.0115 * bw)); // brow ridge
    fs.push(ellF([s * 0.054, 0.02, -0.024], [0.013, 0.02, 0.014])); // mastoid
    fs.push(capF([s * 0.018, -0.002, 0.094], [s * 0.021, 0.02, 0.09], 0.0065, 0.006)); // canine root
  }
  const s0 = Un(0.016, fs);
  const orb = [1, -1].map((s) => ellF([s * 0.031, 0.046, 0.093], [0.0245, 0.0225, 0.03]));
  const nasal = capF([0, 0.043, 0.101], [0, 0.017, 0.103], 0.0048, 0.0112);
  const temple = [1, -1].map((s) => ellF([s * 0.079, 0.06, 0.02], [0.016, 0.027, 0.032]));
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
  const teeth = arch(-0.016, 0.0098, 0.031, 0.047, 0.04);
  const fang = o.fang ? Un(0, [1, -1].map((s) => capF([s * 0.021, -0.01, 0.076], [s * 0.019, -0.036, 0.077], 0.006, 0.0015))) : null;
  const jf: F[] = [ellF([0, -0.05, 0.068], [0.025 * ch, 0.0145, 0.0135])];
  for (const s of [1, -1]) {
    const X = s * jw;
    jf.push(capF([X * 0.05, 0.03, 0.002], [X * 0.049, -0.035, 0.012], 0.011, 0.0125)); // ramus
    jf.push(capF([X * 0.049, -0.035, 0.012], [s * 0.016 * ch, -0.052, 0.066], 0.0125, 0.012)); // body
    jf.push(capF([X * 0.048, -0.005, 0.02], [X * 0.045, 0.02, 0.032], 0.007, 0.005)); // coronoid
    jf.push(ellF([X * 0.05, -0.037, 0.008], [0.009, 0.012, 0.013])); // the angle
    jf.push(ellF([s * 0.013 * ch, -0.058, 0.072], [0.009, 0.0075, 0.0075])); // mental tubercle
  }
  const jaw0 = Un(0.012, jf);
  const teethLo = arch(-0.036, 0.0078, 0.028, 0.041, 0.042);
  const jaw: F = (x, y, z) => Math.min(jaw0(x, y, z), teethLo(x, y, z));
  const browF = brow.map(([bo, bi]) => capF(bo, bi, 0.0125, 0.0115));
  return { s0, skull, orb, nasal, teeth, jaw0, jaw, teethLo, cheek, brow, browF, eye, fang };
}
interface ToothO { gold?: number; gap?: number }
/** teeth: ivory crowns with a dark gap between each, a gum line at the root; a gold or missing tooth */
function teethC(q: V, n: V, upper: boolean, o: ToothO): number {
  const a = Math.atan2(q[0], q[2] - 0.04);
  if (frac(a / 0.55 + 0.5) < 0.26) return BLK;
  if (upper ? q[1] > -0.0085 : q[1] < -0.041) return GUM;
  const k = Math.round(a / 0.55);
  if (upper && o.gap !== undefined && k === o.gap) return BLK;
  if (upper && o.gold !== undefined && k === o.gold) return tone(GOLD, n, 0.25);
  return tone(IVR, n, 0.1);
}
interface HeadO { G: Glow; R: Ramp; sk?: SkO; teeth?: ToothO; crack?: boolean; oneEye?: boolean; noHead?: boolean }
interface HeadOut { loc: (x: number, y: number, z: number) => V; wld: (q: V) => V; L: (f: F) => F; eyeC: V; browC: V; jawP: V; S: Skull; hd: Sc; jw: Sc; box: Box; hsc: number; hv: number }
/** bare bone: hatched plane tones, the sutures, the temporal line with its hollow, dark orbits that glow
 *  round the ember, a lit crest on the brow ridges and cheekbones */
function skullC(S: Skull, q: V, n: V, o: HeadO, hv: number): number {
  const R = o.R, G = o.G;
  for (let i = 0; i < 2; i++) {
    const d = S.orb[i](q[0], q[1], q[2]);
    if (d < 0.0045) {
      const e = S.eye[i];
      if (q[2] > 0.098) return R.sh;
      return Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) < 0.021 ? G.sock : BLK;
    }
  }
  if (S.nasal(q[0], q[1], q[2]) < 0.004) return BLK;
  if (S.fang && S.fang(q[0], q[1], q[2]) < 0.002) return tone(IVR, n, 0.2);
  if (S.teeth(q[0], q[1], q[2]) < 0.002) return teethC(q, n, true, o.teeth ?? {});
  if (o.crack) {
    const cx = 0.022 + 0.01 * tri(q[1] / 0.022) - 0.2 * Math.max(0, 0.1 - q[1]);
    if (q[1] > 0.075 && q[2] > -0.01 && Math.abs(q[0] - cx) < 0.0032) return BLK;
    if (q[1] > 0.075 && q[2] > -0.01 && Math.abs(q[0] - cx) < 0.0068) return R.sh;
  }
  const c = toneH(R, n, q[1] + 0.3 * q[0], hv, 0.05);
  // sutures: coronal across the crown, sagittal down the middle, lambdoid over the occiput
  const zz = 0.0034;
  if (q[1] > 0.09 && Math.abs(q[2] - 0.022 - 0.0035 * tri(q[0] / 0.011)) < zz) return shd(R, shd(R, c));
  if (q[1] > 0.15 && q[2] < 0.02 && Math.abs(q[0] - 0.003 * tri(q[2] / 0.011)) < zz) return shd(R, shd(R, c));
  if (q[2] < -0.05 && q[1] > 0.05 && Math.abs(q[1] - 0.115 + 0.75 * Math.abs(q[0]) - 0.0035 * tri(q[0] / 0.011)) < zz) return shd(R, shd(R, c));
  // the temporal line: a lit ridge arcing back from the brow, the temporal fossa shaded under it
  if (Math.abs(q[0]) > 0.045 && q[2] < 0.072) {
    const tl = q[1] - (0.072 + 0.05 * (1 - ((q[2] + 0.012) / 0.085) ** 2));
    if (Math.abs(tl) < 0.0032) return lit(R, c);
    if (tl < -0.0032 && tl > -0.013 && q[2] > -0.04) return shd(R, c);
  }
  for (let i = 0; i < 2; i++) {
    if ((S.cheek[i](q[0], q[1], q[2]) < 0.004 || S.browF[i](q[0], q[1], q[2]) < 0.004) && n[1] > 0.25) return lit(R, c);
  }
  if (n[1] < -0.55) return shd(R, c);
  return c;
}
interface Ctx {
  rb: OB; J: OJ; E: Env; R: Ramp; G: Glow; alpha: boolean; seed: number; v: number;
  pel: Sc; tor: Sc; arm: Sc[]; fore: Sc[]; th: Sc[]; sh: Sc[]; H: HeadOut;
  fine: () => Sc; // the chest detail part (1/90 on the torso)
  /** a sleeve part on the body grid riding the upper arm (fore = false) or the forearm */
  slv: (i: number, fore: boolean) => Sc;
  tbox: Box; pbox: Box;
}
function headB(rb: OB, J: OJ, o: HeadO): HeadOut {
  const N = J.N, hsc = J.hsc;
  const loc0 = toLocal(N, [J.pitch, 0, 0]), wld0 = toWorld(N, [J.pitch, 0, 0]);
  const loc = (x: number, y: number, z: number): V => mul(loc0(x, y, z), 1 / hsc);
  const wld = (q: V): V => wld0(mul(q, hsc));
  const L = (f: F): F => (x, y, z) => {
    const q = loc(x, y, z);
    return f(q[0], q[1], q[2]) * hsc;
  };
  const S = skullSDF(o.sk);
  const hd = rb.p('head', 'torso', N, HVS);
  const jawP = wld([0, 0.03, 0.004]);
  const jw = rb.p('jaw', 'head', jawP, HVS);
  const box: Box = [add(N, [-0.17, -0.13, -0.17]), add(N, [0.17, 0.25, 0.2])];
  const hv = HVS / hsc;
  const ret: HeadOut = { loc, wld, L, eyeC: wld(S.eye[0]), browC: wld(L3(S.brow[0][0], S.brow[0][1], 0.5)), jawP, S, hd, jw, box, hsc, hv };
  const fang = S.fang;
  if (!o.noHead) {
    rast(hd, box, L((x, y, z) => Math.min(S.skull(x, y, z), S.teeth(x, y, z), fang ? fang(x, y, z) : 1)), (x, y, z, n) => skullC(S, loc(x, y, z), n, o, hv), flOf);
    rast(jw, box, L(S.jaw), (x, y, z, n) => {
      const q = loc(x, y, z);
      if (S.teethLo(q[0], q[1], q[2]) < 0.002) return teethC(q, n, false, {});
      const c = toneH(o.R, n, q[1], hv, 0.0);
      return Math.abs(q[1] + 0.044) < 0.0025 && q[2] > 0.03 ? shd(o.R, c) : c; // the line of the jaw's lower edge
    }, flOf);
  }
  // the ember deep in each socket: a hot core, a bright ring, a glowing rim, dark behind
  for (let i = 0; i < 2; i++) {
    if (o.oneEye && i === 1) continue;
    const e = S.eye[i];
    const ec = wld(e);
    const ep = rb.p(i === 0 ? 'eye_l' : 'eye_r', 'head', ec, HVS);
    const er: V = [0.0138, 0.0128, 0.0112];
    rast(ep, boxAround(ec, 0.05), L(ellF(e, er)), (x, y, z) => {
      const q = sub(loc(x, y, z), e);
      if (q[2] < -0.004) return o.G.dk;
      const r = Math.hypot(q[0] / er[0], (q[1] - 0.002) / er[1]);
      return r < 0.42 ? o.G.core : r < 0.78 ? o.G.hi : o.G.base;
    }, GLOW);
  }
  // brows: a cap over each brow ridge (the expression parts)
  for (let i = 0; i < (o.noHead ? 0 : 2); i++) {
    const [bo, bi] = S.brow[i];
    const bc = wld(L3(bo, bi, 0.5));
    const bp = rb.p(i === 0 ? 'brow_l' : 'brow_r', 'head', bc, HVS);
    const bF = capF(bo, bi, 0.0125, 0.0115), bF2 = capF(add(bo, [0, 0.004, 0.003]), add(bi, [0, 0.004, 0.003]), 0.0158, 0.0148);
    rast(bp, boxAround(bc, 0.08), L(bF2), (x, y, z, n) => {
      const q = loc(x, y, z);
      if (bF(q[0], q[1], q[2]) < 0.0015) return null;
      const ax = L3(bo, bi, clamp((bo[0] - q[0]) / (bo[0] - bi[0]), 0, 1));
      if (q[1] - ax[1] < 0.002) return null;
      return n[1] > 0.4 ? o.R.lt : tone(o.R, n, 0.04);
    });
  }
  return ret;
}

// ====================================================================== shape helpers
/** a flattened bar a -> b: half thickness th(t) along sv, half width w(t) across, a superellipse section */
function slab(a: V, b: V, sv: V, th: (t: number) => number, w: (t: number) => number, n = 2.6): F {
  const L = Math.hypot(...sub(b, a)) || 1e-6, u = nrm(sub(b, a)), s = nrm(sub(sv, mul(u, dot(sv, u)))), v = cross(u, s);
  return (x, y, z) => {
    const d: V = [x - a[0], y - a[1], z - a[2]];
    const al = dot(d, u), t = clamp(al / L, 0, 1);
    const T = th(t), W = w(t);
    const q = Math.pow(Math.pow(Math.abs(dot(d, s)) / T, n) + Math.pow(Math.abs(dot(d, v)) / W, n), 1 / n);
    return Math.max((q - 1) * Math.min(T, W), -al, al - L);
  };
}
/** a ring (torus) about centre c with axis ax: major radius R, tube radius r */
function ringF(c: V, ax: V, R: number, r: number): F {
  const a = nrm(ax);
  return (x, y, z) => {
    const d: V = [x - c[0], y - c[1], z - c[2]];
    const h = dot(d, a);
    return Math.hypot(Math.hypot(...sub(d, mul(a, h))) - R, h) - r;
  };
}
/** a cloth layer over an envelope: between env+t0 and env+t1 where `on` holds (t0 > 0 leaves it
 *  hollow, its inside painted as the lining) */
function layer(sc: Sc, box: Box, env: F, t0: number, t1: number, on: (p: V) => boolean, paint: Paint, lining?: Ramp) {
  rast(sc, box, (x, y, z) => {
    const e = env(x, y, z);
    return t0 > 0 ? Math.max(e - t1, t0 - e) : e - t1;
  }, (x, y, z, n, d) => {
    if (lining && t0 > 0 && env(x, y, z) < t0 + sc.vs * 0.9) return n[1] > 0.3 ? lining.base : lining.sh;
    return paint(x, y, z, n, d);
  }, flOf, (x, y, z) => on([x, y, z]));
}

// ====================================================================== the figure
interface BaseO {
  name: string; J: OJ; R?: Ramp; G: Glow; alpha: boolean; seed: number; v?: number;
  head?: Omit<HeadO, 'G' | 'R'>; ribs?: 'all' | 'front' | 'none'; bareLegs?: boolean;
  /** where the ribs and spine show (the rest is under the clothes and is not built) */
  keep?: (p: V) => boolean;
  /** sleeves hide the arm bones: 'upper' (rolled to the elbow) or 'all' */
  sleeves?: 'none' | 'upper' | 'all';
  /** trousers hide the hip bones below the waistband */
  hips?: boolean;
}
function base(o: BaseO): Ctx {
  const J = o.J, R = o.R ?? (o.alpha ? BONE_A : BONE);
  const rb = new OB(o.name);
  const E = envF(J);
  const pel = rb.p('pelvis', undefined, J.P);
  const tor = rb.p('torso', 'pelvis', J.W);
  let chest: Sc | null = null;
  const fine = () => chest ?? (chest = rb.p('chest', 'torso', J.W, 1 / 80));
  const H = headB(rb, J, { ...(o.head ?? {}), G: o.G, R });
  const arm: Sc[] = [], fore: Sc[] = [], th: Sc[] = [], sh: Sc[] = [];
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const a = armJ(J, s);
    arm.push(rb.p('arm_' + sd, 'torso', a.S, HVS));
    fore.push(rb.p('fore_' + sd, 'arm_' + sd, a.E, HVS));
  }
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    th.push(rb.p('thigh_' + sd, 'pelvis', fx(J.H, s), o.bareLegs ? HVS : VS));
    sh.push(rb.p('shin_' + sd, 'thigh_' + sd, fx(J.K, s), o.bareLegs ? HVS : VS));
  }
  const tbox: Box = [[-0.4 * J.b, J.W[1] - 0.16, -0.3], [0.4 * J.b, J.N[1] + 0.08, 0.32]];
  const pbox: Box = [[-0.32 * J.b, J.P[1] - 0.26, -0.28], [0.32 * J.b, J.W[1] + 0.08, 0.26]];
  const sl = new Map<string, Sc>();
  const slv = (i: number, fo: boolean) => {
    const nm = 'sleeve_' + (fo ? 'f' : '') + (i === 0 ? 'l' : 'r');
    let sc = sl.get(nm);
    if (!sc) {
      const a = armJ(J, i === 0 ? 1 : -1);
      sc = rb.p(nm, (fo ? 'fore_' : 'arm_') + (i === 0 ? 'l' : 'r'), fo ? a.E : a.S);
      sl.set(nm, sc);
    }
    return sc;
  };
  const X: Ctx = { rb, J, E, R, G: o.G, alpha: o.alpha, seed: o.seed, v: o.v ?? 0, pel, tor, arm, fore, th, sh, H, fine, slv, tbox, pbox };
  // ---- bones
  if ((o.ribs ?? 'all') !== 'none') {
    const cg = cageF(J, { front: o.ribs === 'front' });
    rast(fine(), cg.box, (x, y, z) => Math.min(cg.rib(x, y, z), cg.cart(x, y, z), cg.stern(x, y, z), cg.spine(x, y, z), cg.clav(x, y, z)), (x, y, z, n) => {
      if (cg.cart(x, y, z) < 0.0025) return toneH(CART, n, y, HVS, 0.06);
      if (cg.spine(x, y, z) < 0.0025) return boneC(R, n, x, HVS, true);
      if (cg.clav(x, y, z) < 0.0025) return boneC(R, n, y, HVS, true);
      if (cg.stern(x, y, z) < 0.0025) {
        const c = boneC(R, n, x, HVS);
        return Math.abs(y - (J.C[1] + 0.098)) < 0.0035 ? shd(R, c) : c; // the sternal angle
      }
      const c = tone(R, n, 0.06);
      return n[1] < -0.5 ? shd(R, c) : n[1] > 0.6 ? lit(R, c) : c;
    }, flOf, o.keep ? (x, y, z) => o.keep!([x, y, z]) : undefined);
  }
  rast(pel, pbox, pelvisF(J), (x, y, z, n) => {
    const c = boneC(R, n, y, VS, true);
    return Math.abs(x) < 0.05 && z < J.P[2] - 0.05 && frac(y / (3 * VS)) < 0.34 ? shd(R, c) : c; // the sacral foramina rows
  }, flOf, o.hips ? (_x, y) => y > J.P[1] + 0.01 : undefined);
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const a = armJ(J, s);
    const ab = armBones(J, s);
    const uA = along(a.S, a.E), fA = along(a.E, a.Wr);
    const lu = Math.hypot(...sub(a.E, a.S)), lf = Math.hypot(...sub(a.Wr, a.E));
    if (!o.sleeves || o.sleeves === 'none') rast(arm[i], segBox(a.S, a.E, 0.06), ab.up, (x, y, z, n) => {
      const t = uA([x, y, z]) / lu;
      return boneC(R, n, x + z, HVS, t < 0.12 || t > 0.88);
    }, flOf);
    rast(fore[i], segBox(a.E, a.Wr, 0.06), ab.fo, (x, y, z, n) => {
      const t = fA([x, y, z]) / lf;
      return boneC(R, n, x + z, HVS, t < 0.1 || t > 0.9);
    }, flOf, o.sleeves === 'all' ? (x, y, z) => fA([x, y, z]) > lf - 0.012 : undefined);
    if (o.bareLegs) {
      const lb = legBones(J, s);
      rast(th[i], segBox(fx(J.H, s), fx(J.K, s), 0.08), lb.th, (x, y, z, n) => boneC(R, n, x + z, HVS, Math.abs(y - J.K[1]) < 0.05), flOf);
      rast(sh[i], segBox(fx(J.K, s), fx(J.A, s), 0.08), lb.sh, (x, y, z, n) => boneC(R, n, x + z, HVS, Math.abs(y - J.K[1]) < 0.06), flOf);
    }
  }
  return X;
}
/** an open bony hand hanging from the wrist (the undead kit's hand: jointed fingers, knuckle knobs) */
function openHand(X: Ctx, s: number, o: { curl?: number; spread?: number; fwd?: number } = {}) {
  const a = armJ(X.J, s);
  const hn = handOpen(a.Wr, add(sub(a.Wr, a.E), [0, 0, o.fwd ?? 0.03]), s, { curl: o.curl ?? 1.0, spread: o.spread ?? 1.0, k: 1.05, claw: 0 });
  rast(X.fore[s > 0 ? 0 : 1], boxAround(add(a.Wr, [0, -0.09, 0.02]), 0.15), hn.f, (x, y, z, n) => {
    const q = hn.loc(x, y, z);
    const c = toneH(X.R, n, q[0], HVS, 0.06);
    return frac(q[1] / 0.0275) < 0.14 && q[1] > 0.06 ? shd(X.R, c) : c; // the finger joints
  }, flOf);
}
/** a bony fist on the forearm round a grip at g (grip axis ga) */
function fistOn(X: Ctx, s: number, g: V, ga: V) {
  const a = armJ(X.J, s);
  const b = nrm(sub([s, 0, 0], mul(ga, ga[0] * s)));
  const fs = boneFist(g, ga, b, a.Wr, 0.38);
  rast(X.fore[s > 0 ? 0 : 1], fs.box, fs.f, (x, y, z, n) => boneC(X.R, n, x + y, HVS, fs.knob(x, y, z) < 0.002), flOf);
}

// ====================================================================== guns
interface RevO { name?: string; side?: number; body: Ramp; trim: Ramp; grip: Ramp; L?: number }
/** the single-action revolver (the Dust Marshal's, at hand scale) hanging barrel-down from a bony fist,
 *  its top facing forward, so it levels when the arm comes up */
function revolver(X: Ctx, o: RevO) {
  const s = o.side ?? -1, nm = o.name ?? 'gun';
  const a = armJ(X.J, s);
  const dn = nrm(sub(a.Wr, a.E));
  const g = add(a.Wr, mul(dn, 0.074));
  const F0 = nrm(add(dn, [0, 0, 0.1])), U0: V = [0, 0, 1];
  const gp = X.rb.p(nm, 'fore_' + (s > 0 ? 'l' : 'r'), g, GVS);
  const mz = revolverInto(gp, g, F0, U0, { body: o.body, trim: o.trim, grip: o.grip, L: o.L ?? 0.5, k: 0.34 });
  X.rb.sk(nm === 'gun' ? 'muzzle' : nm + '_muzzle', nm, mz);
  const Ud = nrm(sub(U0, mul(F0, dot(U0, F0))));
  fistOn(X, s, g, nrm(add(mul(Ud, -0.94), mul(F0, -0.34))));
}
/** a long gun in the right fist at the wrist of the stock: the scoped rifle or the double-barrel */
function longGun(X: Ctx, kind: 'rifle' | 'shotgun', o: { metal: Ramp; wood: Ramp; trim: Ramp; triple?: boolean }) {
  const a = armJ(X.J, -1);
  const dn = nrm(sub(a.Wr, a.E));
  const g = add(a.Wr, mul(dn, 0.072));
  const Fd = nrm(add(dn, [0, 0, 0.12])), Ud = nrm(sub([0, 0, 1], mul(Fd, Fd[2]))), Rd = cross(Fd, Ud);
  const P = (f: number, u: number, r = 0): V => add(g, add(mul(Fd, f), add(mul(Ud, u), mul(Rd, r))));
  const gp = X.rb.p('gun', 'fore_r', g, LVS);
  const LB = kind === 'rifle' ? 0.64 : 0.5;
  const loc = (x: number, y: number, z: number) => {
    const d = sub([x, y, z], g);
    return [dot(d, Fd), dot(d, Ud), dot(d, Rd)] as V;
  };
  const bx: Box = bbox([P(-0.42, -0.1), P(0.2 + LB, 0.12), P(0, 0, 0.06), P(0, 0, -0.06)], 0.06);
  const W = o.wood, M = o.metal;
  // the stock: wrist in the fist, comb and butt up behind the forearm (laid along its outer side)
  const out = -0.03;
  const stock = loft([P(0.02, 0.005, 0), P(-0.08, -0.008, out * 0.5), P(-0.2, -0.03, out), P(-0.36, -0.05, out)], (t) => lerp(0.015, 0.021, t), (t) => lerp(0.018, 0.05, t * t), { n: 2.6, ref: Rd, N: 24 });
  rast(gp, bx, stock.f, (x, y, z, n) => {
    const q = loc(x, y, z);
    const c = tone(W, n, 0.08);
    if (q[0] > -0.1 && q[0] < 0.0) return frac((q[0] + q[2]) / (2 * LVS)) < 0.5 !== frac((q[0] - q[2]) / (2 * LVS)) < 0.5 ? shd(W, c) : c; // checkering on the wrist
    if (q[0] < -0.33) return W.dk; // the butt plate
    return frac((q[1] * 3 + q[0] * 0.4) / (4 * LVS)) < 0.25 ? shd(W, c) : c; // grain along the stock
  }, flOf);
  // the receiver, the trigger guard (a lever loop on the rifle) and the hammer(s)
  rast(gp, bx, slab(P(0.0, 0.03), P(0.17, 0.035), Rd, () => 0.014, () => 0.024, 4), (x, y, z, n) => {
    const q = loc(x, y, z);
    const c = tone(M, n, 0.1);
    return Math.abs(frac(q[0] / 0.04) - 0.5 - 0.3 * Math.sin(q[1] * 90)) < 0.08 ? shd(M, c) : c; // engraved scroll
  }, METAL);
  const loop: V[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10) * Math.PI;
    loop.push(P(0.07 - (kind === 'rifle' ? 0.05 : 0.025) * (1 - Math.cos(t)), 0.012 - (kind === 'rifle' ? 0.045 : 0.03) * Math.sin(t)));
  }
  rast(gp, bx, loft(loop, () => 0.0042, () => 0.0042, { n: 2, N: 24, ref: Rd }).f, (_x, _y, _z, n) => tone(M, n, 0.15), METAL);
  rast(gp, bx, capF(P(0.06, 0.02), P(0.055, -0.004), 0.0035, 0.0025), (_x, _y, _z, n) => tone(M, n, 0.2), METAL);
  for (const r of kind === 'shotgun' ? [0.013, -0.013] : [0]) rast(gp, bx, capF(P(0.005, 0.045, r), P(-0.02, 0.07, r * 1.4), 0.0055, 0.004), (_x, _y, _z, n) => tone(M, n, 0.2), METAL);
  // the barrel(s): an octagonal rifle barrel, or two side by side on a rib; muzzle bands
  const bars: { f: F; r: number }[] = kind === 'rifle' ? [{ f: slab(P(0.16, 0.04), P(0.16 + LB, 0.042), Rd, () => 0.0105, () => 0.0105, 8), r: 0 }] : (o.triple ? [-0.014, 0, 0.014] : [-0.0125, 0.0125]).map((r) => ({ f: capF(P(0.16, 0.038, r), P(0.16 + LB, 0.04, r), 0.0125, 0.0115), r }));
  for (const B of bars)
    rast(gp, bx, B.f, (x, y, z, n) => {
      const q = loc(x, y, z);
      const t = (q[0] - 0.16) / LB;
      const c = tone(M, n, 0.08);
      if (t > 0.97 || (t > 0.02 && t < 0.05)) return o.trim.lt;
      return dot(n, Ud) > 0.6 && frac(t * 14) < 0.12 ? shd(M, c) : c;
    }, METAL);
  if (kind === 'shotgun') rast(gp, bx, slab(P(0.17, 0.05), P(0.16 + LB, 0.052), Rd, () => 0.006, () => 0.003, 4), (_x, _y, _z, n) => tone(M, n, 0.2), METAL);
  for (const B of bars) carve(gp, bx, capF(P(0.15 + LB, 0.039, B.r), P(0.2 + LB, 0.041, B.r), kind === 'rifle' ? 0.0045 : 0.0075, kind === 'rifle' ? 0.0045 : 0.0075));
  rast(gp, bx, ellF(P(0.14 + LB, 0.056), [0.003, 0.005, 0.003]), () => o.trim.hi, METAL); // the bead sight
  // the forend: checkered walnut under the barrel(s)
  rast(gp, bx, slab(P(0.18, 0.02), P(0.18 + LB * 0.5, 0.024), Rd, () => (kind === 'rifle' ? 0.012 : 0.021), () => 0.016, 3), (x, y, z, n) => {
    const q = loc(x, y, z);
    const c = tone(W, n, 0.08);
    return frac((q[0] + q[2]) / (2 * LVS)) < 0.5 !== frac((q[0] - q[2]) / (2 * LVS)) < 0.5 && q[0] > 0.22 && q[0] < 0.18 + LB * 0.42 ? shd(W, c) : c;
  }, flOf);
  if (kind === 'rifle') {
    // the long brass scope in two rings: eyepiece and objective bells with glass
    const s0 = P(0.0, 0.085), s1 = P(0.42, 0.087);
    rast(gp, bx, Un(0.004, [capF(s0, s1, 0.0105, 0.0105), capF(P(-0.03, 0.085), s0, 0.016, 0.012), capF(s1, P(0.46, 0.088), 0.013, 0.0175)]), (x, y, z, n) => {
      const q = loc(x, y, z);
      if (q[0] < -0.025 || q[0] > 0.455) return 0xbfe6ff;
      const c = tone(o.trim, n, 0.12);
      return frac(q[0] / 0.03) < 0.12 ? shd(o.trim, c) : c;
    }, (c) => (c === 0xbfe6ff ? VF.SOLID | VF.EMISSIVE : METAL));
    for (const f of [0.08, 0.32]) rast(gp, bx, slab(P(f, 0.045), P(f, 0.09), Rd, () => 0.006, () => 0.013, 4), (_x, _y, _z, n) => tone(M, n, 0.1), METAL);
  }
  X.rb.sk('muzzle', 'gun', P(0.17 + LB, 0.04));
  fistOn(X, -1, g, nrm(add(mul(Ud, -0.5), mul(Fd, -0.86))));
}

// ====================================================================== clothes
interface TrO { R: Ramp; w: Weave; hem?: number; waist?: number; flare?: number; studs?: Ramp; patch?: Ramp; stripe?: Ramp; torn?: boolean; under?: boolean }
/** trousers low on the hips: waistband, fly, side seams with stitching, seat pockets, knee wear
 *  patches, stacked folds above the boots */
function trousers(X: Ctx, o: TrO) {
  const { J, E } = X;
  const wy = (x: number, z: number) => J.P[1] + (o.waist ?? 0.006) + 0.035 * sstep(0.0, -0.09, z - J.P[2]) - 0.01 * Math.abs(x) * 0;
  const hem = o.hem ?? 0.26;
  const R = o.R;
  const paint = (s: number, leg: number) => (x: number, y: number, z: number, n: V): number => {
    const p: V = [x, y, z];
    let c = clothC(R, n, p, o.w);
    const w0 = wy(x, z);
    if (y > w0 - 0.024) return Math.abs(y - (w0 - 0.024)) < VS * 0.7 ? shd(R, c) : frac(x / (5 * VS)) < 0.2 ? lit(R, tone(R, n, 0.04)) : tone(R, n, 0.04); // the waistband
    if (s === 0) {
      if (z > J.P[2] && Math.abs(x) < VS * 0.6) return shd(R, c); // the fly
      if (z > J.P[2] && Math.abs(x - 0.03) < VS * 0.6 && y > J.P[1] - 0.08) return dash(y, VS) ? lit(R, c) : c;
      // seat pockets
      if (z < J.P[2] - 0.04) {
        const px = Math.abs(x) - 0.065, py = y - (w0 - 0.06);
        if (Math.abs(px) < 0.045 && py < 0 && py > -0.1 + Math.abs(px) * 0.4) {
          const e = Math.min(0.045 - Math.abs(px), -py, py + 0.1 - Math.abs(px) * 0.4);
          if (e < VS * 1.2) return dash(x + y, VS) ? (o.stripe ? o.stripe.lt : lit(R, c)) : shd(R, c);
        }
      }
      return c;
    }
    // the legs: side seam, knee patch, folds stacking above the hem
    const ang = roundA(fx(J.H, s), fx(J.A, s))(p);
    if (Math.abs(ang - s * 1.45) < 0.12) return o.studs && frac(y / 0.05) < 0.25 ? tone(o.studs, n, 0.2) : o.stripe ? tone(o.stripe, n, 0.05) : dash(y, VS) ? lit(R, c) : shd(R, c);
    if (o.patch && leg === 1 && Math.abs(y - J.K[1] - 0.01) < 0.05 && Math.abs(ang) < 0.6) {
      const e = Math.min(0.05 - Math.abs(y - J.K[1] - 0.01), (0.6 - Math.abs(ang)) * 0.05);
      return e < VS * 1.1 ? (dash(y + ang * 0.05, VS) ? o.patch.lt : shd(o.patch, o.patch.base)) : clothC(o.patch, n, p, 'plain');
    }
    if (leg === 2 && y < hem + 0.07) {
      const f = frac((y - hem) / (4 * VS));
      c = f < 0.25 ? shd(R, c) : c;
    }
    return c;
  };
  layer(X.pel, X.pbox, E.P, 0, 0.019, (p) => p[1] < wy(p[0], p[2]) && p[1] > J.H[1] - 0.12 && (!o.under || (p[2] > J.P[2] && Math.abs(p[0]) < 0.12) || p[1] < J.H[1] - 0.04), paint(0, 0), undefined);
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const Hs = fx(J.H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    layer(X.th[i], segBox(Hs, Ks, 0.16), E.th[i], 0, 0.02, (p) => p[1] < wy(p[0], p[2]), paint(s, 1));
    const shF = o.flare ? Un(0.02, [E.sh[i], capF(Ks, add(As, [0, -0.04, 0.01]), 0.05, 0.05 + o.flare)]) : E.sh[i];
    const tornY = (p: V) => hem + (o.torn ? 0.03 * tri(Math.atan2(p[0] - As[0], p[2] - As[2]) * 1.6) : 0);
    layer(X.sh[i], segBox(Ks, add(As, [0, -0.08, 0]), 0.14), shF, 0, 0.016, (p) => p[1] > tornY(p), paint(s, 2));
  }
}
interface BootO { R: Ramp; h?: number; stitch?: Ramp; spur?: Ramp; sole?: Ramp; toe?: Ramp }
/** cowboy boots: a scalloped shaft with rows of decorative stitching, pull tabs, a pointed toe with a
 *  stitched cap, a lit welt, a stacked underslung heel; spurs on their own fine part */
function boots(X: Ctx, o: BootO) {
  const { J } = X;
  const h = o.h ?? 0.27;
  const SO = o.sole ?? LEA_DK;
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const As = fx(J.A, s);
    const yaw = s * J.toe, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const at = (q: V): V => [As[0] + cy * q[0] + sy * q[2], J.lift + q[1], As[2] - sy * q[0] + cy * q[2]];
    const ax0: V = [As[0], J.lift + 0.07, As[2] - 0.004], ax1: V = [As[0] * 1.02, J.lift + h, As[2] - 0.014];
    const ang = roundA(ax0, ax1);
    const topY = (p: V) => J.lift + h - 0.034 * Math.sin(ang(p)) ** 2;
    const shaft: F = (x, y, z) => Math.max(capF(ax0, ax1, 0.053, 0.059)(x, y, z), y - topY([x, y, z]));
    const foot = loft([at([0, 0.078, -0.06]), at([0, 0.072, 0.03]), at([0, 0.052, 0.11]), at([0, 0.032, 0.178])], (t) => lerp(0.047, 0.024, Math.pow(t, 1.4)), (t) => lerp(0.05, 0.02, t), { n: 2.4, N: 24 });
    const footC: F = (x, y, z) => Math.max(foot.f(x, y, z), J.lift + 0.024 - y);
    const sole = loft([at([0, 0.018, -0.02]), at([0, 0.016, 0.08]), at([0, 0.016, 0.188])], (t) => lerp(0.05, 0.03, Math.pow(t, 1.3)), () => 0.009, { n: 4, N: 20, ref: [0, 1, 0] });
    const soleC: F = (x, y, z) => Math.max(sole.f(x, y, z), J.lift - y);
    const heelC = (() => {
      const hc = at([0, 0.026, -0.052]);
      return (x: number, y: number, z: number) => {
        const d: V = [x - hc[0], y - hc[1], z - hc[2]];
        const lx = cy * d[0] - sy * d[2], lz = sy * d[0] + cy * d[2];
        const t = clamp(-d[1] / 0.026, 0, 1);
        return Math.max(Math.abs(lx) - (0.03 - 0.005 * t), Math.abs(lz - 0.006 * t) - (0.03 - 0.004 * t), Math.abs(d[1]) - 0.026, J.lift - y);
      };
    })();
    const boot = Un(0.012, [shaft, footC]);
    const all: F = (x, y, z) => Math.min(boot(x, y, z), soleC(x, y, z), heelC(x, y, z));
    rast(X.sh[i], [add(As, [-0.12, -0.12, -0.14]), add(As, [0.12, h + 0.04, 0.24])], all, (x, y, z, n) => {
      const p: V = [x, y, z];
      const yy = y - J.lift;
      if (heelC(x, y, z) < 0.002 && yy < 0.052) return frac(yy / VS) < 0.5 ? SO.sh : SO.base; // the stacked heel
      if (soleC(x, y, z) < 0.002 || yy < 0.024) return Math.abs(yy - 0.02) < VS * 0.6 && dash(z + x, VS) ? SO.lt : tone(SO, n, 0);
      if (yy < 0.034) return dash(z * 1.2 + x, VS) ? lit(o.R, tone(o.R, n, 0.1)) : shd(o.R, tone(o.R, n, 0));
      const c = leaC(o.R, n, p);
      if (yy > 0.09 && shaft(x, y, z) < 0.004) {
        const tp = topY(p);
        if (tp - y < VS * 1.1) return lit(o.R, c); // the rolled top edge
        const a2 = ang(p);
        // pull tabs at the sides
        if (Math.abs(Math.abs(a2) - Math.PI / 2) < 0.22 && tp - y < 0.035) return shd(o.R, c);
        // decorative stitch rows arching across the shaft
        for (let k = 0; k < 3; k++) {
          const ry = 0.13 + k * 0.024 + 0.036 * Math.cos(2 * a2);
          if (Math.abs(yy - ry) < VS * 0.55) return dash(a2 * 0.06, VS) ? tone(o.stitch ?? CANV, n, 0.15) : shd(o.R, c);
        }
        return c;
      }
      // the toe cap seam
      const [t] = foot.at(x, y, z);
      if (Math.abs(t - 0.62) < 0.03) return dash(x + y, VS) ? lit(o.R, c) : shd(o.R, c);
      if (t > 0.62) return o.toe ? tone(o.toe, n, 0.08) : c;
      return c;
    }, flOf);
    if (o.spur) {
      // the spur: a heel band and strap, a shank and a ten-point rowel on the fine grid
      const hb = at([0, 0.062, -0.06]);
      const sp = X.rb.p(s > 0 ? 'spur_l' : 'spur_r', s > 0 ? 'shin_l' : 'shin_r', hb, 1 / 100);
      const M = o.spur;
      const pts: V[] = [];
      for (let k = 0; k <= 12; k++) {
        const a = -Math.PI / 2 + (k / 12) * Math.PI;
        pts.push(at([Math.sin(a) * 0.047, 0.062 + 0.006 * Math.cos(a), -0.014 - Math.cos(a) * 0.047]));
      }
      const band = loft(pts, () => 0.0062, () => 0.0085, { n: 2.4, N: 30, ref: [0, 1, 0] });
      const sh0 = at([0, 0.064, -0.064]), sh1 = at([0, 0.07, -0.105]);
      const rc = at([0, 0.07, -0.118]);
      const ax: V = [cy, 0, -sy];
      const rowel: F = (x, y, z) => {
        const d = sub([x, y, z], rc);
        const h2 = dot(d, ax);
        const rr = Math.hypot(...sub(d, mul(ax, h2)));
        const w = sub(d, mul(ax, h2));
        const th = Math.atan2(w[1], dot(w, [sy, 0, cy]));
        const pr = 0.016 + 0.011 * Math.pow(tri(th * 10 / (2 * Math.PI)), 3);
        return Math.max(rr - pr, Math.abs(h2) - 0.0062);
      };
      const spF = Un(0.002, [band.f, capF(sh0, sh1, 0.0062, 0.0055), rowel, ellF(at([s * 0.046, 0.06, -0.016]), [0.004, 0.0075, 0.0075]), ellF(at([-s * 0.046, 0.06, -0.016]), [0.004, 0.0075, 0.0075])]);
      rast(sp, boxAround(hb, 0.12), spF, (x, y, z, n) => {
        const d = sub([x, y, z], rc);
        if (Math.hypot(...d) < 0.0055) return M.dk;
        return tone(M, n, 0.15);
      }, METAL);
      // the spur strap over the instep (leather, on the boot)
      rast(X.sh[i], [add(As, [-0.1, -0.1, -0.12]), add(As, [0.1, 0.06, 0.12])], (x, y, z) => Math.max(Math.abs(dot(sub([x, y, z], at([0, 0.062, 0.02])), nrm([0, 0.9, 0.45]))) - 0.009, boot(x, y, z) - 0.008, -boot(x, y, z) - 0.004), (x, y, z, n) => (Math.abs(x - at([0, 0, 0.03])[0]) < 0.012 && z > As[2] ? tone(M, n, 0.2) : leaC(LEA_DK, n, [x, y, z])), (c) => (METALS.has(c) ? METAL : 0));
    }
  }
}
interface BeltO { R: Ramp; M: Ramp; loops: boolean; tilt?: number; y?: number; holster?: boolean; buckle?: 'star' | 'plain' | 'horseshoe'; front?: boolean }
/** the gun belt slung low and tilted on the hips: tooled leather, cartridge loops with brass rounds,
 *  an engraved buckle; the holster rides the right thigh with a tie-down thong */
function gunBelt(X: Ctx, o: BeltO) {
  const { J, E } = X;
  const BV = 1 / 80;
  const bp = X.rb.p('belt', 'pelvis', J.P, BV);
  const tilt = o.tilt ?? 0.16;
  const yb = (x: number) => J.P[1] + (o.y ?? 0.0) + tilt * x;
  const bx: Box = [[-0.26 * J.b, J.P[1] - 0.12, -0.22 * J.b], [0.26 * J.b, J.P[1] + 0.12, 0.22 * J.b]];
  const band: F = (x, y, z) => {
    const e = E.P(x, y, z);
    return Math.max(Math.abs(y - yb(x)) - 0.025, e - 0.036, 0.019 - e);
  };
  const ang = (p: V) => Math.atan2(p[0], p[2] - J.P[2]);
  const front = (p: V) => Math.abs(p[0]) < 0.075 && p[2] > J.P[2];
  rast(bp, bx, band, (x, y, z, n) => {
    const p: V = [x, y, z];
    const c = leaC(o.R, n, p, BV);
    const dy = y - yb(x);
    if (Math.abs(Math.abs(dy) - 0.019) < BV * 0.6) return dash(ang(p) * 0.15, BV) ? lit(o.R, c) : shd(o.R, c); // stitched edges
    if (Math.abs(dy) > 0.022) return shd(o.R, c);
    return frac((ang(p) * 0.16) / (4 * BV)) < 0.25 ? shd(o.R, c) : Math.abs(dy) < BV * 0.6 && frac((ang(p) * 0.16) / (4 * BV)) > 0.5 ? lit(o.R, c) : c; // tooled panels
  }, flOf, o.front ? (x, _y, z) => z > J.P[2] - 0.02 && Math.abs(x) < 0.17 : undefined);
  if (o.loops) {
    const per = 0.023;
    const lp: F = (x, y, z) => {
      const p: V = [x, y, z];
      if (front(p)) return 1;
      const e = E.P(x, y, z);
      const k = frac((ang(p) * 0.16) / per);
      return Math.max(Math.abs(y - yb(x) + 0.002) - 0.016, e - 0.044, 0.03 - e, k < 0.7 ? -1 : 1);
    };
    rast(bp, bx, lp, (x, y, z, n) => tone(o.R, n, 0.12), flOf, o.front ? (x, _y, z) => z > J.P[2] - 0.02 && Math.abs(x) < 0.17 : undefined);
    const rounds: F[] = [], tips: F[] = [];
    for (let a = -Math.PI; a < Math.PI; a += per / 0.16) {
      const d: V = [Math.sin(a), 0, Math.cos(a)];
      const x0 = d[0] * 0.3;
      if (Math.abs(x0) < 0.075 * 2 && d[2] > 0.3) continue;
      if (o.front && (d[2] < 0 || Math.abs(d[0]) > 0.75)) continue;
      let r = 0.05;
      const y0 = yb(Math.sin(a) * 0.14);
      while (r < 0.3 && E.P(d[0] * r, y0, J.P[2] + d[2] * r) < 0.038) r += 0.003;
      const c: V = [d[0] * r, y0, J.P[2] + d[2] * r];
      rounds.push(capF(add(c, [0, 0.004, 0]), add(c, [0, 0.026, 0]), 0.0058, 0.0058));
      tips.push(ellF(add(c, [0, 0.03, 0]), [0.0058, 0.006, 0.0058]));
    }
    const RU = Un(0, rounds), TU = Un(0, tips);
    rast(bp, bx, (x, y, z) => Math.min(RU(x, y, z), TU(x, y, z)), (x, y, z, n) => (TU(x, y, z) < 0.001 ? tone(o.M === GOLD ? GOLD : IRONR, n, 0.2) : tone(BRASS, n, 0.15)), (c) => (METALS.has(c) ? METAL : 0));
  }
  // the buckle: a plate with an engraved border round a raised star, horseshoe or plain boss
  const by = yb(0);
  const bz = frontZ(E.P, 0, by, -0.036);
  const bc: V = [0, by, bz + 0.004];
  rast(bp, boxAround(bc, 0.06), (x, y, z) => Math.max(Math.abs(x) - 0.034, Math.abs(y - by - tilt * x) - 0.027, Math.abs(z - bc[2]) - 0.007 + 0.004 * ((x / 0.034) ** 2)), (x, y, z, n) => {
    const u = x / 0.034, v = (y - by - tilt * x) / 0.027;
    const c = tone(o.M, n, 0.15);
    if (Math.max(Math.abs(u), Math.abs(v)) > 0.78) return Math.max(Math.abs(u), Math.abs(v)) > 0.88 ? lit(o.M, c) : shd(o.M, c);
    const r = Math.hypot(u, v), th = Math.atan2(u, v);
    if (o.buckle === 'horseshoe') return Math.abs(r - 0.48) < 0.12 && v > -0.35 ? o.M.hi : frac(th * 3) < 0.3 && r < 0.3 ? shd(o.M, c) : c;
    if (o.buckle === 'plain') return Math.abs(r - 0.5) < 0.08 ? shd(o.M, c) : c;
    const st = 0.62 * (0.45 + 0.55 * Math.pow(tri((th * 5) / (2 * Math.PI) + 0.5), 2.2));
    return r < st ? (u > 0 ? o.M.hi : o.M.lt) : c;
  }, METAL);
  if (o.holster === false) return;
  // the holster on the right thigh: a tooled pouch with a stitched welt, the belt drop, the thong
  const s = -1;
  const Hs = fx(J.H, s), Ks = fx(J.K, s);
  const hp = X.rb.p('holster', 'thigh_r', Hs, 1 / 90);
  const T: V = [s * 0.152 * J.b, yb(s * 0.15) - 0.02, J.H[2] + 0.012], B: V = add(T, [s * 0.01, -0.22, 0.048]);
  const pouch = slab(T, B, [1, 0, 0], (t) => lerp(0.02, 0.014, t), (t) => lerp(0.046, 0.026, t * t), 3);
  const drop = slab(add(T, [s * 0.004, 0.04, -0.01]), add(T, [s * 0.006, -0.03, -0.01]), [1, 0, 0], () => 0.008, () => 0.045, 4);
  const hA = along(T, B), hL = Math.hypot(...sub(B, T));
  const hf: F = (x, y, z) => Math.min(pouch(x, y, z), drop(x, y, z));
  rast(hp, [add(T, [-0.08, -0.3, -0.1]), add(T, [0.08, 0.08, 0.14])], hf, (x, y, z, n) => {
    const p: V = [x, y, z];
    const c = leaC(o.R, n, p, HVS);
    const t = hA(p) / hL;
    if (drop(x, y, z) < 0.001 && pouch(x, y, z) > 0.002) return Math.abs(y - T[1] - 0.04) < HVS ? shd(o.R, c) : c;
    // the welt: stitched round the pouch's front and back edges
    const d = sub(p, L3(T, B, clamp(t, 0, 1)));
    const w = lerp(0.046, 0.026, t * t);
    const ed = w - Math.abs(d[2] * 0.9 + d[1] * 0.3);
    if (ed < HVS * 1.2) return dash(y, HVS) ? lit(o.R, c) : shd(o.R, c);
    if (t < 0.06) return shd(o.R, c); // the mouth
    return basket(o.R, c, z, y, HVS);
  }, flOf);
  const thong: F = (x, y, z) => {
    const e = E.th[1](x, y, z);
    return Math.max(Math.abs(y - (B[1] + 0.03)) - 0.0055, e - 0.03, 0.019 - e);
  };
  rast(hp, segBox(Hs, Ks, 0.14), thong, (x, y, z, n) => tone(LEA_DK, n, 0.1), flOf);
  void Ks;
}
interface VestO { R: Ramp; tex: 'leather' | 'brocade' | 'suede'; lining: Ramp; btn: Ramp; chain?: Ramp; open?: number; fringe?: Ramp; trim?: Ramp }
/** an open vest: lapels folded back, welt pockets, stitched edges, buttons and buttonholes, a watch
 *  chain across the belly, a cinch strap at the back */
function vest(X: Ctx, o: VestO) {
  const { J, E } = X;
  const C = J.C, S = J.S;
  const xo = (y: number) => (o.open ?? 0.044) + 0.3 * Math.max(0, y - (C[1] - 0.1));
  const hem = (x: number, z: number) => J.W[1] - 0.035 - (z > J.W[2] ? 0.045 * sstep(0.12, 0.05, Math.abs(x) - (o.open ?? 0.044)) : 0);
  const armH = (p: V) => Math.hypot((Math.abs(p[0]) - S[0] + 0.012) / 0.07, (p[1] - S[1] + 0.07) / 0.11) - 1;
  const neck = (p: V) => p[1] > S[1] - 0.04 && Math.abs(p[0]) < 0.075 && p[2] > J.NB[2] - 0.06;
  const on = (p: V) => p[1] > hem(p[0], p[2]) && p[1] < S[1] + 0.05 && Math.abs(p[0]) < S[0] - 0.03 && !(p[2] > C[2] - 0.02 && Math.abs(p[0]) < xo(p[1])) && armH(p) > 0 && !neck(p);
  const R = o.R;
  const paint: Paint = (x, y, z, n) => {
    const p: V = [x, y, z];
    let c = o.tex === 'leather' ? leaC(R, n, p) : o.tex === 'suede' ? clothC(R, n, p, 'rib', VS, 0.0) : tone(R, n, 0.04);
    if (o.tex === 'brocade') {
      const [a, b] = faceUV(x, y, z, n);
      const A = a / VS, B = b / VS, row = Math.floor(B / 6), fa = frac((A + (row & 1) * 2.5) / 5) * 5 - 2.5, fb = B - row * 6 - 3;
      const m = Math.abs(fa) + Math.abs(fb) * 0.7;
      c = m < 0.8 ? shd(R, c) : m < 2.2 ? lit(R, c) : c;
    }
    const front = z > C[2] - 0.02;
    const eF = front ? Math.abs(x) - xo(y) : 1, eH = y - hem(x, z), eA = armH(p) * 0.07;
    const e = Math.min(eF, eH, eA);
    if (o.trim && e < VS * 1.1) return tone(o.trim, n, 0.1);
    if (e < VS * 0.9) return lit(R, c);
    if (e < VS * 2) return dash(x + y + z, VS) ? lit(R, c) : shd(R, c);
    // the lapels: folded back over the chest
    if (front && eF < 0.03 && y > C[1] - 0.04) return Math.abs(eF - 0.03) < VS ? shd(R, c) : lit(R, c);
    // welt pockets
    if (front && Math.abs(y - (J.W[1] + 0.07)) < VS * 1.5 && Math.abs(x) > xo(y) + 0.02 && Math.abs(x) < xo(y) + 0.075) return y < J.W[1] + 0.07 ? R.dk : lit(R, c);
    // the cinch strap across the back
    if (z < J.W[2] - 0.05 && Math.abs(y - (J.W[1] + 0.06)) < 0.012 && Math.abs(x) < 0.07) return Math.abs(x) < 0.012 ? tone(o.btn, n, 0.15) : shd(R, c);
    return c;
  };
  layer(X.tor, X.tbox, E.T, 0.004, 0.036, on, paint, o.lining);
  // buttons on the left edge, buttonholes on the right, the watch chain (fine detail on the chest)
  const fs = X.fine();
  for (let k = 0; k < 4; k++) {
    const y = J.W[1] + 0.035 + k * 0.05;
    if (y > C[1] - 0.02) break;
    const x = xo(y) + 0.016;
    const bp: V = [x, y, frontZ(E.T, x, y, -0.032) + 0.002];
    rast(fs, boxAround(bp, 0.03), ellF(bp, [0.0085, 0.0085, 0.006]), (bx2, by2, _z, n) => (Math.hypot(bx2 - bp[0], by2 - bp[1]) < 0.0035 ? o.btn.sh : tone(o.btn, n, 0.2)), (c) => (METALS.has(c) ? METAL : 0));
  }
  if (o.chain) {
    const a: V = [-(xo(J.W[1] + 0.085) + 0.012), J.W[1] + 0.085, 0], b: V = [xo(J.W[1] + 0.07) + 0.05, J.W[1] + 0.074, 0];
    const links: F[] = [];
    for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t) - 0.035 * Math.sin(Math.PI * t);
      const z = frontZ(E.T, x, y, -0.034) + 0.003;
      links.push(k & 1 ? ellF([x, y, z], [0.0062, 0.0035, 0.0035]) : ellF([x, y, z], [0.0062, 0.0035, 0.0035], [0, Math.PI / 2, 0]));
    }
    const fob = add(b, [0, 0, frontZ(E.T, b[0], b[1], -0.034) + 0.004]);
    links.push(ellF(fob, [0.011, 0.011, 0.005]));
    rast(fs, bbox([add(a, [0, 0, 0.1]), add(b, [0, 0, 0.1]), add(a, [0, -0.06, 0.2]), [0, J.W[1], 0.0]], 0.05), Un(0, links), (x, y, _z, n) => (Math.hypot(x - fob[0], y - fob[1]) < 0.006 ? o.chain!.hi : tone(o.chain!, n, 0.2)), METAL);
  }
  if (o.fringe) {
    // a leather fringe along the back yoke and the front hem
    const fr: F[] = [];
    for (let x = -0.12; x <= 0.12; x += 0.016) {
      const y0 = S[1] - 0.12;
      const z0 = -frontZ((px, py, pz) => E.T(px, py, -pz), x, y0, -0.03);
      fr.push(capF([x, y0, z0 - 0.004], [x * 1.04, y0 - 0.07 - 0.012 * tri(x / 0.03), z0 - 0.012], 0.004, 0.003));
    }
    rast(fs, [[-0.2, S[1] - 0.25, -0.25], [0.2, S[1] - 0.08, 0]], Un(0, fr), (_x, y, _z, n) => (frac(y / (3 * HVS)) < 0.34 ? shd(o.fringe!, tone(o.fringe!, n, 0)) : tone(o.fringe!, n, 0.1)), flOf);
  }
}
interface ShirtO { R: Ramp; w: Weave; open?: number; sleeve: 'long' | 'rolled' | 'none'; btn?: Ramp; collar?: boolean; tuck?: number; pleats?: boolean; under?: boolean }
/** a shirt: open at the throat on the bare-ribbed, a collar, a placket with buttons, a yoke seam, sleeves
 *  long with cuffs or rolled to the elbow */
function shirt(X: Ctx, o: ShirtO) {
  const { J, E } = X;
  const C = J.C, S = J.S;
  const yV = o.open ? C[1] + 0.13 - o.open : 9;
  const opening = (p: V) => p[2] > C[2] && p[1] > yV && Math.abs(p[0]) < 0.012 + (p[1] - yV) * 0.62;
  const on = (p: V) => p[1] > J.W[1] - (o.tuck ?? 0.08) && p[1] < J.NB[1] + 0.012 && !opening(p) && !(p[1] > S[1] - 0.01 && Math.abs(p[0]) < 0.06 && p[2] > J.NB[2] - 0.05) && (!o.under || (p[2] > C[2] - 0.03 && Math.abs(p[0]) < 0.16));
  const R = o.R;
  const paint: Paint = (x, y, z, n) => {
    const p: V = [x, y, z];
    const c = clothC(R, n, p, o.w);
    if (o.open && p[2] > C[2] && p[1] > yV - 0.01) {
      const e = Math.abs(x) - 0.012 - (y - yV) * 0.62;
      if (e < VS * 1.3) return lit(R, c);
    }
    if (!o.open && z > C[2] && Math.abs(x) < 0.012) return Math.abs(x) < VS * 0.5 ? shd(R, c) : lit(R, c); // the placket
    if (o.pleats && z > C[2] && Math.abs(x) > 0.02 && Math.abs(x) < 0.07 && frac(x / (2 * VS)) < 0.5) return shd(R, c);
    if (z < J.NB[2] - 0.02 && Math.abs(y - (S[1] - 0.05)) < VS * 0.6) return dash(x, VS) ? lit(R, c) : shd(R, c); // the yoke
    return c;
  };
  layer(X.tor, X.tbox, E.T, o.open ? 0.002 : 0, o.open ? 0.03 : 0.018, on, paint, o.open ? shadeOf(R) : undefined);
  if (o.collar !== false) {
    const cy = J.NB[1] + 0.022;
    rast(X.tor, X.tbox, (x, y, z) => {
      const e = E.T(x, y, z);
      return Math.max(Math.abs(y - cy) - 0.02, e - 0.026, 0.008 - e, (opening([x, y, z]) ? 1 : -1), Math.abs(x) - 0.11);
    }, (x, y, z, n) => {
      const c = clothC(R, n, [x, y, z], 'plain');
      return y > cy + 0.012 ? lit(R, c) : y < cy - 0.014 ? shd(R, c) : c;
    }, flOf);
  }
  if (o.btn && !o.open) {
    const fs = X.fine();
    for (let k = 0; k < 4; k++) {
      const y = J.W[1] + 0.02 + k * 0.075;
      const bp: V = [0, y, frontZ(E.T, 0, y, -0.016) + 0.002];
      rast(fs, boxAround(bp, 0.02), ellF(bp, [0.0065, 0.0065, 0.004]), (_x, _y, _z, n) => tone(o.btn!, n, 0.2), flOf);
    }
  }
  for (const s of [1, -1]) {
    if (o.sleeve === 'none') break;
    const i = s > 0 ? 0 : 1;
    const a = armJ(J, s);
    const fA = along(a.E, a.Wr), lf = Math.hypot(...sub(a.Wr, a.E));
    const sp: Paint = (x, y, z, n) => {
      const c = clothC(R, n, [x, y, z], o.w);
      const t = fA([x, y, z]) / lf;
      if (o.sleeve === 'long' && t > 0.8) return Math.abs(t - 0.82) < 0.03 ? shd(R, c) : lit(R, tone(R, n, 0.04)); // the cuff
      return frac(t * 5) < 0.14 ? shd(R, c) : c; // creases
    };
    layer(X.slv(i, false), segBox(a.S, a.E, 0.1), E.up[i], 0, 0.018, () => true, sp);
    if (o.sleeve === 'long') layer(X.slv(i, true), segBox(a.E, a.Wr, 0.08), E.fo[i], 0, 0.017, (p) => fA(p) < lf - 0.004, sp);
    else {
      // rolled above the elbow: a fat cuff roll with lit and shaded turns
      const roll: F = (x, y, z) => {
        const e = E.up[i](x, y, z);
        const t = along(a.S, a.E)([x, y, z]) / Math.hypot(...sub(a.E, a.S));
        return Math.max(e - 0.03, Math.abs(t - 0.78) * 0.27 - 0.022);
      };
      rast(X.slv(i, false), segBox(a.S, a.E, 0.1), roll, (x, y, z, n) => {
        const c = tone(R, n, 0.04);
        return frac(along(a.S, a.E)([x, y, z]) / (2 * VS)) < 0.5 ? shd(R, c) : c;
      }, flOf);
      layer(X.slv(i, false), segBox(a.S, a.E, 0.1), E.up[i], 0, 0.018, (p) => along(a.S, a.E)(p) < Math.hypot(...sub(a.E, a.S)) * 0.76, (x, y, z, n) => {
        const c = clothC(R, n, [x, y, z], o.w);
        return frac(along(a.S, a.E)([x, y, z]) / (5 * VS)) < 0.2 ? shd(R, c) : c;
      });
    }
  }
}
const shadeOf = (R: Ramp): Ramp => ({ hi: R.base, lt: R.sh, base: R.sh, sh: R.dk, dk: R.dk });
interface BandO { R: Ramp; P: Ramp; knot?: number; mask?: boolean; skull?: boolean }
/** the neckerchief on the fine grid: a rolled band round the neck, the printed bib over the collarbones
 *  (a border and a diamond lattice of dots and drops), a knot at the side, two tails that sway */
function bandana(X: Ctx, o: BandO) {
  const { J, E } = X;
  const fs = X.fine();
  const c: V = [0, J.NB[1] + 0.018, J.NB[2] + 0.012];
  const loc = toLocal(c, [0.28, 0, 0]);
  const band: F = (x, y, z) => {
    const q = loc(x, y, z);
    return Math.hypot(Math.hypot(q[0], q[2] / 0.92) - 0.06, q[1] / 1.15) - 0.016;
  };
  const yTip = J.C[1] + 0.035;
  const bib: F = (x, y, z) => {
    const e = E.T(x, y, z);
    return Math.max(e - 0.024, -0.004 - e, yTip + 1.25 * Math.abs(x) - y, y - (J.NB[1] + 0.01), J.NB[2] - 0.01 - z);
  };
  const print = (x: number, y: number, z: number, n: V, edge: number) => {
    const C0 = tone(o.R, n, 0.05);
    if (edge < 2.2 * HVS) return edge < HVS ? shd(o.R, C0) : tone(o.P, n, 0.1);
    const [a, b] = faceUV(x, y, z, n);
    const A = a / HVS, B = b / HVS;
    const u = frac((A + B) / 8) - 0.5, v = frac((A - B) / 8) - 0.5;
    const r = Math.hypot(u, v);
    if (r < 0.09) return tone(o.P, n, 0.1);
    if (Math.abs(r - 0.3) < 0.06 && u > 0) return shd(o.R, C0); // a drop's outline
    return C0;
  };
  rast(fs, boxAround(c, 0.2), band, (x, y, z, n) => {
    const q = loc(x, y, z);
    const c2 = tone(o.R, n, 0.05);
    return frac(Math.atan2(q[0], q[2]) * 4 + q[1] * 30) < 0.22 ? shd(o.R, c2) : c2; // the twist of the roll
  }, flOf);
  rast(fs, [[-0.16, yTip - 0.01, J.C[2]], [0.16, J.NB[1] + 0.03, 0.3]], bib, (x, y, z, n) => print(x, y, z, n, y - (yTip + 1.25 * Math.abs(x))), flOf);
  const ks = o.knot ?? 1;
  const kp: V = add(c, [ks * 0.045, -0.018, 0.04]);
  rast(fs, boxAround(kp, 0.05), Un(0.004, [ellF(kp, [0.016, 0.014, 0.014]), ellF(add(kp, [ks * 0.012, 0.004, -0.004]), [0.011, 0.01, 0.01])]), (x, y, z, n) => (frac((x + y) / (2 * HVS)) < 0.34 ? shd(o.R, tone(o.R, n, 0.05)) : tone(o.R, n, 0.08)), flOf);
  for (let k = 0; k < 2; k++) {
    const nm = 'bandage' + (k + 1);
    const t0 = add(kp, [ks * 0.006 * k, -0.008, 0.004]);
    const tp = X.rb.p(nm, 'torso', t0, HVS);
    const pts: V[] = [t0, add(t0, [ks * (0.018 + 0.012 * k), -0.05, 0.012 - 0.01 * k]), add(t0, [ks * (0.026 + 0.02 * k), -0.1 + 0.02 * k, 0.006])];
    const lf = loft(pts, (t) => lerp(0.0045, 0.003, t), (t) => lerp(0.014, 0.004, t * t), { n: 2.2, N: 20, ref: [0, 0, 1] });
    rast(tp, bbox(pts, 0.04), lf.f, (x, y, z, n) => {
      const [t, u] = lf.at(x, y, z);
      return print(x, y, z, n, Math.min(lerp(0.014, 0.004, t * t) - Math.abs(u) + HVS * 3, 1));
    }, flOf);
  }
}
/** the outlaw's mask: a bandana over the nose and jaw, knotted at the back of the skull */
function maskB(X: Ctx, o: BandO) {
  const H = X.H, S = H.S;
  const yTop = 0.034;
  const shell = (f: F) => (x: number, y: number, z: number) => {
    const d = f(x, y, z);
    return Math.max(d - 0.013, -d - 0.001, y - yTop - 0.01 * Math.abs(x) / 0.07 + 0.0, -z - 0.03 + (y > 0.0 ? 0.0 : 0.0));
  };
  const hf = shell(S.s0), jf = shell(S.jaw0);
  const pt = (x: number, y: number, z: number, n: V) => {
    const q = H.loc(x, y, z);
    const C0 = tone(o.R, n, 0.04);
    if (yTop - q[1] < 0.006) return shd(o.R, C0);
    if (o.skull) {
      // a painted grin of teeth across the mask (the alpha)
      if (Math.abs(q[1] + 0.025) < 0.012 && q[2] > 0.06 && frac(Math.atan2(q[0], q[2] - 0.04) / 0.5) < 0.62) return BONE.lt;
      if (Math.abs(q[1] + 0.025) < 0.016 && q[2] > 0.06) return o.R.dk;
    }
    if (q[1] < -0.035 && Math.abs(frac(q[0] / (8 * H.hv)) - 0.5) < 0.07) return tone(o.P, n, 0.1); // the printed border
    return frac(q[0] / (5 * H.hv)) < 0.2 ? shd(o.R, C0) : C0; // the drape's folds hanging straight
  };
  rast(H.hd, H.box, H.L(hf), pt, flOf);
  rast(H.jw, H.box, H.L(jf), pt, flOf);
  // the point hanging below the chin and the knot at the back
  const tip = H.L(slab([0, -0.06, 0.07], [0, -0.13, 0.08], [0, 0, 1], () => 0.006, (t) => lerp(0.05, 0.004, t), 2));
  rast(H.jw, H.box, tip, pt, flOf);
  rast(H.hd, H.box, H.L(Un(0.006, [ellF([0, 0.03, -0.1], [0.018, 0.015, 0.014]), capF([0, 0.025, -0.11], [0.012, -0.04, -0.13], 0.008, 0.004), capF([0, 0.025, -0.11], [-0.016, -0.03, -0.125], 0.008, 0.004)])), pt, flOf);
}
interface DusterO { R: Ramp; lining: Ramp; btn: Ramp; hem?: number; cape?: boolean; w?: Weave }
/** the long duster: shoulders with a storm cape, a stand-up collar, lapels, long sleeves with buttoned
 *  cuff straps; the skirt is the swaying `coat`, open in front with a back vent and a stitched hem */
function duster(X: Ctx, o: DusterO) {
  const { J, E } = X;
  const C = J.C, S = J.S;
  const R = o.R, w = o.w ?? 'plain';
  const xo = (y: number) => 0.07 + 0.26 * Math.max(0, C[1] + 0.06 - y);
  const opening = (p: V) => p[2] > C[2] - 0.02 && Math.abs(p[0]) < xo(p[1]);
  const on = (p: V) => p[1] > J.W[1] - 0.07 && p[1] < S[1] + 0.06 && !opening(p) && !(p[1] > S[1] - 0.02 && Math.abs(p[0]) < 0.07 && p[2] > J.NB[2] - 0.04);
  const paint: Paint = (x, y, z, n) => {
    const p: V = [x, y, z];
    const c = clothC(R, n, p, w);
    if (p[2] > C[2] - 0.02) {
      const e = Math.abs(x) - xo(y);
      if (e < VS * 1.1) return lit(R, c);
      if (y > C[1] - 0.02 && e < 0.034) return Math.abs(e - 0.034) < VS ? R.dk : lit(R, c); // the lapel
    }
    if (z < J.W[2] - 0.05 && Math.abs(Math.abs(x) - 0.06) < VS * 0.6) return shd(R, c); // back seams
    return c;
  };
  layer(X.tor, X.tbox, E.T, 0, 0.034, on, (x, y, z, n, d) => (E.T(x, y, z) < 0.006 ? o.lining.dk : paint(x, y, z, n, d)));
  // the collar, standing up round the back of the neck
  const cy = J.NB[1] + 0.03;
  rast(X.tor, X.tbox, (x, y, z) => {
    const e = E.T(x, y, z);
    return Math.max(Math.abs(y - cy) - 0.032, e - 0.04, 0.012 - e, z - J.NB[2] - 0.035);
  }, (x, y, z, n) => {
    const c = clothC(R, n, [x, y, z], w);
    return y > cy + 0.025 ? lit(R, c) : c;
  }, flOf);
  if (o.cape) {
    // the storm cape: a short second layer over the shoulders with a stitched hem
    const capeY = (p: V) => S[1] - 0.13 + 0.012 * Math.cos(Math.atan2(p[0], p[2]) * 2);
    const cp: Paint = (x, y, z, n) => {
      const p: V = [x, y, z];
      const c = clothC(R, n, p, w, VS, 0.1);
      const e = y - capeY(p);
      if (e < VS) return shd(R, c);
      if (e < VS * 2.2) return dash(Math.atan2(x, z) * 0.15, VS) ? lit(R, c) : c;
      return c;
    };
    layer(X.tor, X.tbox, E.T, 0.026, 0.058, (p) => p[1] > capeY(p) && p[1] < S[1] + 0.05 && !opening(p) && !(p[1] > S[1] - 0.02 && Math.abs(p[0]) < 0.075 && p[2] > J.NB[2] - 0.04), cp, o.lining);
  }
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const a = armJ(J, s);
    const fA = along(a.E, a.Wr), lf = Math.hypot(...sub(a.Wr, a.E));
    const sp: Paint = (x, y, z, n) => {
      const p: V = [x, y, z];
      const c = clothC(R, n, p, w);
      const t = fA(p) / lf;
      if (t > 0.78) {
        if (Math.abs(t - 0.86) < 0.05 && roundA(a.E, a.Wr)(p) * s > 0.6) return Math.abs(t - 0.86) < 0.02 ? tone(o.btn, n, 0.2) : tone(LEA_DK, n, 0.1);
        return Math.abs(t - 0.8) < 0.025 ? shd(R, c) : c;
      }
      return frac(fA(p) / (5 * VS)) < 0.2 ? shd(R, c) : c;
    };
    layer(X.slv(i, false), segBox(a.S, a.E, 0.1), E.up[i], 0, 0.022, () => true, sp);
    layer(X.slv(i, true), segBox(a.E, a.Wr, 0.08), E.fo[i], 0, 0.02, (p) => fA(p) < lf, sp);
  }
  // the skirt
  const hemY = o.hem ?? 0.42;
  const top = J.W[1] - 0.04;
  const CV = 1 / 42;
  const coat = X.rb.p('coat', 'pelvis', [0, top, J.P[2]], CV);
  const span = top - hemY;
  const sk: F = (x, y, z) => {
    const t = clamp((top - y) / span, 0, 1);
    const rx = (0.158 + 0.11 * t) * J.b, rz = 0.13 + 0.085 * t, cz = J.P[2] - 0.015 - 0.04 * t;
    const ring = Math.abs(Math.hypot(x / rx, (z - cz) / rz) - 1) * rz - 0.0215;
    return Math.max(ring, y - top, hemY - y);
  };
  const openF = (p: V) => p[2] > J.P[2] + 0.02 && Math.abs(p[0]) < 0.05 + 0.1 * clamp((top - p[1]) / span, 0, 1);
  const vent = (p: V) => p[2] < J.P[2] - 0.08 && Math.abs(p[0]) < 0.008 && p[1] < top - 0.22;
  rast(coat, [[-0.42, hemY - 0.02, -0.4], [0.42, top + 0.02, 0.3]], sk, (x, y, z, n) => {
    const p: V = [x, y, z];
    const ins = Math.hypot(x, z - J.P[2]) < (0.15 + 0.1 * clamp((top - y) / span, 0, 1)) * J.b;
    if (ins) return n[1] > 0.3 ? o.lining.base : o.lining.sh;
    const c = clothC(R, n, p, 'rib');
    if (y - hemY < CV * 1.2) return shd(R, c);
    if (Math.abs(y - hemY - CV * 2.4) < CV * 0.6) return lit(R, c); // the hem's stitch line
    const f = frac(Math.atan2(x, z - J.P[2]) * 1.6);
    return f < 0.14 ? shd(R, c) : f > 0.45 && f < 0.55 ? lit(R, c) : c; // long folds
  }, flOf, (x, y, z) => !openF([x, y, z]) && !vent([x, y, z]));
}

// ====================================================================== hats (head-local; a hat frame with y up from the brim)
type HatK = 'cattle' | 'flat' | 'bowler' | 'tall' | 'sombrero' | 'cowgirl' | 'slouch' | 'miner';
interface HatO { kind: HatK; R: Ramp; band: Ramp; hole?: boolean; star?: Ramp; feather?: Ramp; daisy?: boolean; emb?: Ramp; tilt?: number; roll?: number; straw?: boolean; lamp?: Ramp; vs?: number }
interface HatS { H: number; rx: number; rz: number; taper: number; R: number; Rz: number; curl: number; droop: number; crease: number; pinch: number; bandH: number; yb: number }
const HATS: Record<HatK, HatS> = {
  cattle: { H: 0.118, rx: 0.084, rz: 0.104, taper: 0.12, R: 0.2, Rz: 0.214, curl: 0.05, droop: 0.014, crease: 0.03, pinch: 0.2, bandH: 0.024, yb: 0.118 },
  flat: { H: 0.088, rx: 0.084, rz: 0.103, taper: 0.03, R: 0.214, Rz: 0.226, curl: 0.006, droop: 0.002, crease: 0, pinch: 0, bandH: 0.022, yb: 0.118 },
  bowler: { H: 0.1, rx: 0.083, rz: 0.102, taper: 0, R: 0.132, Rz: 0.148, curl: 0.032, droop: 0.006, crease: 0, pinch: 0, bandH: 0.018, yb: 0.12 },
  tall: { H: 0.172, rx: 0.084, rz: 0.103, taper: 0.1, R: 0.206, Rz: 0.222, curl: 0.056, droop: 0.012, crease: 0.026, pinch: 0.12, bandH: 0.03, yb: 0.118 },
  sombrero: { H: 0.215, rx: 0.086, rz: 0.102, taper: 0.42, R: 0.37, Rz: 0.37, curl: 0, droop: 0, crease: 0, pinch: 0, bandH: 0.036, yb: 0.116 },
  cowgirl: { H: 0.11, rx: 0.084, rz: 0.103, taper: 0.1, R: 0.178, Rz: 0.194, curl: 0.078, droop: 0.01, crease: 0.028, pinch: 0.22, bandH: 0.022, yb: 0.12 },
  slouch: { H: 0.098, rx: 0.086, rz: 0.105, taper: 0.08, R: 0.204, Rz: 0.214, curl: -0.026, droop: 0.03, crease: 0.016, pinch: 0, bandH: 0.02, yb: 0.116 },
  miner: { H: 0.098, rx: 0.09, rz: 0.11, taper: 0, R: 0.104, Rz: 0.124, curl: 0.0, droop: 0.008, crease: 0, pinch: 0, bandH: 0.016, yb: 0.104 },
};
/** the hat: a sculpted crown (crease, front pinches, taper, or a dome), a brim whose edge rolls up at
 *  the sides, a ribbed band with a bow, brushed felt, a stitched and bound brim edge; extras: a bullet
 *  hole, a star, a feather, a daisy, embroidery, a lamp. Returns the hat's top in world metres. */
function hatB(X: Ctx, o: HatO): V {
  const H = X.H, S0 = HATS[o.kind];
  const hv = (o.vs ?? 1 / 72) / H.hsc, th = (o.kind === 'sombrero' ? 0.022 : 0.02);
  const c0: V = [0, S0.yb, -0.004];
  const hl = toLocal(c0, [o.tilt ?? 0, 0, o.roll ?? 0]), hw = toWorld(c0, [o.tilt ?? 0, 0, o.roll ?? 0]);
  const { H: Ht, rx, rz, taper, R, Rz, curl, droop, crease, pinch, bandH } = S0;
  const dome = o.kind === 'bowler' || o.kind === 'miner';
  const rxy = (h: V) => {
    const t = clamp(h[1] / Ht, 0, 1);
    return rx * (1 - taper * t) * (1 - pinch * sstep(0.0, 0.09, h[2]) * sstep(0.3, 1, t));
  };
  const rzy = (h: V) => rz * (1 - taper * 0.8 * clamp(h[1] / Ht, 0, 1));
  const ytop = (h: V) => Ht - crease * Math.exp(-((h[0] / 0.026) ** 2)) * (1 - 0.5 * (h[2] / rz) ** 2) - 0.012 * (h[2] / rz) ** 2 - (o.kind === 'sombrero' ? 0.035 * (h[0] ** 2 + h[2] ** 2) / (rx * rx) : 0);
  const crownF = (h: V) => {
    if (dome) return Math.max(Math.hypot(h[0] / rx, h[1] / Ht, h[2] / rz) - 1, -(h[1] + 0.004) / Ht) * Math.min(rx, Ht);
    const a = rxy(h), b = rzy(h);
    return Math.max(smax((Math.hypot(h[0] / a, h[2] / b) - 1) * Math.min(a, b), h[1] - ytop(h), 0.014), -h[1] - 0.006);
  };
  const by = (h: V) => (o.kind === 'sombrero' ? 0.03 * (h[0] ** 2 + h[2] ** 2) / (R * R) : curl * (h[0] / R) ** 2 - droop * (h[2] / Rz) ** 2 + (o.kind === 'slouch' ? 0.008 * Math.sin(Math.atan2(h[0], h[2]) * 5) : 0));
  const rB = (h: V) => (o.kind === 'miner' ? Math.hypot(h[0] / R, h[2] / (h[2] > 0 ? Rz * 1.22 : Rz)) : Math.hypot(h[0] / R, h[2] / Rz));
  const brimF = (h: V) => {
    const g = o.kind === 'sombrero' ? 0.06 * Math.hypot(h[0], h[2]) / (R * R) : Math.hypot((2 * curl * h[0]) / (R * R), (2 * droop * h[2]) / (Rz * Rz));
    const k = Math.sqrt(1 + g * g);
    return Math.max((Math.abs(h[1] - by(h)) - (th / 2) * k) / k, (rB(h) - 1) * Math.min(R, Rz));
  };
  const rimF = o.kind === 'sombrero' ? ringF([0, 0.03 + 0.012, 0], [0, 1, 0], R, 0.02) : null;
  const bandF = (h: V) => (dome ? Math.max(crownF(h) - 0.003, h[1] - bandH, -h[1]) : Math.max((Math.hypot(h[0] / rxy(h), h[2] / rzy(h)) - 1) * rx - 0.003, h[1] - bandH, -h[1]));
  const bow: F[] = [ellF([rx + 0.002, bandH * 0.5, -0.012], [0.006, 0.011, 0.012]), ellF([rx + 0.001, bandH * 0.5, -0.03], [0.006, 0.009, 0.012])];
  const bowF = o.kind === 'miner' ? null : Un(0.003, bow);
  // the miner's comb ridge and lamp
  const comb = o.kind === 'miner' ? loft([[0, 0.05, -0.105], [0, Ht + 0.008, -0.01], [0, 0.07, 0.1]], () => 0.009, () => 0.012, { n: 2.4, N: 24, ref: [1, 0, 0] }) : null;
  const lampC: V = [0, 0.05, rz + 0.016];
  const lampF: F | null = o.lamp ? Un(0.004, [capF([0, 0.05, rz - 0.01], lampC, 0.016, 0.019), capF(lampC, add(lampC, [0, 0, 0.026]), 0.02, 0.028), slab([0, 0.02, rz - 0.004], [0, 0.05, rz + 0.004], [0, 0, 1], () => 0.006, () => 0.012, 4)]) : null;
  const holeA: V = [0.034, Ht * 0.62, -0.2], holeB: V = [0.03, Ht * 0.58, 0.2];
  const holeF = capF(holeA, holeB, 0.0085, 0.0085);
  const all = (h: V) => {
    let d = Math.min(crownF(h), brimF(h), bandF(h));
    if (rimF) d = Math.min(d, rimF(h[0], h[1], h[2]));
    if (bowF) d = Math.min(d, bowF(h[0], h[1], h[2]));
    if (comb) d = Math.min(d, comb.f(h[0], h[1], h[2]));
    if (lampF) d = Math.min(d, lampF(h[0], h[1], h[2]));
    return d;
  };
  const piv = H.wld(hw([0, 0, 0]));
  const hp = X.rb.p('hat', 'head', piv, o.vs ?? 1 / 72);
  const box = boxAround(H.wld(hw([0, Ht * 0.4, 0])), Math.max(R, Rz) * H.hsc + 0.07);
  const loc = (x: number, y: number, z: number) => hl(...H.loc(x, y, z));
  const hR = o.R, B = o.band;
  rast(hp, box, H.L((qx, qy, qz) => all(hl(qx, qy, qz))), (x, y, z, n) => {
    const h = loc(x, y, z);
    const crownD = crownF(h);
    if (lampF && lampF(h[0], h[1], h[2]) < 0.002 && crownD > 0.001) {
      if (h[2] > lampC[2] + 0.022) return Math.hypot(h[0], h[1] - 0.05) < 0.016 ? 0xfff2c0 : tone(o.lamp!, n, 0.2);
      return tone(o.lamp!, n, 0.15);
    }
    if (o.hole && holeF(h[0], h[1], h[2]) < 0.006) return BLK;
    if (o.hole && holeF(h[0], h[1], h[2]) < 0.011) return shd(hR, shd(hR, tone(hR, n, 0)));
    if (bowF && bowF(h[0], h[1], h[2]) < 0.0015 && crownD > 0.0015) return frac(h[1] / (2 * hv)) < 0.5 ? shd(B, tone(B, n, 0.1)) : tone(B, n, 0.1);
    if (bandF(h) < 0.0015 && crownD > -0.001 && h[1] < bandH + 0.002) {
      const cb = tone(B, n, 0.08);
      if (o.emb) return Math.abs(frac(Math.atan2(h[0], h[2]) * 2.4) - 0.5) * 2 * (bandH - 0.006) - (h[1] - 0.003) < hv * 1.2 && h[1] > 0.003 ? tone(o.emb, n, 0.25) : cb; // zigzag stitching
      return frac(h[1] / (2 * hv)) < 0.5 ? shd(B, cb) : cb; // grosgrain ribs
    }
    if (comb && comb.f(h[0], h[1], h[2]) < 0.0015) return lit(hR, tone(hR, n, 0.1));
    const c = o.straw ? tone(hR, n, 0.05) : toneH(hR, n, h[1], hv, 0.04);
    const onBrim = brimF(h) < 0.0015 && crownD > 0.001;
    if (rimF && rimF(h[0], h[1], h[2]) < 0.002) return o.emb ? (frac(Math.atan2(h[0], h[2]) * 9) < 0.3 ? tone(o.emb, n, 0.2) : c) : lit(hR, c);
    if (onBrim) {
      const r = rB(h), rr = r * Math.min(R, Rz), ang = Math.atan2(h[0], h[2]);
      if (n[1] < -0.2) return o.straw ? (frac(rr / (2 * hv)) < 0.5 ? shd(hR, c) : c) : shd(hR, c);
      if (1 - r < (1.3 * hv) / R) return o.kind === 'sombrero' ? lit(hR, c) : tone(B, n, 0.15); // the bound edge
      if (Math.abs(1 - r - (3.6 * hv) / R) < (0.5 * hv) / R) return dash(ang * rr, hv) ? lit(hR, c) : c; // the edge stitching
      if (o.emb) {
        // a vine embroidered round the brim: a waving stem with leaves at its crests
        const vr = 0.66 + 0.06 * Math.sin(ang * 9);
        if (Math.abs(r - vr) < (1.1 * hv) / R) return tone(o.emb, n, 0.25);
        const lf = Math.hypot(frac(ang * 9 / (2 * Math.PI) + 0.25) - 0.5, (r - vr - 0.07 * Math.sign(Math.sin(ang * 9))) * 3);
        if (lf < 0.12) return tone(o.emb, n, 0.15);
        if (Math.abs(r - 0.4) < (1.1 * hv) / R && frac(ang * 24 / (2 * Math.PI)) < 0.5) return tone(o.emb, n, 0.1);
      }
      if (o.straw) return frac(ang * rr / (3 * hv) + Math.floor(rr / (2 * hv)) * 0.5) < 0.34 ? shd(hR, c) : frac(rr / (2 * hv)) < 0.5 ? c : lit(hR, c); // plaited straw
      if (o.emb) return c;
      return frac(rr / (6 * hv)) < 0.17 ? lit(hR, c) : c; // the brushed felt's rings
    }
    // the crown: vertical brushing, the crease and the pinches shaded, plait for straw
    if (n[1] < -0.5) return hR.dk; // the sweatband underneath
    if (o.straw) return frac(h[1] / (2 * hv)) < 0.5 !== frac(Math.atan2(h[0], h[2]) * 30 / (2 * Math.PI)) < 0.5 ? shd(hR, c) : c;
    if (crease && Math.abs(h[0]) < 0.014 && h[1] > ytop(h) - 0.02) return shd(hR, c);
    return frac((Math.atan2(h[0], h[2]) * rx) / (3 * hv)) < 0.25 && n[1] < 0.5 ? lit(hR, c) : c;
  }, flOf);
  if (o.hole) carve(hp, box, H.L((qx, qy, qz) => holeF(...hl(qx, qy, qz))));
  const top = H.wld(hw([0, Ht + 0.004, 0]));
  if (o.star) starInto(hp, H.wld(hw([0, bandH * 0.5 + 0.002, rzy([0, 0, 0]) + 0.006])), nrm(sub(H.wld(hw([0, bandH * 0.5, 1])), H.wld(hw([0, bandH * 0.5, 0])))), 0.026, o.star);
  if (o.feather) {
    const F0 = o.feather;
    const pts: V[] = [[rx + 0.004, 0.012, -0.03], [rx + 0.02, 0.09, -0.06], [rx + 0.026, 0.17, -0.1], [rx + 0.016, 0.22, -0.13]];
    const lf = loft(pts, (t) => 0.026 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)) + 0.003, () => 0.0055, { n: 2.2, N: 24, ref: [1, 0, 0] });
    const len = 0.24;
    rast(hp, box, H.L((qx, qy, qz) => {
      const h = hl(qx, qy, qz);
      return lf.f(h[0], h[1], h[2]);
    }), (x, y, z, n) => {
      const h = loc(x, y, z);
      const [t, , v] = lf.at(h[0], h[1], h[2]);
      if (Math.abs(v) < hv * 0.9) return F0.hi; // the rachis
      const bar = frac((t * len + Math.abs(v) * 0.6) / (2 * hv));
      return t > 0.82 ? F0.dk : bar < 0.5 ? tone(F0, n, 0.1) : shd(F0, tone(F0, n, 0.1));
    }, flOf);
  }
  if (o.daisy) {
    const dc: V = [0.05, bandH * 0.55, 0.0];
    const out = nrm([1, 0.1, 0.25]);
    const dd = add(dc, mul(out, 0.0));
    const zc = rzy(dc) * Math.sqrt(Math.max(0, 1 - (dc[0] / rxy(dc)) ** 2));
    const cen: V = [dd[0] * 1.02, dd[1], zc + 0.008];
    const nn = nrm([cen[0] / (rx * rx), 0.1, cen[2] / (rz * rz)]);
    const u = nrm(cross(nn, [0, 1, 0])), w = cross(u, nn);
    const pet: F[] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const d = add(mul(u, Math.cos(a)), mul(w, Math.sin(a)));
      pet.push(capF(add(cen, mul(d, 0.008)), add(cen, add(mul(d, 0.026), mul(nn, 0.002))), 0.0062, 0.0052));
    }
    const PF = Un(0.002, pet), CF = ellF(add(cen, mul(nn, 0.004)), [0.0085, 0.0085, 0.0085]);
    rast(hp, box, H.L((qx, qy, qz) => {
      const h = hl(qx, qy, qz);
      return Math.min(PF(h[0], h[1], h[2]), CF(h[0], h[1], h[2]));
    }), (x, y, z, n) => {
      const h = loc(x, y, z);
      if (CF(h[0], h[1], h[2]) < 0.001) return frac((h[0] + h[1]) / (2 * hv)) < 0.5 ? SUN.lt : SUN.base;
      return Math.hypot(...sub(h, cen)) < 0.014 ? tone(SHIRT, n, 0) : tone(SHIRT, n, 0.2);
    }, flOf);
  }
  return top;
}

// ====================================================================== more clothes
interface PonO { R: Ramp; B: Ramp[]; slit?: number; fringe?: boolean; len?: number }
/** a woven serape poncho draped from the shoulders: hangs straight off the shoulders and arms,
 *  bands of colour with stepped diamonds, a neck slit, fringe along the hem */
function poncho(X: Ctx, o: PonO) {
  const { J, E } = X;
  const B0 = Un(0.05, [E.T, E.up[0], E.up[1]]);
  const D: F = (x, y, z) => {
    let d = 9;
    for (let k = 0; k <= 12; k++) {
      const v = B0(x, y + k * 0.03, z) + k * 0.03 * 0.04;
      if (v < d) d = v;
    }
    const fold = sstep(J.C[1] + 0.06, J.C[1] - 0.12, y) * 0.011 * Math.sin(Math.atan2(x, z - J.C[2]) * 9);
    return d + fold;
  };
  const wx = 0.3 * J.b;
  const hem = (x: number) => lerp(J.P[1] - 0.06 - (o.len ?? 0), J.E[1] + 0.09, clamp(Math.abs(x) / wx, 0, 1) ** 1.3);
  const neck = (p: V) => Math.hypot(p[0] / 0.072, (p[2] - J.NB[2] - 0.006) / 0.066) < 1 && p[1] > J.NB[1] - 0.06;
  const slit = (p: V) => !!o.slit && p[2] > J.C[2] && p[1] > J.NB[1] - o.slit && Math.abs(p[0]) < 0.006 + 0.22 * (p[1] - (J.NB[1] - o.slit));
  // the cloth slopes off the collarbones to the shoulder points (solid over the shoulders, so the
  // slope never opens onto the sleeves), then hangs straight to the hem's points
  const ytop = J.NB[1] + 0.08;
  const roof = (x: number, y: number) => y - (ytop - 0.36 * Math.max(0, Math.abs(x) / J.b - 0.06));
  const f: F = (x, y, z) => {
    const d = D(x, y, z);
    const solid = (y > J.W[1] && y < J.NB[1] - (o.slit ?? 0) - 0.03) || y > J.S[1] - 0.012;
    return Math.max(d - 0.046, solid ? -1 : 0.016 - d, roof(x, y), hem(x) - 0.045 - y);
  };
  const on = (x: number, y: number, z: number) => {
    const p: V = [x, y, z];
    if (neck(p) || slit(p)) return false;
    if (y < hem(x)) return !!o.fringe && frac(x / (2 * VS)) < 0.5 && frac(z / (2 * VS)) < 0.5;
    return true;
  };
  const nB = o.B.length;
  rast(X.tor, [[-0.46 * J.b, J.P[1] - 0.2, -0.36], [0.46 * J.b, ytop + 0.02, 0.36]], f, (x, y, z, n) => {
    const p: V = [x, y, z];
    if (y < hem(x)) return tone(o.B[0], n, 0.0); // the fringe
    const dh = y - hem(x);
    if (dh < VS * 1.1) return o.B[0].dk;
    if (D(x, y, z) < 0.022) return o.R.dk; // the underside
    if (neck(add(p, [0, 0, 0])) || (o.slit && slit([x * 0.8, y, z]))) return lit(o.R, tone(o.R, n, 0));
    const k = Math.floor((ytop - y) / (7 * VS)), fy = (ytop - y) / VS - k * 7;
    const band = k % 4;
    const c = clothC(o.R, n, p, 'rib');
    if (fy < 1) return o.R.dk;
    if (band === 1 || band === 3) {
      const R2 = o.B[(k >> 1) % nB];
      const c2 = clothC(R2, n, p, 'rib');
      if (band === 1) {
        // stepped diamonds across the band
        const [a] = faceUV(x, y, z, n);
        const A = Math.floor(a / VS), dx = Math.abs(((A % 8) + 8) % 8 - 3.5), dyb = Math.abs(fy - 4);
        if (dx + dyb < 2.6) return tone(o.B[(k + 1) % nB], n, 0.1);
        if (dx + dyb < 3.6) return o.R.dk;
      }
      return c2;
    }
    return c;
  }, flOf, on);
}
interface JacO { R: Ramp; lining: Ramp; emb: Ramp; btn: Ramp }
/** the charro jacket: short to the waist, open fronts curving away, embroidered scrollwork along the
 *  edges, silver buttons down the fronts and along the sleeves */
function charro(X: Ctx, o: JacO) {
  const { J, E } = X;
  const C = J.C, S = J.S, R = o.R;
  const xo = (y: number) => 0.055 + 0.6 * Math.max(0, C[1] + 0.02 - y);
  const hem = J.W[1] + 0.045;
  const front = (p: V) => p[2] > C[2] - 0.02;
  const on = (p: V) => p[1] > hem && p[1] < S[1] + 0.06 && !(front(p) && Math.abs(p[0]) < xo(p[1])) && !(p[1] > S[1] - 0.02 && Math.abs(p[0]) < 0.07 && p[2] > J.NB[2] - 0.05);
  const edge = (p: V) => Math.min(front(p) ? Math.abs(p[0]) - xo(p[1]) : 1, p[1] - hem);
  const paint: Paint = (x, y, z, n) => {
    const p: V = [x, y, z];
    const c = clothC(R, n, p, 'serge');
    const e = edge(p);
    if (e < VS * 1.0) return tone(o.emb, n, 0.2); // the piping
    if (e < VS * 3.4) {
      // scrollwork: a running wave of couched silver thread with curls
      const s = front(p) && Math.abs(x) - xo(y) < y - hem ? y : x;
      const w = Math.sin((s / (6 * VS)) * Math.PI * 2) * 0.9 * VS;
      return Math.abs(e - VS * 2.2 - w) < VS * 0.55 ? tone(o.emb, n, 0.1) : c;
    }
    if (z < J.W[2] - 0.05 && y > S[1] - 0.16 && y < S[1] - 0.02) {
      // a big scroll embroidered across the back yoke
      const u = x / 0.1, v = (y - (S[1] - 0.09)) / 0.06;
      const r = Math.hypot(Math.abs(u) - 0.45, v);
      if (Math.abs(r - 0.42 - 0.08 * Math.atan2(v, Math.abs(u) - 0.45)) < 0.09) return tone(o.emb, n, 0.1);
    }
    return c;
  };
  layer(X.tor, X.tbox, E.T, 0.016, 0.046, on, paint, o.lining);
  const fs = X.fine();
  for (const s of [1, -1])
    for (let k = 0; k < 3; k++) {
      const y = C[1] + 0.07 - k * 0.07;
      const x = s * (xo(y) + 0.022);
      const bp: V = [x, y, frontZ(E.T, x, y, -0.042) + 0.003];
      rast(fs, boxAround(bp, 0.03), Un(0.002, [ellF(bp, [0.0095, 0.0095, 0.0075]), ellF(add(bp, [0, 0, 0.005]), [0.004, 0.004, 0.004])]), (bx, by, _z, n) => (Math.hypot(bx - bp[0], by - bp[1]) < 0.003 ? o.btn.hi : frac(Math.atan2(bx - bp[0], by - bp[1]) * 1.3) < 0.5 ? tone(o.btn, n, 0.25) : shd(o.btn, tone(o.btn, n, 0.2))), (c) => (METALS.has(c) ? METAL : 0));
    }
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const a = armJ(J, s);
    const fA = along(a.E, a.Wr), lf = Math.hypot(...sub(a.Wr, a.E));
    const sp: Paint = (x, y, z, n) => {
      const p: V = [x, y, z];
      const c = clothC(R, n, p, 'serge');
      const t = fA(p) / lf;
      const ang = roundA(a.E, a.Wr)(p) * s;
      if (t > 0.78) return Math.abs(t - 0.8) < 0.03 ? tone(o.emb, n, 0.2) : t > 0.86 && Math.abs(Math.sin(ang * 4 + t * 30)) < 0.35 ? tone(o.emb, n, 0.1) : c;
      if (Math.abs(ang - 1.5) < 0.22 && t > 0.45 && frac(t * 6) < 0.34) return tone(o.btn, n, 0.25); // the button row
      return frac(fA(p) / (5 * VS)) < 0.2 ? shd(R, c) : c;
    };
    layer(X.slv(i, false), segBox(a.S, a.E, 0.1), E.up[i], 0, 0.024, () => true, sp);
    layer(X.slv(i, true), segBox(a.E, a.Wr, 0.08), E.fo[i], 0, 0.022, (p) => fA(p) < lf - 0.002, sp);
  }
  // the bow tie (mono) at the collar
  const bc: V = [0, J.NB[1] + 0.004, 0];
  bc[2] = frontZ(E.T, 0, bc[1], -0.03) + 0.006;
  const bow = Un(0.003, [ellF(add(bc, [0.022, 0.002, 0]), [0.022, 0.014, 0.008], [0, 0, -0.2]), ellF(add(bc, [-0.022, 0.002, 0]), [0.022, 0.014, 0.008], [0, 0, 0.2]), ellF(add(bc, [0, 0, 0.004]), [0.008, 0.01, 0.008])]);
  rast(fs, boxAround(bc, 0.06), bow, (x, y, z, n) => {
    if (Math.abs(x - bc[0]) < 0.008) return lit(RED, tone(RED, n, 0.1));
    return frac((Math.abs(x - bc[0]) - Math.abs(y - bc[1]) * 0.8) / (2 * HVS)) < 0.34 ? shd(RED, tone(RED, n, 0.1)) : tone(RED, n, 0.1);
  }, flOf);
}
/** denim overalls: the trousers carry a bib over the ribs, straps over the shoulders crossing at the
 *  back, brass buttons, a stitched bib pocket */
function overalls(X: Ctx, o: { R: Ramp; btn: Ramp }) {
  const { J, E } = X;
  trousers(X, { R: o.R, w: 'denim', patch: CANV, hem: 0.24, waist: 0.05 });
  const R = o.R, C = J.C, S = J.S;
  const bibTop = C[1] - 0.005;
  const sx = (y: number, z: number, s: number) => (z > C[2] - 0.02 ? s * 0.074 : s * 0.074 * clamp((y - (J.W[1] + 0.06)) / (S[1] - J.W[1] - 0.06), 0, 1));
  const bib = (p: V) => p[2] > C[2] && Math.abs(p[0]) < 0.094 && p[1] < bibTop && p[1] > J.W[1] - 0.075;
  const strap = (p: V) => p[1] > (p[2] > C[2] ? bibTop - 0.01 : J.W[1] + 0.03) && p[1] < S[1] + 0.07 && (Math.abs(p[0] - sx(p[1], p[2], 1)) < 0.017 || Math.abs(p[0] - sx(p[1], p[2], -1)) < 0.017);
  layer(X.tor, X.tbox, E.T, 0, 0.02, (p) => bib(p) || strap(p), (x, y, z, n) => {
    const p: V = [x, y, z];
    const c = clothC(R, n, p, 'denim');
    if (bib(p)) {
      const e = Math.min(0.094 - Math.abs(x), bibTop - y);
      if (e < VS * 1.1) return lit(R, c);
      if (e < VS * 2.2) return dash(x + y, VS) ? tone(SUN, n, -0.1) : c; // the orange topstitching
      const px = Math.abs(x) - 0.0, py = y - (bibTop - 0.07);
      if (Math.abs(px) < 0.052 && py > -0.05 && py < 0.03 && Math.min(0.052 - Math.abs(px), py + 0.05, 0.03 - py) < VS * 1.1) return dash(x + y, VS) ? tone(SUN, n, -0.1) : shd(R, c);
      return c;
    }
    const d = Math.min(Math.abs(Math.abs(x - sx(y, z, 1)) - 0.017), Math.abs(Math.abs(x - sx(y, z, -1)) - 0.017));
    return d < VS * 0.9 ? lit(R, c) : c;
  });
  const fs = X.fine();
  for (const s of [1, -1]) {
    const bp: V = [s * 0.074, bibTop - 0.012, 0];
    bp[2] = frontZ(E.T, bp[0], bp[1], -0.02) + 0.004;
    rast(fs, boxAround(bp, 0.03), Un(0.002, [ellF(bp, [0.011, 0.011, 0.006]), slab(add(bp, [0, 0.016, -0.003]), add(bp, [0, -0.004, -0.003]), [0, 0, 1], () => 0.004, () => 0.016, 4)]), (x, y, _z, n) => (Math.hypot(x - bp[0], y - bp[1]) < 0.004 ? o.btn.dk : tone(o.btn, n, 0.25)), METAL);
  }
}
/** a domino mask across the eyes, its holes round the glowing sockets, knotted at the back */
function dominoB(X: Ctx, R: Ramp) {
  const H = X.H, S = H.S;
  const f: F = (x, y, z) => {
    const d = S.s0(x, y, z);
    let o = Math.max(d - 0.008, -d - 0.001, Math.abs(y - 0.062 + 0.12 * Math.abs(x) * 0) - 0.021, -z - 0.01);
    for (let i = 0; i < 2; i++) o = Math.max(o, 0.003 - S.orb[i](x, y, z) + 0.0);
    return o;
  };
  const knot = Un(0.004, [ellF([0, 0.064, -0.098], [0.016, 0.014, 0.012]), capF([0.004, 0.06, -0.104], [0.022, 0.0, -0.118], 0.007, 0.004), capF([-0.004, 0.06, -0.104], [-0.016, -0.01, -0.114], 0.007, 0.004)]);
  const band: F = (x, y, z) => {
    const d = S.s0(x, y, z);
    return Math.max(d - 0.006, -d - 0.001, Math.abs(y - 0.064) - 0.011, z + 0.01);
  };
  rast(H.hd, H.box, H.L((x, y, z) => Math.min(f(x, y, z), knot(x, y, z), band(x, y, z))), (x, y, z, n) => {
    const q = H.loc(x, y, z);
    const c = tone(R, n, 0.04);
    if (Math.abs(q[1] - 0.062) > 0.017 && q[2] > -0.01) return lit(R, c); // the hemmed edges
    return frac((q[0] + q[2]) / (3 * H.hv)) < 0.25 ? shd(R, c) : c;
  }, flOf);
}
/** an eyepatch over the right socket, its strap round the skull */
function patchB(X: Ctx, R: Ramp) {
  const H = X.H, S = H.S;
  const e = S.eye[1];
  const pc: V = add(e, [0, 0.004, 0.026]);
  const patch = ellF(pc, [0.026, 0.022, 0.01], [0.1, 0, 0]);
  const p1: V = [0.06, 0.15, 0.0], p2: V = [0.01, 0.06, -0.1];
  const nP = nrm(cross(sub(p1, e), sub(p2, e)));
  const strap: F = (x, y, z) => {
    const d = S.s0(x, y, z);
    return Math.max(d - 0.006, -d - 0.001, Math.abs(dot(sub([x, y, z], e), nP)) - 0.0055);
  };
  rast(H.hd, H.box, H.L((x, y, z) => Math.min(patch(x, y, z), strap(x, y, z))), (x, y, z, n) => {
    const q = H.loc(x, y, z);
    if (patch(q[0], q[1], q[2]) < 0.001) {
      const r = Math.hypot((q[0] - pc[0]) / 0.026, (q[1] - pc[1]) / 0.022);
      return r > 0.8 ? (dash(Math.atan2(q[0] - pc[0], q[1] - pc[1]) * 0.03, H.hv) ? R.hi : R.sh) : leaC(R, n, q, H.hv);
    }
    return tone(R, n, 0.1);
  }, flOf);
}
/** a handlebar moustache under the nose, combed strands curling up at the tips */
function moustache(X: Ctx, R: Ramp) {
  const H = X.H;
  const ls = [1, -1].map((s) => loft([[s * 0.002, 0.02, 0.104], [s * 0.026, 0.012, 0.1], [s * 0.05, 0.012, 0.086], [s * 0.066, 0.03, 0.072], [s * 0.06, 0.044, 0.07]], (t) => lerp(0.012, 0.003, t * t), (t) => lerp(0.01, 0.003, t), { n: 2.2, N: 28, ref: [0, 0, 1] }));
  rast(H.hd, H.box, H.L((x, y, z) => Math.min(ls[0].f(x, y, z), ls[1].f(x, y, z))), (x, y, z, n) => {
    const q = H.loc(x, y, z);
    const L = q[0] > 0 ? ls[0] : ls[1];
    const [t, u] = L.at(q[0], q[1], q[2]);
    const c = tone(R, n, 0.1);
    return frac(u / (1.6 * H.hv) + t * 2) < 0.34 ? shd(R, c) : t > 0.85 ? lit(R, c) : c;
  }, flOf);
}
/** braided pigtails hanging from under the hat, tied with ribbon bows */
function pigtails(X: Ctx, hair: Ramp, rib: Ramp) {
  const H = X.H;
  for (const s of [1, -1]) {
    const pts: V[] = [[s * 0.066, 0.1, -0.04], [s * 0.084, 0.04, -0.05], [s * 0.092, -0.04, -0.03], [s * 0.098, -0.13, -0.006]];
    const L = loft(pts, (t) => lerp(0.02, 0.014, t), (t) => lerp(0.017, 0.012, t), { n: 2, N: 28, ref: [1, 0, 0] });
    const len = 0.25;
    const braid: F = (x, y, z) => {
      const [t, u, v] = L.at(x, y, z);
      return L.f(x, y, z) - 0.0035 * Math.cos((t * len) / 0.018 * Math.PI * 2 + (u > 0 ? 0 : Math.PI)) * (v > -0.01 ? 1 : 0.5);
    };
    const tip = add(pts[3], [s * 0.004, -0.03, 0.004]);
    const tuft = Un(0.004, [capF(pts[3], tip, 0.011, 0.016), ellF(add(tip, [0, -0.008, 0]), [0.016, 0.012, 0.014])]);
    const bowc = add(pts[3], [0, 0.004, 0.004]);
    const bow = Un(0.002, [ellF(add(bowc, [s * 0.016, 0.004, 0.006]), [0.014, 0.01, 0.006]), ellF(add(bowc, [-s * 0.012, 0.004, 0.008]), [0.013, 0.009, 0.006]), ellF(bowc, [0.017, 0.009, 0.017])]);
    rast(H.hd, H.box, H.L((x, y, z) => Math.min(braid(x, y, z), tuft(x, y, z), bow(x, y, z))), (x, y, z, n) => {
      const q = H.loc(x, y, z);
      if (bow(q[0], q[1], q[2]) < 0.001) return frac(q[1] / (2 * H.hv)) < 0.5 ? tone(rib, n, 0.15) : shd(rib, tone(rib, n, 0.15));
      const [t, u] = L.at(q[0], q[1], q[2]);
      const c = tone(hair, n, 0.08);
      if (tuft(q[0], q[1], q[2]) < 0.001 && q[1] < pts[3][1] - 0.006) return frac(q[0] / (1.5 * H.hv)) < 0.34 ? shd(hair, c) : c;
      const ph = frac((t * len) / 0.018 + (u > 0 ? 0 : 0.5));
      return ph < 0.18 ? shd(hair, c) : ph > 0.55 && ph < 0.7 ? lit(hair, c) : c;
    }, flOf);
  }
}
/** a bandolier of cartridges from the left shoulder to the right hip */
function bandolier(X: Ctx, R: Ramp, M: Ramp) {
  const { J, E } = X;
  const fs = X.fine();
  const a: V = [0.1 * J.b, J.S[1] + 0.02, J.S[2]], b: V = [-0.13 * J.b, J.W[1] - 0.04, J.W[2]];
  const dir = nrm(sub(b, a));
  const nP = nrm(cross(dir, [0, 0, 1]));
  const strap: F = (x, y, z) => {
    const e = E.T(x, y, z);
    return Math.max(e - 0.05, 0.03 - e, Math.abs(dot(sub([x, y, z], a), nP)) - 0.024);
  };
  rast(fs, X.tbox, strap, (x, y, z, n) => {
    const p: V = [x, y, z];
    const c = leaC(R, n, p, HVS);
    return Math.abs(Math.abs(dot(sub(p, a), nP)) - 0.019) < HVS * 0.6 ? (dash(dot(p, dir), HVS) ? lit(R, c) : shd(R, c)) : c;
  }, flOf);
  const rounds: F[] = [], tips: F[] = [];
  const side = nrm(cross(nP, [0, 0, 1])) as V;
  void side;
  for (let t = 0.12; t < 0.9; t += 0.06) {
    const p = L3(a, b, t);
    const z = frontZ(E.T, p[0], p[1], -0.05) + 0.004;
    const c: V = [p[0], p[1], z];
    rounds.push(capF(add(c, mul(nP, -0.017)), add(c, mul(nP, 0.012)), 0.0062, 0.0062));
    tips.push(ellF(add(c, mul(nP, 0.018)), [0.0064, 0.0064, 0.0064]));
  }
  const RU = Un(0, rounds), TU = Un(0, tips);
  rast(fs, X.tbox, (x, y, z) => Math.min(RU(x, y, z), TU(x, y, z)), (x, y, z, n) => (TU(x, y, z) < 0.001 ? tone(IRONR, n, 0.2) : frac(dot([x, y, z], nP) / (3 * HVS)) < 0.2 ? shd(M, tone(M, n, 0.15)) : tone(M, n, 0.15)), (c) => (METALS.has(c) ? METAL : 0));
}
/** the sandboard the riders surf on: planked wood, a painted stripe, metal rails, a kicked nose and
 *  tail, rivets and leather toe straps */
function sandboard(X: Ctx, o: { W: Ramp; trim: Ramp; stripe: Ramp }) {
  const J = X.J, top = J.lift;
  const BDV = 1 / 48;
  const bp = X.rb.p('board', undefined, [0, 0, 0], BDV);
  const hw = 0.17, hl = 0.68, th = 0.044;
  const kick = (z: number) => 0.1 * sstep(0.42, 0.68, Math.abs(z)) ** 2;
  const plan = (x: number, z: number) => (Math.pow(Math.pow(Math.abs(x) / hw, 6) + Math.pow(Math.abs(z) / hl, 6), 1 / 6) - 1) * hw;
  const f: F = (x, y, z) => Math.max(plan(x, z), Math.abs(y - (top - th / 2 + kick(z))) - th / 2);
  const box: Box = [[-0.22, 0, -0.74], [0.22, top + 0.14, 0.74]];
  rast(bp, box, f, (x, y, z, n) => {
    const e = -plan(x, z);
    const c = tone(o.W, n, 0.06);
    if (e < BDV * 1.1) return tone(o.trim, n, 0.2); // the rails
    if (n[1] < -0.5) return frac(z / (6 * BDV)) < 0.17 ? shd(o.W, c) : lit(o.W, c); // the waxed underside
    if (Math.abs(x) < 0.034 && Math.abs(z) < 0.5) return Math.abs(x) > 0.022 ? o.stripe.dk : tone(o.stripe, n, 0.1);
    if (frac((x + 0.0) / (5 * BDV)) < 0.2) return shd(o.W, c); // plank seams
    if (Math.abs(Math.abs(z) - 0.52) < BDV * 0.6 || (Math.abs(Math.abs(z) - 0.46) < BDV * 1.1 && frac(x / (4 * BDV)) < 0.5)) return tone(IRONR, n, 0.2); // the cross bands and rivets
    return Math.abs(frac(x / (5 * BDV)) - 0.6) < 0.12 ? lit(o.W, c) : c; // grain along each plank
  }, (c) => (METALS.has(c) ? METAL : 0));
  for (const s of [1, -1]) {
    const As = fx(J.A, s);
    const zc = As[2] + 0.1;
    const pts: V[] = [[As[0] - 0.06, top, zc], [As[0] - 0.045, top + 0.06, zc], [As[0] + 0.045, top + 0.06, zc], [As[0] + 0.06, top, zc]];
    const L = loft(pts, () => 0.016, () => 0.0075, { n: 3, N: 20, ref: [0, 0, 1] });
    rast(bp, box, L.f, (x, y, z, n) => (Math.abs(x - As[0]) < 0.01 ? tone(o.trim, n, 0.2) : leaC(LEA_DK, n, [x, y, z])), (c) => (METALS.has(c) ? METAL : 0));
  }
}

// ====================================================================== props
/** a seeded generator (mulberry32) for the twig layouts */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** a point on the loft's Catmull-Rom curve and the loft's frame there (to place things on a loft) */
function crv(pts: V[], t: number, ref: V): { p: V; T: V; S: V; U: V } {
  const P = (k: number) => pts[clamp(k, 0, pts.length - 1)];
  const at = (tt: number): V => {
    const g = clamp(tt, 0, 1) * (pts.length - 1);
    const k = Math.min(pts.length - 2, Math.floor(g)), u = g - k;
    const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
    const cr = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u * u * u);
    return [cr(0), cr(1), cr(2)];
  };
  const p = at(t), T = nrm(sub(at(t + 0.01), at(t - 0.01)));
  const S = nrm(sub(ref, mul(T, dot(ref, T))));
  return { p, T, S, U: cross(T, S) };
}
/** a twisted three-strand rope along pts: the lay spirals, each strand lit on its crown */
function rope(sc: Sc, pts: V[], r: number, R: Ramp, flag: number | ((c: number) => number) = 0) {
  const L = loft(pts, () => r, () => r, { n: 2, N: Math.max(24, pts.length * 6), ref: [0, 0, 1] });
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i], pts[i - 1]));
  rast(sc, bbox(pts, r + 0.02), L.f, (x, y, z, n) => {
    const [t, u, v] = L.at(x, y, z);
    const ph = frac(3 * ((t * len) / (r * 7) + Math.atan2(v, u) / (2 * Math.PI)));
    const c = tone(R, n, 0.08);
    return ph < 0.2 ? shd(R, c) : ph > 0.45 && ph < 0.62 ? lit(R, c) : c;
  }, flag);
}
/** a lumpy organic ball (dung, clods) */
const lumpF = (c: V, r: number, sd: number): F => (x, y, z) => {
  const n = Math.sin(x * 61 + sd) * Math.sin(y * 57 + sd * 1.7) * Math.sin(z * 67 + sd * 2.3) + 0.5 * Math.sin((x + z) * 131 + sd) * Math.sin(y * 119 - sd);
  return Math.hypot(x - c[0], y - c[1], z - c[2]) - r * (1 + 0.09 * n);
};
/** dung: lumpy plane tones with straw fibres pressed in along the grid */
function dungC(n: V, p: V, vs: number): number {
  const c = tone(DUNG, n, 0.04);
  const k = 4 * vs, cx = Math.floor(p[0] / k), cy = Math.floor(p[1] / k), cz = Math.floor(p[2] / k);
  const h = ihash(cx, cy, cz);
  if (h > 0.8) {
    const ax = h > 0.93 ? 0 : h > 0.86 ? 1 : 2;
    const o1 = frac(p[(ax + 1) % 3] / k), o2 = frac(p[(ax + 2) % 3] / k);
    if (Math.abs(o1 - 0.5) < 0.2 && Math.abs(o2 - 0.5) < 0.2) return tone(STRAW, n, 0.1);
  }
  return frac((p[1] + 0.4 * p[0]) / (3 * vs)) < 0.2 ? shd(DUNG, c) : c;
}
/** a housefly at a third of an inch to the voxel: thorax, a banded abdomen, a head with big red
 *  compound eyes, two veined glassy wings swept back */
function flyInto(sc: Sc, c: V, yaw: number, s = 1.5) {
  const fw: V = [Math.sin(yaw), 0, Math.cos(yaw)], sd: V = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const P = (f: number, u: number, r: number): V => add(c, add(mul(fw, f * s), add([0, u * s, 0], mul(sd, r * s))));
  const rr = (a: number, b: number, d: number): V => [a * s, b * s, d * s];
  const body = Un(0.002 * s, [ellF(P(0, 0, 0), rr(0.005, 0.0048, 0.0056), [0, yaw, 0]), ellF(P(-0.0095, -0.0006, 0), rr(0.0056, 0.0046, 0.0078), [0.1, yaw, 0]), ellF(P(0.0074, -0.0004, 0), rr(0.0048, 0.0042, 0.0036), [0, yaw, 0])]);
  const eyes = Un(0, [ellF(P(0.0082, 0.0012, 0.0034), rr(0.003, 0.0034, 0.003)), ellF(P(0.0082, 0.0012, -0.0034), rr(0.003, 0.0034, 0.003))]);
  const wings = [1, -1].map((k) => ellF(P(-0.007, 0.0052, k * 0.0058), rr(0.0042, 0.0016, 0.0098), [0.18, yaw - k * 0.42, k * 0.12]));
  const WF = Un(0, wings);
  rast(sc, boxAround(c, 0.04 * s), (x, y, z) => Math.min(body(x, y, z), eyes(x, y, z), WF(x, y, z)), (x, y, z, n) => {
    if (eyes(x, y, z) < 0.0005) return n[1] > 0.3 ? 0xd85a40 : FLYEYE;
    if (WF(x, y, z) < 0.0005 && body(x, y, z) > 0.0005) return frac((x * sd[0] + z * sd[2] + y) / 0.004) < 0.3 ? WING_V : WING;
    const f = dot(sub([x, y, z], c), fw) / s;
    if (f < -0.006) return frac(f / 0.0036) < 0.4 ? FLY.dk : tone(F_GRY, n, -0.1); // the banded abdomen
    return tone(FLY, n, 0.15);
  });
}
/** the mariachi's guitar slung across the belly: a figure-eight body in spruce and rosewood with
 *  ivory binding, a rosette round the sound hole, the bridge, frets, inlays, strings, a slotted
 *  headstock with tuning pegs */
function guitar(X: Ctx, o: { top: Ramp; side: Ramp; trim: Ramp; peg: Ramp; big?: boolean }) {
  const { J, E } = X;
  const k = o.big ? 1.16 : 1, gv = 1 / 90;
  const A = nrm([0.6, 0.8, 0.0]), Nn: V = [0, 0, 1], Bv = nrm(cross(Nn, A));
  const fz = frontZ(E.T, -0.08, J.W[1], 0);
  const c: V = [-0.1, J.W[1] - 0.02, fz + 0.058 * k];
  const P = (s: number, w: number, d: number): V => add(c, add(mul(A, s), add(mul(Bv, w), mul(Nn, d))));
  const lc = (p: V) => {
    const d = sub(p, c);
    return [dot(d, A), dot(d, Bv), dot(d, Nn)] as V;
  };
  const outline = (s: number, w: number) => smin(Math.hypot(s, w) - 0.17 * k, Math.hypot(s - 0.2 * k, w) - 0.13 * k, 0.028 * k);
  const body: F = (x, y, z) => {
    const q = lc([x, y, z]);
    return smax(outline(q[0], q[1]), Math.abs(q[2]) - 0.046 * k, 0.008);
  };
  const neck = slab(P(0.29 * k, 0, 0.03 * k), P(0.69 * k, 0, 0.03 * k), Nn, () => 0.016 * k, (t) => lerp(0.026, 0.021, t) * k, 3);
  const head = slab(P(0.69 * k, 0, 0.026 * k), P(0.86 * k, 0, 0.014 * k), Nn, () => 0.0085 * k, (t) => lerp(0.03, 0.034, t) * k, 5);
  const bridge = slab(P(-0.085 * k, -0.052 * k, 0.05 * k), P(-0.085 * k, 0.052 * k, 0.05 * k), A, () => 0.011, () => 0.007, 3);
  const pegs: F[] = [];
  for (let i = 0; i < 3; i++)
    for (const sg of [1, -1]) {
      const s = (0.73 + i * 0.05) * k;
      pegs.push(capF(P(s, sg * 0.028 * k, 0.012 * k), P(s, sg * 0.05 * k, 0.012 * k), 0.0045, 0.0045), ellF(P(s, sg * 0.056 * k, 0.012 * k), [0.0085, 0.0085, 0.006]));
    }
  const PG = Un(0, pegs);
  const holeC = P(0.17 * k, 0, 0);
  const box = boxAround(P(0.33 * k, 0, 0), 0.62 * k);
  const gp = X.rb.p('guitar', 'torso', c, gv);
  const Lsc = 0.775 * k, nut = 0.69 * k;
  const frets: number[] = [];
  for (let n = 1; n <= 14; n++) frets.push(nut - Lsc * (1 - Math.pow(2, -n / 12)));
  rast(gp, box, (x, y, z) => Math.min(body(x, y, z), neck(x, y, z), head(x, y, z), bridge(x, y, z), PG(x, y, z)), (x, y, z, n) => {
    const q = lc([x, y, z]);
    const [s, w, d] = q;
    if (PG(x, y, z) < 0.001 && head(x, y, z) > 0.001) return tone(o.peg, n, 0.2);
    if (bridge(x, y, z) < 0.001 && body(x, y, z) > 0.0005) return d > 0.055 * k ? IVR.lt : tone(ROSEW, n, 0.1);
    if (head(x, y, z) < 0.001 && neck(x, y, z) > 0.001) {
      if (d > 0.012 * k && s > 0.715 * k && s < 0.85 * k && Math.abs(Math.abs(w) - 0.013 * k) < 0.0055) return BLK; // the slots
      return Math.abs(Math.abs(w) - 0.031 * k) < gv ? o.trim.lt : tone(o.side, n, 0.05);
    }
    if (neck(x, y, z) < 0.001 && body(x, y, z) > 0.001) {
      if (d < 0.04 * k) return tone(o.side, n, 0.06); // the neck's back
      if (frets.some((f) => Math.abs(s - f) < gv * 0.55)) return SILV.lt;
      if (Math.abs(s - nut) < gv) return IVR.base;
      for (const fi of [4, 6, 8]) if (Math.hypot(s - (frets[fi] + frets[fi - 1]) / 2, w) < 0.005) return IVR.lt; // the inlays
      for (let i = 0; i < 6; i++) if (Math.abs(w - (i - 2.5) * 0.0072 * k) < gv * 0.4) return SILV.hi; // the strings
      return tone(ROSEW, n, 0.0);
    }
    // the body
    if (Math.abs(d) < 0.04 * k) return frac(d / (2 * gv)) < 0.5 ? tone(o.side, n, 0.05) : shd(o.side, tone(o.side, n, 0.05)); // the ribs (sides)
    if (d < 0) return Math.abs(w) < gv ? o.trim.base : frac(y / (4 * gv)) < 0.25 ? shd(o.side, tone(o.side, n, 0.0)) : tone(o.side, n, 0.0);
    const e = -outline(s, w);
    if (e < gv * 1.1) return o.trim.lt; // the binding
    if (e < gv * 2.2) return frac((s + w) / (2 * gv)) < 0.5 ? BLK : o.trim.base; // the purfling
    const hr = Math.hypot(...sub([x, y, z], holeC).slice(0, 2) as [number, number]);
    void hr;
    const rh = Math.hypot(s - 0.17 * k, w);
    if (rh < 0.04 * k) return BLK; // the sound hole
    if (rh < 0.056 * k) return frac(Math.atan2(w, s - 0.17 * k) * 6) < 0.5 !== rh > 0.048 * k ? o.trim.base : ROSEW.base; // the rosette
    if (s > -0.08 * k && s < nut) for (let i = 0; i < 6; i++) if (Math.abs(w - (i - 2.5) * 0.0072 * k * (1 + Math.max(0, -s) * 0.6)) < gv * 0.4) return SILV.hi;
    if (s < -0.1 * k && s > -0.14 * k && Math.abs(w) < 0.06 * k) return frac(w / (2 * gv)) < 0.5 ? tone(o.top, n, 0) : shd(o.top, tone(o.top, n, 0)); // the pick wear
    return frac(y / (3 * gv)) < 0.2 ? shd(o.top, tone(o.top, n, 0.04)) : tone(o.top, n, 0.04); // spruce grain
  }, (cc) => (METALS.has(cc) ? METAL : 0));
  carve(gp, box, capF(P(0.17 * k, 0, 0.018 * k), P(0.17 * k, 0, 0.1 * k), 0.04 * k, 0.04 * k));
  // a woven strap from the heel round the back of the neck to the tail
  const st: V[] = [P(0.3 * k, 0.03, -0.02), [0.13, J.S[1] + 0.02, J.S[2] + 0.02], [0.02, J.NB[1] + 0.03, J.NB[2] - 0.08], [-0.15, J.S[1] - 0.06, J.S[2] - 0.08], [-0.22, J.W[1] + 0.06, -0.08], P(-0.17 * k, -0.02, -0.03)];
  const SL = loft(st, () => 0.017, () => 0.0055, { n: 3, N: 40, ref: [0, 1, 0] });
  rast(gp, bbox(st, 0.04), (x, y, z) => Math.max(SL.f(x, y, z), -E.T(x, y, z) + 0.006 - 0.02), (x, y, z, n) => {
    const [t, u] = SL.at(x, y, z);
    const c2 = tone(RED, n, 0.05);
    if (Math.abs(u) > 0.013) return tone(SUN, n, 0.05);
    return frac(t * 40 + (u > 0 ? 0.5 : 0)) < 0.5 ? c2 : tone(TEAL, n, 0.05);
  }, flOf);
}
/** the lasso: coils of twisted rope hanging from the right fist and the open loop with its honda
 *  (the loop sways on its own part) */
function lassoB(X: Ctx, R: Ramp) {
  const a = armJ(X.J, -1);
  const D = nrm(sub(a.Wr, a.E));
  const g = add(a.Wr, mul(D, 0.074));
  const lp = X.rb.p('lasso', 'fore_r', g, 1 / 110);
  const Fw = nrm(sub(nrm([-0.35, 0, 1]), mul(D, dot(nrm([-0.35, 0, 1]), D))));
  for (let i = 0; i < 2; i++) {
    const pts: V[] = [];
    const c = add(g, add(mul(D, 0.15 + 0.012 * i), add(mul(Fw, 0.012 * i), [-0.012 * i, 0, 0])));
    for (let k = 0; k <= 16; k++) {
      const th = (k / 16) * Math.PI * 2;
      pts.push(add(c, add(mul(D, -Math.cos(th) * (0.15 + 0.012 * i) + 0.008 * Math.sin(th * 3)), mul(Fw, Math.sin(th) * (0.085 - 0.01 * i)))));
    }
    rope(lp, pts, 0.0085, R);
  }
  // the loop: a spoke from the fist to the honda, then the noose
  const lo = X.rb.p('bandage1', 'lasso', g, 1 / 110);
  const hon = add(g, add(mul(D, 0.2), [-0.04, 0, 0.02]));
  const Lx = nrm(cross(D, Fw));
  const cL = add(hon, add(mul(D, 0.25), mul(Lx, -0.06)));
  const pts: V[] = [g, add(g, add(mul(D, 0.1), [-0.02, 0, 0.012])), hon];
  for (let k = 0; k <= 22; k++) {
    const th = (k / 22) * Math.PI * 2;
    const r = 0.25 + 0.015 * Math.sin(th * 2 + 0.7);
    pts.push(add(cL, add(mul(D, -Math.cos(th) * r), add(mul(Lx, Math.sin(th) * r * 0.92), mul(Fw, 0.03 * Math.sin(th))))));
  }
  rope(lo, pts, 0.0085, R);
  rast(lo, boxAround(hon, 0.05), ringF(hon, Fw, 0.016, 0.0075), (_x, _y, _z, n) => shd(R, tone(R, n, 0.1)));
  const ga = nrm(sub(Fw, mul(D, dot(Fw, D))));
  fistOn(X, -1, g, ga);
}
/** the tumbleweed: a hollow ball of branching dry twigs round the bandit's middle (it spins when he
 *  hides); arcs of stems with forks and bleached tips */
function tumbleweed(X: Ctx, o: { R: number; seed: number; skulls?: boolean }) {
  const J = X.J;
  const tv = 1 / 64;
  const c: V = [0, J.P[1] - 0.03, J.P[2] - 0.01];
  const wp = X.rb.p('weed', 'pelvis', c, tv);
  const rnd = rng(o.seed);
  const twig = (pts: V[], r0: number) => {
    const segs: F[] = [];
    for (let k = 0; k + 1 < pts.length; k++) segs.push(capF(pts[k], pts[k + 1], lerp(r0, r0 * 0.85, k / pts.length), lerp(r0, r0 * 0.85, (k + 1) / pts.length)));
    const U = Un(0, segs);
    const tip = pts[pts.length - 1];
    rast(wp, bbox(pts, r0 + 0.02), U, (x, y, z, n) => {
      const d = Math.hypot(x - tip[0], y - tip[1], z - tip[2]);
      const cc = tone(TWIG, n, 0.06);
      if (d < 0.02) return lit(TWIG, cc);
      return frac((x + y + z) / (3 * tv)) < 0.2 ? shd(TWIG, cc) : cc;
    });
  };
  const onShell = (p: V, r: number): V => {
    const d = sub(p, c);
    const k = r / Math.hypot(d[0], d[1] / 0.86, d[2]);
    return add(c, mul(d, k));
  };
  for (let i = 0; i < 15; i++) {
    let p = onShell(add(c, [rnd() * 2 - 1, (rnd() * 2 - 1) * 0.86, rnd() * 2 - 1]), o.R * (0.8 + 0.2 * rnd()));
    let dir = nrm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
    const pts: V[] = [p];
    for (let k = 0; k < 12; k++) {
      const out = nrm(sub(p, c));
      const tg = nrm(sub(dir, mul(out, dot(dir, out))));
      const sd = cross(out, tg);
      const turn = (rnd() - 0.5) * 2.1;
      dir = nrm(add(mul(tg, Math.cos(turn)), mul(sd, Math.sin(turn))));
      p = onShell(add(p, mul(dir, 0.045)), o.R * (0.8 + 0.2 * rnd()));
      pts.push(p);
      if (k & 1 && rnd() < 0.5) {
        const sp = nrm(add(mul(sd, rnd() < 0.5 ? 1 : -1), mul(dir, 0.4)));
        twig([p, add(p, add(mul(sp, 0.03), mul(out, (rnd() - 0.5) * 0.02)))], 0.0104);
      }
    }
    for (let k = 0; k + 3 < pts.length; k += 3) twig(pts.slice(k, k + 4), 0.0128 - k * 0.0002);
  }
}
/** a bundle of dynamite strapped on the chest: paper-wrapped sticks with crimped ends and a label
 *  band, two twine lashings; the fuse curls up over the left collarbone to a fizzing spark */
function dynamite(X: Ctx, o: { n: number; y?: number }) {
  const { J, E } = X;
  const bp = X.rb.p('bomb', 'torso', J.C, HVS);
  const yc = o.y ?? J.C[1] - 0.075;
  const sticks: F[] = [];
  const tops: V[] = [];
  for (let i = 0; i < o.n; i++) {
    const x = 0.035 + (i - (o.n - 1) / 2) * 0.031;
    const z = frontZ(E.T, x, yc, -0.04) + 0.017;
    const a: V = [x, yc - 0.085, z - 0.004], b: V = [x + 0.004, yc + 0.085, z];
    sticks.push(capF(a, b, 0.0148, 0.0148));
    tops.push(b);
  }
  const SU = Un(0, sticks);
  const wraps: F = (x, y, z) => Math.max(SU(x, y, z) - 0.0042, Math.min(Math.abs(y - yc - 0.05), Math.abs(y - yc + 0.05)) - 0.0062);
  const box: Box = [[-0.15, yc - 0.12, J.C[2] - 0.05], [0.2, yc + 0.12, 0.3]];
  rast(bp, box, (x, y, z) => Math.min(SU(x, y, z), wraps(x, y, z)), (x, y, z, n) => {
    if (wraps(x, y, z) < 0.0005 && SU(x, y, z) > 0.0005) return frac((x + y) / (2 * HVS)) < 0.5 ? tone(ROPE, n, 0.1) : shd(ROPE, tone(ROPE, n, 0.1));
    const c = tone(DYN, n, 0.06);
    const dy = Math.abs(y - yc);
    if (dy > 0.072) return frac(Math.atan2(x, z) * 6) < 0.5 ? tone(CANV, n, 0.1) : shd(CANV, tone(CANV, n, 0.1)); // crimped paper ends
    if (dy < 0.024 && n[2] > 0.2) {
      if (dy > 0.019) return DYN.dk;
      return Math.abs(y - yc) < 0.006 && frac(x / (2 * HVS)) < 0.5 ? DYN.sh : tone(CANV, n, 0.15); // the label band
    }
    return n[0] < -0.75 && frac(y / (6 * HVS)) < 0.5 ? lit(DYN, c) : c; // the paper seam
  }, flOf);
  // the fuse on its own part: a waxed cord with a burnt end and a spark
  const mid = tops[Math.floor(o.n / 2)];
  const fp = X.rb.p('fuse', 'torso', mid, GVS);
  const pts: V[] = [mid, add(mid, [0.012, 0.05, 0.006]), add(mid, [0.05, 0.11, -0.004]), add(mid, [0.09, 0.15, -0.02]), add(mid, [0.11, 0.2, -0.016])];
  const FL = loft(pts, () => 0.0042, () => 0.0042, { n: 2, N: 30, ref: [0, 0, 1] });
  rast(fp, bbox(pts, 0.02), FL.f, (x, y, z, n) => {
    const [t] = FL.at(x, y, z);
    if (t > 0.93) return BLK;
    return frac(t * 40) < 0.5 ? tone(ROPE, n, 0.1) : shd(ROPE, tone(ROPE, n, 0.1));
  });
  const tip = add(pts[4], [0.004, 0.012, 0.0]);
  const rays: F[] = [ellF(tip, [0.0075, 0.0075, 0.0075])];
  for (let k = 0; k < 7; k++) {
    const th = (k / 7) * Math.PI * 2, ph = k & 1 ? 0.5 : -0.3;
    const d: V = [Math.cos(th) * Math.cos(ph), Math.sin(ph) + 0.4, Math.sin(th) * Math.cos(ph)];
    rays.push(capF(tip, add(tip, mul(nrm(d), 0.018 + 0.008 * (k % 3))), 0.0028, 0.0012));
  }
  rast(fp, boxAround(tip, 0.04), Un(0.002, rays), (x, y, z) => {
    const r = Math.hypot(x - tip[0], y - tip[1], z - tip[2]);
    return r < 0.005 ? SPARK.core : r < 0.012 ? SPARK.hi : SPARK.base;
  }, GLOW);
  X.rb.sk('fuse_tip', 'fuse', tip);
}
/** a leather satchel on the hip: a stitched flap with a buckled strap, more sticks poking out */
function satchel(X: Ctx, s: number) {
  const { J } = X;
  const c: V = [s * 0.2 * J.b, J.P[1] - 0.02, J.P[2] + 0.01];
  const sp = X.rb.p('sack', 'pelvis', c, HVS);
  const bag = boxF(c, [0.036, 0.06, 0.07], 0.022);
  const flap: F = (x, y, z) => Math.max(boxF(add(c, [s * 0.006, 0.026, 0]), [0.036, 0.04, 0.074], 0.022)(x, y, z), -((x - c[0]) * s) - 0.002, c[1] + 0.0 - y);
  const strap = boxF(add(c, [s * 0.043, 0.0, 0]), [0.004, 0.05, 0.012], 0.003);
  const sticks = Un(0, [capF(add(c, [0, 0.0, -0.03]), add(c, [-s * 0.004, 0.1, -0.034]), 0.0145, 0.0145), capF(add(c, [0, 0.0, -0.002]), add(c, [0.0, 0.088, -0.004]), 0.0145, 0.0145)]);
  const all: F = (x, y, z) => Math.min(bag(x, y, z), flap(x, y, z), strap(x, y, z), sticks(x, y, z));
  rast(sp, boxAround(c, 0.16), all, (x, y, z, n) => {
    const p: V = [x, y, z];
    if (sticks(x, y, z) < 0.0005 && bag(x, y, z) > 0.0005 && flap(x, y, z) > 0.0005) return y > c[1] + 0.085 ? tone(CANV, n, 0.1) : tone(DYN, n, 0.06);
    if (strap(x, y, z) < 0.0005) return Math.abs(y - c[1] + 0.01) < 0.008 ? tone(BRASS, n, 0.2) : tone(LEA_DK, n, 0.1);
    const c2 = leaC(LEA, n, p, HVS);
    if (flap(x, y, z) < 0.0008) {
      const e = Math.min(0.07 - Math.abs(z - c[2]), y - c[1]);
      return e < HVS * 1.2 ? (dash(z + y, HVS) ? lit(LEA, c2) : shd(LEA, c2)) : c2;
    }
    return Math.abs(Math.abs(z - c[2]) - 0.058) < HVS * 0.6 ? shd(LEA, c2) : c2;
  }, (cc) => (METALS.has(cc) ? METAL : 0));
}
/** a powder keg strapped on the back: bulging staves, iron hoops, a planked lid with a bung and fuse */
function keg(X: Ctx) {
  const J = X.J;
  const c: V = [0, J.C[1] - 0.03, J.C[2] - 0.215];
  const kp = X.rb.p('bomb_keg', 'torso', c);
  const h = 0.19;
  const rY = (y: number) => 0.112 + 0.022 * (1 - ((y - c[1]) / h) ** 2);
  const hoops = [-0.15, -0.07, 0.07, 0.15];
  const f: F = (x, y, z) => {
    const dy = y - c[1];
    const r = Math.hypot(x - c[0], z - c[2]);
    const hb = hoops.some((hy) => Math.abs(dy - hy) < 0.013) ? 0.006 : 0;
    return Math.max(r - rY(y) - hb, Math.abs(dy) - h);
  };
  rast(kp, boxAround(c, 0.24), f, (x, y, z, n) => {
    const dy = y - c[1];
    if (hoops.some((hy) => Math.abs(dy - hy) < 0.013)) return tone(IRONR, n, 0.15);
    const a = Math.atan2(x - c[0], z - c[2]);
    const cc = tone(WAL, n, 0.06);
    if (dy > h - 0.012) {
      if (Math.hypot(x - c[0] - 0.04, z - c[2]) < 0.016) return BLK; // the bung
      return frac((x - c[0]) / (4 * VS)) < 0.25 ? shd(WAL, cc) : lit(WAL, cc);
    }
    return frac((a * 14) / (2 * Math.PI)) < 0.12 ? WAL.dk : frac(dy / (5 * VS)) < 0.2 ? shd(WAL, cc) : cc;
  }, (cc) => (METALS.has(cc) ? METAL : 0));
}
/** the cactus growing through the skeleton: a ribbed column up from the pelvis through the ribcage
 *  past the left collarbone, an arm out through the back ribs, a prickly-pear pad on the right
 *  shoulder; areoles with spine tufts on every rib, flowers at the tips */
function cactusB(X: Ctx, o: { blooms: number; big?: boolean }) {
  const J = X.J;
  const cv = 1 / 80;
  const cp = X.rb.p('cactus', 'torso', J.W, cv);
  const k = o.big ? 1.12 : 1;
  const NR = 10;
  const stem = (pts: V[], r0: number, r1: number) => {
    const L = loft(pts, (t) => lerp(r0, r1, t) * k, (t) => lerp(r0, r1, t) * k, { n: 2, N: 40, ref: [0, 0, 1] });
    const tip = pts[pts.length - 1];
    const cap = ellF(tip, [r1 * k, r1 * k * 0.9, r1 * k]);
    const f: F = (x, y, z) => {
      const [t, u, v] = L.at(x, y, z);
      const r = lerp(r0, r1, t) * k;
      const g = r * 0.13 * (0.5 - 0.5 * Math.cos(NR * Math.atan2(v, u)));
      return Math.min(L.f(x, y, z), cap(x, y, z)) + g;
    };
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i], pts[i - 1]));
    rast(cp, bbox(pts, r0 * k + 0.03), f, (x, y, z, n) => {
      const [t, u, v] = L.at(x, y, z);
      const th = Math.atan2(v, u), cr = Math.cos(NR * th);
      const c = tone(CACT, n, 0.06);
      const ri = Math.round((th * NR) / (2 * Math.PI));
      const row = frac((t * len) / 0.036 + (ri & 1 ? 0.5 : 0));
      if (cr > 0.86 && Math.abs(row - 0.5) < 0.16) return Math.abs(row - 0.5) < 0.07 ? AREO.hi : AREO.sh;
      if (cr < -0.55) return shd(CACT, shd(CACT, c));
      if (cr > 0.8) return lit(CACT, c);
      return frac((t * len) / (4 * cv)) < 0.2 && cr < 0.3 ? shd(CACT, c) : c;
    }, flOf);
    // spines from every other areole
    let row = 0;
    for (let s = 0.03; s < len - 0.02; s += 0.072, row++) {
      const t = s / len;
      const fr = crv(pts, t, [0, 0, 1]);
      const r = lerp(r0, r1, t) * k;
      for (let ri = row & 1; ri < NR; ri += 2) {
        const th = (ri / NR) * Math.PI * 2;
        const d = add(mul(fr.S, Math.cos(th)), mul(fr.U, Math.sin(th)));
        const p = add(fr.p, mul(d, r + 0.002));
        const q = add(p, mul(nrm(add(d, mul(fr.T, 0.5))), 0.02));
        rast(cp, boxAround(p, 0.03), capF(p, q, 0.006, 0.0032), (_x, _y, _z, n) => (n[1] > 0.3 ? AREO.hi : AREO.lt));
      }
    }
    return tip;
  };
  const C = J.C, S = J.S;
  const t1 = stem([[0.0, J.W[1] - 0.1, 0.0], [0.01, C[1] - 0.06, 0.03], [0.07, S[1] - 0.03, 0.035], [0.13, J.N[1] + 0.04, 0.0], [0.135, J.N[1] + 0.13, -0.01]], 0.05, 0.042);
  const t2 = stem([[-0.01, C[1] - 0.09, -0.0], [-0.1, C[1] - 0.1, -0.07], [-0.16, C[1] - 0.05, -0.13], [-0.17, S[1] + 0.07, -0.12]], 0.034, 0.03);
  // the prickly pear: two pads and a magenta fruit on the right shoulder
  const pad1c: V = [-0.13, S[1] + 0.07, 0.02], pad2c: V = add(pad1c, [-0.05, 0.1, -0.01]);
  const pads = [ellF(pad1c, [0.055, 0.07, 0.015], [0, 0.25, 0.35]), ellF(pad2c, [0.042, 0.055, 0.013], [0, 0.4, -0.25])];
  const fruit = ellF(add(pad2c, [0.025, 0.06, 0.0]), [0.014, 0.019, 0.014]);
  rast(cp, boxAround(pad1c, 0.2), Un(0.006, [...pads, fruit]), (x, y, z, n) => {
    if (fruit(x, y, z) < 0.001) return tone(F_PNK, n, 0.05);
    const c = tone(CACT, n, 0.1);
    const g = frac(x / 0.024 + Math.floor(y / 0.024) * 0.5), h = frac(y / 0.024);
    if (Math.hypot(g - 0.5, h - 0.5) < 0.16) return AREO.hi;
    return frac((x + y) / (3 * cv)) < 0.15 ? shd(CACT, c) : c;
  }, flOf);
  // flowers: cupped petals round a golden heart
  const bloom = (p: V, up: V, sc: number) => {
    const u = nrm(cross(up, [0, 0, 1])), w = cross(up, u);
    const pet: F[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const d = add(mul(u, Math.cos(a)), mul(w, Math.sin(a)));
      pet.push(capF(add(p, mul(d, 0.008 * sc)), add(p, add(mul(d, 0.03 * sc), mul(up, 0.022 * sc))), 0.0085 * sc, 0.011 * sc));
    }
    const PF = Un(0.003, pet), CF = ellF(add(p, mul(up, 0.01 * sc)), [0.011 * sc, 0.009 * sc, 0.011 * sc]);
    rast(cp, boxAround(p, 0.07 * sc), (x, y, z) => Math.min(PF(x, y, z), CF(x, y, z)), (x, y, z, n) => {
      if (CF(x, y, z) < 0.0008) return frac((x + z) / (2 * cv)) < 0.5 ? SUN.hi : SUN.base;
      const r = Math.hypot(x - p[0], y - p[1], z - p[2]) / sc;
      return r < 0.016 ? PETAL.sh : r < 0.026 ? tone(PETAL, n, 0.05) : lit(PETAL, tone(PETAL, n, 0.1));
    }, flOf);
  };
  bloom(add(t1, [0, 0.03, 0]), [0, 1, 0], 1.1);
  if (o.blooms > 1) bloom(add(t2, [0, 0.025, 0]), [0, 1, 0], 0.9);
  if (o.blooms > 2) bloom(add(pad2c, [-0.03, 0.05, 0.004]), nrm([-0.5, 1, 0]), 0.8);
}
/** a wooden clothespin pinching the nose shut */
function clothespin(X: Ctx) {
  const H = X.H;
  const prongs = [1, -1].map((s) => slab([s * 0.0085, 0.048, 0.098], [s * 0.012, 0.054, 0.165], [1, 0, 0], () => 0.004, () => 0.0075, 3));
  const spring = ringF([0, 0.051, 0.13], [1, 0, 0], 0.0075, 0.0028);
  rast(H.hd, H.box, H.L((x, y, z) => Math.min(prongs[0](x, y, z), prongs[1](x, y, z), spring(x, y, z))), (x, y, z, n) => {
    const q = H.loc(x, y, z);
    if (spring(q[0], q[1], q[2]) < 0.001) return tone(SILV, n, 0.2);
    return frac(q[2] / (3 * H.hv)) < 0.25 ? shd(SPRUCE, tone(SPRUCE, n, 0.1)) : tone(SPRUCE, n, 0.1);
  }, (c) => (METALS.has(c) ? METAL : 0));
}
/** King Dung's little gold crown, set at a rakish angle */
function crownB(X: Ctx): V {
  const H = X.H;
  const c0: V = [0.01, 0.165, -0.004];
  const hl = toLocal(c0, [-0.12, 0, 0.22]), hw = toWorld(c0, [-0.12, 0, 0.22]);
  const pts = 5;
  const f = (h: V) => {
    const r = Math.hypot(h[0] / 0.06, h[2] / 0.07);
    const a = Math.atan2(h[0], h[2]);
    const top = 0.03 + 0.032 * Math.pow(tri((a * pts) / (2 * Math.PI)), 3);
    return Math.max(Math.abs(r - 1) * 0.06 - 0.006, -h[1], h[1] - top);
  };
  const gems: V[] = [];
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2 + Math.PI / pts;
    gems.push([Math.sin(a) * 0.066, 0.016, Math.cos(a) * 0.076]);
  }
  const G = Un(0, gems.map((g) => ellF(g, [0.008, 0.008, 0.008])));
  const tips: F[] = [];
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    tips.push(ellF([Math.sin(a) * 0.06, 0.066, Math.cos(a) * 0.07], [0.0075, 0.0075, 0.0075]));
  }
  const T = Un(0, tips);
  const hp = X.rb.p('hat', 'head', H.wld(hw([0, 0, 0])), HVS);
  rast(hp, boxAround(H.wld(hw([0, 0.03, 0])), 0.13), H.L((qx, qy, qz) => {
    const h = hl(qx, qy, qz);
    return Math.min(f(h), G(h[0], h[1], h[2]), T(h[0], h[1], h[2]));
  }), (x, y, z, n) => {
    const h = hl(...H.loc(x, y, z));
    if (G(h[0], h[1], h[2]) < 0.001) return n[1] > 0.3 ? SETRED.hi : tone(SETRED, n, 0.2);
    const c = tone(GOLD, n, 0.2);
    if (h[1] < 0.007 || Math.abs(h[1] - 0.028) < 0.0035) return lit(GOLD, c);
    return c;
  }, (c) => (c === SETRED.hi || c === SETRED.lt || c === SETRED.base || c === SETRED.sh ? VF.SOLID | VF.EMISSIVE : METAL));
  return H.wld(hw([0, 0.066, 0]));
}
/** a loose bony fist holding nothing (the off hand) */
function fistEmpty(X: Ctx, s: number) {
  const a = armJ(X.J, s);
  const dn = nrm(sub(a.Wr, a.E));
  const g = add(a.Wr, mul(dn, 0.07));
  fistOn(X, s, g, nrm(sub([0, 0, 1], mul(dn, dn[2]))));
}
/** two little trophy skulls hanging on cords from the belt */
function trophies(X: Ctx) {
  const J = X.J, sc = 0.3;
  const bp = X.rb.get('belt');
  const S = skullSDF({});
  const G0: Glow = { core: BLK, hi: BLK, base: BLK, dk: BLK, sock: BLK };
  for (const [i, c] of ([[0, [0.17 * J.b, J.P[1] - 0.1, 0.05]], [1, [0.12 * J.b, J.P[1] - 0.13, 0.1]]] as [number, V][])) {
    const rot: V = [0.1, 0.5 - i * 0.3, 0.1];
    const lo = toLocal(c, rot);
    const f: F = (x, y, z) => {
      const q = mul(lo(x, y, z), 1 / sc);
      return Math.min(S.skull(q[0], q[1], q[2]), S.jaw(q[0], q[1], q[2]), S.teeth(q[0], q[1], q[2])) * sc;
    };
    const top: V = add(c, [0, 0.19 * sc, 0]);
    const cord = capF(top, [top[0] - 0.01, J.P[1] + 0.0, top[2] - 0.02], 0.003, 0.003);
    rast(bp, boxAround(c, 0.12), (x, y, z) => Math.min(f(x, y, z), cord(x, y, z)), (x, y, z, n) => {
      if (cord(x, y, z) < 0.001 && f(x, y, z) > 0.001) return tone(LEA_DK, n, 0.1);
      return skullC(S, mul(lo(x, y, z), 1 / sc), n, { G: G0, R: BONE_A }, HVS / sc);
    }, flOf);
  }
}
/** the dung skeleton's gear: a canvas loincloth on a rope belt, clods caked on the bare feet with the
 *  toe bones poking out, a dung ball in the right hand */
function dungKit(X: Ctx, alpha: boolean) {
  const { J, E } = X;
  // the loincloth and rope belt
  const belt = J.P[1] + 0.03;
  const rb2: F = (x, y, z) => {
    const e = E.P(x, y, z);
    return Math.max(Math.abs(y - belt) - 0.011, e - 0.03, 0.006 - e);
  };
  const flap = (sz: number): F => (x, y, z) => {
    const zf = sz > 0 ? frontZ(E.P, 0, belt, -0.012) : -frontZ((px, py, pz) => E.P(px, py, -pz), 0, belt, -0.012);
    const dy = belt - y;
    const torn = 0.02 * tri(x / 0.035 + (sz > 0 ? 0 : 0.4));
    return Math.max(Math.abs(z - zf - sz * (0.004 + 0.06 * Math.max(0, dy) * 0.4)) - 0.009, Math.abs(x) - (0.085 - 0.06 * clamp(dy / 0.24, 0, 1)), y - belt, belt - 0.23 + torn - y);
  };
  const ff = flap(1), fb = flap(-1);
  const wrap: F = (x, y, z) => {
    const e = E.P(x, y, z);
    return Math.max(e - 0.02, -e - 0.002, y - belt, belt - 0.06 - y + 0.015 * tri(Math.atan2(x, z) * 1.3));
  };
  rast(X.pel, X.pbox, (x, y, z) => Math.min(rb2(x, y, z), ff(x, y, z), fb(x, y, z), wrap(x, y, z)), (x, y, z, n) => {
    const p: V = [x, y, z];
    if (rb2(x, y, z) < 0.001) return frac(Math.atan2(x, z) * 9 + (y - belt) * 120) < 0.34 ? shd(ROPE, tone(ROPE, n, 0.1)) : tone(ROPE, n, 0.1);
    const c = clothC(CANV, n, p, 'plain');
    const dy = belt - y;
    if (dy > 0.19) return shd(CANV, c);
    if (Math.abs(x) < 0.06 && dy > 0.06 && dy < 0.15 && z > 0 && Math.abs(Math.abs(x) - 0.04) < VS * 0.6) return dash(y, VS) ? lit(CANV, c) : shd(CANV, c); // a patch's stitching
    return c;
  }, flOf);
  // a few clods stuck to the cloth
  const clods = [lumpF([0.06, belt - 0.05, 0.12], 0.024, 1), lumpF([-0.09, belt - 0.03, -0.11], 0.026, 2), lumpF([0.1, belt - 0.02, -0.04], 0.02, 3)];
  rast(X.pel, X.pbox, Un(0, clods), (x, y, z, n) => dungC(n, [x, y, z], VS), flOf);
  // the feet: dung clods shaped like feet, the toe bones showing
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const As = fx(J.A, s);
    const yaw = s * J.toe, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const at = (q: V): V => [As[0] + cy * q[0] + sy * q[2], J.lift + q[1], As[2] - sy * q[0] + cy * q[2]];
    const foot = loft([at([0, 0.08, -0.03]), at([0, 0.05, -0.04]), at([0, 0.04, 0.04]), at([0, 0.03, 0.12])], (t) => lerp(0.046, 0.036, t), (t) => lerp(0.05, 0.026, t), { n: 2.2, N: 24 });
    const lump = lumpF(at([0, 0.05, 0.03]), 0.07, 7 + i);
    const f: F = (x, y, z) => Math.max(foot.f(x, y, z) + 0.004 * Math.sin(x * 140) * Math.sin(z * 120 + i), J.lift - y, Math.min(0, lump(x, y, z) * 0));
    const toes: F[] = [];
    for (const tx of [-0.02, 0.0, 0.021]) toes.push(capF(at([tx * s, 0.022, 0.12]), at([tx * s * 1.2, 0.016, 0.168 - Math.abs(tx) * 0.5]), 0.0085, 0.0072), ellF(at([tx * s * 1.2, 0.017, 0.168 - Math.abs(tx) * 0.5]), [0.009, 0.008, 0.009]));
    const T = Un(0.002, toes);
    rast(X.sh[i], [add(As, [-0.12, -0.12, -0.14]), add(As, [0.12, 0.16, 0.26])], (x, y, z) => Math.min(f(x, y, z), T(x, y, z)), (x, y, z, n) => {
      if (T(x, y, z) < 0.001 && f(x, y, z) > 0.001) return boneC(X.R, n, x + z, HVS, true);
      return dungC(n, [x, y, z], HVS);
    }, flOf);
  }
  // the ammunition, in the right hand
  const a = armJ(J, -1);
  const D = nrm(sub(a.Wr, a.E));
  const bc = add(a.Wr, add(mul(D, 0.13), [0, 0, 0.03]));
  const bpart = X.rb.p('ball', 'fore_r', a.Wr, HVS);
  const r = alpha ? 0.1 : 0.085;
  rast(bpart, boxAround(bc, r + 0.04), lumpF(bc, r, 11), (x, y, z, n) => dungC(n, [x, y, z], HVS), flOf);
  openHand(X, -1, { curl: 0.75, spread: 1.25, fwd: 0.06 });
  openHand(X, 1, { curl: 1.1 });
  if (alpha)
    for (const s of [1, -1]) {
      const aa = armJ(J, s);
      rast(X.arm[s > 0 ? 0 : 1], boxAround(aa.S, 0.12), Un(0.01, [lumpF(add(aa.S, [s * 0.02, 0.035, 0]), 0.05, 20 + s), lumpF(add(aa.S, [s * 0.04, -0.01, 0.0]), 0.04, 30 + s)]), (x, y, z, n) => dungC(n, [x, y, z], HVS), flOf);
    }
}
/** the flies buzzing round the head, on three swaying parts */
function flies(X: Ctx, n: number) {
  const H = X.H, J = X.J;
  const c = H.wld([0, 0.09, 0]);
  const spots: [number, number, number][] = [[0.2, 0.08, 0.6], [-0.22, 0.02, 2.1], [0.12, 0.2, 3.6], [-0.1, 0.17, 4.9], [0.24, -0.02, 1.4], [-0.2, 0.24, 5.6], [0.04, 0.28, 2.8]];
  const parts = ['tail', 'bandage1', 'bandage2'];
  parts.forEach((nm) => X.rb.p(nm, 'head', J.N, FVS));
  for (let i = 0; i < n; i++) {
    const [r, dy, a] = spots[i];
    const p: V = add(c, [Math.sin(a) * Math.abs(r), dy, Math.cos(a) * Math.abs(r) * 0.9]);
    flyInto(X.rb.get(parts[i % 3]), p, a + Math.PI / 2 + (i & 1 ? 0.5 : -0.4));
  }
}
/** a dung ball for a head: sockets pressed in round the embers, a grin of teeth, splats on top */
function ballHead(X: Ctx) {
  const H = X.H;
  const ball = lumpF([0, 0.075, 0.0], 0.108, 5);
  const sock = (i: number) => capF(H.S.eye[i], add(H.S.eye[i], [0, 0, 0.09]), 0.021, 0.024);
  const grin = (q: V) => Math.max(Math.abs(q[1] - (0.012 + 2.4 * q[0] * q[0])) - 0.0085, Math.abs(q[0]) - 0.05, 0.06 - q[2]);
  rast(X.H.hd, H.box, H.L(ball), (x, y, z, n) => {
    const q = H.loc(x, y, z);
    if (Math.min(sock(0)(q[0], q[1], q[2]), sock(1)(q[0], q[1], q[2])) < 0.006) return DUNG.dk;
    if (grin(q) < 0.004) return DUNG.dk;
    return dungC(n, q, H.hv);
  }, flOf);
  carve(X.H.hd, H.box, H.L((x, y, z) => Math.min(sock(0)(x, y, z), sock(1)(x, y, z), grin([x, y, z]))));
  const teeth: F[] = [];
  for (let k = -3; k <= 3; k++) {
    const x = k * 0.0125, y = 0.012 + 2.4 * x * x;
    const z = Math.sqrt(Math.max(0, 0.105 ** 2 - x * x - (y - 0.075) ** 2)) - 0.008;
    teeth.push(boxF([x, y + (k & 1 ? 0.002 : -0.002), z], [0.0048, 0.0062, 0.006], 0.002));
  }
  rast(X.H.hd, H.box, H.L(Un(0, teeth)), (_x, _y, _z, n) => tone(IVR, n, 0.1), flOf);
  rast(X.H.jw, H.box, H.L(lumpF([0, -0.02, 0.05], 0.034, 9)), (x, y, z, n) => dungC(n, H.loc(x, y, z), H.hv), flOf);
}

// ====================================================================== sockets and meta
interface FinO { variant: number; radius: number; hatTop?: V; extra?: Record<string, unknown> }
function finish(X: Ctx, kind: string, o: FinO): RigSpec {
  const { rb, J, H } = X;
  const hand = (s: number) => {
    const a = armJ(J, s);
    return add(a.Wr, mul(nrm(sub(a.Wr, a.E)), 0.07));
  };
  rb.sk('hand_l', 'fore_l', hand(1));
  rb.sk('hand_r', 'fore_r', hand(-1));
  const top = H.wld([0, 0.18, -0.006]);
  rb.sk('head_top', 'head', top);
  rb.sk('hat_top', o.hatTop && rb.vsOf.has('hat') ? 'hat' : 'head', o.hatTop ?? top);
  rb.sk('mouth', 'jaw', H.wld([0, -0.024, 0.086]));
  rb.sk('chest', 'torso', [0, J.C[1] + 0.05, J.C[2] + 0.14 * J.b]);
  rb.sk('back', 'torso', [0, J.C[1], J.C[2] - 0.15 * J.b]);
  rb.sk('eye_tip_l', 'head', H.wld(add(H.S.eye[0], [0, 0, 0.012])));
  rb.sk('eye_tip_r', 'head', H.wld(add(H.S.eye[1], [0, 0, 0.012])));
  rb.sk('cape_anchor', 'torso', [0, J.S[1] - 0.02, J.C[2] - 0.14 * J.b]);
  const height = rb.topY(/^(tail|bandage)/);
  const chin = H.wld([0, -0.05, 0.07])[1];
  const off = (p: V, q: V): [number, number, number] => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const hit = [
    { node: 'head', part: 'head', offset: off(H.wld([0, 0.08, 0.01]), J.N), r: 0.12 * H.hsc, weak: 2 },
    { node: 'torso', part: 'torso', offset: off(J.C, J.W), r: 0.2 * J.b },
    { node: 'pelvis', part: 'pelvis', offset: [0, 0, 0], r: 0.17 * J.b },
  ];
  const ex = J.lift > 0 ? { boardTop: J.lift } : {};
  return rb.out({
    hit, kind, alpha: X.alpha, variant: o.variant, height, hatTop: height, skullTop: top[1], radius: o.radius,
    headY: H.eyeC[1], headFrac: clamp((chin - 0.03) / height, 0.6, 0.9), hipY: J.H[1], kneeY: J.K[1], shoulderY: J.S[1], elbowY: J.E[1], handY: J.Wr[1] - 0.07,
    upperArmLen: Math.hypot(...sub(J.S, J.E)), foreArmLen: Math.hypot(...sub(J.E, J.Wr)) + 0.07, legLen: J.H[1] - J.lift,
    facePivots: { eye_l: H.eyeC, eye_r: fx(H.eyeC, -1), brow_l: H.browC, brow_r: fx(H.browC, -1), jaw: H.jawP },
    eyes: 'voxel', eyeColor: X.G.base, expressions: defaultExpressions(EXPR), ...ex, ...(o.extra ?? {}),
  });
}

// ====================================================================== the cast
type RO = { alpha?: boolean; variant?: number };
const vOf = (o: RO, n = 3) => (o.alpha ? 0 : (((o.variant ?? 0) % n) + n) % n);
const STD_GUN = { body: BLUED, trim: SILV, grip: WAL };

/** 1. the gunslinger: open vest over the bare ribcage, neckerchief, low-slung gun belt, the revolver */
export function gunslingerRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha, v = vOf(o);
  const name = a ? 'gunslinger_alpha' : `gunslinger_v${v}`;
  return once(name, () => {
    const J = mkJ(a ? { k: 1.04, hunch: 0.07 } : v === 1 ? { k: 1.02, hunch: 0.11 } : v === 2 ? { k: 0.97, b: 1.04, hunch: 0.06 } : {});
    const keep = (p: V) => p[1] > J.S[1] - 0.05 || p[1] < J.W[1] - 0.01 || (p[2] > J.C[2] - 0.03 && Math.abs(p[0]) < 0.17);
    const X = base({ name, J, G: a ? EMB_R : EMB, alpha: a, seed: 3 + v, v, keep, hips: true, head: a ? { sk: { fang: true, brow: 1.15, cheek: 1.1 } } : v === 0 ? { teeth: { gold: 1 } } : v === 1 ? { crack: true, teeth: { gap: -1 }, sk: { brow: 1.1 } } : { sk: { cheek: 0.95, chin: 1.05 }, teeth: { gold: -2 } } });
    if (a) {
      vest(X, { R: LEA_DK, tex: 'leather', lining: SETRED, btn: GOLD, chain: GOLD, trim: SETRED });
      bandana(X, { R: SETRED, P: BLKC, knot: -1 });
      trousers(X, { R: BLKC, w: 'serge', stripe: SETRED });
      boots(X, { R: LEA_DK, spur: GOLD, stitch: SETRED, toe: BLKC });
      gunBelt(X, { R: LEA_DK, M: GOLD, loops: true, buckle: 'star' });
      revolver(X, { body: GOLD, trim: SILV, grip: IVR, L: 0.62 });
      bandolier(X, LEA_DK, BRASS);
      fistEmpty(X, 1);
      const hatTop = hatB(X, { kind: 'tall', R: F_BLK, band: SETRED, star: SILV, feather: SETRED, tilt: -0.04 });
      return finish(X, 'gunslinger', { variant: 0, radius: 0.32, hatTop });
    }
    const L = [
      { hat: 'cattle' as HatK, felt: F_BRN, band: LEA_DK, scarf: RED, print: SHIRT, trou: OIL, tw: 'serge' as Weave, boot: LEA },
      { hat: 'flat' as HatK, felt: F_GRY, band: BLKC, scarf: BLKC, print: F_GRY, trou: BLKC, tw: 'rib' as Weave, boot: LEA_DK },
      { hat: 'bowler' as HatK, felt: F_BLK, band: F_PLUM, scarf: BLUE, print: SHIRT, trou: WOOL, tw: 'stripe' as Weave, boot: LEA_DK },
    ][v];
    if (v === 0) vest(X, { R: LEA, tex: 'leather', lining: RED, btn: BRASS });
    else if (v === 1) vest(X, { R: SUEDE, tex: 'suede', lining: CANV, btn: IRONR, fringe: SUEDE });
    else vest(X, { R: TEAL, tex: 'brocade', lining: F_PLUM, btn: GOLD, chain: GOLD, trim: BLKC });
    bandana(X, { R: L.scarf, P: L.print, knot: v === 1 ? -1 : 1 });
    trousers(X, { R: L.trou, w: L.tw, patch: v === 0 ? LEA : undefined });
    boots(X, { R: L.boot, spur: v === 2 ? undefined : SILV, stitch: v === 1 ? CANV : RED });
    gunBelt(X, { R: v === 1 ? LEA_DK : LEA, M: v === 2 ? BRASS : SILV, loops: v !== 2, buckle: v === 1 ? 'horseshoe' : 'plain' });
    revolver(X, { ...STD_GUN, grip: v === 2 ? IVR : WAL, L: v === 1 ? 0.56 : 0.5 });
    if (v === 2) openHand(X, 1, { curl: 0.8 });
    else fistEmpty(X, 1);
    const hatTop = hatB(X, { kind: L.hat, R: L.felt, band: L.band, hole: v === 0, tilt: v === 1 ? 0.06 : -0.05, roll: v === 2 ? 0.08 : 0 });
    return finish(X, 'gunslinger', { variant: v, radius: 0.3, hatTop });
  });
}
/** 2. the outlaw rider on his sandboard: a long duster (or a striped poncho), a bandana mask over the
 *  jaw, spurs, the revolver */
export function outlawRiderRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha, v = vOf(o);
  const name = a ? 'outlaw_rider_alpha_v0' : `outlaw_rider_v${v}`;
  return once(name, () => {
    const J = mkJ({ lift: 0.046, hunch: 0.09, k: a ? 1.03 : 1 });
    const keep = (p: V) => (p[1] > J.NB[1] - 0.03 && Math.abs(p[0]) < 0.06) || (p[2] > J.C[2] && Math.abs(p[0]) < 0.08 && p[1] > J.C[1] - 0.04);
    const X = base({ name, J, G: a ? EMB_R : EMB, alpha: a, seed: 11 + v, v, ribs: 'front', keep, hips: true, sleeves: v === 2 && !a ? 'none' : 'all', head: a ? { sk: { fang: true, brow: 1.15 } } : { sk: { brow: 1.05 + 0.05 * v } } });
    const L = a
      ? { hat: 'tall' as HatK, felt: F_BLK, band: SETRED, mask: BLKC, coat: SETRED, lin: BLKC, trou: BLKC, stripe: SETRED, hole: false }
      : [
          { hat: 'cattle' as HatK, felt: F_BRN, band: LEA_DK, mask: RED, coat: OIL, lin: RED, trou: DENIM, stripe: RED, hole: false },
          { hat: 'cattle' as HatK, felt: F_BLK, band: BLUE, mask: BLUE, coat: WOOL, lin: BLUE, trou: BLKC, stripe: BLUE, hole: true },
          { hat: 'flat' as HatK, felt: F_GRY, band: BLKC, mask: BLKC, coat: OIL, lin: CANV, trou: CANV, stripe: SUN, hole: false },
        ][v];
    const coat = !(v === 2 && !a);
    shirt(X, { R: v === 1 ? CANV : SHIRT, w: 'plain', open: 0.13, sleeve: 'none', collar: coat, under: true });
    maskB(X, { R: L.mask, P: a ? BLKC : SHIRT, skull: a });
    if (v === 2 && !a) poncho(X, { R: OIL, B: [RED, SUN, TEAL], slit: 0.12, fringe: true });
    else duster(X, { R: L.coat, lining: L.lin, btn: a ? GOLD : BRASS, hem: 0.5, w: 'serge', cape: a });
    trousers(X, { R: L.trou, w: L.trou === DENIM ? 'denim' : 'serge', under: coat });
    boots(X, { R: a ? LEA_DK : LEA, spur: a ? GOLD : SILV, stitch: L.stripe });
    gunBelt(X, { R: LEA_DK, M: a ? GOLD : SILV, loops: !a, buckle: a ? 'star' : 'plain', front: coat, holster: !coat });
    revolver(X, { body: a ? BLUED : IRONR, trim: a ? GOLD : SILV, grip: WAL });
    fistEmpty(X, 1);
    sandboard(X, { W: a ? ROSEW : WAL, trim: a ? GOLD : IRONR, stripe: L.stripe });
    const hatTop = hatB(X, { kind: L.hat, R: L.felt, band: L.band, hole: L.hole, star: a ? GOLD : undefined, tilt: -0.08 });
    return finish(X, 'outlaw_rider', { variant: v, radius: 0.32, hatTop, extra: { cloth: { duster: [L.coat.base, L.coat.sh, L.lin.base], bandana: [L.mask.base, L.mask.sh, SHIRT.base] } } });
  });
}
/** 3. the mariachi: an embroidered sombrero, the short charro jacket with silver buttons, conchos down
 *  the trousers, a bow tie, the guitar (the alpha's is a big guitarron) */
export function mariachiRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha;
  const name = a ? 'mariachi_alpha' : 'mariachi';
  return once(name, () => {
    const J = mkJ({ hunch: 0.04, b: 1.02, k: a ? 1.03 : 1 });
    const X = base({ name, J, G: EMB_GD, alpha: a, seed: 23, ribs: 'none', sleeves: 'all', hips: true, head: { teeth: { gold: 1 }, sk: { cheek: 1.08 } } });
    shirt(X, { R: SHIRT, w: 'plain', sleeve: 'none', collar: true, pleats: true });
    charro(X, a ? { R: SETRED, lining: BLKC, emb: GOLD, btn: GOLD } : { R: BLKC, lining: SETRED, emb: SILV, btn: SILV });
    trousers(X, { R: a ? SETRED : BLKC, w: 'serge', studs: a ? GOLD : SILV, waist: 0.03 });
    boots(X, { R: LEA_DK, stitch: a ? GOLD : SILV, h: 0.24 });
    gunBelt(X, { R: LEA_DK, M: a ? GOLD : SILV, loops: false, holster: false, buckle: 'horseshoe' });
    guitar(X, { top: SPRUCE, side: ROSEW, trim: IVR, peg: a ? GOLD : SILV, big: a });
    openHand(X, 1, { curl: 0.9 });
    openHand(X, -1, { curl: 0.7, spread: 1.15 });
    const hatTop = hatB(X, a ? { kind: 'sombrero', R: SHIRT, band: SETRED, emb: GOLD, vs: 1 / 56, tilt: -0.05 } : { kind: 'sombrero', R: F_BLK, band: BLKC, emb: SILV, vs: 1 / 56, tilt: -0.05 });
    return finish(X, 'mariachi', { variant: 0, radius: 0.34, hatTop });
  });
}
/** 4. the sharpshooter: tall and lean in a long duster, an eyepatch, a flat-brimmed hat, the long
 *  rifle with its brass scope */
export function sharpshooterRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha;
  const name = a ? 'sharpshooter_alpha' : 'sharpshooter';
  return once(name, () => {
    const J = mkJ({ k: 1.05, b: 0.95, hunch: 0.11 });
    const X = base({ name, J, G: a ? EMB_R : EMB, alpha: a, seed: 29, ribs: 'none', sleeves: 'all', hips: true, head: { oneEye: true, sk: { brow: 1.12, cheek: 0.95, jawW: 0.95 } } });
    patchB(X, LEA_DK);
    shirt(X, { R: a ? BLKC : SHIRT, w: 'stripe', sleeve: 'none', collar: true, btn: IVR, under: true });
    duster(X, { R: a ? BLKC : CANV, lining: a ? SETRED : LEA, btn: a ? GOLD : BRASS, hem: 0.3, w: a ? 'serge' : 'plain', cape: a });
    trousers(X, { R: WOOL, w: 'serge', under: true });
    boots(X, { R: LEA, spur: a ? GOLD : IRONR, stitch: CANV });
    gunBelt(X, { R: LEA_DK, M: a ? GOLD : BRASS, loops: true, holster: false, buckle: 'plain', front: true });
    longGun(X, 'rifle', { metal: BLUED, wood: WAL, trim: a ? GOLD : BRASS });
    fistEmpty(X, 1);
    if (a) trophies(X);
    const hatTop = hatB(X, { kind: 'flat', R: a ? F_BLK : F_TAN, band: a ? SETRED : LEA_DK, feather: a ? SETRED : undefined, tilt: 0.05 });
    return finish(X, 'sharpshooter', { variant: 0, radius: 0.3, hatTop });
  });
}
/** 5. the shotgunner: a heavy frame under a woven serape, a handlebar moustache, the double-barrel */
export function shotgunnerRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha;
  const name = a ? 'shotgunner_alpha' : 'shotgunner';
  return once(name, () => {
    const J = mkJ({ b: 1.18, hunch: 0.12, k: a ? 1.04 : 1 });
    const keep = (p: V) => p[1] > J.S[1] - 0.05 || (p[2] > J.C[2] && Math.abs(p[0]) < 0.08 && p[1] > J.NB[1] - 0.2);
    const X = base({ name, J, G: a ? EMB_R : EMB, alpha: a, seed: 31, ribs: 'front', keep, hips: true, head: { sk: { jawW: 1.12, chin: 1.1, brow: 1.1 }, teeth: { gap: 2 } } });
    moustache(X, a ? F_BLK : F_GRY);
    poncho(X, a ? { R: SETRED, B: [BLKC, GOLD, SHIRT], slit: 0.14, fringe: true } : { R: OIL, B: [RED, CANV, TEAL], slit: 0.14, fringe: true });
    trousers(X, { R: DENIM, w: 'denim', patch: CANV });
    boots(X, { R: LEA_DK, stitch: RED });
    gunBelt(X, { R: LEA, M: BRASS, loops: true, holster: false, buckle: 'plain' });
    longGun(X, 'shotgun', { metal: a ? BLUED : IRONR, wood: a ? ROSEW : WAL, trim: a ? GOLD : BRASS, triple: a });
    fistEmpty(X, 1);
    const hatTop = hatB(X, { kind: 'slouch', R: a ? F_BLK : F_BRN, band: a ? SETRED : LEA_DK, tilt: 0.04, vs: 1 / 66 });
    return finish(X, 'shotgunner', { variant: 0, radius: 0.36, hatTop });
  });
}
/** 6. the lasso rider: a cowgirl hat with a daisy, braided pigtails, a fringed suede vest, the lasso
 *  coiled in her fist and its loop, her sandboard */
export function lassoRiderRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha;
  const name = a ? 'lasso_rider_alpha' : 'lasso_rider';
  return once(name, () => {
    const J = mkJ({ k: 0.97, lift: 0.046, hunch: 0.06, b: 0.96 });
    const X = base({ name, J, G: a ? EMB_R : EMB_GD, alpha: a, seed: 41, ribs: 'none', sleeves: 'all', hips: true, head: { sk: { brow: 0.92, cheek: 1.06, jawW: 0.92, chin: 0.95 } } });
    pigtails(X, a ? F_BLK : F_BRN, a ? SETRED : PETAL);
    shirt(X, { R: a ? BLKC : TEAL, w: 'stripe', sleeve: 'long', collar: true, btn: IVR });
    vest(X, { R: SUEDE, tex: 'suede', lining: CANV, btn: BRASS, fringe: SUEDE });
    trousers(X, { R: DENIM, w: 'denim' });
    boots(X, { R: a ? LEA_DK : LEA_RD, spur: a ? GOLD : SILV, stitch: a ? GOLD : CANV, toe: LEA_DK });
    gunBelt(X, { R: LEA_DK, M: BRASS, loops: false, holster: false, buckle: 'horseshoe' });
    lassoB(X, ROPE);
    openHand(X, 1, { curl: 0.85 });
    sandboard(X, { W: WAL, trim: a ? GOLD : IRONR, stripe: a ? SETRED : PETAL });
    const hatTop = hatB(X, { kind: 'cowgirl', R: a ? F_PLUM : F_PNK, band: SHIRT, daisy: true, feather: a ? SHIRT : undefined, tilt: -0.1 });
    return finish(X, 'lasso_rider', { variant: 0, radius: 0.32, hatTop });
  });
}
/** 7. the tumbleweed bandit: a small wiry bandit in a domino mask hiding inside a real tumbleweed */
export function tumbleweedBanditRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha;
  const name = a ? 'tumbleweed_bandit_alpha' : 'tumbleweed_bandit';
  return once(name, () => {
    const J = mkJ({ k: 0.88, hunch: 0.15, b: 0.94 });
    const keep = (p: V) => p[1] > J.S[1] - 0.05 || (p[2] > J.C[2] && Math.abs(p[0]) < 0.14 && p[1] > J.C[1] - 0.06);
    const X = base({ name, J, G: EMB, alpha: a, seed: 37, keep, hips: true, sleeves: 'upper', head: { teeth: { gap: 1 }, sk: { cheek: 1.05 } } });
    dominoB(X, F_BLK);
    if (a) maskB(X, { R: RED, P: SHIRT });
    shirt(X, { R: CANV, w: 'plain', open: 0.16, sleeve: 'rolled', collar: true });
    trousers(X, { R: OIL, w: 'serge', torn: true });
    boots(X, { R: LEA, stitch: CANV, h: 0.23 });
    gunBelt(X, { R: LEA_DK, M: SILV, loops: false, buckle: 'plain' });
    revolver(X, STD_GUN);
    if (a) revolver(X, { name: 'gun_l', side: 1, body: BLUED, trim: GOLD, grip: IVR });
    else openHand(X, 1, { curl: 0.9 });
    tumbleweed(X, { R: a ? 0.44 : 0.41, seed: a ? 91 : 37 });
    const hatTop = hatB(X, { kind: 'flat', R: BLKC, band: SILV, tilt: 0.02 });
    return finish(X, 'tumbleweed_bandit', { variant: 0, radius: 0.45, hatTop });
  });
}
/** 8. the bomber husk: a dead miner in overalls, a lamp helmet, dynamite strapped to the chest with a
 *  lit fuse, a satchel of more; the alpha hauls a powder keg */
export function bomberHuskRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha;
  const name = a ? 'bomber_husk_alpha' : 'bomber_husk';
  return once(name, () => {
    const J = mkJ({ k: 0.98, hunch: 0.16 });
    const X = base({ name, J, G: a ? EMB_R : EMB, alpha: a, seed: 43, hips: true, keep: (p) => !(p[2] > J.C[2] && Math.abs(p[0]) < 0.085 && p[1] < J.C[1] - 0.02 && p[1] > J.W[1] - 0.07), head: { crack: true, teeth: { gap: 0 } } });
    overalls(X, { R: DENIM, btn: BRASS });
    boots(X, { R: LEA_DK, h: 0.21, stitch: CANV });
    dynamite(X, { n: a ? 7 : 5 });
    satchel(X, 1);
    if (a) keg(X);
    openHand(X, 1, { curl: 1.0 });
    fistEmpty(X, -1);
    const hatTop = hatB(X, { kind: 'miner', R: a ? F_BLK : LEA, band: LEA_DK, lamp: BRASS, tilt: -0.06 });
    return finish(X, 'bomber_husk', { variant: 0, radius: 0.32, hatTop });
  });
}
/** 9. the cactus husk: a skeleton a saguaro has grown through, in a straw hat and torn trousers */
export function cactusHuskRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha;
  const name = a ? 'cactus_husk_alpha' : 'cactus_husk';
  return once(name, () => {
    const J = mkJ({ hunch: 0.14, k: a ? 1.04 : 1 });
    const X = base({ name, J, G: EMB_G, alpha: a, seed: 47, hips: true, head: { teeth: { gap: -1 }, sk: { cheek: 0.96 } } });
    trousers(X, { R: CANV, w: 'plain', torn: true, hem: 0.3 });
    gunBelt(X, { R: LEA, M: IRONR, loops: false, holster: false, buckle: 'plain' });
    boots(X, { R: LEA, h: 0.2, stitch: CANV });
    cactusB(X, { blooms: a ? 3 : 1, big: a });
    openHand(X, 1, { curl: 1.2, spread: 1.1 });
    openHand(X, -1, { curl: 1.2, spread: 1.1 });
    const hatTop = hatB(X, { kind: 'slouch', R: STRAW, band: a ? SETRED : RED, straw: true, tilt: 0.08, roll: -0.1 });
    return finish(X, 'cactus_husk', { variant: 0, radius: 0.34, hatTop });
  });
}
/** 10. the dung skeleton: a scarab's apprentice with a dung ball, flies round his head, a clothespin on
 *  his nose; variant 1's head is a dung ball; the alpha wears a little gold crown */
export function dungSkeletonRigHD(o: RO = {}): RigSpec {
  const a = !!o.alpha, bh = !a && (o.variant ?? 0) === 1;
  const name = bh ? 'dung_skeleton_ballhead' : a ? 'dung_skeleton_alpha' : 'dung_skeleton';
  return once(name, () => {
    const J = mkJ({ k: 0.94, hunch: 0.18 });
    const X = base({ name, J, G: EMB_G, alpha: a, seed: 19, bareLegs: true, head: bh ? { noHead: true } : { teeth: { gap: 1 } } });
    dungKit(X, a);
    if (bh) ballHead(X);
    else clothespin(X);
    flies(X, a ? 7 : 5);
    const hatTop = a ? crownB(X) : undefined;
    return finish(X, 'dung_skeleton', { variant: bh ? 1 : 0, radius: 0.3, hatTop });
  });
}
