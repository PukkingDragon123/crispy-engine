// The sand hippo, "dune behemoth": a real hippopotamus pushed into a desert monster (about 4 m long,
// 1.7 m at the plated shoulder) and its round calf. SDF sculpt on the critter kit (enemies/critterKit.ts,
// creatures/faunaKit.ts): one design in adult metres; the calf re-proportions it (a wider, shorter
// barrel, a bigger head and eyes) and the finished rig is scaled to its size (meta.scale).
//  - Anatomy: a deep sagging barrel on short pillar legs, a massive head with the eyes on periscope
//    turrets, ears and nostrils raised on top, heavy flews over a broad U-shaped lower jaw, the
//    curved lower tusks (the left one snapped), a tongue lying in its bowl.
//  - The monster layer: rows of keeled, sun-bleached osteoderm plates down the spine and flanks
//    (spiked over the shoulder hump and the loins), skin folds at the neck, behind the shoulders and
//    before the hips (the rig's joints hide in them), keratin scutes down the shins, nostril valves
//    that seal out the sand, heat-venting cheek frills (bony rays and a veined membrane), the red
//    "blood sweat" streaking from the eyes, claw-rake scars, a notched ear.
//  - Texture (CONTRACT.md rule 4): leather creases over the whole hide, a sun-scoured back, growth
//    rings and pits in every plate, ring wrinkles at the wrists and elbows, growth rings on the tusks.
// RIG (faces +Z, LEFT = +X, origin on the ground under the belly):
//   body (root, mid barrel) → chest → neck → head → jaw → tongue
//                                             head → eye_l/eye_r, lid_l/lid_r, ear_l/ear_r,
//                                                    nose_l/nose_r (nostril valves), frill_l/frill_r
//   chest → leg_fl → shin_fl → foot_fl → toes_fl (and fr)
//   body → rump → leg_bl → shin_bl → foot_bl → toes_bl (and br); rump → tail1 → tail2 → tail3
import * as THREE from 'three';
import type { RigInstance, RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { R5, fanFin } from '../enemies/critterKit';
import { type V, type Ramp, type F, ellF, capF, Un, smin, smax, tone, tex, shd, lit, faceUV, frac, nrm, cross, dot, sub, add, mul, L3, sstep, grain, punct } from '../enemies/sdf';
import { CB, cutF, smU, eyePart, chain } from './faunaKit';

type Look = { baby: boolean; s: number; bw: number; bl: number; drop: number; hk: number; lift: number; eyeK: number; lr: number; vs: number; hvs: number; evs: number };
const ADULT: Look = { baby: false, s: 1, bw: 1, bl: 1, drop: 0, hk: 1, lift: 0, eyeK: 1, lr: 1, vs: 1 / 19, hvs: 1 / 26, evs: 1 / 60 };
const BABY: Look = { baby: true, s: 0.36, bw: 1.1, bl: 0.9, drop: 0.03, hk: 1.1, lift: 0.25, eyeK: 1.5, lr: 1.12, vs: 1 / 15, hvs: 1 / 20, evs: 1 / 44 };

const J = {
  bodyC: [0, 0.98, -0.12] as V,
  chestJ: [0, 1.04, 0.3] as V,
  rumpJ: [0, 1.04, -0.6] as V,
  neckJ: [0, 1.1, 1.02] as V,
  neck: [0, 1.12, 1.22] as V,
  headJ: [0, 1.12, 1.29] as V,
  hinge: [0, 1.0, 1.42] as V,
  turret: [0.3, 1.46, 1.6] as V,
  ear: [0.235, 1.56, 1.37] as V,
  frill: [0.53, 1.15, 1.4] as V,
  shoulder: [0.5, 0.92, 0.72] as V,
  elbow: [0.53, 0.52, 0.78] as V,
  fWrist: [0.54, 0.22, 0.84] as V,
  fToe: [0.54, 0.075, 0.97] as V,
  hip: [0.48, 0.95, -0.98] as V,
  knee: [0.52, 0.55, -0.87] as V,
  bHock: [0.53, 0.22, -1.0] as V,
  bToe: [0.53, 0.075, -0.87] as V,
  tail: [[0, 1.26, -1.42], [0, 1.12, -1.57], [0, 0.98, -1.66], [0, 0.85, -1.71], [0, 0.71, -1.73]] as V[],
};
const EYE_R = 0.08;
const cutNeck = (y: number) => 1.02 + (1.2 - y) * 0.12;
const cutChest = (y: number) => 0.3 - (y - 1.0) * 0.2;
const cutRump = (y: number) => -0.6 + (y - 1.0) * 0.17;
const NOS_A: V = [0.105, 1.35, 2.245], NOS_B: V = [0.18, 1.34, 2.31];
const fx = (p: V, s: number): V => [p[0] * s, p[1], p[2]];
/** a value along a list of samples, t 0..1 */
const along = (a: number[], t: number) => { const g = Math.max(0, Math.min(1, t)) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(g)); return a[i] + (a[i + 1] - a[i]) * (g - i); };

// ---------------------------------------------------------------- palettes
const HIDE_A = R5(0xc8a690, 0xb38f7a, 0x977061, 0x6c4e42, 0x3e2820), HIDE_C = R5(0xf2c8b4, 0xe2ac96, 0xc88e7c, 0x9c665a, 0x603c36);
const BELLY_A = R5(0xe4bcaa, 0xd4a494, 0xc0907e, 0x946454, 0x603e34), BELLY_C = R5(0xfadace, 0xf0c4b4, 0xe0a898, 0xb47a6c, 0x744c44);
const SCOUR = R5(0xeedcbc, 0xdcc6a2, 0xc4aa8a, 0x9a8068, 0x604c3c);
const PLATE_A = R5(0xfaf0d8, 0xecdcbc, 0xd0b890, 0xa48866, 0x6a5440), PLATE_C = R5(0xfae8d8, 0xf0d2bc, 0xdcb6a0, 0xb08a76, 0x7a5a4c);
const IVORY = R5(0xfffaea, 0xf6ecd0, 0xe6d4b0, 0xc4a880, 0x8e7656);
const LIP = R5(0xe8a898, 0xd48c80, 0xb87064, 0x8c4c46, 0x5a2e2a), MOUTHC = R5(0xf0a8a0, 0xd88a84, 0xc06a66, 0x9a4a4a, 0x6a2c2e);
const NAIL = R5(0x9a8676, 0x7a6656, 0x5e4c40, 0x4a3c34, 0x2a2018), PAD = 0x56402f, SWEAT = 0xb4553a, SCAR = 0xead0bc, CREASE = 0x3e2820;
const FRILL_A = { mem: R5(0xe0845a, 0xcc643c, 0xa23a2a, 0x7e2a22, 0x4a1614), ray: R5(0xfaf0dc, 0xe6d6b4, 0xc8b28e, 0xa88c6a, 0x6e5a44) };
const FRILL_C = { mem: R5(0xfccab0, 0xf2b494, 0xe0907c, 0xc87064, 0xa05048), ray: R5(0xfff6e8, 0xf4e4cc, 0xe2ccb0, 0xd8bea4, 0xa88e74) };

