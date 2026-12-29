// THE SOUL BOOKS' FURNITURE (scenes/thoth/SoulBook): the sculpted lectern in Thoth's nave, its brass
// lotus lamp, the soul book's tooled leather boards with brass corners and a brass Ma'at medallion,
// silk ribbon markers (one per chapter) and the little brass charms that weight their tails.
//
//  - the lectern (base 1/48, reading board 1/64): an ebony plinth on four bronze lion paws, a cedar
//    papyrus-bundle stem bound in gold and lapis, an open papyrus umbel for a capital, and a slanted
//    cedar reading board with a gilt fillet, a book rail with lotus finials and a winged sun disk on
//    its face, a carved apron under it. A bronze swan-neck arm holds the lamp over the left page.
//  - the boards (1/160): oxblood leather with grain and blind tooling, a gilt fillet frame, corner
//    fleurons, brass corner caps that wrap the board, and on the front a raised brass feather of Ma'at
//    in a lapis oval (the book of a soul). The back board is plainer.
//  - ribbons (1/320): woven silk, a sheen down the middle, cut swallowtail at the end.
//  - charms (1/256): the hall's glyphs (sun, scarab, djed, eye, ibis, feather) cast in brass with a
//    bevel and a hanging loop.
// Units: voxels; every Built has its pivot set so (0,0,0) is the piece's own origin (see each).
import { VoxelModel, VF } from '../../../engine/voxel/VoxelModel';
import { hash3, noise } from '../../../engine/math/rand';
import { TOON } from '../../models/style';
import { mixRGB } from '../../models/props/helpers';
import { GLYPH_BITMAPS, type Built, type V3 } from './HallModels';

const GOLD = TOON.gold;
const CEDAR = [0x3a2014, 0x4e2c1a, 0x643a22, 0x7a4a2c, 0x92603a];
const EBONY = [0x1a120e, 0x261a14, 0x34241a];
const BRONZE = [0x4a2e14, 0x6a4420, 0x8e602c, 0xb8823e, 0xdcaa5a];
const LAPIS = [0x16246a, 0x1e3282, 0x26409a, 0x3a5cc0];
const PGREEN = [0x22503a, 0x2e6a48, 0x44885c];
const TURQ = 0x3aa69a;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const pick = <T>(a: readonly T[], t: number) => a[Math.max(0, Math.min(a.length - 1, Math.floor(clamp01(t) * a.length)))];

/** the lectern's plan (metres): where the reading board sits and leans, where the lamp burns */
export const LECTERN = {
  /** reading board: centre height, lean back (rad), half extents (m) */
  BOARD_Y: 1.0,
  TILT: 0.34,
  BOARD_HW: 27 / 64,
  BOARD_HD: 18 / 64,
  /** the board's top surface over its pivot (m) */
  BOARD_TOP: 2 / 64,
  /** the book rail's inner face (board-local z, m) */
  RAIL_Z: 16.5 / 64,
  /** the lamp's flame (lectern-local m) */
  FLAME: [(-27 + 9.5 * 0.5) / 48, 58 / 48 + 16 / 96, 1.5 / 48] as V3,
};

