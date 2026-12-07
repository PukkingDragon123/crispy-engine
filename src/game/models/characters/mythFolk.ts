// The roadside legends of old Egypt (run/MythRoad): gods and monsters who stand by the trail with a
// story and a job. Sculpted on the SDF kit (enemies/sdf.ts, the CB rig builder of enemies/critterKit.ts)
// to the character art rules of models/CONTRACT.md: big readable animal heads on a fine grid with
// modelled eyes (eyeball, iris, pupil, light catch and a real upper lid on their own fine grid), one
// body sculpt with blended muscle masses, and designed texture on every material (pleated linen, bead
// collars, hammered and engraved gold, banded ostrich plumes, fur locks, leopard rosettes, hippo hide,
// crocodile scutes, wool curls, hair strands), 2-3 tones per material, no per-voxel noise.
// Rigged on the standard humanoid names so the procedural animator in run/MythRoad drives them all:
//   pelvis (root) -> torso -> head (-> jaw, eye_l/eye_r, crown), arm_l/r -> fore_l/r (hands),
//   thigh_l/r -> shin_l/r (feet). Extras: 'tail' (pelvis), 'wing_l/r' (fore), 'held' (fore_r prop),
//   'drum' / 'pot' (fore_l props). Faces +Z, LEFT = +X, origin on the ground, metres.
//   Bes            the dwarf protector: a lion face in a sunburst mane and a curled beard, his tongue out,
//                  five banded plumes on a gold modius, a leopard-skin pelt and kilt with the lion tail,
//                  a pot belly on bandy legs, a frame drum and a curved bronze knife
//   Taweret        the hippo mother: a true hippo head (lip pads, nostril and eye knobs, tusks) under a
//                  tripartite wig and a modius with two plumes, a pendulous body, lion paws, a crocodile
//                  back and tail, a bead collar and the sa knot of protection
//   Hathor         the cow-headed lady of the west: a cream cow head starred with Hathor's quatrefoils,
//                  lyre horns holding the red sun disc and its uraeus, a red sheath under a faience bead
//                  net, a usekh and a menat, the sistrum
//   Khnum          the ram-headed potter: long wavy horizontal horns with growth rings, a Roman nose, a
//                  wool poll, the plaited divine beard, a pleated kilt and a clay-smeared leather apron,
//                  a half-thrown pot (plus his wheel, a static prop)
//   Isis           the High Priestess: kohl-lined eyes, a tripartite wig under a gold vulture cap, the
//                  throne glyph on a uraeus modius, feathered wings along her arms, a pleated sheath and
//                  the red knot of Isis, an ankh
// Also: the Shipwrecked Sailor's serpent (gold scales banded in lapis, lapis brows and a plaited beard,
// its neck rigged seg1..seg6 -> head -> jaw), Mojo the Fool's dog (a scruffy wire-haired terrier with a
// dark eye patch, upright ears and a fringe), the quest tokens and the shadow props.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { Sc, VF, VoxelModel, mix, mulRGB, hash3, noise, tonal, cloth, metal } from '../enemies/real/sculpt';
import { ell, cap, tube, rope, loopPts, lumpy, paint, cut } from '../enemies/real/rk';
import type { CSpec } from '../../../engine/voxel/VoxelModel';
import { type Box, type F, type Paint, type Ramp, type V, GLOW, METAL, L3, Un, add, boxAround, capF, carve, clamp, dot, ellF, faceUV, frac, fx, glyphBand, hammer, ihash, lerp, lit, locks, loft, mul, nrm, punct, shd, smax, smin, sstep, sub, tone, toLocal, tri } from '../enemies/sdf';
import { CB, R5, CATCH, tubeF, type Iris } from '../enemies/critterKit';
import { scallop, scute } from '../enemies/birdkit';

export const MYTH_VS = 1 / 64;
const GOLD = 0xe2b24a, LAPIS = 0x2c4a9a, CARN = 0xb8402a, LINEN = 0xeee2c8, INK = 0x1a120c;

// ====================================================================== palette (5-tone ramps)
const GOLDR = R5(0xffeaa8, 0xf5cc66, 0xdca63e, 0xa87322, 0x6b4614);
const BRONZE = R5(0xffd8a0, 0xe8a862, 0xc4823e, 0x8e5826, 0x523210);
const LAPR = R5(0x7a9ee0, 0x4670c0, 0x2d509c, 0x1f3b78, 0x14244c);
const CARR = R5(0xf2906a, 0xd65a3c, 0xb23c28, 0x86281a, 0x50160c);
const TURR = R5(0x9ef2e2, 0x5cd2be, 0x2ea494, 0x1e7268, 0x0e403a);
const LIN = R5(0xfffcf2, 0xf6eedc, 0xe4d8be, 0xbcae8e, 0x7e725a);
const WIGR = R5(0x585874, 0x3a3a56, 0x26263c, 0x181828, 0x0c0c14);
const IVR = R5(0xfff8e6, 0xf2e6c8, 0xdccaa2, 0xb09c76, 0x6e6046);
const PLUME_W = R5(0xffffff, 0xf8f4ea, 0xe6dece, 0xbcb2a0, 0x7e7666);
const PGREEN = R5(0x9ee6a0, 0x5cc072, 0x2e9450, 0x1e6a38, 0x0e3c1e);
const RED = R5(0xf27a5a, 0xd64a32, 0xae2e1e, 0x7e1c12, 0x480e08);
const WOOD = R5(0xc8955e, 0xa67442, 0x82552c, 0x5c391a, 0x34200c);
const HIDE = R5(0xfff0d0, 0xf4dcae, 0xe0c08a, 0xb4925e, 0x7a5c34);
const CLAW = R5(0x7a6e62, 0x544a40, 0x3a322c, 0x26201c, 0x12100e);
const SUN = R5(0xffb070, 0xf47a3a, 0xd84a22, 0xa43014, 0x601a0a);
const LASH = 0x1c1210, MOUTH = 0x4a1a18, GUM = 0x8a3a3e, TONGUE = 0xd0606a, TONGUE_SH = 0xa0404c;

const METALS = new Set<number>();
for (const r of [GOLDR, BRONZE]) for (const c of [r.hi, r.lt, r.base, r.sh, r.dk]) METALS.add(c);
const EMIS = new Set<number>([SUN.hi, SUN.lt, SUN.base]);
const flOf = (c: number) => (c === CATCH ? GLOW : METALS.has(c) ? METAL : EMIS.has(c) ? VF.SOLID | VF.EMISSIVE : 0);

// ====================================================================== maths and layers
const bx = (lo: V, hi: V): Box => [lo, hi];
const uBox = (a: Box, b?: Box): Box => (b ? [[Math.min(a[0][0], b[0][0]), Math.min(a[0][1], b[0][1]), Math.min(a[0][2], b[0][2])], [Math.max(a[1][0], b[1][0]), Math.max(a[1][1], b[1][1]), Math.max(a[1][2], b[1][2])]] : a);
const segBox = (a: V, b: V, r: number): Box => [[Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]];
const NONE: F = () => 1e3;
const U = (fs: F[]): F => (fs.length ? (x, y, z) => {
  let d = fs[0](x, y, z);
  for (let i = 1; i < fs.length; i++) d = Math.min(d, fs[i](x, y, z));
  return d;
} : NONE);
/** a flat-ended cylinder about the y axis (bands, modius, drum rims): centre, radius, half height */
const cylY = (c: V, r: number, h: number, rz = r): F => (x, y, z) => Math.max((Math.hypot((x - c[0]) / r, (z - c[2]) / rz) - 1) * Math.min(r, rz), Math.abs(y - c[1]) - h);
/** a flat-ended cylinder about the x axis */
const cylX = (c: V, r: number, h: number): F => (x, y, z) => Math.max(Math.hypot(y - c[1], z - c[2]) - r, Math.abs(x - c[0]) - h);
/** keep f only where `keep` (a signed field, negative inside) holds */
const clip = (f: F, keep: F): F => (x, y, z) => Math.max(f(x, y, z), keep(x, y, z));
/** a band of f's surface thickened by t, between two heights along an axis through a */
const sliceOf = (f: F, t: number, a: V, axis: V, s0: number, s1: number): F => {
  const u = nrm(axis);
  return (x, y, z) => {
    const s = (x - a[0]) * u[0] + (y - a[1]) * u[1] + (z - a[2]) * u[2];
    return Math.max(f(x, y, z) - t, s0 - s, s - s1);
  };
};

/** one paint layer of a part: its field, its paint, a bias (negative wins where layers overlap) */
interface Ly { f: F; p: Paint; b?: number; box?: Box }
/** rasterise a part from layers: the union of their fields, each voxel painted by the layer whose
 *  surface it belongs to (the nearest field, ties to the later layer) */
function lay(cb: CB, part: string, box: Box, L: Ly[]) {
  for (const l of L) box = uBox(box, l.box);
  const n = L.length;
  if (!n) return;
  const f: F = n === 1 ? L[0].f : (x, y, z) => {
    let d = L[0].f(x, y, z);
    for (let i = 1; i < n; i++) {
      const v = L[i].f(x, y, z);
      if (v < d) d = v;
    }
    return d;
  };
  cb.rast(part, box, f, (x, y, z, nn, d) => {
    let bi = 0;
    if (n > 1) {
      let bd = Infinity;
      for (let i = 0; i < n; i++) {
        const v = L[i].f(x, y, z) + (L[i].b ?? 0);
        if (v <= bd) {
          bd = v;
          bi = i;
        }
      }
    }
    return L[bi].p(x, y, z, nn, d);
  }, flOf);
}

// ====================================================================== designed surface patterns
/** bare skin: plane-grouped tones, a painterly cross-contour hatch in the shade tones and a sparse
 *  staggered pore grid on the lit planes (one gentle step, structured, never noise) */
const skinP = (R: Ramp, vs: number, bias = 0.03): Paint => (x, y, z, n) => {
  const c = tone(R, n, bias);
  const [a, b] = faceUV(x, y, z, n);
  if (c === R.sh || c === R.base) {
    const h = (a + b) / vs;
    if (h - Math.floor(h / 4) * 4 < 1 && c === R.sh) return mulRGB(c, 0.9);
    if (c === R.base && frac((a - b) / (vs * 6)) < 0.17 && frac(b / (vs * 3)) < 0.34) return mulRGB(c, 0.95);
    return c;
  }
  return punct(a, b, vs, 5) ? mulRGB(c, 0.93) : c;
};
/** fur: layered locks flowing down the form, a parting and a lit crest per lock */
const furP = (R: Ramp, vs: number, w = 4, h = 8, bias = 0.04): Paint => (x, y, z, n) => {
  const c = tone(R, n, bias);
  const [a, b] = faceUV(x, y, z, n);
  const k = locks(a, b, vs, w, h);
  return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
};
/** hide (hippo, elephantine skin): wavy folds across the form and pores between them */
const hideK = (a: number, b: number, vs: number, p = 6) => {
  const B = b / vs + Math.sin(a * 37) * 0.8, f = B - Math.floor(B / p) * p;
  if (f < 1) return 1;
  if (f < 2) return 2;
  const A = a / vs + (Math.floor(B / p) & 1) * 2.5;
  return frac(A / 5) < 0.2 && f > 3 && f < 4 ? 1 : 0;
};
/** linen pleats fanning round a vertical axis: a shadowed fold, the cloth, a lit crest, every 3 voxels */
const pleatK = (x: number, z: number, cx: number, cz: number, vs: number, rr: number) => {
  const a = (Math.atan2(x - cx, z - cz) * rr) / vs, f = a - Math.floor(a / 3) * 3;
  return f < 1 ? 1 : f < 2 ? 0 : 2;
};
/** hair strands falling from a crown point: a groove every `p` voxels round the vertical axis */
const strandK = (x: number, z: number, cx: number, cz: number, vs: number, rr: number, p = 3) => {
  const a = (Math.atan2(x - cx, z - cz) * rr) / vs, f = a - Math.floor(a / p) * p;
  return f < 1 ? 1 : f >= p - 1 ? 2 : 0;
};
/** leopard rosettes on a staggered grid: a broken ring of dark blots round a deeper-gold heart */
const rosetteK = (a: number, b: number, vs: number, cell = 9, seed = 3) => {
  const B = b / vs, row = Math.floor(B / cell);
  const A = a / vs + (row & 1) * cell * 0.5, col = Math.floor(A / cell);
  const h = ihash(col, row, seed), h2 = ihash(row, col, seed + 5);
  const cx = col * cell + cell * (0.38 + 0.24 * h), cy = row * cell + cell * (0.38 + 0.24 * h2);
  const R = cell * (0.25 + 0.05 * frac(h * 7.1));
  const dx = A - cx, dy = B - cy, d = Math.hypot(dx, dy);
  if (Math.abs(d - R) < 1.1 && Math.cos(Math.atan2(dy, dx) * 4 + h * 6.3) > -0.45) return 3;
  return d < R - 1 ? 1 : 0;
};
/** ostrich plume barbs: chevrons off the rachis, colour bands up the vane */
function plumeC(t: number, u: number, len: number, vs: number, bands: Ramp[], n: V, bandH = 0.055): number {
  const s = t * len, R = bands[Math.floor(s / bandH) % bands.length];
  const c = tone(R, n, 0.12);
  if (Math.abs(u) < vs * 0.7) return lit(R, c);
  const k = frac((s - Math.abs(u) * 0.75) / (vs * 2.6));
  if (k < 0.34) return shd(R, c);
  if (frac(s / bandH) < vs / bandH) return shd(R, shd(R, c));
  return c;
}
/** hammered or engraved gold on any surface */
const goldP = (cell = 0.045): Paint => (x, y, z, n) => hammer(GOLDR, tone(GOLDR, n, 0.1), x, y, z, n, cell);