function buildHippo(L: Look): RigSpec {
  const baby = L.baby;
  const cb = new CB(baby ? 'baby_hippo' : 'sand_hippo', L.vs);
  const legK = 1 - L.drop / 0.95;
  const B = (p: V): V => [p[0] * L.bw, p[1] - L.drop, p[2] * L.bl];
  const NB = B(J.neck);
  const H = (p: V): V => [NB[0] + (p[0] - J.neck[0]) * L.hk, NB[1] + L.lift + (p[1] - J.neck[1]) * L.hk, NB[2] + (p[2] - J.neck[2]) * L.hk];
  const G = (p: V): V => [p[0] * L.bw, p[1] * legK, p[2] * L.bl];
  const invB = (x: number, y: number, z: number): V => [x / L.bw, y + L.drop, z / L.bl];
  const invH = (x: number, y: number, z: number): V => [J.neck[0] + (x - NB[0]) / L.hk, J.neck[1] + (y - NB[1] - L.lift) / L.hk, J.neck[2] + (z - NB[2]) / L.hk];
  const invG = (x: number, y: number, z: number): V => [x / L.bw, y / legK, z / L.bl];
  const kB = Math.min(L.bw, L.bl, 1), kH = L.hk;
  const HIDE = baby ? HIDE_C : HIDE_A, BELLY = baby ? BELLY_C : BELLY_A, PLATE = baby ? PLATE_C : PLATE_A;
  const PL = new Set<number>([PLATE.hi, PLATE.lt, PLATE.base, PLATE.sh, PLATE.dk, IVORY.hi, IVORY.lt, IVORY.base, IVORY.sh]);
  const flags = (c: number) => (PL.has(c) ? VF.SOLID | VF.METAL : VF.SOLID);

  // ---------------------------------------------------------------- hide paint (design point q, vy: -1 belly .. +1 spine)
  const SCARS: [V, V][] = baby ? [] : [
    [[-0.74, 1.24, 0.1], [-0.72, 0.9, 0.36]], [[-0.77, 1.2, -0.0], [-0.75, 0.86, 0.26]], [[-0.78, 1.14, -0.1], [-0.76, 0.84, 0.14]],
    [[0.72, 1.28, -0.86], [0.78, 1.0, -0.6]], [[0.42, 1.52, -0.34], [0.58, 1.36, -0.04]],
  ];
  const segD = (p: V, a: V, b: V) => {
    const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)));
    return Math.hypot(...sub(p, add(a, mul(ab, t))));
  };
  const hide = (q: V, vy: number, x: number, y: number, z: number, n: V, vs: number) => {
    for (const [a, b] of SCARS) { const d = segD(q, a, b); if (d < 0.018) return SCAR; if (d < 0.034) return tone(HIDE, n, 0.6); }
    const R = vy > 0.5 ? SCOUR : vy < -0.45 ? BELLY : HIDE;
    const [ua, ub] = faceUV(x, y, z, n);
    return tex(R, tone(R, n, 0), grain(ua, ub, vs, 8, 11));
  };

  // ---------------------------------------------------------------- torso: chest hump, sagging barrel, rump, neck
  const E = (c: V, r: V, rot?: V) => ellF(c, r, rot);
  const tPr: F[] = [
    E([0, 0.99, -0.12], [0.78, 0.56, 1.32]), E([0, 1.06, 0.6], [0.76, 0.57, 0.66]), E([0, 1.02, -0.92], [0.76, 0.56, 0.62]),
    E([0, 0.75, -0.05], [0.66, 0.36, 1.05]), capF([0, 1.02, 0.9], [0, 1.1, 1.34], 0.53, 0.47), E([0, 0.84, 1.08], [0.42, 0.26, 0.3]),
    E([0.5, 0.86, 0.72], [0.28, 0.42, 0.34]), E([-0.5, 0.86, 0.72], [0.28, 0.42, 0.34]), E([0.48, 0.88, -0.96], [0.3, 0.44, 0.42]),
    E([-0.48, 0.88, -0.96], [0.3, 0.44, 0.42]), E([0, 1.5, -0.25], [0.42, 0.12, 0.6]), E([0, 1.4, 0.48], [0.46, 0.2, 0.42]),
  ];
  const torsoBase = Un(0.16, tPr);
  // skin folds round the neck, behind the shoulders and before the hips (the flanks only)
  const folds = (q: V) => {
    const fl = sstep(0.5, 0.62, q[1]) * sstep(1.46, 1.32, q[1]);
    let g = 0;
    const cuts = [cutChest(q[1]), cutRump(q[1]), cutNeck(q[1]), ...(baby ? [] : [cutNeck(q[1]) + 0.125, cutNeck(q[1]) + 0.25, cutChest(q[1]) - 0.075, cutRump(q[1]) + 0.075])];
    cuts.forEach((c, i) => {
      const w = i > 2 ? 0.018 : 0.03, dz = q[2] - c;
      g = Math.max(g, (i > 2 ? 0.5 : 1) * Math.exp(-((dz / w) ** 2)));
    });
    return g * (q[2] > 0.9 ? 1 : fl) * (baby ? 0.025 : 0.04);
  };
  // osteoderm plates: a single file of big keeled plates down the spine (spiked over the hump and
  // the loins) and a staggered flanking row each side
  const topY = (x: number, z: number) => { let y = 2.2; while (y > 0.5 && torsoBase(x, y, z) > 0) y -= 0.01; return y; };
  interface Plate { c: V; f: F; a: number; b: number }
  const plates: Plate[] = [];
  const bell = (z: number) => Math.max(Math.exp(-(((z + 0.15) / 0.55) ** 2)), 0.85 * Math.exp(-(((z - 0.55) / 0.3) ** 2)));
  const addPlate = (x: number, z: number, a: number, b: number, h: number, roll: number, spike: number) => {
    const yt = topY(x, z);
    const c: V = [x, yt + h * 0.15, z];
    const body = ellF(c, [b, h, a], [0.3, 0, roll]);
    const keel = capF(add(c, [Math.sin(-roll) * h * 0.7, h * 0.72, -a * 0.75]), add(c, [Math.sin(-roll) * h * 0.95, h * 0.98, a * 0.45]), 0.022, 0.026);
    const sp = spike > 0 ? capF(add(c, [0, h * 0.7, a * 0.1]), add(c, [Math.sin(-roll) * spike, h + spike * 1.6, -a * 0.6]), 0.06, 0.012) : null;
    const f: F = (px, py, pz) => { let d = smin(body(px, py, pz), keel(px, py, pz), 0.03); if (sp) d = smin(d, sp(px, py, pz), 0.04); return d; };
    plates.push({ c, f: Object.assign(f, { bc: c, br: Math.max(a, b, h) + spike * 2 + 0.1 }) as F, a, b });
  };
  for (let z = 1.12; z > -1.4; z -= baby ? 0.3 : 0.235) {
    const k = bell(z);
    addPlate(0, z, 0.22 + 0.08 * k, 0.17 + 0.06 * k, (0.1 + 0.08 * k) * (baby ? 0.5 : 1), 0, k > 0.8 && !baby ? 0.12 + 0.1 * k : 0);
  }
  for (const s of [1, -1]) for (let z = 1.0; z > -1.3; z -= baby ? 0.34 : 0.27) {
    const k = bell(z);
    addPlate(s * (0.32 + 0.04 * k), z - 0.12, 0.17 + 0.05 * k, 0.14 + 0.04 * k, (0.06 + 0.04 * k) * (baby ? 0.5 : 1), -s * 0.55, 0);
  }
  const plateU = plates.length ? Un(0.02, plates.map((p) => p.f)) : () => 1e9;
  const torsoD = (q: V) => smin(torsoBase(...q) + folds(q), plateU(...q), 0.05);
  const torsoPaint = (vs: number) => (x: number, y: number, z: number, n: V, d: number) => {
    if (d < -vs * 2.5) return HIDE.base;
    const q = invB(x, y, z);
    if (plateU(...q) < torsoBase(...q) + folds(q) - 0.005) {
      // the plate: growth rings round its centre, pits, a lit keel
      let best = plates[0], bd = Infinity;
      for (const p of plates) { const dd = p.f(...q); if (dd < bd) { bd = dd; best = p; } }
      const r = Math.hypot((q[0] - best.c[0]) / best.b, (q[2] - best.c[2]) / best.a);
      const c = tone(PLATE, n, 0.15);
      if (r > 0.92) return PLATE.dk; // the dark seam where the plate grows out of the hide
      if (n[1] > 0.8 && Math.abs(q[0] - best.c[0]) < 0.035) return PLATE.hi; // the lit keel
      return r > 0.62 && r < 0.74 ? shd(PLATE, c) : c; // a growth ring
    }
    if (folds(q) > (baby ? 0.016 : 0.026)) return tone(HIDE, n, -0.5) === HIDE.sh ? CREASE : HIDE.sh;
    const vy = (q[1] - 0.98) / 0.6 + (n[1] < -0.4 ? -0.6 : 0);
    return hide(q, vy, x, y, z, n, vs);
  };
  const tBox: [V, V] = [B([-1.0, 0.0, -1.75]), B([1.0, 2.3, 1.6])];
  const tW = (x: number, y: number, z: number) => torsoD(invB(x, y, z)) * kB;
  const zq = (x: number, y: number, z: number) => invB(x, y, z);
  const m = 0.1, ins = L.vs * 2;
  cb.p('body', undefined, B(J.bodyC));
  cb.rast('body', tBox, (x, y, z) => { const q = zq(x, y, z); return Math.max(tW(x, y, z), (q[2] - cutChest(q[1])) * kB, (cutRump(q[1]) - q[2]) * kB); }, torsoPaint(L.vs), flags);
  cb.p('chest', 'body', B(J.chestJ));
  cb.rast('chest', tBox, (x, y, z) => { const q = zq(x, y, z); return cutF(Math.max(tW(x, y, z), (q[2] - cutNeck(q[1])) * kB), (cutChest(q[1]) - q[2]) * kB, m, ins); }, torsoPaint(L.vs), flags);
  cb.p('neck', 'chest', B(J.neckJ));
  cb.rast('neck', tBox, (x, y, z) => { const q = zq(x, y, z); return cutF(Math.max(tW(x, y, z), (q[2] - J.headJ[2] - 0.13) * kB), (cutNeck(q[1]) - q[2]) * kB, m, ins); }, torsoPaint(L.vs), flags);
  cb.p('rump', 'body', B(J.rumpJ));
  cb.rast('rump', tBox, (x, y, z) => { const q = zq(x, y, z); return cutF(tW(x, y, z), (q[2] - cutRump(q[1])) * kB, m, ins); }, torsoPaint(L.vs), flags);

  // ---------------------------------------------------------------- the head and the jaw
  const RE = EYE_R * L.hk * L.eyeK;
  const fwdL = nrm([0.55, 0.25, 0.8]);
  const eyeD = (s: number): V => fx(add(J.turret, mul(fwdL, 0.135 - (RE / L.hk) * 0.55)), s); // head design space
  const TUSK: V[] = [[0.36, 0.9, 2.06], [0.44, 1.1, 2.19], [0.51, 1.3, 2.18], [0.54, 1.45, 2.06], [0.52, 1.53, 1.94]];
  const TUSK_R = [0.085, 0.074, 0.058, 0.036, 0.016];
  const tusks = [1, -1].map((s) => {
    const pts = TUSK.map((p) => fx(p, s));
    const snapped = s > 0;
    const use = snapped ? pts.slice(0, 4) : pts;
    return chain(use, (t) => along(snapped ? [0.085, 0.074, 0.058, 0.045] : TUSK_R, t));
  });
  const hPr: F[] = [
    E([0, 1.3, 1.54], [0.44, 0.33, 0.4]), E([0.34, 1.12, 1.55], [0.25, 0.26, 0.3]), E([-0.34, 1.12, 1.55], [0.25, 0.26, 0.3]),
    E([0, 1.18, 2.0], [0.42, 0.25, 0.46]), E([0.27, 1.04, 2.08], [0.29, 0.22, 0.34]), E([-0.27, 1.04, 2.08], [0.29, 0.22, 0.34]),
    E([0, 1.03, 2.32], [0.3, 0.14, 0.16]), E([0, 1.33, 1.95], [0.28, 0.12, 0.28]), E([0.14, 1.27, 2.27], [0.1, 0.075, 0.095]),
    E([-0.14, 1.27, 2.27], [0.1, 0.075, 0.095]), E(J.turret, [0.135, 0.12, 0.135]), E(fx(J.turret, -1), [0.135, 0.12, 0.135]),
    E([0, 1.5, 1.5], [0.28, 0.11, 0.2]), E([0.235, 1.53, 1.37], [0.09, 0.08, 0.08]), E([-0.235, 1.53, 1.37], [0.09, 0.08, 0.08]),
    capF([0, 1.1, 1.3], [0, 1.12, 1.45], 0.46, 0.46),
    // a horned brow shield over each periscope eye and a rugged nasal boss
    E([0.27, 1.6, 1.55], [0.12, 0.05, 0.13], [0.3, 0, -0.4]), E([-0.27, 1.6, 1.55], [0.12, 0.05, 0.13], [0.3, 0, 0.4]),
    E([0, 1.42, 2.06], [0.12, 0.06, 0.14]),
  ];
  const headBase = Un(0.09, hPr);
  const jawRoom = E([0, 0.4, 2.1], [0.56, 0.6, 0.85]), palate = E([0, 0.95, 1.98], [0.27, 0.14, 0.5]);
  const headD = (q: V) => {
    let f = smax(smax(headBase(...q), -jawRoom(...q), 0.07), -palate(...q), 0.06);
    for (const s of [1, -1]) f = smax(f, -(Math.hypot(...sub(q, eyeD(s))) - (RE / L.hk) * 1.07), 0.02);
    if (!baby) for (const t of tusks) f = smax(f, -(t(...q)[0] - 0.012), 0.01);
    return Math.max(f, 1.23 - q[2]);
  };
  const jPr: F[] = [
    capF([0, 0.92, 1.45], [0, 0.86, 2.12], 0.37, 0.32), E([0.24, 0.87, 2.02], [0.29, 0.2, 0.36]), E([-0.24, 0.87, 2.02], [0.29, 0.2, 0.36]),
    E([0.34, 0.93, 1.56], [0.23, 0.2, 0.27]), E([-0.34, 0.93, 1.56], [0.23, 0.2, 0.27]), E([0, 0.93, 2.3], [0.27, 0.1, 0.15]),
    E([0, 0.82, 2.18], [0.22, 0.07, 0.16]), // the keratin spade under the chin
  ];
  const jawBase = Un(0.09, jPr), lipLine = E([0, 1.62, 2.0], [0.6, 0.6, 0.95]), bowl = E([0, 1.02, 1.93], [0.24, 0.1, 0.42]);
  const pegs = [1, -1].flatMap((s) => [capF(fx([0.07, 0.93, 2.36], s), fx([0.09, 0.955, 2.56], s), 0.036, 0.028), capF(fx([0.19, 0.93, 2.32], s), fx([0.24, 0.955, 2.5], s), 0.033, 0.025)]);
  const buds = [1, -1].flatMap((s) => [E(fx([0.36, 0.97, 2.08], s), [0.05, 0.06, 0.05]), E(fx([0.1, 0.95, 2.42], s), [0.035, 0.03, 0.04])]);
  const ivoryD = (q: V) => (baby ? Math.min(...buds.map((b) => b(...q))) : Math.min(...tusks.map((t) => t(...q)[0]), ...pegs.map((p) => p(...q))));
  const jawD = (q: V) => Math.min(Math.max(smax(smax(jawBase(...q), -lipLine(...q), 0.07), -bowl(...q), 0.05), 1.26 - q[2]), ivoryD(q));
  const hW = (x: number, y: number, z: number) => headD(invH(x, y, z)) * kH;
  const jW = (x: number, y: number, z: number) => jawD(invH(x, y, z)) * kH;
  const headPaint = (jaw: boolean) => (x: number, y: number, z: number, n: V, d: number) => {
    if (d < -L.hvs * 2.5) return HIDE.base;
    const q = invH(x, y, z);
    if (ivoryD(q) < 0.006) {
      const t = (q[1] - 0.9) / 0.63;
      if (!baby && q[0] > 0 && q[1] > 1.4) return IVORY.sh; // the snapped end
      return frac(t * 7) < 0.18 ? IVORY.sh : tone(IVORY, n, 0.2);
    }
    // the mouth: lips rolled over pink gums, a ridged palate, the tongue bowl
    if (!jaw && q[1] < 1.02 && q[2] > 1.5) return q[1] < 0.99 && Math.abs(q[0]) < 0.3 && frac(q[2] * 16) < 0.3 ? MOUTHC.sh : tone(LIP, n, 0);
    if (jaw && q[1] > 0.95) return bowl(...q) < 0.03 ? MOUTHC.base : tone(LIP, n, 0.1);
    for (const s of [1, -1]) {
      const e = eyeD(s);
      const de = Math.hypot(...sub(q, e));
      if (de < (RE / L.hk) * 1.55) return tone(BELLY, n, 0.2); // pink skin round the eye
      // blood sweat streaking down from the eye
      if (!baby && Math.sign(q[0]) === s && q[1] < e[1] - 0.05 && q[1] > e[1] - 0.42) {
        for (let k = 0; k < 3; k++) if (Math.abs(q[2] - (e[2] - 0.06 + k * 0.06)) < 0.014 && q[1] > e[1] - 0.18 - k * 0.08) return SWEAT;
      }
      if (segD(q, fx(NOS_A, s), fx(NOS_B, s)) < 0.022) return CREASE; // the nostril slits
    }
    // whisker pores on the muzzle
    if (q[2] > 2.1 && q[1] < 1.25 && q[1] > 1.02) {
      const [ua, ub] = faceUV(x, y, z, n);
      if (punct(ua, ub, L.hvs, 3)) return HIDE.sh;
    }
    if (jaw && q[1] < 0.86 && q[2] > 2.0) return tone(PLATE, n, 0.1); // the chin spade
    const vy = (q[1] - 1.2) / 0.3;
    return hide(q, vy, x, y, z, n, L.hvs);
  };
  const hBox: [V, V] = [H([-0.75, 0.55, 1.1]), H([0.75, 1.75, 2.7])];
  cb.p('head', 'neck', H(J.headJ), L.hvs);
  cb.rast('head', hBox, hW, headPaint(false), flags);
  cb.p('jaw', 'head', H(J.hinge), L.hvs);
  cb.rast('jaw', hBox, jW, headPaint(true), flags);
  {
    const lobes = [[1.66, 0.17, 0.065, 0.15], [1.86, 0.16, 0.06, 0.14], [2.04, 0.13, 0.055, 0.12], [2.17, 0.09, 0.045, 0.08]].map(([zz, rx, ry, rz]) => E([0, 0.965, zz], [rx, ry, rz]));
    const tg = Un(0.04, lobes);
    cb.p('tongue', 'jaw', H([0, 0.95, 1.6]), L.hvs);
    cb.rast('tongue', [H([-0.3, 0.85, 1.45]), H([0.3, 1.1, 2.3])], (x, y, z) => tg(...invH(x, y, z)) * kH, (x, y, z, n) => {
      const q = invH(x, y, z);
      return Math.abs(q[0]) < 0.018 && n[1] > 0.5 ? MOUTHC.sh : tone(MOUTHC, n, 0.2);
    });
  }

  // ---------------------------------------------------------------- eyes on periscope turrets, lids, ears, nostril valves, frills
  const iris = baby ? { lt: 0x7a4428, base: 0x5c3018, dk: 0x2e180a, pupil: 0x070404 } : { lt: 0xb46a32, base: 0x8a4a1e, dk: 0x40220e, pupil: 0x0a0605 };
  const ups: V = [0, 1, 0];
  for (const s of [1, -1]) {
    const sf = s > 0 ? '_l' : '_r';
    const ec = H(eyeD(s)), fw = fx(fwdL, s);
    eyePart(cb, 'eye' + sf, 'head', ec, RE, fw, iris, L.evs, { pupil: baby ? 0.52 : 0.4, catchSide: s, sclera: baby ? 0x24140e : 0x3a2218 });
    // the heavy lid: a hood of hide over the top of the eye (rotates down over it to blink)
    const r0 = RE * 1.06, r1 = r0 + Math.max(L.hvs * 1.4, RE * 0.22), cut = baby ? 0.62 : 0.42;
    cb.p('lid' + sf, 'head', ec, L.hvs);
    cb.rast('lid' + sf, [sub(ec, [r1 + 0.05, r1 + 0.05, r1 + 0.05]), add(ec, [r1 + 0.05, r1 + 0.05, r1 + 0.05])], (x, y, z) => {
      const d = sub([x, y, z], ec), l = Math.hypot(...d) || 1e-6, nn = mul(d, 1 / l);
      return Math.max(Math.abs(l - (r0 + r1) / 2) - (r1 - r0) / 2, (cut - dot(nn, ups)) * l, (-0.2 - dot(nn, fw)) * l, -hW(x, y, z));
    }, (x, y, z, n) => {
      const d = sub([x, y, z], ec), l = Math.hypot(...d) || 1e-6;
      return dot(d, ups) / l < cut + 0.1 ? 0x5a3a2e : tone(BELLY, n, 0.2);
    });
    // the ear: a small cupped oval, pink inside; the right one has an old notch bitten out
    const eb = H(fx(J.ear, s));
    const ecn = add(eb, mul(fx([0.025, 0.08, -0.02], s), L.hk)), er: V = [0.07 * L.hk, 0.1 * L.hk, 0.045 * L.hk];
    const earE = ellF(ecn, er, [-0.25, 0, -0.5 * s]), cup = ellF(add(ecn, [0, 0.015 * L.hk, 0.03 * L.hk]), mul(er, 0.7), [-0.25, 0, -0.5 * s]);
    const notch = !baby && s < 0 ? ellF(add(eb, fx([0.06, 0.16, -0.03], -1)), [0.03, 0.035, 0.06]) : null;
    cb.p('ear' + sf, 'head', eb, L.hvs);
    cb.rast('ear' + sf, [sub(eb, [0.2, 0.1, 0.2]), add(eb, [0.2, 0.3, 0.2])], (x, y, z) => {
      let f = smax(earE(x, y, z), -cup(x, y, z), 0.01);
      if (notch) f = Math.max(f, -notch(x, y, z));
      return f;
    }, (x, y, z, n) => (cup(x, y, z) < 0.012 ? tone(LIP, n, 0.2) : tone(HIDE, n, 0.1)));
    // the nostril valve: a lip of hide beside the slit that folds over it to seal out the sand
    const a = H(fx(NOS_A, s)), b = H(fx(NOS_B, s)), mid = L3(a, b, 0.5);
    const na = fx(nrm(sub(NOS_B, NOS_A)), s);
    const perp = nrm([na[2], 0, -na[0]]);
    const hinge = add(mid, mul([0, -0.01, 0], L.hk));
    const fc = add(mid, mul(add(mul(perp, 0.036 * s), [0, 0.006, 0]), L.hk));
    const flap = ellF(fc, [0.08 * L.hk, 0.032 * L.hk, 0.042 * L.hk], [0, -Math.atan2(na[2], na[0]), 0]);
    cb.p('nose' + sf, 'head', hinge, L.hvs);
    cb.rast('nose' + sf, [sub(fc, [0.12, 0.08, 0.12]), add(fc, [0.12, 0.08, 0.12])], flap, (x, y, z, n) => tone(n[1] > 0.5 ? SCOUR : HIDE, n, 0.1));
    // the heat-venting frill: bony rays fanned back along the cheek, a veined membrane between them
    const FR = baby ? FRILL_C : FRILL_A, K = baby ? 0.7 : 1;
    const piv = H(fx(J.frill, s));
    const back = nrm(fx([0.62, 0.05, -1], s)), upv = nrm(sub(ups, mul(back, dot(ups, back))));
    const tips = [-0.35, 0.05, 0.45, 0.85, 1.22].map((an, i) => add(piv, mul(nrm(add(mul(back, Math.cos(an)), mul(upv, Math.sin(an)))), [0.36, 0.48, 0.54, 0.5, 0.36][i] * L.hk * K)));
    const fin = fanFin(piv, tips, Math.max(0.014 * L.hk, L.hvs * 0.6), 0.2);
    const rays = tips.map((t) => capF(piv, add(piv, mul(sub(t, piv), 1.1)), Math.max(0.03 * L.hk * K, L.hvs * 0.75), L.hvs * 0.6));
    cb.p('frill' + sf, 'head', piv, L.hvs);
    cb.rast('frill' + sf, [sub(piv, [0.7, 0.7, 0.7]), add(piv, [0.7, 0.7, 0.7])], (x, y, z) => Math.min(fin.f(x, y, z), ...rays.map((r) => r(x, y, z))), (x, y, z, n) => {
      if (Math.min(...rays.map((r) => r(x, y, z))) < L.hvs * 0.3) return tone(FR.ray, n, 0.15);
      const [sa, r] = fin.at(x, y, z);
      if (frac((sa + r * 0.6) * 3) < 0.14 && r > 0.25) return FR.mem.dk; // veins branching toward the rim
      return r > 0.82 ? FR.mem.hi : r < 0.35 ? FR.mem.sh : tone(FR.mem, n, 0.1);
    });
  }

  // ---------------------------------------------------------------- pillar legs: upper, lower, foot (pad), toes
  const lr = L.lr;
  const torsoW = (x: number, y: number, z: number) => torsoBase(...invB(x, y, z)) * kB;
  for (const front of [true, false]) for (const s of [1, -1]) {
    const k = (front ? 'f' : 'b') + (s > 0 ? 'l' : 'r');
    const top = G(fx(front ? J.shoulder : J.hip, s)), mid = G(fx(front ? J.elbow : J.knee, s)), low = G(fx(front ? J.fWrist : J.bHock, s));
    const toeJ = G(fx(front ? J.fToe : J.bToe, s));
    const ft = fx(front ? J.fWrist : J.bHock, s);
    const padC = G([ft[0], 0.075, ft[2] + 0.03]);
    const legPaint = (x: number, y: number, z: number, n: V, d: number) => {
      if (d < -L.vs * 2.5) return HIDE.base;
      const q = invG(x, y, z);
      if (q[1] < 0.05) return PAD;
      if (q[1] > 0.13 && q[1] < 0.36 && frac(q[1] * 11 + Math.sin(q[0] * 20 + q[2] * 13) * 0.08) < 0.2) return tone(HIDE, n, -0.4) === HIDE.sh ? CREASE : HIDE.sh;
      if (q[1] > 0.46 && q[1] < 0.6 && frac(q[1] * 10 + Math.sin(q[0] * 17 + q[2] * 11) * 0.08) < 0.16) return HIDE.sh;
      return hide(q, Math.abs(q[0]) > 0.55 ? 0.1 : -0.2, x, y, z, n, L.vs);
    };
    const legF = Un(0.08, [capF(top, mid, (front ? 0.28 : 0.3) * lr, 0.23 * lr), ellF(add(top, [s * 0.04, -0.12, front ? 0.06 : -0.04]), [0.24 * lr, 0.24 * lr, 0.26 * lr])]);
    const shinF = Un(0.06, [capF(mid, low, 0.23 * lr, 0.2 * lr), ellF(add(mid, [s * 0.02, -0.08, front ? 0.02 : -0.03]), [0.21 * lr, 0.16 * lr, 0.21 * lr])]);
    // keratin scutes down the front of the shin
    const scutes = baby ? [] : [0.28, 0.66].map((t) => { const p = L3(mid, low, t); return ellF(add(p, [0, 0, 0.17 * lr]), [0.09 * lr, 0.085 * lr, 0.05 * lr], [0.15, 0, 0]); });
    const footF = Un(0.05, [capF(low, add(padC, [0, 0.06, 0]), 0.2 * lr, 0.21 * lr), ellF(padC, [0.22 * lr, 0.085 * legK, 0.23 * lr]), ellF(add(padC, [0, -0.035, 0.04]), [0.25 * lr, 0.042 * legK, 0.24 * lr])]);
    const toeList = [-0.82, -0.27, 0.27, 0.82].map((an) => {
      const d: V = [Math.sin(an), 0, Math.cos(an)];
      return { toe: capF(add(padC, mul(d, 0.1)), add(padC, add(mul(d, 0.25), [0, -0.02, 0])), 0.075 * lr, 0.062 * lr), nail: capF(add(padC, add(mul(d, 0.24), [0, -0.022, 0])), add(padC, add(mul(d, 0.32), [0, -0.03, 0])), 0.058 * lr, 0.04 * lr), d };
    });
    const ax1 = nrm(sub(mid, top)), ax2 = nrm(sub(low, mid));
    const pMid = (x: number, y: number, z: number) => dot(sub([x, y, z], mid), ax1), pLow = (x: number, y: number, z: number) => dot(sub([x, y, z], low), ax2);
    const lb = (c: V, r: number): [V, V] => [sub(c, [r, r, r]), add(c, [r, r, r])];
    cb.p('leg_' + k, front ? 'chest' : 'rump', top);
    cb.rast('leg_' + k, lb(L3(top, mid, 0.5), 0.6), (x, y, z) => Math.max(legF(x, y, z), pMid(x, y, z) - 0.02, -(torsoW(x, y, z) + 0.08)), legPaint);
    cb.p('shin_' + k, 'leg_' + k, mid);
    cb.rast('shin_' + k, lb(L3(mid, low, 0.5), 0.5), (x, y, z) => cutF(Math.max(scutes.length ? smin(shinF(x, y, z), Math.min(...scutes.map((f) => f(x, y, z))), 0.03) : shinF(x, y, z), pLow(x, y, z)), -pMid(x, y, z), 0.08, L.vs * 1.5), (x, y, z, n, d) => {
      if (scutes.length && Math.min(...scutes.map((f) => f(x, y, z))) < shinF(x, y, z) - 0.005) return tone(PLATE, n, 0.1) === PLATE.lt && frac(y * 22) < 0.3 ? PLATE.base : tone(PLATE, n, 0.1);
      return legPaint(x, y, z, n, d);
    }, flags);
    cb.p('foot_' + k, 'shin_' + k, low);
    cb.rast('foot_' + k, lb(padC, 0.45), (x, y, z) => Math.max(cutF(footF(x, y, z), -pLow(x, y, z), 0.06, L.vs * 1.5), -y), legPaint);
    cb.p('toes_' + k, 'foot_' + k, toeJ);
    cb.rast('toes_' + k, lb(padC, 0.45), (x, y, z) => Math.max(Math.min(...toeList.map((t) => Math.min(t.toe(x, y, z), t.nail(x, y, z)))), -y, -(footF(x, y, z) + L.vs * 1.2)), (x, y, z, n) => {
      for (const t of toeList) if (t.nail(x, y, z) < 0.004 && t.toe(x, y, z) > -0.004) return dot(sub([x, y, z], padC), t.d) > 0.29 * lr ? NAIL.hi : tone(NAIL, n, 0.1);
      return y < 0.05 ? PAD : legPaint(x, y, z, n, 0);
    }, flags);
  }

  // ---------------------------------------------------------------- the tail: a short, flattened, plated club with a bristle tuft
  {
    const TP = J.tail.map(B);
    const tc = chain(TP, (t) => along([0.13, 0.115, 0.095, 0.07, 0.04], t) * L.bw);
    const tailF = (x: number, y: number, z: number) => {
      const [d, t] = tc(x, y, z);
      const r = (0.13 - t * 0.09) * L.bw;
      return Math.max(d, Math.abs(x) - r * 0.72);
    };
    const tip = TP[4];
    const bristles = Array.from({ length: 9 }, (_, b) => {
      const an = (b / 8 - 0.5) * 1.8;
      const root = add(tip, [Math.sin(an) * 0.025, 0.03, 0]);
      return capF(root, add(root, [Math.sin(an) * 0.05, -0.12 - Math.cos(an) * 0.03, -0.03]), Math.max(0.012, L.vs * 0.62), Math.max(0.008, L.vs * 0.5));
    });
    const names = ['tail1', 'tail2', 'tail3'];
    const pl = TP.slice(0, 3).map((p, i) => { const n = nrm(sub(TP[i], TP[i + 1])); return (x: number, y: number, z: number) => dot(sub([x, y, z], p), n); });
    names.forEach((nm, i) => {
      cb.p(nm, i ? names[i - 1] : 'rump', TP[i]);
      cb.rast(nm, [B([-0.3, 0.4, -1.95]), B([0.3, 1.45, -1.3])], (x, y, z) => {
        let f = tailF(x, y, z);
        if (i === 2) f = Math.min(f, ...bristles.map((b) => b(x, y, z)));
        if (i < 2) f = Math.max(f, -pl[i + 1](x, y, z));
        return i ? cutF(f, pl[i](x, y, z), 0.05, L.vs * 1.2) : Math.max(f, pl[0](x, y, z) - 0.05);
      }, (x, y, z, n, d) => {
        if (i === 2 && Math.min(...bristles.map((b) => b(x, y, z))) < 0.002 && tailF(x, y, z) > 0) return frac(x * 40) < 0.5 ? 0xe6d8c2 : 0x584034;
        if (d < -L.vs * 2.5) return HIDE.base;
        const q = invB(x, y, z);
        return n[1] > 0.6 ? tex(PLATE, tone(PLATE, n, 0), frac(q[2] * 9) < 0.25 ? 1 : 0) : hide(q, 0.2, x, y, z, n, L.vs);
      }, flags);
    });
  }

  // ---------------------------------------------------------------- sockets, meta; then the rig is scaled to its size
  cb.sock('mouth', 'head', H([0, 1.0, 2.36]));
  cb.sock('back', 'body', B([0, 1.66, 0]));
  cb.sock('head_top', 'head', H([0, 1.66, 1.45]));
  cb.sock('nostril_l', 'head', H([0.14, 1.36, 2.28]));
  cb.sock('nostril_r', 'head', H([-0.14, 1.36, 2.28]));
  const s = L.s;
  const spec = cb.build({
    kind: 'hippo',
    baby,
    scale: s,
    height: (H(J.turret)[1] + 0.14 * L.hk) * s,
    backY: B([0, baby ? 1.6 : 1.68, 0])[1] * s,
    halfLen: 1.5 * L.bl * s,
    halfWid: 0.78 * L.bw * s,
    radius: 0.86 * L.bw * s,
    length: (H([0, 1, 2.5])[2] - B([0, 1, -1.6])[2]) * s,
    headZ: H([0, 1, 2.2])[2] * s,
    wallowDrop: 0.5 * s,
    burrowDrop: (1.12 - L.drop * 0.5) * s,
    lidAxis: nrm([0.8, 0, -0.55]),
    noseAxis: nrm(sub(NOS_B, NOS_A)),
  });
  if (s !== 1) {
    spec.voxelSize *= s;
    for (const p of spec.parts) if (p.vs) p.vs *= s;
  }
  return spec;
}

