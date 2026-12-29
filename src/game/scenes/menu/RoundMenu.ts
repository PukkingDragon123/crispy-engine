// The main menu's revolver: a big engraved, fluted cylinder at the right edge of the frame with its rounds fanned
// out of it like the rays of the sun; every choice is lettered in inlaid Alagard on a long brass case (models from
// tools/blender/menu_set.py, read through MenuSet). The whole rig rides on the camera, so it stays framed while
// the world drifts behind it.
//
// Hover: the round slides out of the fan, a glint runs down the brass, its letters heat to an ember glow, a crimson
// ink slash sweeps out behind it, the cylinder clicks round one chamber on a spring and a puff of smoke rises off
// the case mouth. Click: the hammer falls, the round goes off (a flash, a slug streaking out of the frame, a burst
// of smoke, the spent case kicked out tumbling on gravity) and the host does the rest (a camera whip and a smoke
// wipe out of the menu, or a fresh round sliding back in). Locked rounds wear a chain and a padlock and misfire.
// Mouse, touch (a tap is a click), keyboard (up / down, Enter, Esc) and a gamepad (d-pad or stick, A, B) all work.
import * as THREE from 'three';
import type { Engine } from '../../../engine/Engine';
import type { Particles } from '../../fx/Particles';
import type { Fx } from '../../fx/Fx';
import { mergeKit, disposeMerged, patchGlint, type GlintU, type InkStyle, type KitText, type UiKit, type KitLogo } from '../../ui/kit/UiKit';
import type { MenuSet } from './MenuSet';
import type { Logo3D } from '../../ui/Logo3D';
import { clamp, damp } from '../../../engine/math/rand';

export type Tip = 'lead' | 'copper' | 'lapis' | 'nickel' | 'spent';

export interface RoundDef {
  id: string;
  label: string;
  tip: Tip;
  /** chained shut: it misfires */
  locked?: boolean;
  /** the line under the menu while it is hovered */
  caption?: string | (() => string);
}

export interface RoundHost {
  engine: Engine;
  camera: THREE.PerspectiveCamera;
  particles: Particles;
  fx: Fx;
  kit: UiKit;
  set: MenuSet;
  /** the vertical field of view the menu is laid out for (the camera's own fov punches round it) */
  fov: number;
  /** a round was chosen (click, tap, Enter, A): the host answers with shoot() or misfire() */
  pick(def: RoundDef, i: number): void;
  /** Esc, Backspace or B */
  back(): void;
}

// ---------------------------------------------------------------- layout (menu units: 1 = the frame's height)
/** the menu's distance from the lens (metres) */
const DIST = 2.2;
/** cartridge length scale (menu units per model metre) and its radial fattening */
const PS = 0.9;
const RS = 1.28;
/** the case heads' radius from the hub centre */
const R0 = 0.27;
const STEP = THREE.MathUtils.degToRad(20);
/** the cylinder's scale and its 3/4 turn toward the lens */
const HUB_S = 0.9;
const HUB_TILT = new THREE.Euler(-0.22, 0.5, 0, 'YXZ');
/** the label's cap height, at most */
const CAP = 0.037;
/** the engraving's lit lower wall: how far the bright brass shows under each letter (menu units) */
const BEVEL = new THREE.Vector2(-0.0007, -0.0031);
const GRAV = 4.2;

interface Lock {
  group: THREE.Group;
  chain: THREE.Object3D;
  body: THREE.Object3D;
  shackle: THREE.Object3D;
}

interface Round {
  def: RoundDef;
  i: number;
  phi: number;
  slot: THREE.Group;
  body: THREE.Group;
  bullet: THREE.Object3D | null;
  labelGroup: THREE.Group;
  label: THREE.Group | null;
  labelMat: THREE.MeshStandardMaterial;
  mat: THREE.MeshStandardMaterial;
  glint: GlintU;
  glintT: number;
  slash: THREE.Object3D;
  slashK: number;
  lock: Lock | null;
  hover: number;
  punch: number;
  rattle: number;
  out: number;
  outTo: number;
  delay: number;
  /** seconds until a fired round slides back in (-1: none due) */
  reload: number;
  dim: number;
}

interface Bit {
  o: THREE.Object3D;
  v: THREE.Vector3;
  w: THREE.Vector3;
  t: number;
  life: number;
  shrink: boolean;
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane();
const _n = new THREE.Vector3();

function useMat(o: THREE.Object3D, m: THREE.Material) {
  o.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = m;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  });
}

const springTo = (s: { x: number; v: number }, to: number, k: number, d: number, dt: number) => {
  // semi-implicit, sub-stepped: stiff springs stay stable at a 50 ms frame
  const n = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += ((to - s.x) * k - s.v * d) * h;
    s.x += s.v * h;
  }
};

/** letters the kit has (anything else is dropped or swapped for its nearest) */
export function kitSafe(s: string) {
  return s
    .replace(/[·•—–]/g, '-')
    .replace(/×/g, 'x')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^A-Za-z0-9 .,:;'!?\-+%/&()#"]/g, '');
}

export class RoundMenu {
  /** rides on the camera */
  readonly root = new THREE.Group();
  private fan = new THREE.Group();
  private hub = new THREE.Group();
  private cyl = new THREE.Group();
  private hammer = new THREE.Group();
  private rounds: Round[] = [];
  private bits: Bit[] = [];
  private baseMat: THREE.MeshStandardMaterial;
  private slashMat: THREE.MeshStandardMaterial;
  /** the engraving's bevel: polished brass catching the light under each cut letter */
  private bevelMat: THREE.MeshStandardMaterial;
  private key = new THREE.PointLight(0xffd6a0, 2.4, 4.5, 2);
  private rim = new THREE.PointLight(0xff9a5a, 1.4, 4.5, 2);
  // springs
  private spin = { x: 0, v: 0 };
  private spinTo = 0;
  private turn = { x: 0, v: 0 };
  private hammerS = { x: 0, v: 0 };
  private hammerTo = 0;
  private recoil = { x: 0, v: 0 };
  private recock = -1;
  // input
  private sel = -1;
  private kb = false;
  private lastNdc = new THREE.Vector2(9, 9);
  private pad = { prev: [] as boolean[], dir: 0, rep: 0 };
  // caption
  private cap: KitText | null = null;
  private capGroup = new THREE.Group();
  private capBack: THREE.Object3D;
  private capText = '';
  private capK = 0;
  private capTo = 0;
  private capW = 1;
  // the logo
  logo: KitLogo | null = null;
  /** the live title (dust cloud and rising sun): it takes over from the kit's logo when it loads */
  logo3d: Logo3D | null = null;
  private logoGroup = new THREE.Group();
  /** the logo's size on its stroke (menu units, before the layout's scale) */
  private logoSize = new THREE.Vector2(0.6, 0.16);
  private logoSlash: THREE.Object3D | null = null;
  private logoT = -1;
  private t = 0;
  /** layout scale (narrow screens shrink the fan) and the frame's width in menu units */
  private k = 1;
  private W = 16 / 9;
  /** metres per menu unit */
  private Hm = 1;
  /** input is taken (false while a panel, the hall or a transition owns the screen) */
  enabled = true;
  /** the hovered or selected round (-1: none) */
  get hot() {
    return this.sel;
  }
  /** a pulse each time the selection moves (the host pushes the camera in on it) */
  pulse = 0;
  /** recoil this frame (the host shakes the camera) */
  kick = 0;

