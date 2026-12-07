// The walking flytrap (~2.5 m), an SDF sculpt on the critter kit (enemies/critterKit.ts,
// enemies/sdf.ts): a giant Venus flytrap that pulls itself along on six gnarled root legs. Built for
// the horde's 'beetle' skeleton (tripod root gait, rearing lunge, snapping side leaves). The bulb,
// leaves and roots on a 1/32 grid, the stalk and the trap on 1/34.
//  - A plant, sculpted as one (CLAUDE.md plant rules): every leaf is a real modelled blade (a
//    thin loft along a curved rib) with a midrib, side veins and a scalloped margin; nothing is a
//    flat card. The bulb is a woody corm under a rosette of drooping leaves and two baby traps;
//    a thick fleshy stalk with a leafy sheath and a few thorns carries the trap.
//  - The trap: two cupped lobes on a hinge (head = upper lobe, jaw = lower lobe), crimson inside
//    with radiating veins and a band of digestive glands, three trigger hairs each, a glossy rim
//    with nectar glands and a fringe of long interlocking cilia; green outside flushing red toward
//    the rim, a lit midrib.
//  - Roots: tapering gnarled legs with fissured bark, knots, hanging rootlets and a dirt clod.
// Variants: 0 classic green, 1 bog-wine morph. Alpha ("Pitcher Queen"): thorny, with a ring of
// acid-filled pitcher cups growing from its bulb.
//
// Rig (faces +Z): body (root) ─ head (stalk + upper lobe) ─ jaw (lower lobe, rest [0.4, 0, 0])
//                            ├ mandible_l, mandible_r (snapping side leaves, rotate about Y)
//                            └ leg_l1..3, leg_r1..3 (root legs)
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, boxOf, tubeF } from '../enemies/critterKit';
import { type F, type V, type Ramp, capF, ellF, smin, frac, tone, shd, lit, faceUV, boxAround, grain, loft, add, mul, sub, nrm, cross, L3, clamp, punct } from '../enemies/sdf';

export interface FlytrapOpts {
  alpha?: boolean;
  variant?: number;
}

const VS = 1 / 32, HVS = 1 / 32;
// the trap's hinge (metres) and its shape: lobe half-width A, half-length B, cup depth
const HY = 2.05, HZ = 0.42, A = 0.62, B = 0.56, CUP = 0.26, TH = 0.03;
const UP_OPEN = -0.5, JAW_REST = 0.4;

interface Pal { leaf: Ramp; flush: Ramp; inn: Ramp; rim: Ramp; cil: Ramp; bark: Ramp; root: Ramp; dirt: Ramp }
const PALS: Pal[] = [
  {
    leaf: R5(0xa6d064, 0x82b048, 0x5e8a32, 0x426624, 0x284014), flush: R5(0xe8806a, 0xcc5a48, 0xa8403a, 0x7c2c2a, 0x4c1818),
    inn: R5(0xf0606a, 0xd8384a, 0xb8243a, 0x8a1428, 0x560a18), rim: R5(0xfaa070, 0xec7454, 0xd4523e, 0xa63a2e, 0x6a2018),
    cil: R5(0xf2f4b8, 0xdce098, 0xbec276, 0x969a56, 0x5e6236), bark: R5(0xa89464, 0x8a7848, 0x6c5c34, 0x4e4224, 0x2e2614),
    root: R5(0x9a7a52, 0x7e623e, 0x624a2c, 0x46341e, 0x2a1e10), dirt: R5(0x8c7458, 0x705a42, 0x56442e, 0x3e3020, 0x241a10),
  },
  {
    leaf: R5(0x9a6a7a, 0x7a4a5c, 0x5c3446, 0x422232, 0x28141e), flush: R5(0xe07a62, 0xc4583e, 0xa03c30, 0x762826, 0x461616),
    inn: R5(0xd85462, 0xbc2c3e, 0x9a1a2c, 0x701020, 0x440810), rim: R5(0xf6aa70, 0xe88050, 0xd05c3a, 0xa0422c, 0x642618),
    cil: R5(0xf6e6b6, 0xe8cc94, 0xcca872, 0xa08050, 0x664e30), bark: R5(0x9a8460, 0x7c6846, 0x604e32, 0x443622, 0x281e12),
    root: R5(0x8e6c4c, 0x725238, 0x583e28, 0x3e2a1a, 0x24180e), dirt: R5(0x80684e, 0x64503a, 0x4c3c2a, 0x36281c, 0x20160e),
  },
];
const ALPHA: Pal = {
  ...PALS[0],
  leaf: R5(0x8cba52, 0x6a983c, 0x4c742a, 0x34541c, 0x1e3410), inn: R5(0xec5262, 0xd02a40, 0xae1832, 0x820e24, 0x500814),
};
const ACID = 0x9dff3a, THORN = R5(0xfff6e0, 0xf2e2bc, 0xdcc49a, 0xae946c, 0x6e5a40);

