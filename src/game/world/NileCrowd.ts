// Instanced rigs for the river's crowds (NileLife): every worker, bird and hippo of one
// kind is drawn by one instanced mesh per level of detail holding every part at once
// (render/RigTex), posed on the CPU by forward kinematics from a joint-angle buffer, so
// forty farmers cost a draw or two instead of hundreds of meshes.
//  - LOD: full voxel detail near, the part models downsampled 2x and 4x further out,
//    nothing past `hide`.
//  - The shadow look for people (every human is a black, featureless shadow): black, no
//    specular, a faint directional rim; `ghost` turns them to pale smoke that frays at
//    the edges (the burnt river's fleeing dead).
import * as THREE from 'three';
import type { RigGeo } from '../../engine/voxel/Rig';
import { downsampleModel } from '../../engine/voxel/VoxelModel';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { atmoFogUniforms, ensureInstFx, makeVoxelMaterial, voxelOptionsOf, type VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { RigTexture, mergeRigParts, rigDepthMaterial, rigVertex, type RigUniforms } from '../../engine/render/RigTex';
import { setShadowCount, setShadowGeo } from '../../engine/render/ShadowLod';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _s2 = new THREE.Vector3();
const _sph = new THREE.Sphere();

// ------------------------------------------------------------------ the shadow material (instanced)
const VS = /* glsl */ `
varying vec3 vNW; varying vec3 vVW; varying vec3 vWP;
#include <fog_pars_vertex>
void main(){
  vec4 lp = vec4(position, 1.0);
  vec3 ln = normal;
  #ifdef USE_INSTANCING
    lp = instanceMatrix * lp;
    ln = mat3(instanceMatrix) * ln;
  #endif
  vec4 wp = modelMatrix * lp;
  vNW = normalize(mat3(modelMatrix) * ln);
  vVW = cameraPosition - wp.xyz;
  vWP = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = /* glsl */ `
uniform vec3 uBase, uRimCol, uRimDir;
uniform float uRim, uGhost, uTime;
varying vec3 vNW; varying vec3 vVW; varying vec3 vWP;
#include <fog_pars_fragment>
float sh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  vec3 n = normalize(vNW), v = normalize(vVW);
  float fres = 1.0 - clamp(abs(dot(n, v)), 0.0, 1.0);
  float side = clamp(dot(n, uRimDir) * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = uBase + uRimCol * smoothstep(0.62, 0.98, fres) * (0.15 + 0.85 * side * side) * uRim;
  float a = 1.0;
  if (uGhost > 0.5) {
    // pale smoke: brighter at the silhouette, frayed and drifting upward, see-through
    float nn = sh(floor(vWP * 14.0 + vec3(0.0, -uTime * 3.0, 0.0))) * 0.6 + sh(floor(vWP * 4.0 + vec3(0.0, -uTime, 0.0))) * 0.4;
    if (nn < 0.22 + fres * 0.3) discard;
    col = mix(vec3(0.55, 0.6, 0.66), vec3(1.0, 0.78, 0.55), fres) * (0.55 + 0.45 * fres);
    a = 0.42 + 0.4 * fres;
  }
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;
export function crowdMaterial(o: { ghost?: boolean; rim?: number; rimColor?: number } = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    fog: true,
    transparent: !!o.ghost,
    depthWrite: !o.ghost,
    uniforms: {
      ...atmoFogUniforms(),
      uBase: { value: new THREE.Color(0x030204) },
      uRimCol: { value: new THREE.Color(o.rimColor ?? 0xb4bce0) },
      uRimDir: { value: new THREE.Vector3(0.3, 0.7, -0.6).normalize() },
      uRim: { value: o.rim ?? 0.6 },
      uGhost: { value: o.ghost ? 1 : 0 },
      uTime: { value: 0 },
    },
  });
  m.userData.shadow = true;
  return m;
}

// ------------------------------------------------------------------ instanced rigs
export interface InstRigOpts {
  /** distances (m): full detail inside `mid`, 2x down to `far`, 4x down to `hide` */
  mid: number;
  far: number;
  hide: number;
  shadow?: boolean;
  /** use the voxel material's per-instance fx (sharedVoxelMaterial needs it) */
  instFx?: boolean;
  /** downsample the near level too (big, distant-seen crowds) */
  nearDown?: number;
}
/** a whole-rig material for one level (render/RigTex): the crowd shader or a voxel material, posed from `u` */
function rigMaterial(base: THREE.Material, u: RigUniforms): THREE.Material {
  if ((base as THREE.ShaderMaterial).isShaderMaterial) {
    const b = base as THREE.ShaderMaterial;
    // the same uniform objects (the ghosts' clock ticks on the base material)
    const sh = { vertexShader: b.vertexShader, uniforms: { ...b.uniforms } };
    rigVertex(sh, u);
    const m = new THREE.ShaderMaterial({ vertexShader: sh.vertexShader, fragmentShader: b.fragmentShader, uniforms: sh.uniforms, fog: b.fog, transparent: b.transparent, depthWrite: b.depthWrite, defines: { ...b.defines, USE_RIGTEX: '' } });
    m.userData = { ...b.userData };
    return m;
  }
  return makeVoxelMaterial({ ...(voxelOptionsOf(base) ?? {}), rig: u, share: base as VoxelMaterial });
}

