// SETHOS, Hand of Set: one design in three forms (the art rules in models/CONTRACT.md).
// The Set animal built as a real skull: a wedge cranium with a flat top and flat temples, a hard
// brow shelf over deep-set storm-teal eyes ringed in kohl, a long muzzle that keeps its depth and
// hooks down only at the tip like a scimitar, a heavy hinged jaw with ivory fangs, and tall,
// thick-rooted, flat-topped ears that pinch at the waist and flare into squared tips (cupped,
// with a dark inner ear). A muscular neck runs into broad, hunched shoulders.
//  form 1, the outlaw god (~4.8 m): a long storm-tattered duster with a capelet and a standing
//    collar, the furred chest bare, crossed gun belts with empty holsters, the hero's wanted poster
//    tucked in a belt, his hat slung on his back, tall boots with gold spurs, two long revolvers.
//  form 2, the warlord (~5.9 m): a gold diadem with a crest, ear cuffs and a nose guard; a gold
//    muscle cuirass and layered pauldrons in a few clean plates with black lacquer seams; bare red
//    fur on the arms; a pleated black kilt with a gold apron; gold greaves; gold revolvers; a cape.
//  form 3, the storm god (~12 m): the same head and body in cracked red stone and gold, lightning
//    in the eyes, the was-sceptre as a lightning rod, the lower body a sand vortex, storm ribbons.
// Every form is sculpted once on the same design grid (signed distance fields in form-1 metres,
// rasterised at 1/48 design m) and the rig's voxel size scales it, so all three share one grid
// density and finish. Part names, sockets and meta follow the boss contract (bosses/Sethos.ts).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, VF, mix, mulRGB } from './real/sculpt';
import { Box, F, GLOW, L3, LD, Loft, METAL, Ramp, Un, V, add, boxAround, boxF, capF, carve, clamp, cross, dot, ellF, faceUV, facets, frac, fx, glyphBand, glyphCol, grain, hammer, lerp, lit, locks, loft, metal, mul, nrm, punct, rast, repaint, rotM, shd, smax, smin, soft, sstep, stitch, sub, toLocal, toWorld, tone, tri, weave, wrapA } from './sdf';
import { defaultExpressions } from '../toon/humanoid';

const VSD = 1 / 48; // the design grid (form-1 metres)
const EXPR = ['neutral', 'angry', 'enraged', 'hurt', 'laugh', 'smug', 'stunned', 'defeated'];

// ====================================================================== palette (3-4 main colours + one accent)
const FUR: Ramp = { hi: 0xc85a38, lt: 0xb04028, base: 0x942d1c, sh: 0x681c12, dk: 0x3e0f09 }; // desert red
const STONE: Ramp = { hi: 0xb8664c, lt: 0x9c4a36, base: 0x7e3628, sh: 0x58241b, dk: 0x2a0f0b }; // red granite (form 3)
const LAC: Ramp = { hi: 0xd8503e, lt: 0xae2c22, base: 0x8a1d18, sh: 0x5c1210, dk: 0x320808 }; // crimson lacquer (form 2)
const DUST: Ramp = { hi: 0xe0b07a, lt: 0xc48a58, base: 0xa0663e, sh: 0x744528, dk: 0x4a2a18 }; // Set-red storm sand
const BLK: Ramp = { hi: 0x4e4646, lt: 0x3a3333, base: 0x282223, sh: 0x1a1617, dk: 0x0e0b0c };
const GLD: Ramp = { hi: 0xffe39a, lt: 0xf2c55a, base: 0xd69c2e, sh: 0x9c661a, dk: 0x5c380c };
const STL: Ramp = { hi: 0x9aa0aa, lt: 0x6e737c, base: 0x4c5058, sh: 0x30333a, dk: 0x1a1c20 };
const TEAL = { core: 0xe6fffb, hi: 0x9ff8ec, base: 0x34dcc8, dk: 0x127a72 };
const IVORY = { hi: 0xfbf2dc, base: 0xe9dbbb, sh: 0xc4b28c };
const NOSE = 0x141011, MOUTH = 0x4e1210, EAR_IN = 0x52140e, LINING = 0x4a120f, ENAMEL = 0xb8241a;
const COAT: Ramp = { hi: 0x5c4f4a, lt: 0x463b37, base: 0x332a28, sh: 0x221b1a, dk: 0x120e0d };

// ====================================================================== the finishes (designed texture, CONTRACT.md rule 4)
const BELT: Ramp = { hi: 0x5a3e2c, lt: 0x46301f, base: 0x352318, sh: 0x241710, dk: 0x150d08 };
const TROU: Ramp = { hi: 0x4a3e3a, lt: 0x3a302d, base: 0x2c2422, sh: 0x1d1716, dk: 0x0f0b0a };
/** leather: creases along the grain in a brick layout, a lit lip beside each */
const leather = (r: Ramp, c: number, x: number, y: number, z: number, n: V) => {
  const [a, b] = faceUV(x, y, z, n);
  const k = grain(a, b, VSD);
  return k === 1 ? shd(r, c) : k === 2 ? lit(r, c) : c;
};
/** cloth: warp ribs and weft ticks, one gentle step either side */
const cloth = (c: number, x: number, y: number, z: number, n: V) => {
  const [a, b] = faceUV(x, y, z, n);
  return soft(c, weave(a, b, VSD, 3, 4));
};
/** gold: hammered, with the plane tone kept */
const hgold = (c: number, x: number, y: number, z: number, n: V) => hammer(GLD, c, x, y, z, n, 0.16);

// ====================================================================== the figure
interface Fig {
  h: number;
  A: V;
  K: V;
  H: V;
  P: V;
  W: V;
  C: V;
  S: V;
  NB: V;
  N: V;
  E: V;
  Wr: V;
  Hd: V;
  pitch: number;
}
/** joints for the left side (+X), hunch h: 1 = the gunslinger crouch, 0 = upright */
function figure(h: number): Fig {
  return {
    h,
    A: [0.4, 0.19, -0.03],
    K: [0.34, 1.1, 0.05 + 0.05 * h],
    H: [0.25, 2.0, 0],
    P: [0, 2.06, 0],
    W: [0, 2.32, 0],
    C: [0, 2.84, 0.02 + 0.08 * h],
    S: [0.7, 3.24 - 0.06 * h, 0.02 + 0.16 * h],
    NB: [0, 3.33 - 0.05 * h, 0.14 * h],
    N: [0, 3.6 - 0.12 * h, 0.14 + 0.28 * h],
    E: [0.8, 2.52 - 0.05 * h, -0.02 + 0.12 * h],
    Wr: [0.86, 1.88 - 0.03 * h, 0.06 + 0.14 * h],
    Hd: [0.875, 1.77 - 0.03 * h, 0.1 + 0.14 * h],
    pitch: 0.05 + 0.07 * h,
  };
}

// ---------------------------------------------------------------------- body masses
function torsoF(J: Fig): F {
  const { C, S, NB, N, W, h } = J;
  const fs: F[] = [
    ellF([0, W[1] + 0.02, 0], [0.34, 0.17, 0.25]), // waist
    ellF([0, 2.52, 0.05 + 0.04 * h], [0.36, 0.27, 0.27]), // abdomen
    ellF(C, [0.5, 0.4, 0.34], [0.18 * h, 0, 0]), // ribcage
    capF(add(NB, [0, -0.12, -0.05]), add(N, [0, -0.06, -0.1]), 0.27, 0.2), // neck column
    ellF(add(N, [0, -0.2, 0.07]), [0.16, 0.14, 0.15]), // throat
  ];
  for (const s of [1, -1]) {
    fs.push(ellF([s * 0.21, 2.98 - 0.03 * h, C[2] + 0.2], [0.25, 0.16, 0.14], [0.15, 0, s * -0.12])); // pectoral
    fs.push(ellF([s * 0.35, 2.76, C[2] - 0.06], [0.17, 0.36, 0.25])); // lat
    fs.push(ellF([s * 0.25, 3.0, C[2] - 0.24], [0.21, 0.24, 0.12])); // shoulder blade
    fs.push(capF([s * 0.1, NB[1] + 0.1, NB[2] - 0.04], [s * (S[0] - 0.1), S[1] + 0.04, S[2] - 0.05], 0.15, 0.11)); // trapezius
    fs.push(capF([s * 0.06, S[1] + 0.01, C[2] + 0.2], [s * (S[0] - 0.12), S[1] + 0.02, S[2] + 0.06], 0.05, 0.05)); // collarbone
  }
  return Un(0.07, fs);
}
const neckF = (J: Fig) => capF(add(J.NB, [0, -0.12, -0.05]), add(J.N, [0, -0.06, -0.1]), 0.27, 0.2);
function pelvisF(J: Fig): F {
  const fs: F[] = [ellF([0, 2.08, -0.02], [0.42, 0.23, 0.3])];
  for (const s of [1, -1]) {
    fs.push(ellF([s * 0.17, 1.98, -0.13], [0.21, 0.22, 0.19]));
    fs.push(ellF(fx(J.H, s), [0.21, 0.2, 0.21]));
  }
  return Un(0.06, fs);
}
const deltF = (J: Fig, s = 1) => ellF(add(fx(J.S, s), [s * 0.05, 0.02, 0]), [0.19, 0.18, 0.2]);
function armF(J: Fig): F {
  const { S, E } = J;
  return Un(0.05, [deltF(J), capF(S, E, 0.155, 0.112), ellF(add(L3(S, E, 0.42), [0, 0, 0.045]), [0.12, 0.22, 0.115]), ellF(add(L3(S, E, 0.5), [0.015, 0, -0.05]), [0.11, 0.2, 0.1])]);
}
function foreF(J: Fig, E: V, Wr: V): F {
  return Un(0.05, [ellF(E, [0.11, 0.11, 0.11]), capF(E, Wr, 0.125, 0.085), ellF(add(L3(E, Wr, 0.25), [0.01, 0, 0.02]), [0.13, 0.19, 0.12])]);
}
function thighF(J: Fig): F {
  const { H, K } = J;
  return Un(0.06, [capF(H, K, 0.25, 0.155), ellF(add(L3(H, K, 0.35), [0.01, 0, 0.05]), [0.22, 0.38, 0.22])]);
}
function shinF(J: Fig): F {
  const { K, A } = J;
  return Un(0.05, [ellF(add(K, [0, 0, 0.03]), [0.15, 0.15, 0.15]), capF(K, A, 0.15, 0.095), ellF(add(L3(K, A, 0.28), [0, 0, -0.05]), [0.15, 0.24, 0.14])]);
}
/** a pointed foot (boot or armoured) on the left ankle */
function footF(J: Fig, o: { claws?: boolean } = {}): F {
  const A = J.A;
  const yaw = 0.14;
  const R = rotM([0, yaw, 0]);
  const at = (q: V): V => [A[0] + R[0] * q[0] + R[1] * q[1] + R[2] * q[2], q[1], A[2] + R[6] * q[0] + R[7] * q[1] + R[8] * q[2]];
  const foot = loft([at([0, 0.1, -0.12]), at([0, 0.1, 0.06]), at([0.01, 0.075, 0.24]), at([0.02, 0.05, 0.4]), at([0.03, 0.035, 0.5])], (t) => lerp(0.105, o.claws ? 0.06 : 0.025, Math.pow(t, 1.4)) + 0.02 * Math.sin(t * Math.PI), (t) => lerp(0.1, 0.03, Math.pow(t, 0.9)), { n: 2.6, wedge: 0.15 });
  return (x, y, z) => Math.max(foot.f(x, y, z), -y);
}

