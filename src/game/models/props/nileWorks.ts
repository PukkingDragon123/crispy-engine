// The working Nile's things (world/NileLife animates them; world/NileGen places the scenes):
//  - granite cataract rocks and river boulders: water-polished domes, whalebacks, split
//    and stacked stones, ledge slabs and teeth, rose granite under a black manganese
//    varnish (or water-worn buff sandstone), exfoliation shells, joint cracks. 1/10 m,
//    worn as big pixel-textured blocks (BlockSkin 'rock').
//  - the shaduf in two parts (mud-brick piers with their crossbar and basin; the sweep
//    pole with its mud counterweight), its rope and leather bucket.
//  - boats: a papyrus fishing skiff (lashed bundles, the curled stern), a felucca (planked
//    hull, upswept bow, rudder, mast and lateen yard) and its billowing sail.
//  - the cast net, the tools in the workers' hands (hoe, punt pole, sickle, water jar,
//    basket, brick mould, mallet, palette, grain sack), a mud brick and a brick stack.
//  - the work yards: a granary of domed silos, a temple pylon under construction with its
//    mud-brick ramp and lashed scaffold, the haul sledge with a rough-hewn colossus and
//    its tow ropes, linen spread to dry, and river debris (lotus, palm logs, papyrus rafts).
import { VoxelModel, mix, mulRGB } from '../../../engine/voxel/VoxelModel';
import { RNG, Noise, hash3 } from '../../../engine/math/rand';
import { ROCK_SHAPES } from '../../world/NileFlow';

export type V3 = [number, number, number];
type Col = number | ((x: number, y: number, z: number, t: number) => number | null);
export interface NM {
  model: VoxelModel;
  voxelSize: number;
  /** origin in voxel coords (the mesher pivot) */
  pivot?: [number, number, number] | 'bottom';
}

/** a sculptor in metres over a voxel model */
class B {
  m: VoxelModel;
  f: number;
  constructor(name: string, public vs: number) {
    this.m = new VoxelModel(name);
    this.f = 1 / vs;
  }
  private c(col: Col, x: number, y: number, z: number, t: number) {
    return typeof col === 'number' ? col : col(x, y, z, t);
  }
  /** ellipsoid (centre, radii in m) */
  ell(c: V3, r: V3, col: Col, keep?: (lx: number, ly: number, lz: number) => boolean) {
    const f = this.f;
    for (let i = Math.floor((c[0] - r[0]) * f) - 1; i <= Math.ceil((c[0] + r[0]) * f) + 1; i++)
      for (let j = Math.floor((c[1] - r[1]) * f) - 1; j <= Math.ceil((c[1] + r[1]) * f) + 1; j++)
        for (let k = Math.floor((c[2] - r[2]) * f) - 1; k <= Math.ceil((c[2] + r[2]) * f) + 1; k++) {
          const lx = ((i + 0.5) / f - c[0]) / r[0], ly = ((j + 0.5) / f - c[1]) / r[1], lz = ((k + 0.5) / f - c[2]) / r[2];
          if (lx * lx + ly * ly + lz * lz > 1) continue;
          if (keep && !keep(lx, ly, lz)) continue;
          const cc = this.c(col, i, j, k, ly * 0.5 + 0.5);
          if (cc !== null) this.m.set(i, j, k, cc);
        }
    return this;
  }
  /** tapered round capsule a -> b (radii in m) */
  cap(a: V3, b: V3, r0: number, r1: number, col: Col) {
    const f = this.f;
    const R = Math.max(r0, r1, 0.5 / f);
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const L2 = dx * dx + dy * dy + dz * dz || 1e-9;
    for (let i = Math.floor((Math.min(a[0], b[0]) - R) * f) - 1; i <= Math.ceil((Math.max(a[0], b[0]) + R) * f) + 1; i++)
      for (let j = Math.floor((Math.min(a[1], b[1]) - R) * f) - 1; j <= Math.ceil((Math.max(a[1], b[1]) + R) * f) + 1; j++)
        for (let k = Math.floor((Math.min(a[2], b[2]) - R) * f) - 1; k <= Math.ceil((Math.max(a[2], b[2]) + R) * f) + 1; k++) {
          const px = (i + 0.5) / f, py = (j + 0.5) / f, pz = (k + 0.5) / f;
          let t = ((px - a[0]) * dx + (py - a[1]) * dy + (pz - a[2]) * dz) / L2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = a[0] + dx * t - px, ey = a[1] + dy * t - py, ez = a[2] + dz * t - pz;
          const r = Math.max(0.5 / f, r0 + (r1 - r0) * t);
          if (ex * ex + ey * ey + ez * ez > r * r) continue;
          const cc = this.c(col, i, j, k, t);
          if (cc !== null) this.m.set(i, j, k, cc);
        }
    return this;
  }
  /** a chain of capsules through points, radius by path fraction */
  tube(pts: V3[], r: (t: number) => number, col: Col) {
    let tot = 0;
    const L: number[] = [0];
    for (let i = 1; i < pts.length; i++) L.push((tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])));
    for (let i = 0; i < pts.length - 1; i++) {
      const t0 = L[i] / (tot || 1), t1 = L[i + 1] / (tot || 1);
      this.cap(pts[i], pts[i + 1], r(t0), r(t1), typeof col === 'number' ? col : (x, y, z, t) => col(x, y, z, t0 + (t1 - t0) * t));
    }
    return this;
  }
  /** an oriented slab (centre, half extents, yaw about y) with chipped, slightly rounded edges */
  slab(c: V3, h: V3, yaw: number, col: Col, chip = 0.12, seed = 0) {
    const f = this.f, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const R = Math.hypot(h[0], h[2]);
    for (let i = Math.floor((c[0] - R) * f) - 1; i <= Math.ceil((c[0] + R) * f) + 1; i++)
      for (let j = Math.floor((c[1] - h[1]) * f); j <= Math.ceil((c[1] + h[1]) * f); j++)
        for (let k = Math.floor((c[2] - R) * f) - 1; k <= Math.ceil((c[2] + R) * f) + 1; k++) {
          const px = (i + 0.5) / f - c[0], py = (j + 0.5) / f - c[1], pz = (k + 0.5) / f - c[2];
          const lx = px * cs - pz * sn, lz = px * sn + pz * cs;
          const ax = Math.abs(lx) / h[0], ay = Math.abs(py) / h[1], az = Math.abs(lz) / h[2];
          if (ax > 1 || ay > 1 || az > 1) continue;
          // rounded, chipped arrises: corners eaten by a little noise
          const edge = (Math.max(0, ax - 0.82) + Math.max(0, ay - 0.82) + Math.max(0, az - 0.82)) / 0.18;
          if (edge > 1.25 - hash3(i + seed, j, k) * chip * 4) continue;
          const cc = this.c(col, i, j, k, ay);
          if (cc !== null) this.m.set(i, j, k, cc);
        }
    return this;
  }
  /** rope / cord through points (two-tone twist) */
  cord(pts: V3[], r: number, a: number, b: number) {
    return this.tube(pts, () => r, (x, y, z) => ((x + y * 2 + z) & 3) < 2 ? a : b);
  }
  out(pivot?: [number, number, number] | 'bottom'): NM {
    return { model: this.m, voxelSize: this.vs, pivot };
  }
}
const jit = (c: number, x: number, y: number, z: number, j = 0.06) => mulRGB(c, 1 + (hash3(x, y, z) - 0.5) * 2 * j);
const tone3 = (a: number, b: number, c: number, nz: Noise, sc: number) => (x: number, y: number, z: number) => {
  const n = nz.n3(x * sc, y * sc, z * sc);
  return jit(n > 0.3 ? c : n < -0.3 ? b : a, x, y, z, 0.04);
};

