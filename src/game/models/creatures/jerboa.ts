// The giant jerboa: a rare, curious, adorable desert hopper about 3 m tall to the ear tips, and the
// same sculpt as the little pup (creatures/jerboaSmall.ts), whose head is drawn 1.7x larger before
// the whole animal is scaled to 0.4 m. SDF sculpt on the critter kit (enemies/critterKit.ts,
// creatures/faunaKit.ts), one grid per part (body, a finer head and ears, fine modelled eyes).
//  - Anatomy: a pear-shaped body leaning forward on kangaroo haunches, long thin shins and very
//    long snowshoe feet (three toes, a comb of stiff bristles down each sole), tiny pink hands held at
//    the chest, a round head with a short blunt muzzle, puffy cheeks, a pink nose pad, buck teeth and
//    long whiskers, huge dark eyes in dark lid rims inside cream eye rings, two vast cupped leaf ears
//    (pink veined insides, furred backs, darker tips), and a long thin tail ending in a feathered flag:
//    a black band, then a white vane.
//  - Texture (CONTRACT.md rule 4): layered fur locks everywhere on the coat (sand back with a darker
//    saddle, cream belly and inner limbs behind a wavy edge, the white hip stripe), veins in the ears,
//    ringed tail fur, barbs on the flag, bristle combs under the feet, whisker-pad dots.
// RIG (faces +Z, LEFT = +X, origin on the ground between the feet):
//   giant: hips (root) -> chest -> neck -> head -> jaw, eye_l/eye_r, ear_l -> ear_l2, ear_r -> ear_r2
//          chest -> arm_l -> paw_l (and _r); hips -> thigh_l -> shin_l -> foot_l (and _r);
//          hips -> tail1 -> ... -> tail5
//   pup:   hips -> chest -> head (pivot at the neck) -> ear_l/ear_r, eye_l/eye_r; chest -> arm_l/arm_r;
//          hips -> thigh -> shin -> foot; hips -> tail1 -> tail2 -> tail3
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { R5 } from '../enemies/critterKit';
import { type V, type Ramp, ellF, capF, boxAround, smin, smax, tone, tex, faceUV, frac, clamp, nrm, cross, dot, sub, add, mul, locks } from '../enemies/sdf';
import { CB, cutF, plane, smU, furC, eyePart, chain } from './faunaKit';

const SAND = R5(0xf4d8a4, 0xe6c088, 0xd2a466, 0xae8048, 0x7c5630);
const CREAM = R5(0xfffbf0, 0xf9f0e0, 0xece0c8, 0xd2c2a6, 0xa08e74);
const PINK = R5(0xffd8cc, 0xf8baae, 0xe89c94, 0xc47a76, 0x8c4e4e);
const TUFT = R5(0x6a5a50, 0x463a32, 0x2e2620, 0x1e1814, 0x100c0a);
const TOOTH = 0xfff0cc, CLAW = 0xf4e8d6, NOSTRIL = 0x5a2a2a;
const IRIS = { lt: 0x7a5a40, base: 0x46301e, dk: 0x1a100a, pupil: 0x050302 };

/** the giant's skeleton (metres) */
const J = {
  hips: [0, 1.0, -0.28] as V,
  chest: [0, 1.3, -0.08] as V,
  neck: [0, 1.66, 0.1] as V,
  head: [0, 1.84, 0.15] as V,
  jaw: [0, 1.86, 0.36] as V,
  eye: [0.205, 2.04, 0.415] as V,
  earBase: [0.15, 2.27, 0.08] as V,
  shoulder: [0.18, 1.5, 0.17] as V,
  elbow: [0.235, 1.41, 0.3] as V,
  wrist: [0.135, 1.345, 0.4] as V,
  hip: [0.24, 0.98, -0.3] as V,
  knee: [0.29, 0.6, 0.06] as V,
  ankle: [0.29, 0.19, -0.3] as V,
  heel: [0.29, 0.075, -0.36] as V,
  ball: [0.29, 0.058, 0.3] as V,
  tail: [[0, 0.86, -0.64], [0, 0.6, -0.95], [0, 0.32, -1.28], [0, 0.14, -1.68], [0, 0.11, -2.1], [0, 0.16, -2.36], [0, 0.34, -2.6]] as V[],
};
const EYE_R = 0.108;
const fxs = (p: V, s: number): V => [p[0] * s, p[1], p[2]];

