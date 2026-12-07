// "Sundown" HD — the player: a half-dead punk cowboy, rebuilt at 1/54 m with a
// bespoke builder. (The API keeps its old names: skeletonCowboyRig & co.)
//
// DESIGN UNITS: every shape is authored in design units u on the legacy humanoid layout (see
// skeleton.ts J) and rasterised by the sculpt kit (sculpt.ts) at S = 1.5 voxels per unit.
// REALISTIC PROPORTIONS: the body is not rasterised on that cartoon layout any more. Each body part
// goes through a Warp (torso/pelvis, each arm, each leg) onto a realistic adult figure: about 7.4
// heads, 1.76 m to the crown (1.81 m with the hat), legs half his height, arms to mid-thigh, a real
// neck, man-sized hands and boots. The head family (head, jaw, eyes, brows, hat, hair, mask, glasses,
// cigarette) is not warped: its voxels are exactly as sculpted, on a grid (1/122 m) fine enough that
// the same head is a realistic 24 cm. Joints / pivots / sockets are the legacy joints mapped through the same warps, so every
// animation that works in joint angles still fits.
// Mirror plane: geometric x = 0. Character LEFT = +X, faces +Z, origin on the ground.
//
// Half zombie, half human. His LEFT half lives: sun-dark weathered skin, a strong
// stubbled jaw, an old knife scar, a broken nose, a steel-blue modelled eye under a
// heavy brow, a human ear, a fleshed left hand with scabbed knuckles. His RIGHT half
// has rotted away: the skin torn back (raw meat at the lip, necrotic grey-green, a
// bruised ring) to the bare skull, cheekbone and teeth, sinew strung across the
// torn cheek, crude black stitches where someone sewed him shut, a glowing Serket-
// green eye deep in the bare socket, the right breast torn open over the ribs and a
// skeletal right hand on the gun. Scraggly black hair falls from under the hat to
// the shoulders in rigged locks (hair_l, hair_r, hair_bl, hair_br chains) that sway on their
// own (hairSway.ts).
//
// Look ('punk', the default): a cropped black biker jacket thrown open over the
// chest (studded lapels, popped collar, zippers, hot-rod flames, back rocker patch),
// a big spiked pauldron + chain on the right shoulder, the left sleeve torn off
// (short spikes on the stump, Pinch's perch), spiked and studded wrist cuffs, the
// outlaw mask, round shades, a saddle-leather board sling across the chest, studded
// gun belt with an oval buckle, ripped skinny jeans with a wallet chain, black
// harness cowboy boots with rowel spurs, and a battered cowboy hat.
import * as THREE from 'three';
import { VoxelModel, VF } from '../../../engine/voxel/VoxelModel';
import { voxelMesh } from '../../../engine/voxel/Rig';
import type { RigSpec, PartSpec, SocketSpec, V3, RigInstance } from '../../../engine/voxel/Rig';
import { TOON, Ramp } from '../style';
import { defaultExpressions } from '../toon/humanoid';
import { SUNDOWN_EXPRESSIONS } from './skeleton';
import { frogWigHat, FROG_WIG_TOP } from '../enemies/frog';
import type { CowboyLook, HatId, OutfitId } from './skeleton';
import { Sc, Warp, Col, clamp, lerp, sstep, vadd, vsub, vmul, vdot, vcross, vlen, vnorm, distPoly, spline, resample, shadeRamps, splitOff } from './sculpt';
import { SKIN, STUB, STUB_DOT, SCAR, LIP, NAIL, BROWHAIR, HEYE, ROT, BRUISE, MEAT, SINEW, CAVITY, THREAD_BLK, HAIR, HAIR_ALT, HAIR_TIP, HAIR_GREY, rng, vhash, dedupe, skinOver, rotEdgeCol, blotch, markBone, boneEdgeCol, stitch, strand, splitY } from './fleshKit';
import { installHairSway, type HairChain } from './hairSway';

/** metres per voxel of the HD player build */
export const SUNDOWN_HD_VS = 1 / 96;
const S = 1.5; // voxels per design unit
/** metres per output unit (one design unit of the unwarped head family) */
const UH = S * SUNDOWN_HD_VS;
const ramp = (base: number, shade: number, hi: number, dark: number): Ramp => ({ base, shade, hi, dark });

// ================================================================== PALETTE
const BN = ramp(0xf4ddb6, 0xe2c79a, 0xfcebcf, 0xb8936a);
const ENAMEL = 0xfff4de;
const SOCK = { wall: 0x7a4a2a, mid: 0x55331d, deep: 0x311c0f, void: 0x170d07 };
const EYE = { ball: 0x15110e, ring: 0x3fbf24, iris: 0x2a6a1a, core: 0xa8ff4a, glint: 0xf4ffe6, dim: 0x3c4438 };
const LEA = ramp(0x302e33, 0x211f24, 0x58555e, 0x141316); // black biker leather, cool sheen
const LEA_EDGE = 0x67626c;
const CHR = ramp(0xb6bec9, 0x6f7682, 0xf4f8ff, 0x444952);
const FLAME = [0xffd64e, 0xf68a22, 0xdc3a1a];
const FLAME_LINE = 0x8e1c10;
const DEN = ramp(0x3d5379, 0x2d3e5d, 0x5d77a2, 0x1e2a41);
const THREAD = 0xd9a03e;
const FRAY = 0xe6dfcf;
const COPPER = 0xc87a3a;
const STRAP = ramp(0x84502c, 0x663c20, 0xa36a40, 0x3e2414);
const BOOT = ramp(0x2c2729, 0x1d191b, 0x4a4246, 0x0f0d0e);
const SOLE = 0x1b1513;
const HEEL = ramp(0x4b3527, 0x37261b, 0x604534, 0x22150d);
const STITCH = 0x9c9aa4;
const VENOM = 0x8cf03c;
/** dark amber chitin (Serket's curse grown over his bones): plates, gauntlets, the tail's armour */
const CHI = ramp(0x9c5c26, 0x713f19, 0xd28d3e, 0x4a2a12);
const M = VF.METAL;
markBone(BN.base, BN.shade, BN.hi, ENAMEL);

// ================================================================== JOINTS (design units, identical to the legacy grid)
const J: Record<string, V3> = {
  pelvis: [0, 26.5, -1.5],
  waist: [0, 29.5, -4.5],
  neck: [0, 46, -1.5],
  jaw: [0, 49.5, -2],
  eye: [3, 54, 6],
  brow: [3, 56.5, 5.5],
  hat: [0, 59, -1],
  shoulder: [8, 42.5, 0],
  elbow: [8, 33, 0],
  hand: [9, 21.5, 0],
  hip: [4, 24, 0],
  knee: [3.5, 15.5, 0],
};
const SKULL_TOP = 63;
const mg = (p: V3): V3 => [-p[0], p[1], p[2]];
const vx = (p: V3): V3 => [p[0] * S, p[1] * S, p[2] * S];

// ================================================================== PROPORTION WARPS (design layout -> lean cartoon revenant, output units)
// A little cartoony (user note, latest): about 5.3 heads, 1.59 m to the crown, a slightly bigger head and hands,
// lean and wiry with a V (broad shoulders, narrow waist and hips), never fat or squat. The head family keeps
// its exact sculpt; the grid (1/96 m) makes it 30 cm, and the warps below fit the body to it.
/** the head family sits HEAD_DY output units above its design height (an integer number of voxels: 57) */
const HEAD_DY = 38;
/** trunk width and depth by design height (output units per design unit): narrow hips, a slim waist, a broad
 *  chest and shoulders (the V), a lean neck */
const BODY_KX: [number, number][] = [[24, 1.2], [27.5, 1.12], [31, 1.06], [35, 1.2], [38.5, 1.38], [41.5, 1.52], [43.4, 1.52], [45.6, 1.22]];
const BODY_KZ: [number, number][] = [[24, 1.08], [29, 0.98], [32, 0.98], [36, 1.15], [40.5, 1.22], [43.4, 1.2], [45.6, 1.15]];
/** height map of the trunk and legs: ankle 8 cm, knee 40 cm, hip 72 cm, waist 86 cm, shoulder joint 1.2 m, a short
 *  visible neck, chin 1.29 m, crown 1.59 m */
const Y_BODY: [number, number][] = [[0, 0], [3, 4.8], [15.5, 25.6], [24, 46], [29.5, 55], [36, 65.6], [42.5, 76.8], [44, 78.6], [46, 84], [52, 90]];
/** height map of the hanging arm: elbow 93 cm, wrist 71 cm, grip 64 cm, fingertips at mid-thigh */
const Y_ARM: [number, number][] = [[15, 34.6], [21.5, 41.2], [25.6, 45.5], [33, 59.6], [42.5, 76.8], [52, 90]];
/** the trunk (x and z scale with height; the neck column stays centred under the head) */
const W_BODY = new Warp(Y_BODY, BODY_KX, BODY_KZ, 0, 0, -1.5, -1.5);
const KX_AT = (y: number) => W_BODY.kx(y);
const Z0_AT = (y: number) => -1.5 + 1.5 * W_BODY.kz(y);
/** design z = 0 (the limb axes) at the shoulders, in output space */
const Z0 = Z0_AT(42.5);
/** arms: lean and wiry; big cartoon hands; the shoulder cap a little tighter */
const W_ARM = (s: number) => new Warp(Y_ARM, [[23.6, 1.72], [25.6, 1.62], [33, 1.66], [40.5, 1.78], [43.5, 1.62]], [[23.6, 1.8], [25.6, 1.62], [33, 1.64], [40.5, 1.72], [43.5, 1.58]], s * 8, s * 8 * KX_AT(42.5), 0, Z0);
/** legs: long and lean, worn boots */
const W_LEG = (s: number) => new Warp(Y_BODY, [[1, 1.84], [5, 1.72], [12, 1.66], [20, 1.78]], [[1, 1.8], [5, 1.66], [12, 1.64], [20, 1.72]], s * 4, s * 4 * KX_AT(24), 0, Z0_AT(24));
const WA_L = W_ARM(1), WA_R = W_ARM(-1), WL_L = W_LEG(1), WL_R = W_LEG(-1);
/** the warp new sculpts are made with (null: the unwarped head family) */
let WARP: Warp | null = null;
const sc = (name: string) => new Sc(name, S, WARP);
function warped<T>(w: Warp | null, f: () => T): T {
  const prev = WARP;
  WARP = w;
  try {
    return f();
  } finally {
    WARP = prev;
  }
}
/** design point -> output point through w (null: the head family, lifted by HEAD_DY) */
const toOut = (w: Warp | null, p: V3): V3 => (w ? w.fwd(p) : [p[0], p[1] + HEAD_DY, p[2]]);
/** dedupe a body model against a head-family model (which sits HEAD_DY * S voxels higher in rig space) */
function dedupeLifted(body: VoxelModel, headFam: VoxelModel) {
  const dy = HEAD_DY * S, del: V3[] = [];
  body.forEach((x, y, z) => {
    if (headFam.has(x, y - dy, z)) del.push([x, y, z]);
  });
  for (const [x, y, z] of del) body.del(x, y, z);
}
const pw = (v: number, p: number) => Math.pow(Math.abs(v), p);

// ================================================================== BODY ENVELOPES (garments are shells around these)
/** rows: [y, half width x, half depth z, centre z]; smooth-interpolated in y */
type Env = [number, number, number, number][];
function envAt(e: Env, y: number): [number, number, number] {
  if (y <= e[0][0]) return [e[0][1], e[0][2], e[0][3]];
  for (let i = 1; i < e.length; i++)
    if (y <= e[i][0]) {
      const a = e[i - 1], b = e[i], t = sstep((y - a[0]) / (b[0] - a[0]));
      return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
    }
  const l = e[e.length - 1];
  return [l[1], l[2], l[3]];
}
const EP = 2.5;
function rhoOf(e: Env, x: number, y: number, z: number) {
  const [hx, hz, zc] = envAt(e, y);
  return Math.pow(Math.pow(Math.abs(x) / hx, EP) + Math.pow(Math.abs(z - zc) / hz, EP), 1 / EP);
}
/** angle around the body: 0 = back centre, +pi/2 = left side, +-pi = front */
function thetaOf(e: Env, x: number, y: number, z: number) {
  const [hx, hz, zc] = envAt(e, y);
  return Math.atan2(x / hx, -(z - zc) / hz);
}
/** surface point at angle th / height y, pushed out along the normal by off; also returns the normal */
function envPoint(e: Env, th: number, y: number, off: number): { p: V3; n: V3 } {
  const [hx, hz, zc] = envAt(e, y);
  const s = Math.sin(th), c = Math.cos(th);
  const x = hx * Math.sign(s) * Math.pow(Math.abs(s), 2 / EP), z = zc - hz * Math.sign(c) * Math.pow(Math.abs(c), 2 / EP);
  const nx = (Math.sign(x) * Math.pow(Math.abs(x) / hx, EP - 1)) / hx, nz = (Math.sign(z - zc) * Math.pow(Math.abs(z - zc) / hz, EP - 1)) / hz;
  const nl = Math.hypot(nx, nz) || 1;
  const n: V3 = [nx / nl, 0, nz / nl];
  return { p: [x + n[0] * off, y, z + n[2] * off], n };
}
function frontZ(e: Env, x: number, y: number, off: number) {
  const [hx, hz, zc] = envAt(e, y);
  const a = Math.min(0.995, Math.abs(x) / hx);
  return zc + hz * Math.pow(1 - Math.pow(a, EP), 1 / EP) + off;
}
function backZ(e: Env, x: number, y: number, off: number) {
  const [hx, hz, zc] = envAt(e, y);
  const a = Math.min(0.995, Math.abs(x) / hx);
  return zc - hz * Math.pow(1 - Math.pow(a, EP), 1 / EP) - off;
}
const havg = (e: Env, y: number) => {
  const [hx, hz] = envAt(e, y);
  return (hx + hz) / 2;
};

const PUNK_ENV: Env = [
  [29.6, 6.55, 4.6, -1.0],
  [32.0, 6.6, 4.9, -1.0],
  [35.0, 6.7, 5.2, -1.0],
  [38.0, 6.75, 5.35, -1.0],
  [40.0, 6.95, 5.35, -1.05],
  [41.5, 7.6, 5.3, -1.1],
  [42.8, 8.0, 5.1, -1.2],
  [43.9, 7.4, 4.8, -1.3],
  [44.7, 6.0, 4.3, -1.5],
  [45.3, 4.5, 3.8, -1.7],
];
const DUSTER_ENV: Env = [
  [29.4, 6.9, 4.9, -1.1],
  [33.0, 7.0, 5.3, -1.1],
  [37.0, 7.05, 5.5, -1.1],
  [40.0, 7.2, 5.5, -1.1],
  [41.6, 7.8, 5.4, -1.15],
  [42.9, 8.2, 5.2, -1.2],
  [44.0, 7.5, 4.9, -1.3],
  [44.8, 6.1, 4.4, -1.5],
  [45.5, 4.6, 3.9, -1.7],
];
const VEST_ENV: Env = [
  [30.4, 6.5, 4.75, -1.0],
  [34.0, 6.65, 5.15, -1.0],
  [38.0, 6.75, 5.35, -1.0],
  [41.0, 6.9, 5.3, -1.1],
  [43.4, 6.6, 4.8, -1.3],
  [44.6, 5.4, 4.2, -1.5],
];
const PONCHO_ENV: Env = [
  [32.6, 11.2, 7.7, -1.0],
  [36.0, 10.4, 7.2, -1.0],
  [39.0, 9.6, 6.8, -1.0],
  [41.5, 8.9, 6.3, -1.1],
  [43.5, 7.7, 5.6, -1.2],
  [44.9, 5.8, 4.6, -1.4],
  [45.8, 4.2, 3.7, -1.6],
];
const JEANS_ENV: Env = [
  [19.8, 5.8, 3.7, -0.9],
  [21.5, 6.45, 4.15, -1.05],
  [23.5, 6.8, 4.45, -1.2],
  [25.4, 6.75, 4.4, -1.3],
  [26.9, 6.55, 4.3, -1.35],
];
const HIP_ENV: Env = [
  [24.2, 6.4, 4.2, -1.6],
  [27.4, 6.3, 4.1, -1.6],
];

// ================================================================== SMALL HARDWARE
/** domed chrome stud on a surface (p on the surface, n outward) */
function stud(m: Sc, p: V3, n: V3, r = 0.5, pyramid = false) {
  const c = vadd(p, vmul(n, r * 0.25));
  m.ell(c, [r, r, r], (x, y, z) => {
    const up = y - c[1];
    return up > r * 0.25 ? CHR.hi : up < -r * 0.3 ? CHR.shade : CHR.base;
  }, { flags: M, p: pyramid ? 1.25 : 2 });
}
/** tapered chrome spike from a base point along dir */
function spike(m: Sc, base: V3, dir: V3, L: number, r0: number) {
  const d = vnorm(dir);
  const a = vsub(base, vmul(d, 0.35));
  const b = vadd(base, vmul(d, L));
  m.cap(a, b, r0, 0.06, (x, y, z) => {
    const t = vdot(vsub([x, y, z], base), d) / L;
    const side = (y - lerp(base[1], b[1], clamp(t, 0, 1))) * 0.8;
    return t > 0.72 ? CHR.hi : side > 0.12 ? CHR.hi : t < 0.3 && side < 0 ? CHR.shade : CHR.base;
  }, { flags: M });
  stud(m, base, d, r0 * 1.18);
}
/** chain of alternating flat / edge links along a smooth path */
function chain(m: Sc, pts: V3[], link = 1.7, col: Ramp = CHR) {
  const smooth = spline(pts, 10);
  const samples = resample(smooth, link * 0.62);
  samples.forEach((s, k) => {
    const t = s.t;
    let w1 = vcross(t, [0, 1, 0]);
    if (vlen(w1) < 0.2) w1 = vcross(t, [1, 0, 0]);
    w1 = vnorm(w1);
    const w2 = vnorm(vcross(t, w1));
    const flat = (k & 1) === 0;
    m.oell(s.p, [t, flat ? w1 : w2, flat ? w2 : w1], [link * 0.5, 0.5, 0.26], flat ? (x, y, z) => (y > s.p[1] + 0.1 ? col.hi : col.base) : col.shade, { flags: M });
  });
}

// ================================================================== SKULL
interface SkullParts {
  head: Sc;
  jaw: Sc;
  /** the bone brow over the bare (right) socket; the living brow is humanBrow() */
  brow_r: VoxelModel;
}
const SOCKET_C = (s: number): V3 => [s * 3.2, 53.85, 7.1];
const SOCKET_R: V3 = [2.3, 2.25, 3.75];
const inSocket = (x: number, y: number, z: number, grow = 1) => {
  const s = x >= 0 ? 1 : -1, c = SOCKET_C(s);
  return Math.pow(Math.abs(x - c[0]) / (SOCKET_R[0] * grow), 2.5) + Math.pow(Math.abs(y - c[1]) / (SOCKET_R[1] * grow), 2.5) + Math.pow(Math.abs(z - c[2]) / (SOCKET_R[2] * grow), 2.5) <= 1;
};
const inNose = (x: number, y: number, z: number) => {
  const a = ((Math.abs(x) - 0.6) / 0.82) ** 2 + ((y - 50.9) / 1.42) ** 2 + ((z - 6.6) / 2.1) ** 2 <= 1;
  const b = (x / 0.48) ** 2 + ((y - 52.05) / 0.68) ** 2 + ((z - 6.5) / 1.7) ** 2 <= 1;
  return a || b;
};

function buildSkull(): SkullParts {
  const h = sc('head');
  const B = BN.base;
  // cranium: a slightly boxy dome
  h.ell([0, 55.4, -0.8], [6.15, 7.6, 6.9], B, { p: 2.15 });
  // skull base / occiput and mastoids
  h.ell([0, 49.7, -4.4], [3.7, 2.3, 2.6], B, { p: 2.2 });
  for (const s of [1, -1]) h.ell([s * 4.3, 48.7, -2.6], [1.15, 1.4, 1.2], B);
  // face mass (wraps back at the sides)
  h.ell([0, 52.4, 1.4], [4.95, 4.7, 4.75], B, { p: 2.9 });
  // cheekbones + zygomatic arches running back to the ear
  for (const s of [1, -1]) {
    h.ell([s * 4.6, 51.45, 4.25], [1.8, 1.35, 1.55], B, { p: 2.2 });
    h.cap([s * 5.55, 51.6, 3.4], [s * 6.25, 51.3, -1.6], 0.78, 0.6, B); // the zygomatic arch, standing proud
    // the temple hollow above it and the raised rim of the eye socket
    h.ell([s * 6.45, 55.2, 1.0], [0.85, 1.7, 1.9], 0, { mode: 'carve' });
    h.walls([s > 0 ? 5 : -7.5, 53, -1.5], [s > 0 ? 7.5 : -5, 57.5, 3.5], (x, y, z) => ((x - s * 6.45) / 0.85) ** 2 + ((y - 55.2) / 1.7) ** 2 + ((z - 1.0) / 1.9) ** 2 <= 1, BN.shade);
    if (s < 0) {
      // the bare socket's rim, raised and lit, at the face just behind the lens
      const c = SOCKET_C(s), rim: V3[] = [];
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.25) rim.push([c[0] + (SOCKET_R[0] + 0.1) * Math.cos(a), c[1] + (SOCKET_R[1] + 0.08) * Math.sin(a), 5.75 - 0.35 * Math.abs(Math.cos(a))]);
      h.path(rim, () => 0.38, (x, y) => (y > c[1] ? BN.hi : B));
    }
  }
  // maxilla (upper jaw) and the glabella between the brows
  h.ell([0, 49.0, 3.3], [3.75, 1.95, 2.75], B, { p: 2.4 });
  h.ell([0, 56.35, 5.95], [1.15, 0.9, 0.6], B);
  // atlas knob under the skull (meets the neck vertebrae)
  h.cap([0, 47.6, -2.5], [0, 46.4, -2.3], 0.95, 0.8, BN.shade);
  // dark mouth interior / palate (seen when the jaw drops)
  h.ell([0, 47.1, 2.5], [3.35, 0.6, 2.35], SOCK.void);
  // upper teeth: enamel around the front of the arch, seams between teeth
  const tid = (x: number, z: number) => Math.round(Math.atan2(x, z - 2.2) / 0.42);
  h.region([-3.9, 46.9, 0.6], [3.9, 48.75, 6.2], (x, y, z) => pw(x / 2.8, 2.6) + pw((z - 3.0) / 2.05, 2.6) > 1 && z > 1.2, (x, y, z) => {
    const k = S;
    const t0 = tid(x, z), tx = tid(x + Math.sign(x || 1) / k, z), tz = tid(x, z - 1 / k);
    return t0 !== tx || t0 !== tz ? SOCK.mid : y < 47.4 ? ENAMEL : BN.hi;
  }, { mode: 'paint' });
  // eye sockets: deep rounded-square recesses, walls darkening with depth
  for (const s of [1, -1]) h.ell(SOCKET_C(s), SOCKET_R, 0, { p: 2.5, mode: 'carve' });
  h.walls([-6, 50, 2], [6, 57, 7], (x, y, z) => inSocket(x, y, z), (x, y, z) => (z > 5.55 ? null : z > 4.7 ? SOCK.wall : z > 3.9 ? SOCK.mid : SOCK.deep));
  // nasal aperture (inverted heart)
  h.region([-1.6, 49, 4], [1.6, 53, 9], inNose, 0, { mode: 'carve' });
  h.walls([-2, 48.5, 3], [2, 53.5, 7], inNose, (x, y, z) => (z > 5.6 ? SOCK.wall : SOCK.deep));
  // a crack across the right brow (story, not noise) and soft cranial sutures
  const crack: V3[] = [[-3.5, 57.4, 6.05], [-2.9, 58.5, 5.75], [-3.35, 59.4, 5.25], [-2.6, 60.6, 4.3], [-2.95, 61.5, 3.0], [-2.25, 62.3, 1.3]];
  const branch: V3[] = [[-2.9, 58.5, 5.75], [-1.9, 59.1, 5.6], [-1.6, 59.9, 5.3]];
  h.region([-5, 56.5, 0], [0, 63.5, 7], (x, y, z) => distPoly([x, y, z], crack) < 0.42 || distPoly([x, y, z], branch) < 0.3, SOCK.mid, { mode: 'paint' });
  const zig = (a: V3, b: V3, n: number, amp: number, axis: 0 | 2) => {
    const out: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const p = vadd(a, vmul(vsub(b, a), i / n));
      p[axis] += i % 2 ? amp : -amp;
      out.push(p);
    }
    return out;
  };
  const coronal = [...zig([-6.0, 57.6, -0.2], [0, 63.1, 0.9], 9, 0.32, 2), ...zig([0, 63.1, 0.9], [6.0, 57.6, -0.2], 9, 0.32, 2)];
  const sagittal = zig([0, 63.1, 0.9], [0, 58.4, -7.4], 10, 0.3, 0);
  h.region([-6.5, 56, -8], [6.5, 63.5, 2], (x, y, z) => y > 57 && (distPoly([x, y, z], coronal) < 0.33 || distPoly([x, y, z], sagittal) < 0.33), BN.shade, { mode: 'paint' });

  // ---- brow ridges (split into brow_l / brow_r so expressions can tilt them)
  const br = sc('brow');
  for (const s of [1, -1])
    br.path([[s * 5.75, 55.95, 4.35], [s * 4.7, 56.75, 5.85], [s * 3.1, 57.15, 6.65], [s * 1.3, 56.95, 6.7]], (t) => 1.02 - 0.14 * Math.abs(t - 0.6), B);
  shadeRamps(br.m, [BN], true);
  splitOff(br, 'brow_l', (x) => x > 0.9); // (under the living brow: dropped)
  const brow_r = splitOff(br, 'brow_r', (x) => x < -0.9);
  h.merge(br.m); // the bit over the glabella stays on the skull

  // ---- mandible
  const jw = sc('jaw');
  for (const s of [1, -1]) {
    const body: V3[] = [[s * 4.7, 45.95, -1.7], [s * 4.4, 45.4, 1.6], [s * 3.35, 45.05, 4.2], [s * 1.6, 44.9, 5.5], [0, 44.85, 5.85]];
    jw.sweep(body, (t) => [0.95, 1.3 - 0.15 * t, 0.95], B, 0.3);
    jw.cap([s * 4.8, 45.8, -1.9], [s * 5.15, 49.0, -2.25], 0.88, 0.7, B); // ramus
    jw.ell([s * 5.15, 49.35, -2.2], [0.85, 0.65, 0.95], B); // condyle (the hinge)
    jw.cap([s * 4.7, 47.0, -0.6], [s * 4.5, 48.5, 0.75], 0.55, 0.32, B); // coronoid
  }
  jw.ell([0, 44.55, 5.45], [1.95, 1.0, 1.05], B); // chin
  jw.ell([0, 45.8, 2.25], [3.05, 0.5, 2.3], SOCK.void); // floor of the mouth
  // lower teeth ring along the arch, seams offset from the upper row (they interlock)
  const ltid = (x: number, z: number) => Math.round(Math.atan2(x, z - 2.3) / 0.42 + 0.5);
  jw.region([-4.1, 45.9, 0.4], [4.1, 47.0, 6.1], (x, y, z) => {
    const o = pw(x / 3.5, 2.4) + pw((z - 2.3) / 3.5, 2.4);
    const i = pw(x / 2.4, 2.4) + pw((z - 2.3) / 2.38, 2.4);
    return o <= 1 && i > 1 && z > 0.8;
  }, (x, y, z) => {
    const t0 = ltid(x, z), tx = ltid(x + Math.sign(x || 1) / S, z), tz = ltid(x, z - 1 / S);
    return t0 !== tx || t0 !== tz ? SOCK.mid : ENAMEL;
  });
  shadeRamps(h.m, [BN], true);
  shadeRamps(jw.m, [BN], false);
  return { head: h, jaw: jw, brow_r };
}

// ---- modelled eyes: dark glossy orbs nested in the sockets with glowing pupils
type EyeVar = 'normal' | 'intense' | 'wide' | 'dim' | 'dead' | 'shut';
function eyeModel(name: string, s: number, v: EyeVar) {
  const e = sc(name);
  const c: V3 = [(s * 10) / 3, 54, 3.45]; // centre on voxel boundaries -> a 2x2 pupil, nested deep in the socket
  const R = 1.6;
  e.ell(c, [R, R, R], EYE.ball, { flags: M });
  const ci = Math.round(c[0] * S), cj = Math.round(c[1] * S);
  for (let di = -2; di <= 1; di++)
    for (let dj = -2; dj <= 1; dj++) {
      const ox = di + 0.5, oy = dj + 0.5;
      if (Math.abs(ox) > 1 && Math.abs(oy) > 1) continue; // round the 4x4 block
      const core = Math.abs(ox) < 1 && Math.abs(oy) < 1;
      const glint = core && ox < 0 && oy > 0;
      const i = ci + di, j = cj + dj;
      let l = 30;
      while (l > -10 && !e.m.has(i, j, l)) l--;
      if (l <= -10) continue;
      let col = EYE.ball, fl: number = M;
      if (v === 'dead') col = core ? EYE.dim : EYE.ball;
      else if (v === 'shut') {
        if (core && oy < 0) (col = EYE.core), (fl = VF.GLOW);
        else if (!core && Math.abs(oy) < 1 && oy < 0) (col = EYE.ring), (fl = VF.EMISSIVE);
      } else if (v === 'dim') {
        if (core) (col = EYE.ring), (fl = VF.EMISSIVE);
      } else if (core) {
        col = glint && v !== 'intense' ? EYE.glint : EYE.core;
        fl = VF.GLOW;
      } else if (v === 'wide') (col = EYE.core), (fl = VF.GLOW);
      else if (v === 'normal') col = EYE.iris;
      e.m.set(i, j, l, col, fl);
      if (core && v !== 'dead' && v !== 'dim') e.m.set(i, j, l - 1, EYE.ring, VF.EMISSIVE);
    }
  return e.m;
}
const EYE_EXPR: Record<string, [EyeVar, EyeVar]> = {
  neutral: ['normal', 'normal'],
  focus: ['intense', 'intense'],
  smug: ['intense', 'normal'],
  surprised: ['wide', 'wide'],
  hurt: ['dim', 'dim'],
  angry: ['intense', 'intense'],
  laugh: ['shut', 'shut'],
  wink: ['shut', 'normal'],
  dead: ['dead', 'dead'],
  determined: ['intense', 'intense'],
};

