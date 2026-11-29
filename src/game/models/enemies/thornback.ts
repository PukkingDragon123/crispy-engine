// OLD THORNBACK, the horned-lizard patriarch (miniboss), sculpted to the art rules in models/CONTRACT.md
// with the SDF method of enemies/sethos.ts. True scale at 1/36 m: 6 m nose to tail, 2.5 m to the tips of
// the crown, legs splayed 4.3 m wide, the old saguaro on its back rising to about 3.8 m.
//
// Real anatomy, after Phrynosoma (horned lizards) and Moloch (the thorny devil):
//  - the head: a short, wide, flat-topped skull plated in polygonal scales, heavy brow ridges with
//    supraocular spikes, a bone crown of six long curved horns (the occipital pair and two temporal
//    horns a side, one chipped), squamosal spikes down the temples, a downturned mouth with labial
//    scales, the gular fringe of spikes along the lower jaw, a dark tear streak under each eye;
//    modelled eyes with a copper iris, radial striae, a round pupil, a light catch and scaled lids.
//  - the body: a broad dome, every dorsal row set with individually shaped thorns (curved, tapered,
//    ringed at the base, six striae down the shaft, an ivory tip; a few snapped), granular scales
//    between them, the lateral abdominal fringe of two thorn rows down each flank, transverse ventral
//    scale rows; desert camouflage in rust, umber and bone (paired umber blotches with a dark leading
//    edge and a pale trailing rim, a bone vertebral stripe), three old healed claw scars.
//  - the saguaro: a gnarled old cactus grown out of a cracked scute (the plate split into shards
//    round a basin of packed earth): 12 ribs, felted areoles with spine clusters along every crest,
//    a drought waist, corky bark at the boot, a woodpecker hole, a raised arm and a drooping arm,
//    cream blooms and a red fruit.
//  - splayed limbs with banded scales and spines, five long clawed digits per foot; a short, wide,
//    flattened tail ringed with thorns.
// Rig (faces +Z, origin on the ground under the chest): body (root) > head > jaw, eye_l/_r, horn_l/_r
// (occipital), crown_l/_r (temporal pairs); body > frill_l/_r (the lateral fringe, flares about Z),
// leg_fl/fr/bl/br > foot_*, tail1 > tail2 > tail3, cactus. Sockets eye_tip_l/_r (the blood squirts),
// mouth, head_top, back. meta.hit lists the hit spheres (bosses/Thornback.ts).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, VF } from './real/sculpt';
import type { Sc } from './real/sculpt';
import { F, L3, Paint, Ramp, Un, V, add, capF, carve, cross, dot, ellF, faceUV, facets, frac, grad, ihash, lerp, lit, loft, mul, nrm, punct, rast, shd, smax, smin, sstep, sub, tone, wrapA } from './sdf';
import { along, bbox, scaleCell } from '../nile/sdfBoss';
import { jawExpressions } from './frog';

const VS = 1 / 36;
const TAU = Math.PI * 2;

const RUST: Ramp = { hi: 0xcf8a52, lt: 0xae6a3a, base: 0x8c4e2a, sh: 0x66371c, dk: 0x3a1e0e };
const UMBER: Ramp = { hi: 0x7e5e44, lt: 0x624530, base: 0x4a3222, sh: 0x332216, dk: 0x1c120a };
const BONE: Ramp = { hi: 0xf4e8cc, lt: 0xe0cca6, base: 0xc4ab82, sh: 0x9a825c, dk: 0x5e4e36 };
const CLAW: Ramp = { hi: 0x8a7a68, lt: 0x5e5044, base: 0x3e342c, sh: 0x28211c, dk: 0x14100c };
const CACT: Ramp = { hi: 0xa4b878, lt: 0x749252, base: 0x55733a, sh: 0x3c5428, dk: 0x223218 };
const BARK: Ramp = { hi: 0xaa9a82, lt: 0x887862, base: 0x6a5c4a, sh: 0x4a4034, dk: 0x29231d };
const MOUTH = { lip: 0xb06454, wall: 0x8a3a34, deep: 0x4a1a16, tongue: 0xc0685e };
const IRIS = { hi: 0xffcf72, base: 0xd88a2a, dk: 0x8a4612, ring: 0x2a160a, pupil: 0x070504, glint: 0xffffff };
const SPINE = { felt: 0xcabda0, mid: 0x958670, tip: 0x6e604e };
const BLOOM = { petal: 0xf6f0de, petalSh: 0xd6cbb0, heart: 0xf0be3c, fruit: 0xc4303a, fruitLt: 0xe8606a };

const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** walk down from above to the first point inside f */
function surfDown(f: F, x: number, z: number, y0 = 3.2): number | null {
  for (let y = y0; y > 0; y -= VS * 0.5) if (f(x, y, z) < 0) return y;
  return null;
}
/** walk out from an inside point along dir to the first point outside f */
function surfOut(f: F, from: V, dir: V, max = 2.5): V | null {
  for (let s = 0; s < max; s += VS * 0.5) {
    const p = add(from, mul(dir, s));
    if (f(p[0], p[1], p[2]) > 0) return p;
  }
  return null;
}

// ---------------------------------------------------------------- the frame (metres, rig space; left = +x)
const B0: V = [0, 1.15, 0];
const H0: V = [0, 1.5, 1.86];
const J0: V = [0, 1.46, 1.98];
const CBX = -0.32, CBZ = -0.42;

