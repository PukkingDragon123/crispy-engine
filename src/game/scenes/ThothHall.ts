// THOTH'S HALL: where the codex lives now. Thoth (ibis-headed, very small, ten thousand
// and three, talks like a child) keeps everything the hunter has ever met in his library:
// a long nave of sandstone and gold under a starry lapis vault, papyrus columns, cedar
// bookcases to the ceiling, a gallery with rolling ladders, books that fly about, bronze
// lamps on chains, bookworm librarians at work. Every codex section is a wing: a bay of
// shelves with a specimen stand of glass bell jars, one jar per entry (a dusty sheet over
// the ones nobody has found yet), and a pedestal where Thoth sets the one you are looking
// at, alive. A pixel-art sheet tells its story; THOTH'S STUDY turns what you have done
// out there into a study you can complete, and finished studies earn Thoth's gifts. At his
// desk at the end of the hall he keeps the gift ladder and hands out errands.
//
// Opened wherever the codex used to open (the hideout's Book of Skills, CodexBook is now
// this) and from the main menu's sign. The host hands over its scene and camera; the hall
// swaps the post stack to its own and back on close. Touch: taps are clicks, swipes page.
//
// THE SOUL BOOK: a sculpted lectern in the nave, by the first lamp, holds the hunter's soul book
// (scenes/thoth/SoulBook): his rides, the creatures he has brought down, his guns and gear, the
// tarot he drew, his records and his deaths, painted on vellum. The ride's ledger (TAB, the tin
// star) opens the hall straight onto it (`book`), with the ride in progress (`live`); a run keeps
// the hall (`keep`) so the next look is instant. Ledger, the archivist's apprentice worm, reads
// beside the lectern and tosses the book up onto it the first time.
import * as THREE from 'three';
import type { Engine } from '../../engine/Engine';
import { touchScreen } from '../../engine/Input';
import { buildRigGeo, RigGeo, RigInstance, RigSpec } from '../../engine/voxel/Rig';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { downsampleModel } from '../../engine/voxel/VoxelModel';
import { makeVoxelMaterial, sharedVoxelMaterial, VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { Particles } from '../fx/Particles';
import { Codex, CodexCat, CodexEntry, CodexSection, F_CLAIM, F_READ, F_SEEN } from '../meta/Codex';
import { Research, GIFTS, giftName, giftModel, Errand } from '../meta/Research';
import { Hints } from '../meta/Save';
import { modelEntry } from '../models/lookup';
import { CONSUMABLES } from '../models/characters/consumables';
import { ThothAnim, ThothMode } from '../models/characters/thoth';
import { BookwormAnim, BookwormMode } from '../models/creatures/bookworm';
import { bakeRig, bakedRig } from '../fx/RigBake';
import { thothSay } from '../fx/ThothPop';
import { say3D, hush3D } from '../fx/WorldSpeech';
import type { Speech } from '../audio/Voice';
import { Puppet } from '../ui/codex/Puppet';
import { entryPuppet, placeProps, plateMound } from '../ui/codex/Plate';
import * as HM from './thoth/HallModels';
import { HallUI, HallUIState, PanelData, ErrandSlip } from './thoth/HallUI';
import { TALK, say, aboutEntry, helloLore } from './thoth/ThothTalk';
import { SoulBook } from './thoth/SoulBook';
import { soulData, type LiveRide } from './thoth/SoulData';
import { KitBake } from '../ui/kit/KitBake';
import { warmShaders, postTarget } from '../../engine/render/WarmShaders';

export interface ThothHallOpts {
  hero: RigSpec | null;
  /** the scene and camera to hand the screen back to */
  back: { scene: THREE.Scene; camera: THREE.Camera };
  onClosed: () => void;
  /** opened from the main menu's sign (a different hello) */
  from?: 'menu' | 'hub';
  /** open straight onto the soul book on its lectern (the ledger key); Esc closes from there */
  book?: boolean;
  /** the ride in progress (opened from a run): its numbers go into the book */
  live?: () => LiveRide | null;
  /** closing only puts the hall away (a run opens it again and again): dispose() frees it */
  keep?: boolean;
}

type View = 'nave' | 'wing' | 'desk' | 'books';
/** the soul book's lectern, in the nave by the first lamp, turned a little toward the hall's door */
const LECTERN = { x: -1.3, z: 4.7, yaw: 0.32 };
/** a point beside the lectern (its own frame: +z toward the reader) on the floor */
function lecternAt(x: number, z: number) {
  const c = Math.cos(LECTERN.yaw), s = Math.sin(LECTERN.yaw);
  return new THREE.Vector3(LECTERN.x + x * c + z * s, 0, LECTERN.z - x * s + z * c);
}
const PER_PAGE = 10;
const JAR_SCALE = 1.25;
const UP = new THREE.Vector3(0, 1, 0);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const damp = (a: number, b: number, l: number, dt: number) => a + (b - a) * (1 - Math.exp(-l * dt));
const SHORT: Record<CodexCat, string> = { bounty: 'BOUNTIES', boss: 'BOSSES', wildlife: 'WILDLIFE', loot: 'LOOT', blueprint: 'PLANS', place: 'PLACES', legend: 'LEGENDS' };

/** each codex section's wing: which side of the nave, its bay centre */
const WING_PLAN: { cat: CodexCat; side: -1 | 0 | 1; z: number; x?: number }[] = [
  { cat: 'bounty', side: -1, z: HM.HALL.BAYS[0] },
  { cat: 'boss', side: -1, z: HM.HALL.BAYS[1] },
  { cat: 'wildlife', side: -1, z: HM.HALL.BAYS[2] },
  { cat: 'loot', side: 1, z: HM.HALL.BAYS[0] },
  { cat: 'blueprint', side: 1, z: HM.HALL.BAYS[1] },
  { cat: 'place', side: 1, z: HM.HALL.BAYS[2] },
  { cat: 'legend', side: 0, z: -10.3, x: -0.7 },
];
const APSE_Y = 1 / 12;
/** the bookworms' jobs and which librarian does each (bookworm variants) */
/** what the bookworms murmur (they read by touch: no eyes, lots of opinions) */
const WORM_LINES: Partial<Record<BookwormMode, string[]>> = {
  shelve: ['Filed!', 'Under S. For shelf.', 'There we go.', 'Spine out, spine out.'],
  look: ['Hm? Who is there?', 'I smell boots.', 'Shhh!', 'Page forty-two...'],
  rear: ['Mmm. Vellum.', 'Dusty up here.', 'Is that a new jar?'],
  surprised: ['Eep!', 'My page!'],
};
const WORM_JOBS: [string, number][] = [['gallery', 0], ['reader', 1], ['desk', 3], ['jars', 2], ['lectern', 3]];

// ---------------------------------------------------------------- shared geometry (kept warm between visits)
const GEO = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => HM.Built) {
  let g = GEO.get(key);
  if (!g) {
    const b = make();
    g = buildVoxelGeometry(b.model, { voxelSize: b.voxelSize, pivot: b.pivot });
    GEO.set(key, g);
  }
  return g;
}
/** the jars' little figures are LODs of the rigs (the engine's own downsample, as distant enemies use) */
const LODS = new WeakMap<RigGeo, Map<number, THREE.BufferGeometry[]>>();
function lodGeos(g: RigGeo, f: number) {
  let byF = LODS.get(g);
  if (!byF) LODS.set(g, (byF = new Map()));
  let gs = byF.get(f);
  if (!gs) {
    const vs = g.spec.voxelSize;
    gs = g.parts.map((p) => {
      const ds = downsampleModel(p.model, f, 0.3);
      return ds.count > 0 ? buildVoxelGeometry(ds, { voxelSize: vs * f, pivot: [p.pivot[0] / f, p.pivot[1] / f, p.pivot[2] / f] }) : p.geo;
    });
    byF.set(f, gs);
  }
  return gs;
}
let WALLS: THREE.BufferGeometry[] | null = null;
const HM_WALLS = () => (WALLS ??= HM.hallWalls().map((b) => buildVoxelGeometry(b.model, { voxelSize: b.voxelSize, pivot: b.pivot })));
let STAND_SLOTS: HM.V3[] = [];
/** the book pile Thoth stands on to say hello */
const PILE = { x: 0.95, z: 2.95 };
let PILE_TOP = 0.56;
let PED_TOP = 0.9;
let DESK_META: ReturnType<typeof HM.thothDesk>['meta'] | null = null;

interface Jar {
  root: THREE.Group;
  base: THREE.Mesh;
  glass: THREE.Mesh;
  sheet: THREE.Mesh;
  holder: THREE.Group;
  hit: THREE.Mesh;
  key: string | null;
  shown: string | null;
  puppet: Puppet | null;
  extra: THREE.Object3D | null;
  lift: number;
}
interface Wing {
  i: number;
  sec: CodexSection;
  side: -1 | 0 | 1;
  fwd: THREE.Vector3;
  right: THREE.Vector3;
  standPos: THREE.Vector3;
  floor: number;
  stand: THREE.Mesh;
  ped: THREE.Mesh;
  pedPos: THREE.Vector3;
  arch: THREE.Mesh;
  jars: Jar[];
  page: number;
  sel: number;
}
interface Walker {
  rig: RigInstance;
  th: ThothAnim | null;
  bw: BookwormAnim | null;
  pos: THREE.Vector3;
  yaw: number;
  /** waypoints to walk (the last is the goal) */
  path: THREE.Vector3[];
  goalKey: string;
  face: number | null;
  speed: number;
  /** a gesture to play when standing (mode, seconds left) */
  gest: { mode: ThothMode | BookwormMode; t: number } | null;
  job?: string;
  t: number;
  /** standing on something (the stool, the book pile): its height over the floor */
  perch: number;
  /** where he climbed up from (he hops back down there) */
  perchBase: THREE.Vector3 | null;
  /** a shelved book comes back after this many seconds (bookworms) */
  bookBack: number;
}
interface Book {
  rig: RigInstance;
  c: THREE.Vector3;
  r: THREE.Vector3;
  f: THREE.Vector3;
  ph: number;
  flap: number;
  prev: THREE.Vector3;
  flip: number;
}

