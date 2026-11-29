// ADMIRAL APIS: the sacred Apis bull as the feared admiral of Cleopatra's river fleet, sculpted to
// the art rules in models/CONTRACT.md with the SDF method of enemies/sethos.ts. True scale at
// 1/34 m: 3.95 m to the top of the sun disc, 3.25 m to the poll.
//
// Three big shapes:
//  - the bull: a massive neck and shoulder hump, a deep chest over a small waist, a real bovine
//    skull (a broad flat poll, heavy brows, the eyes set on the sides, a deep muzzle with flared
//    nostrils and a gold ring), heavy lyre horns cradling a gold sun disc with a uraeus. Black hide
//    in layered hair tufts, wrinkles in the dewlap, a curly forelock, and the sacred white triangle
//    blaze on the forehead only. Amber modelled eyes ringed in grey so they read on the black.
//  - the admiral's coat: deep blue twill with gold braid on every edge, gold frogging on the
//    lapels, fringed gold epaulettes, rank rings and braided cuffs, long tails split at the back;
//    a gold sash with two lapis stripes from the right shoulder to a knot on the left hip; a
//    hammered gold breastplate in the open front.
//  - his command: a gold-and-lapis flail in the right fist (he points the guns with it) and an
//    ivory war horn banded in gold in the left (raised to his mouth for "Taxman").
// Rig: pelvis (root, the coat tails) > torso > head > jaw, eye_l/_r, brow_l/_r; torso > arm_l/_r >
// fore_l/_r (> weapon on the right, horn on the left); pelvis > thigh_l/_r > shin_l/_r, tail.
// meta.hit lists the hit spheres (bosses/Warship.ts).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, VF } from '../enemies/real/sculpt';
import { F, GLOW, L3, Ramp, Un, V, add, boxAround, capF, carve, ellF, frac, lerp, loft, mul, nrm, rast, smax, sstep, sub, tone } from '../enemies/sdf';
import { bossExpressions } from '../enemies/tk';
import { mix } from '../../../engine/voxel/VoxelModel';
import { GOLD, LAPIS, METAL_FL, bbox, braid, dn, hammered, rampSet } from './sdfBoss';

const VS = 1 / 34;
const HIDE: Ramp = { hi: 0x6a6670, lt: 0x45424a, base: 0x2c2a30, sh: 0x1b1a1e, dk: 0x0d0c0f };
const BLAZE: Ramp = { hi: 0xffffff, lt: 0xf4f0e8, base: 0xe2dcd0, sh: 0xbab2a4, dk: 0x8a8478 };
const NOSE: Ramp = { hi: 0x8a8490, lt: 0x6a6470, base: 0x4c4852, sh: 0x34303a, dk: 0x1a181e };
const NAVY: Ramp = { hi: 0x5a78c4, lt: 0x3a5aa6, base: 0x243f84, sh: 0x182c62, dk: 0x0e1a3c };
const IVORY: Ramp = { hi: 0xfffaf0, lt: 0xf2e8d2, base: 0xdccbaa, sh: 0xb4a07c, dk: 0x6e5e44 };
const EYE = { iris: 0xf4b432, irisD: 0xb86c10, pupil: 0x100808, lid: 0x8a8690 };
const DISC = { core: 0xfff2c0, hi: 0xffcf5a, base: 0xf09a26 };
const GOLDS = rampSet(GOLD);
const fl = (c: number) => (GOLDS.has(c) ? METAL_FL : c === DISC.core || c === DISC.hi || c === DISC.base ? GLOW : 0);
const half = (r: Ramp, c: number) => mix(c, dn(r, c), 0.5);

// ---------------------------------------------------------------- joints (metres, rig space; left = +x)
const P: V = [0, 1.42, -0.06];
const H: V = [0.34, 1.36, -0.04];
const K: V = [0.4, 0.8, 0.1];
const A: V = [0.42, 0.3, -0.14];
const W: V = [0, 1.68, -0.02];
const S: V = [0.82, 2.62, 0.0];
const E: V = [1.0, 2.0, 0.06];
const WR: V = [0.98, 1.5, 0.3];
const N: V = [0, 3.0, 0.5];
const hw = (p: V): V => add(N, p);
const EYE_R = 0.075;
const eyeC = (s: number): V => hw([s * 0.255, 0.1, 0.25]);

