// AVATAR OF KHONSU (first boss) + THE HAND OF KHONSU.
//
// Khonsu, the moon god who crosses the night sky. His avatar is a towering, hunched mummy with the
// head of a falcon of the moon (~3 m to the crown of the head, 3.75 m to the scythe, 1/56 m voxels).
// The body, its linen and the falcon head are sculpted in khonsuHD.ts (helical overlapping strips,
// crossing straps, usekh collar, crescent pectoral, inlaid belt, pleated apron; a slate hood over a
// pale face, a hooked beak with a gold cere, glowing moon eyes in gold eye-rings, a feather ruff).
// This file adds the hand-forged pieces: the lunar crown (a chipped silver crescent cradling a
// cratered gold moon on a flared modius) with bead charms at the temples, the loose wrap ribbons
// (`ribbon1`...), and the huge CRESCENT-MOON SCYTHE (`weapon`, fore_r; meta.weaponTip, socket
// `blade_tip`) with charms on chains. Everything that moves is its own part: jaw (the lower
// mandible), brows, eyes, crown charms, scythe charms, the grip ribbon and every ribbon. Longer wrap
// streamers from `cape_anchor` are engine cloth (meta.cloth.cape).
// `khonsu_avatar_enraged` (phase 3): red-silver eyes, a flared ruff and crest, torn strips over the
// starry void, glowing rents, the chest torn open on a burning moon core, the crown disc cracked
// and bleeding light, a broken horn, a chipped blade, lost beads.
//
// The Hand (khonsuHD.ts, 1/24 m, ~12 m): rig `palm` root (wrist at origin, fingers +Y, palm faces
// +Z, thumb on +X), fingers f1 (index) ... f4 (little) x 3 phalanges, thumb t_1..t_3, each pivot at
// its knuckle; +rotation.x curls a finger into the palm; loose wraps `ribbon1..6` swing.
import { TRig, Ramp, RigSpec, VoxelModel, V3, ell, seg, chain, bossExpressions, rbox, VF } from './tk';
import { khonsuBodyHD, khonsuHandHD, KHONSU_AT } from './khonsuHD';

// ----------------------------------------------------------------------------- palette (natural, aged; clear colour regions)
const LINEN: Ramp = { base: 0xcdbf9f, shade: 0xa99b7c, hi: 0xe2d7ba, dark: 0x766a50 };
const LINEN_E: Ramp = { base: 0xb9a886, shade: 0x968566, hi: 0xd0c3a2, dark: 0x5c5039 };
const MOON: Ramp = { base: 0xc9d2e2, shade: 0x96a1b8, hi: 0xf0f4fb, dark: 0x5f6a82 };
const GOLD: Ramp = { base: 0xd2a63c, shade: 0xa47b25, hi: 0xf0d273, dark: 0x6a4a12 };
const LAPIS: Ramp = { base: 0x2f4f9c, shade: 0x22397a, hi: 0x4e72c4, dark: 0x16244e };
const CARNELIAN = 0xa4402a;
const TURQ = 0x3aa596;
const RESIN = 0x6e5032;
const DUST = 0xc4a678;
const HAIR = [0x2c2219, 0x19120d, 0x3b2e22];
const VOID = [0x0a1230, 0x111c46, 0x182760];
const STAR = [0xf2f5ff, 0xb4c3f4, 0xffe7b0];
const SOCKET = [0x0b0806, 0x17100b];
const PUPIL = [0xeef4ff, 0xb7c6ea];
const TOOTH = [0xc9b78c, 0x9a8862];
const MARK = 0x010203; // linen still to be wrapped
const TORN = 0x020304; // torn linen lip / crease
const STRAP = 0x030201; // raised strap / pleat

// ----------------------------------------------------------------------------- utilities
function h3(x: number, y: number, z: number, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** smooth value noise on a `cell`-sized lattice, 0..1 */
function vnoise(x: number, y: number, z: number, cell: number, s = 0) {
  const fx = x / cell, fy = y / cell, fz = z / cell;
  const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
  const tx = fx - ix, ty = fy - iy, tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), sz = tz * tz * (3 - 2 * tz);
  const c = (a: number, b: number, d: number) => h3(ix + a, iy + b, iz + d, s);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(c(0, 0, 0), c(1, 0, 0), sx), l(c(0, 1, 0), c(1, 1, 0), sx), sy), l(l(c(0, 0, 1), c(1, 0, 1), sx), l(c(0, 1, 1), c(1, 1, 1), sx), sy), sz);
}
function mixc(a: number, b: number, t: number) {
  t = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}
