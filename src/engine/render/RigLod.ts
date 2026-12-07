// Distance LOD for live voxel rigs (bosses, wildlife, NPCs, nests, set pieces built as rigs).
// Far enough away that one voxel covers well under a pixel, a rig draws a 2x merged version of
// each heavy part (an eighth of the voxels, about a quarter of the triangles), in the main and the
// shadow pass. The swap is made just for the draw: before the frame renders, far rigs get their
// distant geometry; right after, every mesh gets back exactly the geometry it had, so expressions,
// limb swaps and anything else that sets geometry in game code never sees the LOD.
// Distant parts are meshed in a worker the first time a rig is seen far away; until they land
// the rig simply draws at full detail. Up close nothing changes.
// A far rig drawn with the plain voxel material goes further: its distant parts are merged into
// one geometry and the whole rig is drawn in one call, each part posed from a small matrix texture
// (RigTex) filled from the part meshes' own transforms, so a herd on the horizon costs a draw per
// animal instead of one per part. Its part meshes are hidden for that frame and shown again after.
import * as THREE from 'three';
import type { RigGeo, RigInstance } from '../voxel/Rig';
import { unpackGeo, type GeoPack } from '../voxel/RigTransfer';
import { RigTexture, mergeRigParts, rigDepthMaterial } from './RigTex';
import { makeVoxelMaterial, voxelOptionsOf, ensureInstFx, type VoxelMaterial } from './VoxelMaterial';

/** parts smaller than this many voxels are not worth a distant version */
const MIN_VOXELS = 1500;
/** a source voxel smaller than this on screen (px) switches the rig to its distant version... */
const PX_IN = 0.6;
/** ...and larger than this switches it back (hysteresis: no flicker at the threshold) */
const PX_OUT = 0.72;

interface PartLod {
  /** per part: the distant geometry, null = none (small or no voxels), undefined = not built yet */
  geos: (THREE.BufferGeometry | null | undefined)[];
  pending: number;
  requested: boolean;
}
interface Tracked {
  ref: WeakRef<RigInstance>;
  far: boolean;
  /** the last frame (lodBefore call) that found it in the scene being drawn */
  frame: number;
}
let frameNo = 0;

const lods = new WeakMap<RigGeo, PartLod>();
const tracked: Tracked[] = [];
let worker: Worker | null = null;
let workerFailed = false;
let nextId = 1;
const waiting = new Map<number, (g: GeoPack | null) => void>();
const swapped: { mesh: THREE.Mesh; geo: THREE.BufferGeometry }[] = [];

/** a far rig drawn whole: merged distant parts, posed from a one-instance matrix texture */
interface Whole {
  mesh: THREE.InstancedMesh;
  rt: RigTexture;
  mat: VoxelMaterial;
  src: THREE.Material;
}
interface WholeGeo {
  geo: THREE.BufferGeometry;
  /** per part: distance of its farthest vertex from the part's pivot (m, unscaled) */
  reach: Float32Array;
}
const wholeGeos = new WeakMap<RigGeo, WholeGeo>();
const wholes = new WeakMap<RigInstance, Whole>();
const hidden: THREE.Mesh[] = [];
const shown: THREE.Mesh[] = [];
const _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4(), _c = new THREE.Vector3(), _t = new THREE.Vector3();
let enabled = (() => {
  try {
    return new URLSearchParams(location.search).get('lod') !== '0';
  } catch {
    return true;
  }
})();

/**
 * Screen pixels per metre at 1 m from the camera, as of the last frame drawn (the scene's render
 * target height and the camera's field of view): a voxel of size v at distance d covers v * k / d
 * px. Instanced crowds use it to pick their level of detail; 720p at 72 degrees until a frame says.
 */
export const lodView = { k: 495 };

/** turn the distant versions on / off (debug and A/B checks) */
export function setRigLod(on: boolean) {
  enabled = on;
}

/** a rig to watch (called by every RigInstance) */
export function trackRig(r: RigInstance) {
  tracked.push({ ref: new WeakRef(r), far: false, frame: -1 });
}

