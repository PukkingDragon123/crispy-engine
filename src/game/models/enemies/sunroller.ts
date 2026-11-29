// THE SUNROLLER and its sun ball (the art rules in models/CONTRACT.md, the SDF method of
// enemies/sethos.ts).
//
// The Sunroller (1/34 m, 4.6 m long, about 3.9 m to the horn tines): a massive dung beetle, bigger
// than the ball it rolls. Three big shapes: the glossy bronze-black dome (elytra with real striae
// grooves and a clear specular band along each crest, the pronotum raised in front into two blunt
// horns), the head (a broad shovel clypeus with a toothed bronze-gold rim, burning amber eyes and a
// tall fork-tipped horn that carries a hunter's speared hat as a trophy), and the raking fore-tibiae
// with golden setae fringes. The forebody is reared a little, ready to shove the ball.
// Rig: body (root) > head (> jaw, eye_l/_r, antenna_l/_r, hat), wing_l/_r (the elytra),
// leg_l1..3 / leg_r1..3 (coxa and femur, pivot at the coxa) > tib_l1..3 / tib_r1..3 (tibia and
// tarsus, pivot at the knee). meta.hit lists the hit spheres, meta.reach how far its jaws reach.
//
// The sun ball (1/30 m, 2.72 m across): a packed earth sphere wound in bands of umber, ochre and
// clay, each band a step proud of the next with a groove between them; two of the seams have split
// open on the molten sun inside. Embedded in it: a long bone, a rib, a cattle horn, gold coins and
// a gold sun medallion at the pole.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { RBm, VF } from './real/sculpt';
import { Box, F, GLOW, L3, METAL, Ramp, Un, V, add, boxAround, capF, carve, clamp, cross, dot, ellF, frac, lerp, loft, mul, nrm, rast, smax, smin, sstep, sub, toLocal, toWorld, tone } from './sdf';
import { bossExpressions } from './tk';

const SHELL: Ramp = { hi: 0xd8c8a6, lt: 0x705a42, base: 0x2a2019, sh: 0x1a1410, dk: 0x0c0907 };
const RIM: Ramp = { hi: 0xf4cc7c, lt: 0xd8a252, base: 0xb07a3c, sh: 0x7e5428, dk: 0x4a3016 };
const LEG: Ramp = { hi: 0x8a664c, lt: 0x5e4130, base: 0x3a291f, sh: 0x251a14, dk: 0x120c0a };
const SETAE: Ramp = { hi: 0xf0c27a, lt: 0xd8a058, base: 0xb47a3a, sh: 0x8a5a28, dk: 0x5a3816 };
const FELT: Ramp = { hi: 0xa07a52, lt: 0x80603e, base: 0x664a30, sh: 0x4a3422, dk: 0x2a1c12 };
const AMB = { core: 0xfff4d4, hi: 0xffd070, base: 0xff9a2c, dk: 0xb24c10, pupil: 0x240a04 };
const GLD: Ramp = { hi: 0xffe39a, lt: 0xf2c55a, base: 0xd69c2e, sh: 0x9c661a, dk: 0x5c380c };
const IVORY: Ramp = { hi: 0xfbf2dc, lt: 0xf0e2c2, base: 0xdccaa2, sh: 0xb8a27a, dk: 0x7a6a4e };
const set = (...rs: Ramp[]) => new Set<number>(rs.flatMap((r) => [r.hi, r.lt, r.base, r.sh, r.dk]));
const GLOSS = set(SHELL, RIM, GLD);
const EYE = new Set<number>([AMB.core, AMB.hi, AMB.base, AMB.dk]);
const sfl = (c: number) => (EYE.has(c) ? GLOW : GLOSS.has(c) ? METAL : 0);

const bbox = (pts: V[], m: number): Box => {
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i] - m);
      hi[i] = Math.max(hi[i], p[i] + m);
    }
  return [lo, hi];
};
const along = (p: V, a: V, b: V) => clamp(dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a)), 0, 1);

