// The healing cactus: a juicy plant that grows in clusters by oases and camps.
// Break it (shoot it, kick it, ride through it) and it bursts in a splash of
// sweet sap that heals; after a while it sprouts back from its stump.
//
//  'pear'   — a prickly-pear clump (seeded): a corky old trunk (old pads turned to bark) in a
//             wind-rippled sand mound with pebbles, 2-3 branches of plump paddles sculpted as
//             pillowy obovate slabs with a rounded rim, a waxy blue bloom over the centre and
//             raised felt areoles in diagonal rows (each with a dark glochid tuft and a lit swell
//             beneath it), pale spines from some, beads of sap; glossy magenta tunas (their own
//             areole lattice and dimpled flower scar) on the top rims, the odd yellow cup flower;
//             a dried dead pad half buried at its foot.
//  'barrel' — a fat ribbed barrel cactus (seeded): spiralling sharp ribs swelling into tubercles,
//             raised felt areoles along each crest with red hooked central spines and pale
//             radials, a woolly crown with scaly yellow fruits and orange flowers, one or two pups.
//
// Every surface carries designed 2-3 tone patterns (models/CONTRACT.md, rule 4): no noise speckle.
//
// RIG (body 1/52 m, fruits and flowers 1/110 m, origin on the ground at the stem): `stump` (root,
// stays when the plant is broken: trunk / mound with torn juicy stubs) → `branch1..N` (pear) or
// `barrel`, `pup1`, `pup2` (barrel); fruits and flowers ride their branch as child parts. Every
// branch pivots at its base, so the owner can wobble it with `CactusSway` and regrow it by
// scaling up from 0.
import type { RigInstance } from '../../../engine/voxel/Rig';
import { VF, V3, RigSpec, line, exposed, sstep, memoBy } from './ckit';
import { R5 } from '../enemies/critterKit';
import { capF, ellF, smin, smax, tone, tex, faceUV, grain, frac, ihash, add, sub, mul, dot, cross, nrm, clamp, boxAround, type F, type Ramp } from '../enemies/sdf';
import { CB, smU } from './faunaKit';

const VS = 1 / 52;
const FVS = 1 / 110;

const PAD = R5(0xa8d28a, 0x88ba6c, 0x689c52, 0x4c7e3e, 0x34602e);
const BLOOM = R5(0xbcdcaa, 0x9ec894, 0x80ae7a, 0x60905e, 0x426e44);
const RIM = R5(0x9cc072, 0x7ca658, 0x5c8842, 0x446c34, 0x2e5026);
const PBASE = R5(0xccc490, 0xaea872, 0x8e8c58, 0x6e6e44, 0x4e5032);
const FELT = R5(0xf4e8c4, 0xe0cc9e, 0xc0a870, 0x8e6e44, 0x5e4630);
const FRUIT = R5(0xf47c9c, 0xe4507a, 0xc82c5c, 0x9a1e48, 0x6a1436);
const FBASE = R5(0xd8d07a, 0xbcb45e, 0xa09a4a, 0x7e7a3a, 0x5a5a2c);
const PETAL = R5(0xfff4b0, 0xffe68a, 0xf2cc3a, 0xe09a2a, 0xb4621e);
const OPETAL = R5(0xffb882, 0xf88c56, 0xe85a3a, 0xc0402a, 0x8a2c1e);
const BARK = R5(0xc8b28c, 0xac9670, 0x8c7658, 0x6c5a44, 0x4a3c2e);
const DEAD = R5(0xdcc690, 0xc2aa72, 0xa88e5a, 0x806a44, 0x5a4a32);
const SAND = R5(0xf2dcae, 0xe8cca2, 0xdabb8c, 0xc09e6e, 0x9e7e56);
const PEBBLE = R5(0xc4ae96, 0xa88e76, 0x8c745e, 0x6c5846, 0x4c3e32);
const RIB = R5(0xa2d27e, 0x80b860, 0x61984a, 0x48783a, 0x30562a);
const CROWN = R5(0xc8e48e, 0xaad272, 0x8cbc5a, 0x6a9a46, 0x4a7434);
const YFRUIT = R5(0xfff2a4, 0xf8dc5c, 0xe8c43a, 0xc29a2a, 0x8c6a1e);
const TORN = R5(0xeaf4c4, 0xd6e8a8, 0xc4d896, 0x9cba6a, 0x6e8a4a);
const SPINE = 0xefe4bc, SPINE_D = 0xc4b284, HOOK = 0xb4502e, HOOK_T = 0x6a281a, BEAD = 0xd6f6aa, STIGMA = 0x9ad04a, STAMEN = 0xfff0a0;
const GLOSS = new Set([...Object.values(FRUIT), ...Object.values(YFRUIT), ...Object.values(TORN), BEAD]);
const gloss = (c: number) => (GLOSS.has(c) ? VF.SOLID | VF.METAL : VF.SOLID);
const vi = (p: V3): V3 => [p[0] / VS, p[1] / VS, p[2] / VS];

