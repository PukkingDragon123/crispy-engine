// THE BAZAAR INSIDE GOBI'S SHELL (ui/bazaar/Bazaar.ts): the sculpted pieces. Gobi's shop-house is
// bigger on the inside: through its door the hunter steps into a vaulted hall under the turtle's own
// carapace, ringed with market stalls.
//
//   the hall    an oval floor of worn sandstone flags with sand drifted against the walls (1/16 m),
//               and the shell vault over it (1/8 m): bone plates with growth rings and zig-zag sutures,
//               the ribs fanning out from the spine, three cracks where the acacia's roots hang down
//               and the sun pours in; both carry the pixel-art block skin (world/BlockSkin)
//   booths      timber posts and a slanted, sagging striped awning with a scalloped, tasselled valance
//   gunsmith    a plank rack with peg pairs for long guns, a scarred oak bench with a vise, an oil can,
//               cartridge boxes and spent brass
//   tonics      an apothecary cabinet crowded with coloured jars and bottles over a wall of little
//               labelled drawers, a narrow teal counter with a mortar and pestle and herbs drying
//   counter     Ozymandias's own: a walnut counter with a kilim down its front, the brass scale, the
//               till, the coin tray the coins land in, his ledger, a candle, and a tall shelf behind
//   fortune     a crystal ball on a brass claw stand and little easels for the cards
//   curios      a curio shelf of statuettes, vases, scarabs and a skull behind pedestals
//   black       a velvet alcove with a draped table, a red glass lantern and two curtains that draw
//   the rest    a canvas tarp roped over a stall still shut, carved hanging signboards with Alagard
//               type, the door, sacks, hanging roots, a wrapped parcel for a bought ware, and the
//               arcana cards (the tarot frame with a sculpted emblem)
// Units are metres; a stall's frame has its origin on the floor at its centre, the customer's side +z.
import * as THREE from 'three';
import { VoxelModel, VF, type ColorFn } from '../../../engine/voxel/VoxelModel';
import { buildVoxelGeometry } from '../../../engine/voxel/Mesher';
import { hash3, noise } from '../../../engine/math/rand';
import { pine, oak, paintedWood, brass, weathered, darkWood, ropeMat, blackIron, canvas, agedPaper, clothDye } from '../../models/materials';
import { buildSkinGeometry, type SkinHint } from '../../world/BlockSkin';
import { engrave } from '../../scenes/hub/HubKit';
import { tarotFrame, sunFace, lemniscate, lightningBolt, coronaHalo, tauTree, flames } from '../../models/props/tarot';
import { modelEntry } from '../../models/lookup';
import { UiKit } from '../kit/UiKit';
import { kitCard } from '../kit/KitCard';

type Col = (x: number, y: number, z: number) => number;
const ok = (c: ColorFn, fb: number): Col => (x, y, z) => c(x, y, z) ?? fb;
const mixc = (a: number, b: number, t: number) => {
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};

// ======================================================================= the plan
export const HALL = {
  /** the floor's oval (semi-axes, m) */
  RX: 8.4,
  RZ: 7.8,
  /** the shell rises straight to here, then vaults */
  WALL: 1.4,
  RISE: 6.2,
  /** the cracks the sun comes through (x, z, radius) */
  HOLES: [[-2.6, -2.2, 0.62], [2.4, 0.6, 0.55], [-0.3, -4.6, 0.5]] as [number, number, number][],
  /** the sun through the cracks */
  SUN: new THREE.Vector3(-0.18, -1, 0.3).normalize(),
  /** the door's half width and height */
  DOOR: [1.05, 2.5] as [number, number],
};
/** the inner surface height of the vault over a floor point (m) */
export function vaultAt(x: number, z: number) {
  const r2 = (x / HALL.RX) ** 2 + (z / HALL.RZ) ** 2;
  return r2 >= 1 ? 0 : HALL.WALL + HALL.RISE * Math.sqrt(1 - r2);
}

