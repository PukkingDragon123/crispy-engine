// BOSS-HD pass: high-resolution rebuilds of the three weakest live bosses, sculpted in metres on a
// 1/54 m grid (2.5-2.7x finer than the old 1/20-1/22 figures) with tapered anatomy, cloth folds,
// structured material texture (leather, felt, linen wraps, fur, metals) under the renderer's
// pixel-art detail layer, and the wear pass (models/wear.ts) on every part.
//  - The Dust Marshal (Marshal Wade Calloway, tiers 1-3): a human lawman, so a fully black,
//    featureless shadow figure (as shadowHuman.ts) whose western silhouette tells who he is: a wide
//    cattleman hat, a duster with a shoulder cape and a flipped collar, a vest, a neckerchief, a
//    handlebar moustache, tall stitched boots. Only his gear catches the light: the star that never
//    tarnishes, two long revolvers, the gun belt with cartridge loops, holsters, buckle, spurs, the
//    lasso and the bear trap he once set on the flats. Tier 2: gold star and band, a bandolier.
//    Tier 3: Set's horns through the hat, gold guns, a blood-dark coat.
//  - Pharaoh Nekh-Amun: a gaunt mummy king in layered linen wraps, a dried face with shrivelled
//    eyes burning cold blue, a striped nemes with a rearing uraeus, a braided false beard, a beaded
//    usekh collar, a heart scarab, a pleated shendyt, gold armlets, the crook and his own coffin lid.
//  - Sethos forms 1-2: the Set animal (long down-curved snout, tall flat-topped ears, fur), modelled
//    glowing eyes; form 1 the outlaw god (hat with ear holes, coat, vest, red neckerchief, irons, a
//    wanted poster in the belt), form 2 the warlord (black fur, gold lamellar cuirass, spiked
//    pauldrons, vambraces, armoured kilt, gold revolvers).
// Every rig part name, the joints the boss scripts read (pelvis, torso, head, hands, guns, weapon,
// shield), the sockets and the meta sizes match the old figures, so the fights are unchanged.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, type M3, VF, mix, mulRGB, hash3, noise, wrapsM, hornM } from './real/sculpt';
import { ell, cap, tube, paint, cut, fur, leather as hide } from './real/rk';
import { weather, WEAR_ENEMY } from '../wear';
import { goldM, silverM, steelM, n3, fbm, pick, hollow } from '../hdkit';
import { leather, ropeMat, rustedIron, brass, linen } from '../materials';
import { defaultExpressions } from '../toon/humanoid';