/** rotate p about the X axis through the hinge by ang (three.js sense: +ang tips +Z down) */
const hingeRot = (p: V, ang: number): V => {
  const y = p[1] - HY, z = p[2] - HZ, c = Math.cos(ang), s = Math.sin(ang);
  return [p[0], HY + y * c - z * s, HZ + y * s + z * c];
};
/** one lobe (side +1 upper, -1 lower) opened by ang: its SDF and its local frame for painting */
function lobe(side: 1 | -1, ang: number, seed: number) {
  const loc = (x: number, y: number, z: number): V => {
    const q = hingeRot([x, y, z], -ang);
    return [q[0], q[1] - HY, q[2] - HZ];
  };
  const shellF = (lx: number, ly: number, lz: number) => {
    const ex = lx / A, ez = (lz - B) / B, r = Math.hypot(ex, ez);
    const hm = side * (CUP * (1 - Math.min(1, r * r)) + 0.012);
    return Math.max(Math.abs(ly - hm) - TH, (r - 1) * Math.min(A, B) * 0.9);
  };
  // cilia: long teeth round the free rim, leaning toward the other lobe so they interlock
  const cilia: { f: F; a: V; b: V }[] = [];
  const N = 21;
  for (let i = 0; i <= N; i++) {
    const ph = -Math.PI * 0.12 + (i / N) * Math.PI * 1.24 + (side > 0 ? 0 : Math.PI / N / 2);
    const ca = Math.cos(ph), sa = Math.sin(ph);
    const base: V = [A * ca * 0.97, side * 0.016, B + B * sa * 0.97];
    const out = nrm([ca / A, 0, sa / B]);
    const len = 0.17 + 0.05 * Math.sin(i * 1.7 + seed);
    const tip = add(base, add(mul(out, len), [0, -side * len * 0.42, 0]));
    cilia.push({ f: capF(base, tip, 0.021, 0.009), a: base, b: tip });
  }
  const trig: { f: F; a: V }[] = [];
  for (let i = 0; i < 3; i++) {
    const a = seed + i * 2.1;
    const lx = Math.cos(a) * 0.2, lz = B + Math.sin(a) * 0.16;
    const r2 = (lx / A) ** 2 + ((lz - B) / B) ** 2;
    const ly = side * (CUP * (1 - r2) + 0.012) - side * TH;
    trig.push({ f: capF([lx, ly, lz], [lx, ly - side * 0.08, lz + 0.01], 0.01, 0.003), a: [lx, ly, lz] });
  }
  const f: F = (x, y, z) => {
    const [lx, ly, lz] = loc(x, y, z);
    let d = shellF(lx, ly, lz);
    if (Math.hypot(lx / A, (lz - B) / B) > 0.8) for (const c of cilia) d = Math.min(d, c.f(lx, ly, lz));
    for (const t of trig) d = Math.min(d, t.f(lx, ly, lz));
    return d;
  };
  const paint = (P: Pal) => (x: number, y: number, z: number, n: V, d: number) => {
    const [lx, ly, lz] = loc(x, y, z);
    if (d < -HVS * 2.5) return P.leaf.base;
    const ex = lx / A, ez = (lz - B) / B, r = Math.hypot(ex, ez);
    if (r > 0.97) {
      for (const c of cilia) if (c.f(lx, ly, lz) < 0.005) {
        const t = Math.hypot(...sub([lx, ly, lz], c.a)) / Math.hypot(...sub(c.b, c.a));
        return t < 0.35 ? tone(P.rim, n, 0) : tone(P.cil, n, t > 0.8 ? 0.3 : 0.05);
      }
    }
    for (const t of trig) if (t.f(lx, ly, lz) < 0.004) return 0x2a0a10;
    const hm = side * (CUP * (1 - Math.min(1, r * r)) + 0.012);
    const inner = (ly - hm) * side < 0;
    const ph = Math.atan2(lz, lx * (B / A));
    if (r > 0.86) {
      // the glossy rim, dotted with nectar glands
      const c = tone(P.rim, n, inner ? 0.1 : -0.1);
      return frac(ph / 0.13) < 0.24 ? lit(P.rim, c) : c;
    }
    if (inner) {
      const c = tone(P.inn, n, 0.15);
      if (Math.abs(lx) < HVS * 0.8 || frac(ph / 0.16) < HVS * 1.1 / (0.16 * Math.max(0.05, Math.hypot(lx, lz)))) return shd(P.inn, shd(P.inn, c)); // radiating veins
      return r > 0.7 && frac(ph / 0.13) < 0.3 ? lit(P.inn, c) : c; // the gland band inside the rim
    }
    // outside: green with a red flush toward the rim, a lit midrib and cross veins
    const R = r > 0.62 ? P.flush : P.leaf;
    const c = tone(R, n, 0.05);
    if (Math.abs(lx) < HVS * 0.8) return lit(P.leaf, lit(P.leaf, tone(P.leaf, n)));
    return frac(ph / 0.27) < HVS * 1.1 / (0.27 * Math.max(0.05, Math.hypot(lx, lz))) ? shd(R, c) : c;
  };
  return { f, paint };
}

