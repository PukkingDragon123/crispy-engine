// Sand-cave set dressing, sculpted on the SDF kit (enemies/sdf.ts) with designed texture
// (models/CONTRACT.md rule 4: 2-3 tones per material, structured, never speckle):
//  - crystal clusters: faceted crystal sprays (flat-toned facets, lit edges, glowing growth bands)
//    rooted in a cracked, bedded boulder with a sandy crust on its upper faces;
//  - stalactites: fluted, collared flowstone carrots on a flared root, with soda straws and a
//    water bead at the tip; curtains: folded drapery with cave-bacon bands and a dripping fringe;
//  - stalagmites: stacked melted-candle lobes, flutes, a drip crater, rimstone pools round the foot;
//  - mushrooms: bulbous, curving stems with a ring, inrolled scaly caps, glowing radial gills, on a
//    tufted moss pad;
//  - the sinkhole pieces (spiralling sand ridges for the vortex, the dark throat) and the flowstone
//    column.
//
// Static models: { model, voxelSize }. Origins:
//   crystals / stalagmites / mushrooms: pivot 'bottom' (ground contact).
//   stalactites: origin = the attachment point on the ceiling (mesh with pivot [0, 0, 0]),
//                the body hangs down -Y.
//   pit vortex / throat: origin = funnel centre at the rim level (pivot [0, 0, 0]).
import { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { Sc, M3, VF, mix, mulRGB, hash3, noise } from '../enemies/real/rk';
import { R5 } from '../enemies/critterKit';
import { pebble, spots } from '../enemies/critterKit';
import { type F, type V, type Ramp, rast, ellF, capF, smin, smax, Un, tone, tex, frac, tri, clamp, facets, add } from '../enemies/sdf';
import { CRYSTAL, type CrystalPal, cryFlags, sprayS, crystalS, cryUnion, wetGlints, type Cry } from './kit';

export type CrystalTone = keyof typeof CRYSTAL;

const ROCK = R5(0x9a8a7c, 0x7a6c62, 0x5c5050, 0x423a3c, 0x282226);
const CRUST = R5(0xe4c894, 0xcaa872, 0xa88a58, 0x7e663e, 0x4e3e26);
const DRY = R5(0xd2c2a4, 0xb6a486, 0x968468, 0x70604c, 0x463c30);
const WET = R5(0xf2e6cc, 0xdccdb0, 0xbcab8c, 0x8e7e64, 0x5a4e3e);
const BACON = [0xe8b07a, 0xc0743e, 0xf4dcb4];
const DRIP = 0xe8f4f4, POOL = 0x8cb8bc;
const dripFl = VF.SOLID | VF.METAL | VF.SOFTAO;

/**
 * A crystal cluster growing out of a crusted rock: a central spray with satellites, and smaller
 * sprays leaning off the rock's shoulders. size: 0 small (~0.6 m), 1 medium (~1.7 m), 2 large (~3.6 m).
 */
export function caveCrystalCluster(tone_: CrystalTone, size: 0 | 1 | 2, seed = 0) {
  const vs = size === 0 ? 1 / 32 : size === 1 ? 1 / 22 : 1 / 14;
  const H = size === 0 ? 0.62 : size === 1 ? 1.7 : 3.6;
  const s = new Sc(new VoxelModel(`cave_crystal_${tone_}_${size}_${seed}`), vs);
  const pal = CRYSTAL[tone_];
  const alt: CrystalPal = tone_ === 'cyan' ? CRYSTAL.teal : tone_ === 'violet' ? CRYSTAL.rose : CRYSTAL.cyan;
  const rr = H * 0.3;
  // the boulder: two lumps, split by fractures, bedded in layers
  const rockBase = Un(rr * 0.3, [ellF([0, rr * 0.22, 0], [rr, rr * 0.6, rr * 0.82]), ellF([rr * 0.45, rr * 0.15, -rr * 0.32], [rr * 0.6, rr * 0.42, rr * 0.52])]);
  const cell = Math.max(rr * 0.55, vs * 5);
  const rockF: F = (x, y, z) => {
    const d = rockBase(x, y, z);
    if (d > vs * 2) return Math.max(d, -y);
    const [fd] = facets(x, y, z, cell);
    return Math.max(d + (fd < vs * 0.7 ? vs * 0.8 : 0) - Math.min(fd, rr * 0.12) * 0.35, -y);
  };
  const list: Cry[] = sprayS([0, rr * 0.3, 0], [0.12, 1, 0.05], H * 0.8, pal, vs, seed * 7 + 1, size === 0 ? 3 : 4, { alt });
  const n = size === 0 ? 1 : size === 1 ? 2 : 3;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + hash3(seed, k, 9) * 1.2;
    const c: V = [Math.cos(a) * rr * 0.7, rr * 0.2, Math.sin(a) * rr * 0.6];
    list.push(...sprayS(c, [Math.cos(a) * 0.9, 0.85, Math.sin(a) * 0.9], H * (0.28 + hash3(k, seed, 1) * 0.2), k % 2 ? alt : pal, vs, seed * 13 + k * 5, 2));
  }
  for (let k = 0; k < (size === 0 ? 1 : 3); k++) {
    const a = hash3(k, seed, 3) * Math.PI * 2, d = rr * (1.15 + hash3(seed, k, 5) * 0.45);
    list.push(crystalS([Math.cos(a) * d, H * 0.02, Math.sin(a) * d], [Math.cos(a + 1.3) * 0.9, 0.3, Math.sin(a + 1.3) * 0.9], H * 0.15, H * 0.032, pal, vs, { seed: k + 40 }));
  }
  const cu = cryUnion(list);
  const R = H * 0.75;
  rast(s, [[-R, 0, -R], [R, H * 1.05, R]], (x, y, z) => Math.min(rockF(x, y, z), Math.max(cu.f(x, y, z), -y)), (x, y, z, nn, dd) => {
    if (cu.f(x, y, z) < rockF(x, y, z)) return cu.paint(x, y, z, nn, dd);
    const [fd] = facets(x, y, z, cell);
    if (fd < vs * 0.7) return ROCK.dk; // fractures
    if (nn[1] > 0.62) return tex(CRUST, tone(CRUST, nn, 0.1), pebble(x, z, vs, 3, 3)); // sandy crust on the upper faces
    const c = tone(ROCK, nn, 0.1);
    return frac(y / (vs * 4) + Math.sin(x * 2 + z) * 0.2) < 0.22 ? tex(ROCK, c, 1) : c; // bedding
  }, (c) => cryFlags(c) || 0);
  return { model: s.m, voxelSize: vs };
}