// ======================================================================= the lectern base (1/48)
export function lecternBase(): Built {
  const m = new VoxelModel('soul_lectern_base');
  // ---- the plinth: two ebony steps with gilt fillets, rounded corners
  const step = (hx: number, hz: number, y0: number, y1: number, r: number) => {
    for (let x = -hx; x <= hx; x++)
      for (let z = -hz; z <= hz; z++) {
        const cx = Math.max(0, Math.abs(x) - (hx - r)), cz = Math.max(0, Math.abs(z) - (hz - r));
        if (Math.hypot(cx, cz) > r + 0.3) continue;
        for (let y = y0; y <= y1; y++) {
          const edge = Math.hypot(cx, cz) > r - 0.8 || Math.abs(x) === hx || Math.abs(z) === hz;
          let c = pick(EBONY, 0.5 + noise.n3(x * 0.3, y * 0.6, z * 0.3) * 0.5);
          let f = 0;
          if (y === y1 && edge) (c = GOLD.shade), (f = VF.METAL);
          else if (edge && hash3(x, y, z) < 0.08) c = EBONY[0];
          m.set(x, y, z, c, f);
        }
      }
  };
  step(14, 11, 0, 1, 3);
  step(12, 9, 2, 3, 2.5);
  // ---- four bronze lion paws, turned out at the corners: a pad, four toes, gilt claws, fur at the ankle
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const cx = sx * 13, cz = sz * 10;
      const ax = sx * 0.62, az = sz * 0.78;
      // pad
      for (let x = -3; x <= 3; x++)
        for (let z = -3; z <= 4; z++)
          for (let y = 0; y <= 2; y++) {
            const d = (x * x) / 9 + ((z - 0.5) * (z - 0.5)) / 13 + ((y - 0.6) * (y - 0.6)) / 4.4;
            if (d > 1) continue;
            const wx = Math.round(cx + x * 0.8 + ax * z * 0.6), wz = Math.round(cz + z * az * 0.9);
            m.set(wx, y, wz, pick(BRONZE, 0.35 + y * 0.18 + hash3(x, y, z) * 0.12), VF.METAL);
          }
      // toes and claws
      for (let k = -1.5; k <= 1.5; k += 1) {
        const tx = cx + ax * 4 + k * 1.3 * (sz > 0 ? 1 : -1) * 0.8, tz = cz + az * 4.2 + Math.abs(k) * -0.4 * sz;
        for (let y = 0; y <= 1; y++) m.set(Math.round(tx), y, Math.round(tz), BRONZE[3 - y], VF.METAL);
        m.set(Math.round(tx + ax * 0.9), 0, Math.round(tz + az * 0.9), GOLD.hi, VF.METAL);
      }
      // the ankle ruff under the plinth corner
      for (let a = 0; a < Math.PI * 2; a += 0.5) m.set(Math.round(cx + Math.cos(a) * 2.2), 3, Math.round(cz + Math.sin(a) * 2.2), BRONZE[(Math.round(a * 3) % 2) + 2], VF.METAL);
    }
  // ---- the stem: a papyrus bundle of eight cedar stalks, swelling at the foot, bound with gold and lapis
  const Y0 = 4, Y1 = 37;
  for (let y = Y0; y <= Y1; y++) {
    const t = (y - Y0) / (Y1 - Y0);
    const r = 3.9 - t * 0.7 + 1.5 * Math.exp(-t * 9);
    const band = y === Y0 + 1 || y === Y0 + 2 || y === 21 || y === 22 || y === Y1 - 2 || y === Y1 - 1;
    const lapis = y === Y0 + 3 || y === 20 || y === 23 || y === Y1 - 3;
    const R = Math.ceil(r + 1);
    for (let x = -R; x <= R; x++)
      for (let z = -R; z <= R; z++) {
        const a = Math.atan2(z, x);
        const rr = r + 0.55 * Math.cos(a * 8) + (band ? 0.6 : 0);
        const d = Math.hypot(x, z);
        if (d > rr + 0.35) continue;
        let c = pick(CEDAR, 0.45 + 0.3 * Math.cos(a * 8) + noise.n3(x * 0.4, y * 0.15, z * 0.4) * 0.25);
        let f = 0;
        if (Math.cos(a * 8) < -0.7) c = CEDAR[1];
        if (band) (c = (Math.round(a * 4 + y) & 1) ? GOLD.base : GOLD.shade), (f = VF.METAL);
        else if (lapis) c = LAPIS[1 + (Math.round(a * 8) & 1)];
        m.set(x, y, z, c, f);
      }
  }
  // ---- the capital: an open papyrus umbel, twelve green petals with gilt tips and lapis between
  const C0 = 38, C1 = 45;
  for (let y = C0; y <= C1; y++) {
    const t = (y - C0) / (C1 - C0);
    const r = 3.4 + Math.pow(t, 1.25) * 6.4;
    const R = Math.ceil(r + 1.5);
    for (let x = -R; x <= R; x++)
      for (let z = -R; z <= R; z++) {
        const a = Math.atan2(z, x);
        const pet = Math.cos(a * 12);
        const rr = r + pet * (0.5 + t * 0.9);
        const d = Math.hypot(x, z);
        if (d > rr + 0.35) continue;
        // the umbel is a cup: hollow above its throat, a cedar disc on top carries the board
        if (t > 0.35 && d < rr - 1.6 && y < C1) continue;
        let c = pick(PGREEN, 0.4 + t * 0.5 + pet * 0.15);
        let f = 0;
        if (pet < -0.55) c = LAPIS[2];
        if (t > 0.82 && pet > 0.2) (c = GOLD.hi), (f = VF.METAL);
        if (y === C1 && d < rr - 1.2) (c = pick(CEDAR, 0.5 + hash3(x, y, z) * 0.3)), (f = 0);
        m.set(x, y, z, c, f);
      }
  }
  // ---- the cradle under the board: a carved block with a gilt bead
  for (let x = -6; x <= 6; x++)
    for (let z = -4; z <= 4; z++)
      for (let y = 46; y <= 47; y++) m.set(x, y, z, y === 46 && (Math.abs(x) === 6 || Math.abs(z) === 4) ? GOLD.shade : CEDAR[2 + (hash3(x, y, z) < 0.3 ? 1 : 0)], y === 46 && (Math.abs(x) === 6 || Math.abs(z) === 4) ? VF.METAL : 0);
  // ---- the lamp arm: a bronze swan neck from the stem, out under the board's left edge and up over the page
  const arm = swanNeck();
  for (let i = 0; i < arm.length - 1; i++) {
    const [a, b] = [arm[i], arm[i + 1]];
    const r = 1.25 - (i / arm.length) * 0.45;
    for (let k = 0; k <= 4; k++) {
      const p = [a[0] + (b[0] - a[0]) * (k / 4), a[1] + (b[1] - a[1]) * (k / 4), a[2] + (b[2] - a[2]) * (k / 4)];
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++)
          for (let dz = -2; dz <= 2; dz++) {
            if (Math.hypot(dx, dy, dz) > r + 0.3) continue;
            m.set(Math.round(p[0] + dx), Math.round(p[1] + dy), Math.round(p[2] + dz), BRONZE[2 + ((i >> 2) & 1)], VF.METAL);
          }
    }
    // gilt collars along the neck
    if (i % 8 === 4) for (let q = 0; q < Math.PI * 2; q += 0.5) m.set(Math.round(a[0] + Math.cos(q) * 1.7), Math.round(a[1] + Math.sin(q) * 1.7), Math.round(a[2]), GOLD.hi, VF.METAL);
  }
  // a cup where the lamp stands
  const end = arm[arm.length - 1];
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.hypot(x, z) < 3.2) m.set(Math.round(end[0] + x), Math.round(end[1]), Math.round(end[2] + z), Math.hypot(x, z) > 2.3 ? GOLD.base : BRONZE[3], VF.METAL);
  // the collar round the stem where the arm grows out
  for (let a = 0; a < Math.PI * 2; a += 0.2) for (let y = 33; y <= 35; y++) m.set(Math.round(Math.cos(a) * 4.3), y, Math.round(Math.sin(a) * 4.3), y === 34 ? GOLD.hi : BRONZE[3], VF.METAL);
  return { model: m, voxelSize: 1 / 48, pivot: [0.5, 0, 0.5] };
}