export const BOSS_HD_VS = 1 / 54;
const VS = BOSS_HD_VS;
const EXPR = ['neutral', 'angry', 'enraged', 'hurt', 'laugh', 'smug', 'stunned', 'defeated'];
type C = number | ((x: number, y: number, z: number) => number | null);
const L3 = (a: M3, b: M3, t: number): M3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const A3 = (a: M3, b: M3): M3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const D3 = (a: M3, b: M3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** the front surface (m) of a part's voxel column at (x, y); null when the column is empty */
function frontZ(s: Sc, x: number, y: number): number | null {
  const i = s.i(x), j = s.i(y);
  for (let k = s.i(1.2); k > s.i(-0.6); k--) if (s.m.has(i, j, k)) return (k + 1) * VS;
  return null;
}
const fz = (s: Sc, x: number, y: number, dflt: number) => frontZ(s, x, y) ?? dflt;
/** recolour the outermost voxel along +-X at (y, z): stitches and seams that sit on the surface */
function stampSide(s: Sc, x0: number, y: number, z: number, sx: number, col: number) {
  const j = s.i(y), k = s.i(z);
  for (let i = s.i(x0 + sx * 0.3); i !== s.i(x0); i -= sx) if (s.m.has(i, j, k)) return void s.m.set(i, j, k, col);
}

// ====================================================================== palettes
/** shadow ink (every human is a black, featureless shadow): a few near-blacks so forms still read */
const INK = { body: [0x0e0c11, 0x16131a, 0x1d1922], felt: [0x120f0e, 0x1a1614, 0x221d1a], coat: [0x0f0d12, 0x151219, 0x1c1820], hide: [0x14100e, 0x1b1613, 0x231d18] };
const inkM = (t: number[], seed = 0, cell = 0.09): C => (x, y, z) => {
  const n = n3(x * cell, y * cell * 0.7, z * cell, seed);
  const h = hash3(x + seed, y, z);
  return n > 0.42 ? t[2] : n < -0.4 || h < 0.06 ? t[0] : t[1];
};
/** felt with a soft nap running round the crown */
const feltM = (seed: number): C => (x, y, z) => {
  const nap = n3(Math.atan2(x, z) * 6, y * 0.35, 0, seed);
  return nap > 0.45 ? INK.felt[2] : nap < -0.5 ? INK.felt[0] : INK.felt[1];
};
/** cloth with folds along an axis direction (grain stripes merge into long runs) */
const coatM = (seed: number): C => (x, y, z) => {
  const f = n3(x * 0.16, y * 0.035, z * 0.16, seed);
  return f > 0.38 ? INK.coat[2] : f < -0.42 ? INK.coat[0] : INK.coat[1];
};
const LEA = (tone: number, seed: number) => leather({ seed, tone, wear: 0.3 });
const GOLD = (s = 0) => goldM(s, 0.7);
const SILV = (s = 0) => silverM(s);
const LAP: [number, number, number] = [0x1e3a7e, 0x2a4c9a, 0x4068b8];
const lapisM = (seed: number) => (x: number, y: number, z: number): number => {
  const v = fbm(x * 0.2, y * 0.2, z * 0.2, seed);
  return hash3(x, y + seed, z) < 0.03 ? 0xd8c070 : v > 0.35 ? LAP[2] : v < -0.3 ? LAP[0] : LAP[1];
};
const CARN = 0xa83a22, TURQ = 0x2f9a8a;

// ====================================================================== joints + anatomy
interface BJ {
  k: number; // girth vs a 1.75 m adult
  pelvis: M3; waist: M3; neck: M3;
  sh: M3; el: M3; wr: M3; hand: M3; // left side (+X)
  hip: M3; kn: M3; an: M3;
}
/** the boss figure layout the Marshal and the Pharaoh fight on (old 1/22 joints, in metres) */
const FIG = (k: number): BJ => ({
  k,
  pelvis: [0, 1.2045, -0.068], waist: [0, 1.341, -0.2045], neck: [0, 2.091, -0.068],
  sh: [0.364, 1.932, -0.01], el: [0.372, 1.5, -0.03], wr: [0.392, 1.075, -0.005], hand: [0.409, 0.977, 0],
  hip: [0.182, 1.091, 0], kn: [0.172, 0.6, 0.02], an: [0.168, 0.145, -0.02],
});
/** Sethos's layout (old 1/20 joints, centred) */
const SETJ: BJ = {
  k: 1.45,
  pelvis: [0, 1.05, 0], waist: [0, 1.2, -0.025], neck: [0, 1.9, -0.1],
  sh: [0.375, 1.6, -0.01], el: [0.38, 1.25, -0.02], wr: [0.395, 0.9, 0.0], hand: [0.4, 0.825, 0.025],
  hip: [0.175, 1.0, 0], kn: [0.17, 0.56, 0.02], an: [0.165, 0.13, -0.02],
};
const waistY = (J: BJ) => J.hip[1] + 0.13 * J.k;
const chestY = (J: BJ) => J.sh[1] - 0.14 * J.k;

/** tapered, muscled body: pelvis, torso, an empty head, left arm and leg (mirrored later) */
function anatomy(rb: RBm, J: BJ, skin: C, g = 1) {
  const k = J.k, hy = J.hip[1], wy = waistY(J), cy = chestY(J), sy = J.sh[1], ny = J.neck[1], shX = J.sh[0];
  const pel = rb.pm('pelvis', undefined, J.pelvis);
  ell(pel, [0, hy + 0.06 * k, -0.01 * k], [(J.hip[0] + 0.07 * k) * g, 0.1 * k, 0.1 * k * g], skin);
  for (const sx of [1, -1]) {
    ell(pel, [sx * 0.07 * k, hy - 0.01 * k, -0.05 * k], [0.075 * k * g, 0.085 * k, 0.07 * k * g], skin); // glute
    ell(pel, [sx * J.hip[0], hy, 0], [0.08 * k * g, 0.07 * k, 0.08 * k * g], skin);
  }
  const tor = rb.pm('torso', 'pelvis', J.waist);
  ell(tor, [0, wy + (cy - wy) * 0.3, 0.005], [0.13 * k * g, (cy - wy) * 0.5, 0.094 * k * g], skin); // abdomen
  ell(tor, [0, cy - 0.02 * k, -0.008 * k], [0.158 * k * g, Math.max(0.17 * k, (sy - wy) * 0.42), 0.108 * k * g], skin); // ribcage
  for (const sx of [1, -1]) {
    ell(tor, [sx * 0.07 * k, cy + 0.01 * k, 0.055 * k * g], [0.072 * k * g, 0.05 * k, 0.04 * k], skin); // pectoral
    ell(tor, [sx * (shX - 0.005), sy - 0.015 * k, -0.02 * k], [0.06 * k, 0.062 * k, 0.062 * k], skin); // deltoid
    cap(tor, [sx * 0.035 * k, ny - 0.045 * k, -0.035 * k], [sx * (shX - 0.03 * k), sy + 0.015 * k, -0.03 * k], 0.048 * k, 0.04 * k, skin); // trapezius
    ell(tor, [sx * 0.075 * k, cy, -0.075 * k * g], [0.065 * k, 0.085 * k, 0.04 * k], skin); // shoulder blade
    cap(tor, [sx * 0.05 * k, sy + 0.01 * k, 0.06 * k], [sx * (shX - 0.04 * k), sy, 0.02 * k], 0.016 * k, 0.014 * k, skin); // collarbone
  }
  cap(tor, [0, sy - 0.02 * k, -0.022 * k], [0, ny + 0.02 * k, -0.01 * k], 0.052 * k * g, 0.046 * k * g, skin); // neck
  rb.pm('head', 'torso', J.neck);
  const arm = rb.pm('arm_l', 'torso', J.sh);
  ell(arm, A3(J.sh, [0.006, -0.01, 0]), [0.056 * k, 0.06 * k, 0.058 * k], skin);
  cap(arm, J.sh, J.el, 0.05 * k * g, 0.038 * k * g, skin);
  ell(arm, L3(J.sh, J.el, 0.45), [0.044 * k * g, D3(J.sh, J.el) * 0.25, 0.046 * k * g], skin); // biceps / triceps
  const fore = rb.pm('fore_l', 'arm_l', J.el);
  ell(fore, J.el, [0.036 * k, 0.036 * k, 0.036 * k], skin);
  cap(fore, J.el, J.wr, 0.04 * k * g, 0.026 * k * g, skin);
  ell(fore, L3(J.el, J.wr, 0.28), [0.044 * k * g, D3(J.el, J.wr) * 0.26, 0.04 * k * g], skin);
  const th = rb.pm('thigh_l', 'pelvis', J.hip);
  cap(th, J.hip, J.kn, 0.085 * k * g, 0.054 * k * g, skin);
  ell(th, L3(J.hip, J.kn, 0.35), [0.075 * k * g, D3(J.hip, J.kn) * 0.36, 0.078 * k * g], skin); // quads
  const sh = rb.pm('shin_l', 'thigh_l', J.kn);
  ell(sh, A3(J.kn, [0, 0, 0.012]), [0.052 * k, 0.05 * k, 0.05 * k], skin);
  cap(sh, J.kn, J.an, 0.048 * k * g, 0.03 * k * g, skin);
  ell(sh, A3(L3(J.kn, J.an, 0.27), [0.004, 0, -0.03 * k]), [0.05 * k * g, D3(J.kn, J.an) * 0.24, 0.05 * k * g], skin); // calf
}

// ====================================================================== cloth helpers
/** a draped shell round a vertical axis (skirts, coat bodies, capes): folds deepen toward the hem */
function drape(s: Sc, o: { top: number; bot: number; c: [number, number]; r0: [number, number]; r1: [number, number]; pow?: number; folds?: number; fold?: number; seed?: number; thick?: number; col: C; skip?: (a: number, t: number) => boolean; hem?: number }) {
  const seed = o.seed ?? 0, thick = o.thick ?? 3;
  for (let y = o.bot; y <= o.top; y += VS * 0.9) {
    const t = (o.top - y) / (o.top - o.bot);
    const e = Math.pow(Math.max(0, t), o.pow ?? 1);
    const rx = o.r0[0] + (o.r1[0] - o.r0[0]) * e, rz = o.r0[1] + (o.r1[1] - o.r0[1]) * e;
    const N = Math.ceil((Math.PI * 2 * Math.max(rx, rz)) / (VS * 0.6));
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      if (o.skip && o.skip(wrapA(a), t)) continue;
      const hemY = o.bot + (o.hem ?? 0.03) * (0.5 + 0.5 * Math.sin(a * 5 + seed)) * (0.6 + 0.4 * Math.sin(a * 11 + seed * 3));
      if (y < hemY) continue;
      const fold = 1 + (o.fold ?? 0.05) * (0.25 + 0.75 * t) * Math.sin(a * (o.folds ?? 9) + seed + y * 2.2) + 0.018 * t * Math.sin(a * 17 + seed * 2);
      for (let d = 0; d < thick; d++) {
        const f = fold - (d * VS * 1.05) / Math.max(rx, rz);
        const x = o.c[0] + Math.sin(a) * rx * f, z = o.c[1] + Math.cos(a) * rz * f;
        const i0 = s.i(x), j0 = s.i(y), k0 = s.i(z);
        const cc = typeof o.col === 'number' ? o.col : o.col(i0, j0, k0);
        if (cc !== null) s.m.set(i0, j0, k0, cc);
      }
    }
  }
}
/** a sleeve / trouser leg: a fuller tube over the limb with bunched ring folds */
function sleeve(s: Sc, a: M3, b: M3, r0: number, r1: number, col: C, o: { folds?: number; amp?: number; seed?: number } = {}) {
  const n = o.folds ?? 5, amp = o.amp ?? 0.12, sd = o.seed ?? 0;
  tube(s, [a, L3(a, b, 0.5), b], (t) => (r0 + (r1 - r0) * t) * (1 + amp * Math.max(0, Math.sin(t * n * Math.PI * 2 + Math.sin(t * 5 + sd) * 1.4))), col);
}
/** elliptical band round a body at height y (belts, bracelets, hat bands); tilt raises one side */
function ring(s: Sc, c: M3, rx: number, rz: number, h: number, thick: number, col: C, o: { tilt?: number; fl?: number; skip?: (a: number) => boolean } = {}) {
  const N = Math.ceil((Math.PI * 2 * Math.max(rx, rz)) / (VS * 0.55));
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    if (o.skip && o.skip(wrapA(a))) continue;
    const yo = (o.tilt ?? 0) * Math.sin(a);
    for (let y = -h / 2; y <= h / 2; y += VS * 0.9)
      for (let d = 0; d < thick; d += VS * 0.9) {
        const x = c[0] + Math.sin(a) * (rx + d), z = c[2] + Math.cos(a) * (rz + d);
        const i0 = s.i(x), j0 = s.i(c[1] + y + yo), k0 = s.i(z);
        const cc = typeof col === 'number' ? col : col(i0, j0, k0);
        if (cc !== null) s.m.set(i0, j0, k0, cc, o.fl);
      }
  }
}
/** closed fist round a grip running along Z; side +1 = left hand */
function fist(s: Sc, h: M3, side: 1 | -1, k: number, col: C, o: { claw?: C; knuckle?: C } = {}) {
  ell(s, [h[0] + side * 0.006 * k, h[1] + 0.005 * k, h[2]], [0.026 * k, 0.046 * k, 0.05 * k], col); // palm and back of the hand
  for (let f = 0; f < 4; f++) {
    const z = h[2] + 0.035 * k - f * 0.022 * k, y = h[1] - 0.03 * k - Math.abs(f - 1.5) * 0.004 * k;
    cap(s, [h[0] + side * 0.024 * k, y + 0.012 * k, z], [h[0] - side * 0.018 * k, y - 0.012 * k, z + 0.004 * k], 0.0135 * k, 0.012 * k, col); // curled finger
    ell(s, [h[0] + side * 0.026 * k, y + 0.016 * k, z], [0.012 * k, 0.012 * k, 0.011 * k], o.knuckle ?? col); // knuckle
    if (o.claw) ell(s, [h[0] - side * 0.026 * k, y - 0.016 * k, z + 0.006 * k], [0.007 * k, 0.012 * k, 0.006 * k], o.claw);
  }
  cap(s, [h[0] - side * 0.018 * k, h[1] + 0.03 * k, h[2] + 0.035 * k], [h[0] - side * 0.022 * k, h[1] - 0.012 * k, h[2] + 0.052 * k], 0.014 * k, 0.011 * k, col); // thumb over the grip
  if (o.claw) ell(s, [h[0] - side * 0.022 * k, h[1] - 0.024 * k, h[2] + 0.056 * k], [0.007 * k, 0.012 * k, 0.007 * k], o.claw);
}
/** tall western boot on the shin part: scalloped shaft with pull straps and stitch rows, slung heel, pointed toe */
function boot(s: Sc, J: BJ, k: number, col: C, stitch: C, sole: C, o: { spur?: C; top?: number; seed?: number } = {}) {
  const A = J.an, x = A[0];
  const top = o.top ?? J.an[1] + (J.kn[1] - J.an[1]) * 0.78;
  tube(s, [[x, top, A[2] - 0.004], [x, (top + A[1]) / 2, A[2] - 0.012 * k], [x, A[1] + 0.02, A[2] - 0.006]], (t) => (0.062 - t * 0.016) * k * (t < 0.06 ? 1.08 : 1), col); // shaft
  for (const sx of [1, -1]) {
    // scallop dips at the sides, pull straps front and back
    cut(s, (px, py, pz) => py > top - 0.03 * k && Math.abs(pz - A[2]) < 0.025 * k && (px - x) * sx > 0.03 * k);
    cap(s, [x, top - 0.02 * k, A[2] + sx * 0.06 * k], [x, top + 0.035 * k, A[2] + sx * 0.058 * k], 0.012 * k, 0.012 * k, col);
  }
  // stitch rows: three wavy lines up each side of the shaft
  for (const sx of [1, -1])
    for (let r = 0; r < 3; r++)
      for (let y = A[1] + 0.06 * k; y < top - 0.04 * k; y += VS * 0.8) {
        const z = A[2] - 0.006 + (r - 1) * 0.016 * k + Math.sin(y * 18 + r) * 0.006 * k;
        stampSide(s, x, y, z, sx, typeof stitch === 'number' ? stitch : 0x3a2a20);
      }
  // foot: vamp tapering to a pointed toe, instep, slung heel, welt
  const zb = A[2] - 0.075 * k, zf = A[2] + 0.2 * k;
  tube(s, [[x, A[1] - 0.02, A[2] - 0.03 * k], [x, 0.075 * k, A[2] + 0.06 * k], [x, 0.05 * k, zf - 0.03 * k], [x + 0.004, 0.032 * k, zf]], (t) => (0.056 - t * 0.04) * k, col);
  ell(s, [x, 0.05 * k, A[2] + 0.07 * k], [0.05 * k, 0.04 * k, 0.1 * k], col, { keep: (_lx, ly) => ly > -0.6 });
  ell(s, [x, 0.07 * k, A[2] - 0.045 * k], [0.046 * k, 0.05 * k, 0.05 * k], col); // heel counter
  s.rbox([x - 0.042 * k, 0, zb], [x + 0.042 * k, 0.05 * k, zb + 0.07 * k], 0.01 * k, sole); // slung heel
  cut(s, (px, py, pz) => py < 0.04 * k && pz > zb + 0.07 * k && pz < A[2] + 0.03 * k && Math.abs(px - x) < 0.06 * k); // arch under the slung heel
  for (let z = A[2] + 0.03 * k; z <= zf + 0.004; z += VS * 0.9) {
    const t = (z - A[2] - 0.03 * k) / (zf - A[2] - 0.03 * k), w = (0.05 - t * 0.032) * k;
    s.box([x - w, 0, z], [x + w + 0.003 * t, 0.022 * k, z + VS], sole); // sole and welt following the toe
  }
  if (o.spur) {
    // spur: strap over the instep, shank off the heel, an eight-point rowel
    ring(s, [x, 0.075 * k, A[2] - 0.01 * k], 0.05 * k, 0.07 * k, 0.012 * k, VS, o.spur, { tilt: 0, fl: VF.METAL, skip: (a) => Math.abs(a) < 1.3 });
    cap(s, [x, 0.07 * k, A[2] - 0.075 * k], [x, 0.075 * k, A[2] - 0.13 * k], 0.008 * k, 0.006 * k, o.spur, VF.METAL);
    const rc: M3 = [x, 0.075 * k, A[2] - 0.15 * k];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      cap(s, rc, [x, rc[1] + Math.sin(a) * 0.03 * k, rc[2] + Math.cos(a) * 0.03 * k], 0.006 * k, 0.003 * k, o.spur, VF.METAL);
    }
    ell(s, rc, [0.008 * k, 0.012 * k, 0.012 * k], o.spur, { fl: VF.METAL });
  }
}
/** long revolver gripped at h: barrel points -Y at rest, top faces +Z; returns the muzzle (m) */
function revolver(s: Sc, h: M3, g: number, metal: C, dark: C, grip: C, accent: C, L: number): M3 {
  const A = (fw: number, up: number, x = 0): M3 => [h[0] + x * g, h[1] - fw * g, h[2] + up * g];
  const M = VF.METAL;
  for (let t = 0; t <= 1; t += 0.1) ell(s, L3(A(-0.012, 0.0), A(-0.05, -0.1), t), [0.013 * g, 0.019 * g, 0.022 * g], grip); // grip panels
  ell(s, A(-0.056, -0.106), [0.0145 * g, 0.012 * g, 0.024 * g], metal, { fl: M }); // butt cap
  for (const sx of [1, -1]) ell(s, A(-0.032, -0.05, sx * 0.012), [0.003 * g, 0.009 * g, 0.009 * g], accent, { fl: M }); // medallions
  s.rbox(A(0.035, -0.006, -0.0145), A(-0.03, 0.052, 0.0145), 0.006 * g, metal, M); // frame
  tube(s, [A(0.0, -0.006), A(0.004, -0.036), A(-0.022, -0.042), A(-0.028, -0.008)], () => 0.0045 * g, metal, M); // trigger guard
  cap(s, A(-0.004, -0.004), A(-0.012, -0.03), 0.004 * g, 0.0035 * g, dark, M); // trigger
  // cylinder with six flutes and chamber mouths
  const cc = A(0.068, 0.031);
  const R = 0.031 * g;
  for (let y = h[1] - 0.1 * g; y <= h[1] - 0.036 * g; y += VS * 0.5)
    ell(s, [cc[0], y, cc[2]], [R, VS * 0.6, R], (x, yy, z) => {
      const a = Math.atan2((x + 0.5) * VS - cc[0], (z + 0.5) * VS - cc[2]);
      return Math.cos(a * 6) > 0.82 ? (typeof dark === 'number' ? dark : dark(x, yy, z)) : typeof metal === 'number' ? metal : metal(x, yy, z);
    }, { fl: M });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    s.dot([cc[0] + Math.sin(a) * R * 0.6, h[1] - 0.1 * g - VS * 0.6, cc[2] + Math.cos(a) * R * 0.6], 0x0a0908);
  }
  // barrel, rib, ejector housing, sights, hammer
  const b0 = 0.1, b1 = 0.1 + L / g, by = 0.031;
  cap(s, A(b0, by), A(b1, by), 0.0135 * g, 0.012 * g, metal, M);
  cap(s, A(b0 - 0.07, by + 0.03), A(b1 - 0.005, by + 0.013), 0.005 * g, 0.004 * g, metal, M); // top strap and rib
  cap(s, A(b0, by - 0.018), A(b0 + (b1 - b0) * 0.55, by - 0.016), 0.0085 * g, 0.0075 * g, dark, M); // ejector housing
  ell(s, A(b0 + (b1 - b0) * 0.55, by - 0.016), [0.009 * g, 0.006 * g, 0.009 * g], metal, { fl: M });
  ell(s, A(b1 - 0.012, by + 0.022), [0.003 * g, 0.009 * g, 0.006 * g], metal, { fl: M }); // front sight
  ell(s, A(b1, by), [0.012 * g, 0.004 * g, 0.012 * g], dark, { fl: M }); // muzzle crown
  s.dot(A(b1 + VS / g, by), 0x050404);
  s.dot(A(b1, by), 0x050404);
  tube(s, [A(-0.012, 0.045), A(-0.03, 0.064), A(-0.05, 0.078)], (t) => (0.008 - t * 0.003) * g, dark, M); // hammer + spur
  s.dot(A(-0.05, 0.082), metal, M);
  return A(b1 + 0.01, by);
}
/** five-point star with ball tips and faceted arms (+Z face), optional ring and centre boss */
function star(s: Sc, c: M3, R: number, tones: [number, number, number], o: { ring?: boolean; gem?: number; depth?: number } = {}) {
  const Ri = R * 0.42, seg = (Math.PI * 2) / 5, dep = o.depth ?? 0.02;
  const P1 = [Ri * Math.cos(seg / 2), Ri * Math.sin(seg / 2)];
  const edge = (phi: number) => {
    const dx = P1[0] - R, dy = P1[1];
    return (R * dy) / (Math.cos(phi) * dy - Math.sin(phi) * dx);
  };
  const r0 = Math.ceil(R / VS) + 2;
  const ci = s.i(c[0]), cj = s.i(c[1]), ck = s.i(c[2]);
  for (let i = -r0; i <= r0; i++)
    for (let j = -r0; j <= r0; j++) {
      const px = (ci + i + 0.5) * VS - c[0], py = (cj + j + 0.5) * VS - c[1];
      const r = Math.hypot(px, py);
      const ang = Math.atan2(px, py);
      let phi = ((ang % seg) + seg) % seg;
      const side = phi > seg / 2 ? 1 : 0;
      if (phi > seg / 2) phi = seg - phi;
      const e = edge(phi);
      const inRing = o.ring && Math.abs(r - R * 0.86) < VS * 0.9 && r > e;
      if (r > e && !inRing) continue;
      const h = inRing ? 1 : Math.max(1, Math.round(((1 - r / e) * 0.6 + 0.4) * (dep / VS)));
      const tone = inRing ? tones[1] : r < R * 0.2 ? tones[2] : side ? tones[0] : tones[1];
      for (let d = 0; d < h; d++) s.m.set(ci + i, cj + j, ck + d, d === h - 1 ? tone : tones[0], VF.METAL);
    }
  for (let p = 0; p < 5; p++) {
    const a = p * seg;
    ell(s, [c[0] + Math.sin(a) * R, c[1] + Math.cos(a) * R, c[2] + dep * 0.5], [R * 0.09, R * 0.09, R * 0.08], tones[2], { fl: VF.METAL });
  }
  ell(s, [c[0], c[1], c[2] + dep * 0.9], [R * 0.17, R * 0.17, VS * 1.2], o.gem ?? tones[2], { fl: o.gem ? VF.EMISSIVE : VF.METAL });
}
/** domed concho with a stamped rim */
function concho(s: Sc, c: M3, r: number, n: M3, mat: C) {
  ell(s, c, [r * (1 - Math.abs(n[0]) * 0.6), r * (1 - Math.abs(n[1]) * 0.6), r * (1 - Math.abs(n[2]) * 0.6)], mat, { fl: VF.METAL });
}
/** a western hat on its own part: wide brim curled at the sides, pinched crown, band */
function westernHat(s: Sc, c: M3, o: { rx: number; rz: number; crown: [number, number]; ch: number; curl: number; felt: C; band: C; bandH: number; bind: C; pinch?: boolean; holes?: [number, number, number][] }) {
  const ci = s.i(c[0]), ck = s.i(c[2]);
  const nx = Math.ceil(o.rx / VS) + 1, nz = Math.ceil(o.rz / VS) + 1;
  for (let i = -nx; i <= nx; i++)
    for (let k = -nz; k <= nz; k++) {
      const px = (ci + i + 0.5) * VS - c[0], pz = (ck + k + 0.5) * VS - c[2];
      const u = px / o.rx, v = pz / o.rz, d = Math.hypot(u, v);
      if (d > 1) continue;
      const side = Math.max(0, Math.abs(u) - 0.42) / 0.58;
      const lift = o.curl * side * side - 0.018 * Math.max(0, v) * (1 - Math.abs(u)) * 2 + 0.01 * Math.max(0, -v);
      const y = c[1] + lift + (d < 0.5 ? (0.5 - d) * 0.02 : 0);
      const th = d > 0.94 ? 2 : 2;
      for (let t = 0; t < th; t++) {
        const j = s.i(y) + t;
        s.m.set(ci + i, j, ck + k, d > 0.95 ? (typeof o.bind === 'number' ? o.bind : (o.bind(ci + i, j, ck + k) as number)) : typeof o.felt === 'number' ? o.felt : (o.felt(ci + i, j, ck + k) as number));
      }
      if (d > 0.95) s.m.set(ci + i, s.i(y) + 2, ck + k, typeof o.bind === 'number' ? o.bind : (o.bind(ci + i, s.i(y) + 2, ck + k) as number)); // rolled edge
    }
  // crown: tapering, rounded shoulders, a lengthwise crease and front pinches
  for (let y = c[1]; y <= c[1] + o.ch; y += VS * 0.9) {
    const t = (y - c[1]) / o.ch;
    const sh = t > 0.7 ? Math.sqrt(1 - Math.pow((t - 0.7) / 0.3, 2) * 0.55) : 1;
    const rx = o.crown[0] * (1 - t * 0.1) * sh, rz = o.crown[1] * (1 - t * 0.06) * sh;
    ell(s, [c[0], y, c[2]], [rx, VS * 0.55, rz], t < o.bandH / o.ch ? o.band : o.felt);
  }
  const top = c[1] + o.ch;
  if (o.pinch !== false) {
    cut(s, (px, py, pz) => Math.abs(px - c[0]) < o.crown[0] * (0.3 - Math.abs(py - top) * 0.6) && py > top - 0.03 - Math.max(0, (pz - c[2]) / o.crown[1]) * 0.015 && Math.abs(pz - c[2]) < o.crown[1] * 0.75);
  }
  for (const [hx, hy, hz] of o.holes ?? []) ell(s, [hx, hy, hz], [0.07, 0.3, 0.05], 0, { carve: true });
}