/** flowstone: growth bands round the form, flutes down it, wetter and paler toward the tip */
function flowPaint(vs: number, wetBelow: number, flute: (x: number, y: number, z: number) => number) {
  return (x: number, y: number, z: number, n: V) => {
    const wet = y < wetBelow + 0.25 * tri(Math.atan2(z, x) * 1.3);
    const Rm = wet ? WET : DRY;
    const c = tone(Rm, n, 0.12);
    const f = flute(x, y, z);
    if (f < -0.72) return tex(Rm, c, 1);
    if (f > 0.85) return tex(Rm, c, 2);
    return frac(y / (vs * 5) + f * 0.12) < 0.2 ? tex(Rm, c, 1) : c;
  };
}

/**
 * A stalactite hanging from the ceiling (origin = the attachment point, body down -Y).
 * variant: 0-3 fluted carrots of different length / girth, 4-5 draped curtains.
 */
export function stalactite(variant: number) {
  const v = variant % 6;
  const vs = 1 / 12;
  const s = new Sc(new VoxelModel(`stalactite_${v}`), vs);
  const seed = v * 11 + 3;
  if (v < 4) {
    const L = [3.2, 5.4, 7.8, 2.2][v];
    const R0 = [0.55, 0.8, 1.05, 0.42][v];
    const axis = (t: number): [number, number] => [Math.sin(t * 2.6 + seed) * 0.05 * L * t, Math.cos(t * 2.1 + seed) * 0.04 * L * t];
    const fl = (x: number, y: number, z: number) => {
      const t = clamp(-y / L, 0, 1);
      const [cx, cz] = axis(t);
      return Math.cos(Math.atan2(z - cz, x - cx) * 6 + t * 3 + seed);
    };
    const body: F = (x, y, z) => {
      const t = clamp(-y / L, 0, 1);
      const [cx, cz] = axis(t);
      const collar = 0.08 * Math.max(0, Math.sin(t * L * 2.2 + seed)) ** 3 * (1 - t * 0.5);
      const r = Math.max(vs * 0.7, R0 * Math.pow(1 - t, 0.85) * (1 + collar + 0.05 * fl(x, y, z)));
      return Math.max((Math.hypot(x - cx, z - cz) - r) * 0.85, y - 0.05, -y - L);
    };
    const root = ellF([0, -0.12, 0], [R0 * 1.55, 0.32, R0 * 1.4]);
    const straws: F[] = [];
    for (let k = 0; k < 3; k++) {
      const a = hash3(k, seed, 1) * 6.28, d = R0 * (1.25 + hash3(seed, k, 2) * 0.7);
      straws.push(capF([Math.cos(a) * d, -0.15, Math.sin(a) * d], [Math.cos(a) * d, -L * (0.1 + hash3(k, 3, seed) * 0.18), Math.sin(a) * d], vs * 0.9, vs * 0.62));
    }
    const [tx, tz] = axis(1);
    const bead = ellF([tx, -L + 0.02, tz], [vs * 1.4, vs * 1.7, vs * 1.4]);
    const R = R0 * 1.7;
    const fp = flowPaint(vs, -L * 0.55, fl);
    rast(s, [[-R, -L - 0.2, -R], [R, 0.25, R]], (x, y, z) => Math.min(smin(body(x, y, z), root(x, y, z), 0.3), ...straws.map((f) => f(x, y, z)), bead(x, y, z)), (x, y, z, n) => {
      if (bead(x, y, z) < 0.01) return DRIP;
      for (const f of straws) if (f(x, y, z) < 0.01) return frac(y / (vs * 3)) < 0.3 ? WET.sh : WET.lt;
      return fp(x, y, z, n);
    }, (c) => (c === DRIP ? dripFl : 0));
    s.m.carveWhere((_x, y) => y > 1);
  } else {
    // drapery: a folded curtain thinning to a fringe of drips, banded like cave bacon
    const L = v === 4 ? 4.2 : 6;
    const W = v === 4 ? 3.4 : 4.6;
    const fold = (x: number, y: number) => Math.sin(x * 2.4 + seed) * 0.35 + Math.sin(x * 5.3 - y * 0.4) * 0.08;
    const len = (x: number) => L * (0.55 + 0.45 * Math.abs(Math.sin(x * 1.7 + seed * 0.3))) * (1 - Math.pow(Math.min(1, Math.abs(x) / (W / 2)), 4) * 0.8);
    const sheet: F = (x, y, z) => {
      const ln = len(x);
      const t = clamp(-y / ln, 0, 1);
      const th = (0.13 + 0.04 * Math.sin(x * 9)) * (1 - t * 0.55);
      return Math.max((Math.abs(z - fold(x, y)) - th) * 0.6, -y - ln, y + 0.05, Math.abs(x) - W / 2);
    };
    const root = ellF([0, -0.12, 0], [W * 0.56, 0.32, 0.62]);
    const drips: F[] = [];
    for (let i = -12; i <= 12; i++) {
      const x = (i / 12) * (W / 2) * 0.92;
      if (Math.abs(Math.sin(x * 5.3)) < 0.55) continue;
      const ln = len(x);
      drips.push(capF([x, -ln + 0.05, fold(x, -ln)], [x, -ln - 0.12 - 0.06 * (i & 1), fold(x, -ln)], vs * 0.9, vs * 0.6));
    }
    rast(s, [[-W / 2 - 0.2, -L - 0.4, -1.1], [W / 2 + 0.2, 0.25, 1.1]], (x, y, z) => Math.min(smin(sheet(x, y, z), root(x, y, z), 0.25), ...drips.map((f) => f(x, y, z))), (x, y, z, n) => {
      for (const f of drips) if (f(x, y, z) < 0.01) return DRIP;
      if (y > -0.35) return tone(DRY, n, 0.1);
      // bacon: bands parallel to the hem, three tones
      const b = Math.floor((len(x) + y) / (vs * 2.5));
      const c = BACON[((b % 3) + 3) % 3];
      return n[1] > 0.5 || n[2] * (z - fold(x, y)) > 0 ? c : mulRGB(c, 0.82);
    }, (c) => (c === DRIP ? dripFl : 0));
    s.m.carveWhere((_x, y) => y > 1);
  }
  return { model: s.m, voxelSize: vs };
}