/** the lamp arm's spine (voxels, 1/48): Catmull-Rom through a swan neck */
function swanNeck(): [number, number, number][] {
  const P: [number, number, number][] = [[-3, 34, 0], [-12, 36, 1], [-22, 38, 1.5], [-27.5, 43, 1.5], [-29, 51, 1], [-27.5, 57, 1]];
  const out: [number, number, number][] = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 6; k++) {
      const t = k / 6, t2 = t * t, t3 = t2 * t;
      const c = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([c(0), c(1), c(2)]);
    }
  }
  out.push(P[P.length - 1]);
  return out;
}

/** where the lamp stands on its arm (lectern-local metres) */
export const ARM_END: V3 = [(-27.5 + 0.5) / 48, 58 / 48, (1 + 0.5) / 48];

// ======================================================================= the reading board (1/64)
/** built flat (x across, z toward the reader), the scene leans it back by LECTERN.TILT about x */
export function lecternBoard(): Built {
  const m = new VoxelModel('soul_lectern_board');
  const HX = 27, HZ = 18;
  for (let x = -HX; x <= HX; x++)
    for (let z = -HZ; z <= HZ; z++) {
      const ring = Math.min(HX - Math.abs(x), HZ - Math.abs(z));
      for (let y = 0; y <= 1; y++) {
        // a bevel: the top edge rounds over
        if (y === 1 && ring === 0) continue;
        const grain = noise.n3(x * 0.08, y, z * 0.9) * 0.6 + Math.sin(x * 0.35 + noise.n2(x * 0.05, z * 0.2) * 4) * 0.25;
        let c = pick(CEDAR, 0.55 + grain * 0.35);
        let f = 0;
        if (y === 1 && ring === 2) (c = GOLD.base), (f = VF.METAL);
        else if (y === 1 && ring === 5) c = LAPIS[1];
        else if (y === 1 && ring === 3 && (x + z) % 4 === 0) (c = GOLD.shade), (f = VF.METAL);
        m.set(x, y, z, c, f);
      }
    }
  // side rails
  for (const sx of [-1, 1]) for (let z = -HZ + 1; z <= HZ - 1; z++) m.set(sx * HX, 2, z, CEDAR[3], 0);
  // the book rail along the reader's edge, its face carved with the winged sun disk
  for (let x = -HX + 1; x <= HX - 1; x++)
    for (let y = 2; y <= 5; y++)
      for (let z = HZ - 1; z <= HZ; z++) {
        let c = pick(CEDAR, 0.45 + noise.n3(x * 0.2, y * 0.5, z) * 0.3);
        let f = 0;
        if (y === 5) (c = GOLD.shade), (f = VF.METAL);
        m.set(x, y, z, c, f);
      }
  // winged sun disk on the rail's face (z = HZ + 1, standing proud)
  for (let x = -12; x <= 12; x++)
    for (let y = 2; y <= 5; y++) {
      const ax = Math.abs(x);
      const disk = Math.hypot(x, (y - 3.5) * 1.1) < 2.2;
      // the wings: three feather tiers sweeping out and down from the disk
      const tier = y - 2;
      const span = 12 - (3 - tier) * 2.4;
      const wing = ax > 2 && ax <= span && tier >= 0 && !(ax > span - 1 && tier < 2 && (ax & 1));
      if (!disk && !wing) continue;
      let c: number, f: number = VF.METAL;
      if (disk) (c = ax < 1 && y === 4 ? GOLD.hi : 0xd8432a), (f = ax < 1 && y === 4 ? VF.METAL : 0);
      else c = tier === 3 ? GOLD.hi : tier === 2 ? LAPIS[3] : tier === 1 ? TURQ : GOLD.base;
      if (!disk && tier < 3 && (ax + tier) % 3 === 0) c = mixRGB(c, 0x000000, 0.25);
      m.set(x, y, HZ + 1, c, f || 0);
    }
  // uraei flanking the disk
  for (const sx of [-1, 1]) for (let y = 3; y <= 5; y++) m.set(sx * 3, y, HZ + 1, y === 5 ? GOLD.hi : GOLD.base, VF.METAL);
  // lotus finials at the rail's ends
  for (const sx of [-1, 1]) {
    const cx = sx * (HX - 1);
    for (let y = 2; y <= 9; y++) {
      const t = (y - 2) / 7;
      const r = t < 0.3 ? 1.2 : 1.2 + Math.sin(((t - 0.3) / 0.7) * Math.PI) * 1.4;
      for (let x = -2; x <= 2; x++)
        for (let z = -2; z <= 2; z++) {
          if (Math.hypot(x, z) > r + 0.2) continue;
          const c = t > 0.85 ? GOLD.hi : t < 0.3 ? CEDAR[3] : (Math.round(Math.atan2(z, x) * 2) & 1) ? PGREEN[2] : PGREEN[1];
          m.set(cx + x, y, Math.min(HZ, HZ - 1 + z), c, t > 0.85 ? VF.METAL : 0);
        }
    }
  }
  // the carved apron under the reader's edge: gilt dentils, a lapis band
  for (let x = -HX + 2; x <= HX - 2; x++)
    for (let y = -4; y <= -1; y++) {
      const dentil = y === -4 && (x & 1) === 0;
      if (y === -4 && !dentil) continue;
      const c = y === -2 ? LAPIS[1 + (x & 1)] : dentil ? GOLD.base : pick(CEDAR, 0.45 + hash3(x, y, 3) * 0.25);
      m.set(x, y, HZ - 1, c, y === -4 || (y === -1 && x % 5 === 0) ? VF.METAL : 0);
    }
  return { model: m, voxelSize: 1 / 64, pivot: [0.5, 0, 0.5] };
}