const col = (m: VoxelModel, x: number, y: number, z: number) => {
  const v = m.get(x, y, z);
  return v === undefined ? -1 : v & 0xffffff;
};
function isSurf(m: VoxelModel, x: number, y: number, z: number) {
  return !m.has(x + 1, y, z) || !m.has(x - 1, y, z) || !m.has(x, y + 1, z) || !m.has(x, y - 1, z) || !m.has(x, y, z + 1) || !m.has(x, y, z - 1);
}
/** front-most filled z at column (x, y) */
function zfAt(m: VoxelModel, x: number, y: number, from = 400, to = -400) {
  for (let z = from; z > to; z--) if (m.has(x, y, z)) return z;
  return -9999;
}
/** back-most filled z at column (x, y) */
function zbAt(m: VoxelModel, x: number, y: number, from = -400, to = 400) {
  for (let z = from; z < to; z++) if (m.has(x, y, z)) return z;
  return 9999;
}
/** remove voxels fully enclosed by their 26 neighbours (dense-grid version, fast on big parts) */
function fastHollow(m: VoxelModel) {
  if (m.count < 64) return m;
  const b = m.bounds();
  const sx = b.maxX - b.minX + 3, sy = b.maxY - b.minY + 3, sz = b.maxZ - b.minZ + 3;
  const ox = b.minX - 1, oy = b.minY - 1, oz = b.minZ - 1;
  const g = new Uint8Array(sx * sy * sz);
  const P: number[] = [];
  m.forEach((x, y, z) => {
    g[x - ox + sx * (y - oy + sy * (z - oz))] = 1;
    P.push(x, y, z);
  });
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] - ox, y = P[i + 1] - oy, z = P[i + 2] - oz;
    let full = true;
    for (let dz = -1; dz <= 1 && full; dz++)
      for (let dy = -1; dy <= 1 && full; dy++)
        for (let dx = -1; dx <= 1; dx++)
          if (!g[x + dx + sx * (y + dy + sy * (z + dz))]) {
            full = false;
            break;
          }
    if (full) m.del(P[i], P[i + 1], P[i + 2]);
  }
  return m;
}
const DIRS: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function centroidOf(m: VoxelModel, pred?: (c: number) => boolean): V3 {
  let sx = 0, sy = 0, sz = 0, n = 0;
  m.forEach((x, y, z, c) => {
    if (pred && !pred(c)) return;
    sx += x;
    sy += y;
    sz += z;
    n++;
  });
  return n ? [sx / n, sy / n, sz / n] : [0, 0, 0];
}
/** the empty neighbour direction that best faces away from `c` (a cheap surface normal) */
function outward(m: VoxelModel, x: number, y: number, z: number, c: V3): V3 | null {
  const vx = x - c[0], vy = (y - c[1]) * 0.5, vz = z - c[2];
  let best: V3 | null = null, bd = -1e9;
  for (const d of DIRS) {
    if (m.has(x + d[0], y + d[1], z + d[2])) continue;
    const dot = d[0] * vx + d[1] * vy + d[2] * vz;
    if (dot > bd) {
      bd = dot;
      best = d;
    }
  }
  return best;
}

/** sculpting in "base" units scaled onto a finer grid: base coordinate b ↦ voxel index b·S */
class Sc {
  constructor(readonly S: number) {}
  /** scaled voxel-index range covering the base range [a, b] */
  rng(a: number, b: number): [number, number] {
    return [Math.floor(a * this.S), Math.ceil(b * this.S)];
  }
  /** pivot (mesh coordinate) of a base pivot */
  P(p: V3): V3 {
    const S = this.S;
    return [(p[0] - 0.5) * S + 0.5, (p[1] - 0.5) * S + 0.5, (p[2] - 0.5) * S + 0.5];
  }
  v(p: V3): V3 {
    return [p[0] * this.S, p[1] * this.S, p[2] * this.S];
  }
  ell(m: VoxelModel, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: number, f?: number) {
    const S = this.S;
    return ell(m, cx * S, cy * S, cz * S, rx * S, ry * S, rz * S, c, f);
  }
  /** organic lump: an ellipsoid whose surface is pushed in and out by noise (beads, nuggets, knots) */
  blob(m: VoxelModel, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: number | ((x: number, y: number, z: number) => number), s = 0, amp = 0.22, cell = 0.9, f?: number) {
    const S = this.S;
    const R = 1 + amp;
    const [x0, x1] = this.rng(cx - rx * R, cx + rx * R), [y0, y1] = this.rng(cy - ry * R, cy + ry * R), [z0, z1] = this.rng(cz - rz * R, cz + rz * R);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const d = Math.hypot((x / S - cx) / rx, (y / S - cy) / ry, (z / S - cz) / rz);
          if (d > 1 + amp * (vnoise(x, y, z, cell * S, s) - 0.5) * 2) continue;
          m.set(x, y, z, typeof c === 'number' ? c : c(x, y, z), f);
        }
    return m;
  }
  seg(m: VoxelModel, a: V3, b: V3, r: number, c: number, f?: number, r1?: number) {
    return seg(m, this.v(a), this.v(b), r * this.S, c, f, r1 === undefined ? undefined : r1 * this.S);
  }
  chain(m: VoxelModel, pts: V3[], radii: number[], c: number, f?: number) {
    return chain(m, pts.map((p) => this.v(p)), radii.map((r) => r * this.S), c, f);
  }
  /** rounded box over the base range [x0..x1] etc. (inclusive base cells) */
  box(m: VoxelModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: number, r = 1, axes = 'xyz', f?: number) {
    const S = this.S;
    return rbox(m, Math.round(x0 * S), Math.round(y0 * S), Math.round(z0 * S), Math.round((x1 + 1) * S) - 1, Math.round((y1 + 1) * S) - 1, Math.round((z1 + 1) * S) - 1, c, r * S, axes, f);
  }
}

