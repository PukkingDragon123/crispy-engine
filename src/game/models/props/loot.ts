// Loot — STYLE v2: treasure chests with hinged lids, ore nodes, and the crisp
// item models shown large in the 3D HUD (1/48 m: ~16-26 voxels across, clean
// silhouettes, 3-tone shading, a bright accent each).
import { VoxelModel, VF } from '../../../engine/voxel/VoxelModel';
import { Ramp } from '../style';
import { S, StaticModel, V3, PR, rngOf, inCircle, chunk, mod, sandDrift } from './helpers';
import { chestHD, bandageHD, daggerHD, charmHD, coinHD, ankhHD } from './hdLoot';

export type ChestTier = 'wood' | 'silver' | 'gold' | 'divine';
export interface ChestModel {
  base: VoxelModel;
  lid: VoxelModel;
  voxelSize: number;
  /** hinge axis point (voxel coords, shared frame). Build lid with pivot = hinge; rotate lid.rotation.x NEGATIVE to open */
  hinge: V3;
  /** build base with this pivot (bottom centre); place lid node at (hinge - basePivot) * voxelSize */
  basePivot: V3;
}

/** treasure chest ~0.9 x 0.68 m, HD 1/64 (props/hdLoot.ts). Front (+Z) lock plate; vaulted lid hinged at the back top edge. */
export function chest(tier: ChestTier = 'wood'): ChestModel {
  return chestHD(tier);
}

export type OreType = 'copper' | 'silver' | 'gold' | 'turquoise' | 'amethyst';

/** chunky rock with ore nuggets / crystals poking out. 1/20 */
export function oreNode(type: OreType = 'gold', seed = 0): StaticModel {
  const r = rngOf(seed, 37);
  const m = new VoxelModel('ore_' + type);
  const rock = type === 'turquoise' || type === 'amethyst' ? PR.greyRock : PR.redRock;
  chunk(m, -12, 0, -10, 12, 14, 10, rock, 1, false, 3, seed * 3 + 1);
  chunk(m, -6, 8, -7, 8, 22, 7, rock, 1, false, 3, seed * 3 + 2);
  chunk(m, 6, 0, -4, 16, 10, 8, rock, 1, false, 2, seed * 3 + 3);
  const ore: Ramp = type === 'copper' ? PR.copper : type === 'silver' ? PR.silver : type === 'gold' ? PR.gold : type === 'turquoise' ? PR.turquoise : PR.amethyst;
  const metal = type === 'gold' || type === 'silver' || type === 'copper';
  if (type === 'amethyst' || type === 'turquoise') {
    // crystal prisms
    for (let i = 0; i < 7; i++) {
      const a = r.next() * Math.PI * 2;
      const bx = Math.round(Math.cos(a) * 8), bz = Math.round(Math.sin(a) * 6);
      let by = 22;
      while (by > 0 && !m.has(bx, by, bz)) by--;
      const h = r.int(6, 12);
      const lean = r.pick([-1, 0, 1]);
      for (let y = 0; y < h; y++) {
        const w = y > h - 3 ? 0 : 1;
        const ox = Math.round((lean * y) / 3);
        for (let x = -w; x <= w; x++) for (let z = -w; z <= w; z++) m.set(bx + ox + x, by + y, bz + z, y > h - 3 ? ore.hi : x + z > 0 ? ore.hi : x + z < 0 ? ore.shade : ore.base);
      }
    }
  } else {
    // nuggets + veins on the surface
    for (let i = 0; i < 9; i++) {
      const a = r.next() * Math.PI * 2;
      const bx = Math.round(Math.cos(a) * 10), bz = Math.round(Math.sin(a) * 8);
      let by = 22;
      while (by > 0 && !m.has(bx, by, bz)) by--;
      m.box(bx - 1, by, bz - 1, bx + 1, by + 2, bz + 1, ore.base, metal ? VF.METAL : 0);
      m.box(bx, by + 2, bz, bx + 1, by + 2, bz, ore.hi, metal ? VF.METAL : 0);
      if (type === 'copper') m.set(bx - 1, by + 1, bz + 1, PR.turquoise.shade);
    }
  }
  sandDrift(m, 0, 0, 16, 14, 3, 0, seed);
  return S(m, 1 / 20);
}