export class ThothHall {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.05, 80);
  private state: 'idle' | 'open' | 'closing' | 'done' = 'idle';
  private view: View = 'nave';
  private wing = -1;
  private wings: Wing[] = [];
  private ui!: HallUI;
  private particles = new Particles();
  private glassMat: VoxelMaterial;
  private silMat = new THREE.MeshBasicMaterial({ visible: false });
  private ray = new THREE.Raycaster();
  private camPos = new THREE.Vector3(0, 2.4, 8.6);
  private camLook = new THREE.Vector3(0, 3, 0);
  private goalPos = new THREE.Vector3();
  private goalLook = new THREE.Vector3();
  private par = new THREE.Vector2();
  private wantFov = 42;
  private t = 0;
  // pointer
  private ptr = { x: -1, y: -1, down: false, sx: 0, sy: 0, moved: 0, touch: false, has: false, ui: false, book: false };
  private clicks: { x: number; y: number }[] = [];
  private swipe = 0;
  private hoverId = '';
  private tip: HallUIState['tip'] = null;
  // life
  private thoth: Walker | null = null;
  private waitingThoth = false;
  private speech: Speech | null = null;
  private worms: Walker[] = [];
  private books: Book[] = [];
  private ladders: { rig: RigInstance; side: number; z: number; v: number; goal: number; wait: number }[] = [];
  private lamps: { rig: RigInstance; light: THREE.PointLight; flames: THREE.Vector3[]; ph: number }[] = [];
  private deskLight!: THREE.PointLight;
  private jarLight!: THREE.PointLight;
  private pedLight!: THREE.SpotLight;
  private moon!: THREE.DirectionalLight;
  private deskGroup = new THREE.Group();
  private deskHit!: THREE.Mesh;
  private thothHit!: THREE.Mesh;
  private giftShow: { key: string; p: Puppet | null } = { key: '', p: null };
  private ped: { key: string; obj: THREE.Object3D | null; puppet: Puppet | null; k: number } = { key: '', obj: null, puppet: null, k: 0 };
  private buildQ: Jar[] = [];
  // talk
  private talkText: string | null = null;
  private talkLeft = 0;
  private idleTalk = 18;
  private wormLineUntil = 0;
  private banner: HallUIState['banner'] = null;
  private errSkip = 0;
  private postSaved: { strength?: number; threshold?: number; vignette?: number } = {};
  // the soul book
  private soul: SoulBook | null = null;
  private soulWorm: Walker | null = null;
  /** seconds into the worm's fetch (-1: none) */
  private fetch = -1;
  private built = false;
  private bookUps: { x: number; y: number }[] = [];
  private gradeSaved: Record<string, number> | null = null;
  private onPDown = (e: PointerEvent) => this.pDown(e);
  private onPMove = (e: PointerEvent) => this.pMove(e);
  private onPUp = (e: PointerEvent) => this.pUp(e);

  /** start baking Thoth and the bookworms in the background (call while a menu idles) */
  static prewarm() {
    void bakeRig('thoth');
    for (const [, v] of WORM_JOBS) void bakeRig('bookworm', v);
  }

  /** the key strap's words on the first few visits only (meta Hints) */
  private terse = !Hints.visit('hall', 3);

  constructor(private engine: Engine, private o: ThothHallOpts) {
    this.glassMat = makeVoxelMaterial({ transparent: true, opacity: 0.13, roughness: 0.05 });
    this.glassMat.depthWrite = false;
    (this.glassMat.userData.emissiveStrength as { value: number }).value = 0;
  }

  // ======================================================================= build
  private build() {
    const s = this.scene;
    const H = HM.HALL;
    s.background = new THREE.Color(0x07060c);
    s.fog = new THREE.Fog(0x161428, 18, 52);
    // ---- light: a cool moon from the high windows, a warm bounce, lamps on chains
    s.add(new THREE.HemisphereLight(0x7080c8, 0x7a4a26, 1.05));
    this.moon = new THREE.DirectionalLight(0xa8c0ff, 1.15);
    this.moon.position.set(7, 16, 4);
    this.moon.target.position.set(0, 0, -1);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(2048, 2048);
    this.moon.shadow.bias = -0.0004;
    this.moon.shadow.normalBias = 0.03;
    const sc = this.moon.shadow.camera;
    sc.left = -9;
    sc.right = 9;
    sc.top = 13;
    sc.bottom = -13;
    sc.near = 2;
    sc.far = 40;
    s.add(this.moon, this.moon.target);
    s.add(this.particles.group);
    // ---- the shell
    const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, yaw = 0, shadow = true): THREE.Mesh => {
      const m = new THREE.Mesh(g, sharedVoxelMaterial);
      m.position.set(x, y, z);
      m.rotation.y = yaw;
      m.castShadow = shadow;
      m.receiveShadow = true;
      s.add(m);
      return m;
    };
    place(geo('floor', HM.hallFloor), 0, 0, 0, 0, false);
    place(geo('vault', HM.hallVault), 0, 0, 0, 0, false);
    const walls = HM_WALLS();
    walls.forEach((g) => place(g, 0, 0, 0, 0, false));
    // columns on every pier's nave face
    const col = geo('column', () => HM.papyrusColumn(0));
    for (const [z0, z1] of H.PIERS) for (const sd of [-1, 1]) place(col, sd * (H.NX + 0.05), 0, (z0 + z1) / 2);
    // bookcases: bay back walls, bay side walls, the apse
    const bcW = [0, 1, 2].map((k) => geo('bc20_' + k, () => HM.bookcase(2.0, 3.2, 11 + k, { scrolls: k === 1 })));
    const bcS = [0, 1].map((k) => geo('bc17_' + k, () => HM.bookcase(1.7, 3.2, 21 + k, { scrolls: k === 0 })));
    const bcA = [0, 1].map((k) => geo('bc23_' + k, () => HM.bookcase(2.3, 3.2, 31 + k, { scrolls: k === 1 })));
    let n = 0;
    const D2 = 0.23;
    for (const sd of [-1, 1])
      for (const zc of H.BAYS)
        for (let lvl = 0; lvl < 2; lvl++) {
          const y = lvl * 3.2;
          for (const dz of [-1, 1]) place(bcW[n++ % 3], sd * (H.NX + H.BAY_D - D2), y, zc + dz, -sd * Math.PI / 2, false);
          for (const [zs, yaw] of [[zc + 2.17, Math.PI], [zc - 2.17, 0]] as const)
            for (const dx of [0.85, 2.55]) place(bcS[n++ % 2], sd * (H.NX + dx), y, zs, yaw, false);
        }
    for (let lvl = 0; lvl < 2; lvl++) {
      for (const sd of [-1, 1]) place(bcW[n++ % 3], sd * 3.35, APSE_Y + lvl * 3.2, H.APSE_Z + D2, 0, false);
      for (const sd of [-1, 1]) for (const z of [-7.55, -9.85]) place(bcA[n++ % 2], sd * (H.APSE_X - D2), APSE_Y + lvl * 3.2, z, -sd * Math.PI / 2, false);
    }
    // the moon on the apse wall, the ibis statues at the apse's mouth
    // (set high on the apse wall: the cornice crops its top and Thoth's words float clear below it)
    const moonM = place(geo('moon', HM.moonRoundel), 0, 5.15, H.APSE_Z + 0.02, 0, false);
    moonM.castShadow = false;
    try {
      const st = modelEntry('statue_thoth')?.() as any;
      if (st?.model) {
        const g = geo('statue_thoth', () => ({ model: st.model, voxelSize: st.voxelSize, pivot: 'bottom' }));
        g.computeBoundingBox();
        const hgt = g.boundingBox!.max.y - g.boundingBox!.min.y;
        for (const sd of [-1, 1]) {
          const m = place(g, sd * 3.55, APSE_Y, -6.95, -sd * 0.55);
          m.scale.setScalar(2.7 / Math.max(0.5, hgt));
        }
      }
    } catch (e) {
      console.warn('[hall] statue', e);
    }
    // Thoth's book pile in the nave (where he says hello)
    const pile = HM.bookPile();
    PILE_TOP = pile.top;
    place(geo('pile', () => pile), PILE.x, 0, PILE.z, 0.4);
    // rugs in the bays and before the desk
    const rugG = geo('rug', () => HM.rug(2.4, 3.0, 4));
    for (const sd of [-1, 1]) for (const zc of H.BAYS) place(rugG, sd * 4.55, 0.002, zc, Math.PI / 2, false);
    // ---- the desk
    const dk = HM.thothDesk();
    DESK_META = dk.meta;
    const deskM = new THREE.Mesh(geo('desk', () => dk), sharedVoxelMaterial);
    deskM.castShadow = deskM.receiveShadow = true;
    this.deskGroup.add(deskM);
    this.deskGroup.position.set(2.75, APSE_Y, -9.45);
    this.deskGroup.rotation.y = -0.42;
    s.add(this.deskGroup);
    this.deskLight = new THREE.PointLight(0xffb060, 3.2, 5, 2);
    this.deskLight.position.set(...dk.meta.flame);
    this.deskGroup.add(this.deskLight);
    this.deskHit = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, 1.2), this.silMat);
    this.deskHit.position.set(0, 0.65, 0);
    this.deskGroup.add(this.deskHit);
    // ---- the soul book's lectern on its own rug
    try {
      const sb = new SoulBook(this.engine, this.particles, this.o.hero);
      sb.root.position.set(LECTERN.x, 0, LECTERN.z);
      sb.root.rotation.y = LECTERN.yaw;
      s.add(sb.root);
      sb.onOpened = () => this.soulHello();
      this.soul = sb;
      place(geo('rug_lectern', () => HM.rug(1.6, 1.3, 9)), LECTERN.x + 0.05, 0.002, LECTERN.z + 0.12, LECTERN.yaw, false);
    } catch (e) {
      console.error('[hall] soul book', e);
      this.soul = null;
    }
    // ---- the wings
    const standG = geo('stand', () => {
      const b = HM.jarStand(1);
      STAND_SLOTS = b.slots;
      return b;
    });
    if (!STAND_SLOTS.length) STAND_SLOTS = HM.jarStand(1).slots;
    const pedG = geo('pedestal', () => {
      const b = HM.pedestal();
      PED_TOP = b.top;
      return b;
    });
    if (PED_TOP === 0.9) PED_TOP = HM.pedestal().top;
    const baseG = geo('jar_base', HM.jarBase), glassG = geo('jar_glass', HM.jarGlass);
    const sheetG = [0, 1, 2].map((k) => geo('sheet' + k, () => HM.dustSheet(k * 3 + 1)));
    const secs = Codex.sections();
    WING_PLAN.forEach((wp, i) => {
      const sec = secs.find((x) => x.cat === wp.cat)!;
      const fwd = wp.side === 0 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(wp.side, 0, 0);
      const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
      const floor = wp.side === 0 ? APSE_Y : 0;
      const standPos = wp.side === 0 ? new THREE.Vector3(wp.x ?? 0, floor, wp.z) : new THREE.Vector3(wp.side * 5.35, floor, wp.z);
      const yaw = wp.side === 0 ? 0 : -wp.side * Math.PI / 2;
      const stand = place(standG, standPos.x, standPos.y, standPos.z, yaw);
      const pedPos = standPos.clone().addScaledVector(fwd, -1.3).addScaledVector(right, -1.2);
      if (wp.side === 0) pedPos.set(-2.15, floor, -8.75);
      const ped = place(pedG, pedPos.x, pedPos.y, pedPos.z, yaw);
      const arch = new THREE.Mesh(new THREE.BoxGeometry(wp.side === 0 ? 7.5 : 0.3, 3.2, wp.side === 0 ? 0.3 : 3.8), this.silMat);
      arch.position.set(wp.side === 0 ? 0 : wp.side * 3.2, 1.6, wp.side === 0 ? -6.6 : wp.z);
      s.add(arch);
      const jars: Jar[] = [];
      const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
      STAND_SLOTS.forEach((sl, k) => {
        const root = new THREE.Group();
        const p = new THREE.Vector3(sl[0], sl[1], sl[2]).applyQuaternion(q).add(standPos);
        root.position.copy(p);
        root.rotation.y = yaw;
        root.scale.setScalar(JAR_SCALE);
        const base = new THREE.Mesh(baseG, sharedVoxelMaterial);
        base.castShadow = base.receiveShadow = true;
        const glass = new THREE.Mesh(glassG, this.glassMat);
        glass.renderOrder = 2;
        const sheet = new THREE.Mesh(sheetG[(k + i) % 3], sharedVoxelMaterial);
        sheet.receiveShadow = true;
        sheet.rotation.y = (k * 1.7 + i) % 6.28;
        const holder = new THREE.Group();
        holder.position.y = 5 / 32;
        const hit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.8, 0.42), this.silMat);
        hit.position.y = 0.36;
        root.add(base, glass, sheet, holder, hit);
        s.add(root);
        jars.push({ root, base, glass, sheet, holder, hit, key: null, shown: null, puppet: null, extra: null, lift: 0 });
      });
      const firstFresh = sec.entries.findIndex((e) => {
        const f = Codex.flags(e.key);
        return f && !(f & F_READ);
      });
      this.wings.push({ i, sec, side: wp.side, fwd, right, standPos, floor, stand, ped, pedPos, arch, jars, page: 0, sel: Math.max(0, firstFresh) });
      this.fillJars(this.wings[i], false);
    });
    // ---- lamps on chains down the nave
    for (const [z, len] of [[6, 4.6], [1.2, 4.9], [-3.6, 4.6], [-8.6, 4.2]] as const) {
      const spec = HM.hangingLampRig(len);
      const rig = new RigInstance(buildRigGeo(spec, 'hall:lamp:' + len), { castShadow: false });
      rig.root.position.set(0, H.CEIL + H.VAULT_R - 0.05, z);
      s.add(rig.root);
      const light = new THREE.PointLight(0xffa050, 9, 13, 1.6);
      light.position.set(0, -0.4, 0);
      rig.nodes['lamp'].add(light);
      this.lamps.push({ rig, light, flames: (spec.meta!.flames as HM.V3[]).map((f) => new THREE.Vector3(...f)), ph: z });
    }
    // a warm light over the jar you have picked, a spot on the pedestal
    this.jarLight = new THREE.PointLight(0xffd090, 0, 2.2, 2);
    s.add(this.jarLight);
    this.pedLight = new THREE.SpotLight(0xffd8a0, 0, 7, 0.42, 0.6, 1.5);
    s.add(this.pedLight, this.pedLight.target);
    // ---- rolling ladders on the gallery rail
    for (const sd of [-1, 1]) {
      const rig = new RigInstance(buildRigGeo(HM.ladderRig(3.9), 'hall:ladder'));
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.set(-0.25, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      s.add(rig.root);
      this.ladders.push({ rig, side: sd, z: sd < 0 ? 4 : -2, v: 0, goal: sd < 0 ? 4 : -2, wait: 2 + Math.random() * 3 });
    }
    // ---- flying books
    for (let k = 0; k < 9; k++) {
      const rig = new RigInstance(buildRigGeo(HM.flyingBookRig(k % 5), 'hall:book:' + (k % 5)));
      rig.root.scale.setScalar(1.15);
      s.add(rig.root);
      const c = new THREE.Vector3((Math.random() - 0.5) * 2.4, 5.2 + Math.random() * 1.6, 7 - k * 1.9);
      this.books.push({ rig, c, r: new THREE.Vector3(0.9 + Math.random() * 1.2, 0.35 + Math.random() * 0.4, 1.1 + Math.random() * 1.3), f: new THREE.Vector3(0.11 + Math.random() * 0.08, 0.23 + Math.random() * 0.1, 0.09 + Math.random() * 0.06), ph: Math.random() * 10, flap: Math.random() * 6, prev: c.clone(), flip: -1 });
    }
    // ---- Thoth and the bookworms: baked in the background (a worker), so the hall never stalls on them.
    // Ready ones walk in at once; the others pop in when their bake lands.
    this.thothHit = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.95, 0.6), this.silMat);
    this.thothHit.position.y = 0.47;
    const thothNow = bakedRig('thoth');
    if (thothNow) this.addThoth(thothNow, false);
    else {
      this.waitingThoth = true;
      void bakeRig('thoth').then((g) => this.state !== 'done' && this.addThoth(g, true));
    }
    WORM_JOBS.forEach(([job, v], k) => {
      const now = bakedRig('bookworm', v);
      if (now) this.addWorm(now, job, k);
      else void bakeRig('bookworm', v).then((g) => this.state !== 'done' && this.addWorm(g, job, k));
    });
    // ---- the screen
    this.ui = new HallUI(this.engine.overlay);
  }

  /** a baked rig as a walker, with its own animator */
  private walker(geo: RigGeo, at: THREE.Vector3, worm: boolean, seed = 3): Walker {
    const rig = new RigInstance(geo);
    rig.root.position.copy(at);
    this.scene.add(rig.root);
    return {
      rig,
      th: worm ? null : new ThothAnim(rig, seed),
      bw: worm ? new BookwormAnim(rig, seed) : null,
      pos: at.clone(),
      yaw: Math.PI,
      path: [],
      goalKey: '',
      face: null,
      speed: worm ? 0.2 : 1.9,
      gest: null,
      t: Math.random() * 10,
      perch: 0,
      perchBase: null,
      bookBack: 0,
    };
  }

  /** Thoth arrives: at once on open, or (still baking) with a pop of glyphs on his book pile */
  private addThoth(g: RigGeo, pop: boolean) {
    if (this.thoth) return;
    const at = new THREE.Vector3(PILE.x, PILE_TOP, PILE.z);
    const th = this.walker(g, at, false, 3);
    th.perch = PILE_TOP;
    th.perchBase = new THREE.Vector3(PILE.x - 0.05, 0, PILE.z + 0.62);
    th.goalKey = 'hello';
    th.rig.root.add(this.thothHit);
    this.thoth = th;
    this.waitingThoth = false;
    if (pop) {
      const p = { x: at.x, y: at.y + 0.4, z: at.z };
      this.particles.emit({ pos: p, count: 46, spread: 1.4, up: 0.8, life: [0.5, 1.2], size: [0.08, 0.01], sprite: ['ankh', 'eye', 'feather', 'scarab', 'star4'], color: [0xffe08a, 0x9ad8ff, 0xffffff], additive: true, drag: 1.6 });
      this.engine.audio.play('divine_chime', { volume: 0.5, pitch: 1.3 });
      th.th?.kick(3);
      th.th?.flutter(1.5);
      this.gesture(th, 'delight', 1.6);
      this.talk((helloLore() ?? say(this.o.from === 'menu' ? TALK.helloMenu : TALK.hello)), 6);
    }
  }

  private addWorm(g: RigGeo, job: string, k: number) {
    const start = job === 'gallery' ? new THREE.Vector3(HM.HALL.NX + 0.3, HM.HALL.GALLERY + 1 / 12, 5) : job === 'reader' ? new THREE.Vector3(-(HM.HALL.NX + 0.3), HM.HALL.GALLERY + 1 / 12, -2.5) : job === 'lectern' ? lecternAt(0.52, 0.1) : new THREE.Vector3(0, 0, 0);
    const w = this.walker(g, start, true, k + 5);
    w.job = job;
    // shelving: the book leaves the mouth at the top of the push and comes back a little later
    w.bw!.onShelve = () => {
      const b = w.rig.nodes.book;
      if (b) b.visible = false;
      w.bookBack = 5 + Math.random() * 4;
      const hp = w.rig.nodes.head?.getWorldPosition(new THREE.Vector3());
      if (hp) this.particles.emit({ pos: hp, count: 6, spread: 0.3, up: 0.2, life: [0.4, 0.8], size: [0.04, 0.01], sprite: ['puff0', 'puff1'], color: 0xe8dcc0, alpha: 0.5, drag: 2 });
    };
    if (job === 'lectern') {
      // the soul book's keeper: at the top of its toss the book in its mouth becomes the soul book
      w.yaw = LECTERN.yaw - 2.2;
      w.speed = 0.42;
      w.bw!.onShelve = () => {
        if (this.fetch < 0) return;
        const bk = w.rig.nodes.book;
        const at = (bk ?? w.rig.nodes.head)?.getWorldPosition(new THREE.Vector3()) ?? null;
        if (bk) bk.visible = false;
        w.bookBack = 7;
        this.fetch = -1;
        this.soul?.launch(at);
      };
      this.soulWorm = w;
    }
    this.worms.push(w);
  }

  // ======================================================================= jars
  private entriesOn(w: Wing) {
    return w.sec.entries.slice(w.page * PER_PAGE, w.page * PER_PAGE + PER_PAGE);
  }
  private pages(w: Wing) {
    return Math.max(1, Math.ceil(w.sec.entries.length / PER_PAGE));
  }
  /** set every jar of a wing to its entry on the current page (puppets are built a few a frame) */
  private fillJars(w: Wing, urgent: boolean) {
    const es = this.entriesOn(w);
    w.jars.forEach((j, k) => {
      const e = es[k] ?? null;
      j.key = e?.key ?? null;
      j.root.visible = !!e;
      const known = !!e && Codex.known(e.key);
      j.sheet.visible = !!e && !known;
      j.glass.visible = !!e && known;
      if (j.shown !== (known ? j.key : null)) {
        this.clearJar(j);
        if (known) {
          if (urgent) this.buildQ.unshift(j);
          else this.buildQ.push(j);
        }
      }
    });
  }
  private clearJar(j: Jar) {
    j.puppet?.dispose();
    j.puppet = null;
    if (j.extra) {
      j.extra.removeFromParent();
      j.extra.traverse((o) => (o as THREE.Mesh).userData?.own && (o as THREE.Mesh).geometry.dispose());
    }
    j.extra = null;
    j.shown = null;
  }
  /** a specimen to fit in a box (height h, radius r): a puppet, or a place's miniature */
  private specimen(e: CodexEntry, h: number, r: number): { obj: THREE.Object3D; puppet: Puppet | null; k: number } | null {
    let obj: THREE.Object3D | null = null;
    let puppet: Puppet | null = null;
    if (e.theme) {
      const g = new THREE.Group();
      const mound = new THREE.Mesh(plateMound(), sharedVoxelMaterial);
      mound.receiveShadow = mound.castShadow = true;
      g.add(mound, ...placeProps(e.theme));
      obj = g;
    } else {
      puppet = entryPuppet(e, this.o.hero);
      if (puppet?.mode === 'spin') puppet.root.rotation.y = 0.6;
      obj = puppet?.root ?? null;
    }
    if (!obj) return null;
    puppet?.update(0.016);
    obj.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(obj);
    if (bb.isEmpty()) return { obj, puppet, k: 1 };
    const size = bb.getSize(new THREE.Vector3());
    const k = Math.min(h / Math.max(0.01, size.y), (r * 2) / Math.max(0.01, Math.max(size.x, size.z)), 3);
    const wrap = new THREE.Group();
    wrap.add(obj);
    obj.position.y -= bb.min.y;
    wrap.scale.setScalar(k);
    return { obj: wrap, puppet, k };
  }
  private buildSome(budgetMs: number) {
    const t0 = performance.now();
    while (this.buildQ.length && performance.now() - t0 < budgetMs) {
      const j = this.buildQ.shift()!;
      if (!j.key || !Codex.known(j.key) || j.shown === j.key) continue;
      const e = Codex.entry(j.key)!;
      try {
        const sp = this.specimen(e, 0.5, 0.17);
        if (sp) {
          // a jar figure is small on screen: swap its parts for a coarser build (about 1.5 cm voxels as shown)
          const rig = sp.puppet?.rig;
          if (rig) {
            const f = Math.max(2, Math.min(6, Math.round(1 / 65 / (rig.geo.spec.voxelSize * sp.k * JAR_SCALE))));
            const gs = lodGeos(rig.geo, f);
            rig.geo.parts.forEach((p, i) => (rig.meshes[p.name].geometry = gs[i]));
          }
          j.holder.add(sp.obj);
          j.extra = sp.obj;
          j.puppet = sp.puppet;
        }
      } catch (err) {
        console.warn('[hall] jar', e.key, err);
      }
      j.shown = j.key;
    }
  }

  // ======================================================================= open / close
  async open() {
    const eng = this.engine;
    if (this.state === 'open' || this.state === 'closing') return;
    const first = !this.built;
    eng.audio.play('book_open', { volume: 0.6, pitch: 0.85 });
    // the first visit builds the hall behind the loading screen; a kept hall only needs the fade
    if (first) {
      await eng.fadeOut(0.35, '#000', { loading: "Opening Thoth's Hall" });
      // the loading screen takes its own frame before the build takes the next
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    } else await eng.fadeOut(0.2, '#000');
    try {
      // Thoth's own Ledger page, and any page the save has earned since (meta/Lore)
      Codex.hallVisit();
    } catch (e) {
      console.warn('[hall] lore', e);
    }
    if (first) {
      try {
        this.build();
      } catch (e) {
        console.error('[hall] build failed', e);
      }
      this.built = true;
    } else this.ui.canvas.style.display = '';
    const post: any = eng.post;
    // the ride's own grade (a hit's red, poison, the dash's blur, a death's grey) stays out of the hall
    this.gradeSaved = {};
    for (const k of ['uDamage', 'uPoison', 'uRadial', 'uDesat', 'uSpirit', 'uCA']) {
      if (!post?.u?.[k]) continue;
      this.gradeSaved[k] = post.u[k].value;
      post.u[k].value = 0;
    }
    if (post?.bloom) {
      this.postSaved.strength = post.bloom.strength;
      this.postSaved.threshold = post.bloom.threshold;
      post.bloom.strength = 0.32;
      post.bloom.threshold = 0.95;
    }
    if (post?.u?.uVignette) {
      this.postSaved.vignette = post.u.uVignette.value;
      post.u.uVignette.value = 0.42;
    }
    eng.post.setSceneCamera(this.scene, this.camera);
    eng.input.setWantLock(false);
    this.state = 'open';
    this.ptr.touch = touchScreen();
    window.addEventListener('pointerdown', this.onPDown);
    window.addEventListener('pointermove', this.onPMove);
    window.addEventListener('pointerup', this.onPUp);
    this.camPos.set(0.2, 2.6, 8.6);
    this.camLook.set(0, 3.2, 0);
    if (this.o.book && this.soul) {
      // in through the door and down to the lectern: the camera flies to the book while it is fetched
      this.camLook.copy(this.soul.root.position).add(new THREE.Vector3(0, 1.0, 0));
      this.setView('books', true);
    } else {
      this.setView('nave', true);
      this.talk(this.waitingThoth ? say(TALK.coming) : (helloLore() ?? say(this.o.from === 'menu' ? TALK.helloMenu : TALK.hello)), 7);
    }
    (window as any).__hall = this;
    if (first) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      if (this.state !== 'open') return;
      this.buildSome(60);
      // the first visit: the hall's shaders compile and its gilt plates bake behind the loading screen (KitBake
      // spreads the bakes a few frames), so the doors open on a hall that already runs smooth
      await this.warm();
      if (this.state !== 'open') return;
    }
    void eng.fadeIn(first ? 0.6 : 0.35);
  }

  /**
   * Behind the loading veil: compile the hall's shaders a few pieces a frame (each program finished there and then,
   * so no single frame takes them all and the first lit frame has none left), then let it run (baking its UI, a few
   * plates a frame) until nothing waits.
   */
  private async warm() {
    const t0 = performance.now();
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const pass = async (until: number) => {
      const job = warmShaders(this.engine.renderer, this.scene, this.camera, postTarget(this.engine.post));
      while (!job.next().done && performance.now() - t0 < until) await frame();
    };
    await pass(9000);
    for (let i = 0; i < 40 && performance.now() - t0 < 12000; i++) {
      await frame();
      if (i >= 3 && !KitBake.busy()) break;
    }
    // and whatever came in meanwhile (the first jars' figures, Thoth's words)
    await pass(14000);
  }

  close() {
    if (this.state !== 'open') return;
    this.state = 'closing';
    if (this.view !== 'books') this.talk(say(TALK.bye), 3);
    this.soul?.close();
    this.engine.audio.play('book_close', { volume: 0.7 });
    document.body.style.cursor = 'default';
    void this.finishClose();
  }

  /** the hall's screen canvas (its host keeps it visible while hiding its own pieces) */
  get uiCanvas(): HTMLCanvasElement | null {
    return this.ui?.canvas ?? null;
  }

  get isOpen() {
    return this.state === 'open' || this.state === 'closing';
  }

  private async finishClose() {
    const eng = this.engine;
    await eng.fadeOut(this.view === 'books' ? 0.3 : 0.4);
    this.state = this.o.keep ? 'idle' : 'done';
    this.restorePost();
    eng.post.setSceneCamera(this.o.back.scene, this.o.back.camera);
    this.ui.canvas.style.display = 'none';
    if (this.o.keep) {
      // put away, not torn down: the book waits shut on its lectern for the next look
      window.removeEventListener('pointerdown', this.onPDown);
      window.removeEventListener('pointermove', this.onPMove);
      window.removeEventListener('pointerup', this.onPUp);
      this.speech?.stop(0.1);
      this.speech = null;
      this.talkText = null;
      hush3D(undefined, this.scene);
      this.fetch = -1;
      if (this.soul && this.soul.state !== 'away') this.soul.land(false);
      this.ptr.down = this.ptr.book = this.ptr.ui = false;
      this.clicks.length = this.bookUps.length = 0;
    }
    void eng.fadeIn(0.45);
    this.o.onClosed();
  }

  private restorePost() {
    const post: any = this.engine.post;
    if (this.gradeSaved) {
      for (const [k, v] of Object.entries(this.gradeSaved)) if (post?.u?.[k]) post.u[k].value = v;
      this.gradeSaved = null;
    }
    if (this.postSaved.strength !== undefined && post?.bloom) {
      post.bloom.strength = this.postSaved.strength;
      post.bloom.threshold = this.postSaved.threshold;
      this.postSaved.strength = undefined;
    }
    if (this.postSaved.vignette !== undefined && post?.u?.uVignette) {
      post.u.uVignette.value = this.postSaved.vignette;
      this.postSaved.vignette = undefined;
    }
  }

  // ======================================================================= views
  private setView(v: View, quiet = false, wing = -1) {
    if (this.view === 'books' && v !== 'books') {
      // stepping away from the lectern: the book shuts (a fetch still in the air lands first)
      this.fetch = -1;
      if (this.soul?.state === 'flying') this.soul.land(false);
      this.soul?.close();
    }
    const was = this.view;
    this.view = v;
    this.wing = v === 'wing' ? wing : -1;
    if (v === 'books') {
      if (was !== 'books' || quiet) this.openSouls();
      if (!quiet) this.engine.audio.play('whoosh', { volume: 0.25, pitch: 1.3 });
      return;
    }
    if (v === 'wing') {
      const w = this.wings[wing];
      w.page = Math.floor(w.sel / PER_PAGE);
      this.fillJars(w, true);
      if (!quiet) {
        this.engine.audio.play('page_turn', { volume: 0.5, pitch: 0.9 });
        this.talk(say(TALK.wing[w.sec.cat]), 6);
      }
      this.select(w.sel, true);
    } else {
      this.ped.key = '';
      if (v === 'desk' && !quiet) {
        this.engine.audio.play('paper_flutter', { volume: 0.4 });
        this.talk(say(TALK.gifts), 6);
      }
    }
    if (!quiet) this.engine.audio.play('whoosh', { volume: 0.25, pitch: 1.3 });
  }

  // ======================================================================= the soul book
  /** the book on the lectern: fresh numbers, then fetched (the first time) or just opened */
  private openSouls() {
    const sb = this.soul;
    if (!sb) return;
    try {
      sb.setData(soulData(this.o.live?.() ?? null));
    } catch (e) {
      console.error('[hall] soul data', e);
    }
    if (sb.state === 'away' || sb.state === 'flying') {
      if (this.soulWorm && sb.state === 'away') this.fetch = 0;
      else if (sb.state === 'away') sb.launch(null);
    } else sb.open();
  }

  /** the fetch is skipped (a key, a click): the book is simply there, opening */
  private skipFetch() {
    if (!this.soul || (this.fetch < 0 && this.soul.state !== 'flying' && this.soul.state !== 'away')) return;
    this.fetch = -1;
    this.soul.land(false);
    this.soul.open();
  }

  /** the book lies open: Thoth has one short thing to say about it */
  private soulHello() {
    if (this.view !== 'books' || this.state !== 'open') return;
    const live = !!this.o.live?.();
    const empty = !live && !this.soul?.hasRides;
    this.talk(say(live ? TALK.soulsRide : empty ? TALK.soulsFirst : TALK.souls), 1); // brief: it fades before you start reading the pages
    this.gesture(this.thoth, 'delight', 1.4);
    this.thoth?.th?.setMood('happy', 1.6);
  }

  private select(idx: number, fromView = false) {
    const w = this.wings[this.wing];
    if (!w) return;
    const n = w.sec.entries.length;
    idx = Math.max(0, Math.min(n - 1, idx));
    const changedPage = Math.floor(idx / PER_PAGE) !== w.page;
    w.sel = idx;
    if (changedPage) {
      w.page = Math.floor(idx / PER_PAGE);
      this.fillJars(w, true);
      this.engine.audio.play('paper_flutter', { volume: 0.35, pitch: 1.2 });
    }
    const e = w.sec.entries[idx];
    const known = Codex.known(e.key);
    if (!fromView) this.engine.audio.play(known ? 'ui_click' : 'ui_hover', { volume: 0.3, pitch: 1.1 });
    const f0 = Codex.flags(e.key);
    if (f0 && !(f0 & F_READ)) Codex.markRead(e.key);
    // Thoth says something about it (not on the wing's own hello)
    if (!fromView) {
      const st = Research.state(e.key);
      this.talk(st === 'ready' ? say(TALK.ready) : aboutEntry(e, known), 6);
      const r = Math.random();
      this.gesture(this.thoth, st === 'ready' ? 'delight' : !known ? 'think' : r < 0.25 ? 'gasp' : r < 0.5 ? 'peek' : r < 0.7 ? 'giggle' : 'wave', 1.6);
      // his eyes go to the specimen on the pedestal first, then back to you
      if (this.thoth?.th) {
        this.thoth.th.glance(w.pedPos.clone().setY(w.pedPos.y + 0.6), 0.9);
        if (st === 'ready') this.thoth.th.excite(1, 1.8);
        else if (!known) this.thoth.th.setMood('curious', 1.8);
      }
    }
  }

  /** build the pedestal's live specimen for the selected entry (one at a time) */
  private updatePedestal(dt: number) {
    const w = this.view === 'wing' ? this.wings[this.wing] : null;
    const e = w ? w.sec.entries[w.sel] : null;
    const key = e && Codex.known(e.key) ? e.key : '';
    if (key !== this.ped.key) {
      this.ped.k = Math.max(0, this.ped.k - dt * 6);
      if (this.ped.k <= 0 || !this.ped.obj) {
        this.ped.obj?.removeFromParent();
        this.ped.obj?.traverse((o) => (o as THREE.Mesh).userData?.own && (o as THREE.Mesh).geometry.dispose());
        this.ped.puppet?.dispose();
        this.ped.obj = null;
        this.ped.puppet = null;
        this.ped.key = key;
        if (key && w && e) {
          try {
            const sp = this.specimen(e, 0.78, 0.4);
            if (sp) {
              // a holder for the pop-in scale (the specimen keeps its own fit scale)
              const holder = new THREE.Group();
              holder.add(sp.obj);
              this.ped.obj = holder;
              this.ped.puppet = sp.puppet;
              holder.position.copy(w.pedPos).add(new THREE.Vector3(0, PED_TOP, 0));
              holder.rotation.y = Math.atan2(-w.fwd.x, -w.fwd.z) + (w.side === 0 ? 0.35 : w.side * 0.3);
              this.scene.add(holder);
              this.particles.emit({ pos: { x: w.pedPos.x, y: w.pedPos.y + PED_TOP + 0.1, z: w.pedPos.z }, count: 26, spread: 0.7, up: 0.9, life: [0.5, 1.2], size: [0.05, 0.01], sprite: ['spark', 'star4'], color: [0xffe08a, 0xfff4c8, 0x8ab0ff], additive: true, drag: 1.5 });
              this.engine.audio.play('divine_whisper', { volume: 0.25, pitch: 1.3 });
            }
          } catch (err) {
            console.warn('[hall] pedestal', key, err);
          }
        }
      }
    } else this.ped.k = Math.min(1, this.ped.k + dt * 3);
    if (this.ped.obj) {
      const k = this.ped.k;
      const s = 0.2 + 0.8 * (1 - Math.pow(1 - k, 3));
      this.ped.obj.scale.setScalar(s);
      this.ped.puppet?.update(dt, this.camera.position);
    }
    // the spot follows the wing's pedestal
    const want = w && this.view === 'wing' ? 7 : 0;
    this.pedLight.intensity = damp(this.pedLight.intensity, want, 4, dt);
    if (w) {
      this.pedLight.position.copy(w.pedPos).add(new THREE.Vector3(0, 3.4, 0)).addScaledVector(w.fwd, -1.2);
      this.pedLight.target.position.copy(w.pedPos).add(new THREE.Vector3(0, PED_TOP + 0.3, 0));
    }
  }

  // ======================================================================= the camera
  private frameGoal() {
    const asp = this.engine.width / this.engine.height;
    const fov = THREE.MathUtils.degToRad(42);
    const hf = 2 * Math.atan(Math.tan(fov / 2) * asp);
    const usable = this.view === 'nave' ? 1 : clamp01((this.ui?.panelLeft() ?? this.engine.width * 0.62) / this.engine.width - 0.02);
    this.wantFov = 42;
    if (this.view === 'books' && this.soul) {
      const f = this.soul.frame(asp, this.soul.inspecting ? 'inspect' : 'read');
      this.goalPos.copy(f.pos);
      this.goalLook.copy(f.look);
      this.wantFov = f.fov;
      return;
    }
    if (this.view === 'nave') {
      this.goalPos.set(0, 1.75, 8.25);
      this.goalLook.set(0, 2.25, -6);
      return;
    }
    if (this.view === 'desk') {
      const d = this.deskGroup;
      const f = new THREE.Vector3(Math.sin(d.rotation.y), 0, Math.cos(d.rotation.y));
      const r = new THREE.Vector3().crossVectors(f, UP).negate();
      const look = d.position.clone().add(new THREE.Vector3(0, 1.0, 0)).addScaledVector(f, 0.2);
      const dist = Math.max(2.4, 2.7 / Math.max(0.35, usable) / (2 * Math.tan(hf / 2)));
      look.addScaledVector(r, (0.5 - usable / 2) * 2 * dist * Math.tan(hf / 2));
      this.goalLook.copy(look);
      this.goalPos.copy(look).addScaledVector(f, dist).add(new THREE.Vector3(0, 0.45, 0));
      return;
    }
    const w = this.wings[this.wing];
    // the stand and the pedestal's specimen together, in the part of the screen the sheet and the
    // plaques leave free: extents along the screen's right axis (the pedestal stands nearer, so its
    // offset reads wider by the perspective)
    const pedOff = w.pedPos.clone().sub(w.standPos);
    const pr = pedOff.dot(w.right), pd = -pedOff.dot(w.fwd);
    let half = 0.45;
    if (this.ped.obj && this.ped.key) {
      const bb = new THREE.Box3().setFromObject(this.ped.obj);
      if (!bb.isEmpty()) {
        const sz = bb.getSize(new THREE.Vector3());
        half = Math.max(0.3, Math.abs(sz.x * w.right.x) + Math.abs(sz.z * w.right.z)) / 2 / Math.max(0.2, this.ped.obj.scale.x);
      }
    }
    // the camera stays in the nave (clear of the far bays, the ladders and the gallery); a narrow
    // screen that would need it further back widens the lens instead
    const maxD = w.side === 0 ? 6.4 : Math.abs(w.standPos.x) + 1.0 - 0.4;
    let d = 5.5, lo = -2.25, hi = 2.25, th = Math.tan(hf / 2);
    for (let it = 0; it < 3; it++) {
      const k = d / Math.max(1, d - pd);
      lo = Math.min(-2.25, (pr - half) * k);
      hi = Math.max(2.25, (pr + half) * k);
      d = (hi - lo + 0.5) / usable / (2 * th);
      if (d > maxD) {
        th = Math.min(Math.tan(THREE.MathUtils.degToRad(48)), (hi - lo + 0.5) / usable / (2 * maxD));
        d = maxD;
      }
      d = Math.max(3.8, d);
    }
    this.wantFov = THREE.MathUtils.radToDeg(2 * Math.atan(th / asp));
    const visW = 2 * d * th;
    const shift = (0.5 - usable / 2) * visW;
    const look = w.standPos.clone().add(new THREE.Vector3(0, 1.2, 0)).addScaledVector(w.right, (lo + hi) / 2 + shift).addScaledVector(w.fwd, -0.4);
    this.goalLook.copy(look);
    this.goalPos.copy(look).addScaledVector(w.fwd, -d).add(new THREE.Vector3(0, 0.3, 0));
    // the camera stays in front of its own bay (out of the piers' way); it turns instead of sliding
    const lat = this.goalPos.clone().sub(w.standPos).dot(w.right);
    const lim = w.side === 0 ? 2.2 : 1.3;
    if (Math.abs(lat) > lim) this.goalPos.addScaledVector(w.right, Math.sign(lat) * lim - lat);
  }

  private updateCamera(rdt: number) {
    this.frameGoal();
    const k = 1 - Math.exp(-rdt * (this.view === 'nave' ? 1.6 : 2.6));
    this.camPos.lerp(this.goalPos, k);
    this.camLook.lerp(this.goalLook, k);
    const nx = this.ptr.has && !this.ptr.touch ? (this.ptr.x / this.engine.width) * 2 - 1 : 0;
    const ny = this.ptr.has && !this.ptr.touch ? -(this.ptr.y / this.engine.height) * 2 + 1 : 0;
    this.par.x = damp(this.par.x, nx, 2, rdt);
    this.par.y = damp(this.par.y, ny, 2, rdt);
    const t = this.t;
    const cam = this.camera;
    const fwd = new THREE.Vector3().subVectors(this.camLook, this.camPos).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    // reading the book the camera holds nearly still (a breath of drift), the pointer turns pages
    const books = this.view === 'books';
    const amp = books ? 0.006 : this.view === 'nave' ? 0.12 : 0.05;
    const drift = books ? 0.12 : 1;
    cam.position.copy(this.camPos).addScaledVector(right, this.par.x * amp + Math.sin(t * 0.17) * 0.03 * drift).add(new THREE.Vector3(0, this.par.y * amp * 0.5 + Math.sin(t * 0.23) * 0.02 * drift, 0));
    cam.lookAt(this.camLook);
    cam.fov = damp(cam.fov, Math.max(42, Math.min(80, this.wantFov)), 3, rdt);
    cam.aspect = this.engine.width / this.engine.height;
    cam.updateProjectionMatrix();
  }

  // ======================================================================= life
  private updateLife(dt: number) {
    const t = this.t;
    // lamps sway on their chains; flames flicker
    for (const l of this.lamps) {
      const ch = l.rig.nodes['chain'], lp = l.rig.nodes['lamp'];
      ch.rotation.set(Math.sin(t * 0.37 + l.ph) * 0.012, 0, Math.sin(t * 0.29 + l.ph * 2) * 0.014);
      lp.rotation.set(Math.sin(t * 0.9 + l.ph) * 0.03, Math.sin(t * 0.2 + l.ph) * 0.2, Math.sin(t * 0.77 + l.ph) * 0.03);
      l.light.intensity = 9 * (1 + Math.sin(t * 9.1 + l.ph) * 0.05 + Math.sin(t * 23.7 + l.ph) * 0.03);
      if (Math.random() < dt * 9) {
        const f = l.flames[Math.floor(Math.random() * l.flames.length)];
        const wp = lp.localToWorld(f.clone());
        this.particles.emit({ pos: wp, count: 1, spread: 0.02, up: 0.12, life: [0.25, 0.45], size: [0.07, 0.02], sprite: ['flame0', 'flame1', 'flame2', 'flame3'], color: 0xffb050, additive: true, animate: true });
      }
    }
    this.deskLight.intensity = 3.2 * (1 + Math.sin(t * 8.3) * 0.06);
    // dust in the lamplight, stars that twinkle on the vault
    if (Math.random() < dt * 10) this.particles.emit({ pos: { x: (Math.random() - 0.5) * 5, y: 0.5 + Math.random() * 5, z: 8 - Math.random() * 17 }, count: 1, spread: 0.03, up: 0.01, life: [4, 8], size: [0.012, 0.012], sprite: 'dot2', color: 0xffe8c0, additive: true, drag: 0.4, jitter: 0.02, fadeIn: 1.5 });
    if (Math.random() < dt * 3) {
      const a = Math.random() * Math.PI, z = 8 - Math.random() * 18;
      const R = HM.HALL.VAULT_R - 0.08;
      this.particles.emit({ pos: { x: Math.cos(a) * R, y: HM.HALL.CEIL + Math.sin(a) * R, z }, count: 1, spread: 0, life: [0.6, 1.1], size: [0.16, 0.02], sprite: 'star4', color: 0xffe9a0, additive: true });
    }
    // flying books: lazy loops through the air under the vault, flapping
    for (const b of this.books) {
      const tt = t + b.ph;
      const p = new THREE.Vector3(b.c.x + Math.sin(tt * b.f.x) * b.r.x, b.c.y + Math.sin(tt * b.f.y) * b.r.y, b.c.z + Math.cos(tt * b.f.z) * b.r.z);
      const v = p.clone().sub(b.prev);
      b.prev.copy(p);
      b.rig.root.position.copy(p);
      if (v.lengthSq() > 1e-8) {
        const yaw = Math.atan2(v.x, v.z);
        b.rig.root.rotation.set(-v.y * 8, yaw, Math.sin(tt * 0.7) * 0.25, 'YXZ');
      }
      b.flap += dt * (3.2 + Math.sin(tt * 0.3) * 1.2);
      const fl = 0.55 + Math.sin(b.flap) * 0.45;
      b.rig.nodes['cover_l'].rotation.z = 0.35 + fl * 0.9;
      b.rig.nodes['cover_r'].rotation.z = -(0.35 + fl * 0.9);
      if (b.flip < 0 && Math.random() < dt * 0.15) b.flip = 0;
      if (b.flip >= 0) {
        b.flip += dt * 1.6;
        b.rig.nodes['leaf'].rotation.z = 0.6 - Math.min(1, b.flip) * 1.2;
        if (b.flip > 1.6) b.flip = -1;
      } else b.rig.nodes['leaf'].rotation.z = 0.6;
    }
    // ladders roll along the rail now and then
    for (const l of this.ladders) {
      l.wait -= dt;
      if (l.wait <= 0 && Math.abs(l.goal - l.z) < 0.02) {
        l.goal = 7.4 - Math.random() * 12.5;
        l.wait = 6 + Math.random() * 8;
      }
      const dz = l.goal - l.z;
      l.v = damp(l.v, Math.sign(dz) * Math.min(0.7, Math.abs(dz) * 0.8), 2, dt);
      l.z += l.v * dt;
      l.rig.root.position.set(l.side * (HM.HALL.NX - 2 / 12) , HM.HALL.GALLERY + 6 / 12, l.z);
      for (const wn of ['wheel_l', 'wheel_r']) l.rig.nodes[wn].rotation.x += (l.v * dt) / 0.09 * -l.side;
    }
    if (this.waitingThoth && Math.random() < dt * 30) {
      const a = t * 3 + Math.random() * 6.28, r = 0.35 + Math.random() * 0.15;
      this.particles.emit({ pos: { x: PILE.x + Math.cos(a) * r, y: PILE_TOP + 0.1 + Math.random() * 0.6, z: PILE.z + Math.sin(a) * r }, vel: { x: -Math.sin(a) * 0.9, y: 0.25, z: Math.cos(a) * 0.9 }, count: 1, life: [0.5, 0.9], size: [0.07, 0.02], sprite: ['ankh', 'eye', 'feather', 'scarab', 'spark'], color: [0xffe08a, 0x9ad8ff], additive: true, drag: 0.6 });
    }
    this.updateThoth(dt);
    this.updateWorms(dt);
    // the next gift turns slowly on the desk
    const ng = Research.nextGift();
    const gk = ng ? giftModel(ng) ?? '' : '';
    if (gk !== this.giftShow.key) {
      this.giftShow.p?.dispose();
      this.giftShow = { key: gk, p: null };
      if (gk) {
        try {
          const p = CONSUMABLES[gk] ? Puppet.model(CONSUMABLES[gk](), gk) : Puppet.fromKey(gk);
          if (p) {
            const k = Math.min(0.28 / Math.max(0.02, p.height), 0.22 / Math.max(0.02, p.radius), 2);
            p.root.scale.setScalar(k);
            p.root.position.set(0.55, (DESK_META?.top ?? 0.97) + 0.02, -0.05);
            this.deskGroup.add(p.root);
            this.giftShow.p = p;
          }
        } catch (e) {
          console.warn('[hall] gift', gk, e);
        }
      }
    }
    this.giftShow.p?.update(dt);
    if (this.giftShow.p && Math.random() < dt * 2.5) {
      const wp = this.giftShow.p.root.getWorldPosition(new THREE.Vector3());
      this.particles.emit({ pos: { x: wp.x, y: wp.y + 0.15, z: wp.z }, count: 1, spread: 0.2, up: 0.2, life: [0.5, 0.9], size: [0.05, 0.01], sprite: 'star4', color: 0xffe08a, additive: true });
    }
  }

  /** send a walker somewhere (waypoints through the nave so nobody walks through the furniture) */
  private goTo(w: Walker, goal: THREE.Vector3, key: string) {
    if (w.goalKey === key) return;
    w.goalKey = key;
    const path: THREE.Vector3[] = [];
    const inBay = (p: THREE.Vector3) => Math.abs(p.x) > HM.HALL.NX - 0.2 && p.z > HM.HALL.APSE_START;
    const atDesk = (p: THREE.Vector3) => p.z < HM.HALL.APSE_START + 0.4 && p.x > 0.9;
    const floorAt = (z: number) => (z < HM.HALL.APSE_START ? APSE_Y : 0);
    const P = (x: number, z: number) => new THREE.Vector3(x, floorAt(z), z);
    if (w.perch > 0) path.push(w.perchBase?.clone() ?? w.pos.clone().setY(w.pos.y - w.perch));
    if (inBay(w.pos)) path.push(P(Math.sign(w.pos.x) * 1.9, w.pos.z));
    if (atDesk(w.pos) && !atDesk(goal)) path.push(P(0.9, -6.9));
    if (atDesk(goal) && !atDesk(w.pos)) path.push(P(0.9, -6.9));
    if (inBay(goal)) path.push(P(Math.sign(goal.x) * 1.9, goal.z));
    path.push(goal.clone());
    w.path = path;
    w.perch = 0;
  }

  /** walk the path; the animator does the legs. Returns true when standing at the goal. */
  private stepWalker(w: Walker, dt: number) {
    w.t += dt;
    let moving = false;
    const tgt = w.path[0];
    if (tgt) {
      const dx = tgt.x - w.pos.x, dz = tgt.z - w.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        moving = true;
        const sp = Math.min(w.speed, d * 3 + 0.2);
        w.pos.x += (dx / d) * sp * dt;
        w.pos.z += (dz / d) * sp * dt;
        w.pos.y = damp(w.pos.y, tgt.y, 10, dt);
        const want = Math.atan2(dx, dz);
        let dy = want - w.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        w.yaw += dy * Math.min(1, dt * 9);
      } else {
        w.pos.copy(tgt);
        w.path.shift();
        moving = w.path.length > 0;
      }
    }
    if (!moving && w.face !== null) {
      let dy = w.face - w.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      w.yaw += dy * Math.min(1, dt * 5);
    }
    if (w.gest) {
      w.gest.t -= dt;
      if (w.gest.t <= 0) w.gest = null;
    }
    let lift = 0;
    if (w.th) {
      w.th.mode = moving ? 'run' : ((w.gest?.mode as ThothMode) ?? (w.perch > 0 ? 'write' : 'idle'));
      w.th.speed = w.speed;
      w.th.lookAt = moving ? null : this.camera.position;
      w.th.update(dt);
      lift = w.th.rootLift;
    } else if (w.bw) {
      w.bw.mode = moving ? 'inch' : ((w.gest?.mode as BookwormMode) ?? 'read');
      w.bw.speed = w.speed;
      w.bw.lookAt = this.camera.position;
      w.bw.update(dt);
    }
    w.rig.root.position.set(w.pos.x, w.pos.y + lift, w.pos.z);
    w.rig.root.rotation.y = w.yaw;
    return !moving;
  }

  /** walk to `stand`, then hop up onto `top` (a stool, the book pile) and stay there */
  private perchAt(w: Walker, stand: THREE.Vector3, top: THREE.Vector3, height: number, key: string) {
    this.goTo(w, stand, key);
    if (w.goalKey === key && !w.path.length && w.perch === 0) {
      w.perch = height;
      w.perchBase = stand.clone();
      w.path = [top];
      this.gesture(w, 'hop', 0.5);
      this.engine.audio.play('board_jump', { volume: 0.12, pitch: 1.8 });
    }
  }

  private gesture(w: Walker | null, mode: ThothMode | BookwormMode, t = 1.6) {
    if (w) w.gest = { mode, t };
    if (w?.bw && Math.random() < 0.55) {
      const lines = WORM_LINES[mode as BookwormMode];
      if (lines) this.wormSay(w, lines[Math.floor(Math.random() * lines.length)]);
    }
  }

  private updateThoth(dt: number) {
    const th = this.thoth;
    if (!th) return;
    const cam = this.camera.position;
    if (this.view === 'wing') {
      const w = this.wings[this.wing];
      const goal = w.pedPos.clone().addScaledVector(w.right, 0.8).addScaledVector(w.fwd, -0.35);
      goal.y = w.floor;
      this.goTo(th, goal, 'wing' + this.wing);
      th.face = Math.atan2(cam.x - goal.x, cam.z - goal.z);
    } else if (this.view === 'books') {
      // beside the lectern, on the lamp's side, to watch you read
      const goal = lecternAt(-0.66, 0.34);
      this.goTo(th, goal, 'lectern');
      th.face = th.path.length ? null : Math.atan2(cam.x - goal.x, cam.z - goal.z);
    } else if (this.view === 'desk' || (this.view === 'nave' && this.t > 16)) {
      // up the steps of his stool to write (and to show you the gifts)
      const st = DESK_META?.stool ?? [0, 0.6, 0.47];
      const stand = this.deskGroup.localToWorld(new THREE.Vector3(st[0], 0, st[2] + 0.42));
      const top = this.deskGroup.localToWorld(new THREE.Vector3(st[0], st[1], st[2] + 0.05));
      this.perchAt(th, stand, top, st[1], 'desk');
      th.face = this.view === 'desk' && th.perch > 0 && !th.path.length ? Math.atan2(cam.x - th.pos.x, cam.z - th.pos.z) : this.deskGroup.rotation.y + Math.PI;
    } else {
      // on top of his pile of books in the nave, to say hello (he is not small)
      const stand = new THREE.Vector3(PILE.x - 0.05, 0, PILE.z + 0.62);
      const top = new THREE.Vector3(PILE.x, PILE_TOP, PILE.z);
      this.perchAt(th, stand, top, PILE_TOP, 'hello');
      th.face = Math.atan2(cam.x - th.pos.x, cam.z - th.pos.z);
    }
    this.stepWalker(th, dt);
  }

  private updateWorms(dt: number) {
    const t = this.t;
    for (const w of this.worms) {
      if (w.bookBack > 0) {
        w.bookBack -= dt;
        if (w.bookBack <= 0) {
          const bk = w.rig.nodes.book;
          if (bk) bk.visible = true;
        }
      }
      const shelving = w.gest?.mode === 'shelve';
      if (w.job === 'gallery') {
        // up on the gallery, crawling from one end to the other; at each end it shelves its book
        if (!w.path.length && !w.gest) {
          const far = w.pos.z > 1 ? -5.4 : 7.2;
          w.path = [new THREE.Vector3(HM.HALL.NX + 0.3, HM.HALL.GALLERY + 1 / 12, far)];
          w.goalKey = 'g' + far;
          this.gesture(w, 'shelve', 2.7);
        }
        w.face = shelving ? Math.PI / 2 : null;
      } else if (w.job === 'reader') {
        // the elder reads up on the far gallery, now and then lifting its head at a noise
        w.path = [];
        w.yaw = 0;
        if (!w.gest && Math.random() < dt * 0.04) this.gesture(w, Math.random() < 0.5 ? 'look' : 'rear', 2.4);
        if (!w.gest && Math.random() < dt * 0.25) w.bw?.flipPage();
      } else if (w.job === 'lectern') {
        // the soul book's keeper reads beside the lectern; asked for the book it comes round to the
        // front, rears up and tosses it onto the board (BookwormAnim 'shelve': onShelve launches it)
        if (this.fetch >= 0) {
          const spot = lecternAt(0.36, 0.38);
          this.goTo(w, spot, 'lect:toss');
          if (!w.path.length) {
            w.face = Math.atan2(LECTERN.x - w.pos.x, LECTERN.z - w.pos.z);
            if (w.gest?.mode !== 'shelve') w.gest = { mode: 'shelve', t: 2.7 };
          } else w.face = null;
        } else {
          this.goTo(w, lecternAt(0.52, 0.1), 'lect:home');
          if (!w.path.length) {
            w.face = LECTERN.yaw - 2.2;
            if (!w.gest && Math.random() < dt * 0.04) this.gesture(w, 'look', 2.2);
            if (!w.gest && Math.random() < dt * 0.3) w.bw?.flipPage();
          } else w.face = null;
        }
      } else if (w.job === 'desk') {
        // the archivist keeps the ledger on Thoth's desk
        const top = (DESK_META?.top ?? 0.97) + 0.005;
        w.pos.copy(this.deskGroup.localToWorld(new THREE.Vector3(0.2, top, -0.36)));
        w.path = [];
        w.yaw = this.deskGroup.rotation.y + Math.PI / 2;
        if (!w.gest && Math.random() < dt * 0.05) this.gesture(w, 'look', 2.2);
        if (!w.gest && Math.random() < dt * 0.3) w.bw?.flipPage();
      } else {
        // the apprentice tends the jars of whichever wing you are in: crawls along the stand, shelves
        const wg = this.view === 'wing' ? this.wings[this.wing] : this.wings[0];
        const side = Math.sin(t * 0.045) > 0 ? 1 : -1;
        const goal = wg.standPos.clone().addScaledVector(wg.right, 2.35 * side).addScaledVector(wg.fwd, -0.2);
        goal.y = wg.floor;
        this.goTo(w, goal, 'jars' + wg.i + side);
        if (!w.path.length) {
          w.face = Math.atan2(wg.fwd.x, wg.fwd.z);
          if (!w.gest && Math.random() < dt * 0.15) this.gesture(w, Math.random() < 0.6 ? 'shelve' : 'look', 2.7);
        } else w.face = null;
      }
      this.stepWalker(w, dt);
    }
  }

  // ======================================================================= talk
  private talk(text: string, hold = 6) {
    // one line at a time: a librarian's mutter gives way when Thoth speaks
    this.worms.forEach((_, i) => hush3D('hall:worm' + i, this.scene));
    this.talkText = text;
    this.talkLeft = hold + text.length / 46;
    // his voice (the child's voice synth he uses in the runs too); the beak chatters along
    this.speech?.stop(0.08);
    this.speech = null;
    try {
      this.speech = thothSay(text, { volume: 0.8 });
    } catch {
      /* no voice: the words still float */
    }
    this.thoth?.th?.talk(Math.min(5, this.speech?.duration ?? text.length / 16), text);
    // the words float in the hall beside his head and follow him as he runs
    say3D(this.engine, text, () => (this.thoth ? this.thoth.rig.root.position.clone().add(new THREE.Vector3(0, 0.82, 0)) : null), {
      key: 'hall:thoth',
      scene: this.scene,
      camera: this.camera,
      size: 0.2,
      px: 60,
      wrap: 26,
      color: '#fff1cc',
      glow: '#142a6e',
      hdr: 1.15,
      lift: 0,
      side: 0.32,
      depth: 2.2,
      voiceDur: this.speech?.duration,
      hold: hold * 0.6 + text.length * 0.03,
      area: () => this.speechArea(),
      keepIn: true,
      alone: true,
    });
  }

  /** where his words may float (all of them, wherever he stands): clear of the sheet on the right, the
   *  plaques below and the BACK / CLOSE row at the top */
  private speechArea(): [number, number, number, number] {
    const top = Math.min(0.86, 1 - (2 * ((this.ui?.buttonsBottom() ?? 56) + 18)) / this.engine.height);
    if (this.view === 'books') return [-0.72, 0.72, 0.45, top];
    const pl = this.view === 'nave' || !this.ui ? this.engine.width * 0.62 : this.ui.panelLeft();
    return [-0.82, Math.min(0.8, (pl / this.engine.width) * 2 - 1 - 0.12), -0.5, Math.min(0.72, top)];
  }

  /** a bookworm's little reaction, floating over its head */
  private wormSay(w: Walker, text: string) {
    // never over Thoth (or another worm): one line in the air at a time
    if (this.talkLeft > 0 || this.t < this.wormLineUntil) return;
    this.wormLineUntil = this.t + 2.6;
    say3D(this.engine, text, () => w.rig.nodes.head?.getWorldPosition(new THREE.Vector3()) ?? w.rig.root.position, {
      key: 'hall:worm' + this.worms.indexOf(w),
      scene: this.scene,
      camera: this.camera,
      size: 0.13,
      px: 52,
      wrap: 22,
      color: '#ffe6d2',
      glow: '#5a1e14',
      hdr: 1.1,
      lift: 0.12,
      side: 0.1,
      hold: 1.4,
      area: () => this.speechArea(),
      keepIn: true,
    });
  }

  // ======================================================================= input
  private pDown(e: PointerEvent) {
    if (this.state !== 'open') return;
    this.ptr.down = true;
    this.ptr.sx = e.clientX;
    this.ptr.sy = e.clientY;
    this.ptr.moved = 0;
    this.ptr.x = e.clientX;
    this.ptr.y = e.clientY;
    this.ptr.has = true;
    if (e.pointerType === 'touch') this.ptr.touch = true;
    else if (e.pointerType === 'mouse') this.ptr.touch = false;
    // the living pieces of the screen (the bookmark worm, the page, the ink, the astrolabe) take their own drags
    this.ptr.ui = !!this.ui?.pointer('down', e.clientX, e.clientY);
    // the soul book takes its own drags (a page turned by hand)
    this.ptr.book = false;
    if (this.view === 'books' && !this.ptr.ui && this.soul && !this.ui.hit(e.clientX, e.clientY)) this.ptr.book = this.soul.pointerDown(this.rayAt(e.clientX, e.clientY), e.clientX, e.clientY);
  }
  private rayAt(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2((x / this.engine.width) * 2 - 1, -(y / this.engine.height) * 2 + 1), this.camera);
    return this.ray.ray.clone();
  }
  private pMove(e: PointerEvent) {
    this.ptr.x = e.clientX;
    this.ptr.y = e.clientY;
    this.ptr.has = true;
    if (this.state === 'open') this.ui?.pointer('move', e.clientX, e.clientY);
    if (e.pointerType === 'mouse') this.ptr.touch = false;
    if (this.ptr.down) this.ptr.moved = Math.max(this.ptr.moved, Math.hypot(e.clientX - this.ptr.sx, e.clientY - this.ptr.sy));
  }
  private pUp(e: PointerEvent) {
    if (!this.ptr.down) return;
    this.ptr.down = false;
    if (this.ptr.ui) {
      this.ptr.ui = false;
      this.ui?.pointer('up', e.clientX, e.clientY);
      return;
    }
    if (this.ptr.book) {
      this.ptr.book = false;
      this.bookUps.push({ x: e.clientX, y: e.clientY });
      return;
    }
    const dx = e.clientX - this.ptr.sx, dy = e.clientY - this.ptr.sy;
    if (this.ptr.moved < 14) this.clicks.push({ x: e.clientX, y: e.clientY });
    else if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) this.swipe = dx < 0 ? 1 : -1;
  }

  /** what is under a screen point: a UI id, or a 3D thing */
  private pick(x: number, y: number): string {
    const u = this.ui.hit(x, y);
    if (u) return u;
    const ndc = new THREE.Vector2((x / this.engine.width) * 2 - 1, -(y / this.engine.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const objs: THREE.Object3D[] = [];
    if (this.view === 'wing') {
      for (const j of this.wings[this.wing].jars) if (j.root.visible) objs.push(j.hit);
    } else {
      for (const w of this.wings) objs.push(w.arch);
    }
    objs.push(this.deskHit);
    if (this.thoth) objs.push(this.thothHit);
    if (this.soul && this.view !== 'books') objs.push(this.soul.hit);
    const hits = this.ray.intersectObjects(objs, false);
    const h = hits[0];
    if (!h) return '';
    if (h.object === this.deskHit) return this.view === 'desk' ? '' : 'desk';
    if (h.object === this.soul?.hit) return 'books';
    if (h.object === this.thothHit) return 'thoth';
    if (this.view === 'wing') {
      const k = this.wings[this.wing].jars.findIndex((j) => j.hit === h.object);
      if (k >= 0) return 'jar:' + k;
    } else {
      const k = this.wings.findIndex((w) => w.arch === h.object);
      if (k >= 0) return 'wing:' + k;
    }
    return '';
  }

  private act(id: string) {
    const eng = this.engine;
    if (!id) return;
    const [kind, arg] = id.split(':');
    switch (kind) {
      case 'close':
        this.close();
        return;
      case 'back':
        this.setView('nave');
        return;
      case 'desk':
        this.setView('desk');
        return;
      case 'books':
        if (this.soul) this.setView('books');
        return;
      case 'hall':
        this.setView('nave');
        return;
      case 'wing':
        eng.audio.play('ui_click', { volume: 0.4 });
        if (this.view === 'wing' && this.wing === +arg) return;
        this.setView('wing', false, +arg);
        return;
      case 'jar': {
        const w = this.wings[this.wing];
        this.select(w.page * PER_PAGE + +arg);
        const j = w.jars[+arg];
        j.lift = 1;
        return;
      }
      case 'page': {
        const w = this.wings[this.wing];
        const np = (w.page + +arg + this.pages(w)) % this.pages(w);
        this.select(np * PER_PAGE);
        return;
      }
      case 'study':
        this.completeStudy();
        return;
      case 'thoth':
        this.talk(say(TALK.idle), 5);
        this.gesture(this.thoth, Math.random() < 0.5 ? 'wave' : 'delight', 1.8);
        return;
      case 'errand':
        this.errandAct(arg);
        return;
      // ---- from the screen's living pieces (HallUI)
      case 'sel': {
        // the page was turned by hand (dragged, or tugged by the bookmark worm)
        const w = this.wings[this.wing];
        if (this.view === 'wing' && w) this.select(w.sel + (+arg > 0 ? 1 : -1));
        return;
      }
      case 'worm': {
        // Inkwell the bookmark squirmed: the nearest librarian has an opinion about it
        const w = this.worms.find((q) => q.job === (this.view === 'desk' ? 'desk' : 'jars')) ?? this.worms[0];
        if (!w) return;
        w.gest = { mode: 'look', t: 1.6 };
        const lines = ['Inkwell! Stop wriggling on the page!', 'Leave Inkwell be. He is holding your place.', 'Hee. Inkwell is ticklish.', 'Inkwell, you are a bookmark, not a snack.'];
        this.wormSay(w, lines[Math.floor(Math.random() * lines.length)]);
        // Thoth peeks at the fuss and finds it very funny
        this.thoth?.th?.glance(w.rig.root.position.clone().setY(w.rig.root.position.y + 0.2), 0.9);
        this.thoth?.th?.setMood('happy', 1.4);
        return;
      }
      case 'gift': {
        // a jewel on the astrolabe: Thoth tells you about that gift
        const i = +arg, g = GIFTS[i];
        if (!g) return;
        const left = g.at - Research.count();
        const mine = i < Research.given();
        this.talk(mine ? g.say : left > 0 ? `Ooh, that one! ${left} more stud${left > 1 ? 'ies' : 'y'} and it is yours. Feather promise!` : 'Finish a study and I give it to you right away!', 6);
        this.gesture(this.thoth, mine ? 'delight' : 'think', 1.6);
        if (mine) this.thoth?.th?.excite(0.8, 1.4);
        else this.thoth?.th?.setMood(left > 0 ? 'determined' : 'excited', 1.6);
        return;
      }
    }
  }

  private completeStudy() {
    const w = this.wings[this.wing];
    if (!w) return;
    const e = w.sec.entries[w.sel];
    const gifts = Research.complete(e.key);
    if (!gifts) return;
    const eng = this.engine;
    eng.audio.play('rank_up', { volume: 0.6, pitch: 1.1 });
    eng.audio.play('poster_slam', { volume: 0.4, pitch: 1.3 });
    eng.flash(0xfff0c0, 0.25, 0.3);
    const at = w.pedPos.clone().add(new THREE.Vector3(0, PED_TOP + 0.4, 0));
    this.particles.emit({ pos: at, count: 60, spread: 1.6, up: 1.6, life: [0.7, 1.6], size: [0.07, 0.01], sprite: ['spark', 'star4', 'feather'], color: [0xffe08a, 0xfff4c8, 0x8ab0ff], additive: true, gravity: 1.2, drag: 1.2 });
    this.gesture(this.thoth, gifts.length ? 'stoptime' : 'delight', 2.2);
    if (gifts.length) {
      const g = gifts[gifts.length - 1];
      this.banner = { title: 'A GIFT FROM THOTH', sub: gifts.map(giftName).join('  ·  ') };
      this.talk(g.say, 8);
      eng.audio.play('loot_reveal', { volume: 0.6 });
    } else {
      this.banner = { title: 'STUDY COMPLETE', sub: `${e.name}  ·  ${Research.count()} studies` };
      this.talk(say(TALK.stamp), 5);
    }
    this.ui.showBanner();
  }

  private errandAct(what: string) {
    const eng = this.engine;
    if (what === 'take') {
      const e = Research.proposeErrand(this.errSkip);
      if (!e) return;
      Research.takeErrand(e);
      eng.audio.play('paper_flutter', { volume: 0.5 });
      this.talk(say(TALK.errandTaken), 5);
    } else if (what === 'skip') {
      this.errSkip++;
      const e = Research.proposeErrand(this.errSkip);
      if (e) this.talk(e.ask, 7);
      eng.audio.play('page_turn', { volume: 0.4, pitch: 1.2 });
    } else if (what === 'turnin') {
      const done = Research.turnInErrand();
      if (!done) return;
      eng.audio.play('gold_burst', { volume: 0.6 });
      eng.audio.play('sting_positive', { volume: 0.5 });
      this.banner = { title: 'ERRAND DONE', sub: Research.rewardText(done) };
      this.ui.showBanner();
      this.talk(say(TALK.errandDone), 6);
      this.errSkip = 0;
      this.gesture(this.thoth, 'delight', 2);
    } else if (what === 'drop') {
      Research.dropErrand();
      this.talk(say(TALK.errandDrop), 4);
    }
  }

  /** at the lectern: the book takes the keys, the pad and the pointer */
  private inputBooks() {
    const eng = this.engine;
    const inp = eng.input;
    const sb = this.soul!;
    const pad = sb.padCommands();
    const fetching = this.fetch >= 0 || sb.state === 'flying' || sb.state === 'away';
    const leave = () => (this.o.book ? this.close() : this.setView('nave'));
    if (inp.wasPressed('Escape') || inp.wasPressed('Backspace') || pad.includes('back')) {
      if (!sb.dismiss()) leave();
      return;
    }
    if (this.o.book && (inp.wasPressed('Tab') || inp.hit('stats'))) {
      this.close();
      return;
    }
    if (fetching && (this.clicks.length || this.bookUps.length || pad.length || inp.wasPressed('Space') || inp.wasPressed('Enter') || inp.wasPressed('ArrowRight') || inp.wasPressed('ArrowLeft'))) {
      this.skipFetch();
      this.clicks.length = this.bookUps.length = 0;
      return;
    }
    const keys: [string[], string][] = [
      [['ArrowRight', 'KeyD', 'KeyE', 'PageDown'], 'next'],
      [['ArrowLeft', 'KeyA', 'KeyQ', 'PageUp'], 'prev'],
      [['ArrowUp', 'KeyW'], 'up'],
      [['ArrowDown', 'KeyS'], 'down'],
      [['Enter', 'Space'], 'act'],
    ];
    for (const [ks, c] of keys) if (ks.some((k) => inp.wasPressed(k))) sb.command(c);
    for (let k = 0; k < 6; k++) if (inp.wasPressed('Digit' + (k + 1))) sb.command('chapter:' + k);
    for (const c of pad) sb.command(c);
    if (this.swipe) {
      sb.command(this.swipe > 0 ? 'next' : 'prev');
      this.swipe = 0;
    }
    // the pointer: a page held is turned by hand; otherwise the entry under it lifts off the page
    let cursor = '';
    const uiHov = this.ptr.has ? (this.ui.hit(this.ptr.x, this.ptr.y) ?? '') : '';
    if (this.ptr.down && this.ptr.book) cursor = sb.pointerMove(this.rayAt(this.ptr.x, this.ptr.y), this.ptr.x);
    else if (this.ptr.has && !this.ptr.touch && !uiHov) cursor = sb.pointerMove(this.rayAt(this.ptr.x, this.ptr.y), this.ptr.x);
    else sb.pointerMove(null, 0);
    if (uiHov !== this.hoverId) {
      if (uiHov) eng.audio.play('ui_hover', { volume: 0.15, pitch: 1.4 });
      this.hoverId = uiHov;
    }
    this.ui.hover = uiHov;
    this.tip = null;
    document.body.style.cursor = uiHov ? 'pointer' : cursor || 'default';
    for (const u of this.bookUps.splice(0)) sb.pointerUp(this.rayAt(u.x, u.y));
    for (const c of this.clicks.splice(0)) {
      const u = this.ui.hit(c.x, c.y);
      if (u) this.act(u);
      else if (!sb.pointerUp(this.rayAt(c.x, c.y)) && this.pick(c.x, c.y) === 'thoth') this.act('thoth');
    }
    for (const a of this.ui.takeActions()) this.act(a);
  }

  private input() {
    const eng = this.engine;
    const inp = eng.input;
    if (this.view === 'books' && this.soul) return this.inputBooks();
    // keys
    if (inp.wasPressed('Escape') || inp.wasPressed('Backspace')) {
      if (this.view === 'nave') this.close();
      else this.setView('nave');
      return;
    }
    if (this.o.book && this.view === 'nave' && (inp.wasPressed('Tab') || inp.hit('stats'))) {
      this.close();
      return;
    }
    for (let k = 0; k < 7; k++) if (inp.wasPressed('Digit' + (k + 1))) this.act('wing:' + k);
    if (this.view === 'wing') {
      const w = this.wings[this.wing];
      const col = w.sel % 5, row = Math.floor((w.sel % PER_PAGE) / 5);
      // the jar order on screen runs with the stand's own left-to-right
      if (inp.wasPressed('KeyD') || inp.wasPressed('ArrowRight')) this.select(w.sel + 1);
      else if (inp.wasPressed('KeyA') || inp.wasPressed('ArrowLeft')) this.select(w.sel - 1);
      else if (inp.wasPressed('KeyW') || inp.wasPressed('ArrowUp')) this.select(row === 0 ? w.sel + 5 : w.sel);
      else if (inp.wasPressed('KeyS') || inp.wasPressed('ArrowDown')) this.select(row === 1 ? w.sel - 5 : w.sel);
      else if (inp.wasPressed('KeyE') || inp.wasPressed('PageDown')) this.act('page:1');
      else if (inp.wasPressed('KeyQ') || inp.wasPressed('PageUp')) this.act('page:-1');
      else if (inp.wasPressed('Enter') || inp.wasPressed('Space')) this.completeStudy();
      else if (inp.wasPressed('Tab')) this.act('wing:' + ((this.wing + 1) % 7));
      void col;
    } else if (this.view === 'nave') {
      if (inp.wasPressed('Enter') || inp.wasPressed('Space')) this.act('wing:0');
      else if (inp.wasPressed('KeyT')) this.act('desk');
      else if (inp.wasPressed('KeyB')) this.act('books');
    }
    if (this.swipe) {
      if (this.view === 'wing') this.act('page:' + this.swipe);
      this.swipe = 0;
    }
    // pointer: hover (mouse) and clicks / taps
    let hov = '';
    if (this.ptr.has && !this.ptr.touch) hov = this.pick(this.ptr.x, this.ptr.y);
    if (hov !== this.hoverId) {
      if (hov && !hov.startsWith('jar') && hov !== 'panel' && hov !== 'talk') eng.audio.play('ui_hover', { volume: 0.15, pitch: 1.4 });
      this.hoverId = hov;
      document.body.style.cursor = hov && hov !== 'panel' ? 'pointer' : 'default';
    }
    this.ui.hover = hov;
    this.tip = null;
    if (hov.startsWith('jar:') && this.view === 'wing') {
      const w = this.wings[this.wing];
      const e = w.sec.entries[w.page * PER_PAGE + +hov.slice(4)];
      if (e) this.tip = { text: Codex.known(e.key) ? e.name : 'Under a dust sheet', x: this.ptr.x, y: this.ptr.y };
      const j = w.jars[+hov.slice(4)];
      j.puppet?.update(1 / 60, this.camera.position);
    } else if (hov.startsWith('wing:') && this.view !== 'wing') {
      const w = this.wings[+hov.slice(5)];
      this.tip = { text: w.sec.name, x: this.ptr.x, y: this.ptr.y };
    } else if (hov === 'desk') this.tip = { text: "Thoth's desk: gifts and errands", x: this.ptr.x, y: this.ptr.y };
    else if (hov === 'books') this.tip = { text: 'Your soul book', x: this.ptr.x, y: this.ptr.y };
    else if (hov === 'thoth') this.tip = { text: 'Thoth', x: this.ptr.x, y: this.ptr.y };
    for (const c of this.clicks.splice(0)) this.act(this.pick(c.x, c.y));
    for (const a of this.ui.takeActions()) this.act(a);
  }

  // ======================================================================= frame
  update(rdt: number) {
    if (this.state === 'idle' || this.state === 'done') return;
    const dt = Math.min(rdt, 0.05);
    this.t += dt;
    if (this.state === 'open') this.input();
    this.buildSome(this.view === 'wing' ? 7 : this.view === 'books' ? 2 : 4);
    this.updateLife(dt);
    if (this.fetch >= 0) {
      // the keeper is slow, or not baked yet: after a moment (real time, so a slow frame rate never
      // leaves the lectern bare) the book comes anyway, landing and opening as the camera arrives
      this.fetch += rdt;
      if (this.fetch > (this.soulWorm ? 2.4 : 0.3)) {
        this.fetch = -1;
        this.soul?.launch(null);
      }
    }
    this.soul?.update(dt, rdt, this.camera.position, this.view === 'books');
    this.updatePedestal(dt);
    // jars: the picked one rises a touch and gets a warm light
    if (this.view === 'wing') {
      const w = this.wings[this.wing];
      const sel = w.sel - w.page * PER_PAGE;
      w.jars.forEach((j, k) => {
        j.lift = damp(j.lift, k === sel ? 1 : 0, 6, dt);
        j.root.position.y = this.jarBaseY(w, k) + j.lift * 0.035;
      });
      const sj = w.jars[sel];
      if (sj) {
        this.jarLight.position.copy(sj.root.position).add(new THREE.Vector3(0, 0.75, 0)).addScaledVector(w.fwd, -0.25);
        this.jarLight.intensity = damp(this.jarLight.intensity, 2.2, 5, dt);
      }
    } else this.jarLight.intensity = damp(this.jarLight.intensity, 0, 5, dt);
    // talk timing and idle chatter
    this.talkLeft -= dt;
    if (this.talkLeft <= 0) this.talkText = null;
    this.idleTalk -= dt;
    if (this.idleTalk <= 0) {
      this.idleTalk = 24 + Math.random() * 16;
      if (!this.talkText && this.state === 'open' && this.view !== 'books') {
        const e = Research.errand();
        this.talk(e && this.view === 'nave' ? say(Research.errandMet(e) ? TALK.ready : TALK.errandWait) : say(TALK.idle), 5);
      }
    }
    this.particles.update(dt, this.scene.fog as THREE.Fog);
    this.updateCamera(dt);
    this.drawUI(rdt);
  }

  private jarBaseY(w: Wing, k: number) {
    return w.standPos.y + STAND_SLOTS[k][1];
  }

  // ======================================================================= the screen
  private panelData(w: Wing): PanelData {
    const e = w.sec.entries[w.sel];
    const known = Codex.known(e.key);
    const f = Codex.flags(e.key);
    const g = Research.goal(e);
    const st = Research.state(e.key);
    const kills = e.cat === 'bounty' ? Codex.kills(e.id) : 0;
    return {
      key: e.key,
      name: e.name,
      title: e.title,
      section: w.sec.name,
      num: e.n,
      known,
      isNew: !!f && !(f & F_READ),
      lore: e.lore,
      total: w.sec.entries.length,
      stats: [...(e.stats ?? []), ...(kills ? [['Brought down', String(kills)] as [string, string]] : [])],
      moves: e.moves ?? [],
      weak: e.weak,
      hint: e.hint,
      points: `${Codex.entryPoints(e)} of ${Codex.entryMax(e)} pts${f & F_CLAIM ? '  ·  ' + (e.claimWord ?? 'RECORDED') : f & F_SEEN ? '  ·  SEEN' : ''}`,
      study: g ? { state: st, text: g.text, cur: g.cur, need: g.need } : null,
    };
  }

  private errandSlip(): ErrandSlip {
    const e: Errand | null = Research.errand();
    if (e) {
      const pr = Research.errandProgress(e);
      const met = pr.cur >= pr.need;
      return { state: met ? 'met' : 'active', ask: e.ask, objective: e.objective, progress: met ? 'Done! Tell Thoth.' : pr.need > 1 ? `${Math.max(0, pr.cur)} / ${pr.need}` : 'Not yet', reward: 'Reward: ' + Research.rewardText(e) };
    }
    const p = Research.proposeErrand(this.errSkip);
    if (!p) return { state: 'none', ask: '', objective: '', progress: '', reward: '' };
    return { state: 'offer', ask: p.ask, objective: p.objective, progress: '', reward: 'Reward: ' + Research.rewardText(p) };
  }

  private drawUI(rdt: number) {
    const secs = this.wings.map((w) => {
      const st = Codex.sectionStats(w.sec);
      return { name: SHORT[w.sec.cat], found: st.found, total: st.total, ready: Research.readyCount(w.sec.cat), fresh: st.fresh };
    });
    const ng = Research.nextGift();
    const markers: HallUIState['markers'] = [];
    let hoverWing = -1;
    if (this.hoverId.startsWith('wing:')) hoverWing = +this.hoverId.slice(5);
    if (this.view === 'wing') {
      const w = this.wings[this.wing];
      const v = new THREE.Vector3();
      w.jars.forEach((j) => {
        if (!j.key || !j.root.visible) return;
        const st = Research.state(j.key);
        const f = Codex.flags(j.key);
        const kind = st === 'ready' ? 'ready' : f && !(f & F_READ) ? 'new' : null;
        if (!kind) return;
        v.copy(j.root.position).add(new THREE.Vector3(0, 0.95, 0)).project(this.camera);
        if (v.z > 1) return;
        markers.push({ x: (v.x * 0.5 + 0.5) * this.engine.width, y: (-v.y * 0.5 + 0.5) * this.engine.height, kind });
      });
    }
    const sat = Research.satchel();
    const state: HallUIState = {
      view: this.view,
      studies: Research.count(),
      nextGift: ng ? { name: giftName(ng), at: ng.at } : null,
      wings: secs,
      activeWing: this.wing,
      hoverWing,
      page: this.view === 'wing' ? { cur: this.wings[this.wing].page, total: this.pages(this.wings[this.wing]) } : null,
      panel: this.view === 'wing' ? this.panelData(this.wings[this.wing]) : null,
      errand: this.view === 'nave' ? this.errandSlip() : null,
      gifts: this.view === 'desk' ? GIFTS.map((g, i) => ({ name: giftName(g), at: g.at, given: i < Research.given() })) : null,
      satchel: sat.length ? sat.map((s) => `${s.n} ${s.n > 1 ? 'x ' : ''}${giftName({ at: 0, kind: 'item', id: s.id, say: '' }).replace(/ x\d+$/, '')}`).join(', ') : null,
      tip: this.tip,
      markers,
      banner: this.banner,
      hint: this.view === 'books' ? `A / D  turn   ·   1 - 6  ribbon   ·   Enter  raise   ·   ${this.o.live ? 'Tab  ride on' : this.o.book ? 'Esc  close' : 'Esc  back'}` : this.view === 'wing' ? 'A / D  choose   ·   Enter  study   ·   Esc  back' : this.view === 'desk' ? 'Esc  back' : '1 - 7  wings   ·   B  soul book   ·   Esc  close',
      terse: this.terse,
      touch: this.ptr.touch,
      ride: !!this.o.live,
      bookFirst: !!this.o.book,
    };
    this.banner = null;
    this.ui.frame(rdt, state);
  }

  dispose() {
    this.state = 'done';
    this.speech?.stop(0.1);
    this.thoth?.th?.dispose(); // his pixel eye sprites
    hush3D(undefined, this.scene);
    this.restorePost();
    window.removeEventListener('pointerdown', this.onPDown);
    window.removeEventListener('pointermove', this.onPMove);
    window.removeEventListener('pointerup', this.onPUp);
    this.ui?.dispose();
    document.body.style.cursor = 'default';
    for (const w of this.wings) for (const j of w.jars) this.clearJar(j);
    this.ped.obj?.removeFromParent();
    this.ped.puppet?.dispose();
    this.soul?.dispose();
    this.soul = null;
    this.giftShow.p?.dispose();
    for (const w of [this.thoth, ...this.worms]) w?.rig.dispose();
    this.moon?.shadow.map?.dispose();
    this.glassMat.dispose();
    this.silMat.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && (m.geometry as any).type === 'BoxGeometry') m.geometry.dispose();
    });
    if ((window as any).__hall === this) (window as any).__hall = null;
  }
}
