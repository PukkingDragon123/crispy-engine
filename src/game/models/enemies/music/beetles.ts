// THE BEETLES: four scarab musicians of Khepri and the war colossus they become
// (the art rules in models/CONTRACT.md, the SDF method of enemies/sethos.ts).
//
// The band (one rig, `beetles_band`, 1/46 m): four upright scarab-headed musicians, 2.7 m to the
// crown, each in his own chitin (emerald rhythm, lapis-violet bass, copper lead, obsidian drums)
// with shared gold piping. The head is the focus: the scarab clypeus is cut and combed into a
// mop-top whose scalloped teeth are the fringe, big modelled amber eyes with a dark pupil and a
// catch-light, a clypeal snout with little mandibles, lamellate gold antennae through the fringe.
// The pronotum is a collarless jacket with gold piping and buttons, the elytra hang as coat
// tails, toothed fore-tibiae end in three-clawed hands, hind legs end in pointed Beatle boots.
// Instruments, all Nile-made:
//   b0 rhythm: a two-bout semi-hollow guitar in amber sunburst with lotus f-holes, ankh headstock
//   b1 bass:   a violin bass in sunburst, played left-handed
//   b2 lead:   an oud (staved pear bowl, sun rosette, bent-back pegbox)
//   b3 drums:  a lapis kit with a gold sun on the bass drum, a brass snare, bronze cymbals, a stool
// Parts per member (prefix b0_..b3_): body (root, the hip) > torso (pronotum) > head > ant_l/_r,
// eye_l/_r; torso > elytra_l/_r, wing_l/_r (hidden until flight), arm_l/_r > fore_l/_r, inst;
// body > leg_l/_r > shin_l/_r. b3_kit is its own root (the boss sets it on the sand under him).
// Sockets: b0_fx..b3_fx (where an instrument's notes leave it). meta: hipY, sitDrop, lieY, hit.
//
// The colossus (`beetles_colossus`, 1/22 m, about 10 m to the top of the sun): Khepri's war
// colossus in lapis, gold and dark bronze. Three big shapes: the sun disc held aloft between its
// raised forelegs, the great scarab head-helm (a toothed clypeus crown of sun rays over a dark face
// with burning amber eyes and gold-edged mandibles) set in a high pronotum collar, and a barrel-drum
// chest with zigzag lacing under the lapis mantle. The band's instruments are fused in: the drum
// chest, the oud (a staved bowl pauldron with its neck down the left arm and the pegbox bent back at
// the elbow), and Maxwell's silver hammer on a fretted guitar-neck haft with a gold ankh headstock.
// Parts: pelvis (root, sternite lames) > thigh/shin/foot; torso > head (> eye_l/_r, mand_l/_r,
// ant_l/_r), disc (spins on Z), sunarm_l/_r > sunfore_l/_r, elytra_l/_r (open in the last phase over
// glowing vents), arm_l/_r > fore_l/_r > fist_l (the claw) / fist_r (the hammer).
// Sockets: chest, disc_c, mouth, muzzle_l/_r (the drumheads), fist_l/_r, head_top. meta.hit lists
// the hit spheres the boss reads.
import type { RigSpec } from '../../../../engine/voxel/Rig';
import { RBm, VF } from '../real/sculpt';
import { Box, F, GLOW, L3, METAL, Ramp, Un, V, add, boxAround, capF, carve, clamp, cross, dot, ellF, frac, fx, lerp, loft, mul, nrm, rast, repaint, smax, smin, sstep, sub, toLocal, toWorld, tone, tri } from '../sdf';
import { bossExpressions } from '../tk';

// ====================================================================== shared palette
const GLD: Ramp = { hi: 0xffe39a, lt: 0xf2c55a, base: 0xd69c2e, sh: 0x9c661a, dk: 0x5c380c };
const LAP: Ramp = { hi: 0x7c9ae6, lt: 0x4c6ece, base: 0x2d48a6, sh: 0x1b2d72, dk: 0x0d163a };
const BRZ: Ramp = { hi: 0x9e7652, lt: 0x775536, base: 0x543a27, sh: 0x37271a, dk: 0x1c130d };
const SLV: Ramp = { hi: 0xf6f8fb, lt: 0xd4dbe4, base: 0xa6b0be, sh: 0x707988, dk: 0x3e444e };
const EBN: Ramp = { hi: 0x5e4c42, lt: 0x42342d, base: 0x2b211d, sh: 0x1b1513, dk: 0x0d0a09 };
const CRM: Ramp = { hi: 0xfdf3dc, lt: 0xf3e5c4, base: 0xe5d1aa, sh: 0xc6ae82, dk: 0x8c7858 };
const AMB = { core: 0xfff4d4, hi: 0xffd070, base: 0xff9a2c, dk: 0xb24c10, pupil: 0x240a04 };
const SUN = { core: 0xfffbea, hi: 0xffe7a0, mid: 0xffbe4a, lo: 0xf68a26, rim: 0xc8381c };
const SUNWOOD = { lt: 0xf0c060, mid: 0xc4742a, dk: 0x5c2a10, back: 0x46220e };
const RAMPS = (...rs: Ramp[]) => new Set<number>(rs.flatMap((r) => [r.hi, r.lt, r.base, r.sh, r.dk]));
const METALS = RAMPS(GLD, SLV);
const EYEGLOW = new Set<number>([AMB.core, AMB.hi, AMB.base, AMB.dk]);
/** flags by colour: gold and silver shine, the amber eyes burn */
const cfl = (c: number) => (EYEGLOW.has(c) ? GLOW : METALS.has(c) ? METAL : 0);

// ====================================================================== small helpers
const bbox = (pts: V[], m: number): Box => {
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i] - m);
      hi[i] = Math.max(hi[i], p[i] + m);
    }
  return [lo, hi];
};
/** an ellipse's signed distance (approximate) in a plane */
const e2 = (a: number, b: number, ra: number, rb: number) => (Math.hypot(a / ra, b / rb) - 1) * Math.min(ra, rb);
/** a 2D outline extruded to half-thickness t with rounded edges r */
const slab = (d2: number, w: number, t: number, r: number) => {
  const a = d2 + r, b = Math.abs(w) - t + r;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r;
};
/** a rounded box in local coordinates */
const rb3 = (q: V, c: V, h: V, r: number) => {
  const a = Math.abs(q[0] - c[0]) - h[0] + r, b = Math.abs(q[1] - c[1]) - h[1] + r, d = Math.abs(q[2] - c[2]) - h[2] + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r;
};
/** an orthonormal frame (u along, v across, w out of the face) at o */
function frame(o: V, u0: V, w0: V) {
  const u = nrm(u0);
  const w = nrm(sub(w0, mul(u, dot(w0, u))));
  const v = cross(w, u);
  return {
    o,
    u,
    v,
    w,
    P: (a: number, b: number, c: number): V => add(o, add(mul(u, a), add(mul(v, b), mul(w, c)))),
    L: (x: number, y: number, z: number): V => {
      const d: V = [x - o[0], y - o[1], z - o[2]];
      return [dot(d, u), dot(d, v), dot(d, w)];
    },
  };
}
type Frame = ReturnType<typeof frame>;
/** parents before children (parts authored against a mirrored parent come out of mirrorLR late) */
function topo(rb: RBm) {
  const out: typeof rb.parts = [];
  const done = new Set<string>();
  let guard = 0;
  while (out.length < rb.parts.length && guard++ < 64)
    for (const p of rb.parts) {
      if (done.has(p.name) || (p.parent && !done.has(p.parent))) continue;
      out.push(p);
      done.add(p.name);
    }
  rb.parts = out;
}
function measureTop(rb: RBm) {
  let top = 0;
  for (const p of rb.parts) p.model.forEach((_x, y) => void (top = Math.max(top, y + 1)));
  return top * rb.voxelSize;
}
/** a lamellate antenna club: three fanned gold leaves at c, opening along `out` */
function clubF(c: V, out: V, up: V, len: number): F {
  const fs: F[] = [];
  for (let k = 0; k < 3; k++) {
    const o = add(c, mul(up, (k - 1) * len * 0.42));
    fs.push(capF(o, add(o, add(mul(out, len), mul(up, (k - 1) * len * 0.25))), len * 0.28, len * 0.2));
  }
  return Un(0.0, fs);
}

// ===================================================================================== the band
const BVS = 1 / 46;
const BJ = {
  A: [0.235, 0.17, -0.05] as V,
  K: [0.27, 0.66, 0.1] as V,
  H: [0.19, 1.15, -0.02] as V,
  P: [0, 1.17, 0] as V,
  W: [0, 1.45, 0] as V,
  S: [0.4, 1.86, 0.03] as V,
  E: [0.5, 1.52, 0.06] as V,
  Wr: [0.5, 1.2, 0.12] as V,
  N: [0, 2.0, 0.1] as V,
};
const MEMBERS: Ramp[] = [
  { hi: 0x74cc8e, lt: 0x2f8c54, base: 0x18522f, sh: 0x0c321a, dk: 0x05180c }, // emerald (rhythm)
  { hi: 0x929ff0, lt: 0x4c5ec4, base: 0x262f80, sh: 0x151a50, dk: 0x080b26 }, // lapis-violet (bass)
  { hi: 0xeca062, lt: 0xb4562c, base: 0x742814, sh: 0x461308, dk: 0x220804 }, // copper (lead)
  { hi: 0x8a7a66, lt: 0x5a4c3c, base: 0x302822, sh: 0x1b1613, dk: 0x0a0807 }, // obsidian (drums)
];
const CHITIN = RAMPS(...MEMBERS);
/** member flags: the chitin is glossy like a jewel beetle, gold shines, the eyes burn */
const mfl = (c: number) => (CHITIN.has(c) ? METAL : cfl(c));
const HAIR: Ramp = { hi: 0x9e6c44, lt: 0x7a5230, base: 0x573721, sh: 0x392313, dk: 0x1c1008 };
const BHEAD_PITCH = 0.1;

