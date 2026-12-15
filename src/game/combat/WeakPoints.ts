// WEAK POINTS: every enemy family has one soft spot (the skull of a biped, the
// venom sac at the end of a scorpion's tail, a beetle's soft abdomen, a
// creature's glowing core). A rig can name its own in meta.weak (a part name,
// or a list, best first); otherwise the family default below picks the first
// part the rig has.
//
//  - Enemies.damage: a gun round whose line passes through the weak part deals
//    bonus damage (more while aiming down the sights), a crisp gold spark and a
//    hard ping. A headshot that is also the weak spot gets half the bonus (the
//    headshot already pays).
//  - WeakGlow: while the hunter aims down the sights, the weak parts of nearby
//    bodies in view light up from inside: the part's own voxel surface is drawn
//    again as an additive shell that glows hottest at the core and breathes in
//    a slow pulse, with an ember now and then drifting off it.
import * as THREE from 'three';
import type { Enemy, Enemies } from '../enemies/Enemies';
import type { Particles } from '../fx/Particles';

export const WEAK = {
  /** damage multiplier on a weak-point hit: from the hip / fully aimed */
  mul: 1.35,
  aimMul: 1.7,
  /** the share of the bonus a headshot that is also the weak spot keeps */
  headShare: 0.5,
  /** the hit test is this much more forgiving than the part */
  slop: 1.2,
  /** world radius bounds (m) */
  rMin: 0.14,
  rMax: 0.7,
  /** glow: range (m), most bodies lit at once */
  range: 70,
  max: 14,
};

/** weak parts per body family, best first (the first one the rig has wins) */
const FAMILY: Record<string, string[]> = {
  humanoid: ['core', 'heart', 'head'],
  scorpion: ['stinger', 'sac', 'tail6', 'tail5', 'tail4', 'tail3', 'tail'],
  beetle: ['core', 'abdomen', 'belly', 'head'],
  bird: ['head'],
  quad: ['heart', 'core', 'head'],
  lizard: ['head'],
  snake: ['head', 'jaw', 'seg1'],
  worm: ['head', 'jaw', 'seg1'],
  other: ['core', 'heart', 'eye', 'head', 'body'],
};

export interface WeakDef {
  /** part index in the rig */
  part: number;
  name: string;
  /** centre of the part (its own space) and its radius (m, before the enemy's scale) */
  c: THREE.Vector3;
  r: number;
}

const cache = new Map<string, WeakDef | null>();

/** the weak point of this enemy's rig (null: none) */
export function weakOf(e: Enemy): WeakDef | null {
  const key = e.rigKey + '|' + e.skel;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const idx = e.batch.partIndex;
  const meta = e.batch.meta ?? {};
  const named = meta.weak;
  const want: string[] = typeof named === 'string' ? [named] : Array.isArray(named) ? named.filter((x: unknown) => typeof x === 'string') : FAMILY[e.skel] ?? FAMILY.other;
  let name = want.find((n) => idx[n] !== undefined);
  // a scorpion without a named tip: its last tail segment
  if (!name && e.skel === 'scorpion') {
    for (let k = 9; k >= 1 && !name; k--) if (idx['tail' + k] !== undefined) name = 'tail' + k;
  }
  if (!name) for (const n of FAMILY.other) if (idx[n] !== undefined) (name ??= n);
  let def: WeakDef | null = null;
  if (name) {
    const part = idx[name];
    const g = e.batch.geo.parts[part]?.geo;
    if (g) {
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox!;
      const c = new THREE.Vector3();
      b.getCenter(c);
      const ex = b.max.x - b.min.x, ey = b.max.y - b.min.y, ez = b.max.z - b.min.z;
      // the mean half-extent: a long stinger is not as fat as it is long
      const r = ((ex + ey + ez) / 3) * 0.5;
      if (Number.isFinite(r) && r > 0) def = { part, name, c, r };
    }
  }
  cache.set(key, def);
  return def;
}

const _m = new THREE.Matrix4();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();

/** world centre and radius of an enemy's weak point (false: none, or the part is gone) */
export function weakWorld(en: Enemies, e: Enemy, out: THREE.Vector3): number {
  const def = weakOf(e);
  if (!def || e.hidden[def.part]) return 0;
  en.partMatrix(e, def.part, _m);
  out.copy(def.c).applyMatrix4(_m);
  if (!(Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z))) return 0;
  return Math.min(WEAK.rMax, Math.max(WEAK.rMin, def.r * e.scale));
}

/** does a round travelling along `dir` through `point` pass through the weak part? */
export function weakHit(en: Enemies, e: Enemy, point: THREE.Vector3, dir: { x: number; y?: number; z: number }): boolean {
  const r = weakWorld(en, e, _c);
  if (r <= 0) return false;
  _d.set(dir.x, dir.y ?? 0, dir.z);
  const L = _d.length();
  if (L < 1e-6) return false;
  _d.multiplyScalar(1 / L);
  const vx = _c.x - point.x, vy = _c.y - point.y, vz = _c.z - point.z;
  const t = vx * _d.x + vy * _d.y + vz * _d.z;
  const rr = r * WEAK.slop;
  if (t < -rr) return false;
  const d2 = vx * vx + vy * vy + vz * vz - t * t;
  return d2 < rr * rr;
}