interface RigLevel {
  mesh: THREE.InstancedMesh;
  rt: RigTexture;
  mat: THREE.Material;
  depth: THREE.Material | null;
}
export class InstRig {
  readonly n: number;
  readonly index: Record<string, number>;
  /** parents before children */
  private order: number[];
  /** one instanced draw per level of detail, every part at once (render/RigTex) */
  private levels: RigLevel[] = [];
  private counts = [0, 0, 0];
  /** world matrices of the last figure added (for sockets / held tools) */
  readonly world: THREE.Matrix4[];
  readonly group = new THREE.Group();
  constructor(public geo: RigGeo, mat: THREE.Material, public cap: number, public o: InstRigOpts) {
    this.n = geo.parts.length;
    this.index = geo.index;
    this.world = geo.parts.map(() => new THREE.Matrix4());
    const seen = new Set<number>();
    const order: number[] = [];
    const visit = (i: number) => {
      if (seen.has(i)) return;
      const p = geo.parts[i].parent;
      if (p >= 0) visit(p);
      seen.add(i);
      order.push(i);
    };
    for (let i = 0; i < this.n; i++) visit(i);
    this.order = order;
    const vs = geo.spec.voxelSize;
    for (let l = 0; l < 3; l++) {
      const own: THREE.BufferGeometry[] = [];
      const f = [1, 2, 4][l] * (o.nearDown ?? 1);
      const geos = geo.parts.map((p) => {
        if (f <= 1) return p.geo;
        const ds = downsampleModel(p.model, f, 0.3);
        if (ds.count === 0) return p.geo;
        const g = buildVoxelGeometry(ds, { voxelSize: (p.vs ?? vs) * f, pivot: [p.pivot[0] / f, p.pivot[1] / f, p.pivot[2] / f] });
        own.push(g);
        return g;
      });
      const merged = mergeRigParts(geos);
      for (const g of own) g.dispose();
      const rt = new RigTexture(this.n, cap);
      const lm = rigMaterial(mat, rt.u);
      const im = new THREE.InstancedMesh(merged, lm, cap);
      im.count = 0;
      im.visible = false;
      im.frustumCulled = false;
      im.castShadow = !!o.shadow && l === 0;
      im.receiveShadow = false;
      const depth = im.castShadow ? rigDepthMaterial(rt.u) : null;
      if (depth) im.customDepthMaterial = depth;
      if (o.instFx) ensureInstFx(im);
      this.group.add(im);
      this.levels.push({ mesh: im, rt, mat: lm, depth });
    }
    // the near figures cast their sun shadow from the 2x voxels of the middle level (same part
    // frames, a quarter of the triangles; the shadow map's soft texels are wider than a voxel)
    if (o.shadow) setShadowGeo(this.levels[0].mesh, this.levels[1].mesh.geometry);
  }
  begin() {
    this.counts[0] = this.counts[1] = this.counts[2] = 0;
  }
  /**
   * Pose and draw one figure: `root` its placement, `ang` joint angles added to each part's
   * rest (x, y, z per part, rig order), `dist` from the camera. `skip` masks parts out (bit i).
   * Returns false when it is too far to draw (world matrices still computed if `always`).
   */
  add(root: THREE.Matrix4, ang: Float32Array, dist: number, skip = 0, always = false) {
    const lod = dist < this.o.mid ? 0 : dist < this.o.far ? 1 : dist < this.o.hide ? 2 : 3;
    if (lod === 3 && !always) return false;
    const P = this.geo.parts;
    for (const i of this.order) {
      const p = P[i];
      _e.set(p.rest.x + ang[i * 3], p.rest.y + ang[i * 3 + 1], p.rest.z + ang[i * 3 + 2]);
      _q.setFromEuler(_e);
      _m.compose(p.offset, _q, _s);
      this.world[i].multiplyMatrices(p.parent >= 0 ? this.world[p.parent] : root, _m);
    }
    if (lod === 3 || this.counts[lod] >= this.cap) return false;
    const k = this.counts[lod]++;
    const rt = this.levels[lod].rt;
    for (let i = 0; i < this.n; i++) {
      if (skip & (1 << i)) rt.hide(k, i);
      else rt.set(k, i, this.world[i]);
    }
    return true;
  }
  end() {
    for (let l = 0; l < 3; l++) {
      const L = this.levels[l], c = this.counts[l];
      L.mesh.count = c;
      L.mesh.visible = c > 0;
      if (c) L.rt.upload(c);
    }
  }
  /** a socket's world matrix on the last figure added */
  socket(name: string, out: THREE.Matrix4) {
    const s = this.geo.sockets[name];
    if (!s) return out.identity();
    _q.setFromEuler(s.rot);
    _m.compose(s.offset, _q, _s);
    return out.multiplyMatrices(this.world[s.part], _m);
  }
  dispose() {
    setShadowGeo(this.levels[0].mesh, null);
    for (const L of this.levels) {
      L.mesh.geometry.dispose();
      L.mesh.dispose();
      L.rt.dispose();
      L.mat.dispose();
      L.depth?.dispose();
    }
    this.group.removeFromParent();
  }
}

