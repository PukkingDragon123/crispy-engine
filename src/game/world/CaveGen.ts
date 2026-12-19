// The Glass Hollow: the giant sand cave under the desert (generation + runtime world).
//
// Generation (generateCave): a 176 m heightfield FLOOR (rippled sand dunes, rocky talus
// climbing into sheer strata walls, three rock columns, a sunken lake basin, the sand
// mound under the chute you fall through) and a CEILING heightfield (a lumpy dome that
// sinks toward the walls, ridged with flowstone, hung with stalactites, pierced by sky
// cracks and the sand chute). Plus the spots every system needs: the wake-up mound, the
// lake (the Olm's den) and its geyser, bat roosts on the ceiling, goblin dens, crab beds,
// crystal clusters, stalactites / stalagmites / glowing mushrooms, the light shafts.
//
// Runtime (CaveWorld): a World-shaped object (groundAt / groundSmooth / surface / normal /
// slope / deform / colliders / env / sa / field / storm stub / sand) so the player, board,
// gun, enemies, pickups and bosses run inside it unchanged. It renders the floor with the
// voxel Terrain, the ceiling with a second Terrain mirrored upside down (its rock casts the
// sun's shadow, so the daylight only falls through the cracks in pools), volumetric dusty
// light shafts, a dark lake with glowing plankton and drip ripples, crystal clusters lit by
// coloured point lights, falling sand from the chute and drips from the stalactites.
import * as THREE from 'three';
import { Heightfield, MAT } from './Heightfield';
import { Terrain } from './Terrain';
import { Env, EnvPreset } from './Env';
import { Colliders } from './Colliders';
import { SandWaves } from './SandWaves';
import type { SurfaceInfo } from '../player/Board';
import { RNG, noise, clamp, smoothstep, lerp } from '../../engine/math/rand';
const frac = (v: number) => v - Math.floor(v);
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
import { ATMO, globalUniforms, atmoFogUniforms, makeVoxelMaterial, sharedVoxelMaterial, ensureInstFx } from '../../engine/render/VoxelMaterial';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import type { VoxelModel } from '../../engine/voxel/VoxelModel';
import { modelEntry } from '../models/lookup';
import { caveColumn } from '../models/cave/props';
import { tombDoor, fallenColumn, rootCurtain, shrineNiche, shrineOfferings, mineSet, mineLantern, mineRails, poolRim, strataStack, rubblePile, talus, ledgeLip, type SetModel } from '../models/cave/set';
import { buildSkinGeometry, type SkinHint } from './BlockSkin';
import { pixelAtlas, PIXEL_GLSL } from './PixelTex';
import { caveBedSnap } from './CaveBeds';

// ============================================================================ layout
export const CAVE_SIZE = 176;
const RES = 0.5;
export const CAVE_WATER = -0.45;

export interface CaveSpot {
  x: number;
  z: number;
  y?: number;
  r?: number;
  rot?: number;
  scale?: number;
  key?: string;
  tone?: 'cyan' | 'violet' | 'teal';
}
export interface CaveCrack {
  x: number;
  z: number;
  /** half length / half width of the crack (m), orientation */
  hl: number;
  hw: number;
  rot: number;
  exit?: boolean;
}
export interface CaveLayout {
  seed: number;
  size: number;
  cx: number;
  cz: number;
  field: Heightfield;
  ceil: Heightfield;
  /** ceiling height (m) at x, z (positive, world space) */
  ceilingAt: (x: number, z: number) => number;
  /** signed distance to the floor boundary (m): positive inside the cave */
  sdf: (x: number, z: number) => number;
  lake: { x: number; z: number; r: number };
  start: { x: number; z: number; heading: number };
  chute: { x: number; z: number; r: number; top: number };
  exit: { x: number; z: number };
  cracks: CaveCrack[];
  columns: { x: number; z: number; r: number }[];
  roosts: CaveSpot[];
  dens: CaveSpot[];
  crabBeds: CaveSpot[];
  crystals: CaveSpot[];
  hanging: CaveSpot[];
  stalactites: CaveSpot[];
  stalagmites: CaveSpot[];
  mushrooms: CaveSpot[];
  /** the hand-placed set pieces (models/cave/set.ts) */
  set: CaveSetPiece[];
  /** one key light per area */
  keys: CaveKey[];
  /** the still pool (a water surface at CAVE_WATER inside a rimstone lip) */
  pool: { x: number; z: number; r: number };
  /** the raised rock ledge's centre line */
  ledge: [number, number][];
}

/** sun (sky light through the cracks): steep, so the shafts slant only a little */
const SUN_ELEV = 76;
const SUN_AZIM = 214;
export function caveSunDir() {
  const el = THREE.MathUtils.degToRad(SUN_ELEV), az = THREE.MathUtils.degToRad(SUN_AZIM);
  return new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
}

export interface CaveSetPiece {
  kind: 'tomb' | 'column' | 'shrine' | 'pool' | 'mine' | 'rails' | 'roots' | 'strata' | 'rubble' | 'talus' | 'lip';
  x: number;
  z: number;
  y: number;
  /** yaw: the model's +Z (its front) faces (sin rot, cos rot) */
  rot: number;
  v?: number;
  /** uniform scale (default 1) */
  s?: number;
}
/** a key light: one per area (a lamp, a lantern, a crystal), placed with its set piece */
export interface CaveKey {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  range: number;
  flame?: boolean;
}
/** an authored chamber: an ellipse faceted into a polygon (or a box for a drift), its vault */
interface Room {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
  /** vault height at the crown, ceiling height where the walls meet it */
  vault: number;
  edge: number;
  box?: boolean;
  /** polygon: vertex angles and radii (local frame) */
  pa?: number[];
  pr?: number[];
}

