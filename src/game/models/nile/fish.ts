// The Nile's fish (STYLE v3 realistic creatures): SDF sculpts on the critter kit (enemies/critterKit.ts,
// enemies/sdf.ts). The body and tail sit on one grid, the head and jaw on a finer one, the eyes finer still.
//  - tigerfish (Hydrocynus): a silver torpedo with black pinstripes along its scale rows, a blood-red
//    forked tail with a black trailing edge and the dagger fangs that sit OUTSIDE the closed jaws
//  - ripper (a red-bellied piranha): a deep silver disc flecked with dark spots, a red throat and an
//    underbite of interlocking triangular teeth
//  - Nile perch (Lates): a 2.3 m humpbacked giant with big scales, glowing amber eyes, a spined gill
//    cover, a spiny first dorsal and an old bronze spear in its back
//  - electric catfish (Malapterurus): a fleshy, scaleless, spotted sausage with six ringed barbels, a big
//    adipose fin and electric organ veins that glow
//  - Fahaka puffer (Tetraodon lineatus): netted and striped, a four-plate beak and fourteen spine
//    bundles (sp1..sp14) that lie flat and stand up when it inflates
// Texture (CONTRACT.md rule 4): overlapping scales with a dark pocket under each free edge and a lit
// sheen, a pored lateral line on every fish, rayed fins whose rays are modelled ridges (segmented and lit),
// plane-grouped tones, 2-3 tones per material, no speckle. Alphas are the same size in the rig (the game
// scales them 1.32x) and carry their own scars and dressing.
// Rig (every fish): body (root, the trunk; origin on the body axis at mid length, faces +Z) -> head -> jaw;
// eye_l / eye_r (head); fin_l / fin_r (pectorals, body); tail1 -> tail2 (caudal fin). The catfish adds
// barbel_l / barbel_r (head), the puffer sp1..sp14 (body). meta: height (fin tip to fin tip), radius,
// length (m), kind 'fish', hit, headFrac.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, spots, tubeF, rings, torusF, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, type Box, capF, ellF, smin, frac, clamp, tone, shd, lit, carve, boxAround, sub, dot, cross, nrm, facets, punct } from '../enemies/sdf';

type Prof = (t: number) => number;
/** a smooth curve through (t, v) control points (Catmull-Rom on the values) */
export function curve(pts: [number, number][]): Prof {
  return (t: number) => {
    if (t <= pts[0][0]) return pts[0][1];
    const n = pts.length;
    if (t >= pts[n - 1][0]) return pts[n - 1][1];
    let k = 0;
    while (k < n - 2 && t > pts[k + 1][0]) k++;
    const p0 = pts[Math.max(0, k - 1)][1], p1 = pts[k][1], p2 = pts[k + 1][1], p3 = pts[Math.min(n - 1, k + 2)][1];
    const u = (t - pts[k][0]) / (pts[k + 1][0] - pts[k][0] || 1);
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  };
}

// ============================================================================ the fish kit
/** a fish body lofted along z: half height h, half width w and axis height y over t (0 peduncle .. 1 snout) */
export interface FishBody {
  z0: number;
  z1: number;
  h: Prof;
  w: Prof;
  y: Prof;
  /** section squareness (2 = ellipse) */
  n: number;
  /** belly keel 0..0.5: the section narrows below the axis */
  keel: number;
}
const tOf = (B: FishBody, z: number) => (z - B.z0) / (B.z1 - B.z0);
const tc = (B: FishBody, z: number) => clamp(tOf(B, z), 0, 1);
export function fishF(B: FishBody): F {
  return (x, y, z) => {
    const t = tOf(B, z), c = t < 0 ? 0 : t > 1 ? 1 : t;
    const h = B.h(c), v = (y - B.y(c)) / h;
    const w = B.w(c) * (v < 0 ? 1 - B.keel * Math.min(1, -v) : 1);
    const q = Math.pow(Math.pow(Math.abs(x) / w, B.n) + Math.pow(Math.abs(v), B.n), 1 / B.n);
    let d = (q - 1) * Math.min(w, h);
    if (t < 0) d = Math.max(d, B.z0 - z);
    else if (t > 1) d = Math.max(d, z - B.z1);
    return d;
  };
}
/** the section's own height coordinate: -1 belly .. 1 back */
export const secV = (B: FishBody, y: number, z: number) => (y - B.y(tc(B, z))) / B.h(tc(B, z));
/** x of the body surface at (y, z), marching out from the axis */
export function surfX(f: F, y: number, z: number) {
  let x = 0;
  while (x < 1 && f(x, y, z) < 0) x += 0.0008;
  return x;
}
/** overlapping scales on a surface (z toward the head): 1 the dark pocket under each scale's free rear
 *  edge (an arc bulging toward the tail), 2 a lit sheen just inside it, 0 the scale */
export function imbr(z: number, y: number, vs: number, w = 4, h = 4): number {
  const Y = y / vs, row = Math.floor(Y / h), fy = ((Y - row * h) / h) * 2 - 1;
  const Z = z / vs + (row & 1) * w * 0.5, fz = Z - Math.floor(Z / w) * w;
  const e = fy * fy * w * 0.5;
  if (fz >= e && fz < e + 1) return 1;
  if (fz >= e + 1 && fz < e + 2 && Math.abs(fy) < 0.5) return 2;
  return 0;
}
/** cut a groove into a surface: removes the band |g| < w within `depth` of it */
const groove = (d: number, g: number, w: number, depth: number) => Math.max(d, -Math.max(Math.abs(g) - w, -(d + depth)));
/** a pattern code applied to a ramp colour */
const pk = (R: Ramp, c: number, k: number, sheen = true) => (k === 1 ? shd(R, c) : k === 2 && sheen ? lit(R, c) : k === 3 ? shd(R, shd(R, c)) : c);

export interface FinAt {
  /** metres to the nearest ray */
  ray: number;
  /** 0 at the hub .. 1 at the free edge */
  r: number;
  /** 0..1 across the fan (first tip .. last tip) */
  p: number;
}
export interface RayFin {
  f: F;
  at: (x: number, y: number, z: number) => FinAt;
}
/** a rayed fin fanned from a hub out to an outline through `tips` (in order round the fan, under 180
 *  degrees): a membrane `th` half thick with nRays modelled rays (thicker ridges near the base) and a
 *  free edge scalloped between the rays */
export function rayFin(hub: V, tips: V[], th: number, nRays: number, o: { scal?: number; ridge?: number } = {}): RayFin {
  const a = sub(tips[0], hub), b = sub(tips[tips.length - 1], hub);
  const u = nrm(a), N = nrm(cross(a, b)), v = cross(N, u);
  const A = tips.map((t) => {
    const q = sub(t, hub);
    return Math.atan2(dot(q, v), dot(q, u));
  });
  const L = tips.map((t) => Math.hypot(t[0] - hub[0], t[1] - hub[1], t[2] - hub[2]));
  const A0 = A[0], A1 = A[A.length - 1], step = (A1 - A0) / Math.max(1, nRays - 1);
  const scal = o.scal ?? 0.035, ridge = o.ridge ?? 0.8;
  const geo = (x: number, y: number, z: number) => {
    const q: V = [x - hub[0], y - hub[1], z - hub[2]];
    const qu = dot(q, u), qv = dot(q, v);
    const ang = Math.atan2(qv, qu), r = Math.hypot(qu, qv);
    let i = 0;
    while (i < A.length - 2 && ang > A[i + 1]) i++;
    const s = clamp((ang - A[i]) / (A[i + 1] - A[i] || 1e-6), 0, 1);
    const e = s * s * (3 - 2 * s);
    const rp = (ang - A0) / step;
    const Lr = (L[i] + (L[i + 1] - L[i]) * e) * (1 - scal * Math.sin(Math.PI * clamp(rp - Math.floor(rp), 0, 1)));
    return { h: dot(q, N), ang, r, Lr, ray: Math.abs(rp - Math.round(rp)) * step * r };
  };
  return {
    f: (x, y, z) => {
      const g = geo(x, y, z);
      const t = g.ray < th * 1.1 ? th * (1 + ridge * clamp(1 - g.r / Math.max(1e-6, g.Lr), 0, 1)) : th;
      return Math.max(Math.abs(g.h) - t, g.r - g.Lr, -Math.min(g.ang - A0, A1 - g.ang) * Math.max(g.r, 0.01));
    },
    at: (x, y, z) => {
      const g = geo(x, y, z);
      return { ray: g.ray, r: g.r / Math.max(1e-6, g.Lr), p: (g.ang - A0) / (A1 - A0 || 1) };
    },
  };
}
/** a median fin standing on the back (up 1) or hanging from the belly (up -1): its base runs along the
 *  body's edge from zf to zr, the outline passes `mid` points (z, height off the edge), the hub sits inside */
