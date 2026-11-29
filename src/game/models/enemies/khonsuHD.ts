// AVATAR OF KHONSU and THE HAND OF KHONSU, sculpted (models/CONTRACT.md "Character and boss art rules";
// SDF method of enemies/sethos.ts). enemies/khonsu.ts builds the rig: this module sculpts the body and
// the falcon head into its parts; khonsu.ts then adds the lunar crown, temple charms, loose ribbons and
// the crescent scythe, which keep their old hand-forged builds.
//  - head: a falcon of the moon. A slate hood with layered feathers over a pale silver face, a dark
//    malar stripe under each eye (the wedjat line), a hooked horn beak with a gold cere and nostril,
//    a hinged lower mandible, heavy feathered brows, big modelled moon eyes (pale-blue glow, round
//    pupil, a light catch) in gold eye-rings, and a ruff of feathers layered round the neck.
//  - linen: real wrapping. Helical strips on every limb and crossing bands on the trunk, each strip's
//    lower edge standing proud over the one below (a lit lip, a shadow line under the next edge),
//    strip by strip tone (aged and resin-soaked strips), dust in two steps toward the feet, raised
//    cross straps, a usekh collar, a crescent pectoral, an inlaid belt and a pleated apron.
//  - enraged: red-silver eyes, a flared ruff and crest, torn strips, starry tears glowing at the
//    edges and the chest torn open on a glowing moon core behind the ribs.
//  - the Hand (1/24 m, ~12 m): moon-silver skin over real anatomy (palm pads, MCP knuckles,
//    extensor tendons and veins on the back, knuckle wrinkles, flexion creases, palm lines, nail
//    beds with cuticles and lunulae, gold rings), the wrist sleeve and cross-wraps of overlapping
//    linen tearing into frayed ends and loose ribbons.
import type { RigSpec, V3 } from '../../../engine/voxel/Rig';
import type { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { TRig } from './tk';
import { Sc as ScM, VF, mix, mulRGB } from './real/sculpt';
import { Box, F, GLOW, METAL, Paint, Ramp, Un, V, add, capF, carve, clamp, cross, dot, ellF, faceUV, frac, glyphCol, grain, ihash, lerp, lit, loft, mul, nrm, rast, shd, smax, smin, sstep, sub, toLocal, toWorld, tone } from './sdf';

// ====================================================================== palette
const LIN: Ramp = { hi: 0xeae1c8, lt: 0xd8ccae, base: 0xc2b493, sh: 0x9a8b6c, dk: 0x665a44 };
const LIN_E: Ramp = { hi: 0xd8caa8, lt: 0xc4b48f, base: 0xac9b77, sh: 0x837355, dk: 0x4e4231 };
const RESIN = 0x6e5032, DUST = 0xc4a678;
const HOOD: Ramp = { hi: 0x7a8cb0, lt: 0x5a6a8e, base: 0x404e70, sh: 0x2b3552, dk: 0x161c31 };
const PALE: Ramp = { hi: 0xf7f9fd, lt: 0xe4eaf3, base: 0xc8d1e1, sh: 0x9ca7bf, dk: 0x67718b };
const BEAK: Ramp = { hi: 0xd4dae6, lt: 0xaab2c4, base: 0x838ca2, sh: 0x5a637c, dk: 0x2c3246 };
const CERE: Ramp = { hi: 0xfff0b0, lt: 0xf2d27a, base: 0xdcb050, sh: 0xa8802e, dk: 0x6a4e18 };
const GLD: Ramp = { hi: 0xffe39a, lt: 0xf2c55a, base: 0xd69c2e, sh: 0x9c661a, dk: 0x5c380c };
const MSV: Ramp = { hi: 0xf2f6fc, lt: 0xd6deec, base: 0xb2bdd2, sh: 0x8590aa, dk: 0x545f78 };
const LAP: Ramp = { hi: 0x7398dc, lt: 0x416bbc, base: 0x2d509c, sh: 0x1f3b78, dk: 0x14244c };
const TRQ: Ramp = { hi: 0x8eeadb, lt: 0x4ccab8, base: 0x2a9e8e, sh: 0x1c7066, dk: 0x0e403a };
const CRN: Ramp = { hi: 0xf2906a, lt: 0xd65a3c, base: 0xb23c28, sh: 0x86281a, dk: 0x50160c };
const SKIN: Ramp = { hi: 0xe4eaf5, lt: 0xc3cce0, base: 0xa3aec8, sh: 0x76829f, dk: 0x4e5774 };
const NAIL = { hi: 0xfbf8ff, base: 0xe4e0ee, sh: 0xb8b4c8, lun: 0xf6f4fc, cut: 0x6e7690 };
const VOIDC = [0x0a1230, 0x111c46, 0x1c2c6a];
const CORE = { hot: 0xffffff, hi: 0xe6f6ff, base: 0xa6d6ff, dk: 0x4a86d0 };
const EYE_N = { core: 0xf6fcff, hi: 0xc4e6ff, base: 0x7ec2f2, dk: 0x2a5a8a, ring: 0x1c3456 };
const EYE_X = { core: 0xfff2ee, hi: 0xff8e7c, base: 0xe2323c, dk: 0x6e1018, ring: 0xe4eaf4 };
const PUPIL = 0x04060b, MOUTH = 0x2a1418;
const METALS = new Set([GLD.hi, GLD.lt, GLD.base, GLD.sh, GLD.dk, MSV.hi, MSV.lt, MSV.base, MSV.sh, MSV.dk]);
const metFl = (c: number) => (METALS.has(c) ? METAL : 0);

// ====================================================================== shared helpers
/** a TRig part filled from an SDF in metres; `hv` shifts by half a voxel so the sculpt shares the
 *  rig's symmetry plane (the middle of voxel column 0) */
function rs(m: VoxelModel, vs: number, box: Box, f: F, paint: Paint, fl: number | ((c: number) => number) = metFl) {
  const hv = vs / 2;
  const b: Box = [[box[0][0] + hv, box[0][1], box[0][2]], [box[1][0] + hv, box[1][1], box[1][2]]];
  rast(new ScM(m, vs), b, (x, y, z) => f(x - hv, y, z), (x, y, z, n, d) => paint(x - hv, y, z, n, d), typeof fl === 'number' ? fl : (c: number) => fl(c));
}
function cv(m: VoxelModel, vs: number, box: Box, f: F) {
  const hv = vs / 2;
  carve(new ScM(m, vs), [[box[0][0] + hv, box[0][1], box[0][2]], [box[1][0] + hv, box[1][1], box[1][2]]], (x, y, z) => f(x - hv, y, z));
}
const bx = (c: V, r: V | number): Box => {
  const R: V = typeof r === 'number' ? [r, r, r] : r;
  return [sub(c, R), add(c, R)];
};
const segBox = (a: V, b: V, r: number): Box => [[Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]];
const along = (p: V, a: V, b: V) => clamp(dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a)), 0, 1);
const L3 = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** helical strip coordinate on a limb wrapped from a (distal) up to b: [strip, fraction up the strip] */
function limbStrip(p: V, a: V, b: V, w: number, turn = 1, seed = 0): [number, number] {
  const ax = sub(b, a), u = nrm(ax);
  const d = sub(p, a), t = dot(d, u);
  const r = sub(d, mul(u, t));
  const ref: V = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = nrm(sub(ref, mul(u, dot(ref, u)))), e2 = cross(u, e1);
  const th = Math.atan2(dot(r, e2), dot(r, e1));
  const k = (t + (th / (Math.PI * 2)) * w * turn) / w + seed * 0.37;
  return [Math.floor(k), k - Math.floor(k)];
}
type Strip = (p: V) => [number, number];
/** the linen surface: each strip's lower edge stands proud of the strip under it */
const wrapped = (f: F, st: Strip, relief: number, missing?: (k: number, p: V) => boolean): F => (x, y, z) => {
  const d = f(x, y, z);
  if (d > 0.06 || d < -0.06) return d;
  const p: V = [x, y, z];
  const [k, fr] = st(p);
  if (missing && missing(k, p)) return d + relief * 0.6;
  return d - relief * (1 - fr);
};
/** linen colour: plane tone, strip by strip age, a lit lip and the shadow under the next strip, dust low down */
function linen(R: Ramp, n: V, k: number, fr: number, seed: number, y: number, sunk = false): number {
  let c = tone(R, n, 0.04);
  if (sunk) return fr < 0.12 || fr > 0.9 ? R.dk : ihash(k, Math.floor(fr * 9), seed) < 0.12 ? CORE.hi : VOIDC[1];
  const h = ihash(k, seed, 7);
  if (h < 0.1) c = mix(c, RESIN, 0.42);
  else if (h < 0.3) c = mulRGB(c, 0.92);
  if (fr > 0.78) c = shd(R, c);
  else if (fr < 0.2) c = lit(R, c);
  if (y < 0.22) c = mix(c, DUST, 0.38);
  else if (y < 0.48) c = mix(c, DUST, 0.18);
  return c;
}
/** feathers: staggered rows of round-tipped feathers flowing toward -b; 1 = the dark tip edge, 2 = the lit shaft */
function feathers(a: number, b: number, vs: number, w = 4, h = 4): number {
  const B = b / vs, row = Math.floor(B / h), fb = B - row * h;
  const A = a / vs + (row & 1) * w * 0.5, fa = A - Math.floor(A / w) * w - w / 2;
  const edge = ((fa * fa) / ((w * w) / 4)) * h * 0.45;
  if (fb >= edge && fb < edge + 1) return 1;
  if (Math.abs(fa) < 0.5 && fb > edge + 1.5 && fb < h - 0.3) return 2;
  return 0;
}
const featherTex = (R: Ramp, c: number, k: number) => (k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c);
/** a bead row: cells along s with a dark parting and a lit crown */
function beads(R: Ramp, n: V, s: number, t: number, len: number) {
  const c = tone(R, n, 0.12);
  const f = frac(s / len);
  if (f < 0.16) return R.dk;
  if (Math.abs(t) < 0.3 && f > 0.4 && f < 0.62) return lit(R, c);
  return c;
}

