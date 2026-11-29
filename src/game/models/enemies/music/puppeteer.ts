// MASTER OF PUPPETS: the Hanged Man of Set's cult, a marionette god who works other puppets (a
// Metallica nod). A ~5.1 m carved and lacquered marionette of Set, hung limp on gold strings from a
// carved tau-cross control bar (~6 m to the top of the cross), sculpted on the SDF kit (enemies/sdf.ts)
// at 1/48 m like Sethos, at true size.
//
// The look (models/CONTRACT.md, character and boss art rules):
//  - The head is the Set animal in the Sethos language at 1.3x: a flat-topped wedge cranium, a hard
//    brow shelf over deep kohl-ringed sockets holding modelled, glowing electric-blue eyes (iris, slit
//    pupil, catch-light), a long muzzle that hooks down only at the tip, a hinged nutcracker jaw with
//    gilt teeth, and tall squared ears with lapis-lined cups and gilt caps. Carved wood: crimson
//    lacquer over wood grain that runs down the snout, crazed into small plates, a gilt fillet round
//    the skull and gilt rings round the muzzle.
//  - The body is long and sinister: a gaunt carved torso with ribs cut into it and a wasp waist,
//    very long limbs, big hammered-gilt ball joints at every joint (each with a lapis equator), gilt
//    cuffs, and gold-leaf columns of hieroglyphs down the forearms and shins. Black lacquer hands
//    with gilt knuckles and nail guards close round little marionette control crosses; black
//    lacquer feet with gilt toes hang limp. A broad gold, lapis and crimson usekh collar, a pleated
//    black-and-gilt shendyt kilt on an inscribed belt, a striped royal apron, and the tarot XII sigil
//    (a tau with a figure hung head-down) inlaid on the belly.
//  - Materials carry designed texture: craquelure (lacquer crazed into plates along the grain, the
//    odd flake lost to bare grained wood), gold leaf laid in squares with faint seams, hammered gilt
//    joints, engraved glyph bands, pleats, bead rows. Palette: crimson lacquer, black lacquer, gold,
//    with lapis and the electric-blue eyes as the accents.
//  - The tau cross: a carved crimson beam with flared gilt terminals, an inscribed gold-and-black
//    band down its face, a turned post, gilt eyelets where his strings hang and a hanging ring on
//    top; a hammered bronze bell swings from its right arm ("For Whom the Bell Tolls").
//
// Rig (faces +Z, left = +X, authored hanging straight, feet down):
//   pelvis (root) -> torso -> head -> jaw, eye_l/_r
//   torso -> arm_l -> fore_l -> hand_l -> ctrl_l   (mirrored _r)
//   pelvis -> thigh_l -> shin_l -> foot_l          (mirrored _r)
//   tau (second root, the floating cross) -> bell
// Sockets: tip_a_l.._d_l / _r (control-cross tips), tau_head, tau_w_l/_r, tau_k_l/_r (where his own
// strings hang from), str_head/str_w_l/_r/str_k_l/_r (where they tie on), cape_anchor, mouth, eye_l/_r.
// meta.hit holds the hit spheres bosses/music/MasterOfPuppets.ts uses.
import type { RigSpec } from '../../../../engine/voxel/Rig';
import { RBm, Sc, VF, mix } from '../real/sculpt';
import { Box, F, GLOW, L3, METAL, Ramp, Un, V, add, boxAround, capF, carve, clamp, cross, dot, ellF, faceUV, facets, frac, fx, glyphBand, glyphCol, hammer, lerp, loft, mul, nrm, onR, rast, repaint, shd, smax, smin, soft, sstep, sub, toLocal, toWorld, tone, tri } from '../sdf';
import { bbox } from '../../nile/sdfBoss';
import { defaultExpressions } from '../../toon/humanoid';

const VSD = 1 / 48;
const EXPR = ['neutral', 'angry', 'enraged', 'hurt', 'laugh', 'smug', 'stunned', 'defeated'];

// ====================================================================== palette
const LAC: Ramp = { hi: 0xb85640, lt: 0x913828, base: 0x70251b, sh: 0x4b1711, dk: 0x270b08 }; // oxblood lacquer
const BLK: Ramp = { hi: 0x5e4c48, lt: 0x403331, base: 0x2b2121, sh: 0x1a1414, dk: 0x0b0808 }; // black lacquer
const GLD: Ramp = { hi: 0xf8e09c, lt: 0xdeb75a, base: 0xb98b36, sh: 0x86611f, dk: 0x4c330d }; // antique gold leaf
const LAP: Ramp = { hi: 0x6a8ccc, lt: 0x3e62a8, base: 0x2a4a8c, sh: 0x1c3468, dk: 0x101f40 };
const WOOD: Ramp = { hi: 0xe2b880, lt: 0xc8985e, base: 0xa77542, sh: 0x77502c, dk: 0x48301a };
const BRZ: Ramp = { hi: 0xf2c47a, lt: 0xd49c4c, base: 0xa8742e, sh: 0x744e1e, dk: 0x3e280c };
const EYE = { core: 0xe2f4ff, hi: 0x7cc6ff, base: 0x2a86f0, dk: 0x123a86, pupil: 0x040a1a };
const MOUTH = 0x2a0a0a;
const metalFl = (c: number) => (onR(GLD, c) || onR(BRZ, c) ? METAL : 0);

// ====================================================================== the figure (left side, +X)
const A: V = [0.2, 0.4, 0.0]; // ankle
const K: V = [0.22, 1.34, 0.07]; // knee
const H: V = [0.21, 2.3, 0]; // hip
const P: V = [0, 2.38, 0]; // pelvis pivot
const W: V = [0, 2.66, 0.01]; // waist (torso pivot)
const C: V = [0, 3.06, 0.05]; // chest
const S: V = [0.5, 3.44, 0]; // shoulder
const NB: V = [0, 3.5, 0.02]; // neck base
const N: V = [0, 3.84, 0.12]; // head pivot
const E: V = [0.6, 2.66, -0.02]; // elbow
const WR: V = [0.66, 1.9, 0.05]; // wrist
const G: V = [0.665, 1.7, 0.08]; // the fist's grip on the control cross
const TY = 5.72; // the tau cross beam
const HK = 1.5, PITCH = 0.12; // head scale (Sethos head at 1.3x), nose-down pitch

// ====================================================================== designed surfaces
/** bare carved wood where the lacquer has flaked: grain lines running along y */
function woodC(n: V, x: number, y: number, z: number) {
  const c = tone(WOOD, n, 0.05);
  return frac((x * 0.7 + z * 0.7 + 0.012 * Math.sin(y * 23)) / (4 * VSD)) < 0.24 ? shd(WOOD, c) : c;
}
/** lacquer: plane tones, crazed into small plates along the grain (a crack one tone down), the odd
 *  plate flaked off to bare wood */