/** small seeded PRNG */
function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** a unit frame round axis d: [side, side2] */
const frame = (d: V3): [V3, V3] => {
  const s = nrm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  return [s, cross(d, s)];
};
/** an oriented ellipsoid: radii r along [a, b, c] */
const oell = (c: V3, a: V3, b: V3, r: V3): F => {
  const n = cross(a, b), m = Math.min(...r);
  return (x, y, z) => {
    const q: V3 = [x - c[0], y - c[1], z - c[2]];
    return (Math.hypot(dot(q, a) / r[0], dot(q, b) / r[1], dot(q, n) / r[2]) - 1) * m;
  };
};

// ============================================================================ the ground
/** a wind-rippled sand mound with a few flat pebbles: [sdf, paint or null when not the mound] */
function mound(Rm: number, Hm: number, R: () => number) {
  const base = ellF([0, 0, 0], [Rm, Hm, Rm]);
  const peb: F[] = [], pc: V3[] = [];
  const np = 5 + Math.floor(R() * 4);
  for (let i = 0; i < np; i++) {
    const az = R() * 6.28, rr = Rm * (0.45 + 0.45 * R());
    const c: V3 = [Math.cos(az) * rr, Hm * Math.sqrt(Math.max(0, 1 - (rr / Rm) ** 2)) - 0.004, Math.sin(az) * rr];
    const s = 0.7 + R() * 0.6;
    peb.push(ellF(c, [0.03 * s, 0.014 * s, 0.022 * s], [0, R() * 3, 0.15]));
    pc.push(c);
  }
  const wa = R() * 3;
  const f: F = (x, y, z) => Math.max(Math.min(base(x, y, z), ...peb.map((p) => p(x, y, z))), -y);
  const paint = (x: number, y: number, z: number, n: V3): number | null => {
    for (let i = 0; i < peb.length; i++)
      if (peb[i](x, y, z) < VS * 0.5) {
        // a flat river pebble with a fracture line across it
        const c = tone(PEBBLE, n, 0.05);
        return Math.abs(frac((x - pc[i][0]) * 22 + (z - pc[i][2]) * 13) - 0.5) < 0.08 ? tex(PEBBLE, c, 1) : c;
      }
    if (base(x, y, z) > VS * 0.6) return null;
    // wind ripples: wavy crests with a lit windward slope and a shadowed lee
    const u = x * Math.cos(wa) + z * Math.sin(wa), v = -x * Math.sin(wa) + z * Math.cos(wa);
    const ph = frac(u / 0.05 + Math.sin(v * 24) * 0.22);
    const c = tone(SAND, n, Math.hypot(x, z) < 0.13 ? -0.25 : 0);
    return ph < 0.2 ? tex(SAND, c, 1) : ph < 0.42 ? tex(SAND, c, 2) : c;
  };
  return { f, paint };
}