// ====================================================================== the body
/** joints in metres, left side (+X); the right side mirrors */
interface GJ { k: number; g: number; P: V; W: V; C: V; S: V; N: V; E: V; Wr: V; H: V; K: V; A: V }
interface BO { bellyW?: number; fem?: boolean; legs?: number; tor?: number; arms?: number; g?: number; bandy?: number; belly?: number; bust?: number; arm?: number; leg?: number; hand?: 'hand' | 'paw'; foot?: 'bare' | 'sandal' | 'paw'; neck?: number; neckLen?: number }
function joints(Ht: number, o: BO): GJ {
  const k = Ht / 1.75, lg = o.legs ?? 1, tr = o.tor ?? 1, ar = o.arms ?? 1, g = o.g ?? 1;
  const shX = (o.fem ? 0.168 : 0.19) * k * g, hipX = (o.fem ? 0.096 : 0.09) * k * g;
  const ankle = 0.085 * k, knee = ankle + 0.425 * k * lg, hip = knee + 0.42 * k * lg;
  const waist = hip + 0.11 * k, shoulder = waist + 0.39 * k * tr, neck = shoulder + 0.115 * k * (o.neckLen ?? 1);
  const elbow = shoulder - 0.295 * k * ar, wrist = elbow - 0.255 * k * ar;
  const bd = (o.bandy ?? 0) * k;
  return {
    k, g,
    P: [0, hip + 0.05 * k, 0], W: [0, waist, -0.005 * k], C: [0, waist + (shoulder - waist) * 0.6, 0], S: [shX, shoulder, -0.02 * k], N: [0, neck, -0.012 * k],
    E: [shX + 0.034 * k * g, elbow, -0.05 * k], Wr: [shX + 0.044 * k * g, wrist, -0.005 * k],
    H: [hipX, hip, 0], K: [hipX + bd, knee, 0.014 * k], A: [hipX + bd * 0.4, ankle, -0.012 * k],
  };
}
interface BodyF { TF: F; PF: F; up: F[]; fo: F[]; th: F[]; sh: F[]; hand: F[]; foot: F[] }
function bodyF(J: GJ, o: BO): BodyF {
  const k = J.k, g = J.g, b = o.belly ?? 0, ba = (o.arm ?? 1) * g, bl = (o.leg ?? 1) * g, nk = o.neck ?? 1;
  const { W, C, S, N, P, H } = J;
  const fem = !!o.fem;
  const tf: F[] = [
    ellF([0, W[1] + 0.06 * k + b * 0.012 * k, 0.008 * k + b * 0.07 * k], [(0.122 + b * 0.05) * k * g * (o.bellyW ?? 1), (0.1 + b * 0.045) * k, (0.088 + b * 0.075) * k * g]), // abdomen, belly
    ellF(C, [(fem ? 0.13 : 0.148) * k * g, (S[1] - W[1]) * 0.42, 0.1 * k * g], [-0.05, 0, 0]), // ribcage
    ellF([0, S[1] - 0.05 * k, -0.014 * k], [(fem ? 0.15 : 0.165) * k * g, 0.072 * k, 0.094 * k * g]), // upper chest and back
    capF([0, S[1] - 0.02 * k, -0.02 * k], [0, N[1] + 0.02 * k, -0.004 * k], 0.056 * k * nk, 0.048 * k * nk), // neck
  ];
  for (const s of [1, -1]) {
    tf.push(ellF([s * 0.088 * k * g, S[1] + 0.008 * k, -0.035 * k], [0.08 * k * g, 0.042 * k, 0.056 * k * g])); // trapezius
    tf.push(ellF([s * (S[0] + 0.004 * k), S[1] - 0.012 * k, -0.012 * k], [0.058 * k * ba, 0.064 * k, 0.062 * k * ba])); // shoulder cap
    tf.push(ellF([s * 0.112 * k * g, C[1] - 0.03 * k, -0.035 * k], [0.05 * k * g, 0.12 * k, 0.07 * k * g])); // lats
    if (o.bust) {
      // pendulous: low, heavy, resting on the belly
      tf.push(ellF([s * 0.07 * k * g, C[1] - 0.02 * k, 0.085 * k * g], [0.07 * k * g, 0.085 * k * o.bust, 0.06 * k * g], [0.35, 0, s * -0.12]));
    } else if (fem) tf.push(ellF([s * 0.06 * k * g, C[1] + 0.02 * k, 0.078 * k * g], [0.056 * k * g, 0.054 * k, 0.05 * k], [0.25, s * 0.25, 0]));
    else tf.push(ellF([s * 0.07 * k * g, C[1] + 0.06 * k, 0.07 * k * g], [0.074 * k * g, 0.052 * k, 0.04 * k * g], [0.12, 0, s * -0.12])); // pectoral
    tf.push(capF([s * 0.024 * k, N[1] - 0.02 * k, -0.005 * k], [s * 0.034 * k, S[1] - 0.02 * k, 0.06 * k * g], 0.019 * k * nk, 0.016 * k * nk)); // neck muscle
  }
  const TF = Un(0.03 * k, tf);
  const pf: F[] = [ellF([0, H[1] + 0.03 * k, -0.006 * k], [(fem ? 0.158 : 0.136) * k * g, 0.096 * k, 0.096 * k * g])];
  if (b > 0) pf.push(ellF([0, H[1] + 0.06 * k, 0.04 * k + b * 0.05 * k], [(0.11 + b * 0.04) * k * g * (o.bellyW ?? 1), 0.08 * k, (0.07 + b * 0.05) * k * g]));
  for (const s of [1, -1]) pf.push(ellF(fx(H, s), [0.08 * k * bl, 0.074 * k, 0.08 * k * bl]), ellF([s * 0.068 * k * g, H[1] - 0.014 * k, -0.07 * k * g], [0.074 * k * g, 0.086 * k, 0.064 * k * g]));
  const PF = Un(0.03 * k, pf);
  const up: F[] = [], fo: F[] = [], th: F[] = [], sh: F[] = [], hand: F[] = [], foot: F[] = [];
  for (const s of [1, -1]) {
    const Sa = fx(S, s), E = fx(J.E, s), Wr = fx(J.Wr, s);
    up.push(Un(0.022 * k, [ellF(add(Sa, [s * 0.012 * k, 0.002, 0]), [0.06 * k * ba, 0.062 * k, 0.064 * k * ba]), capF(Sa, E, 0.05 * k * ba, 0.038 * k * ba), ellF(add(L3(Sa, E, 0.46), [0, 0, 0.022 * k]), [0.042 * k * ba, 0.1 * k, 0.042 * k * ba]), ellF(add(L3(Sa, E, 0.4), [s * 0.004 * k, 0, -0.024 * k]), [0.045 * k * ba, 0.11 * k, 0.045 * k * ba])]));
    fo.push(Un(0.018 * k, [ellF(add(E, [0, 0, -0.01 * k]), [0.04 * k * ba, 0.04 * k, 0.042 * k * ba]), capF(E, Wr, 0.042 * k * ba, 0.027 * k * ba), ellF(add(L3(E, Wr, 0.27), [s * 0.008 * k, 0, 0.008 * k]), [0.047 * k * ba, 0.085 * k, 0.044 * k * ba])]));
    if (o.hand === 'paw') {
      // a lion's forepaw hanging at the side: a broad pad, four round toes, claws curled in
      const pw: F[] = [ellF(add(Wr, [0, -0.055 * k, 0.012 * k]), [0.042 * k * ba, 0.062 * k, 0.054 * k * ba])];
      for (let t = 0; t < 4; t++) pw.push(ellF(add(Wr, [-s * 0.004 * k, -0.112 * k, (-0.026 + t * 0.022) * k * ba + 0.012 * k]), [0.021 * k * ba, 0.026 * k, 0.017 * k * ba]));
      hand.push(Un(0.012 * k, pw));
    } else {
      // a relaxed hand: palm turned in, four fingers curling, the thumb forward
      const hf: F[] = [ellF(add(Wr, [0, -0.05 * k, 0.008 * k]), [0.021 * k * ba, 0.05 * k, 0.042 * k * ba])];
      for (let f = 0; f < 4; f++) {
        const z = (-0.026 + f * 0.017) * k * ba + 0.008 * k, ln = f === 0 ? 0.8 : f === 3 ? 0.88 : 1;
        const b0 = add(Wr, [0, -0.09 * k, z]), m = add(b0, [-s * 0.01 * k, -0.034 * k * ln, 0.004 * k]), e = add(m, [-s * 0.022 * k, -0.018 * k * ln, 0.004 * k]);
        hf.push(capF(b0, m, 0.0118 * k * ba, 0.0108 * k * ba), capF(m, e, 0.0108 * k * ba, 0.0094 * k * ba));
      }
      hf.push(capF(add(Wr, [-s * 0.006 * k, -0.03 * k, 0.034 * k]), add(Wr, [-s * 0.022 * k, -0.075 * k, 0.05 * k]), 0.0135 * k * ba, 0.0105 * k * ba));
      hand.push(Un(0.008 * k, hf));
    }
    const Hs = fx(H, s), Ks = fx(J.K, s), As = fx(J.A, s);
    const tl = (Hs[1] - Ks[1]) / (0.42 * k);
    th.push(Un(0.026 * k, [capF(Hs, Ks, 0.084 * k * bl, 0.054 * k * bl), ellF(add(L3(Hs, Ks, 0.4), [0, 0, 0.028 * k]), [0.066 * k * bl, 0.16 * k * tl, 0.066 * k * bl]), ellF(add(L3(Hs, Ks, 0.34), [s * 0.008 * k, 0, -0.03 * k]), [0.062 * k * bl, 0.15 * k * tl, 0.06 * k * bl]), ellF(Ks, [0.052 * k * bl, 0.05 * k, 0.054 * k * bl])]));
    const sl = (Ks[1] - As[1]) / (0.425 * k);
    sh.push(Un(0.02 * k, [ellF(add(Ks, [0, 0, 0.006 * k]), [0.052 * k * bl, 0.05 * k, 0.054 * k * bl]), capF(Ks, As, 0.049 * k * bl, 0.03 * k * bl), ellF(add(L3(Ks, As, 0.28), [0, 0, -0.03 * k]), [0.05 * k * bl, 0.12 * k * sl, 0.05 * k * bl])]));
    const ft: F[] = [];
    if (o.foot === 'paw') {
      ft.push(ellF(add(As, [0, -0.04 * k, 0.02 * k]), [0.058 * k * bl, 0.05 * k, 0.08 * k * bl]));
      for (let t = 0; t < 4; t++) ft.push(ellF(add(As, [(-0.036 + t * 0.024) * k * bl, -0.06 * k, 0.1 * k * bl]), [0.019 * k * bl, 0.024 * k, 0.024 * k * bl]));
    } else {
      ft.push(ellF(add(As, [0, -0.035 * k, -0.028 * k]), [0.034 * k * bl, 0.042 * k, 0.042 * k]));
      ft.push(loft([add(As, [0, -0.04 * k, -0.02 * k]), add(As, [s * 0.004 * k, -0.056 * k, 0.07 * k]), add(As, [s * 0.008 * k, -0.068 * k, 0.15 * k])], (t) => lerp(0.034, 0.042, t) * k * bl, (t) => lerp(0.036, 0.016, t) * k, { n: 2.4, N: 16 }).f);
      for (let t = 0; t < 5; t++) {
        const ox = (s * (0.02 - t * 0.011) + s * 0.006) * k * bl, len = t === 0 ? 0.034 : 0.028 - t * 0.002;
        ft.push(capF(add(As, [ox, -0.068 * k, 0.15 * k]), add(As, [ox * 1.1, -0.072 * k, (0.15 + len) * k]), (t === 0 ? 0.013 : 0.0095) * k, (t === 0 ? 0.012 : 0.0085) * k));
      }
    }
    const FT = Un(0.012 * k, ft);
    foot.push((x, y, z) => Math.max(FT(x, y, z), -y));
  }
  return { TF, PF, up, fo, th, sh, hand, foot };
}
const SIDE = ['l', 'r'];
/** create the body parts (pelvis root, torso, arms, legs) in the animator's names */
function bodyParts(cb: CB, J: GJ) {
  cb.p('pelvis', undefined, J.P);
  cb.p('torso', 'pelvis', J.W);
  for (const [i, s] of [1, -1].entries()) {
    cb.p('arm_' + SIDE[i], 'torso', fx(J.S, s));
    cb.p('fore_' + SIDE[i], 'arm_' + SIDE[i], fx(J.E, s));
    cb.p('thigh_' + SIDE[i], 'pelvis', fx(J.H, s));
    cb.p('shin_' + SIDE[i], 'thigh_' + SIDE[i], fx(J.K, s));
  }
}
interface Dress { [part: string]: Ly[] }
/** rasterise the body: skin layers plus the costume layers on each part */
function bodyRast(cb: CB, J: GJ, B: BodyF, skin: Paint, D: Dress, o: { hand?: Paint; foot?: Paint; noThigh?: boolean; shinBelow?: number } = {}) {
  const k = J.k, g = J.g, X = 0.42 * k * g;
  const Ls = (f: F, p: Paint = skin): Ly[] => [{ f, p }];
  lay(cb, 'torso', bx([-X, J.W[1] - 0.14 * k, -0.26 * k * g], [X, J.N[1] + 0.06 * k, 0.34 * k * g]), [...Ls(B.TF), ...(D.torso ?? [])]);
  lay(cb, 'pelvis', bx([-X, 0, -0.26 * k * g], [X, J.W[1] + 0.12 * k, 0.32 * k * g]), [...Ls(B.PF), ...(D.pelvis ?? [])]);
  for (const [i, s] of [1, -1].entries()) {
    const sd = SIDE[i];
    lay(cb, 'arm_' + sd, segBox(fx(J.S, s), fx(J.E, s), 0.1 * k * g), [...Ls(B.up[i]), ...(D['arm_' + sd] ?? [])]);
    lay(cb, 'fore_' + sd, segBox(fx(J.E, s), add(fx(J.Wr, s), [0, -0.16 * k, 0]), 0.1 * k * g), [...Ls(B.fo[i]), { f: B.hand[i], p: o.hand ?? skin }, ...(D['fore_' + sd] ?? [])]);
    const th: Ly[] = o.noThigh ? [] : Ls(B.th[i]);
    lay(cb, 'thigh_' + sd, segBox(fx(J.H, s), fx(J.K, s), 0.12 * k * g), [...th, ...(D['thigh_' + sd] ?? [])]);
    const sb = o.shinBelow;
    const shF = sb === undefined ? B.sh[i] : clip(B.sh[i], (_x, y) => y - sb);
    lay(cb, 'shin_' + sd, segBox(fx(J.K, s), add(fx(J.A, s), [0, -0.1 * k, 0.2 * k]), 0.1 * k * g), [...Ls(shF), { f: B.foot[i], p: o.foot ?? skin }, ...(D['shin_' + sd] ?? [])]);
  }
}

// ====================================================================== costume pieces
/** a flared skirt (kilt, sheath, pelt kilt) round a vertical axis from `top` down to `hem` */
function skirtF(top: number, hem: number, r0: [number, number], r1: [number, number], zc: number, hemWave?: (a: number) => number): F {
  return (x, y, z) => {
    const t = clamp((top - y) / (top - hem), 0, 1);
    const rx = lerp(r0[0], r1[0], t), rz = lerp(r0[1], r1[1], t);
    const q = Math.hypot(x / rx, (z - zc) / rz);
    const hm = hemWave ? hem + hemWave(Math.atan2(x, z - zc)) : hem;
    return Math.max((q - 1) * Math.min(rx, rz), y - top, hm - y);
  };
}
/** the broad usekh collar: bead rows hugging the torso round the neck; bands of ramps, the outer row
 *  of drop beads scalloped */
function usekh(TF: F, c0: V, rIn: number, rOut: number, bands: Ramp[], th: number, vs: number): Ly {
  const bw = (rOut - rIn) / bands.length;
  const rad = (x: number, y: number, z: number) => Math.hypot(x - c0[0], (y - c0[1]) * 0.75, (z - c0[2]) * 0.95);
  const f: F = (x, y, z) => {
    const r = rad(x, y, z), a = Math.atan2(x - c0[0], z - c0[2]);
    const ro = rOut - bw * 0.5 * (1 - Math.abs(Math.cos(a * 18)));
    return Math.max(TF(x, y, z) - th, rIn - r, r - ro, c0[1] - 0.3 - y);
  };
  const p: Paint = (x, y, z, n) => {
    const r = rad(x, y, z), a = Math.atan2(x - c0[0], z - c0[2]);
    const bi = clamp(Math.floor((r - rIn) / bw), 0, bands.length - 1), R = bands[bi];
    const c = tone(R, n, 0.1);
    const fb = (r - rIn) / bw - bi;
    if (fb < vs / bw) return shd(R, shd(R, c)); // the stringing thread between rows
    const col = (a * r) / (vs * (bi === bands.length - 1 ? 3 : 2));
    if (frac(col) < 0.34) return shd(R, c); // the gap between tube beads
    if (fb > 0.35 && fb < 0.6) return lit(R, c);
    return c;
  };
  return { f, p, b: -0.004 };
}
/** a jewelled band round a limb: the limb's own surface thickened, rows of gold and coloured beads */
function bandL(limb: F, a: V, b: V, at: number, w: number, th: number, R2: Ramp, vs: number): Ly {
  const axis = sub(b, a), L = Math.hypot(...axis), c = L3(a, b, at);
  const f = sliceOf(limb, th, c, axis, -w * 0.5, w * 0.5);
  const u = nrm(axis);
  const p: Paint = (x, y, z, n) => {
    const s = (x - c[0]) * u[0] + (y - c[1]) * u[1] + (z - c[2]) * u[2];
    const row = Math.floor((s + w * 0.5) / vs);
    const mid = Math.abs(s) < w * 0.22;
    if (mid) {
      const c2 = tone(R2, n, 0.1);
      return frac((Math.atan2(x - c[0], z - c[2]) * 0.05) / vs) < 0.4 ? shd(R2, c2) : c2;
    }
    const cg = tone(GOLDR, n, 0.12);
    return row % 2 === 0 ? shd(GOLDR, cg) : cg;
  };
  void L;
  return { f, p, b: -0.003 };
}
/** a plume (ostrich feather) standing from b: a flat vane, its tip curling forward */
function plume(b: V, h: number, w: number, lean: number, bands: Ramp[], vs: number, th = 0.009): Ly {
  const L = loft([b, add(b, [lean * 0.25, h * 0.3, 0]), add(b, [lean * 0.6, h * 0.62, -0.004]), add(b, [lean * 0.92, h * 0.88, 0.008]), add(b, [lean, h, 0.04])], (t) => w * (t < 0.12 ? lerp(0.35, 0.8, t / 0.12) : t < 0.8 ? lerp(0.8, 1, (t - 0.12) / 0.68) : lerp(1, 0.6, (t - 0.8) / 0.2)), () => th, { ref: [1, 0, 0], n: 2.6, N: 30 });
  return { f: L.f, p: (x, y, z, n) => { const [t, u] = L.at(x, y, z); return plumeC(t, u, h, vs, bands, n); }, box: bx([b[0] - w - Math.abs(lean) - 0.03, b[1] - 0.02, b[2] - 0.05], [b[0] + w + Math.abs(lean) + 0.03, b[1] + h + 0.04, b[2] + 0.08]) };
}
/** a modius: a gold drum crown with an inlaid frieze (lapis and carnelian blocks between gold ribs) */
function modius(c: V, r: number, h: number, vs: number, frieze: Ramp[] = [LAPR, CARR]): Ly {
  const f = cylY(c, r, h, r * 0.92);
  const top = c[1] + h, bot = c[1] - h;
  return {
    f,
    p: (x, y, z, n) => {
      const cg = tone(GOLDR, n, 0.1);
      if (n[1] > 0.7 || y > top - vs * 1.5 || y < bot + vs * 1.5) return y > top - vs * 0.8 || y < bot + vs * 0.8 ? cg : shd(GOLDR, cg);
      const a = (Math.atan2(x - c[0], z - c[2]) * r) / vs, cell = Math.floor(a / 4), fa = a - cell * 4;
      if (fa < 1) return lit(GOLDR, cg);
      const R = frieze[((cell % frieze.length) + frieze.length) % frieze.length];
      return tone(R, n, 0.08);
    },
    box: boxAround(c, [r + 0.02, h + 0.02, r + 0.02]),
  };
}
/** the modelled eyes: the socket carved from the head, an eyeball with iris, pupil and light catch on its
 *  own fine grid, and a real upper lid (and a lower one) sculpted round it with a lash line */
interface EyeO { c: V; r: V; rot: V; I: Iris; sclera?: number; lid: number; low?: number; skin: Ramp; lash?: number; pupil?: 'round' | 'bar' | 'big'; vs: number; sock?: number }
function eyesOf(cb: CB, part: string, E: EyeO) {
  for (const s of [1, -1]) {
    const ec = fx(E.c, s), rr: V = [E.rot[0], s * E.rot[1], s * E.rot[2]];
    const R = E.r, sk = E.sock ?? 1.28;
    carve(cb.get(part).s, boxAround(ec, Math.max(...R) * 1.6), ellF(ec, mul(R, sk), rr));
    const nm = s > 0 ? 'eye_l' : 'eye_r';
    cb.p(nm, part, ec, E.vs);
    const Lc = toLocal(ec, rr);
    const ball = ellF(ec, R, rr), shell = ellF(ec, mul(R, 1.22), rr);
    const lidF: F = (x, y, z) => {
      const l = Lc(x, y, z), v = l[1] / R[1];
      const upr = (E.lid - v) * R[1], lwr = E.low !== undefined ? (v - E.low) * R[1] : 1;
      return Math.max(shell(x, y, z), Math.min(upr, lwr), -l[2] - R[2] * 0.6);
    };
    const I = E.I, pr = E.pupil === 'big' ? 0.42 : 0.3;
    cb.rast(nm, boxAround(ec, Math.max(...R) * 1.4), (x, y, z) => Math.min(ball(x, y, z), lidF(x, y, z)), (x, y, z, n) => {
      const l = Lc(x, y, z);
      if (ball(x, y, z) > 0.0006) {
        const v = l[1] / R[1];
        if (v > E.lid && v < E.lid + 0.32) return E.lash ?? LASH;
        if (E.low !== undefined && v < E.low && v > E.low - 0.22) return shd(E.skin, tone(E.skin, n, 0));
        return tone(E.skin, n, 0.06);
      }
      if (l[2] < R[2] * 0.15) return I.dk;
      const u = l[0] / R[0], v = l[1] / R[1], rq = Math.hypot(u, v);
      if (u > 0.08 && u < 0.46 && v > 0.12 && v < 0.5) return CATCH;
      if (E.pupil === 'bar' ? Math.abs(v) < 0.17 && Math.abs(u) < 0.6 : rq < pr) return I.pupil;
      if (rq < 0.62) return I.lt;
      if (rq < 0.82 || E.sclera === undefined) return I.base;
      return rq < 0.9 ? I.dk : E.sclera;
    });
  }
}
/** the rim round each carved socket, painted as lid skin / kohl on the head surface */
const rimOf = (E: EyeO, w: number): F => {
  const fs = [1, -1].map((s) => ellF(fx(E.c, s), add(mul(E.r, E.sock ?? 1.28), [w, w, w]), [E.rot[0], s * E.rot[1], s * E.rot[2]]));
  return (x, y, z) => Math.min(fs[0](x, y, z), fs[1](x, y, z));
};
const cache = new Map<string, RigSpec>();
function memo(key: string, make: () => RigSpec) {
  let r = cache.get(key);
  if (!r) cache.set(key, (r = make()));
  return r;
}

// ====================================================================== the gods
const minus = (f: F, g: F, k = 0.002): F => (x, y, z) => smax(f(x, y, z), -g(x, y, z), k);
const BES_SKIN = R5(0xf0b47a, 0xd8945a, 0xb8743e, 0x8a5028, 0x522c12);
const BES_FACE = R5(0xffd896, 0xf2b866, 0xd8963e, 0xa86a26, 0x6a4012);
const MANE_F = R5(0xf6b45c, 0xe08c34, 0xbc6620, 0x8a4412, 0x522408);
const MANE_B = R5(0xd27c30, 0xae5a1c, 0x86400e, 0x5e2a08, 0x361604);
const PELT = R5(0xffe09a, 0xf6c366, 0xdc9e3c, 0xa87024, 0x6a4412);
const SPOT = 0x2a170a;
const NOSE = R5(0x9a5a3a, 0x7a4028, 0x5a2c1a, 0x3e1c10, 0x220e08);
const PAD = R5(0xfff6e0, 0xf8e4bc, 0xe8c896, 0xbc9a68, 0x7a6040);
const AMBER: Iris = { lt: 0xffd27a, base: 0xe89a26, dk: 0x8a4c0e, pupil: 0x0a0606 };

/** a leopard pelt surface: rosettes over gold, plane-shaded */
const peltP = (vs: number): Paint => (x, y, z, n) => {
  const c = tone(PELT, n, 0.06);
  const [a, b] = faceUV(x, y, z, n);
  const k = rosetteK(a, b, vs, 13);
  if (k === 3) return SPOT;
  if (k === 1) return shd(PELT, c);
  return locks(a, b, vs, 3, 7) === 1 ? shd(PELT, c) : c;
};

