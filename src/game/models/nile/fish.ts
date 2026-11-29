// The Nile's fish (STYLE v3 realistic creatures): sculpted voxel rigs with real
// anatomy, countershaded scale patterns, ray-striped fins and modelled eyes.
//  - tigerfish (Hydrocynus): a torpedo of silver with dark pinstripes, blood-red
//    forked tail and the famous dagger fangs that sit OUTSIDE the closed jaws
//  - Nile perch (Lates): a 2.3 m humpbacked giant with glowing amber eyes, a
//    spiny first dorsal, a scarred ram-plate brow and an old bronze spear in its back
//  - electric catfish (Malapterurus): a fleshy blotched sausage with six barbels,
//    a big adipose fin and faint electric organ veins (they flare when it charges)
//  - Fahaka puffer (Tetraodon lineatus, a real Nile puffer): striped, beaked, with
//    fourteen spine bundles (sp1..sp14) that lie flat and stand up when it inflates
//  - ripper (a piranha-like schooling biter): deep silver disc, red throat, an
//    underbite of triangular teeth
// Rig (every fish): body (root, the trunk; origin on the body axis at mid length,
// faces +Z) -> head -> jaw; eye_l / eye_r (head); fin_l / fin_r (pectorals);
// tail1 -> tail2 (caudal fin). meta: height, radius, length (m), kind 'fish'.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, M3, mix, mulRGB, hash3, noise, ell, cap, tube, realFinish, hollow, VF } from '../enemies/real/rk';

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

/** a point on the fish's body surface (for painters) */
export interface Q {
  x: number;
  y: number;
  z: number;
  /** 0 at the peduncle end .. 1 at the snout */
  t: number;
  /** -1..1 across (x / half width), -1..1 up (y / half height) */
  u: number;
  v: number;
  i: number;
  j: number;
  k: number;
}
export interface Body {
  /** z of the peduncle end (t = 0) and the snout (t = 1) */
  z0: number;
  z1: number;
  h: Prof;
  w: Prof;
  y: Prof;
  /** cross-section squareness (2 = ellipse) and belly keel (0..0.5: narrower below) */
  ex: number;
  keel: number;
}
const tAt = (B: Body, z: number) => (z - B.z0) / (B.z1 - B.z0);

/** fill the body between zFrom and zTo into a part, painting every voxel */
export function fillBody(s: Sc, B: Body, zFrom: number, zTo: number, paint: (q: Q) => number | null, keep?: (q: Q) => boolean, flag?: (q: Q) => number) {
  const vs = s.vs;
  const q: Q = { x: 0, y: 0, z: 0, t: 0, u: 0, v: 0, i: 0, j: 0, k: 0 };
  for (let k = s.i(zFrom); k <= s.i(zTo - 1e-6); k++) {
    const zc = (k + 0.5) * vs;
    const t = tAt(B, zc);
    if (t < 0 || t > 1) continue;
    const h = B.h(t), w = B.w(t), yc = B.y(t);
    if (h <= vs * 0.3 || w <= vs * 0.3) continue;
    for (let j = s.i(yc - h) - 1; j <= s.i(yc + h) + 1; j++) {
      const y = (j + 0.5) * vs;
      const v = (y - yc) / h;
      if (Math.abs(v) > 1) continue;
      const wv = w * Math.pow(Math.max(0, 1 - Math.abs(v) ** B.ex), 0.5) * (v < 0 ? 1 - B.keel * -v : 1);
      const ww = Math.max(wv, vs * 0.5);
      for (let i = s.i(-ww) - 1; i <= s.i(ww); i++) {
        const x = (i + 0.5) * vs;
        if (Math.abs(x) > ww) continue;
        q.x = x;
        q.y = y;
        q.z = zc;
        q.t = t;
        q.u = x / ww;
        q.v = v;
        q.i = i;
        q.j = j;
        q.k = k;
        if (keep && !keep(q)) continue;
        const c = paint(q);
        if (c !== null) s.m.set(i, j, k, c, flag ? flag(q) : VF.SOLID);
      }
    }
  }
}

/** a fin in the sagittal plane (dorsal, anal, caudal, adipose): shape(z, y) gives a colour or null */
export function midFin(s: Sc, z0: number, z1: number, y0: number, y1: number, shape: (z: number, y: number) => number | null, thick = 2) {
  const vs = s.vs;
  const xs = thick >= 2 ? [-1, 0] : [0];
  for (let k = s.i(Math.min(z0, z1)); k <= s.i(Math.max(z0, z1)); k++)
    for (let j = s.i(Math.min(y0, y1)); j <= s.i(Math.max(y0, y1)); j++) {
      const c = shape((k + 0.5) * vs, (j + 0.5) * vs);
      if (c === null) continue;
      for (const i of xs) if (!s.m.has(i, j, k)) s.m.set(i, j, k, c, VF.SOFTAO);
    }
}

/** a fin sheet spanned from a base edge: o + a*p + b*q*(width(p)), p, q in 0..1; col(p, q) */
export function sheet(s: Sc, o: M3, a: M3, b: M3, width: (p: number) => number, col: (p: number, q: number) => number | null, thick = 1) {
  const vs = s.vs;
  const La = Math.hypot(a[0], a[1], a[2]), Lb = Math.hypot(b[0], b[1], b[2]);
  const na = Math.ceil((La / vs) * 2.2) + 1, nb = Math.ceil((Lb / vs) * 2.2) + 1;
  // the sheet normal (for thickness)
  let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0];
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl;
  ny /= nl;
  nz /= nl;
  for (let ia = 0; ia <= na; ia++) {
    const p = ia / na;
    const wq = width(p);
    if (wq <= 0) continue;
    for (let ib = 0; ib <= nb; ib++) {
      const qq = (ib / nb) * wq;
      if (qq > 1) break;
      const c = col(p, qq);
      if (c === null) continue;
      for (let d = 0; d < thick; d++) {
        const off = (d - (thick - 1) / 2) * vs;
        s.dot([o[0] + a[0] * p + b[0] * qq + nx * off, o[1] + a[1] * p + b[1] * qq + ny * off, o[2] + a[2] * p + b[2] * qq + nz * off], c, VF.SOFTAO);
      }
    }
  }
}

