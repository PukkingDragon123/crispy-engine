// Sculpted relics for the new-game sets (STORY-B), built with the SDF kit (models/enemies/sdf.ts):
//   Serket's domain is "all jade light and old bones" (docs/LORE.md): the ring is circled by drifting
//   fossils of the colossal scorpions that held the storm wall before Sundown, bleached bone and old
//   amber chitin with jade light seeping out of every crack and break:
//     fossilClaw      a chela torn off at the wrist: swollen banded manus, fixed and movable fingers
//                     with a row of teeth on each, a jade-lit break at the stump
//     fossilTail      four metasoma segments (keeled, banded) curling to the telson and its barb,
//                     snapped off at the first joint
//     fossilRib       a long curved rib-spine, grooved, broken across its knobbed head
//     fossilVertebra  a ring vertebra with its neural spine and two transverse wings
//   The Weeping Wall's hanging shards:
//     obeliskShard    a broken section of a carved obelisk: tapered, chamfered, a column of glyphs cut
//                     down each face (one face inlaid in jade), jagged fracture faces at both ends
//                     (seed 0 keeps the pyramidion)
// Every piece is centred on its origin (build with pivot 'center'); designed 2-3 tone patterns only.
import { VoxelModel, VF } from '../../../engine/voxel/VoxelModel';
import { Sc } from '../enemies/real/sculpt';
import { rast, capF, ellF, Un, smin, smax, tone, facets, frac, clamp, glyphCol, type F, type Ramp, type V } from '../enemies/sdf';

export interface RelicModel {
  model: VoxelModel;
  voxelSize: number;
}

const BONE: Ramp = { hi: 0xf4ecd8, lt: 0xe0d4b8, base: 0xc6b898, sh: 0x9a8c72, dk: 0x665c4c };
const CHIT: Ramp = { hi: 0xdcc69a, lt: 0xbca072, base: 0x9a7e56, sh: 0x725c40, dk: 0x4a3c2c };
const JADE = 0x5cf0b4, JADE_D = 0x2a9c72, JADE_CORE = 0xc8ffe8;
const GLOW = VF.SOLID | VF.EMISSIVE;
const HOT = VF.SOLID | VF.EMISSIVE | VF.GLOW;
const VS = 1 / 12;

const shade = (r: Ramp, c: number, k: number) =>
  k > 0 ? (c === r.hi ? r.hi : c === r.lt ? r.hi : c === r.base ? r.lt : c === r.sh ? r.base : r.sh) : c === r.hi ? r.lt : c === r.lt ? r.base : c === r.base ? r.sh : r.dk;
/** a point along a polyline of capsules, smooth-unioned: radius r0 -> r1 */
function chain(pts: V[], r0: number, r1: number, k = 0.06): F {
  const fs: F[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = r0 + (r1 - r0) * (i / (pts.length - 1)), b = r0 + (r1 - r0) * ((i + 1) / (pts.length - 1));
    fs.push(capF(pts[i], pts[i + 1], a, b));
  }
  return Un(k, fs);
}
/** a quadratic curve sampled into n points */
function curve(a: V, c: V, b: V, n: number): V[] {
  const o: V[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    o.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], u * u * a[2] + 2 * u * t * c[2] + t * t * b[2]]);
  }
  return o;
}
/** jagged fracture: positive on the kept side of a plane through p with normal nrm (rough by `rough` m) */
function fracture(p: V, nrm: V, rough: number, seed: number): F {
  return (x, y, z) => {
    const d = (x - p[0]) * nrm[0] + (y - p[1]) * nrm[1] + (z - p[2]) * nrm[2];
    const j = Math.sin(x * 7.3 + seed) * Math.cos(y * 6.1 - seed) * 0.6 + Math.sin(z * 11.7 + x * 3.1 + seed * 2) * 0.4;
    return d + j * rough;
  };
}
/** the shared bone paint: painted planes, growth bands, cracks (jade where they run deep), a glowing break */
function bonePaint(o: { chit?: (x: number, y: number, z: number) => boolean; band?: (x: number, y: number, z: number) => number; brk?: F; whole?: F; seed: number; tip?: (x: number, y: number, z: number) => number }) {
  return (x: number, y: number, z: number, n: V, d: number): number => {
    // the break: a dark lip of torn chitin round a hollow full of jade light (depth into the unbroken piece)
    if (o.brk && o.brk(x, y, z) > -VS * 1.6) {
      const w = o.whole ? o.whole(x, y, z) : d;
      return w < -VS * 3.2 ? JADE_CORE : w < -VS * 1.6 ? JADE : CHIT.dk;
    }
    const r = o.chit?.(x, y, z) ? CHIT : BONE;
    let c = tone(r, n);
    const tipK = o.tip?.(x, y, z) ?? 0;
    if (tipK > 0.66) c = r === CHIT ? CHIT.dk : CHIT.sh;
    else if (tipK > 0.33) c = shade(r, c, -1);
    const bk = o.band?.(x, y, z) ?? 0;
    if (bk === 1) c = shade(r, c, -1);
    else if (bk === 2) c = shade(r, c, 1);
    // cracks: a few long fractures; where one runs deep the old jade shows through
    if (d > -VS * 1.5) {
      const [fd, id] = facets(x + o.seed * 3.1, y * 1.3, z - o.seed, 0.62);
      if (fd < VS * 0.58 && id < 0.32) return id < 0.12 ? JADE : r.dk;
    }
    return c;
  };
}
const flags = (c: number) => (c === JADE ? GLOW : c === JADE_CORE ? HOT : VF.SOLID);
function done(m: VoxelModel): RelicModel {
  return { model: m, voxelSize: VS };
}

