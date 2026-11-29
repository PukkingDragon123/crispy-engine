// Sandboards, HD (ASSET-AUDIT pass): 1/96 m, 1.44 m long along Z, sculpted on the final grid.
// A real board shape (sidecut waist, superellipse nose and tail, smooth rocker kicks), a five-ply
// deck with rounded rails, an underside base with skid runners, padded foot plates and arched
// straps with buckles, and per-style deck art in relief: driftwood planks with iron bands and
// rivets, ribbed cactus skin with rail spines and a nose bloom, carbon twill with racing lines
// and steel fins, a bone deck of rib slats and vertebrae with a little skull, a gold deck with a
// lapis Khepri inlay, and Serket chitin plates with a venom stripe and a stinger on the tail.
// The bounding box stays symmetric about the deck top (y -6..+5), so the 'center' pivot the
// game meshes it with keeps the rider's feet on the deck. Returns { model, voxelSize, meta }.
import { VoxelModel, VF, mix, mulRGB } from '../../../engine/voxel/VoxelModel';
import * as MT from '../materials';
import { weather } from '../wear';
import { goldM, silverM, steelM, fbm, n3, pick, ell, tube, h3, M, Mat } from '../hdkit';

const woodGrain = (o: Parameters<typeof MT.woodGrain>[0]) => M(MT.woodGrain(o));
const leather = (o: Parameters<typeof MT.leather>[0]) => M(MT.leather(o));
const ropeMat = (o: Parameters<typeof MT.ropeMat>[0]) => M(MT.ropeMat(o));
const boneMat = (o: Parameters<typeof MT.boneMat>[0]) => M(MT.boneMat(o));
const blackIron = (s?: number, r?: number) => M(MT.blackIron(s, r));
const brass = (o: Parameters<typeof MT.brass>[0]) => M(MT.brass(o));

export type BoardId = 'driftwood' | 'cactus' | 'cyber' | 'bone' | 'scarab_gold' | 'serket';
export const BOARD_IDS: BoardId[] = ['driftwood', 'cactus', 'cyber', 'bone', 'scarab_gold', 'serket'];
export const BOARD_VOXEL = 1 / 96;
const VS = BOARD_VOXEL;
const HL = 69; // half length (z -69..68)
const FEET_Z = [-15, 15];
const TOP = 5; // highest voxel row (kicks, bindings, reliefs)

/** plan-view half width at voxel-centre z (sidecut waist, superellipse ends) */
function halfW(zc: number, hw0: number) {
  const a = Math.abs(zc), t0 = 42;
  if (a <= t0) return hw0 - 1.4 * (1 - (zc / t0) ** 2);
  const u = Math.min(1, (a - t0) / (HL - t0)), p = zc > 0 ? 2.5 : 2.1;
  return hw0 * Math.pow(Math.max(0, 1 - Math.pow(u, p)), 1 / p);
}
/** rocker: deck-top height at z (0 under the feet, rising to +6 at the tips) */
const lift = (zc: number) => {
  const a = Math.abs(zc);
  return a < 38 ? 0 : 6 * Math.pow(Math.min(1, (a - 38) / (HL - 38)), 2.2);
};

interface Style {
  hw: number;
  /** deck-top art; -1 = recessed groove (the ply below shows `groove`) */
  top: (x: number, y: number, z: number, xc: number, zc: number) => number;
  groove: Mat;
  rail: Mat;
  base: Mat;
  core: number;
  runner: Mat;
  runnerFlags?: number;
  railFlags?: number;
  topFlags?: (xc: number, zc: number) => number;
  strap: (along: 'x' | 'y') => Mat;
  buckle: Mat;
  pad: Mat;
  extras?: (m: VoxelModel) => void;
}