function lacq(n: V, x: number, y: number, z: number, bias = 0, R: Ramp = LAC) {
  const c = tone(R, n, bias);
  const [d, id] = facets(x, y * 0.6, z, 0.16);
  if (d < VSD * 0.4) return soft(c, 1);
  if (id < 0.015 && R === LAC) return woodC(n, x, y, z);
  return c;
}
/** gold leaf: laid in staggered squares whose seams show one tone down */
function leaf(n: V, x: number, y: number, z: number, bias = 0.12) {
  const c = tone(GLD, n, bias);
  const [a, b] = faceUV(x, y, z, n);
  const row = Math.floor(b / 0.1);
  if (frac(b / 0.1) < 0.2 || frac(a / 0.1 + (row & 1) * 0.5) < 0.2) return c === GLD.hi ? GLD.lt : shd(GLD, c);
  return c;
}
/** hammered gilt (the ball joints, the bell's bronze) */
const hgold = (n: V, x: number, y: number, z: number, R: Ramp = GLD) => hammer(R, tone(R, n, 0.14), x, y, z, n, 0.075);

interface Limb {
  a: V;
  ax: V;
  u: V;
  w: V;
  L: number;
}
function limbFrame(a: V, b: V, front: V): Limb {
  const d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]);
  const ax = mul(d, 1 / L);
  const u = nrm(sub(front, mul(ax, dot(front, ax))));
  return { a, ax, u, w: cross(ax, u), L };
}
/** [t along 0..1, metres along, metres round the limb from its front line] */
function limbUV(l: Limb, x: number, y: number, z: number): [number, number, number] {
  const d: V = [x - l.a[0], y - l.a[1], z - l.a[2]];
  const s = dot(d, l.ax), px = dot(d, l.u), py = dot(d, l.w);
  return [s / l.L, s, Math.atan2(py, px) * Math.hypot(px, py)];
}
/** a carved limb: lacquer, gilt cuffs at the ends (an engraved line round each), and optionally a
 *  gold-leaf column of black hieroglyphs down its front */
