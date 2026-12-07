// Ruin spider (+ alpha "brood mother"): a desert tarantula about 1.9 m across the legs, nesting in
// the dead towns. SDF sculpt on the critter kit (enemies/critterKit.ts, the kit in enemies/sdf.ts).
//  - Cephalothorax: a low carapace with a fovea, radiating striae and a pale marginal fringe; the
//    caput (its own part) with a black ocular tubercle carrying eight modelled eyes (two big
//    forward medians, two small posterior medians, two pairs of laterals) and a clypeus.
//  - Chelicerae (mandible_*): heavy, hairy, each with a curved glossy fang folded under it.
//  - Pedipalps (arm_* > pincer_*) and four pairs of jointed legs: coxa, trochanter, a femur rising
//    to a high knee, patella, tibia, metatarsus and tarsus, knobbed joints with pale bands, dark
//    scopula pads and paired claws.
//  - Opisthosoma: an egg-shaped abdomen behind a pedicel, with spinnerets.
//  - Hair (CONTRACT.md rule 4): structured locks everywhere (staggered locks with partings and lit
//    crests, raised one voxel on the abdomen), flowing back on the body and down each leg; rows of
//    long guard setae on the legs and abdomen; joint bands; a dark heart mark and chevrons (the
//    alpha: a bone-white skull) on the abdomen.
// Rig (scorpion convention so the insect animator walks it with a tetrapod gait):
//   body (root: thorax + abdomen) > head (caput, eyes) > mandible_l / mandible_r
//   body > arm_l / arm_r (pedipalps) > pincer_l / pincer_r (palp tarsi)
//   body > leg_l1 … leg_l4, leg_r1 … leg_r4 (front to back)
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from './real/sculpt';
import { CB, R5, eyePaint, eyeFlags, boxOf, type Iris } from './critterKit';
import { type F, type V, type Ramp, capF, ellF, smin, smax, clamp, frac, tone, shd, lit, add, sub, mul, nrm, dot, cross, locks, L3, boxAround } from './sdf';

export interface RuinSpiderOpts {
  alpha?: boolean;
  variant?: number;
}

const VS = 1 / 68, HVS = 1 / 130, LVS = 1 / 60;

interface Pal { cara: Ramp; leg: Ramp; band: Ramp; abd: Ramp; hair: Ramp; mark: Ramp; fang: number; tub: number; iris: Iris }
const DARK_EYE: Iris = { lt: 0x5a4a3a, base: 0x2a1e16, dk: 0x0e0a08, pupil: 0x040303 };
const PALS: Pal[] = [
  // desert blond: golden carapace and femurs, dark legs below the knee, rusty abdomen hair
  { cara: R5(0xf8e0aa, 0xe8c68a, 0xcca66a, 0x9a7a48, 0x5e4a2c), leg: R5(0x7a5e48, 0x5a4434, 0x3e2e24, 0x2a1e18, 0x140e0c), band: R5(0xfff0cc, 0xf2dcae, 0xdcc08c, 0xae9264, 0x6e5a3e), abd: R5(0x9a5a3a, 0x7c4228, 0x5e2e1c, 0x421e12, 0x24100a), hair: R5(0xf2a868, 0xdc8a4a, 0xbc6c34, 0x8a4c22, 0x522a10), mark: R5(0x3a2418, 0x2a1a12, 0x1e120c, 0x140c08, 0x0a0604), fang: 0x0e0a0a, tub: 0x161210, iris: DARK_EYE },
  // red-rump: near-black body, cream knee bands, red abdomen hair
  { cara: R5(0x8a7666, 0x6a5848, 0x4c3e34, 0x342a24, 0x1a1412), leg: R5(0x5a4a40, 0x40342e, 0x2a221e, 0x1c1614, 0x0e0b0a), band: R5(0xfff4dc, 0xf2e2c2, 0xdcc8a0, 0xaa9672, 0x6c5e48), abd: R5(0x5a3a30, 0x442a22, 0x301c18, 0x201210, 0x100808), hair: R5(0xf08a5a, 0xd4663a, 0xae4826, 0x7e3018, 0x4a180c), mark: R5(0x2a1c18, 0x1e1412, 0x140e0c, 0x0c0808, 0x060404), fang: 0x0a0808, tub: 0x100c0a, iris: DARK_EYE },
];
const ALPHA: Pal = { cara: R5(0x6e6260, 0x524846, 0x3a3230, 0x282220, 0x141110), leg: R5(0x4e4442, 0x38302e, 0x262020, 0x1a1616, 0x0c0a0a), band: R5(0xfff6e6, 0xf0e4cc, 0xd8c8a8, 0xa8987a, 0x6a5e4a), abd: R5(0x4a2a28, 0x381e1c, 0x281414, 0x1a0c0c, 0x0c0606), hair: R5(0xf06450, 0xcc3e30, 0xa0261e, 0x701814, 0x400c0a), mark: R5(0xfffaee, 0xf4ead4, 0xe0d0b0, 0xb4a282, 0x766a54), fang: 0x060404, tub: 0x0c0a0a, iris: { lt: 0xb02a20, base: 0x6a1410, dk: 0x2a0606, pupil: 0x040202 } };

