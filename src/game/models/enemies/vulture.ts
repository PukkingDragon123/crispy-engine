// Bone Vulture, a lappet-faced vulture sculpted with the bird kit (birdkit.ts) at 1/72 m, to the art
// rules in models/CONTRACT.md. Its colours separate from the sand: dark chocolate plumage, white down.
//  - head: bare, wrinkled pink-red skin over a low skull with a heavy brow ridge; the big lappets
//    (skin folds) hang down the sides of the neck; a massive, deep, hooked horn beak with a dark cere,
//    a nostril slit and a darker tip; the lower mandible on `jaw`; small modelled eyes (`eye_l/_r`:
//    a black pupil, a dark brown iris, a light catch) under the brow;
//  - the bare neck rises out of a ruff of dark lanceolate feathers;
//  - body: a mantle of contour feathers with buff fringes, a streaked breast, white downy thighs
//    and belly;
//  - wings: broad and thick, a curved leading edge under marginal coverts, median and greater
//    coverts with buff fringes, long secondaries, deeply fingered primaries splayed at the tip; the
//    underwing is greyer, with a pale covert bar. Each wing folds at the shoulder and the wrist;
//  - tail: a short wedge of twelve rectrices; legs: down-feathered tibia, grey scaled tarsus and toes,
//    hooked black talons.
// Bird convention + extras: body (root), head (the neck turns with it), jaw, eye_l/r,
// wing_l > wing2_l, wing_r > wing2_r, tail, leg_l > foot_l, leg_r > foot_r. Faces +Z, left = +X.
import type { RigSpec, V3 } from '../../../engine/voxel/Rig';
import { VF } from '../../../engine/voxel/VoxelModel';
import { TRig, type EnemyOpts } from './tk';
import { loft } from './sdf';
import {
  sculpt as sculptK, pk, Pv, norm, add, sub, dot, ell, ellV, cone, coneV, segT, smin, smax, bounds, growBox, feather, feathersF, ownFeather,
  featherCode, buildWing, wingSeg, scallop, scute, folds, frac, FO, K, toneN, dnR, upR,
} from './birdkit';
import type { Field, Paint, Feather, Ramp5 } from './birdkit';

const S = 72, VS = 1 / S;
const P = (m: V3) => Pv(m, S);
const sculpt = (m: Parameters<typeof sculptK>[0], box: number[], f: Field, p: Paint) => sculptK(m, box, f, p, S);