function deck(m: VoxelModel, s: Style) {
  for (let z = -HL; z < HL; z++) {
    const zc = z + 0.5, hw = halfW(zc, s.hw), L = lift(zc);
    const topY = Math.floor(L - 0.5), botY = topY - 4;
    for (let x = -Math.ceil(hw) - 1; x <= Math.ceil(hw); x++) {
      const xc = x + 0.5, e = hw - Math.abs(xc);
      if (e < 0) continue;
      for (let y = botY; y <= topY; y++) {
        const dT = topY - y, dB = y - botY;
        if (e < 0.75 && (dT === 0 || dB === 0)) continue; // rounded rail
        if (e < 1.7) {
          m.set(x, y, z, s.rail(x, y, z), s.railFlags ?? VF.SOLID);
          continue;
        }
        if (dT === 0) {
          const c = s.top(x, y, z, xc, zc);
          if (c >= 0) m.set(x, y, z, c, s.topFlags?.(xc, zc) ?? VF.SOLID);
          continue;
        }
        if (dB === 0) {
          m.set(x, y, z, s.base(x, y, z));
          continue;
        }
        // the ply under a recessed groove shows through; deeper plies are the core
        if (dT === 1 && s.top(x, y + 1, z, xc, zc) < 0) m.set(x, y, z, s.groove(x, y, z));
        else m.set(x, y, z, dT === 1 || dB === 1 || e < 2.7 ? mulRGB(s.core, dT === 1 ? 1.08 : 0.92) : s.core);
      }
    }
  }
  // skid runners under the flat
  for (let z = -36; z < 36; z++)
    for (const sx of [1, -1])
      for (let x = 8; x <= 11; x++) {
        const xi = sx > 0 ? x : -1 - x;
        if ((x === 8 || x === 11) && Math.abs(z + 0.5) > 33) continue;
        m.set(xi, -6, z, s.runner(xi, -6, z), s.runnerFlags ?? VF.SOLID);
      }
}

/** padded foot plate + toe and ankle straps arched over the boot, buckles and baseplate screws */
function binding(m: VoxelModel, fz: number, s: Style, rope = false) {
  for (let x = -10; x <= 9; x++)
    for (let z = fz - 7; z <= fz + 6; z++) {
      const xc = x + 0.5, zc = z + 0.5 - fz;
      if ((Math.abs(xc) / 10.2) ** 4 + (Math.abs(zc) / 7.2) ** 4 > 1) continue;
      m.set(x, 0, z, s.pad(x, 0, z));
    }
  for (const dz of [-5, 4]) {
    for (let x = -13; x <= 12; x++) {
      const xc = x + 0.5, k = Math.max(0, 1 - (xc / 12.6) ** 2);
      const yA = 0.6 + 4.2 * Math.sqrt(k);
      const y1 = Math.min(TOP, Math.round(yA)), y0 = Math.abs(xc) > 10.5 ? 0 : Math.max(0, y1 - 1);
      for (let z = fz + dz - 1; z <= fz + dz + 1; z++)
        for (let y = y0; y <= y1; y++) {
          const edge = z !== fz + dz;
          const c = s.strap(Math.abs(xc) > 10.5 ? 'y' : 'x')(x, y, z);
          m.set(x, y, z, rope ? c : edge ? mulRGB(c, 0.82) : c);
        }
    }
    if (!rope) {
      // buckle frame on the +x side, proud of the strap
      for (let x = 6; x <= 9; x++)
        for (let z = fz + dz - 1; z <= fz + dz + 1; z++) {
          const frame = x === 6 || x === 9 || z !== fz + dz;
          const y = Math.min(TOP, Math.round(0.6 + 4.2 * Math.sqrt(Math.max(0, 1 - ((x + 0.5) / 12.6) ** 2))) + 1);
          if (frame && y <= TOP) m.set(x, y, z, s.buckle(x, y, z), VF.METAL);
        }
    } else {
      // rope: a knot lump at each end
      for (const sx of [1, -1]) ell(m, [sx * 12, 1.5, fz + dz + 0.5], [1.6, 1.6, 1.8], s.strap('x'));
    }
  }
  // baseplate sides joining the straps, with two screws each
  for (const sx of [1, -1])
    for (let x = 11; x <= 13; x++)
      for (let z = fz - 6; z <= fz + 5; z++) {
        const xi = sx > 0 ? x : -1 - x;
        m.set(xi, 0, z, s.strap('y')(xi, 0, z));
        if (x === 12 && (z === fz - 3 || z === fz + 2)) m.set(xi, 1, z, 0x8a8f98, VF.METAL);
      }
}