function member(rb: RBm, i: number) {
  const P = `b${i}_`;
  const C = MEMBERS[i];
  const J = BJ;
  const chit = (n: V, b = 0) => tone(C, n, b);
  // ---------------------------------------------------------------- body: the abdomen, belly seams
  const body = rb.pm(P + 'body', undefined, J.P);
  const abd = ellF([0, 1.27, -0.06], [0.33, 0.29, 0.3]);
  const hipF = [1, -1].map((s) => ellF(fx(J.H, s), [0.135, 0.13, 0.135]));
  rast(body, [[-0.5, 0.85, -0.5], [0.5, 1.62, 0.45]], Un(0.05, [abd, ...hipF]), (_x, y, z, n) => {
    if (z > 0.06 && y < 1.36 && [1.13, 1.21, 1.29].some((yk) => Math.abs(y - yk) < 0.011)) return C.dk;
    return chit(n, -0.06);
  }, mfl);
  // ---------------------------------------------------------------- torso: the pronotum jacket
  const tor = rb.pm(P + 'torso', P + 'body', J.W);
  const chestE = ellF([0, 1.75, 0.0], [0.43, 0.26, 0.3]);
  const TF = Un(0.06, [
    ellF([0, 1.5, -0.01], [0.27, 0.17, 0.23]),
    chestE,
    ellF([0, 1.72, -0.1], [0.36, 0.25, 0.25]),
    ...[1, -1].map((s) => ellF(fx(J.S, s), [0.12, 0.12, 0.12])),
    capF([0, 1.86, 0.03], [0, 2.03, 0.09], 0.12, 0.1),
  ]);
  rast(tor, [[-0.6, 1.3, -0.45], [0.6, 2.1, 0.45]], TF, (x, y, z, n) => {
    const top = Math.hypot(x / 0.43, (y - 1.75) / 0.26, z / 0.3);
    if (z > 0.02 && y > 1.86 && y < 1.915 && chestE(x, y, z) > -0.03) return GLD.lt; // collar piping
    if (Math.abs(x) < 0.012 && z > 0.12 && y > 1.52 && y < 1.88) return C.dk; // the front opening
    if (top > 0.95 && y < 1.6 && z > -0.05) return GLD.base; // hem piping
    return chit(n, 0.02);
  }, mfl);
  for (const yk of [1.63, 1.72, 1.81]) {
    const zf = 0.3 * Math.sqrt(Math.max(0, 1 - (0.035 / 0.43) ** 2 - ((yk - 1.75) / 0.26) ** 2));
    rast(tor, boxAround([0.035, yk, zf], 0.05), ellF([0.035, yk, zf], [0.024, 0.024, 0.016]), (_x, _y, _z, n) => tone(GLD, n, 0.2), METAL);
  }
  // ---------------------------------------------------------------- head: the clypeus shield combed into a mop-top
  const hd = rb.pm(P + 'head', P + 'torso', J.N);
  const hl = toLocal(J.N, [BHEAD_PITCH, 0, 0]), hw = toWorld(J.N, [BHEAD_PITCH, 0, 0]);
  // under the shield: the head capsule, the cheek plates (genae) and the snout with gold mandibles
  const capsule = ellF([0, 0.17, 0.08], [0.26, 0.21, 0.25]);
  const genae = [1, -1].map((s) => ellF([s * 0.2, 0.07, 0.17], [0.12, 0.12, 0.14]));
  const snout = ellF([0, 0.03, 0.27], [0.14, 0.095, 0.12]);
  // the shield: a broad, flattened scarab clypeus and vertex; its toothed front rim is the fringe
  const shE = ellF([0, 0.23, 0.08], [0.36, 0.25, 0.35]);
  const lobe = (x: number) => 0.5 + 0.5 * Math.cos((x * Math.PI * 2) / 0.075);
  const fringeY = (x: number) => 0.165 + 0.05 * sstep(0.12, 0.26, Math.abs(x)) - 0.022 * lobe(x);
  const cut = (x: number, z: number) => lerp(lerp(-0.03, -0.09, sstep(0.0, -0.25, z)), fringeY(x), sstep(0.15, 0.25, z));
  // the bowl: the dome flares into a skirt that falls over the cheeks and the nape
  const skirt: F = (x, y, z) => {
    const k = 1 + 0.08 * clamp((0.2 - y) / 0.27, 0, 1);
    return Math.max((Math.hypot(x / (0.35 * k), (z - 0.07) / (0.335 * k)) - 1) * 0.33, -0.07 - y, y - 0.24);
  };
  const shield: F = (x, y, z) => smax(smin(shE(x, y, z), skirt(x, y, z), 0.06), cut(x, z) - y, 0.012);
  const under = Un(0.04, [capsule, ...genae, snout]);
  const eyeC = (s: number): V => [s * 0.2, 0.105, 0.29];
  const eyeRot = (s: number): V => [0, s * 0.42, 0];
  const sockets = [1, -1].map((s) => ellF(eyeC(s), [0.09, 0.084, 0.074], eyeRot(s)));
  const mandF = [1, -1].map((s) => capF([s * 0.095, -0.02, 0.34], [s * 0.03, -0.055, 0.42], 0.028, 0.01));
  const H3: F = (x, y, z) => {
    const q = hl(x, y, z);
    return Math.min(under(q[0], q[1], q[2]), shield(q[0], q[1], q[2]), mandF[0](q[0], q[1], q[2]), mandF[1](q[0], q[1], q[2]));
  };
  const hbox: Box = [add(J.N, [-0.45, -0.25, -0.45]), add(J.N, [0.45, 0.7, 0.62])];
  rast(hd, hbox, H3, (x, y, z, n) => {
    const q = hl(x, y, z);
    if (shield(q[0], q[1], q[2]) < 0.006) {
      // combed strands from the crown down to the toothed fringe: two tones in designed bands
      // a few soft combed locks on the sides and fringe; the crown stays one clean glossy plane
      const ph = frac((Math.atan2(q[0], q[2] + 0.08) * 14) / (Math.PI * 2));
      if (q[1] - cut(q[0], q[2]) < 0.02) return n[1] < 0.2 ? HAIR.sh : HAIR.base;
      if (ph < 0.12 && q[1] < 0.36) return HAIR.sh;
      // two broad values: the lit crown and the falling sides (no terraced rings)
      return n[1] > 0.5 ? HAIR.lt : n[1] < -0.25 ? HAIR.sh : HAIR.base;
    }
    if (mandF[0](q[0], q[1], q[2]) < 0.004 || mandF[1](q[0], q[1], q[2]) < 0.004) return GLD.base;
    if (snout(q[0], q[1], q[2]) < 0.006 && q[2] > 0.33 && Math.abs(q[1] + 0.005) < 0.012) return C.dk; // the mouth line
    return snout(q[0], q[1], q[2]) < 0.006 ? tone(C, n, 0.12) : chit(n, 0.0);
  }, mfl);
  for (const sk of sockets) carve(hd, hbox, (x, y, z) => {
    const q = hl(x, y, z);
    return sk(q[0], q[1], q[2]);
  });
  // a gold liner ring round each eye
  repaint(hd, (x, y, z) => {
    const q = hl(x, y, z);
    return Math.min(sockets[0](q[0], q[1], q[2]), sockets[1](q[0], q[1], q[2])) < 0.018 && shield(q[0], q[1], q[2]) > 0.006;
  }, () => GLD.base, METAL);
  // eyes: modelled amber irises, a dark pupil, a white catch-light
  const ec = eyeC(1), eRot = eyeRot(1);
  const eyeW = hw(ec);
  const eye = rb.pm(P + 'eye_l', P + 'head', eyeW);
  const eyeF = ellF(add(ec, [0, 0, -0.006]), [0.082, 0.077, 0.066], eRot);
  const eyeL = toLocal(ec, eRot);
  rast(eye, boxAround(eyeW, 0.12), (x, y, z) => {
    const q = hl(x, y, z);
    return eyeF(q[0], q[1], q[2]);
  }, (x, y, z) => {
    const q = eyeL(...hl(x, y, z));
    const r = Math.hypot(q[0] / 0.082, (q[1] + 0.008) / 0.077);
    if (q[2] < 0.015) return AMB.dk;
    if (q[1] > 0.04) return AMB.dk; // the hooded upper lid: a cool, half-lidded look
    if (q[0] > 0.018 && q[0] < 0.046 && q[1] > 0.012 && q[1] < 0.04) return 0xffffff;
    if (Math.abs(q[0]) < 0.013 && Math.abs(q[1] + 0.006) < 0.05) return AMB.pupil; // a slit pupil
    return r < 0.62 ? AMB.hi : AMB.base;
  }, (c) => (c === 0xffffff ? VF.SOLID | VF.GLOW : c === AMB.pupil ? VF.SOLID | VF.METAL : VF.SOLID | VF.EMISSIVE));
  // ---------------------------------------------------------------- antennae from under the fringe, out past the eyes
  const ab: V = [0.27, 0.15, 0.24], am: V = [0.39, 0.29, 0.3], at: V = [0.44, 0.37, 0.33];
  const ant = rb.pm(P + 'ant_l', P + 'head', hw(ab));
  const antF = Un(0.01, [capF(ab, am, 0.022, 0.019), capF(am, at, 0.019, 0.017), clubF(at, nrm([0.6, 0.45, 0.4]), [0, 1, 0], 0.1)]);
  rast(ant, boxAround(hw(am), 0.32), (x, y, z) => {
    const q = hl(x, y, z);
    return antF(q[0], q[1], q[2]);
  }, (x, y, z, n) => {
    const q = hl(x, y, z);
    return Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]) < 0.035 ? C.dk : q[1] > at[1] - 0.04 ? tone(GLD, n, 0.15) : C.dk;
  }, mfl);
  // ---------------------------------------------------------------- elytra: the coat tails
  const ely = rb.pm(P + 'elytra_l', P + 'torso', [0.03, 1.9, -0.2]);
  const eE = ellF([0.205, 1.3, -0.27], [0.25, 0.68, 0.18], [0.06, 0, -0.07]);
  const eF: F = (x, y, z) => smax(eE(x, y, z), 0.012 - x, 0.01);
  rast(ely, [[-0.05, 0.5, -0.5], [0.55, 2.02, 0.0]], eF, (x, y, z, n) => {
    const t = Math.hypot((x - 0.205) / 0.25, (y - 1.3) / 0.68);
    if (x < 0.03) return C.dk; // the suture
    if (t > 0.9 && n[2] < 0.3) return GLD.base; // the gold-piped margin
    if (n[2] < -0.2 && (Math.abs(x - 0.11) < 0.008 || Math.abs(x - 0.2) < 0.008 || Math.abs(x - 0.29) < 0.008)) return C.sh; // striae
    return chit(n, 0.05);
  }, mfl);
  // ---------------------------------------------------------------- wings: amber membranes, folded away
  const wing = rb.pm(P + 'wing_l', P + 'torso', [0.05, 1.84, -0.32]);
  const wF: F = (x, y, z) => {
    const t = clamp((1.84 - y) / 1.1, 0, 1);
    const w = 0.04 + Math.sin(t * Math.PI) * 0.42 + t * 0.05;
    return Math.max(Math.abs(z + 0.36) - 0.01 - 0.012 * (1 - t), x - w, 0.03 - x, y - 1.86, 0.72 - y);
  };
  rast(wing, [[0.0, 0.68, -0.42], [0.6, 1.9, -0.3]], wF, (x, y) => {
    const a = Math.atan2(x - 0.04, 1.84 - y);
    const vein = Math.abs(frac(a * 5.5) - 0.5) > 0.44 || x < 0.06 || Math.abs(Math.hypot(x - 0.04, 1.84 - y) - 0.6) < 0.012;
    return vein ? 0x6a3a12 : 0xe8b45a;
  }, (c) => (c === 0x6a3a12 ? VF.SOLID : VF.SOLID | VF.SOFTAO | VF.EMISSIVE));
  // ---------------------------------------------------------------- arms: femur, toothed tibia, a clawed hand
  const arm = rb.pm(P + 'arm_l', P + 'torso', J.S);
  rast(arm, bbox([J.S, J.E], 0.22), Un(0.04, [ellF(J.S, [0.13, 0.13, 0.13]), capF(J.S, J.E, 0.12, 0.088), ellF(L3(J.S, J.E, 0.42), [0.115, 0.16, 0.11])]), (_x, _y, _z, n) => chit(n), mfl);
  const fore = rb.pm(P + 'fore_l', P + 'arm_l', J.E);
  const Hc = add(J.Wr, [0, -0.07, 0.04]);
  const tib = loft([J.E, L3(J.E, J.Wr, 0.5), J.Wr], (t) => lerp(0.1, 0.078, t), (t) => lerp(0.076, 0.058, t), { n: 2.4 });
  const foreF: F[] = [tib.f, ellF(J.E, [0.09, 0.09, 0.09]), ellF(Hc, [0.07, 0.065, 0.065])];
  const claws: F[] = [];
  for (let k = 0; k < 3; k++) {
    const o = add(Hc, [(k - 1) * 0.035, -0.03, 0.03]);
    const m = add(o, [(k - 1) * 0.012, -0.06, 0.05]);
    const t = add(m, [0, -0.05, 0.02]);
    foreF.push(capF(o, m, 0.026, 0.022));
    claws.push(capF(m, t, 0.02, 0.006));
  }
  const thumb = capF(add(Hc, [-0.05, 0.01, 0.02]), add(Hc, [-0.07, -0.06, 0.07]), 0.022, 0.008);
  claws.push(thumb);
  for (let k = 0; k < 3; k++) {
    const p = L3(J.E, J.Wr, 0.3 + k * 0.22);
    claws.push(capF(add(p, [0.06, 0, -0.01]), add(p, [0.11, -0.03, -0.02]), 0.018, 0.004));
  }
  if (i === 3) {
    // the drumsticks: pale wood with a bead tip, held forward
    foreF.push(capF(add(Hc, [0.0, -0.03, 0.03]), add(Hc, [-0.06, -0.08, 0.46]), 0.014, 0.011));
  }
  const FF = Un(0.03, foreF), CL = Un(0.0, claws);
  rast(fore, bbox([J.E, J.Wr, add(Hc, [-0.06, -0.08, 0.48])], 0.16), (x, y, z) => Math.min(FF(x, y, z), CL(x, y, z)), (x, y, z, n) => {
    if (CL(x, y, z) < 0.003) return y < Hc[1] - 0.06 || x > J.Wr[0] + 0.05 ? tone(GLD, n, 0.1) : C.dk;
    if (i === 3 && z > Hc[2] + 0.06) return z > Hc[2] + 0.4 ? CRM.hi : CRM.base;
    return chit(n);
  }, mfl);
  // ---------------------------------------------------------------- legs: thigh, shin and a Beatle boot
  const leg = rb.pm(P + 'leg_l', P + 'body', J.H);
  rast(leg, bbox([J.H, J.K], 0.22), Un(0.04, [ellF(J.H, [0.145, 0.145, 0.145]), capF(J.H, J.K, 0.15, 0.11), ellF(L3(J.H, J.K, 0.4), [0.15, 0.22, 0.15])]), (_x, _y, _z, n) => chit(n, -0.04), mfl);
  const shin = rb.pm(P + 'shin_l', P + 'leg_l', J.K);
  const boot = loft([[J.A[0], 0.12, J.A[2] - 0.11], [J.A[0] + 0.005, 0.09, J.A[2] + 0.06], [J.A[0] + 0.015, 0.06, J.A[2] + 0.22], [J.A[0] + 0.02, 0.04, J.A[2] + 0.33]], (t) => lerp(0.085, 0.028, Math.pow(t, 1.2)), (t) => lerp(0.1, 0.035, t), { n: 2.4 });
  const heel = (x: number, y: number, z: number) => rb3([x, y, z], [J.A[0], 0.035, J.A[2] - 0.085], [0.055, 0.035, 0.05], 0.01);
  const bootF: F = (x, y, z) => Math.max(Math.min(boot.f(x, y, z), heel(x, y, z)), -y);
  const shinF = Un(0.035, [ellF(add(J.K, [0, 0, 0.02]), [0.12, 0.12, 0.12]), capF(J.K, J.A, 0.11, 0.08), ellF(add(L3(J.K, J.A, 0.3), [0, 0, -0.03]), [0.105, 0.17, 0.105])]);
  rast(shin, [[J.A[0] - 0.2, -0.01, -0.3], [J.A[0] + 0.25, J.K[1] + 0.15, 0.45]], (x, y, z) => smin(shinF(x, y, z), bootF(x, y, z), 0.03), (x, y, z, n) => {
    if (bootF(x, y, z) < 0.006 || y < 0.2) return y < 0.012 ? EBN.dk : tone(EBN, n, 0.1);
    return chit(n, -0.02);
  }, mfl);
  // ---------------------------------------------------------------- the instrument
  if (i === 3) drumKit(rb, P);
  else instrument(rb, P, i);
}

