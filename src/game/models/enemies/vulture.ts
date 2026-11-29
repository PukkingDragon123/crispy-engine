// Bone Vulture, HD (ASSET-AUDIT pass): 1/60 m, sculpted on the final grid in the old 1/24 design
// units (x2.5), so every joint, socket and meta value matches the animation code as before.
// A dark-feathered vulture with a fluffy cream ruff, a wrinkled pink neck and a bleached bird
// skull for a head: heavy brow ridges over deep orbits holding modelled ember eyes, a laterally
// compressed hooked beak with nostril slits and a dark keratin tip, the lower mandible on `jaw`.
// Contour feathers lie in overlapping scale rows over the body; the wings are built feather by
// feather (lesser and greater coverts, long secondaries with a sawtooth trailing edge, splayed
// fingered primaries on the hand) and are paler underneath; the tail is a fan of twelve quills;
// feathered thighs, scaly bare shanks and toes with hooked black talons.
// Bird convention + extras: body (root), head, jaw, eye_l/r, wing_l > wing2_l, wing_r > wing2_r,
// tail, leg_l > foot_l, leg_r > foot_r. Faces +Z, left = +X.
import type { RigSpec, PartSpec, V3 } from '../../../engine/voxel/Rig';
import { VoxelModel, VF, mix, mulRGB } from '../../../engine/voxel/VoxelModel';
import { TOON, type Ramp } from '../style';
import { weather, WEAR_ENEMY } from '../wear';
import { fbm, n3, pick, tones5, h3, mirrorX, type Mat } from '../hdkit';
import type { EnemyOpts } from './tk';

const K = 2.5; // voxels per design unit (design unit = 1/24 m)
const FEATHER: Ramp[] = [
  { base: 0x5a3e2c, shade: 0x45301f, hi: 0x76543c, dark: 0x2c1d12 },
  { base: 0x46424a, shade: 0x343038, hi: 0x5e5864, dark: 0x1e1c22 },
];
const RUFF = [0xa89878, 0xcfc0a2, 0xeee2c8, 0xfff6e4];
const NECK = [0x6e302c, 0xa4544e, 0xc8706a, 0xe08e86];
const BONE = [0xa9845a, 0xd0b088, 0xe8d2aa, 0xf6e6c6, 0xfff4de];
const SHANK = [0x564a44, 0x7e6e66, 0x9c8c82, 0xb8aaa0];
const TALON = [0x120e0c, 0x2c2420, 0x4a403a];

type Col = (x: number, y: number, z: number, l: V3) => number | null;
const nrm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Oriented ellipsoid in DESIGN units: centre c, axes (unit) a/b/c with radii r. col receives the
 * voxel and its local normalised coords (-1..1 on each axis).
 */
function oell(m: VoxelModel, c: V3, ax: [V3, V3, V3], r: V3, col: Col, flags: number = VF.SOLID, mode: 'set' | 'under' = 'set') {
  const R = Math.max(r[0], r[1], r[2]) * K + 1;
  const cx = c[0] * K, cy = c[1] * K, cz = c[2] * K;
  for (let x = Math.floor(cx - R); x <= cx + R; x++)
    for (let y = Math.floor(cy - R); y <= cy + R; y++)
      for (let z = Math.floor(cz - R); z <= cz + R; z++) {
        const d: V3 = [(x + 0.5 - cx) / K, (y + 0.5 - cy) / K, (z + 0.5 - cz) / K];
        const l: V3 = [(d[0] * ax[0][0] + d[1] * ax[0][1] + d[2] * ax[0][2]) / r[0], (d[0] * ax[1][0] + d[1] * ax[1][1] + d[2] * ax[1][2]) / r[1], (d[0] * ax[2][0] + d[1] * ax[2][1] + d[2] * ax[2][2]) / r[2]];
        if (l[0] * l[0] + l[1] * l[1] + l[2] * l[2] > 1) continue;
        if (mode === 'under' && m.has(x, y, z)) continue;
        const v = col(x, y, z, l);
        if (v !== null) m.set(x, y, z, v, flags);
      }
}
const AX: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const ell = (m: VoxelModel, c: V3, r: V3, col: Col, flags?: number, mode?: 'set' | 'under') => oell(m, c, AX, r, col, flags, mode);
/** chain of tapered capsules through design points */
function chain(m: VoxelModel, pts: V3[], r: (t: number) => number, col: Col, flags?: number, sx = 1) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const tot = L[L.length - 1] || 1;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const n = Math.max(2, Math.ceil(((L[i] - L[i - 1]) * K) / 0.7));
    for (let k = 0; k <= n; k++) {
      const t = k / n, p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const rr = r((L[i - 1] + (L[i] - L[i - 1]) * t) / tot);
      ell(m, p, [rr * sx, rr, rr], col, flags);
    }
  }
}
/** one feather: an oriented flat ellipsoid lying along `dir`, `up` its upper face */
function feather(m: VoxelModel, root: V3, dir: V3, up: V3, len: number, wid: number, th: number, top: Mat, under: Mat, shaft = true) {
  const d = nrm(dir), s = nrm(cross(d, up)), u = cross(s, d);
  const c: V3 = [root[0] + d[0] * len * 0.5, root[1] + d[1] * len * 0.5, root[2] + d[2] * len * 0.5];
  oell(m, c, [d, s, u], [len * 0.5, wid, th], (x, y, z, l) => {
    if (shaft && Math.abs(l[1]) < 0.12 && l[0] < 0.7 && l[2] > 0) return mix(top(x, y, z), 0x1a120c, 0.35);
    return l[2] >= 0 ? (l[0] > 0.72 ? mulRGB(top(x, y, z), 1.12) : top(x, y, z)) : under(x, y, z);
  });
}