// ====================================================================== the head
interface HeadSet {
  N: V;
  pitch: number;
  loc: (x: number, y: number, z: number) => V;
  wld: (q: V) => V;
  f: F; // skull (world)
  jaw: F; // lower jaw (world)
  snout: Loft;
  eye: (s: number) => V; // eye centre (head-local)
  earL: (s: number) => Loft; // ear lofts (head-local)
  earTop: number;
  brow: (s: number) => [V, V];
  cup: (s: number) => Loft;
}
function headSet(J: Fig): HeadSet {
  const N = J.N, pitch = J.pitch;
  const loc = toLocal(N, [pitch, 0, 0]);
  const wld = toWorld(N, [pitch, 0, 0]);
  const eye = (s: number): V => [s * 0.126, 0.195, 0.336];
  const brow = (s: number): [V, V] => [[s * 0.215, 0.29, 0.29], [s * 0.03, 0.255, 0.395]];
  const snout = loft(
    [[0, 0.16, 0.27], [0, 0.155, 0.47], [0, 0.14, 0.65], [0, 0.105, 0.8], [0, 0.045, 0.91], [0, -0.015, 0.955]],
    (t) => lerp(0.14, 0.07, Math.pow(t, 0.9)),
    (t) => lerp(0.125, 0.074, Math.pow(t, 1.3)),
    { n: 2.8, wedge: 0.18 },
  );
  const cranE = ellF([0, 0.2, 0.05], [0.22, 0.19, 0.26]);
  const cranF: F = (x, y, z) => smax(smax(cranE(x, y, z), y - 0.355, 0.04), Math.abs(x) - 0.205, 0.03);
  const parts: F[] = [cranF, ellF([0, 0.15, -0.1], [0.17, 0.16, 0.15]), ellF([0, 0.165, 0.29], [0.12, 0.125, 0.12]), ellF([0, 0.03, -0.01], [0.17, 0.15, 0.17])];
  const lips: F[] = [];
  for (const s of [1, -1]) {
    parts.push(capF([s * 0.15, 0.122, 0.3], [s * 0.198, 0.135, 0.03], 0.055, 0.068)); // cheekbone
    parts.push(ellF([s * 0.13, 0.2, 0.285], [0.09, 0.075, 0.075])); // orbit
    const [bo, bi] = brow(s);
    parts.push(capF(bo, bi, 0.046, 0.04)); // brow shelf
    lips.push(loft([[s * 0.098, 0.055, 0.22], [s * 0.104, 0.03, 0.42], [s * 0.09, 0.006, 0.64], [s * 0.066, -0.026, 0.84], [s * 0.042, -0.042, 0.92]], () => 0.036, (t) => lerp(0.066, 0.048, t)).f);
  }
  const skull = Un(0.05, parts);
  const muzzle = Un(0.03, [snout.f, ...lips, ellF([0, 0.01, 0.962], [0.05, 0.045, 0.04])]);
  const local: F = (x, y, z) => smin(skull(x, y, z), muzzle(x, y, z), 0.07);
  const jawLoft = loft([[0, -0.012, 0.1], [0, -0.058, 0.34], [0, -0.072, 0.58], [0, -0.07, 0.78], [0, -0.06, 0.9]], (t) => lerp(0.16, 0.058, t), (t) => lerp(0.098, 0.054, t), { n: 2.4, wedge: -0.12 });
  const jawLocal = Un(0.04, [jawLoft.f, ellF([0.135, 0.0, 0.1], [0.075, 0.105, 0.12]), ellF([-0.135, 0.0, 0.1], [0.075, 0.105, 0.12])]);
  const EAR: V[] = [[0.12, 0.3, -0.03], [0.16, 0.55, -0.06], [0.2, 0.8, -0.085], [0.238, 1.03, -0.1]];
  const EAR_TOP = 0.985;
  const earW = (t: number) => (t < 0.5 ? lerp(0.125, 0.074, sstep(0, 0.5, t)) : t < 0.7 ? lerp(0.074, 0.08, (t - 0.5) / 0.2) : lerp(0.08, 0.14, Math.pow((t - 0.7) / 0.3, 1.6)));
  const earL = (s: number) => {
    const yaw = 0.36;
    return loft(EAR.map((p) => fx(p, s)), earW, (t) => lerp(0.088, 0.03, Math.pow(t, 0.75)), { ref: [Math.cos(yaw), 0, -s * Math.sin(yaw)], n: 4 });
  };
  const cup = (s: number) => {
    const yaw = 0.36;
    const fwd: V = [s * Math.sin(yaw), 0, Math.cos(yaw)];
    const off = [0.076, 0.056, 0.042, 0.034];
    return loft(
      EAR.map((p, i) => add(fx(p, s), mul(fwd, off[i]))),
      (t) => earW(Math.min(t, 0.82)) * 0.56,
      (t) => lerp(0.05, 0.018, Math.pow(t, 0.8)),
      { ref: [Math.cos(yaw), 0, -s * Math.sin(yaw)], n: 2.4 },
    );
  };
  return {
    earTop: EAR_TOP,
    N,
    pitch,
    loc,
    wld,
    f: (x, y, z) => {
      const q = loc(x, y, z);
      return local(q[0], q[1], q[2]);
    },
    jaw: (x, y, z) => {
      const q = loc(x, y, z);
      return jawLocal(q[0], q[1], q[2]);
    },
    snout,
    eye,
    earL,
    brow,
    cup,
  };
}

/** build the head, jaw, eyes, brows and ears of one form */
function buildHead(rb: RBm, J: Fig, form: number) {
  const HS = headSet(J);
  const { loc, wld } = HS;
  const R = form === 3 ? STONE : FUR;
  const hd = rb.pm('head', 'torso', J.N);
  const Jp = wld([0, 0.035, 0.1]);
  const jaw = rb.pm('jaw', 'head', Jp);
  const box: Box = [add(J.N, [-0.32, -0.32, -0.36]), add(J.N, [0.32, 0.52, 1.12])];
  const socks = [1, -1].map((s) => ellF(add(HS.eye(s), [0, 0, 0.012]), [0.076, 0.042, 0.054], [0, s * 0.42, s * 0.2]));
  const sock = (s: number) => socks[s > 0 ? 0 : 1];
  const kohl = [1, -1].map((s) => {
    const e = HS.eye(s);
    return capF(add(e, [s * 0.055, 0.012, -0.03]), add(e, [s * 0.1, -0.005, -0.15]), 0.016, 0.008);
  });
  // value design of the fur: planes from the painted light, the muzzle darkening to a black nose,
  // a pale chin, darker throat; the skull top and the snout bridge catch the light
  const furPaint = (q: V, n: V): number => {
    let c = tone(R, n, 0.04);
    if (form !== 3 && q[2] < 0.84) {
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
      const [a, b] = az > ax && az > ay ? [q[0], q[1]] : ay > ax ? [q[0], q[2]] : [q[1], q[2]];
      const k = locks(a, b, VSD, 4, 8);
      c = k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
    }
    const tip = sstep(0.84, 0.94, q[2]);
    if (tip > 0) c = mix(c, tip > 0.6 ? NOSE : R.dk, tip > 0.6 ? Math.min(1, (tip - 0.6) * 2.6) : tip * 1.2);
    if (q[1] < -0.02 && q[2] > 0.05 && n[1] < -0.3) c = mix(c, R.sh, 0.5);
    return c;
  };
  // ---------------------------------------------------------------- skull
  rast(hd, box, (x, y, z) => smax(HS.f(x, y, z), -HS.jaw(x, y, z), 0.004), (x, y, z, n, d) => {
    const q = loc(x, y, z);
    const dj = HS.jaw(x, y, z);
    if (dj < 0.035) return d > -0.03 && n[1] > -0.6 ? NOSE : MOUTH; // black lip line outside, mouth inside
    if (q[2] > 0.92 && Math.abs(q[0]) < 0.06 && q[1] < 0.055) return NOSE;
    return furPaint(q, n);
  });
  // eye sockets: carve, then ring them in kohl with a tail sweeping back (Egyptian eye line)
  for (const s of [1, -1]) carve(hd, box, (x, y, z) => {
    const q = loc(x, y, z);
    return sock(s)(q[0], q[1], q[2]);
  });
  repaint(hd, (x, y, z) => {
    const q = loc(x, y, z);
    for (let i = 0; i < 2; i++) if (socks[i](q[0], q[1], q[2]) < 0.024 || kohl[i](q[0], q[1], q[2]) < 0) return true;
    return false;
  }, () => NOSE);
  // the grin: a line of ivory teeth under the pulled-back lip, then the great upper fangs
  for (const s of [1, -1]) {
    // teeth peek out one row under the black lip, from the mouth corner to the fangs
    for (let z = 0.6; z <= 0.73; z += 0.042) {
      const u = (z - 0.3) / 0.42;
      const xl = lerp(0.132, 0.11, u), yl = lerp(-0.02, -0.058, u);
      const tf = ellF([s * xl, yl, z], [0.013, 0.02, 0.014]);
      rast(hd, boxAround(wld([s * xl, yl, z]), 0.05), (x, y, z2) => {
        const q = loc(x, y, z2);
        return tf(q[0], q[1], q[2]);
      }, (_x, _y, _z, n) => (n[1] < -0.2 ? IVORY.sh : IVORY.base));
    }
    const f0: V = [s * 0.094, -0.01, 0.78], fm: V = [s * 0.092, -0.075, 0.795], f1: V = [s * 0.083, -0.13, 0.785];
    const fa = capF(f0, fm, 0.03, 0.018), fb = capF(fm, f1, 0.018, 0.004);
    const fang: F = (x, y, z) => Math.min(fa(x, y, z), fb(x, y, z));
    rast(hd, boxAround(wld(L3(f0, f1, 0.5)), 0.12), (x, y, z) => {
      const q = loc(x, y, z);
      return fang(q[0], q[1], q[2]);
    }, (_x, _y, _z, n) => (n[0] * s > 0.3 || n[2] > 0.5 ? IVORY.hi : IVORY.base));
  }
  // nostrils
  for (const s of [1, -1]) {
    const nf = ellF([s * 0.026, 0.01, 1.0], [0.012, 0.01, 0.02]);
    carve(hd, boxAround(wld([0, 0.01, 1.0]), 0.1), (x, y, z) => {
      const q = loc(x, y, z);
      return nf(q[0], q[1], q[2]);
    });
  }
  // ---------------------------------------------------------------- jaw
  rast(jaw, box, HS.jaw, (x, y, z, n) => {
    const q = loc(x, y, z);
    const dh = HS.f(x, y, z);
    if (dh < -0.006) return q[1] > -0.03 ? MOUTH : mix(MOUTH, R.sh, 0.4); // inside the upper muzzle: gums and tongue
    if (dh < 0.02 && n[1] > -0.2) return NOSE; // lower lip line
    let c = tone(R, n, -0.04);
    if (form !== 3) {
      const k = locks(Math.abs(n[0]) > Math.abs(n[1]) ? q[1] : q[0], q[2], VSD, 4, 8);
      c = k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
    }
    if (q[2] > 0.82) c = mix(c, R.dk, 0.5);
    return c;
  });
  for (const s of [1, -1]) {
    const f0: V = [s * 0.055, -0.03, 0.86], f1: V = [s * 0.058, 0.04, 0.875];
    const lf = capF(f0, f1, 0.02, 0.005);
    rast(jaw, boxAround(wld(f0), 0.1), (x, y, z) => {
      const q = loc(x, y, z);
      return lf(q[0], q[1], q[2]);
    }, () => IVORY.base);
  }
  // ---------------------------------------------------------------- eyes: burning storm teal, slit pupils
  const e = HS.eye(1);
  const eyeC = wld(e);
  const eye = rb.pm('eye_l', 'head', eyeC);
  const eR = ellF(e, [0.068, 0.037, 0.042], [0, 0.42, 0.2]);
  const eL = toLocal(e, [0, 0.42, 0.2]);
  rast(eye, boxAround(eyeC, 0.09), (x, y, z) => {
    const q = loc(x, y, z);
    return eR(q[0], q[1], q[2]);
  }, (x, y, z) => {
    const q = loc(x, y, z);
    const l = eL(q[0], q[1], q[2]);
    if (l[2] < 0.0) return TEAL.dk;
    if (Math.abs(l[0]) < 0.01 && Math.abs(l[1]) < 0.03) return 0x041a18; // slit pupil
    if (l[0] > 0.024 && l[0] < 0.05 && l[1] > 0.01) return TEAL.core; // catch-light
    return Math.hypot(l[0] / 0.068, l[1] / 0.037) < 0.6 ? TEAL.hi : TEAL.base;
  }, (c) => (c === 0x041a18 ? VF.SOLID : GLOW));
  // ---------------------------------------------------------------- brows: dark fur tufts riding the brow shelf
  const [bo, bi] = HS.brow(1);
  const browC = wld(L3(bo, bi, 0.5));
  const brow = rb.pm('brow_l', 'head', browC);
  const bF = capF(bo, bi, 0.046, 0.04), bF2 = capF(add(bo, [0, 0.004, 0.006]), add(bi, [0, 0.004, 0.006]), 0.06, 0.052);
  rast(brow, boxAround(browC, 0.18), (x, y, z) => {
    const q = loc(x, y, z);
    return bF2(q[0], q[1], q[2]);
  }, (x, y, z, n) => {
    const q = loc(x, y, z);
    if (bF(q[0], q[1], q[2]) < 0.004) return null;
    const ax = L3(bo, bi, clamp((bo[0] - q[0]) / (bo[0] - bi[0]), 0, 1));
    if (q[1] - ax[1] < 0.012) return null; // only the top-front lip of the shelf
    return form === 3 ? STONE.dk : tone({ ...R, lt: R.sh, hi: R.base, base: R.dk }, n);
  });
  // ---------------------------------------------------------------- ears: tall, thick-rooted, pinched, flat-topped, cupped
  const ear = HS.earL(1), cup = HS.cup(1);
  const earBase = wld([0.12, 0.3, -0.03]);
  const es = rb.pm('ear_l', 'head', earBase);
  rast(es, [add(J.N, [-0.05, 0.1, -0.35]), add(J.N, [0.42, 1.2, 0.2])], (x, y, z) => {
    const q = loc(x, y, z);
    return Math.max(smax(ear.f(q[0], q[1], q[2]), -cup.f(q[0], q[1], q[2]), 0.012), q[1] - HS.earTop);
  }, (x, y, z, n) => {
    const q = loc(x, y, z);
    const [t] = ear.at(q[0], q[1], q[2]);
    if (q[1] > HS.earTop - 0.02 && n[1] > 0.5) return form === 1 ? R.hi : tone(GLD, n, 0.2); // the flat top catches the sky
    if (form !== 1 && t > 0.93) return hgold(tone(GLD, n, 0.1), x, y, z, n); // gold tip caps
    if (form !== 1 && t < 0.14 && t > 0.06) return Math.abs(t - 0.1) < 0.008 ? GLD.dk : tone(GLD, n, 0.1); // gold cuff at the root, an engraved line round it
    if (cup.f(q[0], q[1], q[2]) < 0.016) {
      const [ct] = cup.at(q[0], q[1], q[2]);
      return ct > 0.08 && ct < 0.8 ? (form === 3 ? STONE.dk : EAR_IN) : R.sh;
    }
    // the outer ear: short locks running up to the squared tip (stone in form 3)
    const c0 = n[1] < -0.35 ? R.sh : dot(n, LD) > 0.6 ? R.lt : R.base;
    if (form === 3) return c0;
    const k = locks(q[0] + q[2] * 0.5, q[1], VSD, 4, 9);
    return k === 1 ? shd(R, c0) : k === 2 ? lit(R, c0) : c0;
  }, (c) => (c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh || c === GLD.dk ? METAL : 0));
  return { HS, eyeC, browC, jawP: Jp, earBase };
}

