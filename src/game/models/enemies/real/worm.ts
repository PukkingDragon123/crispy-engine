// Dune worm (+ alpha): a sandworm hatchling about 3.5 m long, sculpted with the SDF kit (critter kit,
// enemies/critterKit.ts). Not the frozen sandworm (enemies/sandworm.ts).
//  - Body: twelve tapering segments, each in three annuli with grooves between them, a flattened
//    belly where it rests on the sand, and a forward plug so bends never open a gap.
//  - Texture (CONTRACT.md rule 4): an ochre dorsal band with a pale mid-dorsal line and a dark
//    chevron saddle on every segment, sandy flanks with staggered skin creases and a lateral line of
//    pale pores, a pale belly with ventral folds; rows of dark setae on every middle annulus.
//  - Head: a bulbous prostomium with a ridged collar, two pairs of small modelled eyes, sensory
//    papillae, a funnel throat lined with three rings of hooked teeth and a barbed proboscis.
//  - The petal maw: six cupped lip flaps, plated outside and fleshy inside with rows of teeth, each
//    hinged on a pad. A flap opens about its own tangent: its `lipN` parent carries a roll and the
//    flap a quarter turn, so the worm animator's X turn (enemyAnim worm(): every /^(jaw_|petal)/
//    part) blooms it outward and its Y turn twists it along its length.
// The alpha is a dusky, scarred adult: rust chevrons, a row of bone dorsal spines, bone-tipped flaps.
// Rig: head (root) > seg1 > ... > seg12; head > lip1..6 > jaw_t / petal_l / petal_bl / jaw_b /
// petal_br / petal_r; head > tongue.
import type { RigSpec } from '../../../../engine/voxel/Rig';
import { CB, R5, eyePaint, eyeFlags, boxOf, type Iris } from '../critterKit';
import { VF } from './sculpt';
import { type F, type V, type Ramp, capF, ellF, loft, smin, smax, clamp, frac, sstep, tone, shd, lit, add, sub, mul, nrm, dot, cross, carve, boxAround } from '../sdf';

const VS = 1 / 40, HVS = 1 / 56, PVS = 1 / 66;

interface WPal { dors: Ramp; flank: Ramp; belly: Ramp; flesh: Ramp; plate: Ramp; tooth: Ramp; seta: number; throat: number; iris: Iris; spine?: Ramp }
const COMMON: WPal = {
  dors: R5(0xe6b47a, 0xcf9a5e, 0xb07c44, 0x82562c, 0x4e3218),
  flank: R5(0xf4d2aa, 0xe6b88e, 0xcc9a72, 0x9c6e50, 0x5e3e2c),
  belly: R5(0xfff0dc, 0xf6dcc0, 0xe2c2a2, 0xb8967a, 0x7a5c48),
  flesh: R5(0xf6a898, 0xe07e74, 0xbe5a56, 0x8c3a3c, 0x521e24),
  plate: R5(0xdcb07a, 0xc2925c, 0xa07440, 0x744e28, 0x442c16),
  tooth: R5(0xfffaec, 0xf4ead2, 0xdccaa6, 0xae9a76, 0x6e5e44),
  seta: 0x3a2618, throat: 0x2a0c10,
  iris: { lt: 0x6a4a2a, base: 0x3a2414, dk: 0x140a06, pupil: 0x050303 },
};
const ALPHA: WPal = {
  dors: R5(0x8a6a5c, 0x6a4e44, 0x4e3832, 0x342420, 0x1c1210),
  flank: R5(0xc0a49a, 0xa2867c, 0x846a62, 0x5e4a44, 0x342826),
  belly: R5(0xf2e4d0, 0xdccab2, 0xc0ac92, 0x92806a, 0x5a4c3e),
  flesh: R5(0xee7a66, 0xcc4e44, 0xa02e2e, 0x701c22, 0x400e14),
  plate: R5(0xa07454, 0x80583e, 0x62402c, 0x442a1c, 0x24160e),
  tooth: R5(0xfffaec, 0xf4ead2, 0xdccaa6, 0xae9a76, 0x6e5e44),
  seta: 0x1a100c, throat: 0x1e060a,
  iris: { lt: 0xd8a040, base: 0x9a5a14, dk: 0x3a1c06, pupil: 0x060302 },
  spine: R5(0xfff6e2, 0xf0e2c4, 0xd6c29c, 0xa89070, 0x6a5840),
};