// ====================================================================== rocks
const GRANITE = { base: 0x8a8284, pink: 0xb48c84, mica: 0x2e2a2e, quartz: 0xd2ccc8, varnish: 0x262224, varnish2: 0x3a3234, fresh: 0xa89490 };
const BOULDER = { base: 0xa69680, dark: 0x7e705c, hi: 0xc8b89e, algae: 0x5e6648, silt: 0xb4a284 };
/** size classes of the rock models (base radius, m) */
export const ROCK_SIZES = [1.2, 2.4, 4.4];
export const ROCK_SY = [1, 1.8];
/**
 * A river rock as a heightmap dome (base radius `R` m, shape height `ROCK_SHAPES[shape].h * R * sy`),
 * pivot at the centre of its base. kind 0 granite, 1 boulder, 2 charred boulder (the burnt river).
 */
export function riverRock(shape: number, R: number, sy: number, kind: 0 | 1 | 2, seed = 0): NM {
  // big stones are big blocks: coarser voxels the larger the rock (the pixel skin carries the grain)
  const vs = R < 1.5 ? 0.1 : R < 3 ? 0.15 : 0.22;
  const rng = new RNG(911 + shape * 31 + Math.round(R * 10) * 7 + seed * 131 + kind * 5);
  const nz = new Noise(77 + shape * 13 + seed);
  const sh = ROCK_SHAPES[shape];
  const Rv = R / vs, H = sh.h * Rv * sy, ex = sh.ex;
  const m = new VoxelModel('nileRock' + shape + '_' + kind);
  const N = Math.ceil(Rv * Math.max(1, ex) * 1.15) + 2;
  const W = 2 * N + 1;
  const top = new Float32Array(W * W).fill(-1);
  const crackA = rng.range(0, Math.PI), crackB = crackA + rng.range(1.1, 2.0);
  const sx = rng.range(-0.15, 0.15) * Rv;
  for (let z = -N; z <= N; z++)
    for (let x = -N; x <= N; x++) {
      const a = Math.atan2(z, x);
      // lumpy outline: big lobes, small knuckles
      const lob = 1 + 0.09 * nz.n2(Math.cos(a) * 1.3 + shape, Math.sin(a) * 1.3) + 0.04 * nz.n2(x * 0.11, z * 0.11);
      let rn = Math.hypot(x / (Rv * ex), z / Rv) / lob;
      let h = -1;
      if (shape === 5) rn *= 1 + 0.1 * Math.abs(Math.sin(a * 3 + seed));
      if (rn < 1) {
        if (shape === 5) h = H * Math.pow(1 - rn, 1.15) * (1 - 0.15 * rn);
        else h = H * Math.pow(Math.max(0, 1 - rn * rn), 1 / 2.2);
        if (shape === 3) {
          // the stacked pair: a lower lobe and a smaller stone sat on it, off-centre
          const lo = H * 0.55 * Math.pow(Math.max(0, 1 - rn * rn), 0.5);
          const ux = (x - Rv * 0.22) / (Rv * 0.62), uz = (z + Rv * 0.12) / (Rv * 0.56);
          const ur = ux * ux + uz * uz;
          h = ur < 1 ? Math.max(lo, H * 0.45 + H * 0.55 * Math.pow(1 - ur, 0.45)) : lo;
        }
        if (shape === 4) {
          // the ledge slab: flat-topped, stepped along its bedding joints
          const st = Math.max(3, H * 0.34);
          h = Math.min(h * 1.5, H);
          h = Math.floor(h / st) * st + st * smooth01(Math.min(1, ((h % st) / st) * 1.6));
        }
        if (shape === 2) {
          // the split boulder: a joint cleft through the middle, one half slumped
          const d = (x - sx) * Math.cos(crackA) + z * Math.sin(crackA);
          if (Math.abs(d) < 1.6) h *= 0.3;
          if (d > 0) h *= 0.88;
        }
        // exfoliation: thin granite shells peeling off the dome in shallow steps
        if (kind === 0 && shape <= 1) {
          const sh2 = H / 7;
          const k = h / sh2;
          if (nz.n2(x * 0.05 + 3, z * 0.05) > 0.1) h = Math.floor(k) * sh2 + sh2 * Math.min(1, (k % 1) * 1.6);
        }
        h += nz.n2(x * 0.09, z * 0.09) * Rv * 0.035 + nz.n2(x * 0.3, z * 0.3) * 0.6;
        // joint cracks scored into the surface
        const c1 = Math.abs((x * Math.cos(crackA) + z * Math.sin(crackA)) % (Rv * 0.9));
        const c2 = Math.abs((x * Math.cos(crackB) + z * Math.sin(crackB) + Rv * 0.3) % (Rv * 1.1));
        if ((c1 < 0.7 || c2 < 0.6) && h > H * 0.25 && nz.n2(x * 0.04, z * 0.04 + 9) > -0.2) h -= 1.2;
      }
      top[x + N + (z + N) * W] = h;
    }
  const T = (x: number, z: number) => (x < -N || z < -N || x > N || z > N ? -1 : top[x + N + (z + N) * W]);
  for (let z = -N; z <= N; z++)
    for (let x = -N; x <= N; x++) {
      const h = T(x, z);
      if (h <= 0) continue;
      const yt = Math.round(h);
      const nb = Math.min(T(x + 1, z), T(x - 1, z), T(x, z + 1), T(x, z - 1));
      const y0 = Math.max(0, Math.min(yt - 2, Math.round(nb) - 1));
      const slope = Math.max(Math.abs(T(x + 1, z) - T(x - 1, z)), Math.abs(T(x, z + 1) - T(x, z - 1))) * 0.5;
      for (let y = y0; y <= yt; y++) {
        const up = y === yt;
        const hf = y / Math.max(1, H);
        let c: number;
        if (kind === 0) {
          // rose granite: pink feldspar, black mica and grey quartz grains, varnished black on the
          // weathered tops, fresh pink where the shells broke away
          const g = hash3(x, y, z);
          c = g < 0.1 ? GRANITE.mica : g < 0.26 ? GRANITE.pink : g < 0.33 ? GRANITE.quartz : GRANITE.base;
          const v = nz.n3(x * 0.06, y * 0.05, z * 0.06) + (up && slope < 1.1 ? 0.45 : 0) - hf * 0.2;
          if (v > 0.15) c = mix(c, nz.n2(x * 0.2, z * 0.2) > 0 ? GRANITE.varnish : GRANITE.varnish2, Math.min(0.85, 0.45 + v));
          else if (slope > 2.2) c = mix(c, GRANITE.fresh, 0.35);
        } else {
          const n = nz.n3(x * 0.08, y * 0.08, z * 0.08);
          c = n > 0.35 ? BOULDER.hi : n < -0.3 ? BOULDER.dark : BOULDER.base;
          if (hf < 0.35 && nz.n2(x * 0.15, z * 0.15 + y * 0.05) > 0.1) c = mix(c, BOULDER.algae, 0.5);
          if (up && slope < 0.6) c = mix(c, BOULDER.silt, 0.35);
          // sandy bedding stripes
          if (((y + Math.round(nz.n2(x * 0.05, z * 0.05) * 3)) % 7) === 0) c = mulRGB(c, 0.86);
          if (kind === 2) c = mix(c, up ? 0x5a524c : 0x241e1a, up ? 0.6 : 0.78);
        }
        m.set(x, y, z, jit(c, x, y, z, 0.05));
      }
    }
  return { model: m, voxelSize: vs, pivot: [0.5, 0, 0.5] };
}
function smooth01(t: number) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
}

