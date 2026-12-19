// STATUS ART: the run HUD's status wells (poison, bleeding, burning, curse, slow) show a small sculpted 3D
// piece each, photographed and inked by the item illustrator (ui/ItemArt, key 'hud:<id>'), like the
// pockets' consumables. Sculpted in centimetres with the sculpt kit at 4 voxels a cm, so every form tapers:
//   poison  a fat drop of Serket's venom, its tip curling over, bubbles rising in the green glass
//   bleed   a heavy blood drop with a second one falling after it
//   burn    a flame of three licking tongues, a white-hot heart, orange body, red edges
//   curse   a little violet-cursed skull, cracked, its sockets lit
//   slow    an hourglass in a turned wooden frame, its teal sand nearly run down
//   mark    the tin star (the pocket's own model)
import * as THREE from 'three';
import { VoxelModel, VF } from '../../engine/voxel/VoxelModel';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { Sc, clamp, lerp, sstep, spline, distPoly, shadeRamps } from '../models/characters/sculpt';
import type { V3 } from '../../engine/voxel/Rig';
import type { Ramp } from '../models/style';
import { consumable } from '../models/characters/consumables';
import { registerArtKind, type ArtSubject } from './ItemArt';
import type { StatusId } from '../combat/Status';

const K = 4;
const ramp = (base: number, shade: number, hi: number, dark: number): Ramp => ({ base, shade, hi, dark });
const E = VF.EMISSIVE;

/** a drop's outline: radius at height y (a round belly, a tapering neck, a fine tip at `tip`) */
function dropR(y: number, R: number, tip: number) {
  if (y < -R) return 0;
  if (y <= 0) return Math.sqrt(Math.max(0, R * R - y * y));
  const t = clamp(y / tip, 0, 1);
  return R * Math.pow(1 - t, 1.35) * (1 - 0.18 * Math.sin(t * Math.PI));
}

function venom(): VoxelModel {
  const m = new Sc('status_poison', K);
  const G = ramp(0x5ec22a, 0x2f7a18, 0xc8ff7a, 0x163a0c);
  const R = 3.1, TIP = 5.6;
  // the tip leans and curls over to the right as it rises
  const lean = (y: number) => (y > 0 ? Math.pow(y / TIP, 2.2) * 1.5 : 0);
  m.region([-R - 0.2, -R - 0.2, -R - 0.2], [R + 1.8, TIP + 0.4, R + 0.2], (x, y, z) => Math.hypot(x - lean(y), z * 1.08) <= dropR(y, R, TIP), (x, y, z) => {
    const r = Math.hypot(x - lean(y), z);
    const rim = dropR(y, R, TIP) - r;
    // a lit upper-left face, a deeper core seen through the glass, a bright rim catching the sky
    if (z > 0.9 && x < -0.5 && y > -1.2 && y < 1.4) return G.hi;
    if (rim < 0.45) return y < -1.5 ? G.dark : G.shade;
    return y < -0.8 ? 0x3e9a1e : G.base;
  }, { flags: E | VF.SOFTAO });
  // bubbles rising inside, pressed against the near face
  for (const [x, y, r] of [[0.9, -1.4, 0.55], [1.5, 0.2, 0.36], [0.5, 1.3, 0.28], [-0.9, -2.1, 0.3]] as [number, number, number][]) {
    const z = Math.sqrt(Math.max(0, dropR(y, R, TIP) ** 2 - x * x)) - 0.25;
    m.ell([x, y, z], [r, r, r * 0.7], 0xeaffc0, { mode: 'paint', flags: E });
  }
  // a small drop shaken off the side
  m.ell([R + 0.9, -2.2, 0.4], [0.7, 0.85, 0.7], (x, y) => (y > -1.9 && x < R + 0.8 ? G.hi : G.base), { flags: E });
  return m.m;
}

function blood(): VoxelModel {
  const m = new Sc('status_bleed', K);
  const B = ramp(0xb81a12, 0x7a0c08, 0xff7a5a, 0x3a0404);
  const R = 3.0, TIP = 5.4;
  const drop = (cx: number, cy: number, s: number) =>
    m.region([cx - R * s - 0.2, cy - R * s - 0.2, -R * s - 0.2], [cx + R * s + 0.2, cy + TIP * s + 0.2, R * s + 0.2], (x, y, z) => Math.hypot(x - cx, z) <= dropR(y - cy, R * s, TIP * s), (x, y, z) => {
      const r = Math.hypot(x - cx, z), rim = dropR(y - cy, R * s, TIP * s) - r;
      if (z > 0.75 * s && x - cx < -0.35 * s && y - cy > -1.4 * s && y - cy < 1.5 * s) return B.hi;
      if (rim < 0.4) return y - cy < -1.2 * s ? B.dark : B.shade;
      return B.base;
    }, { flags: VF.METAL });
  drop(-0.6, 0.6, 1);
  // the next one, falling after it
  drop(2.6, -3.2, 0.42);
  // a glossy streak running down the big drop's shoulder
  m.region([-3, -1, 1], [0, 3, 3.2], (x, y, z) => Math.abs(x + 1.75 + (y - 1) * 0.35) < 0.22 && y > -0.6 && y < 2.2 && z > 1.2, 0xffd0c0, { mode: 'paint' });
  return m.m;
}