interface Look {
  pl: Ramp5;
  fringe: number;
  under: Ramp5;
  skin: Ramp5;
  ruff: Ramp5;
}
const LOOKS: Look[] = [
  {
    pl: { hi: 0x6e5646, lt: 0x523e32, base: 0x3a2b24, sh: 0x281d19, dk: 0x16100e },
    fringe: 0x8e7258,
    under: { hi: 0xf2eadc, lt: 0xe0d4c0, base: 0xc8b8a0, sh: 0x9e8c74, dk: 0x6a5c4a },
    skin: { hi: 0xf2a696, lt: 0xda7c6c, base: 0xbe5652, sh: 0x903c3c, dk: 0x5a2026 },
    ruff: { hi: 0x5c4a40, lt: 0x44362e, base: 0x302520, sh: 0x201814, dk: 0x120d0b },
  },
  {
    pl: { hi: 0x7e6650, lt: 0x624c3a, base: 0x4a382a, sh: 0x34271e, dk: 0x1c1510 },
    fringe: 0xa4866a,
    under: { hi: 0xf4ecde, lt: 0xe4d8c4, base: 0xcebea6, sh: 0xa49278, dk: 0x6e604c },
    skin: { hi: 0xf4b0a0, lt: 0xe08a78, base: 0xc8645c, sh: 0x984644, dk: 0x5e262a },
    ruff: { hi: 0x6c5848, lt: 0x524234, base: 0x3a2e26, sh: 0x281f1a, dk: 0x16110e },
  },
];
const ALPHA: Look = {
  pl: { hi: 0x4e4648, lt: 0x363034, base: 0x242024, sh: 0x171418, dk: 0x0b0a0c },
  fringe: 0x9c7c4c,
  under: { hi: 0xf6f0e6, lt: 0xe6dccc, base: 0xd0c4b0, sh: 0xa69880, dk: 0x6e6252 },
  skin: { hi: 0xf08a80, lt: 0xd45c58, base: 0xb03a40, sh: 0x822630, dk: 0x4c141c },
  ruff: { hi: 0xf6f0e4, lt: 0xe6dccc, base: 0xcabca4, sh: 0x9e8e76, dk: 0x645646 },
};
const BEAK: Ramp5 = { hi: 0xf4ecd0, lt: 0xdcd0ac, base: 0xbcae88, sh: 0x8c7e60, dk: 0x4e4434 };
const CERE: Ramp5 = { hi: 0x8e9098, lt: 0x6e7078, base: 0x50525a, sh: 0x36383e, dk: 0x1e2024 };
const LEG: Ramp5 = { hi: 0xbab2aa, lt: 0x9c928a, base: 0x7e746c, sh: 0x5c544e, dk: 0x38322e };
const TALON: Ramp5 = { hi: 0x5a5254, lt: 0x3a3436, base: 0x242022, sh: 0x161314, dk: 0x0a0809 };
const EYE = { pupil: 0x050304, iris: 0x5a3018, ring: 0x3a1a18, catch: 0xfff8ee };

// ------------------------------------------------------------------ landmarks (metres)
const BODY_PIV: V3 = [0, 0.45, 0];
const NECK_PIV: V3 = [0, 0.52, 0.3];
const NECK: V3[] = [[0, 0.5, 0.28], [0, 0.555, 0.38], [0, 0.6, 0.455], [0, 0.628, 0.51]];
/** the head is sculpted at life size and grown by HSC about the top of the neck (the head is the focus) */
const HC: V3 = [0, 0.625, 0.5];
const HSC = 1.3;
const hq = (x: number, y: number, z: number): V3 => [x / HSC, HC[1] + (y - HC[1]) / HSC, HC[2] + (z - HC[2]) / HSC];
const hw = (p: V3): V3 => [p[0] * HSC, HC[1] + (p[1] - HC[1]) * HSC, HC[2] + (p[2] - HC[2]) * HSC];
const EYE_C: V3 = [0.036, 0.652, 0.575];
const ER = 0.019;
const JAW_PIV: V3 = [0, 0.632, 0.598];
const HIP: V3 = [0.08, 0.37, -0.08];
const KNEE: V3 = [0.085, 0.27, -0.13];
const ANK: V3 = [0.09, 0.155, -0.19];