// ====================================================================== the shaduf
const MUD = { base: 0x8a6a48, hi: 0xa4825a, shade: 0x6e5236, dark: 0x4e3a26, plaster: 0xc8a87c };
const WOOD = { base: 0x8a6440, hi: 0xa88058, shade: 0x6a4a2e, dark: 0x4a3220 };
const ROPE = { a: 0xc8a66e, b: 0x9a7e4e };
/** shaduf layout (m, frame space, +z toward the water) */
export const SHADUF = { pivotY: 2.25, front: 3.7, back: 2.0, rope: 1.55, basin: [-1.9, 0, 1.4] as V3 };
export function shadufFrame(): NM {
  const b = new B('shadufFrame', 1 / 16);
  const nz = new Noise(616);
  // two tapering mud-brick piers, courses and mortar, plaster flaking
  for (const sx of [-1, 1])
    for (let y = 0; y < 2.2; y += 1 / 16) {
      const w = 0.32 - y * 0.05;
      const course = Math.floor(y / 0.12);
      b.slab([sx * 0.62, y + 1 / 32, 0], [w, 1 / 32, 0.3 - y * 0.03], 0, (x, yy, z) => {
        const mortar = yy % 2 === 0 || (x + (course % 2) * 3) % 6 === 0;
        const flake = nz.n3(x * 0.2, yy * 0.2, z * 0.2) > 0.35;
        return jit(mortar ? MUD.shade : flake ? MUD.plaster : MUD.base, x, yy, z);
      }, 0.05, course);
    }
  // the crossbar the sweep rocks on, lashed to forked posts
  b.cap([-0.78, 2.25, 0], [0.78, 2.25, 0], 0.06, 0.06, (x, y, z) => jit(WOOD.dark, x, y, z));
  for (const sx of [-1, 1]) b.cord([[sx * 0.62, 2.12, -0.1], [sx * 0.62, 2.32, 0.08], [sx * 0.62, 2.18, 0.1]], 0.025, ROPE.a, ROPE.b);
  // the basin it empties into: a mud lip round still water, a channel leading off to the field
  const [bx, , bz] = SHADUF.basin;
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const r = 0.75 + 0.05 * Math.sin(a * 5);
    b.cap([bx + Math.cos(a) * r, 0.06, bz + Math.sin(a) * r], [bx + Math.cos(a) * r, 0.16, bz + Math.sin(a) * r], 0.09, 0.07, (x, y, z) => jit(y > 1 ? MUD.hi : MUD.shade, x, y, z));
  }
  b.ell([bx, 0.06, bz], [0.68, 0.05, 0.68], (x, y, z) => (hash3(x, y, z) < 0.12 ? 0x6ab4b8 : 0x3e8a96));
  for (let t = 0; t < 1; t += 0.02) {
    const px = bx - 0.7 - t * 3.2, pz = bz - t * 1.5;
    b.cap([px, 0.02, pz - 0.28], [px, 0.12, pz - 0.28], 0.07, 0.06, MUD.shade);
    b.cap([px, 0.02, pz + 0.28], [px, 0.12, pz + 0.28], 0.07, 0.06, MUD.shade);
    b.ell([px, 0.02, pz], [0.08, 0.03, 0.22], 0x3e8a96);
  }
  return b.out([0, 0, 0]);
}
/** the sweep, pivot at the crossbar: the pole runs +z (bucket end) to -z (counterweight) */
export function shadufSweep(): NM {
  const b = new B('shadufSweep', 1 / 20);
  const nz = new Noise(617);
  b.tube([[0, 0.02, -SHADUF.back], [0, 0.06, -0.6], [0, 0.07, 1.0], [0.02, 0.05, SHADUF.front]], (t) => 0.07 - t * 0.035, (x, y, z) => jit(((z >> 2) & 3) === 0 ? WOOD.shade : WOOD.base, x, y, z));
  // the counterweight: a lump of dried Nile mud bound in a rope net
  b.ell([0, -0.12, -SHADUF.back + 0.2], [0.3, 0.34, 0.36], (x, y, z) => {
    if (Math.abs(nz.n3(x * 0.3, y * 0.3, z * 0.3)) < 0.06) return ROPE.b;
    return jit(hash3(x, y, z) < 0.3 ? 0x6e5236 : 0x5a432c, x, y, z);
  });
  b.cord([[0, 0.05, 0.25], [0, 0.12, 0], [0, 0.05, -0.25]], 0.03, ROPE.a, ROPE.b);
  return b.out([0, 0, 0]);
}
/** rope (1 m, hanging -y from the top) and the leather bucket at its foot */
export function shadufBucket(): NM {
  const b = new B('shadufBucket', 1 / 24);
  b.cord([[0, 0, 0], [0.01, -0.5, 0], [0, -1, 0.01]], 0.015, ROPE.a, ROPE.b);
  // the bucket: a leather bag sewn to a wooden hoop, two bridle cords to the rope
  b.ell([0, -1.32, 0], [0.2, 0.22, 0.2], (x, y, z) => jit(y > -29 ? 0x7a4a28 : 0x5e3a20, x, y, z), (_lx, ly, lz) => ly < 0.6 && !(ly > 0.3 && Math.abs(lz) < 0.6 && Math.abs(_lx) < 0.6));
  for (let a = 0; a < Math.PI * 2; a += 0.12) b.cap([Math.cos(a) * 0.19, -1.18, Math.sin(a) * 0.19], [Math.cos(a) * 0.19, -1.15, Math.sin(a) * 0.19], 0.025, 0.025, WOOD.dark);
  b.cord([[-0.19, -1.16, 0], [0, -1, 0], [0.19, -1.16, 0]], 0.01, ROPE.a, ROPE.b);
  return b.out([0, 0, 0]);
}