/** the guitars and the oud: sculpted in a frame (a along the neck, b across, c out of the face) */
function instrument(rb: RBm, P: string, i: number) {
  const inst = rb.pm(P + 'inst', P + 'torso', [0, 1.45, 0.3]);
  const left = i === 1;
  const Fr: Frame = i === 2 ? frame([-0.16, 1.33, 0.46], [0.84, 0.46, 0.12], [0.05, 0.1, 1]) : frame([left ? 0.17 : -0.17, 1.35, 0.42], [left ? -0.85 : 0.85, 0.48, 0.1], [0, 0.12, 1]);
  const L = Fr.L;
  const neckEnd = i === 1 ? 1.24 : i === 0 ? 1.18 : 0.74;
  const neck = (q: V) => rb3(q, [(0.46 + neckEnd) / 2, 0, 0.018], [(neckEnd - 0.46) / 2, 0.04, 0.026], 0.01);
  let shape: (q: V) => number;
  let paint: (q: V, n: V) => number;
  if (i !== 2) {
    // two-bout bodies: the rhythm semi-hollow, the violin bass with its C-bouts
    const outline = (a: number, b: number) => {
      let d = i === 0 ? smin(e2(a, b, 0.25, 0.275), e2(a - 0.33, b, 0.2, 0.215), 0.07) : smin(e2(a, b, 0.24, 0.26), e2(a - 0.36, b, 0.18, 0.2), 0.06);
      if (i === 1) d = smax(d, -e2(a - 0.19, Math.abs(b) - 0.27, 0.075, 0.075), 0.02);
      return d;
    };
    const head = (q: V) => {
      if (i === 1) return rb3(q, [1.33, 0, 0.018], [0.09, 0.06, 0.022], 0.02);
      // the ankh headstock: stem, crossbar, loop
      const [a, b, c] = q;
      const stem = rb3(q, [1.23, 0, 0.018], [0.06, 0.034, 0.022], 0.008);
      const bar = rb3(q, [1.29, 0, 0.018], [0.024, 0.12, 0.022], 0.008);
      const loop = Math.max(Math.abs(e2(a - 1.41, b, 0.095, 0.075)) - 0.025, Math.abs(c - 0.018) - 0.022);
      return Math.min(stem, bar, loop);
    };
    shape = (q) => Math.min(slab(outline(q[0], q[1]), q[2], i === 1 ? 0.06 : 0.05, 0.02), neck(q), head(q));
    paint = (q, n) => {
      const [a, b, c] = q;
      const d2 = outline(a, b);
      if (a > neckEnd - 0.01) {
        if (i === 1 && Math.abs(Math.abs(b) - 0.075) < 0.02 && Math.abs(frac((a - 1.26) / 0.07) - 0.5) < 0.3) return SLV.lt;
        return i === 1 ? tone(EBN, n, 0.1) : tone(GLD, n, 0.2);
      }
      if (a > 0.46 && d2 > -0.005) {
        // the neck: ebony, gold frets, two silver strings
        if (c > 0.03) {
          if (frac((a - 0.47) / 0.068) < 0.14) return GLD.lt;
          if (Math.abs(Math.abs(b) - 0.017) < 0.009) return SLV.base;
        }
        return tone(EBN, n, 0.1);
      }
      if (c < -0.03) return SUNWOOD.back;
      if (d2 > -0.016) return CRM.base; // binding
      if (c > 0.02) {
        if (Math.abs(a + 0.06) < 0.018 && Math.abs(b) < 0.1) return GLD.lt; // bridge
        if (a > -0.21 && a < -0.12 && Math.abs(b) < 0.045) return GLD.base; // tailpiece
        if (Math.abs(b) < 0.012 && a > -0.12 && a < 0.48) return SLV.lt; // strings over the body
        if (i === 0 && Math.abs(Math.abs(b) - 0.145 - 0.02 * Math.sin((a - 0.18) * 16)) < 0.016 && a > 0.08 && a < 0.34) return 0x1a0c06; // lotus f-holes
        if (i === 0 && b < -0.07 && b > -0.21 && a > 0.04 && a < 0.3) return LAP.base; // pickguard
        if (i === 1 && b > 0.07 && b < 0.18 && a > 0.2 && a < 0.36) return EBN.base;
      }
      return d2 > -0.045 ? SUNWOOD.dk : d2 > -0.1 ? SUNWOOD.mid : SUNWOOD.lt;
    };
  } else {
    // the oud: a staved pear bowl behind a pale soundboard, a short neck, the pegbox bent back
    const bowlA = ellF([-0.04, 0, 0.02], [0.4, 0.27, 0.25]);
    const bowlB = ellF([0.3, 0, 0.02], [0.22, 0.13, 0.12]);
    const bowl = (q: V) => Math.max(smin(bowlA(q[0], q[1], q[2]), bowlB(q[0], q[1], q[2]), 0.1), q[2] - 0.025);
    const pb0: V = [0.73, 0, 0.012], pb1: V = [0.82, 0, -0.07], pb2: V = [0.92, 0, -0.2];
    const pegbox = Un(0.02, [capF(pb0, pb1, 0.04, 0.037), capF(pb1, pb2, 0.037, 0.032)]);
    const pegs: F[] = [];
    for (let k = 0; k < 4; k++) {
      const p = L3(pb1, pb2, k / 3);
      for (const sb of [1, -1]) pegs.push(capF(p, add(p, [0, sb * 0.075, 0.01]), 0.013, 0.016));
    }
    const pegF = Un(0, pegs);
    shape = (q) => Math.min(bowl(q), neck(q), pegbox(q[0], q[1], q[2]), pegF(q[0], q[1], q[2]));
    paint = (q, n) => {
      const [a, b, c] = q;
      if (pegF(a, b, c) < 0.004) return tone(GLD, n, 0.2);
      if (a > 0.42) {
        if (pegbox(a, b, c) < 0.004 && a > 0.72) return tone(EBN, n, 0.15);
        return c > 0.03 ? EBN.base : tone(EBN, n, 0.1);
      }
      if (n[2] > 0.6 && c > -0.03) {
        const r = Math.hypot(a - 0.12, b);
        if (r < 0.03) return 0x2a1408;
        if (r < 0.085) return Math.round((Math.atan2(b, a - 0.12) * 6) / Math.PI) % 2 === 0 ? GLD.lt : GLD.base; // the gold sun rosette
        if (Math.abs(a + 0.28) < 0.022 && Math.abs(b) < 0.11) return EBN.base; // bridge
        if (Math.abs(b) < 0.01 && a > -0.28 && a < 0.42) return SLV.lt;
        return Math.hypot((a + 0.04) / 0.4, b / 0.27) > 0.88 ? 0x8a4c22 : 0xd6ac70; // spruce, a dark purfling edge
      }
      // staves: alternating woods with dark seams, running the length of the bowl
      const ph = frac((Math.atan2(b, -c + 0.02) / Math.PI) * 4.5 + 0.5);
      if (ph < 0.08) return 0x2a1408;
      return Math.floor((Math.atan2(b, -c + 0.02) / Math.PI) * 4.5 + 0.5) % 2 === 0 ? (n[1] > 0.3 ? 0xd08a44 : 0xb06c30) : n[1] > 0.3 ? 0x8a4c22 : 0x703a18;
    };
  }
  const tip = Fr.P(1.55, 0, 0), tail = Fr.P(-0.45, 0, 0);
  rast(inst, bbox([tip, tail, Fr.o], 0.42), (x, y, z) => shape(L(x, y, z)), (x, y, z, n) => paint(L(x, y, z), [dot(n, Fr.u), dot(n, Fr.v), dot(n, Fr.w)]), cfl);
  rb.sockM(P + 'fx', P + 'torso', Fr.P(0.05, 0, 0.12));
}

