// Instanced rigs for the river's crowds (NileLife): every worker, bird and hippo of one
// kind is drawn by one instanced mesh per rig part (and level of detail), posed on the CPU
// by forward kinematics from a joint-angle buffer, so forty farmers cost a few dozen
// draws instead of hundreds of meshes.
//  - LOD: full voxel detail near, the part models downsampled 2x and 4x further out,
//    nothing past `hide`.
//  - The shadow look for people (every human is a black, featureless shadow): black, no
//    specular, a faint directional rim; `ghost` turns them to pale smoke that frays at
//    the edges (the burnt river's fleeing dead).
import * as THREE from 'three';
import type { RigGeo } from '../../engine/voxel/Rig';
import { downsampleModel } from '../../engine/voxel/VoxelModel';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { atmoFogUniforms, ensureInstFx } from '../../engine/render/VoxelMaterial';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _s2 = new THREE.Vector3();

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
interface PartLod {
  meshes: THREE.InstancedMesh[];
}
export class InstRig {
  readonly n: number;
  readonly index: Record<string, number>;
  /** parents before children */
  private order: number[];
  private parts: PartLod[] = [];
  private counts = [0, 0, 0];
  private own: THREE.BufferGeometry[] = [];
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
    for (const p of geo.parts) {
      const lods: THREE.InstancedMesh[] = [];
      for (let l = 0; l < 3; l++) {
        const f = [1, 2, 4][l] * (o.nearDown ?? 1);
        let g: THREE.BufferGeometry = p.geo;
        if (f > 1) {
          const ds = downsampleModel(p.model, f, 0.3);
          if (ds.count > 0) this.own.push((g = buildVoxelGeometry(ds, { voxelSize: (p.vs ?? vs) * f, pivot: [p.pivot[0] / f, p.pivot[1] / f, p.pivot[2] / f] })));
        }
        const im = new THREE.InstancedMesh(g, mat, cap);
        im.count = 0;
        im.frustumCulled = false;
        im.castShadow = !!o.shadow && l === 0;
        im.receiveShadow = false;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (o.instFx) ensureInstFx(im);
        this.group.add(im);
        lods.push(im);
      }
      this.parts.push({ meshes: lods });
    }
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
    for (let i = 0; i < this.n; i++) {
      const im = this.parts[i].meshes[lod];
      if (skip & (1 << i)) {
        _m.makeScale(0, 0, 0);
        im.setMatrixAt(k, _m);
      } else im.setMatrixAt(k, this.world[i]);
    }
    return true;
  }
  end() {
    for (const p of this.parts)
      for (let l = 0; l < 3; l++) {
        const im = p.meshes[l];
        im.count = this.counts[l];
        if (im.count) im.instanceMatrix.needsUpdate = true;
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
    for (const p of this.parts) for (const im of p.meshes) im.dispose();
    for (const g of this.own) g.dispose();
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
