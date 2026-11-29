// ANUBIS, judge of the dead: the codex / hub god (registry `anubis`) and, scaled up, the Weighing's
// soul avatar (anubis/realm.ts `realm_anubis_soul`). One SDF sculpt on the design grid
// (models/CONTRACT.md "Character and boss art rules"; method of enemies/sethos.ts):
//  - head: a real jackal skull. A flat-topped cranium with a brow shelf, a tapered, slender snout
//    and a light charcoal muzzle plane, a black glossy nose, a hinged lower jaw; almond gold eyes
//    with slit pupils and a light catch in a gold-lined kohl mask whose tail sweeps back to the
//    ear; tall pointed ears cupped forward with warm inner fur; striped lapis-and-gold lappets.
//  - body: lean and godly, with named muscle masses (trapezius, pectorals, serratus, six-pack,
//    obliques, deltoids, biceps, triceps, forearm bellies, quads and the vastus teardrop, calves),
//    short blue-black fur locks flowing down every limb, plane-grouped sheen.
//  - regalia: a beaded usekh collar, a pleated gold shendyt with an engraved glyph hem and a
//    glyph-column apron, an inlaid belt, armbands and engraved bracers, gold sandals.
//  - pose: arms off the body; the right fist round a lapis was-sceptre planted on the ground.
// The figure is sculpted in its final pose; each arm part is stored in its rest frame and carries
// the pose as its rest rotation (the same rotations the Weighing's animation sets by default), so
// the elbows and the grip are sculpted, not bent. Rig parts and sockets follow the Weighing
// (scenes/AnubisTrial.ts) and the codex puppet.
import type { RigSpec, V3 } from '../../../engine/voxel/Rig';
import { RBm, Sc, VF, mix } from '../enemies/real/sculpt';
import { Box, F, GLOW, L3, METAL, Paint, Ramp, Un, V, add, capF, carve, clamp, dot, ellF, faceUV, frac, glyphBand, glyphCol, hammer, lerp, lit, locks, loft, mul, nrm, rast, shd, smax, smin, sstep, sub, toLocal, toWorld, tone } from '../enemies/sdf';
import { defaultExpressions } from '../toon/humanoid';

export const ANUBIS_EXPRESSIONS = ['neutral', 'angry', 'judging', 'defeated'];
/** the Weighing's soul avatar is the same god at this scale (~10.2 m to the ear tips) */
export const ANUBIS_TRIAL_SCALE = 2.23;
const AVS = 1 / 58; // the design grid (codex metres, 4.6 m to the ear tips)

// ====================================================================== palette: black, gold, lapis (+ the gold eyes)
const FUR: Ramp = { hi: 0x6c7198, lt: 0x464b6c, base: 0x2b2e45, sh: 0x191a2c, dk: 0x0b0b15 }; // blue-black hide
const MUZ: Ramp = { hi: 0x7d7e92, lt: 0x606174, base: 0x48495a, sh: 0x323340, dk: 0x1c1c26 }; // charcoal muzzle plane
const EARF: Ramp = { hi: 0x9a8670, lt: 0x7a6858, base: 0x5c4c42, sh: 0x40342e, dk: 0x1e1716 }; // warm inner-ear fur
const GLD: Ramp = { hi: 0xffe39a, lt: 0xf2c55a, base: 0xd69c2e, sh: 0x9c661a, dk: 0x5c380c };
const LAP: Ramp = { hi: 0x7398dc, lt: 0x416bbc, base: 0x2d509c, sh: 0x1f3b78, dk: 0x14244c };
const TRQ: Ramp = { hi: 0x8eeadb, lt: 0x4ccab8, base: 0x2a9e8e, sh: 0x1c7066, dk: 0x0e403a };
const CRN: Ramp = { hi: 0xf2906a, lt: 0xd65a3c, base: 0xb23c28, sh: 0x86281a, dk: 0x50160c };
const EYE = { core: 0xfff4c0, hi: 0xffd65a, base: 0xf0a42a, dk: 0x9a560e, pupil: 0x080404, catch: 0xffffff };
const KOHL = 0x07070c, NOSE = 0x0a0a12, NOSE_HI = 0x4a4c64, MOUTH = 0x3a0e14, IVORY = 0xeadcbc, NAIL = 0x5e6074;
const GOLDS = new Set([GLD.hi, GLD.lt, GLD.base, GLD.sh, GLD.dk]);
const goldFl = (c: number) => (GOLDS.has(c) ? METAL : 0);

// ====================================================================== pose maths (three.js Euler XYZ)
type M = number[];
function rxyz(a: number, b: number, c: number): M {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  // Rx * Ry * Rz
  return [cb * cc, -cb * sc, sb, sa * sb * cc + ca * sc, -sa * sb * sc + ca * cc, -sa * cb, -ca * sb * cc + sa * sc, ca * sb * sc + sa * cc, ca * cb];
}
const mv = (R: M, v: V): V => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const mtv = (R: M, v: V): V => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
/** a chain of rotated parts, root first: the pivot (rest frame) and the pose rotation of each */
interface Lk {
  piv: V;
  R: M;
}
const fwdC = (ch: Lk[]) => (p: V): V => {
  let q = p;
  for (let i = ch.length - 1; i >= 0; i--) q = add(ch[i].piv, mv(ch[i].R, sub(q, ch[i].piv)));
  return q;
};
const invC = (ch: Lk[]) => (q: V): V => {
  let p = q;
  for (const l of ch) p = add(l.piv, mtv(l.R, sub(p, l.piv)));
  return p;
};
const rotC = (ch: Lk[]) => (n: V): V => {
  let q = n;
  for (let i = ch.length - 1; i >= 0; i--) q = mv(ch[i].R, q);
  return q;
};
/** rasterise a posed shape into a part stored in its rest frame */
function posed(s: Sc, ch: Lk[], box: Box, f: F, paint: Paint, fl: number | ((c: number) => number) = goldFl) {
  const flag = typeof fl === 'number' ? fl : (c: number) => fl(c);
  if (!ch.length) return rast(s, box, f, paint, flag);
  const T = fwdC(ch), Rn = rotC(ch), I = invC(ch);
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < 8; k++) {
    const c = I([box[k & 1][0], box[(k >> 1) & 1][1], box[(k >> 2) & 1][2]]);
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], c[i] - 0.03);
      hi[i] = Math.max(hi[i], c[i] + 0.03);
    }
  }
  rast(s, [lo, hi], (x, y, z) => {
    const q = T([x, y, z]);
    return f(q[0], q[1], q[2]);
  }, (x, y, z, n, d) => {
    const q = T([x, y, z]);
    return paint(q[0], q[1], q[2], Rn(n), d);
  }, flag);
}
const bx = (c: V, r: V): Box => [sub(c, r), add(c, r)];
const segBox = (a: V, b: V, r: number): Box => [[Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]];
const along = (p: V, a: V, b: V) => clamp(dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a)), 0, 1);