// ====================================================================== shared head bits
/** human head (shadow) about the neck pivot N, scale kh vs a real head; chin and jaw line go to `jaw` */
function humanHead(hd: Sc, jaw: Sc, N: M3, kh: number, col: C) {
  const H = (x: number, y: number, z: number): M3 => [N[0] + x * kh, N[1] + (y - 1.545) * kh, N[2] + z * kh];
  const r = (a: number, b: number, c: number): M3 => [a * kh, b * kh, c * kh];
  ell(hd, H(0, 1.668, -0.012), r(0.08, 0.098, 0.096), col); // cranium
  ell(hd, H(0, 1.615, 0.03), r(0.068, 0.07, 0.07), col, { keep: (_x, ly) => ly > -0.3 }); // face above the mouth
  for (const sx of [1, -1]) {
    ell(hd, H(sx * 0.08, 1.635, -0.008), r(0.013, 0.03, 0.02), col); // ear
    ell(hd, H(sx * 0.046, 1.618, 0.058), r(0.026, 0.022, 0.025), col); // cheekbone
    ell(hd, H(sx * 0.03, 1.666, 0.074), r(0.03, 0.012, 0.018), col); // brow ridge
  }
  cap(hd, H(0, 1.648, 0.088), H(0, 1.606, 0.106), 0.011 * kh, 0.016 * kh, col); // nose
  cap(hd, H(0, 1.55, -0.02), H(0, 1.61, -0.03), 0.046 * kh, 0.05 * kh, col); // back of the neck
  ell(jaw, H(0, 1.567, 0.056), r(0.038, 0.03, 0.03), col); // chin
  for (const sx of [1, -1]) cap(jaw, H(sx * 0.058, 1.612, -0.01), H(sx * 0.03, 1.566, 0.05), 0.024 * kh, 0.02 * kh, col); // jaw line
  ell(jaw, H(0, 1.585, 0.06), r(0.05, 0.012, 0.03), col); // lower lip line
  return H;
}
/** a modelled eye: eyeball, iris (optionally glowing), pupil, catch-light; fwd ~ +Z */
function eyeball(rb: RBm, name: string, c: M3, r: number, white: number, iris: number, pupil: number, o: { glow?: boolean; slit?: boolean; lid?: number } = {}) {
  const s = rb.pm(name, 'head', c);
  ell(s, c, [r, r * 0.82, r * 0.9], (x, y, z) => {
    const px = (x + 0.5) * VS - c[0], py = (y + 0.5) * VS - c[1], pz = (z + 0.5) * VS - c[2];
    if (o.lid !== undefined && py > r * 0.42) return o.lid;
    if (pz < r * 0.15) return mulRGB(white, 0.55);
    const d = o.slit ? Math.hypot(px * 2.4, py * 0.8) / r : Math.hypot(px, py) / r;
    if (d < 0.26) return pupil;
    if (Math.hypot(px, py) / r < 0.66) return mix(iris, mulRGB(iris, 0.6), Math.hypot(px, py) / r);
    return white;
  });
  const fl = o.glow ? VF.EMISSIVE : VF.SOLID;
  if (o.glow) s.m.forEach((x, y, z, cc) => { if (cc !== white && cc !== pupil && cc !== o.lid && cc !== mulRGB(white, 0.55)) s.m.set(x, y, z, cc, fl); });
  s.dot([c[0] - r * 0.3, c[1] + r * 0.32, c[2] + r * 0.82], 0xfff6e8); // catch-light
  return s;
}
/** weather each part once (eyes stay as authored) */
function wearAll(spec: RigSpec, o: Parameters<typeof weather>[1], dirtTo = 0) {
  for (const p of spec.parts) {
    if (/^eye_/.test(p.name)) continue;
    weather(p.model, { ...o, seed: (o?.seed ?? 0) + p.name.length * 3, dirtTo: /^shin_/.test(p.name) ? dirtTo : 0, dirtFrom: /^shin_/.test(p.name) ? 0 : undefined });
  }
  for (const p of spec.parts) if (p.model.count > 6000) hollow(p.model, 3);
}

// ====================================================================== THE DUST MARSHAL
const memo = new Map<string, RigSpec>();
const once = (key: string, make: () => RigSpec) => memo.get(key) ?? (memo.set(key, make()), memo.get(key)!);

