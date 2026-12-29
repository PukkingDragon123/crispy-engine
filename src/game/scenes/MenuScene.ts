// Main menu: golden hour on a ruined temple stair. Sundown stands on the top landing against a huge low sun, his
// revolver raised beside his hat with smoke curling off the barrel, the claw low, the tail in an S, Pinch on his
// shoulder; a broken pylon looms dark on the right with its painted relief, a papyrus column stands snapped on the
// left, gun smoke and dust drift through the sun shafts and sand streams off the steps. The camera sits low at the
// foot of the stair, tilted a few degrees, drifting with the cursor.
// The menu is a revolver (menu/RoundMenu): its cylinder at the right edge, its rounds fanned out of it, each choice
// inlaid on a brass case; hover slides a round out with a glint, an ink slash and a click of the cylinder, a click
// fires it. Leaving whips the camera into the sun through a burst of smoke.
// NEW RUN (once the hideout is open) reloads the cylinder with the trails: THE DUNES, THE NILE (chained until Khonsu
// falls), DAILY, HEAT (a click turns it up) and BACK.
import * as THREE from 'three';
import type { Engine, GameScene } from '../../engine/Engine';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { buildRigGeo, RigInstance, RigSpec } from '../../engine/voxel/Rig';
import { makeVoxelMaterial, ATMO } from '../../engine/render/VoxelMaterial';
import { Cloth, ClothRenderer } from '../../engine/physics/Cloth';
import * as CH from '../models/characters';
import { installHairSway } from '../models/characters/hairSway';
import { modelEntry } from '../models/lookup';
import { Particles } from '../fx/Particles';
import { Fx } from '../fx/Fx';
import { Garments } from '../player/Garments';
import { CigSmoke } from '../player/CigSmoke';
import type { Ctx } from '../Ctx';
import { loadSave } from '../meta/Save';
import { clamp, damp, noise } from '../../engine/math/rand';
import { nav } from '../Nav';
import { UiKit } from '../ui/kit/UiKit';
import { Poser } from '../ui/TarotCards';
import { hideoutOpen, hideoutRevealPending, markHideoutRevealed, hallOpen, hallRevealPending, markHallRevealed } from '../meta/HideoutGate';
import { ThothHall } from './ThothHall';
import { KitPause } from '../ui/kit/KitPause';
import { MenuSet, type MenuSetMeta } from './menu/MenuSet';
import { RoundMenu, type RoundDef } from './menu/RoundMenu';
import { Logo3D, type LogoAsset } from '../ui/Logo3D';
import { STAGES, type StageId } from '../meta/Stage';
import { nileOpen, chosenStage, setStage } from '../meta/StageUnlocks';
import { Heat, Daily } from '../meta/Replay';