/** BES: the jolly dwarf protector, terror of snakes and bandits */
export function besRig(): RigSpec {
  return memo('bes', () => {
    const vs = 1 / 76, hvs = 1 / 128;
    const cb = new CB('myth_bes', vs);
    const O: BO = { legs: 0.62, tor: 0.92, arms: 0.84, g: 1.32, belly: 1.25, bandy: 0.035, arm: 1.08, leg: 1.12, hand: 'hand', foot: 'bare', neck: 1.25, neckLen: 0.7 };
    const J = joints(1.22, O), k = J.k, g = J.g;
    const B = bodyF(J, O);
    bodyParts(cb, J);
    const skin = skinP(BES_SKIN, vs);
    const D: Dress = {};
    // the leopard pelt down his back, its forelegs knotted on his chest, their paws hanging
    const hemY = J.W[1] + 0.05 * k;
    const peltBack = clip((x, y, z) => B.TF(x, y, z) - 0.02 * k, (x, y, z) => Math.max(z + 0.01 * k, hemY + 0.02 * k * tri(x * 9) - y));
    const knot: V = [0, J.S[1] - 0.075 * k, 0.118 * k * g];
    const legsF: F[] = [ellF(knot, [0.04 * k, 0.034 * k, 0.03 * k])];
    for (const s of [1, -1]) {
      legsF.push(capF([s * 0.12 * k * g, J.S[1] + 0.04 * k, -0.03 * k], [s * 0.1 * k * g, J.S[1] + 0.02 * k, 0.06 * k * g], 0.024 * k, 0.022 * k));
      legsF.push(capF([s * 0.1 * k * g, J.S[1] + 0.02 * k, 0.06 * k * g], add(knot, [s * 0.02 * k, 0.01 * k, 0]), 0.022 * k, 0.02 * k));
      legsF.push(capF(add(knot, [s * 0.025 * k, -0.01 * k, 0.01 * k]), [s * 0.06 * k, J.S[1] - 0.2 * k, 0.15 * k * g], 0.017 * k, 0.014 * k));
      legsF.push(ellF([s * 0.062 * k, J.S[1] - 0.225 * k, 0.152 * k * g], [0.022 * k, 0.028 * k, 0.02 * k]));
    }
    const peltLegs = Un(0.01 * k, legsF);
    const pawTips: F = (x, y, z) => (y < J.S[1] - 0.235 * k && z > 0.14 * k * g ? Math.abs(frac(x / (vs * 3)) - 0.5) * 2 - 0.5 : 1);
    D.torso = [
      { f: peltBack, p: peltP(vs), b: -0.004 },
      { f: peltLegs, p: (x, y, z, n, d) => (pawTips(x, y, z) < 0 ? CLAW.sh : peltP(vs)(x, y, z, n, d)), b: -0.004 },
      usekh(B.TF, [0, J.S[1] + 0.03 * k, -0.01 * k], 0.07 * k, 0.11 * k, [GOLDR, CARR], 0.012 * k, vs),
    ];
    // the pelt kilt, dagged at the hem, on a gold belt inlaid with lapis
    const kTop = J.W[1] - 0.02 * k, kHem = J.H[1] - 0.2 * k, zc = 0.012 * k;
    const kilt = skirtF(kTop, kHem, [0.15 * k * g, 0.13 * k * g], [0.21 * k * g, 0.17 * k * g], zc, (a) => 0.018 * k * tri(a * 2.6));
    const belt = skirtF(kTop + 0.021 * k, kTop - 0.027 * k, [0.158 * k * g, 0.142 * k * g], [0.166 * k * g, 0.146 * k * g], zc);
    D.pelvis = [
      { f: kilt, p: peltP(vs), b: -0.004 },
      { f: belt, p: (x, y, z, n) => { const a = (Math.atan2(x, z - zc) * 0.16 * k) / vs; const cg = tone(GOLDR, n, 0.1); return Math.abs(y - kTop + 0.003 * k) < 0.01 * k && frac(a / 5) > 0.3 ? tone(LAPR, n, 0.1) : frac(a / 5) < 0.2 ? shd(GOLDR, cg) : cg; }, b: -0.006 },
    ];
    // jewellery: carnelian armlets, turquoise bracelets, gold anklets
    for (const [i, s] of [1, -1].entries()) {
      const sd = SIDE[i];
      D['arm_' + sd] = [bandL(B.up[i], fx(J.S, s), fx(J.E, s), 0.42, 0.04 * k, 0.008 * k, CARR, vs)];
      D['fore_' + sd] = [bandL(B.fo[i], fx(J.E, s), fx(J.Wr, s), 0.9, 0.05 * k, 0.008 * k, TURR, vs)];
      D['shin_' + sd] = [bandL(B.sh[i], fx(J.K, s), fx(J.A, s), 0.82, 0.04 * k, 0.008 * k, LAPR, vs)];
    }
    bodyRast(cb, J, B, skin, D);
    // the lion tail behind, its dark tuft on the sand
    const tp: V = [0, J.H[1] + 0.03 * k, -0.15 * k * g];
    cb.p('tail', 'pelvis', tp);
    const tail = Un(0.01, [capF(tp, [0.01, J.H[1] - 0.1 * k, -0.24 * k * g], 0.028 * k, 0.024 * k), capF([0.01, J.H[1] - 0.1 * k, -0.24 * k * g], [0.03, 0.1, -0.24 * k * g], 0.024 * k, 0.02 * k), capF([0.03, 0.1, -0.24 * k * g], [0.04, 0.04, -0.17 * k * g], 0.02 * k, 0.018 * k)]);
    const tuft = ellF([0.042, 0.05, -0.17 * k * g], [0.04 * k, 0.05 * k, 0.04 * k], [0.6, 0, 0]);
    lay(cb, 'tail', bx([-0.1, 0, -0.32], [0.14, J.H[1] + 0.1, -0.05]), [{ f: tail, p: furP(PELT, vs, 3, 6) }, { f: (x, y, z) => Math.max(tuft(x, y, z), -y), p: furP(MANE_B, vs, 3, 5), b: -0.003 }]);

    // ---------------------------------------------------------------- the lion head
    const hc: V = add(J.N, [0, 0.115, 0.03]);
    const h = (v: V) => add(hc, v);
    cb.p('head', 'torso', J.N, hvs);
    const face = Un(0.022, [
      ellF(h([0, 0.035, -0.025]), [0.1, 0.095, 0.095]), ellF(h([0, -0.005, 0.04]), [0.098, 0.09, 0.07]),
      ellF(h([0, 0.048, 0.098]), [0.024, 0.017, 0.014]),
      ...[1, -1].flatMap((s) => [capF(h([s * 0.078, 0.042, 0.074]), h([s * 0.02, 0.038, 0.102]), 0.022, 0.017), ellF(h([s * 0.068, -0.03, 0.08]), [0.044, 0.04, 0.038]), ellF(h([s * 0.03, -0.056, 0.114]), [0.036, 0.024, 0.03])]),
    ]);
    const nose = Un(0.012, [loft([h([0, 0.036, 0.1]), h([0, 0.0, 0.127]), h([0, -0.026, 0.142])], (t) => lerp(0.018, 0.04, t), (t) => lerp(0.018, 0.026, t), { n: 2.2, N: 14 }).f, ...[1, -1].map((s) => ellF(h([s * 0.033, -0.03, 0.124]), [0.024, 0.02, 0.022]))]);
    const ears = [1, -1].map((s) => ellF(h([s * 0.104, 0.088, 0.0]), [0.034, 0.038, 0.016], [0, s * 0.45, s * 0.35]));
    const earIn = [1, -1].map((s) => ellF(h([s * 0.106, 0.086, 0.012]), [0.02, 0.025, 0.012], [0, s * 0.45, s * 0.35]));
    // the sunburst mane: two rings of tapering rays round the face, the back one longer and darker
    const MO = h([0, 0.0, -0.04]);
    const rays: F[] = [ellF(add(MO, [0, 0.01, -0.03]), [0.15, 0.15, 0.07])];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, back = i & 1;
      if (Math.cos(a) < -0.5) continue;
      const r0 = 0.085, r1 = 0.2 + back * 0.03;
      rays.push(capF(add(MO, [Math.sin(a) * r0, Math.cos(a) * r0 * 0.95, 0]), add(MO, [Math.sin(a) * r1, Math.cos(a) * r1 * 0.95, -0.035 - back * 0.03]), 0.05, 0.02));
    }
    const mane = Un(0.018, rays);
    const maneP: Paint = (x, y, z, n) => {
      const R = z > MO[2] - 0.035 ? MANE_F : MANE_B;
      const c = tone(R, n, 0.06);
      const th = (Math.atan2(x - MO[0], y - MO[1]) / (Math.PI * 2)) * 26, f = Math.abs(frac(th) - 0.5) * 2;
      const d = Math.hypot(x - MO[0], y - MO[1]);
      if (f < 0.16) return shd(R, shd(R, c));
      if (f > 0.84) return lit(R, c);
      if (frac((d + f * 0.012) / (hvs * 3)) < 0.3) return shd(R, c);
      return d > 0.19 ? shd(R, c) : c;
    };
    // the jaw: chin and lower lip, the tongue lolling out over the curled beard
    const jawP: V = h([0, -0.055, 0.02]);
    cb.p('jaw', 'head', jawP, hvs);
    const chin = ellF(h([0, -0.09, 0.074]), [0.07, 0.034, 0.052]);
    const tongue = loft([h([0, -0.07, 0.1]), h([0, -0.094, 0.135]), h([0, -0.128, 0.145]), h([0, -0.156, 0.134])], (t) => lerp(0.026, 0.02, t), () => 0.011, { n: 2.4, N: 16 });
    const locksF: F[] = [];
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.024, d = 1 - Math.abs(i - 4) / 5, zz = 0.072 - Math.abs(x) * 0.35;
      const p0 = h([x, -0.1, zz]), p1 = h([x * 1.15, -0.15 - d * 0.03, zz + 0.006]), p2 = h([x * 1.1, -0.2 - d * 0.06, zz - 0.008]), p3 = h([x * 1.05 + 0.006, -0.212 - d * 0.06, zz + 0.022]);
      locksF.push(capF(p0, p1, 0.021, 0.017), capF(p1, p2, 0.017, 0.012), capF(p2, p3, 0.012, 0.009));
    }
    const beard = Un(0.008, locksF);
    const JF: F = (x, y, z) => Math.min(chin(x, y, z), tongue.f(x, y, z), beard(x, y, z));
    const mouth = ellF(h([0, -0.071, 0.098]), [0.058, 0.014, 0.05]);
    const HF0 = Un(0.014, [face, nose, mane, ...ears]);
    const HF = minus(minus(HF0, JF), mouth);
    const eye: EyeO = { c: h([0.042, 0.014, 0.1]), r: [0.019, 0.017, 0.014], rot: [0, 0.38, 0], I: AMBER, lid: 0.28, low: -0.72, skin: BES_FACE, vs: 1 / 260, sock: 1.3 };
    const rim = rimOf(eye, 0.0035);
    const faceP = furP(BES_FACE, hvs, 3, 5, 0.05);
    lay(cb, 'head', bx(h([-0.27, -0.2, -0.17]), h([0.27, 0.27, 0.2])), [{
      f: HF,
      p: (x, y, z, n, d) => {
        if (mouth(x, y, z) < hvs * 1.6) return n[1] < -0.3 && z > hc[2] + 0.115 ? (frac(x / (hvs * 2.5)) < 0.3 ? IVR.sh : IVR.lt) : MOUTH;
        if (rim(x, y, z) < 0) return NOSE.dk;
        const ear = Math.min(ears[0](x, y, z), ears[1](x, y, z));
        if (ear < hvs * 0.5 && Math.min(earIn[0](x, y, z), earIn[1](x, y, z)) < 0) return tone(NOSE, n, 0.1);
        if (mane(x, y, z) < Math.min(face(x, y, z), nose(x, y, z), ear) - hvs * 0.3) return maneP(x, y, z, n, d);
        if (nose(x, y, z) < face(x, y, z) - hvs * 0.2 && y < hc[1] - 0.008) {
          const c = tone(NOSE, n, 0.08);
          if (y < hc[1] - 0.03 && Math.abs(Math.abs(x) - 0.026) < 0.009 && n[1] < 0.2) return NOSE.dk; // nostrils
          return c;
        }
        if (y < hc[1] - 0.035 && z > hc[2] + 0.09) {
          const c = tone(PAD, n, 0.05);
          return punct(x, y, hvs, 3) && Math.abs(x) > 0.012 ? shd(PAD, shd(PAD, c)) : c; // whisker pores
        }
        if (y > hc[1] + 0.05 && y < hc[1] + 0.095 && z > hc[2] + 0.06 && frac((y - hc[1] + Math.abs(x) * 0.3) / (hvs * 3)) < 0.34) return shd(BES_FACE, tone(BES_FACE, n, 0.05)); // furrowed brow
        return faceP(x, y, z, n, d);
      },
    }]);
    const beardP = furP(MANE_F, hvs, 3, 6, 0.06);
    lay(cb, 'jaw', bx(h([-0.14, -0.3, -0.02]), h([0.14, -0.03, 0.19])), [
      { f: chin, p: (x, y, z, n, d) => (n[1] > 0.4 && mouth(x, y, z) < hvs * 2 ? GUM : faceP(x, y, z, n, d)) },
      { f: beard, p: (x, y, z, n, d) => (frac((y - hc[1]) / (hvs * 4) + Math.abs(x) * 9) < 0.25 ? shd(MANE_F, tone(MANE_F, n)) : beardP(x, y, z, n, d)), b: 0.002 },
      { f: tongue.f, p: (x, y, z, n) => (Math.abs(x) < hvs * 0.6 && n[2] > 0.2 ? TONGUE_SH : n[1] < -0.2 ? TONGUE_SH : TONGUE), b: -0.004 },
    ]);
    eyesOf(cb, 'head', eye);
    // the crown: a gold modius and five banded ostrich plumes
    const crP = h([0, 0.11, -0.02]);
    cb.p('crown', 'head', crP, hvs);
    const md = modius(h([0, 0.118, -0.02]), 0.074, 0.022, hvs);
    const bands = [PGREEN, PLUME_W, RED, LAPR];
    const pl: Ly[] = [md];
    for (let i = 0; i < 5; i++) {
      const bs = [...bands.slice(i % 4), ...bands.slice(0, i % 4)];
      pl.push(plume(h([(i - 2) * 0.03, 0.135, -0.02 + Math.abs(i - 2) * -0.004]), 0.3 - Math.abs(i - 2) * 0.034, 0.022, (i - 2) * 0.034, bs, hvs, 0.008));
    }
    lay(cb, 'crown', boxAround(crP, 0.05), pl);
    // the frame drum in his left hand, the curved bronze knife in his right
    const Lw = J.Wr, dc: V = add(Lw, [0.07 * k + 0.03, -0.085 * k, 0.03]);
    cb.p('drum', 'fore_l', add(Lw, [0, -0.08 * k, 0]));
    const DR = 0.15, drum = cylX(dc, DR, 0.026);
    lay(cb, 'drum', boxAround(dc, DR + 0.03), [{
      f: drum,
      p: (x, y, z, n) => {
        const r = Math.hypot(y - dc[1], z - dc[2]);
        if (Math.abs(x - dc[0]) > 0.02 && r < DR - 0.014) {
          // the painted hide: a red ring and an eight-petal rosette
          const c = tone(HIDE, n, 0.1), a = Math.atan2(y - dc[1], z - dc[2]);
          if (Math.abs(r - DR * 0.72) < vs * 0.8) return tone(RED, n, 0.1);
          const pet = r < DR * 0.55 && r > DR * 0.1 && Math.abs(Math.sin(a * 4)) * DR * 0.5 > r - DR * 0.1 - 0.0;
          if (pet) return frac(r / (vs * 2)) < 0.5 ? tone(CARR, n, 0.1) : tone(RED, n, 0.1);
          if (r < DR * 0.1) return tone(LAPR, n, 0.1);
          return frac((r + a * 0.01) / (vs * 3)) < 0.2 ? shd(HIDE, c) : c;
        }
        const a = (Math.atan2(y - dc[1], z - dc[2]) * DR) / vs;
        if (frac(a / 6) < 0.2 && Math.abs(x - dc[0]) < 0.008) return tone(GOLDR, n, 0.1); // the tacks
        const c = tone(WOOD, n, 0.06);
        return frac((x - dc[0]) / (vs * 2)) < 0.5 ? shd(WOOD, c) : c;
      },
    }]);
    const Rw = fx(J.Wr, -1), gp: V = add(Rw, [-0.006 * k, -0.075 * k, 0.012 * k]);
    cb.p('held', 'fore_r', gp);
    const handle = capF(add(gp, [0, 0, -0.045]), add(gp, [0, 0.0, 0.045]), 0.014, 0.013);
    const blade = loft([add(gp, [0, 0, 0.04]), add(gp, [0, 0.03, 0.12]), add(gp, [0, 0.11, 0.17]), add(gp, [0, 0.2, 0.15]), add(gp, [0, 0.25, 0.11])], () => 0.0055, (t) => lerp(0.03, 0.004, t), { ref: [1, 0, 0], n: 2.2, N: 24 });
    lay(cb, 'held', boxAround(add(gp, [0, 0.12, 0.08]), 0.22), [
      { f: handle, p: (x, y, z, n) => (frac((z - gp[2]) / (vs * 2)) < 0.5 ? shd(WOOD, tone(WOOD, n)) : tone(GOLDR, n, 0.1)) },
      { f: blade.f, p: (x, y, z, n) => { const [, , v] = blade.at(x, y, z); const c = tone(BRONZE, n, 0.12); return Math.abs(v) < vs * 0.6 ? shd(BRONZE, c) : v > 0.012 ? lit(BRONZE, c) : c; } },
    ]);
    return cb.build({ height: cb.topY(), hatTop: cb.topY(), radius: 0.36, hipY: J.H[1], shoulderY: J.S[1], eye: hc, talk: 'jaw' });
  });
}

const HIPPO = R5(0xc6b0b6, 0xa48c94, 0x826c76, 0x5e4c56, 0x382c34);
const HPINK = R5(0xf6c4b4, 0xe2a294, 0xc47e72, 0x925a50, 0x5a3430);
const CROC = R5(0xb4c27a, 0x8ea25a, 0x6a7e40, 0x4a5a2c, 0x2a3418);
const CBELLY = R5(0xfaf0c4, 0xe8d8a0, 0xccb87c, 0x9e8a58, 0x645634);
const LION = R5(0xffd896, 0xf2b866, 0xd8963e, 0xa86a26, 0x6a4012);
const BROWN: Iris = { lt: 0xc88a4a, base: 0x8a5426, dk: 0x46260e, pupil: 0x080404 };

const hideP = (R: Ramp, vs: number, p = 6): Paint => (x, y, z, n) => {
  const c = tone(R, n, 0.04);
  const [a, b] = faceUV(x, y, z, n);
  const k = hideK(a, b, vs, p);
  return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
};
/** crocodile hide: rows of square scutes with a keel ridge lit down each, belly scales paler */
const crocP = (vs: number): Paint => (x, y, z, n) => {
  const c = tone(CROC, n, 0.05);
  const [a, b] = faceUV(x, y, z, n);
  const k = scute(a, b, vs, 6, 5);
  if (k === 1) return shd(CROC, shd(CROC, c));
  if (k === 2) return lit(CROC, c);
  const A = a / vs;
  return c;
};

