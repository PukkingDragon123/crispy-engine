// THE BAZAAR: Ozymandias's real shop, inside Gobi's shell (bigger on the inside). Shop.ts walks the
// hunter in at the house door; the door opens on a vaulted hall under the turtle's carapace, sun
// pouring through three cracks where the acacia's roots hang down, lamps swinging on chains, dust in
// the light, and a ring of stalls (ui/bazaar/BazaarModels, the stock in run/BazaarStock):
//   GUNSMITH (gun plans on the rack, parts and rounds on the bench), TONICS (the apothecary),
//   OZYMANDIAS (his counter: the tonic, coffee gum; he buys back what you carry), FORTUNES (arcana
//   readings that last the ride), CURIOS (relics and gear), and the BLACK MARKET behind its curtain.
// Stalls open as you spend here over every ride (a tarp comes off), and grow by a ware or two.
//
// Browsing: the camera glides round the hall from stall to stall (A/D, the arrows, a swipe, the
// gamepad's bumpers or d-pad, or a click on a stall); Ozymandias waddles along to each one. Hover (or
// W/S, 1-9) lifts a ware into a warm light with its price tag under it; a click (Enter, A) brings it
// into your hands, turning (drag to turn it), with its card: picture, name, one line, the price.
// BUY counts your coins across into his claws (real voxel coins, a clink each) and wraps the ware in
// brown paper and twine for your satchel. HAGGLE (H, Y) is a timing beat: a perfect cut is 30% off, a
// good one 15%, a miss makes it 20% dearer. NEW STOCK (R, X) rerolls a stall for a rising price.
// At his counter, SELL (E) lays out what you carry and he pays for it. ESC (B, a right-click, two
// fingers) steps back: ware, stall, hall, out of the door. Few words on screen: price tags, keycaps
// and the ware card; Ozymandias talks in floating Alagard beside his head.
import * as THREE from 'three';
import type { Ctx } from '../../Ctx';
import type { Input } from '../../../engine/Input';
import { RigInstance } from '../../../engine/voxel/Rig';
import { buildVoxelGeometry } from '../../../engine/voxel/Mesher';
import { makeVoxelMaterial, sharedVoxelMaterial, type VoxelMaterial } from '../../../engine/render/VoxelMaterial';
import { loadBazaarSet, meshOf, prop, type BazaarSet, type StallAnchor, type SetLamp, type SetBeam } from './BazaarSet';
import { buildRigGeo, type RigSpec } from '../../../engine/voxel/Rig';
import { clamp, damp, rnd } from '../../../engine/math/rand';
import { Particles } from '../../fx/Particles';
import { FloatText3D } from '../../fx/FloatText3D';
import { Voice } from '../../audio/Voice';
import { modelEntry } from '../../models/lookup';
import { Qte } from '../Qte';
import { registerArtKind, wareKey } from '../ItemArt';
import type { ShopUI, PixelTag } from '../ShopUI';
import type { StockBook, Ware } from '../Shop';
import { buildDisplay, Q_UP } from '../../scenes/hub/GunRack';
import * as BM from './BazaarModels';
import { Hints } from '../../meta/Save';
import { STALLS, Patron, arrangeStalls, rerollStall, rerollCost, sellables, isNightMarket, type StallId, type BazaarDeps } from '../../run/BazaarStock';

type Mood = 'neutral' | 'laugh' | 'squinty';
/** the merchant puppet (Shop's own, driving the tortoise_guy rig) */
export interface KeeperLike {
  update(dt: number): void;
  lookAt: THREE.Vector3 | null;
  say(m: Mood, d?: number): void;
  nod(): void;
  shake(): void;
  wave(d?: number): void;
  heaveKick(): void;
  headPos(o: THREE.Vector3): THREE.Vector3;
  coinPoint(o: THREE.Vector3): THREE.Vector3;
}
export interface BazaarLines {
  poor: string[];
  thanks: string[];
  bye: string[];
  sold: Record<string, string[]>;
  comment: Record<string, string[]>;
}
export interface BazaarHost {
  ctx: Ctx;
  input: Input;
  ui: ShopUI;
  book: StockBook;
  /** a puppet for a keeper rig */
  puppet(rig: RigInstance): KeeperLike;
  lines: BazaarLines;
}
export interface BazaarVisit {
  /** the shop's own shelf this restock (Missions.wares) */
  base: Ware[];
  deps: BazaarDeps;
  /** Ozymandias's rig on the porch (his geometry is shared) */
  keeper: RigInstance | null;
  onClose(): void;
}

// what he says in here (his own voice, Shop.ts has the rest)
const SAY = {
  hello: ['Welcome inside Gobi. Bigger than it looks. Hrrm.', 'The whole bazaar, little bones. Take your time.', 'Mind the roots. The tree drinks from up there.'],
  night: ['The night market. Different crowd. Different prices.', 'Lamps lit. The black curtain might open tonight.'],
  reroll: ['Fresh from the back.', 'Hrrm. Let me dig.', 'Something else, then.', 'Gobi, hold still. I am rummaging.'],
  perfect: ['Hrrm! Thirty off. You have done this before.', 'Fine, fine. For you, a pharaoh\'s price.'],
  good: ['A little off. A little.', 'Hrrm. Fifteen off. Do not tell Gobi.'],
  fail: ['Rude. Now it costs more.', 'Haggle badly, pay dearly. Hrrm.'],
  once: ['Once is enough, little bones.', 'We already danced that dance.'],
  sell: ['I will find it a good home.', 'Hrrm. Used, but honest.', 'Done. Gobi will carry it a while.'],
  nothing: ['Empty pockets. Nothing to sell me.', 'You carry nothing I want. Hrrm.'],
  blackShut: ['The curtain stays shut today. Come back at night.', 'Not now. The black market keeps odd hours.'],
  reveal: ['Hrrm. A good customer earns a bigger shop.', 'You spend like a pharaoh. Another stall for you.'],
  bye: ['Safe roads, little bones.', 'Come back richer. Gobi will be about.'],
  locked: (n: number, name: string) => `Spend ${n} more with me and the ${name.toLowerCase()} opens. Hrrm.`,
};