/** the drummer's kit on the sand in front of him, and his stool (root part; the boss sets it under him) */
function drumKit(rb: RBm, P: string) {
  const kit = rb.pm(P + 'kit', undefined, [0, 0, 0]);
  const BRASS: Ramp = { hi: 0xffe7a4, lt: 0xe8c066, base: 0xc8963a, sh: 0x8e621e, dk: 0x52360e };
  const leg3 = (c: V, top: number, r: number, spread: number): F => {
    const fs: F[] = [capF([c[0], top, c[2]], [c[0], 0.18, c[2]], 0.016, 0.016)];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      fs.push(capF([c[0], 0.2, c[2]], [c[0] + Math.cos(a) * spread, 0.008, c[2] + Math.sin(a) * spread], 0.014, 0.012));
    }
    return Un(0, fs);
  };
  // drums along Y (snare, floor tom): shell, two hoops
  const drumY = (c: V, R: number, h: number) => {
    const shell: F = (x, y, z) => {
      const a = Math.hypot(x - c[0], z - c[2]) - R, b = Math.abs(y - c[1]) - h;
      return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - 0.004;
    };
    const hoop: F = (x, y, z) => Math.hypot(Math.hypot(x - c[0], z - c[2]) - R - 0.004, Math.abs(y - c[1]) - h + 0.012) - 0.018;
    return { shell, hoop };
  };
  const snare = drumY([0.42, 0.72, 0.4], 0.19, 0.07);
  const tom = drumY([-0.47, 0.58, 0.34], 0.23, 0.15);
  // the bass drum along Z, its head to the front
  const BD: V = [0, 0.47, 0.84];
  const bass: F = (x, y, z) => {
    const a = Math.hypot(x - BD[0], y - BD[1]) - 0.45, b = Math.abs(z - BD[2]) - 0.2;
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0));
  };
  const bassHoop: F = (x, y, z) => Math.hypot(Math.hypot(x - BD[0], y - BD[1]) - 0.452, Math.abs(z - BD[2]) - 0.185) - 0.026;
  const lugs: F[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    lugs.push(capF([Math.cos(a) * 0.46, BD[1] + Math.sin(a) * 0.46, BD[2] - 0.1], [Math.cos(a) * 0.46, BD[1] + Math.sin(a) * 0.46, BD[2] + 0.1], 0.02, 0.02));
  }
  const spurs = Un(0, [capF([0.36, 0.3, 1.0], [0.5, 0.008, 1.12], 0.016, 0.014), capF([-0.36, 0.3, 1.0], [-0.5, 0.008, 1.12], 0.016, 0.014)]);
  // cymbals: lathe-turned bronze dishes with a domed bell
  const cym = (c: V, R: number, rot: V) => {
    const lc = toLocal(c, rot);
    return (x: number, y: number, z: number) => {
      const q = lc(x, y, z);
      const r = Math.hypot(q[0], q[2]);
      const ys = -0.035 * Math.pow(r / R, 1.4) + (r < 0.055 ? 0.028 * Math.sqrt(1 - (r / 0.055) ** 2) : 0);
      return Math.max(Math.abs(q[1] - ys) - 0.009, r - R);
    };
  };
  const hatC: V = [0.7, 1.02, 0.36], crashC: V = [-0.62, 1.38, 0.62];
  const hat1 = cym(hatC, 0.19, [0, 0, 0]), hat2 = cym(add(hatC, [0, -0.04, 0]), 0.19, [Math.PI, 0, 0]);
  const crash = cym(crashC, 0.28, [-0.3, 0, 0.18]);
  const stands = Un(0, [leg3([0.42, 0, 0.4], 0.66, 0.017, 0.2), leg3([0.7, 0, 0.36], 1.0, 0.017, 0.22), leg3([-0.62, 0, 0.62], 1.34, 0.017, 0.24)]);
  const tomLegs = Un(0, [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + 0.9;
    return capF([-0.47 + Math.cos(a) * 0.24, 0.5, 0.34 + Math.sin(a) * 0.24], [-0.47 + Math.cos(a) * 0.3, 0.008, 0.34 + Math.sin(a) * 0.3], 0.016, 0.014);
  }));
  const seatY = 0.44;
  const seat: F = (x, y, z) => rb3([Math.hypot(x, z + 0.06), y, 0], [0, seatY - 0.035, 0], [0.22, 0.04, 1], 0.03);
  const stool = Un(0, [capF([0, seatY - 0.06, -0.06], [0, 0.2, -0.06], 0.022, 0.022), ...[0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    return capF([0, 0.22, -0.06], [Math.cos(a) * 0.22, 0.008, -0.06 + Math.sin(a) * 0.22], 0.016, 0.014);
  })]);
  const parts: [F, (x: number, y: number, z: number, n: V) => number][] = [
    [bass, (x, y, z, n) => {
      if (z > BD[2] + 0.19) {
        // the front head: a gold sun with rays in a lapis ring on cream
        const r = Math.hypot(x - BD[0], y - BD[1]);
        const a = Math.atan2(y - BD[1], x - BD[0]);
        if (r < 0.13) return GLD.lt;
        if (r < 0.29 && r > 0.16 && Math.abs(frac((a * 8) / (Math.PI * 2)) - 0.5) > 0.38) return GLD.base;
        if (r > 0.36 && r < 0.4) return LAP.base;
        return CRM.hi;
      }
      if (z < BD[2] - 0.19) return CRM.base;
      return tone(LAP, n, 0.05);
    }],
    [bassHoop, (_x, _y, _z, n) => tone(GLD, n, 0.15)],
    [Un(0, lugs), (_x, _y, _z, n) => tone(GLD, n, 0.25)],
    [snare.shell, (_x, y, _z, n) => (y > 0.785 ? CRM.hi : tone(BRASS, n, 0.1))],
    [snare.hoop, (_x, _y, _z, n) => tone(SLV, n, 0.1)],
    [tom.shell, (_x, y, _z, n) => (y > 0.725 ? CRM.hi : tone(LAP, n, 0.05))],
    [tom.hoop, (_x, _y, _z, n) => tone(GLD, n, 0.15)],
    [hat1, (x, _y, z) => (Math.round(Math.hypot(x - hatC[0], z - hatC[2]) * 30) % 2 === 0 ? BRASS.lt : BRASS.base)],
    [hat2, () => BRASS.sh],
    [crash, (x, y, z) => (Math.round(Math.hypot(x - crashC[0], y - crashC[1], z - crashC[2]) * 26) % 2 === 0 ? BRASS.lt : BRASS.base)],
    [stands, (_x, _y, _z, n) => tone(SLV, n, 0.1)],
    [tomLegs, (_x, _y, _z, n) => tone(SLV, n, 0.1)],
    [spurs, (_x, _y, _z, n) => tone(SLV, n, 0.1)],
    [seat, (_x, y, _z, n) => (y > seatY - 0.01 ? 0x8a3a1c : tone({ hi: 0xa84a24, lt: 0x8a3a1c, base: 0x6a2a14, sh: 0x4a1c0c, dk: 0x2a0e06 }, n))],
    [stool, (_x, _y, _z, n) => tone(SLV, n, 0.1)],
  ];
  const all: F = (x, y, z) => {
    let d = Infinity;
    for (const [f] of parts) d = Math.min(d, f(x, y, z));
    return Math.max(d, -y);
  };
  rast(kit, [[-1.0, 0, -0.45], [1.0, 1.55, 1.1]], all, (x, y, z, n) => {
    let bi = 0, bd = Infinity;
    for (let k = 0; k < parts.length; k++) {
      const d = parts[k][0](x, y, z);
      if (d < bd) {
        bd = d;
        bi = k;
      }
    }
    return parts[bi][1](x, y, z, n);
  }, (c) => (c === CRM.hi || c === CRM.base || c === LAP.base || c === LAP.lt || c === LAP.sh || c === LAP.hi || c === LAP.dk ? 0 : c === 0x8a3a1c || c === 0x6a2a14 || c === 0xa84a24 || c === 0x4a1c0c ? 0 : METAL));
  rb.sockM(P + 'fx', P + 'kit', [0, 0.95, 0.9]);
}

