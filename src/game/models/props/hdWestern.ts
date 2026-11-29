// HD western scatter (ASSET-AUDIT pass), authored on the final grid:
//  wagonWheelHD(seed)  1/40 wheel: riveted iron tyre, six jointed felloes with iron strakes over
//      the joints, twelve turned spokes (a broken one or two), a barrel nave with iron bands and a
//      dark axle bore. seed even = lying flat on its hub, odd = standing half sunk in a drift.
//  potHD(seed)         1/40 wheel-thrown terracotta: 0 a handled amphora with a lotus-petal shoulder
//      and a zigzag band, 1 a round lidded jar with a band of black triangles, 2 a pair of small
//      pots (one chipped and cracked). Throwing rings, hollow open mouths, rim chips.
import { VoxelModel, VF, mix, mulRGB } from '../../../engine/voxel/VoxelModel';
import * as MT from '../materials';
import { fbm, n3, pick, ell, cap, tube, h3, hollow, M, type Mat, type V3 } from '../hdkit';

const woodGrain = (o: Parameters<typeof MT.woodGrain>[0]) => M(MT.woodGrain(o));
const blackIron = (s?: number, r?: number) => M(MT.blackIron(s, r));
const FEL = [0x4a4138, 0x5f5447, 0x736656, 0x877866, 0x9c8c76];
const SAND = [0xb08850, 0xd9b276, 0xf0d29a, 0xfde6b8];
function drift(m: VoxelModel, rx: number, rz: number, h: number, seed: number) {
  for (let x = -Math.ceil(rx * 1.3); x <= rx * 1.3; x++)
    for (let z = -Math.ceil(rz); z <= rz; z++) {
      const lx = (x + 0.5) / (x > 0 ? rx * 1.3 : rx), lz = (z + 0.5) / rz, d = lx * lx + lz * lz;
      if (d > 1) continue;
      const top = Math.round(h * Math.pow(1 - d, 1.4) + n3(x * 0.2, 0, z * 0.2, seed) * 0.8);
      for (let y = 0; y < top; y++) if (!m.has(x, y, z)) m.set(x, y, z, pick(SAND, 0.35 + (y / Math.max(1, top)) * 0.5));
    }
}

// ============================================================================ wagon wheel
function wheel(seed: number) {
  const m = new VoxelModel('wheel');
  const R = 26, RF = R - 2, RI = R - 6, HUB = 6.2;
  const iron = blackIron(seed + 3, 0.55);
  const fel = woodGrain({ along: 'x', species: 'weathered', seed: seed + 5, figure: 0.6, knots: 0.3 });
  const spokeW = woodGrain({ along: 'x', species: 'oak', seed: seed + 9, figure: 0.5, bleach: 0.5 });
  const nave = woodGrain({ along: 'z', species: 'walnut', seed: seed + 2, figure: 0.4 });
  const joint0 = (h3(seed, 1, 2) * Math.PI) / 3;
  const broken = new Set<number>([Math.floor(h3(seed, 3, 1) * 12)]);
  if (seed % 3 === 0) broken.add((Math.floor(h3(seed, 3, 1) * 12) + 5) % 12);
  for (let x = -R; x < R; x++)
    for (let y = -R; y < R; y++) {
      const xc = x + 0.5, yc = y + 0.5, d = Math.hypot(xc, yc);
      if (d > R) continue;
      const ang = Math.atan2(yc, xc);
      if (d > RF) {
        for (let z = -3; z < 3; z++) m.set(x, y, z, iron(x, y, z), VF.METAL);
        continue;
      }
      if (d > RI) {
        // felloes: tangential grain, a dark joint every 60 degrees
        const ja = ((((ang - joint0) / (Math.PI / 3)) % 1) + 1) % 1;
        const seam = Math.min(ja, 1 - ja) * (Math.PI / 3) * d < 0.6;
        const ft = 0.5 + (n3(ang * 3.1, 0, 0, seed) > 0.25 ? 0.2 : 0) + (Math.abs(d - (RI + RF) / 2) < 0.8 ? -0.12 : 0);
        for (let z = -3; z < 3; z++) m.set(x, y, z, seam ? 0x2a1c12 : pick(FEL, ft + (z === -3 || z === 2 ? 0.08 : 0)));
        continue;
      }
      if (d < HUB + 1.5) {
        // the nave: a turned barrel, iron bands near each face, the axle bore
        for (let z = -8; z < 7; z++) {
          const zc = z + 0.5, rr = HUB + 1.4 - 0.035 * zc * zc;
          if (d > rr) continue;
          if (d < 2.1) continue;
          const band = Math.abs(zc + 6.2) < 1 || Math.abs(zc - 5.2) < 1;
          if (band) m.set(x, y, z, iron(x, y, z), VF.METAL);
          else m.set(x, y, z, d < 3 && (zc < -7 || zc > 6) ? 0x1a120c : nave(x, y, z));
        }
      }
    }
  // twelve turned spokes, one or two snapped with splintered ends
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13;
    const ca = Math.cos(a), sa = Math.sin(a);
    const P = (r: number): V3 => [ca * r - 0.5, sa * r - 0.5, -0.5];
    const col: Mat = (x, y, z) => spokeW(Math.round(x * ca + y * sa), Math.round(-x * sa + y * ca), z);
    if (broken.has(i)) {
      cap(m, P(HUB), P(HUB + 6), 1.8, 1.5, col);
      cap(m, P(RI - 4), P(RI + 0.5), 1.35, 1.25, col);
      for (const r of [HUB + 6.5, RI - 4.5]) m.set(Math.round(ca * r - 0.5), Math.round(sa * r - 0.5), h3(i, r, 0) < 0.5 ? 0 : -1, 0xd8b88a);
      continue;
    }
    cap(m, P(HUB), P(RI + 0.5), 1.8, 1.25, col);
  }
  // iron strakes clamping each felloe joint, and bolt heads through the tyre
  for (let j = 0; j < 6; j++) {
    const a = joint0 + (j * Math.PI) / 3;
    for (let k = -3; k <= 3; k++) {
      const aa = a + k / (R - 3);
      for (let d = RI + 0.5; d < RF; d += 0.5) {
        const x = Math.round(Math.cos(aa) * d - 0.5), y = Math.round(Math.sin(aa) * d - 0.5);
        m.set(x, y, 3, iron(x, y, 3), VF.METAL).set(x, y, -4, iron(x, y, -4), VF.METAL);
      }
    }
    for (const k of [-2, 2]) {
      const aa = a + k / (R - 3), x = Math.round(Math.cos(aa) * (R - 4) - 0.5), y = Math.round(Math.sin(aa) * (R - 4) - 0.5);
      m.set(x, y, 4, 0x4a4440, VF.METAL).set(x, y, -5, 0x4a4440, VF.METAL);
    }
  }
  return m;
}

