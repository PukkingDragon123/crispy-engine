// The Nile's crocodiles (STYLE v3 realistic creatures) and their nest: SDF sculpts on the critter kit
// (enemies/critterKit.ts, enemies/sdf.ts). One adult sculpt at the lurker's size (3.7 m) on a 1/44 grid
// with the head on 1/64 and the eyes on 1/120; the roller and the war croc reuse it with the rig's voxel
// size scaled (1.16x, 1.28x), so every croc keeps one grid density. The hatchling is its own sculpt
// (big head, big eyes, short snout) on a coarser design grid, scaled to 0.5 m.
//  - Anatomy: a low trunk with shoulder and hip masses and a flat belly, a neck under a nuchal shield,
//    a long snout with a festooned outline, raised orbits under scaled lids, a nostril dome, jaw-muscle
//    cheeks, an uneven fence of teeth (the fourth lower tooth shows outside the closed jaws), sprawled
//    legs with five clawed fingers and four webbed toes, a compressed tail whose double crest merges
//  - Texture (CONTRACT.md rule 4): six rows of keeled osteoderms down the back (the keels are modelled),
//    a row of enlarged tubercles along each flank, pebbled flank scales, square ventral scutes, ringed
//    tail scales, dark crossbands and flank blotches, a pitted snout with sense-organ dots
//  - lurker: olive-bronze; v1 a paler sandbar morph; alpha: near-black olive, scarred, amber-eyed
//  - death roller: grey-brown, caked in river mud to a wavy line, pale old scars, a broken tooth and a
//    Queen's arrow in the neck (the alpha carries two)
//  - war croc: near-black under bronze lamellar barding (gold rivets, a lapis hem), a broad bead collar,
//    a hammered bronze chamfron with a gold uraeus, leather girths with gold buckles and a cedar howdah
//    with gilded posts and a lapis cloth; bronze caps on the tail crest. The alpha is gilded.
// Rig: body (root, the trunk) -> neck -> head -> jaw; eye_l / eye_r on the head; tail1..tail5 chain;
// limb_fl -> lower_fl -> foot_fl (fr / bl / br). Faces +Z, LEFT = +X, origin on the ground under the
// trunk (rest pose: the belly sprawl). meta: height, radius, length, kind 'croc', nose, tailTip, spine
// (tail pivots, m), eyeY, saddleY (war), hit, headFrac. Sockets: mouth, jaw_tip, saddle (war).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, surfY, pebble, spots, tubeF, type Iris } from '../enemies/critterKit';
import { scute } from '../enemies/birdkit';
import { type F, type V, type Ramp, type Box, capF, ellF, boxF, smin, smax, frac, clamp, tone, shd, lit, faceUV, carve, boxAround, punct, sub, dot, cross, nrm, L3, facets, weave, hammer } from '../enemies/sdf';
import { curve } from './fish';
import { GOLD, LAPIS, CARN } from './sdfBoss';

export type CrocKind = 'lurker' | 'roller' | 'war' | 'hatch';

interface CPal { back: Ramp; band: Ramp; flank: Ramp; belly: Ramp; iris: Iris }
const BELLY = R5(0xfaf4d6, 0xeee6c0, 0xdcd2a4, 0xb8ac80, 0x7e7454);
const TOOTH = R5(0xfffcf0, 0xf4ecd6, 0xe2d6b6, 0xbcae8c, 0x7a6e54);
const MOUTH = R5(0xfaeab8, 0xf0dca0, 0xdcc684, 0xb4a060, 0x76683a);
const GUM = 0xd8a08a, TONGUE = 0xc88a7a, CLAW = 0x2a2218;
const SCAR = R5(0xe8dcc0, 0xd8caa8, 0xc4b490, 0xa08e6c, 0x6c5e46);
const MUD = R5(0xae9474, 0x927a5a, 0x765f44, 0x584530, 0x382a1c);
const BRONZE = R5(0xf6cc84, 0xd8a258, 0xb47e3a, 0x8a5c26, 0x56380e);
const LEATHER = R5(0x9a6640, 0x7c4e2e, 0x603a20, 0x462816, 0x2a180c);
const CEDAR = R5(0xc8925e, 0xa87444, 0x8a5a30, 0x684222, 0x422812);
const TURQ = R5(0x8ae0cc, 0x5ac4ae, 0x34a08a, 0x247664, 0x144a3e);
const PALS: Record<string, CPal> = {
  lurker: {
    back: R5(0x8c9258, 0x6e7444, 0x565c34, 0x3e4426, 0x262a16), band: R5(0x5a5e36, 0x444828, 0x33361e, 0x242616, 0x14160c),
    flank: R5(0xd0c888, 0xb4ac6c, 0x948e54, 0x706a3e, 0x46422a), belly: BELLY, iris: { lt: 0xeee08a, base: 0xb4a440, dk: 0x4a4416, pupil: 0x050504 },
  },
  sandbar: {
    back: R5(0xa8a272, 0x8a845a, 0x6e6a46, 0x524e32, 0x32301e), band: R5(0x6c6642, 0x544e32, 0x3e3a24, 0x2c2a1a, 0x1a180e),
    flank: R5(0xe4d8a0, 0xcabe84, 0xaa9e68, 0x82784c, 0x524a30), belly: BELLY, iris: { lt: 0xe8e8a0, base: 0xa8a850, dk: 0x42421a, pupil: 0x050504 },
  },
  alpha: {
    back: R5(0x6c7248, 0x525834, 0x3c4226, 0x2a2e1a, 0x16180e), band: R5(0x3e4228, 0x2e321c, 0x222414, 0x16180c, 0x0c0d06),
    flank: R5(0xaaa272, 0x8c8656, 0x6e6a42, 0x504c2e, 0x2e2c1a), belly: R5(0xf0e8c6, 0xe2d8b0, 0xccc094, 0xa89a70, 0x6e644a), iris: { lt: 0xffcc60, base: 0xe07c18, dk: 0x5c2808, pupil: 0x060302 },
  },
  roller: {
    back: R5(0x767258, 0x5c5944, 0x464432, 0x323024, 0x1c1b14), band: R5(0x46443a, 0x36342c, 0x282620, 0x1c1a16, 0x0e0d0b),
    flank: R5(0xa49a7a, 0x887e60, 0x6c644a, 0x504a36, 0x302c20), belly: R5(0xece2c4, 0xdcd0ae, 0xc6b890, 0xa29470, 0x6a6048), iris: { lt: 0xd8e4a0, base: 0x8aa048, dk: 0x34401a, pupil: 0x050504 },
  },
  war: {
    back: R5(0x50544a, 0x3a3e34, 0x2a2d25, 0x1d1f19, 0x0f100d), band: R5(0x2c2e26, 0x20221c, 0x171812, 0x0f100c, 0x070806),
    flank: R5(0x74725a, 0x5c5a46, 0x464434, 0x323024, 0x1c1b14), belly: R5(0xd8d0b0, 0xc8bf9c, 0xb2a884, 0x8c8264, 0x5a5240), iris: { lt: 0xffc060, base: 0xe06a14, dk: 0x5a2206, pupil: 0x060302 },
  },
  hatch: {
    back: R5(0xd0c866, 0xb0a84a, 0x928a36, 0x6e6828, 0x444016), band: R5(0x40402a, 0x2e2e1c, 0x202012, 0x15150c, 0x0a0a06),
    flank: R5(0xf4e88a, 0xe0d26a, 0xc4b650, 0x9a8c3a, 0x605622), belly: R5(0xfffbe6, 0xf8f0d0, 0xeee2b4, 0xcabc8c, 0x8a8060), iris: { lt: 0xfff070, base: 0xd8b42a, dk: 0x5a4a0e, pupil: 0x050504 },
  },
};