/** a stalagmite: stacked melted-candle lobes, flutes, a drip crater on top, rimstone pools round the foot */
export function stalagmite(variant: number) {
  const v = variant % 4;
  const vs = 1 / 12;
  const s = new Sc(new VoxelModel(`stalagmite_${v}`), vs);
  const seed = v * 7 + 1;
  const H = [1.6, 3.4, 5.2, 2.4][v];
  const R0 = [0.55, 0.85, 1.15, 0.7][v];
  const lobes = 4 + v;
  const axis = (t: number): [number, number] => [noise.n2(t * 3, seed) * R0 * 0.14, noise.n2(seed, t * 3) * R0 * 0.14];
  const fl = (x: number, y: number, z: number) => {
    const [cx, cz] = axis(clamp(y / H, 0, 1));
    return Math.cos(Math.atan2(z - cz, x - cx) * 7 + y * 0.8 + seed);
  };
  const body: F = (x, y, z) => {
    const t = clamp(y / H, 0, 1);
    const [cx, cz] = axis(t);
    const k = t * lobes, f = frac(k);
    const lobe = 0.11 * Math.sin(f * Math.PI) ** 0.6 * (1 - t * 0.4) - 0.05;
    const r = Math.max(R0 * 0.1, R0 * Math.pow(1 - t * 0.94, 0.9) * (1 + lobe + 0.04 * fl(x, y, z)));
    return Math.max((Math.hypot(x - cx, z - cz) - r) * 0.85, y - H, -y);
  };
  const [tx, tz] = axis(1);
  const crater = ellF([tx, H + 0.02, tz], [R0 * 0.14, R0 * 0.1, R0 * 0.14]);
  const cap = ellF([tx, H - R0 * 0.12, tz], [R0 * 0.24, R0 * 0.2, R0 * 0.24]);
  // rimstone: three terraced dams stepping out and downhill round the foot, each one lobed like spilt wax,
  // its crest rising and dipping, the outer ones broken where the water found a way through
  const down = hash3(seed, 2, 7) * Math.PI * 2;
  const rims = [0, 1, 2].map((k) => {
    const r = R0 * (1.22 + k * 0.3), y = 0.17 - k * 0.055;
    const ox = Math.cos(down) * R0 * 0.14 * k, oz = Math.sin(down) * R0 * 0.14 * k;
    const lobe = (a: number) => 1 + 0.17 * noise.n2(Math.cos(a) * 1.4 + k * 3.1, Math.sin(a) * 1.4 + seed) + 0.05 * Math.sin(a * 9 + k * 2 + seed);
    const crest = (a: number) => y * (0.7 + 0.45 * (noise.n2(a * 1.7 + k, seed * 0.7) * 0.5 + 0.5));
    return { r, y, ox, oz, lobe, crest, f: ((x: number, yy: number, z: number) => {
      const a = Math.atan2(z - oz, x - ox);
      // a breach in the outer dams
      if (k > 0 && noise.n2(a * 1.9 + k * 5, seed * 1.3) > 0.42) return 1;
      const d = Math.hypot(x - ox, z - oz) - r * lobe(a);
      return Math.max(d, yy - crest(a), -yy);
    }) as F };
  });
  const rimF: F = (x, y, z) => Math.min(...rims.map((r) => r.f(x, y, z)));
  const R = R0 * 2.3;
  const fp = flowPaint(vs, H * 0.45, fl);
  rast(s, [[-R, 0, -R], [R, H + 0.3, R]], (x, y, z) => smax(smin(smin(body(x, y, z), cap(x, y, z), R0 * 0.1), rimF(x, y, z), 0.12), -crater(x, y, z), 0.04), (x, y, z, n) => {
    if (crater(x, y, z) < vs * 1.2) return POOL;
    if (body(x, y, z) > vs && rimF(x, y, z) < vs) {
      // the lip of each dam catches the light in broken runs; the pools are wet dark stone with a few
      // puddles of still water lying in the low spots, never one flat pale sheet
      for (const r of rims) {
        const a = Math.atan2(z - r.oz, x - r.ox), dr = Math.hypot(x - r.ox, z - r.oz) - r.r * r.lobe(a);
        if (Math.abs(r.crest(a) - y) < vs * 1.1 && dr > -vs * 2.2 && dr < vs * 1.2) return noise.n2(a * 4 + r.r, seed) > -0.15 ? WET.hi : WET.lt;
      }
      if (n[1] > 0.8) return noise.n2(x * 3.1 + seed, z * 3.1) > 0.3 ? POOL : hash3(Math.floor(x / vs), seed, Math.floor(z / vs)) < 0.3 ? WET.sh : WET.base;
      return tone(WET, n, -0.05);
    }
    return fp(x, y, z, n);
  }, (c) => (c === POOL ? dripFl : 0));
  return { model: s.m, voxelSize: vs };
}