// ====================================================================== boats
const REED = { a: 0xc8b060, b: 0xa89040, c: 0xd8c47a, dark: 0x7a6a30, band: 0x6a4e2a };
/** a papyrus fishing skiff (~4.8 m): lashed bundles, a raised prow and the stern curled in. Origin on the waterline, +z bow. */
export function papyrusSkiff(seed = 0): NM {
  const b = new B('skiff' + seed, 1 / 16);
  const L = 2.4;
  for (const side of [-1, 0, 1]) {
    const pts: V3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, z = -L + t * 2 * L;
      const end = Math.abs(t - 0.5) * 2;
      const w = side * 0.34 * (1 - Math.pow(end, 2.4));
      const y = 0.06 + Math.pow(end, 3) * (t > 0.5 ? 0.95 : 1.15) - (side === 0 ? 0.08 : 0);
      pts.push([w, y, z]);
    }
    // the stern curls forward over itself
    if (side === 0) for (let i = 1; i <= 6; i++) pts.unshift([0, 1.2 + Math.sin((i / 6) * 2.6) * 0.18, -L - 0.12 + (i / 6) * 0.42]);
    b.tube(pts, (t) => (side === 0 ? 0.2 : 0.16) * (1 - Math.pow(Math.abs(t - 0.5) * 2, 3) * 0.75), (x, y, z) => {
      if ((z & 7) === 0) return REED.band;
      const s = hash3(x, y >> 1, z >> 3);
      return jit(s < 0.3 ? REED.b : s > 0.85 ? REED.c : REED.a, x, y, z, 0.05);
    });
  }
  // a reed mat deck and a little fish basket
  b.slab([0, 0.22, 0.2], [0.26, 0.02, 1.1], 0, (x, y, z) => ((x + z) & 1 ? REED.dark : REED.b), 0.02);
  b.ell([0.12, 0.34, -0.9], [0.16, 0.13, 0.16], (x, y, z) => ((x + y) & 1 ? 0x8a6a3a : 0x6a5028));
  return b.out([0, 0, 0]);
}
const PLANK = { a: 0x7a5434, b: 0x8e6640, c: 0x5e3e24, pitch: 0x2e2018 };
/** a felucca (~8.6 m): planked hull, upswept bow, the rudder, mast and lateen yard. Origin on the waterline, +z bow. */
export function feluccaHull(seed = 0): NM {
  const b = new B('felucca' + seed, 1 / 12);
  const L = 4.3, nz = new Noise(88 + seed);
  for (let z = -L; z <= L; z += 1 / 12) {
    const t = (z + L) / (2 * L);
    const beam = 1.05 * Math.sin(Math.PI * Math.pow(t, 0.85)) ** 0.7 + 0.05;
    const sheer = 0.55 + Math.pow(Math.max(0, t - 0.7) / 0.3, 2) * 0.75 + Math.pow(Math.max(0, 0.15 - t) / 0.15, 2) * 0.3;
    const keel = -0.42 * Math.sin(Math.PI * t) ** 0.5;
    for (let a = -Math.PI / 2; a <= Math.PI / 2; a += 0.035) {
      const x = Math.sin(a) * beam, y = keel + (1 - Math.cos(a)) * (sheer - keel);
      const strake = Math.floor((y - keel) / 0.16);
      const c = Math.abs(a) > 1.5 ? WOOD.dark : y < 0.05 ? PLANK.pitch : strake % 2 ? PLANK.a : PLANK.b;
      b.m.set(Math.round(x * 12), Math.round(y * 12), Math.round(z * 12), jit(nz.n2(z * 2, strake) > 0.4 ? mix(c, 0xb8a080, 0.25) : c, Math.round(x * 12), strake, Math.round(z * 12)));
    }
    // ribs and thwarts
    if (Math.abs((z * 12) % 9) < 0.6 && t > 0.08 && t < 0.92) b.cap([-beam * 0.9, 0.42, z], [beam * 0.9, 0.42, z], 0.035, 0.035, WOOD.shade);
  }
  b.slab([0, 0.32, -0.3], [0.85, 0.025, 2.6], 0, (x, y, z) => ((z % 5 === 0) ? PLANK.c : PLANK.b), 0.04);
  // the rudder hung off the stern, its tiller
  b.slab([0, -0.1, -L - 0.15], [0.04, 0.55, 0.32], 0, WOOD.dark, 0.1);
  b.cap([0, 0.62, -L - 0.1], [0, 0.72, -L + 0.9], 0.03, 0.025, WOOD.base);
  // the mast stepped forward of midships, its halyard
  b.cap([0, 0.3, 1.2], [0, 7.4, 1.25], 0.11, 0.06, (x, y, z) => jit(WOOD.base, x, y, z));
  b.cord([[0, 7.2, 1.3], [0.05, 3.6, 3.4], [0, 0.7, 4.0]], 0.015, ROPE.a, ROPE.b);
  // coiled rope, a water jar
  for (let i = 0; i < 3; i++) b.ell([0.4, 0.38 + i * 0.03, -2.4], [0.24 - i * 0.04, 0.03, 0.24 - i * 0.04], ROPE.b, (lx, _ly, lz) => lx * lx + lz * lz > 0.25);
  b.ell([-0.45, 0.55, 2.2], [0.17, 0.24, 0.17], (x, y, z) => jit(0xb46a42, x, y, z));
  return b.out([0, 0, 0]);
}
/** the lateen yard and its sail, pivot at the mast head; the sail fills toward +x */
export function feluccaSail(): NM {
  const b = new B('feluccaSail', 1 / 12);
  // the yard: a long spar slung diagonally, low forward, high aft
  const lo: V3 = [0, -6.1, 3.2], hi: V3 = [0, 2.6, -2.6];
  b.cap(lo, hi, 0.06, 0.04, WOOD.shade);
  // the sail: a triangle hanging from the yard to the boom-less foot, billowing out
  const clew: V3 = [0, -6.4, -3.3];
  for (let u = 0; u <= 1; u += 0.008)
    for (let v = 0; v <= 1 - u; v += 0.008) {
      const w = 1 - u - v;
      const p: V3 = [lo[0] * u + hi[0] * v + clew[0] * w, lo[1] * u + hi[1] * v + clew[1] * w, lo[2] * u + hi[2] * v + clew[2] * w];
      const bel = Math.sin(Math.PI * Math.min(1, (u + w) * 1.0)) * Math.sin(Math.PI * Math.min(1, v + w * 0.6)) * 0.9;
      const x = p[0] + bel, i = Math.round(x * 12), j = Math.round(p[1] * 12), k = Math.round(p[2] * 12);
      const seam = Math.round(v * 40) % 6 === 0;
      const patch = hash3(Math.floor(u * 9), Math.floor(v * 9), 3) < 0.08;
      b.m.set(i, j, k, jit(seam ? 0xc8bca0 : patch ? 0xd8c8a0 : 0xeee6d2, i, j, k, 0.03));
    }
  return b.out([0, 0, 0]);
}
/** the cast net, spread open (radius 1.6 m): radial cords, rings, lead weights round the rim, the hand line */
export function castNet(): NM {
  const b = new B('castNet', 1 / 24);
  const R = 1.6;
  const y = (r: number) => -0.35 * (r / R) ** 2;
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    const pts: V3[] = [];
    for (let r = 0; r <= R; r += 0.2) pts.push([Math.cos(a) * r, y(r), Math.sin(a) * r]);
    b.cord(pts, 0.008, 0x9a8a68, 0x7a6a4e);
    b.ell([Math.cos(a) * R, y(R) - 0.02, Math.sin(a) * R], [0.04, 0.035, 0.04], 0x4a4a4e);
  }
  for (let r = 0.4; r <= R; r += 0.4) {
    const pts: V3[] = [];
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.12) pts.push([Math.cos(a) * r, y(r), Math.sin(a) * r]);
    b.cord(pts, 0.007, 0x9a8a68, 0x8a7a5a);
  }
  b.cord([[0, 0, 0], [0, 0.3, 0], [0.05, 0.6, 0]], 0.012, ROPE.a, ROPE.b);
  return b.out([0, 0, 0]);
}