export function wagonWheelHD(seed = 0) {
  const w = wheel(seed);
  const m = new VoxelModel('wagon_wheel');
  if (seed % 2 === 1) {
    // standing upright, half sunk in a sand drift
    w.forEach((x, y, z, c, f) => m.set(x, y + 22, z, c, f));
    m.carveWhere((_x, y) => y < 0);
    drift(m, 14, 9, 6, seed);
  } else {
    // lying flat on its nave
    w.forEach((x, y, z, c, f) => m.set(x, z + 8, y, c, f));
    drift(m, 30, 30, 3, seed);
  }
  hollow(m, 2);
  return { model: m, voxelSize: 1 / 40 };
}

// ============================================================================ pots
const TC = [0x5e2e16, 0x8a4628, 0xa45a36, 0xc8744a, 0xe0905e, 0xeeaa78];
const CREAM = 0xf0e2c4, INK = 0x2a1e18, OCHRE = 0x8a2a18, INSIDE = 0x2e1a10;

/**
 * Lathe-turned vessel: outer radius prof(t) over height H, 2-voxel walls, open mouth.
 * paint(y, ang, t) may return a pigment for the outer skin (null = bare terracotta).
 */
function vessel(m: VoxelModel, cx: number, cz: number, H: number, prof: (t: number) => number, seed: number, paint: (t: number, ang: number) => number | null, o: { tip?: number; chip?: number; crack?: boolean } = {}) {
  const Rm = Math.max(...Array.from({ length: 21 }, (_, i) => prof(i / 20))) + 2;
  for (let y = 0; y <= H; y++) {
    const t = y / H, ro = prof(t), ri = ro - 2.2;
    for (let x = -Math.ceil(Rm); x <= Rm; x++)
      for (let z = -Math.ceil(Rm); z <= Rm; z++) {
        const xc = x + 0.5, zc = z + 0.5, d = Math.hypot(xc, zc);
        if (d > ro) continue;
        if (y > 2 && d < ri) continue;
        const ang = Math.atan2(zc, xc);
        const rim = y >= H - 1;
        if (rim && o.chip && h3(x + cx, y, z + cz) < o.chip) continue;
        let c: number;
        if (y > 2 && d < ri + 1.2) c = INSIDE;
        else if (rim) c = mix(pick(TC, 0.7), 0xf0c8a0, 0.2);
        else {
          const ring = (fbm(0, y * 0.35, 0, seed) > 0.12 ? 0.16 : 0) + (n3(ang * 2, y * 0.04, 0, seed + 4) > 0.35 ? 0.12 : 0);
          c = pick(TC, 0.52 + ring + (zc - xc) / (ro * 6));
          const p = paint(t, ang);
          if (p !== null) c = mix(p, c, 0.12); // fired pigment, a touch of the clay through it
        }
        m.set(x + cx, y, z + cz, c);
      }
  }
  if (o.crack)
    for (let y = 2; y < H * 0.7; y++) {
      const a = 0.6 + Math.sin(y * 0.4) * 0.08;
      const r = prof(y / H) - 0.4;
      const x = Math.round(Math.cos(a) * r - 0.5) + cx, z = Math.round(Math.sin(a) * r - 0.5) + cz;
      if (m.has(x, y, z)) m.set(x, y, z, INSIDE);
    }
}