// ============================================================================ prickly pear
interface Pad {
  o: V3;
  u: V3;
  w: V3;
  n: V3;
  L: number;
  W: number;
  T: number;
  curl: number;
  depth: number;
  kids: Pad[];
}
const SP = 0.072; // areole lattice spacing
/** a paddle's local geometry at a point */
function padAt(p: Pad, x: number, y: number, z: number) {
  const q: V3 = [x - p.o[0], y - p.o[1], z - p.o[2]];
  const a = dot(q, p.u), b = dot(q, p.w), aC = p.L * 0.55;
  const t = a / p.L;
  const hw = (p.W / 2) * (0.9 + 0.12 * clamp((t - 0.45) * 2.2, -1, 1));
  const d2 = (Math.hypot((a - aC) / aC, b / hw) - 1) * Math.min(aC, hw);
  const e = clamp(b / hw, -1, 1);
  const th = (p.T / 2) * (0.42 + 0.58 * Math.sqrt(1 - e * e)) * (0.72 + 0.28 * Math.sin(Math.PI * clamp(t, 0, 1)));
  const c = dot(q, p.n) - p.curl * e * e * p.T;
  // the nearest areole on the staggered lattice
  const ia = Math.floor(a / SP), ob = ia & 1 ? SP / 2 : 0;
  const ib = Math.round((b - ob) / SP);
  const da = a - (ia + 0.5) * SP, db = b - (ib * SP + ob);
  const ok = t > 0.1 && d2 < -VS * 1.6;
  return { a, b, c, t, e, th, d2, da, db, ra: ok ? Math.hypot(da, db) : 9, ia, ib };
}
function padD(p: Pad, x: number, y: number, z: number) {
  const dx = x - p.o[0] - p.u[0] * p.L * 0.55, dy = y - p.o[1] - p.u[1] * p.L * 0.55, dz = z - p.o[2] - p.u[2] * p.L * 0.55;
  const far = Math.hypot(dx, dy, dz) - p.L * 0.62;
  if (far > VS * 6) return far;
  const g = padAt(p, x, y, z);
  const dc = Math.abs(g.c) - g.th - VS * 0.75 * Math.max(0, 1 - g.ra / (VS * 1.4));
  const r = Math.min(g.th * 0.85, VS * 1.6);
  const k1 = g.d2 + r, k2 = dc + r;
  return Math.min(Math.max(k1, k2), 0) + Math.hypot(Math.max(k1, 0), Math.max(k2, 0)) - r;
}
function padPaint(p: Pad, x: number, y: number, z: number, n: V3, dead = false) {
  const g = padAt(p, x, y, z);
  if (dead) {
    // dried: papery bark with the fibre net showing through
    const c = tone(DEAD, n, 0.05);
    const [u, v] = faceUV(x, y, z, n);
    return g.d2 > -VS * 1.2 ? DEAD.sh : tex(DEAD, c, grain(u, v, VS, 4, 6));
  }
  if (g.t < 0.07 + 0.02 * Math.sin(g.b * 90)) return tone(PBASE, n, 0.05); // the corky neck where it joins
  if (g.d2 > -VS * 1.3) return Math.abs(g.c) < VS * 0.7 ? RIM.lt : tone(RIM, n, 0.05); // the rounded rim and its lit crest
  if (g.ra < VS * 0.75) return tone(FELT, n, 0.25); // the felt cushion
  if (g.ra < VS * 1.5 && g.da > 0) return FELT.dk; // the glochid tuft above it
  const centre = 1 - Math.hypot(g.e, (g.t - 0.55) * 1.7) + 0.06 * Math.sin(g.a * 60 + g.b * 40);
  const rp = centre > 0.32 ? BLOOM : PAD;
  const c = tone(rp, n, p.depth * 0.06 - 0.06);
  if (g.ra < VS * 2.3 && g.da < -VS * 0.6) return tex(rp, c, 2); // the lit swell under the cushion
  return c;
}
/** a fruit (tuna or barrel fruit) as its own part: an egg on the rim with a dimpled flower scar */
function fruit(cb: CB, name: string, parent: string, rim: V3, out: V3, len: number, r0: number, r1: number, barrel: boolean) {
  const a0 = add(rim, mul(out, -0.012)), a1 = add(rim, mul(out, len));
  const body = capF(a0, a1, r0, r1), dimple = ellF(add(a1, mul(out, r1 * 1.05)), [r1 * 0.55, r1 * 0.55, r1 * 0.55]);
  const [s1, s2] = frame(out);
  const ramp = barrel ? YFRUIT : FRUIT;
  cb.p(name, parent, rim, FVS);
  cb.rast(name, boxAround(add(rim, mul(out, len * 0.5)), len * 0.5 + r1 + 0.02), (x, y, z) => smax(body(x, y, z), -dimple(x, y, z), FVS * 1.5), (x, y, z, n) => {
    const q = sub([x, y, z], a0);
    const s = dot(q, out) / (len + r1 + 0.012);
    if (dimple(x, y, z) < FVS * 1.6) return s > 0.97 ? FELT.sh : tone(barrel ? FELT : FBASE, n, 0.1);
    const ph = Math.atan2(dot(q, s2), dot(q, s1)) / (Math.PI * 2);
    const c = tone(s < 0.16 ? (barrel ? CROWN : FBASE) : ramp, n, 0.05);
    const row = Math.floor(s * (barrel ? 9 : 6)), fs = s * (barrel ? 9 : 6) - row;
    const fp = frac(ph * (barrel ? 9 : 7) + (row & 1) * 0.5);
    if (barrel) return fs > 0.78 ? tex(ramp, c, 1) : fs > 0.6 && Math.abs(fp - 0.5) < 0.3 ? tex(ramp, c, 2) : c; // overlapping scale bracts
    if (s > 0.2 && Math.hypot((fs - 0.5) * 0.6, (fp - 0.5)) < 0.12) return FELT.lt; // the tuna's own areoles
    return c;
  }, gloss);
}
/** a cup flower as its own part: a green receptacle, a ring of cupped petals, stamens and a stigma */
function flower(cb: CB, name: string, parent: string, base: V3, out: V3, pr: Ramp, nPet: number, size: number) {
  const fc = add(base, mul(out, 0.026 * size));
  const rec = capF(base, fc, 0.016 * size, 0.014 * size);
  const [s1, s2] = frame(out);
  const pets: F[] = [], pd: V3[] = [];
  for (let k = 0; k < nPet; k++) {
    const a = (k / nPet) * Math.PI * 2 + (k & 1) * 0.18;
    const rad = add(mul(s1, Math.cos(a)), mul(s2, Math.sin(a)));
    const d = nrm(add(mul(out, 0.9 - (k & 1) * 0.25), mul(rad, 0.75)));
    const tng = nrm(cross(d, rad));
    pets.push(oell(add(fc, mul(d, 0.024 * size)), tng, d, [0.012 * size, 0.026 * size, 0.0042]));
    pd.push(d);
  }
  const boss = ellF(add(fc, mul(out, 0.006 * size)), [0.009 * size, 0.007 * size, 0.009 * size]);
  const f: F = (x, y, z) => Math.min(smin(rec(x, y, z), boss(x, y, z), 0.004), ...pets.map((p) => p(x, y, z)));
  cb.p(name, parent, base, FVS);
  cb.rast(name, boxAround(fc, 0.06 * size), f, (x, y, z, n) => {
    if (rec(x, y, z) < FVS * 0.5 && dot(sub([x, y, z], base), out) < 0.02 * size) return tone(RIB, n, 0.1);
    if (boss(x, y, z) < FVS * 0.6) {
      const q = sub([x, y, z], fc);
      return Math.hypot(dot(q, s1), dot(q, s2)) < 0.004 * size ? STIGMA : frac(Math.atan2(dot(q, s2), dot(q, s1)) * 2.2) < 0.4 ? pr.dk : STAMEN;
    }
    let bi = 0, bd = 9;
    for (let i = 0; i < pets.length; i++) {
      const d = pets[i](x, y, z);
      if (d < bd) [bd, bi] = [d, i];
    }
    const q = sub([x, y, z], fc), along = dot(q, pd[bi]) / (0.05 * size);
    const side = Math.abs(dot(q, nrm(cross(pd[bi], frame(pd[bi])[0])))) ;
    const c = tone(pr, n, along > 0.75 ? 0.3 : 0.05);
    if (along < 0.28) return pr.dk; // the deep throat
    return side < 0.0022 && along < 0.8 ? tex(pr, c, 1) : c; // the midrib vein
  });
}