// ====================================================================== tools (held at the origin; +z along the tool)
export type ToolId = 'hoe' | 'pole' | 'sickle' | 'jar' | 'basket' | 'mould' | 'mallet' | 'palette' | 'sack' | 'brick' | 'staff' | 'cloth';
export function tool(id: ToolId): NM {
  const b = new B('tool_' + id, id === 'pole' ? 1 / 30 : 1 / 40);
  const wood = (x: number, y: number, z: number) => jit(((z >> 1) & 3) === 0 ? WOOD.shade : WOOD.base, x, y, z);
  switch (id) {
    case 'hoe':
      // the Egyptian hoe: a handle and a broad wooden blade lashed at an acute angle, a cord brace between
      b.cap([0, 0, -0.18], [0, 0, 0.82], 0.022, 0.02, wood);
      b.slab([0, -0.2, 0.74], [0.07, 0.22, 0.02], 0, wood, 0.02);
      b.cap([0, -0.4, 0.78], [0, -0.44, 0.8], 0.05, 0.03, WOOD.shade);
      b.cord([[0, -0.14, 0.76], [0, -0.06, 0.52], [0, 0, 0.42]], 0.008, ROPE.a, ROPE.b);
      break;
    case 'pole':
      b.cap([0, 0, -2.6], [0, 0, 2.6], 0.032, 0.026, wood);
      break;
    case 'staff':
      b.tube([[0, 0, -0.95], [0.02, 0, 0], [0, 0.02, 0.7], [0.05, 0.06, 0.78]], (t) => 0.018 - t * 0.004, wood);
      break;
    case 'sickle':
      b.cap([0, 0, -0.06], [0, 0, 0.12], 0.018, 0.018, wood);
      b.tube([[0, 0, 0.12], [0, 0.08, 0.26], [0, 0.2, 0.3], [0, 0.3, 0.24]], (t) => 0.02 - t * 0.012, (x, y, z, t) => (t > 0.2 && (y & 1) ? 0x8a8a84 : WOOD.base));
      break;
    case 'jar':
      b.ell([0, -0.18, 0.12], [0.15, 0.2, 0.15], (x, y, z) => jit(hash3(x >> 2, y >> 2, z) < 0.1 ? 0x8a4a2a : 0xb46a42, x, y, z));
      b.cap([0, 0.0, 0.12], [0, 0.08, 0.12], 0.07, 0.08, 0xa05a36);
      break;
    case 'basket':
      b.ell([0, -0.1, 0], [0.26, 0.15, 0.26], (x, y, z) => ((x + y) & 1) ^ ((z + y) & 1) ? 0x9a7a44 : 0x7a5e30, (_lx, ly) => ly < 0.5);
      b.ell([0, 0.0, 0], [0.24, 0.05, 0.24], (x, y, z) => jit(0x6e5236, x, y, z));
      break;
    case 'mould':
      for (const s of [-1, 1]) {
        b.slab([s * 0.2, 0, 0], [0.02, 0.06, 0.12], 0, WOOD.base, 0.02);
        b.slab([0, 0, s * 0.12], [0.2, 0.06, 0.02], 0, WOOD.shade, 0.02);
      }
      b.cap([0.22, 0.02, 0], [0.34, 0.03, 0], 0.015, 0.015, WOOD.dark);
      break;
    case 'mallet':
      b.cap([0, 0, -0.05], [0, 0, 0.18], 0.016, 0.018, wood);
      b.ell([0, 0, 0.26], [0.06, 0.06, 0.1], (x, y, z) => jit(WOOD.hi, x, y, z));
      break;
    case 'palette':
      b.slab([0, 0, 0.1], [0.04, 0.01, 0.16], 0, (x, y, z) => jit(0xd8c49a, x, y, z), 0.02);
      b.ell([0.015, 0.012, 0.2], [0.012, 0.006, 0.012], 0x1a1410);
      b.ell([-0.015, 0.012, 0.2], [0.012, 0.006, 0.012], 0xa82a1e);
      b.cap([0.03, 0.02, 0.02], [0.05, 0.04, 0.24], 0.004, 0.003, 0x6a7a3a);
      break;
    case 'sack':
      b.ell([0, 0.05, 0], [0.18, 0.16, 0.3], (x, y, z) => jit(((x + z) & 1) ? 0xc8b48a : 0xb8a47a, x, y, z, 0.04));
      b.cord([[0, 0.1, 0.26], [0, 0.14, 0.34], [0.02, 0.1, 0.38]], 0.012, ROPE.a, ROPE.b);
      break;
    case 'cloth':
      // a wet linen bundle, twisted and dripping
      b.tube([[0, 0, -0.05], [0.02, -0.04, 0.08], [-0.01, -0.06, 0.2], [0.02, -0.1, 0.3]], (t) => 0.05 - t * 0.02, (x, y, z) => jit(((x + y + z) & 3) === 0 ? 0xc8c0aa : 0xe2dccb, x, y, z, 0.03));
      break;
    case 'brick':
      return mudBrick(0);
  }
  return b.out([0, 0, 0]);
}

// ====================================================================== bricks
const BRICK = { a: 0x7a5a3c, b: 0x6a4c32, dry: 0x9a7a58, straw: 0xc8a860 };
/** a sun-dried mud brick (36 x 12 x 18 cm), straw-flecked; `wet` darker */
export function mudBrick(wet: number): NM {
  const b = new B('brick' + wet, 1 / 50);
  b.slab([0, 0.06, 0], [0.18, 0.06, 0.09], 0, (x, y, z) => {
    const s = hash3(x, y, z);
    const c = s < 0.06 ? BRICK.straw : s < 0.5 ? (wet ? BRICK.b : BRICK.dry) : wet ? BRICK.a : mix(BRICK.dry, BRICK.a, 0.3);
    return jit(c, x, y, z, 0.04);
  }, 0.1, wet * 7);
  return b.out([0, 0, 0]);
}
/** a stack of dried bricks laid in alternating courses (about 1.6 x 1.2 x 1.4 m), a few knocked loose */
export function brickStack(seed = 0): NM {
  const b = new B('brickStack' + seed, 1 / 25);
  const rng = new RNG(400 + seed);
  for (let c = 0; c < 10; c++) {
    const along = c % 2 === 0;
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < (along ? 6 : 4); k++) {
        if (c > 6 && rng.chance(0.18 + (c - 6) * 0.12)) continue;
        const x = along ? -0.6 + i * 0.4 : -0.66 + k * 0.4, z = along ? -0.5 + k * 0.2 : -0.45 + i * 0.32;
        b.slab([x + rng.range(-0.015, 0.015), 0.07 + c * 0.13, z], along ? [0.18, 0.06, 0.09] : [0.09, 0.06, 0.18], rng.range(-0.04, 0.04), (xx, y, zz) => jit(hash3(xx, y, zz) < 0.06 ? BRICK.straw : mix(BRICK.dry, BRICK.a, hash3(xx >> 2, c, zz >> 2) * 0.5), xx, y, zz), 0.12, c * 9 + i);
      }
  }
  return b.out('bottom');
}