// ====================================================================== the posed figure (metres, left = +X, faces +Z)
const A: V = [0.35, 0.15, -0.02], K: V = [0.3, 1.07, 0.07], HP: V = [0.235, 1.96, 0];
const S: V = [0.62, 3.18, 0.02], N: V = [0, 3.55, 0.12];
const SR: V = [-S[0], S[1], S[2]];
// left arm hangs off the body, elbow soft, the open hand turned to the thigh
const EL: V = [0.87, 2.5, -0.04], WL: V = [0.99, 1.93, 0.13];
// right arm: the forearm forward, the fist round the planted sceptre
const ER: V = [-0.85, 2.52, -0.07], WR: V = [-0.9, 2.08, 0.35];
const GX = -0.915, GZ = 0.47, GY = 1.98; // the sceptre's axis and the grip height
const ROT: Record<string, V3> = { arm_l: [0.04, 0, 0.1], fore_l: [-0.15, 0, 0], lfing: [0, 0, -0.18], lindex: [0, 0, -0.15], arm_r: [-0.16, 0, -0.07], fore_r: [-0.6, 0, 0], hand_r: [0.08, 0, 0], weapon: [0.68, 0, 0] };
const PITCH = 0.08; // the head bows a little over the scales

// ====================================================================== finishes
/** short fur: plane tone from the painted light, then locks flowing down the form */
function fur(R: Ramp, x: number, y: number, z: number, n: V, w = 3, h = 6, bias = 0.02) {
  const c = tone(R, n, bias);
  const [a, b] = faceUV(x, y, z, n);
  const k = locks(a, b, AVS, w, h);
  return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
}
const gold = (x: number, y: number, z: number, n: V, cell = 0.05) => hammer(GLD, tone(GLD, n, 0.1), x, y, z, n, cell);
/** a bead row: bead cells along s (metres), each with a dark parting and a lit crown */
function beads(R: Ramp, n: V, s: number, t: number, len: number) {
  const c = tone(R, n, 0.12);
  const f = frac(s / len);
  if (f < 0.16) return R.dk;
  if (Math.abs(t) < 0.3 && f > 0.4 && f < 0.62) return lit(R, c);
  return c;
}

// ====================================================================== body masses (posed)
function torsoF(): F {
  const big: F[] = [
    ellF([0, 2.33, 0.0], [0.29, 0.17, 0.21]), // waist
    ellF([0, 2.53, 0.04], [0.31, 0.24, 0.23]), // abdomen
    ellF([0, 2.86, 0.03], [0.43, 0.36, 0.28]), // ribcage
    capF([0, 3.18, -0.03], [0, 3.52, 0.08], 0.165, 0.135), // neck column
  ];
  const fine: F[] = [];
  for (const s of [1, -1]) {
    big.push(ellF([s * 0.19, 2.99, 0.19], [0.21, 0.13, 0.11], [0.12, 0, s * -0.14])); // pectoral
    big.push(ellF([s * 0.3, 2.74, -0.03], [0.15, 0.32, 0.21])); // lat
    big.push(ellF([s * 0.22, 3.0, -0.19], [0.18, 0.2, 0.09])); // shoulder blade
    big.push(capF([s * 0.08, 3.44, -0.06], [s * 0.5, 3.25, -0.02], 0.1, 0.075)); // trapezius
    fine.push(capF([s * 0.05, 3.2, 0.17], [s * 0.5, 3.23, 0.08], 0.032, 0.03)); // collarbone
    fine.push(capF([s * 0.09, 3.5, 0.03], [s * 0.035, 3.24, 0.15], 0.042, 0.04)); // sternocleidomastoid
    fine.push(ellF([s * 0.245, 2.42, 0.07], [0.1, 0.15, 0.15])); // oblique
    for (let r = 0; r < 3; r++) fine.push(ellF([s * 0.075, 2.69 - r * 0.115, 0.215 - r * 0.004], [0.068, 0.05, 0.05])); // rectus
    for (let i = 0; i < 3; i++) fine.push(ellF([s * 0.315, 2.87 - i * 0.075, 0.15 - i * 0.012], [0.04, 0.028, 0.05], [0, 0, s * 0.5])); // serratus
  }
  fine.push(ellF([0, 2.37, 0.18], [0.12, 0.08, 0.06])); // lower belly
  const b = Un(0.07, big), f = Un(0.03, fine);
  return (x, y, z) => smin(b(x, y, z), f(x, y, z), 0.035);
}
function pelvisF(): F {
  const fs: F[] = [ellF([0, 2.03, -0.02], [0.35, 0.2, 0.25])];
  for (const s of [1, -1]) fs.push(ellF([s * 0.14, 1.95, -0.12], [0.16, 0.19, 0.14]), ellF([s * HP[0], HP[1], HP[2]], [0.165, 0.17, 0.17]));
  return Un(0.06, fs);
}
function thighF(s: number): F {
  const H: V = [s * HP[0], HP[1], HP[2]], Kn: V = [s * K[0], K[1], K[2]];
  const at = (t: number, o: V): V => add(L3(H, Kn, t), [s * o[0], o[1], o[2]]);
  return Un(0.05, [
    capF(H, Kn, 0.21, 0.135),
    ellF(at(0.4, [0.01, 0, 0.06]), [0.16, 0.33, 0.15]), // rectus femoris
    ellF(at(0.5, [0.08, 0, -0.01]), [0.09, 0.3, 0.12]), // vastus lateralis
    ellF(at(0.8, [-0.065, 0, 0.04]), [0.075, 0.12, 0.075]), // vastus medialis teardrop
    ellF(at(0.45, [0, 0, -0.07]), [0.13, 0.3, 0.12]), // hamstrings
  ]);
}
function shinF(s: number): F {
  const Kn: V = [s * K[0], K[1], K[2]], An: V = [s * A[0], A[1], A[2]];
  const at = (t: number, o: V): V => add(L3(Kn, An, t), [s * o[0], o[1], o[2]]);
  const yaw = s * 0.12;
  const toe = (q: V): V => [An[0] + Math.cos(yaw) * q[0] + Math.sin(yaw) * q[2], q[1], An[2] - Math.sin(yaw) * q[0] + Math.cos(yaw) * q[2]];
  const foot = loft([toe([0, 0.09, -0.12]), toe([0, 0.085, 0.04]), toe([s * 0.01, 0.06, 0.2]), toe([s * 0.015, 0.04, 0.3])], (t) => lerp(0.075, 0.085, t), (t) => lerp(0.085, 0.035, Math.pow(t, 0.9)), { n: 2.6, wedge: 0.15 });
  const fs: F[] = [
    ellF(add(Kn, [0, 0.01, 0.075]), [0.065, 0.07, 0.05]), // kneecap
    ellF(add(Kn, [0, 0, -0.01]), [0.12, 0.12, 0.12]),
    capF(Kn, An, 0.12, 0.07),
    ellF(at(0.27, [0.02, 0, -0.065]), [0.11, 0.2, 0.11]), // gastrocnemius
    capF(at(0.1, [0.03, 0, 0.06]), at(0.75, [0.02, 0, 0.055]), 0.045, 0.03), // tibialis
    ellF(add(An, [s * 0.05, 0, 0]), [0.04, 0.045, 0.045]),
    ellF(add(An, [s * -0.045, 0.01, 0]), [0.04, 0.045, 0.045]), // ankle bones
    (x, y, z) => Math.max(foot.f(x, y, z), 0.035 - y),
    (x, y, z) => Math.max(foot.f(x, y + 0.03, z) - 0.014, y - 0.045, -y), // the sandal sole
  ];
  for (let i = 0; i < 5; i++) {
    const o = (i - 2) * 0.034 * s;
    const b = toe([o, 0.05, 0.28 - Math.abs(i - 1) * 0.012]), t = toe([o * 1.08, 0.045, 0.36 - Math.abs(i - 1) * 0.02 - (i === 4 ? 0.02 : 0)]);
    fs.push(capF(b, t, i === 0 ? 0.026 : 0.02, i === 0 ? 0.024 : 0.017));
  }
  return Un(0.04, fs);
}
function upperArmF(Sh: V, El: V, s: number): F {
  const ax = nrm(sub(El, Sh));
  const off = (t: number, o: V): V => add(L3(Sh, El, t), o);
  // the biceps sits on the front of the bone, the triceps behind (front = the arm's own forward)
  const fwd = nrm(sub([0, 0, 1], mul(ax, ax[2])));
  return Un(0.05, [
    ellF(add(Sh, [s * 0.045, 0.02, 0]), [0.165, 0.155, 0.165]), // deltoid
    capF(Sh, El, 0.125, 0.09),
    capF(off(0.28, mul(fwd, 0.045)), off(0.78, mul(fwd, 0.04)), 0.075, 0.065), // biceps
    capF(off(0.2, mul(fwd, -0.055)), off(0.72, mul(fwd, -0.05)), 0.08, 0.06), // triceps
  ]);
}
function foreArmF(El: V, Wr: V, s: number): F {
  const off = (t: number, o: V): V => add(L3(El, Wr, t), o);
  return Un(0.045, [
    ellF(El, [0.088, 0.088, 0.088]),
    capF(El, Wr, 0.095, 0.058),
    capF(off(0.05, [s * 0.035, 0, 0.02]), off(0.55, [s * 0.02, 0, 0.015]), 0.085, 0.06), // brachioradialis / extensors
    capF(off(0.1, [s * -0.03, 0, -0.01]), off(0.6, [s * -0.015, 0, -0.01]), 0.075, 0.05), // flexors
  ]);
}