// ---------------------------------------------------------------------------
// HUD / inventory items (1/48)
// ---------------------------------------------------------------------------
const IVS = 1 / 48;

/** rolled linen bandage with an unrolled tail and a safety pin (HD 1/96, props/hdLoot.ts) */
export function bandage(): StaticModel {
  return bandageHD();
}

/** ceremonial dagger, blade up (HD 1/128, props/hdLoot.ts) */
export function dagger(): StaticModel {
  return daggerHD();
}

/** round smoke bomb with brass cap, rope fuse with a spark, paper label band */
export function smokeBomb(): StaticModel {
  const m = new VoxelModel('smoke_bomb');
  const R = 7;
  for (let x = -R; x <= R; x++)
    for (let y = -R; y <= R; y++)
      for (let z = -R; z <= R; z++) {
        const d = x * x + y * y + z * z;
        if (d > R * R + R) continue;
        const surf = d > (R - 1) * (R - 1) + (R - 1);
        if (!surf) {
          m.set(x, y + R, z, PR.coal.base);
          continue;
        }
        let c = PR.coal.base;
        if (y > 2 && x + z < 2) c = PR.coal.hi;
        if (y < -3) c = PR.coal.dark;
        if (Math.abs(y) <= 1) c = y === 0 && mod(Math.round(Math.atan2(z, x) * 5), 3) === 0 ? PR.ink.base : PR.parchment.base;
        if (y > 4 && x < -1 && z > 1 && x * x + z * z < 8) c = 0x8a8a92;
        m.set(x, y + R, z, c);
      }
  // brass cap + fuse + spark
  m.box(-2, 2 * R, -2, 2, 2 * R + 1, 2, PR.brass.base, VF.METAL);
  m.box(-1, 2 * R + 2, -1, 1, 2 * R + 2, 1, PR.brass.hi, VF.METAL);
  const fuse: V3[] = [[0, 2 * R + 3, 0], [1, 2 * R + 4, 0], [2, 2 * R + 5, 1], [2, 2 * R + 6, 2]];
  for (const [x, y, z] of fuse) m.set(x, y, z, PR.rope.base);
  m.set(3, 2 * R + 7, 2, PR.ember.hi, VF.EMISSIVE);
  m.set(2, 2 * R + 7, 3, PR.ember.base, VF.EMISSIVE);
  // little cloud icon on the label
  for (const [x, y] of [[-1, R], [0, R], [1, R], [0, R + 1]]) m.set(x, y, R, PR.socket.shade);
  return S(m, IVS);
}