/** a colossal fossil chela torn off at the wrist (~4.6 m along +X) */
export function fossilClaw(seed = 0): RelicModel {
  const m = new VoxelModel('fossil_claw_' + seed);
  const s = new Sc(m, VS);
  const open = 0.32 + (seed % 3) * 0.08;
  const manus = Un(0.25, [ellF([0, 0, 0], [1.3, 0.86, 0.7]), ellF([0.15, 0.5, 0], [1.0, 0.34, 0.32]), ellF([-0.6, -0.2, 0], [0.8, 0.6, 0.55])]);
  const wrist = capF([-1.0, -0.05, 0], [-2.05, -0.2, 0.05], 0.5, 0.4);
  const fixedPts = curve([0.9, 0.3, 0], [2.4, 0.45, 0.05], [3.5, -0.05, 0], 6);
  const fixed = chain(fixedPts, 0.44, 0.06, 0.1);
  const mvA: V = [0.85, -0.35, 0];
  const mvPts = curve(mvA, [2.0, -0.4 - open * 1.4, 0], [3.25, -0.2 - open * 0.9, 0], 6);
  const movable = chain(mvPts, 0.38, 0.05, 0.1);
  const teeth: F[] = [];
  for (let i = 1; i < 6; i++) {
    const a = fixedPts[i], b = mvPts[i];
    const dir: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const t0: V = [a[0] + (dir[0] / L) * 0.18, a[1] + (dir[1] / L) * 0.18, a[2]];
    teeth.push(capF(t0, [t0[0] + (dir[0] / L) * 0.2 + 0.05, t0[1] + (dir[1] / L) * 0.2, t0[2]], 0.08, 0.015));
    const u0: V = [b[0] - (dir[0] / L) * 0.15, b[1] - (dir[1] / L) * 0.15, b[2]];
    teeth.push(capF(u0, [u0[0] - (dir[0] / L) * 0.17 + 0.04, u0[1] - (dir[1] / L) * 0.17, u0[2]], 0.07, 0.012));
  }
  const body = Un(0.12, [manus, wrist, fixed, movable]);
  const brk = fracture([-1.85, -0.18, 0.04], [-0.96, -0.12, 0.24], 0.09, seed);
  const whole = Un(0.03, [body, ...teeth]);
  const f: F = (x, y, z) => smax(whole(x, y, z), brk(x, y, z), 0.04);
  const paint = bonePaint({
    seed,
    brk,
    whole,
    // the manus is plated in old chitin; the fingers are bare bone darkening to the tips
    chit: (x, y) => x < 0.95 && y > -0.55,
    band: (x, y, z) => {
      if (x < 0.95) {
        const u = frac((x + 3) / 0.46);
        return u < 0.1 ? 1 : u < 0.17 ? 2 : Math.abs(z) < VS * 0.6 && y > 0.3 ? 2 : 0;
      }
      return frac((x + Math.abs(y) * 0.3) / 0.38) < 0.08 ? 1 : 0;
    },
    tip: (x) => clamp((x - 2.4) / 1.1, 0, 1),
  });
  rast(s, [[-2.3, -1.6, -0.9], [3.7, 1.0, 0.9]], f, paint, flags);
  return done(m);
}