function flame(): VoxelModel {
  const m = new Sc('status_burn', K);
  // three tongues: (base x, height, width, sway phase)
  const tongues: [number, number, number, number][] = [[0, 9.5, 2.9, 0], [-1.9, 6.2, 1.7, 1.7], [2.0, 6.8, 1.6, -1.2]];
  const fl = (x: number, y: number, z: number) => {
    let best = 1e9;
    for (const [bx, H, W, ph] of tongues) {
      const t = (y + 2.6) / H;
      if (t < 0 || t > 1) continue;
      const cx = bx + Math.sin(t * 3.1 + ph) * 0.9 * t + (bx === 0 ? Math.pow(t, 2) * 0.8 : bx * 0.25 * t);
      // a round bulb at the foot narrowing to a licking point
      const w = W * (t < 0.22 ? Math.sqrt(1 - Math.pow((0.22 - t) / 0.22, 2)) : Math.pow(1 - (t - 0.22) / 0.78, 1.15)) + 0.12;
      const d = Math.hypot(x - cx, z * 1.25) / w;
      best = Math.min(best, d);
    }
    return best;
  };
  m.region([-4.6, -2.8, -3], [4.6, 7.4, 3], (x, y, z) => fl(x, y, z) <= 1, (x, y, z) => {
    const d = fl(x, y, z);
    const h = (y + 2.6) / 9.5;
    if (d < 0.42 && h < 0.55) return 0xfff8dc;
    if (d < 0.62 && h < 0.75) return 0xffd65a;
    if (d < 0.86) return 0xff8a1c;
    return 0xd8361a;
  }, { flags: E });
  // embers flicking off the side
  for (const [x, y, r] of [[-3.6, 4.6, 0.35], [3.4, 5.8, 0.3], [-0.8, 8.0, 0.28]] as [number, number, number][]) m.ell([x, y, 0.3], [r, r * 1.3, r], 0xffc040, { flags: E });
  return m.m;
}

function skull(): VoxelModel {
  const m = new Sc('status_curse', K);
  const BN = ramp(0xe6d8bc, 0xb4a07e, 0xfff6e0, 0x6a5a44);
  const bone = (x: number, y: number, z: number) => (y > 1.8 && x < -0.6 && z > 0.6 ? BN.hi : y < -1.8 ? BN.shade : BN.base);
  // cranium, a little wider at the temples, the brow ridge, cheekbones, then the upper jaw
  m.ell([0, 1.2, 0], [3.0, 2.9, 2.9], bone);
  m.ell([0, -1.0, 0.7], [2.3, 1.8, 2.1], bone);
  for (const s of [-1, 1]) m.ell([s * 1.8, -0.6, 1.2], [0.9, 0.8, 1.0], bone);
  m.rbox([0, -2.6, 1.1], [1.6, 0.55, 1.1], 0.4, bone);
  // the sockets (lozenge-cut, leaning in), the nose and the teeth
  for (const s of [-1, 1]) {
    m.region([s * 1.05 - 1.1, -0.6, 1.0], [s * 1.05 + 1.1, 1.4, 3.6], (x, y, z) => Math.abs(x - s * 1.05) / 0.95 + Math.abs(y - 0.35) / 0.85 <= 1 + (x * s > 1.2 ? -0.15 : 0) && z > 1.2, 0, { mode: 'carve' });
    m.walls([s * 1.05 - 1.3, -0.8, 0], [s * 1.05 + 1.3, 1.6, 3.6], (x, y, z) => Math.abs(x - s * 1.05) / 0.95 + Math.abs(y - 0.35) / 0.85 <= 1.05 && z > 1.0, 0x8a3cff, E | VF.GLOW);
  }
  m.region([-0.6, -1.7, 1.5], [0.6, -0.6, 3.6], (x, y, z) => Math.abs(x) < 0.5 * (1 - (y + 1.7) / 1.3) + 0.12 && z > 1.6, 0, { mode: 'carve' });
  m.walls([-0.8, -1.9, 1], [0.8, -0.4, 3.6], (x, y, z) => Math.abs(x) < 0.5 * (1 - (y + 1.7) / 1.3) + 0.2 && z > 1.5 && y > -1.8 && y < -0.5, BN.dark);
  m.region([-1.6, -3.2, 1.6], [1.6, -2.2, 2.4], (x, y, z) => z > 1.85 && y < -2.25 && Math.abs(((x + 1.6) / 0.53) % 1 - 0.5) > 0.38, BN.dark, { mode: 'paint' });
  // a crack across the crown
  const crack: V3[] = [[-0.4, 4.0, 1.6], [0.3, 3.2, 2.2], [0.0, 2.6, 2.6], [0.7, 1.9, 2.8]];
  m.region([-1.4, 1.4, 0], [1.6, 4.2, 3.2], (x, y, z) => distPoly([x, y, z], crack) < 0.22, 0x4a3a2c, { mode: 'paint' });
  // a violet wisp curling up off the crown
  const wisp = spline([[0.6, 3.9, 0.2], [1.6, 4.9, 0.4], [1.0, 6.0, 0.2], [1.9, 7.0, 0.1]], 6);
  m.path(wisp, (t) => lerp(0.42, 0.12, t), 0xb06aff, { flags: E });
  shadeRamps(m.m, [BN], true);
  return m.m;
}