/** ray stripes for a fin: angle of (z, y) about a hub, banded */
export function rays(z: number, y: number, hz: number, hy: number, n: number) {
  const a = Math.atan2(y - hy, hz - z);
  const f = ((a / Math.PI) * n) % 1;
  return f < 0 ? f + 1 : f;
}

/** a modelled fish eye: a domed ball, ringed iris, round pupil, a dark rim and a catch-light */
export function fishEye(rb: RBm, name: string, parent: string, c: M3, r: number, side: number, iris: number, o: { ring?: number; glow?: boolean; pupil?: number } = {}) {
  const s = rb.pm(name, parent, c);
  const vs = rb.voxelSize;
  const R = Math.max(vs * 1.3, r);
  const n: M3 = [side * 0.92, 0.18, 0.34];
  const nl = Math.hypot(n[0], n[1], n[2]);
  n[0] /= nl;
  n[1] /= nl;
  n[2] /= nl;
  const ring = o.ring ?? mix(iris, 0x000000, 0.45);
  let best = -1e9, bi = 0, bj = 0, bk = 0;
  ell(s, c, [R * 0.82, R, R], (i, j, k) => {
    const px = (i + 0.5) * vs - c[0], py = (j + 0.5) * vs - c[1], pz = (k + 0.5) * vs - c[2];
    const pl = Math.hypot(px, py, pz) || 1;
    const dot = (px * n[0] + py * n[1] + pz * n[2]) / pl;
    const sc = dot + py * 0.6 / R + pz * 0.25 / R;
    if (dot > 0.2 && sc > best) {
      best = sc;
      bi = i;
      bj = j;
      bk = k;
    }
    if (dot < 0.15) return 0x16110c;
    const d = Math.sqrt(Math.max(0, 1 - dot * dot));
    if (d < 0.36) return o.pupil ?? 0x040404;
    if (d < 0.45) return ring;
    if (d < 0.86) return mix(iris, mulRGB(iris, 0.72), (d - 0.45) / 0.41);
    return 0x2a2018;
  }, { fl: o.glow ? VF.EMISSIVE : VF.SOLID });
  s.m.set(bi, bj, bk, 0xfffaf0, VF.EMISSIVE);
  return s;
}

/** a conical tooth / fang from base along dir */
function fang(s: Sc, base: M3, dir: M3, len: number, r0: number, col: number) {
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  cap(s, base, [base[0] + (dir[0] / l) * len, base[1] + (dir[1] / l) * len, base[2] + (dir[2] / l) * len], r0, Math.max(s.vs * 0.3, r0 * 0.2), col);
}

/** diamond scale lattice: 0 pocket line, 1 scale body, 2 lit rear rim */
function scaleCell(z: number, y: number, sv: number) {
  const a = (z + y) / sv, b = (z - y) / sv;
  const fa = a - Math.floor(a), fb = b - Math.floor(b);
  if (fa < 0.16 || fb < 0.16) return 0;
  if (fa < 0.34 || fb < 0.34) return 2;
  return 1;
}

/** split a fish body into parts: tail2 | tail1 | body | head (with the jaw under the mouth line) */
interface Split {
  zA: number;
  zB: number;
  zH: number;
  /** mouth line y at z (below it, in front of zJ, is the jaw) */
  mouth: (z: number) => number;
  zJ: number;
  hinge: M3;
}
function buildBody(rb: RBm, B: Body, S: Split, paint: (q: Q) => number | null, flag?: (q: Q) => number) {
  const vs = rb.voxelSize;
  const yA = B.y(tAt(B, S.zA)), yB = B.y(tAt(B, S.zB)), yH = B.y(tAt(B, S.zH));
  const body = rb.pm('body', undefined, [0, 0, 0]);
  const t1 = rb.pm('tail1', 'body', [0, yB, S.zB]);
  const t2 = rb.pm('tail2', 'tail1', [0, yA, S.zA]);
  const head = rb.pm('head', 'body', [0, yH, S.zH]);
  const jaw = rb.pm('jaw', 'head', S.hinge);
  const ov = vs * 1.5;
  fillBody(t2, B, B.z0 - 0.01, S.zA + ov, paint, undefined, flag);
  fillBody(t1, B, S.zA - ov, S.zB + ov, paint, undefined, flag);
  fillBody(body, B, S.zB - ov, S.zH + ov, paint, undefined, flag);
  fillBody(head, B, S.zH - ov, B.z1 + vs, paint, (q) => !(q.z > S.zJ && q.y < S.mouth(q.z)), flag);
  fillBody(jaw, B, S.zJ, B.z1 + vs, paint, (q) => q.y < S.mouth(q.z), flag);
  return { body, t1, t2, head, jaw };
}