export function medFin(edge: (z: number) => number, up: number, zf: number, zr: number, mid: [number, number][], th: number, nRays: number, o: { scal?: number; ridge?: number } = {}): RayFin {
  const tips: V[] = [[0, edge(zf) - up * th, zf], ...mid.map(([z, hh]): V => [0, edge(z) + up * hh, z]), [0, edge(zr) - up * th, zr]];
  const zm = (zf + zr) / 2;
  return rayFin([0, edge(zm) - up * Math.abs(zf - zr) * 0.55, zm], tips, th, nRays, o);
}
/** paint a rayed fin: lit rays with dark joints, the membrane between, an edge ramp past `edgeAt` */
function finCol(R: Ramp, n: V, a: FinAt, vs: number, edge?: Ramp, edgeAt = 0.84): number {
  const E = edge && a.r > edgeAt ? edge : R;
  const c = tone(E, n, 0.2);
  if (a.ray < vs * 0.7 && a.r > 0.3) return lit(E, c);
  return a.r < 0.3 ? shd(E, c) : c;
}

/** a sculpted item riding on a part: a fin, teeth, a lip, a spear; `front` paints it even below the skin */
interface Item {
  part: string;
  f: F;
  col: (x: number, y: number, z: number, n: V, vs: number) => number;
  front?: boolean;
}
/** a union of small SDFs culled by z (teeth, spines) */
function group(fs: { f: F; z: number }[], reach: number): F {
  return (x, y, z) => {
    let d = 1;
    for (const g of fs) if (Math.abs(z - g.z) < reach) d = Math.min(d, g.f(x, y, z));
    return d;
  };
}
interface FishDef {
  VS: number;
  HVS: number;
  B: FishBody;
  /** the sculpted body with its head features, no fins */
  full: F;
  zA: number;
  zB: number;
  zH: number;
  zJ: number;
  /** y of the mouth line at (x, z): the jaw is below it, in front of zJ */
  mouth: (x: number, z: number) => number;
  hinge: V;
  items: Item[];
  skin: (x: number, y: number, z: number, n: V, vs: number, part: string) => number;
  box: Box;
  flags?: (c: number) => number;
}
const PARTS = ['body', 'tail1', 'tail2', 'head', 'jaw'];
/** the five body parts: tail2 | tail1 | body | head (with the jaw under the mouth line), cut from one sculpt */
function buildFish(cb: CB, D: FishDef) {
  const yAt = (z: number) => D.B.y(tc(D.B, z));
  cb.p('body', undefined, [0, 0, 0], D.VS);
  cb.p('tail1', 'body', [0, yAt(D.zB), D.zB], D.VS);
  cb.p('tail2', 'tail1', [0, yAt(D.zA), D.zA], D.VS);
  cb.p('head', 'body', [0, yAt(D.zH), D.zH], D.HVS);
  cb.p('jaw', 'head', D.hinge, D.HVS);
  const jawR: F = (x, y, z) => Math.max(D.zJ - z, y - D.mouth(x, z));
  const ov = D.VS * 1.5;
  const slab: Record<string, F> = {
    tail2: (_x, _y, z) => z - (D.zA + ov),
    tail1: (_x, _y, z) => Math.max(D.zA - ov - z, z - (D.zB + ov)),
    body: (_x, _y, z) => Math.max(D.zB - ov - z, z - (D.zH + ov)),
    head: (x, y, z) => Math.max(D.zH - ov - z, -jawR(x, y, z)),
    jaw: jawR,
  };
  for (const part of PARTS) {
    const its = D.items.filter((i) => i.part === part);
    const vs = part === 'head' || part === 'jaw' ? D.HVS : D.VS;
    const sl = slab[part];
    cb.rast(part, D.box, (x, y, z) => {
      let d = Math.max(D.full(x, y, z), sl(x, y, z));
      for (const it of its) d = Math.min(d, it.f(x, y, z));
      return d;
    }, (x, y, z, n, d) => {
      if (d < -vs * 2.5) return 0x404040;
      const df = D.full(x, y, z);
      for (const it of its) if ((it.front || df > -vs * 0.6) && it.f(x, y, z) < vs * 0.3) return it.col(x, y, z, n, vs);
      return D.skin(x, y, z, n, vs, part);
    }, D.flags ? (c) => D.flags!(c) : 0);
  }
}
/** a pectoral fin as its own part (fin_l / fin_r), pivot at its root */
function pectoral(cb: CB, s: number, hub: V, fin: RayFin, R: Ramp, vs: number, edge?: Ramp) {
  // (paired fins are built with ridge 0.3: thin blades, not lumps)
  const nm = s > 0 ? 'fin_l' : 'fin_r';
  cb.p(nm, 'body', hub, vs);
  cb.rast(nm, boxAround(hub, 0.4), fin.f, (x, y, z, n) => finCol(R, n, fin.at(x, y, z), vs, edge, 0.86), VF.SOLID | VF.SOFTAO);
}
/** modelled eyes on the head: centre `sink` radii inside the surface at (y, z); sockets carved, a rim ring
 *  painted by the head (eyeRim) */
function fishEyes(cb: CB, c: V, r: number, EVS: number, I: Iris, fwd: V = [0.93, 0.14, 0.28], pupil = 0.44) {
  for (const s of [1, -1]) {
    const e: V = [s * c[0], c[1], c[2]];
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    cb.p(nm, 'head', e, EVS);
    cb.rast(nm, boxAround(e, r * 1.2), ellF(e, [r * 0.84, r, r]), eyePaint(e, r, [s * fwd[0], fwd[1], fwd[2]], I, { pupil, catchSide: -s }), eyeFlags(I));
    carve(cb.get('head').s, boxAround(e, r * 1.2), ellF(e, [r * 0.9, r * 1.04, r * 1.04]));
  }
}
const eyeAt = (full: F, y: number, z: number, r: number, sink = 0.42): V => [surfX(full, y, z) - r * sink, y, z];
/** 0 off the eye, 1 on the dark rim round it, 2 on the lit orbital ring */
function eyeRim(E: V, r: number, x: number, y: number, z: number) {
  const d = Math.hypot(Math.abs(x) - E[0], y - E[1], z - E[2]);
  return d < r * 1.2 ? 1 : d < r * 1.42 ? 2 : 0;
}
/** a pale healed scar along a line on one flank: 1 on the scar, 2 on its lit lip */
function scar(x: number, y: number, z: number, side: number, a: [number, number], b: [number, number], vs: number) {
  if (x * side < 0) return 0;
  const dz = b[0] - a[0], dy = b[1] - a[1], L2 = dz * dz + dy * dy;
  const t = clamp(((z - a[0]) * dz + (y - a[1]) * dy) / L2, 0, 1);
  const d = Math.hypot(z - a[0] - dz * t, y - a[1] - dy * t);
  return d < vs * 0.7 ? 1 : d < vs * 1.6 && y > a[1] + dy * t ? 2 : 0;
}
/** an ellipsoid along unit axis d (radius ra), wide along w (radius rw), thin across both (radius rt) */
function ellAx(c: V, d: V, w: V, ra: number, rw: number, rt: number): F {
  const t = cross(d, w), m = Math.min(ra, rw, rt);
  return (x, y, z) => {
    const p: V = [x - c[0], y - c[1], z - c[2]];
    return (Math.hypot(dot(p, d) / ra, dot(p, w) / rw, dot(p, t) / rt) - 1) * m;
  };
}
const fishMeta = (cb: CB, len: number, radius: number, headR: number, headZ: number, bodyR: number) => {
  let lo = Infinity, hi = -Infinity;
  for (const p of cb.parts)
    p.model.forEach((_x, y) => {
      lo = Math.min(lo, y * p.vs);
      hi = Math.max(hi, (y + 1) * p.vs);
    });
  return {
    height: +(hi - lo).toFixed(3),
    radius,
    length: len,
    kind: 'fish',
    headFrac: 0.62,
    hit: [
      { node: 'head', offset: [0, 0, headZ], r: headR, part: 'head', weak: 1.5 },
      { node: 'body', offset: [0, 0, 0], r: bodyR, part: 'torso' },
    ],
  };
};

const INK = R5(0x56504a, 0x38322e, 0x26211e, 0x191614, 0x0e0c0a);
const TOOTH = R5(0xfffcf2, 0xf6eedc, 0xe6dac0, 0xc2b494, 0x7e7058);
const SCAR = R5(0xf4ece2, 0xe6dcd0, 0xd2c6b8, 0xb0a494, 0x7a7064);
const toothCol = (x: number, y: number, z: number, n: V) => tone(TOOTH, n, 0.15);