// ================================================================== THE HALF-DEAD FACE
const keyAt = (k: [number, number][], v: number) => {
  if (v <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (v <= k[i][0]) return lerp(k[i - 1][1], k[i][1], sstep((v - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
};
/** x of the torn edge across the face at height y (front view): the right half has rotted away */
const HEAD_EDGE: [number, number][] = [[42, -1.5], [45.5, -1.6], [47.4, -2.15], [49.0, -1.4], [49.9, -0.2], [51.6, -0.1], [52.9, -0.55], [54.2, -1.05], [56.2, -0.75], [57.6, 0.0], [59.0, -0.1], [60.5, -1.5], [64, -2.2]];
/** signed distance (u, approx.) to the rot on the head: < 0 eaten to the bone, > 0 living skin.
 *  The edge runs down beside the nose, bites into the right cheek, climbs over the forehead and
 *  wraps back round the right temple (the back of the head keeps its skin and hair). */
function headRotSdf(x: number, y: number, z: number) {
  const jag = 0.22 * Math.sin(y * 2.7 + z * 0.8) + 0.14 * Math.sin(y * 6.3 + x * 0.9 + 1.3) + 0.08 * Math.sin(z * 4.1 + y);
  return x - (keyAt(HEAD_EDGE, y) + jag - 0.95 * Math.max(0, 1.6 - z));
}
const cen = (i: number) => (i + 0.5) / S;
const vi = (x: number) => Math.round(x * S - 0.5);

/** the living eye's opening, voxel rows (y = 53.0 / 53.67 / 54.33) with their column spans */
const ALMOND: [number, number, number][] = [[81, 3, 6], [80, 2, 7], [79, 3, 6]];
/**
 * His living left eye: a wet orb (white, steel-blue iris, pupil, catch-light) with real lids
 * that close over it for the expressions. Cells the head already fills are skipped.
 */
function humanEye(v: EyeVar, head: VoxelModel | null) {
  const m = new VoxelModel('eye_l');
  const free = (i: number, j: number, l: number) => !head || !head.has(i, j, l);
  for (let j = 77; j <= 83; j++)
    for (let i = 0; i <= 9; i++)
      for (let l = 3; l <= 9; l++) {
        const x = cen(i), y = cen(j), z = cen(l);
        if (((x - 3.4) / 2.25) ** 2 + ((y - 53.67) / 1.6) ** 2 + ((z - 4.65) / 2.0) ** 2 > 1 || !free(i, j, l)) continue;
        m.set(i, j, l, y > 54 ? HEYE.whiteSh : HEYE.white, M);
      }
  const front = (i: number, j: number) => {
    for (let l = 9; l >= 3; l--) if (m.has(i, j, l)) return l;
    return -1;
  };
  const dead = v === 'dead';
  const iris = dead ? HEYE.cloud : HEYE.iris, irisLo = dead ? HEYE.cloud : HEYE.irisLo, irisSh = dead ? 0x6e777a : HEYE.irisSh;
  const face: Record<string, number> = {
    '2,80': HEYE.corner, '3,80': HEYE.white, '4,80': dead || v === 'dim' ? iris : HEYE.glint, '5,80': dead ? 0x5c6467 : HEYE.pupil, '6,80': iris, '7,80': HEYE.whiteSh,
    '3,81': HEYE.whiteSh, '4,81': v === 'wide' ? iris : irisSh, '5,81': v === 'wide' ? iris : irisSh, '6,81': v === 'wide' ? iris : irisSh,
    '3,79': HEYE.white, '4,79': irisLo, '5,79': irisLo, '6,79': iris,
  };
  for (const [j, i0, i1] of ALMOND)
    for (let i = i0; i <= i1; i++) {
      const l = front(i, j);
      const c = face[i + ',' + j];
      if (l >= 0 && c !== undefined) m.set(i, j, l, c, c === HEYE.glint ? VF.EMISSIVE : M);
    }
  // lids (skin, one voxel proud of the ball) close over the opening per expression
  const lid = (j: number, i0: number, i1: number, c: number) => {
    for (let i = i0; i <= i1; i++) if (free(i, j, 10)) m.set(i, j, 10, c);
  };
  if (v === 'intense') {
    lid(81, 3, 6, HEYE.lash); // the lid drops into a hard glare
    lid(79, 3, 3, SKIN.shade);
    lid(79, 6, 6, SKIN.shade);
  } else if (v === 'dim') lid(81, 3, 6, SKIN.base);
  else if (dead) {
    lid(81, 3, 6, SKIN.shade);
    lid(80, 2, 7, HEYE.lash);
  } else if (v === 'shut') {
    lid(81, 3, 6, SKIN.base);
    lid(80, 3, 6, SKIN.base);
    lid(80, 2, 2, HEYE.lash);
    lid(80, 7, 7, HEYE.lash);
    lid(79, 3, 6, HEYE.lash);
  }
  return m;
}

/** heavy living brow with a thick black eyebrow, split by an old scar (part brow_l) */
function humanBrow() {
  const b = sc('brow_l');
  const pts: V3[] = [[5.9, 56.35, 4.4], [4.75, 57.0, 5.95], [3.2, 57.35, 6.7], [1.45, 57.15, 6.85]];
  const browY = (x: number) => keyAt([[1.45, 57.15], [3.2, 57.35], [4.75, 57.0], [5.9, 56.35]], x);
  b.path(pts, (t) => 0.98 - 0.12 * t, (x, y, z) => {
    if (y < browY(x) - 0.1) return SKIN.base;
    if (Math.abs(x - 4.05) < 0.3) return SCAR;
    return BROWHAIR;
  });
  return b.m;
}

/** the living ear on the left of the head */
function humanEar(f: Sc) {
  const K = SKIN.base;
  f.ell([6.4, 52.45, -2.4], [0.42, 1.75, 1.05], K); // the flat of the ear
  const rim: V3[] = [];
  for (let a = -0.35; a <= 3.45; a += 0.22) rim.push([6.62 + 0.22 * Math.sin(a), 52.55 + 1.85 * Math.cos(a - 0.15), -2.45 - 1.15 * Math.sin(a)]);
  f.path(rim, () => 0.42, K); // helix
  f.ell([6.55, 50.85, -2.15], [0.42, 0.58, 0.5], K); // lobe
  f.ell([6.62, 52.05, -1.35], [0.3, 0.42, 0.3], K); // tragus
  f.ell([6.85, 52.3, -2.3], [0.4, 0.8, 0.52], SKIN.dark, { mode: 'paint' }); // concha in shadow
}

/** skin colour of the living face (lips, scar, stubble, eye bags, crow's feet); `jaw` = the lower-face part */
function faceSkinCol(x: number, y: number, z: number, i: number, j: number, l: number, jaw: boolean): number {
  const ax = Math.abs(x);
  // lips
  if (!jaw && y < 48.0 && ax < 1.95 && z > 5.55) return LIP;
  if (jaw && y > 46.25 && ax < 1.85 && z > 5.35) return LIP;
  if (ax > 1.9 && ax < 2.45 && y > 46.9 && y < 47.75 && z > 4.2) return SKIN.dark; // mouth corners
  // crisp planes on the living side: the lit top plane of the cheekbone, the shadow under it, the temple hollow
  if (!jaw && x > 3.4 && x < 5.7 && z > 2.4 && y > 51.95 && y < 52.55) return SKIN.hi;
  if (!jaw && x > 3.2 && x < 5.9 && z > 1.6 && Math.abs(y - (50.3 - (x - 3.2) * 0.15)) < 0.26) return SKIN.shade;
  if (!jaw && x > 5.55 && y > 54.0 && y < 57.2 && z > -0.6 && z < 3.0) return SKIN.shade;
  // an old knife scar down the left cheek (no stubble grows on it)
  if (x > 0 && z > 2.2 && distPoly([x, y, 0], [[5.3, 52.8, 0], [4.65, 51.05, 0], [3.85, 48.55, 0]]) < 0.3) return SCAR;
  // eye bags, the lid crease and crow's feet round the living eye
  if (x > 1.4 && x < 5.4 && y > 51.95 && y < 52.7 && z > 5.3) return SKIN.shade;
  if (x > 1.8 && x < 5.2 && y > 54.7 && y < 55.35 && z > 5.6) return SKIN.shade;
  if (x > 5.2 && x < 6.4 && z > 2 && (distPoly([x, y, 0], [[5.3, 53.95, 0], [6.25, 54.45, 0]]) < 0.17 || distPoly([x, y, 0], [[5.3, 53.4, 0], [6.3, 53.2, 0]]) < 0.17)) return SKIN.shade;
  // two weathered lines across the forehead
  if (x > 0.7 && x < 4.4 && z > 4 && (Math.abs(y - 58.05 - 0.08 * x) < 0.2 || Math.abs(y - 58.75 - 0.05 * x) < 0.18)) return SKIN.shade;
  // stubble: the jaw, chin and upper lip (thinning out toward the cheekbones)
  const top = 50.1 + 0.4 * Math.sin(x * 2.1) - (ax < 1.4 && z > 6.2 ? 9 : 0);
  if ((jaw || y < top) && z > -2.8 && y > 42.5) {
    const h = vhash(i, j, l);
    if (y > top - 0.7 && !jaw) return h < 0.3 ? STUB_DOT : h < 0.6 ? STUB : SKIN.base;
    return h < 0.16 ? STUB_DOT : STUB;
  }
  if (jaw && Math.abs(x - 0.1) < 0.35 && Math.abs(y - 44.6) < 0.35) return SKIN.shade; // the cleft of a hard chin
  return SKIN.base;
}

/** merge bone and living skin: skin wins on the living side, the bone shows where it has rotted away */
function composeFace(bone: VoxelModel, skin: VoxelModel, name: string, jaw: boolean) {
  const out = new VoxelModel(name);
  bone.forEach((i, j, l, c, f) => {
    const d = headRotSdf(cen(i), cen(j), cen(l));
    if (d < 0 || !skin.has(i, j, l)) out.set(i, j, l, d < 0 ? boneEdgeCol(c, d) : c, f);
  });
  skin.forEach((i, j, l) => {
    const x = cen(i), y = cen(j), z = cen(l);
    const d = headRotSdf(x, y, z);
    if (d < 0) return;
    const c = skin.get(i, j, l)! & 0xffffff;
    const base = c === (SKIN.base & 0xffffff) ? faceSkinCol(x, y, z, i, j, l, jaw) : c;
    out.set(i, j, l, rotEdgeCol(d, x, y, z, base));
  });
  // the torn lip stands a little proud of the bone and curls back
  const lip: V3[] = [];
  out.forEach((i, j, l) => {
    const d = headRotSdf(cen(i), cen(j), cen(l));
    if (d < 0.05 || d > 0.6) return;
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V3[]) {
      const ni = i + a, nj = j + b, nl = l + c;
      if (out.has(ni, nj, nl) || headRotSdf(cen(ni), cen(nj), cen(nl)) < 0) continue;
      if (Math.hypot(cen(ni), cen(nl) + 0.8) < Math.hypot(cen(i), cen(l) + 0.8)) continue; // only outward
      lip.push([ni, nj, nl]);
    }
  });
  for (const [i, j, l] of lip) out.set(i, j, l, MEAT.dark);
  return out;
}

interface HeadBuild {
  head: VoxelModel;
  jaw: VoxelModel;
  brow_l: VoxelModel;
  brow_r: VoxelModel;
}
/** the half-dead head: skull, living skin over the left half, the rot, the scalp hair (unless hairless under a headdress) */
function buildHead(hair: boolean): HeadBuild {
  const sk = buildSkull();
  const K = SKIN.base;
  // ---- skin over the head: one voxel over the bone, the left orbit filled (the living eye sits in it)
  const base = sk.head.m.clone();
  const orbit = sc('orbit');
  orbit.region([0.4, 50, 2], [6, 57.6, 6.0], (x, y, z) => inSocket(x, y, z) && z < 6.0, K);
  base.merge(orbit.m);
  const f = sc('skin');
  skinOver(base, f.m, K);
  // scalp, nape and the hard planes of the face
  f.ell([0, 55.4, -0.8], [6.75, 8.1, 7.45], K, { p: 2.15, mode: 'under' });
  f.ell([0, 50.0, -4.4], [4.4, 2.9, 3.05], K, { p: 2.2, mode: 'under' });
  for (const s of [1, -1]) {
    f.ell([s * 4.4, 51.6, 4.35], [1.9, 1.5, 1.85], K, { p: 2.2, mode: 'under' }); // cheekbone
    f.ell([s * 5.45, 51.4, 1.2], [1.25, 1.2, 2.9], K, { mode: 'under' }); // over the zygomatic arch
    f.ell([s * 4.9, 48.9, 2.5], [1.45, 1.95, 2.5], K, { mode: 'under' }); // masseter: a square, hard jaw
    f.ell([s * 4.65, 49.3, -2.4], [1.65, 1.85, 1.75], K, { mode: 'under' }); // under the ear
  }
  f.ell([0, 48.7, 4.35], [3.3, 1.5, 2.25], K, { p: 2.3, mode: 'under' }); // muzzle over the upper teeth
  // the nose: long and strong, broken once (a bump on the bridge, a kink to his left)
  f.cap([0, 55.7, 6.45], [0.12, 51.2, 7.9], 0.88, 1.02, K, { mode: 'under' });
  f.ell([0.15, 50.6, 7.8], [0.98, 0.9, 0.88], K, { mode: 'under' });
  for (const s of [1, -1]) f.ell([s * 0.95 + 0.1, 50.2, 7.05], [0.64, 0.6, 0.72], K, { mode: 'under' });
  f.ell([0.22, 53.5, 7.2], [0.5, 0.5, 0.42], K, { mode: 'under' });
  for (const s of [1, -1]) f.ell([s * 0.55 + 0.15, 49.85, 7.45], [0.34, 0.26, 0.5], SKIN.dark, { mode: 'paint' }); // nostrils
  humanEar(f);
  // the eye opening, and the parting of the lips (the jaw part carries everything below it)
  for (const [j, i0, i1] of ALMOND) for (let i = i0; i <= i1; i++) for (let l = 6; l <= 13; l++) f.m.del(i, j, l);
  f.region([-8, 40, 1.0], [8, 47.34, 10], (x, y) => y < 47.34, 0, { mode: 'carve' });
  const head = composeFace(sk.head.m, f.m, 'head', false);
  // ---- jaw: skin over the mandible, a square chin, the lower lip
  const g = sc('jaw_skin');
  skinOver(sk.jaw.m, g.m, K);
  g.ell([0, 44.75, 5.5], [2.35, 1.45, 1.35], K, { p: 2.6, mode: 'under' });
  for (const s of [1, -1]) {
    g.sweep([[s * 5.0, 46.0, -1.7], [s * 4.7, 45.3, 1.6], [s * 3.6, 44.9, 4.2], [s * 1.7, 44.7, 5.55], [0, 44.65, 5.95]], () => [1.1, 1.2, 1.05], K, 0.3, { mode: 'under' });
    g.ell([s * 5.1, 45.95, -1.5], [1.2, 1.25, 1.35], K, { mode: 'under' }); // the angle of the jaw
  }
  g.ell([0, 46.75, 5.7], [1.85, 0.48, 0.72], K, { mode: 'under' }); // lower lip
  g.region([-8, 47.34, -6], [8, 51, 10], () => true, 0, { mode: 'carve' });
  const jaw = composeFace(sk.jaw.m, g.m, 'jaw', true);
  const hs = sc('head');
  hs.m = head;
  // ---- the rotted side: the ear torn off (a ragged stub round the canal), a flap of cheek hanging
  // off the torn edge, sinew strung across the open cheek, the edge sewn to the skull with black thread
  hs.region([-7.2, 50.8, -3.4], [-5.2, 52.6, -1.2], (x, y, z) => ((x + 6.15) / 0.75) ** 2 + ((y - 51.7) / 0.62) ** 2 + ((z + 2.3) / 0.6) ** 2 <= 1, SOCK.void, { mode: 'paint' });
  strand(hs, [[-6.25, 53.1, -2.55], [-6.55, 52.5, -3.05], [-6.6, 51.7, -3.35]], 0.4, 0.26, ROT.dark, MEAT.shade, 0.35);
  strand(hs, [[-1.9, 51.5, 6.3], [-2.15, 50.75, 6.65], [-2.2, 49.95, 6.55]], 0.46, 0.26, ROT.base, ROT.dark, 0.4);
  for (const [a, b] of [[[-3.0, 50.9, 5.65], [-3.2, 47.65, 5.55]], [[-4.0, 51.0, 4.95], [-4.25, 47.6, 4.75]], [[-4.9, 50.8, 3.85], [-5.05, 47.7, 3.35]]] as [V3, V3][]) {
    const mid: V3 = [(a[0] + b[0]) / 2 - 0.1, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 0.35];
    strand(hs, [a, mid, b], 0.42, 0.38, SINEW.base, SINEW.shade, 0.3);
  }
  // stitches across the edge where it climbs the forehead (thread from the skin into holes in the bone)
  for (const y of [55.35, 56.3, 57.25, 58.15]) {
    let ex = -3;
    for (let x = -3; x < 3; x += 0.05)
      if (headRotSdf(x, y, 6) >= 0) {
        ex = x;
        break;
      }
    const zs = (x: number) => {
      const i = vi(x), j = vi(y);
      for (let l = 20; l > -5; l--) if (head.has(i, j, l)) return cen(l);
      return 5;
    };
    const a: V3 = [ex + 0.85, y + 0.3, zs(ex + 0.85) + 0.3], b: V3 = [ex - 0.75, y - 0.2, zs(ex - 0.75) + 0.3];
    stitch(hs, a, b);
    hs.ell(b, [0.3, 0.3, 0.3], SOCK.deep, { mode: 'paint' });
  }
  skullScorpion(hs);
  if (hair) hairCap(hs);
  shadeRamps(head, [BN, SKIN, ROT, HAIR], true);
  shadeRamps(jaw, [BN, SKIN, ROT], false);
  return { head, jaw, brow_l: humanBrow(), brow_r: sk.brow_r };
}

// ---- hair
/** hairline height by angle round the head (0 = front, pi = back) */
const HAIRLINE: [number, number][] = [[0, 58.35], [0.8, 58.0], [1.05, 56.4], [1.3, 55.2], [1.52, 54.7], [1.85, 54.5], [2.1, 52.7], [2.45, 50.7], [Math.PI, 49.9]];
/** a scraggly cap of black hair over the scalp: pressed flat under the hat (painted on the scalp, so no
 *  hat crown is ever pierced and the head stays whole when the hat comes off), full below the brim,
 *  combed into vertical clumps, ragged at the hairline, thinning to dead grey strands at the rot */
function hairCap(h: Sc) {
  const H = h.m;
  const thOf = (x: number, z: number) => Math.atan2(Math.abs(x), z + 0.8);
  const clumpOf = (x: number, y: number, z: number) => Math.sin(thOf(x, z) * 21 * (x >= 0 ? 1 : -1) + y * 0.35);
  const hlOf = (x: number, z: number) => {
    const th = thOf(x, z);
    return keyAt(HAIRLINE, th) + 0.42 * Math.sin(th * 15 + (x >= 0 ? 1 : -1)) + 0.25 * Math.sin(th * 29 + 0.7);
  };
  const hairCol = (x: number, y: number, z: number) => {
    const cl = clumpOf(x, y, z);
    if (headRotSdf(x, y, z) < 2 && cl > 0.55) return HAIR_GREY;
    if (y < hlOf(x, z) + 0.6) return HAIR_ALT;
    return cl > 0.55 ? HAIR.hi : cl < -0.45 ? HAIR.shade : HAIR.base;
  };
  // flat under the crown: the scalp's own surface turns to hair
  const skinC = new Set([SKIN.base, SKIN.shade, SKIN.hi].map((c) => c & 0xffffff));
  const flat: [number, number, number, number][] = [];
  H.forEach((i, j, l, c) => {
    const x = cen(i), y = cen(j), z = cen(l);
    if (y < 58.6 || !skinC.has(c & 0xffffff) || headRotSdf(x, y, z) < 0.6) return;
    if (H.has(i + 1, j, l) && H.has(i - 1, j, l) && H.has(i, j + 1, l) && H.has(i, j, l + 1) && H.has(i, j, l - 1)) return;
    flat.push([i, j, l, hairCol(x, y, z)]);
  });
  for (const [i, j, l, c] of flat) H.set(i, j, l, c);
  h.region([-8.8, 49, -10.4], [8.8, 58.75, 7.6], (x, y, z) => {
    if (y > 58.75 || H.has(vi(x), vi(y), vi(z)) || y < hlOf(x, z)) return false;
    const d = headRotSdf(x, y, z);
    if (d < 0.35) return false;
    const cl = clumpOf(x, y, z);
    let t = (0.6 + 0.65 * sstep((58.6 - y) / 2.4)) * (1 + 0.3 * cl);
    if (d < 1.4) t = cl > 0.2 ? t * 0.75 : 0;
    const n = Math.pow(Math.abs(x) / (6.75 + t), 2.15) + Math.pow(Math.abs(y - 55.4) / (8.1 + t), 2.15) + Math.pow(Math.abs(z + 0.8) / (7.45 + t), 2.15);
    return n <= 1;
  }, hairCol);
  // the sideburn running down in front of the living ear
  h.region([4.5, 50.6, -1.4], [7.4, 55.8, 2.2], (x, y, z) => {
    if (H.has(vi(x), vi(y), vi(z))) return false;
    const th = thOf(x, z);
    if (th < 1.24 || th > 1.43 || y < 50.9 + 0.3 * Math.sin(z * 4)) return false;
    return Math.pow(x / 7.05, 2) + Math.pow((z + 0.8) / 7.7, 2) <= 1 && Math.pow(x / 6.2, 2) + Math.pow((z + 0.8) / 6.9, 2) > 0.92;
  }, (x, y) => (y < 51.6 ? HAIR_ALT : HAIR.base));
}

/** a point off the scalp at angle th (0 front, +left, +-pi back), height y, `gap` u out from the skin;
 *  below the widest row (y 55.4) the hair falls straight */
function scalpPt(th: number, y: number, gap: number): V3 {
  const yy = Math.max(y, 55.4);
  const f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(yy - 55.4) / 8.1, 2.15)), 1 / 2.15);
  return [(6.75 * f + gap) * Math.sin(th), y, -0.8 + (7.45 * f + gap) * Math.cos(th)];
}
interface HairLock {
  name: string;
  parent: string;
  model: VoxelModel;
  pivot: V3;
}
/**
 * Long, voluminous, curly dark hair spilling from under the hat (late-80s hard rock): tight ringlets that
 * open up as they fall, framing the living side of the face, resting on the shoulders and falling down the
 * upper back; on the rotted side they hang only from behind the bare temple. Four swaying
 * two-segment chains hung from the head: hair_l / hair_r (the sides, to the shoulders), hair_bl / hair_br
 * (the back, past the shoulders). Pivots in design units (head family).
 */
function hairLocks(): { locks: HairLock[]; chains: HairChain[] } {
  const R = rng(7412);
  const locks: HairLock[] = [];
  /** one ringlet: a centreline off the scalp at angle th, wound into a spiral that widens down the lock */
  type Curl = { th: number; y0: number; yEnd: number; puff: number; back: number; phase: number; r0: number };
  const ringlet = (c: Curl): { pts: V3[]; face: number[] } => {
    const pts: V3[] = [], face: number[] = [];
    const n: V3 = [Math.sin(c.th), 0, Math.cos(c.th)], tg: V3 = [Math.cos(c.th), 0, -Math.sin(c.th)];
    for (let y = c.y0; y >= c.yEnd; y -= 0.28) {
      const k = (c.y0 - y) / Math.max(1, c.y0 - c.yEnd);
      const gap = 0.85 + c.puff * sstep((c.y0 - y) / 7) + 0.07 * (55.4 - Math.min(y, 55.4));
      const p = scalpPt(c.th, y, gap);
      p[2] -= c.back * k * k;
      const rc = lerp(0.12, 0.62, sstep(k * 2.2)) * (1 - 0.25 * k);
      const ph = c.phase + (c.y0 - y) * 1.45;
      pts.push([p[0] + rc * (Math.cos(ph) * n[0] + Math.sin(ph) * tg[0]), y, p[2] + rc * (Math.cos(ph) * n[2] + Math.sin(ph) * tg[2])]);
      face.push(Math.cos(ph) * (rc > 0.2 ? 1 : 0.3));
    }
    return { pts, face };
  };
  /** curl shading: the crest of each turn catches the light, the inside of the spiral falls into shadow */
  const HC = { base: 0x30251f, shade: 0x150f0d, hi: 0x5c4434, glint: 0x84644c };
  const build = (name: string, cut: number, curls: Curl[]) => {
    const m = sc(name);
    curls.forEach((c, k) => {
      const { pts, face } = ringlet(c);
      for (let i = 1; i < pts.length; i++) {
        const t0 = (i - 1) / (pts.length - 1), t1 = i / (pts.length - 1), f = face[i];
        const col = f > 0.82 && (i + k) % 3 === 0 ? HC.glint : f > 0.42 ? HC.hi : f < -0.4 ? HC.shade : HC.base;
        m.cap(pts[i - 1], pts[i], lerp(c.r0, c.r0 * 0.72, t0), lerp(c.r0, c.r0 * 0.72, t1), col);
      }
      const tip = pts[pts.length - 1];
      if (R() < 0.4) m.ell(tip, [0.34, 0.34, 0.34], HAIR_TIP);
    });
    const [up, lo] = splitY(m.m, S, cut, name, name + '2');
    const avg = (pick: (c: Curl) => V3): V3 => {
      const a: V3 = [0, 0, 0];
      for (const c of curls) {
        const p = pick(c);
        for (let i = 0; i < 3; i++) a[i] += p[i] / curls.length;
      }
      return a;
    };
    const root = avg((c) => scalpPt(c.th, c.y0, 0.8));
    const mid = avg((c) => scalpPt(c.th, cut, 1.6));
    mid[1] = cut;
    locks.push({ name, parent: 'head', model: up, pivot: root });
    locks.push({ name: name + '2', parent: name, model: lo, pivot: mid });
  };
  // ---- the sides: on the living left, curls from the temple over and behind the ear (two framing the cheek),
  // resting on the shoulder and falling behind it; on the rotted right only from behind the bare temple, so
  // the skull still shows
  for (const s of [1, -1]) {
    const C: Curl[] = [];
    // a punk mane on both sides of the carapace, from behind the lateral eyes back
    const n = 11;
    for (let k = 0; k < n; k++) {
      const th = s * (1.22 + k * 0.08 + (R() - 0.5) * 0.04);
      const behind = Math.abs(th) > 1.6;
      C.push({ th, y0: 57.8 - 0.08 * k + (R() - 0.5) * 0.4, yEnd: (behind ? 31.8 : 36.4) + R() * 1.8, puff: 2.5 + R() * 1.0, back: behind ? 2.4 : 1.0, phase: R() * 6.3, r0: 0.74 + R() * 0.1 });
    }
    build(s > 0 ? 'hair_l' : 'hair_r', 49.4, C);
  }
  // ---- the back: a curtain of ringlets down past the shoulders, longest at the middle
  for (const s of [1, -1]) {
    const C: Curl[] = [];
    for (let k = 0; k < 9; k++) {
      const th = s * (2.0 + k * 0.142 + (R() - 0.5) * 0.04);
      const mid = 1 - Math.abs(Math.abs(th) - Math.PI) / 1.2;
      C.push({ th, y0: 57.3 + (R() - 0.5) * 0.5, yEnd: 30.8 - 2.6 * clamp(mid, 0, 1) + R() * 1.4, puff: 2.3 + R() * 0.9, back: 0.6, phase: R() * 6.3, r0: 0.76 + R() * 0.1 });
    }
    build(s > 0 ? 'hair_bl' : 'hair_br', 46.0, C);
  }
  return {
    locks,
    chains: [
      { parts: ['hair_l', 'hair_l2'], lim: [-0.3, 0.95, -0.1, 0.7], phase: 0 },
      { parts: ['hair_r', 'hair_r2'], lim: [-0.3, 0.95, -0.7, 0.1], phase: 1.7 },
      { parts: ['hair_bl', 'hair_bl2'], lim: [-0.28, 1.05, -0.2, 0.45], phase: 3.1, stiff: 95 },
      { parts: ['hair_br', 'hair_br2'], lim: [-0.28, 1.05, -0.45, 0.2], phase: 4.4, stiff: 95 },
    ],
  };
}