// ------------------------------------------------------------------ styles
const SEAM = 0x2a1c12;
function driftwood(): Style {
  const planks = [0, 1, 2].map((i) => woodGrain({ along: 'z', species: i === 1 ? 'weathered' : 'bleached', seed: 41 + i * 7, figure: 0.75, knots: 0.6 }));
  const iron = blackIron(5, 0.45);
  const plankOf = (xc: number) => (xc < -6.5 ? 0 : xc < 6.5 ? 1 : 2);
  const band = (zc: number) => Math.abs(zc) > 44 && Math.abs(zc) < 47.5;
  return {
    hw: 19,
    top: (x, y, z, xc, zc) => {
      if (band(zc)) return iron(x, y, z);
      if (Math.abs(xc + 6.5) < 0.6 || Math.abs(xc - 6.5) < 0.6) return -1;
      // a sun-split in the middle plank
      if (Math.abs(xc - 2.5 - Math.sin(zc * 0.21) * 0.6) < 0.5 && zc > -30 && zc < -12) return -1;
      return planks[plankOf(xc)](x, y, z);
    },
    groove: () => SEAM,
    rail: (x, y, z) => (band(z + 0.5) ? iron(x, y, z) : mulRGB(planks[x < 0 ? 0 : 2](x, y, z), 0.86)),
    railFlags: undefined,
    base: woodGrain({ along: 'z', species: 'walnut', seed: 9, figure: 0.5 }),
    core: 0x6e5a44,
    runner: woodGrain({ along: 'z', species: 'walnut', seed: 12, figure: 0.4 }),
    strap: (a) => ropeMat({ along: a, seed: 3 }),
    buckle: iron,
    pad: woodGrain({ along: 'x', species: 'bleached', seed: 77, figure: 0.4 }),
    extras: (m) => {
      // rivets across the bands, nail heads where the planks meet the bands
      for (const sz of [1, -1])
        for (const x of [-15, -9, -1, 8, 14]) {
          const z = sz > 0 ? 45 : -47;
          const y = Math.floor(lift(z + 0.5) - 0.5) + 1;
          if (y <= TOP) m.set(x, y, z, 0x4a4440, VF.METAL).set(x, y, z + 1, 0x3a3532, VF.METAL);
        }
      for (const z of [-30, -6, 20, 34]) for (const x of [-13, -1, 12]) m.set(x, 0, z, 0x34302c, VF.METAL);
    },
  };
}

function cactus(): Style {
  const G = [0x2f5a24, 0x3f7430, 0x548c3e, 0x6aa548, 0x8cc664];
  const ribPh = (xc: number) => (((xc + 18) % 6) + 6) % 6;
  return {
    hw: 18,
    top: (x, y, z, xc, zc) => {
      const p = ribPh(xc);
      if (p < 0.9) return -1;
      // felted areoles along each rib crest
      const crest = Math.abs(p - 3.4) < 0.7;
      if (crest && ((((zc + Math.floor((xc + 18) / 6) * 4.5) % 9) + 9) % 9) < 1.2) return 0xe8dcb8;
      const t = 0.55 + (1 - Math.abs(p - 3.4) / 2.6) * 0.35 + fbm(x * 0.08, z * 0.03, 0, 4) * 0.3;
      return pick(G, t);
    },
    groove: () => 0x24461c,
    rail: (x, y, z) => pick(G, 0.25 + fbm(x * 0.1, y * 0.2, z * 0.05, 7) * 0.3),
    base: (x, y, z) => pick([0x8a9a58, 0x9eae66, 0xb4c27a], 0.5 + fbm(x * 0.07, 0, z * 0.05, 2) * 0.6),
    core: 0xb8c88a,
    runner: () => 0x3f7430,
    strap: () => leather({ tone: 0x8a5530, seed: 6 }),
    buckle: brass({ seed: 2, polish: 0.6 }),
    pad: leather({ tone: 0x6a4024, seed: 8, wear: 0.5 }),
    extras: (m) => {
      // spines raking forward off the rails
      for (let z = -56; z <= 56; z += 7)
        for (const sx of [1, -1]) {
          const hw = halfW(z + 0.5, 18), y = Math.floor(lift(z + 0.5) - 0.5) - 2;
          const x0 = Math.round(hw) - 1;
          for (let k = 1; k <= 3; k++) {
            const xi = sx > 0 ? x0 + k : -1 - (x0 + k);
            m.set(xi, y + (k > 2 ? 1 : 0), z + (k >> 1), k === 3 ? 0xfff6dc : 0xe8d8a8);
          }
        }
      // a desert bloom on the nose: five petals round a golden heart
      const cz = 54, cy = Math.floor(lift(cz + 0.5) - 0.5) + 1;
      for (let x = -7; x <= 6; x++)
        for (let z = cz - 7; z <= cz + 7; z++) {
          const dx = x + 0.5, dz = z - cz + 0.5, r = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
          const petal = 6.2 * (0.5 + 0.5 * Math.abs(Math.cos(2.5 * th + 0.3)));
          if (r > petal) continue;
          const c = r < 1.9 ? 0xffd86a : r < 2.8 ? 0xe86a4a : pick([0xb83a5a, 0xd8507a, 0xf06a8a, 0xff9ab2], r / petal + 0.1);
          m.set(x, cy, z, c);
          if (r < 1.9 || (r > 3 && r < petal - 1.2)) m.set(x, cy + 1, z, r < 1.9 ? 0xfff0a0 : mix(c, 0xffd0dc, 0.25));
        }
    },
  };
}