// ============================================================================ tigerfish
export function tigerfishRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const VS = 1 / 96, HVS = 1 / 128, EVS = 1 / 256;
  const cb = new CB(A ? 'nile_tigerfish_alpha' : 'nile_tigerfish', VS);
  const B: FishBody = {
    z0: -0.36,
    z1: 0.52,
    h: curve([[0, 0.045], [0.12, 0.058], [0.3, 0.1], [0.5, 0.128], [0.65, 0.134], [0.78, 0.12], [0.88, 0.09], [0.95, 0.058], [1, 0.022]]),
    w: curve([[0, 0.022], [0.3, 0.044], [0.55, 0.06], [0.75, 0.058], [0.9, 0.044], [1, 0.014]]),
    y: curve([[0, 0.01], [0.5, 0], [0.85, -0.004], [1, -0.02]]),
    n: 2.2,
    keel: 0.22,
  };
  const BACK = A ? R5(0x5e6e7c, 0x46545f, 0x343f49, 0x252d35, 0x151a20) : R5(0x7a8ea0, 0x5a6e80, 0x445666, 0x31404c, 0x1d262e);
  const SILV = R5(0xfafcfc, 0xe8eef0, 0xd0d8dc, 0xa8b2b8, 0x6e787e);
  const BELLY = R5(0xfffef8, 0xf8f4ea, 0xe8e2d4, 0xc6beae, 0x8c8678);
  const STR = R5(0x545c64, 0x3c444c, 0x2c3238, 0x1f2328, 0x111418);
  const RED = A ? R5(0xffa060, 0xff7634, 0xe85418, 0xb43a12, 0x701e08) : R5(0xff9468, 0xf46a40, 0xdc4a22, 0xac321a, 0x6c1c0e);
  const DFIN = R5(0xc8aca2, 0xac8e84, 0x8e6e66, 0x6c504a, 0x42302c);
  const LIP = R5(0x8a7a72, 0x6c5c56, 0x52443f, 0x3a302c, 0x221c1a);
  const IRIS: Iris = A ? { lt: 0xffd27a, base: 0xe08a26, dk: 0x5a2c0a, pupil: 0x060504 } : { lt: 0xf6e08a, base: 0xcc9c34, dk: 0x5a3e12, pupil: 0x060606 };
  const body = fishF(B);
  const mouth = (_x: number, z: number) => -0.034 + (z - 0.36) * 0.12;
  const gz = (v: number) => 0.3 + Math.abs(v) * 0.025;
  const full: F = (x, y, z) => {
    let d = body(x, y, z);
    if (z > 0.28 && z < 0.34 && d > -HVS * 2.5) {
      const v = secV(B, y, z);
      if (v > -0.78 && v < 0.8) d = groove(d, z - gz(v), HVS * 0.55, HVS * 1.3);
    }
    return d;
  };
  const ER = 0.026, E = eyeAt(body, 0.028, 0.4, ER);
  // the fangs: daggers along both jaws, outside the lips, upper ones over the lower jaw and vice versa
  const up: { f: F; z: number }[] = [], lo: { f: F; z: number }[] = [];
  let i = 0;
  for (let z = 0.374; z <= 0.5; z += 0.024, i++) {
    const y = mouth(0, z), xs = surfX(body, y + 0.004, z), L = i % 2 ? 0.03 : 0.043;
    for (const s of [1, -1]) up.push({ f: capF([s * (xs - HVS * 0.4), y + HVS, z], [s * (xs + 0.003), y - L, z + 0.005], 0.0075, 0.0014), z });
  }
  i = 0;
  for (let z = 0.386; z <= 0.51; z += 0.024, i++) {
    const y = mouth(0, z), xs = surfX(body, y - 0.004, z), L = i % 2 ? 0.026 : 0.038;
    for (const s of [1, -1]) lo.push({ f: capF([s * (xs - HVS * 0.4), y - HVS, z], [s * (xs + 0.003), y + L, z + 0.003], 0.007, 0.0014), z });
  }
  const items: Item[] = [
    { part: 'head', f: group(up, 0.03), col: toothCol, front: true },
    { part: 'jaw', f: group(lo, 0.03), col: toothCol, front: true },
  ];
  // forked caudal: blood red, a black trailing band, lit segmented rays
  const caudal = rayFin([0, 0.01, -0.33], [[0, 0.27, -0.66], [0, 0.16, -0.6], [0, 0.03, -0.47], [0, -0.12, -0.6], [0, -0.25, -0.66]], VS * 0.75, 19);
  items.push({ part: 'tail2', f: caudal.f, col: (x, y, z, n, vs) => finCol(RED, n, caudal.at(x, y, z), vs, INK, 0.83) });
  // tall swept dorsal with a black tip (the alpha's is torn)
  const top = (z: number) => B.y(tc(B, z)) + B.h(tc(B, z)), bot = (z: number) => B.y(tc(B, z)) - B.h(tc(B, z));
  const dorsal = medFin(top, 1, 0.15, -0.05, [[0.08, 0.17], [0.03, 0.11], [-0.02, 0.05]], VS * 0.75, 11, { ridge: 0.6 });
  const tear = ellF([0, 0.25, 0.02], [0.03, 0.045, 0.028]);
  const dorsalF: F = A ? (x, y, z) => Math.max(dorsal.f(x, y, z), -tear(x, y, z)) : dorsal.f;
  items.push({ part: 'body', f: dorsalF, col: (x, y, z, n, vs) => { const a = dorsal.at(x, y, z); return finCol(a.p < 0.6 && a.r > 0.74 ? INK : DFIN, n, a, vs); } });
  // adipose: a small black fleshy lobe
  const adip = ellF([0, top(-0.18) + 0.006, -0.18], [0.012, 0.028, 0.034], [0.35, 0, 0]);
  items.push({ part: 'tail1', f: adip, col: (x, y, z, n) => (frac(z / (VS * 3)) < 0.3 ? shd(INK, tone(INK, n, 0.2)) : tone(INK, n, 0.2)) });
  const anal = medFin(bot, -1, -0.04, -0.21, [[-0.1, 0.1], [-0.17, 0.065]], VS * 0.75, 11, { ridge: 0.6 });
  items.push({ part: 'tail1', f: anal.f, col: (x, y, z, n, vs) => finCol(RED, n, anal.at(x, y, z), vs) });
  for (const s of [1, -1]) {
    const pel = rayFin([s * 0.03, -0.1, 0.08], [[s * 0.045, -0.125, 0.0], [s * 0.06, -0.15, -0.0], [s * 0.055, -0.15, 0.04]], VS * 0.75, 7, { ridge: 0.3 });
    items.push({ part: 'body', f: pel.f, col: (x, y, z, n, vs) => finCol(RED, n, pel.at(x, y, z), vs) });
  }
  // the alpha: an old bronze hook through the lower lip, its snapped line trailing back
  const HOOK = R5(0xf6cc84, 0xd8a258, 0xb47e3a, 0x8a5c26, 0x56380e);
  if (A) {
    const hc: V = [0.046, -0.062, 0.462];
    const ring = torusF(hc, [1, 0, 0], 0.014, 0.0042);
    const hook: F = (x, y, z) => Math.min(Math.max(ring(x, y, z), y - hc[1] - 0.002), capF([0.046, hc[1], hc[2] + 0.014], [0.046, -0.028, 0.47], 0.0042, 0.0042)(x, y, z));
    const line = tubeF([[0.046, hc[1] - 0.014, hc[2]], [0.05, -0.1, 0.42], [0.058, -0.12, 0.36], [0.06, -0.14, 0.3]], 0.0042, 0.0042, 16);
    items.push({ part: 'jaw', f: (x, y, z) => Math.min(hook(x, y, z), line.f(x, y, z)), col: (x, y, z, n) => (hook(x, y, z) < HVS * 0.4 ? tone(HOOK, n, 0.2) : frac(line.at(x, y, z)[1] / (HVS * 2)) < 0.5 ? 0xd8ccb0 : 0xb0a488), front: true });
  }
  const skin = (x: number, y: number, z: number, n: V, vs: number) => {
    const t = tc(B, z), yc = B.y(t), h = B.h(t), v = (y - yc) / h;
    const side = Math.abs(n[0]) >= Math.abs(n[1]) * 0.8;
    if (z > 0.285) {
      // the head: bony plates, a striated gill cover, the orbit and dark lips
      const er = eyeRim(E, ER, x, y, z);
      if (er === 1) return tone(INK, n, 0.2);
      if (z > 0.35 && Math.abs(y - mouth(x, z)) < vs * 1.1) return tone(LIP, n, 0.1);
      const R = v > 0.45 ? BACK : v > -0.5 ? SILV : BELLY;
      const c = tone(R, n, 0.1);
      if (er === 2) return lit(R, c);
      const g = z - gz(v);
      if (Math.abs(g) < vs * 1.1 && v > -0.78 && v < 0.8) return tone(STR, n);
      if (g > vs && g < vs * 2.2 && v > -0.7 && v < 0.7) return lit(R, c);
      if (g > 0 && z < 0.37 && v < 0.55 && v > -0.75) return frac(Math.atan2(y - 0.035, z - 0.37) / 0.2) < 0.2 ? shd(R, c) : c;
      if (n[1] > 0.5 && punct(x, z, vs, 4)) return shd(R, c);
      return c;
    }
    const R = v > 0.58 ? BACK : v > -0.55 ? SILV : BELLY;
    const c = tone(R, n, 0.06);
    if (A) {
      const sc = scar(x, y, z, 1, [-0.05, 0.08], [0.12, -0.02], vs) || scar(x, y, z, -1, [0.02, -0.06], [0.16, 0.05], vs);
      if (sc) return sc === 1 ? tone(SCAR, n, 0.1) : lit(R, c);
    }
    if (side && R === SILV && t > 0.05 && t < 0.86) {
      // pinstripes along the scale rows, converging toward the tail; the lateral line between two of them
      for (let k = 0; k < 4; k++) {
        const sv = 0.44 - k * 0.28;
        if ((k === 0 || k === 3) && h < 0.08) continue;
        if (Math.abs(y - (yc + sv * h)) < vs * 0.5) return tone(STR, n, 0.06);
      }
      if (Math.abs(y - (yc + (0.28 + 0.04 * t) * h)) < vs * 0.5) return frac(z / (vs * 4)) < 0.5 ? shd(R, shd(R, c)) : c; // the pored lateral line
    }
    return pk(R, c, side ? imbr(z, y, vs, 5, 4) : imbr(z, x, vs, 5, 3), R === BACK);
  };
  const box: Box = [[-0.3, -0.3, -0.7], [0.3, 0.34, 0.56]];
  buildFish(cb, { VS, HVS, B, full, zA: -0.22, zB: -0.04, zH: 0.26, zJ: 0.33, mouth, hinge: [0, -0.03, 0.345], items, skin, box });
  for (const s of [1, -1]) {
    const px = s * surfX(body, -0.06, 0.27) * 0.92;
    const hub: V = [px, -0.06, 0.27];
    pectoral(cb, s, hub, rayFin(hub, [[px + s * 0.03, -0.075, 0.12], [px + s * 0.05, -0.1, 0.14], [px + s * 0.05, -0.115, 0.19], [px + s * 0.03, -0.1, 0.235]], HVS, 7, { ridge: 0.5 }), RED, HVS);
  }
  for (const s of [1, -1]) {
    const c: V = [s * surfX(body, 0.035, 0.462), 0.035, 0.462];
    carve(cb.get('head').s, boxAround(c, 0.02), ellF(c, [0.007, 0.005, 0.006])); // nostrils
  }
  fishEyes(cb, E, ER, EVS, IRIS);
  cb.sock('mouth', 'jaw', [0, -0.03, 0.5]);
  return cb.build(fishMeta(cb, 1.18, 0.14, 0.13, 0.15, 0.2));
}