/** a leaf blade along a rib: a thin loft, midrib, chevron side veins, scalloped margin, flushed edge */
function blade(rib: V[], wMax: number, th: number, ref: V, P: Pal, vs: number, o: { serr?: number; flush?: boolean } = {}) {
  const Lf = loft(rib, (t) => Math.max(0.004, wMax * Math.sin(Math.min(1, t * 1.08 + 0.04) * Math.PI) * (1 - 0.18 * (o.serr ?? 0) * (0.5 + 0.5 * Math.cos(t * 60)))), (t) => th * (1 - 0.5 * t) + 0.004, { ref, N: 36 });
  let len = 0;
  for (let i = 1; i < rib.length; i++) len += Math.hypot(...sub(rib[i], rib[i - 1]));
  const paint = (x: number, y: number, z: number, n: V) => {
    const [t, u] = Lf.at(x, y, z);
    const w = wMax * Math.sin(Math.min(1, t * 1.08 + 0.04) * Math.PI);
    const R = o.flush && Math.abs(u) > w * 0.72 ? P.flush : P.leaf;
    const c = tone(R, n, 0.08);
    if (Math.abs(u) < vs * 0.7) return lit(P.leaf, lit(P.leaf, tone(P.leaf, n))); // midrib
    if (Math.abs(u) > w * 0.84) return lit(R, c); // the pale margin
    return frac((t * len - Math.abs(u) * 0.7) / (vs * 5)) < 0.2 ? shd(R, c) : c; // chevron veins
  };
  return { f: Lf.f, paint };
}