let adultSpec: RigSpec | null = null, babySpec: RigSpec | null = null;
/** the adult sand hippo (≈ 4 m long, 1.7 m at the plated shoulder) */
export function sandHippoRig(): RigSpec {
  return (adultSpec ??= buildHippo(ADULT));
}
/** the calf (≈ 1.4 m long, round and pink-cheeked, plate buds and tusk buds) */
export function babyHippoRig(): RigSpec {
  return (babySpec ??= buildHippo(BABY));
}

// ============================================================================ animation
const damp = (a: number, b: number, l: number, dt: number) => a + (b - a) * (1 - Math.exp(-l * dt));
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;
const GAIT = {
  walk: { lb: 0, lf: 0.25, rb: 0.5, rf: 0.75 },
  trot: { lb: 0.5, lf: 0, rb: 0, rf: 0.5 },
  gallop: { lb: 0, lf: 0.6, rb: 0.12, rf: 0.48 },
};
const LEGS: ['lf' | 'rf' | 'lb' | 'rb', string, number, boolean][] = [
  ['lf', 'fl', 1, true],
  ['rf', 'fr', -1, true],
  ['lb', 'bl', 1, false],
  ['rb', 'br', -1, false],
];
const _q = new THREE.Quaternion();
const _ax = new THREE.Vector3();
type Idle = 'none' | 'shake' | 'sniff' | 'shift' | 'flare' | 'gape';