function buildPear(seed: number): RigSpec {
  const R = rng(seed * 31 + 7);
  const cb = new CB('heal_cactus_pear_' + seed, VS);
  // ---- the stump: sand mound, corky old trunk (two old pads turned to bark), a dead pad, torn stubs
  const md = mound(0.3, 0.075, R);
  const trunkTop: V3 = [0, 0.17, 0];
  const trunk = capF([0, 0, 0], trunkTop, 0.075, 0.058), knee = ellF([0.03, 0.04, 0.02], [0.08, 0.05, 0.07]);
  const oldPads = [0, 1].map((i) => ellF([Math.cos(i * 3 + seed) * 0.05, 0.1 + i * 0.04, Math.sin(i * 3 + seed) * 0.05], [0.07, 0.085, 0.04], [0.1, i * 3 + seed, 0.3]));
  const trunkD: F = (x, y, z) => Math.max(smU(0.03, trunk(x, y, z), knee(x, y, z), ...oldPads.map((f) => f(x, y, z))), -y);
  const az0 = R() * 6.28;
  const dp: Pad = { o: [Math.sin(az0) * 0.12, 0.02, Math.cos(az0) * 0.12], u: nrm([Math.sin(az0), 0.18, Math.cos(az0)]), w: [0, 0, 0], n: [0, 0, 0], L: 0.26, W: 0.2, T: 0.045, curl: 0.4, depth: 0, kids: [] };
  dp.n = nrm(cross(dp.u, [Math.cos(az0), 0, -Math.sin(az0)]));
  if (dp.n[1] < 0) dp.n = mul(dp.n, -1);
  dp.w = nrm(cross(dp.n, dp.u));
  // ---- branches of paddles
  const nB = 2 + (R() < 0.45 ? 1 : 0);
  const mkPad = (o: V3, u: V3, nHint: V3, L: number, depth: number): Pad => {
    let n = nrm(sub(nHint, mul(u, dot(nHint, u))));
    const w = nrm(cross(u, n));
    n = nrm(cross(w, u));
    return { o, u, w, n, L, W: L * (0.74 + R() * 0.1), T: 0.072 + R() * 0.016, curl: (R() - 0.5) * 0.45, depth, kids: [] };
  };
  const terminals: Pad[] = [];
  const grow = (p: Pad, depth: number) => {
    if (depth >= 2) return void terminals.push(p);
    const nk = depth === 0 ? 1 + (R() < 0.75 ? 1 : 0) : R() < 0.55 ? 1 : R() < 0.75 ? 2 : 0;
    for (let i = 0; i < nk; i++) {
      const phi = nk === 1 ? (R() - 0.5) * 1.3 : i === 0 ? -0.55 - R() * 0.2 : 0.55 + R() * 0.2;
      const t = 0.55 + 0.55 * Math.sqrt(Math.max(0, 1 - phi * phi));
      const base = add(add(p.o, mul(p.u, t * p.L * 0.94)), mul(p.w, phi * (p.W / 2) * 0.86));
      const beta = 0.2 + Math.abs(phi) * 0.75 + R() * 0.2;
      let u = nrm(add(mul(p.u, Math.cos(beta)), mul(p.w, Math.sin(beta) * Math.sign(phi || 1))));
      u = nrm(add(u, mul(p.n, (R() - 0.5) * 0.7)));
      if (u[1] < 0.3) u = nrm([u[0], 0.35, u[2]]);
      const tw = (R() - 0.5) * 2;
      const k = mkPad(base, u, nrm(add(mul(p.n, Math.cos(tw)), mul(p.w, Math.sin(tw)))), p.L * (0.82 + R() * 0.12), depth + 1);
      p.kids.push(k);
      grow(k, depth + 1);
    }
    if (!p.kids.length) terminals.push(p);
  };
  const roots: { name: string; o: V3; u: V3; pads: Pad[] }[] = [];
  for (let b = 0; b < nB; b++) {
    const az = (b / nB) * Math.PI * 2 + R() * 1.2;
    const tilt = 0.12 + R() * 0.35;
    const o: V3 = [Math.sin(az) * 0.025, trunkTop[1] - 0.02, Math.cos(az) * 0.025];
    const u = nrm([Math.sin(az) * Math.sin(tilt), Math.cos(tilt), Math.cos(az) * Math.sin(tilt)]);
    const fa = az + Math.PI / 2 + (R() - 0.5) * 1.2;
    const p = mkPad(o, u, [Math.sin(fa), 0, Math.cos(fa)], 0.43 + R() * 0.07, 0);
    grow(p, 0);
    const pads: Pad[] = [];
    const all = (q: Pad) => (pads.push(q), q.kids.forEach(all));
    all(p);
    roots.push({ name: 'branch' + (b + 1), o, u, pads });
  }
  const stubs = roots.map((r) => capF(sub(r.o, mul(r.u, 0.02)), add(r.o, mul(r.u, 0.035)), 0.016, 0.012));
  cb.p('stump', undefined, [0, 0, 0]);
  cb.rast('stump', [[-0.34, 0, -0.34], [0.34, 0.24, 0.34]], (x, y, z) => Math.min(md.f(x, y, z), trunkD(x, y, z), Math.max(padD(dp, x, y, z), -y), ...stubs.map((s) => s(x, y, z))), (x, y, z, n) => {
    for (const s of stubs) if (s(x, y, z) < VS * 0.5) return tex(TORN, tone(TORN, n, 0.2), frac(y * 70) < 0.25 ? 1 : 0); // juicy flesh rings
    if (padD(dp, x, y, z) < VS * 0.5) return padPaint(dp, x, y, z, n, true);
    if (trunkD(x, y, z) < VS * 0.5) {
      // corky bark plates, with the old areole scars still in rows
      const c = tone(BARK, n, 0.05);
      const th = Math.atan2(z, x) * 0.07;
      const row = Math.floor(y / 0.045), fa = frac(th / 0.045 + (row & 1) * 0.5), fy = y / 0.045 - row;
      if (Math.hypot(fa - 0.5, fy - 0.5) < 0.16) return BARK.dk;
      const [u, v] = faceUV(x, y, z, n);
      return tex(BARK, c, grain(u, v, VS, 4, 5));
    }
    return md.paint(x, y, z, n) ?? SAND.base;
  }, gloss);
  // ---- the branches: SDF paddles, then spines and sap beads from their areoles
  const fruitN = { k: 0 };
  let flowers = R() < 0.6 ? 1 + (R() < 0.3 ? 1 : 0) : 0;
  for (const br of roots) {
    const lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
    for (const p of br.pads)
      for (const s of [-1, 1]) for (const k of [-1, 1]) for (const a of [0, 1.15]) {
        const q = add(add(p.o, mul(p.u, a * p.L)), add(mul(p.w, (s * p.W) / 2), mul(p.n, k * (p.T + 0.04))));
        for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], q[i] - 0.03)), (hi[i] = Math.max(hi[i], q[i] + 0.03));
      }
    lo[1] = Math.max(lo[1], 0);
    const near = (x: number, y: number, z: number) => {
      let bd = 9, bp = br.pads[0];
      for (const p of br.pads) {
        const d = padD(p, x, y, z);
        if (d < bd) [bd, bp] = [d, p];
      }
      return [bd, bp] as const;
    };
    const sc = cb.p(br.name, 'stump', br.o);
    cb.rast(br.name, [lo, hi], (x, y, z) => near(x, y, z)[0], (x, y, z, n) => padPaint(near(x, y, z)[1], x, y, z, n));
    // spines (pale, darker at the base) and beads of sap at a few areoles on each face
    for (const p of br.pads)
      for (let ia = 1; ia < (p.L * 1.1) / SP; ia++)
        for (let ib = -5; ib <= 5; ib++) {
          const a = (ia + 0.5) * SP, b = ib * SP + (ia & 1 ? SP / 2 : 0);
          const at0 = add(add(p.o, mul(p.u, a)), mul(p.w, b));
          const g = padAt(p, ...at0);
          if (g.t < 0.12 || g.d2 > -VS * 2.5) continue;
          for (const s of [1, -1]) {
            const h = ihash(ia * 7 + s, ib + 31, Math.round(p.o[0] * 1e3) + seed);
            if (h > 0.2) continue;
            const nn = mul(p.n, s);
            const at = add(at0, mul(p.n, s * (g.th + VS * 0.4) + p.curl * g.e * g.e * p.T));
            if (h < 0.035) {
              const bb = vi(add(at, mul(nn, VS * 0.9)));
              sc.m.set(Math.floor(bb[0]), Math.floor(bb[1]), Math.floor(bb[2]), BEAD, VF.SOLID | VF.METAL);
              continue;
            }
            const spread = (frac(h * 37) - 0.5) * 1.2;
            for (const k of h < 0.1 ? [-1, 1] : [0]) {
              const dir = nrm(add(add(nn, mul(p.u, 0.35 + 0.2 * k)), mul(p.w, spread * 0.6 + k * 0.45)));
              const len = VS * (2.4 + frac(h * 91) * 1.4);
              line(sc.m, [vi(add(at, mul(nn, VS * 0.3))), vi(add(at, mul(dir, VS * 1.2)))], SPINE_D);
              line(sc.m, [vi(add(at, mul(dir, VS * 1.4))), vi(add(at, mul(dir, len)))], SPINE);
            }
          }
        }
    // fruits (tunas) on the top rims of the outer paddles, a flower or two
    for (const p of terminals.filter((t) => br.pads.includes(t))) {
      const nf = 1 + Math.floor(R() * 2.6);
      for (let i = 0; i < nf && fruitN.k < 8; i++) {
        const phi = (i / Math.max(1, nf - 1) - 0.5) * 1.4 + (R() - 0.5) * 0.15;
        const t = 0.55 + 0.55 * Math.sqrt(Math.max(0, 1 - phi * phi));
        const rim = add(add(p.o, mul(p.u, t * p.L * 0.95)), mul(p.w, phi * (p.W / 2) * 0.95));
        const out = nrm(add(mul(p.u, (t - 0.55) / 0.55 + 0.25), mul(p.w, phi)));
        const nm = 'fruit' + ++fruitN.k;
        if (flowers > 0 && i === Math.floor(nf / 2)) {
          flowers--;
          flower(cb, nm, br.name, rim, out, PETAL, 10, 1);
          continue;
        }
        fruit(cb, nm, br.name, rim, out, 0.058 + R() * 0.015, 0.024, 0.031, false);
      }
    }
    // the stump shows through where the paddle base meets the trunk (its stub stays hidden inside)
    const stm = cb.get('stump').model;
    const del: V3[] = [];
    sc.m.forEach((x, y, z) => {
      if (stm.has(x, y, z) && exposed(stm, x, y, z)) del.push([x, y, z]);
    });
    for (const [x, y, z] of del) sc.m.del(x, y, z);
  }
  const branches = roots.map((r) => r.name);
  return cb.build({ kind: 'healCactus', variant: 'pear', branches, height: cb.topY(), radius: 0.45 });
}