// ======================================================================= the lamp (1/96)
/** a bronze lotus lamp: a ribbed oil bowl on a short stem, a wick spout, a teardrop flame. Pivot: its foot. */
export function lotusLamp(): Built & { flame: V3 } {
  const m = new VoxelModel('soul_lamp');
  // foot ring and stem
  for (let y = 0; y <= 5; y++) {
    const r = y < 2 ? 4 - y * 0.6 : 1.6;
    for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) if (Math.hypot(x, z) <= r + 0.3) m.set(x, y, z, y === 1 ? GOLD.shade : BRONZE[2 + (y & 1)], VF.METAL);
  }
  // the bowl: an open lotus, petals ribbed
  for (let y = 6; y <= 12; y++) {
    const t = (y - 6) / 6;
    const r = 2 + Math.sin(t * Math.PI * 0.62) * 5.2;
    for (let x = -8; x <= 8; x++)
      for (let z = -8; z <= 8; z++) {
        const a = Math.atan2(z, x);
        const rr = r + Math.cos(a * 8) * 0.6 * t;
        const d = Math.hypot(x, z);
        if (d > rr + 0.3) continue;
        if (y > 8 && d < rr - 1.2) {
          if (y === 9) m.set(x, y, z, 0x3a2410, 0); // the oil
          continue;
        }
        m.set(x, y, z, y === 12 ? GOLD.hi : Math.cos(a * 8) > 0.3 ? BRONZE[4] : BRONZE[3], VF.METAL);
      }
  }
  // the wick spout toward the book, and the flame
  for (let k = 0; k <= 4; k++) m.set(4 + k, 11 + (k > 2 ? 1 : 0), 0, BRONZE[3], VF.METAL);
  m.set(9, 13, 0, 0x2a1a10, 0);
  const flame: V3 = [9.5 / 96, 16 / 96, 0.5 / 96];
  for (let y = 14; y <= 20; y++) {
    const t = (y - 14) / 6;
    const r = Math.sin(Math.min(1, t * 1.4) * Math.PI) * (1.5 - t * 0.9);
    for (let x = -2; x <= 2; x++)
      for (let z = -2; z <= 2; z++) {
        if (Math.hypot(x, z) > r + 0.25) continue;
        const core = Math.hypot(x, z) < r - 0.6 && t < 0.6;
        m.set(9 + x, y, z, core ? 0xfff2c0 : t > 0.65 ? 0xff8a2a : 0xffc458, VF.GLOW);
      }
  }
  return { model: m, voxelSize: 1 / 96, pivot: [0.5, 0, 0.5], flame };
}