export function generateCave(seed = 1): CaveLayout {
  const rng = new RNG(seed * 7919 + 13);
  const S = CAVE_SIZE, C = S / 2;
  const so = seed * 3.17;
  const h01 = (k: number) => frac(Math.sin(k * 127.1 + so * 3.3) * 43758.5453);
  const lake = { x: C + 8, z: C + 40, r: 21 };
  const start = { x: C - 6, z: C - 52, heading: 0.1 };
  const chute = { x: start.x, z: start.z - 1.5, r: 1.7, top: 44 };
  const columns = [
    { x: C - 26, z: C - 6, r: 4.2 },
    { x: C + 28, z: C - 26, r: 3.4 },
    { x: C - 12, z: C + 30, r: 3.0 },
  ];
  const cracks: CaveCrack[] = [
    { x: C + 17, z: C - 20, hl: 6, hw: 2.0, rot: 0.6 },
    { x: C - 24, z: C + 10, hl: 4.8, hw: 1.6, rot: -0.5 },
    { x: lake.x - 1, z: lake.z + 1, hl: 7.5, hw: 2.8, rot: 1.15, exit: true },
  ];

  // ------------------------------------------------------------ the rooms (authored, not noise)
  // the fall (the entry hall under the chute), the hub, the lake hall, the mine alcove and its timbered
  // drift, the crystal alcove: each a faceted chamber; smooth unions make the necks between them
  const rooms: Room[] = [
    { x: C - 6, z: C - 54, rx: 22, rz: 18, rot: 0.12, vault: 22, edge: 13 },
    { x: C, z: C - 6, rx: 42, rz: 32, rot: -0.06, vault: 34, edge: 15 },
    { x: C + 8, z: C + 42, rx: 35, rz: 30, rot: 0.08, vault: 40, edge: 16 },
    { x: C - 42, z: C - 18, rx: 13, rz: 10.5, rot: 0.15, vault: 10, edge: 8 },
    { x: C + 40, z: C + 16, rx: 12.5, rz: 11, rot: -0.4, vault: 13, edge: 9.5 },
    { x: C - 60, z: C - 18, rx: 7.6, rz: 2.55, rot: 0, vault: 5.15, edge: 5.15, box: true },
  ];
  for (const [ri, r] of rooms.entries()) {
    if (r.box) continue;
    // facet the ellipse: a vertex every ~7 m of wall, radii and angles nudged so the planes differ
    const per = Math.PI * (3 * (r.rx + r.rz) - Math.sqrt((3 * r.rx + r.rz) * (r.rx + 3 * r.rz)));
    const N = clamp(Math.round(per / 7), 8, 22);
    r.pa = [];
    r.pr = [];
    for (let k = 0; k < N; k++) {
      const a = ((k + (h01(ri * 50 + k) - 0.5) * 0.4) / N) * Math.PI * 2;
      const er = 1 / Math.sqrt((Math.cos(a) / r.rx) ** 2 + (Math.sin(a) / r.rz) ** 2);
      r.pa.push(a);
      r.pr.push(er * (1 + (h01(ri * 50 + k + 25) - 0.5) * 0.12));
    }
  }
  const roomSd = (r: Room, x: number, z: number) => {
    const dx = x - r.x, dz = z - r.z, c = Math.cos(r.rot), s = Math.sin(r.rot);
    const u = dx * c + dz * s, v = -dx * s + dz * c;
    if (r.box) {
      const qx = Math.abs(u) - r.rx + 1, qz = Math.abs(v) - r.rz + 1;
      return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 1);
    }
    const rho = Math.hypot(u, v) || 1e-6;
    let a = Math.atan2(v, u);
    if (a < 0) a += Math.PI * 2;
    const pa = r.pa!, pr = r.pr!, N = pa.length;
    // the facet the ray falls in: the last vertex at or before its angle (the vertices run evenly round, so
    // start from the even guess)
    let k = Math.min(N - 1, Math.floor((a / (Math.PI * 2)) * N));
    while (k < N - 1 && pa[k + 1] <= a) k++;
    while (k >= 0 && pa[k] > a) k--;
    if (k < 0) k = N - 1;
    const k2 = (k + 1) % N;
    const ax = Math.cos(pa[k]) * pr[k], az = Math.sin(pa[k]) * pr[k];
    const bx = Math.cos(pa[k2]) * pr[k2], bz = Math.sin(pa[k2]) * pr[k2];
    // the ray from the centre through (u, v) meets the facet a-b at R
    const ex = bx - ax, ez = bz - az, du = u / rho, dv = v / rho;
    const den = du * ez - dv * ex;
    const R = Math.abs(den) > 1e-6 ? (ax * ez - az * ex) / den : pr[k];
    return R - rho;
  };
  const smaxK = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  };
  /** each room's farthest reach from its centre: a room whose best case lies 6 m under the running value adds nothing */
  const reach = rooms.map((r) => (r.box ? Math.hypot(r.rx, r.rz) + 1 : Math.max(...r.pr!)));
  const sdf = (x: number, z: number) => {
    let s = -1e3;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (reach[i] - Math.hypot(x - r.x, z - r.z) < s - 6) continue;
      s = smaxK(s, roomSd(r, x, z), 6);
    }
    return s;
  };
  const lakeD = (x: number, z: number) => {
    const dx = x - lake.x, dz = z - lake.z;
    const a = Math.atan2(dz, dx);
    const rr = lake.r * (1 + 0.14 * Math.sin(a * 3 + so) + 0.07 * Math.sin(a * 5 - so));
    return Math.hypot(dx, dz) / rr;
  };
  const inCrack = (x: number, z: number, k: CaveCrack, pad = 0) => {
    const dx = x - k.x, dz = z - k.z;
    const u = dx * Math.cos(k.rot) + dz * Math.sin(k.rot), v = -dx * Math.sin(k.rot) + dz * Math.cos(k.rot);
    const jag = 1 + 0.25 * noise.n2(u * 0.9 + k.x, v * 0.9);
    return (u / (k.hl + pad)) ** 2 + (v / ((k.hw + pad) * jag)) ** 2;
  };
  /** the inward wall normal (sdf gradient) */
  const inward = (x: number, z: number): [number, number] => {
    const e = 0.6, gx = sdf(x + e, z) - sdf(x - e, z), gz = sdf(x, z + e) - sdf(x, z - e);
    const l = Math.hypot(gx, gz) || 1;
    return [gx / l, gz / l];
  };
  /** march from (x, z) along (dx, dz) to the wall foot (sdf down to `at`) */
  const toWall = (x: number, z: number, dx: number, dz: number, at = 0.5) => {
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    for (let t = 0; t < 90; t += 0.25) if (sdf(x + dx * t, z + dz * t) < at) return { x: x + dx * t, z: z + dz * t };
    return { x, z };
  };
  const yawTo = (nx: number, nz: number) => Math.atan2(nx, nz);
  /** distance to a polyline, and the arc length along it */
  const polyD = (pts: [number, number][], x: number, z: number) => {
    let best = 1e9, at = 0, acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez) || 1e-6;
      const t = clamp(((x - ax) * ex + (z - az) * ez) / (L * L), 0, 1);
      const d = Math.hypot(x - ax - ex * t, z - az - ez * t);
      if (d < best) (best = d), (at = acc + t * L);
      acc += L;
    }
    return { d: best, at, len: acc };
  };

  // ------------------------------------------------------------ the routes
  // the worn path: down off the chute mound, through the neck, across the hub to the lake shore, with
  // branches to the mine and the crystal alcove; the ledge: a raised bed of rock along the west walls
  // from the entry hall round the neck's shoulder to the shrine
  const paths: { pts: [number, number][]; w: number; paved: boolean }[] = [
    { pts: [[C - 6, C - 47], [C - 3, C - 38], [C + 2, C - 26], [C + 6, C - 12], [C + 5, C + 4], [C + 4, C + 15]], w: 2.6, paved: true },
    { pts: [[C + 2, C - 16], [C - 16, C - 18], [C - 32, C - 18], [C - 46, C - 18], [C - 64, C - 18]], w: 1.9, paved: false },
    { pts: [[C + 6, C + 2], [C + 22, C + 6], [C + 36, C + 13]], w: 1.8, paved: false },
  ];
  const LEDGE: [number, number][] = [[C - 22, C - 63], [C - 21.5, C - 50], [C - 17.5, C - 40], [C - 21, C - 31], [C - 29, C - 27]];
  const LEDGE_H = 2.6;
  const ledgeLen = polyD(LEDGE, LEDGE[0][0], LEDGE[0][1]).len;
  const ledgeEnd = LEDGE[LEDGE.length - 1];

  // ------------------------------------------------------------ the set pieces (placed before the floor: they flatten their pads)
  const set: CaveSetPiece[] = [];
  const keys: CaveKey[] = [];
  const pads: { x: number; z: number; r: number; y: number; hard?: boolean }[] = [];
  // the tomb portal in the lake hall's west wall, facing the water
  {
    const w = toWall(C - 14, C + 44, -1, 0.05, 0.9);
    const [nx, nz] = inward(w.x, w.z);
    set.push({ kind: 'tomb', x: w.x, z: w.z, y: 0.4, rot: yawTo(nx, nz) });
    pads.push({ x: w.x + nx * 1.4, z: w.z + nz * 1.4, r: 5.5, y: 0.4 });
    // a faint warm spill over the threshold and up the jambs, so the portal reads across the hall
    keys.push({ x: w.x + nx * 2.6, y: 3.1, z: w.z + nz * 2.6, color: 0xffa860, intensity: 15, range: 17 });
  }
  // the shrine at the ledge's end, cut into the wall behind the landing
  {
    const [lx, lz] = ledgeEnd;
    const [nx, nz] = inward(lx, lz);
    const w = toWall(lx, lz, -nx, -nz, 0.35);
    const [mx, mz] = inward(w.x, w.z);
    set.push({ kind: 'shrine', x: w.x, z: w.z, y: LEDGE_H, rot: yawTo(mx, mz) });
    const c = Math.cos(yawTo(mx, mz)), s = Math.sin(yawTo(mx, mz));
    // the lamps on the shelf and the table (shrineOfferings: x across, z out of the wall)
    const lp = (lx2: number, ly: number, lz2: number) => ({ x: w.x + lx2 * c + lz2 * s, y: LEDGE_H + ly, z: w.z - lx2 * s + lz2 * c });
    const k = lp(0, 1.7, 1.6);
    keys.push({ ...k, color: 0xffa452, intensity: 13, range: 13, flame: true });
  }
  // the fallen column across the hub, under the skylight crack's beam
  {
    const x = C + 15, z = C - 14;
    set.push({ kind: 'column', x, z, y: 0.3, rot: -0.64 });
    for (let t = -1; t <= 10; t += 1.5) pads.push({ x: x + Math.cos(-0.64) * t, z: z - Math.sin(-0.64) * t, r: 2.6, y: 0.3 });
  }
  // the still pool under the west crack's beam
  const pool = { x: C - 19, z: C + 13, r: 4.2 };
  set.push({ kind: 'pool', x: pool.x, z: pool.z, y: 0, rot: 0.4 });
  // the timbered drift: three sets along it, the lantern on the first
  const drift = rooms[5];
  // the wagonway down the drift's packed-dirt floor, under the timbers
  set.push({ kind: 'rails', x: drift.x, z: drift.z, y: 0.15, rot: Math.PI / 2 });
  for (let k = 0; k < 3; k++) set.push({ kind: 'mine', x: drift.x + 5.5 - k * 4, z: drift.z + (k === 1 ? 0.05 : 0), y: 0.15, rot: Math.PI / 2 + (k - 1) * 0.03, v: k });
  keys.push({ x: drift.x + 5.5 + 0.24, y: 0.15 + 4.2, z: drift.z - 0.62, color: 0xff9a48, intensity: 42, range: 17, flame: true });
  // root curtains: out of the vault round the chute's mouth and along the open cracks
  const rootSpots: { x: number; z: number; v: number; rot: number }[] = [
    { x: chute.x - 3.2, z: chute.z + 0.5, v: 0, rot: 1.4 },
    { x: chute.x + 3.0, z: chute.z + 1.6, v: 2, rot: -1.2 },
    { x: chute.x + 0.4, z: chute.z - 3.1, v: 1, rot: 0.1 },
  ];
  for (const [ci, k] of cracks.entries()) {
    if (k.exit) continue;
    for (const sd of [-1, 1]) {
      const off = k.hw + 1.1;
      rootSpots.push({ x: k.x - Math.sin(k.rot) * off * sd + Math.cos(k.rot) * sd * 1.5, z: k.z + Math.cos(k.rot) * off * sd + Math.sin(k.rot) * sd * 1.5, v: (ci + (sd > 0 ? 1 : 0)) % 3, rot: k.rot });
    }
  }
  // the neck between the entry hall and the hub framed by two tall strata pillars
  const strataAt: { x: number; z: number; r: number }[] = [];
  for (const sd of [-1, 1]) {
    const w = toWall(C - 1, C - 35, sd, 0.15, 0.6);
    const [nx, nz] = inward(w.x, w.z);
    set.push({ kind: 'strata', x: w.x - nx * 0.5, z: w.z - nz * 0.5, y: 0, rot: yawTo(nx, nz), v: 0 });
    strataAt.push({ x: w.x, z: w.z, r: 2 });
  }

  // ------------------------------------------------------------ floor
  const RISERS = Array.from({ length: 18 }, (_, k) => 1.5 + 1.7 * h01(k * 7 + 3));
  /**
   * The walls: weathered beds. Risers and treads both wander along the wall (a bed stands as a tall cliff
   * where its treads pinch out, weathers back into a broad ledge elsewhere), and every ledge is cut along a
   * bedding plane (world/CaveBeds), so the terrain shader's partings run along the ledge lips. Deep in the
   * rock (past every tread, under the vault, never seen) the stack stops being worked out.
   */
  const strata = (x: number, z: number, d: number) => {
    if (d > 26) return { y: 46, k: 17 };
    let y = 0.5 + (x - C) * 0.02 + (z - C) * 0.01, acc = 0, k = 0;
    for (; k < 17; k++) {
      y += RISERS[k] * (0.65 + 0.35 * (1 + noise.n2(x * 0.031 - k * 1.7 + so, z * 0.031 + k * 2.1)));
      const tw = 0.5 + 0.5 * noise.n2(x * 0.045 + k * 3.7 + so, z * 0.045 - k * 2.3);
      const tread = 0.35 + 3.4 * tw * tw;
      if (d < acc + tread) break;
      acc += tread;
    }
    return { y: Math.min(caveBedSnap(x, y, z), 70), k };
  };
  const boxOf = (pts: [number, number][], pad: number) => [Math.min(...pts.map((p) => p[0])) - pad, Math.min(...pts.map((p) => p[1])) - pad, Math.max(...pts.map((p) => p[0])) + pad, Math.max(...pts.map((p) => p[1])) + pad];
  const pathBox = paths.map((p) => boxOf(p.pts, p.w + 2.1));
  const ledgeBox = boxOf([...LEDGE, ledgeEnd], 3.5);
  const field = new Heightfield(S, RES);
  field.waterLevel = CAVE_WATER;
  const n = field.n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i * RES, z = j * RES;
      const s = sdf(x, z);
      // calm dunes: long transverse swells to ride, a gentle ripple, quieter toward the walls
      const dn = noise.fbm2(x * 0.018 + so, z * 0.018, 3) * 1.0 + noise.n2(x * 0.06, z * 0.045 - so) * 0.22;
      const swell = 2.2 * Math.exp(-((((z - (C - 14)) + Math.sin(x * 0.05) * 8) / 7) ** 2)) * smoothstep(8, 30, s);
      const swell2 = 1.6 * Math.exp(-((((x - (C + 22)) + Math.sin(z * 0.07) * 6) / 6) ** 2)) * smoothstep(8, 30, s) * smoothstep(C + 20, C - 10, z);
      let h = dn + swell + swell2;
      // loose sand on the swells, damp packed sand lying in the hollows between them
      let m: number = dn < -0.18 && noise.n2(x * 0.11 - so, z * 0.11 + 2) > -0.35 ? MAT.SAND_DARK : MAT.SAND;
      if (s < 0) {
        const st = strata(x, z, -s);
        h = st.y;
        // one rock: the beds are painted in world space (world/Terrain CAVE_ROCK), across the treads
        m = MAT.ROCK;
        if (roomSd(drift, x, z) > -3.5 && Math.abs(x - drift.x) < drift.rx + 2) {
          // the drift is hewn: raw, pick-scarred rock straight up to its roof, no terraces
          h = 0.15 - s * 3.2 + 0.45 * noise.n2(x * 0.9 + so, z * 0.9) + 0.25 * noise.n2(x * 2.1, z * 2.1 - so);
          m = MAT.ROCK;
        }
      } else if (s < 6.5) {
        // sand drifted against the wall foot in lobes; aprons of spalled rock in between
        const q = 1 - s / 6.5;
        h += 1.5 * q * q * (0.5 + 0.5 * noise.n2(x * 0.09 + so, z * 0.09));
        if (s < 3.4 && noise.n2(x * 0.05 - so, z * 0.05 + 3) > 0.3) {
          m = MAT.DARK_ROCK;
          h += 0.3 * q;
        }
      }
      // sand drifted into a tail in the lee of each column (the draught from the chute runs north-east)
      for (const c of columns) {
        const dx = x - c.x, dz = z - c.z;
        const along = dx * 0.6 + dz * 0.8, across = -dx * 0.8 + dz * 0.6, Lt = c.r + 15;
        if (along <= 0 || along >= Lt) continue;
        const wd = c.r * 0.9 + 1.6 * (1 - along / Lt);
        if (Math.abs(across) < wd) h += 1.15 * Math.pow(Math.sin((Math.PI * along) / Lt), 1.3) * (1 - (across / wd) ** 2);
      }
      // the worn path: trodden flat and packed, old flagstones showing through on the processional way (and
      // worn remnants of them along the side ways)
      if (s > 0.8) {
        for (const [pi, p] of paths.entries()) {
          const bb = pathBox[pi];
          if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue;
          const pd = polyD(p.pts, x, z);
          if (pd.d > p.w + 2) continue;
          const k = smoothstep(p.w + 2, p.w * 0.5, pd.d);
          h = lerp(h, dn * 0.35 + swell + swell2 - 0.12, k * 0.85);
          if (pd.d < p.w) {
            m = MAT.SAND_DARK;
            if (p.paved && pd.d < p.w - 0.5 && noise.fbm2(x * 0.09 + so, z * 0.09, 2) > 0.02) m = MAT.TILE;
            else if (!p.paved && pd.d < p.w - 0.4 && noise.fbm2(x * 0.12 - so, z * 0.12 + 5, 2) > 0.24) m = MAT.TILE;
          }
        }
      }
      // the ledge: a raised bed of rock along the west walls, a ramp up at its start, a landing at the shrine
      if (s > -0.6 && x > ledgeBox[0] && x < ledgeBox[2] && z > ledgeBox[1] && z < ledgeBox[3]) {
        const ld = polyD(LEDGE, x, z);
        const land = Math.hypot(x - ledgeEnd[0], z - ledgeEnd[1]);
        if (ld.d < 2.7 || land < 3.4) {
          const top = LEDGE_H * smoothstep(0, 9, land < 3.4 ? ledgeLen : ld.at);
          if (top > h) {
            h = top - (ld.d > 2.35 && land > 3.1 ? 0.12 : 0);
            m = ld.d > 2.35 && land > 3.1 ? MAT.DARK_ROCK : MAT.ROCK;
            // worn flagstones laid on the landing before the shrine
            if (land < 3.1) m = MAT.TILE;
          }
        }
      }
      // the lake basin: a damp sand beach on its near shore, a rock shelf dropping sheer into the water
      // round the far side (the pit's edge)
      const ld = Math.abs(x - lake.x) < 38 && Math.abs(z - lake.z) < 38 ? lakeD(x, z) : 9;
      if (ld < 1.45) {
        const bed = -0.35 - 4.4 * Math.max(0, 1 - ld * ld) + noise.n2(x * 0.2, z * 0.2) * 0.2;
        const a = Math.atan2(z - lake.z, x - lake.x);
        const beach = smoothstep(0.55, 0.25, Math.abs(wrapA(a + 1.0)) - 1.25);
        const shelf = ld < 0.93 ? bed : lerp(0.55 + noise.n2(x * 0.3, z * 0.3) * 0.05, h, smoothstep(1.22, 1.42, ld));
        const sandy = lerp(bed, h, smoothstep(0.92, 1.45, ld));
        h = lerp(shelf, sandy, beach);
        if (ld < 1.22) m = h < CAVE_WATER ? MAT.MUD : beach > 0.5 ? MAT.SAND_DARK : MAT.DARK_ROCK;
        // puddles on the damp beach: shallow hollows the lake seeps into, a wet mud ring round each (inside the
        // lake's water plane, so they hold the same water)
        if (beach > 0.5 && ld > 1.0 && ld < 1.42 && Math.hypot(x - lake.x, z - lake.z) < 30) {
          const pn = noise.n2(x * 0.3 + so * 2, z * 0.3 - so) * 0.7 + noise.n2(x * 0.85, z * 0.85 + 3) * 0.3;
          if (pn > 0.24) {
            const dep = smoothstep(0.3, 0.5, pn);
            h = Math.min(h, lerp(CAVE_WATER + 0.05, CAVE_WATER - 0.62, dep));
            m = MAT.SAND_DARK;
          }
        }
      }
      // the mound of sand poured down the chute (the wake-up spot)
      const ds = Math.hypot(x - chute.x, z - chute.z);
      if (ds < 9) h += 2.4 * (1 - ds / 9) ** 2;
      // the flowstone columns' feet: rubble mounds
      for (const c of columns) {
        const d = Math.hypot(x - c.x, z - c.z);
        if (d < c.r + 6) {
          h += (c.r + 6 - d) ** 2 * 0.05;
          if (d < c.r + 3) m = MAT.DARK_ROCK;
        }
      }
      // the set pieces' pads
      for (const p of pads) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < p.r + 1.5) h = lerp(h, p.y, smoothstep(p.r + 1.5, p.r * 0.6, d));
      }
      // the still pool: a rimstone lip, a deep still basin inside it
      const dp = Math.hypot(x - pool.x, z - pool.z) / pool.r;
      if (dp < 1.6) {
        const flat = lerp(h, 0.05, smoothstep(1.6, 1.25, dp));
        // the rimstone set piece holds the water; the ground under its dams and terraces lies low and soft
        if (dp < 1.0) h = -1.55 + 0.55 * dp * dp;
        else h = lerp(-0.05, flat, smoothstep(1.42, 1.6, dp));
        if (dp < 1.5) m = dp < 0.92 ? MAT.MUD : MAT.SAND_DARK;
      }
      // the drift's floor: packed and level under the timbers
      if (Math.abs(x - drift.x) < drift.rx + 1 && Math.abs(z - drift.z) < drift.rz - 0.3 && s > -0.3) {
        h = 0.15;
        m = MAT.DIRT;
      }
      field.base[i + j * n] = h;
      field.baseMat[i + j * n] = m;
    }
  field.finalize();

  // ------------------------------------------------------------ ceiling (stores -height)
  const domeAt = (x: number, z: number) => {
    let y = -1e3;
    for (const r of rooms) {
      const sr = roomSd(r, x, z);
      const R = Math.min(r.rx, r.rz);
      const t = clamp(sr / (R * 0.8), 0, 1);
      // the dome rises from where the walls meet it; outside the room it stays up a while (sheer walls), then drops
      const yr = sr >= 0 ? r.edge + (r.vault - r.edge) * (1 - (1 - t) ** 2) : r.edge + Math.min(0, sr + 6) * 1.6;
      y = smaxK(y, yr, 3);
    }
    // the drift keeps its own low roof (the alcove's dome would otherwise run on over the bracing)
    for (const r of rooms)
      if (r.box) {
        const sr = roomSd(r, x, z);
        if (sr > 0) y += (Math.min(y, r.vault) - y) * clamp(sr / 1.5, 0, 1);
      }
    return y;
  };
  // the vault is no smooth dome and no stack of shelves: it breaks into irregular panels (bedding
  // planes) each hung at its own level, pendant lips along some of their broken edges, and bosses
  // where the stalactites root
  const PANEL = 7.5;
  const panel = (x: number, z: number) => {
    const ix = Math.floor(x / PANEL), iz = Math.floor(z / PANEL);
    let f1 = 1e9, f2 = 1e9, id = 0, id2 = 0, sx = 0, sz = 0;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const k = (ix + i) * 733 + (iz + j) * 37;
        const px = (ix + i + 0.12 + 0.76 * h01(k + 0.31)) * PANEL, pz = (iz + j + 0.12 + 0.76 * h01(k + 0.67)) * PANEL;
        const d = Math.hypot(x - px, z - pz);
        if (d < f1) {
          f2 = f1;
          id2 = id;
          f1 = d;
          id = k;
          sx = px;
          sz = pz;
        } else if (d < f2) {
          f2 = d;
          id2 = k;
        }
      }
    return { e: (f2 - f1) / 2, id, id2, sx, sz };
  };
  const brng = new RNG(seed * 31 + 7);
  const bosses: { x: number; z: number; r: number; d: number }[] = [];
  for (let tries = 0; bosses.length < 56 && tries < 1500; tries++) {
    const x = C + brng.range(-70, 70), z = C + brng.range(-75, 75);
    if (sdf(x, z) < 4 || domeAt(x, z) < 11) continue;
    if (cracks.some((k) => inCrack(x, z, k, 3) < 1) || Math.hypot(x - chute.x, z - chute.z) < 7) continue;
    if (bosses.some((o) => Math.hypot(o.x - x, o.z - z) < 5)) continue;
    bosses.push({ x, z, r: brng.range(2.2, 3.4), d: brng.range(0.6, 1.4) });
  }
  /** the panel the last ceilingRaw call stood under (-1: none), and each panel's own dome height */
  let lastPanel = -1;
  const panelDome = new Map<number, number>();
  const ceilingRaw = (x: number, z: number) => {
    lastPanel = -1;
    const y0 = domeAt(x, z);
    // the low alcoves, the drift and the wall junctions keep their dome; the high vault breaks up
    const A = clamp((y0 - 6.5) / 8, 0, 1);
    if (A <= 0) return y0;
    const p = panel(x, z);
    lastPanel = p.id;
    const a = h01(p.id + 0.11) * 6.283;
    let pd = panelDome.get(p.id);
    if (pd === undefined) panelDome.set(p.id, (pd = domeAt(p.sx, p.sz)));
    let lvl = pd + (h01(p.id + 0.47) - 0.5) * 2.4 + ((x - p.sx) * Math.cos(a) + (z - p.sz) * Math.sin(a)) * 0.07;
    lvl = clamp(lvl, y0 - 3, y0 + 2.5);
    // a pendant lip where one bed's broken edge hangs over the next
    if (p.e < 1.4 && h01(Math.min(p.id, p.id2) * 1.7 + Math.max(p.id, p.id2) * 0.3) < 0.6) {
      const q = p.e / 1.4;
      lvl -= (0.7 + 1.1 * h01(p.id + p.id2 + 0.9)) * (1 - q * q);
    }
    let y = lerp(y0, lvl, A);
    for (const b of bosses) {
      if (Math.abs(x - b.x) > b.r || Math.abs(z - b.z) > b.r) continue;
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < b.r) y -= b.d * A * (1 - (d / b.r) ** 2) ** 2;
    }
    return y;
  };
  const ceilingAt = (x: number, z: number) => {
    for (const k of cracks) if (Math.abs(x - k.x) < k.hl + k.hw * 1.3 + 0.5 && Math.abs(z - k.z) < k.hl + k.hw * 1.3 + 0.5 && inCrack(x, z, k) < 1) return 90;
    if (Math.hypot(x - chute.x, z - chute.z) < chute.r) return chute.top;
    return ceilingRaw(x, z);
  };
  const ceil = new Heightfield(S, RES);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i * RES, z = j * RES;
      lastPanel = -1;
      const y = ceilingAt(x, z);
      ceil.base[i + j * n] = -y;
      // each panel its own bed of stone, dark or pale
      const pid = y > 8 ? (lastPanel >= 0 ? lastPanel : panel(x, z).id) : -1;
      ceil.baseMat[i + j * n] = pid >= 0 && h01(pid + 0.83) < 0.45 ? MAT.DARK_ROCK : MAT.ROCK;
    }
  ceil.finalize();

  // ------------------------------------------------------------ the dressing round the set pieces
  const floorAt = (x: number, z: number) => field.heightAt(x, z);
  for (const r of rootSpots) set.push({ kind: 'roots', x: r.x, z: r.z, y: ceilingRaw(r.x, r.z) + 0.3, rot: r.rot, v: r.v });
  const keep: { x: number; z: number; r?: number }[] = [
    ...set.filter((p) => p.kind !== 'roots').map((p) => ({ x: p.x, z: p.z, r: p.kind === 'tomb' ? 7 : p.kind === 'column' ? 4 : 4 })),
    { x: C + 15 + Math.cos(-0.64) * 5, z: C - 14 - Math.sin(-0.64) * 5, r: 4 },
    { x: C + 15 + Math.cos(-0.64) * 9, z: C - 14 - Math.sin(-0.64) * 9, r: 3 },
    { x: pool.x, z: pool.z, r: pool.r + 1.5 },
    { x: chute.x, z: chute.z, r: 8 },
    { x: drift.x, z: drift.z, r: 9 },
    ...columns.map((c) => ({ x: c.x, z: c.z, r: c.r + 3 })),
  ];
  const clearOf = (x: number, z: number, r: number, list: { x: number; z: number; r?: number }[]) => list.every((o) => Math.hypot(o.x - x, o.z - z) > r + (o.r ?? 1));
  const onPath = (x: number, z: number, pad: number) => paths.some((p) => polyD(p.pts, x, z).d < p.w + pad) || polyD(LEDGE, x, z).d < 3 + pad;
  // strata buttresses and rubble spills along every wall foot, a few metres apart, never in front of a set piece
  const blockers: { x: number; z: number; r?: number }[] = [...columns.map((c) => ({ x: c.x, z: c.z, r: c.r + 4 })), { x: chute.x, z: chute.z, r: 10 }];
  for (const [ri, r] of rooms.entries()) {
    if (r.box) continue;
    const per = Math.PI * (r.rx + r.rz);
    const N = Math.round(per / 11);
    for (let k = 0; k < N; k++) {
      const a = ((k + h01(ri * 90 + k) * 0.5) / N) * Math.PI * 2;
      const dx = Math.cos(a + r.rot), dz = Math.sin(a + r.rot);
      const w = toWall(r.x, r.z, dx, dz, 0.4);
      if (sdf(w.x, w.z) > 1.2 || Math.hypot(w.x - r.x, w.z - r.z) < 4) continue;
      if (!clearOf(w.x, w.z, 4.5, [...keep, ...strataAt]) || inCrack(w.x, w.z, cracks[2], 3) < 1 || lakeD(w.x, w.z) < 1.3 || onPath(w.x, w.z, 1.5)) continue;
      const [nx, nz] = inward(w.x, w.z);
      const pick = h01(ri * 13 + k * 5);
      const kind = pick < 0.55 ? 'strata' : 'rubble';
      const v = kind === 'strata' ? (pick < 0.18 ? 0 : pick < 0.4 ? 1 : 2) : k % 2;
      const back = kind === 'strata' ? 0.7 : -0.6;
      const x = w.x - nx * back, z = w.z - nz * back;
      set.push({ kind, x, z, y: floorAt(x, z) - 0.15, rot: yawTo(nx, nz) + (h01(k * 3 + ri) - 0.5) * 0.3, v });
      strataAt.push({ x, z, r: kind === 'strata' ? 2.4 : 1.6 });
    }
  }

  // ------------------------------------------------------------ spots
  const crackFree = (x: number, z: number, pad: number) => cracks.every((k) => inCrack(x, z, k, pad) > 1);
  const crystals: CaveSpot[] = [];
  const cry = (x: number, z: number, tone: 'cyan' | 'violet' | 'teal', size: 's' | 'm' | 'l', sc = 1) => {
    crystals.push({ x, z, y: floorAt(x, z), r: size === 'l' ? 2.2 : size === 'm' ? 1.1 : 0.5, rot: h01(crystals.length * 7 + 1) * 6.28, scale: sc, key: `cave_crystal_${tone === 'teal' && size !== 'm' ? 'cyan' : tone}_${size}`, tone });
  };
  // the crystal alcove: one great cluster against its back wall (its glow is the alcove's key), two more
  {
    const r = rooms[4];
    const w = toWall(r.x, r.z, Math.cos(r.rot + 0.2), Math.sin(r.rot + 0.2), 2.6);
    cry(w.x, w.z, 'cyan', 'l', 1.15);
    keys.push({ x: w.x, y: floorAt(w.x, w.z) + 2.8, z: w.z, color: 0x58e6ff, intensity: 140, range: 42 });
    const w2 = toWall(r.x, r.z, Math.cos(r.rot + 1.3), Math.sin(r.rot + 1.3), 2.2);
    cry(w2.x, w2.z, 'teal', 'm', 1.2);
    const w3 = toWall(r.x, r.z, Math.cos(r.rot - 0.9), Math.sin(r.rot - 0.9), 2.0);
    cry(w3.x, w3.z, 'violet', 'm', 1.0);
  }
  // crystals grown along the ledge's outer edge: the entry hall's violet glow
  {
    const at = (t: number) => {
      let acc = 0;
      for (let i = 0; i < LEDGE.length - 1; i++) {
        const [ax, az] = LEDGE[i], [bx, bz] = LEDGE[i + 1];
        const L = Math.hypot(bx - ax, bz - az);
        if (t <= acc + L) {
          const f = (t - acc) / L;
          const px = ax + (bx - ax) * f, pz = az + (bz - az) * f;
          const [nx, nz] = inward(px, pz);
          return { x: px + nx * 1.4, z: pz + nz * 1.4 };
        }
        acc += L;
      }
      return { x: ledgeEnd[0], z: ledgeEnd[1] };
    };
    const a = at(ledgeLen * 0.46), b = at(ledgeLen * 0.62), c = at(ledgeLen * 0.3);
    cry(a.x, a.z, 'violet', 'l', 0.9);
    cry(b.x, b.z, 'violet', 'm', 1.1);
    cry(c.x, c.z, 'cyan', 's', 1.3);
    keys.push({ x: a.x, y: floorAt(a.x, a.z) + 1.9, z: a.z, color: 0xb576ff, intensity: 72, range: 26 });
  }
  // crystals on the wall treads of the hub and the lake hall (a few, in pairs)
  for (let tries = 0, got = 0; got < 10 && tries < 400; tries++) {
    const r = rooms[tries % 2 ? 1 : 2];
    const a = rng.next() * Math.PI * 2;
    const w = toWall(r.x, r.z, Math.cos(a), Math.sin(a), -1.6);
    if (!clearOf(w.x, w.z, 6, [...keep, ...crystals, ...strataAt]) || inCrack(w.x, w.z, cracks[2], 2) < 1) continue;
    const ft = floorAt(w.x, w.z);
    if (ft > 9 || ft < 2) continue;
    const tone = (['cyan', 'violet', 'teal'] as const)[got % 3];
    cry(w.x, w.z, tone, got % 3 === 2 ? 's' : 'm', rng.range(0.85, 1.2));
    got++;
  }
  // clusters around the lake shore glow over the water
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.4;
    const x = lake.x + Math.cos(a) * lake.r * 1.28, z = lake.z + Math.sin(a) * lake.r * 1.28;
    if (sdf(x, z) < 2) continue;
    crystals.push({ x, z, y: floorAt(x, z), r: 1.1, rot: a, scale: rng.range(0.9, 1.3), key: k % 2 ? 'cave_crystal_teal_m' : 'cave_crystal_cyan_m', tone: k % 2 ? 'teal' : 'cyan' });
  }
  // crystals hanging from the vault
  const hanging: CaveSpot[] = [];
  for (let tries = 0; hanging.length < 7 && tries < 300; tries++) {
    const x = C + rng.range(-50, 50), z = C + rng.range(-55, 55);
    if (sdf(x, z) < 8 || !crackFree(x, z, 4) || !clearOf(x, z, 10, hanging) || !clearOf(x, z, 4, rootSpots)) continue;
    hanging.push({ x, z, y: ceilingRaw(x, z), r: 1, rot: rng.next() * 6.28, scale: rng.range(0.8, 1.2), key: rng.chance(0.5) ? 'cave_crystal_violet_m' : 'cave_crystal_cyan_m', tone: 'violet' });
  }
  const stalactites: CaveSpot[] = [{ x: pool.x + 0.4, z: pool.z - 0.3, y: ceilingRaw(pool.x, pool.z), r: 1, rot: 0.7, scale: 1.1, key: 'stalactite_1' }];
  for (let tries = 0; stalactites.length < 64 && tries < 2000; tries++) {
    // the vault's bosses first (each stalactite grows from one), then the scattered rest
    const bo = tries < bosses.length ? bosses[tries] : null;
    const x = bo ? bo.x : C + rng.range(-70, 70), z = bo ? bo.z : C + rng.range(-75, 75);
    const s = sdf(x, z);
    if (s < 1 || !crackFree(x, z, 3) || Math.hypot(x - chute.x, z - chute.z) < 6) continue;
    if (!clearOf(x, z, 2.5, stalactites) || !clearOf(x, z, 3, rootSpots)) continue;
    const near = s < 18;
    if (!bo && !near && rng.chance(0.6)) continue;
    const v = rng.int(0, 5);
    const key = v >= 4 ? `stalactite_curtain_${v - 4}` : `stalactite_${v}`;
    // shorter ones in the low alcoves
    const sc = rng.range(0.7, 1.35) * (near ? 1 : 0.85) * clamp((ceilingRaw(x, z) - 4) / 14, 0.45, 1);
    stalactites.push({ x, z, y: ceilingRaw(x, z), r: 1, rot: rng.next() * 6.28, scale: sc, key });
  }
  // stalagmites stand in groups near the walls and the columns, never on the paths
  const stalagmites: CaveSpot[] = [];
  for (let tries = 0; stalagmites.length < 34 && tries < 2500; tries++) {
    const g = stalagmites.length % 3 === 0 || !stalagmites.length;
    let x: number, z: number;
    if (g) {
      const a = rng.next() * Math.PI * 2, r = rng.range(14, 82);
      x = C + Math.cos(a) * r;
      z = C + Math.sin(a) * r;
    } else {
      const last = stalagmites[stalagmites.length - 1];
      const a = rng.next() * Math.PI * 2, r = rng.range(1.8, 3.6);
      x = last.x + Math.cos(a) * r;
      z = last.z + Math.sin(a) * r;
    }
    const s = sdf(x, z);
    if (s < 1.5 || s > 11 || lakeD(x, z) < 1.25 || onPath(x, z, 1)) continue;
    if (!clearOf(x, z, g ? 3 : 1.2, [...blockers, ...keep, ...stalagmites, ...crystals, ...strataAt])) continue;
    const v = rng.int(0, 3);
    const sc = rng.range(0.7, 1.3) * (g ? 1 : 0.75);
    stalagmites.push({ x, z, y: floorAt(x, z), r: [0.55, 0.85, 1.15, 0.7][v] * sc, rot: rng.next() * 6.28, scale: sc, key: `stalagmite_${v}` });
  }
  const mushrooms: CaveSpot[] = [];
  const shroomAt = (cx: number, cz: number, r0: number, r1: number, n: number) => {
    for (let tries = 0, got = 0; got < n && tries < 200; tries++) {
      const a = rng.next() * Math.PI * 2, rr = rng.range(r0, r1);
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      const s = sdf(x, z);
      if (s < 0.8 || lakeD(x, z) < 1.12 || onPath(x, z, 0.3) || Math.hypot(x - pool.x, z - pool.z) < pool.r * 1.3) continue;
      if (!clearOf(x, z, 1.4, [...blockers, ...mushrooms, ...stalagmites])) continue;
      mushrooms.push({ x, z, y: floorAt(x, z), r: 0.3, rot: rng.next() * 6.28, scale: rng.range(0.9, 1.8), key: `cave_mushrooms_${rng.int(0, 2)}` });
      got++;
    }
  };
  shroomAt(lake.x, lake.z, lake.r * 1.15, lake.r * 1.6, 13);
  shroomAt(pool.x, pool.z, pool.r * 1.35, pool.r * 2.4, 7);
  shroomAt(rooms[3].x, rooms[3].z, 4, 11, 5);
  shroomAt(rooms[4].x, rooms[4].z, 3, 10, 4);
  // bat roosts: a colony hanging from the vault over the middle of the cave
  const roosts: CaveSpot[] = [];
  for (let tries = 0; roosts.length < 9 && tries < 400; tries++) {
    const x = C + 4 + rng.range(-16, 16), z = C + 2 + rng.range(-16, 16);
    if (!crackFree(x, z, 3) || !clearOf(x, z, 2.2, roosts)) continue;
    roosts.push({ x, z, y: ceilingRaw(x, z) - 0.15, rot: rng.next() * 6.28 });
  }
  const dens: CaveSpot[] = [
    { x: C - 36, z: C - 18, r: 9 },
    { x: C + 36, z: C + 12, r: 9 },
  ];
  const crabBeds: CaveSpot[] = [];
  for (let k = 0; k < 3; k++) {
    const a = -1.9 + k * 0.9;
    crabBeds.push({ x: lake.x + Math.cos(a) * lake.r * 1.35, z: lake.z + Math.sin(a) * lake.r * 1.35, r: 6 });
  }
  // ------------------------------------------------------------ talus and lips (after every other spot, so they keep clear)
  // lips of hard bed weathered out over the riser under them: overhangs along the big halls' walls, laid at the
  // first riser three metres or more over the wall's foot, flush with the tread above it
  for (const [ri, r] of rooms.entries()) {
    if (r.box || ri === 3 || ri === 4) continue;
    const N = Math.round((Math.PI * (r.rx + r.rz)) / 8.5);
    for (let k = 0; k < N; k++) {
      const a = ((k + 0.5 + (h01(ri * 70 + k) - 0.5) * 0.5) / N) * Math.PI * 2;
      const w = toWall(r.x, r.z, Math.cos(a + r.rot), Math.sin(a + r.rot), 0.4);
      if (sdf(w.x, w.z) > 1.2 || !clearOf(w.x, w.z, 3, [...keep, ...strataAt]) || inCrack(w.x, w.z, cracks[2], 3) < 1 || lakeD(w.x, w.z) < 1.25) continue;
      const [nx, nz] = inward(w.x, w.z);
      const foot = floorAt(w.x, w.z);
      let prev = foot, got: { x: number; z: number; y: number } | null = null;
      for (let t = 0.25; t < 9; t += 0.25) {
        const qx = w.x - nx * t, qz = w.z - nz * t, hq = floorAt(qx, qz);
        if (hq - prev > 0.9 && hq - foot > 3) {
          got = { x: qx, z: qz, y: hq };
          break;
        }
        prev = hq;
      }
      if (!got || got.y > ceilingRaw(got.x, got.z) - 2.5) continue;
      set.push({ kind: 'lip', x: got.x, z: got.z, y: got.y + 0.03, rot: yawTo(nx, nz) + (h01(k * 5 + ri) - 0.5) * 0.25, v: (k + ri) % 3 });
    }
  }
  // talus: stones and spalls fallen off the walls, heaped along every wall foot between the set pieces, and the
  // odd stone out on the open floor (their own random stream: the spots above stay where they were)
  const trng = new RNG(seed * 53 + 11);
  const talusAt: { x: number; z: number; r?: number }[] = [];
  const busy = [...keep, ...strataAt, ...crystals.map((c) => ({ x: c.x, z: c.z, r: c.r })), ...stalagmites.map((c) => ({ x: c.x, z: c.z, r: (c.r ?? 1) * 0.8 })), ...mushrooms];
  for (const [ri, r] of rooms.entries()) {
    if (r.box) continue;
    const N = Math.round((Math.PI * (r.rx + r.rz)) / 3.4);
    for (let k = 0; k < N; k++) {
      if (h01(ri * 17 + k * 3) < 0.22) continue;
      const a = ((k + h01(ri * 130 + k) * 0.8) / N) * Math.PI * 2;
      const w = toWall(r.x, r.z, Math.cos(a + r.rot), Math.sin(a + r.rot), 0.3);
      if (sdf(w.x, w.z) > 1.0) continue;
      const [nx, nz] = inward(w.x, w.z);
      const out = 0.4 + h01(k * 7 + ri) * 1.5;
      const x = w.x + nx * out, z = w.z + nz * out;
      if (!clearOf(x, z, 1.5, [...busy, ...talusAt]) || lakeD(x, z) < 1.1 || onPath(x, z, 0.6) || inCrack(x, z, cracks[2], 2) < 1) continue;
      set.push({ kind: 'talus', x, z, y: floorAt(x, z) - 0.05, rot: h01(k + ri * 9) * 6.28, v: h01(k * 11 + ri * 3) < 0.55 ? 0 : 1, s: 0.8 + h01(k * 13 + ri) * 0.5 });
      talusAt.push({ x, z, r: 1 });
    }
  }
  for (let tries = 0, got = 0; got < 44 && tries < 700; tries++) {
    const x = C + trng.range(-72, 72), z = C + trng.range(-78, 78);
    const s = sdf(x, z);
    if (s < 4 || lakeD(x, z) < 1.12 || onPath(x, z, 0.8) || Math.hypot(x - pool.x, z - pool.z) < pool.r * 1.5) continue;
    if (!clearOf(x, z, 2.2, [...busy, ...talusAt])) continue;
    // a lone stone, now and then a couple more nearby
    const n = trng.chance(0.3) ? 2 : 1;
    for (let q = 0; q < n; q++) {
      const qx = x + (q ? trng.range(-1.4, 1.4) : 0), qz = z + (q ? trng.range(-1.4, 1.4) : 0);
      set.push({ kind: 'talus', x: qx, z: qz, y: floorAt(qx, qz) - 0.04, rot: trng.next() * 6.28, v: 2, s: trng.range(0.7, 1.35) });
      talusAt.push({ x: qx, z: qz, r: 0.6 });
    }
    got++;
  }
  return {
    seed, size: S, cx: C, cz: C, field, ceil, ceilingAt, sdf, lake, start, chute,
    exit: { x: lake.x, z: lake.z }, cracks, columns, roosts, dens, crabBeds, crystals, hanging, stalactites, stalagmites, mushrooms,
    set, keys, pool, ledge: LEDGE,
  };
}