// ====================================================================== the granary
const PLASTER = { base: 0xc8a47a, hi: 0xdcbc90, shade: 0xa4845e, dark: 0x6e5438 };
/** a granary yard: three domed mud-brick silos on a plinth with steps, hatches, a grain heap. Origin centre of the yard, +z toward the river. */
export function granaryYard(seed = 0): NM {
  const b = new B('granary' + seed, 1 / 10);
  const nz = new Noise(510 + seed);
  const plaster = (x: number, y: number, z: number) => {
    const n = nz.n3(x * 0.15, y * 0.15, z * 0.15);
    // hand-smoothed plaster, finger sweeps, the odd fallen patch showing brick courses
    if (n > 0.45) return jit((y % 2 === 0 || (x + z) % 4 === 0) ? MUD.shade : MUD.base, x, y, z);
    return jit(n > 0.1 ? PLASTER.hi : n < -0.35 ? PLASTER.shade : PLASTER.base, x, y, z, 0.04);
  };
  // the plinth they stand on
  b.slab([0, 0.3, -1.6], [5.2, 0.3, 2.4], 0, plaster, 0.1);
  for (let s = 0; s < 3; s++) b.slab([0, 0.1 + s * 0.2 - 0.1, 1.0 + (2 - s) * 0.35], [1.2, 0.1 + s * 0.1, 0.18], 0, plaster, 0.1, s);
  for (let i = 0; i < 3; i++) {
    const cx = -3.4 + i * 3.4, cz = -1.7;
    const H = 4.2 + (i === 1 ? 0.6 : 0), R = 1.55;
    // the beehive silo: a cylinder swelling a little, closing in a dome, the hatch on top
    b.ell([cx, 0.6, cz], [R, H * 0.42, R], plaster, (_lx, ly) => ly >= 0);
    for (let y = 0.6; y < 0.6 + H * 0.55; y += 0.1) b.ell([cx, y, cz], [R * (1 + 0.04 * Math.sin(y)), 0.06, R * (1 + 0.04 * Math.sin(y))], plaster);
    b.ell([cx, 0.6 + H * 0.55, cz], [R, H * 0.45, R], plaster, (_lx, ly) => ly >= 0);
    b.cap([cx, 0.6 + H, cz], [cx, 0.6 + H + 0.22, cz], 0.36, 0.32, PLASTER.shade);
    b.ell([cx, 0.6 + H + 0.24, cz], [0.24, 0.04, 0.24], 0x2a1e14);
    // the emptying door at the foot, its wooden shutter
    b.slab([cx, 1.1, cz + R - 0.05], [0.32, 0.4, 0.12], 0, 0x2a1e14, 0.02);
    b.slab([cx + 0.05, 1.1, cz + R + 0.04], [0.26, 0.36, 0.03], 0.1, (x, y, z) => jit((x & 3) === 0 ? WOOD.dark : WOOD.shade, x, y, z), 0.04);
  }
  // a ladder against the middle silo
  for (const sx of [-0.28, 0.28]) b.cap([sx, 0.6, 0.2], [sx * 0.8, 4.6, -0.6], 0.04, 0.035, WOOD.base);
  for (let r = 0; r < 10; r++) {
    const t = r / 10;
    b.cap([-0.28 + t * 0.06, 0.9 + t * 3.6, 0.2 - t * 0.75], [0.28 - t * 0.06, 0.9 + t * 3.6, 0.2 - t * 0.75], 0.025, 0.025, WOOD.shade);
  }
  // the grain heap on a swept threshing floor, a winnowing scoop in it
  b.ell([3.0, 0.0, 2.3], [1.5, 0.75, 1.2], (x, y, z) => jit(hash3(x, y, z) < 0.15 ? 0xe8c870 : hash3(x + 1, y, z) < 0.4 ? 0xc8a448 : 0xd8b85a, x, y, z, 0.05), (_lx, ly) => ly >= 0);
  b.ell([3.0, 0.0, 2.3], [2.3, 0.04, 2.0], (x, y, z) => jit(0x9a7a58, x, y, z));
  b.slab([3.6, 0.6, 1.9], [0.2, 0.03, 0.25], 0.5, WOOD.hi, 0.04);
  // tally marks on the plinth face (the scribes' count, scratched in the plaster)
  for (let k = 0; k < 14; k++) b.slab([-4.6 + k * 0.18 + (k % 5 === 4 ? 0.1 : 0), 0.32, 0.81], [0.015, 0.14, 0.02], 0, PLASTER.dark, 0);
  return b.out([0, 0, 0]);
}