export function duneWormRig(o: { alpha?: boolean } = {}): RigSpec {
  const A = !!o.alpha;
  const K = A ? 1.1 : 1;
  const C = A ? ALPHA : COMMON;
  const cb = new CB(A ? 'dune_worm_alpha' : 'dune_worm', VS);
  const R0 = 0.29, segN = 12, segL = 0.25, headL = 0.42;
  const radAt = (t: number) => 0.055 + (R0 - 0.055) * Math.pow(1 - clamp(t, 0, 1), 0.8);
  const toothF = (c: number) => (c === C.tooth.hi || c === C.tooth.lt || c === C.tooth.base || c === C.tooth.sh ? VF.SOLID | VF.METAL : 0);

  // ------------------------------------------------------------ skin painting shared by head and segments
  /** p on a ring of radius r about the body axis at height cy; u = position along the segment 0..1, nAnn annuli */
  const skin = (p: V, n: V, cy: number, r: number, u: number, nAnn: number, segI: number): number => {
    const ang = Math.atan2(p[0], p[1] - cy), aa = Math.abs(ang), arc = ang * r;
    const ua = u * nAnn, ai = Math.floor(ua), fa = ua - ai;
    const gv = Math.min(fa, 1 - fa) * (segL / nAnn); // metres to the nearest annulus groove
    const joint = (ai === 0 && fa < 0.5) || (ai === nAnn - 1 && fa > 0.5);
    const wav = Math.sin(u * Math.PI * 2 * nAnn) * 0.07;
    const zone = aa < 0.92 + wav ? 0 : aa < 2.15 - wav ? 1 : 2;
    const R = zone === 0 ? C.dors : zone === 1 ? C.flank : C.belly;
    let c = tone(R, n, 0.05);
    if (gv < VS * 0.7) return joint && zone === 0 ? shd(R, shd(R, c)) : shd(R, c);
    if (gv < VS * 1.4 && n[1] > 0.2) c = lit(R, c); // lit lip of the annulus in front of a groove
    if (zone === 0) {
      if (Math.abs(arc) < VS * 0.55) return lit(R, c); // mid-dorsal line
      // chevron saddle on the middle annulus, pointing forward
      const s = (0.5 - u) * segL + Math.abs(arc) * 0.55;
      if (Math.abs(arc) < r * 0.62 && s > -0.03 && s < 0.03) return s > 0.016 ? lit(R, c) : shd(R, shd(R, c));
      if (A && segI % 3 === 1 && Math.abs(arc + (u - 0.5) * 0.25 - 0.05) < VS * 0.5 && Math.abs(arc) < r * 0.5) return C.spine!.base; // old claw scars
      return frac(arc / (VS * 6) + ai * 0.5) < 0.17 && gv > VS * 1.6 ? shd(R, c) : c;
    }
    if (zone === 1) {
      if (Math.abs(aa - 1.57) < 0.07 && Math.abs(fa - 0.5) < 0.2) return lit(R, lit(R, c)); // lateral pore line
      return frac(arc / (VS * 6) + ai * 0.5) < 0.17 && gv > VS * 1.5 ? shd(R, c) : c; // staggered skin creases
    }
    return Math.abs(fa - 0.5) < 0.12 ? shd(R, c) : c; // ventral folds
  };

  // ------------------------------------------------------------ head: prostomium, ridged collar, funnel throat
  const Y0 = R0 * 0.84;
  const HC: V = [0, Y0, 0];
  cb.p('head', undefined, HC, HVS);
  const collarZ = 0.33, rimZ = 0.4;
  const funnelR = (z: number) => 0.06 + (R0 * 0.8 - 0.06) * sstep(0.04, rimZ + 0.04, z);
  const rho = (x: number, y: number) => Math.hypot(x, y - Y0);
  const headMain: F = (x, y, z) => {
    let d = capF([0, Y0, -0.03], [0, Y0 + 0.005, 0.24], R0 * 0.99, R0 * 1.05)(x, y, z);
    const tor = Math.hypot(rho(x, y) - R0 * 0.8, z - collarZ) - 0.085;
    d = smin(d, tor, 0.07);
    d = smax(d, y - Y0 - R0 * 1.08, 0.03); // keeps the crown round
    d = smax(d, 0.012 - y, 0.04); // flat where it rests
    d = smax(d, -0.035 - z, 0); // flat back, sealed by the first segment's plug
    const fun = rho(x, y) - funnelR(z);
    return smax(d, -(z > 0.03 ? fun : Math.max(fun, 0.03 - z)), 0.025);
  };
  // three rings of hooked teeth down the funnel
  const teeth: F[] = [];
  const ringZ = [0.35, 0.26, 0.17], ringN = [11, 9, 6];
  for (let k = 0; k < 3; k++) {
    const z = ringZ[k], rw = funnelR(z) + 0.01;
    for (let i = 0; i < ringN[k]; i++) {
      const a = (i / ringN[k]) * Math.PI * 2 + k * 0.4;
      const ca = Math.cos(a), sa = Math.sin(a);
      const b: V = [ca * rw, Y0 + sa * rw, z];
      const m: V = [ca * rw * 0.72, Y0 + sa * rw * 0.72, z - 0.025];
      const t: V = [ca * rw * 0.5, Y0 + sa * rw * 0.5, z - 0.065];
      const s = 1 - k * 0.15;
      teeth.push(capF(b, m, 0.016 * s, 0.01 * s), capF(m, t, 0.01 * s, 0.003));
    }
  }
  // sensory papillae round the collar, one between each pair of flaps
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 - (i + 0.5) * (Math.PI / 3);
    const ca = Math.cos(a), sa = Math.sin(a);
    const b: V = [ca * R0 * 0.98, Y0 + sa * R0 * 0.98, collarZ + 0.02];
    teeth.push(capF(b, [ca * R0 * 1.06, Y0 + sa * R0 * 1.06, collarZ + 0.1], 0.026, 0.014));
  }
  const papF = teeth.slice(-6);
  const toothF2 = teeth.slice(0, -6);
  const headF: F = (x, y, z) => {
    let d = headMain(x, y, z);
    for (const f of teeth) d = Math.min(d, f(x, y, z));
    return d;
  };
  // eyes: a main pair and a pair of small ocelli on the crown
  const eyes: { c: V; r: number; f: V }[] = [];
  for (const s of [1, -1]) {
    for (const [ang, z, r] of [[0.82, 0.2, 0.032], [0.42, 0.08, 0.02]] as [number, number, number][]) {
      const dir: V = [Math.sin(ang) * s, Math.cos(ang), 0];
      const rs = R0 * 1.03 - r * 0.45;
      eyes.push({ c: [dir[0] * rs, Y0 + dir[1] * rs, z], r, f: nrm([dir[0], dir[1], 0.35]) });
    }
  }
  const hBox = boxOf([[0, 0, -0.08], [0, R0 * 2.2, rimZ + 0.12]], R0 * 1.15);
  cb.rast('head', hBox, headF, (x, y, z, n) => {
    for (const f of toothF2) if (f(x, y, z) < 0.004) return n[1] + n[2] * 0.5 > 0.2 ? C.tooth.lt : C.tooth.sh;
    for (const f of papF) if (f(x, y, z) < 0.003) return frac((z - collarZ) / (HVS * 2.5)) < 0.4 ? shd(C.flesh, tone(C.flesh, n)) : tone(C.flesh, n, 0.1);
    const r = rho(x, y);
    if (z > 0.03 && r < funnelR(z) + 0.022) {
      if (z < 0.13) return C.throat;
      // throat flesh in rings, darker deeper down
      const c = tone(C.flesh, n, z < 0.22 ? -0.35 : 0);
      return frac(z / (HVS * 4)) < 0.26 ? shd(C.flesh, c) : c;
    }
    for (const e of eyes) if (Math.hypot(x - e.c[0], y - e.c[1], z - e.c[2]) < e.r * 1.55) return shd(C.dors, shd(C.dors, tone(C.dors, n)));
    if (z > collarZ - 0.08) {
      // the collar: plated, with radial furrows between lobes
      const ang = Math.atan2(x, y - Y0);
      const fr = frac((ang / (Math.PI * 2)) * 24);
      const c = tone(C.plate, n, 0.05);
      if (fr < 0.12) return shd(C.plate, c);
      if (Math.abs(z - collarZ) < HVS * 0.6) return lit(C.plate, c);
      return c;
    }
    return skin([x, y, z], n, Y0, R0, clamp((collarZ - 0.08 - z) / (collarZ + 0.05), 0, 0.999), 2, 0);
  }, (c) => toothF(c));
  for (const e of eyes) carve(cb.get('head').s, boxAround(e.c, e.r * 1.3), ellF(e.c, [e.r * 1.12, e.r * 1.12, e.r * 1.12]));
  for (const e of eyes) cb.rast('head', boxAround(e.c, e.r * 1.2), ellF(e.c, [e.r, e.r, e.r]), eyePaint(e.c, e.r, e.f, C.iris, { catchSide: e.c[0] > 0 ? -1 : 1, pupil: 0.42 }), eyeFlags(C.iris));

  // barbed proboscis deep in the throat
  {
    const a: V = [0, Y0, 0.07], b: V = [0, Y0 + 0.005, 0.25];
    cb.p('tongue', 'head', a, HVS);
    const hooks: F[] = [];
    for (let k = 0; k < 1; k++) for (let i = 0; i < 6; i++) {
      const g = (i / 6) * Math.PI * 2 + k * 0.5, z = 0.15 + k * 0.07, r = 0.05 - k * 0.008;
      hooks.push(capF([Math.cos(g) * r, Y0 + Math.sin(g) * r, z], [Math.cos(g) * (r + 0.022), Y0 + Math.sin(g) * (r + 0.022), z - 0.025], 0.008, 0.003));
    }
    const pf: F = (x, y, z) => {
      let d = capF(a, b, 0.055, 0.036)(x, y, z);
      for (const h of hooks) d = Math.min(d, h(x, y, z));
      return d;
    };
    cb.rast('tongue', boxOf([a, b], 0.09), pf, (x, y, z, n) => {
      if (rho(x, y) > (z > 0.2 ? 0.04 : 0.058)) return C.tooth.base;
      const c = tone(C.flesh, n, 0.1);
      return frac(z / (HVS * 2.5)) < 0.4 ? shd(C.flesh, c) : c;
    }, toothF);
  }

  // ------------------------------------------------------------ the petal maw: six cupped flaps on hinge pads
  const PET: [string, number][] = [['jaw_t', 90], ['petal_l', 30], ['petal_bl', -30], ['jaw_b', -90], ['petal_br', -150], ['petal_r', 150]];
  const Lp = 0.31, tilt = (32 * Math.PI) / 180, Rh = R0 * 0.8, zh = rimZ - 0.02;
  const Wf = (t: number) => Math.max(0.012, 0.118 * Math.pow(Math.sin(Math.PI * (0.22 + 0.78 * clamp(t, 0, 1))), 0.75));
  const Hf = (t: number) => 0.027 * (1 - 0.5 * t);
  const cupK = 0.38;
  PET.forEach(([name, deg], j) => {
    const th = (deg * Math.PI) / 180;
    const rad: V = [Math.cos(th), Math.sin(th), 0], tang: V = [-Math.sin(th), Math.cos(th), 0], fwd: V = [0, 0, 1];
    const H: V = [rad[0] * Rh, Y0 + rad[1] * Rh, zh];
    const sgn = j % 2 === 0 ? 1 : -1;
    const lipN = `lip${j + 1}`;
    cb.p(lipN, 'head', H, PVS, [0, 0, sgn > 0 ? th - Math.PI / 2 : th + Math.PI / 2]);
    cb.p(name, lipN, H, PVS, [Math.PI / 2, 0, 0]);
    // the centre curve: leaning in toward the axis, the tip recurving out like a lily
    const Cv = (t: number): V => add(H, add(mul(rad, -Lp * t * Math.sin(tilt) + 0.085 * t * t * t), mul(fwd, Lp * t * Math.cos(tilt))));
    const pts: V[] = [0, 0.2, 0.4, 0.6, 0.8, 1].map(Cv);
    const PL = loft(pts, Wf, Hf, { ref: tang, N: 28 });
    const cupOf = (t: number, u: number) => cupK * Wf(t) * Math.pow(clamp(u / Wf(t), -1, 1), 2);
    // a row of hooked fangs down the middle of the inner face
    const tf: F[] = [];
    const TT: [number, number][] = [[0.3, 0], [0.52, 0], [0.74, 0]];
    for (const [t, uf] of TT) {
      const p0 = Cv(t), T = nrm(sub(Cv(t + 0.02), Cv(t - 0.02)));
      const inw = nrm(cross(T, tang));
      const u = uf * Wf(t);
      const b = add(add(p0, mul(tang, u)), mul(inw, Hf(t) * 0.6 + cupOf(t, u)));
      const sz = 1.9 - t * 0.9;
      const m = add(b, mul(inw, 0.03 * sz));
      tf.push(capF(b, m, 0.012 * sz, 0.008 * sz), capF(m, add(m, add(mul(inw, 0.01 * sz), mul(T, -0.024 * sz))), 0.008 * sz, 0.002));
    }
    if (A) {
      const p0 = Cv(0.96), T = nrm(sub(Cv(1), Cv(0.9)));
      tf.push(capF(p0, add(p0, add(mul(T, 0.06), mul(rad, -0.03))), 0.016, 0.003)); // bone hook at the tip
    }
    const petal: F = (x, y, z) => {
      const [t, u, v, e] = PL.at(x, y, z);
      const w = Wf(t), h = Hf(t);
      const vv = v - cupOf(t, u);
      let d = Math.max(Math.abs(u) - w, Math.abs(vv) - h);
      if (e !== 0) d = Math.max(d, Math.abs(e));
      for (const f of tf) d = Math.min(d, f(x, y, z));
      return d;
    };
    cb.rast(name, boxOf(pts, 0.15), petal, (x, y, z, n) => {
      for (const f of tf) if (f(x, y, z) < 0.003) return A && dot(sub([x, y, z], Cv(0.96)), rad) > -0.05 && f === tf[tf.length - 1] ? C.spine!.base : n[2] > -0.1 ? C.tooth.lt : C.tooth.sh;
      const [t, u] = PL.at(x, y, z);
      const w = Wf(t);
      const T = nrm(sub(Cv(Math.min(1, t + 0.03)), Cv(Math.max(0, t - 0.03))));
      if (dot(n, cross(T, tang)) < 0) {
        // outside: a plated flap with growth ridges across and veins along, a dark rim
        const P = C.plate;
        let c = tone(P, n, 0.08);
        if (Math.abs(u) > w - PVS * 1.3) return shd(P, shd(P, c));
        if (A && t > 0.82) return tone(C.spine!, n, 0.1);
        const L = t * Lp;
        if (frac(L / (PVS * 4)) < 0.25) c = shd(P, c);
        else if (frac(L / (PVS * 4)) < 0.5 && n[1] > -0.2) c = lit(P, c);
        if (Math.abs(Math.abs(u) - w * 0.45) < PVS * 0.5) c = shd(P, c);
        return c;
      }
      // inside: wet flesh with transverse ribs
      const F2 = C.flesh;
      const c = tone(F2, n, 0.12);
      if (Math.abs(u) > w - PVS * 1.2) return shd(F2, c);
      return frac((t * Lp) / (PVS * 3)) < 0.34 ? shd(F2, c) : c;
    }, toothF);
    // the hinge pad on the lip part
    const pad = ellF(add(H, mul(fwd, -0.006)), [0.06, 0.06, 0.03]);
    cb.rast(lipN, boxAround(H, 0.1), (x, y, z) => Math.max(pad(x, y, z), -dot(sub([x, y, z], H), rad) - 0.035), (_x, _y, _z, n) => tone(C.flesh, n, -0.1));
  });

  // ------------------------------------------------------------ twelve annulated segments
  const segR: number[] = [];
  let parent = 'head';
  for (let i = 0; i < segN; i++) {
    const t0 = i / segN, t1 = (i + 1) / segN;
    const r0 = radAt(t0), r1 = radAt(t1);
    const z0 = -i * segL, z1 = z0 - segL;
    const name = `seg${i + 1}`;
    cb.p(name, parent, [0, r0 * 0.84, z0], VS);
    segR.push((r0 + r1) / 2);
    const last = i === segN - 1;
    const cyAt = (z: number) => 0.84 * (r0 + (r1 - r0) * clamp((z0 - z) / segL, 0, 1));
    const main = capF([0, r0 * 0.84, z0], [0, r1 * 0.84, z1], r0, r1);
    const plug = ellF([0, r0 * 0.84, z0], [r0 * 0.84, r0 * 0.84, r0 * 0.3]);
    const tip = last ? capF([0, r1 * 0.84, z1 + 0.02], [0, r1 * 0.6, z1 - 0.2], r1, 0.016) : null;
    const f: F = (x, y, z) => {
      const u = clamp((z0 - z) / segL, 0, 1);
      const fa = frac(u * 3);
      const g = Math.min(fa, 1 - fa) / 3; // 0 at a groove
      const joint = u < 0.17 || u > 0.83;
      const groove = (1 - sstep(0, 0.06, g)) * (joint ? 0.03 : 0.016);
      const r = r0 + (r1 - r0) * u;
      let d = main(x, y, z) + groove;
      d = smax(d, cyAt(z) - r * 0.82 - y, 0.03); // flattened belly
      d = smax(d, z - z0, 0.0);
      if (!last) d = smax(d, z1 - z, 0.0);
      d = Math.min(d, plug(x, y, z));
      if (tip) d = smin(d, tip(x, y, z), 0.04);
      return d;
    };
    // setae: a ring of short dark bristles on the middle annulus (the alpha's dorsal pair are bone spines)
    const setae: { f: F; spine: boolean }[] = [];
    const zm = z0 - segL * 0.5, rm = (r0 + r1) / 2, cym = cyAt(zm);
    for (const a of [0.45, 0.95, 1.45, 1.95]) for (const s of [1, -1]) {
      const dir: V = [Math.sin(a) * s, Math.cos(a), 0];
      const b: V = [dir[0] * rm * 0.96, cym + dir[1] * rm * 0.96, zm];
      const spine = A && a < 0.5 && i < 9;
      const L = spine ? 0.14 * (1 - i / 12) : 0.05 * (1 - i / 20);
      const e = add(b, add(mul(dir, L), [0, 0, -L * (spine ? 0.9 : 0.7)]));
      setae.push({ f: capF(b, e, spine ? 0.022 : 0.01, 0.003), spine });
    }
    const box = boxOf([[0, 0, z0 + r0 * 0.45], [0, r0 * 2, z1 - (last ? 0.22 : 0)]], r0 + 0.16);
    cb.rast(name, box, (x, y, z) => {
      let d = f(x, y, z);
      for (const s of setae) d = Math.min(d, s.f(x, y, z));
      return d;
    }, (x, y, z, n) => {
      for (const s of setae) if (s.f(x, y, z) < 0.004) return s.spine ? tone(C.spine!, n, 0.1) : z < zm - 0.025 ? C.seta : shd(C.flank, tone(C.flank, n));
      if (z > z0 - 0.005) return shd(C.flank, C.flank.sh); // the plug, seen only deep in a bend
      const u = clamp((z0 - z) / segL, 0, 0.999);
      const r = r0 + (r1 - r0) * u;
      return skin([x, y, z], n, cyAt(z), Math.max(r, 0.03), last && z < z1 ? 0.5 : u, 3, i);
    });
    parent = name;
  }

  // ------------------------------------------------------------ sockets + meta
  cb.sock('mouth', 'head', [0, R0 * 0.84, rimZ]);
  cb.sock('head_top', 'head', [0, R0 * 1.9, 0.2]);
  const spec = cb.build({});
  const top = cb.topY();
  spec.voxelSize *= K;
  for (const p of spec.parts) if (p.vs) p.vs *= K;
  spec.meta = {
    kind: 'worm',
    height: top * K,
    radius: R0 * K,
    length: (headL + segN * segL + 0.2) * K,
    segLength: segL * K,
    segRadius: segR.map((r) => r * K),
    headY: R0 * 0.84 * K,
    headFrac: 0.6,
    hit: [
      { node: 'head', offset: [0, 0, 0.18 * K], r: R0 * 1.15 * K, part: 'head' },
      { node: 'seg3', offset: [0, 0, -segL * 0.5 * K], r: segR[2] * 1.1 * K, part: 'torso' },
      { node: 'seg7', offset: [0, 0, -segL * 0.5 * K], r: segR[6] * 1.1 * K, part: 'torso' },
      { node: 'seg11', offset: [0, 0, -segL * 0.5 * K], r: segR[10] * 1.2 * K, part: 'tail' },
    ],
  };
  return spec;
}