// ============================================================================ tigerfish
export function tigerfishRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const K = A ? 1.25 : 1;
  const k = (m: number) => m * K;
  const VS = 1 / 64;
  const rb = new RBm(A ? 'nile_tigerfish_alpha' : 'nile_tigerfish', VS);
  const B: Body = {
    z0: k(-0.36),
    z1: k(0.52),
    h: curve([[0, k(0.045)], [0.12, k(0.058)], [0.3, k(0.1)], [0.5, k(0.128)], [0.65, k(0.134)], [0.78, k(0.12)], [0.88, k(0.09)], [0.95, k(0.058)], [1, k(0.022)]]),
    w: curve([[0, k(0.022)], [0.3, k(0.044)], [0.55, k(0.06)], [0.75, k(0.058)], [0.9, k(0.044)], [1, k(0.014)]]),
    y: curve([[0, k(0.01)], [0.5, 0], [0.85, k(-0.004)], [1, k(-0.02)]]),
    ex: 2.2,
    keel: 0.22,
  };
  const back = A ? 0x2e3a44 : 0x3e4c58, upper = A ? 0x6a7a86 : 0x8c9ca6, silver = 0xdfe5e8, hi = 0xf8fafa, belly = 0xf2efe6, stripe = 0x262c34;
  const mouth = (z: number) => k(-0.034) + (z - k(0.36)) * 0.12;
  const paint = (q: Q): number => {
    const v = q.v + noise.n3(q.i * 0.15, q.j * 0.1, q.k * 0.08) * 0.08;
    let c = v > 0.62 ? back : v > 0.38 ? mix(upper, back, (v - 0.38) / 0.24) : v > -0.45 ? silver : belly;
    // pinstripes along the flank (broken), never on the head
    if (q.t > 0.06 && q.t < 0.8 && v > -0.5 && v < 0.66) {
      for (const sv of [0.58, 0.38, 0.18, -0.02, -0.22, -0.4]) if (Math.abs(v - sv) < 0.055 && noise.n3(q.k * 0.12, sv * 9, 3) > -0.45) c = mix(stripe, c, 0.15);
    }
    // a diamond lattice of fine scales on the silver
    if (v < 0.5 && v > -0.6 && q.t < 0.78) {
      const sc = scaleCell(q.z, q.y, k(0.034));
      if (sc === 0) c = mulRGB(c, 0.88);
      else if (sc === 2) c = mix(c, hi, 0.35);
    }
    // the lateral line (dotted) and the gill cover behind the eye
    if (Math.abs(q.v - 0.12) < 0.06 && q.t < 0.76 && (q.k & 1) === 0) c = mix(c, 0x384048, 0.55);
    const gz = k(0.3) + Math.abs(q.v) * k(0.025);
    if (Math.abs(q.z - gz) < VS * 0.8 && q.v > -0.7 && q.v < 0.75) c = 0x2a2e34;
    else if (q.z > gz && q.z < gz + k(0.05) && q.v < 0.55) c = mix(c, 0xd8c890, 0.25);
    // lips
    if (q.z > k(0.36) && Math.abs(q.y - mouth(q.z)) < VS * 1.2) c = 0x40342e;
    if (A && q.u > 0.5 && Math.abs((q.z - k(0.05)) - (q.y - k(0.02)) * 1.8) < VS * 0.9 && q.t > 0.35 && q.t < 0.6) c = 0xc8b8b0; // an old scar
    return c;
  };
  const P = buildBody(rb, B, { zA: k(-0.22), zB: k(-0.04), zH: k(0.26), zJ: k(0.33), mouth, hinge: [0, k(-0.03), k(0.345)] }, paint);
  const red = A ? 0xe05a1c : 0xd8461e, redD = 0xa8301a, black = 0x141010;
  // forked caudal fin: blood red, a black trailing band, darker rays
  midFin(P.t2, k(-0.64), k(-0.34), k(-0.26), k(0.27), (z, y) => {
    const d = k(-0.36) - z; // distance behind the peduncle
    if (d < 0) return null;
    const ay = Math.abs(y - k(0.01));
    if (ay > k(0.04) + d * 0.78) return null;
    const dMax = Math.min(k(0.26), k(0.1) + ay * 1.15); // the deep fork
    if (d > dMax) return null;
    if (d > dMax - k(0.035)) return black;
    return rays(z, y, k(-0.36), k(0.01), 7) < 0.25 ? redD : red;
  });
  // dorsal (tall, swept back, black tip), adipose, anal, pelvic fins
  const top = (z: number) => B.y(tAt(B, z)) + B.h(tAt(B, z));
  const bot = (z: number) => B.y(tAt(B, z)) - B.h(tAt(B, z));
  midFin(P.body, k(-0.05), k(0.14), 0, k(0.3), (z, y) => {
    const base = top(z) - VS;
    const f = (z - k(-0.04)) / k(0.17);
    if (f < 0 || f > 1 || y < base) return null;
    const hgt = k(0.13) * (f < 0.75 ? f / 0.75 : 1 - (f - 0.75) / 0.25 * 0.85) + k(0.01);
    const sweep = (y - base) * 0.55;
    if (z + sweep > k(0.14) || y - base > hgt) return null;
    if (y - base > hgt - k(0.02)) return black;
    return rays(z, y, k(-0.06), base, 9) < 0.3 ? 0x6a4a44 : 0x8a6a62;
  });
  midFin(P.t1, k(-0.2), k(-0.15), 0, k(0.2), (z, y) => {
    const base = top(z) - VS;
    if (y < base || y > base + k(0.032) - Math.abs(z - k(-0.175)) * 0.9) return null;
    return 0x24282c;
  });
  midFin(P.t1, k(-0.2), k(-0.04), k(-0.25), 0, (z, y) => {
    const base = bot(z) + VS;
    const f = (z - k(-0.2)) / k(0.15);
    if (f < 0 || f > 1 || y > base) return null;
    const d = k(0.075) * Math.sin(Math.min(1, f * 1.2) * Math.PI * 0.6 + 0.3);
    if (base - y > d || z + (base - y) * 0.6 > k(-0.04)) return null;
    return rays(z, y, k(-0.2), base, 6) < 0.3 ? redD : red;
  });
  for (const sd of [1, -1]) {
    const pz = k(0.06);
    sheet(P.body, [sd * B.w(tAt(B, pz)) * 0.5, bot(pz) + VS, pz], [0, 0, k(-0.07)], [sd * k(0.025), k(-0.055), k(-0.03)], (p) => 1 - p * 0.6, (p, q) => (q > 0.85 ? redD : red));
  }
  // pectoral fins (rigged)
  for (const sd of [1, -1]) {
    const nm = sd > 0 ? 'fin_l' : 'fin_r';
    const pz = k(0.27), py = k(-0.06), px = sd * B.w(tAt(B, pz)) * 0.8;
    const f = rb.pm(nm, 'body', [px, py, pz]);
    sheet(f, [px, py, pz], [sd * k(0.012), k(-0.03), k(-0.03)], [sd * k(0.04), k(-0.03), k(-0.1)], (p) => 1 - p * 0.3, (p, q) => (rays(q, p, 0, 0, 4) < 0.3 ? 0xa86a50 : 0xc8907a), 1);
  }
  // the fangs: big daggers along both jaws, outside the lips
  const tooth = 0xf4efe0, toothB = 0xd8ccb0;
  let n = 0;
  for (let z = k(0.37); z <= k(0.505); z += k(0.022)) {
    const w = B.w(tAt(B, z));
    const L = k(n % 2 ? 0.03 : 0.044) * (A ? 1.25 : 1);
    for (const sd of [1, -1]) fang(P.head, [sd * (w - VS * 0.4), mouth(z) + VS, z], [sd * 0.25, -1, 0.12], L, VS * 0.95, n % 2 ? toothB : tooth);
    n++;
  }
  n = 0;
  for (let z = k(0.381); z <= k(0.51); z += k(0.024)) {
    const w = B.w(tAt(B, z));
    const L = k(n % 2 ? 0.028 : 0.04) * (A ? 1.25 : 1);
    for (const sd of [1, -1]) fang(P.jaw, [sd * (w - VS * 0.5), mouth(z) - VS, z], [sd * 0.25, 1, 0.1], L, VS * 0.9, n % 2 ? toothB : tooth);
    n++;
  }
  // the gape: a dark slit inside the closed mouth
  for (let z = k(0.36); z <= k(0.5); z += VS) for (let x = -B.w(tAt(B, z)) * 0.7; x <= B.w(tAt(B, z)) * 0.7; x += VS) P.jaw.dot([x, mouth(z) - VS * 0.5, z], 0x5a1a1a);
  for (const sd of [1, -1]) fishEye(rb, sd > 0 ? 'eye_l' : 'eye_r', 'head', [sd * (B.w(tAt(B, k(0.4))) - k(0.008)), k(0.028), k(0.4)], k(0.024), sd, A ? 0xe8b040 : 0xd8c88a, { ring: 0xc86a2a });
  realFinish(rb, 0.7, false);
  rb.sockM('mouth', 'jaw', [0, k(-0.03), k(0.5)]);
  return rb.build({ height: k(0.3), radius: k(0.14), length: k(1.16), kind: 'fish' });
}