/** TAWERET: the hippo mother, who keeps the cradle and bites the dark */
export function taweretRig(): RigSpec {
  return memo('taweret', () => {
    const vs = 1 / 48, hvs = 1 / 78;
    const cb = new CB('myth_taweret', vs);
    const O: BO = { fem: true, legs: 0.86, g: 1.36, belly: 1.5, bellyW: 0.8, bust: 1.0, hand: 'paw', foot: 'paw', arm: 1.12, leg: 1.18, neck: 1.7, neckLen: 0.8 };
    const J = joints(2.0, O), k = J.k, g = J.g;
    const B = bodyF(J, O);
    bodyParts(cb, J);
    const hippo = hideP(HIPPO, vs, 7), pinkP = hideP(HPINK, vs, 8);
    const skin: Paint = (x, y, z, n, d) => (z > 0.09 * k * g && y < J.C[1] + 0.06 * k && y > J.W[1] - 0.05 * k && Math.abs(x) < 0.17 * k * g ? pinkP(x, y, z, n, d) : hippo(x, y, z, n, d));
    const lionP = furP(LION, vs, 3, 6);
    const D: Dress = {};
    // the crocodile down her back, ridged with keeled scutes from the nape to the tail root
    const back = (f: F, z0: number, y0: number, y1: number): F => clip((x, y, z) => f(x, y, z) - 0.03 * k, (x, y, z) => Math.max(z - z0 + Math.abs(x) * 0.25, y0 - y, y - y1));
    const keels: F[] = [];
    for (let i = 0; i < 11; i++) {
      const y = J.N[1] + 0.02 * k - i * 0.075 * k;
      const zb = -0.17 * k * g - Math.sin((i / 10) * Math.PI) * 0.035 * k;
      for (const s of [1, -1]) keels.push(ellF([s * 0.03 * k, y, zb], [0.018 * k, 0.026 * k, 0.03 * k]));
    }
    const keelF = Un(0.006, keels);
    const sp = crocP(vs);
    D.torso = [
      { f: back(B.TF, -0.04 * k * g, J.W[1] - 0.05 * k, J.N[1] + 0.06 * k), p: sp, b: -0.004 },
      { f: keelF, p: (x, y, z, n) => lit(CROC, tone(CROC, n, 0.1)), b: -0.006 },
      usekh(B.TF, [0, J.S[1] + 0.04 * k, -0.01 * k], 0.085 * k, 0.17 * k, [GOLDR, TURR, CARR, LAPR, GOLDR], 0.014 * k, vs),
    ];
    // the wig's two lappets falling over her shoulders onto the breast, banded in gold at the ends
    for (const s of [1, -1]) {
      const L = loft([[s * 0.13 * k, J.N[1] + 0.05 * k, 0.02 * k], [s * 0.16 * k * g, J.S[1] - 0.02 * k, 0.07 * k * g], [s * 0.15 * k * g, J.C[1] + 0.04 * k, 0.12 * k * g]], (t) => lerp(0.055, 0.07, t) * k, () => 0.03 * k, { ref: [0, 0, 1], n: 3, N: 18 });
      D.torso.push({ f: L.f, p: (x, y, z, n) => { const [t, u] = L.at(x, y, z); const c = tone(WIGR, n, 0.1); if (t > 0.86) return frac(t * 40) < 0.4 ? shd(GOLDR, tone(GOLDR, n, 0.1)) : tone(GOLDR, n, 0.1); return frac(u / (vs * 2.5)) < 0.4 ? shd(WIGR, c) : c; }, b: -0.008 });
    }
    D.pelvis = [{ f: back(B.PF, -0.05 * k * g, J.H[1] - 0.06 * k, J.W[1] + 0.1 * k), p: sp, b: -0.004 }];
    // gold bracelets and anklets, dark curled claws on the lion paws
    for (const [i, s] of [1, -1].entries()) {
      const sd = SIDE[i], Wr = fx(J.Wr, s), A = fx(J.A, s);
      const cl: F[] = [];
      for (let t = 0; t < 4; t++) {
        const toe = add(Wr, [-s * 0.004 * k, -0.112 * k, (-0.026 + t * 0.022) * k * 1.12 * g + 0.012 * k]);
        cl.push(capF(add(toe, [-s * 0.008 * k, -0.018 * k, 0]), add(toe, [-s * 0.022 * k, -0.03 * k, 0.002]), 0.008 * k, 0.003 * k));
      }
      D['fore_' + sd] = [bandL(B.fo[i], fx(J.E, s), Wr, 0.86, 0.06 * k, 0.01 * k, LAPR, vs), { f: Un(0, cl), p: (x, y, z, n) => tone(CLAW, n, 0.1), b: -0.004 }];
      const fc: F[] = [];
      for (let t = 0; t < 4; t++) {
        const toe = add(A, [(-0.036 + t * 0.024) * k * 1.18 * g, -0.06 * k, 0.1 * k * 1.18 * g]);
        fc.push(capF(add(toe, [0, -0.006 * k, 0.02 * k]), add(toe, [0, -0.02 * k, 0.034 * k]), 0.008 * k, 0.003 * k));
      }
      D['shin_' + sd] = [bandL(B.sh[i], fx(J.K, s), A, 0.82, 0.05 * k, 0.01 * k, GOLDR, vs), { f: (x, y, z) => Math.max(Un(0, fc)(x, y, z), -y), p: (x, y, z, n) => tone(CLAW, n, 0.1), b: -0.004 }];
    }
    bodyRast(cb, J, B, skin, D, { hand: lionP, foot: lionP });
    // the crocodile tail: heavy at the root, down to the sand and away to one side
    const tp: V = [0, J.H[1] + 0.02 * k, -0.15 * k * g];
    cb.p('tail', 'pelvis', tp);
    const T = tubeF([tp, [0, J.K[1] + 0.08, -0.34 * k * g], [0.06, 0.14, -0.5 * k * g], [0.22, 0.08, -0.74 * k * g], [0.4, 0.05, -0.84 * k * g]], 0.118 * k, 0.025, 28);
    const tcrest: F[] = [];
    for (let i = 2; i < 26; i += 2) {
      const p = T.pts[i], r = 0.118 * k + (0.025 - 0.118 * k) * (i / 27);
      for (const s of [1, -1]) tcrest.push(ellF(add(p, [s * r * 0.35, r * 0.85, 0]), [r * 0.16, r * 0.3, r * 0.22]));
    }
    const crestF = Un(0.004, tcrest);
    lay(cb, 'tail', bx([-0.2, 0, -1.3], [0.7, J.H[1] + 0.2, 0]), [
      { f: (x, y, z) => Math.max(T.f(x, y, z), -y), p: (x, y, z, n, d) => (n[1] < -0.35 ? hideP(CBELLY, vs, 4)(x, y, z, n, d) : sp(x, y, z, n, d)) },
      { f: crestF, p: (x, y, z, n) => lit(CROC, tone(CROC, n, 0.1)), b: -0.004 },
    ]);

    // ---------------------------------------------------------------- the hippo head
    const sH = 1.22, N = J.N;
    const h = (v: V): V => add(N, [v[0] * sH, v[1] * sH + 0.02, v[2] * sH + 0.02]);
    const hr = (r: V): V => mul(r, sH);
    cb.p('head', 'torso', N, hvs);
    const parts: F[] = [ellF(h([0, 0.11, -0.05]), hr([0.12, 0.1, 0.11])), capF(h([0, 0.15, 0.0]), h([0, 0.125, 0.2]), 0.078 * sH, 0.07 * sH), ellF(h([0, 0.08, 0.17]), hr([0.15, 0.088, 0.13])), ellF(h([0, 0.17, -0.02]), hr([0.1, 0.07, 0.09]))];
    const knobs: F[] = [], ears: F[] = [];
    for (const s of [1, -1]) {
      parts.push(ellF(h([s * 0.09, 0.05, 0.22]), hr([0.088, 0.074, 0.1]))); // lip pad
      const nk = ellF(h([s * 0.046, 0.152, 0.27]), hr([0.037, 0.026, 0.031]));
      const ek = ellF(h([s * 0.078, 0.2, 0.05]), hr([0.044, 0.038, 0.044]));
      const er = ellF(h([s * 0.088, 0.25, -0.06]), hr([0.024, 0.034, 0.016]), [0.3, 0, s * -0.4]);
      parts.push(nk, ek, er);
      knobs.push(nk);
      ears.push(er);
    }
    const HF0 = Un(0.04 * sH, parts);
    const jawF = Un(0.03 * sH, [ellF(h([0, 0.0, 0.13]), hr([0.15, 0.06, 0.16])), ...[1, -1].map((s) => ellF(h([s * 0.085, -0.004, 0.22]), hr([0.076, 0.056, 0.076])))]);
    const tusks = [1, -1].map((s) => loft([h([s * 0.088, 0.02, 0.24]), h([s * 0.084, 0.06, 0.27]), h([s * 0.07, 0.094, 0.274])], (t) => lerp(0.018, 0.005, t) * sH, (t) => lerp(0.018, 0.005, t) * sH, { n: 2, N: 16 }).f);
    const tuskF: F = (x, y, z) => Math.min(tusks[0](x, y, z), tusks[1](x, y, z));
    // the tripartite wig over the crown and nape, the ears through it
    const wig = clip(ellF(h([0, 0.13, -0.09]), hr([0.165, 0.13, 0.15])), (x, y, z) => Math.max(z - h([0, 0, -0.01])[2] - (y - h([0, 0.2, 0])[1]) * 0.6, h([0, -0.02, 0])[1] - y));
    const HF = minus(HF0, jawF);
    const jP: V = h([0, 0.07, -0.04]);
    cb.p('jaw', 'head', jP, hvs);
    const eye: EyeO = { c: h([0.082, 0.204, 0.074]), r: [0.03, 0.026, 0.024], rot: [-0.2, 0.5, -0.15], I: BROWN, lid: 0.26, low: -0.72, skin: HIPPO, vs: 1 / 170, sock: 1.3 };
    const rim = rimOf(eye, 0.004);
    const pinkAt = (x: number, y: number, z: number) => (y < h([0, 0.06, 0])[1] && z > h([0, 0, 0.12])[2]) || (y < h([0, 0.03, 0])[1] && z > N[2]);
    const headP = (R: Ramp): Paint => (x, y, z, n) => {
      const c = tone(R, n, 0.05);
      const [a, b] = faceUV(x, y, z, n);
      const B2 = b / hvs + Math.sin(a * 60) * 0.8, fl = B2 - Math.floor(B2 / 6) * 6;
      if (fl < 1) return shd(R, c);
      if (fl < 2) return lit(R, c);
      if (R === HPINK && frac(a / (3 * hvs)) < 0.34 && fl > 3.5 && fl < 4.5) return shd(R, c); // whisker bristles on the lip pads
      return c;
    };
    lay(cb, 'head', bx(h([-0.26, -0.1, -0.28]), h([0.26, 0.32, 0.36])), [
      {
        f: HF,
        p: (x, y, z, n, d) => {
          if (jawF(x, y, z) < 0.01) return d > -0.012 && n[1] > -0.6 ? HPINK.sh : MOUTH;
          if (rim(x, y, z) < 0) return HPINK.sh;
          if (Math.min(knobs[0](x, y, z), knobs[1](x, y, z)) < 0.004 && n[1] > 0.4) {
            const q = sub([x, y, z], N);
            if (Math.abs(Math.abs(q[0]) - 0.046 * sH) < 0.012 && Math.abs(q[2] - 0.29 * sH) < 0.01) return 0x1a1012; // nostrils
          }
          if (Math.min(ears[0](x, y, z), ears[1](x, y, z)) < 0 && n[2] > 0.3) return HPINK.base;
          return headP(pinkAt(x, y, z) ? HPINK : HIPPO)(x, y, z, n, d);
        },
      },
      { f: minus(wig, Un(0, ears)), p: (x, y, z, n) => { const c = tone(WIGR, n, 0.1); const k2 = strandK(x, z, N[0], N[2] - 0.02, hvs, 0.12, 3); if (y < h([0, 0.02, 0])[1] + hvs * 2) return tone(GOLDR, n, 0.1); return k2 === 1 ? shd(WIGR, c) : k2 === 2 ? lit(WIGR, c) : c; }, b: -0.004 },
    ]);
    lay(cb, 'jaw', bx(h([-0.25, -0.1, -0.05]), h([0.25, 0.14, 0.36])), [
      { f: jawF, p: (x, y, z, n, d) => (HF0(x, y, z) < -0.006 && n[1] > 0.55 ? (d > -0.006 ? GUM : TONGUE) : headP(HPINK)(x, y, z, n, d)) },
      { f: tuskF, p: (x, y, z, n) => tone(IVR, n, 0.1), b: -0.004 },
    ]);
    eyesOf(cb, 'head', eye);
    // the crown: a modius and two tall plumes
    const crP = h([0, 0.235, -0.07]);
    cb.p('crown', 'head', crP, hvs);
    lay(cb, 'crown', boxAround(crP, 0.06), [
      modius(add(crP, [0, 0.03, 0]), 0.1, 0.035, hvs, [CARR, TURR, LAPR]),
      ...[1, -1].map((s) => plume(add(crP, [s * 0.04, 0.06, 0]), 0.44, 0.04, s * 0.03, [PLUME_W, LAPR, PLUME_W, GOLDR], hvs, 0.011)),
    ]);
    // the sa knot of protection in her right paw: a looped linen cord, its ends folded and bound
    const Rw = fx(J.Wr, -1), sc: V = add(Rw, [-0.06 * k, -0.2 * k, 0.06 * k]);
    cb.p('held', 'fore_r', add(Rw, [0, -0.1 * k, 0]));
    const sa = Un(0.012, [torusF2(add(sc, [0, 0.08, 0]), 0.07, 0.022), capF(add(sc, [-0.035, 0.0, 0]), add(sc, [-0.03, -0.26, 0]), 0.024, 0.026), capF(add(sc, [0.035, 0.0, 0]), add(sc, [0.03, -0.26, 0]), 0.024, 0.026), capF(add(sc, [-0.09, -0.06, 0]), add(sc, [0.09, -0.06, 0]), 0.026, 0.026), ellF(add(sc, [0, -0.06, 0]), [0.05, 0.04, 0.034])]);
    lay(cb, 'held', boxAround(add(sc, [0, -0.08, 0]), 0.26), [{ f: sa, p: (x, y, z, n) => { const c = tone(LIN, n, 0.08); return frac((y + z * 0.7 + x * 0.7) / (vs * 2.2)) < 0.4 ? shd(LIN, c) : c; } }]);
    return cb.build({ height: cb.topY(), hatTop: cb.topY(), radius: 0.55, hipY: J.H[1], shoulderY: J.S[1], eye: h([0, 0.2, 0.05]), talk: 'jaw' });
  });
}
/** a torus about the z axis (a loop facing the front) */
function torusF2(c: V, R: number, r: number): F {
  return (x, y, z) => Math.hypot(Math.hypot(x - c[0], y - c[1]) - R, z - c[2]) - r;
}

// ---------------------------------------------------------------- shared dress for the tall gods
/** a lathe of ellipses through profile keys (y ascending): a sheath or skirt that hugs hips and knees */
function latheF(ys: number[], rx: number[], rz: number[], zc = 0): F {
  const y0 = ys[0], y1 = ys[ys.length - 1];
  const prof = (y: number): [number, number] => {
    let i = 0;
    while (i < ys.length - 2 && y > ys[i + 1]) i++;
    const t = sstep(0, 1, (y - ys[i]) / (ys[i + 1] - ys[i]));
    return [lerp(rx[i], rx[i + 1], t), lerp(rz[i], rz[i + 1], t)];
  };
  return (x, y, z) => {
    const [ax, az] = prof(clamp(y, y0, y1));
    return Math.max((Math.hypot(x / ax, (z - zc) / az) - 1) * Math.min(ax, az), y - y1, y0 - y);
  };
}
/** papyrus sandals: a flat sole under each foot, a gold toe thong and instep strap */
function sandal(J: GJ, s: number): Ly {
  const k = J.k, A = fx(J.A, s);
  const sole = (x: number, y: number, z: number) => Math.max(ellF(add(A, [s * 0.006 * k, -0.07 * k, 0.065 * k]), [0.05 * k, 0.03 * k, 0.135 * k])(x, y, z), y - (A[1] - 0.068 * k), -y);
  const straps = Un(0, [capF(add(A, [s * 0.04 * k, -0.06 * k, 0.05 * k]), add(A, [-s * 0.03 * k, -0.05 * k, 0.05 * k]), 0.009 * k, 0.009 * k), capF(add(A, [s * 0.006 * k, -0.05 * k, 0.05 * k]), add(A, [s * 0.012 * k, -0.066 * k, 0.15 * k]), 0.006 * k, 0.006 * k)]);
  return {
    f: (x, y, z) => Math.min(sole(x, y, z), straps(x, y, z)),
    p: (x, y, z, n) => (straps(x, y, z) < sole(x, y, z) ? tone(GOLDR, n, 0.1) : frac((x + z) / (J.k * 0.012)) < 0.3 ? shd(HIDE, tone(HIDE, n)) : tone(HIDE, n, 0.05)),
    b: -0.003,
  };
}
/** the sheath's upper part on the torso: the torso surface skinned in cloth up to below the armpits */
const bodiceF = (B: BodyF, J: GJ, t = 0.008): F => clip((x, y, z) => B.TF(x, y, z) - t * J.k, (_x, y) => y - (J.S[1] - 0.075 * J.k));
/** the wig's lappets: two flat bands of hair from the sides of the neck over the shoulders onto the breast */
function lappets(J: GJ, w: number, th: number, len: number, vs: number): Ly[] {
  const k = J.k, g = J.g;
  return [1, -1].map((s) => {
    const L = loft([[s * 0.085 * k, J.N[1] + 0.06 * k, 0.005 * k], [s * 0.11 * k * g, J.S[1] + 0.005 * k, 0.05 * k * g], [s * 0.1 * k * g, J.S[1] - len * k, 0.1 * k * g]], (t) => lerp(w, w * 1.15, t) * k, () => th * k, { ref: [0, 0, 1], n: 3, N: 18 });
    return { f: L.f, p: (x, y, z, n) => { const [t, u] = L.at(x, y, z); const c = tone(WIGR, n, 0.1); if (t > 0.88) return frac(t * 44) < 0.4 ? shd(GOLDR, tone(GOLDR, n, 0.1)) : tone(GOLDR, n, 0.1); return frac(u / (vs * 2)) < 0.5 ? shd(WIGR, c) : c; }, b: -0.008 };
  });
}

// ---------------------------------------------------------------- HATHOR
const COW = R5(0xfff4dc, 0xf6e2bc, 0xe4c898, 0xb89868, 0x7a6040);
const COWDK = R5(0x9a5a34, 0x7a4024, 0x5e2c16, 0x401c0c, 0x220e06);
const MUZ = R5(0xb8949a, 0x94727a, 0x725660, 0x523c44, 0x2e2026);
const HORNR = R5(0xfff6dc, 0xf0e0b8, 0xd8c492, 0xaa9466, 0x6a5a3c);
const OCHRE = R5(0xf2b07a, 0xdc9058, 0xbc7040, 0x8c4e2a, 0x543014);
const DARKEYE: Iris = { lt: 0x6a4028, base: 0x3a2214, dk: 0x1a0e08, pupil: 0x050302 };
/** Hathor's cow coat: short hair locks, starred with dark quatrefoils on a staggered grid */
const cowP = (vs: number): Paint => (x, y, z, n) => {
  const [a, b] = faceUV(x, y, z, n);
  const cell = 11, B2 = b / vs, row = Math.floor(B2 / cell), A2 = a / vs + (row & 1) * cell * 0.5, col = Math.floor(A2 / cell);
  const dx = A2 - (col + 0.5) * cell, dy = B2 - (row + 0.5) * cell;
  const qf = Math.hypot(dx, dy) < 2.6 * (0.62 + 0.38 * Math.abs(Math.cos(Math.atan2(dy, dx) * 2))) && ihash(col, row, 4) > 0.3;
  const R = qf ? COWDK : COW;
  const c = tone(R, n, 0.05);
  const kk = locks(a, b, vs, 3, 5);
  return kk === 1 ? shd(R, c) : kk === 2 && !qf ? lit(R, c) : c;
};

