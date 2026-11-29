// THE SUNROLLER and its sun ball (the art rules in models/CONTRACT.md, the SDF method of
// enemies/sethos.ts).
//
// The Sunroller (1/34 m, 4.6 m long): a giant horned scarab after Dynastes and Heliocopris, bigger
// than the ball it rolls. Real anatomy, read from the side: a domed, punctured pronotum with a
// thoracic horn arching forward over the head (a golden brush of setae beneath it), a curved head
// horn curling up to meet it; a shovel clypeus with a toothed bronze rake; compound eyes with
// hexagonal facets, a pseudopupil and a light catch, each cut by the canthus; segmented antennae
// (scape, pedicel, beaded funicle) ending in fanned lamellate clubs; mandibles, maxillary and labial
// palps and a golden beard; mahogany elytra with a sutural seam, punctate striae, humeral and apical
// calli and a specular band, the black scutellum between them; five overlapping ventrites and the
// pygidium under the tail. Each leg is coxa, trochanter and femur (golden setae fringe) on the leg
// part, then tibia and a five-segment tarsus with two hook claws on the tib part; the fore-tibiae are
// toothed digging blades, the others carry two carinae of bronze-tipped spines and an apical tuft.
// Rig: body (root) > head (> jaw, eye_l/_r, antenna_l/_r), wing_l/_r (the elytra),
// leg_l1..3 / leg_r1..3 (coxa and femur, pivot at the coxa) > tib_l1..3 / tib_r1..3 (tibia and
// tarsus, pivot at the knee). meta.hit lists the hit spheres, meta.reach how far its front reaches.
//
// The sun ball (1/30 m, 2.72 m across): a packed dung-and-earth sphere wound in bands of umber,
// ochre and clay, each band a step proud of the next with a groove between them, compacted in thin
// strata, with straw fibres laid along the winding and pebbles rolled into it; two of the seams have
// split open on the molten sun inside. Embedded in it: a long bone, a rib, a cattle horn, gold coins and
// a gold sun medallion at the pole.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VoxelModel } from '../../../engine/voxel/VoxelModel';
import { RBm, VF } from './real/sculpt';
import { Box, F, GLOW, L3, METAL, Ramp, Un, V, add, boxAround, capF, carve, clamp, cross, dot, ellF, faceUV, frac, ihash, lerp, lit, loft, mul, nrm, punct, rast, shd, soft, smax, smin, sstep, sub, toLocal, toWorld, tone } from './sdf';
import { bossExpressions } from './tk';

const SHELL: Ramp = { hi: 0xd8c8a6, lt: 0x705a42, base: 0x2a2019, sh: 0x1a1410, dk: 0x0c0907 };
const RIM: Ramp = { hi: 0xf4cc7c, lt: 0xd8a252, base: 0xb07a3c, sh: 0x7e5428, dk: 0x4a3016 };
const LEG: Ramp = { hi: 0x8a664c, lt: 0x5e4130, base: 0x3a291f, sh: 0x251a14, dk: 0x120c0a };
const SETAE: Ramp = { hi: 0xf0c27a, lt: 0xd8a058, base: 0xb47a3a, sh: 0x8a5a28, dk: 0x5a3816 };
const ELY: Ramp = { hi: 0xf0d29a, lt: 0x9a6438, base: 0x5a321c, sh: 0x341c10, dk: 0x160c06 }; // mahogany wing cases
const AMB = { core: 0xfff4d4, hi: 0xffd070, base: 0xff9a2c, dk: 0xb24c10, pupil: 0x240a04 };
const GLD: Ramp = { hi: 0xffe39a, lt: 0xf2c55a, base: 0xd69c2e, sh: 0x9c661a, dk: 0x5c380c };
const IVORY: Ramp = { hi: 0xfbf2dc, lt: 0xf0e2c2, base: 0xdccaa2, sh: 0xb8a27a, dk: 0x7a6a4e };
const set = (...rs: Ramp[]) => new Set<number>(rs.flatMap((r) => [r.hi, r.lt, r.base, r.sh, r.dk]));
const GLOSS = set(SHELL, RIM, GLD, ELY);
const EYE = new Set<number>([AMB.core, AMB.hi, AMB.base, AMB.dk]);
const sfl = (c: number) => (EYE.has(c) ? GLOW : GLOSS.has(c) ? METAL : 0);

const bbox = (pts: V[], m: number): Box => {
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i] - m);
      hi[i] = Math.max(hi[i], p[i] + m);
    }
  return [lo, hi];
};
const along = (p: V, a: V, b: V) => clamp(dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a)), 0, 1);

// ====================================================================== the Sunroller
const VS = 1 / 34;
const B0: V = [0, 1.5, 0];
const TILT = -0.1; // the forebody reared a little
let memo: RigSpec | null = null;
export function sunrollerRig(): RigSpec {
  if (memo) return memo;
  memo = buildSunroller();
  return memo;
}