// ------------------------------------------------------------------ the glow
const GLOW_VS = /* glsl */ `
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const GLOW_FS = /* glsl */ `
  uniform vec3 uCol;
  uniform vec3 uC;
  uniform float uR;
  uniform float uK;
  uniform float uT;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vec3 V = normalize(cameraPosition - vW);
    float fres = 1.0 - abs(dot(normalize(vN), V));
    float rim = pow(fres, 1.35);
    // hottest at the heart of the part, cooling toward its edges
    float d = length(vW - uC) / max(uR, 0.05);
    float core = exp(-d * d * 1.1);
    float pulse = 0.74 + 0.26 * sin(uT * 5.2);
    // a slow ripple travelling out from the core (it breathes)
    float wave = 0.5 + 0.5 * sin(d * 7.0 - uT * 7.5);
    // a soul-fire amber that has to read in full desert sun: a white-hot heart, a burning rim
    vec3 hot = mix(uCol, vec3(1.0, 0.88, 0.66), core * 0.32);
    float a = (core * (1.05 + wave * 0.4) + rim * 1.15 + 0.18) * pulse * uK * 1.35;
    gl_FragColor = vec4(hot * a, 1.0);
  }`;

interface GlowSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  ember: number;
}

const _frus = new THREE.Frustum();
const _pm = new THREE.Matrix4();
const _sph = new THREE.Sphere();
const _t = new THREE.Matrix4();
const _s = new THREE.Matrix4();
const _w = new THREE.Vector3();

/** the ADS reveal: weak parts glow from inside on the bodies in view */
export class WeakGlow {
  private slots: GlowSlot[] = [];
  private time = 0;
  private pick: { e: Enemy; d: number }[] = [];
  /** the glow's colour (a hot amber, the hunter's soul-fire) */
  color = new THREE.Color(1.0, 0.5, 0.12);

  constructor(private scene: THREE.Scene) {}

  private slot(i: number) {
    while (this.slots.length <= i) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uCol: { value: this.color }, uC: { value: new THREE.Vector3() }, uR: { value: 0.3 }, uK: { value: 0 }, uT: { value: 0 } },
        vertexShader: GLOW_VS,
        fragmentShader: GLOW_FS,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 30;
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.scene.add(mesh);
      this.slots.push({ mesh, mat, ember: Math.random() * 0.5 });
    }
    return this.slots[i];
  }

  /** k: 0..1 how far into the sights the hunter is (0 hides it all) */
  update(dt: number, en: Enemies, camera: THREE.PerspectiveCamera, k: number, particles?: Particles) {
    this.time += dt;
    let used = 0;
    if (k > 0.02) {
      _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frus.setFromProjectionMatrix(_pm);
      const pick = this.pick;
      pick.length = 0;
      const cp = camera.position;
      for (const e of en.list) {
        if (!e.alive || e.state === 'hidden' || e.state === 'burrow' || e.anim.hidden) continue;
        const d = e.pos.distanceTo(cp);
        if (d > WEAK.range) continue;
        _sph.center.set(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z);
        _sph.radius = Math.max(e.height, e.radius) * 0.8;
        if (!_frus.intersectsSphere(_sph)) continue;
        pick.push({ e, d });
      }
      pick.sort((a, b) => a.d - b.d);
      for (let i = 0; i < pick.length && used < WEAK.max; i++) {
        const e = pick[i].e;
        const def = weakOf(e);
        if (!def || e.hidden[def.part]) continue;
        const geo = e.batch.geo.parts[def.part]?.geo;
        if (!geo) continue;
        const s = this.slot(used++);
        en.partMatrix(e, def.part, _m);
        // the shell breathes a little bigger than the part, around its own centre
        const grow = 1.12 + 0.05 * Math.sin(this.time * 5.2 + e.id);
        _t.makeTranslation(def.c.x, def.c.y, def.c.z);
        _s.makeScale(grow, grow, grow);
        s.mesh.matrix.copy(_m).multiply(_t).multiply(_s).multiply(_t.makeTranslation(-def.c.x, -def.c.y, -def.c.z));
        s.mesh.matrixWorld.copy(s.mesh.matrix);
        if (s.mesh.geometry !== geo) s.mesh.geometry = geo;
        _w.copy(def.c).applyMatrix4(_m);
        const u = s.mat.uniforms;
        (u.uC.value as THREE.Vector3).copy(_w);
        u.uR.value = Math.min(WEAK.rMax, Math.max(WEAK.rMin, def.r * e.scale));
        // far bodies glow a touch harder so the spot still reads at a few pixels
        u.uK.value = k * (0.85 + Math.min(0.6, pick[i].d / 60));
        u.uT.value = this.time + e.id * 0.37;
        s.mesh.visible = true;
        // now and then an ember lifts off the spot
        s.ember -= dt;
        if (particles && s.ember <= 0 && pick[i].d < 40) {
          s.ember = 0.25 + Math.random() * 0.45;
          particles.emit({ pos: _w, count: 1, vel: { x: 0, y: 0.6, z: 0 }, spread: 0.5, jitter: u.uR.value * 0.6, life: [0.35, 0.7], size: [0.05, 0.012], sprite: 'glow8', additive: true, color: [0xffc060, 0xffe2a0], alpha: 0.8 * k, drag: 2, gravity: -0.6 });
        }
      }
    }
    for (let i = used; i < this.slots.length; i++) this.slots[i].mesh.visible = false;
  }

  dispose() {
    for (const s of this.slots) {
      s.mesh.removeFromParent();
      s.mat.dispose();
    }
    this.slots.length = 0;
  }
}
