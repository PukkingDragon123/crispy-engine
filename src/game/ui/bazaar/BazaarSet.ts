// THE BAZAAR'S SET: everything you walk among inside Gobi's shell, kept apart from the shop's
// systems (ui/bazaar/Bazaar.ts) behind one small contract, so the set can be swapped whole.
//
// The set is a rugged model built headless in Blender (tools/blender/bazaar_set.py) and exported as
// glTF: gltfSet() reads it by the names of its empties, and nothing else in the shop changes. The
// voxel stand-in built here from ui/bazaar/BazaarModels (voxelSet) is the fallback if it fails to
// load. BAZAAR_SET_URL below names it; ?bazaarSet=<url> overrides it while testing (?bazaarSet=voxel
// forces the stand-in).
//
// The naming contract for a glTF set (empties or meshes; metres, +y up, the door on +z):
//   stall_<id>          one per stall (guns, tonics, counter, fortune, curios, black): its origin on the
//                       floor at the stall's centre, the customer's side toward its +z
//   slot_<id>_<n>       (children of the stall) where ware n stands; extras/userData.size = the size it
//                       is shown at (m, its longest side; defaults per stall)
//   rack_<id>_<n>       (optional) where a long gun hangs instead (the gunsmith)
//   sell_<n>            (children of stall_counter) where your own things are laid out to sell back
//   cam_<id>, look_<id> (optional) the browsing camera and its aim for that stall
//   keeper_<id>         (optional) where Ozymandias stands at that stall, facing along its +z
//   tray                (child of stall_counter) his coin tray; ball (fortune), lantern (black): light points
//   curtain_<n>         (children of stall_black) panels that draw aside when the black market trades
//   tarp_<id>           (optional) the cover over a stall that is still shut (hidden when it opens)
//   hall_cam, hall_look the overview of the hall; door: the doorway on the floor
//   lamp_<n>            hanging lamps, their node at the hook (they sway; a PointLight is added if the
//                       lamp has none, at its child empty named lampflame_<n> if there is one)
//   fire_<n>            flame points (braziers); sun: an empty whose -y points along the sunlight
//                       (extras.extent: the half-size of the ground its shadows must cover)
//   beam_<n>            (optional) the top of a shaft of sun through a gap; extras.r its radius,
//                       extras.len how far it runs down along the sunlight
import * as THREE from 'three';
import { RigInstance, buildRigGeo } from '../../../engine/voxel/Rig';
import { buildVoxelGeometry } from '../../../engine/voxel/Mesher';
import { makeVoxelMaterial, sharedVoxelMaterial, type VoxelMaterial } from '../../../engine/render/VoxelMaterial';
import { rnd } from '../../../engine/math/rand';
import { modelEntry } from '../../models/lookup';
import { pixelAtlas, PIXEL_GLSL } from '../../world/PixelTex';
import * as HM from '../../scenes/thoth/HallModels';
import * as BM from './BazaarModels';
import { STALL_ORDER, type StallId } from '../../run/BazaarStock';

/** the glTF set to use (null: the voxel stand-in) */
export const BAZAAR_SET_URL: string | null = 'models/bazaar/bazaar_set.glb';

export type Slot = BM.Slot;
export interface StallAnchor {
  id: StallId;
  /** the stall's frame: origin on the floor at its centre, the customer's side +z */
  root: THREE.Object3D;
  /** where its wares stand, in order (stall frame) */
  slots: Slot[];
  /** the counter: where your own things are laid out to sell back */
  sell?: Slot[];
  /** the browsing camera and its aim (stall frame) */
  cam: THREE.Vector3;
  look: THREE.Vector3;
  /** where Ozymandias stands (stall frame) and his yaw in that frame */
  keeper: THREE.Vector3;
  keeperYaw: number;
  /** panels that draw aside (scaled on x toward their own side) when the stall trades */
  curtains: THREE.Object3D[];
  /** named points (stall frame): tray (counter), ball (fortune), lantern (black) */
  points: Partial<Record<'tray' | 'ball' | 'lantern', THREE.Vector3>>;
  /** the set's own cover for this stall while it is shut (null: the shop throws a tarp over it) */
  cover: THREE.Object3D | null;
}
export interface SetLamp {
  /** the part that sways (and the light's parent) */
  node: THREE.Object3D;
  /** the part above it that sways a little less (optional) */
  chain: THREE.Object3D | null;
  light: THREE.PointLight;
  ph: number;
  /** flame points in the node's frame */
  flames: THREE.Vector3[];
}
export interface SetBeam {
  mat: THREE.ShaderMaterial;
  top: THREE.Vector3;
  bot: THREE.Vector3;
}
export interface BazaarSet {
  root: THREE.Group;
  stalls: Record<StallId, StallAnchor>;
  /** the overview of the hall */
  hall: { pos: THREE.Vector3; look: THREE.Vector3; fov: number };
  /** the doorway, on the floor (the camera comes in and goes out here) */
  door: THREE.Vector3;
  /** toward the sun (unit, pointing down along the light) */
  sun: THREE.Vector3;
  /** the half-size of the ground the sun's shadows must cover */
  shadow: number;
  lamps: SetLamp[];
  beams: SetBeam[];
  fires: THREE.Vector3[];
  /** a fresh tarp for a shut stall (stall frame) */
  tarp(): THREE.Object3D;
}