function cyber(): Style {
  const steel = steelM(3, 2);
  return {
    hw: 19,
    top: (x, y, z, xc, zc) => {
      const ax = Math.abs(xc);
      if (ax > 9.5 && ax < 11.5) return 0x2fd6e0;
      if (ax > 12.6 && ax < 13.4) return 0x1c8c98;
      if (zc > 50 && ax < 1.6) return 0xffd23a;
      const ch = ((((zc - ax * 0.9) % 16) + 16) % 16);
      if (ax < 7 && ch < 2.2 && zc > -50 && zc < 46) return ch < 1.1 ? 0xff3e8a : 0xc82a6a;
      const tw = (Math.floor((x + z) / 2) & 1) ^ (Math.floor((x - z) / 2) & 1);
      return tw ? 0x2a2c38 : 0x22242e;
    },
    groove: () => 0x101118,
    rail: steel,
    railFlags: VF.METAL,
    topFlags: (xc) => (Math.abs(xc) > 9.5 && Math.abs(xc) < 11.5 ? VF.SOLID : VF.SOLID),
    base: (x, y, z) => ((x + z) & 3 ? 0x17181f : 0x1c1d26),
    core: 0x3a3c48,
    runner: silverM(4),
    runnerFlags: VF.METAL,
    strap: () => (x, y, z) => ((x + y) & 3 ? 0x1c1d26 : 0x262836),
    buckle: silverM(9),
    pad: (x, y, z) => (Math.abs(x + 0.5) > 8.5 ? 0x2fd6e0 : (x * 3 + z) & 1 ? 0x24262f : 0x2c2e3a),
    extras: (m) => {
      // twin steel fins under the tail and the nose
      for (const fz of [-44, 40])
        for (let z = fz; z <= fz + 6; z++)
          for (const x of [-1, 0]) {
            const y0 = Math.floor(lift(z + 0.5) - 0.5) - 5;
            for (let y = y0 - 2; y < y0; y++) if (y >= -6) m.set(x, y, z, silverM(1)(x, y, z), VF.METAL);
          }
    },
  };
}