// ============================================================================ runtime
const CAVE_PRESET: EnvPreset = {
  zenith: 0x5b8ad6, horizon: 0x24384a, ground: 0x0c0a10, sunColor: 0xffe0b0, sunIntensity: 2.4, sunElev: SUN_ELEV, sunAzim: SUN_AZIM,
  // a cool bounce fill from the cracks (the floor reads as sand, not a black sheet), warm light thrown back up off
  // the sunlit sand pools (walls and columns read as modelled rock in the dark, not black cut-outs), and a deep
  // blue-teal haze a little lighter than the far rock, so the hollow layers off into depth instead of going black
  hemiSky: 0x6e8cb4, hemiGround: 0x5c3f2c, hemiIntensity: 3.0, fog: 0x1a3243, fogNear: 4, fogFar: 118, exposure: 1, stars: 0, clouds: 0, cloudColor: 0x203040,
};

const lakeVert = /* glsl */ `
varying vec3 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const lakeFrag = /* glsl */ `
uniform float uTime, uLevel; uniform vec3 uDeep, uShallow, uGlow, uSky;
uniform sampler2D uHeight; uniform vec4 uHInfo;
uniform vec4 uRip[8];
uniform float uStir;
varying vec3 vW;
#include <fog_pars_fragment>
float h12(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main(){
  vec2 px = floor(vW.xz * 8.0) / 8.0;
  float g = texture2D(uHeight, vW.xz * uHInfo.x + uHInfo.y).r;
  float depth = clamp(uLevel - g, 0.0, 4.5) / 4.5;
  float w1 = sin(px.x * 0.9 + uTime * 0.7) * cos(px.y * 0.8 - uTime * 0.6);
  float w2 = sin(px.x * 2.3 - px.y * 1.7 + uTime * 1.3);
  // drip rings
  float ring = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 r = uRip[i];
    float age = uTime - r.z;
    if (age < 0.0 || age > 3.0 || r.w <= 0.0) continue;
    float d = distance(px, r.xy);
    float rad = age * 1.6;
    ring += smoothstep(0.18, 0.0, abs(d - rad)) * (1.0 - age / 3.0) * r.w;
  }
  vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.0, depth));
  col += (w1 * 0.025 + w2 * 0.02) * (1.0 + uStir * 3.0);
  // glowing plankton drifting below the surface, brighter where the water is stirred
  float pk = step(0.993 - uStir * 0.01, h12(floor(vW.xz * 6.0) + floor(uTime * 0.5 + h12(floor(vW.xz * 6.0)) * 7.0)));
  col += uGlow * pk * (0.6 + 0.4 * sin(uTime * 3.0 + vW.x));
  col += uGlow * ring * 0.55;
  float foam = smoothstep(0.1, 0.0, depth) * 0.5;
  col = mix(col, vec3(0.75, 0.85, 0.88), foam * 0.6);
  float fr = pow(1.0 - clamp(normalize(cameraPosition - vW).y, 0.0, 1.0), 4.0);
  col = mix(col, uSky, 0.1 + 0.45 * fr);
  gl_FragColor = vec4(col, mix(0.9, 0.7, foam));
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;