  constructor(private h: RoundHost) {
    const set = h.set;
    this.baseMat = (set.kitMaterial() ?? new THREE.MeshStandardMaterial({ color: 0xc8962e, metalness: 1, roughness: 0.3 })).clone();
    this.baseMat.envMap = h.kit.env;
    this.baseMat.envMapIntensity = 1.35;
    this.slashMat = this.baseMat.clone();
    this.slashMat.envMapIntensity = 0.25;
    this.slashMat.emissive.setHex(0x3a0606);
    this.slashMat.emissiveIntensity = 1;
    this.bevelMat = new THREE.MeshStandardMaterial({ color: 0xffe2a0, metalness: 1, roughness: 0.16, envMap: h.kit.env, envMapIntensity: 1.7, emissive: 0x5a3c12 });
    this.root.add(this.fan, this.capGroup, this.logoGroup);
    // the hub: the cylinder turning in its frame, the hammer cocked behind it
    const M = set.meta;
    this.hub.scale.setScalar(HUB_S);
    this.hub.rotation.copy(HUB_TILT);
    this.hub.position.set(0, 0, 0.08);
    this.fan.add(this.hub);
    const cyl = set.part('ms_cyl');
    useMat(cyl, this.baseMat);
    this.cyl.add(cyl);
    const frame = set.part('ms_frame');
    useMat(frame, this.baseMat);
    const ham = set.part('ms_hammer');
    useMat(ham, this.baseMat);
    this.hammer.position.set(...M.PIVOT);
    this.hammer.add(ham);
    this.hub.add(this.cyl, frame, this.hammer);
    // a warm key on the brass from above left, a hot rim from the sun side
    this.key.position.set(-0.6, 0.55, 0.9);
    this.rim.position.set(0.2, -0.3, -0.6);
    this.fan.add(this.key, this.rim);
    // the caption rides on an ink brush stroke
    this.capBack = set.part('ms_slash');
    useMat(this.capBack, this.slashMat);
    this.capGroup.add(this.capBack);
    this.capGroup.visible = false;
    this.layout();
  }

  // ================================================================ layout
  layout() {
    const cam = this.h.camera;
    const hh = Math.tan(THREE.MathUtils.degToRad(this.h.fov / 2)) * DIST;
    this.Hm = hh * 2;
    this.W = cam.aspect;
    // narrow frames shrink the fan; small ones (a phone held flat) grow it a little so the words still read
    this.k = clamp(cam.aspect / (16 / 9), 0.6, 1.05) * (this.h.engine.height < 500 ? 1.1 : 1);
    // a phone held upright (0 landscape .. 1): the revolver shrinks and drops low, the title centres over the hero
    const P = clamp((1.25 - this.W) / 0.75, 0, 1);
    this.k *= 1 - 0.17 * P;
    const k = this.k, W = this.W;
    this.root.position.set(0, 0, -DIST);
    this.root.scale.setScalar(this.Hm);
    this.root.rotation.set(0, 0, -0.03);
    // the fan's hub just inside the right edge; its plane turned a little so the tips recede
    this.fan.position.set(W / 2 - 0.035 * k, -0.01 - 0.21 * P, 0);
    this.fan.scale.setScalar(k);
    this.fan.rotation.set(0, -0.16, 0);
    // the caption: bottom left, on its stroke
    this.capW = Math.min(1.05, W / 2 + 0.25 - 0.3 * k);
    this.capGroup.position.set(-W / 2 + 0.05, -0.425, 0.02);
    // the logo: top left, tilted, the whole of it inside the frame with a margin
    const lg = this.logoGroup;
    const ls = Math.min(1, k * 1.1, (W - 0.07) / Math.max(0.01, this.logoSize.x));
    const lw = this.logoSize.x * ls, lh = this.logoSize.y * ls;
    lg.position.set((-W / 2 + 0.07 + lw / 2) * (1 - P), 0.5 - 0.055 - lh / 2 - lw * 0.035 - 0.03 * P, 0);
    lg.rotation.set(0.04, 0.1, 0.05);
    lg.scale.setScalar(ls);
  }