export interface HippoDrive {
  /** ground speed (m/s) */
  speed: number;
  /** yaw rate (rad/s), leans into turns */
  turn?: number;
  /** 0 standing, 1 wallowing (lying sunk in the sand), 2 burrowed (only eyes, ears, nostrils and back show) */
  sink: number;
  /** yawn / threat gape 0..1 */
  yawn: number;
  /** bite phase 0..1 (< 0: none) — the jaws snap shut at ≈ 0.4 */
  bite: number;
  /** rage 0..1: head low, ears pinned, squinting, snorting, frills fanned */
  rage: number;
  /** head yaw toward something (rad, + = its left) */
  look: number;
  /** calf poses */
  mode?: 'normal' | 'carried' | 'thrown' | 'dizzy';
}

/**
 * Procedural animation for both hippo rigs. Writes every joint each frame,
 * root scale (squash) and the body's sink. Gaits blend by speed:
 * lateral-sequence walk → diagonal trot → rotary gallop; each leg runs a
 * 4-segment cycle (swing, flexing knee / elbow, folding wrist, curling toes,
 * then a planted, level pad).
 */
export class HippoAnim {
  t = Math.random() * 10;
  phase = Math.random();
  readonly s: number;
  readonly baby: boolean;
  private sq = 0;
  private sqV = 0;
  private sinkCur = 0;
  private lookY = 0;
  private blink = 0;
  private nextBlink = 1 + Math.random() * 3;
  private earT = [9, 9];
  private nextEar = 1.5 + Math.random() * 3;
  private wagT = 9;
  private nextWag = 4 + Math.random() * 6;
  private gal = 0;
  private trot = 0;
  private amp = 0;
  private frill = 0;
  private nose = 0;
  private breathPh = Math.random() * TAU;
  private breathRate = 1;
  private idle: Idle = 'none';
  private idleT = 0;
  private idleDur = 1;
  private idleLeg = 0;
  private nextIdle = 3 + Math.random() * 5;
  private tail = [0, 0, 0, 0, 0, 0];
  private tailV = [0, 0, 0, 0, 0, 0];
  /** digging wiggle while sinking into / heaving out of the sand 0..1 */
  digging = 0;
  /** how far the body is sunk into the sand right now (m) */
  drop = 0;
  /** current sink level (0 stand, 1 wallow, 2 burrow) */
  get sunk() {
    return this.sinkCur;
  }
  private lidAxis: [THREE.Vector3, THREE.Vector3];
  private noseAxis: [THREE.Vector3, THREE.Vector3];
  private bodyY: number;
  constructor(public rig: RigInstance) {
    const meta = rig.geo.spec.meta ?? {};
    this.s = meta.scale ?? 1;
    this.baby = !!meta.baby;
    this.bodyY = rig.geo.parts[rig.geo.index['body'] ?? 0]?.offset.y ?? 0;
    const a = meta.lidAxis ?? [0.8, 0, -0.55];
    this.lidAxis = [new THREE.Vector3(a[0], a[1], a[2]).normalize(), new THREE.Vector3(-a[0], a[1], -a[2]).normalize()];
    const na = meta.noseAxis ?? [0.75, 0, 0.66];
    this.noseAxis = [new THREE.Vector3(na[0], na[1], na[2]).normalize(), new THREE.Vector3(-na[0], na[1], na[2]).normalize()];
  }
  /** squash impulse (negative = squash down, e.g. a hunter bouncing on its back) */
  kick(v: number) {
    this.sqV += v;
  }
  private rot(n: string, x: number, y = 0, z = 0) {
    this.rig.nodes[n]?.rotation.set(x, y, z);
  }
  private axisRot(n: string, axis: THREE.Vector3, a: number) {
    const node = this.rig.nodes[n];
    if (node) node.quaternion.copy(_q.setFromAxisAngle(_ax.copy(axis), a));
  }