function getWorker(): Worker | null {
  if (worker || workerFailed) return worker;
  try {
    worker = new Worker(new URL('./lodWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; geo: GeoPack | null }>) => {
      const f = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      f?.(e.data.geo);
    };
    worker.onerror = (e) => {
      console.warn('[lod] worker failed; rigs keep full detail at every distance', e.message);
      workerFailed = true;
      worker?.terminate();
      worker = null;
      for (const f of waiting.values()) f(null);
      waiting.clear();
    };
  } catch {
    workerFailed = true;
    worker = null;
  }
  return worker;
}

/** start meshing a rig's distant parts (once per rig geometry, shared by every instance) */
function request(geo: RigGeo): PartLod {
  let L = lods.get(geo);
  if (!L) {
    L = { geos: geo.parts.map(() => undefined), pending: 0, requested: false };
    lods.set(geo, L);
  }
  if (L.requested) return L;
  L.requested = true;
  const w = getWorker();
  const vs = geo.spec.voxelSize;
  geo.parts.forEach((p, i) => {
    const n = p.model.count;
    if (!w || n < MIN_VOXELS) {
      L!.geos[i] = null;
      return;
    }
    const keys = new Int32Array(n), vals = new Uint32Array(n);
    let k = 0;
    for (const [kk, v] of p.model.map) {
      keys[k] = kk;
      vals[k++] = v;
    }
    const id = nextId++;
    L!.pending++;
    waiting.set(id, (g) => {
      L!.pending--;
      L!.geos[i] = g ? unpackGeo(g) : null;
    });
    w.postMessage({ id, keys, vals, voxelSize: p.vs ?? vs, pivot: p.pivot }, [keys.buffer, vals.buffer]);
  });
  return L;
}

const _p = new THREE.Vector3();

/** inside the scene being drawn (and shown)? */
function inScene(o: THREE.Object3D, scene: THREE.Object3D) {
  let x: THREE.Object3D | null = o;
  while (x) {
    if (!x.visible) return false;
    if (x === scene) return true;
    x = x.parent;
  }
  return false;
}

/**
 * Before the frame renders: far rigs in `scene` get their distant geometry. `bufferH` is the
 * height of the target the scene draws into (device pixels).
 */
export function lodBefore(scene: THREE.Object3D, camera: THREE.Camera, bufferH: number) {
  if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
  const cam = camera as THREE.PerspectiveCamera;
  const k = (bufferH * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5) / (cam.zoom || 1);
  if (Number.isFinite(k) && k > 0) lodView.k = k;
  frameNo++;
  if (!enabled) return;
  cam.getWorldPosition(_p);
  const cx = _p.x, cy = _p.y, cz = _p.z;
  let w = 0;
  for (let i = 0; i < tracked.length; i++) {
    const t = tracked[i];
    const r = t.ref.deref();
    if (!r) continue;
    tracked[w++] = t;
    // a whole-rig stand-in shows only when drawWhole says so (game code walking the rig may have touched it)
    const W0 = wholes.get(r);
    if (W0) {
      W0.mesh.visible = false;
      if (W0.mesh.material !== W0.mat) W0.mesh.material = W0.mat;
    }
    if (!inScene(r.root, scene)) continue;
    t.frame = frameNo;
    const vs0 = r.geo.spec.voxelSize;
    const e = r.root.matrixWorld.elements;
    const d = Math.hypot(e[12] - cx, e[13] - cy, e[14] - cz);
    const scale = Math.hypot(e[0], e[1], e[2]);
    const px = (vs0 * scale * k) / Math.max(d, 0.01);
    t.far = t.far ? px < PX_OUT : px < PX_IN;
    if (!t.far) continue;
    const L = request(r.geo);
    if (L.pending > 0) continue; // all parts land together: no mixed rig
    if (drawWhole(r, L)) continue;
    r.geo.parts.forEach((p, pi) => {
      const lg = L.geos[pi];
      if (!lg) return;
      const m = r.meshes[p.name];
      if (!m || m.geometry !== p.geo) return; // an expression or game swap: leave it as it is
      swapped.push({ mesh: m, geo: p.geo });
      m.geometry = lg;
    });
  }
  tracked.length = w;
}

/** the merged distant parts of a rig geometry (shared by its instances) */
function wholeGeo(g: RigGeo, L: PartLod) {
  let G = wholeGeos.get(g);
  if (!G) {
    const geos = g.parts.map((p, i) => L.geos[i] ?? p.geo);
    const reach = new Float32Array(geos.length);
    geos.forEach((pg, i) => {
      if (!pg.boundingSphere) pg.computeBoundingSphere();
      const b = pg.boundingSphere!;
      reach[i] = b.center.length() + b.radius;
    });
    G = { geo: mergeRigParts(geos), reach };
    wholeGeos.set(g, G);
  }
  return G;
}

/** a rig's whole stand-in (made on first use; its material follows the rig's while that is a plain voxel one) */
function standIn(r: RigInstance, L: PartLod) {
  let W = wholes.get(r);
  const src = r.material;
  if (W && (W.src === src || !voxelOptionsOf(src))) return W;
  const opts = voxelOptionsOf(src);
  const rt = W?.rt ?? new RigTexture(r.geo.parts.length, 1);
  const mat = opts && !opts.pixel && !opts.rig ? makeVoxelMaterial({ ...opts, rig: rt.u, share: src as VoxelMaterial }) : makeVoxelMaterial({ rig: rt.u });
  if (W) {
    W.mat.dispose();
    W.mesh.material = mat;
    W.mat = mat;
    W.src = src;
    return W;
  }
  const mesh = new THREE.InstancedMesh(wholeGeo(r.geo, L).geo, mat, 1);
  ensureInstFx(mesh);
  mesh.matrixAutoUpdate = false;
  mesh.customDepthMaterial = rigDepthMaterial(rt.u);
  mesh.boundingSphere = new THREE.Sphere();
  mesh.visible = false;
  mesh.name = 'rigWhole';
  // a draw-only stand-in: never a pick or hit target (the part meshes stay the real thing)
  mesh.raycast = () => {};
  r.root.add(mesh);
  W = { mesh, rt, mat, src };
  wholes.set(r, W);
  return W;
}

/**
 * Pose a stand-in from the part meshes' current world transforms (relative to the root it hangs
 * on) and hide those parts, collecting them in `out`. `forShadow` takes just the parts that cast.
 * Returns how many parts it took, with its culling sphere set round them.
 */
function poseStandIn(r: RigInstance, W: Whole, out: THREE.Mesh[], forShadow: boolean) {
  const parts = r.geo.parts;
  const G = wholeGeos.get(r.geo)!;
  _inv.copy(r.root.matrixWorld).invert();
  let n = 0, cast = false, recv = false;
  _c.set(0, 0, 0);
  for (let i = 0; i < parts.length; i++) {
    const m = r.meshes[parts[i].name];
    let vis = !forShadow || (m.castShadow && (m.material as THREE.Material).visible);
    for (let x: THREE.Object3D | null = m; vis && x && x !== r.root; x = x.parent) if (!x.visible) vis = false;
    if (!vis) {
      W.rt.hide(0, i);
      continue;
    }
    _rel.multiplyMatrices(_inv, m.matrixWorld);
    W.rt.set(0, i, _rel);
    _c.x += _rel.elements[12];
    _c.y += _rel.elements[13];
    _c.z += _rel.elements[14];
    n++;
    cast ||= m.castShadow;
    recv ||= m.receiveShadow;
    m.visible = false;
    out.push(m);
  }
  W.rt.upload(1);
  // bounds for culling: round the parts' pivots, out to their farthest voxels
  if (n) _c.multiplyScalar(1 / n);
  let rad = 0;
  for (let i = 0; i < parts.length; i++) {
    const e = W.rt.data, o = i * 12;
    if (e[o] === 0 && e[o + 5] === 0 && e[o + 10] === 0) continue;
    _t.set(e[o + 3], e[o + 7], e[o + 11]);
    const sc = Math.hypot(e[o], e[o + 4], e[o + 8]);
    rad = Math.max(rad, _t.distanceTo(_c) + G.reach[i] * sc);
  }
  const S = W.mesh.boundingSphere!;
  S.center.copy(_c);
  S.radius = rad;
  W.mesh.castShadow = cast;
  W.mesh.receiveShadow = recv;
  return n;
}

/**
 * Draw a far rig whole (one call), if it is plain: every part mesh shows its own rig geometry with
 * the rig's own stock voxel material and carries nothing of its own (no children, no custom depth
 * material). Anything else keeps the per-part swap.
 */
function drawWhole(r: RigInstance, L: PartLod) {
  const src = r.material;
  const opts = voxelOptionsOf(src);
  if (!opts || opts.pixel || opts.rig) return false;
  const parts = r.geo.parts;
  for (const p of parts) {
    const m = r.meshes[p.name];
    if (!m || m.material !== src || m.geometry !== p.geo || m.children.length || m.customDepthMaterial) return false;
  }
  const W = standIn(r, L);
  // the part meshes' transforms this frame (the scene updates them again when it renders)
  r.root.updateMatrixWorld(true);
  const n = poseStandIn(r, W, hidden, false);
  const mat = W.mat, s0 = src as VoxelMaterial;
  mat.opacity = s0.opacity;
  mat.transparent = s0.transparent;
  mat.depthWrite = s0.depthWrite;
  mat.side = s0.side;
  mat.visible = s0.visible;
  mat.roughness = s0.roughness;
  mat.metalness = s0.metalness;
  mat.emissive.copy(s0.emissive);
  mat.emissiveIntensity = s0.emissiveIntensity;
  mat.envMapIntensity = s0.envMapIntensity;
  W.mesh.renderOrder = r.meshes[parts[0].name].renderOrder;
  W.mesh.visible = n > 0;
  shown.push(W.mesh);
  return true;
}

const shHidden: THREE.Mesh[] = [];
const shShown: THREE.Mesh[] = [];
/**
 * Just before the sun's shadow pass (Engine wraps the renderer's shadow map render): every rig in
 * reach of the shadow map that is not already drawn whole casts its shadow from its whole stand-in
 * (one call, from the 2x merged distant parts: the shadow's soft texels are wider than a voxel)
 * instead of one call per part. Its parts are hidden for the pass and shown again right after it;
 * the camera's view was gathered before the shadow pass, so it still draws them.
 */
export function rigShadowBefore(lights: THREE.Light[]) {
  if (!enabled) return;
  let sun: THREE.DirectionalLight | null = null;
  for (const l of lights) if ((l as THREE.DirectionalLight).isDirectionalLight && l.castShadow) sun = l as THREE.DirectionalLight;
  if (!sun) return;
  const te = sun.target.matrixWorld.elements;
  const sc = sun.shadow.camera;
  const reach = Math.max(sc.right - sc.left, sc.top - sc.bottom) * 0.75 + 30;
  for (const t of tracked) {
    if (t.frame !== frameNo) continue; // not in the scene drawn this frame
    const r = t.ref.deref();
    if (!r) continue;
    const W0 = wholes.get(r);
    if (W0?.mesh.visible) continue; // drawn whole already: it casts as it is
    const e = r.root.matrixWorld.elements;
    if (Math.abs(e[12] - te[12]) > reach || Math.abs(e[14] - te[14]) > reach) continue;
    const L = request(r.geo);
    if (L.pending > 0 || L.geos.some((g) => g === undefined)) continue;
    let ok = true;
    const parts = r.geo.parts;
    for (let i = 0; i < parts.length && ok; i++) {
      const m = r.meshes[parts[i].name];
      const mt = m?.material as THREE.Material | undefined;
      ok = !!m && !!mt && !Array.isArray(m.material) && !m.children.length && !m.customDepthMaterial && !mt.alphaTest && !(mt as THREE.MeshStandardMaterial).alphaMap && (m.geometry === parts[i].geo || m.geometry === L.geos[i] || isExprGeo(r.geo, m.geometry));
    }
    if (!ok) continue;
    const W = standIn(r, L);
    if (poseStandIn(r, W, shHidden, true) === 0) continue;
    W.mesh.visible = true;
    shShown.push(W.mesh);
  }
}

/** right after the shadow pass */
export function rigShadowAfter() {
  for (const m of shHidden) m.visible = true;
  shHidden.length = 0;
  for (const m of shShown) m.visible = false;
  shShown.length = 0;
}

function isExprGeo(g: RigGeo, geo: THREE.BufferGeometry) {
  for (const set of Object.values(g.exprGeos)) for (const eg of Object.values(set)) if (eg === geo) return true;
  return false;
}

/** right after the frame: every swapped mesh gets its own geometry back, hidden parts show again */
export function lodAfter() {
  for (let i = swapped.length - 1; i >= 0; i--) swapped[i].mesh.geometry = swapped[i].geo;
  swapped.length = 0;
  for (const m of hidden) m.visible = true;
  hidden.length = 0;
  for (const m of shown) m.visible = false;
  shown.length = 0;
}

/**
 * The distant version of every part of `geo` (2x merged voxels; null for parts too small to have
 * one), once the worker has built them all; null until then, or when no part has one. Starts the
 * build on first call (shared with the live rigs' distance LOD).
 */
export function farPartGeos(geo: RigGeo): (THREE.BufferGeometry | null)[] | null {
  const L = request(geo);
  if (L.pending > 0 || L.geos.some((g) => g === undefined) || L.geos.every((g) => !g)) return null;
  return L.geos as (THREE.BufferGeometry | null)[];
}

/** how many rigs are drawn distant right now (debug) */
export function lodStats() {
  let live = 0, far = 0;
  for (const t of tracked) if (t.ref.deref()) {
    live++;
    if (t.far) far++;
  }
  return { tracked: live, far };
}