// ============================================================================ the ripper (red-bellied piranha)
export function ripperRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const VS = 1 / 160, HVS = 1 / 200, EVS = 1 / 400;
  const cb = new CB(A ? 'nile_piranha_alpha' : 'nile_piranha', VS);
  const B: FishBody = {
    z0: -0.14,
    z1: 0.155,
    h: curve([[0, 0.024], [0.22, 0.062], [0.48, 0.098], [0.66, 0.1], [0.83, 0.082], [0.94, 0.054], [1, 0.028]]),
    w: curve([[0, 0.01], [0.4, 0.023], [0.7, 0.026], [0.92, 0.02], [1, 0.012]]),
    y: curve([[0, 0], [0.7, 0], [1, -0.012]]),
    n: 2.1,
    keel: 0.3,
  };
  const BACK = A ? R5(0x5e6a64, 0x47524d, 0x343e3a, 0x252d2a, 0x151a18) : R5(0x7c8c86, 0x5e6e68, 0x48564f, 0x343f3b, 0x1f2624);
  const SILV = R5(0xf4f8f4, 0xdee6e2, 0xc2cec9, 0x9aa8a3, 0x64706b);
  const RED = A ? R5(0xff7a50, 0xf04c2a, 0xd02e18, 0x9e1e10, 0x620e06) : R5(0xffa070, 0xf47444, 0xdc5228, 0xae3a1a, 0x6e200e);
  const FIN = R5(0x8a908a, 0x6c726c, 0x545954, 0x3e423e, 0x252825);
  const IRIS: Iris = A ? { lt: 0xff7a5a, base: 0xe0281c, dk: 0x5a0c08, pupil: 0x050303 } : { lt: 0xff9a6a, base: 0xc8341e, dk: 0x501008, pupil: 0x050303 };
  const body = fishF(B);
  const mouth = (_x: number, z: number) => -0.022 + (z - 0.11) * 0.35;
  const chin = ellF([0, -0.03, 0.13], [0.021, 0.021, 0.034]);
  const gz = (v: number) => 0.075 + Math.abs(v) * 0.012;
  const full: F = (x, y, z) => {
    let d = body(x, y, z);
    if (y < mouth(x, z) + 0.004 && z > 0.09) d = smin(d, chin(x, y, z), 0.012); // the jutting underbite
    if (z > 0.06 && z < 0.1 && d > -HVS * 2.5) {
      const v = secV(B, y, z);
      if (v > -0.7 && v < 0.75) d = groove(d, z - gz(v), HVS * 0.55, HVS * 1.3);
    }
    return d;
  };
  const ER = 0.012, E = eyeAt(body, 0.024, 0.106, ER);
  // interlocking triangles: big ones up from the jutting jaw, small ones down from the snout
  const up: { f: F; z: number }[] = [], lo: { f: F; z: number }[] = [];
  for (let z = 0.114; z <= 0.152; z += 0.0075) for (const s of [1, -1]) {
    const y = mouth(0, z), xs = surfX(full, y - 0.003, z);
    lo.push({ f: capF([s * (xs - HVS * 0.6), y - HVS * 0.6, z], [s * (xs - HVS * 0.5), y + 0.012, z + 0.002], 0.0042, 0.0008), z });
    const xu = surfX(full, y + 0.003, z + 0.0037);
    if (z < 0.148) up.push({ f: capF([s * (xu - HVS * 0.6), y + HVS * 0.6, z + 0.0037], [s * (xu - HVS * 0.5), y - 0.007, z + 0.0045], 0.0034, 0.0008), z });
  }
  const items: Item[] = [
    { part: 'head', f: group(up, 0.01), col: toothCol, front: true },
    { part: 'jaw', f: group(lo, 0.01), col: toothCol, front: true },
  ];
  // ragged notches on the alpha's fins
  const notches = [ellF([0, 0.06, -0.235], [0.03, 0.012, 0.012]), ellF([0, -0.05, -0.24], [0.03, 0.01, 0.014]), ellF([0, 0.15, -0.01], [0.03, 0.014, 0.012]), ellF([0, -0.12, -0.07], [0.03, 0.012, 0.012])];
  const rag = (f: F): F => (A ? (x, y, z) => Math.max(f(x, y, z), -Math.min(...notches.map((g) => g(x, y, z)))) : f);
  const caudal = rayFin([0, 0, -0.13], [[0, 0.085, -0.245], [0, 0.04, -0.236], [0, 0.0, -0.21], [0, -0.04, -0.236], [0, -0.085, -0.245]], VS * 0.75, 15);
  items.push({ part: 'tail2', f: rag(caudal.f), col: (x, y, z, n, vs) => { const a = caudal.at(x, y, z); return finCol(a.r < 0.34 ? INK : FIN, n, a, vs, INK, 0.82); } });
  const top = (z: number) => B.y(tc(B, z)) + B.h(tc(B, z)), bot = (z: number) => B.y(tc(B, z)) - B.h(tc(B, z));
  const dorsal = medFin(top, 1, 0.05, -0.055, [[0.01, 0.06], [-0.035, 0.045]], VS * 0.75, 10, { ridge: 0.6 });
  items.push({ part: 'body', f: rag(dorsal.f), col: (x, y, z, n, vs) => finCol(FIN, n, dorsal.at(x, y, z), vs, INK, 0.86) });
  items.push({ part: 'tail1', f: ellF([0, top(-0.085) + 0.004, -0.085], [0.0075, 0.012, 0.014], [0.35, 0, 0]), col: (x, y, z, n) => tone(INK, n, 0.2) });
  const anal = medFin(bot, -1, 0.01, -0.1, [[-0.03, 0.04], [-0.085, 0.035]], VS * 0.75, 12, { ridge: 0.6 });
  items.push({ part: 'tail1', f: rag(anal.f), col: (x, y, z, n, vs) => finCol(RED, n, anal.at(x, y, z), vs, INK, 0.86) });
  for (const s of [1, -1]) {
    const pel = rayFin([s * 0.012, -0.085, 0.04], [[s * 0.02, -0.1, 0.008], [s * 0.026, -0.112, 0.006], [s * 0.022, -0.11, 0.026]], VS * 0.75, 6, { ridge: 0.3 });
    items.push({ part: 'body', f: pel.f, col: (x, y, z, n, vs) => finCol(RED, n, pel.at(x, y, z), vs) });
  }
  const skin = (x: number, y: number, z: number, n: V, vs: number) => {
    const t = tc(B, z), yc = B.y(t), h = B.h(t), v = (y - yc) / h;
    const side = Math.abs(n[0]) >= Math.abs(n[1]) * 0.8;
    const red = v < -0.18 + Math.max(0, 0.3 - t) && t > 0.22;
    if (z > 0.07) {
      const er = eyeRim(E, ER, x, y, z);
      if (er === 1) return tone(INK, n, 0.2);
      const R = red ? RED : v > 0.5 ? BACK : SILV;
      const c = tone(R, n, 0.1);
      if (er === 2) return lit(R, c);
      if (z > 0.1 && Math.abs(y - mouth(x, z)) < vs * 0.9) return tone(INK, n, 0.3);
      const g = z - gz(v);
      if (Math.abs(g) < vs * 1.1 && v > -0.7 && v < 0.75) return tone(INK, n);
      if (g > vs && g < vs * 2.2 && v > -0.6 && v < 0.6) return lit(R, c);
      if (n[1] > 0.5 && punct(x, z, vs, 4)) return shd(R, c);
      return c;
    }
    const R = red ? RED : v > 0.55 ? BACK : SILV;
    const c = tone(R, n, 0.06);
    if (A) {
      const sc = scar(x, y, z, 1, [-0.06, 0.05], [0.03, -0.03], vs);
      if (sc) return sc === 1 ? tone(SCAR, n, 0.1) : lit(R, c);
    }
    if (side) {
      if (t > 0.08 && t < 0.86 && Math.abs(y - (yc + (0.32 + 0.12 * Math.sin(t * Math.PI)) * h)) < vs * 0.55) return frac(z / (vs * 3)) < 0.5 ? tone(INK, n, 0.3) : lit(R, c);
      if (R === SILV && v > -0.15 && v < 0.5 && spots(z, y, vs, 10, 1.6, false, A ? 3 : 1) === 1) return tone(BACK, n, -0.1); // dark flecks
    }
    return pk(R, c, side ? imbr(z, y, vs, 4, 3) : imbr(z, x, vs, 4, 3), R === BACK);
  };
  const box: Box = [[-0.1, -0.16, -0.26], [0.1, 0.17, 0.18]];
  buildFish(cb, { VS, HVS, B, full, zA: -0.09, zB: -0.02, zH: 0.07, zJ: 0.095, mouth, hinge: [0, -0.02, 0.1], items, skin, box });
  for (const s of [1, -1]) {
    const px = s * surfX(body, -0.035, 0.065) * 0.92;
    const hub: V = [px, -0.035, 0.065];
    pectoral(cb, s, hub, rayFin(hub, [[px + s * 0.012, -0.044, 0.018], [px + s * 0.02, -0.058, 0.022], [px + s * 0.016, -0.066, 0.042]], VS * 0.75, 8, { ridge: 0.3 }), RED, VS);
  }
  fishEyes(cb, E, ER, EVS, IRIS);
  cb.sock('mouth', 'jaw', [0, -0.02, 0.15]);
  return cb.build(fishMeta(cb, 0.4, 0.08, 0.05, 0.05, 0.08));
}