// ---------------------------------------------------------------- hide: layered hair tufts, wrinkles
/** fish-scale tufts of hair; `cell` sets their size */
function tufts(x: number, y: number, z: number, n: V, R: Ramp, cell = 0.07, bias = 0): number {
  const c = tone(R, n, bias);
  const side = Math.abs(n[0]) > Math.abs(n[2]);
  const a = side ? z : x, b = y;
  const h = cell * 0.85, row = Math.floor(b / h);
  const u = frac(a / cell + (row & 1) * 0.5) - 0.5, v = frac(b / h);
  if (Math.abs(n[1]) > 0.85) {
    // on tops the tufts lie back: strokes across the flow
    return frac((side ? x : z) / (cell * 0.8) + (Math.floor(a / cell) & 1) * 0.5) < 0.22 ? dn(R, c) : c;
  }
  return v < 0.28 - 1.1 * u * u ? dn(R, c) : c;
}
function wrinkles(x: number, y: number, n: V): number {
  const c = tone(HIDE, n, 0.04);
  return frac((y + 0.025 * Math.sin(x * 14)) / 0.058) < 0.26 ? dn(HIDE, c) : c;
}

let memo: RigSpec | null = null;
export function admiralApisRig(): RigSpec {
  return (memo ??= buildApis());
}