// the trunk: a broad dome on a flat belly, shoulders, hips, the lateral fringe flange and the neck
const trunkCore = Un(0.26, [
  ellF([0, 1.2, -0.1], [1.2, 0.6, 1.55]),
  ellF([0, 1.5, -0.15], [0.95, 0.6, 1.22]),
  ellF([0, 1.32, 0.95], [1.0, 0.55, 0.72]),
  ellF([0, 1.22, -1.15], [0.92, 0.5, 0.7]),
  ellF([0, 1.02, -0.1], [1.42, 0.26, 1.38]),
  ellF([0, 1.44, 1.62], [0.6, 0.48, 0.52]),
]);
const bodyF0: F = (x, y, z) => smax(trunkCore(x, y, z), 0.62 - y, 0.1);
const CBY = surfDown(bodyF0, CBX, CBZ) ?? 2.0;
// the cracked scute the saguaro grew out of: radial cracks and the ring where the plate broke away
const CRACKS = [0.3, 1.42, 2.46, 3.55, 4.62, 5.6];
function crackDist(dx: number, dz: number, r: number) {
  const a = Math.atan2(dz, dx);
  let best = Math.abs(r - (0.5 + 0.03 * Math.sin(a * 5)));
  CRACKS.forEach((c, k) => {
    if (r > 0.17 + 0.05 * (k % 2)) best = Math.min(best, Math.abs(wrapA(a - c - 0.16 * Math.sin(r * 24 + k * 1.7))) * r);
  });
  return best;
}
const bodyF: F = (x, y, z) => {
  let d = bodyF0(x, y, z);
  if (y > CBY - 0.45) {
    const dx = x - CBX, dz = z - CBZ, r = Math.hypot(dx, dz);
    if (r < 0.66) {
      const plate = 1 - sstep(0.46, 0.64, r);
      d -= plate * 0.045 * (1 - 0.45 * sstep(0.2, 0.5, r)); // the shards stand proud, heaved up by the roots
      d += plate * 0.05 * (1 - sstep(0, VS * 1.4, crackDist(dx, dz, r))); // the cracks sink
      d += 0.06 * (1 - sstep(0.12, 0.24, r)); // the basin of packed earth round the trunk
    }
  }
  return d;
};

// ---------------------------------------------------------------- camouflage (designed shapes, not noise)
// paired dorsal blotches: [z, |x|, rx, rz]; each has a dark leading edge and a pale trailing rim
const BLOT: [number, number, number, number][] = [
  [1.5, 0.34, 0.3, 0.24],
  [0.92, 0.52, 0.34, 0.22],
  [0.3, 0.6, 0.36, 0.24],
  [-0.36, 0.58, 0.34, 0.22],
  [-0.98, 0.5, 0.3, 0.2],
  [-1.45, 0.36, 0.24, 0.16],
];
/** 0 ground (rust), 1 blotch (umber), 2 its dark leading edge, 3 its pale rim, 4 the vertebral stripe */
function camo(x: number, z: number): number {
  const ax = Math.abs(x), sd = x > 0 ? 1 : -1;
  if (ax < 0.07 + 0.025 * Math.sin(z * 11)) return 4;
  for (const [bz0, bx, rx, rz] of BLOT) {
    const bz = bz0 + 0.05 * sd * Math.sin(bz0 * 7);
    const u = (ax - bx) / rx, v = (z - bz) / rz;
    const e = Math.hypot(u, v) * (1 + 0.12 * Math.sin(Math.atan2(v, u) * 5 + bz0 * 3 + sd));
    if (e < 1) return e > 0.7 && v > 0.15 ? 2 : 1;
    if (e < 1.24 && v < -0.05) return 3;
  }
  return 0;
}
const zoneRamp = (k: number) => (k === 1 || k === 2 ? UMBER : k === 3 || k === 4 ? BONE : RUST);
/** three old claw scars raked across the back, healed pale */
function scar(x: number, z: number): number {
  const a: V = [0.78, 0, 0.62], b: V = [0.02, 0, -0.22];
  const d = sub(b, a), L = Math.hypot(d[0], d[2]);
  const ux = d[0] / L, uz = d[2] / L;
  const px = x - a[0], pz = z - a[2];
  const s = px * ux + pz * uz;
  if (s < 0 || s > L) return 0;
  const w = px * -uz + pz * ux;
  for (const o of [-0.075, 0, 0.075]) {
    const q = Math.abs(w - o - 0.012 * Math.sin(s * 18));
    const taper = Math.sin((Math.PI * s) / L);
    if (q < VS * 0.65 * (0.5 + taper)) return 1;
    if (q < VS * 1.6 && w - o > 0) return 2;
  }
  return 0;
}

// ---------------------------------------------------------------- thorns: every one individually shaped
interface Thorn {
  b: V;
  m: V;
  t: V;
  r0: number;
  broken: boolean;
  ramp: Ramp;
}
function mkThorn(p: V, n: V, lean: V, L: number, r0: number, ramp: Ramp, broken = false): Thorn {
  const d0 = nrm(add(n, mul(lean, 0.3)));
  const d1 = nrm(add(n, mul(lean, 1.2)));
  const b = sub(p, mul(n, r0 * 0.55));
  const m = add(b, mul(d0, L * 0.52));
  return { b, m, t: add(m, mul(d1, L * (broken ? 0.14 : 0.5))), r0, broken, ramp };
}
function drawThorn(s: Sc, th: Thorn) {
  const r0 = th.r0;
  const A = capF(th.b, th.m, r0, r0 * 0.5), B = capF(th.m, th.t, r0 * 0.5, th.broken ? r0 * 0.42 : VS * 0.35);
  const mound = ellF(th.b, [r0 * 1.45, r0 * 1.45, r0 * 1.45]);
  const f: F = (x, y, z) => smin(smin(A(x, y, z), B(x, y, z), r0 * 0.35), mound(x, y, z), r0 * 0.7);
  const l1 = dist(th.b, th.m), l2 = dist(th.m, th.t), tot = l1 + l2;
  const ax = nrm(sub(th.t, th.b));
  const sd = nrm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), up = cross(sd, ax);
  rast(s, bbox([th.b, th.m, th.t], r0 * 1.9 + VS * 2), f, (x, y, z, n) => {
    const p: V = [x, y, z];
    const a1 = along(p, th.b, th.m);
    const sa = a1 < 0.999 ? a1 * l1 : l1 + along(p, th.m, th.t) * l2;
    const tt = sa / tot;
    if (tt < 0.15) {
      // the tubercle it rises from: rings of small scales
      const c = tone(th.ramp, n, -0.05);
      return frac(dist(p, th.b) / (VS * 1.7)) < 0.38 ? shd(th.ramp, c) : c;
    }
    if (th.broken && tt > 0.58) return tone(BONE, n, 0.35); // the snapped end, pale
    const q = sub(p, th.b);
    const groove = frac((Math.atan2(dot(q, up), dot(q, sd)) * 6) / TAU) < 0.15; // six striae down the shaft
    if (tt < 0.4) {
      const c = tone(UMBER, n, 0.05);
      return groove ? shd(UMBER, c) : c;
    }
    if (tt < 0.68) {
      const c = tone(RUST, n, -0.05);
      return groove ? shd(RUST, c) : c;
    }
    const c = tone(BONE, n, tt > 0.84 ? 0.3 : -0.1);
    return groove && tt < 0.84 ? shd(BONE, c) : c;
  });
}

