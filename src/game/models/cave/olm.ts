// THE OLM, the blind cave mother (boss), sculpted to the art rules in models/CONTRACT.md with the SDF
// method of enemies/sethos.ts. True scale at 1/40 m: 5 m nose to tail, 1.65 m at the back, 2.5 m to the
// tips of her gill fans.
//
// A giant, ancient, gravid Proteus: a heavy translucent pale body (pink-white skin, the subsurface
// blush of blood where it runs thin, faint violet vessels showing through: a dorsolateral trunk vessel
// and a segmental vessel down every costal groove with twigs between, the rosy shadow of the organs
// and a cluster of yolky eggs through the swollen belly), costal grooves ringing the trunk, a lateral
// skin fold, wrinkles and pores everywhere, a dotted lateral line, old crescent bite scars. A wide,
// flat shovel head with an overhanging upper lip, sensory pores in rows over the snout, slit nostrils,
// vestigial eyes sunk as dark beads under a milky film of skin, gular folds under the throat and a
// wide mouth (ribbed palate, rows of small teeth, a dark gullet). Three pairs of big feathery
// blood-red gill fans, each a tapered stalk carrying rows of filaments in two rigged halves so the
// fan sways. Small four-fingered hands and five-toed feet with soft pads and creased joints; a
// laterally flattened tail with a scalloped, veined dorsal and ventral fin.
//
// Rig (faces +Z, origin on the ground under the chest):
//   body (root, chest) > head > jaw; head > gill_l1..3 > gill_tip_l1..3 (+ _r);
//   body > spine1 > spine2 > tail1 > tail2 > tail3 > tail4; body > leg_fl/_fr; spine2 > leg_bl/_br.
// meta.hit lists the hit spheres and meta.mouth the mouth in the head's frame (bosses/Olm.ts).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, VF, mix } from '../enemies/real/sculpt';
import type { Sc } from '../enemies/real/sculpt';
import { F, L3, Paint, Ramp, Un, V, add, capF, carve, cross, ellF, faceUV, facets, frac, grain, ihash, lerp, loft, mul, nrm, punct, rast, smax, smin, soft, sstep, sub, tone } from '../enemies/sdf';
import { along, bbox } from '../nile/sdfBoss';

const VS = 1 / 40;
const SKIN: Ramp = { hi: 0xfff5ef, lt: 0xfae4dc, base: 0xefcfc6, sh: 0xd9aea9, dk: 0xb28088 };
const PINK: Ramp = { hi: 0xffdcd6, lt: 0xf4b4b0, base: 0xe49498, sh: 0xc4707c, dk: 0x8e4c5a };
const GILL: Ramp = { hi: 0xff8484, lt: 0xe44452, base: 0xbe263a, sh: 0x88152b, dk: 0x500b19 };
const MOUTH = { wall: 0x9a3444, deep: 0x3a0e18, palate: 0xb8505e, tooth: 0xf2e8da };
const VEIN = 0x7e62a4, ORGAN = 0xe08a84, EGG = 0xf8dab4, EGGR = 0xd48a82, PIT = 0x6a5876, FILM = 0xead8de;
const FL = VF.SOLID | VF.SOFTAO;

const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function surfOut(f: F, from: V, dir: V, max = 2): V | null {
  for (let s = 0; s < max; s += VS * 0.5) {
    const p = add(from, mul(dir, s));
    if (f(p[0], p[1], p[2]) > 0) return p;
  }
  return null;
}
function crPt(pts: V[], g: number): V {
  const P = (k: number) => pts[Math.max(0, Math.min(pts.length - 1, k))];
  const k = Math.max(0, Math.min(pts.length - 2, Math.floor(g))), t = g - k;
  const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
  const cr = (j: number) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t);
  return [cr(0), cr(1), cr(2)];
}