// ======================================================================= the boards (1/256)
export const BOOK = {
  /** page block: width from the spine, height (m) */
  PW: 0.32,
  PH: 0.4,
  /** the boards overhang the pages by this (m) */
  SQ: 0.011,
  /** board thickness (m): three voxels of the boards' 1/256 grid */
  BT: 3 / 256,
  /** half the spine's width at the hinge (m) */
  HINGE: 0.008,
  /** page block thickness at the fore-edge (m) */
  T: 0.024,
};
const LEATHER = { o: 0x2e0a08, d: 0x4e1410, m: 0x6c1e16, l: 0x88301e, h: 0xa8482c };

/** one board, hinge on x = 0 running out to +x (the right board) or -x (the left); y 0 is the outer face, 1 the inner */
export function bookBoard(side: 1 | -1, front: boolean): Built {
  // a fine grid (256 to the metre): the reading camera sits close, so the tooling, the caps and the
  // medallion are cut in small voxels; R scales the old 1/160 measures onto it
  const vs = 1 / 256, R = 1.6;
  const n = (v: number) => Math.round(v * R);
  const m = new VoxelModel('soul_board_' + side);
  const W = Math.round((BOOK.PW + BOOK.SQ) / vs), HZ = Math.round((BOOK.PH / 2 + BOOK.SQ) / vs);
  for (let u = 0; u <= W; u++)
    for (let z = -HZ; z <= HZ; z++) {
      const x = side * u;
      const cu = W - u, cz = HZ - Math.abs(z);
      const inner = Math.min(cu, cz);
      // rounded outer corners
      if (cu < 3 && cz < 3 && Math.hypot(3 - cu, 3 - cz) > 3.3) continue;
      for (let y = 0; y <= 2; y++) {
        // the grain: broad mottling with a fine pebble over it
        const g = noise.n3(u * 0.22, z * 0.22, y * 3) * 0.5 + noise.n3(u * 0.9, z * 0.9, 7) * 0.18 + (hash3(u, z, y) - 0.5) * 0.3;
        let c = g > 0.28 ? LEATHER.l : g < -0.3 ? LEATHER.d : LEATHER.m;
        let f = 0;
        const outer = y === 0;
        // tooling on the outer face: a gilt fillet frame, a blind double rule inside it, fleurons at the corners
        if (outer) {
          if (inner === n(4) || (front && inner === n(4) + 1)) (c = front ? (inner === n(4) ? GOLD.base : GOLD.shade) : LEATHER.d), (f = front ? VF.METAL : 0);
          if (inner === n(7) || inner === n(9) + 1) c = LEATHER.o;
          if (inner === n(8) && (u + z) % 3 === 0) (c = GOLD.shade), (f = VF.METAL);
          const fx = cu - n(12), fz = cz - n(12);
          const ax = Math.abs(fx), az = Math.abs(fz);
          // the corner fleuron: a saltire with a lozenge heart
          if ((ax <= 5 && az <= 5 && Math.abs(ax - az) <= 0.5) || ax + az <= 1) (c = ax + az <= 1 ? 0xd8432a : GOLD.hi), (f = ax + az <= 1 ? 0 : VF.METAL);
        }
        // the turn-in on the inner face: leather folded over the board, then the marbled pastedown
        if (y === 2 && inner > n(6)) c = (Math.sin(u * 0.25 + Math.sin(z * 0.14) * 3) > 0.6 ? 0x2a3e6a : Math.sin(z * 0.19 + u * 0.06) > 0.5 ? 0xa87a3a : 0x6e2a1e);
        // brass corner caps wrap both faces at the outer corners
        if (cu <= n(8) && cz <= n(8) && cu + cz <= n(11)) {
          c = cu + cz <= 3 ? GOLD.hi : cu + cz === n(11) ? GOLD.shade : (u * 3 + z) % 5 === 0 ? GOLD.shade : GOLD.base;
          f = VF.METAL;
        }
        m.set(x, y, z, c, f);
      }
      // raised studs on the corner caps
      if (Math.abs(cu - n(4)) + Math.abs(cz - n(4)) <= 1) m.set(x, -1, z, cu === n(4) && cz === n(4) ? GOLD.hi : GOLD.base, VF.METAL);
    }
  // the front board's cartouche: a lapis panel with its corners cut, in a gilt frame, tied off by a gilt bar
  // at its foot (an angular cartouche, never an oval), the feather of Ma'at standing in brass
  if (front) {
    const cu0 = Math.round(W / 2) + n(2);
    const A = n(10), B = n(13);
    for (let du = -A - 1; du <= A + 1; du++)
      for (let z = -B - 1; z <= B + 3; z++) {
        const ax = Math.abs(du) / A, az = Math.abs(z) / B;
        const d = Math.max(ax, az, (ax + az) * 0.6);
        // the tie bar across the foot (the feather's shaft end), a little wider than the panel
        if (z >= B + 1 && Math.abs(du) <= A + 1) {
          m.set(side * (cu0 + du), -1, z, z === B + 2 ? GOLD.base : GOLD.shade, VF.METAL);
          continue;
        }
        if (d > 1.0) continue;
        const ring = d > 0.86, inner = !ring && d > 0.8;
        m.set(side * (cu0 + du), -1, z, ring ? (d > 0.95 ? GOLD.shade : GOLD.base) : inner ? LAPIS[0] : LAPIS[1 + ((du + z) & 1 ? 0 : 1)], ring ? VF.METAL : 0);
      }
    // the feather: a curved shaft, vanes that widen then sweep to a curled tip
    const zf = n(10);
    for (let z = -zf; z <= zf; z++) {
      const t = (z + zf) / (2 * zf);
      const bend = (Math.sin(t * Math.PI) * 1.5 - t * 1.2) * R;
      const w = z > n(7) ? 0 : (1 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 4.2) * R;
      for (let k = -Math.ceil(w); k <= Math.ceil(w); k++) {
        if (Math.abs(k) > w + 0.3) continue;
        const barb = Math.abs(k) > 0.5 && ((z + Math.abs(k)) % 3 === 0);
        m.set(side * Math.round(cu0 + bend + k), -2, z, k === 0 ? GOLD.hi : barb ? GOLD.shade : GOLD.base, VF.METAL);
      }
    }
    // the curled tip
    for (const [du, dz] of [[0, 1], [1, 2], [2, 2], [3, 1]]) m.set(side * Math.round(cu0 - 1.92 + du), -2, zf + dz, GOLD.hi, VF.METAL);
  }
  return { model: m, voxelSize: vs, pivot: [0, 0, 0.5] };
}

