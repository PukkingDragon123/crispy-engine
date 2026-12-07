// Crystal crab (+ alpha "the Geode Hermit"): a broad armoured cave crab about 1.8 m across the legs.
// SDF sculpt on the critter kit (enemies/critterKit.ts) and the cave kit (cave/kit.ts).
//  - Carapace: a wide domed shield whose outline carries a toothed front (a bilobed rostrum between
//    two eye orbits) and five sharp anterolateral teeth a side; raised gastric, cardiac and branchial
//    regions split by an H-shaped groove; granulated all over (staggered granules with lit lips), a
//    beaded rim, round patches of mineral crust ringed by a darker halo.
//  - Underside: pale sternal plates with sutures, the folded abdomen (apron), third maxillipeds
//    covering the mouth with a setal fringe.
//  - Eyes on stalks (eye_l / eye_r, fine grid): glossy modelled eyes with a light catch, antennules.
//  - Chelipeds (arm_* > pincer_*): spined merus, knobbed carpus with an inner spine, a swollen
//    polished palm, the fixed finger (outer) and the movable finger (inner, its own part), toothed
//    cutting edges, dark tips; the right claw is the bigger crusher.
//  - Four pairs of walking legs: coxa, basis, a high-kneed merus with a spine row, carpus,
//    propodus and a pointed dactyl; pale joint membranes, setal rows, dark tips.
//  - Crystal growths (horn_1 … horn_n), separate shootable parts: faceted sprays with glowing
//    growth bands, rooted in crusted sockets.
//   v0 slate-blue shell, cyan crystals. v1 rust shell, teal crystals.
//   alpha: obsidian shell, violet mineral crust, more and bigger growths, a crystal-studded crusher.
// Rig (scorpion convention so the insect animator walks it with a tetrapod gait):
//   body (root) > arm_l > pincer_l (+ _r); body > leg_l1 … leg_l4 (+ _r); body > eye_l / eye_r;
//   body > horn_1 … horn_n.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, boxOf, pebble, spots, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, ellF, capF, smin, smax, Un, tone, tex, frac, tri, clamp, add, sub, mul, nrm, loft, boxAround, L3 } from '../enemies/sdf';
import { CRYSTAL, cryFlags, crystalS, sprayS, cryUnion, polyD, chainF, around, type Cry } from './kit';

export interface CrystalCrabOpts {
  alpha?: boolean;
  variant?: number;
}

const VS = 1 / 44, LVS = 1 / 50, CVS = 1 / 52, EVS = 1 / 100;

interface Pal { shell: Ramp; crust: Ramp; under: Ramp; claw: Ramp; joint: Ramp; tipC: number; cry: keyof typeof CRYSTAL; alt: keyof typeof CRYSTAL }
const PALS: Pal[] = [
  { shell: R5(0x92a8be, 0x70869e, 0x52667c, 0x3a4a5c, 0x222c38), crust: R5(0xdccca8, 0xc0ac88, 0x9e8c6a, 0x78684a, 0x4a402e), under: R5(0xf2e6cc, 0xdccdb0, 0xbeac8e, 0x907e66, 0x5c4e3e), claw: R5(0xa4b8ce, 0x8098b2, 0x5e7690, 0x44566e, 0x283244), joint: R5(0xf0d0c0, 0xd8b4a2, 0xb89282, 0x8a6a5c, 0x56403a), tipC: 0x181a22, cry: 'cyan', alt: 'teal' },
  { shell: R5(0xd4966a, 0xb2764e, 0x8e5a38, 0x663e26, 0x3c2416), crust: R5(0xe2d0aa, 0xc6b08a, 0xa48e6a, 0x7c6a4c, 0x4c4030), under: R5(0xf6e8ce, 0xe0d0b2, 0xc2ae90, 0x947e66, 0x5e4e3e), claw: R5(0xe2a274, 0xc28054, 0x9c603c, 0x744428, 0x462818), joint: R5(0xf4d8c4, 0xdcbaa4, 0xbc9884, 0x8c6e5e, 0x58443a), tipC: 0x1e140e, cry: 'teal', alt: 'cyan' },
];
const ALPHA: Pal = { shell: R5(0x625e70, 0x464252, 0x2e2c38, 0x1e1c26, 0x0e0c14), crust: R5(0x9a88b2, 0x7c6c94, 0x605276, 0x463c58, 0x2a2438), under: R5(0xb2aab8, 0x96909e, 0x787280, 0x585462, 0x36323e), claw: R5(0x6c6880, 0x4e4a5e, 0x363442, 0x24222e, 0x121018), joint: R5(0xc8a8b8, 0xac8c9c, 0x8c6e7e, 0x664e5a, 0x403038), tipC: 0x08060a, cry: 'violet', alt: 'violet' };
const EYE: Iris = { lt: 0x4a5a62, base: 0x24303a, dk: 0x0c1014, pupil: 0x040506 };

