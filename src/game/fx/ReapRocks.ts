// Crafted debris for the god's arm breaking out of the sand (SoulReaping): sculpted sandstone
// fragments and a few old bones the desert gives up, never plain cubes.
//  - rocks: lumpy, noise-sculpted sandstone with one or two flat fracture faces (paler, fresh
//    stone), bedding bands down the sides and a crust of sand on the old top; skinned with the
//    world's pixel textures (PixelTex ROCK / SAND), so they read as pieces of the same ground;
//  - bones: a broken rib (a curved, tapering, flattened shaft with a splintered end) and a
//    vertebra (body, spine, wings), weathered bone tones.
// Each piece flies, tumbles, bounces on the live ground, settles, then sinks back into the sand.
//   const rocks = new ReapRocks((x, z) => world.groundAt(x, z)); scene.add(rocks.group);
//   rocks.burst(p, 20, 0.3, 9, 9); rocks.update(dt); rocks.dispose();
import * as THREE from 'three';
import { VoxelModel } from '../../engine/voxel/VoxelModel';
import { Noise, hash3 } from '../../engine/math/rand';
import { buildSkinGeometry } from '../world/BlockSkin';
import { PX, PIXEL_GLSL, pixelAtlas } from '../world/PixelTex';
import { makeVoxelMaterial } from '../../engine/render/VoxelMaterial';

/** model voxels a metre (a 0.3 m stone is about 12 voxels across) */
const VPM = 40;
/** the skin is built this much bigger and the meshes scaled down by it: about two texels a voxel */
const UP = 5;
const nz = new Noise(4711);

const ROCK = [0x9a7650, 0x8a6a48, 0xa8845a, 0x7e5e3e];
const FRESH = 0xc8a070;
const CRUST = 0xe2c492;
const BONE = [0xe6dcc2, 0xd8cca8, 0xb4a484];

interface Shape {
  geo: THREE.BufferGeometry;
  /** half its height in metres at unit scale (resting lift) */
  r: number;
}
let shapes: { rocks: Shape[]; bones: Shape[] } | null = null;

function skin(m: VoxelModel, layers: Map<number, number>): THREE.BufferGeometry {
  const geo = buildSkinGeometry(m, {
    voxelSize: UP / VPM,
    pivot: [0, 0, 0],
    hint: 'rock',
    blur: 0,
    tones: 8,
    layerOf: (_c, _f, x, y, z) => layers.get(lkey(x, y, z)) ?? 0,
  });
  geo.computeBoundingBox();
  const c = geo.boundingBox!.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  return geo;
}
const lkey = (x: number, y: number, z: number) => ((x + 64) * 128 + (y + 64)) * 128 + z + 64;

/** a sandstone fragment: a noisy lump, cut by fracture planes, bedded, crusted with sand on top */
function rockModel(seed: number) {
  const m = new VoxelModel('reap_rock' + seed);
  const L = new Map<number, number>();
  const rx = 6 + hash3(seed, 1, 0) * 3, ry = 4.5 + hash3(seed, 2, 0) * 2.5, rz = 5 + hash3(seed, 3, 0) * 3;
  const planes: [number, number, number, number][] = [];
  for (let i = 0; i < 2; i++) {
    const a = hash3(seed, i, 7) * Math.PI * 2, b = (hash3(seed, i, 8) - 0.5) * 1.6;
    planes.push([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), (0.35 + hash3(seed, i, 9) * 0.3) * Math.min(rx, rz)]);
  }
  const X = Math.ceil(rx) + 2, Y = Math.ceil(ry) + 2, Z = Math.ceil(rz) + 2;
  const inside = (x: number, y: number, z: number) => {
    const d = (x * x) / (rx * rx) + (y * y) / (ry * ry) + (z * z) / (rz * rz);
    const n = nz.n3(x * 0.22 + seed * 3.1, y * 0.22, z * 0.22) * 0.32 + nz.n3(x * 0.6, y * 0.6 + seed, z * 0.6) * 0.1;
    if (d > 1 + n) return 0;
    for (const [px, py, pz, c] of planes) if (x * px + y * py + z * pz > c) return 0;
    return 1;
  };
  for (let x = -X; x <= X; x++)
    for (let y = -Y; y <= Y; y++)
      for (let z = -Z; z <= Z; z++) {
        if (!inside(x, y, z)) continue;
        // a fresh fracture face: next to a plane cut
        let fresh = false;
        for (const [px, py, pz, c] of planes) if (x * px + y * py + z * pz > c - 1.2) fresh = true;
        const top = !inside(x, y + 1, z) && y > ry * 0.15;
        const band = Math.floor((y + seed * 1.7) / 2.2);
        let col = ROCK[(band + 64) % ROCK.length];
        const k = 0.9 + hash3(x >> 1, y, z >> 1) * 0.16;
        col = tint(col, k);
        let layer = PX.ROCK_SIDE + 1;
        if (fresh) {
          col = tint(FRESH, 0.94 + hash3(x, y, z) * 0.1);
          layer = PX.ROCK + 1;
        } else if (top) {
          col = tint(CRUST, 0.95 + hash3(x, z, 3) * 0.08);
          layer = PX.SAND + 1;
        }
        m.set(x, y, z, col);
        L.set(lkey(x, y, z), layer);
      }
  return { geo: skin(m, L), r: (ry * 0.8) / VPM };
}