// ======================================================================= a kit in metres
class Kit {
  readonly m: VoxelModel;
  constructor(name: string, readonly vs: number) {
    this.m = new VoxelModel(name);
  }
  D(v: number) {
    return Math.round(v / this.vs);
  }
  set(x: number, y: number, z: number, c: number | null, f: number = VF.SOLID) {
    if (c !== null) this.m.set(x, y, z, c, f);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: Col, f: number = VF.SOLID, skip?: (x: number, y: number, z: number) => boolean) {
    const D = (v: number) => this.D(v);
    for (let x = D(x0); x < Math.max(D(x0) + 1, D(x1)); x++)
      for (let y = D(y0); y < Math.max(D(y0) + 1, D(y1)); y++) for (let z = D(z0); z < Math.max(D(z0) + 1, D(z1)); z++) if (!skip?.(x, y, z)) this.m.set(x, y, z, col(x, y, z), f);
  }
  /** a turned body round a vertical axis: radii (m) per voxel row from the bottom */
  lathe(cx: number, y0: number, cz: number, radii: number[], col: (x: number, y: number, z: number, row: number) => number | null, f: number = VF.SOLID) {
    const vs = this.vs, X = cx / vs, Z = cz / vs, Y = this.D(y0);
    radii.forEach((r, row) => {
      const R = r / vs;
      if (R <= 0) return;
      for (let x = Math.floor(X - R - 1); x <= Math.ceil(X + R + 1); x++)
        for (let z = Math.floor(Z - R - 1); z <= Math.ceil(Z + R + 1); z++)
          if (Math.hypot(x + 0.5 - X, z + 0.5 - Z) <= R) {
            const c = col(x, Y + row, z, row);
            if (c !== null) this.m.set(x, Y + row, z, c, f);
          }
    });
  }
  rod(a: number[], b: number[], r: number, col: Col, f: number = VF.SOLID) {
    const vs = this.vs;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / vs) + 1;
    const R = r / vs;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const X = (a[0] + (b[0] - a[0]) * t) / vs, Y = (a[1] + (b[1] - a[1]) * t) / vs, Z = (a[2] + (b[2] - a[2]) * t) / vs;
      for (let x = Math.floor(X - R); x <= Math.ceil(X + R); x++)
        for (let y = Math.floor(Y - R); y <= Math.ceil(Y + R); y++)
          for (let z = Math.floor(Z - R); z <= Math.ceil(Z + R); z++) if (Math.hypot(x + 0.5 - X, y + 0.5 - Y, z + 0.5 - Z) <= Math.max(0.6, R)) this.m.set(x, y, z, col(x, y, z), f);
    }
  }
  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, col: Col, f: number = VF.SOLID, lump = 0.12) {
    const vs = this.vs, D = (v: number) => this.D(v);
    for (let x = D(cx - rx) - 1; x <= D(cx + rx) + 1; x++)
      for (let y = D(cy - ry) - 1; y <= D(cy + ry) + 1; y++)
        for (let z = D(cz - rz) - 1; z <= D(cz + rz) + 1; z++) {
          const u = ((x + 0.5) * vs - cx) / rx, v = ((y + 0.5) * vs - cy) / ry, w = ((z + 0.5) * vs - cz) / rz;
          if (u * u + v * v + w * w <= 1 + noise.n2(x * 0.3, z * 0.3 + y) * lump) this.m.set(x, y, z, col(x, y, z), f);
        }
  }
  geo(pivot: [number, number, number] = [0, 0, 0]) {
    const g = buildVoxelGeometry(this.m, { voxelSize: this.vs, pivot });
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
  /** the big-block version: flat faces carrying the world's pixel-art material texture (planks, canvas, weave) */
  skin(hint: SkinHint, o: { blur?: number; tones?: number; anyHue?: boolean } = {}) {
    if (!this.m.map.size) return null;
    const g = buildSkinGeometry(this.m, { voxelSize: this.vs, hint, pivot: [0, 0, 0], ...o });
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * A large piece in two layers (voxel scale follows object size): its big structure (posts, boards,
 * awnings, drapes) in coarse 1/16 m blocks with crisp pixel-art material textures (draw `skin` with
 * the pixel material), and its small things (brass, bottles, tools, tassels) in fine voxels (`fine`).
 */
export interface Parts {
  fine: THREE.BufferGeometry | null;
  skin: THREE.BufferGeometry[];
}
const BIG = 1 / 16;
/** a height snapped to the top of a big block (small things stand on the snapped tops) */
const snap = (y: number) => Math.round(y / BIG) * BIG;
const cacheP = new Map<string, Parts>();
function cachedParts(key: string, make: () => Parts) {
  let p = cacheP.get(key);
  if (!p) {
    p = make();
    cacheP.set(key, p);
  }
  return p;
}
const parts = (fine: Kit | null, ...skins: (THREE.BufferGeometry | null)[]): Parts => ({
  fine: fine && fine.m.map.size ? fine.geo() : null,
  skin: skins.filter((g): g is THREE.BufferGeometry => !!g),
});
/** dyed cloth and woven rugs keep their pattern colours exactly (no grain blur across stripes) */
const CLOTH = { blur: 0, tones: 6, anyHue: true };
const WOOD = { anyHue: true };

const cacheG = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cacheG.get(key);
  if (!g) {
    g = make();
    cacheG.set(key, g);
  }
  return g;
}

// shared colours
const KILIM = [0x8e2a20, 0xb8432e, 0x2f4a7a, 0xd9a53a, 0xe8d6b0, 0x3f6a4a];
const GLASS = [0x6a9a7e, 0x9a5a3a, 0xc8a04a, 0x5a7aa0, 0x7a4a8a, 0x3f6a4a, 0xa83a3a, 0x4a8a8a];
function kilim(u: number, v: number, seed: number) {
  const du = ((((u + seed) % 10) + 10) % 10) - 5, dv = ((((v + seed * 3) % 10) + 10) % 10) - 5;
  const d = Math.abs(du) + Math.abs(dv);
  if (d <= 1) return KILIM[3];
  if (d === 2) return KILIM[4];
  if (d === 3) return KILIM[2];
  if (d === 5 && ((v / 10) | 0) % 3 === 1) return KILIM[5];
  return (v >> 1) % 2 ? KILIM[0] : KILIM[1];
}

/** a crowded shelf board: jars, bottles, books, scrolls, boxes and a skull, left to right */
function shelfGoods(k: Kit, x0: number, x1: number, y0: number, zc: number, depth: number, seed: number, o: { books?: boolean; skulls?: boolean } = {}) {
  const WAL = ok(darkWood({ along: 'x', seed: 63 + seed }), 0x4e3220);
  let x = x0 + 0.02, n = seed * 17;
  while (x < x1 - 0.05) {
    n++;
    const r = hash3(n, seed, 9), zz = zc + (hash3(n, seed, 3) - 0.5) * depth * 0.3;
    if (r < 0.36) {
      const w = 0.035 + hash3(n, 2, seed) * 0.03, hgt = Math.floor((0.12 + hash3(n, 5, seed) * 0.14) / k.vs);
      const g = GLASS[n % GLASS.length];
      const radii = Array.from({ length: hgt }, (_v, i) => w * (i < 2 ? 0.82 : i > hgt - 3 ? 0.62 : 1));
      k.lathe(x + w, y0, zz, radii, (_x, _y, _z, row) => (row >= hgt - 2 ? 0x8a6a4a : row === 2 ? mixc(g, 0xffffff, 0.4) : row === Math.floor(hgt / 2) ? 0xe8dcbc : g), VF.SOLID | VF.SOFTAO);
      x += w * 2 + 0.025;
    } else if (r < 0.58) {
      const g = GLASS[(n + 3) % GLASS.length], s = 0.8 + hash3(n, 7, seed) * 0.5;
      k.lathe(x + 0.03, y0, zz, [0.028, 0.03, 0.03, 0.03, 0.03, 0.028, 0.02, 0.011, 0.01, 0.01, 0.01, 0.011].map((v, i) => (i < 6 ? v * s : v)), (_x, _y, _z, row) => (row === 11 ? 0xb8905a : row === 1 ? mixc(g, 0xffffff, 0.45) : g), VF.SOLID | VF.SOFTAO);
      x += 0.075;
    } else if (r < 0.76 && o.books !== false) {
      const cols = [0x8a2a20, 0x2f4a7a, 0x3f6a4a, 0xc8903a, 0x5a3a20, 0x6a3a6a];
      const nb = 3 + Math.floor(hash3(n, 7, seed) * 3);
      for (let b = 0; b < nb; b++) {
        const bw = 0.025 + hash3(n, b, 1) * 0.015, bh = 0.12 + hash3(n, b, 2) * 0.08, c = cols[(n + b) % cols.length];
        k.box(x, y0, zc - depth * 0.4, x + bw, y0 + bh, zc + depth * 0.35, (_x, y) => (y === k.D(y0 + bh * 0.8) || y === k.D(y0 + bh * 0.22) ? 0xd9a53a : c));
        x += bw + 0.003;
      }
      x += 0.03;
    } else if (r < 0.86) {
      k.rod([x + 0.03, y0 + 0.03, zc - depth * 0.4], [x + 0.03, y0 + 0.03, zc + depth * 0.4], 0.028, (_x, _y, z) => (z === k.D(zc) ? 0xb8322a : 0xe2cc98));
      x += 0.08;
    } else if (r < 0.94 || !o.skulls) {
      k.box(x, y0, zc - depth * 0.35, x + 0.12, y0 + 0.08, zc + depth * 0.3, (xx, y, z) => (z === k.D(zc + depth * 0.3) - 1 && Math.abs(xx - k.D(x + 0.06)) < 1 && y > k.D(y0 + 0.04) ? 0xe2b24a : WAL(xx, y, z)));
      x += 0.15;
    } else {
      k.blob(x + 0.06, y0 + 0.055, zc, 0.055, 0.05, 0.065, (xx, y, z) => {
        const fz = (z + 0.5) * k.vs - zc, fy = (y + 0.5) * k.vs - (y0 + 0.055), fx = Math.abs((xx + 0.5) * k.vs - (x + 0.06));
        if (fz > 0.03 && fy > -0.005 && fy < 0.025 && fx > 0.012 && fx < 0.04) return 0x2a1a10;
        return hash3(xx, y, z) > 0.85 ? 0xcdbd9c : 0xeee2c8;
      });
      x += 0.14;
    }
  }
}

// ======================================================================= the hall
/** the floor: worn sandstone flags in staggered courses, mortar, sand drifted against the shell */
export function hallFloor(): THREE.BufferGeometry {
  return cached('floor', () => {
    const vs = 1 / 16;
    const m = new VoxelModel('bazaar_floor');
    const X = Math.ceil(HALL.RX / vs) + 1, Z = Math.ceil(HALL.RZ / vs) + 1;
    const STONE = [0xb08a5c, 0xbf9868, 0xcaa474, 0xd4b080, 0xa8845a, 0xc49a6a];
    for (let x = -X; x <= X; x++)
      for (let z = -Z; z <= Z; z++) {
        const px = (x + 0.5) * vs, pz = (z + 0.5) * vs;
        const r2 = (px / HALL.RX) ** 2 + (pz / HALL.RZ) ** 2;
        if (r2 > 1.02) continue;
        // courses 0.75 m deep running across, slabs 0.6-1.2 m long, staggered
        const row = Math.floor(pz / 0.75 + 100);
        const off = hash3(row, 3, 1) * 1.1;
        const u = px + off + 50;
        let k0 = Math.floor(u / 0.9);
        const cut = (kk: number) => kk * 0.9 + (hash3(kk, row, 5) - 0.5) * 0.4;
        if (u < cut(k0)) k0--;
        else if (u >= cut(k0 + 1)) k0++;
        const du = Math.min(u - cut(k0), cut(k0 + 1) - u), dv = Math.min(((pz / 0.75 + 100) % 1) * 0.75, 0.75 - ((pz / 0.75 + 100) % 1) * 0.75);
        const mortar = du < vs * 0.9 || dv < vs * 0.9;
        const id = hash3(k0, row, 7);
        let c = mortar ? 0x7c6040 : STONE[Math.floor(id * STONE.length)];
        // the wear of nine hundred years of feet: a paler path from the door to the counter, round the stalls
        const path = Math.abs(px) < 1.4 + pz * 0.08 || Math.abs(Math.hypot(px / HALL.RX, pz / HALL.RZ) - 0.5) < 0.07;
        if (!mortar && path && hash3(x >> 1, z >> 1, 4) > 0.35) c = mixc(c, 0xe2c492, 0.25);
        if (!mortar && hash3(x, z, 11) > 0.97) c = mixc(c, 0x6a5030, 0.35); // pits
        // a chipped corner here and there
        const chipped = !mortar && du < vs * 2.5 && dv < vs * 2.5 && id > 0.6;
        // sand drifted against the shell, and blown in at the door
        const drift = (r2 - 0.8) * 9 + noise.n2(px * 0.6, pz * 0.6) * 1.2 + (pz > 5.5 && Math.abs(px) < 2 ? 1.6 - Math.abs(px) * 0.6 : 0);
        const y = chipped ? -2 : -1;
        if (drift > 0.6) {
          const S = [0xe2c492, 0xd9b276, 0xf0d29a, 0xe8c48a];
          const sc = S[Math.floor(hash3(x, z, 2) * 4)];
          m.set(x, -1, z, sc);
          if (drift > 1.4) m.set(x, 0, z, S[(Math.floor(hash3(x, z, 9) * 4) + 1) % 4]);
          if (drift > 2.3) m.set(x, 1, z, S[2]);
          m.set(x, -2, z, 0x9a7a52);
          continue;
        }
        m.set(x, y, z, c);
        if (y === -1) m.set(x, -2, z, 0x8a6a46);
        else m.set(x, -3, z, 0x8a6a46);
      }
    const g = buildSkinGeometry(m, { voxelSize: vs, hint: 'stone', pivot: [0, 0, 0] });
    g.computeBoundingSphere();
    return g;
  });
}

/** the inside of Gobi's carapace: bone plates, sutures, growth rings, ribs and spine, the sun cracks, the door */
export function hallVault(): THREE.BufferGeometry {
  return cached('vault', () => {
    const vs = 1 / 8;
    const m = new VoxelModel('bazaar_vault');
    const { RX, RZ, WALL, RISE, HOLES, DOOR } = HALL;
    const T = 0.05;
    const X = Math.ceil((RX * (1 + T)) / vs) + 1, Z = Math.ceil((RZ * (1 + T)) / vs) + 1, Y = Math.ceil((WALL + RISE * (1 + T)) / vs) + 1;
    const BONE = [0xb89a6c, 0xc8a87a, 0xd6b88a, 0xe2c89c, 0xecd6ae];
    // the plates: a scute pattern round the dome (a row of vertebral plates down the spine, costals either side, marginals at the rim)
    const plateOf = (px: number, pz: number, py: number) => {
      const side = px < 0 ? -1 : 1;
      const rn = Math.hypot(px / RX, pz / RZ);
      if (py < WALL + 0.9) return { id: 300 + Math.floor((Math.atan2(pz, px) + Math.PI) / (Math.PI / 11)), cx: 0, cz: 0, ring: (WALL + 0.9 - py) * 1.3 };
      if (Math.abs(px) < 1.5 + pz * 0.03) {
        const k = Math.round(pz / 2.6);
        return { id: 100 + k, cx: 0, cz: k * 2.6, ring: Math.hypot(px * 1.1, pz - k * 2.6) };
      }
      const k = Math.round(pz / 2.9);
      return { id: 200 + k * side, cx: side * (1.5 + rn * 3.5), cz: k * 2.9, ring: Math.hypot(px - side * 4.2, (pz - k * 2.9) * 1.1) };
    };
    for (let x = -X; x <= X; x++)
      for (let z = -Z; z <= Z; z++) {
        const px = (x + 0.5) * vs, pz = (z + 0.5) * vs;
        const r2 = (px / RX) ** 2 + (pz / RZ) ** 2;
        // the ribs bulge in from the shell: one every 1.45 m down each side, and the spine along the top
        const ribD = Math.abs(pz - Math.round(pz / 1.45) * 1.45);
        const rib = Math.abs(px) > 1.2 && ribD < 0.13 ? 0.022 : 0;
        const spine = Math.abs(px) < 0.32 ? 0.03 * (0.6 + 0.4 * Math.cos((pz / 0.6) * Math.PI)) : 0;
        const inward = Math.max(rib, spine);
        for (let y = 0; y <= Y; y++) {
          const py = (y + 0.5) * vs;
          const f = py <= WALL ? Math.sqrt(r2) : Math.sqrt(r2 + ((py - WALL) / RISE) ** 2);
          if (f < 1 - inward || f > 1 + T) continue;
          // the door
          if (pz > 0 && Math.abs(px) < DOOR[0] && py < DOOR[1] - 0.35 + Math.sqrt(Math.max(0, 1 - (px / DOOR[0]) ** 2)) * 0.35) continue;
          // the sun cracks (ragged), high up
          let hole = false;
          for (const [hx, hz, hr] of HOLES) {
            const d = Math.hypot(px - hx, pz - hz);
            const a = Math.atan2(pz - hz, px - hx);
            if (d < hr * (0.75 + 0.35 * noise.n2(a * 1.6 + hx, hz)) && py > 4) hole = true;
          }
          if (hole) continue;
          const pl = plateOf(px, pz, py);
          const sut = plateOf(px + vs * 1.2, pz, py).id !== pl.id || plateOf(px, pz + vs * 1.2, py).id !== pl.id;
          let c: number;
          if (inward > 0 && f < 1 - inward * 0.3) {
            // rib / spine bone: paler, smoother, porous here and there
            c = hash3(x, y, z) > 0.9 ? 0xc8ae84 : spine > 0 ? 0xf0dcb6 : 0xe8d2a8;
          } else if (sut) {
            // the zig-zag sutures between plates, darker with the dust of ages
            c = hash3(x, y, z) > 0.5 ? 0x6e5434 : 0x7e6240;
          } else {
            // growth rings round each plate's centre, a soft wash of tone between
            const ring = Math.floor(pl.ring / 0.32 + noise.n2(px * 0.4, pz * 0.4) * 0.6);
            const L = BONE.length, t = (((hash3(pl.id, 1, 3) * 2 + (((ring % 3) + 3) % 3)) % L) + L) % L;
            c = BONE[Math.floor(t) % L];
            if (((ring % 4) + 4) % 4 === 0) c = mixc(c, 0x8a6a44, 0.22);
          }
          // darker low down (sand, hands, lamp smoke)
          if (py < 1.1) c = mixc(c, 0x8a6a46, (1.1 - py) * 0.4);
          m.set(x, y, z, c);
        }
      }
    const g = buildSkinGeometry(m, { voxelSize: vs, hint: 'rock', pivot: [0, 0, 0] });
    g.computeBoundingSphere();
    return g;
  });
}

/** the acacia's roots hanging through a crack (origin at the crack, hanging down) */
export function roots(seed: number): THREE.BufferGeometry {
  return cached('roots' + seed, () => {
    const k = new Kit('bazaar_roots_' + seed, 1 / 32);
    const BARK = [0x5a3e26, 0x6a4a2e, 0x7a5636, 0x4a3220];
    for (let r = 0; r < 7; r++) {
      let p = [(hash3(r, seed, 1) - 0.5) * 0.9, 0.1, (hash3(r, seed, 2) - 0.5) * 0.9];
      const len = 0.6 + hash3(r, seed, 3) * 1.4;
      let th = 0.035 + hash3(r, seed, 4) * 0.025;
      for (let s = 0; s < 14; s++) {
        const q = [p[0] + (noise.n2(r * 3.1 + s * 0.4, seed) * 0.12), p[1] - len / 14, p[2] + noise.n2(seed, r * 2.3 + s * 0.4) * 0.12];
        k.rod(p, q, th, (x, y, z) => BARK[Math.floor(hash3(x, y, z) * BARK.length)]);
        // little rootlets
        if (s > 3 && hash3(r, s, seed) > 0.7) k.rod(q, [q[0] + (hash3(s, r, 1) - 0.5) * 0.25, q[1] - 0.12, q[2] + (hash3(s, r, 2) - 0.5) * 0.25], 0.008, () => 0x6a4a2e);
        p = q;
        th *= 0.93;
      }
    }
    return k.geo();
  });
}

/** the door frame: hewn posts, a lintel carved with a turtle, the two leaves standing open into the hall */
export function doorFrame(): Parts {
  return cachedParts('door', () => {
    const k = new Kit('bazaar_door', 1 / 32);
    const K = new Kit('bazaar_door_wood', BIG);
    const [W, H] = HALL.DOOR;
    const POST = ok(weathered({ along: 'y', seed: 31, checks: 0.5 }), 0x7a5a3a);
    const BEAM = ok(darkWood({ along: 'x', seed: 32 }), 0x4e3220);
    for (const s of [-1, 1]) K.box(s * W - 0.12, 0, -0.14, s * W + 0.12, H, 0.14, POST);
    K.box(-W - 0.24, H, -0.16, W + 0.24, H + 0.26, 0.16, BEAM);
    // the carving on the lintel: a little walking turtle in a sun ring, brass
    const BR = ok(brass({ seed: 33, patina: 0.3, polish: 0.5 }), 0xc4952e);
    k.blob(0, H + 0.13, -0.17, 0.14, 0.07, 0.02, BR, VF.SOLID | VF.METAL, 0);
    k.blob(0.16, H + 0.12, -0.17, 0.04, 0.03, 0.02, BR, VF.SOLID | VF.METAL, 0);
    for (const lx of [-0.09, 0.09]) k.rod([lx, H + 0.09, -0.17], [lx, H + 0.04, -0.17], 0.015, BR, VF.SOLID | VF.METAL);
    // the leaves, swung open into the hall
    for (const s of [-1, 1]) {
      const L = ok(paintedWood(0x4f8a86, { along: 'y', seed: 40 + s, chip: 0.4, fade: 0.25 }), 0x4f8a86);
      const a = 1.2, Lw = W * 0.96, dx = -s * Math.cos(a), dz = -Math.sin(a);
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, x0 = s * W + dx * t * Lw, z0 = dz * t * Lw;
        K.box(x0 - 0.03, 0.06, z0 - 0.03, x0 + 0.03, H - 0.05, z0 + 0.03, (x, y, z) => (y % 9 === 0 ? 0x2e3a36 : L(x, y, z)));
      }
      // its iron ring pull
      k.rod([s * W + dx * Lw * 0.8, 1.05, dz * Lw * 0.8 + 0.03], [s * W + dx * Lw * 0.8, 0.95, dz * Lw * 0.8 + 0.03], 0.012, ok(blackIron(41, 0.3), 0x3a3a3e), VF.SOLID | VF.METAL);
    }
    // a doormat
    for (let x = k.D(-0.7); x < k.D(0.7); x++) for (let z = k.D(-0.5); z < k.D(0.2); z++) k.set(x, 0, z, ((x + z) & 3) === 0 ? 0xe8d6b0 : ((z >> 2) & 1) ? 0x2f4a7a : 0xa83a2a, VF.SOLID | VF.SOFTAO);
    return parts(k, K.skin('wood', WOOD));
  });
}