export function dustMarshalHD(tier: number): RigSpec {
  const T = Math.max(1, Math.min(3, tier | 0));
  return once('marshal' + T, () => buildMarshal(T));
}
function buildMarshal(T: number): RigSpec {
  const J = FIG(1.7), k = J.k;
  const rb = new RBm(`dust_marshal_${T}`, VS);
  const body = inkM(INK.body, 1);
  anatomy(rb, J, body);
  const pel = rb.sc('pelvis'), tor = rb.sc('torso'), hd = rb.sc('head');
  const arm = rb.sc('arm_l'), fore = rb.sc('fore_l'), th = rb.sc('thigh_l'), shn = rb.sc('shin_l');
  const coat = coatM(11 + T), hideC = inkM(INK.hide, 5), felt = feltM(7 + T);
  const silver: [number, number, number] = T >= 2 ? [0xa8701c, 0xd49a2a, 0xfff0a6] : [0x8e949e, 0xc6ccd4, 0xf6f8fa];
  const MET = T >= 2 ? GOLD(T) : SILV(T);
  const beltLea = LEA(0x4a2c1a, 3), beltLea2 = LEA(0x3a2214, 9);
  const cy = chestY(J), wy = waistY(J), sy = J.sh[1];
  // ---- head: shadow face, handlebar moustache, the jaw
  const jaw = rb.pm('jaw', 'head', [0, 2.235, -0.02]);
  const kh = 2.5;
  const H = humanHead(hd, jaw, J.neck, kh, body);
  tube(hd, [H(0.004, 1.594, 0.099), H(0.032, 1.587, 0.095), H(0.062, 1.586, 0.077), H(0.082, 1.6, 0.056), H(0.084, 1.618, 0.048)], (t) => (0.012 - t * 0.007) * kh, body);
  tube(hd, [H(-0.004, 1.594, 0.099), H(-0.032, 1.587, 0.095), H(-0.062, 1.586, 0.077), H(-0.082, 1.6, 0.056), H(-0.084, 1.618, 0.048)], (t) => (0.012 - t * 0.007) * kh, body);
  const eyeC = H(0.032, 1.655, 0.08);
  const eL = rb.pm('eye_l', 'head', eyeC);
  ell(eL, eyeC, [0.011 * kh, 0.008 * kh, 0.008 * kh], INK.body[0]);
  const browC = H(0.032, 1.672, 0.086);
  const bL = rb.pm('brow_l', 'head', browC);
  ell(bL, browC, [0.026 * kh, 0.007 * kh, 0.009 * kh], INK.body[1], { rot: [0, 0, -0.12] });
  // ---- hat
  const hat = rb.pm('hat', 'head', [0, 2.682, -0.045]);
  const brimY = H(0, 1.73, 0)[1];
  westernHat(hat, [0, brimY, -0.03], { rx: 0.6, rz: 0.56, crown: [0.235, 0.272], ch: 0.355, curl: 0.13, felt, band: T === 2 ? GOLD(5) : beltLea2, bandH: 0.06, bind: INK.felt[2] });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const p: M3 = [Math.sin(a) * 0.24, brimY + 0.035, -0.03 + Math.cos(a) * 0.275];
    if (i === 0) star(hat, [0, brimY + 0.04, -0.03 + 0.272], 0.042, silver, { depth: 0.012 });
    else concho(hat, p, 0.017, [Math.sin(a), 0, Math.cos(a)], MET);
  }
  if (T === 3)
    for (const sx of [1, -1]) hornM(hat, [sx * 0.2, brimY + 0.17, -0.06], [sx * 0.8, 0.45, 0.1], 0.5, 0.06, (x, y, z) => (fbm(x * 0.2, y * 0.2, z * 0.2, 4) > 0.2 ? 0x2a0e0a : 0x14080a), [sx * -0.4, 1.6, 0.2]);
  // ---- torso: shirt, vest with lapels, pockets and a watch chain, duster body, flipped collar, shoulder cape
  ell(tor, [0, cy - 0.0 * k, -0.01 * k], [0.17 * k, 0.19 * k, 0.118 * k], coat); // shirt and coat bulk
  ell(tor, [0, wy + (cy - wy) * 0.35, 0.0], [0.132 * k, (cy - wy) * 0.55, 0.104 * k], coat);
  const vestC = inkM(INK.hide, 13);
  paint(tor, (x, y, z) => z > 0.02 && Math.abs(x) < 0.15 * k && y < cy + 0.1 * k && y > wy - 0.02, vestC);
  for (const sx of [1, -1]) {
    const ve: M3[] = [[sx * 0.03 * k, cy + 0.12 * k, 0], [sx * 0.06 * k, cy - 0.02 * k, 0], [sx * 0.05 * k, wy + 0.02, 0]];
    for (const p of ve) p[2] = fz(tor, p[0], p[1], 0.18) - 0.004;
    tube(tor, ve, () => 0.012 * k, vestC); // vest edge
    const pk: M3 = [sx * 0.085 * k, cy - 0.1 * k, 0];
    pk[2] = fz(tor, pk[0], pk[1], 0.18) - 0.006;
    ell(tor, pk, [0.03 * k, 0.008 * k, 0.012 * k], INK.hide[0]); // welt pocket
  }
  for (let b = 0; b < 4; b++) {
    const y = cy + 0.06 * k - b * 0.07 * k;
    ell(tor, [-0.035 * k, y, fz(tor, -0.035 * k, y, 0.18)], [0.008 * k, 0.008 * k, 0.006 * k], MET, { fl: VF.METAL }); // buttons
  }
  // watch chain between the pockets
  for (let t = 0; t <= 1; t += 0.04) {
    const x = (t - 0.5) * 0.17 * k, y = cy - 0.105 * k - Math.sin(t * Math.PI) * 0.04 * k;
    tor.dot([x, y, fz(tor, x, y, 0.18) + VS * 0.2], (Math.round(t * 25) & 1) ? 0xd49a2a : 0xa8701c, VF.METAL);
  }
  // duster: open front over the vest, flipped collar, lapels
  drape(tor, { top: sy + 0.02 * k, bot: wy - 0.02, c: [0, -0.01 * k], r0: [0.19 * k, 0.13 * k], r1: [0.158 * k, 0.122 * k], col: coat, folds: 7, fold: 0.03, seed: 3, skip: (a, t) => Math.abs(a) < 0.42 + t * 0.12, hem: 0 });
  for (const sx of [1, -1]) {
    const lp: M3[] = [[sx * 0.05 * k, sy + 0.06 * k, 0], [sx * 0.09 * k, sy - 0.03 * k, 0], [sx * 0.11 * k, cy - 0.08 * k, 0]];
    for (const p of lp) p[2] = fz(tor, p[0], p[1], 0.18) - 0.012;
    tube(tor, lp, (t) => (0.03 - t * 0.012) * k, coat); // lapel roll
  }
  drape(tor, { top: J.neck[1] + 0.06 * k, bot: sy + 0.01 * k, c: [0, -0.02 * k], r0: [0.075 * k, 0.07 * k], r1: [0.1 * k, 0.095 * k], col: coat, thick: 2, folds: 5, fold: 0.04, seed: 5, skip: (a) => Math.abs(a) < 0.5, hem: 0 }); // collar flipped up
  // shoulder cape: a short caped yoke flaring over the deltoids, ragged hem
  drape(tor, { top: sy + 0.07 * k, bot: sy - 0.12 * k, c: [0, -0.015 * k], r0: [0.12 * k, 0.1 * k], r1: [J.sh[0] + 0.035 * k, 0.16 * k], pow: 0.55, col: coat, thick: 2, folds: 11, fold: 0.06, seed: 9, skip: (a, t) => Math.abs(a) < 0.35 + t * 0.25, hem: 0.035 });
  // neckerchief: knot at the throat, a triangle over the chest
  ring(tor, [0, J.neck[1] - 0.01 * k, -0.015 * k], 0.058 * k, 0.058 * k, 0.03 * k, VS * 2, T === 3 ? 0x2a0c0c : INK.hide[1], { tilt: 0 });
  ell(tor, [0, J.neck[1] - 0.04 * k, 0.065 * k], [0.026 * k, 0.022 * k, 0.02 * k], T === 3 ? 0x2a0c0c : INK.hide[2]);
  for (let y = cy + 0.05 * k; y < J.neck[1] - 0.045 * k; y += VS * 0.9) {
    const w = ((y - (cy + 0.05 * k)) / (J.neck[1] - cy)) * 0.11 * k;
    tor.box([-w, y, 0.095 * k], [w, y + VS, 0.115 * k + (y - cy) * 0.1], T === 3 ? 0x2a0c0c : INK.hide[1]);
  }
  // THE STAR: big, polished, never tarnished
  const starC: M3 = [0.082 * k, cy + 0.03 * k, 0];
  starC[2] = fz(tor, starC[0], starC[1], 0.2) - VS;
  star(tor, starC, 0.1, silver, { ring: true, gem: T === 3 ? CARN : undefined, depth: 0.022 });
  if (T >= 2) {
    // bandolier: right shoulder to left hip (clear of the star), brass cartridges in loops
    const pts: M3[] = [];
    for (let t = 0; t <= 1; t += 0.05) {
      const x = -0.15 * k + t * 0.32 * k, y = sy + 0.02 * k - t * (sy - wy + 0.02), q = Math.min(1, Math.abs(x) / (0.19 * k));
      pts.push([x, y, 0.12 * k * Math.sqrt(Math.max(0.05, 1 - q * q)) + 0.035 * k]);
    }
    tube(tor, pts, () => 0.02 * k, beltLea, undefined);
    for (let i = 2; i < pts.length - 2; i++) cap(tor, A3(pts[i], [0, 0.014 * k, 0.012 * k]), A3(pts[i], [0.004 * k, -0.02 * k, 0.012 * k]), 0.0085 * k, 0.0085 * k, brass({ seed: i, polish: 0.6, patina: 0 }), VF.METAL);
  }
  // ---- arms: sleeves with bunched folds and turned cuffs, gauntlet gloves round the guns
  sleeve(arm, A3(J.sh, [0.004, 0.02, 0]), J.el, 0.06 * k, 0.05 * k, coat, { folds: 3, amp: 0.1, seed: 2 });
  sleeve(fore, J.el, L3(J.el, J.wr, 0.82), 0.052 * k, 0.045 * k, coat, { folds: 4, amp: 0.12, seed: 4 });
  cap(fore, L3(J.el, J.wr, 0.72), L3(J.el, J.wr, 0.86), 0.052 * k, 0.055 * k, INK.coat[2]); // turned cuff
  cap(fore, L3(J.el, J.wr, 0.8), J.wr, 0.05 * k, 0.034 * k, hideC); // glove gauntlet
  fist(fore, J.hand, 1, k, hideC);
  // ---- pelvis: coat skirt, gun belt with cartridge loops and buckle, holsters, lasso, bear trap
  drape(pel, { top: wy + 0.04, bot: J.hip[1] - 0.2 * k, c: [0, -0.015 * k], r0: [0.16 * k, 0.12 * k], r1: [0.24 * k, 0.17 * k], pow: 0.8, col: coat, folds: 9, fold: 0.06, seed: 21, skip: (a, t) => Math.abs(a) < 0.38 + t * 0.2 || Math.abs(Math.abs(a) - Math.PI) < 0.05 * t, hem: 0.03 });
  ell(pel, [0, J.hip[1] + 0.05 * k, 0.0], [0.15 * k, 0.12 * k, 0.11 * k], coat); // trousers seat
  const by = J.hip[1] + 0.1 * k;
  ring(pel, [0, by, -0.012 * k], 0.172 * k, 0.13 * k, 0.05 * k, VS * 2, beltLea, { tilt: 0.012 });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    if (Math.abs(wrapA(a)) < 0.42 || Math.abs(Math.abs(wrapA(a)) - Math.PI / 2) < 0.22) continue;
    const p: M3 = [Math.sin(a) * 0.19 * k, by, -0.012 * k + Math.cos(a) * 0.148 * k];
    cap(pel, A3(p, [0, 0.02 * k, 0]), A3(p, [0, -0.022 * k, 0]), 0.0075 * k, 0.0075 * k, brass({ seed: i, polish: 0.5, patina: 0 }), VF.METAL);
    pel.dot(A3(p, [0, 0.026 * k, 0]), 0x8a5a3a, VF.METAL);
  }
  const bk: M3 = [0, by, fz(pel, 0, by, 0.24) - 0.012];
  pel.rbox(A3(bk, [-0.045 * k, -0.032 * k, -0.01]), A3(bk, [0.045 * k, 0.032 * k, 0.012]), 0.008 * k, MET, VF.METAL); // buckle
  pel.rbox(A3(bk, [-0.032 * k, -0.02 * k, 0.012]), A3(bk, [0.032 * k, 0.02 * k, 0.016]), 0.004 * k, silver[0], VF.METAL);
  ell(pel, A3(bk, [0, 0, 0.018]), [0.014 * k, 0.014 * k, 0.006], silver[2], { fl: VF.METAL });
  for (const sx of [1, -1]) {
    // holster: tapered tooled pouch, stitched welt, tie-down
    const top: M3 = [sx * 0.215 * k, by - 0.01, 0.02 * k];
    const bot: M3 = [sx * 0.24 * k, by - 0.3 * k, 0.06 * k];
    tube(pel, [top, L3(top, bot, 0.5), bot], (t) => (0.042 - t * 0.02) * k, beltLea2);
    ell(pel, A3(top, [0, -0.02 * k, -0.01 * k]), [0.03 * k, 0.04 * k, 0.05 * k], beltLea2); // empty holster throat
    for (let t = 0; t <= 1; t += 0.05) pel.dot(A3(L3(top, bot, t), [sx * 0.008 * k, 0, 0.04 * k - t * 0.018 * k]), 0xc8a878);
  }
  // lasso coil on the left hip, the bear trap on a chain at the right
  const rope = ropeMat({ along: 'y', seed: 5 });
  for (let l = 0; l < 3; l++) {
    const pts: M3[] = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      pts.push([0.27 * k + l * 0.012 * k, by - 0.14 * k + Math.sin(a) * (0.09 - l * 0.006) * k, -0.04 * k + Math.cos(a) * (0.08 - l * 0.005) * k]);
    }
    tube(pel, pts, () => 0.0095 * k, rope);
  }
  for (let w = 0; w < 3; w++) ring(pel, [0.275 * k, by - 0.06 * k - w * 0.012 * k, -0.04 * k], 0.02 * k, 0.02 * k, VS, VS, rope);
  const iron = rustedIron({ seed: 8, rust: 0.35 });
  const tc: M3 = [-0.25 * k, by - 0.22 * k, -0.09 * k];
  for (let i = 0; i < 4; i++) ring(pel, [tc[0] + 0.002, by - 0.04 * k - i * 0.035 * k, tc[2] + 0.01 * k], 0.01 * k, 0.014 * k, 0.02 * k, VS, iron, { fl: VF.METAL }); // chain
  for (const jz of [1, -1]) {
    // two serrated jaws closed over each other
    const pts: M3[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      pts.push([tc[0], tc[1] + Math.cos(a) * 0.075 * k, tc[2] + jz * Math.sin(a) * 0.05 * k]);
    }
    tube(pel, pts, () => 0.009 * k, iron, VF.METAL);
    for (let i = 1; i < 14; i += 2) pel.dot(A3(pts[i], [0, 0, -jz * 0.012 * k]), 0x5a5048, VF.METAL);
  }
  cap(pel, [tc[0], tc[1], tc[2] - 0.09 * k], [tc[0], tc[1], tc[2] + 0.09 * k], 0.008 * k, 0.008 * k, iron, VF.METAL); // spring bar
  for (const jz of [1, -1]) ell(pel, [tc[0], tc[1], tc[2] + jz * 0.095 * k], [0.012 * k, 0.03 * k, 0.012 * k], iron, { fl: VF.METAL });
  // ---- legs: trousers with knee bunching, tall boots with silver spurs
  sleeve(th, J.hip, J.kn, 0.098 * k, 0.07 * k, coat, { folds: 3, amp: 0.08, seed: 7 });
  boot(shn, J, k, hideC, INK.hide[2], INK.felt[0], { spur: MET, top: J.kn[1] - 0.02 });
  sleeve(shn, J.kn, L3(J.kn, J.an, 0.15), 0.07 * k, 0.066 * k, coat, { folds: 2, amp: 0.06 });
  // ---- guns
  const gun = rb.pm('gun_l', 'fore_l', J.hand);
  const gm = T === 3 ? GOLD(9) : steelM(3, 1);
  const muzzle = revolver(gun, J.hand, 1.9, gm, T === 3 ? 0x6e4610 : 0x2e3036, T === 3 ? 0x1a1210 : 0xe8dcc0, T === 3 ? CARN : 0xc6ccd4, 0.54);
  rb.mirrorLR();
  // ---- sockets
  const hr: M3 = [-J.hand[0], J.hand[1], J.hand[2]];
  rb.sockM('hand_l', 'fore_l', J.hand);
  rb.sockM('hand_r', 'fore_r', hr);
  rb.sockM('gun_l_muzzle', 'gun_l', muzzle);
  rb.sockM('gun_r_muzzle', 'gun_r', [-muzzle[0], muzzle[1], muzzle[2]]);
  rb.sockM('head_top', 'hat', [0, 3.0, -0.045]);
  rb.sockM('hat_top', 'hat', [0, 3.0, -0.045]);
  rb.sockM('back', 'torso', [0, cy, -0.24]);
  rb.sockM('shoulder_l', 'torso', [J.sh[0], sy + 0.09, -0.02]);
  rb.sockM('shoulder_r', 'torso', [-J.sh[0], sy + 0.09, -0.02]);
  rb.sockM('hip_r', 'pelvis', [-0.34, J.hip[1] + 0.045, 0.02]);
  rb.sockM('chest', 'torso', starC);
  rb.sockM('eye_l', 'head', eyeC);
  rb.sockM('eye_r', 'head', [-eyeC[0], eyeC[1], eyeC[2]]);
  const mouth = H(0, 1.585, 0.095);
  rb.sockM('mouth', 'jaw', mouth);
  rb.sockM('bandana_anchor', 'torso', [0, J.neck[1] - 0.06, -0.12]);
  rb.sockM('coat_anchor_l', 'pelvis', [0.4, J.hip[1] - 0.2, -0.05]);
  rb.sockM('coat_anchor_r', 'pelvis', [-0.4, J.hip[1] - 0.2, -0.05]);
  rb.sockM('coat_anchor_back', 'pelvis', [0, J.hip[1] - 0.2, -0.3]);
  rb.sockM('coat_anchor_front', 'pelvis', [0, J.hip[1] - 0.1, 0.25]);
  rb.sockM('cape_anchor', 'torso', [0, sy + 0.04, -0.25]);
  rb.sockM('lasso', 'pelvis', [0.27 * k, by - 0.14 * k, -0.04 * k]);
  const spec = rb.build(figMetaHD(J, {
    kind: 'dust_marshal', tier: T, boss: true, height: 3.0, hatTop: 3.0, skullTop: H(0, 1.766, 0)[1], radius: 0.48, headY: eyeC[1],
    eye: eyeC, brow: browC, jaw: [0, 2.235, -0.02], eyeColor: INK.body[0], defaultExpression: 'smug', shadow: true,
    cloth: { cape: T === 3 ? [0x2a0c0c, 0x1a0808, 0x0e0c11] : [INK.coat[1], INK.coat[0], INK.hide[1]] },
  }));
  wearAll(spec, { edge: 0.14, cavity: 0.22, dust: 0.04, scuffs: 0.5, stains: 0, seed: 60 + T }, Math.round(0.22 / VS));
  return spec;
}