function hourglass(): VoxelModel {
  const m = new Sc('status_slow', K);
  const WD = ramp(0x9a6232, 0x6e4220, 0xcc8a4c, 0x3a2210);
  const GL = 0xcfe8f0, SAND = 0x5ad8c4, SANDD = 0x2c9a8c;
  const H = 3.4; // half height of the glass
  const prof = (y: number) => 0.38 + 1.75 * Math.pow(Math.abs(y) / H, 0.7) * (1 - Math.pow(Math.abs(y) / H, 6) * 0.35);
  // the glass: a thin shell, the sand filling the bottom bulb (a heap) and a last cone up top, the thread between
  m.region([-2.4, -H, -2.4], [2.4, H, 2.4], (x, y, z) => {
    const r = Math.hypot(x, z), p = prof(y);
    return r <= p && r >= p - 0.32;
  }, (x, y, z) => (z > 0.8 && x < -0.3 && Math.abs(y) > 0.8 ? 0xffffff : GL), { flags: VF.SOFTAO | VF.METAL });
  m.region([-2.2, -H, -2.2], [2.2, H, 2.2], (x, y, z) => {
    const r = Math.hypot(x, z), p = prof(y) - 0.3;
    if (r > p) return false;
    if (y < 0) return y < -H + 1.7 - r * 0.55;
    return y > H - 0.9 + r * 0.2 && y < H - 0.2;
  }, (x, y) => (y < -2.6 || y > 0 ? SANDD : SAND), { flags: E });
  m.cap([0, -0.2, 0], [0, -1.9, 0], 0.14, 0.14, SAND, { flags: E });
  // turned wooden caps and three twisted posts
  for (const s of [-1, 1]) {
    m.region([-2.9, s * H - 0.6, -2.9], [2.9, s * H + 0.6, 2.9], (x, y, z) => {
      const r = Math.hypot(x, z), u = (y - s * H) * s;
      return u > -0.1 && u < 0.55 && r < 2.75 - (u > 0.35 ? 0.3 : 0);
    }, (x, y) => ((y - s * H) * s > 0.35 ? WD.hi : WD.base));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    m.region([-2.8, -H, -2.8], [2.8, H, 2.8], (x, y, z) => {
      const px = Math.cos(a) * 2.25, pz = Math.sin(a) * 2.25;
      return Math.hypot(x - px, z - pz) < 0.3 + 0.08 * Math.cos(y * 5);
    }, (x, y) => (Math.cos(y * 5) > 0.3 ? WD.hi : WD.base));
  }
  shadeRamps(m.m, [WD], true);
  return m.m;
}

const MAKERS: Partial<Record<StatusId, () => VoxelModel>> = { poison: venom, bleed: blood, burn: flame, curse: skull, slow: hourglass };
const POSE: Partial<Record<StatusId, Partial<ArtSubject>>> = {
  poison: { yaw: 0.25, pitch: 0.12 },
  bleed: { yaw: 0.25, pitch: 0.1 },
  burn: { yaw: 0.0, pitch: 0.06 },
  curse: { yaw: 0.42, pitch: 0.14 },
  slow: { yaw: 0.5, pitch: 0.22 },
};

let done = false;
/** teach the illustrator the 'hud:<id>' keys (idempotent) */
export function registerStatusArt() {
  if (done) return;
  done = true;
  registerArtKind('hud', (id, mat) => {
    if (id === 'pin') {
      // the waypoint: the sacrificial dagger, blade down, driven into the spot (and turned to point the way)
      const c = consumable('item_dagger');
      if (!c) return null;
      const geo = buildVoxelGeometry(c.model, { voxelSize: c.voxelSize, pivot: 'center' });
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, mat));
      return { obj: g, yaw: 0.45, roll: Math.PI, pitch: 0.18, noPool: true, fill: 0.95, dispose: () => geo.dispose() };
    }
    if (id === 'mark') {
      const c = consumable('item_star');
      if (!c) return null;
      const geo = buildVoxelGeometry(c.model, { voxelSize: c.voxelSize, pivot: 'center' });
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, mat));
      return { obj: g, yaw: 0.35, noPool: true, dispose: () => geo.dispose() };
    }
    const mk = MAKERS[id as StatusId];
    if (!mk) return null;
    const geo = buildVoxelGeometry(mk(), { voxelSize: 1 / (100 * K), pivot: 'center' });
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, mat));
    // (inked on the pixel grid: a one-pixel contour and a tight palette keep the small glyph crisp in its well)
    return { obj: g, noPool: true, fill: 0.84, ink: true, ...POSE[id as StatusId], dispose: () => geo.dispose() };
  });
}
export const statusKey = (id: StatusId) => 'hud:' + id;
void sstep;
