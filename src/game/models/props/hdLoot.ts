// HD loot (ASSET-AUDIT pass): treasure chests at 1/64 and the relic / pickup items at 1/96-1/128,
// sculpted on the final grid with material texture (oak and painted staves, blackened iron,
// polished gold and silver, chiselled limestone, linen weave, leather cord).
//  chestHD(tier)   planked strongbox: proud corner brackets, straps and rim bands with rivets, a
//                  lock plate with a keyhole, iron ring handles, skids, a barrel-vaulted stave lid
//                  with a hasp and hinge knuckles, and a hoard inside (straw and coins / a coin heap
//                  with gems / a gold ankh). Same contract as before: { base, lid, voxelSize, hinge }.
//  coinHD()        minted relic coin standing on edge: milled edge, raised rim, struck ankh relief.
//  ankhHD()        broken limestone ankh: bevelled edges, gold inlay channel, a fresh fracture.
//  charmHD()       Serket's medallion: beaded rim, sunburst field, green cabochon, scorpion relief, bail and cord.
//  daggerHD()      ceremonial dagger: faceted pommel with rubies, cord-wrapped grip, recurved gold
//                  guard with lapis, lenticular blade with a fuller and polished edge bevels.
//  bandageHD()     rolled linen: spiral layers on the ends, red selvedge stripe, the tail unrolled
//                  onto the ground with soft folds and a frayed end, a steel safety pin.
import { VoxelModel, VF, mix, mulRGB } from '../../../engine/voxel/VoxelModel';
import * as MT from '../materials';
import { goldM, silverM, steelM, fbm, n3, pick, ell, cap, tube, h3, hollow, M, type Mat, type V3 } from '../hdkit';

type MMat = Mat;
const woodGrain = (o: Parameters<typeof MT.woodGrain>[0]) => M(MT.woodGrain(o));
const paintedWood = (p: Parameters<typeof MT.paintedWood>[0], o: Parameters<typeof MT.paintedWood>[1]) => M(MT.paintedWood(p, o));
const blackIron = (s?: number, r?: number) => M(MT.blackIron(s, r));
const limestone = (o: Parameters<typeof MT.limestone>[0]) => M(MT.limestone(o));
const linen = (o: Parameters<typeof MT.linen>[0]) => M(MT.linen(o));
const leather = (o: Parameters<typeof MT.leather>[0]) => M(MT.leather(o));
import { PR } from './helpers';

export type ChestTier = 'wood' | 'silver' | 'gold' | 'divine';

// ============================================================================ ankh outline
/** the ankh silhouette in unit space (u across, v up; loop top ~0.84, stem foot -0.95) */
export function inAnkh(u: number, v: number) {
  const lu = u / 0.27, lv = (v - 0.5) / 0.34;
  const r = Math.hypot(lu, lv);
  if (r <= 1 && r >= 0.6 && v > 0.1) return true; // loop
  if (Math.abs(v - 0.06) < 0.078 && Math.abs(u) < 0.43 + Math.max(0, Math.abs(v - 0.06) - 0.05)) return true; // crossbar (flared ends)
  if (v < 0.1 && v > -0.95 && Math.abs(u) < 0.075 + (0.06 - v) * 0.075) return true; // stem flaring down
  return false;
}

// ============================================================================ chest
const CH = { X0: -29, X1: 28, Z0: -18, Z1: 17, HB: 28, RZ: 18, RY: 15 };

