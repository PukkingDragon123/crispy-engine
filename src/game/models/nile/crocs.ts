// The Nile's crocodiles (STYLE v3 realistic creatures) and their nest.
//  - lurker (3.6 m): olive-bronze armour of keeled osteoderms, dark crossbands
//    down the tail, a cream belly of square scales, raised eye orbits with
//    green-gold slit eyes, a nostril mound, an uneven fence of conical teeth (the
//    fourth lower tooth shows outside the closed jaws)
//  - death roller (4.2 m): darker and muddy, pale old scars, a broken tooth and a
//    Queen's arrowhead still lodged in the neck armour
//  - war croc (4.6 m): near-black hide under bronze lamellar barding with gold
//    rivets and lapis edging, a bronze chamfron with a gold uraeus, bronze caps on
//    the tail crest, leather girth straps and a cedar howdah for its rider
//  - hatchling (0.5 m): big head and eyes, short snout, bright yellow with black bands
// Rig: body (root, the trunk) -> neck -> head -> jaw; eye_l / eye_r on the head;
// tail1..tail5 chain; limb_fl -> lower_fl -> foot_fl (fr / bl / br). Faces +Z,
// LEFT = +X, origin on the ground under the trunk (rest pose: the belly sprawl).
// meta: height, radius, length, kind 'croc', spine (tail pivots, m), saddle (war).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, M3, mix, mulRGB, hash3, noise, ell, cap, tube, paint, realFinish, lumpy, hollow, VF } from '../enemies/real/rk';
import { curve } from './fish';
import { NILE } from './kit';

export type CrocKind = 'lurker' | 'roller' | 'war' | 'hatch';

interface Sec {
  w: number;
  hu: number;
  hl: number;
  yc: number;
  p: number;
}
/** loft a body along z: an ellipse-ish section (p = squareness) with separate upper and lower half-heights */
function loft(s: Sc, z0: number, z1: number, sec: (z: number) => Sec | null, col: (x: number, y: number, z: number, u: number, v: number, i: number, j: number, k: number) => number | null) {
  const vs = s.vs;
  for (let k = s.i(Math.min(z0, z1)); k <= s.i(Math.max(z0, z1) - 1e-6); k++) {
    const z = (k + 0.5) * vs;
    const S = sec(z);
    if (!S || S.w < vs * 0.4) continue;
    for (let j = s.i(S.yc - S.hl) - 1; j <= s.i(S.yc + S.hu) + 1; j++) {
      const y = (j + 0.5) * vs;
      const v = y >= S.yc ? (y - S.yc) / S.hu : (y - S.yc) / S.hl;
      if (Math.abs(v) > 1) continue;
      const ww = Math.max(vs * 0.5, S.w * Math.pow(Math.max(0, 1 - Math.abs(v) ** 2), 1 / S.p));
      for (let i = s.i(-ww) - 1; i <= s.i(ww); i++) {
        const x = (i + 0.5) * vs;
        if (Math.abs(x) > ww) continue;
        const c = col(x, y, z, x / ww, v, i, j, k);
        if (c !== null) s.m.set(i, j, k, c);
      }
    }
  }
}

/** a slit-pupilled reptile eye: a domed ball, gold-green iris with dark flecks, vertical pupil, a catch-light */
function reptileEye(rb: RBm, name: string, parent: string, c: M3, r: number, side: number, iris: number) {
  const s = rb.pm(name, parent, c);
  const vs = rb.voxelSize;
  const R = Math.max(vs * 1.3, r);
  const n: M3 = [side * 0.62, 0.62, 0.48];
  const nl = Math.hypot(n[0], n[1], n[2]);
  n[0] /= nl;
  n[1] /= nl;
  n[2] /= nl;
  let best = -1e9, bi = 0, bj = 0, bk = 0;
  ell(s, c, [R, R * 0.9, R], (i, j, k) => {
    const px = (i + 0.5) * vs - c[0], py = (j + 0.5) * vs - c[1], pz = (k + 0.5) * vs - c[2];
    const pl = Math.hypot(px, py, pz) || 1;
    const dot = (px * n[0] + py * n[1] + pz * n[2]) / pl;
    if (dot > 0.3 && dot + py / R * 0.4 > best) {
      best = dot + py / R * 0.4;
      bi = i;
      bj = j;
      bk = k;
    }
    if (dot < 0.2) return 0x1a1a10;
    // the slit runs vertically across the iris (in the eye's own frame: |side offset| small)
    const sideOff = Math.abs(px * n[2] - pz * n[0]) / R;
    if (sideOff < 0.16 && dot > 0.55) return 0x050505;
    const fl = hash3(i, j, k) > 0.8 ? 0.75 : 1;
    return mulRGB(mix(iris, mulRGB(iris, 0.6), 1 - dot), fl);
  });
  s.m.set(bi, bj, bk, 0xfffaf0, VF.EMISSIVE);
  return s;
}