// ====================================================================== hands and guns
/** a big clawed fist round a grip through `g` along unit axis `a`; `b` = back-of-hand side */
function fistF(g: V, a: V, b: V, wrist: V) {
  const c = nrm(cross(a, b)); // around the grip
  const cdir = dot(sub(g, wrist), c) > 0 ? c : mul(c, -1); // fingers curl away from the wrist
  const P = (ka: number, kb: number, kc: number): V => add(g, add(mul(a, ka), add(mul(b, kb), mul(cdir, kc))));
  const fs: F[] = [ellF(P(0, 0.02, -0.075), [0.1, 0.1, 0.1]), capF(wrist, P(0, 0.01, -0.06), 0.09, 0.09)];
  const claws: F[] = [];
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * 0.052;
    const k0 = P(o, 0.07, -0.02), k1 = P(o, 0.075, 0.06), k2 = P(o, 0.0, 0.088), k3 = P(o, -0.06, 0.05);
    fs.push(capF(k0, k1, 0.034, 0.031), capF(k1, k2, 0.031, 0.028), capF(k2, k3, 0.028, 0.025));
    claws.push(capF(k3, P(o, -0.085, 0.015), 0.018, 0.004));
  }
  const t0 = P(-0.12, 0.05, -0.05), t1 = P(-0.12, -0.03, -0.01), t2 = P(-0.07, -0.07, 0.02);
  fs.push(capF(t0, t1, 0.036, 0.03), capF(t1, t2, 0.03, 0.026));
  claws.push(capF(t2, P(-0.04, -0.09, 0.03), 0.017, 0.004));
  return { f: Un(0.025, fs), claw: Un(0.0, claws) };
}
/** a long revolver on its own part: barrel along F (rest: down), sights along U, grip centre at g
 *  (the fist wraps the grip; the frame and cylinder sit in front of it); returns the muzzle */
function revolverInto(s: Sc, g: V, F0: V, U0: V, o: { gold: boolean; L: number }) {
  const Fd = nrm(F0), Ud = nrm(sub(U0, mul(Fd, dot(U0, Fd)))), Rd = cross(Fd, Ud);
  const ga = nrm(add(mul(Ud, -0.94), mul(Fd, -0.34))); // grip axis, frame -> butt
  const J0 = sub(g, mul(ga, 0.11));
  const P = (f: number, u: number, r = 0): V => add(J0, add(mul(Fd, f), add(mul(Ud, u), mul(Rd, r))));
  const body = o.gold ? GLD : STL, trim = GLD;
  const grip: Ramp = o.gold ? BLK : { hi: IVORY.hi, lt: IVORY.hi, base: IVORY.base, sh: IVORY.sh, dk: IVORY.sh };
  const tip = P(0.3 + o.L, 0.03);
  const bx: Box = [
    [Math.min(g[0], tip[0]) - 0.3, Math.min(g[1], tip[1]) - 0.3, Math.min(g[2], tip[2]) - 0.3],
    [Math.max(g[0], tip[0]) + 0.3, Math.max(g[1], tip[1]) + 0.3, Math.max(g[2], tip[2]) + 0.3],
  ];
  // grip panels and butt cap
  rast(s, bx, capF(add(J0, mul(ga, 0.02)), add(J0, mul(ga, 0.22)), 0.044, 0.05), (_x, _y, _z, n) => tone(grip, n));
  rast(s, bx, ellF(add(J0, mul(ga, 0.235)), [0.052, 0.052, 0.052]), metal(trim), METAL);
  // frame, top strap, hammer spur, trigger and guard
  rast(s, bx, capF(P(-0.03, 0.03), P(0.13, 0.03), 0.052, 0.052), metal(body), METAL);
  rast(s, bx, capF(P(0.0, 0.085), P(0.28, 0.072), 0.02, 0.02), metal(body), METAL);
  rast(s, bx, capF(P(0.0, 0.07), P(-0.065, 0.125), 0.02, 0.011), metal(STL), METAL);
  rast(s, bx, capF(P(0.06, -0.01), P(0.045, -0.065), 0.011, 0.008), metal(STL), METAL);
  for (let i = 0; i < 9; i++) {
    const a0 = (i / 9) * Math.PI, a1 = ((i + 1) / 9) * Math.PI;
    rast(s, bx, capF(P(0.06 + Math.cos(a0) * 0.05, -0.03 - Math.sin(a0) * 0.05), P(0.06 + Math.cos(a1) * 0.05, -0.03 - Math.sin(a1) * 0.05), 0.012, 0.012), metal(body), METAL);
  }
  // fluted cylinder (gold on the steel guns)
  const cc = P(0.2, 0.02);
  rast(s, bx, capF(P(0.13, 0.02), P(0.27, 0.02), 0.068, 0.068), (x, y, z, n) => {
    const d = sub([x, y, z], cc);
    const ang = Math.atan2(dot(d, Rd), dot(d, Ud));
    return Math.cos(ang * 6) > 0.72 ? trim.sh : tone(trim, n, 0.1);
  }, METAL);
  // barrel, ejector housing, front sight, bore
  rast(s, bx, capF(P(0.27, 0.035), P(0.27 + o.L, 0.035), 0.035, 0.031), (x, y, z, n) => {
    const t = dot(sub([x, y, z], P(0.27, 0)), Fd);
    return t > o.L - 0.04 ? tone(trim, n, 0.1) : tone(body, n, 0.08);
  }, METAL);
  rast(s, bx, capF(P(0.27, -0.02), P(0.27 + o.L * 0.6, -0.015), 0.022, 0.02), metal(body), METAL);
  rast(s, bx, capF(P(0.23 + o.L, 0.07), P(0.26 + o.L, 0.08), 0.012, 0.01), metal(trim), METAL);
  carve(s, bx, capF(P(0.24 + o.L, 0.035), P(0.34 + o.L, 0.035), 0.015, 0.015));
  // grip medallions
  for (const r of [1, -1]) rast(s, bx, ellF(add(add(J0, mul(ga, 0.1)), mul(Rd, r * 0.044)), [0.02, 0.02, 0.02]), o.gold ? () => ENAMEL : metal(trim), o.gold ? VF.SOLID | VF.EMISSIVE : METAL);
  return P(0.3 + o.L, 0.035);
}

const GUN_F: V = [0.02, -1, 0.1], GUN_U: V = [0, 0.1, 1];
/** the revolver grip axis (frame -> butt) the fist wraps */
function gripAxis(): V {
  const Fd = nrm(GUN_F), Ud = nrm(sub(GUN_U, mul(Fd, dot(GUN_U, Fd))));
  return nrm(add(mul(Ud, -0.94), mul(Fd, -0.34)));
}
/** first z (from the front) where f - off <= 0 at (x, y) */
function frontZ(f: F, x: number, y: number, off: number) {
  for (let z = 1.2; z > -0.5; z -= 0.005) if (f(x, y, z) - off <= 0) return z;
  return 0;
}

// ====================================================================== garments (form 1)
const openW = (y: number) => lerp(0.11, 0.3, sstep(2.35, 3.1, y));
/** the duster's skirt panel for one side; the coat swings open at the front and frays at the hem */
function coatPanel(s: Sc, J: Fig, side: number, tail: F) {
  const y0 = 2.36, yh = 0.6, cz = -0.03;
  const radii = (y: number) => {
    const t = clamp((y0 - y) / (y0 - yh), 0, 1);
    const e = Math.pow(t, 0.85);
    return { t, rx: 0.5 + 0.48 * e, rz: 0.38 + 0.38 * e };
  };
  const fold = (a: number, t: number) => t * (0.05 * Math.sin(a * 7 + 0.6) + 0.026 * Math.sin(a * 13 + 1.9));
  const rags = side > 0 ? [1.32, 2.28, 2.96] : [-1.56, -2.12, -2.82];
  const hem = (a: number) => {
    let y = yh + 0.1 * tri((a * 5.2) / Math.PI + 0.25);
    for (const r of rags) y -= 0.17 * Math.max(0, 1 - Math.abs(wrapA(a - r)) / 0.075);
    return y;
  };
  const holes: [number, number, number, number][] = side > 0 ? [[1.95, 0.98, 0.07, 0.08], [2.62, 1.32, 0.05, 0.06]] : [[-2.42, 1.16, 0.06, 0.08], [-1.8, 0.86, 0.05, 0.06]];
  const f: F = (x, y, z) => {
    const { t, rx, rz } = radii(y);
    const a = Math.atan2(x, z - cz);
    const k = 1 + fold(a, t);
    const rn = Math.hypot(x / (rx * k), (z - cz) / (rz * k));
    return Math.abs(rn - 1) * Math.min(rx, rz) * k - 0.026;
  };
  const only = (x: number, y: number, z: number) => {
    if (x * side < -0.004) return false;
    const { t } = radii(y);
    const a = Math.atan2(x, z - cz);
    if (y > y0 || y < hem(a)) return false;
    if (Math.abs(a) < 0.42 + 0.38 * t) return false;
    if (Math.abs(wrapA(a - Math.PI)) < 0.03) return false;
    for (const [ha, hy, ra, ry] of holes) if (Math.hypot(wrapA(a - ha) / ra, (y - hy) / ry) < 1) return false;
    if (tail(x, y, z) < 0.035) return false;
    return true;
  };
  rast(s, [[side > 0 ? -0.02 : -1.15, 0.3, -0.95], [side > 0 ? 1.15 : 0.02, y0 + 0.02, 0.95]], f, (x, y, z, n) => {
    const { t, rx, rz } = radii(y);
    const a = Math.atan2(x, z - cz);
    const rn = Math.hypot(x / rx, (z - cz) / rz) / (1 + fold(a, t));
    if (rn < 0.985) return LINING;
    const ph = Math.sin(a * 7 + 0.6);
    let c = ph * t > 0.36 ? COAT.lt : ph * t < -0.32 ? COAT.sh : tone(COAT, n, -0.1);
    const hy = y - hem(a);
    if (hy < 0.018) return COAT.hi; // the worn hem
    if (hy > 0.04 && hy < 0.06) return stitch(a * 0.7, VSD) ? lit(COAT, c) : c; // the stitched hem line
    // panel seams down the skirt, each with a row of stitches beside it
    const sa = frac((a + 0.2) / 0.9);
    if (sa < 0.02) c = shd(COAT, c);
    else if (sa > 0.03 && sa < 0.05) c = stitch(y, VSD) ? lit(COAT, c) : c;
    else c = leather(COAT, c, x, y, z, n);
    const dust = sstep(hem(a) + 0.16, hem(a), y);
    if (dust > 0) c = mix(c, 0x7a5a40, dust * 0.4);
    return c;
  }, 0, only);
}

