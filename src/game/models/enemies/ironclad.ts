// THE IRONCLAD (miniboss): a hulking skeleton that crawled out of a derailed locomotive and wore it,
// a ~4 m steam-locomotive brute sculpted on the SDF kit (enemies/sdf.ts) at 1/40 m, at true size.
// Four big shapes carry the read (models/CONTRACT.md, character and boss art rules):
//   helm        a riveted smokebox dome whose round brass door ring frames a big bone skull face
//               (heavy brow, ember eyes, iron-capped teeth), two funnel horns sweeping up and out
//   pauldron_l  the cowcatcher shoulder: a red bumper beam and a wedge of raked iron bars over an
//               iron shoulder cap, a brass point at its tip
//   chest       the firebox: a riveted iron box over the ribs, its door swung open on a barred grate
//               and the furnace roaring inside (the focal glow), brass gauges, a steam manifold, a
//               number plate
//   legs        piston legs: riveted cuisses and greaves, a steam cylinder with brass flanges on each
//               thigh, its rod driving a red spoked drive wheel on the knee, iron-shod boots
// The rest: pauldron_r a boiler steam dome with a brass casing and a whistle; a riveted belt with
// plate tassets; a back boiler and a balloon smokestack (`stack`, `smoke`); the right forearm ends in
// a six-barrel gatling (`gatling`, `barrels` spin about local Y, `muzzle`); the left fist holds a
// cowcatcher shield (`shield`), sculpted in the guard frame and stored rotated (fore_l rests at -90
// degrees). Under the plates is clean bone: the skull, the humerus heads, a barrel of ribs round the
// furnace heart (`heart`), femurs and tibias.
// Surfaces are designed, never noise: plate in lapped courses and a few plane tones, seams with a lit lip and
// real domed rivets, rust only as streaks bleeding from a few rivets, a soot fade at the stacks,
// brass with engraved bands, livery red with a lined pinstripe, bone with fine striae.
// Tiers change the silhouette: 2 adds a third funnel on the helm crest; 3 adds a big locomotive
// headlamp over the face, wings on the cowcatcher shield, and blackened iron with gold.
// Hit-sphere sockets: hs_helm, hs_skull, hs_pl, hs_pr, hs_chest, hs_heart, hs_shield, hs_pelvis,
// hs_thigh_l, hs_thigh_r. Other sockets: heart, back, lamp, smoke, muzzle, shield_front, hand_l.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, VF, mix } from './real/sculpt';
import { Box, F, GLOW, L3, METAL, Ramp, Un, V, add, bound, boxAround, boxF, capF, carve, clamp, cross, dot, ellF, faceUV, facets, frac, fx, hammer, ihash, lerp, lit, loft, mul, nrm, onR, punct, rast, rotM, shd, smax, soft, sstep, sub, tone, wrapA } from './sdf';
import { bbox } from '../nile/sdfBoss';
import { defaultExpressions } from '../toon/humanoid';
import { BOSS_EXPR } from './marshal';

const VSD = 1 / 40;

// ====================================================================== palette
const IRON1: Ramp = { hi: 0x929aa4, lt: 0x6b737d, base: 0x4c535c, sh: 0x32373f, dk: 0x1a1d22 }; // blue-grey plate
const IRON3: Ramp = { hi: 0x6a6870, lt: 0x48474d, base: 0x323136, sh: 0x212024, dk: 0x0f0e11 }; // blackened (tier 3)
const BRASS: Ramp = { hi: 0xffe4a2, lt: 0xe4b75e, base: 0xb98a32, sh: 0x825a1a, dk: 0x47300c };
const GOLD3: Ramp = { hi: 0xfff0b0, lt: 0xf4cc64, base: 0xcf9a2c, sh: 0x93641a, dk: 0x52360a };
const RED1: Ramp = { hi: 0xd6583c, lt: 0xae3926, base: 0x882518, sh: 0x5a1710, dk: 0x2e0a06 };
const RED3: Ramp = { hi: 0x9a3a34, lt: 0x742824, base: 0x561b19, sh: 0x3a1110, dk: 0x1c0807 };
const BONE: Ramp = { hi: 0xf6ead0, lt: 0xe4d4ae, base: 0xcab68c, sh: 0x9c875e, dk: 0x5e4c32 };
const STEEL: Ramp = { hi: 0xe6eaf0, lt: 0xb8c0ca, base: 0x8a929e, sh: 0x5c636e, dk: 0x30353c };
const RUST = 0x8e4a22, RUST_D = 0x5e2c12, SOOT = 0x1c1816;
const EMB = { core: 0xfff6c8, hi: 0xffd262, base: 0xff8a20, dk: 0xc43a0a, deep: 0x5a1204 };
const isEmb = (c: number) => c === EMB.core || c === EMB.hi || c === EMB.base || c === EMB.dk || c === EMB.deep;

// ====================================================================== the brute's figure (left side, +X)
const A: V = [0.4, 0.3, 0.02]; // ankle
const K: V = [0.44, 1.0, 0.12]; // knee
const H: V = [0.33, 1.6, 0]; // hip
const P: V = [0, 1.66, 0]; // pelvis pivot
const W: V = [0, 1.95, 0]; // torso pivot
const C: V = [0, 2.4, 0.12]; // the furnace heart
const S: V = [0.9, 2.95, -0.04]; // shoulder
const N: V = [0, 2.98, 0.36]; // head pivot (sunk low, pushed forward)
const E: V = [1.05, 2.22, -0.06]; // elbow
const WR: V = [1.08, 1.52, 0.04]; // wrist (hanging)
const RP = 0.075; // rivet pitch

/** guard frame (the shield forearm bent 90 degrees forward) <-> rest frame (hanging) about the elbow */
const toGuard = (x: number, y: number, z: number): V => [x, E[1] + (z - E[2]), E[2] - (y - E[1])];
const fromGuard = (g: V): V => [g[0], E[1] - (g[2] - E[2]), E[2] + (g[1] - E[1])];
const nGuard = (n: V): V => [n[0], n[2], -n[1]];

/** a flat-ended cylinder a -> b */
function cylF(a: V, b: V, r: number): F {
  const d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]), ax = mul(d, 1 / L);
  return bound((x, y, z) => {
    const p: V = [x - a[0], y - a[1], z - a[2]];
    const t = dot(p, ax);
    const q = sub(p, mul(ax, t));
    const dr = Math.hypot(q[0], q[1], q[2]) - r, dt = Math.abs(t - L / 2) - L / 2;
    return Math.min(Math.max(dr, dt), 0) + Math.hypot(Math.max(dr, 0), Math.max(dt, 0));
  }, L3(a, b, 0.5), L / 2 + r);
}

interface Kit {
  IR: Ramp;
  TR: Ramp;
  RD: Ramp;
  T: number;
}
/** hammered plate with seams (a dark line, a lit lip above), rust streaks bleeding from a few rivets of
 *  each horizontal seam on the upright faces; (a, b) are the plate's own coordinates in metres */
function plate(k: Kit, n: V, x: number, y: number, z: number, a: number, b: number, seamsA: number[], seamsB: number[], seed = 0, bias = 0.04) {
  const R = k.IR;
  let c = tone(R, n, bias);
  for (const sb of seamsB) {
    const d = b - sb;
    if (Math.abs(d) < VSD * 0.55) return R.dk;
    if (d > 0 && d < VSD * 1.5) c = lit(R, c);
    if (d < 0 && d > -0.22 && Math.abs(n[1]) < 0.6) {
      const kk = Math.round(a / RP);
      if (ihash(kk + seed * 31, Math.round(sb * 100), 7) < 0.3 && Math.abs(a - kk * RP) < VSD * 0.6) {
        const L = 0.07 + 0.15 * ihash(kk, seed, 3);
        if (-d > 0.035 && -d < L) return -d < L * 0.6 ? RUST : RUST_D;
      }
    }
  }
  for (const sa of seamsA) if (Math.abs(a - sa) < VSD * 0.55) return R.dk;
  return laps(c, a, b);
}
/** the plate laid in lapped courses: a soft shadow under each course's lapped edge, a lit lip on it,
 *  the butt joints staggered course to course */