function limbPaint(l: Limb, o: { c0?: number; c1?: number; glyph?: number; R?: Ramp; bias?: number }) {
  const c0 = o.c0 ?? 0, c1 = o.c1 ?? 0;
  return (x: number, y: number, z: number, n: V) => {
    const [t, s, ar] = limbUV(l, x, y, z);
    if (t < c0 || t > 1 - c1) {
      const e = t < c0 ? t / c0 : (1 - t) / c1;
      return e > 0.55 && e < 0.72 ? GLD.dk : leaf(n, x, y, z);
    }
    if (o.glyph !== undefined && Math.abs(ar) < 3.5 * VSD && t > c0 + 0.04 && t < 1 - c1 - 0.04) return glyphCol(s, ar + 3.5 * VSD, VSD, o.glyph) ? BLK.dk : leaf(n, x, y, z, 0.18);
    return lacq(n, x, y, z, o.bias ?? 0, o.R ?? LAC);
  };
}
/** a big gilt ball joint: hammered gold with a lapis equator round the limb axis, engraved edges */
function joint(s: Sc, c: V, r: number, axis: V) {
  const ax = nrm(axis);
  rast(s, boxAround(c, r + 0.04), ellF(c, [r, r, r]), (x, y, z, n) => {
    const h = dot([x - c[0], y - c[1], z - c[2]], ax);
    if (Math.abs(h) < VSD * 1.1) return tone(LAP, n, 0.1);
    if (Math.abs(h) < VSD * 1.9) return GLD.dk;
    return hgold(n, x, y, z);
  }, metalFl);
}
/** a small gilt eyelet ring (where a string ties on): centre c, ring plane normal nn */
function eyelet(s: Sc, c: V, nn: V, R = 0.04) {
  const nz = nrm(nn), u = nrm(cross(nz, Math.abs(nz[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(nz, u);
  rast(s, boxAround(c, R + 0.04), (x, y, z) => {
    const q = sub([x, y, z], c);
    return Math.hypot(Math.hypot(dot(q, u), dot(q, v)) - R, dot(q, nz)) - 0.014;
  }, (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
}

// ====================================================================== the head (Sethos head language, 1.3x)
interface HeadSet {
  loc: (x: number, y: number, z: number) => V;
  wld: (q: V) => V;
  f: F;
  jaw: F;
  eye: (s: number) => V;
  ear: ReturnType<typeof loft>;
  cup: ReturnType<typeof loft>;
  socks: F[];
  kohl: F[];
}
function headSet(): HeadSet {
  const l0 = toLocal(N, [PITCH, 0, 0]), w0 = toWorld(N, [PITCH, 0, 0]);
  const loc = (x: number, y: number, z: number): V => mul(l0(x, y, z), 1 / HK);
  const wld = (q: V): V => w0(mul(q, HK));
  const eye = (s: number): V => [s * 0.126, 0.195, 0.336];
  const snout = loft(
    [[0, 0.16, 0.27], [0, 0.155, 0.47], [0, 0.14, 0.65], [0, 0.105, 0.8], [0, 0.045, 0.91], [0, -0.015, 0.955]],
    (t) => lerp(0.14, 0.07, Math.pow(t, 0.9)),
    (t) => lerp(0.125, 0.074, Math.pow(t, 1.3)),
    { n: 2.8, wedge: 0.18 },
  );
  const cranE = ellF([0, 0.2, 0.05], [0.22, 0.19, 0.26]);
  const cranF: F = (x, y, z) => smax(smax(cranE(x, y, z), y - 0.355, 0.04), Math.abs(x) - 0.205, 0.03);
  const parts: F[] = [cranF, ellF([0, 0.15, -0.1], [0.17, 0.16, 0.15]), ellF([0, 0.165, 0.29], [0.12, 0.125, 0.12]), ellF([0, 0.03, -0.01], [0.17, 0.15, 0.17])];
  const lips: F[] = [];
  for (const s of [1, -1]) {
    parts.push(capF([s * 0.15, 0.122, 0.3], [s * 0.198, 0.135, 0.03], 0.055, 0.068)); // cheekbone
    parts.push(ellF([s * 0.13, 0.2, 0.285], [0.09, 0.075, 0.075])); // orbit
    parts.push(capF([s * 0.215, 0.29, 0.29], [s * 0.03, 0.255, 0.395], 0.046, 0.04)); // brow shelf
    lips.push(loft([[s * 0.098, 0.055, 0.22], [s * 0.104, 0.03, 0.42], [s * 0.09, 0.006, 0.64], [s * 0.066, -0.026, 0.84], [s * 0.042, -0.042, 0.92]], () => 0.036, (t) => lerp(0.066, 0.048, t)).f);
  }
  const skull = Un(0.05, parts);
  const muzzle = Un(0.03, [snout.f, ...lips, ellF([0, 0.01, 0.962], [0.05, 0.045, 0.04])]);
  const local: F = (x, y, z) => smin(skull(x, y, z), muzzle(x, y, z), 0.07);
  const jawLoft = loft([[0, -0.012, 0.1], [0, -0.058, 0.34], [0, -0.072, 0.58], [0, -0.07, 0.78], [0, -0.06, 0.9]], (t) => lerp(0.16, 0.058, t), (t) => lerp(0.098, 0.054, t), { n: 2.4, wedge: -0.12 });
  const jawLocal = Un(0.04, [jawLoft.f, ellF([0.135, 0.0, 0.1], [0.075, 0.105, 0.12]), ellF([-0.135, 0.0, 0.1], [0.075, 0.105, 0.12])]);
  const EAR: V[] = [[0.12, 0.3, -0.03], [0.16, 0.55, -0.06], [0.2, 0.8, -0.085], [0.238, 1.03, -0.1]];
  const earW = (t: number) => (t < 0.5 ? lerp(0.125, 0.074, sstep(0, 0.5, t)) : t < 0.7 ? lerp(0.074, 0.08, (t - 0.5) / 0.2) : lerp(0.08, 0.14, Math.pow((t - 0.7) / 0.3, 1.6)));
  const yaw = 0.36;
  const ear = loft(EAR, earW, (t) => lerp(0.088, 0.03, Math.pow(t, 0.75)), { ref: [Math.cos(yaw), 0, -Math.sin(yaw)], n: 4 });
  const fwd: V = [Math.sin(yaw), 0, Math.cos(yaw)];
  const off = [0.076, 0.056, 0.042, 0.034];
  const cup = loft(EAR.map((p, i) => add(p, mul(fwd, off[i]))), (t) => earW(Math.min(t, 0.82)) * 0.56, (t) => lerp(0.05, 0.018, Math.pow(t, 0.8)), { ref: [Math.cos(yaw), 0, -Math.sin(yaw)], n: 2.4 });
  const socks = [1, -1].map((s) => ellF(add(eye(s), [0, 0, 0.012]), [0.076, 0.042, 0.054], [0, s * 0.42, s * 0.2]));
  // kohl in the wedjat manner: a tail swept back to the ear, a brow line over it, the drop down the cheek
  const kohl = [1, -1].map((s) => {
    const e = eye(s);
    return Un(0, [
      capF(add(e, [s * 0.055, 0.012, -0.03]), add(e, [s * 0.12, -0.01, -0.19]), 0.02, 0.01),
      capF(add(e, [s * 0.06, 0.075, 0.04]), add(e, [s * 0.11, 0.07, -0.14]), 0.016, 0.008),
      capF(add(e, [s * 0.04, -0.035, 0.0]), add(e, [s * 0.05, -0.13, -0.02]), 0.017, 0.012),
    ]);
  });
  return {
    loc,
    wld,
    f: (x, y, z) => {
      const q = loc(x, y, z);
      return local(q[0], q[1], q[2]) * HK;
    },
    jaw: (x, y, z) => {
      const q = loc(x, y, z);
      return jawLocal(q[0], q[1], q[2]) * HK;
    },
    eye,
    ear,
    cup,
    socks,
    kohl,
  };
}

/** lacquered wood on the head: grain running down the muzzle and back over the skull (wavering round
 *  the eyes), crazed lacquer over it, gilt rings round the muzzle, the black-lacquered nose */
function headWood(q: V, n: V, x: number, y: number, z: number, bias = 0.04) {
  let c = lacq(n, x, y, z, bias);
  if (onR(WOOD, c)) return c;
  if (q[2] > 0.84) return mix(c, BLK.base, sstep(0.84, 0.93, q[2]));
  if (Math.abs(q[2] - 0.5) < 0.016 || Math.abs(q[2] - 0.7) < 0.016) return leaf(n, x, y, z, 0.16);
  const g = 4 * VSD / HK;
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]);
  const across = ay > ax && ay > Math.abs(n[2]) ? q[0] + 0.01 * Math.sin(q[2] * 12) : q[1] + 0.012 * Math.sin(q[2] * 9 + q[0] * 5);
  if (frac(across / g) < 0.22) c = soft(c, 1);
  return c;
}

function buildHead(rb: RBm) {
  const HS = headSet();
  const { loc, wld } = HS;
  const hd = rb.pm('head', 'torso', N);
  const jp = wld([0, 0.035, 0.1]);
  const jaw = rb.pm('jaw', 'head', jp);
  const box: Box = [add(N, [-0.45, -0.45, -0.45]), add(N, [0.45, 0.7, 1.5])];
  const inSock = (q: V) => HS.socks[0](q[0], q[1], q[2]) < 0.024 || HS.socks[1](q[0], q[1], q[2]) < 0.024 || HS.kohl[0](q[0], q[1], q[2]) < 0 || HS.kohl[1](q[0], q[1], q[2]) < 0;
  // ---------------------------------------------------------------- skull
  rast(hd, box, (x, y, z) => smax(HS.f(x, y, z), -HS.jaw(x, y, z), 0.005), (x, y, z, n, d) => {
    const q = loc(x, y, z);
    const dj = HS.jaw(x, y, z);
    if (dj < 0.045) return d > -0.04 && n[1] > -0.6 ? BLK.dk : MOUTH; // a black lip line, the mouth inside
    if (q[2] > 0.92 && Math.abs(q[0]) < 0.06 && q[1] < 0.055) return BLK.dk;
    // the gilt fillet round the skull, under the ears, inlaid with lapis plaques
    if (q[2] < 0.24 && q[1] > 0.262 && q[1] < 0.305 && n[1] < 0.75) {
      const a = Math.atan2(q[0], q[2]) * 0.2;
      if (q[1] < 0.27 || q[1] > 0.297) return GLD.dk;
      return frac(a / (5 * VSD / HK)) < 0.45 ? tone(LAP, n, 0.1) : leaf(n, x, y, z, 0.16);
    }
    return headWood(q, n, x, y, z);
  }, metalFl);
  // eye sockets: carved, then ringed in black kohl with a tail sweeping back
  for (const s of [0, 1]) carve(hd, box, (x, y, z) => {
    const q = loc(x, y, z);
    return HS.socks[s](q[0], q[1], q[2]) * HK;
  });
  repaint(hd, (x, y, z) => inSock(loc(x, y, z)), () => BLK.dk);
  // nostrils
  for (const s of [1, -1]) {
    const nf = ellF([s * 0.026, 0.01, 1.0], [0.012, 0.01, 0.02]);
    carve(hd, boxAround(wld([0, 0.01, 1.0]), 0.12), (x, y, z) => {
      const q = loc(x, y, z);
      return nf(q[0], q[1], q[2]) * HK;
    });
  }
  // the nutcracker's gilt teeth: a row of square teeth under the lip, then the great upper fangs
  const gilt = (_x: number, _y: number, _z: number, n: V) => tone(GLD, n, 0.2);
  for (const s of [1, -1]) {
    for (let z0 = 0.5; z0 <= 0.74; z0 += 0.04) {
      const u = (z0 - 0.3) / 0.42;
      const xl = lerp(0.132, 0.11, u), yl = lerp(-0.02, -0.058, u);
      const tf = ellF([s * xl, yl, z0], [0.013, 0.022, 0.015]);
      rast(hd, boxAround(wld([s * xl, yl, z0]), 0.06), (x, y, z) => {
        const q = loc(x, y, z);
        return tf(q[0], q[1], q[2]) * HK;
      }, gilt, METAL);
    }
    const f0: V = [s * 0.094, -0.01, 0.78], fm: V = [s * 0.092, -0.075, 0.795], f1: V = [s * 0.083, -0.13, 0.785];
    const fa = capF(f0, fm, 0.03, 0.018), fb = capF(fm, f1, 0.018, 0.004);
    rast(hd, boxAround(wld(L3(f0, f1, 0.5)), 0.16), (x, y, z) => {
      const q = loc(x, y, z);
      return Math.min(fa(q[0], q[1], q[2]), fb(q[0], q[1], q[2])) * HK;
    }, gilt, METAL);
  }
  // ---------------------------------------------------------------- jaw
  rast(jaw, box, HS.jaw, (x, y, z, n) => {
    const q = loc(x, y, z);
    const dh = HS.f(x, y, z);
    if (dh < -0.008) return MOUTH;
    if (dh < 0.026 && n[1] > -0.2) return BLK.dk; // lower lip line
    return headWood(q, n, x, y, z, -0.04);
  });
  for (const s of [1, -1]) {
    for (let z0 = 0.42; z0 <= 0.8; z0 += 0.045) {
      const tf = ellF([s * lerp(0.1, 0.06, (z0 - 0.42) / 0.4), -0.02, z0], [0.012, 0.02, 0.014]);
      rast(jaw, boxAround(wld([s * 0.08, -0.02, z0]), 0.07), (x, y, z) => {
        const q = loc(x, y, z);
        return tf(q[0], q[1], q[2]) * HK;
      }, gilt, METAL);
    }
    const lf = capF([s * 0.055, -0.03, 0.86], [s * 0.058, 0.04, 0.875], 0.02, 0.005);
    rast(jaw, boxAround(wld([s * 0.055, 0, 0.86]), 0.12), (x, y, z) => {
      const q = loc(x, y, z);
      return lf(q[0], q[1], q[2]) * HK;
    }, gilt, METAL);
  }
  // ---------------------------------------------------------------- eyes: electric blue, slit pupils, a catch-light
  const e = HS.eye(1);
  const eyeC = wld(e);
  const eye = rb.pm('eye_l', 'head', eyeC);
  const eR = ellF(e, [0.068, 0.037, 0.042], [0, 0.42, 0.2]);
  const eL = toLocal(e, [0, 0.42, 0.2]);
  rast(eye, boxAround(eyeC, 0.14), (x, y, z) => {
    const q = loc(x, y, z);
    return eR(q[0], q[1], q[2]) * HK;
  }, (x, y, z) => {
    const l = eL(...loc(x, y, z));
    if (l[2] < 0.0) return EYE.dk;
    if (Math.abs(l[0]) < 0.011 && Math.abs(l[1]) < 0.03) return EYE.pupil;
    if (l[0] > 0.022 && l[0] < 0.05 && l[1] > 0.008) return EYE.core;
    return Math.hypot(l[0] / 0.068, l[1] / 0.037) < 0.6 ? EYE.hi : EYE.base;
  }, (c) => (c === EYE.pupil ? VF.SOLID : c === EYE.core || c === EYE.hi ? GLOW : VF.SOLID | VF.EMISSIVE));
  // ---------------------------------------------------------------- ears: tall, pinched, squared; lapis cups, gilt caps and cuffs
  const EAR_TOP = 0.985;
  rast(hd, [add(N, [-0.1, 0.1, -0.5]), add(N, [0.55, 1.45, 0.3])], (x, y, z) => {
    const q = loc(x, y, z);
    return Math.max(smax(HS.ear.f(q[0], q[1], q[2]), -HS.cup.f(q[0], q[1], q[2]), 0.012), q[1] - EAR_TOP) * HK;
  }, (x, y, z, n) => {
    const q = loc(x, y, z);
    const [t] = HS.ear.at(q[0], q[1], q[2]);
    if (q[1] > EAR_TOP - 0.02 && n[1] > 0.5) return tone(GLD, n, 0.25);
    if (t > 0.92) return hgold(n, x, y, z);
    if (t < 0.15 && t > 0.06) return Math.abs(t - 0.105) < 0.01 ? GLD.dk : leaf(n, x, y, z);
    if (HS.cup.f(q[0], q[1], q[2]) < 0.016) {
      const [ct] = HS.cup.at(q[0], q[1], q[2]);
      return ct > 0.08 && ct < 0.84 ? (Math.abs(ct - 0.5) < 0.025 ? tone(LAP, n, 0.1) : tone(BLK, n, -0.2)) : leaf(n, x, y, z);
    }
    return headWood([q[1] * 0.4, q[0] + q[2] * 0.5, 0.3], n, x, y, z, 0.02);
  }, metalFl);
  return { HS, eyeC, jawP: jp };
}

// ====================================================================== the hands and controls
/** a long black-lacquered marionette hand hanging from the wrist, closed round the control's grip post
 *  (vertical through G): palm outboard, four long fingers wrapping inboard round the post with gilt
 *  knuckles and long gilt nail guards, the thumb wrapping round behind */
function handInto(s: Sc) {
  const fs: F[] = [ellF(add(G, [0.06, 0.07, -0.005]), [0.04, 0.13, 0.08]), capF(WR, add(G, [0.055, 0.1, 0]), 0.055, 0.05)];
  const knuck: V[] = [];
  const nails: F[] = [];
  for (let i = 0; i < 4; i++) {
    const y = G[1] + 0.075 - i * 0.05 - (i === 3 ? 0.005 : 0);
    const r = 0.026 - i * 0.002;
    const k0: V = [G[0] + 0.05, y + 0.01, G[2] + 0.06], k1: V = [G[0] + 0.0, y, G[2] + 0.075], k2: V = [G[0] - 0.05, y - 0.005, G[2] + 0.035], k3: V = [G[0] - 0.055, y - 0.01, G[2] - 0.02];
    fs.push(capF(k0, k1, r, r * 0.92), capF(k1, k2, r * 0.92, r * 0.85), capF(k2, k3, r * 0.85, r * 0.8));
    knuck.push(k0, k1, k2);
    nails.push(capF(k3, [G[0] - 0.03, y - 0.015, G[2] - 0.075], r * 0.85, 0.004));
  }
  const t0: V = [G[0] + 0.06, G[1] + 0.12, G[2] - 0.06], t1: V = [G[0] + 0.01, G[1] + 0.09, G[2] - 0.075], t2: V = [G[0] - 0.035, G[1] + 0.085, G[2] - 0.05];
  fs.push(capF(t0, t1, 0.03, 0.027), capF(t1, t2, 0.027, 0.024));
  nails.push(capF(t2, [G[0] - 0.06, G[1] + 0.08, G[2] - 0.005], 0.022, 0.004));
  const box = boxAround(add(G, [0, 0.05, 0]), 0.25);
  const hf = Un(0.02, fs);
  rast(s, box, hf, (x, y, z, n) => {
    for (const k of knuck) if (Math.hypot(x - k[0], y - k[1], z - k[2]) < 0.03) return n[1] > 0.6 || n[0] > 0.5 ? tone(GLD, n, 0.25) : leaf(n, x, y, z);
    return lacq(n, x, y, z, 0.1, BLK);
  }, metalFl);
  rast(s, box, Un(0, nails), (x, y, z, n) => hgold(n, x, y, z), METAL);
}
/** the control cross: a turned grip post through the fist, a cross of bars under it, gilt knobs */
function ctrlInto(s: Sc) {
  const bot: V = add(G, [0, -0.2, 0]);
  const post = capF(add(G, [0, 0.1, 0]), bot, 0.022, 0.026);
  rast(s, boxAround(G, 0.24), post, (x, y, z, n) => (frac((y - G[1]) / 0.06) < 0.2 ? GLD.base : lacq(n, x, y, z, 0.1, BLK)), metalFl);
  const bars = Un(0.015, [capF(add(bot, [-0.3, 0, 0]), add(bot, [0.3, 0, 0]), 0.024, 0.024), capF(add(bot, [0, 0, -0.3]), add(bot, [0, 0, 0.3]), 0.022, 0.022), ellF(bot, [0.045, 0.035, 0.045])]);
  rast(s, boxAround(bot, 0.36), bars, (x, y, z, n) => (Math.hypot(x - bot[0], z - bot[2]) < 0.05 ? hgold(n, x, y, z) : lacq(n, x, y, z, 0.1, LAC)), metalFl);
  for (const d of [[-0.32, 0], [0.32, 0], [0, -0.32], [0, 0.32]] as [number, number][]) {
    const c = add(bot, [d[0], 0, d[1]]);
    rast(s, boxAround(c, 0.06), ellF(c, [0.038, 0.038, 0.038]), (x, y, z, n) => hgold(n, x, y, z), METAL);
  }
  return bot;
}

// ====================================================================== build
let memo: RigSpec | null = null;
export function puppeteerRig(): RigSpec {
  return (memo ??= buildPuppeteer());
}

function buildPuppeteer(): RigSpec {
  const rb = new RBm('master_puppets', VSD);
  // ---------------------------------------------------------------- pelvis: hips, the waist ball, the shendyt
  const pel = rb.pm('pelvis', undefined, P);
  const hips = Un(0.06, [ellF([0, P[1] + 0.02, -0.02], [0.25, 0.15, 0.19]), ellF([0.12, P[1] - 0.04, -0.09], [0.13, 0.14, 0.12]), ellF([-0.12, P[1] - 0.04, -0.09], [0.13, 0.14, 0.12])]);
  rast(pel, [[-0.4, 2.1, -0.35], [0.4, 2.6, 0.3]], hips, (x, y, z, n) => lacq(n, x, y, z, -0.1, BLK));
  joint(pel, W, 0.16, [0, 1, 0]);
  const KT = 2.56, KB = 1.86, NP = 14;
  const kiltF: F = (x, y, z) => {
    const t = clamp((KT - y) / (KT - KB), 0, 1);
    const rx = 0.27 + 0.16 * t, rz = 0.22 + 0.11 * t;
    const rip = 0.032 * Math.min(1, t * 1.6) * tri((Math.atan2(x, z) * NP) / (2 * Math.PI));
    const d = (Math.hypot(x / rx, (z + 0.01) / rz) - 1 - rip) * Math.min(rx, rz);
    return Math.max(d, y - KT, KB - y);
  };
  rast(pel, [[-0.55, KB - 0.02, -0.45], [0.55, KT + 0.02, 0.45]], kiltF, (x, y, z, n) => {
    const th = Math.atan2(x, z), rr = Math.hypot(x, z);
    if (y > KT - 9 * VSD) return glyphBand(th * rr, y - (KT - 9 * VSD), VSD, 3) ? BLK.dk : leaf(n, x, y, z); // the inscribed belt
    if (y < KB + 9 * VSD) return glyphBand(th * rr, y - KB, VSD, 7) ? BLK.dk : leaf(n, x, y, z); // the inscribed hem
    const k = tri((th * NP) / (2 * Math.PI));
    if (k > 0.86) return leaf(n, x, y, z, 0.2); // gilt pleat crests
    if (k < 0.12) return BLK.dk;
    return tone(BLK, n, k > 0.5 ? 0.15 : -0.1);
  }, metalFl);
  // the royal apron: lapis and gold stripes in a gilt frame, a fringe of gilt drop beads
  const apF: F = (x, y, z) => {
    const t = clamp((2.5 - y) / 0.6, 0, 1);
    const zc = lerp(0.265, 0.355, t), hw = lerp(0.1, 0.14, t);
    return Math.max(Math.abs(x) - hw, Math.abs(z - zc) - 0.022, y - 2.5, 1.86 - y);
  };
  rast(pel, [[-0.2, 1.84, 0.2], [0.2, 2.52, 0.42]], apF, (x, y, z, n) => {
    const t = clamp((2.5 - y) / 0.6, 0, 1), hw = lerp(0.1, 0.14, t);
    if (n[2] < 0.3) return tone(BLK, n);
    if (y < 1.92) return frac(x / (3 * VSD)) < 0.34 ? BLK.dk : hgold(n, x, y, z);
    if (hw - Math.abs(x) < 1.6 * VSD || y > 2.5 - 1.6 * VSD || (y < 1.95 && y > 1.92)) return leaf(n, x, y, z);
    return frac(x / (4 * VSD) + 0.5) < 0.5 ? tone(LAP, n, 0.1) : leaf(n, x, y, z);
  }, metalFl);

  // ---------------------------------------------------------------- torso: the gaunt carved chest, ribs, neck, collar
  const tor = rb.pm('torso', 'pelvis', W);
  const tfs: F[] = [
    ellF([0, W[1] + 0.2, 0], [0.15, 0.12, 0.13]), // the wasp waist
    ellF([0, W[1] + 0.33, 0.02], [0.19, 0.14, 0.15]), // the hollow belly
    ellF([0, C[1] - 0.08, 0.04], [0.25, 0.2, 0.2]), // the lower ribcage, narrowing to the waist
    ellF([0, C[1] + 0.12, 0.02], [0.34, 0.2, 0.22]), // the upper chest, broad
    capF(add(NB, [0, -0.06, -0.02]), add(N, [0, -0.08, -0.06]), 0.12, 0.1), // the turned neck
  ];
  for (const s of [1, -1]) {
    tfs.push(ellF([s * 0.15, C[1] + 0.13, C[2] + 0.12], [0.17, 0.11, 0.1], [0.12, 0, s * -0.12])); // pectoral
    tfs.push(ellF([s * 0.18, C[1] + 0.1, C[2] - 0.17], [0.16, 0.18, 0.09])); // shoulder blade
    tfs.push(capF([s * 0.08, NB[1] - 0.02, -0.02], [s * (S[0] - 0.1), S[1] + 0.02, -0.01], 0.1, 0.085)); // trapezius
    tfs.push(capF([s * 0.08, C[1] - 0.25, 0.1], [s * 0.3, C[1] + 0.02, 0.0], 0.05, 0.08)); // the flank, cut in under the ribs
  }
  const TF = Un(0.06, tfs);
  const plaque = (x: number, y: number): number => {
    // the tarot XII sigil on the belly: a tau, and a figure hung by one foot (11 x 15 voxels)
    const X = Math.floor(x / VSD + 5.5), Y = Math.floor((W[1] + 0.52 - y) / VSD);
    if (X < 0 || X > 10 || Y < 0 || Y > 14) return -1;
    if (X === 0 || X === 10 || Y === 0 || Y === 14) return 2;
    const M = ['.........', '#########', '....#....', '....#....', '...###...', '....#.#..', '....#..#.', '...###...', '..#####..', '.#..#..#.', '....#....', '...###...', '...###...'];
    return M[Y - 1][X - 1] === '#' ? 2 : 1;
  };
  rast(tor, [[-0.6, W[1] - 0.05, -0.4], [0.6, N[1] + 0.02, 0.45]], TF, (x, y, z, n) => {
    if (y > NB[1] - 0.05) return frac((y - NB[1]) / 0.07) < 0.3 ? leaf(n, x, y, z) : lacq(n, x, y, z, -0.05); // the turned neck, gilt rings
    if (n[2] > 0.4) {
      const pq = plaque(x, y);
      if (pq === 2) return leaf(n, x, y, z, 0.2);
      if (pq === 1) return BLK.dk;
    }
    if (Math.abs(x) < 0.03 && z > 0 && y > W[1] + 0.55 && y < C[1] + 0.24) return leaf(n, x, y, z); // the gilt sternum
    const c = lacq(n, x, y, z, -0.05);
    // the carved ribs: chevrons dropping away from the sternum, a deep groove with a lit lip above
    if (y > C[1] - 0.27 && y < C[1] + 0.2 && Math.abs(x) > 0.04) {
      const r = frac((y + 0.32 * Math.abs(x) - C[1]) / 0.1);
      if (r < 0.3) return LAC.dk;
      if (r < 0.46) return tone(LAC, n, 0.6);
    }
    return c;
  });
  // the usekh: a broad collar of gold, lapis and crimson bead rows over the shoulders, drop beads at its hem
  const colR = (x: number, y: number) => Math.hypot(x / 0.5, (y - NB[1] - 0.04) / 0.34);
  const colF: F = (x, y, z) => Math.max(TF(x, y, z) - 0.03, colR(x, y) - 1, NB[1] - 0.32 - y);
  rast(tor, [[-0.56, NB[1] - 0.34, -0.36], [0.56, NB[1] + 0.2, 0.4]], colF, (x, y, z, n) => {
    const r = colR(x, y);
    const th = Math.atan2(x, NB[1] + 0.04 - y);
    if (r > 0.88) return frac((th * 26) / (2 * Math.PI)) < 0.3 ? BLK.dk : hgold(n, x, y, z); // drop beads
    const band = Math.floor((r - 0.36) / 0.105);
    if (band < 0) return leaf(n, x, y, z, 0.2);
    if (frac((r - 0.36) / 0.105) < 0.16) return GLD.dk;
    const bead = frac((th * (40 + band * 8)) / (2 * Math.PI)) < 0.18;
    switch (band % 4) {
      case 0:
        return leaf(n, x, y, z, 0.2);
      case 1:
        return bead ? GLD.lt : tone(LAP, n, 0.1);
      case 2:
        return hgold(n, x, y, z);
      default:
        return bead ? GLD.base : tone(LAC, n, 0.2);
    }
  }, metalFl);
  rb.sockM('cape_anchor', 'torso', [0, S[1] - 0.02, C[2] - 0.3]);
  eyelet(tor, add(NB, [0, -0.2, 0.3]), [0, 0, 1], 0.03);

  // ---------------------------------------------------------------- head
  const head = buildHead(rb);
  eyelet(rb.sc('head'), head.HS.wld([0, 0.38, 0.02]), [1, 0, 0], 0.045);

  // ---------------------------------------------------------------- arms (left; mirrored)
  const arm = rb.pm('arm_l', 'torso', S);
  joint(arm, S, 0.14, sub(E, S));
  const ua = limbFrame(add(S, [0.01, -0.08, 0]), E, [0.2, 0, 1]);
  const UA = Un(0.04, [capF(add(S, [0.01, -0.06, 0]), add(E, [0, 0.06, 0]), 0.1, 0.068), ellF(add(L3(S, E, 0.36), [0.01, 0, 0.03]), [0.09, 0.2, 0.09]), ellF(add(L3(S, E, 0.45), [0.01, 0, -0.035]), [0.085, 0.19, 0.08])]);
  rast(arm, bbox([S, E], 0.2), UA, limbPaint(ua, { c0: 0.1, c1: 0.1 }), metalFl);
  const fore = rb.pm('fore_l', 'arm_l', E);
  joint(fore, E, 0.105, sub(WR, E));
  const fa = limbFrame(E, WR, [0, 0, 1]);
  const FA = Un(0.04, [capF(add(E, [0, -0.06, 0]), add(WR, [0, 0.05, 0]), 0.08, 0.052), ellF(add(L3(E, WR, 0.28), [0, 0, 0.012]), [0.085, 0.19, 0.08])]);
  rast(fore, bbox([E, WR], 0.18), FA, limbPaint(fa, { c0: 0.1, c1: 0.08, glyph: 2 }), metalFl);
  const hand = rb.pm('hand_l', 'fore_l', WR);
  joint(hand, add(WR, [0, 0.035, 0]), 0.075, [0, 1, 0]);
  handInto(hand);
  eyelet(hand, add(WR, [0.07, 0.02, 0]), [1, 0, 0], 0.03);
  const ctrl = rb.pm('ctrl_l', 'hand_l', G);
  const bot = ctrlInto(ctrl);

  // ---------------------------------------------------------------- legs (left; mirrored)
  const thigh = rb.pm('thigh_l', 'pelvis', H);
  joint(thigh, H, 0.15, sub(K, H));
  const th = limbFrame(H, K, [0, 0, 1]);
  const TH = Un(0.05, [capF(add(H, [0, -0.06, 0]), add(K, [0, 0.08, 0]), 0.125, 0.082), ellF(add(L3(H, K, 0.36), [0.01, 0, 0.04]), [0.115, 0.3, 0.11]), ellF(add(L3(H, K, 0.4), [0.03, 0, -0.04]), [0.1, 0.28, 0.1])]);
  rast(thigh, bbox([H, K], 0.24), TH, limbPaint(th, { c0: 0.08, c1: 0.1, bias: -0.06 }), metalFl);
  const shin = rb.pm('shin_l', 'thigh_l', K);
  joint(shin, K, 0.125, sub(A, K));
  const sh = limbFrame(K, A, [0, 0, 1]);
  const SH = Un(0.04, [capF(add(K, [0, -0.08, 0]), add(A, [0, 0.06, 0]), 0.09, 0.055), ellF(add(L3(K, A, 0.3), [0, 0, -0.035]), [0.095, 0.25, 0.1])]);
  rast(shin, bbox([K, A], 0.2), SH, limbPaint(sh, { c0: 0.09, c1: 0.1, glyph: 5, bias: -0.08 }), metalFl);
  eyelet(shin, add(K, [0, 0.05, 0.125]), [1, 0, 0], 0.03);
  const foot = rb.pm('foot_l', 'shin_l', A);
  joint(foot, A, 0.085, [0, 1, 0]);
  {
    // a long pointed foot drooping on its string, black lacquer with a gilt toe cap and instep band
    const ft = loft([add(A, [0, -0.04, -0.1]), add(A, [0, -0.07, 0.06]), add(A, [0.005, -0.14, 0.2]), add(A, [0.01, -0.22, 0.32]), add(A, [0.012, -0.26, 0.38])], (t) => lerp(0.075, 0.02, Math.pow(t, 1.2)) + 0.015 * Math.sin(t * Math.PI), (t) => lerp(0.07, 0.022, t), { n: 2.6, wedge: 0.12, ref: [1, 0, 0] });
    rast(foot, bbox([A, add(A, [0, -0.3, 0.42])], 0.14), ft.f, (x, y, z, n) => {
      const [t] = ft.at(x, y, z);
      if (t > 0.72) return t < 0.76 ? GLD.dk : hgold(n, x, y, z);
      if (Math.abs(t - 0.4) < 0.05) return Math.abs(t - 0.4) < 0.015 ? GLD.dk : leaf(n, x, y, z);
      return lacq(n, x, y, z, 0.05, BLK);
    }, metalFl);
  }

  // ---------------------------------------------------------------- the tau cross (second root) and its bell
  const tau = rb.pm('tau', undefined, [0, TY, 0]);
  {
    const beam = loft([[-1.34, TY, 0], [-0.6, TY, 0], [0, TY, 0], [0.6, TY, 0], [1.34, TY, 0]], (t) => {
      const e = Math.abs(t - 0.5) * 2;
      return 0.07 + 0.03 * sstep(0.84, 1, e);
    }, (t) => {
      const e = Math.abs(t - 0.5) * 2;
      return 0.14 + 0.12 * Math.pow(sstep(0.82, 1, e), 1.4);
    }, { ref: [0, 0, 1], n: 3.2 });
    const post = capF([0, TY - 0.05, 0], [0, TY - 0.5, 0], 0.055, 0.042);
    const knobs = Un(0.02, [ellF([0, TY - 0.2, 0], [0.072, 0.05, 0.072]), ellF([0, TY - 0.36, 0], [0.066, 0.045, 0.066]), ellF([0, TY - 0.52, 0], [0.07, 0.06, 0.07])]);
    const TBX: Box = [[-1.45, TY - 0.62, -0.2], [1.45, TY + 0.32, 0.2]];
    rast(tau, TBX, Un(0.03, [beam.f, post]), (x, y, z, n) => {
      const ax = Math.abs(x);
      if (ax > 1.12) return ax < 1.16 ? GLD.dk : hgold(n, x, y, z); // flared gilt terminals
      if (y < TY - 0.06 && ax < 0.08) return frac((y - TY) / 0.08) < 0.25 ? leaf(n, x, y, z) : lacq(n, x, y, z, 0.05);
      if (n[2] > 0.55 || n[2] < -0.55) {
        const v = y - (TY - 4.5 * VSD);
        if (v >= 0 && v < 9 * VSD) return glyphBand(x + 2, v, VSD, n[2] > 0 ? 1 : 4) ? BLK.dk : leaf(n, x, y, z, 0.2);
        if (Math.abs(v - 4.5 * VSD) < 6.2 * VSD) return GLD.dk;
      }
      if (ax > 1.06) return leaf(n, x, y, z);
      return lacq(n, x, y, z, 0.05);
    }, metalFl);
    rast(tau, TBX, knobs, (x, y, z, n) => hgold(n, x, y, z), METAL);
    // lapis discs on the terminals, a hanging ring on top
    for (const s of [1, -1]) rast(tau, boxAround([s * 1.24, TY, 0.1], 0.1), ellF([s * 1.24, TY, 0.09], [0.06, 0.06, 0.03]), (_x, _y, _z, n) => tone(LAP, n, 0.15));
    for (const s of [1, -1]) rast(tau, boxAround([s * 1.24, TY, -0.1], 0.1), ellF([s * 1.24, TY, -0.09], [0.06, 0.06, 0.03]), (_x, _y, _z, n) => tone(LAP, n, 0.15));
    eyelet(tau, [0, TY + 0.2, 0], [0, 0, 1], 0.075);
    rast(tau, boxAround([0, TY + 0.1, 0], 0.08), ellF([0, TY + 0.11, 0], [0.05, 0.04, 0.05]), (x, y, z, n) => hgold(n, x, y, z), METAL);
    // eyelets for his own strings under the beam
    for (const s of [1, -1]) {
      eyelet(tau, [s * 0.82, TY - 0.15, 0], [0, 0, 1], 0.035);
      eyelet(tau, [s * 0.3, TY - 0.15, 0], [0, 0, 1], 0.035);
    }
    eyelet(tau, [0, TY - 0.6, 0], [1, 0, 0], 0.04);
  }
  const BX = -1.15;
  const bell = rb.pm('bell', 'tau', [BX, TY - 0.1, 0]);
  {
    const top = TY - 0.24, lip = TY - 0.6;
    eyelet(bell, [BX, TY - 0.15, 0], [0, 0, 1], 0.035);
    rast(bell, boxAround([BX, TY - 0.2, 0], 0.06), capF([BX, TY - 0.17, 0], [BX, top, 0], 0.02, 0.026), (x, y, z, n) => hgold(n, x, y, z, BRZ), METAL);
    // a bell profile: crown, shoulder, waist, flared sound-bow
    const prof = (y: number) => {
      const t = clamp((top - y) / (top - lip), 0, 1);
      return 0.085 + 0.05 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) + 0.075 * Math.pow(sstep(0.55, 1, t), 1.6);
    };
    const bellF: F = (x, y, z) => {
      const r = Math.hypot(x - BX, z);
      const outer = Math.max(r - prof(y), y - top - 0.01, lip - y);
      const inner = Math.max(r - prof(y) + 0.028, lip - 0.02 - y, y - (lip + 0.2));
      return smax(outer, -inner, 0.008);
    };
    rast(bell, [[BX - 0.24, lip - 0.03, -0.24], [BX + 0.24, top + 0.03, 0.24]], bellF, (x, y, z, n) => {
      const t = (top - y) / (top - lip);
      const r = Math.hypot(x - BX, z);
      if (Math.abs(t - 0.5) < 0.09) return glyphBand(Math.atan2(z, x - BX) * r, y - (TY - 0.42 - 4.5 * VSD), VSD, 9) ? BRZ.dk : tone(GLD, n, 0.15);
      if (Math.abs(t - 0.38) < 0.02 || Math.abs(t - 0.62) < 0.02 || Math.abs(t - 0.9) < 0.02) return BRZ.dk;
      return hgold(n, x, y, z, BRZ);
    }, METAL);
    rast(bell, boxAround([BX, lip + 0.06, 0], 0.07), capF([BX, lip + 0.18, 0], [BX, lip + 0.03, 0], 0.012, 0.03), (x, y, z, n) => tone(BRZ, n, -0.1), METAL); // the clapper
  }

  // ---------------------------------------------------------------- symmetry, sockets, meta
  rb.mirrorLR();
  for (const s of [1, -1]) {
    const k = s > 0 ? 'l' : 'r';
    const b = fx(bot, s);
    rb.sockM('tip_a_' + k, 'ctrl_' + k, add(b, [s * -0.32, -0.04, 0]));
    rb.sockM('tip_b_' + k, 'ctrl_' + k, add(b, [s * 0.32, -0.04, 0]));
    rb.sockM('tip_c_' + k, 'ctrl_' + k, add(b, [0, -0.04, -0.32]));
    rb.sockM('tip_d_' + k, 'ctrl_' + k, add(b, [0, -0.04, 0.32]));
    rb.sockM('tau_w_' + k, 'tau', [s * 0.82, TY - 0.19, 0]);
    rb.sockM('tau_k_' + k, 'tau', [s * 0.3, TY - 0.19, 0]);
    rb.sockM('str_w_' + k, 'hand_' + k, fx(add(WR, [0.1, 0.02, 0]), s));
    rb.sockM('str_k_' + k, 'shin_' + k, fx(add(K, [0, 0.09, 0.125]), s));
  }
  const HS = head.HS;
  rb.sockM('tau_head', 'tau', [0, TY - 0.64, 0]);
  rb.sockM('str_head', 'head', HS.wld([0, 0.38 + 0.045 / HK, 0.02]));
  rb.sockM('mouth', 'head', HS.wld([0, -0.02, 0.88]));
  rb.sockM('eye_l', 'head', head.eyeC);
  rb.sockM('eye_r', 'head', fx(head.eyeC, -1));
  rb.sockM('head_top', 'head', HS.wld([0, 0.36, 0]));
  rb.sockM('chest', 'torso', [0, C[1], C[2] + 0.3]);
  const spec = rb.build({});
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, y + 1)));
  const off = (node: V, p: V): V => sub(p, node);
  spec.meta = {
    kind: 'master_puppets',
    boss: true,
    height: +(top * VSD).toFixed(2),
    bodyHeight: +HS.wld([0, 0.985, -0.1])[1].toFixed(2),
    radius: 0.95,
    headY: head.eyeC[1],
    facePivots: { eye_l: head.eyeC, eye_r: fx(head.eyeC, -1), jaw: head.jawP },
    eyes: 'voxel',
    expressions: defaultExpressions(EXPR),
    defaultExpression: 'smug',
    cloth: { cape: [0x2c1214, 0x160a0b, 0xa8822e], capeSize: [1.05, 2.2] },
    // hit spheres (node-local offsets in metres) for bosses/music/MasterOfPuppets.ts
    hit: [
      { node: 'head', offset: off(N, HS.wld([0, 0.17, 0.12])), r: 0.42, part: 'head', weak: 2 },
      { node: 'head', offset: off(N, HS.wld([0, 0.07, 0.62])), r: 0.24, part: 'head', weak: 2 },
      { node: 'torso', offset: off(W, add(C, [0, 0.02, 0])), r: 0.5, part: 'torso' },
      { node: 'torso', offset: off(W, [0, W[1] + 0.2, 0.02]), r: 0.26, part: 'torso' },
      { node: 'pelvis', offset: [0, -0.12, 0.02], r: 0.46, part: 'pelvis' },
      { node: 'thigh_l', offset: off(H, L3(H, K, 0.5)), r: 0.2, part: 'thigh_l' },
      { node: 'thigh_r', offset: off(fx(H, -1), fx(L3(H, K, 0.5), -1)), r: 0.2, part: 'thigh_r' },
      { node: 'shin_l', offset: off(K, L3(K, A, 0.45)), r: 0.16, part: 'shin_l' },
      { node: 'shin_r', offset: off(fx(K, -1), fx(L3(K, A, 0.45), -1)), r: 0.16, part: 'shin_r' },
      { node: 'arm_l', offset: off(S, L3(S, E, 0.5)), r: 0.15, part: 'arm_l' },
      { node: 'arm_r', offset: off(fx(S, -1), fx(L3(S, E, 0.5), -1)), r: 0.15, part: 'arm_r' },
      { node: 'hand_l', offset: off(WR, add(G, [0.02, 0.04, 0])), r: 0.24, part: 'hand_l', weak: 1.5 },
      { node: 'hand_r', offset: off(fx(WR, -1), fx(add(G, [0.02, 0.04, 0]), -1)), r: 0.24, part: 'hand_r', weak: 1.5 },
    ],
  };
  return spec;
}

/** where the tau cross hangs (design metres above the rig origin) */
export const PUPPETEER_TAU_Y = TY;