// ====================================================================== build
const memo = new Map<number, RigSpec>();
export function sethosRig(form: 1 | 2 | 3 = 1): RigSpec {
  const m = memo.get(form);
  if (m) return m;
  const spec = buildSethos(form);
  memo.set(form, spec);
  return spec;
}

/** in-game heights (to the ear tips) of the three forms */
export const SETHOS_HEIGHT = { 1: 4.8, 2: 5.9, 3: 12 } as const;

function buildSethos(form: 1 | 2 | 3): RigSpec {
  const J = figure(form === 1 ? 1 : form === 2 ? 0.55 : 0.35);
  const rb = new RBm(`sethos_${form}`, VSD);
  const R = form === 3 ? STONE : FUR;
  const furT = (n: V, b = 0) => tone(R, n, b);
  /** fur with layered locks flowing down the body; the neck carries longer tufts (form 3 is stone) */
  const furX = (x: number, y: number, z: number, n: V, b = 0) => {
    const c = tone(R, n, b);
    if (form === 3) return c;
    const [a, v] = faceUV(x, y, z, n);
    const k = y > J.NB[1] - 0.25 && y < J.N[1] + 0.1 && Math.abs(x) < 0.45 ? locks(a, v, VSD, 6, 14) : locks(a, v, VSD, 5, 11);
    return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
  };
  // ---------------------------------------------------------------- pelvis + torso (fur bodies)
  const pel = rb.pm('pelvis', undefined, J.P);
  const tor = rb.pm('torso', 'pelvis', J.W);
  const TF = torsoF(J), PF = pelvisF(J);
  const tail = loft([[0, 2.1, -0.28], [0, 2.0, -0.6], [0, 2.18, -0.95], [0, 2.55, -1.14], [0, 2.92, -1.2]], (t) => lerp(0.095, 0.055, t), (t) => lerp(0.095, 0.055, t), { n: 2 });
  rast(tor, [[-1.0, 2.1, -0.7], [1.0, J.N[1] + 0.1, 0.85]], TF, (x, y, z, n) => furX(x, y, z, n, -0.16));
  rast(pel, [[-0.7, 1.6, -0.6], [0.7, 2.4, 0.5]], PF, (x, y, z, n) => furX(x, y, z, n, -0.06));
  const head = buildHead(rb, J, form);
  // ---------------------------------------------------------------- arms
  const arm = rb.pm('arm_l', 'torso', J.S);
  const fore = rb.pm('fore_l', 'arm_l', J.E);
  const AF = armF(J), FF = foreF(J, J.E, J.Wr);
  const armBox: Box = [add(J.S, [-0.4, -1.0, -0.45]), add(J.S, [0.45, 0.35, 0.45])];
  const foreBox: Box = [add(J.E, [-0.35, -1.0, -0.4]), add(J.E, [0.35, 0.25, 0.6])];
  rast(arm, armBox, AF, (x, y, z, n) => furX(x, y, z, n));
  rast(fore, foreBox, FF, (x, y, z, n) => furX(x, y, z, n, -0.04));
  const gripA = gripAxis();
  const fist = fistF(J.Hd, gripA, [1, 0, 0.05], J.Wr);
  if (form !== 3) {
    rast(fore, foreBox, fist.f, (_x, _y, _z, n) => furT(n, -0.06));
    rast(fore, foreBox, fist.claw, (_x, _y, _z, n) => (n[1] > 0.3 ? BLK.lt : NOSE));
  }
  // ---------------------------------------------------------------- legs
  let thigh: Sc | null = null, shin: Sc | null = null;
  if (form !== 3) {
    thigh = rb.pm('thigh_l', 'pelvis', J.H);
    shin = rb.pm('shin_l', 'thigh_l', J.K);
    rast(thigh, [add(J.H, [-0.4, -1.05, -0.4]), add(J.H, [0.4, 0.3, 0.45])], thighF(J), (x, y, z, n) => furX(x, y, z, n, -0.06));
    rast(shin, [add(J.K, [-0.35, -1.1, -0.45]), add(J.K, [0.4, 0.25, 0.75])], shinF(J), (x, y, z, n) => furX(x, y, z, n, -0.1));
  }
  // ---------------------------------------------------------------- tail (forms 1-2): the Set animal's stiff forked tail
  let tl: Sc | null = null;
  if (form !== 3) {
    tl = rb.pm('tail', 'pelvis', [0, 2.1, -0.28]);
    const tbx: Box = [[-0.35, 1.8, -1.45], [0.35, 3.4, -0.1]];
    rast(tl, tbx, tail.f, (x, y, z, n) => {
      const [t] = tail.at(x, y, z);
      if (form === 2 && (Math.abs(t - 0.35) < 0.03 || Math.abs(t - 0.6) < 0.03 || Math.abs(t - 0.82) < 0.025)) return Math.abs(frac(t / 0.25 + 0.6) - 0.5) < 0.04 ? GLD.dk : hgold(tone(GLD, n, 0.1), x, y, z, n);
      return t > 0.8 && form === 1 ? mix(furX(x, y, z, n, -0.05), NOSE, sstep(0.8, 0.97, t)) : furX(x, y, z, n, -0.05);
    }, (c) => (c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh ? METAL : 0));
    for (const s of [1, -1]) {
      const a: V = [0, 2.88, -1.2], m: V = [s * 0.1, 3.06, -1.23], b: V = [s * 0.15, 3.24, -1.25];
      const prong = Un(0.02, [capF(a, m, 0.06, 0.04), capF(m, b, 0.04, 0.01)]);
      rast(tl, tbx, prong, (_x, _y, _z, n) => (form === 2 ? tone(GLD, n, 0.1) : tone(BLK, n)), form === 2 ? METAL : 0);
    }
  }

  // ================================================================ FORM 1: the outlaw god
  if (form === 1) {
    const neck = neckF(J);
    const coatRegion = (x: number, y: number, z: number) => {
      if (z > J.C[2] - 0.04 && Math.abs(x) < openW(y)) return false;
      if (y > J.NB[1] - 0.1 && neck(x, y, z) < 0.09) return false;
      return y < J.S[1] + 0.14;
    };
    const shell = (f: F, out: number, inn: number): F => (x, y, z) => {
      const d = f(x, y, z);
      return Math.max(d - out, -d - inn);
    };
    const tb: Box = [[-1.1, 2.1, -0.8], [1.1, 3.6, 0.85]];
    // coat body over the torso; the lapels stand proud and catch the light
    rast(tor, tb, shell(TF, 0.05, 0.03), (x, y, z, n) => {
      const c = tone(COAT, n, -0.05);
      // a yoke seam across the back and the shoulder seams, stitched
      if (z < 0 && Math.abs(y - (J.S[1] - 0.22)) < 0.012) return shd(COAT, c);
      if (z < 0 && Math.abs(y - (J.S[1] - 0.25)) < 0.011) return stitch(x, VSD) ? lit(COAT, c) : c;
      return leather(COAT, c, x, y, z, n);
    }, 0, coatRegion);
    rast(tor, tb, shell(TF, 0.078, -0.02), (x, y, z, n) => {
      if (Math.abs(x) < openW(y) + 0.016) return COAT.hi; // the worn edge of the lapel
      const c = tone(COAT, n, 0.35);
      return Math.abs(Math.abs(x) - openW(y) - 0.04) < 0.011 ? (stitch(y, VSD) ? COAT.hi : c) : leather(COAT, c, x, y, z, n);
    }, 0, (x, y, z) => z > J.C[2] && Math.abs(x) > openW(y) && Math.abs(x) < openW(y) + 0.085 && y > 2.45 && y < J.S[1] + 0.04 && neck(x, y, z) > 0.09);
    // a bandolier across the bare chest, brass rounds in its loops
    const b0: V = [0.36, 3.1, 0], b1: V = [-0.3, 2.34, 0];
    const bd = nrm(sub(b1, b0)), bp: V = [-bd[1], bd[0], 0];
    const bandD = (x: number, y: number) => Math.abs((x - b0[0]) * bp[0] + (y - b0[1]) * bp[1]);
    const inOpen = (x: number, y: number, z: number) => z > J.C[2] - 0.02 && Math.abs(x) < openW(y) + 0.012;
    rast(tor, tb, shell(TF, 0.062, -0.01), (x, y, z, n) => {
      const c = tone(BELT, n);
      const e = bandD(x, y);
      if (e > 0.036 && e < 0.047) return stitch(x * bp[1] - y * bp[0], VSD) ? lit(BELT, c) : c; // stitched edges
      return leather(BELT, c, x, y, z, n);
    }, 0, (x, y, z) => bandD(x, y) < 0.05 && inOpen(x, y, z));
    for (let k = 1; k < 18; k++) {
      const c = add(b0, mul(bd, k * 0.058));
      if (Math.abs(c[0]) > openW(c[1]) - 0.01) continue;
      const cz = frontZ(TF, c[0], c[1], 0.062) + 0.006;
      const p0: V = [c[0] - bp[0] * 0.03, c[1] - bp[1] * 0.03, cz], p1: V = [c[0] + bp[0] * 0.03, c[1] + bp[1] * 0.03, cz];
      rast(tor, boxAround(c, [0.08, 0.08, 1.2]), capF(p0, p1, 0.016, 0.014), (_x, _y, _z, n) => (n[1] > 0.3 ? GLD.lt : GLD.base), METAL);
    }
    // a fitted mantle over the shoulders, its hem frayed into tongues and standing off the arm
    const capBase = Un(0.06, [TF, ellF(add(J.S, [0.03, 0.02, 0]), [0.17, 0.16, 0.18]), ellF(add(fx(J.S, -1), [-0.03, 0.02, 0]), [0.17, 0.16, 0.18])]);
    const capHem = (a: number) => J.S[1] - 0.27 + 0.07 * tri((a * 5.2) / Math.PI + 0.1) - 0.09 * Math.max(0, 1 - Math.abs(wrapA(a - 2.4)) / 0.09) - 0.07 * Math.max(0, 1 - Math.abs(wrapA(a + 1.7)) / 0.08);
    const yS = J.S[1] + 0.01;
    const capD: F = (x, y, z) => (y >= yS ? capBase(x, y, z) - 0.05 : capBase(x, yS, z) - 0.05 - 0.08 * (yS - y));
    rast(tor, [[-1.3, J.S[1] - 0.5, -0.85], [1.3, J.S[1] + 0.3, 0.85]], (x, y, z) => {
      const d = capD(x, y, z);
      return Math.max(d, -d - 0.036);
    }, (x, y, z, n) => {
      const c = n[1] > 0.6 ? COAT.lt : tone(COAT, n, -0.05);
      const hy = y - capHem(Math.atan2(x, z));
      if (hy < 0.02) return COAT.hi; // the worn hem
      if (hy > 0.035 && hy < 0.056) return stitch(Math.atan2(x, z) * 0.8, VSD) ? lit(COAT, c) : c; // a stitched hem line
      return leather(COAT, c, x, y, z, n);
    }, 0, (x, y, z) => {
      const a = Math.atan2(x, z);
      if (y < capHem(a) || y > J.S[1] + 0.16) return false;
      if (z > J.C[2] - 0.05 && Math.abs(x) < openW(y) + 0.03) return false;
      if (neck(x, y, z) < 0.1) return false;
      return true;
    });
    // a short standing collar behind the neck, lined in crimson
    const c0 = add(J.NB, [0, -0.06, -0.05]), c1 = add(c0, [0, 0.3, 0.06]);
    const ax = sub(c1, c0), aL = Math.hypot(ax[0], ax[1], ax[2]);
    const colR = (t: number) => 0.3 + 0.08 * t;
    const colT = (x: number, y: number, z: number) => {
      const p = sub([x, y, z], c0);
      const t = clamp(dot(p, ax) / (aL * aL), 0, 1);
      return { t, r: Math.hypot(...sub(p, mul(ax, t))), a: Math.abs(Math.atan2(p[0], p[2])), tr: dot(p, ax) / (aL * aL) };
    };
    rast(tor, [add(c0, [-0.6, -0.1, -0.6]), add(c1, [0.6, 0.2, 0.6])], (x, y, z) => {
      const { t, r } = colT(x, y, z);
      return Math.abs(r - colR(t)) - 0.02;
    }, (x, y, z, n) => (colT(x, y, z).r < colR(colT(x, y, z).t) ? LINING : leather(COAT, tone(COAT, n, 0.05), x, y, z, n)), 0, (x, y, z) => {
      const { tr, a } = colT(x, y, z);
      return tr >= 0 && a > 1.0 && tr < 0.55 + 0.45 * sstep(1.2, 2.8, a);
    });
    // sleeves with soft fold rings and turned-back cuffs; the clawed hands stay bare
    const aAx = sub(J.E, J.S), aL2 = dot(aAx, aAx);
    rast(arm, armBox, (x, y, z) => {
      const t = dot(sub([x, y, z], J.S), aAx) / aL2;
      const d = AF(x, y, z);
      return Math.max(d - 0.034 - 0.012 * Math.max(0, Math.sin(t * Math.PI * 5)), -d - 0.03);
    }, (x, y, z, n) => leather(COAT, tone(COAT, n, -0.05), x, y, z, n));
    const sl = (x: number, y: number, z: number) => clamp(dot(sub([x, y, z], J.E), sub(J.Wr, J.E)) / dot(sub(J.Wr, J.E), sub(J.Wr, J.E)), -1, 2);
    rast(fore, foreBox, (x, y, z) => {
      const t = sl(x, y, z);
      const d = FF(x, y, z);
      return Math.max(d - (t > 0.6 ? 0.062 : 0.036 + 0.012 * Math.max(0, Math.sin(t * Math.PI * 4))), -d - 0.03);
    }, (x, y, z, n) => {
      const t = sl(x, y, z);
      if (t > 0.6) return Math.abs(t - 0.66) < 0.02 ? (stitch(Math.atan2(z - J.Wr[2], x - J.Wr[0]) * 0.15, VSD) ? COAT.hi : tone(COAT, n, 0.3)) : t > 0.77 ? COAT.hi : tone(COAT, n, 0.3); // the turned cuff, stitched, its edge worn
      return leather(COAT, tone(COAT, n, -0.05), x, y, z, n);
    }, 0, (x, y, z) => sl(x, y, z) < 0.8);
    // the duster's skirt panels
    const cl = rb.pm('coat_l', 'pelvis', [0.32, 2.3, -0.02]);
    coatPanel(cl, J, 1, tail.f);
    // crossed gun belts with brass cartridges, buckles and empty holsters
    for (const [k, dy] of [[1, 0.1], [-1, -0.1]] as [number, number][]) {
      const band = (x: number, y: number) => Math.abs(y - (2.1 + dy * 0.0 + k * 0.1 * (x / 0.42))) < 0.045;
      rast(pel, [[-0.7, 1.8, -0.6], [0.7, 2.4, 0.6]], (x, y, z) => PF(x, y, z) - 0.07 - (k > 0 ? 0.0 : 0.022), (x, y, z, n) => {
        const yc = 2.1 + k * 0.1 * (x / 0.42);
        if (z > 0.1 && Math.abs(x) > 0.1 && Math.abs(x) < 0.4 && Math.abs(y - yc) < 0.022 && frac(x / 0.046) < 0.45) return n[1] > 0 ? GLD.lt : GLD.base;
        const c = tone(BELT, n);
        if (Math.abs(Math.abs(y - yc) - 0.034) < 0.008) return stitch(Math.atan2(x, z) * 0.45, VSD) ? lit(BELT, c) : c; // stitched edges
        return leather(BELT, c, x, y, z, n);
      }, (c) => (c === GLD.lt || c === GLD.base ? METAL : 0), (x, y, z) => band(x, y) && PF(x, y, z) > 0.01);
      const by = 2.1 + 0.1 * (0.07 / 0.42);
      const bk: V = [k * 0.075, by, frontZ(PF, k * 0.075, by, 0.07 + (k > 0 ? 0 : 0.022)) + 0.02];
      rast(pel, boxAround(bk, 0.12), boxF(bk, [0.055, 0.05, 0.03], 0.015), (x, y, _z, n) => (Math.max(Math.abs(x - bk[0]) - 0.035, Math.abs(y - bk[1]) - 0.03) > 0 && Math.max(Math.abs(x - bk[0]) - 0.045, Math.abs(y - bk[1]) - 0.04) < 0 ? GLD.dk : tone(GLD, n, 0.15)), METAL);
    }
    // trousers over the hips under the belts
    rast(pel, [[-0.7, 1.6, -0.6], [0.7, 2.25, 0.6]], (x, y, z) => PF(x, y, z) - 0.035, (x, y, z, n) => cloth(tone(TROU, n), x, y, z, n), 0, (x, y, z) => y < 2.17 && PF(x, y, z) > -0.02);
    // the wanted poster of the hero, tucked under the belt
    const pc: V = [0.16, 1.98, 0.0];
    const pz = frontZ(PF, pc[0], pc[1], 0.09) + 0.015;
    const pr: V = [0.1, 0.25, -0.08];
    const pl = toLocal([pc[0], pc[1], pz], pr);
    rast(pel, boxAround([pc[0], pc[1], pz], 0.3), (x, y, z) => {
      const q = pl(x, y, z);
      const torn = q[0] > 0.08 && q[1] < -0.1 && q[0] - 0.08 > -0.1 - q[1] ? 1 : -1;
      return Math.max(Math.abs(q[0]) - 0.12, Math.abs(q[1]) - 0.15, Math.abs(q[2]) - 0.012, torn * 0.01);
    }, (x, y, z) => {
      const q = pl(x, y, z);
      if (q[2] < 0) return 0xcbb58a;
      if (q[1] > 0.085 && q[1] < 0.12 && Math.abs(q[0]) < 0.09) return 0x3a2618; // WANTED
      if (q[1] > -0.06 && q[1] < 0.06 && Math.abs(q[0]) < 0.06) return Math.abs(q[0]) < 0.035 && q[1] > -0.02 ? 0xe9dbbb : 0x4a3424; // the skull portrait
      if (q[1] < -0.085 && q[1] > -0.11 && Math.abs(q[0]) < 0.08) return 0x7a1a12; // the price
      return 0xe4d3a8;
    });
    // trousers and tall boots with gold-tipped toes and spurs
    if (thigh && shin) {
      const THF = thighF(J), SHF = shinF(J), FT = footF(J);
      const TR = TROU;
      rast(thigh, [add(J.H, [-0.42, -1.05, -0.42]), add(J.H, [0.42, 0.3, 0.45])], (x, y, z) => THF(x, y, z) - 0.035, (x, y, z, n) => cloth(tone(TR, n), x, y, z, n), 0, (x, y, z) => THF(x, y, z) > -0.02);
      const bootTop = lerp(J.K[1], J.A[1], 0.22);
      rast(shin, [add(J.K, [-0.4, -1.1, -0.45]), add(J.K, [0.42, 0.25, 0.75])], (x, y, z) => SHF(x, y, z) - 0.03, (x, y, z, n) => cloth(tone(TR, n), x, y, z, n), 0, (x, y, z) => y > bootTop - 0.05 && SHF(x, y, z) > -0.02);
      const shaft = capF(add(J.A, [0, 0.02, -0.02]), [lerp(J.K[0], J.A[0], 0.22), bootTop, lerp(J.K[2], J.A[2], 0.22)], 0.13, 0.175);
      const bootF = Un(0.05, [shaft, FT]);
      const heel = boxF([J.A[0], 0.05, J.A[2] - 0.08], [0.075, 0.05, 0.06], 0.012, [-0.15, 0.14, 0]);
      rast(shin, [[J.A[0] - 0.3, -0.01, J.A[2] - 0.35], [J.A[0] + 0.3, bootTop + 0.06, J.A[2] + 0.7]], (x, y, z) => Math.min(bootF(x, y, z), heel(x, y, z)), (x, y, z, n) => {
        if (y < 0.03) return BLK.dk;
        if (y > bootTop - 0.05) return y > bootTop - 0.03 ? BLK.hi : tone(BLK, n, 0.3); // the worn top edge
        if (z - J.A[2] > 0.42) return hgold(tone(GLD, n, 0.15), x, y, z, n);
        const c = tone(BLK, n, -0.02);
        if (y < 0.06) return stitch(z + x, VSD) ? lit(BLK, c) : c; // the stitched welt
        if (Math.abs(x - J.A[0]) < 0.011 && z > J.A[2]) return shd(BLK, c); // the front seam
        return leather(BLK, c, x, y, z, n);
      }, (c) => (c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh ? METAL : 0), (x, y) => {
        // scalloped shaft top: dips at the sides, pulls front and back
        const cx = lerp(J.K[0], J.A[0], 0.22);
        return y < bootTop - 0.07 * sstep(0.05, 0.13, Math.abs(x - cx));
      });
      // spur: strap ring, shank and a star rowel
      const sp: V = [J.A[0], 0.12, J.A[2] - 0.2];
      rast(shin, boxAround(sp, 0.2), capF(add(sp, [0, 0, 0.08]), sp, 0.016, 0.014), metal(GLD), METAL);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        rast(shin, boxAround(sp, 0.12), capF(sp, add(sp, [0, Math.sin(a) * 0.065, Math.cos(a) * 0.065 - 0.02]), 0.014, 0.004), metal(GLD), METAL);
      }
      const strap: F = (x, y, z) => Math.max(Math.abs(Math.hypot((x - J.A[0]) / 0.14, (z - J.A[2] + 0.02) / 0.16) - 1) * 0.14 - 0.012, Math.abs(y - 0.13) - 0.022);
      rast(shin, boxAround([J.A[0], 0.13, J.A[2]], 0.25), strap, metal(GLD), METAL, (_x, _y, z) => z < J.A[2] + 0.06);
    }
  }

  // ================================================================ FORM 2: the warlord
  if (form === 2) {
    const neck = neckF(J);
    const isGold = (c: number) => c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh || c === GLD.dk;
    const isLac = (c: number) => c === LAC.hi || c === LAC.lt || c === LAC.base || c === LAC.sh || c === LAC.dk;
    const gfl = (c: number) => (isGold(c) || isLac(c) ? METAL : c === ENAMEL ? VF.SOLID | VF.EMISSIVE : 0);
    // muscle cuirass: a few clean plates with black lacquer seams and a carnelian at the sternum
    const cuirassRegion = (x: number, y: number, z: number) => {
      if (y > J.S[1] - 0.02 || y < 2.22) return false;
      if (neck(x, y, z) < 0.06) return false;
      if (Math.abs(x) > 0.44 && y > 2.78) return false;
      return true;
    };
    rast(tor, [[-1.0, 2.1, -0.75], [1.0, 3.5, 0.85]], (x, y, z) => TF(x, y, z) - 0.05, (x, y, z, n) => {
      if (TF(x, y, z) < -0.025) return null;
      const edge = y > J.S[1] - 0.06 || y < 2.27 || (Math.abs(x) > 0.4 && y > 2.74) || neck(x, y, z) < 0.09;
      if (edge) return frac((x + y + z) / (2 * VSD)) < 0.5 ? tone(GLD, n, -0.25) : GLD.sh; // a darker roped rim round every edge
      if (Math.abs(x) < 0.012 && z > 0) return GLD.dk; // centre seam
      const pecY = 2.82 - 0.16 * Math.pow(Math.abs(x) / 0.4, 2);
      if (z > 0.1 && Math.abs(y - pecY) < 0.014) return GLD.dk;
      if (z > 0.1 && Math.abs(y - pecY + 0.045) < 0.009) return GLD.sh; // a second engraved line under the pectorals
      if (z > 0.1 && y < 2.68 && Math.abs(y - 2.48) < 0.012) return GLD.dk; // belly lame
      // a band of engraved hieroglyphs round the waist, between the rim and the belly lame
      if (y > 2.285 && y < 2.47 && glyphBand(Math.atan2(x, z) * 0.42 + 2, y - 2.285, VSD)) return GLD.dk;
      return hgold(tone(GLD, n, 0.12), x, y, z, n);
    }, gfl, cuirassRegion);
    const gem: V = [0, 2.93, frontZ(TF, 0, 2.93, 0.05) + 0.01];
    rast(tor, boxAround(gem, 0.12), ellF(gem, [0.075, 0.09, 0.03]), (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
    rast(tor, boxAround(gem, 0.12), ellF(add(gem, [0, 0, 0.014]), [0.05, 0.065, 0.026]), (_x, _y, _z, n) => (n[1] > 0.4 && n[0] < 0 ? 0xff7a5a : ENAMEL), VF.SOLID | VF.EMISSIVE);
    // gold collar band at the neck
    rast(tor, [add(J.NB, [-0.5, -0.3, -0.5]), add(J.NB, [0.5, 0.2, 0.6])], (x, y, z) => neck(x, y, z) - 0.035, (x, y, z, n) => (Math.abs(y - (J.NB[1] - 0.06)) < 0.012 ? BLK.base : y < J.NB[1] - 0.075 && glyphBand(Math.atan2(x, z) * 0.3 + 3, y - (J.NB[1] - 0.165), VSD, 2) ? GLD.dk : hgold(tone(GLD, n, 0.12), x, y, z, n)), gfl, (x, y, z) => y < J.NB[1] && y > J.NB[1] - 0.16 && TF(x, y, z) > -0.02);
    // layered pauldrons: three angular lacquer lames with gold rims, the top one sweeping up
    const lames: [V, V, V][] = [
      [add(J.S, [0.14, -0.2, 0]), [0.26, 0.13, 0.25], [0, 0, -0.5]],
      [add(J.S, [0.12, -0.07, 0]), [0.28, 0.14, 0.27], [0, 0, -0.3]],
      [add(J.S, [0.08, 0.07, 0]), [0.3, 0.15, 0.29], [0, 0, 0.1]],
    ];
    for (const [c, h, rot] of lames) {
      const pl = toLocal(c, rot);
      const pb = boxF(c, h, 0.11, rot);
      rast(arm, [add(c, [-0.5, -0.4, -0.5]), add(c, [0.5, 0.4, 0.5])], (x, y, z) => {
        const d = pb(x, y, z);
        return Math.max(d, -d - 0.045);
      }, (x, y, z, n) => {
        const q = pl(x, y, z);
        if (q[1] < -h[1] * 0.15) return Math.abs(q[1] + h[1] * 0.27) < 0.01 ? GLD.dk : tone(GLD, n, 0.25); // gold rim along the lower edge, engraved
        // the lacquer in lamellae: rows of small laced plates, a lit edge on each
        const c = tone(LAC, n, 0.1);
        const row = Math.floor(q[1] / 0.07), fa = frac(q[0] / 0.06 + (row & 1) * 0.5), fb = frac(q[1] / 0.07);
        return fb < 0.16 || fa < 0.17 ? shd(LAC, c) : fb > 0.8 ? soft(c, 2) : c;
      }, gfl, (x, y, z) => {
        const q = pl(x, y, z);
        return q[1] > -h[1] * 0.42 && q[0] > -h[0] * 0.55;
      });
    }
    // gold armband on the bare biceps, vambraces on the forearms
    const armAx = sub(J.E, J.S);
    rast(arm, armBox, (x, y, z) => AF(x, y, z) - 0.03, (x, y, z, n) => {
      const t = dot(sub([x, y, z], J.S), armAx) / dot(armAx, armAx);
      return Math.abs(t - 0.62) < 0.012 ? BLK.base : Math.abs(t - 0.62) < 0.035 && frac(Math.atan2(z - J.E[2], x - J.E[0]) * 4) < 0.25 ? GLD.dk : hgold(tone(GLD, n, 0.12), x, y, z, n);
    }, gfl, (x, y, z) => {
      const t = dot(sub([x, y, z], J.S), armAx) / dot(armAx, armAx);
      return t > 0.56 && t < 0.68 && AF(x, y, z) > -0.01;
    });
    const fAx = sub(J.Wr, J.E);
    rast(fore, foreBox, (x, y, z) => FF(x, y, z) - 0.04, (x, y, z, n) => {
      const t = dot(sub([x, y, z], J.E), fAx) / dot(fAx, fAx);
      if (t < 0.3 || t > 0.84 || Math.abs(t - 0.57) < 0.012) return BLK.base;
      // the vambrace: engraved chevrons above the black band, hammered below
      if (t < 0.57) return frac((t - 0.3) / 0.06 + Math.abs(Math.atan2(z - J.Wr[2], x - J.Wr[0])) * 0.3) < 0.18 ? GLD.dk : tone(GLD, n, 0.12);
      return hgold(tone(GLD, n, 0.12), x, y, z, n);
    }, gfl, (x, y, z) => {
      const t = dot(sub([x, y, z], J.E), fAx) / dot(fAx, fAx);
      return t > 0.26 && t < 0.88 && FF(x, y, z) > -0.01;
    });
    // black sash belt with a gold buckle; pleated kilt; gold royal apron
    rast(pel, [[-0.7, 1.9, -0.6], [0.7, 2.45, 0.6]], (x, y, z) => PF(x, y, z) - 0.065, (x, y, z, n) => cloth(tone(BLK, n), x, y, z, n), 0, (x, y, z) => Math.abs(y - 2.2) < 0.07 && PF(x, y, z) > 0.0);
    const bk: V = [0, 2.2, 0.36];
    rast(pel, boxAround(bk, 0.14), boxF(bk, [0.075, 0.07, 0.035], 0.02), (x, y, _z, n) => (Math.abs(Math.max(Math.abs(x - bk[0]) - 0.075, Math.abs(y - bk[1]) - 0.07) + 0.022) < 0.009 ? GLD.dk : tone(GLD, n, 0.15)), METAL);
    rast(pel, boxAround(add(bk, [0, 0, 0.03]), 0.08), ellF(add(bk, [0, 0, 0.03]), [0.035, 0.035, 0.02]), () => ENAMEL, VF.SOLID | VF.EMISSIVE);
    const kTop = 2.15, kBot = 1.36;
    const kilt: F = (x, y, z) => {
      const t = clamp((kTop - y) / (kTop - kBot), 0, 1);
      const rx = 0.5 + 0.2 * t, rz = 0.38 + 0.16 * t;
      const rn = Math.hypot(x / rx, (z + 0.02) / rz);
      return Math.abs(rn - 1) * rz - 0.025;
    };
    rast(pel, [[-0.85, kBot - 0.02, -0.7], [0.85, kTop + 0.02, 0.7]], kilt, (x, _y, z, n) => {
      const a = Math.atan2(x, z + 0.02);
      // linen pleats: a lit fold and a shadowed fold, a fine weave across them
      const f = frac((a * 22) / Math.PI);
      const c = f < 0.5 ? tone(BLK, n, 0.15) : tone(BLK, n, -0.12);
      return f < 0.08 ? BLK.dk : soft(c, frac(_y / (4 * VSD)) < 0.25 ? 1 : 0);
    }, 0, (_x, y) => y < kTop && y > kBot);
    const apron: F = (x, y, z) => {
      const t = clamp((2.12 - y) / 0.62, 0, 1);
      const w = lerp(0.15, 0.22, t);
      const zf = 0.42 + 0.08 * t;
      return Math.max(Math.abs(x) - w, Math.abs(z - zf) - 0.02, y - 2.12, 1.48 - y);
    };
    rast(pel, [[-0.3, 1.45, 0.3], [0.3, 2.15, 0.6]], apron, (x, y, z, n) => {
      if (Math.abs(y - 1.62) < 0.012 || Math.abs(y - 1.82) < 0.012 || Math.abs(Math.abs(x) - lerp(0.15, 0.22, (2.12 - y) / 0.62)) < 0.02) return BLK.base;
      // the royal apron: a column of glyphs down the middle, hammered gold beside it
      if (y > 1.83 && Math.abs(x) < 0.074) return glyphCol(2.11 - y, x + 0.073, VSD, 5) ? GLD.dk : tone(GLD, n, 0.1);
      return hgold(tone(GLD, n, 0.1), x, y, z, n);
    }, gfl);
    // gold greaves with knee cops, armoured feet with black claws
    if (thigh && shin) {
      const SHF = shinF(J), FT = footF(J, { claws: true });
      rast(shin, [add(J.K, [-0.42, -1.1, -0.45]), add(J.K, [0.42, 0.25, 0.75])], (x, y, z) => SHF(x, y, z) - 0.04, (x, y, z, n) => {
        if (y > J.K[1] - 0.13 || y < J.A[1] + 0.12) return Math.abs(y - J.K[1] + 0.15) < 0.012 || Math.abs(y - J.A[1] - 0.14) < 0.012 ? GLD.dk : hgold(tone(GLD, n, 0.15), x, y, z, n);
        const c = tone(LAC, n, 0.05);
        return frac((y - J.A[1]) / 0.07) < 0.16 ? shd(LAC, c) : frac(x / 0.06 + Math.floor((y - J.A[1]) / 0.07) * 0.5) < 0.17 ? shd(LAC, c) : c; // laced lamellae
      }, gfl, (x, y, z) => z > lerp(J.K[2], J.A[2], (J.K[1] - y) / (J.K[1] - J.A[1])) - 0.06 && y > J.A[1] + 0.06 && SHF(x, y, z) > -0.02);
      rast(shin, boxAround(add(J.K, [0, 0, 0.12]), 0.2), ellF(add(J.K, [0, 0.02, 0.13]), [0.13, 0.12, 0.08]), (x, y, z, n) => (Math.abs(Math.hypot(x - J.K[0], y - J.K[1] - 0.02) - 0.07) < 0.01 ? GLD.dk : hgold(tone(GLD, n, 0.15), x, y, z, n)), METAL);
      rast(shin, [[J.A[0] - 0.3, -0.01, J.A[2] - 0.35], [J.A[0] + 0.3, 0.4, J.A[2] + 0.75]], Un(0.04, [FT, capF(add(J.A, [0, 0.0, -0.02]), add(J.A, [0, 0.16, 0]), 0.12, 0.11)]), (x, y, z, n) => (y < 0.025 ? BLK.dk : z - J.A[2] > 0.36 ? NOSE : hgold(tone(GLD, n, 0.05), x, y, z, n)), gfl);
    }
  }

  // ================================================================ FORM 3: the storm god
  let staffTop: V | null = null;
  if (form === 3) {
    const neck = neckF(J);
    const isGold = (c: number) => c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh || c === GLD.dk;
    const gfl = (c: number) => (isGold(c) ? METAL : 0);
    // broad gold collar: clean bands of gold and black on the chest and shoulders
    rast(tor, [[-1.1, 2.6, -0.7], [1.1, 3.6, 0.85]], (x, y, z) => TF(x, y, z) - 0.045, (x, y, z, n) => {
      const r = Math.hypot(x * 0.8, (y - J.NB[1]) * 1.2);
      const band = Math.floor((r - 0.2) / 0.075);
      // the broad collar: gold rows hammered and beaded, black rows with gold inlaid dashes
      if (band % 2 === 1) return frac(Math.atan2(x, y - J.NB[1]) * 7) < 0.2 ? GLD.sh : BLK.base;
      return frac(Math.atan2(x, y - J.NB[1]) * 9) < 0.12 ? GLD.dk : hgold(tone(GLD, n, 0.12), x, y, z, n);
    }, gfl, (x, y, z) => {
      const r = Math.hypot(x * 0.8, (y - J.NB[1]) * 1.2);
      return r > 0.2 && r < 0.5 && y < J.NB[1] + 0.02 && neck(x, y, z) > 0.0 && TF(x, y, z) > -0.02;
    });
    // gold armbands and bracers
    const armAx = sub(J.E, J.S);
    rast(arm, armBox, (x, y, z) => AF(x, y, z) - 0.035, (x, y, z, n) => hgold(tone(GLD, n, 0.12), x, y, z, n), gfl, (x, y, z) => {
      const t = dot(sub([x, y, z], J.S), armAx) / dot(armAx, armAx);
      return t > 0.55 && t < 0.68 && AF(x, y, z) > -0.01;
    });
    const fAx = sub(J.Wr, J.E);
    rast(fore, foreBox, (x, y, z) => FF(x, y, z) - 0.04, (x, y, z, n) => {
      const t = dot(sub([x, y, z], J.E), fAx) / dot(fAx, fAx);
      return Math.abs(t - 0.6) < 0.015 ? BLK.base : Math.abs(t - 0.6) < 0.04 ? GLD.dk : hgold(tone(GLD, n, 0.12), x, y, z, n);
    }, gfl, (x, y, z) => {
      const t = dot(sub([x, y, z], J.E), fAx) / dot(fAx, fAx);
      return t > 0.45 && t < 0.85 && FF(x, y, z) > -0.01;
    });
    // the left hand: open, claws spread
    const hd = J.Hd;
    rast(fore, foreBox, ellF(add(hd, [0, 0.06, 0.0]), [0.07, 0.12, 0.1]), (_x, _y, _z, n) => furT(n, -0.06));
    for (let i = 0; i < 4; i++) {
      const zo = (i - 1.5) * 0.055;
      const k0: V = add(hd, [0, -0.02, zo]), k1: V = add(hd, [-0.02, -0.14, zo * 1.5]), k2: V = add(hd, [-0.06, -0.22, zo * 1.7]);
      rast(fore, foreBox, Un(0.02, [capF(k0, k1, 0.032, 0.027), capF(k1, k2, 0.027, 0.022)]), (_x, _y, _z, n) => furT(n, -0.06));
      rast(fore, foreBox, capF(k2, add(k2, [-0.05, -0.06, zo * 0.2]), 0.02, 0.004), () => NOSE);
    }
    // the right arm: forearm raised forward, the fist round the was-sceptre
    const armR = rb.pm('arm_r', 'torso', fx(J.S, -1));
    const Er = fx(J.E, -1);
    const Wrr: V = add(Er, [-0.02, -0.18, 0.56]), Hdr: V = add(Er, [-0.02, -0.2, 0.68]);
    const foreR = rb.pm('fore_r', 'arm_r', Er);
    arm.m.forEach((x, y, z, c, f) => armR.m.set(-1 - x, y, z, c, f));
    const FFr = foreF(J, Er, Wrr);
    const fbR: Box = [add(Er, [-0.35, -0.5, -0.3]), add(Er, [0.35, 0.3, 1.0])];
    rast(foreR, fbR, FFr, (_x, _y, _z, n) => furT(n, -0.04));
    const fr = fistF(Hdr, [0, 1, 0], [-1, 0, 0], Wrr);
    rast(foreR, fbR, fr.f, (_x, _y, _z, n) => furT(n, -0.06));
    rast(foreR, fbR, fr.claw, () => NOSE);
    const fAxR = sub(Wrr, Er);
    rast(foreR, fbR, (x, y, z) => FFr(x, y, z) - 0.04, (x, y, z, n) => {
      const t = dot(sub([x, y, z], Er), fAxR) / dot(fAxR, fAxR);
      return Math.abs(t - 0.6) < 0.015 ? BLK.base : Math.abs(t - 0.6) < 0.04 ? GLD.dk : hgold(tone(GLD, n, 0.12), x, y, z, n);
    }, gfl, (x, y, z) => {
      const t = dot(sub([x, y, z], Er), fAxR) / dot(fAxR, fAxR);
      return t > 0.45 && t < 0.85 && FFr(x, y, z) > -0.01;
    });
    // the was-sceptre: gold shaft, a Set-head finial, a forked foot, lightning round the head
    const wp = rb.pm('weapon', 'fore_r', Hdr);
    const sx = Hdr[0], sz = Hdr[2];
    const top: V = [sx, 4.05, sz];
    rast(wp, [[sx - 0.15, 0.0, sz - 0.15], [sx + 0.15, 4.1, sz + 0.15]], capF([sx, 0.12, sz], top, 0.05, 0.045), (_x, y, _z, n) => (Math.abs(y - 1.2) < 0.02 || Math.abs(y - 2.6) < 0.02 ? BLK.base : frac(y / 0.09) < 0.14 ? GLD.sh : tone(GLD, n, 0.1)), gfl);
    const fin0 = top, fin1: V = add(top, [0, 0.12, 0.26]);
    rast(wp, boxAround(add(top, [0, 0.1, 0.12]), 0.35), Un(0.04, [capF(fin0, fin1, 0.065, 0.045), capF(add(fin1, [0, -0.01, 0]), add(fin1, [0, -0.1, 0.12]), 0.04, 0.018)]), (_x, _y, _z, n) => tone(GLD, n, 0.1), METAL);
    for (const s of [1, -1]) rast(wp, boxAround(add(top, [0, 0.2, 0.05]), 0.3), capF(add(top, [s * 0.03, 0.06, 0.02]), add(top, [s * 0.06, 0.28, -0.04]), 0.03, 0.022), (_x, _y, _z, n) => tone(GLD, n, 0.1), METAL);
    for (const s of [1, -1]) rast(wp, [[sx - 0.3, -0.05, sz - 0.2], [sx + 0.3, 0.3, sz + 0.2]], capF([sx, 0.18, sz], [sx + s * 0.13, 0.0, sz], 0.045, 0.02), (_x, _y, _z, n) => tone(GLD, n), METAL);
    const bolts: V[][] = [
      [add(fin1, [0, 0.04, 0.02]), add(fin1, [0.1, 0.16, 0.06]), add(fin1, [0.02, 0.27, 0.1]), add(fin1, [0.14, 0.4, 0.12]), add(fin1, [0.08, 0.52, 0.18])],
      [add(top, [-0.04, 0.16, 0]), add(top, [-0.16, 0.24, -0.04]), add(top, [-0.1, 0.36, -0.06]), add(top, [-0.22, 0.48, -0.1])],
      [add(fin1, [0.02, 0.27, 0.1]), add(fin1, [-0.08, 0.36, 0.16]), add(fin1, [-0.04, 0.44, 0.24])],
    ];
    for (const b of bolts)
      for (let i = 0; i < b.length - 1; i++) {
        rast(wp, boxAround(b[i], 0.3), capF(b[i], b[i + 1], 0.03 - i * 0.004, 0.026 - i * 0.004), () => TEAL.base, GLOW);
        rast(wp, boxAround(b[i], 0.3), capF(b[i], b[i + 1], 0.016, 0.014), () => TEAL.core, GLOW);
      }
    staffTop = add(fin1, [0, 0.1, 0]);
    // cracked stone: a designed fault network, dark seams with storm light in the deepest ones;
    // each fault is drawn in x/y and dropped onto the front (or back) of the body
    const backZ = (f: F, x: number, y: number) => {
      for (let z = -1.2; z < 0.8; z += 0.005) if (f(x, y, z) <= 0) return z;
      return 0;
    };
    const AFr = (x: number, y: number, z: number) => AF(-x, y, z);
    const faults: [number[][], F, boolean, boolean][] = [
      [[[0.06, 3.14], [0.17, 2.98], [0.13, 2.8], [0.24, 2.62], [0.18, 2.42]], TF, true, false],
      [[[0.17, 2.98], [0.33, 2.9]], TF, false, false],
      [[[-0.12, 3.06], [-0.26, 2.9], [-0.22, 2.7], [-0.34, 2.56]], TF, true, false],
      [[[-0.26, 2.9], [-0.4, 2.96]], TF, false, false],
      [[[0.3, 3.16], [0.2, 2.9], [0.32, 2.62]], TF, false, true],
      [[[0.84, 2.98], [0.82, 2.8], [0.88, 2.66]], AF, false, false],
      [[[-0.84, 2.92], [-0.86, 2.74]], AFr, false, false],
    ];
    for (const [xy, f, glow, back] of faults) {
      const pts: V[] = xy.map(([x, y]) => [x, y, back ? backZ(f, x, y) + 0.004 : frontZ(f, x, y, 0) - 0.004]);
      for (let i = 0; i < pts.length - 1; i++) {
        const cf = capF(pts[i], pts[i + 1], 0.024, 0.018), core = capF(pts[i], pts[i + 1], 0.012, 0.01);
        for (const part of [tor, arm, armR]) {
          repaint(part, (x, y, z) => cf(x, y, z) < 0, (_x, _y, _z, c) => (isGold(c) || c === BLK.base ? null : STONE.dk));
          if (glow) repaint(part, (x, y, z) => core(x, y, z) < 0, (_x, _y, _z, c) => (isGold(c) || c === BLK.base ? null : TEAL.dk), GLOW);
        }
      }
    }
    // the lower body is the storm: a sand vortex funnel with a rolling dust skirt
    const vx = rb.pm('vortex', 'pelvis', [0, 1.2, 0]);
    const R0 = (y: number) => lerp(0.4, 1.02, Math.pow(clamp((2.2 - y) / 1.85, 0, 1), 1.35));
    const vR = (a: number, y: number) => (y > 0.35 ? R0(y) : lerp(1.4, R0(0.35), y / 0.35)) * (1 + 0.07 * Math.sin(a * 3 + y * 4));
    const vU = (a: number, y: number) => frac(((a + y * 2.4) * 5) / (Math.PI * 2));
    const vW = (a: number, y: number) => 0.44 + 0.13 * Math.sin(y * 3.1 + a * 2);
    const vortex: F = (x, y, z) => {
      if (y > 2.25 || y < 0.0) return 1;
      const r = Math.hypot(x, z), a = Math.atan2(x, z);
      const R1 = vR(a, y);
      const th = lerp(0.06, 0.04, clamp((2.2 - y) / 2.2, 0, 1));
      const d1 = vU(a, y) < vW(a, y) ? Math.abs(r - R1) - th : 1;
      const core = y > 0.4 && y < 2.1 ? Math.abs(r - R0(Math.max(y, 0.35)) * 0.56) - 0.022 : 1; // the dark eye of the storm
      return Math.min(d1, core);
    };
    rast(vx, [[-1.7, 0.0, -1.7], [1.7, 2.3, 1.7]], vortex, (x, y, z, n) => {
      const r = Math.hypot(x, z), a = Math.atan2(x, z);
      if (Math.abs(r - R0(Math.max(y, 0.35)) * 0.56) < 0.05) return n[1] > 0.5 ? DUST.sh : DUST.dk;
      return tone(DUST, n, vU(a, y) > 0.3 ? 0.18 : -0.06);
    });
    // dust skirt rolling on the ground
    rast(vx, [[-1.8, 0.0, -1.8], [1.8, 0.45, 1.8]], (x, y, z) => {
      const r = Math.hypot(x, z), a = Math.atan2(x, z);
      const lump = 0.06 * Math.sin(a * 9 + 1) + 0.04 * Math.sin(a * 17);
      return Math.hypot(r - 1.3 - lump, (y - 0.08) * 1.5) - 0.13;
    }, (_x, _y, _z, n) => tone(DUST, n, -0.05));
    // a tattered stone shendyt with a gold belt dissolving into the funnel
    rast(pel, [[-0.7, 1.7, -0.6], [0.7, 2.45, 0.6]], (x, y, z) => PF(x, y, z) - 0.05, (x, y, z, n) => (y > 2.15 ? (Math.abs(y - 2.25) < 0.012 ? GLD.dk : hgold(tone(GLD, n, 0.12), x, y, z, n)) : frac(Math.atan2(x, z) * 7) < 0.1 ? STONE.dk : tone(STONE, n, -0.1)), gfl, (x, y, z) => y > 1.8 + 0.08 * tri(Math.atan2(x, z) * 2.5) && PF(x, y, z) > -0.02);
    // storm ribbons wheeling round the shoulders
    const st = rb.pm('storm', 'pelvis', [0, 2.9, 0]);
    const ringL = toLocal([0, 3.0, 0], [0.32, 0, 0.18]);
    const ring: F = (x, y, z) => {
      const q = ringL(x, y, z);
      const r = Math.hypot(q[0], q[2]), a = Math.atan2(q[0], q[2]);
      const seg = frac((a * 3) / (Math.PI * 2));
      if (seg > 0.62) return 1;
      const taper = Math.sin((seg / 0.62) * Math.PI);
      return Math.max(Math.abs(r - 1.35) - 0.13 * taper, Math.abs(q[1] + 0.03 * Math.sin(a * 4)) - 0.026);
    };
    rast(st, [[-1.6, 2.4, -1.6], [1.6, 3.6, 1.6]], ring, (_x, _y, _z, n) => tone(DUST, n, 0.15));
  }

  // ---------------------------------------------------------------- guns (forms 1-2)
  let muzzle: V | null = null;
  if (form !== 3) {
    const gun = rb.pm('gun_l', 'fore_l', J.Hd);
    muzzle = revolverInto(gun, J.Hd, GUN_F, GUN_U, { gold: form === 2, L: 0.58 });
  }

  // ---------------------------------------------------------------- form 2 helm: diadem, crest, nose guard
  if (form === 2) {
    const HS = head.HS;
    const hd = rb.sc('head');
    const gfl = (c: number) => (c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh || c === GLD.dk ? METAL : c === ENAMEL ? VF.SOLID | VF.EMISSIVE : 0);
    const hbox: Box = [add(J.N, [-0.35, -0.1, -0.4]), add(J.N, [0.35, 0.6, 1.0])];
    rast(hd, hbox, (x, y, z) => HS.f(x, y, z) - 0.03, (x, y, z, n) => {
      const q = HS.loc(x, y, z);
      return Math.abs(q[1] - 0.31) < 0.008 ? BLK.base : Math.abs(q[1] - 0.335) < 0.006 ? GLD.dk : hgold(tone(GLD, n, 0.1), x, y, z, n);
    }, gfl, (x, y, z) => {
      const q = HS.loc(x, y, z);
      return q[1] > 0.29 && q[1] < 0.35 + 0.02 * (q[2] < 0.2 ? 0 : 1) && q[2] < 0.42 && HS.f(x, y, z) > -0.01;
    });
    // the crest: a fin from the brow back over the skull between the ears
    rast(hd, hbox, (x, y, z) => {
      const q = HS.loc(x, y, z);
      const top = 0.36 + 0.07 * Math.sin(clamp((q[2] + 0.18) / 0.58, 0, 1) * Math.PI);
      return Math.max(Math.abs(q[0]) - 0.016, q[1] - top, 0.3 - q[1], q[2] - 0.4, -0.2 - q[2]);
    }, (x, y, z, n) => {
      const q = HS.loc(x, y, z);
      return q[1] > 0.36 + 0.07 * Math.sin(clamp((q[2] + 0.18) / 0.58, 0, 1) * Math.PI) - 0.02 ? tone(GLD, n, 0.3) : frac(q[2] / 0.06) < 0.2 ? GLD.sh : tone(GLD, n, 0.05);
    }, gfl);
    // nose guard along the bridge
    rast(hd, hbox, (x, y, z) => HS.f(x, y, z) - 0.025, (_x, _y, _z, n) => tone(GLD, n, 0.15), gfl, (x, y, z) => {
      const q = HS.loc(x, y, z);
      const w = lerp(0.06, 0.012, clamp((q[2] - 0.36) / 0.36, 0, 1));
      return q[2] > 0.34 && q[2] < 0.72 && Math.abs(q[0]) < w && q[1] > 0.13 && HS.f(x, y, z) > -0.01;
    });
    const gp = HS.wld([0, 0.33, 0.37]);
    rast(hd, boxAround(gp, 0.1), ellF(gp, [0.035, 0.04, 0.025]), () => ENAMEL, VF.SOLID | VF.EMISSIVE);
  }
  // ---------------------------------------------------------------- form 3: crown and lightning eyes
  if (form === 3) {
    const HS = head.HS;
    const hd = rb.sc('head');
    const gfl = (c: number) => (c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh || c === GLD.dk ? METAL : 0);
    const hbox: Box = [add(J.N, [-0.4, -0.1, -0.45]), add(J.N, [0.4, 0.75, 1.0])];
    rast(hd, hbox, (x, y, z) => HS.f(x, y, z) - 0.035, (x, y, z, n) => {
      const q = HS.loc(x, y, z);
      return Math.abs(q[1] - 0.305) < 0.01 ? BLK.base : Math.abs(q[1] - 0.335) < 0.007 ? GLD.dk : hgold(tone(GLD, n, 0.1), x, y, z, n);
    }, gfl, (x, y, z) => {
      const q = HS.loc(x, y, z);
      return q[1] > 0.28 && q[1] < 0.36 && q[2] < 0.42 && HS.f(x, y, z) > -0.01;
    });
    // crown points between the ears
    for (const zc of [0.3, 0.12, -0.06]) {
      const b = HS.wld([0, 0.34, zc]), t = HS.wld([0, 0.56 - Math.abs(zc - 0.12) * 0.5, zc - 0.02]);
      rast(hd, boxAround(L3(b, t, 0.5), 0.3), capF(b, t, 0.05, 0.012), (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
    }
    // lightning from the eyes, back along the kohl line and down the cheek
    for (const s of [1, -1]) {
      const e = HS.eye(s);
      const path: V[] = [add(e, [s * 0.06, 0.01, -0.02]), add(e, [s * 0.1, 0.04, -0.08]), add(e, [s * 0.09, -0.01, -0.13]), add(e, [s * 0.13, 0.02, -0.2]), add(e, [s * 0.12, -0.04, -0.26])];
      const br: V[] = [add(e, [s * 0.09, -0.01, -0.13]), add(e, [s * 0.11, -0.08, -0.12]), add(e, [s * 0.1, -0.13, -0.17])];
      for (const pts of [path, br])
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const cf = capF(a, b, 0.016, 0.012);
          repaint(hd, (x, y, z) => {
            const q = HS.loc(x, y, z);
            return cf(q[0], q[1], q[2]) < 0.006;
          }, () => TEAL.hi, GLOW);
        }
      // cracks down the snout
      const cf = capF([s * 0.05, 0.25, 0.42], [s * 0.035, 0.2, 0.66], 0.012, 0.01);
      repaint(hd, (x, y, z) => {
        const q = HS.loc(x, y, z);
        return cf(q[0], q[1], q[2]) < 0.01;
      }, () => STONE.dk);
    }
  }

  // ---------------------------------------------------------------- form 3: the stone shatters into facets
  if (form === 3) {
    const stone = new Set([STONE.hi, STONE.lt, STONE.base, STONE.sh]);
    for (const name of ['torso', 'pelvis', 'arm_l', 'fore_l', 'arm_r', 'fore_r', 'head', 'jaw', 'ear_l']) {
      const part = rb.sc(name);
      repaint(part, () => true, (x, y, z, c) => {
        if (!stone.has(c)) return null;
        const [e, id] = facets(x, y, z, 0.2);
        return e < 0.011 ? STONE.dk : mulRGB(c, 0.9 + 0.16 * id);
      });
    }
  }
  // ---------------------------------------------------------------- symmetry, sockets, meta
  rb.mirrorLR();
  if (form === 1) {
    // a gold hoop through the rim of the left ear: the outlaw's one vanity
    const HSx = head.HS, side: V = [Math.cos(0.36), 0, -Math.sin(0.36)], up: V = [0, 1, 0], nrmE: V = [Math.sin(0.36), 0, Math.cos(0.36)];
    const c: V = add([0.15, 0.5, -0.055], mul(side, 0.118));
    rast(rb.sc('ear_l'), boxAround(HSx.wld(c), 0.12), (x, y, z) => {
      const q = sub(HSx.loc(x, y, z), c);
      const u = dot(q, side), v = dot(q, up), w = dot(q, nrmE);
      return Math.hypot(Math.hypot(u, v) - 0.05, w) - 0.013;
    }, (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
  }
  const S = SETHOS_HEIGHT[form] / measureHeight(rb);
  rb.sockM('hand_l', 'fore_l', J.Hd);
  rb.sockM('hand_r', 'fore_r', form === 3 ? add(fx(J.E, -1), [-0.02, -0.2, 0.68]) : fx(J.Hd, -1));
  if (muzzle) {
    rb.sockM('gun_l_muzzle', 'gun_l', muzzle);
    rb.sockM('gun_r_muzzle', 'gun_r', fx(muzzle, -1));
  }
  if (staffTop) rb.sockM('scepter_top', 'weapon', staffTop);
  const HS = head.HS;
  rb.sockM('head_top', 'head', HS.wld([0, 1.12, -0.1]));
  rb.sockM('eye_l', 'head', head.eyeC);
  rb.sockM('eye_r', 'head', fx(head.eyeC, -1));
  rb.sockM('mouth', 'jaw', HS.wld([0, -0.02, 0.86]));
  rb.sockM('back', 'torso', [0, J.C[1], J.C[2] - 0.45]);
  rb.sockM('chest', 'torso', [0, J.C[1], J.C[2] + 0.42]);
  rb.sockM('shoulder_l', 'torso', add(J.S, [0, 0.2, 0]));
  rb.sockM('shoulder_r', 'torso', add(fx(J.S, -1), [0, 0.2, 0]));
  rb.sockM('hip_r', 'pelvis', [-0.5, 2.05, 0.05]);
  rb.sockM('cape_anchor', 'torso', [0, J.S[1] + 0.02, J.C[2] - 0.42]);
  const spec = rb.build({});
  spec.voxelSize = VSD * S;
  const m = (v: number) => v * S;
  const mv = (v: V): V => [v[0] * S, v[1] * S, v[2] * S];
  const eyeOff = sub(head.eyeC, J.N);
  spec.meta = {
    kind: 'sethos',
    form,
    boss: true,
    height: SETHOS_HEIGHT[form],
    radius: m(form === 3 ? 1.5 : 0.72),
    headY: m(head.eyeC[1]),
    hipY: m(J.H[1]),
    kneeY: m(J.K[1]),
    shoulderY: m(J.S[1]),
    elbowY: m(J.E[1]),
    handY: m(J.Hd[1]),
    upperArmLen: m(J.S[1] - J.E[1]),
    foreArmLen: m(J.E[1] - J.Hd[1]),
    legLen: m(J.H[1]),
    facePivots: { eye_l: mv(head.eyeC), eye_r: mv(fx(head.eyeC, -1)), brow_l: mv(head.browC), brow_r: mv(fx(head.browC, -1)), jaw: mv(head.jawP) },
    eyes: 'voxel',
    expressions: defaultExpressions(EXPR),
    defaultExpression: 'smug',
    // hit spheres (node-local offsets in metres) for bosses/Sethos.ts
    hit: [
      { node: 'head', r: m(0.4), part: 'head', weak: 1.9, offset: mv(HS.wld([0, 0.2, 0.25]).map((v, i) => v - J.N[i]) as V) },
      { node: 'head', r: m(0.2), part: 'head', weak: 1.9, offset: mv(HS.wld([0, 0.06, 0.7]).map((v, i) => v - J.N[i]) as V) },
      { node: 'torso', r: m(0.62), part: 'torso', offset: mv(sub(J.C, J.W)) },
      form === 3 ? { node: 'fore_r', r: m(0.3), part: 'arm', weak: 0.8, offset: mv([-0.02, -0.15, 0.45]) } : { node: 'pelvis', r: m(0.5), part: 'legs', offset: mv([0, -0.05, 0]) },
      form === 3 ? { node: 'pelvis', r: m(1.1), part: 'legs', weak: 0.6, offset: mv([0, -1.0, 0]) } : { node: 'pelvis', r: m(0.45), part: 'legs', offset: mv([0, -0.85, 0.05]) },
    ],
    eyeOffset: mv(eyeOff),
    cloth: form === 2 ? { cape: [0x2a2224, 0x161213, 0x8c1c14], capeSize: [m(1.15), m(2.3)] } : undefined,
  };
  return spec;
}

/** rig height in design metres (highest voxel) */
function measureHeight(rb: RBm) {
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, y + 1)));
  return top * VSD;
}
