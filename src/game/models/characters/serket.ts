// Serket's avatar: the Scorpion Goddess in her great shape (the Codex entry in Thoth's Hall, her scenes).
// SDF sculpt on the critter kit (enemies/critterKit.ts, enemies/sdf.ts) at her true size: about 5.4 m
// from the chela tips to the arch of the tail, 2.6 m to the top of the tail.
//  - Prosoma: a domed, trapezoid carapace with an anterior notch and a gold-inlaid margin; a raised ocular
//    tubercle of deep jade carrying the two median eyes (eye_l / eye_r, which also carry the three
//    lateral eyes of their side) between gold superciliary keels; a winged sun inlaid in gold across the
//    front; paired chelicerae with gold-tipped fingers under the notch.
//  - Crown: lyre horns of deep jade ringed in gold rise from a gold diadem and cradle a sun disc (a
//    beaded rim, engraved rays, a carnelian boss; hammered on the back).
//  - Mesosoma: seven shingled tergites, each with a gold trailing band, paired granular keels and a gold
//    cartouche of engraved hieroglyphs on deep jade; luminous jade seams between the plates.
//  - Metasoma: five keeled segments (granule rows on the carinae, a gold-ruled dorsal stripe with gold
//    chevrons running to the sting, engraved gold rings and luminous collars at the joints); the telson
//    (stinger) is a ringed vesicle with a curved gold aculeus.
//  - Pedipalps (arm_*): trochanter, femur and patella, a swollen keeled manus with the fixed finger; the
//    movable finger is pincer_* (hinged on the outer side, opening outward about Y). Gold denticle rows.
//  - Eight walking legs (leg_*): coxa, trochanter, femur, patella, tibia, basitarsus and tarsus, gold
//    articulation rings, tibial spurs and two tarsal claws.
// Rig (scorpion convention): body > tail1..tail5 > stinger; body > arm_l/arm_r > pincer_l/pincer_r;
// body > leg_l1..4 / leg_r1..4; body > eye_l / eye_r. Sockets: stinger_tip, mask, crown.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, boxOf, tubeF, torusF, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, capF, ellF, smin, smax, clamp, frac, tone, shd, lit, onR, add, sub, mul, nrm, dot, cross, faceUV, striae, punct, glyphBand, hammer, boxAround, METAL } from '../enemies/sdf';

const VS = 1 / 32; // body: carapace, crown, mesosoma
const TVS = 1 / 28; // metasoma and telson
const AVS = 1 / 27; // pedipalps
const LVS = 1 / 23; // walking legs
const EVS = 1 / 64; // eyes
const BY = 0.8; // body axis height (m)

const JADE = R5(0x78d0bc, 0x5fbfa8, 0x4fae9a, 0x3a8a78, 0x22584c);
const DJ = R5(0x4a9a86, 0x32806e, 0x23645a, 0x174a40, 0x0c2c26); // deep jade: tubercle, horns, fingers, underside
const GOLD = R5(0xfff2b0, 0xffe07a, 0xf2c443, 0xc9952a, 0x8a5e14);
const CARN = R5(0xffa080, 0xe8644a, 0xc0442f, 0x963222, 0x6a2014);
const SEAM = 0x8ff0d2; // luminous jade between plates and at the joints
const IRIS: Iris = { lt: 0xffe9a0, base: 0xf2b640, dk: 0x0a1c18, pupil: 0x040c0a };
const LAT: Iris = { lt: 0x7adcc4, base: 0x1e5046, dk: 0x0a1c18, pupil: 0x040c0a };