/** bioluminescent cave mushrooms: bulbous curving stems with a ring, scaly inrolled caps, glowing gills */
export function caveMushrooms(variant: number) {
  const v = variant % 3;
  const vs = 1 / 48;
  const s = new Sc(new VoxelModel(`cave_mushrooms_${v}`), vs);
  const seed = v * 5 + 2;
  const GL = [R5(0xd8fff8, 0x8af8ea, 0x3edccc, 0x1e9a8e, 0x0e5a52), R5(0xf0e8ff, 0xc4acff, 0x9a7cff, 0x6448c0, 0x362470), R5(0xe8ffe8, 0xa8f8bc, 0x6ee88e, 0x34a85a, 0x1a6034)][v];
  const CAP = [R5(0x6ab4c4, 0x4a8ea0, 0x2e6a7e, 0x1e4a5a, 0x10303a), R5(0x9a7ec8, 0x7a5ea8, 0x5a4086, 0x3c2a60, 0x22183a), R5(0x7ab48a, 0x56906a, 0x3a6c4c, 0x264c34, 0x14301e)][v];
  const STEM = R5(0xf4f6ee, 0xdce2d6, 0xbcc4b6, 0x8e9888, 0x5a6258);
  const MOSS = R5(0x8a9a6a, 0x6a7a50, 0x4e5c3a, 0x364228, 0x1e2616);
  const pad: F = (x, y, z) => Math.max(ellF([0, 0.02, 0], [0.34, 0.07, 0.3])(x, y, z), -y);
  const n = 4 + v * 2;
  interface Shroom { stem: F; cap: F; c: V; cr: number; top: V; ringY: number }
  const shrooms: Shroom[] = [];
  for (let k = 0; k < n; k++) {
    const a = hash3(k, seed, 1) * 6.28, d = hash3(seed, k, 2) * 0.24;
    const h = 0.12 + hash3(k, 3, seed) * 0.4 * (k === 0 ? 1.4 : 1);
    const cr = 0.045 + h * 0.2;
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const lean = (hash3(k, seed, 7) - 0.5) * 0.5;
    const top: V = [bx + lean * h, h, bz + lean * h * 0.5];
    const mid: V = [bx + lean * h * 0.25, h * 0.5, bz + lean * h * 0.1];
    const sr = Math.max(vs * 1.1, cr * 0.2);
    const stem = Un(0.02, [capF([bx, 0.02, bz], mid, sr * 1.45, sr), capF(mid, top, sr, sr * 0.85), ellF([bx, 0.035, bz], [sr * 1.7, sr * 1.3, sr * 1.7])]);
    const cc: V = add(top, [0, cr * 0.12, 0]);
    const cap: F = (x, y, z) => {
      const q = [x - cc[0], y - cc[1], z - cc[2]];
      const rho = Math.hypot(q[0], q[2]);
      const dome = cr * 0.62 * Math.sqrt(Math.max(0, 1 - (rho / cr) ** 2)) + cr * 0.06 * Math.exp(-((rho / (cr * 0.25)) ** 2)); // with an umbo
      const under = -cr * 0.1 - cr * 0.18 * (rho / cr) ** 3; // inrolled margin
      return Math.max(rho - cr, q[1] - dome, under - q[1]) * 0.8;
    };
    shrooms.push({ stem, cap, c: cc, cr, top, ringY: h * 0.72 });
  }
  rast(s, [[-0.6, 0, -0.6], [0.6, 0.85, 0.6]], (x, y, z) => {
    let d = pad(x, y, z);
    for (const m of shrooms) d = Math.min(d, smin(m.stem(x, y, z), m.cap(x, y, z), 0.008));
    return d;
  }, (x, y, z, nn) => {
    let best: Shroom | null = null, bd = pad(x, y, z);
    for (const m of shrooms) {
      const dd = Math.min(m.stem(x, y, z), m.cap(x, y, z));
      if (dd < bd) (bd = dd), (best = m);
    }
    if (!best) {
      // moss: tufted cells with lit tips
      const c = tone(MOSS, nn, 0.1);
      return tex(MOSS, c, pebble(x, z, vs, 3, 3));
    }
    const m = best;
    if (m.cap(x, y, z) <= m.stem(x, y, z) + 0.004) {
      const q: V = [x - m.c[0], y - m.c[1], z - m.c[2]];
      if (nn[1] < -0.25) {
        // gills: radial lamellae glowing between dark seams
        return frac((Math.atan2(q[2], q[0]) / (Math.PI * 2)) * Math.max(14, Math.round((m.cr / vs) * 3))) < 0.34 ? GL.sh : GL.lt;
      }
      const sp = spots(q[0] * 1.2, q[2] * 1.2, vs, 5, 1.2, true, seed + Math.round(m.cr * 100));
      const c = tone(CAP, nn, 0.1);
      if (sp === 1) return GL.base;
      if (sp === 2) return tex(CAP, c, 2);
      return Math.hypot(q[0], q[2]) > m.cr - vs * 1.3 ? tex(CAP, c, 1) : c;
    }
    const c = tone(STEM, nn, 0.1);
    if (Math.abs(y - m.ringY) < vs * 0.9) return STEM.hi;
    if (Math.abs(y - m.ringY + vs) < vs * 0.6) return STEM.sh;
    return frac(Math.atan2(z - m.top[2], x - m.top[0]) * 3.2) < 0.18 ? tex(STEM, c, 1) : c; // fibrils
  }, (c) => (c === GL.lt || c === GL.base || c === GL.sh ? VF.SOLID | VF.EMISSIVE | VF.SOFTAO : 0));
  // the ring (annulus) round each stem
  for (const m of shrooms) {
    const ring: F = (x, y, z) => {
      const rho = Math.hypot(x - m.top[0] * 0.8, z - m.top[2] * 0.8);
      return Math.max(Math.abs(y - m.ringY) - vs * 0.6, rho - Math.max(vs * 1.8, m.cr * 0.32));
    };
    rast(s, [[m.top[0] - 0.1, m.ringY - 0.03, m.top[2] - 0.1], [m.top[0] + 0.1, m.ringY + 0.03, m.top[2] + 0.1]], ring, () => STEM.lt, 0, (x, y, z) => !s.m.has(s.i(x), s.i(y), s.i(z)));
  }
  return { model: s.m, voxelSize: vs };
}