export function potHD(seed = 0) {
  const m = new VoxelModel('pot');
  const k = ((seed % 3) + 3) % 3;
  if (k === 0) {
    const H = 46;
    const prof = (t: number) => 5 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 10.5 - (t > 0.82 ? 5.5 : 0) + (t > 0.95 ? 1.6 : 0);
    vessel(m, 0, 0, H, prof, seed, (t, a) => {
      // lotus petals on the shoulder, a zigzag band at the belly
      if (t > 0.62 && t < 0.76) {
        const p = (((a / (Math.PI * 2)) * 14) % 1 + 1) % 1, lt = (t - 0.62) / 0.14;
        return Math.abs(p - 0.5) < 0.42 * (1 - lt) ? (lt > 0.75 ? OCHRE : CREAM) : INK;
      }
      if (t > 0.36 && t < 0.46) {
        const zz = Math.abs((((a / (Math.PI * 2)) * 18) % 1 + 1) % 1 - 0.5) * 2, lt = (t - 0.36) / 0.1;
        return Math.abs(zz - lt) < 0.22 ? CREAM : OCHRE;
      }
      if (Math.abs(t - 0.33) < 0.012 || Math.abs(t - 0.49) < 0.012) return INK;
      return null;
    }, { chip: 0.06 });
    for (const sx of [1, -1]) tube(m, [[sx * 13.5, 31, 0], [sx * 15, 36, 0], [sx * 12, 39.5, 0], [sx * 7.5, 39.5, 0]], () => 1.6, (x, y, z) => pick(TC, 0.5 + (y - 34) * 0.04));
  } else if (k === 1) {
    const H = 28;
    vessel(m, 0, 0, H, (t) => 6 + Math.sin(t * Math.PI) * 10.5 + (t > 0.94 ? 1 : 0), seed, (t, a) => {
      if (t > 0.55 && t < 0.68) {
        const p = (((a / (Math.PI * 2)) * 16) % 1 + 1) % 1, lt = (t - 0.55) / 0.13;
        return Math.abs(p - 0.5) < 0.5 * (1 - lt) ? INK : CREAM;
      }
      if (Math.abs(t - 0.52) < 0.02 || Math.abs(t - 0.7) < 0.02) return OCHRE;
      return null;
    });
    // domed lid and knob
    for (let x = -9; x <= 8; x++)
      for (let z = -9; z <= 8; z++) {
        const d = Math.hypot(x + 0.5, z + 0.5);
        if (d > 8.4) continue;
        const h = Math.round(2.6 * Math.sqrt(Math.max(0, 1 - (d / 8.4) ** 2)));
        for (let y = 0; y <= h; y++) m.set(x, 29 + y, z, d > 7.4 ? pick(TC, 0.3) : pick(TC, 0.6 + y * 0.08));
      }
    ell(m, [-0.5, 33, -0.5], [1.8, 1.6, 1.8], pick(TC, 0.7));
  } else {
    vessel(m, -8, 0, 24, (t) => 4 + Math.sin(t * Math.PI) * 7 + (t > 0.92 ? 1.2 : 0), seed, (t, a) => (Math.abs(t - 0.5) < 0.05 ? ((((a / (Math.PI * 2)) * 12) % 1 + 1) % 1 < 0.5 ? CREAM : INK) : null), { chip: 0.1 });
    vessel(m, 10, 4, 16, (t) => 4 + Math.sin(t * Math.PI) * 6 + (t > 0.9 ? 1 : 0), seed + 3, (t) => (Math.abs(t - 0.45) < 0.06 ? OCHRE : null), { chip: 0.25, crack: true });
  }
  drift(m, 18, 16, 2, seed);
  return { model: m, voxelSize: 1 / 40 };
}
