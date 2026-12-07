// BOSS-HD: the Pharaoh and the Dust Marshal, each one SDF sculpt at true boss scale (the art rules in
// models/CONTRACT.md, the kit in enemies/sdf.ts, the method of enemies/sethos.ts), so the in-game boss
// scale is 1.
//  - Pharaoh Nekh-Amun (~4.8 m): a dread mummy king, hunched and gaunt, in clean shingled linen bands.
//    A nemes striped in two colours (gold, lapis) flares over his shoulders like a cobra hood with a
//    rearing uraeus; under it a cracked gold death mask covers half of a dried skull face, and both eyes
//    burn ice blue. A broad usekh collar, a black pleated shendyt with a gold
//    belt and a striped apron, the flail in his belt, the tall crook in his right fist, and his own
//    coffin lid held on the left as a tower shield (a handle on its back, its gold face turned out).
//  - The Dust Marshal, Marshal Wade Calloway (~4 m, tiers 1-3): a human, so a fully black shadow
//    figure, but a designed one: a clean cattleman hat, a shoulder cape and a long duster cinched by the
//    gun belt and flaring to a wide hem, plane-grouped near-black tones, a painted rim light down the
//    silhouette, two glowing eye points under the brim, and only his gear catching the sun: the polished
//    star, the long revolvers, the belt's brass, the spurs and the bear trap on his hip.
//    Tier 2: a gold star and fittings, a bandolier, a warm rim. Tier 3: Set's horns through the hat, a
//    blood-dark coat, a red rim, gold guns and red eyes.
// Each is sculpted once on a design grid and the rig's voxel size scales it to its true height. Part
// names, sockets and meta follow what bosses/Minibosses.ts reads (hit spheres in meta.hit).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, VF } from './real/sculpt';
import { type Box, type F, type Ramp, type V, GLOW, LD, METAL, L3, Un, add, boxAround, capF, carve, clamp, cross, dot, ellF, faceUV, frac, fx, glyphCol, grain, hammer, lerp, lit, loft, metal, mul, nrm, punct, rast, shd, smax, smin, soft, sstep, stitch, sub, toLocal, toWorld, tone, tri, weave, wrapA } from './sdf';
import { defaultExpressions } from '../toon/humanoid';

const EXPR = ['neutral', 'angry', 'enraged', 'hurt', 'laugh', 'smug', 'stunned', 'defeated'];
const memo = new Map<string, RigSpec>();
const once = (key: string, make: () => RigSpec) => memo.get(key) ?? (memo.set(key, make()), memo.get(key)!);

// ====================================================================== shared
const GLD: Ramp = { hi: 0xffe39a, lt: 0xf2c55a, base: 0xd69c2e, sh: 0x9c661a, dk: 0x5c380c };
const LAP: Ramp = { hi: 0x5a86de, lt: 0x3a64c4, base: 0x26489c, sh: 0x173070, dk: 0x0b1840 };
const BLK: Ramp = { hi: 0x4e4646, lt: 0x3a3333, base: 0x282223, sh: 0x1a1617, dk: 0x0e0b0c };
const STL: Ramp = { hi: 0xd8dee6, lt: 0xa4acb8, base: 0x6e7680, sh: 0x454b54, dk: 0x24272c };
const IVR: Ramp = { hi: 0xfbf2dc, lt: 0xf2e6c8, base: 0xe2d2ae, sh: 0xbca886, dk: 0x7c6a50 };
const inR = (r: Ramp, c: number) => c === r.hi || c === r.lt || c === r.base || c === r.sh || c === r.dk;
const shellF = (f: F, out: number, inn: number): F => (x, y, z) => {
  const d = f(x, y, z);
  return Math.max(d - out, -d - inn);
};
/** first z from the front where f - off <= 0 at (x, y) */
function frontZ(f: F, x: number, y: number, off = 0) {
  for (let z = 1.6; z > -0.9; z -= 0.005) if (f(x, y, z) - off <= 0) return z;
  return 0;
}
/** rig height in design metres (highest voxel) */
function measureHeight(rb: RBm, vs: number) {
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, y + 1)));
  return top * vs;
}
/** a fist round a grip through g along unit axis a; b = the back-of-hand side; k scales it */
export function fistF(g: V, a: V, b: V, wrist: V, k = 1) {
  const c = nrm(cross(a, b));
  const cd = dot(sub(g, wrist), c) > 0 ? c : mul(c, -1); // fingers curl away from the wrist
  const P = (ka: number, kb: number, kc: number): V => add(g, add(mul(a, ka * k), add(mul(b, kb * k), mul(cd, kc * k))));
  const fs: F[] = [ellF(P(0, 0.02, -0.075), [0.1 * k, 0.1 * k, 0.1 * k]), capF(wrist, P(0, 0.01, -0.06), 0.085 * k, 0.09 * k)];
  const tips: F[] = [];
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * 0.052;
    const k0 = P(o, 0.07, -0.02), k1 = P(o, 0.075, 0.06), k2 = P(o, 0.0, 0.088), k3 = P(o, -0.06, 0.05);
    fs.push(capF(k0, k1, 0.034 * k, 0.031 * k), capF(k1, k2, 0.031 * k, 0.028 * k), capF(k2, k3, 0.028 * k, 0.025 * k));
    tips.push(capF(k3, P(o, -0.08, 0.016), 0.02 * k, 0.012 * k));
  }
  const t0 = P(-0.12, 0.05, -0.05), t1 = P(-0.12, -0.03, -0.01), t2 = P(-0.07, -0.07, 0.02);
  fs.push(capF(t0, t1, 0.036 * k, 0.03 * k), capF(t1, t2, 0.03 * k, 0.026 * k));
  tips.push(capF(t2, P(-0.045, -0.088, 0.03), 0.02 * k, 0.012 * k));
  return { f: Un(0.025 * k, fs), tip: Un(0, tips) };
}

// ====================================================================== PHARAOH NEKH-AMUN
const PH_VSD = 1 / 46; // design grid (design metres)
const PH_HEIGHT = 4.8;
const LIN: Ramp = { hi: 0xe0d2ae, lt: 0xc8b68e, base: 0xab9670, sh: 0x7c6a4c, dk: 0x4a3c28 }; // aged linen
const BONE: Ramp = { hi: 0xf8efd6, lt: 0xe8dab6, base: 0xcfbb90, sh: 0x977f58, dk: 0x4e3e28 }; // the bare skull
const MUM: Ramp = { hi: 0x9c7c58, lt: 0x7a5c3e, base: 0x5c422b, sh: 0x3e2c1c, dk: 0x1e140c }; // dried skin
const WOOD: Ramp = { hi: 0x6a4a30, lt: 0x553a25, base: 0x412c1c, sh: 0x2e1f14, dk: 0x1a110b };
const ICE = { core: 0xf4ffff, hi: 0xa8f2ff, base: 0x48c6f4, dk: 0x135e8a };
const PLEAT: Ramp = { hi: 0x4a4246, lt: 0x383235, base: 0x262124, sh: 0x191517, dk: 0x0d0a0b }; // the black shendyt

interface PFig {
  A: V; K: V; H: V; P: V; W: V; C: V; S: V; NB: V; N: V; pitch: number;
  E: V; Wr: V; Hd: V; // left arm: the coffin lid
  Er: V; Wrr: V; Hdr: V; // right arm: the crook
}
const PJ: PFig = {
  A: [0.38, 0.17, -0.05],
  K: [0.31, 1.22, 0.17],
  H: [0.21, 2.22, -0.03],
  P: [0, 2.26, -0.03],
  W: [0, 2.56, 0.0],
  C: [0, 3.06, 0.12],
  S: [0.6, 3.46, 0.22],
  NB: [0, 3.52, 0.22],
  N: [0, 3.76, 0.46],
  pitch: 0.2,
  E: [0.86, 2.78, 0.06],
  Wr: [0.97, 2.15, 0.2],
  Hd: [0.99, 2.03, 0.26],
  Er: [-0.84, 2.82, 0.08],
  Wrr: [-0.75, 2.48, 0.52],
  Hdr: [-0.71, 2.41, 0.64],
};