export function chestHD(tier: ChestTier = 'wood') {
  const vs = 1 / 64;
  const { X0, X1, Z0, Z1, HB, RZ, RY } = CH;
  const base = new VoxelModel('chest_' + tier);
  const lid = new VoxelModel('chest_lid_' + tier);
  const seed = { wood: 1, silver: 2, gold: 3, divine: 4 }[tier];
  const wood = (along: 'x' | 'z', i: number): MMat =>
    tier === 'wood' ? woodGrain({ along, species: 'oak', seed: seed * 13 + i * 7, figure: 0.7, knots: 0.5 })
      : tier === 'silver' ? woodGrain({ along, species: 'walnut', seed: seed * 13 + i * 7, figure: 0.6 })
        : paintedWood(tier === 'gold' ? PR.barnRed : PR.lapis, { along, seed: seed * 13 + i * 7, chip: 0.16, fade: 0.08 });
  const mats = new Map<string, MMat>();
  const W = (face: string, along: 'x' | 'z', i: number) => {
    const k = face + i;
    let m = mats.get(k);
    if (!m) mats.set(k, (m = wood(along, i)));
    return m;
  };
  const metal: Mat = tier === 'wood' ? blackIron(seed, 0.4) : tier === 'silver' ? silverM(seed) : goldM(seed, 0.6);
  const INNER = tier === 'wood' ? 0x3e2a1a : 0x2a1c12, SEAM = 0x1e140c;
  const gem = tier === 'silver' ? [0x1e6058, 0x3fbfae, 0x8af0e0] : tier === 'gold' ? [0x6a0e14, 0xc0242e, 0xff7a7a] : [0x2e6a1e, 0x6fae3a, 0xc6f48a];
  const band = (y: number) => y <= 4 || y >= 24;
  // --------------------------------------------------------------- body: planked shell, skids
  for (let x = X0; x <= X1; x++)
    for (let z = Z0; z <= Z1; z++)
      for (let y = 2; y < HB; y++) {
        const dx = Math.min(x - X0, X1 - x), dz = Math.min(z - Z0, Z1 - z), dy = y - 2;
        const d = Math.min(dx, dz, dy);
        if (d >= 3) continue; // hollow
        if ((dx === 0 && dz === 0) || (dx === 0 && dy === 0) || (dz === 0 && dy === 0)) continue; // bevel
        if (d > 0 && d < 3 && Math.min(dx, dz) >= 1 && (dx === 2 || dz === 2 || dy === 2) && dy >= 2 && Math.min(dx, dz) === 2) {
          base.set(x, y, z, INNER); // inner wall face
          continue;
        }
        const sideX = dx <= dz; // x faces are the chest's ends
        const plank = Math.floor((y - 2) / 6.5);
        const seamRow = y === 9 || y === 15 || y === 21;
        if (seamRow && d === 0) continue; // recessed plank seam
        if (seamRow && d === 1) {
          base.set(x, y, z, SEAM);
          continue;
        }
        const face = sideX ? (x < 0 ? 'xl' : 'xr') : z < 0 ? 'zb' : 'zf';
        base.set(x, y, z, W(face, sideX ? 'z' : 'x', plank)(x, y, z));
      }
  // floor + interior face
  for (let x = X0 + 3; x <= X1 - 3; x++) for (let z = Z0 + 3; z <= Z1 - 3; z++) base.set(x, 4, z, INNER);
  for (const [z0, z1] of [[-15, -11], [10, 14]]) for (let x = X0 + 1; x <= X1 - 1; x++) for (let z = z0; z <= z1; z++) for (let y = 0; y <= 1; y++) base.set(x, y, z, W('skid', 'x', 9)(x, y, z));
  // --------------------------------------------------------------- iron work (the proud layer)
  const proud = (x: number, y: number, z: number, out = 1) => {
    // the outside cell next to (x, y, z) on its outer face
    if (x === X0) return [X0 - out, y, z];
    if (x === X1) return [X1 + out, y, z];
    if (z === Z0) return [x, y, Z0 - out];
    return [x, y, Z1 + out];
  };
  const strapX = (x: number) => (x >= -17 && x <= -13) || (x >= 12 && x <= 16);
  for (let y = 2; y < HB; y++) {
    for (let x = X0; x <= X1; x++)
      for (const z of [Z0, Z1]) {
        const corner = x - X0 < 6 || X1 - x < 6;
        if (!(corner || strapX(x) || band(y))) continue;
        const [a, b, c] = proud(x, y, z);
        base.set(a, b, c, metal(a, b, c), VF.METAL);
      }
    for (let z = Z0; z <= Z1; z++)
      for (const x of [X0, X1]) {
        const corner = z - Z0 < 6 || Z1 - z < 6;
        if (!(corner || band(y))) continue;
        const [a, b, c] = proud(x, y, z);
        base.set(a, b, c, metal(a, b, c), VF.METAL);
      }
  }
  // rivets: corners, straps, bands
  const rivet = (x: number, y: number, z: number, nx: number, nz: number) => base.set(x + nx, y, z + nz, mulRGB(metal(x, y, z), 1.25), VF.METAL);
  for (const y of [7, 14, 20])
    for (const x of [X0 + 2, X1 - 2, -15, 14]) {
      rivet(x, y, Z1 + 1, 0, 1);
      rivet(x, y, Z0 - 1, 0, -1);
    }
  for (const y of [7, 14, 20]) for (const z of [Z0 + 2, Z1 - 2]) {
    rivet(X1 + 1, y, z, 1, 0);
    rivet(X0 - 1, y, z, -1, 0);
  }
  for (let x = X0 + 9; x <= X1 - 9; x += 7) for (const y of [3, 26]) {
    rivet(x, y, Z1 + 1, 0, 1);
    rivet(x, y, Z0 - 1, 0, -1);
  }
  // lock plate (rounded shield shape) with keyhole and corner rivets
  for (let x = -6; x <= 5; x++)
    for (let y = 10; y <= 25; y++) {
      const xc = x + 0.5, top = y > 21 ? Math.hypot(xc, (y - 21) * 1.4) > 6.4 : false;
      if (top) continue;
      base.set(x, y, Z1 + 2, mulRGB(metal(x, y, Z1 + 2), 1.08), VF.METAL);
    }
  for (let x = -2; x <= 1; x++) for (let y = 12; y <= 19; y++) {
    const key = Math.hypot(x + 0.5, y - 17.5) < 1.7 || (Math.abs(x + 0.5) < 1 && y < 17);
    if (key) base.set(x, y, Z1 + 2, 0x120c08);
  }
  for (const [x, y] of [[-4, 11], [3, 11], [-4, 20], [3, 20]]) base.set(x, y, Z1 + 3, mulRGB(metal(x, y, 0), 1.3), VF.METAL);
  if (tier !== 'wood') ell(base, [-0.5, 23, Z1 + 3], [1.8, 1.8, 1.2], (x, y, z) => pick(gem, 0.4 + (y - 23) * 0.3 + (x < 0 ? 0.2 : 0)));
  // ring handles on the ends
  for (const sx of [1, -1]) {
    const xo = sx > 0 ? X1 + 2 : X0 - 2;
    for (let y = 18; y <= 22; y++) for (let z = -3; z <= 2; z++) base.set(sx > 0 ? X1 + 1 : X0 - 1, y, z, metal(0, y, z), VF.METAL);
    for (let a = 0; a < 40; a++) {
      const t = (a / 39) * Math.PI;
      const y = 19 - Math.sin(t) * 6, z = Math.cos(t) * 5.5;
      cap(base, [xo, y, z - 0.5], [xo, y, z - 0.5], 1, 1, metal, VF.METAL);
    }
  }
  // hinge knuckles on the back (base half)
  for (const [x0, x1] of [[-17, -15], [12, 14]]) for (let x = x0; x <= x1; x++) for (const [y, z] of [[26, Z0 - 2], [27, Z0 - 2], [26, Z0 - 1], [27, Z0 - 1]]) base.set(x, y, z, metal(x, y, z), VF.METAL);
  // --------------------------------------------------------------- the hoard inside
  const COIN = [0x6e4610, 0xa8701c, 0xd49a2a, 0xf0c048, 0xfff0a6];
  const heapH = tier === 'wood' ? 0 : tier === 'silver' ? 10 : tier === 'gold' ? 16 : 19;
  if (tier === 'wood') {
    // straw bedding and a few loose coins
    for (let x = X0 + 3; x <= X1 - 3; x++)
      for (let z = Z0 + 3; z <= Z1 - 3; z++) {
        const h = 5 + Math.round(2.5 + n3(x * 0.2, 0, z * 0.2, 3) * 2.5);
        for (let y = 5; y <= h; y++) base.set(x, y, z, pick([0x9a7a2c, 0xc8a84a, 0xe8c868, 0xf8e08c], 0.4 + n3(x * 0.15, y * 0.9, z * 0.9, 5) * 0.6));
      }
    for (let i = 0; i < 7; i++) {
      const cx = -18 + i * 6, cz = Math.round(n3(i, 1, 2) * 8);
      ell(base, [cx, 10, cz], [2.6, 0.7, 2.6], (x, y, z) => pick(COIN, 0.55 + (h3(x, y, z) - 0.5) * 0.5), VF.METAL);
    }
  } else {
    for (let x = X0 + 3; x <= X1 - 3; x++)
      for (let z = Z0 + 3; z <= Z1 - 3; z++) {
        const r = Math.hypot((x + 0.5) / 26, (z + 0.5) / 15);
        const h = Math.min(HB - 3, Math.round(5 + heapH * Math.max(0, 1 - r * r) + n3(x * 0.3, 0, z * 0.3, 8) * 1.6));
        for (let y = 5; y <= h; y++) {
          // coin faces: each 2x2 cell is one coin, rims a shade darker
          const cell = h3(x >> 1, y, z >> 1);
          const c = y === h ? pick(COIN, 0.55 + cell * 0.45) : pick(COIN, 0.3 + cell * 0.4);
          base.set(x, y, z, c, VF.METAL);
        }
      }
    // gems scattered on the heap, a standing gold ankh in the divine reliquary
    for (let i = 0; i < (tier === 'silver' ? 3 : 6); i++) {
      const gx = -16 + i * 7, gz = Math.round(n3(i, 4, 1) * 7);
      const top = Math.min(HB - 3, Math.round(5 + heapH * Math.max(0, 1 - ((gx / 26) ** 2 + (gz / 15) ** 2)))) + 1;
      const g = i % 2 ? gem : [0x1a2e60, 0x3a62b8, 0x8ab0f0];
      ell(base, [gx, top, gz], [1.6, 1.3, 1.6], (x, y) => pick(g, 0.35 + (y - top) * 0.4));
    }
    if (tier === 'divine')
      for (let x = -6; x <= 5; x++) for (let y = 0; y <= 14; y++) if (inAnkh((x + 0.5) / 12, (y - 7) / 8.5)) base.set(x, HB - 6 + y - 7, 0, goldM(9, 0.9)(x, y, 0), VF.METAL);
  }
  // --------------------------------------------------------------- lid: barrel vault of staves
  for (let x = X0; x <= X1; x++)
    for (let z = Z0; z <= Z1; z++)
      for (let y = HB; y <= HB + RY + 1; y++) {
        const zc = z + 0.5, yy = y - HB + 0.5;
        const r = Math.hypot(zc / RZ, yy / RY);
        if (r > 1) continue;
        const endCap = x - X0 < 3 || X1 - x < 3;
        if (!endCap && Math.hypot(zc / (RZ - 3), yy / (RY - 3)) < 1) continue; // hollow vault
        if (r > 0.96 && (x === X0 || x === X1)) continue; // soft arris
        const th = Math.atan2(yy * (RZ / RY), zc); // 0 front .. PI back
        const stave = Math.floor(th / (Math.PI / 7));
        const outer = r > 0.9;
        const seam = outer && !endCap && Math.abs(th / (Math.PI / 7) - Math.round(th / (Math.PI / 7))) < 0.045 && th > 0.1 && th < Math.PI - 0.1;
        if (seam) {
          lid.set(x, y, z, SEAM);
          continue;
        }
        lid.set(x, y, z, endCap ? W(x < 0 ? 'lxl' : 'lxr', 'z', 20)(x, y, z) : W('lid', 'x', 30 + stave)(x, y, z));
      }
  // proud iron over the vault: straps, end arcs, rim band along the lower edges
  for (let x = X0 - 1; x <= X1 + 1; x++)
    for (let z = Z0 - 1; z <= Z1 + 1; z++)
      for (let y = HB; y <= HB + RY + 2; y++) {
        const zc = z + 0.5, yy = y - HB + 0.5;
        const ro = Math.hypot(zc / (RZ + 1), yy / (RY + 1)), ri = Math.hypot(zc / RZ, yy / RY);
        if (ro > 1 || ri <= 1) continue;
        const endArc = (x <= X0 + 5 || x >= X1 - 5) && x >= X0 && x <= X1;
        if (!(strapX(x) || endArc || yy < 3.5) || x < X0 || x > X1) continue;
        lid.set(x, y, z, metal(x, y, z), VF.METAL);
      }
  for (const x of [X0 - 1, X1 + 1])
    for (let z = Z0; z <= Z1; z++)
      for (let y = HB; y <= HB + RY + 1; y++) {
        const r = Math.hypot((z + 0.5) / RZ, (y - HB + 0.5) / RY);
        if (r <= 1 && r > 0.8) lid.set(x, y, z, metal(x, y, z), VF.METAL);
      }
  // hasp hanging over the lock plate, hinge knuckles at the back
  for (let x = -3; x <= 2; x++) {
    for (let y = 21; y <= HB + 1; y++) if (!(y < 24 && Math.abs(x + 0.5) < 1.2)) lid.set(x, y, Z1 + 3, mulRGB(metal(x, y, 0), 1.1), VF.METAL);
    for (let y = HB; y <= HB + 2; y++) lid.set(x, y, Z1 + 2, metal(x, y, 1), VF.METAL);
  }
  for (const [x0, x1] of [[-14, -13], [15, 16]]) for (let x = x0; x <= x1; x++) for (const [y, z] of [[28, Z0 - 2], [29, Z0 - 2], [28, Z0 - 1], [29, Z0 - 1]]) lid.set(x, y, z, metal(x, y, z), VF.METAL);
  if (tier === 'divine') {
    // a gold scarab with spread wings in relief on the crown of the lid
    const yTop = HB + RY + 1;
    for (let x = -12; x <= 11; x++)
      for (let z = -5; z <= 6; z++) {
        const xc = x + 0.5, zc = z + 0.5;
        const body = (xc / 3.6) ** 2 + (zc / 5) ** 2 < 1, head = (xc / 2.2) ** 2 + ((zc - 5.4) / 1.6) ** 2 < 1;
        const wing = Math.abs(xc) > 3 && Math.abs(xc) < 12 && zc > -2 + Math.abs(xc) * 0.2 && zc < 3.5 - Math.abs(xc) * 0.15;
        if (!(body || head || wing)) continue;
        let y = yTop;
        while (y > HB && !lid.has(x, y, z)) y--;
        lid.set(x, y + 1, z, goldM(11, 0.9)(x, y, z), VF.METAL);
        if (body && Math.abs(xc) > 0.6) lid.set(x, y + 2, z, goldM(12, 1)(x, y, z), VF.METAL);
      }
  }
  if (tier === 'gold' || tier === 'divine') ell(lid, [-0.5, HB + 5, Z1 + 2.5], [1.6, 1.6, 1.1], (x, y) => pick(gem, 0.4 + (y - HB - 5) * 0.3));
  hollow(base, 3);
  const hinge: V3 = [0, HB, Z0];
  const b = base.bounds();
  return { base, lid, voxelSize: vs, hinge, basePivot: [(b.minX + b.maxX + 1) / 2, b.minY, (b.minZ + b.maxZ + 1) / 2] as V3 };
}