// ============================================================================ the ripper (piranha-like)
export function ripperRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const K = A ? 1.6 : 1;
  const k = (m: number) => m * K;
  const VS = A ? 1 / 80 : 1 / 96;
  const rb = new RBm(A ? 'nile_piranha_alpha' : 'nile_piranha', VS);
  const B: Body = {
    z0: k(-0.14),
    z1: k(0.155),
    h: curve([[0, k(0.024)], [0.22, k(0.062)], [0.48, k(0.098)], [0.66, k(0.1)], [0.83, k(0.082)], [0.94, k(0.054)], [1, k(0.028)]]),
    w: curve([[0, k(0.01)], [0.4, k(0.023)], [0.7, k(0.026)], [0.92, k(0.02)], [1, k(0.01)]]),
    y: curve([[0, 0], [0.7, 0], [1, k(-0.012)]]),
    ex: 2.1,
    keel: 0.3,
  };
  const back = A ? 0x2a2e2a : 0x3c443e, flank = A ? 0x7a8482 : 0x9aa6a4, red = A ? 0xc8281c : 0xd8462a, glit = 0xeef4f2;
  const mouth = (z: number) => k(-0.022) + (z - k(0.11)) * 0.35;
  const paint = (q: Q): number => {
    let c = q.v > 0.5 ? back : q.v > 0.25 ? mix(flank, back, (q.v - 0.25) / 0.25) : flank;
    if (q.v < -0.15 && q.t > 0.25) c = mix(c, red, Math.min(1, (-0.15 - q.v) / 0.35));
    if (hash3(q.i, q.j, q.k) > 0.93 && q.v > -0.2) c = glit;
    if (q.t < 0.12) c = mix(c, 0x141414, 0.7); // the dark band at the tail base
    const gz = k(0.075) + Math.abs(q.v) * k(0.012);
    if (Math.abs(q.z - gz) < VS * 0.7 && q.v > -0.6 && q.v < 0.7) c = 0x2a2a2a;
    return c;
  };
  const P = buildBody(rb, B, { zA: k(-0.09), zB: k(-0.02), zH: k(0.07), zJ: k(0.095), mouth, hinge: [0, k(-0.02), k(0.1)] }, paint);
  const top = (z: number) => B.y(tAt(B, z)) + B.h(tAt(B, z));
  const bot = (z: number) => B.y(tAt(B, z)) - B.h(tAt(B, z));
  midFin(P.t2, k(-0.25), k(-0.13), k(-0.09), k(0.09), (z, y) => {
    const d = k(-0.14) - z;
    if (d < 0) return null;
    const ay = Math.abs(y);
    if (ay > k(0.02) + d * 0.7 || d > k(0.1) - (ay < k(0.03) ? k(0.015) : 0)) return null;
    return d > k(0.075) ? 0x101010 : 0x4a4a48;
  }, A ? 2 : 1);
  midFin(P.body, k(-0.04), k(0.05), 0, k(0.2), (z, y) => {
    const base = top(z) - VS;
    if (y < base) return null;
    const f = (z + k(0.04)) / k(0.08);
    if (f < 0 || f > 1) return null;
    return y - base < k(0.05) * Math.sin(f * Math.PI) + VS ? 0x3a403c : null;
  }, A ? 2 : 1);
  midFin(P.t1, k(-0.11), k(0.0), k(-0.16), 0, (z, y) => {
    const base = bot(z) + VS;
    if (y > base) return null;
    const f = (z + k(0.11)) / k(0.1);
    if (f < 0 || f > 1) return null;
    return base - y < k(0.04) * Math.sin(f * Math.PI * 0.8 + 0.3) ? red : null;
  }, A ? 2 : 1);
  for (const sd of [1, -1]) {
    const pz = k(0.06), px = sd * B.w(tAt(B, pz)) * 0.7, py = k(-0.03);
    const f = rb.pm(sd > 0 ? 'fin_l' : 'fin_r', 'body', [px, py, pz]);
    sheet(f, [px, py, pz], [0, k(-0.012), k(-0.012)], [sd * k(0.012), k(-0.012), k(-0.035)], (p) => 1 - p * 0.4, () => 0xb05a3a, 1);
  }
  // the underbite: a row of white triangles on the jutting lower jaw, a smaller row above
  for (let z = k(0.11); z <= k(0.15); z += VS) for (const sd of [1, -1]) {
    const w = B.w(tAt(B, z)) - VS * 0.5;
    P.jaw.dot([sd * w, mouth(z) + VS * 0.4, z + VS * 0.6], 0xfaf6ea);
    if (((z / VS) | 0) % 2 === 0) P.jaw.dot([sd * w, mouth(z) + VS * 1.4, z + VS * 0.6], 0xece4d0);
    P.head.dot([sd * w, mouth(z) - VS * 0.2, z], 0xe8e0cc);
  }
  for (const sd of [1, -1]) fishEye(rb, sd > 0 ? 'eye_l' : 'eye_r', 'head', [sd * (B.w(tAt(B, k(0.1))) - VS * 0.5), k(0.022), k(0.1)], k(0.011), sd, 0xc8281e, { ring: 0x6a1010 });
  realFinish(rb, 0.6, false);
  rb.sockM('mouth', 'jaw', [0, k(-0.02), k(0.15)]);
  return rb.build({ height: k(0.2), radius: k(0.08), length: k(0.4), kind: 'fish' });
}