/** six-point tin star badge (hexagram) with ball tips and a raised centre disc */
export function shieldCharm(): StaticModel {
  const m = new VoxelModel('shield_charm');
  const R = 11;
  const tri = (x: number, y: number, rot: number) => {
    // point-in-triangle for an equilateral triangle of circumradius R rotated by rot
    const v = [0, 1, 2].map((i) => [Math.cos(rot + (i * Math.PI * 2) / 3) * R, Math.sin(rot + (i * Math.PI * 2) / 3) * R]);
    const sgn = (p: number[], a: number[], b: number[]) => (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
    const p = [x, y];
    const d1 = sgn(p, v[0], v[1]), d2 = sgn(p, v[1], v[2]), d3 = sgn(p, v[2], v[0]);
    const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(neg && pos);
  };
  const inStar = (x: number, y: number) => tri(x, y, Math.PI / 2) || tri(x, y, -Math.PI / 2);
  const cy = R + 2;
  for (let x = -R - 1; x <= R + 1; x++)
    for (let y = -R - 1; y <= R + 1; y++) {
      if (!inStar(x, y)) continue;
      const edge = !inStar(x + 1, y) || !inStar(x - 1, y) || !inStar(x, y + 1) || !inStar(x, y - 1);
      m.set(x, y + cy, 0, edge ? PR.silver.shade : x - y < -3 ? PR.white.base : PR.silver.hi);
      m.set(x, y + cy, -1, PR.silver.dark);
    }
  // raised centre disc with a gold scorpion
  for (let x = -5; x <= 5; x++)
    for (let y = -5; y <= 5; y++) {
      if (!inCircle(x, y, 4.6)) continue;
      const rim = !inCircle(x, y, 3.6);
      m.set(x, y + cy, 1, rim ? PR.silver.base : PR.silver.hi);
    }
  for (const [x, y] of [[0, -2], [0, -1], [0, 0], [-1, 0], [1, 0], [0, 1], [-2, -2], [2, -2], [1, 2], [0, 3], [-1, 3]]) m.set(x, y + cy, 2, PR.gold.base, VF.METAL);
  // ball tips exactly on the six points
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 3;
    const bx = Math.round(Math.cos(a) * R), by = Math.round(Math.sin(a) * R);
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (Math.abs(x) + Math.abs(y) + Math.abs(z) <= 2) m.set(bx + x, by + y + cy, z, x + y > 0 ? PR.white.base : PR.silver.hi);
  }
  return S(m, IVS);
}

/** Serket's charm: gold medallion, green cabochon, scorpion relief, bail and cord (HD 1/96, props/hdLoot.ts) */
export function divineCharm(): StaticModel {
  return charmHD();
}

/** relic gold coin standing on edge: milled edge, rim, struck ankh (HD 1/96, props/hdLoot.ts) */
export function goldCoin(): StaticModel {
  return coinHD();
}

/** broken limestone ankh with a gold inlay channel (HD 1/96, props/hdLoot.ts) */
export function ankhFragment(): StaticModel {
  return ankhHD();
}

/** bundle of three dynamite sticks taped together with a twisted fuse */
export function dynamiteBundle(): StaticModel {
  const m = new VoxelModel('dynamite');
  const sticks: [number, number][] = [[-3, 0], [3, 0], [0, 3]];
  for (const [sx, sz] of sticks) {
    for (let y = 0; y <= 20; y++)
      for (let x = -2; x <= 2; x++)
        for (let z = -2; z <= 2; z++) {
          if (!inCircle(x, z, 2.2)) continue;
          const outer = !inCircle(x, z, 1.2);
          let c = outer ? (x + z > 0 ? PR.red.hi : x + z < -1 ? PR.red.shade : PR.red.base) : PR.red.base;
          if (y === 20) c = PR.paintWhite.shade;
          m.set(sx + x, y, sz + z, c);
        }
  }
  // tape bands
  for (const y of [4, 5, 15, 16]) for (let x = -6; x <= 6; x++) for (let z = -3; z <= 6; z++) if (m.has(x, y, z) && (!m.has(x + 1, y, z) || !m.has(x - 1, y, z) || !m.has(x, y, z + 1) || !m.has(x, y, z - 1))) m.set(x, y, z, PR.parchment.base);
  // TNT lettering hint (3 dark pixels) + fuse
  m.box(-1, 9, -3, 1, 9, -3, PR.ink.base);
  m.box(0, 7, -3, 0, 9, -3, PR.ink.base);
  const fuse: V3[] = [[0, 21, 1], [1, 22, 1], [1, 23, 0], [0, 24, -1], [-1, 25, -1], [-1, 26, 0]];
  for (const [x, y, z] of fuse) m.set(x, y, z, PR.rope.shade);
  m.set(-1, 27, 0, PR.ember.hi, VF.EMISSIVE);
  return S(m, IVS);
}