// ====================================================================== the temple works
const SANDSTONE = { base: 0xd4b088, hi: 0xe6c8a0, shade: 0xb08c66, dark: 0x8a6a4a, fresh: 0xe8d0a8 };
/** construction-site layout (m, site space, +z toward the river) */
export const WORKS = {
  /** the ramp's foot and head (x, y, z): carriers walk it */
  rampFoot: [-4.6, 0, 6.5] as V3,
  rampHead: [-4.6, 5.4, -1.6] as V3,
  /** where the masons dress blocks, where the levers rock a block */
  masons: [[3.2, 0, 5.0], [5.6, 0, 4.2], [7.6, 0, 6.2]] as V3[],
  lever: [-0.6, 0, 8.4] as V3,
  /** the scaffold's platform (a worker stands on it) */
  deck: [4.5, 3.1, -1.0] as V3,
  pylon: { x: 0, z: -4.2, hx: 9, hz: 2.6 },
};
/** the pylon going up: courses of sandstone blocks stepping down from the centre, unfinished, blocks waiting */
export function pylonWorks(seed = 0): NM {
  const b = new B('pylonWorks' + seed, 1 / 7);
  const rng = new RNG(700 + seed);
  const { x: px, z: pz, hx, hz } = WORKS.pylon;
  const course = 0.55;
  for (let c = 0; c < 13; c++) {
    const y = c * course;
    // the batter: each course steps in; the build height falls away to either end
    const inset = c * 0.08;
    const reach = hx - inset - Math.max(0, c - 6) * 1.2;
    for (let xb = -reach; xb < reach - 0.3; ) {
      const w = rng.range(0.9, 1.7);
      const missing = c >= 9 && rng.chance(0.35);
      if (!missing)
        b.slab([px + xb + w / 2, y + course / 2, pz], [w / 2 - 0.02, course / 2 - 0.02, hz - inset], 0, (x, yy, z) => {
          const s = hash3(x >> 2, c, z >> 3);
          return jit(s < 0.2 ? SANDSTONE.hi : s > 0.85 ? SANDSTONE.shade : SANDSTONE.base, x, yy, z, 0.03);
        }, 0.07, c * 31 + Math.round(xb * 10));
      xb += w;
    }
  }
  // the gateway passage through the middle, its lintel not yet set
  for (let y = 0; y < 4.4; y += 1 / 7) for (let x = -1.4; x <= 1.4; x += 1 / 7) for (let z = -hz - 0.2; z <= hz + 0.2; z += 1 / 7) b.m.del(Math.round((px + x) * 7), Math.round(y * 7), Math.round((pz + z) * 7));
  // blocks waiting on the ground, one half-dressed with its guide lines
  for (let k = 0; k < 6; k++) {
    const x = 1.5 + rng.range(0, 8), z = 2.5 + rng.range(0, 5);
    b.slab([x, 0.3, z], [rng.range(0.5, 0.75), 0.3, rng.range(0.35, 0.5)], rng.range(-0.4, 0.4), (xx, y, zz) => jit(y === 5 && (xx & 7) === 0 ? 0xa82a1e : SANDSTONE.fresh, xx, y, zz, 0.03), 0.25, k * 17);
  }
  return b.out([0, 0, 0]);
}
/** the mud-brick construction ramp up the pylon's flank, timber ties laid in its courses */
export function worksRamp(): NM {
  const b = new B('worksRamp', 1 / 10);
  const [fx, , fz] = WORKS.rampFoot, [, hy, hz2] = WORKS.rampHead;
  const len = fz - hz2;
  for (let z = hz2; z <= fz; z += 0.1) {
    const t = (fz - z) / len;
    const top = hy * t;
    for (let x = -1.8; x <= 1.8; x += 0.1)
      for (let y = 0; y <= top + 0.05; y += 0.1) {
        const side = Math.abs(x) > 1.6 - y * 0.08;
        if (side && Math.abs(x) > 1.8 - y * 0.08) continue;
        const i = Math.round((fx + x) * 10), j = Math.round(y * 10), k = Math.round(z * 10);
        const tie = Math.round(z * 10) % 14 === 0 && Math.abs(y - top) < 0.12;
        const c = tie ? WOOD.shade : (j % 2 === 0 || (i + (j >> 1) * 2) % 4 === 0) ? MUD.shade : hash3(i, j, k) < 0.4 ? MUD.hi : MUD.base;
        b.m.set(i, j, k, jit(c, i, j, k));
      }
  }
  return b.out([0, 0, 0]);
}
/** the scaffold: poles lashed into a frame against the pylon face, a plank deck */
export function worksScaffold(): NM {
  const b = new B('worksScaffold', 1 / 16);
  const [dx, dy, dz] = WORKS.deck;
  const wood = (x: number, y: number, z: number) => jit(((y >> 2) & 3) === 0 ? WOOD.shade : WOOD.hi, x, y, z);
  for (const sx of [-2.6, 0, 2.6])
    for (const sz of [-0.5, 0.6]) b.cap([dx + sx, 0, dz + sz], [dx + sx + 0.05, dy + 2.2, dz + sz - 0.05], 0.05, 0.04, wood);
  for (const y of [1.2, dy, dy + 1.6]) {
    b.cap([dx - 2.7, y, dz + 0.6], [dx + 2.7, y + 0.04, dz + 0.6], 0.04, 0.04, wood);
    b.cap([dx - 2.7, y, dz - 0.5], [dx + 2.7, y + 0.04, dz - 0.5], 0.04, 0.04, wood);
    for (const sx of [-2.6, 0, 2.6]) b.cord([[dx + sx - 0.06, y - 0.05, dz + 0.62], [dx + sx + 0.06, y + 0.06, dz + 0.66], [dx + sx + 0.05, y - 0.06, dz + 0.58]], 0.02, ROPE.a, ROPE.b);
  }
  for (let k = 0; k < 5; k++) b.slab([dx - 2.4 + k * 1.2, dy + 0.06, dz], [0.58, 0.03, 0.55], (k - 2) * 0.03, (x, y, z) => jit((x & 7) === 0 ? WOOD.shade : WOOD.base, x, y, z), 0.05, k);
  b.cap([dx - 2.6, 0.2, dz + 0.6], [dx + 2.6, dy, dz + 0.6], 0.035, 0.035, wood);
  return b.out([0, 0, 0]);
}

// ====================================================================== the haul
const GRAN2 = { base: 0x7a6a66, hi: 0x948480, shade: 0x5e504e, pink: 0xa48478 };
/** the sledge (runners curled up at the front, cross beams), origin centre at ground, +z forward */
export function sledge(): NM {
  const b = new B('sledge', 1 / 16);
  for (const sx of [-0.75, 0.75]) b.tube([[sx, 0.12, -2.2], [sx, 0.12, 1.6], [sx, 0.25, 2.1], [sx, 0.6, 2.35]], () => 0.12, (x, y, z) => jit(((z >> 2) & 1) ? WOOD.base : WOOD.shade, x, y, z));
  for (let k = 0; k < 7; k++) b.slab([0, 0.3, -1.9 + k * 0.6], [1.0, 0.07, 0.11], 0, (x, y, z) => jit(WOOD.hi, x, y, z), 0.05, k);
  // tow bars and lashings forward
  for (const sx of [-0.75, 0.75]) b.cord([[sx, 0.5, 2.3], [sx * 0.6, 0.45, 2.6], [sx * 0.4, 0.4, 2.8]], 0.035, ROPE.a, ROPE.b);
  return b.out([0, 0, 0]);
}
/** a rough-hewn colossus (4.4 m): the king's form blocked out of granite, nemes and arms just emerging, quarry marks */
export function roughColossus(): NM {
  const b = new B('roughColossus', 1 / 14);
  const nz = new Noise(4401);
  const stone = (x: number, y: number, z: number) => {
    const n = nz.n3(x * 0.12, y * 0.12, z * 0.12);
    const chisel = ((x + y * 3) % 5 === 0 && hash3(x, y, z) < 0.5) ? 0.9 : 1;
    return mulRGB(jit(n > 0.35 ? GRAN2.hi : n < -0.3 ? GRAN2.shade : hash3(x, y, z) < 0.12 ? GRAN2.pink : GRAN2.base, x, y, z, 0.05), chisel);
  };
  // lying-in-place plinth, legs block (striding), torso, shoulders, nemes headdress, the face only roughed
  b.slab([0, 0.25, 0], [0.7, 0.25, 1.0], 0, stone, 0.3);
  b.slab([0, 1.3, 0.05], [0.46, 0.85, 0.42], 0, stone, 0.5, 1);
  b.cap([0, 2.2, 0], [0, 3.1, 0], 0.5, 0.56, stone);
  b.ell([0, 3.2, 0], [0.74, 0.3, 0.42], stone);
  for (const sx of [-1, 1]) b.cap([sx * 0.62, 3.15, 0], [sx * 0.55, 2.2, 0.06], 0.17, 0.15, stone);
  b.ell([0, 3.75, 0.02], [0.36, 0.42, 0.34], stone);
  for (const sx of [-1, 1]) b.slab([sx * 0.34, 3.4, 0.05], [0.07, 0.36, 0.18], 0, stone, 0.3, sx + 3);
  b.ell([0, 3.78, 0.3], [0.13, 0.16, 0.08], stone);
  // the guide grid painted in red ochre over the blocked-out front
  for (let y = 0.6; y < 4.0; y += 0.5) b.slab([0, y, 0.47], [0.44, 0.012, 0.01], 0, 0xa83a26, 0);
  // padding and lashings binding it to the sledge
  for (const z of [-0.6, 0.55]) b.cord([[-0.75, 0.55, z], [-0.72, 1.0, z], [0, 1.25, z + 0.03], [0.72, 1.0, z], [0.75, 0.55, z]], 0.04, ROPE.a, ROPE.b);
  return b.out([0, 0, 0]);
}
/** the two tow ropes run forward from the sledge, laid out along the ground, crew hold them */
export function towRopes(len = 22): NM {
  const b = new B('towRopes', 1 / 20);
  for (const sx of [-0.55, 0.55]) {
    const pts: V3[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22, z = 2.8 + t * len;
      // up from the tow bars to the haulers' hands, a slight sag between them
      pts.push([sx + sx * t * 1.2, i === 0 ? 0.45 : 1.02 - 0.035 * Math.abs(Math.sin(t * Math.PI * 5.5)), z]);
    }
    b.cord(pts, 0.03, ROPE.a, ROPE.b);
  }
  return b.out([0, 0, 0]);
}

