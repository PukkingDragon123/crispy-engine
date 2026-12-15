// Instanced rig rendering for hordes: one InstancedMesh per (rig, LOD) drawing every part at
// once (render/RigTex: the parts merged, posed per instance from a matrix texture).
// Live enemies push a root matrix + per-part rotations; ragdolls (anim/ragdoll) push the world
// matrices of every part into the same whole-rig draw; loose single pieces (gear, picked bones)
// push world matrices directly (one instanced mesh per loose part). LOD1/2 = 2x/4x downsampled voxel models for
// distance; the near level casts its shadow from the 2x parts (render/ShadowLod).
import * as THREE from 'three';
import { buildRigGeo, RigGeo, RigSpec } from '../../engine/voxel/Rig';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { downsampleModel } from '../../engine/voxel/VoxelModel';
import { ensureInstFx, makeVoxelMaterial } from '../../engine/render/VoxelMaterial';
import { RigTexture, mergeRigParts, rigDepthMaterial } from '../../engine/render/RigTex';
import { setShadowGeo, setShadowCount } from '../../engine/render/ShadowLod';
import { modelEntry } from '../models/lookup';
import { placeholderHumanoid } from '../models/placeholder';

export function resolveRig(key: string): RigSpec {
  const e = modelEntry(key);
  if (e) {
    const r = e();
    if ((r as RigSpec).parts) return r as RigSpec;
  }
  // fall back: strip _alpha, then placeholder
  if (key.endsWith('_alpha')) return resolveRig(key.slice(0, -6));
  const ph = placeholderHumanoid(0x9c7a58);
  ph.name = 'ph_' + key;
  return ph;
}

/** the loose single parts (ragdoll pieces) share one material */
const material = makeVoxelMaterial();

/**
 * one level of detail of a whole rig: every part in one merged geometry, posed from a matrix
 * texture. Instances that cast a sun shadow fill it from the front, the rest from the back (moved
 * up behind the casters in end()), so the shadow pass draws just the first `nc`.
 */
interface WholeLod {
  mesh: THREE.InstancedMesh;
  rt: RigTexture;
  fx: THREE.InstancedBufferAttribute;
  mat: THREE.Material;
  depth: THREE.Material;
  /** casters (front) */
  nc: number;
  /** the rest (from the back) */
  nb: number;
}

export class RigBatch {
  geo: RigGeo;
  /** the rig's voxel size (m): with the camera's pixels per metre it gives a voxel's size on screen */
  vs: number;
  /** posed rigs, one instanced draw per LOD (all parts at once) */
  whole: WholeLod[] = [];
  /** loose single parts (ragdoll pieces): one instanced mesh per part, made on first use */
  loose: (THREE.InstancedMesh | null)[] = [];
  private looseFx: (THREE.InstancedBufferAttribute | null)[] = [];
  private looseN: number[] = [];
  cap: number;
  private world: THREE.Matrix4[] = [];
  private local = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  partIndex: Record<string, number>;
  nParts: number;
  meta: Record<string, any>;
  /** 2D eyes: eye part indices (voxel eye parts are not drawn), head index, eye size (m) */
  eyes: { l: number; r: number; head: number; size: number } | null = null;
  private skip: Uint8Array;