// ====================================================================== the Sunroller
const VS = 1 / 34;
const B0: V = [0, 1.5, 0];
const TILT = -0.1; // the forebody reared a little
let memo: RigSpec | null = null;
export function sunrollerRig(): RigSpec {
  if (memo) return memo;
  memo = buildSunroller();
  return memo;
}

function buildSunroller(): RigSpec {
  const rb = new RBm('sunroller', VS);
  const bl = toLocal(B0, [TILT, 0, 0]), bw = toWorld(B0, [TILT, 0, 0]);
  const L = (f: F): F => (x, y, z) => {
    const q = bl(x, y, z);
    return f(q[0], q[1], q[2]);
  };
  // ---------------------------------------------------------------- body: the horned pronotum and the underbody
  const body = rb.pm('body', undefined, B0);
  const pronE = ellF([0, 0.32, 0.72], [1.3, 0.88, 0.88]);
  const notch = ellF([0, 0.02, 1.62], [0.7, 0.52, 0.62]);
  const pronHorns = [1, -1].map((s) => capF([s * 0.4, 0.96, 1.1], [s * 0.32, 1.16, 1.68], 0.22, 0.07));
  const pron: F = (x, y, z) => smax(smax(smin(pronE(x, y, z), Math.min(pronHorns[0](x, y, z), pronHorns[1](x, y, z)), 0.18), -0.34 - y, 0.04), -notch(x, y, z), 0.05);
  const under = Un(0.12, [ellF([0, -0.22, -0.4], [1.02, 0.42, 1.3]), ellF([0, -0.16, 0.5], [0.74, 0.4, 0.62])]);
  rast(body, [[-1.6, 0.2, -2.2], [1.6, 2.7, 2.6]], L((x, y, z) => Math.min(pron(x, y, z), under(x, y, z))), (x, y, z, n) => {
    const q = bl(x, y, z);
    const dp = pron(q[0], q[1], q[2]);
    if (dp < 0.03 && dp < under(q[0], q[1], q[2])) {
      // the margin and the front edge catch a lighter bronze; a fine median furrow on top
      if (notch(q[0], q[1], q[2]) < 0.06 && q[1] > -0.1) return tone(RIM, n, -0.05); // the front edge over the head
      if (Math.abs(q[0]) < 0.03 && q[1] > 0.6 && q[2] < 1.2) return SHELL.sh;
      if (Math.abs(q[0]) > 0.24 && Math.abs(q[0]) < 0.56 && n[1] > 0.4) return n[1] > 0.72 ? SHELL.hi : SHELL.lt; // specular band
      return tone(SHELL, n, -0.15);
    }
    // sternite seams across the underbody
    if (q[2] < 0 && frac((q[2] + 2) / 0.32) < 0.12) return LEG.dk;
    return tone(LEG, n, -0.05);
  }, sfl);
  // ---------------------------------------------------------------- elytra: striae grooves, a specular band on each crest
  const hinge = bw([0.04, 0.6, 0.1]);
  const wl = rb.pm('wing_l', 'body', hinge);
  const eE = ellF([0.0, 0.1, -0.72], [1.34, 1.06, 1.56]);
  const phi = (x: number, y: number) => Math.atan2(x, y + 0.25);
  const elyF: F = (x, y, z) => {
    let d = smax(smax(eE(x, y, z), 0.02 - x, 0.02), -0.38 - y, 0.03);
    const g = Math.abs(frac(phi(x, y) / 0.17) - 0.5) * 2;
    d += 0.022 * sstep(0.74, 0.98, g) * sstep(-0.2, 0.2, y);
    return d;
  };
  rast(wl, [[-0.1, 0.2, -2.4], [1.5, 2.6, 1.0]], L(elyF), (x, y, z, n) => {
    const q = bl(x, y, z);
    const p = phi(q[0], q[1]);
    if (q[0] < 0.07) return SHELL.sh; // the suture
    if (q[1] < -0.3) return SHELL.sh; // the epipleural rim
    const g = Math.abs(frac(p / 0.17) - 0.5) * 2;
    if (g > 0.8) return SHELL.dk;
    if (p > 0.22 && p < 0.58 && n[1] > 0.28) return n[1] > 0.66 ? SHELL.hi : SHELL.lt; // the specular band
    return tone(SHELL, n, -0.15);
  }, sfl);
  // ---------------------------------------------------------------- head: shovel clypeus, fork horn, amber eyes
  const hp = bw([0, 0.08, 1.42]);
  const head = rb.pm('head', 'body', hp);
  const capsule = ellF([0, 0.08, 1.62], [0.6, 0.34, 0.44]);
  // the shovel clypeus: domed, tipped down to the front, a raised toothed rim
  const CC: V = [0, -0.02, 1.9];
  const clyL = toLocal(CC, [0.55, 0, 0]);
  const clyE = ellF([0, 0, 0], [0.74, 0.15, 0.52]);
  const cly: F = (x, y, z) => {
    const q = clyL(x, y, z);
    return smax(clyE(q[0], q[1], q[2]), -0.34 - q[2], 0.06);
  };
  const clyW = toWorld(CC, [0.55, 0, 0]);
  const genae = [1, -1].map((s) => ellF([s * 0.72, 0.0, 1.66], [0.22, 0.16, 0.3]));
  const teethF: F[] = [];
  for (const a of [-1.2, -0.72, -0.24, 0.24, 0.72, 1.2]) {
    const big = Math.abs(a) < 0.5 ? 1.35 : 1;
    const b = clyW([Math.sin(a) * 0.68, -0.02, Math.cos(a) * 0.47]);
    const t = clyW([Math.sin(a) * (0.68 + 0.15 * big), -0.05, Math.cos(a) * (0.47 + 0.15 * big)]);
    teethF.push(capF(b, t, 0.085, 0.014));
  }
  const teeth = Un(0, teethF);
  // the horn: thick at the root, sweeping up and back like a rhinoceros beetle's, fork-tipped
  const hornPts: V[] = [[0, 0.2, 1.64], [0, 0.92, 1.9], [0, 1.6, 1.74], [0, 2.06, 1.32], [0, 2.22, 0.84]];
  const horn = loft(hornPts, (t) => lerp(0.24, 0.085, Math.pow(t, 0.75)), (t) => lerp(0.3, 0.09, Math.pow(t, 0.85)), { n: 2.2 });
  const tines = [1, -1].map((s) => capF(hornPts[4], add(hornPts[4], [s * 0.2, 0.2, -0.16]), 0.1, 0.025));
  const HL = Un(0.07, [capsule, cly, ...genae, horn.f]);
  const eyeC = (s: number): V => [s * 0.6, 0.2, 1.52];
  const sock = [1, -1].map((s) => ellF(eyeC(s), [0.17, 0.15, 0.16]));
  const headF: F = (x, y, z) => Math.min(HL(x, y, z), teeth(x, y, z), tines[0](x, y, z), tines[1](x, y, z));
  const hbox: Box = [add(hp, [-1.4, -0.6, -0.6]), add(hp, [1.4, 2.9, 1.9])];
  rast(head, hbox, L(headF), (x, y, z, n) => {
    const q = bl(x, y, z);
    if (teeth(q[0], q[1], q[2]) < 0.015) return tone(RIM, n, 0.15);
    if (tines[0](q[0], q[1], q[2]) < 0.015 || tines[1](q[0], q[1], q[2]) < 0.015) return tone(RIM, n, 0.1);
    const dh = horn.f(q[0], q[1], q[2]);
    if (dh < 0.02 && dh < cly(q[0], q[1], q[2])) {
      const [, u, v] = horn.at(q[0], q[1], q[2]);
      if (v > 0.03 && Math.abs(u) < 0.05) return RIM.sh; // a lighter keel up the front of the horn
      return tone(SHELL, n, 0.08);
    }
    const dc = cly(q[0], q[1], q[2]);
    if (dc < 0.02) {
      const cq = clyL(q[0], q[1], q[2]);
      const e = Math.hypot(cq[0] / 0.74, cq[2] / 0.52);
      if (e > 0.91 && n[1] > -0.3) return tone(RIM, n, 0.05); // a crisp, lighter clypeus edge
      if (n[1] < -0.3) return LEG.sh;
      return tone(SHELL, n, -0.1);
    }
    return tone(SHELL, n, 0.0);
  }, sfl);
  for (const f of sock) carve(head, hbox, L(f));
  const ec = eyeC(1);
  const eye = rb.pm('eye_l', 'head', bw(ec));
  const eyeF = ellF(add(ec, [-0.012, 0, 0]), [0.16, 0.14, 0.15]);
  rast(eye, boxAround(bw(ec), 0.25), L(eyeF), (x, y, z) => {
    const q = sub(bl(x, y, z), ec);
    if (q[0] < -0.03) return AMB.dk;
    if (q[1] > 0.04 && q[1] < 0.1 && q[2] > 0.03 && q[2] < 0.1) return AMB.core;
    if (Math.hypot(q[1], q[2]) < 0.05) return AMB.pupil;
    return Math.hypot(q[1] / 0.14, q[2] / 0.15) < 0.6 ? AMB.hi : AMB.base;
  }, (c) => (c === AMB.pupil ? VF.SOLID : GLOW));
  // ---------------------------------------------------------------- jaw: mandibles and palps under the clypeus
  const jp = bw([0, -0.2, 1.72]);
  const jaw = rb.pm('jaw', 'head', jp);
  const jawFs: F[] = [];
  for (const s of [1, -1]) {
    jawFs.push(capF([s * 0.26, -0.22, 1.72], [s * 0.28, -0.3, 1.96], 0.1, 0.07), capF([s * 0.28, -0.3, 1.96], [s * 0.1, -0.32, 2.1], 0.07, 0.02));
    jawFs.push(capF([s * 0.4, -0.22, 1.8], [s * 0.52, -0.36, 1.98], 0.045, 0.04), capF([s * 0.52, -0.36, 1.98], [s * 0.54, -0.42, 2.14], 0.04, 0.03));
  }
  const JF = Un(0.02, jawFs);
  rast(jaw, boxAround(jp, 0.8), L(JF), (x, y, z, n) => {
    const q = bl(x, y, z);
    return q[2] > 2.02 ? tone(RIM, n, 0.05) : tone(LEG, n, 0.05);
  }, sfl);
  // ---------------------------------------------------------------- antennae: lamellate bronze clubs
  const a0: V = [0.5, -0.12, 1.84], a1: V = [0.82, 0.0, 2.06], a2: V = [0.92, 0.06, 2.16];
  const ant = rb.pm('antenna_l', 'head', bw(a0));
  const lam: F[] = [capF(a0, a1, 0.035, 0.03)];
  for (let k = 0; k < 3; k++) lam.push(capF(add(a2, [0, (k - 1) * 0.055, 0]), add(a2, [0.1, (k - 1) * 0.08, 0.14]), 0.05, 0.035));
  const AF = Un(0.01, lam);
  rast(ant, boxAround(bw(a1), 0.45), L(AF), (x, y, z, n) => {
    const q = bl(x, y, z);
    return q[2] > a2[2] - 0.02 ? tone(RIM, n, 0.1) : tone(LEG, n);
  }, sfl);
  // ---------------------------------------------------------------- the trophy: a hunter's hat speared on the horn
  const hc: V = [0, 1.66, 1.72];
  const hatRot: V = [0.38, 0, 0.3];
  const hatL = toLocal(hc, hatRot);
  const hat = rb.pm('hat', 'head', bw(hc));
  const crownE = ellF([0, 0.12, 0], [0.25, 0.19, 0.28]);
  const hatF: F = (x, y, z) => {
    const q = hatL(...bl(x, y, z));
    const r = Math.hypot(q[0] / 0.44, q[2] / 0.48);
    const yb = 0.08 * (q[0] / 0.44) ** 2;
    const brim = Math.max((r - 1) * 0.44, Math.abs(q[1] - yb) - 0.022);
    let crown = smax(crownE(q[0], q[1], q[2]), -q[1], 0.02);
    crown = smax(crown, -(Math.abs(q[0]) - 0.035 + (q[1] - 0.26) * 0.6), 0.03); // the pinched crease
    return Math.min(brim, crown);
  };
  rast(hat, boxAround(bw(hc), 0.7), hatF, (x, y, z, n) => {
    const q = hatL(...bl(x, y, z));
    if (Math.abs(q[1] - 0.05) < 0.03 && Math.hypot(q[0], q[2]) < 0.26) return 0x2a1a10; // the band
    return tone(FELT, n, 0.05);
  });
  carve(hat, boxAround(bw(hc), 0.7), (x, y, z) => {
    const q = hatL(...bl(x, y, z));
    return Math.max(Math.hypot(q[0] - 0.12, q[1] - 0.14) - 0.04, Math.abs(q[2]) - 0.4);
  });
  // ---------------------------------------------------------------- legs: femur parts and tibia parts
  const legs: { C: V; K: V; T: V; toe: V }[] = [
    { C: [0.6, 1.2, 1.27], K: [1.3, 1.28, 1.8], T: [1.28, 0.12, 2.52], toe: [1.32, 0.05, 2.66] },
    { C: [0.74, 1.1, 0.38], K: [1.66, 1.26, 0.6], T: [2.12, 0.18, 0.32], toe: [2.38, 0.05, 0.78] },
    { C: [0.7, 1.06, -0.48], K: [1.58, 1.22, -1.08], T: [1.98, 0.18, -2.0], toe: [2.22, 0.05, -2.48] },
  ];
  legs.forEach(({ C, K, T, toe }, i) => {
    const fem = rb.pm(`leg_l${i + 1}`, 'body', C);
    const femF = Un(0.07, [ellF(C, [0.3, 0.27, 0.3]), capF(C, K, 0.26, 0.19), ellF(L3(C, K, 0.45), [0.26, 0.23, 0.27])]);
    const fringe = capF(add(C, [0.12, -0.22, 0]), add(K, [-0.05, -0.19, 0]), 0.07, 0.055);
    rast(fem, bbox([C, K], 0.4), (x, y, z) => Math.min(femF(x, y, z), fringe(x, y, z)), (x, y, z, n) => (fringe(x, y, z) < 0.01 && femF(x, y, z) > 0.0 ? tone(SETAE, n, 0.1) : tone(LEG, n, 0.05)), sfl);
    const tib = rb.pm(`tib_l${i + 1}`, `leg_l${i + 1}`, K);
    if (i === 0) {
      // the raking fore-tibia: a broad flattened blade with four outer teeth and a golden fringe
      const blade = loft([K, add(L3(K, T, 0.5), [0.05, 0, 0.04]), T], (t) => lerp(0.17, 0.26, t), (t) => lerp(0.14, 0.1, t), { n: 2.4 });
      const tt: F[] = [];
      for (let k = 0; k < 4; k++) {
        const p = L3(K, T, 0.42 + k * 0.17);
        tt.push(capF(add(p, [0.14, 0, 0.02]), add(p, [0.36, -0.04 - k * 0.02, 0.12]), 0.08, 0.014));
      }
      const TT = Un(0, tt);
      const fr = capF(add(L3(K, T, 0.15), [-0.16, 0, -0.04]), add(L3(K, T, 0.85), [-0.2, 0, -0.04]), 0.05, 0.05);
      const knee = ellF(K, [0.21, 0.21, 0.21]);
      rast(tib, bbox([K, T], 0.6), (x, y, z) => Math.min(smin(blade.f(x, y, z), knee(x, y, z), 0.05), TT(x, y, z), fr(x, y, z)), (x, y, z, n) => {
        if (TT(x, y, z) < 0.012) return x > L3(K, T, along([x, y, z], K, T))[0] + 0.26 ? tone(RIM, n, 0.15) : tone(LEG, n, 0.05);
        if (fr(x, y, z) < 0.01 && blade.f(x, y, z) > 0) return tone(SETAE, n, 0.1);
        return tone(LEG, n, 0.05);
      }, sfl);
    } else {
      // spined tibia widening to the apex, apical spurs, a tapered five-segment tarsus with two claws
      const tf = Un(0.05, [ellF(K, [0.21, 0.21, 0.21]), capF(K, T, 0.15, 0.21), ellF(L3(K, T, 0.62), [0.17, 0.3, 0.17])]);
      const sp: F[] = [];
      const out = nrm(cross(sub(T, K), [0, 0, i === 1 ? 1 : -1]));
      for (let k = 0; k < 3; k++)
        for (const side of [-1, 1]) {
          const p = add(L3(K, T, 0.3 + k * 0.22), [0, 0, side * 0.08]);
          sp.push(capF(p, add(p, add(mul(out, 0.2 * (i === 1 ? 1 : -1)), [0, 0.04, side * 0.06])), 0.045, 0.008));
        }
      for (const side of [-1, 1]) sp.push(capF(T, add(T, [0.04, -0.12, side * 0.18]), 0.05, 0.01));
      const tar: F[] = [];
      for (let k = 0; k < 5; k++) {
        const a = L3(T, toe, k / 5), b = L3(T, toe, (k + 0.85) / 5);
        tar.push(capF(a, b, lerp(0.085, 0.055, k / 5), lerp(0.075, 0.05, k / 5)));
      }
      for (const side of [-1, 1]) tar.push(capF(toe, add(toe, [0.04, -0.03, side * 0.08 + (toe[2] > T[2] ? 0.08 : -0.08)]), 0.035, 0.008));
      const SP = Un(0, sp), TA = Un(0.01, tar);
      rast(tib, bbox([K, T, toe], 0.45), (x, y, z) => Math.max(Math.min(tf(x, y, z), SP(x, y, z), TA(x, y, z)), -y), (x, y, z, n) => {
        if (SP(x, y, z) < 0.01) return tone(SETAE, n, 0.05);
        if (TA(x, y, z) < 0.01) return tone(LEG, n, 0.12);
        return tone(LEG, n, 0.05);
      }, sfl);
    }
  });
  rb.mirrorLR();
  // ---------------------------------------------------------------- sockets, meta
  rb.sockM('back', 'body', bw([0, 1.15, -0.5]));
  rb.sockM('head_top', 'head', bw([0, 2.22, 0.84]));
  rb.sockM('mouth', 'jaw', bw([0, -0.3, 2.1]));
  rb.sockM('eye_l', 'head', bw(eyeC(1)));
  rb.sockM('eye_r', 'head', bw(eyeC(-1)));
  let top = 0, front = 0;
  for (const p of rb.parts)
    p.model.forEach((_x, y, z) => {
      top = Math.max(top, (y + 1) * VS);
      front = Math.max(front, (z + 1) * VS);
    });
  return rb.build({
    height: +top.toFixed(2),
    radius: 1.9,
    length: 4.6,
    kind: 'beetle',
    boss: true,
    headY: bw(eyeC(1))[1],
    // how far in front of its centre the clypeus reaches (the ball sits just beyond it)
    reach: +front.toFixed(2),
    hit: [
      { node: 'body', r: 1.45, part: 'body', offset: sub(bw([0, 0.38, -0.3]), B0) },
      { node: 'body', r: 1.0, part: 'body', offset: sub(bw([0, 0.4, 0.85]), B0) },
      { node: 'head', r: 0.68, part: 'head', weak: 1.6, offset: sub(bw([0, 0.15, 1.75]), hp) },
    ],
    defaultExpression: 'angry',
    expressions: bossExpressions(0.2),
  });
}