// ----------------------------------------------------------------------------- organic surface passes
/** break up primitive-perfect surfaces: noise-driven sags and swellings on the wrapped flesh */
function lumpify(Z: Sc, m: VoxelModel, s: number, amt = 1) {
  const S = Z.S;
  const c = centroidOf(m, (k) => k === MARK);
  const add: [number, number, number][] = [], del: [number, number, number][] = [];
  m.forEach((x, y, z, k) => {
    if (k !== MARK || !isSurf(m, x, y, z)) return;
    const n = vnoise(x, y, z, 3.4 * S, s);
    if (n > 1 - 0.27 * amt) {
      const d = outward(m, x, y, z, c);
      if (d) add.push([x + d[0], y + d[1], z + d[2]]);
    } else if (n < 0.17 * amt) {
      const d = outward(m, x, y, z, c);
      if (d && m.has(x - d[0], y - d[1], z - d[2]) && m.has(x - 2 * d[0], y - 2 * d[1], z - 2 * d[2])) del.push([x, y, z]);
    }
  });
  for (const [x, y, z] of del) m.del(x, y, z);
  for (const [x, y, z] of add) m.set(x, y, z, MARK);
}

/** layered wraps: every third band stands one voxel proud of the body, so the bands overlap like real linen */
function raiseBands(Z: Sc, m: VoxelModel, o: { s?: number; period?: number; tx?: number; tz?: number; txFn?: (yb: number) => number }) {
  const S = Z.S;
  const s = o.s ?? 0, Pv = Math.max(4, Math.round((o.period ?? 3) * S)), tx = o.tx ?? 0.42, tz = o.tz ?? 0.28;
  const c = centroidOf(m, (k) => k === MARK);
  const add: [number, number, number][] = [];
  m.forEach((x, y, z, k) => {
    if (k !== MARK || !isSurf(m, x, y, z)) return;
    const uv = y + (o.txFn ? o.txFn(y / S) : tx) * x + tz * z + s * 7;
    const band = Math.floor(uv / Pv), fv = uv - band * Pv;
    if (((band % 3) + 3) % 3 !== 0 || fv < 1 || fv >= Pv - 0.5) return;
    const d = outward(m, x, y, z, c);
    if (d && d[1] === 0) add.push([x + d[0], y, z + d[2]]);
  });
  for (const [x, y, z] of add) m.set(x, y, z, MARK);
}

/** a torn gap in the wraps (base coords): carve the shell, the exposed inside is starry night */
function voidTear(Z: Sc, m: VoxelModel, c: V3, r: V3, s = 0) {
  const S = Z.S;
  const d2 = (x: number, y: number, z: number) => ((x / S - c[0]) / r[0]) ** 2 + ((y / S - c[1]) / r[1]) ** 2 + ((z / S - c[2]) / r[2]) ** 2;
  const inside = (x: number, y: number, z: number, k: number) => d2(x, y, z) <= k * (0.75 + 0.5 * vnoise(x, y, z, 1.6 * S, s));
  for (let pass = 0; pass < 2; pass++) {
    const del: V3[] = [];
    m.forEach((x, y, z) => {
      if (inside(x, y, z, 1) && isSurf(m, x, y, z)) del.push([x, y, z]);
    });
    for (const [x, y, z] of del) m.del(x, y, z);
  }
  const todo: [number, number, number, number][] = [];
  m.forEach((x, y, z, cc) => {
    if (!isSurf(m, x, y, z)) return;
    if (inside(x, y, z, 1.08)) {
      const h = h3(x, y, z, s);
      const v = h < 0.03 ? STAR[0] : h < 0.045 ? STAR[1] : h < 0.05 ? STAR[2] : vnoise(x, y, z, 2 * S, s + 9) > 0.55 ? VOID[2] : VOID[1];
      todo.push([x, y, z, v]);
    } else if (inside(x, y, z, 1.7) && cc === MARK) todo.push([x, y, z, TORN]);
  });
  for (const [x, y, z, v] of todo) m.set(x, y, z, v, v === STAR[0] ? VF.EMISSIVE : VF.SOLID);
}

/**
 * Linen colours in clear regions: the raised layer is light, the middle band
 * plain, the third band a touch darker, one shaded seam row per band; resin
 * stains and desert dust in two flat steps. Only touches MARK / TORN / STRAP.
 */
function wrapPaint(Z: Sc, m: VoxelModel, R: Ramp, o: { s?: number; period?: number; tx?: number; tz?: number; stain?: number; dustY?: number; txFn?: (yb: number) => number } = {}) {
  const S = Z.S;
  const s = o.s ?? 0, Pv = Math.max(4, Math.round((o.period ?? 3) * S)), tx = o.tx ?? 0.42, tz = o.tz ?? 0.28, stain = o.stain ?? 0.22, dustY = o.dustY ?? 12;
  const todo: [number, number, number, number][] = [];
  m.forEach((x, y, z, c) => {
    if (c !== MARK && c !== TORN && c !== STRAP) return;
    const yb = y / S;
    let v: number;
    if (c === TORN) v = vnoise(x, y, z, 1.2 * S, s) < 0.5 ? R.dark : R.shade;
    else if (c === STRAP) v = R.hi;
    else {
      const uv = y + (o.txFn ? o.txFn(yb) : tx) * x + tz * z + s * 7;
      const band = Math.floor(uv / Pv), fv = uv - band * Pv;
      const b3 = ((band % 3) + 3) % 3;
      v = b3 === 0 ? mixc(R.base, R.hi, 0.55) : b3 === 1 ? R.base : mixc(R.base, R.shade, 0.35);
      if (fv < 1) v = R.shade;
    }
    const n = vnoise(x, y, z, 7 * S, s + 23);
    if (n > 1 - stain * 0.45) v = mixc(v, RESIN, 0.6);
    else if (n > 1 - stain) v = mixc(v, RESIN, 0.32);
    if (yb < dustY * 0.45) v = mixc(v, DUST, 0.45);
    else if (yb < dustY) v = mixc(v, DUST, 0.22);
    todo.push([x, y, z, v]);
  });
  for (const [x, y, z, v] of todo) m.set(x, y, z, v);
}