/** HATHOR in her cow aspect: the lady of drink, dance and the western hills */
export function hathorRig(): RigSpec {
  return memo('hathor', () => {
    const vs = 1 / 70, hvs = 1 / 112;
    const cb = new CB('myth_hathor', vs);
    const O: BO = { fem: true, foot: 'bare' };
    const J = joints(1.82, O), k = J.k, g = J.g;
    const B = bodyF(J, O);
    bodyParts(cb, J);
    const skin = skinP(OCHRE, vs);
    // the red sheath under a net of faience beads: blue and turquoise strings, gold beads at the knots
    const net: Paint = (x, y, z, n) => {
      const [a, b] = faceUV(x, y, z, n);
      const c = tone(RED, n, 0.05);
      const P = (a + b) / vs, Q = (a - b) / vs;
      const onP = frac(P / 7) < 0.15, onQ = frac(Q / 7) < 0.15;
      if (onP && onQ) return tone(GOLDR, n, 0.12);
      if (onP || onQ) return frac((onP ? Q : P) / 2) < 0.5 ? tone(TURR, n, 0.1) : tone(LAPR, n, 0.1);
      return frac(y / (vs * 3)) < 0.33 ? shd(RED, c) : c;
    };
    const hem = J.A[1] + 0.035 * k, top = J.W[1] + 0.07 * k;
    const dress = latheF([hem, J.K[1], J.H[1] - 0.04 * k, top], [0.15, 0.15, 0.205, 0.14].map((v) => v * k * g), [0.125, 0.12, 0.15, 0.11].map((v) => v * k * g));
    const hemBand: Paint = (x, y, z, n, d) => (y < hem + 0.04 * k ? (frac(Math.atan2(x, z) * 9) < 0.5 ? tone(GOLDR, n, 0.1) : tone(LAPR, n, 0.1)) : net(x, y, z, n, d));
    const D: Dress = {
      pelvis: [{ f: dress, p: hemBand, b: -0.004 }],
      torso: [
        { f: bodiceF(B, J), p: net, b: -0.004 },
        usekh(B.TF, [0, J.S[1] + 0.03 * k, -0.01 * k], 0.06 * k, 0.17 * k, [TURR, GOLDR, LAPR, CARR, GOLDR], 0.012 * k, vs),
        // the menat: its bead strands over the shoulders to a gold counterpoise down her back
        { f: Un(0.004, [capF([0, J.S[1] + 0.01 * k, -0.11 * k], [0, J.S[1] - 0.14 * k, -0.135 * k * g], 0.012 * k, 0.012 * k), ellF([0, J.S[1] - 0.2 * k, -0.14 * k * g], [0.04 * k, 0.065 * k, 0.016 * k])]), p: goldP(0.03), b: -0.008 },
      ],
    };
    for (const [i, s] of [1, -1].entries()) {
      const sd = SIDE[i];
      D['arm_' + sd] = [bandL(B.up[i], fx(J.S, s), fx(J.E, s), 0.32, 0.035 * k, 0.007 * k, LAPR, vs)];
      D['fore_' + sd] = [bandL(B.fo[i], fx(J.E, s), fx(J.Wr, s), 0.9, 0.045 * k, 0.007 * k, TURR, vs)];
      D['shin_' + sd] = [sandal(J, s)];
    }
    bodyRast(cb, J, B, skin, D, { noThigh: true, shinBelow: hem + 0.02 * k });
    // ---- the cow head
    const N = J.N, h = (v: V): V => add(N, v);
    cb.p('head', 'torso', N, hvs);
    const faceL = loft([h([0, 0.17, 0.03]), h([0, 0.12, 0.1]), h([0, 0.065, 0.165]), h([0, 0.025, 0.205])], (t) => lerp(0.08, 0.056, t), (t) => lerp(0.066, 0.05, t), { n: 2.4, N: 20 });
    const ears = [1, -1].map((s) => ellF(h([s * 0.145, 0.148, -0.02]), [0.062, 0.02, 0.032], [0, s * 0.3, s * -0.15]));
    const earIn = [1, -1].map((s) => ellF(h([s * 0.15, 0.148, -0.006]), [0.05, 0.013, 0.02], [0, s * 0.3, s * -0.15]));
    const horns = [1, -1].map((s) => tubeF([h([s * 0.05, 0.2, -0.03]), h([s * 0.13, 0.235, -0.04]), h([s * 0.185, 0.31, -0.045]), h([s * 0.165, 0.4, -0.05]), h([s * 0.1, 0.45, -0.05])], 0.028, 0.008, 26));
    const hornF: F = (x, y, z) => Math.min(horns[0].f(x, y, z), horns[1].f(x, y, z));
    const skull = Un(0.022, [ellF(h([0, 0.15, -0.02]), [0.085, 0.072, 0.082]), faceL.f, ellF(h([0, 0.0, 0.212]), [0.066, 0.048, 0.05]), ...[1, -1].flatMap((s) => [ellF(h([s * 0.055, 0.08, 0.06]), [0.04, 0.066, 0.056]), ellF(h([s * 0.066, 0.14, 0.07]), [0.03, 0.027, 0.03])])]);
    const jawF = ellF(h([0, -0.034, 0.186]), [0.05, 0.022, 0.05]);
    const muz = ellF(h([0, 0.0, 0.215]), [0.068, 0.05, 0.052]);
    const HF = minus(Un(0.01, [skull, ...ears]), jawF);
    const eye: EyeO = { c: h([0.068, 0.142, 0.08]), r: [0.022, 0.02, 0.017], rot: [0, 0.78, 0], I: DARKEYE, lid: 0.32, low: -0.75, skin: COW, lash: LASH, vs: 1 / 260, pupil: 'big', sock: 1.3 };
    const rim = rimOf(eye, 0.004);
    const coat = cowP(hvs);
    lay(cb, 'head', bx(h([-0.24, -0.08, -0.14]), h([0.24, 0.5, 0.28])), [
      {
        f: HF,
        p: (x, y, z, n, d) => {
          if (rim(x, y, z) < 0) return LASH;
          if (Math.min(earIn[0](x, y, z), earIn[1](x, y, z)) < 0 && n[1] > 0.2) return tone(HPINK, n, 0.1);
          if (muz(x, y, z) < hvs * 0.6 && z > h([0, 0, 0.19])[2]) {
            const c = tone(MUZ, n, 0.06);
            if (Math.abs(Math.abs(x - N[0]) - 0.03) < 0.01 && Math.abs(y - h([0, 0.012, 0])[1]) < 0.012 && n[2] > 0.5) return MUZ.dk; // nostrils
            return punct(x, y, hvs, 3) ? shd(MUZ, c) : c;
          }
          if (jawF(x, y, z) < 0.008) return MOUTH;
          return coat(x, y, z, n, d);
        },
      },
      { f: hornF, p: (x, y, z, n) => { const s = x > N[0] ? 0 : 1; const [t] = horns[s].at(x, y, z); const c = tone(HORNR, n, 0.1); return t > 0.8 ? tone(GOLDR, n, 0.1) : frac(t * 18) < 0.2 ? shd(HORNR, c) : c; }, b: -0.002 },
    ]);
    cb.p('jaw', 'head', h([0, 0.0, 0.12]), hvs);
    lay(cb, 'jaw', boxAround(h([0, -0.03, 0.19]), 0.08), [{ f: jawF, p: (x, y, z, n) => (n[1] > 0.5 && skull(x, y, z) < 0 ? TONGUE : tone(MUZ, n, 0.06)) }]);
    eyesOf(cb, 'head', eye);
    // the crown: the red sun disc held in the horns, the rearing uraeus before it
    const crP = h([0, 0.24, -0.04]);
    cb.p('crown', 'head', crP, hvs);
    const dc = h([0, 0.335, -0.065]), DR = 0.125;
    const disc: F = (x, y, z) => Math.max(Math.hypot(x - dc[0], y - dc[1]) - DR, Math.abs(z - dc[2]) - 0.026 + 0.012 * (Math.hypot(x - dc[0], y - dc[1]) / DR) ** 2);
    const cobra = Un(0.01, [capF(h([0, 0.215, -0.01]), h([0, 0.255, 0.012]), 0.012, 0.012), ellF(h([0, 0.27, 0.014]), [0.034, 0.048, 0.012]), ellF(h([0, 0.315, 0.024]), [0.013, 0.012, 0.02])]);
    lay(cb, 'crown', boxAround(dc, DR + 0.03), [
      { f: disc, p: (x, y, z, n) => { const r = Math.hypot(x - dc[0], y - dc[1]); if (r > DR - 0.012) return tone(GOLDR, n, 0.1); const c = tone(SUN, n, 0.15); return Math.abs(r - DR * 0.74) < hvs * 0.6 || Math.abs(r - DR * 0.48) < hvs * 0.6 ? shd(SUN, c) : c; } },
      { f: cobra, p: (x, y, z, n) => { const q = y - h([0, 0.27, 0])[1]; return Math.abs(q) < 0.035 && n[2] > 0.5 ? (frac(q / (hvs * 2)) < 0.5 ? tone(LAPR, n, 0.1) : tone(CARR, n, 0.1)) : tone(GOLDR, n, 0.1); }, b: -0.004 },
    ]);
    // the sistrum in her right hand: a gold handle, a Hathor capital, a loop frame with jingling rods
    const Rw = fx(J.Wr, -1), gp: V = add(Rw, [-0.006 * k, -0.08 * k, 0.012 * k]);
    cb.p('held', 'fore_r', gp);
    const lc = add(gp, [0, 0.21, 0.03]);
    const sis = Un(0.004, [capF(add(gp, [0, -0.06, 0.03]), add(gp, [0, 0.1, 0.03]), 0.012, 0.012), ellF(add(gp, [0, 0.12, 0.03]), [0.03, 0.028, 0.02]), (x, y, z) => Math.max(torusF2(lc, 0.055, 0.008)(x, y, z), lc[1] - 0.03 - y)]);
    const rods = Un(0, [0, 1, 2].map((i) => capF(add(lc, [-0.07, -0.01 + i * 0.03, 0]), add(lc, [0.07, -0.01 + i * 0.03, 0]), 0.005, 0.005)));
    lay(cb, 'held', boxAround(lc, 0.22), [{ f: sis, p: goldP(0.03) }, { f: rods, p: (x, y, z, n) => (frac(x / 0.025) < 0.3 ? tone(TURR, n, 0.1) : tone(IVR, n, 0.1)) }]);
    return cb.build({ height: cb.topY(), hatTop: cb.topY(), radius: 0.34, hipY: J.H[1], shoulderY: J.S[1], eye: eye.c, talk: 'jaw' });
  });
}

// ---------------------------------------------------------------- KHNUM
const KH_SKIN = R5(0xe8a272, 0xc87e4c, 0xa45c32, 0x763c1e, 0x44200c);
const RAMF = R5(0xfff2d8, 0xf0dcb4, 0xd8bc8c, 0xa88a5e, 0x6a5438);
const WOOL = R5(0xfffbf0, 0xf6ead2, 0xe0cca6, 0xb09a76, 0x706048);
const RAMH = R5(0xfaeccc, 0xe2cca0, 0xc4a876, 0x927a50, 0x5a4a30);
const CLAY = R5(0xc89a7a, 0xa87a5c, 0x8a5e44, 0x664430, 0x3e281c);
const LEATH = R5(0xc88a5a, 0xa66a3e, 0x84502a, 0x5c3418, 0x341c0a);
const GOLDEYE: Iris = { lt: 0xfff0a0, base: 0xe8c040, dk: 0x8a6a14, pupil: 0x0a0806 };
/** pleated linen on a kilt or sheath, with a woven hem band */
const pleatP = (cx: number, cz: number, vs: number, rr: number): Paint => (x, y, z, n) => {
  const c = tone(LIN, n, 0.06), kk = pleatK(x, z, cx, cz, vs, rr);
  return kk === 1 ? shd(LIN, c) : kk === 2 ? lit(LIN, c) : c;
};

/** KHNUM: the ram-headed potter, who throws every child on his wheel */
export function khnumRig(): RigSpec {
  return memo('khnum', () => {
    const vs = 1 / 70, hvs = 1 / 112;
    const cb = new CB('myth_khnum', vs);
    const O: BO = { foot: 'bare', arm: 1.05, leg: 1.04 };
    const J = joints(1.86, O), k = J.k, g = J.g;
    const B = bodyF(J, O);
    bodyParts(cb, J);
    const sk = skinP(KH_SKIN, vs);
    // clay up the forearms and on the hands, in finger-swiped streaks
    const clayAt = (x: number, y: number) => y < J.Wr[1] + 0.06 * k + Math.sin(x * 90) * 0.015;
    const clayP: Paint = (x, y, z, n) => { const c = tone(CLAY, n, 0.06); return frac((y + Math.abs(x) * 0.4) / (vs * 4)) < 0.25 ? shd(CLAY, c) : c; };
    const skin: Paint = (x, y, z, n, d) => (clayAt(x, y) && Math.abs(x) > 0.15 * k ? clayP(x, y, z, n, d) : sk(x, y, z, n, d));
    // the shendyt: a pleated kilt to the knee on a belt engraved with glyphs, a leather apron smeared with clay
    const kTop = J.W[1] + 0.015 * k, kHem = J.K[1] + 0.11 * k;
    const kilt = skirtF(kTop, kHem, [0.145 * k * g, 0.115 * k * g], [0.205 * k * g, 0.165 * k * g], 0.0);
    const belt = skirtF(kTop + 0.012 * k, kTop - 0.05 * k, [0.152 * k * g, 0.122 * k * g], [0.158 * k * g, 0.127 * k * g], 0.0);
    const apron = clip((x, y, z) => skirtF(kTop - 0.03 * k, kHem - 0.03 * k, [0.155 * k * g, 0.125 * k * g], [0.215 * k * g, 0.178 * k * g], 0.0)(x, y, z), (x, y, z) => Math.max(Math.abs(x) - (0.075 * k + (kTop - y) * 0.22), -z));
    const D: Dress = {
      pelvis: [
        { f: kilt, p: pleatP(0, 0, vs, 0.16 * k), b: -0.004 },
        { f: belt, p: (x, y, z, n) => { const u = Math.atan2(x, z) * 0.155 * k; return glyphBand(u + 1, y - (kTop - 0.05 * k) - vs * 0.5, vs, 2) ? shd(GOLDR, shd(GOLDR, tone(GOLDR, n, 0.1))) : tone(GOLDR, n, 0.1); }, b: -0.006 },
        { f: apron, p: (x, y, z, n) => { const c = tone(LEATH, n, 0.05); const [a, b] = faceUV(x, y, z, n); if (frac((a * 0.7 + b) / (vs * 7) + Math.sin(a * 45) * 0.15) < 0.22) return tone(CLAY, n, 0.06); const e = Math.abs(x) - (0.075 * k + (kTop - y) * 0.22); if (e > -vs * 1.2) return shd(LEATH, c); return locks(a, b, vs, 6, 9) === 1 ? shd(LEATH, c) : c; }, b: -0.008 },
      ],
      torso: [usekh(B.TF, [0, J.S[1] + 0.03 * k, -0.01 * k], 0.065 * k, 0.16 * k, [LAPR, GOLDR, TURR, GOLDR], 0.012 * k, vs)],
    };
    for (const [i, s] of [1, -1].entries()) {
      const sd = SIDE[i];
      D['arm_' + sd] = [bandL(B.up[i], fx(J.S, s), fx(J.E, s), 0.3, 0.04 * k, 0.008 * k, LAPR, vs)];
      D['shin_' + sd] = [sandal(J, s)];
    }
    bodyRast(cb, J, B, skin, D, { hand: (x, y, z, n, d) => clayP(x, y, z, n, d) });
    // ---- the ram head
    const N = J.N, h = (v: V): V => add(N, v);
    cb.p('head', 'torso', N, hvs);
    const faceL = loft([h([0, 0.16, 0.04]), h([0, 0.13, 0.11]), h([0, 0.075, 0.17]), h([0, 0.035, 0.2])], (t) => lerp(0.058, 0.034, t), (t) => lerp(0.058, 0.04, t), { n: 2.4, N: 20 });
    const ears = [1, -1].map((s) => ellF(h([s * 0.118, 0.1, 0.0]), [0.052, 0.017, 0.026], [0, s * 0.15, s * -0.55]));
    const skull = Un(0.02, [ellF(h([0, 0.12, -0.01]), [0.078, 0.076, 0.085]), faceL.f, ellF(h([0, 0.036, 0.192]), [0.038, 0.036, 0.034]), ...[1, -1].flatMap((s) => [ellF(h([s * 0.048, 0.085, 0.07]), [0.038, 0.05, 0.05]), ellF(h([s * 0.058, 0.13, 0.072]), [0.026, 0.024, 0.028])])]);
    const woolF = clip(ellF(h([0, 0.16, -0.03]), [0.088, 0.06, 0.088]), (x, y, z) => Math.max(z - h([0, 0, 0.06])[2], h([0, 0.1, 0])[1] - y));
    const horns = [1, -1].map((s) => {
      const pts: V[] = [];
      for (let i = 0; i <= 9; i++) {
        const t = i / 9;
        pts.push(h([s * (0.05 + t * 0.4), 0.175 + Math.sin(t * Math.PI * 3) * 0.032 + t * 0.012, -0.045 + Math.cos(t * Math.PI * 3) * 0.028]));
      }
      return tubeF(pts, 0.034, 0.006, 40);
    });
    const hornF: F = (x, y, z) => Math.min(horns[0].f(x, y, z), horns[1].f(x, y, z));
    const jawF = Un(0.008, [ellF(h([0, 0.006, 0.168]), [0.03, 0.02, 0.04])]);
    const HF = minus(Un(0.01, [skull, ...ears]), jawF);
    const eye: EyeO = { c: h([0.06, 0.134, 0.08]), r: [0.017, 0.016, 0.014], rot: [0, 0.85, 0], I: GOLDEYE, lid: 0.3, low: -0.7, skin: RAMF, vs: 1 / 260, pupil: 'bar', sock: 1.3 };
    const rim = rimOf(eye, 0.0035);
    const faceP = furP(RAMF, hvs, 3, 5, 0.05);
    const woolP: Paint = (x, y, z, n) => {
      const c = tone(WOOL, n, 0.08), [a, b] = faceUV(x, y, z, n);
      const A = a / hvs, Bq = b / hvs, row = Math.floor(Bq / 3), fa = frac((A + (row & 1) * 1.5) / 3) * 3 - 1.5, fb = Bq - row * 3 - 1.5, dd = Math.hypot(fa, fb);
      return dd < 0.6 ? lit(WOOL, c) : dd > 1.25 ? shd(WOOL, c) : c;
    };
    lay(cb, 'head', bx(h([-0.5, -0.06, -0.14]), h([0.5, 0.26, 0.25])), [
      {
        f: HF,
        p: (x, y, z, n, d) => {
          if (rim(x, y, z) < 0) return RAMF.dk;
          if (z > h([0, 0, 0.175])[2] && y < h([0, 0.07, 0])[1]) {
            const c = tone(MUZ, n, 0.06);
            if (Math.abs(Math.abs(x - N[0]) - 0.017) < 0.007 && n[2] > 0.4 && y > h([0, 0.035, 0])[1]) return MUZ.dk; // nostril slits
            return c;
          }
          if (jawF(x, y, z) < 0.006) return MOUTH;
          return faceP(x, y, z, n, d);
        },
      },
      { f: woolF, p: woolP, b: -0.004 },
      { f: hornF, p: (x, y, z, n) => { const s = x > N[0] ? 0 : 1; const [, sl] = horns[s].at(x, y, z); const c = tone(RAMH, n, 0.1); return frac(sl / (hvs * 3)) < 0.34 ? shd(RAMH, c) : c; }, b: -0.002 },
    ]);
    // the jaw and the plaited divine beard, its strap up to the ear
    cb.p('jaw', 'head', h([0, 0.03, 0.1]), hvs);
    const beard = Un(0.008, [capF(h([0, 0.0, 0.155]), h([0, -0.13, 0.168]), 0.02, 0.017), ellF(h([0, -0.142, 0.184]), [0.019, 0.016, 0.022])]);
    const strap = Un(0, [1, -1].map((s) => capF(h([s * 0.018, -0.004, 0.15]), h([s * 0.062, 0.085, 0.035]), 0.0045, 0.0045)));
    lay(cb, 'jaw', bx(h([-0.1, -0.18, 0.0]), h([0.1, 0.12, 0.24])), [
      { f: jawF, p: (x, y, z, n) => tone(MUZ, n, 0.06) },
      { f: beard, p: (x, y, z, n) => { const c = tone(WIGR, n, 0.1); const q = (y - N[1]) / hvs + Math.abs(x - N[0]) / hvs * 0.9; return frac(q / 4) < 0.25 ? shd(WIGR, c) : frac(q / 4) > 0.75 ? lit(WIGR, c) : c; } },
      { f: strap, p: (x, y, z, n) => tone(GOLDR, n, 0.1), b: -0.003 },
    ]);
    eyesOf(cb, 'head', eye);
    // a half-thrown pot held by its rim in his left hand, ridged from the wheel
    const L = J.Wr, pc: V = add(L, [0.02 * k, -0.25 * k, 0.04 * k]);
    cb.p('pot', 'fore_l', add(L, [0, -0.1 * k, 0]));
    const pot = latheF([pc[1] - 0.06, pc[1] + 0.02, pc[1] + 0.1, pc[1] + 0.135], [0.05, 0.095, 0.05, 0.062], [0.05, 0.095, 0.05, 0.062], pc[2]);
    const potF: F = (x, y, z) => pot(x - pc[0], y, z);
    lay(cb, 'pot', boxAround(add(pc, [0, 0.04, 0]), 0.14), [{ f: potF, p: (x, y, z, n) => { const c = tone(CLAY, n, 0.06); const f = frac((y - pc[1]) / (vs * 3)); return f < 0.3 ? shd(CLAY, c) : f > 0.7 ? lit(CLAY, c) : c; } }]);
    return cb.build({ height: cb.topY(), hatTop: cb.topY(), radius: 0.32, hipY: J.H[1], shoulderY: J.S[1], eye: eye.c, talk: 'jaw' });
  });
}