export interface JerboaOpts {
  name: string;
  pup: boolean;
  /** whole-animal scale, and the head's extra scale about the head joint */
  S: number;
  HS: number;
  VS: number;
  HVS: number;
  EVS: number;
}

/** 1 on the belly / chest front, -1 along the spine (design metres) */
function ventral(p: V) {
  const a: V = [0, 1.0, -0.34], b: V = [0, 1.78, 0.14];
  const ab = sub(b, a);
  const t = clamp(dot(sub(p, a), ab) / dot(ab, ab), 0, 1);
  const r = nrm(sub(p, add(a, mul(ab, t))));
  return dot(r, nrm([0, -0.52, 0.86]));
}

export function jerboaSculpt(o: JerboaOpts): RigSpec {
  const { S, HS, pup } = o;
  const cb = new CB(o.name, o.VS);
  // design <-> world maps: the body is scaled by S, the head (and ears, eyes) by S*HS about the head joint
  const W = (p: V): V => mul(p, S);
  const WH = (p: V): V => mul(add(J.head, mul(sub(p, J.head), HS)), S);
  const D = (x: number, y: number, z: number): V => [x / S, y / S, z / S];
  const DH = (x: number, y: number, z: number): V => add(J.head, mul(sub(D(x, y, z), J.head), 1 / HS));
  const KH = S * HS;
  const ins = (vs: number) => vs * 2.2;
  /** a design radius never thinner than ~0.6 voxel once scaled */
  const mr = (r: number) => Math.max(r, (0.62 * o.VS) / S);

  // ---------------------------------------------------------------- coat
  const coat = (p: V, x: number, y: number, z: number, n: V, vs: number, d: number) => {
    if (d < -vs * 2.5) return SAND.base;
    const v = ventral(p) + 0.07 * Math.sin(p[1] * 22 + Math.abs(p[0]) * 9);
    if (v > 0.28) return furC(CREAM, x, y, z, n, vs, 4, 9);
    if (v > 0.16) return furC(CREAM, x, y, z, n, vs, 4, 9, -0.35);
    return furC(SAND, x, y, z, n, vs, 4, 9, v < -0.72 ? -0.4 : 0);
  };
  const flags = (c: number) => (c === CLAW || c === TOOTH ? VF.SOLID | VF.METAL : VF.SOLID);

  // ---------------------------------------------------------------- body (one sculpt split along the spine)
  const rump = ellF([0, 1.0, -0.34], [0.4, 0.42, 0.42]), belly = ellF([0, 1.2, -0.12], [0.36, 0.4, 0.36]);
  const chestE = ellF([0, 1.46, 0.04], [0.29, 0.31, 0.28]), neckC = capF([0, 1.58, 0.06], [0, 1.86, 0.18], 0.24, 0.19);
  const ruff = ellF([0, 1.62, 0.16], [0.25, 0.2, 0.2]);
  const bodyD = (p: V) => smU(0.12, rump(...p), belly(...p), chestE(...p), neckC(...p), ruff(...p));
  const bodyW = (x: number, y: number, z: number) => bodyD(D(x, y, z)) * S;
  const bodyBox: [V, V] = [W([-0.5, 0.45, -0.85]), W([0.5, 2.0, 0.5])];
  const nA = nrm([0, 0.86, 0.51]), nB = nrm([0, 0.9, 0.44]);
  const pc = plane(W(J.chest), nA), pn = plane(W(J.neck), nB);
  const bodyPaint = (vs: number) => (x: number, y: number, z: number, n: V, d: number) => coat(D(x, y, z), x, y, z, n, vs, d);
  cb.p('hips', undefined, W(J.hips));
  cb.rast('hips', bodyBox, (x, y, z) => Math.max(bodyW(x, y, z), pc(x, y, z)), bodyPaint(o.VS), flags);
  cb.p('chest', 'hips', W(J.chest));
  const m = 0.08 * S, inset = ins(o.VS);
  cb.rast('chest', bodyBox, (x, y, z) => cutF(pup ? bodyW(x, y, z) : Math.max(bodyW(x, y, z), pn(x, y, z)), -pc(x, y, z), m, inset), bodyPaint(o.VS), flags);
  if (!pup) {
    cb.p('neck', 'chest', W(J.neck));
    cb.rast('neck', bodyBox, (x, y, z) => cutF(bodyW(x, y, z), -pn(x, y, z), m, inset), bodyPaint(o.VS), flags);
  }

  // ---------------------------------------------------------------- head
  const eyeC = (s: number): V => fxs(J.eye, s);
  const eyeF = (s: number) => nrm(sub(eyeC(s), [0, 2.03, 0.2]));
  const cran = ellF([0, 2.03, 0.2], [0.29, 0.27, 0.31]), brow = ellF([0, 2.09, 0.34], [0.21, 0.16, 0.17]);
  const muz = ellF([0, 1.93, 0.47], [0.155, 0.13, 0.17]), bridge = capF([0, 2.02, 0.42], [0, 1.97, 0.6], 0.09, 0.062);
  const nape = capF([0, 1.8, 0.1], [0, 1.98, 0.17], 0.18, 0.2);
  const nose = ellF([0, 1.968, 0.628], [0.044, 0.032, 0.03]);
  const chin = ellF([0, 1.825, 0.47], [0.095, 0.052, 0.105]);
  const side = (s: number) => ({
    cheek: ellF([s * 0.165, 1.9, 0.36], [0.13, 0.12, 0.14]),
    pad: ellF([s * 0.068, 1.905, 0.575], [0.068, 0.058, 0.058]),
    mound: ellF([s * 0.13, 2.21, 0.08], [0.1, 0.09, 0.09]),
  });
  const SL = side(1), SR = side(-1);
  const headD = (p: V) => {
    let f = smU(0.07, cran(...p), brow(...p), muz(...p), bridge(...p), nape(...p), SL.cheek(...p), SR.cheek(...p), SL.pad(...p), SR.pad(...p), SL.mound(...p), SR.mound(...p));
    f = smin(f, nose(...p), 0.02);
    for (const s of [1, -1]) {
      const e = eyeC(s), fw = eyeF(s);
      const q = sub(p, e);
      f = smax(f, -(Math.hypot(...q) - EYE_R * 1.03), 0.02);
      // the lid rim: a dark torus round the eye
      const h = dot(q, fw) - EYE_R * 0.34;
      const rad = Math.hypot(q[0] - fw[0] * dot(q, fw), q[1] - fw[1] * dot(q, fw), q[2] - fw[2] * dot(q, fw)) - EYE_R * 0.95;
      f = smin(f, Math.hypot(rad, h) - 0.024, 0.02);
    }
    return f;
  };
  // the mouth line: the jaw takes the chin below it
  const mouthY = (p: V) => 1.862 + Math.max(0, 0.6 - p[2]) * 0.12 + p[0] * p[0] * 0.8;
  const jawReg = (p: V) => Math.max(p[1] - mouthY(p), 0.3 - p[2], Math.abs(p[0]) - 0.13);
  const teeth = (p: V) => Math.min(...[1, -1].map((s) => capF([s * 0.0125, 1.875, 0.583], [s * 0.0125, 1.822, 0.59], 0.0125, 0.011)(...p)));
  const headPaint = (vs: number, jaw: boolean) => (x: number, y: number, z: number, n: V, d: number) => {
    if (d < -vs * 2.5) return SAND.base;
    const p = DH(x, y, z);
    if (nose(...p) < 0.006) {
      for (const s of [1, -1]) if (Math.hypot(p[0] - s * 0.02, p[1] - 1.962) < 0.011 && p[2] > 0.62) return NOSTRIL;
      return tone(PINK, n, 0.1);
    }
    if (teeth(p) < 0.004) return TOOTH;
    if (p[2] > 0.42 && Math.abs(p[0]) < 0.12 && Math.abs(p[1] - mouthY(p)) < (jaw ? 0.012 : 0.008)) return TUFT.base;
    for (const s of [1, -1]) {
      const e = eyeC(s), q = sub(p, e), r = Math.hypot(...q), fw = eyeF(s);
      if (r < EYE_R * 1.17 && dot(q, fw) > 0) return tone(TUFT, n, 0.2);
      if (r < EYE_R * 1.5) return tone(CREAM, n, 0.2);
    }
    // the philtrum and the mouth corners
    if (Math.abs(p[0]) < 0.007 && p[1] > 1.86 && p[1] < 1.94 && p[2] > 0.59) return PINK.sh;
    const lower = p[1] < 1.95 - (0.5 - Math.min(0.5, p[2])) * 0.25 && p[2] > 0.2;
    const throat = p[1] < 1.86;
    if (lower || throat) {
      // whisker pads: rows of dots
      if (p[2] > 0.5 && p[1] > 1.86 && Math.abs(p[0]) > 0.04) {
        const [a, b] = faceUV(x, y, z, n);
        const A = a / vs, B = b / vs;
        if (frac(A / 3) < 0.34 && frac(B / 3 + (Math.floor(A / 3) & 1) * 0.5) < 0.34) return CREAM.sh;
      }
      return furC(CREAM, x, y, z, n, vs, 3, 5, 0.1);
    }
    return furC(SAND, x, y, z, n, vs, 3, 6, p[1] > 2.2 ? -0.1 : 0);
  };
  const hBox: [V, V] = [WH([-0.42, 1.7, -0.2]), WH([0.42, 2.38, 0.72])];
  cb.p('head', pup ? 'chest' : 'neck', W(pup ? J.neck : J.head), o.HVS);
  cb.rast('head', hBox, (x, y, z) => {
    const p = DH(x, y, z);
    let f = headD(p);
    f = pup ? smin(f, chin(...p), 0.03) : Math.max(f, -jawReg(p));
    return Math.min(f, teeth(p)) * KH;
  }, headPaint(o.HVS, false), flags);
  if (!pup) {
    cb.p('jaw', 'head', W(J.jaw), o.HVS);
    cb.rast('jaw', [WH([-0.3, 1.72, 0.2]), WH([0.3, 1.95, 0.62])], (x, y, z) => {
      const p = DH(x, y, z);
      return Math.max(smin(headD(p), chin(...p), 0.03), jawReg(p), -teeth(p)) * KH;
    }, headPaint(o.HVS, true), flags);
  }
  // whiskers: long and fine, fanning back from the pads (world-space radius never under ~0.6 voxel)
  {
    const r = Math.max(0.0105 * KH, o.HVS * 0.62);
    for (const s of [1, -1]) {
      const wk: V[][] = [];
      for (let k = 0; k < 5; k++) {
        const a = WH([s * 0.1, 1.885 + k * 0.014, 0.6]);
        const b = WH([s * (0.36 + k * 0.03), 1.83 + k * 0.05, 0.5 - k * 0.03]);
        const c = WH([s * (0.62 + k * 0.02), 1.76 + k * 0.085, 0.36 - k * 0.05]);
        wk.push([a, b, c]);
      }
      const fs = wk.map((pts) => chain(pts, (t) => r * (1 - t * 0.2)));
      cb.rast('head', [WH([s > 0 ? 0 : -0.75, 1.6, 0.1]), WH([s > 0 ? 0.75 : 0, 2.2, 0.7])], (x, y, z) => Math.min(...fs.map((f) => f(x, y, z)[0])), (x, y, z) => {
        const t = Math.min(...fs.map((f) => { const q = f(x, y, z); return q[0] < r * 1.2 ? q[1] : 9; }));
        return t < 0.3 ? TUFT.lt : 0xf2ebe0;
      });
    }
  }
  // eyes: huge, dark, glossy
  for (const s of [1, -1]) eyePart(cb, s > 0 ? 'eye_l' : 'eye_r', 'head', WH(eyeC(s)), EYE_R * KH, eyeF(s), IRIS, o.EVS, { pupil: 0.46, catchSide: s });

  // ---------------------------------------------------------------- ears: cupped leaves, veined pink inside
  const EAR = { L: 0.86, W: 0.19 };
  for (const s of [1, -1]) {
    const base = fxs(J.earBase, s);
    const a = nrm([s * 0.42, 0.88, -0.2]);
    let fn = nrm([s * 0.42, 0, 1]);
    fn = nrm(sub(fn, mul(a, dot(fn, a))));
    const sd = cross(a, fn);
    const th = Math.max(0.021 * KH, o.HVS * 0.75) / KH;
    const local = (p: V) => {
      const q = sub(p, base);
      return [dot(q, a), dot(q, sd), dot(q, fn)];
    };
    const earD = (p: V) => {
      const [u, v, w] = local(p);
      const L = EAR.L, Wd = EAR.W;
      const e2 = (Math.hypot((u - L * 0.5) / (L * 0.52), v / Wd) - 1) * Math.min(L * 0.52, Wd);
      const w0 = 0.09 * (v / Wd) * (v / Wd) - 0.03 * Math.sin(Math.PI * clamp(u / L, 0, 1));
      return Math.max(Math.abs(w - w0) - th, e2);
    };
    const earPaint = (vs: number) => (x: number, y: number, z: number, n: V) => {
      const p = DH(x, y, z);
      const [u, v, w] = local(p);
      const Wd = EAR.W * Math.sqrt(Math.max(0.02, 1 - ((u - EAR.L * 0.5) / (EAR.L * 0.52)) ** 2));
      const w0 = 0.09 * (v / EAR.W) * (v / EAR.W) - 0.03 * Math.sin(Math.PI * clamp(u / EAR.L, 0, 1));
      const t = u / EAR.L;
      const front = w > w0 && dot(n, fn) > -0.2;
      if (front && Math.abs(v) < Wd * 0.84 && t > 0.06) {
        // veins: a midrib and branches fanning toward the rim
        const vt = Math.pow(clamp(t, 0, 1), 0.7);
        for (let k = -2; k <= 2; k++) if (Math.abs(v - (k / 2.6) * EAR.W * vt) < vs / KH * 0.55 && t > 0.15 + Math.abs(k) * 0.08) return tone(PINK, n, -0.25);
        return tone(PINK, n, 0.05);
      }
      return furC(SAND, x, y, z, n, vs, 3, 5, t > 0.86 ? -0.45 : 0);
    };
    const tipEnd = add(base, mul(a, EAR.L * 1.05));
    const e0 = WH(base), e1 = WH(tipEnd), pad = 0.36 * KH;
    const eBox: [V, V] = [[Math.min(e0[0], e1[0]) - pad, Math.min(e0[1], e1[1]) - pad, Math.min(e0[2], e1[2]) - pad], [Math.max(e0[0], e1[0]) + pad, Math.max(e0[1], e1[1]) + pad, Math.max(e0[2], e1[2]) + pad]];
    const nm = s > 0 ? 'ear_l' : 'ear_r';
    const mid = add(base, mul(a, EAR.L * 0.45));
    const pm = plane(WH(mid), a);
    cb.p(nm, 'head', WH(base), o.HVS);
    const eW = (x: number, y: number, z: number) => earD(DH(x, y, z)) * KH;
    cb.rast(nm, eBox, pup ? eW : (x, y, z) => Math.max(eW(x, y, z), pm(x, y, z)), earPaint(o.HVS));
    if (!pup) {
      cb.p(nm + '2', nm, WH(mid), o.HVS);
      cb.rast(nm + '2', eBox, (x, y, z) => cutF(eW(x, y, z), -pm(x, y, z), 0.04 * KH, o.HVS * 1.2), earPaint(o.HVS));
    }
  }

  // ---------------------------------------------------------------- arms and tiny pink hands
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const sh = fxs(J.shoulder, s), el = fxs(J.elbow, s), wr = fxs(J.wrist, s);
    const up = capF(sh, el, 0.08, 0.058), lo = capF(el, wr, 0.058, 0.042);
    const palm = ellF(add(wr, [-s * 0.012, -0.028, 0.042]), [0.046, 0.036, 0.05]);
    const fingers = [-1.5, -0.5, 0.5, 1.5].map((k) => {
      const b = add(wr, [-s * 0.012 + k * 0.022, -0.04, 0.085]);
      return chain([b, add(b, [k * 0.006, -0.03, 0.03]), add(b, [k * 0.008, -0.07, 0.022])], (t) => mr(0.017 - t * 0.005));
    });
    const handD = (p: V) => smU(0.015, palm(...p), ...fingers.map((f) => f(...p)[0]));
    const armPaint = (x: number, y: number, z: number, n: V, d: number) => (d < -o.VS * 2.5 ? CREAM.base : furC(CREAM, x, y, z, n, o.VS, 3, 6, -0.1));
    const handPaint = (x: number, y: number, z: number, n: V) => {
      const p = D(x, y, z);
      for (const f of fingers) { const [dd, t] = f(...p); if (dd < 0.004 && t > 0.82) return CLAW; }
      return tone(PINK, n, 0.05);
    };
    const armBox: [V, V] = [W(add(sh, [-0.2, -0.32, -0.15])), W(add(sh, [0.2, 0.12, 0.38]))];
    cb.p('arm' + sf, 'chest', W(sh));
    const armW = (x: number, y: number, z: number) => smin(up(...D(x, y, z)), lo(...D(x, y, z)), 0.03) * S;
    if (pup) {
      cb.rast('arm' + sf, armBox, armW, armPaint, flags);
      cb.rast('arm' + sf, armBox, (x, y, z) => handD(D(x, y, z)) * S, handPaint, flags);
    } else {
      const pw = plane(W(wr), nrm(sub(wr, el)));
      cb.rast('arm' + sf, armBox, (x, y, z) => Math.max(armW(x, y, z), pw(x, y, z)), armPaint, flags);
      cb.p('paw' + sf, 'arm' + sf, W(wr));
      cb.rast('paw' + sf, armBox, (x, y, z) => smin(handD(D(x, y, z)), cutF(lo(...D(x, y, z)), -pw(x, y, z) / S, 0.02, 0.02), 0.012) * S, handPaint, flags);
    }
  }

  // ---------------------------------------------------------------- legs: haunch, thin shin, snowshoe foot
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const hp = fxs(J.hip, s), kn = fxs(J.knee, s), an = fxs(J.ankle, s), he = fxs(J.heel, s), ba = fxs(J.ball, s);
    const haunch = ellF([s * 0.255, 0.93, -0.27], [0.2, 0.31, 0.34]), thighC = capF(hp, kn, 0.16, 0.095);
    const thighD = (p: V) => Math.max(smin(haunch(...p), thighC(...p), 0.08), -(bodyD(p) + 0.05));
    const shinC = capF(kn, an, 0.085, 0.048);
    const heelC = capF(an, add(he, [0, 0.03, 0]), 0.05, 0.045);
    const solePts: V[] = [add(he, [0, 0.0, 0]), L(he, ba, 0.5), ba];
    const sole = chain(solePts, (t) => 0.052 - t * 0.012);
    const toes = [-1, 0, 1].map((k) => chain([add(ba, [k * 0.032, 0, 0]), add(ba, [k * 0.045, -0.012, 0.09 + (k === 0 ? 0.02 : 0)]), add(ba, [k * 0.05, -0.03, 0.15 + (k === 0 ? 0.025 : 0)])], (t) => mr(0.028 - t * 0.012)));
    const footD = (p: V) => {
      const q: V = [p[0], he[1] + (p[1] - he[1]) * 1.35, p[2]];
      return smU(0.025, heelC(...p), sole(...q)[0], ...toes.map((f) => f(...p)[0]));
    };
    const legPaint = (x: number, y: number, z: number, n: V, d: number) => {
      if (d < -o.VS * 2.5) return SAND.base;
      const p = D(x, y, z);
      // the white hip stripe across the haunch
      if (Math.abs(p[0]) > 0.3 && p[2] < -0.12 && Math.abs(p[1] - (0.98 + (p[2] + 0.3) * 0.35)) < 0.045) return furC(CREAM, x, y, z, n, o.VS, 4, 9);
      if (s * n[0] < -0.3 || n[1] < -0.5) return furC(CREAM, x, y, z, n, o.VS, 4, 9, -0.15);
      return coat(p, x, y, z, n, o.VS, d);
    };
    const footPaint = (x: number, y: number, z: number, n: V, d: number) => {
      if (d < -o.VS * 2.5) return CREAM.base;
      const p = D(x, y, z);
      for (const f of toes) { const [dd, t] = f(...p); if (dd < 0.006 && t > 0.8) return CLAW; }
      // a comb of stiff bristles down each side of the sole
      if (n[1] < 0.2 && p[1] < he[1] + 0.03) {
        const u = (p[2] - he[2]) * S / o.VS;
        return frac(u / 2) < 0.5 ? tone(CREAM, n, 0.2) : tone(CREAM, n, -0.45);
      }
      return n[1] > 0.3 ? furC(SAND, x, y, z, n, o.VS, 3, 5) : furC(CREAM, x, y, z, n, o.VS, 3, 5);
    };
    const legBox: [V, V] = [W([s > 0 ? 0 : -0.6, 0.38, -0.75]), W([s > 0 ? 0.6 : 0, 1.35, 0.3])];
    cb.p('thigh' + sf, 'hips', W(hp));
    const pk = plane(W(kn), nrm(sub(an, kn)));
    cb.rast('thigh' + sf, legBox, (x, y, z) => Math.max(thighD(D(x, y, z)) * S, pk(x, y, z) - 0.03 * S), legPaint, flags);
    cb.p('shin' + sf, 'thigh' + sf, W(kn));
    const pa = plane(W(an), nrm(sub(an, kn)));
    cb.rast('shin' + sf, [W([s > 0 ? 0.1 : -0.5, 0.1, -0.45]), W([s > 0 ? 0.5 : -0.1, 0.75, 0.2])], (x, y, z) => cutF(Math.max(shinC(...D(x, y, z)) * S, pa(x, y, z)), -pk(x, y, z) + 0.03 * S, 0.04 * S, o.VS * 1.5), legPaint, flags);
    cb.p('foot' + sf, 'shin' + sf, W(an));
    cb.rast('foot' + sf, [W([s > 0 ? 0.12 : -0.46, -0.02, -0.5]), W([s > 0 ? 0.46 : -0.12, 0.3, 0.52])], (x, y, z) => Math.max(footD(D(x, y, z)) * S, -y), footPaint, flags);
  }

  // ---------------------------------------------------------------- tail: ringed fur, then the feathered flag
  {
    const T = J.tail;
    const tailF = chain(T, (t) => mr(0.075 - t * 0.04));
    const mid = T[5], tip = T[6], dir = nrm(sub(tip, mid));
    const flagA = add(mid, mul(dir, -0.06)), flagB = add(tip, mul(dir, 0.12));
    const flagLen = Math.hypot(...sub(flagB, flagA));
    const lat = nrm(cross(dir, [0, 1, 0])), upv = cross(lat, dir);
    const flagD = (p: V) => {
      const q = sub(p, flagA), u = dot(q, dir) / flagLen;
      if (u < -0.05 || u > 1.05) return Math.max(-u, u - 1) * flagLen + 0.01;
      const wd = 0.035 + 0.085 * Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.7)), ht = 0.03 + 0.045 * Math.sin(Math.PI * clamp(u, 0, 1));
      return (Math.hypot(dot(q, lat) / wd, dot(q, upv) / ht) - 1) * Math.min(wd, ht);
    };
    const tD = (p: V) => smin(tailF(...p)[0], flagD(p), 0.03);
    const tPaint = (x: number, y: number, z: number, n: V, d: number) => {
      if (d < -o.VS * 2.5) return SAND.base;
      const p = D(x, y, z);
      if (flagD(p) < 0.012) {
        const u = dot(sub(p, flagA), dir) / flagLen;
        const R = u < 0.42 ? TUFT : CREAM;
        // barbs raking back from the shaft
        const bb = frac((dot(sub(p, flagA), dir) * S - Math.abs(dot(sub(p, flagA), lat)) * S * 0.8) / (o.VS * 3));
        return tex(R, tone(R, n, 0.1), bb < 0.3 ? 1 : bb > 0.82 ? 2 : 0);
      }
      const [, t] = tailF(...p);
      const R = n[1] < -0.2 ? CREAM : SAND;
      const c = tone(R, n, 0);
      return frac(t * 60) < 0.22 ? tex(R, c, 1) : c;
    };
    const names = pup ? ['tail1', 'tail2', 'tail3'] : ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'];
    const piv = pup ? [T[0], T[2], T[4]] : T.slice(0, 5);
    const tn = (i: number) => nrm(sub(T[Math.max(0, i - 1)], T[Math.min(T.length - 1, i + 1)]));
    const pl = piv.map((pt) => plane(W(pt), tn(T.indexOf(pt))));
    const tBox: [V, V] = [W([-0.3, -0.05, -2.9]), W([0.3, 1.0, -0.5])];
    names.forEach((nm, i) => {
      cb.p(nm, i ? names[i - 1] : 'hips', W(piv[i]));
      cb.rast(nm, tBox, (x, y, z) => {
        let f = tD(D(x, y, z)) * S;
        if (i < names.length - 1) f = Math.max(f, -pl[i + 1](x, y, z));
        return i ? cutF(f, pl[i](x, y, z), 0.05 * S, o.VS * 1.2) : Math.max(f, pl[0](x, y, z) - 0.02 * S);
      }, tPaint);
    });
  }

  // ---------------------------------------------------------------- sockets and meta
  if (pup) {
    cb.sock('head_top', 'head', WH([0, 2.3, 0.2]));
    cb.sock('nose', 'head', WH([0, 1.97, 0.64]));
    const eyeW = WH(J.eye);
    return cb.build({ kind: 'jerboa_pup', height: 0.4, headY: WH([0, 2.02, 0])[1], radius: 0.08, eyeY: eyeW[1] });
  }
  cb.sock('mouth', 'head', [0, 1.88, 0.6]);
  cb.sock('head_top', 'head', [0, 2.33, 0.2]);
  cb.sock('paw_l', 'paw_l', [0.115, 1.29, 0.45]);
  cb.sock('paw_r', 'paw_r', [-0.115, 1.29, 0.45]);
  cb.sock('chest', 'chest', [0, 1.42, 0.32]);
  return cb.build({ kind: 'jerboa', height: 3.0, headY: 2.02, hipY: 1.0, radius: 0.6, eyeY: J.eye[1] });
}
const L = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

let giant: RigSpec | null = null;
/** the giant jerboa (≈ 2.35 m to the crown, ≈ 3.0 m to the ear tips) */
export function giantJerboaRig(): RigSpec {
  return (giant ??= jerboaSculpt({ name: 'giant_jerboa', pup: false, S: 1, HS: 1, VS: 1 / 32, HVS: 1 / 42, EVS: 1 / 90 }));
}
export type { Ramp };