// ======================================================================= shared bits
let skinMat: VoxelMaterial | null = null;
/** the big-block material: the world's crisp pixel-art surface textures */
export const skinMaterial = () => (skinMat ??= makeVoxelMaterial({ pixel: { tex: pixelAtlas(), glsl: PIXEL_GLSL, near: 62, far: 110 } }));

export const meshOf = (g: THREE.BufferGeometry, mat: THREE.Material = sharedVoxelMaterial, shadow = true) => {
  const m = new THREE.Mesh(g, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
};
/** a two-layer piece (big textured blocks + fine voxels) as one object */
export function partsObj(p: BM.Parts, shadow = true): THREE.Group {
  const g = new THREE.Group();
  if (p.fine) g.add(meshOf(p.fine, sharedVoxelMaterial, shadow));
  for (const s of p.skin) g.add(meshOf(s, skinMaterial(), shadow));
  return g;
}

/** a registry prop as a mesh (geometry cached), its foot on the origin */
const propGeo = new Map<string, THREE.BufferGeometry | null>();
export function prop(key: string, scale = 1): THREE.Mesh | null {
  let g = propGeo.get(key);
  if (g === undefined) {
    g = null;
    try {
      const e = modelEntry(key)?.() as { model?: never; voxelSize?: number } | undefined;
      if (e?.model) {
        g = buildVoxelGeometry(e.model, { voxelSize: e.voxelSize ?? 1 / 16, pivot: 'bottom' });
        g.computeBoundingBox();
      }
    } catch (err) {
      console.warn('[bazaar] prop', key, err);
    }
    propGeo.set(key, g);
  }
  if (!g) return null;
  const m = meshOf(g);
  m.scale.setScalar(scale);
  return m;
}

// the sun shafts: soft additive light in the dusty air, brightest where you look through their core
const BEAM_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vP;
void main() {
  vT = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vP = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FS = /* glsl */ `
uniform vec3 uColor; uniform float uAmt; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vP;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float face = abs(dot(normalize(vN), normalize(vV)));
  float core = pow(face, 2.4);
  float ends = smoothstep(0.0, 0.22, vT) * (1.0 - 0.55 * smoothstep(0.75, 1.0, vT));
  float drift = n2(vec2(vP.x * 2.0 + vP.z * 1.3, vP.y * 1.4 - uTime * 0.22)) * 0.5 + n2(vec2(vP.z * 4.0 - uTime * 0.35, vP.y * 3.1)) * 0.3 + 0.4;
  float a = core * ends * drift * uAmt;
  gl_FragColor = vec4(uColor * a, a);
}`;
/** a soft shaft of light from top to bottom (radius r at the top) */
function beam(top: THREE.Vector3, bot: THREE.Vector3, r: number): { mesh: THREE.Mesh; beam: SetBeam } {
  const len = top.distanceTo(bot);
  const g = new THREE.CylinderGeometry(r * 0.85, r * 1.35, len, 28, 1, true);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.82, 0.55) }, uAmt: { value: 0.5 }, uTime: { value: 0 } },
    vertexShader: BEAM_VS,
    fragmentShader: BEAM_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.copy(top).add(bot).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bot.clone().sub(top).normalize().negate());
  mesh.renderOrder = 5;
  return { mesh, beam: { mat, top, bot } };
}

/** a default anchor (the stall frame's camera, keeper spot and so on, where a set names none) */
function anchor(id: StallId, root: THREE.Object3D, slots: Slot[]): StallAnchor {
  return {
    id, root, slots,
    cam: new THREE.Vector3(0.1, 1.62, 2.85), look: new THREE.Vector3(0.6, 1.05, 0),
    keeper: new THREE.Vector3(1.85, 0, 0.5), keeperYaw: -0.62,
    curtains: [], points: {}, cover: null,
  };
}