  update(dt: number, d: HippoDrive) {
    const t = (this.t += dt);
    const n = this.rig.nodes;
    const s = this.s;
    const mode = d.mode ?? 'normal';
    const rage = d.rage, yawn = d.yawn;
    // ---------------------------------------------------------------- gait
    const sp = d.speed / s;
    this.amp = damp(this.amp, clamp(sp / 1.1, 0, 1), 6, dt);
    this.trot = damp(this.trot, sstep(1.9, 3.4, sp), 4, dt);
    this.gal = damp(this.gal, sstep(5, 7.2, sp), 4, dt);
    const stride = (this.baby ? 1.25 : 1.6) + sp * 0.22;
    this.phase = (this.phase + (dt * Math.max(sp, this.amp * 0.6)) / stride) % 1;
    const ph = this.phase, amp = this.amp, tr = this.trot, gl = this.gal;
    // ---------------------------------------------------------------- sink (wallow / burrow)
    const prevSink = this.sinkCur;
    this.sinkCur = damp(this.sinkCur, d.sink, d.sink > this.sinkCur ? 0.9 : rage > 0.3 ? 4.5 : 1.6, dt);
    this.digging = clamp((Math.abs(this.sinkCur - prevSink) / Math.max(dt, 1e-4)) * 2, 0, 1);
    const w = Math.min(1, this.sinkCur), bur = Math.max(0, this.sinkCur - 1);
    const meta = this.rig.geo.spec.meta ?? {};
    const drop = (this.drop = (meta.wallowDrop ?? 0.5 * s) * w + ((meta.burrowDrop ?? 1.1 * s) - (meta.wallowDrop ?? 0.5 * s)) * bur);
    // ---------------------------------------------------------------- idle behaviours (standing about)
    const calmStand = mode === 'normal' && amp < 0.12 && this.sinkCur < 0.3 && rage < 0.15 && yawn < 0.1 && d.bite < 0;
    this.nextIdle -= dt;
    if (this.idle !== 'none') {
      this.idleT += dt;
      if (this.idleT >= this.idleDur || !calmStand) this.idle = 'none';
    } else if (calmStand && this.nextIdle <= 0) {
      const r = Math.random();
      this.idle = r < 0.24 ? 'shake' : r < 0.48 ? 'sniff' : r < 0.74 ? 'shift' : r < 0.88 ? 'flare' : 'gape';
      this.idleT = 0;
      this.idleDur = this.idle === 'shake' ? 1.1 : this.idle === 'sniff' ? 2.2 : this.idle === 'shift' ? 1.6 : this.idle === 'flare' ? 2.4 : 1.8;
      this.idleLeg = Math.floor(Math.random() * 4);
      this.nextIdle = 4 + Math.random() * 7;
    }
    const iK = this.idle === 'none' ? 0 : Math.sin(Math.PI * clamp(this.idleT / this.idleDur, 0, 1));
    const shake = this.idle === 'shake' ? iK : 0, sniff = this.idle === 'sniff' ? iK : 0, shift = this.idle === 'shift' ? iK : 0;
    const flareI = this.idle === 'flare' ? iK : 0, gapeI = this.idle === 'gape' ? iK : 0;
    // ---------------------------------------------------------------- breathing (faster after running and in a rage)
    this.breathRate = damp(this.breathRate, 1 + amp * 0.8 + gl * 1.2 + rage * 1.4, 0.6, dt);
    this.breathPh += dt * this.breathRate * (this.baby ? 2.6 : 1.8);
    const br = Math.sin(this.breathPh);
    for (const [part, k] of [['body', 1], ['chest', 0.8], ['rump', 0.4]] as [string, number][]) {
      const m = this.rig.meshes[part];
      if (m) m.scale.set(1 + br * 0.012 * k, 1 + br * 0.016 * k, 1);
    }
    // ---------------------------------------------------------------- body and spine
    const bob = (-(0.022 + 0.03 * tr) * Math.abs(Math.cos(ph * TAU * 2)) * (1 - gl) + 0.06 * gl * Math.sin(ph * TAU)) * amp * s;
    let roll = 0.035 * amp * Math.sin(ph * TAU) * (1 - tr * 0.5) * (1 - gl) - (d.turn ?? 0) * 0.05;
    let pitch = 0.08 * gl * Math.sin(ph * TAU + 1.2) * amp - 0.05 * yawn;
    roll += Math.sin(t * 9) * 0.07 * this.digging;
    if (d.bite >= 0) pitch += 0.06 * sstep(0.32, 0.42, d.bite) * (1 - sstep(0.5, 1, d.bite));
    if (mode === 'dizzy') roll += Math.sin(t * 6) * 0.08;
    // weight shift: lean off the foot being lifted
    if (shift > 0) roll += (this.idleLeg & 1 ? 1 : -1) * 0.03 * shift;
    n['body']?.position.set(n['body'].position.x, this.bodyY + bob - drop, n['body'].position.z);
    this.rot('body', pitch, 0, roll);
    // the spine: shoulders and hips swing against each other at a walk, flex and extend at a gallop
    const sw = Math.sin(ph * TAU) * amp * (1 - gl);
    const flex = Math.sin(ph * TAU + 0.9) * gl * amp;
    this.rot('chest', 0.05 * flex - 0.02 * w + br * 0.006, 0.045 * sw + (d.turn ?? 0) * 0.04, 0.012 * sw);
    this.rot('rump', -0.06 * flex + 0.04 * bur, -0.04 * sw - (d.turn ?? 0) * 0.03, -0.01 * sw);
    // ---------------------------------------------------------------- legs
    LEGS.forEach(([k, id, side, front], li) => {
      const off = lerp(lerp(GAIT.walk[k], GAIT.trot[k], tr), GAIT.gallop[k], gl);
      const a = (ph + off) * TAU;
      const A = (0.32 + 0.12 * tr + 0.2 * gl) * amp;
      const swing = Math.sin(a), lift = Math.max(0, Math.cos(a)) * amp;
      let ux = -A * swing * (front ? 0.55 : 0.5), uz = 0;
      let kx = lift * (front ? 0.85 : 0.75);
      // foot: level on the ground through the stance, folding back as it lifts
      let fx = -(ux + kx) * (1 - Math.min(1, lift * 1.4)) + lift * (front ? 0.9 : 0.4);
      let tx = lift * 0.55 - (1 - lift) * 0.08 * amp;
      // idle: lift one foot and set it down again
      if (shift > 0 && li === this.idleLeg) {
        kx += 0.5 * shift;
        ux -= 0.12 * shift;
        fx += 0.25 * shift;
        tx += 0.3 * shift;
      }
      // lying down: front legs reach forward, hind legs fold under, all splay a little
      ux += (front ? -0.7 : -0.55) * w;
      kx += (front ? 1.35 : 1.5) * w;
      fx += (front ? -0.55 : -0.85) * w;
      uz += side * 0.22 * w;
      if (mode === 'carried') {
        ux = Math.sin(t * 17 + (front ? 0 : 1.6) + side) * 0.65;
        kx = 0.4 + Math.sin(t * 17 + side * 2) * 0.3;
        fx = 0.3 + Math.sin(t * 17 + side * 2 + 0.8) * 0.4;
        tx = 0.4;
        uz = side * 0.2;
      } else if (mode === 'thrown') {
        ux = front ? -0.9 : 0.8;
        uz = side * 0.55;
        kx = 0.2;
        fx = front ? -0.3 : 0.4;
        tx = -0.2;
      }
      this.rot('leg_' + id, ux, 0, uz);
      this.rot('shin_' + id, kx);
      this.rot('foot_' + id, fx);
      this.rot('toes_' + id, tx);
    });
    // ---------------------------------------------------------------- neck, head, jaw, tongue
    let look = clamp(d.look, -0.6, 0.6);
    if (mode === 'carried') look = Math.sin(t * 2.3) * 0.45;
    if (mode === 'dizzy') look += Math.cos(t * 6) * 0.3;
    if (this.idle === 'sniff') look += Math.sin(this.idleT * 2.4) * 0.25 * sniff;
    this.lookY = damp(this.lookY, look, 4, dt);
    let hx = 0.04 * amp * Math.sin(ph * TAU * 2 + 1) * (1 - gl) - 0.6 * pitch * gl + 0.12 * rage + 0.1 * gl;
    hx += -0.55 * yawn - 0.2 * bur + 0.28 * sniff - 0.3 * gapeI + br * 0.012;
    let jx = 0.12 * rage + 1.2 * yawn + 0.06 * gl + Math.max(0, Math.sin(t * 0.8)) * 0.02 + 0.9 * gapeI;
    if (d.bite >= 0) {
      const b = d.bite;
      const open = b < 0.32 ? sstep(0, 0.32, b) : b < 0.44 ? 1 - sstep(0.32, 0.44, b) : 0;
      jx += 1.15 * open;
      hx += b < 0.32 ? -0.3 * sstep(0, 0.32, b) : b < 0.5 ? lerp(-0.3, 0.3, sstep(0.32, 0.42, b)) : 0.3 * (1 - sstep(0.5, 1, b));
    }
    let hz = Math.sin(this.idleT * 22) * 0.32 * shake;
    if (mode === 'carried') jx = 0.3 + Math.max(0, Math.sin(t * 9)) * 0.25;
    if (mode === 'thrown') jx = 0.7;
    if (mode === 'dizzy') hz = Math.sin(t * 6) * 0.28;
    this.rot('neck', hx * 0.35, this.lookY * 0.4, hz * 0.4);
    this.rot('head', hx * 0.65, this.lookY * 0.5, hz * 0.7);
    this.rot('jaw', jx);
    const open = clamp(jx / 1.2, 0, 1);
    this.rot('tongue', -0.4 * open * (yawn + gapeI > 0.3 ? 1 : 0.4) + Math.sin(t * 5) * 0.06 * open, 0, Math.sin(t * 3.3) * 0.05 * open);
    // ---------------------------------------------------------------- frills: fanned in display and rage, vented at a gallop
    this.frill = damp(this.frill, Math.max(rage * 0.95, yawn * 0.9, gl * 0.55, flareI, mode === 'thrown' ? 1 : 0, this.digging * 0.3), 5, dt);
    const fr = this.frill * 1.05 + br * 0.03 + (this.frill > 0.5 ? Math.sin(t * 13) * 0.03 * this.frill : 0);
    this.rot('frill_l', -fr * 0.25, -fr, 0);
    this.rot('frill_r', -fr * 0.25, fr, 0);
    // ---------------------------------------------------------------- nostril valves: sealed under the sand, flared to snort
    const seal = clamp(this.sinkCur * 0.9 + this.digging * 0.5, 0, 1);
    const snort = rage > 0.4 ? Math.max(0, Math.sin(t * 7)) * rage : 0;
    this.nose = damp(this.nose, seal * 1.9 - snort * 0.45 - sniff * Math.max(0, Math.sin(this.idleT * 16)) * 0.4 + br * 0.08, 8, dt);
    for (let e = 0; e < 2; e++) this.axisRot(e === 0 ? 'nose_l' : 'nose_r', this.noseAxis[e], (e === 0 ? 1 : -1) * this.nose);
    // ---------------------------------------------------------------- ears: twirl now and then, pinned back in rage / at speed
    this.nextEar -= dt;
    if (this.nextEar <= 0) {
      this.nextEar = 1.5 + Math.random() * 4;
      const e = Math.random() < 0.5 ? 0 : 1;
      this.earT[e] = 0;
      if (Math.random() < 0.4) this.earT[1 - e] = -0.08;
    }
    for (let e = 0; e < 2; e++) {
      this.earT[e] += dt;
      const et = this.earT[e];
      const twirl = (et >= 0 && et < 0.4 ? Math.sin(et * 45) * 0.7 * (1 - et / 0.4) : 0) + Math.sin(this.idleT * 25 + e) * 0.6 * shake;
      const back = 0.65 * rage + 0.4 * yawn + 0.3 * gl + 0.5 * bur + (mode === 'thrown' ? 0.8 : 0) + (mode === 'carried' ? Math.sin(t * 11 + e) * 0.3 : 0);
      this.rot(e === 0 ? 'ear_l' : 'ear_r', -back, twirl, 0);
    }
    // ---------------------------------------------------------------- lids: blinks, sleepy idle, squint
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.nextBlink = 2 + Math.random() * 4;
      this.blink = 0.16;
    }
    this.blink = Math.max(0, this.blink - dt);
    let lid = (this.baby ? 0 : 0.1) + 0.4 * rage + 0.6 * yawn + 0.35 * bur + 0.5 * shake + (mode === 'dizzy' ? 0.7 : 0);
    if (mode === 'thrown' || mode === 'carried') lid = -0.25;
    if (this.blink > 0) lid = this.baby ? 1.35 : 1.25;
    for (let e = 0; e < 2; e++) this.axisRot(e === 0 ? 'lid_l' : 'lid_r', this.lidAxis[e], lid);
    // ---------------------------------------------------------------- tail chain: lagging springs (wag bursts, sways with the gait, streams at a gallop)
    this.nextWag -= dt;
    if (this.nextWag <= 0) {
      this.nextWag = 5 + Math.random() * 8;
      this.wagT = 0;
    }
    this.wagT += dt;
    const wag = this.wagT < 1.1 ? Math.sin(this.wagT * 24) * 0.5 : 0;
    const yawDrive = wag + Math.sin(ph * TAU) * 0.18 * amp * (1 - gl) + (mode === 'carried' ? Math.sin(t * 20) * 0.5 : 0) + Math.sin(t * 1.3) * 0.05;
    const pitchDrive = 0.4 * gl + 0.18 * tr * amp + 0.12 * rage - 0.1 * w + Math.sin(t * 1.7) * 0.03;
    for (let i = 0; i < 3; i++) {
      const kS = 140 - i * 30, cS = 9;
      const parentY = i === 0 ? yawDrive * 0.6 : this.tail[(i - 1) * 2];
      const parentX = i === 0 ? pitchDrive * 0.5 : this.tail[(i - 1) * 2 + 1] * 0.8;
      const ty = parentY * (i === 0 ? 1 : 1.05), tx = parentX + (i === 0 ? 0 : pitchDrive * 0.25);
      this.tailV[i * 2] += (kS * (ty - this.tail[i * 2]) - cS * this.tailV[i * 2]) * dt;
      this.tailV[i * 2 + 1] += (kS * (tx - this.tail[i * 2 + 1]) - cS * this.tailV[i * 2 + 1]) * dt;
      this.tail[i * 2] = clamp(this.tail[i * 2] + this.tailV[i * 2] * dt, -1.2, 1.2);
      this.tail[i * 2 + 1] = clamp(this.tail[i * 2 + 1] + this.tailV[i * 2 + 1] * dt, -0.8, 1.2);
      this.rot('tail' + (i + 1), this.tail[i * 2 + 1], this.tail[i * 2], 0);
    }
    // ---------------------------------------------------------------- squash spring (bounces, landings)
    this.sqV += (-170 * this.sq - 11 * this.sqV) * dt;
    this.sq += this.sqV * dt;
    const q = clamp(this.sq, -0.45, 0.45);
    this.rig.root.scale.set(1 - q * 0.45, 1 + q, 1 - q * 0.45);
  }
}