/** four colossal tail segments curling to the telson (~5 m across) */
export function fossilTail(seed = 0): RelicModel {
  const m = new VoxelModel('fossil_tail_' + seed);
  const s = new Sc(m, VS);
  const R = 2.1;
  const segs: F[] = [], keels: F[] = [];
  const ang = (k: number) => Math.PI * 1.05 - k * 0.78;
  const at = (a: number, rr = R): V => [Math.cos(a) * rr, Math.sin(a) * rr, 0];
  for (let k = 0; k < 4; k++) {
    const a = ang(k), w = 1 - k * 0.11;
    const tang = a - Math.PI / 2;
    segs.push(ellF(at(a), [0.74 * w, 0.56 * w, 0.6 * w], [0, 0, tang]));
    // twin dorsal keels on the outside of the curl
    const kp = at(a, R + 0.36 * w);
    for (const sz of [-1, 1]) keels.push(ellF([kp[0], kp[1], sz * 0.3 * w], [0.58 * w, 0.13, 0.09], [0, 0, tang]));
    // the joint to the next segment
    if (k < 3) segs.push(capF(at(a), at(ang(k + 1)), 0.26 * w, 0.24 * w));
  }
  // the telson bulb and its hooked barb
  const ta = ang(3.85);
  const bulb = ellF(at(ta, R - 0.05), [0.62, 0.44, 0.46], [0, 0, ta - Math.PI / 2]);
  const bp = at(ta, R - 0.05);
  const barbPts = curve([bp[0] + 0.2, bp[1] - 0.25, 0], [bp[0] + 0.9, bp[1] - 0.55, 0], [bp[0] + 1.25, bp[1] + 0.15, 0], 6);
  const barb = chain(barbPts, 0.26, 0.03, 0.06);
  const body = Un(0.14, [...segs, bulb, barb]);
  const kl = Un(0.05, keels);
  const a0 = ang(0);
  const brk = fracture(at(a0 + 0.32), [Math.cos(a0 + 0.32 + Math.PI / 2), Math.sin(a0 + 0.32 + Math.PI / 2), 0.15], 0.08, seed + 3);
  const whole: F = (x, y, z) => smin(body(x, y, z), kl(x, y, z), 0.08);
  const f: F = (x, y, z) => smax(whole(x, y, z), brk(x, y, z), 0.04);
  const paint = bonePaint({
    seed: seed + 5,
    brk,
    whole,
    chit: (x, y) => Math.hypot(x, y) > R + 0.12,
    band: (x, y) => {
      const a = Math.atan2(y, x);
      const u = frac((a / 0.78) * 3);
      return u < 0.08 ? 1 : u < 0.13 ? 2 : 0;
    },
    tip: (x, y) => clamp((Math.hypot(x - barbPts[3][0], y - barbPts[3][1]) < 0.7 ? 1 : 0) * 0.5 + (x - barbPts[4][0]) * 1.5, 0, 1),
  });
  rast(s, [[-3.2, -1.2, -1.0], [2.4, 3.2, 1.0]], f, paint, flags);
  return done(m);
}

/** a long curved rib-spine broken across its knobbed head (~3.8 m) */
export function fossilRib(seed = 0): RelicModel {
  const m = new VoxelModel('fossil_rib_' + seed);
  const s = new Sc(m, VS);
  const bend = 0.55 + (seed % 2) * 0.3;
  const pts = curve([-1.8, -0.4, 0], [0, 0.9 * bend, 0.2], [1.9, -0.2, -0.1], 9);
  const shaft = chain(pts, 0.3, 0.05, 0.1);
  const head = Un(0.12, [ellF([-1.85, -0.42, 0], [0.42, 0.36, 0.34]), ellF([-1.6, -0.1, 0.05], [0.3, 0.26, 0.22])]);
  const groove = capF([-1.4, 0.05, 0.27], [1.2, 0.55 * bend, 0.1], 0.07, 0.03);
  const brk = fracture([-2.0, -0.42, 0], [-0.85, -0.2, 0.48], 0.07, seed + 7);
  const whole: F = (x, y, z) => smax(smin(shaft(x, y, z), head(x, y, z), 0.12), -groove(x, y, z), 0.03);
  const f: F = (x, y, z) => smax(whole(x, y, z), brk(x, y, z), 0.03);
  const paint = bonePaint({
    seed: seed + 9,
    brk,
    whole,
    band: (x) => (frac((x + 3) / 0.52) < 0.07 ? 1 : 0),
    tip: (x) => clamp((x - 1.2) / 0.8, 0, 1) * 0.5,
  });
  rast(s, [[-2.4, -1.0, -0.6], [2.1, 1.0, 0.6]], f, paint, flags);
  return done(m);
}