function buildApis(): RigSpec {
  const rb = new RBm('nile_admiral', VS);

  // ---------------------------------------------------------------- pelvis: hips and the long coat tails
  const pel = rb.pm('pelvis', undefined, P);
  const hipsF = ellF([0, 1.44, -0.06], [0.48, 0.3, 0.38]);
  const ST = 1.74, SB = 0.74;
  const skirtR = (y: number): [number, number] => {
    const t = clamp01((ST - y) / (ST - SB));
    return [lerp(0.46, 0.66, t), lerp(0.4, 0.58, t)];
  };
  const openW = (y: number) => lerp(0.12, 0.4, clamp01((ST - y) / (ST - SB)));
  const outer = (x: number, y: number, z: number) => {
    const [rx, rz] = skirtR(y);
    return (Math.hypot(x / rx, (z + 0.04) / rz) - 1) * rz;
  };
  const skirt: F = (x, y, z) => {
    if (y > ST + 0.1 || y < SB - 0.2) return 0.2;
    let d = smax(outer(x, y, z), -(outer(x, y, z) + 0.05), 0.0);
    d = smax(d, SB - y, 0.01);
    d = smax(d, y - ST, 0.01);
    // the open front and the back vent
    if (z > 0) d = smax(d, -(openW(y) - Math.abs(x)), 0.01);
    if (z < 0 && y < 1.25) d = smax(d, -(0.035 - Math.abs(x)), 0.005);
    return d;
  };
  rast(pel, [[-0.8, 0.6, -0.8], [0.8, 1.9, 0.8]], (x, y, z) => Math.min(hipsF(x, y, z), skirt(x, y, z)), (x, y, z, n) => {
    if (skirt(x, y, z) < 0.015) {
      const inner = outer(x, y, z) < -0.03;
      if (inner) return tone(NAVY, n, -0.25);
      // braid along the hem, the open front edges and the vent; gold-thread stitching inside it
      const eHem = y - SB, eFront = z > 0 ? openW(y) - Math.abs(x) : 9, eVent = z < 0 && y < 1.25 ? Math.abs(x) - 0.035 : 9;
      const e = Math.min(eHem, Math.abs(eFront) * 1.0 + 0.0, eVent);
      if (e < 0.075) return braid(eHem < 0.075 ? Math.atan2(x, z) * 0.6 : y, (e / 0.075) * 2 - 1, n, 0.06);
      if (e < 0.075 + VS * 1.5 && e > 0.075 + VS * 0.5 && frac((eHem < 0.1 ? Math.atan2(x, z) * 0.6 : y) / 0.05) < 0.5) return GOLD.sh;
      const c = tone(NAVY, n, 0.02);
      return frac((x * 0.7 + y + z * 0.7) / 0.088) < 0.34 ? half(NAVY, c) : c;
    }
    return tufts(x, y, z, n, HIDE, 0.07, 0.04);
  }, fl);

  // ---------------------------------------------------------------- torso: chest, hump, neck, coat, breastplate, sash, epaulettes
  const tor = rb.pm('torso', 'pelvis', W);
  const body = Un(0.1, [
    ellF([0, 2.32, 0.08], [0.74, 0.55, 0.52]),
    ellF([0, 1.82, 0.02], [0.42, 0.3, 0.36]),
    ellF([0, 2.55, -0.12], [0.72, 0.4, 0.42]),
    ...[1, -1].map((s) => ellF([s * 0.62, 2.6, 0.0], [0.28, 0.24, 0.3])),
    ellF([0, 2.82, -0.2], [0.5, 0.32, 0.42]),
    capF([0, 2.62, 0.02], hw([0, -0.04, -0.06]), 0.48, 0.38),
    ellF([0, 2.62, 0.46], [0.18, 0.3, 0.18]),
  ]);
  const collarY = (z: number) => (z > 0.1 ? 2.74 : 2.9);
  const opW = (y: number) => 0.3 + (2.0 - y) * 0.08;
  const inOpening = (x: number, y: number, z: number) => z > 0.05 && y > 1.7 && y < 2.76 && Math.abs(x) < opW(y);
  const coatZone = (x: number, y: number, z: number) => y < collarY(z) && !inOpening(x, y, z) && y > 1.58;
  const coatF: F = (x, y, z) => (coatZone(x, y, z) ? body(x, y, z) - 0.035 : 0.3);
  const plate: F = (x, y, z) => (inOpening(x, y, z) && y < 2.66 ? body(x, y, z) - 0.025 : 0.3);
  // the stand collar, braided
  const collar: F = (x, y, z) => Math.max(Math.abs(Math.hypot(x, (z - 0.06) / 0.92) - 0.46) - 0.045, Math.abs(y - 2.82) - 0.075, z > 0.25 ? 0.3 : -1);
  // the sash: right shoulder to left hip
  const SC: V = [-0.05, 2.25, 0.1];
  const SN = nrm([1.0, 1.05, 0]);
  const sashD = (x: number, y: number, z: number) => Math.abs((x - SC[0]) * SN[0] + (y - SC[1]) * SN[1] + (z - SC[2]) * SN[2]);
  const sash: F = (x, y, z) => smax(body(x, y, z) - 0.065, sashD(x, y, z) - 0.085, 0.01);
  const knotC: V = [0.44, 1.8, 0.24];
  const knot = Un(0.02, [ellF(knotC, [0.09, 0.08, 0.07]), capF(add(knotC, [0.02, -0.04, 0.02]), add(knotC, [0.1, -0.36, 0.08]), 0.05, 0.04), capF(add(knotC, [-0.02, -0.04, 0.03]), add(knotC, [-0.02, -0.3, 0.1]), 0.045, 0.035)]);
  // epaulettes: a gold pad with a fringe of bullion cords
  const epF: F[] = [];
  for (const s of [1, -1]) {
    const c: V = [s * 0.66, 2.8, 0.0];
    epF.push(ellF(c, [0.2, 0.055, 0.19], [0, 0, -s * 0.3]));
    for (let k = 0; k < 9; k++) {
      const a = -1.3 + k * 0.32;
      const e = add(c, [s * Math.cos(a) * 0.19, -0.04 - Math.cos(a) * 0.02, Math.sin(a) * 0.18]);
      epF.push(capF(e, add(e, [s * 0.02, -0.12, 0]), 0.02, 0.016));
    }
  }
  const EP = Un(0.01, epF);
  // gold frogging on the lapels: bars and buttons
  const frogs: F[] = [];
  for (const y of [1.95, 2.15, 2.35, 2.55])
    for (const s of [1, -1]) {
      const x0 = s * (opW(y) + 0.02);
      frogs.push(capF([x0, y, 0], [x0 + s * 0.11, y, 0], 0.018, 0.018), ellF([x0 + s * 0.13, y, 0], [0.026, 0.026, 0.026]));
    }
  const frogF: F = (x, y, z) => {
    if (z < 0.1) return 0.3;
    let d = 0.3;
    for (const f of frogs) d = Math.min(d, f(x, y, 0));
    return smax(d, body(x, y, z) - 0.06, 0.005);
  };
  const TF: F = (x, y, z) => Math.min(body(x, y, z), coatF(x, y, z), plate(x, y, z), collar(x, y, z), sash(x, y, z), knot(x, y, z), EP(x, y, z), frogF(x, y, z));
  rast(tor, [[-1.05, 1.45, -0.75], [1.05, 3.2, 0.85]], TF, (x, y, z, n) => {
    if (EP(x, y, z) < 0.012) {
      const c = tone(GOLD, n, 0.15);
      return y < 2.76 ? (frac(Math.atan2(z, Math.abs(x) - 0.66) * 4.5) < 0.3 ? dn(GOLD, c) : c) : braid(Math.atan2(z, Math.abs(x) - 0.66) * 0.2, 0, n);
    }
    if (frogF(x, y, z) < 0.012) return tone(GOLD, n, 0.2);
    if (knot(x, y, z) < 0.012 || sash(x, y, z) < 0.012) {
      // gold silk: two lapis stripes, a fine weave
      const d = (x - SC[0]) * SN[0] + (y - SC[1]) * SN[1] + (z - SC[2]) * SN[2];
      if (knot(x, y, z) >= 0.012 && Math.abs(Math.abs(d) - 0.04) < VS * 0.6) return tone(LAPIS, n, 0.1);
      const c = tone(GOLD, n, 0.08);
      return frac((x - y) / 0.06) < 0.25 ? dn(GOLD, c) : c;
    }
    if (collar(x, y, z) < 0.012) return braid(Math.atan2(x, z) * 0.46, (y - 2.82) / 0.075, n, 0.055);
    if (plate(x, y, z) < 0.012) {
      // the hammered breastplate with an engraved border
      const e = opW(y) - Math.abs(x);
      if (e < VS * 1.6 || 2.66 - y < VS * 1.6) return GOLD.dk;
      if (e < VS * 3 && frac(y / 0.06) < 0.5) return GOLD.sh;
      return hammered(x, y, z, n, 0.07);
    }
    if (coatF(x, y, z) < 0.012) {
      // braid on the lapel edges and the collar line; rank stitching; the twill
      const eFront = z > 0.05 && y > 1.7 && y < 2.76 ? Math.abs(x) - opW(y) : 9;
      const eTop = collarY(z) - y;
      if (eFront < 0.07 && eFront > -0.01) return braid(y, (eFront / 0.07) * 2 - 1, n, 0.06);
      if (eTop < 0.05) return braid(Math.atan2(x, z) * 0.5, (eTop / 0.05) * 2 - 1, n, 0.06);
      if (eFront < 0.07 + VS * 1.5 && frac(y / 0.05) < 0.5) return GOLD.sh;
      const c = tone(NAVY, n, 0.02);
      // a seam down each side of the back, stitched
      if (z < -0.05 && Math.abs(Math.abs(x) - 0.3) < VS * 0.55) return NAVY.dk;
      return frac((x * 0.7 + y + z * 0.7) / 0.088) < 0.34 ? half(NAVY, c) : c;
    }
    // the bull above the collar: wrinkled dewlap and neck, tufted hump
    if (z > 0.12 && Math.abs(x) < 0.34 && y > 2.3) return wrinkles(x, y, n);
    return tufts(x, y, z, n, HIDE, 0.075, 0.04);
  }, fl);

  // ---------------------------------------------------------------- head: the bovine skull
  const head = rb.pm('head', 'torso', N);
  const Q0 = hw([0, 0.24, -0.04]), Q1 = hw([0, -0.12, 0.8]);
  const Wh = (t: number) => 0.31 - 0.08 * sstep(0, 0.55, t) + 0.03 * sstep(0.75, 1, t);
  const Hh = (t: number) => lerp(0.25, 0.17, t);
  const skull = loft([Q0, Q1], Wh, Hh, { n: 2.6, ref: [1, 0, 0] });
  const brows = [1, -1].map((s) => ellF(hw([s * 0.2, 0.17, 0.25]), [0.12, 0.07, 0.1]));
  const poll = capF(hw([-0.23, 0.28, -0.04]), hw([0.23, 0.28, -0.04]), 0.12, 0.12);
  const cheeks = [1, -1].map((s) => ellF(hw([s * 0.2, -0.04, 0.16]), [0.12, 0.16, 0.19]));
  const muzzle = ellF(hw([0, -0.15, 0.82]), [0.25, 0.16, 0.13]);
  const flare = [1, -1].map((s) => ellF(hw([s * 0.12, -0.12, 0.9]), [0.08, 0.07, 0.06]));
  const ears = [1, -1].map((s) => ellF(hw([s * 0.43, 0.12, -0.03]), [0.15, 0.05, 0.085], [0, 0, -s * 0.3]));
  const forelock = ellF(hw([0, 0.31, 0.06]), [0.17, 0.09, 0.13]);
  const HB = Un(0.06, [skull.f, ...brows, poll, ...cheeks, muzzle, ...flare, ...ears, forelock]);
  const nostrils = [1, -1].map((s) => ellF(hw([s * 0.12, -0.13, 0.96]), [0.04, 0.034, 0.04]));
  const eyeSock = [1, -1].map((s) => ellF(eyeC(s), [EYE_R + 0.01, EYE_R + 0.005, EYE_R + 0.01]));
  // the lyre horns and the disc between them
  const horns = [1, -1].map((s) => loft([hw([s * 0.23, 0.28, -0.01]), hw([s * 0.47, 0.34, 0.05]), hw([s * 0.63, 0.56, 0.06]), hw([s * 0.58, 0.85, 0.0]), hw([s * 0.42, 1.05, -0.06])], (t) => lerp(0.1, 0.024, Math.pow(t, 0.8)), (t) => lerp(0.1, 0.024, Math.pow(t, 0.8)), { n: 2 }));
  const DC = hw([0, 0.66, -0.12]);
  const disc: F = (x, y, z) => Math.max(Math.hypot(x - DC[0], y - DC[1]) - 0.3, Math.abs(z - DC[2]) - 0.045);
  const mount = capF(hw([0, 0.32, -0.06]), add(DC, [0, -0.24, 0]), 0.07, 0.06);
  const uraeus = Un(0.02, [capF(add(DC, [0, -0.3, 0.06]), add(DC, [0, -0.2, 0.1]), 0.03, 0.028), capF(add(DC, [0, -0.2, 0.1]), add(DC, [0, -0.09, 0.08]), 0.028, 0.025), ellF(add(DC, [0, -0.1, 0.085]), [0.045, 0.055, 0.016])]);
  const ring: F = (x, y, z) => {
    const c = hw([0, -0.23, 0.97]);
    return Math.hypot(Math.hypot(y - c[1], z - c[2]) - 0.065, x - c[0]) - 0.017;
  };
  const hornF: F = (x, y, z) => Math.min(horns[0].f(x, y, z), horns[1].f(x, y, z));
  const regalia: F = (x, y, z) => Math.min(disc(x, y, z), mount(x, y, z), uraeus(x, y, z), ring(x, y, z));
  const headF: F = (x, y, z) => Math.min(smax(HB(x, y, z), -Math.min(nostrils[0](x, y, z), nostrils[1](x, y, z)), 0.01), hornF(x, y, z), regalia(x, y, z));
  const hbox: [V, V] = [hw([-0.85, -0.5, -0.45]), hw([0.85, 1.15, 1.12])];
  rast(head, hbox, headF, (x, y, z, n) => {
    if (regalia(x, y, z) < 0.012) {
      if (disc(x, y, z) < 0.012) {
        const r = Math.hypot(x - DC[0], y - DC[1]);
        if (z > DC[2] + 0.03 && r < 0.235) {
          // the sun's face: a bright core and engraved rays
          if (r < 0.08) return DISC.core;
          const ray = frac((Math.atan2(y - DC[1], x - DC[0]) / (Math.PI * 2)) * 16);
          if (Math.abs(r - 0.205) < VS * 0.6) return GOLD.sh;
          return ray < 0.42 ? DISC.hi : DISC.base;
        }
        return braid(Math.atan2(y - DC[1], x - DC[0]) * 0.3, ((r - 0.27) / 0.03) * 1, n, 0.05);
      }
      if (uraeus(x, y, z) < 0.012) return y > DC[1] - 0.16 ? tone(LAPIS, n, 0.1) : tone(GOLD, n, 0.15);
      return hammered(x, y, z, n, 0.04);
    }
    if (hornF(x, y, z) < 0.012) {
      // ivory horns: growth rings, darkening to the tips
      const h = horns[x > 0 ? 0 : 1];
      const [t] = h.at(x, y, z);
      const R = t > 0.78 ? HIDE : IVORY;
      const c = tone(R, n, 0.1);
      return frac(t * 14) < 0.2 && t < 0.78 ? dn(R, c) : c;
    }
    if (Math.min(nostrils[0](x, y, z), nostrils[1](x, y, z)) < 0.025) return NOSE.dk;
    // the lids: a grey ring so the amber eyes read on the black face
    for (const s of [1, -1]) {
      const e = eyeC(s);
      const r = Math.hypot(x - e[0], y - e[1], z - e[2]);
      if (r < EYE_R + 0.03) return r < EYE_R + 0.018 ? EYE.lid : HIDE.lt;
    }
    if (muzzle(x, y, z) < 0.02 || Math.min(flare[0](x, y, z), flare[1](x, y, z)) < 0.02) {
      // the wet nose pad: a grid of pores
      const c = tone(NOSE, n, 0.1);
      return frac(x / 0.045) < 0.3 && frac((y + z) / 0.045) < 0.3 ? dn(NOSE, c) : c;
    }
    if (forelock(x, y, z) < 0.02 && n[1] > -0.2) {
      // the curly forelock: spiral curls
      const cx = Math.round(x / 0.07) * 0.07, cz = Math.round(z / 0.07) * 0.07;
      const r = Math.hypot(x - cx, z - cz), a = Math.atan2(z - cz, x - cx);
      const c = tone(HIDE, n, 0.15);
      return frac(r / 0.022 + a / (Math.PI * 2)) < 0.35 ? dn(HIDE, c) : c;
    }
    // the sacred blaze: a white triangle on the forehead only
    const [t, u, v] = skull.at(x, y, z);
    if (v > Hh(t) * 0.35 && t > 0.06 && t < 0.56 && Math.abs(u) < 0.155 * (1 - (t - 0.06) / 0.5) + 0.012) return tufts(x, y, z, n, BLAZE, 0.05, 0.05);
    if (ears[0](x, y, z) < 0.02 || ears[1](x, y, z) < 0.02) return n[1] < -0.2 ? NOSE.sh : tufts(x, y, z, n, HIDE, 0.045, 0.1);
    return tufts(x, y, z, n, HIDE, 0.05, 0.08);
  }, fl);
  for (const f of eyeSock) carve(head, hbox, f);

  // ---------------------------------------------------------------- jaw
  const jaw = rb.pm('jaw', 'head', hw([0, -0.1, 0.12]));
  const jawL = loft([hw([0, -0.19, 0.12]), hw([0, -0.27, 0.78])], (t) => lerp(0.2, 0.17, t), (t) => lerp(0.08, 0.06, t), { n: 2.4 });
  rast(jaw, [hw([-0.35, -0.45, -0.05]), hw([0.35, -0.05, 0.95])], jawL.f, (x, y, z, n) => {
    const [, , v] = jawL.at(x, y, z);
    if (v > 0.035) return 0x5a2a2e;
    return n[1] < -0.3 ? wrinkles(x, y * 1.4, n) : tufts(x, y, z, n, HIDE, 0.045, 0.06);
  });

  // ---------------------------------------------------------------- eyes and brows
  {
    const ec = eyeC(1);
    const eye = rb.pm('eye_l', 'head', ec);
    const look = nrm([0.7, 0.05, 0.71]);
    rast(eye, boxAround(ec, EYE_R + 0.04), ellF(ec, [EYE_R, EYE_R, EYE_R]), (x, y, z) => {
      const d = nrm(sub([x, y, z], ec));
      const f = d[0] * look[0] + d[1] * look[1] + d[2] * look[2];
      if (f < 0.3) return 0xf2ece0;
      if (Math.abs(d[1]) < 0.3 && f > 0.78) return EYE.pupil; // the bovine bar pupil
      if (d[1] > 0.55 && d[2] > 0.45 && f > 0.6) return 0xfff4dc; // the light catch
      return f > 0.62 ? EYE.iris : EYE.irisD;
    }, (c) => (c === EYE.iris || c === EYE.irisD || c === 0xfff4dc ? GLOW : VF.SOLID));
    const brow = rb.pm('brow_l', 'head', add(ec, [-0.04, 0.08, 0.02]));
    const bf = capF(hw([0.12, 0.21, 0.33]), hw([0.31, 0.17, 0.22]), 0.055, 0.046);
    rast(brow, boxAround(ec, 0.24), bf, (x, y, z, n) => tufts(x, y, z, n, HIDE, 0.035, 0.12));
  }

  // ---------------------------------------------------------------- arms: blue sleeves, braided cuffs, rank rings, black hands
  {
    const arm = rb.pm('arm_l', 'torso', S);
    const armF = Un(0.07, [ellF(add(S, [0.02, 0.02, 0]), [0.24, 0.24, 0.24]), capF(S, E, 0.2, 0.16), ellF(L3(S, E, 0.4), [0.2, 0.24, 0.19])]);
    const sleeve = (p: V, a: V, b: V, n: V, cuff: boolean) => {
      const d = sub(b, a), L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L2;
      if (cuff) {
        if (t > 0.8) return braid(Math.atan2(p[0] - b[0], p[2] - b[2]) * 0.16, ((t - 0.9) / 0.1) * 1, n, 0.05);
        if (t > 0.6 && t < 0.76 && frac((t - 0.6) / 0.053) < 0.4) return tone(GOLD, n, 0.15); // three rank rings
      }
      const c = tone(NAVY, n, 0.04);
      return frac((p[0] * 0.7 + p[1] + p[2] * 0.7) / 0.088) < 0.34 ? half(NAVY, c) : c;
    };
    rast(arm, bbox([S, E], 0.4), armF, (x, y, z, n) => sleeve([x, y, z], S, E, n, false));
    const fore = rb.pm('fore_l', 'arm_l', E);
    const foreF = Un(0.06, [ellF(E, [0.17, 0.17, 0.17]), capF(E, WR, 0.165, 0.15), ellF(L3(E, WR, 0.4), [0.17, 0.19, 0.17])]);
    // a fist (the left closes round the horn)
    const fist = Un(0.03, [ellF(add(WR, [0, -0.12, 0.03]), [0.11, 0.13, 0.11]), ...[0, 1, 2, 3].map((k) => capF(add(WR, [0.07, -0.08 - k * 0.045, -0.02]), add(WR, [-0.02, -0.08 - k * 0.045, 0.1]), 0.036, 0.032)), capF(add(WR, [-0.08, -0.08, 0.04]), add(WR, [-0.06, -0.14, 0.13]), 0.035, 0.03)]);
    rast(fore, bbox([E, WR, add(WR, [0, -0.3, 0.12])], 0.3), (x, y, z) => Math.min(foreF(x, y, z), fist(x, y, z)), (x, y, z, n) => {
      if (fist(x, y, z) < 0.01 && foreF(x, y, z) > 0.005) {
        const c = tone(HIDE, n, 0.1);
        return frac((y - WR[1]) / 0.045) < 0.25 ? dn(HIDE, c) : c;
      }
      return sleeve([x, y, z], E, WR, n, true);
    });
  }

  // ---------------------------------------------------------------- legs: black bull legs, gold-shod cloven hooves
  {
    const th = rb.pm('thigh_l', 'pelvis', H);
    const thF = Un(0.08, [ellF(H, [0.24, 0.24, 0.24]), capF(H, K, 0.24, 0.17), ellF(add(L3(H, K, 0.4), [0.02, 0, 0.03]), [0.24, 0.28, 0.24])]);
    rast(th, bbox([H, K], 0.42), thF, (x, y, z, n) => tufts(x, y, z, n, HIDE, 0.065, 0.04));
    const sh = rb.pm('shin_l', 'thigh_l', K);
    const shF = Un(0.06, [ellF(K, [0.17, 0.17, 0.17]), capF(K, A, 0.16, 0.11), ellF(add(L3(K, A, 0.3), [0, 0, -0.05]), [0.16, 0.2, 0.16])]);
    const pastern = capF(A, add(A, [0.01, -0.16, 0.12]), 0.11, 0.1);
    const hooves = [1, -1].map((s) => Un(0.02, [ellF(add(A, [0.01 + s * 0.055, -0.22, 0.2]), [0.07, 0.08, 0.13])]));
    const HV: F = (x, y, z) => Math.max(Math.min(hooves[0](x, y, z), hooves[1](x, y, z)), -y);
    rast(sh, bbox([K, A, add(A, [0, -0.32, 0.36])], 0.3), (x, y, z) => Math.max(Math.min(shF(x, y, z), pastern(x, y, z), HV(x, y, z)), -y), (x, y, z, n) => {
      if (HV(x, y, z) < 0.012 && y < A[1] - 0.12) {
        if (y < 0.06) return tone(GOLD, n, 0.1); // the gold shoe
        const c = tone(HIDE, n, 0.2);
        return frac(y / 0.05) < 0.25 ? dn(HIDE, c) : c;
      }
      return tufts(x, y, z, n, HIDE, 0.06, 0.04);
    }, fl);
  }

  rb.mirrorLR();

  // ---------------------------------------------------------------- the tail: a tufted bull tail out of the back vent
  {
    const T0: V = [0, 1.38, -0.4];
    const tl = loft([T0, [0, 1.15, -0.55], [0.04, 0.8, -0.58], [0.08, 0.5, -0.52]], (t) => lerp(0.05, 0.03, t), (t) => lerp(0.05, 0.03, t), { n: 2 });
    const tuft = Un(0.02, [ellF([0.08, 0.38, -0.52], [0.07, 0.14, 0.07]), ellF([0.06, 0.28, -0.5], [0.05, 0.08, 0.05])]);
    const tail = rb.pm('tail', 'pelvis', T0);
    rast(tail, bbox([T0, [0.08, 0.2, -0.52]], 0.2), (x, y, z) => Math.min(tl.f(x, y, z), tuft(x, y, z)), (x, y, z, n) => {
      if (tuft(x, y, z) < 0.01) {
        const c = tone(HIDE, n, 0.15);
        return frac((y + Math.atan2(x - 0.07, z + 0.51) * 0.03) / 0.04) < 0.3 ? dn(HIDE, c) : c;
      }
      return tufts(x, y, z, n, HIDE, 0.04, 0.06);
    });
  }

  // ---------------------------------------------------------------- his command: the flail (right) and the war horn (left)
  const HR: V = [-WR[0], WR[1], WR[2]], HL: V = [WR[0], WR[1], WR[2]];
  {
    const dir = nrm([0, 1, 0.35]);
    const g0 = add(add(HR, [0, -0.12, 0.03]), mul(dir, -0.1)), g1 = add(add(HR, [0, -0.12, 0.03]), mul(dir, 0.46));
    const wp = rb.pm('weapon', 'fore_r', HR);
    const rod = capF(g0, g1, 0.032, 0.03);
    const knob = ellF(g1, [0.045, 0.045, 0.045]);
    const beads: F[] = [];
    const beadAt: { c: V; k: number }[] = [];
    for (let s = 0; s < 3; s++)
      for (let k = 0; k < 6; k++) {
        const c = add(g1, [(s - 1) * 0.045, -0.02 - k * 0.062, -0.03 - k * 0.022 - Math.abs(s - 1) * 0.01]);
        beads.push(ellF(c, [0.028, 0.034, 0.028]));
        beadAt.push({ c, k });
      }
    const BD = Un(0.008, beads);
    rast(wp, bbox([g0, g1, add(g1, [0, -0.42, -0.18])], 0.12), (x, y, z) => Math.min(rod(x, y, z), knob(x, y, z), BD(x, y, z)), (x, y, z, n) => {
      if (BD(x, y, z) < 0.01) {
        let best = beadAt[0], bd = 9;
        for (const b of beadAt) {
          const d = Math.hypot(x - b.c[0], y - b.c[1], z - b.c[2]);
          if (d < bd) (bd = d), (best = b);
        }
        return best.k & 1 ? tone(LAPIS, n, 0.1) : tone(GOLD, n, 0.15);
      }
      if (knob(x, y, z) < 0.01) return tone(GOLD, n, 0.2);
      return frac((y - g0[1]) / 0.09) < 0.3 ? tone(LAPIS, n, 0.1) : tone(GOLD, n, 0.15);
    }, fl);
    rb.sockM('flail_tip', 'weapon', g1);
  }
  {
    // the horn: a curved ivory war horn, gold-banded, mouthpiece up by the thumb, bell down and forward
    const hp = add(HL, [0, -0.12, 0.05]);
    const pts: V[] = [add(hp, [0, 0.2, -0.02]), add(hp, [0.01, 0.0, 0.03]), add(hp, [0.02, -0.22, 0.12]), add(hp, [0.03, -0.36, 0.3])];
    const horn = loft(pts, (t) => lerp(0.026, 0.07, t * t), (t) => lerp(0.026, 0.07, t * t), { n: 2 });
    const bell: F = (x, y, z) => {
      const [t] = horn.at(x, y, z);
      return t > 0.92 ? horn.f(x, y, z) - 0.02 : horn.f(x, y, z);
    };
    const hn = rb.pm('horn', 'fore_l', HL);
    rast(hn, bbox(pts, 0.14), bell, (x, y, z, n) => {
      const [t] = horn.at(x, y, z);
      if (t < 0.08 || t > 0.9) return tone(GOLD, n, 0.15);
      if (Math.abs(t - 0.4) < 0.04 || Math.abs(t - 0.7) < 0.04) return braid(t * 1.2, 0, n, 0.04);
      const c = tone(IVORY, n, 0.1);
      return frac(t * 18) < 0.18 ? dn(IVORY, c) : c;
    }, fl);
    rb.sockM('horn', 'horn', pts[0]);
  }

  // ---------------------------------------------------------------- sockets, meta
  rb.sockM('mouth', 'jaw', hw([0, -0.24, 0.8]));
  rb.sockM('head_top', 'head', add(DC, [0, 0.28, 0]));
  rb.sockM('eye_l', 'head', eyeC(1));
  rb.sockM('eye_r', 'head', eyeC(-1));
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, (y + 1) * VS)));
  return rb.build({
    height: +top.toFixed(2),
    radius: 0.9,
    kind: 'nile_admiral',
    boss: true,
    eyes: 'voxel',
    headY: eyeC(1)[1],
    hit: [
      { node: 'torso', r: 0.82, part: 'admiral', offset: sub([0, 2.3, 0.06], W) },
      { node: 'head', r: 0.46, part: 'admiral', weak: 1.4, offset: sub(hw([0, 0.04, 0.34]), N) },
    ],
    defaultExpression: 'smug',
    expressions: bossExpressions(0.3),
  });
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