/** flowstone colour (the column): sandy-cream limestone with darker vertical flow streaks and drip rings */
function flowstone(vs: number, seed: number, tipY: number, rootY: number) {
  const cell = 0.25 / vs;
  return (x: number, y: number, z: number) => {
    const t = Math.min(1, Math.max(0, (y - rootY) / (tipY - rootY || 1)));
    let c = mix(0x8a7864, 0xd2c0a0, Math.pow(t, 0.8));
    const streak = noise.n3(x / (cell * 0.35) + seed, y / (cell * 3), z / (cell * 0.35));
    if (streak > 0.35) c = mulRGB(c, 0.86);
    else if (streak < -0.5) c = mix(c, 0xeee2c8, 0.3);
    if (Math.abs(Math.sin((y * vs) * 9 + seed)) < 0.1) c = mulRGB(c, 0.9); // drip rings
    if (hash3(x, y + seed, z) < 0.02) c = mulRGB(c, 1.08);
    return c;
  };
}

/**
 * One spiralling sand ridge for the sinkhole vortex: a crest that winds `turns` times
 * from the rim (radius R) down into the throat, riding the funnel `profile(r)` (y offset
 * of the bowl surface at radius r, negative going down). Rotate it about Y to swirl.
 */
export function pitVortexArm(R: number, profile: (r: number) => number, arm: number, arms: number, turns = 1.6) {
  const vs = 1 / 12;
  const s = new Sc(new VoxelModel(`pit_vortex_${arm}`), vs);
  const N = 220;
  const a0 = (arm / arms) * Math.PI * 2;
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    const r = R * (1 - t * 0.9);
    const a = a0 + t * turns * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = profile(r);
    const crest = 0.07 + 0.22 * Math.sin(Math.PI * Math.min(1, t * 1.25));
    const w = 0.22 + 0.45 * (1 - t);
    // crest cross-section: a low triangle across the arm
    for (let q = -w; q <= w; q += vs * 0.8) {
      const px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q;
      const hh = crest * (1 - Math.abs(q) / w);
      const yb = profile(Math.hypot(px, pz));
      for (let yy = yb - vs; yy <= yb + hh; yy += vs) {
        const shade = 0.75 + 0.35 * (1 - t) + (yy - yb) / Math.max(crest, 0.01) * 0.12;
        const base = t > 0.75 ? mix(0xb48a58, 0x3a2a1e, (t - 0.75) * 4) : 0xd9b27a;
        const c = mulRGB(hash3(Math.floor(px / vs), Math.floor(yy / vs), Math.floor(pz / vs)) < 0.2 ? 0xe8c890 : base, shade);
        s.m.set(s.i(px), s.i(yy), s.i(pz), c);
      }
    }
  }
  return { model: s.m, voxelSize: vs };
}