// ======================================================================= the booths
export interface BoothLook {
  cloth: number;
  stripe: number;
  /** half width (m) */
  hw?: number;
}
/** a market booth: four posts, beams, a slanted sagging striped awning with a scalloped, tasselled valance */
export function booth(look: BoothLook, seed: number): Parts {
  return cachedParts(`booth|${look.cloth}|${look.stripe}|${look.hw ?? 1.35}|${seed}`, () => {
    const k = new Kit('bazaar_booth', 1 / 32);
    // the frame in big plank blocks, the awning in big cloth blocks; pads, lashings and tassels fine
    const K = new Kit('bazaar_booth_wood', BIG), A = new Kit('bazaar_booth_cloth', BIG);
    const hw = look.hw ?? 1.35, zb = -0.66, zf = 0.62, hb = 2.66, hf = 2.3;
    const POST = ok(weathered({ along: 'y', seed: seed * 3 + 1, checks: 0.4 }), 0x7a5a3a);
    const BEAM = ok(darkWood({ along: 'x', seed: seed * 3 + 2 }), 0x4e3220);
    const ROPE = ok(ropeMat({ along: 'y', seed: seed + 5 }), 0xb2925e);
    for (const [px, pz, h] of [[-hw, zb, hb], [hw, zb, hb], [-hw, zf, hf], [hw, zf, hf]]) {
      // a square post, the corners taken off, a stone pad, a rope lashing under the beam
      K.box(px - 0.06, 0, pz - 0.06, px + 0.06, h, pz + 0.06, POST);
      k.blob(px, 0.03, pz, 0.1, 0.05, 0.1, (x, y, z) => (hash3(x, y, z) > 0.6 ? 0x9a8462 : 0x8a7454));
      for (let y = k.D(h - 0.2); y < k.D(h - 0.08); y++) for (let a = 0; a < 16; a++) k.set(k.D(px + Math.cos((a / 16) * Math.PI * 2) * 0.075), y, k.D(pz + Math.sin((a / 16) * Math.PI * 2) * 0.075), ROPE(0, y, a));
    }
    K.box(-hw - 0.1, hf - 0.02, zf - 0.05, hw + 0.1, hf + 0.08, zf + 0.05, BEAM);
    K.box(-hw - 0.1, hb - 0.02, zb - 0.05, hw + 0.1, hb + 0.08, zb + 0.05, BEAM);
    for (const sx of [-hw, hw]) K.rod([sx, hb + 0.04, zb], [sx, hf + 0.04, zf], 0.04, BEAM);
    // the awning: stripes run front to back, the cloth sags between its poles and overhangs the front
    const C = ok(clothDye(look.cloth, { seed, fade: 0.25, stripes: { axis: 'x', every: 6, width: 3, color: look.stripe } }), look.cloth);
    const z0 = zb - 0.05, z1 = zf + 0.24;
    for (let x = A.D(-hw - 0.12); x <= A.D(hw + 0.12); x++)
      for (let z = A.D(z0); z <= A.D(z1); z++) {
        const t = (z * A.vs - z0) / (z1 - z0);
        const u = (x * A.vs) / (hw + 0.12);
        const y = hb + 0.12 + (hf - hb) * ((z * A.vs - zb) / (zf - zb)) - Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.07 * (1 - u * u * 0.6) - (1 - Math.abs(Math.cos(u * Math.PI * 1.5))) * 0.03;
        A.set(x, A.D(y), z, C(x, A.D(y), z), VF.SOLID | VF.SOFTAO);
      }
    // the valance at the front edge: scallops with a gold hem, and a tassel at each point
    const yv = hf + 0.12 - 0.2 * (0.24 / (zf - zb));
    for (let x = A.D(-hw - 0.12); x <= A.D(hw + 0.12); x++) {
      const ph = ((x * A.vs + 50) % 0.375) / 0.375;
      const drop = 0.12 + Math.sin(ph * Math.PI) * 0.08;
      for (let y = A.D(yv - drop); y <= A.D(yv); y++) A.set(x, y, A.D(z1), y === A.D(yv - drop) ? 0xd9a53a : C(x, y, 7), VF.SOLID | VF.SOFTAO);
      if (Math.abs(ph - 0.5) < 0.09) {
        const tx = (x + 0.5) * A.vs, ty = (A.D(yv - drop) + 0.2) * A.vs, tz = (A.D(z1) + 0.5) * A.vs;
        k.rod([tx, ty, tz], [tx, ty - 0.07, tz], 0.01, () => 0xd9a53a, VF.SOLID | VF.SOFTAO);
        k.blob(tx, ty - 0.09, tz, 0.02, 0.03, 0.02, (_x, yy) => (yy < k.D(ty - 0.1) ? 0x9a2a22 : 0xb8322a), VF.SOLID | VF.SOFTAO, 0);
      }
    }
    return parts(k, K.skin('wood', WOOD), A.skin('cloth', CLOTH));
  });
}