  // ================================================================ the logo
  /** the kit's carved, gilded logo slammed onto a crimson ink stroke (top left) */
  setLogo(logo: KitLogo) {
    this.logo = logo;
    const lw = 0.6;
    // sized and centred on its own bounds, flourishes and all (it has no parent yet: its bounds are in the holder's frame)
    logo.group.removeFromParent();
    logo.group.scale.setScalar(1);
    logo.group.updateMatrixWorld(true);
    const bw = new THREE.Box3().setFromObject(logo.group).getSize(new THREE.Vector3()).x || logo.width;
    logo.group.scale.setScalar(lw / bw);
    logo.group.updateMatrixWorld(true);
    const lb = new THREE.Box3().setFromObject(logo.group);
    const c = lb.getCenter(new THREE.Vector3());
    this.logoSize.set(lw, Math.max(0.08, lb.max.y - lb.min.y) + 0.03);
    const holder = new THREE.Group();
    holder.add(logo.group);
    logo.group.position.set(-c.x, -c.y, 0.03);
    logo.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = (o as THREE.Mesh).receiveShadow = false;
    });
    const sl = this.h.set.part('ms_slash');
    useMat(sl, this.slashMat);
    sl.position.set(-lw * 0.66, -0.03, -0.02);
    sl.userData.len = lw * 1.32;
    sl.rotation.z = 0.05;
    sl.scale.set(0.001, 2.2, 1);
    this.logoSlash = sl;
    holder.add(sl);
    holder.visible = false;
    this.logoGroup.add(holder);
    this.logoT = 0;
    this.layout();
  }

  /** the live title: "dust" billowing in out of cloud, "UP" rising in gold with its sun (top left, the same frame) */
  setLogo3D(logo: Logo3D) {
    this.logo3d = logo;
    // sized by its letters' scale (logo units to menu units), so a narrower or wider word keeps the same type size
    const s = 0.064;
    const lw = logo.size.x * s;
    logo.group.scale.setScalar(s);
    this.logoSize.set(lw, logo.size.y * s);
    this.logoGroup.add(logo.group);
    logo.intro(0.4);
    this.layout();
  }

  // ================================================================ pages
  /** load a page of rounds: the old ones (if any) slide back into the cylinder while it spins, the new ones fan out */
  setPage(defs: RoundDef[], sel = -1, delay = 0) {
    const old = this.rounds;
    for (const r of old) {
      r.outTo = 0;
      r.delay = 0;
      r.reload = -1;
    }
    const n = defs.length;
    const fresh = defs.map((d, i) => this.makeRound(d, i, n));
    fresh.forEach((r, i) => {
      r.out = 0;
      r.outTo = 1;
      r.delay = delay + (old.length ? 0.22 : 0) + i * 0.065;
    });
    this.retiring.push(...old);
    this.rounds = fresh;
    this.sel = sel;
    this.kb = sel >= 0;
    this.spinTo += Math.PI * (2 / 3) * (old.length ? 1 : 2);
    if (old.length) this.h.engine.audio.play('rev_spin', { volume: 0.55 });
  }
  private retiring: Round[] = [];
  private wipes: { g: THREE.Group; sl: THREE.Object3D; t: number; len: number; mat: THREE.Material; rev: { value: number } }[] = [];

  get page() {
    return this.rounds.map((r) => r.def);
  }

  private makeRound(def: RoundDef, i: number, n: number): Round {
    const set = this.h.set;
    const M = set.meta;
    const phi = (i - (n - 1) / 2) * STEP;
    const slot = new THREE.Group();
    slot.position.z = 0.012 * (n - i);
    this.fan.add(slot);
    const body = new THREE.Group();
    slot.add(body);
    const mat = this.baseMat.clone();
    const glint = patchGlint(mat, {
      uGlintM: { value: new THREE.Matrix4() },
      uGlint: { value: new THREE.Vector4(-99, 0.035, 0.85, 0.2) },
      uGlintCol: { value: new THREE.Color(1.0, 0.9, 0.7) },
    });
    const cs = set.part('ms_case');
    useMat(cs, mat);
    body.add(cs);
    let bullet: THREE.Object3D | null = null;
    if (def.tip !== 'spent') {
      bullet = set.part('ms_bul_' + def.tip);
      useMat(bullet, mat);
      bullet.position.x = M.CL;
      body.add(bullet);
    }
    const labelGroup = new THREE.Group();
    slot.add(labelGroup);
    const labelMat = (this.h.kit.inkMaterial('ink') as THREE.MeshStandardMaterial).clone();
    labelMat.emissive.setHex(0xff5a1a);
    labelMat.emissiveIntensity = 0;
    const slash = set.part('ms_slash');
    useMat(slash, this.slashMat);
    slash.position.set(R0 - 0.1, 0, -0.06);
    slash.rotation.z = 0.05;
    slash.scale.set(0.001, 1.75, 1);
    slash.visible = false;
    slot.add(slash);
    const r: Round = {
      def, i, phi, slot, body, bullet, labelGroup, label: null, labelMat, mat, glint, glintT: -1, slash, slashK: 0, lock: null,
      hover: 0, punch: 0, rattle: 0, out: 0, outTo: 1, delay: 0, reload: -1, dim: 1,
    };
    this.letter(r, def.label);
    if (def.locked) r.lock = this.makeLock(r);
    this.place(r, 0);
    return r;
  }

  /** the inlaid letters, bent round the case */
  private letter(r: Round, text: string) {
    const M = this.h.set.meta;
    if (r.label) {
      disposeMerged(r.label);
      r.label = null;
    }
    const str = kitSafe(text.toUpperCase());
    const band = (M.LABEL[1] - M.LABEL[0]) * PS - 0.02;
    const R = M.R_B0 * PS * RS;
    let size = Math.min(CAP, R * 0.92);
    const make = (sz: number) => this.h.kit.text(str, { size: sz, style: 'ink', align: 'center', depth: 0.3 });
    let kt = make(size);
    if (kt.width > band) {
      size *= band / kt.width;
      kt.dispose();
      kt = make(size);
    }
    // cut letters: the dark ink filling each cut, and under it the cut's lower wall, polished brass catching the
    // light (the same letters, a hair lower and left), so every word reads as engraved even small and in shade
    const fill = mergeKit(kt.group);
    const wall = mergeKit(kt.group);
    kt.dispose();
    const bend = (g: THREE.Group, mat: THREE.Material, lift: number, off: THREE.Vector2 | null) =>
      g.traverse((c) => {
        const mesh = c as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = mat;
        mesh.castShadow = mesh.receiveShadow = false;
        const geo = mesh.geometry;
        geo.computeBoundingBox();
        const z0 = geo.boundingBox!.min.z;
        const P = geo.getAttribute('position') as THREE.BufferAttribute;
        const N = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
        for (let i = 0; i < P.count; i++) {
          const y = P.getY(i) + (off?.y ?? 0), z = (P.getZ(i) - z0) * 0.5 + lift;
          const a = y / R, rr = R + z;
          P.setXYZ(i, P.getX(i) + (off?.x ?? 0), rr * Math.sin(a), rr * Math.cos(a));
          if (N) {
            const ny = N.getY(i), nz = N.getZ(i), ca = Math.cos(a), sa = Math.sin(a);
            N.setXYZ(i, N.getX(i), ny * ca + nz * sa, -ny * sa + nz * ca);
          }
        }
        P.needsUpdate = true;
        if (N) N.needsUpdate = true;
        geo.computeBoundingSphere();
      });
    bend(fill, r.labelMat, 0.0009, null);
    bend(wall, this.bevelMat, 0.0002, BEVEL.clone().multiplyScalar(size / CAP));
    const g = new THREE.Group();
    g.add(wall, fill);
    // reads left to right: turned end for end in the slot (the round points out from the hub)
    g.rotation.z = Math.PI;
    r.labelGroup.add(g);
    r.label = g;
  }

  /** re-letter a round (the HEAT round's tier) with a punch */
  relabel(id: string, label: string) {
    const r = this.rounds.find((q) => q.def.id === id);
    if (!r) return;
    r.def.label = label;
    this.letter(r, label);
    r.punch = 1;
  }

  /** chains wound round the case, a padlock hanging off them */
  private makeLock(r: Round): Lock {
    const set = this.h.set;
    const chain = set.part('ms_chain');
    useMat(chain, r.mat);
    r.body.add(chain);
    const group = new THREE.Group();
    const body = set.part('ms_lock');
    const shackle = set.part('ms_shackle');
    useMat(body, r.mat);
    useMat(shackle, r.mat);
    group.add(body, shackle);
    group.scale.setScalar(PS * 1.25);
    r.slot.add(group);
    return { group, chain, body, shackle };
  }

  // ================================================================ actions
  /** the round goes off: hammer, flash, the slug out of frame, smoke, the spent case kicked out; `reload` brings a
   *  fresh one back in a beat later */
  shoot(i: number, o: { reload?: boolean; big?: boolean } = {}) {
    const r = this.rounds[i];
    if (!r || r.out < 0.5) return;
    const eng = this.h.engine;
    const M = this.h.set.meta;
    this.hammerTo = 0.78;
    this.recock = 0.42;
    eng.audio.play('rev_shot', { volume: o.big ? 0.9 : 0.7, pitch: o.big ? 0.92 : 1.05 });
    eng.audio.play('rev_hammer', { volume: 0.4, pitch: 0.9 });
    // where the round's mouth is, and which way it points
    r.slot.updateMatrixWorld(true);
    const mouth = r.body.localToWorld(new THREE.Vector3(M.CL, 0, 0));
    const ahead = r.body.localToWorld(new THREE.Vector3(M.CL + 1, 0, 0)).sub(mouth).normalize();
    this.flash(mouth, ahead, o.big ? 1.35 : 1);
    // the slug leaves the frame
    if (r.bullet) {
      const b = r.bullet.clone();
      r.body.add(b);
      b.position.copy(r.bullet.position);
      this.fan.attach(b);
      const dir = new THREE.Vector3(Math.cos(r.slot.rotation.z), Math.sin(r.slot.rotation.z), 0);
      this.bits.push({ o: b, v: dir.multiplyScalar(11), w: new THREE.Vector3(0, 0, 0), t: 0, life: 0.18, shrink: false });
      const far = mouth.clone().addScaledVector(ahead, 9);
      this.h.fx.tracer(mouth.clone().addScaledVector(ahead, 0.08), far, 0xfff0c0, 90);
    }
    // the spent case (with its letters) kicked out of the fan, tumbling about its middle
    const shell = new THREE.Group();
    const half = (M.CL / 2) * r.body.scale.x;
    shell.position.set(r.body.position.x + half, 0, 0);
    const cs = r.body.children[0].clone();
    cs.scale.copy(r.body.scale);
    cs.position.x = -half;
    shell.add(cs);
    if (r.label) {
      const lh = new THREE.Group();
      lh.position.x = r.labelGroup.position.x - r.body.position.x - half;
      lh.scale.copy(r.labelGroup.scale);
      lh.add(r.label.clone());
      shell.add(lh);
    }
    r.slot.add(shell);
    this.fan.attach(shell);
    const out = new THREE.Vector3(Math.cos(r.slot.rotation.z), Math.sin(r.slot.rotation.z), 0);
    this.bits.push({
      o: shell,
      v: new THREE.Vector3(-out.x * 0.7 + (Math.random() - 0.5) * 0.3, 1.25 + Math.random() * 0.3, 0.9),
      w: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 5)),
      t: 0,
      life: 1.3,
      shrink: false,
    });
    eng.audio.play('shell_casing', { volume: 0.4, delay: 0.5 });
    r.lock?.group.removeFromParent();
    r.out = 0;
    r.outTo = 0;
    r.hover = 0;
    r.slashK = 0;
    r.reload = o.reload ? 0.55 : -1;
    this.recoil.v -= 5.5;
    this.turn.v += (Math.random() < 0.5 ? -1 : 1) * 1.6;
    this.kick = o.big ? 1 : 0.6;
  }

  /** a dead click: the hammer falls on a chained round, which rattles in its chains */
  misfire(i: number) {
    const r = this.rounds[i];
    if (!r) return;
    const eng = this.h.engine;
    this.hammerTo = 0.78;
    this.recock = 0.3;
    eng.audio.play('rev_dry', { volume: 0.7 });
    eng.audio.play('skeleton_rattle', { volume: 0.35, pitch: 1.5 });
    r.rattle = 1;
    this.recoil.v -= 1.2;
  }

  /** a locked round's padlock springs and its chains drop away (the first ride is over) */
  unlock(id: string, then?: () => void) {
    const r = this.rounds.find((q) => q.def.id === id);
    if (!r || !r.lock) return false;
    const L = r.lock;
    const eng = this.h.engine;
    r.rattle = 1.4;
    eng.audio.play('skeleton_rattle', { volume: 0.45, pitch: 1.3 });
    eng.tweens.after(0.6, () => {
      eng.audio.play('chest_unlock', { volume: 0.8 });
      L.shackle.rotation.y = 0.9;
      L.shackle.position.y += 0.012;
      const wp = L.body.getWorldPosition(new THREE.Vector3());
      this.h.particles.emit({ pos: wp, count: 22, spread: 0.9, up: 0.6, life: [0.35, 0.8], size: [0.03, 0.006], sprite: 'star4', color: [0xfff0a6, 0xffc24a, 0xffffff], additive: true, gravity: 1.5, drag: 1.4 });
    }, true);
    eng.tweens.after(0.85, () => {
      for (const o of [L.group, L.chain]) {
        this.fan.attach(o);
        this.bits.push({ o, v: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.3, 0.6), w: new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6), t: 0, life: 1.4, shrink: false });
      }
      r.lock = null;
      r.def.locked = false;
      r.punch = 1;
      eng.audio.play('loot_reveal', { volume: 0.6 });
      const wp = r.labelGroup.getWorldPosition(new THREE.Vector3());
      this.h.particles.emit({ pos: wp, count: 26, spread: 1.0, up: 0.5, life: [0.5, 1.1], size: [0.04, 0.008], sprite: ['star4', 'dot2'], color: [0xffe08a, 0xffffff], additive: true, drag: 1.6 });
      then?.();
    }, true);
    return true;
  }

  /** the way out: three dry-brush strokes of ink dragged across the frame, right to left, each drawn on from its
   *  loaded head to its split tail, gun smoke boiling off the heads (a beat ahead of the host's fade) */
  wipe(dark: boolean) {
    const W = this.W;
    const src = this.h.set.part('ms_wipe');
    let map: THREE.Texture | null = null;
    src.traverse((c) => {
      const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!map && m?.map) map = m.map;
    });
    const tints = dark ? [0x3a2418, 0x241612, 0x3a2418] : [0xb01c16, 0x40241a, 0x8a1410];
    for (let i = 0; i < 3; i++) {
      const rev = { value: 0 };
      const mat = new THREE.MeshBasicMaterial({ map, color: tints[i], alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uReveal = rev;
        sh.fragmentShader = 'uniform float uReveal;\n' + sh.fragmentShader.replace(
          '#include <map_fragment>',
          // the stroke is drawn on as the brush travels: its head rounded, the middle of the bristles leading
          '#include <map_fragment>\n  { float a = abs(vMapUv.y * 2.0 - 1.0); if (vMapUv.x > uReveal - 0.05 * a * a) discard; }'
        );
      };
      mat.customProgramCacheKey = () => 'menu-wipe';
      const sl = i === 0 ? src : this.h.set.part('ms_wipe');
      useMat(sl, mat);
      sl.scale.set(W + 1.3, 2.3 - i * 0.25, 1);
      const g = new THREE.Group();
      g.add(sl);
      g.position.set(W / 2 + 0.2, -0.8 + i * 0.5, 0.16 + i * 0.012);
      g.rotation.z = Math.PI - 0.33 + (i - 1) * 0.06;
      g.visible = false;
      this.root.add(g);
      this.wipes.push({ g, sl, t: -0.04 - i * 0.05, len: W + 1.3, mat, rev });
    }
  }

  /** the round's world position (the middle of its letters) */
  worldOf(i: number, out = new THREE.Vector3()) {
    const r = this.rounds[i];
    return r ? r.labelGroup.getWorldPosition(out) : this.fan.getWorldPosition(out);
  }

  /** the hub's world position */
  hubWorld(out = new THREE.Vector3()) {
    return this.hub.getWorldPosition(out);
  }

  // ================================================================ caption
  caption(text: string | null) {
    const s = text ? kitSafe(text) : '';
    if (s === this.capText) return;
    this.capText = s;
    this.cap?.dispose();
    this.cap = null;
    if (!s) {
      this.capTo = 0;
      return;
    }
    const kit = this.h.kit;
    let size = 0.03;
    let t = kit.text(s, { size, style: 'cream', align: 'left', outline: true, depth: 0.6 });
    const max = this.capW;
    if (t.width > max) {
      size = Math.max(0.019, (size * max) / t.width);
      t.dispose();
      t = kit.text(s, { size, style: 'cream', align: 'left', outline: true, depth: 0.6 });
    }
    t.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = (o as THREE.Mesh).receiveShadow = false;
    });
    t.group.position.set(0.012, 0, 0.012);
    this.capGroup.add(t.group);
    this.cap = t;
    // the stroke under it runs a little past the words
    const w = Math.min(max, t.width) + 0.07;
    this.capBack.position.set(-0.035, -0.002, -0.01);
    this.capBack.userData.len = w;
    this.capBack.userData.th = (size / 0.03) * 0.42;
    this.capK = 0;
    this.capTo = 1;
    this.capGroup.visible = true;
  }

  // ================================================================ per frame
  update(dt: number) {
    this.t += dt;
    const eng = this.h.engine;
    const inp = eng.input;
    this.pulse = Math.max(0, this.pulse - dt * 3);
    this.kick = 0;
    // ---- input
    const n = this.rounds.length;
    let fire = false, back = false;
    if (this.enabled && n) {
      const pad = this.readPad(dt);
      const up = inp.wasPressed('ArrowUp') || inp.wasPressed('KeyW') || pad.up;
      const down = inp.wasPressed('ArrowDown') || inp.wasPressed('KeyS') || pad.down;
      if (up || down) {
        this.kb = true;
        const from = this.sel < 0 ? (up ? n : -1) : this.sel;
        this.select(clamp(from + (down ? 1 : -1), 0, n - 1));
      }
      if (inp.ndcX !== this.lastNdc.x || inp.ndcY !== this.lastNdc.y) {
        this.kb = false;
        this.lastNdc.set(inp.ndcX, inp.ndcY);
      }
      if (!this.kb) this.select(this.pickAt(inp.ndcX, inp.ndcY));
      if (inp.wasPressed('Mouse0')) {
        // a tap lands where the finger was: hover is read from there the same frame
        this.kb = false;
        this.select(this.pickAt(inp.ndcX, inp.ndcY));
        if (this.sel >= 0) fire = true;
      }
      if (this.kb && this.sel >= 0 && (inp.wasPressed('Enter') || inp.wasPressed('Space') || inp.wasPressed('NumpadEnter') || pad.ok)) fire = true;
      if (inp.wasPressed('Escape') || inp.wasPressed('Backspace') || pad.back) back = true;
      document.body.style.cursor = this.sel >= 0 && !this.kb ? 'pointer' : 'default';
    }
    // ---- the live title: the cloud parts under the pointer, the sun flares, a click blows through it
    if (this.logo3d) {
      const L = this.logo3d;
      const free = this.enabled && !this.kb && this.sel < 0;
      const over = L.pointer(this.h.camera, free ? { x: inp.ndcX, y: inp.ndcY } : null, free && inp.wasPressed('Mouse0'));
      if (over) document.body.style.cursor = 'pointer';
      L.update(dt);
      this.kick = Math.max(this.kick, L.kick);
    }
    // ---- springs: the cylinder clicks round, the fan leans toward the choice, the hammer falls and re-cocks
    springTo(this.spin, this.spinTo, 260, 17, dt);
    this.cyl.rotation.z = this.spin.x;
    const mid = (n - 1) / 2;
    springTo(this.turn, this.sel >= 0 ? -(this.sel - mid) * STEP * 0.14 : 0, 140, 13, dt);
    if (this.recock > 0) {
      this.recock -= dt;
      if (this.recock <= 0) {
        this.hammerTo = 0;
        eng.audio.play('rev_hammer', { volume: 0.32, pitch: 1.1 });
      }
    }
    springTo(this.hammerS, this.hammerTo, 900, 24, dt);
    this.hammer.rotation.x = this.hammerS.x;
    springTo(this.recoil, 0, 320, 16, dt);
    this.hub.position.z = 0.08 + this.recoil.x * 0.03;
    this.hub.position.x = -this.recoil.x * 0.012;
    // ---- the rounds
    for (const r of this.rounds) this.tick(r, dt, r.i === this.sel);
    for (let j = this.retiring.length - 1; j >= 0; j--) {
      const r = this.retiring[j];
      this.tick(r, dt, false);
      if (r.out <= 0.001) {
        this.drop(r);
        this.retiring.splice(j, 1);
      }
    }
    // ---- spent cases, slugs and chains
    for (let j = this.bits.length - 1; j >= 0; j--) {
      const b = this.bits[j];
      b.t += dt;
      b.v.y -= GRAV * dt * (b.life > 0.5 ? 1 : 0);
      b.o.position.addScaledVector(b.v, dt);
      b.o.rotation.x += b.w.x * dt;
      b.o.rotation.y += b.w.y * dt;
      b.o.rotation.z += b.w.z * dt;
      if (b.t >= b.life) {
        b.o.removeFromParent();
        this.bits.splice(j, 1);
      }
    }
    // ---- the caption: a type punch in, a squash out
    this.capK = damp(this.capK, this.capTo, this.capTo > this.capK ? 16 : 22, dt);
    if (this.capGroup.visible) {
      const e = this.capK;
      const len = this.capBack.userData.len ?? 0.5;
      this.capBack.scale.set(len * Math.min(1, e * 1.25), this.capBack.userData.th ?? 0.42, 1);
      if (this.cap) {
        this.cap.group.scale.set(1 + (1 - e) * 0.25, Math.max(0.001, e), 1);
        this.cap.group.position.x = 0.012 - (1 - e) * 0.05;
      }
      if (this.capTo === 0 && e < 0.02) this.capGroup.visible = false;
    }
    // ---- the logo: it slams onto its stroke, then a glint runs over it now and then
    if (this.logo && this.logoT >= 0) {
      this.logoT += dt;
      const holder = this.logo.group.parent!;
      const t = this.logoT - 0.35;
      holder.visible = t > 0;
      if (t > 0) {
        const sl = Math.min(1, t / 0.22);
        this.logoSlash!.scale.x = (this.logoSlash!.userData.len ?? 0.92) * (1 - Math.pow(1 - sl, 3));
        const s = t < 0.12 ? 1.6 - (t / 0.12) * 0.6 : 1 + Math.sin(Math.min(1, (t - 0.12) / 0.4) * Math.PI) * 0.06 * Math.exp(-(t - 0.12) * 4);
        holder.scale.setScalar(s);
        this.logo.group.visible = t > 0.08;
        if (t > 0.12 && t - dt <= 0.12) {
          eng.audio.play('kick', { volume: 0.55, pitch: 0.75 });
          this.logoDust();
          this.kick = Math.max(this.kick, 0.4);
        }
      }
      this.logo.update(dt);
    }
    // ---- the wipe out
    for (const w of this.wipes) {
      w.t += dt;
      const k = clamp(w.t / 0.22, 0, 1);
      w.g.visible = w.t > 0;
      const e = 1 - Math.pow(1 - k, 2.4);
      w.rev.value = e * 1.06;
      // smoke torn off the brush's head as it drags
      if (w.t > 0 && k < 1) {
        const m = this.Hm;
        w.sl.updateMatrixWorld(true);
        const head = w.sl.localToWorld(_v.set(Math.min(1, e), 0, 0.02));
        head.addScaledVector(_w.copy(this.h.camera.getWorldPosition(_w)).sub(head).normalize(), 0.12 * m);
        this.h.particles.emit({ pos: head, count: 3, vel: { x: 0, y: 0.05 * m, z: 0 }, spread: 0.06 * m, jitter: 0.05 * m, life: [0.35, 0.6], size: [0.09 * m, 0.26 * m], sprite: ['puff1', 'puff2', 'cloud0', 'cloud1'], color: [0x8a7c70, 0x6a5e54, 0xa89888], alpha: 0.55, drag: 2.5, rot: 6, rotSpeed: 1.5 });
      }
    }
    if (fire && this.sel >= 0) {
      const r = this.rounds[this.sel];
      if (r && r.out > 0.6) this.h.pick(r.def, this.sel);
    } else if (back) this.h.back();
  }

  private logoDust() {
    const p = this.logoGroup.getWorldPosition(new THREE.Vector3());
    const m = this.Hm;
    this.h.particles.emit({ pos: p, count: 16, spread: 0.45 * m, up: 0.12, jitter: 0.3 * m, life: [0.6, 1.2], size: [0.035 * m, 0.16 * m], sprite: ['puff0', 'puff1', 'puff2', 'cloud0'], color: [0xe8d0a8, 0xd8b890, 0xc8a478], alpha: 0.42, drag: 3, rot: 6, rotSpeed: 1 });
    this.h.particles.emit({ pos: p, count: 22, spread: 0.7 * m, up: 0.25, jitter: 0.3 * m, life: [0.4, 0.9], size: [0.004 * m, 0.002 * m], sprite: ['grain0', 'grain1', 'grain2'], color: [0xf0d29a, 0xe0b06e], gravity: 0.6 * m, drag: 2 });
    this.h.particles.emit({ pos: p, count: 14, spread: 0.6 * m, jitter: 0.25 * m, life: [0.3, 0.6], size: [0.006 * m, 0.002 * m], sprite: ['spark', 'dot2'], color: [0xffe0a0, 0xffc060], additive: true, drag: 3 });
  }

  /** hover (or keyboard) moves to round i (-1: none) */
  private select(i: number) {
    if (i === this.sel) return;
    const prev = this.sel;
    this.sel = i;
    if (i < 0) return;
    const r = this.rounds[i];
    const eng = this.h.engine;
    eng.audio.play('rev_hammer', { volume: 0.3, pitch: 1.25 + Math.random() * 0.1 });
    eng.audio.play('ui_hover', { volume: 0.25 });
    // the cylinder clicks one chamber round, the way the choice moved
    this.spinTo += (prev >= 0 && i < prev ? 1 : -1) * (Math.PI / 3);
    this.hammerS.v += 2.2;
    this.pulse = 1;
    if (r) {
      r.glintT = 0;
      r.punch = 1;
      r.slashK = Math.min(r.slashK, 0.2);
      // a breath of smoke off the case mouth
      const M = this.h.set.meta;
      const mouth = r.body.localToWorld(_v.set(M.CL, 0, 0));
      const m = this.Hm;
      this.h.particles.emit({ pos: mouth, count: 2, vel: { x: 0, y: 0.04 * m, z: 0 }, spread: 0.03 * m, life: [0.7, 1.2], size: [0.012 * m, 0.08 * m], sprite: ['puff0', 'puff1', 'puff2'], color: [0xe8e2d8, 0xcfc8bc], alpha: 0.4, drag: 1.6, gravity: -0.05 * m, rot: 6, rotSpeed: 1.2, fadeIn: 0.06 });
      if (r.lock) r.rattle = Math.max(r.rattle, 0.45);
    }
  }

  /** which round lies under a point on the screen (rest angles, so a round leaning toward its choice never flickers) */
  private pickAt(x: number, y: number) {
    const n = this.rounds.length;
    if (!n || (Math.abs(x) > 1.2 || Math.abs(y) > 1.2)) return -1;
    this.fan.updateMatrixWorld(true);
    _ray.setFromCamera(new THREE.Vector2(x, y), this.h.camera);
    _n.set(0, 0, 1).transformDirection(this.fan.matrixWorld);
    _plane.setFromNormalAndCoplanarPoint(_n, this.fan.getWorldPosition(_w));
    if (!_ray.ray.intersectPlane(_plane, _v)) return -1;
    const p = this.fan.worldToLocal(_v);
    const rad = Math.hypot(p.x, p.y);
    const M = this.h.set.meta;
    const tip = R0 + (M.CL + M.BL) * PS + 0.07 + 0.095; // (the low rounds fan out further, see place)
    if (rad < R0 - 0.07 || rad > tip) return -1;
    const ang = Math.atan2(p.y, p.x);
    let best = -1, bd = 1e9;
    for (const r of this.rounds) {
      let d = ang - (Math.PI + r.phi);
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const ad = Math.abs(d);
      // the end rounds reach on past their half step; the current one holds a little longer
      const lim = STEP / 2 + (r.i === this.sel ? 0.05 : 0) + ((r.i === 0 && d < 0) || (r.i === n - 1 && d > 0) ? STEP * 0.6 : 0);
      if (ad < lim && ad < bd) {
        bd = ad;
        best = r.i;
      }
    }
    return best;
  }

  private readPad(dt: number) {
    const out = { up: false, down: false, ok: false, back: false };
    const gps = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    let gp: Gamepad | null = null;
    for (const g of gps) if (g && g.connected) {
      gp = g;
      break;
    }
    if (!gp) return out;
    const b = gp.buttons.map((x) => x.pressed);
    const was = (i: number) => !!b[i] && !this.pad.prev[i];
    out.up = was(12);
    out.down = was(13);
    out.ok = was(0) || was(7);
    out.back = was(1);
    this.pad.prev = b;
    // the left stick, with a repeat while held
    const ay = gp.axes[1] ?? 0;
    const dir = ay < -0.55 ? -1 : ay > 0.55 ? 1 : 0;
    if (dir !== this.pad.dir) {
      this.pad.dir = dir;
      this.pad.rep = 0.38;
      if (dir < 0) out.up = true;
      if (dir > 0) out.down = true;
    } else if (dir) {
      this.pad.rep -= dt;
      if (this.pad.rep <= 0) {
        this.pad.rep = 0.16;
        if (dir < 0) out.up = true;
        else out.down = true;
      }
    }
    if (out.up || out.down || out.ok || out.back) this.lastNdc.set(this.h.engine.input.ndcX, this.h.engine.input.ndcY);
    return out;
  }

  /** a round's pose this frame */
  private tick(r: Round, dt: number, hot: boolean) {
    if (r.delay > 0) {
      r.delay -= dt;
      if (r.delay <= 0 && r.outTo > 0) this.h.engine.audio.play('rev_insert', { volume: 0.35, pitch: 0.95 + r.i * 0.04 });
    } else {
      if (r.reload > 0) {
        r.reload -= dt;
        if (r.reload <= 0) {
          r.outTo = 1;
          if (r.bullet) r.bullet.visible = true;
          if (r.lock && !r.lock.group.parent) r.slot.add(r.lock.group);
          this.h.engine.audio.play('rev_insert', { volume: 0.4 });
        }
      }
      r.out = r.outTo > r.out ? Math.min(r.outTo, r.out + dt / 0.2) : Math.max(r.outTo, r.out - dt / 0.16);
    }
    const on = hot && this.enabled ? 1 : 0;
    r.hover = damp(r.hover, on, on ? 16 : 9, dt);
    r.punch = Math.max(0, r.punch - dt * 4.5);
    r.rattle = Math.max(0, r.rattle - dt * 1.8);
    r.slashK = damp(r.slashK, on, on ? 13 : 10, dt);
    const anyHot = this.sel >= 0 && this.enabled;
    r.dim = damp(r.dim, (anyHot && !hot ? 0.62 : 1) * (r.def.locked ? 0.7 : 1), 8, dt);
    this.place(r, dt);
  }

  private place(r: Round, dt: number) {
    const e = r.out <= 0 ? 0 : 1 - Math.pow(1 - r.out, 3);
    r.slot.visible = e > 0.001;
    const sh = Math.sin(this.t * 55) * r.rattle * 0.02;
    r.slot.rotation.z = Math.PI + r.phi + this.turn.x + sh;
    // the low rounds fan out further: the tilted cylinder's lower rim would otherwise hide their words' ends
    // (the fifth round read "SETTI"); the push grows toward the bottom of the fan
    const fanOut = 0.095 * Math.pow(Math.max(0, r.phi / (2 * STEP)), 1.4);
    const slide = fanOut + (1 - e) * -0.3 + r.hover * 0.045 + Math.sin(r.punch * Math.PI) * 0.012;
    const s = (0.55 + 0.45 * e) * (1 + r.hover * 0.06);
    r.body.position.x = R0 + slide;
    r.body.scale.set(PS * s, PS * RS * s, PS * RS * s);
    const M = this.h.set.meta;
    r.labelGroup.position.x = R0 + slide + ((M.LABEL[0] + M.LABEL[1]) / 2) * PS * s;
    const ps = 1 + Math.sin(r.punch * Math.PI) * 0.1;
    r.labelGroup.scale.setScalar(s * ps);
    if (r.lock) {
      r.lock.group.position.set(R0 + slide + (M.LABEL[1] - 0.03) * PS * s, M.R_B0 * PS * RS * s * 0.9, 0.015);
      // it hangs plumb in the frame, swinging a little
      r.lock.group.rotation.set(0, 0, -r.slot.rotation.z + Math.sin(this.t * 2.1 + r.i) * 0.06 + sh * 6);
    }
    // the slash behind the hovered round
    const k = r.slashK;
    r.slash.visible = k > 0.02 && e > 0.5;
    r.slash.scale.set(Math.max(0.001, 0.62 * (1 - Math.pow(1 - k, 3))), 1.75 * (0.6 + 0.4 * k), 1);
    // the glint down the brass
    if (r.glintT >= 0) {
      r.glintT += dt / 0.4;
      if (r.glintT >= 1) r.glintT = -1;
    }
    const g = r.glint.uGlint.value;
    g.x = r.glintT >= 0 ? -0.08 + r.glintT * ((M.CL + M.BL) + 0.2) : -99;
    r.body.updateMatrixWorld(true);
    r.glint.uGlintM.value.copy(r.body.matrixWorld).invert();
    r.mat.color.setScalar(r.dim);
    r.mat.emissive.setRGB(0.07, 0.035, 0.01).multiplyScalar(r.hover);
    r.labelMat.emissiveIntensity = r.hover * 0.95 + Math.sin(r.punch * Math.PI) * 0.6;
    r.labelMat.color.setHex(r.def.locked ? 0x3a2c24 : 0x100604);
  }

  /** the flash, smoke and light of a round going off (world metres; sized for the menu's distance) */
  private flash(p: THREE.Vector3, dir: THREE.Vector3, k: number) {
    const P = this.h.particles;
    const m = this.Hm * k;
    const fp = p.clone().addScaledVector(dir, 0.03 * m);
    P.emit({ pos: fp, count: 1, life: [0.075, 0.085], size: [0.13 * m, 0.19 * m], sprite: ['flash0', 'flash1', 'flash2'], animate: true, additive: true, color: 0xfff2a0, rot: 6.28, sizeJitter: 0.1 });
    P.emit({ pos: fp.clone().addScaledVector(dir, 0.05 * m), count: 1, vel: { x: dir.x * 0.3, y: dir.y * 0.3, z: dir.z * 0.3 }, life: [0.07, 0.08], size: [0.11 * m, 0.05 * m], sprite: 'glow16', additive: true, color: 0xffc860, stretch: 1.6, sizeJitter: 0 });
    P.emit({ pos: fp, count: 1, life: [0.09, 0.1], size: [0.22 * m, 0.3 * m], sprite: 'glow16', additive: true, color: 0xff9a40, alpha: 0.55, sizeJitter: 0 });
    P.emit({ pos: fp, count: 9, vel: { x: dir.x * 3 * m, y: dir.y * 3 * m, z: dir.z * 3 * m }, spread: 1.2 * m, life: [0.06, 0.18], size: [0.007 * m, 0.002 * m], sprite: 'spark', additive: true, color: [0xffd070, 0xfff2a0, 0xff9a40], stretch: 0.02, drag: 5 });
    P.emit({ pos: fp, count: 5, vel: { x: dir.x * 1.2 * m, y: dir.y * 1.2 * m, z: dir.z * 1.2 * m }, spread: 0.5 * m, life: [0.2, 0.45], size: [0.006 * m, 0.003 * m], sprite: 'dot3', additive: true, color: [0xffa040, 0xff7020, 0xffd070], drag: 3, gravity: 0.5 * m });
    // the burst: a slug of smoke shoved out of the mouth, then a cloud rolling up and spreading
    P.emit({ pos: fp, count: 6, vel: { x: dir.x * 0.9 * m, y: dir.y * 0.9 * m + 0.05 * m, z: dir.z * 0.9 * m }, spread: 0.18 * m, life: [0.7, 1.4], size: [0.03 * m, 0.22 * m], sprite: ['puff0', 'puff1', 'puff2'], color: [0xe6dfd2, 0xcfc6b8, 0xb8ae9e], alpha: 0.55, drag: 3.2, gravity: -0.06 * m, rot: 6, rotSpeed: 1.4 });
    P.emit({ pos: p, count: 5, vel: { x: 0, y: 0.05 * m, z: 0.05 * m }, spread: 0.12 * m, jitter: 0.03 * m, life: [1.0, 1.8], size: [0.05 * m, 0.3 * m], sprite: ['puff1', 'puff2', 'puff3', 'cloud0'], color: [0xd8d0c4, 0xc4bcae], alpha: 0.42, drag: 2.2, gravity: -0.05 * m, rot: 6, rotSpeed: 0.8, fadeIn: 0.05 });
    this.h.fx.light(fp, 0xffb050, 9 * k, 0.09, 6);
    const post: any = this.h.engine.post;
    post?.shock?.(fp, 0.25 * m, 0.5 * k, 0.35);
  }

  private drop(r: Round) {
    if (r.label) disposeMerged(r.label);
    r.slot.removeFromParent();
    r.mat.dispose();
    r.labelMat.dispose();
  }

  dispose() {
    for (const r of [...this.rounds, ...this.retiring]) this.drop(r);
    this.rounds = [];
    this.retiring = [];
    for (const b of this.bits) b.o.removeFromParent();
    this.bits = [];
    for (const w of this.wipes) w.mat.dispose();
    this.wipes = [];
    this.cap?.dispose();
    this.logo?.dispose();
    this.logo3d?.dispose();
    this.baseMat.dispose();
    this.slashMat.dispose();
    this.bevelMat.dispose();
    this.root.removeFromParent();
    document.body.style.cursor = 'default';
  }
}

export type { InkStyle };