// ====================================================================== linen, debris
/** a linen sheet spread to dry (2.2 x 1.4 m), rumpled, a darker damp edge */
export function linenSheet(seed = 0): NM {
  const b = new B('linen' + seed, 1 / 30);
  const nz = new Noise(300 + seed);
  for (let x = -1.1; x <= 1.1; x += 1 / 30)
    for (let z = -0.7; z <= 0.7; z += 1 / 30) {
      const y = 0.04 + Math.max(0, nz.n2(x * 2.1, z * 2.1)) * 0.12 + 0.03 * Math.sin(x * 9 + z * 4);
      const i = Math.round(x * 30), j = Math.round(y * 30), k = Math.round(z * 30);
      const edge = Math.abs(x) > 1.04 || Math.abs(z) > 0.64;
      b.m.set(i, j, k, jit(edge ? 0xd8d0b8 : ((i + k) & 1) ? 0xf2ecdc : 0xeae2d0, i, j, k, 0.02));
    }
  return b.out([0, 0, 0]);
}
export function lotusPad(): NM {
  const b = new B('lotus', 1 / 24);
  for (let x = -0.38; x <= 0.38; x += 1 / 24)
    for (let z = -0.38; z <= 0.38; z += 1 / 24) {
      const d = Math.hypot(x, z), a = Math.atan2(z, x);
      if (d > 0.38 || (Math.abs(a) < 0.16 && d > 0.05)) continue;
      const i = Math.round(x * 24), k = Math.round(z * 24);
      const vein = Math.abs(Math.sin(a * 6)) < 0.12 && d > 0.08;
      b.m.set(i, d > 0.34 ? 1 : 0, k, vein ? 0x6aa848 : d > 0.34 ? 0x2c6a2a : mix(0x3f8a38, 0x58a040, hash3(i, 0, k) * 0.6));
    }
  // the blue lotus of the Nile: pointed petals, sky-blue to white, a gold heart
  for (let ring = 0; ring < 3; ring++) {
    const np = 7 + ring * 2;
    for (let p = 0; p < np; p++) {
      const a = (p / np) * Math.PI * 2 + ring * 0.37;
      b.tube([[0.06, 0.03, 0.02], [Math.cos(a) * (0.1 - ring * 0.02), 0.08 + ring * 0.04, Math.sin(a) * (0.1 - ring * 0.02)], [Math.cos(a) * (0.16 - ring * 0.04), 0.16 + ring * 0.05, Math.sin(a) * (0.16 - ring * 0.04)]], (t) => 0.022 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.1)), (x, y, z, t) => (t > 0.75 ? 0xf4f6ff : ring === 2 ? 0xc8d8f8 : mix(0x6a8ad8, 0x9ab4f0, t)));
    }
  }
  b.ell([0.06, 0.06, 0.02], [0.035, 0.03, 0.035], 0xf0c040);
  return b.out([0, 0, 0]);
}
export function palmLog(): NM {
  const b = new B('palmLog', 1 / 18);
  // a date-palm trunk: the diamond scars of the old frond bases, a frayed broken end
  b.tube([[0, 0, -1.4], [0.03, 0.02, 0], [0, 0, 1.4]], (t) => 0.2 - t * 0.04, (x, y, z) => {
    const scar = ((Math.round(z / 3) + (Math.atan2(y, x) * 4) | 0) & 1) === 0;
    return jit(scar ? 0x6a4e30 : 0x8a6a44, x, y, z, 0.07);
  });
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    b.cap([Math.cos(a) * 0.1, Math.sin(a) * 0.1, 1.4], [Math.cos(a) * 0.16, Math.sin(a) * 0.16, 1.6 + hash3(k, 1, 2) * 0.12], 0.025, 0.012, 0xc8a670);
  }
  return b.out([0, 0, 0]);
}
export function papyrusRaft(): NM {
  const b = new B('papyrusRaft', 1 / 20);
  for (let s = -3; s <= 3; s++) {
    const x = s * 0.11;
    b.tube([[x, 0.02 + Math.abs(s) * 0.01, -1.0], [x, 0, 0], [x, 0.06, 1.0]], (t) => 0.06 * (1 - Math.abs(t - 0.5) * 0.6), (xx, y, z) => ((z & 7) === 0 ? REED.band : jit(hash3(xx, y, z >> 2) < 0.4 ? REED.b : REED.a, xx, y, z)));
  }
  // a few cut heads still on it, splayed
  for (let k = 0; k < 4; k++) b.cap([k * 0.08 - 0.12, 0.08, 1.0], [k * 0.12 - 0.2, 0.12, 1.3], 0.02, 0.05, 0x7a9a3a);
  return b.out([0, 0, 0]);
}

/** the brick makers' mud pit: wet Nile mud trodden in a shallow pit, straw strewn in, a raised lip */
export function mudPit(): NM {
  const b = new B('mudPit', 1 / 16);
  const nz = new Noise(5150);
  for (let x = -1.9; x <= 1.9; x += 1 / 16)
    for (let z = -1.9; z <= 1.9; z += 1 / 16) {
      const d = Math.hypot(x, z) / (1.75 + 0.12 * nz.n2(x * 1.3, z * 1.3));
      if (d > 1) continue;
      const lip = d > 0.82;
      const y = lip ? 0.1 + (1 - Math.abs(d - 0.9) * 8) * 0.08 : 0.03 + nz.n2(x * 3, z * 3) * 0.02;
      const i = Math.round(x * 16), k = Math.round(z * 16), jj = Math.round(y * 16);
      const straw = !lip && hash3(i, 1, k) < 0.05;
      for (let yy = 0; yy <= jj; yy++) b.m.set(i, yy, k, jit(straw ? BRICK.straw : lip ? MUD.base : hash3(i, yy, k) < 0.5 ? 0x4a3422 : 0x5a3e28, i, yy, k, 0.04));
    }
  return b.out([0, 0, 0]);
}