interface Item {
  ware: Ware;
  st: Stall;
  slot: number;
  holder: THREE.Group;
  inner: THREE.Group;
  /** its resting place on the stall (stall frame) */
  rest: THREE.Vector3;
  size: number;
  h: number;
  tag: PixelTag;
  lift: number;
  pop: number;
  spin: number;
  sold: boolean;
  gone: boolean;
  art: string | null;
  /** the put-back tween after it was in the hands */
  backT?: number;
  backFrom?: THREE.Vector3;
  backS?: number;
}
interface Stall {
  id: StallId;
  /** the set's anchor for it (its frame, slots, camera, keeper spot, curtains, cover) */
  anchor: StallAnchor;
  root: THREE.Object3D;
  slots: BM.Slot[];
  sell?: BM.Slot[];
  items: Item[];
  /** world points */
  cam: THREE.Vector3;
  look: THREE.Vector3;
  keeper: THREE.Vector3;
  keeperYaw: number;
  tarp: THREE.Object3D | null;
  tarpT: number;
  curtains: THREE.Object3D[];
  curtainK: number;
  lockTag: PixelTag | null;
  center: THREE.Vector3;
  /** where the tarp sat before it flew off */
  tarpHome?: THREE.Vector3;
}

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
/** the keeper's words: one line's height (m) before speechAt sizes it for the screen */
const SPEECH = 0.1;
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const smoother = (t: number) => {
  t = clamp(t, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

let kinds = false;
function registerKinds() {
  if (kinds) return;
  kinds = true;
  registerArtKind('arcana', BM.arcanaArt);
}

export class Bazaar {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.05, 70);
  private state: 'shut' | 'opening' | 'open' | 'closing' = 'shut';
  private built = false;
  private visit: BazaarVisit | null = null;
  private particles = new Particles();
  private stalls: Stall[] = [];
  private byId = new Map<StallId, Stall>();
  /** -1: the hall; otherwise the stall index */
  private cur = -1;
  private focus = -1;
  private hovered: Item | null = null;
  private inspect: Item | null = null;
  private sellMode = false;
  private busy = 0;
  private haggling = false;
  private t = 0;
  // the camera: where it is and where it is gliding to
  private cam = { pos: new THREE.Vector3(0, 1.8, 7.6), look: new THREE.Vector3(0, 1.4, 0), fov: 60 };
  private glide: { from: { pos: THREE.Vector3; look: THREE.Vector3; fov: number }; to: { pos: THREE.Vector3; look: THREE.Vector3; fov: number }; t: number; T: number } | null = null;
  // the inspected ware in the hands
  private turn = 0;
  private turnV = 0;
  private dragX = -1;
  // Ozymandias
  private keeper: { rig: RigInstance; p: KeeperLike; pos: THREE.Vector3; yaw: number; to: THREE.Vector3; toYaw: number; walk: number; ph: number } | null = null;
  private speech: FloatText3D | null = null;
  private speechT = 0;
  private fading: FloatText3D[] = [];
  private queued: { text: string; mood: Mood; at: number } | null = null;
  // light
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private set!: BazaarSet;
  private lamps: SetLamp[] = [];
  private glow!: THREE.PointLight;
  /**
   * How the ware in your hands is lit (so paper and card art read, never a glowing slab): the key light's
   * illuminance on it whatever its distance, how far the room's sun and lamps fall back, the bloom left.
   */
  readonly inspectLight = { key: 1.0, room: 0.25, bloom: 0.15 };
  /** 0 the room's light, 1 the inspect light */
  private litK = 0;
  private sunI = 2.7;
  private glowAt = new THREE.Vector3();
  private redLight!: THREE.PointLight;
  private ballLight!: THREE.PointLight;
  private beams: SetBeam[] = [];
  private night = false;
  // buy theatre: coins and the parcel
  private coins!: THREE.InstancedMesh;
  private flights: { from: THREE.Vector3; to: THREE.Vector3; t: number; delay: number; T: number; spin: number; arc: number; clink: number }[] = [];
  private parcel!: THREE.Mesh;
  private toss: { from: THREE.Vector3; t: number; item: Item | null; whoosh?: boolean } | null = null;
  private reveals: StallId[] = [];
  private keys: { cap: string; text: string; act: () => void }[] = [];
  private pad = { prev: [] as boolean[], ax: 0, ay: 0, down: [] as string[] };
  private gradeSaved: Record<string, number> | null = null;
  private postSaved: { strength?: number; threshold?: number; vignette?: number } = {};
  private worldCam: THREE.Camera | null = null;
  private worldScene: THREE.Scene | null = null;

  constructor(private host: BazaarHost) {
    registerKinds();
    (window as unknown as { __bazaar?: Bazaar }).__bazaar = this; // dev handle
  }

  get isOpen() {
    return this.state !== 'shut';
  }

  // ======================================================================= open / close
  async open(v: BazaarVisit) {
    if (this.state !== 'shut') return;
    const { ctx } = this.host;
    const eng = ctx.engine;
    this.state = 'opening';
    this.visit = v;
    const first = !this.built;
    await eng.fadeOut(first ? 0.35 : 0.3, '#000', first ? { loading: 'Into the bazaar' } : {});
    try {
      if (this.warming) await this.warming;
      if (!this.built) await this.build();
      this.night = isNightMarket(ctx.run.wave);
      this.light();
      this.stock(v);
      this.makeKeeper(v);
    } catch (e) {
      console.error('[bazaar] build failed', e);
      this.state = 'shut';
      void eng.fadeIn(0.3);
      throw e;
    }
    // the ride's own grade (a hit's red, poison, the dash's blur) stays outside
    const post: any = eng.post;
    this.gradeSaved = {};
    for (const k of ['uDamage', 'uPoison', 'uRadial', 'uDesat', 'uSpirit', 'uCA']) {
      if (!post?.u?.[k]) continue;
      this.gradeSaved[k] = post.u[k].value;
      post.u[k].value = 0;
    }
    if (post?.bloom) {
      this.postSaved.strength = post.bloom.strength;
      this.postSaved.threshold = post.bloom.threshold;
      post.bloom.strength = 0.14;
      post.bloom.threshold = 0.92;
    }
    if (post?.u?.uVignette) {
      this.postSaved.vignette = post.u.uVignette.value;
      post.u.uVignette.value = 0.38;
    }
    this.worldScene = post.renderPass?.scene ?? null;
    this.worldCam = post.renderPass?.camera ?? null;
    eng.post.setSceneCamera(this.scene, this.camera);
    this.host.ui.camera = this.camera;
    this.host.ui.terse = !Hints.visit('bazaar', 3); // the key words go after the first visits
    eng.letterbox(false, 0.2);
    // in through the door: the camera glides from the doorway to the hall view
    this.cur = -1;
    this.focus = -1;
    this.inspect = this.hovered = null;
    this.sellMode = false;
    const dz = this.set.door;
    this.cam.pos.set(dz.x, 1.65, dz.z + 0.6);
    this.cam.look.set(0, 1.5, 0);
    this.cam.fov = 58;
    this.glideTo(this.hallView(), 1.1);
    Patron.visit();
    this.reveals = Patron.unseen();
    this.say(rnd.pick(this.night ? SAY.night : SAY.hello), 'laugh', 0.9);
    ctx.sfx('door_creak', null, 0.5, 0.9);
    this.state = 'open';
    this.busy = 0.5;
    void eng.fadeIn(first ? 0.6 : 0.4);
  }

  /** out of the door: the camera goes to the doorway, the fade, and the world again */
  private async leave() {
    if (this.state !== 'open') return;
    this.state = 'closing';
    const { ctx } = this.host;
    const eng = ctx.engine;
    this.inspect = null;
    this.say(rnd.pick(SAY.bye), 'laugh');
    this.keeper?.p.wave(1.8);
    const dz = this.set.door;
    this.glideTo({ pos: new THREE.Vector3(dz.x, 1.7, dz.z - 0.6), look: new THREE.Vector3(dz.x, 1.55, dz.z + 4), fov: 56 }, 1.1);
    ctx.sfx('door_creak', null, 0.45, 1.05);
    await new Promise<void>((r) => eng.tweens.after(0.75, r, true));
    await eng.fadeOut(0.35, '#000');
    this.shutDown();
    void eng.fadeIn(0.45);
    const v = this.visit;
    this.visit = null;
    v?.onClose();
  }

  /** everything back as it was outside */
  private shutDown() {
    const eng = this.host.ctx.engine;
    const post: any = eng.post;
    if (this.gradeSaved) {
      for (const [k, val] of Object.entries(this.gradeSaved)) if (post?.u?.[k]) post.u[k].value = val;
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
    if (this.worldScene && this.worldCam) eng.post.setSceneCamera(this.worldScene, this.worldCam);
    this.host.ui.camera = this.host.ctx.camera;
    const ui = this.host.ui;
    ui.card = null;
    ui.hint = null;
    for (const s of this.stalls) {
      for (const it of s.items) it.tag.dispose();
      s.lockTag?.dispose();
      s.lockTag = null;
    }
    this.clearSpeech();
    this.flights.length = 0;
    this.coins.count = 0;
    this.toss = null;
    this.parcel.visible = false;
    for (const c of this.pad.down) this.host.input.release(c);
    this.pad.down.length = 0;
    if (this.keeper) {
      this.keeper.rig.root.removeFromParent();
      this.keeper = null;
    }
    this.state = 'shut';
  }

  /** the shop is torn down with the ride */
  dispose() {
    if (this.state !== 'shut') this.shutDown();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.ShaderMaterial)?.isShaderMaterial) (m.material as THREE.Material).dispose();
    });
    this.particles.group.removeFromParent();
  }

  // ======================================================================= the build
  private warming: Promise<void> | null = null;
  /**
   * Build the hall ahead of the visit (the shop calls it while Gobi arrives and you talk), a piece a frame, and
   * have its shaders compiled off the main path where the browser can: walking in then never stalls a frame.
   */
  prewarm() {
    if (this.built || this.warming) return;
    this.warming = (async () => {
      try {
        await this.build();
        const r = this.host.ctx.engine.renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> };
        this.scene.updateMatrixWorld(true);
        if (r.compileAsync) await r.compileAsync(this.scene, this.camera).catch(() => undefined);
      } catch (e) {
        console.warn('[bazaar] prewarm failed', e);
      } finally {
        this.warming = null;
      }
    })();
  }

  private async build() {
    const s = this.scene;
    s.fog = new THREE.Fog(0x2a1c12, 16, 40);
    this.hemi = new THREE.HemisphereLight(0xffe2b8, 0x4a3020, 0.6);
    s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
    const S = BM.HALL.SUN;
    this.sun.position.copy(S).multiplyScalar(-22); // (aimed again along the set's sun once it is built)
    this.sun.target.position.set(0, 0, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    const sc = this.sun.shadow.camera;
    sc.left = -10;
    sc.right = 10;
    sc.top = 10;
    sc.bottom = -10;
    sc.near = 4;
    sc.far = 44;
    s.add(this.sun, this.sun.target);
    s.add(this.particles.group);
    // ---- the set (the voxel stand-in, or a glTF set built in Blender: ui/bazaar/BazaarSet)
    const set = (this.set = await loadBazaarSet());
    s.add(set.root);
    sc.left = sc.bottom = -set.shadow;
    sc.right = sc.top = set.shadow;
    sc.updateProjectionMatrix();
    this.lamps = set.lamps;
    this.beams = set.beams;
    this.brazier = set.fires;
    for (const A of Object.values(set.stalls)) this.adoptStall(A);
    this.stalls.sort((p, q) => STALL_IDS.indexOf(p.id) - STALL_IDS.indexOf(q.id));
    // the warm light over what you look at, the black market's red lantern, the crystal ball's glow
    this.glow = new THREE.PointLight(0xffd090, 0, 1.8, 2);
    s.add(this.glow);
    this.redLight = new THREE.PointLight(0xff3050, 0, 3.6, 2);
    const bl = set.stalls.black;
    if (bl.points.lantern) bl.root.add(this.redLight), this.redLight.position.copy(bl.points.lantern);
    this.ballLight = new THREE.PointLight(0xa070ff, 0.9, 2.2, 2);
    const ft = set.stalls.fortune;
    if (ft.points.ball) ft.root.add(this.ballLight), this.ballLight.position.copy(ft.points.ball);
    // ---- coins and the parcel
    const ce = modelEntry('gold_coin')?.() as { model?: never; voxelSize?: number } | undefined;
    const cg = ce?.model ? buildVoxelGeometry(ce.model, { voxelSize: ce.voxelSize ?? 1 / 96, pivot: 'center' }) : new THREE.BufferGeometry();
    this.coins = new THREE.InstancedMesh(cg, sharedVoxelMaterial, 32);
    this.coins.count = 0;
    this.coins.frustumCulled = false;
    s.add(this.coins);
    this.parcel = meshOf(BM.parcel());
    this.parcel.visible = false;
    s.add(this.parcel);
    this.sun.position.copy(set.sun).multiplyScalar(-22);
    this.built = true;
  }
  private brazier: THREE.Vector3[] = [];

  /** the cover comes off: the set's own one is hidden (and put back for next time), a thrown tarp goes */
  private dropTarp(st: Stall) {
    const t = st.tarp;
    if (!t) return;
    st.tarp = null;
    if (t === st.anchor.cover) {
      t.visible = false;
      if (st.tarpHome) t.position.copy(st.tarpHome);
      t.rotation.z = 0;
      t.scale.setScalar(1);
    } else t.removeFromParent();
  }

  /** the shop's own record for a stall of the set (world points from its anchor) */
  private adoptStall(A: StallAnchor) {
    const root = A.root;
    root.updateMatrixWorld(true);
    const rootYaw = new THREE.Euler().setFromQuaternion(root.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
    if (A.cover) A.cover.visible = false;
    const st: Stall = {
      id: A.id, anchor: A, root, slots: A.slots, sell: A.sell, items: [],
      cam: root.localToWorld(A.cam.clone()), look: root.localToWorld(A.look.clone()),
      keeper: root.localToWorld(A.keeper.clone()), keeperYaw: rootYaw + A.keeperYaw,
      tarp: null, tarpT: 0, curtains: A.curtains, curtainK: 0, lockTag: null, center: root.localToWorld(new THREE.Vector3(0, 1.2, 0)),
    };
    if (A.points.tray) this.tray.copy(root.localToWorld(A.points.tray.clone()));
    this.stalls.push(st);
    this.byId.set(A.id, st);
  }
  private tray = new THREE.Vector3();

  /** day or night: the sun or the moon through the cracks, the lamps, the sky in the cracks and the door */
  private light() {
    const n = this.night;
    this.scene.background = new THREE.Color(n ? 0x18223c : 0xffe6b8);
    (this.scene.fog as THREE.Fog).color.set(n ? 0x141820 : 0x2a1c12);
    this.sun.color.set(n ? 0x9ab4ff : 0xfff0d0);
    this.sunI = n ? 0.9 : 2.7;
    this.sun.intensity = this.sunI;
    this.hemi.color.set(n ? 0x8a9ac8 : 0xffe2b8);
    this.hemi.groundColor.set(n ? 0x2a2030 : 0x4a3020);
    this.hemi.intensity = n ? 0.42 : 0.62;
    for (const b of this.beams) {
      (b.mat.uniforms.uColor.value as THREE.Color).setRGB(n ? 0.55 : 1.0, n ? 0.68 : 0.82, n ? 1.0 : 0.55);
      b.mat.uniforms.uAmt.value = n ? 0.32 : 0.5;
    }
    for (const l of this.lamps) l.light.color.set(n ? 0xffa858 : 0xffa050);
  }

  // ======================================================================= the stock on the stalls
  private stock(v: BazaarVisit) {
    const book = this.host.book;
    if (!book.stalls) book.stalls = arrangeStalls(v.base, v.deps, { arcanaOwned: book.arcanaOwned, black: book.black });
    for (const st of this.stalls) this.fill(st);
  }

  /** set out a stall's wares (and its tarp, its curtains, its locked tag) */
  private fill(st: Stall, pop = false) {
    for (const it of st.items) {
      it.tag.dispose();
      it.holder.removeFromParent();
    }
    st.items = [];
    st.lockTag?.dispose();
    st.lockTag = null;
    const open = Patron.isOpen(st.id);
    const unseen = this.reveals.includes(st.id);
    // a stall still shut (or about to be revealed) wears its tarp
    if (!open || unseen) {
      if (!st.tarp && st.id !== 'black') {
        st.tarp = st.anchor.cover ?? this.set.tarp();
        st.tarp.visible = true;
        if (!st.tarp.parent) st.root.add(st.tarp);
        st.tarpHome = st.tarp.position.clone();
      }
      if (!open) {
        st.lockTag = this.host.ui.tag();
        st.lockTag.anchor.copy(st.root.localToWorld(_v.set(0, 1.0, 0.75)));
      }
      if (!open || st.id !== 'black') return;
    }
    if (st.tarp && open && !unseen) {
      this.dropTarp(st);
    }
    const wares = this.sellMode && st.id === 'counter' ? sellables(this.visit!.deps) : (this.host.book.stalls?.[st.id] ?? []);
    if (st.id === 'black' && !this.host.book.black) return;
    const slots = this.sellMode && st.id === 'counter' ? st.sell! : st.slots;
    wares.forEach((w, i) => {
      if (i >= slots.length) return;
      const it = this.place(st, w, i, slots[i]);
      if (pop) it.pop = -0.12 * i;
      st.items.push(it);
    });
  }

  /** a ware set out on its slot as its real model */
  private place(st: Stall, w: Ware, i: number, sl: BM.Slot): Item {
    const holder = new THREE.Group();
    const inner = new THREE.Group();
    holder.add(inner);
    st.root.add(holder);
    let size = sl.size, h = size, rest = sl.at.clone(), art: string | null = w.art ?? wareKey(w.id, w.model);
    const disp = w.display ?? (w.id === 'card' ? 'arcana:back' : '');
    try {
      if (disp.startsWith('gun:') && sl.rack) {
        const d = buildDisplay(disp.slice(4) as 'shotgun' | 'tommy');
        if (d) {
          d.hold.quaternion.copy(Q_UP);
          const box = new THREE.Box3().setFromObject(d.hold);
          const k = 0.92 / Math.max(0.1, box.getSize(_v).y);
          d.hold.scale.setScalar(k);
          box.setFromObject(d.hold);
          d.hold.position.sub(box.getCenter(_v));
          inner.add(d.hold);
          rest = sl.rack.clone();
          size = 0.92;
          h = 0;
          art = 'gun:' + disp.slice(4);
        }
      } else if (disp.startsWith('arcana:')) {
        const card = BM.arcanaCard(disp.slice(7), sharedVoxelMaterial);
        card.scale.setScalar(size / 0.44);
        card.position.y = 0.035 + size / 2;
        card.rotation.x = -0.18;
        inner.add(card);
        h = size;
        art = disp;
      } else {
        const keys = [w.model, disp === 'scroll:gold' ? 'rite_scroll_gold' : disp === 'scroll:blue' ? 'rite_scroll_blue' : '', 'bottle_1'].filter(Boolean);
        for (const key of keys) {
          const m = prop(key);
          if (!m) continue;
          const bb = m.geometry.boundingBox!;
          const sz = bb.getSize(_v);
          const k = Math.min(3, size / Math.max(0.04, sz.x, sz.y, sz.z));
          m.scale.setScalar(k);
          h = sz.y * k;
          // a scroll lies on its side
          if (disp.startsWith('scroll:')) {
            m.rotation.z = Math.PI / 2;
            m.position.y = (sz.x * k) / 2;
            h = sz.x * k;
          }
          inner.add(m);
          break;
        }
      }
    } catch (e) {
      console.warn('[bazaar] ware', w.id, e);
    }
    holder.position.copy(rest);
    inner.rotation.y = (rnd.next() - 0.5) * 0.5;
    const tag = this.host.ui.tag();
    const it: Item = { ware: w, st, slot: i, holder, inner, rest, size, h, tag, lift: 0, pop: 1, spin: inner.rotation.y, sold: this.host.book.isSold(w), gone: false, art };
    if (it.sold) {
      it.gone = true;
      holder.visible = false;
    }
    this.inkTag(it);
    return it;
  }

  /** the tag's figures: the price today, DEAL, red when you are short, SOLD */
  private inkTag(it: Item) {
    const book = this.host.book;
    const price = book.price(it.ware);
    it.tag.set({ price, short: '', deal: !it.ware.sell && it.ware.id === book.deal && price < it.ware.price, sold: it.sold, dear: !it.ware.sell && this.host.ctx.run.gold < price });
  }

  // ======================================================================= Ozymandias
  private makeKeeper(v: BazaarVisit) {
    if (this.keeper) this.keeper.rig.root.removeFromParent();
    this.keeper = null;
    const tmpl = v.keeper;
    let rig = this.keeperRig;
    // one rig for every visit (its geometry is the porch rider's; its own material for his blinks)
    if (!rig || (tmpl && rig.geo !== tmpl.geo)) {
      let geo = tmpl?.geo ?? null;
      if (!geo) {
        const spec = modelEntry('tortoise_guy')?.() as RigSpec | undefined;
        if (spec?.parts) geo = buildRigGeo(spec, 'tortoise_guy:bazaar');
      }
      if (!geo) return;
      rig = new RigInstance(geo, { material: (this.keeperMat ??= makeVoxelMaterial()), castShadow: true });
      // he is a small tortoise among the stalls: about 1.4 m in his hat
      rig.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(rig.root);
      rig.root.scale.setScalar(clamp(1.4 / Math.max(0.2, bb.max.y - bb.min.y), 0.25, 1.2));
      this.keeperRig = rig;
      this.keeperP = this.host.puppet(rig);
    }
    const p = this.keeperP!;
    const c = this.byId.get('counter')!;
    const pos = c.keeper.clone();
    rig.root.position.copy(pos);
    rig.root.rotation.y = c.keeperYaw;
    this.scene.add(rig.root);
    this.keeper = { rig, p, pos, yaw: c.keeperYaw, to: pos.clone(), toYaw: c.keeperYaw, walk: 0, ph: 0 };
  }
  private keeperRig: RigInstance | null = null;
  private keeperP: KeeperLike | null = null;
  private keeperMat: VoxelMaterial | null = null;

  /** he waddles round the hall to a stall (along the ring, not through the middle) */
  private keeperTo(st: Stall) {
    const k = this.keeper;
    if (!k) return;
    k.to.copy(st.keeper);
    k.toYaw = st.keeperYaw;
  }

  private updateKeeper(h: number) {
    const k = this.keeper;
    if (!k) return;
    const d = _v.copy(k.to).sub(k.pos);
    d.y = 0;
    const dist = d.length();
    let walking = 0;
    if (dist > 0.04) {
      // round the ring: aim a little toward the outside of the straight line through the middle
      const mid = _a.copy(k.pos).add(k.to).multiplyScalar(0.5);
      const ml = Math.hypot(mid.x, mid.z), want = Math.max(ml, 4.6);
      if (ml > 0.01 && dist > 1.2) mid.multiplyScalar(want / ml);
      const aim = dist > 1.2 ? _b.copy(mid).sub(k.pos) : _b.copy(d);
      aim.y = 0;
      aim.normalize();
      const step = Math.min(dist, 1.15 * h * (1 + Math.min(1, dist / 3)));
      k.pos.addScaledVector(aim, step);
      k.yaw += wrapPi(Math.atan2(aim.x, aim.z) - k.yaw) * Math.min(1, h * 6);
      walking = 1;
    } else k.yaw += wrapPi(k.toYaw - k.yaw) * Math.min(1, h * 4);
    k.walk = damp(k.walk, walking, 8, h);
    k.ph += h * 8.5 * k.walk;
    k.rig.root.position.copy(k.pos);
    k.rig.root.position.y += Math.abs(Math.sin(k.ph)) * 0.035 * k.walk;
    k.rig.root.rotation.set(0.04 * k.walk, k.yaw, Math.sin(k.ph) * 0.085 * k.walk);
    // he watches what you look at, or you
    k.p.lookAt = this.inspect ? this.camera.position : this.hovered ? this.hovered.holder.getWorldPosition(_c) : this.camera.position;
    k.p.update(h);
  }

  // ======================================================================= speech
  private say(text: string, mood: Mood = 'neutral', delay = 0) {
    if (delay > 0) {
      this.queued = { text, mood, at: this.t + delay };
      return;
    }
    const k = this.keeper;
    if (this.speech) {
      this.speech.show(false);
      this.fading.push(this.speech);
      this.speech = null;
    }
    if (!k) return;
    const head = k.p.headPos(_v);
    // (sized on screen every frame: see speechAt)
    const ft = new FloatText3D(text, { size: SPEECH, px: 56, cps: 42, wrap: 26, hdr: 1.0 });
    ft.anchor.copy(head);
    this.speechAt(ft, head);
    this.scene.add(ft.mesh);
    this.speech = ft;
    this.speechT = 1.8 + text.length / 38;
    k.p.say(mood, text.length / 40 + 0.3);
  }
  private clearSpeech() {
    for (const f of [...this.fading, ...(this.speech ? [this.speech] : [])]) {
      f.mesh.removeFromParent();
      f.dispose();
    }
    this.fading = [];
    this.speech = null;
    this.queued = null;
  }
  /**
   * His words beside his head, facing the lens, at one size on screen wherever he stands (the far counter in
   * the hall view included: a line is about 4.6% of the view's height) and always inside the frame.
   */
  private speechAt(ft: FloatText3D, head: THREE.Vector3) {
    const cam = this.camera;
    const d = Math.max(0.5, head.distanceTo(cam.position));
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    ft.zoom = (2 * d * tanH * 0.046) / SPEECH;
    const w = ft.width, ht = ft.height;
    const nx = _b.copy(head).project(cam).x;
    const side = nx > 0.25 ? -1 : 1;
    const right = _a.set(1, 0, 0).applyQuaternion(cam.quaternion);
    ft.anchor.copy(head).addScaledVector(right, side * (0.12 * ft.zoom + w * 0.5));
    ft.anchor.y += 0.18 + ht * 0.5;
    // keep the whole line on screen (clear of the key caps along the bottom)
    const p = _b.copy(ft.anchor).project(cam);
    if (p.z > 1) return;
    const hx = (w * 0.5) / (d * tanH * cam.aspect), hy = (ht * 0.5) / (d * tanH);
    const x = clamp(p.x, -0.95 + hx, 0.95 - hx), y = clamp(p.y, -0.62 + hy, 0.9 - hy);
    if (x !== p.x || y !== p.y) ft.anchor.copy(p.set(x, y, p.z).unproject(cam));
  }
  private updateSpeech(h: number) {
    const q = this.queued;
    if (q && this.t >= q.at) {
      this.queued = null;
      this.say(q.text, q.mood);
    }
    const k = this.keeper, cam = this.camera;
    if (this.speech && k) {
      this.speechT -= h;
      if (this.speechT <= 0) {
        this.speech.show(false);
        this.fading.push(this.speech);
        this.speech = null;
      } else {
        this.speechAt(this.speech, k.p.headPos(_v));
        this.speech.update(h, cam, (c, i, s) => Voice.syllable('ozymandias', c, { index: i, text: s }));
      }
    }
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const f = this.fading[i];
      f.update(h, cam);
      if (f.visibleAmount < 0.02) {
        f.mesh.removeFromParent();
        f.dispose();
        this.fading.splice(i, 1);
      }
    }
  }

  // ======================================================================= the camera
  private hallView() {
    const H = this.set.hall;
    return { pos: H.pos.clone(), look: H.look.clone(), fov: H.fov };
  }
  private stallView(st: Stall) {
    return { pos: st.cam.clone(), look: st.look.clone(), fov: 48 };
  }
  private glideTo(to: { pos: THREE.Vector3; look: THREE.Vector3; fov: number }, T = 1.05) {
    this.glide = { from: { pos: this.cam.pos.clone(), look: this.cam.look.clone(), fov: this.cam.fov }, to, t: 0, T };
  }
  private updateCamera(h: number) {
    const g = this.glide;
    if (g) {
      g.t += h;
      const k = smoother(g.t / g.T);
      // round the middle of the hall (polar), so the lens never cuts through a stall
      const a0 = Math.atan2(g.from.pos.x, g.from.pos.z), a1 = Math.atan2(g.to.pos.x, g.to.pos.z);
      const r0 = Math.hypot(g.from.pos.x, g.from.pos.z), r1 = Math.hypot(g.to.pos.x, g.to.pos.z);
      const a = a0 + wrapPi(a1 - a0) * k, r = r0 + (r1 - r0) * k - Math.sin(k * Math.PI) * Math.min(1.2, Math.abs(wrapPi(a1 - a0)) * 0.9);
      this.cam.pos.set(Math.sin(a) * r, g.from.pos.y + (g.to.pos.y - g.from.pos.y) * k + Math.sin(k * Math.PI) * 0.25, Math.cos(a) * r);
      this.cam.look.lerpVectors(g.from.look, g.to.look, smoother(Math.min(1, (g.t / g.T) * 1.1)));
      this.cam.fov = g.from.fov + (g.to.fov - g.from.fov) * k;
      if (g.t >= g.T) this.glide = null;
    }
    const cam = this.camera;
    const eng = this.host.ctx.engine;
    cam.aspect = Math.max(0.3, eng.width / Math.max(1, eng.height));
    // a breath of hand-held drift
    const t = this.t;
    cam.position.copy(this.cam.pos).add(_v.set(Math.sin(t * 0.41) * 0.008, Math.sin(t * 0.53) * 0.006, 0));
    cam.lookAt(_a.copy(this.cam.look).add(_b.set(Math.sin(t * 0.31) * 0.01, Math.sin(t * 0.37) * 0.008, 0)));
    // a lean in while he haggles
    cam.fov = this.cam.fov - (this.haggling ? 4 : 0);
    // a tall-narrow screen keeps the stall's width in view
    if (cam.aspect < 1.3) cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * (1.3 / cam.aspect) ** 0.7));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }

  // ======================================================================= input
  private get stall(): Stall | null {
    return this.cur >= 0 ? this.stalls[this.cur] : null;
  }
  private goStall(i: number) {
    i = ((i % this.stalls.length) + this.stalls.length) % this.stalls.length;
    if (this.cur === i && !this.inspect) return;
    this.dropInspect();
    this.sellMode && this.setSell(false);
    this.cur = i;
    this.focus = -1;
    const st = this.stalls[i];
    this.glideTo(this.stallView(st), this.cur < 0 ? 1.1 : 0.95);
    this.keeperTo(st);
    this.host.ctx.sfx('card_hover', null, 0.35, 0.9);
    this.onArrive(st);
  }
  private goHall() {
    this.dropInspect();
    this.sellMode && this.setSell(false);
    this.cur = -1;
    this.focus = -1;
    this.glideTo(this.hallView(), 1.0);
    if (this.keeper) this.keeperTo(this.byId.get('counter')!);
  }
  /** he says a word as you come to a stall */
  private onArrive(st: Stall) {
    if (this.reveals.includes(st.id)) return;
    if (!Patron.isOpen(st.id)) {
      this.say(SAY.locked(Patron.toOpen(st.id), STALLS[st.id].name), 'squinty', 0.5);
      return;
    }
    if (st.id === 'black' && !this.host.book.black) {
      this.say(rnd.pick(SAY.blackShut), 'squinty', 0.5);
      return;
    }
    if (rnd.chance(0.45)) {
      const w = st.items.find((i) => !i.gone);
      if (w) this.comment(w.ware, 0.7);
    }
  }
  private comment(w: Ware, delay = 0) {
    const c = this.host.lines.comment;
    const pool = c[w.id] ?? (w.id.startsWith('gear_') ? c._gear : c._);
    if (pool?.length) this.say(rnd.pick(pool), rnd.chance(0.3) ? 'laugh' : 'neutral', delay);
  }

  private setSell(on: boolean) {
    this.sellMode = on;
    const c = this.byId.get('counter');
    if (!c) return;
    this.dropInspect();
    this.fill(c, true);
    if (on) {
      this.host.ctx.sfx('paper_flutter', null, 0.4, 1);
      if (!c.items.length) this.say(rnd.pick(SAY.nothing), 'squinty');
    }
  }

  /** the ray under the pointer */
  private ray(out: THREE.Ray) {
    const inp = this.host.input;
    const nx = (inp.mouseX / Math.max(1, window.innerWidth)) * 2 - 1, ny = -(inp.mouseY / Math.max(1, window.innerHeight)) * 2 + 1;
    out.origin.setFromMatrixPosition(this.camera.matrixWorld);
    out.direction.set(nx, ny, 0.5).unproject(this.camera).sub(out.origin).normalize();
    return out;
  }
  private itemUnder(r: THREE.Ray): Item | null {
    const st = this.stall;
    if (!st) return null;
    let best: Item | null = null, bd = 1e9;
    for (const it of st.items) {
      if (it.gone) continue;
      const c = it.holder.getWorldPosition(_v);
      c.y += it.h * 0.5;
      const rad = Math.max(0.13, it.size * 0.55);
      const t = _a.copy(c).sub(r.origin).dot(r.direction);
      if (t < 0) continue;
      const d = _b.copy(r.origin).addScaledVector(r.direction, t).distanceTo(c);
      if (d < rad && t < bd) (bd = t), (best = it);
    }
    return best;
  }
  private stallUnder(r: THREE.Ray): number {
    let best = -1, bd = 1e9;
    this.stalls.forEach((st, i) => {
      const t = _a.copy(st.center).sub(r.origin).dot(r.direction);
      if (t < 0) return;
      const d = _b.copy(r.origin).addScaledVector(r.direction, t).distanceTo(st.center);
      if (d < 1.45 && t < bd) (bd = t), (best = i);
    });
    return best;
  }

  /** the gamepad: its buttons press the shop's keys (A look/buy, B back, X new stock, Y haggle, bumpers and d-pad move) */
  private pollPad() {
    const inp = this.host.input;
    for (const c of this.pad.down) inp.release(c);
    this.pad.down.length = 0;
    const gp = (navigator.getGamepads?.() ?? []).find((g) => g && g.connected);
    if (!gp) return;
    const MAP: Record<number, string> = { 0: 'Enter', 1: 'Escape', 2: 'KeyR', 3: 'KeyH', 4: 'ArrowLeft', 5: 'ArrowRight', 14: 'ArrowLeft', 15: 'ArrowRight', 12: 'ArrowUp', 13: 'ArrowDown', 8: 'KeyE', 9: 'KeyT' };
    gp.buttons.forEach((b, i) => {
      const on = !!b?.pressed;
      if (on && !this.pad.prev[i] && MAP[i]) {
        inp.press(MAP[i]);
        this.pad.down.push(MAP[i]);
      }
      this.pad.prev[i] = on;
    });
    const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
    const edge = (v: number, was: number, neg: string, pos: string) => {
      const s = v > 0.6 ? 1 : v < -0.6 ? -1 : 0;
      if (s && s !== was) {
        inp.press(s > 0 ? pos : neg);
        this.pad.down.push(s > 0 ? pos : neg);
      }
      return s;
    };
    this.pad.ax = edge(ax, this.pad.ax, 'ArrowLeft', 'ArrowRight');
    this.pad.ay = edge(ay, this.pad.ay, 'ArrowUp', 'ArrowDown');
    // turn the ware in the hands with the right stick
    if (this.inspect) this.turnV += (gp.axes[2] ?? 0) * 0.25;
  }

  private handleInput() {
    const inp = this.host.input;
    const P = (c: string) => inp.wasPressed(c);
    const click = P('Mouse0');
    const st = this.stall;
    // a click on a keycap presses it
    if (click) {
      const k = this.host.ui.hintAt(inp.mouseX, inp.mouseY);
      if (k >= 0 && this.keys[k]) {
        this.host.ctx.sfx('card_pick', null, 0.4, 1.1);
        this.keys[k].act();
        return;
      }
    }
    if (P('KeyT')) return void this.leave();
    const back = P('Escape') || P('Mouse2') || P('Backspace');
    const r = this.ray(new THREE.Ray());
    // ---- a ware in the hands
    if (this.inspect) {
      const it = this.inspect;
      if (back) return this.dropInspect(true);
      if (P('Enter') || P('Space') || P('KeyB')) return this.buy(it);
      if (P('KeyH') || P('KeyY')) return void this.haggle(it);
      if (P('ArrowLeft') || P('KeyA')) return this.stepFocus(-1, true);
      if (P('ArrowRight') || P('KeyD')) return this.stepFocus(1, true);
      // drag to turn it; a click on it buys it
      if (inp.isDown('Mouse0')) {
        if (this.dragX >= 0) this.turnV += ((inp.mouseX - this.dragX) / Math.max(1, window.innerWidth)) * 9;
        this.dragX = inp.mouseX;
      } else this.dragX = -1;
      return;
    }
    // ---- the hall
    if (!st) {
      const hov = this.stallUnder(r);
      this.hoverStall = hov;
      if (back) return void this.leave();
      if (P('ArrowRight') || P('KeyD')) return this.goStall(this.lastStall + 1);
      if (P('ArrowLeft') || P('KeyA')) return this.goStall(this.lastStall - 1);
      if (P('Enter') || P('Space') || P('ArrowUp') || P('KeyW')) return this.goStall(this.lastStall);
      if (click && hov >= 0) return this.goStall(hov);
      return;
    }
    this.hoverStall = -1;
    // ---- at a stall
    if (back) return this.goHall();
    if (P('ArrowRight') || P('KeyD')) return this.goStall(this.cur + 1);
    if (P('ArrowLeft') || P('KeyA')) return this.goStall(this.cur - 1);
    if (P('KeyR') || P('KeyX')) return this.reroll(st);
    if ((P('KeyE') || P('KeyQ')) && st.id === 'counter') return this.setSell(!this.sellMode);
    const live = st.items.filter((i) => !i.gone);
    for (let d = 1; d <= 9; d++)
      if (P('Digit' + d) && live[d - 1]) {
        this.focus = st.items.indexOf(live[d - 1]);
        return this.pick(live[d - 1]);
      }
    if (P('ArrowDown') || P('KeyS')) return this.stepFocus(1, false);
    if (P('ArrowUp') || P('KeyW')) return this.stepFocus(-1, false);
    // the pointer hovers (the keyboard's pick holds until the mouse moves)
    const moved = Math.hypot(inp.mouseX - this.lastMouse[0], inp.mouseY - this.lastMouse[1]) > 2;
    this.lastMouse = [inp.mouseX, inp.mouseY];
    const under = this.itemUnder(r);
    if (moved || click) {
      if (under) this.focus = st.items.indexOf(under);
      else if (moved && !inp.touchDevice) this.focus = -1;
    }
    this.hovered = this.focus >= 0 ? st.items[this.focus] ?? null : null;
    if (this.hovered?.gone) this.hovered = null;
    if (this.hovered !== this.hoverWas) {
      if (this.hovered) {
        this.host.ctx.sfx('ui_hover', null, 0.28, 1.15);
        this.hovered.tag.kick(0.7);
        if (rnd.chance(0.25) && this.t - this.lastComment > 6) {
          this.lastComment = this.t;
          this.comment(this.hovered.ware);
        }
      }
      this.hoverWas = this.hovered;
    }
    if ((P('Enter') || P('Space')) && this.hovered) return this.pick(this.hovered);
    if (click && under) return this.pick(under);
    if (click && !under) {
      // a click on another stall goes there
      const s2 = this.stallUnder(r);
      if (s2 >= 0 && s2 !== this.cur) return this.goStall(s2);
    }
  }
  private hoverStall = -1;
  private hoverWas: Item | null = null;
  private lastComment = -10;
  private lastMouse: [number, number] = [0, 0];
  private get lastStall() {
    return this.lastCur >= 0 ? this.lastCur : this.stalls.findIndex((s) => s.id === 'counter');
  }
  private lastCur = -1;

  /** the next ware along (in the hands: the next one comes up) */
  private stepFocus(d: number, hands: boolean) {
    const st = this.stall;
    if (!st) return;
    const live = st.items.filter((i) => !i.gone);
    if (!live.length) return;
    const curIt = hands ? this.inspect : this.hovered;
    let k = curIt ? live.indexOf(curIt) : d > 0 ? -1 : live.length;
    k = (((k + d) % live.length) + live.length) % live.length;
    this.focus = st.items.indexOf(live[k]);
    if (hands) {
      this.dropInspect();
      this.pick(live[k]);
    }
  }

  /** bring a ware into the hands */
  private pick(it: Item) {
    if (it.gone) return;
    this.dropInspect();
    this.inspect = it;
    this.focus = it.st.items.indexOf(it);
    this.turn = it.inner.rotation.y;
    this.turnV = 1.2;
    this.host.ctx.sfx('card_flip', null, 0.4, 1.05);
    // it leaves the stall for the camera (its holder moves to the scene, world space)
    it.holder.getWorldPosition(this.pickFrom);
    this.pickT = 0;
    this.scene.attach(it.holder);
  }
  private pickFrom = new THREE.Vector3();
  private pickT = 0;
  /** put the ware back on its slot */
  private dropInspect(sound = false) {
    const it = this.inspect;
    if (!it) return;
    this.inspect = null;
    if (!it.gone) {
      it.st.root.attach(it.holder);
      it.backT = 0;
      it.backFrom = it.holder.position.clone();
      it.backS = it.holder.scale.x;
    }
    if (sound) this.host.ctx.sfx('card_hover', null, 0.3, 0.8);
  }

  // ======================================================================= buying, selling, haggling, rerolling
  private buy(it: Item) {
    const { ctx, book } = this.host;
    const w = it.ware;
    const price = book.price(w);
    if (!w.sell && ctx.run.gold < price) {
      ctx.sfx('ui_error', null, 0.8);
      this.say(rnd.pick(this.host.lines.poor), 'squinty');
      this.keeper?.p.shake();
      it.tag.kick(1.2);
      this.shake = 0.35;
      return;
    }
    if (!w.buy()) {
      ctx.sfx('ui_error', null, 0.8);
      this.say(w.sell ? 'Hrrm. It is not yours to sell any more.' : 'Your pockets are full, little bones. Use something first.', 'squinty');
      this.keeper?.p.shake();
      return;
    }
    const k = this.keeper;
    const hand = k ? k.p.coinPoint(new THREE.Vector3()) : this.tray.clone();
    const purse = this.purseAt(new THREE.Vector3());
    if (w.sell) {
      ctx.run.gold += price;
      this.coinFlight(hand, purse, Math.min(12, 3 + Math.round(price / 12)));
      this.say(rnd.pick(SAY.sell), 'laugh');
      k?.p.nod();
      ctx.sfx('scales', null, 0.5, 1);
      this.wrap(it, false);
      // what you carry changed: the counter lays out the rest
      this.host.ctx.engine.tweens.after(0.9, () => this.sellMode && this.fill(this.byId.get('counter')!), true);
      return;
    }
    ctx.run.gold -= price;
    book.soldW.add(w);
    book.sold.add(w.id);
    if (w.id.startsWith('arcana:')) book.arcanaOwned.add(w.id.slice(7));
    it.sold = true;
    this.inkTag(it);
    // the coins count across one by one into his claws (or the tray at his counter)
    this.coinFlight(purse, it.st.id === 'counter' ? this.tray : hand, Math.min(14, 3 + Math.round(price / 15)));
    ctx.sfx('gold_burst', null, 0.6, 1.1);
    const sl = this.host.lines.sold[w.id];
    this.say(rnd.pick(sl && rnd.chance(0.7) ? sl : this.host.lines.thanks), 'laugh', 0.25);
    k?.p.nod();
    this.wrap(it, true);
    // patronage: a stall may open
    const opened = Patron.spend(price);
    for (const id of opened) if (!this.reveals.includes(id)) this.reveals.push(id);
    for (const s of this.stalls) for (const o of s.items) if (o !== it) this.inkTag(o);
  }

  /** the ware wraps itself in brown paper and twine and drops into your satchel (or his, when sold) */
  private wrap(it: Item, mine: boolean) {
    const at = it.holder.getWorldPosition(new THREE.Vector3());
    it.gone = true;
    if (this.inspect === it) this.inspect = null;
    it.holder.visible = false;
    this.parcel.position.copy(at);
    this.parcel.scale.setScalar(0.01);
    this.parcel.visible = true;
    this.toss = { from: at, t: 0, item: mine ? it : null };
    this.tossTo = mine ? this.purseAt(new THREE.Vector3()) : this.keeper ? this.keeper.p.coinPoint(new THREE.Vector3()) : this.tray.clone();
    this.particles.emit({ pos: at, count: 14, spread: 0.6, up: 0.4, life: [0.4, 0.8], size: [0.025, 0.005], sprite: 'dot2', color: [0xffe8b0, 0xd8b070], additive: true, drag: 2.5 });
    this.host.ctx.sfx('paper_flutter', null, 0.55, 1.1);
  }
  private tossTo = new THREE.Vector3();

  /** where the hunter's purse is: just under the lens, a little to the left */
  private purseAt(out: THREE.Vector3) {
    const cam = this.camera;
    cam.getWorldDirection(_a);
    _b.set(1, 0, 0).applyQuaternion(cam.quaternion);
    return out.copy(cam.position).addScaledVector(_a, 0.55).addScaledVector(_b, -0.18).add(_c.set(0, -0.32, 0));
  }

  private coinFlight(from: THREE.Vector3, to: THREE.Vector3, n: number) {
    for (let i = 0; i < n; i++)
      this.flights.push({ from: from.clone().add(_v.set((rnd.next() - 0.5) * 0.06, 0, (rnd.next() - 0.5) * 0.06)), to: to.clone().add(_a.set((rnd.next() - 0.5) * 0.08, 0, (rnd.next() - 0.5) * 0.08)), t: 0, delay: i * 0.07, T: 0.5 + rnd.next() * 0.08, spin: 8 + rnd.next() * 8, arc: 0.35 + rnd.next() * 0.15, clink: i });
  }

  /** a timing beat on the price: perfect 30% off, good 15%, a miss 20% dearer (once per ware a restock) */
  private async haggle(it: Item) {
    const { book, ctx } = this.host;
    if (it.ware.sell || this.haggling) return;
    if (book.haggled.has(it.ware)) {
      this.say(rnd.pick(SAY.once), 'squinty');
      this.keeper?.p.shake();
      return;
    }
    const q = Qte.current;
    if (!q) return;
    this.haggling = true;
    this.keeper?.p.say('squinty', 1.5);
    const r = await q.run({ kind: 'bar', key: 'Mouse0', speed: 1.55, width: 0.15, duration: 3.2, noKiss: true, label: 'HAGGLE' });
    this.haggling = false;
    const f = r === 'perfect' ? 0.7 : r === 'good' ? 0.85 : 1.2;
    book.haggled.set(it.ware, f);
    Patron.haggled(r !== 'fail');
    this.inkTag(it);
    it.tag.kick(1.4);
    if (r === 'fail') {
      this.say(rnd.pick(SAY.fail), 'squinty');
      this.keeper?.p.shake();
      ctx.sfx('qte_fail', null, 0.5, 0.9);
    } else {
      this.say(rnd.pick(r === 'perfect' ? SAY.perfect : SAY.good), 'laugh');
      this.keeper?.p.nod();
      ctx.sfx('counter_clang', null, 0.4, 1.3);
      const p = it.holder.getWorldPosition(_v);
      this.particles.emit({ pos: p, count: r === 'perfect' ? 18 : 10, spread: 0.5, up: 0.3, life: [0.4, 0.9], size: [0.02, 0.004], sprite: 'dot2', color: [0xfff0a6, 0xe8b850], additive: true, drag: 2 });
    }
  }

  /** new stock on this stall, for a price that climbs each time this restock */
  private reroll(st: Stall) {
    const { book, ctx } = this.host;
    const v = this.visit;
    if (!v || st.id === 'counter' || !Patron.isOpen(st.id) || (st.id === 'black' && !book.black) || this.reveals.includes(st.id)) {
      ctx.sfx('ui_error', null, 0.6);
      return;
    }
    const n = book.rerolls[st.id] ?? 0;
    const cost = rerollCost(ctx, n);
    if (ctx.run.gold < cost) {
      ctx.sfx('ui_error', null, 0.8);
      this.say(rnd.pick(this.host.lines.poor), 'squinty');
      this.keeper?.p.shake();
      return;
    }
    this.dropInspect();
    ctx.run.gold -= cost;
    book.rerolls[st.id] = n + 1;
    const opened = Patron.spend(cost);
    for (const id of opened) if (!this.reveals.includes(id)) this.reveals.push(id);
    const have = book.stalls?.[st.id] ?? [];
    book.stalls![st.id] = rerollStall(st.id, have, (w) => book.isSold(w), v.deps, book);
    // the old wares go in a puff of dust, the new ones pop up one by one
    for (const it of st.items)
      if (!it.gone) {
        const p = it.holder.getWorldPosition(_v);
        this.particles.emit({ pos: p, count: 8, spread: 0.35, up: 0.25, life: [0.5, 1.0], size: [0.05, 0.12], sprite: 'smoke0', color: 0xd8c098, alpha: 0.4, drag: 2.5 });
      }
    this.fill(st, true);
    this.keeper?.p.heaveKick();
    this.say(rnd.pick(SAY.reroll), 'laugh');
    this.coinFlight(this.purseAt(new THREE.Vector3()), this.keeper ? this.keeper.p.coinPoint(new THREE.Vector3()) : this.tray.clone(), 3);
    ctx.sfx('chest_open', null, 0.45, 1.1);
  }

  /** a stall's tarp comes off (patronage opened it): the camera goes to it, the canvas flies up and away */
  private revealNext() {
    const id = this.reveals[0];
    const st = this.byId.get(id);
    if (!st) {
      this.reveals.shift();
      return;
    }
    const i = this.stalls.indexOf(st);
    if (this.cur !== i) {
      this.dropInspect();
      this.cur = i;
      this.glideTo(this.stallView(st), 1.1);
      this.keeperTo(st);
    }
    this.revealing = { st, t: 0 };
    this.busy = 2.4;
  }
  private revealing: { st: Stall; t: number; burst?: boolean } | null = null;
  /** every tarp still to come off goes at once, and the camera settles on the hall with its keys */
  private skipReveals() {
    for (let n = 0; n < 12 && (this.revealing || this.reveals.length); n++) {
      if (!this.revealing) {
        const id = this.reveals[0];
        const st = this.byId.get(id);
        if (!st) {
          this.reveals.shift();
          continue;
        }
        this.revealing = { st, t: 0 };
      }
      const R = this.revealing!;
      R.burst = true;
      if (R.st.tarp) this.dropTarp(R.st);
      R.t = 2;
      this.updateReveal(0);
    }
    this.busy = 0;
    this.goHall();
  }
  private updateReveal(h: number) {
    const R = this.revealing;
    if (!R) return;
    R.t += h;
    const st = R.st;
    if (R.t > 1.0 && st.tarp) {
      const k = (R.t - 1.0) / 0.8;
      st.tarp.position.y = (st.tarpHome?.y ?? 0) + k * k * 2.2;
      st.tarp.rotation.z = k * 0.5;
      st.tarp.scale.setScalar(Math.max(0.01, 1 - k * 0.7));
      if (!R.burst) {
        R.burst = true;
        this.host.ctx.sfx('loot_reveal', null, 0.6, 1);
        this.say(rnd.pick(SAY.reveal), 'laugh');
        this.keeper?.p.wave(1.6);
        const c = st.root.localToWorld(_v.set(0, 1.1, 0.2));
        this.particles.emit({ pos: c, count: 40, spread: 1.4, up: 0.6, jitter: 0.8, life: [0.6, 1.4], size: [0.03, 0.005], sprite: 'dot2', color: [0xfff0a6, 0xe8b850, 0xffd27a], additive: true, drag: 1.6 });
        this.particles.emit({ pos: st.root.localToWorld(_a.set(0, 0.2, 0.4)), count: 16, spread: 0.8, up: 0.3, life: [0.8, 1.6], size: [0.15, 0.4], sprite: 'smoke0', color: 0xd8c098, alpha: 0.35, drag: 2 });
      }
      if (k >= 1) this.dropTarp(st);
    }
    if (R.t > 1.9) {
      this.reveals.shift();
      Patron.markSeen(st.id);
      const book = this.host.book;
      if (book.stalls && !book.stalls[st.id].length && this.visit && st.id !== 'black') book.stalls[st.id] = rerollStall(st.id, [], () => false, this.visit.deps, book);
      if (st.id === 'black' && book.stalls && !book.black) book.black = true;
      if (st.id === 'black' && book.stalls && !book.stalls.black.length && this.visit) book.stalls.black = rerollStall('black', [], () => false, this.visit.deps, book);
      this.fill(st, true);
      this.revealing = null;
    }
  }

  // ======================================================================= the frame
  private shake = 0;
  update(rdt: number) {
    // (nothing to tick until the hall is built and the doors are open)
    if (this.state === 'shut' || this.state === 'opening') return;
    const h = Math.min(rdt, 0.05);
    this.t += h;
    this.busy = Math.max(0, this.busy - h);
    this.shake = Math.max(0, this.shake - h);
    if (this.state === 'open') {
      this.pollPad();
      // (a tarp coming off never holds the keys: Esc, a click or Space finishes the reveals at once)
      if ((this.revealing || this.reveals.length) && this.t > 0.3) {
        const inp = this.host.input;
        if (inp.wasPressed('Escape') || inp.wasPressed('Space') || inp.wasPressed('Mouse0') || inp.wasPressed('Mouse2') || inp.wasPressed('Enter')) this.skipReveals();
      }
      if (!this.busy && !this.haggling && !this.toss && !this.revealing) {
        if (this.reveals.length) this.revealNext();
        else this.handleInput();
      }
      if (this.stall) this.lastCur = this.cur;
    }
    this.updateReveal(h);
    this.updateCamera(h);
    this.updateItems(h);
    this.updateKeeper(h);
    this.updateFx(h);
    this.updateSpeech(h);
    this.updateUi(h);
  }

  private updateItems(h: number) {
    const cam = this.camera;
    for (const st of this.stalls) {
      // the black market's curtains draw open when it trades
      if (st.curtains.length) {
        const want = this.host.book.black && Patron.isOpen('black') ? 1 : 0;
        st.curtainK = damp(st.curtainK, want, 3, h);
        // each panel gathers toward its own side (the left one is the model, the right its mirror)
        st.curtains.forEach((c, i) => {
          const sd = i === 0 ? 1 : -1;
          c.scale.x = sd * (1 - 0.62 * st.curtainK);
          c.position.x = -sd * 1.3 * 0.62 * st.curtainK;
        });
      }
      const here = this.stall === st;
      for (const it of st.items) {
        if (it.gone && it.holder.visible) it.holder.visible = false;
        // pop in (new stock)
        if (it.pop < 1) {
          it.pop = Math.min(1, it.pop + h * 3);
          const p = Math.max(0, it.pop);
          const s = p < 0.7 ? (p / 0.7) * 1.15 : 1.15 - ((p - 0.7) / 0.3) * 0.15;
          it.inner.scale.setScalar(Math.max(0.001, s));
        }
        const hov = here && this.hovered === it && !this.inspect;
        it.lift = damp(it.lift, hov ? 1 : 0, 10, h);
        if (this.inspect === it) {
          // in the hands: in front of the lens, turning
          this.pickT = Math.min(1, this.pickT + h * 3.2);
          const k = smoother(this.pickT);
          cam.getWorldDirection(_a);
          _b.set(1, 0, 0).applyQuaternion(cam.quaternion);
          const sc = 0.3 / Math.max(0.15, it.size);
          // its middle (not its foot) sits a little left of the middle of the frame
          const target = _c.copy(cam.position).addScaledVector(_a, 0.62).addScaledVector(_b, -0.12).addScaledVector(_v.set(0, 1, 0).applyQuaternion(cam.quaternion), -0.02 - it.h * sc * 0.5);
          it.holder.position.lerpVectors(this.pickFrom, target, k);
          it.holder.quaternion.slerp(_q.setFromRotationMatrix(_m.lookAt(cam.position, it.holder.position, cam.up)).multiply(new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), Math.PI)), Math.min(1, h * 6));
          it.holder.scale.setScalar(1 + (sc - 1) * k);
          this.turnV = damp(this.turnV, 0.55, 1.5, h);
          this.turn += this.turnV * h;
          it.inner.rotation.y = this.turn;
          continue;
        }
        if (it.backFrom) {
          it.backT = (it.backT ?? 0) + h * 4;
          const k = smoother(it.backT);
          it.holder.position.lerpVectors(it.backFrom, it.rest, k);
          it.holder.quaternion.slerp(_q.identity(), k);
          it.holder.scale.setScalar((it.backS ?? 1) + (1 - (it.backS ?? 1)) * k);
          if (it.backT >= 1) it.backFrom = undefined;
        } else {
          it.holder.position.set(it.rest.x, it.rest.y + it.lift * 0.05 + Math.sin(this.t * 2 + it.slot) * 0.004 * it.lift, it.rest.z);
        }
        if (hov) it.inner.rotation.y += h * 1.4;
        else it.inner.rotation.y += wrapPi(it.spin - it.inner.rotation.y) * Math.min(1, h * 3);
      }
      // the rest of the shake: a short-of-gold shudder on the hovered ware
    }
    // the warm light over the ware you are looking at
    const focus = this.inspect ?? (this.hovered && this.stall ? this.hovered : null);
    let gw = 0;
    if (this.inspect) {
      // a soft key light over your shoulder for the ware in your hands (lit like the room, not blown out)
      this.glowAt.copy(cam.position).add(_v.set(0, 1, 0).applyQuaternion(cam.quaternion).multiplyScalar(0.32)).add(_a.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(0.3));
      // its strength follows its distance to the ware: the same soft light on it wherever it is held
      const d = this.glowAt.distanceTo(this.inspect.holder.getWorldPosition(_a));
      gw = this.inspectLight.key * d * d;
    } else if (focus) {
      // a warm lift on the ware under the pointer
      focus.holder.getWorldPosition(this.glowAt);
      this.glowAt.y += 0.45 + focus.h;
      gw = 0.32;
    } else if (this.hoverStall >= 0) {
      this.glowAt.copy(this.stalls[this.hoverStall].center).add(_v.set(0, 0.6, 0));
      gw = 1.1;
    }
    this.glow.position.lerp(this.glowAt, Math.min(1, h * (this.inspect ? 30 : 10)));
    this.glow.intensity = damp(this.glow.intensity, gw, 6, h);
    this.glow.distance = this.inspect ? 2.5 : this.hoverStall >= 0 && !focus ? 3.5 : 1.8;
  }

  private updateFx(h: number) {
    const t = this.t;
    // a ware in the hands: the room falls back a little and the bloom lets go, so its paper and art read
    this.litK = damp(this.litK, this.inspect ? 1 : 0, 5, h);
    const L = this.inspectLight, room = 1 - L.room * this.litK;
    this.sun.intensity = this.sunI * room;
    const post = this.host.ctx.engine.post as unknown as { bloom?: { strength: number; threshold: number } };
    if (this.postSaved.strength !== undefined && post?.bloom) {
      post.bloom.strength = 0.14 * (1 - (1 - L.bloom) * this.litK);
      post.bloom.threshold = 0.92 + 1.4 * this.litK;
    }
    for (const b of this.beams) b.mat.uniforms.uTime.value = t;
    for (const l of this.lamps) {
      const ch = l.chain, lp = l.node;
      ch?.rotation.set(Math.sin(t * 0.37 + l.ph) * 0.012, 0, Math.sin(t * 0.29 + l.ph * 2) * 0.014);
      lp.rotation.set(Math.sin(t * 0.9 + l.ph) * 0.03, Math.sin(t * 0.2 + l.ph) * 0.2, Math.sin(t * 0.77 + l.ph) * 0.03);
      l.light.intensity = (this.night ? 6.5 : 4.2) * room * (1 + Math.sin(t * 9.1 + l.ph) * 0.05 + Math.sin(t * 23.7 + l.ph) * 0.03);
      if (rnd.next() < h * 6 && l.flames.length) {
        const f = l.flames[Math.floor(rnd.next() * l.flames.length)];
        this.particles.emit({ pos: lp.localToWorld(_v.copy(f)), count: 1, spread: 0.015, up: 0.08, life: [0.2, 0.35], size: [0.035, 0.012], sprite: ['flame0', 'flame1', 'flame2', 'flame3'], color: 0xe89040, additive: true, animate: true });
      }
    }
    this.redLight.intensity = this.host.book.black && Patron.isOpen('black') ? 1.6 * (1 + Math.sin(t * 7.3) * 0.06) : 0.25;
    this.ballLight.intensity = 0.8 + Math.sin(t * 1.7) * 0.25;
    // dust motes drifting in the sun shafts and in the lamplight
    if (rnd.next() < h * 14 && this.beams.length) {
      const b = this.beams[Math.floor(rnd.next() * this.beams.length)];
      const p = _v.lerpVectors(b.top, b.bot, 0.1 + rnd.next() * 0.85);
      this.particles.emit({ pos: p, count: 1, jitter: 0.45, spread: 0.02, up: 0.01, life: [4, 8], size: [0.011, 0.011], sprite: 'dot2', color: this.night ? 0xc8d8ff : 0xffe8c0, additive: true, drag: 0.4, fadeIn: 1.5 });
    }
    if (rnd.next() < h * 5) this.particles.emit({ pos: { x: (rnd.next() - 0.5) * 9, y: 0.6 + rnd.next() * 3, z: (rnd.next() - 0.5) * 9 }, count: 1, spread: 0.02, up: 0.01, life: [4, 7], size: [0.009, 0.009], sprite: 'dot2', color: 0xffd8a0, additive: true, drag: 0.4, jitter: 0.02, fadeIn: 1.5 });
    for (const f of this.brazier) if (rnd.next() < h * 10) this.particles.emit({ pos: f, count: 1, jitter: 0.08, spread: 0.04, up: 0.35, life: [0.3, 0.6], size: [0.09, 0.02], sprite: ['flame0', 'flame1', 'flame2', 'flame3'], color: 0xffa040, additive: true, animate: true });
    // the coins in flight
    let n = 0;
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += h;
      const k = (f.t - f.delay) / f.T;
      if (k < 0) continue;
      if (k >= 1) {
        this.host.ctx.audio.play('pickup_gold', { volume: 0.3, pitch: 1.0 + f.clink * 0.035 });
        if (rnd.chance(0.5)) this.particles.emit({ pos: f.to, count: 2, spread: 0.4, up: 0.3, life: [0.15, 0.3], size: [0.012, 0.003], sprite: 'dot2', color: 0xfff0a6, additive: true });
        this.flights.splice(i, 1);
        continue;
      }
      if (n >= 32) continue;
      _v.lerpVectors(f.from, f.to, k);
      _v.y += Math.sin(k * Math.PI) * f.arc;
      _m.compose(_v, _q.setFromEuler(new THREE.Euler(f.t * f.spin, f.t * f.spin * 0.6, 0.3)), _a.setScalar(0.16));
      this.coins.setMatrixAt(n++, _m);
    }
    this.coins.count = n;
    this.coins.instanceMatrix.needsUpdate = true;
    // the parcel: wrapped where the ware was, then tossed down into the satchel
    const T = this.toss;
    if (T) {
      T.t += h;
      const grow = Math.min(1, T.t / 0.22);
      const k = clamp((T.t - 0.35) / 0.45, 0, 1);
      this.parcel.scale.setScalar(Math.max(0.01, grow < 1 ? grow * 1.15 : 1.15 - Math.min(0.15, (T.t - 0.22) * 0.6)));
      this.parcel.position.lerpVectors(T.from, this.tossTo, k * k);
      this.parcel.position.y += Math.sin(k * Math.PI) * 0.12;
      this.parcel.rotation.set(k * 3.2, T.t * 2 + k * 2, k * 1.4);
      if (k > 0 && !T.whoosh) {
        T.whoosh = true;
        this.host.ctx.sfx('melee_whoosh', null, 0.3, 1.5);
      }
      if (k >= 1) {
        this.parcel.visible = false;
        this.toss = null;
      }
    }
    this.particles.update(h, this.scene.fog as THREE.Fog);
  }

  // ======================================================================= the 2D layer: tags, the card, the keys
  private updateUi(h: number) {
    const { ui, ctx, book, input } = this.host;
    const st = this.stall;
    const touch = input.touchDevice;
    for (const s of this.stalls) {
      const here = s === st && this.state === 'open';
      for (const it of s.items) {
        // the tag hangs off the lip under its ware (a gun's under the rack)
        s.root.localToWorld(it.tag.anchor.copy(it.rest).add(_v.set(0, it.rest.y > 1.4 ? -0.36 : -0.015, 0.16)));
        const want = here && !this.inspect && !(it.gone && !it.sold) ? 1 : 0;
        it.tag.want = want;
        it.tag.update(h, want);
      }
      if (s.lockTag) {
        s.lockTag.set({ price: Patron.toOpen(s.id), short: '' });
        s.lockTag.update(h, here ? 1 : 0);
      }
    }
    // the card for the ware in the hands
    const it = this.inspect;
    if (it && this.pickT > 0.5) {
      const p = it.holder.getWorldPosition(_v).project(this.camera);
      const price = book.price(it.ware);
      const note = it.ware.note?.();
      ui.card = {
        x: (p.x * 0.5 + 0.5) * window.innerWidth + 40, y: (-p.y * 0.5 + 0.5) * window.innerHeight,
        name: it.ware.name, desc: note?.bad ? note.text : it.ware.short ? cap(it.ware.short) : it.ware.desc, alt: it.ware.short, price,
        dear: !it.ware.sell && ctx.run.gold < price, deal: price < it.ware.price && !it.ware.sell, id: it.ware.id, model: it.ware.model, art: it.art ?? undefined, sell: it.ware.sell,
      };
    } else ui.card = null;
    // the keys (each a keycap you can click or tap)
    const K: { cap: string; text: string; act: () => void }[] = [];
    if (this.state !== 'open' || this.busy > 0.4 || this.revealing) {
      this.keys = [];
      ui.hint = null;
      return;
    }
    if (it) {
      K.push({ cap: touch ? 'TAP' : 'ENTER', text: it.ware.sell ? 'sell' : 'buy', act: () => this.buy(it) });
      if (!it.ware.sell && !book.haggled.has(it.ware)) K.push({ cap: 'H', text: 'haggle', act: () => void this.haggle(it) });
      K.push({ cap: touch ? '<' : 'ESC', text: 'back', act: () => this.dropInspect(true) });
    } else if (st) {
      K.push({ cap: '<', text: '', act: () => this.goStall(this.cur - 1) }, { cap: '>', text: STALLS[this.stalls[(this.cur + 1) % this.stalls.length].id].name.toLowerCase(), act: () => this.goStall(this.cur + 1) });
      const open = Patron.isOpen(st.id) && !(st.id === 'black' && !book.black);
      if (open && st.id !== 'counter') K.push({ cap: 'R ' + rerollCost(ctx, book.rerolls[st.id] ?? 0), text: 'new stock', act: () => this.reroll(st) });
      if (st.id === 'counter') K.push({ cap: 'E', text: this.sellMode ? 'buy' : 'sell', act: () => this.setSell(!this.sellMode) });
      K.push({ cap: 'ESC', text: 'hall', act: () => this.goHall() });
    } else {
      K.push({ cap: '< >', text: 'stalls', act: () => this.goStall(this.lastStall) }, { cap: 'ESC', text: 'leave', act: () => void this.leave() });
    }
    this.keys = K;
    ui.hint = { keys: K.map((k) => [k.cap, k.text] as [string, string]) };
  }
}

const STALL_IDS: StallId[] = ['guns', 'tonics', 'counter', 'fortune', 'curios', 'black'];
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