/** a vulture: o.variant picks the plumage, o.alpha the black-and-white king with the crimson head */
export function vultureRig(o: EnemyOpts = {}): RigSpec {
  const alpha = !!o.alpha;
  const v = o.variant ?? 0;
  const L = alpha ? ALPHA : LOOKS[((v % 2) + 2) % 2];
  const PL = L.pl, UND = L.under, SKIN = L.skin, RUFF = L.ruff;
  const name = `vulture${alpha ? '_alpha' : ''}_v${v}`;
  const rig = new TRig(name, VS);
  const scale = alpha ? 1.12 : 1;

  /** feather paint: dark above with buff fringes on the coverts, greyer below with a pale covert bar */
  const fpaint = (f: Feather, nx: number, ny: number, nz: number): number => {
    const code = featherCode(f, VS, 3);
    const top = FO[4] >= 0;
    const covert = f.kind === K.GC || f.kind === K.MC || f.kind === K.PC || f.kind === K.AL || f.kind === K.SCAP || f.kind === K.BODY;
    const R = !top && ny < -0.3 && (f.kind === K.GC || f.kind === K.MC) ? UND : PL;
    const c = toneN(R, nx, ny, nz, top ? 0.04 : 0.12);
    if (code === 3) return pk(R.dk, VF.SOFTAO);
    if (code === 4) return pk(top && covert ? L.fringe : upR(R, c), VF.SOFTAO);
    if (code === 2) return pk(upR(R, c), VF.SOFTAO);
    if (code === 1) return pk(dnR(R, c), VF.SOFTAO);
    // the flight feathers' tips darken, their bases grey a little underneath
    if (!covert && FO[0] > 0.82) return pk(dnR(R, c), VF.SOFTAO);
    if (!top && !covert && FO[0] < 0.4) return pk(upR(R, c), VF.SOFTAO);
    return pk(c, VF.SOFTAO);
  };
  const fpart = (list: Feather[]): Paint => (x, y, z, nx, ny, nz) => {
    const f = ownFeather(list, x, y, z, VS);
    return f ? fpaint(f, nx, ny, nz) : pk(PL.base);
  };
  const tex = (R: Ramp5, k: number, nx: number, ny: number, nz: number, bias = 0.04) => {
    const c = toneN(R, nx, ny, nz, bias);
    return pk(k === 1 ? dnR(R, c) : k === 2 ? upR(R, c) : k === 3 ? dnR(R, dnR(R, c)) : c, VF.SOFTAO);
  };

  // ------------------------------------------------------------------ body: mantle, streaked breast, white down, the ruff
  const ruff: Feather[] = [];
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < 14; i++) {
      const a = ((i + k * 0.5) / 14) * Math.PI * 2;
      const out: V3 = [Math.sin(a), Math.cos(a) * 0.9, 0];
      const root = add([0, 0.51 + k * 0.012, 0.3 - k * 0.03], out, 0.06 - k * 0.012);
      ruff.push(feather(root, norm(add([0, 0, -1], out, 0.85 + k * 0.2)), norm(add(out, [0, 0, 0.6])), 0.09 - k * 0.012, 0.035, 0.009, K.BODY, 900 + k * 20 + i, { curl: 0.05, pri: k }));
    }
  const ruffF = feathersF(ruff);
  const bodyF: Field = (x, y, z) => {
    let d = ell(x, y, z, 0, 0.45, 0.12, 0.17, 0.16, 0.24); // breast
    d = smin(d, ell(x, y, z, 0, 0.41, -0.1, 0.15, 0.13, 0.22), 0.06); // belly
    d = smin(d, ell(x, y, z, 0, 0.52, -0.03, 0.16, 0.085, 0.27), 0.06); // mantle
    d = smin(d, cone(x, y, z, 0, 0.46, -0.24, 0, 0.475, -0.42, 0.1, 0.055), 0.05); // rump
    d = smin(d, ell(x, y, z, 0, 0.5, 0.29, 0.1, 0.095, 0.08), 0.05); // neck base
    for (const s of [1, -1]) d = smin(d, ell(x, y, z, s * 0.08, 0.37, -0.08, 0.07, 0.08, 0.1), 0.04); // downy thighs
    return Math.min(d, ruffF(x, y, z));
  };
  sculpt(rig.part('body', undefined, P(BODY_PIV)), [-0.24, 0.22, -0.5, 0.24, 0.66, 0.44], bodyF, (x, y, z, nx, ny, nz) => {
    if (ruffF(x, y, z) < VS * 0.6) {
      const f = ownFeather(ruff, x, y, z, VS);
      if (f) {
        const k = featherCode(f, VS, 2.5);
        return tex(RUFF, k === 3 ? 1 : k === 2 ? 2 : k === 1 ? 1 : 0, nx, ny, nz);
      }
    }
    const a = Math.atan2(x, y - 0.44) * 0.16;
    // white down: thighs, vent and belly, in soft tufts
    const thigh = Math.min(ell(x, y, z, 0.08, 0.37, -0.08, 0.075, 0.085, 0.105), ell(x, y, z, -0.08, 0.37, -0.08, 0.075, 0.085, 0.105));
    if (thigh < VS || (ny < -0.45 && z < 0.02)) return tex(UND, scallop(a, z * 0.8 + y, VS, 3, 2) === 1 ? 1 : 0, nx, ny, nz, 0.15);
    // the breast: long lanceolate feathers, dark with buff shaft streaks
    if (ny < 0.2 && z > 0.02) {
      const k = scallop(a, z * 0.6 + y * 0.8, VS, 3, 6);
      if (k === 2) return pk(L.fringe, VF.SOFTAO);
      return tex(PL, k === 1 ? 1 : 0, nx, ny, nz);
    }
    // the mantle: contour feathers with buff fringes, flowing back
    const k = scallop(a, z, VS, 5, 4);
    if (k === 1) return pk(PL.dk, VF.SOFTAO);
    const fb = scallop(a, z + VS, VS, 5, 4);
    return fb === 1 ? pk(L.fringe, VF.SOFTAO) : tex(PL, k === 2 ? 2 : 0, nx, ny, nz);
  });

  // ------------------------------------------------------------------ head: neck, skull, lappets, beak, cere
  const beak = loft([[0, 0.654, 0.598], [0, 0.665, 0.635], [0, 0.664, 0.67], [0, 0.652, 0.698], [0, 0.632, 0.716], [0, 0.609, 0.716], [0, 0.594, 0.704]], (t) => 0.023 - 0.017 * Math.pow(t, 0.9), (t) => 0.03 - 0.022 * Math.pow(t, 0.8), { ref: [1, 0, 0], n: 2.4, wedge: 0.42, N: 36 });
  const jawL = loft([[0, 0.635, 0.598], [0, 0.631, 0.645], [0, 0.626, 0.68]], (t) => 0.02 - 0.011 * t, (t) => 0.0095 - 0.0035 * t, { ref: [1, 0, 0], n: 2.2, N: 16 });
  const NR = [0.044, 0.04, 0.037, 0.036];
  const neckD = (x: number, y: number, z: number) => {
    let d = 1e9;
    for (let i = 0; i < NECK.length - 1; i++) d = Math.min(d, coneV(x, y, z, NECK[i], NECK[i + 1], NR[i], NR[i + 1]));
    return d;
  };
  const lappet = (x: number, y: number, z: number) => {
    let d = 1e9;
    for (const s of [1, -1]) d = Math.min(d, cone(x, y, z, s * 0.032, 0.625, 0.545, s * 0.04, 0.585, 0.5, 0.016, 0.01) + 0.004 * Math.abs(Math.sin(y * 260)));
    return d;
  };
  const skull: Field = (x, y, z) => {
    let d = smax(ell(x, y, z, 0, 0.645, 0.548, 0.046, 0.042, 0.068), y - 0.679, 0.012);
    d = smin(d, ell(x, y, z, 0, 0.638, 0.588, 0.034, 0.03, 0.03), 0.015); // face
    for (const s of [1, -1]) d = smin(d, cone(x, y, z, s * 0.034, 0.668, 0.548, s * 0.03, 0.667, 0.598, 0.011, 0.009), 0.008); // brow ridge
    return d;
  };
  const cere: Field = (x, y, z) => ell(x, y, z, 0, 0.657, 0.603, 0.025, 0.021, 0.017);
  const headS: Field = (x, y, z) => {
    let d = skull(x, y, z);
    d = Math.min(d, lappet(x, y, z), smin(beak.f(x, y, z), cere(x, y, z), 0.006));
    for (const s of [1, -1]) {
      d = smax(d, -ell(x, y, z, s * EYE_C[0], EYE_C[1], EYE_C[2], ER * 1.1, ER * 1.1, ER * 1.1), 0.004);
      d = smax(d, -ell(x, y, z, s * 0.013, 0.66, 0.616, 0.004, 0.003, 0.009), 0.002); // nostril slit
    }
    if (z > 0.58 && y < 0.642) d = smax(d, -(jawL.f(x, y, z) - 0.0015), 0.002);
    return d;
  };
  const headF: Field = (x, y, z) => {
    // the neck's skin folds stand proud as rings
    const n = neckD(x, y, z) - 0.0035 * (folds(segT(x, y, z, NECK[0], NECK[3]) * 0.26, Math.atan2(x, z), VS, 3) === 2 ? 1 : 0);
    const q = hq(x, y, z);
    return smin(n, headS(q[0], q[1], q[2]) * HSC, 0.02);
  };
  const HV = VS / HSC;
  sculpt(rig.part('head', 'body', P(NECK_PIV)), [-0.12, 0.44, 0.22, 0.12, 0.74, 0.8], headF, (px, py, pz, nx, ny, nz) => {
    const nt = segT(px, py, pz, NECK[0], NECK[3]);
    if (neckD(px, py, pz) < VS * 0.8 && nt < 0.95) return tex(SKIN, folds(nt * 0.26, Math.atan2(px, pz), VS, 3), nx, ny, nz, -0.05);
    const [x, y, z] = hq(px, py, pz);
    if (beak.f(x, y, z) < HV * 0.7 && z > 0.608 && cere(x, y, z) > HV * 0.4) {
      // horn: growth lines along it, a lit culmen, the hook darker
      const [t, , w] = beak.at(x, y, z);
      if (t > 0.72) return pk(toneN(BEAK, nx, ny, nz, -0.2));
      const c = toneN(BEAK, nx, ny, nz, 0.05);
      if (Math.abs(x) < HV * 0.6 && ny > 0.3) return pk(BEAK.hi);
      return pk(frac(w / (HV * 3)) < 0.34 ? dnR(BEAK, c) : c);
    }
    if (cere(x, y, z) < HV * 0.7) return pk(toneN(CERE, nx, ny, nz));
    // the skin: wrinkle rings round the neck, folds over the crown and cheeks, deep creases on the lappets
    const ring = Math.hypot(Math.abs(x) - EYE_C[0], y - EYE_C[1], z - EYE_C[2]);
    if (ring < ER * 1.6) return pk(ring < ER * 1.25 ? SKIN.dk : SKIN.sh);
    if (lappet(x, y, z) < HV * 0.6) return tex(SKIN, frac((y * 1.3 + z * 0.4) / (HV * 2)) < 0.4 ? 1 : 0, nx, ny, nz, -0.05);
    // the crown and face: transverse folds over the skull, a paler bald pate
    const k = folds(z * 0.9 + Math.abs(x) * 0.6, Math.atan2(x, y - 0.6), HV, 3, 0.6);
    return tex(SKIN, k, nx, ny, nz, y > 0.67 ? 0.3 : 0);
  });
  // the lower mandible
  sculpt(rig.part('jaw', 'head', P(hw(JAW_PIV))), [-0.04, 0.59, 0.58, 0.04, 0.65, 0.76], (px, py, pz) => {
    const [x, y, z] = hq(px, py, pz);
    return Math.max(jawL.f(x, y, z), y - 0.638) * HSC;
  }, (px, py, pz, nx, ny, nz) => {
    if (ny > 0.6) return pk(BEAK.sh);
    const [t] = jawL.at(...hq(px, py, pz));
    return pk(t > 0.75 ? BEAK.sh : toneN(BEAK, nx, ny, nz));
  });
  // the eyes: small dark eyes with a light catch, deep under the brow
  for (const s of [1, -1]) {
    const c: V3 = hw([s * EYE_C[0], EYE_C[1], EYE_C[2]]);
    const look = norm([s * 0.85, 0.05, 0.55]);
    sculpt(rig.part(s > 0 ? 'eye_l' : 'eye_r', 'head', P(c)), bounds([c], ER * HSC + 0.01), (x, y, z) => ellV(x, y, z, c, [ER * HSC, ER * HSC, ER * HSC]), (x, y, z) => {
      const g = norm(sub([x, y, z], c));
      const k = dot(g, look);
      if (g[1] > 0.5 && k > 0.55) return pk(EYE.catch, VF.SOLID | VF.EMISSIVE);
      if (k > 0.9) return pk(EYE.pupil);
      if (k > 0.55) return pk(EYE.iris);
      return pk(EYE.ring);
    });
  }

  // ------------------------------------------------------------------ wings: broad and thick, fingered, folding at shoulder and wrist
  const span = alpha ? 1.04 : 1;
  const wing = buildWing({
    S: [0.13, 0.53, 0.1], E: [0.38, 0.55, -0.02], W: [0.66 * span, 0.57, 0.1], T: [0.96 * span, 0.58, 0.04], N: norm([-0.05, 1, 0]), back: [0, 0, -1],
    chord: 0.47, wid: 0.11, th: 0.0112, nTer: 4, nSec: 12, nPri: 9,
    prim: (i) => [0.48, 0.5, 0.53, 0.56, 0.6, 0.63, 0.66, 0.65, 0.58][i] * span,
    fan: [0.04, 0.66], finger: 0.9, nFinger: 6,
    edgeT: [0.042, 0.032, 0.016], edgeD: [0.13, 0.095, 0.05], scap: 0.22, droop: 0.035, seed: 31 + v,
  });
  const W = wing.le[2];
  const wingPart = (pname: string, parent: string, piv: V3, list: Feather[], inner: boolean) => {
    const ff = feathersF(list), ef = wing.edge.f;
    const box = bounds([piv], 0.06);
    for (const f of list) growBox(box, f.box);
    growBox(box, bounds(inner ? wing.le.slice(0, 3) : wing.le.slice(2), 0.08));
    const mine = (x: number) => (inner ? x <= W[0] : x > W[0]);
    sculpt(rig.part(pname, parent, P(piv)), box, (x, y, z) => Math.min(ff(x, y, z), mine(x) ? ef(x, y, z) : 1e9), (x, y, z, nx, ny, nz) => {
      const de = mine(x) ? ef(x, y, z) : 1e9;
      const f = ownFeather(list, x, y, z, VS);
      if (f && !(de < -VS * 0.5)) return fpaint(f, nx, ny, nz);
      // the leading edge: tiny marginal coverts above, the pale bar below
      const [t, , w] = wing.edge.at(x, y, z);
      if (ny < -0.2) return tex(UND, scallop(t * 1.1, -w, VS, 3, 2) === 1 ? 1 : 0, nx, ny, nz, 0.1);
      const k = scallop(t * 1.1, -w, VS, 3, 3);
      return k === 2 ? pk(L.fringe, VF.SOFTAO) : tex(PL, k === 1 ? 1 : 0, nx, ny, nz);
    });
  };
  wingPart('wing_l', 'body', [0.13, 0.53, 0.1], wingSeg(wing, [0, 1]), true);
  wingPart('wing2_l', 'wing_l', W, wingSeg(wing, [2]), false);

  // ------------------------------------------------------------------ tail: a short wedge of twelve rectrices and their coverts
  const tf: Feather[] = [];
  for (let i = 0; i < 12; i++) {
    const a = ((i - 5.5) / 5.5) * 0.36;
    tf.push(feather([Math.sin(a) * 0.05, 0.47, -0.38], norm([Math.sin(a), -0.06, -Math.cos(a)]), [0, 1, 0], 0.27 - Math.abs(a) * 0.12, 0.06, 0.012, K.TAIL, 700 + i, { curl: 0.02, pri: -Math.abs(i - 5.5) * 0.01 }));
  }
  for (let i = 0; i < 6; i++) tf.push(feather([(i - 2.5) * 0.026, 0.495, -0.36], norm([(i - 2.5) * 0.15, -0.08, -1]), [0, 1, 0], 0.12, 0.05, 0.011, K.GC, 740 + i, { pri: 1 }));
  const tbox = bounds([[0, 0.47, -0.38]], 0.04);
  for (const f of tf) growBox(tbox, f.box);
  sculpt(rig.part('tail', 'body', P([0, 0.47, -0.38])), tbox, feathersF(tf), fpart(tf));

  // ------------------------------------------------------------------ legs: down-feathered tibia, scaled tarsus, toes, talons
  sculpt(rig.part('leg_l', 'body', P(HIP)), bounds([HIP, KNEE, ANK], 0.05), (x, y, z) => smin(coneV(x, y, z, HIP, KNEE, 0.034, 0.024), coneV(x, y, z, KNEE, ANK, 0.015, 0.013), 0.012), (x, y, z, nx, ny, nz) => {
    const t = segT(x, y, z, KNEE, ANK);
    if (y > KNEE[1] - 0.012) return tex(UND, scallop(Math.atan2(x - HIP[0], z - HIP[2]) * 0.03, y, VS, 3, 2) === 1 ? 1 : 0, nx, ny, nz, 0.12);
    const k = nz > 0.3 ? scute(x * 2, t * 0.12, VS, 4, 2) : scute(Math.atan2(x - KNEE[0], z - KNEE[2]) * 0.015, t * 0.12, VS, 2, 2);
    return tex(LEG, k, nx, ny, nz);
  });
  const toes: [V3, V3, V3][] = [];
  for (const [dx, dz, l] of [[0.02, 1, 0.07], [0, 1, 0.082], [-0.022, 1, 0.068], [0.004, -1, 0.045]] as [number, number, number][]) {
    const d = norm([dx * 12, -0.6, dz]);
    const j = add(ANK, d, l);
    const tip = add(add(j, [0, -0.022, 0]), [0, 0, dz * 0.012]);
    toes.push([j, tip, d]);
  }
  sculpt(rig.part('foot_l', 'leg_l', P(ANK)), bounds([ANK, ...toes.map((t) => t[1])], 0.03), (x, y, z) => {
    let d = ellV(x, y, z, ANK, [0.016, 0.014, 0.016]);
    for (const [j, tip] of toes) d = Math.min(smin(d, coneV(x, y, z, ANK, j, 0.012, 0.009), 0.008), coneV(x, y, z, j, tip, 0.008, 0.0015));
    return d;
  }, (x, y, z, nx, ny, nz) => {
    for (const [j, tip] of toes) if (coneV(x, y, z, j, tip, 0.008, 0.0015) < VS * 0.5 && Math.hypot(...sub([x, y, z], j)) > 0.004) return tex(TALON, ny > 0.3 ? 2 : 0, nx, ny, nz);
    let best = 1e9, k = 0;
    for (const [j] of toes) {
      const dd = coneV(x, y, z, ANK, j, 0, 0);
      if (dd < best) {
        best = dd;
        k = scute(Math.atan2(x - ANK[0], y - ANK[1]) * 0.012, segT(x, y, z, ANK, j) * 0.08, VS, 2, 2);
      }
    }
    return tex(LEG, ny < -0.5 ? 3 : k, nx, ny, nz);
  });

  rig.socket('beak', 'jaw', P(hw([0, 0.62, 0.69])));
  rig.socket('talons', 'body', P([0, 0.15, -0.15]));
  rig.socket('talon_l', 'foot_l', P(toes[1][1]));
  rig.mirrorLR();
  const spec = rig.build({ height: 0.85 * scale, radius: 0.35 * scale, wingspan: 2.0 * (wing.le[4][0] + 0.66 * span * 0.62), kind: 'vulture', flying: true, headY: 0.68 * scale });
  if (scale !== 1) {
    spec.voxelSize *= scale;
  }
  return spec;
}