// ================================================================== BONES
/** costal and tracheal cartilage: a cool, waxy ivory between the ribs and the sternum */
const CART = 0xd9d3c0, CART_SH = 0xb7ae98;
const zSpine = (y: number) => {
  const k: [number, number][] = [[26.5, -3.9], [31, -3.75], [35, -4.4], [40, -4.75], [43.5, -4.1], [46.5, -2.7]];
  if (y <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (y <= k[i][0]) return lerp(k[i - 1][1], k[i][1], sstep((y - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
};

function torsoBones(m: Sc, scapulae: boolean) {
  const B = BN.base;
  // vertebrae: 2-voxel bodies with a darker disc between (aligned to the grid)
  for (let n = 0; n < 9; n++) {
    const y = (41 + n * 3) / S; // 27.33 .. 43.33
    const lum = y < 33, zs = zSpine(y);
    m.ell([0, y, zs], lum ? [1.3, 0.62, 1.12] : [1.06, 0.62, 0.95], B, { p: 2.5 });
    m.ell([0, y - 1, zs], [0.8, 0.36, 0.72], BN.shade); // disc
    m.cap([0, y, zs - 0.7], [0, y - (lum ? 0.35 : 0.75), zs - 2.05], lum ? 0.5 : 0.42, 0.3, B); // spinous process
    for (const s of [1, -1]) m.cap([0, y, zs - 0.2], [s * (lum ? 2.1 : 1.7), y + 0.1, zs - 0.55], 0.36, 0.28, B); // transverse
  }
  for (const y of [44.67, 46.0, 47.3]) {
    m.ell([0, y, zSpine(y)], [0.95, 0.36, 0.85], B, { p: 2.4 }); // cervical vertebra body
    m.cap([0, y, zSpine(y) - 0.6], [0, y - 0.3, zSpine(y) - 1.6], 0.36, 0.26, B); // spinous process
    for (const s of [1, -1]) m.cap([0, y, zSpine(y) - 0.1], [s * 1.25, y + 0.05, zSpine(y) - 0.2], 0.3, 0.24, B); // transverse
  }
  for (const y of [45.33, 46.65]) m.ell([0, y, zSpine(y)], [0.62, 0.28, 0.6], BN.shade); // discs
  // the trachea: a ringed tube down the front of the neck into the chest
  m.path([[0, 47.6, -0.05], [0, 45.4, 0.75], [0, 43.0, 1.35]], () => 0.62, (x, y) => ((Math.floor(y * 2.6) & 1) ? CART : CART_SH));
  m.ell([0, 45.33, zSpine(45.33)], [0.62, 0.3, 0.6], BN.shade);
  // ribs: six pairs of flat, curved bands sweeping round from the spine and dropping to the front
  // ten pairs, thin enough that the dark of the cavity shows between them: [y at the spine, rx, rz, drop, end angle]
  const RIBS: [number, number, number, number, number][] = [];
  for (let k = 0; k < 10; k++) {
    const t = k / 9;
    RIBS.push([43.1 - k * 1.02, lerp(4.8, 6.25, Math.min(1, t * 2.2)) - (t > 0.7 ? (t - 0.7) * 1.6 : 0), lerp(3.8, 4.9, Math.min(1, t * 2.2)) - (t > 0.7 ? (t - 0.7) * 1.2 : 0), lerp(1.3, 2.9, Math.min(1, t * 1.6)), lerp(3.0, 2.15, Math.max(0, (t - 0.45) / 0.55))]);
  }
  const zc = -0.95;
  for (const [yb, rx, rz, drop, aEnd] of RIBS)
    for (const s of [1, -1]) {
      const pts: V3[] = [];
      for (let a = 0.3; a <= aEnd + 1e-6; a += 0.08) pts.push([s * rx * Math.sin(a), yb + 0.35 * Math.sin(clamp(a * 1.6, 0, Math.PI)) - drop * Math.pow(a / Math.PI, 1.5), zc - rz * Math.cos(a)]);
      m.sweep(pts, (t) => [0.36, 0.38 - 0.06 * t, 0.36], B, 0.2);
      // costal cartilage: the upper seven run to the sternum, the lower ones join the arch below
      const end = pts[pts.length - 1];
      const k = RIBS.findIndex((r) => r[0] === yb);
      const to: V3 = k < 7 ? [s * 0.95, Math.min(41.9, end[1] + 0.3) - (k > 3 ? 0.4 * (k - 3) : 0), 4.05] : [s * (Math.abs(end[0]) - 1.1), end[1] + 0.9, end[2] + 0.25];
      m.path([end, [s * (Math.abs(end[0]) + Math.abs(to[0])) * 0.5, (end[1] + to[1]) / 2 - 0.25, (end[2] + to[2]) / 2 + 0.3], to], () => 0.3, CART);
    }
  // sternum: manubrium, body, xiphoid
  m.ell([0, 42.1, 4.05], [1.45, 0.95, 0.55], B);
  m.sweep([[0, 41.4, 4.15], [0, 38.5, 4.12], [0, 35.6, 3.85]], (t) => [0.82 - 0.12 * t, 0.6, 0.45], B, 0.25);
  m.cap([0, 35.4, 3.8], [0, 34.0, 3.35], 0.42, 0.15, B);
  // clavicles
  for (const s of [1, -1]) m.path([[s * 1.3, 43.2, 3.75], [s * 3.6, 43.75, 3.3], [s * 5.9, 43.8, 1.6], [s * 7.2, 43.5, 0.1]], () => 0.56, B);
  if (scapulae)
    for (const s of [1, -1]) {
      const A: [number, number] = [2.6, 42.6], Bp: [number, number] = [6.6, 42.2], C: [number, number] = [3.4, 36.6];
      const sign = (p: [number, number], a: [number, number], b: [number, number]) => (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
      m.region([s > 0 ? 2 : -7.2, 36, -7], [s > 0 ? 7.2 : -2, 43, -5], (x, y, z) => {
        const p: [number, number] = [x * s, y];
        const d1 = sign(p, A, Bp), d2 = sign(p, Bp, C), d3 = sign(p, C, A);
        const inT = !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
        const zz = -5.95 - 0.18 * (p[0] - 2.6);
        return inT && Math.abs(z - zz) < 0.36;
      }, B);
      m.cap([s * 2.6, 41.3, -6.4], [s * 7.0, 42.5, -4.4], 0.42, 0.5, B); // scapular spine -> acromion
    }
}

function pelvisBones(dst: Sc, clipY: number) {
  const B = BN.base;
  const m = sc('pelvis_bones');
  for (const s of [1, -1]) {
    // iliac wing: a thin flared bowl
    m.region([s > 0 ? 1.4 : -7, 24.4, -4.8], [s > 0 ? 7 : -1.4, 29.6, 2], (x, y, z) => {
      if (s * x < 1.6) return false;
      const d = ((s * x - 2.0) / 4.25) ** 2 + ((y - 25.0) / 4.45) ** 2 + ((z + 1.3) / 3.0) ** 2;
      return d <= 1 && d >= 0.66 && y > 24.6 && z > -4.6 && z < 1.8;
    }, B);
    m.path([[s * 1.9, 28.8, -4.0], [s * 4.4, 29.4, -2.6], [s * 5.75, 28.8, -0.4], [s * 5.25, 27.4, 1.35]], (t) => 0.5 + 0.08 * Math.sin(t * Math.PI), B); // crest
    m.ell([s * 4.3, 24.2, -0.4], [1.3, 1.3, 1.3], BN.shade); // acetabulum
    m.path([[s * 3.9, 23.5, 0.6], [s * 1.8, 23.0, 1.6], [s * 0.35, 22.8, 1.7]], () => 0.55, B); // pubis
    m.path([[s * 3.8, 23.2, -0.9], [s * 3.1, 21.7, -1.6], [s * 1.6, 21.6, 0.2], [s * 0.6, 22.3, 1.4]], () => 0.5, B); // ischium loop
  }
  m.ell([0, 25.8, -4.3], [1.9, 2.6, 1.0], B, { p: 2.4 }); // sacrum
  for (const y of [24.6, 25.9, 27.1]) for (const s of [1, -1]) m.ell([s * 0.75, y, -5.2], [0.3, 0.3, 0.3], SOCK.mid); // sacral foramina
  if (clipY > -99) m.region([-8, 15, -8], [8, clipY, 4], () => true, 0, { mode: 'carve' });
  dst.merge(m.m);
}

function humerus(m: Sc, s: number) {
  const B = BN.base;
  m.ell([s * 7.7, 42.4, -0.1], [1.45, 1.45, 1.45], B);
  m.ell([s * 8.9, 42.2, 0.2], [0.7, 0.9, 0.8], B);
  m.cap([s * 8.2, 41.6, -0.1], [s * 8.0, 34.4, 0], 0.72, 0.62, B);
  m.ell([s * 8.0, 33.6, 0], [1.45, 0.75, 0.85], B, { p: 2.4 });
}
function forearm(m: Sc, s: number) {
  const B = BN.base;
  m.ell([s * 8.2, 32.65, -0.7], [0.78, 0.9, 0.8], B); // olecranon
  m.cap([s * 8.2, 33.0, -1.0], [s * 8.2, 32.4, -1.5], 0.5, 0.4, B);
  m.ell([s * 8.75, 32.35, 0.4], [0.62, 0.55, 0.62], B); // radial head
  m.cap([s * 8.2, 32.2, -0.6], [s * 8.05, 26.7, -0.6], 0.5, 0.4, BN.shade); // ulna
  m.cap([s * 8.8, 32.0, 0.4], [s * 8.9, 26.7, 0.4], 0.42, 0.56, B); // radius
}
const FX = [6.9, 8.1, 9.3, 10.5];
/** finger bones: closed fist (holds the gun) or relaxed open hand */
function hand(m: Sc, s: number, closed: boolean) {
  const B = BN.base;
  for (const [cx, cz] of [[7.9, -0.3], [8.9, -0.45], [9.9, -0.2], [8.4, 0.6], [9.4, 0.55]] as [number, number][]) m.ell([s * cx, 25.3, cz], [0.62, 0.56, 0.56], B); // carpals
  const knob = (p: V3, r: number) => m.ell(p, [r, r, r], B);
  if (closed) {
    FX.forEach((fx, i) => {
      const x = s * fx;
      m.cap([s * (8.2 + (i - 1.5) * 0.45), 25.0, 0.0], [x, 23.15, 1.5], 0.42, 0.42, B); // metacarpal
      knob([x, 23.0, 1.85], 0.56); // knuckle
      m.cap([x, 22.8, 2.15], [x, 21.0, 2.35], 0.45, 0.42, B); // proximal
      knob([x, 20.85, 2.25], 0.46);
      m.cap([x, 20.7, 2.1], [x, 20.0, 0.85], 0.4, 0.37, B); // middle (curling back)
      m.cap([x, 20.05, 0.7], [x, 20.55, -0.25], 0.34, 0.28, B); // distal tip
    });
    m.cap([s * 7.4, 24.6, 0.4], [s * 6.2, 23.0, 1.5], 0.46, 0.42, B); // thumb
    knob([s * 6.2, 22.9, 1.65], 0.5);
    m.cap([s * 6.25, 22.8, 1.8], [s * 7.0, 22.0, 2.95], 0.42, 0.38, B);
    m.cap([s * 7.0, 22.0, 3.0], [s * 8.0, 21.75, 3.1], 0.36, 0.3, B);
  } else {
    const LEN = [0.92, 1.0, 0.95, 0.78];
    FX.forEach((fx, i) => {
      const x = s * fx, L = LEN[i], spread = s * (i - 1.5) * 0.22;
      m.cap([s * (8.2 + (i - 1.5) * 0.5), 24.9, 0.0], [x, 22.6, 0.25], 0.42, 0.4, B);
      knob([x, 22.45, 0.3], 0.53);
      const p1: V3 = [x + spread * 0.5, 22.3 - 1.9 * L, 0.85];
      m.cap([x, 22.3, 0.35], p1, 0.41, 0.38, B);
      knob(p1, 0.43);
      const p2: V3 = [x + spread, p1[1] - 1.3 * L, 1.1];
      m.cap(p1, p2, 0.36, 0.33, B);
      m.cap(p2, [x + spread * 1.2, p2[1] - 1.0 * L, 0.95], 0.31, 0.22, B);
    });
    m.path([[s * 7.5, 24.6, 0.5], [s * 6.4, 22.9, 1.0], [s * 6.0, 21.4, 1.5], [s * 6.1, 20.3, 1.75]], (t) => 0.46 - 0.16 * t, B);
  }
}
function femur(m: Sc, s: number, from = 99) {
  const B = BN.base;
  if (from > 22) {
    m.ell([s * 3.3, 24.3, -0.2], [1.25, 1.25, 1.25], B);
    m.cap([s * 3.4, 24.0, -0.2], [s * 4.6, 23.0, -0.1], 0.75, 0.75, B);
    m.ell([s * 5.2, 23.6, -0.4], [0.9, 1.1, 0.9], B);
  }
  m.cap([s * 4.4, Math.min(22.6, from), -0.1], [s * 3.7, 17.4, 0.2], 0.8, 0.72, B);
  m.ell([s * 3.6, 16.4, 0.1], [1.55, 0.95, 1.3], B, { p: 2.4 });
}
function tibia(m: Sc, s: number, to = 4.6) {
  const B = BN.base;
  m.ell([s * 3.5, 14.9, 0.1], [1.5, 0.75, 1.3], B, { p: 2.4 }); // plateau
  m.ell([s * 3.5, 15.4, 1.55], [0.82, 1.0, 0.5], BN.hi); // kneecap
  m.cap([s * 3.5, 14.5, 0.3], [s * 3.3, to, 0.0], 0.78, 0.62, B);
  m.cap([s * 4.6, 14.2, -0.4], [s * 4.35, to - 0.2, -0.4], 0.4, 0.38, BN.shade); // fibula
}

// ================================================================== THE HALF-DEAD BODY
/** the living torso under every garment (inside all garment envelopes) */
const FLESH_ENV: Env = [
  [29.2, 5.45, 3.95, -1.0],
  [31.6, 5.75, 4.25, -0.95],
  [34.0, 6.1, 4.6, -0.95],
  [37.6, 6.35, 4.9, -0.95],
  [41.0, 6.3, 4.75, -1.0],
  [43.0, 5.75, 4.3, -1.2],
  [44.4, 4.4, 3.45, -1.45],
];
/** where the torso joint splits the body: the torso owns rows above, the pelvis rows below */
const WAIST_CUT = 29.34;
const ell3 = (x: number, y: number, z: number, c: V3, r: V3) => (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * Math.min(r[0], r[1], r[2]);
const neckZ = (y: number) => lerp(-1.15, -2.2, clamp((y - 42.6) / 5.0, 0, 1));
/** signed distance to the rot on the torso: the whole ribcage open to the bone, front and sides, down to the
 *  costal arch (the belly below and the back keep their skin), and the right front of the neck */
function torsoRotSdf(x: number, y: number, z: number) {
  const jag = 0.16 * Math.sin(y * 2.3 + z * 1.1) + 0.1 * Math.sin(x * 2.9 - y * 1.4 + 0.7);
  const [, hz, zc] = envAt(FLESH_ENV, clamp(y, 29.2, 44.4));
  const arch = 35.6 - 0.16 * Math.pow(Math.abs(x), 1.6); // the costal arch: high under the sternum, low at the flanks
  const cage = Math.max(arch - y, y - 43.1, zc - hz * 0.62 - z);
  const neck = y > 42.6 ? Math.max(x + 0.25, neckZ(y) - 1.7 - z) : 9;
  return Math.min(cage, neck) + jag;
}
/** the stitched cut down the right of his belly (torso and pelvis) */
const INCISION: V3[] = [[-2.35, 33.7, 0], [-2.05, 31.4, 0], [-1.75, 29.2, 0], [-1.55, 27.2, 0]];
function torsoSkinCol(x: number, y: number, z: number, i: number, j: number, l: number): number {
  const [, hz, zc] = envAt(FLESH_ENV, clamp(y, 29.2, 44.4));
  const front = z > zc + hz * 0.5;
  if (front) {
    if (x > 0.6 && x < 5.4 && Math.abs(y - (37.0 + 0.06 * (x - 0.6) ** 2)) < 0.26) return SKIN.shade; // under the pectoral
    if (Math.abs(x) < 0.3 && y < 41.8) return SKIN.shade; // the sternum / belly line
    if (x > 0.45 && x < 2.7 && (Math.abs(y - 34.1) < 0.24 || Math.abs(y - 31.9) < 0.24)) return SKIN.shade; // abs
    if (Math.abs(x) < 0.55 && Math.abs(y - 43.3) < 0.3) return SKIN.shade; // the notch at the throat
  }
  if (x > 4.4 && z > zc - 1 && y < 38 && (Math.abs(y - 33.9) < 0.21 || Math.abs(y - 35.3) < 0.21 || Math.abs(y - 36.7) < 0.21)) return SKIN.shade; // ribs under a gaunt flank
  if (z < zc - hz * 0.6 && Math.abs(x) < 0.3 && y < 44) return SKIN.shade; // the spine's groove
  return SKIN.base;
}

/**
 * The torso's body: living skin on the left (collarbones, pectoral, a gaunt flank), the neck, and on
 * the right the skin torn open to the ribs (a dark cavity behind them), the flank and the shoulder
 * blade, with sinew strung across. Drawn first, garments go over it.
 */
function torsoBody(m: Sc) {
  const e = FLESH_ENV;
  const f = sc('torso_flesh');
  f.region([-7, WAIST_CUT, -7], [7, 44.6, 6], (x, y, z) => y >= WAIST_CUT && rhoOf(e, x, y, z) <= 1, SKIN.base);
  // the neck: a thick column, Adam's apple, cords of the neck
  f.sweep([[0, 42.6, -1.15], [0, 45.0, -1.6], [0, 47.6, -2.2]], (t) => [lerp(2.75, 2.35, t), 0.6, lerp(2.45, 2.25, t)], SKIN.base, 0.2);
  f.ell([0.2, 45.0, 0.72], [0.55, 0.65, 0.45], SKIN.base);
  for (const s of [1, -1]) f.path([[s * 1.3, 43.0, 2.95], [s * 3.6, 43.45, 2.75], [s * 5.9, 43.55, 1.2], [s * 7.0, 43.25, 0.05]], () => 0.5, SKIN.base); // collarbones
  const depth = (x: number, y: number, z: number) => Math.min(rhoOf(e, x, Math.min(y, 44.4), z), y > 42.6 ? Math.hypot(x / 2.6, (z - neckZ(y)) / 2.4) : 9);
  f.m.forEach((i, j, l) => {
    const [x, y, z] = f.at(i, j, l);
    const d = torsoRotSdf(x, y, z);
    if (d < 0) {
      // the torn-open cavity: only a dark inner wall is left behind the bones
      const r = depth(x, y, z);
      if (r > 0.72) return;
      m.m.set(i, j, l, r > 0.6 ? CHI.dark : 0x3a2618);
      return;
    }
    const cord = y > 43.2 && Math.abs(Math.abs(x) - 1.5 + (y - 43.2) * 0.12) < 0.25 && z > neckZ(y); // neck cords
    const healthy = cord ? SKIN.shade : torsoSkinCol(x, y, z, i, j, l);
    m.m.set(i, j, l, d < 0.35 ? SKIN.shade : healthy);
  });
  // bones show only where the flesh is gone
  const bn = sc('torso_bones');
  torsoBones(bn, true);
  bn.m.forEach((i, j, l, c, fl) => {
    const d = torsoRotSdf(...bn.at(i, j, l));
    if (d < 0.2) m.m.set(i, j, l, c, fl);
  });
  // the neck on the dead side: the sternocleidomastoid and a scalene stripped to sinew, strung from behind the
  // ear to the collarbone
  strand(m, [[-2.2, 47.6, -1.9], [-1.95, 45.4, -0.2], [-1.15, 43.4, 1.7]], 0.46, 0.4, CART, CART_SH, 0.3);
  strand(m, [[-2.55, 47.2, -2.9], [-2.75, 45.2, -2.2], [-3.4, 43.6, -1.3]], 0.38, 0.34, CART_SH, CART, 0.3);
  // the living side: a defined sternocleidomastoid from behind the ear down to the notch of the throat
  m.cap([2.2, 47.4, -1.9], [0.95, 43.5, 1.55], 0.62, 0.5, (x, y) => (y < 43.9 ? SKIN.shade : SKIN.base), { mode: 'under' });
  // crude stitches across the incision down the right of the belly
  for (let y = 33.0; y >= WAIST_CUT + 0.3; y -= 1.05) {
    const x = lerp(-2.35, -1.75, (33.7 - y) / 4.5);
    const z = frontZ(e, x, y, 0.2);
    stitch(m, [x - 0.75, y + 0.15, z], [x + 0.75, y - 0.15, z]);
  }
}

/** the belly between the belt and the torso joint (pelvis part); the right hip rotted to the iliac crest */
function bellyBody(m: Sc) {
  const f = sc('belly');
  const hxy = (y: number) => lerp(5.75, 5.45, clamp((y - 25.4) / 3.9, 0, 1));
  f.region([-7, 25.2, -6], [7, WAIST_CUT, 4.5], (x, y, z) => y < WAIST_CUT && Math.pow(Math.abs(x) / hxy(y), 2.5) + Math.pow(Math.abs(z + 1.0) / 3.95, 2.5) <= 1, SKIN.base);
  const sdf = (_x: number, _y: number, _z: number) => 9; // the belly is whole
  f.m.forEach((i, j, l) => {
    const [x, y, z] = f.at(i, j, l);
    const d = sdf(x, y, z);
    if (d < 0) {
      if (Math.pow(Math.abs(x) / hxy(y), 2.5) + Math.pow(Math.abs(z + 1.0) / 3.95, 2.5) < 0.55) m.m.set(i, j, l, CAVITY);
      return;
    }
    let c: number = SKIN.base;
    if (Math.abs(x - 0.35) < 0.3 && Math.abs(y - 28.35) < 0.3 && z > 2.2) c = SKIN.dark; // navel
    else if (x > 1.4 && x < 4.8 && z > 1.4 && Math.abs(y - (26.5 + (x - 1.4) * 0.62)) < 0.24) c = SKIN.shade; // the cut of the hip
    m.m.set(i, j, l, rotEdgeCol(d, x, y, z, c));
  });
  const bones = sc('belly_bones');
  pelvisBones(bones, -100);
  bones.m.forEach((i, j, l, c, fl) => {
    const p = bones.at(i, j, l), d = sdf(...p);
    if (d < 0.2 && p[1] > 25.3) m.m.set(i, j, l, boneEdgeCol(c, d), fl);
  });
  for (let y = 28.7; y >= 27.0; y -= 1.05) {
    const x = lerp(-1.75, -1.55, (29.2 - y) / 2);
    stitch(m, [x - 0.7, y + 0.15, 2.95], [x + 0.7, y - 0.15, 2.95]);
  }
}

// ---- arms
/** a fleshed upper arm (deltoid, biceps, triceps) */
function upperArmFlesh(m: Sc, s: number, K: number) {
  m.ell([s * 7.95, 41.75, -0.1], [1.95, 1.75, 1.85], K);
  m.cap([s * 8.1, 41.2, -0.05], [s * 8.0, 34.0, 0.05], 1.42, 1.15, K);
  m.ell([s * 8.2, 37.4, 0.55], [1.15, 2.1, 1.1], K);
  m.ell([s * 7.9, 37.8, -0.65], [1.1, 2.3, 1.0], K);
  m.ell([s * 8.0, 33.85, -0.05], [1.2, 0.8, 1.05], K);
}
/** his dead right upper arm: necrotic skin torn open on the outside down to the humerus */
function deadUpperArm(m: Sc, s: number) {
  const f = sc('dead_arm');
  upperArmFlesh(f, s, ROT.base);
  const hole = (x: number, y: number, z: number) => ((y - 37.0) / 2.1) ** 2 + ((z - 0.35) / 1.25) ** 2 + 0.16 * Math.sin(y * 4 + z * 3) < 1 && s * x > 8.3;
  f.m.forEach((i, j, l) => {
    const [x, y, z] = f.at(i, j, l);
    if (hole(x, y, z)) {
      if (Math.hypot(x - s * 8.05, z) < 0.95) m.m.set(i, j, l, CAVITY);
      return;
    }
    const near = ((y - 37.0) / 2.1) ** 2 + ((z - 0.35) / 1.25) ** 2;
    const b = blotch(x, y, z);
    m.m.set(i, j, l, s * x > 7.6 && near < 1.35 ? MEAT.base : s * x > 7.6 && near < 1.8 ? ROT.dark : b > 0.55 ? BRUISE : b < -0.6 ? ROT.hi : ROT.base);
  });
  humerus(m, s);
  strand(m, [[s * 8.75, 39.1, 0.7], [s * 9.2, 37.1, 0.9], [s * 8.85, 35.1, 0.55]], 0.42, 0.38, SINEW.base, SINEW.shade, 0.3);
  strand(m, [[s * 8.8, 38.9, -0.2], [s * 9.3, 36.8, -0.35], [s * 8.9, 35.3, -0.15]], 0.4, 0.38, SINEW.shade, SINEW.base, 0.3);
}
/** his dead right forearm: bare radius and ulna, a ragged sleeve of rotted skin round the elbow torn
 *  into strips, sinew still running down the bones to the skeletal hand */
function deadForearm(m: Sc, s: number) {
  forearm(m, s);
  const cx = s * 8.45, cz = -0.15;
  const cut = (th: number) => 30.4 - 0.75 * Math.sin(th * 3 + 0.5) - 0.45 * Math.sin(th * 7 + 1.2);
  m.region([cx - 2, 29, -2.3], [cx + 2, 33.4, 2.0], (x, y, z) => {
    const r = Math.hypot((x - cx) / 1.3, (z - cz) / 1.2);
    return r <= 1 && r >= 0.55 && y >= cut(Math.atan2(z - cz, x - cx)) && y <= 33.25;
  }, (x, y, z) => {
    const k = y - cut(Math.atan2(z - cz, x - cx));
    return k < 0.45 ? MEAT.shade : k < 0.9 ? ROT.dark : blotch(x, y, z) > 0.6 ? BRUISE : ROT.base;
  });
  for (const [th, len] of [[0.6, 2.0], [2.2, 1.4], [-2.4, 2.3], [-1.0, 1.1], [1.4, 1.6]] as [number, number][]) {
    const p: V3 = [cx + 1.2 * Math.cos(th), cut(th) + 0.25, cz + 1.15 * Math.sin(th)];
    strand(m, [p, [p[0] + Math.cos(th) * 0.2, p[1] - len * 0.5, p[2] + Math.sin(th) * 0.25], [p[0] + Math.cos(th) * 0.3, p[1] - len, p[2] + Math.sin(th) * 0.3]], 0.44, 0.34, ROT.base, ROT.dark, 0.4);
  }
  for (const [x0, z0, x1, z1] of [[8.35, 0.55, 8.95, 0.75], [7.85, -0.55, 8.2, -0.7], [9.15, -0.35, 9.4, -0.1]] as [number, number, number, number][])
    strand(m, [[s * x0, 31.2, z0], [s * (x0 + x1) / 2, 28.8, (z0 + z1) / 2 + 0.2], [s * x1, 26.1, z1]], 0.4, 0.36, SINEW.base, SINEW.dark, 0.25);
}

// ---- legs
/** a plain trouser leg (thigh part) */
function trouserThigh(m: Sc, s: number, C: Ramp) {
  const ax0: V3 = [s * 3.95, 25.2, -0.75], ax1: V3 = [s * 3.55, 15.6, 0.25];
  m.path([ax0, [s * 3.8, 20.5, -0.2], ax1], (t) => lerp(2.42, 2.08, t), C.base);
  m.region([s > 0 ? 4 : -7, 15.4, -1.2], [s > 0 ? 7 : -4, 25.4, 0.8], (x, y, z) => Math.abs(z + 0.15) < 0.3 && s * x > 5.2, C.shade, { mode: 'paint' }); // outseam
  m.region([s * 3.6 - 2.6, 16.0, 0], [s * 3.6 + 2.6, 18.2, 3], (x, y, z) => z > 1.2 && Math.abs(y - 17.1 - 0.3 * Math.sin(x * 2)) < 0.22, C.shade, { mode: 'paint' }); // knee crease
}
/** a plain trouser leg tucked into a boot (shin part) */
function trouserShin(m: Sc, s: number, C: Ramp, boot: Ramp) {
  m.path([[s * 3.5, 15.35, 0.3], [s * 3.3, 10.0, 0.05]], (t) => lerp(2.03, 1.85, t), C.base);
  m.region([s * 3.3 - 2.5, 9.7, -2.5], [s * 3.3 + 2.5, 11.4, 2.5], (x, y, z) => Math.hypot(x - s * 3.3, z) < 2.2, (x, y) => (Math.abs(y - 10.5) < 0.22 ? C.shade : C.base)); // bunched over the boot
  cowboyBoot(m, s, boot, { spur: true });
}
const TROUSERS: Partial<Record<OutfitId, Ramp>> = {
  bare: ramp(0x5b4636, 0x45342a, 0x725a48, 0x2a1f19),
  duster: ramp(0x4c4640, 0x39342f, 0x625b54, 0x221f1c),
  sheriff: ramp(0x45464f, 0x34353c, 0x5b5c66, 0x1f2024),
  vest: ramp(0x7a6248, 0x5f4b37, 0x947a5e, 0x3b2e21),
  poncho: ramp(0x55688a, 0x425270, 0x6e82a3, 0x2a3447),
};
/** a trouser seat round the hips (pelvis part) for the outfits that are not jeans */
function trouserSeat(m: Sc, C: Ramp) {
  const e = JEANS_ENV;
  m.region([-8, 19.8, -7], [8, 26.9, 5], (x, y, z) => {
    const r = rhoOf(e, x, y, z);
    if (r > 1 || r < 1 - 1.4 / havg(e, y)) return false;
    return !(y < 22.4 && Math.abs(x) < 0.9 + (22.4 - y) * 1.1);
  }, (x, y, z) => (z > 1 && Math.abs(x) < 0.28 && y > 21.9 ? C.dark : C.base));
}
/** a plain leather belt riding the trouser seat: brass rounds in their loops, a buckle, the holster */
function trouserBelt(m: Sc, L: Ramp, buckle: Ramp) {
  const e = JEANS_ENV;
  m.region([-8.5, 25.3, -7], [8.5, 27.25, 5.5], (x, y, z) => {
    const r = rhoOf(e, x, y, z);
    return r >= 1.0 && r <= 1 + 0.9 / havg(e, y) && y >= 25.35 && y <= 27.15;
  }, (x, y) => (y < 25.7 ? L.shade : L.base));
  for (const th of [1.25, 1.55, 1.85, 2.15, -0.4, 0, 0.4]) {
    const { p } = envPoint(e, th, 26.25, 1.0);
    m.cap(vadd(p, [0, -0.6, 0]), vadd(p, [0, 0.6, 0]), 0.36, 0.36, (x, y) => (y > p[1] + 0.3 ? TOON.brass.hi : TOON.brass.base), { flags: M });
  }
  const bz = frontZ(e, 0, 26.25, 1.25);
  m.rbox([0, 26.25, bz], [1.7, 1.3, 0.4], 0.35, (x, y) => (Math.abs(x) < 0.9 && Math.abs(y - 26.25) < 0.55 ? buckle.shade : y > 26.65 ? buckle.hi : buckle.base), { flags: M });
  m.ell([0, 26.25, bz + 0.35], [0.45, 0.4, 0.3], TOON.serket.base, { flags: VF.EMISSIVE });
  holster(m, L);
}
/** the pharaoh's legs: wound in linen like the dead, gold sandals, a living left foot and the bones of the right */
function wrappedLeg(th: Sc, sh: Sc, s: number) {
  const L = ramp(0xe6dcc0, 0xc9bb98, 0xf6eed8, 0x9a8c6c);
  const wrap = (cx: number, cz: number) => (x: number, y: number, z: number) => {
    const a = Math.atan2(z - cz, x - cx);
    const f = (((y - (a / (Math.PI * 2)) * 0.85) / 0.85) % 1 + 1) % 1;
    return f < 0.18 ? L.shade : L.base;
  };
  th.path([[s * 3.95, 25.0, -0.6], [s * 3.6, 15.6, 0.2]], (t) => lerp(1.95, 1.7, t), wrap(s * 3.8, -0.2));
  sh.path([[s * 3.5, 15.35, 0.3], [s * 3.35, 3.6, -0.1]], (t) => lerp(1.72, 1.2, t), wrap(s * 3.4, 0.1));
  sh.ell([s * 3.4, 1.55, -1.4], [1.25, 1.5, 1.4], wrap(s * 3.4, -1.4)); // heel
  sh.ell([s * 3.4, 1.35, 1.6], [1.45, 1.05, 3.1], wrap(s * 3.4, 1.6)); // foot
  if (s > 0) {
    [2.4, 3.05, 3.65, 4.2, 4.7].forEach((tx, i) => sh.ell([s * tx, 0.85, 4.75 - i * 0.15], [0.36, 0.42, 0.55], SKIN.base)); // living toes
  } else {
    [2.3, 3.0, 3.7, 4.4, 5.0].forEach((tx, i) => {
      const x = s * tx;
      sh.cap([x, 0.85, 3.9], [x, 0.6, i === 0 ? 5.7 : 5.3 - i * 0.2], i === 0 ? 0.4 : 0.32, 0.26, BN.base);
      sh.ell([x, 0.8, 4.0], [0.38, 0.38, 0.38], BN.base);
    });
  }
  const G = TOON.gold;
  sh.region([s * 3.4 - 2.2, 0, -3.2], [s * 3.4 + 2.2, 0.45, 6.2], (x, y, z) => y < 0.45 && ((x - s * 3.4) / 1.8) ** 2 + ((z - 1.3) / 4.5) ** 2 <= 1, G.shade, { flags: M });
  sh.cap([s * 1.9, 1.9, 1.3], [s * 4.9, 1.9, 1.3], 0.34, 0.34, G.base, { flags: M });
  sh.cap([s * 3.4, 2.3, -2.6], [s * 3.4, 2.3, -0.4], 0.32, 0.32, G.base, { flags: M });
  shadeRamps(th.m, [L], true);
  shadeRamps(sh.m, [L, SKIN, BN], true);
}

// ================================================================== GARMENT PIECES
/** a leather/cloth shell around an envelope; open front where |x| < xo(y) (if given) */
function bodyShell(m: Sc, e: Env, y0: number, y1: number, T: number, col: Col, xo?: (y: number) => number, extraCut?: (x: number, y: number, z: number) => boolean, flags?: number) {
  m.region([-12.5, y0, -10], [12.5, y1, 9], (x, y, z) => {
    if (y < y0 || y > y1) return false;
    const r = rhoOf(e, x, y, z);
    if (r < 1 || r > 1 + T / havg(e, y)) return false;
    const [, , zc] = envAt(e, y);
    if (xo && z > zc + 1.0 && Math.abs(x) < xo(y)) return false;
    if (extraCut && extraCut(x, y, z)) return false;
    return true;
  }, col, { flags });
}

/** hot-rod flame tongues licking up from y0; th(x,y,z) gives the position around the body (u of arc) */
interface Tongue {
  at: number;
  h: number;
  w: number;
  lean: number;
}
function flameCol(tongues: Tongue[], arc: number, h: number): number | null {
  if (h < 0) return null;
  let best: number | null = null;
  for (const t of tongues) {
    if (h > t.h) continue;
    const k = h / t.h;
    const centre = t.at + t.lean * k * k * 2.2;
    const w = t.w * Math.pow(1 - k, 0.7) * (1 + 0.22 * Math.sin(h * 1.4 + t.at));
    const d = Math.abs(arc - centre);
    if (d < w) return k < 0.34 ? FLAME[0] : k < 0.68 ? FLAME[1] : FLAME[2];
    if (d < w + 0.42) best = FLAME_LINE;
  }
  if (h < 1.0) return FLAME[0];
  if (h < 1.42) return best ?? FLAME_LINE;
  return best;
}

/** a red bandana knotted round the neck, folded triangle over the sternum */
function bandana(m: Sc, R: Ramp, up = false) {
  if (up)
    m.region([-4.2, 43.3, -5.6], [4.2, 46.2, 2.6], (x, y, z) => {
      const r = Math.hypot(x / 3.3, (z + 1.65) / 3.05);
      return r <= 1 && r > 0.72 && y < 46.0 + 0.25 * Math.sin(x * 2.1);
    }, (x, y) => (Math.abs(y - 44.6 - 0.2 * Math.sin(x * 1.3)) < 0.22 ? R.shade : R.base));
  const ring: V3[] = [];
  for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.15) ring.push([3.2 * Math.sin(a), 44.15 + 0.3 * Math.cos(a), -1.75 - 2.95 * Math.cos(a)]);
  m.path(ring, () => 0.66, R.base);
  // folded triangle draping over the manubrium
  m.region([-3.4, 40.0, 0], [3.4, 45.0, 6.4], (x, y, z) => {
    const v = (43.8 - y) / 2.6;
    if (v < 0 || v > 1) return false;
    const w = 2.3 * (1 - v);
    if (Math.abs(x) > w) return false;
    const zc = lerp(1.9, 4.4, v) + 0.6 * Math.sin(Math.PI * v) - 0.11 * x * x;
    return Math.abs(z - zc) < 0.45;
  }, (x, y, z) => {
    const v = (43.8 - y) / 2.6, w = 2.3 * (1 - v);
    const i = Math.floor(x * S), j = Math.floor(y * S);
    if (w - Math.abs(x) < 0.55) return TOON.linen.base; // printed border
    if (((i + 2 * j) % 6 === 0 || (i - 2 * j) % 6 === 0) && j % 3 === 0) return TOON.linen.hi; // paisley dots
    if (Math.abs(Math.abs(x) - (w * 0.55)) < 0.3 && v > 0.25) return R.shade; // fold crease
    return R.base;
  });
  // knot at the back-left with two stubby ears
  m.ell([2.0, 44.0, -4.85], [0.85, 0.72, 0.72], R.shade);
  m.cap([2.0, 44.0, -5.1], [3.0, 43.0, -5.8], 0.48, 0.26, R.base);
  m.cap([2.0, 44.0, -5.1], [1.1, 42.7, -5.9], 0.48, 0.26, R.base);
}

/** the saddle-leather board sling: over the left shoulder, across the chest to the right hip, round the back */
function sling(m: Sc, e: Env, off: number) {
  const pts: { p: V3; n: V3 }[] = [];
  for (let k = 0; k <= 160; k++) {
    const th = -Math.PI + (k / 160) * Math.PI * 2;
    const y = 37.3 + 7.7 * Math.sin(th);
    pts.push(envPoint(e, th, y, off));
  }
  for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(0, k - 1)].p, b = pts[Math.min(pts.length - 1, k + 1)].p;
    const t = vnorm(vsub(b, a));
    const w = vnorm(vcross(pts[k].n, t));
    for (let q = -0.95; q <= 0.951; q += 0.19) {
      const edge = Math.abs(q) > 0.7;
      m.ell(vadd(pts[k].p, vmul(w, q)), [0.4, 0.4, 0.4], edge ? STRAP.shade : STRAP.base);
    }
  }
  // chrome buckle on the chest + a keeper on the back where the board rides
  for (const [th, big] of [[2.42, true], [-0.32, false]] as [number, boolean][]) {
    const y = 37.3 + 7.7 * Math.sin(th);
    const { p, n } = envPoint(e, th, y, off + 0.45);
    const hw = big ? 1.05 : 0.85, hh = big ? 1.25 : 1.0;
    m.region(vsub(p, [2, 2, 2]), vadd(p, [2, 2, 2]), (x, y2, z) => {
      const d = vsub([x, y2, z], p);
      if (Math.abs(vdot(d, n)) > 0.33) return false;
      const side = vnorm(vcross([0, 1, 0], n));
      const a = Math.abs(vdot(d, side)), b = Math.abs(d[1]);
      return a < hw && b < hh && (a > hw - 0.5 || b > hh - 0.5 || (big && a < 0.25));
    }, (x, y2) => (y2 > p[1] ? CHR.hi : CHR.base), { flags: M });
  }
}

/** a plain leather gun belt on the hip bones (non-punk outfits) with a buckle and the holster */
function gunBelt(m: Sc, L: Ramp, buckle: Ramp) {
  bodyShell(m, HIP_ENV, 25.3, 27.1, 1.0, (x, y) => (y < 25.8 ? L.shade : L.base));
  for (const th of [1.3, 1.55, 1.8, 2.05]) {
    const { p } = envPoint(HIP_ENV, th, 26.2, 1.05);
    m.cap(vadd(p, [0, -0.6, 0]), vadd(p, [0, 0.6, 0]), 0.38, 0.38, (x, y) => (y > p[1] + 0.3 ? TOON.brass.hi : TOON.brass.base), { flags: M });
  }
  const bz = frontZ(HIP_ENV, 0, 26.2, 1.3);
  m.rbox([0, 26.2, bz], [1.7, 1.3, 0.4], 0.35, (x, y) => (Math.abs(x) < 0.9 && Math.abs(y - 26.2) < 0.55 ? buckle.shade : y > 26.6 ? buckle.hi : buckle.base), { flags: M });
  m.ell([0, 26.2, bz + 0.35], [0.45, 0.4, 0.3], TOON.serket.base, { flags: VF.EMISSIVE });
  holster(m, L);
}
function holster(m: Sc, L: Ramp) {
  const pts: V3[] = [[-7.25, 25.6, -0.2], [-7.6, 21.4, 0.25], [-7.9, 17.6, 0.7]];
  m.sweep(pts, (t) => [0.78, 1.0, 1.3 - 0.45 * t], (x, y, z) => (Math.abs(x + 8.15) < 0.45 && Math.abs(z - 0.3) > 0.95 ? L.dark : L.base), 0.25);
  m.rbox([-7.0, 25.6, -0.3], [0.65, 1.05, 1.15], 0.3, L.shade);
  m.ell([-8.55, 22.2, 0.3], [0.32, 0.8, 0.8], (x, y) => (y > 22.3 ? CHR.hi : CHR.base), { flags: M }); // concho
}

// ================================================================== BOOTS
function cowboyBoot(m: Sc, s: number, Bt: Ramp, o: { harness?: boolean; spur?: boolean; top?: number; stitch?: number } = {}) {
  const top = o.top ?? 10.4;
  const cx = s * 3.3;
  // shaft with a scalloped top (dips front and back) and pull straps
  m.region([cx - 2.3, 3.0, -2.3], [cx + 2.3, top + 0.2, 2.3], (x, y, z) => {
    const t = (top - y) / (top - 3.0);
    const r = lerp(2.1, 1.8, clamp(t, 0, 1));
    const d = Math.hypot(x - cx, z);
    if (d > r) return false;
    const th = Math.atan2(x - cx, z);
    const dip = 0.95 * Math.max(0, 1 - Math.abs(th) / 0.7) + 0.6 * Math.max(0, 1 - (Math.PI - Math.abs(th)) / 0.6);
    return y <= top - dip;
  }, (x, y, z) => {
    const th = Math.atan2(x - cx, z);
    for (let k = 0; k < 3; k++) {
      const yl = 5.3 + k * 1.5 + 0.55 * Math.sin(th * 2 + k);
      if (Math.abs(y - yl) < 0.3 && Math.cos(th) > -0.3) return o.stitch ?? STITCH;
    }
    return Bt.base;
  });
  for (const q of [1, -1]) m.rbox([cx + q * 2.05, top + 0.2, 0], [0.32, 0.75, 0.55], 0.2, Bt.shade);
  // foot: vamp + pointed toe
  const plan = (x: number, z: number, g = 0) => ((x - cx) / (1.95 + g)) ** 2 + ((z - 1.0) / (4.55 + g)) ** 2 <= 1 || ((x - cx) / (1.3 + g)) ** 2 + ((z - 4.7) / (2.2 + g)) ** 2 <= 1;
  m.ell([cx, 1.95, 1.0], [1.85, 1.75, 4.4], Bt.base, { p: 2.3 });
  m.ell([cx - s * 0.05, 1.3, 4.7], [1.25, 0.95, 2.0], Bt.base);
  m.ell([cx - s * 0.1, 1.15, 6.3], [0.62, 0.55, 0.62], Bt.base);
  m.region([cx - 3, 0, -4], [cx + 3, 0.62, 7.5], (x, y, z) => y > 0 && y < 0.62 && plan(x, z, 0.22) && z > -3.4, SOLE); // sole + welt
  m.region([cx - 3, 0.62, 2.9], [cx + 3, 3.5, 3.5], (x, y, z) => Math.abs(z - (3.2 - (y - 1.5) * 0.25)) < 0.28, o.stitch ?? STITCH, { mode: 'paint' }); // toe-cap seam
  // underslung stacked heel
  m.region([cx - 1.5, 0, -3.5], [cx + 1.5, 2.0, -1.0], (x, y, z) => y > 0 && Math.abs(x - cx) < 1.3 && z > -3.35 && z < -1.2 - (1.9 - y) * 0.38 && y < 1.95, (x, y) => ((Math.floor(y * S) & 1) ? HEEL.base : HEEL.shade));
  if (o.harness) {
    // engineer harness: strap round the ankle and over the instep, chrome O-ring on the outside
    const H: V3[] = [[s * 1.35, 2.25, 1.5], [cx, 3.15, 2.45], [s * 5.25, 2.25, 1.35], [s * 5.3, 2.45, -1.0], [cx, 2.75, -2.95], [s * 1.3, 2.45, -1.0], [s * 1.35, 2.25, 1.5]];
    m.path(spline(H, 6), () => 0.44, STRAP.dark);
    const rc: V3 = [s * 5.45, 2.35, 0.25];
    m.region(vsub(rc, [0.6, 1.0, 1.0]), vadd(rc, [0.6, 1.0, 1.0]), (x, y, z) => {
      const r = Math.hypot(y - rc[1], z - rc[2]);
      return Math.abs(x - rc[0]) < 0.36 && Math.abs(r - 0.68) < 0.27;
    }, (x, y) => (y > rc[1] ? CHR.hi : CHR.base), { flags: M });
  }
  if (o.spur ?? true) {
    // spur: heel band, shank and a star rowel standing in the YZ plane
    m.path([[s * 1.6, 2.15, -1.2], [cx, 2.2, -3.55], [s * 5.0, 2.15, -1.2]], () => 0.3, CHR.shade, { flags: M });
    m.cap([cx, 2.15, -3.5], [cx, 2.05, -4.8], 0.3, 0.26, CHR.base, { flags: M });
    const rc: V3 = [cx, 2.05, -5.7];
    m.region(vsub(rc, [0.5, 1.8, 1.8]), vadd(rc, [0.5, 1.8, 1.8]), (x, y, z) => {
      if (Math.abs(x - rc[0]) > 0.36) return false;
      const dy = y - rc[1], dz = z - rc[2], r = Math.hypot(dy, dz);
      if (r < 0.48) return true;
      if (r > 1.65) return false;
      const a = Math.atan2(dy, dz) / ((Math.PI * 2) / 6);
      const f = Math.abs(a - Math.round(a));
      return f < 0.26 * (1 - r / 1.75) + 0.05;
    }, (x, y, z) => (Math.hypot(y - rc[1], z - rc[2]) > 1.1 ? CHR.hi : CHR.base), { flags: M });
  }
}

// ================================================================== PUNK OUTFIT (the new default)
const xoPunk = (y: number) => {
  const k: [number, number][] = [[29.6, 3.55], [33, 3.75], [37, 4.15], [40, 4.6], [42.5, 5.2], [44.5, 5.0], [45.4, 4.4]];
  if (y <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (y <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (y - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return k[k.length - 1][1];
};
const PUNK_T = 1.15;
const BACK_TONGUES: Tongue[] = [
  { at: 0, h: 7.6, w: 1.9, lean: 0.5 },
  { at: 3.3, h: 6.9, w: 1.7, lean: -0.7 },
  { at: -3.3, h: 7.3, w: 1.7, lean: 0.7 },
  { at: 6.6, h: 5.8, w: 1.55, lean: -0.6 },
  { at: -6.6, h: 5.4, w: 1.55, lean: 0.65 },
  { at: 9.8, h: 4.8, w: 1.4, lean: 0.5 },
  { at: -9.8, h: 5.1, w: 1.4, lean: -0.5 },
  { at: 13.2, h: 4.3, w: 1.3, lean: -0.45 },
  { at: -13.2, h: 4.0, w: 1.3, lean: 0.45 },
  { at: 16.0, h: 3.5, w: 1.1, lean: -0.35 },
  { at: -16.0, h: 3.7, w: 1.1, lean: 0.35 },
];

function punkTorso(m: Sc) {
  const e = PUNK_ENV, T = PUNK_T;
  const outer = (y: number) => 1 + T / havg(e, y);
  // jacket body
  bodyShell(m, e, 29.6, 45.4, T, LEA.base, xoPunk);
  // hem band (thicker) with a stitch line on top
  m.region([-9, 29.6, -8], [9, 31.0, 7], (x, y, z) => {
    const r = rhoOf(e, x, y, z), [, , zc] = envAt(e, y);
    if (z > zc + 1.0 && Math.abs(x) < xoPunk(y)) return false;
    return r >= 1 + (T * 0.4) / havg(e, y) && r <= outer(y) + 0.4 / havg(e, y);
  }, (x, y) => (y > 30.75 ? LEA_EDGE : LEA.base));
  // flames: front panels + all round the back, licking up from the hem
  m.region([-9.5, 30.9, -8.5], [9.5, 41.5, 7], (x, y, z) => rhoOf(e, x, y, z) >= outer(y) - 0.45 / havg(e, y), (x, y, z) => {
    const th = thetaOf(e, x, y, z);
    return flameCol(BACK_TONGUES, th * 5.6, y - 30.95);
  }, { mode: 'paint' });
  // zipper teeth down both front edges + a diagonal chest-pocket zip with a pull
  m.region([-6, 29.6, -2], [6, 37.4, 7.5], (x, y, z) => {
    const [, , zc] = envAt(e, y);
    const ax = Math.abs(x) - xoPunk(y);
    return z > zc + 1.0 && ax > -0.05 && ax < 0.72 && rhoOf(e, x, y, z) >= 0.98;
  }, (x, y) => ((Math.floor(y * S) & 1) ? CHR.base : CHR.dark), { mode: 'paint', flags: M });
  m.region([4, 35, 0], [7, 39.4, 7.5], (x, y, z) => z > 0.5 && rhoOf(e, x, y, z) > outer(y) - 0.5 / havg(e, y) && distPoly([x, y, z], [[4.95, 35.8, z], [6.35, 39.0, z]]) < 0.34, CHR.base, { mode: 'paint', flags: M });
  m.ell([4.85, 35.15, frontZ(e, 4.85, 35.15, T + 0.2)], [0.3, 0.62, 0.25], CHR.hi, { flags: M });
  // a venom-green patch with a dark stitched border on the right front panel
  m.region([-6.8, 32.0, 0], [-3.9, 35.3, 7.5], (x, y, z) => {
    const r = rhoOf(e, x, y, z);
    return x > -6.45 && x < -4.15 && y > 32.25 && y < 35.05 && r > outer(y) - 0.2 / havg(e, y) && r < outer(y) + 0.75 / havg(e, y) && z > 1;
  }, (x, y) => (x < -6.0 || x > -4.6 || y < 32.7 || y > 34.6 ? ((Math.floor(y * S + x * S) & 1) ? 0x1a2414 : 0x2c3a20) : Math.abs(x + 5.3) < 0.5 && Math.abs(y - 33.65) < 0.75 && (Math.abs(x + 5.3) < 0.2 || Math.abs(y - 33.65) < 0.2) ? 0x1a2414 : VENOM));
  // lapels: folded-back flaps with a notch, studded along the outer edge
  const lw = (y: number) => (y < 42.15 ? 2.75 * sstep((y - 36.8) / 5.2) : y < 42.85 ? 0.85 : 2.35);
  m.region([-9, 36.6, 0], [9, 44.7, 8], (x, y, z) => {
    const [, , zc] = envAt(e, y);
    if (z < zc + 1.6) return false;
    const ax = Math.abs(x), xo = xoPunk(y);
    if (ax < xo - 0.25 || ax > xo + lw(y)) return false;
    const r = rhoOf(e, x, y, z);
    return r >= outer(y) - 0.25 / havg(e, y) && r <= outer(y) + 0.85 / havg(e, y);
  }, (x, y) => (Math.abs(x) - xoPunk(y) < 0.5 ? LEA.hi : LEA.base));
  for (const s of [1, -1]) {
    for (const y of [38.4, 39.8, 41.2, 43.5]) {
      const x = s * (xoPunk(y) + lw(y) - 0.6);
      stud(m, [x, y, frontZ(e, x, y, T + 0.85)], vnorm([s * 0.35, 0, 1]), 0.48, true);
    }
  }
  // two safety pins on the left lapel
  for (const [y, x0] of [[40.3, 5.2], [41.6, 5.5]] as [number, number][]) {
    const z = frontZ(e, x0, y, T + 1.05);
    m.cap([x0 - 0.7, y, z], [x0 + 0.7, y + 0.2, z], 0.2, 0.2, CHR.hi, { flags: M });
    m.ell([x0 + 0.75, y + 0.1, z], [0.3, 0.3, 0.25], CHR.base, { flags: M });
  }
  // popped collar standing up behind the neck, studded tips
  m.region([-6.5, 44.2, -6.5], [6.5, 46.2, 2.6], (x, y, z) => {
    if (y > 46.0 - 0.3 * Math.cos(Math.atan2(x, -(z + 1.75)))) return false;
    const k = (y - 44.2) / 3.3, hx = 4.5 + 0.95 * k, hz = 3.7 + 0.65 * k, zc = -1.75;
    const r = Math.pow(Math.pow(Math.abs(x) / hx, 2.4) + Math.pow(Math.abs(z - zc) / hz, 2.4), 1 / 2.4);
    if (r < 1 || r > 1 + 0.82 / ((hx + hz) / 2)) return false;
    if (z > zc + 1.95 + k * 0.4) return false;
    return y < 47.45 - 0.35 * Math.cos(Math.atan2(x, -(z - zc)));
  }, (x, y) => (y > 47.0 ? LEA.hi : LEA.base));
  for (const s of [1, -1]) stud(m, [s * 4.9, 46.9, 0.55], vnorm([s, 0.2, 0.4]), 0.42, true);
  // left epaulette (snap strap on the shoulder top) – Pinch's side
  m.path([[4.9, 45.05, -1.55], [6.4, 44.6, -1.4], [7.75, 43.85, -1.2]], () => 0.62, LEA.hi);
  stud(m, [7.55, 44.4, -1.2], [0.35, 0.94, 0], 0.4);
  // back: rocker patch arching over a round venom-drop patch
  m.region([-5, 37.6, -9], [5, 44.6, -4], (x, y, z) => {
    if (z > -4.5) return false;
    const r = rhoOf(e, x, y, z), o = outer(y);
    if (r < o - 0.2 / havg(e, y) || r > o + 0.75 / havg(e, y)) return false;
    const d = Math.hypot(x, y - 37.9);
    const rocker = d > 5.0 && d < 6.35 && Math.abs(x) < 4.6;
    const round = Math.hypot(x, y - 40.1) < 1.55;
    return rocker || round;
  }, (x, y) => {
    const d = Math.hypot(x, y - 37.9), rd = Math.hypot(x, y - 40.1);
    if (rd < 1.55) {
      const drop = Math.hypot(x, y - 39.75) < 0.72 || (y > 39.75 && y < 41.2 && Math.abs(x) < 0.72 * (41.2 - y) / 1.45);
      return rd > 1.2 ? 0x8e1c10 : drop ? VENOM : TOON.linen.base;
    }
    return d < 5.42 || d > 5.93 || Math.abs(x) > 4.15 ? TOON.linen.base : TOON.red.base;
  });
  tergites(m, e, T + 0.05);
  // back yoke seam
  m.region([-8, 41.0, -8.5], [8, 41.5, -5], (x, y, z) => rhoOf(e, x, y, z) > outer(y) - 0.4 / havg(e, y) && Math.abs(x) > 4.7, LEA.dark, { mode: 'paint' });
}

function punkPauldron(m: Sc) {
  const pc: V3 = [-8.35, 42.9, -0.15];
  const R1: V3 = [3.15, 2.45, 3.35];
  m.shell(pc, R1, 0.85, (x, y) => (y > 44.6 ? LEA.hi : LEA.base), (x, y) => y > 41.3);
  const pc2: V3 = [-8.7, 41.75, -0.15], R2: V3 = [3.3, 2.0, 3.5];
  m.shell(pc2, R2, 0.8, LEA.base, (x, y) => y > 40.45 && y < 41.75);
  // rim edges + pyramid studs along both lames (outer half only)
  for (const [c, r, y] of [[pc, R1, 41.55], [pc2, R2, 40.65]] as [V3, V3, number][]) {
    const k = Math.sqrt(Math.max(0, 1 - ((y - c[1]) / r[1]) ** 2));
    for (let a = -1.45; a <= 1.451; a += 0.36) {
      const x = c[0] - r[0] * k * Math.cos(a), z = c[2] + r[2] * k * Math.sin(a);
      stud(m, [x, y + 0.15, z], vnorm([-(Math.cos(a)), 0.25, Math.sin(a)]), 0.45, true);
    }
  }
  // spikes rising from the dome
  const onDome = (d: V3): V3 => {
    const t = 1 / Math.sqrt((d[0] / R1[0]) ** 2 + (d[1] / R1[1]) ** 2 + (d[2] / R1[2]) ** 2);
    return vadd(pc, vmul(d, t));
  };
  for (const [d, L, r] of [
    [vnorm([-0.5, 0.86, 0]), 4.6, 1.0],
    [vnorm([-0.48, 0.74, 0.6]), 3.4, 0.86],
    [vnorm([-0.48, 0.74, -0.6]), 3.4, 0.86],
    [vnorm([-0.95, 0.3, 0.34]), 2.1, 0.64],
    [vnorm([-0.95, 0.3, -0.38]), 2.1, 0.64],
  ] as [V3, number, number][])
    spike(m, onDome(d), d, L, r);
  // chain swag hanging round the outside of the arm
  chain(m, [[-6.9, 41.1, 2.8], [-9.6, 39.2, 2.1], [-10.8, 38.75, 0.0], [-9.7, 39.2, -2.15], [-7.0, 41.1, -2.9]], 1.65);
}

/** leather sleeve on the upper arm (full): cap + tube + rolled cuff at the elbow */
function upperSleeve(m: Sc, s: number, C: Ramp, cuff: Ramp, y0 = 33.8, flames = false) {
  const ax = s * 8.0;
  m.shell([s * 8.1, 42.2, -0.1], [2.5, 2.2, 2.45], 1.0, C.base, (x, y) => y > 40.8);
  m.region([ax - 2.6, y0, -2.6], [ax + 2.6, 42.4, 2.6], (x, y, z) => {
    const r = lerp(2.0, 2.2, (y - y0) / (42.4 - y0));
    const d = Math.hypot(x - ax, z);
    return d <= r && d >= r - 1.0;
  }, C.base);
  m.region([ax - 2.6, y0 - 0.2, -2.6], [ax + 2.6, y0 + 1.0, 2.6], (x, y, z) => {
    const d = Math.hypot(x - ax, z);
    return d <= 2.32 && d >= 1.2;
  }, cuff.base);
  if (flames) {
    const arm: Tongue[] = [
      { at: 0, h: 4.4, w: 1.15, lean: 0.4 },
      { at: 1.7, h: 3.4, w: 1.0, lean: -0.4 },
      { at: 3.4, h: 3.9, w: 1.1, lean: 0.35 },
      { at: -1.7, h: 3.1, w: 1.0, lean: 0.4 },
      { at: -3.4, h: 3.6, w: 1.0, lean: -0.3 },
    ];
    m.region([ax - 2.6, y0 + 1.0, -2.6], [ax + 2.6, 40, 2.6], (x, y, z) => Math.hypot(x - ax, z) > 1.6, (x, y, z) => flameCol(arm, Math.atan2(z, -(x - ax) * s) * 2.1, y - (y0 + 1.0)), { mode: 'paint' });
  }
}

function punkArmR(m: Sc) {
  humerus(m, -1);
  upperSleeve(m, -1, LEA, LEA, 33.8, true);
  // zip on the outer side of the sleeve above the cuff
  m.region([-10.6, 34.8, -0.5], [-9.4, 37.6, 0.5], (x, y, z) => Math.abs(z) < 0.3, (x, y) => ((Math.floor(y * S) & 1) ? CHR.base : CHR.dark), { mode: 'paint', flags: M });
  // mod roundel patch on the upper sleeve
  m.region([-10.9, 38.6, -1.4], [-9.4, 41.6, 1.4], (x, y, z) => {
    const d = Math.hypot(y - 40.0, z);
    const r = Math.hypot(x + 8.0, z);
    return d < 1.3 && r > 1.95 && r < 2.65;
  }, (x, y, z) => {
    const d = Math.hypot(y - 40.0, z);
    return d > 1.0 ? TOON.linen.base : d > 0.62 ? TOON.red.base : d > 0.3 ? 0x1c1a20 : TOON.linen.hi;
  });
  scorpPauldron(m, -1, true);
  shadeRamps(m.m, [LEA, BN], true);
}

function punkArmL(m: Sc) {
  const ax = 8.0;
  // the torn-off sleeve: a short ragged stump on the shoulder
  const teeth = [0.0, 0.95, 0.3, 1.25, 0.45, 0.0, 0.85, 0.2, 1.05, 0.4];
  const cut = (th: number) => {
    const f = ((th + Math.PI) / (Math.PI * 2)) * teeth.length;
    const i = Math.floor(f) % teeth.length, t = f - Math.floor(f);
    return 40.25 - lerp(teeth[i], teeth[(i + 1) % teeth.length], t);
  };
  m.shell([8.1, 42.2, -0.1], [2.5, 2.2, 2.45], 1.0, (x, y) => (y > 44.0 ? LEA.hi : LEA.base), (x, y) => y > 41.6);
  m.region([ax - 2.6, 38.5, -2.6], [ax + 2.6, 42.4, 2.6], (x, y, z) => {
    const d = Math.hypot(x - ax, z);
    if (d > 2.18 || d < 1.15) return false;
    return y >= cut(Math.atan2(z, x - ax));
  }, (x, y, z) => (y < cut(Math.atan2(z, x - ax)) + 0.55 ? LEA_EDGE : LEA.base));
  // a few torn strips hanging off the edge
  for (const [th, len] of [[0.5, 1.9], [2.3, 1.4], [-2.6, 2.2], [-1.2, 1.2]] as [number, number][]) {
    const p: V3 = [ax + 2.0 * Math.cos(th), cut(th) + 0.2, 2.0 * Math.sin(th)];
    m.cap(p, [p[0] + Math.cos(th) * 0.35, p[1] - len, p[2] + Math.sin(th) * 0.35], 0.32, 0.22, LEA_EDGE);
  }
  // short spikes on the outer face of the stump
  for (const z of [-1.3, 0, 1.3]) spike(m, [ax + 2.05, 41.85, z], vnorm([1, 0.32, z * 0.18]), 1.85, 0.64);
  scorpPauldron(m, 1, false); // a smaller segmented plate over the stump (Pinch's perch is on top of it)
  shadeRamps(m.m, [LEA, BN, SKIN, ROT], true);
}

function punkForeR(m: Sc) {
  forearm(m, -1); // clean bone
  hand(m, -1, true);
  gauntlet(m, -1);
  shadeRamps(m.m, [LEA, BN, ROT, CHI], true);
}

function punkPelvis(m: Sc) {
  const e = JEANS_ENV;
  bellyBody(m);
  // jeans seat (low-rise), crotch split between the legs
  m.region([-8, 19.8, -7], [8, 26.9, 5], (x, y, z) => {
    const r = rhoOf(e, x, y, z);
    if (r > 1 || r < 1 - 1.4 / havg(e, y)) return false;
    return !(y < 22.4 && Math.abs(x) < 0.9 + (22.4 - y) * 1.1);
  }, DEN.base);
  // whiskers (faded creases at the hip front), fly seam + J-stitch, pocket openings, rivets
  m.region([-8, 19.8, 0], [8, 26.9, 5], (x, y, z) => z > 1.0, (x, y, z) => {
    const ax = Math.abs(x);
    for (const [y0, sl] of [[21.4, 0.32], [22.2, 0.22], [23.0, 0.12]] as [number, number][]) if (ax > 1.6 && ax < 4.2 && Math.abs(y - (y0 + (ax - 1.6) * sl)) < 0.22) return DEN.hi;
    if (ax < 0.3 && y > 21.9) return DEN.dark;
    if (x > 0.7 && x < 1.25 && y > 22.3 && y < 25.2) return THREAD;
    const py = 25.25 - Math.pow(Math.max(0, ax - 2.9) / 3.3, 1.6) * 2.4;
    if (ax > 2.9 && ax < 6.3 && Math.abs(y - py) < 0.3) return DEN.dark;
    if (ax > 2.9 && ax < 6.3 && Math.abs(y - (py - 0.5)) < 0.18) return THREAD;
    return null;
  }, { mode: 'paint' });
  for (const s of [1, -1]) {
    const x = s * 6.0;
    m.ell([x, 23.25, frontZ(e, x, 23.25, 0.05)], [0.3, 0.3, 0.3], COPPER, { flags: M });
  }
  // back pockets with amber stitching and the arcuate double arc
  m.region([-7, 20.6, -7], [7, 25.4, -3], (x, y, z) => z < -3.5 && rhoOf(e, x, y, z) > 1 - 0.55 / havg(e, y), (x, y) => {
    const ax = Math.abs(x);
    if (ax < 1.5 || ax > 5.5 || y < 21.0 || y > 24.9) return null;
    if (ax < 1.85 || ax > 5.15 || y < 21.35) return THREAD;
    const arc = 23.6 - 0.45 * Math.sin(((ax - 1.5) / 4) * Math.PI);
    if (Math.abs(y - arc) < 0.17 || Math.abs(y - arc + 0.6) < 0.17) return THREAD;
    return DEN.shade;
  }, { mode: 'paint' });
  // studded black belt with an oval buckle (venom cabochon) and belt loops
  m.region([-8.5, 25.3, -7], [8.5, 27.25, 5.5], (x, y, z) => {
    const r = rhoOf(e, x, y, z);
    return r >= 1.0 && r <= 1 + 0.95 / havg(e, y) && y >= 25.35 && y <= 27.15;
  }, (x, y) => (y > 26.9 || y < 25.6 ? LEA_EDGE : LEA.base));
  for (let th = -2.55; th <= 2.551; th += 0.42) {
    if (Math.abs(th) > 2.2 && Math.abs(th) < 2.7) continue;
    if (th < -1.1 && th > -2.0) continue; // holster drop
    const { p, n } = envPoint(e, th, 26.25, 0.95);
    stud(m, p, n, 0.46, true);
  }
  const bz = frontZ(e, 0, 26.25, 1.2);
  m.ell([0, 26.25, bz], [2.35, 1.5, 0.5], (x, y) => {
    const d = (x / 2.35) ** 2 + ((y - 26.25) / 1.5) ** 2;
    return d > 0.72 ? (y > 26.3 ? CHR.hi : CHR.base) : d > 0.5 ? CHR.dark : CHR.shade;
  }, { flags: M, p: 2.2 });
  m.ell([0, 26.25, bz + 0.42], [0.78, 0.62, 0.42], (x, y) => (x < -0.15 && y > 26.4 ? 0xe6ffd0 : VENOM), { flags: VF.EMISSIVE });
  for (const th of [2.0, -2.0, 1.15, -1.15, 0]) {
    const { p, n } = envPoint(e, th, 26.25, 1.05);
    m.region(vsub(p, [1.2, 1.4, 1.2]), vadd(p, [1.2, 1.4, 1.2]), (x, y, z) => {
      const d = vsub([x, y, z], p), side = vnorm(vcross([0, 1, 0], n));
      return Math.abs(vdot(d, side)) < 0.38 && Math.abs(d[1]) < 1.15 && Math.abs(vdot(d, n)) < 0.3;
    }, DEN.shade);
  }
  holster(m, LEA);
  pectines(m);
  // wallet chain from the front belt loop to the back pocket
  chain(m, [[5.95, 25.0, 2.3], [6.95, 22.7, 1.25], [7.1, 21.6, -0.8], [6.65, 22.3, -3.0], [4.95, 23.6, -4.85]], 1.5);
  shadeRamps(m.m, [DEN, LEA, BN, SKIN], true);
}

/** an irregular rip mask on the front of a leg (centre cx, cy; radii rx, ry) */
const ripMask = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => {
  const a = Math.atan2(y - cy, x - cx);
  return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 + 0.16 * Math.sin(a * 5 + 1.3) + 0.08 * Math.sin(a * 9);
};

function punkThigh(m: Sc, s: number) {
  const ax0: V3 = [s * 3.95, 25.2, -0.75], ax1: V3 = [s * 3.55, 15.6, 0.25];
  m.path([ax0, [s * 3.8, 20.5, -0.2], ax1], (t) => lerp(2.45, 2.1, t), DEN.base);
  // side seam (shade) along the outside of the leg
  m.region([s > 0 ? 4 : -7, 15.4, -1.2], [s > 0 ? 7 : -4, 25.4, 0.8], (x, y, z) => Math.abs(z + 0.15) < 0.3 && s * x > 5.2, DEN.shade, { mode: 'paint' });
  const rip = s > 0 ? { cx: s * 3.6, cy: 16.95, rx: 1.45, ry: 1.45 } : { cx: s * 3.75, cy: 19.6, rx: 1.4, ry: 0.55 };
  const inRip = (x: number, y: number, z: number) => z > -0.2 && ripMask(x, y, rip.cx, rip.cy, rip.rx, rip.ry);
  m.region([rip.cx - 2, rip.cy - 2, -0.4], [rip.cx + 2, rip.cy + 2, 3.2], inRip, 0, { mode: 'carve' });
  m.walls([rip.cx - 2.2, rip.cy - 2.2, -0.6], [rip.cx + 2.2, rip.cy + 2.2, 3.4], (x, y, z) => z > -0.2 && ripMask(x, y, rip.cx, rip.cy, rip.rx, rip.ry), (x, y, z) => (z > 0.6 ? FRAY : DEN.dark));
  if (s > 0) {
    m.ell([s * 3.6, 16.75, 0.3], [1.75, 2.05, 1.72], SKIN.base, { mode: 'under' }); // the living knee
    m.ell([s * 3.6, 16.2, 1.65], [0.8, 0.85, 0.5], SKIN.hi, { mode: 'under' });
  } else {
    m.cap([s * 3.9, 21.5, -0.4], [s * 3.65, 17.8, 0.1], 1.85, 1.75, SKIN.base, { mode: 'under' });
  }
  // white weft threads bridging the hole
  m.region([rip.cx - 2, rip.cy - 2, 0], [rip.cx + 2, rip.cy + 2, 3.2], (x, y, z) => {
    const j = Math.floor(y * S);
    if (j % 2 || !ripMask(x, y, rip.cx, rip.cy, rip.rx * 0.98, rip.ry * 0.9)) return false;
    const fz = lerp(ax0[2], ax1[2], (ax0[1] - y) / (ax0[1] - ax1[1])) + lerp(2.45, 2.1, (ax0[1] - y) / (ax0[1] - ax1[1])) - 0.35;
    return Math.abs(z - fz) < 0.36;
  }, FRAY);
  shadeRamps(m.m, [DEN, BN, SKIN, ROT], true);
}

function punkShin(m: Sc, s: number) {
  m.path([[s * 3.5, 15.35, 0.3], [s * 3.3, 10.0, 0.05]], (t) => lerp(2.05, 1.85, t), DEN.base);
  // stacking folds just above the boot
  m.region([s * 3.3 - 2.5, 9.7, -2.5], [s * 3.3 + 2.5, 11.0, 2.5], (x, y, z) => Math.hypot(x - s * 3.3, z) < 2.18, (x, y) => (Math.abs(y - 10.35) < 0.22 ? DEN.shade : DEN.base));
  if (s > 0) {
    // the lower half of the knee rip
    const inRip = (x: number, y: number, z: number) => z > -0.2 && ripMask(x, y, s * 3.6, 16.95, 1.45, 1.45);
    m.region([s * 3.6 - 2, 14, -0.4], [s * 3.6 + 2, 15.9, 3.2], inRip, 0, { mode: 'carve' });
    m.walls([s * 3.6 - 2.2, 13.8, -0.6], [s * 3.6 + 2.2, 16, 3.4], (x, y, z) => z > -0.2 && ripMask(x, y, s * 3.6, 16.95, 1.45, 1.45), (x, y, z) => (z > 0.6 ? FRAY : DEN.dark));
  }
  if (s > 0) m.region([s * 3.6 - 2, 14.0, -1], [s * 3.6 + 2, 15.5, 2.4], (x, y, z) => y < 15.5 && ((x - s * 3.6) / 1.75) ** 2 + ((y - 16.75) / 2.05) ** 2 + ((z - 0.3) / 1.72) ** 2 <= 1, SKIN.base, { mode: 'under' });

  cowboyBoot(m, s, BOOT, { harness: true, spur: true });
  greaves(m, s);
  shadeRamps(m.m, [DEN, BOOT, BN, SKIN], true);
}

// ================================================================== OTHER OUTFITS (same HD language)
interface Look {
  coat: Ramp;
  trim: Ramp;
  band: Ramp;
  boot: Ramp;
  belt: Ramp;
}
const LOOKS: Record<OutfitId, Look> = {
  bare: { coat: TOON.leather, trim: TOON.leatherDark, band: TOON.red, boot: TOON.leather, belt: TOON.leatherDark },
  punk: { coat: LEA, trim: LEA, band: TOON.red, boot: BOOT, belt: LEA },
  duster: { coat: TOON.duster, trim: TOON.leatherDark, band: TOON.red, boot: TOON.leather, belt: TOON.leatherDark },
  poncho: { coat: TOON.poncho, trim: TOON.linen, band: TOON.turquoise, boot: TOON.leather, belt: TOON.leatherDark },
  vest: { coat: TOON.leather, trim: TOON.leatherDark, band: TOON.red, boot: ramp(0x8e3b26, 0x6c2a1b, 0xad5236, 0x4a1a10), belt: TOON.leatherDark },
  sheriff: { coat: ramp(0x3a3a48, 0x2a2a36, 0x50505e, 0x1a1a22), trim: TOON.black, band: TOON.black, boot: TOON.black, belt: TOON.black },
  pharaoh: { coat: TOON.linen, trim: TOON.gold, band: TOON.lapis, boot: TOON.gold, belt: TOON.gold },
};

function sheriffStar(m: Sc, c: V3) {
  const G = TOON.gold;
  m.region([c[0] - 1.6, c[1] - 1.6, c[2] - 0.4], [c[0] + 1.6, c[1] + 1.6, c[2] + 0.4], (x, y, z) => {
    if (Math.abs(z - c[2]) > 0.3) return false;
    const dx = x - c[0], dy = y - c[1], r = Math.hypot(dx, dy), a = Math.atan2(dx, dy);
    const f = Math.abs(((a / ((Math.PI * 2) / 5)) % 1 + 1) % 1 - 0.5);
    return r < 0.55 + (1.45 - 0.55) * Math.pow(f * 2, 2.2) || r < 0.6;
  }, (x, y) => (y > c[1] + 0.4 ? G.hi : G.base), { flags: M });
}

function dusterTorso(m: Sc, C: Ramp, T: Ramp) {
  const e = DUSTER_ENV;
  const xo = (y: number) => lerp(4.4, 5.5, sstep((y - 36) / 8));
  bodyShell(m, e, 29.4, 45.5, 1.2, C.base, xo);
  const outer = (y: number) => 1 + 1.2 / havg(e, y);
  // wide lapels, standing collar
  m.region([-9, 35.4, 0], [9, 44.8, 8], (x, y, z) => {
    const [, , zc] = envAt(e, y);
    if (z < zc + 1.6) return false;
    const ax = Math.abs(x), w = 2.6 * sstep((y - 35.4) / 6);
    if (ax < xo(y) - 0.2 || ax > xo(y) + w) return false;
    const r = rhoOf(e, x, y, z);
    return r >= outer(y) - 0.25 / havg(e, y) && r <= outer(y) + 0.85 / havg(e, y);
  }, T.base);
  m.region([-6.5, 44.2, -6.5], [6.5, 47.2, 2.4], (x, y, z) => {
    const hx = 4.7, hz = 3.9, zc = -1.75;
    const r = Math.pow(Math.pow(Math.abs(x) / hx, 2.4) + Math.pow(Math.abs(z - zc) / hz, 2.4), 1 / 2.4);
    return r >= 1 && r <= 1 + 0.8 / 4.3 && z < zc + 1.9;
  }, T.base);
  // yoke + back seam + half-belt with a brass button; patch pocket on the left chest
  m.region([-9, 29.4, -9], [9, 45, -3], (x, y, z) => rhoOf(e, x, y, z) > outer(y) - 0.4 / havg(e, y) && (Math.abs(y - 41.8) < 0.25 || (Math.abs(x) < 0.3 && y < 41.6)), C.dark, { mode: 'paint' });
  m.region([-5, 30.6, -9], [5, 31.8, -4], (x, y, z) => rhoOf(e, x, y, z) > outer(y) - 0.2 / havg(e, y) && rhoOf(e, x, y, z) < outer(y) + 0.6 / havg(e, y) && Math.abs(x) < 4.6, T.base);
  m.ell([0, 31.2, backZ(e, 0, 31.2, 1.75)], [0.42, 0.42, 0.3], TOON.brass.hi, { flags: M });
  m.region([5, 32.6, 0], [7.4, 35.6, 8], (x, y, z) => x > 5.25 && x < 7.1 && y > 32.8 && y < 35.4 && rhoOf(e, x, y, z) > outer(y) - 0.2 / havg(e, y) && rhoOf(e, x, y, z) < outer(y) + 0.6 / havg(e, y) && z > 0, (x, y) => (y > 35.0 ? T.base : C.shade));
}

function dusterSkirt(C: Ramp, T: Ramp) {
  const m = sc('coat');
  const hx = (y: number) => lerp(8.5, 7.3, (y - 19) / 10.8), hz = (y: number) => lerp(5.6, 4.9, (y - 19) / 10.8), zc = -1.4;
  m.region([-9.5, 19, -8], [9.5, 29.8, 5], (x, y, z) => {
    const r = Math.pow(Math.pow(Math.abs(x) / hx(y), 2.5) + Math.pow(Math.abs(z - zc) / hz(y), 2.5), 1 / 2.5);
    if (r < 1 || r > 1 + 1.1 / ((hx(y) + hz(y)) / 2)) return false;
    if (z > zc + 1 && Math.abs(x) < 3.2) return false; // open front
    if (y < 23.4 && Math.abs(x) < 0.4 && z < zc) return false; // back vent
    return true;
  }, (x, y) => (y < 19.5 ? C.shade : C.base));
  for (const s of [1, -1]) m.region([s * 6, 24.6, -2.6], [s * 9.6, 25.6, 0.6], (x, y, z) => Math.abs(x) > hx(y) + 0.4 && Math.abs(x) < hx(y) + 1.1, T.base); // pocket flaps
  shadeRamps(m.m, [C, T], true);
  return { m, hxB: hx(19), hzB: hz(19), zc };
}

function vestTorso(m: Sc, C: Ramp, T: Ramp, star: boolean) {
  const e = VEST_ENV;
  const arm = (x: number, y: number, z: number) => Math.abs(x) > 5.2 && y > 36.6 && Math.hypot((Math.abs(x) - 8) / 3.2, (y - 42.6) / 6.2) < 1;
  bodyShell(m, e, 30.4, 44.6, 1.0, C.base, () => 2.6, arm);
  m.walls([-9, 30, -8], [9, 45, 7], (x, y, z) => rhoOf(e, x, y, z) < 1 + 1.0 / havg(e, y) && rhoOf(e, x, y, z) > 1 && (arm(x, y, z) || (z > envAt(e, y)[2] + 1 && Math.abs(x) < 2.6)), T.base);
  for (const y of [33.2, 35.6, 38.0]) m.ell([-3.2, y, frontZ(e, -3.2, y, 1.25)], [0.4, 0.4, 0.3], TOON.brass.hi, { flags: M });
  chain(m, [[-3.2, 33.2, frontZ(e, -3.2, 33.2, 1.3)], [-0.5, 32.0, frontZ(e, -0.5, 32.0, 2.6)], [2.4, 32.6, frontZ(e, 2.4, 32.6, 1.5)], [4.4, 33.4, frontZ(e, 4.4, 33.4, 1.2)]], 1.2, TOON.gold);
  if (star) sheriffStar(m, [5.0, 38.4, frontZ(e, 5.0, 38.4, 1.35)]);
}

function ponchoTorso(m: Sc, C: Ramp) {
  const e = PONCHO_ENV;
  bodyShell(m, e, 32.6, 45.8, 0.9, (x, y) => {
    const j = Math.floor(y * S), i = Math.floor(x * S);
    if (y > 36.6 && y < 37.5) return (i + j) % 4 < 2 ? TOON.turquoise.base : TOON.linen.base;
    if (y > 38.2 && y < 39.0) return TOON.red.base;
    if (y > 40.0 && y < 40.9) return (i - j) % 4 < 2 ? TOON.turquoise.base : TOON.linen.base;
    if (y < 33.2) return C.shade;
    return C.base;
  });
  // fringe along the hem
  for (let th = -Math.PI; th < Math.PI; th += 0.16) {
    const { p } = envPoint(e, th, 32.6, 0.45);
    m.cap(p, vadd(p, [0, -1.3, 0]), 0.24, 0.2, TOON.linen.shade);
  }
}

function pharaohTorso(m: Sc) {
  const e = FLESH_ENV;
  const rows: [number, number, number][] = [[43.9, 44.7, TOON.gold.base], [42.9, 43.9, TOON.lapis.base], [41.9, 42.9, TOON.gold.hi], [40.9, 41.9, TOON.turquoise.base], [40.0, 40.9, TOON.gold.base]];
  for (const [y0, y1, c] of rows)
    m.region([-9, y0, -8], [9, y1, 7], (x, y, z) => {
      const r = rhoOf(e, x, y, z), o = 1 + (0.6 + (44.7 - y) * 0.25) / havg(e, y);
      return r >= o && r <= o + 0.9 / havg(e, y) && y >= y0 && y < y1;
    }, c, { flags: c === TOON.gold.base || c === TOON.gold.hi ? M : VF.SOLID });
  // scarab pectoral on the sternum
  const z = frontZ(e, 0, 37.6, 0.9);
  m.ell([0, 37.6, z], [1.2, 1.5, 0.5], TOON.lapis.base);
  m.ell([0, 38.6, z + 0.3], [0.55, 0.45, 0.35], TOON.turquoise.hi);
  for (const s of [1, -1]) m.cap([s * 1.0, 37.8, z], [s * 2.4, 38.6, z - 0.3], 0.4, 0.25, TOON.gold.base, { flags: M });
}

function shendyt() {
  const m = sc('coat');
  const L = TOON.linen;
  const hx = (y: number) => lerp(8.4, 7.1, (y - 17.4) / 10.6), hz = 4.9, zc = -1.3;
  m.region([-9, 17.4, -7], [9, 28.0, 5], (x, y, z) => {
    const r = Math.pow(Math.pow(Math.abs(x) / hx(y), 2.4) + Math.pow(Math.abs(z - zc) / hz, 2.4), 1 / 2.4);
    return r >= 1 && r <= 1 + 1.0 / ((hx(y) + hz) / 2);
  }, (x, y, z) => ((Math.floor((Math.atan2(x, -(z - zc)) + 4) * 9) & 1) ? L.base : L.shade));
  m.region([-9, 27.0, -7], [9, 28.4, 5], (x, y, z) => {
    const r = Math.pow(Math.pow(Math.abs(x) / (hx(y) + 0.2), 2.4) + Math.pow(Math.abs(z - zc) / (hz + 0.2), 2.4), 1 / 2.4);
    return r >= 1 && r <= 1.2;
  }, TOON.gold.base, { flags: M });
  m.rbox([0, 22.6, zc + hz + 1.25], [1.6, 4.6, 0.3], 0.2, (x, y) => ((Math.floor(y * S) % 3 === 0) ? TOON.lapis.base : TOON.gold.base), { flags: M });
  shadeRamps(m.m, [L], true);
  return m;
}

// ================================================================== HATS (fit the dome; hat part pivots at J.hat)
function stetson(F: Ramp, band: number, o: { battered?: boolean; gambler?: boolean; studs?: boolean; feather?: number } = {}) {
  const h = sc('hat');
  const B0 = 58.85;
  const lean = (k: number) => (o.battered ? 0.4 * k : 0);
  // brim: cattleman curl at the sides, dipped front/back, torn notch + bullet hole when battered
  const brimY = (x: number, z: number) => B0 + (o.gambler ? 0.7 : 2.6) * Math.pow(Math.abs(x) / 13.6, 3) - 0.8 * Math.pow(Math.max(0, (z + 0.6) / 12.2), 2) - 0.35 * Math.pow(Math.max(0, -(z + 0.6) / 12.2), 2);
  h.region([-14.6, B0 - 1.5, -13.6], [14.6, B0 + 3.6, 12.6], (x, y, z) => {
    const ex = x / 13.6, ez = (z + 0.6) / 12.2;
    let e = ex * ex + ez * ez;
    if (o.battered) {
      const a = Math.atan2(x, z + 0.6);
      e *= 1 + 0.03 * Math.sin(a * 7 + 1) + (Math.abs(a - 0.62) < 0.13 ? 0.18 * (1 - Math.abs(a - 0.62) / 0.13) : 0);
      if (Math.hypot(x + 9.2, z + 6.2) < 0.62) return false; // bullet hole
    }
    if (e > 1) return false;
    const yb = brimY(x, z);
    return y >= yb && y <= yb + 0.82;
  }, (x, y, z) => {
    const e = (x / 13.6) ** 2 + ((z + 0.6) / 12.2) ** 2;
    return e > 0.88 ? F.shade : F.base;
  });
  // crown: pinched cattleman crease (or flat gambler top), a lived-in lean and a dent
  const yTop = o.gambler ? 65.7 : 66.6;
  h.region([-8, B0, -9], [8, yTop + 0.6, 7], (x, y, z) => {
    if (y < B0 + 0.35) return false;
    const k = (y - B0) / (yTop - B0);
    const lx = x - lean(k);
    let rx = lerp(6.75, o.gambler ? 6.3 : 5.45, k);
    const rz = lerp(7.45, o.gambler ? 7.0 : 6.3, k), zc = -0.9;
    if (o.battered && lx > 0) rx -= 0.95 * Math.exp(-(((y - 63.3) / 1.7) ** 2) - ((z + 1.2) / 2.3) ** 2);
    const d = Math.pow(Math.abs(lx) / rx, 2.6) + Math.pow(Math.abs(z - zc) / rz, 2.6);
    if (d > 1) return false;
    let top = yTop;
    if (!o.gambler) {
      top -= 1.5 * Math.exp(-((lx / 1.25) ** 2)) * sstep((z + 6) / 3);
      if (z > 1.5) top -= 1.7 * Math.exp(-(((Math.abs(lx) - 2.7) / 1.05) ** 2)) * sstep((z - 1.5) / 4);
      top -= 0.9 * sstep((z - 4) / 2.5);
    }
    if (y > top) return false;
    const di = Math.pow(Math.abs(lx) / (rx - 1.05), 2.6) + Math.pow(Math.abs(z - zc) / (rz - 1.05), 2.6);
    return !(di < 1 && y < top - 1.05);
  }, F.base);
  // band round the crown base
  h.region([-8, B0 + 0.35, -9], [8, B0 + 1.95, 7], (x, y, z) => {
    const rx = 6.75 - 0.15, rz = 7.45 - 0.15;
    const d = Math.pow(Math.abs(x) / rx, 2.6) + Math.pow(Math.abs(z + 0.9) / rz, 2.6);
    return d > 0.78 && d < 1.12;
  }, band, { mode: 'paint' });
  if (o.studs) {
    for (let a = -2.4; a <= 2.41; a += 0.6) {
      const x = 6.85 * Math.sin(a), z = -0.9 + 7.55 * Math.cos(a);
      stud(h, [x, B0 + 1.15, z], vnorm([Math.sin(a), 0, Math.cos(a)]), 0.48);
    }
  }
  if (o.feather !== undefined) {
    // a barred feather tucked in the band on the left, its blade turned to face front-left
    const pts = spline([[6.3, B0 + 1.1, -1.6], [7.35, B0 + 3.6, -3.3], [8.0, B0 + 6.4, -5.3], [8.05, B0 + 8.3, -6.6]], 6);
    const smp = resample(pts, 0.22);
    smp.forEach((q, k) => {
      const t = k / Math.max(1, smp.length - 1);
      let n = vnorm([1, 0, 0.85]);
      n = vnorm(vsub(n, vmul(q.t, vdot(n, q.t))));
      const w = vnorm(vcross(q.t, n));
      const half = 0.22 + 0.85 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.55);
      h.oell(q.p, [q.t, w, n], [0.3, half, 0.27], (x, y, z) => {
        const off = Math.abs(vdot(vsub([x, y, z], q.p), w));
        if (off < 0.18) return TOON.linen.shade; // quill
        return t > 0.84 ? TOON.white.base : (Math.floor(t * 9) & 1) ? TOON.linen.base : o.feather!;
      });
    });
  }
  if (o.battered) {
    // bullet hole through the front of the crown, scorched rim
    const hole = (x: number, y: number) => Math.hypot(x + 2.9, y - 64.1) < 0.6;
    h.region([-4, 63, 2], [-2, 65.2, 7], (x, y, z) => hole(x, y), 0, { mode: 'carve' });
    h.walls([-4.5, 62.5, 1.5], [-1.5, 65.7, 7], (x, y) => hole(x, y), F.dark);
  }
  shadeRamps(h.m, [F], true);
  return h.m;
}

function sombrero() {
  const straw = ramp(0xe8c47a, 0xc9a25a, 0xf8dc9c, 0x9a7a3a);
  const h = sc('hat');
  const B0 = 58.85;
  h.region([-18.5, B0 - 0.5, -19], [18.5, B0 + 3.4, 18], (x, y, z) => {
    const r = Math.hypot(x, z + 0.6);
    if (r > 18) return false;
    const yb = B0 + (r > 15 ? 2.3 * sstep((r - 15) / 3) : 0);
    return y >= yb && y <= yb + 0.82;
  }, (x, y, z) => {
    const r = Math.hypot(x, z + 0.6);
    return r > 16.9 ? TOON.red.base : (Math.floor(r * 0.75) & 1) ? straw.base : straw.shade;
  });
  h.region([-9, B0, -9.6], [9, 72.8, 8.4], (x, y, z) => {
    const rr = y < 61 ? 8.4 : 8.4 - (y - 61) * 0.62;
    const r = Math.hypot(x, z + 0.6);
    return r <= rr && (r >= rr - 1.1 || y > 71.6) && y < 72.6 - (r / 8.4) * 0.4;
  }, (x, y, z) => ((Math.floor(y * S) + Math.floor((Math.atan2(x, z + 0.6) + 4) * 6)) % 3 === 0 ? straw.shade : straw.base));
  h.region([-9.2, 60.5, -9.8], [9.2, 62.3, 8.6], (x, y, z) => Math.hypot(x, z + 0.6) > 7.35, (x, y, z) => {
    const a = Math.floor((Math.atan2(x, z + 0.6) + 4) * 4);
    return a % 3 === 0 ? TOON.green.base : y < 61.3 ? TOON.red.base : TOON.gold.base;
  }, { mode: 'paint' });
  shadeRamps(h.m, [straw], true);
  return h.m;
}

function tophat() {
  const K = TOON.black;
  const h = sc('hat');
  const B0 = 58.85;
  h.region([-11, B0 - 0.5, -11], [11, B0 + 2, 10], (x, y, z) => {
    const e = (x / 10.6) ** 2 + ((z + 0.6) / 9.8) ** 2;
    if (e > 1) return false;
    const yb = B0 + (Math.abs(x) > 8.2 ? 1.1 * sstep((Math.abs(x) - 8.2) / 2.4) : 0);
    return y >= yb && y <= yb + 0.8;
  }, K.base);
  h.region([-7.6, B0, -8.8], [7.6, 75.4, 7.0], (x, y, z) => {
    const f = y > 70 ? (y - 70) * 0.07 : 0;
    const d = Math.pow(Math.abs(x) / (6.9 + f), 3) + Math.pow(Math.abs(z + 0.85) / (7.0 + f), 3);
    const di = Math.pow(Math.abs(x) / (5.9 + f), 3) + Math.pow(Math.abs(z + 0.85) / (6.0 + f), 3);
    return d <= 1 && (di > 1 || y > 74.4) && y <= 75.3;
  }, (x, y) => (y > 61.2 && y < 63.4 ? TOON.red.base : y > 74.9 ? K.hi : K.base));
  // a playing card tucked in the band
  const cz = 6.15;
  h.rbox([3.9, 64.4, cz], [1.05, 1.55, 0.22], 0.15, TOON.white.base);
  h.ell([3.9, 64.4, cz + 0.2], [0.42, 0.5, 0.2], TOON.red.base);
  shadeRamps(h.m, [K], true);
  return h.m;
}

function nemes() {
  const G = TOON.gold, L = TOON.lapis;
  const h = sc('hat');
  const stripe = (x: number, y: number) => ((Math.floor(y * S / 1.5) & 1) ? L.base : G.base);
  const fl = (x: number, y: number) => ((Math.floor(y * S / 1.5) & 1) ? VF.SOLID : M);
  void fl;
  h.shell([0, 55.6, -0.9], [7.0, 8.45, 7.75], 0.95, stripe, (x, y, z) => y > 50 && !(z > 1.2 && y < 57.6), { p: 2.25 });
  h.region([-7, 57.4, 2], [7, 58.5, 7.5], (x, y, z) => Math.pow(Math.abs(x) / 7.0, 2.25) + Math.pow(Math.abs(y - 55.6) / 8.45, 2.25) + Math.pow(Math.abs(z + 0.9) / 7.75, 2.25) <= 1 && z > 1.2, G.hi, { mode: 'paint', flags: M });
  for (const s of [1, -1]) h.rbox([s * 7.5, 44.6, 0], [1.2, 6.3, 0.9], 0.4, stripe);
  h.region([-3.6, 42.6, -9.4], [3.6, 51, -6.6], (x, y, z) => Math.abs(x) < 1.6 + (y - 42.6) * 0.25 && z < -7.0 && z > -8.6 && y < 50.6, stripe);
  // uraeus cobra rearing on the forehead, ruby eyes
  h.cap([0, 57.8, 6.5], [0, 60.6, 7.4], 0.55, 0.42, G.base, { flags: M });
  h.ell([0, 60.9, 7.5], [0.95, 1.0, 0.45], G.hi, { flags: M });
  for (const s of [1, -1]) h.ell([s * 0.35, 61.1, 7.95], [0.18, 0.18, 0.18], TOON.red.hi, { flags: M });
  shadeRamps(h.m, [G, L], true);
  return h.m;
}

function hatDuck() {
  const yel = ramp(0xffd23a, 0xe8a91c, 0xffeb8a, 0xb07a10);
  const org = ramp(0xff8a2a, 0xd8661a, 0xffac5a, 0x9a4410);
  const h = sc('hat');
  h.ell([0, 63.4, -1.0], [6.6, 3.7, 7.6], yel.base, { p: 2.2 }); // body on the dome
  h.ell([0, 69.5, 2.4], [3.7, 3.7, 3.6], yel.base); // head
  h.cap([0, 64.4, -6.6], [0, 67.0, -9.2], 1.7, 0.6, yel.base); // tail flick
  for (const s of [1, -1]) h.ell([s * 6.0, 63.9, -1.4], [1.0, 2.4, 4.1], yel.shade); // wings
  h.ell([0, 68.5, 6.4], [2.2, 0.85, 2.2], org.base); // beak
  h.ell([0, 67.7, 6.0], [1.8, 0.45, 1.8], org.shade);
  for (const s of [1, -1]) {
    h.ell([s * 2.35, 70.4, 4.75], [0.78, 0.78, 0.6], 0x14100c, { flags: M }); // glossy toy eyes
    h.ell([s * 2.35 - 0.3, 70.75, 5.25], [0.22, 0.22, 0.2], 0xffffff);
  }
  shadeRamps(h.m, [yel, org], true);
  return h.m;
}

function buildHat(id: HatId, o: OutfitId) {
  switch (id) {
    case 'duck':
      return hatDuck();
    case 'sombrero':
      return sombrero();
    case 'nemes':
      return nemes();
    case 'tophat':
      return tophat();
    case 'bandit':
      return stetson(ramp(0x34302e, 0x242120, 0x4a4542, 0x141212), 0xb8bcc4, { gambler: true, studs: true, feather: TOON.red.base });
    case 'wig':
      return frogWigHat(54); // Mama Frog's fabulous wig
    default:
      if (o === 'sheriff') return stetson(ramp(0x5a4a3c, 0x45382c, 0x726050, 0x2c2218), TOON.black.base);
      return stetson(TOON.hat, 0x2a201c, { battered: true, studs: true, feather: 0x3a2a20 });
  }
}
const HAT_TOP: Record<HatId, number> = { stetson: 67.3, duck: 73.3, sombrero: 72.8, nemes: 64.6, tophat: 75.5, bandit: 66.2, wig: FROG_WIG_TOP };

// ================================================================== OUTLAW MASK (cloth tied over the lower face)
/** the cloth wraps the jaw like a loose cylinder: rows [y, half width, half depth, centre z] (head frame) */
const MASK_ENV: Env = [
  [43.6, 5.0, 3.9, 3.3],
  [45.0, 6.0, 5.05, 2.05],
  [46.6, 6.3, 5.73, 1.12],
  [48.0, 6.15, 6.8, -0.25],
  [49.4, 6.1, 7.03, -0.53],
  [51.2, 6.2, 7.03, -0.68],
];
const MASK_T = 0.8;
/** top hem: just under the nose cavity at the front, rising over the cheeks to the knot at the back */
const maskTop = (c: number) => 50.9 - 1.55 * Math.pow((c + 1) / 2, 1.6);
/** bottom edge: under the chin at the front (the drape carries on below), a narrow band at the back */
const maskBot = (c: number) => 48.6 - 4.6 * Math.pow((c + 1) / 2, 0.7);
const MASK_LOOK: Record<OutfitId, { r: Ramp; print: number; dim: number }> = {
  punk: { r: ramp(0x7c2622, 0x5c1a17, 0x9c3c33, 0x380f0c), print: 0xc08a76, dim: 0x8e4a3e }, // oxblood, faded rose paisley
  bare: { r: TOON.red, print: 0xd8b8a0, dim: TOON.red.hi },
  duster: { r: TOON.red, print: 0xd8b8a0, dim: TOON.red.hi },
  vest: { r: TOON.red, print: 0xd8b8a0, dim: TOON.red.hi },
  poncho: { r: TOON.turquoise, print: 0xe6dcc4, dim: TOON.turquoise.hi },
  sheriff: { r: TOON.black, print: 0x8a8580, dim: 0x58524e },
  pharaoh: { r: TOON.lapis, print: TOON.gold.base, dim: TOON.lapis.hi },
};

/** where the head-side band ends; below it the chin cloth (riding the jaw) carries on, tucked under it */
const headBot = (c: number) => 48.6 - 3.1 * Math.pow((c + 1) / 2, 0.8);
/** the chin cloth wraps front and sides of the jaw (c > -0.78), from under the jawline up under the head band */
const jawBot = (c: number) => lerp(44.6, 43.9, (c + 0.78) / 1.78);
const jawTop = (c: number) => lerp(49.6, 48.8, (c + 0.78) / 1.78);

/**
 * An outlaw's cloth pulled up over the jaw and teeth, knotted behind the skull.
 * `head`: the band over the upper teeth, cheeks and the back of the skull + the knot (a `mask` part, child of head).
 * `jaw`: the chin cloth + the frayed drape, merged into the `jaw` part so it follows the jaw (talking, laughing)
 * and the bone can never poke out; it tucks under the head band, so an open jaw only parts the cloth in a dark fold.
 */
function outlawMask(o: OutfitId) {
  const { r: R, print, dim } = MASK_LOOK[o] ?? MASK_LOOK.punk;
  const mh = sc('mask'), mj = sc('jaw_cloth');
  const e = MASK_ENV;
  const cOf = (x: number, y: number, z: number) => -Math.cos(thetaOf(e, x, y, z)); // 1 front, -1 back
  // faded paisley: teardrop dots on a staggered lattice (deliberate, not noise)
  const printAt = (x: number, y: number, z: number) => {
    const i = Math.floor(x * S), j = Math.floor(y * S), l = Math.floor(z * S);
    const h = i + l + (Math.floor(j / 4) & 1) * 3;
    const jm = ((j % 4) + 4) % 4, hm = ((h % 6) + 6) % 6;
    if (jm === 0 && hm === 0) return print;
    if (jm === 1 && hm === 1) return dim;
    if (jm === 2 && hm === 3) return dim;
    return null;
  };
  const cloth = (x: number, y: number, z: number) => {
    const th = Math.abs(thetaOf(e, x, y, z)), c = -Math.cos(th);
    if (Math.abs(c) < 0.85 && ((((y - 44.2 + th * 1.35) / 1.55) % 1) + 1) % 1 < 0.17) return R.shade; // tension creases toward the knot
    return printAt(x, y, z) ?? R.base;
  };
  // ---- head band: over the upper teeth, under the nose, round the cheeks to the back of the skull
  mh.region([-7.5, 45.2, -9], [7.5, 51.6, 8.5], (x, y, z) => {
    const rr = rhoOf(e, x, y, z);
    if (rr < 1 || rr > 1 + MASK_T / havg(e, y)) return false;
    const c = cOf(x, y, z);
    return y <= maskTop(c) && y >= headBot(c);
  }, (x, y, z) => (maskTop(cOf(x, y, z)) - y < 0.5 ? R.hi : cloth(x, y, z)));
  // rolled hem standing proud just under the nose, and a soft roll along the lower edge where it overlaps the chin cloth
  mh.region([-7, 44.8, -9], [7, 51.4, 8.5], (x, y, z) => {
    const rr = rhoOf(e, x, y, z), c = cOf(x, y, z);
    if (rr < 1 + MASK_T / havg(e, y) || rr > 1 + (MASK_T + 0.45) / havg(e, y)) return false;
    const t = maskTop(c), b = headBot(c);
    return (y <= t && y > t - 0.55) || (c > -0.6 && y >= b && y < b + 0.6);
  }, (x, y, z) => (y > 48 ? R.hi : R.shade));
  // raised folds where the cloth is pulled taut over the cheeks toward the knot
  for (const s of [1, -1])
    for (const [y0, y1] of [[49.6, 47.4], [50.1, 48.3]] as [number, number][]) {
      const pts: V3[] = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, th = s * lerp(0.95, 2.3, t), y = lerp(y0, y1, t);
        const c = -Math.cos(th);
        if (y > maskTop(c) - 0.3 || y < headBot(c) + 0.3) continue;
        pts.push(envPoint(e, th, y, MASK_T - 0.1).p);
      }
      if (pts.length > 1) mh.path(pts, (t) => 0.36 * Math.sin(Math.PI * clamp(t * 1.1, 0, 1)) + 0.12, R.shade);
    }
  // ---- chin cloth (on the jaw): outer layer below the head band, tucked one layer inside it above
  mj.region([-7.5, 43.4, -5], [7.5, 49.8, 8.5], (x, y, z) => {
    const c = cOf(x, y, z);
    if (c < -0.78 || y < jawBot(c) || y > jawTop(c)) return false;
    const rr = rhoOf(e, x, y, z), h = havg(e, y);
    return y > headBot(c) - 0.15 ? rr >= 1 - 0.75 / h && rr < 1 : rr >= 1 && rr <= 1 + MASK_T / h;
  }, cloth);
  // the drape hanging in front of the throat: a frayed triangle with soft folds
  const drapeZ = (x: number, v: number) => 7.15 - v * 0.75 - 0.05 * x * x + 0.32 * Math.sin(x * 1.9 + v * 2) * (0.3 + v);
  const drapeW = (v: number) => 4.9 * (1 - Math.pow(v, 1.3));
  const tipX = (v: number) => 0.35 * v;
  mj.region([-5.4, 40.4, 3.5], [5.4, 44.7, 8.6], (x, y, z) => {
    const v = (44.55 - y) / 3.75;
    if (v < 0 || v > 1) return false;
    const w = drapeW(v) * (1 + 0.06 * Math.sin(y * 7.3));
    if (Math.abs(x - tipX(v)) > w) return false;
    return Math.abs(z - drapeZ(x, v)) < 0.42;
  }, (x, y, z) => {
    const v = (44.55 - y) / 3.75, w = drapeW(v);
    if (w - Math.abs(x - tipX(v)) < 0.55) return print; // faded border
    if (Math.sin(x * 1.9 + v * 2) < -0.55 && v > 0.2) return R.shade; // fold valleys
    return printAt(x, y, z) ?? R.base;
  });
  // fraying: loose threads off the drape edges and the bottom of the chin cloth
  for (let k = 1; k <= 9; k++) {
    const v = k / 10;
    for (const s of [1, -1]) {
      if ((k + (s > 0 ? 0 : 1)) % 2) continue;
      const y = 44.55 - v * 3.75, x = tipX(v) + s * drapeW(v);
      const z = drapeZ(x, v);
      mj.cap([x, y, z], [x + s * 0.15, y - 0.6 - 0.35 * (k % 3), z - 0.1], 0.22, 0.16, k % 3 ? R.shade : dim);
    }
  }
  for (const s of [1, -1])
    for (const th of [1.45, 1.8, 2.15]) {
      const c = -Math.cos(th), y = jawBot(c) + 0.1;
      const { p } = envPoint(e, s * th, y, MASK_T * 0.5);
      mj.cap(p, [p[0], p[1] - 0.7, p[2]], 0.22, 0.16, R.shade);
    }
  // ---- the knot behind the skull, with two short tails (the long ends flutter as engine cloth from bandana_anchor)
  mh.ell([0.45, 50.05, -8.25], [1.25, 1.0, 0.95], R.shade);
  mh.ell([-0.65, 50.3, -8.0], [0.85, 0.78, 0.75], R.base);
  mh.ell([1.55, 50.3, -8.0], [0.85, 0.78, 0.75], R.base);
  mh.region([-0.2, 49.2, -9.4], [1.1, 51.0, -8.6], (x, y, z) => Math.abs(x - 0.45) < 0.22 && z < -8.9, R.dark, { mode: 'paint' });
  for (const [pts, w0] of [
    [[[0.1, 49.4, -8.6], [-0.55, 48.0, -9.0], [-0.75, 46.9, -9.1]], 0.78],
    [[[0.9, 49.4, -8.6], [1.65, 47.85, -9.05], [2.05, 46.5, -9.15]], 0.72],
  ] as [V3[], number][]) {
    mh.sweep(pts, (t) => [w0 - 0.3 * t, 0.42, 0.3], (x, y) => (y < pts[2][1] + 0.5 ? dim : R.base), 0.18);
    const end = pts[2];
    for (const dx of [-0.35, 0.3]) mh.cap([end[0] + dx, end[1], end[2]], [end[0] + dx * 1.3, end[1] - 0.55, end[2] - 0.05], 0.18, 0.14, R.shade);
  }
  shadeRamps(mh.m, [R], true);
  shadeRamps(mj.m, [R], true);
  return { head: mh.m, jaw: mj.m, R };
}

// ================================================================== THE CIGARETTE (clamped in the bare teeth on the rotted side)
/** where the cigarette sits in the right corner of the mouth (bare teeth), and its glowing tip (design units, head family) */
const CIG_A: V3 = [-1.6, 47.3, 5.2];
const CIG_B: V3 = [-4.9, 45.4, 13.0];
/** a hand-rolled smoke clamped in the teeth: tan filter, white paper, a grey ash collar and a glowing ember tip
 *  (rides the jaw; with the mask up it pokes out through a burnt hole in the cloth) */
function cigarette() {
  const m = sc('cig');
  const d = vnorm(vsub(CIG_B, CIG_A)), L = vlen(vsub(CIG_B, CIG_A));
  const tAt = (x: number, y: number, z: number) => vdot(vsub([x, y, z], CIG_A), d) / L;
  m.cap(CIG_A, CIG_B, 0.5, 0.48, (x, y, z) => {
    const t = tAt(x, y, z);
    if (t < 0.3) return (Math.floor((x + y * 2 + z) * S) & 3) === 0 ? 0xb98445 : 0xd9a35f; // the cork filter, flecked
    if (t > 0.93) return 0x8e8a84; // ash
    if (Math.abs(t - 0.31) < 0.025) return 0xc9a24a; // the gold band at the filter
    return y > CIG_A[1] + (CIG_B[1] - CIG_A[1]) * t ? 0xfbf8f0 : 0xe4ded2;
  });
  m.ell(vadd(CIG_B, vmul(d, 0.25)), [0.5, 0.5, 0.5], (x, y, z) => (tAt(x, y, z) > 1.05 ? 0xffd07a : 0xff6a1f), { flags: VF.GLOW });
  return m.m;
}
/** a burnt hole in the mask cloth where the cigarette pokes through: cut round it, a scorched, singed rim */
function burnHole(models: VoxelModel[]) {
  const d = vnorm(vsub(CIG_B, CIG_A)), L = vlen(vsub(CIG_B, CIG_A));
  const dist = (p: V3) => {
    const t = clamp(vdot(vsub(p, CIG_A), d) / L, 0, 1);
    return vlen(vsub(p, vadd(CIG_A, vmul(d, t * L))));
  };
  const cloth = new Set([...Object.values(MASK_LOOK).flatMap((k) => [k.r.base, k.r.shade, k.r.hi, k.r.dark, k.print, k.dim]), TOON.linen.base, TOON.linen.hi].map((c) => c & 0xffffff));
  for (const m of models) {
    const del: V3[] = [], scorch: [number, number, number, number][] = [];
    m.forEach((i, j, l, c, f) => {
      if (!cloth.has(c & 0xffffff)) return;
      const p: V3 = [cen(i), cen(j), cen(l)];
      const r = dist(p) + 0.12 * Math.sin(p[0] * 7 + p[1] * 5);
      if (r < 0.62) del.push([i, j, l]);
      else if (r < 1.0) scorch.push([i, j, l, r < 0.8 ? 0x1c120e : 0x4a2a1e]);
    });
    for (const [i, j, l] of del) m.del(i, j, l);
    for (const [i, j, l, c] of scorch) m.set(i, j, l, c);
  }
}

// ================================================================== THE BEAR-TRAP JAW (forged iron where his mouth and lower jaw were)
// Two rusted iron jaw arcs with big interlocking teeth, hinged at the corners of the mouth: the upper arc is
// bolted into the skull and the cheekbones (the living skin of the left cheek stitched down to it), the lower
// arc is the rig's `jaw` part and swings on the hinge axis. Leaf springs under the hinges, rivets, a ring and
// a short chain under the chin. Pixel-art iron: pitting, rust patches and rust runs, bright worn tooth tips.
const IRON = ramp(0x8f8a83, 0x67625c, 0xcdc6ba, 0x3c3833);
const IRON_EDGE = 0xf4efe4;
const RUST = { base: 0x8a4a2a, dark: 0x45230f, hi: 0xa8653a, run: 0x96512e };
/** the hinge axis of the trap (design units, head family): the lower jaw swings round it */
const J_TRAP: V3 = [0, 47.0, 1.0];
/** the jaw arcs: half-ellipses round the mouth (A wide, B deep from the hinge line zc), band T thick; the upper
 *  band's height, the lower band's, the tooth height H and pitch P along the arc */
const TR = { A: 6.4, B: 8.0, zc: 1.0, T: 1.2, upTop: 49.35, upBot: 48.1, loTop: 45.9, loBot: 44.6, H: 1.75, P: 4.2 };
const trapE = (x: number, z: number) => Math.hypot(x / TR.A, (z - TR.zc) / TR.B);
const trapPhi = (x: number, z: number) => Math.atan2(x / TR.A, (z - TR.zc) / TR.B);
const trapU = (x: number, z: number) => (trapPhi(x, z) * (TR.A + TR.B)) / 2;
const TRAP_IN = 1 - TR.T / ((TR.A + TR.B) / 2);
/** a tooth at arc position u, h below (upper) / above (lower) the band edge; `ph` offsets the rows so they interlock */
function trapTooth(x: number, z: number, h: number, ph: number) {
  if (h < 0 || h > TR.H || Math.abs(trapPhi(x, z)) > 1.32) return false;
  const u = trapU(x, z) / TR.P - ph;
  const w = 0.44 * (1 - h / TR.H) + 0.05;
  const d = Math.abs(u - Math.round(u));
  // a small barb on one flank of each tooth: the serration
  return d < w;
}
/** forged iron, pixel-art: pitting, worn bright edges (k: 0..1 wear) */
function ironCol(x: number, y: number, z: number, k: number) {
  const h = vhash(Math.floor(x * S), Math.floor(y * S), Math.floor(z * S));
  if (k > 0.7) return IRON_EDGE;
  if (k > 0.35) return IRON.hi;
  if (h < 0.07) return IRON.dark;
  return h > 0.86 ? IRON.shade : IRON.base;
}
/** rust over the iron (matte): blotches, and runs streaking down the band from the rivets */
function rustCol(x: number, y: number, z: number): number | null {
  // polished iron: only a faint warm patina in the deepest corners
  const root = Math.abs(y - TR.upBot) < 0.25 || Math.abs(y - TR.loTop) < 0.25;
  return root && vhash(Math.floor(x * S), Math.floor(y * S), Math.floor(z * S)) < 0.25 ? RUST.hi : null;
}
/** a domed iron rivet at p (n outward) */
function rivet(m: Sc, p: V3, n: V3, r = 0.42) {
  const c = vadd(p, vmul(n, r * 0.2));
  m.ell(c, [r, r, r], (x, y) => (y > c[1] + r * 0.25 ? IRON.hi : y < c[1] - r * 0.3 ? IRON.dark : IRON.shade), { flags: M });
}
/** a point on the arcs' outer face at arc angle phi, height y (and its outward normal) */
function trapPt(phi: number, y: number, out = 0): { p: V3; n: V3 } {
  const n = vnorm([Math.sin(phi) / TR.A, 0, Math.cos(phi) / TR.B]);
  return { p: [TR.A * Math.sin(phi) + n[0] * out, y, TR.zc + TR.B * Math.cos(phi) + n[2] * out], n };
}
/**
 * Rebuild the mouth as the bear trap: carves the lips, teeth and lower cheeks out of the head, forges the upper
 * jaw into it (band, teeth, hinges, springs, cheek plates, rivets, stitches) and returns the lower jaw (the `jaw` part).
 */
function bearTrap(head: VoxelModel): VoxelModel {
  const hs = sc('head');
  hs.m = head;
  const { A, B, zc } = TR;
  // ---- clear the old mouth: lips, teeth and the lower cheeks round the trap (the hinges sit in the cheeks)
  hs.region([-7.2, 41, zc - 0.7], [7.2, TR.upTop + 0.1, 9.5], (x, y, z) => trapE(x, z) < 1.1 || (y < TR.upBot - 0.05 && Math.abs(x) < 6.7), 0, { mode: 'carve' });
  // ---- the mouth's dark inside, between the teeth and when the trap springs open
  hs.region([-A, 45.9, zc - 0.3], [A, TR.upTop, zc + B], (x, y, z) => trapE(x, z) < TRAP_IN - 0.03 && y > 46.25 && y < 48.7, SOCK.void);
  hs.region([-A, 48.7, zc - 0.3], [A, TR.upTop, zc + B], (x, y, z) => trapE(x, z) < TRAP_IN + 0.02 && y >= 48.7 && y <= TR.upTop, (x, y, z) => ironCol(x, y, z, 0), { flags: M });
  // ---- the upper jaw: the forged band and its teeth hanging down
  const lo: V3 = [-A - 0.3, TR.upBot - TR.H - 0.1, zc - 0.5], hi: V3 = [A + 0.3, TR.upTop + 0.05, zc + B + 0.3];
  const upper = (x: number, y: number, z: number) => {
    const e = trapE(x, z);
    if (z < zc - 0.3 || e > 1 || e < TRAP_IN) return false;
    return y >= TR.upBot ? y <= TR.upTop : trapTooth(x, z, TR.upBot - y, 0.5);
  };
  hs.region(lo, hi, upper, (x, y, z) => ironCol(x, y, z, y < TR.upBot ? 0.45 + (0.55 * (TR.upBot - y)) / TR.H : y > TR.upTop - 0.3 || (y < TR.upBot + 0.25 && trapE(x, z) > 0.97) ? 0.8 : 0), { flags: M });
  hs.region(lo, hi, (x, y, z) => upper(x, y, z) && y > TR.upBot - 0.4, rustCol, { mode: 'paint', flags: VF.SOLID });
  // rivets along the band, bolting it into the skull
  for (const phi of [-1.1, -0.55, 0, 0.55, 1.1]) {
    const { p, n } = trapPt(phi, 48.72, 0.05);
    rivet(hs, p, n, 0.5);
  }
  for (const s of [1, -1]) {
    // hinge barrel on the corner of the mouth, its pin head on the outside
    hs.cap([s * (A - 0.6), J_TRAP[1], zc], [s * (A + 0.8), J_TRAP[1], zc], 1.0, 1.0, (x, y, z) => ironCol(x, y, z, y > J_TRAP[1] + 0.6 ? 0.8 : 0), { flags: M });
    rivet(hs, [s * (A + 0.85), J_TRAP[1], zc], [s, 0, 0], 0.62);
    // the cheek plate the upper jaw hangs from, bolted into the cheekbone (bare bone on the right)
    // the cheek plate the upper jaw hangs from, reaching back to the cheekbone (bare bone on the right)
    hs.rbox([s * (A - 0.35), 49.6, zc + 0.6], [0.36, 1.35, 1.5], 0.2, (x, y, z) => ironCol(x, y, z, y > 50.7 ? 0.8 : 0), { flags: M });
    hs.cap([s * (A - 0.35), 50.4, zc - 0.4], [s * 5.6, 51.2, zc + 1.6], 0.45, 0.4, (x, y, z) => ironCol(x, y, z, 0), { flags: M }); // strap into the cheekbone
    for (const [y, z] of [[50.4, zc - 0.1], [48.9, zc + 1.4]]) rivet(hs, [s * (A + 0.05), y, z], [s, 0, 0], 0.5);
    rivet(hs, [s * 5.75, 51.25, zc + 1.7], [s * 0.6, 0.2, 0.75], 0.42);
    // the leaf spring: a broad steel band curling from under the hinge back along the jaw line toward the ear
    hs.sweep([[s * (A + 0.4), 46.3, zc + 0.5], [s * (A + 1.05), 45.4, zc - 1.4], [s * (A + 1.2), 45.9, zc - 3.2], [s * (A + 0.75), 47.4, zc - 4.4]], (t) => [0.32, 0.62 - 0.12 * t, 0.5], (x, y, z) => (y > 46.2 + (z < zc - 2 ? 0.8 : 0) ? IRON_EDGE : IRON.shade), 0.2, { flags: M });
    rivet(hs, [s * (A + 0.95), 47.45, zc - 4.45], [s, 0, -0.3], 0.44);
  }
  // the living left cheek stitched down to the iron with black thread
  for (const phi of [0.3, 0.55, 0.8, 1.05, 1.3]) {
    const a = trapPt(phi, TR.upTop + 0.85, 0.15), b = trapPt(phi, TR.upTop - 0.35, 0.2);
    stitch(hs, a.p, b.p, 0.2);
  }
  // ---- the lower jaw: band, teeth up (offset half a tooth: they interlock), hinge knuckles, the chin plate
  const jw = sc('jaw');
  const jlo: V3 = [-A - 0.3, 43.6, zc - 0.5], jhi: V3 = [A + 0.3, TR.loTop + TR.H + 0.1, zc + B + 0.3];
  const lower = (x: number, y: number, z: number) => {
    const e = trapE(x, z);
    if (z < zc - 0.3 || e > 1) return false;
    if (e >= TRAP_IN) return y >= TR.loBot ? y <= TR.loTop || trapTooth(x, z, y - TR.loTop, 0) : y >= 43.9 && z > zc + 1.2;
    // the mouth's floor (dark) over the chin plate (iron)
    return y >= 43.9 && y <= TR.loBot + 0.5 && z > zc + 0.2;
  };
  jw.region(jlo, jhi, lower, (x, y, z) => {
    const e = trapE(x, z);
    if (e < TRAP_IN && y > TR.loBot) return SOCK.void;
    return ironCol(x, y, z, y > TR.loTop ? 0.45 + (0.55 * (y - TR.loTop)) / TR.H : y < 44.15 || (y > TR.loTop - 0.25 && e > 0.97) ? 0.8 : 0);
  }, { flags: M });
  jw.region(jlo, jhi, (x, y, z) => lower(x, y, z) && trapE(x, z) >= TRAP_IN && y < TR.loTop + 0.4, rustCol, { mode: 'paint', flags: VF.SOLID });
  for (const phi of [-0.8, 0, 0.8]) {
    const { p, n } = trapPt(phi, 45.25, 0.05);
    rivet(jw, p, n, 0.48);
  }
  for (const s of [1, -1]) jw.cap([s * (A - 1.5), J_TRAP[1], zc], [s * (A - 0.65), J_TRAP[1], zc], 0.85, 0.85, (x, y) => (y > J_TRAP[1] + 0.5 ? IRON.hi : IRON.shade), { flags: M }); // hinge knuckles
  // a ring under the chin and a short length of chain hanging from it
  const rc: V3 = [0, 43.4, zc + B - 0.8];
  jw.region(vsub(rc, [0.5, 1, 1]), vadd(rc, [0.5, 1, 1]), (x, y, z) => Math.abs(x) < 0.3 && Math.abs(Math.hypot(y - rc[1], z - rc[2]) - 0.62) < 0.24, (x, y) => (y > rc[1] ? IRON.hi : IRON.shade), { flags: M });
  chain(jw, [[0, 42.8, rc[2]], [0.15, 41.4, rc[2] + 0.1], [0.05, 40.0, rc[2] - 0.05]], 1.4, IRON);
  return jw.m;
}

// ================================================================== THE SCORPION HEAD (Serket's curse took his face)
// A skeletal scorpion head: a broad, flattened carapace of bleached bone and amber chitin (it fills the hat), a
// jutting anterior plate with a median notch, granular keels, an ocular ridge carrying two glossy median eyes
// under the round shades (the right one burns Serket green), lateral eye beads at the front corners, and two
// big chelicerae below, clamped by the iron bear trap that is his mouth. The rocker mane falls from under the hat.
/** the median eyes' pivots and the keels over them (head family, design units) */
const J_EYE: V3 = [3.2, 54.0, 5.75];
const J_BROW: V3 = [3.2, 55.7, 6.0];
/** bleached bone at the front and sides, amber chitin plates over the crown and the back, darker seams */
function carapaceCol(x: number, y: number, z: number) {
  const seam = Math.abs(((z + 20) % 2.7) - 1.35) < 0.18 && z < 1.5;
  if (seam) return BN.shade;
  if (z < 1.5 && Math.abs(x) < 4.2 && y > 57) return (Math.floor((z + 20) / 2.7) & 1) ? CHI.base : CHI.shade;
  return BN.base;
}
function scorpionHead(hair: boolean): { head: VoxelModel; brow_l: VoxelModel; brow_r: VoxelModel } {
  const hs = sc('head');
  // the prosoma dome, flattened on top
  hs.ell([0, 55.4, -0.8], [6.35, 7.0, 7.3], carapaceCol, { p: 2.6 });
  hs.region([-8, 62.3, -9], [8, 64, 8], () => true, 0, { mode: 'carve' });
  // the anterior plate jutting over the mouth, with the median notch in its front margin
  hs.ell([0, 52.9, 3.4], [5.0, 2.9, 4.55], carapaceCol, { p: 2.6 });
  hs.ell([0, 52.3, 7.75], [0.75, 1.1, 1.1], 0, { mode: 'carve' });
  // the ocular ridge across the front, and the sockets the median eyes sit in
  hs.ell([0, 54.5, 4.4], [5.1, 1.75, 2.0], BN.hi, { p: 2.4 });
  for (const s of [1, -1]) hs.ell([s * J_EYE[0], J_EYE[1], J_EYE[2]], [1.75, 1.65, 1.4], 0, { mode: 'carve' });
  hs.walls([-5.5, 51.6, 3.6], [5.5, 56.4, 7.6], (x, y, z) => ((Math.abs(x) - J_EYE[0]) / 1.75) ** 2 + ((y - J_EYE[1]) / 1.65) ** 2 + ((z - J_EYE[2]) / 1.4) ** 2 <= 1, BN.shade);
  // keels: lateral keels sweeping back over the sides, a median keel up the crown; granular
  for (const s of [1, -1]) {
    hs.path([[s * 4.7, 54.4, 5.0], [s * 5.7, 56.2, 1.9], [s * 6.0, 57.7, -1.7], [s * 5.5, 58.5, -5.0]], () => 0.5, BN.hi);
    hs.path([[s * 4.9, 51.6, 5.2], [s * 6.0, 52.6, 1.6], [s * 6.3, 53.6, -2.4]], () => 0.42, BN.hi);
  }
  hs.path([[0, 56.2, 5.3], [0, 59.3, 3.1], [0, 61.6, -1.0]], () => 0.45, BN.hi);

  // lateral eyes: a cluster of three glossy beads at each front corner
  for (const s of [1, -1])
    for (const [dx, dy, dz, r] of [[0, 0, 0, 0.44], [0.55, -0.4, -0.35, 0.34], [-0.15, -0.6, -0.55, 0.3]] as [number, number, number, number][]) {
      const c: V3 = [s * (4.75 + dx), 53.05 + dy, 5.35 + dz];
      hs.ell(c, [r, r, r], (x, y) => (y > c[1] + r * 0.3 && x * s < c[0] * s ? 0xc8d8d0 : 0x0e1013), { flags: M });
    }
  // the underside and the neck plug where it meets the spine
  hs.ell([0, 49.4, -1.6], [3.8, 3.0, 3.5], BN.shade);
  hs.cap([0, 47.9, -2.4], [0, 46.2, -2.3], 1.15, 1.0, BN.shade);
  if (hair) hairCap(hs);
  shadeRamps(hs.m, [BN, CHI, HAIR], true);
  // small chitin keels over each median eye (expressions tilt them)
  const br = sc('brow');
  // heavy, low brow plates: a cool gunslinger squint (the inner ends a touch lower)
  for (const s of [1, -1]) br.sweep([[s * 5.05, 56.05, 4.9], [s * 3.4, 56.15, 6.45], [s * 1.6, 55.65, 6.55]], (t) => [0.62, 0.5 - 0.06 * t, 0.62], (x, y) => (y > 56.2 ? CHI.hi : CHI.base), 0.15);
  const brow_l = splitOff(br, 'brow_l', (x) => x > 0);
  const brow_r = splitOff(br, 'brow_r', (x) => x < 0);
  return { head: hs.m, brow_l, brow_r };
}
/** a median eye: a glossy black dome with a catch-light (left), or Serket's green burning in it (right) */
function scorpEye(s: number, v: EyeVar) {
  // a clear glossy eye: off-white ball, a big iris (warm amber; the right one Serket green, softly lit), a dark pupil
  // and a catch-light, under a heavy upper lid of bone (the cocky squint; expressions move the lids)
  const m = new VoxelModel(s > 0 ? 'eye_l' : 'eye_r');
  const c: V3 = [s * J_EYE[0], J_EYE[1], J_EYE[2]];
  const R = 1.5;
  const lidTop = v === 'wide' ? 1.1 : v === 'intense' ? 0.12 : v === 'shut' || v === 'dead' ? -2 : 0.42;
  const lidBot = v === 'intense' ? -0.95 : -1.25;
  const iris = v === 'dead' ? 0x8a8f8c : s < 0 ? 0x5fd03a : 0xd8902c, irisSh = s < 0 ? 0x2f7a1e : 0x9a5a1a;
  const i0 = Math.floor((c[0] - R) * S) - 1, i1 = Math.ceil((c[0] + R) * S) + 1;
  const j0 = Math.floor((c[1] - R) * S) - 1, j1 = Math.ceil((c[1] + R) * S) + 1;
  const l0 = Math.floor((c[2] - R) * S) - 1, l1 = Math.ceil((c[2] + R) * S) + 1;
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) {
      let front = -1e9;
      for (let l = l0; l <= l1; l++) {
        const x = cen(i) - c[0], y = cen(j) - c[1], z = cen(l) - c[2];
        if (x * x + y * y + z * z > R * R) continue;
        front = l;
        const lid = y > lidTop || y < lidBot;
        m.set(i, j, l, lid ? (y > 0 ? BN.hi : BN.shade) : 0xece6da, lid ? VF.SOLID : M);
      }
      if (front < -1e8) continue;
      const x = cen(i) - c[0], y = cen(j) - c[1];
      if (y > lidTop || y < lidBot) continue;
      const d = Math.hypot(x + s * 0.1, y + 0.1);
      const glint = Math.abs(x - s * -0.45) < 0.34 && Math.abs(y - 0.25) < 0.34 && v !== 'dead' && v !== 'dim';
      if (glint) m.set(i, j, front, 0xffffff, VF.EMISSIVE);
      else if (d < 0.42 && v !== 'dead') m.set(i, j, front, 0x0b0c0e, M);
      else if (d < 1.02) m.set(i, j, front, y > 0.2 ? irisSh : iris, s < 0 && v !== 'dead' ? VF.EMISSIVE : M);
    }
  return m;
}
/** the chelicerae: two big jaws of bone under the anterior plate, their fingers curling down in front of the iron
 *  trap, bound to it by riveted iron rings */
function chelicerae(hs: Sc) {
  for (const s of [1, -1]) {
    const a: V3 = [s * 2.45, 50.7, 4.4], b: V3 = [s * 2.95, 49.9, 10.4];
    hs.cap(a, b, 1.95, 1.55, (x, y) => (y > 50.2 ? CHI.base : CHI.shade));
    hs.path([vadd(a, [0, 1.75, 0.6]), vadd(b, [0, 1.35, 0])], () => 0.4, BN.hi); // a keel along the top
    // the fixed finger curling down and in, teeth on its inner edge
    const f: V3[] = [b, [s * 2.85, 48.8, 12.6], [s * 1.6, 46.4, 13.4]];
    hs.path(spline(f, 6), (t) => lerp(1.35, 0.22, t), (x, y) => (y < 47.6 ? BN.hi : BN.base));
    for (const t of [0.35, 0.6]) {
      const p: V3 = [lerp(f[1][0], f[2][0], t), lerp(f[1][1], f[2][1], t), lerp(f[1][2], f[2][2], t) - 0.45];
      hs.cap(p, vadd(p, [-s * 0.35, 0, -0.55]), 0.24, 0.07, BN.hi);
    }
    // the iron ring clamping the trap to the chelicera, riveted
    const rc = vadd(a, vmul(vsub(b, a), 0.62)), dd = vnorm(vsub(b, a));
    hs.region(vsub(rc, [2.2, 2.2, 2.2]), vadd(rc, [2.2, 2.2, 2.2]), (x, y, z) => {
      const q = vsub([x, y, z], rc), t = vdot(q, dd), rr = vlen(vsub(q, vmul(dd, t)));
      return Math.abs(t) < 0.5 && rr < 2.1 && rr > 1.45;
    }, (x, y, z) => ironCol(x, y, z, y > rc[1] + 1 ? 0.8 : 0), { flags: M });
    rivet(hs, vadd(rc, [s * 2.05, 0, 0]), [s, 0, 0], 0.42);
  }
}

// ================================================================== THE CLAW ARM (Serket took his left arm: a scorpion pedipalp)
// It hangs from the old left shoulder on the same joints (shoulder, elbow, wrist), so every arm pose, the free-arm
// IK and the support grip on the long guns drive it unchanged. Sculpted in rig space (output units) in the tail's
// bone-and-chitin: the trochanter knuckle and the femur on `arm_l`, the bowed patella on `fore_l`, the swollen chela
// (manus and fixed finger) on `chela_l` at the wrist, the movable finger on `chelaf_l`. At rest the chela hangs
// dorsal face forward (+Z): the fixed finger on the inside (-X), the movable finger on the outside (+X), hinged so
// that rotation.z > 0 opens it. `hand_l` sits in the gap at the root of the fingers, where it grips.
const CL = (() => {
  const Sh = WA_L.fwd(J.shoulder), El = WA_L.fwd(J.elbow), Wr = WA_L.fwd([8.6, 27.3, 0]);
  const d = vnorm(vadd(vnorm(vsub(Wr, El)), [0.3, 0, 0.12])); // angled out and a touch forward: clear of the thigh
  const dors = vnorm(vsub([0, 0, 1], vmul(d, d[2])));
  const side = vnorm(vcross(dors, d));
  // a big, bulbous pincer: KL scales its length, KG its girth (the finger roots spread with it)
  const KL = 1.6, KG = 1.72;
  const Mc = vadd(Wr, vmul(d, 5.6 * KL)); // the manus centre
  const F0 = vadd(Mc, vadd(vmul(d, 4.1 * KL), vmul(side, -2.05 * KG))); // the fixed finger's root
  const H = vadd(Mc, vadd(vmul(d, 4.35 * KL), vadd(vmul(side, 2.2 * KG), vmul(dors, 0.14 * KG)))); // the movable finger's hinge
  const G = vadd(Mc, vadd(vmul(d, 7.0 * KL), vmul(dors, 0.05))); // the grip: in the gap at the root of the fingers
  return { Sh, El, Wr, d, dors, side, Mc, F0, H, G, KL, KG };
})();
/** a point in the chela's frame: a along the claw, s to the outside, v dorsal */
const clp = (o: V3, a: number, s: number, v: number): V3 => vadd(o, vadd(vmul(CL.d, a), vadd(vmul(CL.side, s), vmul(CL.dors, v))));

/** closest point on a polyline (cumulative lengths `cum`): arc fraction, the point and the tangent there */
function onPoly(pts: V3[], cum: number[], p: V3): { t: number; q: V3; tan: V3 } {
  let bd = 1e9, bt = 0, bq: V3 = pts[0], btan: V3 = [0, -1, 0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], ab = vsub(pts[i], a), L2 = vdot(ab, ab) || 1e-9;
    const u = clamp(vdot(vsub(p, a), ab) / L2, 0, 1);
    const q = vadd(a, vmul(ab, u)), dd = vlen(vsub(p, q));
    if (dd < bd) (bd = dd), (bt = cum[i - 1] + (cum[i] - cum[i - 1]) * u), (bq = q), (btan = ab);
  }
  return { t: bt / (cum[cum.length - 1] || 1), q: bq, tan: vnorm(btan) };
}

/**
 * One pedipalp segment in the tail's bone-and-chitin, along a gently curved axis: a ball knuckle at its root, a
 * waisted bone core showing underneath, dorsal chitin plates banded like the tail's (each plate flares over the
 * next, a bone rim at the far end), four bone carinae on the corners of a softly squared section with granules
 * along the dorsal pair, and a few setae spines. `dors`: the dorsal direction.
 */
function palpSeg(m: Sc, axis: V3[], r0: number, r1: number, dors: V3, o: { bands?: number; spines?: [number, number, number][]; granules?: boolean } = {}) {
  const pts = spline(axis, 7);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + vlen(vsub(pts[i], pts[i - 1])));
  const L = cum[cum.length - 1];
  const nb = o.bands ?? Math.max(3, Math.round(vlen(vsub(axis[axis.length - 1], axis[0])) / 2.6));
  const R = (t: number) => lerp(r0, r1, clamp(t, 0, 1)) * (1 + 0.07 * Math.sin(Math.PI * clamp(t, 0, 1)));
  const frame = (tan: V3) => {
    const up = vnorm(vsub(dors, vmul(tan, vdot(dors, tan))));
    return { up, sd: vnorm(vcross(tan, up)) };
  };
  const loc = (x: number, y: number, z: number) => {
    const p: V3 = [x, y, z];
    const { t, q, tan } = onPoly(pts, cum, p);
    const { up, sd } = frame(tan);
    const rad = vsub(p, q);
    return { t, a: vdot(rad, up), b: vdot(rad, sd), along: vdot(vsub(p, pts[0]), vnorm(vsub(pts[pts.length - 1], pts[0]))) / L };
  };
  const sect = (a: number, b: number) => Math.pow(Math.pow(Math.abs(a), 2.6) + Math.pow(Math.abs(b), 2.6), 1 / 2.6);
  const Rm = Math.max(r0, r1) * 1.25 + 0.6;
  const lo: V3 = [Math.min(...pts.map((p) => p[0])) - Rm, Math.min(...pts.map((p) => p[1])) - Rm, Math.min(...pts.map((p) => p[2])) - Rm];
  const hi: V3 = [Math.max(...pts.map((p) => p[0])) + Rm, Math.max(...pts.map((p) => p[1])) + Rm, Math.max(...pts.map((p) => p[2])) + Rm];
  const plateR = (t: number, a: number) => {
    const f = (t * nb) % 1; // each plate flares toward its far edge, over the root of the next
    return a > 0.15 * R(t) ? R(t) * (1.0 + 0.07 * f + 0.05 * (a / R(t))) : 0;
  };
  const core = (t: number) => R(t) * (0.8 + 0.1 * Math.sin(Math.PI * clamp(t, 0, 1)));
  m.region(lo, hi, (x, y, z) => {
    const { t, a, b, along } = loc(x, y, z);
    if (along < -0.02 || along > 1.0 || t < 0.04) return false;
    return sect(a, b) < Math.max(core(t), t > 0.1 ? plateR(t, a) : 0);
  }, (x, y, z) => {
    // the tail's palette, kept clean: banded chitin on the dorsal plates, the bone core beneath, a bone rim at the end
    const { t, a, b } = loc(x, y, z);
    if (t > 0.9) return BN.hi;
    if (a > 0.15 * R(t) && sect(a, b) > core(t) * 0.98) return a > 0.82 * R(t) && Math.abs(b) < 0.32 ? CHI.hi : Math.floor(t * nb) & 1 ? CHI.base : CHI.shade;
    return t < 0.12 ? BN.shade : BN.base;
  });
  m.ell(pts[0], [r0 * 0.86, r0 * 0.86, r0 * 0.86], BN.shade); // the knuckle it turns on
  // carinae: bone keels on the corners of the section, granules on the dorsal pair
  for (const [ca, cb, dorsal] of [[0.72, 0.72, true], [0.72, -0.72, true], [-0.62, 0.74, false], [-0.62, -0.74, false]] as [number, number, boolean][]) {
    const line: V3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = 0.12 + (0.78 * i) / 10;
      const k = Math.min(pts.length - 1, Math.round(t * (pts.length - 1)));
      const tan = vnorm(vsub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)]));
      const { up, sd } = frame(tan);
      const rr = (dorsal ? plateR(t, 1) : core(t)) * 0.93;
      line.push(vadd(pts[k], vadd(vmul(up, ca * rr), vmul(sd, cb * rr))));
    }
    m.path(line, () => 0.3, dorsal ? CHI.hi : BN.hi);
    if (dorsal && o.granules !== false)
      for (let i = 1; i < line.length - 1; i += 2) {
        const out = vnorm(vsub(line[i], pts[Math.round((0.12 + (0.78 * i) / 10) * (pts.length - 1))]));
        m.cap(line[i], vadd(line[i], vmul(out, 0.42)), 0.27, 0.1, BN.hi);
      }
  }
  // setae spines: [t, angle round the section from dorsal (+ to the outside), length]
  for (const [t, ang, len] of o.spines ?? []) {
    const k = Math.round(t * (pts.length - 1));
    const tan = vnorm(vsub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)]));
    const { up, sd } = frame(tan);
    const n = vnorm(vadd(vmul(up, Math.cos(ang)), vmul(sd, Math.sin(ang))));
    const base = vadd(pts[k], vmul(n, R(t) * 0.95));
    m.cap(base, vadd(base, vadd(vmul(n, len), vmul(tan, len * 0.45))), 0.36, 0.08, BN.hi);
  }
  return { pts, R };
}

