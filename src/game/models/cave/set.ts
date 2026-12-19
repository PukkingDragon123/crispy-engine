// The Glass Hollow's hand-placed set pieces (world/CaveGen.ts places them): the architecture that makes
// the cave read as a built, lived-in place instead of a noise field. Sculpted on the SDF kit
// (enemies/sdf.ts) and painted in planes; the big pieces wear the big-block pixel skin (world/BlockSkin):
// rock-cut limestone carries the sunken-relief hieroglyph layer (PX.HIERO), timber the plank layer,
// strata the natural sandstone bedding, mud-brick the adobe layer. The small ones (offerings, the
// lantern, the roots) keep fine voxels and their painted colour.
//  - tombDoor: a rock-cut tomb portal: battered jambs and lintel inscribed in columns, a torus moulding,
//    a cavetto cornice with the winged sun, the doorway sealed by a breached mud-brick blocking wall
//    stamped with necropolis seals, a worn threshold, a cornice block fallen at its foot;
//  - fallenColumn: a papyrus-bundle column snapped off at its stump, two shaft pieces and a drum
//    lying where they fell, the open papyrus capital on its side with its abacus, sand drifted round;
//  - rootCurtain: roots from the desert above pouring out of a soil clot in the vault, branching and
//    kinking down, fine rootlets at the tips, clods caught in them;
//  - shrineNiche + shrineOfferings: a niche cut into a rock spur, an inscribed frame and cornice,
//    a star-painted ceiling, an offering table; a black-bronze Bastet, oil lamps, jars, loaves, figs,
//    lotus flowers and scarab amulets;
//  - mineSet + mineLantern: a goblin-hewn timber set (battered legs on mudsills, a cap log, lagging
//    over it and behind the legs, knee braces, a lashed split leg, a boardwalk), a tin lantern;
//  - poolRim: a rimstone dam round a still pool, a scalloped crest, terraced micro-dams down its apron;
//  - strataStack: wall-foot buttresses of stacked bedding slabs (soft layers undercut, chipped edges,
//    sand on the treads) in tall pillar, wide bench and leaning variants;
//  - rubblePile: a spill of angular blocks and spalls off the walls, sand drifted into it;
//  - talus: a heap of chipped scree at a wall foot (or, variant 2, a lone fallen stone) bedded in sand;
//  - ledgeLip: a bedding ledge's broken front edge, jutting out of the wall over a riser (top at y = 0,
//    the wall behind, -Z).
// Origins: tombDoor / shrine* / mineSet / fallenColumn / strataStack / rubblePile / poolRim / talus sit on the
// ground (y = 0); tombDoor and shrineNiche face +Z with the wall behind (-Z); poolRim is centred on the
// pool; rootCurtain and mineLantern hang from their origin (-Y). All are built with pivot [0, 0, 0], so
// a model's metre coordinates are its local space.
import { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { Sc, VF, mix, mulRGB, hash3, noise } from '../enemies/real/rk';
import { R5 } from '../enemies/critterKit';
import { type F, type V, type Ramp, rast, ellF, capF, boxF, smin, tone, tex, frac, clamp, facets, carve, cross, nrm } from '../enemies/sdf';
import { chainF, wetGlints } from './kit';
import { PX } from '../../world/PixelTex';

export type SetModel = { model: VoxelModel; voxelSize: number; layerOf?: (rgb: number) => number | undefined };

// ------------------------------------------------------------------ palettes
const ROCK_A = R5(0xd8b084, 0xc0946a, 0xa07650, 0x7e5a3c, 0x563c28); // warm sandstone band (the walls' own strata)
const ROCK_B = R5(0xbc8c62, 0xa0704c, 0x82583a, 0x64422c, 0x422c1e); // the darker, redder band between
const DUST = R5(0xe2c898, 0xcaae7e, 0xac9064, 0x88704c, 0x5c4a34); // sand on the treads
const LIME = R5(0xe8dcc0, 0xd4c6a6, 0xbca88a, 0x9a876c, 0x6e604c); // dressed limestone
const GLY = R5(0xe4d6b6, 0xd0be9c, 0xb8a282, 0x958064, 0x6a5a46); // inscribed faces (PX.HIERO)
const MUDB = R5(0xa88a6a, 0x8e7254, 0x765c42, 0x5c4632, 0x3e2e22); // mud-brick blocking
const WOOD = R5(0xb48c62, 0x98724c, 0x7a5a3a, 0x5c4229, 0x3c2a1a);
const ROOT = R5(0xbca482, 0x9c8462, 0x7e6648, 0x5e4a34, 0x3e3024);
const SOIL = R5(0x7a6450, 0x60503e, 0x4a3c30, 0x362c24, 0x241e1a);
const FLOW = R5(0xf2e6cc, 0xdccdb0, 0xbcab8c, 0x8e7e64, 0x5a4e3e); // wet flowstone
const BRONZE = R5(0x5a5660, 0x3e3c46, 0x2c2a32, 0x201e24, 0x141218); // black bronze
const CLAY = R5(0xd89a6a, 0xbc7c50, 0x9c623e, 0x7a4a2e, 0x52301e);
const TIN = R5(0x9a948c, 0x7a756e, 0x5c5852, 0x423f3b, 0x2a2826);
const LAPIS = 0x3a62a6, OCHRE = 0xb4553c, MALACH = 0x3e8a70, GOLDP = 0xd2a24a, SEAL = 0x5a3e2a;
const FLAME = 0xffc46a, FLAME_CORE = 0xfff0c0, GLOWF = VF.SOLID | VF.EMISSIVE | VF.GLOW;
const DARK = 0x0e0b0a;

const cols = (r: Ramp) => [r.hi, r.lt, r.base, r.sh, r.dk];
/** a colour -> texture layer table (layer + 1; 0 keeps the exact colour) for BlockSkin.layerOf */
function layers(pairs: [Ramp | number[], number][]) {
  const m = new Map<number, number>();
  for (const [r, l] of pairs) for (const c of Array.isArray(r) ? r : cols(r)) m.set(c & 0xffffff, l);
  return (rgb: number) => m.get(rgb & 0xffffff);
}
const memo = new Map<string, SetModel>();
const once = (key: string, f: () => SetModel) => {
  let v = memo.get(key);
  if (!v) memo.set(key, (v = f()));
  return v;
};

// ------------------------------------------------------------------ shape kit
/** a slab: a superellipse prism (chunky, flat-faced, rounded vertical edges) */
function slabF(c: V, hy: number, rx: number, rz: number, yaw = 0, e = 4, round = 0.1, tilt: [number, number] = [0, 0]): F {
  const cs = Math.cos(yaw), sn = Math.sin(yaw), rm = Math.min(rx, rz);
  // the slab's box: far from it that distance stands in (a lower bound, cheap next to the pow()s)
  const ex = Math.abs(cs) * rx + Math.abs(sn) * rz, ez = Math.abs(sn) * rx + Math.abs(cs) * rz, ey = hy + Math.abs(tilt[0]) * rx + Math.abs(tilt[1]) * rz;
  return (x, y, z) => {
    const bx = Math.abs(x - c[0]) - ex, by = Math.abs(y - c[1]) - ey, bz = Math.abs(z - c[2]) - ez;
    if (bx > 0.3 || by > 0.3 || bz > 0.3) return Math.hypot(Math.max(bx, 0), Math.max(by, 0), Math.max(bz, 0));
    const px = x - c[0], pz = z - c[2];
    const u = px * cs - pz * sn, v = px * sn + pz * cs;
    const k = Math.pow(Math.pow(Math.abs(u) / rx, e) + Math.pow(Math.abs(v) / rz, e), 1 / e);
    const dxz = (k - 1) * rm + round;
    const dy = Math.abs(y - c[1] - u * tilt[0] - v * tilt[1]) - hy + round;
    return Math.hypot(Math.max(dxz, 0), Math.max(dy, 0)) + Math.min(Math.max(dxz, dy), 0) - round;
  };
}
type Beam = { f: F; loc: (x: number, y: number, z: number) => V; L: number; box: [V, V] };
/** a squared timber / block along a -> b: half width w (horizontal), half height h, rounded r */
function beam(a: V, b: V, w: number, h: number, r = 0.03): Beam {
  const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
  const L = Math.hypot(ax, ay, az) || 1e-6;
  const u: V = [ax / L, ay / L, az / L];
  const sd: V = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : nrm(cross([0, 1, 0], u));
  const vv = cross(u, sd);
  const m: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const loc = (x: number, y: number, z: number): V => {
    const px = x - m[0], py = y - m[1], pz = z - m[2];
    return [px * u[0] + py * u[1] + pz * u[2], px * sd[0] + py * sd[1] + pz * sd[2], px * vv[0] + py * vv[1] + pz * vv[2]];
  };
  // a box round the timber: far from it the distance to the box stands in (a lower bound, so the
  // rasteriser's culling and inside tests stay exact while most samples skip the real field)
  const e = Math.hypot(w, h);
  const lo = [0, 1, 2].map((i) => Math.min(a[i], b[i]) - e) as V, hi = [0, 1, 2].map((i) => Math.max(a[i], b[i]) + e) as V;
  const f: F = (x, y, z) => {
    const bx = Math.max(lo[0] - x, x - hi[0], 0), by = Math.max(lo[1] - y, y - hi[1], 0), bz = Math.max(lo[2] - z, z - hi[2], 0);
    if (bx > 0.15 || by > 0.15 || bz > 0.15) return Math.hypot(bx, by, bz);
    const [pu, ps, pv] = loc(x, y, z);
    const qu = Math.abs(pu) - L / 2 + r, qs = Math.abs(ps) - w + r, qv = Math.abs(pv) - h + r;
    return Math.hypot(Math.max(qu, 0), Math.max(qs, 0), Math.max(qv, 0)) + Math.min(Math.max(qu, qs, qv), 0) - r;
  };
  return { f, loc, L, box: [lo, hi] };
}
/** chipped edges and fractures over a body: a facet network carved a voxel deep near the surface */
function chipped(f: F, cell: number, vs: number, depth = 0.8): F {
  return (x, y, z) => {
    const d = f(x, y, z);
    if (d > vs * 3 || d < -vs * 3) return d;
    const [fd, id] = facets(x, y, z, cell);
    return d + (fd < vs * 0.6 ? vs * depth : 0) + (id < 0.22 ? vs * 0.5 : 0);
  };
}
/** a rounded box's distance at a point already relative to its centre (no closure per sample) */
function boxD(px: number, py: number, pz: number, hx: number, hy: number, hz: number, r: number) {
  const qx = Math.abs(px) - hx + r, qy = Math.abs(py) - hy + r, qz = Math.abs(pz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
/** a lit / shaded painted plane with bedding laminae and a dust crust on the up faces */
function rockPaint(r: Ramp, vs: number, seed: number) {
  return (x: number, y: number, z: number, n: V) => {
    if (n[1] > 0.66) return tone(DUST, n, 0.1);
    const c = tone(r, n, 0.08);
    const lam = frac(y / (vs * 5) + noise.n2(x * 0.7 + seed, z * 0.7) * 0.35);
    return lam < 0.2 ? tex(r, c, 1) : c;
  };
}

// ================================================================== the tomb doorway
/**
 * A rock-cut tomb portal (about 10.8 m wide, 8 m tall). Front faces +Z at z = 0 (the dressed cliff
 * face), the rock runs back to z = -2.6; the threshold and steps stand out in front to z = 1.5.
 */
export function tombDoor(): SetModel {
  return once('tomb', () => {
    const vs = 1 / 8;
    const s = new Sc(new VoxelModel('cave_tomb_door'), vs);
    const W = 5.4, H = 8.0;
    // the cliff it is cut into: a rough block whose outline wanders, dressed flat round the portal
    const rockF: F = (x, y, z) => {
      const a = Math.atan2(y - 3.6, x * 0.75);
      const rim = 1 + 0.07 * Math.sin(a * 3 + 1.3) + 0.05 * Math.sin(a * 7 + 0.4);
      const d = boxD(x, y - H / 2, z + 1.3, W * rim, (H / 2) * rim, 1.3, 0.5);
      const dressed = Math.abs(x) < 3.5 && y < 6.9;
      return dressed ? d : d + 0.16 * noise.n3(x * 1.1, y * 1.1, z * 1.1) + 0.06 * noise.n3(x * 3, y * 3, z * 3);
    };
    // battered jambs (narrowing upward), the lintel across them
    const jambF = (sx: number): F => (x, y, z) => {
      const hw = 0.56 - 0.07 * clamp(y / 4.6, 0, 1);
      const cx = sx * (1.74 + 0.07 * clamp(y / 4.6, 0, 1));
      return boxD(x - cx, y - 2.3, z - 0.18, hw, 2.3, 0.2, 0.03);
    };
    const lintelF = boxF([0, 5.02, 0.2], [2.42, 0.44, 0.22], 0.03);
    // the torus roll framing it: up the outer edges and across under the cornice
    const tor = [capF([-2.42, 0, 0.36], [-2.42, 5.5, 0.36], 0.1, 0.1), capF([2.42, 0, 0.36], [2.42, 5.5, 0.36], 0.1, 0.1), capF([-2.42, 5.5, 0.36], [2.42, 5.5, 0.36], 0.1, 0.1)];
    const torusF: F = (x, y, z) => Math.min(tor[0](x, y, z), tor[1](x, y, z), tor[2](x, y, z));
    // the cavetto cornice: a concave throat flaring forward, an abacus slab on top; its right end broken off
    const cornFront = (y: number) => 0.3 + 0.7 * Math.pow(clamp((y - 5.55) / 0.8, 0, 1), 1.7);
    const brk = (x: number, y: number) => x > 2.25 + 0.3 * (y - 5.55) + 0.12 * Math.sin(y * 9);
    const corniceF: F = (x, y, z) => {
      const t = clamp((y - 5.55) / 0.8, 0, 1);
      const hw = 2.78 + 0.26 * t;
      const body = Math.max(Math.abs(x) - hw, z - cornFront(y), -z - 0.6, Math.abs(y - 5.95) - 0.4);
      const abac = boxD(x, y - 6.47, z - 0.3, 3.08, 0.13, 0.72, 0.03);
      const d = Math.min(body, abac);
      return brk(x, y) ? Math.max(d, 2.25 + 0.3 * (y - 5.55) - x) : d;
    };
    // the winged sun on the throat: a disc and two long wings in low relief
    const wingY = (x: number) => 5.92 + 0.1 * Math.abs(x) - 0.02 * x * x;
    const sunF: F = (x, y, z) => {
      const disc = Math.hypot(x, (y - 5.96) * 1.05) - 0.26;
      const ax = Math.abs(x);
      const wing = ax < 0.25 || ax > 2.2 ? 9 : Math.abs(y - wingY(x)) - (0.21 * (1 - (ax - 0.25) / 2.3) + 0.05);
      const relief = z - (cornFront(y) + 0.07);
      return Math.max(Math.min(disc, wing), relief, -z + cornFront(y) - 0.2, Math.abs(y - 5.95) - 0.4);
    };
    // the door's dark recess and the breached blocking wall at its back
    const openF: F = (x, y, z) => Math.max(Math.abs(x) - 1.16, y - 4.55, -y + 0.28, -z - 1.25);
    const blockF = boxF([0, 2.4, -1.4], [1.3, 2.3, 0.16], 0.02);
    const breachF: F = (x, y) => Math.hypot((x + 0.42) / 0.62, (y - 3.45) / 0.58) - 1 + 0.18 * noise.n2(x * 5, y * 5);
    // threshold slab, front step (cracked off at one end), the fallen cornice block, sand
    const sillF = boxF([0, 0.15, -0.25], [2.3, 0.15, 0.95], 0.03);
    const stepF: F = (x, y, z) => Math.max(boxD(x + 0.1, y - 0.07, z - 1.05, 1.55, 0.08, 0.38, 0.02), x - 1.2 + (z - 1.05) * 0.8);
    const fallenF = slabF([3.75, 0.42, 1.55], 0.42, 0.75, 0.5, 0.5, 5, 0.05, [0.12, 0.08]);
    const sandF: F = (x, y, z) => Math.min(ellF([-3.1, -0.1, 0.8], [1.9, 0.55, 1.2])(x, y, z), ellF([4.3, -0.15, 0.6], [1.2, 0.4, 0.9])(x, y, z));
    const solid: F = (x, y, z) => {
      let d = Math.min(rockF(x, y, z), jambF(-1)(x, y, z), jambF(1)(x, y, z), lintelF(x, y, z), torusF(x, y, z), corniceF(x, y, z), sunF(x, y, z));
      d = Math.max(d, -openF(x, y, z));
      d = Math.min(d, Math.max(blockF(x, y, z), -breachF(x, y, z)), sillF(x, y, z), stepF(x, y, z), fallenF(x, y, z), sandF(x, y, z));
      return Math.max(d, -y);
    };
    const jamb = (x: number, y: number, z: number) => Math.min(jambF(-1)(x, y, z), jambF(1)(x, y, z), lintelF(x, y, z)) < vs * 0.8;
    rast(s, [[-W - 0.6, 0, -2.7], [W + 0.6, H + 0.6, 2.2]], solid, (x, y, z, n) => {
      if (sandF(x, y, z) < vs * 0.5 && rockF(x, y, z) > 0) return tone(DUST, n, 0.15);
      if (fallenF(x, y, z) < vs * 0.6) {
        // a cornice fragment: dressed faces, a strip of its painted leaves
        if (n[2] > 0.5 && y > 0.5) return frac((x + 0.1) / 0.375) < 0.5 ? mix(LAPIS, LIME.base, 0.55) : mix(OCHRE, LIME.base, 0.5);
        return tone(LIME, n, 0.05);
      }
      // the blocking wall: mud bricks in courses, a plaster skin stamped with oval seals, a dark breach
      if (blockF(x, y, z) < vs * 0.7 && z > -1.6) {
        if (breachF(x, y, z) < 0.25) return tex(MUDB, tone(MUDB, n), 3);
        const row = Math.floor(y / 0.28), bx = frac((x + (row & 1) * 0.2) / 0.4);
        const plaster = noise.n2(x * 1.6, y * 1.6) > -0.1;
        if (plaster) {
          const sx = frac(x / 0.62 + 0.3) - 0.5, sy = frac(y / 0.7) - 0.5;
          if (Math.hypot(sx * 1.5, sy * 2.2) < 0.18 && hash3(Math.floor(x / 0.62 + 0.3), Math.floor(y / 0.7), 5) < 0.45) return SEAL;
          return tone(LIME, n, -0.15);
        }
        if (frac(y / 0.28) < 0.14 || bx < 0.08) return MUDB.dk;
        return tone(MUDB, n);
      }
      // inside the breach: the dark of the sealed tomb
      if (z < -1.45 && breachF(x, y, z) < 0.15 && Math.abs(x) < 1.2) return DARK;
      if (torusF(x, y, z) < vs * 0.7) {
        // the torus roll is bound with a painted spiral ribbon
        const along = Math.abs(x) > 2.3 ? y : x;
        const k = Math.floor((along + (Math.abs(x) > 2.3 ? 0 : z)) / 0.16) % 3;
        const fade = noise.n2(x * 2, y * 2) > 0.2 ? 0.25 : 0.62;
        return mix([LAPIS, OCHRE, GOLDP][(k + 3) % 3], LIME.lt, fade);
      }
      if (corniceF(x, y, z) < vs * 0.7 || sunF(x, y, z) < vs * 0.7) {
        if (sunF(x, y, z) < vs * 0.7 && corniceF(x, y, z) > -vs * 0.5) {
          // the winged sun: a gilt disc, wings in three rows of feathers
          if (Math.hypot(x, y - 5.96) < 0.27) return n[2] > 0.6 ? GOLDP : mulRGB(GOLDP, 0.8);
          const row = Math.floor((y - wingY(x) + 0.26) / 0.14);
          const fade = noise.n2(x * 1.5, y * 3) > 0.15 ? 0.5 : 0.2;
          return mix([LAPIS, OCHRE, MALACH, LAPIS][clamp(row, 0, 3)], LIME.base, fade);
        }
        if (y > 6.32) return tone(LIME, n, 0.05);
        // the cavetto's painted palm leaves: rounded tongues in blue, red and green, faded and flaking
        const u = (x + 3.2) / 0.375, k = Math.floor(u), fu = frac(u) - 0.5;
        const t = clamp((y - 5.55) / 0.8, 0, 1);
        const tongue = Math.abs(fu) < 0.38 - 0.1 * (1 - t) && !(t > 0.82 && Math.hypot(fu, (t - 0.82) * 2.4) > 0.38);
        if (!tongue) return LIME.sh;
        const flake = noise.n2(x * 2.4, y * 4) > 0.3;
        return flake ? tone(LIME, n, 0.1) : mix([LAPIS, OCHRE, MALACH][k % 3], LIME.base, 0.35);
      }
      // the inscribed jambs, lintel and door reveals
      if (jamb(x, y, z) || (openF(x, y, z) > -vs * 1.2 && openF(x, y, z) < vs * 1.4 && z < 0.1 && z > -1.25 && y > 0.3)) {
        if (n[1] > 0.7) return tone(LIME, n, 0.1);
        // a few glyphs still hold their gold leaf: they glint across the hall
        if (n[2] > 0.6 && z > 0.3 && hash3(Math.floor(x / vs), Math.floor(y / vs), 11) < 0.016) return GOLDP;
        const c = tone(GLY, n, 0.06);
        // a chipped corner, a crack down the right jamb
        if (x > 1.5 && x < 2.0 && Math.abs(x - 1.75 - 0.08 * Math.sin(y * 3) - y * 0.03) < vs * 0.6 && y < 3.4) return GLY.dk;
        return c;
      }
      if (sillF(x, y, z) < vs * 0.6 || stepF(x, y, z) < vs * 0.6) {
        // the threshold, worn hollow in the middle
        if (n[1] > 0.7) return Math.abs(x) < 0.7 && z > -0.9 ? LIME.hi : LIME.lt;
        return tone(LIME, n, -0.05);
      }
      // the dressed cliff face round the portal, then raw rock
      const dressed = Math.abs(x) < 3.5 && y < 6.9 && n[2] > 0.6 && z > -0.2;
      if (dressed) return tone(LIME, n, -0.1);
      return rockPaint(Math.floor(y / 1.3) % 2 ? ROCK_B : ROCK_A, vs, 3)(x, y, z, n);
    }, (c) => (c === GOLDP ? VF.EMISSIVE : 0));
    // the worn threshold: a shallow hollow trodden into the middle
    carve(s, [[-0.8, 0.2, -1], [0.8, 0.4, 0.6]], (x, y) => y - 0.26 - 0.06 * (Math.abs(x) / 0.8) ** 2);
    wetGlints(s, 0.004, 0xfff4e0, 3, (_x, y) => y * vs < 1);
    return { model: s.m, voxelSize: vs, layerOf: layers([[GLY, PX.HIERO + 1], [LIME, PX.BRICK + 1], [ROCK_A, PX.ROCK + 1], [ROCK_B, PX.ROCK + 1], [DUST, PX.SAND + 1], [MUDB, PX.ADOBE + 1], [[DARK, SEAL, GOLDP], 0]]) };
  });
}

// ================================================================== the fallen column
/** the lobed papyrus-bundle section: radius at angle a (8 stalks) */
const lobeR = (R: number, a: number) => R * (1 - 0.075 * Math.pow(1 - Math.abs(Math.cos(a * 4)), 1.6));
/**
 * A papyrus column toppled across the floor: its stump on a round base at the origin, two shaft pieces
 * and a drum lying along +X, the capital on its side at the far end (about 10.5 m end to end).
 */
export function fallenColumn(): SetModel {
  return once('column', () => {
    const vs = 1 / 10;
    const s = new Sc(new VoxelModel('cave_fallen_column'), vs);
    const R = 0.7;
    // a shaft piece between a and b with jagged broken ends
    const piece = (a: V, b: V, jagA: number, jagB: number, seed: number) => {
      const bm = beam(a, b, 1, 1);
      return { bm, f: ((x, y, z) => {
        const [u, sd, v] = bm.loc(x, y, z);
        const ang = Math.atan2(v, sd);
        const rr = lobeR(R, ang + seed);
        const dR = Math.hypot(sd, v) - rr;
        const e0 = -u - bm.L / 2 + jagA * (0.5 + 0.5 * noise.n2(ang * 1.7 + seed, seed)) + 0.06 * noise.n2(sd * 6, v * 6 + seed);
        const e1 = u - bm.L / 2 + jagB * (0.5 + 0.5 * noise.n2(ang * 1.9 - seed, seed + 3)) + 0.06 * noise.n2(sd * 6 + 2, v * 6);
        return Math.max(dR, e0, e1);
      }) as F };
    };
    const base = (x: number, y: number, z: number) => Math.max(Math.hypot(x, z) - 1.12 + 0.04 * noise.n2(Math.atan2(z, x) * 3, 1) , Math.abs(y - 0.16) - 0.16);
    const stump: F = (x, y, z) => {
      const a = Math.atan2(z, x);
      const top = 2.5 + 0.38 * Math.sin(a * 2 + 1) + 0.16 * noise.n2(a * 3, 4);
      const foot = 1 + 0.12 * Math.exp(-(((y - 0.45) / 0.3) ** 2));
      return Math.max(Math.hypot(x, z) - lobeR(R, a) * foot, y - top, 0.3 - y);
    };
    const pA = piece([1.0, R * 0.98, 0.25], [4.7, R * 0.94, 0.95], 0.5, 0.35, 1.1);
    const pB = piece([5.15, R * 0.93, 1.25], [6.3, R * 0.95, 2.05], 0.25, 0.3, 2.3);
    // the capital: a bell flaring from the neck (5 tied bands) to an open umbel, its abacus on the end
    const capA: V = [7.15, 0.98, 0.9], capB: V = [8.55, 1.12, 0.35];
    const cb = beam(capA, capB, 1, 1);
    const capF2: F = (x, y, z) => {
      const [u, sd, v] = cb.loc(x, y, z);
      const t = clamp(u / cb.L + 0.5, 0, 1);
      const r = (0.56 + 0.62 * Math.pow(t, 1.5)) * (1 - 0.05 * Math.pow(1 - Math.abs(Math.cos(Math.atan2(v, sd) * 6)), 2) * t);
      return Math.max(Math.hypot(sd, v) - r, Math.abs(u) - cb.L / 2);
    };
    const abacus = beam([8.55, 1.12, 0.35], [8.95, 1.16, 0.19], 0.52, 0.52, 0.04);
    const sand: F = (x, y, z) => Math.min(ellF([4.2, -0.05, 1.5], [2.2, 0.48, 0.9], [0, 0.35, 0])(x, y, z), ellF([0.1, -0.1, -0.9], [1.6, 0.5, 0.9])(x, y, z), ellF([8.4, -0.1, 1.2], [1.4, 0.45, 1.0])(x, y, z));
    const chips: F[] = [0, 1, 2, 3, 4, 5].map((k) => slabF([1.4 + k * 1.3 + hash3(k, 1, 2) * 0.6, 0.12, -0.8 + hash3(k, 2, 3) * 3.4], 0.12, 0.22 + hash3(k, 3, 4) * 0.18, 0.16 + hash3(k, 4, 5) * 0.12, hash3(k, 5, 6) * 3, 3, 0.03, [0.2, 0.1]));
    const parts: F[] = [base, stump, pA.f, pB.f, capF2, abacus.f, sand, ...chips];
    const all: F = (x, y, z) => {
      let d = Infinity;
      for (const p of parts) d = Math.min(d, p(x, y, z));
      return Math.max(d, -y);
    };
    rast(s, [[-1.4, 0, -2], [9.6, 2.9, 3.4]], all, (x, y, z, n) => {
      if (sand(x, y, z) < vs * 0.5 && Math.min(stump(x, y, z), pA.f(x, y, z), pB.f(x, y, z), capF2(x, y, z)) > 0) return tone(DUST, n, 0.15);
      if (abacus.f(x, y, z) < vs * 0.6) return tone(LIME, n);
      if (capF2(x, y, z) < vs * 0.6) {
        const [u, sd, v] = cb.loc(x, y, z);
        const t = clamp(u / cb.L + 0.5, 0, 1);
        if (t < 0.22) {
          // the neck: five tied bands, painted
          const k = Math.floor(t / 0.044);
          return mix([LAPIS, GOLDP, OCHRE, GOLDP, LAPIS][clamp(k, 0, 4)], LIME.base, 0.35);
        }
        // sepals: long pointed leaves up the bell, outlined, their green and blue mostly gone
        const a = Math.atan2(v, sd), k = Math.floor((a + Math.PI) / (Math.PI / 6));
        const fa = frac((a + Math.PI) / (Math.PI / 6)) - 0.5;
        const leaf = Math.abs(fa) < 0.42 * (1 - (t - 0.22) / 0.9);
        if (!leaf) return tex(LIME, tone(LIME, n), 1);
        return noise.n2(sd * 4 + k, t * 6) > 0.05 ? mix(k % 2 ? MALACH : LAPIS, LIME.base, 0.45) : tone(LIME, n);
      }
      if (base(x, y, z) < vs * 0.6) return n[1] > 0.6 ? LIME.lt : tone(LIME, n, -0.05);
      for (const c of chips) if (c(x, y, z) < vs * 0.6) return tone(LIME, n, -0.1);
      // the broken faces are raw (unweathered, paler); the shaft is inscribed
      const broken = (stump(x, y, z) < vs * 0.6 && n[1] > 0.5 && y > 1.8) || ((pA.f(x, y, z) < vs * 0.6 || pB.f(x, y, z) < vs * 0.6) && Math.abs(n[1]) < 0.8 && (() => {
        const bm = pA.f(x, y, z) < vs * 0.6 ? pA.bm : pB.bm;
        return Math.abs(bm.loc(x, y, z)[0]) > bm.L / 2 - 0.2;
      })());
      if (broken) return n[1] > 0.3 ? LIME.hi : LIME.lt;
      // binding bands round the shaft every so often, the rest inscribed stone
      if (stump(x, y, z) < vs * 0.6 && y > 1.7 && y < 1.95) return mix(OCHRE, LIME.base, 0.4);
      return tone(GLY, n, 0.04);
    });
    return { model: s.m, voxelSize: vs, layerOf: layers([[GLY, PX.HIERO + 1], [LIME, PX.BRICK + 1], [DUST, PX.SAND + 1]]) };
  });
}

// ================================================================== root curtains
/** roots of the desert's thorn trees, hanging out of the vault from a clot of soil (origin = attachment) */
export function rootCurtain(variant: number): SetModel {
  const v = variant % 3;
  return once('roots' + v, () => {
    const vs = 1 / 12;
    const s = new Sc(new VoxelModel(`cave_roots_${v}`), vs);
    const seed = v * 17 + 5;
    const n = [16, 20, 12][v];
    const Lmax = [5.2, 7.6, 3.8][v];
    const Wc = [1.7, 2.2, 1.2][v];
    // the soil clot and the rock lip it squeezes out of
    const clot: F = (x, y, z) => smin(smin(ellF([0, -0.25, 0], [Wc + 0.3, 0.5, 0.8])(x, y, z), ellF([Wc * 0.45, -0.45, 0.25], [0.8, 0.42, 0.55])(x, y, z), 0.25), ellF([-Wc * 0.5, -0.4, -0.2], [0.7, 0.38, 0.5])(x, y, z), 0.25) + 0.08 * noise.n3(x * 3 + seed, y * 3, z * 3);
    rast(s, [[-Wc - 0.8, -1.1, -1.2], [Wc + 0.8, 0.2, 1.2]], (x, y, z) => Math.max(clot(x, y, z), y), (x, y, z, nn) => {
      const c = tone(SOIL, nn, 0.05);
      return noise.n3(x * 4, y * 4, z * 4) > 0.45 ? tex(SOIL, c, 1) : hash3(Math.floor(x * 12), Math.floor(y * 12), Math.floor(z * 12)) < 0.04 ? ROCK_A.sh : c;
    });
    const roots: { J: V[]; R: number[]; L: number }[] = [];
    const grow = (p0: V, dir: V, L: number, r0: number, sd: number, depth: number) => {
      const J: V[] = [p0], R: number[] = [r0];
      let p = p0, d = nrm(dir), len = 0;
      const seg = 0.45;
      while (len < L) {
        const t = len / L;
        // gravity pulls it down, it wanders and kinks now and then
        const kink = hash3(sd, J.length, 3) < 0.18 ? 0.55 : 0.18;
        d = nrm([d[0] + (hash3(sd, J.length, 1) - 0.5) * kink, d[1] - 0.35, d[2] + (hash3(sd, J.length, 2) - 0.5) * kink]);
        p = [p[0] + d[0] * seg, p[1] + d[1] * seg, p[2] + d[2] * seg];
        len += seg;
        J.push(p);
        R.push(Math.max(vs * 0.55, r0 * Math.pow(1 - t, 0.8)));
        if (depth < 2 && hash3(sd, J.length, 7) < (depth ? 0.08 : 0.14) && t > 0.15 && t < 0.75 && L - len > 0.6) {
          const a = hash3(sd, J.length, 8) * Math.PI * 2;
          grow(p, [Math.cos(a), -0.6, Math.sin(a)], (L - len) * (0.35 + hash3(sd, J.length, 9) * 0.3), R[R.length - 1] * 0.6, sd * 7 + J.length, depth + 1);
        }
      }
      roots.push({ J, R, L });
    };
    for (let k = 0; k < n; k++) {
      // along the crack: a curtain, longest and thickest in the middle
      const u = ((k + 0.5) / n) * 2 - 1 + (hash3(k, seed, 1) - 0.5) * 0.12;
      const mid = 1 - Math.abs(u) * 0.55;
      const p0: V = [u * Wc, -0.5 - hash3(k, seed, 6) * 0.2, (hash3(k, seed, 2) - 0.5) * 0.9];
      grow(p0, [u * 0.3, -1, p0[2] * 0.4], Lmax * mid * (0.5 + hash3(k, seed, 3) * 0.5), (0.1 + hash3(k, seed, 4) * 0.07) * (0.75 + mid * 0.35), seed * 31 + k, 0);
    }
    for (const r of roots) {
      if (r.J.length < 2) continue;
      const ch = chainF(r.J, r.R, 0.02, 1.0);
      let lo: V = [9, 9, 9], hi: V = [-9, -9, -9];
      for (const j of r.J) {
        lo = [Math.min(lo[0], j[0]), Math.min(lo[1], j[1]), Math.min(lo[2], j[2])];
        hi = [Math.max(hi[0], j[0]), Math.max(hi[1], j[1]), Math.max(hi[2], j[2])];
      }
      const pad = 0.2;
      rast(s, [[lo[0] - pad, lo[1] - pad, lo[2] - pad], [hi[0] + pad, hi[1] + pad, hi[2] + pad]], ch.f, (x, y, z, nn) => {
        const [, along] = ch.at(x, y, z);
        const t = along / r.L;
        // bark with lengthwise striations, paling to fresh pink-cream tips
        if (t > 0.86) return mix(ROOT.hi, 0xe8d6bc, 0.5);
        const c = tone(ROOT, nn, 0.04);
        const st = Math.sin(Math.atan2(z, x) * 9 + along * 0.8);
        return st > 0.6 ? tex(ROOT, c, 1) : t > 0.65 ? tex(ROOT, c, 2) : c;
      });
      // fine rootlets fraying off the tip, a clod caught in the strands
      const tip = r.J[r.J.length - 1];
      for (let k = 0; k < 3; k++) {
        const a = hash3(k, tip[0] * 10, 4) * Math.PI * 2;
        const e: V = [tip[0] + Math.cos(a) * 0.25, tip[1] - 0.18 - hash3(k, tip[2] * 10, 5) * 0.25, tip[2] + Math.sin(a) * 0.25];
        rast(s, [[Math.min(tip[0], e[0]) - 0.1, e[1] - 0.1, Math.min(tip[2], e[2]) - 0.1], [Math.max(tip[0], e[0]) + 0.1, tip[1] + 0.1, Math.max(tip[2], e[2]) + 0.1]], capF(tip, e, vs * 0.45, vs * 0.4), () => 0xe0cdb0);
      }
      if (hash3(r.J.length, r.L * 10, 11) < 0.3 && r.J.length > 4) {
        const c = r.J[Math.floor(r.J.length * 0.5)];
        rast(s, [[c[0] - 0.2, c[1] - 0.2, c[2] - 0.2], [c[0] + 0.2, c[1] + 0.2, c[2] + 0.2]], ellF(c, [0.13, 0.1, 0.12]), (_x, _y, _z, nn) => tone(SOIL, nn));
      }
    }
    wetGlints(s, 0.01, 0xfff2dc, seed, (_x, y) => y * vs < -1.5);
    return { model: s.m, voxelSize: vs };
  });
}

// ================================================================== the shrine
const NICHE = { w: 0.78, y0: 1.0, y1: 2.95, d: 0.95 };
/** a niche cut into a rock spur, an inscribed frame and cornice, an offering table (front +Z, z = 0) */
export function shrineNiche(): SetModel {
  return once('shrine', () => {
    const vs = 1 / 10;
    const s = new Sc(new VoxelModel('cave_shrine_niche'), vs);
    const spur: F = (x, y, z) => {
      const a = Math.atan2(y - 2.1, x);
      const rim = 1 + 0.08 * Math.sin(a * 3 + 2) + 0.05 * Math.sin(a * 6);
      const d = boxD(x, y - 2.2, z + 0.95, 2.2 * rim, 2.25 * rim, 0.95, 0.45);
      const dressed = Math.abs(x) < 1.42 && y < 3.85;
      return dressed ? d : d + 0.12 * noise.n3(x * 1.4, y * 1.4, z * 1.4);
    };
    const frameF = boxF([0, 2.0, 0.08], [1.28, 1.42, 0.1], 0.02);
    const cornF: F = (x, y, z) => {
      const t = clamp((y - 3.42) / 0.36, 0, 1);
      const body = Math.max(Math.abs(x) - 1.36 - 0.1 * t, z - (0.18 + 0.36 * Math.pow(t, 1.7)), -z - 0.3, Math.abs(y - 3.6) - 0.18);
      return Math.min(body, boxD(x, y - 3.85, z - 0.2, 1.5, 0.07, 0.38, 0.02));
    };
    const nicheF: F = (x, y, z) => {
      const arch = y - NICHE.y1 + 0.25 * (1 - (x / NICHE.w) ** 2);
      return Math.max(Math.abs(x) - NICHE.w, -y + NICHE.y0, arch, -z - NICHE.d);
    };
    const altar = boxF([0, 0.37, 0.55], [0.85, 0.37, 0.38], 0.03);
    const hetep = boxF([0, 0.8, 0.55], [0.95, 0.06, 0.46], 0.02);
    const spout = boxF([0, 0.82, 1.0], [0.12, 0.1, 0.12], 0.02);
    const sand: F = (x, y, z) => Math.min(ellF([1.6, -0.1, 0.5], [1.1, 0.45, 0.8])(x, y, z), ellF([-1.7, -0.1, 0.3], [0.9, 0.35, 0.7])(x, y, z), ellF([0.3, 4.4, -0.6], [1.4, 0.35, 0.6])(x, y, z));
    const all: F = (x, y, z) => Math.max(Math.min(Math.max(Math.min(spur(x, y, z), frameF(x, y, z), cornF(x, y, z)), -nicheF(x, y, z)), altar(x, y, z), Math.max(hetep(x, y, z), -Math.max(Math.abs(x) - 0.06, -y + 0.84, Math.abs(z - 0.75) - 0.3)), spout(x, y, z), sand(x, y, z)), -y);
    rast(s, [[-2.8, 0, -2], [2.8, 4.9, 1.4]], all, (x, y, z, n) => {
      if (sand(x, y, z) < vs * 0.5 && spur(x, y, z) > -vs) return tone(DUST, n, 0.15);
      const inNiche = Math.abs(x) < NICHE.w + vs && y > NICHE.y0 - vs && y < NICHE.y1 + vs && z < 0.05 && z > -NICHE.d - vs;
      if (inNiche) {
        // the niche's ceiling painted as the night sky: gold stars on blue; walls plastered pale
        if (n[1] < -0.5) return hash3(Math.floor(x / vs), Math.floor(z / vs), 3) < 0.12 ? GOLDP : mix(LAPIS, 0x1a2a50, 0.3);
        if (n[1] > 0.5) return LIME.lt;
        return tone(LIME, n, -0.05);
      }
      if (cornF(x, y, z) < vs * 0.6) {
        if (y > 3.77) return tone(LIME, n, 0.05);
        const u = (x + 1.6) / 0.3, k = Math.floor(u), fu = frac(u) - 0.5;
        return Math.abs(fu) < 0.32 ? mix([LAPIS, OCHRE, MALACH][k % 3], LIME.base, 0.45) : LIME.sh;
      }
      if (altar(x, y, z) < vs * 0.6 || hetep(x, y, z) < vs * 0.6 || spout(x, y, z) < vs * 0.6) return n[1] > 0.6 ? tone(LIME, n, 0.1) : tone(GLY, n, 0.03);
      if (frameF(x, y, z) < vs * 0.6) return n[2] > 0.5 ? tone(GLY, n, 0.06) : tone(LIME, n);
      const dressed = Math.abs(x) < 1.42 && y < 3.85 && n[2] > 0.6 && z > -0.15;
      if (dressed) return tone(LIME, n, -0.1);
      return rockPaint(Math.floor(y / 1.1) % 2 ? ROCK_A : ROCK_B, vs, 7)(x, y, z, n);
    });
    return { model: s.m, voxelSize: vs, layerOf: layers([[GLY, PX.HIERO + 1], [LIME, PX.BRICK + 1], [ROCK_A, PX.ROCK + 1], [ROCK_B, PX.ROCK + 1], [DUST, PX.SAND + 1], [[GOLDP], 0]]) };
  });
}
/** the offerings in and before the niche (same frame as shrineNiche); the lamp flames are at `flames` */
export function shrineOfferings(): SetModel & { flames: V[] } {
  return once('offer', () => {
    const vs = 1 / 28;
    const s = new Sc(new VoxelModel('cave_shrine_offerings'), vs);
    const flames: V[] = [];
    const put = (f: F, box: [V, V], paint: (x: number, y: number, z: number, n: V) => number, fl = 0) => rast(s, box, f, paint, fl);
    const around = (c: V, r: number, h: number): [V, V] => [[c[0] - r, c[1] - 0.02, c[2] - r], [c[0] + r, c[1] + h, c[2] + r]];
    // Bastet: a seated cat in black bronze, gold collar and earring, on a little plinth
    const B: V = [0, NICHE.y0, -0.52];
    const cat: F = (x, y, z) => {
      const px = x - B[0], py = y - B[1], pz = z - B[2];
      const plinth = boxF([0, 0.03, 0.02], [0.15, 0.03, 0.2], 0.01)(px, py, pz);
      const haunch = ellF([0, 0.16, -0.04], [0.11, 0.11, 0.13])(px, py, pz);
      const chest = ellF([0, 0.29, 0.04], [0.075, 0.15, 0.08], [-0.25, 0, 0])(px, py, pz);
      const legs = Math.min(capF([0.035, 0.3, 0.09], [0.03, 0.07, 0.12], 0.024, 0.02)(px, py, pz), capF([-0.035, 0.3, 0.09], [-0.03, 0.07, 0.12], 0.024, 0.02)(px, py, pz));
      const paws = Math.min(ellF([0.032, 0.075, 0.135], [0.024, 0.018, 0.03])(px, py, pz), ellF([-0.032, 0.075, 0.135], [0.024, 0.018, 0.03])(px, py, pz));
      const head = ellF([0, 0.47, 0.06], [0.064, 0.058, 0.062])(px, py, pz);
      const muzzle = ellF([0, 0.445, 0.115], [0.032, 0.026, 0.03])(px, py, pz);
      const ears = Math.min(capF([0.035, 0.5, 0.05], [0.05, 0.58, 0.035], 0.022, 0.004)(px, py, pz), capF([-0.035, 0.5, 0.05], [-0.05, 0.58, 0.035], 0.022, 0.004)(px, py, pz));
      const tail = Math.min(capF([0.09, 0.08, -0.12], [0.13, 0.07, 0.02], 0.018, 0.016)(px, py, pz), capF([0.13, 0.07, 0.02], [0.07, 0.07, 0.15], 0.016, 0.012)(px, py, pz));
      return Math.min(plinth, smin(smin(haunch, chest, 0.05), Math.min(legs, paws), 0.02), smin(head, muzzle, 0.02), ears, tail);
    };
    put(cat, [[B[0] - 0.2, B[1], B[2] - 0.25], [B[0] + 0.2, B[1] + 0.62, B[2] + 0.25]], (x, y, z, n) => {
      const py = y - B[1];
      if (py < 0.06) return tone(LIME, n);
      if (py > 0.33 && py < 0.355 && z - B[2] > -0.02) return GOLDP; // the collar
      if (Math.abs(Math.abs(x - B[0]) - 0.05) < 0.012 && Math.abs(py - 0.53) < 0.012) return GOLDP; // earring
      return tone(BRONZE, n, 0.1);
    }, 0);
    // oil lamps: pinched clay saucers, a flame at the spout
    const lamp = (c: V, rot: number) => {
      const dx = Math.cos(rot), dz = Math.sin(rot);
      const f: F = (x, y, z) => Math.max(smin(ellF([c[0], c[1] + 0.025, c[2]], [0.065, 0.03, 0.055])(x, y, z), ellF([c[0] + dx * 0.065, c[1] + 0.03, c[2] + dz * 0.065], [0.03, 0.018, 0.026])(x, y, z), 0.02), -(y - c[1]), -(ellF([c[0], c[1] + 0.06, c[2]], [0.05, 0.03, 0.042])(x, y, z)));
      put(f, around(c, 0.12, 0.08), (_x, y, _z, n) => (y > c[1] + 0.045 ? CLAY.sh : tone(CLAY, n)));
      const fc: V = [c[0] + dx * 0.085, c[1] + 0.07, c[2] + dz * 0.085];
      put(capF([fc[0], fc[1] - 0.02, fc[2]], [fc[0], fc[1] + 0.05, fc[2]], 0.016, 0.002), around(fc, 0.04, 0.09), (_x, y) => (y < fc[1] + 0.005 ? FLAME_CORE : FLAME), GLOWF);
      flames.push(fc);
    };
    lamp([0.5, NICHE.y0, -0.32], 1.9);
    lamp([-0.5, NICHE.y0, -0.3], 1.2);
    lamp([0.62, 0.86, 0.85], 1.6);
    lamp([-0.66, 0.86, 0.8], 1.5);
    // jars: shouldered amphorae with a rolled rim, one cracked and leaning
    const jar = (c: V, h: number, lean: number) => {
      const f: F = (x, y, z) => {
        const t = clamp((y - c[1]) / h, 0, 1);
        const px = x - c[0] - lean * (y - c[1]), pz = z - c[2];
        const r = 0.035 + 0.08 * Math.sin(Math.pow(t, 0.75) * Math.PI) * (t < 0.85 ? 1 : 0.4) + (t > 0.9 ? 0.012 : 0);
        return Math.max(Math.hypot(px, pz) - r * (h / 0.3), y - c[1] - h, c[1] - y);
      };
      put(f, around(c, 0.2, h + 0.02), (_x, y, _z, n) => {
        const t = (y - c[1]) / h;
        if (t > 0.5 && t < 0.56) return OCHRE;
        if (t > 0.6 && t < 0.63) return SOIL.dk;
        return tone(CLAY, n, 0.05);
      });
    };
    jar([0.3, NICHE.y0, -0.72], 0.32, 0);
    jar([-0.32, NICHE.y0, -0.7], 0.26, 0.15);
    jar([1.05, 0.0, 0.85], 0.42, 0);
    // loaves and a bowl of figs on the table, lotus flowers laid across it, scarab amulets
    for (const [lx, lz] of [[-0.28, 0.42], [-0.08, 0.62]]) {
      const c: V = [lx, 0.86, lz];
      put(ellF([c[0], c[1] + 0.05, c[2]], [0.075, 0.07, 0.075]), around(c, 0.1, 0.14), (_x, y, _z, n) => (y > c[1] + 0.09 ? CLAY.hi : tone(CLAY, n, 0.25)));
    }
    const bowl: V = [0.32, 0.86, 0.5];
    put((x, y, z) => Math.max(ellF([bowl[0], bowl[1] + 0.06, bowl[2]], [0.13, 0.07, 0.13])(x, y, z), y - bowl[1] - 0.075, -(ellF([bowl[0], bowl[1] + 0.08, bowl[2]], [0.11, 0.06, 0.11])(x, y, z))), around(bowl, 0.15, 0.1), (_x, _y, _z, n) => tone(BRONZE, n, 0.25));
    for (let k = 0; k < 6; k++) {
      const c: V = [bowl[0] + Math.cos(k * 1.1) * 0.06 * (k % 3 ? 1 : 0.2), bowl[1] + 0.075 + (k > 3 ? 0.03 : 0), bowl[2] + Math.sin(k * 1.1) * 0.06 * (k % 3 ? 1 : 0.2)];
      put(ellF(c, [0.034, 0.03, 0.034]), around(c, 0.05, 0.05), (_x, y, _z, n) => (y > c[1] + 0.02 ? 0x8a5a72 : tone(R5(0x9a6480, 0x7a4c64, 0x5e3a4e, 0x48283a, 0x301a26), n)));
    }
    for (let k = 0; k < 2; k++) {
      // a lotus: a long stem and an open flower of pointed petals
      const a: V = [-0.6 + k * 0.5, 0.875, 0.95 - k * 0.15], b: V = [a[0] + 0.32, 0.875, a[2] - 0.22];
      put(capF(a, b, 0.012, 0.012), [[Math.min(a[0], b[0]) - 0.03, 0.85, Math.min(a[2], b[2]) - 0.03], [Math.max(a[0], b[0]) + 0.03, 0.9, Math.max(a[2], b[2]) + 0.03]], () => MALACH);
      for (let p = 0; p < 6; p++) {
        const ang = (p / 6) * Math.PI * 2;
        const tip: V = [a[0] - 0.02 + Math.cos(ang) * 0.06, 0.9 + (p % 2) * 0.02, a[2] + Math.sin(ang) * 0.05];
        put(capF([a[0] - 0.02, 0.885, a[2]], tip, 0.018, 0.004), [[a[0] - 0.12, 0.86, a[2] - 0.1], [a[0] + 0.08, 0.95, a[2] + 0.1]], () => (p % 2 ? 0xdce8f4 : 0x8ab0dc));
      }
    }
    for (let k = 0; k < 5; k++) {
      const c: V = [-0.75 + k * 0.38 + hash3(k, 1, 2) * 0.1, k < 3 ? 0.86 : 0.0, k < 3 ? 0.25 + hash3(k, 3, 4) * 0.5 : 1.15 + hash3(k, 5, 6) * 0.3];
      put((x, y, z) => Math.max(ellF([c[0], c[1], c[2]], [0.03, 0.022, 0.04])(x, y, z), c[1] - y), around(c, 0.05, 0.04), (_x, y, _z, n) => (y > c[1] + 0.014 ? 0x8ae0d0 : tone(R5(0x7ad8c4, 0x4ab8a4, 0x2e9482, 0x1e6e60, 0x124a40), n)));
    }
    return { model: s.m, voxelSize: vs, flames };
  }) as SetModel & { flames: V[] };
}

// ================================================================== the mine timbers
/**
 * A goblin-hewn timber set across a mine drift (the drift runs along Z): battered legs on mudsills, a
 * cap log, lagging over the cap and behind the legs, a boardwalk between. variant 0 carries knee braces
 * and the lantern hook (at `hook`), 1 a split leg lashed with rope, 2 sags with missing boards.
 */
export function mineSet(variant: number): SetModel & { hook: V } {
  const v = variant % 3;
  return once('mine' + v, () => {
    const vs = 1 / 12;
    const s = new Sc(new VoxelModel(`cave_mine_set_${v}`), vs);
    const seed = v * 13 + 2;
    const H = 4.45, X0 = 2.2, X1 = 1.98;
    const parts: { b: Beam; kind: 'post' | 'cap' | 'board' | 'sill' | 'brace' | 'wedge' }[] = [];
    const add = (b: Beam, kind: (typeof parts)[number]['kind']) => parts.push({ b, kind });
    for (const sx of [-1, 1]) {
      add(beam([sx * X0, 0.05, 0], [sx * X1, H - 0.05, 0], 0.17, 0.16, 0.04), 'post');
      add(beam([sx * X0, 0.1, -0.75], [sx * X0, 0.1, 0.75], 0.18, 0.11, 0.03), 'sill');
      if (v === 0) add(beam([sx * (X1 + 0.06), H - 1.25, 0], [sx * (X1 - 1.05), H - 0.2, 0], 0.09, 0.09, 0.02), 'brace');
    }
    const sag = v === 2 ? 0.12 : 0.03;
    add(beam([-2.65, H + 0.17 - sag * 0.4, 0], [2.65, H + 0.17 + sag * 0.3, 0.04], 0.2, 0.2, 0.05), 'cap');
    // lagging over the cap (boards along the drift), a few missing or slumped
    for (let i = -9; i <= 9; i++) {
      const h = hash3(i, seed, 1);
      if (h < (v === 2 ? 0.22 : 0.08)) continue;
      const x = i * 0.27 + (hash3(i, seed, 2) - 0.5) * 0.05;
      const dip = Math.cos((x / 2.6) * 1.4) * sag * 1.4;
      const drop = h > 0.93 ? 0.25 : 0;
      add(beam([x, H + 0.41 - dip, -0.85], [x + (hash3(i, seed, 3) - 0.5) * 0.08, H + 0.41 - dip - drop, 0.85], 0.12, 0.035, 0.01), 'board');
    }
    // wedges driven between the cap and the boards
    for (const wx of [-1.3, 0.1, 1.5]) add(beam([wx, H + 0.39, -0.12], [wx + 0.05, H + 0.39, 0.16], 0.07, 0.03, 0.01), 'wedge');
    // side lagging behind the legs, holding the wall back
    for (const sx of [-1, 1])
      for (let k = 0; k < 13; k++) {
        if (hash3(k, sx + seed, 4) < 0.1) continue;
        const y = 0.25 + k * 0.32;
        const x = sx * (2.42 - (y / H) * 0.22);
        add(beam([x, y, -0.8 + (hash3(k, sx, 5) - 0.5) * 0.15], [x, y + (hash3(k, sx, 6) - 0.5) * 0.06, 0.8], 0.035, 0.14, 0.01), 'board');
      }
    // a boardwalk across the drift floor
    for (let k = -3; k <= 3; k++) {
      if (hash3(k, seed, 7) < (v === 2 ? 0.3 : 0.12)) continue;
      const z = k * 0.25;
      add(beam([-1.55 + hash3(k, seed, 8) * 0.2, 0.05, z], [1.5 - hash3(k, seed, 9) * 0.25, 0.05, z + (hash3(k, seed, 10) - 0.5) * 0.06], 0.11, 0.035, 0.01), 'board');
    }
    // each timber rasterised on its own (they only touch), its grain painted along its own axis
    const paint = (best: (typeof parts)[number], x: number, y: number, z: number, n: V) => {
      const [u, sd, vv] = best.b.loc(x, y, z);
      // the grain runs along each timber: long streaks, a dark check, end grain on the cut ends
      if (Math.abs(u) > best.b.L / 2 - vs * 1.2) return best.kind === 'board' ? WOOD.sh : tex(WOOD, tone(WOOD, n), 2);
      let c = tone(WOOD, n, best.kind === 'board' ? 0.05 : -0.05);
      const g = noise.n3(u * 0.5 + seed, sd * 9, vv * 9);
      if (g > 0.5) c = tex(WOOD, c, 1);
      else if (g < -0.55) c = tex(WOOD, c, 2);
      if ((best.kind === 'post' || best.kind === 'cap') && Math.abs(sd + 0.03 * Math.sin(u * 2 + seed)) < vs * 0.5 && hash3(Math.floor(u * 2), seed, 12) < 0.5) c = WOOD.dk;
      // a lashing of rope round the split leg
      if (v === 1 && best.kind === 'post' && x > 0 && y > 1.6 && y < 2.15) return frac((y + Math.atan2(z, x - 2.1) * 0.03) / 0.08) < 0.6 ? 0xb89a6a : 0x7a6444;
      return c;
    };
    for (const p of parts) {
      const [lo, hi] = p.b.box;
      rast(s, [[lo[0], Math.max(lo[1], 0), lo[2]], hi], (x, y, z) => Math.max(p.b.f(x, y, z), -y), (x, y, z, n) => paint(p, x, y, z, n));
    }
    // the split down the lashed leg (the rope holds it together across the middle)
    if (v === 1) carve(s, [[1.85, 1.0, -0.2], [2.4, 3.4, 0.2]], (_x, y, z) => (y > 1.55 && y < 2.2 ? 1 : Math.abs(z - 0.02 * Math.sin(y * 4)) - vs * 0.6));
    return { model: s.m, voxelSize: vs, hook: [0.62, H - 0.03, 0.24] as V };
  }) as SetModel & { hook: V };
}
/**
 * The drift's wooden wagonway (runs along Z, centred, `len` long): two hewn rails pegged to sleepers,
 * their tops polished pale by the wheels, a few sleepers rotted or gone, one rail length broken and
 * kicked askew at the far end.
 */
export function mineRails(len = 14.4): SetModel {
  return once('rails' + len, () => {
    const vs = 1 / 20;
    const s = new Sc(new VoxelModel('cave_mine_rails'), vs);
    const G = 0.48, L2 = len / 2;
    type P = { b: Beam; kind: 'rail' | 'sleeper'; rot?: boolean };
    const parts: P[] = [];
    for (let k = 0, z = -L2 + 0.3; z < L2 - 0.2; k++, z += 0.72 + (hash3(k, 3, 1) - 0.5) * 0.14) {
      const h = hash3(k, 3, 2);
      if (h < 0.1) continue;
      const half = 0.72 + (hash3(k, 3, 3) - 0.5) * 0.16;
      const skew = (hash3(k, 3, 4) - 0.5) * 0.08;
      parts.push({ b: beam([-half, 0.045, z - skew], [half, 0.045 + (hash3(k, 3, 5) - 0.5) * 0.02, z + skew], 0.075, 0.045, 0.012), kind: 'sleeper', rot: h > 0.88 });
    }
    for (const sx of [-1, 1])
      for (let z = -L2, k = 0; z < L2 - 0.3; k++) {
        const segL = 2.3 + hash3(k, sx, 6) * 0.5;
        const z1 = Math.min(L2, z + segL - 0.03);
        const broken = sx > 0 && z1 >= L2 - 0.01;
        if (broken) {
          // the last length snapped and kicked aside
          parts.push({ b: beam([sx * G + 0.05, 0.13, z + 0.05], [sx * G + 0.42, 0.06, z1 - 0.3], 0.055, 0.05, 0.012), kind: 'rail' });
        } else parts.push({ b: beam([sx * G, 0.135, z], [sx * G + (hash3(k, sx, 7) - 0.5) * 0.03, 0.135, z1], 0.055, 0.045, 0.012), kind: 'rail' });
        z = z1 + 0.03;
      }
    for (const p of parts) {
      const [lo, hi] = p.b.box;
      rast(s, [[lo[0], Math.max(lo[1], 0), lo[2]], hi], (x, y, z) => Math.max(p.b.f(x, y, z), -y), (x, y, z, n) => {
        const [u, sd, vv] = p.b.loc(x, y, z);
        if (Math.abs(u) > p.b.L / 2 - vs * 1.2) return WOOD.sh; // end grain
        if (p.kind === 'rail') {
          // the tread polished pale by the iron-shod wheels, the spike heads where it crosses a sleeper
          if (n[1] > 0.6) return frac(u / 0.72 + 0.31) < 0.05 && Math.abs(sd) < 0.02 ? 0x3a302a : frac(u * 3.1) < 0.5 ? WOOD.hi : WOOD.lt;
          return noise.n3(u * 0.6, sd * 9, vv * 9) > 0.45 ? tex(WOOD, tone(WOOD, n), 1) : tone(WOOD, n);
        }
        // sleepers: grey, weathered, the rotted ones dark and crumbling
        if (p.rot) return noise.n3(x * 6, y * 6, z * 6) > 0.1 ? WOOD.dk : WOOD.sh;
        const c = tone(WOOD, n, -0.08);
        return noise.n3(u * 0.8, sd * 12, vv * 12) > 0.5 ? tex(WOOD, c, 2) : c;
      });
    }
    return { model: s.m, voxelSize: vs };
  });
}
/** a tin lantern on a short chain (origin = the hook it hangs from; the flame at `flame`) */
export function mineLantern(): SetModel & { flame: V } {
  return once('lantern', () => {
    const vs = 1 / 40;
    const s = new Sc(new VoxelModel('cave_mine_lantern'), vs);
    // the chain: three links, alternating planes
    for (let k = 0; k < 3; k++) {
      const y = -0.01 - k * 0.06, o = k % 2 ? 0.012 : -0.012;
      rast(s, [[-0.04, y - 0.07, -0.04], [0.04, y + 0.01, 0.04]], (x, yy, z) => Math.min(capF([o, y, 0], [o, y - 0.05, 0], 0.006, 0.006)(x, yy, z), capF([-o, y - 0.01, 0], [-o, y - 0.04, 0], 0.006, 0.006)(x, yy, z)), () => TIN.dk, VF.SOLID | VF.METAL);
    }
    const top = -0.2;
    const glass = new Set<number>();
    const body: F = (x, y, z) => {
      const ring = Math.abs(Math.hypot(x, (y - top - 0.02) * 1.2) - 0.035) - 0.007 + Math.abs(z) * 0.8 - 0.004;
      const cone = Math.max(Math.hypot(x, z) - 0.09 * clamp((top - y) / 0.07, 0.15, 1), y - top, top - 0.075 - y);
      const posts = Math.min(...[0, 1, 2, 3].map((k) => capF([Math.cos(k * 1.571 + 0.785) * 0.075, top - 0.075, Math.sin(k * 1.571 + 0.785) * 0.075], [Math.cos(k * 1.571 + 0.785) * 0.075, top - 0.29, Math.sin(k * 1.571 + 0.785) * 0.075], 0.008, 0.008)(x, y, z)));
      const glass = Math.max(Math.hypot(x, z) - 0.064, y - top + 0.085, top - 0.285 - y);
      const base = Math.max(Math.hypot(x, z) - 0.085, Math.abs(y - top + 0.3) - 0.014);
      return Math.min(ring, cone, posts, glass, base);
    };
    rast(s, [[-0.11, top - 0.33, -0.11], [0.11, top + 0.07, 0.11]], body, (x, y, z, n) => {
      if (Math.hypot(x, z) < 0.066 && y < top - 0.08 && y > top - 0.29) {
        const core = Math.hypot(x, z) < 0.026 && y > top - 0.22 && y < top - 0.13;
        if (core) return FLAME_CORE;
        const g = mix(FLAME, 0xd88a3a, Math.round(clamp((top - 0.1 - y) / 0.2, 0, 1) * 3) / 7.5);
        glass.add(g);
        return g;
      }
      return tone(TIN, n, 0.05);
    }, (c) => (c === FLAME_CORE || glass.has(c) ? GLOWF : VF.SOLID | VF.METAL));
    return { model: s.m, voxelSize: vs, flame: [0, top - 0.18, 0] as V };
  }) as SetModel & { flame: V };
}

// ================================================================== the still pool's rim
/** a rimstone dam round a still pool of radius r (origin = pool centre on the ground); dips to y = -1.1 inside */
export function poolRim(r: number, seed = 0): SetModel {
  return once('pool' + r + '_' + seed, () => {
    const vs = 1 / 12;
    const s = new Sc(new VoxelModel('cave_pool_rim'), vs);
    // the dam's line wanders in lobes; the gour terraces outside it scallop in their own rhythm
    const Ra = (a: number) => r * (1 + 0.07 * Math.sin(a * 3 + 1 + seed) + 0.04 * Math.sin(a * 5 + 2) + 0.02 * Math.sin(a * 9 - seed));
    const crest = (a: number) => 0.42 + 0.05 * Math.sin(a * 2 + seed) + 0.02 * Math.sin(a * 7 + 1);
    const T = 3, STEP = 0.13;
    const Rk = (a: number, k: number) => Ra(a) + 0.3 + (k + 1) * 0.5 + 0.13 * Math.sin(a * (5 + k * 2) + seed + k * 1.7) + 0.05 * Math.sin(a * (11 + k * 3) - k);
    /** surface height and which part it is: -1 the main dam, 0..T-1 a terrace, T the foot */
    const surf = (rho: number, a: number): [number, number] => {
      const R = Ra(a), c = crest(a), dr = rho - R;
      if (dr < 0.24) {
        if (dr < -0.16) return [c - 0.06 - (-0.16 - dr) * 4.5, -1]; // the steep inner face down into the water
        return [c - 1.5 * (dr - 0.03) ** 2, -1]; // the rounded crest
      }
      for (let k = 0; k < T; k++) {
        const rk = Rk(a, k);
        if (rho < rk) {
          // a shallow gour pool, its rounded lip raised along the outer edge
          const u = rk - rho;
          return [c - STEP * (k + 1) + 0.075 * Math.exp(-(((u - 0.08) / 0.08) ** 2)) + (u > 0.3 ? -0.015 : 0), k];
        }
      }
      return [c - STEP * T - (rho - Rk(a, T - 1)) * 1.4, T];
    };
    const R0 = r * 1.15 + 2.4;
    rast(s, [[-R0, -1.15, -R0], [R0, 0.6, R0]], (x, y, z) => {
      const rho = Math.hypot(x, z), a = Math.atan2(z, x);
      const R = Ra(a);
      if (rho < R - 0.5) return 1;
      // solid down to the basin floor under the dam, down to the ground under the terraces
      return Math.max(y - surf(rho, a)[0], -1.1 - y, rho > R + 0.6 ? -y - 0.05 : -9);
    }, (x, y, z, n) => {
      const rho = Math.hypot(x, z), a = Math.atan2(z, x), R = Ra(a);
      if (y < -0.4 && rho < R) return tex(FLOW, tone(FLOW, n, -0.2), 1); // below the waterline: dark, wet
      const [h, part] = surf(rho, a);
      const up = n[1] > 0.45 && y > h - vs * 1.5;
      if (up) {
        if (part === -1) return rho > R - 0.12 && rho < R + 0.14 ? FLOW.hi : FLOW.lt; // the pale crest
        if (part < T) {
          const u = Rk(a, part) - rho;
          if (u < 0.17) return FLOW.hi; // each terrace's lip
          return noise.n2(x * 3, z * 3) > 0.1 ? tone(FLOW, n, -0.12) : FLOW.base; // damp gour floors
        }
        return tone(FLOW, n, -0.05);
      }
      // the faces: calcite laid down in thin layers, cream and ochre
      const band = frac(y / 0.05 + 0.25 * noise.n2(a * 3, y * 2));
      return band < 0.34 ? tone(FLOW, n, 0.08) : band < 0.6 ? mix(tone(FLOW, n), 0xb08a5c, 0.28) : tone(FLOW, n, -0.04);
    });
    wetGlints(s, 0.02, 0xffffff, seed + 3, (_x, y) => y * vs > -0.5);
    return { model: s.m, voxelSize: vs, layerOf: layers([[FLOW, 0]]) };
  });
}

// ================================================================== wall strata
/**
 * A buttress of stacked bedding slabs at a wall's foot: harder beds stand proud, the soft ones between
 * are undercut, edges chipped, sand lying on every tread. variant 0 a tall pillar (~8 m), 1 a wide bench
 * (~3 m), 2 a leaning stack (~5.5 m). The wall side is -Z.
 */
export function strataStack(variant: number): SetModel {
  const v = variant % 3;
  return once('strata' + v, () => {
    const vs = 1 / 6;
    const s = new Sc(new VoxelModel(`cave_strata_${v}`), vs);
    const seed = v * 19 + 4;
    const n = [7, 3, 5][v];
    const W = [2.0, 3.4, 2.4][v], D = [1.5, 1.9, 1.6][v];
    const slabs: { f: F; band: number }[] = [];
    let y = 0;
    for (let k = 0; k < n; k++) {
      const th = 0.6 + hash3(k, seed, 1) * 0.9 + (k === 0 ? 0.3 : 0);
      const soft = k % 2 === 1;
      const shrink = Math.pow(1 - (k / n) * 0.35, 1) * (soft ? 0.86 : 1);
      const lean = v === 2 ? k * 0.12 : 0;
      const c: V = [(hash3(k, seed, 2) - 0.5) * 0.3 + lean, y + th / 2, (hash3(k, seed, 3) - 0.5) * 0.25 - (soft ? 0.12 : 0)];
      const f = slabF(c, th / 2, W * shrink * (0.9 + hash3(k, seed, 4) * 0.2), D * shrink * (0.9 + hash3(k, seed, 5) * 0.2), (hash3(k, seed, 6) - 0.5) * 0.25, 2.3 + hash3(k, seed, 7) * 0.9, soft ? 0.22 : 0.14, [(hash3(k, seed, 8) - 0.5) * 0.06, 0.02]);
      slabs.push({ f: chipped(f, 0.55 + hash3(k, seed, 9) * 0.3, vs), band: k });
      y += th;
    }
    // a capstone split off the top of the pillar, resting skewed
    if (v === 0) slabs.push({ f: chipped(slabF([0.35, y + 0.35, 0.1], 0.35, W * 0.62, D * 0.7, 0.4, 3.5, 0.08, [0.12, -0.05]), 0.6, vs), band: n });
    const all: F = (x, yy, z) => {
      let d = Infinity;
      for (const sl of slabs) d = Math.min(d, sl.f(x, yy, z));
      return Math.max(d, -yy);
    };
    const top = y + 1.2;
    rast(s, [[-W - 0.8, 0, -D - 0.8], [W + 0.8 + (v === 2 ? n * 0.12 : 0), top, D + 0.8]], all, (x, yy, z, nn) => {
      let band = 0, bd = Infinity;
      for (const sl of slabs) {
        const d = sl.f(x, yy, z);
        if (d < bd) (bd = d), (band = sl.band);
      }
      // sand lies in a sheet on every tread (air above it), not in specks on the chipped faces
      if (nn[1] > 0.78 && all(x, yy + vs * 1.5, z) > 0 && noise.n2(x * 2.5, z * 2.5) > -0.2) return tone(DUST, nn, -0.1);
      const r = band % 2 ? ROCK_B : ROCK_A;
      if (nn[1] < -0.55) return r.dk; // the shadowed undercut
      return rockPaint(r, vs, seed)(x, yy, z, nn);
    });
    return { model: s.m, voxelSize: vs, layerOf: layers([[ROCK_A, PX.ROCK + 1], [ROCK_B, PX.ROCK + 1], [DUST, PX.SAND + 1]]) };
  });
}
/** a spill of angular blocks and spalls off the wall, sand drifted into the gaps (~2.6 m across) */
export function rubblePile(variant: number): SetModel {
  const v = variant % 2;
  return once('rubble' + v, () => {
    const vs = 1 / 8;
    const s = new Sc(new VoxelModel(`cave_rubble_${v}`), vs);
    const seed = v * 23 + 9;
    const blocks: F[] = [];
    const n = v ? 9 : 7;
    for (let k = 0; k < n; k++) {
      const a = hash3(k, seed, 1) * Math.PI * 2, d = Math.pow(hash3(k, seed, 2), 0.7) * 1.25;
      const sz = 0.22 + Math.pow(hash3(k, seed, 3), 2) * 0.55 * (1 - d / 2);
      const c: V = [Math.cos(a) * d, sz * 0.7 + (k < 2 ? 0 : hash3(k, seed, 4) * 0.25), Math.sin(a) * d * 0.7];
      blocks.push(chipped(slabF(c, sz * 0.7, sz * (1 + hash3(k, seed, 5) * 0.5), sz * (0.8 + hash3(k, seed, 6) * 0.4), hash3(k, seed, 7) * 3, 2.6 + hash3(k, seed, 8) * 2, 0.04, [(hash3(k, seed, 9) - 0.5) * 0.5, (hash3(k, seed, 10) - 0.5) * 0.4]), 0.4, vs, 0.6));
    }
    const sand = ellF([0.1, -0.15, 0], [1.7, 0.45, 1.2]);
    const all: F = (x, y, z) => {
      let d = sand(x, y, z);
      for (const b of blocks) d = Math.min(d, b(x, y, z));
      return Math.max(d, -y);
    };
    rast(s, [[-2.2, 0, -1.8], [2.2, 1.6, 1.8]], all, (x, y, z, n) => {
      if (sand(x, y, z) < vs * 0.5 && blocks.every((b) => b(x, y, z) > 0)) return tone(DUST, n, 0.15);
      if (n[1] > 0.45 && all(x, y + vs * 1.5, z) > 0) return tone(DUST, n, 0);
      const k = Math.floor(hash3(Math.floor(x * 1.5), Math.floor(z * 1.5), seed) * 2);
      return tone(k ? ROCK_A : ROCK_B, n, 0.05);
    });
    return { model: s.m, voxelSize: vs, layerOf: layers([[ROCK_A, PX.ROCK + 1], [ROCK_B, PX.ROCK + 1], [DUST, PX.SAND + 1]]) };
  });
}

// ================================================================== talus and ledge lips
const SCREE = R5(0xa8988a, 0x8c7c6c, 0x6e6052, 0x52483e, 0x342e28); // grey shale spalls among the sandstone
/**
 * Talus: what falls off a wall and lies at its foot or out on the floor: angular stones and thin spalls
 * (7 to 45 cm), chipped, grit in their lee. variant 0 a wall-foot heap (~1.6 m across), 1 a fan of spalls
 * (~2 m), 2 a lone stone with a chip or two beside it (~0.7 m). Fine voxels, painted (no skin).
 */
export function talus(variant: number): SetModel {
  const v = variant % 3;
  return once('talus' + v, () => {
    const vs = 1 / 12;
    const s = new Sc(new VoxelModel(`cave_talus_${v}`), vs);
    const seed = v * 29 + 13;
    const n = [8, 11, 3][v];
    const R = [0.8, 1.05, 0.3][v];
    const stones: F[] = [];
    for (let k = 0; k < n; k++) {
      const a = hash3(k, seed, 1) * Math.PI * 2, d = v === 2 && k === 0 ? 0 : Math.pow(hash3(k, seed, 2), 0.8) * R;
      const sz = v === 2 && k === 0 ? 0.22 : (0.07 + Math.pow(hash3(k, seed, 3), 1.6) * 0.2) * (1.15 - d / (R * 1.6));
      // most of a fan's pieces are thin spalls lying flat-ish
      const hy = v === 1 && k % 3 !== 0 ? sz * 0.3 : sz * (0.5 + hash3(k, seed, 4) * 0.25);
      const c: V = [Math.cos(a) * d, hy * 0.85, Math.sin(a) * d];
      const tilt: [number, number] = [(hash3(k, seed, 9) - 0.5) * 0.6, (hash3(k, seed, 10) - 0.5) * 0.5];
      stones.push(chipped(slabF(c, hy, sz * (1 + hash3(k, seed, 5) * 0.6), sz * (0.7 + hash3(k, seed, 6) * 0.5), hash3(k, seed, 7) * 3, 2.4 + hash3(k, seed, 8) * 2.4, 0.025, tilt), 0.22, vs, 0.7));
    }
    const sand = ellF([R * 0.15, -0.08, R * 0.2], [R * 0.95 + 0.15, v === 0 ? 0.22 : 0.13, R * 0.75 + 0.12]);
    const all: F = (x, y, z) => {
      let d = sand(x, y, z);
      for (const b of stones) d = Math.min(d, b(x, y, z));
      return Math.max(d, -y);
    };
    const E = R + 0.6;
    rast(s, [[-E, 0, -E], [E, 0.7, E]], all, (x, y, z, nn) => {
      if (sand(x, y, z) < vs * 0.5 && stones.every((b) => b(x, y, z) > 0)) return tone(DUST, nn, 0.12);
      if (nn[1] > 0.5 && all(x, y + vs * 1.5, z) > 0 && noise.n2(x * 6 + seed, z * 6) > 0.3) return tone(DUST, nn, 0);
      const k = Math.floor(hash3(Math.floor(x * 5 + 0.5), Math.floor(z * 5 + 0.5), seed) * 3);
      return tone(k === 0 ? ROCK_A : k === 1 ? ROCK_B : SCREE, nn, 0.05);
    });
    return { model: s.m, voxelSize: vs };
  });
}
/**
 * A lip of hard bed weathered out over the softer rock under it: an overhang along a wall's riser. Its top
 * is y = 0 (laid flush with the tread above the riser), its back buried in that tread (z down to -1.5) and
 * its front standing out over the face below (+Z, 0.6 to 1.4 m), broken into blocks that stand out unevenly,
 * the edge chipped, the underside in shade, grit on top. variant 0..2: about 3.2 / 4.4 / 2.6 m long.
 */
export function ledgeLip(variant: number): SetModel {
  const v = variant % 3;
  return once('lip' + v, () => {
    const vs = 1 / 8;
    const s = new Sc(new VoxelModel(`cave_lip_${v}`), vs);
    const seed = v * 37 + 5;
    const L = [3.2, 4.4, 2.6][v], T = [0.45, 0.55, 0.38][v], out = [1.1, 1.3, 0.9][v];
    const nP = [3, 4, 2][v];
    const parts: F[] = [];
    for (let k = 0; k < nP; k++) {
      const cx = -L / 2 + ((k + 0.5) * L) / nP + (hash3(k, seed, 1) - 0.5) * 0.3;
      const o = out * (0.62 + 0.5 * hash3(k, seed, 2));
      const th = T * (0.85 + 0.3 * hash3(k, seed, 3));
      parts.push(chipped(slabF([cx, -th / 2, (o - 1.5) / 2], th / 2, (L / nP) * 0.62 + 0.18, (1.5 + o) / 2, (hash3(k, seed, 4) - 0.5) * 0.2, 2.8 + hash3(k, seed, 5) * 2, 0.07, [(hash3(k, seed, 6) - 0.5) * 0.05, -0.03]), 0.45, vs, 0.75));
    }
    const all: F = (x, y, z) => {
      let d = Infinity;
      for (const p of parts) d = Math.min(d, p(x, y, z));
      return d;
    };
    rast(s, [[-L / 2 - 0.9, -T * 1.6, -1.8], [L / 2 + 0.9, 0.3, out * 1.25 + 0.4]], all, (x, y, z, nn) => {
      if (nn[1] > 0.6 && all(x, y + vs * 1.5, z) > 0) return noise.n2(x * 2.2 + seed, z * 2.2) > -0.25 ? tone(DUST, nn, -0.05) : tone(ROCK_A, nn, 0.1);
      if (nn[1] < -0.5) return ROCK_A.dk; // the shadowed underside
      return rockPaint(ROCK_A, vs, seed)(x, y, z, nn);
    });
    return { model: s.m, voxelSize: vs, layerOf: layers([[ROCK_A, PX.ROCK + 1], [DUST, PX.SAND + 1]]) };
  });
}