function build(o: FlytrapOpts): RigSpec {
  const alpha = !!o.alpha;
  const variant = ((o.variant ?? 0) % PALS.length + PALS.length) % PALS.length;
  const P = alpha ? ALPHA : PALS[variant];
  const cb = new CB(alpha ? 'oasis_flytrap_alpha' : 'oasis_flytrap' + (o.variant ? '_v' + o.variant : ''), VS);
  const seed = alpha ? 31 : 7 + variant * 5;

  // ------------------------------------------------------------ the bulb: woody corm, leaf rosette, baby traps
  cb.p('body', undefined, [0, 0.72, 0], 1 / 30);
  const cormF: F = (x, y, z) => {
    let d = ellF([0, 0.72, 0], [0.42, 0.36, 0.4])(x, y, z);
    d = smin(d, ellF([0.2, 0.86, 0.14], [0.2, 0.16, 0.2])(x, y, z), 0.08);
    d = smin(d, ellF([-0.18, 0.62, -0.16], [0.22, 0.18, 0.2])(x, y, z), 0.08);
    d = smin(d, ellF([0.12, 0.55, -0.2], [0.2, 0.16, 0.18])(x, y, z), 0.08);
    d = smin(d, ellF([-0.14, 0.58, 0.2], [0.18, 0.14, 0.17])(x, y, z), 0.08);
    d = smin(d, ellF([0, 1.0, 0], [0.24, 0.12, 0.24])(x, y, z), 0.08);
    return smin(d, ellF([0, 0.45, 0], [0.32, 0.12, 0.3])(x, y, z), 0.08);
  };
  const barkPaint = (x: number, y: number, z: number, n: V) => {
    if (y > 0.96) return tone(P.leaf, n, 0.05); // green where the leaves sheath the crown
    const R = y > 0.9 ? P.leaf : P.bark;
    const c = tone(R, n, 0.04);
    if (frac((y + 0.02 * Math.sin(Math.atan2(z, x) * 5)) / (VS * 6)) < 0.17) return shd(R, shd(R, c)); // growth rings
    const [a, b] = faceUV(x, y, z, n);
    const g = grain(a, b, VS, 5, 8); // vertical fissures
    return g === 1 ? shd(R, c) : g === 2 ? lit(R, c) : c;
  };
  const leaves: ReturnType<typeof blade>[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const out: V = [Math.sin(a), 0, Math.cos(a)];
    const p0: V = [out[0] * 0.16, 1.0, out[2] * 0.16];
    const L = 0.72 + 0.1 * Math.sin(i * 2.3);
    const rib: V[] = [p0, add(p0, [out[0] * L * 0.42, 0.2, out[2] * L * 0.42]), add(p0, [out[0] * L * 0.78, 0.08, out[2] * L * 0.78]), add(p0, [out[0] * L, -0.22, out[2] * L])];
    leaves.push(blade(rib, 0.12, 0.022, [-out[2], 0, out[0]], P, VS, { serr: 1, flush: true }));
  }
  // two baby traps on short stalks
  const babies: { stalk: ReturnType<typeof tubeF>; c: V; up: F; lo: F }[] = [];
  for (const [x, z, h, yaw] of [[0.28, -0.12, 1.22, 1.2], [-0.24, 0.16, 1.14, -0.6]] as [number, number, number, number][]) {
    const c: V = [x * 1.15, h + 0.03, z * 1.1];
    const st = tubeF([[x * 0.6, 0.98, z * 0.6], [x, h - 0.08, z], c], 0.03, 0.022, 10);
    const fw: V = [Math.sin(yaw), 0, Math.cos(yaw)];
    const lc = add(c, mul(fw, 0.07));
    babies.push({ stalk: st, c: lc, up: ellF(add(lc, [0, 0.025, 0]), [0.08, 0.03, 0.075], [0.3, yaw, 0]), lo: ellF(add(lc, [0, -0.025, 0]), [0.08, 0.03, 0.075], [-0.25, yaw, 0]) });
  }
  // the Pitcher Queen's cups and thorns
  const cups: { ax: V; top: V; f: F; acid: F; lid: F; c: V }[] = [];
  const thorns: { f: F; a: V }[] = [];
  if (alpha) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.8;
      const out: V = [Math.sin(a), 0, Math.cos(a)];
      const base: V = [out[0] * 0.34, 0.5, out[2] * 0.34], top: V = add(base, [out[0] * 0.2, 0.5, out[2] * 0.2]);
      const ax = nrm(sub(top, base));
      const R = (t: number) => 0.06 + 0.07 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.8) + (t > 0.9 ? (t - 0.9) * 0.4 : 0);
      const f: F = (x, y, z) => {
        const q = sub([x, y, z], base), h = dot3(q, ax), t = h / 0.54;
        const r = Math.hypot(...sub(q, mul(ax, h)));
        const tt = clamp(t, 0, 1);
        let d = Math.max(r - R(tt), -h, h - 0.54);
        if (t > 0.55) d = Math.max(d, R(tt) - 0.024 - r); // hollow mouth
        return d;
      };
      const ac = add(base, mul(ax, 0.43));
      cups.push({ ax, top, f, c: base, acid: (x, y, z) => Math.max(Math.hypot(...sub([x, y, z], ac)) - 0.11, Math.abs(y - ac[1]) - 0.012), lid: ellF(add(top, [-out[0] * 0.07, 0.1, -out[2] * 0.07]), [0.12, 0.022, 0.1], [0, a, 0.6]) });
    }
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, y = 0.42 + (i % 6) * 0.09;
      const r = 0.38 + Math.sin(i) * 0.03;
      const p: V = [Math.sin(a) * r, y, Math.cos(a) * r];
      thorns.push({ f: capF(p, add(p, [Math.sin(a) * 0.1, 0.03, Math.cos(a) * 0.1]), 0.024, 0.009), a: p });
    }
  }
  cb.rast('body', [[-1.05, 0.25, -1.05], [1.05, 1.5, 1.05]], (x, y, z) => {
    let d = cormF(x, y, z);
    if (y > 0.6) for (const l of leaves) d = Math.min(d, l.f(x, y, z));
    for (const b of babies) d = Math.min(d, b.stalk.f(x, y, z), b.up(x, y, z), b.lo(x, y, z));
    for (const c of cups) d = Math.min(d, c.f(x, y, z), c.acid(x, y, z), c.lid(x, y, z));
    for (const t of thorns) d = Math.min(d, t.f(x, y, z));
    return d;
  }, (x, y, z, n, d) => {
    if (d < -VS * 2.5) return P.bark.base;
    for (const t of thorns) if (Math.hypot(...sub([x, y, z], t.a)) < 0.14 && t.f(x, y, z) < 0.004) return tone(THORN, n, 0.1);
    for (const c of cups) {
      if (c.acid(x, y, z) < 0.004 && c.f(x, y, z) > 0) return ACID;
      if (c.lid(x, y, z) < 0.004) return tone(P.leaf, n, 0.1);
      if (c.f(x, y, z) < 0.004) {
        const h = dot3(sub([x, y, z], c.c), c.ax) / 0.54;
        if (h > 0.9) return frac(Math.atan2(z - c.c[2], x - c.c[0]) * 3.2) < 0.5 ? tone(P.rim, n, 0.1) : tone(P.inn, n); // ribbed peristome
        const R = h > 0.5 ? P.flush : P.leaf;
        const cc = tone(R, n, 0.05);
        return punct(Math.atan2(z - c.c[2], x - c.c[0]) * 0.12, h * 0.54, VS, 3) ? shd(R, shd(R, cc)) : cc; // red-veined spots
      }
    }
    for (const b of babies) {
      if (b.stalk.f(x, y, z) < 0.004) return tone(P.leaf, n, 0.05);
      if (b.up(x, y, z) < 0.004 || b.lo(x, y, z) < 0.004) return Math.abs(y - b.c[1]) < 0.012 ? tone(P.inn, n, 0.2) : tone(P.flush, n);
    }
    if (y > 0.7 && cormF(x, y, z) > 0.004) for (const l of leaves) if (l.f(x, y, z) < 0.004) return l.paint(x, y, z, n);
    return barkPaint(x, y, z, n);
  }, (c) => (c === ACID ? VF.SOLID | VF.EMISSIVE : 0));

  // ------------------------------------------------------------ the stalk + upper lobe (head)
  cb.p('head', 'body', [0, 1.02, 0], HVS);
  const stalk = tubeF([[0, 0.98, 0], [0, 1.45, -0.06], [0, 1.8, 0.06], [0, 2.0, 0.26], [0, 2.05, HZ - 0.02]], alpha ? 0.13 : 0.115, 0.08, 26);
  const sheath = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const out: V = [Math.sin(a), 0, Math.cos(a)];
    return blade([add([0, 1.02, 0], mul(out, 0.08)), add([0, 1.24, 0], mul(out, 0.16)), add([0, 1.42, 0], mul(out, 0.22))], 0.07, 0.016, [-out[2], 0, out[0]], P, HVS);
  });
  const spines: { f: F; a: V }[] = [];
  for (let i = 0; i < (alpha ? 10 : 6); i++) {
    const p = stalk.pts[4 + Math.floor((i / (alpha ? 10 : 6)) * 17)];
    const a = i * 2.4;
    spines.push({ f: capF(p, add(p, [Math.sin(a) * 0.12, 0.05, Math.cos(a) * 0.12]), 0.022, 0.009), a: p });
  }
  const upper = lobe(1, UP_OPEN, seed);
  cb.rast('head', [[-0.95, 0.95, -0.4], [0.95, 2.75, 2.0]], (x, y, z) => {
    let d = Math.min(stalk.f(x, y, z), upper.f(x, y, z));
    if (y < 1.5) for (const s of sheath) d = Math.min(d, s.f(x, y, z));
    for (const s of spines) d = Math.min(d, s.f(x, y, z));
    return d;
  }, (x, y, z, n, d) => {
    if (d < -HVS * 2.5) return P.leaf.base;
    for (const s of spines) if (Math.hypot(...sub([x, y, z], s.a)) < 0.16 && s.f(x, y, z) < 0.004) return tone(THORN, n, 0.1);
    if (stalk.f(x, y, z) < 0.004) {
      const [t, s] = stalk.at(x, y, z);
      const c = tone(P.leaf, n, 0.05);
      const ang = Math.atan2(z - stalk.pts[Math.round(t * 25)][2], x);
      if (frac(ang / (Math.PI / 5)) < 0.12) return lit(P.leaf, c); // fleshy ridges along the stalk
      return frac(s / (HVS * 7)) < 0.14 ? shd(P.leaf, c) : c;
    }
    if (y < 1.5) for (const s of sheath) if (s.f(x, y, z) < 0.004) return s.paint(x, y, z, n);
    return upper.paint(P)(x, y, z, n, d);
  });

  // ------------------------------------------------------------ the lower lobe (jaw), built in its rest pose
  cb.p('jaw', 'head', [0, HY, HZ], HVS, [JAW_REST, 0, 0]);
  const lower = lobe(-1, JAW_REST, seed + 3);
  // acid drool hanging off the lower lobe
  const drool = ([[0.25, 0.22], [-0.18, 0.3], [0.05, 0.16]] as [number, number][]).map(([x, len]) => {
    const a = hingeRot([x, HY - 0.2, HZ + 0.9], JAW_REST);
    return tubeF([a, add(a, [0.01, -len * 0.6, 0.02]), add(a, [0, -len, 0.01])], 0.018, 0.012, 6);
  });
  cb.rast('jaw', [[-0.95, 1.2, 0.2], [0.95, 2.35, 1.9]], (x, y, z) => {
    let d = lower.f(x, y, z);
    for (const g of drool) d = Math.min(d, g.f(x, y, z));
    return d;
  }, (x, y, z, n, d) => {
    for (const g of drool) if (g.f(x, y, z) < 0.004 && lower.f(x, y, z) > 0) return g.at(x, y, z)[0] > 0.8 ? 0xe2ffa0 : 0xb8e85a;
    return lower.paint(P)(x, y, z, n, d);
  }, (c) => (c === 0xe2ffa0 || c === 0xb8e85a ? VF.SOLID | VF.METAL : 0));

  // ------------------------------------------------------------ the snapping side leaves
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'mandible_l' : 'mandible_r';
    cb.p(nm, 'body', [0.3 * s, 1.0, 0.15]);
    const rib: V[] = [[0.3 * s, 1.0, 0.15], [0.62 * s, 1.24, 0.4], [0.86 * s, 1.52, 0.74], [0.92 * s, 1.74, 1.02], [0.84 * s, 1.84, 1.18]];
    const bl = blade(rib, 0.15, 0.026, [0, 1, 0], P, VS, { serr: 0.6, flush: true });
    const sp: { f: F; a: V }[] = [];
    for (let i = 1; i < 9; i++) {
      const t = i / 9, p = catmull(rib, t), q = catmull(rib, Math.min(1, t + 0.02));
      const tan = nrm(sub(q, p));
      const side = nrm(cross(tan, cross([0, 1, 0], tan)));
      const w = 0.15 * Math.sin(Math.min(1, t * 1.08 + 0.04) * Math.PI);
      for (const e of [1, -1]) {
        const b0 = add(p, mul(side, e * w * 0.9));
        sp.push({ f: capF(b0, add(b0, add(mul(side, e * 0.09), mul(tan, 0.04))), 0.019, 0.008), a: b0 });
      }
    }
    const tip = rib[rib.length - 1];
    sp.push({ f: capF(tip, add(tip, [-0.06 * s, -0.08, 0.06]), 0.028, 0.009), a: tip });
    cb.rast(nm, boxOf(rib, 0.3), (x, y, z) => {
      let d = bl.f(x, y, z);
      for (const q of sp) d = Math.min(d, q.f(x, y, z));
      return d;
    }, (x, y, z, n, d) => {
      if (d < -VS * 2.5) return P.leaf.base;
      for (const q of sp) if (Math.hypot(...sub([x, y, z], q.a)) < 0.14 && q.f(x, y, z) < 0.004) return tone(THORN, n, 0.1);
      return bl.paint(x, y, z, n);
    });
  }

  // ------------------------------------------------------------ root legs
  const legs: [string, V, number][] = [['1', [0.25, 0.5, 0.2], 0.5], ['2', [0.28, 0.48, 0.0], 0.0], ['3', [0.25, 0.5, -0.2], -0.5]];
  for (const [k, piv, ang] of legs) for (const s of [1, -1]) {
    const nm = (s > 0 ? 'leg_l' : 'leg_r') + k;
    const pv: V = [piv[0] * s, piv[1], piv[2]];
    const dir: V = [Math.cos(ang) * s, 0, Math.sin(ang)];
    const pt = (r: number, y: number): V => [pv[0] + dir[0] * r, y, pv[2] + dir[2] * r];
    cb.p(nm, 'body', pv, 1 / 28); // the roots on a slightly coarser grid
    const root = tubeF([pv, pt(0.35, 0.64), pt(0.66, 0.5), pt(0.84, 0.22), pt(0.88, 0.03)], alpha ? 0.12 : 0.1, 0.035, 26);
    const knots = [7, 13, 19].map((i) => ellF(root.pts[i], [0.06, 0.05, 0.06]));
    const rootlets = [11, 19].map((i, j) => {
      const p = root.pts[i];
      const tip = add(p, [(Math.sin(j * 3 + seed) * 0.1), -0.14 - j * 0.03, Math.cos(j * 5 + seed) * 0.1]);
      return tubeF([p, add(L3(p, tip, 0.5), [0, 0.03, 0]), tip], 0.024, 0.008, 8);
    });
    const foot = root.pts[25];
    const clod = ellF([foot[0], 0.05, foot[2]], [0.08, 0.055, 0.08]);
    cb.rast(nm, boxOf([...root.pts, foot], 0.2), (x, y, z) => {
      let d = root.f(x, y, z);
      for (const q of knots) d = smin(d, q(x, y, z), 0.03);
      for (const r of rootlets) d = Math.min(d, r.f(x, y, z));
      return Math.max(Math.min(d, clod(x, y, z)), -y);
    }, (x, y, z, n, d) => {
      if (d < -VS * 2.5) return P.root.base;
      if (clod(x, y, z) < 0.004) {
        const c = tone(P.dirt, n, 0.1);
        return punct(x + z, y, VS, 3) ? shd(P.dirt, c) : c;
      }
      const t = root.at(x, y, z)[0];
      const R = t > 0.78 ? P.dirt : P.root;
      const c = tone(R, n, 0.04);
      const [a, b] = faceUV(x, y, z, n);
      const g = grain(a, b, VS, 5, 10);
      return g === 1 ? shd(R, shd(R, c)) : g === 2 ? lit(R, c) : c;
    });
  }

  // ------------------------------------------------------------ sockets + meta
  cb.sock('mouth', 'head', [0, HY + 0.05, HZ + 0.55]);
  cb.sock('trap', 'jaw', hingeRot([0, HY, HZ + 0.55], JAW_REST));
  cb.sock('head_top', 'head', [0, HY + 0.6, HZ + 0.3]);
  const top = cb.topY();
  return cb.build({
    kind: 'plant',
    height: top,
    radius: 0.75,
    headFrac: 0.7,
    hit: [
      { node: 'head', offset: [0, 1.0, 0.7], r: 0.6, part: 'head', weak: 1.3 },
      { node: 'body', offset: [0, 0, 0], r: 0.5, part: 'torso' },
    ],
    expressions: { neutral: { jaw: 0 }, angry: { jaw: 0.15 }, hurt: { jaw: 0.25 }, defeated: { jaw: 0.4 } },
  });
}

const dot3 = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a point on a Catmull-Rom curve at t (0..1) */
function catmull(pts: V[], t: number): V {
  const s = clamp(t, 0, 1) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(s)), u = s - k;
  const g = (i: number) => pts[clamp(i, 0, pts.length - 1)];
  const p0 = g(k - 1), p1 = g(k), p2 = g(k + 1), p3 = g(k + 2);
  const cr = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u * u * u);
  return [cr(0), cr(1), cr(2)];
}

const cache = new Map<string, RigSpec>();
export function oasisFlytrapRig(o: FlytrapOpts = {}): RigSpec {
  const k = (o.alpha ? 'a' : 'n') + (o.variant ?? 0);
  let r = cache.get(k);
  if (!r) cache.set(k, (r = build(o)));
  return r;
}