// ============================================================================ Nile perch giant
export function nilePerchRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const VS = 1 / 56, HVS = 1 / 72, EVS = 1 / 160;
  const cb = new CB(A ? 'nile_perch_alpha' : 'nile_perch', VS);
  const B: FishBody = {
    z0: -0.85,
    z1: 0.95,
    h: curve([[0, 0.1], [0.12, 0.15], [0.3, 0.3], [0.48, 0.4], [0.6, 0.42], [0.7, 0.4], [0.8, 0.33], [0.9, 0.22], [0.96, 0.14], [1, 0.06]]),
    w: curve([[0, 0.05], [0.3, 0.12], [0.55, 0.16], [0.75, 0.15], [0.9, 0.11], [1, 0.04]]),
    y: curve([[0, 0.02], [0.5, 0.06], [0.65, 0.06], [0.8, 0], [0.92, -0.06], [1, -0.07]]),
    n: 2.3,
    keel: 0.18,
  };
  const BACK = A ? R5(0x62727e, 0x4a5864, 0x37434d, 0x283038, 0x161c22) : R5(0x8498a8, 0x667a8c, 0x4e6070, 0x3a4856, 0x232c36);
  const FLANK = A ? R5(0xe2dcc6, 0xc8c0a6, 0xaaa286, 0x868064, 0x545040) : R5(0xf6f2e2, 0xdedac6, 0xc2bca4, 0x9a927a, 0x625c4a);
  const BELLY = R5(0xfffef6, 0xf8f4ea, 0xe8e2d2, 0xc6bea8, 0x8a8472);
  const GOLD = R5(0xfff0b4, 0xf0d488, 0xd6b464, 0xa88a44, 0x6a5428);
  const FIN = R5(0x96a4b0, 0x788692, 0x5e6a76, 0x46505a, 0x2a3138);
  const SPINE = R5(0xfaf4e2, 0xece2c8, 0xd6caa8, 0xb0a282, 0x766a52);
  const CEDAR = R5(0xc8925e, 0xa87444, 0x8a5a30, 0x684222, 0x422812);
  const BRONZE = R5(0xf6cc84, 0xd8a258, 0xb47e3a, 0x8a5c26, 0x56380e);
  const IRIS: Iris = A ? { lt: 0xffcc50, base: 0xf07c14, dk: 0x6a2c06, pupil: 0x060402 } : { lt: 0xffe070, base: 0xf0a024, dk: 0x6a3e08, pupil: 0x060402 };
  const body = fishF(B);
  const mouth = (_x: number, z: number) => -0.12 + (z - 0.62) * 0.33;
  const chin = ellF([0, -0.165, 0.88], [0.075, 0.06, 0.13]);
  const gz = (v: number) => 0.55 + Math.abs(v) * 0.06;
  const pz = (v: number) => 0.66 + Math.abs(v + 0.2) * 0.05;
  const full: F = (x, y, z) => {
    let d = body(x, y, z);
    if (y < mouth(x, z) + 0.01 && z > 0.6) d = smin(d, chin(x, y, z), 0.03); // the jutting lower jaw
    if (z > 0.5 && z < 0.72 && d > -HVS * 2.5) {
      const v = secV(B, y, z);
      if (v > -0.8 && v < 0.74) d = groove(d, z - gz(v), HVS * 0.6, HVS * 1.4); // the gill slit
      if (v > -0.75 && v < 0.15) d = groove(d, z - pz(v), HVS * 0.5, HVS * 1.0); // the preopercle edge
    }
    return d;
  };
  const ER = 0.058, E = eyeAt(body, 0.07, 0.76, ER, 0.4);
  const top = (z: number) => B.y(tc(B, z)) + B.h(tc(B, z)), bot = (z: number) => B.y(tc(B, z)) - B.h(tc(B, z));
  const items: Item[] = [];
  // the opercular spine and a velvet of tiny teeth along the gape
  for (const s of [1, -1]) {
    const xs = surfX(body, 0.1, 0.56);
    items.push({ part: 'head', f: capF([s * (xs - 0.01), 0.1, 0.58], [s * (xs + 0.004), 0.085, 0.51], 0.016, 0.003), col: (x, y, z, n) => tone(SPINE, n, 0.1) });
  }
  const velvet: { f: F; z: number }[] = [];
  for (let z = 0.66; z < 0.97; z += 0.024) {
    const y = mouth(0, z), xs = surfX(full, y - 0.006, z);
    for (const s of [1, -1]) velvet.push({ f: capF([s * (xs - HVS), y - HVS, z], [s * (xs - HVS * 0.8), y + 0.012, z + 0.004], 0.006, 0.002), z });
  }
  items.push({ part: 'jaw', f: group(velvet, 0.03), col: toothCol, front: true });
  // rounded caudal fan
  const caudal = rayFin([0, 0.02, -0.82], [[0, 0.43, -1.22], [0, 0.32, -1.33], [0, 0.02, -1.38], [0, -0.28, -1.33], [0, -0.39, -1.22]], VS * 0.75, 17, { scal: 0.06 });
  items.push({ part: 'tail2', f: caudal.f, col: (x, y, z, n, vs) => finCol(FIN, n, caudal.at(x, y, z), vs, INK, 0.9) });
  // the spiny first dorsal: pale spines standing proud of a deeply scalloped membrane (the alpha's torn)
  const spiny = medFin(top, 1, 0.48, 0.06, [[0.42, 0.22], [0.34, 0.33], [0.24, 0.33], [0.14, 0.22]], VS * 0.75, 9, { scal: 0.16, ridge: 1.1 });
  const rip = ellF([0, 0.74, 0.26], [0.05, 0.1, 0.05]);
  items.push({ part: 'body', f: A ? (x, y, z) => Math.max(spiny.f(x, y, z), -rip(x, y, z)) : spiny.f, col: (x, y, z, n, vs) => { const a = spiny.at(x, y, z); return a.ray < vs * 0.9 ? (a.r > 0.6 && frac(a.r * 8) < 0.12 ? shd(SPINE, tone(SPINE, n, 0.2)) : tone(SPINE, n, 0.2)) : finCol(FIN, n, a, vs, INK, 0.9); } });
  const soft = medFin(top, 1, -0.08, -0.5, [[-0.16, 0.2], [-0.28, 0.24], [-0.4, 0.18], [-0.47, 0.09]], VS * 0.75, 13, { ridge: 0.6 });
  items.push({ part: 'tail1', f: soft.f, col: (x, y, z, n, vs) => finCol(FIN, n, soft.at(x, y, z), vs, INK, 0.9) });
  const anal = medFin(bot, -1, -0.1, -0.5, [[-0.2, 0.16], [-0.32, 0.2], [-0.44, 0.14]], VS * 0.75, 11, { ridge: 0.6 });
  items.push({ part: 'tail1', f: anal.f, col: (x, y, z, n, vs) => finCol(FIN, n, anal.at(x, y, z), vs, INK, 0.9) });
  for (const s of [1, -1]) {
    const pel = rayFin([s * 0.07, -0.33, 0.42], [[s * 0.1, -0.37, 0.26], [s * 0.13, -0.42, 0.24], [s * 0.12, -0.42, 0.34]], VS * 0.75, 7, { ridge: 0.3 });
    items.push({ part: 'body', f: pel.f, col: (x, y, z, n, vs) => finCol(FIN, n, pel.at(x, y, z), vs) });
  }
  // the old spear: a snapped cedar shaft, a bronze leaf blade half sunk in the back, a cord binding, a frayed rope
  const spear = (b: V, tipDir: V, len: number, part: string, arrow: boolean) => {
    const d = nrm(tipDir), w = nrm(cross(d, [1, 0, 0])), tt = cross(d, w);
    const at = (k: number): V => [b[0] + d[0] * k, b[1] + d[1] * k, b[2] + d[2] * k];
    const shaft = capF(b, at(len), arrow ? 0.012 : 0.02, arrow ? 0.011 : 0.018);
    const blade = ellAx(at(-0.03), d, w, 0.08, 0.042, 0.012);
    const bind = capF(at(0.03), at(0.09), arrow ? 0.016 : 0.026, arrow ? 0.015 : 0.024);
    const rope = tubeF([at(0.07), [b[0] + 0.06, b[1] + 0.02, b[2] - 0.08], [b[0] + 0.1, b[1] - 0.06, b[2] - 0.16], [b[0] + 0.12, b[1] - 0.16, b[2] - 0.2]], 0.011, 0.008, 18);
    const vane = [ellAx(at(len - 0.05), d, w, 0.055, 0.026, 0.005), ellAx(at(len - 0.05), d, tt, 0.055, 0.026, 0.005)];
    const fl: F = (x, y, z) => Math.min(vane[0](x, y, z), vane[1](x, y, z));
    const f: F = (x, y, z) => Math.min(shaft(x, y, z), blade(x, y, z), bind(x, y, z), arrow ? fl(x, y, z) : rope.f(x, y, z));
    items.push({
      part, f, col: (x, y, z, n, vs) => {
        if (blade(x, y, z) < vs * 0.3) return tone(BRONZE, n, 0.15);
        const p: V = [x - b[0], y - b[1], z - b[2]];
        if (arrow && fl(x, y, z) < vs * 0.3) return frac(dot(p, d) / (vs * 3)) < 0.5 ? 0xe8e0d0 : 0x8a2a1a; // barred fletching
        if (bind(x, y, z) < vs * 0.3) return frac(dot(p, d) / (vs * 1.5)) < 0.5 ? 0xb8a070 : 0x8a7650; // the cord wraps
        if (shaft(x, y, z) < vs * 0.3) {
          const c = tone(CEDAR, n, 0.1);
          return frac(Math.atan2(dot(p, w), dot(p, tt)) * 1.3) < 0.22 ? shd(CEDAR, c) : c; // grain along the shaft
        }
        return frac(rope.at(x, y, z)[1] / (vs * 2)) < 0.5 ? 0xc8b48a : 0x9a8660; // the twisted rope
      },
    });
  };
  spear([0.05, top(-0.02) - 0.04, -0.02], [0.3, 1, -0.5], 0.46, 'body', false);
  if (A) spear([-0.13, 0.12, 0.1], [-1, 0.35, -0.4], 0.3, 'body', true);
  const skin = (x: number, y: number, z: number, n: V, vs: number) => {
    const t = tc(B, z), yc = B.y(t), h = B.h(t), v = (y - yc) / h;
    const side = Math.abs(n[0]) >= Math.abs(n[1]) * 0.8;
    if (z > 0.5) {
      const er = eyeRim(E, ER, x, y, z);
      if (er === 1) return tone(INK, n, 0.2);
      if (z > 0.62 && Math.abs(y - mouth(x, z)) < vs * 1.2) return tone(INK, n, 0.3);
      const R = v > 0.45 ? BACK : v > -0.55 ? FLANK : BELLY;
      const c = tone(R, n, 0.1);
      if (er === 2) return lit(R, c);
      const g = z - gz(v), p = z - pz(v);
      if (Math.abs(g) < vs * 1.2 && v > -0.8 && v < 0.74) return tone(INK, n);
      if (g > vs && g < vs * 2.4 && v > -0.7 && v < 0.7) return lit(R, c);
      if (Math.abs(p) < vs * 1.1 && v > -0.75 && v < 0.15) return frac(y / (vs * 3)) < 0.34 ? tone(SPINE, n) : shd(R, c); // the serrated preopercle
      if (g > 0 && p < 0 && v < 0.5 && v > -0.75) {
        // the gill cover: a gold sheen with striae fanning from its joint
        const G = v < 0.2 ? GOLD : R, gc = tone(G, n, 0.1);
        return frac(Math.atan2(y - 0.12, z - 0.68) / 0.16) < 0.18 ? shd(G, gc) : gc;
      }
      if (n[1] > 0.4 && z > 0.72 && v > 0.3) return punct(x, z, vs, 3) ? shd(R, c) : c; // the scarred ram plate
      return c;
    }
    const R = v > 0.55 ? BACK : v > -0.55 ? FLANK : BELLY;
    const c = tone(R, n, 0.06);
    const sc = scar(x, y, z, 1, [-0.12, 0.18], [0.12, -0.04], vs) || scar(x, y, z, -1, [0.12, -0.1], [0.34, 0.08], vs) || (A ? scar(x, y, z, 1, [-0.4, 0.0], [-0.22, -0.16], vs) || scar(x, y, z, -1, [-0.3, 0.2], [-0.1, 0.24], vs) : 0);
    if (sc) return sc === 1 ? tone(SCAR, n, 0.1) : lit(R, c);
    if (side && t < 0.82 && Math.abs(y - (yc + (0.32 + Math.sin(t * Math.PI) * 0.18) * h)) < vs * 0.6) return frac(z / (vs * 5)) < 0.4 ? tone(INK, n, 0.3) : lit(R, c);
    return pk(R, c, side ? imbr(z, y, vs, 6, 5) : imbr(z, x, vs, 6, 5), R === BACK);
  };
  const box: Box = [[-0.5, -0.66, -1.42], [0.5, 0.9, 1.06]];
  buildFish(cb, { VS, HVS, B, full, zA: -0.55, zB: -0.15, zH: 0.5, zJ: 0.6, mouth, hinge: [0, -0.1, 0.62], items, skin, box });
  for (const s of [1, -1]) {
    const px = s * surfX(body, -0.12, 0.46) * 0.92;
    const hub: V = [px, -0.12, 0.46];
    pectoral(cb, s, hub, rayFin(hub, [[px + s * 0.04, -0.14, 0.24], [px + s * 0.07, -0.2, 0.25], [px + s * 0.07, -0.25, 0.31], [px + s * 0.04, -0.22, 0.39]], VS * 0.75, 12, { ridge: 0.3 }), FIN, VS, INK);
  }
  for (const s of [1, -1]) {
    const c: V = [s * surfX(body, 0.06, 0.86), 0.06, 0.86];
    carve(cb.get('head').s, boxAround(c, 0.04), ellF(c, [0.014, 0.012, 0.016])); // nostrils
  }
  fishEyes(cb, E, ER, EVS, IRIS, [0.93, 0.14, 0.28], 0.4);
  cb.sock('mouth', 'jaw', [0, -0.1, 0.95]);
  return cb.build(fishMeta(cb, 2.3, 0.42, 0.4, 0.4, 0.5));
}