/** a carved hanging signboard with its name in Alagard, on two chains (origin at the chains' top) */
export function signBoard(text: string, w = 1.0): THREE.BufferGeometry {
  return cached('sign|' + text + '|' + w, () => {
    const vs = 1 / 96;
    const m = new VoxelModel('bazaar_sign');
    const W = Math.round(w / vs), H = Math.round(0.27 / vs);
    const WD = ok(darkWood({ along: 'x', seed: text.length }), 0x4e3220);
    const drop = Math.round(0.16 / vs);
    for (let x = -W / 2; x < W / 2; x++)
      for (let y = 0; y < H; y++) {
        const ex = Math.min(x + W / 2, W / 2 - 1 - x), ey = Math.min(y, H - 1 - y);
        // the corners cut, a raised border
        if (ex + ey < 4) continue;
        const rim = ex < 4 || ey < 4;
        for (let z = -2; z <= (rim ? 1 : 0); z++) m.set(x, -drop - y, z, rim && z === 1 ? (hash3(x, y, 2) > 0.85 ? 0x7a5a36 : 0x5a3a22) : WD(x, y, z));
      }
    engrave(m, text, 0, -drop - H / 2 - 1, 1, W - 18, H - 12, 0xe8b850, VF.SOLID | VF.METAL);
    // brass rings and chains up to the beam
    for (const sx of [-W * 0.38, W * 0.38])
      for (let y = 0; y > -drop; y--) {
        const ring = Math.floor(-y / 3) % 2 === 0;
        m.set(Math.round(sx) + (ring ? 1 : 0), y, ring ? 0 : 1, 0x8a7a5a, VF.SOLID | VF.METAL);
        m.set(Math.round(sx) - (ring ? 1 : 0), y, ring ? 0 : -1, 0x8a7a5a, VF.SOLID | VF.METAL);
      }
    const g = buildVoxelGeometry(m, { voxelSize: vs, pivot: [0, 0, 0] });
    g.computeBoundingBox();
    return g;
  });
}

// ======================================================================= the stalls
export interface Slot {
  /** where a ware sits (stall frame, m) */
  at: THREE.Vector3;
  /** how big a ware is shown there (its longest side, m) */
  size: number;
  /** a long gun hangs here instead (gunsmith) */
  rack?: THREE.Vector3;
}

/** the gunsmith: a plank rack with peg pairs over a scarred oak bench */
export function gunsmith(): { geo: Parts; slots: Slot[] } {
  const xs = [-0.78, -0.26, 0.26, 0.78];
  const slots = xs.map((x) => ({ at: new THREE.Vector3(x, snap(0.95), -0.12), size: 0.32, rack: new THREE.Vector3(x, 1.62, -0.42) }));
  const geo = cachedParts('gunsmith', () => {
    const k = new Kit('bazaar_gunsmith', 1 / 32);
    const K = new Kit('bazaar_gunsmith_wood', BIG);
    const PL = ok(weathered({ along: 'y', seed: 51, checks: 0.5 }), 0x877866);
    const OAK = ok(oak({ along: 'x', seed: 52, knots: 0.5 }), 0x8a5c34);
    const OAKY = ok(oak({ along: 'y', seed: 53 }), 0x8a5c34);
    const IRN = ok(blackIron(54, 0.4), 0x3a3a3e);
    const BR = ok(brass({ seed: 55, patina: 0.3, polish: 0.4 }), 0xc4952e);
    // the rack: vertical planks, two iron straps, peg pairs
    K.box(-1.2, 0.95, -0.56, 1.2, 2.24, -0.5, PL);
    for (const y of [1.18, 2.02]) K.box(-1.2, y, -0.5, 1.2, y + 0.05, -0.44, IRN, VF.SOLID | VF.METAL);
    for (const x of xs)
      for (const y of [1.26, 1.9])
        for (const s of [-1, 1]) k.rod([x + s * 0.07, y, -0.49], [x + s * 0.075, y + 0.03, -0.36], 0.016, OAKY);
    // the bench: a thick scarred top, stout legs, a stretcher, a shelf under it with crates of cartridges
    K.box(-1.22, 0.86, -0.5, 1.22, 0.95, 0.14, OAK);
    for (const [lx, lz] of [[-1.12, -0.42], [1.12, -0.42], [-1.12, 0.06], [1.12, 0.06]]) K.box(lx - 0.045, 0, lz - 0.045, lx + 0.045, 0.86, lz + 0.045, OAKY);
    K.box(-1.12, 0.22, -0.44, 1.12, 0.26, 0.08, OAK);
    for (const [cx, w] of [[-0.8, 0.3], [-0.42, 0.24], [0.5, 0.34]] as const) {
      K.box(cx - w / 2, 0.26, -0.36, cx + w / 2, 0.26 + w * 0.6, -0.36 + w * 0.8, PL);
      for (let i = 0; i < 6; i++) k.lathe(cx - w / 2 + 0.03 + (i % 3) * 0.04, snap(0.26 + w * 0.6), -0.3 + Math.floor(i / 3) * 0.05, [0.01, 0.01, 0.009], () => 0xd9a53a, VF.SOLID | VF.METAL);
    }
    // the vice at the right end, an oil can, a rag, cartridge boxes and spent brass on the top
    k.box(0.98, 0.9375, -0.42, 1.18, 1.05, -0.28, IRN, VF.SOLID | VF.METAL);
    k.box(1.0, 1.05, -0.4, 1.06, 1.14, -0.3, IRN, VF.SOLID | VF.METAL);
    k.box(1.1, 1.05, -0.4, 1.16, 1.14, -0.3, IRN, VF.SOLID | VF.METAL);
    k.rod([1.08, 1.0, -0.26], [1.08, 1.0, -0.1], 0.01, BR, VF.SOLID | VF.METAL);
    k.lathe(-1.05, 0.9375, -0.36, [0.05, 0.055, 0.055, 0.055, 0.05, 0.03, 0.012, 0.01, 0.01], (_x, _y, _z, row) => (row > 5 ? 0x5a4a3a : row === 2 ? 0x8a2a20 : 0x3a4a3a), VF.SOLID | VF.METAL);
    k.rod([-1.05, 1.2, -0.36], [-0.9575, 1.26, -0.36], 0.008, () => 0x5a4a3a, VF.SOLID | VF.METAL);
    k.blob(0.62, 0.9575, -0.38, 0.12, 0.025, 0.07, (x, y, z) => (hash3(x, y, z) > 0.6 ? 0xb8a888 : 0x9a8a6a), VF.SOLID | VF.SOFTAO);
    for (let i = 0; i < 9; i++) {
      const cx = -0.9375 + hash3(i, 1, 6) * 1.9, cz = -0.4 + hash3(i, 2, 6) * 0.45;
      k.rod([cx, 0.9475, cz], [cx + 0.03 * Math.cos(i), 0.9475, cz + 0.03 * Math.sin(i)], 0.007, () => 0xd9a53a, VF.SOLID | VF.METAL);
    }
    return parts(k, K.skin('wood', WOOD));
  });
  return { geo, slots };
}