  constructor(public key: string, private scene: THREE.Scene, cap = 96) {
    const spec = resolveRig(key);
    this.geo = buildRigGeo(spec, 'inst:' + key);
    this.vs = spec.voxelSize;
    this.cap = cap;
    this.partIndex = this.geo.index;
    this.nParts = this.geo.parts.length;
    this.meta = spec.meta ?? {};
    for (let lod = 0; lod < 3; lod++) {
      const own: THREE.BufferGeometry[] = [];
      const geos = this.geo.parts.map((p) => {
        if (lod === 0) return p.geo;
        const f = lod === 1 ? 2 : 4;
        const ds = downsampleModel(p.model, f, lod === 2 ? 0.2 : 0.3);
        if (ds.count === 0) return p.geo;
        const g = buildVoxelGeometry(ds, { voxelSize: (p.vs ?? spec.voxelSize) * f, pivot: [p.pivot[0] / f, p.pivot[1] / f, p.pivot[2] / f] });
        own.push(g);
        return g;
      });
      const merged = mergeRigParts(geos);
      for (const g of own) g.dispose();
      const rt = new RigTexture(this.nParts, cap);
      const mat = makeVoxelMaterial({ rig: rt.u });
      const m = new THREE.InstancedMesh(merged, mat, cap);
      m.count = 0;
      m.visible = false;
      // every level may hold casters (see push); the shadow pass draws just those
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.setColorAt(0, new THREE.Color(1, 1, 1));
      (m.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
      const depth = rigDepthMaterial(rt.u);
      m.customDepthMaterial = depth;
      this.whole.push({ mesh: m, rt, fx: ensureInstFx(m), mat, depth, nc: 0, nb: 0 });
      scene.add(m);
    }
    // near casters draw their sun shadow from the 2x voxels of the middle level (same part frames,
    // far fewer triangles; the shadow map's soft texels are as wide as those voxels), render/ShadowLod
    setShadowGeo(this.whole[0].mesh, this.whole[1].mesh.geometry);
    for (let i = 0; i < this.nParts; i++) {
      this.world.push(new THREE.Matrix4());
      this.loose.push(null);
      this.looseFx.push(null);
      this.looseN.push(0);
    }
    this.skip = new Uint8Array(this.nParts);
    const el = this.partIndex['eye_l'], er = this.partIndex['eye_r'];
    if (el !== undefined) {
      const g = this.geo.parts[el].geo;
      g.computeBoundingBox();
      const b = g.boundingBox!;
      const size = Math.max(0.04, Math.max(b.max.x - b.min.x, b.max.y - b.min.y) * 1.25);
      this.eyes = { l: el, r: er ?? -1, head: this.partIndex['head'] ?? this.geo.parts[el].parent, size };
      // voxel eye parts are drawn (no 2D eyes)
    }
  }

  begin() {
    for (const w of this.whole) w.nc = w.nb = 0;
    for (let i = 0; i < this.nParts; i++) this.looseN[i] = 0;
  }

  /**
   * push a posed rig. rot: Float32Array(nParts*3) euler xyz per part (added to rest).
   * pos: optional extra per-part position offsets (meters, parent space) Float32Array(nParts*3).
   * hidden: bitmask array of hidden parts. cast: it throws a sun shadow (default: at full detail only).
   */
  push(root: THREE.Matrix4, rot: Float32Array, hidden: Uint8Array | null, lod: 0 | 1 | 2, fx: [number, number, number, number], tint: THREE.Color, posOff?: Float32Array | null, cast = lod === 0) {
    const parts = this.geo.parts;
    const W0 = this.whole[lod];
    const k = W0.nc + W0.nb >= this.cap ? -1 : cast ? W0.nc : this.cap - 1 - W0.nb;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      this.e.set(p.rest.x + rot[i * 3], p.rest.y + rot[i * 3 + 1], p.rest.z + rot[i * 3 + 2]);
      this.q.setFromEuler(this.e);
      const off = p.offset;
      this.v.set(off.x + (posOff ? posOff[i * 3] : 0), off.y + (posOff ? posOff[i * 3 + 1] : 0), off.z + (posOff ? posOff[i * 3 + 2] : 0));
      this.local.compose(this.v, this.q, this.one);
      const W = this.world[i];
      if (p.parent >= 0) W.multiplyMatrices(this.world[p.parent], this.local);
      else W.multiplyMatrices(root, this.local);
      if (k < 0) continue;
      if ((hidden && hidden[i]) || this.skip[i]) W0.rt.hide(k, i);
      else W0.rt.set(k, i, W);
    }
    if (k < 0) return;
    W0.mesh.setColorAt(k, tint);
    W0.fx.setXYZW(k, fx[0], fx[1], fx[2], fx[3]);
    if (cast) W0.nc++;
    else W0.nb++;
  }