/** flat colour with one soft shade step (and a lit step on the planes facing the key): for patterned cloth */
const flat = (r: Ramp, n: V, bias = 0) => {
  const l = dot(n, LD) + bias;
  return l < -0.2 ? r.sh : l > 0.82 ? r.lt : r.base;
};
/** gold or lapis by a coordinate: two clean bands, gold the wider */
const band2f = (u: number, n: V, P = 0.13) => (frac(u / P) < 0.55 ? flat(GLD, n, 0.1) : flat(LAP, n, 0.1));
const gfl = (c: number) => (inR(GLD, c) ? METAL : 0);
/** linen wrapping round a limb a->b: a coordinate that steps one band per `per` metres and spirals once a turn */
function wrapU(a: V, b: V, per: number, spiral = 1) {
  const t = nrm(sub(b, a));
  const e1 = nrm(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const e2 = cross(t, e1);
  return (x: number, y: number, z: number) => {
    const p = sub([x, y, z], a);
    return dot(p, t) / per + (spiral * Math.atan2(dot(p, e2), dot(p, e1))) / (Math.PI * 2);
  };
}
/** shingled bands: each band thickens toward its lower edge, so every seam is a small ledge */
const wrapT = (u: number) => 0.012 + 0.014 * frac(u);
/** a linen strip: the seam under it in shadow, its overlapping edge lit, a thread down its middle,
 *  warp ticks across it (the weave) */
const linPaint = (u: number, n: V, bias = 0, x = 0, y = 0, z = 0) => {
  const f = frac(u);
  if (f < 0.14) return tone(LIN, n, bias - 0.45);
  const c = tone(LIN, n, bias);
  if (f > 0.87) return lit(LIN, c);
  if (Math.abs(f - 0.5) < 0.07) return soft(c, 1);
  const [a, b] = faceUV(x, y, z, n);
  return punct(a, b, PH_VSD, 6) ? soft(c, 1) : c;
};
/** nemes and wig cloth: gold and lapis stripes, the gold engraved along both edges, the lapis finely pleated */
const band2e = (u: number, n: V, P: number, x: number, y: number, z: number) => {
  const f = frac(u / P), e = PH_VSD / P;
  if (f < 0.55) {
    const c = flat(GLD, n, 0.1);
    return f < e * 0.9 || f > 0.55 - e * 0.9 ? GLD.sh : hammer(GLD, c, x, y, z, n, 0.11);
  }
  const c = flat(LAP, n, 0.1);
  const [a] = faceUV(x, y, z, n);
  return frac(a / (3 * PH_VSD)) < 0.34 ? shd(LAP, c) : c;
};

function phTorso(J: PFig): F {
  const { C, S, NB, N, W } = J;
  const fs: F[] = [
    ellF([0, W[1] + 0.02, 0.0], [0.25, 0.16, 0.19]), // waist
    ellF([0, 2.8, 0.06], [0.27, 0.22, 0.19]), // abdomen
    ellF(C, [0.41, 0.37, 0.28], [0.32, 0, 0]), // ribcage, tipped forward with the hunch
    capF(add(NB, [0, -0.1, -0.06]), add(N, [0, -0.1, -0.12]), 0.16, 0.12), // a thin forward neck
  ];
  for (const s of [1, -1]) {
    fs.push(ellF([s * 0.19, 3.22, C[2] + 0.17], [0.21, 0.12, 0.11], [0.3, 0, s * -0.1])); // flat pectoral
    fs.push(ellF([s * 0.24, 3.2, C[2] - 0.22], [0.2, 0.22, 0.12])); // shoulder blade under the hunch
    fs.push(capF([s * 0.08, NB[1] + 0.04, NB[2] - 0.07], [s * (S[0] - 0.1), S[1] + 0.03, S[2] - 0.06], 0.12, 0.09)); // trapezius
    fs.push(capF([s * 0.05, S[1] - 0.04, C[2] + 0.25], [s * (S[0] - 0.08), S[1], S[2] + 0.06], 0.045, 0.045)); // collarbone
    fs.push(ellF(add(fx(S, s), [s * 0.03, 0, 0]), [0.15, 0.15, 0.16])); // bony shoulder
  }
  return Un(0.07, fs);
}
function phPelvis(J: PFig): F {
  const fs: F[] = [ellF([0, 2.32, -0.02], [0.35, 0.21, 0.27])];
  for (const s of [1, -1]) fs.push(ellF([s * 0.16, 2.22, -0.12], [0.19, 0.2, 0.17]), ellF(fx(J.H, s), [0.19, 0.18, 0.19]));
  return Un(0.06, fs);
}
const phArm = (S: V, E: V): F => Un(0.04, [ellF(add(S, [Math.sign(S[0]) * 0.03, 0, 0]), [0.13, 0.13, 0.14]), capF(S, E, 0.1, 0.072), ellF(add(L3(S, E, 0.42), [0, 0, 0.02]), [0.082, 0.18, 0.082]), ellF(E, [0.08, 0.08, 0.08])]);
const phFore = (E: V, Wr: V): F => Un(0.04, [capF(E, Wr, 0.08, 0.056), ellF(add(L3(E, Wr, 0.27), [0, 0, 0.01]), [0.082, 0.15, 0.078])]);
const phThigh = (J: PFig): F => Un(0.05, [capF(J.H, J.K, 0.17, 0.105), ellF(add(L3(J.H, J.K, 0.35), [0, 0, 0.04]), [0.15, 0.33, 0.15])]);
const phShin = (J: PFig): F => Un(0.04, [ellF(add(J.K, [0, 0, 0.03]), [0.11, 0.11, 0.11]), capF(J.K, J.A, 0.1, 0.066), ellF(add(L3(J.K, J.A, 0.3), [0, 0, -0.04]), [0.095, 0.22, 0.095])]);
/** a wrapped foot on the left ankle (the gold sandal is painted under it) */
function phFoot(J: PFig): F {
  const A = J.A, yaw = 0.16;
  const R = [Math.cos(yaw), Math.sin(yaw)];
  const at = (q: V): V => [A[0] + R[0] * q[0] + R[1] * q[2], q[1], A[2] - R[1] * q[0] + R[0] * q[2]];
  const foot = loft([at([0, 0.1, -0.12]), at([0, 0.1, 0.05]), at([0.01, 0.075, 0.22]), at([0.02, 0.055, 0.36]), at([0.02, 0.045, 0.44])], (t) => lerp(0.1, 0.07, t), (t) => lerp(0.1, 0.045, Math.pow(t, 0.8)), { n: 2.6 });
  return Un(0.04, [foot.f, capF(add(A, [0, 0.0, -0.02]), add(A, [0, 0.16, 0]), 0.1, 0.09)]);
}

function buildPharaoh(): RigSpec {
  const J = PJ;
  const rb = new RBm('pharaoh', PH_VSD);
  const TF = phTorso(J), PF = phPelvis(J);
  // ---------------------------------------------------------------- torso: shingled linen bands
  const pel = rb.pm('pelvis', undefined, J.P);
  const tor = rb.pm('torso', 'pelvis', J.W);
  const torU = (x: number, y: number, z: number) => (y + 0.32 * x - 0.06 * z) / 0.15;
  rast(tor, [[-1.0, 2.38, -0.6], [1.0, J.N[1], 0.8]], (x, y, z) => TF(x, y, z) - wrapT(torU(x, y, z)), (x, y, z, n) => linPaint(torU(x, y, z), n, -0.04, x, y, z));
  const pelU = (x: number, y: number, z: number) => (y - 0.3 * x + 0.05 * z) / 0.15;
  rast(pel, [[-0.7, 1.8, -0.6], [0.7, 2.62, 0.5]], (x, y, z) => PF(x, y, z) - wrapT(pelU(x, y, z)), (x, y, z, n) => linPaint(pelU(x, y, z), n, -0.06, x, y, z));
  // ---------------------------------------------------------------- usekh: a broad collar of gold and lapis rows, gold drops on the rim
  const nkA = add(J.NB, [0, -0.1, -0.06]), nkB = add(J.N, [0, -0.1, -0.12]);
  const nkD = nrm(sub(nkB, nkA)), e2 = nrm(cross([1, 0, 0], nkD));
  const ring = (x: number, y: number, z: number) => {
    const p = sub([x, y, z], nkA);
    const s = dot(p, nkD);
    const q = sub(p, mul(nkD, s));
    return { r: Math.hypot(q[0], q[1], q[2]), phi: Math.atan2(q[0], dot(q, e2)) };
  };
  const rOut = (phi: number) => lerp(0.46, 0.3, sstep(0.9, 2.4, Math.abs(phi)));
  const R0 = 0.17;
  const usekhAt = (x: number, y: number, z: number) => {
    const { r, phi } = ring(x, y, z);
    const ro = rOut(phi);
    const rn = (r - R0) / (ro - R0);
    if (rn < 0 || y < 2.9) return -1;
    if (rn < 0.76) return rn;
    const cell = frac((phi * 9) / Math.PI + 0.5);
    return rn < 0.76 + 0.26 * Math.pow(Math.max(0, 1 - Math.abs(2 * cell - 1)), 0.6) ? rn : -1;
  };
  const usekhBand = (rn: number) => (rn < 0.24 ? 0 : rn < 0.5 ? 1 : 0);
  rast(tor, [[-1.0, 2.85, -0.6], [1.0, 3.85, 0.85]], (x, y, z) => {
    const rn = usekhAt(x, y, z);
    const lift = rn < 0 ? 0.03 : usekhBand(rn) === 0 ? 0.055 : 0.045;
    return shellF(TF, lift, -0.005)(x, y, z);
  }, (x, y, z, n) => {
    const rn = usekhAt(x, y, z);
    if (rn >= 0.76) return hammer(GLD, flat(GLD, n, 0.2), x, y, z, n, 0.06);
    // strung rows of beads: a dark gap between beads, an engraved line between the rows
    const { phi } = ring(x, y, z);
    if (Math.abs(rn - 0.24) < 0.03 || Math.abs(rn - 0.5) < 0.03) return GLD.dk;
    const c = usekhBand(rn) === 0 ? flat(GLD, n, 0.1) : flat(LAP, n, 0.1);
    return frac(phi * (rn < 0.24 ? 9 : rn < 0.5 ? 12 : 15)) < 0.18 ? (usekhBand(rn) === 0 ? GLD.sh : LAP.dk) : c;
  }, gfl, (x, y, z) => usekhAt(x, y, z) >= 0 && TF(x, y, z) > -0.01);
  // ---------------------------------------------------------------- head, mask, eyes, nemes
  const head = phHead(rb, J);
  // the nemes lappets falling over the collar (on the torso, so they lie still on the chest)
  for (const s of [1, -1]) {
    const T = head.wld([s * 0.37, -0.22, 0.12]);
    const by = 2.9;
    const B: V = [s * 0.35, by, frontZ(TF, s * 0.35, by, 0.05) + 0.06];
    const M = L3(T, B, 0.5);
    M[2] = Math.max(M[2], frontZ(TF, M[0], M[1], 0.06) + 0.05);
    const lap = loft([T, M, B], () => 0.08, () => 0.028, { n: 4, ref: [1, 0, 0] });
    rast(tor, [[s > 0 ? 0.1 : -0.7, by - 0.1, -0.2], [s > 0 ? 0.7 : -0.1, T[1] + 0.1, 0.9]], lap.f, (x, y, z, n) => {
      const [t] = lap.at(x, y, z);
      if (t > 0.9) return flat(GLD, n, 0.2);
      return band2e(T[1] - y, n, 0.15, x, y, z);
    }, gfl);
  }
  // ---------------------------------------------------------------- arms: wrapped, gold cuffs, mummified hands
  const arm = rb.pm('arm_l', 'torso', J.S), fore = rb.pm('fore_l', 'arm_l', J.E);
  const armR = rb.pm('arm_r', 'torso', fx(J.S, -1)), foreR = rb.pm('fore_r', 'arm_r', J.Er);
  const lu0 = wrapU(J.S, J.E, 0.13), lu1 = wrapU(J.E, J.Wr, 0.12);
  const ru0 = wrapU(fx(J.S, -1), J.Er, 0.13, -1), ru1 = wrapU(J.Er, J.Wrr, 0.12, -1);
  const cuffT = (E: V, Wr: V) => (x: number, y: number, z: number) => clamp(dot(sub([x, y, z], E), sub(Wr, E)) / dot(sub(Wr, E), sub(Wr, E)), -1, 2);
  const armSet: [Sc, Sc, V, V, V, V, (x: number, y: number, z: number) => number, (x: number, y: number, z: number) => number][] = [
    [arm, fore, J.S, J.E, J.Wr, J.Hd, lu0, lu1],
    [armR, foreR, fx(J.S, -1), J.Er, J.Wrr, J.Hdr, ru0, ru1],
  ];
  for (const [ap, fp, S, E, Wr, , u0, u1] of armSet) {
    const AF = phArm(S, E), FF = phFore(E, Wr), ct = cuffT(E, Wr), at = cuffT(S, E);
    rast(ap, [add(S, [-0.4, -0.95, -0.45]), add(S, [0.4, 0.3, 0.45])], (x, y, z) => AF(x, y, z) - wrapT(u0(x, y, z)), (x, y, z, n) => {
      const t = at(x, y, z);
      if (t > 0.3 && t < 0.4) return Math.abs(t - 0.35) < 0.015 ? tone(LAP, n) : Math.abs(t - 0.315) < 0.006 || Math.abs(t - 0.385) < 0.006 ? GLD.dk : hammer(GLD, tone(GLD, n, 0.12), x, y, z, n, 0.06); // armlet
      return linPaint(u0(x, y, z), n, 0, x, y, z);
    }, gfl);
    rast(fp, [add(E, [-0.4, -0.95, -0.4]), add(E, [0.4, 0.25, 0.7])], (x, y, z) => {
      const t = ct(x, y, z);
      return FF(x, y, z) - (t > 0.68 && t < 0.92 ? 0.034 : wrapT(u1(x, y, z)));
    }, (x, y, z, n) => {
      const t = ct(x, y, z);
      if (t > 0.68 && t < 0.92) return Math.abs(t - 0.8) < 0.035 ? (frac(Math.atan2(z - Wr[2], x - Wr[0]) * 3) < 0.2 ? GLD.base : tone(LAP, n, 0.05)) : Math.abs(t - 0.755) < 0.007 || Math.abs(t - 0.845) < 0.007 ? GLD.dk : hammer(GLD, tone(GLD, n, 0.12), x, y, z, n, 0.06); // the wide wrist cuff
      return linPaint(u1(x, y, z), n, 0, x, y, z);
    }, gfl);
  }
  // the right fist round the crook (vertical shaft), the left round the lid's handle
  const lv = nrm([0.1, 1, 0.08]);
  const lw0: V = [Math.sin(0.5), 0, Math.cos(0.5)];
  const lu = nrm(cross(lv, lw0));
  const lw = cross(lu, lv);
  const handPaint = (x: number, y: number, z: number, n: V) => {
    // dried skin: fine wrinkles across the knuckles
    const c = tone(MUM, n, 0.02);
    return frac((y + x * 0.3) / (3 * PH_VSD)) < 0.3 ? soft(c, 1) : c;
  };
  const fr = fistF(J.Hdr, [0, -1, 0], [-1, 0, 0.1], J.Wrr, 0.86);
  rast(foreR, boxAround(J.Hdr, 0.35), fr.f, handPaint);
  rast(foreR, boxAround(J.Hdr, 0.35), fr.tip, (_x, _y, _z, n) => tone(IVR, n, -0.3));
  const fl = fistF(J.Hd, lu, mul(lw, -1), J.Wr, 0.86);
  rast(fore, boxAround(J.Hd, 0.35), fl.f, handPaint);
  rast(fore, boxAround(J.Hd, 0.35), fl.tip, (_x, _y, _z, n) => tone(IVR, n, -0.3));
  // two loose wrap ends trailing from the forearms
  for (const [fp, E, Wr, s] of [[fore, J.E, J.Wr, 1], [foreR, J.Er, J.Wrr, -1]] as [Sc, V, V, number][]) {
    const a0 = add(L3(E, Wr, 0.4), [s * 0.08, 0, -0.06]);
    const tl = loft([a0, add(a0, [s * 0.05, -0.2, -0.1]), add(a0, [s * 0.02, -0.42, -0.14]), add(a0, [s * 0.07, -0.6, -0.12])], (t) => lerp(0.05, 0.035, t), () => 0.009, { n: 4, ref: [0, 0, 1] });
    rast(fp, [add(a0, [-0.3, -0.75, -0.35]), add(a0, [0.3, 0.1, 0.2])], tl.f, (x, y, z, n) => {
      const [t, u] = tl.at(x, y, z);
      return Math.abs(u) > 0.03 || t > 0.96 ? tone(LIN, n, -0.4) : tone(LIN, n, -0.05);
    });
  }
  // ---------------------------------------------------------------- legs: wrapped, gold sandals
  const thigh = rb.pm('thigh_l', 'pelvis', J.H), shin = rb.pm('shin_l', 'thigh_l', J.K);
  const THF = phThigh(J), SHF = phShin(J), FT = phFoot(J);
  const tu = wrapU(J.H, J.K, 0.14), su = wrapU(J.K, J.A, 0.13);
  rast(thigh, [add(J.H, [-0.4, -1.1, -0.4]), add(J.H, [0.4, 0.3, 0.45])], (x, y, z) => THF(x, y, z) - wrapT(tu(x, y, z)), (x, y, z, n) => linPaint(tu(x, y, z), n, -0.05, x, y, z));
  rast(shin, [add(J.K, [-0.35, -1.15, -0.45]), add(J.K, [0.4, 0.25, 0.45])], (x, y, z) => SHF(x, y, z) - wrapT(su(x, y, z)), (x, y, z, n) => linPaint(su(x, y, z), n, -0.08, x, y, z));
  const fu = (x: number, _y: number, z: number) => (z * 0.9 + x * 0.3) / 0.1;
  rast(shin, [[J.A[0] - 0.3, 0.0, J.A[2] - 0.3], [J.A[0] + 0.35, 0.4, J.A[2] + 0.65]], (x, y, z) => Math.max(FT(x, y, z) - 0.01, 0.028 - y), (x, y, z, n) => linPaint(fu(x, y, z), n, -0.05, x, y, z));
  // the sandal: a gold sole under the foot and a strap from the toes to the ankle
  rast(shin, [[J.A[0] - 0.3, -0.01, J.A[2] - 0.3], [J.A[0] + 0.35, 0.06, J.A[2] + 0.65]], (x, y, z) => Math.max(FT(x, 0.05, z) - 0.012, y - 0.028, -y), (_x, _y, _z, n) => flat(GLD, n, -0.1), METAL);
  for (const s of [1, -1]) {
    const toe: V = [J.A[0] + 0.06, 0.08, J.A[2] + 0.36];
    rast(shin, boxAround(J.A, 0.6), capF(toe, add(J.A, [s * 0.1, 0.04, 0.02]), 0.018, 0.018), (_x, _y, _z, n) => tone(GLD, n, 0.1), METAL, (x, y, z) => FT(x, y, z) > -0.02);
  }
  // ---------------------------------------------------------------- shendyt: black pleats, a gold belt, the striped apron, the flail
  const kTop = 2.62, kBot = 1.56;
  const kR = (y: number) => {
    const t = clamp((kTop - y) / (kTop - kBot), 0, 1);
    return { t, rx: 0.39 + 0.19 * t, rz: 0.31 + 0.13 * t };
  };
  const kilt: F = (x, y, z) => {
    const { rx, rz } = kR(y);
    return Math.abs(Math.hypot(x / rx, (z + 0.01) / rz) - 1) * rz - 0.03;
  };
  const hemY = (a: number) => kBot + 0.06 * (0.5 + 0.5 * Math.cos(a));
  rast(pel, [[-0.85, kBot - 0.02, -0.7], [0.85, kTop + 0.02, 0.7]], kilt, (x, _y, z, n) => {
    const a = Math.atan2(x, z + 0.01);
    const f = frac((a * 13) / Math.PI);
    const c = f < 0.5 ? tone(PLEAT, n, 0.2) : tone(PLEAT, n, -0.12);
    return f < 0.07 ? PLEAT.dk : frac(_y / (4 * PH_VSD)) < 0.25 ? soft(c, 1) : c; // the pleat crease, a fine weave across
  }, 0, (x, y, z) => y < kTop && y > hemY(Math.atan2(x, z + 0.01)));
  const belt: F = (x, y, z) => {
    const { rx, rz } = kR(y);
    return Math.max(Math.abs(Math.hypot(x / (rx + 0.03), (z + 0.01) / (rz + 0.03)) - 1) * rz - 0.03, Math.abs(y - 2.55) - 0.07);
  };
  rast(pel, [[-0.7, 2.44, -0.6], [0.7, 2.66, 0.6]], belt, (x, y, z, n) => {
    if (Math.abs(y - 2.55) < 0.018) return frac(Math.atan2(x, z) * 8) < 0.22 ? GLD.base : flat(LAP, n, 0.1); // lapis inlay, gold studs
    if (Math.abs(Math.abs(y - 2.55) - 0.032) < 0.008) return GLD.dk;
    return frac(Math.atan2(x, z) * 16 + (y > 2.55 ? 0.5 : 0)) < 0.25 ? GLD.sh : flat(GLD, n, 0.1); // engraved chevrons
  }, gfl);
  const bkz = frontZ(belt, 0, 2.55) + 0.01;
  rast(pel, boxAround([0, 2.55, bkz], 0.16), ellF([0, 2.55, bkz], [0.09, 0.075, 0.03]), (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
  rast(pel, boxAround([0, 2.55, bkz], 0.16), ellF([0, 2.55, bkz + 0.02], [0.055, 0.045, 0.02]), (_x, _y, _z, n) => tone(LAP, n, 0.1));
  // the apron: a trapezoid of gold and lapis bands in a gold frame, hanging from the belt
  const apZ = (y: number) => frontZ(kilt, 0, y) + 0.03;
  const apz0 = apZ(2.46), apz1 = apZ(1.66);
  const apW = (y: number) => lerp(0.2, 0.12, clamp((y - 1.66) / 0.8, 0, 1));
  const apron: F = (x, y, z) => Math.max(Math.abs(x) - apW(y), Math.abs(z - lerp(apz1, apz0, clamp((y - 1.66) / 0.8, 0, 1))) - 0.022, y - 2.47, 1.63 - y);
  rast(pel, [[-0.3, 1.6, apz0 - 0.15], [0.3, 2.5, apz1 + 0.15]], apron, (x, y, _z, n) => {
    if (apW(y) - Math.abs(x) < 0.03 || y < 1.68) return apW(y) - Math.abs(x) > 0.018 && apW(y) - Math.abs(x) < 0.03 ? GLD.dk : flat(GLD, n, 0.2);
    // painted glyphs down the middle of the apron, the striped field either side
    if (Math.abs(x) < 0.074 && y > 1.7) return glyphCol(2.45 - y, x + 0.074, PH_VSD, 2) ? LAP.base : flat(GLD, n, 0.1);
    return band2e(2.47 - y, n, 0.12, x, y, _z);
  }, gfl);
  // the flail tucked in the belt at his right hip: a banded handle, three strands of beads
  const fb: V = [-0.2, 2.36, frontZ(belt, -0.2, 2.36) + 0.03], ft: V = [-0.4, 2.86, frontZ(TF, -0.4, 2.86, 0.04) + 0.04];
  rast(pel, [add(fb, [-0.35, -0.6, -0.3]), add(ft, [0.4, 0.15, 0.3])], capF(fb, ft, 0.026, 0.026), (x, y, z, n) => band2f(dot(sub([x, y, z], fb), nrm(sub(ft, fb))), n, 0.1), gfl);
  rast(pel, boxAround(ft, 0.1), ellF(ft, [0.04, 0.04, 0.04]), (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
  for (let i = 0; i < 3; i++) {
    const o = (i - 1) * 0.055;
    const pts: V[] = [add(ft, [o * 0.4, -0.02, 0.03]), add(ft, [-0.04 + o, -0.18, 0.07]), add(ft, [-0.05 + o * 1.4, -0.36, 0.08]), add(ft, [-0.04 + o * 1.6, -0.52, 0.07])];
    for (let k = 0; k < 7; k++) {
      const a = L3(pts[Math.min(3, Math.floor((k / 7) * 3))], pts[Math.min(3, Math.floor((k / 7) * 3) + 1)], frac((k / 7) * 3));
      const b = L3(pts[Math.min(3, Math.floor(((k + 0.8) / 7) * 3))], pts[Math.min(3, Math.floor(((k + 0.8) / 7) * 3) + 1)], frac(((k + 0.8) / 7) * 3));
      rast(pel, boxAround(a, 0.12), capF(a, b, 0.022, 0.022), (_x, _y, _z, n) => (k % 2 ? tone(LAP, n, 0.1) : tone(GLD, n, 0.15)), gfl);
    }
    rast(pel, boxAround(pts[3], 0.1), capF(pts[3], add(pts[3], [0, -0.07, 0]), 0.026, 0.008), (_x, _y, _z, n) => tone(GLD, n, 0.15), METAL);
  }
  // a loose wrap end trailing down from the small of the back
  {
    const a0: V = [0.22, 2.62, -0.24];
    const tl = loft([a0, [0.3, 2.3, -0.36], [0.34, 1.98, -0.42], [0.3, 1.72, -0.45]], (t) => lerp(0.055, 0.04, t), () => 0.009, { n: 4, ref: [1, 0, 0] });
    rast(pel, [[0.0, 1.6, -0.7], [0.6, 2.7, -0.1]], tl.f, (x, y, z, n) => (Math.abs(tl.at(x, y, z)[1]) > 0.035 ? tone(LIN, n, -0.4) : tone(LIN, n, -0.05)));
  }
  // ---------------------------------------------------------------- the crook (right fist): banded gold and lapis, the hook curling forward
  const wp = rb.pm('weapon', 'fore_r', J.Hdr);
  const cb: V = add(J.Hdr, [0, -0.36, 0]), ct: V = add(J.Hdr, [-0.04, 1.78, 0.07]);
  const cAx = nrm(sub(ct, cb));
  rast(wp, [add(cb, [-0.2, -0.1, -0.2]), add(ct, [0.2, 0.1, 0.2])], capF(cb, ct, 0.034, 0.03), (x, y, z, n) => {
    const f = frac((dot(sub([x, y, z], cb), cAx) + 0.03) / 0.26);
    return f < 0.24 ? flat(LAP, n, 0.15) : f < 0.3 || f > 0.94 ? GLD.dk : flat(GLD, n, 0.15); // bands with engraved edges
  }, gfl);
  rast(wp, boxAround(cb, 0.1), ellF(add(cb, [0, -0.01, 0]), [0.045, 0.04, 0.045]), (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
  const hc: V = add(ct, [0, 0, 0.17]), HR = 0.17;
  let prev = ct, s0 = 0;
  let tip: V = ct;
  for (let i = 1; i <= 16; i++) {
    const th = Math.PI - (i / 16) * (Math.PI + 0.55);
    const p: V = add(hc, [0, Math.sin(th) * HR, Math.cos(th) * HR]);
    const sA = s0, r0 = 0.03 + 0.008 * Math.max(0, (i - 12) / 4);
    rast(wp, boxAround(L3(prev, p, 0.5), 0.12), capF(prev, p, r0, r0 + 0.002), (x, y, z, n) => (frac((sA + Math.hypot(...sub([x, y, z], prev)) + 0.03 + 1.78) / 0.26) < 0.24 ? flat(LAP, n, 0.15) : flat(GLD, n, 0.15)), gfl);
    s0 += Math.hypot(...sub(p, prev));
    prev = p;
    tip = p;
  }
  // ---------------------------------------------------------------- the coffin lid (left fist): his own face in gold, the wings of Nut
  const vh = 0.52;
  const LC = add(add(J.Hd, mul(lv, -vh)), mul(lw, 0.16));
  const lidL = (x: number, y: number, z: number): V => {
    const d = sub([x, y, z], LC);
    return [dot(d, lu), dot(d, lv), dot(d, lw)];
  };
  const hw = (v: number) => (v > 0.92 ? 0.4 * Math.sqrt(Math.max(0, 1 - ((v - 0.92) / 0.46) ** 2)) : v > 0.72 ? lerp(0.48, 0.4, (v - 0.72) / 0.2) : v > -1.05 ? lerp(0.3, 0.48, (v + 1.05) / 1.77) : 0.3 * Math.sqrt(Math.max(0, 1 - ((v + 1.05) / 0.33) ** 2)));
  const wf = (u: number, v: number) => 0.03 + 0.07 * Math.sqrt(Math.max(0, 1 - (u / Math.max(0.05, hw(v))) ** 2));
  const faceL = ellF([0, 1.09, 0.075], [0.17, 0.21, 0.065]);
  const armsL = Un(0.02, [capF([-0.3, 0.5, 0.1], [0.14, 0.34, 0.11], 0.045, 0.04), capF([0.3, 0.5, 0.1], [-0.14, 0.34, 0.11], 0.045, 0.04)]);
  const lidLocal: F = (u, v, w) => {
    const H = hw(v);
    const body = Math.max(Math.abs(u) - H, w - wf(u, v), -0.045 - w, Math.abs(v) - 1.38);
    return Math.min(body, faceL(u, v, w), armsL(u, v, w));
  };
  const lidW: F = (x, y, z) => {
    const q = lidL(x, y, z);
    return lidLocal(q[0], q[1], q[2]);
  };
  const eyeL = (u: number, v: number) => Math.hypot((Math.abs(u) - 0.072) / 0.05, (v - 1.12) / 0.02);
  const lidPaint = (x: number, y: number, z: number, n: V) => {
    const [u, v, w] = lidL(x, y, z);
    if (w < -0.03) return frac((v + 0.2 * Math.sin(u * 9)) / (3 * PH_VSD)) < 0.3 ? shd(WOOD, tone(WOOD, n)) : tone(WOOD, n); // cedar grain
    const e = hw(v) - Math.abs(u);
    if (faceL(u, v, w) < 0.006 && v > 0.9) {
      // the young king's face: calcite eyes with obsidian irises, kohl, lapis brows
      const el = eyeL(u, v);
      if (el < 0.55 && Math.abs(Math.abs(u) - 0.072) < 0.018) return BLK.dk;
      if (el < 1) return IVR.hi;
      if (el < 1.45 || (Math.abs(v - 1.112) < 0.012 && Math.abs(u) > 0.1 && Math.abs(u) < 0.16)) return BLK.base;
      if (Math.abs(v - 1.165) < 0.014 && Math.abs(u) > 0.03 && Math.abs(u) < 0.13) return tone(LAP, n);
      return tone(GLD, n, 0.15);
    }
    if (armsL(u, v, w) < 0.006) return tone(GLD, n, 0.2);
    if (e < 0.035) return tone(GLD, n, 0.08);
    if (e < 0.06) return BLK.base;
    if (v > 0.84) return band2e(1.38 - v, n, 0.11, x, y, z); // the striped wig
    if (v > 0.5) {
      const r = Math.hypot(u, (v - 0.88) * 1.25);
      return frac(r / 0.11) < 0.55 ? flat(GLD, n, 0.1) : flat(LAP, n, 0.1); // the collar rows
    }
    if (v > 0.02) {
      // the wings of Nut: feathers, each with an engraved quill
      const f = frac((v - 0.02 + 0.5 * Math.abs(u)) / 0.13);
      if (f > 0.5 && frac(Math.abs(u) / 0.06) < 0.25) return GLD.sh;
      return f < 0.5 ? (f < 0.12 ? LAP.dk : flat(LAP, n, 0.1)) : flat(GLD, n, 0.1);
    }
    if (v < -1.12) return flat(GLD, n, 0.1);
    if (Math.abs(u) < 0.075) return glyphCol(0.02 - v, u + 0.075, PH_VSD, 7) ? BLK.base : flat(GLD, n, 0.1); // the text column, his name in glyphs
    return frac((v + 1.12) / 0.34) < 0.18 ? flat(GLD, n, 0.1) : flat(LAP, n, 0.05); // lapis fields, gold bands
  };
  const sd = rb.pm('shield', 'fore_l', J.Hd);
  const lidBox: Box = [add(LC, [-1.0, -1.45, -1.0]), add(LC, [1.0, 1.45, 1.0])];
  rast(sd, lidBox, lidW, lidPaint, gfl);
  // the handle on the lid's back, where the fist grips it
  const hb0 = add(LC, add(mul(lv, vh), add(mul(lu, -0.17), mul(lw, -0.16)))), hb1 = add(LC, add(mul(lv, vh), add(mul(lu, 0.17), mul(lw, -0.16))));
  rast(sd, boxAround(J.Hd, 0.4), capF(hb0, hb1, 0.03, 0.03), (_x, _y, _z, n) => tone(GLD, n), METAL);
  for (const p of [hb0, hb1]) rast(sd, boxAround(J.Hd, 0.4), capF(p, add(p, mul(lw, 0.13)), 0.028, 0.028), (_x, _y, _z, n) => tone(GLD, n, -0.1), METAL);
  // ---------------------------------------------------------------- symmetry, sockets, meta
  rb.mirrorLR();
  const S = PH_HEIGHT / measureHeight(rb, PH_VSD);
  const HS = head;
  rb.sockM('hand_l', 'fore_l', J.Hd);
  rb.sockM('hand_r', 'fore_r', J.Hdr);
  rb.sockM('crook_tip', 'weapon', tip);
  rb.sockM('lid_face', 'shield', add(LC, add(mul(lv, 0.9), mul(lw, 0.15))));
  rb.sockM('head_top', 'hat', HS.wld([0, 0.56, 0]));
  rb.sockM('hat_top', 'hat', HS.wld([0, 0.56, 0]));
  rb.sockM('back', 'torso', [0, J.C[1], J.C[2] - 0.38]);
  rb.sockM('shoulder_l', 'torso', add(J.S, [0, 0.16, 0]));
  rb.sockM('shoulder_r', 'torso', add(fx(J.S, -1), [0, 0.16, 0]));
  rb.sockM('hip_r', 'pelvis', [-0.45, 2.3, 0.05]);
  rb.sockM('chest', 'torso', [0, J.C[1], frontZ(TF, 0, J.C[1], 0.05)]);
  rb.sockM('heart', 'torso', [0.17, 2.88, frontZ(TF, 0.17, 2.88)]);
  rb.sockM('eye_l', 'head', HS.eyeC);
  rb.sockM('eye_r', 'head', fx(HS.eyeC, -1));
  rb.sockM('mouth', 'jaw', HS.wld([0, 0.05, 0.2]));
  rb.sockM('bandana_anchor', 'torso', [0, J.NB[1] - 0.06, J.NB[2] - 0.2]);
  rb.sockM('coat_anchor_l', 'pelvis', [0.5, kBot + 0.05, -0.03]);
  rb.sockM('coat_anchor_r', 'pelvis', [-0.5, kBot + 0.05, -0.03]);
  rb.sockM('coat_anchor_back', 'pelvis', [0, kBot + 0.05, -0.4]);
  rb.sockM('coat_anchor_front', 'pelvis', [0, kBot + 0.1, 0.45]);
  rb.sockM('cape_anchor', 'torso', [0, J.S[1] - 0.02, J.C[2] - 0.36]);
  const spec = rb.build({});
  spec.voxelSize = PH_VSD * S;
  const m = (v: number) => v * S;
  const mv = (v: V): V => [v[0] * S, v[1] * S, v[2] * S];
  const rel = (p: V, o: V): V => mv(sub(p, o));
  spec.meta = {
    kind: 'pharaoh',
    boss: true,
    height: PH_HEIGHT,
    hatTop: PH_HEIGHT,
    skullTop: m(HS.wld([0, 0.5, 0])[1]),
    radius: m(0.6),
    headY: m(HS.eyeC[1]),
    hipY: m(J.H[1]),
    kneeY: m(J.K[1]),
    shoulderY: m(J.S[1]),
    elbowY: m(J.E[1]),
    handY: m(J.Hd[1]),
    upperArmLen: m(J.S[1] - J.E[1]),
    foreArmLen: m(J.E[1] - J.Hd[1]),
    legLen: m(J.H[1]),
    facePivots: { eye_l: mv(HS.eyeC), eye_r: mv(fx(HS.eyeC, -1)), brow_l: mv(HS.browC), brow_r: mv(fx(HS.browC, -1)), jaw: mv(HS.jawP) },
    eyes: 'voxel',
    eyeColor: ICE.base,
    expressions: defaultExpressions(EXPR),
    defaultExpression: 'judging',
    frontGuard: true,
    // hit spheres (node-local offsets in metres) for bosses/Minibosses.ts
    hit: [
      { node: 'head', r: m(0.42), part: 'head', weak: 1.8, offset: rel(HS.wld([0, 0.2, 0.08]), J.N) },
      { node: 'torso', r: m(0.6), part: 'torso', offset: rel(J.C, J.W) },
      { node: 'pelvis', r: m(0.5), part: 'legs', offset: rel([0, 2.2, 0.02], J.P) },
      { node: 'pelvis', r: m(0.42), part: 'legs', offset: rel([0, 1.35, 0.1], J.P) },
      { node: 'pelvis', r: m(0.36), part: 'legs', offset: rel([0, 0.55, 0.05], J.P) },
    ],
    cloth: { cape: [0x1f3570, 0x121e44, 0xd69c2e], capeSize: [m(1.1), m(2.5)] },
  };
  return spec;
}

/** the head: a dried skull face, the cracked gold mask, burning eyes, the nemes and the uraeus */
function phHead(rb: RBm, J: PFig) {
  const N = J.N;
  // the head is sculpted in its own units and worn 1.2x: a big, readable head on the gaunt body
  const HSC = 1.2;
  const loc0 = toLocal(N, [J.pitch, 0, 0]), wld0 = toWorld(N, [J.pitch, 0, 0]);
  const loc = (x: number, y: number, z: number): V => mul(loc0(x, y, z), 1 / HSC);
  const wld = (q: V): V => wld0(mul(q, HSC));
  const L = (f: F): F => (x, y, z) => {
    const q = loc(x, y, z);
    return f(q[0], q[1], q[2]);
  };
  // ---- skull (head-local metres: origin at the skull base, +Z forward)
  const cran = ellF([0, 0.27, -0.02], [0.2, 0.235, 0.245]);
  const sk: F[] = [cran, ellF([0, 0.2, 0.09], [0.15, 0.15, 0.14]), ellF([0, 0.085, 0.13], [0.1, 0.06, 0.09])];
  for (const s of [1, -1]) {
    sk.push(capF([s * 0.155, 0.29, 0.13], [s * 0.03, 0.285, 0.205], 0.042, 0.036)); // brow ridge
    sk.push(capF([s * 0.11, 0.17, 0.15], [s * 0.17, 0.185, -0.01], 0.036, 0.044)); // cheekbone
  }
  const skull0 = Un(0.035, sk);
  const sock = (s: number) => ellF([s * 0.085, 0.228, 0.195], [0.056, 0.048, 0.07]);
  const socks = [sock(1), sock(-1)];
  const nose = capF([0, 0.19, 0.245], [0, 0.13, 0.245], 0.01, 0.028);
  const skullL: F = (x, y, z) => {
    let d = skull0(x, y, z);
    d = smax(d, -socks[0](x, y, z), 0.015);
    d = smax(d, -socks[1](x, y, z), 0.015);
    return smax(d, -nose(x, y, z), 0.01);
  };
  // ---- the gold death mask over his right side, broken off along a jagged line
  const mk: F[] = [ellF([0, 0.205, 0.105], [0.168, 0.165, 0.145]), capF([0, 0.27, 0.24], [0, 0.15, 0.28], 0.02, 0.03), ellF([0, 0.1, 0.2], [0.06, 0.022, 0.03])];
  for (const s of [1, -1]) mk.push(ellF([s * 0.1, 0.15, 0.16], [0.07, 0.06, 0.07]), capF([s * 0.13, 0.29, 0.16], [s * 0.02, 0.29, 0.225], 0.028, 0.026));
  const mask0 = Un(0.04, mk);
  const almond = ellF([-0.085, 0.228, 0.22], [0.052, 0.024, 0.07]);
  const maskL: F = (x, y, z) => smax(mask0(x, y, z), -almond(x, y, z), 0.008);
  const xb = (y: number) => 0.028 + 0.026 * tri(y / 0.075 + 0.35);
  const inMask = (q: V) => q[0] < xb(q[1]) && q[1] > 0.075 && q[1] < 0.36;
  const headL: F = (x, y, z) => (inMask([x, y, z]) ? Math.min(maskL(x, y, z), cran(x, y, z)) : skullL(x, y, z));
  // ---- the jaw: a bony mandible, the gold chin of the mask and its braided beard
  const jw: F[] = [ellF([0, -0.035, 0.16], [0.06, 0.045, 0.04]), ellF([0, 0.035, 0.135], [0.085, 0.035, 0.075])];
  for (const s of [1, -1]) jw.push(capF([s * 0.145, 0.12, -0.01], [s * 0.125, 0.0, 0.03], 0.034, 0.04), capF([s * 0.125, 0.0, 0.03], [s * 0.04, -0.035, 0.15], 0.04, 0.04));
  const jaw0 = Un(0.04, jw);
  const chin = ellF([0, -0.02, 0.168], [0.075, 0.06, 0.05]);
  const beard = Un(0.02, [capF([0, -0.07, 0.19], [0, -0.2, 0.208], 0.04, 0.032), ellF([0, -0.22, 0.222], [0.034, 0.022, 0.03])]);
  const jawL: F = (x, y, z) => (x < xb(y) && y < 0.03 ? Math.min(jaw0(x, y, z), chin(x, y, z), beard(x, y, z)) : jaw0(x, y, z));
  // ---- parts
  const hd = rb.pm('head', 'torso', N);
  const Jp = wld([0, 0.11, 0.0]);
  const jaw = rb.pm('jaw', 'head', Jp);
  const box: Box = [add(N, [-0.44, -0.4, -0.52]), add(N, [0.44, 0.64, 0.72])];
  const teeth = (q: V, lo: number, hi: number) => q[1] > lo && q[1] < hi && q[2] > 0.13;
  const toothGap = (q: V) => frac(Math.atan2(q[0], q[2] - 0.0) / 0.21 + 0.5) < 0.24;
  rast(hd, box, L(headL), (x, y, z, n) => {
    const q = loc(x, y, z);
    if (inMask(q) && maskL(q[0], q[1], q[2]) > -0.012) {
      if (almond(q[0], q[1], q[2]) < 0.012) return BLK.dk; // inside the eye opening
      if (almond(q[0], q[1], q[2]) < 0.026) return BLK.base; // kohl
      if (capF([-0.135, 0.236, 0.2], [-0.2, 0.228, 0.1], 0.012, 0.009)(q[0], q[1], q[2]) < 0) return BLK.base; // the kohl tail
      if (xb(q[1]) - q[0] < 0.016) return GLD.sh; // the broken edge
      const t = clamp(((q[0] - 0.04) * -0.17 + (q[1] - 0.2) * -0.06) / (0.17 * 0.17 + 0.06 * 0.06), 0, 1);
      if (Math.hypot(q[0] - lerp(0.04, -0.13, t), q[1] - lerp(0.2, 0.14, t)) < 0.008) return GLD.dk; // a crack running into the gold
      if (n[0] < -0.62 || n[1] < -0.55) return GLD.sh;
      // the mask: hammered gold, engraved lines for the brow, the cheek and the lip
      if (Math.abs(q[1] - 0.305) < 0.006 || (Math.abs(q[1] - 0.118) < 0.006 && q[2] > 0.2) || Math.abs(Math.hypot(q[0] + 0.1, q[1] - 0.16) - 0.07) < 0.006) return GLD.sh;
      return hammer(GLD, flat(GLD, n, 0.22), x, y, z, n, 0.075);
    }
    if (socks[q[0] > 0 ? 0 : 1](q[0], q[1], q[2]) < 0.02) return BLK.dk; // deep sockets
    if (socks[q[0] > 0 ? 0 : 1](q[0], q[1], q[2]) < 0.034) return BONE.dk; // the socket rim in shadow
    if (nose(q[0], q[1], q[2]) < 0.012) return BLK.dk;
    if (teeth(q, 0.032, 0.082) && n[2] > 0.05) return toothGap(q) ? BLK.dk : tone(IVR, n, 0.1);
    if (q[2] < 0.02) return tone(MUM, n, 0.0); // dried skin over the temples, under the nemes
    return tone(BONE, n, 0.02);
  }, (c) => (inR(GLD, c) ? METAL : 0));
  rast(jaw, box, L(jawL), (x, y, z, n) => {
    const q = loc(x, y, z);
    if (q[0] < xb(q[1]) && q[1] < 0.03 && Math.min(chin(q[0], q[1], q[2]), beard(q[0], q[1], q[2])) < 0.006) {
      if (beard(q[0], q[1], q[2]) < 0.006 && q[1] < -0.06) return frac((q[1] + 0.02) / 0.065) < 0.3 ? flat(LAP, n, 0.15) : flat(GLD, n, 0.15);
      return xb(q[1]) - q[0] < 0.016 ? GLD.sh : hammer(GLD, tone(GLD, n, 0.12), x, y, z, n, 0.075);
    }
    if (teeth(q, 0.03, 0.072) && n[2] > 0.05 && n[1] > -0.3) return toothGap(q) ? BLK.dk : tone(IVR, n, 0.05);
    if (headL(q[0], q[1], q[2]) < -0.004) return BLK.dk; // inside the mouth
    return tone(BONE, n, -0.06);
  }, (c) => (inR(GLD, c) ? METAL : 0));
  // ---- eyes: ice-blue fire deep in the sockets (glowing, a white-hot core)
  const e: V = [0.085, 0.226, 0.182];
  const eyeC = wld(e);
  const eye = rb.pm('eye_l', 'head', eyeC);
  const eR = ellF(e, [0.037, 0.031, 0.03]);
  rast(eye, boxAround(eyeC, 0.1), L(eR), (x, y, z) => {
    const q = sub(loc(x, y, z), e);
    if (q[2] < -0.012) return ICE.dk;
    const r = Math.hypot(q[0] / 0.037, q[1] / 0.031);
    return r < 0.42 ? ICE.core : r < 0.78 ? ICE.hi : ICE.base;
  }, GLOW);
  // ---- brows: the leathery brow ridge on the skull side, the lapis inlay on the mask side
  const bo: V = [0.155, 0.29, 0.13], bi: V = [0.03, 0.285, 0.205];
  const browC = wld(L3(bo, bi, 0.5));
  const bl = rb.pm('brow_l', 'head', browC);
  const bF = capF(bo, bi, 0.042, 0.036), bF2 = capF(add(bo, [0, 0.006, 0.006]), add(bi, [0, 0.006, 0.006]), 0.054, 0.046);
  rast(bl, boxAround(browC, 0.26), L(bF2), (x, y, z, n) => {
    const q = loc(x, y, z);
    if (bF(q[0], q[1], q[2]) < 0.004) return null;
    const ax = L3(bo, bi, clamp((bo[0] - q[0]) / (bo[0] - bi[0]), 0, 1));
    if (q[1] - ax[1] < 0.01) return null;
    return tone(BONE, n, -0.1);
  });
  const br = rb.pm('brow_r', 'head', fx(browC, -1));
  const lb = capF([-0.035, 0.287, 0.246], [-0.15, 0.281, 0.19], 0.016, 0.012);
  rast(br, boxAround(fx(browC, -1), 0.26), L(lb), (_x, _y, _z, n) => flat(LAP, n, 0.2));
  // ---- the nemes (its own part): a striped hood flaring over the shoulders, a gold brow band, the queue
  const hat = rb.pm('hat', 'head', wld([0, 0.3, 0]));
  const aW = (y: number) => (y > 0.05 ? lerp(0.3, 0.285, (y - 0.05) / 0.3) : lerp(0.3, 0.57, Math.pow(clamp((0.05 - y) / 0.37, 0, 1), 1.25)));
  const hoodLow: F = (x, y, z) => {
    const A = aW(y), zc = -0.05, B = 0.26 + 0.04 * clamp((0.05 - y) / 0.37, 0, 1);
    const q = Math.pow(Math.pow(Math.abs(x) / A, 3.2) + Math.pow(Math.abs(z - zc) / B, 3.2), 1 / 3.2);
    return Math.max((q - 1) * Math.min(A, B), y - 0.36, -0.32 - y);
  };
  const cap = ellF([0, 0.3, -0.035], [0.275, 0.235, 0.285]);
  const queue = capF([0, 0.0, -0.3], [0, -0.44, -0.37], 0.075, 0.045);
  const win: F = (x, y, z) => Math.max(Math.abs(x) - 0.212, 0.012 - z, y - 0.335);
  const nemes: F = (x, y, z) => smax(smin(smin(cap(x, y, z), hoodLow(x, y, z), 0.05), queue(x, y, z), 0.04), -win(x, y, z), 0.012);
  rast(hat, [add(N, [-0.92, -0.75, -0.8]), add(N, [0.92, 0.78, 0.68])], L(nemes), (x, y, z, n) => {
    const q = loc(x, y, z);
    if (q[1] < -0.38 && queue(q[0], q[1], q[2]) < 0.01) return flat(GLD, n, 0.2); // the queue's gold tie
    if (win(q[0], q[1], q[2]) > -0.012 && q[1] < 0.335 && Math.abs(q[0]) < 0.23 && q[2] > 0) return LAP.dk; // the inner edge of the cloth
    if (q[1] > 0.335 && q[1] < 0.4 && q[2] > 0.06) return Math.abs(q[1] - 0.367) < 0.022 ? (frac(Math.atan2(q[0], q[2]) * 10) < 0.2 ? GLD.sh : flat(GLD, n, 0.3)) : GLD.sh; // the brow band, engraved
    return band2e(0.335 - q[1], n, 0.12, x, y, z);
  }, gfl);
  // ---- the uraeus: a rearing gold cobra on the brow, its hood inlaid with lapis, eyes of the same cold fire
  const ub = loft([[0, 0.36, 0.25], [0, 0.44, 0.275], [0, 0.52, 0.27], [0, 0.6, 0.27]], (t) => lerp(0.03, 0.024, t), (t) => lerp(0.03, 0.024, t));
  const hood = ellF([0, 0.585, 0.272], [0.068, 0.088, 0.022]);
  const uh = ellF([0, 0.675, 0.288], [0.026, 0.024, 0.04], [0.35, 0, 0]);
  const ur = Un(0.02, [ub.f, hood, uh]);
  rast(hat, [add(N, [-0.26, 0.2, -0.05]), add(N, [0.26, 1.05, 0.66])], L(ur), (x, y, z, n) => {
    const q = loc(x, y, z);
    if (hood(q[0], q[1], q[2]) < 0.004 && q[2] > 0.28 && Math.abs(q[0]) < 0.05 && frac((q[1] - 0.52) / 0.05) < 0.45) return flat(LAP, n, 0.2);
    return flat(GLD, n, 0.2);
  }, gfl);
  for (const s of [1, -1]) {
    const ue = wld([s * 0.016, 0.682, 0.318]);
    rast(hat, boxAround(ue, 0.06), ellF(ue, [0.012, 0.012, 0.012]), () => ICE.hi, GLOW);
  }
  return { loc, wld, eyeC, browC, jawP: Jp };
}

export function pharaohHD(): RigSpec {
  return once('pharaoh', buildPharaoh);
}

// ====================================================================== THE DUST MARSHAL
const MS_VSD = 1 / 46;
const MS_HEIGHT = 4.0; // to the hat crown (tier 3's horns add to it)
const INK: Ramp = { hi: 0x302c38, lt: 0x24212b, base: 0x1a1820, sh: 0x121016, dk: 0x09080c }; // the shadow
const BLOOD: Ramp = { hi: 0x46140f, lt: 0x360f0c, base: 0x270a09, sh: 0x1a0606, dk: 0x0c0303 }; // tier 3's blood-dark coat
const LEA: Ramp = { hi: 0x463428, lt: 0x34261d, base: 0x261b15, sh: 0x19110d, dk: 0x0c0806 }; // belt and holster leather
const BRASS: Ramp = { hi: 0xfff0b0, lt: 0xeec674, base: 0xc8963c, sh: 0x84601f, dk: 0x4a3010 };
const SILV: Ramp = { hi: 0xffffff, lt: 0xe4eaf2, base: 0xaab4c2, sh: 0x6c7684, dk: 0x3a4048 };
const GOLDS: Ramp = { hi: 0xfff4c0, lt: 0xffd870, base: 0xe0a83a, sh: 0xa06c1c, dk: 0x5c380c };
const HORN: Ramp = { hi: 0x7a3a2a, lt: 0x5c2619, base: 0x401710, sh: 0x290d09, dk: 0x140604 };

interface MFig { A: V; K: V; H: V; P: V; W: V; C: V; S: V; NB: V; N: V; pitch: number; E: V; Wr: V; Hd: V }
const MJ: MFig = {
  A: [0.32, 0.15, -0.03],
  K: [0.27, 0.98, 0.07],
  H: [0.19, 1.84, 0],
  P: [0, 1.88, 0],
  W: [0, 2.1, 0.01],
  C: [0, 2.56, 0.05],
  S: [0.55, 2.92, 0.12],
  NB: [0, 2.98, 0.1],
  N: [0, 3.2, 0.24],
  pitch: 0.07,
  E: [0.74, 2.36, -0.01],
  Wr: [0.8, 1.86, 0.12],
  Hd: [0.815, 1.76, 0.16],
};
interface MLook { coat: Ramp; rim: number; eye: { core: number; hi: number; base: number }; star: Ramp; fit: Ramp; gun: Ramp; grip: Ramp; T: number }
const LOOKS: Record<number, MLook> = {
  1: { T: 1, coat: INK, rim: 0x51648c, eye: { core: 0xfff6dc, hi: 0xffd070, base: 0xf0a028 }, star: SILV, fit: SILV, gun: STL, grip: IVR },
  2: { T: 2, coat: INK, rim: 0x8c6a34, eye: { core: 0xfff4d0, hi: 0xffc050, base: 0xf08a18 }, star: GOLDS, fit: GOLDS, gun: STL, grip: IVR },
  3: { T: 3, coat: BLOOD, rim: 0x9c2a1a, eye: { core: 0xffe0c8, hi: 0xff5a32, base: 0xd01a0a }, star: GOLDS, fit: GOLDS, gun: GOLDS, grip: BLK },
};

function msTorso(J: MFig): F {
  const { C, S, NB, N, W } = J;
  const fs: F[] = [
    ellF([0, W[1] + 0.02, 0], [0.25, 0.15, 0.18]),
    ellF([0, 2.32, 0.03], [0.28, 0.2, 0.19]),
    ellF(C, [0.37, 0.33, 0.24], [0.14, 0, 0]),
    capF(add(NB, [0, -0.1, -0.04]), add(N, [0, -0.06, -0.08]), 0.13, 0.11),
  ];
  for (const s of [1, -1]) {
    fs.push(ellF([s * 0.17, 2.66, C[2] + 0.15], [0.19, 0.12, 0.11], [0.15, 0, s * -0.12]));
    fs.push(ellF([s * 0.27, 2.5, C[2] - 0.04], [0.14, 0.3, 0.2]));
    fs.push(ellF([s * 0.2, 2.7, C[2] - 0.2], [0.17, 0.2, 0.1]));
    fs.push(capF([s * 0.08, NB[1] + 0.06, NB[2] - 0.04], [s * (S[0] - 0.08), S[1] + 0.03, S[2] - 0.04], 0.11, 0.08));
    fs.push(ellF(add(fx(S, s), [s * 0.03, 0.01, 0]), [0.14, 0.14, 0.15]));
  }
  return Un(0.06, fs);
}
function msPelvis(J: MFig): F {
  const fs: F[] = [ellF([0, 1.9, -0.02], [0.32, 0.19, 0.24])];
  for (const s of [1, -1]) fs.push(ellF([s * 0.15, 1.82, -0.1], [0.17, 0.18, 0.16]), ellF(fx(J.H, s), [0.18, 0.17, 0.18]));
  return Un(0.06, fs);
}
const msArm = (J: MFig): F => Un(0.05, [ellF(add(J.S, [0.03, 0.01, 0]), [0.14, 0.14, 0.15]), capF(J.S, J.E, 0.12, 0.09), ellF(add(L3(J.S, J.E, 0.42), [0, 0, 0.03]), [0.1, 0.19, 0.1])]);
const msFore = (J: MFig): F => Un(0.05, [ellF(J.E, [0.09, 0.09, 0.09]), capF(J.E, J.Wr, 0.1, 0.072), ellF(add(L3(J.E, J.Wr, 0.27), [0, 0, 0.015]), [0.105, 0.17, 0.1])]);
const msThigh = (J: MFig): F => Un(0.06, [capF(J.H, J.K, 0.19, 0.12), ellF(add(L3(J.H, J.K, 0.35), [0, 0, 0.04]), [0.17, 0.33, 0.17])]);
const msShin = (J: MFig): F => Un(0.05, [ellF(add(J.K, [0, 0, 0.03]), [0.12, 0.12, 0.12]), capF(J.K, J.A, 0.115, 0.075), ellF(add(L3(J.K, J.A, 0.28), [0, 0, -0.04]), [0.12, 0.22, 0.12])]);
/** a pointed boot toe on the left ankle */
function msFoot(J: MFig): F {
  const A = J.A, yaw = 0.14, c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (q: V): V => [A[0] + c * q[0] + s * q[2], q[1], A[2] - s * q[0] + c * q[2]];
  const foot = loft([at([0, 0.1, -0.11]), at([0, 0.1, 0.05]), at([0.01, 0.075, 0.21]), at([0.02, 0.05, 0.35]), at([0.03, 0.035, 0.44])], (t) => lerp(0.095, 0.022, Math.pow(t, 1.4)) + 0.02 * Math.sin(t * Math.PI), (t) => lerp(0.095, 0.028, Math.pow(t, 0.9)), { n: 2.6, wedge: 0.15 });
  return (x, y, z) => Math.max(foot.f(x, y, z), -y);
}
/** the painted shadow light: plane tones in near-black (the rim is added by rimPass) */
const ink = (R: Ramp) => (n: V, bias = 0) => tone(R, n, bias);
/** coat leather: creases along the grain with a lit lip beside each */
const hide = (r: Ramp, c: number, x: number, y: number, z: number, n: V) => {
  const [a, b] = faceUV(x, y, z, n);
  const k = grain(a, b, MS_VSD);
  return k === 1 ? shd(r, c) : k === 2 ? lit(r, c) : c;
};
/** shirt and trouser cloth: warp ribs and weft ticks */
const twill = (r: Ramp, c: number, x: number, y: number, z: number, n: V) => {
  const [a, b] = faceUV(x, y, z, n);
  const k = weave(a, b, MS_VSD, 3, 4);
  return k === 1 ? shd(r, c) : k === 2 ? lit(r, c) : c;
};
/** a thin rim light down the silhouette, as from a light behind him: in each voxel row, the outermost
 *  column of voxels on a side is found (as seen from the front), and only its back edge takes the rim
 *  colour, which is where the silhouette falls from any front or three-quarter view */
function rimPass(s: Sc, rim: number, sides: number[], ok: (c: number) => boolean, tol = 1) {
  const m = s.m, ext = new Map<number, number>(), back = new Map<number, number>();
  const key = (j: number, sd: number) => j * 2 + (sd > 0 ? 1 : 0);
  m.forEach((i, j) => {
    for (const sd of sides) {
      const kk = key(j, sd), v = sd * i, cur = ext.get(kk);
      if (cur === undefined || v > cur) ext.set(kk, v);
    }
  });
  const edge = (i: number, j: number, k: number, sd: number) => sd * i >= ext.get(key(j, sd))! - tol && !m.has(i + sd, j, k);
  m.forEach((i, j, k) => {
    for (const sd of sides) {
      if (!edge(i, j, k, sd)) continue;
      const kk = key(j, sd), cur = back.get(kk);
      if (cur === undefined || k < cur) back.set(kk, k);
    }
  });
  const todo: [number, number, number][] = [];
  m.forEach((i, j, k, c) => {
    if (!ok(c)) return;
    for (const sd of sides) if (edge(i, j, k, sd) && k <= back.get(key(j, sd))! + 1) todo.push([i, j, k]);
  });
  for (const [i, j, k] of todo) m.set(i, j, k, rim, VF.SOLID | VF.EMISSIVE);
}

interface SkirtO { y0: number; yh: number; rx: [number, number]; rz: [number, number]; cz: number; e: number; open: [number, number]; rags: number[]; ragL: number; hemAmp: number; hemN: number; holes: [number, number, number, number][]; th: number; fold: [number, number] }
/** one side of a long coat skirt: a flaring shell with deep folds, open at the front, vented at the back */
function skirtPanel(s: Sc, side: number, o: SkirtO, paint: (n: V, ph: number, lining: boolean, dust: number, edge: boolean, p: V, a: number, hy: number) => number, fl: (c: number) => number) {
  const radii = (y: number) => {
    const t = clamp((o.y0 - y) / (o.y0 - o.yh), 0, 1);
    const e = Math.pow(t, o.e);
    return { t, rx: lerp(o.rx[0], o.rx[1], e), rz: lerp(o.rz[0], o.rz[1], e) };
  };
  const fold = (a: number, t: number) => t * (o.fold[0] * Math.sin(a * 6 + 0.6) + o.fold[1] * Math.sin(a * 11 + 1.9));
  const hem = (a: number) => {
    let y = o.yh + o.hemAmp * tri((a * o.hemN) / Math.PI + 0.25);
    for (const r of o.rags) y -= o.ragL * Math.max(0, 1 - Math.abs(wrapA(a - r)) / 0.075);
    return y;
  };
  const f: F = (x, y, z) => {
    const { t, rx, rz } = radii(y);
    const a = Math.atan2(x, z - o.cz);
    const k = 1 + fold(a, t);
    return Math.abs(Math.hypot(x / (rx * k), (z - o.cz) / (rz * k)) - 1) * Math.min(rx, rz) * k - o.th;
  };
  const only = (x: number, y: number, z: number) => {
    if (x * side < -0.004) return false;
    const { t } = radii(y);
    const a = Math.atan2(x, z - o.cz);
    if (y > o.y0 || y < hem(a)) return false;
    if (Math.abs(a) < o.open[0] + o.open[1] * t) return false;
    if (Math.abs(wrapA(a - Math.PI)) < 0.025 + 0.05 * t) return false;
    for (const [ha, hy, ra, ry] of o.holes) if (Math.hypot(wrapA(a - ha) / ra, (y - hy) / ry) < 1) return false;
    return true;
  };
  const R = Math.max(o.rx[1], o.rz[1]) * 1.2 + 0.05;
  rast(s, [[side > 0 ? -0.02 : -R, o.yh - o.ragL - 0.05, o.cz - R], [side > 0 ? R : 0.02, o.y0 + 0.02, o.cz + R]], f, (x, y, z, n) => {
    const { t, rx, rz } = radii(y);
    const a = Math.atan2(x, z - o.cz);
    const rn = Math.hypot(x / rx, (z - o.cz) / rz) / (1 + fold(a, t));
    return paint(n, Math.sin(a * 6 + 0.6) * t, rn < 0.985, sstep(hem(a) + 0.18, hem(a), y), Math.abs(a) - (o.open[0] + o.open[1] * t) < 0.05, [x, y, z], a, y - hem(a));
  }, fl, only);
}

/** a long revolver on its own part: barrel along F (rest: down), sights along U, grip centre at g; returns the muzzle */
export function revolverInto(s: Sc, g: V, F0: V, U0: V, o: { body: Ramp; trim: Ramp; grip: Ramp; L: number; k: number }) {
  const k = o.k;
  const Fd = nrm(F0), Ud = nrm(sub(U0, mul(Fd, dot(U0, Fd)))), Rd = cross(Fd, Ud);
  const ga = nrm(add(mul(Ud, -0.94), mul(Fd, -0.34)));
  const J0 = sub(g, mul(ga, 0.11 * k));
  const P = (f: number, u: number, r = 0): V => add(J0, add(mul(Fd, f * k), add(mul(Ud, u * k), mul(Rd, r * k))));
  const tip = P(0.3 + o.L, 0.03);
  const bx: Box = [
    [Math.min(g[0], tip[0]) - 0.3, Math.min(g[1], tip[1]) - 0.3, Math.min(g[2], tip[2]) - 0.3],
    [Math.max(g[0], tip[0]) + 0.3, Math.max(g[1], tip[1]) + 0.3, Math.max(g[2], tip[2]) + 0.3],
  ];
  const M = (r: Ramp) => metal(r);
  rast(s, bx, capF(add(J0, mul(ga, 0.02 * k)), add(J0, mul(ga, 0.22 * k)), 0.044 * k, 0.05 * k), (x, y, z, n) => {
    // checkered grip panels
    const d = sub([x, y, z], J0);
    const a = dot(d, ga), b = dot(d, Rd) + dot(d, Fd);
    const c = tone(o.grip, n, 0.1);
    return frac((a + b) / 0.04) < 0.22 || frac((a - b) / 0.04) < 0.22 ? shd(o.grip, c) : c;
  });
  rast(s, bx, ellF(add(J0, mul(ga, 0.235 * k)), [0.052 * k, 0.052 * k, 0.052 * k]), M(o.trim), METAL);
  rast(s, bx, capF(P(-0.03, 0.03), P(0.13, 0.03), 0.052 * k, 0.052 * k), (x, y, z, n) => {
    // the frame: engraved scrollwork, a running wave of lines
    const d = sub([x, y, z], J0);
    const f = dot(d, Fd), u = dot(d, Ud);
    const c = tone(o.body, n, 0.08);
    return Math.abs(frac(f / 0.05) - 0.5 - 0.25 * Math.sin(u * 60)) < 0.1 ? shd(o.body, c) : c;
  }, METAL);
  rast(s, bx, capF(P(0.0, 0.085), P(0.28, 0.072), 0.02 * k, 0.02 * k), M(o.body), METAL);
  rast(s, bx, capF(P(0.0, 0.07), P(-0.065, 0.125), 0.02 * k, 0.011 * k), M(o.body), METAL);
  rast(s, bx, capF(P(0.06, -0.01), P(0.045, -0.065), 0.011 * k, 0.008 * k), M(o.trim), METAL);
  for (let i = 0; i < 9; i++) {
    const a0 = (i / 9) * Math.PI, a1 = ((i + 1) / 9) * Math.PI;
    rast(s, bx, capF(P(0.06 + Math.cos(a0) * 0.05, -0.03 - Math.sin(a0) * 0.05), P(0.06 + Math.cos(a1) * 0.05, -0.03 - Math.sin(a1) * 0.05), 0.012 * k, 0.012 * k), M(o.trim), METAL);
  }
  const cc = P(0.2, 0.02);
  rast(s, bx, capF(P(0.13, 0.02), P(0.27, 0.02), 0.068 * k, 0.068 * k), (x, y, z, n) => {
    const d = sub([x, y, z], cc);
    return Math.cos(Math.atan2(dot(d, Rd), dot(d, Ud)) * 6) > 0.72 ? o.body.sh : tone(o.body, n, 0.12);
  }, METAL);
  rast(s, bx, capF(P(0.27, 0.035), P(0.27 + o.L, 0.035), 0.035 * k, 0.031 * k), (x, y, z, n) => {
    // the barrel: engraved bands at the breech and the muzzle, a line of scroll between them
    const f = (dot(sub([x, y, z], J0), Fd) / k - 0.27) / o.L;
    const c = tone(o.body, n, 0.08);
    if (Math.abs(f - 0.06) < 0.02 || Math.abs(f - 0.94) < 0.02) return o.trim.lt;
    if (f > 0.12 && f < 0.88 && Math.abs(frac(f * 9) - 0.5) < 0.12 && dot(n, Ud) > 0.2) return shd(o.body, c);
    return c;
  }, METAL);
  rast(s, bx, capF(P(0.27, -0.02), P(0.27 + o.L * 0.6, -0.015), 0.022 * k, 0.02 * k), M(o.body), METAL);
  rast(s, bx, capF(P(0.23 + o.L, 0.07), P(0.26 + o.L, 0.08), 0.012 * k, 0.01 * k), M(o.trim), METAL);
  carve(s, bx, capF(P(0.24 + o.L, 0.035), P(0.34 + o.L, 0.035), 0.015 * k, 0.015 * k));
  return P(0.3 + o.L, 0.035);
}
/** a five-point star badge in a ring, bevelled arms (one facet lit, one dark), ball tips */
export function starInto(s: Sc, c: V, nz: V, R: number, M: Ramp, gem?: number) {
  const w = nrm(nz), u = nrm(cross([0, 1, 0], w)), v = cross(w, u);
  const L = (x: number, y: number, z: number): V => {
    const d = sub([x, y, z], c);
    return [dot(d, u), dot(d, v), dot(d, w)];
  };
  const seg = (Math.PI * 2) / 5, Ri = R * 0.42;
  const P1x = Ri * Math.cos(seg / 2), P1y = Ri * Math.sin(seg / 2);
  const edge = (phi: number) => (R * P1y) / (Math.cos(phi) * P1y - Math.sin(phi) * (P1x - R));
  const geo = (q: V) => {
    const r = Math.hypot(q[0], q[1]);
    let phi = (((Math.atan2(q[0], q[1]) % seg) + seg) % seg);
    const side = phi > seg / 2;
    if (side) phi = seg - phi;
    return { r, side, e: edge(phi) };
  };
  const dep = R * 0.24;
  const starF: F = (x, y, z) => {
    const q = L(x, y, z);
    const { r, e } = geo(q);
    return Math.max((r - e) * 0.85, q[2] - dep * (0.3 + 0.7 * clamp(1 - r / e, 0, 1)), -q[2] - 0.012);
  };
  const ringF: F = (x, y, z) => {
    const q = L(x, y, z);
    return Math.hypot(Math.hypot(q[0], q[1]) - R * 0.86, q[2] - 0.01) - R * 0.075;
  };
  const bx = boxAround(c, R * 1.4);
  rast(s, bx, ringF, (x, y, z, n) => {
    const q = L(x, y, z);
    return frac(Math.atan2(q[0], q[1]) * 5.5) < 0.3 ? M.sh : tone(M, n, 0.1); // milgrain beading round the ring
  }, METAL);
  rast(s, bx, starF, (x, y, z, n) => {
    const q = L(x, y, z);
    if (gem !== undefined && Math.hypot(q[0], q[1]) < R * 0.15) return gem;
    const { r, side, e } = geo(q);
    if (r > e * 0.84 && r < e * 0.92 && r > R * 0.3) return M.sh; // an engraved border inside each arm
    if (Math.abs(r - R * 0.24) < 0.008) return M.dk; // an engraved ring round the centre
    return side ? tone(M, n, -0.12) : M.hi;
  }, (c2) => (c2 === gem || c2 === M.hi ? VF.SOLID | VF.EMISSIVE | VF.METAL : METAL));
  for (let i = 0; i < 5; i++) {
    const a = i * seg;
    const p = add(c, add(mul(u, Math.sin(a) * R), add(mul(v, Math.cos(a) * R), mul(w, 0.012))));
    rast(s, boxAround(p, R * 0.3), ellF(p, [R * 0.1, R * 0.1, R * 0.1]), (_x, _y, _z, n) => tone(M, n, 0.2), METAL);
  }
  if (gem === undefined) {
    const p = add(c, mul(w, dep * 0.9));
    rast(s, boxAround(p, R * 0.3), ellF(p, [R * 0.14, R * 0.14, R * 0.07]), (_x, _y, _z, n) => tone(M, n, 0.35), METAL);
  }
}

function buildMarshal(T: number): RigSpec {
  const J = MJ, Lk = LOOKS[T];
  const rb = new RBm(`dust_marshal_${T}`, MS_VSD);
  const TF = msTorso(J), PF = msPelvis(J), AF = msArm(J), FF = msFore(J);
  const body = ink(INK), coat = ink(Lk.coat);
  const rimFl = (c: number) => (c === Lk.rim ? VF.SOLID | VF.EMISSIVE : 0);
  // ---------------------------------------------------------------- pelvis, torso: the vest under an open duster
  const pel = rb.pm('pelvis', undefined, J.P);
  const tor = rb.pm('torso', 'pelvis', J.W);
  rast(pel, [[-0.7, 1.45, -0.6], [0.7, 2.25, 0.5]], PF, (x, y, z, n) => twill(INK, body(n, -0.08), x, y, z, n), rimFl);
  rast(tor, [[-1.0, 1.95, -0.6], [1.0, J.N[1], 0.7]], TF, (x, y, z, n) => {
    const c = body(n, -0.1);
    // the vest front: a button placket, stitched, then the cloth
    if (z > 0.1 && Math.abs(x) < 0.02) return frac(y / 0.09) < 0.25 ? Lk.fit.base : shd(INK, c);
    return twill(INK, c, x, y, z, n);
  }, rimFl);
  const neck = capF(add(J.NB, [0, -0.1, -0.04]), add(J.N, [0, -0.06, -0.08]), 0.13, 0.11);
  const openW = (y: number) => lerp(0.08, 0.2, sstep(2.15, 2.85, y));
  const coatRegion = (x: number, y: number, z: number) => {
    if (z > J.C[2] - 0.04 && Math.abs(x) < openW(y)) return false;
    if (y > J.NB[1] - 0.12 && neck(x, y, z) < 0.07) return false;
    return y < J.S[1] + 0.14;
  };
  const tb: Box = [[-1.1, 1.95, -0.8], [1.1, 3.4, 0.8]];
  rast(tor, tb, shellF(TF, 0.05, 0.03), (x, y, z, n) => {
    const c = coat(n, -0.04);
    if (z < 0 && Math.abs(y - (J.S[1] - 0.2)) < 0.011) return shd(Lk.coat, c); // the back yoke seam
    if (z < 0 && Math.abs(y - (J.S[1] - 0.225)) < 0.011) return stitch(x, MS_VSD) ? lit(Lk.coat, c) : c;
    return hide(Lk.coat, c, x, y, z, n);
  }, rimFl, coatRegion);
  // lapels standing proud along the opening: they catch the light, a stitched line inside the worn edge
  rast(tor, tb, shellF(TF, 0.075, -0.02), (x, y, z, n) => {
    const e = Math.abs(x) - openW(y);
    if (e < 0.016) return Lk.coat.hi;
    const c = coat(n, 0.3);
    return Math.abs(e - 0.04) < 0.011 ? (stitch(y, MS_VSD) ? Lk.coat.hi : c) : hide(Lk.coat, c, x, y, z, n);
  }, rimFl, (x, y, z) => z > J.C[2] && Math.abs(x) > openW(y) && Math.abs(x) < openW(y) + 0.085 && y > 2.15 && y < J.S[1] && neck(x, y, z) > 0.07);
  // the capelet: a short shoulder cape flaring over the arms, its hem cut in clean tongues
  const capBase = Un(0.06, [TF, ellF(add(J.S, [0.03, 0.02, 0]), [0.16, 0.15, 0.17]), ellF(add(fx(J.S, -1), [-0.03, 0.02, 0]), [0.16, 0.15, 0.17])]);
  const yS = J.S[1] + 0.01;
  const capD: F = (x, y, z) => (y >= yS ? capBase(x, y, z) - 0.05 : capBase(x, yS, z) - 0.05 - 0.32 * (yS - y));
  const capHem = (a: number) => J.S[1] - 0.44 + 0.07 * tri((a * 4.5) / Math.PI + 0.25);
  rast(tor, [[-1.4, J.S[1] - 0.6, -0.9], [1.4, J.S[1] + 0.3, 0.9]], (x, y, z) => {
    const d = capD(x, y, z);
    return Math.max(d, -d - 0.036);
  }, (x, y, z, n) => {
    if (y < J.S[1] - 0.3 && n[1] < -0.2) return Lk.coat.dk;
    const c = coat(n, n[1] > 0.6 ? 0.2 : -0.04);
    const hy = y - capHem(Math.atan2(x, z));
    if (hy < 0.02) return lit(Lk.coat, c); // the worn hem
    if (hy > 0.035 && hy < 0.056) return stitch(Math.atan2(x, z) * 0.8, MS_VSD) ? lit(Lk.coat, c) : c;
    return hide(Lk.coat, c, x, y, z, n);
  }, rimFl, (x, y, z) => {
    const a = Math.atan2(x, z);
    if (y < capHem(a) || y > J.S[1] + 0.16) return false;
    if (z > J.C[2] - 0.05 && Math.abs(x) < openW(y) + 0.03) return false;
    return neck(x, y, z) > 0.08;
  });
  // a tall standing collar behind the head
  const c0 = add(J.NB, [0, -0.06, -0.06]), c1 = add(c0, [0, 0.36, 0.03]);
  const cAx = sub(c1, c0), cL2 = dot(cAx, cAx);
  const colT = (x: number, y: number, z: number) => {
    const p = sub([x, y, z], c0);
    const t = dot(p, cAx) / cL2;
    return { t, r: Math.hypot(...sub(p, mul(cAx, clamp(t, 0, 1)))), a: Math.abs(Math.atan2(p[0], p[2])) };
  };
  const colR = (t: number) => 0.2 + 0.1 * t;
  rast(tor, [add(c0, [-0.6, -0.1, -0.6]), add(c1, [0.6, 0.2, 0.6])], (x, y, z) => {
    const { t, r } = colT(x, y, z);
    return Math.abs(r - colR(clamp(t, 0, 1))) - 0.022;
  }, (x, y, z, n) => (colT(x, y, z).r < colR(clamp(colT(x, y, z).t, 0, 1)) ? Lk.coat.dk : hide(Lk.coat, coat(n, 0.05), x, y, z, n)), rimFl, (x, y, z) => {
    const { t, a } = colT(x, y, z);
    return t >= 0 && a > 0.95 && t < 0.5 + 0.5 * sstep(1.2, 2.6, a);
  });
  // ---------------------------------------------------------------- arms: sleeves with soft folds and turned cuffs, black gloves
  const arm = rb.pm('arm_l', 'torso', J.S), fore = rb.pm('fore_l', 'arm_l', J.E);
  const armBox: Box = [add(J.S, [-0.4, -0.9, -0.45]), add(J.S, [0.45, 0.35, 0.45])];
  const foreBox: Box = [add(J.E, [-0.35, -0.9, -0.4]), add(J.E, [0.35, 0.25, 0.6])];
  const aAx = sub(J.E, J.S), aL2 = dot(aAx, aAx);
  rast(arm, armBox, (x, y, z) => {
    const t = dot(sub([x, y, z], J.S), aAx) / aL2;
    return AF(x, y, z) - 0.04 - 0.014 * Math.max(0, Math.sin(t * Math.PI * 4));
  }, (x, y, z, n) => hide(Lk.coat, coat(n, -0.04), x, y, z, n), rimFl);
  const fAx = sub(J.Wr, J.E), fL2 = dot(fAx, fAx);
  const sl = (x: number, y: number, z: number) => dot(sub([x, y, z], J.E), fAx) / fL2;
  rast(fore, foreBox, (x, y, z) => {
    const t = sl(x, y, z);
    return FF(x, y, z) - (t > 0.62 ? 0.07 : 0.04 + 0.012 * Math.max(0, Math.sin(t * Math.PI * 4)));
  }, (x, y, z, n) => {
    const t = sl(x, y, z);
    if (t > 0.62) return t > 0.77 ? Lk.coat.hi : Math.abs(t - 0.68) < 0.02 && stitch(Math.atan2(z - J.Wr[2], x - J.Wr[0]) * 0.14, MS_VSD) ? Lk.coat.hi : coat(n, 0.25); // the turned cuff
    return hide(Lk.coat, coat(n, -0.04), x, y, z, n);
  }, rimFl, (x, y, z) => sl(x, y, z) < 0.8);
  const GUN_F: V = [0.02, -1, 0.12], GUN_U: V = [0, 0.12, 1];
  const Fd = nrm(GUN_F), Ud = nrm(sub(GUN_U, mul(Fd, dot(GUN_U, Fd))));
  const gripA = nrm(add(mul(Ud, -0.94), mul(Fd, -0.34)));
  const fist = fistF(J.Hd, gripA, [1, 0, 0.05], J.Wr, 0.84);
  rast(fore, foreBox, fist.f, (x, y, z, n) => hide(INK, body(n, 0.05), x, y, z, n), rimFl);
  rast(fore, foreBox, fist.tip, (x, y, z, n) => hide(INK, body(n, 0.05), x, y, z, n), rimFl);
  const gun = rb.pm('gun_l', 'fore_l', J.Hd);
  const muzzle = revolverInto(gun, J.Hd, GUN_F, GUN_U, { body: Lk.gun, trim: Lk.T === 3 ? GOLDS : Lk.fit, grip: Lk.grip, L: 0.52, k: 0.86 });
  // ---------------------------------------------------------------- the duster's skirt (two panels that swing with the legs)
  const cl = rb.pm('coat_l', 'pelvis', [0.3, 2.06, 0]);
  const sk: SkirtO = {
    y0: 2.08, yh: 0.42, rx: [0.34, 1.02], rz: [0.27, 0.74], cz: -0.02, e: 0.82, open: [0.3, 0.42],
    rags: T === 1 ? [1.9, 2.75] : [1.5, 1.95, 2.45, 2.85], ragL: T === 1 ? 0.12 : 0.2, hemAmp: 0.05, hemN: 4.2,
    holes: T >= 2 ? [[2.2, 0.85, 0.07, 0.08]] : [], th: 0.028, fold: [0.07, 0.03],
  };
  skirtPanel(cl, 1, sk, (n, ph, lining, dust, edge, [x, y, z], a, hy) => {
    if (lining) return Lk.coat.dk;
    if (edge) return tone(Lk.coat, n, 0.45); // the bound front edge catches the light
    if (dust > 0.5) return Lk.coat.hi; // dust caked along the hem
    const c = ph > 0.42 ? Lk.coat.lt : ph < -0.36 ? Lk.coat.sh : tone(Lk.coat, n, -0.08);
    if (hy > 0.2 && hy < 0.222) return stitch(a * 0.7, MS_VSD) ? lit(Lk.coat, c) : c; // a stitched line above the dusty hem
    const sa = frac((a + 0.3) / 0.85);
    if (sa < 0.02) return shd(Lk.coat, c); // the panel seams
    if (sa > 0.03 && sa < 0.05) return stitch(y, MS_VSD) ? lit(Lk.coat, c) : c;
    return hide(Lk.coat, c, x, y, z, n);
  }, rimFl);
  // ---------------------------------------------------------------- legs: trousers, tall boots, spurs
  const thigh = rb.pm('thigh_l', 'pelvis', J.H), shin = rb.pm('shin_l', 'thigh_l', J.K);
  const THF = msThigh(J), SHF = msShin(J), FT = msFoot(J);
  rast(thigh, [add(J.H, [-0.4, -1.05, -0.4]), add(J.H, [0.4, 0.3, 0.45])], THF, (x, y, z, n) => twill(INK, body(n, -0.06), x, y, z, n), rimFl);
  const bootTop = lerp(J.K[1], J.A[1], 0.12);
  rast(shin, [add(J.K, [-0.35, -1.1, -0.45]), add(J.K, [0.4, 0.25, 0.75])], SHF, (x, y, z, n) => twill(INK, body(n, -0.08), x, y, z, n), rimFl, (_x, y) => y > bootTop - 0.05);
  const shaft = capF(add(J.A, [0, 0.02, -0.02]), [lerp(J.K[0], J.A[0], 0.12), bootTop, lerp(J.K[2], J.A[2], 0.12)], 0.115, 0.15);
  const heel: F = (x, y, z) => Math.max(Math.abs(x - J.A[0]) - 0.06, Math.abs(y - 0.05) - 0.05, Math.abs(z - (J.A[2] - 0.075)) - 0.05);
  const bootF = Un(0.045, [shaft, FT]);
  rast(shin, [[J.A[0] - 0.3, -0.01, J.A[2] - 0.35], [J.A[0] + 0.3, bootTop + 0.06, J.A[2] + 0.7]], (x, y, z) => Math.min(bootF(x, y, z), heel(x, y, z)), (x, y, z, n) => {
    if (y < 0.025) return INK.dk;
    if (z - J.A[2] > 0.37) return frac((x + z) / 0.05) < 0.2 ? Lk.fit.sh : tone(Lk.fit, n, 0.25); // the engraved toe cap
    if (y > bootTop - 0.05) return y > bootTop - 0.03 ? INK.hi : body(n, 0.25); // the worn top edge
    const c = body(n, 0.02);
    if (y < 0.058) return stitch(z + x, MS_VSD) ? lit(INK, c) : c; // the stitched welt
    return hide(INK, c, x, y, z, n);
  }, (c) => (inR(Lk.fit, c) ? METAL : 0), (x, y) => y < bootTop - 0.06 * sstep(0.04, 0.12, Math.abs(x - lerp(J.K[0], J.A[0], 0.12))));
  // the spur: a strap round the instep, a shank and a big star rowel
  const sp: V = [J.A[0], 0.13, J.A[2] - 0.22];
  rast(shin, boxAround(sp, 0.25), capF(add(sp, [0, 0, 0.09]), sp, 0.017, 0.014), metal(Lk.fit), METAL);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rast(shin, boxAround(sp, 0.16), capF(sp, add(sp, [0, Math.sin(a) * 0.11, Math.cos(a) * 0.11]), 0.019, 0.005), (_x, _y, _z, n) => tone(Lk.fit, n, 0.3), METAL);
  }
  rast(shin, boxAround(sp, 0.08), ellF(sp, [0.03, 0.032, 0.032]), (_x, _y, _z, n) => tone(Lk.fit, n, 0.35), METAL);
  const strap: F = (x, y, z) => Math.max(Math.abs(Math.hypot((x - J.A[0]) / 0.125, (z - J.A[2] + 0.03) / 0.15) - 1) * 0.125 - 0.012, Math.abs(y - 0.125) - 0.02);
  rast(shin, boxAround([J.A[0], 0.13, J.A[2]], 0.25), strap, (_x, _y, _z, n) => tone(Lk.fit, n, 0.15), METAL, (_x, _y, z) => z < J.A[2] + 0.06);
  // ---------------------------------------------------------------- the gun belt over the coat: brass rounds, buckle, holsters
  const bY = 2.0;
  const beltF: F = (x, y, z) => Math.max(Math.abs(Math.hypot(x / 0.415, (z + 0.005) / 0.335) - 1) * 0.335 - 0.022, Math.abs(y - bY) - 0.048);
  rast(pel, [[-0.6, 1.9, -0.5], [0.6, 2.1, 0.5]], beltF, (x, y, z, n) => {
    const c = tone(LEA, n, 0.1);
    if (Math.abs(Math.abs(y - bY) - 0.034) < 0.008) return stitch(Math.atan2(x, z) * 0.42, MS_VSD) ? lit(LEA, c) : c; // stitched edges
    return hide(LEA, c, x, y, z, n);
  });
  for (let i = 0; i < 30; i++) {
    const a = ((i + 0.5) / 30) * Math.PI * 2 - Math.PI;
    if (Math.abs(a) < 0.45 || Math.abs(a) > 2.2) continue;
    const p: V = [Math.sin(a) * 0.44, bY, -0.005 + Math.cos(a) * 0.36];
    rast(pel, boxAround(p, 0.08), capF(add(p, [0, -0.028, 0]), add(p, [0, 0.03, 0]), 0.015, 0.013), (_x, y, _z, n) => (y > bY + 0.022 ? tone(BRASS, n, -0.1) : tone(BRASS, n, 0.15)), METAL);
  }
  const bk: V = [0, bY, frontZ(beltF, 0, bY) + 0.012];
  rast(pel, boxAround(bk, 0.12), (x, y, z) => Math.max(Math.abs(x) - 0.07, Math.abs(y - bY) - 0.055, Math.abs(z - bk[2]) - 0.018), (x, y, _z, n) => {
    // the buckle: an engraved border, a rope line, a lit centre boss
    const e = Math.max(Math.abs(x) - 0.07, Math.abs(y - bY) - 0.055);
    if (e > -0.012) return Lk.fit.hi;
    if (e > -0.024) return frac((x + y) / 0.03) < 0.4 ? Lk.fit.sh : Lk.fit.lt;
    return Math.hypot(x, y - bY) < 0.02 ? Lk.fit.hi : tone(Lk.fit, n, 0.1);
  }, METAL);
  for (const s of [1, -1]) {
    const top: V = [s * 0.43, 1.98, -0.1], bot: V = [s * 0.5, 1.5, -0.06];
    const hol = loft([top, L3(top, bot, 0.5), bot], (t) => lerp(0.07, 0.045, t), (t) => lerp(0.055, 0.035, t), { n: 2.4, ref: [0, 0, 1] });
    rast(pel, [add(bot, [-0.2, -0.1, -0.2]), add(top, [0.2, 0.12, 0.2])], hol.f, (x, y, z, n) => {
      const [t, u, v] = hol.at(x, y, z);
      if (t < 0.08) return tone(LEA, n, 0.3);
      const c = tone(LEA, n, -0.05);
      // a tooled border and a stitched edge down the holster
      if (Math.abs(Math.abs(u) - lerp(0.07, 0.045, t) * 0.78) < 0.008 && v > 0) return stitch(t * 0.5, MS_VSD) ? lit(LEA, c) : c;
      if (Math.abs(u) < 0.012 && v > 0 && t > 0.2) return frac(t * 9) < 0.3 ? shd(LEA, c) : lit(LEA, c);
      return hide(LEA, c, x, y, z, n);
    });
  }
  // the bear trap on a chain at his right hip: open toothed jaws, two springs, a pan
  {
    const tc: V = [-0.7, 1.4, -0.1];
    const tw = nrm([-1, 0.05, 0.75]), tu = nrm(cross([0, 1, 0], tw)), tv = cross(tw, tu);
    const TL = (x: number, y: number, z: number): V => {
      const d = sub([x, y, z], tc);
      return [dot(d, tu), dot(d, tv), dot(d, tw)];
    };
    const TW = (q: V): V => add(tc, add(mul(tu, q[0]), add(mul(tv, q[1]), mul(tw, q[2]))));
    const trap: F = (x, y, z) => {
      const q = TL(x, y, z);
      const r = Math.hypot(q[0], q[1]);
      const jaw = Math.hypot(r - 0.2, q[2]) - 0.026;
      const ang = Math.atan2(q[0], q[1]);
      const toothR = 0.2 - 0.065 * Math.max(0, 1 - Math.abs(2 * frac((ang * 8) / Math.PI) - 1) * 1.5);
      const teeth = Math.max(r - 0.2, toothR - r, Math.abs(q[2]) - 0.014);
      const bar = Math.max(Math.abs(q[0]) - 0.22, Math.abs(q[1]) - 0.02, Math.abs(q[2] + 0.024) - 0.016);
      const pan = Math.max(Math.hypot(q[0], q[1]) - 0.07, Math.abs(q[2] + 0.012) - 0.012);
      const springs = Math.min(...[1, -1].map((s) => Math.max(Math.abs(Math.hypot((q[0] - s * 0.36) / 0.15, q[1] / 0.05) - 1) * 0.05 - 0.014, Math.abs(q[2] + 0.024) - 0.018, s * 0.23 - s * q[0])));
      return Math.min(jaw, teeth, bar, pan, springs);
    };
    rast(pel, boxAround(tc, 0.62), trap, (x, y, z, n) => {
      const q = TL(x, y, z);
      const r = Math.hypot(q[0], q[1]);
      if (r < 0.195 && r > 0.08) return n[2] > 0.3 ? STL.hi : STL.lt; // the teeth catch the light
      return tone(STL, n, 0.25);
    }, METAL);
    // the chain up to the belt
    const top = TW([0, 0.22, -0.02]), anchor: V = [-0.41, bY - 0.04, -0.1];
    for (let i = 0; i < 4; i++) {
      const p = L3(top, anchor, (i + 0.5) / 4);
      const lw = nrm(sub(anchor, top));
      const lsd = i % 2 ? tw : tu;
      const lnk: F = (x, y, z) => {
        const d = sub([x, y, z], p);
        const a = dot(d, lw), b = dot(d, lsd), c = dot(d, cross(lw, lsd));
        return Math.hypot(Math.hypot(a / 1.5, b) - 0.03, c) - 0.011;
      };
      rast(pel, boxAround(p, 0.12), lnk, (_x, _y, _z, n) => tone(STL, n, -0.05), METAL);
    }
  }
  // ---------------------------------------------------------------- THE STAR: big, polished, never tarnished
  const starY = 2.74, starX = 0.22;
  const starC: V = [starX, starY, frontZ(TF, starX, starY, 0.05) + 0.004];
  const sn = nrm([0.32, 0.12, 1]);
  starInto(tor, starC, sn, 0.165, Lk.star, T === 3 ? 0xff3a1a : undefined);
  if (T >= 2) {
    // a bandolier from the right shoulder to the left hip, brass rounds in its loops
    const b0: V = [-0.4, 2.98, 0], b1: V = [0.34, 2.06, 0];
    const bd = nrm(sub(b1, b0)), bp: V = [-bd[1], bd[0], 0];
    const bandD = (x: number, y: number) => Math.abs((x - b0[0]) * bp[0] + (y - b0[1]) * bp[1]);
    rast(tor, tb, shellF(TF, 0.085, -0.02), (x, y, z, n) => {
      const c = tone(LEA, n, 0.1);
      if (Math.abs(bandD(x, y) - 0.042) < 0.008) return stitch(x * bp[1] - y * bp[0], MS_VSD) ? lit(LEA, c) : c;
      return hide(LEA, c, x, y, z, n);
    }, 0, (x, y, z) => bandD(x, y) < 0.055 && y < 3.0 && y > 2.05 && (z > -0.05 || y > 2.9) && Math.abs(x - starX) + Math.abs(y - starY) > 0.25);
    for (let k = 2; k < 18; k++) {
      const c = add(b0, mul(bd, k * 0.062));
      if (Math.hypot(c[0] - starX, c[1] - starY) < 0.24) continue;
      const cz = frontZ(TF, c[0], c[1], 0.085) + 0.012;
      rast(tor, boxAround([c[0], c[1], cz], 0.1), capF([c[0] - bp[0] * 0.035, c[1] - bp[1] * 0.035, cz], [c[0] + bp[0] * 0.035, c[1] + bp[1] * 0.035, cz], 0.017, 0.015), (_x, _y, _z, n) => tone(BRASS, n, 0.1), METAL);
    }
  }
  // ---------------------------------------------------------------- the head: featureless shadow, two burning points under the brim
  const N = J.N, loc = toLocal(N, [J.pitch, 0, 0]), wld = toWorld(N, [J.pitch, 0, 0]);
  const L = (f: F): F => (x, y, z) => {
    const q = loc(x, y, z);
    return f(q[0], q[1], q[2]);
  };
  const hsk: F[] = [ellF([0, 0.27, -0.015], [0.155, 0.19, 0.18]), ellF([0, 0.17, 0.065], [0.12, 0.14, 0.12]), capF([0, 0.225, 0.165], [0, 0.155, 0.2], 0.016, 0.024)];
  for (const s of [1, -1]) hsk.push(capF([s * 0.1, 0.245, 0.11], [s * 0.02, 0.24, 0.155], 0.032, 0.03), capF([s * 0.085, 0.16, 0.12], [s * 0.125, 0.17, 0.02], 0.032, 0.036), ellF([s * 0.155, 0.2, -0.01], [0.024, 0.045, 0.034]));
  const head0 = Un(0.03, hsk);
  const recess = [1, -1].map((s) => ellF([s * 0.052, 0.198, 0.172], [0.036, 0.025, 0.03]));
  const headL: F = (x, y, z) => smax(smax(head0(x, y, z), -recess[0](x, y, z), 0.01), -recess[1](x, y, z), 0.01);
  const hd = rb.pm('head', 'torso', N);
  const hbox: Box = [add(N, [-0.3, -0.2, -0.3]), add(N, [0.3, 0.5, 0.4])];
  rast(hd, hbox, L(headL), (x, y, z, n) => {
    const q = loc(x, y, z);
    if (Math.min(recess[0](q[0], q[1], q[2]), recess[1](q[0], q[1], q[2])) < 0.012) return INK.dk;
    return body(n, -0.05);
  }, rimFl);
  const Jp = wld([0, 0.12, 0.0]);
  const jaw = rb.pm('jaw', 'head', Jp);
  const jw: F[] = [ellF([0, 0.01, 0.13], [0.055, 0.045, 0.042])];
  for (const s of [1, -1]) jw.push(capF([s * 0.115, 0.13, -0.01], [s * 0.1, 0.03, 0.05], 0.035, 0.035), capF([s * 0.1, 0.03, 0.05], [s * 0.03, 0.0, 0.13], 0.035, 0.032));
  rast(jaw, hbox, L(Un(0.03, jw)), (_x, _y, _z, n) => body(n, -0.05), rimFl);
  const e: V = [0.052, 0.198, 0.158];
  const eyeC = wld(e);
  const eye = rb.pm('eye_l', 'head', eyeC);
  rast(eye, boxAround(eyeC, 0.06), L(ellF(e, [0.022, 0.02, 0.02])), (x, y, z) => {
    const q = sub(loc(x, y, z), e);
    const r = Math.hypot(q[0] / 0.022, q[1] / 0.02);
    return q[2] < -0.006 ? Lk.eye.base : r < 0.5 ? Lk.eye.core : Lk.eye.hi;
  }, GLOW);
  // ---------------------------------------------------------------- the hat: a clean cattleman crease, a wide brim curled at the sides
  const hat = rb.pm('hat', 'head', wld([0, 0.33, 0]));
  const brimY = (x: number, z: number) => {
    const ax = Math.abs(x) / 0.56, zr = (z - 0.01) / 0.5;
    return 0.335 + 0.12 * Math.pow(sstep(0.36, 1.0, ax), 1.5) - 0.028 * Math.max(0, zr) ** 2 * (1 - ax) - 0.012 * Math.max(0, -zr) ** 2;
  };
  const brim: F = (x, y, z) => {
    const rr = Math.hypot(x / 0.56, (z - 0.01) / 0.5);
    return Math.max(Math.abs(y - brimY(x, z)) - (0.013 + 0.009 * sstep(0.88, 1, rr)), (rr - 1) * 0.5);
  };
  const crown0: F = (x, y, z) => {
    const t = clamp((y - 0.33) / 0.29, 0, 1);
    const rx = 0.182 - 0.032 * t, rz = 0.21 - 0.026 * t;
    const q = Math.pow(Math.pow(Math.abs(x) / rx, 2.3) + Math.pow(Math.abs(z) / rz, 2.3), 1 / 2.3);
    const topY = 0.625 - 0.07 * (x / 0.17) ** 2 - 0.055 * Math.exp(-((x / 0.05) ** 2)) * sstep(-0.2, -0.04, z) - 0.025 * sstep(0, 0.2, z);
    return Math.max(smax((q - 1) * Math.min(rx, rz), y - topY, 0.035), 0.31 - y);
  };
  const dents = [1, -1].map((s) => ellF([s * 0.135, 0.5, 0.13], [0.055, 0.09, 0.065]));
  const crown: F = (x, y, z) => smax(smax(crown0(x, y, z), -dents[0](x, y, z), 0.03), -dents[1](x, y, z), 0.03);
  const band = (q: V) => q[1] > 0.343 && q[1] < 0.398;
  rast(hat, [add(N, [-0.7, 0.15, -0.65]), add(N, [0.7, 0.75, 0.65])], L((x, y, z) => Math.min(smin(brim(x, y, z), crown(x, y, z), 0.025), band([x, y, z]) ? crown(x, y, z) - 0.01 : 9)), (x, y, z, n) => {
    const q = loc(x, y, z);
    if (band(q) && crown(q[0], q[1], q[2]) > -0.012) return frac(Math.atan2(q[0], q[2]) * 9) < 0.18 ? shd(LEA, tone(LEA, n, 0.15)) : tone(LEA, n, 0.15); // a braided band
    const rr = Math.hypot(q[0] / 0.56, (q[2] - 0.01) / 0.5);
    if (rr > 0.955 && n[1] > -0.2) return Lk.rim; // the rolled brim edge
    const c = body(n, q[1] > 0.4 ? 0.05 : 0.15);
    if (Math.abs(rr - 0.9) < 0.022 && n[1] > 0) return stitch(Math.atan2(q[0], q[2]) * 0.5, MS_VSD) ? lit(INK, c) : c; // a stitched line round the brim
    if (rr > 0.94 && n[1] > 0) return lit(INK, c); // the worn edge
    return hide(INK, c, x, y, z, n);
  }, rimFl);
  for (let i = 0; i < 7; i++) {
    const a = ((i - 3) / 3) * 1.35;
    const p = wld([Math.sin(a) * 0.19, 0.37, Math.cos(a) * 0.218]);
    rast(hat, boxAround(p, 0.06), ellF(p, [0.019, 0.019, 0.019]), (_x, _y, _z, n) => tone(Lk.fit, n, 0.2), METAL);
  }
  const shade = (c: number) => inR(INK, c) || inR(Lk.coat, c);
  for (const [name, sides] of [['pelvis', [1, -1]], ['torso', [1, -1]], ['head', [1, -1]], ['hat', [1, -1]], ['arm_l', [1]], ['fore_l', [1]], ['coat_l', [1]], ['thigh_l', [1]], ['shin_l', [1]]] as [string, number[]][]) rimPass(rb.sc(name), Lk.rim, sides, shade, name === 'coat_l' ? 0 : 1);
  const hatTopDesign = measureHeight(rb, MS_VSD);
  // tier 3: Set's horns through the crown, sweeping out and up, ridged, bone at the tips
  if (T === 3) {
    for (const s of [1, -1]) {
      const pts: V[] = [[s * 0.14, 0.5, -0.02], [s * 0.3, 0.58, 0.0], [s * 0.44, 0.72, 0.05], [s * 0.5, 0.88, 0.12], [s * 0.45, 0.98, 0.2]];
      const hl = loft(pts, (t) => lerp(0.07, 0.012, Math.pow(t, 0.9)), (t) => lerp(0.07, 0.012, Math.pow(t, 0.9)), { n: 2 });
      rast(hat, [add(N, [s > 0 ? 0 : -0.7, 0.3, -0.3]), add(N, [s > 0 ? 0.7 : 0, 1.15, 0.45])], L(hl.f), (x, y, z, n) => {
        const q = loc(x, y, z);
        const [t] = hl.at(q[0], q[1], q[2]);
        if (t > 0.72) return tone(IVR, n, t > 0.88 ? 0.1 : -0.25);
        return frac(t / 0.075) < 0.25 ? HORN.dk : tone(HORN, n, 0.1);
      });
    }
  }
  // ---------------------------------------------------------------- symmetry, sockets, meta
  rb.mirrorLR();
  const S = MS_HEIGHT / hatTopDesign;
  rb.sockM('hand_l', 'fore_l', J.Hd);
  rb.sockM('hand_r', 'fore_r', fx(J.Hd, -1));
  rb.sockM('gun_l_muzzle', 'gun_l', muzzle);
  rb.sockM('gun_r_muzzle', 'gun_r', fx(muzzle, -1));
  rb.sockM('head_top', 'hat', wld([0, 0.6, 0]));
  rb.sockM('hat_top', 'hat', wld([0, 0.6, 0]));
  rb.sockM('back', 'torso', [0, J.C[1], J.C[2] - 0.32]);
  rb.sockM('shoulder_l', 'torso', add(J.S, [0, 0.16, 0]));
  rb.sockM('shoulder_r', 'torso', add(fx(J.S, -1), [0, 0.16, 0]));
  rb.sockM('hip_r', 'pelvis', [-0.45, bY, 0.02]);
  rb.sockM('chest', 'torso', starC);
  rb.sockM('eye_l', 'head', eyeC);
  rb.sockM('eye_r', 'head', fx(eyeC, -1));
  rb.sockM('mouth', 'jaw', wld([0, 0.07, 0.16]));
  rb.sockM('bandana_anchor', 'torso', [0, J.NB[1] - 0.06, J.NB[2] - 0.18]);
  rb.sockM('coat_anchor_l', 'pelvis', [0.6, 1.2, -0.05]);
  rb.sockM('coat_anchor_r', 'pelvis', [-0.6, 1.2, -0.05]);
  rb.sockM('coat_anchor_back', 'pelvis', [0, 1.2, -0.5]);
  rb.sockM('coat_anchor_front', 'pelvis', [0, 1.4, 0.35]);
  rb.sockM('cape_anchor', 'torso', [0, J.S[1] + 0.02, J.C[2] - 0.34]);
  rb.sockM('lasso', 'pelvis', [0.46, 1.8, -0.05]);
  const spec = rb.build({});
  spec.voxelSize = MS_VSD * S;
  const m = (v: number) => v * S;
  const mv = (v: V): V => [v[0] * S, v[1] * S, v[2] * S];
  const rel = (p: V, o: V): V => mv(sub(p, o));
  spec.meta = {
    kind: 'dust_marshal',
    tier: T,
    boss: true,
    shadow: true,
    height: m(measureHeight(rb, MS_VSD)),
    hatTop: MS_HEIGHT,
    skullTop: m(wld([0, 0.46, 0])[1]),
    radius: m(0.55),
    headY: m(eyeC[1]),
    hipY: m(J.H[1]),
    kneeY: m(J.K[1]),
    shoulderY: m(J.S[1]),
    elbowY: m(J.E[1]),
    handY: m(J.Hd[1]),
    upperArmLen: m(J.S[1] - J.E[1]),
    foreArmLen: m(J.E[1] - J.Hd[1]),
    legLen: m(J.H[1]),
    facePivots: { eye_l: mv(eyeC), eye_r: mv(fx(eyeC, -1)), brow_l: mv(wld([0.05, 0.24, 0.15])), brow_r: mv(wld([-0.05, 0.24, 0.15])), jaw: mv(Jp) },
    eyes: 'voxel',
    eyeColor: Lk.eye.base,
    expressions: defaultExpressions(EXPR),
    defaultExpression: 'smug',
    // hit spheres (node-local offsets in metres) for bosses/Minibosses.ts
    hit: [
      { node: 'head', r: m(0.36), part: 'head', weak: 1.8, offset: rel(wld([0, 0.27, 0.04]), N) },
      { node: 'torso', r: m(0.55), part: 'torso', offset: rel(J.C, J.W) },
      { node: 'pelvis', r: m(0.5), part: 'legs', offset: rel([0, 1.85, 0], J.P) },
      { node: 'pelvis', r: m(0.55), part: 'legs', offset: rel([0, 1.0, 0.0], J.P) },
    ],
  };
  return spec;
}

export function dustMarshalHD(tier: number): RigSpec {
  const T = Math.max(1, Math.min(3, tier | 0));
  return once('marshal' + T, () => buildMarshal(T));
}

