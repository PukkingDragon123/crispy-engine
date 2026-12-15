// KIT CARD: the UI kit's hero tarot frame (UiKit 'tarot_frame', carved in Blender) made into a whole card:
// the frame on the face, the same frame on the back round a lapis field with the kit's medallion at its
// heart, merged into one mesh (one draw call per card). Used by the HUD's tarot pile (TarotBar) and the card
// that flies into it (RankUpCine), in kit metres (scale it to the card's size). The art goes in `win` (the
// arch's spandrels and the cartouche lie over its corners and foot); cropUv fits a photograph to it.
import * as THREE from 'three';
import { mergeKit, patchGlint, type GlintU, type UiKit } from './UiKit';

export interface KitCardParts {
  /** the merged frame, back and boss (kit material) */
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  /** the back's lapis field (faces -z) */
  backGeo: THREE.BufferGeometry;
  backMat: THREE.MeshStandardMaterial;
  W: number;
  H: number;
  /** the art window: x0, y0, x1, y1 */
  win: number[];
  /** the art plane's z (inside the frame's relief) */
  artZ: number;
}

const made = new Map<boolean, KitCardParts>();

/** the card (cached); `boss`: the medallion on the back (off when the back carries words) */
export function kitCard(kit: UiKit, boss = true): KitCardParts {
  const hit = made.get(boss);
  if (hit) return hit;
  const T = kit.meta.tarot;
  const g = new THREE.Group();
  g.add(kit.piece('tarot_frame'));
  const back = kit.piece('tarot_frame');
  back.rotation.y = Math.PI;
  back.position.z = -0.001;
  g.add(back);
  if (boss) {
    const b = kit.medallion();
    b.rotation.y = Math.PI;
    b.position.z = -0.003;
    b.scale.setScalar(1.35);
    g.add(b);
  }
  const merged = mergeKit(g);
  const mesh = merged.children[0] as THREE.Mesh;
  const [x0, y0, x1, y1] = T.window;
  const backGeo = new THREE.PlaneGeometry(x1 - x0 + 0.02, y1 - y0 + 0.02);
  backGeo.rotateY(Math.PI);
  backGeo.translate(0, 0, -0.002);
  const parts: KitCardParts = {
    geo: mesh.geometry,
    mat: mesh.material as THREE.MeshStandardMaterial,
    backGeo,
    backMat: new THREE.MeshStandardMaterial({ color: 0x1c2e6a, roughness: 0.45, metalness: 0.15, envMap: kit.env, envMapIntensity: 0.8 }),
    W: T.W,
    H: T.H,
    win: T.window,
    artZ: 0.004,
  };
  made.set(boss, parts);
  return parts;
}

/** a card's own clone of the kit material, with a glint band (sweeps, flashes) driven per card */
export function cardMaterial(p: KitCardParts): { mat: THREE.MeshStandardMaterial; glint: GlintU } {
  const mat = p.mat.clone();
  const glint = patchGlint(mat);
  return { mat, glint };
}

/** set a plane's UVs to show the centre of a print of aspect `printA` (w / h) in a window of aspect `winA` */
export function cropUv(geo: THREE.BufferGeometry, printA: number, winA: number, lift = 0) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  // keep the full height and crop the sides when the window is narrower, else crop top and foot
  const su = winA < printA ? winA / printA : 1, sv = winA < printA ? 1 : printA / winA;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    uv.setXY(i, 0.5 + (u - 0.5) * su, Math.min(1, Math.max(0, 0.5 + lift + (v - 0.5) * sv)));
  }
  uv.needsUpdate = true;
}