let bandMemo: RigSpec | null = null;
export function beetlesBandRig(): RigSpec {
  if (bandMemo) return bandMemo;
  const rb = new RBm('beetles_band', BVS);
  for (let i = 0; i < 4; i++) member(rb, i);
  rb.mirrorLR();
  topo(rb);
  // the members are authored on top of each other at the origin: the top is one member's crown
  let top = 0;
  for (const p of rb.parts) if (!p.name.endsWith('_kit')) p.model.forEach((_x, y) => void (top = Math.max(top, (y + 1) * BVS)));
  // sitting at the kit: the thigh swings forward, the shin hangs, the boot sole meets the sand
  const thigh = sub(BJ.K, BJ.H), shinV = sub(BJ.A, BJ.K);
  const a1 = -1.45, a2 = a1 + 1.5;
  const ky = thigh[1] * Math.cos(a1) - thigh[2] * Math.sin(a1);
  const ay = shinV[1] * Math.cos(a2) - shinV[2] * Math.sin(a2);
  const sitDrop = BJ.H[1] - (BJ.A[1] - ky - ay);
  bandMemo = rb.build({
    height: +top.toFixed(2),
    radius: 0.62,
    kind: 'beetles_band',
    members: 4,
    hipY: BJ.P[1],
    sitDrop: +sitDrop.toFixed(3),
    lieY: 0.5,
    // member hit spheres: [height above the sand, radius] for the body and the head
    hit: { body: [1.42, 0.6], head: [2.3, 0.38] },
    defaultExpression: 'neutral',
    expressions: bossExpressions(0.2),
  });
  return bandMemo;
}

// ===================================================================================== the colossus
const CVS = 1 / 22;
const CJ = {
  P: [0, 3.55, -0.1] as V,
  H: [0.8, 3.38, -0.06] as V,
  K: [1.32, 2.0, 0.42] as V,
  A: [1.46, 0.62, -0.16] as V,
  W: [0, 4.15, -0.05] as V,
  S: [1.86, 5.72, 0.0] as V,
  E: [2.4, 4.46, 0.26] as V,
  Wr: [2.47, 3.3, 0.58] as V,
  N: [0, 6.42, 0.78] as V,
  SA: [1.08, 6.42, -0.08] as V,
  SK: [1.66, 7.52, 0.12] as V,
  D: [0, 9.08, 0.1] as V,
};
const DR = 1.08;
const DRUM: V = [0, 4.88, 0.08];
const DRUM_L = 0.86;
const HEAD_PITCH = 0.05;
const HAMMER_DIR: V = [0, -1, 0];
const HAMMER_REACH = 1.2;
const HAMMER_GRIP: V = [0, -0.26, 0.32];

let colMemo: RigSpec | null = null;
export function beetlesColossusRig(): RigSpec {
  if (colMemo) return colMemo;
  colMemo = buildColossus();
  return colMemo;
}