/** the figure meta the old Fig rigs carried (sizes in metres) */
function figMetaHD(J: BJ, o: { kind: string; height: number; radius: number; eye: M3; brow: M3; jaw: M3; headY: number; [k: string]: unknown }) {
  const { eye, brow, jaw, ...rest } = o;
  return {
    hipY: J.hip[1], kneeY: J.kn[1], shoulderY: J.sh[1], elbowY: J.el[1], handY: J.hand[1],
    upperArmLen: J.sh[1] - J.el[1], foreArmLen: J.el[1] - J.hand[1], legLen: J.hip[1],
    facePivots: { eye_l: eye, eye_r: [-eye[0], eye[1], eye[2]], brow_l: brow, brow_r: [-brow[0], brow[1], brow[2]], jaw },
    eyes: 'voxel',
    expressions: defaultExpressions(EXPR),
    ...rest,
  };
}

// ====================================================================== PHARAOH NEKH-AMUN
/** nemes: striped gold-and-lapis headcloth, flaring wings, lappets over the chest, queue, brow band, uraeus */
function nemesHD(s: Sc, N: M3, kh: number, H: (x: number, y: number, z: number) => M3, tor: Sc) {
  const g0 = GOLD(2), lp = lapisM(3);
  const stripe = (period: number): C => (x, y, z) => (((Math.floor(y / period) % 2) + 2) % 2 ? (g0(x, y, z) as number) : (lp(x, y, z) as number));
  const st = stripe(2);
  const flagOf = (c: number) => (c === LAP[0] || c === LAP[1] || c === LAP[2] || c === 0xd8c070 ? VF.SOLID : VF.METAL);
  // the cap over the skull
  ell(s, H(0, 1.69, -0.016), [0.094 * kh, 0.092 * kh, 0.108 * kh], st, { keep: (_lx, ly, lz) => ly > -0.25 || lz < 0.3 });
  // side wings: flare out behind the ears and fall in front of the shoulders as lappets
  for (const sx of [1, -1]) {
    for (let t = 0; t <= 1; t += 0.02) {
      const y = H(0, 1.68 - t * 0.21, 0)[1];
      const flare = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * 0.06 * kh;
      const xo = sx * (0.085 * kh + flare - Math.max(0, t - 0.6) * 0.06 * kh);
      const zc = N[2] + (0.0 + t * 0.03) * kh;
      ell(s, [xo, y, zc], [0.016 * kh, VS * 0.7, (0.075 - t * 0.03) * kh], st);
    }
    // lappet over the chest
    const lap: M3[] = [H(sx * 0.1, 1.47, 0.02), H(sx * 0.098, 1.36, 0.05), H(sx * 0.094, 1.27, 0.06)];
    for (const p of lap) p[2] = Math.max(p[2], fz(tor, p[0], p[1], p[2]) + 0.03);
    tube(s, lap, () => 0.024 * kh, st);
    ell(s, A3(lap[2], [0, -0.012 * kh, 0]), [0.026 * kh, 0.006 * kh, 0.022 * kh], g0, { fl: VF.METAL });
  }
  // queue at the back
  tube(s, [H(0, 1.62, -0.11), H(0, 1.52, -0.12), H(0, 1.43, -0.11)], (t) => (0.025 - t * 0.006) * kh, st);
  // brow band
  ring(s, H(0, 1.7, -0.012), 0.096 * kh, 0.11 * kh, 0.012 * kh, VS * 2, g0, { fl: VF.METAL, skip: (a) => Math.abs(a) > 1.9 });
  // uraeus: a rearing cobra with a spread hood and carnelian eyes, its body coiled over the crown
  const ub = H(0, 1.71, 0.1);
  tube(s, [H(0, 1.78, -0.02), H(0, 1.75, 0.07), ub, H(0, 1.745, 0.112), H(0, 1.775, 0.11)], (t) => (0.012 - t * 0.003) * kh, g0, VF.METAL);
  ell(s, H(0, 1.75, 0.11), [0.024 * kh, 0.03 * kh, 0.008 * kh], (x, y, z) => ((y + x) % 3 === 0 ? (lp(x, y, z) as number) : (g0(x, y, z) as number)), { fl: VF.METAL }); // hood
  ell(s, H(0, 1.785, 0.114), [0.01 * kh, 0.008 * kh, 0.012 * kh], g0, { fl: VF.METAL }); // head
  for (const sx of [1, -1]) s.dot(H(sx * 0.006, 1.787, 0.124), CARN, VF.EMISSIVE);
  s.m.forEach((x, y, z, c, f) => { if (f !== VF.METAL && f !== VF.EMISSIVE) s.m.set(x, y, z, c, flagOf(c)); });
}
function pharaohFace(hd: Sc, jaw: Sc, N: M3, kh: number) {
  const skin = hide(0x6e5638, 0x8c7350, 0x2a1c10, VS, 5);
  const bone = 0xd8c8a0;
  const H = (x: number, y: number, z: number): M3 => [N[0] + x * kh, N[1] + (y - 1.545) * kh, N[2] + z * kh];
  const r = (a: number, b: number, c: number): M3 => [a * kh, b * kh, c * kh];
  ell(hd, H(0, 1.668, -0.012), r(0.078, 0.096, 0.094), skin); // cranium
  ell(hd, H(0, 1.62, 0.028), r(0.062, 0.066, 0.068), skin, { keep: (_x, ly) => ly > -0.35 }); // face
  for (const sx of [1, -1]) {
    ell(hd, H(sx * 0.05, 1.622, 0.056), r(0.022, 0.016, 0.022), skin); // sharp cheekbones
    ell(hd, H(sx * 0.044, 1.596, 0.06), r(0.02, 0.018, 0.012), 0, { carve: true }); // sunken cheeks
    ell(hd, H(sx * 0.031, 1.654, 0.072), r(0.022, 0.017, 0.022), 0, { carve: true }); // deep orbits
    ell(hd, H(sx * 0.031, 1.654, 0.064), r(0.021, 0.016, 0.01), 0x1a100a); // socket dark
    ell(hd, H(sx * 0.03, 1.674, 0.078), r(0.03, 0.01, 0.016), skin); // brow ridge
  }
  cap(hd, H(0, 1.65, 0.086), H(0, 1.625, 0.094), 0.009 * kh, 0.012 * kh, skin); // shrunken nose bridge
  ell(hd, H(0, 1.616, 0.09), r(0.012, 0.012, 0.012), 0x140c08, { carve: false });
  // lips shrunk back over a row of teeth
  for (let i = -5; i <= 5; i++) ell(hd, H(i * 0.0062, 1.597, 0.087 - Math.abs(i) * 0.0018), r(0.0028, 0.006, 0.004), bone);
  ell(hd, H(0, 1.606, 0.086), r(0.04, 0.004, 0.012), skin); // upper lip
  ell(jaw, H(0, 1.567, 0.052), r(0.034, 0.028, 0.028), skin); // chin
  for (const sx of [1, -1]) cap(jaw, H(sx * 0.054, 1.61, -0.008), H(sx * 0.028, 1.566, 0.046), 0.02 * kh, 0.017 * kh, skin);
  for (let i = -4; i <= 4; i++) ell(jaw, H(i * 0.0062, 1.588, 0.08 - Math.abs(i) * 0.0018), r(0.0028, 0.005, 0.004), mulRGB(bone, 0.92));
  // braided false beard: twisted gold-and-lapis bands, curled tip
  const g0 = GOLD(6), lp = lapisM(7);
  const pts = [H(0, 1.56, 0.07), H(0, 1.5, 0.082), H(0, 1.44, 0.086), H(0, 1.4, 0.096), H(0, 1.39, 0.112)];
  tube(jaw, pts, (t) => (0.016 - t * 0.004) * kh, (x, y, z) => ((((y + (x & 1)) >> 1) & 1) ? (g0(x, y, z) as number) : (lp(x, y, z) as number)), VF.METAL);
  cap(jaw, H(-0.03, 1.575, 0.04), H(-0.005, 1.56, 0.07), 0.004 * kh, 0.004 * kh, g0, VF.METAL); // beard straps
  cap(jaw, H(0.03, 1.575, 0.04), H(0.005, 1.56, 0.07), 0.004 * kh, 0.004 * kh, g0, VF.METAL);
  return H;
}
export function pharaohHD(): RigSpec {
  return once('pharaoh', buildPharaoh);
}
function buildPharaoh(): RigSpec {
  const J = FIG(1.52), k = J.k;
  const rb = new RBm('pharaoh', VS);
  const wraps = wrapsM(0xd4c6a2, 0x6a5a40, 4, 0.5, 3, 0x8a6a40);
  anatomy(rb, J, wraps, 0.92);
  const pel = rb.sc('pelvis'), tor = rb.sc('torso'), hd = rb.sc('head');
  const arm = rb.sc('arm_l'), fore = rb.sc('fore_l'), th = rb.sc('thigh_l'), shn = rb.sc('shin_l');
  const g0 = GOLD(1), lp = lapisM(2);
  const cy = chestY(J), wy = waistY(J), sy = J.sh[1];
  // gaunt ribs pressing through the wraps
  for (let i = 0; i < 5; i++) for (const sx of [1, -1]) tube(tor, [[sx * 0.02 * k, cy + 0.06 * k - i * 0.05 * k, 0.1 * k], [sx * 0.12 * k, cy + 0.03 * k - i * 0.055 * k, 0.07 * k], [sx * 0.16 * k, cy - i * 0.055 * k, 0.0]], () => 0.009 * k, wraps);
  // ---- head
  const jaw = rb.pm('jaw', 'head', [0, 2.235, -0.02]);
  const kh = 2.45;
  const H = pharaohFace(hd, jaw, J.neck, kh);
  const eyeC = H(0.031, 1.654, 0.066);
  eyeball(rb, 'eye_l', eyeC, 0.014 * kh, 0x8a8470, 0x7fe0ff, 0x0e2a34, { glow: true, lid: 0x4a3a26 });
  const browC = H(0.03, 1.678, 0.084);
  const bL = rb.pm('brow_l', 'head', browC);
  ell(bL, browC, [0.027 * kh, 0.008 * kh, 0.009 * kh], hide(0x5e4830, 0x7a6244, 0x2a1c10, VS, 9), { rot: [0, 0, -0.1] });
  const hat = rb.pm('hat', 'head', [0, 2.682, -0.045]);
  nemesHD(hat, J.neck, kh, H, tor);
  // ---- usekh collar: concentric bead rows, teardrop pendants on the outer row
  const rows = [g0, lp, CARN, g0, TURQ, lp, g0];
  const r0 = 0.07 * k, rw = 0.022 * k;
  const yN = J.neck[1] - 0.03 * k;
  const usekh: [number, number, number, number, number][] = [];
  for (let ri = 0; ri < rows.length; ri++) {
    const R = r0 + ri * rw;
    const N = Math.ceil((Math.PI * 1.4 * R) / (VS * 0.6));
    for (let i = 0; i <= N; i++) {
      const th = -Math.PI * 0.5 + (i / N) * Math.PI;
      const x = Math.sin(th) * R * 1.35, y = yN - Math.cos(th) * R;
      const z0 = frontZ(tor, x, y);
      if (z0 === null) continue;
      const c = rows[ri];
      const ii = tor.i(x), jj = tor.i(y), kk = tor.i(z0);
      const col = typeof c === 'number' ? (ri % 2 === 1 && i & 1 ? mulRGB(c, 0.78) : c) : (c(ii, jj, kk) as number);
      usekh.push([ii, jj, kk, col, c === g0 ? VF.METAL : VF.SOLID], [ii, jj, kk - 1, col, c === g0 ? VF.METAL : VF.SOLID]);
      if (ri === rows.length - 1 && i % 3 === 0 && Math.abs(th) < 1.25) cap(tor, [x, y, z0], [x * 1.02, y - 0.045 * k, z0 + 0.008 * k], 0.008 * k, 0.013 * k, i % 2 ? CARN : g0, i % 2 ? VF.SOLID : VF.METAL);
    }
  }
  for (const [ii, jj, kk, col, fl] of usekh) tor.m.set(ii, jj, kk, col, fl);
  // heart scarab on a chain at the heart socket
  const heart: M3 = [0, cy - 0.06 * k, 0];
  heart[2] = fz(tor, 0, heart[1], 0.15) + 0.006;
  ell(tor, heart, [0.04 * k, 0.05 * k, 0.018 * k], lp);
  ell(tor, A3(heart, [0, 0.055 * k, 0.004]), [0.022 * k, 0.014 * k, 0.012 * k], g0, { fl: VF.METAL });
  for (const sx of [1, -1]) {
    tube(tor, [A3(heart, [sx * 0.03 * k, 0.02 * k, 0]), A3(heart, [sx * 0.1 * k, 0.04 * k, -0.01 * k]), A3(heart, [sx * 0.14 * k, -0.01 * k, -0.02 * k])], (t) => (0.012 + t * 0.008) * k, (x, y, z) => ((x + y) % 4 === 0 ? (lp(x, y, z) as number) : (g0(x, y, z) as number)), VF.METAL); // spread wings
  }
  tor.line(A3(heart, [0, -0.045 * k, 0.018 * k]), A3(heart, [0, 0.045 * k, 0.018 * k]), 0xd49a2a, VF.METAL);
  // ---- arms: armlets, wide bracelets, bandaged fists
  for (const t of [0.3]) {
    const c = L3(J.sh, J.el, t);
    ring(arm, [c[0], c[1], c[2]], 0.052 * k, 0.054 * k, 0.05 * k, VS * 2, (x, y, z) => ((y % 6) < 2 ? (lp(x, y, z) as number) : (g0(x, y, z) as number)), { fl: VF.METAL });
  }
  const bc = L3(J.el, J.wr, 0.8);
  ring(fore, bc, 0.036 * k, 0.038 * k, 0.07 * k, VS * 2, (x, y, z) => ((y % 5) < 2 ? CARN : (g0(x, y, z) as number)), { fl: VF.METAL });
  fist(fore, J.hand, 1, k * 0.95, wraps, { knuckle: hide(0x6e5638, 0x8c7350, 0x2a1c10, VS, 2) });
  // ---- shendyt: pleated linen kilt, gold belt with an inlay grid, the striped apron
  const pleat = linen({ seed: 4, tone: 0xe6dcc0, stains: 0.2 });
  drape(pel, { top: wy + 0.02, bot: J.kn[1] + 0.08, c: [0, 0], r0: [0.16 * k, 0.12 * k], r1: [0.24 * k, 0.19 * k], pow: 0.9, col: (x, y, z) => ((Math.floor(Math.atan2(x, z) * 9) & 1) ? (pleat(x, y, z) as number) : mulRGB(pleat(x, y, z) as number, 0.86)), folds: 22, fold: 0.03, seed: 6, hem: 0.012 });
  ring(pel, [0, wy, 0], 0.168 * k, 0.128 * k, 0.07 * k, VS * 2, (x, y, z) => (((x + y) % 5 === 0) ? CARN : ((x - y) % 4 === 0 ? (lp(x, y, z) as number) : (g0(x, y, z) as number))), { fl: VF.METAL });
  for (let y = J.kn[1] + 0.14; y < wy - 0.03; y += VS * 0.9) {
    const t = (wy - 0.03 - y) / (wy - J.kn[1] - 0.17);
    const w = (0.05 + t * 0.06) * k;
    const az = fz(pel, 0, y, 0.25);
    pel.box([-w, y, az - VS], [w, y + VS, az + VS], ((Math.floor(y / VS) >> 1) & 1) ? (g0(0, Math.floor(y / VS), 0) as number) : LAP[1], VF.METAL);
  }
  // ---- legs: wrapped, gold sandals; crook and coffin lid
  const aa = J.an;
  ell(shn, [aa[0], 0.05 * k, aa[2] + 0.06 * k], [0.045 * k, 0.045 * k, 0.12 * k], wraps, { keep: (_x, ly) => ly > -0.7 });
  for (let t = 0; t < 4; t++) ell(shn, [aa[0] - 0.03 * k + t * 0.02 * k, 0.02 * k, aa[2] + 0.17 * k], [0.009 * k, 0.012 * k, 0.014 * k], wraps); // toes
  shn.rbox([aa[0] - 0.05 * k, 0, aa[2] - 0.08 * k], [aa[0] + 0.05 * k, 0.014 * k, aa[2] + 0.2 * k], 0.01 * k, g0, VF.METAL); // sandal sole
  ring(shn, [aa[0], 0.06 * k, aa[2] + 0.06 * k], 0.044 * k, 0.03 * k, 0.012 * k, VS, g0, { fl: VF.METAL, skip: (a) => Math.abs(a) > 1.6 });
  rb.mirrorLR();
  // the crook in the right fist: banded gold and lapis, the hook curling forward at the foot
  const hr: M3 = [-J.hand[0], J.hand[1], J.hand[2]];
  const wp = rb.pm('weapon', 'fore_r', hr);
  const band: C = (x, y, z) => (((y >> 1) % 3) === 0 ? (lp(x, y, z) as number) : (g0(x, y, z) as number));
  cap(wp, A3(hr, [0, 0.1, 0]), A3(hr, [0, -0.52, 0]), 0.022, 0.02, band, VF.METAL);
  tube(wp, [A3(hr, [0, -0.52, 0]), A3(hr, [0, -0.6, 0.02]), A3(hr, [0, -0.63, 0.1]), A3(hr, [0, -0.6, 0.18]), A3(hr, [0, -0.53, 0.2])], () => 0.02, band, VF.METAL);
  ell(wp, A3(hr, [0, 0.12, 0]), [0.03, 0.02, 0.03], g0, { fl: VF.METAL });
  rb.sockM('crook_tip', 'weapon', A3(hr, [0, -0.59, 0.2]));
  // the coffin lid on the left forearm, face +X: gold mask, striped nemes, inlaid eyes, crossed arms, wings of Nut, glyph columns
  const sp: M3 = [0.5, 1.227, 0];
  const sd = rb.pm('shield', 'fore_l', sp);
  const lidX = 0.52;
  const wood = leather({ seed: 2, tone: 0x5a3a22, wear: 0.2 });
  for (let y = 0.14; y <= 2.0; y += VS * 0.9) {
    const t = (y - 0.14) / 1.86;
    const hw = t > 0.82 ? 0.3 * Math.sqrt(Math.max(0.05, 1 - Math.pow((t - 0.82) / 0.18, 2))) : t < 0.12 ? 0.2 + t * 0.6 : 0.3 - Math.max(0, 0.5 - t) * 0.12;
    for (let z = -hw; z <= hw; z += VS * 0.9) {
      const u = z / hw;
      const bulge = Math.sqrt(Math.max(0, 1 - u * u)) * 0.05;
      const j = sd.i(y), kk = sd.i(z);
      sd.m.set(sd.i(lidX - 0.02), j, kk, wood(0, j, kk) as number);
      const xs = sd.i(lidX + bulge);
      let col: number, fl: number = VF.METAL;
      if (Math.abs(u) > 0.93) col = g0(xs, j, kk) as number;
      else if (t > 0.82) col = Math.abs(u) < 0.55 && t < 0.95 ? (g0(xs, j, kk) as number) : (((j >> 1) & 1) ? (g0(xs, j, kk) as number) : LAP[1]);
      else if (t > 0.6) col = ((Math.floor(Math.abs(u) * 9 + j * 0.25)) & 1) ? LAP[1] : (g0(xs, j, kk) as number); // wings of Nut
      else col = Math.abs(u) < 0.2 ? (((j % 7) < 1) ? LAP[0] : (g0(xs, j, kk) as number)) : (((j % 4) === 0 || Math.abs(u) > 0.84) ? (g0(xs, j, kk) as number) : LAP[1]); // glyph column, bands
      if (col === LAP[1] || col === LAP[0]) fl = VF.SOLID;
      for (let x = sd.i(lidX - 0.01); x <= xs; x++) sd.m.set(x, j, kk, col, fl);
    }
  }
  // the mask face in relief with inlaid calcite-and-obsidian eyes, beard and crossed arms
  ell(sd, [lidX + 0.05, 1.8, 0], [0.04, 0.11, 0.12], g0, { fl: VF.METAL });
  for (const sz of [1, -1]) {
    ell(sd, [lidX + 0.085, 1.83, sz * 0.05], [0.012, 0.016, 0.028], 0xf0ead8);
    ell(sd, [lidX + 0.092, 1.83, sz * 0.05], [0.008, 0.012, 0.012], 0x0c0a0a);
    cap(sd, [lidX + 0.088, 1.85, sz * 0.02], [lidX + 0.085, 1.85, sz * 0.085], 0.006, 0.004, LAP[0]); // kohl line
  }
  cap(sd, [lidX + 0.085, 1.79, 0], [lidX + 0.1, 1.76, 0], 0.012, 0.014, g0, VF.METAL); // nose
  tube(sd, [[lidX + 0.07, 1.7, 0], [lidX + 0.08, 1.6, 0], [lidX + 0.09, 1.56, 0]], () => 0.018, band, VF.METAL); // beard
  for (const sz of [1, -1]) tube(sd, [[lidX + 0.06, 1.48, sz * 0.24], [lidX + 0.08, 1.4, sz * 0.05], [lidX + 0.085, 1.36, -sz * 0.12]], () => 0.025, g0, VF.METAL); // crossed arms
  for (const [sz, c] of [[1, g0], [-1, lp]] as [number, C][]) cap(sd, [lidX + 0.1, 1.34, -sz * 0.12], [lidX + 0.1, 1.56, -sz * 0.18], 0.012, 0.012, c, VF.METAL); // crook and flail
  // glyph blocks carved down the column (relief, no drawn signs)
  for (let i = 0; i < 9; i++) {
    const y = 0.32 + i * 0.075, h = hash3(i, 3, 7);
    sd.rbox([lidX + 0.045, y, -0.03 + (h > 0.5 ? 0.01 : 0)], [lidX + 0.058, y + 0.04 + h * 0.02, 0.03 - (h > 0.7 ? 0.015 : 0)], 0.006, LAP[0]);
  }
  // ---- sockets + meta
  rb.sockM('hand_l', 'fore_l', J.hand);
  rb.sockM('hand_r', 'fore_r', hr);
  rb.sockM('head_top', 'hat', [0, 3.0, -0.045]);
  rb.sockM('hat_top', 'hat', [0, 3.0, -0.045]);
  rb.sockM('back', 'torso', [0, cy, -0.2]);
  rb.sockM('shoulder_l', 'torso', [J.sh[0], sy + 0.08, -0.02]);
  rb.sockM('shoulder_r', 'torso', [-J.sh[0], sy + 0.08, -0.02]);
  rb.sockM('hip_r', 'pelvis', [-0.3, J.hip[1] + 0.045, 0.02]);
  rb.sockM('chest', 'torso', [0, cy, 0.17]);
  rb.sockM('heart', 'torso', heart);
  rb.sockM('eye_l', 'head', eyeC);
  rb.sockM('eye_r', 'head', [-eyeC[0], eyeC[1], eyeC[2]]);
  rb.sockM('mouth', 'jaw', H(0, 1.59, 0.09));
  rb.sockM('bandana_anchor', 'torso', [0, J.neck[1] - 0.06, -0.12]);
  rb.sockM('coat_anchor_l', 'pelvis', [0.36, J.kn[1] + 0.1, -0.03]);
  rb.sockM('coat_anchor_r', 'pelvis', [-0.36, J.kn[1] + 0.1, -0.03]);
  rb.sockM('coat_anchor_back', 'pelvis', [0, J.kn[1] + 0.1, -0.28]);
  rb.sockM('coat_anchor_front', 'pelvis', [0, J.kn[1] + 0.15, 0.3]);
  rb.sockM('cape_anchor', 'torso', [0, sy + 0.04, -0.22]);
  const spec = rb.build(figMetaHD(J, {
    kind: 'pharaoh', boss: true, height: 3.0, hatTop: 3.0, skullTop: H(0, 1.79, 0)[1], radius: 0.54, headY: eyeC[1],
    eye: eyeC, brow: browC, jaw: [0, 2.235, -0.02], eyeColor: 0x7fe0ff, defaultExpression: 'judging', frontGuard: true,
    cloth: { cape: [0x2c56b3, 0x1b3a80, 0xd49a2a] },
  }));
  wearAll(spec, { ...WEAR_ENEMY, dust: 0.12, seed: 71 }, Math.round(0.16 / VS));
  return spec;
}