// ======================================================================= the voxel stand-in
/** where the stalls stand round the hall: angle from the back wall (deg, left negative) and distance from the middle */
const PLAN: Record<StallId, { ang: number; rho: number }> = {
  guns: { ang: -112, rho: 5.9 },
  tonics: { ang: -56, rho: 5.8 },
  counter: { ang: 0, rho: 5.7 },
  fortune: { ang: 56, rho: 5.8 },
  curios: { ang: 112, rho: 5.9 },
  black: { ang: 154, rho: 5.9 },
};

export function voxelSet(): BazaarSet {
  const root = new THREE.Group();
  root.name = 'bazaar_set';
  const S = BM.HALL.SUN.clone();
  const doorZ = BM.HALL.RZ - 0.12;
  // ---- the hall
  root.add(meshOf(BM.hallFloor(), skinMaterial(), false));
  root.add(meshOf(BM.hallVault(), skinMaterial(), true));
  const door = partsObj(BM.doorFrame());
  door.name = 'door';
  door.position.set(0, 0, doorZ);
  root.add(door);
  BM.HALL.HOLES.forEach(([hx, hz], i) => {
    const r = meshOf(BM.roots(i + 1), sharedVoxelMaterial, false);
    r.position.set(hx, BM.vaultAt(hx, hz) - 0.05, hz);
    root.add(r);
  });
  const rugGeo = (w: number, d: number, seed: number) => {
    const b = HM.rug(w, d, seed);
    return buildVoxelGeometry(b.model, { voxelSize: b.voxelSize, pivot: b.pivot as [number, number, number] });
  };
  const rug = meshOf(rugGeo(3.6, 2.6, 3), sharedVoxelMaterial, false);
  rug.position.set(0, 0.002, 0.4);
  const run = meshOf(rugGeo(1.4, 3.2, 5), sharedVoxelMaterial, false);
  run.position.set(0, 0.002, 4.8);
  root.add(rug, run);
  // ---- the stalls
  const stalls = {} as Record<StallId, StallAnchor>;
  for (const id of STALL_ORDER) stalls[id] = voxelStall(id, root);
  // ---- odds and ends between the stalls
  const at = (ang: number, rho: number) => new THREE.Vector3(Math.sin((ang * Math.PI) / 180) * rho, 0, -Math.cos((ang * Math.PI) / 180) * rho);
  const put = (key: string, ang: number, rho: number, o: { y?: number; s?: number } = {}) => {
    const m = prop(key, o.s ?? 1);
    if (!m) return;
    const p = at(ang, rho);
    m.position.set(p.x, o.y ?? 0, p.z);
    m.rotation.y = -((ang * Math.PI) / 180) + (rnd.next() - 0.5) * 0.4;
    root.add(m);
  };
  const sacks = (seed: number, ang: number, rho: number) => {
    const m = meshOf(BM.sacks(seed));
    m.position.copy(at(ang, rho));
    m.rotation.y = -((ang * Math.PI) / 180);
    root.add(m);
  };
  put('barrel_1', -84, 6.7);
  put('crate_2', -80, 6.2, { s: 0.8 });
  sacks(1, -88, 5.6);
  put('rite_pithos', -28, 6.5, { s: 0.85 });
  put('crate_1', -24, 6.0, { s: 0.7 });
  put('bottle_cluster_1', -24, 6.0, { y: 0.66, s: 0.7 });
  put('cave_crystal_violet_m', 28, 6.6, { s: 0.55 });
  put('rite_scroll_jar', 31, 5.9);
  put('rite_brazier', 84, 6.0);
  put('chest_wood', 88, 6.8, { s: 0.85 });
  put('whiskey_barrel_1', 132, 6.6, { s: 0.9 });
  sacks(2, 128, 6.0);
  put('crate_3', -140, 6.5, { s: 0.9 });
  put('crate_4', -140, 6.5, { s: 0.65, y: 0.85 });
  put('trunk', -156, 6.2, { s: 0.85 });
  sacks(3, -128, 5.6);
  put('skull_cow', -168, 6.7, { y: 1.9, s: 0.8 });
  for (const sx of [-1, 1]) {
    const lp = prop('rite_lantern_post');
    if (lp) lp.position.set(sx * 1.75, 0, doorZ - 0.6), root.add(lp);
  }
  const brz = at(84, 6.0);
  // ---- lamps on chains between the stalls
  const lamps: SetLamp[] = [];
  for (const [ang, ph] of [[-84, 0], [-28, 1.3], [28, 2.1], [84, 3.4], [150, 4.2]] as const) {
    const p = at(ang, 3.5);
    const top = BM.vaultAt(p.x, p.z) - 0.1;
    const len = Math.max(0.6, top - 3.55);
    const spec = HM.hangingLampRig(len);
    const rig = new RigInstance(buildRigGeo(spec, 'bazaar:lamp:' + len.toFixed(2)), { castShadow: false });
    rig.root.name = 'lamp_' + lamps.length;
    rig.root.position.set(p.x, top, p.z);
    root.add(rig.root);
    const light = new THREE.PointLight(0xffa050, 6, 9, 1.6);
    light.position.set(0, -0.42, 0);
    rig.nodes['lamp'].add(light);
    lamps.push({ node: rig.nodes['lamp'], chain: rig.nodes['chain'] ?? null, light, ph, flames: ((spec.meta?.flames ?? []) as HM.V3[]).map((f) => new THREE.Vector3(...f)) });
  }
  // ---- the sun shafts through the cracks
  const beams: SetBeam[] = [];
  for (const [hx, hz, hr] of BM.HALL.HOLES) {
    const top = new THREE.Vector3(hx, BM.vaultAt(hx, hz), hz);
    const b = beam(top, top.clone().addScaledVector(S, top.y / -S.y), hr);
    root.add(b.mesh);
    beams.push(b.beam);
  }
  root.updateMatrixWorld(true);
  return {
    root, stalls,
    hall: { pos: new THREE.Vector3(0, 3.35, 6.55), look: new THREE.Vector3(0, 1.1, -1.0), fov: 72 },
    door: new THREE.Vector3(0, 0, doorZ),
    sun: S, shadow: 10, lamps, beams, fires: [new THREE.Vector3(brz.x, 0.82, brz.z)],
    tarp: () => {
      const t = partsObj(BM.tarp(2.5, 2.15, 1.25));
      t.position.set(0, 0, -0.1);
      return t;
    },
  };
}

