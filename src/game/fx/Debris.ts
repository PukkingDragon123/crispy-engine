// Voxel debris: break any VoxelModel (cactus, crate, barrel, wall, enemy
// limb) into chunks that tumble, bounce on the heightfield, settle and sink
// into the sand. Three instanced shapes, one draw call each:
//  - chunk: a lumpy cluster of a few voxels (never a plain cube) for rock,
//    wood, flesh and chitin, tinted per piece
//  - shard: a tapered bone splinter, a handful of voxels thinning to a point,
//    ivory, that tumbles fast and bounces bright off the sand
//  - strip: a frayed linen strip, a short chain of thin voxels with a curl,
//    that flutters down slowly (rocks about its length, drifts side to side)
//    and drapes flat where it lands
import * as THREE from 'three';
import type { VoxelModel } from '../../engine/voxel/VoxelModel';
import { rnd } from '../../engine/math/rand';

export type DebrisKind = 'chunk' | 'shard' | 'strip';

/** a directed fling of pieces (gore splinters, linen shreds) */
export interface FlingOpts {
  kind: DebrisKind;
  pos: { x: number; y: number; z: number };
  n: number;
  /** piece size in metres (a shard's length, a strip's length) */
  size: number;
  cols: number[];
  vel?: { x: number; y: number; z: number };
  spread?: number;
  up?: number;
}

interface Phys {
  g: number;
  bounce: number;
  /** air drag per second */
  drag: number;
  /** flutter strength (strips) */
  flutter: number;
  spin: number;
  /** resting height as a fraction of size */
  rest: number;
  life: [number, number];
}

const PHYS: Record<DebrisKind, Phys> = {
  chunk: { g: 20, bounce: 0.32, drag: 0, flutter: 0, spin: 14, rest: 0.4, life: [4, 7] },
  shard: { g: 17, bounce: 0.45, drag: 0.15, flutter: 0, spin: 22, rest: 0.12, life: [3.5, 6] },
  strip: { g: 6.5, bounce: 0.05, drag: 2.6, flutter: 1, spin: 3, rest: 0.03, life: [5, 8] },
};

/** box list: centre xyz, size xyz, shade */
type Spec = [number, number, number, number, number, number, number][];

// a lumpy chunk: a core voxel with smaller ones bulging and chipped off it (about unit size)
const CHUNK: Spec = [
  [0, 0, 0, 0.78, 0.68, 0.74, 1],
  [0.31, 0.17, 0.12, 0.44, 0.44, 0.5, 0.94],
  [-0.3, -0.12, 0.22, 0.42, 0.4, 0.42, 0.87],
  [0.05, 0.34, -0.2, 0.5, 0.3, 0.4, 1.05],
  [-0.12, -0.3, -0.25, 0.4, 0.28, 0.36, 0.83],
  [0.27, -0.27, 0.3, 0.24, 0.24, 0.24, 0.9],
  [-0.34, 0.22, -0.08, 0.2, 0.22, 0.3, 0.97],
];
// a bone splinter along +y: the broken, porous butt end, thinning to a sharp tip, a side spur
const SHARD: Spec = [
  [0, -0.38, 0, 0.3, 0.26, 0.27, 0.8],
  [0.03, -0.14, 0.01, 0.25, 0.26, 0.22, 0.93],
  [0.06, 0.1, -0.01, 0.19, 0.24, 0.16, 1],
  [0.08, 0.3, 0, 0.12, 0.2, 0.11, 1.05],
  [0.09, 0.46, 0.01, 0.06, 0.14, 0.06, 1.1],
  [-0.13, -0.22, 0.06, 0.1, 0.2, 0.09, 0.9],
];
// a linen strip along +z, thin in y: curled segments and a frayed end with a loose thread
const STRIP: Spec = [
  [0, 0, -0.42, 0.34, 0.045, 0.22, 1],
  [0.01, 0.03, -0.2, 0.32, 0.045, 0.24, 0.94],
  [0, 0.055, 0.04, 0.33, 0.045, 0.24, 1.02],
  [-0.02, 0.035, 0.27, 0.3, 0.045, 0.22, 0.92],
  [0.05, 0, 0.44, 0.2, 0.045, 0.14, 0.97],
  [-0.11, -0.005, 0.47, 0.07, 0.045, 0.14, 0.88],
];