// ====================================================================== SETHOS (forms 1-2)
function setHead(rb: RBm, hd: Sc, jaw: Sc, N: M3, furC: C, dark: number, gold: C, form: number) {
  // long narrow skull, heavy brow, a long snout curving down at the tip, tall flat-topped ears
  const P = (x: number, y: number, z: number): M3 => [N[0] + x, N[1] + y - 0.1, N[2] + z];
  ell(hd, P(0, 0.44, -0.05), [0.17, 0.18, 0.22], furC); // cranium
  ell(hd, P(0, 0.34, 0.08), [0.14, 0.14, 0.14], furC); // face mass
  ell(hd, P(0, 0.2, -0.06), [0.12, 0.16, 0.14], furC); // throat / back of the jaw
  for (const sx of [1, -1]) {
    ell(hd, P(sx * 0.1, 0.33, 0.1), [0.06, 0.06, 0.08], furC); // cheek
    ell(hd, P(sx * 0.075, 0.45, 0.17), [0.075, 0.03, 0.06], furC, { rot: [0, 0, sx * 0.25] }); // heavy brow
  }
  const snout: M3[] = [P(0, 0.34, 0.14), P(0, 0.33, 0.32), P(0, 0.305, 0.5), P(0, 0.27, 0.63), P(0, 0.22, 0.71)];
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const g = Math.min(snout.length - 1.001, t * (snout.length - 1)), si = Math.floor(g), f = g - si;
    const c = L3(snout[si], snout[si + 1], f);
    ell(hd, c, [0.07 - t * 0.036, 0.08 - t * 0.042, 0.05], furC);
  }
  ell(hd, P(0, 0.235, 0.725), [0.036, 0.03, 0.03], 0x1a1414); // nose pad
  for (const sx of [1, -1]) ell(hd, P(sx * 0.016, 0.232, 0.752), [0.008, 0.008, 0.01], 0x050404);
  // fangs down from the upper lip
  for (const sx of [1, -1]) cap(hd, P(sx * 0.03, 0.23, 0.6), P(sx * 0.029, 0.165, 0.62), 0.012, 0.004, 0xf0e2c4);
  for (let i = 0; i < 6; i++) for (const sx of [1, -1]) ell(hd, P(sx * 0.04, 0.22 - i * 0.004, 0.3 + i * 0.05), [0.006, 0.012, 0.01], 0xe6d6b4);
  // the jaw: a long lower mandible with teeth
  tube(jaw, [P(0, 0.2, 0.08), P(0, 0.175, 0.3), P(0, 0.165, 0.5), P(0, 0.17, 0.62)], (t) => 0.058 - t * 0.032, furC);
  for (let i = 0; i < 6; i++) for (const sx of [1, -1]) ell(jaw, P(sx * 0.032, 0.19 + i * 0.002, 0.32 + i * 0.045), [0.006, 0.01, 0.009], 0xe6d6b4);
  ell(jaw, P(0, 0.15, 0.45), [0.03, 0.02, 0.12], mix(dark, 0x5a1a14, 0.5)); // tongue / mouth floor
  // ears: tall, cupped, flaring into the square truncated tops of the Set animal
  for (const sx of [1, -1]) {
    for (let t = 0; t <= 1; t += 0.015) {
      const y = 0.42 + t * 0.75, x = sx * (0.1 + t * 0.06), z = -0.12 - t * 0.04;
      const w = t > 0.82 ? 0.075 : 0.045 + t * 0.01, d = 0.035 - t * 0.012;
      ell(hd, [N[0] + x, N[1] + y, N[2] + z], [w, VS * 0.7, d], (xx, yy, zz) => {
        const lz = (zz + 0.5) * VS - (N[2] + z);
        return lz > d * 0.3 && t < 0.82 && Math.abs((xx + 0.5) * VS - (N[0] + x)) < w * 0.55 ? mix(dark, 0x6a2018, 0.4) : (typeof furC === 'number' ? furC : (furC(xx, yy, zz) as number));
      });
    }
    ell(hd, P(sx * 0.16, 1.17, -0.16), [0.078, 0.012, 0.04], form === 2 ? gold : furC, form === 2 ? { fl: VF.METAL } : {}); // the flat crest
    if (form === 2) ring(hd, P(sx * 0.12, 0.7, -0.13), 0.05, 0.04, 0.04, VS * 2, gold, { fl: VF.METAL });
  }
  // eye sockets under the brow, modelled glowing eyes, brows
  const eyeC = P(0.09, 0.4, 0.15);
  for (const sx of [1, -1]) ell(hd, [sx * eyeC[0], eyeC[1], eyeC[2] + 0.01], [0.04, 0.028, 0.03], 0, { carve: true });
  for (const sx of [1, -1]) ell(hd, [sx * eyeC[0], eyeC[1], eyeC[2] - 0.012], [0.04, 0.028, 0.02], 0x120808);
  eyeball(rb, "eye_l", eyeC, 0.034, 0xe8d8b8, 0xff4a1a, 0x140404, { glow: true, slit: true, lid: dark });
  const browC = P(0.085, 0.442, 0.2);
  const bL = rb.pm('brow_l', 'head', browC);
  ell(bL, browC, [0.05, 0.014, 0.025], dark, { rot: [0, 0, -0.25] });
  return { eyeC, browC, P };
}
export function sethosHD(form: 1 | 2): RigSpec {
  return once('sethos' + form, () => buildSethos(form));
}
function buildSethos(form: 1 | 2): RigSpec {
  const J = SETJ, k = J.k;
  const rb = new RBm(`sethos_${form}`, VS);
  const base = form === 1 ? 0xb0322a : 0x1e1a1e, light = form === 1 ? 0xd05a40 : 0x3a343c, dark = form === 1 ? 0x5a1410 : 0x0c0a0e;
  const furC = fur(base, light, dark, VS, form * 3, 'y');
  anatomy(rb, J, furC, 0.95);
  const pel = rb.sc('pelvis'), tor = rb.sc('torso'), hd = rb.sc('head');
  const arm = rb.sc('arm_l'), fore = rb.sc('fore_l'), th = rb.sc('thigh_l'), shn = rb.sc('shin_l');
  const g0 = GOLD(form + 4);
  const black = inkM([0x141216, 0x1c1a20, 0x26232a], 3);
  const cy = chestY(J), wy = waistY(J), sy = J.sh[1];
  const jaw = rb.pm('jaw', 'head', [0, 2.0, -0.02]);
  const { eyeC, browC, P } = setHead(rb, hd, jaw, J.neck, furC, dark, g0, form);
  cap(tor, [0, J.sh[1] - 0.05, -0.03], [0, J.neck[1] + 0.05, -0.05], 0.11, 0.085, furC); // a furred neck
  const lea = LEA(0x4a2c1a, 5), lea2 = LEA(0x2e1c12, 8);
  if (form === 1) {
    // vest, red neckerchief, long coat body with lapels, shoulder yoke
    ell(tor, [0, cy, -0.01], [0.17 * k, 0.17 * k, 0.12 * k], black);
    drape(tor, { top: sy + 0.03, bot: wy - 0.03, c: [0, -0.01], r0: [0.17 * k, 0.12 * k], r1: [0.19 * k, 0.14 * k], col: black, folds: 7, fold: 0.03, seed: 4, skip: (a, t) => Math.abs(a) < 0.4 + t * 0.15, hem: 0 });
    for (let b = 0; b < 4; b++) ell(tor, [-0.03 * k, cy + 0.06 * k - b * 0.06 * k, 0.128 * k], [0.008 * k, 0.008 * k, 0.006 * k], g0, { fl: VF.METAL });
    for (const sx of [1, -1]) tube(tor, [[sx * 0.05 * k, sy + 0.05 * k, 0.08 * k], [sx * 0.09 * k, sy - 0.04 * k, 0.13 * k], [sx * 0.11 * k, cy - 0.06 * k, 0.13 * k]], (t) => (0.03 - t * 0.012) * k, black);
    const red = (x: number, y: number, z: number) => (n3(x * 0.2, y * 0.2, z * 0.2, 2) > 0.3 ? 0xc0342a : n3(x * 0.2, y * 0.2, z * 0.2, 2) < -0.4 ? 0x7a1812 : 0xa8261a);
    ring(tor, [0, sy + 0.08, 0.0], 0.13, 0.13, 0.06, VS * 2, red);
    ell(tor, [0, sy + 0.02, 0.14], [0.05, 0.04, 0.035], red);
    for (let y = cy + 0.02; y < sy + 0.02; y += VS * 0.9) { const w = ((y - cy - 0.02) / (sy - cy)) * 0.1; tor.box([-w, y, 0.13 * k - 0.02], [w, y + VS, 0.14 * k], red); }
    drape(tor, { top: sy + 0.16, bot: sy + 0.03, c: [0, -0.03], r0: [0.115, 0.11], r1: [0.15, 0.14], col: black, thick: 2, folds: 5, fold: 0.04, seed: 5, skip: (a) => Math.abs(a) < 0.62, hem: 0 }); // turned-up collar
    drape(tor, { top: sy + 0.08, bot: sy - 0.14, c: [0, -0.01], r0: [0.13, 0.11], r1: [J.sh[0] + 0.12, 0.2], pow: 0.7, col: black, thick: 2, folds: 10, fold: 0.05, seed: 8, skip: (a, t) => Math.abs(a) < 0.4 + t * 0.2, hem: 0.03 });
    sleeve(arm, A3(J.sh, [0.004, 0.02, 0]), J.el, 0.09, 0.075, black, { folds: 3, amp: 0.1, seed: 2 });
    sleeve(fore, J.el, L3(J.el, J.wr, 0.84), 0.078, 0.066, black, { folds: 4, amp: 0.12, seed: 4 });
    cap(fore, L3(J.el, J.wr, 0.74), L3(J.el, J.wr, 0.88), 0.078, 0.08, 0x26232a);
  } else {
    // gold lamellar cuirass with black lacquer bands and a red stone; spiked pauldrons; vambraces
    ell(tor, [0, cy, -0.005], [0.172 * k, 0.17 * k, 0.122 * k], (x, y, z) => {
      const row = Math.floor(y / 3), col = Math.floor((x + (row & 1) * 1.5) / 3);
      return row % 4 === 0 ? 0x141216 : (hash3(col, row, 1) < 0.15 ? 0xa8701c : (g0(x, y, z) as number));
    }, { fl: VF.METAL, keep: (_lx, ly) => ly > -0.95 });
    const gz = fz(tor, 0, cy, 0.17);
    ell(tor, [0, cy, gz], [0.045, 0.055, 0.018], g0, { fl: VF.METAL });
    ell(tor, [0, cy, gz + 0.012], [0.03, 0.04, 0.016], 0xc81a14, { fl: VF.EMISSIVE });
    for (let i = 3; i >= 0; i--) {
      // overlapping domed lames, each a shell with a black-lacquered rim and a raised gold edge
      const c: M3 = [J.sh[0] + 0.02 + i * 0.028, sy + 0.045 - i * 0.06, -0.01];
      const r: M3 = [0.15 - i * 0.012, 0.085, 0.165 - i * 0.012];
      ell(arm, c, r, (x, y, z) => {
        const ly = ((y + 0.5) * VS - c[1]) / r[1];
        return ly < -0.05 ? 0x141216 : ly < 0.08 ? 0xa8701c : (g0(x, y, z) as number);
      }, { rot: [0, 0, -0.35 - i * 0.08], keep: (lx, ly, lz) => ly > -0.25 && lx * lx + ly * ly + lz * lz > 0.62 });
    }
    arm.m.forEach((x, y, z, c, f) => { if (c !== 0x141216 && (x + 0.5) * VS > J.sh[0] - 0.02 && (y + 0.5) * VS > sy - 0.25) arm.m.set(x, y, z, c, f | VF.METAL); });
    for (let i = 0; i < 4; i++) {
      const a = -0.5 + i * 0.4;
      const b0: M3 = [J.sh[0] + 0.05, sy + 0.08 - i * 0.012, Math.sin(a) * 0.1];
      cap(arm, b0, A3(b0, [0.1, 0.1 - i * 0.015, Math.sin(a) * 0.06]), 0.024, 0.004, g0, VF.METAL); // spikes
    }
    cap(fore, L3(J.el, J.wr, 0.3), L3(J.el, J.wr, 0.85), 0.06, 0.05, (x, y, z) => ((y % 7) < 1 ? 0x141216 : (g0(x, y, z) as number)), VF.METAL);
    ring(arm, L3(J.sh, J.el, 0.6), 0.055, 0.055, 0.05, VS * 2, g0, { fl: VF.METAL });
  }
  fist(fore, J.hand, 1, k, furC, { claw: 0x1a1214 });
  // pelvis: trousers, gun belt, holsters; form 1 a wanted poster and skull charms, form 2 armoured strips
  ell(pel, [0, J.hip[1] + 0.06, 0], [0.16 * k, 0.12 * k, 0.11 * k], black);
  const by = J.hip[1] + 0.11;
  ring(pel, [0, by, -0.01], 0.172 * k, 0.122 * k, 0.05 * k, VS * 2, lea, { tilt: 0.01 });
  const bk: M3 = [0, by, fz(pel, 0, by, 0.2) - 0.01];
  pel.rbox(A3(bk, [-0.05, -0.035, -0.01]), A3(bk, [0.05, 0.035, 0.012]), 0.01, g0, VF.METAL);
  ell(pel, A3(bk, [0, 0, 0.016]), [0.02, 0.02, 0.006], form === 2 ? 0xc81a14 : 0x141216, { fl: form === 2 ? VF.EMISSIVE : VF.METAL });
  for (const sx of [1, -1]) {
    const top: M3 = [sx * 0.21 * k, by - 0.01, 0.02 * k], bot: M3 = [sx * 0.235 * k, by - 0.3 * k, 0.06 * k];
    tube(pel, [top, L3(top, bot, 0.5), bot], (t) => (0.042 - t * 0.02) * k, lea2);
    for (let t = 0; t <= 1; t += 0.05) pel.dot(A3(L3(top, bot, t), [sx * 0.008 * k, 0, 0.04 * k - t * 0.018 * k]), 0xc8a878);
  }
  if (form === 1) {
    // a folded wanted poster tucked in the belt: aged paper with printed rows, torn corner
    const paper = linen({ seed: 9, tone: 0xe2d2a8, stains: 0.5, heavy: true });
    const pz0 = fz(pel, 0.13, by, 0.2);
    for (let y = by - 0.1; y < by + 0.06; y += VS * 0.9)
      for (let x = 0.07; x < 0.2; x += VS * 0.9) {
        if (y > by + 0.03 && x > 0.17) continue;
        const ii = pel.i(x), jj = pel.i(y), kk = pel.i(pz0 - (x - 0.07) * 0.25 - Math.max(0, by - 0.03 - y) * 0.15);
        const row = Math.floor((by + 0.05 - y) / (VS * 2));
        const ink = row > 0 && row % 2 === 0 && x > 0.085 && x < 0.19 - (row % 3) * 0.02;
        pel.m.set(ii, jj, kk, ink ? 0x3a2a1c : (paper(ii, jj, kk) as number));
        pel.m.set(ii, jj, kk - 1, paper(ii, jj, kk - 1) as number);
      }
    for (const x of [-0.12, -0.07]) {
      const c: M3 = [x, by - 0.07, fz(pel, x, by - 0.07, 0.2) + 0.012];
      ell(pel, c, [0.022, 0.024, 0.02], 0xe8d8b4);
      for (const sx of [1, -1]) ell(pel, A3(c, [sx * 0.009, 0.004, 0.016]), [0.006, 0.007, 0.005], 0x241a14);
      ell(pel, A3(c, [0, -0.018, 0.012]), [0.012, 0.005, 0.006], 0xd0c09c);
      pel.line(A3(c, [0, 0.025, 0]), [x, by - 0.02, c[2] - 0.01], 0x6a5040);
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const a = -1.1 + i * 0.275;
      const p: M3 = [Math.sin(a) * 0.2 * k, by - 0.05, Math.cos(a) * 0.15 * k];
      cap(pel, p, A3(p, [Math.sin(a) * 0.04, -0.26, Math.cos(a) * 0.04]), 0.035, 0.03, (x, y, z) => ((y % 6) < 1 ? 0x141216 : (g0(x, y, z) as number)), VF.METAL);
    }
  }
  // legs: trousers, tall boots with gold spurs (form 2 adds greaves)
  sleeve(th, J.hip, J.kn, 0.094 * k, 0.068 * k, black, { folds: 3, amp: 0.08, seed: 7 });
  const bootC = inkM([0x141010, 0x1c1614, 0x261e1a], 6);
  boot(shn, J, k, bootC, 0x3a2a20, 0x0e0a08, { spur: g0, top: J.kn[1] - 0.02 });
  sleeve(shn, J.kn, L3(J.kn, J.an, 0.15), 0.07 * k, 0.066 * k, black, { folds: 2, amp: 0.06 });
  if (form === 2) cap(shn, A3(L3(J.kn, J.an, 0.1), [0, 0, 0.05]), A3(L3(J.kn, J.an, 0.7), [0, 0, 0.05]), 0.05, 0.04, (x, y, z) => ((y % 8) < 1 ? 0x141216 : (g0(x, y, z) as number)), VF.METAL);
  // guns
  const gun = rb.pm('gun_l', 'fore_l', J.hand);
  const muzzle = revolver(gun, J.hand, 1.75, form === 2 ? GOLD(11) : steelM(5, 1), form === 2 ? 0x6e4610 : 0x2e3036, form === 2 ? 0x141216 : 0xe8dcc0, form === 2 ? 0xc81a14 : 0xd49a2a, 0.46);
  if (form === 1) {
    const hat = rb.pm('hat', 'head', [0, 2.4, 0]);
    const brimY = J.neck[1] + 0.47;
    westernHat(hat, [0, brimY, -0.04], { rx: 0.55, rz: 0.52, crown: [0.2, 0.25], ch: 0.26, curl: 0.12, felt: inkM([0x100e10, 0x181618, 0x201d20], 7), band: 0xa8261a, bandH: 0.05, bind: 0x201d20, holes: [[0.13, brimY + 0.1, -0.15], [-0.13, brimY + 0.1, -0.15]] });
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      concho(hat, [Math.sin(a) * 0.205, brimY + 0.03, -0.04 + Math.cos(a) * 0.255], 0.016, [Math.sin(a), 0, Math.cos(a)], g0);
    }
  }
  rb.mirrorLR();
  const hr: M3 = [-J.hand[0], J.hand[1], J.hand[2]];
  rb.sockM('hand_l', 'fore_l', J.hand);
  rb.sockM('hand_r', 'fore_r', hr);
  rb.sockM('gun_l_muzzle', 'gun_l', muzzle);
  rb.sockM('gun_r_muzzle', 'gun_r', [-muzzle[0], muzzle[1], muzzle[2]]);
  rb.sockM('head_top', 'head', P(0, 1.35, -0.0));
  rb.sockM('back', 'torso', [0, cy, -0.2]);
  rb.sockM('shoulder_l', 'torso', [J.sh[0], sy + 0.09, -0.01]);
  rb.sockM('shoulder_r', 'torso', [-J.sh[0], sy + 0.09, -0.01]);
  rb.sockM('hip_r', 'pelvis', [-0.3, J.hip[1] + 0.05, 0.02]);
  rb.sockM('chest', 'torso', [0, cy, 0.19]);
  rb.sockM('eye_l', 'head', eyeC);
  rb.sockM('eye_r', 'head', [-eyeC[0], eyeC[1], eyeC[2]]);
  rb.sockM('mouth', 'jaw', P(0, 0.17, 0.62));
  rb.sockM('cape_anchor', 'torso', [0, sy + 0.08, -0.2]);
  const spec = rb.build(figMetaHD(J, {
    kind: 'sethos', form, boss: true, height: 3.15, radius: 0.51, headY: eyeC[1], eye: eyeC, brow: browC, jaw: [0, 2.0, -0.02],
    defaultExpression: 'smug', cloth: { cape: form === 1 ? [0xa8261a, 0x5a0e0a, 0x2a2e3a] : [0x3a3e48, 0x1a1c22, 0xa8261a] },
  }));
  wearAll(spec, { ...WEAR_ENEMY, dust: 0.1, seed: 80 + form }, Math.round(0.16 / VS));
  return spec;
}
void pick;