function bone(): Style {
  const B = boneMat({ seed: 3, along: 'x', porous: 0.5, cracks: 0.4 });
  const BZ = boneMat({ seed: 5, along: 'z', porous: 0.4, cracks: 0.3 });
  const MARROW = 0x5a3a24;
  const slat = (zc: number) => ((((zc + 1001) % 7) + 7) % 7);
  return {
    hw: 18,
    top: (x, y, z, xc, zc) => {
      if (Math.abs(xc) > 3.6 && slat(zc) < 1.5 && Math.abs(zc) < 58) return -1;
      return Math.abs(xc) <= 3.6 ? BZ(x, y, z) : B(x, y, z);
    },
    groove: () => MARROW,
    rail: (x, y, z) => mulRGB(B(x, y, z), 0.88),
    base: (x, y, z) => mulRGB(BZ(x, y, z), 0.8),
    core: 0xc8a878,
    runner: (x, y, z) => mulRGB(BZ(x, y, z), 0.75),
    strap: () => leather({ tone: 0x4e3220, seed: 4 }),
    buckle: blackIron(2, 0.2),
    pad: leather({ tone: 0x3a2618, seed: 5, wear: 0.4 }),
    extras: (m) => {
      // vertebrae down the spine: bodies, dark discs between, a spinous crest
      for (let k = -8; k <= 7; k++) {
        const z0 = k * 7 + 3.5;
        if (Math.abs(z0) > 52 || Math.abs(z0 - 15) < 8 || Math.abs(z0 + 15) < 8) continue;
        const y0 = Math.floor(lift(z0) - 0.5) + 1;
        ell(m, [0, y0 - 0.6, z0 - 0.5], [3.3, 1.7, 2.7], BZ);
        ell(m, [0, y0 + 0.6, z0 - 0.5], [1.1, 1.4, 2.2], (x, y, z) => mulRGB(BZ(x, y, z), 1.06));
      }
      // a little skull on the nose: dome, sockets, nose hole, a row of teeth
      const cz = 56, y0 = Math.floor(lift(cz) - 0.5) + 1;
      ell(m, [0, y0 + 0.5, cz - 1], [5.6, 2.8, 4.8], B);
      ell(m, [0, y0, cz + 3.5], [3.8, 1.6, 2.4], B);
      for (const sx of [1, -1]) ell(m, [sx * 2.4, y0 + 2.2, cz + 1.2], [1.5, 1.4, 1.5], 0x3a2416);
      m.set(0, y0 + 1, cz + 4, 0x3a2416).set(-1, y0 + 1, cz + 4, 0x3a2416);
      for (let x = -3; x <= 2; x++) m.set(x, y0, cz + 6, x & 1 ? 0xfff4de : 0xe8d2aa);
    },
  };
}

function scarabGold(): Style {
  const G = goldM(7, 0.7);
  const LAP = [0x1a2e60, 0x2a4890, 0x3a62b8, 0x5a84d8];
  const lap = (x: number, y: number, z: number) => pick(LAP, 0.45 + fbm(x * 0.12, y * 0.1, z * 0.12, 3) * 0.5 + (h3(x, y, z) < 0.04 ? 0.5 : 0));
  return {
    hw: 19,
    top: (x, y, z, xc, zc) => {
      const ax = Math.abs(xc);
      const body = (xc / 6.5) ** 2 + ((zc + 1) / 11) ** 2, head = (xc / 4) ** 2 + ((zc - 13) / 3.2) ** 2;
      if (body < 1 || head < 1) {
        if (body < 1 && ax < 0.6 && zc < 7) return G(x, y, z); // elytra split
        if (body > 0.78 && body < 1) return mulRGB(G(x, y, z), 0.72);
        return lap(x, y, z);
      }
      // outspread Khepri wings: feather bands alternating lapis and turquoise
      if (ax > 6 && ax < 17 && zc > -5 + (ax - 6) * 0.35 && zc < 6 - (ax - 6) * 0.15) {
        const band = Math.floor((zc + 6) / 2.3);
        if (((zc + 6) % 2.3) < 0.55) return mulRGB(G(x, y, z), 0.7);
        return band & 1 ? pick([0x1e6058, 0x2e9688, 0x3fbfae], 0.5 + fbm(x * 0.2, 0, z * 0.2, 9) * 0.6) : lap(x, y, z);
      }
      if (ax > 13 && ax < 14.6 && Math.abs(zc) > 10) return lap(x, y, z);
      return G(x, y, z);
    },
    topFlags: (xc, zc) => {
      const ax = Math.abs(xc);
      const inlay = (xc / 6.5) ** 2 + ((zc + 1) / 11) ** 2 < 0.78 || (xc / 4) ** 2 + ((zc - 13) / 3.2) ** 2 < 1 || (ax > 6 && ax < 17 && zc > -5 + (ax - 6) * 0.35 && zc < 6 - (ax - 6) * 0.15) || (ax > 13 && ax < 14.6 && Math.abs(zc) > 10);
      return inlay ? VF.SOLID : VF.METAL;
    },
    groove: () => 0x5a3a0e,
    rail: (x, y, z) => ((((z % 8) + 8) % 8) === 0 ? mulRGB(G(x, y, z), 0.66) : G(x, y, z)),
    railFlags: VF.METAL,
    base: lap,
    core: 0xc9952a,
    runner: G,
    runnerFlags: VF.METAL,
    strap: () => (x, y, z) => (z & 1 ? 0x2a4890 : 0x24407e),
    buckle: goldM(3, 0.9),
    pad: (x, y, z) => pick([0x1a2e60, 0x223a74], h3(x >> 1, y, z >> 1)),
  };
}