// ====================================================================== the head (local frame on the atlas)
const loc = toLocal(N, [PITCH, 0, 0]);
const wld = toWorld(N, [PITCH, 0, 0]);
const EYE_E = (s: number): V => [s * 0.112, 0.205, 0.245];
const EYE_ROT = (s: number): V => [0, s * 0.32, s * -0.12];
const EYE_R: V = [0.056, 0.03, 0.034];
const EAR: V[] = [[0.1, 0.3, -0.06], [0.135, 0.55, -0.09], [0.172, 0.8, -0.11], [0.2, 1.02, -0.12]];
const headLocal = (() => {
  const cran = ellF([0, 0.2, -0.04], [0.175, 0.175, 0.23]);
  const cranF: F = (x, y, z) => smax(smax(cran(x, y, z), y - 0.345, 0.04), Math.abs(x) - 0.168, 0.03);
  const parts: F[] = [cranF, ellF([0, 0.12, -0.16], [0.14, 0.15, 0.12]), ellF([0, 0.235, 0.17], [0.12, 0.1, 0.1]), ellF([0, 0.04, -0.02], [0.15, 0.13, 0.15])];
  const lips: F[] = [];
  for (const s of [1, -1]) {
    parts.push(capF([s * 0.13, 0.1, 0.2], [s * 0.16, 0.13, -0.02], 0.052, 0.062)); // cheekbone
    parts.push(ellF([s * 0.112, 0.2, 0.2], [0.075, 0.06, 0.07])); // orbit
    parts.push(capF([s * 0.168, 0.272, 0.15], [s * 0.04, 0.268, 0.27], 0.034, 0.028)); // brow shelf
    lips.push(loft([[s * 0.084, 0.05, 0.2], [s * 0.08, 0.036, 0.38], [s * 0.062, 0.03, 0.54], [s * 0.04, 0.036, 0.68]], () => 0.028, (t) => lerp(0.052, 0.034, t)).f);
  }
  const snout = loft([[0, 0.175, 0.2], [0, 0.16, 0.35], [0, 0.135, 0.5], [0, 0.106, 0.62], [0, 0.082, 0.7]], (t) => lerp(0.108, 0.045, Math.pow(t, 0.85)), (t) => lerp(0.108, 0.05, Math.pow(t, 1.1)), { n: 2.5, wedge: 0.22 });
  const skull = Un(0.05, parts);
  const muzzle = Un(0.03, [snout.f, ...lips, ellF([0, 0.083, 0.713], [0.042, 0.034, 0.034])]);
  const f: F = (x, y, z) => smin(skull(x, y, z), muzzle(x, y, z), 0.06);
  const jawL = loft([[0, 0.0, 0.06], [0, -0.03, 0.28], [0, -0.034, 0.48], [0, -0.026, 0.64]], (t) => lerp(0.125, 0.036, t), (t) => lerp(0.074, 0.03, t), { n: 2.4, wedge: -0.1 });
  const jaw = Un(0.04, [jawL.f, ellF([0.118, 0.02, 0.07], [0.058, 0.082, 0.1]), ellF([-0.118, 0.02, 0.07], [0.058, 0.082, 0.1])]);
  return { f, jaw };
})();
const inHead = (fn: F): F => (x, y, z) => {
  const q = loc(x, y, z);
  return fn(q[0], q[1], q[2]);
};
const earLoft = (s: number) => {
  const yaw = 0.34;
  return loft(EAR.map((p) => [s * p[0], p[1], p[2]] as V), (t) => lerp(0.118, 0.01, Math.pow(t, 0.92)), (t) => lerp(0.072, 0.02, t), { ref: [Math.cos(yaw), 0, -s * Math.sin(yaw)], n: 2.2 });
};
const earCup = (s: number) => {
  const yaw = 0.34;
  const fwd: V = [s * Math.sin(yaw), 0, Math.cos(yaw)];
  const off = [0.06, 0.045, 0.03, 0.02];
  return loft(EAR.map((p, i) => add([s * p[0], p[1], p[2]], mul(fwd, off[i]))), (t) => lerp(0.085, 0.004, Math.pow(Math.min(t, 0.9), 0.9)), (t) => lerp(0.05, 0.012, t), { ref: [Math.cos(yaw), 0, -s * Math.sin(yaw)], n: 2.2 });
};