export function crocRig(kind: CrocKind = 'lurker', o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  const A = !!o.alpha;
  const juv = kind === 'hatch';
  const K = (kind === 'roller' ? 1.16 : kind === 'war' ? 1.28 : juv ? 0.14 : 1) * (A ? 1.12 : 1);
  const VS = juv ? 1 / 110 : kind === 'lurker' ? 1 / 56 : 1 / 50;
  const name = `nile_${kind === 'hatch' ? 'hatchling' : kind === 'war' ? 'war_croc' : kind === 'roller' ? 'croc_roller' : 'croc'}${A ? '_alpha' : o.variant ? '_v' + o.variant : ''}`;
  const rb = new RBm(name, VS);
  const k = (m: number) => m * K;
  // juveniles: a bigger head on a shorter body, big eyes, a short snout
  const HK = juv ? 1.32 : 1;
  const hk = (m: number) => m * K * HK;
  const seed = (kind.length * 13 + (o.variant ?? 0) * 7) | 0;
  // ---------------------------------------------------------------- palette
  const pal =
    kind === 'war' ? { back: 0x2c3222, dark: 0x1a1e14, side: 0x4a4e34, spot: 0x14160e, belly: 0xb8b08a, band: 0x181c10 }
    : kind === 'roller' ? { back: 0x3e4232, dark: 0x2a2e22, side: 0x6a6a4a, spot: 0x22241a, belly: 0xc8bc94, band: 0x24281c }
    : juv ? { back: 0x7a7a32, dark: 0x4a4a1e, side: 0xa8a048, spot: 0x1e2010, belly: 0xf0e8c0, band: 0x16180c }
    : o.variant === 1 ? { back: 0x55583a, dark: 0x3a3c26, side: 0x8e8a52, spot: 0x2a2c1a, belly: 0xd8cc9a, band: 0x2e3220 }
    : { back: 0x4a5230, dark: 0x343a22, side: 0x8a8a4a, spot: 0x262a18, belly: 0xd8cc9a, band: 0x2a2e1c };
  if (A) {
    pal.back = mulRGB(pal.back, 0.82);
    pal.side = mulRGB(pal.side, 0.85);
  }
  const mouthC = 0xd8c080, gum = 0xc8987a, tooth = 0xeee4ca, toothB = 0xd6caa8;
  const mud = 0x6a5236;
  /** the hide: banded top, spotted flanks, belly scale grid; (u, v) across the section */
  const hide = (x: number, y: number, z: number, u: number, v: number, i: number, j: number, kk: number, bandStep = 0.2) => {
    const n = noise.n3(x * 7 / K + seed, y * 7 / K, z * 6 / K);
    let c = v > 0.35 ? (n > 0.3 ? pal.dark : pal.back) : v > -0.3 ? mix(pal.side, pal.back, Math.max(0, v + 0.3) / 0.65) : pal.belly;
    // crossbands over the back and tail
    const bz = (((z / k(bandStep)) % 1) + 1) % 1;
    if (v > -0.25 && bz < 0.32 && noise.n3(z * 3 / K, seed, 1) > -0.35) c = mix(c, pal.band, juv ? 0.85 : 0.6);
    // spots on the flanks
    if (v > -0.3 && v < 0.5 && noise.n3(x * 22 / K, y * 22 / K, z * 18 / K) > 0.48) c = mix(c, pal.spot, 0.8);
    // belly: a grid of square scales
    if (v < -0.3) {
      const gx = (((x / k(0.045)) % 1) + 1) % 1, gz = (((z / k(0.045)) % 1) + 1) % 1;
      if (gx < 0.18 || gz < 0.18) c = mix(c, 0x6a6a3a, 0.35);
    }
    if (kind === 'roller' && v > -0.5 && v < 0.3 && noise.n3(x * 4 / K + 9, y * 4 / K, z * 4 / K) > 0.38) c = mix(c, mud, 0.7);
    if (hash3(i, j, kk) > 0.97) c = mulRGB(c, 1.12);
    return c;
  };

  // ---------------------------------------------------------------- the trunk (root)
  const zP = k(-0.6), zS = juv ? k(0.5) : k(0.62);
  const trunkSec = (z: number): Sec | null => {
    const t = (z - zP) / (zS - zP);
    if (t < -0.02 || t > 1.02) return null;
    const w = k(0.24 + Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * 0.075 + (t > 0.85 ? -0.02 : 0));
    return { w, hu: k(0.15), hl: k(0.16 + Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * 0.02), yc: k(0.21), p: 2.8 };
  };
  const body = rb.pm('body', undefined, [0, k(0.21), 0]);
  loft(body, zP - k(0.02), zS + k(0.03), trunkSec, (x, y, z, u, v, i, j, kk) => hide(x, y, z, u, v, i, j, kk));
  // ---------------------------------------------------------------- the neck
  const zN1 = zS + (juv ? k(0.2) : k(0.32));
  const neck = rb.pm('neck', 'body', [0, k(0.21), zS - k(0.04)]);
  loft(neck, zS - k(0.06), zN1 + k(0.03), (z) => {
    const t = (z - zS) / (zN1 - zS);
    return { w: k(0.25 - t * 0.06), hu: k(0.125 - t * 0.01), hl: k(0.13 - t * 0.02), yc: k(0.21 - t * 0.005), p: 2.6 };
  }, (x, y, z, u, v, i, j, kk) => hide(x, y, z, u, v, i, j, kk));
  // ---------------------------------------------------------------- the head: skull table, raised orbits, a long tapering snout
  const zH0 = zN1 - k(0.03), HL = juv ? 0.48 : 0.68; // head length (in k units, before HK)
  const zTip = zH0 + hk(HL);
  const head = rb.pm('head', 'neck', [0, k(0.2), zH0]);
  const lip = (z: number) => k(0.165) + 0 * z;
  const headW = curve([[0, 0.205], [0.12, 0.19], [0.25, 0.155], [0.5, 0.11], [0.75, 0.078], [0.9, 0.07], [0.95, 0.078], [1, 0.05]]);
  const headTop = curve([[0, 0.31], [0.15, 0.32], [0.28, 0.29], [0.45, 0.262], [0.75, 0.245], [0.92, 0.232], [1, 0.2]]);
  const hT = (z: number) => (z - zH0) / (zTip - zH0);
  loft(head, zH0 - k(0.02), zTip, (z) => {
    const t = Math.max(0, Math.min(1, hT(z)));
    const top = k(0.165) + (hk(headTop(t)) - hk(0.165));
    const yl = lip(z);
    return { w: hk(headW(t) * (juv ? 1.08 : 1)), hu: Math.max(k(0.03), top - yl), hl: k(0.012), yc: yl, p: 3.2 };
  }, (x, y, z, u, v, i, j, kk) => {
    const t = hT(z);
    let c = hide(x, y, z, u, v, i, j, kk, 0.12);
    if (v > 0.2) c = noise.n3(x * 30 / K, y * 30 / K, z * 30 / K) > 0.25 ? pal.dark : pal.back;
    // integumentary sense organs: tiny dark pits on the snout
    if (t > 0.35 && hash3(i, j, kk) > 0.94) c = mulRGB(c, 0.7);
    // the lip line and the pale lower lip of the upper jaw
    if (v < -0.2) c = mix(pal.side, pal.belly, 0.4);
    return c;
  });
  // raised eye orbits and the rugose skull table behind them
  const zE = zH0 + hk(juv ? 0.1 : 0.12);
  const eyeX = hk(juv ? 0.085 : 0.078), eyeY = k(0.165) + hk(0.168);
  for (const sd of [1, -1]) {
    ell(head, [sd * eyeX, eyeY - hk(0.01), zE], [hk(0.045), hk(0.035), hk(0.05)], pal.back);
    ell(head, [sd * eyeX, eyeY + hk(0.012), zE - hk(0.045)], [hk(0.03), hk(0.012), hk(0.03)], pal.dark); // the palpebral plate
  }
  for (let n = 0; n < 6; n++) ell(head, [(n % 2 ? 1 : -1) * hk(0.04 + (n >> 1) * 0.02), k(0.165) + hk(0.15), zH0 + hk(0.01 + (n >> 1) * 0.03)], [hk(0.018), hk(0.01), hk(0.016)], pal.dark);
  // the nostril mound on the snout tip
  ell(head, [0, k(0.165) + hk(0.07), zTip - hk(0.045)], [hk(0.04), hk(0.025), hk(0.035)], pal.back);
  for (const sd of [1, -1]) head.dot([sd * hk(0.013), k(0.165) + hk(0.092), zTip - hk(0.04)], 0x080806);
  if (juv) head.dot([0, k(0.165) + hk(0.065), zTip - VS], 0xf8f4e8); // egg tooth
  // ---------------------------------------------------------------- the jaw (hinge far back)
  const zJ0 = zH0 - hk(0.06);
  const jaw = rb.pm('jaw', 'head', [0, k(0.16), zH0 + hk(0.02)]);
  loft(jaw, zJ0, zTip - hk(0.008), (z) => {
    const t = Math.max(0, Math.min(1, hT(z)));
    const w = hk(headW(t) * 0.93 * (juv ? 1.08 : 1));
    const h = hk(t < 0.15 ? 0.06 : 0.05 - t * 0.025);
    return { w, hu: k(0.01), hl: h, yc: k(0.158), p: 2.6 };
  }, (x, y, z, u, v, i, j, kk) => {
    if (v > 0.2 && Math.abs(u) < 0.82) return hT(z) < 0.2 ? 0xb8a060 : mouthC; // the pale mouth floor
    if (v < -0.4) return pal.belly;
    return hide(x, y, z, u, v, i, j, kk, 0.12);
  });
  // ---------------------------------------------------------------- teeth: an uneven fence, upper teeth outside the lower jaw
  const tz0 = zH0 + hk(0.1);
  let n = 0;
  for (let z = tz0; z < zTip - hk(0.02); z += hk(0.042)) {
    const t = hT(z);
    const w = hk(headW(t) * (juv ? 1.08 : 1));
    const big = n === 3 || n === 9 || n === 10;
    if (!(kind === 'roller' && n === 6)) for (const sd of [1, -1]) cap(head, [sd * (w - VS * 0.6), lip(z) + VS * 0.2, z], [sd * (w - VS * 0.2), lip(z) - hk(big ? 0.05 : 0.032), z + hk(0.004)], VS * (juv ? 0.6 : 1.1), VS * 0.4, n % 2 ? toothB : tooth);
    // lower teeth (the fourth sticks up outside the upper jaw into its notch)
    const wj = hk(headW(t) * 0.93 * (juv ? 1.08 : 1));
    const fourth = n === 1;
    for (const sd of [1, -1]) cap(jaw, [sd * (wj - VS * (fourth ? 0.1 : 0.9)), k(0.162), z + hk(0.02)], [sd * (wj + (fourth ? VS * 0.6 : -VS * 0.5)), k(0.162) + hk(fourth ? 0.055 : 0.028), z + hk(0.022)], VS * (juv ? 0.6 : 1), VS * 0.35, n % 2 ? tooth : toothB);
    n++;
  }
  for (let z = zH0 + hk(0.08); z < zTip - hk(0.03); z += VS) jaw.dot([0, k(0.168), z], gum); // the tongue pad
  for (const sd of [1, -1]) reptileEye(rb, sd > 0 ? 'eye_l' : 'eye_r', 'head', [sd * eyeX, eyeY, zE + hk(0.008)], hk(juv ? 0.034 : 0.027), sd, juv ? 0xd8b830 : kind === 'war' ? 0xd8701a : A ? 0xe0a020 : 0xb8a040);

  // ---------------------------------------------------------------- dorsal armour: rows of keeled osteoderms
  const scute = (s: Sc, x: number, y: number, z: number, r: number, col: number, keel = 1) => {
    ell(s, [x, y, z], [r * 0.9, r * 0.5, r], col);
    if (keel) s.line([x, y + r * 0.45, z - r * 0.8], [x, y + r * 0.62, z + r * 0.4], mulRGB(col, 0.82));
  };
  const topY = (S: Sec) => S.yc + S.hu;
  for (let z = zP + k(0.05); z < zS; z += k(0.075)) {
    const S = trunkSec(z)!;
    const cols = 6;
    for (let c = 0; c < cols; c++) {
      const u = (c - (cols - 1) / 2) / ((cols - 1) / 2);
      const x = u * S.w * 0.72;
      const y = topY(S) - Math.abs(u) ** 2 * k(0.05) - VS * 0.6;
      scute(body, x, y, z, k(0.03), Math.abs(u) > 0.7 ? pal.back : pal.dark);
    }
  }
  // the nuchal shield: four big plates and two behind
  for (const [x, z, r] of [[0.06, 0.12, 0.045], [-0.06, 0.12, 0.045], [0.07, 0.2, 0.04], [-0.07, 0.2, 0.04], [0.035, 0.03, 0.03], [-0.035, 0.03, 0.03]] as M3[]) scute(neck, k(x), k(0.21) + k(0.12), zS + k(z), k(r), pal.dark);
  // flanks: rows of small rounded tubercles
  for (let z = zP; z < zS; z += k(0.06))
    for (const sd of [1, -1]) {
      const S = trunkSec(z)!;
      for (const v of [0.25, 0.05]) ell(body, [sd * S.w * Math.sqrt(1 - v * v) * 0.98, S.yc + v * S.hu, z + (v > 0.1 ? k(0.03) : 0)], [k(0.016), k(0.014), k(0.018)], pal.side);
    }
  if (!juv) lumpy(body.m, 3, 1, seed, 0.4);

  // ---------------------------------------------------------------- the tail: five compressed segments, a double crest that merges
  const tp: M3[] = [[0, k(0.21), zP + k(0.03)], [0, k(0.2), zP - k(0.33)], [0, k(0.19), zP - k(0.66)], [0, k(0.18), zP - k(0.98)], [0, k(0.17), zP - k(1.26)], [0, k(0.16), zP - (juv ? k(1.36) : k(1.5))]];
  const tw = [0.22, 0.17, 0.12, 0.08, 0.045, 0.018], th = [0.15, 0.13, 0.11, 0.085, 0.06, 0.035];
  let parent = 'body';
  for (let s = 0; s < 5; s++) {
    const seg = rb.pm('tail' + (s + 1), parent, tp[s]);
    const za = tp[s][2], zb = tp[s + 1][2];
    loft(seg, zb - (s === 4 ? 0 : VS * 2), za + VS * 2, (z) => {
      const t = (za - z) / (za - zb);
      const w = k(tw[s] + (tw[s + 1] - tw[s]) * t), h = k(th[s] + (th[s + 1] - th[s]) * t);
      return { w, hu: h, hl: h * 0.95, yc: tp[s][1] + (tp[s + 1][1] - tp[s][1]) * t, p: 2.2 };
    }, (x, y, z, u, v, i, j, kk) => {
      let c = hide(x, y, z, u, v, i, j, kk, 0.16);
      // transverse rings of square scales
      const rz = (((z / k(0.05)) % 1) + 1) % 1;
      if (rz < 0.16) c = mulRGB(c, 0.85);
      return c;
    });
    // the crest: two rows of upright keels, one row on the last two segments
    for (let z = za - k(0.02); z > zb; z -= k(0.06)) {
      const t = (za - z) / (za - zb);
      const h = k(th[s] + (th[s + 1] - th[s]) * t);
      const yTop = tp[s][1] + (tp[s + 1][1] - tp[s][1]) * t + h;
      const xs = s < 3 ? [k(0.045 - s * 0.012), -k(0.045 - s * 0.012)] : [0];
      const cr = k(0.05 - s * 0.007);
      for (const x of xs) cap(seg, [x, yTop - VS, z + cr * 0.3], [x * 1.1, yTop + cr, z - cr * 0.15], k(0.022 - s * 0.003), VS * 0.5, kind === 'war' && s < 3 ? NILE.bronze[0] : pal.dark);
    }
    parent = 'tail' + (s + 1);
  }

  // ---------------------------------------------------------------- legs: short sprawling forelimbs, big webbed hind feet
  const legK = juv ? 1.15 : 1;
  const lk = (m: number) => k(m) * legK;
  for (const sd of [1, -1]) {
    for (const front of [true, false]) {
      const sfx = (front ? 'f' : 'b') + (sd > 0 ? 'l' : 'r');
      const sh: M3 = front ? [sd * k(0.22), k(0.18), zS - k(0.12)] : [sd * k(0.2), k(0.17), zP + k(0.12)];
      const el: M3 = front ? [sd * (k(0.22) + lk(0.2)), k(0.12), sh[2] + lk(0.03)] : [sd * (k(0.2) + lk(0.25)), k(0.15), sh[2] + lk(0.06)];
      const wr: M3 = front ? [sd * (k(0.22) + lk(0.24)), k(0.035), sh[2] + lk(0.08)] : [sd * (k(0.2) + lk(0.3)), k(0.04), sh[2] - lk(0.07)];
      const up = rb.pm('limb_' + sfx, 'body', sh);
      tube(up, [sh, [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 + k(0.01), (sh[2] + el[2]) / 2], el], (t) => lk(front ? 0.06 : 0.085) * (1 - t * 0.3), (x, y, z) => (y > el[1] + k(0.02) ? pal.back : pal.side));
      const lo = rb.pm('lower_' + sfx, 'limb_' + sfx, el);
      tube(lo, [el, wr], (t) => lk(front ? 0.042 : 0.055) * (1 - t * 0.25), (x, y, z) => (hash3(x, y, z) > 0.8 ? pal.back : pal.side));
      const ft = rb.pm('foot_' + sfx, 'lower_' + sfx, wr);
      // the foot: a pad flat on the ground, fingers fanning out; hind feet webbed
      const nT = front ? 5 : 4;
      ell(ft, [wr[0] + sd * lk(0.015), lk(0.022), wr[2] + (front ? lk(0.02) : -lk(0.01))], [lk(0.04), lk(0.02), lk(0.045)], pal.side);
      for (let f = 0; f < nT; f++) {
        const a = (f / (nT - 1) - 0.5) * (front ? 1.7 : 1.3) + (front ? 0.15 : -0.35) * sd;
        const L = lk(front ? 0.075 : 0.11) * (f === 0 || f === nT - 1 ? 0.75 : 1);
        const dx = Math.sin(a) * sd, dz = Math.cos(a) * (front ? 1 : -0.4) + (front ? 0 : 0.6);
        const dl = Math.hypot(dx, dz) || 1;
        const b0: M3 = [wr[0] + sd * lk(0.02), lk(0.016), wr[2]];
        const b1: M3 = [b0[0] + (dx / dl) * L, lk(0.01), b0[2] + (dz / dl) * L];
        cap(ft, b0, b1, lk(0.016), lk(0.009), pal.side);
        if (f < 3 || front) ft.dot([b1[0] + (dx / dl) * VS, VS * 0.5, b1[2] + (dz / dl) * VS], 0x1a1610); // claw
        if (!front && f < nT - 1) {
          const a2 = ((f + 0.5) / (nT - 1) - 0.5) * 1.3 - 0.35 * sd;
          const dx2 = Math.sin(a2) * sd, dz2 = Math.cos(a2) * -0.4 + 0.6;
          const d2 = Math.hypot(dx2, dz2) || 1;
          cap(ft, b0, [b0[0] + (dx2 / d2) * L * 0.6, lk(0.008), b0[2] + (dz2 / d2) * L * 0.6], lk(0.012), lk(0.006), mix(pal.side, pal.belly, 0.3)); // web
        }
      }
    }
  }

  // ---------------------------------------------------------------- variant dressing
  if (kind === 'roller') {
    // pale old scars across the back and the snout, an arrowhead in the neck plates
    paint(body, (x, y, z) => Math.abs((z - k(0.1)) - (x - k(0.05)) * 1.6 + Math.sin(z * 90) * VS) < VS * 0.8 && y > k(0.3) && x > k(0.0) && x < k(0.16), 0xb8ac8c);
    paint(body, (x, y, z) => Math.abs((z - k(0.14)) - (x - k(0.08)) * 1.5) < VS * 0.7 && y > k(0.3) && x > k(0.04) && x < k(0.15), 0xa89c7c);
    paint(body, (x, y, z) => Math.abs((z + k(0.3)) + (x + k(0.02)) * 2.1) < VS * 0.8 && y > k(0.28) && x < k(0.02) && x > -k(0.14), 0xb0a484);
    paint(head, (x, y, z) => Math.abs((z - zH0 - hk(0.4)) - x * 1.4) < VS * 0.7 && y > k(0.22), 0xc0b494);
    cap(neck, [k(0.08), k(0.33), zS + k(0.16)], [k(0.13), k(0.52), zS + k(0.08)], k(0.012), k(0.012), 0x6a4a2a);
    ell(neck, [k(0.08), k(0.335), zS + k(0.165)], [k(0.025), k(0.01), k(0.035)], NILE.darkBronze[0], { fl: VF.METAL });
    for (let i = 0; i < 4; i++) neck.dot([k(0.13) + i * VS * 0.5, k(0.52) + i * VS * 0.7, zS + k(0.08) - i * VS], i % 2 ? 0xd8d0c0 : 0x8a2a1a); // fletching
  }
  if (kind === 'war') {
    // bronze lamellar barding over the back: overlapping plates, gold rivets, lapis edging
    for (let z = zP + k(0.05); z < zS + k(0.02); z += k(0.08)) {
      const S = trunkSec(z)!;
      for (let c = -4; c <= 4; c++) {
        const u = c / 4.6;
        const x = u * S.w * 0.98;
        const y = topY(S) - Math.abs(u) ** 1.6 * k(0.14) + VS;
        const edge = Math.abs(c) === 4;
        const pl = edge ? NILE.lapis : NILE.bronze[Math.abs(c + Math.round(z * 37)) % 2];
        ell(body, [x, y, z], [k(0.05), k(0.012), k(0.052)], pl, { fl: edge ? VF.SOLID : VF.METAL });
        body.dot([x, y + k(0.012), z + k(0.03)], NILE.gold[0], VF.METAL);
      }
    }
    // girth straps with gold buckles
    for (const z of [zS - k(0.2), zP + k(0.25)]) {
      const S = trunkSec(z)!;
      for (let a = 0; a <= 40; a++) {
        const th = (a / 40) * Math.PI * 2;
        const x = Math.cos(th) * (S.w + VS), y = S.yc + Math.sin(th) * (Math.sin(th) > 0 ? S.hu : S.hl) + (Math.sin(th) > 0 ? VS : -VS);
        for (let dz = -1; dz <= 1; dz++) body.dot([x, y, z + dz * VS], dz === 0 ? 0x5a3418 : 0x3e2410);
      }
      body.dot([S.w + VS * 1.5, S.yc, z], NILE.gold[0], VF.METAL);
    }
    // the howdah: a cedar platform with gilded rail posts and a lapis cloth
    const sY = k(0.21) + k(0.15) + k(0.05);
    const hw = k(0.24), hl = k(0.3);
    for (let x = -hw; x <= hw; x += VS) for (let z = -hl; z <= hl; z += VS) {
      const edge = Math.abs(x) > hw - VS * 1.5 || Math.abs(z) > hl - VS * 1.5;
      body.dot([x, sY, z], edge ? NILE.gold[0] : (((x + z) / VS) | 0) % 5 === 0 ? NILE.woodDark : NILE.wood, edge ? VF.METAL : VF.SOLID);
      if (!edge && Math.abs(x) < hw * 0.8 && Math.abs(z) < hl * 0.8) body.dot([x, sY + VS, z], ((((z / VS) | 0) >> 1) & 1) ? NILE.lapis : NILE.lapisHi);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cap(body, [sx * hw, sY, sz * hl], [sx * hw, sY + k(0.2), sz * hl], k(0.018), k(0.014), NILE.gold[0], VF.METAL);
      ell(body, [sx * hw, sY + k(0.21), sz * hl], [k(0.025), k(0.02), k(0.025)], NILE.carnelian);
    }
    for (const sx of [-1, 1]) for (let z = -hl; z <= hl; z += VS) body.dot([sx * hw, sY + k(0.16), z], NILE.gold[1], VF.METAL);
    // the chamfron: a bronze plate down the snout with a gold uraeus crest
    const hTopAt = (z: number) => k(0.165) + (hk(headTop(Math.max(0, Math.min(1, hT(z))))) - hk(0.165));
    for (let z = zE + hk(0.04); z < zTip - hk(0.08); z += VS)
      for (let x = -hk(0.05); x <= hk(0.05); x += VS) head.dot([x, hTopAt(z) + VS * 0.6, z], Math.abs(x) > hk(0.04) ? NILE.gold[0] : NILE.bronze[(((z / VS) | 0) >> 2) & 1], VF.METAL);
    tube(head, [[0, hTopAt(zE + hk(0.05)) + VS, zE + hk(0.05)], [0, hTopAt(zE + hk(0.05)) + k(0.07), zE + hk(0.07)], [0, hTopAt(zE + hk(0.05)) + k(0.1), zE + hk(0.12)]], (t) => k(0.018) * (1 - t * 0.5), NILE.gold[0], VF.METAL);
    head.dot([0, hTopAt(zE + hk(0.05)) + k(0.1), zE + hk(0.13)], NILE.turq);
  }
  for (const p of rb.parts) if (p.model.count > 5000) hollow(p.model, 3);
  realFinish(rb, 0.7, !juv);
  const L = zTip - tp[5][2];
  rb.sockM('mouth', 'jaw', [0, k(0.16), zTip - hk(0.05)]);
  rb.sockM('jaw_tip', 'head', [0, k(0.17), zTip]);
  if (kind === 'war') rb.sockM('saddle', 'body', [0, k(0.21) + k(0.15) + k(0.06), 0]);
  return rb.build({
    height: juv ? 0.13 : k(kind === 'war' ? 0.62 : 0.4) + (kind === 'war' ? k(0.15) : 0),
    radius: juv ? 0.12 : k(0.32),
    length: L,
    kind: 'croc',
    nose: zTip,
    tailTip: tp[5][2],
    spine: tp.map((p) => p[2]),
    eyeY,
    saddleY: kind === 'war' ? k(0.21) + k(0.15) + k(0.06) : 0,
  });
}