function serket(): Style {
  const A = [0x4e1e0a, 0x7a3416, 0xa44e22, 0xcf6a32, 0xec8c50];
  const V = [0x3f7a22, 0x6fae3a, 0x9ee05a];
  const seg = (zc: number) => ((((zc + 1000) % 11) + 11) % 11);
  const chit = (x: number, y: number, z: number, s: number) => pick(A, 0.35 + (s / 11) * 0.45 + fbm(x * 0.15, y * 0.1, z * 0.15, 6) * 0.3 + (h3(x, y, z) < 0.05 ? 0.25 : 0));
  return {
    hw: 19,
    top: (x, y, z, xc, zc) => {
      const s = seg(zc), ax = Math.abs(xc);
      if (s < 0.9 && Math.abs(zc) < 60) return -1;
      if (ax < 1.7) return pick(V, 0.4 + (s / 11) * 0.5);
      if (Math.abs(ax - 9.5) < 0.6) return A[1]; // lateral keels
      return chit(x, y, z, s);
    },
    groove: () => 0x2a0e04,
    rail: (x, y, z) => chit(x, y, z, 2),
    base: (x, y, z) => pick([0x2a120a, 0x3a1a0c, 0x4a2410], 0.5 + fbm(x * 0.1, 0, z * 0.06, 2) * 0.6),
    core: 0x5e2810,
    runner: (x, y, z) => chit(x, y, z, 1),
    strap: () => leather({ tone: 0x3e2414, seed: 9 }),
    buckle: brass({ seed: 5, polish: 0.5 }),
    pad: leather({ tone: 0x2e1a0e, seed: 3, wear: 0.4 }),
    extras: (m) => {
      // the stinger on the tail: a venom bulb curling into a green-tipped barb
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, z = -46 - t * 17;
        pts.push([0, Math.floor(lift(z) - 0.5) + 1.2 + Math.sin(t * Math.PI) * 1.4, z]);
      }
      tube(m, pts, (t) => 1.2 + Math.sin(Math.min(1, t * 1.4) * Math.PI) * 2.6 * (1 - t * 0.6), (x, y, z) => chit(x, y, z, 6));
      const tip = pts[pts.length - 1];
      tube(m, [tip, [0, tip[1] + 1.5, tip[2] + 3]], (t) => 1.1 - t * 0.8, (x, y, z) => pick(V, 0.6 + t01(y)));
    },
  };
}
const t01 = (y: number) => (y > 4 ? 0.3 : 0);

const STYLES: Record<BoardId, () => Style> = { driftwood, cactus, cyber, bone, scarab_gold: scarabGold, serket };

export function sandboardModel(style: BoardId = 'driftwood'): { model: VoxelModel; voxelSize: number; meta: Record<string, unknown> } {
  const m = new VoxelModel('board_' + style);
  const s = STYLES[style]();
  deck(m, s);
  for (const fz of FEET_Z) binding(m, fz, s, style === 'driftwood');
  s.extras?.(m);
  // keep every relief inside the symmetric box (deck top = bounding-box centre)
  m.carveWhere((_x, y) => y > TOP || y < -6);
  // ridden hard: rubbed rails, grime in the seams, sand dust on the deck
  weather(m, { seed: style.length, edge: 0.14, cavity: 0.2, dust: style === 'cyber' || style === 'scarab_gold' ? 0.06 : 0.14, scuffs: 0.5, stains: 0.2 });
  void n3;
  return {
    model: m,
    voxelSize: VS,
    meta: { length: HL * 2 * VS, width: 39 * VS, feet: FEET_Z.map((z) => [0, 9 * VS, z * VS]), deckTop: 6 * VS },
  };
}