// ---------------------------------------------------------------- the shot
const FOV = 34;
/** the low sun, straight behind his shoulders as the lens sees it */
const SUN_DIR = new THREE.Vector3(-0.37, 0.39, -0.84).normalize();
const CAM = new THREE.Vector3(0.85, 0.72, 5.0);
const LOOK = new THREE.Vector3(0.8, 2.72, -0.2);
const ROLL = -0.07;
/** where he stands on the landing, turned three-quarters toward the menu */
const STAND = { x: -0.42, z: -0.08, yaw: 0.36 };
/** the wind (m/s), from the right */
const WIND = new THREE.Vector3(-1.1, 0, 0.25);

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uSun, uZen, uHigh, uMid, uLow, uHorSun, uHorAway, uBelow, uSunCol, uCloudLit, uCloudMid, uCloudDark;
uniform float uTime;
varying vec3 vDir;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  float sd = dot(d, uSun);
  float az = dot(normalize(d.xz + vec2(1e-5)), normalize(uSun.xz)) * 0.5 + 0.5;
  float e = max(y, 0.0);
  vec3 hor = mix(uHorAway, uHorSun, pow(az, 2.2));
  vec3 c = mix(hor, uLow, smoothstep(0.0, 0.1, e));
  c = mix(c, uMid, smoothstep(0.08, 0.32, e));
  c = mix(c, uHigh, smoothstep(0.26, 0.62, e));
  c = mix(c, uZen, smoothstep(0.55, 1.0, e));
  float g = max(sd, 0.0);
  c += uSunCol * (pow(g, 5.0) * 0.32 + pow(g, 30.0) * 0.7 + pow(g, 260.0) * 1.4);
  if (y < 0.0) c = mix(hor * 0.96, uBelow, smoothstep(0.0, 0.2, -y));
  // long painted bands of cloud, lit gold from below on the sun side, three soft tones
  if (y > 0.0) {
    vec2 cp = d.xz / (y + 0.08);
    vec2 q = vec2(cp.x * 0.42 + cp.y * 0.16, cp.y * 2.8 - cp.x * 0.22) * 0.5 + vec2(uTime * 0.005, 0.0);
    float f = fbm(q);
    float f2 = fbm(q + normalize(uSun.xz) * 0.2);
    float cov = smoothstep(0.52, 0.7, f) * smoothstep(0.03, 0.12, y) * (1.0 - smoothstep(0.34, 0.66, y));
    float lit = clamp((f - f2) * 7.0 + 0.42 + pow(g, 4.0) * 0.6, 0.0, 1.0);
    float tone = lit < 0.34 ? 0.0 : lit < 0.7 ? 0.5 : 1.0;
    vec3 cl = mix(uCloudDark, uCloudMid, smoothstep(0.0, 0.5, tone));
    cl = mix(cl, uCloudLit, smoothstep(0.5, 1.0, tone));
    cl += uSunCol * pow(g, 8.0) * 1.3 * (0.35 + tone);
    c = mix(c, cl, cov * 0.88);
  }
  // the sun: huge and low, limb-darkened, its foot sliced by the hot air; a wide corona round it
  float sunR = 0.08;
  float ang = acos(clamp(sd, -1.0, 1.0));
  c += uSunCol * 0.32 * exp(-pow(max(ang - sunR, 0.0) / 0.04, 1.3)) * step(sunR, ang);
  if (ang < sunR) {
    float r = ang / sunR;
    vec3 sc = mix(vec3(1.0, 0.93, 0.72), vec3(1.0, 0.56, 0.2), r * r) * (3.2 - r * r * 1.6);
    float slice = step(0.78, fract((y - uSun.y) * 110.0 + uTime * 0.25)) * step(y, uSun.y - sunR * 0.25);
    sc *= 1.0 - slice * 0.55;
    c = mix(c, sc, 1.0 - smoothstep(0.96, 1.0, r));
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const SMOKE = [0xe6dfd2, 0xd4cabb, 0xc2b6a4];

export class MenuScene implements GameScene {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1400);
  ready = false;
  /** Thoth's Hall while it is open over the menu (AdminMode opens it too) */
  hall: ThothHall | null = null;
  /** Sundown (AdminMode hands his spec to the hall) */
  hero: RigInstance | null = null;
  /** ms the set took to build, and the kit's wait (diagnostics) */
  buildMs = 0;
  kitMs = 0;
  private built = false;
  private particles = new Particles();
  private fx: Fx;
  private cloth = new ClothRenderer();
  private garments: Garments | null = null;
  private banner: Cloth | null = null;
  private smoke: CigSmoke | null = null;
  private set: MenuSet | null = null;
  private kit: UiKit | null = null;
  private logoAsset: LogoAsset | null = null;
  private menu: RoundMenu | null = null;
  private sky!: THREE.Mesh;
  private skyU!: Record<string, THREE.IUniform>;
  private sun!: THREE.DirectionalLight;
  private M!: MenuSetMeta;
  private gun: RigInstance | null = null;
  private pinch: RigInstance | null = null;
  private perch = new THREE.Object3D();
  private rest: Record<string, THREE.Quaternion> = {};
  private head = { yaw: 0, pitch: 0 };
  private pinchS = { yaw: 0, snap: 0, twitch: 0, next: 3 };
  private acc: Record<string, number> = {};
  private t = 0;
  private gust = 1;
  private mouse = new THREE.Vector2();
  private push = { x: 0, v: 0 };
  private shake = 0;
  private leaving = false;
  private whip: { t: number; dir: number; dark: boolean } | null = null;
  private page: 'main' | 'fork' = 'main';
  /** a message held in the caption for a few seconds (unless another round is hovered) */
  private msgHold = 0;
  private msgHot = -1;
  private ray = new THREE.Raycaster();
  private wind: { stop(t?: number): void } | null = null;
  private postSaved: { bloom?: number; vignette?: number; contrast?: number; sat?: number } = {};
  private atmoSaved: { scene: THREE.Scene | null; sun: THREE.Vector3; col: THREE.Color; shafts: number } | null = null;
  private timers: number[] = [];

  constructor(private engine: Engine, private onRide: () => void) {
    this.fx = new Fx(this.particles, this.scene);
  }

  async enter() {
    const t0 = performance.now();
    const eng = this.engine;
    const kitP = UiKit.load();
    const setP = MenuSet.load();
    const logoP = Logo3D.load();
    this.buildSky();
    this.buildLights();
    this.scene.add(this.particles.group, this.cloth.mesh, this.camera);
    try {
      const tk = performance.now();
      this.kit = await kitP;
      this.set = await setP;
      this.logoAsset = await logoP;
      this.kitMs = Math.round(performance.now() - tk);
    } catch (e) {
      console.warn('[menu] ui kit', e);
    }
    this.M = this.set?.meta ?? ({ LAND_Y: 1.8, LAND_Z: 0.3, STEP_R: 0.3, STEP_T: 0.42, NSTEP: 5, HALF_W: 1.5, WALL_W: 0.62 } as MenuSetMeta);
    this.particles.groundAt = this.groundAt;
    try {
      this.buildSet();
    } catch (e) {
      console.warn('[menu] set failed', e);
    }
    try {
      this.buildHero();
    } catch (e) {
      console.warn('[menu] hero failed', e);
    }
    this.camera.aspect = eng.width / eng.height;
    this.camera.updateProjectionMatrix();
    this.placeCamera(0);
    try {
      this.buildMenu();
    } catch (e) {
      console.warn('[menu] revolver failed', e);
    }
    // post: the sun blooms, the frame closes in a little
    const post: any = eng.post;
    if (post?.bloom) {
      this.postSaved.bloom = post.bloom.strength;
      post.bloom.strength = 0.13;
    }
    if (post?.u?.uVignette) {
      this.postSaved.vignette = post.u.uVignette.value;
      post.u.uVignette.value = 0.5;
    }
    // a harder, richer grade than the world's: deep shade under a burning rim
    if (post?.u?.uContrast && post?.u?.uSaturation) {
      this.postSaved.contrast = post.u.uContrast.value;
      this.postSaved.sat = post.u.uSaturation.value;
      post.u.uContrast.value = 1.22;
      post.u.uSaturation.value = 1.2;
    }
    // god rays through the smoke: the sun is in frame, behind him
    this.atmoSaved = { scene: ATMO.scene, sun: ATMO.sunDir.clone(), col: ATMO.sunColor.clone(), shafts: ATMO.shafts };
    ATMO.scene = this.scene;
    ATMO.sunDir.copy(SUN_DIR);
    ATMO.sunColor.setRGB(1.0, 0.7, 0.42);
    ATMO.shafts = 0.085;
    (window as any).__music?.setMood('menu');
    this.wind = eng.audio.loop('wind_loop', 0.3);
    eng.input.setWantLock(false);
    // a few seconds of drifting smoke already in the air
    for (let i = 0; i < 40; i++) {
      this.updateLife(0.15);
      this.particles.update(0.15, this.scene.fog as THREE.Fog);
    }
    this.built = true;
    this.ready = true;
    this.buildMs = Math.round(performance.now() - t0);
    console.log(`[menu] built in ${this.buildMs}ms (ui kit ${this.kit?.fallback ? 'stand-in' : 'glb'} ${this.kitMs}ms wait, set ${this.set ? 'glb' : 'missing'})`);
  }

  resize() {
    this.menu?.layout();
  }

  // ================================================================ build
  private buildSky() {
    const col = (h: number) => ({ value: new THREE.Color(h) });
    this.skyU = {
      uSun: { value: SUN_DIR.clone() },
      uZen: col(0x2a3a6e),
      uHigh: col(0x5d6aa0),
      uMid: col(0xb07472),
      uLow: col(0xec9a5c),
      uHorSun: col(0xffc270),
      uHorAway: col(0xe8a07c),
      uBelow: col(0xb07048),
      uSunCol: col(0xffa650),
      uCloudLit: col(0xffd08c),
      uCloudMid: col(0xe08a70),
      uCloudDark: col(0x6a4c6a),
      uTime: { value: 0 },
    };
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(500, 48, 24),
      new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog(0xe0a070, 26, 300);
    this.scene.background = new THREE.Color(0xe0a070);
  }

  private buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x7c78b8, 0x5a3424, 0.4));
    // the sun: a back light and a rim on everything, long shadows down the stair at the lens
    this.sun = new THREE.DirectionalLight(0xffa860, 5.2);
    this.sun.position.copy(SUN_DIR).multiplyScalar(60);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -9;
    sc.right = 9;
    sc.bottom = -6;
    sc.top = 9;
    sc.near = 20;
    sc.far = 110;
    this.sun.target.position.set(0.4, 1.2, 0.5);
    this.sun.position.add(this.sun.target.position);
    s.add(this.sun, this.sun.target);
    // a warm key from low behind the lens (the glow off the sand) and a cool sky fill: his face and the steps read
    const key = new THREE.DirectionalLight(0xffc896, 0.22);
    key.position.set(5, 3, 12);
    s.add(key);
    const fill = new THREE.DirectionalLight(0x8c9cff, 0.32);
    fill.position.set(-8, 9, 6);
    s.add(fill);
    // a hot kicker from behind his left shoulder: his hat brim, the claw and the coat's edge burn gold against the disc
    const kick = new THREE.SpotLight(0xffb468, 48, 9, 0.34, 0.65, 2);
    const ly = 1.8; // the landing (MenuSetMeta.LAND_Y; the set is still loading)
    kick.position.set(STAND.x + 1.7, ly + 2.6, STAND.z - 2.5);
    kick.target.position.set(STAND.x, ly + 0.95, STAND.z);
    s.add(kick, kick.target);
    // a warm fill from low in front, tight on him: the skull, the hat, the claw, the tail and the iron all read. It
    // stands behind the revolver's plane (the menu rides 2.2 m before the lens), so the brass never sits in its beam
    const fillS = new THREE.SpotLight(0xffb27a, 15, 9, 0.24, 0.7, 2);
    fillS.position.set(1.6, 1.05, 2.2);
    fillS.target.position.set(STAND.x, ly + 1.0, STAND.z);
    s.add(fillS, fillS.target);
  }

  /** ground height under a point (the landing, the steps, the side walls, the sand) */
  private groundAt = (x: number, z: number) => {
    const M = this.M;
    const ax = Math.abs(x);
    const foot = M.LAND_Z + M.STEP_T * M.NSTEP;
    if (ax <= M.HALF_W + M.WALL_W && z <= foot) {
      if (ax > M.HALF_W) return z <= M.LAND_Z ? M.LAND_Y + 0.62 : M.LAND_Y + 0.62 - ((z - M.LAND_Z) / (foot + 0.2 - M.LAND_Z)) * (M.LAND_Y - 0.16);
      if (z <= M.LAND_Z) return M.LAND_Y;
      const k = Math.ceil((z - M.LAND_Z) / M.STEP_T);
      return M.LAND_Y - M.STEP_R * k;
    }
    return 0.04 + 0.05 * Math.sin(x * 0.7 + z * 0.3);
  };

  private buildSet() {
    const set = this.set;
    if (!set) return;
    for (const name of ['ms_stair', 'ms_pylon', 'ms_drum', 'ms_blocks', 'ms_sand', 'ms_far', 'ms_pyramid', 'ms_obelisk']) {
      if (!set.has(name)) continue;
      this.scene.add(set.piece(name));
    }
    // the broken column frames the left of the shot; its fallen twin lies across the sand in front
    const col = set.piece('ms_column');
    col.position.set(-2.35, 0, 1.25);
    col.rotation.y = 0.5;
    this.scene.add(col);
    if (set.has('ms_fallen')) this.scene.add(set.piece('ms_fallen'));
    // a war standard on the landing, its torn banner streaming in the wind
    if (set.has('ms_standard')) {
      const std = set.piece('ms_standard');
      const ss = 0.72;
      std.rotation.y = 0.75;
      std.scale.setScalar(ss);
      this.scene.add(std);
      std.updateMatrixWorld(true);
      const bar = (set.meta as MenuSetMeta & { STD_BAR?: [number, number, number] }).STD_BAR ?? [-0.4, 0.4, 2.55];
      const w = 8, h = 14;
      const ban = new Cloth({ w, h, width: (bar[1] - bar[0] - 0.04) * ss, length: 1.3, colors: [0x8e1a14, 0x4e0e0c, 0xd8a640], pattern: 'cape', fray: 0.45, stiffness: 0.85, drag: 2.2, gravity: 5 });
      for (let i = 0; i < w; i++) ban.anchors[i].copy(std.localToWorld(new THREE.Vector3(bar[0] + 0.02 + ((bar[1] - bar[0] - 0.04) * i) / (w - 1), bar[2] - 0.03, 0)));
      // woven: gilt selvedges and a gilt band under the bar; torn: a rip up from the hem, a hole shot through it
      const gold = new THREE.Color(0xd8a640), dark = new THREE.Color(0x3e0a08);
      for (let j = 0; j < h - 1; j++)
        for (let i = 0; i < w - 1; i++) {
          const t = i + j * (w - 1);
          const c = i === 0 || i === w - 2 || j === 1 ? gold : j === 2 || j === 7 ? dark : null;
          if (c) ban.tileColor.set([c.r, c.g, c.b], t * 3);
          if ((j >= 8 && Math.abs(i - 4.4) < (j - 8) * 0.42) || (j === 5 && i === 2) || (j === 6 && i === 2) || (j === 5 && i === 3)) ban.tileVisible[t] = 0;
        }
      this.banner = ban;
      this.cloth.add(ban);
    }
    // spent cases in the dust where he stood and on the steps below, catching the low sun
    if (set.has('ms_case')) {
      const M = set.meta;
      const at: [number, number, number, number][] = [
        [-0.08, M.LAND_Y, 0.12, 0.4], [0.22, M.LAND_Y, -0.18, 2.1], [-0.9, M.LAND_Y, 0.16, 4.0], [0.42, M.LAND_Y - M.STEP_R, 0.62, 1.2],
        [-0.62, M.LAND_Y - M.STEP_R, 0.66, 5.1], [0.12, M.LAND_Y - M.STEP_R * 2, 1.06, 2.8], [-0.34, M.LAND_Y - M.STEP_R * 3, 1.48, 0.9],
      ];
      for (const [x, y, z, yaw] of at) {
        const c = set.part('ms_case');
        c.scale.setScalar(0.36);
        c.position.set(x, y + M.R_RIM * 0.36 + 0.002, z);
        c.rotation.set(0, yaw, 0.04);
        this.scene.add(c);
      }
    }
  }

  private rigOf(keys: string[]): RigSpec | null {
    for (const k of keys) {
      const e = modelEntry(k);
      if (!e) continue;
      try {
        const r = e() as RigSpec;
        if (r?.parts) return r;
      } catch (err) {
        console.warn('[menu] model failed', k, err);
      }
    }
    return null;
  }

  private buildHero() {
    const save = loadSave();
    const look = save.look ?? { hat: 'stetson', outfit: 'duster', board: 'driftwood' };
    const spec = this.rigOf([`cowboy_${look.hat}_${look.outfit}`, 'cowboy_stetson_punk', 'cowboy_stetson_duster']);
    if (!spec) return;
    const hero = new RigInstance(buildRigGeo(spec, spec.name + ':player'), { material: makeVoxelMaterial() });
    this.hero = hero;
    hero.setExpression('smug');
    this.scene.add(hero.root);
    // the revolver in his right fist, barrel along the forearm
    let gunSpec: RigSpec | null = null;
    try {
      const g = (CH as any).revolverRig?.(save.gun) as RigSpec | undefined;
      if (g?.parts) gunSpec = g;
    } catch {}
    gunSpec = gunSpec ?? this.rigOf(['revolver_standard']);
    if (gunSpec) {
      const gun = new RigInstance(buildRigGeo(gunSpec, gunSpec.name + ':player'), { material: hero.material });
      this.gun = gun;
      const holder = new THREE.Group();
      holder.rotation.x = Math.PI / 2;
      holder.add(gun.root);
      if (!hero.attach('hand_r', holder)) hero.nodes['fore_r']?.add(holder);
    }
    // the hero's stance: the iron held up by his cheek, the claw low and a little open, feet wide on the landing
    const p = new Poser(hero);
    p.rot('pelvis', 0, -0.1, 0);
    p.rot('torso', -0.06, 0.08, 0.03).rot('head', -0.1, 0.12, -0.03);
    p.aim('arm_r', [-0.78, -0.22, 0.48], 0.4).aim('fore_r', [-0.08, 1, 0.16]);
    p.aim('arm_l', [0.4, -0.86, 0.26]).aim('fore_l', [0.4, -0.78, 0.5]);
    p.aim('thigh_l', [0.3, -1, 0.12]).aim('shin_l', [0.12, -1, -0.06]).aim('thigh_r', [-0.3, -1, -0.16]).aim('shin_r', [-0.14, -1, 0.02]);
    for (const n of ['torso', 'head', 'arm_r', 'fore_r', 'arm_l', 'chela_l', 'chelaf_l', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'stinger', 'eye_l', 'eye_r', 'hat'])
      if (hero.nodes[n]) this.rest[n] = hero.nodes[n].quaternion.clone();
    hero.root.position.set(STAND.x, 0, STAND.z);
    hero.root.rotation.y = STAND.yaw;
    hero.root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const gunRoot = this.gun?.root ?? null;
    hero.root.traverseVisible((c) => {
      if ((c as THREE.Mesh).isMesh && !(gunRoot && isUnder(c, gunRoot))) box.expandByObject(c);
    });
    hero.root.position.y = this.M.LAND_Y - (box.isEmpty() ? 0 : box.min.y) - 0.015;
    // his board on his back, Pinch on his left shoulder
    try {
      const be = CH.sandboardModel((look.board ?? 'driftwood') as CH.BoardId);
      if (be?.model && hero.sockets['board_back']) {
        const bm = new THREE.Mesh(buildVoxelGeometry(be.model, { voxelSize: be.voxelSize, pivot: 'center' }), hero.material);
        bm.castShadow = true;
        CH.attachBoardOnBack(hero, bm, { material: hero.material });
      }
    } catch (err) {
      console.warn('[menu] board', err);
    }
    installHairSway(hero);
    if (!hero.attach('shoulder_l', this.perch)) hero.nodes['torso']?.add(this.perch);
    const ps = this.rigOf(['pinch']);
    if (ps) {
      this.pinch = new RigInstance(buildRigGeo(ps, ps.name + ':menu'), { material: makeVoxelMaterial() });
      this.pinch.setExpression('neutral');
      this.scene.add(this.pinch.root);
    }
    // his duster and scarf in the wind, his cigarette's curl
    this.garments = new Garments(hero, this.cloth, this.groundAt);
    this.smoke = new CigSmoke({ particles: this.particles, events: { on() {}, off() {} } } as unknown as Ctx, hero);
    hero.root.updateMatrixWorld(true);
    for (let i = 0; i < 90; i++) {
      this.garments.update(WIND.x * 2.2, WIND.z * 2.2, new THREE.Vector3());
      this.cloth.update(1 / 60, i / 60);
    }
  }

  /** 0 on a landscape frame .. 1 on a phone held upright (the shot reframes for it) */
  private portrait() {
    return clamp((1.25 - this.camera.aspect) / 0.75, 0, 1);
  }

  /** the lens the shot is built for: upright frames get a wider one, so the hero and the revolver both stay in */
  fovBase() {
    const a = this.camera.aspect;
    if (a >= 1.25) return FOV;
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * Math.min(1.25 / a, 2.3);
    return THREE.MathUtils.radToDeg(2 * Math.atan(t));
  }

  private buildMenu() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const kit = this.kit, set = this.set;
    if (!kit || kit.fallback || !set) {
      console.warn('[menu] no kit or set: the revolver cannot be built');
      return;
    }
    const menu = new RoundMenu({
      engine: this.engine,
      camera: this.camera,
      particles: this.particles,
      fx: this.fx,
      kit,
      set,
      // (read live: a phone held upright gets a wider lens, see fovBase)
      get fov() {
        return self.fovBase();
      },
      pick: (d, i) => this.pick(d, i),
      back: () => this.back(),
    });
    this.camera.add(menu.root);
    // the title: dust cloud and rising sun (the kit's carved logo stands in if its glb is missing)
    if (this.logoAsset) menu.setLogo3D(new Logo3D(this.logoAsset, { particles: this.particles, audio: this.engine.audio }));
    else menu.setLogo(kit.logo());
    this.menu = menu;
    menu.setPage(this.mainPage(), -1, 0.9);
    // the first menu after the first ride: the chains fall off the HIDEOUT round, the seal off THOTH
    const tut = !!loadSave().tutorialDone;
    const both = hideoutRevealPending() && tut && hallRevealPending();
    if (hideoutRevealPending()) this.later(2.6, () => this.springHideout());
    if (tut) {
      if (hallOpen()) this.later(2.5, () => ThothHall.prewarm());
      if (hallRevealPending()) this.later(both ? 5.4 : 2.8, () => this.wakeHall());
    }
  }

  /** run fn after s seconds, unless the menu has been left by then */
  private later(s: number, fn: () => void) {
    this.timers.push(
      window.setTimeout(() => {
        if (this.built && !this.leaving) fn();
      }, s * 1000)
    );
  }

  private say(s: string | null, hold = 3.4) {
    this.menu?.caption(s);
    this.msgHold = s ? hold : 0;
    this.msgHot = this.menu?.hot ?? -1;
  }

  // ================================================================ pages
  private mainPage(): RoundDef[] {
    const open = hideoutOpen();
    const stage = (STAGES[chosenStage()]?.name ?? 'the dunes').toLowerCase();
    const defs: RoundDef[] = [
      { id: 'new', label: 'NEW RUN', tip: 'copper', caption: open ? 'A new hunt - pick your trail' : 'A new hunt across the dunes' },
      { id: 'resume', label: 'RESUME', tip: 'lead', caption: `Straight back out to ${stage}` },
      {
        id: 'hideout',
        label: 'HIDEOUT',
        tip: 'nickel',
        locked: !open || hideoutRevealPending(),
        caption: () => (hideoutOpen() ? 'Home: the hideout and its shop' : 'Ride once to find your way home'),
      },
    ];
    if (loadSave().tutorialDone)
      defs.push({
        id: 'thoth',
        label: 'THOTH',
        tip: 'lapis',
        locked: !hallOpen() || hallRevealPending(),
        caption: () => (!hallOpen() ? 'Something sleeps here. Ride once to wake it' : this.menu?.page.find((d) => d.id === 'thoth')?.locked ? 'The seal is cracking...' : "THOTH'S HALL - your soul books"),
      });
    defs.push({ id: 'settings', label: 'SETTINGS', tip: 'lead', caption: 'Sound, sight and controls' });
    return defs;
  }

  private forkPage(): RoundDef[] {
    const defs: RoundDef[] = [
      { id: 'desert', label: STAGES.desert.name.toUpperCase(), tip: 'copper', caption: 'THE DUNES - the bounty trail through the desert' },
      { id: 'nile', label: STAGES.nile.name.toUpperCase(), tip: 'lapis', locked: !nileOpen(), caption: () => (nileOpen() ? 'THE NILE - surf the river against Cleopatra' : STAGES.nile.sealed) },
      { id: 'daily', label: 'DAILY', tip: 'nickel', caption: () => this.dailySay() },
    ];
    if (Heat.max() >= 1) defs.push({ id: 'heat', label: this.heatLabel(), tip: 'copper', caption: () => this.heatSay() });
    defs.push({ id: 'back', label: 'BACK', tip: 'spent', caption: 'Back' });
    return defs;
  }

  private heatLabel() {
    const n = Heat.chosen();
    return n > 0 ? `HEAT ${n}` : 'HEAT OFF';
  }
  private heatSay() {
    const n = Heat.chosen();
    if (n <= 0) return 'HEAT OFF - click to turn it up';
    const def = Heat.def(n)!;
    const r = Heat.reward(n);
    return `HEAT ${n} - ${def.name}: ${def.rule} - gold and souls +${Math.round((r.gain - 1) * 100)}%`;
  }
  private dailySay() {
    const b = Daily.best();
    return b > 0 ? `TODAY'S HUNT - one trail for every hunter - best ${b}` : "TODAY'S HUNT - one trail for every hunter";
  }

  private toFork() {
    this.page = 'fork';
    const defs = this.forkPage();
    this.menu?.setPage(defs, defs.findIndex((d) => d.id === chosenStage()));
    this.engine.audio.play('rev_open', { volume: 0.5 });
    this.say('Where to? Pick a trail', 4);
  }

  private toMain() {
    this.page = 'main';
    this.menu?.setPage(this.mainPage(), 0);
    this.engine.audio.play('rev_close', { volume: 0.5 });
    this.say(null);
  }

  // ================================================================ choices
  private pick(d: RoundDef, i: number) {
    const menu = this.menu;
    if (!menu || this.leaving || this.hall) return;
    switch (d.id) {
      case 'new':
        if (hideoutOpen()) {
          menu.shoot(i, { reload: true });
          this.snap();
          this.later(0.3, () => this.toFork());
          return;
        }
        menu.shoot(i, { big: true });
        this.leave(false);
        return;
      case 'resume':
        menu.shoot(i, { big: true });
        this.leave(false);
        return;
      case 'hideout':
        if (!hideoutOpen()) {
          menu.misfire(i);
          this.say('Ride once to find your way home');
          return;
        }
        if (d.locked) {
          this.springHideout();
          return;
        }
        menu.shoot(i, { big: true });
        this.engine.audio.play('door_creak', { volume: 0.6 });
        this.leave(true);
        return;
      case 'thoth':
        if (d.locked) {
          if (hallOpen()) this.wakeHall();
          else {
            menu.misfire(i);
            this.say('Something sleeps here. Ride once to wake it');
          }
          return;
        }
        menu.shoot(i, { reload: true });
        this.snap();
        this.later(0.35, () => this.openHall());
        return;
      case 'settings':
        menu.shoot(i, { reload: true });
        this.later(0.28, () => this.openSettings());
        return;
      // ---- the trails
      case 'back':
        this.engine.audio.play('ui_back', { volume: 0.5 });
        this.toMain();
        return;
      case 'heat': {
        // one tier up (round to off): the round is re-lettered, the hammer cocks, embers flare off it
        Heat.cycle();
        menu.relabel('heat', this.heatLabel());
        const n = Heat.chosen();
        const wp = menu.worldOf(i);
        this.particles.emit({ pos: wp, count: 10 + n * 4, spread: 0.5, up: 0.5, life: [0.4, 1.0], size: [0.02, 0.005], sprite: ['spark', 'dot3'], additive: true, color: [0xffd070, 0xff8a30, 0xff5a20], gravity: -0.4, drag: 1.4 });
        this.engine.audio.play('rev_hammer', { volume: 0.5, pitch: 0.85 });
        this.engine.audio.play(n > 0 ? 'gem_chime' : 'ui_back', { volume: 0.4, pitch: 0.7 + n * 0.06 });
        this.say(this.heatSay());
        return;
      }
      case 'daily':
        Daily.arm();
        menu.shoot(i, { big: true });
        this.engine.audio.play('gem_chime', { volume: 0.4, pitch: 1.1 });
        this.leave(false);
        return;
      case 'nile':
        if (d.locked) {
          menu.misfire(i);
          this.say(STAGES.nile.sealed);
          return;
        }
        this.ride('nile', i);
        return;
      case 'desert':
        this.ride('desert', i);
        return;
    }
  }

  private ride(id: StageId, i: number) {
    setStage(id);
    this.menu?.shoot(i, { big: true });
    this.say(id === 'nile' ? 'Down to the river' : 'Out into the dunes');
    this.leave(false);
  }

  private back() {
    if (this.leaving || this.hall || KitPause.get().shown) return;
    if (this.page === 'fork') {
      this.engine.audio.play('ui_back', { volume: 0.5 });
      this.toMain();
    }
  }

  /** Pinch jumps at the shot */
  private snap() {
    this.pinchS.snap = 0.45;
    this.pinch?.setExpression('surprised');
  }

  /** the first ride is over: the HIDEOUT round's padlock springs and its chains drop away */
  private springHideout() {
    if (!hideoutOpen() || this.page !== 'main') return;
    markHideoutRevealed();
    this.menu?.unlock('hideout', () => this.say('The way home is found: the HIDEOUT is open'));
  }

  /** the first ride is over: the seal on Thoth's round breaks */
  private wakeHall() {
    if (!hallOpen() || this.leaving || this.hall || this.page !== 'main') return;
    markHallRevealed();
    this.engine.audio.play('divine_chime', { volume: 0.5 });
    this.menu?.unlock('thoth', () => this.say("THOTH'S HALL has woken"));
  }

  /** Thoth's Hall opens over the menu (the stair waits behind it) */
  private openHall() {
    if (this.hall || this.leaving) return;
    const eng = this.engine;
    eng.audio.play('divine_chime', { volume: 0.6 });
    eng.audio.play('paper_flutter', { volume: 0.5, pitch: 0.9 });
    this.say(null);
    document.body.style.cursor = 'default';
    const hall = new ThothHall(eng, {
      hero: this.hero?.geo.spec ?? null,
      back: { scene: this.scene, camera: this.camera },
      from: 'menu',
      onClosed: () => {
        if (this.hall === hall) this.hall = null;
        hall.dispose();
        eng.input.setWantLock(false);
      },
    });
    this.hall = hall;
    void hall.open();
  }

  /** SETTINGS: the kit's settings board (brass levers and cylinders); its plank, Esc or a click off it folds it */
  private openSettings() {
    const gz = KitPause.get();
    if (gz.shown) {
      gz.show(false);
      return;
    }
    gz.show(true, [{ label: 'BACK TO THE STAIR', fn: () => gz.show(false) }], 'menu');
  }

  /** out of the menu: the camera whips up into the sun through a burst of smoke (or down into dark smoke, home) */
  private leave(home: boolean) {
    if (this.leaving) return;
    this.leaving = true;
    if (this.menu) this.menu.enabled = false;
    this.hero?.setExpression('determined');
    this.snap();
    const eng = this.engine;
    eng.audio.play('whoosh_big', { volume: 0.7, pitch: home ? 0.6 : 0.8 });
    if (!home) eng.audio.play('level_transition', { volume: 0.7 });
    this.whip = { t: 0, dir: home ? -1 : 1, dark: home };
    // the rounds holster back into the cylinder as it spins; ink slashes tear across the frame
    this.menu?.setPage([], -1, 0);
    this.menu?.wipe(home);
    this.timers.push(window.setTimeout(() => this.smokeWipe(home), 40));
    this.timers.push(window.setTimeout(() => (home ? nav.hub() : this.onRide()), 180));
  }

  /** a wall of smoke rolled across the lens */
  private smokeWipe(dark: boolean) {
    if (!this.built) return;
    const cam = this.camera;
    const f = cam.getWorldDirection(new THREE.Vector3());
    const r = new THREE.Vector3().crossVectors(f, cam.up).normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    const col = dark ? [0x3a2e28, 0x2a221e, 0x4a3c34] : [0xb8a898, 0x9c8c7c, 0xd0c2b0];
    // a rolling wall: dense cores, thinner lit edges ahead of them, layered in depth
    for (let i = 0; i < 26; i++) {
      const a = (i / 25) * 2 - 1;
      const d = 1.0 + Math.random() * 0.9;
      const p = cam.position.clone().addScaledVector(f, d).addScaledVector(r, 1.5 + Math.random() * 0.5).addScaledVector(u, a * 0.85 + (Math.random() - 0.5) * 0.2);
      const core = i % 3 !== 0;
      this.particles.emit({ pos: p, count: 1, vel: { x: -r.x * 9.5, y: -r.y * 9.5 + 0.3, z: -r.z * 9.5 }, life: [0.7, 1.0], size: core ? [0.5, 1.5] : [0.3, 1.1], sprite: ['cloud0', 'cloud1', 'cloud2', 'puff2', 'puff3'], color: core ? col : dark ? [0x5a4a40, 0x4a3c34] : [0xe8dccb, 0xd6c8b4], alpha: core ? (dark ? 0.95 : 0.88) : 0.6, drag: 3.2, rot: 6, rotSpeed: 2.4, delay: i * 0.006 });
    }
  }

  // ================================================================ per frame
  update(_dt: number, rdt: number) {
    if (!this.built) return;
    if (this.hall) {
      this.hall.update(rdt);
      return;
    }
    this.t += rdt;
    const t = this.t;
    const dt = Math.min(rdt, 0.05);
    this.gust = 0.75 + 0.5 * (noise.n2(t * 0.13, 7.3) * 0.5 + 0.5) + Math.max(0, noise.n2(t * 0.4, 2.1)) * 0.5;
    this.skyU.uTime.value = t;
    const pause = KitPause.get();
    const menu = this.menu;
    if (menu) {
      menu.enabled = !this.leaving && !pause.shown;
      if (pause.shown && this.engine.input.wasPressed('Escape')) pause.show(false);
      menu.update(dt);
      // the caption: the hovered round's line, or a message held a while
      this.msgHold = Math.max(0, this.msgHold - dt);
      const hot = menu.hot;
      if (menu.enabled) {
        if (hot >= 0 && (this.msgHold <= 0 || hot !== this.msgHot)) {
          this.msgHold = 0;
          const d = menu.page[hot];
          const c = d && (typeof d.caption === 'function' ? d.caption() : d.caption);
          menu.caption(c ?? null);
        } else if (hot < 0 && this.msgHold <= 0) menu.caption(null);
      }
      if (menu.kick) this.shake = Math.max(this.shake, menu.kick);
      if (menu.pulse >= 0.99) this.push.v += 3.2;
    }
    this.updateHero(dt);
    this.updatePinch(dt);
    this.updateLife(dt);
    if (this.garments && this.hero) {
      this.hero.root.updateMatrixWorld(true);
      this.garments.update(WIND.x * 2.4 * this.gust, WIND.z * 2.4 * this.gust, new THREE.Vector3());
    }
    this.smoke?.update(dt, true, true);
    if (this.banner) this.banner.wind.set(WIND.x * 2.8 * this.gust, 0.25, WIND.z * 2.8 * this.gust);
    this.cloth.update(dt, this.engine.realTime);
    // the cursor parts the smoke
    if (!this.leaving) {
      this.ray.setFromCamera(new THREE.Vector2(this.engine.input.ndcX, this.engine.input.ndcY), this.camera);
      this.particles.repel(this.ray.ray.origin, this.ray.ray.direction, 0.05, 0.07, 6, dt);
    }
    this.particles.update(dt, this.scene.fog as THREE.Fog);
    this.fx.update(dt);
    this.placeCamera(dt);
    this.sky.position.copy(this.camera.position);
  }

  private rate(key: string, perSec: number, dt: number) {
    const a = (this.acc[key] ?? Math.random()) + perSec * dt;
    const n = Math.floor(a);
    this.acc[key] = a - n;
    return n;
  }

  private placeCamera(dt: number) {
    const t = this.t;
    const inp = this.engine.input;
    const cam = this.camera;
    if (!this.leaving) {
      this.mouse.x = damp(this.mouse.x, clamp(inp.ndcX, -1, 1), 2.2, dt || 1);
      this.mouse.y = damp(this.mouse.y, clamp(inp.ndcY, -1, 1), 2.2, dt || 1);
    }
    // the intro: a slow push in from lower and further back
    const intro = 1 - Math.pow(1 - clamp(t / 2.8, 0, 1), 3);
    // the micro-push on each new choice (a spring on the lens)
    const n = Math.max(1, Math.ceil(dt / 0.008));
    for (let i = 0; i < n; i++) {
      this.push.v += (-this.push.x * 180 - this.push.v * 14) * (dt / n);
      this.push.x += this.push.v * (dt / n);
    }
    const breathe = Math.sin(t * 0.21) * 0.04;
    cam.position.set(CAM.x + this.mouse.x * 0.28 + Math.sin(t * 0.17) * 0.06, CAM.y + this.mouse.y * 0.12 + breathe - (1 - intro) * 0.25, CAM.z + (1 - intro) * 1.6);
    cam.up.set(0, 1, 0);
    // upright: the lens swings left onto him and tips down a little (the title rides above him, the revolver below)
    const pk = this.portrait();
    cam.lookAt(LOOK.x - pk * 1.15 + this.mouse.x * 0.08, LOOK.y - pk * 0.35 + this.mouse.y * 0.05, LOOK.z);
    cam.rotateZ(ROLL + Math.sin(t * 0.13) * 0.006);
    let fov = this.fovBase() - this.push.x * 1.2;
    // the shot's kick
    if (this.shake > 0) {
      const s = this.shake * this.shake;
      cam.rotateX((Math.random() - 0.5) * 0.012 * s);
      cam.rotateY((Math.random() - 0.5) * 0.012 * s);
      this.shake = Math.max(0, this.shake - dt * 3.2);
    }
    // the whip out of the menu: a fast swing up into the sun (or down into the dark), the lens punching in
    if (this.whip) {
      const w = this.whip;
      w.t += dt;
      const k = clamp(w.t / 0.45, 0, 1);
      const e = k * k * (3 - 2 * k);
      cam.rotateY(e * 0.55 * w.dir);
      cam.rotateX(e * 0.42 * w.dir);
      cam.rotateZ(-e * 0.25 * w.dir);
      fov -= e * (w.dark ? 6 : 16);
    }
    if (Math.abs(cam.fov - fov) > 1e-3) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  // ---------------------------------------------------------------- hero
  private updateHero(dt: number) {
    const h = this.hero;
    if (!h) return;
    const t = this.t;
    const n = h.nodes;
    const tw = (name: string, x: number, y = 0, z = 0) => {
      const node = n[name], r = this.rest[name];
      if (!node || !r) return;
      node.quaternion.copy(r).multiply(_q.setFromEuler(_e.set(x, y, z)));
    };
    // what he looks at: the hovered round, else the lens, now and then the far horizon
    const lookAt = _v.copy(this.camera.position);
    const hot = this.menu?.hot ?? -1;
    if (this.menu && hot >= 0) this.menu.worldOf(hot, lookAt);
    else if (Math.sin(t * 0.23) > 0.55) lookAt.set(-6, 2.6, -14);
    h.root.updateMatrixWorld(true);
    const local = h.root.worldToLocal(lookAt);
    const hy = (h.geo.spec.meta?.shoulderY ?? 1.18) + 0.14;
    const yaw = clamp(Math.atan2(local.x, local.z), -0.9, 0.9);
    const pitch = clamp(-Math.atan2(local.y - hy, Math.hypot(local.x, local.z)), -0.45, 0.4);
    this.head.yaw = damp(this.head.yaw, yaw, 5, dt);
    this.head.pitch = damp(this.head.pitch, pitch, 5, dt);
    tw('torso', Math.sin(t * 1.6) * 0.015, this.head.yaw * 0.15, Math.sin(t * 0.7) * 0.01);
    tw('head', this.head.pitch * 0.85 + Math.sin(t * 0.7) * 0.01, this.head.yaw * 0.75, Math.sin(t * 0.45) * 0.02);
    // the eyes lead the head
    const ey = clamp((yaw - this.head.yaw) * 0.9 + this.head.yaw * 0.25, -0.35, 0.35), ex = clamp((pitch - this.head.pitch) * 0.8, -0.25, 0.25);
    tw('eye_l', ex, ey, 0);
    tw('eye_r', ex, ey, 0);
    // the gun arm holds with a slow sway at the top; the claw breathes open and shut
    tw('arm_r', Math.sin(t * 0.9) * 0.02, 0, Math.sin(t * 0.6) * 0.015);
    tw('fore_r', Math.sin(t * 1.1 + 1) * 0.015, 0, 0);
    tw('arm_l', Math.sin(t * 0.8 + 2) * 0.025, 0, 0);
    tw('chela_l', Math.sin(t * 0.7) * 0.05, 0, 0);
    tw('chelaf_l', 0, 0, 0.22 + Math.max(0, Math.sin(t * 0.9)) * 0.22);
    // the tail: an S that sways, the stinger cocked
    for (let k = 1; k <= 5; k++) tw('tail' + k, Math.sin(t * 1.2 - k * 0.55) * 0.06, Math.sin(t * 0.8 - k * 0.4) * 0.08 * this.gust, 0);
    tw('stinger', Math.sin(t * 1.5) * 0.08, 0, 0);
    tw('hat', 0, 0, Math.sin(t * 5.3) * 0.008 * this.gust);
    // smoke curling off the hot barrel
    const muz = this.gun?.sockets['muzzle'];
    if (muz && this.rate('barrel', 4, dt)) this.fx.barrelSmoke(muz.getWorldPosition(new THREE.Vector3()), { x: WIND.x * 0.25 * this.gust, y: 0, z: WIND.z * 0.25 }, 0.8);
  }

  private updatePinch(dt: number) {
    const p = this.pinch;
    if (!p) return;
    const t = this.t;
    const S = this.pinchS;
    const perchW = this.perch.getWorldPosition(new THREE.Vector3());
    p.root.position.copy(perchW);
    // it watches the hovered round (or the lens) and jumps when a round goes off
    const hot = this.menu?.hot ?? -1;
    const tgt = this.menu && hot >= 0 ? this.menu.worldOf(hot) : this.camera.position;
    S.yaw = damp(S.yaw, Math.atan2(tgt.x - perchW.x, tgt.z - perchW.z), 5, dt);
    p.root.rotation.set(0, S.yaw, 0);
    let open = 0.12 + Math.max(0, Math.sin(t * 2.6)) * 0.12, lunge = 0;
    if (S.snap > 0) {
      const k = 1 - S.snap / 0.45;
      open = k < 0.4 ? 0.7 : 0;
      lunge = Math.sin(Math.min(1, k * 1.6) * Math.PI);
      S.snap -= dt;
      if (S.snap <= 0) p.setExpression('neutral');
    }
    if (t > S.next) {
      S.twitch = 1;
      S.next = t + 1.5 + Math.random() * 3;
    }
    S.twitch = Math.max(0, S.twitch - dt * 3.2);
    const tw = Math.sin(S.twitch * 14) * S.twitch;
    const n = p.nodes;
    if (n['body']) n['body'].rotation.x = lunge * 0.3 + Math.sin(t * 1.7) * 0.02;
    for (let k = 1; k <= 5; k++) if (n['tail' + k]) n['tail' + k].rotation.set(-0.32 - Math.sin(t * 1.9 + k * 0.6) * 0.05 - tw * 0.18 * (k / 5) - lunge * 0.12, Math.sin(t * 1.3 + k) * 0.06, 0);
    if (n['stinger']) n['stinger'].rotation.x = -0.2 - tw * 0.4;
    if (n['pincer_l']) n['pincer_l'].rotation.y = -open;
    if (n['pincer_r']) n['pincer_r'].rotation.y = open;
    if (n['arm_l']) n['arm_l'].rotation.set(-lunge * 0.3, Math.sin(t * 1.1) * 0.06, 0);
    if (n['arm_r']) n['arm_r'].rotation.set(-lunge * 0.3, -Math.sin(t * 1.1 + 1) * 0.06, 0);
    for (let k = 1; k <= 4; k++) {
      const g = Math.sin(t * 3 + k * 1.3) * 0.04;
      if (n['leg_l' + k]) n['leg_l' + k].rotation.z = 0.25 + g;
      if (n['leg_r' + k]) n['leg_r' + k].rotation.z = -0.25 - g;
    }
  }

  // ---------------------------------------------------------------- the air: smoke banks, dust in the light, embers, sand off the steps
  private updateLife(dt: number) {
    const P = this.particles;
    const g = this.gust;
    const wx = WIND.x * g, wz = WIND.z * g;
    // gun smoke hanging in banks between the lens and the stair, drifting across the sun
    for (let i = this.rate('bank', 0.7, dt); i > 0; i--)
      P.emit({ pos: { x: 4.5 + Math.random() * 2, y: 0.6 + Math.random() * 3, z: -3.5 + Math.random() * 4.5 }, count: 1, vel: { x: wx * 0.55, y: 0.05, z: wz * 0.3 }, spread: 0.1, life: [8, 11], size: [1.1, 2.6], sprite: ['cloud0', 'cloud1', 'cloud2', 'puff3'], color: SMOKE, alpha: 0.04 + Math.random() * 0.03, drag: 0.05, rot: 6, rotSpeed: 0.08, fadeIn: 1.6 });
    // low haze rolling over the foot of the stair
    for (let i = this.rate('haze', 0.7, dt); i > 0; i--)
      P.emit({ pos: { x: 3.5 + Math.random() * 2, y: 0.15 + Math.random() * 0.3, z: 2 + Math.random() * 3 }, count: 1, vel: { x: wx * 0.7, y: 0.02, z: 0 }, spread: 0.1, life: [7, 9], size: [1.4, 3.2], sprite: ['cloud0', 'cloud1'], color: [0xe8c89c, 0xdcb88a], alpha: 0.05, drag: 0.05, rot: 6, rotSpeed: 0.05, fadeIn: 1.5 });
    // dust motes turning in the sun shafts round him
    for (let i = this.rate('mote', 9, dt); i > 0; i--)
      P.emit({ pos: { x: -2.5 + Math.random() * 5, y: 1.2 + Math.random() * 3, z: -1.5 + Math.random() * 4 }, count: 1, vel: { x: wx * 0.15, y: 0.02, z: 0 }, spread: 0.06, life: [2.5, 4.5], size: [0.012, 0.008], sprite: ['dot2', 'glow8'], color: [0xfff0c0, 0xffd890], alpha: 0.75, additive: true, drag: 0.3, fadeIn: 0.8 });
    // embers on the wind
    for (let i = this.rate('ember', 1.4, dt); i > 0; i--)
      P.emit({ pos: { x: 3.5 + Math.random() * 1.5, y: 0.6 + Math.random() * 2.5, z: -0.5 + Math.random() * 4 }, count: 1, vel: { x: wx * 1.1, y: 0.25, z: wz }, spread: 0.25, life: [3, 4.5], size: [0.016, 0.006], sprite: ['dot3', 'spark'], color: [0xffa040, 0xff7020, 0xffd070], additive: true, drag: 0.2, gravity: -0.05 });
    // sand streaming off the landing's lip and the top steps
    const M = this.M;
    for (let i = this.rate('sand', 14, dt); i > 0; i--) {
      const k = Math.floor(Math.random() * 3);
      P.emit({ pos: { x: -1.5 + Math.random() * 3, y: M.LAND_Y - M.STEP_R * k + 0.02, z: M.LAND_Z + M.STEP_T * k - 0.02 }, count: 1, vel: { x: wx * 0.7, y: 0.1, z: 0.25 }, spread: 0.15, life: [0.8, 1.4], size: [0.012, 0.008], sprite: ['grain0', 'grain1', 'grain2', 'grain3'], color: [0xf0d29a, 0xe0b06e, 0xc89858], gravity: 2.5, drag: 0.6 });
    }
    // a gust lifts a sheet of sand off the foot of the stair now and then
    for (let i = this.rate('gust', 0.5 * g, dt); i > 0; i--)
      P.emit({ pos: { x: 2.4 + Math.random(), y: 0.3, z: 2.5 + Math.random() * 2 }, count: 6, vel: { x: wx * 1.4, y: 0.3, z: 0 }, spread: 0.4, life: [1.2, 2.0], size: [0.1, 0.45], sprite: ['puff0', 'puff1'], color: [0xe8c890, 0xd8b07a], alpha: 0.2, drag: 0.8, rot: 6, rotSpeed: 1 });
  }

  exit() {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
    this.hall?.dispose();
    this.hall = null;
    KitPause.get().show(false);
    this.menu?.dispose();
    this.menu = null;
    this.smoke?.dispose();
    this.garments?.dispose();
    if (this.atmoSaved) {
      const a = this.atmoSaved;
      if (ATMO.scene === this.scene) ATMO.scene = a.scene;
      ATMO.sunDir.copy(a.sun);
      ATMO.sunColor.copy(a.col);
      ATMO.shafts = a.shafts;
    }
    this.wind?.stop(0.5);
    document.body.style.cursor = 'default';
    const post: any = this.engine.post;
    if (this.postSaved.bloom !== undefined && post?.bloom) post.bloom.strength = this.postSaved.bloom;
    if (this.postSaved.vignette !== undefined && post?.u?.uVignette) post.u.uVignette.value = this.postSaved.vignette;
    if (this.postSaved.contrast !== undefined && post?.u?.uContrast) post.u.uContrast.value = this.postSaved.contrast;
    if (this.postSaved.sat !== undefined && post?.u?.uSaturation) post.u.uSaturation.value = this.postSaved.sat;
    this.built = false;
  }
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();

function isUnder(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}