// ============================================================================ barrel
function buildBarrel(seed: number): RigSpec {
  const R = rng(seed * 17 + 3);
  const cb = new CB('heal_cactus_barrel_' + seed, VS);
  const H = 0.62 + R() * 0.2, Rb = 0.24 + R() * 0.06, N = 18 + Math.floor(R() * 4);
  const twist = (R() - 0.5) * 0.9;
  const md = mound(0.38, 0.08, R);
  const ring = ellF([0, 0.06, 0], [Rb * 0.72, 0.035, Rb * 0.72]);
  cb.p('stump', undefined, [0, 0, 0]);
  cb.rast('stump', [[-0.42, 0, -0.42], [0.42, 0.12, 0.42]], (x, y, z) => Math.min(md.f(x, y, z), ring(x, y, z)), (x, y, z, n) => {
    if (ring(x, y, z) < VS * 0.5) return Math.hypot(x, z) > Rb * 0.6 ? RIB.dk : tex(TORN, tone(TORN, n, 0.2), frac(Math.hypot(x, z) * 60) < 0.25 ? 1 : 0); // torn flesh rings
    return md.paint(x, y, z, n) ?? SAND.base;
  }, gloss);
  let fk = 0;
  const barrel = (name: string, cx: number, cz: number, h: number, r: number, crown: number, nR: number) => {
    const yc = h * 0.45, hy = h * 0.58, step = 0.056 * Math.sqrt(r / 0.27);
    const rb = (Y: number) => r * Math.sqrt(Math.max(0, 1 - ((Y - yc) / hy) ** 2));
    const crownD = ellF([cx, yc + hy, cz], [r * 0.34, 0.045, r * 0.34]);
    const rpOf = (y: number) => (y > h * 0.82 ? CROWN : RIB);
    // the nearest areole: on the nearest crest, on its along-rib lattice
    const areole = (x: number, y: number, z: number) => {
      const X = x - cx, Z = z - cz, th = Math.atan2(Z, X) + y * twist;
      const k = Math.round((th * nR) / (Math.PI * 2));
      const Yk = (Math.round((y - 0.07) / step - (k & 1) * 0.5) + (k & 1) * 0.5) * step + 0.07;
      const tk = (k / nR) * Math.PI * 2 - Yk * twist;
      const at: V3 = [cx + Math.cos(tk) * rb(Yk), Yk, cz + Math.sin(tk) * rb(Yk)];
      return { at, tk, Yk, d: Math.hypot(x - at[0], y - at[1], z - at[2]), dy: y - Yk };
    };
    const body: F = (x, y, z) => {
      const X = x - cx, Z = z - cz;
      const th = Math.atan2(Z, X) + y * twist;
      const cr = Math.pow(0.5 + 0.5 * Math.cos(nR * th), 1.4);
      const tub = 1 + 0.035 * cr * Math.cos(((y - 0.07) / step) * Math.PI * 2 + (Math.round((th * nR) / (Math.PI * 2)) & 1) * Math.PI);
      const k = Math.hypot(Math.hypot(X, Z) / (r * (0.85 + 0.15 * cr) * tub), (y - yc) / hy);
      let d = (k - 1) * Math.min(r * 0.85, hy) * 0.85;
      d = smax(d, -crownD(x, y, z), 0.02);
      const a = areole(x, y, z);
      if (a.Yk < h * 0.95 && a.Yk > 0.05) d -= VS * 0.6 * Math.max(0, 1 - a.d / (VS * 1.3));
      return Math.max(d, -y + 0.016);
    };
    cb.p(name, 'stump', [cx, 0.03, cz]);
    cb.rast(name, [[cx - r - 0.03, 0.01, cz - r - 0.03], [cx + r + 0.03, h + 0.04, cz + r + 0.03]], body, (x, y, z, n) => {
      const X = x - cx, Z = z - cz, th = Math.atan2(Z, X) + y * twist;
      const cr = 0.5 + 0.5 * Math.cos(nR * th);
      const a = areole(x, y, z);
      if (a.Yk < h * 0.95 && a.Yk > 0.05 && a.d < VS * 1.35) return a.d < VS * 0.8 ? tone(FELT, n, 0.25) : a.dy < 0 ? FELT.sh : tone(rpOf(y), n, 0.3); // felt cushion with its lit rim
      if (y > h * 0.9 && crownD(x, y, z) < 0.02) return tex(FELT, tone(FELT, n, 0.1), frac(th * 9 + y * 40) < 0.3 ? 1 : 0); // the woolly crown
      const rp = rpOf(y);
      let c = tone(rp, n, cr > 0.82 ? 0.25 : cr < 0.18 ? -0.4 : 0);
      if (cr > 0.93) c = rp.lt; // the lit crest line
      if (y < 0.07) c = tex(rp, c, 1); // dusty foot
      // the tubercle swell between areoles catches the light just above each cushion
      if (cr > 0.6 && a.dy > VS * 1.9 && a.dy < VS * 3.4) c = tex(rp, c, 2);
      return c;
    });
    const m = cb.get(name).s.m;
    // spines: a red hooked central and pale radials from every other areole
    for (let k = 0; k < nR; k++)
      for (let Y = 0.07 + (k & 1) * step * 0.5; Y < h * 0.95; Y += step) {
        const tk = (k / nR) * Math.PI * 2 - Y * twist;
        const rr = rb(Y);
        if (rr < 0.03) continue;
        const h0 = ihash(k, Math.round(Y * 1000), seed);
        if (h0 > 0.3) continue;
        const nn = nrm([Math.cos(tk), (Y - yc) * 0.8, Math.sin(tk)]);
        const at: V3 = [cx + Math.cos(tk) * (rr + VS * 0.5), Y, cz + Math.sin(tk) * (rr + VS * 0.5)];
        const tip = add(at, mul(nrm(add(nn, [0, 0.35, 0])), VS * 2.5));
        line(m, [vi(add(at, mul(nn, VS * 0.4))), vi(tip)], HOOK);
        const ti = vi(tip);
        m.set(Math.floor(ti[0]), Math.floor(ti[1]) - 1, Math.floor(ti[2]), HOOK_T);
        const tg: V3 = [-Math.sin(tk), 0, Math.cos(tk)];
        for (const s of [-1, 1]) line(m, [vi(add(at, mul(nn, VS * 0.4))), vi(add(at, mul(nrm(add(add(nn, mul(tg, s * 1.1)), [0, -0.25, 0])), VS * 1.7)))], SPINE);
        if (h0 < 0.03) {
          const b = vi(add(at, mul(nn, VS * 1.2)));
          m.set(Math.floor(b[0]), Math.floor(b[1]) - 1, Math.floor(b[2]), BEAD, VF.SOLID | VF.METAL);
        }
      }
    if (crown) {
      const nfr = crown;
      for (let f = 0; f < nfr; f++) {
        const a = (f / nfr) * Math.PI * 2 + R() * 0.3;
        const rr = r * (0.3 + R() * 0.08);
        const base: V3 = [cx + Math.cos(a) * rr, h * 0.985, cz + Math.sin(a) * rr];
        const d = nrm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]);
        if (f % 3 === 1) flower(cb, 'bloom' + ++fk, name, base, d, OPETAL, 8, 1.1);
        else fruit(cb, 'bloom' + ++fk, name, base, d, 0.05, 0.02, 0.025, true);
      }
    }
  };
  barrel('barrel', 0, 0, H, Rb, 6 + Math.floor(R() * 3), N);
  const parts = ['barrel'];
  const nPup = 1 + (R() < 0.5 ? 1 : 0);
  for (let p = 0; p < nPup; p++) {
    const a = R() * 6.28;
    const d = Rb + 0.08 + R() * 0.04;
    barrel('pup' + (p + 1), Math.cos(a) * d, Math.sin(a) * d, H * (0.32 + R() * 0.12), Rb * (0.38 + R() * 0.1), R() < 0.5 ? 3 + Math.floor(R() * 2) : 0, 12 + (p & 1) * 2);
    parts.push('pup' + (p + 1));
  }
  const stm = cb.get('stump').model;
  for (const b of parts) {
    const m = cb.get(b).model;
    const del: V3[] = [];
    m.forEach((x, y, z) => {
      if (stm.has(x, y, z) && exposed(stm, x, y, z)) del.push([x, y, z]);
    });
    for (const [x, y, z] of del) m.del(x, y, z);
  }
  return cb.build({ kind: 'healCactus', variant: 'barrel', branches: parts, height: H + 0.08, radius: Rb + 0.12 });
}