function laps(c: number, a: number, b: number) {
  const row = Math.floor(b / 0.22), fb = frac(b / 0.22);
  if (fb < 0.1) return soft(c, 1);
  if (fb > 0.9) return soft(c, 2);
  if (frac(a / 0.44 + (row & 1) * 0.5) < 0.055) return soft(c, 1);
  return c;
}
/** iron with the plate texture laid in the face's own plane */
const ironP = (k: Kit, n: V, x: number, y: number, z: number, seed = 0, bias = 0.04) => {
  const [a, b] = faceUV(x, y, z, n);
  return plate(k, n, x, y, z, a, b, [], [], seed, bias);
};
/** brass: hammered, with an engraved line every `band` metres along y */
const brassP = (R: Ramp, n: V, x: number, y: number, z: number) => hammer(R, tone(R, n, 0.12), x, y, z, n, 0.07);
/** livery red with a lined pinstripe inset from an edge (d = metres from the edge) */
const liveryP = (k: Kit, n: V, d: number) => (Math.abs(d - 0.05) < VSD * 0.55 ? k.TR.lt : tone(k.RD, n, 0.06));
/** clean bone with fine striae along its length and the odd nutrient pore */
function boneP(n: V, x: number, y: number, z: number) {
  const c = tone(BONE, n, 0.05);
  const [a, b] = faceUV(x, y, z, n);
  if (punct(a, b, VSD, 7)) return shd(BONE, c);
  return frac(a / (4 * VSD)) < 0.2 ? soft(c, 1) : c;
}
/** furnace glow: t 0 (edge) .. 1 (white-hot core) */
const emb = (t: number) => (t > 0.82 ? EMB.core : t > 0.58 ? EMB.hi : t > 0.32 ? EMB.base : t > 0.12 ? EMB.dk : EMB.deep);
const fl = (k: Kit) => (c: number) => (isEmb(c) ? (c === EMB.core || c === EMB.hi ? GLOW : VF.SOLID | VF.EMISSIVE) : onR(k.TR, c) || onR(STEEL, c) || onR(k.IR, c) ? METAL : 0);

/** domed rivets: from each point march along dir to the surface of f and set a little dome there */
function rivets(s: Sc, f: F, pts: V[], dir: V | ((p: V) => V), R: Ramp, r = 0.021) {
  for (const p0 of pts) {
    const d = nrm(typeof dir === 'function' ? dir(p0) : dir);
    let p = sub(p0, mul(d, 0.25)), inside = false, hit: V | null = null;
    for (let i = 0; i < 70; i++) {
      const v = f(p[0], p[1], p[2]);
      if (v < 0) inside = true;
      else if (inside) {
        hit = p;
        break;
      }
      p = add(p, mul(d, VSD * 0.5));
    }
    if (!hit) continue;
    const c = sub(hit, mul(d, VSD * 0.3));
    rast(s, boxAround(c, r + 0.03), ellF(c, [r, r, r]), (_x, _y, _z, n) => tone(R, n, 0.3), METAL);
  }
}
const range = (a: number, b: number, step: number) => {
  const o: number[] = [];
  for (let v = a; v <= b + 1e-6; v += step) o.push(v);
  return o;
};

/** a funnel: a tapering riveted tube along pts that flares into a capped stack, open at the top
 *  with the fire showing inside; returns the top centre */
function funnel(s: Sc, k: Kit, pts: V[], r0: number, r1: number, flare: number) {
  const tube = loft(pts, (t) => lerp(r0, r1, t) + flare * Math.pow(sstep(0.78, 1, t), 1.5), (t) => lerp(r0, r1, t) + flare * Math.pow(sstep(0.78, 1, t), 1.5), { n: 2 });
  const top = pts[pts.length - 1];
  const dir = nrm(sub(top, pts[pts.length - 2]));
  const mouth = cylF(sub(top, mul(dir, 0.08)), add(top, mul(dir, 0.05)), r1 + flare - 0.03);
  const box = bbox(pts, r1 + flare + 0.06);
  rast(s, box, (x, y, z) => smax(tube.f(x, y, z), -mouth(x, y, z), 0.01), (x, y, z, n) => {
    const [t] = tube.at(x, y, z);
    if (mouth(x, y, z) < VSD * 1.2) return dot(sub([x, y, z], top), dir) < -0.06 ? emb(0.7) : SOOT; // the fire down the flue
    if (Math.abs(t - 0.22) < 0.03 || Math.abs(t - 0.7) < 0.025) return brassP(k.TR, n, x, y, z);
    if (t > 0.97) return tone(k.TR, n, 0.2); // the lip
    const c = ironP(k, n, x, y, z, 5);
    return t > 0.75 ? mix(c, SOOT, 0.55) : t > 0.55 ? mix(c, SOOT, 0.25) : c;
  }, fl(k));
  const ring: V[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const u = nrm(cross(dir, [1, 0, 0.001])), v = cross(dir, u);
    ring.push(add(L3(pts[0], pts[1], 0.6), add(mul(u, Math.cos(a) * 0.01), mul(v, Math.sin(a) * 0.01))));
  }
  rivets(s, tube.f, ring, (p) => {
    const c = L3(pts[0], pts[1], 0.6);
    const q = sub(p, c);
    return Math.hypot(q[0], q[1], q[2]) > 1e-4 ? q : [1, 0, 0];
  }, k.TR, 0.018);
  return top;
}

// ====================================================================== build
const memo = new Map<number, RigSpec>();
export function ironcladRig(tier = 1): RigSpec {
  const T = Math.max(1, Math.min(3, tier | 0));
  let m = memo.get(T);
  if (!m) memo.set(T, (m = buildIronclad(T)));
  return m;
}