/** one voxel stall: its booth, its furniture, its sign, its named anchors */
function voxelStall(id: StallId, parent: THREE.Object3D): StallAnchor {
  const P = PLAN[id];
  const a = (P.ang * Math.PI) / 180;
  const root = new THREE.Group();
  root.name = 'stall_' + id;
  root.position.set(Math.sin(a) * P.rho, 0, -Math.cos(a) * P.rho);
  root.rotation.y = -a;
  parent.add(root);
  const add = (o: THREE.Object3D | null, x = 0, y = 0, z = 0, yaw = 0) => {
    if (!o) return null;
    o.position.set(x, y, z);
    o.rotation.y = yaw;
    root.add(o);
    return o;
  };
  const A = anchor(id, root, []);
  let sign = '';
  switch (id) {
    case 'guns': {
      add(partsObj(BM.booth({ cloth: 0x8a2a20, stripe: 0xe8d6b0 }, 1)));
      const g = BM.gunsmith();
      add(partsObj(g.geo));
      A.slots = g.slots;
      sign = 'GUNSMITH';
      A.cam.set(0.1, 1.76, 2.95);
      A.look.set(0.6, 1.25, -0.2);
      break;
    }
    case 'tonics': {
      add(partsObj(BM.booth({ cloth: 0x2f6a66, stripe: 0xe8d6b0 }, 2)));
      const g = BM.apothecary();
      add(partsObj(g.geo));
      A.slots = g.slots;
      sign = 'TONICS';
      break;
    }
    case 'counter': {
      add(partsObj(BM.booth({ cloth: 0x2f4a7a, stripe: 0xd9a53a, hw: 1.5 }, 3)));
      const g = BM.counter();
      add(partsObj(g.geo));
      A.slots = g.slots;
      const top = g.slots[0].at.y;
      A.sell = [-0.86, -0.43, 0, 0.43, -0.64].map((x, i) => ({ at: new THREE.Vector3(x, top, i < 4 ? 0.14 : -0.14), size: 0.22 }));
      sign = 'OZYMANDIAS';
      A.keeper.copy(g.stand);
      A.keeperYaw = 0;
      A.points.tray = g.tray.clone();
      A.cam.set(-0.05, 1.66, 2.75);
      A.look.set(0.2, 1.1, -0.3);
      break;
    }
    case 'fortune': {
      add(partsObj(BM.booth({ cloth: 0x3a2a6a, stripe: 0xd6a64c }, 4)));
      add(prop('rite_teller_table'));
      const g = BM.fortuneDressing();
      add(partsObj(g.geo));
      A.slots = g.slots;
      A.points.ball = g.ball.clone();
      for (const [x, z] of [[-0.48, -0.32], [0.46, -0.36]]) add(prop('rite_candle', 0.8), x, 0.77, z);
      add(prop('rite_lyre', 0.8), -1.1, 0, -0.45, 0.4);
      sign = 'FORTUNES';
      A.look.set(0.6, 0.98, -0.05);
      A.cam.set(0.1, 1.5, 2.6);
      break;
    }
    case 'curios': {
      add(partsObj(BM.booth({ cloth: 0xc8862a, stripe: 0x5a3a20 }, 5)));
      for (const x of [-0.85, 0, 0.85]) add(prop('rite_offering_table', 1), x, 0, 0.04);
      const g = BM.curioShelf();
      add(partsObj(g.geo));
      A.slots = g.slots;
      add(prop('statue_bastet', 0.42), -1.85, 0, -0.55, 0.3);
      add(prop('rite_pithos', 0.6), 1.8, 0, -0.4);
      sign = 'CURIOS';
      break;
    }
    case 'black': {
      const g = BM.blackAlcove();
      add(partsObj(g.geo));
      A.slots = g.slots;
      A.points.lantern = g.lamp.clone();
      add(prop('chest_gold', 0.6), -0.95, 0, -0.35, 0.3);
      add(prop('trunk', 0.55), 0.98, 0, -0.42, -0.2);
      for (const sd of [1, -1]) {
        const c = partsObj(BM.curtain());
        c.name = 'curtain_' + A.curtains.length;
        c.position.set(0, 2.5, 0.66);
        c.scale.x = sd;
        root.add(c);
        A.curtains.push(c);
      }
      sign = 'BLACK MARKET';
      A.keeper.set(1.8, 0, 0.75);
      A.look.set(0.6, 0.92, -0.05);
      A.cam.set(0.1, 1.5, 2.7);
      break;
    }
  }
  if (sign) {
    const sg = meshOf(BM.signBoard(sign, id === 'counter' || id === 'black' ? 1.25 : 1.0));
    sg.position.set(0, id === 'black' ? 2.62 : 2.3, id === 'black' ? 0.72 : 0.62);
    root.add(sg);
  }
  // the named anchors in the scene graph too (the same names a glTF set carries)
  A.slots.forEach((s, i) => {
    const e = new THREE.Object3D();
    e.name = `slot_${id}_${i}`;
    e.position.copy(s.at);
    e.userData.size = s.size;
    root.add(e);
  });
  return A;
}