// ============================================================================ Nile perch giant
export function nilePerchRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const K = A ? 1.2 : 1;
  const k = (m: number) => m * K;
  const VS = 1 / 48;
  const rb = new RBm(A ? 'nile_perch_alpha' : 'nile_perch', VS);
  const B: Body = {
    z0: k(-0.85),
    z1: k(0.95),
    h: curve([[0, k(0.1)], [0.12, k(0.15)], [0.3, k(0.3)], [0.48, k(0.4)], [0.6, k(0.42)], [0.7, k(0.4)], [0.8, k(0.33)], [0.9, k(0.22)], [0.96, k(0.14)], [1, k(0.06)]]),
    w: curve([[0, k(0.05)], [0.3, k(0.12)], [0.55, k(0.16)], [0.75, k(0.15)], [0.9, k(0.11)], [1, k(0.04)]]),
    y: curve([[0, k(0.02)], [0.5, k(0.06)], [0.65, k(0.06)], [0.8, 0], [0.92, k(-0.06)], [1, k(-0.07)]]),
    ex: 2.3,
    keel: 0.18,
  };
  const back = A ? 0x3a4654 : 0x56687a, flank = A ? 0xa8a080 : 0xc8c0a0, gold = 0xd8c078, belly = 0xeeeae0, rim = 0xf4f0dc;
  const mouth = (z: number) => k(-0.12) + (z - k(0.62)) * 0.33;
  const paint = (q: Q): number => {
    const v = q.v + noise.n3(q.i * 0.1, q.j * 0.1, q.k * 0.07) * 0.1;
    let c = v > 0.55 ? back : v > 0.2 ? mix(flank, back, (v - 0.2) / 0.35) : v > -0.5 ? mix(flank, gold, 0.25 + noise.n3(q.k * 0.05, q.j * 0.05, 1) * 0.2) : belly;
    if (q.t < 0.8) {
      const sc = scaleCell(q.z, q.y, k(0.07));
      if (sc === 0) c = mulRGB(c, 0.82);
      else if (sc === 2) c = mix(c, rim, 0.3);
    }
    // the lateral line arches along the back
    const ll = 0.32 + Math.sin(q.t * Math.PI) * 0.18;
    if (Math.abs(q.v - ll) < 0.035 && q.t < 0.8) c = mix(c, 0x3a3e40, 0.5);
    // the gill cover: a dark spine-tipped edge, a golden plate
    const gz = k(0.55) + Math.abs(q.v) * k(0.06);
    if (Math.abs(q.z - gz) < VS * 0.9 && q.v > -0.75 && q.v < 0.7) c = 0x2a2a30;
    else if (q.z > gz && q.z < gz + k(0.12) && q.v < 0.5) c = mix(c, gold, 0.3);
    // the ram plate: a scarred, rough bony brow
    if (q.t > 0.82 && q.t < 0.95 && q.v > 0.45) c = mix(mulRGB(back, 0.9), 0x8a8a80, noise.n3(q.i * 0.4, q.j * 0.4, q.k * 0.4) > 0 ? 0.4 : 0.15);
    if (q.z > k(0.62) && Math.abs(q.y - mouth(q.z)) < VS * 1.1) c = 0x3a302a;
    // old wounds: pale streaks
    if (q.u > 0.4 && q.t > 0.3 && q.t < 0.62 && Math.abs((q.z - k(-0.05)) * 0.9 - (q.y - k(0.12))) < VS * 0.8) c = 0xd8ccc0;
    if (q.u < -0.4 && q.t > 0.45 && q.t < 0.7 && Math.abs((q.z - k(0.2)) * 1.3 + (q.y + k(0.05))) < VS * 0.8) c = 0xd0c4b8;
    return c;
  };
  const P = buildBody(rb, B, { zA: k(-0.55), zB: k(-0.15), zH: k(0.5), zJ: k(0.6), mouth, hinge: [0, k(-0.1), k(0.62)] }, paint);
  for (const p of rb.parts) if (p.model.count > 4000) hollow(p.model, 3);
  const top = (z: number) => B.y(tAt(B, z)) + B.h(tAt(B, z));
  const bot = (z: number) => B.y(tAt(B, z)) - B.h(tAt(B, z));
  const finC = 0x5a6470, finD = 0x3a424c;
  // rounded caudal fan
  midFin(P.t2, k(-1.36), k(-0.84), k(-0.42), k(0.45), (z, y) => {
    const d = k(-0.85) - z;
    if (d < 0) return null;
    const ay = Math.abs(y - k(0.02));
    const span = k(0.08) + d * 0.75;
    if (ay > span) return null;
    if (Math.hypot(d / k(0.5), ay / k(0.42)) > 1) return null;
    if (Math.hypot(d / k(0.5), ay / k(0.42)) > 0.9) return finD;
    return rays(z, y, k(-0.85), k(0.02), 14) < 0.25 ? finD : finC;
  });
  // the spiny first dorsal: tall spines with membrane between
  midFin(P.body, k(0.08), k(0.48), 0, k(0.95), (z, y) => {
    const base = top(z) - VS;
    const f = (z - k(0.1)) / k(0.36);
    if (f < 0 || f > 1 || y < base) return null;
    const hgt = k(0.3) * Math.sin(Math.min(1, f * 1.3) * Math.PI * 0.75 + 0.1);
    if (y - base > hgt) return null;
    const sp = ((z / k(0.045)) % 1 + 1) % 1;
    if (sp < 0.22) return 0xd8d0b8; // spine
    return y - base > hgt - k(0.02) ? null : mix(finC, 0xa8b0b8, 0.25);
  });
  // the soft second dorsal and the anal fin
  midFin(P.t1, k(-0.48), k(-0.1), 0, k(0.75), (z, y) => {
    const base = top(z) - VS;
    const f = (z - k(-0.46)) / k(0.34);
    if (f < 0 || f > 1 || y < base) return null;
    if (y - base > k(0.22) * Math.sin(f * Math.PI)) return null;
    return rays(z, y, k(-0.3), base, 10) < 0.3 ? finD : finC;
  });
  midFin(P.t1, k(-0.5), k(-0.16), k(-0.7), 0, (z, y) => {
    const base = bot(z) + VS;
    const f = (z - k(-0.48)) / k(0.3);
    if (f < 0 || f > 1 || y > base) return null;
    if (base - y > k(0.17) * Math.sin(f * Math.PI)) return null;
    return rays(z, y, k(-0.33), base, 8) < 0.3 ? finD : finC;
  });
  for (const sd of [1, -1]) {
    const pz = k(0.36);
    sheet(P.body, [sd * B.w(tAt(B, pz)) * 0.5, bot(pz) + VS, pz], [0, 0, k(-0.12)], [sd * k(0.05), k(-0.12), k(-0.06)], (p) => 1 - p * 0.5, (p, q) => (q > 0.85 ? finD : finC), 2);
    const nm = sd > 0 ? 'fin_l' : 'fin_r';
    const fz = k(0.46), fy = k(-0.12), fx = sd * B.w(tAt(B, fz)) * 0.85;
    const f = rb.pm(nm, 'body', [fx, fy, fz]);
    sheet(f, [fx, fy, fz], [sd * k(0.02), k(-0.08), k(-0.06)], [sd * k(0.07), k(-0.04), k(-0.24)], (p) => 1 - p * 0.35, (p, q) => (rays(q, p, 0, 0, 6) < 0.3 ? finD : 0x6a7480), 2);
  }
  // the old spear in its back: a snapped cedar shaft, a bronze leaf blade half sunk in, a frayed rope
  {
    const s = P.body;
    const base: M3 = [k(0.05), top(k(-0.02)) - k(0.05), k(-0.02)];
    tube(s, [base, [k(0.12), base[1] + k(0.22), k(-0.12)], [k(0.17), base[1] + k(0.4), k(-0.2)]], () => k(0.02), (x, y, z) => (hash3(x, y, z) > 0.7 ? 0x5a3a1e : 0x7a5230));
    ell(s, [base[0], base[1] - k(0.01), base[2] + k(0.01)], [k(0.035), k(0.05), k(0.02)], 0xa87a3a, { fl: VF.METAL });
    for (let i = 0; i < 6; i++) s.dot([k(0.17) + Math.sin(i) * k(0.02), base[1] + k(0.4) - i * k(0.03), k(-0.2) - i * k(0.02)], i % 2 ? 0xb8a070 : 0x9a8458);
  }
  // the jutting lower jaw: thick lips, a velvet of tiny teeth
  for (let z = k(0.66); z <= k(0.94); z += VS) for (let x = -B.w(tAt(B, z)) * 0.75; x <= B.w(tAt(B, z)) * 0.75; x += VS) P.jaw.dot([x, mouth(z) - VS * 0.5, z], ((z / VS) | 0) % 3 === 0 ? 0xd8d0c0 : 0x4a2420);
  for (const sd of [1, -1]) fishEye(rb, sd > 0 ? 'eye_l' : 'eye_r', 'head', [sd * (B.w(tAt(B, k(0.76))) - k(0.012)), k(0.07), k(0.76)], k(0.055), sd, A ? 0xffa020 : 0xffc838, { ring: 0x8a5a10, glow: true });
  realFinish(rb, 0.7, true);
  rb.sockM('mouth', 'jaw', [0, k(-0.1), k(0.94)]);
  return rb.build({ height: k(0.95), radius: k(0.42), length: k(2.3), kind: 'fish' });
}