function buildSunroller(): RigSpec {
  const rb = new RBm('sunroller', VS);
  const bl = toLocal(B0, [TILT, 0, 0]), bw = toWorld(B0, [TILT, 0, 0]);
  const L = (f: F): F => (x, y, z) => {
    const q = bl(x, y, z);
    return f(q[0], q[1], q[2]);
  };
  // ---------------------------------------------------------------- body: domed pronotum, thoracic horn, sternites, pygidium
  const body = rb.pm('body', undefined, B0);
  const pronE = ellF([0, 0.3, 0.68], [1.28, 0.86, 0.92]);
  const notch = ellF([0, 0.0, 1.62], [0.66, 0.5, 0.6]);
  const pronCore: F = (x, y, z) => smax(smax(pronE(x, y, z), -0.3 - y, 0.04), -notch(x, y, z), 0.05);
  // the thoracic horn (Dynastes): from the crown of the pronotum, arching forward over the head
  const thPts: V[] = [[0, 0.8, 0.86], [0, 1.16, 1.28], [0, 1.4, 1.72], [0, 1.48, 2.06], [0, 1.38, 2.34]];
  const thHorn = loft(thPts, (t) => lerp(0.36, 0.045, Math.pow(t, 0.8)), (t) => lerp(0.3, 0.045, Math.pow(t, 0.9)), { n: 2.2 });
  const thTeeth = [1, -1].map((s) => capF([s * 0.04, 1.44, 1.86], [s * 0.16, 1.36, 1.92], 0.055, 0.012));
  const pron: F = (x, y, z) => Math.min(smin(pronCore(x, y, z), thHorn.f(x, y, z), 0.22), thTeeth[0](x, y, z), thTeeth[1](x, y, z));
  // the underbody: meso- and metasternum, then five overlapping ventrites, each a ledge proud at its rear edge
  const ventU = (z: number) => (z + 2.0) / 0.3;
  const under0 = Un(0.12, [ellF([0, -0.22, -0.4], [1.02, 0.42, 1.3]), ellF([0, -0.16, 0.5], [0.74, 0.4, 0.62])]);
  const under: F = (x, y, z) => under0(x, y, z) - (z < 0.1 ? 0.026 * (1 - frac(ventU(z))) : 0);
  const pyg = ellF([0, -0.3, -1.84], [0.56, 0.32, 0.3]);
  const bodyF: F = (x, y, z) => Math.min(pron(x, y, z), under(x, y, z), pyg(x, y, z));
  rast(body, [[-1.6, 0.0, -2.4], [1.6, 3.6, 2.9]], L(bodyF), (x, y, z, n) => {
    const q = bl(x, y, z);
    const dp = pron(q[0], q[1], q[2]);
    if (dp < 0.03 && dp <= under(q[0], q[1], q[2])) {
      if (Math.min(thTeeth[0](q[0], q[1], q[2]), thTeeth[1](q[0], q[1], q[2])) < 0.015) return tone(RIM, n, 0.1);
      const dh = thHorn.f(q[0], q[1], q[2]);
      if (dh < 0.02 && dh < pronCore(q[0], q[1], q[2])) {
        const [t, u, v] = thHorn.at(q[0], q[1], q[2]);
        const H = lerp(0.3, 0.045, Math.pow(t, 0.9));
        // a golden brush of setae under the horn, combed down
        if (v < -0.42 * H && t > 0.3 && t < 0.9) return frac((t * 1.6) / (2 * VS)) < 0.5 ? tone(SETAE, n, 0.15) : tone(SETAE, n, -0.15);
        if (v > 0.55 * H && Math.abs(u) < 0.035) return n[1] > 0.3 ? SHELL.hi : SHELL.lt; // the polished keel
        if (t < 0.32 && frac(t * 16) < 0.16) return SHELL.dk; // rugose wrinkles round the root
        return tone(SHELL, n, 0.04);
      }
      if (notch(q[0], q[1], q[2]) < 0.06 && q[1] > -0.12) return tone(RIM, n, -0.05); // the front margin over the head
      if (q[1] < -0.2) return n[1] < 0 ? RIM.sh : RIM.base; // the lateral margin bead
      if (Math.abs(q[0]) < 0.03 && q[1] > 0.55 && q[2] < 0.7) return SHELL.dk; // the median furrow
      if (Math.abs(q[0]) > 0.26 && Math.abs(q[0]) < 0.56 && n[1] > 0.4) return n[1] > 0.72 ? SHELL.hi : SHELL.lt; // the specular band
      const c = tone(SHELL, n, -0.15);
      const [a, b] = faceUV(q[0], q[1], q[2], n);
      return punct(a, b, VS, 5) ? soft(c, 1) : c;
    }
    if (pyg(q[0], q[1], q[2]) < 0.02 && q[2] < -1.6) {
      // the pygidium: a hard plate below the elytra tips, punctured, a lighter rim
      const c = tone(LEG, n, 0.0);
      return q[1] < -0.5 ? LEG.lt : punct(q[0], q[1], VS, 4) ? shd(LEG, c) : c;
    }
    // ventrites: dark sutures, each plate lit along its proud rear lip, fine striae across
    const c = tone(LEG, n, -0.05);
    if (q[2] < 0.1) {
      const f = frac(ventU(q[2]));
      if (f < 0.12) return LEG.dk;
      if (f < 0.24) return lit(LEG, c);
      return frac(q[0] / (4 * VS)) < 0.25 ? shd(LEG, c) : c;
    }
    return punct(q[0], q[2], VS, 4) ? shd(LEG, c) : c;
  }, sfl);
  // ---------------------------------------------------------------- elytra: glossy wing cases, punctate striae, a sutural seam, calli
  const hinge = bw([0.04, 0.6, 0.1]);
  const wl = rb.pm('wing_l', 'body', hinge);
  const eE = ellF([0.0, 0.1, -0.72], [1.34, 1.06, 1.56]);
  const hum = ellF([0.92, 0.72, 0.38], [0.3, 0.24, 0.32]), api = ellF([0.6, 0.12, -2.0], [0.32, 0.26, 0.24]);
  const phi = (x: number, y: number) => Math.atan2(x, y + 0.25);
  const elyF: F = (x, y, z) => {
    let d = smax(smax(smin(eE(x, y, z), Math.min(hum(x, y, z), api(x, y, z)) + 0.05, 0.16), 0.02 - x, 0.02), -0.38 - y, 0.03);
    const g = Math.abs(frac(phi(x, y) / 0.17) - 0.5) * 2;
    d += 0.022 * sstep(0.74, 0.98, g) * sstep(-0.2, 0.2, y);
    return d;
  };
  rast(wl, [[-0.1, 0.2, -2.4], [1.5, 2.6, 1.0]], L(elyF), (x, y, z, n) => {
    const q = bl(x, y, z);
    const p = phi(q[0], q[1]);
    // the scutellum: a black triangle between the wing-case bases
    if (q[2] > -0.38 && q[0] < 0.2 * clamp((q[2] + 0.38) / 0.4, 0, 1) && q[1] > 0.6) return q[0] > 0.2 * clamp((q[2] + 0.38) / 0.4, 0, 1) - 0.035 ? SHELL.lt : tone(SHELL, n, 0.1);
    if (q[0] < 0.045) return ELY.dk; // the sutural seam
    if (q[0] < 0.09) return n[1] > 0.5 ? ELY.lt : ELY.base; // the raised sutural stria beside it
    if (q[1] < -0.3) return q[1] < -0.35 ? ELY.lt : ELY.sh; // the epipleural rim
    const g = Math.abs(frac(p / 0.17) - 0.5) * 2;
    if (g > 0.8) return frac((q[2] + 3) / (3 * VS)) < 0.34 ? ELY.dk : ELY.sh; // the punctate stria grooves
    if (p > 0.22 && p < 0.58 && n[1] > 0.28) return n[1] > 0.66 ? ELY.hi : ELY.lt; // the specular band
    const c = tone(ELY, n, -0.12);
    // fine punctures in the intervals, and the calli catching a little more light
    if (hum(q[0], q[1], q[2]) < 0.06 || api(q[0], q[1], q[2]) < 0.06) return n[1] > 0.3 ? lit(ELY, c) : c;
    return punct(p * 1.1, q[2], VS, 5) ? shd(ELY, c) : c;
  }, sfl);
  // ---------------------------------------------------------------- head: shovel clypeus with a toothed rake, the curved head horn
  const hp = bw([0, 0.08, 1.42]);
  const head = rb.pm('head', 'body', hp);
  const capsule = ellF([0, 0.06, 1.6], [0.54, 0.3, 0.42]);
  const CC: V = [0, -0.04, 1.92];
  const clyL = toLocal(CC, [0.55, 0, 0]);
  const clyE = ellF([0, 0, 0], [0.66, 0.13, 0.44]);
  const cly: F = (x, y, z) => {
    const q = clyL(x, y, z);
    return smax(clyE(q[0], q[1], q[2]), -0.3 - q[2], 0.06);
  };
  const clyW = toWorld(CC, [0.55, 0, 0]);
  const genae = [1, -1].map((s) => ellF([s * 0.6, -0.02, 1.68], [0.2, 0.14, 0.26]));
  const teethF: F[] = [];
  for (const a of [-1.15, -0.69, -0.23, 0.23, 0.69, 1.15]) {
    const big = Math.abs(a) < 0.5 ? 1.3 : 1;
    const b = clyW([Math.sin(a) * 0.6, -0.02, Math.cos(a) * 0.4]);
    const t = clyW([Math.sin(a) * (0.6 + 0.13 * big), -0.05, Math.cos(a) * (0.4 + 0.13 * big)]);
    teethF.push(capF(b, t, 0.075, 0.012));
  }
  const teeth = Un(0, teethF);
  // the head horn: from the frons forward, then curling up toward the thoracic horn, two knobs on its crest
  const hhPts: V[] = [[0, 0.16, 1.74], [0, 0.44, 2.06], [0, 0.82, 2.26], [0, 1.08, 2.26], [0, 1.24, 2.15]];
  const hHorn = loft(hhPts, (t) => lerp(0.2, 0.045, Math.pow(t, 0.8)), (t) => lerp(0.23, 0.05, t), { n: 2.2 });
  const knobs = [0.42, 0.6].map((t) => {
    const p = L3(hhPts[1], hhPts[3], t);
    return capF(add(p, [0, 0, 0.1]), add(p, [0, 0.02, 0.24 - t * 0.12]), 0.05, 0.012);
  });
  // the canthus: a ridge of the cheek cutting into each eye from the front
  const canthus = [1, -1].map((s) => capF([s * 0.4, 0.1, 1.72], [s * 0.6, 0.12, 1.58], 0.04, 0.026));
  const HL = Un(0.07, [capsule, cly, ...genae, hHorn.f]);
  const eyeC = (s: number): V => [s * 0.5, 0.14, 1.5];
  const sock = [1, -1].map((s) => ellF(eyeC(s), [0.14, 0.16, 0.17]));
  const headF: F = (x, y, z) => Math.min(HL(x, y, z), teeth(x, y, z), knobs[0](x, y, z), knobs[1](x, y, z));
  const hbox: Box = [add(hp, [-1.4, -0.6, -0.6]), add(hp, [1.4, 2.4, 1.6])];
  rast(head, hbox, L(headF), (x, y, z, n) => {
    const q = bl(x, y, z);
    if (teeth(q[0], q[1], q[2]) < 0.015) return tone(RIM, n, 0.15);
    if (Math.min(knobs[0](q[0], q[1], q[2]), knobs[1](q[0], q[1], q[2])) < 0.015) return tone(SHELL, n, 0.25);
    const dh = hHorn.f(q[0], q[1], q[2]);
    if (dh < 0.02 && dh < cly(q[0], q[1], q[2])) {
      const [t, u, v] = hHorn.at(q[0], q[1], q[2]);
      if (v > 0.03 && Math.abs(u) < 0.035) return n[1] > 0 ? SHELL.hi : SHELL.lt; // the polished keel
      if (t < 0.25 && frac(t * 18) < 0.18) return SHELL.dk; // transverse wrinkles at the root
      return tone(SHELL, n, 0.08);
    }
    const dc = cly(q[0], q[1], q[2]);
    if (dc < 0.02) {
      const cq = clyL(q[0], q[1], q[2]);
      const e = Math.hypot(cq[0] / 0.66, cq[2] / 0.44);
      if (e > 0.9 && n[1] > -0.3) return tone(RIM, n, 0.05); // the bronze rake rim
      if (n[1] < -0.3) return LEG.sh;
      const c = tone(SHELL, n, -0.1);
      return punct(cq[0], cq[2], VS, 3) ? soft(c, 1) : c; // the clypeus is rugose, densely punctured
    }
    if (Math.min(canthus[0](q[0], q[1], q[2]), canthus[1](q[0], q[1], q[2])) < 0.01) return tone(SHELL, n, 0.2);
    const c = tone(SHELL, n, 0.0);
    return punct(q[0], q[2], VS, 4) ? soft(c, 1) : c;
  }, sfl);
  for (const f of sock) carve(head, hbox, L(f));
  rast(head, hbox, L(Un(0, canthus)), (_x, _y, _z, n) => tone(SHELL, n, 0.2), sfl);
  // compound eyes: hexagonal facets, a dark pseudopupil, a light catch
  const ec = eyeC(1);
  const eye = rb.pm('eye_l', 'head', bw(ec));
  const eyeF = ellF(add(ec, [-0.012, 0, 0]), [0.13, 0.15, 0.16]);
  const FP = 2.6 * VS;
  rast(eye, boxAround(bw(ec), 0.25), L(eyeF), (x, y, z) => {
    const q = sub(bl(x, y, z), ec);
    if (q[0] < -0.03) return AMB.dk;
    if (q[1] > 0.05 && q[1] < 0.11 && q[2] > 0.02 && q[2] < 0.09) return AMB.core; // the light catch
    if (Math.hypot(q[1] + 0.01, q[2]) < 0.035) return AMB.pupil;
    const row = Math.floor(q[1] / FP);
    const fa = frac(q[2] / FP + (row & 1) * 0.5), fb = frac(q[1] / FP);
    if (fa < 0.3 || fb < 0.3) return AMB.dk; // the facet walls
    return Math.hypot(q[1] / 0.15, q[2] / 0.16) < 0.55 ? AMB.hi : AMB.base;
  }, (c) => (c === AMB.pupil ? VF.SOLID : c === AMB.dk ? VF.SOLID | VF.EMISSIVE : GLOW));
  carve(eye, boxAround(bw(ec), 0.25), L(Un(0, canthus)));
  // ---------------------------------------------------------------- jaw: mandibles, maxillae, segmented palps, a golden beard
  const jp = bw([0, -0.2, 1.72]);
  const jaw = rb.pm('jaw', 'head', jp);
  const mand: F[] = [], palp: F[] = [], beard: F[] = [];
  for (const s of [1, -1]) {
    // a curved, toothed mandible under the clypeus edge
    mand.push(capF([s * 0.3, -0.2, 1.74], [s * 0.3, -0.26, 1.98], 0.09, 0.065), capF([s * 0.3, -0.26, 1.98], [s * 0.1, -0.29, 2.12], 0.065, 0.018), capF([s * 0.24, -0.28, 2.04], [s * 0.17, -0.3, 2.0], 0.03, 0.01));
    // the maxillary palp: four segments hanging forward and down
    const mp: V[] = [[s * 0.42, -0.22, 1.86], [s * 0.5, -0.3, 1.96], [s * 0.54, -0.37, 2.04], [s * 0.55, -0.42, 2.12], [s * 0.54, -0.45, 2.2]];
    for (let k = 0; k < 4; k++) palp.push(capF(L3(mp[k], mp[k + 1], 0.08), L3(mp[k], mp[k + 1], 0.92), 0.04 - k * 0.004, 0.034 - k * 0.004));
    // the labial palp: three shorter segments nearer the middle
    const lp: V[] = [[s * 0.14, -0.34, 1.86], [s * 0.18, -0.42, 1.92], [s * 0.2, -0.47, 1.98], [s * 0.2, -0.5, 2.04]];
    for (let k = 0; k < 3; k++) palp.push(capF(L3(lp[k], lp[k + 1], 0.1), L3(lp[k], lp[k + 1], 0.9), 0.03, 0.026));
    beard.push(capF([s * 0.2, -0.3, 1.78], [s * 0.22, -0.44, 1.84], 0.06, 0.03));
  }
  const mentum = ellF([0, -0.32, 1.8], [0.2, 0.08, 0.12]);
  const MF = Un(0.02, mand), PF = Un(0, palp), BF = Un(0.01, beard);
  rast(jaw, boxAround(jp, 0.8), L((x, y, z) => Math.min(MF(x, y, z), PF(x, y, z), BF(x, y, z), mentum(x, y, z))), (x, y, z, n) => {
    const q = bl(x, y, z);
    if (BF(q[0], q[1], q[2]) < 0.012) return frac(q[0] / (2 * VS)) < 0.5 ? tone(SETAE, n, 0.1) : tone(SETAE, n, -0.1);
    if (PF(q[0], q[1], q[2]) < 0.01) {
      const seg = frac((q[1] + q[2]) / 0.09);
      return seg < 0.16 ? LEG.dk : tone(RIM, n, -0.05); // ringed palp segments
    }
    if (MF(q[0], q[1], q[2]) < 0.012) return q[2] > 1.98 ? tone(RIM, n, 0.05) : tone(LEG, n, 0.05);
    return tone(LEG, n, 0.1);
  }, sfl);
  // ---------------------------------------------------------------- antennae: scape, pedicel, a beaded funicle and a fanned lamellate club
  const a0: V = [0.46, -0.1, 1.8], a1: V = [0.64, -0.04, 1.98], a2: V = [0.86, 0.02, 2.1];
  const ant = rb.pm('antenna_l', 'head', bw(a0));
  const seg: F[] = [capF(a0, a1, 0.045, 0.036), ellF(add(a1, [0.02, 0.005, 0.015]), [0.04, 0.04, 0.04])];
  for (let k = 0; k < 5; k++) seg.push(ellF(L3(a1, a2, 0.18 + k * 0.17), [0.03, 0.03, 0.03]));
  const club: F[] = [];
  for (let k = 0; k < 3; k++) {
    // three flat lamellae fanned one over another
    const o = add(a2, [0, (k - 1) * 0.04, 0]);
    club.push(loft([o, add(o, [0.04, (k - 1) * 0.035, 0.09]), add(o, [0.08, (k - 1) * 0.07, 0.17])], (t) => lerp(0.045, 0.06, t), () => 0.017, { n: 2.4 }).f);
  }
  const SG = Un(0, seg), CL = Un(0, club);
  rast(ant, boxAround(bw(a1), 0.45), L((x, y, z) => Math.min(SG(x, y, z), CL(x, y, z))), (x, y, z, n) => {
    const q = bl(x, y, z);
    if (CL(q[0], q[1], q[2]) < 0.01) return frac(Math.hypot(q[0] - a2[0], q[2] - a2[2]) / (2 * VS)) < 0.34 ? RIM.sh : tone(RIM, n, 0.12); // lamellae, ridged
    return tone(LEG, n, 0.05);
  }, sfl);
  // ---------------------------------------------------------------- legs: coxa, trochanter and femur on the leg part; tibia and tarsus on the tib part
  const legs: { C: V; K: V; T: V; toe: V }[] = [
    { C: [0.6, 1.2, 1.27], K: [1.3, 1.28, 1.8], T: [1.28, 0.12, 2.52], toe: [1.36, 0.04, 2.74] },
    { C: [0.74, 1.1, 0.38], K: [1.66, 1.26, 0.6], T: [2.12, 0.18, 0.32], toe: [2.38, 0.05, 0.78] },
    { C: [0.7, 1.06, -0.48], K: [1.58, 1.22, -1.08], T: [1.98, 0.18, -2.0], toe: [2.22, 0.05, -2.48] },
  ];
  /** chitin paint for a leg segment: striae down its length, joints dark */
  const legPaint = (c: number, s: number, acr: number) => (frac(acr / (4 * VS)) < 0.25 ? shd(LEG, c) : frac(s / (9 * VS)) < 0.1 ? lit(LEG, c) : c);
  const tarsus = (tar: F[], claws: F[], a: V, b: V, r0: number, r1: number) => {
    for (let k = 0; k < 5; k++) {
      const p0 = L3(a, b, k / 5 + 0.01), p1 = L3(a, b, (k + 0.86) / 5);
      tar.push(capF(p0, p1, lerp(r0, r1, k / 5), lerp(r0, r1, k / 5) * 0.8));
    }
    const dir = nrm(sub(b, a));
    for (const side of [-1, 1]) {
      const side3: V = nrm(cross(dir, [0, 1, 0]));
      const m = add(b, add(mul(dir, 0.05), mul(side3, side * 0.03)));
      const t = add(m, add(mul(dir, 0.05), [0, -0.07, 0]));
      claws.push(capF(b, m, r1 * 0.7, r1 * 0.55), capF(m, t, r1 * 0.55, 0.006));
    }
  };
  legs.forEach(({ C, K, T, toe }, i) => {
    const fem = rb.pm(`leg_l${i + 1}`, 'body', C);
    const ax = nrm(sub(K, C));
    const Tr = add(C, mul(ax, 0.3));
    const coxa = ellF(C, [0.3, 0.27, 0.3]), tro = ellF(Tr, [0.19, 0.17, 0.19]);
    const femL = loft([Tr, add(L3(Tr, K, 0.5), [0, 0.03, 0]), K], (t) => lerp(0.21, 0.16, t) * (1 + 0.22 * Math.sin(t * Math.PI)), (t) => lerp(0.15, 0.12, t), { n: 2.4, ref: [0, 1, 0] });
    const fringe = capF(add(Tr, [0, -0.17, 0]), add(K, [-0.02, -0.15, 0]), 0.065, 0.05);
    const femAll: F = (x, y, z) => Math.min(smin(coxa(x, y, z), tro(x, y, z), 0.03), smin(tro(x, y, z), femL.f(x, y, z), 0.03), fringe(x, y, z));
    const flen = Math.hypot(...sub(K, Tr));
    rast(fem, bbox([C, K], 0.42), femAll, (x, y, z, n) => {
      const dF = femL.f(x, y, z), dc = coxa(x, y, z), dt = tro(x, y, z);
      if (fringe(x, y, z) < 0.01 && dF > 0.0) return frac((x + z) / (2 * VS)) < 0.5 ? tone(SETAE, n, 0.12) : tone(SETAE, n, -0.12); // the golden setae fringe
      if (Math.abs(dc - dt) < 0.02 || (Math.abs(dt - dF) < 0.02 && dF < 0.03)) return LEG.dk; // the joint creases
      if (dc < dt && dc < dF) return punct(x, y + z, VS, 4) ? shd(LEG, tone(LEG, n, -0.05)) : tone(LEG, n, -0.05);
      if (dt < dF) return tone(LEG, n, 0.12);
      const [t, u] = femL.at(x, y, z);
      return legPaint(tone(LEG, n, 0.05), t * flen, u);
    }, sfl);
    const tib = rb.pm(`tib_l${i + 1}`, `leg_l${i + 1}`, K);
    const tlen = Math.hypot(...sub(T, K));
    const tar: F[] = [], claws: F[] = [];
    if (i === 0) {
      // the digging fore-tibia: a broad flattened blade, four outer teeth, a golden fringe, an apical spur
      const blade = loft([K, add(L3(K, T, 0.5), [0.05, 0, 0.04]), T], (t) => lerp(0.17, 0.26, t), (t) => lerp(0.14, 0.1, t), { n: 2.4 });
      const tt: F[] = [];
      for (let k = 0; k < 4; k++) {
        const p = L3(K, T, 0.42 + k * 0.17);
        tt.push(capF(add(p, [0.14, 0, 0.02]), add(p, [0.36, -0.04 - k * 0.02, 0.12]), 0.08, 0.014));
      }
      tt.push(capF(add(T, [-0.1, 0.02, 0]), add(T, [-0.16, -0.06, 0.2]), 0.04, 0.008)); // the apical spur
      const TT = Un(0, tt);
      const fr = capF(add(L3(K, T, 0.15), [-0.16, 0, -0.04]), add(L3(K, T, 0.85), [-0.2, 0, -0.04]), 0.05, 0.05);
      const knee = ellF(K, [0.21, 0.21, 0.21]);
      tarsus(tar, claws, add(T, [0.02, -0.02, 0.06]), toe, 0.045, 0.032);
      const TA = Un(0.01, tar), CW = Un(0, claws);
      rast(tib, bbox([K, T, toe], 0.6), (x, y, z) => Math.min(smin(blade.f(x, y, z), knee(x, y, z), 0.05), TT(x, y, z), fr(x, y, z), TA(x, y, z), CW(x, y, z)), (x, y, z, n) => {
        if (CW(x, y, z) < 0.008) return tone(RIM, n, 0.1);
        if (TA(x, y, z) < 0.01) return frac(along([x, y, z], T, toe) * 5) < 0.16 ? LEG.dk : tone(LEG, n, 0.12);
        if (TT(x, y, z) < 0.012) return x > L3(K, T, along([x, y, z], K, T))[0] + 0.26 ? tone(RIM, n, 0.15) : tone(LEG, n, 0.05);
        if (fr(x, y, z) < 0.01 && blade.f(x, y, z) > 0) return frac(y / (2 * VS)) < 0.5 ? tone(SETAE, n, 0.12) : tone(SETAE, n, -0.12);
        if (knee(x, y, z) < 0.01 && blade.f(x, y, z) > 0.01) return tone(LEG, n, 0.15);
        const [t, u] = blade.at(x, y, z);
        return legPaint(tone(LEG, n, 0.05), t * tlen, u);
      }, sfl);
    } else {
      // a spined tibia widening to the apex: two rows of spines, apical spurs, a tuft of setae at the tip
      const tf = Un(0.05, [ellF(K, [0.21, 0.21, 0.21]), capF(K, T, 0.15, 0.21), ellF(L3(K, T, 0.62), [0.17, 0.3, 0.17])]);
      const sp: F[] = [];
      const out = nrm(cross(sub(T, K), [0, 0, i === 1 ? 1 : -1]));
      for (let k = 0; k < 4; k++)
        for (const side of [-1, 1]) {
          const p = add(L3(K, T, 0.24 + k * 0.18), [0, 0, side * 0.08]);
          sp.push(capF(p, add(p, add(mul(out, 0.2 * (i === 1 ? 1 : -1)), [0, 0.04, side * 0.06])), 0.042, 0.007));
        }
      // two ridges round the tibia (the carinae the spines stand on)
      const carinae = [0.42, 0.66].map((t) => ellF(L3(K, T, t), [0.2, 0.05, 0.2]));
      for (const side of [-1, 1]) sp.push(capF(T, add(T, [0.04, -0.12, side * 0.18]), 0.05, 0.01));
      const tuft = ellF(add(T, [0, 0.04, 0]), [0.16, 0.08, 0.16]);
      tarsus(tar, claws, T, toe, 0.085, 0.052);
      const SP = Un(0, sp), TA = Un(0.01, tar), CW = Un(0, claws), CA = Un(0, carinae);
      rast(tib, bbox([K, T, toe], 0.45), (x, y, z) => Math.max(Math.min(smin(tf(x, y, z), CA(x, y, z), 0.03), SP(x, y, z), TA(x, y, z), CW(x, y, z), tuft(x, y, z)), -y), (x, y, z, n) => {
        if (CW(x, y, z) < 0.008) return tone(RIM, n, 0.1);
        if (SP(x, y, z) < 0.01) return along([x, y, z], K, T) > 0 && tf(x, y, z) > 0.06 ? tone(RIM, n, 0.1) : LEG.dk; // dark spines, bronze tips
        if (TA(x, y, z) < 0.01) return frac(along([x, y, z], T, toe) * 5) < 0.16 ? LEG.dk : tone(LEG, n, 0.12);
        if (tuft(x, y, z) < 0.01 && tf(x, y, z) > 0.005) return frac((x + z) / (2 * VS)) < 0.5 ? tone(SETAE, n, 0.1) : tone(SETAE, n, -0.15);
        if (CA(x, y, z) < 0.01 && tf(x, y, z) > -0.005) return tone(LEG, n, 0.2);
        const t = along([x, y, z], K, T);
        const acr = Math.atan2(z - L3(K, T, t)[2], x - L3(K, T, t)[0]) * 0.18;
        return legPaint(tone(LEG, n, 0.05), t * tlen, acr);
      }, sfl);
    }
  });
  rb.mirrorLR();
  // ---------------------------------------------------------------- sockets, meta
  rb.sockM('back', 'body', bw([0, 1.15, -0.5]));
  rb.sockM('head_top', 'head', bw(hhPts[4]));
  rb.sockM('mouth', 'jaw', bw([0, -0.3, 2.1]));
  rb.sockM('eye_l', 'head', bw(eyeC(1)));
  rb.sockM('eye_r', 'head', bw(eyeC(-1)));
  let top = 0, front = 0;
  for (const p of rb.parts)
    p.model.forEach((_x, y, z) => {
      top = Math.max(top, (y + 1) * VS);
      front = Math.max(front, (z + 1) * VS);
    });
  return rb.build({
    height: +top.toFixed(2),
    radius: 1.9,
    length: 4.6,
    kind: 'beetle',
    boss: true,
    headY: bw(eyeC(1))[1],
    // how far in front of its centre the clypeus reaches (the ball sits just beyond it)
    reach: +front.toFixed(2),
    hit: [
      { node: 'body', r: 1.45, part: 'body', offset: sub(bw([0, 0.38, -0.3]), B0) },
      { node: 'body', r: 1.0, part: 'body', offset: sub(bw([0, 0.5, 0.85]), B0) },
      { node: 'head', r: 0.68, part: 'head', weak: 1.6, offset: sub(bw([0, 0.3, 1.85]), hp) },
    ],
    defaultExpression: 'angry',
    expressions: bossExpressions(0.2),
  });
}