// ============================================================================ electric catfish
export function electricCatfishRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const VS = 1 / 72, HVS = 1 / 96, BVS = 1 / 128, EVS = 1 / 220;
  const cb = new CB(A ? 'nile_catfish_alpha' : 'nile_catfish', VS);
  const B: FishBody = {
    z0: -0.6,
    z1: 0.55,
    h: curve([[0, 0.07], [0.15, 0.11], [0.4, 0.165], [0.62, 0.175], [0.8, 0.155], [0.92, 0.115], [1, 0.05]]),
    w: curve([[0, 0.05], [0.4, 0.145], [0.62, 0.165], [0.8, 0.16], [0.93, 0.125], [1, 0.05]]),
    y: curve([[0, 0.02], [0.6, 0], [1, -0.03]]),
    n: 2,
    keel: 0.05,
  };
  const BACK = A ? R5(0x786a64, 0x5c4e4a, 0x463a37, 0x322826, 0x1c1615) : R5(0xa08e86, 0x82706a, 0x685852, 0x4c403c, 0x2e2624);
  const FLANK = A ? R5(0xbcaa9e, 0xa08e82, 0x84726a, 0x62544e, 0x3c322e) : R5(0xdcccc0, 0xc0aea2, 0xa29086, 0x7e6e64, 0x4e423c);
  const BELLY = R5(0xfcf6ec, 0xf2eadc, 0xe2d8c6, 0xc0b4a0, 0x867c6c);
  const SPOT = R5(0x5a4c46, 0x443834, 0x322826, 0x241c1a, 0x140f0e);
  const LIPR = R5(0xd8a8a0, 0xbc8a82, 0x9e6e68, 0x7a524e, 0x4a302e);
  const VEIN = A ? [0xd8f8ff, 0x9ae4ff] : [0xb8ecff, 0x6ac4f0];
  const IRIS: Iris = { lt: 0xd8c880, base: 0x9a8a48, dk: 0x3e3418, pupil: 0x060504 };
  const body = fishF(B);
  const mouth = (_x: number, z: number) => -0.035 + (z - 0.48) * 0.1;
  const upLip = ellF([0, -0.026, 0.52], [0.078, 0.028, 0.038]), loLip = ellF([0, -0.058, 0.515], [0.07, 0.026, 0.036]);
  const fat = ellF([0, top0(), -0.34], [0.018, 0.075, 0.15]);
  function top0() {
    return B.y(tc(B, -0.34)) + B.h(tc(B, -0.34)) + 0.02;
  }
  const full: F = (x, y, z) => {
    let d = body(x, y, z);
    if (z > 0.44) d = smin(d, y > mouth(x, z) ? upLip(x, y, z) : loLip(x, y, z), 0.02); // fleshy lips
    if (z > 0.3 && z < 0.42 && d > -HVS * 2.5) {
      const v = secV(B, y, z);
      if (v > -0.6 && v < 0.2) d = groove(d, z - (0.37 + Math.abs(v) * 0.03), HVS * 0.5, HVS * 1.0); // the small gill opening
    }
    return d;
  };
  const ER = 0.017, E = eyeAt(body, 0.1, 0.44, ER, 0.35);
  // the electric organ under the skin: two wavy veins down each flank
  const vein = (y: number, z: number, yc: number, h: number, vs: number) => {
    const w = Math.sin(z * 26) * 0.14;
    if (Math.abs(y - (yc + (0.08 + w) * h)) < vs * 0.6) return 1;
    if (Math.abs(y - (yc + (-0.34 + w * 0.8) * h)) < vs * 0.6) return 1;
    if (A && frac(z * 4.13) < 0.05 && y > yc + (0.08 + w) * h && y < yc + (0.08 + w) * h + vs * 4) return 1; // the alpha's crackling branches
    return 0;
  };
  const items: Item[] = [];
  items.push({ part: 'tail1', f: fat, col: (x, y, z, n, vs) => { const c = tone(BACK, n, 0.15); return frac((z + (y - 0.2) * 0.4) / (vs * 4)) < 0.25 ? shd(BACK, c) : spots(z, y, vs, 8, 1.8, false, 4) === 1 ? tone(SPOT, n) : c; } });
  const caudal = rayFin([0, 0.02, -0.58], [[0, 0.19, -0.7], [0, 0.17, -0.78], [0, 0.02, -0.83], [0, -0.14, -0.78], [0, -0.16, -0.7]], VS * 0.75, 15, { scal: 0.04 });
  items.push({ part: 'tail2', f: caudal.f, col: (x, y, z, n, vs) => { const a = caudal.at(x, y, z); return a.r > 0.88 ? tone(BELLY, n, 0.2) : finCol(a.r > 0.6 && a.r < 0.78 ? SPOT : FLANK, n, a, vs); } });
  const bot = (z: number) => B.y(tc(B, z)) - B.h(tc(B, z));
  const anal = medFin(bot, -1, -0.28, -0.54, [[-0.36, 0.07], [-0.47, 0.07]], VS * 0.75, 10, { ridge: 0.6 });
  items.push({ part: 'tail1', f: anal.f, col: (x, y, z, n, vs) => finCol(FLANK, n, anal.at(x, y, z), vs, BELLY, 0.86) });
  for (const s of [1, -1]) {
    const pel = rayFin([s * 0.06, -0.14, -0.04], [[s * 0.08, -0.17, -0.12], [s * 0.1, -0.19, -0.12], [s * 0.1, -0.19, -0.06]], VS * 0.75, 6, { ridge: 0.3 });
    items.push({ part: 'body', f: pel.f, col: (x, y, z, n, vs) => finCol(FLANK, n, pel.at(x, y, z), vs) });
    // two pairs of chin barbels ride on the jaw
    for (const [bx, bz, l] of [[0.025, 0.535, 1], [0.055, 0.515, 1.25]] as [number, number, number][]) {
      const tb = tubeF([[s * bx, -0.06, bz], [s * (bx + 0.015 * l), -0.12, bz - 0.03 * l], [s * (bx + 0.03 * l), -0.18, bz - 0.08 * l], [s * (bx + 0.04 * l), -0.22, bz - 0.14 * l]], 0.008, 0.0055, 18);
      items.push({ part: 'jaw', f: tb.f, col: (x, y, z, n, vs) => (rings(tb.at(x, y, z)[1], vs, 5) ? tone(BACK, n, 0.1) : tone(BELLY, n, 0.1)), front: true });
    }
  }
  const skin = (x: number, y: number, z: number, n: V, vs: number) => {
    const t = tc(B, z), yc = B.y(t), h = B.h(t), v = (y - yc) / h;
    const side = Math.abs(n[0]) >= Math.abs(n[1]) * 0.8;
    const er = eyeRim(E, ER, x, y, z);
    if (er === 1) return tone(SPOT, n, 0.2);
    if (z > 0.44 && (upLip(x, y, z) < vs * 0.5 || loLip(x, y, z) < vs * 0.5)) {
      const c = tone(LIPR, n, 0.15);
      return frac(Math.atan2(x, 0.1) / 0.14) < 0.2 ? shd(LIPR, c) : c; // lip creases
    }
    const R = v > 0.4 ? BACK : v > -0.35 ? FLANK : BELLY;
    const c = tone(R, n, 0.08);
    if (er === 2) return lit(R, c);
    if (side && t > 0.12 && t < 0.84 && vein(y, z, yc, h, vs)) return VEIN[n[1] > 0.3 ? 0 : 1];
    if (R === BELLY) return frac(z / (vs * 4)) < 0.25 ? shd(BELLY, c) : c; // transverse belly creases
    if (z > 0.3 && Math.abs(z - (0.37 + Math.abs(v) * 0.03)) < vs * 1.1 && v > -0.6 && v < 0.2) return tone(SPOT, n);
    const a = side ? z : x, b2 = side ? y : z;
    if (spots(a, b2, vs, 9, 2.2, false, A ? 6 : 2) === 1) return tone(SPOT, n, 0.05);
    if (side && t < 0.8 && Math.abs(y - (yc + 0.22 * h)) < vs * 0.55) return frac(z / (vs * 4)) < 0.5 ? shd(R, shd(R, c)) : lit(R, c); // the lateral line
    if (punct(a, b2, vs, 4)) return shd(R, c); // skin pores
    return c;
  };
  const box: Box = [[-0.36, -0.3, -0.88], [0.36, 0.28, 0.62]];
  buildFish(cb, {
    VS, HVS, B, full, zA: -0.42, zB: -0.12, zH: 0.36, zJ: 0.46, mouth, hinge: [0, -0.04, 0.46], items, skin, box,
    flags: (c) => (c === VEIN[0] || c === VEIN[1] ? VF.SOLID | VF.EMISSIVE : VF.SOLID),
  });
  for (const s of [1, -1]) {
    const px = s * surfX(body, -0.08, 0.3) * 0.94;
    const hub: V = [px, -0.08, 0.3];
    pectoral(cb, s, hub, rayFin(hub, [[px + s * 0.02, -0.11, 0.2], [px + s * 0.05, -0.13, 0.21], [px + s * 0.06, -0.15, 0.25], [px + s * 0.04, -0.14, 0.28]], VS * 0.75, 8, { ridge: 0.3 }), FLANK, VS);
    // the long maxillary barbels (rigged)
    const nm = s > 0 ? 'barbel_l' : 'barbel_r';
    const c0: V = [s * 0.07, -0.022, 0.525];
    cb.p(nm, 'head', c0, BVS);
    const tb = tubeF([c0, [s * 0.15, -0.05, 0.5], [s * 0.23, -0.1, 0.43], [s * 0.27, -0.16, 0.34], [s * 0.28, -0.2, 0.27]], 0.011, 0.0045, 28);
    cb.rast(nm, [[-0.32, -0.24, 0.22], [0.32, 0.02, 0.56]], tb.f, (x, y, z, n) => {
      const [tt, sl] = tb.at(x, y, z);
      const R = tt < 0.5 ? BACK : FLANK;
      return rings(sl, BVS, 5) ? shd(R, tone(R, n, 0.1)) : tone(R, n, 0.1);
    });
  }
  fishEyes(cb, E, ER, EVS, IRIS, [0.85, 0.42, 0.3], 0.42);
  cb.sock('mouth', 'jaw', [0, -0.04, 0.55]);
  return cb.build(fishMeta(cb, 1.43, 0.18, 0.18, 0.12, 0.22));
}