export function vultureRig(o: EnemyOpts = {}): RigSpec {
  const alpha = !!o.alpha;
  const v = o.variant ?? 0;
  const F = alpha ? TOON.black : FEATHER[((v % 2) + 2) % 2];
  const FT = tones5(F.base, 0.24);
  const UNDER = alpha ? tones5(0x4a4450, 0.2) : tones5(mix(F.base, 0xb8aa98, 0.45), 0.18);
  const name = `vulture${alpha ? '_alpha' : ''}_v${v}`;
  const parts: PartSpec[] = [];
  const part = (pname: string, parent: string | undefined, pivot: V3) => {
    const model = new VoxelModel(pname);
    const pv: V3 = [pivot[0] * K, pivot[1] * K, pivot[2] * K];
    parts.push({ name: pname, model, pivot: pv, attach: pv, parent });
    return model;
  };
  // contour feathers in overlapping scale rows: lighter tips, a dark line under each overlap
  const plumage = (x: number, y: number, z: number, base = 0.5) => {
    const a = z / (K * 1.6) + Math.abs(x) / (K * 4.5), b = (y + (Math.floor(a) & 1) * K) / (K * 1.4);
    const fa = a - Math.floor(a), fb = Math.abs(b - Math.round(b));
    let t = base + fbm(x * 0.06, y * 0.06, z * 0.06, v + 3) * 0.18;
    if (fa > 0.78 && fb < 0.32) t += 0.22;
    else if (fa < 0.14) t -= 0.2;
    return pick(FT, t);
  };

  // ------------------------------------------------------------ body
  const body = part('body', undefined, [0, 12, 0]);
  ell(body, [0, 12, -0.5], [5, 4.6, 8.2], (x, y, z) => plumage(x, y, z, y < 11 * K ? 0.62 : 0.5));
  ell(body, [0, 14, 1], [4.4, 2.6, 5], (x, y, z) => plumage(x, y, z, 0.45)); // mantle over the shoulders
  ell(body, [0, 10, 1.5], [3.8, 2.6, 5.5], (x, y, z) => pick(UNDER, 0.5 + fbm(x * 0.1, y * 0.1, z * 0.1, 2) * 0.3)); // paler belly
  // fluffy ruff collar: a lumpy ring of down round the neck base
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const rr = 2.1 + n3(k * 0.7, v, 1) * 0.6;
    const c: V3 = [Math.cos(a) * 3.4, 13 + Math.sin(a) * 3.1, 6.2 + Math.abs(Math.sin(a)) * 0.4];
    ell(body, c, [rr, rr, rr * 0.9], (x, y, z) => pick(RUFF, 0.55 + fbm(x * 0.2, y * 0.2, z * 0.2, k) * 0.5 + (y > 14 * K ? 0.15 : 0)));
  }
  // keep the ring open where the neck enters
  for (let x = -8; x <= 8; x++) for (let y = 28; y <= 38; y++) for (let z = 16; z <= 20; z++) if (Math.hypot(x + 0.5, y + 0.5 - 13 * K) < 1.7 * K && z > 16) body.del(x, y, z);

  // ------------------------------------------------------------ head: wrinkled neck + bird skull
  const head = part('head', 'body', [0, 14, 7]);
  const neckCol: Col = (x, y, z) => pick(NECK, 0.45 + (Math.sin((z + y * 0.6) * 1.3) > 0.55 ? -0.25 : 0) + fbm(x * 0.2, y * 0.2, z * 0.2, 5) * 0.25);
  chain(head, [[0, 13, 5.5], [0, 15, 9], [0, 16.2, 10.8]], (t) => 2.1 - t * 0.5, neckCol);
  const bone: Col = (x, y, z) => {
    const c = pick(BONE, 0.62 + fbm(x * 0.1, y * 0.1, z * 0.1, 8) * 0.4);
    return Math.abs(n3(x * 0.08, y * 0.5, z * 0.5, 4)) < 0.03 ? BONE[1] : c;
  };
  ell(head, [0, 17, 12], [3.4, 3.1, 3.7], bone);
  ell(head, [0, 15.8, 14.2], [2.2, 2.2, 2.6], bone); // the beak base
  for (const sx of [1, -1]) {
    ell(head, [sx * 2.1, 18.7, 13.2], [1.7, 0.9, 2.3], bone); // heavy brow ridge: the mean squint
    // deep orbit facing out and a little forward, dark walls
    ell(head, [sx * 2.7, 17, 13.4], [1.5, 1.6, 1.6], (x, y, z) => (Math.hypot(x + 0.5 - sx * 3.2 * K, y + 0.5 - 17 * K, z + 0.5 - 13.6 * K) < 1.25 * K ? null : 0x3a2416));
  }
  for (let x = -12; x <= 12; x++) for (let y = 37; y <= 48; y++) for (let z = 28; z <= 40; z++) for (const sx of [1, -1]) if (Math.hypot(x + 0.5 - sx * 3.1 * K, y + 0.5 - 17 * K, z + 0.5 - 13.7 * K) < 1.3 * K) head.del(x, y, z);
  // the hooked upper beak, laterally compressed, nostril slits, dark keratin tip
  const beak: Col = (x, y, z) => (z > 19.2 * K && y < 14.6 * K ? pick(TALON, 0.5 + (y - 12.5 * K) * 0.05) : pick(BONE, 0.72 + (y > 15.5 * K ? 0.2 : 0)));
  chain(head, [[0, 16.1, 14.4], [0, 15.8, 17.4], [0, 15, 19.6], [0, 13.6, 20.6], [0, 12.6, 20.2]], (t) => 1.6 - t * 1.15, beak, VF.SOLID, 0.72);
  for (const sx of [1, -1]) for (let k = 0; k < 4; k++) head.set(Math.round(sx * 0.9 * K - 0.5 + (sx > 0 ? 0 : 0)), Math.round(15.9 * K), Math.round((16.2 + k * 0.4) * K), 0x24160c);
  if (alpha) {
    for (let i = 0; i < 5; i++) chain(head, [[0, 19.6, 12.6 - i * 1.6], [0, 23.4 - i * 0.6, 10.4 - i * 2.2]], (t) => 0.8 - t * 0.5, (x, y, z) => pick([0x5a1410, 0x8a221c, 0xb8322a, 0xd8544a], 0.4 + (y - 19 * K) / (6 * K)));
    oell(head, [0, 15.6, 17.6], AX, [1.5, 1.5, 0.6], (x, y, z, l) => (Math.hypot(l[0], l[1]) > 0.62 ? pick([0x8a5e14, 0xc9952a, 0xf2c443, 0xffe58a], 0.5 + l[1] * 0.4) : null), VF.METAL);
  }
  // modelled ember eyes in the orbits
  for (const [sx, nm] of [[1, 'eye_l'], [-1, 'eye_r']] as [number, string][]) {
    const eye = part(nm, 'head', [sx * 3.0, 17, 13.6]);
    ell(eye, [sx * 3.0, 17, 13.6], [1.05, 1.05, 1.05], (x, y, z) => {
      const dx = x + 0.5 - sx * 3.0 * K, dy = y + 0.5 - 17 * K, dz = z + 0.5 - 13.6 * K;
      const out = (dx * sx * 0.75 + dz * 0.65) / (1.05 * K); // facing out and forward
      const rad = Math.hypot(dy, dz * 0.75 - dx * sx * 0.65) / K;
      if (out > 0.55 && rad < 0.32) return 0x1a0604; // pupil
      if (out > 0.45 && rad < 0.62) return dy > 0 ? 0xffb43c : 0xe8781c; // amber iris
      return 0x2a1a12;
    });
    eye.forEach((x, y, z, c) => {
      if (c === 0xffb43c || c === 0xe8781c) eye.set(x, y, z, c, VF.GLOW);
    });
  }
  const jaw = part('jaw', 'head', [0, 14, 15]);
  chain(jaw, [[0, 14.6, 14.6], [0, 14, 17.4], [0, 13.6, 19.2]], (t) => 1.05 - t * 0.6, (x, y, z) => (z > 18.4 * K ? TALON[1] : pick(BONE, 0.45)), VF.SOLID, 0.72);

  // ------------------------------------------------------------ legs + feet (left; mirrored)
  const leg = part('leg_l', 'body', [2.5, 8.5, 1.5]);
  ell(leg, [2.3, 8.2, 0.4], [1.9, 2.2, 2.3], (x, y, z) => plumage(x, y, z, 0.45)); // feathered trousers
  for (let k = 0; k < 6; k++) chain(leg, [[1.6 + (k % 3) * 0.6, 7.2, 1 - (k >> 1) * 0.8], [1.6 + (k % 3) * 0.6, 5.9 - (k & 1) * 0.4, -0.2 - (k >> 1) * 0.8]], (t) => 0.55 - t * 0.3, () => pick(FT, 0.35 + (k & 1) * 0.15));
  chain(leg, [[2.4, 6.6, -1], [2.5, 5.4, -2.6]], (t) => 0.78 - t * 0.12, (x, y, z) => pick(SHANK, ((y + z) & 3) === 0 ? 0.2 : 0.55)); // scaly shank
  const foot = part('foot_l', 'leg_l', [2.5, 5.5, -2.5]);
  const scaly: Col = (x, y, z) => pick(SHANK, ((x + y + z) & 3) === 0 ? 0.25 : 0.6);
  for (const [dx, len] of [[-1, 3.0], [0, 3.8], [1, 3.0]] as [number, number][]) {
    const knuckle: V3 = [2.5 + dx * 1.1, 4.8, -3 - len * 0.6];
    const tip: V3 = [2.5 + dx * 1.5, 4.2, -3.2 - len];
    chain(foot, [[2.5, 5.2, -2.8], knuckle, tip], (t) => 0.78 - t * 0.2, scaly);
    chain(foot, [tip, [tip[0], 3.4, tip[2] - 0.6], [tip[0], 2.7, tip[2] + 0.3]], (t) => 0.5 - t * 0.38, (x, y, z) => pick(TALON, 0.3 + (y > 3.4 * K ? 0.4 : 0)));
  }
  chain(foot, [[2.5, 5.2, -2.6], [2.5, 4.7, -1.3], [2.5, 3.7, -0.8]], (t) => 0.6 - t * 0.42, (x, y, z) => pick(TALON, 0.4)); // hind claw

  // ------------------------------------------------------------ wing (left; mirrored), feather by feather
  const span = alpha ? 32 : 30;
  const ELB = 15;
  const wing = new VoxelModel('wing_tmp');
  const top: Mat = (x, y, z) => pick(FT, 0.48 + fbm(x * 0.05, 0, z * 0.08, v + 7) * 0.25);
  const topHi: Mat = (x, y, z) => pick(FT, 0.66 + fbm(x * 0.07, 0, z * 0.07, v + 9) * 0.2);
  const und: Mat = (x, y, z) => pick(UNDER, 0.55 + fbm(x * 0.06, 0, z * 0.06, v + 4) * 0.3);
  const UP: V3 = [0, 1, 0];
  // leading-edge arm (patagium) to the wrist
  chain(wing, [[4.6, 14, 3.4], [ELB, 14.1, 3.2], [span - 7, 14, 2.2]], (t) => 1.25 - t * 0.55, (x, y, z) => pick(FT, 0.62 + (y < 14 * K ? -0.2 : 0)));
  // secondaries along the arm: long, dark, a sawtooth trailing edge
  for (let x = 5; x <= ELB + 6; x += 1.15) {
    const t = (x - 5) / (ELB + 1);
    const len = 8.6 - t * 1.4 + ((Math.round(x * 2) % 3) === 0 ? -0.8 : 0);
    feather(wing, [x, 13.9, 2.6], [0.06 + t * 0.12, -0.04, -1], UP, len, 0.95, 0.42, top, und);
  }
  // greater and lesser coverts in staggered rows over the leading half
  for (const [row, z0, len, col] of [[0, 3.2, 4.2, top], [1, 3.6, 2.8, topHi], [2, 3.9, 1.7, topHi]] as [number, number, number, Mat][]) {
    for (let x = 5 + row * 0.5; x <= span - 8 - row; x += 1.25) {
      const t = (x - 5) / (span - 13);
      feather(wing, [x, 14.25 + row * 0.18, z0 - t * 1.0], [0.1, -0.05, -1], UP, len * (1 - t * 0.25), 0.9, 0.42, col, und, false);
    }
  }
  // fingered primaries splayed from the hand
  for (let f = 0; f < 7; f++) {
    const a = -0.05 - f * 0.17;
    const dir: V3 = [Math.cos(a), -0.02 - f * 0.01, Math.sin(a) * 1.15];
    const len = 9.6 - Math.abs(f - 2) * 0.7;
    feather(wing, [span - 8.5 + f * 0.25, 13.9, 2.6 - f * 0.75], dir, UP, len, 0.8 - (f > 4 ? 0.1 : 0), 0.4, (x, y, z) => pick(FT, 0.3 + fbm(x * 0.06, 0, z * 0.06, f) * 0.2), und);
  }
  // primary coverts over the hand
  for (let k = 0; k < 6; k++) feather(wing, [span - 9.5 + k * 0.9, 14.3, 2.6 - k * 0.3], [0.5, -0.05, -1], UP, 3, 0.9, 0.4, top, und, false);
  // the bony wrist knuckle on the leading edge
  ell(wing, [span - 7, 14.1, 2.6], [1.3, 1.1, 1.3], (x, y, z) => pick(BONE, 0.5 + (y > 14 * K ? 0.3 : 0)));
  const wIn = part('wing_l', 'body', [5.5, 13.5, 2]);
  const wOut = part('wing2_l', 'wing_l', [ELB + 0.5, 13.5, 1.5]);
  wing.forEach((x, y, z, c, f) => ((x + 0.5) / K <= ELB + 0.5 ? wIn : wOut).set(x, y, z, c, f));

  // ------------------------------------------------------------ tail fan
  const tail = part('tail', 'body', [0, 12.5, -7]);
  for (let i = 0; i < 12; i++) {
    const a = ((i - 5.5) / 5.5) * 0.62;
    feather(tail, [Math.sin(a) * 1.2, 12.6 + Math.abs(i - 5.5) * 0.03, -6.2], [Math.sin(a), -0.05, -Math.cos(a)], UP, 7.4 - Math.abs(i - 5.5) * 0.18, 0.95, 0.4, (x, y, z) => pick(FT, 0.4 + (i & 1) * 0.1 + fbm(x * 0.08, 0, z * 0.08, i) * 0.2), und);
  }
  // tail coverts blending the fan into the rump
  ell(tail, [0, 13, -7], [2.6, 1, 2.4], (x, y, z) => plumage(x, y, z, 0.48));

  // ------------------------------------------------------------ mirror the left side
  for (const p of [...parts]) {
    if (!/_l$/.test(p.name)) continue;
    const rn = p.name.replace(/_l$/, '_r');
    if (parts.some((q) => q.name === rn)) continue;
    const pv: V3 = [-p.pivot[0], p.pivot[1], p.pivot[2]];
    parts.push({ name: rn, model: mirrorX(p.model, rn), pivot: pv, attach: [-p.attach[0], p.attach[1], p.attach[2]], parent: p.parent?.replace(/_l$/, '_r') });
  }
  for (const p of parts) if (!/^eye_/.test(p.name)) weather(p.model, { ...WEAR_ENEMY, seed: p.name.length, dust: 0.1, dirtTo: 0 });
  const S = (x: number, y: number, z: number): V3 => [x * K, y * K, z * K];
  return {
    name,
    voxelSize: 1 / (24 * K),
    parts,
    sockets: { beak: { part: 'jaw', at: S(0, 13, 18) }, talons: { part: 'body', at: S(0, 5, -3) }, talon_l: { part: 'foot_l', at: S(2.5, 4, -4.5) }, talon_r: { part: 'foot_r', at: S(-2.5, 4, -4.5) } },
    meta: { height: 20 / 24, radius: 0.35, wingspan: (span * 2 + 2) / 24, kind: 'vulture', flying: true, headY: 17 / 24 },
  };
}