/** the femur (shoulder to elbow) on `arm_l`: the trochanter knuckle and its chitin collar, then the long segment.
 *  `sleeve`: a coat sleeve hides it (no spines to poke through) */
function clawFemur(m: Sc, sleeve: boolean) {
  const { Sh, El } = CL;
  m.ell(Sh, [2.6, 2.6, 2.6], BN.shade); // the ball of the shoulder
  // the trochanter: a short chitin collar round the root, bone-rimmed
  const a = vadd(Sh, [0.1, -1.2, 0]), b = vadd(Sh, [0.15, -3.4, 0.05]);
  m.region([Sh[0] - 3.2, b[1] - 0.5, Sh[2] - 3.2], [Sh[0] + 3.2, a[1] + 0.5, Sh[2] + 3.2], (x, y, z) => {
    const r = Math.hypot(x - Sh[0], z - Sh[2]);
    return y < a[1] && y > b[1] && r < 3.0 - 0.18 * (a[1] - y) && r > 1.6;
  }, (x, y) => (y < b[1] + 0.55 ? BN.hi : CHI.base));
  palpSeg(m, [vadd(Sh, [0, -2.6, 0]), vadd(lerpV(Sh, El, 0.55), [0.35, 0, 0.25]), vadd(El, [0, 1.1, 0])], 2.75, 2.4, [0.15, 0, 1], {
    spines: sleeve ? [] : [[0.45, 1.25, 0.9], [0.7, 1.3, 1.0], [0.62, -1.4, 0.7]],
    granules: !sleeve,
  });
}
const lerpV = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** the patella (elbow to wrist) on `fore_l`: bowed out like a real pedipalp's, a spur on its inner face */
function clawPatella(m: Sc) {
  const { El, Wr } = CL;
  const mid = vadd(lerpV(El, Wr, 0.5), [0.75, 0, 0.55]);
  const { pts } = palpSeg(m, [El, mid, vadd(Wr, vmul(CL.d, -0.9))], 2.65, 2.3, [0.1, 0, 1], {
    spines: [[0.35, 1.2, 1.05], [0.62, 1.25, 1.15], [0.5, -0.5, 0.6]],
  });
  // the patellar spur: a hooked bone thorn on the inner face, raked toward the hand
  const p = pts[Math.round(0.68 * (pts.length - 1))];
  const sp = spline([vadd(p, [-1.5, 0, 0.35]), vadd(p, [-2.55, -0.7, 0.5]), vadd(p, [-2.85, -1.75, 0.35])], 4);
  m.path(sp, (t) => lerp(0.62, 0.14, t), (x, y) => (y < p[1] - 1.2 ? BN.hi : BN.base));
}