/** a broken rib: a curved shaft, flattened and tapering, splintered at the broken end */
function ribModel(seed: number) {
  const m = new VoxelModel('reap_rib' + seed);
  const L = new Map<number, number>();
  const R = 13 + hash3(seed, 4, 1) * 4, arc = 1.1 + hash3(seed, 5, 1) * 0.3;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const a = t * arc;
    const cx = Math.sin(a) * R, cy = (1 - Math.cos(a)) * R;
    const r = 2.3 - t * 1.0;
    // splinters at the broken end
    if (t > 0.92 && hash3(i, seed, 2) > 0.5) continue;
    for (let dx = -3; dx <= 3; dx++)
      for (let dy = -3; dy <= 3; dy++)
        for (let dz = -2; dz <= 2; dz++) {
          if ((dx * dx + dy * dy) / (r * r) + (dz * dz) / (r * r * 0.45) > 1) continue;
          const x = Math.round(cx + dx), y = Math.round(cy + dy), z = dz;
          const c = BONE[t > 0.9 || t < 0.05 ? 2 : hash3(x, y, z) > 0.8 ? 1 : 0];
          m.set(x, y, z, tint(c, 0.94 + hash3(x, y, 5) * 0.08));
          L.set(lkey(x, y, z), 0);
        }
  }
  return { geo: skin(m, L), r: 2.2 / VPM };
}

/** a vertebra: the body, the spine raked back, two wings */
function vertebraModel(seed: number) {
  const m = new VoxelModel('reap_vert' + seed);
  const L = new Map<number, number>();
  const put = (x: number, y: number, z: number, c: number) => {
    m.set(x, y, z, tint(c, 0.94 + hash3(x, y, z + seed) * 0.08));
    L.set(lkey(x, y, z), 0);
  };
  for (let x = -4; x <= 4; x++)
    for (let y = -3; y <= 3; y++)
      for (let z = -4; z <= 4; z++) {
        // the body: a waisted drum (wider at its rims)
        const rr = 3.6 + (Math.abs(y) > 2 ? 0.5 : 0);
        if (x * x + z * z <= rr * rr && Math.abs(y) <= 3) put(x, y, z, Math.abs(y) === 3 ? BONE[1] : BONE[0]);
      }
  // the arch and the spine, raking back and tapering
  for (let s = 0; s <= 9; s++) {
    const w = Math.max(0, 2 - Math.floor(s / 4));
    for (let dx = -w; dx <= w; dx++) for (let dy = -1; dy <= 1; dy++) put(dx, dy + Math.round(s * 0.35), -5 - s, s > 7 ? BONE[2] : BONE[0]);
  }
  // the wings (transverse processes), angled up a little
  for (const sx of [-1, 1])
    for (let s = 0; s <= 5; s++) for (let dz = -1; dz <= 1; dz++) put(sx * (5 + s), Math.round(s * 0.3), -4 + dz, s > 4 ? BONE[2] : BONE[0]);
  return { geo: skin(m, L), r: 3 / VPM };
}