// ======================================================================= ribbons (1/320) and charms (1/256)
export const RIBBON = { SEG: 8 / 320, N: 14, W: 5 / 320 };

/** one silk segment hanging along -y from its top (origin); the last is cut swallowtail */
export function ribbonSeg(col: number, last: boolean): Built {
  const m = new VoxelModel('soul_ribbon');
  const sheen = mixRGB(col, 0xffffff, 0.32), deep = mixRGB(col, 0x000000, 0.35);
  for (let y = 0; y < 8; y++)
    for (let x = -2; x <= 2; x++) {
      if (last && y >= 5 && Math.abs(x) <= 7 - y - 1 + (y - 5)) {
        // swallowtail notch: the middle is cut away more the lower it goes
        if (Math.abs(x) <= y - 5) continue;
      }
      const c = x === 0 ? sheen : Math.abs(x) === 2 ? deep : (x + y) & 1 ? col : mixRGB(col, sheen, 0.25);
      m.set(x, -y - 1, 0, c, VF.SOFTAO);
    }
  return { model: m, voxelSize: 1 / 320, pivot: [0.5, 0, 0.5] };
}

/** a brass charm from one of the hall's glyphs (index into GLYPH_BITMAPS), hanging from a loop at the origin */
export function charm(g: number): Built {
  const m = new VoxelModel('soul_charm_' + g);
  const rows = GLYPH_BITMAPS[g % GLYPH_BITMAPS.length];
  // the loop
  for (const [x, y] of [[-1, 0], [1, 0], [-1, -1], [1, -1], [0, 1]] as const) m.set(x, y, 0, GOLD.shade, VF.METAL);
  // the glyph, two deep with a bevelled bright face, standing on a little backing tablet
  rows.forEach((row, i) =>
    [...row].forEach((ch, j) => {
      const x = j - 3, y = -2 - i;
      m.set(x, y, -1, GOLD.shade, VF.METAL);
      if (ch === '#') {
        m.set(x, y, 0, GOLD.base, VF.METAL);
        m.set(x, y, 1, (i + j) % 4 === 0 ? GOLD.hi : GOLD.base, VF.METAL);
      }
    })
  );
  return { model: m, voxelSize: 1 / 256, pivot: [0.5, 0, 0.5] };
}