/** the chela on `chela_l`: the wrist knuckle, the swollen bulb of the manus (a banded chitin saddle over bone, a
 *  raised median keel, bone carinae and granule rows) and the fixed finger with its denticle row; returns the model */
function clawChela() {
  const m = sc('chela_l');
  const { Wr, d, side, dors, Mc, F0, KL, KG } = CL;
  m.ell(Wr, [2.75, 2.75, 2.75], BN.shade); // the wrist knuckle
  // the condyle collar between the knuckle and the hand
  const c0 = vadd(Wr, vmul(d, 0.8));
  m.region(vsub(c0, [4, 4, 4]), vadd(c0, [4, 4, 4]), (x, y, z) => {
    const q = vsub([x, y, z], c0), u = vdot(q, d), rr = vlen(vsub(q, vmul(d, u)));
    return Math.abs(u) < 0.75 && rr < 3.2 + 0.35 * u && rr > 1.6;
  }, (x, y, z) => (vdot(vsub([x, y, z], c0), d) > 0.35 ? BN.hi : CHI.shade));
  // the manus: a swollen, rounded bulb, fattest on the outside, necking into the wrist
  const loc = (x: number, y: number, z: number): V3 => {
    const q = vsub([x, y, z], Mc);
    return [vdot(q, d), vdot(q, side), vdot(q, dors)];
  };
  const LA = 5.4 * KL, BP = 2.8; // the half-length; the pitch of the chitin bands
  const ws = (u: number, s: number) => (s > 0 ? 5.2 : 4.4) * KG * (u < 0 ? 1 - 0.5 * (u / LA) ** 2 : 1 - 0.1 * (u / LA) ** 2);
  const vs = (u: number) => 4.15 * KG * (u < 0 ? 1 - 0.46 * (u / LA) ** 2 : 1 - 0.08 * (u / LA) ** 2);
  const norm = (u: number, s: number, v: number) => Math.sqrt((u / LA) ** 2 + (s / ws(u, s)) ** 2 + Math.pow(Math.abs(v / vs(u)), 2.1));
  const inMan = (u: number, s: number, v: number) => norm(u, s, v) <= 1;
  // dorsal plates stand a touch proud of the core (like the tail's), each flaring over the next
  const plate = (u: number, s: number, v: number) => v > 0.28 * vs(u) && norm(u, s / (1.04 + 0.04 * (((u + LA) / BP) % 1)), v / 1.06) <= 1;
  const solid = (u: number, s: number, v: number) => inMan(u, s, v) || plate(u, s, v);
  m.region(vsub(Mc, [14, 14, 14]), vadd(Mc, [14, 14, 14]), (x, y, z) => solid(...loc(x, y, z)), (x, y, z) => {
    // the tail's palette again: a banded chitin saddle over the back of the hand, bone beneath, a bone rim at the fingers
    const [u, s, v] = loc(x, y, z);
    if (u > LA * 0.86) return BN.hi;
    if (v < 0.28 * vs(u) || (norm(u, s, v) < 0.985 && v < 0.5 * vs(u))) return u < -LA * 0.6 ? BN.shade : BN.base;
    if (v > 0.62 * vs(u) && Math.abs(s) < 0.5 * KG) return CHI.hi; // the median keel
    return Math.floor((u + LA) / BP) & 1 ? CHI.base : CHI.shade;
  });
  // a point on the skin at angle `th` round the section (0 dorsal, + to the outside), and the outward normal there
  const skin = (u: number, th: number): [V3, V3] => {
    const s0 = Math.sin(th) * ws(u, Math.sin(th)), v0 = Math.cos(th) * vs(u);
    let k = 0.4;
    while (k < 1.4 && solid(u, s0 * k, v0 * k)) k += 0.02;
    const p = clp(Mc, u, s0 * (k - 0.02), v0 * (k - 0.02));
    return [p, vnorm(vadd(vmul(side, Math.sin(th) / ws(u, Math.sin(th))), vmul(dors, Math.cos(th) / vs(u))))];
  };
  // the raised median keel down the back of the hand
  const keel: V3[] = [];
  for (let u = -LA * 0.68; u <= LA * 0.82; u += 0.8) keel.push(skin(u, 0.08)[0]);
  m.path(keel, (t) => 0.3 + 0.34 * Math.sin(Math.PI * t), CHI.hi);
  // bone carinae: the dorsal edges, both flanks, the ventral pair
  for (const th of [-0.8, 0.85, 1.6, -1.6, 2.45, -2.4]) {
    const line: V3[] = [];
    for (let u = -LA * 0.6; u <= LA * 0.8; u += 0.7) line.push(skin(u, th)[0]);
    m.path(line, () => 0.42, BN.hi);
  }
  // granule rows over the saddle and the outer flank, staggered
  for (const [th, r] of [[-1.05, 0.34], [-0.45, 0.38], [0.4, 0.38], [1.05, 0.36], [1.32, 0.3]] as [number, number][])
    for (let u = -LA * 0.55 + (th > 0 ? 0.7 : 0); u <= LA * 0.76; u += 1.45) {
      const [p, nrm] = skin(u, th);
      m.cap(vsub(p, vmul(nrm, 0.1)), vadd(p, vmul(nrm, r * 1.5)), r, 0.12, BN.hi);
    }
  // the fixed finger: out of the inner distal corner, bowed out and curving in so its hooked tip meets the movable one
  const fpts = spline([clp(F0, 0, 0, 0), clp(F0, 3.4 * KL, -0.3 * KG, 0.12 * KG), clp(F0, 6.4 * KL, 0.05 * KG, 0.06 * KG), clp(F0, 8.5 * KL, 1.1 * KG, -0.1 * KG), clp(F0, 9.6 * KL, 1.98 * KG, -0.18 * KG)], 7);
  fingerBody(m, fpts, (t) => lerp(2.15 * KG, 0.3, Math.pow(t, 0.72)), 1);
  return m;
}