// ============================================================================ relic coin
const GOLD = [0x6e4610, 0xa8701c, 0xd49a2a, 0xf0c048, 0xfff0a6];
export function coinHD() {
  const m = new VoxelModel('gold_coin');
  const R = 16, cy = R;
  const s = R * 0.6;
  for (let x = -R; x < R; x++)
    for (let y = -R; y < R; y++) {
      const xc = x + 0.5, yc = y + 0.5, d = Math.hypot(xc, yc);
      if (d > R) continue;
      const ang = Math.atan2(yc, xc);
      const rim = d > R - 3.2, edge = d > R - 1;
      const relief = inAnkh(xc / s, yc / s);
      const dots = Math.abs(d - (R - 5.2)) < 0.7 && Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 28) % 2 === 0;
      const zMax = rim || relief || dots ? 3 : 2;
      const lit = (yc - xc) / R;
      for (let z = -zMax; z < zMax; z++) {
        const face = z === -zMax || z === zMax - 1;
        let t = 0.5 + lit * 0.25;
        if (rim) t += face ? 0.3 : 0.1;
        if (relief && face) t += 0.35 + (yc > 0 ? 0.1 : 0);
        if (!rim && !relief && face) t -= 0.12 + (fbm(xc * 0.2, yc * 0.2, z, 3) > 0.3 ? 0.1 : 0);
        if (edge && Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 64) % 2 === 0) t -= 0.35; // milled edge
        m.set(x, y + cy, z, pick(GOLD, t), VF.METAL);
      }
    }
  return { model: m, voxelSize: 1 / 96 };
}