/** a frame along a segment a->b: local [along from a (m), arc round the axis (m), radial distance] */
function segUV(a: V, b: V) {
  const u = nrm(sub(b, a));
  const s = nrm(Math.abs(u[1]) > 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]));
  const w = cross(s, u);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return (p: V, r: number): [number, number, number] => {
    const d = sub(p, a);
    const t = clamp(dot(d, u), 0, L);
    const q = sub(d, mul(u, t));
    return [t, Math.atan2(dot(q, s), dot(q, w)) * r, Math.hypot(dot(q, s), dot(q, w))];
  };
}

export function ruinSpiderRig(o: RuinSpiderOpts = {}): RigSpec {
  const alpha = !!o.alpha;
  const v = ((o.variant ?? 0) % PALS.length + PALS.length) % PALS.length;
  const pal = alpha ? ALPHA : PALS[v];
  const K = alpha ? 1.1 : 1;
  const cb = new CB(alpha ? 'ruin_spider_alpha' : `ruin_spider_v${v}`, VS);
  const BY = 0.3;
  const gloss = (c: number) => (c === pal.fang || c === pal.tub ? VF.SOLID | VF.METAL : 0);
  /** fur locks on a ramp: k 1 = parting (one down), 2 = lit crest (one up) */
  const fur = (R: Ramp, n: V, a: number, b: number, vs: number, w = 3, h = 6, bias = 0.05) => {
    const c = tone(R, n, bias);
    const k = locks(a, b, vs, w, h);
    return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
  };
  interface Seta { f: F; a: V; b: V; c: V; R: number; ramp: Ramp; tip: number }
  const seta = (a: V, dir: V, len: number, r: number, ramp = pal.hair, tip = pal.hair.lt): Seta => {
    const b = add(a, mul(nrm(dir), len));
    return { f: capF(a, b, r, r * 0.35), a, b, c: L3(a, b, 0.5), R: len * 0.5 + r, ramp, tip };
  };
  /** a guard hair: the hair colour, its outer half lit */
  const setaCol = (q: Seta, x: number, y: number, z: number, n: V) => {
    const ab = sub(q.b, q.a);
    return dot(sub([x, y, z], q.a), ab) / dot(ab, ab) > 0.55 ? q.tip : tone(q.ramp, n, 0.05);
  };
  const nearS = (q: Seta, x: number, y: number, z: number, m: number) => Math.hypot(x - q.c[0], y - q.c[1], z - q.c[2]) < q.R + m;

  // ================================================================ body: carapace, sternum, pedicel, abdomen
  cb.p('body', undefined, [0, BY, 0]);
  const FOV: V = [0, BY + 0.062, 0.03];
  const abC: V = [0, BY + 0.06, -0.33];
  const carapace: F = (x, y, z) => {
    let d = ellF([0, BY, 0.04], [0.14, 0.064, 0.155])(x, y, z);
    d = smax(d, BY - 0.035 - y, 0.02);
    d = smin(d, ellF([0, BY - 0.045, 0.05], [0.09, 0.032, 0.12])(x, y, z), 0.03); // sternum
    d = smin(d, capF([0, BY - 0.01, -0.08], [0, BY + 0.015, -0.15], 0.042, 0.048)(x, y, z), 0.02); // pedicel
    return smax(d, -ellF(FOV, [0.016, 0.012, 0.022])(x, y, z), 0.008); // fovea
  };
  const abdBase: F = (x, y, z) => smin(ellF(abC, [0.18, 0.155, 0.22])(x, y, z), ellF(add(abC, [0, 0.008, -0.07]), [0.19, 0.155, 0.17])(x, y, z), 0.05);
  const abdUV = (x: number, y: number, z: number): [number, number] => [Math.atan2(x, y - abC[1]) * 0.17, z];
  const abdomen: F = (x, y, z) => {
    const d = abdBase(x, y, z);
    if (d > VS * 2) return d;
    const [a, b] = abdUV(x, y, z);
    const k = locks(a, b, VS, 4, 7);
    return d + (k === 1 ? VS * 0.55 : k === 2 ? -VS * 0.5 : 0);
  };
  // spinnerets
  const spin = [1, -1].map((s) => capF([s * 0.024, BY + 0.03, -0.52], [s * 0.04, BY + 0.0, -0.6], 0.024, 0.012));
  // long guard setae over the abdomen in staggered rows, raking back
  const abSet: Seta[] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) {
    const el = 0.25 + r * 0.22, az = (c - 3) * 0.36 + (r & 1 ? 0.18 : 0);
    if (Math.abs(az) > 1.25) continue;
    const z = abC[2] + 0.13 - r * 0.085;
    const dir: V = [Math.sin(az), Math.cos(az) * 0.9, -0.55];
    const nx = Math.sin(az), ny = Math.cos(az);
    const rr = 0.165 * Math.sqrt(Math.max(0.05, 1 - ((z - abC[2]) / 0.23) ** 2));
    abSet.push(seta([nx * rr, abC[1] + ny * rr, z], dir, 0.055 + (el % 0.3) * 0.05, 0.008));
  }
  const bodyF: F = (x, y, z) => {
    let d = Math.min(carapace(x, y, z), abdomen(x, y, z));
    for (const s of spin) d = Math.min(d, s(x, y, z));
    for (const q of abSet) if (nearS(q, x, y, z, 0.01)) d = Math.min(d, q.f(x, y, z));
    return d;
  };
  const markF = (x: number, z: number): boolean => {
    const ax = Math.abs(x), lz = z - abC[2];
    if (!alpha) {
      if (ax < 0.022 - lz * 0.04 && lz > -0.02 && lz < 0.16) return true; // heart mark
      for (let c = 0; c < 4; c++) if (Math.abs(lz + 0.05 + c * 0.045 - ax * 0.6) < 0.008 && ax < 0.11 - c * 0.015) return true; // chevrons
      return false;
    }
    // the brood mother's skull: cranium, sockets, nasal notch, teeth
    const cx = ax / 0.1, cz = (lz - 0.02) / 0.1;
    const skull = (cx * cx + cz * cz < 1 && cz > -0.5) || (ax < 0.06 && lz < -0.03 && lz > -0.085);
    const socket = Math.hypot(ax - 0.042, lz - 0.0) < 0.026 || (ax < 0.011 && lz < -0.03 && lz > -0.05);
    const teeth = lz < -0.06 && lz > -0.085 && frac(x / 0.024) < 0.18;
    return skull && !socket && !teeth;
  };
  cb.rast('body', [[-0.25, BY - 0.12, -0.66], [0.25, BY + 0.26, 0.22]], bodyF, (x, y, z, n) => {
    for (const q of abSet) if (nearS(q, x, y, z, 0.003) && q.f(x, y, z) < 0.003) return setaCol(q, x, y, z, n);
    for (const s of spin) if (s(x, y, z) < 0.003) return frac(z / (VS * 2)) < 0.4 ? pal.mark.sh : tone(pal.abd, n);
    if (z < -0.1 || (abdBase(x, y, z) < 0.01 && z < -0.12)) {
      if (y > abC[1] + 0.04 && markF(x, z)) return tone(pal.mark, n, 0.1);
      const [a, b] = abdUV(x, y, z);
      const R = y < abC[1] - 0.09 ? pal.abd : pal.hair;
      return fur(R, n, a, b, VS, 4, 7);
    }
    if (y < BY - 0.03) return fur(pal.leg, n, x, z, VS, 3, 4, 0.1); // sternum
    // carapace: radial striae from the fovea, a pale marginal fringe, golden locks flowing out
    const dx = x - FOV[0], dz = z - FOV[2];
    const rad = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
    if (rad < 0.03) return shd(pal.cara, shd(pal.cara, tone(pal.cara, n)));
    if (y < BY - 0.01 && n[1] < 0.5) return tone(pal.band, n, 0.1);
    if (Math.abs(frac((ang / (Math.PI * 2)) * 8 + 0.5) - 0.5) < 0.035 * (0.1 / Math.max(rad, 0.04))) return shd(pal.cara, shd(pal.cara, tone(pal.cara, n)));
    return fur(pal.cara, n, ang * rad, -rad, VS, 3, 5);
  }, gloss);

  // ================================================================ head: caput, ocular tubercle, eight eyes
  const HP: V = [0, BY + 0.01, 0.13];
  cb.p('head', 'body', HP, HVS);
  const TUB: V = [0, BY + 0.07, 0.195];
  const caput: F = (x, y, z) => {
    let d = ellF([0, BY + 0.015, 0.16], [0.095, 0.058, 0.085])(x, y, z);
    d = smax(d, BY - 0.03 - y, 0.015);
    d = smin(d, ellF(TUB, [0.042, 0.028, 0.034])(x, y, z), 0.015);
    d = smin(d, ellF([0, BY + 0.02, 0.228], [0.07, 0.026, 0.024])(x, y, z), 0.015); // clypeus
    return d;
  };
  const EYES: { c: V; r: number; f: V }[] = [];
  for (const s of [1, -1]) {
    EYES.push({ c: [s * 0.012, TUB[1] + 0.006, TUB[2] + 0.028], r: 0.0135, f: [s * 0.12, 0.25, 1] }); // anterior medians
    EYES.push({ c: [s * 0.016, TUB[1] + 0.024, TUB[2] + 0.008], r: 0.008, f: [s * 0.4, 0.9, 0.2] }); // posterior medians
    EYES.push({ c: [s * 0.032, TUB[1] - 0.002, TUB[2] + 0.02], r: 0.0105, f: [s * 0.8, 0.15, 0.6] }); // anterior laterals
    EYES.push({ c: [s * 0.033, TUB[1] + 0.014, TUB[2] - 0.006], r: 0.0095, f: [s * 0.85, 0.4, -0.3] }); // posterior laterals
  }
  const hBox: [V, V] = [[-0.12, BY - 0.06, 0.05], [0.12, BY + 0.12, 0.27]];
  cb.rast('head', hBox, caput, (x, y, z, n) => {
    if (ellF(TUB, [0.045, 0.031, 0.037])(x, y, z) < 0) return pal.tub;
    if (z > 0.215 && y < BY + 0.035) return tone(pal.band, n, 0.1); // clypeus fringe
    const dx = x, dz = z - FOV[2];
    const rad = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
    if (Math.abs(frac((ang / (Math.PI * 2)) * 8 + 0.5) - 0.5) < 0.003 / Math.max(rad, 0.05) && y > BY + 0.02) return shd(pal.cara, shd(pal.cara, tone(pal.cara, n)));
    return fur(pal.cara, n, ang * rad, -rad, HVS, 3, 6);
  }, gloss);
  for (const e of EYES) cb.rast('head', boxAround(e.c, e.r * 1.3), ellF(e.c, [e.r, e.r, e.r]), eyePaint(e.c, e.r, e.f, pal.iris, { catchSide: e.c[0] > 0 ? -1 : 1, pupil: 0.45 }), eyeFlags(pal.iris));

  // ================================================================ chelicerae with fangs
  const fangK = alpha ? 1.3 : 1;
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'mandible_l' : 'mandible_r';
    const B: V = [s * 0.03, BY - 0.005, 0.2];
    cb.p(nm, 'head', B, HVS);
    const chC: V = [s * 0.032, BY - 0.03, 0.25];
    const fang: V[] = [[s * 0.036, BY - 0.075, 0.285], [s * 0.034, BY - 0.1 * fangK, 0.29], [s * 0.022, BY - 0.118 * fangK, 0.275], [s * 0.006, BY - 0.122 * fangK, 0.25]];
    const fangF: F = (x, y, z) => Math.min(capF(fang[0], fang[1], 0.012, 0.009)(x, y, z), capF(fang[1], fang[2], 0.009, 0.006)(x, y, z), capF(fang[2], fang[3], 0.006, 0.002)(x, y, z));
    const chF: F = (x, y, z) => {
      let d = ellF(chC, [0.033, 0.052, 0.058])(x, y, z);
      d = smin(d, ellF([s * 0.034, BY - 0.07, 0.272], [0.026, 0.02, 0.024])(x, y, z), 0.015); // fang base
      return Math.min(d, fangF(x, y, z));
    };
    cb.rast(nm, [[s > 0 ? -0.01 : -0.08, BY - 0.16, 0.15], [s > 0 ? 0.08 : 0.01, BY + 0.04, 0.33]], chF, (x, y, z, n) => {
      if (fangF(x, y, z) < 0.002) return n[1] > 0.4 && n[2] > 0 ? 0x4a4040 : pal.fang;
      const d = sub([x, y, z], chC);
      const k = locks(Math.atan2(d[0], d[2]) * 0.04, -d[1], HVS, 3, 5);
      const R = z > 0.27 && y > BY - 0.06 ? pal.hair : pal.leg;
      const c = tone(R, n, 0.08);
      return k === 1 ? shd(R, c) : k === 2 ? lit(R, c) : c;
    }, gloss);
  }

  // ================================================================ legs and pedipalps: jointed, banded, hairy
  /** one jointed limb: joints J (metres), radii per joint; bands at the knee and the joints below it */
  const limb = (part: string, J: V[], Rr: number[], bandAt: number[], o: { pad?: boolean; setae?: number; seed: number }) => {
    const segs = J.slice(0, -1).map((a, i) => ({ a, b: J[i + 1], f: capF(a, J[i + 1], Rr[i], Rr[i + 1]), uv: segUV(a, J[i + 1]) }));
    const knobs = J.slice(1, -1).map((c, i) => ellF(c, [Rr[i + 1] * 1.14, Rr[i + 1] * 1.14, Rr[i + 1] * 1.14]));
    const cum: number[] = [0];
    for (let i = 0; i < segs.length; i++) cum.push(cum[i] + Math.hypot(...sub(segs[i].b, segs[i].a)));
    const set: Seta[] = [];
    const nS = o.setae ?? 0;
    for (let i = 1; i < segs.length && nS; i++) {
      const sg = segs[i], len = cum[i + 1] - cum[i];
      const u = nrm(sub(sg.b, sg.a));
      const side = nrm(cross(u, [0, 1, 0]));
      const up = cross(side, u);
      for (let k = 0; k < Math.round(len / 0.06) * nS; k++) {
        const t = (k / nS + 0.5) * 0.06 / len;
        if (t > 0.92) break;
        const g = ((k % nS) - (nS - 1) / 2) * 1.1 + (Math.floor(k / nS) & 1 ? 0.7 : -0.7);
        const out: V = nrm(add(mul(up, Math.cos(g)), mul(side, Math.sin(g))));
        const r = Rr[i] + (Rr[i + 1] - Rr[i]) * t;
        const a = add(L3(sg.a, sg.b, t), mul(out, r * 0.85));
        set.push(seta(a, add(out, mul(u, 1.1)), 0.045 + 0.012 * ((k + o.seed) % 3), 0.0055, pal.leg, pal.band.sh));
      }
    }
    const pad = o.pad ? ellF(add(J[J.length - 1], [0, 0.004, 0]), [0.022, 0.012, 0.022]) : null;
    const f: F = (x, y, z) => {
      let d = 1;
      for (const s of segs) d = smin(d, s.f(x, y, z), 0.012);
      for (const k of knobs) d = Math.min(d, k(x, y, z));
      if (pad) d = Math.min(d, pad(x, y, z));
      for (const q of set) if (nearS(q, x, y, z, 0.01)) d = Math.min(d, q.f(x, y, z));
      return Math.max(d, -y);
    };
    cb.rast(part, boxOf(J, 0.1), f, (x, y, z, n) => {
      for (const q of set) if (nearS(q, x, y, z, 0.003) && q.f(x, y, z) < 0.003) return setaCol(q, x, y, z, n);
      if (pad && pad(x, y, z) < 0.002 && y < J[J.length - 1][1] + 0.006) return pal.mark.dk;
      // nearest segment -> along / arc
      let bi = 0, bd = 9;
      for (let i = 0; i < segs.length; i++) {
        const d = segs[i].f(x, y, z);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      const [t, arc] = segs[bi].uv([x, y, z], Rr[bi]);
      const along = cum[bi] + t;
      for (const ja of bandAt) {
        const jd = along - cum[ja];
        if (jd > -0.012 && jd < 0.02) return frac(arc / (LVS * 3)) < 0.34 ? shd(pal.band, tone(pal.band, n)) : tone(pal.band, n, 0.1);
      }
      if (bi === segs.length - 1 && t > (cum[bi + 1] - cum[bi]) * 0.55) return shd(pal.leg, tone(pal.leg, n)); // dark tarsus tip
      const R = bi <= 2 && !alpha && v === 0 ? pal.cara : pal.leg;
      const c = fur(R, n, arc, -along, LVS, 3, 6);
      // the dark leg's dorsal pale stripe (patella and tibia)
      if ((bi === 3 || bi === 4) && Math.abs(arc) < LVS * 0.6 && n[1] > 0.2) return lit(R, lit(R, c));
      return c;
    });
  };
  const ANG = [0.95, 0.4, -0.22, -0.82];
  const REACH = [1.0, 0.9, 0.86, 1.02];
  const HZ = [0.15, 0.08, 0.01, -0.06];
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) {
      const a = ANG[i], R = REACH[i];
      const dx = Math.cos(a) * s, dz = Math.sin(a);
      const hip: V = [s * (0.07 + Math.max(0, Math.cos(a)) * 0.02), BY - 0.035, HZ[i] + dz * 0.02];
      const P = (t: number, y: number): V => [hip[0] + dx * R * t, y, hip[2] + dz * R * t];
      const th = i === 0 || i === 3 ? 1.1 : 1;
      const J: V[] = [hip, P(0.07, BY - 0.03), P(0.12, BY - 0.012), P(0.38, BY + 0.21 - i * 0.012), P(0.47, BY + 0.19 - i * 0.012), P(0.72, 0.16), P(0.92, 0.04), P(1.0, 0.012)];
      const Rr = [0.04, 0.036, 0.034, 0.033, 0.032, 0.027, 0.02, 0.017].map((r) => r * th);
      const nm = `leg_${s > 0 ? 'l' : 'r'}${i + 1}`;
      cb.p(nm, 'body', hip, LVS);
      limb(nm, J, Rr, [3, 4, 5, 6], { pad: true, setae: 1, seed: i });
    }
    // pedipalp
    const pa: V = [s * 0.062, BY - 0.035, 0.19];
    const nm = s > 0 ? 'arm_l' : 'arm_r';
    cb.p(nm, 'body', pa, LVS);
    const pk: V = [s * 0.11, BY + 0.07, 0.29], pp: V = [s * 0.125, BY + 0.055, 0.345], pt: V = [s * 0.14, 0.1, 0.44];
    limb(nm, [pa, [s * 0.08, BY - 0.01, 0.22], pk, pp, pt], [0.03, 0.028, 0.028, 0.027, 0.025], [2, 3], { setae: 2, seed: 7 });
    const tn = s > 0 ? 'pincer_l' : 'pincer_r';
    cb.p(tn, nm, pt, LVS);
    limb(tn, [pt, [s * 0.145, 0.05, 0.49], [s * 0.145, 0.016, 0.525]], [0.025, 0.023, 0.02], [], { pad: true, setae: 1, seed: 9 });
  }

  // ================================================================ sockets + meta
  cb.sock('mouth', 'head', [0, BY - 0.06, 0.29]);
  cb.sock('muzzle', 'head', [0, BY - 0.04, 0.3]);
  cb.sock('head_top', 'head', [0, TUB[1] + 0.05, TUB[2]]);
  cb.sock('back', 'body', [0, abC[1] + 0.17, abC[2]]);
  const spec = cb.build({});
  const top = cb.topY();
  spec.voxelSize *= K;
  for (const p of spec.parts) if (p.vs) p.vs *= K;
  spec.meta = {
    kind: 'spider',
    height: top * K,
    radius: 0.55 * K,
    length: 1.25 * K,
    headY: TUB[1] * K,
    headFrac: 0.55,
    hit: [
      { node: 'head', offset: [0, 0, 0.06 * K], r: 0.1 * K, part: 'head', weak: 1.5 },
      { node: 'body', offset: [0, 0, 0.03 * K], r: 0.15 * K, part: 'torso' },
      { node: 'body', offset: [0, 0.06 * K, -0.33 * K], r: 0.2 * K, part: 'torso' },
    ],
  };
  return spec;
}