  /**
   * push a rig posed by world matrices per part (a ragdoll): same instance slots, levels of detail
   * and shadow casting as push. `draw[i]` 0 leaves part i out.
   */
  pushWorld(M: THREE.Matrix4[], draw: Uint8Array, lod: 0 | 1 | 2, fx: [number, number, number, number], tint: THREE.Color, cast = lod === 0) {
    const W0 = this.whole[lod];
    if (W0.nc + W0.nb >= this.cap) return;
    const k = cast ? W0.nc : this.cap - 1 - W0.nb;
    for (let i = 0; i < this.nParts; i++) {
      if (!draw[i] || this.skip[i]) W0.rt.hide(k, i);
      else W0.rt.set(k, i, M[i]);
    }
    W0.mesh.setColorAt(k, tint);
    W0.fx.setXYZW(k, fx[0], fx[1], fx[2], fx[3]);
    if (cast) W0.nc++;
    else W0.nb++;
  }

  /** world matrix of a part from the last push (for sockets, muzzles, ragdoll seeding) */
  partWorld(i: number) {
    return this.world[i];
  }

  /** one loose part (a ragdoll piece) at world matrix M (always full detail) */
  write(i: number, M: THREE.Matrix4, _lod: 0 | 1 | 2, fx: [number, number, number, number], tint: THREE.Color) {
    const c = this.looseN[i];
    if (c >= this.cap) return;
    let mesh = this.loose[i];
    if (!mesh) {
      mesh = new THREE.InstancedMesh(this.geo.parts[i].geo.clone(), material, this.cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      (mesh.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
      this.looseFx[i] = ensureInstFx(mesh);
      this.loose[i] = mesh;
      this.scene.add(mesh);
    }
    mesh.setMatrixAt(c, M);
    mesh.setColorAt(c, tint);
    this.looseFx[i]!.setXYZW(c, fx[0], fx[1], fx[2], fx[3]);
    this.looseN[i] = c + 1;
  }

  end() {
    const cap = this.cap, P = this.nParts * 12;
    for (const w of this.whole) {
      const m = w.mesh, c = w.nc + w.nb;
      m.count = c;
      // an empty batch still cost a program bind and a zero-instance draw (twice with the shadow pass)
      m.visible = c > 0;
      setShadowCount(m, w.nc);
      if (c === 0) continue;
      if (w.nb > 0 && w.nc + w.nb < cap) {
        // the non-casters, written from the back, close up behind the casters
        const b0 = cap - w.nb;
        w.rt.data.copyWithin(w.nc * P, b0 * P, cap * P);
        (m.instanceColor!.array as Float32Array).copyWithin(w.nc * 3, b0 * 3, cap * 3);
        (w.fx.array as Float32Array).copyWithin(w.nc * 4, b0 * 4, cap * 4);
      }
      w.rt.upload(c);
      const ic = m.instanceColor as THREE.InstancedBufferAttribute;
      ic.clearUpdateRanges();
      ic.addUpdateRange(0, c * 3);
      ic.needsUpdate = true;
      w.fx.clearUpdateRanges();
      w.fx.addUpdateRange(0, c * 4);
      w.fx.needsUpdate = true;
    }
    for (let i = 0; i < this.nParts; i++) {
      const m = this.loose[i];
      if (!m) continue;
      const c = this.looseN[i];
      m.count = c;
      m.visible = c > 0;
      if (c > 0) {
        m.instanceMatrix.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0, c * 16);
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        this.looseFx[i]!.needsUpdate = true;
      }
    }
  }

  dispose() {
    for (const w of this.whole) {
      w.mesh.removeFromParent();
      w.mesh.geometry.dispose();
      w.rt.dispose();
      w.mat.dispose();
      w.depth.dispose();
      setShadowGeo(w.mesh, null);
      setShadowCount(w.mesh, -1);
    }
    for (const m of this.loose) {
      if (!m) continue;
      m.removeFromParent();
      m.geometry.dispose();
    }
  }
}

export class EnemyRender {
  batches = new Map<string, RigBatch>();
  constructor(private scene: THREE.Scene) {}
  get(key: string, cap = 96) {
    let b = this.batches.get(key);
    if (!b) {
      b = new RigBatch(key, this.scene, cap);
      this.batches.set(key, b);
    }
    return b;
  }
  begin() {
    for (const b of this.batches.values()) b.begin();
  }
  end() {
    for (const b of this.batches.values()) b.end();
  }
}
