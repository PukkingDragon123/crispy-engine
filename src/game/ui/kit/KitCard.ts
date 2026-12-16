// KIT CARD: the UI kit's hero tarot frame (UiKit 'tarot_frame', carved in Blender) made into a whole card:
// the frame on the face, the same frame on the back round an ornate field: lapis-stained papyrus (the stone
// frame's own pixel-art sheet, dyed), the kit's medallion as the suit boss at its heart between two gilt rules,
// a winged sun crowning it and another, inverted, at its foot, like a playing card's back; frame, back and
// ornaments merge into one mesh (one draw call per card, the field one more). Used by the HUD's tarot pile (TarotBar) and the card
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
    // (pieces turned to face -z, then set on the field: their own z flips with the turn)
    const onBack = (o: THREE.Object3D, y: number, k: number, flip = false, x = 0) => {
      o.rotation.set(0, Math.PI, flip ? Math.PI : 0);
      o.scale.setScalar(k);
      o.position.set(0, 0, 0);
      o.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(o);
      o.position.set(x - (bb.min.x + bb.max.x) / 2, y - (bb.min.y + bb.max.y) / 2, -0.004 - bb.max.z);
      g.add(o);
    };
    // a reeded gilt halo round the boss, its two dozen studs catching the light (the medallion's rim hides
    // its inner edge), then the boss itself
    if (kit.has('coin_rim')) onBack(kit.coinRim(), 0, 1.86);
    onBack(kit.medallion(), 0, 1.4);
    // gilt tacks pin the field's four corners
    if (kit.has('tip_tack')) {
      const [x0, y0, x1, y1] = T.window;
      const t0 = kit.piece('tip_tack');
      const tw = new THREE.Box3().setFromObject(t0).getSize(new THREE.Vector3());
      const tk = 0.034 / Math.max(0.005, Math.max(tw.x, tw.y));
      for (const [cx, cy] of [[x0 + 0.032, y1 - 0.032], [x1 - 0.032, y1 - 0.032], [x0 + 0.032, y0 + 0.032], [x1 - 0.032, y0 + 0.032]])
        onBack(kit.piece('tip_tack'), cy, tk, false, cx);
    }
    if (kit.has('ps_crest')) {
      const cw = (T.window[2] - T.window[0]) * 0.92;
      const c0 = kit.piece('ps_crest');
      const k = cw / Math.max(0.01, new THREE.Box3().setFromObject(c0).getSize(new THREE.Vector3()).x);
      onBack(c0, T.window[3] - 0.085, k);
      onBack(kit.piece('ps_crest'), -0.29, k, true);
    }
    for (const y of [0.215, -0.215]) onBack(kit.divider('gilt', 0.34), y, 1);
  }
  const merged = mergeKit(g);
  const mesh = merged.children[0] as THREE.Mesh;
  const [x0, y0, x1, y1] = T.window;
  // the field: the stone frame's papyrus sheet at the window's size (burnt edge, pixel-art fibres), dyed lapis
  const field = kit.inset('stone', x1 - x0 + 0.02, y1 - y0 + 0.02);
  const backGeo = field.geometry;
  backGeo.rotateY(Math.PI);
  backGeo.translate(0, 0, -0.002);
  const backMat = (field.material as THREE.MeshStandardMaterial).clone();
  // deep lapis, matte (the HUD's bright key would wash a glossy field out to grey)
  // (deeper and more saturated than before: the gilt reads crisply against it)
  backMat.color.setRGB(0.042, 0.08, 0.34);
  backMat.roughness = 0.96;
  backMat.envMap = kit.env;
  backMat.envMapIntensity = 0.25;
  const parts: KitCardParts = {
    geo: mesh.geometry,
    mat: mesh.material as THREE.MeshStandardMaterial,
    backGeo,
    backMat,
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