/** metal in clear regions: lit top edges, shaded undersides */
function metalFinish(m: VoxelModel, ramps: Ramp[]) {
  const map = new Map<number, Ramp>();
  for (const r of ramps) map.set(r.base, r);
  const todo: [number, number, number, number, number][] = [];
  m.forEach((x, y, z, c, f) => {
    const r = map.get(c);
    if (!r) return;
    if (!m.has(x, y + 1, z)) todo.push([x, y, z, mixc(c, r.hi, 0.5), f]);
    else if (!m.has(x, y - 1, z)) todo.push([x, y, z, mixc(c, r.shade, 0.5), f]);
  });
  for (const [x, y, z, v, f] of todo) m.set(x, y, z, v, f);
}

/** sculpt a loose frayed linen ribbon hanging from base point p: a curling strip that splits into threads */
function ribbonInto(Z: Sc, m: VoxelModel, p: V3, len: number, R: Ramp, s = 0, w = 1.4, sway = 0.9, lean = 0.22) {
  const S = Z.S;
  const N = Math.round(len * S), W = Math.max(2, Math.round(w * S));
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const ox = Math.sin(t * 5 + s) * sway * S, oz = t * len * lean * S + Math.sin(t * 3.1 + s * 2) * 0.6 * S;
    const twist = Math.sin(t * 4 + s) * 0.6; // the strip turns as it falls
    const split = t > 0.72;
    for (let j = 0; j < W; j++) {
      if (split && (j % 2 === 1 || h3(i, j, 7, s) < (t - 0.72) * 2.2)) continue;
      const jj = j - W / 2;
      const x = Math.round(p[0] * S + ox + jj * Math.cos(twist)), y = Math.round(p[1] * S - i), z = Math.round(p[2] * S + oz + jj * Math.sin(twist));
      const edge = j === 0 || j === W - 1;
      m.set(x, y, z, split ? R.shade : edge ? R.shade : Math.floor(i / (2.2 * S)) % 2 ? R.base : mixc(R.base, R.hi, 0.4));
    }
  }
}
/** a ribbon as its own rig part (pivot at the knot) so the engine can sway it */
function addRibbon(rig: TRig, Z: Sc, parent: string, name: string, p: V3, len: number, R: Ramp, s = 0, w = 1.4, sway = 0.9, lean = 0.22) {
  const m = rig.part(name, parent, Z.P(p));
  Z.blob(m, p[0], p[1] + 0.2, p[2], w * 0.55, 0.7, 0.6, R.shade, s + 3, 0.25); // the knot it hangs from
  ribbonInto(Z, m, p, len, R, s, w, sway, lean);
  return m;
}

/** paint surface voxels in base y range [y0, y1] (wavy band edges optional) */
function bandY(Z: Sc, m: VoxelModel, y0: number, y1: number, c: (xb: number, yb: number, zb: number) => number, f?: number, pred?: (x: number, y: number, z: number) => boolean, wave = 0) {
  const S = Z.S;
  const todo: V3[] = [];
  m.forEach((x, y, z) => {
    const yb = y / S - (wave ? Math.sin(Math.atan2(x, z) * 2 + y0) * wave : 0);
    if (yb >= y0 && yb < y1 + 1 / S && isSurf(m, x, y, z) && (!pred || pred(x, y, z))) todo.push([x, y, z]);
  });
  for (const [x, y, z] of todo) m.set(x, y, z, c(x / S, y / S, z / S), f);
}

/** a small organic crescent pendant in the XY plane (chipped, uneven horns) */
function crescentCharm(Z: Sc, m: VoxelModel, cx: number, cy: number, cz: number, r: number, c: number, s: number) {
  const S = Z.S;
  const [x0, x1] = Z.rng(cx - r * 1.2, cx + r * 1.2), [y0, y1] = Z.rng(cy - r * 1.2, cy + r * 1.2), [z0, z1] = Z.rng(cz - 0.3, cz + 0.3);
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) {
      const xb = x / S - cx, yb = y / S - cy;
      const a = Math.hypot(xb, yb), b = Math.hypot(xb - r * 0.18, yb - r * 0.42);
      if (a > r * (0.92 + 0.16 * vnoise(x, y, 0, 0.5 * S, s)) || b < r * 0.82) continue;
      for (let z = z0; z <= z1; z++) m.set(x, y, z, b < r * 0.95 ? MOON.hi : c, VF.METAL);
    }
}