// ====================================================================== build
interface Built {
  rb: RBm;
  meta: Record<string, any>;
}
let memo: Built | null = null;

function sculptAnubis(): Built {
  const rb = new RBm('anubis', AVS);
  const I3 = rxyz(0, 0, 0);
  // ---------------------------------------------------------------- chains (pose rotations)
  const chAL: Lk[] = [{ piv: S, R: rxyz(...ROT.arm_l) }];
  const chFL: Lk[] = [...chAL, { piv: invC(chAL)(EL), R: rxyz(...ROT.fore_l) }];
  const chHL: Lk[] = [...chFL, { piv: invC(chFL)(WL), R: I3 }];
  const chAR: Lk[] = [{ piv: SR, R: rxyz(...ROT.arm_r) }];
  const chFR: Lk[] = [...chAR, { piv: invC(chAR)(ER), R: rxyz(...ROT.fore_r) }];
  const chHR: Lk[] = [...chFR, { piv: invC(chFR)(WR), R: rxyz(...ROT.hand_r) }];
  const chW: Lk[] = [...chHR, { piv: invC(chHR)([GX, GY, GZ]), R: rxyz(...ROT.weapon) }];
  const pivOf = (ch: Lk[]) => ch[ch.length - 1].piv;

  // ---------------------------------------------------------------- pelvis, legs
  const pel = rb.pm('pelvis', undefined, [0, 2.0, 0]);
  const PF = pelvisF();
  rast(pel, bx([0, 2.0, 0], [0.5, 0.32, 0.4]), PF, (x, y, z, n) => fur(FUR, x, y, z, n));
  for (const s of [1, -1]) {
    const side = s > 0 ? 'l' : 'r';
    const th = rb.pm('thigh_' + side, 'pelvis', [s * HP[0], HP[1], HP[2]]);
    rast(th, [[s > 0 ? 0 : -0.55, 0.95, -0.3], [s > 0 ? 0.55 : 0, 2.2, 0.3]], thighF(s), (x, y, z, n) => fur(FUR, x, y, z, n, 3, 7));
    const sh = rb.pm('shin_' + side, 'thigh_' + side, [s * K[0], K[1], K[2]]);
    const sF = shinF(s);
    rast(sh, [[s > 0 ? 0.05 : -0.55, -0.01, -0.25], [s > 0 ? 0.55 : -0.05, 1.2, 0.5]], sF, (x, y, z, n) => {
      // gold sandal: a sole under the foot, a toe strap and an ankle strap with an engraved rule
      if (y < 0.07) return y < 0.045 ? tone(GLD, n, 0.1) : GLD.sh;
      const ax = s * A[0];
      if (Math.abs(y - 0.2) < 0.022 && Math.hypot(x - ax, z - A[2]) < 0.16) return Math.abs(y - 0.2) < 0.006 ? GLD.dk : tone(GLD, n, 0.1);
      const zt = A[2] + 0.2;
      if (z > zt - 0.03 && z < zt + 0.02 && y < 0.14) return tone(GLD, n, 0.1);
      if (z > A[2] + 0.27 && y < 0.07 + 0.01) return NAIL;
      return fur(FUR, x, y, z, n, 3, 6);
    });
  }

  // ---------------------------------------------------------------- the shendyt: a pleated, engraved gold kilt
  const kilt = rb.pm('kilt', 'pelvis', [0, 2.28, 0]);
  const KY0 = 2.31, KY1 = 1.44, NPL = 46;
  const hem = (x: number) => KY1 + 0.07 * (1 - Math.min(1, (x / 0.5) ** 2)); // rises to the front centre under the apron
  const kiltF: F = (x, y, z) => {
    const t = clamp((KY0 - y) / (KY0 - KY1), 0, 1);
    const rx = lerp(0.4, 0.52, Math.pow(t, 0.8)), rz = lerp(0.3, 0.39, Math.pow(t, 0.8)), zc = lerp(-0.01, 0.03, t);
    const a = Math.atan2(z - zc, x);
    const pl = 0.012 * t * (1 - 2 * Math.abs(frac((a / (Math.PI * 2)) * NPL) - 0.5)); // sawtooth pleats, deeper toward the hem
    const r = Math.hypot(x / rx, (z - zc) / rz);
    const d = (r - 1) * Math.min(rx, rz) - pl;
    return Math.max(d, y - KY0, hem(x) - y);
  };
  rast(kilt, bx([0, 1.88, 0.02], [0.58, 0.48, 0.45]), kiltF, (x, y, z, n) => {
    const c = tone(GLD, n, 0.1);
    const v = y - hem(x);
    const a = Math.atan2(z - 0.02, x);
    const u = a * 0.42;
    // the hem: a double rule, then a band of engraved glyphs
    if (v < 0.02) return GLD.sh;
    if (v < 0.03) return GLD.dk;
    if (v > 0.035 && v < 0.035 + 9 * AVS) return glyphBand(u, v - 0.035, AVS, 3) ? GLD.dk : c;
    if (Math.abs(v - (0.04 + 9.5 * AVS)) < AVS * 0.6) return GLD.dk;
    // pleats: a shadowed fold line and a lit crest per pleat
    const p = frac((a / (Math.PI * 2)) * NPL);
    if (p < 0.12) return shd(GLD, c);
    if (p > 0.48 && p < 0.6) return lit(GLD, c);
    return c;
  }, METAL);
  // belt: gold with lapis and carnelian inlays between engraved rules
  rast(kilt, bx([0, 2.27, 0.0], [0.42, 0.06, 0.33]), (x, y, z) => Math.max(kiltF(x, y, z) - 0.02, Math.abs(y - 2.27) - 0.045), (x, y, z, n) => {
    if (Math.abs(y - 2.27) > 0.032) return tone(GLD, n, 0.14);
    if (Math.abs(Math.abs(y - 2.27) - 0.032) < 0.008) return GLD.dk;
    const a = Math.atan2(z, x), k = Math.floor((a / (Math.PI * 2)) * 40 + 40);
    const e = frac((a / (Math.PI * 2)) * 40);
    if (e < 0.14) return GLD.dk;
    return k % 3 === 0 ? tone(CRN, n, 0.1) : k % 3 === 1 ? tone(LAP, n, 0.1) : tone(GLD, n, 0.12);
  }, goldFl);
  // the apron: a gold frame round a lapis-and-gold field with an engraved glyph column, a bead fringe
  const AZ = 0.3;
  const ap = rb.pm('apron', 'kilt', [0, 2.24, AZ]);
  const apW = (y: number) => lerp(0.11, 0.15, clamp((2.24 - y) / 0.84, 0, 1));
  const apronF: F = (x, y, z) => {
    const zf = AZ + 0.06 * clamp((2.24 - y) / 0.84, 0, 1);
    return Math.max(Math.abs(x) - apW(y), Math.abs(z - zf) - 0.022, y - 2.25, 1.38 - y);
  };
  rast(ap, bx([0, 1.8, 0.33], [0.2, 0.48, 0.12]), apronF, (x, y, z, n) => {
    const w = apW(y), ax = Math.abs(x);
    if (n[2] < 0.3) return GLD.sh;
    if (y < 1.43) return frac(x / 0.04) < 0.25 ? GLD.dk : (Math.floor(x / 0.04) & 1 ? tone(CRN, n, 0.1) : tone(LAP, n, 0.1)); // bead fringe
    if (ax > w - 0.025 || y > 2.21 || y < 1.47) return ax > w - 0.008 ? GLD.dk : gold(x, y, z, n, 0.04);
    if (ax < 3.5 * AVS) return glyphCol(2.21 - y, x + 3.5 * AVS, AVS, 5) ? GLD.dk : tone(GLD, n, 0.12);
    const k = Math.floor((ax - 3.5 * AVS) / 0.024);
    if (frac((ax - 3.5 * AVS) / 0.024) < 0.2) return GLD.dk;
    return k & 1 ? tone(GLD, n, 0.12) : tone(LAP, n, 0.1);
  }, goldFl);

  // ---------------------------------------------------------------- torso + the usekh collar
  const tor = rb.pm('torso', 'pelvis', [0, 2.3, 0]);
  const TF = torsoF();
  rast(tor, [[-0.62, 2.1, -0.4], [0.62, 3.58, 0.4]], TF, (x, y, z, n) => {
    let c = fur(FUR, x, y, z, n, 3, 6);
    // the abdominal lines: linea alba and the tendinous bands, one tone down
    if (z > 0.12 && y > 2.34 && y < 2.86) {
      if (Math.abs(x) < 0.011) return shd(FUR, c);
      if (Math.abs(x) < 0.14 && (Math.abs(y - 2.635) < 0.01 || Math.abs(y - 2.52) < 0.01 || Math.abs(y - 2.75) < 0.01)) return shd(FUR, c);
    }
    if (z > 0.1 && y > 2.86 && y < 3.1 && Math.abs(x) < 0.01) c = shd(FUR, c);
    return c;
  });
  const collarD = (x: number, y: number) => Math.hypot(x * 0.95, (y - 3.41) * 1.25);
  const ROWS: [number, number, Ramp | null][] = [[0.2, 0.235, null], [0.235, 0.29, LAP], [0.29, 0.305, null], [0.305, 0.36, TRQ], [0.36, 0.375, null], [0.375, 0.43, CRN], [0.43, 0.45, null]];
  rast(tor, [[-0.62, 2.86, -0.4], [0.62, 3.5, 0.42]], (x, y, z) => {
    const d = collarD(x, y);
    return Math.max(TF(x, y, z) - 0.026, Math.max(0.2 - d, d - (d > 0.45 ? 0.5 : 0.45)), y - 3.44);
  }, (x, y, z, n) => {
    const d = collarD(x, y);
    const a = Math.atan2(x, -(y - 3.41) * 1.25 * (z > 0 ? 1 : -1));
    if (d > 0.45) {
      // teardrop fringe
      const k = frac((a * d) / 0.05);
      return Math.abs(k - 0.5) < 0.3 && d < 0.45 + 0.05 * (1 - Math.abs(k - 0.5) * 2) ? tone(GLD, n, 0.14) : null;
    }
    for (const [r0, r1, R] of ROWS)
      if (d >= r0 && d < r1) {
        if (!R) return Math.abs(d - (r0 + r1) / 2) < 0.004 ? GLD.dk : tone(GLD, n, 0.14);
        return beads(R, n, a * d, (d - (r0 + r1) / 2) / ((r1 - r0) / 2), R === CRN ? 0.03 : 0.024);
      }
    return tone(GLD, n, 0.14);
  }, goldFl);

  // ---------------------------------------------------------------- arms
  const armPaint = (Sh: V, El: V): Paint => (x, y, z, n) => {
    const t = along([x, y, z], Sh, El);
    if (t > 0.34 && t < 0.44) {
      // armband: gold, a lapis inlay between engraved rules
      if (Math.abs(t - 0.39) < 0.018) return tone(LAP, n, 0.1);
      if (Math.abs(Math.abs(t - 0.39) - 0.024) < 0.008) return GLD.dk;
      return gold(x, y, z, n, 0.04);
    }
    return fur(FUR, x, y, z, n, 3, 6);
  };
  const bandF = (base: F, Sh: V, El: V, t0: number, t1: number, th: number): F => (x, y, z) => {
    const t = along([x, y, z], Sh, El);
    return Math.max(base(x, y, z) - th, Math.max(t0 - t, t - t1) * 0.6);
  };
  const forePaint = (El: V, Wr: V): Paint => (x, y, z, n) => {
    const t = along([x, y, z], El, Wr);
    if (t > 0.6) {
      // bracer: gold with engraved rules, a lapis panel with a glyph column on the outside
      if (t < 0.63 || t > 0.97) return GLD.dk;
      const [a] = faceUV(x, y, z, n);
      const col = frac(a / 0.2) * 0.2;
      if (col < 7 * AVS) return glyphCol((t - 0.63) * 0.6, col, AVS, 7) ? GLD.dk : tone(LAP, n, 0.1);
      return gold(x, y, z, n, 0.035);
    }
    return fur(FUR, x, y, z, n, 3, 6);
  };
  for (const s of [1, -1]) {
    const L = s > 0;
    const Sh = L ? S : SR, El = L ? EL : ER, Wr = L ? WL : WR;
    const chA = L ? chAL : chAR, chF = L ? chFL : chFR;
    const arm = rb.pm(L ? 'arm_l' : 'arm_r', 'torso', Sh, ROT[L ? 'arm_l' : 'arm_r']);
    const UF = upperArmF(Sh, El, s);
    posed(arm, chA, segBox(Sh, El, 0.24), UF, armPaint(Sh, El));
    posed(arm, chA, segBox(Sh, El, 0.24), bandF(UF, Sh, El, 0.34, 0.44, 0.018), armPaint(Sh, El));
    const fore = rb.pm(L ? 'fore_l' : 'fore_r', L ? 'arm_l' : 'arm_r', pivOf(chF), ROT[L ? 'fore_l' : 'fore_r']);
    const FF = foreArmF(El, Wr, s);
    posed(fore, chF, segBox(El, Wr, 0.16), FF, forePaint(El, Wr));
    posed(fore, chF, segBox(El, Wr, 0.16), bandF(FF, El, Wr, 0.6, 0.98, 0.02), forePaint(El, Wr));
  }

  // ---------------------------------------------------------------- the left hand: open, palm to the thigh, articulated
  const handPaint: Paint = (x, y, z, n) => fur(FUR, x, y, z, n, 2, 4);
  const dH = nrm(sub(WL, EL)); // down the hand
  const palmN: V = nrm([-0.95, -0.05, 0.3]); // the palm faces the thigh, a little forward
  const across = nrm([-(dH[1] * palmN[2] - dH[2] * palmN[1]), -(dH[2] * palmN[0] - dH[0] * palmN[2]), -(dH[0] * palmN[1] - dH[1] * palmN[0])]); // thumb side (+z-ish)
  const P = (a: number, d: number, nn: number): V => add(WL, add(mul(dH, d), add(mul(across[2] > 0 ? across : mul(across, -1), a), mul(palmN, nn))));
  const lh = rb.pm('lhand', 'fore_l', pivOf(chHL));
  const palmF = Un(0.03, [ellF(P(0, 0.08, 0.0), [0.06, 0.07, 0.06]), capF(P(-0.035, 0.03, 0), P(-0.04, 0.15, -0.005), 0.032, 0.03), capF(P(0.04, 0.03, 0), P(0.035, 0.15, 0), 0.034, 0.03), ellF(P(0.03, 0.06, 0.025), [0.035, 0.05, 0.03]), capF(WL, P(0, 0.05, 0), 0.055, 0.05)]);
  posed(lh, chHL, bx(P(0, 0.08, 0), [0.14, 0.14, 0.14]), palmF, handPaint);
  // fingers: index (own part), middle, ring, little (lfing) with knuckle pads and dark nails
  const fingerF = (k: number) => {
    const a = (1.5 - k) * 0.03;
    const len = [0.13, 0.145, 0.135, 0.11][k];
    const b0 = P(a, 0.165, 0), b1 = add(P(a * 1.05, 0.165 + len * 0.45, 0), mul(palmN, 0.012)), b2 = add(P(a * 1.1, 0.165 + len * 0.8, 0), mul(palmN, 0.03)), b3 = add(P(a * 1.12, 0.165 + len, 0), mul(palmN, 0.05));
    const r = k === 3 ? 0.018 : 0.021;
    return { f: Un(0.012, [capF(b0, b1, r, r * 0.95), capF(b1, b2, r * 0.95, r * 0.85), capF(b2, b3, r * 0.85, r * 0.72), ellF(b0, [r * 1.15, r * 1.15, r * 1.15]), ellF(b1, [r, r, r])]), tip: b3, base: b0, b2 };
  };
  const fingers = [0, 1, 2, 3].map(fingerF);
  const nailPaint = (tip: V, b2: V): Paint => (x, y, z, n) => {
    const p: V = [x, y, z];
    const t = along(p, b2, tip);
    if (t > 0.45 && dot(sub(p, L3(b2, tip, t)), palmN) < -0.008) return n[1] > 0.3 ? NAIL : lit(MUZ, NAIL);
    return fur(FUR, x, y, z, n, 2, 4);
  };
  const chIdx: Lk[] = [...chHL, { piv: invC(chHL)(fingers[0].base), R: rxyz(...ROT.lindex) }];
  const chFng: Lk[] = [...chHL, { piv: invC(chHL)(fingers[1].base), R: rxyz(...ROT.lfing) }];
  const li = rb.pm('lindex', 'lhand', pivOf(chIdx), ROT.lindex);
  posed(li, chIdx, bx(fingers[0].base, [0.2, 0.2, 0.2]), fingers[0].f, nailPaint(fingers[0].tip, fingers[0].b2));
  const lf = rb.pm('lfing', 'lhand', pivOf(chFng), ROT.lfing);
  for (let k = 1; k < 4; k++) posed(lf, chFng, bx(fingers[k].base, [0.2, 0.2, 0.2]), fingers[k].f, nailPaint(fingers[k].tip, fingers[k].b2));
  const tb0 = P(0.055, 0.05, 0.02), tb1 = P(0.085, 0.1, 0.045), tb2 = P(0.09, 0.15, 0.06);
  const chTh: Lk[] = [...chHL, { piv: invC(chHL)(tb0), R: I3 }];
  const lt = rb.pm('lthumb', 'lhand', pivOf(chTh));
  posed(lt, chTh, bx(tb1, [0.12, 0.12, 0.12]), Un(0.015, [capF(tb0, tb1, 0.03, 0.025), capF(tb1, tb2, 0.025, 0.019)]), nailPaint(tb2, tb1));

  // ---------------------------------------------------------------- the right fist round the sceptre
  const hr = rb.pm('hand_r', 'fore_r', pivOf(chHR), ROT.hand_r);
  const RS = 0.034; // shaft radius
  const ring = (y: number, a: number, r: number): V => [GX + Math.cos(a) * r, y, GZ + Math.sin(a) * r];
  const fistParts: F[] = [capF(WR, ring(GY, -1.75, 0.075), 0.058, 0.06), ellF(ring(GY + 0.005, -1.95, 0.07), [0.06, 0.075, 0.055])];
  const nails: V[] = [];
  for (let k = 0; k < 4; k++) {
    const y = GY + 0.06 - k * 0.04, r = RS + 0.02;
    const a0 = Math.PI * 1.28, pts = [a0, Math.PI * 1.0, Math.PI * 0.72, Math.PI * 0.42, Math.PI * 0.16].map((a) => ring(y, a, r + (a === a0 ? 0.012 : 0)));
    for (let i = 0; i < pts.length - 1; i++) fistParts.push(capF(pts[i], pts[i + 1], 0.024 - i * 0.002, 0.022 - i * 0.002));
    fistParts.push(ellF(pts[1], [0.026, 0.024, 0.026])); // knuckle
    nails.push(pts[4]);
  }
  const th0 = ring(GY + 0.06, -0.5, 0.07), th1 = ring(GY + 0.075, 0.25, RS + 0.03), th2 = ring(GY + 0.07, 0.9, RS + 0.022);
  fistParts.push(capF(th0, th1, 0.03, 0.025), capF(th1, th2, 0.025, 0.02));
  const fistF = Un(0.014, fistParts);
  const shaftCut: F = (x, _y, z) => Math.hypot(x - GX, z - GZ) - RS;
  posed(hr, chHR, bx([GX, GY, GZ - 0.04], [0.16, 0.16, 0.17]), (x, y, z) => smax(fistF(x, y, z), -shaftCut(x, y, z), 0.004), (x, y, z, n) => {
    for (const p of nails) if (Math.hypot(x - p[0], y - p[1], z - p[2]) < 0.02) return NAIL;
    return fur(FUR, x, y, z, n, 2, 4);
  });

  // ---------------------------------------------------------------- the was-sceptre (planted)
  const wp = rb.pm('weapon', 'hand_r', pivOf(chW), ROT.weapon);
  const TOP = 3.9;
  const head0: V = [GX, TOP - 0.16, GZ], head1: V = [GX, TOP - 0.02, GZ + 0.05], head2: V = [GX, TOP + 0.02, GZ + 0.2];
  const wasF = Un(0.02, [
    capF([GX, 0.16, GZ], [GX, TOP - 0.14, GZ], RS, RS * 0.9),
    capF([GX, 0.16, GZ], [GX - 0.055, 0.0, GZ], 0.022, 0.018), // the forked foot
    capF([GX, 0.16, GZ], [GX + 0.055, 0.0, GZ], 0.022, 0.018),
    ellF([GX, 0.17, GZ], [0.042, 0.03, 0.042]),
    capF(head0, head1, 0.042, 0.048), // the Set-animal head
    capF(head1, head2, 0.046, 0.026),
    capF(add(head1, [0, 0.03, -0.03]), add(head1, [0, 0.1, -0.06]), 0.016, 0.01), // its ears
  ]);
  posed(wp, chW, [[GX - 0.15, -0.02, GZ - 0.15], [GX + 0.15, TOP + 0.12, GZ + 0.28]], wasF, (x, y, z, n) => {
    if (y < 0.2 || y > TOP - 0.17) return y > TOP - 0.06 && Math.abs(z - (GZ + 0.14)) < 0.012 && n[0] * (x - GX) > 0 ? LAP.dk : gold(x, y, z, n, 0.035);
    // gold rings with engraved rules every 0.45 m; between them lapis with an engraved spiral
    const r = frac((y - 0.2) / 0.45);
    if (r < 0.07) return Math.abs(r - 0.035) < 0.012 ? GLD.dk : tone(GLD, n, 0.12);
    const a = Math.atan2(z - GZ, x - GX);
    const sp = frac((y - 0.2) / 0.09 + a / (Math.PI * 2));
    const c = tone(LAP, n, 0.1);
    return sp < 0.16 ? shd(LAP, c) : sp > 0.5 && sp < 0.6 ? lit(LAP, c) : c;
  }, goldFl);

  // ---------------------------------------------------------------- head
  const hd = rb.pm('head', 'torso', N);
  const jawP = wld([0, 0.05, 0.06]);
  const jaw = rb.pm('jaw', 'head', jawP);
  const HF = inHead(headLocal.f), JF = inHead(headLocal.jaw);
  const eyeL = [1, -1].map((s) => toLocal(EYE_E(s), EYE_ROT(s)));
  const socket = [1, -1].map((s) => ellF(EYE_E(s), mul(EYE_R, 1.12), EYE_ROT(s)));
  const tail = [1, -1].map((s) => capF(add(EYE_E(s), [s * 0.055, -0.004, -0.03]), add(EYE_E(s), [s * 0.072, -0.03, -0.19]), 0.013, 0.007));
  // value design: blue-black skull, a light charcoal muzzle plane below the eye line and down the
  // snout, the gold-lined kohl mask round each eye, a black nose and lip line
  const headPaint = (q: V, n: V, jawSide: boolean): number => {
    // kohl mask, gold outline, and the eye tail
    for (let i = 0; i < 2; i++) {
      const l = eyeL[i](q[0], q[1], q[2]);
      if (l[2] > -0.08) {
        const m = Math.hypot(l[0] / 0.088, l[1] / 0.05);
        if (m < 1) return KOHL;
        if (m < 1.22) return tone(GLD, n, 0.12);
      }
      const dt = tail[i](q[0], q[1], q[2]);
      if (dt < -0.004) return KOHL;
      if (dt < 0.006) return tone(GLD, n, 0.12);
    }
    const muz = jawSide || q[2] > 0.31 + 0.25 * sstep(0.12, 0.2, q[1]) || (q[1] < 0.115 && q[2] > 0.1);
    const R = muz ? MUZ : FUR;
    let c = tone(R, n, 0.04);
    // fur flows back from the nose and down the skull
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    const [a, b] = az > ax && az > ay ? [q[0], q[1]] : ay > ax ? [q[0], q[2]] : [q[1], q[2]];
    const k = locks(a, b, AVS, 3, 6);
    c = k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
    if (q[2] > 0.66) c = mix(c, MUZ.sh, sstep(0.66, 0.7, q[2])); // darkening to the nose
    return c;
  };
  rast(hd, bx(N, [0.4, 0.45, 0.95]), (x, y, z) => smax(HF(x, y, z), -JF(x, y, z), 0.004), (x, y, z, n, d) => {
    const q = loc(x, y, z);
    if (JF(x, y, z) < 0.03) return d > -0.025 && n[1] > -0.6 ? NOSE : MOUTH; // the black lip line, the mouth inside
    if (q[2] > 0.69 && q[1] > 0.05) return n[1] > 0.5 && q[2] < 0.72 ? NOSE_HI : NOSE;
    return headPaint(q, n, false);
  });
  for (const i of [0, 1]) carve(hd, bx(N, [0.4, 0.45, 0.95]), inHead(socket[i]));
  // nostrils
  for (const s of [1, -1]) carve(hd, bx(wld([0, 0.08, 0.74]), [0.1, 0.1, 0.1]), inHead(ellF([s * 0.018, 0.075, 0.745], [0.01, 0.008, 0.016])));
  // canines just showing under the lip
  for (const s of [1, -1]) {
    const c0: V = [s * 0.052, 0.02, 0.56], c1: V = [s * 0.05, -0.03, 0.575];
    rast(hd, bx(wld(c0), [0.08, 0.08, 0.08]), inHead(capF(c0, c1, 0.012, 0.003)), () => IVORY);
  }
  rast(jaw, bx(N, [0.4, 0.45, 0.95]), JF, (x, y, z, n) => {
    const q = loc(x, y, z);
    if (HF(x, y, z) < -0.006) return MOUTH;
    if (HF(x, y, z) < 0.016 && n[1] > -0.2) return NOSE;
    return headPaint(q, n, true);
  });
  // eyes: almond gold, slit pupils, a light catch
  for (const s of [1, -1]) {
    const i = s > 0 ? 0 : 1;
    const e = EYE_E(s);
    const ec = wld(e);
    const eye = rb.pm(s > 0 ? 'eye_l' : 'eye_r', 'head', ec);
    const eF = ellF(e, EYE_R, EYE_ROT(s));
    rast(eye, bx(ec, [0.09, 0.09, 0.09]), inHead(eF), (x, y, z) => {
      const q = loc(x, y, z);
      const l = eyeL[i](q[0], q[1], q[2]);
      if (l[2] < 0.004) return EYE.dk;
      if (Math.abs(l[0]) < 0.0055 && Math.abs(l[1]) < 0.022) return EYE.pupil;
      const lx = l[0] * s;
      if (lx > 0.012 && lx < 0.024 && l[1] > 0.006 && l[1] < 0.018) return EYE.catch;
      const r = Math.hypot(l[0], l[1]);
      return r < 0.013 ? EYE.core : r < 0.022 ? EYE.hi : r < 0.027 ? EYE.base : EYE.dk;
    }, (c) => (c === EYE.pupil ? VF.SOLID : GLOW));
  }
  // ears: tall, pointed, cupped forward; warm fur inside, a gold cuff at the root
  for (const s of [1, -1]) {
    const ear = earLoft(s), cup = earCup(s);
    const er = rb.pm(s > 0 ? 'ear_l' : 'ear_r', 'head', wld([s * EAR[0][0], EAR[0][1], EAR[0][2]]));
    rast(er, [add(N, [s > 0 ? -0.05 : -0.42, 0.1, -0.4]), add(N, [s > 0 ? 0.42 : 0.05, 1.15, 0.2])], inHead((x, y, z) => smax(ear.f(x, y, z), -cup.f(x, y, z), 0.01)), (x, y, z, n) => {
      const q = loc(x, y, z);
      const [t] = ear.at(q[0], q[1], q[2]);
      if (t > 0.08 && t < 0.15) return Math.abs(t - 0.115) < 0.01 ? GLD.dk : gold(x, y, z, n, 0.03);
      const dc = cup.f(q[0], q[1], q[2]);
      if (dc < 0.012 && t > 0.15) {
        // inside the cup: a dark deep running up the middle, warm fur locks fringing it
        const [ct, cu] = cup.at(q[0], q[1], q[2]);
        const cw = lerp(0.085, 0.004, Math.pow(Math.min(ct, 0.9), 0.9));
        if (Math.abs(cu) < cw * 0.42 && ct < 0.8) return EARF.dk;
        const c = n[1] < -0.3 ? EARF.sh : EARF.base;
        const k = locks(cu, ct * 0.8, AVS, 2, 5);
        return k === 1 ? EARF.sh : k === 2 ? EARF.lt : c;
      }
      return headPaint(q, n, false);
    }, goldFl);
  }
  // lappets: the striped lapis-and-gold wig falling over the fronts of the shoulders
  for (const s of [1, -1]) {
    // the lappets lie on the chest: each control point rides just proud of the collar
    const front = (x: number, y: number, z0: number) => {
      for (let z = 0.6; z > -0.2; z -= 0.005) if (TF(x, y, z) < 0) return Math.max(z0, z + 0.06);
      return z0;
    };
    const pts: V[] = [[s * 0.2, 3.68, -0.06], [s * 0.245, 3.46, front(s * 0.245, 3.46, 0.02)], [s * 0.27, 3.22, front(s * 0.27, 3.22, 0.12)], [s * 0.262, 3.0, front(s * 0.262, 3.0, 0.19)]];
    const lp = loft(pts, (t) => lerp(0.07, 0.095, t), () => 0.024, { ref: [1, 0, 0], n: 3 });
    const la = rb.pm(s > 0 ? 'lappet_l' : 'lappet_r', 'head', pts[0]);
    rast(la, [[s > 0 ? 0.05 : -0.45, 2.9, -0.2], [s > 0 ? 0.45 : -0.05, 3.8, 0.45]], (x, y, z) => smax(lp.f(x, y, z), 0.028 - TF(x, y, z), 0.01), (x, y, z, n) => {
      const [t, u] = lp.at(x, y, z);
      if (t > 0.92) return gold(x, y, z, n, 0.03); // the gold end cap
      const w = lerp(0.07, 0.095, t);
      if (Math.abs(u) > w - 0.012) return GLD.sh;
      const k = (t * 0.78) / 0.05;
      const f = frac(k);
      if (f < 0.12) return GLD.dk;
      return Math.floor(k) & 1 ? tone(GLD, n, 0.12) : tone(LAP, n, 0.08);
    }, goldFl);
  }

  // ---------------------------------------------------------------- sockets
  const sockIn = (name: string, part: string, ch: Lk[], p: V) => rb.sockM(name, part, ch.length ? invC(ch)(p) : p);
  for (const s of [1, -1]) rb.sockM(s > 0 ? 'eye_l' : 'eye_r', 'head', wld(add(EYE_E(s), [0, 0, 0.004])));
  sockIn('staff_top', 'weapon', chW, [GX, TOP + 0.02, GZ + 0.06]);
  sockIn('sceptre_top', 'weapon', chW, [GX, TOP + 0.02, GZ + 0.06]);
  sockIn('palm_l', 'lhand', chHL, P(0, 0.09, 0.07));
  sockIn('hand_l', 'lhand', chHL, P(0, 0.09, 0.0));
  sockIn('hand_r', 'hand_r', chHR, [GX, GY, GZ]);
  rb.sockM('mouth', 'jaw', wld([0, -0.01, 0.62]));
  rb.sockM('chest', 'torso', [0, 2.95, 0.36]);
  rb.sockM('back', 'torso', [0, 2.95, -0.32]);
  rb.sockM('cape_anchor', 'torso', [0, 3.22, -0.28]);
  rb.sockM('head_top', 'head', wld([0, 0.36, -0.04]));
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, y + 1)));
  return { rb, meta: { earTop: top * AVS, height: 4.0, radius: 0.9 } };
}

/** the god at `scale` (1 = the codex Anubis, 4.6 m to the ear tips; ANUBIS_TRIAL_SCALE = the Weighing's avatar) */
export function anubisGodRig(scale = 1, name = 'anubis'): RigSpec {
  const b = (memo ??= sculptAnubis());
  const spec = b.rb.build({});
  return {
    ...spec,
    name,
    voxelSize: AVS * scale,
    meta: {
      kind: 'anubis',
      height: b.meta.height * scale,
      earTop: b.meta.earTop * scale,
      radius: b.meta.radius * scale,
      eyeColor: GLD.hi,
      eyes: 'voxel',
      expressions: defaultExpressions(ANUBIS_EXPRESSIONS),
      defaultExpression: 'judging',
      staffTop: [GX * scale, 3.92 * scale, GZ * scale],
    },
  };
}

export function anubisRig(): RigSpec {
  return anubisGodRig(1, 'anubis');
}
