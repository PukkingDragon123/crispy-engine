// Nature props — STYLE v2: clean stylized cacti (seeded generator), chunky
// bevelled rocks, palms, shrubs/reeds, tumbleweeds and cartoon bones. 1/20 m
// (big skulls / rib arches 1/12, boulders 1/16).
import { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { Ramp } from '../style';
import { S, StaticModel, V3, PR, rngOf, cylY, cylH, blob, seg, chunk, sandDrift, mixRGB, inCircle, mod } from './helpers';

import { cactusHD, tumbleweedHD, cowSkullHD, boneScatterHD } from './hdNature';
import type { CactusKind } from './hdNature';
export type { CactusKind } from './hdNature';

const VS = 1 / 20;
const FLESH = 0xd2dc94;
const SPINE = 0xfff0c8;

// ---------------------------------------------------------------------------
// cactus generator: the HD 1/40 build (props/hdNature.ts)
// ---------------------------------------------------------------------------
/** seeded procedural cactus (ribs with areoles and spines, arms, blossoms and fruit) */
export function cactus(seed = 0, kind: CactusKind = 'saguaro'): StaticModel {
  return cactusHD(seed, kind, 0);
}
/** damaged states: 1 = lost an arm + bullet holes, 2 = snapped, 3 = stump */
export function cactusDamaged(seed = 0, kind: CactusKind = 'saguaro', stage: 1 | 2 | 3 = 1): StaticModel {
  return cactusHD(seed, kind, stage);
}

// ---------------------------------------------------------------------------
// rocks
// ---------------------------------------------------------------------------
function rockRamp(seed: number): Ramp {
  return [PR.redRock, PR.mesaRock, PR.greyRock, PR.redRock][mod(seed, 4)];
}

/** chunky bevelled rock built from 2–4 overlapping blocks, one clean stratum line */
export function rock(seed = 0, size: 1 | 2 | 3 = 2): StaticModel {
  const r = rngOf(seed, 51 + size);
  const m = new VoxelModel('rock');
  const rr = rockRamp(seed);
  const base = size === 1 ? 8 : size === 2 ? 15 : 26;
  const n = size === 1 ? 2 : size === 2 ? 3 : 4;
  for (let i = 0; i < n; i++) {
    const w = Math.round(base * r.range(0.7, 1.1)), d = Math.round(base * r.range(0.6, 1)), h = Math.round(base * r.range(0.5, 0.9) * (i === 0 ? 1 : 0.7));
    const ox = i === 0 ? 0 : Math.round(r.range(-0.5, 0.5) * base), oz = i === 0 ? 0 : Math.round(r.range(-0.45, 0.45) * base);
    chunk(m, ox - (w >> 1), 0, oz - (d >> 1), ox + (w >> 1), h, oz + (d >> 1), rr, 1, false, size + 1, seed * 13 + i);
  }
  // stratum band + darker base row
  const sy = Math.round(base * 0.35);
  m.forEach((x, y, z, c) => {
    if (c === rr.hi) return;
    if (y === sy && (!m.has(x + 1, y, z) || !m.has(x - 1, y, z) || !m.has(x, y, z + 1) || !m.has(x, y, z - 1))) m.set(x, y, z, rr.shade);
    if (y === 0) m.set(x, y, z, rr.shade);
  });
  if (size >= 2) {
    // a couple of pebbles
    for (let i = 0; i < 2; i++) {
      const a = r.next() * Math.PI * 2, d = base * 0.75;
      const px = Math.round(Math.cos(a) * d), pz = Math.round(Math.sin(a) * d);
      chunk(m, px, 0, pz, px + 2, 1, pz + 2, rr, 1, false);
    }
  }
  return S(m, VS);
}

/** big faceted boulder (1/16): stacked bevelled chunks, a stratum line and a crack */
export function boulder(seed = 0): StaticModel {
  const r = rngOf(seed, 61);
  const m = new VoxelModel('boulder');
  const rr = rockRamp(seed + 1);
  chunk(m, -22, 0, -16, 20, 22, 17, rr, 2, false, 3, seed * 5 + 1);
  chunk(m, -14 + r.int(-3, 3), 14, -12, 12 + r.int(-3, 3), 34, 12, rr, 2, false, 3, seed * 5 + 2);
  chunk(m, 12, 0, -10 + r.int(-4, 4), 30, 14, 12, rr, 1, false, 2, seed * 5 + 3);
  chunk(m, -30, 0, 0, -16, 10, 16, rr, 1, false, 2, seed * 5 + 4);
  // stratum line + darker base row
  m.forEach((x, y, z, c) => {
    if (c === rr.hi) return;
    const side = !m.has(x + 1, y, z) || !m.has(x - 1, y, z) || !m.has(x, y, z + 1) || !m.has(x, y, z - 1);
    if (side && (y === 9 || y === 25)) m.set(x, y, z, rr.shade);
    else if (y < 2) m.set(x, y, z, rr.shade);
  });
  // crack: zig-zag down the front face
  let cx = r.int(-6, 4);
  for (let y = 33; y > 4; y--) {
    if (y % 4 === 0) cx += r.pick([-1, 1]);
    for (let z = 30; z > -30; z--) {
      if (m.has(cx, y, z)) {
        m.set(cx, y, z, rr.dark);
        break;
      }
    }
  }
  sandDrift(m, -4, 0, 30, 24, 4, 0, seed);
  return S(m, 1 / 16);
}

// ---------------------------------------------------------------------------
// tumbleweed
// ---------------------------------------------------------------------------
/** tangle of dry twigs round a few stout stems (HD 1/48, props/hdNature.ts) */
export function tumbleweed(seed = 0): StaticModel {
  return tumbleweedHD(seed);
}

// ---------------------------------------------------------------------------
// palm
// ---------------------------------------------------------------------------
export function palm(seed = 0): StaticModel {
  const r = rngOf(seed, 81);
  const m = new VoxelModel('palm');
  const H = r.int(64, 92);
  const lean = r.range(4, 12) * r.pick([-1, 1]);
  const leanZ = r.range(-4, 4);
  const bark = { base: 0xb08a5a, shade: 0x8e6c42, hi: 0xc8a272, dark: 0x6a4e2c };
  let topX = 0, topZ = 0;
  for (let y = 0; y <= H; y++) {
    const t = y / H;
    const ox = Math.round(lean * t * t), oz = Math.round(leanZ * t * t);
    const rr = 3.2 - t * 1.0;
    const ring = y % 4 === 0;
    for (let x = -4; x <= 4; x++)
      for (let z = -4; z <= 4; z++) {
        if (!inCircle(x, z, rr)) continue;
        const outer = !inCircle(x, z, rr - 1);
        m.set(ox + x, y, oz + z, ring && outer ? bark.shade : outer && (x + z + (y >> 2)) % 3 === 0 ? bark.hi : bark.base);
      }
    topX = ox;
    topZ = oz;
  }
  // crown bulb
  blob(m, topX, H + 2, topZ, 3, 3, 3, PR.leaf.shade);
  // fronds
  const n = r.int(7, 9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.next() * 0.3;
    const len = r.int(20, 28);
    const ca = Math.cos(a), sa = Math.sin(a);
    const rise = r.range(4, 8);
    for (let k = 0; k <= len; k++) {
      const t = k / len;
      const x = topX + ca * k, z = topZ + sa * k;
      const y = H + 3 + rise * Math.sin(t * Math.PI * 0.55) * 1.4 - t * t * 16;
      m.set(Math.round(x), Math.round(y), Math.round(z), PR.leaf.dark);
      // leaflets both sides, shortening to the tip
      const ll = Math.round((1 - t) * 6 + 1);
      for (let s of [-1, 1])
        for (let q = 1; q <= ll; q++) {
          const lx = x - sa * q * s, lz = z + ca * q * s;
          const ly = y - q * 0.45;
          m.set(Math.round(lx), Math.round(ly), Math.round(lz), q === ll ? PR.leaf.shade : (k + q) % 4 === 0 ? PR.leaf.hi : PR.leaf.base);
        }
    }
  }
  // dates
  for (let i = 0; i < 3; i++) {
    const a = r.next() * Math.PI * 2;
    blob(m, topX + Math.round(Math.cos(a) * 3), H - 1, topZ + Math.round(Math.sin(a) * 3), 1.6, 2.4, 1.6, i % 2 ? 0xc8742a : 0xa85a22);
  }
  sandDrift(m, 0, 0, 6, 6, 2, 0, seed);
  return S(m, VS);
}

// ---------------------------------------------------------------------------
// shrubs & reeds
// ---------------------------------------------------------------------------
export function dryBush(seed = 0): StaticModel {
  const r = rngOf(seed, 91);
  const m = new VoxelModel(seed >= 10 ? 'reeds' : 'bush');
  if (seed >= 10) {
    const n = r.int(12, 18);
    for (let i = 0; i < n; i++) {
      const a = r.next() * Math.PI * 2, d = r.range(0, 5);
      const x0 = Math.round(Math.cos(a) * d), z0 = Math.round(Math.sin(a) * d);
      const h = r.int(18, 34);
      const lx = r.range(-3, 3), lz = r.range(-3, 3);
      for (let y = 0; y <= h; y++) {
        const t = y / h;
        const c = y < 3 ? PR.leaf.shade : t > 0.75 ? PR.hay.base : (y >> 2) % 2 ? PR.leaf.base : PR.leaf.hi;
        m.set(Math.round(x0 + lx * t * t), y, Math.round(z0 + lz * t * t), c);
      }
      if (r.chance(0.45)) {
        const tx = Math.round(x0 + lx), tz = Math.round(z0 + lz);
        m.box(tx, h - 6, tz, tx, h - 2, tz, 0x7a4a26);
        m.set(tx, h - 7, tz, 0x5e3a1c);
      }
    }
    return S(m, VS);
  }
  const yellow = r.chance(0.4);
  const leaf = r.chance(0.5) ? PR.oliveLeaf : PR.leaf;
  const n = r.int(4, 6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.next() * 0.5;
    const len = r.range(7, 11);
    const tip: V3 = [Math.cos(a) * len, r.range(8, 14), Math.sin(a) * len];
    seg(m, [0, 0, 0], tip, 1, PR.twig.shade);
    const br: V3 = [tip[0] * 0.5, tip[1] * 0.55, tip[2] * 0.5];
    seg(m, br, [br[0] + Math.cos(a + 1) * 4, br[1] + 4, br[2] + Math.sin(a + 1) * 4], 1, PR.twig.base);
    blob(m, Math.round(tip[0]), Math.round(tip[1]), Math.round(tip[2]), 3.2, 2.6, 3.2, leaf.base);
    blob(m, Math.round(br[0] + Math.cos(a + 1) * 4), Math.round(br[1] + 4), Math.round(br[2] + Math.sin(a + 1) * 4), 2.2, 2, 2.2, leaf.base);
  }
  // top highlights & under shade on the leaf clumps
  const out: [number, number, number, number][] = [];
  m.forEach((x, y, z, c) => {
    if (c !== leaf.base) return;
    if (!m.has(x, y + 1, z)) out.push([x, y, z, leaf.hi]);
    else if (!m.has(x, y - 1, z)) out.push([x, y, z, leaf.shade]);
  });
  for (const [x, y, z, c] of out) m.set(x, y, z, c);
  if (yellow) {
    m.forEach((x, y, z, c) => {
      if (c === leaf.hi && mod(x * 3 + z * 5 + y, 7) === 0) m.set(x, y + 1, z, PR.paintYellow.hi);
    });
  }
  return S(m, VS);
}

// ---------------------------------------------------------------------------
// bones
// ---------------------------------------------------------------------------
const B = PR.bone;

/** cartoon cow skull with long horns; origin centre; faces +Z */
export function cowSkullModel(): VoxelModel {
  const m = new VoxelModel('cow_skull');
  // cranium + long tapering snout
  m.box(-4, 6, -4, 4, 12, 3, B.base);
  m.box(-3, 4, 3, 3, 10, 9, B.base);
  m.box(-2, 3, 9, 2, 8, 12, B.base);
  // bevel corners
  for (const [x, y, z] of [[-4, 12, -4], [4, 12, -4], [-4, 12, 3], [4, 12, 3], [-3, 10, 9], [3, 10, 9], [-2, 8, 12], [2, 8, 12], [-2, 3, 12], [2, 3, 12]]) m.del(x, y, z);
  m.box(-3, 13, -3, 3, 13, 1, B.hi);
  // eye sockets
  for (const sx of [-1, 1]) {
    m.box(sx * 3 - 1, 8, 2, sx * 3 + 1, 10, 4, B.dark);
    m.box(sx * 3 - 1, 8, 3, sx * 3 + 1, 10, 4, PR.socket.base);
  }
  // nostrils
  m.set(-1, 5, 12, PR.socket.base).set(1, 5, 12, PR.socket.base);
  // horns: out then up and forward
  for (const sx of [-1, 1]) {
    const pts: V3[] = [[sx * 4, 11, -2], [sx * 9, 11, -2], [sx * 13, 13, -1], [sx * 15, 17, 0], [sx * 15, 20, 1]];
    for (let i = 0; i < pts.length - 1; i++) seg(m, pts[i], pts[i + 1], i < 2 ? 2 : 1, i < 2 ? B.shade : 0xfff6e2);
    m.set(sx * 15, 21, 1, 0x8a7a64);
  }
  // seam line on the snout
  m.box(0, 9, 4, 0, 10, 8, B.shade);
  return m;
}

export function skull(kind: 'cow' | 'giant' = 'cow'): StaticModel {
  if (kind === 'cow') return cowSkullHD(); // HD 1/48 longhorn skull in a drift (props/hdNature.ts)
  // giant beast skull half-buried, 1/12
  const m = new VoxelModel('skull_giant');
  const vs = 1 / 12;
  blob(m, 0, 14, -4, 18, 16, 16, B.base);
  m.box(-12, 4, 8, 12, 20, 34, B.base);
  for (let z = 30; z <= 38; z++) m.box(-11 + (z - 30) / 2, 4, z, 11 - (z - 30) / 2, 17 - (z - 30) / 2, z, B.base);
  // brow ridge highlight
  m.box(-16, 27, 4, 16, 28, 10, B.hi);
  // huge sockets
  for (const sx of [-1, 1]) {
    blob(m, sx * 9, 19, 9, 5, 5, 6, PR.socket.base);
    m.carveEllipsoid(sx * 9, 19, 14, 5, 5, 3);
  }
  // nasal
  m.carveBox(-2, 14, 36, 2, 17, 40);
  m.box(-2, 13, 33, 2, 13, 36, PR.socket.base);
  // teeth row
  for (let x = -10; x <= 10; x += 3) {
    m.box(x, 0, 34 - Math.abs(x) / 2, x + 1, 4, 35 - Math.abs(x) / 2, B.hi);
  }
  // horns curling back
  for (const sx of [-1, 1]) {
    let p: V3 = [sx * 14, 24, -6];
    for (let i = 0; i < 9; i++) {
      const np: V3 = [p[0] + sx * 3, p[1] + (i < 5 ? 3 : -1), p[2] - 3 + (i > 5 ? 4 : 0)];
      seg(m, p, np, Math.max(2, 5 - Math.floor(i / 2)), i % 3 === 0 ? B.shade : B.base);
      p = np;
    }
  }
  // crack
  for (let i = 0; i < 10; i++) m.set(-3 + (i % 3), 30 - i, 0 + i, B.dark);
  m.carveWhere((_x, y) => y < 0);
  sandDrift(m, 0, 4, 26, 30, 8, 0, 5);
  return S(m, vs);
}

/** giant rib arch (tunnel of ribs + spine), 1/12. seed 9 = bone gate (tusk arch with skull keystone) */
export function ribArch(seed = 0): StaticModel {
  const vs = 1 / 12;
  const m = new VoxelModel('rib_arch');
  if (seed === 9) {
    for (const sx of [-1, 1]) {
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const x = sx * (36 - Math.sin(t * Math.PI * 0.5) * 30 - t * 4);
        const y = Math.sin(t * Math.PI * 0.5) * 70;
        const w = 7 - t * 4;
        cylH(m, 'z', -2, 2, Math.round(y), 0, w * 0.5, B.base);
        for (let dx = -Math.ceil(w / 2); dx <= w / 2; dx++) m.box(Math.round(x) + dx, Math.round(y), -2, Math.round(x) + dx, Math.round(y) + 2, 2, i % 8 === 0 ? B.shade : B.base);
      }
    }
    const sk = cowSkullModel();
    sk.forEach((x, y, z, c, f) => {
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let d = 0; d < 2; d++) m.set(x * 2 + a, 62 + y * 2 + b, z * 2 + d - 6, c, f);
    });
    sandDrift(m, -36, 0, 10, 10, 5, 0, 1);
    sandDrift(m, 36, 0, 10, 10, 5, 0, 2);
    return S(m, vs);
  }
  const n = 5;
  const spanX = 42, h = 66;
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * 22;
    const sc = 1 - Math.abs(i - (n - 1) / 2) * 0.12;
    for (const sx of [-1, 1]) {
      let prev: V3 | null = null;
      for (let k = 0; k <= 24; k++) {
        const t = k / 24;
        const ang = t * Math.PI * 0.5;
        const p: V3 = [sx * spanX * sc * Math.cos(ang), h * sc * Math.sin(ang), z];
        if (prev) seg(m, prev, p, 5 - Math.round(t * 2), k % 6 === 0 ? B.shade : B.base);
        prev = p;
      }
    }
  }
  // spine along the top
  for (let z = -50; z <= 50; z++) {
    const sc = 1 - Math.abs(z / 22) * 0.12;
    const y = Math.round(h * sc);
    m.box(-3, y, z, 3, y + 4, z, z % 7 === 0 ? B.shade : B.base);
    if (z % 7 === 3) m.box(-1, y + 5, z, 1, y + 9, z + 1, B.hi);
  }
  for (const sx of [-1, 1]) sandDrift(m, sx * spanX, 0, 8, 56, 6, 0, sx + 3);
  return S(m, vs);
}

/** femur, ribs, a vertebra and a small coyote skull in the sand (HD 1/48, props/hdNature.ts) */
export function boneScatter(seed = 0): StaticModel {
  return boneScatterHD(seed);
}