// ============================================================================ ankh fragment
export function ankhHD() {
  const m = new VoxelModel('ankh_fragment');
  const K = 42, V0 = -0.56; // voxels per unit; the stem is broken at v = V0
  const stone = limestone({ seed: 7, tones: [0x8e867a, 0xb2aa9a, 0xcac2b0, 0xdcd4c2, 0xece4d2] });
  const fresh = [0xc8bca6, 0xdcd2be, 0xeee6d4];
  const inl = goldM(5, 0.8);
  const inside = (x: number, y: number, d = 0) => {
    const u = (x + 0.5) / K, v = (y + 0.5) / K + V0;
    if (d === 0) return inAnkh(u, v);
    return inAnkh(u + d, v) && inAnkh(u - d, v) && inAnkh(u, v + d) && inAnkh(u, v - d);
  };
  for (let x = -20; x < 20; x++)
    for (let y = 0; y < 62; y++) {
      if (!inside(x, y)) continue;
      // jagged break across the stem foot
      const brk = 2.5 + n3(x * 0.35, 0, 0, 4) * 2.5 + (h3(x, 1, 3) < 0.3 ? 1 : 0);
      if (y < brk) continue;
      const deep = inside(x, y, 1.6 / K), deeper = inside(x, y, 3 / K);
      const th = deeper ? 4 : deep ? 3 : 2;
      for (let z = -th; z < th; z++) {
        const chip = !deep && h3(x, y, z) < 0.07;
        if (chip) continue;
        m.set(x, y, z, y < brk + 1.5 ? pick(fresh, h3(x, y, z)) : stone(x, y, z));
      }
    }
  // the gold inlay channel down the centre lines (front face): loop ring, crossbar, stem
  for (let x = -20; x < 20; x++)
    for (let y = 0; y < 62; y++) {
      const u = (x + 0.5) / K, v = (y + 0.5) / K + V0;
      const lr = Math.hypot(u / 0.27, (v - 0.5) / 0.34);
      const on = (Math.abs(lr - 0.8) < 0.05 && v > 0.12) || (Math.abs(v - 0.06) < 0.014 && Math.abs(u) < 0.38) || (Math.abs(u) < 0.016 && v < 0.02 && v > V0 + 0.12);
      if (!on || !m.has(x, y, 3)) continue;
      m.del(x, y, 3);
      m.set(x, y, 2, inl(x, y, 2), VF.METAL);
    }
  return { model: m, voxelSize: 1 / 96 };
}