/** a chela finger along `pts`: a thick curved bone finger with a banded chitin keel down its back and a polished
 *  hooked tip, the denticles in a row along the cutting edge (toward `toward` across the gap: +1 the outside) */
function fingerBody(m: Sc, pts: V3[], r: (t: number) => number, toward: number) {
  const n = pts.length;
  for (let i = 1; i < n; i++) {
    const t0 = (i - 1) / (n - 1), t1 = i / (n - 1);
    m.cap(pts[i - 1], pts[i], r(t0), r(t1), (x, y, z) => {
      const q = vsub([x, y, z], pts[i - 1]);
      const t = t0 + (t1 - t0) * clamp(vdot(q, vsub(pts[i], pts[i - 1])) / (vlen(vsub(pts[i], pts[i - 1])) ** 2 || 1), 0, 1);
      if (t > 0.76) return BN.hi; // the polished hooked tip
      const v = vdot(q, CL.dors), s = vdot(q, CL.side) * -toward;
      if (v > r(t) * 0.55 && s > r(t) * 0.05 && t < 0.62) return Math.floor(t * 7) & 1 ? CHI.base : CHI.shade; // a chitin keel on the back
      return BN.base;
    });
  }
  // denticles: a row of teeth on the cutting edge, a bigger one every third
  for (let k = 1; k < 12; k++) {
    const t = 0.06 + k * 0.064;
    const f = t * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i;
    const p = lerpV(pts[i], pts[i + 1], u);
    const big = k % 3 === 1;
    const e = vadd(p, vmul(CL.side, toward * r(t) * 0.86));
    m.cap(e, vadd(e, vadd(vmul(CL.side, toward * (big ? 1.05 : 0.68)), vmul(CL.d, big ? 0.2 : 0.1))), big ? 0.55 : 0.4, 0.12, ENAMEL);
  }
}