// ============================================================================ electric catfish
export function electricCatfishRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const K = A ? 1.25 : 1;
  const k = (m: number) => m * K;
  const VS = 1 / 56;
  const rb = new RBm(A ? 'nile_catfish_alpha' : 'nile_catfish', VS);
  const B: Body = {
    z0: k(-0.6),
    z1: k(0.55),
    h: curve([[0, k(0.07)], [0.15, k(0.11)], [0.4, k(0.165)], [0.62, k(0.175)], [0.8, k(0.155)], [0.92, k(0.115)], [1, k(0.05)]]),
    w: curve([[0, k(0.05)], [0.4, k(0.145)], [0.62, k(0.165)], [0.8, k(0.16)], [0.93, k(0.125)], [1, k(0.05)]]),
    y: curve([[0, k(0.02)], [0.6, 0], [1, k(-0.03)]]),
    ex: 2,
    keel: 0.05,
  };
  const back = A ? 0x5a4a44 : 0x7a6a62, flank = A ? 0x988478 : 0xb8a69a, belly = 0xe8dccc, blot = 0x3a3028, vein = A ? 0x7ad0ff : 0x6ab8e8;
  const mouth = (z: number) => k(-0.035) + (z - k(0.48)) * 0.1;
  const paint = (q: Q): number => {
    let c = q.v > 0.35 ? back : q.v > -0.25 ? mix(flank, back, Math.max(0, q.v + 0.25) / 0.6) : belly;
    const n = noise.n3(q.x * 9 / K, q.y * 9 / K, q.z * 7 / K);
    if (q.v > -0.35 && n > 0.42) c = mix(c, blot, 0.85);
    else if (q.v > -0.35 && n > 0.34) c = mix(c, blot, 0.4);
    // the electric organ under the skin: faint veins that flare when it charges
    const wv = Math.abs(q.v - 0.05 - Math.sin(q.z * 26 / K) * 0.14);
    if (q.t > 0.12 && q.t < 0.82 && wv < 0.045 && Math.abs(q.u) > 0.55 && n < 0.3) return mix(vein, c, 0.35);
    if (q.z > k(0.48) && Math.abs(q.y - mouth(q.z)) < VS * 1.2) c = 0x5a3a36;
    return c;
  };
  const isVein = (q: Q) => {
    const n = noise.n3(q.x * 9 / K, q.y * 9 / K, q.z * 7 / K);
    const wv = Math.abs(q.v - 0.05 - Math.sin(q.z * 26 / K) * 0.14);
    return q.t > 0.12 && q.t < 0.82 && wv < 0.045 && Math.abs(q.u) > 0.55 && n < 0.3;
  };
  const P = buildBody(rb, B, { zA: k(-0.42), zB: k(-0.12), zH: k(0.36), zJ: k(0.46), mouth, hinge: [0, k(-0.04), k(0.46)] }, paint, (q) => (isVein(q) ? VF.EMISSIVE : VF.SOLID));
  for (const p of rb.parts) if (p.model.count > 4000) hollow(p.model, 3);
  const top = (z: number) => B.y(tAt(B, z)) + B.h(tAt(B, z));
  const bot = (z: number) => B.y(tAt(B, z)) - B.h(tAt(B, z));
  // rounded tail with a dark crescent and a pale rim
  midFin(P.t2, k(-0.82), k(-0.58), k(-0.22), k(0.22), (z, y) => {
    const d = k(-0.6) - z;
    if (d < 0) return null;
    const r = Math.hypot(d / k(0.2), (y - k(0.02)) / k(0.18));
    if (r > 1) return null;
    if (r > 0.88) return 0xe8dcc8;
    if (r > 0.6 && r < 0.78) return 0x2a2420;
    return rays(z, y, k(-0.6), k(0.02), 9) < 0.25 ? 0x6a5a50 : 0x8a7a6e;
  });
  // the big rounded adipose fin far back, the anal fin below
  midFin(P.t1, k(-0.5), k(-0.2), 0, k(0.4), (z, y) => {
    const base = top(z) - VS;
    const f = (z + k(0.5)) / k(0.28);
    if (f < 0 || f > 1 || y < base) return null;
    return y - base < k(0.075) * Math.sin(f * Math.PI) ? (y - base > k(0.06) * Math.sin(f * Math.PI) ? 0xc8b8a8 : back) : null;
  });
  midFin(P.t1, k(-0.52), k(-0.28), k(-0.35), 0, (z, y) => {
    const base = bot(z) + VS;
    const f = (z + k(0.52)) / k(0.22);
    if (f < 0 || f > 1 || y > base) return null;
    return base - y < k(0.06) * Math.sin(f * Math.PI) ? 0x9a8a7e : null;
  });
  for (const sd of [1, -1]) {
    const pz = k(-0.05);
    sheet(P.body, [sd * B.w(tAt(B, pz)) * 0.55, bot(pz) + VS, pz], [0, 0, k(-0.06)], [sd * k(0.03), k(-0.04), k(-0.02)], (p) => 1 - p * 0.5, () => 0xa8968a, 2);
    const nm = sd > 0 ? 'fin_l' : 'fin_r';
    const fz = k(0.3), fy = k(-0.08), fx = sd * B.w(tAt(B, fz)) * 0.85;
    const f = rb.pm(nm, 'body', [fx, fy, fz]);
    sheet(f, [fx, fy, fz], [sd * k(0.01), k(-0.03), k(-0.03)], [sd * k(0.06), k(-0.03), k(-0.07)], (p) => 1 - p * 0.3, (p, q) => (q > 0.85 ? 0xd8ccc0 : 0x9a8a7e), 2);
  }
  // six barbels: maxillary (long, from the lip corners) on the head, two pairs of mandibular on the jaw
  for (const sd of [1, -1]) {
    const nm = sd > 0 ? 'barbel_l' : 'barbel_r';
    const c0: M3 = [sd * k(0.09), k(-0.02), k(0.5)];
    const bb = rb.pm(nm, 'head', c0);
    tube(bb, [c0, [sd * k(0.17), k(-0.06), k(0.46)], [sd * k(0.25), k(-0.12), k(0.38)], [sd * k(0.28), k(-0.18), k(0.3)]], (t) => k(0.012) * (1 - t * 0.7), 0xd8c8b8);
    for (const [ox, len] of [[0.03, 0.14], [0.065, 0.18]] as [number, number][]) {
      const j0: M3 = [sd * k(ox), k(-0.09), k(0.5)];
      tube(P.jaw, [j0, [sd * k(ox + 0.03), k(-0.15), k(0.5 - len * 0.3)], [sd * k(ox + 0.05), k(-0.2), k(0.5 - len * 0.7)]], (t) => k(0.009) * (1 - t * 0.6), 0xe0d4c4);
    }
  }
  // fleshy lips
  for (let z = k(0.47); z <= k(0.55); z += VS) for (let x = -B.w(tAt(B, z)) * 0.8; x <= B.w(tAt(B, z)) * 0.8; x += VS) P.jaw.dot([x, mouth(z) - VS * 0.5, z], 0x6a3a38);
  for (const sd of [1, -1]) fishEye(rb, sd > 0 ? 'eye_l' : 'eye_r', 'head', [sd * k(0.07), top(k(0.44)) - k(0.025), k(0.44)], k(0.016), sd, 0x9a8a50, { ring: 0x3a3020 });
  realFinish(rb, 0.6, true);
  rb.sockM('mouth', 'jaw', [0, k(-0.04), k(0.55)]);
  return rb.build({ height: k(0.36), radius: k(0.18), length: k(1.38), kind: 'fish' });
}