/** the apothecary: a tall cabinet of jars and bottles over a wall of little drawers, a narrow teal counter */
export function apothecary(): { geo: Parts; slots: Slot[] } {
  const slots = [-0.8, -0.48, -0.16, 0.16, 0.48, 0.8].map((x) => ({ at: new THREE.Vector3(x, snap(0.95), 0.02), size: 0.22 }));
  const geo = cachedParts('apothecary', () => {
    const k = new Kit('bazaar_apothecary', 1 / 40);
    const K = new Kit('bazaar_apothecary_wood', BIG);
    const WAL = ok(darkWood({ along: 'y', seed: 61 }), 0x4e3220);
    const WALX = ok(darkWood({ along: 'x', seed: 62 }), 0x4e3220);
    const PAPER = ok(agedPaper({ seed: 63 }), 0xe2cc98);
    const BR = ok(brass({ seed: 64, patina: 0.35, polish: 0.5 }), 0xc4952e);
    const TEAL = ok(paintedWood(0x4f8a86, { along: 'y', seed: 65, chip: 0.35, fade: 0.2 }), 0x4f8a86);
    const PINE = ok(pine({ along: 'x', seed: 66 }), 0xb88250);
    // the carcass
    for (const sx of [-1.06, 1.0]) K.box(sx, 0, -0.66, sx + 0.06, 2.26, -0.3, WAL);
    K.box(-1.06, 0, -0.72, 1.06, 2.26, -0.66, WAL);
    K.box(-1.12, 2.26, -0.72, 1.12, 2.34, -0.26, WALX);
    k.box(-1.08, 2.18, -0.3, 1.08, 2.26, -0.27, (x, y, z) => ((x & 3) === 0 ? 0xd9a53a : WALX(x, y, z))); // carved dentils
    // the little drawers: 3 rows of 8, each with a paper label and a brass knob
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 8; c++) {
        const x0 = -1.0 + c * 0.25, y0 = 0.08 + r * 0.27;
        k.box(x0 + 0.01, y0, -0.32, x0 + 0.24, y0 + 0.25, -0.3, (x, y, z) => {
          const fx = x - k.D(x0 + 0.01), fy = y - k.D(y0);
          if (fx === 0 || fy === 0) return 0x3a2416;
          return WALX(x, y, z);
        });
        k.box(x0 + 0.07, y0 + 0.15, -0.3, x0 + 0.18, y0 + 0.2, -0.29, PAPER, VF.SOLID | VF.SOFTAO);
        k.lathe(x0 + 0.125, y0 + 0.09, -0.29, [0.012, 0.012], BR, VF.SOLID | VF.METAL);
      }
    // the shelves and what is on them
    for (const [i, sy] of [0.88, 1.3, 1.72].entries()) {
      K.box(-1.0, sy - 0.03, -0.66, 1.0, sy + 0.03, -0.3, PINE);
      shelfGoods(k, -0.98, 0.98, snap(sy + 0.03), -0.48, 0.3, 71 + i, { books: i === 2, skulls: i === 1 });
    }
    shelfGoods(k, -0.98, 0.98, snap(2.34), -0.5, 0.3, 74, { books: false });
    // the counter in front: teal panels, a pine top worn at the lip
    K.box(-1.12, 0, -0.22, 1.12, 0.88, 0.22, (x, y, z) => {
      const fx = ((x - K.D(-1.12)) % 7 + 7) % 7, fy = y - K.D(0.1);
      return fx < 1 || fy < 1 || y >= K.D(0.82) ? 0x2e3a36 : TEAL(x, y, z);
    });
    K.box(-1.16, 0.88, -0.26, 1.16, 0.95, 0.27, PINE);
    // a mortar and pestle, a candle, a bundle of herbs
    k.lathe(-1.0, 0.9375, -0.12, [0.05, 0.06, 0.065, 0.065, 0.06], (x, y, z, row) => (row === 4 ? 0x6a6a60 : hash3(x, y, z) > 0.7 ? 0x9a9a8a : 0x8a8a7a));
    k.rod([-1.0, 1.0, -0.12], [-0.94, 1.12, -0.1], 0.012, () => 0xb0a890);
    k.lathe(1.0, 0.9375, -0.14, [0.035, 0.035], BR, VF.SOLID | VF.METAL);
    k.lathe(1.0, 0.9375 + 2 * k.vs, -0.14, [0.015, 0.015, 0.015, 0.015, 0.014], () => 0xeee4c8);
    k.set(k.D(1.0), k.D(0.9375) + 7, k.D(-0.14), 0xffc060, VF.SOLID | VF.EMISSIVE | VF.GLOW);
    // herbs drying on a twine across the top of the cabinet front
    k.rod([-1.05, 2.1, -0.24], [1.05, 2.1, -0.24], 0.005, () => 0xb2925e);
    for (let i = 0; i < 7; i++) {
      const x = -0.9 + i * 0.3, kind = i % 3;
      const leaf = kind === 0 ? [0x6f8a3e, 0x5a7434, 0x8aa04c] : kind === 1 ? [0x7a5a9a, 0x6a4a8a, 0x8a6a4a] : [0xb8322a, 0xd8442e, 0x9a2a20];
      for (let s = 0; s < 8; s++) {
        const a = s * 0.8, len = 0.14 + hash3(i, s, 3) * 0.08;
        k.rod([x, 2.09, -0.24], [x + Math.cos(a) * 0.04, 2.09 - len, -0.24 + Math.sin(a) * 0.04], 0.008, () => leaf[s % 3]);
      }
    }
    return parts(k, K.skin('wood', WOOD));
  });
  return { geo, slots };
}

/** Ozymandias's counter: walnut, a kilim down its front, the scale, the till, the coin tray; a tall shelf behind */
export function counter(): { geo: Parts; slots: Slot[]; tray: THREE.Vector3; stand: THREE.Vector3 } {
  const slots = [-0.62, -0.18, 0.26].map((x) => ({ at: new THREE.Vector3(x, snap(0.99), 0.12), size: 0.24 }));
  const geo = cachedParts('counter', () => {
    const k = new Kit('bazaar_counter', 1 / 40);
    const K = new Kit('bazaar_counter_wood', BIG), C = new Kit('bazaar_counter_kilim', BIG);
    const WAL = ok(darkWood({ along: 'x', seed: 81 }), 0x4e3220);
    const OAKY = ok(oak({ along: 'y', seed: 82 }), 0x8a5c34);
    const BR = ok(brass({ seed: 83, patina: 0.25, polish: 0.6 }), 0xc4952e);
    const PINE = ok(pine({ along: 'x', seed: 84 }), 0xb88250);
    // the body: panelled oak, a walnut kick and a thick overhanging top
    K.box(-1.2, 0, -0.3, 1.2, 0.1, 0.3, WAL);
    K.box(-1.2, 0.1, -0.3, 1.2, 0.92, 0.28, (x, y, z) => {
      const fx = ((x - K.D(-1.2)) % 10 + 10) % 10, fy = y - K.D(0.1);
      return fx < 1 || fy < 1 || fy > 11 ? WAL(x, y, z) : OAKY(x, y, z);
    }, VF.SOLID, (x, _y, z) => z < K.D(0.24) && z > K.D(-0.26) && x > K.D(-1.16) && x < K.D(1.16));
    K.box(-1.26, 0.92, -0.36, 1.26, 0.99, 0.36, WAL);
    // the kilim falling down the front in folds to a zig-zag hem with tassels (a woven rug: big blocks, the weave texture)
    for (let x = C.D(-1.0); x < C.D(1.0); x++) {
      const fold = Math.sin(x * 0.9) > 0.55 ? 1 : 0, zig = Math.abs(((x % 4) + 4) % 4 - 2);
      for (let y = C.D(0.22) + zig; y < C.D(0.92); y++) C.set(x, y, C.D(0.28) + fold, y >= C.D(0.92) - 1 ? KILIM[2] : kilim(x, y + 2, 5), VF.SOLID | VF.SOFTAO);
      if ((x & 1) === 1) {
        const tx = (x + 0.5) * C.vs, ty = (C.D(0.22) + zig) * C.vs, tz = (C.D(0.28) + 0.5) * C.vs;
        k.rod([tx, ty, tz], [tx, ty - 0.05, tz], 0.008, (_x, yy) => (yy < k.D(ty - 0.035) ? KILIM[3] : KILIM[4]), VF.SOLID | VF.SOFTAO);
      }
    }
    const T = snap(0.99);
    // the brass scale at the left end
    k.lathe(-1.02, T, -0.05, [0.06, 0.055, 0.03, 0.02], BR, VF.SOLID | VF.METAL);
    k.rod([-1.02, T + 0.08, -0.05], [-1.02, T + 0.36, -0.05], 0.012, BR, VF.SOLID | VF.METAL);
    k.rod([-1.18, T + 0.35, -0.05], [-0.86, T + 0.35, -0.05], 0.01, BR, VF.SOLID | VF.METAL);
    for (const x of [-1.17, -0.87]) {
      for (const dx of [-0.04, 0.04]) k.rod([x, T + 0.35, -0.05], [x + dx, T + 0.15, -0.05], 0.004, BR, VF.SOLID | VF.METAL);
      k.lathe(x, T + 0.13, -0.05, [0.03, 0.055, 0.06], BR, VF.SOLID | VF.METAL);
    }
    // the coin tray (the hunter's coins land in it)
    k.lathe(0.66, T, 0.08, [0.1, 0.12, 0.125], (x, y, z, row) => (row === 0 ? 0x8a6224 : BR(x, y, z)), VF.SOLID | VF.METAL);
    for (let x = k.D(0.56); x < k.D(0.77); x++) for (let z = k.D(-0.02); z < k.D(0.19); z++) if (Math.hypot(x + 0.5 - k.D(0.66), z + 0.5 - k.D(0.08)) < 4.2) k.m.del(x, k.D(T) + 2, z);
    // the till at the right end, keys toward the customer, a little sale flag
    k.box(0.86, T, -0.2, 1.16, T + 0.15, 0.02, BR, VF.SOLID | VF.METAL);
    k.box(0.9, T + 0.15, -0.18, 1.06, T + 0.25, -0.02, (x, y, z) => (y === k.D(T + 0.25) - 1 ? 0xf2d27a : BR(x, y, z)), VF.SOLID | VF.METAL);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) k.set(k.D(0.89) + c * 2, k.D(T + 0.04) + r * 2, k.D(0.02), r === 0 ? 0xe8e0d0 : 0xd8d0c0);
    k.box(0.98, T + 0.25, -0.12, 1.02, T + 0.31, -0.08, () => 0xb8322a);
    // the ledger open at the back, an inkwell and a quill, a candle alight
    k.box(-0.62, T, -0.32, -0.12, T + k.vs, -0.14, (x, _y, z) => (x === k.D(-0.37) ? 0x6a4a2a : hash3(x, z, 4) > 0.86 ? 0x5a4a3a : 0xe8dcbc), VF.SOLID | VF.SOFTAO);
    k.lathe(-0.04, T, -0.26, [0.025, 0.028, 0.02, 0.012], () => 0x1a1a22);
    k.rod([-0.04, T + 0.05, -0.26], [0.04, T + 0.2, -0.33], 0.008, (_x, y) => (y > k.D(T + 0.12) ? 0xf0ece0 : 0xd8cfb8));
    k.lathe(0.36, T, -0.24, [0.035, 0.035], BR, VF.SOLID | VF.METAL);
    k.lathe(0.36, T + 2 * k.vs, -0.24, [0.015, 0.015, 0.015, 0.015, 0.014, 0.014], () => 0xeee4c8);
    k.set(k.D(0.36), k.D(T) + 8, k.D(-0.24), 0xffc060, VF.SOLID | VF.EMISSIVE | VF.GLOW);
    // the shelf behind him
    for (const px of [-1.32, -0.44, 0.44, 1.32]) K.box(px - 0.035, 0, -1.08, px + 0.035, 2.4, -0.8, ok(darkWood({ along: 'y', seed: 85 + px }), 0x4e3220));
    for (const [i, sy] of [0.05, 0.55, 1.05, 1.55, 2.0].entries()) {
      K.box(-1.32, sy - 0.03, -1.08, 1.32, sy + 0.035, -0.8, PINE);
      shelfGoods(k, -1.3, 1.3, snap(sy + 0.035), -0.94, 0.26, 91 + i, { skulls: i === 2 });
    }
    K.box(-1.36, 2.4, -1.1, 1.36, 2.46, -0.78, WAL);
    return parts(k, K.skin('wood', WOOD), C.skin('cloth', CLOTH));
  });
  return { geo, slots, tray: new THREE.Vector3(0.66, snap(0.99) + 0.03, 0.08), stand: new THREE.Vector3(0.05, 0, -0.6) };
}