// ====================================================================== the sun ball
const BVS = 1 / 30;
const BR = 1.36;
const UMB: Ramp = { hi: 0x8c6644, lt: 0x704e32, base: 0x563a24, sh: 0x3c2818, dk: 0x22160c };
const OCH: Ramp = { hi: 0xcc9e62, lt: 0xb08248, base: 0x8e6434, sh: 0x6a4824, dk: 0x3e2a12 };
const CLAY: Ramp = { hi: 0xae7050, lt: 0x8e5638, base: 0x72402a, sh: 0x542e1e, dk: 0x2e180e };
const MOLTEN = { core: 0xfff2c8, hi: 0xffcf6a, base: 0xff8a26, dk: 0xc04a12 };
const STRAW = { lt: 0xe6cc86, sh: 0xb08c48 };
const PEB: Ramp = { hi: 0xd2cab8, lt: 0xaaa190, base: 0x857c6c, sh: 0x5e5648, dk: 0x332e26 };

function sunBallParts(): RBm {
  const rb = new RBm('sun_ball', BVS);
  const core = rb.pm('core', undefined, [0, 0, 0]);
  const AX = nrm([0.3, 1, 0.22]);
  // band boundaries (latitudes about the winding axis): uneven, as if wound by hand
  const BND = [-1.2, -0.93, -0.69, -0.47, -0.24, -0.03, 0.19, 0.4, 0.63, 0.86, 1.1, 1.3];
  const OFF = [0.02, -0.01, 0.03, 0.0, 0.026, -0.006, 0.032, 0.004, 0.022, -0.01, 0.026, 0.0, 0.016];
  const RAMP = [UMB, OCH, UMB, CLAY, OCH, UMB, OCH, CLAY, UMB, OCH, CLAY, UMB, OCH];
  const SEAMS = new Set([3, 8]);
  const lat = (x: number, y: number, z: number) => Math.asin(clamp(dot([x, y, z], AX) / (Math.hypot(x, y, z) || 1), -1, 1));
  const band = (l: number) => {
    let k = 0;
    while (k < BND.length && l > BND[k]) k++;
    return k;
  };
  const edge = (l: number) => {
    let d = Infinity, s = -1;
    BND.forEach((b, i) => {
      const e = Math.abs(l - b);
      if (e < d) {
        d = e;
        s = i;
      }
    });
    return { d: d * BR, s };
  };
  // the side axes for a longitude (the packed strokes run across each band at a slant)
  const s1 = nrm(cross(AX, [0, 0, 1])), s2 = cross(AX, s1);
  const lon = (x: number, y: number, z: number) => Math.atan2(dot([x, y, z], s2), dot([x, y, z], s1));
  const ballF: F = (x, y, z) => {
    const l = lat(x, y, z);
    const k = band(l);
    const { d, s } = edge(l);
    const groove = (SEAMS.has(s) ? 0.075 : 0.045) * (1 - sstep(0, SEAMS.has(s) ? 0.09 : 0.065, d));
    return Math.hypot(x, y, z) - (BR + OFF[k] - groove);
  };
  // the embedded finds
  const dir = (a: number, b: number): V => {
    const p: V = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)];
    return p;
  };
  const onS = (a: number, b: number, r = BR) => mul(dir(a, b), r);
  const boneA = onS(0.35, 0.42, BR - 0.02), boneB = onS(1.05, -0.12, BR - 0.02);
  const bone = Un(0.05, [capF(boneA, boneB, 0.1, 0.09), ellF(boneA, [0.17, 0.15, 0.17]), ellF(add(boneA, mul(nrm(sub(boneA, boneB)), 0.08)), [0.13, 0.13, 0.13]), ellF(boneB, [0.16, 0.14, 0.16])]);
  const ribPts: V[] = [onS(2.3, 0.55, BR + 0.0), onS(2.55, 0.25, BR + 0.02), onS(2.75, -0.08, BR + 0.02), onS(2.85, -0.42, BR + 0.0)];
  const rib = loft(ribPts, () => 0.075, () => 0.06, { n: 2.2 });
  const hornBase = onS(4.1, -0.25, BR - 0.05), hornDir = nrm(add(dir(4.1, -0.25), [0.2, 0.55, 0.1]));
  const hornPts: V[] = [hornBase, add(hornBase, mul(hornDir, 0.3)), add(add(hornBase, mul(hornDir, 0.55)), [0.0, 0.14, 0.12]), add(add(hornBase, mul(hornDir, 0.68)), [0.06, 0.36, 0.24])];
  const horn = loft(hornPts, (t) => lerp(0.14, 0.025, t), (t) => lerp(0.14, 0.025, t), { n: 2 });
  const coins: F[] = [];
  const coinAt: [number, number][] = [[1.7, 0.25], [1.95, -0.35], [3.3, 0.6], [4.8, 0.15], [5.4, -0.5], [0.2, -0.65], [3.6, -0.75]];
  for (const [a, b] of coinAt) {
    const nrmv = dir(a, b), c = mul(nrmv, BR + 0.0);
    const t1 = nrm(cross(nrmv, [0, 1, 0.3])), t2 = cross(nrmv, t1);
    const tilt = nrm(add(nrmv, mul(t1, 0.6)));
    coins.push((x, y, z) => {
      const d = sub([x, y, z], c);
      const h = dot(d, tilt), r = Math.hypot(dot(d, cross(tilt, t2)), dot(d, t2));
      return Math.max(r - 0.13, Math.abs(h) - 0.028);
    });
  }
  const coinF = Un(0, coins);
  const medC = mul(AX, BR + 0.03);
  const medal: F = (x, y, z) => {
    const d = sub([x, y, z], medC);
    const h = dot(d, AX), r = Math.hypot(...sub(d, mul(AX, h)));
    return Math.max(r - 0.3, Math.abs(h - 0.02 * (1 - r / 0.3)) - 0.05);
  };
  // pebbles rolled into the dung: a spiral scatter over the sphere, clear of the molten seams and the finds
  const peb: F[] = [];
  for (let i = 0; i < 30; i++) {
    const yy = 1 - ((i + 0.5) / 30) * 2, rr = Math.sqrt(1 - yy * yy), th = i * 2.39996;
    const p: V = [Math.cos(th) * rr, yy, Math.sin(th) * rr];
    const e = edge(Math.asin(clamp(dot(p, AX), -1, 1)));
    if (SEAMS.has(e.s) && e.d < 0.2) continue;
    const r = 0.04 + 0.035 * ihash(i, 7, 3);
    peb.push(ellF(mul(p, BR + OFF[band(Math.asin(clamp(dot(p, AX), -1, 1)))] + r * 0.1), [r * 1.2, r, r * 1.1], [ihash(i, 1, 1) * 3, ihash(i, 2, 2) * 3, 0]));
  }
  const pebF = Un(0, peb);
  const all: F = (x, y, z) => Math.min(ballF(x, y, z), bone(x, y, z), rib.f(x, y, z), horn.f(x, y, z), coinF(x, y, z), medal(x, y, z), pebF(x, y, z));
  rast(core, [[-1.7, -1.7, -1.7], [1.7, 1.7, 1.7]], all, (x, y, z, n) => {
    if (coinF(x, y, z) < 0.012) return tone(GLD, n, 0.2);
    if (medal(x, y, z) < 0.012) {
      const d = sub([x, y, z], medC);
      const h = dot(d, AX);
      const pr = sub(d, mul(AX, h));
      const r = Math.hypot(...pr);
      const a = Math.atan2(dot(pr, s2), dot(pr, s1));
      if (r < 0.12) return GLD.hi;
      if (r > 0.14 && r < 0.27 && Math.abs(frac((a * 8) / (Math.PI * 2)) - 0.5) > 0.36) return GLD.lt;
      return tone(GLD, n, 0.0);
    }
    if (bone(x, y, z) < 0.012 || rib.f(x, y, z) < 0.012) return tone(IVORY, n, 0.1);
    if (horn.f(x, y, z) < 0.012) {
      const [t] = horn.at(x, y, z);
      return t > 0.7 ? 0x2a2018 : tone(IVORY, n, 0.0);
    }
    const l = lat(x, y, z);
    const k = band(l);
    const { d, s } = edge(l);
    if (SEAMS.has(s) && d < 0.05) return d < 0.022 ? MOLTEN.core : MOLTEN.hi;
    if (SEAMS.has(s) && d < 0.075) return MOLTEN.base;
    if (pebF(x, y, z) < 0.012) return n[1] > 0.3 || dot(n, nrm([x, y, z])) > 0.8 ? tone(PEB, n, 0.15) : tone(PEB, n, -0.1);
    const R = RAMP[k];
    if (d < 0.03) return R.dk;
    const c = tone(R, n, 0.05);
    // straw: short pale fibres laid along the winding, at most one to a cell, each a little askew
    const LON = lon(x, y, z) * BR, LAT = l * BR;
    const ca = Math.floor(LON / 0.26), cb = Math.floor(LAT / 0.13);
    const h = ihash(ca, cb, k);
    if (h < 0.4 && d > 0.05) {
      const fa = LON - ca * 0.26 - 0.03 - h * 0.12, fb = LAT - cb * 0.13 - 0.065;
      if (fa > 0 && fa < 0.12 && Math.abs(fb - fa * (h - 0.2)) < BVS * 0.55) return fa < 0.025 ? STRAW.sh : STRAW.lt;
    }
    // compacted strata parallel to the band edges, crumbs pressed into them
    if (frac(LAT / (4 * BVS)) < 0.25 && d > 0.06) return punct(LON, LAT, BVS, 3) ? R.dk : shd(R, c);
    if (punct(LON + LAT, LAT, BVS, 5)) return shd(R, c);
    return c;
  }, (c) => (c === MOLTEN.core || c === MOLTEN.hi ? GLOW : c === MOLTEN.base ? VF.SOLID | VF.EMISSIVE : c === GLD.hi || c === GLD.lt || c === GLD.base || c === GLD.sh || c === GLD.dk ? METAL : 0));
  return rb;
}

/** rigged sun ball (the core carries everything) */
export function sunBallRig(): RigSpec {
  return sunBallParts().build({ height: BR * 2, radius: BR, kind: 'ball' });
}

/** static sun ball centred on the origin: `pivot` is the centre in voxel coordinates, `radius` its rolling radius */
export function sunBallModel(): { model: VoxelModel; voxelSize: number; radius: number; pivot: [number, number, number] } {
  const rb = sunBallParts();
  const m = new VoxelModel('sun_ball');
  for (const p of rb.parts) p.model.forEach((x, y, z, c, f) => m.set(x, y, z, c, f));
  return { model: m, voxelSize: rb.voxelSize, radius: BR, pivot: [0, 0, 0] };
}