// ---------------------------------------------------------------- ISIS
const ISIS_SKIN = R5(0xffd49a, 0xf2b874, 0xd89650, 0xa86a34, 0x6a4018);
const ISIS_EYE: Iris = { lt: 0x6a4228, base: 0x3e2416, dk: 0x1c100a, pupil: 0x060302 };
const LIPS = R5(0xd88a74, 0xbc6a58, 0x9a4e40, 0x70362c, 0x401c16);

/** ISIS: the High Priestess, who tricked the sun out of his secret name */
export function isisRig(): RigSpec {
  return memo('isis', () => {
    const vs = 1 / 70, hvs = 1 / 150;
    const cb = new CB('myth_isis', vs);
    const O: BO = { fem: true, foot: 'bare' };
    const J = joints(1.78, O), k = J.k, g = J.g;
    const B = bodyF(J, O);
    bodyParts(cb, J);
    const skin = skinP(ISIS_SKIN, vs);
    const hem = J.A[1] + 0.035 * k, top = J.W[1] + 0.07 * k;
    const dress = latheF([hem, J.K[1], J.H[1] - 0.04 * k, top], [0.155, 0.15, 0.205, 0.14].map((v) => v * k * g), [0.128, 0.12, 0.15, 0.11].map((v) => v * k * g));
    const pleats = pleatP(0, 0, vs, 0.15 * k);
    // the knot of Isis (tyet) in red at her waist, its two ends down the front of the sheath
    const kn: V = [0, J.W[1] + 0.035 * k, 0.118 * k * g];
    const tyet = Un(0.008, [ellF(kn, [0.04 * k, 0.03 * k, 0.025 * k]), torusF2(add(kn, [0, 0.045 * k, 0]), 0.03 * k, 0.012 * k), ...[1, -1].map((s) => capF(add(kn, [s * 0.015 * k, -0.02 * k, 0.005 * k]), [s * 0.035 * k, J.K[1] + 0.05 * k, 0.14 * k * g], 0.016 * k, 0.012 * k))]);
    const sash = skirtF(top - 0.0, top - 0.045 * k, [0.14 * k * g + 0.008, 0.11 * k * g + 0.008], [0.145 * k * g + 0.008, 0.113 * k * g + 0.008], 0.0);
    const redP: Paint = (x, y, z, n) => { const c = tone(RED, n, 0.08); return frac((y + x) / (vs * 2.5)) < 0.35 ? shd(RED, c) : c; };
    const D: Dress = {
      pelvis: [{ f: dress, p: (x, y, z, n, d) => (y < hem + 0.035 * k ? (frac(Math.atan2(x, z) * 10) < 0.5 ? tone(LAPR, n, 0.1) : tone(GOLDR, n, 0.1)) : pleats(x, y, z, n, d)), b: -0.004 }, { f: sash, p: redP, b: -0.006 }, { f: tyet, p: redP, b: -0.008 }],
      torso: [{ f: bodiceF(B, J), p: pleats, b: -0.004 }, usekh(B.TF, [0, J.S[1] + 0.03 * k, -0.01 * k], 0.058 * k, 0.16 * k, [LAPR, GOLDR, TURR, CARR, GOLDR], 0.012 * k, vs), ...lappets(J, 0.05, 0.026, 0.13, vs)],
    };
    // the wings along her arms: coverts on the upper arm, long banded flight feathers off the forearm
    const wingPaint = (top: number): Paint => (x, y, z, n) => {
      const a = z, b = top - y;
      const rows = [GOLDR, CARR, TURR, LAPR];
      const row = Math.max(0, Math.floor(b / 0.05));
      if (row < 3) {
        const R = rows[row % 4], c = tone(R, n, 0.08), kk = scallop(a, b, vs, 4, 4);
        return kk === 1 ? shd(R, c) : kk === 2 ? lit(R, c) : c;
      }
      const R = b > 0.48 ? TURR : LAPR, c = tone(R, n, 0.08), fa = frac(a / (vs * 4));
      if (fa < 0.25) return shd(R, shd(R, c));
      if (Math.abs(fa - 0.6) < 0.13) return lit(R, c);
      return c;
    };
    for (const [i, s] of [1, -1].entries()) {
      const sd = SIDE[i], S = fx(J.S, s), E = fx(J.E, s), Wr = fx(J.Wr, s);
      const panel = (x0: number, y0: number, y1: number, zf: number, zb: (y: number) => number, th: number): F => (x, y, z) => Math.max(Math.abs(x - x0) - th, z - zf, zb(y) - z, y - y0, y1 - y);
      const up = panel(S[0] + s * 0.05 * k, S[1] - 0.02 * k, E[1] - 0.04 * k, S[2] - 0.02 * k, (y) => S[2] - 0.08 * k - (S[1] - y) * 0.5, 0.014 * k);
      D['arm_' + sd] = [{ f: up, p: wingPaint(S[1] - 0.02 * k), b: -0.004 }, bandL(B.up[i], S, E, 0.3, 0.035 * k, 0.007 * k, LAPR, vs)];
      D['fore_' + sd] = [bandL(B.fo[i], E, Wr, 0.88, 0.045 * k, 0.007 * k, GOLDR, vs)];
      D['shin_' + sd] = [sandal(J, s)];
      cb.p('wing_' + sd, 'fore_' + sd, E);
    }
    bodyRast(cb, J, B, skin, D, { noThigh: true, shinBelow: hem + 0.02 * k });
    for (const [i, s] of [1, -1].entries()) {
      const E = fx(J.E, s), Wr = fx(J.Wr, s), top = E[1] + 0.03 * k, x0 = E[0] + s * 0.055 * k;
      // the coverts: a short feathered panel off the forearm, curving back round her
      const cov: F = (x, y, z) => {
        const bk = clamp((E[2] - z) / (0.3 * k), 0, 1);
        const xc = x0 - s * bk * bk * 0.08 * k;
        const yb = E[1] - 0.17 * k + (z - E[2]) * 0.25 + vs * 2 * (1 - Math.sqrt(Math.abs(Math.sin((z / (vs * 4)) * Math.PI))));
        return Math.max(Math.abs(x - xc) - 0.016 * k, z - (Wr[2] + 0.02 * k), E[2] - 0.3 * k - z, y - top, yb - y);
      };
      // the flight feathers: seven long banded blades fanned back from the wrist, each with its lit rachis
      const prim: { L: ReturnType<typeof loft>; len: number }[] = [];
      for (let f = 0; f < 7; f++) {
        const r0: V = [x0 - s * f * 0.006 * k, E[1] - 0.1 * k - f * 0.006 * k, Wr[2] - f * 0.045 * k];
        const tip: V = [x0 - s * f * 0.016 * k, J.K[1] + 0.02 * k + f * 0.035 * k, Wr[2] - 0.08 * k - f * 0.06 * k];
        const mid = add(L3(r0, tip, 0.5), [s * 0.01 * k, 0, 0.02 * k]);
        prim.push({ L: loft([r0, mid, tip], () => 0.009 * k, (t) => (t < 0.85 ? lerp(0.032, 0.038, t) : lerp(0.038, 0.012, (t - 0.85) / 0.15)) * k, { ref: [1, 0, 0], n: 2.2, N: 20 }), len: Math.hypot(...sub(tip, r0)) });
      }
      const primF: F = (x, y, z) => {
        let d = Infinity;
        for (const p of prim) d = Math.min(d, p.L.f(x, y, z));
        return d;
      };
      const primP: Paint = (x, y, z, n) => {
        let bi = 0, bd = Infinity;
        for (let q = 0; q < prim.length; q++) {
          const v = prim[q].L.f(x, y, z);
          if (v < bd) (bd = v), (bi = q);
        }
        const [t, , v] = prim[bi].L.at(x, y, z), sl = t * prim[bi].len;
        const R = t < 0.16 ? GOLDR : t < 0.26 ? CARR : t > 0.82 ? TURR : LAPR, c = tone(R, n, 0.08);
        if (Math.abs(v) < vs * 0.6) return lit(R, c);
        return frac((sl - Math.abs(v) * 0.8) / (vs * 2.4)) < 0.3 ? shd(R, c) : c;
      };
      lay(cb, 'wing_' + SIDE[i], bx([x0 - 0.16, J.K[1] - 0.05, E[2] - 0.5], [x0 + 0.12, top + 0.05, Wr[2] + 0.08]), [{ f: primF, p: primP }, { f: cov, p: wingPaint(top), b: -0.004 }]);
    }
    // ---- the face
    const N = J.N, h = (v: V): V => add(N, v);
    cb.p('head', 'torso', N, hvs);
    const skull = Un(0.016, [
      ellF(h([0, 0.13, -0.01]), [0.074, 0.09, 0.088]), ellF(h([0, 0.088, 0.035]), [0.062, 0.072, 0.06]),
      loft([h([0, 0.118, 0.082]), h([0, 0.088, 0.098]), h([0, 0.076, 0.101])], (t) => lerp(0.009, 0.015, t), (t) => lerp(0.01, 0.014, t), { n: 2.2, N: 12 }).f,
      ellF(h([0, 0.059, 0.086]), [0.016, 0.006, 0.008]),
      ...[1, -1].flatMap((s) => [ellF(h([s * 0.04, 0.097, 0.062]), [0.026, 0.02, 0.022]), ellF(h([s * 0.012, 0.078, 0.093]), [0.009, 0.007, 0.008]), capF(h([s * 0.05, 0.136, 0.066]), h([s * 0.012, 0.134, 0.08]), 0.011, 0.009)]),
    ]);
    const jawF = Un(0.01, [ellF(h([0, 0.032, 0.058]), [0.037, 0.028, 0.034]), ellF(h([0, 0.047, 0.083]), [0.015, 0.006, 0.008])]);
    const HF = minus(skull, jawF);
    // the tripartite wig, a gold vulture cap over it, the vulture's head at the brow
    const faceCut = (x: number, y: number, z: number) => {
      const q = sub([x, y, z], N);
      return Math.max(Math.abs(q[0]) - 0.056, q[1] - 0.168, 0.02 - q[2]);
    };
    const wigTop = clip(ellF(h([0, 0.14, -0.018]), [0.09, 0.104, 0.104]), (x, y, z) => -faceCut(x, y, z));
    const wigSide = Un(0.01, [1, -1].map((s) => capF(h([s * 0.072, 0.13, 0.0]), h([s * 0.082, 0.0, 0.012]), 0.036, 0.04)));
    const wigBack = capF(h([0, 0.12, -0.06]), h([0, -0.02, -0.08]), 0.08, 0.075);
    const wig = Un(0.01, [wigTop, wigSide, wigBack]);
    const vult = loft([h([0, 0.2, 0.07]), h([0, 0.205, 0.095]), h([0, 0.196, 0.112])], (t) => lerp(0.011, 0.006, t), (t) => lerp(0.012, 0.006, t), { n: 2, N: 12 });
    const eye: EyeO = { c: h([0.027, 0.112, 0.074]), r: [0.015, 0.0095, 0.0095], rot: [0, 0.22, 0], I: ISIS_EYE, sclera: 0xfaf4ea, lid: 0.22, low: -0.62, skin: ISIS_SKIN, lash: INK, vs: 1 / 300, sock: 1.3 };
    const rim = rimOf(eye, 0.0028);
    const kohl = Un(0, [1, -1].flatMap((s) => [capF(h([s * 0.04, 0.113, 0.072]), h([s * 0.068, 0.108, 0.052]), 0.0032, 0.0026), capF(h([s * 0.012, 0.128, 0.084]), h([s * 0.044, 0.133, 0.078]), 0.0028, 0.0028), capF(h([s * 0.044, 0.133, 0.078]), h([s * 0.066, 0.125, 0.06]), 0.0028, 0.0024)]));
    const faceP: Paint = (x, y, z, n) => { const c = tone(ISIS_SKIN, n, 0.05), [a, b] = faceUV(x, y, z, n); return c !== ISIS_SKIN.hi && punct(a, b, hvs, 6) ? mulRGB(c, 0.96) : c; };
    const wigP: Paint = (x, y, z, n) => {
      const q = sub([x, y, z], N);
      if (q[1] > 0.155 + Math.abs(q[0]) * 0.25 - (q[2] < -0.04 ? 0.03 : 0)) {
        const R = frac((q[1] + q[2] * 0.5) / 0.03) < 0.5 ? GOLDR : LAPR, c = tone(R, n, 0.1);
        const kk = scallop(q[0] * 1.2, -q[1] - q[2] * 0.6, hvs, 4, 4);
        return kk === 1 ? shd(R, c) : kk === 2 ? lit(R, c) : c;
      }
      if (q[1] < 0.01) return tone(GOLDR, n, 0.1);
      const c = tone(WIGR, n, 0.1), kk = strandK(x, z, N[0], N[2] - 0.02, hvs, 0.1, 3);
      return kk === 1 ? shd(WIGR, c) : kk === 2 ? lit(WIGR, c) : c;
    };
    lay(cb, 'head', bx(h([-0.13, -0.08, -0.18]), h([0.13, 0.26, 0.14])), [
      {
        f: HF,
        p: (x, y, z, n, d) => {
          if (rim(x, y, z) < 0 || kohl(x, y, z) < 0) return INK;
          const q = sub([x, y, z], N);
          if (q[1] < 0.065 && q[1] > 0.052 && Math.abs(q[0]) < 0.017 && q[2] > 0.077) return tone(LIPS, n, 0.05);
          if (jawF(x, y, z) < 0.004) return LIPS.dk;
          return faceP(x, y, z, n, d);
        },
      },
      { f: wig, p: wigP, b: -0.004 },
      { f: vult.f, p: (x, y, z, n) => { const [t] = vult.at(x, y, z); return t > 0.75 ? tone(LAPR, n, 0.1) : tone(GOLDR, n, 0.1); }, b: -0.006 },
    ]);
    cb.p('jaw', 'head', h([0, 0.075, 0.02]), hvs);
    lay(cb, 'jaw', boxAround(h([0, 0.04, 0.06]), 0.07), [{ f: jawF, p: (x, y, z, n, d) => (y - N[1] > 0.04 && z - N[2] > 0.076 ? tone(LIPS, n, 0.05) : faceP(x, y, z, n, d)) }]);
    eyesOf(cb, 'head', eye);
    // the crown: a gold modius ringed with uraei, the throne glyph on it
    const crP = h([0, 0.235, -0.015]);
    cb.p('crown', 'head', crP, hvs);
    const mc = add(crP, [0, 0.012, 0]);
    const uraei: F[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, c = add(mc, [Math.sin(a) * 0.066, 0.03, Math.cos(a) * 0.062]);
      uraei.push(ellF(c, [0.011, 0.016, 0.006], [0, a, 0]));
    }
    const tb = add(mc, [0, 0.03, 0]);
    const throne = Un(0.003, [ellF(add(tb, [0, 0.035, 0.012]), [0.045, 0.018, 0.04]), ellF(add(tb, [0, 0.085, -0.028]), [0.045, 0.07, 0.016])]);
    const throneB: F = (x, y, z) => Math.max(throne(x, y, z), Math.abs(x - tb[0]) - 0.04, tb[1] + 0.012 - y);
    lay(cb, 'crown', boxAround(add(mc, [0, 0.07, 0]), 0.12), [
      modius(mc, 0.068, 0.02, hvs, [LAPR, TURR]),
      { f: Un(0, uraei), p: (x, y, z, n) => (n[1] > 0.5 ? tone(LAPR, n, 0.1) : tone(GOLDR, n, 0.1)), b: -0.003 },
      { f: throneB, p: (x, y, z, n) => { const q = sub([x, y, z], tb); const ch = (Math.floor(q[1] / (hvs * 3)) + Math.floor((q[2] + q[0] * 0.0) / (hvs * 3))) & 1; if (Math.abs(q[0]) > 0.034) return tone(GOLDR, n, 0.1); return ch ? tone(LAPR, n, 0.1) : tone(GOLDR, n, 0.1); }, b: -0.002 },
    ]);
    // the ankh in her right hand
    const Rw = fx(J.Wr, -1), gp: V = add(Rw, [-0.006 * k, -0.08 * k, 0.012 * k]);
    cb.p('held', 'fore_r', gp);
    const ak = add(gp, [0, 0.11, 0.0]);
    const ankh = Un(0.004, [(x, y, z) => Math.hypot((Math.hypot((x - ak[0]) / 0.04, (y - ak[1] - 0.06) / 0.055) - 1) * 0.045, z - ak[2]) - 0.009, capF(add(ak, [-0.055, 0, 0]), add(ak, [0.055, 0, 0]), 0.012, 0.012), capF(ak, add(ak, [0, -0.25, 0]), 0.012, 0.014)]);
    lay(cb, 'held', boxAround(add(ak, [0, -0.05, 0]), 0.2), [{ f: ankh, p: goldP(0.025) }]);
    return cb.build({ height: cb.topY(), hatTop: cb.topY(), radius: 0.32, hipY: J.H[1], shoulderY: J.S[1], eye: eye.c, talk: 'jaw' });
  });
}

// ====================================================================== the serpent of the Island of the Ka
export const SERPENT_VS = 1 / 20;
export const SERPENT_SEGS = 6;
const SGOLD = R5(0xfff0a0, 0xf8d058, 0xe0aa30, 0xac7818, 0x6a480a);
const SBELLY = R5(0xfff8d8, 0xf6e4aa, 0xe2c680, 0xb09454, 0x6e5a30);
/** a tube along a Catmull-Rom curve that also knows its frame: [arc length, angle round it from the top] */
function tubeFr(pts: V[], r0: number, r1: number, N = 48) {
  const T = tubeF(pts, r0, r1, N), P = T.pts;
  const S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(...sub(P[i], P[i - 1])));
  const fr = (x: number, y: number, z: number): [number, number] => {
    let bi = 0, bd = Infinity, bt = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const ab = sub(P[i + 1], P[i]), ap = sub([x, y, z], P[i]);
      const t = clamp(dot(ap, ab) / (dot(ab, ab) || 1e-9), 0, 1);
      const d = Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
      if (d < bd) (bd = d), (bi = i), (bt = t);
    }
    const tg = nrm(sub(P[bi + 1], P[bi])), c = L3(P[bi], P[bi + 1], bt);
    const up = nrm(sub([0, 1, 0], mul(tg, tg[1]))), sd: V = [tg[1] * up[2] - tg[2] * up[1], tg[2] * up[0] - tg[0] * up[2], tg[0] * up[1] - tg[1] * up[0]];
    const d = sub([x, y, z], c);
    return [S[bi] + (S[bi + 1] - S[bi]) * bt, Math.atan2(dot(d, sd), dot(d, up))];
  };
  return { f: T.f, fr, pts: P, len: S[S.length - 1] };
}
/** the serpent's scales round a tube: staggered gold scales with a dark gap and a lit tip, a lapis band
 *  every few cubits, the belly in broad transverse scutes */