/** the fortune teller's things on the rite table: a crystal ball on a brass claw stand, three card easels */
export function fortuneDressing(): { geo: Parts; slots: Slot[]; ball: THREE.Vector3 } {
  const top = 0.77;
  const slots = [-0.36, 0, 0.36].map((x) => ({ at: new THREE.Vector3(x, top, 0.2), size: 0.3 }));
  const geo = cachedParts('fortune', () => {
    const k = new Kit('bazaar_fortune', 1 / 64);
    const BR = ok(brass({ seed: 101, patina: 0.3, polish: 0.7 }), 0xc4952e);
    const WD = ok(darkWood({ along: 'y', seed: 102 }), 0x4e3220);
    // the ball's stand: a turned foot and three claws
    k.lathe(0, top, -0.3, [0.07, 0.065, 0.05, 0.035, 0.03, 0.03, 0.035, 0.04], BR, VF.SOLID | VF.METAL);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      k.rod([Math.cos(a) * 0.035, top + 0.12, -0.3 + Math.sin(a) * 0.035], [Math.cos(a) * 0.085, top + 0.2, -0.3 + Math.sin(a) * 0.085], 0.009, BR, VF.SOLID | VF.METAL);
    }
    // the ball: misty glass round a slow violet swirl
    const R = 0.11, cy = top + 0.23;
    for (let x = -k.D(R); x <= k.D(R); x++)
      for (let y = -k.D(R); y <= k.D(R); y++)
        for (let z = -k.D(R); z <= k.D(R); z++) {
          const d = Math.hypot(x + 0.5, y + 0.5, z + 0.5) * k.vs;
          if (d > R) continue;
          const shell = d > R - k.vs * 1.6;
          const a = Math.atan2(z, x) + y * 0.12;
          const swirl = Math.sin(a * 2 + d * 40) > 0.6 && d < R * 0.75;
          if (!shell && !swirl) continue;
          const c = swirl ? (d < R * 0.4 ? 0xe8c8ff : 0x9a6ad8) : y > 2 && x < -1 ? 0xeef4ff : hash3(x, y, z) > 0.8 ? 0xb8c8e8 : 0xa8b8d8;
          k.set(x, k.D(cy) + y, k.D(-0.3) + z, c, swirl ? VF.SOLID | VF.EMISSIVE | VF.GLOW : VF.SOLID | VF.SOFTAO | VF.METAL);
        }
    // the easels: little walnut A-frames with a ledge
    for (const s of slots) {
      const x = s.at.x, z = s.at.z;
      k.rod([x - 0.07, top, z + 0.03], [x - 0.04, top + 0.26, z - 0.04], 0.008, WD);
      k.rod([x + 0.07, top, z + 0.03], [x + 0.04, top + 0.26, z - 0.04], 0.008, WD);
      k.rod([x, top, z - 0.1], [x, top + 0.22, z - 0.04], 0.008, WD);
      k.box(x - 0.09, top + 0.02, z + 0.01, x + 0.09, top + 0.035, z + 0.05, WD);
    }
    // a scatter of the deck, face down, and a little bowl of incense smoking
    for (let i = 0; i < 4; i++) {
      const x = -0.45 + i * 0.05, z = -0.12 + i * 0.012;
      k.box(x, top, z, x + 0.06, top + k.vs, z + 0.1, (xx, _y, zz) => ((xx + zz) % 3 === 0 ? 0xd6a64c : 0x5a1a1a));
    }
    k.lathe(0.42, top, -0.2, [0.04, 0.05, 0.052], (x, y, z) => (hash3(x, y, z) > 0.5 ? 0x6a3a6a : 0x5a2a5a));
    return parts(k);
  });
  return { geo, slots, ball: new THREE.Vector3(0, top + 0.23, -0.3) };
}

/** the curio shelf behind the pedestals: statuettes, vases, scarabs, an hourglass, a skull */
export function curioShelf(): { geo: Parts; slots: Slot[] } {
  const slots = [
    { at: new THREE.Vector3(-0.85, 0.89, 0.04), size: 0.3 },
    { at: new THREE.Vector3(0, 0.89, 0.04), size: 0.3 },
    { at: new THREE.Vector3(0.85, 0.89, 0.04), size: 0.3 },
    { at: new THREE.Vector3(-0.5, snap(1.1) + 0.03, -0.64), size: 0.24 },
    { at: new THREE.Vector3(0.5, snap(1.1) + 0.03, -0.64), size: 0.24 },
  ];
  const geo = cachedParts('curios', () => {
    const k = new Kit('bazaar_curios', 1 / 40);
    const K = new Kit('bazaar_curios_wood', BIG);
    const CED = ok(darkWood({ along: 'y', seed: 111 }), 0x4e3220);
    const CEDX = ok(darkWood({ along: 'x', seed: 112 }), 0x4e3220);
    const BR = ok(brass({ seed: 113, patina: 0.4 }), 0xc4952e);
    const STONE = (x: number, y: number, z: number) => (hash3(x, y, z) > 0.7 ? 0xcab088 : 0xd8c096);
    for (const px of [-1.15, 1.15]) K.box(px - 0.04, 0, -0.84, px + 0.04, 2.1, -0.5, CED);
    K.box(-1.19, 2.1, -0.86, 1.19, 2.18, -0.48, CEDX);
    for (const sy of [0.1, 0.6, 1.1, 1.6]) K.box(-1.15, snap(sy) - BIG, -0.84, 1.15, snap(sy), -0.5, CEDX);
    // the things: per board a little procession
    const stat = (x: number, y: number, z: number, kind: number) => {
      if (kind === 0) {
        // a seated cat (Bastet), black stone with a gold collar
        k.blob(x, y + 0.06, z, 0.045, 0.06, 0.05, (xx, yy, zz) => (yy === k.D(y + 0.09) ? 0xd6a64c : hash3(xx, yy, zz) > 0.8 ? 0x3a3a44 : 0x24242c));
        k.blob(x, y + 0.14, z + 0.01, 0.03, 0.03, 0.03, () => 0x2a2a32);
        for (const s of [-1, 1]) k.rod([x + s * 0.018, y + 0.16, z + 0.01], [x + s * 0.024, y + 0.19, z + 0.01], 0.008, () => 0x2a2a32);
      } else if (kind === 1) {
        // a striped vase
        k.lathe(x, y, z, [0.03, 0.045, 0.055, 0.06, 0.06, 0.055, 0.045, 0.03, 0.022, 0.025, 0.03], (_x, yy, _z, row) => (row % 3 === 1 ? 0x2f4a7a : row === 9 ? 0xd9a53a : 0xc8603a));
      } else if (kind === 2) {
        // a scarab of lapis on a brass stand
        k.lathe(x, y, z, [0.03, 0.02, 0.015], BR, VF.SOLID | VF.METAL);
        k.blob(x, y + 0.06, z, 0.045, 0.025, 0.055, (xx, yy, zz) => (zz === k.D(z) ? 0xd6a64c : hash3(xx, yy, zz) > 0.7 ? 0x4a6ed0 : 0x2a46a0), VF.SOLID | VF.METAL);
      } else if (kind === 3) {
        // an hourglass with red sand
        k.lathe(x, y, z, [0.04, 0.04], CEDX);
        k.lathe(x, y + 0.05, z, [0.032, 0.03, 0.022, 0.012, 0.008, 0.012, 0.022, 0.03, 0.032], (_x, _y, _z, row) => (row < 3 ? 0xc84a2a : 0xd8e4f0), VF.SOLID | VF.SOFTAO);
        k.lathe(x, y + 0.05 + 9 * k.vs, z, [0.04, 0.04], CEDX);
        for (const s of [-1, 1]) k.rod([x + s * 0.035, y + 0.05, z], [x + s * 0.035, y + 0.05 + 9 * k.vs, z], 0.005, CEDX);
      } else {
        // a little stone obelisk
        k.box(x - 0.025, y, z - 0.025, x + 0.025, y + 0.18, z + 0.025, STONE, VF.SOLID, (xx, yy, zz) => yy > k.D(y + 0.15) && (Math.abs(xx - k.D(x)) > 1 || Math.abs(zz - k.D(z)) > 1));
      }
    };
    let n = 0;
    for (const [bi, sy] of [0.1, 0.6, 1.1, 1.6].entries())
      for (let x = -1.0; x < 1.05; x += 0.22 + hash3(n, bi, 2) * 0.12) {
        n++;
        // leave the ware spots on the middle board clear
        if (bi === 2 && (Math.abs(x + 0.5) < 0.17 || Math.abs(x - 0.5) < 0.17)) continue;
        stat(x, snap(sy), -0.66, Math.floor(hash3(n, bi, 7) * 5));
      }
    // a small velvet cushion on each of the two ware spots on the shelf
    for (const x of [-0.5, 0.5]) k.blob(x, snap(1.1) + 0.01, -0.66, 0.09, 0.02, 0.08, (xx, yy, zz) => (hash3(xx, yy, zz) > 0.8 ? 0x8a2a3a : 0x6a1a2a), VF.SOLID | VF.SOFTAO, 0.05);
    return parts(k, K.skin('wood', WOOD));
  });
  return { geo, slots };
}