function tint(hex: number, k: number) {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((hex >> 16) & 255) << 16) | (f((hex >> 8) & 255) << 8) | f(hex & 255);
}

function getShapes() {
  return (shapes ??= {
    rocks: [0, 1, 2, 3, 4].map((s) => rockModel(s + 1)),
    bones: [ribModel(1), ribModel(2), vertebraModel(1)],
  });
}

interface Piece {
  mesh: THREE.Mesh;
  v: THREE.Vector3;
  axis: THREE.Vector3;
  spin: number;
  lift: number;
  age: number;
  life: number;
  rest: boolean;
  /** gravity (0: it hangs where it was flung, e.g. in the sand shaft the soul falls down) */
  g: number;
}

const _q = new THREE.Quaternion();

export class ReapRocks {
  group = new THREE.Group();
  private mat = makeVoxelMaterial({ pixel: { tex: pixelAtlas(), glsl: PIXEL_GLSL, near: 62, far: 110 } });
  private pieces: Piece[] = [];

  constructor(private ground: (x: number, z: number) => number) {
    getShapes(); // sculpted up front (the reaping builds it at the fall, long before the arm breaks the sand)
  }

  /** n pieces from p, about `size` m across, flung out at `speed` and up at `up` (m/s); a quarter of them bone */
  burst(p: { x: number; y: number; z: number }, n: number, size: number, speed: number, up: number, o: { g?: number; life?: number; bone?: number } = {}) {
    const S = getShapes();
    for (let i = 0; i < n; i++) {
      if (this.pieces.length > 90) this.kill(0);
      const bone = Math.random() < (o.bone ?? 0.25);
      const sh = bone ? S.bones[Math.floor(Math.random() * S.bones.length)] : S.rocks[Math.floor(Math.random() * S.rocks.length)];
      const mesh = new THREE.Mesh(sh.geo, this.mat);
      // a piece's size varies a lot: a few big slabs, many small stones
      const k = (size / 0.3) * (0.35 + Math.pow(Math.random(), 2) * 0.9) * (bone ? 0.8 : 1);
      mesh.scale.setScalar(k / UP);
      mesh.position.set(p.x + (Math.random() - 0.5) * 0.6, p.y + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 0.6);
      mesh.quaternion.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      const a = Math.random() * Math.PI * 2, sp = speed * (0.35 + Math.random() * 0.65);
      this.pieces.push({
        mesh,
        v: new THREE.Vector3(Math.cos(a) * sp, up * (0.5 + Math.random() * 0.7), Math.sin(a) * sp),
        axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        spin: 6 + Math.random() * 10,
        lift: sh.r * k,
        age: 0,
        life: (o.life ?? 4) + Math.random() * 3,
        rest: false,
        g: o.g ?? 19,
      });
    }
  }

  update(dt: number) {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      const m = p.mesh;
      p.age += dt;
      const g = this.ground(m.position.x, m.position.z);
      if (p.age > p.life) {
        // (no ground under it: gone once its time is up)
        if (g < -1e5) {
          this.kill(i);
          continue;
        }
        // back into the sand
        m.position.y -= dt * 0.25;
        if (m.position.y < g - p.lift * 2.5) this.kill(i);
        continue;
      }
      if (p.rest) continue;
      p.v.y -= p.g * dt;
      m.position.addScaledVector(p.v, dt);
      _q.setFromAxisAngle(p.axis, p.spin * dt);
      m.quaternion.premultiply(_q);
      if (m.position.y < g + p.lift) {
        m.position.y = g + p.lift;
        if (p.v.y < -1.2) {
          p.v.y *= -0.3;
          p.v.x *= 0.55;
          p.v.z *= 0.55;
          p.spin *= 0.5;
        } else {
          // settled: it lies where it stopped, a little bedded into the sand
          p.rest = true;
          m.position.y -= p.lift * 0.25;
        }
      }
    }
  }

  private kill(i: number) {
    this.pieces[i].mesh.removeFromParent();
    this.pieces.splice(i, 1);
  }

  dispose() {
    for (const p of this.pieces) p.mesh.removeFromParent();
    this.pieces = [];
    this.group.removeFromParent();
    this.mat.dispose();
  }
}