/** merge a few boxes into one geometry, faces shaded by facing (top light, bottom dark) and per box */
function build(spec: Spec) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (const [cx, cy, cz, sx, sy, sz, sh] of spec) {
    const b = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    const p = b.getAttribute('position'), n = b.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + cx, p.getY(i) + cy, p.getZ(i) + cz);
      const ny = n.getY(i), nx = n.getX(i);
      nor.push(nx, ny, n.getZ(i));
      const f = (ny > 0.5 ? 1 : ny < -0.5 ? 0.66 : nx !== 0 ? 0.86 : 0.8) * sh;
      col.push(f, f, f);
    }
    b.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

class Pool {
  mesh: THREE.InstancedMesh;
  n = 0;
  private px: Float32Array; private py: Float32Array; private pz: Float32Array;
  private vx: Float32Array; private vy: Float32Array; private vz: Float32Array;
  private ax: Float32Array; private ay: Float32Array; private az: Float32Array;
  private wx: Float32Array; private wy: Float32Array; private wz: Float32Array;
  private size: Float32Array;
  private life: Float32Array;
  private ph: Float32Array;
  private rest: Uint8Array;
  private cr: Float32Array; private cg: Float32Array; private cb: Float32Array;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private max: number, private P: Phys) {
    const f = () => new Float32Array(max);
    this.px = f(); this.py = f(); this.pz = f();
    this.vx = f(); this.vy = f(); this.vz = f();
    this.ax = f(); this.ay = f(); this.az = f();
    this.wx = f(); this.wy = f(); this.wz = f();
    this.size = f(); this.life = f(); this.ph = f();
    this.rest = new Uint8Array(max);
    this.cr = f(); this.cg = f(); this.cb = f();
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, r: number, g: number, b: number) {
    let i = this.n;
    if (i >= this.max) i = Math.floor(rnd.next() * this.max);
    else this.n++;
    const P = this.P;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.ax[i] = rnd.next() * 6; this.ay[i] = rnd.next() * 6; this.az[i] = rnd.next() * 6;
    this.wx[i] = (rnd.next() - 0.5) * P.spin; this.wy[i] = (rnd.next() - 0.5) * P.spin; this.wz[i] = (rnd.next() - 0.5) * P.spin;
    this.size[i] = size;
    this.life[i] = P.life[0] + rnd.next() * (P.life[1] - P.life[0]);
    this.ph[i] = rnd.next() * 6.28;
    this.rest[i] = 0;
    // a little tint drift per piece so a pile never reads as stamped copies
    const k = 0.9 + rnd.next() * 0.16;
    this.cr[i] = r * k; this.cg[i] = g * k; this.cb[i] = b * k;
  }

  private kill(i: number) {
    const l = --this.n;
    if (i === l) return;
    this.px[i] = this.px[l]; this.py[i] = this.py[l]; this.pz[i] = this.pz[l];
    this.vx[i] = this.vx[l]; this.vy[i] = this.vy[l]; this.vz[i] = this.vz[l];
    this.ax[i] = this.ax[l]; this.ay[i] = this.ay[l]; this.az[i] = this.az[l];
    this.wx[i] = this.wx[l]; this.wy[i] = this.wy[l]; this.wz[i] = this.wz[l];
    this.size[i] = this.size[l]; this.life[i] = this.life[l]; this.rest[i] = this.rest[l]; this.ph[i] = this.ph[l];
    this.cr[i] = this.cr[l]; this.cg[i] = this.cg[l]; this.cb[i] = this.cb[l];
  }

  update(dt: number, groundAt: (x: number, z: number) => number, m: THREE.Matrix4, q: THREE.Quaternion, e: THREE.Euler, s: THREE.Vector3, p: THREE.Vector3, c: THREE.Color) {
    const P = this.P;
    const dk = P.drag > 0 ? Math.exp(-P.drag * dt) : 1;
    const HP = Math.PI / 2;
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.kill(i);
        i--;
        continue;
      }
      if (!this.rest[i]) {
        this.vy[i] -= P.g * dt;
        if (dk !== 1) {
          this.vx[i] *= dk;
          this.vy[i] *= dk;
          this.vz[i] *= dk;
        }
        if (P.flutter > 0) {
          // a falling strip rocks about its length and slides side to side as it catches the air
          const ph = (this.ph[i] += dt * (5.5 + this.size[i] * 8));
          this.vx[i] += Math.cos(ph) * 3.2 * P.flutter * dt;
          this.vz[i] += Math.sin(ph * 1.3) * 3.2 * P.flutter * dt;
          this.az[i] = Math.sin(ph) * 0.95;
          this.ax[i] = Math.sin(ph * 0.6 + 1.1) * 0.5;
          this.ay[i] += this.wy[i] * dt;
        } else {
          this.ax[i] += this.wx[i] * dt;
          this.ay[i] += this.wy[i] * dt;
          this.az[i] += this.wz[i] * dt;
        }
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        const g = groundAt(this.px[i], this.pz[i]) + this.size[i] * P.rest;
        if (this.py[i] < g) {
          this.py[i] = g;
          if (this.vy[i] < -1.5 && P.bounce > 0.1) {
            this.vy[i] *= -P.bounce * (0.7 + rnd.next() * 0.5);
            this.vx[i] *= 0.6;
            this.vz[i] *= 0.6;
            this.wx[i] *= 0.55; this.wy[i] *= 0.55; this.wz[i] *= 0.55;
          } else {
            this.vy[i] = 0;
            this.vx[i] *= 0.8;
            this.vz[i] *= 0.8;
            if (Math.abs(this.vx[i]) + Math.abs(this.vz[i]) < 0.3 || P.flutter > 0) {
              this.rest[i] = 1;
              if (P.flutter > 0) {
                // drape flat, a slight ruck left in it
                this.ax[i] = (rnd.next() - 0.5) * 0.12;
                this.az[i] = (rnd.next() - 0.5) * 0.12;
              } else if (P.rest < 0.2) {
                // a splinter lies on its side
                this.ax[i] = HP * (this.ax[i] > 0 ? 1 : -1);
                this.az[i] = Math.round(this.az[i] / Math.PI) * Math.PI;
              } else {
                this.ax[i] = Math.round(this.ax[i] / HP) * HP;
                this.az[i] = Math.round(this.az[i] / HP) * HP;
              }
            }
          }
        }
      } else if (this.life[i] < 1.5) {
        // sink into sand
        this.py[i] -= dt * 0.35 * Math.max(0.15, this.size[i] * 3);
      }
      const sc = this.size[i] * Math.min(1, this.life[i] / 0.6 + 0.0001);
      e.set(this.ax[i], this.ay[i], this.az[i]);
      q.setFromEuler(e);
      s.set(sc, sc, sc);
      p.set(this.px[i], this.py[i], this.pz[i]);
      m.compose(p, q, s);
      this.mesh.setMatrixAt(i, m);
      c.setRGB(this.cr[i], this.cg[i], this.cb[i]);
      this.mesh.setColorAt(i, c);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    this.n = 0;
    this.mesh.count = 0;
  }
}