/** the black market's alcove: a velvet back drape and canopy, a draped table, a red lantern */
export function blackAlcove(): { geo: Parts; slots: Slot[]; lamp: THREE.Vector3 } {
  const TOP = snap(0.7) + BIG;
  const slots = [-0.42, 0, 0.42].map((x) => ({ at: new THREE.Vector3(x, TOP, 0.02), size: 0.28 }));
  const geo = cachedParts('black', () => {
    // the velvet in big cloth blocks (the weave texture on it), the brass and the lantern fine
    const k = new Kit('bazaar_black', 1 / 32);
    const C = new Kit('bazaar_black_velvet', BIG);
    const VEL = (x: number, y: number, _z: number) => {
      const f = Math.sin(x * 1.1) * 0.5 + 0.5;
      const damask = (x + 2 * y) % 5 === 0 && y % 3 === 0 ? 0xb8883a : 0;
      return damask || (f > 0.75 ? 0x5a1e48 : f > 0.35 ? 0x46163a : 0x34102c);
    };
    // the back drape in deep folds
    for (let x = C.D(-1.3); x <= C.D(1.3); x++) {
      const fold = Math.round(Math.sin(x * 1.1));
      for (let y = 0; y <= C.D(2.6); y++) C.set(x, y, C.D(-0.72) + fold, VEL(x, y, 0), VF.SOLID | VF.SOFTAO);
    }
    // the canopy valance with a gold fringe
    for (let x = C.D(-1.36); x <= C.D(1.36); x++)
      for (let z = C.D(-0.75); z <= C.D(0.7); z++) {
        const sag = Math.sin(((z - C.D(-0.75)) / (C.D(0.7) - C.D(-0.75))) * Math.PI) * 1.2;
        C.set(x, C.D(2.62) - Math.round(sag), z, VEL(x, 0, z), VF.SOLID | VF.SOFTAO);
      }
    for (let x = C.D(-1.36); x <= C.D(1.36); x++) {
      const drop = 2 + Math.round(Math.sin(x * 0.8));
      for (let d = 0; d < drop; d++) C.set(x, C.D(2.62) - d, C.D(0.7), d === drop - 1 ? 0xd6a64c : VEL(x, d, 3), VF.SOLID | VF.SOFTAO);
      const fx = (x + 0.5) * BIG, fy = (C.D(2.62) - drop + 0.5) * BIG, fz = (C.D(0.7) + 0.5) * BIG;
      for (const dx of [-0.02, 0.02]) k.rod([fx + dx, fy, fz], [fx + dx, fy - 0.05, fz], 0.006, () => 0xb8883a, VF.SOLID | VF.METAL);
    }
    // the curtain rod and its finials
    k.rod([-1.4, 2.5, 0.66], [1.4, 2.5, 0.66], 0.022, ok(brass({ seed: 121 }), 0xc4952e), VF.SOLID | VF.METAL);
    for (const s of [-1, 1]) k.blob(s * 1.44, 2.5, 0.66, 0.045, 0.045, 0.045, ok(brass({ seed: 122 }), 0xc4952e), VF.SOLID | VF.METAL, 0);
    // the draped table: velvet over a crate, a gold hem
    const ty = C.D(0.7);
    for (let x = C.D(-0.66); x <= C.D(0.66); x++)
      for (let z = C.D(-0.3); z <= C.D(0.3); z++) {
        const edge = x === C.D(-0.66) || x === C.D(0.66) || z === C.D(-0.3) || z === C.D(0.3);
        C.set(x, ty, z, VEL(x, 1, z), VF.SOLID | VF.SOFTAO);
        if (edge) {
          const hem = 1 + Math.round(Math.sin(x * 1.4 + z * 1.4) * 0.6 + 0.5);
          for (let y = ty - 1; y > hem; y--) C.set(x, y, z, VEL(x + z, y, 0), VF.SOLID | VF.SOFTAO);
          C.set(x, hem, z, 0xd6a64c, VF.SOLID | VF.SOFTAO);
        }
      }
    // the red glass lantern on a hook
    const lx = 0.95, ly = 1.85, lz = 0.2;
    const IRN = ok(blackIron(123, 0.3), 0x3a3a3e);
    k.rod([lx, 2.5, lz], [lx, ly + 0.2, lz], 0.006, IRN, VF.SOLID | VF.METAL);
    k.lathe(lx, ly - 0.12, lz, [0.05, 0.055, 0.04], IRN, VF.SOLID | VF.METAL);
    k.lathe(lx, ly - 0.12 + 3 * k.vs, lz, [0.046, 0.048, 0.048, 0.046, 0.042], (x, _y, z) => ((x + z) % 3 === 0 ? 0x3a3a3e : 0xff3a4a), VF.SOLID | VF.EMISSIVE | VF.GLOW);
    k.lathe(lx, ly - 0.12 + 8 * k.vs, lz, [0.05, 0.035, 0.02], IRN, VF.SOLID | VF.METAL);
    return parts(k, C.skin('cloth', CLOTH));
  });
  return { geo, slots, lamp: new THREE.Vector3(0.95, 1.8, 0.2) };
}

/** one curtain panel (the left; mirror it for the right), hanging from the rod at y 2.5: big velvet blocks with the weave texture, a gold heading */
export function curtain(): Parts {
  return cachedParts('curtain', () => {
    const k = new Kit('bazaar_curtain', BIG);
    const W = k.D(1.3), H = k.D(2.48);
    for (let x = 0; x <= W; x++)
      for (let y = 0; y <= H; y++) {
        const fold = Math.round(Math.sin(x * 1.2 + y * 0.02));
        const f = Math.sin(x * 1.2) * 0.5 + 0.5;
        const c = (x + 2 * y) % 7 === 0 && y % 4 === 0 ? 0xb8883a : f > 0.75 ? 0x6a2252 : f > 0.35 ? 0x521a42 : 0x3a1232;
        k.set(x - W, y - H, fold, y === H ? 0xd6a64c : c, VF.SOLID | VF.SOFTAO);
      }
    return parts(null, k.skin('cloth', CLOTH));
  });
}

/** a canvas tarp roped down over a stall that is still shut (w x h x d, origin on the floor at its centre) */
export function tarp(w: number, h: number, d: number): Parts {
  return cachedParts(`tarp|${w}|${h}|${d}`, () => {
    const k = new Kit('bazaar_tarp', BIG);
    const f = new Kit('bazaar_tarp_rope', 1 / 32);
    const C = ok(canvas({ seed: 131, stains: 0.6, fade: 0.2 }), 0xcdb88e);
    const ROPE = ok(ropeMat({ along: 'x', seed: 132 }), 0xb2925e);
    const hx = w / 2 + 0.06, hz = d / 2 + 0.06;
    // the top, sagging between the posts
    for (let x = k.D(-hx); x <= k.D(hx); x++)
      for (let z = k.D(-hz); z <= k.D(hz); z++) {
        const u = (x * k.vs) / hx, v = (z * k.vs) / hz;
        const y = h + 0.04 - (1 - u * u) * (1 - v * v) * 0.1;
        k.set(x, k.D(y), z, C(x, 0, z), VF.SOLID | VF.SOFTAO);
      }
    // the sides fall in folds to a flared, uneven hem
    const side = (len: number, at: (s: number, out: number) => [number, number], seed: number) => {
      for (let s = -k.D(len); s <= k.D(len); s++) {
        const hem = 0.12 + noise.n2(s * 0.08, seed) * 0.08;
        for (let y = k.D(hem); y <= k.D(h); y++) {
          const t = 1 - (y * k.vs) / h;
          const out = (Math.sin(s * 0.35 + seed) * 0.03 + 0.02) * t + t * t * 0.08;
          const [x, z] = at(s * k.vs, out);
          k.set(k.D(x), y, k.D(z), y === k.D(hem) ? mixc(C(s, y, 0), 0x6a5030, 0.3) : C(s, y, seed), VF.SOLID | VF.SOFTAO);
        }
      }
    };
    side(hx, (s, o) => [s, hz + o], 1);
    side(hx, (s, o) => [s, -hz - o], 2);
    side(hz, (s, o) => [hx + o, s], 3);
    side(hz, (s, o) => [-hx - o, s], 4);
    // two ropes over the top and down the front and back, knotted at pegs
    for (const x of [-w * 0.28, w * 0.28]) {
      f.rod([x, h + 0.1, -hz - 0.04], [x, h + 0.1, hz + 0.04], 0.016, ROPE);
      for (const s of [-1, 1]) {
        f.rod([x, h + 0.08, s * (hz + 0.06)], [x + 0.05, 0.05, s * (hz + 0.2)], 0.014, ROPE);
        f.blob(x + 0.05, 0.04, s * (hz + 0.2), 0.03, 0.04, 0.03, () => 0x6a4a2e);
      }
    }
    return parts(f, k.skin('cloth', { blur: 1, tones: 4 }));
  });
}