// ====================================================================== AVATAR: the figure (metres; left = +X, faces +Z; hunched)
const VS = 1 / 56;
const P3 = (p: V): V3 => [p[0] / VS + 0.5, p[1] / VS, p[2] / VS];
const A: V = [0.245, 0.1, -0.03], K: V = [0.25, 0.8, 0.05], HP: V = [0.215, 1.43, 0];
const S: V = [0.43, 2.17, 0.0], N: V = [0, 2.43, 0.15];
const EL: V = [0.53, 1.64, -0.04], WL: V = [0.57, 1.2, 0.02];
const ER: V = [-0.64, 1.66, -0.07], WR: V = [-0.625, 1.2, 0.0];
// the scythe's haft (khonsu.ts HX, HZ, HR and its hand-made wobble), in metres
const HXm = -15.5 / 28, HZm = 2.5 / 56, HRm = 1.5 / 28;
const haftX = (y: number) => HXm + (0.18 / 28) * Math.sin(y * 28 * 0.09);
const haftZ = (y: number) => HZm + (0.12 / 28) * Math.sin(y * 28 * 0.07 + 1);
const WT = 0.064; // strip width on the trunk and limbs
const RLF = 0.017; // strip relief

function torsoF(): F {
  const big: F[] = [
    ellF([0, 1.68, 0.02], [0.26, 0.14, 0.2]), // waist
    ellF([0, 1.79, 0.03], [0.28, 0.2, 0.21]), // sunken belly
    ellF([0, 2.0, 0.07], [0.39, 0.3, 0.27], [0.25, 0, 0]), // ribcage, hunched forward
    ellF([0.01, 2.13, -0.1], [0.36, 0.21, 0.22]), // the hump
    capF([0, 2.16, 0.02], [0, 2.44, 0.15], 0.13, 0.1), // neck, thrust forward
  ];
  const fine: F[] = [];
  for (const s of [1, -1]) {
    big.push(ellF([s * 0.23, 2.22, -0.03], [0.19, 0.11, 0.16])); // trapezius
    big.push(ellF([s * 0.2, 2.07, -0.24], [0.15, 0.17, 0.08])); // shoulder blade
    fine.push(capF([s * 0.06, 2.26, 0.21], [s * 0.36, 2.23, 0.09], 0.028, 0.026)); // collarbone
    for (let i = 0; i < 5; i++) fine.push(capF([s * 0.11, 1.8 + i * 0.075, 0.27 + i * 0.006], [s * 0.36, 1.77 + i * 0.075, 0.05], 0.022, 0.02)); // ribs through the wraps
    fine.push(capF([s * 0.05, 2.42, 0.14], [s * 0.04, 2.23, 0.2], 0.026, 0.026)); // neck tendons
  }
  const b = Un(0.06, big), f = Un(0.02, fine);
  return (x, y, z) => smin(b(x, y, z), f(x, y, z), 0.03);
}
function pelvisF(): F {
  const fs: F[] = [ellF([0, 1.5, -0.01], [0.29, 0.17, 0.21])];
  for (const s of [1, -1]) fs.push(ellF([s * 0.19, 1.44, 0], [0.15, 0.15, 0.15]), ellF([s * 0.12, 1.42, -0.11], [0.13, 0.15, 0.12]));
  return Un(0.05, fs);
}
function legF(s: number): { th: F; sh: F; foot: F } {
  const H: V = [s * HP[0], HP[1], HP[2]], Kn: V = [s * K[0], K[1], K[2]], An: V = [s * A[0], A[1], A[2]];
  const th = Un(0.05, [capF(H, Kn, 0.16, 0.105), ellF(add(L3(H, Kn, 0.4), [0, 0, 0.035]), [0.125, 0.27, 0.12]), ellF(add(L3(H, Kn, 0.55), [s * 0.05, 0, -0.02]), [0.08, 0.22, 0.1])]);
  const yaw = s * 0.16;
  const at = (q: V): V => [An[0] + Math.cos(yaw) * q[0] + Math.sin(yaw) * q[2], q[1], An[2] - Math.sin(yaw) * q[0] + Math.cos(yaw) * q[2]];
  const fl = loft([at([0, 0.075, -0.1]), at([0, 0.07, 0.04]), at([s * 0.01, 0.05, 0.17]), at([s * 0.015, 0.035, 0.26])], (t) => lerp(0.07, 0.085, t), (t) => lerp(0.075, 0.03, t), { n: 2.4, wedge: 0.1 });
  const toes: F[] = [];
  for (let i = 0; i < 5; i++) {
    const o = (i - 2) * 0.032 * s;
    toes.push(capF(at([o, 0.035, 0.24]), at([o * 1.1, 0.03, 0.31 - Math.abs(i - 1) * 0.014]), i === 0 ? 0.024 : 0.019, 0.016));
  }
  const foot = Un(0.03, [(x, y, z) => Math.max(fl.f(x, y, z), -y), ...toes]);
  const sh = Un(0.045, [ellF(add(Kn, [0, 0.01, 0.06]), [0.065, 0.065, 0.05]), ellF(Kn, [0.1, 0.1, 0.1]), capF(Kn, An, 0.095, 0.058), ellF(add(L3(Kn, An, 0.3), [0, 0, -0.045]), [0.085, 0.17, 0.085]), capF(add(Kn, [0, -0.05, 0.075]), add(An, [0, 0.1, 0.05]), 0.022, 0.018), ellF(add(An, [0, 0.0, -0.06]), [0.05, 0.06, 0.05])]);
  return { th, sh, foot };
}
function armF(Sh: V, El: V, s: number): F {
  return Un(0.045, [ellF(add(Sh, [s * 0.03, 0.01, 0]), [0.125, 0.115, 0.125]), capF(Sh, El, 0.095, 0.072), capF(L3(Sh, El, 0.3), L3(Sh, El, 0.75), 0.075, 0.06)]);
}
function foreF(El: V, Wr: V): F {
  return Un(0.04, [ellF(El, [0.07, 0.07, 0.07]), ellF(add(El, [0, -0.01, -0.05]), [0.045, 0.055, 0.045]), capF(El, Wr, 0.072, 0.048), capF(L3(El, Wr, 0.1), L3(El, Wr, 0.55), 0.068, 0.055)]);
}