export class Debris {
  /** the chunk pool's mesh; the shard and strip meshes ride on it as children (add this one to the scene) */
  mesh: THREE.InstancedMesh;
  private pools: Record<DebrisKind, Pool>;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();
  private c = new THREE.Color();
  groundAt: (x: number, z: number) => number = () => 0;

  constructor() {
    const chunk = new Pool(build(CHUNK), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 3000, PHYS.chunk);
    const shard = new Pool(build(SHARD), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 600, PHYS.shard);
    const strip = new Pool(build(STRIP), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 300, PHYS.strip);
    this.pools = { chunk, shard, strip };
    this.mesh = chunk.mesh;
    this.mesh.add(shard.mesh, strip.mesh);
  }

  /**
   * Shatter a voxel model placed with a world transform. chunk = voxels per chunk side.
   * impulse: center + outward speed; dir adds a directional push (bullet / board).
   */
  shatter(model: VoxelModel, voxelSize: number, transform: THREE.Matrix4, pivot: [number, number, number], opts: { chunk?: number; speed?: number; dir?: { x: number; y: number; z: number }; max?: number; up?: number } = {}) {
    const chunk = opts.chunk ?? 3;
    const groups = new Map<number, { x: number; y: number; z: number; r: number; g: number; b: number; n: number }>();
    model.forEach((x, y, z, rgbv) => {
      const k = ((Math.floor(x / chunk) + 512) << 20) | ((Math.floor(y / chunk) + 512) << 10) | (Math.floor(z / chunk) + 512);
      let gp = groups.get(k);
      if (!gp) groups.set(k, (gp = { x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, n: 0 }));
      gp.x += x; gp.y += y; gp.z += z;
      gp.r += (rgbv >> 16) & 255; gp.g += (rgbv >> 8) & 255; gp.b += rgbv & 255;
      gp.n++;
    });
    const list = [...groups.values()].filter((g) => g.n >= Math.max(1, chunk * chunk * 0.6));
    const max = opts.max ?? 140;
    const step = Math.max(1, list.length / max);
    const center = new THREE.Vector3().setFromMatrixPosition(transform);
    const speed = opts.speed ?? 5;
    const pool = this.pools.chunk;
    for (let i = 0; i < list.length; i += step) {
      const g = list[Math.floor(i)];
      const lx = (g.x / g.n + 0.5 - pivot[0]) * voxelSize, ly = (g.y / g.n + 0.5 - pivot[1]) * voxelSize, lz = (g.z / g.n + 0.5 - pivot[2]) * voxelSize;
      this.p.set(lx, ly, lz).applyMatrix4(transform);
      const out = this.s.copy(this.p).sub(center);
      out.y = Math.max(0, out.y) * 0.4 + 0.3;
      out.normalize();
      const sz = chunk * voxelSize * (0.85 + rnd.next() * 0.3);
      pool.spawn(this.p.x, this.p.y, this.p.z,
        out.x * speed * (0.4 + rnd.next()) + (opts.dir?.x ?? 0),
        out.y * speed * (0.5 + rnd.next()) + (opts.up ?? 2) + (opts.dir?.y ?? 0),
        out.z * speed * (0.4 + rnd.next()) + (opts.dir?.z ?? 0),
        sz, srgb(g.r / g.n), srgb(g.g / g.n), srgb(g.b / g.n));
    }
  }