const serpScale = (s: number, th: number, R: number, n: V, vs: number, band0 = 0) => {
  if (Math.abs(th) > 2.35) {
    const c = tone(SBELLY, n, 0.08), f = frac(s / 0.1);
    return f < 0.2 ? shd(SBELLY, c) : f > 0.8 ? lit(SBELLY, c) : c;
  }
  const lap = frac((s + band0) / 0.9) < 0.22;
  const Rm = lap ? LAPR : SGOLD, c = tone(Rm, n, 0.08);
  const k = scallop(th * R, -s, vs, 4, 3);
  return k === 1 ? shd(Rm, c) : k === 2 ? lit(Rm, c) : c;
};
/**
 * The Shipwrecked Sailor's serpent: thirty cubits of gold scales banded in lapis, eyebrows of real lapis
 * lazuli and a beard two cubits long. A great coil on the sand (`coil`, root) and a rigged neck
 * seg1..seg6 rising out of it to the `head` (-> jaw, eye_l/eye_r). Faces +Z.
 */
export function serpentRig(): RigSpec {
  return memo('serpent', () => {
    const vs = SERPENT_VS, nvs = 1 / 24, hvs = 1 / 40;
    const cb = new CB('myth_serpent', vs);
    cb.p('coil', undefined, [0, 0, 0]);
    const pts: V[] = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, a = t * Math.PI * 3.0 + 0.4, r = 1.62 - t * 0.78;
      pts.push([Math.sin(a) * r, 0.3 + t * 0.44, Math.cos(a) * r - 0.2]);
    }
    const C = tubeFr(pts, 0.38, 0.33, 40);
    lay(cb, 'coil', bx([-2.1, 0, -2.3], [2.1, 1.2, 1.9]), [{ f: (x, y, z) => Math.max(C.f(x, y, z), 0.02 - y), p: (x, y, z, n) => { const [s, th] = C.fr(x, y, z); return serpScale(s, th, 0.36, n, vs); } }]);
    // the neck: six segments rising from the coil's top and swinging round to the middle
    let base: V = pts[pts.length - 1];
    const x0 = base[0];
    let parent = 'coil', sAcc = C.len;
    const L = 0.46;
    for (let s = 1; s <= SERPENT_SEGS; s++) {
      const nm = 'seg' + s;
      cb.p(nm, parent, base, nvs);
      const top: V = [x0 * (1 - s / SERPENT_SEGS), base[1] + L, base[2] + 0.12 * s];
      const r0 = 0.33 - s * 0.022, r1 = 0.33 - (s + 1) * 0.022;
      const a = base, b = top, ax = nrm(sub(b, a)), s0 = sAcc;
      const up = nrm(sub([0, 0, 1], mul(ax, ax[2]))), sd: V = [ax[1] * up[2] - ax[2] * up[1], ax[2] * up[0] - ax[0] * up[2], ax[0] * up[1] - ax[1] * up[0]];
      lay(cb, nm, segBox(a, b, r0 + 0.05), [{
        f: capF(a, b, r0, r1),
        p: (x, y, z, n) => {
          const d = sub([x, y, z], a), sl = dot(d, ax);
          // the throat faces forward (+Z): measure the angle from the back of the neck
          const th = Math.atan2(dot(d, sd), -dot(d, up));
          return serpScale(s0 + sl, th, r0, n, nvs);
        },
      }]);
      sAcc += Math.hypot(...sub(b, a));
      base = top;
      parent = nm;
    }
    // the head: long and noble, lapis brows and the lapis beard
    const hc: V = add(base, [0, 0.22, 0.22]);
    const h = (v: V) => add(hc, v);
    cb.p('head', parent, base, hvs);
    const snout = loft([h([0, 0.04, 0.05]), h([0, 0.02, 0.26]), h([0, -0.01, 0.44])], (t) => lerp(0.24, 0.13, t), (t) => lerp(0.15, 0.08, t), { n: 2.4, N: 18 });
    const skull = Un(0.06, [ellF(h([0, 0.02, -0.1]), [0.27, 0.18, 0.28]), snout.f, ellF(h([0, -0.08, -0.22]), [0.22, 0.16, 0.2])]);
    const brows = [1, -1].map((s) => ellF(h([s * 0.15, 0.15, 0.1]), [0.11, 0.045, 0.16], [0.12, s * 0.3, s * -0.1]));
    const browF: F = (x, y, z) => Math.min(brows[0](x, y, z), brows[1](x, y, z));
    const jawF = Un(0.03, [ellF(h([0, -0.12, 0.06]), [0.22, 0.07, 0.3]), ellF(h([0, -0.11, -0.16]), [0.2, 0.08, 0.14])]);
    const HF = minus(Un(0.02, [skull, browF]), jawF, 0.004);
    const eye: EyeO = { c: h([0.17, 0.085, 0.12]), r: [0.055, 0.05, 0.045], rot: [0, 0.9, 0], I: { lt: 0xfff0a0, base: 0xe8b030, dk: 0x7a5410, pupil: 0x0a0806 }, lid: 0.3, low: -0.75, skin: LAPR, vs: 1 / 90, sock: 1.28 };
    const rim = rimOf(eye, 0.012);
    const headScale: Paint = (x, y, z, n) => {
      const q = sub([x, y, z], hc);
      if (q[1] < -0.06 && n[1] < -0.2) return tone(SBELLY, n, 0.08);
      const c = tone(SGOLD, n, 0.08), [a, b] = faceUV(x, y, z, n);
      const kk = scallop(a, -b, hvs, 4, 3);
      return kk === 1 ? shd(SGOLD, c) : kk === 2 ? lit(SGOLD, c) : c;
    };
    lay(cb, 'head', bx(h([-0.36, -0.3, -0.45]), h([0.36, 0.26, 0.5])), [
      {
        f: HF,
        p: (x, y, z, n, d) => {
          if (rim(x, y, z) < 0) return LAPR.dk;
          if (jawF(x, y, z) < 0.01) return MOUTH;
          const q = sub([x, y, z], hc);
          if (q[2] > 0.4 && Math.abs(Math.abs(q[0]) - 0.055) < 0.02 && Math.abs(q[1] - 0.04) < 0.02) return SGOLD.dk; // nostrils
          return headScale(x, y, z, n, d);
        },
      },
      { f: browF, p: (x, y, z, n) => { const c = tone(LAPR, n, 0.1); return frac((x * 0.5 + z) / (hvs * 3)) < 0.34 ? lit(LAPR, c) : c; }, b: -0.004 },
    ]);
    cb.p('jaw', 'head', h([0, -0.1, -0.15]), hvs);
    lay(cb, 'jaw', bx(h([-0.3, -0.3, -0.35]), h([0.3, 0.0, 0.42])), [{ f: jawF, p: (x, y, z, n, d) => (n[1] > 0.5 && skull(x, y, z) < 0 ? GUM : headScale(x, y, z, n, d)) }]);
    serpentBeard(cb, h, jawF);
    eyesOf(cb, 'head', eye);
    return cb.build({ height: cb.topY(), radius: 1.9, segs: SERPENT_SEGS, segLen: L, eye: hc, talk: 'jaw' });
  });
}

/**
 * The serpent's divine false beard (its own part under the jaw, on a fine 1/128 grid): a stiff postiche
 * about a cubit's span below the chin, broad and flat where it meets the jaw and tapering a little, squared
 * in section and in profile, bound in horizontal plait bands of lapis between thin gold bands (each lapis
 * band plaited in three lobes, staggered band to band), a broad gold clasp at the top held by a gold chin
 * strap round the lower jaw, and the forward divine curl at the foot, tight and compact, capped in gold.
 */
function serpentBeard(cb: CB, h: (v: V) => V, jawF: F) {
  const bvs = 1 / 128;
  cb.p('beard', 'jaw', h([0, -0.165, 0.24]), bvs);
  // the centre line in the y-z plane: down from inside the chin, leaning a touch forward, then the curl
  const C: V[] = [];
  const y0 = -0.152, z0 = 0.232, y1 = -0.47, z1 = 0.268, NM = 64;
  for (let i = 0; i < NM; i++) {
    const t = i / NM;
    // a quadratic Bezier whose end runs straight down into the curl
    C.push(h([0, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * -0.36 + t * t * y1, (1 - t) ** 2 * z0 + 2 * t * (1 - t) * z1 + t * t * z1]));
  }
  const RC = 0.036, NC = 34, TH = Math.PI * 1.22;
  for (let i = 0; i <= NC; i++) {
    const th = (i / NC) * TH;
    C.push(h([0, y1 - RC * Math.sin(th), z1 + RC - RC * Math.cos(th)]));
  }
  const n = C.length;
  const S = [0];
  for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(...sub(C[i], C[i - 1])));
  const BL = S[n - 1], LM = S[NM - 1];
  const X: V = [1, 0, 0];
  const T = C.map((_, i) => nrm(sub(C[Math.min(n - 1, i + 1)], C[Math.max(0, i - 1)])));
  const N = T.map((t): V => [t[1] * X[2] - t[2] * X[1], t[2] * X[0] - t[0] * X[2], t[0] * X[1] - t[1] * X[0]]);
  // the bands down the arc length: a broad gold clasp, then lapis plait bands between thin gold bands
  const CL = 0.024, P = 0.039, GB = 0.0115;
  const bandAt = (s: number): [number, number, number] => {
    if (s < CL) return [-1, s / CL, CL];
    const k = Math.floor((s - CL) / P), r = s - CL - k * P;
    return r < P - GB ? [k * 2, r / (P - GB), P - GB] : [k * 2 + 1, (r - P + GB) / GB, GB];
  };
  // the section: broad and flat at the chin, narrowing slightly down the beard and into the curl; each
  // band swells a little between grooves
  const half = (s: number): [number, number] => {
    const u = Math.min(1, s / LM), c = Math.max(0, (s - LM) / (BL - LM));
    const a = lerp(0.066, 0.05, u) + 0.016 * (1 - sstep(0, 0.1, s)) - 0.008 * c, b = lerp(0.028, 0.026, u) - 0.003 * c;
    const [, f] = bandAt(s), sw = 0.9 + 0.1 * Math.pow(Math.sin(Math.PI * clamp(f, 0, 1)), 0.5);
    return [a * sw, b * (0.94 + 0.06 * sw)];
  };
  const ds = BL / (n - 1);
  const near = (x: number, y: number, z: number) => {
    let bd = 1e9, bi = 0;
    for (let i = 0; i < n; i++) {
      const d = (x - C[i][0]) ** 2 + (y - C[i][1]) ** 2 + (z - C[i][2]) ** 2;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    return bi;
  };
  // the swept squared section (a superellipse), slab by slab along the line
  const body: F = (x, y, z) => {
    const i0 = near(x, y, z);
    let best = 1e9;
    for (let i = Math.max(0, i0 - 3); i <= Math.min(n - 1, i0 + 3); i++) {
      const d = sub([x, y, z], C[i]), al = dot(d, T[i]);
      const s = clamp(S[i] + al, 0, BL);
      const [a, b] = half(s);
      const k = Math.pow(Math.pow(Math.abs(dot(d, X)) / a, 4) + Math.pow(Math.abs(dot(d, N[i])) / b, 4), 0.25);
      best = Math.min(best, Math.max(Math.abs(al) - ds * 0.8, (k - 1) * Math.min(a, b)));
    }
    return best;
  };
  // a gold knob closes the curl
  const e = C[n - 1], te = T[n - 1];
  const knob = Un(0.006, [ellF(e, [0.036, 0.02, 0.02]), ellF(add(e, mul(te, 0.012)), [0.026, 0.016, 0.016])]);
  // the chin strap: a gold band on the lower jaw, from under the chin back and up its sides
  const c0 = h([0, -0.18, 0.24]), ns = nrm([0, 0.9, 0.42]), yJ = h([0, -0.118, 0])[1];
  const strap: F = (x, y, z) => Math.max(Math.abs(jawF(x, y, z) - 0.005) - 0.0055, Math.abs(dot(sub([x, y, z], c0), ns)) - 0.012, y - yJ);
  const goldP: Paint = (x, y, z, nn) => {
    const c = tone(SGOLD, nn, 0.1);
    if (strap(x, y, z) < bvs) {
      // an engraved line down the strap's middle, its edges catching the light
      const a = Math.abs(dot(sub([x, y, z], c0), ns));
      return a < bvs * 0.6 ? shd(SGOLD, c) : a > 0.012 - bvs ? lit(SGOLD, c) : c;
    }
    return c;
  };
  const beardP: Paint = (x, y, z, nn) => {
    const i = near(x, y, z), d = sub([x, y, z], C[i]), s = clamp(S[i] + dot(d, T[i]), 0, BL);
    const [k, f, bh] = bandAt(s);
    const edge = Math.min(f, 1 - f) * bh;
    if (k < 0 || k % 2) {
      // gold: the clasp ribbed in three, the bands bright with a dark seam either side
      const c = tone(SGOLD, nn, 0.12);
      if (edge < bvs * 0.7) return shd(SGOLD, c);
      if (k < 0 && Math.abs(f - 0.5) < 0.12) return shd(SGOLD, c);
      return edge > bvs * 1.4 ? lit(SGOLD, c) : c;
    }
    // lapis: three plaited lobes across the band, staggered from band to band, each rounded into its seams
    const c = tone(LAPR, nn, 0.06);
    if (edge < bvs * 0.8) return shd(LAPR, c);
    const [a] = half(s), q = dot(d, X) / a + (k % 4 === 2 ? 1 / 3 : 0);
    const lobe = Math.abs(((q * 1.5 + 0.5) % 1 + 1) % 1 - 0.5);
    if (lobe > 0.42) return shd(LAPR, c);
    return lobe < 0.12 && f > 0.3 && f < 0.7 ? lit(LAPR, c) : c;
  };
  const lo: V = [-0.24, Infinity, Infinity], hi: V = [0.24, -Infinity, -Infinity];
  for (const p of [...C, c0])
    for (let k = 1; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[k] - 0.08);
      hi[k] = Math.max(hi[k], p[k] + 0.08);
    }
  hi[1] = Math.max(hi[1], yJ + 0.01);
  lo[2] = Math.min(lo[2], h([0, 0, 0.02])[2]);
  lay(cb, 'beard', [lo, hi], [
    { f: body, p: beardP },
    { f: U([knob, strap]), p: goldP, b: -0.002 },
  ]);
}

// ====================================================================== Mojo, the Fool's dog
export const DOG_VS = 1 / 120;
const TAN = R5(0xf6d29c, 0xe2b276, 0xc4904e, 0x946432, 0x5c3c1a);
const GRIZ = R5(0xb4aaa0, 0x857c74, 0x5a524c, 0x3c3632, 0x201c1a);
const CRM = R5(0xfff8e8, 0xf4e8cc, 0xdccaa4, 0xae9a76, 0x6e604a);
const PATCH = R5(0x6a5a50, 0x463a34, 0x2c2420, 0x1c1714, 0x0e0b0a);
const NOSEB = R5(0x5a4e4e, 0x3a3030, 0x221c1c, 0x161212, 0x0a0808);
const DOGEYE: Iris = { lt: 0x9a6028, base: 0x5e3612, dk: 0x2a1606, pupil: 0x050302 };
/** wiry coat: short crisp locks, the lit crest in a paler grizzle on the dark saddle */
const wiry = (R: Ramp, vs: number, crest?: Ramp): Paint => (x, y, z, n) => {
  const c = tone(R, n, 0.05), [a, b] = faceUV(x, y, z, n);
  const kk = locks(a, b, vs, 3, 5);
  return kk === 1 ? shd(R, c) : kk === 2 ? (crest ? tone(crest, n, 0.1) : lit(R, c)) : c;
};
/**
 * Mojo: a scruffy wire-haired desert terrier (an original mutt): a tan coat with a grizzled grey saddle,
 * a dark patch round his left eye, upright ears, a ragged fringe over the brows, a beard and moustache,
 * leg furnishings, a carrot tail held high and a faded red neckerchief. Rig: body (root) -> head -> jaw,
 * ear_l/ear_r, eye_l/eye_r; leg_fl/fr/bl/br; tail. Faces +Z, about 0.47 m at the ear tips.
 */