// ---------------------------------------------------------------- the body profile: [z, spine height, half width, half height]
const PROF: [number, number, number, number][] = [
  [1.3, 1.28, 0.5, 0.42],
  [0.75, 1.12, 0.7, 0.52],
  [0.05, 1.02, 0.8, 0.58],
  [-0.65, 0.98, 0.76, 0.54],
  [-1.3, 0.9, 0.58, 0.46],
  [-1.85, 0.76, 0.3, 0.36],
  [-2.3, 0.62, 0.16, 0.24],
  [-2.68, 0.52, 0.04, 0.06],
];
const SP: V[] = PROF.map((r) => [0, r[1], r[0]]);
const TT: number[] = (() => {
  const c = [0];
  for (let i = 1; i < SP.length; i++) c.push(c[i - 1] + dist(SP[i], SP[i - 1]));
  return c.map((v) => v / c[c.length - 1]);
})();
const SL = (() => {
  let L = 0;
  for (let i = 1; i < SP.length; i++) L += dist(SP[i], SP[i - 1]);
  return L;
})();
const byT = (col: number) => (t: number) => {
  for (let i = 0; i < TT.length - 1; i++)
    if (t <= TT[i + 1]) {
      const k = (t - TT[i]) / (TT[i + 1] - TT[i]);
      return lerp(PROF[i][col], PROF[i + 1][col], k * k * (3 - 2 * k));
    }
  return PROF[PROF.length - 1][col];
};
const byZ = (col: number) => (z: number) => {
  if (z >= PROF[0][0]) return PROF[0][col];
  for (let i = 0; i < PROF.length - 1; i++)
    if (z >= PROF[i + 1][0]) {
      const k = (PROF[i][0] - z) / (PROF[i][0] - PROF[i + 1][0]);
      return lerp(PROF[i][col], PROF[i + 1][col], k * k * (3 - 2 * k));
    }
  return PROF[PROF.length - 1][col];
};
const Wt = byT(2), Ht = byT(3), Yz = byZ(1), Hz = byZ(3);
const spine = loft(SP, Wt, Ht, { n: 2.3, wedge: 0.14, N: 60 });
const belly = ellF([0, 0.6, -0.25], [0.8, 0.42, 1.0]);
const trunkF: F = (x, y, z) => {
  let d = spine.f(x, y, z);
  if (d < 0.08) {
    const [t, u, v] = spine.at(x, y, z);
    const H = Ht(t), W = Wt(t);
    const top = sstep(-0.65, -0.2, v / H);
    if (t > 0.1 && t < 0.68) {
      // costal grooves ring the trunk; a lateral skin fold runs down each flank
      const g = frac((t * SL) / 0.2), gw = Math.min(g, 1 - g) * 0.2;
      d += 0.02 * (1 - sstep(0, VS * 1.4, gw)) * top;
      d -= 0.022 * Math.exp(-(((v / H + 0.18) / 0.09) ** 2)) * sstep(0.5, 0.9, Math.abs(u) / W);
    }
  }
  return smin(d, belly(x, y, z), 0.26);
};
// the fins: a scalloped dorsal fin from the hips to the tail tip, a ventral fin under the tail
const finTop = (z: number) => Yz(z) + Hz(z) + 0.2 * sstep(-1.1, -1.65, z) * (1 - sstep(-2.45, -2.74, z)) + 0.016 * Math.sin(z * 38);
const finBot = (z: number) => Yz(z) - Hz(z) - 0.15 * sstep(-1.8, -2.15, z) * (1 - sstep(-2.5, -2.74, z)) - 0.012 * Math.sin(z * 41);
const finF: F = (x, y, z) => {
  if (z > -1.1 || z < -2.76) return 1;
  const th = 0.026;
  const yc = Yz(z);
  const up = Math.max(Math.abs(x) - th, y - finTop(z), yc - y, z + 1.1, -2.76 - z);
  const dn = Math.max(Math.abs(x) - th, finBot(z) - y, y - yc, z + 1.8, -2.76 - z);
  return Math.min(up, dn);
};
const bodyF: F = (x, y, z) => smin(trunkF(x, y, z), finF(x, y, z), 0.04);