// ---------------------------------------------------------------- ribbed cactus limbs
interface RibLimb {
  f: F;
  lf: ReturnType<typeof loft>;
  pts: V[];
  ref: V;
}
const RIBS = 12;
function ribLimb(pts: V[], R: (t: number) => number, ref: V, depth = 0.024): RibLimb {
  const lf = loft(pts, R, R, { ref, n: 2 });
  const f: F = (x, y, z) => {
    const d = lf.f(x, y, z);
    if (d > 0.06) return d;
    const [t, u, v] = lf.at(x, y, z);
    return d + depth * (0.5 - 0.5 * Math.cos(RIBS * Math.atan2(v, u))) * sstep(0, 0.05, t);
  };
  return { f, lf, pts, ref };
}
function crPt(pts: V[], g: number): V {
  const P = (k: number) => pts[Math.max(0, Math.min(pts.length - 1, k))];
  const k = Math.max(0, Math.min(pts.length - 2, Math.floor(g))), t = g - k;
  const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
  const cr = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t);
  return [cr(0), cr(1), cr(2)];
}
const dome = (r: number, t0: number) => (t: number) => (t < t0 ? r : r * Math.sqrt(Math.max(0.02, 1 - ((t - t0) / (1 - t0)) ** 2 * 0.92)));

// ====================================================================== the build
let memo: RigSpec | null = null;
export function thornbackSculpt(): RigSpec {
  if (!memo) memo = build();
  return memo;
}

