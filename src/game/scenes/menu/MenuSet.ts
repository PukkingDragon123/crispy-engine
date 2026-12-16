// The main menu's carved set (tools/blender/menu_set.py -> public/models/ui/menu_set.glb): the revolver menu's
// pieces (the fluted, engraved cylinder, its frame and hammer, the brass cartridge and its four bullets, the chain
// and padlock of a locked round, the ink brush slash) and the ruined temple stair the menu plays over (the stair,
// the broken pylon with its painted relief, the papyrus column, fallen drums and blocks, the drifted sand and the far
// dunes, a pyramid and an obelisk in the haze). Pieces are cloned by name; the geometry is shared and kept for
// the next visit to the menu.
import * as THREE from 'three';
import { UiKit } from '../../ui/kit/UiKit';

export const MENU_SET_URL = 'models/ui/menu_set.glb';

export interface MenuSetMeta {
  /** the case: head to mouth (metres, along +x) */
  CL: number;
  R_RIM: number;
  R_B0: number;
  R_B1: number;
  R_BUL: number;
  /** the bullet's exposed length past the mouth */
  BL: number;
  /** the label band along the case (x from the head) */
  LABEL: [number, number];
  CYL_R: number;
  CYL_HZ: number;
  CH_R: number;
  /** the hammer's pivot in the cylinder's frame */
  PIVOT: [number, number, number];
  FRAME_Z0: number;
  COL_AT: [number, number, number];
  /** the foot of the stair (z) */
  FOOT: number;
  LAND_Y: number;
  LAND_Z: number;
  STEP_R: number;
  STEP_T: number;
  NSTEP: number;
  HALF_W: number;
  WALL_W: number;
}

const FALLBACK: MenuSetMeta = {
  CL: 0.4, R_RIM: 0.041, R_B0: 0.0356, R_B1: 0.0343, R_BUL: 0.0328, BL: 0.135, LABEL: [0.072, 0.352], CYL_R: 0.245, CYL_HZ: 0.17, CH_R: 0.142,
  PIVOT: [0, 0.249, -0.272], FRAME_Z0: -0.182, COL_AT: [-2.75, 0, 2.3], FOOT: 2.4, LAND_Y: 1.8, LAND_Z: 0.3, STEP_R: 0.3, STEP_T: 0.42, NSTEP: 5,
  HALF_W: 1.5, WALL_W: 0.62,
};

export class MenuSet {
  private static pending: Promise<MenuSet | null> | null = null;
  static load(): Promise<MenuSet | null> {
    if (!MenuSet.pending)
      MenuSet.pending = (async () => {
        try {
          const [{ GLTFLoader }, kit] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), UiKit.load()]);
          const gltf = await new GLTFLoader().loadAsync(MENU_SET_URL);
          const nodes = new Map<string, THREE.Object3D>();
          let meta: MenuSetMeta = FALLBACK;
          const seen = new Set<THREE.Material>();
          for (const o of [...gltf.scene.children]) {
            if (o.name === 'ms_meta') {
              try {
                meta = { ...FALLBACK, ...JSON.parse(String(o.userData.kit)) };
              } catch {
                /* keep the fallback dimensions */
              }
              continue;
            }
            nodes.set(o.name, o);
            o.traverse((c) => {
              const mesh = c as THREE.Mesh;
              if (!mesh.isMesh) return;
              const role = String(o.userData.role ?? '');
              mesh.castShadow = role !== 'far' && role !== 'slash';
              mesh.receiveShadow = role !== 'far';
              for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
                if (seen.has(m)) continue;
                seen.add(m);
                for (const t of [m.map, m.roughnessMap, m.metalnessMap]) {
                  if (!t) continue;
                  t.magFilter = THREE.NearestFilter;
                  t.minFilter = THREE.NearestMipmapLinearFilter;
                  t.anisotropy = 4;
                  t.needsUpdate = true;
                }
                // the gun's atlas is metal: it lives on the kit's studio reflections
                if (m.name === 'kit') {
                  m.envMap = kit.env;
                  m.envMapIntensity = 1.25;
                }
              }
            });
          }
          if (!nodes.has('ms_case') || !nodes.has('ms_stair')) throw new Error('menu set glb is missing pieces');
          return new MenuSet(nodes, meta);
        } catch (e) {
          console.warn('[menu] set glb failed', e);
          return null;
        }
      })();
    return MenuSet.pending;
  }

  private constructor(private nodes: Map<string, THREE.Object3D>, readonly meta: MenuSetMeta) {}

  has(name: string) {
    return this.nodes.has(name);
  }

  /** a clone of a named piece at its exported place (geometry and materials shared) */
  piece(name: string): THREE.Object3D {
    const s = this.nodes.get(name);
    return s ? s.clone(true) : new THREE.Group();
  }

  /** a clone moved to the origin (the menu's pieces are placed by their parents) */
  part(name: string): THREE.Object3D {
    const p = this.piece(name);
    p.position.set(0, 0, 0);
    p.rotation.set(0, 0, 0);
    return p;
  }

  /** the gun atlas's material (clone it to give a piece its own glint or tint) */
  kitMaterial(): THREE.MeshStandardMaterial | null {
    let m: THREE.MeshStandardMaterial | null = null;
    this.nodes.get('ms_case')?.traverse((c) => {
      if (!m && (c as THREE.Mesh).isMesh) m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
    });
    return m;
  }
}