/** a croc nest on the bank: a mound of mud and rotting reeds with a clutch of eggs (egg1..egg7 hatch one by one) */
export function crocNestRig(): RigSpec {
  const VS = 1 / 56;
  const rb = new RBm('nile_crocnest', VS);
  const mudD = 0x4a3826, mudM = 0x6a5236, mudL = 0x8a7050, dry = 0xa89070;
  const mound = rb.pm('body', undefined, [0, 0, 0]);
  const mc = (x: number, y: number, z: number) => {
    const n = noise.n3(x * 0.12, y * 0.12, z * 0.12);
    const yy = y * VS;
    let c = yy < 0.1 ? mudD : yy > 0.32 ? (n > 0 ? dry : mudL) : n > 0.25 ? mudL : mudM;
    if (hash3(x, y, z) > 0.95) c = mulRGB(c, 0.85);
    return c;
  };
  ell(mound, [0, 0.02, 0], [0.95, 0.42, 0.82], mc, { keep: (lx, ly) => ly > -0.05 });
  ell(mound, [0.25, 0.05, -0.2], [0.55, 0.3, 0.5], mc, { keep: (lx, ly) => ly > -0.1 });
  ell(mound, [-0.3, 0.04, 0.25], [0.5, 0.26, 0.45], mc, { keep: (lx, ly) => ly > -0.1 });
  // a raked rim of clods and scraped-up mud where the mother dug
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + hash3(i, 5, 1) * 0.3, r = 0.62 + hash3(i, 6, 1) * 0.3;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9;
    ell(mound, [x, 0.06 + (1 - r) * 0.25, z], [0.07 + hash3(i, 7, 1) * 0.08, 0.05 + hash3(i, 8, 1) * 0.05, 0.07 + hash3(i, 9, 1) * 0.07], mc, { rot: [0, a, 0.3] });
  }
  // the scooped hollow where the clutch lies
  ell(mound, [0, 0.42, 0.02], [0.32, 0.16, 0.3], 0, { carve: true });
  lumpy(mound.m, 4, 2, 5, 0.32);
  // rotting reeds and papyrus stalks raked over it, a few dead fronds
  for (let i = 0; i < 26; i++) {
    const a = hash3(i, 1, 9) * Math.PI * 2, r = 0.25 + hash3(i, 2, 9) * 0.5;
    const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
    // laid across the mound (tangential), never sticking out past its rim
    const b = a + Math.PI / 2 + (hash3(i, 4, 9) - 0.5) * 1.2;
    const L = Math.min(0.2 + hash3(i, 3, 9) * 0.4, Math.max(0.12, 0.85 - r));
    const yAt = (x: number, z: number) => Math.max(0.03, 0.4 * Math.sqrt(Math.max(0, 1 - (x / 0.95) ** 2 - (z / 0.82) ** 2)) + 0.03);
    const pts: M3[] = [];
    for (let s = 0; s <= 4; s++) {
      const x = x0 + Math.cos(b) * L * (s / 4), z = z0 + Math.sin(b) * L * (s / 4);
      pts.push([x, yAt(x, z) + 0.015, z]);
    }
    const col = i % 3 === 0 ? 0x8a7a3a : i % 3 === 1 ? 0x6a5a2a : 0xa89a5a;
    tube(mound, pts, () => (i % 4 === 0 ? 0.018 : 0.012), (x, y, z) => (hash3(x, y, z) > 0.75 ? mulRGB(col, 0.8) : col));
  }
  // cracked shell shards from an earlier brood
  for (let i = 0; i < 9; i++) {
    const a = hash3(i, 7, 3) * Math.PI * 2, r = 0.55 + hash3(i, 8, 3) * 0.35;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    ell(mound, [x, 0.06 + (1 - r) * 0.2, z], [0.03, 0.012, 0.025], hash3(i, 9, 3) > 0.5 ? 0xf0e8d4 : 0xd8ccb0);
  }
  // the clutch: seven eggs, each its own part (they wobble, crack and vanish as they hatch)
  const eggs: M3[] = [[0, 0.34, 0], [0.12, 0.33, 0.07], [-0.11, 0.33, 0.09], [0.08, 0.33, -0.12], [-0.1, 0.33, -0.09], [0.02, 0.4, 0.13], [0.0, 0.42, -0.02]];
  eggs.forEach((e, i) => {
    const s = rb.pm('egg' + (i + 1), 'body', [e[0], e[1] - 0.04, e[2]]);
    ell(s, e, [0.052, 0.072, 0.052], (x, y, z) => {
      const sp = hash3(x, y, z);
      return sp > 0.9 ? 0xc8b898 : sp > 0.6 ? 0xf2ead8 : 0xfaf4e6;
    }, { rot: [0.3 * (i % 2 ? 1 : -1), i * 0.7, 0.2] });
  });
  hollow(mound.m, 3);
  realFinish(rb, 0.6, true);
  return rb.build({ height: 0.5, radius: 0.9, length: 1.9, kind: 'nest', eggs: eggs.length });
}