// the adult section table down the trunk, neck and tail: z, half width, upper and lower half height, axis y, squareness
const SEC: number[][] = [
  [-2.14, 0.008, 0.02, 0.02, 0.155, 2.2],
  [-1.86, 0.045, 0.07, 0.062, 0.165, 2.2],
  [-1.5, 0.08, 0.098, 0.088, 0.172, 2.2],
  [-1.1, 0.13, 0.12, 0.11, 0.182, 2.3],
  [-0.75, 0.19, 0.138, 0.128, 0.195, 2.5],
  [-0.5, 0.26, 0.15, 0.155, 0.205, 2.8],
  [-0.2, 0.31, 0.155, 0.175, 0.21, 2.9],
  [0.15, 0.315, 0.155, 0.18, 0.21, 2.9],
  [0.45, 0.295, 0.15, 0.17, 0.212, 2.8],
  [0.7, 0.245, 0.135, 0.145, 0.212, 2.7],
  [0.86, 0.215, 0.125, 0.128, 0.208, 2.6],
  [1.0, 0.2, 0.12, 0.115, 0.205, 2.6],
];
interface Sec { w: number; hu: number; hl: number; yc: number; n: number }
function secAdult(z: number): Sec {
  let i = 0;
  while (i < SEC.length - 2 && z > SEC[i + 1][0]) i++;
  const a = SEC[i], b = SEC[i + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), e = t * t * (3 - 2 * t);
  const L = (k: number) => a[k] + (b[k] - a[k]) * e;
  return { w: L(1), hu: L(2), hl: L(3), yc: L(4), n: L(5) };
}
/** a section SDF with separate upper and lower half heights (superellipse) */
function secF(x: number, y: number, S: Sec) {
  const up = y >= S.yc, h = up ? S.hu : S.hl;
  const q = Math.pow(Math.pow(Math.abs(x) / S.w, S.n) + Math.pow(Math.abs(y - S.yc) / h, S.n), 1 / S.n);
  return (q - 1) * Math.min(S.w, h);
}
/** an ellipsoid along unit axis d (radius ra), wide along w (radius rw), thin across both (radius rt) */
function ellAx(c: V, d: V, w: V, ra: number, rw: number, rt: number): F {
  const t = cross(d, w), m = Math.min(ra, rw, rt);
  return (x, y, z) => {
    const p: V = [x - c[0], y - c[1], z - c[2]];
    return (Math.hypot(dot(p, d) / ra, dot(p, w) / rw, dot(p, t) / rt) - 1) * m;
  };
}
/** a pale healed scar along a segment in the (a, b) plane: 1 on it, 2 on its lit lip */
function scarAt(a: number, b: number, p: [number, number, number, number], vs: number) {
  const da = p[2] - p[0], db = p[3] - p[1], L2 = da * da + db * db;
  const t = clamp(((a - p[0]) * da + (b - p[1]) * db) / L2, 0, 1);
  const d = Math.hypot(a - p[0] - da * t, b - p[1] - db * t);
  return d < vs * 0.75 ? 1 : d < vs * 1.7 ? 2 : 0;
}