/**
 * A dusty sunbeam through a ceiling crack: the crack's ellipse (O + a·U + b·V, a, b in
 * [-1, 1]) swept along the light (L). Back faces of the enclosing parallelepiped; each
 * fragment marches its view ray in unit space, integrating the soft elliptical edge,
 * flickering caustic streaks, a fade toward the floor and slow drifting dust.
 */
function shaftMaterial(O: THREE.Vector3, U: THREE.Vector3, V: THREE.Vector3, L: THREE.Vector3, color: THREE.Color, density: number) {
  const M = new THREE.Matrix4().makeBasis(U.clone().multiplyScalar(2), V.clone().multiplyScalar(2), L).setPosition(O.clone().sub(U).sub(V));
  const inv = M.clone().invert();
  return new THREE.ShaderMaterial({
    uniforms: { uInv: { value: inv }, uTime: globalUniforms.uTime, uDensity: { value: density }, uColor: { value: color }, uK: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform mat4 uInv; uniform float uTime, uDensity, uK; uniform vec3 uColor;
      varying vec3 vW;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec3 rdW = vW - cameraPosition;
        float tEnd = length(rdW);
        rdW /= tEnd;
        vec3 ro = (uInv * vec4(cameraPosition, 1.0)).xyz;
        vec3 rd = (uInv * vec4(rdW, 0.0)).xyz + vec3(1e-6);
        vec3 ia = 1.0 / rd;
        vec3 ta = -ro * ia, tb = (1.0 - ro) * ia;
        vec3 tmn = min(ta, tb), tmx = max(ta, tb);
        float tn = max(max(tmn.x, tmn.y), max(tmn.z, 0.0));
        float tf = min(min(min(tmx.x, tmx.y), tmx.z), tEnd);
        if (tf <= tn) discard;
        float acc = 0.0;
        for (int i = 0; i < 10; i++) {
          float t = mix(tn, tf, (float(i) + 0.5) / 10.0);
          vec3 q = ro + rd * t;
          vec2 e2 = (q.xy - 0.5) * 2.0;
          float r = length(e2);
          float edge = 1.0 - smoothstep(0.25, 1.0, r);
          edge *= edge;
          float streak = 0.55 + 0.45 * vn(vec2(atan(e2.y, e2.x) * 3.0 + q.z * 0.6, uTime * 0.25));
          float along = smoothstep(0.0, 0.12, q.z) * (1.0 - smoothstep(0.45, 1.0, q.z)) * (0.55 + 0.45 * vn(vec2(q.z * 6.0 - uTime * 0.2, atan(e2.y, e2.x) * 2.0)));
          vec3 wp = cameraPosition + rdW * t;
          float dust = 0.65 + 0.35 * vn(wp.xz * 0.9 + vec2(uTime * 0.11, -uTime * 0.07) + wp.y * 0.3);
          acc += edge * streak * along * dust;
        }
        float a = acc / 10.0 * (tf - tn) * uDensity * uK;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    fog: false,
  });
}

interface Batch {
  mesh: THREE.InstancedMesh;
}

/** World-shaped runtime for the cave (see the header). */
export class CaveWorld {
  layout: CaveLayout;
  field: Heightfield;
  terrain: Terrain;
  ceiling: Terrain;
  env: Env;
  colliders = new Colliders();
  group = new THREE.Group();
  sand = new SandWaves();
  water: THREE.Mesh;
  center: THREE.Vector3;
  sunDir = caveSunDir();
  /** the parts of the World API other systems read */
  sa: { field: Heightfield; wind: { x: number; z: number }; waterLevel: number; zones: any[]; start: { x: number; z: number; heading: number }; env: string; size: number };
  props = null;
  activeZone = 0;
  unlockedZone = 0;
  storm: any;
  lights: THREE.PointLight[] = [];
  /** a light reserved for the boss (dark until the Olm surfaces; allocated up front so the light count never changes) */
  bossLight = new THREE.PointLight(0xdce8ff, 0, 24, 1.6);
  crystalLights: { light: THREE.PointLight; base: number; phase: number; flame: boolean }[] = [];
  shafts: { mesh: THREE.Mesh; O: THREE.Vector3; U: THREE.Vector3; V: THREE.Vector3; L: THREE.Vector3; exit: boolean }[] = [];
  /** the lake: drip ripples (x, z, start time, strength) and how stirred it is (the Olm) */
  ripples: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0));
  private rip = 0;
  stir = 0;
  private batches: Batch[] = [];
  private columnMeshes: THREE.Mesh[] = [];
  private crystalMat = makeVoxelMaterial({ emissiveStrength: 2.6 });
  /** the big set pieces wear the pixel-art material skin (BlockSkin) */
  private skinMat = makeVoxelMaterial({ pixel: { tex: pixelAtlas(), glsl: PIXEL_GLSL, near: 62, far: 110 } });
  private setMeshes: THREE.Mesh[] = [];
  private drops: { x: number; z: number; t: number; y: number; land: number }[] = [];
  private dripT = 0.5;
  private chuteT = 0;
  private _g = { x: 0, z: 0 };
  private time = 0;

  constructor(public scene: THREE.Scene, seed = 1) {
    const t0 = performance.now();
    const L = (this.layout = generateCave(seed));
    this.field = L.field;
    this.center = new THREE.Vector3(L.cx, 0, L.cz);
    this.sa = { field: L.field, wind: { x: 0.12, z: 0.05 }, waterLevel: CAVE_WATER, zones: [], start: L.start, env: 'cave', size: L.size };
    // ---- the sky light, ambient and atmosphere
    this.env = new Env(scene, 'underworld', seed);
    this.env.apply({ ...CAVE_PRESET });
    // dark but readable: a gentle lift keeps the rock's mid-tones, a strong cool rim cuts the hunter and his
    // foes off the walls, a moonlike sun rim where the shafts catch them
    ATMO.grade.p.x = 1.22;
    ATMO.grade.p.y = 0.055;
    globalUniforms.uLook.value.y = 0.62;
    globalUniforms.uLook.value.w = 1.05;
    this.env.shadowExtent = 100;
    this.env.sun.shadow.camera.far = 320;
    (this.env.sun.shadow as any).radius = 2.4;
    this.env.setWind(0.12, 0.05);
    this.env.setHazeFloor(-1);
    ATMO.shafts = 0.75;
    ATMO.u[10] = 6; // a deeper dust layer
    ATMO.u[11] = 0.3;
    scene.background = new THREE.Color(0x05080c);
    // ---- floor + mirrored ceiling
    this.terrain = new Terrain(L.field, this.sa.wind, this.sand, 1);
    this.ceiling = new Terrain(L.ceil, this.sa.wind, undefined, 2);
    this.ceiling.group.scale.y = -1;
    // the vault is cool, dark rock (no sun reaches it): tint the ceiling's strata down
    this.ceiling.material.color.setRGB(0.42, 0.42, 0.5);
    this.ceiling.group.name = 'cave-ceiling';
    this.group.add(this.terrain.group, this.ceiling.group);
    this.sand.ground = (x, z) => L.field.heightSmooth(x, z);
    scene.add(this.group);
    this.water = this.makeLake();
    this.group.add(this.water);
    this.dress();
    this.makeShafts();
    this.makeLights();
    this.storm = this.makeStorm();
    console.log(`[cave] generated in ${(performance.now() - t0).toFixed(0)} ms`);
  }

  // ------------------------------------------------------------ the World API
  surface = (x: number, z: number, out: SurfaceInfo): SurfaceInfo => {
    const f = this.field;
    const h = f.heightSmooth(x, z) + (this.sand.n ? this.sand.offset(x, z) : 0);
    if (h < CAVE_WATER - 0.05) {
      out.h = CAVE_WATER;
      out.drag = 0.04;
      out.speedMul = 0.78;
      out.kind = 'water';
      return out;
    }
    out.h = h;
    const m = f.matAt(x, z);
    if (m === MAT.ROCK || m === MAT.DARK_ROCK || m === MAT.CRYSTAL) {
      out.drag = 0.0;
      out.speedMul = 1.1;
      out.kind = 'hard';
    } else if (m === MAT.MUD) {
      out.drag = 0.03;
      out.speedMul = 0.8;
      out.kind = 'mud';
    } else {
      out.drag = 0.008;
      out.speedMul = 1;
      out.kind = 'sand';
    }
    return out;
  };
  groundAt = (x: number, z: number) => Math.max(this.field.heightAt(x, z) + (this.sand.n ? this.sand.offset(x, z) : 0), CAVE_WATER);
  groundSmooth = (x: number, z: number) => Math.max(this.field.heightSmooth(x, z) + (this.sand.n ? this.sand.offset(x, z) : 0), CAVE_WATER);
  normal = (x: number, z: number, out: THREE.Vector3) => {
    if (this.field.heightSmooth(x, z) < CAVE_WATER) return out.set(0, 1, 0);
    this.field.normalAt(x, z, out);
    if (this.sand.n) {
      const g = this.sand.grad(x, z, this._g);
      if (g.x !== 0 || g.z !== 0) {
        const hx = -out.x / out.y + g.x, hz = -out.z / out.y + g.z;
        out.set(-hx, 1, -hz).normalize();
      }
    }
    return out;
  };
  slope = (x: number, z: number) => this.field.slopeAt(x, z);
  ceilingAt(x: number, z: number) {
    return this.layout.ceilingAt(x, z);
  }
  /** sand physics: blasts dig craters with a rim (permanent) */
  deform(x: number, z: number, radius: number, depth: number) {
    const f = this.field;
    const r = f.res;
    const i0 = Math.max(1, Math.floor((x - radius * 1.6) / r)), i1 = Math.min(f.n - 2, Math.ceil((x + radius * 1.6) / r));
    const j0 = Math.max(1, Math.floor((z - radius * 1.6) / r)), j1 = Math.min(f.n - 2, Math.ceil((z + radius * 1.6) / r));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i * r - x, j * r - z) / radius;
        if (d > 1.6) continue;
        const k = i + j * f.n;
        const m = f.baseMat[k];
        const soft = m === MAT.ROCK || m === MAT.DARK_ROCK || m === MAT.CRYSTAL ? 0.12 : 1;
        f.base[k] += ((d < 1 ? -depth * (1 - d * d) : 0) + Math.exp(-((d - 1.1) ** 2) / 0.05) * depth * 0.35) * soft;
      }
    f.recompute(x - radius * 1.7, z - radius * 1.7, x + radius * 1.7, z + radius * 1.7);
  }
  /** a random open floor point (not in the lake, away from the walls), or null */
  openSpot(rng: () => number, near?: { x: number; z: number }, rMin = 0, rMax = 60, wall = 6) {
    const L = this.layout;
    for (let t = 0; t < 40; t++) {
      const a = rng() * Math.PI * 2, r = rMin + rng() * (rMax - rMin);
      const x = (near?.x ?? L.cx) + Math.cos(a) * r, z = (near?.z ?? L.cz) + Math.sin(a) * r;
      if (L.sdf(x, z) < wall || this.field.heightAt(x, z) < CAVE_WATER + 0.1) continue;
      let hit = false;
      this.colliders.query(x, z, 3, (c) => {
        if (c.enabled && c.solid && Math.hypot(c.x - x, c.z - z) < c.r + 1.2) hit = true;
      });
      if (!hit) return { x, z, y: this.groundAt(x, z) };
    }
    return null;
  }

  /** the storm stub: the cave walls are the "storm" (keeps enemies and bosses inside) */
  private makeStorm() {
    const L = this.layout;
    return {
      strength: 0,
      near: 0,
      focusSdf: 999,
      wind: { x: 0, z: 0 },
      sdf: (x: number, z: number) => L.sdf(x, z) - 3,
      inward: (x: number, z: number, out: { x: number; z: number }) => {
        const dx = L.cx - x, dz = L.cz - z;
        const l = Math.hypot(dx, dz) || 1;
        out.x = dx / l;
        out.z = dz / l;
        return out;
      },
      devilDamageAt: () => 0,
      spawnDevil: () => {},
      strike: () => {},
      randomPointNear: (x: number, z: number) => ({ x, z }),
      update: () => {},
      bindAudio: () => {},
      dispose: () => {},
    };
  }

  // ------------------------------------------------------------ visuals
  private makeLake() {
    const f = this.field;
    const N = 256;
    const data = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) data[i + j * N] = f.heightAt((i / (N - 1)) * f.size, (j / (N - 1)) * f.size);
    const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.FloatType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const L = this.layout.lake;
    const R = L.r * 1.6;
    const mat = new THREE.ShaderMaterial({
      vertexShader: lakeVert,
      fragmentShader: lakeFrag,
      transparent: true,
      fog: true,
      uniforms: {
        ...atmoFogUniforms(),
        uTime: globalUniforms.uTime,
        uDeep: { value: new THREE.Color(0x03141c) },
        uShallow: { value: new THREE.Color(0x0e4a58) },
        uGlow: { value: new THREE.Color(0x6af6ff) },
        uSky: { value: new THREE.Color(0x203848) },
        uHeight: { value: tex },
        uHInfo: { value: new THREE.Vector4(1 / f.size, 0, 0, 0) },
        uLevel: { value: CAVE_WATER },
        uRip: { value: this.ripples },
        uStir: { value: 0 },
      },
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2, 1, 1), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(L.x, CAVE_WATER, L.z);
    m.renderOrder = 3;
    return m;
  }

  /** instanced set dressing + colliders */
  private dress() {
    const L = this.layout;
    const groups = new Map<string, CaveSpot[]>();
    const add = (list: CaveSpot[], tag: string) => {
      for (const s of list) {
        const k = tag + '|' + s.key;
        let g = groups.get(k);
        if (!g) groups.set(k, (g = []));
        g.push(s);
      }
    };
    add(L.crystals, 'floor');
    add(L.stalagmites, 'floor');
    add(L.mushrooms, 'floor');
    add(L.stalactites, 'ceil');
    add(L.hanging, 'hang');
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    const yq = new THREE.Quaternion();
    for (const [k, list] of groups) {
      const [tag, key] = k.split('|');
      const e = modelEntry(key);
      if (!e) continue;
      const sm = e() as { model: VoxelModel; voxelSize: number };
      if (!sm?.model) continue;
      let pivot: [number, number, number] | 'bottom' = 'bottom';
      if (tag === 'ceil') pivot = [0, 0, 0];
      const geo = buildVoxelGeometry(sm.model, { voxelSize: sm.voxelSize, pivot });
      const crystal = key.startsWith('cave_crystal') || key.startsWith('cave_mushrooms');
      const mesh = new THREE.InstancedMesh(geo, crystal ? this.crystalMat : sharedVoxelMaterial, list.length);
      ensureInstFx(mesh);
      mesh.castShadow = tag !== 'ceil';
      mesh.receiveShadow = true;
      list.forEach((s, i) => {
        const S = s.scale ?? 1;
        yq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.rot ?? 0);
        if (tag === 'floor') {
          p.set(s.x, (s.y ?? this.field.heightAt(s.x, s.z)) - 0.08 * S, s.z);
          q.copy(yq);
        } else if (tag === 'ceil') {
          p.set(s.x, (s.y ?? 30) + 0.4, s.z);
          q.copy(yq);
        } else {
          p.set(s.x, (s.y ?? 30) + 0.3, s.z);
          q.copy(yq).multiply(flip);
        }
        sc.set(S, S, S);
        m4.compose(p, q, sc);
        mesh.setMatrixAt(i, m4);
        if (tag === 'floor' && !key.startsWith('cave_mushrooms') && (s.r ?? 0) > 0.4) this.colliders.circle(s.x, s.z, (s.r ?? 1) * 0.85, p.y - 0.5, p.y + 3 * S, { tag: 'cave', bullets: true, solid: true, data: { material: 'rock' } });
      });
      mesh.instanceMatrix.needsUpdate = true;
      this.group.add(mesh);
      this.batches.push({ mesh });
    }
    // the flowstone columns: one sculpted model each, floor to vault
    L.columns.forEach((c, i) => {
      const g = this.field.heightAt(c.x, c.z);
      const H = L.ceilingAt(c.x, c.z) - g + 1.5;
      const sm = caveColumn(H, c.r * 0.62, i * 5 + 1);
      const mesh = new THREE.Mesh(buildVoxelGeometry(sm.model, { voxelSize: sm.voxelSize, pivot: [0, 0, 0] }), sharedVoxelMaterial);
      mesh.position.set(c.x, g - 0.3, c.z);
      mesh.rotation.y = i * 1.7;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.columnMeshes.push(mesh);
      this.colliders.circle(c.x, c.z, c.r * 0.62 * 0.75 + 0.4, -5, 80, { tag: 'cave', bullets: true, solid: true, data: { material: 'rock' } });
    });
    this.dressSet();
  }

  /** the hand-placed set pieces (generateCave lays them out), their colliders and the still pool's water */
  private dressSet() {
    const L = this.layout;
    type Def = { sm: () => SetModel; skin?: SkinHint; shadow?: boolean; extra?: { sm: () => SetModel; off?: [number, number, number] }[] };
    const DEF: Record<string, Def> = {
      tomb: { sm: tombDoor, skin: 'glyph' },
      column: { sm: fallenColumn, skin: 'glyph' },
      shrine: { sm: shrineNiche, skin: 'glyph', extra: [{ sm: shrineOfferings }] },
      pool: { sm: () => poolRim(L.pool.r), skin: 'rock' },
      mine0: { sm: () => mineSet(0), skin: 'wood', extra: [{ sm: mineLantern, off: mineSet(0).hook as [number, number, number] }] },
      mine1: { sm: () => mineSet(1), skin: 'wood' },
      mine2: { sm: () => mineSet(2), skin: 'wood' },
      rails: { sm: () => mineRails(), skin: 'wood' },
      roots0: { sm: () => rootCurtain(0) },
      roots1: { sm: () => rootCurtain(1) },
      roots2: { sm: () => rootCurtain(2) },
      strata0: { sm: () => strataStack(0), skin: 'rock' },
      strata1: { sm: () => strataStack(1), skin: 'rock' },
      strata2: { sm: () => strataStack(2), skin: 'rock' },
      rubble0: { sm: () => rubblePile(0), skin: 'rock' },
      rubble1: { sm: () => rubblePile(1), skin: 'rock' },
      talus0: { sm: () => talus(0) },
      talus1: { sm: () => talus(1) },
      talus2: { sm: () => talus(2) },
      lip0: { sm: () => ledgeLip(0), skin: 'rock' },
      lip1: { sm: () => ledgeLip(1), skin: 'rock' },
      lip2: { sm: () => ledgeLip(2), skin: 'rock' },
    };
    const groups = new Map<string, CaveSetPiece[]>();
    for (const p of L.set) {
      const k = p.kind === 'mine' || p.kind === 'roots' || p.kind === 'strata' || p.kind === 'rubble' || p.kind === 'talus' || p.kind === 'lip' ? p.kind + (p.v ?? 0) : p.kind;
      let g = groups.get(k);
      if (!g) groups.set(k, (g = []));
      g.push(p);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const place = (sm: SetModel, skin: SkinHint | undefined, list: CaveSetPiece[], off: [number, number, number] = [0, 0, 0], shadow = true) => {
      const geo = skin
        ? buildSkinGeometry(sm.model, { voxelSize: sm.voxelSize, pivot: [0, 0, 0], hint: skin, layerOf: sm.layerOf })
        : buildVoxelGeometry(sm.model, { voxelSize: sm.voxelSize, pivot: [0, 0, 0] });
      if (off[0] || off[1] || off[2]) geo.translate(off[0], off[1], off[2]);
      const mat = skin ? this.skinMat : sharedVoxelMaterial;
      let mesh: THREE.Mesh;
      if (list.length === 1) {
        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(list[0].x, list[0].y, list[0].z);
        mesh.rotation.y = list[0].rot;
        mesh.scale.setScalar(list[0].s ?? 1);
      } else {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        ensureInstFx(im);
        list.forEach((p, i) => {
          q.setFromAxisAngle(Y, p.rot);
          m4.compose(pos.set(p.x, p.y, p.z), q, p.s ? sc.setScalar(p.s) : one);
          im.setMatrixAt(i, m4);
        });
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        mesh = im;
      }
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.setMeshes.push(mesh);
    };
    for (const [k, list] of groups) {
      const d = DEF[k];
      if (!d) continue;
      place(d.sm(), d.skin, list, [0, 0, 0], d.shadow ?? true);
      for (const e of d.extra ?? []) place(e.sm(), undefined, list, e.off ?? [0, 0, 0], true);
    }
    // colliders: in each piece's own frame (x across, z out of its front), circles on the ground
    const solid = (p: CaveSetPiece, lx: number, lz: number, r: number, h: number, material = 'rock') => {
      const c = Math.cos(p.rot), s = Math.sin(p.rot);
      this.colliders.circle(p.x + lx * c + lz * s, p.z - lx * s + lz * c, r, p.y - 0.5, p.y + h, { tag: 'cave', bullets: true, solid: true, data: { material } });
    };
    for (const p of L.set) {
      if (p.kind === 'tomb') {
        for (const lx of [-4.6, -3.4, -2.2, 2.2, 3.4, 4.6]) solid(p, lx, -0.8, 1.0, 8);
        solid(p, 0, -1.9, 1.0, 5);
        solid(p, 3.75, 1.55, 0.8, 1);
      } else if (p.kind === 'column') {
        solid(p, 0, 0, 1.1, 2.9);
        for (let t = 1.4; t <= 4.6; t += 0.8) solid(p, t, 0.25 + ((t - 1) / 3.7) * 0.7, 0.72, 1.45);
        solid(p, 5.7, 1.65, 0.75, 1.4);
        solid(p, 7.9, 0.62, 1.05, 2.1);
      } else if (p.kind === 'shrine') {
        solid(p, 0, 0.55, 0.95, 0.9);
        for (const lx of [-1.6, 0, 1.6]) solid(p, lx, -1.0, 0.9, 4.4);
      } else if (p.kind === 'mine') {
        for (const lx of [-2.12, 2.12]) solid(p, lx, 0, 0.3, 4.6, 'wood');
      } else if (p.kind === 'strata') {
        solid(p, 0, 0, [1.7, 2.6, 1.9][p.v ?? 0], [9, 3.2, 6][p.v ?? 0]);
        if (p.v === 1) for (const lx of [-2.2, 2.2]) solid(p, lx, 0, 1.4, 3);
      } else if (p.kind === 'rubble') solid(p, 0, 0, 1.2, 1.1);
    }
    // the still pool: the lake's water (same shader, same drips) in the rimstone basin
    const pl = L.pool;
    const shape = new THREE.Shape();
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const r = pl.r * 0.97 * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5 + 2) + 0.02 * Math.sin(a * 9));
      // (x, -z) in the shape: rotateX(-90deg) turns it back to the rim's own (x, z) frame, facing up
      if (k === 0) shape.moveTo(Math.cos(a) * r, -Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, -Math.sin(a) * r);
    }
    const pg = new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2);
    const pw = new THREE.Mesh(pg, this.water.material);
    pw.position.set(pl.x, CAVE_WATER, pl.z);
    pw.rotation.y = L.set.find((p) => p.kind === 'pool')?.rot ?? 0;
    pw.renderOrder = 3;
    this.group.add(pw);
    this.setMeshes.push(pw);
  }

  private makeShafts() {
    const L = this.layout;
    const col = new THREE.Color(1.0, 0.86, 0.62);
    for (const k of L.cracks) {
      const top = L.ceilingAt(k.x + Math.cos(k.rot) * (k.hl + 2), k.z + Math.sin(k.rot) * (k.hl + 2));
      const O = new THREE.Vector3(k.x, top + 2, k.z);
      const U = new THREE.Vector3(Math.cos(k.rot), 0, Math.sin(k.rot)).multiplyScalar(k.hl * 0.9);
      const V = new THREE.Vector3(-Math.sin(k.rot), 0, Math.cos(k.rot)).multiplyScalar(k.hw * 1.1);
      const drop = top + 4 - this.field.heightAt(k.x, k.z);
      const Ld = this.sunDir.clone().multiplyScalar(-drop / this.sunDir.y);
      const geo = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
      const M = new THREE.Matrix4().makeBasis(U.clone().multiplyScalar(2), V.clone().multiplyScalar(2), Ld).setPosition(O.clone().sub(U).sub(V));
      geo.applyMatrix4(M);
      const mesh = new THREE.Mesh(geo, shaftMaterial(O, U, V, Ld, col.clone(), k.exit ? 0.032 : 0.024));
      mesh.renderOrder = 10;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.shafts.push({ mesh, O, U, V, L: Ld, exit: !!k.exit });
    }
  }

  private makeLights() {
    const L = this.layout;
    this.bossLight.position.set(L.lake.x, 4, L.lake.z);
    this.group.add(this.bossLight);
    // one key per area, set with its set piece: the shrine's lamps, the drift's lantern, the crystal
    // alcove's great cluster, the ledge's violet crystals (the shafts and the lake light the rest)
    for (const k of L.keys) {
      const light = new THREE.PointLight(k.color, k.intensity, k.range, 1.6);
      light.position.set(k.x, k.y, k.z);
      this.group.add(light);
      this.crystalLights.push({ light, base: light.intensity, phase: Math.random() * 6.28, flame: !!k.flame });
    }
    // warm pools: the sunlit sand under each sky crack throws amber light back out over the floor, the walls
    // and whoever rides through it (a GI-like bounce, so the shafts light their surroundings, not just a spot)
    for (const k of L.cracks) {
      const light = new THREE.PointLight(0xffb27a, k.exit ? 70 : 50, k.exit ? 26 : 21, 1.5);
      light.position.set(k.x, Math.max(this.field.heightAt(k.x, k.z), CAVE_WATER) + 3.2, k.z);
      this.group.add(light);
      this.lights.push(light);
    }
    for (const a of [0.6]) {
      const light = new THREE.PointLight(0x40d8e8, 95, 48, 1.5);
      light.position.set(L.lake.x + Math.cos(a) * L.lake.r * 0.2, CAVE_WATER + 2.2, L.lake.z + Math.sin(a) * L.lake.r * 0.2);
      this.group.add(light);
      this.lights.push(light);
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt: number, focus: THREE.Vector3, time: number, fx: any) {
    this.time = time;
    this.sand.update(dt);
    this.terrain.update(focus, 4);
    this.ceiling.update(focus, 3);
    this.env.update(this.center, dt, time);
    ATMO.u[13] = -1;
    // crystals breathe
    for (const c of this.crystalLights)
      c.light.intensity = c.flame ? c.base * (0.86 + 0.08 * Math.sin(time * 11 + c.phase) + 0.06 * Math.sin(time * 23.7 + c.phase * 2)) : c.base * (0.86 + 0.14 * Math.sin(time * 0.9 + c.phase));
    // the lake: stir decays
    this.stir = Math.max(0, this.stir - dt * 0.25);
    (this.water.material as THREE.ShaderMaterial).uniforms.uStir.value = this.stir;
    if (fx) {
      this.chute(dt, fx);
      this.drips(dt, focus, fx);
      this.motes(dt, focus, fx);
    }
  }

  /** a ripple ring on the lake (drips, splashes, the Olm) */
  ripple(x: number, z: number, strength = 1) {
    const r = this.ripples[this.rip++ % this.ripples.length];
    r.set(x, z, this.time, strength);
  }

  /** sand trickling down the chute onto the mound */
  private chute(dt: number, fx: any) {
    const c = this.layout.chute;
    this.chuteT -= dt;
    if (this.chuteT > 0) return;
    this.chuteT = 0.05;
    const top = c.top - 1;
    fx.p.emit({ pos: { x: c.x, y: top, z: c.z }, count: 3, vel: { x: 0, y: -3, z: 0 }, spread: 0.6, jitter: c.r * 0.6, gravity: 9.8, drag: 0.1, life: [2.2, 3.2], size: [0.06, 0.1], sprite: 'dot3', color: [0xd8b47c, 0xc89c64, 0xe6c48e], ground: true });
    if (Math.random() < 0.25) fx.p.emit({ pos: { x: c.x, y: top - 2, z: c.z }, count: 1, vel: { x: 0, y: -2.5, z: 0 }, spread: 0.3, jitter: c.r * 0.5, life: [2.5, 3.5], size: [0.6, 1.4], sprite: ['puff0', 'puff1'], color: 0xb8925e, alpha: 0.3, drag: 0.6 });
  }

  /** water dripping from the stalactites near the hunter: drops fall, the lake rings, the sand darkens */
  private drips(dt: number, focus: THREE.Vector3, fx: any) {
    this.dripT -= dt;
    if (this.dripT <= 0) {
      this.dripT = 0.12 + Math.random() * 0.35;
      const st = this.layout.stalactites;
      const s = st[Math.floor(Math.random() * st.length)];
      if (s && Math.hypot(s.x - focus.x, s.z - focus.z) < 48) {
        const len = 3 * (s.scale ?? 1);
        const y0 = (s.y ?? 30) - len;
        const g = this.groundAt(s.x, s.z);
        const h = Math.max(0.5, y0 - g);
        const tFall = Math.sqrt((2 * h) / 9.8);
        fx.p.emit({ pos: { x: s.x, y: y0, z: s.z }, count: 1, vel: { x: 0, y: 0, z: 0 }, gravity: 9.8, life: [tFall, tFall], size: [0.05, 0.08], sprite: 'dot3', color: 0xd6f0ff, stretch: 0.03 });
        this.drops.push({ x: s.x, z: s.z, t: tFall, y: g, land: 0 });
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t -= dt;
      if (d.t > 0) continue;
      this.drops.splice(i, 1);
      if (d.y <= CAVE_WATER + 0.02) {
        this.ripple(d.x, d.z, 0.8);
        fx.p.emit({ pos: { x: d.x, y: CAVE_WATER + 0.05, z: d.z }, count: 5, spread: 1.2, up: 1.8, gravity: 9, life: [0.3, 0.6], size: [0.04, 0.03], sprite: 'dot3', color: [0xd6f0ff, 0x8ad8f0] });
      } else fx.p.emit({ pos: { x: d.x, y: d.y + 0.04, z: d.z }, count: 4, spread: 0.9, up: 1.2, gravity: 9, life: [0.2, 0.4], size: [0.04, 0.03], sprite: 'dot3', color: [0xd6f0ff, 0xb8a080], ground: true });
    }
  }

  /** dust motes glittering inside the light shafts */
  private motes(dt: number, focus: THREE.Vector3, fx: any) {
    for (const s of this.shafts) {
      if (Math.hypot(s.O.x - focus.x, s.O.z - focus.z) > 70 || Math.random() > dt * 10) continue;
      const a = (Math.random() * 2 - 1) * 0.7, b = (Math.random() * 2 - 1) * 0.7, t = 0.15 + Math.random() * 0.75;
      const p = s.O.clone().addScaledVector(s.U, a).addScaledVector(s.V, b).addScaledVector(s.L, t);
      fx.p.emit({ pos: p, count: 1, vel: { x: 0.1, y: -0.05, z: 0.06 }, jitter: 0.2, gravity: -0.01, drag: 0.2, life: [3, 5], size: [0.04, 0.05], sprite: 'dot3', color: [0xfff0c8, 0xffe0a0], additive: true, alpha: 0.9 });
    }
  }

  dispose() {
    this.terrain.dispose();
    this.ceiling.dispose();
    for (const b of this.batches) b.mesh.geometry.dispose();
    for (const m of this.columnMeshes) m.geometry.dispose();
    for (const m of this.setMeshes) if (m !== this.water) m.geometry.dispose();
    this.skinMat.dispose();
    for (const s of this.shafts) {
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
    }
    this.water.geometry.dispose();
    (this.water.material as THREE.Material).dispose();
    this.crystalMat.dispose();
    this.group.removeFromParent();
    this.env.dispose();
  }
}