/** the hide: wrinkles, pores, costal grooves, violet vessels, the organs and eggs through the belly */
const bodyPaint: Paint = (x, y, z, n) => {
  if (finF(x, y, z) < VS * 0.6 && trunkF(x, y, z) > VS * 0.4) {
    // fin membrane: translucent pink rim, fine vertical striae, veins fanning to the edge
    const edge = Math.min(finTop(z) - y, y - finBot(z));
    let c = edge < 0.035 ? tone(PINK, n, 0.2) : mix(tone(SKIN, n, 0.1), PINK.lt, 0.25);
    if (edge > 0.035 && Math.abs(frac((z * 9 + (y - Yz(z)) * 3) / 1.6) - 0.5) < 0.04) return mix(c, VEIN, 0.4);
    if (frac(z / (3 * VS)) < 0.34) c = soft(c, 1);
    return c;
  }
  const [t, u, v] = spine.at(x, y, z);
  const H = Ht(t), W = Wt(t), R = (W + H) * 0.5;
  const s = t * SL;
  const th = Math.atan2(u, v), ath = Math.abs(th);
  let c = tone(SKIN, n, -0.12);
  // thin skin blushes pink: the tail and the lower flanks
  c = mix(c, PINK.lt, Math.max(sstep(0.72, 0.95, t) * 0.5, sstep(1.3, 2.1, ath) * 0.32));
  const under = y < 0.62 || ath > 2.25;
  if (under || ath > 1.75) {
    // the organs and the eggs, seen through the swollen belly
    if (t < 0.2) c = mix(c, ORGAN, 0.22);
    else if (t < 0.6 && y < 0.95) {
      const [ed, id] = facets(x, y, z, 0.13);
      if (ed < VS * 0.6) return mix(c, EGGR, 0.42);
      c = mix(c, EGG, id > 0.5 ? 0.34 : 0.2);
      return punct(x, z, VS, 6) ? soft(c, 1) : c;
    }
  }
  const g = frac(s / 0.2), gw = g * 0.2;
  if (t > 0.1 && t < 0.68 && !under && Math.min(g, 1 - g) * 0.2 < VS * 0.7) return soft(c, 1); // costal groove
  if (t < 0.74) {
    // vessels: a dorsolateral trunk vessel, a segmental vessel behind each groove, twigs between
    if (Math.abs(ath - (0.95 + 0.06 * Math.sin(s * 7))) * R < VS * 0.6) return mix(c, VEIN, 0.6);
    if (t > 0.1 && t < 0.68 && ath > 0.95 && ath < 2.2 && Math.abs(gw - VS * 1.6) < VS * 0.55) return mix(c, VEIN, 0.3);
    if (t > 0.1 && t < 0.68 && ath > 1.25 && ath < 1.8 && Math.abs(gw - VS * 1.6 - (ath - 1.25) * R * 0.45) < VS * 0.5) return mix(c, VEIN, 0.28);
    if (ath < 0.05 + VS / R) return soft(c, 1); // the mid-dorsal furrow
  }
  // the lateral line: a row of pores down the flank
  if (Math.abs(ath - 1.62) * R < VS * 0.55 && frac(s / (4 * VS)) < 0.25) return PINK.sh;
  // old crescent bite scars on the right flank
  for (const [ss, a0] of [[1.55, -1.15], [2.35, -1.45]] as [number, number][]) {
    const dx = (s - ss) / 0.16, dy = ((th - a0) * R) / 0.16;
    const rr = Math.hypot(dx, dy);
    if (Math.abs(rr - 1) < 0.12 && dx > -0.2) return frac(Math.atan2(dy, dx) * 2.2) < 0.4 ? PINK.sh : mix(c, PINK.base, 0.35);
  }
  const [a, b] = faceUV(x, y, z, n);
  if (punct(a, b, VS, 5)) return soft(c, 1);
  const k = grain(a, b, VS, 6, 9);
  return k === 1 ? soft(c, 1) : k === 2 ? soft(c, 2) : c;
};

// ====================================================================== the build
let memo: RigSpec | null = null;
export function olmRig(): RigSpec {
  if (!memo) memo = build();
  return memo;
}