function build(): RigSpec {
  const rb = new RBm('thorny_lizard_boss', VS);

  // ---------------------------------------------------------------- body
  const body = rb.pm('body', undefined, B0);
  rast(body, [[-1.6, 0.5, -1.8], [1.6, 2.4, 2.25]], bodyF, (x, y, z, n) => {
    const dx = x - CBX, dz = z - CBZ, r = Math.hypot(dx, dz);
    if (r < 0.62 && y > CBY - 0.3) {
      if (r < 0.22) {
        // packed earth and grit in the basin
        const c = tone(UMBER, n, 0.1);
        return punct(x, z, VS, 3) ? shd(UMBER, c) : frac((x + z * 0.6) / (VS * 5)) < 0.2 ? lit(UMBER, c) : c;
      }
      if (crackDist(dx, dz, r) < VS * 1.1) return UMBER.dk;
      if (r < 0.56) {
        // the old scute: weathered bone with concentric growth rings and pitting
        const c = tone(BONE, n, -0.12);
        if (frac(r / 0.055) < 0.2) return shd(BONE, c);
        return punct(x, z, VS, 4) ? shd(BONE, c) : c;
      }
    }
    // the pale belly: transverse rows of ventral scales
    if (y < 0.8 || n[1] < -0.4) {
      const c = tone(BONE, n, 0.05);
      const k = scaleCell(x + 2, z, 0.1, 0.08, VS, 0);
      return k === 1 ? shd(BONE, c) : c;
    }
    const zone = y > 1.05 ? camo(x, z) : 0;
    const ramp = zoneRamp(zone);
    let c = tone(ramp, n, zone === 3 ? 0.1 : 0);
    if (zone === 2) c = shd(UMBER, c);
    if (y > 1.75) {
      const sc = scar(x, z);
      if (sc === 1) return BONE.lt;
      if (sc === 2) return shd(ramp, c);
    }
    // enlarged tubercles on a coarse staggered grid, granular scales between them
    const [a, b] = faceUV(x, y, z, n);
    const row = Math.floor(b / 0.28);
    const ta = frac(a / 0.28 + (row & 1) * 0.5) - 0.5, tb = frac(b / 0.28) - 0.5;
    const td = Math.hypot(ta, tb) * 0.28;
    if (td < 0.03) return lit(ramp, c);
    if (td < 0.047) return shd(ramp, c);
    return scaleCell(a, b, 0.15, 0.12, VS, 0.5) === 1 ? shd(ramp, c) : c;
  });
  // dorsal thorns, four rows a side either side of the bare vertebral stripe, sized by row and shrinking toward the tail
  const ROWS = [0.4, 0.66, 0.9, 1.1];
  const RF = [0.85, 1.0, 0.95, 0.72];
  for (const s of [1, -1])
    ROWS.forEach((rx, ri) => {
      for (let k = 0; k < 20; k++) {
        const z = 1.74 - k * 0.27 - (ri & 1) * 0.135;
        if (z < -1.55) break;
        const x = s * rx * (1 - 0.2 * sstep(0.7, 1.75, Math.abs(z + 0.1)));
        if (Math.hypot(x - CBX, z - CBZ) < 0.64) continue;
        const y = surfDown(bodyF, x, z);
        if (y === null || y < 1.25) continue;
        const n = grad(bodyF, x, y, z, VS);
        const h = ihash(ri * 31 + (s > 0 ? 7 : 0), k, 5);
        const zf = z > 1.25 ? 1.22 : z < -1.0 ? 0.78 : 1;
        const L = 0.27 * RF[ri] * zf * (0.82 + 0.36 * h);
        drawThorn(body, mkThorn([x, y, z], n, [s * 0.06 * ri, 0.1, -1], L, L * 0.23, zoneRamp(camo(x, z)), h > 0.92));
      }
    });
  // the great nuchal pair behind the crown
  for (const s of [1, -1]) {
    const x = s * 0.3, z = 1.22, y = surfDown(bodyF, x, z)!;
    drawThorn(body, mkThorn([x, y, z], grad(bodyF, x, y, z, VS), [s * 0.25, 0.3, -1], 0.36, 0.085, UMBER));
  }

  // ---------------------------------------------------------------- the lateral fringe (flares)
  for (const s of [1, -1]) {
    const fr = rb.pm(s > 0 ? 'frill_l' : 'frill_r', 'body', [s * 1.22, 1.02, -0.1]);
    for (const row of [0, 1])
      for (let k = 0; k < 10; k++) {
        const z = 0.98 - k * 0.245 - row * 0.12;
        const p = surfOut(bodyF, [s * 0.6, row ? 0.98 : 1.14, z], [s, 0, 0]);
        if (!p) continue;
        const n = grad(bodyF, p[0], p[1], p[2], VS);
        const L = (row ? 0.3 : 0.22) * (0.72 + 0.5 * Math.sin((Math.PI * (k + 0.5)) / 10)) * (0.88 + 0.24 * ihash(k, row, s > 0 ? 9 : 13));
        drawThorn(fr, mkThorn(p, n, [s * 0.2, row ? -0.25 : 0.05, -1], L, L * 0.22, RUST));
      }
  }

  // ---------------------------------------------------------------- head
  const head = rb.pm('head', 'body', H0);
  const cranium = ellF([0, 1.66, 2.12], [0.74, 0.34, 0.52]);
  const temples = [1, -1].map((s) => ellF([s * 0.58, 1.6, 1.98], [0.32, 0.3, 0.4]));
  const snout = ellF([0, 1.54, 2.55], [0.44, 0.25, 0.3]);
  const chin = ellF([0, 1.4, 2.25], [0.58, 0.22, 0.5]);
  const nape = ellF([0, 1.52, 1.86], [0.6, 0.4, 0.34]);
  const brows = [1, -1].map((s) => capF([s * 0.3, 1.88, 2.5], [s * 0.66, 1.88, 2.2], 0.085, 0.115));
  const headCore = Un(0.13, [cranium, ...temples, snout, chin, nape]);
  const headF: F = (x, y, z) => smin(smax(headCore(x, y, z), y - 1.93, 0.07), Math.min(brows[0](x, y, z), brows[1](x, y, z)), 0.06);
  const mouthY = (z: number, x: number) => 1.47 + (z - 2.0) * 0.075 - x * x * 0.06;
  const isJaw = (x: number, y: number, z: number) => z > 1.96 && y < mouthY(z, x);
  const cav = ellF([0, 1.49, 2.42], [0.32, 0.045, 0.34]);
  const ER = 0.1;
  const eyeC = (s: number): V => [s * 0.57, 1.735, 2.34];
  const look = (s: number) => nrm([s * 0.9, 0.06, 0.44]);
  const headPaint: Paint = (x, y, z, n) => {
    const cv = cav(x, y, z);
    if (cv < VS * 1.6 && headF(x, y, z) < -VS * 1.2) return cv < -0.02 ? MOUTH.deep : z > 2.62 ? MOUTH.lip : MOUTH.wall;
    const my = mouthY(z, x);
    if (z > 1.96 && n[1] < 0.6) {
      if (Math.abs(y - my) < VS * 0.6) return UMBER.dk; // the lip seam
      if (Math.abs(y - my) < 0.06) {
        // labial scales, a row above and below the seam
        const c = tone(RUST, n, 0.3);
        return frac(z / 0.055 + (y > my ? 0 : 0.5)) < 0.22 ? shd(RUST, c) : c;
      }
    }
    if (n[1] < -0.4) {
      const c = tone(BONE, n, 0.1);
      return scaleCell(x + 2, z, 0.08, 0.07, VS, 0.5) === 1 ? shd(BONE, c) : c; // the gular scales
    }
    for (const s of [1, -1]) {
      // the tear streak: a dark bar from the eye down to the jaw (the blood runs down it)
      const e = eyeC(s);
      const a: V = [e[0] + s * 0.03, e[1] - 0.08, e[2] - 0.02], b: V = [s * 0.68, 1.43, 2.08];
      if (dist([x, y, z], L3(a, b, along([x, y, z], a, b))) < 0.05) {
        const c = tone(UMBER, n, 0);
        return facets(x, y, z, 0.07)[0] < VS * 0.5 ? UMBER.dk : c;
      }
      // dark marks between the horn bases
      if (Math.hypot(x - s * 0.28, z - 1.98) < 0.075 && y > 1.8) return tone(UMBER, n, 0);
    }
    const top = y > 1.8 && n[1] > 0.35;
    const ramp = top ? BONE : RUST;
    const c = tone(ramp, n, top ? -0.15 : 0.05);
    // polygonal head plates: big on the skull table, smaller down the snout and cheeks
    const [ed] = facets(x, y, z, top ? 0.1 : 0.075);
    if (ed < VS * 0.55) return shd(ramp, c);
    if (top && ed > 0.03) return punct(x, z, VS, 4) ? shd(ramp, c) : c;
    return ed > 0.022 && n[1] > 0.5 ? lit(ramp, c) : c;
  };
  const hbox: [V, V] = [[-1.0, 1.0, 1.4], [1.0, 2.1, 3.1]];
  rast(head, hbox, headF, headPaint, 0, (x, y, z) => !isJaw(x, y, z));
  const jaw = rb.pm('jaw', 'head', J0);
  rast(jaw, hbox, headF, headPaint, 0, isJaw);
  for (const part of [head, jaw]) carve(part, hbox, cav);
  // the tongue (an ant-eater's, short and thick)
  rast(jaw, hbox, ellF([0, 1.455, 2.42], [0.2, 0.035, 0.28]), (x, _y, z, n) => (frac((z + Math.abs(x) * 0.4) / 0.05) < 0.25 ? MOUTH.wall : tone({ hi: 0xe08a80, lt: 0xd0786e, base: MOUTH.tongue, sh: 0xa0544c, dk: 0x6a3430 }, n, 0)));
  // nostrils
  for (const s of [1, -1]) carve(head, hbox, ellF([s * 0.15, 1.68, 2.8], [0.035, 0.022, 0.04]));
  // the gular fringe: enlarged spiked scales down each side of the lower jaw
  for (const s of [1, -1])
    for (let k = 0; k < 6; k++) {
      const z = 2.04 + k * 0.115, y = mouthY(z, 0.45) - 0.1;
      const p = surfOut(headF, [0, y, z], [s, -0.15, 0]);
      if (!p) continue;
      const L = 0.12 + 0.05 * Math.sin((Math.PI * (k + 0.5)) / 6);
      drawThorn(jaw, mkThorn(p, grad(headF, p[0], p[1], p[2], VS), [s * 0.3, -0.5, -1], L, L * 0.26, RUST));
    }
  // supraocular spikes along the brows, squamosal spikes down the temples
  for (const s of [1, -1]) {
    for (const [u, L] of [[0.35, 0.13], [0.75, 0.17]] as [number, number][]) {
      const q = L3([s * 0.3, 1.88, 2.5], [s * 0.66, 1.88, 2.2], u);
      const p = surfOut(headF, add(q, [0, -0.04, 0]), nrm([s * 0.3, 1, -0.1]))!;
      drawThorn(head, mkThorn(p, grad(headF, p[0], p[1], p[2], VS), [s * 0.4, 0.2, -1], L, L * 0.27, BONE));
    }
    for (const [q, L] of [[[s * 0.6, 1.62, 2.04], 0.2], [[s * 0.62, 1.5, 2.16], 0.16], [[s * 0.58, 1.4, 2.28], 0.12]] as [V, number][]) {
      const p = surfOut(headF, q, nrm([s, 0.15, -0.25]));
      if (p && !isJaw(p[0], p[1], p[2])) drawThorn(head, mkThorn(p, grad(headF, p[0], p[1], p[2], VS), [s * 0.5, 0, -1], L, L * 0.26, RUST));
    }
  }
  // eyes: sockets, scaled lids, and the modelled eye (copper iris, radial striae, round pupil, a light catch)
  for (const s of [1, -1]) {
    const ec = eyeC(s), lk = look(s);
    carve(head, hbox, ellF(ec, [ER * 1.1, ER * 1.1, ER * 1.1]));
    const lidF: F = (() => {
      const o = ellF(ec, [ER * 1.4, ER * 1.34, ER * 1.4]), i = ellF(add(ec, mul(lk, 0.08)), [ER * 1.16, ER * 0.74, ER * 1.16]);
      return (x: number, y: number, z: number) => smax(o(x, y, z), -i(x, y, z), 0.01);
    })();
    rast(head, [sub(ec, [0.2, 0.2, 0.2]), add(ec, [0.2, 0.2, 0.2])], lidF, (x, y, z, n) => {
      const q = nrm(sub([x, y, z], ec));
      const c = tone(RUST, n, 0.1);
      if (dot(q, lk) > 0.55) return UMBER.dk; // the lid margin
      return frac((Math.atan2(q[1], q[2] * s) * 9) / TAU) < 0.2 ? shd(RUST, c) : c; // bead scales round the lid
    });
    carve(head, hbox, ellF(ec, [ER * 1.01, ER * 1.01, ER * 1.01]));
    const eye = rb.pm(s > 0 ? 'eye_l' : 'eye_r', 'head', ec);
    const sd = nrm(cross(lk, [0, 1, 0])), up = cross(sd, lk);
    rast(eye, [sub(ec, [0.15, 0.15, 0.15]), add(ec, [0.15, 0.15, 0.15])], ellF(ec, [ER, ER, ER]), (x, y, z) => {
      const d = nrm(sub([x, y, z], ec));
      const f = dot(d, lk);
      if (f < 0.35) return IRIS.ring;
      const uu = dot(d, up), ss = dot(d, sd);
      if (uu > 0.34 && uu < 0.56 && ss * s > 0.12 && ss * s < 0.34) return IRIS.glint; // the light catch, up and forward
      if (f > 0.93) return IRIS.pupil;
      if (f < 0.55) return IRIS.dk; // the limbal ring
      if (f < 0.66 || frac((Math.atan2(uu, ss) * 16) / TAU) < 0.2) return IRIS.dk; // radial striae, a dark rim
      return f > 0.86 ? IRIS.hi : IRIS.base;
    }, (c) => (c === IRIS.glint ? VF.SOLID | VF.GLOW | VF.EMISSIVE : c === IRIS.pupil || c === IRIS.ring ? VF.SOLID : VF.SOLID | VF.METAL));
  }

  // ---------------------------------------------------------------- the bone crown: six long curved horns
  const hornLen = (pts: V[]) => pts.reduce((a, p, i) => (i ? a + dist(p, pts[i - 1]) : 0), 0);
  const horn = (s: Sc, pts: V[], r0: number, chip = false) => {
    const R = (t: number) => lerp(r0, VS * 0.45, Math.pow(t, 0.85));
    const lf = loft(pts, (t) => R(t) * 1.12, (t) => R(t) * 0.9, { n: 2 });
    const Lh = hornLen(pts);
    const f: F = chip ? (x, y, z) => {
      const d = lf.f(x, y, z);
      if (d > 0.05) return d;
      const [t, u] = lf.at(x, y, z);
      return t > 0.8 + 0.03 * Math.sin(u * 160) ? Math.max(d, 0.01) : d;
    } : lf.f;
    rast(s, bbox(pts, r0 * 1.6), f, (x, y, z, n) => {
      const [t, u, v] = lf.at(x, y, z);
      if (chip && t > 0.76) return tone(BONE, n, 0.4); // the old break, worn smooth
      if (t < 0.3) {
        // rugose base: growth rings, darkening into the skull
        const ramp = t < 0.1 ? UMBER : BONE;
        const c = tone(ramp, n, -0.12);
        return frac((t * Lh) / 0.045) < 0.3 ? shd(ramp, c) : c;
      }
      const c = tone(BONE, n, t > 0.72 ? 0.25 : 0.02);
      return frac((Math.atan2(v, u) * 7) / TAU + t * 0.7) < 0.13 && t < 0.9 ? shd(BONE, c) : c; // twisting striae
    });
  };
  for (const s of [1, -1]) {
    const S = (p: V): V => [p[0] * s, p[1], p[2]];
    const occ = [[0.18, 1.84, 1.95], [0.22, 2.02, 1.83], [0.29, 2.24, 1.66], [0.36, 2.42, 1.5], [0.41, 2.55, 1.38]].map((p) => S(p as V));
    horn(rb.pm(s > 0 ? 'horn_l' : 'horn_r', 'head', occ[0]), occ, 0.14);
    const cr = rb.pm(s > 0 ? 'crown_l' : 'crown_r', 'head', S([0.55, 1.78, 1.9]));
    horn(cr, [[0.44, 1.82, 1.95], [0.6, 1.98, 1.84], [0.8, 2.17, 1.7], [0.98, 2.33, 1.57], [1.1, 2.43, 1.48]].map((p) => S(p as V)), 0.125);
    horn(cr, [[0.66, 1.68, 1.99], [0.88, 1.79, 1.91], [1.1, 1.93, 1.8], [1.28, 2.07, 1.68], [1.4, 2.17, 1.6]].map((p) => S(p as V)), 0.11, s < 0);
  }

  // ---------------------------------------------------------------- legs: splayed, banded, spined; five clawed digits
  for (const s of [1, -1])
    for (const front of [true, false]) {
      const S: V = front ? [s * 1.0, 1.3, 0.95] : [s * 0.95, 1.2, -1.08];
      const E: V = front ? [s * 1.7, 1.3, 1.16] : [s * 1.76, 1.28, -0.98];
      const W: V = front ? [s * 2.02, 0.3, 1.4] : [s * 2.0, 0.3, -1.36];
      const key = (front ? 'f' : 'b') + (s > 0 ? 'l' : 'r');
      const leg = rb.pm('leg_' + key, 'body', S);
      const upper = Un(0.1, [capF(S, E, front ? 0.25 : 0.28, 0.16), ellF(add(L3(S, E, 0.4), [0, 0.05, 0]), [0.21, 0.2, 0.22])]);
      const lower = Un(0.08, [capF(E, W, 0.18, 0.13), ellF(L3(E, W, 0.26), [0.19, 0.22, 0.19]), ellF(E, [0.19, 0.19, 0.19])]);
      const legF: F = (x, y, z) => smin(upper(x, y, z), lower(x, y, z), 0.08);
      const limbPaint: Paint = (x, y, z, n) => {
        const p: V = [x, y, z];
        const t1 = along(p, S, E), t2 = along(p, E, W);
        const onU = dist(p, L3(S, E, t1)) < dist(p, L3(E, W, t2));
        const [a, b] = onU ? [S, E] : [E, W];
        const t = onU ? t1 : t2, Ls = dist(a, b);
        const ax = nrm(sub(b, a)), sd = nrm(cross(ax, [0, 1, 0])), up = cross(sd, ax);
        const q = sub(p, L3(a, b, t));
        const ang = Math.atan2(dot(q, up), dot(q, sd));
        const band = frac((t * Ls + (onU ? 0 : 0.7)) / 0.36 + (s > 0 ? 0.1 : 0.3));
        const ramp = n[1] < -0.45 ? BONE : RUST;
        const c = band < 0.32 && ramp === RUST ? shd(RUST, tone(RUST, n, 0)) : tone(ramp, n, 0); // soft darker bands
        return scaleCell(ang * 0.2, t * Ls, 0.1, 0.08, VS) === 1 ? shd(ramp, c) : c;
      };
      rast(leg, bbox([S, E, W], 0.42), legF, limbPaint);
      // spines down the outer side of the limb
      const spines: [V, V, number, number][] = [[S, E, 0.4, 0.15], [S, E, 0.72, 0.17], [E, W, 0.22, 0.18], [E, W, 0.5, 0.15]];
      spines.forEach(([a, b, u, L], i) => {
        const ax = nrm(sub(b, a));
        const o = nrm([s, 0.55, front ? 0.1 : -0.1]);
        const dir = nrm(sub(o, mul(ax, dot(o, ax))));
        const p = surfOut(legF, L3(a, b, u), dir);
        if (p) drawThorn(leg, mkThorn(p, grad(legF, p[0], p[1], p[2], VS), [s * 0.2, 0.1, -1], L * (0.85 + 0.3 * ihash(i, s, front ? 1 : 2)), L * 0.25, RUST));
      });
      // the foot: a scaled palm and five long digits with banded lamellae and curved claws
      const foot = rb.pm('foot_' + key, 'leg_' + key, W);
      const palmC: V = [W[0] + s * 0.03, 0.13, W[2] + (front ? 0.06 : -0.02)];
      const palm = ellF(palmC, [0.17, 0.1, 0.19]);
      const ang0 = front ? [-0.55, -0.15, 0.25, 0.65, 1.15] : [-0.4, 0, 0.35, 0.72, 1.45];
      const lens = front ? [0.2, 0.3, 0.36, 0.33, 0.24] : [0.18, 0.28, 0.38, 0.48, 0.3];
      const fwd = front ? 1 : 0.6;
      const digits: { k0: V; k1: V; k2: V; c: F; f: F }[] = ang0.map((a0, i) => {
        const dir = nrm([s * Math.sin(a0), 0, Math.cos(a0) * fwd + (front ? 0 : 0.3)]);
        const k0: V = [palmC[0] + dir[0] * 0.12, 0.12, palmC[2] + dir[2] * 0.12];
        const k1: V = [k0[0] + dir[0] * lens[i] * 0.55, 0.1, k0[2] + dir[2] * lens[i] * 0.55];
        const k2: V = [k0[0] + dir[0] * lens[i], 0.065, k0[2] + dir[2] * lens[i]];
        const tip: V = [k2[0] + dir[0] * 0.085, 0.012, k2[2] + dir[2] * 0.085];
        const f = Un(0.03, [capF(k0, k1, 0.055, 0.045), capF(k1, k2, 0.045, 0.034)]);
        const c = Un(0.02, [capF(k2, L3(k2, tip, 0.55), 0.03, 0.02), capF(add(L3(k2, tip, 0.55), [0, 0.012, 0]), tip, 0.02, 0.006)]);
        return { k0, k1, k2, c, f };
      });
      const footF: F = (x, y, z) => {
        let d = palm(x, y, z);
        for (const g of digits) d = smin(d, Math.min(g.f(x, y, z), g.c(x, y, z)), 0.035);
        return Math.max(d, -y);
      };
      rast(foot, bbox([W, palmC, ...digits.map((g) => g.k2)], 0.25), footF, (x, y, z, n) => {
        const p: V = [x, y, z];
        for (const g of digits)
          if (g.c(x, y, z) < VS * 0.6) {
            const c = tone(CLAW, n, 0.1);
            return n[1] > 0.5 ? lit(CLAW, c) : c;
          }
        if (palm(x, y, z) < VS * 0.6 && dist(p, palmC) < 0.16) {
          const ramp = n[1] < -0.2 ? BONE : RUST;
          const c = tone(ramp, n, 0);
          return scaleCell(x + 2, z, 0.09, 0.075, VS, 0.5) === 1 ? shd(ramp, c) : c;
        }
        // lamellae: transverse bands down each digit
        let best = Infinity, sa = 0;
        for (const g of digits) {
          const t = along(p, g.k0, g.k2), d = dist(p, L3(g.k0, g.k2, t));
          if (d < best) {
            best = d;
            sa = t * dist(g.k0, g.k2);
          }
        }
        const ramp = n[1] < -0.3 ? BONE : RUST;
        const c = tone(ramp, n, 0.05);
        return frac(sa / 0.055) < 0.3 ? shd(ramp, c) : c;
      });
    }

  // ---------------------------------------------------------------- tail: short, wide, flattened, ringed with thorns
  const TP: V[] = [[0, 1.08, -1.25], [0, 0.98, -1.75], [0, 0.78, -2.3], [0, 0.52, -2.78], [0, 0.32, -3.1]];
  const tW = (t: number) => lerp(0.64, 0.04, Math.pow(t, 0.7)), tH = (t: number) => lerp(0.38, 0.04, Math.pow(t, 0.75));
  const tail = loft(TP, tW, tH, { n: 2.2 });
  const tailLen = hornLen(TP);
  const tailPaint: Paint = (x, y, z, n) => {
    const [t, u, v] = tail.at(x, y, z);
    const sa = t * tailLen;
    const ang = Math.atan2(u, v);
    if (v < -0.62 * tH(t)) {
      const c = tone(BONE, n, 0.05);
      return frac(sa / 0.08) < 0.22 ? shd(BONE, c) : c;
    }
    const band = frac(sa / 0.34 + 0.1);
    const ramp = band < 0.34 ? UMBER : band < 0.42 ? BONE : RUST;
    const c = tone(ramp, n, 0);
    return scaleCell(ang * (tW(t) + tH(t)) * 0.5, sa, 0.1, 0.08, VS) === 1 ? shd(ramp, c) : c;
  };
  const TAILS: [string, string, V, number, number][] = [
    ['tail1', 'body', [0, 1.0, -1.55], -2.17, -1.3],
    ['tail2', 'tail1', [0, 0.8, -2.15], -2.64, -2.13],
    ['tail3', 'tail2', [0, 0.56, -2.62], -3.3, -2.6],
  ];
  const tparts: Sc[] = TAILS.map(([nm, par, pv, z0, z1]) => {
    const tp = rb.pm(nm, par, pv);
    rast(tp, [[-0.7, 0, z0], [0.7, 1.6, z1]], tail.f, tailPaint);
    return tp;
  });
  for (let k = 0; k < 7; k++) {
    const z = -1.62 - k * 0.22;
    const pi = z > -2.15 ? 0 : z > -2.62 ? 1 : 2;
    const c = crPt(TP, ((z + 1.25) / -1.85) * (TP.length - 1));
    const fall = 1 - k / 8;
    for (const s of [1, -1])
      for (const [dir, L] of [[[s, -0.1, 0], 0.22], [[s * 0.65, 0.75, 0], 0.17]] as [V, number][]) {
        const p = surfOut(tail.f, [0, c[1], z], nrm(dir));
        if (p) drawThorn(tparts[pi], mkThorn(p, grad(tail.f, p[0], p[1], p[2], VS), [s * 0.15, 0, -1], L * fall * (0.85 + 0.3 * ihash(k, s, L * 100)), L * fall * 0.25, RUST));
      }
  }

  // ---------------------------------------------------------------- the old saguaro, grown out of the cracked scute
  const C0: V = [CBX, CBY - 0.15, CBZ];
  const trunkPts: V[] = [C0, [CBX + 0.04, CBY + 0.45, CBZ - 0.03], [CBX - 0.03, CBY + 0.95, CBZ + 0.03], [CBX + 0.02, CBY + 1.4, CBZ], [CBX, CBY + 1.72, CBZ]];
  const trunkR = (t: number) => dome(0.25 * (1 - 0.16 * t) * (1 - 0.1 * Math.exp(-(((t - 0.5) / 0.07) ** 2))), 0.9)(t);
  const trunk = ribLimb(trunkPts, trunkR, [1, 0, 0]);
  const a0 = crPt(trunkPts, 0.42 * 4), a1 = crPt(trunkPts, 0.64 * 4);
  const armA = ribLimb([add(a0, [0.06, 0, 0]), add(a0, [-0.34, 0.02, 0.02]), add(a0, [-0.54, 0.2, 0]), add(a0, [-0.6, 0.56, -0.02]), add(a0, [-0.59, 0.95, 0])], dome(0.15, 0.88), [0, 0, 1], 0.022);
  const armB = ribLimb([add(a1, [0, 0, 0.06]), add(a1, [0, -0.04, -0.3]), add(a1, [0.02, -0.3, -0.48]), add(a1, [0.03, -0.3, -0.64]), add(a1, [0.02, 0.02, -0.72]), add(a1, [0, 0.36, -0.7])], dome(0.12, 0.88), [1, 0, 0], 0.02);
  const hole: V = add(crPt(trunkPts, 0.56 * 4), [0.05, 0, 0.17]);
  const cactF: F = (x, y, z) => smin(smin(trunk.f(x, y, z), armA.f(x, y, z), 0.07), armB.f(x, y, z), 0.06);
  const cactus = rb.pm('cactus', 'body', [CBX, CBY, CBZ]);
  const cbox: [V, V] = [[CBX - 0.95, CBY - 0.3, CBZ - 1.1], [CBX + 0.5, CBY + 1.95, CBZ + 0.5]];
  rast(cactus, cbox, cactF, (x, y, z, n) => {
    const ft = trunk.f(x, y, z), fa = armA.f(x, y, z), fb = armB.f(x, y, z);
    const lim = ft <= fa && ft <= fb ? trunk : fa <= fb ? armA : armB;
    const [t, u, v] = lim.lf.at(x, y, z);
    const th = Math.atan2(v, u);
    const valley = 0.5 - 0.5 * Math.cos(RIBS * th);
    if (dist([x, y, z], hole) < 0.085) return frac(dist([x, y, z], hole) / 0.03) < 0.35 ? BARK.sh : tone(BARK, n, 0.1); // the healed callus round the hole
    if (lim === trunk && t < 0.17 + 0.03 * Math.sin(th * 3)) {
      // corky bark on the old boot: horizontal fissures, the ribs split darker
      const c = tone(BARK, n, 0);
      return valley > 0.75 ? BARK.dk : frac(y / 0.045) < 0.28 ? shd(BARK, c) : c;
    }
    const c = tone(CACT, n, 0.05);
    if (valley > 0.82) return CACT.dk;
    if (valley < 0.08) return lit(CACT, c); // the rib crest
    return valley > 0.45 && frac(y / 0.05) < 0.22 ? shd(CACT, c) : c; // fine growth lines down the grooves
  });
  carve(cactus, cbox, ellF(hole, [0.038, 0.055, 0.045]));
  // areoles down every rib crest: a pale felt pad and a short central spine raking down
  for (const lim of [trunk, armA, armB]) {
    const n = lim.pts.length - 1;
    let acc = 0.04;
    let prev = crPt(lim.pts, 0);
    for (let g = 0.02; g < n - 0.04; g += 0.01) {
      const C = crPt(lim.pts, g);
      acc += dist(C, prev);
      prev = C;
      if (acc < 0.14) continue;
      acc = 0;
      if (lim === trunk && g < 0.2 * n) continue; // none on the bark
      const T = nrm(sub(crPt(lim.pts, g + 0.01), crPt(lim.pts, g - 0.01)));
      const S = nrm(sub(lim.ref, mul(T, dot(lim.ref, T)))), U = cross(T, S);
      for (let k = 0; k < RIBS; k++) {
        const th = (k / RIBS) * TAU;
        const dir = add(mul(S, Math.cos(th)), mul(U, Math.sin(th)));
        const p = surfOut(cactF, C, dir, 0.4);
        if (!p || dist(p, C) > 0.24) continue;
        if (p[1] < CBY + 0.05) continue;
        cactus.dot(p, SPINE.felt);
        const cs = add(p, mul(nrm(add(dir, mul(T, -0.7))), 0.07));
        cactus.line(add(p, mul(nrm(add(dir, mul(T, -0.7))), VS)), cs, (k + Math.round(g * 10)) % 3 ? SPINE.mid : SPINE.tip);
      }
    }
  }
  // cream blooms at the crown and a red fruit on the raised arm
  const bloom = (c: V, dir: V) => {
    const sd = nrm(cross(dir, [0, 0, 1])), up = cross(sd, dir);
    const fs: F[] = [];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU;
      const o = nrm(add(add(mul(sd, Math.cos(a)), mul(up, Math.sin(a))), mul(dir, 0.55)));
      fs.push(capF(c, add(c, mul(o, 0.075)), 0.016, 0.024));
    }
    const heart = ellF(add(c, mul(dir, 0.02)), [0.024, 0.024, 0.024]);
    const pf = Un(0, fs);
    rast(cactus, [sub(c, [0.12, 0.12, 0.12]), add(c, [0.12, 0.12, 0.12])], (x, y, z) => Math.min(pf(x, y, z), heart(x, y, z)), (x, y, z, n) => (heart(x, y, z) < VS * 0.5 ? BLOOM.heart : n[1] > 0.2 ? BLOOM.petal : BLOOM.petalSh));
  };
  const top = crPt(trunkPts, 4);
  bloom(add(top, [0.02, 0.02, 0.06]), nrm([0.1, 1, 0.3]));
  bloom(add(top, [-0.09, -0.02, -0.04]), nrm([-0.5, 1, -0.2]));
  bloom(add(top, [0.08, -0.04, -0.06]), nrm([0.6, 1, -0.3]));
  const ftp = add(crPt(armA.pts, 4), [0.02, 0.04, 0.05]);
  rast(cactus, [sub(ftp, [0.08, 0.08, 0.08]), add(ftp, [0.08, 0.08, 0.08])], ellF(ftp, [0.032, 0.046, 0.032]), (x, y, z, n) => (y > ftp[1] + 0.025 ? BLOOM.fruitLt : n[1] > 0.4 ? BLOOM.fruitLt : BLOOM.fruit));

  // ---------------------------------------------------------------- sockets, meta
  const tipOf = (s: number): V => add(eyeC(s), add(mul(look(s), ER * 0.7), [-s * 0.02, 0.0, 0.06]));
  const tipL = tipOf(1), tipR = tipOf(-1);
  rb.sockM('eye_tip_l', 'eye_l', tipL);
  rb.sockM('eye_tip_r', 'eye_r', tipR);
  rb.sockM('mouth', 'jaw', [0, 1.46, 2.84]);
  rb.sockM('head_top', 'head', [0, 1.95, 2.1]);
  rb.sockM('back', 'body', [0, 2.12, -0.1]);
  let topY = 0, crownY = 0;
  for (const p of rb.parts)
    p.model.forEach((_x, y) => {
      topY = Math.max(topY, (y + 1) * VS);
      if (p.name !== 'cactus') crownY = Math.max(crownY, (y + 1) * VS);
    });
  const toV = (p: V) => [p[0] / VS, p[1] / VS, p[2] / VS];
  return rb.build({
    kind: 'lizard',
    boss: true,
    height: +topY.toFixed(2),
    crown: +crownY.toFixed(2),
    radius: 2.0,
    length: 6.0,
    headY: eyeC(1)[1],
    eyes: 'voxel',
    /** blood squirt origin: voxel coords in the eye part's (shared) space, plus metres in rest pose */
    eyeTip_l: toV(tipL),
    eyeTip_r: toV(tipR),
    eyeTipPart_l: 'eye_l',
    eyeTipPart_r: 'eye_r',
    eyeTipM_l: tipL,
    eyeTipM_r: tipR,
    /** frill flare: rotate frill_l about Z by -angle (frill_r +angle) */
    frillFlare: 0.5,
    /** the spike roll: how far the body lifts as it curls, and the radius it rolls on (metres) */
    curlLift: 0.42,
    rollR: 1.35,
    /** where the needle rings leave the saguaro: metres up the cactus part from its base */
    cactusUp: 1.05,
    hit: [
      { node: 'body', r: 1.2, part: 'body', offset: [0, 0.4, -0.25] },
      { node: 'body', r: 0.85, part: 'body', offset: [0, 0.3, 0.95] },
      { node: 'head', r: 0.62, part: 'head', weak: 1.6, offset: sub([0, 1.68, 2.4], H0) },
      { node: 'tail1', r: 0.42, part: 'tail', offset: [0, -0.05, -0.32] },
      { node: 'cactus', r: 0.32, part: 'body', offset: [0, 0.85, 0] },
    ],
    expressions: jawExpressions({ neutral: 0, angry: 0.12, snarl: 0.22, hurt: 0.12, stunned: 0.18, enraged: 0.28, defeated: 0.25, laugh: 0.16, smug: 0.04 }),
  });
}