const memo = memoBy((k: string) => k, (k: string) => {
  const [kind, seed] = k.split(':');
  return kind === 'barrel' ? buildBarrel(+seed) : buildPear(+seed);
});
/** a healing cactus (seeded): 'pear' (prickly-pear clump) or 'barrel' */
export function healCactusRig(seed: number, kind: 'pear' | 'barrel' = 'pear'): RigSpec {
  return memo(`${kind}:${seed}`);
}

// ============================================================================ sway / regrow
class Spr {
  x = 0;
  v = 0;
  step(dt: number, k = 90, c = 5) {
    // small steps, so a long frame never throws the wobble out of bounds
    dt = Math.min(dt, 0.1);
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-k * this.x - c * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
/**
 * Springy wobble of the branches (each pivots at its base): `push` a direction
 * (hit, a board riding past), plus a gentle breeze sway. `grow` 0..1 scales the
 * branches up from their stubs (staggered, with a little overshoot).
 */
export class CactusSway {
  private sx: Spr[] = [];
  private sz: Spr[] = [];
  private names: string[];
  t = Math.random() * 10;
  grow = 1;
  constructor(public rig: RigInstance) {
    this.names = (rig.geo.spec.meta?.branches as string[]) ?? [];
    for (let i = 0; i < this.names.length; i++) {
      this.sx.push(new Spr());
      this.sz.push(new Spr());
    }
  }
  push(dx: number, dz: number, power: number) {
    for (let i = 0; i < this.names.length; i++) {
      const k = power * (0.7 + 0.6 * ((i * 0.37) % 1));
      this.sx[i].v += dz * k;
      this.sz[i].v -= dx * k;
    }
  }
  update(dt: number) {
    this.t += dt;
    const n = this.rig.nodes;
    for (let i = 0; i < this.names.length; i++) {
      const breeze = Math.sin(this.t * 1.1 + i * 1.7) * 0.012;
      const x = this.sx[i].step(dt) + breeze, z = this.sz[i].step(dt);
      const node = n[this.names[i]];
      if (!node) continue;
      node.rotation.set(x, 0, z);
      // staggered sprouting
      const g = Math.max(0, Math.min(1, this.grow * (1 + this.names.length * 0.25) - i * 0.25));
      const sc = g <= 0 ? 0.0001 : g >= 1 ? 1 : Math.max(0.0001, sstep(0, 1, g) * (1 + Math.sin(g * Math.PI) * 0.14));
      node.scale.setScalar(sc);
      node.visible = g > 0;
    }
  }
}
