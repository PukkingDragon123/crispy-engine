import * as THREE from 'three';
import { TEXT_LAYER } from './Post';

/**
 * Compile a scene's shader programs a slice at a time, each one finished there and then (its first use forced),
 * so no single frame takes them all and the first frame that shows the scene has none left to build.
 * Programs are made for `target` (the post chain's render target: a program for the screen differs in its tone
 * mapping and colour space; the 3D words, drawn straight to the screen after the stack, are made for the screen).
 * One mesh per material (and per instanced or skinned use of it) is enough: the rest share its program. Step the
 * generator once a frame; each step spends about `sliceMs`.
 */
export function* warmShaders(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, sliceMs = 80): Generator<void, void, void> {
  const props = (r as unknown as { properties: { get(m: THREE.Material): { currentProgram?: { getUniforms(): unknown } } } }).properties;
  const seen = new Set<string>();
  const parts: THREE.Mesh[] = [];
  scene.traverse((c) => {
    const mesh = c as THREE.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
    if (!mesh.material) return;
    const tag = (mesh.isInstancedMesh ? 'i' : '') + (mesh.isSkinnedMesh ? 's' : '') + (mesh.layers.isEnabled(TEXT_LAYER) ? 't' : '');
    const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (ms.every((m) => seen.has(m.uuid + tag))) return;
    ms.forEach((m) => seen.add(m.uuid + tag));
    parts.push(mesh);
  });
  let i = 0;
  while (i < parts.length) {
    const f0 = performance.now();
    const prev = r.getRenderTarget();
    try {
      while (i < parts.length && performance.now() - f0 < sliceMs) {
        const o = parts[i++];
        if (!o.parent) continue;
        try {
          r.setRenderTarget(o.layers.isEnabled(TEXT_LAYER) ? null : target);
          r.compile(o, camera, scene);
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) props.get(m)?.currentProgram?.getUniforms();
        } catch (e) {
          console.warn('[warm] shaders', e);
        }
      }
    } finally {
      r.setRenderTarget(prev);
    }
    yield;
  }
}

/** the post chain's scene target, where a scene's programs are used */
export function postTarget(post: unknown): THREE.WebGLRenderTarget | null {
  return (post as { composer?: { renderTarget1?: THREE.WebGLRenderTarget } } | null)?.composer?.renderTarget1 ?? null;
}