// ============================================================================ Fahaka puffer
export const PUFFER_SPINES = 14;
export function pufferRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const VS = 1 / 128, HVS = 1 / 160, EVS = 1 / 320;
  const cb = new CB(A ? 'nile_puffer_alpha' : 'nile_puffer', VS);
  const B: FishBody = {
    z0: -0.2,
    z1: 0.27,
    h: curve([[0, 0.04], [0.18, 0.07], [0.42, 0.12], [0.62, 0.13], [0.8, 0.12], [0.93, 0.085], [1, 0.03]]),
    w: curve([[0, 0.03], [0.3, 0.08], [0.6, 0.12], [0.8, 0.115], [0.94, 0.08], [1, 0.03]]),
    y: curve([[0, 0.02], [0.6, 0], [1, -0.01]]),
    n: 2,
    keel: 0.05,
  };
  const BACK = A ? R5(0x8a7c44, 0x6c6032, 0x524824, 0x3a3218, 0x221d0c) : R5(0xaea060, 0x908446, 0x746a36, 0x564e28, 0x342e16);
  const FLANK = A ? R5(0xf0d070, 0xdcb450, 0xc0983a, 0x94742a, 0x5c4618) : R5(0xf4e490, 0xdeca70, 0xc2ac54, 0x988440, 0x5e5026);
  const BELLY = R5(0xfffcf0, 0xf8f2e2, 0xeae2cc, 0xc8bea2, 0x8a8268);
  const STR = R5(0x5e5634, 0x463f26, 0x312c1a, 0x221f12, 0x121008);
  const ORANGE = A ? R5(0xff9a50, 0xf47428, 0xd85414, 0xa43c0e, 0x662206) : R5(0xffbc66, 0xf69a40, 0xde7a26, 0xaa5a1a, 0x6a360e);
  const SPN = R5(0xfffae6, 0xf4ecd0, 0xe0d4ac, 0xb8a87c, 0x7a6c4c);
  const IRIS: Iris = { lt: 0xb4e870, base: 0x58a83a, dk: 0x1e4c16, pupil: 0x040604 };
  const body = fishF(B);
  const mouth = (_x: number, z: number) => -0.02 + (z - 0.22) * 0.2;
  const beakU = ellF([0, -0.011, 0.262], [0.033, 0.014, 0.018]), beakL = ellF([0, -0.03, 0.258], [0.031, 0.013, 0.017]);
  const full: F = (x, y, z) => {
    let d = body(x, y, z);
    if (z > 0.15 && z < 0.2 && d > -HVS * 2.5) {
      const v = secV(B, y, z);
      if (v > -0.3 && v < 0.35) d = groove(d, z - (0.17 + Math.abs(v) * 0.01), HVS * 0.5, HVS * 1.1); // the small gill pore
    }
    return d;
  };
  const ER = 0.023, E = eyeAt(body, 0.058, 0.2, ER, 0.38);
  const items: Item[] = [
    { part: 'head', f: beakU, col: (x, y, z, n, vs) => (Math.abs(x) < vs * 0.7 || y < -0.016 ? shd(TOOTH, tone(TOOTH, n, 0.1)) : tone(TOOTH, n, 0.2)), front: true },
    { part: 'jaw', f: beakL, col: (x, y, z, n, vs) => (Math.abs(x) < vs * 0.7 || y > -0.025 ? shd(TOOTH, tone(TOOTH, n, 0.1)) : tone(TOOTH, n, 0.2)), front: true },
  ];
  const caudal = rayFin([0, 0.02, -0.19], [[0, 0.1, -0.27], [0, 0.07, -0.305], [0, 0.02, -0.315], [0, -0.03, -0.305], [0, -0.06, -0.27]], VS * 0.75, 12, { scal: 0.05 });
  items.push({ part: 'tail2', f: caudal.f, col: (x, y, z, n, vs) => { const a = caudal.at(x, y, z); return finCol(frac(a.r * 3.2) < 0.22 && a.r < 0.8 ? STR : FLANK, n, a, vs, ORANGE, 0.82); } });
  const top = (z: number) => B.y(tc(B, z)) + B.h(tc(B, z)), bot = (z: number) => B.y(tc(B, z)) - B.h(tc(B, z));
  const dorsal = medFin(top, 1, -0.055, -0.15, [[-0.08, 0.05], [-0.12, 0.05], [-0.145, 0.025]], VS * 0.75, 9, { ridge: 0.6 });
  items.push({ part: 'tail1', f: dorsal.f, col: (x, y, z, n, vs) => finCol(BACK, n, dorsal.at(x, y, z), vs, ORANGE, 0.78) });
  const anal = medFin(bot, -1, -0.06, -0.15, [[-0.085, 0.045], [-0.12, 0.045], [-0.145, 0.022]], VS * 0.75, 9, { ridge: 0.6 });
  items.push({ part: 'tail1', f: anal.f, col: (x, y, z, n, vs) => finCol(FLANK, n, anal.at(x, y, z), vs, ORANGE, 0.78) });
  const skin = (x: number, y: number, z: number, n: V, vs: number) => {
    const t = tc(B, z), yc = B.y(t), h = B.h(t), v = (y - yc) / h;
    const side = Math.abs(n[0]) >= Math.abs(n[1]) * 0.8;
    const er = eyeRim(E, ER, x, y, z);
    if (er === 1) return tone(ORANGE, n, -0.2);
    if (z > 0.22 && Math.abs(y - mouth(x, z)) < vs * 0.9) return tone(STR, n, 0.3);
    const R = v > 0.3 ? BACK : v > -0.4 ? FLANK : BELLY;
    const c = tone(R, n, 0.08);
    if (er === 2) return lit(R, c);
    if (z > 0.16 && z < 0.19 && Math.abs(z - (0.17 + Math.abs(v) * 0.01)) < vs * 1.1 && v > -0.3 && v < 0.35) return tone(STR, n);
    if (R === BACK) {
      // a dark net over the back
      const [dd] = facets(x * 1.6, y, z, 0.034);
      return dd < vs * 0.45 ? tone(STR, n, 0.1) : c;
    }
    if (R === BELLY) return punct(x, z, vs, 3) ? shd(BELLY, c) : c; // the prickly belly skin
    if (side && t < 0.86 && Math.abs(y - (yc + 0.2 * h)) < vs * 0.55) return frac(z / (vs * 3)) < 0.5 ? tone(STR, n, 0.3) : lit(R, c); // lateral line
    // dark stripes running along the flanks, converging on the tail
    const sv = (v + 0.4) / 0.18;
    if (frac(sv) < 0.3 && h * 0.18 > vs * 2.4) return tone(STR, n, 0.1);
    return c;
  };
  const box: Box = [[-0.2, -0.16, -0.34], [0.2, 0.2, 0.3]];
  buildFish(cb, { VS, HVS, B, full, zA: -0.15, zB: -0.07, zH: 0.17, zJ: 0.22, mouth, hinge: [0, -0.02, 0.22], items, skin, box });
  for (const s of [1, -1]) {
    const px = s * surfX(body, 0, 0.12) * 0.96;
    const hub: V = [px, 0, 0.12];
    pectoral(cb, s, hub, rayFin(hub, [[px + s * 0.012, 0.042, 0.08], [px + s * 0.03, 0.022, 0.068], [px + s * 0.033, -0.01, 0.068], [px + s * 0.015, -0.036, 0.08]], VS * 0.75, 10, { ridge: 0.3 }), FLANK, VS, ORANGE);
  }
  // spine bundles: each a part lying flat back along the skin; the fauna stands them up (rotate x/y) as it inflates
  const spineAng: number[] = [];
  const per = A ? 4 : 3;
  for (let k = 0; k < PUFFER_SPINES; k++) {
    const ring = k % 7, row = Math.floor(k / 7);
    const ang = (ring / 7) * Math.PI * 2 + row * 0.45;
    spineAng.push(ang);
    const z = row === 0 ? 0.07 : -0.05, t = tc(B, z);
    const p0: V = [Math.cos(ang) * B.w(t) * 0.95, B.y(t) + Math.sin(ang) * B.h(t) * 0.95, z];
    const nm = 'sp' + (k + 1);
    cb.p(nm, 'body', p0, VS);
    const sp: { f: F; z: number }[] = [];
    for (let s = 0; s < per; s++) {
      const off = (s - (per - 1) / 2) * 0.35;
      const dx = Math.cos(ang + off) * 0.35, dy = Math.sin(ang + off) * 0.35;
      const b: V = [p0[0] + dx * VS * 2, p0[1] + dy * VS * 2, p0[2] + (s - (per - 1) / 2) * VS * 1.5];
      const L = A ? 0.06 : 0.05, l = Math.hypot(dx, dy, 1);
      sp.push({ f: capF(b, [b[0] + (dx / l) * L, b[1] + (dy / l) * L, b[2] - L / l], 0.0058, 0.0012), z: b[2] });
    }
    const g = group(sp, 0.1);
    cb.rast(nm, boxAround(p0, 0.09), g, (x, y, z, n) => {
      const d0 = Math.hypot(x - p0[0], y - p0[1], z - p0[2]);
      return d0 < 0.012 ? tone(STR, n, 0.1) : tone(SPN, n, 0.2);
    });
  }
  fishEyes(cb, E, ER, EVS, IRIS, [0.82, 0.48, 0.3], 0.4);
  cb.sock('mouth', 'jaw', [0, -0.02, 0.27]);
  return cb.build({ ...fishMeta(cb, 0.62, 0.13, 0.1, 0.06, 0.14), spines: PUFFER_SPINES, spineAng });
}