// ---------------------------------------------------------------------- the falcon head (local frame on the atlas)
const PITCH = 0.12;
const loc = toLocal(N, [PITCH, 0, 0]);
const wld = toWorld(N, [PITCH, 0, 0]);
const inH = (fn: F): F => (x, y, z) => {
  const q = loc(x, y, z);
  return fn(q[0], q[1], q[2]);
};
const EYE_C = (s: number): V => [s * 0.098, 0.215, 0.165];
const EYE_ROT = (s: number): V => [0, s * 0.55, 0];
const EYE_RD: V = [0.04, 0.037, 0.036];
const beakL = loft([[0, 0.2, 0.15], [0, 0.209, 0.24], [0, 0.19, 0.31], [0, 0.152, 0.36], [0, 0.097, 0.384], [0, 0.046, 0.376]], (t) => lerp(0.068, 0.011, Math.pow(t, 0.85)), (t) => lerp(0.072, 0.017, Math.pow(t, 0.8)), { n: 2.3, wedge: 0.3 });
const jawL = loft([[0, 0.124, 0.1], [0, 0.118, 0.21], [0, 0.112, 0.29], [0, 0.108, 0.335]], (t) => lerp(0.062, 0.015, t), (t) => lerp(0.032, 0.013, t), { n: 2.2 });
const cereF = ellF([0, 0.222, 0.186], [0.078, 0.058, 0.05]);
const browF = (s: number) => capF([s * 0.128, 0.272, 0.075], [s * 0.046, 0.267, 0.192], 0.03, 0.023);
const malarF = (s: number) => capF(add(EYE_C(s), [s * 0.012, -0.035, 0.008]), add(EYE_C(s), [s * 0.022, -0.14, -0.012]), 0.027, 0.02);
const headLocal: F = (() => {
  const cran = ellF([0, 0.27, 0.0], [0.168, 0.175, 0.19]);
  const parts: F[] = [(x, y, z) => smax(cran(x, y, z), y - 0.43, 0.03), ellF([0, 0.13, -0.09], [0.14, 0.16, 0.14]), ellF([0, 0.15, 0.09], [0.145, 0.125, 0.12]), ellF([0, 0.03, 0.04], [0.12, 0.1, 0.12])];
  for (const s of [1, -1]) parts.push(ellF([s * 0.09, 0.215, 0.13], [0.06, 0.055, 0.06]), browF(s));
  parts.push((x, y, z) => smax(ellF([0, 0.375, -0.03], [0.178, 0.08, 0.19])(x, y, z), y - 0.448, 0.02)); // the crown of the head, broad under the modius
  const skull = Un(0.04, parts);
  return (x, y, z) => smin(skull(x, y, z), Math.min(beakL.f(x, y, z), cereF(x, y, z)), 0.025);
})();
const jawLocal: F = jawL.f;

export interface KhonsuBody {
  head: VoxelModel;
  eyeC: V3[];
}

/** sculpt the Avatar's body, wraps, regalia and falcon head into `rig` (parts pelvis, thighs, shins,
 *  torso, head, jaw, brows, eyes, arms, forearms with the hands) */