/** a few sacks slumped together (grain, beans, salt) */
export function sacks(seed: number): THREE.BufferGeometry {
  return cached('sacks' + seed, () => {
    const k = new Kit('bazaar_sacks', 1 / 32);
    const tones = [0xc8b088, 0xb8a078, 0xd4bc94];
    for (let i = 0; i < 3; i++) {
      const cx = (i - 1) * 0.3 + (hash3(i, seed, 1) - 0.5) * 0.1, cz = (hash3(i, seed, 2) - 0.5) * 0.2, h = 0.34 + hash3(i, seed, 3) * 0.16;
      const cl = ok(canvas({ seed: seed + i, tone: tones[i] }), tones[i]);
      k.blob(cx, h * 0.46, cz, 0.16, h * 0.48, 0.14, cl, VF.SOLID | VF.SOFTAO);
      k.blob(cx, h * 0.96, cz, 0.05, 0.06, 0.05, cl, VF.SOLID | VF.SOFTAO);
      k.rod([cx - 0.05, h * 0.88, cz], [cx + 0.05, h * 0.88, cz], 0.012, () => 0x8a6a3a);
      // the open one shows what is in it
      if (i === 1) k.blob(cx, h * 0.94, cz, 0.1, 0.03, 0.09, (x, y, z) => (hash3(x, y, z) > 0.5 ? 0xd8442e : 0xb8322a));
    }
    return k.geo();
  });
}

/** a bought ware's parcel: brown paper, twine tied in a cross, a wax seal (about 0.2 m) */
export function parcel(): THREE.BufferGeometry {
  return cached('parcel', () => {
    const k = new Kit('bazaar_parcel', 1 / 80);
    const P = ok(agedPaper({ seed: 141, tone: 0xb89868 }), 0xb89868);
    k.box(-0.1, 0, -0.08, 0.1, 0.12, 0.08, (x, y, z) => (hash3(x, y, z) > 0.92 ? 0x9a7a4a : P(x, y, z)), VF.SOLID | VF.SOFTAO, (x, y, z) => (Math.abs(x) >= k.D(0.1) - 1 && (y === 0 || y === k.D(0.12) - 1) && hash3(x, y, z) > 0.5));
    for (let x = k.D(-0.1); x <= k.D(0.1); x++) for (let y = 0; y <= k.D(0.12); y++) for (const z of [k.D(-0.08) - 1, k.D(0.08)]) if (x === 0) k.set(x, y, z, 0xe8d8b0);
    for (let z = k.D(-0.08); z <= k.D(0.08); z++) k.set(0, k.D(0.12), z, 0xe8d8b0);
    for (let x = k.D(-0.1); x <= k.D(0.1); x++) k.set(x, k.D(0.12), 0, 0xe8d8b0);
    k.blob(0, 0.125, 0, 0.022, 0.008, 0.022, () => 0xa82a20, VF.SOLID, 0);
    for (const s of [-1, 1]) k.rod([0, 0.13, 0], [s * 0.04, 0.15, s * 0.02], 0.004, () => 0xe8d8b0);
    return k.geo([0, k.D(0.06), 0]);
  });
}

// ======================================================================= the arcana cards
const ARCANA_SYM: Record<string, () => { model: VoxelModel; voxelSize: number } | null> = {
  sun: () => sunFace(),
  star: () => coronaHalo(3),
  wheel: () => lemniscate('gold'),
  magician: () => lemniscate('venom'),
  tower: () => lightningBolt(2, 1.6),
  hermit: () => (modelEntry('lantern')?.() as never) ?? null,
  lovers: () => tauTree(5, 10),
  chariot: () => flames(4, 0.8),
  strength: () => (modelEntry('skull_cow')?.() as never) ?? null,
  moon: () => (modelEntry('rite_gem')?.() as never) ?? null,
  // the rest of the omens' trumps (the HUD's omen badge photographs them too)
  devil: () => staticOf('statue_set'),
  justice: () => staticOf('rite_feather'),
  hanged: () => staticOf('rope_coil'),
  priestess: () => staticOf('rite_lotus'),
  judgement: () => staticOf('statue_anubis'),
};
/** a registry model when it is a single static piece (a rig has no one model to stand in the window) */
function staticOf(key: string): { model: VoxelModel; voxelSize: number } | null {
  const e = modelEntry(key)?.();
  return e && 'model' in e ? e : null;
}
/** the sculpted emblem of a trump (its card's central motif), centred; null for an unknown key */
function arcanaSymGeo(key: string): THREE.BufferGeometry | null {
  const make = ARCANA_SYM[key];
  if (!make) return null;
  return cached('arcana_sym|' + key, () => {
    const s = make();
    if (!s) return new THREE.BufferGeometry();
    const geo = buildVoxelGeometry(s.model, { voxelSize: s.voxelSize, pivot: 'center' });
    geo.computeBoundingBox();
    return geo;
  });
}
/** an arcana card standing up (0.44 m tall): the UI kit's carved tarot frame (KitCard: the HUD pile's own card,
 *  its back the winged gilt scarab on night lapis) with the trump's sculpted emblem on a lapis field in its window;
 *  the old voxel frame only until the kit is in */
export function arcanaCard(key: string, m: THREE.Material): THREE.Group {
  const kit = UiKit.peek();
  if (kit && !kit.fallback && kit.has('tarot_frame')) {
    const P = kitCard(kit);
    const g = new THREE.Group();
    const inner = new THREE.Group();
    inner.scale.setScalar(0.44 / P.H);
    g.add(inner);
    const card = new THREE.Mesh(P.geo, P.mat);
    card.castShadow = true;
    inner.add(card);
    inner.add(new THREE.Mesh(P.backGeo, P.backMat));
    if (key === 'back') {
      inner.rotation.y = Math.PI;
      return g;
    }
    // the face's field: the back's lapis sheet turned to the front, under the emblem
    const face = cached('arcana_face', () => P.backGeo.clone().rotateY(Math.PI));
    inner.add(new THREE.Mesh(face, P.backMat));
    const sym = arcanaSymGeo(key);
    if (!sym?.boundingBox) return g;
    const [x0, y0, x1, y1] = P.win;
    const sz = sym.boundingBox.getSize(new THREE.Vector3());
    const k = Math.min((0.74 * (x1 - x0)) / Math.max(1e-3, sz.x), (0.7 * (y1 - y0)) / Math.max(1e-3, sz.y));
    const sm = new THREE.Mesh(sym, m);
    sm.castShadow = true;
    sm.scale.setScalar(k);
    sm.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.006, P.artZ + (sz.z * k) / 2);
    inner.add(sm);
    return g;
  }
  const g = new THREE.Group();
  const frame = cached('tarot_frame', () => {
    const f = tarotFrame();
    const geo = buildVoxelGeometry(f.model, { voxelSize: 0.0034, pivot: f.pivot });
    geo.computeBoundingBox();
    return geo;
  });
  const card = new THREE.Mesh(frame, m);
  card.castShadow = true;
  g.add(card);
  if (key === 'back') {
    card.rotation.y = Math.PI;
    return g;
  }
  const sym = arcanaSymGeo(key);
  if (!sym?.boundingBox) return g;
  const sz = sym.boundingBox.getSize(new THREE.Vector3());
  const k = Math.min(0.19 / Math.max(1e-3, sz.x), 0.26 / Math.max(1e-3, sz.y));
  const sm = new THREE.Mesh(sym, m);
  sm.scale.setScalar(k);
  sm.position.set(0, 0.012, 0.004 + (sz.z * k) / 2);
  g.add(sm);
  return g;
}
/** the ItemArt pose for 'arcana:<key>' (the bazaar's fortune stall, the HUD's omen badge) */
export const arcanaArt = (id: string, m: THREE.Material) => ({ obj: arcanaCard(id, m), yaw: 0.32, tilt: 0.05, pitch: 0.12, plate: true, fill: 0.92 });
/** the ItemArt pose for 'arcanaSym:<key>': the trump's emblem alone, big in its frame (the omen badge's motif when
 *  its card's photo is not at hand) */
export const arcanaSymArt = (id: string, m: THREE.Material) => {
  const geo = arcanaSymGeo(id);
  if (!geo?.boundingBox) return null;
  return { obj: new THREE.Mesh(geo, m), yaw: 0.35, pitch: 0.14, fill: 0.86, noPool: true };
};
/** the arcana card's look as a thing on the shelf (the ItemArt kind 'arcana' photographs it too) */
export const ARCANA_KEYS_VIS = Object.keys(ARCANA_SYM);