function buildCroc(kind: CrocKind, alpha: boolean, variant: number): RigSpec {
  const juv = kind === 'hatch', war = kind === 'war', roll = kind === 'roller';
  const S = roll ? 1.16 : war ? 1.28 : juv ? 0.14 : 1;
  const VS = juv ? 1 / 26 : 1 / 44, HVS = juv ? 1 / 34 : 1 / 64, EVS = juv ? 1 / 70 : 1 / 120;
  const name = `nile_${juv ? 'hatchling' : war ? 'war_croc' : roll ? 'croc_roller' : 'croc'}${alpha ? '_alpha' : variant ? '_v' + variant : ''}`;
  const cb = new CB(name, VS);
  const P = juv ? PALS.hatch : war ? PALS.war : roll ? PALS.roller : alpha ? PALS.alpha : variant === 1 ? PALS.sandbar : PALS.lurker;
  const seed = (kind.length * 13 + variant * 7 + (alpha ? 3 : 0)) | 0;
  const METALS = new Set<number>();
  for (const r of [BRONZE, GOLD]) for (const c of [r.hi, r.lt, r.base, r.sh, r.dk]) METALS.add(c);
  const flags = (c: number) => (METALS.has(c) ? VF.SOLID | VF.METAL : VF.SOLID);

  // ---------------------------------------------------------------- the frame
  const hk = juv ? 1.32 : 1;
  const zP = -0.6, zS = juv ? 0.5 : 0.62, zN = juv ? 0.75 : 0.94, zH = zN - 0.03, HL = (juv ? 0.48 : 0.68) * hk, zTip = zH + HL;
  const zs = juv ? 0.92 : 1;
  const tp = [-0.57, -0.93, -1.26, -1.58, -1.86].map((z) => z * zs), TIP = -2.14 * zs;
  const sec = (z: number): Sec => {
    const s = secAdult(juv ? (z < 0 ? z / 0.92 : z / 0.8) : z);
    if (juv) {
      s.w *= 1.1;
      s.hu *= 1.06;
    }
    return s;
  };
  const trunk0: F = (x, y, z) => {
    let d = secF(x, y, sec(z));
    if (z < TIP) d = Math.max(d, TIP - z);
    return d;
  };
  const xk = juv ? 1.1 : 1;
  const masses = [
    ellF([0.24 * xk, 0.19, zS - 0.1], [0.1, 0.1, 0.13]), ellF([-0.24 * xk, 0.19, zS - 0.1], [0.1, 0.1, 0.13]),
    ellF([0.23 * xk, 0.19, zP + 0.12], [0.12, 0.115, 0.16]), ellF([-0.23 * xk, 0.19, zP + 0.12], [0.12, 0.115, 0.16]),
  ];
  // a row of enlarged tubercles down each upper flank
  const tub: { f: F; z: number }[] = [];
  if (!juv) for (let z = zP + 0.02; z < zS; z += 0.075) for (const s of [1, -1]) {
    const Sz = sec(z), y = Sz.yc + Sz.hu * 0.3, x = Sz.w * Math.pow(1 - 0.3 ** Sz.n, 1 / Sz.n);
    tub.push({ f: ellF([s * (x - 0.004), y, z], [0.022, 0.018, 0.026]), z });
  }
  const bodyBase: F = (x, y, z) => {
    let d = trunk0(x, y, z);
    if (z > zP - 0.2 && z < zS + 0.2 && Math.abs(x) > 0.08) for (const m of masses) d = smin(d, m(x, y, z), 0.06);
    return smax(d, 0.03 - y, 0.03);
  };
  // keeled osteoderms: six paramedian rows from the hips onto the neck (the nuchal shield is bigger)
  const KS = 0.075;
  const keelRows = new Map<number, { f: F; c: V; big: boolean }[]>();
  const kRow = (z: number) => Math.round((zS + 0.3 - z) / KS);
  for (let r = 0; ; r++) {
    const z = zS + 0.3 - r * KS;
    if (z < zP - 0.03) break;
    const list: { f: F; c: V; big: boolean }[] = [];
    const nuchal = z > zS + 0.05;
    const cols = juv ? [0.06, 0.15] : nuchal ? [0.06] : [0.05, 0.12, 0.19];
    for (const x0 of cols) for (const s of [1, -1]) {
      const x = s * x0 * xk;
      const y = surfY(bodyBase, x, z, 0.6, 0.15, 0.004);
      if (y === null) continue;
      const big = nuchal && z < zN - 0.06;
      const h = alpha ? 1.35 : 1;
      list.push({ f: ellF([x, y + 0.002, z], big ? [0.034, 0.03 * h, 0.042] : [0.016, 0.02 * h, 0.03], [0.3, 0, 0]), c: [x, y, z], big });
    }
    keelRows.set(r, list);
  }
  const keelF = (x: number, y: number, z: number) => {
    const r = kRow(z);
    let d = 1;
    for (let k = r - 1; k <= r + 1; k++) for (const kk of keelRows.get(k) ?? []) d = Math.min(d, kk.f(x, y, z));
    return d;
  };
  const keelAt = (x: number, y: number, z: number) => {
    const r = kRow(z);
    for (let k = r - 1; k <= r + 1; k++) for (const kk of keelRows.get(k) ?? []) if (kk.f(x, y, z) < 0.006) return kk;
    return null;
  };
  // the tail crest: two rows of upright keeled scales that merge into one
  const crest: { f: F; c: V; h: number }[] = [];
  for (let z = tp[0] - 0.02; z > TIP + 0.06; z -= 0.062) {
    const Sz = sec(z);
    const hh = (0.024 + Sz.hu * 0.3) * (alpha ? 1.25 : 1);
    if (z > -1.4 * zs) for (const s of [1, -1]) {
      const c: V = [s * Sz.w * 0.42, Sz.yc + Sz.hu * 0.86, z];
      crest.push({ f: ellF([c[0], c[1] + hh * 0.5, z], [0.013, hh, 0.032], [0.3, 0, s * 0.2]), c, h: hh });
    }
    else {
      const c: V = [0, Sz.yc + Sz.hu * 0.97, z];
      crest.push({ f: ellF([0, c[1] + hh * 0.55, z], [0.013, hh * 1.15, 0.034], [0.3, 0, 0]), c, h: hh * 1.15 });
    }
  }
  const crestF = (x: number, y: number, z: number) => {
    let d = 1;
    for (const c of crest) if (Math.abs(z - c.c[2]) < 0.06) d = Math.min(d, c.f(x, y, z));
    return d;
  };
  const tubF = (x: number, y: number, z: number) => {
    let d = 1;
    for (const t of tub) if (Math.abs(z - t.z) < 0.05) d = Math.min(d, t.f(x, y, z));
    return d;
  };
  const trunkF: F = (x, y, z) => {
    let d = bodyBase(x, y, z);
    if (y > 0.2) d = smin(d, keelF(x, y, z), 0.012);
    if (z < tp[0] + 0.03 && y > 0.18) d = Math.min(d, crestF(x, y, z));
    if (tub.length && y > 0.18 && Math.abs(x) > 0.15) d = smin(d, tubF(x, y, z), 0.01);
    return d;
  };

  // ---------------------------------------------------------------- skin painting
  const banded = (x: number, z: number) => {
    if (z > zS + 0.05) return false;
    const p = z < zP ? 0.3 * zs : 0.36;
    return frac((z - 0.04 * Math.sin(x * 12 + z * 3)) / p) < (z < zP ? 0.4 : 0.3);
  };
  const scars: [number, number, number, number][] = alpha || roll ? [[0.02, 0.1, 0.17, -0.12], [-0.03, -0.25, -0.18, -0.42], [0.06, 0.36, 0.2, 0.25]] : [];
  if (roll && alpha) scars.push([-0.08, 0.3, -0.22, 0.1], [0.04, -0.05, 0.18, -0.3]);
  const mudLine = (z: number) => sec(z).yc - 0.025 + 0.018 * Math.sin(z * 9) + (frac(z * 6.3) < 0.12 ? 0.05 : 0);
  const skin = (x: number, y: number, z: number, n: V, vs: number) => {
    const Sz = sec(z), ax = Math.abs(x);
    const v = y >= Sz.yc ? (y - Sz.yc) / Sz.hu : (y - Sz.yc) / Sz.hl;
    if (roll && y < mudLine(z) && n[1] > -0.6) {
      // river mud caked to a wavy line, cracked as it dried
      const c = tone(MUD, n, 0.05);
      const [dd] = facets(x, y * 1.4, z, 0.05);
      return dd < vs * 0.5 ? shd(MUD, c) : c;
    }
    if (v < -0.5 && n[1] < -0.2) {
      const c = tone(P.belly, n, 0.25);
      const k = scute(x, z, vs, 4, 5);
      return k === 1 ? shd(P.belly, c) : k === 2 ? lit(P.belly, c) : c;
    }
    if (scars.length && n[1] > 0.4) for (const s of scars) {
      const k = scarAt(x, z, s, vs);
      if (k) return k === 1 ? tone(SCAR, n, 0.1) : lit(P.back, tone(P.back, n, 0.1));
    }
    const R = banded(x, z) ? P.band : v > 0.3 || n[1] > 0.5 ? P.back : P.flank;
    const c = tone(R, n, 0.05);
    if (n[1] > 0.45 && ax < Sz.w * 0.8) {
      // the dorsal shield (tail: square scales in transverse rings)
      const k = z < tp[0] ? scute(x, z, vs, 4, 3) : scute(x, z, vs, 5, 5);
      return k === 1 ? shd(R, shd(R, c)) : k === 2 ? lit(R, c) : c;
    }
    const [a, b] = faceUV(x, y, z, n);
    if (z < tp[0]) {
      const k = scute(b, z, vs, 3, 3);
      if (spots(a, b, vs, 8, 1.6, false, seed + 1) === 1 && v > -0.3) return k === 1 ? shd(P.band, tone(P.band, n)) : tone(P.band, n);
      return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
    }
    if (v > -0.35 && spots(a, b, vs, 7, 1.7, false, seed) === 1) return tone(P.band, n);
    const k = pebble(a, b, vs, 3, 3);
    return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
  };
  const keelPaint = (x: number, y: number, z: number, n: V) => {
    const kk = keelAt(x, y, z);
    if (!kk) return null;
    const R = banded(x, z) ? P.band : P.back;
    return y > kk.c[1] + (kk.big ? 0.022 : 0.014) ? lit(R, tone(R, n, 0.25)) : tone(R, n, 0.1);
  };

  // ---------------------------------------------------------------- war gear on the trunk and neck
  const hemY = (z: number) => sec(z).yc - 0.035 - 0.02 * Math.abs(Math.sin(((z - zP) * Math.PI) / 0.08));
  const bardF: F = (x, y, z) => Math.max(bodyBase(x, y, z) - 0.03, hemY(z) - y, zP + 0.0 - z, z - (zS + 0.04));
  const girthZ = [zS - 0.2, zP + 0.24];
  const girthF: F = (x, y, z) => {
    let d = 1;
    for (const g of girthZ) d = Math.min(d, Math.max(bodyBase(x, y, z) - 0.042, Math.abs(z - g) - 0.03));
    return d;
  };
  const platY = 0.21 + 0.155 + 0.075;
  const HW = 0.2, HLn = 0.27;
  const plat = boxF([0, platY, 0], [HW, 0.024, HLn], 0.012);
  const corners = [1, -1].flatMap((sx) => [1, -1].map((sz): V => [sx * (HW - 0.02), platY, sz * (HLn - 0.02)]));
  const posts = corners.map((c) => capF(c, [c[0], c[1] + 0.17, c[2]], 0.024, 0.02));
  // lotus capitals: a flared bell under a carnelian bud
  const finials = corners.map((c) => (x: number, y: number, z: number) => Math.min(capF([c[0], c[1] + 0.16, c[2]], [c[0], c[1] + 0.2, c[2]], 0.022, 0.04)(x, y, z), ellF([c[0], c[1] + 0.215, c[2]], [0.026, 0.03, 0.026])(x, y, z)));
  const rails = [1, -1].map((sx) => boxF([sx * (HW - 0.02), platY + 0.065, 0], [0.012, 0.045, HLn - 0.04], 0.006));
  const clothF: F = (x, y, z) => Math.max(bodyBase(x, y, z) - 0.05, Math.abs(z) - (HLn - 0.02), sec(z).yc + 0.0 - y, y - platY);
  const howdahF: F = (x, y, z) => {
    let d = Math.min(plat(x, y, z), clothF(x, y, z));
    for (const p of posts) d = Math.min(d, p(x, y, z));
    for (const r of rails) d = Math.min(d, r(x, y, z));
    for (const f of finials) d = Math.min(d, f(x, y, z));
    return d;
  };
  const LAM = alpha ? GOLD : BRONZE;
  const bardPaint = (x: number, y: number, z: number, n: V, vs: number) => {
    const Sz = sec(z);
    const c = tone(LAM, n, 0.12);
    const hy = hemY(z);
    if (y < hy + vs * 3) return y < hy + vs * 1.2 ? tone(GOLD, n, 0.2) : tone(LAPIS, n, 0.1); // the lapis hem with a gold edge
    // overlapping lamellae: rows along z, plates round the section; a gold rivet atop each plate
    const row = Math.floor((z - zP) / 0.08), fz = (z - zP) / 0.08 - row;
    const arc = Math.atan2(y - Sz.yc, Math.abs(x)) * Sz.w;
    const col = Math.floor(arc / 0.07 + (row & 1) * 0.5), fa = arc / 0.07 + (row & 1) * 0.5 - col;
    if (fz < 0.14) return shd(LAM, shd(LAM, c)); // the overlap shadow
    if (fa < 0.1) return shd(LAM, c);
    if (fz > 0.72 && fz < 0.86 && Math.abs(fa - 0.5) < 0.12) return alpha ? tone(LAPIS, n, 0.2) : tone(GOLD, n, 0.3);
    if (fz > 0.86) return lit(LAM, c);
    return alpha && (row & 1) && Math.abs(Sz.yc - y) < 0.1 ? tone(LAPIS, n, 0.1) : c;
  };
  const howdahPaint = (x: number, y: number, z: number, n: V, vs: number) => {
    for (const f of finials) if (f(x, y, z) < vs * 0.4) return y > platY + 0.2 ? tone(CARN, n, 0.2) : frac(Math.atan2(z, x) * 5) < 0.3 ? shd(GOLD, tone(GOLD, n, 0.2)) : tone(GOLD, n, 0.2);
    for (const p of posts) if (p(x, y, z) < vs * 0.4) return frac(y / (vs * 3)) < 0.3 ? tone(LAPIS, n, 0.2) : tone(GOLD, n, 0.2);
    for (const r of rails) if (r(x, y, z) < vs * 0.4) {
      // the side screens: cedar panels framed in gold
      if (y > platY + 0.1 || y < platY + 0.03 || frac(z / 0.16) < 0.12) return tone(GOLD, n, 0.2);
      const c = tone(CEDAR, n, 0.1);
      return frac(y / (vs * 2)) < 0.5 ? shd(CEDAR, c) : c;
    }
    if (plat(x, y, z) < vs * 0.4) {
      if (Math.abs(x) > HW - vs * 1.6 || Math.abs(z) > HLn - vs * 1.6) return tone(GOLD, n, 0.2);
      if (n[1] > 0.5) {
        // the seat cloth on the boards: lapis weave with a gold border
        const C = alpha ? CARN : LAPIS, cc = tone(C, n, 0.1);
        if (Math.abs(x) > HW - vs * 3 || Math.abs(z) > HLn - vs * 3) return tone(GOLD, n, 0.1);
        const k = weave(x, z, vs, 3, 4);
        return k === 1 ? shd(C, cc) : k === 2 ? lit(C, cc) : cc;
      }
      const cc = tone(CEDAR, n, 0.1);
      return frac(z / (vs * 4)) < 0.25 ? shd(CEDAR, cc) : cc; // plank ends
    }
    // the cloth hanging over the barding: weave, a gold stripe and a fringe
    const C = alpha ? CARN : LAPIS, cc = tone(C, n, 0.05), yc = sec(z).yc;
    if (y < yc + vs * 1.2) return frac(z / (vs * 2)) < 0.5 ? tone(GOLD, n, 0.1) : shd(C, cc);
    if (y < yc + vs * 3.2 && y > yc + vs * 2.2) return tone(GOLD, n, 0.15);
    const k = weave(z, y, vs, 3, 4);
    return k === 1 ? shd(C, cc) : k === 2 ? lit(C, cc) : cc;
  };
  const girthPaint = (x: number, y: number, z: number, n: V, vs: number) => {
    let g = girthZ[0];
    for (const q of girthZ) if (Math.abs(z - q) < Math.abs(z - g)) g = q;
    if (x > 0.2 && Math.abs(y - sec(z).yc) < 0.05) return Math.abs(y - sec(z).yc) < 0.03 && Math.abs(z - g) < 0.016 ? LEATHER.dk : tone(GOLD, n, 0.2); // the buckle
    const c = tone(LEATHER, n, 0.1);
    if (Math.abs(Math.abs(z - g) - 0.022) < vs * 0.5) return frac((x + y) / (vs * 3)) < 0.6 ? lit(LEATHER, c) : shd(LEATHER, c); // stitched edges
    return c;
  };
  // the broad bead collar on the neck
  const collarZ = zS + 0.16;
  const collarF: F = (x, y, z) => Math.max(bodyBase(x, y, z) - 0.028, Math.abs(z - collarZ) - 0.075, sec(z).yc - 0.07 - y);
  const collarPaint = (x: number, y: number, z: number, n: V, vs: number) => {
    const f = (z - (collarZ - 0.075)) / 0.15;
    const band = Math.floor(f * 6), tick = frac(Math.atan2(y - sec(z).yc, x) * 9 + band * 0.5) < 0.18;
    if (band <= 0 || band >= 5 || frac(f * 6) < 0.18) return tone(GOLD, n, 0.2);
    const R = [GOLD, LAPIS, CARN, TURQ, LAPIS][band] ?? LAPIS;
    const c = tone(R, n, 0.15);
    return tick ? shd(R, c) : c;
  };

  // ---------------------------------------------------------------- body (root): trunk to the first tail joint
  const ov = VS * 1.5;
  const bodyBox: Box = [[-0.62, 0.0, tp[0] - 0.08], [0.62, war ? 0.72 : 0.5, zS + 0.1]];
  cb.p('body', undefined, [0, 0.21, 0]);
  cb.rast('body', bodyBox, (x, y, z) => {
    let d = Math.max(trunkF(x, y, z), tp[0] - ov - z, z - (zS + 0.03));
    if (war) d = Math.min(d, bardF(x, y, z), girthF(x, y, z), howdahF(x, y, z));
    return d;
  }, (x, y, z, n, d) => {
    if (d < -VS * 2.5) return P.back.base;
    if (war) {
      if (howdahF(x, y, z) < VS * 0.4) return howdahPaint(x, y, z, n, VS);
      if (girthF(x, y, z) < VS * 0.4) return girthPaint(x, y, z, n, VS);
      if (bardF(x, y, z) < VS * 0.4) return bardPaint(x, y, z, n, VS);
    }
    if (y > 0.25) {
      const kp = keelPaint(x, y, z, n);
      if (kp !== null) return kp;
    }
    if (tub.length && y > 0.18 && tubF(x, y, z) < 0.004) return lit(P.flank, tone(P.flank, n, 0.15));
    return skin(x, y, z, n, VS);
  }, flags);

  // ---------------------------------------------------------------- neck: nuchal shield, the collar, the roller's arrows
  const arrows: { shaft: F; head: F; vane: F; d: V; b: V }[] = [];
  if (roll) {
    const mk = (b: V, dir: V, L: number) => {
      const d = nrm(dir), w = nrm(cross(d, [1, 0, 0])), at = (k: number): V => [b[0] + d[0] * k, b[1] + d[1] * k, b[2] + d[2] * k];
      arrows.push({ shaft: capF(b, at(L), 0.011, 0.01), head: ellAx(at(-0.02), d, w, 0.05, 0.026, 0.008), vane: (x, y, z) => Math.min(ellAx(at(L - 0.045), d, w, 0.05, 0.024, 0.005)(x, y, z), ellAx(at(L - 0.045), d, cross(d, w), 0.05, 0.024, 0.005)(x, y, z)), d, b });
    };
    mk([0.1, 0.33, zS + 0.16], [0.35, 1, -0.45], 0.34);
    if (alpha) mk([-0.16, 0.3, zS + 0.02], [-0.6, 0.8, -0.3], 0.3);
  }
  const arrowF = (x: number, y: number, z: number) => {
    let d = 1;
    for (const a of arrows) d = Math.min(d, a.shaft(x, y, z), a.head(x, y, z), a.vane(x, y, z));
    return d;
  };
  cb.p('neck', 'body', [0, 0.21, zS - 0.04]);
  cb.rast('neck', [[-0.5, 0.0, zS - 0.1], [0.5, 0.75, zN + 0.08]], (x, y, z) => {
    let d = Math.max(trunkF(x, y, z), zS - 0.06 - z, z - (zN + 0.03));
    if (war) d = Math.min(d, collarF(x, y, z));
    if (arrows.length) d = Math.min(d, arrowF(x, y, z));
    return d;
  }, (x, y, z, n, d) => {
    if (d < -VS * 2.5) return P.back.base;
    for (const a of arrows) {
      if (a.head(x, y, z) < VS * 0.4) return tone(BRONZE, n, 0.15);
      if (a.vane(x, y, z) < VS * 0.4) return frac(dot(sub([x, y, z], a.b), a.d) / (VS * 2)) < 0.5 ? 0xe8e0d0 : 0x8a2a1a;
      if (a.shaft(x, y, z) < VS * 0.4) return frac(dot(sub([x, y, z], a.b), a.d) / (VS * 5)) < 0.2 ? CEDAR.sh : tone(CEDAR, n, 0.1);
    }
    if (war && collarF(x, y, z) < VS * 0.4) return collarPaint(x, y, z, n, VS);
    if (y > 0.25) {
      const kp = keelPaint(x, y, z, n);
      if (kp !== null) return kp;
    }
    return skin(x, y, z, n, VS);
  }, flags);

  // ---------------------------------------------------------------- the head (fine grid)
  const LIP = 0.165;
  const hW = curve([[0, 0.205], [0.12, 0.19], [0.25, 0.158], [0.4, 0.13], [0.55, 0.108], [0.72, 0.086], [0.86, 0.072], [0.93, 0.082], [1, 0.056]]);
  const hU = curve([[0, 0.145], [0.15, 0.155], [0.28, 0.125], [0.45, 0.097], [0.75, 0.08], [0.92, 0.068], [1, 0.045]]);
  const hD = curve([[0, 0.075], [0.15, 0.068], [0.4, 0.046], [0.8, 0.033], [1, 0.026]]);
  const ht = (z: number) => (z - zH) / HL;
  const wk = juv ? hk * 1.08 : 1;
  const zE = zH + 0.13 * hk, ER = juv ? 0.045 : 0.028;
  const EYE: V = [0.08 * hk, LIP + 0.165 * hk, zE + 0.008 * hk];
  const orbit = [1, -1].map((s) => ellF([s * EYE[0], EYE[1] - 0.012 * hk, zE], [0.046 * hk, 0.036 * hk, 0.052 * hk]));
  const lid = [1, -1].map((s) => capF([s * EYE[0] * 0.95, EYE[1] + ER * 0.72, zE - 0.03 * hk], [s * EYE[0] * 1.05, EYE[1] + ER * 0.62, zE + 0.03 * hk], 0.013 * hk, 0.01 * hk));
  const cheek = [1, -1].map((s) => ellF([s * 0.15 * wk, LIP + 0.04 * hk, zH + 0.05 * hk], [0.075 * hk, 0.065 * hk, 0.1 * hk]));
  const nos = ellF([0, LIP + 0.056 * hk, zTip - 0.045 * hk], [0.042 * hk, 0.03 * hk, 0.042 * hk]);
  const snoutTip = ellF([0, LIP + 0.012, zTip - 0.032 * hk], [0.056 * wk, 0.042 * hk, 0.05 * hk]);
  const skullF: F = (x, y, z) => {
    const t = clamp(ht(z), 0, 1);
    let d = secF(x, y, { w: hW(t) * wk, hu: hU(t) * hk * (juv ? 1.1 : 1), hl: 0.014 * hk, yc: LIP, n: 3 });
    d = Math.max(d, zH - 0.07 - z, z - zTip);
    d = smin(d, snoutTip(x, y, z), 0.025 * hk);
    d = smin(d, nos(x, y, z), 0.02 * hk);
    const s = x >= 0 ? 0 : 1;
    if (z < zH + 0.26 * hk) {
      d = smin(d, orbit[s](x, y, z), 0.03 * hk);
      d = smin(d, cheek[s](x, y, z), 0.04 * hk);
      d = smin(d, lid[s](x, y, z), 0.012 * hk);
    }
    return Math.max(d, LIP - 0.016 * hk - y);
  };
  const jawF: F = (x, y, z) => {
    const t = clamp(ht(z), 0, 1);
    let d = secF(x, y, { w: hW(t) * wk * 0.93, hu: 0.012 * hk, hl: hD(t) * hk, yc: LIP - 0.004, n: 2.6 });
    d = Math.max(d, zH - 0.09 * hk - z, z - (zTip - 0.008));
    const s = x >= 0 ? 0 : 1;
    if (z < zH + 0.2 * hk) d = smin(d, ellF([(s ? -1 : 1) * 0.15 * wk, LIP - 0.035 * hk, zH + 0.01], [0.07 * hk, 0.06 * hk, 0.1 * hk])(x, y, z), 0.04 * hk);
    return Math.max(d, y - (LIP + 0.012 * hk));
  };
  // teeth: an uneven fence; the upper ones hang outside the lower jaw, the fourth lower one shows in its notch
  const upT: { f: F; z: number }[] = [], loT: { f: F; z: number }[] = [];
  let ti = 0;
  for (let z = zH + 0.1 * hk; z < zTip - 0.025 * hk; z += 0.042 * hk, ti++) {
    const t = ht(z), w = hW(t) * wk, wj = w * 0.93;
    const big = ti === 3 || ti === 9 || ti === 10;
    const r0 = (juv ? 0.6 : 1.15) * HVS;
    for (const s of [1, -1]) {
      if (roll && ti === 6 && s > 0) continue; // the broken tooth
      upT.push({ f: capF([s * (w - HVS * 0.9), LIP + HVS * 0.3, z], [s * (w - HVS * 0.5), LIP - (big ? 0.034 : 0.022) * hk, z + 0.004], r0, HVS * 0.35), z });
      const fourth = ti === 1;
      loT.push({ f: capF([s * (wj - HVS * (fourth ? 0.1 : 0.9)), LIP - 0.003, z + 0.021 * hk], [s * (wj + (fourth ? HVS * 0.7 : -HVS * 0.5)), LIP + (fourth ? 0.05 : 0.02) * hk, z + 0.023 * hk], r0 * 0.95, HVS * 0.35), z });
    }
  }
  const upTF = (x: number, y: number, z: number) => {
    let d = 1;
    for (const t of upT) if (Math.abs(z - t.z) < 0.05) d = Math.min(d, t.f(x, y, z));
    return d;
  };
  const loTF = (x: number, y: number, z: number) => {
    let d = 1;
    for (const t of loT) if (Math.abs(z - t.z) < 0.06) d = Math.min(d, t.f(x, y, z));
    return d;
  };
  // the war chamfron: a hammered bronze plate down the snout with a gold rim, and a gold uraeus at the brow
  const chamF: F = (x, y, z) => Math.max(skullF(x, y, z) - 0.014, LIP + 0.04 * hk - y, zE + 0.05 - z, z - (zTip - 0.1), Math.abs(x) - (0.06 - (z - zE) * 0.03));
  const uBody = tubeF([[0, LIP + 0.12, zE + 0.07], [0, LIP + 0.17, zE + 0.08], [0, LIP + 0.22, zE + 0.11], [0, LIP + 0.245, zE + 0.15]], alpha ? 0.016 : 0.013, alpha ? 0.012 : 0.01, 16);
  const uHood = ellF([0, LIP + 0.22, zE + 0.11], [alpha ? 0.04 : 0.032, 0.04, 0.008], [-0.5, 0, 0]);
  const uraeusF: F = (x, y, z) => Math.min(uBody.f(x, y, z), uHood(x, y, z));
  const headBox: Box = [[-0.34, LIP - 0.04, zH - 0.12], [0.34, LIP + 0.3 * hk + (war ? 0.12 : 0), zTip + 0.04]];
  cb.p('head', 'neck', [0, 0.2, zH], HVS);
  cb.rast('head', headBox, (x, y, z) => {
    let d = Math.min(skullF(x, y, z), upTF(x, y, z));
    if (war) d = Math.min(d, chamF(x, y, z), uraeusF(x, y, z));
    return d;
  }, (x, y, z, n, d) => {
    if (d < -HVS * 2.5) return P.back.base;
    if (upTF(x, y, z) < HVS * 0.35) return Math.abs(y - LIP) < HVS * 1.2 ? tone(TOOTH, n, -0.3) : tone(TOOTH, n, 0.2);
    if (war) {
      if (uraeusF(x, y, z) < HVS * 0.4) return uHood(x, y, z) < HVS * 0.4 && Math.abs(x) < 0.012 ? tone(TURQ, n, 0.2) : tone(GOLD, n, 0.25);
      if (chamF(x, y, z) < HVS * 0.4 && skullF(x, y, z) > HVS * 0.2) {
        const xs = Math.abs(x), edge = z < zE + 0.05 + HVS * 2 || z > zTip - 0.1 - HVS * 2 || xs > 0.06 - (z - zE) * 0.03 - HVS * 1.6;
        if (edge) return tone(GOLD, n, 0.2);
        return xs < HVS * 0.8 ? tone(GOLD, n, 0.1) : hammer(BRONZE, tone(BRONZE, n, 0.12), x, y, z, n, 0.04);
      }
    }
    const t = ht(z), ax = Math.abs(x), s = x >= 0 ? 0 : 1;
    const dl = y - LIP;
    if (dl < HVS * 1.4 && n[1] < -0.3) return ax > hW(t) * wk * 0.8 ? GUM : frac(z / (HVS * 4)) < 0.25 ? shd(MOUTH, MOUTH.base) : MOUTH.base; // the palate
    const de = Math.hypot(ax - EYE[0], y - EYE[1], z - EYE[2]);
    if (de < ER * 1.3) return tone(P.band, n, 0.1); // the lid rim
    if (lid[s](x, y, z) < HVS * 0.5) {
      const c = tone(P.back, n, 0.15);
      return frac((z - zE) / (HVS * 3)) < 0.34 ? shd(P.back, c) : c; // the scaled upper lid
    }
    if (scars.length && n[1] > 0.3 && scarAt(x, z, [0.0, zH + 0.32, 0.06, zH + 0.52], HVS) === 1) return tone(SCAR, n);
    if (n[1] > 0.55) {
      // the skull table: big plates behind the eyes; the snout: pitted dermal bone with dark spots
      const R = P.back;
      const c = tone(R, n, 0.05);
      if (z < zE - 0.02) {
        const k = scute(x, z, HVS, 6, 6);
        return k === 1 ? shd(R, shd(R, c)) : k === 2 ? lit(R, c) : c;
      }
      if (spots(x, z, HVS, 9, 2.2, false, seed + 3) === 1) return tone(P.band, n);
      return punct(x, z, HVS, 3) ? shd(R, c) : c;
    }
    // the snout and cheek sides: flank colour with dark spots, a row of sense-organ dots above the lip
    const c = tone(P.flank, n, 0);
    const [a, b] = faceUV(x, y, z, n);
    if (dl < 0.03 * hk && z > zH + 0.12 && punct(a, b, HVS, 3)) return P.flank.dk;
    if (spots(a, b, HVS, 8, 1.8, false, seed + 5) === 1) return tone(P.band, n);
    const k = pebble(a, b, HVS, 3, 3);
    return k === 1 ? shd(P.flank, c) : c;
  }, flags);
  const hd = cb.get('head').s;
  for (const s of [1, -1]) {
    carve(hd, boxAround([s * EYE[0], EYE[1], EYE[2]], ER * 1.6), ellF([s * EYE[0], EYE[1], EYE[2]], [ER * 1.06, ER * 1.06, ER * 1.06]));
    carve(hd, boxAround([s * 0.02 * hk, LIP + 0.082 * hk, zTip - 0.04 * hk], 0.03), ellF([s * 0.02 * hk, LIP + 0.084 * hk, zTip - 0.04 * hk], [0.009 * hk, 0.011 * hk, 0.012 * hk])); // nostrils
    carve(hd, boxAround([s * 0.15 * wk, LIP + 0.13 * hk, zH + 0.02], 0.05), capF([s * 0.145 * wk, LIP + 0.13 * hk, zH - 0.01], [s * 0.16 * wk, LIP + 0.128 * hk, zH + 0.05 * hk], 0.008, 0.008)); // ear slits
  }
  if (juv) cb.rast('head', boxAround([0, LIP + 0.075 * hk, zTip - 0.02 * hk], 0.03), ellF([0, LIP + 0.075 * hk, zTip - 0.02 * hk], [0.012, 0.012, 0.012]), (_x, y) => (y > LIP + 0.08 * hk ? TOOTH.hi : TOOTH.base)); // the egg tooth

  // ---------------------------------------------------------------- the jaw (hinge far back)
  cb.p('jaw', 'head', [0, LIP - 0.005, zH + 0.02 * hk], HVS);
  cb.rast('jaw', [[-0.34, LIP - 0.12, zH - 0.14], [0.34, LIP + 0.08 * hk, zTip + 0.03]], (x, y, z) => Math.min(jawF(x, y, z), loTF(x, y, z)), (x, y, z, n, d) => {
    if (d < -HVS * 2.5) return P.belly.base;
    if (loTF(x, y, z) < HVS * 0.35) return Math.abs(y - LIP) < HVS * 1.2 ? tone(TOOTH, n, -0.3) : tone(TOOTH, n, 0.2);
    const t = ht(z), ax = Math.abs(x);
    if (y > LIP - HVS * 1.5 && n[1] > 0.3) return ax > hW(t) * wk * 0.78 ? GUM : ax < 0.05 && t > 0.15 && t < 0.6 ? TONGUE : tone(MOUTH, n, 0.1);
    if (n[1] < -0.3) {
      // throat and chin: small square scutes
      const c = tone(P.belly, n, 0.3);
      const k = scute(x, z, HVS, 5, 5);
      return k === 1 ? shd(P.belly, c) : c;
    }
    const c = tone(P.flank, n, 0);
    const [a, b] = faceUV(x, y, z, n);
    if (LIP - y < 0.03 * hk && punct(a, b, HVS, 3)) return P.flank.dk;
    if (spots(a, b, HVS, 8, 1.6, false, seed + 9) === 1) return tone(P.band, n);
    const k = pebble(a, b, HVS, 3, 3);
    return k === 1 ? shd(P.flank, c) : c;
  }, flags);

  // ---------------------------------------------------------------- eyes: slit pupils
  for (const s of [1, -1]) {
    const c: V = [s * EYE[0], EYE[1], EYE[2]];
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    cb.p(nm, 'head', c, EVS);
    cb.rast(nm, boxAround(c, ER * 1.3), ellF(c, [ER, ER * 0.92, ER]), eyePaint(c, ER, [s * 0.62, 0.6, 0.5], P.iris, { slit: true, pupil: 0.42, catchSide: -s }), eyeFlags(P.iris));
  }

  // ---------------------------------------------------------------- the tail: five links, a double crest that merges
  for (let k = 0; k < 5; k++) {
    const nm = 'tail' + (k + 1), z0 = tp[k], z1 = k < 4 ? tp[k + 1] : TIP - 0.01;
    const S0 = sec(z0);
    cb.p(nm, k ? 'tail' + k : 'body', [0, S0.yc, z0]);
    const stub = ellF([0, S0.yc, z0], [S0.w * 0.85, S0.hu * 0.85, S0.w * 0.5]);
    cb.rast(nm, [[-0.34, 0.0, z1 - 0.05], [0.34, 0.52, z0 + 0.12]], (x, y, z) => Math.min(Math.max(trunkF(x, y, z), z - (z0 + ov), z1 - ov - z), stub(x, y, z)), (x, y, z, n, d) => {
      if (d < -VS * 2.5) return P.back.base;
      if (y > 0.18) for (const c of crest) if (Math.abs(z - c.c[2]) < 0.05 && c.f(x, y, z) < 0.006) {
        if (war && k < 3) return y > c.c[1] + c.h * 1.2 ? tone(GOLD, n, 0.25) : tone(BRONZE, n, 0.15);
        const R = banded(x, z) ? P.band : P.back;
        return y > c.c[1] + c.h * 0.95 ? lit(R, tone(R, n, 0.3)) : tone(R, n, 0.08);
      }
      return skin(x, y, z, n, VS);
    }, flags);
  }

  // ---------------------------------------------------------------- legs: sprawled, five clawed fingers, four webbed toes
  const lk = juv ? 1.15 : 1;
  const limbPaint = (x: number, y: number, z: number, n: V, d: number) => {
    if (d < -VS * 2.5) return P.flank.base;
    if (roll && y < 0.11 && n[1] > -0.6) {
      const c = tone(MUD, n, 0.05);
      return facets(x, y * 1.4, z, 0.05)[0] < VS * 0.5 ? shd(MUD, c) : c;
    }
    if (n[1] < -0.3) return tone(P.belly, n, 0.2);
    const R = n[1] > 0.35 ? P.back : P.flank;
    const c = tone(R, n, 0.04);
    const [a, b] = faceUV(x, y, z, n);
    if (spots(a, b, VS, 7, 1.4, false, seed + 11) === 1) return tone(P.band, n);
    const q = pebble(a, b, VS, 3, 3);
    return q === 1 ? shd(R, c) : q === 2 ? lit(R, c) : c;
  };
  const leg = (front: boolean) => {
    for (const s of [1, -1]) {
      const sfx = (front ? 'f' : 'b') + (s > 0 ? 'l' : 'r');
      const X = (p: V): V => [p[0] * s, p[1], p[2]];
      const sh = X(front ? [0.22 * xk, 0.18, zS - 0.12] : [0.2 * xk, 0.17, zP + 0.12]);
      const elR: V = front ? [0.42, 0.12, zS - 0.09] : [0.46, 0.15, zP + 0.18];
      const wrR: V = front ? [0.46, 0.04, zS - 0.04] : [0.5, 0.045, zP + 0.05];
      const el: V = [sh[0] + (s * elR[0] * xk - sh[0]) * lk, sh[1] + (elR[1] - sh[1]) * lk, sh[2] + (elR[2] - sh[2]) * lk];
      const wr: V = [el[0] + s * (wrR[0] - elR[0]) * lk, wrR[1], el[2] + (wrR[2] - elR[2]) * lk];
      const sz = front ? 1 : 1.25;
      cb.p('limb_' + sfx, 'body', sh);
      const upF: F = (x, y, z) => smin(capF(sh, el, 0.07 * sz, 0.05 * sz)(x, y, z), ellF(L3(sh, el, 0.4), [0.085 * sz, 0.065 * sz, 0.075 * sz])(x, y, z), 0.03);
      cb.rast('limb_' + sfx, boxAround(L3(sh, el, 0.5), 0.3), upF, limbPaint);
      cb.p('lower_' + sfx, 'limb_' + sfx, el);
      const loF: F = (x, y, z) => smin(capF(el, wr, 0.05 * sz, 0.036 * sz)(x, y, z), ellF(L3(el, wr, 0.25), [0.056 * sz, 0.05 * sz, 0.056 * sz])(x, y, z), 0.02);
      cb.rast('lower_' + sfx, boxAround(L3(el, wr, 0.5), 0.24), loF, (x, y, z, n, d) => {
        if (d > -VS * 2.5 && n[1] > -0.2 && n[1] < 0.5) {
          // the forearm front: rows of larger scales
          const R = P.flank, c = tone(R, n, 0.05);
          const k = scute(Math.hypot(x - el[0], z - el[2]), y, VS, 3, 3);
          if (!(roll && y < 0.11)) return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
        }
        return limbPaint(x, y, z, n, d);
      });
      cb.p('foot_' + sfx, 'lower_' + sfx, wr);
      const palm: V = [wr[0] + s * 0.015, 0.03, wr[2] + (front ? 0.02 : -0.01)];
      const toes = front ? [-0.35, 0.1, 0.55, 1.0, 1.45] : [0.25, 0.7, 1.15, 1.6];
      const len = (front ? 0.085 : 0.12) * lk;
      const dig: { f: F; claw: F; tip: V; b0: V }[] = [];
      for (const a of toes) {
        const dd: V = [Math.sin(a) * s, 0, Math.cos(a)];
        const b0: V = [palm[0] + dd[0] * 0.035, 0.026, palm[2] + dd[2] * 0.035];
        const L = len * (a === toes[0] || a === toes[toes.length - 1] ? 0.75 : 1);
        const tip: V = [palm[0] + dd[0] * L, 0.014, palm[2] + dd[2] * L];
        const cl: V = [tip[0] + dd[0] * 0.03, 0.004, tip[2] + dd[2] * 0.03];
        dig.push({ f: capF(b0, tip, 0.02 * sz, 0.013 * sz), claw: capF(tip, cl, 0.01, 0.003), tip, b0 });
      }
      const web = !front;
      const footF: F = (x, y, z) => {
        let d = smin(capF(wr, palm, 0.04 * sz, 0.036 * sz)(x, y, z), ellF(palm, [0.056 * sz, 0.028, 0.064 * sz])(x, y, z), 0.025);
        for (const g of dig) d = smin(d, g.f(x, y, z), 0.012);
        if (web) for (let i = 0; i < dig.length - 1; i++) {
          // the web between two toes: a thin sheet across the triangle palm-tip-tip
          const A = palm, Bt = dig[i].tip, Ct = dig[i + 1].tip;
          const cx = (A[0] + Bt[0] + Ct[0]) / 3, cz = (A[2] + Bt[2] + Ct[2]) / 3;
          const r = Math.hypot(x - cx, z - cz) - Math.hypot(Bt[0] - Ct[0], Bt[2] - Ct[2]) * 0.55;
          d = Math.min(d, Math.max(Math.abs(y - 0.016) - 0.008, r));
        }
        for (const g of dig) d = Math.min(d, g.claw(x, y, z));
        return Math.max(d, -y);
      };
      cb.rast('foot_' + sfx, boxAround(palm, 0.24), footF, (x, y, z, n, d) => {
        for (const g of dig) if (g.claw(x, y, z) < 0.004) return CLAW;
        for (const g of dig) if (g.f(x, y, z) < 0.004) {
          const c = tone(P.flank, n, 0.05);
          return frac(Math.hypot(x - g.b0[0], z - g.b0[2]) / (VS * 2)) < 0.34 ? shd(P.flank, c) : c; // ringed toe scales
        }
        return limbPaint(x, y, z, n, d);
      });
    }
  };
  leg(true);
  leg(false);

  // ---------------------------------------------------------------- sockets, meta and the true size
  cb.sock('mouth', 'jaw', [0, LIP - 0.01, zTip - 0.05 * hk]);
  cb.sock('jaw_tip', 'head', [0, LIP + 0.005, zTip]);
  if (war) cb.sock('saddle', 'body', [0, platY + 0.03, 0]);
  // the roller's true height is its back, not the arrows standing out of its neck
  const allParts = cb.parts;
  if (roll) cb.parts = allParts.filter((p) => p.name !== 'neck');
  const top = cb.topY();
  cb.parts = allParts;
  const spec = cb.build({});
  spec.voxelSize *= S;
  for (const p of spec.parts) if (p.vs) p.vs *= S;
  spec.meta = {
    height: +(top * S).toFixed(3),
    radius: +((juv ? 0.85 : 0.33) * S).toFixed(3),
    length: +((zTip - TIP) * S).toFixed(3),
    kind: 'croc',
    nose: zTip * S,
    tailTip: TIP * S,
    spine: [...tp, TIP].map((z) => z * S),
    eyeY: EYE[1] * S,
    saddleY: war ? (platY + 0.03) * S : 0,
    headFrac: 0.62,
    hit: [
      { node: 'head', offset: [0, 0.0, HL * 0.55 * S], r: 0.2 * S * hk, part: 'head', weak: 1.5 },
      { node: 'body', offset: [0, 0, 0], r: 0.42 * S, part: 'torso' },
      { node: 'tail1', offset: [0, 0, -0.25 * S], r: 0.22 * S, part: 'tail' },
    ],
  };
  return spec;
}