// ============================================================================= AVATAR
export function khonsuAvatarRig(o: { enraged?: boolean } = {}): RigSpec {
  const E = !!o.enraged;
  const VS = 1 / 56;
  const Z = new Sc(2);
  const S = Z.S;
  const L = E ? LINEN_E : LINEN;
  const rig = new TRig(E ? 'khonsu_avatar_enraged' : 'khonsu_avatar', VS);
  const metal: number = VF.METAL;

  // ------------------------------------------------------------------ the sculpted body: wraps, regalia, the falcon head (khonsuHD.ts)
  const B = khonsuBodyHD(rig, E);
  const H = B.head;
  const eyeC = B.eyeC;
  // 7) the lunar crown — hand-beaten, chipped and layered, never a perfect primitive
  {
    const [x0, x1] = Z.rng(-13, 13), [y0, y1] = Z.rng(79.6, 101), [zz0, zz1] = Z.rng(-1, 10);
    const chips = [1.1, 2.6, 4.4, 5.6]; // angles where the moon's rim is chipped
    const craters: [number, number, number][] = [[-2.6, 94.4, 1.4], [2.4, 90.6, 1.1], [3.1, 95.6, 0.7], [-1.2, 89.6, 0.8], [0.6, 93.0, 0.5]];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = zz0; z <= zz1; z++) {
          const xb = x / S, yb = y / S, zb = z / S;
          // ---- modius: flared, uneven rim, layered bands
          if (yb < 84.4) {
            const ang = Math.atan2(xb, zb - 4.5);
            const rOut = 4.65 + (yb - 79.6) * 0.09 + 0.18 * Math.sin(5 * ang + 0.6);
            const top = 83.5 + 0.35 * Math.sin(3 * ang + 1.3) + 0.25 * (vnoise(x, 0, z, 1.2 * S, 7) - 0.5);
            if (yb > top) continue;
            const d = Math.hypot(xb, (zb - 4.5) * 1.05);
            let c = -1;
            if (yb < 80.6) {
              if (d <= rOut + 0.35) c = GOLD.base; // raised foot band
            } else if (yb < 81.5) {
              if (d <= rOut - 0.1) c = GOLD.shade;
            } else if (yb < 82.8) {
              if (d <= rOut) {
                const blk = Math.floor((ang + Math.PI) * 2.6 + 0.6 * Math.sin(ang * 3));
                const edge = Math.abs((ang + Math.PI) * 2.6 + 0.6 * Math.sin(ang * 3) - blk - 0.5) > 0.42;
                c = edge ? GOLD.dark : blk % 2 ? LAPIS.base : CARNELIAN;
              }
            } else if (d <= rOut + 0.25) c = Math.floor((ang + Math.PI) * 5) % 2 ? GOLD.hi : GOLD.base; // beaded rim
            if (c < 0 || (d < rOut - 1.2 && yb > 80.4)) continue;
            H.set(x, y, z, c, c === LAPIS.base || c === CARNELIAN ? VF.SOLID : metal);
            continue;
          }
          // ---- the full moon (behind): wobbly rim, raised lip, maria, craters, chips, slight tilt
          const tilt = -(yb - 92.6) * 0.1;
          const zr = zb - tilt;
          const dx = xb - 0.2, dy = yb - 92.6;
          const ang = Math.atan2(dy, dx);
          const dd = Math.hypot(dx, dy);
          let rD = 7.25 + 0.22 * Math.sin(3 * ang + 0.4) + 0.35 * (vnoise(Math.round(Math.cos(ang) * 40), Math.round(Math.sin(ang) * 40), 0, 9, 3) - 0.5);
          for (const ca of chips) {
            const da = Math.abs(((ang - ca + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            if (da < 0.16) rD -= (0.16 - da) * 6;
          }
          if (dd <= rD + 0.35 && zr >= 2.6 && zr <= 5.1) {
            let c = -1;
            if (zr < 3.3) c = GOLD.shade; // back plate, a little wider
            else if (dd <= rD) {
              if (zr < 4.5) {
                c = GOLD.base;
                if (dd < rD - 1.1 && vnoise(x, y, 0, 1.8 * S, 11) > 0.6) c = GOLD.shade; // maria: darker seas
              } else if (dd >= rD - 1.0 && vnoise(Math.round(ang * 30), 0, 0, 2, 5) < 0.85) c = GOLD.hi; // raised lip with dents
              else if (zr < 4.9) {
                for (const [cx, cy, cr] of craters) {
                  const dc = Math.hypot(xb - cx, yb - cy);
                  if (Math.abs(dc - cr) < 0.32) c = GOLD.hi; // crater rims stand up
                }
              }
            }
            if (c >= 0) H.set(x, y, z, c, metal);
          }
          // ---- the silver crescent (in front): asymmetric horns, chipped, layered with a raised spine
          const a = Math.hypot(xb, yb - 92), b = Math.hypot(xb - 0.7, yb - 96.3);
          const aAng = Math.atan2(xb, -(yb - 92));
          const Ro = 11.6 + 0.25 * Math.sin(4 * aAng + 0.3);
          const notch = Math.abs(aAng - 0.95) < 0.07 || Math.abs(aAng + 0.5) < 0.05;
          const curl = Math.hypot(xb + 9.7, yb - 98.7) < 0.95; // the left horn curls into a little lump
          if (((a <= Ro && b >= 10.1 && yb <= 99.4 && !(notch && a > Ro - 0.7)) || curl) && zb >= 4.6 && zb <= 7.4) {
            const tIn = b - 10.1, tOut = Ro - a, wdt = Math.max(0.01, tIn + tOut);
            const ridge = Math.abs(tIn - tOut) < wdt * 0.2;
            let c = -1;
            if (zb < 5.4) c = MOON.shade; // back plate
            else if (zb < 6.6) c = tIn < 0.55 ? MOON.hi : tOut < 0.45 ? MOON.shade : MOON.base;
            else if (ridge && !curl) c = MOON.hi; // the raised spine
            if (c >= 0) H.set(x, y, z, c, metal);
          }
        }
    if (E) {
      // cracks across the disc and a broken horn
      const crack: V3[] = [[2.2, 99.4, 0], [1.2, 97, 0], [2, 95, 0], [0, 93, 0], [-1.1, 91, 0], [0.8, 88.8, 0], [-1.8, 86.6, 0]];
      const fork: V3[] = [[2, 95, 0], [4.2, 94.2, 0], [5.6, 96.2, 0]];
      for (const line of [crack, fork])
        for (let i = 0; i < line.length - 1; i++)
          for (let t = 0; t <= 1; t += 0.5 / S) {
            const xb = line[i][0] + (line[i + 1][0] - line[i][0]) * t, yb = line[i][1] + (line[i + 1][1] - line[i][1]) * t;
            const x = Math.round(xb * S), y = Math.round(yb * S);
            for (let z = Math.round(2.4 * S); z <= Math.round(7.5 * S); z++)
              for (const dx of [-1, 0, 1]) {
                // the disc cracks and bleeds moonlight: a white-hot seam, cold blue light at its lips
                if (!H.has(x + dx, y, z)) continue;
                H.set(x + dx, y, z, dx === 0 ? 0xffffff : 0x9fd2ff, VF.EMISSIVE | VF.GLOW | VF.SOLID);
              }
          }
      const del: V3[] = [];
      H.forEach((x, y, z) => {
        if (x / S > 7.4 + vnoise(x, y, 0, 0.8 * S, 2) && y / S > 94.8 && z / S > 2.4) del.push([x, y, z]);
      });
      for (const [x, y, z] of del) H.del(x, y, z);
    }
  }
  // 8) bead charms hanging at the temples from the modius (rig parts; mirrored to the right)
  {
    // they hang beside the falcon's head, behind the eyes
    const cc = rig.part('crown_charm_l', 'head', Z.P([6.5, 80.8, 1.8]));
    for (let i = 0; i < 4; i++) {
      const yb = 80.2 - i * 1.25;
      Z.blob(cc, 6.5 + Math.sin(i * 1.3) * 0.12, yb, 1.8, 0.66, 0.6, 0.62, i % 2 ? GOLD.base : i === 2 ? CARNELIAN : LAPIS.base, 100 + i, 0.25, 0.5, i % 2 ? metal : VF.SOLID);
    }
    crescentCharm(Z, cc, 6.5, 75.0, 1.8, 1.1, MOON.base, 105);
  }

  // ------------------------------------------------------------------ the right temple charm mirrors the left; the haft the right fist grips
  rig.mirrorLR();
  const HX = -15.5, HZ = 1, HR = 1.5; // haft axis (base) and radius
  const haftX = (yb: number) => HX + 0.18 * Math.sin(yb * 0.09); // hand-made: the haft is not perfectly straight
  const haftZ = (yb: number) => HZ + 0.12 * Math.sin(yb * 0.07 + 1);

  // ------------------------------------------------------------------ loose wrap ribbons — each its own rig part
  const rb: [string, V3, number][] = [
    ['fore_l', [16.8, 45, -3], 8], ['fore_r', [-16.8, 44, -3], 9],
    ['pelvis', [9.6, 40, 3.6], 13], ['pelvis', [-9.6, 39, 2.6], 10], ['pelvis', [3.6, 31.4, 7.2], 5],
    ['shin_l', [9.2, 21, 2.6], 6], ['shin_r', [-9.2, 20, 1.8], 7],
    ['arm_l', [17, 52, 0.8], 6],
  ];
  if (E)
    rb.push(
      ['arm_r', [-17, 56, 0], 14], ['torso', [8, 52, 8], 14], ['torso', [-10, 49, 5.4], 18], ['pelvis', [-6.4, 37, 6.6], 16],
      ['thigh_l', [10, 33, 1.8], 12], ['thigh_r', [-10, 30, 2.6], 15], ['fore_l', [17.6, 38, 0.8], 13], ['shin_l', [4.2, 12, 3.4], 8]
    );
  rb.forEach(([p, at, len], i) => addRibbon(rig, Z, p, `ribbon${i + 1}`, at, len, L, i * 1.3, 1.4, 0.9, 0.2));

  // ------------------------------------------------------------------ the hand-forged crescent scythe
  const W = rig.part('weapon', 'fore_r', Z.P([HX + 0.5, 28.5, HZ + 0.5]));
  let tip: V3 = Z.v([HX, 73, 27.5]);
  {
    // haft: slightly bent, engraved gold with uneven lapis rings, linen grip, faceted silver butt spike
    const [x0, x1] = Z.rng(HX - HR - 1, HX + HR + 1), [y0, y1] = Z.rng(-4.5, 98), [zz0, zz1] = Z.rng(HZ - HR - 1, HZ + HR + 1);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        for (let z = zz0; z <= zz1; z++) {
          const yb = y / S;
          const ax = x / S - haftX(yb), az = z / S - haftZ(yb);
          const d = Math.hypot(ax, az), ang = Math.atan2(ax, az);
          if (yb < 2) {
            // faceted spike: a six-sided cross-section that wobbles and tapers to a hooked point
            const facet = Math.cos(((ang * 3) % Math.PI) - Math.PI / 2) * 0.12;
            const rr = HR * Math.max(0.12, (yb + 4.5) / 6.5) * (1 - facet);
            if (Math.hypot(ax - (yb < -2 ? (-2 - yb) * 0.12 : 0), az) > rr) continue;
            W.set(x, y, z, d < 0.45 ? MOON.hi : MOON.base, metal);
            continue;
          }
          const rr = HR * (1 + 0.05 * Math.sin(yb * 0.8) + (vnoise(0, y, 0, 2 * S, 3) - 0.5) * 0.1);
          const grip = yb >= 22 && yb <= 36;
          if (d > rr + (grip ? 0.3 : 0)) continue;
          const rp = (yb + 0.4 * Math.sin(ang * 2)) % 9;
          const ring = rp < 1.1;
          let c = GOLD.base;
          if (grip) c = Math.floor(yb * 2.2 + ang * 0.9) % 2 ? L.shade : L.base;
          else if (ring) c = rp < 0.25 || rp > 0.85 ? GOLD.dark : LAPIS.base;
          else if (Math.floor(yb * 1.5 + ang * 2.5) % 7 === 0) c = GOLD.shade; // spiral engraving
          W.set(x, y, z, c, grip || ring ? VF.SOLID : metal);
        }
    Z.blob(W, HX + 0.4, 36.2, HZ + 1.4, 1.1, 0.8, 0.9, L.shade, 150, 0.3); // the grip's knot
    // layered collar where the blade meets the haft: three rings of different sizes, a linen tie, moon medallions
    Z.blob(W, haftX(92), 92.1, haftZ(92), 2.5, 0.6, 2.5, GOLD.shade, 151, 0.12, 0.8, metal);
    Z.blob(W, haftX(94), 94.1, haftZ(94), 2.05, 1.6, 2.05, GOLD.base, 152, 0.1, 0.8, metal);
    Z.blob(W, haftX(96.5), 96.6, haftZ(96.5), 2.35, 1.2, 2.35, GOLD.base, 153, 0.12, 0.8, metal);
    bandY(Z, W, 93.8, 94.6, () => LAPIS.base, VF.SOLID, (x, y, z) => Math.hypot(x / S - haftX(y / S), z / S - haftZ(y / S)) > 1.7);
    Z.blob(W, HX - 1.9, 95.2, HZ + 0.4, 0.9, 1.3, 1.1, L.base, 154, 0.3); // linen tie
    for (const s of [1, -1]) crescentCharm(Z, W, HX + s * 2.7, 94.6, HZ, 1.0, MOON.base, 155 + s);
    // the blade: a crescent with a hammered, wandering outline, nicks, a layered spine and an inward-curling tip
    const Cy = 80, Cz = 8;
    const th0 = (-25 * Math.PI) / 180, th1 = (112 * Math.PI) / 180;
    let tipT = -1;
    const nicks = E ? [0.28, 0.37, 0.55] : [0.31, 0.58];
    const [by0, by1] = Z.rng(62, 105), [bz0, bz1] = Z.rng(-7, 33), [bx0, bx1] = Z.rng(HX - 1.6, HX + 1.6);
    for (let y = by0; y <= by1; y++)
      for (let z = bz0; z <= bz1; z++) {
        const yb = y / S, zb = z / S;
        const r = Math.hypot(yb - Cy, zb - Cz);
        const thv = Math.atan2(zb - Cz, yb - Cy);
        if (thv < th0 || thv > th1) continue;
        const t = (thv - th0) / (th1 - th0);
        let Ro = 21 + 0.35 * Math.sin(thv * 5 + 0.6) + (vnoise(Math.round(t * 60), 0, 0, 3, 7) - 0.5) * 0.4;
        if (t > 0.93) Ro -= 1.4 * ((t - 0.93) / 0.07) ** 2; // the tip curls inward
        let w = 6.8 * Math.pow(1 - t, 0.75) + 0.55;
        for (const n of nicks) if (Math.abs(t - n) < 0.022) w -= (0.022 - Math.abs(t - n)) * 45; // forging nicks in the edge
        if (r > Ro || r < Ro - Math.max(0.3, w)) continue;
        const de = r - (Ro - w);
        const half = de < 0.55 ? 0.28 : de < 1.4 ? 0.62 : r > Ro - 0.9 ? 1.2 : 0.98 * (1 - t * 0.45);
        let c = MOON.base;
        if (de < 0.55) c = MOON.hi; // honed edge
        else if (de < 1.4) c = mixc(MOON.base, MOON.hi, 0.45); // bevel
        else if (r > Ro - 0.9) c = MOON.shade; // thick spine
        else if (Math.abs(r - (Ro - 2.8)) < 0.34 && t < 0.8) c = MOON.dark; // fuller
        else if (Math.abs(r - (Ro - 4.3)) < 0.3 && t < 0.55) c = GOLD.base; // gold inlay
        for (let x = bx0; x <= bx1; x++) {
          if (Math.abs(x / S - HX) > half) continue;
          W.set(x, y, z, c, metal);
        }
        if (t > tipT) {
          tipT = t;
          tip = [HX * S + 0.5, y + 0.5, z + 0.5];
        }
      }
    // a hooked beard under the blade root
    Z.chain(W, [[HX, 91.5, 3.2], [HX, 89.6, 4.6], [HX, 89.2, 6.2]], [0.75, 0.55, 0.3], MOON.shade, metal);
    // inlaid moon phases along the flat of the blade (waxing → full → waning)
    for (let i = 0; i < 5; i++) {
      const t = 0.1 + i * 0.105;
      const thv = th0 + t * (th1 - th0);
      const rr = 21 - 5.2 + t * 2.2;
      const cyb = Cy + Math.cos(thv) * rr, czb = Cz + Math.sin(thv) * rr;
      const [y0b, y1b] = Z.rng(cyb - 1.1, cyb + 1.1), [z0b, z1b] = Z.rng(czb - 1.1, czb + 1.1);
      const phase = (i - 2) * 0.55;
      for (let y = y0b; y <= y1b; y++)
        for (let z = z0b; z <= z1b; z++) {
          const d = Math.hypot(y / S - cyb, z / S - czb);
          if (d > 0.95) continue;
          const lit = i === 2 || Math.hypot(y / S - cyb, z / S - czb - phase) > 0.85;
          for (const xs of [1, -1]) {
            const xo = Math.round((HX + xs * 1.05) * S);
            if (W.has(xo - xs, y, z)) W.set(xo, y, z, lit ? GOLD.hi : GOLD.dark, metal);
          }
        }
    }
    metalFinish(W, [GOLD, MOON]);
  }
  // scythe charms on gold chains — rig parts, so they swing
  {
    const charms: [number, number, number][] = [[HX - 3, 6, 0], [HX + 3.2, 8, 1], [HX - 2.2, 10.5, 2]];
    charms.forEach(([cx, len, kind], i) => {
      const m = rig.part(`charm${i + 1}`, 'weapon', Z.P([cx + 0.5, 91.8, HZ + 0.5]));
      const [y0, y1] = Z.rng(91.6 - len, 91.6);
      for (let y = y0; y <= y1; y++) {
        const x = Math.round(cx * S + Math.sin(y * 0.3) * 0.4), z = Math.round(HZ * S);
        const link = Math.floor(y / 3) % 2;
        m.set(x, y, z, link ? GOLD.dark : GOLD.base, metal);
        if (!link) m.set(x + 1, y, z, GOLD.shade, metal).set(x - 1, y, z, GOLD.shade, metal); // flat links
        else m.set(x, y, z + 1, GOLD.shade, metal).set(x, y, z - 1, GOLD.shade, metal); // turned links
      }
      const cyb = 91.6 - len - 1.8;
      if (kind === 1) {
        Z.blob(m, cx, cyb, HZ, 1.75, 1.75, 0.55, (x, y) => (vnoise(x, y, 0, 0.6 * S, 160 + i) > 0.6 ? GOLD.shade : GOLD.hi), 161 + i, 0.12, 0.6, metal); // little full moon with maria
      } else if (kind === 0) crescentCharm(Z, m, cx, cyb, HZ, 2.2, MOON.base, 162 + i);
      else {
        Z.blob(m, cx, cyb, HZ, 1.15, 1.55, 0.7, LAPIS.base, 163, 0.18, 0.6); // scarab body
        Z.blob(m, cx, cyb + 1.6, HZ, 0.7, 0.55, 0.55, GOLD.base, 164, 0.2, 0.5, metal); // head
        for (const s of [1, -1]) for (let k = 0; k < 3; k++) Z.seg(m, [cx + s * 0.9, cyb + 0.6 - k * 0.7, HZ], [cx + s * 1.7, cyb + 0.2 - k * 0.9, HZ], 0.24, GOLD.shade, metal);
      }
    });
    // the grip ribbon
    addRibbon(rig, Z, 'weapon', 'grip_ribbon', [HX + 0.6, 35.6, HZ + 1.9], 9, L, 170, 1.1, 0.6, 0.3);
  }
  // finish the crown's and the charms' metal (the sculpted parts carry their own plane tones)
  for (const p of rig.parts) if (p.name === 'head' || /charm/.test(p.name)) metalFinish(p.model, [GOLD, MOON]);

  // ------------------------------------------------------------------ sockets, build (parts stay solid)
  rig.socket('cape_anchor', 'torso', KHONSU_AT.cape);
  rig.socket('chest', 'torso', KHONSU_AT.chest);
  rig.socket('head_top', 'head', KHONSU_AT.headTop);
  rig.socket('hand_l', 'fore_l', KHONSU_AT.handL);
  rig.socket('hand_r', 'fore_r', Z.P([HX + 0.5, 28.5, HZ + 0.5]));
  rig.socket('blade_tip', 'weapon', tip);
  rig.socket('eye_glint_l', 'head', eyeC[0]);
  rig.socket('eye_glint_r', 'head', eyeC[1]);
  return rig.build({
    kind: 'khonsu',
    boss: true,
    height: 3.0,
    headY: KHONSU_AT.headY,
    crownTop: 100 * S * VS,
    radius: 0.62,
    weaponTip: tip,
    weaponBase: Z.P([HX + 0.5, 92, HZ + 0.5]),
    defaultExpression: E ? 'enraged' : 'smug',
    expressions: bossExpressions(0.5),
    cloth: { cape: [L.base, L.dark, GOLD.base] },
    swing: rig.parts.filter((p) => /^(ribbon\d+|charm\d|grip_ribbon|crown_charm_[lr])$/.test(p.name)).map((p) => p.name),
    enraged: E,
    eyes: 'voxel',
  });
}

// ============================================================================= HAND
export function khonsuHandRig(): RigSpec {
  return khonsuHandHD();
}
