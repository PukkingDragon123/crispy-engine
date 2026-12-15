// The menu's signpost boards. With the UI kit loaded (ui/kit/UiKit) a board is a carved Blender plank with
// an arrow end, forged iron fittings and a 3D Alagard label inked into a carved letter bed: hovering swaps in
// its brass-fitted, gilt-inlaid state with ember-glowing edges and sweeps a glint along it, a knock shows its
// pressed state. Without the kit it is the old voxel board
// (models/props/menuSigns) lit by its emissive. MenuScene and StageFork hang either the same way: the
// board's butt end at the post, pointing `dir`, its proxy box for raycasts beside it.
import * as THREE from 'three';
import { buildVoxelGeometry } from '../../../engine/voxel/Mesher';
import { makeVoxelMaterial, type VoxelMaterial } from '../../../engine/render/VoxelMaterial';
import { signBoard } from '../../models/props/menuSigns';
import type { Ramp } from '../../models/style';
import { kitShadows, type InkStyle, type UiKit } from '../../ui/kit/UiKit';

export interface MenuBoard {
  /** the board itself (add it and the proxy to the hanging group) */
  obj: THREE.Object3D;
  proxy: THREE.Mesh;
  length: number;
  height: number;
  /** hover 0..1 and knock 0..1 (a click just hit it); `tint` colours the voxel board's hover light */
  set(hover: number, knock: number, dt: number, tint?: 'warm' | 'river'): void;
  /** darken (a locked board), 1 = normal */
  dim(k: number): void;
  dispose(): void;
}

export interface BoardLook {
  /** voxel board: wood and paint ramps, and its seed */
  wood: Ramp;
  ink: Ramp;
  seed: number;
  /** kit board: the label's ink and a stain over the pine */
  style: InkStyle;
  stain?: number;
}

/** kit metres -> scene metres: a 0.2 plank hangs about as tall as the old voxel boards */
const KS = 1.8;
/** the voxel boards' scale (1/96 voxels) */
const PS = 0.78;

export function menuBoard(kit: UiKit | null, label: string, dir: 1 | -1, look: BoardLook, scale = 1): MenuBoard {
  if (kit && !kit.fallback) {
    const b = kit.button(label, { arrow: dir, style: look.style, size: 0.085 });
    if (look.stain !== undefined) b.tint(look.stain);
    b.proxy.removeFromParent();
    const s = KS * scale;
    b.group.scale.setScalar(s);
    kitShadows(b.group);
    const len = b.length * s, h = b.height * s;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set((dir * len) / 2, 0, 0.04);
    return {
      obj: b.group,
      proxy,
      length: len,
      height: h,
      set(hv, kn, dt) {
        b.setHover(hv);
        b.setPress(kn > 0.55 ? 1 : 0);
        b.update(dt);
      },
      dim: (k) => b.dim(k),
      dispose() {
        b.dispose();
        proxy.geometry.dispose();
      },
    };
  }
  const pm = signBoard(label, dir, look.seed, look.wood, look.ink);
  const mat: VoxelMaterial = makeVoxelMaterial();
  (mat.userData.emissiveStrength as { value: number }).value = 0;
  const mesh = new THREE.Mesh(buildVoxelGeometry(pm.model, { voxelSize: pm.voxelSize, pivot: pm.pivot }), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  const sc = PS * scale;
  mesh.scale.setScalar(sc);
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(pm.length * sc, pm.height * sc, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
  proxy.position.set((dir * pm.length * sc) / 2, 0, 0.04);
  return {
    obj: mesh,
    proxy,
    length: pm.length * sc,
    height: pm.height * sc,
    set(hv, kn, _dt, tint = 'warm') {
      (mat.userData.emissiveStrength as { value: number }).value = hv * 1.5 + kn * 0.8;
      if (tint === 'river') mat.emissive.setRGB(0.04 * hv, 0.12 * hv, 0.24 * hv);
      else mat.emissive.setRGB(0.22 * hv, 0.09 * hv, 0.02 * hv);
    },
    dim: (k) => mat.color.setScalar(k),
    dispose() {
      mat.dispose();
      mesh.geometry.dispose();
      proxy.geometry.dispose();
    },
  };
}