export function terrierRig(): RigSpec {
  return memo('terrier', () => {
    const vs = DOG_VS, hvs = 1 / 180;
    const cb = new CB('myth_terrier', vs);
    const bodyC: V = [0, 0.26, -0.03];
    cb.p('body', undefined, bodyC);
    const tufts: F[] = [];
    for (let i = 0; i < 7; i++) tufts.push(ellF([0, 0.352 - i * 0.002, 0.07 - i * 0.045], [0.022, 0.018, 0.026], [0.4, 0, 0])); // the scruffy topline
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) tufts.push(ellF([s * 0.07, 0.215 - i * 0.004, 0.06 - i * 0.07], [0.02, 0.026, 0.024], [-0.3, 0, s * 0.3])); // belly fringe
    const torso = Un(0.03, [ellF([0, 0.27, 0.07], [0.074, 0.09, 0.08]), ellF([0, 0.282, -0.05], [0.077, 0.078, 0.15]), ellF([0, 0.292, -0.168], [0.07, 0.074, 0.07]), capF([0, 0.31, 0.08], [0, 0.39, 0.12], 0.052, 0.043), ellF([0, 0.235, 0.11], [0.05, 0.06, 0.04])]);
    const coat = Un(0.012, [torso, Un(0.01, tufts)]);
    const saddleAt = (x: number, y: number, z: number) => y > 0.3 + Math.abs(x) * 0.5 && z < 0.09 && z > -0.22;
    const tanP = wiry(TAN, vs), griz = wiry(GRIZ, vs, CRM), crm = wiry(CRM, vs);
    const bodyPaint: Paint = (x, y, z, n, d) => (saddleAt(x, y, z) ? griz(x, y, z, n, d) : y < 0.235 || (z > 0.1 && y < 0.3) ? crm(x, y, z, n, d) : tanP(x, y, z, n, d));
    // the neckerchief, knotted on the left, a faded red with a cream stitched border
    const ker = Un(0.004, [(x, y, z) => Math.hypot((Math.hypot(x / 0.062, (z - 0.105) / 0.058) - 1) * 0.06, y - 0.345 + (z - 0.1) * 0.5) - 0.013, ellF([0, 0.305, 0.16], [0.04, 0.035, 0.012], [0.4, 0, 0]), ellF([0.052, 0.33, 0.13], [0.02, 0.022, 0.016])]);
    lay(cb, 'body', bx([-0.14, 0.12, -0.3], [0.14, 0.45, 0.22]), [
      { f: coat, p: bodyPaint },
      { f: ker, p: (x, y, z, n) => { const c = tone(RED, n, 0.15); return frac((x + y) / (vs * 2)) < 0.3 ? lit(RED, c) : c; }, b: -0.003 },
    ]);
    // legs: short and straight, wiry furnishings, round paws
    const legs: [string, V, boolean, number][] = [['leg_fl', [0.045, 0.25, 0.08], false, 1], ['leg_fr', [-0.045, 0.25, 0.08], false, -1], ['leg_bl', [0.05, 0.26, -0.17], true, 1], ['leg_br', [-0.05, 0.26, -0.17], true, -1]];
    for (const [nm, at, back, s] of legs) {
      cb.p(nm, 'body', at);
      const fs: F[] = [];
      if (back) fs.push(ellF([at[0], 0.215, -0.17], [0.036, 0.066, 0.052]), capF([at[0], 0.17, -0.19], [at[0], 0.085, -0.215], 0.026, 0.02), capF([at[0], 0.085, -0.215], [at[0], 0.03, -0.2], 0.02, 0.018), ellF([at[0], 0.02, -0.185], [0.024, 0.02, 0.032]));
      else fs.push(ellF([at[0], 0.215, 0.085], [0.03, 0.05, 0.036]), capF([at[0], 0.2, 0.09], [at[0], 0.045, 0.095], 0.026, 0.019), ellF([at[0], 0.022, 0.108], [0.025, 0.021, 0.034]), ellF([at[0] + s * 0.01, 0.1, 0.08], [0.024, 0.05, 0.028])); // furnishings
      const LF = Un(0.014, fs);
      lay(cb, nm, bx([at[0] - 0.07, 0, at[2] - 0.1], [at[0] + 0.07, 0.3, at[2] + 0.1]), [{ f: (x, y, z) => Math.max(LF(x, y, z), -y), p: (x, y, z, n, d) => (y < 0.03 && n[2] > 0.5 && frac(x / (vs * 2.5)) < 0.3 ? CLAW.base : y > 0.17 && back ? tanP(x, y, z, n, d) : crm(x, y, z, n, d)) }]);
    }
    const tp: V = [0, 0.33, -0.22];
    cb.p('tail', 'body', tp);
    const tail = Un(0.01, [capF(tp, [0, 0.4, -0.25], 0.024, 0.018), capF([0, 0.4, -0.25], [0, 0.47, -0.24], 0.018, 0.009), ellF([0, 0.455, -0.255], [0.016, 0.03, 0.014], [0.3, 0, 0])]);
    lay(cb, 'tail', bx([-0.06, 0.28, -0.3], [0.06, 0.52, -0.18]), [{ f: tail, p: griz }]);
    // ---- the head: a flat skull, a strong bearded muzzle, the fringe, the patch
    const hc: V = [0, 0.41, 0.15];
    const h = (v: V) => add(hc, v);
    cb.p('head', 'body', [0, 0.36, 0.11], hvs);
    const skull = Un(0.016, [clip(ellF(hc, [0.058, 0.055, 0.062]), (_x, y) => y - (hc[1] + 0.048)), capF(h([0, -0.008, 0.03]), h([0, -0.016, 0.095]), 0.045, 0.036), ...[1, -1].map((s) => capF(h([s * 0.036, 0.034, 0.042]), h([s * 0.012, 0.032, 0.058]), 0.013, 0.011))]);
    const nose = ellF(h([0, -0.002, 0.124]), [0.016, 0.013, 0.011]);
    const beard = Un(0.008, [ellF(h([0, -0.046, 0.085]), [0.042, 0.036, 0.036]), ...[1, -1].map((s) => ellF(h([s * 0.027, -0.024, 0.1]), [0.022, 0.021, 0.018], [0, 0, s * 0.3]))]);
    const fringeL: F[] = [];
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.011, l = 1 - Math.abs(i - 3) * 0.12;
      fringeL.push(capF(h([x, 0.05, 0.035]), h([x * 1.15 + (i % 2 ? 0.003 : -0.003), 0.03 + (1 - l) * 0.02, 0.07 + l * 0.012]), 0.009, 0.0045));
    }
    const fringe = Un(0.004, fringeL);
    const jawF = Un(0.006, [ellF(h([0, -0.038, 0.075]), [0.028, 0.013, 0.038])]);
    const HF = minus(Un(0.006, [skull, nose, beard, fringe]), jawF, 0.003);
    const eye: EyeO = { c: h([0.026, 0.017, 0.062]), r: [0.0115, 0.0105, 0.009], rot: [0, 0.3, 0], I: DOGEYE, lid: 0.36, low: -0.75, skin: PATCH, vs: 1 / 420, sock: 1.3 };
    const rim = rimOf(eye, 0.0022);
    const patchAt = (x: number, y: number, z: number) => Math.hypot((x - h([0.03, 0, 0])[0]) / 0.03, (y - h([0, 0.022, 0])[1]) / 0.026) < 1 && z > hc[2] + 0.01 && z < hc[2] + 0.085 && x > hc[0] + 0.006;
    const headTan = wiry(TAN, hvs), headCrm = wiry(CRM, hvs), headPatch = wiry(PATCH, hvs), headGriz = wiry(GRIZ, hvs, CRM);
    lay(cb, 'head', bx(h([-0.08, -0.08, -0.07]), h([0.08, 0.08, 0.15])), [
      {
        f: HF,
        p: (x, y, z, n, d) => {
          if (nose(x, y, z) < hvs * 0.5) return punct(x, y, hvs, 2) ? NOSEB.dk : tone(NOSEB, n, 0.12);
          if (rim(x, y, z) < 0) return PATCH.dk;
          if (fringe(x, y, z) < Math.min(skull(x, y, z), beard(x, y, z)) - hvs * 0.3) return headGriz(x, y, z, n, d);
          if (jawF(x, y, z) < 0.005) return MOUTH;
          if (patchAt(x, y, z)) return headPatch(x, y, z, n, d);
          if (beard(x, y, z) < skull(x, y, z) - hvs * 0.3 || (z > hc[2] + 0.07 && y < hc[1])) return headCrm(x, y, z, n, d);
          return y > hc[1] + 0.03 && z < hc[2] + 0.02 ? headGriz(x, y, z, n, d) : headTan(x, y, z, n, d);
        },
      },
    ]);
    cb.p('jaw', 'head', h([0, -0.03, 0.03]), hvs);
    const tongue = ellF(h([0, -0.033, 0.092]), [0.016, 0.005, 0.02]);
    lay(cb, 'jaw', boxAround(h([0, -0.04, 0.08]), 0.06), [{ f: jawF, p: headCrm }, { f: tongue, p: (x, y, z, n) => (n[1] > 0.4 ? TONGUE : TONGUE_SH), b: -0.003 }]);
    eyesOf(cb, 'head', eye);
    // upright ears, a tuft of hair inside each
    for (const [i, s] of [1, -1].entries()) {
      const nm = 'ear_' + SIDE[i], b0 = h([s * 0.034, 0.046, 0.0]);
      cb.p(nm, 'head', b0, hvs);
      const E = loft([b0, h([s * 0.042, 0.072, -0.003]), h([s * 0.05, 0.098, -0.006])], (t) => lerp(0.024, 0.004, t), (t) => lerp(0.008, 0.004, t), { ref: [s * 0.8, 0, 0.6], n: 2.2, N: 14 });
      lay(cb, nm, boxAround(h([s * 0.045, 0.08, 0]), 0.06), [{ f: E.f, p: (x, y, z, n, d) => (n[2] > 0.5 && E.at(x, y, z)[0] < 0.8 ? tone(CRM, n, 0.05) : s > 0 ? headPatch(x, y, z, n, d) : headGriz(x, y, z, n, d)) }]);
    }
    return cb.build({ height: cb.topY(), radius: 0.18, eye: hc, talk: 'jaw' });
  });
}

/** a ring of metal round a limb (the static tokens' gold bands) */
function band(s: Sc, a: M3, b: M3, r: number, col = GOLD) {
  cap(s, a, b, r, r, metal(col, 1));
}
type M3 = [number, number, number];

// ====================================================================== static props
interface Stat {
  model: VoxelModel;
  voxelSize: number;
}
function stat(name: string, vs: number, draw: (s: Sc) => void): Stat {
  const m = new VoxelModel(name);
  draw(new Sc(m, vs));
  return { model: m, voxelSize: vs };
}
/** a lathe: stacked rings following a radius profile r(t), t 0 bottom .. 1 top */
function lathe(s: Sc, y0: number, h: number, r: (t: number) => number, col: CSpec, hollowTop = 0) {
  const n = Math.ceil(h / s.vs);
  for (let i = 0; i <= n; i++) {
    const t = i / n, rr = r(t);
    ell(s, [0, y0 + t * h, 0], [rr, s.vs * 0.7, rr], col, { keep: hollowTop && t > 1 - hollowTop ? (lx, _y, lz) => lx * lx + lz * lz > 0.5 : undefined });
  }
}
const statCache = new Map<string, Stat>();
function smemo(key: string, make: () => Stat) {
  let r = statCache.get(key);
  if (!r) statCache.set(key, (r = make()));
  return r;
}
export type TokenKind = 'beer' | 'clay' | 'wand' | 'osiris' | 'myrrh' | 'page' | 'gum';
/** a quest token as a static model (pivot bottom); `v` picks a variant (the pieces of Osiris) */
export function tokenModel(kind: TokenKind, v = 0): Stat {
  return smemo(kind + v, () => stat('myth_' + kind, kind === 'gum' ? 1 / 256 : 1 / 64, (s) => {
    const vs = s.vs;
    if (kind === 'beer') {
      // a fat beer jar of red-ochre beer, its mouth stopped with a clay sealing over a linen cloth
      lathe(s, 0, 0.42, (t) => 0.06 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.1 - (t > 0.85 ? 0.03 : 0), tonal(0xb86a3a, 0xd08850, 0x8a4a28, 0.15, 2));
      ell(s, [0, 0.44, 0], [0.07, 0.04, 0.07], 0x9a7a6a);
      ell(s, [0, 0.4, 0], [0.09, 0.03, 0.09], LINEN, { keep: (_x, ly) => ly > -0.3 });
      rope(s, loopPts([0, 0.39, 0], 0.085, 0.085, 'xz', 16, 0.02, 1), 0.008, [0xc8a870, 0x8a6a40], { closed: true });
      paint(s, (x, y, z) => y > 0.12 && y < 0.3 && Math.abs(Math.atan2(x, z)) < 0.5 && (Math.floor(y / 0.03) % 2 === 0), 0x8a1a10); // a red painted band of glyphs
      ell(s, [0.05, 0.43, 0.04], [0.02, 0.01, 0.02], 0xb8221a); // a red drip
    } else if (kind === 'clay') {
      // a slab of wet river clay, thumbed and folded
      ell(s, [0, 0.07, 0], [0.13, 0.07, 0.1], (i, j, k) => mix(0x6a5a52, 0x8a7a6e, noise.n3(i * 0.2, j * 0.2, k * 0.2) * 0.5 + 0.5));
      ell(s, [0.04, 0.12, 0.02], [0.07, 0.05, 0.06], 0x7a6a60);
      lumpy(s.m, 3, 2, 3, 0.2);
      for (let i = 0; i < 3; i++) ell(s, [-0.05 + i * 0.045, 0.14, 0.05], [0.016, 0.012, 0.02], null as any, { carve: true });
    } else if (kind === 'wand') {
      // an ivory birth wand: a flat crescent of hippo tusk carved with guardian creatures
      for (let i = 0; i <= 30; i++) {
        const t = i / 30, a = (t - 0.5) * 2.2;
        ell(s, [Math.sin(a) * 0.24, 0.03 + (1 - Math.cos(a)) * 0.05, 0], [0.018, 0.03 - Math.abs(t - 0.5) * 0.02, 0.012], (ii, j, k) => ((ii + j * 2) % 7 === 0 ? 0x5a4a3a : mix(0xf0e6cc, 0xd8c8a8, hash3(ii, j, k))));
      }
      ell(s, [0.24, 0.13, 0], [0.025, 0.03, 0.014], 0xf0e6cc); // a jackal head on one end
      ell(s, [-0.24, 0.13, 0], [0.028, 0.026, 0.014], 0xf0e6cc); // a lion head on the other
    } else if (kind === 'osiris') {
      // a piece of the god: green stone, gilded; four pieces, four shapes
      const green = tonal(0x2f6a4a, 0x4a8a60, 0x1e4a34, 0.2, v);
      if (v % 4 === 0) {
        // the white atef crown with its feathers
        lathe(s, 0, 0.36, (t) => 0.09 * (1 - t * 0.7) + 0.01, 0xf0ead8);
        for (const sx of [1, -1]) ell(s, [sx * 0.1, 0.2, 0], [0.025, 0.15, 0.02], (i, j) => (j % 4 === 0 ? 0x2a4a9a : 0xe8e0c8));
        ell(s, [0, 0.38, 0], [0.025, 0.025, 0.025], metal(GOLD, 1));
      } else if (v % 4 === 1) {
        // the crook
        tube(s, [[0, 0, 0], [0, 0.3, 0], [0.02, 0.4, 0], [0.08, 0.43, 0], [0.11, 0.38, 0]], () => 0.016, (i, j) => (j % 5 < 2 ? LAPIS : GOLD));
      } else if (v % 4 === 2) {
        // the flail with its three beaded tails
        cap(s, [0, 0, 0], [0, 0.3, 0], 0.014, 0.014, (i, j) => (j % 5 < 2 ? LAPIS : GOLD));
        for (let t = 0; t < 3; t++) tube(s, [[0, 0.3, 0], [0.06 + t * 0.02, 0.32, (t - 1) * 0.03], [0.1 + t * 0.02, 0.2, (t - 1) * 0.04]], () => 0.012, (i, j) => (j % 3 === 0 ? CARN : GOLD));
      } else {
        // a green stone hand
        ell(s, [0, 0.08, 0], [0.05, 0.08, 0.035], green);
        for (let f = 0; f < 4; f++) cap(s, [(f - 1.5) * 0.022, 0.15, 0.01], [(f - 1.5) * 0.024, 0.22 + (f === 1 || f === 2 ? 0.02 : 0), 0.025], 0.012, 0.01, green);
        cap(s, [0.05, 0.08, 0.01], [0.08, 0.14, 0.03], 0.012, 0.01, green);
        band(s, [0, 0.0, 0], [0, 0.02, 0], 0.052);
      }
    } else if (kind === 'myrrh') {
      // a linen bundle of myrrh and incense, bound with cord, golden resin tears showing
      ell(s, [0, 0.1, 0], [0.12, 0.1, 0.09], cloth(0xe8dcc0, 0xb8a888, 4, 'x', 1));
      ell(s, [0, 0.2, 0], [0.05, 0.05, 0.05], cloth(0xe8dcc0, 0xb8a888, 3, 'z', 2));
      rope(s, loopPts([0, 0.1, 0], 0.125, 0.095, 'xz', 16, 0.02, 2), 0.009, [0x8a6a40, 0x6a4a28], { closed: true });
      for (let i = 0; i < 5; i++) ell(s, [Math.sin(i * 2.4) * 0.1, 0.13 + hash3(i, 1, 1) * 0.06, Math.cos(i * 2.4) * 0.075], [0.016, 0.014, 0.016], mix(0xd88a20, 0xf0b040, hash3(i, 2, 2)));
    } else if (kind === 'page') {
      // a loose page of the Book of Thoth: papyrus, curling, inked in two colours with a trump drawn on it
      for (let i = -10; i <= 10; i++)
        for (let j = 0; j <= 28; j++) {
          const x = i * vs, y = 0.02 + j * vs, z = Math.pow(Math.abs(i) / 10, 2) * 0.05;
          const ink = (Math.abs(i) < 7 && j % 4 === 1 && hash3(i, j, 3) > 0.35) || (Math.abs(i) < 4 && j > 10 && j < 20 && hash3(i, j, 4) > 0.7);
          s.m.set(s.i(x), s.i(y), s.i(z), ink ? (j > 10 && j < 20 ? 0xa8221a : INK) : mix(0xe8d8a8, 0xd0bc88, hash3(i, j, 1)));
        }
    } else {
      // a pack of coffee gum (its own 1/256 grid): five paper-and-foil sticks in a kraft sleeve torn open at
      // one end, two sticks pulled out (one foil torn back on the coffee-brown gum), the left end folded
      // shut, a cream band with a coffee bean in relief
      const W = 0.0135, T = 0.0105, XS = 0.05;
      for (let i = 0; i < 5; i++) {
        const y0 = 0.004 + i * (W + 0.0008), x1 = XS + (i === 1 ? 0.034 : i === 3 ? 0.016 : 0.006);
        s.rbox([-0.064, y0, -T], [x1, y0 + W, T], 0.002, (x, y, z) => (hash3(x, y, z) < 0.08 ? 0xd8c8a8 : 0xece0c4)); // paper wrap
        s.rbox([x1 - 0.013, y0 + 0.0004, -T - 0.0004], [x1 + 0.003, y0 + W - 0.0004, T + 0.0004], 0.0016, (x, y, z) => (hash3(x, y, z) < 0.3 ? 0xa8b0ba : (x + y) % 3 ? 0xd2d8de : 0xf2f4f6), VF.METAL); // foil
        if (i === 1) {
          s.rbox([x1 - 0.002, y0 + 0.0016, -T + 0.0016], [x1 + 0.011, y0 + W - 0.0016, T - 0.0016], 0.0022, (x, y, z) => (hash3(x, y, z) < 0.2 ? 0x8a5a32 : 0xb08050)); // the gum
          cut(s, (x, y, z) => x > x1 + 0.001 && x < x1 + 0.0035 && z > -0.002 && hash3(Math.floor(y * 256), 1, Math.floor(z * 256)) > 0.4); // torn foil lip
        }
      }
      const kraft = (x: number, y: number, z: number) => { const h = hash3(x, y, z), n = noise.n3(x * 0.4, y * 0.15, z * 0.4); return h < 0.07 ? 0x3e2210 : n > 0.4 ? 0x6a4020 : n < -0.45 ? 0x4a2a14 : 0x5a3418; };
      for (let x = -0.07; x < XS + 0.006; x += vs)
        for (let y = 0.0; y < 0.0745; y += vs)
          for (let z = -0.0135; z < 0.0135; z += vs) {
            const i = s.i(x), j = s.i(y), k = s.i(z);
            if (x > XS - 0.003 + hash3(0, j, k) * 0.007) continue; // torn mouth
            const shell = x < -0.066 || y < vs || y > 0.0745 - vs * 1.5 || Math.abs(z) > 0.0135 - vs * 1.5;
            if (!shell && x > -0.064) continue;
            const band = x > -0.026 && x < 0.012;
            let c = band ? (Math.abs(x + 0.026) < vs || Math.abs(x - 0.012) < vs ? 0xa8221a : hash3(i, j, k) < 0.06 ? 0xd8c8a0 : 0xeadcb8) : kraft(i, j, k);
            if (x < -0.066 && Math.abs(Math.abs(y - 0.0375) - Math.abs(z) * 1.6) < vs * 0.7) c = 0x2e180a; // folded end creases
            s.m.set(i, j, k, c);
          }
      // the coffee bean in relief on the band, with its sinuous centre crease
      ell(s, [-0.007, 0.0375, 0.0145], [0.0105, 0.016, 0.004], (x, y, z) => (hash3(x, y, z) < 0.15 ? 0x2a140a : 0x4a2610), { rot: [0, 0, 0.35] });
      for (let t = -0.012; t <= 0.012; t += vs * 0.5) s.dot([-0.007 + Math.sin(t * 240) * 0.0018 + t * 0.34, 0.0375 + t, 0.0185], 0x160a04);
    }
  }));
}
/** shadow props (drawn black with the shadow material): an oar, a bow, a heavy book */
export function shadowProp(kind: 'oar' | 'bow' | 'book'): Stat {
  return smemo('sh' + kind, () => stat('myth_' + kind, 1 / 80, (s) => {
    const c = 0x16131a;
    if (kind === 'oar') {
      cap(s, [0, 0, 0], [0, 1.5, 0], 0.022, 0.018, c);
      ell(s, [0, 0.1, 0], [0.012, 0.24, 0.08], c, { keep: (_x, ly) => ly < 0.6 }); // the broken blade, splintered
      cut(s, (x, y, z) => y < 0.06 && Math.sin(z * 120) > 0.2);
    } else if (kind === 'bow') {
      tube(s, [[0, -0.55, 0.06], [0, -0.25, 0.0], [0, 0, -0.03], [0, 0.25, 0.0], [0, 0.55, 0.06]], (t) => 0.018 - Math.abs(t - 0.5) * 0.016, c);
      cap(s, [0, -0.55, 0.06], [0, 0.55, 0.06], 0.004, 0.004, c);
    } else {
      ell(s, [0, 0.0, 0], [0.13, 0.03, 0.17], c);
      ell(s, [0, 0.035, 0], [0.12, 0.012, 0.16], c);
    }
  }));
}
/** Khnum's potter's wheel: a stone kick wheel, the head with a fresh lump of clay, a water bowl */
export function potterWheel(): Stat {
  return smemo('wheel', () => stat('myth_wheel', 1 / 40, (s) => {
    const stone = tonal(0x9a8a72, 0xb8a888, 0x6a5a48, 0.2, 2);
    lathe(s, 0, 0.12, (t) => 0.34 - t * 0.04, stone);
    cap(s, [0, 0.12, 0], [0, 0.6, 0], 0.04, 0.035, tonal(0x6a4a2a, 0x8a6238, 0x4a2a14, 0.2, 1));
    lathe(s, 0.6, 0.06, () => 0.2, stone);
    lathe(s, 0.66, 0.16, (t) => 0.09 - t * 0.03 + Math.sin(t * 3) * 0.02, (i, j, k) => mix(0x7a6a5e, 0x9a8a7a, hash3(i, j, k)));
    lathe(s, 0, 0.1, (t) => 0.12 + t * 0.03, 0x8a6a4a, 0.4);
  }));
}