export function khonsuBodyHD(rig: TRig, E: boolean): KhonsuBody {
  const L = E ? LIN_E : LIN;
  const vs = VS;
  // tears in the wraps (metres): normal form two small starry rents; enraged, many, glowing at the edges
  const tears: { part: string; c: V; r: V }[] = [
    { part: 'torso', c: [0.27, 1.83, 0.22], r: [0.07, 0.085, 0.08] },
    { part: 'thigh_l', c: [0.31, 1.17, 0.12], r: [0.06, 0.08, 0.07] },
  ];
  if (E)
    tears.push(
      { part: 'torso', c: [-0.22, 2.06, -0.27], r: [0.1, 0.09, 0.08] },
      { part: 'torso', c: [-0.26, 1.78, 0.18], r: [0.07, 0.07, 0.07] },
      { part: 'shin_r', c: [-0.3, 0.52, 0.06], r: [0.05, 0.08, 0.06] },
      { part: 'arm_l', c: [0.55, 1.88, 0.06], r: [0.05, 0.08, 0.06] },
      { part: 'pelvis', c: [-0.2, 1.4, 0.15], r: [0.07, 0.06, 0.07] },
    );
  const tearF = (part: string) => {
    const ts = tears.filter((t) => t.part === part).map((t) => ellF(t.c, t.r));
    return (x: number, y: number, z: number) => {
      let d = 9;
      for (const t of ts) d = Math.min(d, t(x, y, z));
      return d;
    };
  };
  // enraged: whole strips torn away inside these zones
  const zones = E ? [ellF([0.22, 1.2, 0.05], [0.22, 0.34, 0.22]), ellF([-0.22, 1.78, 0.12], [0.26, 0.2, 0.32]), ellF([-0.55, 1.9, 0], [0.16, 0.3, 0.16]), ellF([0.15, 2.1, -0.2], [0.3, 0.18, 0.22]), ellF([-0.25, 0.5, 0.05], [0.15, 0.3, 0.15]), ellF([0.3, 1.95, 0.2], [0.18, 0.16, 0.2]), ellF([0.56, 1.45, 0.02], [0.12, 0.2, 0.12])] : [];
  const missing = (seed: number) => (k: number, p: V) => {
    if (!zones.length || ihash(k, seed, 11) > 0.5) return false;
    for (const z of zones) if (z(p[0], p[1], p[2]) < 0) return true;
    return false;
  };
  /** fill a wrapped part: linen strips, the tears carved through to the void */
  const wrapPart = (m: VoxelModel, part: string, box: Box, f: F, st: Strip, seed: number) => {
    const T = tearF(part), miss = missing(seed);
    const fw = wrapped(f, st, RLF, miss);
    rs(m, vs, box, (x, y, z) => smax(fw(x, y, z), -T(x, y, z), 0.008), (x, y, z, n) => {
      const t = T(x, y, z);
      if (t < 0.012) {
        // the rent: starry night inside, the torn lip of the wraps round it
        if (t > -0.004 && f(x, y, z) > -0.02) return E ? CORE.dk : L.dk;
        const h = ihash(Math.floor(x / vs), Math.floor(y / vs), Math.floor(z / vs));
        if (h < 0.05) return E ? CORE.hot : 0xf2f5ff;
        return h < 0.4 ? VOIDC[2] : h < 0.75 ? VOIDC[1] : VOIDC[0];
      }
      const p: V = [x, y, z];
      const [k, fr] = st(p);
      return linen(L, n, k, fr, seed, y, miss(k, p));
    }, (c) => (c === 0xf2f5ff || c === CORE.hot || c === CORE.hi || (E && c === CORE.dk) ? GLOW : metFl(c)));
  };
  const trunkStrip: Strip = (p) => {
    const k = (p[1] + (p[1] > 1.92 ? 0.09 : -0.07) * p[0] + 0.012 * Math.sin(Math.atan2(p[2], p[0]) * 2)) / WT;
    return [Math.floor(k), k - Math.floor(k)];
  };

  // ---------------------------------------------------------------- pelvis, belt, apron
  const pel = rig.part('pelvis', undefined, P3([0, 1.455, 0]));
  const PF = pelvisF();
  wrapPart(pel, 'pelvis', bx([0, 1.46, 0], [0.38, 0.24, 0.3]), PF, trunkStrip, 1);
  const apW = (y: number) => 0.13 + (1.62 - y) * 0.12, apZ = (y: number) => 0.235 - (1.62 - y) * 0.06;
  rs(pel, vs, [[-0.22, 1.12, 0.1], [0.22, 1.65, 0.3]], (x, y, z) => Math.max(Math.abs(x) - apW(y), Math.abs(z - apZ(y) - (Math.abs(x) > 4.5 * vs ? 0.006 * Math.abs(Math.sin(((Math.abs(x) - 4.5 * vs) / (3 * vs)) * Math.PI)) : 0)) - 0.017, y - 1.62, 1.15 - y), (x, y, z, n) => {
    const w = apW(y);
    if (y < 1.19) return Math.abs(y - 1.172) < 0.007 ? GLD.dk : tone(GLD, n, 0.12); // the gold hem
    if (y < 1.215) return tone(LAP, n, 0.1);
    if (Math.abs(x) > w - 0.018) return tone(GLD, n, 0.12);
    if (Math.abs(x) < 3.5 * vs) return glyphCol(1.6 - y, x + 3.5 * vs, vs, 2) ? GLD.dk : tone(LAP, n, 0.1); // the glyph column
    if (Math.abs(x) < 4.5 * vs) return tone(GLD, n, 0.12);
    const p = frac((Math.abs(x) - 4.5 * vs) / (3 * vs));
    const c = tone(L, n, 0.06);
    return p < 0.34 ? shd(L, c) : p > 0.67 ? lit(L, c) : c; // pleats
  });
  // the belt: gold with lapis and carnelian inlays, a moon-silver crescent buckle
  rs(pel, vs, bx([0, 1.635, 0], [0.34, 0.05, 0.28]), (x, y, z) => Math.max(PF(x, y, z) - 0.03, Math.abs(y - 1.635) - 0.034), (x, y, z, n) => {
    if (z > 0.1 && Math.abs(x) < 0.06) {
      const a = Math.hypot(x, y - 1.635), b = Math.hypot(x - 0.01, y - 1.66);
      if (a < 0.05 && b > 0.036) return tone(MSV, n, 0.15);
    }
    if (Math.abs(Math.abs(y - 1.635) - 0.026) < 0.008) return GLD.dk;
    const a = Math.atan2(z, x), k = Math.floor((a / (Math.PI * 2)) * 34 + 34), e = frac((a / (Math.PI * 2)) * 34);
    if (e < 0.14) return GLD.dk;
    if (E && ihash(k, 5, 1) < 0.25) return GLD.sh; // a lost inlay
    return k % 3 === 0 ? tone(LAP, n, 0.1) : k % 3 === 1 ? tone(GLD, n, 0.12) : tone(CRN, n, 0.1);
  });

  // ---------------------------------------------------------------- legs
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const H: V = [s * HP[0], HP[1], HP[2]], Kn: V = [s * K[0], K[1], K[2]], An: V = [s * A[0], A[1], A[2]];
    const lg = legF(s);
    const th = rig.part('thigh_' + sd, 'pelvis', P3(H));
    wrapPart(th, 'thigh_' + sd, [[s > 0 ? 0.02 : -0.45, 0.7, -0.22], [s > 0 ? 0.45 : -0.02, 1.62, 0.25]], lg.th, (p) => limbStrip(p, Kn, H, WT, s, 2), 3 + s);
    const sh = rig.part('shin_' + sd, 'thigh_' + sd, P3(Kn));
    wrapPart(sh, 'shin_' + sd, [[s > 0 ? 0.08 : -0.42, 0.04, -0.18], [s > 0 ? 0.42 : -0.08, 0.92, 0.2]], lg.sh, (p) => limbStrip(p, An, Kn, WT, -s, 5), 6 + s);
    // the wrapped foot: strips across the instep, a gold anklet with a lapis line
    wrapPart(sh, 'foot', [[s > 0 ? 0.08 : -0.42, -0.01, -0.2], [s > 0 ? 0.42 : -0.08, 0.2, 0.4]], lg.foot, (p) => {
      const k = (p[2] + 0.4 * p[1]) / 0.05;
      return [Math.floor(k), k - Math.floor(k)];
    }, 9 + s);
    rs(sh, vs, bx(An, [0.14, 0.08, 0.14]), (x, y, z) => Math.max(lg.sh(x, y, z) - 0.024, Math.abs(y - 0.19) - 0.03), (_x, y, _z, n) => (Math.abs(y - 0.19) < 0.009 ? tone(LAP, n, 0.1) : Math.abs(Math.abs(y - 0.19) - 0.022) < 0.006 ? GLD.dk : tone(GLD, n, 0.12)));
  }

  // ---------------------------------------------------------------- torso: wraps, cross straps, collar, pectoral or the torn-open core
  const tor = rig.part('torso', 'pelvis', P3([0, 1.64, 0]));
  const TF = torsoF();
  const coreHole = ellF([0, 1.97, 0.31], [0.16, 0.19, 0.16]);
  const TFc: F = E ? (x, y, z) => smax(TF(x, y, z), -coreHole(x, y, z), 0.01) : TF;
  wrapPart(tor, 'torso', [[-0.5, 1.5, -0.42], [0.5, 2.5, 0.42]], TFc, trunkStrip, 12);
  for (const sg of [1, -1]) {
    // a raised strap crossing the chest from each shoulder down to the far hip
    const strap: F = (x, y, z) => Math.max(TF(x, y, z) - RLF - 0.016, Math.abs(x - sg * (y - 1.98) * 0.78) - 0.03, y - 2.25, 1.66 - y, -z);
    rs(tor, vs, [[-0.45, 1.6, -0.1], [0.45, 2.3, 0.42]], E ? (x, y, z) => smax(strap(x, y, z), -coreHole(x, y, z), 0.01) : strap, (x, y, z, n) => {
      const e = Math.abs(x - sg * (y - 1.98) * 0.78);
      const c = tone(L, n, 0.1);
      return e > 0.022 ? shd(L, c) : e < 0.008 ? lit(L, c) : c;
    });
  }
  // usekh collar: gold, lapis, moon-silver and turquoise/carnelian rows, a teardrop fringe
  const cD = (x: number, y: number) => Math.hypot(x * 0.95, (y - 2.34) * 1.2);
  const ROWS: [number, number, Ramp | null][] = [[0.14, 0.165, null], [0.165, 0.205, LAP], [0.205, 0.22, null], [0.22, 0.26, MSV], [0.26, 0.275, null], [0.275, 0.32, TRQ], [0.32, 0.335, null]];
  rs(tor, vs, [[-0.5, 1.9, -0.42], [0.5, 2.42, 0.42]], (x, y, z) => {
    const d = cD(x, y);
    return Math.max(TF(x, y, z) - RLF - 0.02, Math.max(0.14 - d, d - (d > 0.335 ? 0.37 : 0.335)), y - 2.38);
  }, (x, y, z, n) => {
    const d = cD(x, y);
    const a = Math.atan2(x, -(y - 2.34) * 1.2 * (z > 0 ? 1 : -1));
    if (d > 0.335) {
      const k = frac((a * d) / 0.04);
      if (E && ihash(Math.floor((a * d) / 0.04), 3, 3) < 0.4) return null; // torn off
      return Math.abs(k - 0.5) < 0.3 && d < 0.335 + 0.035 * (1 - Math.abs(k - 0.5) * 2) ? tone(GLD, n, 0.14) : null;
    }
    for (const [r0, r1, R] of ROWS)
      if (d >= r0 && d < r1) {
        if (!R) return Math.abs(d - (r0 + r1) / 2) < 0.004 ? GLD.dk : tone(GLD, n, 0.14);
        if (E && R !== MSV && ihash(Math.floor((a * d) / 0.022), Math.floor(r0 * 100), 9) < 0.18) return null; // lost beads
        const rr = R === TRQ ? (Math.floor((a * d) / 0.026) & 1 ? TRQ : CRN) : R;
        return beads(rr, n, a * d, (d - (r0 + r1) / 2) / ((r1 - r0) / 2), R === TRQ ? 0.026 : 0.022);
      }
    return tone(GLD, n, 0.14);
  });
  if (!E) {
    // the moon pectoral: a silver crescent cradling a gold disc, hung on the strap crossing
    const PY = 1.95;
    rs(tor, vs, [[-0.14, PY - 0.12, 0.1], [0.14, PY + 0.14, 0.42]], (x, y, z) => {
      const a = Math.hypot(x, y - PY), b = Math.hypot(x, y - PY - 0.038), c = Math.hypot(x, y - PY - 0.05);
      const cres = Math.max(a - 0.09, 0.072 - b), disc = c - 0.042;
      return Math.max(TF(x, y, z) - RLF - 0.04, Math.min(cres, disc), -z);
    }, (x, y, _z, n) => {
      const c = Math.hypot(x, y - PY - 0.05);
      if (c < 0.042) return c > 0.032 ? GLD.dk : c < 0.012 ? GLD.hi : tone(GLD, n, 0.14);
      const b = Math.hypot(x, y - PY - 0.038);
      return b < 0.08 ? MSV.hi : tone(MSV, n, 0.15);
    });
  } else {
    // the chest torn open: a moon core burning behind the ribs
    rs(tor, vs, bx([0, 1.97, 0.18], [0.17, 0.2, 0.13]), ellF([0, 1.97, 0.18], [0.14, 0.17, 0.1]), (x, y, z) => {
      const r = Math.hypot(x / 0.14, (y - 1.97) / 0.17);
      return r < 0.35 ? CORE.hot : r < 0.7 ? CORE.hi : CORE.base;
    }, GLOW);
    const ribs = Un(0.01, [0, 1, 2, 3].map((i) => capF([-0.17, 1.86 + i * 0.07, 0.25], [0.17, 1.85 + i * 0.07, 0.25], 0.016, 0.016)));
    rs(tor, vs, bx([0, 1.97, 0.25], [0.2, 0.18, 0.05]), ribs, (_x, _y, _z, n) => (n[1] > 0.3 ? L.sh : L.dk));
    // the rim of the rent: dark torn linen, glowing where it meets the core
    const todo: [number, number, number][] = [];
    tor.forEach((x, y, z) => {
      const X = (x + 0.5) * vs - vs / 2, Y = (y + 0.5) * vs, Z = (z + 0.5) * vs;
      const d = coreHole(X, Y, Z);
      if (d > -0.004 && d < 0.02 && TF(X, Y, Z) > -0.05) todo.push([x, y, z]);
    });
    for (const [x, y, z] of todo) tor.set(x, y, z, ihash(x, y, z) < 0.3 ? CORE.dk : L.dk, ihash(x, y, z) < 0.3 ? GLOW : 0);
  }

  // ---------------------------------------------------------------- arms (wrapped, gold bands) and hands
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r';
    const Sh: V = s > 0 ? S : [-S[0], S[1], S[2]], El = s > 0 ? EL : ER, Wr = s > 0 ? WL : WR;
    const am = rig.part('arm_' + sd, 'torso', P3(Sh), [0, 0, s * 0.15]); // the boss holds the arms off the body by 0.15
    const AF = armF(Sh, El, s);
    wrapPart(am, 'arm_' + sd, segBox(Sh, El, 0.18), AF, (p) => limbStrip(p, El, Sh, WT * 0.9, s, 3), 20 + s);
    rs(am, vs, segBox(Sh, El, 0.18), (x, y, z) => Math.max(AF(x, y, z) - RLF - 0.018, Math.abs(along([x, y, z], Sh, El) - 0.36) * 0.55 - 0.03), (x, y, z, n) => {
      const t = along([x, y, z], Sh, El);
      if (Math.abs(t - 0.36) < 0.03) return tone(LAP, n, 0.1);
      return Math.abs(Math.abs(t - 0.36) - 0.045) < 0.012 ? GLD.dk : tone(GLD, n, 0.12);
    });
    const fo = rig.part('fore_' + sd, 'arm_' + sd, P3(El));
    const FF = foreF(El, Wr);
    wrapPart(fo, 'fore_' + sd, segBox(El, Wr, 0.12), FF, (p) => limbStrip(p, Wr, El, WT * 0.85, -s, 4), 24 + s);
    rs(fo, vs, segBox(El, Wr, 0.12), (x, y, z) => Math.max(FF(x, y, z) - RLF - 0.02, Math.abs(along([x, y, z], El, Wr) - 0.86) * 0.47 - 0.034), (x, y, z, n) => {
      const t = along([x, y, z], El, Wr);
      if (Math.abs(t - 0.86) < 0.045) {
        const a = Math.atan2(z - Wr[2], x - Wr[0]);
        return Math.floor(a * 3 + 10) & 1 ? tone(MSV, n, 0.14) : tone(LAP, n, 0.1);
      }
      return Math.abs(Math.abs(t - 0.86) - 0.06) < 0.012 ? GLD.dk : tone(GLD, n, 0.12);
    });
  }
  // the left hand: a long wrapped claw, bare moon-silver fingertips with dark nails
  {
    const fo = rig.m('fore_l');
    const W = WL;
    const palm = Un(0.025, [capF(W, [0.585, 1.06, 0.045], 0.05, 0.045), ellF([0.585, 1.09, 0.045], [0.036, 0.075, 0.068])]);
    const fingers: F[] = [];
    const tips: { b2: V; b3: V }[] = [];
    for (let k = 0; k < 4; k++) {
      const b0: V = [0.59 - k * 0.002, 1.02 + (k === 1 || k === 2 ? 0.0 : 0.012), 0.1 - k * 0.04];
      const ln = k === 1 || k === 2 ? 1 : 0.85;
      const b1 = add(b0, mul([0.004, -0.09, 0.016], ln)), b2 = add(b1, mul([0.0, -0.07, 0.035], ln)), b3 = add(b2, mul([-0.006, -0.038, 0.046], ln));
      fingers.push(Un(0.012, [capF(b0, b1, 0.021, 0.019), capF(b1, b2, 0.019, 0.016), capF(b2, b3, 0.016, 0.011), ellF(b0, [0.024, 0.024, 0.024]), ellF(b1, [0.021, 0.021, 0.021])]));
      tips.push({ b2, b3 });
    }
    const t0: V = [0.57, 1.13, 0.095], t1: V = [0.565, 1.06, 0.15], t2: V = [0.56, 1.01, 0.172];
    fingers.push(Un(0.012, [capF(t0, t1, 0.026, 0.02), capF(t1, t2, 0.02, 0.014)]));
    tips.push({ b2: t1, b3: t2 });
    const hand = Un(0.012, [palm, ...fingers]);
    const hst: Strip = (p) => limbStrip(p, [0.585, 0.95, 0.05], W, 0.034, 1, 7);
    rs(fo, vs, bx([0.58, 1.03, 0.07], [0.12, 0.22, 0.16]), wrapped(hand, hst, 0.008), (x, y, z, n) => {
      const p: V = [x, y, z];
      for (const t of tips) {
        const u = along(p, t.b2, t.b3);
        if (u > 0.15) {
          if (u > 0.72 && dot(sub(p, L3(t.b2, t.b3, u)), nrm(sub(t.b3, t.b2))) > -0.01) return u > 0.9 ? PUPIL : BEAK.dk; // the nail
          return tone(SKIN, n, 0.04);
        }
      }
      const [k, fr] = hst(p);
      return linen(L, n, k, fr, 31, y);
    });
  }
  // the right fist round the scythe's haft
  {
    const fo = rig.m('fore_r');
    const ring = (y: number, a: number, r: number): V => [haftX(y) + Math.cos(a) * r, y, haftZ(y) + Math.sin(a) * r];
    const parts: F[] = [capF(WR, ring(1.06, -2.4, 0.08), 0.05, 0.052), ellF(ring(1.04, -2.55, 0.075), [0.05, 0.07, 0.045])];
    const nails: V[] = [];
    for (let k = 0; k < 4; k++) {
      const y = 1.09 - k * 0.04, r = HRm + 0.021;
      const as = [Math.PI * 1.25, Math.PI * 1.0, Math.PI * 0.72, Math.PI * 0.42, Math.PI * 0.18];
      const pts = as.map((a, i) => ring(y, a, r + (i === 0 ? 0.012 : 0)));
      for (let i = 0; i < pts.length - 1; i++) parts.push(capF(pts[i], pts[i + 1], 0.022 - i * 0.002, 0.02 - i * 0.002));
      parts.push(ellF(pts[1], [0.024, 0.023, 0.024]));
      nails.push(pts[4]);
    }
    const th0 = ring(1.11, -0.6, 0.075), th1 = ring(1.125, 0.3, HRm + 0.028), th2 = ring(1.12, 0.95, HRm + 0.02);
    parts.push(capF(th0, th1, 0.027, 0.022), capF(th1, th2, 0.022, 0.016));
    nails.push(th2);
    const fist = Un(0.012, parts);
    const fst: Strip = (p) => {
      const k = (p[1] * 1.0 + 0.02 * Math.atan2(p[2] - HZm, p[0] - HXm)) / 0.034;
      return [Math.floor(k), k - Math.floor(k)];
    };
    const fw = wrapped(fist, fst, 0.007);
    rs(fo, vs, bx([HXm - 0.03, 1.08, HZm - 0.02], [0.14, 0.16, 0.14]), (x, y, z) => smax(fw(x, y, z), HRm - Math.hypot(x - haftX(y), z - haftZ(y)), 0.004), (x, y, z, n) => {
      for (const p of nails) if (Math.hypot(x - p[0], y - p[1], z - p[2]) < 0.019) return BEAK.dk;
      const [k, fr] = fst([x, y, z]);
      return linen(L, n, k, fr, 33, y);
    });
  }

  // ---------------------------------------------------------------- the falcon head
  const head = rig.part('head', 'torso', P3(N));
  const HF = inH(headLocal), JF = inH(jawLocal);
  const eyeL = [1, -1].map((s) => toLocal(EYE_C(s), EYE_ROT(s)));
  const mal = [1, -1].map(malarF);
  const hb: Box = [add(N, [-0.32, -0.15, -0.3]), add(N, [0.32, 0.5, 0.5])];
  const EY = E ? EYE_X : EYE_N;
  /** plumage: a slate hood over the crown, nape and malar stripes; the face and throat pale silver */
  const plume = (q: V, n: V): number => {
    let hood = q[1] > 0.238 || (q[2] < 0.03 && q[1] > 0.1);
    for (const m of mal) if (m(q[0], q[1], q[2]) < 0) hood = true;
    const R = hood ? HOOD : PALE;
    const c = tone(R, n, 0.04);
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    const [a, b] = ay > ax && ay > az ? [q[0], q[2]] : az > ax ? [q[0], q[1] + q[2] * 0.3] : [q[1], q[2] + q[1] * 0.2];
    if (!hood) {
      const k = feathers(a, b, vs, 6, 6);
      return k === 1 ? mulRGB(c, 0.9) : c;
    }
    return featherTex(R, c, feathers(a, b, vs, 5, 5));
  };
  rs(head, vs, hb, (x, y, z) => smax(HF(x, y, z), -JF(x, y, z), 0.003), (x, y, z, n, d) => {
    const q = loc(x, y, z);
    if (JF(x, y, z) < 0.012) return d > -0.02 && n[1] > -0.5 ? BEAK.dk : MOUTH; // the gape line
    // the beak: horn, a lit culmen, darkening to the hook; the gold cere at its root
    if (beakL.f(q[0], q[1], q[2]) < 0.004 && q[2] > 0.19) {
      const [t] = beakL.at(q[0], q[1], q[2]);
      const c = tone(BEAK, n, 0.06);
      if (Math.abs(q[0]) < 0.008 && n[1] > 0.3) return BEAK.hi;
      return t > 0.72 ? shd(BEAK, c) : t < 0.2 ? lit(BEAK, c) : c;
    }
    if (cereF(q[0], q[1], q[2]) < 0.004 && q[2] > 0.13) return tone(CERE, n, 0.08);
    // gold eye-rings
    for (let i = 0; i < 2; i++) {
      const l = eyeL[i](q[0], q[1], q[2]);
      const r = Math.hypot(l[0] / EYE_RD[0], l[1] / EYE_RD[1]);
      if (l[2] > -0.03 && r < 1.38) return r < 1.22 ? tone(CERE, n, 0.1) : CERE.dk;
    }
    return plume(q, n);
  }, 0);
  for (const s of [1, -1]) {
    cv(head, vs, hb, inH(ellF(EYE_C(s), mul(EYE_RD, 1.08), EYE_ROT(s))));
    cv(head, vs, bx(wld([s * 0.03, 0.215, 0.215]), 0.04), inH(ellF([s * 0.03, 0.214, 0.214], [0.011, 0.011, 0.014]))); // nostril
  }
  // the ruff: two layered rows of feathers round the neck, flared when enraged; a raised crest
  {
    const rows = E ? [[16, 0.34, 1.6, 0.0], [14, 0.24, 1.2, 0.5]] : [[14, 0.2, 0.55, 0.0], [12, 0.14, 0.42, 0.5]];
    rows.forEach(([cnt, len, spread, off], row) => {
      for (let i = 0; i < cnt; i++) {
        const ang = Math.PI * 0.3 + ((i + off) / cnt) * Math.PI * 1.4; // 0 = front: round the sides and back, open at the throat
        const out: V = [Math.sin(ang), 0, Math.cos(ang)];
        const root: V = [out[0] * 0.125, 0.06 + row * 0.05, out[2] * 0.115 - 0.01];
        const dir = nrm([out[0] * spread, -1, out[2] * spread - 0.25]);
        const mid = add(add(root, mul(dir, len * 0.5)), mul(out, 0.02));
        const tip = add(root, mul(dir, len));
        const fe = loft([root, mid, tip], (t) => lerp(0.046, 0.006, Math.pow(t, 1.4)), () => 0.011, { ref: [out[2], 0, -out[0]], n: 2 });
        const R = row ? PALE : HOOD;
        rs(head, vs, bx(wld(mid), len * 0.8 + 0.06), inH(fe.f), (x, y, z, n) => {
          const q = loc(x, y, z);
          const [t, u] = fe.at(q[0], q[1], q[2]);
          const c = tone(R, n, 0.04);
          if (Math.abs(u) < 0.006 && t < 0.85) return lit(R, c); // the shaft
          return Math.abs(u) > lerp(0.046, 0.006, Math.pow(t, 1.4)) - 0.008 || frac(t * 5) < 0.12 ? shd(R, c) : c;
        }, 0);
      }
    });
    if (E)
      for (let i = 0; i < 5; i++) {
        const x0 = (i - 2) * 0.045;
        const root: V = [x0, 0.3 - Math.abs(i - 2) * 0.02, -0.14], tip: V = [x0 * 1.6, 0.46 - Math.abs(i - 2) * 0.05, -0.33];
        const fe = loft([root, L3(root, tip, 0.5), tip], (t) => lerp(0.032, 0.005, t), () => 0.01, { ref: [1, 0, 0], n: 2 });
        rs(head, vs, bx(wld(L3(root, tip, 0.5)), 0.25), inH(fe.f), (_x, _y, _z, n) => tone(HOOD, n, 0.04), 0);
      }
  }
  // the lower mandible
  const jaw = rig.part('jaw', 'head', P3(wld([0, 0.125, 0.1])));
  rs(jaw, vs, hb, JF, (x, y, z, n) => {
    const q = loc(x, y, z);
    if (HF(x, y, z) < -0.004) return MOUTH;
    const c = tone(BEAK, n, 0.02);
    return q[2] > 0.3 ? shd(BEAK, c) : lit(BEAK, c);
  }, 0);
  // the brows: heavy feathered shelves the engine tilts for expressions
  for (const s of [1, -1]) {
    const bc = wld(L3([s * 0.128, 0.272, 0.075], [s * 0.046, 0.267, 0.192], 0.5));
    const br = rig.part(s > 0 ? 'brow_l' : 'brow_r', 'head', P3(bc));
    const bf = capF([s * 0.13, 0.28, 0.07], [s * 0.044, 0.275, 0.2], 0.03, 0.022);
    rs(br, vs, bx(bc, 0.14), inH(bf), (x, y, z, n) => {
      const q = loc(x, y, z);
      if (HF(x, y, z) < -0.012 || q[1] < 0.265) return null;
      const c = tone(HOOD, n, 0.02);
      return featherTex(HOOD, c, feathers(q[0], q[2], vs, 3, 3));
    }, 0);
  }
  // the eyes: big moon eyes, glowing pale blue (red and silver when enraged)
  const eyeC: V3[] = [];
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const ec = wld(EYE_C(s));
    const em = rig.part(s > 0 ? 'eye_l' : 'eye_r', 'head', P3(ec));
    rs(em, vs, bx(ec, 0.07), inH(ellF(EYE_C(s), EYE_RD, EYE_ROT(s))), (x, y, z) => {
      const q = loc(x, y, z);
      const l = eyeL[i](q[0], q[1], q[2]);
      if (l[2] < 0.004) return EY.dk;
      const r = Math.hypot(l[0], l[1]);
      if (r < 0.012) return PUPIL;
      const lx = l[0] * s;
      if (lx > 0.006 && lx < 0.016 && l[1] > 0.009 && l[1] < 0.019) return 0xffffff;
      return r < 0.019 ? EY.core : r < 0.027 ? EY.hi : r < 0.033 ? EY.base : EY.ring;
    }, (c) => (c === PUPIL ? VF.SOLID : GLOW));
    eyeC.push(P3(add(ec, [0, 0, 0.03])));
  }
  return { head, eyeC };
}
/** pivots and sockets for khonsu.ts, in the rig's mesh coordinates */
export const KHONSU_AT = {
  handL: P3([0.58, 0.95, 0.06]),
  handR: P3([HXm, 1.03, HZm]),
  chest: P3([0, 2.0, 0.36]),
  cape: P3([0, 2.2, -0.33]),
  headTop: P3([0, 3.59, 0.17]),
  headY: 2.64,
};