/** the movable finger on `chelaf_l`, hinged at the outer distal corner of the manus */
function clawFinger() {
  const m = sc('chelaf_l');
  const { H, KL, KG } = CL;
  const pts = spline([clp(H, 0, 0, 0), clp(H, 3.3 * KL, 0.3 * KG, 0.1 * KG), clp(H, 6.2 * KL, -0.05 * KG, 0.06 * KG), clp(H, 8.2 * KL, -1.15 * KG, -0.06 * KG), clp(H, 9.25 * KL, -2.08 * KG, -0.16 * KG)], 7);
  m.ell(H, [1.7 * KG, 1.7 * KG, 1.7 * KG], BN.shade); // the hinge knuckle
  fingerBody(m, pts, (t) => lerp(2.0 * KG, 0.28, Math.pow(t, 0.72)), -1);
  return m;
}

/** pectines: the comb-like sense organs of a scorpion, a row at each hip below the belt */
function pectines(m: Sc) {
  for (const s of [1, -1]) {
    const a: V3 = [s * 5.0, 24.5, 3.0], b: V3 = [s * 6.9, 23.7, 0.2];
    m.cap(a, b, 0.38, 0.32, CHI.base);
    for (let t = 0; t <= 1.001; t += 1 / 7) {
      const p: V3 = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 0.3, lerp(a[2], b[2], t)];
      m.cap(p, vadd(p, [s * 0.2, -1.15, 0.15]), 0.2, 0.07, BN.hi);
    }
  }
}
/** tergites: overlapping chitin plates down the spine, over the back of the jacket */
function tergites(m: Sc, e: Env, off: number) {
  for (let k = 0; k < 7; k++) {
    const yc = 43.3 - k * 1.75, w = 2.4 - k * 0.08;
    m.region([-w - 0.3, yc - 1.15, -10], [w + 0.3, yc + 1.0, -2], (x, y, z) => {
      const zs = backZ(e, x, y, off) - (yc - y) * 0.14;
      const ex = Math.abs(x) / w, ey = (y - yc) / (y < yc ? 1.05 : 0.95);
      return ex * ex + ey * ey < 1 && z < zs && z > zs - 0.6;
    }, (x, y) => (y < yc - 0.7 ? BN.hi : Math.abs(x) < 0.3 ? CHI.hi : CHI.base));
  }
}
/** greaves: chitin plates down the front of a shin, a bone knuckle at the knee */
function greaves(m: Sc, s: number) {
  const cx = s * 3.4;
  for (let k = 0; k < 3; k++) {
    const y0 = 10.6 + k * 1.55, y1 = y0 + 1.6;
    m.region([cx - 2.8, y0, -1], [cx + 2.8, y1, 3], (x, y, z) => {
      const r = Math.hypot(x - cx, z - 0.1), th = Math.atan2(x - cx, z - 0.1);
      const R = 2.05 + 0.3 * ((y - y0) / (y1 - y0));
      return Math.abs(th) < 1.15 && r < R + 0.5 && r > R - 0.05 && y < y1;
    }, (x, y) => (y > y1 - 0.3 ? BN.hi : CHI.base));
  }
  m.ell([s * 3.55, 15.7, 2.15], [1.15, 0.95, 0.75], BN.hi); // the knee knuckle
  m.cap([s * 3.55, 15.9, 2.7], [s * 3.6, 16.9, 3.3], 0.42, 0.1, BN.hi); // a short spur off it
}

// ================================================================== SERKET'S CURSE: THE SCORPION IN HIS BONES
// A carapace of bone and dark amber chitin has grown over the human skeleton: plates down the breastbone and
// over the collarbones, segmented pauldrons, gauntlets with serrated pincer spurs, median-eye beads on the
// brow, and a segmented bone scorpion tail from the base of his spine, its stinger glowing with Serket's venom.

/** overlapping chitin plates down the breastbone (the ribs stay open at the sides) and over the collarbones */
function carapace(m: Sc) {
  for (let k = 0; k < 5; k++) {
    const yc = 42.3 - k * 1.55, w = 2.3 - k * 0.12;
    m.region([-w - 0.3, yc - 1.15, 2.6], [w + 0.3, yc + 0.95, 6.4], (x, y, z) => {
      const zs = 4.75 - 0.13 * x * x + (yc - y) * 0.14; // each plate leans out at its lower edge, over the next
      const ex = Math.abs(x) / w, ey = (y - yc) / (y < yc ? 1.05 : 0.9);
      return ex * ex + ey * ey < 1 && z > zs - 0.6 && z < zs;
    }, (x, y) => (y < yc - 0.65 ? BN.hi : Math.abs(x) < 0.3 ? CHI.hi : CHI.base));
  }
  for (const s of [1, -1]) m.path([[s * 1.6, 43.55, 3.95], [s * 3.6, 44.05, 3.5], [s * 5.8, 44.1, 1.9], [s * 7.0, 43.8, 0.55]], (t) => 0.52 - 0.1 * t, (x, y) => (y > 44.05 ? CHI.hi : CHI.base));
}

/** a segmented scorpion pauldron: overlapping curved plates over the shoulder, bone-rimmed, a bone keel, spines */
function scorpPauldron(m: Sc, s: number, big: boolean) {
  const n = big ? 3 : 2;
  for (let k = 0; k < n; k++) {
    const c: V3 = [s * (8.35 + k * 0.18), 43.05 - k * 1.05, -0.15];
    const r: V3 = [big ? 3.15 - k * 0.1 : 2.7 - k * 0.1, 2.25, big ? 3.35 - k * 0.1 : 2.9];
    const yLo = c[1] - 1.3;
    m.shell(c, r, 0.72, (x, y, z) => (y < yLo + 0.32 ? BN.hi : (Math.floor((Math.atan2(z, (x - c[0]) * s) + 3) * 2.4) & 1) ? CHI.base : CHI.shade), (x, y) => y > yLo && (k === 0 || y < c[1] + 1.15));
  }
  m.path([[s * 7.0, 45.2, -2.5], [s * 8.4, 45.35, -0.1], [s * 9.3, 44.85, 2.3]], () => 0.42, BN.hi); // the keel
  if (big)
    for (const [z, h] of [[-1.5, 2.3], [1.0, 2.7]] as [number, number][]) // two curved bone spines, swept back
      m.path([[s * 10.6, 43.5, z], [s * 11.6, 44.4 + h * 0.3, z - 0.5], [s * 12.1, 44.6 + h * 0.6, z - 1.4]], (t) => 0.6 - 0.5 * t, (x, y) => (y > 45.5 ? BN.hi : BN.base));
}