function buildColossus(): RigSpec {
  const J = CJ;
  const rb = new RBm('beetles_colossus', CVS);
  // ---------------------------------------------------------------- pelvis: sternite lames over the hips
  const pel = rb.pm('pelvis', undefined, J.P);
  const lames: { f: F; y: number }[] = [];
  for (let k = 0; k < 3; k++) {
    const yk = 3.92 - k * 0.27;
    const e = ellF([0, yk, -0.3], [1.04 - k * 0.1, 0.6, 0.9 - k * 0.07]);
    lames.push({ f: (x, y, z) => smax(e(x, y, z), Math.abs(y - yk) - 0.145, 0.03), y: yk });
  }
  const abd = ellF([0, 3.66, -0.4], [0.95, 0.6, 0.84]);
  const hips = [1, -1].map((s) => ellF(fx(J.H, s), [0.4, 0.38, 0.4]));
  const PF = Un(0.06, [abd, ...hips, ...lames.map((l) => l.f)]);
  rast(pel, [[-1.5, 2.8, -1.4], [1.5, 4.4, 1.0]], PF, (x, y, z, n) => {
    for (const l of lames) if (l.f(x, y, z) < 0.03 && z > -0.2) return y < l.y - 0.1 ? tone(GLD, n, 0.1) : tone(BRZ, n, 0.05);
    return tone(BRZ, n, -0.1);
  }, cfl);
  // ---------------------------------------------------------------- torso: the drum chest under the lapis mantle
  const tor = rb.pm('torso', 'pelvis', J.W);
  const drumR = (x: number) => 0.78 - 0.08 * (x / DRUM_L) ** 2;
  const drumRad = (y: number, z: number) => Math.hypot(y - DRUM[1], z - DRUM[2]);
  const drum: F = (x, y, z) => {
    const a = drumRad(y, z) - drumR(x), b = Math.abs(x) - DRUM_L;
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0));
  };
  const hoops: F = (x, y, z) => {
    const r = drumRad(y, z);
    return Math.min(Math.hypot(Math.abs(x) - 0.72, r - drumR(0.72) - 0.01) - 0.07, Math.hypot(Math.abs(x) - 0.84, r - drumR(0.85) + 0.01) - 0.055);
  };
  const cordX = (y: number, z: number) => lerp(-0.64, 0.64, tri((Math.atan2(z - DRUM[2], y - DRUM[1]) * 8) / (Math.PI * 2)));
  const cords: F = (x, y, z) => {
    if (Math.abs(x) > 0.7) return 1;
    return Math.max(Math.abs(x - cordX(y, z)) / 4.2 - 0.032, drumRad(y, z) - drumR(x) - 0.035);
  };
  const core = Un(0.12, [
    ellF([0, 4.8, -0.36], [1.0, 1.0, 0.78]),
    ellF([0, 5.72, -0.4], [1.62, 0.58, 0.8]),
    capF([0.4, 5.66, -0.25], [1.76, 5.66, -0.02], 0.52, 0.46),
    capF([-0.4, 5.66, -0.25], [-1.76, 5.66, -0.02], 0.52, 0.46),
    ellF([0, 4.22, -0.32], [0.76, 0.44, 0.64]),
  ]);
  const mE = ellF([0, 5.88, -0.44], [2.12, 1.06, 1.36]);
  const notch = (x: number, y: number, z: number) => Math.max((Math.hypot(x / 0.86, (y - 6.12) / 1.0) - 1) * 0.86, -(z + 0.32));
  const mantleFront = (x: number) => 0.56 - 0.42 * (x / 2.0) ** 2;
  const mantleLow = (x: number) => 5.38 + 0.16 * (x / 2.0) ** 2;
  const mantle: F = (x, y, z) => {
    let d = mE(x, y, z);
    d = smax(d, mantleLow(x) - y, 0.05);
    d = smax(d, z - mantleFront(x), 0.05);
    d = smax(d, -notch(x, y, z), 0.06);
    return d;
  };
  const TF = Un(0.07, [core, drum, mantle]);
  rast(tor, [[-2.5, 3.6, -1.95], [2.5, 7.05, 1.1]], (x, y, z) => Math.min(TF(x, y, z), hoops(x, y, z), cords(x, y, z)), (x, y, z, n) => {
    const dm = mantle(x, y, z), dd = drum(x, y, z), dh = hoops(x, y, z), dc = cords(x, y, z);
    if (dh < 0.012 && dh <= dd + 0.02) return tone(GLD, n, 0.12);
    if (dc < 0.012 && dd < 0.06) return tone(GLD, n, 0.2);
    if (dd < 0.03 && dd <= dm) {
      if (Math.abs(x) > DRUM_L - 0.03) return n[0] * Math.sign(x) > 0.7 ? (Math.hypot(y - DRUM[1], z - DRUM[2]) < 0.2 ? CRM.dk : CRM.sh) : tone(CRM, n, -0.2); // the drumheads
      return tone(LAP, n, -0.22);
    }
    if (dm < 0.03) {
      // the mantle: lapis with a gold rim along every cut edge and a gold keel down the back
      const rim = Math.min(Math.abs(z - mantleFront(x)), Math.abs(y - mantleLow(x)), Math.abs(notch(x, y, z)));
      if (rim < 0.09) return tone(GLD, n, 0.1);
      if (Math.abs(x) < 0.06 && z < -0.5) return tone(GLD, n, 0.15);
      return tone(LAP, n, -0.02);
    }
    // the machine's back (hidden under the elytra): glowing vents
    if (z < -0.95 && Math.abs(x) > 0.16 && Math.abs(x) < 0.78 && y > 4.25 && y < 5.3 && frac((y - 4.25) / 0.27) < 0.24) return AMB.base;
    return tone(BRZ, n, -0.08);
  }, cfl);
  // ---------------------------------------------------------------- elytra: lapis wing cases over the back
  const ely = rb.pm('elytra_l', 'torso', [0.1, 5.72, -0.95]);
  const eE = ellF([0.62, 4.45, -0.98], [0.76, 1.52, 0.62], [0.08, 0, -0.1]);
  const eF: F = (x, y, z) => smax(eE(x, y, z), 0.02 - x, 0.02);
  rast(ely, [[-0.1, 2.7, -1.85], [1.65, 6.05, -0.2]], eF, (x, y, z, n) => {
    if (x < 0.1) return tone(GLD, n, 0.1); // the suture
    const t = Math.hypot((x - 0.62) / 0.76, (y - 4.45) / 1.52);
    if (t > 0.88 && n[2] < 0.2) return tone(GLD, n, 0.05); // the margin
    if (n[2] < 0 && [0.36, 0.62, 0.88].some((s) => Math.abs(x - s) < 0.03)) return LAP.sh; // striae
    return tone(LAP, n, 0.02);
  }, cfl);
  // ---------------------------------------------------------------- the sun disc, held aloft
  const disc = rb.pm('disc', 'torso', J.D);
  const D = J.D;
  const thick = (r: number) => 0.05 + 0.15 * Math.sqrt(Math.max(0, 1 - (r / DR) ** 2));
  const lens: F = (x, y, z) => {
    const r = Math.hypot(x - D[0], y - D[1]);
    return Math.max(r - DR, Math.abs(z - D[2]) - thick(r));
  };
  const rim: F = (x, y, z) => Math.hypot(Math.hypot(x - D[0], y - D[1]) - DR, z - D[2]) - 0.1;
  const boss = ellF(add(D, [0, 0, 0.14]), [0.33, 0.33, 0.16]);
  const rays: F[] = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const r0 = 0.39, r1 = k % 2 === 0 ? 0.95 : 0.76;
    const p0: V = [D[0] + Math.cos(a) * r0, D[1] + Math.sin(a) * r0, D[2] + thick(r0) - 0.01];
    const p1: V = [D[0] + Math.cos(a) * r1, D[1] + Math.sin(a) * r1, D[2] + thick(r1) - 0.01];
    rays.push(capF(p0, p1, 0.05, 0.022));
  }
  const rayF = Un(0, rays);
  rast(disc, boxAround(D, [DR + 0.15, DR + 0.15, 0.4]), (x, y, z) => Math.min(lens(x, y, z), rim(x, y, z), boss(x, y, z), rayF(x, y, z)), (x, y, z, n) => {
    const r = Math.hypot(x - D[0], y - D[1]);
    if (rim(x, y, z) < 0.015 || z < D[2] - 0.02) return tone(GLD, n, 0.1);
    if (boss(x, y, z) < 0.015) return r < 0.2 ? SUN.core : SUN.hi;
    if (rayF(x, y, z) < 0.012) return SUN.hi;
    if (r > 0.96) return SUN.rim;
    return r < 0.6 ? SUN.mid : SUN.lo;
  }, (c) => (c === SUN.core || c === SUN.hi ? GLOW : c === SUN.mid || c === SUN.lo || c === SUN.rim ? VF.SOLID | VF.EMISSIVE : METAL));
  // ---------------------------------------------------------------- the sun-bearing forelegs: heavy, toothed, gold-clawed
  const rimA = -0.68;
  const rimPt: V = [D[0] + Math.cos(rimA) * (DR + 0.02), D[1] + Math.sin(rimA) * (DR + 0.02), D[2]];
  const sa = rb.pm('sunarm_l', 'torso', J.SA);
  rast(sa, bbox([J.SA, J.SK], 0.5), Un(0.07, [ellF(J.SA, [0.32, 0.3, 0.32]), capF(J.SA, J.SK, 0.28, 0.2), ellF(L3(J.SA, J.SK, 0.42), [0.28, 0.38, 0.25], [0, 0, -0.5])]), (_x, _y, _z, n) => tone(BRZ, n, 0.05), cfl);
  const sf = rb.pm('sunfore_l', 'sunarm_l', J.SK);
  const tibEnd = add(rimPt, [0.12, -0.12, 0]);
  const tibS = loft([J.SK, add(L3(J.SK, tibEnd, 0.5), [0.06, 0, 0]), tibEnd], (t) => lerp(0.22, 0.16, t), (t) => lerp(0.17, 0.12, t), { n: 2.4 });
  const sTeeth: F[] = [], sHooks: F[] = [];
  const outDir = nrm(cross(sub(tibEnd, J.SK), [0, 0, -1]));
  for (let k = 0; k < 3; k++) {
    const p = L3(J.SK, tibEnd, 0.25 + k * 0.25);
    sTeeth.push(capF(add(p, mul(outDir, 0.12)), add(add(p, mul(outDir, 0.36)), [0, -0.1, -0.04]), 0.085, 0.014));
  }
  // tarsal hooks gripping the rim from the front and the back
  for (const dz of [0.17, -0.17]) sHooks.push(Un(0.02, [capF(tibEnd, add(rimPt, [-0.02, 0.12, dz]), 0.09, 0.065), capF(add(rimPt, [-0.02, 0.12, dz]), add(rimPt, [-0.2, 0.22, dz * 0.85]), 0.065, 0.016)]));
  const sT = Un(0, sTeeth), sH = Un(0, sHooks);
  rast(sf, bbox([J.SK, rimPt], 0.55), (x, y, z) => Math.min(smin(tibS.f(x, y, z), ellF(J.SK, [0.24, 0.24, 0.24])(x, y, z), 0.06), sT(x, y, z), sH(x, y, z)), (x, y, z, n) => {
    if (sT(x, y, z) < 0.012) return dot(sub([x, y, z], L3(J.SK, tibEnd, 0.5)), outDir) > 0.28 ? tone(GLD, n, 0.15) : tone(BRZ, n, 0.05);
    if (sH(x, y, z) < 0.012) return tone(GLD, n, 0.15);
    return tone(BRZ, n, 0.05);
  }, cfl);
  // ---------------------------------------------------------------- the head-helm: a radiant crown of clypeal teeth
  const N = J.N;
  const hl = toLocal(N, [HEAD_PITCH, 0, 0]), hw = toWorld(N, [HEAD_PITCH, 0, 0]);
  const hd = rb.pm('head', 'torso', N);
  const cranE = ellF([0, 0.5, 0.06], [0.74, 0.52, 0.64]);
  const cran: F = (x, y, z) => smax(cranE(x, y, z), y - 0.9, 0.08);
  // the clypeus fan: a lapis plate tilted up from the brow, its rim cut into seven gold sun-ray teeth
  const fanL = toLocal([0, 0.74, 0.62], [-0.72, 0, 0]);
  const fanE = ellF([0, 0, 0], [0.86, 0.11, 0.5]);
  const fan: F = (x, y, z) => {
    const q = fanL(x, y, z);
    return smax(fanE(q[0], q[1], q[2]), -q[2] - 0.12, 0.05);
  };
  const fanW = toWorld([0, 0.74, 0.62], [-0.72, 0, 0]);
  const rayT: F[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 6 - 0.5) * 2.5;
    const len = 0.62 - Math.abs(k - 3) * 0.06;
    const b = fanW([Math.sin(a) * 0.78, 0.0, Math.cos(a) * 0.44]);
    const t = fanW([Math.sin(a) * (0.78 + len), -0.02, Math.cos(a) * (0.44 + len * 0.7)]);
    rayT.push(capF(b, t, 0.12, 0.016));
  }
  const rays2 = Un(0, rayT);
  // a heavy gold brow over the eyes, frowning to the centre
  const brows = [1, -1].map((s) => capF([s * 0.58, 0.48, 0.78], [s * 0.06, 0.4, 1.0], 0.085, 0.075));
  const face = ellF([0, 0.12, 0.66], [0.46, 0.48, 0.36]);
  const cheeks = [1, -1].map((s) => ellF([s * 0.52, 0.16, 0.44], [0.27, 0.38, 0.32], [0, s * 0.3, 0]));
  const ridge = capF([0, 0.4, 1.02], [0, -0.02, 1.02], 0.07, 0.055);
  const chin = ellF([0, -0.24, 0.66], [0.34, 0.15, 0.3]);
  const backH = ellF([0, 0.32, -0.16], [0.6, 0.46, 0.5]);
  const headL = Un(0.07, [cran, backH, fan, face, ...cheeks, chin]);
  const eyeC = (s: number): V => [s * 0.33, 0.27, 0.93];
  const eyeRot = (s: number): V => [0, s * 0.35, s * 0.3];
  const sockF = [1, -1].map((s) => ellF(eyeC(s), [0.22, 0.095, 0.13], eyeRot(s)));
  const mouth = ellF([0, -0.1, 0.98], [0.2, 0.07, 0.14]);
  const H3: F = (x, y, z) => {
    const q = hl(x, y, z);
    return Math.min(headL(q[0], q[1], q[2]), rays2(q[0], q[1], q[2]), brows[0](q[0], q[1], q[2]), brows[1](q[0], q[1], q[2]), ridge(q[0], q[1], q[2]));
  };
  const hbox: Box = [add(N, [-1.8, -0.7, -0.9]), add(N, [1.8, 1.9, 1.8])];
  rast(hd, hbox, H3, (x, y, z, n) => {
    const q = hl(x, y, z);
    if (rays2(q[0], q[1], q[2]) < 0.02) return tone(GLD, n, 0.15);
    if (Math.min(brows[0](q[0], q[1], q[2]), brows[1](q[0], q[1], q[2]), ridge(q[0], q[1], q[2])) < 0.015) return tone(GLD, n, 0.1);
    const df = Math.min(face(q[0], q[1], q[2]), cheeks[0](q[0], q[1], q[2]), cheeks[1](q[0], q[1], q[2]), chin(q[0], q[1], q[2]));
    const dfan = fan(q[0], q[1], q[2]);
    if (dfan < 0.02 && dfan <= df) {
      const fq = fanL(q[0], q[1], q[2]);
      return Math.hypot(fq[0] / 0.86, fq[2] / 0.5) > 0.82 ? tone(GLD, n, 0.1) : tone(LAP, n, 0.02);
    }
    const dc = Math.min(cran(q[0], q[1], q[2]), backH(q[0], q[1], q[2]));
    if (dc < 0.02 && dc < df - 0.01) return Math.abs(q[0]) < 0.06 ? tone(GLD, n, 0.15) : tone(LAP, n, 0.0);
    return tone(BRZ, n, 0.0);
  }, cfl);
  for (const f of [...sockF, mouth]) carve(hd, hbox, (x, y, z) => {
    const q = hl(x, y, z);
    return f(q[0], q[1], q[2]);
  });
  // gold liner round each eye sweeping back toward the temple; the mouth is a dark cavity
  const liner = [1, -1].map((s) => capF(add(eyeC(s), [s * 0.2, 0.06, -0.08]), add(eyeC(s), [s * 0.38, 0.13, -0.28]), 0.04, 0.02));
  repaint(hd, (x, y, z) => {
    const q = hl(x, y, z);
    return Math.min(sockF[0](q[0], q[1], q[2]), sockF[1](q[0], q[1], q[2])) < 0.04 || Math.min(liner[0](q[0], q[1], q[2]), liner[1](q[0], q[1], q[2])) < 0;
  }, () => GLD.lt, METAL);
  repaint(hd, (x, y, z) => {
    const q = hl(x, y, z);
    return mouth(q[0], q[1], q[2]) < 0.05;
  }, () => 0x1a0a04, VF.SOLID);
  // the eyes: narrow, slanted almonds of burning amber with a white-hot core
  const ec = eyeC(1), eR = eyeRot(1);
  const eyeW = hw(ec);
  const eye = rb.pm('eye_l', 'head', eyeW);
  const eyeF = ellF(add(ec, [0, 0, -0.02]), [0.2, 0.08, 0.1], eR);
  const eyeL = toLocal(ec, eR);
  rast(eye, boxAround(eyeW, 0.3), (x, y, z) => {
    const q = hl(x, y, z);
    return eyeF(q[0], q[1], q[2]);
  }, (x, y, z) => {
    const q = hl(x, y, z);
    const l = eyeL(q[0], q[1], q[2]);
    if (l[2] < 0.02) return AMB.dk;
    const r = Math.hypot(l[0] / 0.2, l[1] / 0.08);
    if (r < 0.42 && Math.abs(l[1]) < 0.03) return AMB.core;
    return r < 0.72 ? AMB.hi : AMB.base;
  }, () => GLOW);
  // mandibles: great curved blades framing the mouth, gold-edged and serrated on the inside
  const mPts: V[] = [[0.38, -0.06, 0.82], [0.44, -0.2, 1.08], [0.32, -0.33, 1.34], [0.1, -0.38, 1.5]];
  const mand = rb.pm('mand_l', 'head', hw(mPts[0]));
  const mL = loft(mPts, (t) => lerp(0.16, 0.035, t), (t) => lerp(0.11, 0.04, t), { n: 2.2 });
  const serr: F[] = [];
  for (let k = 0; k < 3; k++) {
    const p = L3(mPts[1], mPts[2], 0.1 + k * 0.42);
    serr.push(capF(add(p, [-0.1, 0, 0]), add(p, [-0.21, -0.01, 0.04]), 0.045, 0.008));
  }
  const serrF = Un(0, serr);
  rast(mand, boxAround(hw(mPts[1]), 0.7), (x, y, z) => {
    const q = hl(x, y, z);
    return Math.min(mL.f(q[0], q[1], q[2]), serrF(q[0], q[1], q[2]));
  }, (x, y, z, n) => {
    const q = hl(x, y, z);
    const [t, u] = mL.at(q[0], q[1], q[2]);
    if (serrF(q[0], q[1], q[2]) < 0.01 || t > 0.72 || u < -0.07) return tone(GLD, n, 0.1);
    return tone(BRZ, n, 0.1);
  }, cfl);
  // antennae: a bronze stalk to a fanned gold club, swept out from under the crown
  const a0: V = [0.7, 0.3, 0.74], a1: V = [1.02, 0.44, 0.86], a2: V = [1.14, 0.52, 0.94];
  const antP = rb.pm('ant_l', 'head', hw(a0));
  const antF = Un(0.03, [capF(a0, a1, 0.065, 0.055), capF(a1, a2, 0.055, 0.05), clubF(a2, nrm([0.7, 0.3, 0.45]), [0, 1, 0], 0.3)]);
  rast(antP, boxAround(hw(a1), 0.75), (x, y, z) => {
    const q = hl(x, y, z);
    return antF(q[0], q[1], q[2]);
  }, (x, y, z, n) => {
    const q = hl(x, y, z);
    return Math.hypot(q[0] - a2[0], q[1] - a2[1], q[2] - a2[2]) > 0.08 && q[0] > a2[0] - 0.05 ? tone(GLD, n, 0.15) : tone(BRZ, n, 0.05);
  }, cfl);
  // ---------------------------------------------------------------- arms: the oud on the left, the hammer on the right
  for (const s of [1, -1]) {
    const S = fx(J.S, s), E = fx(J.E, s), Wr = fx(J.Wr, s);
    const arm = rb.pm(s > 0 ? 'arm_l' : 'arm_r', 'torso', S);
    const hum = Un(0.09, [ellF(add(S, [s * 0.06, 0.04, 0]), [0.46, 0.44, 0.46]), capF(S, E, 0.38, 0.27), ellF(L3(S, E, 0.42), [0.35, 0.48, 0.33])]);
    let extra: F = () => 1;
    let extraPaint: (x: number, y: number, z: number, n: V) => number = (_x, _y, _z, n) => tone(BRZ, n);
    if (s > 0) {
      // the oud: a staved pear bowl cupping the shoulder, its fretted neck down the arm, the pegbox bent back
      const Ob = add(S, [0.22, 0.38, 0.0]), Ol = add(S, [0.5, -0.62, 0.06]);
      const bowl0 = ellF(L3(Ob, Ol, 0.32), [0.52, 0.62, 0.54]), bowl1 = ellF(L3(Ob, Ol, 0.78), [0.37, 0.4, 0.4]);
      const bowl: F = (x, y, z) => smax(smin(bowl0(x, y, z), bowl1(x, y, z), 0.15), S[0] - 0.02 - x, 0.04);
      const n0 = add(Ol, [-0.02, -0.08, 0.02]), n1 = add(E, [0.29, 0.16, 0.04]);
      const neckL = loft([n0, n1], () => 0.08, () => 0.1, { ref: [0, 0, 1], n: 3 });
      const pb0 = n1, pb1 = add(E, [0.33, 0.2, -0.32]), pb2 = add(E, [0.35, 0.38, -0.62]);
      const pegbox = Un(0.04, [capF(pb0, pb1, 0.11, 0.1), capF(pb1, pb2, 0.1, 0.08)]);
      const pegs: F[] = [];
      for (let k = 0; k < 3; k++) {
        const p = L3(pb1, pb2, 0.15 + k * 0.33);
        pegs.push(capF(add(p, [-0.02, 0, 0]), add(p, [0.22, 0.02, 0.02]), 0.04, 0.055));
      }
      const pegF = Un(0, pegs);
      extra = (x, y, z) => Math.min(bowl(x, y, z), neckL.f(x, y, z), pegbox(x, y, z), pegF(x, y, z));
      extraPaint = (x, y, z, n) => {
        if (pegF(x, y, z) < 0.015) return tone(GLD, n, 0.2);
        if (pegbox(x, y, z) < 0.015) return tone(EBN, n, 0.1);
        if (neckL.f(x, y, z) < 0.015) {
          const [t] = neckL.at(x, y, z);
          if (x > n0[0] + 0.05 && frac(t * 5.5) < 0.14) return GLD.lt; // frets
          return tone(EBN, n, 0.1);
        }
        // staves running down the bowl, alternating gold and bronze with dark seams
        const ph = (Math.atan2(z - Ob[2], x - S[0]) / Math.PI) * 6;
        if (frac(ph) < 0.1) return BRZ.dk;
        return Math.floor(ph) % 2 === 0 ? tone(GLD, n, 0.05) : tone(BRZ, n, 0.15);
      };
    } else {
      // a lapis pauldron of two lames with gold rims
      const lameF: F[] = [];
      for (let k = 0; k < 2; k++) {
        const e = ellF(add(S, [-0.14, 0.18 - k * 0.24, 0]), [0.66 - k * 0.05, 0.44, 0.62 - k * 0.04]);
        const yk = S[1] + 0.04 - k * 0.26;
        lameF.push((x, y, z) => smax(smax(e(x, y, z), yk - y, 0.03), x - (S[0] + 0.3), 0.04));
      }
      const lam = Un(0.02, lameF);
      extra = lam;
      extraPaint = (x, y, z, n) => {
        for (let k = 0; k < 2; k++) if (lameF[k](x, y, z) < 0.02 && y < S[1] + 0.12 - k * 0.26) return tone(GLD, n, 0.1);
        return tone(LAP, n, 0.02);
      };
    }
    rast(arm, bbox([S, E, add(S, [0, 0.85, 0]), add(E, [s * 0.42, 0.42, -0.75])], 0.62), (x, y, z) => Math.min(hum(x, y, z), extra(x, y, z)), (x, y, z, n) => (extra(x, y, z) < 0.02 ? extraPaint(x, y, z, n) : tone(BRZ, n, 0.0)), cfl);
    // the fore-tibia: a flattened toothed blade with gold-tipped teeth
    const fore = rb.pm(s > 0 ? 'fore_l' : 'fore_r', s > 0 ? 'arm_l' : 'arm_r', E);
    const tib = loft([E, add(L3(E, Wr, 0.5), [s * 0.04, 0, 0.02]), Wr], (t) => lerp(0.32, 0.25, t), (t) => lerp(0.25, 0.19, t), { n: 2.4 });
    const fteeth: F[] = [];
    for (let k = 0; k < 3; k++) {
      const p = L3(E, Wr, 0.32 + k * 0.24);
      fteeth.push(capF(add(p, [s * 0.22, 0, -0.04]), add(p, [s * 0.5, -0.15, -0.1]), 0.11, 0.018));
    }
    const ft = Un(0, fteeth);
    const elbow = ellF(E, [0.31, 0.31, 0.31]);
    rast(fore, bbox([E, Wr], 0.75), (x, y, z) => Math.min(smin(tib.f(x, y, z), elbow(x, y, z), 0.08), ft(x, y, z)), (x, y, z, n) => {
      if (ft(x, y, z) < 0.015) return (x - Wr[0]) * s > 0.32 ? tone(GLD, n, 0.15) : tone(BRZ, n, 0.05);
      return tone(BRZ, n, 0.02);
    }, cfl);
    // the hands
    const fistN = s > 0 ? 'fist_l' : 'fist_r';
    const fist = rb.pm(fistN, s > 0 ? 'fore_l' : 'fore_r', Wr);
    if (s > 0) {
      // the claw: a heavy palm and three hooked talons, a thumb hook
      const palm = ellF(add(Wr, [0.02, -0.2, 0.06]), [0.28, 0.26, 0.26]);
      const tal: F[] = [], tips: F[] = [];
      for (let k = 0; k < 3; k++) {
        const b = add(Wr, [-0.13 + 0.13 * k, -0.34, 0.14]);
        const m = add(b, [0.03 * (k - 1), -0.32, 0.2]);
        const t = add(m, [0.01 * (k - 1), -0.17, 0.26]);
        tal.push(capF(b, m, 0.125, 0.095));
        tips.push(capF(m, t, 0.095, 0.02));
      }
      const th0 = add(Wr, [-0.2, -0.24, 0.1]), th1 = add(Wr, [-0.34, -0.43, 0.33]), th2 = add(Wr, [-0.25, -0.54, 0.52]);
      tal.push(capF(th0, th1, 0.1, 0.085));
      tips.push(capF(th1, th2, 0.085, 0.02));
      const T = Un(0.05, [palm, ...tal]), Tp = Un(0, tips);
      rast(fist, bbox([Wr, add(Wr, [0, -0.95, 0.85])], 0.5), (x, y, z) => smin(T(x, y, z), Tp(x, y, z), 0.03), (x, y, z, n) => (Tp(x, y, z) < 0.012 ? tone(GLD, n, 0.15) : tone(BRZ, n, 0.05)), cfl);
      rb.sockM('fist_l', 'fist_l', add(Wr, [0, -0.64, 0.44]));
    } else {
      // Maxwell's silver hammer: a forged maul on a fretted guitar-neck haft with a gold ankh headstock
      const G = add(Wr, HAMMER_GRIP);
      const hd2 = nrm(HAMMER_DIR);
      const Hp = add(G, mul(hd2, -0.5)), Hh = add(G, mul(hd2, HAMMER_REACH));
      const haft = loft([Hp, Hh], () => 0.09, () => 0.075, { ref: [1, 0, 0], n: 3 });
      const palm = ellF(add(Wr, [0, -0.17, 0.12]), [0.25, 0.25, 0.24]);
      const fingers: F[] = [];
      for (let k = 0; k < 3; k++) {
        const c = add(G, [0, 0.1 - k * 0.15, 0]);
        // each finger wraps round the haft from the palm behind it to the thumb side in front
        fingers.push(capF(add(c, [0.02, 0.0, -0.17]), add(c, [-0.17, 0.0, -0.02]), 0.09, 0.085), capF(add(c, [-0.17, 0.0, -0.02]), add(c, [-0.06, 0.0, 0.16]), 0.085, 0.075), capF(add(c, [-0.06, 0.0, 0.16]), add(c, [0.1, 0.0, 0.12]), 0.075, 0.065));
      }
      fingers.push(capF(add(G, [0.18, 0.12, -0.08]), add(G, [0.16, 0.16, 0.12]), 0.09, 0.075));
      const hand = Un(0.04, [palm, ...fingers]);
      // the ankh: stem, crossbar, loop, in the plane of the haft and the swing
      const up = mul(hd2, -1), cb = nrm(cross(hd2, [1, 0, 0]));
      const ankL = (x: number, y: number, z: number): V => {
        const d = sub([x, y, z], Hp);
        return [dot(d, cb), dot(d, up), d[0]];
      };
      const ankh: F = (x, y, z) => {
        const [a, b, c] = ankL(x, y, z);
        const bar = rb3([a, b, c], [0, 0.1, 0], [0.3, 0.065, 0.065], 0.03);
        const stem = rb3([a, b, c], [0, 0.02, 0], [0.075, 0.1, 0.065], 0.02);
        const loopD = Math.max(Math.abs(e2(a, b - 0.44, 0.19, 0.26)) - 0.06, Math.abs(c) - 0.065);
        return Math.min(bar, stem, loopD);
      };
      // the maul head: across the haft, flared faces, gold collars, a lapis band with gold scarab bosses
      const hx = nrm(cross([1, 0, 0], hd2));
      const hL = (x: number, y: number, z: number): V => {
        const d = sub([x, y, z], Hh);
        return [d[0], dot(d, hx), dot(d, hd2)];
      };
      const maul: F = (x, y, z) => {
        const [a, b, c] = hL(x, y, z);
        // a forged head waisted at the socket, flaring to broad striking faces
        const w = 0.3 + 0.13 * sstep(0.32, 0.8, Math.abs(b));
        return rb3([a, b, c], [0, 0, 0], [w, 0.86, w], 0.07);
      };
      const socket = (x: number, y: number, z: number) => {
        const [a, b, c] = hL(x, y, z);
        return rb3([a, b, c], [0, 0, 0], [0.4, 0.17, 0.4], 0.08);
      };
      const studs = [1, -1].map((sx) => ellF(add(Hh, [sx * 0.43, 0, 0]), [0.07, 0.12, 0.12]));
      const Hm = Un(0, [maul, socket, ...studs]);
      rast(fist, bbox([Hp, Hh, add(Hh, mul(hx, 0.9)), add(Hh, mul(hx, -0.9)), add(Hp, mul(up, 0.8))], 0.5), (x, y, z) => Math.min(hand(x, y, z), haft.f(x, y, z), ankh(x, y, z), Hm(x, y, z)), (x, y, z, n) => {
        if (hand(x, y, z) < 0.012) return tone(BRZ, n, 0.05);
        if (ankh(x, y, z) < 0.015) return tone(GLD, n, 0.2);
        if (studs[0](x, y, z) < 0.012 || studs[1](x, y, z) < 0.012) return tone(GLD, n, 0.25);
        if (Hm(x, y, z) < 0.015) {
          const b = Math.abs(hL(x, y, z)[1]);
          if (socket(x, y, z) < 0.015) return tone(GLD, n, 0.12); // the gold socket round the haft
          if (b > 0.8) return Math.abs(dot(n, hx)) > 0.8 ? SLV.hi : tone(GLD, n, 0.1); // the striking faces, gold-rimmed
          return tone(SLV, n, 0.05);
        }
        const [t, , v] = haft.at(x, y, z);
        if (v > 0.04 && frac(t * 11) < 0.14) return GLD.lt; // frets
        if (Math.abs(x - G[0]) < 0.02 && v > 0.04) return SLV.lt;
        return tone(EBN, n, 0.1);
      }, cfl);
      rb.sockM('fist_r', 'fist_r', Hh);
      rb.sockM('hammer_top', 'fist_r', Hp);
    }
  }
  // ---------------------------------------------------------------- legs: heavy femur, toothed tibia, clawed foot
  {
    const H = J.H, K = J.K, A = J.A;
    const th = rb.pm('thigh_l', 'pelvis', H);
    const fem = Un(0.1, [ellF(H, [0.44, 0.44, 0.44]), capF(H, K, 0.46, 0.31), ellF(add(L3(H, K, 0.42), [0.04, 0, 0.06]), [0.46, 0.54, 0.44])]);
    rast(th, bbox([H, K], 0.72), fem, (_x, _y, _z, n) => tone(BRZ, n, -0.02), cfl);
    const sh = rb.pm('shin_l', 'thigh_l', K);
    const steeth: F[] = [];
    for (let k = 0; k < 3; k++) {
      const p = L3(K, A, 0.28 + k * 0.24);
      steeth.push(capF(add(p, [0.12, 0, -0.18]), add(p, [0.27, -0.2, -0.5]), 0.115, 0.02));
    }
    const st = Un(0, steeth);
    const tibF = Un(0.08, [ellF(K, [0.35, 0.34, 0.35]), capF(K, A, 0.32, 0.21), ellF(add(L3(K, A, 0.3), [0, 0, -0.06]), [0.31, 0.46, 0.31])]);
    // a gold-rimmed knee cop
    const knee = ellF(add(K, [0.04, 0.02, 0.2]), [0.3, 0.3, 0.18]);
    rast(sh, bbox([K, A], 0.82), (x, y, z) => Math.min(tibF(x, y, z), st(x, y, z), knee(x, y, z)), (x, y, z, n) => {
      if (st(x, y, z) < 0.015) return z < A[2] - 0.36 + (y - A[1]) * 0.2 ? tone(GLD, n, 0.15) : tone(BRZ, n, 0.05);
      if (knee(x, y, z) < 0.015) return Math.hypot(x - K[0] - 0.04, y - K[1] - 0.02) > 0.22 ? tone(GLD, n, 0.1) : tone(BRZ, n, 0.12);
      return tone(BRZ, n, 0.0);
    }, cfl);
    const ft = rb.pm('foot_l', 'shin_l', A);
    const toes: F[] = [], hooks: F[] = [];
    for (const [dx, len] of [[-0.3, 0.74], [0.04, 0.9], [0.34, 0.72]] as [number, number][]) {
      const b = add(A, [dx * 0.5, -0.22, 0.12]);
      const m = add(A, [dx, -0.46, 0.12 + len * 0.6]);
      const t = add(A, [dx * 1.1, -0.58, 0.12 + len]);
      toes.push(capF(b, m, 0.21, 0.16));
      hooks.push(Un(0.03, [capF(m, t, 0.16, 0.1), capF(t, add(t, [0, -0.04, 0.15]), 0.1, 0.02)]));
    }
    toes.push(capF(add(A, [0, -0.2, -0.05]), add(A, [0, -0.52, -0.56]), 0.19, 0.08));
    const heel = ellF(A, [0.29, 0.27, 0.29]);
    const FT = Un(0.08, [heel, ...toes]), HK = Un(0, hooks);
    rast(ft, bbox([A, add(A, [0, -0.7, 1.15]), add(A, [0, -0.6, -0.7])], 0.62), (x, y, z) => Math.max(smin(FT(x, y, z), HK(x, y, z), 0.05), -y), (x, y, z, n) => {
      if (HK(x, y, z) < 0.015 && z > A[2] + 0.98) return tone(GLD, n, 0.1);
      return tone(BRZ, n, -0.02);
    }, cfl);
  }

  rb.mirrorLR();
  topo(rb);
  // ---------------------------------------------------------------- sockets, meta
  rb.sockM('chest', 'torso', [0, DRUM[1], DRUM[2] + 0.82]);
  rb.sockM('disc_c', 'disc', add(J.D, [0, 0, 0.32]));
  rb.sockM('mouth', 'head', hw([0, -0.1, 1.08]));
  rb.sockM('head_top', 'head', hw([0, 1.3, 0.4]));
  rb.sockM('muzzle_l', 'torso', [DRUM_L + 0.08, DRUM[1], DRUM[2]]);
  rb.sockM('muzzle_r', 'torso', [-DRUM_L - 0.08, DRUM[1], DRUM[2]]);
  rb.sockM('eye_l', 'head', hw(eyeC(1)));
  rb.sockM('eye_r', 'head', hw(eyeC(-1)));
  const height = measureTop(rb);
  const hipT = L3(J.H, J.K, 0.45);
  return rb.build({
    height: +height.toFixed(2),
    radius: 2.4,
    kind: 'beetles_colossus',
    boss: true,
    headY: hw(eyeC(1))[1],
    // hit spheres (node-local offsets in metres) for bosses/music/Beetles.ts
    hit: [
      { node: 'torso', r: 1.5, part: 'torso', offset: sub([0, 5.15, -0.1], J.W) },
      { node: 'disc', r: 1.1, part: 'disc', weak: 2.2, offset: [0, 0, 0.1] },
      { node: 'head', r: 0.95, part: 'head', weak: 1.8, offset: sub(hw([0, 0.4, 0.5]), N) },
      { node: 'pelvis', r: 1.12, part: 'pelvis', offset: [0, 0.05, -0.1] },
      { node: 'thigh_l', r: 0.62, part: 'thigh_l', offset: sub(hipT, J.H) },
      { node: 'thigh_r', r: 0.62, part: 'thigh_r', offset: sub(fx(hipT, -1), fx(J.H, -1)) },
      { node: 'fist_l', r: 0.62, part: 'fist_l', offset: [0.0, -0.42, 0.26] },
      { node: 'fist_r', r: 0.85, part: 'fist_r', offset: add(HAMMER_GRIP, mul(nrm(HAMMER_DIR), HAMMER_REACH)) },
    ],
    defaultExpression: 'angry',
    expressions: bossExpressions(0.3),
  });
}