function buildIronclad(T: number): RigSpec {
  const k: Kit = { IR: T >= 3 ? IRON3 : IRON1, TR: T >= 3 ? GOLD3 : BRASS, RD: T >= 3 ? RED3 : RED1, T };
  const FL = fl(k);
  const rb = new RBm(`ironclad_${T}`, VSD);

  // ---------------------------------------------------------------- pelvis: hips, the riveted belt, tassets, the coupler
  const pel = rb.pm('pelvis', undefined, P);
  const hipF = Un(0.06, [ellF([0, 1.72, -0.02], [0.38, 0.2, 0.28]), ellF([0.24, 1.62, -0.02], [0.14, 0.14, 0.14]), ellF([-0.24, 1.62, -0.02], [0.14, 0.14, 0.14])]);
  rast(pel, [[-0.5, 1.4, -0.4], [0.5, 1.95, 0.35]], hipF, (x, y, z, n) => boneP(n, x, y, z));
  const beltF: F = (x, y, z) => Math.max((Math.hypot(x / 0.47, (z + 0.01) / 0.35) - 1) * 0.35, Math.abs(y - 1.87) - 0.085);
  rast(pel, [[-0.55, 1.75, -0.42], [0.55, 2.0, 0.42]], beltF, (x, y, z, n) => {
    const th = Math.atan2(x, z), a = th * 0.42;
    if (Math.abs(y - 1.87) > 0.06) return tone(k.IR, n, 0.25);
    return plate(k, n, x, y, z, a, y, [], [], 3);
  }, FL);
  rivets(pel, beltF, range(-Math.PI, Math.PI - 0.01, Math.PI / 14).map((t) => [Math.sin(t) * 0.3, 1.87, Math.cos(t) * 0.22] as V), (p) => [p[0], 0, p[2]], k.IR);
  // the builder's plate for a buckle: a brass oval with a red field and an engraved rim
  const buckle = ellF([0, 1.87, 0.36], [0.13, 0.09, 0.04]);
  rast(pel, boxAround([0, 1.87, 0.36], 0.16), buckle, (x, y, z, n) => {
    const r = Math.hypot(x / 0.13, (y - 1.87) / 0.09);
    if (n[2] > 0.5 && r < 0.66) return r > 0.58 ? k.TR.dk : tone(k.RD, n, 0.2);
    return brassP(k.TR, n, x, y, z);
  }, FL);
  // tassets: riveted plates hanging off the belt, flared out over the thighs
  const tas: F[] = [boxF([0, 1.6, 0.34], [0.2, 0.2, 0.025], 0.02, [-0.28, 0, 0]), boxF([0, 1.6, -0.34], [0.22, 0.2, 0.025], 0.02, [0.28, 0, 0])];
  for (const s of [1, -1]) tas.push(boxF([s * 0.45, 1.6, 0.0], [0.025, 0.2, 0.2], 0.02, [0, 0, s * 0.3]));
  const TAS = Un(0, tas);
  rast(pel, [[-0.62, 1.32, -0.48], [0.62, 1.82, 0.48]], TAS, (x, y, z, n) => {
    const [a] = faceUV(x, y, z, n);
    if (y < 1.43) return tone(k.TR, n, 0.15); // brass hem
    return plate(k, n, x, y, z, a, y, [], [1.6], 9);
  }, FL);
  rivets(pel, TAS, [...range(-0.15, 0.15, RP).map((x) => [x, 1.73, 0.4] as V), ...range(-0.15, 0.15, RP).map((x) => [x, 1.73, -0.4] as V)], (p) => [0, 0.25, Math.sign(p[2])], k.IR);
  // the coupler hook at the back
  rast(pel, boxAround([0, 1.72, -0.5], 0.16), Un(0.02, [capF([0, 1.78, -0.36], [0, 1.78, -0.56], 0.045, 0.045), ellF([0, 1.73, -0.6], [0.06, 0.09, 0.05])]), (x, y, z, n) => ironP(k, n, x, y, z, 2, 0.1), FL);
  rb.sockM('hs_pelvis', 'pelvis', [0, 1.7, -0.02]);

  // ---------------------------------------------------------------- torso: ribs round the furnace heart, yoke, gorget, back boiler
  const tor = rb.pm('torso', 'pelvis', W);
  {
    const ribs: F[] = [capF([0, 2.0, -0.28], [0, 2.86, -0.2], 0.06, 0.055), capF([0, 2.1, 0.32], [0, 2.66, 0.38], 0.04, 0.035)]; // spine, sternum
    for (let i = 0; i < 6; i++) {
      const yc = 2.12 + i * 0.11, rx = 0.36 + Math.sin((i / 5) * Math.PI * 0.8) * 0.08, rz = 0.3;
      ribs.push((x, y, z) => {
        const qz = z - 0.06, qy = y - yc + 0.12 * clamp(qz / rz, -1, 1);
        const e = (Math.hypot(x / rx, qz / rz) - 1) * Math.min(rx, rz);
        return Math.max(Math.hypot(e, qy) - 0.03, 0.07 - Math.abs(x) - (qz < 0 ? 1 : 0));
      });
    }
    rast(tor, [[-0.5, 1.95, -0.4], [0.5, 2.92, 0.45]], Un(0.02, ribs), (x, y, z, n) => boneP(n, x, y, z));
    // the furnace heart: a knot of coal, crusted dark, burning through its cracks
    rast(tor, boxAround(C, 0.3), ellF(C, [0.2, 0.24, 0.19]), (x, y, z) => {
      const [d] = facets(x, y, z, 0.07);
      const r = Math.hypot((x - C[0]) / 0.2, (y - C[1]) / 0.24, (z - C[2]) / 0.19);
      return d < 0.012 ? emb(1 - r * 0.5) : r < 0.75 ? emb(0.4) : d < 0.022 ? EMB.deep : SOOT;
    }, FL);
    // the yoke to the shoulders and the riveted gorget round the neck
    const yoke = Un(0.05, [capF([0.12, 2.86, -0.1], [0.82, 2.94, -0.06], 0.13, 0.11), capF([-0.12, 2.86, -0.1], [-0.82, 2.94, -0.06], 0.13, 0.11)]);
    rast(tor, [[-1.0, 2.7, -0.3], [1.0, 3.12, 0.12]], yoke, (x, y, z, n) => ironP(k, n, x, y, z, 4), FL);
    const gor: F = (x, y, z) => Math.hypot((Math.hypot(x, (z - 0.14) * 1.15) - 0.24), (y - 2.86) * 1.4) - 0.075;
    rast(tor, [[-0.4, 2.7, -0.2], [0.4, 3.02, 0.5]], gor, (x, y, z, n) => ironP(k, n, x, y, z, 6, 0.1), FL);
    rivets(tor, gor, range(0, Math.PI * 2 - 0.01, Math.PI / 8).map((t) => [Math.sin(t) * 0.3, 2.9, 0.14 + Math.cos(t) * 0.26] as V), (p) => [p[0], 0.6, p[2] - 0.14], k.IR, 0.018);
    // neck vertebrae
    rast(tor, [[-0.15, 2.75, 0.0], [0.15, 3.05, 0.45]], Un(0.02, [ellF([0, 2.84, 0.16], [0.08, 0.05, 0.08]), ellF([0, 2.92, 0.26], [0.075, 0.045, 0.075])]), (x, y, z, n) => boneP(n, x, y, z));
    // the back boiler: a riveted drum with brass bands and a domed top
    const boil = Un(0.03, [cylF([0, 1.98, -0.44], [0, 2.78, -0.46], 0.34), ellF([0, 2.78, -0.45], [0.34, 0.16, 0.34])]);
    rast(tor, [[-0.4, 1.95, -0.85], [0.4, 3.0, -0.05]], boil, (x, y, z, n) => {
      if (Math.abs(y - 2.08) < 0.035 || Math.abs(y - 2.66) < 0.035) return brassP(k.TR, n, x, y, z);
      return plate(k, n, x, y, z, Math.atan2(x, z + 0.45) * 0.34, y, [0], [2.37], 11);
    }, FL);
    rivets(tor, boil, range(-0.9, 0.9, 0.17).map((t) => [Math.sin(Math.PI + t) * 0.3, 2.37, -0.45 + Math.cos(Math.PI + t) * 0.3] as V), (p) => [p[0], 0, p[2] + 0.45], k.IR);
  }
  rb.sockM('heart', 'torso', add(C, [0, 0, 0.16]));
  rb.sockM('hs_heart', 'torso', C);
  rb.sockM('hs_chest', 'torso', add(C, [0, 0.04, 0.32]));
  rb.sockM('back', 'torso', [0, 2.45, -0.85]);

  // ---------------------------------------------------------------- CHEST (plate): the firebox
  const ch = rb.pm('chest', 'torso', C);
  {
    const box0 = boxF([0, 2.36, 0.1], [0.58, 0.46, 0.4], 0.15);
    const chestF: F = (x, y, z) => box0(x * (1 + 0.16 * clamp((2.6 - y) / 0.7, 0, 1)), y, z);
    const DX = 0.26, DY0 = 2.18, DY1 = 2.58, FZ = 0.5; // the door opening
    const doorR = (x: number, y: number) => {
      const qx = Math.abs(x) - DX + 0.06, qy = Math.abs(y - (DY0 + DY1) / 2) - (DY1 - DY0) / 2 + 0.06;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.06;
    };
    rast(ch, [[-0.75, 1.85, -0.35], [0.75, 2.88, 0.58]], chestF, (x, y, z, n, d) => {
      const dr = doorR(x, y);
      if (dr < 0 && d < -0.06) {
        // the fire behind the grate: white-hot at the heart of the box, red at the rim
        const t = 1 - Math.hypot(x / DX, (y - (DY0 + DY1) / 2) / ((DY1 - DY0) / 2)) * 0.75;
        return emb(clamp(t, 0, 1));
      }
      if (dr < 0.05 && n[2] > 0.5) return brassP(k.TR, n, x, y, z); // the brass door frame
      const front = n[2] > Math.abs(n[0]) && n[2] > Math.abs(n[1]);
      const a = front ? x : z, b = y;
      let c = plate(k, n, x, y, z, a, b, front ? [-0.38, 0.38] : [-0.06], [2.08, 2.74], 13);
      // the fire lights the iron round the door; soot blackens above it
      if (front && dr < 0.16 && onR(k.IR, c)) c = mix(c, EMB.base, 0.32 * (1 - dr / 0.16));
      if (front && y > DY1 && y < DY1 + 0.14 && Math.abs(x) < DX) c = mix(c, SOOT, 0.45 * (1 - (y - DY1) / 0.14));
      return c;
    }, FL);
    carve(ch, [[-DX - 0.02, DY0 - 0.02, FZ - 0.12], [DX + 0.02, DY1 + 0.02, FZ + 0.2]], (x, y, z) => Math.max(doorR(x, y), FZ - 0.065 - z));
    // grate bars across the opening
    const bars: F[] = [];
    for (const y of range(DY0 + 0.07, DY1 - 0.06, 0.085)) bars.push(capF([-DX + 0.01, y, FZ - 0.02], [DX - 0.01, y, FZ - 0.02], 0.022, 0.022));
    for (const x of [-0.09, 0.09]) bars.push(capF([x, DY0 + 0.01, FZ - 0.03], [x, DY1 - 0.01, FZ - 0.03], 0.02, 0.02));
    rast(ch, [[-DX, DY0, FZ - 0.08], [DX, DY1, FZ + 0.03]], Un(0.005, bars), (_x, _y, z, n) => (n[2] < 0 || z < FZ - 0.035 ? EMB.dk : tone(k.IR, n, -0.15)), FL);
    // the door leaves, swung open on their hinges
    for (const s of [1, -1]) {
      const hinge: V = [s * (DX + 0.03), (DY0 + DY1) / 2, FZ + 0.01];
      const ang = s * 1.05;
      const R = rotM([0, ang, 0]);
      const ctr = add(hinge, [R[0] * (-s * 0.15), 0, R[6] * (-s * 0.15)]);
      const leaf = boxF(ctr, [0.15, 0.22, 0.018], 0.012, [0, ang, 0]);
      rast(ch, boxAround(ctr, 0.3), leaf, (x, y, z, n) => {
        const q = sub([x, y, z], ctr);
        const u = q[0] * R[0] + q[2] * R[6];
        if (Math.abs(Math.abs(y - ctr[1]) - 0.17) < 0.02 && Math.abs(u) < 0.13) return brassP(k.TR, n, x, y, z); // hinge straps
        return plate(k, n, x, y, z, u, y, [], [], 17, 0.1);
      }, FL);
      rast(ch, boxAround(hinge, 0.28), Un(0, [capF(add(hinge, [0, 0.2, 0]), add(hinge, [0, -0.2, 0]), 0.026, 0.026)]), (x, y, z, n) => brassP(k.TR, n, x, y, z), METAL);
    }
    // brass gauges on the upper corners: a white face, ticks, a red needle near the red line, a glass glint
    for (const s of [1, -1]) {
      const gc: V = [s * 0.42, 2.66, FZ + 0.03];
      const gF = cylF(add(gc, [0, 0, -0.06]), add(gc, [0, 0, 0.04]), 0.1);
      rast(ch, boxAround(gc, 0.14), gF, (x, y, z, n) => {
        const r = Math.hypot(x - gc[0], y - gc[1]);
        if (n[2] > 0.7 && r < 0.075) {
          const th = Math.atan2(x - gc[0], y - gc[1]);
          const nd = s > 0 ? 0.9 : -0.4; // needle angle
          if (Math.abs(wrapA(th - nd)) < 0.2 && r < 0.065) return 0xb81c14;
          if (r < 0.016) return SOOT;
          if (r > 0.062) return SOOT; // the bezel
          if (r > 0.05 && th > 1.5 && th < 2.2) return 0xa82418; // the red line
          if (r > 0.05 && frac((th + 3.2) / 0.5) < 0.2) return SOOT; // ticks
          if (x - gc[0] < -0.03 && y - gc[1] > 0.03 && r < 0.06) return 0xfff6e0; // glass glint
          return 0xcfc2a2;
        }
        return brassP(k.TR, n, x, y, z);
      }, (c) => (c === 0xfff6e0 ? VF.SOLID | VF.EMISSIVE : FL(c)));
    }
    // the steam manifold: a brass pipe along the top front edge, down the flanks, with a red valve wheel
    const pipe = Un(0.03, [capF([-0.52, 2.76, 0.44], [0.52, 2.76, 0.44], 0.03, 0.03), capF([0.56, 2.74, 0.4], [0.62, 2.05, 0.3], 0.03, 0.03), capF([-0.56, 2.74, 0.4], [-0.62, 2.05, 0.3], 0.03, 0.03)]);
    rast(ch, [[-0.75, 1.95, 0.2], [0.75, 2.85, 0.55]], pipe, (x, y, z, n) => (Math.abs(x) > 0.5 && Math.abs(frac(y / 0.18) - 0.5) < 0.08 ? k.TR.dk : tone(k.TR, n, 0.15)), FL);
    const vc: V = [0.66, 2.4, 0.38];
    rast(ch, boxAround(vc, 0.12), (x, y, z) => {
      const dy = y - vc[1], dz = z - vc[2], dx = x - vc[0];
      const rr = Math.hypot(dy, dz), th = Math.atan2(dz, dy);
      const rim = Math.max(Math.abs(rr - 0.075) - 0.014, Math.abs(dx) - 0.015);
      const sp = Math.max(rr * Math.abs(Math.sin(th * 2)) - 0.01, rr - 0.075, Math.abs(dx) - 0.012);
      const hub = Math.max(rr - 0.02, Math.abs(dx + 0.02) - 0.03);
      return Math.min(rim, sp, hub);
    }, (_x, _y, _z, n) => tone(k.RD, n, 0.15));
    // the number plate over the door: a red oval with a brass rim and raised brass numerals (XIX)
    const npc: V = [0, 2.66, FZ + 0.02];
    rast(ch, boxAround(npc, 0.14), ellF(npc, [0.15, 0.065, 0.03]), (x, y, z, n) => {
      const X = Math.floor((x + 0.15) / VSD), Y = Math.floor((npc[1] + 0.065 - y) / VSD);
      const M = ['............', '.#.#.#.#.#..', '..#..#..#...', '..#..#..#...', '.#.#.#.#.#..'];
      if (n[2] > 0.6 && Math.hypot(x / 0.15, (y - npc[1]) / 0.065) < 0.8) return M[Y]?.[X] === '#' ? k.TR.hi : tone(k.RD, n, 0.1);
      return brassP(k.TR, n, x, y, z);
    }, FL);
    // rivet rows along the seams
    const rv: V[] = [];
    for (const y of [2.08, 2.74]) for (const x of range(-0.52, 0.52, RP)) if (!(y === 2.74 && Math.abs(x) < 0.2)) rv.push([x, y + 0.03, 0.1]);
    for (const x of [-0.38, 0.38]) for (const y of range(2.12, 2.7, RP)) rv.push([x + 0.03, y, 0.1]);
    rivets(ch, chestF, rv, [0, 0, 1], k.IR);
    const rs: V[] = [];
    for (const s of [1, -1]) for (const y of [2.08, 2.74]) for (const z of range(-0.22, 0.4, RP)) rs.push([s * 0.2, y + 0.03, z]);
    rivets(ch, chestF, rs, (p) => [Math.sign(p[0]), 0, 0], k.IR);
  }
  rb.sockM('hs_chest_plate', 'chest', add(C, [0, 0, 0.3]));

  // ---------------------------------------------------------------- head: the big bone skull, ember eyes, the jaw
  const hd = rb.pm('head', 'torso', N);
  const at = (q: V): V => add(N, q);
  {
    const skull = Un(0.05, [
      ellF(at([0, 0.2, 0.0]), [0.24, 0.23, 0.27]), // cranium
      capF(at([-0.19, 0.24, 0.2]), at([0.19, 0.24, 0.2]), 0.065, 0.065), // the heavy brow
      ellF(at([0, 0.05, 0.24]), [0.16, 0.1, 0.11]), // maxilla
      capF(at([0.21, 0.09, 0.08]), at([0.14, 0.07, 0.26]), 0.055, 0.045), // cheekbones
      capF(at([-0.21, 0.09, 0.08]), at([-0.14, 0.07, 0.26]), 0.055, 0.045),
      ellF(at([0, 0.06, -0.04]), [0.18, 0.13, 0.16]), // the skull base
    ]);
    const holes = Un(0.02, [ellF(at([0.1, 0.16, 0.3]), [0.075, 0.062, 0.08]), ellF(at([-0.1, 0.16, 0.3]), [0.075, 0.062, 0.08]), ellF(at([0, 0.08, 0.34]), [0.038, 0.06, 0.06])]);
    rast(hd, [at([-0.35, -0.12, -0.32]), at([0.35, 0.48, 0.42])], (x, y, z) => smax(skull(x, y, z), -holes(x, y, z), 0.012), (x, y, z, n) => {
      if (holes(x, y, z) < 0.02) return BONE.dk; // the socket rims
      return boneP(n, x, y, z);
    });
    // upper teeth: square bone teeth along the maxilla, two capped in iron
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.16;
      const tc = at([Math.sin(a) * 0.15, -0.03, 0.2 + Math.cos(a) * 0.12]);
      rast(hd, boxAround(tc, 0.06), boxF(tc, [0.024, 0.035, 0.02], 0.008, [0, a, 0]), (_x, _y, _z, n) => (i === -2 || i === 3 ? tone(STEEL, n, 0.2) : tone(BONE, n, 0.15)), (c) => (onR(STEEL, c) ? METAL : 0));
    }
    const jp = at([0, 0.03, 0.06]);
    const jaw = rb.pm('jaw', 'head', jp);
    const jawF = Un(0.04, [capF(at([0.18, 0.06, 0.05]), at([0.17, -0.09, 0.1]), 0.045, 0.05), capF(at([-0.18, 0.06, 0.05]), at([-0.17, -0.09, 0.1]), 0.045, 0.05), capF(at([0.16, -0.1, 0.12]), at([0, -0.14, 0.3]), 0.055, 0.06), capF(at([-0.16, -0.1, 0.12]), at([0, -0.14, 0.3]), 0.055, 0.06)]);
    rast(jaw, [at([-0.3, -0.25, -0.05]), at([0.3, 0.12, 0.42])], jawF, (x, y, z, n) => boneP(n, x, y, z));
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.2;
      const tc = at([Math.sin(a) * 0.13, -0.07, 0.17 + Math.cos(a) * 0.11]);
      rast(jaw, boxAround(tc, 0.06), boxF(tc, [0.022, 0.04, 0.02], 0.008, [0, a, 0]), (_x, _y, _z, n) => (i === 1 ? tone(STEEL, n, 0.2) : tone(BONE, n, 0.15)), (c) => (onR(STEEL, c) ? METAL : 0));
    }
    // ember eyes deep in the sockets
    const ec = at([0.1, 0.16, 0.27]);
    const eye = rb.pm('eye_l', 'head', ec);
    rast(eye, boxAround(ec, 0.08), ellF(ec, [0.05, 0.042, 0.04]), (x, y, z) => {
      const r = Math.hypot((x - ec[0]) / 0.05, (y - ec[1]) / 0.042);
      if (z < ec[2] - 0.01) return EMB.deep;
      return x - ec[0] > 0.012 && y - ec[1] > 0.01 && r < 0.6 ? EMB.core : emb(1.05 - r * 0.8);
    }, FL);
    rb.sockM('hs_skull', 'head', at([0, 0.15, 0.16]));
    rb.sockM('eye_l', 'head', ec);
    rb.sockM('eye_r', 'head', fx(ec, -1));
    rb.sockM('mouth', 'jaw', at([0, -0.06, 0.3]));
  }

  // ---------------------------------------------------------------- HELM (plate): the smokebox, its door ring, the funnel horns
  const hm = rb.pm('helm', 'head', at([0, 0.25, 0]));
  {
    const dome = ellF(at([0, 0.24, -0.02]), [0.35, 0.34, 0.38]);
    const FC = at([0, 0.14, 0]);
    const open: F = (x, y, z) => Math.max(Math.hypot(x - FC[0], y - FC[1]) - 0.265, N[2] + 0.06 - z);
    const helmF: F = (x, y, z) => smax(Math.max(dome(x, y, z), at([0, -0.1, 0])[1] - y), -open(x, y, z), 0.02);
    rast(hm, [at([-0.45, -0.15, -0.45]), at([0.45, 0.62, 0.45])], helmF, (x, y, z, n) => {
      const q = sub([x, y, z], N);
      return plate(k, n, x, y, z, Math.atan2(q[0], q[2] + 0.02) * 0.36, q[1], [Math.PI * 0.18, -Math.PI * 0.18, Math.PI * 0.36], [0.38], 21);
    }, FL);
    // the smokebox door ring, clamped with brass dogs: the visor round the skull face
    const rz = N[2] + 0.24;
    const ring: F = (x, y, z) => Math.hypot(Math.hypot(x - FC[0], y - FC[1]) - 0.285, (z - rz) * 1.2) - 0.045;
    rast(hm, boxAround([FC[0], FC[1], rz], 0.38), ring, (x, y, z, n) => brassP(k.TR, n, x, y, z), FL);
    const dogs: V[] = [];
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      dogs.push([FC[0] + Math.sin(a) * 0.29, FC[1] + Math.cos(a) * 0.29, rz + 0.04]);
    }
    for (const d of dogs) rast(hm, boxAround(d, 0.05), ellF(d, [0.026, 0.026, 0.026]), (_x, _y, _z, n) => tone(k.IR, n, 0.3), METAL);
    rivets(hm, dome, range(-1.2, 1.2, 0.2).map((t) => at([Math.sin(Math.PI + t) * 0.3, 0.38, -0.02 + Math.cos(Math.PI + t) * 0.3])), (p) => [p[0], 0.2, p[2] - at([0, 0, -0.02])[2]], k.IR);
    // the funnel horns, sweeping up and out
    for (const s of [1, -1]) funnel(hm, k, [at([s * 0.2, 0.42, -0.1]), at([s * 0.31, 0.58, -0.12]), at([s * 0.42, 0.74, -0.12]), at([s * 0.5, 0.86, -0.1])], 0.085, 0.065, 0.07);
    // tier 2+: the extra funnel, tall on the crest
    if (T >= 2) funnel(hm, k, [at([0, 0.5, -0.16]), at([0, 0.7, -0.2]), at([0, 0.9, -0.22]), at([0, 1.02, -0.22])], 0.095, 0.075, 0.09);
    // the lamp: a small marker lamp on the ring (tiers 1-2), a big locomotive headlamp over the face (tier 3)
    const big = T >= 3;
    const lc = big ? at([0, 0.5, 0.14]) : at([0, 0.47, 0.22]);
    const LR = big ? 0.13 : 0.055, LL = big ? 0.2 : 0.08;
    const body = Un(0.02, [cylF(add(lc, [0, 0, -LL * 0.6]), add(lc, [0, 0, LL * 0.5]), LR), ...(big ? [boxF(add(lc, [0, -LR - 0.02, -0.02]), [0.05, 0.04, 0.08], 0.01)] : [])]);
    rast(hm, boxAround(lc, LR + LL + 0.05), body, (x, y, z, n) => {
      const r = Math.hypot(x - lc[0], y - lc[1]);
      if (n[2] > 0.6 && r < LR * 0.78) return r < LR * 0.3 ? EMB.core : 0xfff0c8;
      return brassP(k.TR, n, x, y, z);
    }, (c) => (c === 0xfff0c8 ? GLOW : FL(c)));
    if (big) {
      // the hood over the lens and the number board on its top
      const hood: F = (x, y, z) => Math.max(Math.abs(Math.hypot(x - lc[0], y - lc[1]) - LR - 0.015) - 0.012, y - lc[1] < 0.02 ? 1 : -1, Math.abs(z - lc[2] - LL * 0.55) - 0.05);
      rast(hm, boxAround(lc, 0.3), hood, (_x, _y, _z, n) => tone(k.IR, n, 0.15), METAL);
    }
    rb.sockM('lamp', 'helm', add(lc, [0, 0, LL * 0.5 + 0.03]));
    rb.sockM('hs_helm', 'helm', at([0, 0.3, 0]));
  }

  // ---------------------------------------------------------------- arms: bone under riveted bracers
  const arm = rb.pm('arm_l', 'torso', S);
  {
    const hum = Un(0.04, [ellF(S, [0.13, 0.13, 0.13]), capF(add(S, [0.02, -0.08, 0]), add(E, [0, 0.06, 0]), 0.085, 0.07), ellF(add(E, [0, 0.02, 0]), [0.11, 0.075, 0.09])]);
    rast(arm, bbox([S, E], 0.2), hum, (x, y, z, n) => boneP(n, x, y, z));
    const brc = cylF(L3(S, E, 0.42), L3(S, E, 0.72), 0.11);
    rast(arm, bbox([S, E], 0.2), brc, (x, y, z, n) => {
      const t = (L3(S, E, 0.42)[1] - y) / (L3(S, E, 0.42)[1] - L3(S, E, 0.72)[1]);
      return t < 0.12 || t > 0.88 ? brassP(k.TR, n, x, y, z) : ironP(k, n, x, y, z, 8);
    }, FL);
  }
  // PAULDRON_L (plate): the cowcatcher shoulder
  const pl = rb.pm('pauldron_l', 'arm_l', S);
  {
    const cap = ellF(add(S, [0.08, 0.08, 0]), [0.3, 0.24, 0.34]);
    const capF0: F = (x, y, z) => Math.max(cap(x, y, z), S[1] - 0.12 - y);
    rast(pl, boxAround(add(S, [0.08, 0.08, 0]), 0.42), capF0, (x, y, z, n) => plate(k, n, x, y, z, z, y, [], [S[1] + 0.12], 25), FL);
    const top = (z: number): V => [S[0] - 0.04, S[1] + 0.32, z];
    const apex = (z: number): V => [S[0] + 0.5, S[1] - 0.3, z * 0.22];
    const bars: F[] = [];
    for (const z of range(-0.34, 0.34, 0.085)) bars.push(capF(top(z), apex(z), Math.abs(z) > 0.3 ? 0.04 : 0.03, 0.026));
    const BR = Un(0.01, bars);
    rast(pl, boxAround(add(S, [0.22, 0, 0]), 0.62), BR, (x, y, z, n) => (Math.abs(z) > 0.3 ? tone(k.RD, n, 0.15) : ironP(k, n, x, y, z, 27, 0.1)), FL);
    // the bumper beam along the top, red with a lined pinstripe, iron end caps
    const beam = boxF(add(top(0), [0.0, 0.04, 0]), [0.08, 0.07, 0.42], 0.025);
    rast(pl, boxAround(top(0), 0.5), beam, (x, y, z, n) => {
      if (Math.abs(z) > 0.37) return ironP(k, n, x, y, z, 29, 0.1);
      return liveryP(k, n, Math.min(0.37 - Math.abs(z), 0.07 - Math.abs(y - top(0)[1] - 0.04)));
    }, FL);
    rivets(pl, beam, [-0.4, 0.4].flatMap((z) => [[top(0)[0] + 0.03, top(0)[1] + 0.07, z], [top(0)[0] + 0.03, top(0)[1] + 0.01, z]] as V[]), [-1, 0, 0], k.TR);
    rast(pl, boxAround(apex(0), 0.1), ellF(apex(0), [0.06, 0.07, 0.08]), (x, y, z, n) => brassP(k.TR, n, x, y, z), METAL);
    rb.sockM('hs_pl', 'pauldron_l', add(S, [0.18, 0.06, 0]));
  }
  // left forearm (guard frame): bone, a riveted gauntlet, an iron fist on the shield's grip
  const fore = rb.pm('fore_l', 'arm_l', E, [-Math.PI / 2, 0, 0]);
  const WG: V = [E[0] + 0.02, E[1], E[2] + 0.7]; // the wrist in the guard frame
  {
    const bones = Un(0.03, [ellF(E, [0.1, 0.09, 0.09]), capF(add(E, [0.03, 0, 0.04]), add(WG, [0.03, 0, 0]), 0.05, 0.045), capF(add(E, [-0.03, 0, 0.04]), add(WG, [-0.03, 0, 0]), 0.045, 0.04)]);
    const gaunt = cylF(L3(E, WG, 0.38), add(WG, [0, 0, 0.02]), 0.105);
    const fist = Un(0.04, [ellF(add(WG, [0, -0.01, 0.12]), [0.11, 0.12, 0.12]), ...[0, 1, 2, 3].map((i) => capF(add(WG, [-0.075 + i * 0.05, 0.05, 0.2]), add(WG, [-0.075 + i * 0.05, -0.07, 0.22]), 0.035, 0.035))]);
    const box: Box = [[0.7, 1.4, -0.5], [1.4, 2.6, 0.4]];
    const G = (f: F): F => (x, y, z) => f(...toGuard(x, y, z));
    rast(fore, box, G(bones), (x, y, z, n) => boneP(nGuard(n), ...toGuard(x, y, z)));
    rast(fore, box, G(gaunt), (x, y, z, n) => {
      const g = toGuard(x, y, z), ng = nGuard(n);
      const t = (g[2] - L3(E, WG, 0.38)[2]) / (WG[2] + 0.02 - L3(E, WG, 0.38)[2]);
      return t > 0.85 || t < 0.08 ? brassP(k.TR, ng, ...g) : plate(k, ng, ...g, Math.atan2(g[0] - E[0], g[1] - E[1]) * 0.1, g[2], [], [], 31);
    }, FL);
    rast(fore, box, G(fist), (x, y, z, n) => ironP(k, nGuard(n), ...toGuard(x, y, z), 33, 0.1), FL);
    rb.sockM('hand_l', 'fore_l', fromGuard(add(WG, [0, 0, 0.12])));
  }
  // SHIELD (plate): the cowcatcher, sculpted in the guard frame
  const shd0 = rb.pm('shield', 'fore_l', fromGuard(add(WG, [0, 0, 0.12])));
  {
    const XC = 0.98, ZB = 0.92, YT = 2.58, YB = 1.6, HW = 0.5;
    const wing = T >= 3 ? 0.26 : 0;
    const bot = (x: number): V => [x, YB + Math.abs(x - XC) * 0.35, ZB + 0.32 * (1 - Math.min(1, Math.abs(x - XC) / (HW + wing)))];
    const bars: F[] = [];
    for (const x of range(XC - HW - wing, XC + HW + wing, 0.09)) {
      const ww = Math.abs(x - XC) > HW;
      bars.push(capF([x, ww ? YT - 0.2 : YT - 0.02, ZB + 0.02], bot(x), Math.abs(x - XC) < 0.05 ? 0.042 : 0.03, 0.026));
    }
    const back: F = (x, y, z) => Math.max(Math.abs(x - XC) - HW, Math.abs(z - (ZB - 0.03)) - 0.025, y - YT, YB + Math.abs(x - XC) * 0.35 - y);
    const beam = boxF([XC, YT + 0.05, ZB + 0.02], [HW + 0.08 + wing * 0.6, 0.07, 0.08], 0.025);
    const coup = Un(0.02, [capF([XC, YT + 0.05, ZB + 0.08], [XC, YT + 0.05, ZB + 0.22], 0.045, 0.04), ellF([XC, YT + 0.05, ZB + 0.25], [0.08, 0.06, 0.05])]);
    const tip = ellF(bot(XC), [0.06, 0.07, 0.07]);
    const box: Box = [[-0.3, 0.6, -1.0], [1.8, 2.6, 0.6]];
    const G = (f: F): F => (x, y, z) => f(...toGuard(x, y, z));
    rast(shd0, box, G(back), (x, y, z, n) => {
      const g = toGuard(x, y, z);
      return plate(k, nGuard(n), ...g, g[0], g[1], [XC], [2.1], 41);
    }, FL);
    rast(shd0, box, G(Un(0.01, bars)), (x, y, z, n) => {
      const g = toGuard(x, y, z);
      return Math.abs(g[0] - XC) < 0.05 ? tone(k.RD, nGuard(n), 0.15) : ironP(k, nGuard(n), ...g, 43, 0.12);
    }, FL);
    rast(shd0, box, G(beam), (x, y, z, n) => {
      const g = toGuard(x, y, z);
      return liveryP(k, nGuard(n), Math.min(HW + 0.08 + wing * 0.6 - Math.abs(g[0] - XC), 0.07 - Math.abs(g[1] - YT - 0.05)));
    }, FL);
    rast(shd0, box, G(Un(0, [coup, tip])), (x, y, z, n) => brassP(k.TR, nGuard(n), ...toGuard(x, y, z)), METAL);
    const rv: V[] = [];
    for (const x of range(XC - HW + 0.04, XC + HW - 0.04, 0.1)) rv.push(fromGuard([x, YT - 0.06, ZB - 0.1]));
    rivets(shd0, G(back), rv, fromGuard([0, 0, 1]).map((v, i) => v - fromGuard([0, 0, 0])[i]) as V, k.IR);
    // the straps round the fist behind
    rast(shd0, box, G(boxF([WG[0], WG[1], ZB - 0.07], [0.14, 0.05, 0.02], 0.01)), (_x, _y, _z, n) => tone({ hi: 0x6a4630, lt: 0x56382a, base: 0x44291c, sh: 0x2e1c12, dk: 0x1a0f08 }, nGuard(n)));
    rb.sockM('hs_shield', 'shield', fromGuard([XC, 2.1, ZB + 0.12]));
    rb.sockM('shield_front', 'shield', fromGuard([XC, YB + 0.1, ZB + 0.36]));
  }
  // right forearm: bone in a riveted sleeve; the gatling
  const Er = fx(E, -1), WRr = fx(WR, -1);
  const foreR = rb.pm('fore_r', 'arm_r', Er, [-0.25, 0, 0]);
  {
    const bones = Un(0.03, [ellF(Er, [0.1, 0.09, 0.09]), capF(add(Er, [0.03, -0.04, 0]), add(WRr, [0.03, 0.06, 0]), 0.05, 0.045), capF(add(Er, [-0.03, -0.04, 0]), add(WRr, [-0.03, 0.06, 0]), 0.045, 0.04)]);
    rast(foreR, bbox([Er, WRr], 0.18), bones, (x, y, z, n) => boneP(n, x, y, z));
    const sleeve = cylF(L3(Er, WRr, 0.45), add(WRr, [0, 0.04, 0]), 0.1);
    rast(foreR, bbox([Er, WRr], 0.18), sleeve, (x, y, z, n) => (Math.abs(y - L3(Er, WRr, 0.5)[1]) < 0.03 ? brassP(k.TR, n, x, y, z) : ironP(k, n, x, y, z, 35)), FL);
  }
  const gat = rb.pm('gatling', 'fore_r', add(WRr, [0, 0.04, 0]));
  {
    const drum = cylF(add(WRr, [0, 0.06, 0]), add(WRr, [0, -0.28, 0]), 0.15);
    rast(gat, boxAround(add(WRr, [0, -0.1, 0]), 0.26), drum, (x, y, z, n) => {
      const h = y - WRr[1];
      if (Math.abs(h - 0.03) < 0.025 || Math.abs(h + 0.25) < 0.025) return brassP(k.TR, n, x, y, z);
      return plate(k, n, x, y, z, Math.atan2(x - WRr[0], z - WRr[2]) * 0.15, y, [], [WRr[1] - 0.11], 37);
    }, FL);
    rivets(gat, drum, range(0, Math.PI * 2 - 0.01, Math.PI / 6).map((t) => add(WRr, [Math.sin(t) * 0.1, -0.08, Math.cos(t) * 0.1])), (p) => [p[0] - WRr[0], 0, p[2] - WRr[2]], k.IR);
    // the ammunition hopper on its front, the crank on its outer side
    const hop = boxF(add(WRr, [0, -0.08, 0.2]), [0.08, 0.11, 0.07], 0.02);
    rast(gat, boxAround(add(WRr, [0, -0.08, 0.2]), 0.16), hop, (x, y, z, n) => (n[2] > 0.6 && Math.abs(y - WRr[1] + 0.08) < 0.08 && Math.abs(x - WRr[0]) < 0.055 ? liveryP(k, n, 0.055 - Math.abs(x - WRr[0])) : ironP(k, n, x, y, z, 39, 0.1)), FL);
    const crank = Un(0.01, [capF(add(WRr, [-0.15, -0.1, 0]), add(WRr, [-0.21, -0.1, 0]), 0.03, 0.025), capF(add(WRr, [-0.21, -0.1, 0]), add(WRr, [-0.21, -0.22, 0.06]), 0.02, 0.02), capF(add(WRr, [-0.21, -0.22, 0.06]), add(WRr, [-0.27, -0.22, 0.06]), 0.022, 0.022)]);
    rast(gat, boxAround(add(WRr, [-0.2, -0.15, 0.03]), 0.14), crank, (x, y, z, n) => brassP(k.TR, n, x, y, z), METAL);
    rb.sockM('muzzle', 'gatling', add(WRr, [0, -1.0, 0]));
  }
  const brl = rb.pm('barrels', 'gatling', add(WRr, [0, -0.28, 0]));
  {
    const bs: F[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const o: V = [Math.sin(a) * 0.075, 0, Math.cos(a) * 0.075];
      bs.push(capF(add(WRr, [o[0], -0.26, o[2]]), add(WRr, [o[0], -0.98, o[2]]), 0.032, 0.03));
    }
    bs.push(cylF(add(WRr, [0, -0.28, 0]), add(WRr, [0, -0.96, 0]), 0.03));
    const bands = Un(0, [cylF(add(WRr, [0, -0.5, 0]), add(WRr, [0, -0.55, 0]), 0.125), cylF(add(WRr, [0, -0.88, 0]), add(WRr, [0, -0.93, 0]), 0.125)]);
    rast(brl, [add(WRr, [-0.16, -1.0, -0.16]), add(WRr, [0.16, -0.24, 0.16])], Un(0.005, bs), (x, y, z, n) => {
      if (n[1] < -0.7) return Math.hypot(x - WRr[0], z - WRr[2]) > 0.06 && Math.hypot(x - WRr[0], z - WRr[2]) < 0.09 ? SOOT : tone(STEEL, n, 0.1); // the bores
      return frac((y - WRr[1]) / 0.12) < 0.08 ? STEEL.sh : tone(STEEL, n, 0.05);
    }, METAL);
    rast(brl, [add(WRr, [-0.16, -1.0, -0.16]), add(WRr, [0.16, -0.24, 0.16])], bands, (x, y, z, n) => brassP(k.TR, n, x, y, z), METAL);
  }
  // PAULDRON_R (plate): the boiler steam dome with its brass casing and a whistle
  const pr = rb.pm('pauldron_r', 'arm_r', fx(S, -1));
  {
    const Sr = fx(S, -1);
    const dome = Un(0.04, [ellF(add(Sr, [-0.08, 0.1, 0]), [0.32, 0.27, 0.36]), ellF(add(Sr, [-0.08, 0.34, 0]), [0.17, 0.13, 0.17])]);
    const domeF: F = (x, y, z) => Math.max(dome(x, y, z), Sr[1] - 0.12 - y);
    rast(pr, boxAround(add(Sr, [-0.08, 0.15, 0]), 0.45), domeF, (x, y, z, n) => {
      const q = sub([x, y, z], add(Sr, [-0.08, 0, 0]));
      if (q[1] > 0.3) return Math.abs(q[1] - 0.33) < 0.012 ? k.TR.dk : brassP(k.TR, n, x, y, z); // the brass casing
      if (Math.abs(q[1] - 0.06) < 0.03) return brassP(k.TR, n, x, y, z);
      return plate(k, n, x, y, z, Math.atan2(q[0], q[2]) * 0.3, q[1], [], [0.2], 45);
    }, FL);
    rivets(pr, dome, range(0, Math.PI * 2 - 0.01, Math.PI / 9).map((t) => add(Sr, [-0.08 + Math.sin(t) * 0.25, 0.2, Math.cos(t) * 0.28])), (p) => [p[0] - Sr[0] + 0.08, 0.3, p[2] - Sr[2]], k.IR);
    const wh = Un(0.015, [capF(add(Sr, [-0.08, 0.44, 0]), add(Sr, [-0.08, 0.62, 0]), 0.025, 0.022), ellF(add(Sr, [-0.08, 0.66, 0]), [0.045, 0.06, 0.045]), capF(add(Sr, [-0.08, 0.54, 0]), add(Sr, [-0.15, 0.54, 0]), 0.012, 0.012)]);
    rast(pr, boxAround(add(Sr, [-0.08, 0.56, 0]), 0.16), wh, (x, y, z, n) => brassP(k.TR, n, x, y, z), METAL);
    rb.sockM('hs_pr', 'pauldron_r', add(Sr, [-0.18, 0.06, 0]));
  }

  // ---------------------------------------------------------------- the stack (back): a balloon stack off the boiler
  const st = rb.pm('stack', 'torso', [0.16, 2.92, -0.48]);
  const stTop = funnel(st, k, [[0.16, 2.88, -0.48], [0.18, 3.2, -0.52], [0.2, 3.46, -0.56], [0.21, 3.66, -0.58]], 0.11, 0.12, 0.13);
  rb.sockM('smoke', 'stack', add(stTop, [0, 0.12, 0]));

  // ---------------------------------------------------------------- legs: piston legs
  const thigh = rb.pm('thigh_l', 'pelvis', H);
  {
    const fem = Un(0.04, [ellF(H, [0.12, 0.12, 0.12]), capF(add(H, [0.02, -0.06, 0]), add(K, [0, 0.08, 0]), 0.095, 0.08), ellF(add(K, [0, 0.07, 0]), [0.12, 0.08, 0.1])]);
    rast(thigh, bbox([H, K], 0.24), fem, (x, y, z, n) => boneP(n, x, y, z));
    // the cuisse: the front-outer half of a fat riveted capsule
    const cu0 = capF(add(H, [0.03, -0.1, 0.03]), add(K, [0.01, 0.2, 0.04]), 0.175, 0.14);
    const fr = nrm([0.55, 0, 0.83]);
    const cuisse: F = (x, y, z) => Math.max(cu0(x, y, z), -dot(sub([x, y, z], L3(H, K, 0.5)), fr) - 0.02);
    rast(thigh, bbox([H, K], 0.26), cuisse, (x, y, z, n) => {
      if (dot(n, fr) < -0.3) return tone(k.IR, n, -0.1);
      return plate(k, n, x, y, z, Math.atan2(x - H[0], z - H[2]) * 0.16, y, [], [1.3], 51);
    }, FL);
    rivets(thigh, cuisse, range(-0.6, 1.4, 0.24).map((t) => [H[0] + Math.sin(t) * 0.1, 1.3, H[2] + 0.03 + Math.cos(t) * 0.1] as V), (p) => [p[0] - H[0], 0, p[2] - H[2]], k.IR);
    // the steam cylinder on the outer thigh: brass flanges bolted round, its rod driving the knee wheel
    const cy0: V = [H[0] + 0.21, 1.56, 0.06], cy1: V = [H[0] + 0.21, 1.26, 0.06];
    const cyl = Un(0.01, [cylF(cy0, cy1, 0.12), cylF(add(cy0, [0, 0.02, 0]), add(cy0, [0, -0.03, 0]), 0.145), cylF(add(cy1, [0, 0.03, 0]), add(cy1, [0, -0.02, 0]), 0.145)]);
    rast(thigh, boxAround(L3(cy0, cy1, 0.5), 0.3), cyl, (x, y, z, n) => {
      if (Math.hypot(x - cy0[0], z - cy0[2]) > 0.125) return brassP(k.TR, n, x, y, z);
      return plate(k, n, x, y, z, Math.atan2(x - cy0[0], z - cy0[2]) * 0.12, y, [], [1.41], 53);
    }, FL);
    for (const yy of [cy0[1] - 0.005, cy1[1] + 0.005]) rivets(thigh, cyl, range(0, Math.PI * 2 - 0.01, Math.PI / 5).map((t) => [cy0[0] + Math.sin(t) * 0.13, yy, cy0[2] + Math.cos(t) * 0.13] as V), [0, yy > 1.4 ? 1 : -1, 0], k.TR, 0.016);
    const rod = capF(add(cy1, [0, -0.02, 0]), add(K, [0.25, 0.11, 0.06]), 0.026, 0.026);
    rast(thigh, bbox([cy1, K], 0.2), rod, (_x, _y, _z, n) => tone(STEEL, n, 0.2), METAL);
    rb.sockM('hs_thigh_l', 'thigh_l', L3(H, K, 0.45));
  }
  const shin = rb.pm('shin_l', 'thigh_l', K);
  {
    const tib = Un(0.04, [ellF(K, [0.11, 0.1, 0.11]), capF(add(K, [0, -0.06, 0]), add(A, [0, 0.06, 0]), 0.085, 0.065)]);
    rast(shin, bbox([K, A], 0.2), tib, (x, y, z, n) => boneP(n, x, y, z));
    const gr0 = capF(add(K, [0, -0.1, 0.02]), add(A, [0, 0.14, 0.02]), 0.15, 0.12);
    const fr = nrm([0.3, 0, 0.95]);
    const greave: F = (x, y, z) => Math.max(gr0(x, y, z), -dot(sub([x, y, z], L3(K, A, 0.5)), fr) - 0.02);
    rast(shin, bbox([K, A], 0.22), greave, (x, y, z, n) => {
      if (dot(n, fr) < -0.3) return tone(k.IR, n, -0.1);
      return plate(k, n, x, y, z, Math.atan2(x - K[0], z - K[2]) * 0.14, y, [], [0.66], 55);
    }, FL);
    rivets(shin, greave, range(0.75, 0.95, 0.1).map((y) => [K[0], y, K[2] + 0.05] as V), [0.3, 0, 0.95], k.IR);
    // the drive wheel on the outer knee: a red spoked wheel, steel tyre, brass hub and crank pin, iron counterweight
    const Kw: V = add(K, [0.2, -0.01, 0.0]);
    const wheel: F = (x, y, z) => {
      const dx = x - Kw[0], dy = y - Kw[1], dz = z - Kw[2];
      const rr = Math.hypot(dy, dz), th = Math.atan2(dz, dy);
      const rim = Math.max(Math.abs(rr - 0.235) - 0.032, Math.abs(dx) - 0.04);
      const th0 = Math.round(th / (Math.PI / 5)) * (Math.PI / 5);
      const sp = Math.max(rr * Math.abs(Math.sin(th - th0)) - 0.02, rr - 0.22, Math.abs(dx) - 0.022);
      const hub = Math.max(rr - 0.07, Math.abs(dx) - 0.06);
      const cw = Math.max(Math.abs(rr - 0.14) - 0.06, Math.abs(wrapA(th - Math.PI)) * rr - 0.1, Math.abs(dx) - 0.03);
      return Math.min(rim, sp, hub, cw);
    };
    const pin = capF(add(Kw, [0.03, 0.11, 0.06]), add(Kw, [0.09, 0.11, 0.06]), 0.026, 0.026);
    rast(shin, boxAround(Kw, 0.3), wheel, (x, y, z, n) => {
      const rr = Math.hypot(y - Kw[1], z - Kw[2]);
      if (rr > 0.25) return tone(STEEL, n, 0.15); // the tyre
      if (rr < 0.07) return brassP(k.TR, n, x, y, z);
      if (rr > 0.08 && rr < 0.2 && Math.abs(wrapA(Math.atan2(z - Kw[2], y - Kw[1]) - Math.PI)) * rr < 0.1) return ironP(k, n, x, y, z, 57);
      return rr > 0.2 && Math.abs(rr - 0.212) < 0.008 ? k.TR.lt : tone(k.RD, n, 0.1);
    }, FL);
    rast(shin, boxAround(Kw, 0.2), pin, (x, y, z, n) => brassP(k.TR, n, x, y, z), METAL);
    // the iron-shod boot: a heavy riveted shoe, a brass toe cap, a sole plate
    const boot = Un(0.05, [boxF([A[0], 0.16, A[2] + 0.08], [0.16, 0.15, 0.26], 0.07), ellF([A[0], 0.13, A[2] + 0.32], [0.16, 0.13, 0.15]), capF(add(A, [0, 0.12, 0]), add(A, [0, -0.1, -0.02]), 0.13, 0.14)]);
    const bootF: F = (x, y, z) => Math.max(boot(x, y, z), -y);
    rast(shin, [[A[0] - 0.24, 0, A[2] - 0.25], [A[0] + 0.24, 0.52, A[2] + 0.52]], bootF, (x, y, z, n) => {
      if (y < 0.045) return tone(k.IR, n, -0.25); // the sole plate
      if (z > A[2] + 0.26 && y < 0.24) return brassP(k.TR, n, x, y, z);
      return plate(k, n, x, y, z, x + z, y, [], [0.18], 59);
    }, FL);
    rivets(shin, bootF, range(-0.12, 0.3, RP).flatMap((z) => [[A[0] + 0.1, 0.06, A[2] + z], [A[0] - 0.1, 0.06, A[2] + z]] as V[]), (p) => [Math.sign(p[0] - A[0]), 0, 0], k.IR, 0.018);
  }

  // ---------------------------------------------------------------- symmetry, sockets, meta
  rb.mirrorLR();
  rb.sockM('hs_thigh_r', 'thigh_r', fx(L3(H, K, 0.45), -1));
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, y + 1)));
  const spec = rb.build({});
  parentsFirst(spec);
  spec.meta = {
    kind: 'ironclad',
    tier: T,
    boss: true,
    height: +(top * VSD).toFixed(2),
    radius: 0.85,
    headY: at([0, 0.16, 0])[1],
    eyes: 'voxel',
    defaultExpression: 'angry',
    expressions: defaultExpressions(BOSS_EXPR),
    plates: ['helm', 'pauldron_l', 'pauldron_r', 'chest', 'shield'],
  };
  return spec;
}

/** Rig.ts wires each part to a parent built before it: put parents first (stable) */
function parentsFirst(spec: RigSpec) {
  const done = new Set<string>(), out: typeof spec.parts = [];
  let left = [...spec.parts];
  while (left.length) {
    const next = left.filter((p) => !p.parent || done.has(p.parent));
    if (!next.length) throw new Error('ironclad: a part has no parent');
    for (const p of next) (out.push(p), done.add(p.name));
    left = left.filter((p) => !done.has(p.name));
  }
  spec.parts = out;
}