// ====================================================================== THE HAND OF KHONSU (1/24 m, ~12 m)
const HVS = 1 / 24;
const HP3 = (p: V): V3 => [p[0] / HVS + 0.5, p[1] / HVS, p[2] / HVS];
interface Finger {
  n: string;
  x: number;
  y: number;
  r: number;
  L: number[];
  rest: V3[];
  ring?: number;
}
const FINGERS: Finger[] = [
  { n: 'f1', x: 1.06, y: 4.0, r: 0.37, L: [1.44, 1.0, 0.83], rest: [[0.1, 0, -0.07], [0.16, 0, 0], [0.12, 0, 0]], ring: 0xdbe6ff },
  { n: 'f2', x: 0.28, y: 4.17, r: 0.385, L: [1.56, 1.11, 0.89], rest: [[0.08, 0, -0.01], [0.14, 0, 0], [0.12, 0, 0]] },
  { n: 'f3', x: -0.5, y: 4.06, r: 0.36, L: [1.44, 1.06, 0.83], rest: [[0.12, 0, 0.05], [0.17, 0, 0], [0.13, 0, 0]], ring: LAP.hi },
  { n: 'f4', x: -1.17, y: 3.67, r: 0.31, L: [1.11, 0.83, 0.67], rest: [[0.16, 0, 0.14], [0.2, 0, 0], [0.15, 0, 0]] },
];
const FZ = -0.067; // finger axis depth
const THUMB: V[] = [[1.33, 0.89, 0.17], [2.0, 1.89, 0.44], [2.39, 2.78, 0.61], [2.61, 3.56, 0.67]];