const FL = (c: number) => (onR(GOLD, c) ? METAL : onR(CARN, c) ? METAL | VF.EMISSIVE : c === SEAM ? VF.SOLID | VF.EMISSIVE : 0);
const gold = (n: V) => tone(GOLD, n, 0.1);
const mod = (a: number, p: number) => ((a % p) + p) % p;
/** engraved gold: a cut every `p` voxels along a */
const goldTick = (n: V, a: number, vs: number, p = 3) => (mod(Math.floor(a / vs), p) === 0 ? shd(GOLD, gold(n)) : gold(n));
/** polished jade chitin: plane tones, lit granules on a staggered grid where it faces up, punctate striae on the walls */
function jade(R: Ramp, x: number, y: number, z: number, n: V, vs: number): number {
  const c = tone(R, n, -0.06);
  const [a, b] = faceUV(x, y, z, n);
  if (n[1] > 0.55) return punct(a + vs, b + vs * 2, vs, 6) ? lit(R, c) : c;
  return striae(a, b, vs, 6, 3) ? shd(R, c) : c;
}
/** a domed plate: a superellipse plan (exponent n, half extents rx, rz) under an elliptic dome of height ry */
function plate(x: number, y: number, z: number, cy: number, cz: number, rx: number, ry: number, rz: number, n: number) {
  const P = Math.pow(Math.pow(Math.abs(x) / rx, n) + Math.pow(Math.abs(z - cz) / rz, n), 2 / n);
  const Y = (y - cy) / ry;
  return (Math.sqrt(P + Y * Y) - 1) * Math.min(rx, ry, rz);
}
/** where f's surface crosses +x at (y, z) */
function surfX(f: F, y: number, z: number) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) / 2;
    if (f(m, y, z) <= 0) lo = m;
    else hi = m;
  }
  return lo;
}
/** a frame along a -> b: [along (m), arc round the axis (m) from the dorsal line] */
function segFrame(a: V, b: V) {
  const u = nrm(sub(b, a));
  const side = nrm(cross(u, Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const up = cross(side, u);
  return {
    L: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
    at(p: V, r: number): [number, number] {
      const d = sub(p, a), t = dot(d, u), q = sub(d, mul(u, t));
      return [t, Math.atan2(dot(q, side), dot(q, up)) * r];
    },
  };
}

export function serketAvatarRig(): RigSpec {
  const cb = new CB('serket_avatar', VS);
  cb.p('body', undefined, [0, BY, 0]);

  // ================================================================ prosoma: carapace and ocular tubercle
  const taper = (z: number) => 1 - 0.3 * clamp((z - 0.7) / 0.62, 0, 1);
  const TUB: V = [0, BY + 0.23, 1.0];
  const tubE = ellF(TUB, [0.14, 0.09, 0.15]);
  const notchE = ellF([0, BY, 1.37], [0.11, 0.4, 0.1]);
  const caraF: F = (x, y, z) => {
    const k = taper(z);
    let d = plate(x / k, y, z, BY - 0.06, 0.86, 0.56, 0.33, 0.48, 3.2) * k;
    d = smax(d, BY - 0.13 - y, 0.03);
    d = smax(d, -notchE(x, y, z), 0.03);
    return smin(d, tubE(x, y, z), 0.07);
  };
  /** the winged sun inlaid over the front of the carapace: 0 none, 1 gold, 2 an engraved line */
  const wing = (ax: number, z: number) => {
    if (ax < 0.12 || ax > 0.5) return 0;
    const u = (ax - 0.12) / 0.38;
    const zc = 1.06 - 0.16 * u - 0.04 * u * u, hw = 0.1 * (1 - 0.55 * u);
    const dz = z - zc;
    if (Math.abs(dz) > hw) return 0;
    if (Math.abs(dz) > hw - VS || ax > 0.5 - VS) return 2;
    const v = dz / hw;
    if (Math.abs(dz - 0.3 * hw) < VS * 0.5) return 2;
    if (v > 0.3) return mod(Math.floor(ax / VS) + (v > 0.65 ? 1 : 0), 3) === 0 ? 2 : 1; // coverts
    return mod(Math.floor(ax / VS), 3) === 0 ? 2 : 1; // long flight feathers hanging back
  };

  // ================================================================ mesosoma: seven shingled tergites
  const PL = 0.31, Z0 = 0.42, RZ = (PL + 0.05) / 2;
  const HW = [0.56, 0.59, 0.61, 0.61, 0.58, 0.51, 0.4], HH = [0.33, 0.34, 0.34, 0.33, 0.32, 0.3, 0.27];
  const plates: F[] = HW.map((hw, t) => {
    const zc = Z0 - t * PL - RZ;
    return (x, y, z) => {
      const back = clamp((zc - z) / RZ, -1, 1);
      const rx = hw * (t === 6 ? 1 - 0.42 * (back + 1) * 0.5 : 1);
      return plate(x, y, z, BY - 0.1 + 0.025 * back, zc, rx, HH[t], RZ, 3);
    };
  });
  const mesoF: F = (x, y, z) => {
    let d = 9;
    for (let t = 0; t < 7; t++) {
      const dz = Math.abs(z - (Z0 - t * PL - RZ)) - RZ - 0.005;
      d = Math.min(d, dz > 0.12 ? dz : plates[t](x, y, z));
    }
    return smax(d, BY - 0.17 - y, 0.03);
  };

  // ================================================================ chelicerae
  const chel: F[] = [], chelTip: F[] = [];
  for (const s of [1, -1]) {
    chel.push(ellF([s * 0.07, BY - 0.05, 1.3], [0.075, 0.07, 0.11]));
    chelTip.push(capF([s * 0.045, BY - 0.07, 1.4], [s * 0.015, BY - 0.085, 1.5], 0.03, 0.012));
    chelTip.push(capF([s * 0.1, BY - 0.05, 1.4], [s * 0.04, BY - 0.075, 1.52], 0.032, 0.012));
  }

  // ================================================================ crown: diadem, lyre horns, sun disc
  const D: V = [0, BY + 0.72, 0.74], DR = 0.31;
  const discF: F = (x, y, z) => {
    const r = Math.hypot(x, y - D[1]);
    return Math.max(r - DR, Math.abs(z - D[2]) - (0.03 + 0.04 * (1 - Math.min(1, (r / DR) ** 2))));
  };
  const rimF = torusF(D, [0, 0, 1], DR - 0.012, 0.038);
  const bossF = ellF([0, D[1], D[2] + 0.055], [0.078, 0.078, 0.045]);
  const neckA = capF([0, BY + 0.16, 0.76], [0, D[1] - DR + 0.02, D[2]], 0.075, 0.05);
  const cupE = ellF([0, D[1] - DR + 0.01, D[2]], [0.11, 0.045, 0.08]);
  const neckF: F = (x, y, z) => smin(neckA(x, y, z), cupE(x, y, z), 0.03);
  const horns = [1, -1].map((s) => tubeF([[s * 0.13, BY + 0.2, 0.78], [s * 0.3, BY + 0.34, 0.79], [s * 0.42, BY + 0.6, 0.77], [s * 0.4, BY + 0.88, 0.75], [s * 0.27, BY + 1.06, 0.76], [s * 0.17, BY + 1.12, 0.8]], 0.095, 0.02));
  const diadem: F = (x, y, z) => Math.max(caraF(x, y, z) - 0.022, Math.abs(z - 0.76) - 0.045, BY - 0.03 - y);
  const inCrown = (y: number, z: number) => y > BY - 0.1 && z > 0.5 && z < 1.0;
  const crownF: F = (x, y, z) => Math.min(discF(x, y, z), rimF(x, y, z), bossF(x, y, z), neckF(x, y, z), horns[0].f(x, y, z), horns[1].f(x, y, z), diadem(x, y, z));

  const bodyF: F = (x, y, z) => {
    let d = smin(caraF(x, y, z), mesoF(x, y, z), 0.03);
    for (const c of chel) d = smin(d, c(x, y, z), 0.03);
    for (const c of chelTip) d = Math.min(d, c(x, y, z));
    if (inCrown(y, z)) d = Math.min(d, crownF(x, y, z));
    return d;
  };
  const E = 0.006;
  cb.rast('body', [[-0.75, BY - 0.25, -1.75], [0.75, BY + 1.12, 1.6]], bodyF, (x, y, z, n) => {
    const ax = Math.abs(x);
    // ---- crown
    if (inCrown(y, z)) {
      if (bossF(x, y, z) < E) return Math.hypot(x, y - D[1]) < 0.03 ? CARN.hi : tone(CARN, n, 0.1);
      if (rimF(x, y, z) < E) return frac((Math.atan2(y - D[1], x) / (Math.PI * 2)) * 24) < 0.5 ? GOLD.lt : shd(GOLD, gold(n));
      if (discF(x, y, z) < E) {
        if (n[2] < -0.5) return hammer(GOLD, gold(n), x, y, z, n, VS * 3);
        if (n[2] < 0.5) return gold(n);
        const r = Math.hypot(x, y - D[1]);
        if (Math.abs(r - 0.14) < VS * 0.6 || Math.abs(r - 0.265) < VS * 0.6) return GOLD.sh; // engraved rings
        if (r < 0.14 || r > 0.265) return gold(n);
        const ray = Math.abs(frac((Math.atan2(y - D[1], x) / (Math.PI * 2)) * 16) - 0.5) * ((Math.PI * 2 * r) / 16);
        return ray < VS * 0.55 ? GOLD.sh : ray > ((Math.PI * 2 * r) / 16) * 0.5 - VS * 0.6 ? GOLD.hi : GOLD.base; // engraved rays, lit between
      }
      for (const h of horns)
        if (h.f(x, y, z) < E) {
          const [t, sl] = h.at(x, y, z);
          if (t > 0.86) return gold(n);
          return frac(sl / (VS * 5)) < 0.2 ? shd(GOLD, gold(n)) : tone(DJ, n, 0.12);
        }
      if (neckF(x, y, z) < E) return goldTick(n, y, VS, 3);
      if (diadem(x, y, z) < E && caraF(x, y, z) > 0.004) return Math.abs(z - 0.76) > 0.045 - VS ? GOLD.sh : goldTick(n, x, VS, 3);
    }
    // ---- chelicerae
    for (const c of chelTip) if (c(x, y, z) < E) return z > 1.46 ? gold(n) : tone(DJ, n, 0.08);
    const dc = caraF(x, y, z), dm = mesoF(x, y, z);
    if (z > 1.2 && dc > 0.004 && dm > 0.004) return jade(DJ, x, y, z, n, VS);
    // ---- carapace
    if (z > Z0 - 0.04 && dc <= dm + 0.01) {
      if (n[1] < -0.55) return jade(DJ, x, y, z, n, VS); // sternum
      if (y < BY - 0.05) return goldTick(n, faceUV(x, y, z, n)[0], VS, 3); // gold margin
      if (tubE(x, y, z) < 0.012) return Math.abs(ax - 0.03) < VS * 0.6 && n[1] > 0.3 ? gold(n) : tone(DJ, n, 0.08);
      if (n[1] > 0.15) {
        const w = wing(ax, z);
        if (w) return w === 1 ? gold(n) : shd(GOLD, gold(n));
      }
      if (ax < VS * 0.6 && z < 0.86) return shd(JADE, shd(JADE, tone(JADE, n))); // median furrow
      return jade(JADE, x, y, z, n, VS);
    }
    // ---- mesosoma
    const t = clamp(Math.floor((Z0 - 0.04 - z) / PL), 0, 6);
    const row = Math.floor((z - (Z0 - 0.04 - (t + 1) * PL)) / VS);
    if (n[1] < -0.55 || y < BY - 0.15) return row <= 1 ? DJ.sh : jade(DJ, x, y, z, n, VS); // sternites
    if (y < BY - 0.09 && Math.abs(n[1]) < 0.6) return mod(Math.floor(z / VS), 3) === 0 ? DJ.dk : tone(DJ, n, 0.1); // pleural folds
    if (row <= 1) return row === 0 ? gold(n) : goldTick(n, x, VS, 3); // gold trailing band
    if (row >= 10) return SEAM;
    const half = t <= 4 ? 10 : t === 5 ? 7 : 0;
    if (half && n[1] > 0.3) {
      const i = Math.floor(x / VS), X = Math.abs(i + 0.5), V0 = row - 1;
      if (X <= half - 0.5 && V0 >= 0 && V0 <= 8) {
        const edge = X === half - 0.5, rule = V0 === 0 || V0 === 8;
        if (edge && rule) return jade(JADE, x, y, z, n, VS); // the cartouche's rounded corners
        if (edge || rule) return gold(n);
        const U = i + half - 1;
        return U >= 0 && U <= (half === 10 ? 16 : 10) && glyphBand((U + 0.5) * VS, (V0 + 0.5) * VS, VS, t * 3 + 1) ? gold(n) : tone(DJ, n, 0.1);
      }
    }
    const kx = HW[t] * 0.7;
    if ((Math.abs(ax - kx) < VS * 0.7 || (!half && ax < VS * 0.6)) && n[1] > 0.2) return row % 3 === 2 ? JADE.hi : lit(JADE, tone(JADE, n, 0.04)); // granular keels
    return jade(JADE, x, y, z, n, VS);
  }, FL);

  // ================================================================ metasoma: five keeled segments
  const TH = [35, 68, 100, 130, 160].map((d) => (d * Math.PI) / 180);
  const TL = [0.4, 0.43, 0.45, 0.48, 0.52], TW = [0.205, 0.195, 0.19, 0.185, 0.18], THH = [0.185, 0.18, 0.175, 0.17, 0.165];
  const P: V[] = [[0, BY + 0.02, Z0 - 0.04 - 7 * PL + 0.12]];
  for (let i = 0; i < 5; i++) P.push(add(P[i], mul([0, Math.sin(TH[i]), -Math.cos(TH[i])], TL[i])));
  const prof = (u: number) => (u < 0.12 ? 0.74 + 0.26 * (u / 0.12) : u > 0.9 ? 1.03 : 1 + 0.06 * Math.sin((Math.PI * (u - 0.12)) / 0.78));
  const KEELS = [0.55, -0.05, -0.7];
  let parent = 'body';
  for (let i = 0; i < 5; i++) {
    const nm = 'tail' + (i + 1), a = P[i], L = TL[i];
    const d: V = [0, Math.sin(TH[i]), -Math.cos(TH[i])], up: V = [0, Math.cos(TH[i]), Math.sin(TH[i])];
    const wh = (u: number): [number, number] => {
      const k = prof(clamp(u, 0, 1)) * (1 - 0.06 * u);
      return [TW[i] * k, THH[i] * k];
    };
    const loc = (x: number, y: number, z: number): V => {
      const p = sub([x, y, z], a);
      return [dot(p, d), x, dot(p, up)];
    };
    const f: F = (x, y, z) => {
      const [t, u, v] = loc(x, y, z);
      const [w, h] = wh(t / L);
      const q = Math.pow(Math.pow(Math.abs(u) / w, 2.6) + Math.pow(Math.abs(v) / h, 2.6), 1 / 2.6);
      const ds = (q - 1) * Math.min(w, h), e = Math.max(-t, t - L);
      return Math.hypot(Math.max(ds, 0), Math.max(e, 0)) + Math.min(Math.max(ds, e), 0);
    };
    cb.p(nm, parent, a, TVS);
    cb.rast(nm, boxOf([a, P[i + 1]], 0.26), f, (x, y, z, n) => {
      const [t, u, v] = loc(x, y, z), tt = t / L;
      if (tt < 0.1) return SEAM;
      if (tt > 0.9) return goldTick(n, Math.atan2(v, u) * 0.17, TVS, 2);
      const [w, h] = wh(tt);
      const phi = Math.atan2(v / h, Math.abs(u) / w), r = (w + h) * 0.5;
      const c = tone(JADE, n, -0.06);
      if (phi > 1.08) {
        if (phi < 1.2) return gold(n);
        return frac((t + Math.abs(u) * 1.2) / (TVS * 5)) < 0.3 ? gold(n) : tone(DJ, n, 0.08); // chevrons to the sting
      }
      for (const k of KEELS) if (Math.abs(phi - k) * r < TVS * 0.6) return mod(Math.floor(t / TVS), 2) === 0 ? JADE.hi : lit(JADE, c);
      if (phi < -1.1) return tone(DJ, n, 0.1);
      return punct(phi * r, t, TVS, 4) ? shd(JADE, c) : c;
    }, FL);
    parent = nm;
  }

  // ================================================================ telson: ringed vesicle and gold aculeus
  const dir = (deg: number): V => [0, Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
  const dS = dir(195), uS: V = [0, Math.cos((195 * Math.PI) / 180), Math.sin((195 * Math.PI) / 180)];
  const VC = add(P[5], mul(dS, 0.2));
  const A0 = add(VC, mul(dS, 0.17)), A1 = add(A0, mul(dir(215), 0.12)), A2 = add(A1, mul(dir(240), 0.12)), A3 = add(A2, mul(dir(262), 0.1));
  const acul = tubeF([A0, A1, A2, A3], 0.075, 0.008);
  const vloc = (x: number, y: number, z: number): V => {
    const p = sub([x, y, z], VC);
    return [x, dot(p, uS), dot(p, dS)];
  };
  const vesF: F = (x, y, z) => {
    const [a, b, c] = vloc(x, y, z);
    const rc = c > 0 ? 0.22 : 0.17;
    return (Math.hypot(a / 0.165, b / 0.15, c / rc) - 1) * 0.15;
  };
  const collar = capF(P[5], VC, 0.1, 0.12);
  cb.p('stinger', 'tail5', P[5], TVS);
  cb.rast('stinger', boxOf([P[5], VC, A3], 0.26), (x, y, z) => Math.min(smin(vesF(x, y, z), collar(x, y, z), 0.04), acul.f(x, y, z)), (x, y, z, n) => {
    if (acul.f(x, y, z) < E && vesF(x, y, z) > 0) {
      const [t] = acul.at(x, y, z);
      return t > 0.82 ? GOLD.dk : t > 0.6 ? shd(GOLD, gold(n)) : gold(n);
    }
    if (vesF(x, y, z) > 0.004) return SEAM;
    const [, b, c] = vloc(x, y, z);
    for (const k of [-0.08, 0.02, 0.11]) if (Math.abs(c - k) < TVS * 0.6) return gold(n);
    if (b < -0.05) return tone(DJ, n, 0.1);
    return jade(JADE, x, y, z, n, TVS);
  }, FL);

  // ================================================================ limbs: segments, gold rings, keels
  const limb = (part: string, J: V[], Rr: number[], vs: number, o: { dark?: number; extra?: F[] } = {}) => {
    const segs = J.slice(0, -1).map((a, i) => ({ f: capF(a, J[i + 1], Rr[i], Rr[i + 1]), fr: segFrame(a, J[i + 1]) }));
    const knobs = J.slice(1, -1).map((c, i) => ellF(c, [Rr[i + 1] * 1.1, Rr[i + 1] * 1.1, Rr[i + 1] * 1.1]));
    const extra = o.extra ?? [];
    const f: F = (x, y, z) => {
      let d = 9;
      for (const s of segs) d = smin(d, s.f(x, y, z), 0.012);
      for (const k of knobs) d = Math.min(d, k(x, y, z));
      for (const e of extra) d = Math.min(d, e(x, y, z));
      return Math.max(d, -y);
    };
    cb.rast(part, boxOf(J, 0.14), f, (x, y, z, n) => {
      for (const e of extra) if (e(x, y, z) < 0.004) return gold(n);
      let bi = 0, bd = 9;
      for (let i = 0; i < segs.length; i++) {
        const d = segs[i].f(x, y, z);
        if (d < bd) (bd = d), (bi = i);
      }
      const r = (Rr[bi] + Rr[bi + 1]) * 0.5;
      const [t, arc] = segs[bi].fr.at([x, y, z], r);
      const L = segs[bi].fr.L;
      const R = bi >= (o.dark ?? 99) ? DJ : JADE;
      const c = tone(R, n, -0.02);
      if (bi > 0 && t < 0.02) return DJ.dk; // joint membrane
      if (bi > 0 && t > L - 0.035) return mod(Math.floor(arc / vs), 2) ? shd(GOLD, gold(n)) : gold(n); // gold articulation ring
      if (Math.abs(arc) < vs * 0.7) return mod(Math.floor(t / vs), 3) === 0 ? R.hi : lit(R, c); // dorsal keel
      return c;
    }, FL);
  };

  // ================================================================ pedipalps and chelae
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'l' : 'r', arm = 'arm_' + sd, pin = 'pincer_' + sd;
    const A: V[] = [[s * 0.26, BY - 0.07, 1.2], [s * 0.42, BY - 0.01, 1.34], [s * 0.78, BY + 0.2, 1.48], [s * 0.9, BY + 0.18, 1.94]];
    cb.p(arm, 'body', A[0], AVS);
    limb(arm, A, [0.09, 0.1, 0.115, 0.135], AVS);
    const M: V = [s * 0.93, BY + 0.14, 2.3];
    const manE = ellF(M, [0.29, 0.24, 0.41]), lobeE = ellF([s * 1.02, BY + 0.14, 2.36], [0.2, 0.2, 0.33]), wristC = capF(A[3], M, 0.13, 0.2);
    const fixed = tubeF([[s * 0.86, BY + 0.13, 2.52], [s * 0.8, BY + 0.12, 2.8], [s * 0.8, BY + 0.11, 3.02], [s * 0.87, BY + 0.1, 3.15]], 0.095, 0.022);
    const H: V = [s * 1.04, BY + 0.13, 2.57];
    const mov = tubeF([H, [s * 1.07, BY + 0.13, 2.8], [s * 1.01, BY + 0.12, 3.02], [s * 0.91, BY + 0.11, 3.17]], 0.1, 0.022);
    /** denticles: a row of gold teeth down a finger's cutting edge, facing sx */
    const dents = (tb: ReturnType<typeof tubeF>, r0: number, sx: number) => {
      const out: F[] = [];
      for (let k = 4; k < 20; k += 2) {
        const p = tb.pts[k], r = r0 + (0.02 - r0) * (k / 23);
        out.push(ellF(add(p, [sx * r * 0.85, 0, 0]), [0.024, 0.022, 0.024]));
      }
      return out;
    };
    const dF = dents(fixed, 0.095, s), dM = dents(mov, 0.1, -s);
    const chelaF: F = (x, y, z) => {
      let d = smin(smin(manE(x, y, z), lobeE(x, y, z), 0.08), wristC(x, y, z), 0.06);
      d = smin(d, fixed.f(x, y, z), 0.05);
      for (const e of dF) d = Math.min(d, e(x, y, z));
      return d;
    };
    const finger = (tb: ReturnType<typeof tubeF>, x: number, y: number, z: number, n: V) => {
      const [t] = tb.at(x, y, z);
      if (t > 0.74) return gold(n);
      return mod(Math.floor(z / AVS), 4) === 0 ? shd(DJ, tone(DJ, n, 0.08)) : tone(DJ, n, 0.08);
    };
    cb.rast(arm, [[s > 0 ? 0.55 : -1.3, BY - 0.15, 1.8], [s > 0 ? 1.3 : -0.55, BY + 0.45, 3.25]], chelaF, (x, y, z, n) => {
      for (const e of dF) if (e(x, y, z) < 0.004) return gold(n);
      if (z > 2.5 && fixed.f(x, y, z) < 0.004 && smin(manE(x, y, z), lobeE(x, y, z), 0.08) > 0.004) return finger(fixed, x, y, z, n);
      if (z < 2.06 && z > 1.98) return goldTick(n, Math.atan2(y - M[1], x - M[0]) * 0.2, AVS, 2); // the wrist band
      const c = tone(JADE, n, -0.06);
      const ang = Math.atan2(y - M[1], (x - M[0]) * s);
      if (ang < -1.25 && ang > -2.0) return tone(DJ, n, 0.1);
      for (const k of [0.3, 1.25, 2.3, -0.55])
        if (Math.abs(ang - k) * 0.22 < AVS * 0.65) {
          const g = mod(Math.floor(z / AVS), 2) === 0;
          return k === 1.25 ? (g ? GOLD.lt : gold(n)) : g ? JADE.hi : lit(JADE, c);
        }
      return punct(ang * 0.22, z, AVS, 4) ? shd(JADE, c) : c;
    }, FL);
    cb.p(pin, arm, H, AVS);
    cb.rast(pin, boxOf([H, [s * 0.91, BY + 0.11, 3.17]], 0.14), (x, y, z) => {
      let d = mov.f(x, y, z);
      for (const e of dM) d = Math.min(d, e(x, y, z));
      return d;
    }, (x, y, z, n) => {
      for (const e of dM) if (e(x, y, z) < 0.004) return gold(n);
      return finger(mov, x, y, z, n);
    }, FL);
    if (s > 0) cb.sock('pincer_l_tip', pin, [0.91, BY + 0.11, 3.17]);
    else cb.sock('pincer_r_tip', pin, [-0.91, BY + 0.11, 3.17]);
  }

  // ================================================================ walking legs
  const LA = [0.62, 0.2, -0.22, -0.62], LR = [1.06, 1.15, 1.22, 1.3], LZ = [1.08, 0.88, 0.68, 0.48];
  for (const s of [1, -1])
    for (let i = 0; i < 4; i++) {
      const dx = Math.cos(LA[i]) * s, dz = Math.sin(LA[i]);
      const hip: V = [s * 0.85 * 0.56 * taper(LZ[i]), BY - 0.11, LZ[i]];
      const Q = (t: number, y: number): V => [hip[0] + dx * LR[i] * t, y, hip[2] + dz * LR[i] * t];
      const J = [hip, Q(0.08, BY - 0.1), Q(0.17, BY - 0.04), Q(0.44, BY + 0.26), Q(0.56, BY + 0.25), Q(0.8, 0.3), Q(0.93, 0.1), Q(1, 0.02)];
      const side: V = [-dz, 0, dx];
      const extra: F[] = [];
      for (const k of [-1, 1]) extra.push(capF(J[7], add(J[7], [dx * 0.04 + side[0] * k * 0.03, -0.012, dz * 0.04 + side[2] * k * 0.03]), 0.013, 0.005)); // tarsal claws
      for (const j of [5, 6]) extra.push(capF(add(J[j], [0, -0.03, 0]), add(J[j], [dx * 0.035, -0.095, dz * 0.035]), 0.013, 0.004)); // spurs
      const nm = `leg_${s > 0 ? 'l' : 'r'}${i + 1}`;
      cb.p(nm, 'body', hip, LVS);
      limb(nm, J, [0.09, 0.088, 0.086, 0.078, 0.072, 0.06, 0.045, 0.03], LVS, { dark: 6, extra });
    }

  // ================================================================ eyes: two median, three laterals a side
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    const C: V = [s * 0.075, BY + 0.292, 1.02], r = 0.058;
    cb.p(nm, 'body', C, EVS);
    cb.rast(nm, boxAround(C, r * 1.3), ellF(C, [r, r, r]), eyePaint(C, r, [s * 0.6, 0.5, 0.62], IRIS, { slit: true, pupil: 0.3, catchSide: 1 }), eyeFlags(IRIS));
    ([[BY + 0.0, 1.17, 0.028], [BY + 0.005, 1.11, 0.024], [BY - 0.005, 1.05, 0.021]] as const).forEach(([ly, lz, lr], k) => {
      const c: V = [s * (surfX(caraF, ly, lz) - lr * 0.3), ly, lz];
      cb.rast(nm, boxAround(c, lr * 1.3), ellF(c, [lr, lr, lr]), eyePaint(c, lr, [s, 0.15, 0.5 - k * 0.25], LAT, { pupil: 0, catchSide: 1 }), eyeFlags(LAT));
    });
  }

  // ================================================================ sockets, meta
  cb.sock('stinger_tip', 'stinger', A3);
  cb.sock('mask', 'body', [0, BY, 1.38]);
  cb.sock('crown', 'body', D);
  const height = cb.topY();
  return cb.build({ length: 3.2 - (Math.min(...P.map((q) => q[2])) - 0.2), height, radius: 2.2, spirit: true, palette: { main: JADE.base, light: JADE.lt, dark: JADE.dk, gold: GOLD.base } });
}