// ============================================================================ Fahaka puffer
export const PUFFER_SPINES = 14;
export function pufferRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const K = A ? 1.35 : 1;
  const k = (m: number) => m * K;
  const VS = 1 / 72;
  const rb = new RBm(A ? 'nile_puffer_alpha' : 'nile_puffer', VS);
  const B: Body = {
    z0: k(-0.2),
    z1: k(0.27),
    h: curve([[0, k(0.04)], [0.18, k(0.07)], [0.42, k(0.12)], [0.62, k(0.13)], [0.8, k(0.12)], [0.93, k(0.085)], [1, k(0.03)]]),
    w: curve([[0, k(0.03)], [0.3, k(0.08)], [0.6, k(0.12)], [0.8, k(0.115)], [0.94, k(0.08)], [1, k(0.03)]]),
    y: curve([[0, k(0.02)], [0.6, 0], [1, k(-0.01)]]),
    ex: 2,
    keel: 0.05,
  };
  const back = A ? 0x5a5424 : 0x7a7430, stripeC = 0x2a2a14, flank = A ? 0xb8a040 : 0xd8c060, belly = 0xf4f0dc, orange = 0xe88a2a;
  const mouth = (z: number) => k(-0.02) + (z - k(0.22)) * 0.2;
  const paint = (q: Q): number => {
    let c = q.v > 0.25 ? back : q.v > -0.35 ? flank : belly;
    // dark stripes running along the flanks and back, a net on the back
    if (q.v > -0.4) {
      const st = Math.sin((q.v + Math.sin(q.z * 18 / K) * 0.08) * 22);
      if (st > 0.55) c = mix(stripeC, c, 0.2);
    }
    if (q.v > 0.45 && noise.n3(q.i * 0.35, q.j * 0.35, q.k * 0.35) > 0.25) c = mix(c, stripeC, 0.6);
    if (q.t > 0.82 && q.z > k(0.22) && Math.abs(q.y - mouth(q.z)) < VS) c = 0x3a3020;
    return c;
  };
  const P = buildBody(rb, B, { zA: k(-0.15), zB: k(-0.07), zH: k(0.17), zJ: k(0.22), mouth, hinge: [0, k(-0.02), k(0.22)] }, paint);
  const top = (z: number) => B.y(tAt(B, z)) + B.h(tAt(B, z));
  const bot = (z: number) => B.y(tAt(B, z)) - B.h(tAt(B, z));
  // the beak: four fused white plates
  for (const [yy, sg] of [[k(-0.012), 1], [k(-0.028), -1]] as [number, number][]) ell(sg > 0 ? P.head : P.jaw, [0, yy, k(0.265)], [k(0.035), k(0.012), k(0.014)], 0xf4f0e4);
  midFin(P.t2, k(-0.3), k(-0.19), k(-0.12), k(0.12), (z, y) => {
    const d = k(-0.2) - z;
    if (d < 0) return null;
    const r = Math.hypot(d / k(0.1), (y - k(0.02)) / k(0.085));
    if (r > 1) return null;
    return r > 0.82 ? orange : rays(z, y, k(-0.2), k(0.02), 7) < 0.3 ? 0x5a5424 : 0x8a8438;
  });
  midFin(P.t1, k(-0.15), k(-0.05), 0, k(0.25), (z, y) => {
    const base = top(z) - VS;
    const f = (z + k(0.15)) / k(0.09);
    if (f < 0 || f > 1 || y < base) return null;
    return y - base < k(0.05) * Math.sin(f * Math.PI * 0.9 + 0.2) ? (y - base > k(0.035) ? orange : 0x8a8438) : null;
  });
  midFin(P.t1, k(-0.15), k(-0.05), k(-0.25), 0, (z, y) => {
    const base = bot(z) + VS;
    const f = (z + k(0.15)) / k(0.09);
    if (f < 0 || f > 1 || y > base) return null;
    return base - y < k(0.045) * Math.sin(f * Math.PI * 0.9 + 0.2) ? orange : null;
  });
  for (const sd of [1, -1]) {
    const nm = sd > 0 ? 'fin_l' : 'fin_r';
    const fz = k(0.12), fy = 0, fx = sd * B.w(tAt(B, fz)) * 0.95;
    const f = rb.pm(nm, 'body', [fx, fy, fz]);
    sheet(f, [fx, fy - k(0.03), fz], [0, k(0.06), 0], [sd * k(0.04), 0, k(-0.04)], () => 1, (p, q) => (q > 0.85 ? orange : 0xb8a848), 1);
  }
  // spine bundles: each a part lying flat back along the skin; the fauna stands them up (rotate x) as it inflates
  const spineAng: number[] = [];
  for (let n = 0; n < PUFFER_SPINES; n++) {
    const ring = n % 7, row = Math.floor(n / 7);
    const ang = (ring / 7) * Math.PI * 2 + row * 0.45;
    spineAng.push(ang);
    const z = k(row === 0 ? 0.07 : -0.05);
    const t = tAt(B, z);
    const p0: M3 = [Math.cos(ang) * B.w(t) * 0.95, B.y(t) + Math.sin(ang) * B.h(t) * 0.95, z];
    const sp = rb.pm('sp' + (n + 1), 'body', p0);
    for (let s = 0; s < 3; s++) {
      const off = (s - 1) * 0.35;
      const dx = Math.cos(ang + off) * 0.35, dy = Math.sin(ang + off) * 0.35;
      fang(sp, [p0[0] + dx * VS * 2, p0[1] + dy * VS * 2, p0[2] + (s - 1) * VS * 1.5], [dx, dy, -1], k(0.05), VS * 0.7, s === 1 ? 0xf0e8c8 : 0xd8c890);
    }
  }
  for (const sd of [1, -1]) fishEye(rb, sd > 0 ? 'eye_l' : 'eye_r', 'head', [sd * k(0.065), top(k(0.2)) - k(0.022), k(0.2)], k(0.024), sd, 0x6ab048, { ring: 0xd8a020 });
  realFinish(rb, 0.6, false);
  rb.sockM('mouth', 'jaw', [0, k(-0.02), k(0.27)]);
  return rb.build({ height: k(0.28), radius: k(0.13), length: k(0.58), kind: 'fish', spines: PUFFER_SPINES, spineAng });
}
