// The river as a weapon: the Nile bosses' water moves, shared.
//
// Built on the river's own dynamics where the world has them (NileWater:
// addVortex / moveVortex / endVortex for whirlpools and pushWave for surge
// waves; the river shader draws the funnel and the crests and every CPU query
// feels them, so the board really rides the wave and is swept round the funnel).
// Without them (a flat pool, a desert test) every move still plays: the pull and
// the push are applied to the board here and the water is sold with particles.
// On top, each move adds what the river cannot draw: the curling white lip of a
// big wave, walls of water for a parting, boiling telegraphs, steam and lava
// columns, cooling lava pools, a crawling sun glint, hull wakes that shove.
//
//   whirlpool(x, z, o)      a maelstrom: sweeps the board round and in, the core bites
//   wave(x, z, o)           a surge (ring, or one-sided with dirX/dirZ): jump it or be thrown
//   column(x, z, o)         a telegraphed geyser: water spout, scalding steam or lava fountain
//   part(x, z, dx, dz, o)   the river parts into two walls; they crash back together
//   lava(x, z, o)           the water turns to lava in a ragged pool, then crusts over
//   glare(o)                a blinding sun glint that crawls across the water after the hunter
//   hullWake(...)           (per frame) a fast hull's bow wave and wake shove the board aside
import * as THREE from 'three';
import type { Ctx } from '../../Ctx';
import type { Enemies } from '../../enemies/Enemies';
import { atmoFogUniforms, globalUniforms } from '../../../engine/render/VoxelMaterial';
import { clamp, damp, rnd } from '../../../engine/math/rand';

const TAU = Math.PI * 2;
const SPRAY = [0xf2fbff, 0xcfe9ea, 0xa8d4d2, 0xffffff];
const STEAM = [0xf4f6f6, 0xe2e8ea, 0xd0d8da];
const LAVA = [0xffd070, 0xff9a3a, 0xff6a1a, 0xffe2a0];
const DEBRIS = [0x6a5a2a, 0x8a7a3a, 0x4a3a1e, 0xa89a5a];
const _v = new THREE.Vector3();

/** what the river answers (NileWater fits; everything but the surface is optional) */
export interface RiverWater {
  heightAt(x: number, z: number): number;
  isWater?(x: number, z: number, minDepth?: number): boolean;
  depthAt?(x: number, z: number): number;
  lavaAt?(x: number, z: number): number;
  wake?(x: number, z: number, vx: number, vz: number, size?: number): void;
  splash?(x: number, z: number, size?: number): void;
  addVortex?(x: number, z: number, radius: number, strength: number, o?: { life?: number; depth?: number; drift?: number }): number;
  moveVortex?(id: number, x: number, z: number, strength?: number, radius?: number): boolean;
  endVortex?(id: number): void;
  pushWave?(x: number, z: number, o?: { amp?: number; speed?: number; width?: number; life?: number; dirX?: number; dirZ?: number; spread?: number }): void;
}
interface Hunter {
  pos: THREE.Vector3;
  alive: boolean;
  board: { vel: THREE.Vector3; impulse: THREE.Vector3 };
  takeHit(h: { base: number; kind: 'phys' | 'magic' | 'true'; source: any; knock?: number; status?: { id: any; stacks: number; dur: number }[] }, from?: THREE.Vector3): number;
}
export interface RiverDeps {
  ctx: Ctx;
  player: Hunter;
  enemies: Enemies;
}

interface Whirl {
  x: number;
  z: number;
  r: number;
  strength: number;
  t: number;
  life: number;
  id: number | null;
  dmg: number;
  tick: number;
  follow: (() => { x: number; z: number } | null) | null;
}
interface Wave {
  x: number;
  z: number;
  dx: number;
  dz: number;
  spread: number;
  speed: number;
  amp: number;
  width: number;
  range: number;
  t: number;
  dmg: number;
  knock: number;
  hit: boolean;
  lip: Lip | null;
  /** the river itself carries this surge (the lip only crowns its crest) */
  native: boolean;
}
interface Column {
  x: number;
  z: number;
  kind: 'water' | 'steam' | 'lava';
  delay: number;
  t: number;
  r: number;
  h: number;
  dmg: number;
  knock: number;
  hit: boolean;
  tick: number;
  boil: boolean;
}
interface Part {
  x: number;
  z: number;
  dx: number;
  dz: number;
  len: number;
  width: number;
  hold: number;
  t: number;
  dmg: number;
  walls: Lip[];
  crashed: boolean;
  hit: boolean;
}
interface Pool {
  x: number;
  z: number;
  r: number;
  t: number;
  life: number;
  dps: number;
  tick: number;
  mesh: THREE.Mesh;
  seed: number;
}
interface Glare {
  x: number;
  z: number;
  t: number;
  dur: number;
  speed: number;
  dps: number;
  tick: number;
  from: () => THREE.Vector3;
}