function build(): RigSpec {
  const rb = new RBm('olm_boss', VS);
  // ---------------------------------------------------------------- trunk and tail chain
  const CHAIN: [string, string | undefined, V, number, number][] = [
    ['body', undefined, [0, 0.98, 0.1], 0.07, 1.5],
    ['spine1', 'body', [0, 1.0, 0.1], -0.72, 0.13],
    ['spine2', 'spine1', [0, 0.96, -0.7], -1.42, -0.67],
    ['tail1', 'spine2', [0, 0.88, -1.4], -1.87, -1.37],
    ['tail2', 'tail1', [0, 0.76, -1.85], -2.22, -1.82],
    ['tail3', 'tail2', [0, 0.64, -2.2], -2.47, -2.17],
    ['tail4', 'tail3', [0, 0.57, -2.45], -2.85, -2.42],
  ];
  const parts: Record<string, Sc> = {};
  for (const [nm, par, pv, z0, z1] of CHAIN) {
    parts[nm] = rb.pm(nm, par, pv);
    rast(parts[nm], [[-1.0, 0, z0], [1.0, 1.9, z1]], bodyF, bodyPaint, FL);
  }

  // ---------------------------------------------------------------- the shovel head
  const HP: V = [0, 1.32, 1.15], JP: V = [0, 1.27, 1.32];
  const head = rb.pm('head', 'body', HP);
  const skull = ellF([0, 1.5, 1.55], [0.62, 0.24, 0.48]);
  const shovel = ellF([0, 1.4, 1.98], [0.64, 0.19, 0.42]);
  const cheeks = [1, -1].map((s) => ellF([s * 0.42, 1.36, 1.42], [0.26, 0.26, 0.36]));
  const nape = ellF([0, 1.34, 1.12], [0.55, 0.4, 0.36]);
  const chin = ellF([0, 1.19, 1.7], [0.54, 0.17, 0.58]);
  const browR = [1, -1].map((s) => ellF([s * 0.3, 1.64, 1.76], [0.18, 0.075, 0.26]));
  const core = Un(0.14, [skull, shovel, ...cheeks, nape, chin]);
  const headF: F = (x, y, z) => smin(smax(core(x, y, z), y - (1.73 - 0.28 * Math.max(0, z - 1.45)), 0.08), Math.min(browR[0](x, y, z), browR[1](x, y, z)), 0.06); // a flat spade under frowning brows
  const mouthY = (z: number, x: number) => 1.27 + 0.05 * (z - 1.6) - 0.05 * x * x - 0.045 * sstep(1.62, 1.3, z);
  const isJaw = (x: number, y: number, z: number) => z > 1.28 && y < mouthY(z, x);
  const cav = Un(0.05, [ellF([0, 1.27, 1.84], [0.42, 0.055, 0.44]), ellF([0, 1.27, 1.36], [0.22, 0.1, 0.2])]);
  const pits = [1, -1].map((s): V => [s * 0.31, 1.6, 1.9]);
  const headPaint: Paint = (x, y, z, n) => {
    const cv = cav(x, y, z);
    if (cv < VS * 1.6 && headF(x, y, z) < -VS * 1.2) {
      if (z < 1.5) return MOUTH.deep;
      return y > 1.27 && frac(z / 0.07) < 0.3 ? MOUTH.palate : MOUTH.wall; // the ribbed palate
    }
    let c = tone(SKIN, n, 0.05);
    const my = mouthY(z, x);
    if (z > 1.28) {
      if (Math.abs(y - my) < VS * 0.6) return 0x563844; // the shadowed lip seam
      if (Math.abs(y - my) < 0.04) return mix(c, PINK.base, 0.16); // fleshy lips
      if (y > my && y < my + 0.07 && frac(z / 0.09) < 0.15) return soft(c, 1); // creases above the lip
    }
    for (const p of pits) {
      const d = Math.hypot((x - p[0]) * 1.5, z - p[2]);
      if (y > 1.45 && d < 0.1) return d < 0.04 ? mix(FILM, PIT, 0.62) : d < 0.066 ? mix(FILM, PIT, 0.3) : FILM; // a dark bead sunk under milky skin
    }
    for (const sx of [1, -1]) {
      // deep furrows fanning back from each mouth corner
      const qx = x - sx * 0.5, qy = y - 1.24, qz = z - 1.36;
      const r = Math.hypot(qx, qy, qz);
      if (r < 0.26 && r > 0.04 && frac((Math.atan2(qy, qz * -1) * 5) / Math.PI) < 0.16) return soft(c, 3);
    }
    {
      // an old healed scar across the snout
      const w = (x - 0.05) * 0.8 + (z - 2.0) * 0.6;
      if (y > 1.45 && Math.abs(w) < VS * 0.7 && Math.abs(x) < 0.4) return soft(PINK.lt, 2);
      if (y > 1.45 && Math.abs(w - VS * 1.2) < VS * 0.5 && Math.abs(x) < 0.38) return soft(c, 1);
    }
    if (n[1] < -0.35) {
      // gular folds under the throat and jaw
      const f = frac(z / 0.07 + x * x * 0.8);
      return f < 0.16 ? soft(c, 1) : f < 0.28 ? soft(c, 2) : c;
    }
    // sensory pores in rows over the snout
    if (z > 1.55 && n[1] > 0.4)
      for (const r of [0.13, 0.27, 0.41]) if (Math.abs(Math.abs(x) - r - (z - 1.55) * 0.08) < VS * 0.55 && frac(z / 0.06) < 0.3) return mix(c, PINK.sh, 0.5);
    // the nape folds behind the head
    if (z < 1.3 && frac(z / 0.06) < 0.2) return soft(c, 1);
    if (z > 1.9) c = mix(c, PINK.lt, 0.18); // the thin snout edge flushes
    const [a, b] = faceUV(x, y, z, n);
    if (punct(a, b, VS, 4)) return soft(c, 1);
    const k = grain(a, b, VS, 5, 8);
    return k === 1 ? soft(c, 1) : k === 2 ? soft(c, 2) : c;
  };
  const hbox: [V, V] = [[-0.9, 0.85, 0.82], [0.9, 1.95, 2.5]];
  rast(head, hbox, headF, headPaint, FL, (x, y, z) => !isJaw(x, y, z));
  const jaw = rb.pm('jaw', 'head', JP);
  rast(jaw, hbox, headF, headPaint, FL, isJaw);
  for (const part of [head, jaw]) carve(part, hbox, cav);
  for (const p of pits) carve(head, hbox, ellF([p[0], p[1] + 0.055, p[2]], [0.085, 0.05, 0.09]));
  for (const s of [1, -1]) carve(head, hbox, ellF([s * 0.17, 1.44, 2.34], [0.03, 0.015, 0.04]));
  // the tongue, and rows of small hooked teeth along both jaws
  rast(jaw, hbox, ellF([0, 1.215, 1.85], [0.3, 0.045, 0.4]), (x, _y, z, n) => (frac((z + x * x) / 0.05) < 0.25 ? PINK.sh : tone(PINK, n, -0.1)), FL);
  for (const s of [1, -1])
    for (let k = 0; k < 13; k++) {
      const z = 1.45 + k * 0.07;
      for (const up of [1, -1]) {
        const y = mouthY(z, 0.3) + up * 0.022;
        const e = surfOut(headF, [0, y, z], [s, 0, 0]);
        if (!e) continue;
        const b: V = [e[0] - s * 0.055, y, z];
        rast(up > 0 ? head : jaw, bbox([b], 0.06), capF(b, add(b, [-s * 0.008, -up * 0.04, 0.01]), 0.014, 0.004), () => MOUTH.tooth, FL);
      }
    }

  // a row of needle teeth over the front of the lower lip
  for (let k = 0; k < 10; k++) {
    const x = -0.37 + k * 0.082 + (ihash(k, 3, 7) - 0.5) * 0.02;
    const z0 = surfOut(headF, [x, mouthY(2.1, x) + 0.012, 1.9], [0, 0, 1]);
    if (!z0) continue;
    const b: V = [x, mouthY(z0[2], x) + 0.012, z0[2] - 0.008];
    const L = 0.04 + 0.035 * ihash(k, 5, 9) + (k === 2 || k === 7 ? 0.02 : 0);
    rast(head, bbox([b], 0.1), capF(b, add(b, [0, -L, 0.016]), 0.013, 0.003), (_x, y) => (y < b[1] - L * 0.6 ? 0xfffaf0 : MOUTH.tooth), FL);
  }

  // ---------------------------------------------------------------- three pairs of feathery gill fans (two rigged halves each)
  const GP: V[][] = [
    [[0.5, 1.5, 1.2], [0.15, 0.24, -0.18], [0.28, 0.5, -0.42], [0.34, 0.7, -0.7], [0.34, 0.8, -0.92]],
    [[0.56, 1.36, 1.14], [0.24, 0.16, -0.16], [0.5, 0.34, -0.36], [0.7, 0.46, -0.6], [0.8, 0.5, -0.82]],
    [[0.53, 1.2, 1.1], [0.24, 0.0, -0.14], [0.48, 0.0, -0.4], [0.62, 0.04, -0.66], [0.66, 0.1, -0.88]],
  ];
  const gillHit: { node: string; r: number; part: string; weak: number; offset: V }[] = [];
  for (const s of [1, -1])
    GP.forEach((g, gi) => {
      const b0: V = [s * g[0][0], g[0][1], g[0][2]];
      const pts: V[] = [b0, ...g.slice(1).map((o) => add(b0, [s * o[0], o[1], o[2]]))];
      const R = (t: number) => lerp(0.085, 0.016, Math.pow(t, 0.9));
      const stalk = loft(pts, R, R, { n: 2, ref: [0, 0, 1] });
      const Ls = pts.reduce((a, p, i) => (i ? a + dist(p, pts[i - 1]) : 0), 0);
      const side = s > 0 ? 'l' : 'r';
      const mid = crPt(pts, 2);
      const base = rb.pm(`gill_${side}${gi + 1}`, 'head', b0);
      const tip = rb.pm(`gill_tip_${side}${gi + 1}`, `gill_${side}${gi + 1}`, mid);
      const stalkPaint: Paint = (x, y, z, n) => {
        const [t, u, v] = stalk.at(x, y, z);
        if (t < 0.12) return tone(PINK, n, 0.05);
        const c = tone(GILL, n, 0.1);
        if (v > 0.6 * R(t) && Math.abs(u) < VS) return GILL.lt; // a lit line along the top
        return frac((t * Ls) / 0.035) < 0.3 ? GILL.sh : c;
      };
      rast(base, bbox(pts, 0.1), stalk.f, stalkPaint, FL, (x, y, z) => stalk.at(x, y, z)[0] < 0.5);
      rast(tip, bbox(pts, 0.1), stalk.f, stalkPaint, FL, (x, y, z) => stalk.at(x, y, z)[0] >= 0.5);
      // the filaments: two rows fanning fore and aft, a third row outward, raked toward the tip
      const out: V = [s, 0, 0];
      for (let gg = 0.25; gg < pts.length - 1.04; gg += 0.19) {
        const tg = gg / (pts.length - 1);
        const C = crPt(pts, gg), T = nrm(sub(crPt(pts, gg + 0.01), crPt(pts, gg - 0.01)));
        const Sp = nrm(cross(T, out)), Ou = nrm(cross(Sp, T));
        const sc = tg < 0.5 ? base : tip;
        const Lf0 = 0.06 + 0.24 * Math.sin(Math.PI * Math.min(1, tg * 1.12));
        const rows: [V, number, number][] = [[Sp, 1, GILL.sh], [mul(Sp, -1), 1, GILL.dk], [Ou, 0.7, GILL.sh]];
        rows.forEach(([d, lk, col], ri) => {
          const L = Lf0 * lk * (0.82 + 0.36 * ihash(Math.round(gg * 100), ri, gi * 2 + (s > 0 ? 0 : 1)));
          const p0 = add(C, mul(d, R(tg) * 0.8));
          const dir = nrm(add(d, mul(T, 0.62)));
          const m = add(p0, add(mul(dir, L * 0.45), mul(Ou, 0.015)));
          const q = add(m, mul(nrm(add(dir, mul(T, 0.35))), L * 0.3));
          const e = add(q, mul(nrm(add(add(dir, mul(T, 0.7)), mul(Ou, 0.5))), L * 0.25)); // the tip curls
          sc.line(p0, m, col, FL).line(m, q, ri === 1 ? GILL.base : GILL.lt, FL).line(q, e, ri === 1 ? GILL.lt : GILL.hi, FL);
        });
      }
      gillHit.push({ node: `gill_${side}${gi + 1}`, r: 0.28, part: 'gills', weak: 1.9, offset: sub(crPt(pts, 1.1), b0) });
      gillHit.push({ node: `gill_tip_${side}${gi + 1}`, r: 0.26, part: 'gills', weak: 1.9, offset: sub(crPt(pts, 3.0), mid) });
    });

  // ---------------------------------------------------------------- small limbs: four fingers in front, five toes behind
  for (const s of [1, -1])
    for (const front of [true, false]) {
      const S: V = front ? [s * 0.6, 0.82, 0.78] : [s * 0.56, 0.78, -1.0];
      const E: V = front ? [s * 1.08, 0.5, 0.98] : [s * 1.06, 0.5, -1.16];
      const W: V = front ? [s * 1.2, 0.1, 1.12] : [s * 1.16, 0.1, -1.04];
      const leg = rb.pm(`leg_${front ? 'f' : 'b'}${s > 0 ? 'l' : 'r'}`, front ? 'body' : 'spine2', S);
      const palmC: V = [W[0] + s * 0.02, 0.06, W[2] + (front ? 0.04 : 0.0)];
      const angs = front ? [-0.5, -0.1, 0.3, 0.75] : [-0.65, -0.3, 0.05, 0.42, 0.85];
      const lens = front ? [0.11, 0.15, 0.16, 0.12] : [0.1, 0.14, 0.17, 0.15, 0.11];
      const digits = angs.map((a0, i) => {
        const dir = nrm([s * Math.sin(a0), 0, Math.cos(a0) * (front ? 1 : 0.5) + (front ? 0 : 0.35)]);
        const k0: V = [palmC[0] + dir[0] * 0.07, 0.05, palmC[2] + dir[2] * 0.07];
        const k1: V = [k0[0] + dir[0] * lens[i] * 0.5, 0.045, k0[2] + dir[2] * lens[i] * 0.5];
        const k2: V = [k0[0] + dir[0] * lens[i], 0.03, k0[2] + dir[2] * lens[i]];
        return { k0, k1, k2, f: Un(0.02, [capF(k0, k1, 0.034, 0.027), capF(k1, k2, 0.027, 0.022), ellF(k2, [0.028, 0.022, 0.03])]) };
      });
      const limbF = Un(0.07, [capF(S, E, 0.17, 0.11), ellF(L3(S, E, 0.4), [0.15, 0.14, 0.15]), capF(E, W, 0.11, 0.075), ellF(E, [0.11, 0.11, 0.11]), ellF(palmC, [0.1, 0.045, 0.1])]);
      const legF: F = (x, y, z) => {
        let d = limbF(x, y, z);
        for (const g of digits) d = smin(d, g.f(x, y, z), 0.025);
        return Math.max(d, -y);
      };
      rast(leg, bbox([S, E, W, ...digits.map((g) => g.k2)], 0.2), legF, (x, y, z, n) => {
        const p: V = [x, y, z];
        const dist2 = Math.min(dist(p, E), dist(p, W));
        let c = tone(SKIN, n, 0.05);
        const t = y < 0.2 ? 1 : 1 - (y - 0.2) / 0.7;
        c = mix(c, PINK.lt, Math.max(0, Math.min(1, t)) * 0.55); // the thin extremities run pink
        if (y < 0.08) {
          for (const g of digits)
            if (dist(p, g.k2) < 0.032) return tone(PINK, n, 0.15); // the soft fingertip pads
          const sa = Math.min(...digits.map((g) => dist(p, L3(g.k0, g.k2, along(p, g.k0, g.k2)))));
          if (sa < 0.04) return frac(dist(p, palmC) / 0.03) < 0.25 ? soft(c, 1) : c; // knuckle creases
        }
        if (dist2 < 0.14 && frac(dist2 / 0.028) < 0.28) return soft(c, 1); // creases round the elbow and wrist
        const [a, b] = faceUV(x, y, z, n);
        if (punct(a, b, VS, 4)) return soft(c, 1);
        return grain(a, b, VS, 5, 7) === 1 ? soft(c, 1) : c;
      }, FL);
    }

  // ---------------------------------------------------------------- sockets, meta
  rb.sockM('mouth', 'jaw', [0, 1.27, 2.3]);
  rb.sockM('head_top', 'head', [0, 1.72, 1.5]);
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, (y + 1) * VS)));
  return rb.build({
    height: +top.toFixed(2),
    radius: 1.0,
    length: 5.0,
    kind: 'olm',
    boss: true,
    /** the mouth in the head's frame (metres): where the inhale pulls and the slime leaves */
    mouth: sub([0, 1.29, 2.3], HP),
    hit: [
      { node: 'head', r: 0.6, part: 'head', weak: 1.25, offset: sub([0, 1.45, 1.8], HP) },
      ...gillHit,
      { node: 'body', r: 0.72, part: 'body', offset: [0, 0.02, 0.6] },
      { node: 'spine1', r: 0.85, part: 'body', offset: [0, -0.15, -0.4] },
      { node: 'spine2', r: 0.66, part: 'body', offset: [0, -0.11, -0.35] },
      { node: 'tail1', r: 0.4, part: 'tail', offset: [0, -0.06, -0.23] },
      { node: 'tail2', r: 0.3, part: 'tail', offset: [0, -0.04, -0.18] },
    ],
  });
}