/** a plain instanced voxel batch with distance LOD (static props, boats, tools, debris) */
export class InstBatch {
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh | null;
  private nN = 0;
  private nF = 0;
  constructor(parent: THREE.Object3D, geoNear: THREE.BufferGeometry, geoFar: THREE.BufferGeometry | null, mat: THREE.Material, public cap: number, public farAt = 70, public hideAt = 260, shadow = true) {
    this.near = new THREE.InstancedMesh(geoNear, mat, cap);
    this.far = geoFar ? new THREE.InstancedMesh(geoFar, mat, cap) : null;
    for (const im of this.far ? [this.near, this.far] : [this.near]) {
      im.count = 0;
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      ensureInstFx(im);
      im.receiveShadow = true;
      parent.add(im);
    }
    this.near.castShadow = shadow;
    if (this.far) this.far.castShadow = false;
  }
  begin() {
    this.nN = this.nF = 0;
  }
  add(m: THREE.Matrix4, dist: number) {
    if (dist > this.hideAt) return;
    if (dist > this.farAt && this.far) {
      if (this.nF < this.cap) this.far.setMatrixAt(this.nF++, m);
    } else if (this.nN < this.cap) this.near.setMatrixAt(this.nN++, m);
  }
  end() {
    this.near.count = this.nN;
    if (this.nN) this.near.instanceMatrix.needsUpdate = true;
    if (this.far) {
      this.far.count = this.nF;
      if (this.nF) this.far.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- a static set (laid out once): only what the camera sees, and what can shadow the sun's shadow map, is drawn
  private all: Float32Array | null = null;
  /** per instance: bounding sphere centre and radius (world) */
  private sph: Float32Array | null = null;
  /** which instance each drawn slot holds now */
  private slot: Int32Array | null = null;
  private caster: Uint8Array | null = null;
  /** keep the set laid out so far (begin / add / end, near level) as a static layout for cull() */
  freeze() {
    const n = this.nN;
    const M = this.near.instanceMatrix.array as Float32Array;
    this.all = M.slice(0, n * 16);
    const g = this.near.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const bs = g.boundingSphere!;
    this.sph = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      _m.fromArray(this.all, i * 16);
      _p.copy(bs.center).applyMatrix4(_m);
      this.sph.set([_p.x, _p.y, _p.z, bs.radius * _m.getMaxScaleOnAxis()], i * 4);
    }
    this.slot = new Int32Array(n).fill(-1);
    this.caster = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.slot[i] = i; // end() left them in order
  }
  /**
   * A frozen static set: draw the instances the frustum can see, plus (shadow casters first) every
   * one within `shadowR` (m, ground plane) of the sun's shadow map centre (fx, fz); the shadow pass
   * draws just those.
   */
  cull(fr: THREE.Frustum, fx: number, fz: number, shadowR: number) {
    const all = this.all, S = this.sph, slot = this.slot, cast = this.caster;
    if (!all || !S || !slot || !cast) return;
    const n = cast.length;
    const dst = this.near.instanceMatrix.array as Float32Array;
    let k = 0, changed = false;
    const put = (i: number) => {
      if (slot[k] !== i) {
        slot[k] = i;
        dst.set(all.subarray(i * 16, i * 16 + 16), k * 16);
        changed = true;
      }
      k++;
    };
    for (let i = 0; i < n; i++) {
      cast[i] = Math.hypot(S[i * 4] - fx, S[i * 4 + 2] - fz) - S[i * 4 + 3] < shadowR ? 1 : 0;
      if (cast[i]) put(i);
    }
    const nCast = k;
    for (let i = 0; i < n; i++) {
      if (cast[i]) continue;
      _sph.center.set(S[i * 4], S[i * 4 + 1], S[i * 4 + 2]);
      _sph.radius = S[i * 4 + 3] + 1;
      if (fr.intersectsSphere(_sph)) put(i);
    }
    if (k !== this.near.count) changed = true;
    this.near.count = k;
    if (changed && k) {
      const a = this.near.instanceMatrix;
      a.clearUpdateRanges();
      a.addUpdateRange(0, k * 16);
      a.needsUpdate = true;
    }
    if (this.near.castShadow) setShadowCount(this.near, nCast);
  }

  dispose() {
    this.near.geometry.dispose();
    this.far?.geometry.dispose();
    this.near.removeFromParent();
    this.far?.removeFromParent();
  }
}

/** compose a placement matrix (position, yaw, pitch, roll, uniform or xyz scale) */
export function place(out: THREE.Matrix4, x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(pitch, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  return out.compose(_p, _q, _s2.set(sx, sy, sz));
}