// ============================================================================ Serket's charm
export function charmHD() {
  const m = new VoxelModel('divine_charm');
  const R = 16, cy = R + 1;
  const G = goldM(4, 0.6), GH = goldM(8, 1);
  const V = [0x1e4a12, 0x2e6a1e, 0x4f8a2e, 0x6fae3a, 0x9ee05a, 0xd8f8b0];
  for (let x = -R; x < R; x++)
    for (let y = -R; y < R; y++) {
      const xc = x + 0.5, yc = y + 0.5, d = Math.hypot(xc, yc);
      if (d > R) continue;
      const ang = Math.atan2(yc, xc);
      const rim = d > R - 3;
      for (let z = -2; z <= (rim ? 2 : 0); z++) m.set(x, y + cy, z, rim && z === 2 ? GH(x, y, z) : G(x, y, z), VF.METAL);
      // sunburst engraving across the field
      if (!rim && d > 7 && Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 36) % 2 === 0) m.set(x, y + cy, 0, mulRGB(G(x, y, 0), 0.78), VF.METAL);
    }
  // beaded rim
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    ell(m, [Math.cos(a) * (R - 1.5) - 0.5, Math.sin(a) * (R - 1.5) + cy - 0.5, 2.6], [1.1, 1.1, 1], GH, VF.METAL);
  }
  // green cabochon in a gold bezel
  ell(m, [-0.5, cy - 0.5, 1], [6.8, 6.8, 2], G, VF.METAL);
  ell(m, [-0.5, cy - 0.5, 1.5], [5.6, 5.6, 4], (x, y, z) => pick(V, 0.3 + (y - cy) / 14 - (x / 20) + (z - 1) / 8 + 0.15));
  m.set(-3, cy + 2, 5, 0xffffff).set(-2, cy + 3, 5, 0xf4ffe8);
  // scorpion relief: tail segments curling round the gem, the stinger over the top, claws below
  const tail: V3[] = [];
  for (let i = 0; i <= 7; i++) {
    const a = -1.2 + i * 0.36;
    tail.push([Math.cos(a) * 10.5, cy + Math.sin(a) * 10.5, 1.5]);
  }
  tail.forEach((p, i) => ell(m, p, [1.9 - i * 0.12, 1.9 - i * 0.12, 1.3], GH, VF.METAL));
  tube(m, [tail[7], [tail[7][0] - 3, tail[7][1] + 1, 1.6], [tail[7][0] - 5, tail[7][1] - 1.5, 1.6]], (t) => 1.3 - t, GH, VF.METAL);
  for (const sx of [1, -1]) tube(m, [[sx * 3, cy - 9, 1.5], [sx * 7, cy - 11.5, 1.5], [sx * 9, cy - 9, 1.5]], (t) => 1.3 - t * 0.4, GH, VF.METAL);
  // bail and the leather cord loop
  for (let x = -3; x <= 2; x++) for (let y = 2 * R; y <= 2 * R + 5; y++) for (let z = -2; z <= 1; z++) if (!(Math.abs(x + 0.5) < 1.6 && y > 2 * R + 1 && y < 2 * R + 4)) m.set(x, y + 1, z, G(x, y, z), VF.METAL);
  const cord = leather({ tone: 0x6a4024, seed: 2 });
  const pts: V3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI;
    pts.push([Math.cos(t) * 9 - 0.5, 2 * R + 4 + Math.sin(t) * 11, -0.5]);
  }
  tube(m, pts, () => 1.2, (x, y, z) => cord(x, y, z));
  return { model: m, voxelSize: 1 / 96 };
}