/** a ring vertebra: the centrum, the neural arch, a tall spine and two swept wings (~2.6 m) */
export function fossilVertebra(seed = 0): RelicModel {
  const m = new VoxelModel('fossil_vertebra_' + seed);
  const s = new Sc(m, VS);
  const torus: F = (x, y, z) => Math.hypot(Math.hypot(x, y - 0.1) - 0.52, z * 1.3) - 0.2;
  const centrum = ellF([0, -0.55, 0], [0.62, 0.46, 0.5]);
  const spinePts = curve([0, 0.5, 0], [0.12, 1.1, -0.1], [0.35, 1.75, -0.25], 5);
  const spine = chain(spinePts, 0.2, 0.05, 0.08);
  const wings = Un(0.08, [chain(curve([0.5, -0.1, 0], [1.0, 0.05, 0.1], [1.35, -0.25, 0.25], 5), 0.17, 0.04), chain(curve([-0.5, -0.1, 0], [-1.0, 0.1, 0.1], [-1.3, 0.25, 0.25], 5), 0.17, 0.04)]);
  const hole: F = (x, y, z) => Math.hypot(x, y - 0.1) - 0.3 + Math.abs(z) * 0;
  const f: F = (x, y, z) => smax(Un(0.12, [torus, centrum, spine, wings])(x, y, z), -hole(x, y, z), 0.05);
  const paint = bonePaint({
    seed: seed + 11,
    chit: (_x, y) => y < -0.75,
    band: (x, y) => (y < -0.3 && frac((y + 2) / 0.2) < 0.15 ? 1 : Math.abs(x) > 0.9 && frac(x / 0.3) < 0.1 ? 1 : 0),
    tip: (_x, y) => clamp((y - 1.3) / 0.5, 0, 1) * 0.6,
  });
  rast(s, [[-1.6, -1.1, -0.8], [1.6, 2.0, 0.8]], f, paint, flags);
  // a jade ember caught in the neural canal
  rast(s, [[-0.2, -0.1, -0.2], [0.2, 0.3, 0.2]], ellF([0, 0.1, 0], [0.12, 0.12, 0.12]), () => JADE_CORE, HOT);
  return done(m);
}

const STONE: Ramp = { hi: 0xeacfa0, lt: 0xd8b886, base: 0xbc9a6c, sh: 0x8e6e4c, dk: 0x5e4632 };
/** a broken section of a carved obelisk hanging in the air (~1.4 to 2.6 m long along +Y) */
export function obeliskShard(seed = 0): RelicModel {
  const m = new VoxelModel('obelisk_shard_' + seed);
  const vs = 1 / 16;
  const s = new Sc(m, vs);
  const L = 1.4 + (seed % 3) * 0.5;
  const w0 = 0.46, w1 = 0.38;
  const half = (y: number) => w0 + (w1 - w0) * clamp((y + L / 2) / L, 0, 1);
  const tip = seed === 0;
  const body: F = (x, y, z) => {
    const h = half(y);
    // a square section with chamfered arrises
    const qx = Math.abs(x) - h, qz = Math.abs(z) - h;
    let d = Math.max(qx, qz, (Math.abs(x) + Math.abs(z)) * 0.7071 - h * 1.25);
    if (tip) d = Math.max(d, y - L / 2 - (h - Math.max(Math.abs(x), Math.abs(z))) * 1.4);
    return d;
  };
  const top = fracture([0, L / 2 - 0.05, 0], [0.18, 1, -0.1], 0.07, seed);
  const bot = fracture([0, -L / 2 + 0.05, 0], [-0.12, -1, 0.15], 0.08, seed + 2);
  const f: F = (x, y, z) => {
    let d = body(x, y, z);
    if (!tip) d = Math.max(d, top(x, y, z));
    d = Math.max(d, bot(x, y, z));
    // chips knocked out of the arrises
    const [fd, id] = facets(x * 1.2, y, z * 1.2, 0.3);
    if (id < 0.18 && fd > 0.05 && Math.max(Math.abs(x), Math.abs(z)) > half(y) - 0.08) d = Math.max(d, -(fd - 0.05));
    return d;
  };
  const paint = (x: number, y: number, z: number, n: V, d: number): number | null => {
    const nearBreak = (!tip && top(x, y, z) > -vs * 1.4) || bot(x, y, z) > -vs * 1.4;
    if (nearBreak) return d < -vs * 3 ? STONE.lt : tone(STONE, n, 0.1);
    let c = tone(STONE, n);
    // a column of glyphs down each face; the face toward the door (+Z) is inlaid in jade
    if (d > -vs * 1.5) {
      const ax = Math.abs(x), az = Math.abs(z), h = half(y);
      const onZ = az > ax, face = onZ ? (z > 0 ? 0 : 2) : x > 0 ? 1 : 3;
      const across = (onZ ? x : z) + 3.5 * vs, down = L / 2 - y;
      if (Math.abs(across - 3.5 * vs) < 3.6 * vs && Math.max(ax, az) > h - vs * 2 && glyphCol(down + seed * 0.37, across, vs, seed + face)) {
        const cut = Math.floor(across / vs) === 0 || Math.floor(across / vs) === 6;
        return face === 0 && !cut ? JADE_D : STONE.dk;
      }
      // the bed lines of the stone
      if (frac((y + seed * 0.13) / 0.31) < 0.06) c = shade(STONE, c, -1);
    }
    return c;
  };
  rast(s, [[-0.62, -L / 2 - 0.25, -0.62], [0.62, L / 2 + (tip ? 0.8 : 0.25), 0.62]], f, paint, (c) => (c === JADE_D ? GLOW : VF.SOLID));
  return { model: m, voxelSize: vs };
}