/** a bone-and-chitin gauntlet round a forearm: three overlapping bands, a serrated pincer spur on the outside */
function gauntlet(m: Sc, s: number) {
  const cx = s * 8.55, cz = -0.15;
  for (let k = 0; k < 3; k++) {
    const y0 = 26.1 + k * 1.85, y1 = y0 + 1.85;
    m.region([cx - 2.3, y0, -2.4], [cx + 2.3, y1, 2.1], (x, y, z) => {
      const R = lerp(1.6, 1.45, k / 2) + 0.28 * ((y - y0) / (y1 - y0)); // each band flares toward the elbow, over the next
      const d = Math.hypot(x - cx, (z - cz) / 0.95);
      return d < R && d > R - 0.55 && y < y1;
    }, (x, y) => (y > y1 - 0.32 ? BN.hi : CHI.base));
  }
  // the pincer spur: a curved bone blade on the outer side of the wrist, swept back, teeth on its inner edge
  const pts: V3[] = [[s * 10.0, 26.8, 0.25], [s * 11.0, 28.5, 0.4], [s * 11.25, 30.5, 0.1]];
  m.path(pts, (t) => 0.66 - 0.48 * t, (x, y) => (y > 29.6 ? BN.hi : BN.base));
  for (const t of [0.25, 0.45, 0.65]) {
    const a = pts[0], b = pts[2];
    const p: V3 = [lerp(a[0], b[0], t) - s * 0.45, lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    m.cap(p, [p[0] - s * 0.45, p[1] + 0.3, p[2]], 0.2, 0.07, BN.hi);
  }
}

/** the scorpion touches on his skull: glossy median-eye beads on the brow, chitin ridges over the bare temple */
function skullScorpion(hs: Sc) {
  const H = hs.m;
  const front = (x: number, y: number) => {
    const i = vi(x), j = vi(y);
    for (let l = 30; l > -10; l--) if (H.has(i, j, l)) return cen(l);
    return 6.4;
  };
  for (const [x, y, r] of [[0.58, 58.05, 0.44], [-0.58, 58.05, 0.44], [1.45, 57.8, 0.28], [-1.45, 57.8, 0.28]] as [number, number, number][]) {
    const c: V3 = [x, y, front(x, y) + r * 0.3];
    hs.ell(c, [r, r, r * 0.85], (xx, yy) => (xx < c[0] && yy > c[1] ? 0x9cff5a : 0x0d0f12), { flags: M });
  }
  for (const pts of [[[-4.9, 57.7, 3.7], [-6.2, 56.7, 1.2], [-6.6, 55.1, -1.2]], [[-4.4, 56.0, 4.6], [-5.85, 54.0, 2.9], [-6.5, 52.9, 0.3]]] as V3[][]) {
    const p2 = pts.map((p) => [p[0] - 0.25, p[1], p[2]] as V3);
    hs.path(p2, (t) => 0.42 - 0.12 * t, (x, y) => (y > 56.2 ? CHI.hi : CHI.base));
  }
}

/** the tail's resting curve (output units, rig space): from the base of the spine up his back and over the left
 *  shoulder, the stinger poised beside his head */
const TAIL_P: V3[] = [[0, 49.6, -5.4], [0.8, 54.8, -15.2], [2.6, 65.5, -22.6], [6.4, 79.5, -22.0], [12.4, 90.0, -12.6], [14.2, 93.0, -2.8]];
const TAIL_R = [2.7, 2.5, 2.3, 2.1, 1.9];
const TAIL_TIP: V3 = [13.6, 89.6, 4.4];
/** one metasoma segment: a waisted bleached-bone vertebra under a dorsal chitin plate with a bone keel and
 *  lateral spines, a ball knuckle at its root (output units) */
function tailSeg(name: string, a: V3, b: V3, r: number, upDir?: V3) {
  const m = sc(name);
  const d = vnorm(vsub(b, a)), L = vlen(vsub(b, a));
  const mid = vmul(vadd(a, b), 0.5);
  let up = upDir ?? vsub(mid, [6, 72, -8]); // away from the inside of the curl
  up = vnorm(vsub(up, vmul(d, vdot(up, d))));
  const side = vnorm(vcross(d, up));
  const lo: V3 = [Math.min(a[0], b[0]) - r - 1.5, Math.min(a[1], b[1]) - r - 1.5, Math.min(a[2], b[2]) - r - 1.5];
  const hi: V3 = [Math.max(a[0], b[0]) + r + 1.5, Math.max(a[1], b[1]) + r + 1.5, Math.max(a[2], b[2]) + r + 1.5];
  const local = (x: number, y: number, z: number) => {
    const q = vsub([x, y, z], a), t = vdot(q, d) / L;
    const rad = vsub(q, vmul(d, t * L)), rr = vlen(rad);
    return { t, rr, u: rr > 1e-6 ? vdot(rad, up) / rr : 0 };
  };
  const prof = (t: number) => r * (0.74 + 0.18 * Math.sin(Math.PI * clamp(t, 0, 1)));
  m.region(lo, hi, (x, y, z) => {
    const { t, rr, u } = local(x, y, z);
    if (t < -0.06 || t > 1.0) return false;
    const plate = t > 0.2 && u > -0.25 ? r * (1.0 + 0.08 * u) : 0;
    return rr < Math.max(prof(t), plate);
  }, (x, y, z) => {
    const { t, rr, u } = local(x, y, z);
    if (rr > prof(t) * 0.97) return t > 0.9 ? BN.hi : u > 0.9 ? CHI.hi : (Math.floor(t * 6) & 1) ? CHI.base : CHI.shade;
    return t < 0.12 ? BN.shade : BN.base;
  });
  m.ell(a, [r * 0.82, r * 0.82, r * 0.82], BN.shade); // the knuckle it turns on
  m.path([vadd(a, vadd(vmul(d, L * 0.3), vmul(up, r * 1.02))), vadd(a, vadd(vmul(d, L * 0.95), vmul(up, r * 1.05)))], () => 0.36, BN.hi); // keel
  for (const sd of [1, -1]) {
    const p = vadd(a, vadd(vmul(d, L * 0.6), vmul(side, sd * r * 0.9)));
    m.cap(p, vadd(p, vadd(vmul(side, sd * 1.0), vmul(d, -0.5))), 0.34, 0.1, BN.hi);
  }
  return m;
}
/** the telson: a bulb of bone ringed with riveted iron, and the curved stinger, its point glowing with venom */
function telson(a: V3, tip: V3) {
  const m = sc('stinger');
  const d = vnorm(vsub(tip, a)), L = vlen(vsub(tip, a));
  const down = vnorm(vsub([0, -1, 0], vmul(d, vdot([0, -1, 0], d))));
  const side = vnorm(vcross(d, down));
  const bc = vadd(a, vmul(d, L * 0.36));
  m.oell(bc, [d, down, side], [L * 0.36, 2.1, 2.0], (x, y, z) => (vdot(vsub([x, y, z], bc), down) > 0.9 ? BN.shade : BN.base));
  // the iron ring round the bulb's root, riveted
  const rc = vadd(a, vmul(d, L * 0.14));
  m.region(vsub(rc, [3, 3, 3]), vadd(rc, [3, 3, 3]), (x, y, z) => {
    const q = vsub([x, y, z], rc), t = vdot(q, d);
    const rr = vlen(vsub(q, vmul(d, t)));
    return Math.abs(t) < 0.42 && rr < 1.95 && rr > 1.2;
  }, (x, y, z) => ironCol(x, y, z, vdot(vsub([x, y, z], rc), down) < -0.8 ? 0.8 : 0), { flags: M });
  for (const ang of [0, 2.1, 4.2]) {
    const n = vnorm(vadd(vmul(down, Math.cos(ang)), vmul(side, Math.sin(ang))));
    rivet(m, vadd(rc, vmul(n, 1.9)), n, 0.32);
  }
  // the aculeus: a curved bone hook, the last third wet with glowing venom
  const p0 = vadd(a, vmul(d, L * 0.68));
  const pts: V3[] = [p0, vadd(p0, vadd(vmul(d, L * 0.2), vmul(down, 0.35))), vadd(tip, vmul(down, 0.6))];
  const sm = spline(pts, 6);
  for (let i = 1; i < sm.length; i++) {
    const t = i / (sm.length - 1);
    m.cap(sm[i - 1], sm[i], lerp(0.95, 0.16, (i - 1) / (sm.length - 1)), lerp(0.95, 0.16, t), t > 0.66 ? VENOM : t > 0.5 ? BN.hi : BN.base, { flags: t > 0.66 ? VF.GLOW : VF.SOLID });
  }
  return { m, tip: vadd(tip, vmul(down, 0.6)) };
}

// ================================================================== SUNGLASSES (round punk shades over the sockets)
const FRAME = ramp(0x34363d, 0x1c1d22, 0x8c919c, 0x0c0c0e); // gunmetal
const LENS = { top: 0x0f1015, mid: 0x171a22, low: 0x252c3a, streak: 0xaebdd6, crack: 0xd6dde8 };
const LENS_C = (s: number): V3 => [(s * 10) / 3, 53.75, 7.35];
const LENS_R = 2.2;
/** the glow of his dead eye seen through the tint, per eye variant (2x2 voxel columns in front of the pupil);
 *  the living eye does not glow */
function lensGlow(m: Sc, s: number, v: EyeVar) {
  if (v === 'dead' || s > 0) return;
  const c = LENS_C(s);
  const ci = Math.round(c[0] * S), cj = Math.round(54 * S);
  for (let di = -2; di <= 1; di++)
    for (let dj = -2; dj <= 1; dj++) {
      const ox = di + 0.5, oy = dj + 0.5;
      const core = Math.abs(ox) < 1 && Math.abs(oy) < 1;
      if (!core && v !== 'wide') continue;
      if (Math.abs(ox) > 1 && Math.abs(oy) > 1) continue;
      if (v === 'shut' && (!core || oy > 0)) continue;
      let l = 30;
      while (l > 0 && !m.m.has(ci + di, cj + dj, l)) l--;
      if (l <= 0) continue;
      const col = v === 'intense' ? 0x7ee83c : v === 'dim' ? 0x2e5a1c : core ? 0x58b82c : 0x2f6a1c;
      m.m.set(ci + di, cj + dj, l, col, v === 'intense' || (v === 'wide' && core) ? VF.GLOW : VF.EMISSIVE);
    }
}
/** round shades: dark reflective lenses in thin gunmetal rims, a keyhole bridge, temples hooked round the skull; the right lens is cracked */
function sunglasses(vl: EyeVar, vr: EyeVar) {
  const g = sc('glasses');
  for (const s of [1, -1]) {
    const c = LENS_C(s);
    // slightly domed lens
    g.region([c[0] - 2.5, c[1] - 2.5, 6.35], [c[0] + 2.5, c[1] + 2.5, 8.15], (x, y, z) => {
      const r = Math.hypot(x - c[0], y - c[1]);
      if (r > LENS_R) return false;
      const zf = c[2] + 0.3 - 0.28 * (r / LENS_R) ** 2;
      return z <= zf && z >= zf - 0.78; // at least one full voxel layer everywhere (no hole in the middle)
    }, (x, y) => {
      const dx = x - c[0], dy = y - c[1];
      if (Math.abs(dx + dy * 0.9 + 0.9) < 0.22 || Math.abs(dx + dy * 0.9 + 0.2) < 0.13) return LENS.streak; // reflection streaks
      return dy > 0.9 ? LENS.top : dy < -0.9 ? LENS.low : LENS.mid;
    }, { flags: M });
    // thin metal rim
    g.region([c[0] - 2.8, c[1] - 2.8, 6.55], [c[0] + 2.8, c[1] + 2.8, 8.05], (x, y, z) => {
      const r = Math.hypot(x - c[0], y - c[1]);
      return r >= LENS_R - 0.1 && r <= LENS_R + 0.42 && z >= 6.85 && z <= 7.7;
    }, (x, y) => (y > c[1] + 1.2 ? FRAME.hi : FRAME.base), { flags: M });
    // hinge + temple arm running back along the skull, hooking down behind
    g.rbox([s * 5.75, 54.5, 7.0], [0.42, 0.42, 0.45], 0.15, FRAME.base, { flags: M });
    // the living side hooks over the ear; the dead side rests over the bare skull's ear hole
    const tx = s > 0 ? [6.95, 7.2, 7.0, 6.45] : [6.45, 6.6, 6.4, 6.0];
    g.path([[s * 5.95, 54.55, 6.75], [s * tx[0], 54.75, 4.0], [s * tx[1], 54.95, -0.8], [s * tx[2], 54.6, -2.9], [s * tx[3], 53.3, -3.9]], (t) => 0.3 - 0.05 * t, (x, y, z) => (z < -2.4 ? FRAME.dark : FRAME.base), { flags: M });
    // nose pad
    g.ell([s * 1.15, 52.75, 6.85], [0.3, 0.42, 0.25], 0x9aa2b0, { flags: M });
  }
  // keyhole bridge arching over the nose
  g.path([[-1.25, 54.35, 7.7], [-0.75, 55.05, 7.9], [0, 55.25, 7.95], [0.75, 55.05, 7.9], [1.25, 54.35, 7.7]], () => 0.27, FRAME.hi, { flags: M });
  // a crack across the right lens (+ a chipped rim edge)
  const cr = LENS_C(-1);
  const crack: V3[] = [[cr[0] - 1.75, cr[1] + 1.2, 7], [cr[0] - 0.9, cr[1] + 0.55, 7], [cr[0] - 0.45, cr[1] + 0.85, 7], [cr[0] + 0.35, cr[1] - 0.1, 7], [cr[0] + 0.25, cr[1] - 0.95, 7]];
  const branch: V3[] = [[cr[0] - 0.9, cr[1] + 0.55, 7], [cr[0] - 1.1, cr[1] - 0.4, 7]];
  g.region([cr[0] - 2.3, cr[1] - 2.3, 6.35], [cr[0] + 2.3, cr[1] + 2.3, 8.15], (x, y) => distPoly([x, y, 7], crack) < 0.22 || distPoly([x, y, 7], branch) < 0.16, LENS.crack, { mode: 'paint', flags: M });
  lensGlow(g, 1, vl);
  lensGlow(g, -1, vr);
  shadeRamps(g.m, [FRAME], false);
  return g.m;
}

// ================================================================== BANDAGE WRAP (left on his right forearm after using a bandage)
/**
 * Linen wound round Sundown's right forearm (between the elbow and the wrist cuff).
 * Mesh it with `pivot` and add it to the rig's `fore_r` node at the origin.
 */
export function forearmWrapModel(kind: 'trail' | 'embalm' = 'trail'): { model: VoxelModel; voxelSize: number; pivot: V3 } {
  return warped(WA_R, () => forearmWrap(kind));
}
function forearmWrap(kind: 'trail' | 'embalm'): { model: VoxelModel; voxelSize: number; pivot: V3 } {
  const m = sc('wrap_' + kind);
  const L = kind === 'embalm' ? ramp(0xdcc690, 0xbea66c, 0xf0dcaa, 0x8a7444) : ramp(0xeee4cc, 0xd2c4a2, 0xfff6e2, 0xa89a78);
  const cx = -8.5, cz = -0.1, y0 = 27.7, y1 = 31.6, R = 1.22, pitch = 0.82;
  m.region([cx - 2, y0 - 0.3, cz - 2], [cx + 2, y1 + 0.3, cz + 2], (x, y, z) => {
    const d = Math.hypot(x - cx, z - cz);
    if (d < R - 0.05 || d > R + 0.42 || y < y0 || y > y1) return false;
    return true;
  }, (x, y, z) => {
    const a = Math.atan2(z - cz, x - cx);
    const f = (((y - y0 - (a / (Math.PI * 2)) * pitch) / pitch) % 1 + 1) % 1; // position across the winding strip
    if (f < 0.16) return L.shade; // overlap edge of each turn
    if (kind === 'embalm' && Math.abs(f - 0.55) < 0.1) return TOON.gold.base;
    return L.base;
  });
  // the tucked-in end, slightly loose
  m.cap([cx - R - 0.2, y0 + 0.9, cz + 0.6], [cx - R - 0.45, y0 - 0.2, cz + 0.9], 0.36, 0.26, L.base);
  shadeRamps(m.m, [L], true);
  return { model: m.m, voxelSize: SUNDOWN_HD_VS, pivot: vx(WA_R.fwd(mg(J.elbow))) };
}

// ================================================================== RIG
const STRAP_OFF: Record<OutfitId, [Env, number]> = {
  punk: [PUNK_ENV, PUNK_T + 0.5],
  duster: [DUSTER_ENV, 1.7],
  sheriff: [DUSTER_ENV, 1.7],
  vest: [VEST_ENV, 1.5],
  poncho: [PONCHO_ENV, 1.4],
  bare: [FLESH_ENV, 0.55],
  pharaoh: [FLESH_ENV, 0.55],
};

/** Sundown, the player: HD build (1/54 m). Same part names, tree, joints and sockets as ever. */
export function skeletonCowboyRig(look: CowboyLook = { hat: 'stetson', outfit: 'punk' }): RigSpec {
  const o = look.outfit;
  const LK = LOOKS[o] ?? LOOKS.punk;
  // no loose hair under a headdress that is itself the hair (nemes, the frog wig)
  const hairy = look.hat !== 'nemes' && look.hat !== 'wig';
  WARP = null;
  const hd = scorpionHead(hairy);
  const punk = o === 'punk';
  const coatish = o === 'duster' || o === 'sheriff';

  // ---- torso: the half-dead body first, garments over it (trunk warp)
  WARP = W_BODY;
  const torso = sc('torso');
  torsoBody(torso);
  carapace(torso);
  if (punk) punkTorso(torso);
  else if (coatish) dusterTorso(torso, LK.coat, LK.trim);
  else if (o === 'vest') vestTorso(torso, LK.coat, LK.trim, false);
  else if (o === 'poncho') ponchoTorso(torso, LK.coat);
  else if (o === 'pharaoh') pharaohTorso(torso);
  if (o === 'sheriff') {
    sheriffStar(torso, [5.4, 38.6, frontZ(DUSTER_ENV, 5.4, 38.6, 1.6)]);
    torso.path([[-1.0, 45.0, 1.6], [0, 41.0, 4.9], [0, 37.6, 5.3]], () => 0.2, TOON.black.base); // bolo string
    torso.ell([0, 41.6, 5.0], [0.6, 0.6, 0.35], TOON.silver.hi, { flags: M });
  }
  // the outlaw mask (default on every outfit) is the bandana pulled up over the face; without it he wears it round the neck
  const masked = look.mask !== false;
  // the bear-trap jaw leaves no room for the face mask: the bandana is worn round the neck (raised, it is a gaiter
  // pulled up to just under the iron jaw)
  const maskUp = look.mask === true;
  const mask = (false as boolean) ? warped(null, () => outlawMask(o)) : null;
  if (o !== 'sheriff' && o !== 'pharaoh') bandana(torso, LK.band, maskUp);
  const [senv, soff] = STRAP_OFF[o] ?? STRAP_OFF.punk;
  sling(torso, senv, soff);
  shadeRamps(torso.m, [BN, SKIN, LK.coat, LK.trim, LK.band, STRAP], true);

  // ---- pelvis
  const pelvis = sc('pelvis');
  const TR = TROUSERS[o];
  if (punk) punkPelvis(pelvis);
  else {
    bellyBody(pelvis);
    if (TR) {
      trouserSeat(pelvis, TR);
      trouserBelt(pelvis, LK.belt, TOON.brass);
    } else gunBelt(pelvis, LK.belt, o === 'pharaoh' ? TOON.gold : TOON.brass);
    shadeRamps(pelvis.m, [BN, SKIN, LK.belt, ...(TR ? [TR] : [])], true);
  }

  // ---- arms: the dead right gun arm (through its arm warp) and, on the left shoulder, the scorpion claw arm
  // (sculpted in rig space on the same joints; the left sleeve stump and pauldron still ride over its root)
  WARP = WA_L;
  const armL = sc('arm_l'), foreL = sc('fore_l');
  WARP = WA_R;
  const armR = sc('arm_r'), foreR = sc('fore_r');
  WARP = null;
  const rawL = (m: Sc) => Object.assign(sc(m.m.name), { m: m.m });
  clawFemur(rawL(armL), coatish);
  clawPatella(rawL(foreL));
  for (const m of [armL, foreL]) shadeRamps(m.m, [BN, CHI], true);
  if (punk) {
    warped(WA_L, () => punkArmL(armL));
    warped(WA_R, () => (punkArmR(armR), punkForeR(foreR)));
  } else {
    warped(WA_L, () => {
      if (coatish) upperSleeve(armL, 1, LK.coat, LK.trim);
    });
    warped(WA_R, () => {
      deadUpperArm(armR, -1);
      deadForearm(foreR, -1);
      hand(foreR, -1, true);
      if (coatish) upperSleeve(armR, -1, LK.coat, LK.trim);
    });
    if (o === 'pharaoh')
      for (const [m, s, y, ax, r0, r1] of [[armL, 1, 37.8, 8.0, 1.62, 2.05], [armR, -1, 37.8, 8.0, 1.62, 2.05], [foreL, 1, 28.2, 8.5, 1.3, 1.7], [foreR, -1, 28.2, 8.5, 0.75, 1.35]] as [Sc, number, number, number, number, number][])
        m.region([s * ax - 2.2, y - 0.6, -2.2], [s * ax + 2.2, y + 0.6, 2.2], (x, yy, z) => {
          const d = Math.hypot(x - s * ax, z);
          return d < r1 && d > r0 - 0.4;
        }, (x, yy) => (yy > y ? TOON.gold.hi : TOON.gold.base), { flags: M });
    for (const m of [armL, armR, foreL, foreR]) shadeRamps(m.m, [BN, SKIN, ROT, LK.coat, LK.trim], true);
  }

  // ---- legs: trousers into boots (jeans for the punk), linen wraps and sandals for the pharaoh
  WARP = WL_L;
  const thighL = sc('thigh_l'), shinL = sc('shin_l');
  WARP = WL_R;
  const thighR = sc('thigh_r'), shinR = sc('shin_r');
  for (const [th, sh, s, w] of [[thighL, shinL, 1, WL_L], [thighR, shinR, -1, WL_R]] as [Sc, Sc, number, Warp][])
    warped(w, () => {
      if (punk) {
        punkThigh(th, s);
        punkShin(sh, s);
      } else if (o === 'pharaoh' || !TR) wrappedLeg(th, sh, s);
      else {
        trouserThigh(th, s, TR);
        trouserShin(sh, s, TR, LK.boot);
        shadeRamps(th.m, [TR], true);
        shadeRamps(sh.m, [TR, LK.boot], true);
      }
    });
  WARP = null; // everything below is the unwarped head family (or picks its warp explicitly)

  const hat = buildHat(look.hat, o);
  const topY = HAT_TOP[look.hat];

  // ---- hair locks, glasses, and every cell two meshes would share (they would z-fight)
  const hair = hairy ? hairLocks() : null;
  // no shades any more (user note): his eyes show
  const shades = false as boolean;
  const glassCache = new Map<string, VoxelModel>();
  const glassesOf = (l: EyeVar, r: EyeVar) => {
    let m = glassCache.get(l + r);
    if (!m) glassCache.set(l + r, (m = sunglasses(l, r)));
    return m;
  };
  const head = hd.head;
  // his mouth and lower jaw are the iron bear trap (the old mandible is dropped; the upper jaw is forged into the head)
  const jaw = bearTrap(head);
  chelicerae(Object.assign(sc('head'), { m: head }));
  if (mask) {
    mask.jaw.forEach((x, y, z, c, f) => jaw.set(x, y, z, c, f)); // the chin cloth rides the jaw
    burnHole([mask.head, jaw]); // the cigarette pokes out through the cloth
    dedupe(head, mask.head);
    dedupe(jaw, mask.head);
  }
  dedupe(jaw, head);
  const cig = cigarette();
  dedupe(cig, jaw);
  dedupe(cig, head);
  if (mask) dedupe(cig, mask.head);
  dedupe(hd.brow_l, head);
  dedupe(hd.brow_r, head);
  if (shades) {
    const g = glassesOf('normal', 'normal');
    dedupe(head, g);
    dedupe(hd.brow_l, g);
    dedupe(hd.brow_r, g);
  }
  for (const lk of hair?.locks ?? []) for (const other of [head, jaw, mask?.head, hd.brow_l]) dedupe(lk.model, other);
  dedupeLifted(torso.m, head);
  dedupeLifted(torso.m, jaw);
  dedupe(pelvis.m, torso.m);
  for (const [a, f] of [[armL, foreL], [armR, foreR]] as [Sc, Sc][]) {
    dedupe(a.m, torso.m);
    dedupe(a.m, f.m);
  }
  const chela = clawChela().m, chelaF = clawFinger().m;
  for (const mm of [chela, chelaF]) shadeRamps(mm, [BN, CHI], true);
  dedupe(foreL.m, chela);
  dedupe(chelaF, chela);

  // ---- expressions: jaw / brow angles + modelled eye variants (the living eye's lids close over it)
  const expressions = defaultExpressions([...SUNDOWN_EXPRESSIONS]) as Record<string, { jaw?: number; brow?: [number, number]; parts?: Record<string, VoxelModel> }>;
  // the trap's bite per expression: clenched shut, a grin or snarl cracks it to show the iron teeth, wide when shocked
  const TRAP_JAW: Record<string, number> = { neutral: 0, focus: 0, smug: 0.1, surprised: 0.5, hurt: 0.24, angry: 0.17, laugh: 0.36, wink: 0.06, dead: 0.48, determined: 0.02 };
  for (const [n, v] of Object.entries(TRAP_JAW)) if (expressions[n]) expressions[n].jaw = v;
  const eyeCache = new Map<string, VoxelModel>();
  const eye = (side: 'l' | 'r', v: EyeVar) => {
    const k = side + v;
    let m = eyeCache.get(k);
    if (!m) eyeCache.set(k, (m = scorpEye(side === 'l' ? 1 : -1, v)));
    return m;
  };
  for (const [name, [l, r]] of Object.entries(EYE_EXPR))
    if (expressions[name] && (l !== 'normal' || r !== 'normal')) expressions[name].parts = { eye_l: eye('l', l), eye_r: eye('r', r), ...(shades ? { glasses: glassesOf(l, r) } : {}) };

  const parts: PartSpec[] = [];
  /** the warp each part was sculpted through (absent: the unwarped head family) */
  const PW: Record<string, Warp> = { pelvis: W_BODY, torso: W_BODY, coat: W_BODY, arm_l: WA_L, fore_l: WA_L, arm_r: WA_R, fore_r: WA_R, thigh_l: WL_L, shin_l: WL_L, thigh_r: WL_R, shin_r: WL_R };
  /** a part-space point: through the part's warp, or as sculpted for the head family */
  const at = (part: string, p: V3): V3 => vx(PW[part] ? PW[part].fwd(p) : p);
  const P = (name: string, model: VoxelModel, joint: V3, parent?: string) => {
    if (model.count === 0) return;
    // the head family hangs off the torso lifted by HEAD_DY; inside it, nothing moves
    const attach = parent && !PW[name] && PW[parent] ? vx(toOut(null, joint)) : at(name, joint);
    parts.push({ name, model, pivot: at(name, joint), attach, parent });
  };
  P('pelvis', pelvis.m, J.pelvis);
  P('torso', torso.m, J.waist, 'pelvis');
  P('head', head, J.neck, 'torso');
  P('jaw', jaw, J_TRAP, 'head'); // the lower trap jaw swings on the hinge axis
  P('eye_l', eye('l', 'normal'), J_EYE, 'head');
  P('eye_r', eye('r', 'normal'), mg(J_EYE), 'head');
  P('brow_l', hd.brow_l, J_BROW, 'head');
  P('brow_r', hd.brow_r, mg(J_BROW), 'head');
  P('cig', cig, J.jaw, 'jaw');
  P('hat', hat, J.hat, 'head');
  for (const lk of hair?.locks ?? []) P(lk.name, lk.model, lk.pivot, lk.parent);
  if (shades) P('glasses', glassesOf('normal', 'normal'), J.neck, 'head');
  if (mask) P('mask', mask.head, J.neck, 'head');
  P('arm_l', armL.m, J.shoulder, 'torso');
  P('fore_l', foreL.m, J.elbow, 'arm_l');
  // the claw arm's chela on the wrist and its movable finger (sculpted in rig space)
  parts.push({ name: 'chela_l', model: chela, pivot: vx(CL.Wr), attach: vx(CL.Wr), parent: 'fore_l' });
  parts.push({ name: 'chelaf_l', model: chelaF, pivot: vx(CL.H), attach: vx(CL.H), parent: 'chela_l' });
  P('arm_r', armR.m, mg(J.shoulder), 'torso');
  P('fore_r', foreR.m, mg(J.elbow), 'arm_r');
  P('thigh_l', thighL.m, J.hip, 'pelvis');
  P('shin_l', shinL.m, J.knee, 'thigh_l');
  P('thigh_r', thighR.m, mg(J.hip), 'pelvis');
  // the scorpion tail: five bone segments and the stinger, chained from the pelvis (sculpted in rig space)
  const tailNames = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'];
  tailNames.forEach((n, k) => {
    const seg = tailSeg(n, TAIL_P[k], TAIL_P[k + 1], TAIL_R[k]);
    shadeRamps(seg.m, [BN, CHI], true);
    parts.push({ name: n, model: seg.m, pivot: vx(TAIL_P[k]), attach: vx(TAIL_P[k]), parent: k ? tailNames[k - 1] : 'pelvis' });
  });
  const sting = telson(TAIL_P[5], TAIL_TIP);
  shadeRamps(sting.m.m, [BN], true);
  parts.push({ name: 'stinger', model: sting.m.m, pivot: vx(TAIL_P[5]), attach: vx(TAIL_P[5]), parent: 'tail5' });
  P('shin_r', shinR.m, mg(J.knee), 'thigh_r');
  let skirt: ReturnType<typeof dusterSkirt> | null = null;
  if (coatish) {
    skirt = warped(W_BODY, () => dusterSkirt(LK.coat, LK.trim));
    P('coat', skirt.m.m, [0, 29.5, -6.5], 'pelvis');
  }
  if (o === 'pharaoh') P('coat', warped(W_BODY, () => shendyt()).m, [0, 28.5, -5.5], 'pelvis');
  const hairChains = (hair?.chains ?? []).filter((c) => c.parts.every((n) => parts.some((p) => p.name === n)));

  const poncho = o === 'poncho';
  const sock = (part: string, p: V3, rot?: V3): SocketSpec => ({ part, at: at(part, p), rot });
  const backZu = punk ? backZ(PUNK_ENV, 0, 39, PUNK_T) : backZ(senv, 0, 39, soff - 0.5);
  const sockets: Record<string, SocketSpec> = {
    hand_r: sock('fore_r', mg(J.hand)),
    // the claw's grip: in the gap at the root of its fingers (on the forearm, so the arm IK reaches it exactly)
    hand_l: { part: 'fore_l', at: vx(CL.G) },
    head_top: sock('head', [0, SKULL_TOP + 0.5, -1]),
    back: sock('torso', [0, 37, backZu - 0.3]),
    // Pinch perches on the left shoulder, on top of the torn sleeve stump
    shoulder_l: sock('torso', [8, 45.0, -0.4]),
    shoulder_r: sock('torso', [-8, 45.6, -0.4]),
    hip_r: sock('pelvis', [-7.8, 25, 0.5]),
    chest: sock('torso', [0, 38, 5.4]),
    eye_l: sock('head', J_EYE),
    eye_r: sock('head', mg(J_EYE)),
    mouth: sock('jaw', [0, 46.9, 8.6]),
    // the cigarette's ember, and where he blows the smoke out (the burnt hole in the mask, or the bare teeth)
    cig_tip: sock('cig', vadd(CIG_B, vmul(vnorm(vsub(CIG_B, CIG_A)), 0.55))),
    mouth_corner: sock('jaw', [-3.0, 46.9, 8.3]),
    hat_top: sock('hat', [0, topY, -1]),
    // Pinch's perches (empty anchors on the head bone, +Z out of the face): on the hat crown, in either eye socket
    // (perch_eyeR is the bare skull socket on the rotted side)
    perch_hat: sock('head', [0, crownTop(hat, topY) + 0.15, -1.2]),
    // on the scorpion head: beside the left median eye on the ocular ridge, and on the right chelicera's base
    perch_eyeL: sock('head', [J_EYE[0] + 1.7, 54.9, 5.3]),
    perch_eyeR: sock('head', [-2.45, 51.9, 7.0]),
    // the venom tip of the stinger, and Pinch's perch on top of the fourth tail segment
    tail_tip: { part: 'stinger', at: vx(sting.tip) },
    perch_tail: { part: 'tail4', at: vx(vadd(vmul(vadd(TAIL_P[3], TAIL_P[4]), 0.5), [-0.4, TAIL_R[3] + 0.5, -0.6])) },
    // the cloth tails flutter from the mask knot (or from the back of the neck bandana)
    bandana_anchor: mask ? sock('mask', [0.45, 48.9, -8.75]) : sock('torso', [0, 44.1, -5.45]),
    // the sandboard rides between the shoulder blades, held by the sling (see attachBoardOnBack)
    board_back: sock('torso', [0, 39, backZu - 1.0]),
    ...(poncho
      ? {
          coat_anchor_l: sock('torso', [11.4, 33, 0]),
          coat_anchor_r: sock('torso', [-11.4, 33, 0]),
          coat_anchor_back: sock('torso', [0, 33, -8.4]),
          coat_anchor_front: sock('torso', [0, 33, 6.4]),
        }
      : skirt
        ? {
            coat_anchor_l: sock('coat', [skirt.hxB + 0.4, 19.4, skirt.zc]),
            coat_anchor_r: sock('coat', [-skirt.hxB - 0.4, 19.4, skirt.zc]),
            coat_anchor_back: sock('coat', [0, 19.4, skirt.zc - skirt.hzB - 0.6]),
            coat_anchor_front: sock('pelvis', [0, 22, 3]),
          }
        : {
            coat_anchor_l: sock('pelvis', [10, 19.5, -2]),
            coat_anchor_r: sock('pelvis', [-10, 19.5, -2]),
            coat_anchor_back: sock('pelvis', [0, 19.5, -9]),
            coat_anchor_front: sock('pelvis', [0, 22, 3]),
          }),
  };
  /** design point -> rig-space metres (through the trunk warp, or lifted for the head family) */
  const mm = (p: V3, w: Warp | null = null) => toOut(w, p).map((v) => v * UH);
  const clothCoat = coatish || poncho;
  return {
    name: `cowboy_${look.hat}_${look.outfit}${mask ? '' : '_nomask'}${shades ? '' : '_noshades'}`,
    voxelSize: SUNDOWN_HD_VS,
    parts,
    sockets,
    meta: {
      look,
      hd: true,
      // PlayerAnim's cartoon layer: squash and stretch, overshoot, the hat pop and the bounce (meta.stanceWide: its
      // extra half-stance, times the leg scale)
      toon: 1,
      stanceWide: 0.02,
      // the iron bear-trap jaw: PlayerAnim snaps it shut on kills and the reload close, and chews when idle
      trapJaw: true,
      // the scorpion tail chain (root first): PlayerAnim curls, flicks, jabs and whips it
      tail: { parts: [...tailNames, 'stinger'] },
      // the claw arm (shoulder, elbow, wrist, the movable finger; the finger opens on +rotation.z): the arm is the free
      // arm (its IK, poses and the long-gun support grip); PlayerAnim works the wrist and the finger, and the melee
      // is its lunge and snap
      claws: { l: ['arm_l', 'fore_l', 'chela_l', 'chelaf_l'] },
      // third-person camera fitted to his height (CameraRig.fitHero)
      cam: { height: 1.08, shoulder: 0.95, dist: 2.55 },
      // where the free hand takes the hat brim (head-local metres): the front of the brim, a touch to his left
      hatGrip: mm([2.2, 59.6, 11.2]).map((v, i) => v - mm(J.neck)[i]),
      height: (topY + HEAD_DY) * UH,
      skullTop: (SKULL_TOP + 0.5 + HEAD_DY) * UH,
      hatTop: (topY + HEAD_DY) * UH,
      chinY: (44.4 + HEAD_DY) * UH,
      radius: 0.32,
      hipY: W_BODY.Y(J.hip[1]) * UH,
      kneeY: W_BODY.Y(J.knee[1]) * UH,
      shoulderY: W_BODY.Y(J.shoulder[1]) * UH,
      elbowY: WA_L.Y(J.elbow[1]) * UH,
      handY: WA_L.Y(J.hand[1]) * UH,
      upperArmLen: (WA_L.Y(J.shoulder[1]) - WA_L.Y(J.elbow[1])) * UH,
      foreArmLen: (WA_L.Y(J.elbow[1]) - WA_L.Y(J.hand[1])) * UH,
      legLen: W_BODY.Y(J.hip[1]) * UH,
      facePivots: { eye_l: mm(J_EYE), eye_r: mm(mg(J_EYE)), brow_l: mm(J_BROW), brow_r: mm(mg(J_BROW)), jaw: mm(J_TRAP) },
      // modelled eyeballs with glowing Serket-green pupils (no 2D overlay)
      eyeColor: EYE.core,
      eyes: 'voxel',
      expressions,
      // rigged hair locks that sway on their own once installHairSway(rig) runs (attachBoardOnBack does it)
      hair: hairChains.length ? { chains: hairChains } : undefined,
      // the cigarette (CigSmoke curls its smoke from the cig_tip socket and exhales from mouth_corner)
      smoke: { tip: 'cig_tip', mouth: 'mouth_corner' },
      cloth: {
        coat: clothCoat ? [LK.coat.base, LK.coat.shade, LK.trim.base] : undefined,
        coatStyle: poncho ? 'poncho' : clothCoat ? 'tails' : undefined,
        coatLen: o === 'sheriff' ? 0.7 : o === 'duster' ? 0.62 : poncho ? 0.36 : 0,
        coatWidth: poncho ? 0.6 : 0.5,
        bandana: mask ? [mask.R.base, mask.R.shade] : o !== 'sheriff' && o !== 'pharaoh' ? [LK.band.base, LK.band.shade] : undefined,
        bandanaLen: mask ? 0.2 : 0.16,
      },
    },
  };
}

/** top of the hat's crown over the head's midline (design units); `fallback` when the hat has no cell there */
function crownTop(hat: VoxelModel, fallback: number) {
  let top = -1e9;
  hat.forEach((x, y, z) => {
    if (Math.abs((x + 0.5) / S) < 0.8 && Math.abs((z + 0.5) / S + 1.2) < 0.8) top = Math.max(top, (y + 1) / S);
  });
  return top > -1e9 ? top : fallback;
}

// ================================================================== PINCH'S PERCHES
/** names of the empty perch anchors on Sundown's head bone (sockets of the same name in the spec) */
export const PERCH_NAMES = { hat: 'perch_hat', eyeL: 'perch_eyeL', eyeR: 'perch_eyeR', tail: 'perch_tail' } as const;
/**
 * Pinch's perch anchors on a Sundown rig: `perch_hat` (on the hat crown), `perch_eyeL` / `perch_eyeR`
 * (in the left / right eye socket; character left = +X; the right one is the bare skull socket). All three
 * are empty Object3Ds parented to the `head` bone, +Z pointing out of the face. Pass the RigInstance root
 * (or anything above it). Finds the anchors by name; on a fresh RigInstance it names them, adding an empty
 * Object3D called exactly `perch_hat` / `perch_eyeL` / `perch_eyeR` at the rig socket of that name
 * (idempotent). Missing keys mean the rig has no such perch (another hero).
 */
export function getPerchAnchors(root: THREE.Object3D): { hat?: THREE.Object3D; eyeL?: THREE.Object3D; eyeR?: THREE.Object3D; tail?: THREE.Object3D } {
  const out: { hat?: THREE.Object3D; eyeL?: THREE.Object3D; eyeR?: THREE.Object3D; tail?: THREE.Object3D } = {};
  for (const [k, name] of Object.entries(PERCH_NAMES) as [keyof typeof PERCH_NAMES, string][]) {
    let a = root.getObjectByName(name);
    if (!a) {
      const sock = root.getObjectByName('socket:' + name);
      if (sock?.parent) {
        a = new THREE.Object3D();
        a.name = name;
        a.position.copy(sock.position);
        a.quaternion.copy(sock.quaternion);
        sock.parent.add(a);
      }
    }
    if (a) out[k] = a;
  }
  return out;
}

// ================================================================== BOARD ON THE BACK
export const BOARD_BACK_SOCKET = 'board_back';
export interface BoardBackOpts {
  /** material for a {model, voxelSize} or BufferGeometry board (default: the rig's material) */
  material?: THREE.Material;
  /** sideways tilt across the back in radians (default 0.7: nose up over his right shoulder, clear of his head, Pinch and his hair) */
  tilt?: number;
  /** how far the board centre hangs below the socket, metres (default 0.17) */
  drop?: number;
}
/**
 * Mount a sandboard on Sundown's back, slung between the shoulder blades on the
 * `board_back` socket: deck art facing out, nose up over his right shoulder.
 * Also installs his hair sway (installHairSway, idempotent) on the rig.
 * `board` may be a sandboardModel() result ({ model, voxelSize }), a BufferGeometry
 * (e.g. player.boardMesh.geometry) or any Object3D (used as-is, not cloned).
 * Returns the holder group (toggle `.visible`, or `.removeFromParent()`), or null when
 * the rig has no `board_back` socket.
 */
export function attachBoardOnBack(rig: RigInstance, board: { model: VoxelModel; voxelSize: number } | THREE.BufferGeometry | THREE.Object3D, opts: BoardBackOpts = {}): THREE.Group | null {
  const sockG = rig.sockets[BOARD_BACK_SOCKET];
  if (!sockG) return null;
  installHairSway(rig); // a hero dressed for show: let his hair move
  const mat = opts.material ?? (rig.material as unknown as THREE.Material);
  let obj: THREE.Object3D;
  if (board instanceof THREE.Object3D) obj = board;
  else if (board instanceof THREE.BufferGeometry) {
    const mesh = new THREE.Mesh(board, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    obj = mesh;
  } else obj = voxelMesh(board.model, board.voxelSize, 'center', mat);
  // measure the board in its own frame
  obj.removeFromParent();
  obj.position.set(0, 0, 0);
  obj.rotation.set(0, 0, 0);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const holder = new THREE.Group();
  holder.name = 'board_back';
  holder.rotation.z = opts.tilt ?? 0.7;
  const inner = new THREE.Group();
  inner.rotation.x = -Math.PI / 2; // board +Z (nose) -> up, deck +Y -> away from his back
  holder.add(inner);
  // base flat against the sling, centre hanging `drop` below the socket
  obj.position.set(-(box.min.x + box.max.x) / 2, -box.min.y + 0.004, -(box.min.z + box.max.z) / 2 - (opts.drop ?? 0.17));
  inner.add(obj);
  sockG.add(holder);
  return holder;
}
