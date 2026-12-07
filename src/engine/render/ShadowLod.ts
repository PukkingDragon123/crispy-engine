// Shadow-pass stand-ins. A mesh may cast its sun shadow from a coarser geometry (the 2x merged
// voxels of its distant version: the shadow map's texels and soft filter are wider than a voxel, so
// the shadow looks the same at a quarter of the triangles), and an instanced mesh may cast from
// just its first instances (a static set ordered shadow casters first: what lies far outside the
// sun's shadow map cannot shadow anything in it). The changes are made just for the shadow pass
// (Engine wraps the renderer's shadow map render): before it, registered meshes take their
// stand-in; right after, they get back exactly what they had.
import type * as THREE from 'three';

interface Entry {
  ref: WeakRef<THREE.Mesh>;
  geo: THREE.BufferGeometry | null;
  /** instances drawn in the shadow pass (-1: all) */
  count: number;
}
const list: Entry[] = [];
const swapped: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; count: number }[] = [];

function entry(mesh: THREE.Mesh, make: boolean) {
  for (const e of list) if (e.ref.deref() === mesh) return e;
  if (!make) return null;
  const e: Entry = { ref: new WeakRef(mesh), geo: null, count: -1 };
  list.push(e);
  return e;
}

/** `mesh` casts its shadow from `geo` (null: from its own geometry again) */
export function setShadowGeo(mesh: THREE.Mesh, geo: THREE.BufferGeometry | null) {
  const e = entry(mesh, !!geo);
  if (e) e.geo = geo;
}

/** instanced `mesh` casts shadows from its first `n` instances only (-1: all of them) */
export function setShadowCount(mesh: THREE.InstancedMesh, n: number) {
  const e = entry(mesh, n >= 0);
  if (e) e.count = n;
}

/** before the shadow pass */
export function shadowLodBefore() {
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const m = e.ref.deref();
    if (!m) continue;
    list[w++] = e;
    if (!m.visible || !m.castShadow || (!e.geo && e.count < 0)) continue;
    const im = m as THREE.InstancedMesh;
    swapped.push({ mesh: m, geo: m.geometry, count: im.isInstancedMesh ? im.count : -1 });
    if (e.geo) m.geometry = e.geo;
    if (e.count >= 0 && im.isInstancedMesh) im.count = Math.min(im.count, e.count);
  }
  list.length = w;
}

/** right after it */
export function shadowLodAfter() {
  for (let i = swapped.length - 1; i >= 0; i--) {
    const s = swapped[i];
    s.mesh.geometry = s.geo;
    if (s.count >= 0) (s.mesh as THREE.InstancedMesh).count = s.count;
  }
  swapped.length = 0;
}