  /** a burst of pieces (no model): colors list; a chunk by default */
  burst(x: number, y: number, z: number, count: number, size: number, colors: number[], speed = 5, up = 3, kind: DebrisKind = 'chunk') {
    const pool = this.pools[kind];
    for (let i = 0; i < count; i++) {
      const c = colors[Math.floor(rnd.next() * colors.length)];
      const a = rnd.next() * Math.PI * 2;
      const s = speed * (0.3 + rnd.next());
      pool.spawn(x + (rnd.next() - 0.5) * size * 2, y + rnd.next() * size, z + (rnd.next() - 0.5) * size * 2, Math.cos(a) * s, up * (0.5 + rnd.next()), Math.sin(a) * s, size * (0.6 + rnd.next() * 0.7), srgb((c >> 16) & 255), srgb((c >> 8) & 255), srgb(c & 255));
    }
  }

  /** pieces flung along a velocity with a spread (gore: splinters off a wound, shreds off a mummy) */
  fling(o: FlingOpts) {
    const pool = this.pools[o.kind];
    const v = o.vel, sp = o.spread ?? 1.5, up = o.up ?? 0;
    for (let i = 0; i < o.n; i++) {
      const c = o.cols[Math.floor(rnd.next() * o.cols.length)];
      // a random direction inside the unit sphere
      let rx = 0, ry = 0, rz = 0;
      do {
        rx = rnd.next() * 2 - 1;
        ry = rnd.next() * 2 - 1;
        rz = rnd.next() * 2 - 1;
      } while (rx * rx + ry * ry + rz * rz > 1);
      pool.spawn(
        o.pos.x + rx * 0.05, o.pos.y + ry * 0.05, o.pos.z + rz * 0.05,
        (v?.x ?? 0) + rx * sp, (v?.y ?? 0) + Math.abs(ry) * sp * 0.6 + up * (0.5 + rnd.next() * 0.7), (v?.z ?? 0) + rz * sp,
        o.size * (0.65 + rnd.next() * 0.6), srgb((c >> 16) & 255), srgb((c >> 8) & 255), srgb(c & 255));
    }
  }

  update(dt: number) {
    for (const k of ['chunk', 'shard', 'strip'] as const) this.pools[k].update(dt, this.groundAt, this.m, this.q, this.e, this.s, this.p, this.c);
  }

  clear() {
    for (const k of ['chunk', 'shard', 'strip'] as const) this.pools[k].clear();
  }

  dispose() {
    this.mesh.removeFromParent();
    for (const k of ['chunk', 'shard', 'strip'] as const) {
      const m = this.pools[k].mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}

function srgb(v: number) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