// ======================================================================= a glTF set (Blender)
const SLOT_SIZE: Record<StallId, number> = { guns: 0.32, tonics: 0.22, counter: 0.24, fortune: 0.3, curios: 0.3, black: 0.28 };

/** a set read from a glTF scene by the names of its empties (see the contract at the top) */
export function gltfSet(scene: THREE.Object3D): BazaarSet | null {
  const root = new THREE.Group();
  root.name = 'bazaar_set';
  root.add(scene);
  root.updateMatrixWorld(true);
  const named = new Map<string, THREE.Object3D>();
  const maps = new Set<THREE.Texture>();
  scene.traverse((o) => {
    if (o.name) named.set(o.name.toLowerCase(), o);
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        const sm = mat as THREE.MeshStandardMaterial;
        for (const t of [sm.map, sm.emissiveMap, sm.roughnessMap, sm.metalnessMap]) if (t) maps.add(t);
      }
    }
  });
  // the pixel-art textures as the world's own: crisp up close, no shimmer in the distance
  for (const t of maps) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  const local = (o: THREE.Object3D, frame: THREE.Object3D) => frame.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const numbered = (prefix: string) =>
    [...named.entries()]
      .filter(([n]) => n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length)))
      .sort((a, b) => +a[0].slice(prefix.length) - +b[0].slice(prefix.length))
      .map(([, o]) => o);
  const stalls = {} as Record<StallId, StallAnchor>;
  for (const id of STALL_ORDER) {
    const sr = named.get('stall_' + id);
    if (!sr) {
      console.warn('[bazaar] glTF set has no stall_' + id);
      return null;
    }
    const slots = numbered(`slot_${id}_`).map((o) => {
      // the rack that goes with this slot carries the same number
      const rk = named.get(`rack_${id}_${/(\d+)$/.exec(o.name)?.[1] ?? ''}`);
      const size = Number(o.userData?.size);
      return { at: local(o, sr), size: Number.isFinite(size) && size > 0 ? size : SLOT_SIZE[id], rack: rk ? local(rk, sr) : undefined };
    });
    const A = anchor(id, sr, slots);
    const cam = named.get('cam_' + id), look = named.get('look_' + id), kp = named.get('keeper_' + id);
    if (cam) A.cam.copy(local(cam, sr));
    if (look) A.look.copy(local(look, sr));
    if (kp) {
      A.keeper.copy(local(kp, sr));
      const q = kp.getWorldQuaternion(new THREE.Quaternion()).premultiply(sr.getWorldQuaternion(new THREE.Quaternion()).invert());
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      A.keeperYaw = Math.atan2(f.x, f.z);
    }
    if (id === 'counter') {
      A.sell = numbered('sell_').map((o) => ({ at: local(o, sr), size: 0.22 }));
      const t = named.get('tray');
      if (t) A.points.tray = local(t, sr);
    }
    const ball = named.get('ball'), lan = named.get('lantern');
    if (id === 'fortune' && ball) A.points.ball = local(ball, sr);
    if (id === 'black' && lan) A.points.lantern = local(lan, sr);
    if (id === 'black') A.curtains = numbered('curtain_');
    A.cover = named.get('tarp_' + id) ?? null;
    stalls[id] = A;
  }
  const hc = named.get('hall_cam'), hl = named.get('hall_look'), dr = named.get('door'), sun = named.get('sun');
  const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const lamps: SetLamp[] = numbered('lamp_').map((o, i) => {
    // the flame: the lamp's own lampflame_<n> empty, else just under its node
    const fl = o.children.find((c) => /^lampflame_\d+$/i.test(c.name));
    const flame = fl ? fl.position.clone() : new THREE.Vector3(0, 0.05, 0);
    let light = o.getObjectByProperty('isPointLight', true) as THREE.PointLight | undefined;
    if (!light) {
      light = new THREE.PointLight(0xffa050, 6, 9, 1.6);
      light.position.copy(flame);
      o.add(light);
    }
    return { node: o, chain: null, light, ph: i * 1.3, flames: [flame] };
  });
  const S = sun ? new THREE.Vector3(0, -1, 0).applyQuaternion(sun.getWorldQuaternion(new THREE.Quaternion())).normalize() : BM.HALL.SUN.clone();
  // the sun shafts: each from its beam_<n> point down along the light
  const beams: SetBeam[] = numbered('beam_').map((o) => {
    const top = wp(o);
    const r = Number(o.userData?.r) || 0.15;
    const len = Number(o.userData?.len) || top.y / Math.max(0.2, -S.y);
    const b = beam(top, top.clone().addScaledVector(S, len), r);
    root.add(b.mesh);
    return b.beam;
  });
  return {
    root, stalls,
    hall: { pos: hc ? wp(hc) : new THREE.Vector3(0, 3.3, 6.5), look: hl ? wp(hl) : new THREE.Vector3(0, 1.1, -1), fov: 72 },
    door: dr ? wp(dr) : new THREE.Vector3(0, 0, 7.6),
    sun: S, shadow: Number(sun?.userData?.extent) || 12,
    lamps, beams, fires: numbered('fire_').map(wp),
    tarp: () => {
      const t = partsObj(BM.tarp(2.5, 2.15, 1.25));
      t.position.set(0, 0, -0.1);
      return t;
    },
  };
}

/** the set to build: the glTF one when it is named and loads, else the voxel stand-in */
export async function loadBazaarSet(): Promise<BazaarSet> {
  let url = BAZAAR_SET_URL;
  try {
    url = new URLSearchParams(location.search).get('bazaarSet') ?? url;
  } catch {
    /* no location (tests) */
  }
  if (url && url !== 'voxel') {
    try {
      const t0 = performance.now();
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(url);
      const set = gltfSet(gltf.scene);
      console.log(`[bazaar] glTF set loaded in ${(performance.now() - t0).toFixed(0)}ms`);
      if (set) return set;
    } catch (e) {
      console.warn('[bazaar] glTF set failed, using the voxel set', e);
    }
  }
  return voxelSet();
}