// ============================================================================ dagger
export function daggerHD() {
  const m = new VoxelModel('dagger');
  const G = goldM(6, 0.7), GH = goldM(2, 1);
  const RUBY = [0x6a0e14, 0xa81c24, 0xd83a3a, 0xff8a8a];
  // pommel: faceted gold knob with a ruby each side
  for (let x = -6; x < 6; x++)
    for (let y = 0; y < 9; y++)
      for (let z = -6; z < 6; z++) {
        const xc = x + 0.5, yc = y + 0.5 - 4.5, zc = z + 0.5;
        if (Math.abs(xc) + Math.abs(zc) * 1.1 + Math.abs(yc) * 0.9 > 7.2 || xc * xc + zc * zc > 30) continue;
        m.set(x, y, z, Math.abs(xc) + Math.abs(zc) > 5.5 ? GH(x, y, z) : G(x, y, z), VF.METAL);
      }
  for (const sz of [1, -1]) ell(m, [-0.5, 4.5, sz * 4.6 - 0.5], [1.8, 1.8, 1.1], (x, y) => pick(RUBY, 0.4 + (y - 4) * 0.25));
  // grip: tapered core wrapped in a spiral leather cord, a gold ferrule each end
  for (let y = 9; y < 28; y++)
    for (let x = -4; x < 4; x++)
      for (let z = -4; z < 4; z++) {
        const xc = x + 0.5, zc = z + 0.5, r = Math.hypot(xc, zc);
        const R = 3.2 - (y - 9) * 0.02 + (Math.abs(y - 18) < 6 ? 0.25 : 0);
        if (r > R) continue;
        const ferrule = y < 11 || y > 25;
        if (ferrule) {
          m.set(x, y, z, G(x, y, z), VF.METAL);
          continue;
        }
        const ph = ((y * 0.62 + Math.atan2(zc, xc) / (Math.PI * 2)) % 1 + 1) % 1;
        m.set(x, y, z, ph < 0.14 ? 0x2a160a : ph < 0.55 ? 0x6a4024 : 0x8a5530);
      }
  // guard: a gold bar with recurved quillons, lapis inlays and a turquoise boss
  cap(m, [-12, 29.5, -0.5], [11, 29.5, -0.5], 2.4, 2.4, G, VF.METAL);
  for (const sx of [1, -1]) tube(m, [[sx * 11.5 - 0.5, 29.5, -0.5], [sx * 15 - 0.5, 31, -0.5], [sx * 16 - 0.5, 34, -0.5], [sx * 14.5 - 0.5, 36.5, -0.5]], (t) => 2.1 - t * 1.1, GH, VF.METAL);
  for (const sx of [1, -1]) for (const sz of [1, -1]) ell(m, [sx * 6.5 - 0.5, 29.5, sz * 2.2 - 0.5], [1.3, 1.2, 0.8], (x, y) => pick([0x1a2e60, 0x3a62b8, 0x8ab0f0], 0.4 + (y - 29) * 0.3));
  ell(m, [-0.5, 30, -0.5], [2.6, 2.6, 3.1], (x, y, z) => pick([0x1e6058, 0x3fbfae, 0x8af0e0], 0.35 + (y - 30) * 0.2 + Math.abs(z) * 0.08));
  // blade: lenticular section, a fuller down the middle, polished edge bevels
  const BL = 46, B0 = 32;
  const BLADE = [0x5c636c, 0x7e868f, 0xa2a9b1, 0xc4cad0, 0xe2e6ea];
  const steel: Mat = (x, y, z) => pick(BLADE, 0.55 + fbm(x * 0.1, y * 0.03, z * 0.1, 4) * 0.45 + n3(x * 0.6, y * 0.05, 0, 2) * 0.12);
  for (let y = B0; y < B0 + BL; y++) {
    const t = (y - B0) / BL;
    const w = 5.4 * (t < 0.72 ? 1 - t * 0.18 : (1 - t) / 0.28 * 0.87);
    for (let x = -7; x < 7; x++) {
      const xc = x + 0.5, a = Math.abs(xc) / Math.max(0.6, w);
      if (a > 1) continue;
      const th = Math.max(0.55, 2.2 * (1 - a * a));
      for (let z = -3; z < 3; z++) {
        const zc = z + 0.5;
        if (Math.abs(zc) > th) continue;
        const fuller = Math.abs(xc) < 1.1 && t < 0.62 && Math.abs(zc) > th - 0.9;
        if (fuller && Math.abs(zc) > th - 0.6 && th > 1.6) continue;
        let c = steel(x, y, z);
        if (a > 0.72) c = mix(c, 0xeef2f6, 0.55); // honed bevel
        if (fuller) c = mulRGB(c, 0.7);
        if (n3(y * 0.12, xc * 0.5, zc, 3) > 0.55) c = mix(c, 0xb8c0c8, 0.25); // folded-steel figure
        m.set(x, y, z, c, VF.METAL);
      }
    }
  }
  return { model: m, voxelSize: 1 / 128 };
}