const cache = new Map<string, RigSpec>();
export function crocRig(kind: CrocKind = 'lurker', o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const key = `${kind}:${o.alpha ? 1 : 0}:${o.variant ?? 0}`;
  let r = cache.get(key);
  if (!r) cache.set(key, (r = buildCroc(kind, !!o.alpha, o.variant ?? 0)));
  return r;
}

// ============================================================================ the croc nest
/** a croc nest on the bank: a mound of mud raked over with dead reeds and papyrus, a clutch of seven
 *  eggs in its scooped crown (egg1..egg7 hatch one by one; NileFauna.eggPos mirrors their places).
 *  Mound 1/36, reeds and shell shards 1/72, eggs 1/84. */
export function crocNestRig(): RigSpec {
  const VS = 1 / 34, RVS = 1 / 64, EGS = 1 / 84;
  const cb = new CB('nile_crocnest', VS);
  const WET = R5(0x6e5a40, 0x625038, 0x544430, 0x3e3224, 0x261e14);
  const DRY = R5(0xb49c78, 0xa48c6a, 0x94805e, 0x6e5c42, 0x44382a);
  const REED = R5(0xc8b478, 0xac9a5e, 0x8e7e48, 0x6c5e34, 0x443a1e);
  const ROT = R5(0x8a7a52, 0x6e623e, 0x564c2e, 0x403820, 0x262012);
  const EGG = R5(0xfffdf6, 0xf8f4ea, 0xece4d2, 0xcfc4ac, 0x948a74);
  const ihash = (a: number, b: number) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
  // the mound: three heaped lobes, a raked rim of clods, the scooped crown
  const lobes = [ellF([0, 0.02, 0], [0.95, 0.42, 0.82]), ellF([0.25, 0.05, -0.2], [0.55, 0.3, 0.5]), ellF([-0.3, 0.04, 0.25], [0.5, 0.26, 0.45])];
  const clods: F[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + ihash(i, 5) * 0.3, r = 0.62 + ihash(i, 6) * 0.3;
    clods.push(ellF([Math.cos(a) * r, 0.06 + (1 - r) * 0.25, Math.sin(a) * r * 0.9], [0.07 + ihash(i, 7) * 0.08, 0.05 + ihash(i, 8) * 0.05, 0.07 + ihash(i, 9) * 0.07], [0, a, 0.3]));
  }
  // heaped clumps of mud and rotting plant matter all over it
  for (let i = 0; i < 34; i++) {
    const a = ihash(i, 31) * Math.PI * 2, r = 0.2 + Math.sqrt(ihash(i, 32)) * 0.55;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.88;
    const y = 0.42 * Math.sqrt(Math.max(0, 1 - (x / 0.95) ** 2 - (z / 0.82) ** 2));
    if (Math.hypot(x, z - 0.02) < 0.3) continue;
    clods.push(ellF([x, y - 0.01, z], [0.07 + ihash(i, 33) * 0.06, 0.035 + ihash(i, 34) * 0.03, 0.06 + ihash(i, 35) * 0.06], [0, a * 2, 0.2]));
  }
  const scoop = ellF([0, 0.42, 0.02], [0.32, 0.16, 0.3]);
  const moundF: F = (x, y, z) => {
    let d = lobes[0](x, y, z);
    d = smin(d, lobes[1](x, y, z), 0.12);
    d = smin(d, lobes[2](x, y, z), 0.12);
    for (const c of clods) d = smin(d, c(x, y, z), 0.035);
    d = smax(d, -scoop(x, y, z), 0.05);
    return Math.max(d, -y);
  };
  // claw rakes where the mother scraped the mud up: three parallel grooves on a few slopes
  const rakes = [[0.6, 0.15, 0.9], [-0.55, -0.35, 2.4], [0.1, -0.62, 4.1]];
  const rake = (x: number, z: number) => {
    for (const [rx, rz, a] of rakes) {
      const dx = x - rx, dz = z - rz, u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a);
      if (Math.abs(u) < 0.16 && Math.abs(v) < 0.07) {
        const k = frac((v + 0.07) / 0.047);
        return k < 0.3 ? 1 : k < 0.5 ? 2 : 0;
      }
    }
    return 0;
  };
  cb.p('body', undefined, [0, 0, 0]);
  cb.rast('body', [[-1.1, 0, -1.0], [1.1, 0.5, 1.0]], moundF, (x, y, z, n, d) => {
    if (d < -VS * 2.5) return WET.base;
    if (scoop(x, y, z) < 0.05 && y > 0.25) {
      // the crown hollow: soft, darker, finely pocked where the eggs were turned
      const c = tone(WET, n, 0.25);
      return punct(x, z, VS, 3) ? shd(WET, c) : c;
    }
    if (y < 0.09) {
      // wet mud at the foot, smeared in downhill drips
      const c = tone(WET, n, 0.05);
      return frac(Math.atan2(z, x) * 7) < 0.12 && y > 0.03 ? shd(WET, c) : c;
    }
    const k = rake(x, z);
    if (k) return k === 1 ? tone(WET, n, -0.2) : lit(DRY, tone(DRY, n, 0.1));
    // the dried crust: polygonal cracks with lit plate edges, damper mud lower down
    const R = y > 0.2 ? DRY : WET;
    const c = tone(R, n, 0.1);
    const [dd] = facets(x, y * 0.8, z, 0.11);
    if (dd < VS * 0.55) return shd(R, shd(R, c));
    if (dd < VS * 1.3 && n[1] > 0.3) return lit(R, c);
    return c;
  });
  // rotting reeds and papyrus stalks raked over it, dead leaf blades, two dried papyrus heads, shell shards
  cb.p('reeds', 'body', [0, 0.1, 0], RVS);
  const ySurf = (x: number, z: number) => Math.max(0.02, 0.42 * Math.sqrt(Math.max(0, 1 - (x / 0.95) ** 2 - (z / 0.82) ** 2)) + 0.02);
  const stalks: { f: F; at: (x: number, y: number, z: number) => [number, number]; col: Ramp; r: number }[] = [];
  for (let i = 0; i < 30; i++) {
    const a = ihash(i, 1) * Math.PI * 2, r = 0.28 + ihash(i, 2) * 0.48;
    const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r * 0.9;
    const b = a + Math.PI / 2 + (ihash(i, 4) - 0.5) * 1.2;
    const L = Math.min(0.22 + ihash(i, 3) * 0.4, Math.max(0.14, 0.85 - r));
    const pts: V[] = [];
    for (let s = 0; s <= 4; s++) {
      const x = x0 + Math.cos(b) * L * (s / 4), z = z0 + Math.sin(b) * L * (s / 4);
      pts.push([x, ySurf(x, z) + 0.016, z]);
    }
    const rad = i % 4 === 0 ? 0.02 : 0.014;
    const t = tubeF(pts, rad, rad * 0.8, 16);
    stalks.push({ f: t.f, at: t.at, col: i % 3 === 1 ? ROT : REED, r: rad });
  }
  const blades: { f: F; c: V }[] = [];
  for (let i = 0; i < 16; i++) {
    const a = ihash(i, 11) * Math.PI * 2, r = 0.3 + ihash(i, 12) * 0.42;
    const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r * 0.9, b = a + 1.2 + ihash(i, 13);
    for (let s = 0; s < 4; s++) {
      const x = x0 + Math.cos(b) * 0.06 * s, z = z0 + Math.sin(b) * 0.06 * s, y = ySurf(x, z) + 0.012;
      const d = nrm([Math.cos(b), 0, Math.sin(b)]);
      blades.push({ f: ellAx([x, y, z], d, [-d[2], 0, d[0]], 0.045, 0.022 - s * 0.004, 0.006), c: [x, y, z] });
    }
  }
  const heads: { f: F; c: V }[] = [];
  for (const [hx, hz, ha] of [[0.42, -0.36, 0.6], [-0.5, 0.18, 2.6], [0.1, 0.62, 4.4]]) {
    const c: V = [hx, ySurf(hx, hz) + 0.02, hz];
    for (let k = 0; k < 11; k++) {
      const ang = ha + (k / 10 - 0.5) * 1.6, dir = nrm([Math.cos(ang), 0.25, Math.sin(ang)]);
      heads.push({ f: capF(c, [c[0] + dir[0] * 0.12, c[1] + dir[1] * 0.12, c[2] + dir[2] * 0.12], 0.007, 0.006), c });
    }
  }
  const shards: F[] = [];
  for (let i = 0; i < 9; i++) {
    const a = ihash(i, 21) * Math.PI * 2, r = 0.5 + ihash(i, 22) * 0.35;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9;
    shards.push(ellAx([x, ySurf(x, z) + 0.006, z], nrm([Math.cos(a * 3), 0.2, Math.sin(a * 3)]), [0, 1, 0], 0.03, 0.01, 0.022));
  }
  cb.rast('reeds', [[-1.0, 0, -0.9], [1.0, 0.55, 0.9]], (x, y, z) => {
    let d = 1;
    for (const s of stalks) d = Math.min(d, s.f(x, y, z));
    for (const b of blades) if (Math.abs(x - b.c[0]) < 0.1 && Math.abs(z - b.c[2]) < 0.1) d = Math.min(d, b.f(x, y, z));
    for (const h of heads) if (Math.abs(x - h.c[0]) < 0.16 && Math.abs(z - h.c[2]) < 0.16) d = Math.min(d, h.f(x, y, z));
    for (const s of shards) d = Math.min(d, s(x, y, z));
    return d;
  }, (x, y, z, n) => {
    for (const s of shards) if (s(x, y, z) < RVS * 0.4) return y > ySurf(x, z) + 0.01 ? EGG.lt : EGG.sh;
    for (const h of heads) if (Math.abs(x - h.c[0]) < 0.16 && h.f(x, y, z) < RVS * 0.4) return frac(Math.hypot(x - h.c[0], z - h.c[2]) / (RVS * 3)) < 0.3 ? shd(REED, tone(REED, n, 0.2)) : tone(REED, n, 0.2);
    for (const b of blades) if (Math.abs(x - b.c[0]) < 0.1 && b.f(x, y, z) < RVS * 0.4) {
      const c = tone(ROT, n, 0.15);
      return frac((x + z) / (RVS * 2)) < 0.3 ? shd(ROT, c) : c; // leaf veins
    }
    for (const s of stalks) if (s.f(x, y, z) < RVS * 0.4) {
      const [, sl] = s.at(x, y, z), c = tone(s.col, n, 0.15);
      if (frac(sl / 0.09) < 0.06) return shd(s.col, shd(s.col, c)); // nodes
      return n[1] > 0.6 ? lit(s.col, c) : c;
    }
    return REED.base;
  });
  // the clutch: seven eggs, each its own part (they wobble, crack and vanish as they hatch)
  const eggs: V[] = [[0, 0.34, 0], [0.12, 0.33, 0.07], [-0.11, 0.33, 0.09], [0.08, 0.33, -0.12], [-0.1, 0.33, -0.09], [0.02, 0.4, 0.13], [0.0, 0.42, -0.02]];
  eggs.forEach((e, i) => {
    const nm = 'egg' + (i + 1);
    cb.p(nm, 'body', [e[0], e[1] - 0.04, e[2]], EGS);
    const rot: V = [0.3 * (i % 2 ? 1 : -1), i * 0.7, 0.2];
    const f = ellF(e, [0.052, 0.072, 0.052], rot);
    cb.rast(nm, boxAround(e, 0.09), f, (x, y, z, n) => {
      const c = tone(EGG, n, 0.2);
      if (y < e[1] - 0.04) return tone(WET, n, 0.2); // a smear of nest mud
      if (Math.abs(y - e[1]) < 0.012) return shd(EGG, c); // the chalky band round its middle
      return punct(x + y, z, EGS, 3) ? shd(EGG, c) : c; // pores
    });
  });
  return cb.build({ height: 0.5, radius: 0.9, length: 1.9, kind: 'nest', eggs: eggs.length, headFrac: 0.9, hit: [{ node: 'body', offset: [0, 0.2, 0], r: 0.85, part: 'torso' }] });
}