/** the crystal growths on the back (shootable parts): exported for the game logic */
export function crabCrystalParts(alpha: boolean) {
  return alpha ? ['horn_1', 'horn_2', 'horn_3', 'horn_4', 'horn_5', 'horn_6'] : ['horn_1', 'horn_2', 'horn_3', 'horn_4'];
}

export function crystalCrabRig(o: CrystalCrabOpts = {}): RigSpec {
  const alpha = !!o.alpha;
  const v = (((o.variant ?? 0) % PALS.length) + PALS.length) % PALS.length;
  const pal = alpha ? ALPHA : PALS[v];
  const cb = new CB(alpha ? 'crystal_crab_alpha' : `crystal_crab_v${v}`, VS);
  const seed = alpha ? 61 : 17 + v * 9;
  const BY = 0.42;
  const cry = CRYSTAL[pal.cry];
  const clawSet = new Set(Object.values(pal.claw));
  const eyeFl = eyeFlags(EYE);
  const eyeSet = new Set([EYE.lt, EYE.base, EYE.dk, EYE.pupil, 0xfff8ee]);
  const flags = (c: number) => (eyeSet.has(c) ? eyeFl(c) : clawSet.has(c) || c === pal.tipC ? VF.SOLID | VF.METAL : cryFlags(c));

  // ================================================================ carapace outline, dome, regions
  const outline: [number, number][] = [];
  for (let i = 0; i < 180; i++) {
    const th = (i / 180) * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    let rx = 0.5 * c * (s < 0 ? 1 - 0.32 * -s : 1 - 0.08 * s * s);
    let rz = 0.012 + (s > 0 ? 0.335 : 0.315) * s;
    const ta = Math.abs(Math.atan2(s, Math.abs(c))); // 0 at the side, pi/2 at front/back
    if (s > 0 && ta > 0.12 && ta < 1.0) {
      // five anterolateral teeth pointing forward-out
      const q = frac((ta - 0.12) / 0.176), b = q < 0.7 ? q / 0.7 : (1 - q) / 0.3;
      const k = 1 + 0.07 * b * b;
      rx *= k;
      rz = 0.012 + (rz - 0.012) * (1 + 0.04 * b * b);
    }
    if (s > 0 && ta > 1.12 && ta < 1.3) rz -= 0.045 * Math.sin(((ta - 1.12) / 0.18) * Math.PI); // the eye orbits
    if (s > 0 && ta >= 1.3) rz += 0.018 * Math.abs(Math.sin(((ta - 1.3) / 0.27) * Math.PI * 1.5)); // the bilobed rostrum
    outline.push([rx, rz]);
  }
  const rimD = polyD(outline);
  const eN = (x: number, z: number) => Math.hypot(x / 0.5, (z - 0.012) / 0.33);
  const bump = (x: number, z: number, cx: number, cz: number, r: number, h: number) => h * Math.max(0, 1 - ((x - cx) ** 2 + (z - cz) ** 2) / (r * r)) ** 2;
  const grooveD = (x: number, z: number) => {
    const ax = Math.abs(x);
    const g1 = Math.abs(ax - 0.13 - (z - 0.0) * 0.12) + Math.max(0, Math.abs(z) - 0.16); // the H's uprights
    const g2 = Math.abs(z + 0.005 - ax * 0.08) + Math.max(0, Math.abs(ax - 0.24) - 0.11); // the cervical crossbar
    return Math.min(g1, g2);
  };
  const topY = (x: number, z: number) => {
    const e = Math.min(1, eN(x, z));
    let y = BY + 0.03 + 0.15 * Math.pow(1 - e * e, 0.55);
    y += bump(x, z, 0, 0.13, 0.15, 0.03) + bump(x, z, 0, -0.12, 0.1, 0.022);
    for (const s of [1, -1]) y += bump(x, z, s * 0.28, -0.02, 0.17, 0.026);
    return y - 0.012 * Math.max(0, 1 - grooveD(x, z) / 0.02);
  };
  const botY = (x: number, z: number) => BY - 0.02 - 0.065 * Math.sqrt(Math.max(0, 1 - Math.min(1, eN(x, z)) ** 2));
  const shellF: F = (x, y, z) => Math.max(rimD(x, z), (y - topY(x, z)) * 0.72, (botY(x, z) - y) * 0.72);
  // the folded abdomen and the third maxillipeds under the front
  const apron = ellF([0, BY - 0.07, -0.13], [0.13, 0.035, 0.16]);
  const maxi = [1, -1].map((s) => ellF([s * 0.038, BY - 0.04, 0.27], [0.036, 0.03, 0.06]));
  const sockets = alpha
    ? [[0, 0.06, 0.85], [0.22, 0.07, 0.6], [-0.22, 0.05, 0.62], [0.19, -0.2, 0.55], [-0.18, -0.2, 0.5], [0.0, 0.2, 0.42]]
    : [[0.03, -0.03, 0.62], [0.24, 0.02, 0.42], [-0.22, -0.01, 0.46], [-0.06, -0.24, 0.36]];
  const sockF = sockets.map(([x, z, s]) => ellF([x, topY(x, z) - 0.01, z], [s * 0.2, s * 0.07, s * 0.2]));
  const bodyF: F = (x, y, z) => {
    let d = shellF(x, y, z);
    d = smin(d, apron(x, y, z), 0.03);
    for (const m of maxi) d = smin(d, m(x, y, z), 0.015);
    for (const s of sockF) d = smin(d, s(x, y, z), 0.03);
    return d;
  };
  cb.p('body', undefined, [0, BY, 0]);
  cb.rast('body', [[-0.58, BY - 0.13, -0.38], [0.58, BY + 0.28, 0.42]], bodyF, (x, y, z, n) => {
    const top = y > BY - 0.005 && n[1] > -0.2;
    if (!top) {
      // underside: sternal plates and sutures, the apron's segments, maxillipeds with a setal fringe
      const c = tone(pal.under, n, 0.3);
      for (const m of maxi) if (m(x, y, z) < 0.003) return z > 0.31 ? pal.under.sh : frac(z / (VS * 3)) < 0.3 ? tex(pal.under, c, 1) : c;
      if (apron(x, y, z) < 0.003 && Math.abs(x) < 0.12) return frac((z + 0.3) / 0.055) < 0.16 ? tex(pal.under, c, 1) : c;
      return frac(z / 0.07) < 0.13 || Math.abs(x) < VS * 0.6 ? tex(pal.under, c, 1) : c;
    }
    for (let i = 0; i < sockF.length; i++) if (sockF[i](x, y, z) < 0.004 && shellF(x, y, z) > -0.002) return pebble(x, z, VS, 2, 2) === 1 ? pal.crust.sh : tone(pal.crust, n, 0.1); // crusted sockets
    const rd = rimD(x, z);
    const c = tone(pal.shell, n, 0.12);
    if (rd > -VS * 1.6) return frac(Math.atan2(z, x) * 14) < 0.5 ? tex(pal.shell, c, 2) : c; // beaded rim
    if (grooveD(x, z) < VS * 0.9) return tex(pal.shell, c, 3);
    const sp = spots(x, z, VS, 10, 2.4, true, seed);
    if (sp === 1) return pebble(x, z, VS, 2, 2) === 1 ? pal.crust.sh : tone(pal.crust, n, 0.1);
    if (sp === 2) return tex(pal.shell, c, 1);
    return tex(pal.shell, c, pebble(x, z, VS, 3, 3));
  }, flags);

  // ================================================================ eyes on stalks, antennules
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    const base: V = [s * 0.12, BY + 0.1, 0.31];
    const tip: V = [s * 0.135, BY + 0.205, 0.36];
    cb.p(nm, 'body', base, EVS);
    const stalk = capF(base, tip, 0.026, 0.02);
    const ec: V = add(tip, [s * 0.006, 0.016, 0.008]);
    const ant = chainF([[s * 0.03, BY + 0.07, 0.33], [s * 0.04, BY + 0.11, 0.4], [s * 0.06, BY + 0.13, 0.46]], [0.008, 0.006, 0.0045], 0.003);
    cb.rast(nm, boxOf([base, tip, ec, ...ant.J], 0.05), (x, y, z) => Math.min(stalk(x, y, z), ant.f(x, y, z)), (x, y, z, n) => {
      if (ant.f(x, y, z) < 0.002) return frac(ant.at(x, y, z)[1] / (EVS * 3)) < 0.34 ? pal.shell.sh : tone(pal.shell, n, 0.2);
      const t = (y - base[1]) / (tip[1] - base[1]);
      return t > 0.75 ? pal.under.lt : frac(t * 6) < 0.18 ? pal.claw.sh : tone(pal.claw, n, 0.15);
    }, flags);
    cb.rast(nm, boxAround(ec, 0.04), ellF(ec, [0.025, 0.025, 0.025]), eyePaint(ec, 0.025, [s * 0.5, 0.45, 1], EYE, { catchSide: -s, pupil: 0.5 }), flags);
  }

  // ================================================================ crystal growths (separate, shootable)
  sockets.forEach(([x, z, size], i) => {
    const root: V = [x, topY(x, z) - 0.02, z];
    const h = `horn_${i + 1}`;
    cb.p(h, 'body', root, 1 / 60);
    const lean: V = [x * 1.6, 1, (z - 0.02) * 1.4];
    const pl = i % 2 ? CRYSTAL[pal.alt] : cry;
    const list: Cry[] = sprayS(root, lean, size, pl, 1 / 60, seed + i * 7, 3 + (i % 3), { spread: 0.6, alt: CRYSTAL[pal.alt] });
    const u = cryUnion(list);
    const collar = ellF(add(root, [0, 0.02, 0]), [size * 0.17, size * 0.07, size * 0.17]);
    cb.rast(h, [sub(u.box[0], [0.05, 0.05, 0.05]), add(u.box[1], [0.05, 0, 0.05])], (px, py, pz) => smin(u.f(px, py, pz), collar(px, py, pz), 0.02), (px, py, pz, n, d) => {
      if (u.f(px, py, pz) < collar(px, py, pz) - 0.004) return u.paint(px, py, pz, n, d);
      return frac(Math.atan2(pz - z, px - x) * 2.5) < 0.3 ? pal.crust.sh : tone(pal.crust, n, 0.1);
    }, flags);
  });

  // ================================================================ chelipeds (the right is the bigger crusher)
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'l' : 'r';
    const big = s < 0 ? 1.3 : 1.05;
    const M = (p: V): V => [p[0] * s, p[1], p[2]];
    const B0: V = [0.27, BY - 0.03, 0.25], M1: V = [0.47, BY + 0.07, 0.4], C1: V = [0.44, BY + 0.08, 0.56];
    const F0: V = [0.41, BY + 0.07, 0.6 + 0.2 * big];
    cb.p(`arm_${nm}`, 'body', M(B0), CVS);
    const leg = chainF([B0, [0.34, BY + 0.0, 0.3], M1, C1], [0.05, 0.055, 0.058, 0.055], 0.02, 1.15);
    const spines: F[] = [];
    for (let k = 0; k < 4; k++) {
      const p = L3(B0, M1, 0.35 + k * 0.17);
      spines.push(capF(add(p, [0, 0.045, 0]), add(p, [0.012, 0.085, 0.02]), 0.014, 0.003));
    }
    spines.push(capF(add(C1, [-0.04, 0.02, 0.01]), add(C1, [-0.1, 0.03, 0.03]), 0.016, 0.003)); // the carpal spine
    const palm = loft([C1, L3(C1, F0, 0.4), L3(C1, F0, 0.8), F0], (t) => (0.045 + 0.035 * Math.sin(Math.PI * Math.pow(t, 0.75))) * big, (t) => (0.065 + 0.04 * Math.sin(Math.PI * Math.pow(t, 0.75))) * big, { ref: [1, 0, 0], n: 2.4 });
    const pb: V = add(F0, [0.028 * big, -0.012, -0.01]);
    const pt: V = [0.4, BY + 0.03, F0[2] + 0.2 * big];
    const pollex = loft([pb, add(L3(pb, pt, 0.5), [0.015, -0.01, 0]), pt], (t) => 0.032 * big * (1 - 0.7 * t), (t) => 0.042 * big * (1 - 0.72 * t), { ref: [1, 0, 0], n: 2.2 });
    const teethP: F[] = [];
    for (let k = 0; k < 5; k++) teethP.push(ellF(add(L3(pb, pt, 0.15 + k * 0.16), [-0.02 * big * (1 - k * 0.15), 0.004, 0]), [0.011 * big, 0.011 * big, 0.012 * big]));
    const studs: Cry[] = alpha && s < 0 ? [0, 1, 2].map((k) => crystalS(add(L3(C1, F0, 0.3 + k * 0.25), [0, 0.09 * big, 0]), [0.3, 1, 0.2 * k], 0.16 - k * 0.03, 0.025, cry, CVS, { seed: seed + 30 + k })) : [];
    const studU = studs.length ? cryUnion(studs) : null;
    const armF: F = (x, y, z) => {
      const X = x * s;
      let d = leg.f(X, y, z);
      for (const sp of spines) d = smin(d, sp(X, y, z), 0.006);
      d = smin(d, palm.f(X, y, z), 0.025);
      d = smin(d, pollex.f(X, y, z), 0.015);
      for (const t of teethP) d = smin(d, t(X, y, z), 0.004);
      if (studU) d = Math.min(d, studU.f(X, y, z));
      return d;
    };
    const legA = around(B0, M1);
    cb.rast(`arm_${nm}`, mirBox([[0.18, BY - 0.12, 0.18], [0.6, BY + 0.25, F0[2] + 0.28 * big]], s), armF, (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      if (studU && studU.f(X, y, z) < 0.003) return studU.paint(X, y, z, N, 0);
      const c = tone(pal.claw, N, 0.12);
      for (const t of teethP) if (t(X, y, z) < 0.002) return pal.joint.lt;
      if (pollex.f(X, y, z) < 0.003) {
        const [t] = pollex.at(X, y, z);
        return t > 0.72 ? pal.tipC : frac(t * 9) < 0.15 ? tex(pal.claw, c, 1) : c;
      }
      if (palm.f(X, y, z) < 0.003) {
        // the polished palm: rows of pits along it, a lit dorsal keel
        const [t, a, b] = palm.at(X, y, z);
        if (Math.abs(a) < CVS * 0.8 && b > 0) return tex(pal.claw, c, 2);
        return pebble(a * 1.3 + b, t * 0.3, CVS, 4, 3) === 1 ? tex(pal.claw, c, 1) : c;
      }
      for (const sp of spines) if (sp(X, y, z) < 0.002) return pal.claw.lt;
      const [i, along, t, L] = leg.at(X, y, z);
      if (t < 0.02 && i > 0) return tone(pal.joint, N, 0.1); // the joint membrane
      if (t > L - 0.012) return pal.shell.sh;
      const ar = legA([X, y, z]);
      return tex(pal.shell, tone(pal.shell, N, 0.12), pebble(ar * 0.05, along, CVS, 3, 3));
    }, flags);
    // the movable finger (dactyl): inner side, opens inward about the vertical
    const Dh: V = add(F0, [-0.03 * big, 0.022, -0.02]);
    const dt: V = [0.375, BY + 0.06, F0[2] + 0.215 * big];
    cb.p(`pincer_${nm}`, `arm_${nm}`, M(Dh), CVS);
    const dac = loft([Dh, add(L3(Dh, dt, 0.45), [-0.012, 0.012, 0]), add(L3(Dh, dt, 0.85), [0.004, 0.0, 0]), dt], (t) => 0.03 * big * (1 - 0.65 * t), (t) => 0.04 * big * (1 - 0.7 * t), { ref: [1, 0, 0], n: 2.2 });
    const teethD: F[] = [];
    for (let k = 0; k < 4; k++) teethD.push(ellF(add(L3(Dh, dt, 0.2 + k * 0.18), [0.02 * big * (1 - k * 0.15), -0.004, 0]), [0.01 * big, 0.01 * big, 0.011 * big]));
    cb.rast(`pincer_${nm}`, mirBox([[0.3, BY - 0.02, F0[2] - 0.08], [0.46, BY + 0.15, F0[2] + 0.28 * big]], s), (x, y, z) => {
      const X = x * s;
      let d = dac.f(X, y, z);
      for (const t of teethD) d = smin(d, t(X, y, z), 0.004);
      return d;
    }, (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      for (const t of teethD) if (t(X, y, z) < 0.002) return pal.joint.lt;
      const [t] = dac.at(X, y, z);
      const c = tone(pal.claw, N, 0.12);
      return t > 0.72 ? pal.tipC : frac(t * 9) < 0.15 ? tex(pal.claw, c, 1) : c;
    }, flags);

    // ---- walking legs
    const ANG = [0.62, 0.2, -0.2, -0.6];
    const REACH = [0.66, 0.74, 0.74, 0.66];
    const HZ = [0.16, 0.06, -0.05, -0.15];
    for (let i = 0; i < 4; i++) {
      const a = ANG[i], R = REACH[i];
      const dx = Math.cos(a), dz = Math.sin(a);
      const H: V = [0.36 + Math.cos(a) * 0.03, BY - 0.035, HZ[i]];
      const Pp = (t: number, y: number): V => [H[0] + dx * R * t, y, H[2] + dz * R * t];
      const J: V[] = [H, Pp(0.1, BY - 0.02), Pp(0.44, BY + 0.17 - i * 0.012), Pp(0.58, BY + 0.15 - i * 0.012), Pp(0.84, 0.13), Pp(1.0, 0.004)];
      const Rr = [0.046, 0.044, 0.04, 0.036, 0.026, 0.008];
      const lc = chainF(J, Rr, 0.012, 1.1);
      const ln = `leg_${nm}${i + 1}`;
      cb.p(ln, 'body', M(H), LVS);
      const legSp: F[] = [];
      for (let k = 0; k < 4; k++) {
        const p = L3(J[1], J[2], 0.25 + k * 0.2);
        legSp.push(capF(add(p, [0, Rr[2] * 0.9, 0]), add(p, add(mul(nrm(sub(J[2], J[1])), 0.03), [0, Rr[2] * 0.9 + 0.025, 0])), 0.009, 0.002));
      }
      cb.rast(ln, mirBox(boxOf(J, 0.08), s), (x, y, z) => {
        const X = x * s;
        let d = lc.f(X, y, z);
        for (const sp of legSp) d = smin(d, sp(X, y, z), 0.004);
        return Math.max(d, -y);
      }, (x, y, z, n) => {
        const X = x * s, N: V = [n[0] * s, n[1], n[2]];
        for (const sp of legSp) if (sp(X, y, z) < 0.002) return pal.shell.lt;
        const [si, along, t, L] = lc.at(X, y, z);
        if (si >= 1 && t < 0.016) return tone(pal.joint, N, 0.1);
        if (si === 4) return t > L * 0.55 ? pal.tipC : frac(along / (LVS * 3)) < 0.3 ? pal.shell.dk : tone(pal.shell, N, 0.1); // dactyl: setal rows, dark point
        const c = tone(pal.shell, N, 0.12);
        if (si === 3 && N[1] < 0.2 && frac(along / (LVS * 2)) < 0.5) return tex(pal.shell, c, 3); // the propodus' setal fringe
        return tex(pal.shell, c, pebble(Math.atan2(N[0], N[1]) * 0.02, along, LVS, 3, 3));
      }, flags);
    }
  }

  // ================================================================ sockets + meta
  cb.sock('mouth', 'body', [0, BY - 0.03, 0.34]);
  cb.sock('back', 'body', [0, BY + 0.22, -0.05]);
  cb.sock('head_top', 'body', [0, BY + 0.25, 0.28]);
  const spec = cb.build({});
  const top = cb.topY();
  spec.meta = {
    height: top,
    radius: 0.85,
    kind: 'crystal_crab',
    crystals: crabCrystalParts(alpha),
    headY: BY + 0.2,
    headFrac: (BY + 0.18) / top,
    hit: [
      { node: 'body', offset: [0, 0.08, 0.02], r: 0.45, part: 'torso' },
      { node: 'body', offset: [0, 0.12, 0.28], r: 0.18, part: 'head', weak: 1.25 },
    ],
  };
  void tri;
  void clamp;
  void Un;
  void smax;
  return spec;
}

/** a box authored on the left (+x) mirrored to side s */
function mirBox(b: [V, V], s: number): [V, V] {
  return s > 0 ? b : [[-b[1][0], b[0][1], b[0][2]], [-b[0][0], b[1][1], b[1][2]]];
}