/**
 * The throat of the sinkhole: a funnel lining that pours down into darkness, ringed by
 * slumping sand shelves, with a near-black plug of shadow at the bottom (the drop).
 */
export function pitThroat(r: number, depth: number) {
  const vs = 1 / 12;
  const s = new Sc(new VoxelModel('pit_throat'), vs);
  const N = Math.round(depth / vs);
  for (let j = 0; j <= N; j++) {
    const t = j / N;
    const y = -t * depth;
    const rr = r * (1 - 0.65 * Math.pow(t, 0.7));
    const dark = Math.pow(t, 0.55);
    for (let a = 0; a < Math.PI * 2; a += vs / Math.max(rr, 0.2) * 0.8) {
      const wob = 1 + 0.08 * Math.sin(a * 5 + t * 9) + 0.05 * Math.sin(a * 13 - t * 5);
      for (let th = 0; th < 0.22; th += vs) {
        const R = rr * wob + th;
        const x = Math.cos(a) * R, z = Math.sin(a) * R;
        const ring = Math.abs(Math.sin(t * 22 + a * 0.5)) < 0.15 ? 0.85 : 1;
        const c = mulRGB(mix(0xc89c66, 0x0c0806, dark), ring);
        s.m.set(s.i(x), s.i(y), s.i(z), c, t > 0.6 ? VF.SOFTAO : undefined);
      }
    }
  }
  // the void: a dark plug that swallows the light
  s.disc([0, -depth - vs, 0], r * 0.4, vs * 2, 'y', 0x040302, VF.SOFTAO);
  return { model: s.m, voxelSize: vs };
}