// ============================================================================ bandage roll
export function bandageHD() {
  const m = new VoxelModel('bandage');
  const R = 13, L = 12, cy = 13;
  const cloth = linen({ seed: 4, tone: 0xe6dcc2, stains: 0.25 });
  const RED = [0x8a2418, 0xb03424, 0xc8442f];
  for (let x = -L; x < L; x++)
    for (let y = -R; y < R; y++)
      for (let z = -R; z < R; z++) {
        const yc = y + 0.5, zc = z + 0.5, r = Math.hypot(yc, zc);
        if (r > R - (Math.abs(x + 0.5) > L - 1 ? 0.6 : 0)) continue;
        if (r < 2.2) continue; // the hollow core
        const end = Math.abs(x + 0.5) > L - 1.2;
        let c: number;
        if (end) {
          const sp = (r + (Math.atan2(zc, yc) / (Math.PI * 2)) * 1.7) % 1.7;
          c = sp < 0.45 ? 0xb8ab8a : sp < 1.1 ? 0xeee4cc : 0xdcd0b2;
        } else if (r > R - 1.2) {
          const ax = Math.abs(x + 0.5);
          c = ax > L - 3.2 && ax < L - 1.6 ? pick(RED, 0.5 + yc / 26) : cloth(x, y, z);
        } else c = 0xd8ccb0;
        m.set(x, y + cy, z, c, VF.SOFTAO);
      }
  // the loose tail unrolled forward onto the ground, soft folds and a frayed end
  for (let z = 6; z < 40; z++) {
    const fold = Math.max(0, Math.sin((z - 6) * 0.32)) * 1.6;
    for (let x = -L + 1; x < L - 1; x++) {
      const fr = z > 36 && h3(x, 0, z) < (z - 36) * 0.25;
      if (fr) continue;
      const y = Math.round(fold + (x + 0.5) * 0.04);
      const ax = Math.abs(x + 0.5);
      const c = ax > L - 3.2 && ax < L - 1.6 ? RED[1] : cloth(x, y, z);
      m.set(x, y, z, c, VF.SOFTAO);
      if (z < 9) m.set(x, y + 1, z, cloth(x, y + 1, z), VF.SOFTAO);
    }
  }
  // steel safety pin across the tail
  const pin = silverM(3);
  tube(m, [[-7, 1.2, 24], [6, 1.2, 24]], () => 0.6, pin, VF.METAL);
  tube(m, [[-7, 1.2, 26], [6, 1.2, 26]], () => 0.6, pin, VF.METAL);
  for (let a = 0; a < 12; a++) {
    const t = Math.PI / 2 - (a / 11) * Math.PI;
    m.set(-8 - Math.round(Math.cos(t) * 1.2), 1, 25 + Math.round(Math.sin(t) * 1.2), pin(0, 0, a), VF.METAL);
  }
  ell(m, [6.5, 1.4, 25], [1.6, 1, 1.8], pin, VF.METAL);
  return { model: m, voxelSize: 1 / 96 };
}