// ====================================================================== the sun ball
const BVS = 1 / 30;
const BR = 1.36;
const UMB: Ramp = { hi: 0x8c6644, lt: 0x704e32, base: 0x563a24, sh: 0x3c2818, dk: 0x22160c };
const OCH: Ramp = { hi: 0xcc9e62, lt: 0xb08248, base: 0x8e6434, sh: 0x6a4824, dk: 0x3e2a12 };
const CLAY: Ramp = { hi: 0xae7050, lt: 0x8e5638, base: 0x72402a, sh: 0x542e1e, dk: 0x2e180e };
const MOLTEN = { core: 0xfff2c8, hi: 0xffcf6a, base: 0xff8a26, dk: 0xc04a12 };

function sunBallParts(): RBm {
  const rb = new RBm('sun_ball', BVS);
  const core = rb.pm('core', undefined, [0, 0, 0]);
  const AX = nrm([0.3, 1, 0.22]);
  // band boundaries (latitudes about the winding axis): uneven, as if wound by hand
  const BND = [-1.2, -0.93, -0.69, -0.47, -0.24, -0.03, 0.19, 0.4, 0.63, 0.86, 1.1, 1.3];
  const OFF = [0.02, -0.01, 0.03, 0.0, 0.026, -0.006, 0.032, 0.004, 0.022, -0.01, 0.026, 0.0, 0.016];
  const RAMP = [UMB, OCH, UMB, CLAY, OCH, UMB, OCH, CLAY, UMB, OCH, CLAY, UMB, OCH];
  const SEAMS = new Set([3, 8]);
  const lat = (x: number, y: number, z: number) => Math.asin(clamp(dot([x, y, z], AX) / (Math.hypot(x, y, z) || 1), -1, 1));
  const band = (l: number) => {
    let k = 0;
    while (k < BND.length && l > BND[k]) k++;
    return k;
  };
  const edge = (l: number) => {
    let d = Infinity, s = -1;
    BND.forEach((b, i) => {
      const e = Math.abs(l - b);
      if (e < d) {
        d = e;
        s = i;
      }
    });
    return { d: d * BR, s };
  };
  // the side axes for a longitude (the packed strokes run across each band at a slant)
  const s1 = nrm(cross(AX, [0, 0, 1])), s2 = cross(AX, s1);
  const lon = (x: number, y: number, z: number) => Math.atan2(dot([x, y, z], s2), dot([x, y, z], s1));
  const ballF: F = (x, y, z) => {
    const l = lat(x, y, z);
    const k = band(l);
    const { d, s } = edge(l);
    const groove = (SEAMS.has(s) ? 0.075 : 0.045) * (1 - sstep(0, SEAMS.has(s) ? 0.09 : 0.065, d));
    return Math.hypot(x, y, z) - (BR + OFF[k] - groove);
  };
  // the embedded finds
  const dir = (a: number, b: number): V => {
    const p: V = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)];
    return p;
  };
  const onS = (a: number, b: number, r = BR) => mul(dir(a, b), r);
  const boneA = onS(0.35, 0.42, BR - 0.02), boneB = onS(1.05, -0.12, BR - 0.02);
  const bone = Un(0.05, [capF(boneA, boneB, 0.1, 0.09), ellF(boneA, [0.17, 0.15, 0.17]), ellF(add(boneA, mul(nrm(sub(boneA, boneB)), 0.08)), [0.13, 0.13, 0.13]), ellF(boneB, [0.16, 0.14, 0.16])]);
  const ribPts: V[] = [onS(2.3, 0.55, BR + 0.0), onS(2.55, 0.25, BR + 0.02), onS(2.75, -0.08, BR + 0.02), onS(2.85, -0.42, BR + 0.0)];
  const rib = loft(ribPts, () => 0.075, () => 0.06, { n: 2.2 });
  const hornBase = onS(4.1, -0.25, BR - 0.05), hornDir = nrm(add(dir(4.1, -0.25), [0.2, 0.55, 0.1]));
  const hornPts: V[] = [hornBase, add(hornBase, mul(hornDir, 0.3)), add(add(hornBase, mul(hornDir, 0.55)), [0.0, 0.14, 0.12]), add(add(hornBase, mul(hornDir, 0.68)), [0.06, 0.36, 0.24])];
  const horn = loft(hornPts, (t) => lerp(0.14, 0.025, t), (t) => lerp(0.14, 0.025, t), { n: 2 });
  const coins: F[] = [];
  const coinAt: [number, number][] = [[1.7, 0.25], [1.95, -0.35], [3.3, 0.6], [4.8, 0.15], [5.4, -0.5], [0.2, -0.65], [3.6, -0.75]];
  for (const [a, b] of coinAt) {
    const nrmv = dir(a, b), c = mul(nrmv, BR + 0.0);
    const t1 = nrm(cross(nrmv, [0, 1, 0.3])), t2 = cross(nrmv, t1);
    const tilt = nrm(add(nrmv, mul(t1, 0.6)));
    coins.push((x, y, z) => {
      const d = sub([x, y, z], c);
      const h = dot(d, tilt), r = Math.hypot(dot(d, cross(tilt, t2)), dot(d, t2));
      return Math.max(r - 0.13, Math.abs(h) - 0.028);
    });
  }
  const coinF = Un(0, coins);
  const medC = mul(AX, BR + 0.03);
  const medal: F = (x, y, z) => {
    const d = sub([x, y, z], medC);
    const h = dot(d, AX), r = Math.hypot(...sub(d, mul(AX, h)));
    return Math.max(r - 0.3, Math.abs(h - 0.02 * (1 - r / 0.3)) - 0.05);
  };
  const all: F = (x, y, z) => Math.min(ballF(x, y, z), bone(x, y, z), rib.f(x, y, z), horn.f(x, y, z), coinF(x, y, z), medal(x, y, z));
  rast(core, [[-1.7, -1.7, -1.7], [1.7, 1.7, 1.7]], all, (x, y, z, n) => {
    if (coinF(x, y, z) < 0.012) return tone(GLD, n, 0.2);
    if (medal(x, y, z) < 0.012) {
      const d = sub([x, y, z], medC);
      const h = dot(d, AX);
      const pr = sub(d, mul(AX, h));
      const r = Math.hypot(...pr);
      const a = Math.atan2(dot(pr, s2), dot(pr, s1));
      if (r < 0.12) return GLD.hi;
      if (r > 0.14 && r < 0.27 && Math.abs(frac((a * 8) / (Math.PI * 2)) - 0.5) > 0.36) return GLD.lt;
      return tone(GLD, n, 0.0);
    }
    if (bone(x, y, z) < 0.012 || rib.f(x, y, z) < 0.012) return tone(IVORY, n, 0.1);
    if (horn.f(x, y, z) < 0.012) {
      const [t] = horn.at(x, y, z);
      return t > 0.7 ? 0x2a2018 : tone(IVORY, n, 0.0);
    }
    const l = lat(x, y, z);
    const k = band(l);
    const { d, s } = edge(l);
    if (SEAMS.has(s) && d < 0.05) return d < 0.022 ? MOLTEN.core : MOLTEN.hi;
    if (SEAMS.has(s) && d < 0.075) return MOLTEN.base;
    const R = RAMP[k];
    if (d < 0.03) return R.dk;
    // packed strokes slanting across the band, one shade step
    const st = frac((lon(x, y, z) * BR + l * BR * 1.4) / 0.21);
    if (st < 0.14 && d > 0.07) return R.sh;
    return tone(R, n, 0.05);
  }, (c) => (c === MOLTEN.core || c === MOLTEN.hi ? GLOW : c === MOLTEN.base ? VF.SOLID | VF.EMISSIVE : c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh || c === GLD.dk ? METAL : 0));
  return rb;
}

/** rigged sun ball (the core carries everything) */
export function sunBallRig(): RigSpec {
  return sunBallParts().build({ height: BR * 2, radius: BR, kind: 'ball' });
}

/** static sun ball centred on the origin: `pivot` is the centre in voxel coordinates, `radius` its rolling radius */
export function sunBallModel(): { model: VoxelModel; voxelSize: number; radius: number; pivot: [number, number, number] } {
  const rb = sunBallParts();
  const m = new VoxelModel('sun_ball');
  for (const p of rb.parts) p.model.forEach((x, y, z, c, f) => m.set(x, y, z, c, f));
  return { model: m, voxelSize: rb.voxelSize, radius: BR, pivot: [0, 0, 0] };
}