// ============================================================================ the water lip: a curling sheet of water
const LIP_VERT = /* glsl */ `
attribute vec2 aUV;
varying vec2 vUV;
varying vec3 vW;
#include <fog_pars_vertex>
void main(){ vUV = aUV; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const LIP_FRAG = /* glsl */ `
uniform float uTime, uFade, uFlow;
uniform vec3 uDeep, uMid, uFoam;
varying vec2 vUV;
varying vec3 vW;
#include <fog_pars_fragment>
float h12(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  // crisp pixel grid like the river (16 texels / m)
  vec3 q = floor(vW * 16.0) / 16.0;
  float v = vUV.y; // 0 at the base of the sheet .. 1 at the lip
  float streak = vn(vec2(q.x * 3.1 + q.z * 2.3, q.y * 1.3 - uTime * uFlow * 2.2));
  vec3 col = mix(uDeep, uMid, smoothstep(0.0, 0.6, v));
  col = mix(col, uFoam, smoothstep(0.55, 0.95, v + (streak - 0.5) * 0.35));
  // foam lace and droplets on the face
  float lace = step(0.72, vn(q.xz * 5.0 + q.y * 3.0 + uTime * 0.7));
  col = mix(col, uFoam, lace * smoothstep(0.25, 0.7, v) * 0.6);
  // the lip glints
  col += step(0.985, h12(q.xz * 7.0 + floor(uTime * 6.0))) * 0.35 * v;
  float a = uFade * smoothstep(0.0, 0.12, vUV.x) * smoothstep(1.0, 0.88, vUV.x) * mix(0.55, 0.95, v);
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;

/** a dynamic sheet of N columns x M profile points (wave lips, parted walls) */
class Lip {
  mesh: THREE.Mesh;
  pos: Float32Array;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, public N: number, public M: number, flow = 1) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * M * 3);
    const uv = new Float32Array(N * M * 2);
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      uv[(i * M + j) * 2] = i / (N - 1);
      uv[(i * M + j) * 2 + 1] = j / (M - 1);
    }
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < M - 1; j++) {
      const a = i * M + j, b = (i + 1) * M + j, c = i * M + j + 1, d = (i + 1) * M + j + 1;
      idx.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: LIP_VERT,
      fragmentShader: LIP_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: {
        ...atmoFogUniforms(),
        uTime: globalUniforms.uTime,
        uFade: { value: 1 },
        uFlow: { value: flow },
        uDeep: { value: new THREE.Color(0x1f6f72) },
        uMid: { value: new THREE.Color(0x58a8a0) },
        uFoam: { value: new THREE.Color(0xf2fbf8) },
      },
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  set(i: number, j: number, x: number, y: number, z: number) {
    const k = (i * this.M + j) * 3;
    this.pos[k] = x;
    this.pos[k + 1] = y;
    this.pos[k + 2] = z;
  }
  commit(fade: number) {
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.geo.computeBoundingSphere();
    this.mat.uniforms.uFade.value = fade;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}

/** a breaking wave's cross-section: (forward offset in widths, height in amps), base to lip */
const CURL: [number, number][] = [[-0.95, 0], [-0.6, 0.4], [-0.3, 0.78], [-0.05, 0.98], [0.18, 1.04], [0.36, 0.9], [0.46, 0.66], [0.44, 0.46]];
/** a standing wall of water (the parting): a steep face, a lip leaning out over the lane */
const WALL: [number, number][] = [[-1.6, 0], [-1.1, 0.35], [-0.7, 0.7], [-0.45, 0.92], [-0.2, 1.02], [0.05, 1.04], [0.25, 0.96], [0.3, 0.84]];

// ============================================================================ the lava pool surface
const LAVA_FRAG = /* glsl */ `
uniform float uTime, uCool, uSeed;
varying vec2 vUV;
varying vec3 vW;
#include <fog_pars_fragment>
float h12(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  vec2 q = floor(vW.xz * 16.0) / 16.0;
  // crust plates (worley-ish) drifting slowly, glowing seams between them
  vec2 g = q * 0.9 + vec2(uSeed, uTime * 0.08);
  vec2 cell = floor(g), fr = fract(g);
  float d1 = 9.0, d2 = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec2 p = o + vec2(h12(cell + o), h12(cell + o + 17.3)) * 0.8 + 0.1 - fr;
    float d = dot(p, p);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  float seam = 1.0 - smoothstep(0.0, 0.09 + uCool * 0.05, sqrt(d2) - sqrt(d1));
  float heat = vn(q * 1.7 + uTime * 0.6) * 0.6 + 0.4;
  float rim = vUV.y; // 0 centre .. 1 rim
  vec3 crust = mix(vec3(0.16, 0.07, 0.05), vec3(0.32, 0.12, 0.06), vn(q * 4.0));
  vec3 molten = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.35), heat);
  float open = (1.0 - uCool) * (0.35 + 0.65 * (1.0 - smoothstep(0.55, 1.0, rim)));
  vec3 col = mix(crust, molten * 1.6, clamp(seam * (0.6 + open) + open * 0.45 * step(0.6, heat), 0.0, 1.0));
  col = mix(col, vec3(0.1, 0.06, 0.05), uCool * 0.6 * (1.0 - seam));
  float a = 1.0 - smoothstep(0.82, 1.0, rim + (vn(q * 3.0) - 0.5) * 0.25);
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;

// ============================================================================ the powers
export class RiverPowers {
  readonly ctx: Ctx;
  readonly player: Hunter;
  readonly enemies: Enemies;
  private whirls: Whirl[] = [];
  private waves: Wave[] = [];
  private cols: Column[] = [];
  private parts: Part[] = [];
  private pools: Pool[] = [];
  private glares: Glare[] = [];
  private wakeT = 0;
  private pushT = 0;
  private wakeSide = 1;

  constructor(d: RiverDeps) {
    this.ctx = d.ctx;
    this.player = d.player;
    this.enemies = d.enemies;
    if (typeof window !== 'undefined') (window as unknown as { __river?: RiverPowers }).__river = this; // dev: the latest boss's river powers
  }

  // ------------------------------------------------------------------ the river
  get water(): RiverWater | null {
    const w = (this.ctx.world as unknown as { water?: unknown }).water as RiverWater | null | undefined;
    return w && typeof w.heightAt === 'function' ? w : null;
  }
  /** what the world can do natively (for the report / the dev panel) */
  get native() {
    const w = this.water;
    return { vortex: typeof w?.addVortex === 'function', wave: typeof w?.pushWave === 'function' };
  }
  surf(x: number, z: number) {
    const w = this.water;
    return w ? Math.max(w.heightAt(x, z), this.ctx.world.groundAt(x, z) - 0.2) : this.ctx.world.groundAt(x, z);
  }
  wet(x: number, z: number, d = 0.3) {
    const w = this.water;
    if (!w) return false;
    if (w.isWater) return w.isWater(x, z, d);
    const f = (this.ctx.world as unknown as { field?: { heightAt(x: number, z: number): number } }).field;
    return f ? w.heightAt(x, z) - f.heightAt(x, z) > d : false;
  }
  private near(x: number, z: number, r = 90) {
    const c = this.ctx.camera.position;
    return Math.hypot(c.x - x, c.z - z) < r;
  }
  /** the hunter is on the water and low over it (not in the air above it) */
  private hunterLow(clear = 0.75) {
    const pp = this.player.pos;
    return pp.y < this.surf(pp.x, pp.z) + clear;
  }
  /** a spout of spray where the river is, a burst of sand where it is not */
  splash(x: number, z: number, k = 1) {
    const y = this.surf(x, z);
    if (this.wet(x, z, 0.05)) {
      this.water?.splash?.(x, z, k);
      this.ctx.fx.waterSplash({ x, y: y + 0.05, z }, k);
    } else {
      this.ctx.fx.sandBurst({ x, y, z }, k * 0.8);
      this.ctx.fx.dust({ x, y: y + 0.2, z }, k, 0xe6cf9f, 3);
    }
  }

  // ================================================================== whirlpool
  /** a maelstrom at (x, z): r (m), strength (m/s of swirl at the rim), life (s), dmg at the core per bite */
  whirlpool(x: number, z: number, o: { r?: number; strength?: number; life?: number; dmg?: number; follow?: (() => { x: number; z: number } | null) | null } = {}) {
    const r = o.r ?? 9, strength = o.strength ?? 9, life = o.life ?? 6;
    const w = this.water;
    let id: number | null = null;
    if (w?.addVortex) id = w.addVortex(x, z, r, strength, { life: life + 0.6, depth: Math.min(2.4, 0.6 + strength * 0.12), drift: 0 });
    const W: Whirl = { x, z, r, strength, t: 0, life, id, dmg: o.dmg ?? 10, tick: 0.5, follow: o.follow ?? null };
    this.whirls.push(W);
    this.ctx.sfx('water_loop', { x, y: this.surf(x, z), z }, 0.9, 0.55);
    this.ctx.sfx('quake_rumble', { x, y: this.surf(x, z), z }, 0.5, 1.3);
    return W;
  }
  /** is (x, z) inside a live whirlpool's core? */
  inCore(x: number, z: number) {
    return this.whirls.some((w) => w.t < w.life && Math.hypot(x - w.x, z - w.z) < w.r * 0.28);
  }
  endWhirl(W: Whirl) {
    W.life = Math.min(W.life, W.t);
  }
  private updateWhirls(dt: number) {
    const pl = this.player, pp = pl.pos, b = pl.board;
    const w = this.water;
    for (let i = this.whirls.length - 1; i >= 0; i--) {
      const W = this.whirls[i];
      W.t += dt;
      const k = clamp(W.t / 0.8, 0, 1) * clamp((W.life - W.t) / 0.8, 0, 1);
      if (W.follow) {
        const f = W.follow();
        if (f) {
          W.x = f.x;
          W.z = f.z;
        }
      }
      if (W.id !== null && w?.moveVortex) w.moveVortex(W.id, W.x, W.z, W.strength * Math.max(0.05, k), W.r);
      const y = this.surf(W.x, W.z);
      // the pull: the river's own current does most of it; a little more here (all of it without a river)
      const dx = pp.x - W.x, dz = pp.z - W.z, d = Math.hypot(dx, dz) || 1e-3;
      if (pl.alive && d < W.r * 1.15 && this.hunterLow(0.9) && this.wet(pp.x, pp.z, 0.1)) {
        const f = (1 - d / (W.r * 1.15)) * k;
        const extra = W.id !== null ? 0.35 : 1;
        const tx = -dz / d, tz = dx / d; // counter-clockwise from above
        b.impulse.x += (tx * W.strength * 1.1 - (dx / d) * W.strength * 0.9) * f * extra * dt;
        b.impulse.z += (tz * W.strength * 1.1 - (dz / d) * W.strength * 0.9) * f * extra * dt;
        // the core bites
        W.tick -= dt;
        if (d < W.r * 0.28 && W.tick <= 0 && k > 0.5) {
          W.tick = 0.55;
          pl.takeHit({ base: W.dmg, kind: 'phys', source: 'contact', knock: 0, status: [{ id: 'slow', stacks: 1, dur: 1.2 }] }, new THREE.Vector3(W.x, y, W.z));
          this.ctx.shake(0.15);
        }
      }
      // spray wound round the rim, mist in the throat, reeds and wrack circling in
      if (this.near(W.x, W.z) && k > 0.05) {
        const P = this.ctx.particles;
        for (let n = 0; n < 3; n++) {
          if (!rnd.chance(k * 0.9)) continue;
          const a = rnd.next() * TAU, rr = W.r * (0.35 + rnd.next() * 0.7);
          const px = W.x + Math.cos(a) * rr, pz = W.z + Math.sin(a) * rr;
          if (!this.wet(px, pz, 0.05)) continue;
          const sp = W.strength * (0.6 + (1 - rr / W.r) * 0.8);
          P.emit({ pos: { x: px, y: this.surf(px, pz) + 0.05, z: pz }, count: 2, vel: { x: -Math.sin(a) * sp * 0.5, y: 1.6, z: Math.cos(a) * sp * 0.5 }, spread: 0.8, gravity: 9, drag: 0.8, life: [0.4, 0.8], size: [0.08, 0.04], sprite: 'drop', color: SPRAY, ground: true });
        }
        if (rnd.chance(dt * 6 * k)) P.emit({ pos: { x: W.x, y: y + 0.2, z: W.z }, count: 1, vel: { x: 0, y: 0.8, z: 0 }, spread: W.r * 0.15, life: [1.0, 1.8], size: [0.8, 2.2], sprite: 'mist', color: [0xe8f6f4, 0xd0ece8], alpha: 0.4, drag: 1.4, rot: 6, rotSpeed: 1.5 });
        if (rnd.chance(dt * 3 * k)) {
          const a = rnd.next() * TAU;
          P.emit({ pos: { x: W.x + Math.cos(a) * W.r * 0.8, y: y + 0.08, z: W.z + Math.sin(a) * W.r * 0.8 }, count: 1, vel: { x: -Math.sin(a) * 4, y: 0.1, z: Math.cos(a) * 4 }, spread: 0.3, life: [1.2, 2.0], size: [0.12, 0.08], sprite: 'twig', color: DEBRIS, drag: 0.5, rot: 6, rotSpeed: 4 });
        }
        if (W.id === null && rnd.chance(dt * 10 * k)) this.ctx.fx.ring({ x: W.x, y: y + 0.08, z: W.z }, 0xd8fbff, W.r * (0.5 + rnd.next() * 1.4), 0.5);
      }
      if (W.t >= W.life + 0.8) {
        if (W.id !== null) w?.endVortex?.(W.id);
        this.whirls.splice(i, 1);
      }
    }
  }

  // ================================================================== surge waves
  /** a surge from (x, z): a ring, or one-sided toward (dirX, dirZ). Jump the crest or be thrown */
  wave(x: number, z: number, o: { dirX?: number; dirZ?: number; spread?: number; amp?: number; speed?: number; width?: number; range?: number; dmg?: number; knock?: number; lip?: boolean } = {}) {
    const dl = Math.hypot(o.dirX ?? 0, o.dirZ ?? 0);
    const W: Wave = {
      x, z,
      dx: dl > 0 ? (o.dirX ?? 0) / dl : 0,
      dz: dl > 0 ? (o.dirZ ?? 0) / dl : 0,
      spread: dl > 0 ? o.spread ?? 2.5 : 0,
      speed: o.speed ?? 11,
      amp: o.amp ?? 1.2,
      width: o.width ?? 3,
      range: o.range ?? 34,
      t: 0,
      dmg: o.dmg ?? 14,
      knock: o.knock ?? 9,
      hit: false,
      lip: null,
      native: false,
    };
    const w = this.water;
    if (w?.pushWave) {
      w.pushWave(x, z, { amp: Math.min(1.4, W.amp * 0.8), speed: W.speed, width: W.width, life: W.range / W.speed + 0.4, dirX: W.dx || undefined, dirZ: W.dz || undefined, spread: W.spread || undefined });
      W.native = true;
    }
    if (o.lip !== false && W.amp >= 0.8) W.lip = new Lip(this.ctx.scene, W.dx || W.dz ? 40 : 72, CURL.length, 0.6);
    this.waves.push(W);
    this.ctx.sfx('whoosh_big', { x, y: this.surf(x, z), z }, 0.8, 0.55);
    return W;
  }
  /** the lobe weight of a one-sided wave toward a direction (1 = straight ahead) */
  private lobe(W: Wave, ax: number, az: number) {
    if (!W.spread) return 1;
    const c = ax * W.dx + az * W.dz;
    return c <= 0 ? 0 : Math.pow(c, W.spread);
  }
  private updateWaves(dt: number) {
    const pl = this.player, pp = pl.pos;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const W = this.waves[i];
      W.t += dt;
      const R = W.speed * W.t;
      const fade = clamp(1 - (R - W.range * 0.7) / (W.range * 0.3), 0, 1) * clamp(W.t / 0.25, 0, 1);
      // the crest catches the hunter when it passes under him (in the air over it, he is safe)
      if (!W.hit && pl.alive) {
        const dx = pp.x - W.x, dz = pp.z - W.z, d = Math.hypot(dx, dz) || 1e-3;
        const lw = this.lobe(W, dx / d, dz / d);
        if (lw > 0.35 && Math.abs(d - R) < W.width * 0.6 && this.wet(pp.x, pp.z, 0.05) && this.hunterLow(0.5 + W.amp * 0.7) && fade > 0.2) {
          W.hit = true;
          const s = lw * fade;
          if (W.dmg > 0) pl.takeHit({ base: W.dmg * s, kind: 'phys', source: 'contact', knock: W.knock * s }, new THREE.Vector3(W.x, pp.y, W.z));
          pl.board.impulse.x += (dx / d) * W.speed * 0.55 * s;
          pl.board.impulse.z += (dz / d) * W.speed * 0.55 * s;
          pl.board.impulse.y += 3 + W.amp * 2.5 * s;
          this.splash(pp.x, pp.z, 1.4 + W.amp * 0.6);
          this.ctx.shake(0.2 + W.amp * 0.1);
        }
      }
      // the lip: a curling white sheet riding the crest
      if (W.lip) {
        const L = W.lip;
        const N = L.N;
        const a0 = W.spread ? Math.atan2(W.dx, W.dz) - Math.acos(Math.pow(0.35, 1 / W.spread)) : 0;
        const a1 = W.spread ? Math.atan2(W.dx, W.dz) + Math.acos(Math.pow(0.35, 1 / W.spread)) : TAU;
        for (let n = 0; n < N; n++) {
          const a = a0 + ((a1 - a0) * n) / (N - 1);
          const ux = Math.sin(a), uz = Math.cos(a);
          const lw = this.lobe(W, ux, uz);
          const cx = W.x + ux * R, cz = W.z + uz * R;
          const wet = this.wet(cx, cz, 0.1) ? 1 : 0;
          const base = this.surf(cx, cz) - 0.08;
          const amp = W.amp * (W.native ? 0.6 : 1) * fade * (W.spread ? Math.min(1, lw * 1.6) : 1) * wet * (0.85 + Math.sin(a * 7 + W.t * 3) * 0.15);
          for (let j = 0; j < CURL.length; j++) {
            const [fu, fv] = CURL[j];
            const off = fu * W.width * 0.5;
            L.set(n, j, cx + ux * off, base + fv * amp * (0.9 + W.width * 0.04), cz + uz * off);
          }
          // spray thrown off the lip
          if (amp > 0.3 && rnd.chance(0.06) && this.near(cx, cz, 70)) this.ctx.particles.emit({ pos: { x: cx + ux * 0.2, y: base + amp, z: cz + uz * 0.2 }, count: 3, vel: { x: ux * W.speed * 0.5, y: 2.4, z: uz * W.speed * 0.5 }, spread: 1.2, gravity: 12, drag: 0.6, life: [0.35, 0.7], size: [0.08, 0.04], sprite: 'drop', color: SPRAY, ground: true });
        }
        L.commit(fade);
      } else if (this.near(W.x, W.z) && fade > 0.1) {
        // no lip: spray marks the crest
        for (let n = 0; n < 4; n++) {
          const a = W.spread ? Math.atan2(W.dx, W.dz) + (rnd.next() - 0.5) * 1.6 : rnd.next() * TAU;
          const ux = Math.sin(a), uz = Math.cos(a);
          if (this.lobe(W, ux, uz) < 0.3) continue;
          const cx = W.x + ux * R, cz = W.z + uz * R;
          if (!this.wet(cx, cz, 0.05)) continue;
          this.ctx.particles.emit({ pos: { x: cx, y: this.surf(cx, cz) + 0.1, z: cz }, count: 2, vel: { x: ux * W.speed * 0.4, y: 2 + W.amp, z: uz * W.speed * 0.4 }, spread: 1, gravity: 12, life: [0.3, 0.6], size: [0.07, 0.04], sprite: 'drop', color: SPRAY, ground: true });
        }
      }
      if (R > W.range) {
        W.lip?.dispose();
        this.waves.splice(i, 1);
      }
    }
  }

  // ================================================================== columns: water spouts, steam geysers, lava fountains
  /** a geyser at (x, z) after `delay` s of boiling (warn ring), knocking the hunter up */
  column(x: number, z: number, o: { kind?: 'water' | 'steam' | 'lava'; delay?: number; r?: number; h?: number; dmg?: number; knock?: number; warn?: boolean; boil?: boolean } = {}) {
    let kind = o.kind ?? 'water';
    // where the river runs as lava, steam becomes fire
    if (kind === 'steam' && (this.water?.lavaAt?.(x, z) ?? 0) > 0.5) kind = 'lava';
    const C: Column = { x, z, kind, delay: o.delay ?? 1.1, t: 0, r: o.r ?? 2.4, h: o.h ?? 7, dmg: o.dmg ?? 16, knock: o.knock ?? 10, hit: false, tick: 0, boil: o.boil !== false };
    if (o.warn !== false && C.delay > 0.2) this.enemies.warn.circle(x, z, C.r + 0.4, C.delay, 'heavy');
    this.cols.push(C);
    return C;
  }
  private updateCols(dt: number) {
    const pl = this.player, pp = pl.pos;
    const P = this.ctx.particles;
    for (let i = this.cols.length - 1; i >= 0; i--) {
      const C = this.cols[i];
      const t0 = C.t;
      C.t += dt;
      const y = this.surf(C.x, C.z);
      const vis = this.near(C.x, C.z);
      if (C.t < C.delay) {
        // the boil: bubbles, a quiver of rings, wisps
        const k = C.t / C.delay;
        if (vis && C.boil) {
          if (rnd.chance(dt * (10 + k * 30))) this.ctx.fx.bubbles({ x: C.x + (rnd.next() - 0.5) * C.r, y: y + 0.05, z: C.z + (rnd.next() - 0.5) * C.r }, 2);
          if (C.kind !== 'water' && rnd.chance(dt * (4 + k * 10))) P.emit({ pos: { x: C.x, y: y + 0.2, z: C.z }, count: 1, vel: { x: 0, y: 1.5, z: 0 }, spread: C.r * 0.5, life: [0.8, 1.4], size: [0.5, 1.4], sprite: 'mist', color: C.kind === 'lava' ? [0x8a6a5a, 0x6a5048] : STEAM, alpha: 0.45, drag: 1.2, rot: 6, rotSpeed: 0.6 });
          if (C.kind === 'lava' && rnd.chance(dt * 12)) P.emit({ pos: { x: C.x, y: y + 0.1, z: C.z }, count: 2, spread: C.r * 0.6, up: 2, life: [0.4, 0.9], size: [0.08, 0.03], sprite: 'spark', color: LAVA, additive: true, gravity: 3 });
          if (rnd.chance(dt * 5)) this.ctx.fx.ring({ x: C.x, y: y + 0.06, z: C.z }, C.kind === 'lava' ? 0xff9a3a : 0xe0f8ff, C.r * 1.6, 0.4);
        }
        continue;
      }
      if (t0 < C.delay) {
        // the eruption
        const w = this.water;
        if (C.kind !== 'lava' && w?.pushWave) w.pushWave(C.x, C.z, { amp: 0.45, speed: 8, width: 2, life: 1.6 });
        w?.splash?.(C.x, C.z, 2);
        this.ctx.shake(0.18);
        this.ctx.sfx(C.kind === 'water' ? 'explosion' : 'poison_burst', { x: C.x, y, z: C.z }, 0.7, C.kind === 'water' ? 0.7 : 0.5);
        if (C.kind === 'lava') this.ctx.fx.light({ x: C.x, y: y + 2, z: C.z }, 0xff8a3a, 10, 0.6, 18);
        if (vis) {
          const cols = C.kind === 'water' ? SPRAY : C.kind === 'steam' ? STEAM : LAVA;
          // the core shoots straight up, a crown of drops falls back, a skirt of mist rolls out
          P.emit({ pos: { x: C.x, y: y + 0.2, z: C.z }, count: 34, vel: { x: 0, y: C.h * 2.1, z: 0 }, spread: C.r * 0.7, jitter: C.r * 0.3, gravity: 13, drag: 0.25, life: [0.7, 1.3], size: [0.12, 0.06], sprite: C.kind === 'lava' ? 'spark' : 'drop', color: cols, additive: C.kind === 'lava', ground: true, stretch: 0.04 });
          P.emit({ pos: { x: C.x, y: y + 0.4, z: C.z }, count: 14, vel: { x: 0, y: C.h * 1.3, z: 0 }, spread: C.r * 0.4, jitter: C.r * 0.3, life: [0.9, 1.6], size: [0.8, 2.4], sprite: C.kind === 'lava' ? ['flame0', 'flame1', 'flame2'] : ['cloud0', 'cloud1', 'cloud2', 'mist'], color: C.kind === 'lava' ? [0xffffff] : C.kind === 'steam' ? STEAM : [0xf4fbff, 0xe0f2f2], alpha: C.kind === 'lava' ? 1 : 0.6, additive: C.kind === 'lava', animate: C.kind === 'lava', drag: 1.6, rot: 6, rotSpeed: 0.8 });
          this.ctx.fx.waterSplash({ x: C.x, y: y + 0.05, z: C.z }, C.kind === 'lava' ? 1 : 2.4, undefined, C.kind === 'lava' ? 0xff9a3a : 0xdff4f2);
          if (C.kind === 'lava') this.ctx.fx.flames({ x: C.x, y: y + 0.3, z: C.z }, 8, C.r);
        }
      }
      // the column stands for a moment: it throws the hunter up, scalds, burns
      const life = C.kind === 'water' ? 0.9 : 1.8;
      const dd = Math.hypot(pp.x - C.x, pp.z - C.z);
      if (pl.alive && dd < C.r && pp.y < y + C.h * 0.8) {
        if (!C.hit) {
          C.hit = true;
          C.tick = 0.45;
          if (C.dmg > 0) pl.takeHit({ base: C.dmg, kind: C.kind === 'water' ? 'phys' : 'magic', source: 'contact', knock: 0, status: C.kind === 'water' ? undefined : [{ id: 'burn', stacks: C.kind === 'lava' ? 3 : 1, dur: 3 }] }, new THREE.Vector3(C.x, y, C.z));
          pl.board.impulse.y += C.knock;
          pl.board.impulse.x += ((pp.x - C.x) / (dd || 1)) * 3;
          pl.board.impulse.z += ((pp.z - C.z) / (dd || 1)) * 3;
        } else if (C.kind !== 'water') {
          C.tick -= dt;
          if (C.tick <= 0) {
            C.tick = 0.45;
            pl.takeHit({ base: C.dmg * 0.25, kind: 'magic', source: 'contact', knock: 0, status: [{ id: 'burn', stacks: 1, dur: 2 }] });
          }
        }
      }
      if (vis && C.kind !== 'water' && rnd.chance(dt * 18)) P.emit({ pos: { x: C.x, y: y + C.h * 0.3 * rnd.next(), z: C.z }, count: 1, vel: { x: 0, y: C.h * 0.5, z: 0 }, spread: C.r * 0.5, life: [0.8, 1.4], size: [0.8, 2.0], sprite: C.kind === 'lava' ? ['puff0', 'puff1'] : ['cloud0', 'cloud1', 'mist'], color: C.kind === 'lava' ? [0x4a3a34, 0x2e2420] : STEAM, alpha: 0.5, drag: 1, rot: 6, rotSpeed: 0.5 });
      if (C.t > C.delay + life) this.cols.splice(i, 1);
    }
  }

  // ================================================================== the parting
  /** the river parts along (dx, dz) through (x, z): two walls of water stand `hold` s, then crash together */
  part(x: number, z: number, dx: number, dz: number, o: { len?: number; width?: number; hold?: number; dmg?: number } = {}) {
    const l = Math.hypot(dx, dz) || 1;
    const P: Part = { x, z, dx: dx / l, dz: dz / l, len: o.len ?? 40, width: o.width ?? 7, hold: o.hold ?? 3, t: 0, dmg: o.dmg ?? 22, walls: [], crashed: false, hit: false };
    P.walls = [new Lip(this.ctx.scene, 36, WALL.length, -1.6), new Lip(this.ctx.scene, 36, WALL.length, -1.6)];
    for (const w of P.walls) w.mat.uniforms.uMid.value.setHex(0x4a9a96);
    this.parts.push(P);
    // the water heaves out of the lane: one-sided surges both ways
    const w = this.water;
    if (w?.pushWave)
      for (const s of [1, -1]) for (const f of [-0.3, 0.3]) w.pushWave(x + P.dx * P.len * f + P.dz * s * P.width * 0.5, z + P.dz * P.len * f - P.dx * s * P.width * 0.5, { amp: 0.9, speed: 9, width: 3, life: 1.6, dirX: P.dz * s, dirZ: -P.dx * s, spread: 3 });
    this.ctx.sfx('quake_rumble', { x, y: this.surf(x, z), z }, 1, 0.5);
    this.ctx.sfx('water_loop', { x, y: this.surf(x, z), z }, 1, 0.45);
    return P;
  }
  /** the hunter inside a part's lane (signed offset across it, distance along it) */
  inLane(P: Part, x: number, z: number) {
    const rx = x - P.x, rz = z - P.z;
    const along = rx * P.dx + rz * P.dz, across = rx * P.dz - rz * P.dx;
    return Math.abs(along) < P.len * 0.5 && Math.abs(across) < P.width * 0.5 + 0.6;
  }
  private updateParts(dt: number) {
    const pl = this.player, pp = pl.pos;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const P = this.parts[i];
      P.t += dt;
      const rise = clamp(P.t / 0.9, 0, 1);
      const crashT = P.t - (0.9 + P.hold);
      const shut = clamp(crashT / 0.75, 0, 1);
      const H = 4.6 * (1 - Math.pow(1 - rise, 3)) * (1 - shut * 0.75);
      // the walls: their faces toward the lane, sliding together as they crash
      P.walls.forEach((L, s) => {
        const side = s === 0 ? 1 : -1;
        const nx = P.dz * side, nz = -P.dx * side; // outward normal of this wall
        const off = P.width * 0.5 * (1 - shut);
        for (let n = 0; n < L.N; n++) {
          const u = n / (L.N - 1) - 0.5;
          const ax = P.x + P.dx * u * P.len, az = P.z + P.dz * u * P.len;
          const taper = Math.min(1, (0.5 - Math.abs(u)) * 7);
          const h = H * taper * (0.92 + Math.sin(u * 23 + P.t * 2.2 + s) * 0.08);
          const wx = ax + nx * off, wz = az + nz * off;
          const base = this.surf(wx, wz) - 0.1;
          for (let j = 0; j < WALL.length; j++) {
            const [fu, fv] = WALL[j];
            // fu < 0 is outward (the wall's back slope), fu > 0 leans out over the lane
            L.set(n, j, wx - nx * fu * 1.4, base + fv * h, wz - nz * fu * 1.4);
          }
          // water sheets off the lip into the lane
          if (h > 1 && rnd.chance(0.03) && this.near(wx, wz, 70)) this.ctx.particles.emit({ pos: { x: wx - nx * 0.4, y: base + h, z: wz - nz * 0.4 }, count: 3, vel: { x: -nx * 1.6, y: -0.5, z: -nz * 1.6 }, spread: 0.6, gravity: 13, life: [0.5, 0.9], size: [0.08, 0.05], sprite: 'drop', color: SPRAY, ground: true, stretch: 0.03 });
        }
        L.commit(rise * (1 - clamp((crashT - 0.6) / 0.4, 0, 1)));
      });
      // mist hanging in the lane
      if (this.near(P.x, P.z) && rise > 0.5 && shut < 1 && rnd.chance(dt * 6)) {
        const u = rnd.next() - 0.5;
        this.ctx.particles.emit({ pos: { x: P.x + P.dx * u * P.len, y: this.surf(P.x, P.z) + 0.5, z: P.z + P.dz * u * P.len }, count: 1, vel: { x: 0, y: 0.4, z: 0 }, spread: P.width * 0.3, life: [1.2, 2.0], size: [1, 2.6], sprite: 'mist', color: [0xe8f6f4, 0xd8ecea], alpha: 0.35, drag: 1.2, rot: 6, rotSpeed: 0.4 });
      }
      // the crash: the walls meet over the lane
      if (crashT > 0.6 && !P.crashed) {
        P.crashed = true;
        for (let n = 0; n < 8; n++) {
          const u = n / 7 - 0.5;
          this.splash(P.x + P.dx * u * P.len * 0.9, P.z + P.dz * u * P.len * 0.9, 2.2);
        }
        const w = this.water;
        if (w?.pushWave) for (const f of [-0.3, 0, 0.3]) w.pushWave(P.x + P.dx * P.len * f, P.z + P.dz * P.len * f, { amp: 1.1, speed: 8, width: 3, life: 2 });
        this.ctx.shake(0.45);
        this.ctx.sfx('explosion_big', { x: P.x, y: this.surf(P.x, P.z), z: P.z }, 0.8, 0.5);
        if (!P.hit && pl.alive && this.inLane(P, pp.x, pp.z) && this.hunterLow(2.5)) {
          P.hit = true;
          pl.takeHit({ base: P.dmg, kind: 'phys', source: 'contact', knock: 6 }, new THREE.Vector3(pp.x, pp.y - 1, pp.z));
          pl.board.impulse.y += 9;
        }
      }
      if (crashT > 1.2) {
        for (const L of P.walls) L.dispose();
        this.parts.splice(i, 1);
      }
    }
  }

  // ================================================================== lava
  /** the water turns to lava in a ragged pool for `life` s (burning), then crusts over */
  lava(x: number, z: number, o: { r?: number; life?: number; dps?: number } = {}) {
    const r = o.r ?? 5, life = o.life ?? 8;
    const seed = rnd.next() * 50;
    // a domed, ragged disc (rings x segments), the rim warped by noise
    const RN = 10, SN = 56;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= RN; i++)
      for (let j = 0; j < SN; j++) {
        const a = (j / SN) * TAU;
        const rim = 1 + Math.sin(a * 3 + seed) * 0.12 + Math.sin(a * 7 + seed * 2) * 0.07 + Math.sin(a * 13 + seed * 3) * 0.04;
        const rr = (i / RN) * r * rim;
        pos.push(Math.cos(a) * rr, 0.05 + (1 - (i / RN) ** 2) * 0.12, Math.sin(a) * rr);
        uv.push(j / SN, i / RN);
      }
    for (let i = 0; i < RN; i++)
      for (let j = 0; j < SN; j++) {
        const a = i * SN + j, b = i * SN + ((j + 1) % SN), c = (i + 1) * SN + j, d = (i + 1) * SN + ((j + 1) % SN);
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      vertexShader: LIP_VERT,
      fragmentShader: LAVA_FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: { ...atmoFogUniforms(), uTime: globalUniforms.uTime, uCool: { value: 0 }, uSeed: { value: seed } },
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, this.surf(x, z), z);
    mesh.renderOrder = 4;
    this.ctx.scene.add(mesh);
    this.pools.push({ x, z, r, t: 0, life, dps: o.dps ?? 14, tick: 0, mesh, seed });
    this.ctx.sfx('poison_burst', { x, y: mesh.position.y, z }, 0.8, 0.4);
    this.ctx.fx.light({ x, y: mesh.position.y + 1.5, z }, 0xff7a2a, 9, 0.8, 16);
    for (let n = 0; n < 5; n++) this.ctx.particles.emit({ pos: { x: x + (rnd.next() - 0.5) * r, y: mesh.position.y + 0.2, z: z + (rnd.next() - 0.5) * r }, count: 2, spread: 1.5, up: 1.6, life: [1.2, 2.0], size: [1, 2.4], sprite: ['cloud0', 'cloud1', 'mist'], color: STEAM, alpha: 0.55, drag: 1.1, rot: 6, rotSpeed: 0.5 });
  }
  private updatePools(dt: number) {
    const pl = this.player, pp = pl.pos;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const L = this.pools[i];
      L.t += dt;
      const cool = clamp((L.t - L.life) / 2.5, 0, 1);
      const mat = L.mesh.material as THREE.ShaderMaterial;
      mat.uniforms.uCool.value = cool;
      L.mesh.position.y = damp(L.mesh.position.y, this.surf(L.x, L.z) - cool * 0.3, 4, dt);
      const s = clamp(L.t / 0.6, 0, 1);
      L.mesh.scale.setScalar(0.3 + 0.7 * (1 - Math.pow(1 - s, 3)));
      if (cool < 0.5 && pl.alive && Math.hypot(pp.x - L.x, pp.z - L.z) < L.r * 0.92 && this.hunterLow(0.6)) {
        L.tick -= dt;
        if (L.tick <= 0) {
          L.tick = 0.4;
          pl.takeHit({ base: L.dps * 0.4, kind: 'magic', source: 'burn' as any, knock: 0, status: [{ id: 'burn', stacks: 2, dur: 2.5 }] }, new THREE.Vector3(L.x, pp.y, L.z));
          this.ctx.fx.flames({ x: pp.x, y: pp.y + 0.3, z: pp.z }, 3, 0.8);
        }
      }
      if (this.near(L.x, L.z) && cool < 0.8) {
        const y = L.mesh.position.y;
        if (rnd.chance(dt * 14)) {
          const a = rnd.next() * TAU, rr = rnd.next() * L.r * 0.85;
          this.ctx.particles.emit({ pos: { x: L.x + Math.cos(a) * rr, y: y + 0.1, z: L.z + Math.sin(a) * rr }, count: 2, spread: 0.6, up: 2.4, life: [0.5, 1.1], size: [0.07, 0.02], sprite: 'spark', color: LAVA, additive: true, gravity: 2 });
        }
        if (rnd.chance(dt * 4)) this.ctx.particles.emit({ pos: { x: L.x + (rnd.next() - 0.5) * L.r, y: y + 0.3, z: L.z + (rnd.next() - 0.5) * L.r }, count: 1, vel: { x: 0, y: 1.2, z: 0 }, spread: 0.6, life: [1.4, 2.4], size: [0.9, 2.2], sprite: ['cloud0', 'cloud1'], color: [0x5a4a44, 0x3a302c], alpha: 0.45, drag: 0.8, rot: 6, rotSpeed: 0.3 });
        // a lava bubble swells and bursts
        if (rnd.chance(dt * 1.5) && cool < 0.3) {
          const a = rnd.next() * TAU, rr = rnd.next() * L.r * 0.6;
          this.ctx.particles.emit({ pos: { x: L.x + Math.cos(a) * rr, y: y + 0.15, z: L.z + Math.sin(a) * rr }, count: 8, spread: 1.4, up: 3, life: [0.5, 0.9], size: [0.1, 0.05], sprite: 'drop', color: LAVA, additive: true, gravity: 12, ground: true });
        }
      }
      if (L.t > L.life + 3) {
        L.mesh.removeFromParent();
        L.mesh.geometry.dispose();
        mat.dispose();
        this.pools.splice(i, 1);
      }
    }
  }

  // ================================================================== the sun glint
  /** a blinding glint of reflected sun on the water: it crawls after the hunter and burns where it lies */
  glare(x: number, z: number, from: () => THREE.Vector3, o: { dur?: number; speed?: number; dps?: number } = {}) {
    const G: Glare = { x, z, t: 0, dur: o.dur ?? 5, speed: o.speed ?? 8, dps: o.dps ?? 18, tick: 0, from };
    this.glares.push(G);
    this.ctx.sfx('divine_chime', { x, y: this.surf(x, z), z }, 0.7, 1.4);
    return G;
  }
  private updateGlares(dt: number) {
    const pl = this.player, pp = pl.pos;
    const P = this.ctx.particles;
    for (let i = this.glares.length - 1; i >= 0; i--) {
      const G = this.glares[i];
      G.t += dt;
      // it follows the sun across the water, quicker as it warms; it will not leave the river
      const sp = G.speed * (0.6 + Math.min(0.6, G.t * 0.25));
      const dx = pp.x - G.x, dz = pp.z - G.z, d = Math.hypot(dx, dz) || 1e-3;
      const nx = G.x + (dx / d) * Math.min(d, sp * dt), nz = G.z + (dz / d) * Math.min(d, sp * dt);
      if (this.wet(nx, nz, 0.05) || !this.water) {
        G.x = nx;
        G.z = nz;
      }
      const y = this.surf(G.x, G.z) + 0.06;
      const k = clamp(G.t / 0.5, 0, 1) * clamp((G.dur - G.t) / 0.5, 0, 1);
      // the burn where it lies
      if (pl.alive && d < 2.4 && this.hunterLow(1.2) && k > 0.4) {
        G.tick -= dt;
        if (G.tick <= 0) {
          G.tick = 0.35;
          pl.takeHit({ base: G.dps * 0.35, kind: 'magic', source: 'divine' as any, knock: 0, status: [{ id: 'burn', stacks: 1, dur: 2 }] }, new THREE.Vector3(G.x, y, G.z));
        }
      }
      if (this.near(G.x, G.z) && k > 0) {
        // the glint: a white-gold star on the water, a shimmer of sparkles round it
        P.emit({ pos: { x: G.x, y: y + 0.1, z: G.z }, count: 1, life: [0.1, 0.16], size: [2.6 * k, 1.4 * k], sprite: 'star4', color: [0xfff6d8, 0xffe8a0], additive: true });
        if (rnd.chance(0.7)) P.emit({ pos: { x: G.x, y, z: G.z }, count: 3, spread: 2.2, up: 0.4, life: [0.2, 0.45], size: [0.16, 0.04], sprite: 'star4', color: [0xffe8a0, 0xfff6e0], additive: true, jitter: 1.4 });
        // the reflected ray back up to its source: a stream of motes along the line
        const s = G.from();
        for (let n = 0; n < 4; n++) {
          const f = rnd.next();
          P.emit({ pos: { x: G.x + (s.x - G.x) * f, y: y + (s.y - y) * f, z: G.z + (s.z - G.z) * f }, count: 1, spread: 0.25, life: [0.12, 0.25], size: [0.32 * k, 0.08], sprite: 'spark', color: [0xfff2c8, 0xffd27a], additive: true });
        }
        if (rnd.chance(dt * 8)) this.ctx.fx.light({ x: G.x, y: y + 1, z: G.z }, 0xffe0a0, 5 * k, 0.15, 10);
        if (rnd.chance(dt * 10)) P.emit({ pos: { x: G.x, y: y + 0.1, z: G.z }, count: 1, vel: { x: 0, y: 1, z: 0 }, spread: 1, life: [0.6, 1.0], size: [0.5, 1.4], sprite: 'mist', color: [0xfff4e0], alpha: 0.35, drag: 1.2, rot: 6, rotSpeed: 0.4 });
      }
      if (G.t > G.dur) this.glares.splice(i, 1);
    }
  }

  // ================================================================== hull wakes
  /**
   * Per frame, for a big hull under way: its bow wave shoves the hunter aside and its wake
   * throws him outward (pos, heading yaw, speed m/s, beam and length m).
   */
  hullWake(x: number, z: number, yaw: number, speed: number, beam: number, len: number, dt: number) {
    if (speed < 2.5) return;
    const pl = this.player, pp = pl.pos;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const sx = Math.cos(yaw), sz = -Math.sin(yaw);
    const rx = pp.x - x, rz = pp.z - z;
    const along = rx * fx + rz * fz, across = rx * sx + rz * sz;
    const k = clamp((speed - 2.5) / 8, 0, 1.3);
    if (pl.alive && this.hunterLow(0.8) && this.wet(pp.x, pp.z, 0.1)) {
      const side = Math.sign(across) || 1;
      // the bow wave: ahead of the stem, it shoves sideways and lifts
      if (along > len * 0.4 && along < len * 0.5 + 7 && Math.abs(across) < beam * 0.5 + 3) {
        pl.board.impulse.x += (sx * side * 9 + fx * 4) * k * dt;
        pl.board.impulse.z += (sz * side * 9 + fz * 4) * k * dt;
        pl.board.impulse.y += 3 * k * dt;
      }
      // the wake: alongside and astern, a band of rough water that throws outward
      else if (along < len * 0.45 && along > -len * 0.5 - 14 && Math.abs(across) > beam * 0.5 - 0.5 && Math.abs(across) < beam * 0.5 + 6 + Math.max(0, -along - len * 0.3) * 0.35) {
        pl.board.impulse.x += sx * side * 7 * k * dt;
        pl.board.impulse.z += sz * side * 7 * k * dt;
      }
    }
    // a surge rolls off her bow every so often, and spray flies at the stem
    this.pushT -= dt;
    const w = this.water;
    // (sparingly: the river holds only a few surges at once, and the boss's own waves come first)
    if (this.pushT <= 0 && w?.pushWave && !this.waves.length) {
      this.pushT = 1.6;
      const s = (this.wakeSide = -this.wakeSide);
      w.pushWave(x + fx * len * 0.4 + sx * s * beam * 0.4, z + fz * len * 0.4 + sz * s * beam * 0.4, { amp: 0.25 + k * 0.25, speed: 6, width: 2.4, life: 1.6, dirX: sx * s + fx * 0.4, dirZ: sz * s + fz * 0.4, spread: 2.5 });
    }
    this.wakeT -= dt;
    if (this.wakeT <= 0 && this.near(x, z, 90)) {
      this.wakeT = 0.05;
      const bx = x + fx * len * 0.5, bz = z + fz * len * 0.5;
      for (const s of [1, -1]) this.ctx.particles.emit({ pos: { x: bx + sx * s * beam * 0.3, y: this.surf(bx, bz) + 0.2, z: bz + sz * s * beam * 0.3 }, count: 3, vel: { x: sx * s * 3 + fx * speed * 0.6, y: 2 + k * 2, z: sz * s * 3 + fz * speed * 0.6 }, spread: 1.4, gravity: 12, drag: 0.5, life: [0.4, 0.8], size: [0.1, 0.05], sprite: 'drop', color: SPRAY, ground: true });
    }
  }

  // ================================================================== per frame
  update(dt: number) {
    if (this.whirls.length) this.updateWhirls(dt);
    if (this.waves.length) this.updateWaves(dt);
    if (this.cols.length) this.updateCols(dt);
    if (this.parts.length) this.updateParts(dt);
    if (this.pools.length) this.updatePools(dt);
    if (this.glares.length) this.updateGlares(dt);
    void _v;
  }
  get busy() {
    return this.whirls.length + this.waves.length + this.cols.length + this.parts.length + this.glares.length > 0;
  }

  clear() {
    const w = this.water;
    for (const W of this.whirls) if (W.id !== null) w?.endVortex?.(W.id);
    for (const W of this.waves) W.lip?.dispose();
    for (const P of this.parts) for (const L of P.walls) L.dispose();
    for (const L of this.pools) {
      L.mesh.removeFromParent();
      L.mesh.geometry.dispose();
      (L.mesh.material as THREE.Material).dispose();
    }
    this.whirls = [];
    this.waves = [];
    this.cols = [];
    this.parts = [];
    this.pools = [];
    this.glares = [];
  }
}