/**
 * A flowstone column where a stalactite and a stalagmite grew into one: a wide
 * fluted foot spilling rimstone, a waist pinched like an hourglass and ringed with
 * melted-candle lobes, a crown that flares into the ceiling. Hollow shell (only the
 * skin is ever seen). `H` = floor-to-ceiling height (m), `R` = waist radius scale.
 * Origin = ground centre (mesh with pivot [0, 0, 0]).
 */
export function caveColumn(H: number, R: number, seed = 0) {
  const vs = 1 / 5;
  const s = new Sc(new VoxelModel(`cave_column_${seed}`), vs);
  const col = flowstone(vs, seed, H, 0);
  const rAt = (t: number, a: number) => {
    const flare = 1 + 1.1 * Math.exp(-t * 9) + 0.9 * Math.exp(-(1 - t) * 7);
    const waist = 0.6 + 0.4 * Math.abs(t - 0.52) * 2;
    const lobes = 1 + 0.09 * Math.sin(t * H * 1.3 + seed) + 0.05 * Math.sin(t * H * 3.3 + seed * 2);
    const flutes = 1 + 0.07 * Math.sin(a * 7 + t * 4 + seed) + 0.1 * noise.n3(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, t * 5);
    return R * flare * waist * lobes * flutes;
  };
  const N = Math.ceil(H / vs);
  const rMax = R * 2.3;
  for (let j = -2; j <= N; j++) {
    const t = Math.max(0, j / N);
    const y = j * vs;
    for (let i = -Math.ceil(rMax / vs); i <= Math.ceil(rMax / vs); i++)
      for (let k = -Math.ceil(rMax / vs); k <= Math.ceil(rMax / vs); k++) {
        const x = (i + 0.5) * vs, z = (k + 0.5) * vs;
        const d = Math.hypot(x, z);
        if (d > rMax) continue;
        const r = rAt(t, Math.atan2(z, x));
        if (d > r || d < r - vs * 3) continue;
        s.m.set(i, j, k, col);
      }
  }
  // rimstone dams spilling round the foot: lobed, crests rising and dipping, the outer ones breached
  for (let k = 0; k < 3; k++) {
    const r0 = R * (2.3 + k * 0.45), th = 0.14 + 0.05 * (2 - k);
    const ext = Math.ceil((r0 * 1.3) / vs);
    for (let i = -ext; i <= ext; i++)
      for (let j = -ext; j <= ext; j++) {
        const x = (i + 0.5) * vs, z = (j + 0.5) * vs;
        const a = Math.atan2(z, x);
        if (k > 0 && noise.n2(a * 1.9 + k * 5, seed * 1.3 + 2) > 0.4) continue;
        const rr = r0 * (1 + 0.16 * noise.n2(Math.cos(a) * 1.4 + k * 3.1, Math.sin(a) * 1.4 + seed) + 0.04 * Math.sin(a * 9 + k + seed));
        const d = Math.hypot(x, z);
        const w = R * 0.32 * (0.7 + 0.3 * Math.sin(a * 3 + k));
        if (d > rr || d < rr - w) continue;
        const h = Math.max(1, Math.round(((th + k * 0.08) * (0.75 + 0.4 * (noise.n2(a * 2.3 + k, seed) * 0.5 + 0.5))) / vs));
        for (let y = 0; y < h; y++) s.m.set(i, y, j, col);
      }
  }
  wetGlints(s, 0.03, 0xffffff, seed);
  return { model: s.m, voxelSize: vs };
}