/** skin: plane tone; fine staggered creases on the back, flexion creases and palm lines in front */
function skin(x: number, y: number, z: number, n: V, front: boolean) {
  const c = tone(SKIN, n, 0.04);
  if (front) return c;
  const [a, b] = faceUV(x, y, z, n);
  const k = grain(a, b, HVS, 6, 9);
  return k === 1 ? mulRGB(c, 0.9) : k === 2 ? mulRGB(c, 1.05) : c;
}

export function khonsuHandHD(): RigSpec {
  const rig = new TRig('khonsu_hand', HVS);
  const vs = HVS;
  // ---------------------------------------------------------------- palm and back of the hand
  const palm = rig.part('palm', undefined, HP3([0, 0, 0]));
  const slab = loft([[0, 0.05, -0.1], [0, 1.3, -0.12], [0, 2.6, -0.1], [0, 3.75, -0.08]], (t) => lerp(1.22, 1.6, sstep(0, 0.6, t)), (t) => lerp(0.44, 0.36, t), { n: 3.2 });
  const padsF: F[] = [ellF([0.92, 1.0, 0.22], [0.56, 0.9, 0.3]), ellF([-0.95, 1.1, 0.16], [0.46, 1.0, 0.26]), ellF([0, 0.3, 0.06], [1.1, 0.36, 0.38])];
  const backF: F[] = [];
  for (const f of FINGERS) {
    padsF.push(ellF([f.x, f.y - 0.18, 0.2], [0.3, 0.22, 0.19]));
    backF.push(ellF([f.x, f.y - 0.12, -0.42], [0.26, 0.22, 0.2])); // MCP knuckle
    backF.push(capF([f.x * 0.3, 0.45, -0.47], [f.x * 0.95, f.y - 0.3, -0.5], 0.07, 0.065)); // extensor tendon
  }
  const veins = [capF([0.3, 0.3, -0.47], [0.55, 1.6, -0.5], 0.04, 0.035), capF([0.55, 1.6, -0.5], [0.25, 2.6, -0.48], 0.035, 0.03), capF([-0.4, 0.4, -0.47], [-0.7, 2.0, -0.49], 0.035, 0.03)];
  const cupF = ellF([0, 2.15, 0.62], [0.78, 0.98, 0.3]);
  const handF0 = Un(0.12, [slab.f, ...padsF]);
  const handF: F = (x, y, z) => smax(smin(smin(handF0(x, y, z), Un(0.06, backF)(x, y, z), 0.1), Un(0.04, veins)(x, y, z), 0.05), -cupF(x, y, z), 0.15);
  const palmLines: F[] = [capF([-1.3, 3.05, 0.3], [0.1, 3.2, 0.3], 0.03, 0.03), capF([0.1, 3.2, 0.3], [0.8, 3.45, 0.3], 0.03, 0.03), capF([-1.2, 2.5, 0.3], [0.9, 2.75, 0.3], 0.03, 0.03), capF([0.95, 2.6, 0.3], [0.5, 1.3, 0.3], 0.03, 0.03), capF([0.5, 1.3, 0.3], [0.45, 0.5, 0.3], 0.03, 0.03)];
  // cross-wraps over the back of the hand: two strips from the wrist between the knuckles and round the palm
  const wrapBands: [V, V][] = [[[-0.9, 0.3, 0], [0.75, 3.1, 0]], [[0.95, 0.4, 0], [-0.6, 2.7, 0]]];
  const bandOn = (x: number, y: number, z: number) => {
    if (Math.abs(y - 0.5) < 0.17) return x * 0.3 + 0.5;
    if (Math.abs(y - 3.05 - x * 0.08) < 0.15) return x * 0.3 + 0.2;
    if (z > -0.15) return -1;
    for (const [a, b] of wrapBands) {
      const t = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), 0, 1);
      if (Math.hypot(x - lerp(a[0], b[0], t), y - lerp(a[1], b[1], t)) < 0.16) return t;
    }
    return -1;
  };
  rs(palm, vs, [[-1.8, -0.2, -0.85], [1.8, 4.3, 0.75]], handF, (x, y, z, n) => {
    const front = z > -0.05 && n[2] > -0.1;
    if (front) {
      for (const l of palmLines) if (l(x, y, z) < 0 && n[2] > 0.3) return shd(SKIN, tone(SKIN, n, 0.04));
      // the crescent-and-disc burnt into the palm (its only glow)
      const a = Math.hypot(x, y - 1.95), b = Math.hypot(x, y - 2.28), c = Math.hypot(x, y - 2.3);
      if (n[2] > 0.4 && ((a < 0.95 && b > 0.84 && y < 2.75) || Math.abs(c - 0.45) < 0.045)) return a < 0.95 && b > 0.84 ? 0xd9cfa6 : 0xc9bf98;
    }
    return skin(x, y, z, n, front);
  }, (c) => (c === 0xd9cfa6 ? VF.EMISSIVE | VF.SOLID : 0));
  rs(palm, vs, [[-1.8, 0.0, -0.9], [1.8, 3.5, 0.8]], (x, y, z) => Math.max(handF(x, y, z) - 0.07, bandOn(x, y, z) < 0 ? 1 : -1), (x, y, z, n) => {
    const t = bandOn(x, y, z);
    const c = tone(LIN, n, 0.06);
    const k = frac((t * 3.2 + (z > 0 ? 0.5 : 0)) * 3);
    return k < 0.1 ? shd(LIN, c) : k > 0.9 ? lit(LIN, c) : c;
  }, 0);
  // ---------------------------------------------------------------- fingers: phalanges, joints, creases, nail beds, rings
  for (const f of FINGERS) {
    let y0 = f.y;
    let parent = 'palm';
    for (let k = 0; k < 3; k++) {
      const name = `${f.n}_${k + 1}`;
      const m = rig.part(name, parent, HP3([f.x, y0, FZ]), f.rest[k]);
      const y1 = y0 + f.L[k];
      const r0 = f.r * (1 - k * 0.11), r1 = f.r * (1 - (k + 1) * 0.11);
      const a: V = [f.x, y0 + 0.02, FZ], b: V = [f.x, y1 - (k === 2 ? r1 * 0.5 : 0.02), FZ];
      const parts: F[] = [capF(a, b, r0, r1), ellF([f.x, y0 + 0.09, FZ - r0 * 0.35], [r0 * 0.95, 0.2, r0 * 0.8]), ellF([f.x, (y0 + y1) / 2, FZ + r0 * 0.38], [r0 * 0.8, (y1 - y0) * 0.36, r0 * 0.6])];
      const nailF = ellF([f.x, y1 - r1 * 1.1, FZ - r1 * 0.72], [r1 * 0.74, r1 * 1.5, r1 * 0.35]);
      if (k === 2) parts.push(nailF);
      const PF2 = Un(0.05, parts);
      rs(m, vs, [[f.x - r0 - 0.1, y0 - 0.15, FZ - r0 - 0.15], [f.x + r0 + 0.1, y1 + 0.1, FZ + r0 + 0.15]], PF2, (x, y, z, n) => {
        const front = z > FZ + 0.02;
        const v = y - y0;
        if (k === 2 && nailF(x, y, z) < 0.008 && z < FZ - r1 * 0.3) {
          // the nail: a cuticle line, a pale lunula, the plate, a lighter free edge
          const u = (y - (y1 - r1 * 2.6)) / (r1 * 2.4);
          if (u < 0.07) return NAIL.cut;
          if (u < 0.26) return NAIL.lun;
          if (u > 0.9) return NAIL.hi;
          return n[1] > 0.3 ? NAIL.hi : z < FZ - r1 * 0.95 ? NAIL.base : NAIL.sh;
        }
        // flexion creases in front, knuckle wrinkles on the back
        if (front && (Math.abs(v - 0.08) < 0.022 || Math.abs(v - 0.17) < 0.018 || (k < 2 && Math.abs(v - (y1 - y0) + 0.06) < 0.02))) return shd(SKIN, tone(SKIN, n, 0.04));
        if (!front && v < 0.32 && v > 0.04 && Math.abs(frac(v / 0.09 + Math.abs(x - f.x) * 0.6) - 0.5) < 0.12) return mulRGB(tone(SKIN, n, 0.04), 0.86);
        return skin(x, y, z, n, true);
      }, 0);
      if (k === 0 && f.ring) {
        // a gold ring with a stone set on the back
        const ry = y0 + 0.55;
        rs(m, vs, [[f.x - r0 - 0.15, ry - 0.2, FZ - r0 - 0.3], [f.x + r0 + 0.15, ry + 0.2, FZ + r0 + 0.15]], (x, y, z) => Math.min(Math.max(PF2(x, y, z) - 0.06, Math.abs(y - ry) - 0.08), ellF([f.x, ry, FZ - r0 - 0.07], [0.13, 0.12, 0.08])(x, y, z)), (_x, y, z, n) => {
          if (z < FZ - r0 - 0.04) return z < FZ - r0 - 0.11 ? f.ring! : tone(GLD, n, 0.2);
          return Math.abs(y - ry) < 0.025 ? GLD.dk : tone(GLD, n, 0.14);
        }, (c) => (c === f.ring ? (f.n === 'f1' ? VF.METAL | VF.SOLID : VF.SOLID) : METAL));
      }
      parent = name;
      y0 = y1;
    }
  }
  // thumb
  {
    let parent = 'palm';
    for (let k = 0; k < 3; k++) {
      const name = `t_${k + 1}`;
      const m = rig.part(name, parent, HP3(THUMB[k]), k === 0 ? undefined : [0.08, 0, 0]);
      const r0 = 0.49 - k * 0.06, r1 = 0.49 - (k + 1) * 0.06;
      const a = THUMB[k], b = THUMB[k + 1];
      const ax = nrm(sub(b, a));
      const back = nrm([-0.35, 0, -1]);
      const parts: F[] = [capF(a, b, r0, r1), ellF(add(L3(a, b, 0.5), [0, 0, 0.18]), [r0 * 0.75, 0.32, r0 * 0.55])];
      const nailC = add(sub(b, mul(ax, r1 * 1.3)), mul(back, r1 * 0.7));
      const nailF = ellF(nailC, [r1 * 0.75, r1 * 1.4, r1 * 0.35], [0.2, -0.35, -0.3]);
      if (k === 2) parts.push(nailF);
      const TF2 = Un(0.06, parts);
      rs(m, vs, segBox(a, b, r0 + 0.2), TF2, (x, y, z, n) => {
        const p: V = [x, y, z];
        if (k === 2 && nailF(x, y, z) < 0.01 && dot(sub(p, b), back) > -r1 * 0.2) {
          const u = along(p, sub(b, mul(ax, r1 * 2.6)), b);
          return u < 0.08 ? NAIL.cut : u < 0.28 ? NAIL.lun : u > 0.9 ? NAIL.hi : NAIL.base;
        }
        const front = dot(n, back) < 0;
        const t = along(p, a, b);
        if (front && Math.abs(t - 0.12) < 0.04) return shd(SKIN, tone(SKIN, n, 0.04));
        return skin(x, y, z, n, front);
      }, 0);
      parent = name;
    }
  }
  // ---------------------------------------------------------------- the wrist sleeve: overlapping strips tearing into a frayed edge
  const sleeveR = (y: number) => lerp(1.32, 1.6, clamp(-y / 4, 0, 1)) + 0.05 * Math.sin(y * 1.7);
  const SW = 0.3;
  const sStrip: Strip = (p) => {
    const a = Math.atan2(p[2] + 0.05, p[0]);
    const k = (p[1] + (a / (Math.PI * 2)) * SW + 0.12 * p[0] * 0.3) / SW;
    return [Math.floor(k), k - Math.floor(k)];
  };
  const tornAt = (k: number, a: number) => -3.1 - 0.95 * ihash(k, Math.floor(((a + Math.PI) / (Math.PI * 2)) * 7), 1); // each strip ends where it tore
  const sleeveF: F = (x, y, z) => {
    const r = Math.hypot(x / 1.12, (z + 0.05) / 0.78);
    const R = sleeveR(y) * 0.86;
    const [k, fr] = sStrip([x, y, z]);
    const a = Math.atan2(z + 0.05, x);
    const d = Math.max((r - R) * 0.8 - 0.07 * (1 - fr), y - 0.55, tornAt(k, a) - y);
    return d;
  };
  rs(palm, vs, [[-1.95, -4.2, -1.45], [1.95, 0.6, 1.4]], sleeveF, (x, y, z, n) => {
    const [k, fr] = sStrip([x, y, z]);
    const a = Math.atan2(z + 0.05, x);
    if (y < tornAt(k, a) + 0.09) return LIN.dk; // the frayed lip
    return linen(LIN, n, k, fr, 41, 9);
  }, 0);
  // threads hanging off the torn edge
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + ihash(i, 2, 3) * 0.2;
    const r0 = sleeveR(-3.2) * 0.86;
    const p0: V = [Math.cos(a) * r0 * 1.12, -3.0 - ihash(i, 4, 1) * 0.7, Math.sin(a) * r0 * 0.78 - 0.05];
    const len = 0.5 + ihash(i, 5, 2) * 0.9;
    const p1 = add(p0, [Math.cos(a) * 0.12, -len * 0.55, Math.sin(a) * 0.1]), p2 = add(p0, [Math.cos(a) * 0.08 + 0.1 * Math.sin(i), -len, Math.sin(a) * 0.08]);
    rs(palm, vs, segBox(p0, p2, 0.2), Un(0.02, [capF(p0, p1, 0.05, 0.04), capF(p1, p2, 0.04, 0.025)]), (_x, _y, _z, n) => (n[1] < 0 ? LIN.sh : LIN.base), 0);
  }
  // loose ribbons: strips that tore free, each its own part so they drift
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const rr = sleeveR(-2.5) * 0.86;
    const p0: V = [Math.cos(a) * rr * 1.12, -2.2 - (i % 3) * 0.45, Math.sin(a) * rr * 0.78 - 0.05];
    const m = rig.part(`ribbon${i + 1}`, 'palm', HP3(p0));
    const len = 1.6 + (i % 3) * 0.55;
    const out: V = [Math.cos(a), 0, Math.sin(a)];
    const pts: V[] = [p0, add(p0, add(mul(out, 0.2), [0, -len * 0.35, 0])), add(p0, add(mul(out, 0.28), [0.1 * Math.sin(i * 2), -len * 0.7, 0])), add(p0, add(mul(out, 0.22), [0, -len, 0.08]))];
    const rb = loft(pts, (t) => lerp(0.13, 0.11, t), () => 0.035, { ref: [out[2], 0, -out[0]], n: 2.5 });
    rs(m, vs, [add(p0, [-0.6, -len - 0.2, -0.6]), add(p0, [0.6, 0.2, 0.6])], (x, y, z) => {
      const [t, u] = rb.at(x, y, z);
      const d = rb.f(x, y, z);
      // the last fifth splits into threads
      return t > 0.8 && frac((u + 0.2) / 0.07) > 0.55 ? Math.max(d, 0.01) : d;
    }, (x, y, z, n) => {
      const [t, u] = rb.at(x, y, z);
      const c = tone(LIN, n, 0.06);
      if (t > 0.8) return LIN.sh;
      return Math.abs(u) > 0.1 ? shd(LIN, c) : frac(t * 6) < 0.1 ? shd(LIN, c) : c;
    }, 0);
  }
  return rig.build({
    kind: 'khonsu_hand',
    height: (36 + 38 + 36) / 9,
    palmCenter: [0, 19 / 9, 4 / 9],
    fingertip: [0.28, 4.17 + 1.56 + 1.11 + 0.89, FZ],
    wristRadius: 13 / 9,
    curlAxis: 'x+',
    swing: rig.parts.filter((p) => /^ribbon\d+$/.test(p.name)).map((p) => p.name),
  });
}
