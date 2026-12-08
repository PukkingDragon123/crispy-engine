// THE SOUL BOOK on its lectern in Thoth's nave (scenes/ThothHall, view 'books').
//
// A real book: two tooled leather boards with brass corners (scenes/thoth/SoulModels), a leather
// spine that flexes as it opens, two page blocks with gilt edges whose pages dip into the gutter,
// and a free LEAF that turns: it rises off the block, curls (the outer edge lagging, the corner you
// pulled leading), crosses the spine and lands on the other side, its two faces showing the page it
// was and the page it becomes. Drag a page to turn it by hand (it follows the pointer and falls the
// way you let it go), click a page to flip it, the arrow keys, Q / E, the shoulder buttons or the
// d-pad do the same. Six silk ribbons with brass charms hang over the book rail, one per chapter:
// they drape over the rail with a little physics and pulling one riffles the book open there.
//
// The pages are painted on vellum (scenes/thoth/SoulPages). The entry under the cursor (or the one the
// keys / d-pad have focused) lifts off the page as a real slip of vellum, casting its shadow under
// the lamp, softly lit. A creature's plate raises the creature itself above the book, alive and
// slowly turning, until you click again or press Esc.
//
// The worm librarian's fetch (it brings the book in its mouth, rears and tosses it up; the book swells
// to its true size on the way and lands closed, then opens) is staged by the hall; here: launch().
import * as THREE from 'three';
import type { Engine } from '../../../engine/Engine';
import { buildVoxelGeometry } from '../../../engine/voxel/Mesher';
import { sharedVoxelMaterial } from '../../../engine/render/VoxelMaterial';
import type { RigSpec } from '../../../engine/voxel/Rig';
import type { Particles } from '../../fx/Particles';
import { Puppet } from '../../ui/codex/Puppet';
import { entryPuppet } from '../../ui/codex/Plate';
import { Codex } from '../../meta/Codex';
import { ItemArt } from '../../ui/ItemArt';
import * as SM from './SoulModels';
import { CHAPTERS, PAGE_H, PAGE_W, paintPage, pageEdgeTexture, pumpCards, spineTexture, spreadsFor, type PageEntry, type Painted, type Spread } from './SoulPages';
import type { SoulData } from './SoulData';

const { PW: W, PH: H, SQ, BT, HINGE, T } = SM.BOOK;
const NU = 30, NV = 12;
const A0 = 0.62, LAMBDA = 0.026;
/** the lotus lamp's flame (close to the pages: a little goes a long way) */
const LAMP = 0.32;
/** the reading light's strength */
const KEY = 3;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const damp = (a: number, b: number, l: number, dt: number) => a + (b - a) * (1 - Math.exp(-l * dt));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rest = (s: number) => A0 * Math.exp(-s / LAMBDA);

/** the resting page profile from the gutter out: x (from the spine), y (over the board), the surface normal */
const PROF = (() => {
  const xs: number[] = [HINGE], ys: number[] = [0];
  const ds = W / NU;
  for (let i = 0; i < NU; i++) {
    const a = rest((i + 0.5) * ds);
    xs.push(xs[i] + Math.cos(a) * ds);
    ys.push(ys[i] + Math.sin(a) * ds);
  }
  const lift = BT + T - ys[NU];
  return { xs, ys: ys.map((y) => y + lift), yg: lift };
})();
const YG = PROF.yg;
/** the resting page's height (book frame) at a distance from the spine */
function pageY(ax: number) {
  if (ax <= HINGE) return PROF.ys[0];
  for (let i = 0; i < NU; i++)
    if (ax <= PROF.xs[i + 1]) return PROF.ys[i] + ((PROF.ys[i + 1] - PROF.ys[i]) * (ax - PROF.xs[i])) / Math.max(1e-6, PROF.xs[i + 1] - PROF.xs[i]);
  return PROF.ys[NU];
}

/** GEO caches shared across visits */
const GEO = new Map<string, THREE.BufferGeometry>();
function vgeo(key: string, make: () => { model: any; voxelSize: number; pivot: any }) {
  let g = GEO.get(key);
  if (!g) {
    const b = make();
    g = buildVoxelGeometry(b.model, { voxelSize: b.voxelSize, pivot: b.pivot });
    GEO.set(key, g);
  }
  return g;
}

interface PageTex {
  painted: Painted;
  tex: THREE.CanvasTexture;
  /** seconds until the next check for pictures that have landed */
  recheck: number;
  /** checks in a row that found nothing new (a picture that never comes is given up on) */
  stale: number;
}

interface Turn {
  /** spread before / after */
  from: number;
  to: number;
  dir: 1 | -1;
  /** 0: leaf on the right, 1: on the left */
  p: number;
  /** where p is heading (null: dragged) */
  goal: number | null;
  speed: number;
  corner: number;
  peek?: boolean;
}

interface Ribbon {
  ch: number;
  pts: THREE.Vector3[];
  prev: THREE.Vector3[];
  segs: THREE.Mesh[];
  charm: THREE.Mesh;
  anchor: THREE.Vector3;
  hot: number;
}

export type SoulState = 'away' | 'flying' | 'closed' | 'opening' | 'open' | 'closing';

export class SoulBook {
  /** the lectern (world frame: place it in the hall) */
  root = new THREE.Group();
  /** an invisible box round the lectern (the nave's click target) */
  hit: THREE.Mesh;
  state: SoulState = 'away';
  /** the spread on show */
  spread = 0;
  /** the book has finished opening (the hall's cue for Thoth) */
  onOpened: (() => void) | null = null;
  /** a creature is being shown above the book */
  inspecting: string | null = null;

  private board = new THREE.Group();
  private book = new THREE.Group();
  private leftHalf = new THREE.Group();
  private rightHalf = new THREE.Group();
  private spine: THREE.Mesh;
  private pageL: THREE.Mesh;
  private pageR: THREE.Mesh;
  private matL: THREE.MeshStandardMaterial;
  private matR: THREE.MeshStandardMaterial;
  private leafF: THREE.Mesh;
  private leafB: THREE.Mesh;
  private leafMatF: THREE.MeshStandardMaterial;
  private leafMatB: THREE.MeshStandardMaterial;
  private leafGeoF: THREE.BufferGeometry;
  private leafGeoB: THREE.BufferGeometry;
  private liftMesh: THREE.Mesh;
  private liftMat: THREE.MeshStandardMaterial;
  private key: THREE.SpotLight;
  private lampLight: THREE.PointLight;
  private ribbons: Ribbon[] = [];
  private spreads: Spread[] = [];
  private tex = new Map<string, PageTex>();
  private turn: Turn | null = null;
  private queue: number[] = [];
  private flight: { t: number; from: THREE.Vector3; ctrl: THREE.Vector3 } | null = null;
  private openK = 0;
  private t = 0;
  /** the entry lifted (hover or focus) and how far it is up */
  private lifted: { side: 'L' | 'R'; e: PageEntry; k: number } | null = null;
  private hover: { side: 'L' | 'R'; e: PageEntry } | null = null;
  private focus = -1;
  private puppet: { p: Puppet; k: number; key: string; out: boolean; scale: number } | null = null;
  private drag: { side: 'L' | 'R'; x0: number; y0: number; gx: number; moved: number; on: boolean; last: number; v: number } | null = null;
  private pad = { prev: [] as boolean[], ax: 0, ay: 0 };
  private ray = new THREE.Raycaster();
  private data: SoulData | null = null;
  private mats: THREE.Material[] = [];

  constructor(private engine: Engine, private particles: Particles, private hero: RigSpec | null) {
    const r = this.root;
    // ---- the lectern
    const base = new THREE.Mesh(vgeo('base', SM.lecternBase), sharedVoxelMaterial);
    base.castShadow = base.receiveShadow = true;
    r.add(base);
    this.board.position.set(0, SM.LECTERN.BOARD_Y, 0);
    this.board.rotation.x = SM.LECTERN.TILT;
    const boardM = new THREE.Mesh(vgeo('board', SM.lecternBoard), sharedVoxelMaterial);
    boardM.castShadow = boardM.receiveShadow = true;
    this.board.add(boardM);
    r.add(this.board);
    const lamp = SM.lotusLamp();
    const lampM = new THREE.Mesh(vgeo('lamp', () => lamp), sharedVoxelMaterial);
    lampM.position.set(...SM.ARM_END);
    lampM.castShadow = true;
    r.add(lampM);
    this.lampLight = new THREE.PointLight(0xffa452, LAMP, 2.4, 2);
    this.lampLight.position.set(...SM.LECTERN.FLAME);
    r.add(this.lampLight);
    // the reading light: a warm key from high over the reader's left shoulder, casting the leaves' shadows
    this.key = new THREE.SpotLight(0xffdcb0, 0, 7, 0.36, 0.7, 1.3);
    this.key.position.set(-0.55, 2.75, 1.25);
    this.key.target.position.set(0, SM.LECTERN.BOARD_Y + 0.04, 0.02);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.012;
    this.key.shadow.camera.near = 0.6;
    this.key.shadow.camera.far = 4;
    r.add(this.key, this.key.target);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.35, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.set(0, 0.68, 0);
    r.add(this.hit);
    // ---- the book: boards, spine, page blocks, pages
    const zOff = SM.LECTERN.RAIL_Z - (H / 2 + SQ) - 0.004;
    this.book.position.set(0, SM.LECTERN.BOARD_TOP, zOff);
    this.board.add(this.book);
    const lb = new THREE.Mesh(vgeo('boardL', () => SM.bookBoard(-1, false)), sharedVoxelMaterial);
    lb.position.x = -HINGE;
    lb.castShadow = lb.receiveShadow = true;
    const rb = new THREE.Mesh(vgeo('boardR', () => SM.bookBoard(1, true)), sharedVoxelMaterial);
    rb.position.set(HINGE, -(BT + T), 0);
    rb.castShadow = rb.receiveShadow = true;
    this.matL = this.pageMat();
    this.matR = this.pageMat();
    const edge = new THREE.MeshStandardMaterial({ map: pageEdgeTexture(), color: 0xffffff, roughness: 0.42, metalness: 0.55 });
    this.mats.push(edge);
    const blockL = new THREE.Mesh(blockGeo(-1), edge);
    const blockR = new THREE.Mesh(blockGeo(1), edge);
    blockR.position.y = -(BT + T);
    this.pageL = new THREE.Mesh(pageGeo(-1), this.matL);
    this.pageR = new THREE.Mesh(pageGeo(1), this.matR);
    this.pageR.position.y = -(BT + T);
    for (const m of [blockL, blockR, this.pageL, this.pageR]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    this.leftHalf.add(lb, blockL, this.pageL);
    this.rightHalf.position.y = BT + T;
    this.rightHalf.add(rb, blockR, this.pageR);
    const sm = new THREE.MeshStandardMaterial({ map: spineTexture(), roughness: 0.7, side: THREE.DoubleSide });
    this.mats.push(sm);
    this.spine = new THREE.Mesh(new THREE.BufferGeometry(), sm);
    this.spine.castShadow = true;
    this.book.add(this.leftHalf, this.rightHalf, this.spine);
    // ---- the free leaf: one set of positions, two faces
    this.leafGeoF = leafGeo(false);
    this.leafGeoB = leafGeo(true);
    this.leafGeoB.setAttribute('position', this.leafGeoF.getAttribute('position'));
    this.leafMatF = this.pageMat(THREE.FrontSide, true);
    this.leafMatB = this.pageMat(THREE.BackSide, true);
    this.leafF = new THREE.Mesh(this.leafGeoF, this.leafMatF);
    this.leafB = new THREE.Mesh(this.leafGeoB, this.leafMatB);
    for (const m of [this.leafF, this.leafB]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.visible = false;
      m.frustumCulled = false;
      this.book.add(m);
    }
    // ---- the lifted slip
    this.liftMat = this.pageMat(THREE.DoubleSide);
    this.liftMat.emissive.set(0xffe2b0);
    this.liftMat.emissiveIntensity = 0.05;
    this.liftMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.liftMat);
    this.liftMesh.castShadow = true;
    this.liftMesh.visible = false;
    this.book.add(this.liftMesh);
    // ---- ribbons with their charms
    CHAPTERS.forEach((c, i) => {
      const segs: THREE.Mesh[] = [];
      for (let k = 0; k < SM.RIBBON.N; k++) {
        const g = vgeo('rib' + i + (k === SM.RIBBON.N - 1 ? 'e' : ''), () => SM.ribbonSeg(c.ribbon, k === SM.RIBBON.N - 1));
        const m = new THREE.Mesh(g, sharedVoxelMaterial);
        m.castShadow = true;
        m.userData.ribbon = i;
        segs.push(m);
        this.board.add(m);
      }
      const charm = new THREE.Mesh(vgeo('charm' + c.glyph, () => SM.charm(c.glyph)), sharedVoxelMaterial);
      charm.castShadow = true;
      charm.userData.ribbon = i;
      this.board.add(charm);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= SM.RIBBON.N; k++) pts.push(new THREE.Vector3());
      this.ribbons.push({ ch: i, pts, prev: pts.map((p) => p.clone()), segs, charm, anchor: new THREE.Vector3(), hot: 0 });
    });
    this.resetRibbons();
    this.setOpen(0);
    this.book.visible = false;
    this.setRibbonsVisible(false);
  }

  private pageMat(side: THREE.Side = THREE.FrontSide, leaf = false) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0, side, emissive: 0xfff2dc, emissiveIntensity: 0.05 });
    if (leaf) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = -2;
      m.polygonOffsetUnits = -4;
    }
    this.mats.push(m);
    return m;
  }

  // ======================================================================= data and pages
  setData(d: SoulData) {
    this.data = d;
    this.spreads = spreadsFor(d);
    for (const t of this.tex.values()) t.tex.dispose();
    this.tex.clear();
    this.spread = Math.min(this.spread, this.spreads.length - 1);
    this.turn = null;
    this.queue.length = 0;
    this.applyStatic();
  }

  get count() {
    return this.spreads.length;
  }

  /** anything written yet (a ride finished, or one in progress) */
  get hasRides() {
    return !!this.data && (this.data.live || this.data.rides.length > 0 || this.data.life.runs > 0);
  }

  /** a page's canvas texture (painted on first use; pages waiting on pictures are painted again when they land) */
  private page(i: number, side: 'L' | 'R'): PageTex | null {
    const s = this.spreads[i];
    if (!s) return null;
    const k = i + side;
    let t = this.tex.get(k);
    if (!t) {
      const painted = paintPage(side === 'L' ? s.left : s.right, side, undefined, i * 2 + (side === 'R' ? 1 : 0));
      const tex = new THREE.CanvasTexture(painted.cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, this.engine.renderer.capabilities.getMaxAnisotropy());
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      t = { painted, tex, recheck: 0.35, stale: 0 };
      this.tex.set(k, t);
      // keep a few spreads painted, drop the far ones
      if (this.tex.size > 10) {
        for (const [kk, v] of this.tex) {
          const ii = parseInt(kk, 10);
          if (Math.abs(ii - this.spread) > 2) {
            v.tex.dispose();
            this.tex.delete(kk);
          }
          if (this.tex.size <= 8) break;
        }
      }
    }
    return t;
  }

  private repaint(i: number, side: 'L' | 'R', t: PageTex) {
    const s = this.spreads[i];
    if (!s) return;
    t.painted = paintPage(side === 'L' ? s.left : s.right, side, t.painted.cv, i * 2 + (side === 'R' ? 1 : 0));
    t.tex.needsUpdate = true;
    if (this.lifted?.side === side) this.lifted.k = Math.min(this.lifted.k, 0.99);
  }

  /** the static pages show the spread (or, mid-turn, what lies under the leaf) */
  private applyStatic() {
    const tr = this.turn;
    let li = this.spread, ri = this.spread;
    if (tr) {
      if (tr.dir > 0) (li = tr.from), (ri = tr.to);
      else (li = tr.to), (ri = tr.from);
    }
    const L = this.page(li, 'L'), R = this.page(ri, 'R');
    this.matL.map = L?.tex ?? null;
    this.matR.map = R?.tex ?? null;
    this.matL.needsUpdate = this.matR.needsUpdate = true;
    if (tr) {
      // the leaf: its front is the right page it was, its back the left page it becomes
      const f = this.page(tr.dir > 0 ? tr.from : tr.to, 'R'), b = this.page(tr.dir > 0 ? tr.to : tr.from, 'L');
      this.leafMatF.map = f?.tex ?? null;
      this.leafMatB.map = b?.tex ?? null;
      this.leafMatF.needsUpdate = this.leafMatB.needsUpdate = true;
    }
  }

  // ======================================================================= arrival, opening, closing
  /** the book comes in from `from` (the worm's mouth, world), swelling to its size, and lands closed */
  launch(from: THREE.Vector3 | null) {
    const end = this.restWorld();
    const start = from ?? end.clone().add(new THREE.Vector3(0.9, 1.6, -1.2));
    const ctrl = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.55, 0));
    this.flight = { t: 0, from: start, ctrl };
    this.state = 'flying';
    this.book.visible = true;
    this.setOpen(0);
    this.engine.audio.play('paper_flutter', { volume: 0.45, pitch: 1.1 });
  }

  /** skip the arrival: the book is on the board (closed or opening) */
  land(open: boolean) {
    this.flight = null;
    this.placeOnBoard();
    this.book.visible = true;
    this.setRibbonsVisible(true);
    this.resetRibbons();
    if (open) {
      this.openK = 1;
      this.setOpen(1);
      this.state = 'open';
      this.applyStatic();
    } else {
      this.state = 'closed';
      this.setOpen(0);
    }
  }

  open() {
    if (this.state === 'open' || this.state === 'opening') return;
    if (this.state === 'away' || this.state === 'flying') return this.land(false), this.open();
    this.state = 'opening';
    this.applyStatic();
    this.engine.audio.play('book_open', { volume: 0.6, pitch: 0.92 });
  }

  close() {
    if (this.state !== 'open' && this.state !== 'opening') return;
    this.dismiss();
    this.turn = null;
    this.queue.length = 0;
    this.state = 'closing';
    this.engine.audio.play('book_close', { volume: 0.55 });
  }

  get busy() {
    return this.state === 'flying' || this.state === 'opening' || !!this.turn;
  }

  private restWorld() {
    this.root.updateMatrixWorld(true);
    return this.board.localToWorld(new THREE.Vector3(0, SM.LECTERN.BOARD_TOP, SM.LECTERN.RAIL_Z - (H / 2 + SQ) - 0.004));
  }

  private placeOnBoard() {
    if (this.book.parent !== this.board) this.board.add(this.book);
    this.book.position.set(0, SM.LECTERN.BOARD_TOP, SM.LECTERN.RAIL_Z - (H / 2 + SQ) - 0.004);
    this.book.quaternion.identity();
    this.book.scale.setScalar(1);
  }

  /** open by k (0 closed, 1 open): the right half swings over the spine, the spine flexes */
  private setOpen(k: number) {
    const phi = Math.PI * (1 - k);
    this.rightHalf.rotation.z = phi;
    this.spineShape(phi);
    this.leafF.visible = this.leafB.visible = !!this.turn && k > 0.99;
  }

  /** the spine's leather between the two hinges, bowed out (a Bezier, extruded along the spine) */
  private spineShape(phi: number) {
    writeSpine(this.spine.geometry, phi);
  }

  private setRibbonsVisible(v: boolean) {
    for (const r of this.ribbons) {
      for (const s of r.segs) s.visible = v;
      r.charm.visible = v;
    }
  }

  // ======================================================================= turning
  /** turn one leaf toward a spread (riffles through when it is far) */
  goTo(target: number) {
    if (this.state !== 'open') return;
    target = Math.max(0, Math.min(this.spreads.length - 1, target));
    this.queue.length = 0;
    const cur = this.turn ? this.turn.to : this.spread;
    if (target === cur) return;
    const dir = target > cur ? 1 : -1;
    for (let i = cur + dir; dir > 0 ? i <= target : i >= target; i += dir) this.queue.push(i);
    this.dismiss();
  }

  next() {
    this.goTo((this.turn?.to ?? this.spread) + 1);
  }
  prev() {
    this.goTo((this.turn?.to ?? this.spread) - 1);
  }

  private startTurn(to: number, goal: number | null, speed: number, corner = 0, peek = false) {
    const from = this.spread;
    const dir = to > from ? 1 : -1;
    this.turn = { from, to, dir, p: dir > 0 ? 0 : 1, goal: goal === null ? null : dir > 0 ? goal : 1 - goal, speed, corner, peek };
    this.lifted = null;
    this.liftMesh.visible = false;
    this.applyStatic();
    this.leafF.visible = this.leafB.visible = true;
    if (!peek) this.engine.audio.play('page_turn', { volume: 0.5, pitch: 0.9 + Math.random() * 0.2 });
  }

  private endTurn(done: boolean) {
    const tr = this.turn!;
    if (done) {
      this.spread = tr.to;
      this.focus = -1;
    }
    this.turn = null;
    this.leafF.visible = this.leafB.visible = false;
    this.applyStatic();
  }

  /** bend the leaf for progress p (0 right .. 1 left) */
  private shapeLeaf(p: number, curl: number, corner: number) {
    const pos = this.leafGeoF.getAttribute('position') as THREE.BufferAttribute;
    const ds = W / NU;
    const bx = HINGE * Math.cos(Math.PI * p), by = YG + HINGE * Math.sin(Math.PI * p) + 0.0007;
    const lift = Math.sin(Math.PI * p);
    for (let j = 0; j <= NV; j++) {
      const zn = (j / NV) * 2 - 1;
      const z = -H / 2 + (j / NV) * H;
      let x = bx, y = by;
      pos.setXYZ(j * (NU + 1), x, y, z);
      for (let i = 0; i < NU; i++) {
        const s = (i + 0.5) * ds, sn = s / W;
        const r0 = rest(s);
        const a = (1 - p) * r0 + p * (Math.PI - r0) + lift * (curl * Math.pow(sn, 1.5) + corner * zn * sn * 0.55);
        x += Math.cos(a) * ds;
        y += Math.sin(a) * ds;
        // the leaf never sinks into the block under it
        const floor = PROF.ys[Math.min(NU, i + 1)] + 0.0006;
        if (y < floor && (p < 0.02 || p > 0.98)) y = floor;
        pos.setXYZ(j * (NU + 1) + i + 1, x, y, z);
      }
    }
    pos.needsUpdate = true;
    this.leafGeoF.computeVertexNormals();
    this.leafGeoB.setAttribute('normal', this.leafGeoF.getAttribute('normal'));
    this.leafGeoF.computeBoundingSphere();
  }

  private updateTurn(dt: number) {
    if (!this.turn && this.queue.length && this.state === 'open') {
      const to = this.queue.shift()!;
      const many = this.queue.length > 0;
      this.startTurn(to, 1, many ? 4.2 : 2.1);
    }
    const tr = this.turn;
    if (!tr) return;
    if (tr.goal !== null) {
      const g = tr.goal;
      const sp = tr.speed * dt;
      // eased: quick off the block, a float over the spine, a soft landing
      const d = g - tr.p;
      tr.p += Math.sign(d) * Math.min(Math.abs(d), sp * (0.35 + 0.65 * Math.sin(Math.PI * clamp01(tr.p)) + 0.25));
      if (Math.abs(g - tr.p) < 1e-3) {
        tr.p = g;
        const done = tr.dir > 0 ? g >= 1 : g <= 0;
        const back = tr.dir > 0 ? g <= 0 : g >= 1;
        if (done || back) {
          this.endTurn(done);
          if (done) this.engine.audio.play('paper_flutter', { volume: 0.18, pitch: 1.5 });
          return;
        }
      }
    }
    const lag = tr.goal === null ? -0.35 * Math.sign(this.drag?.v ?? 0) : -0.95 * tr.dir;
    this.shapeLeaf(tr.p, lag, tr.corner);
  }

  // ======================================================================= the lift, the focus, the inspection
  private entriesOf(side: 'L' | 'R') {
    return this.tex.get(this.spread + side)?.painted.entries ?? [];
  }
  private allEntries() {
    return [...this.entriesOf('L').map((e) => ({ side: 'L' as const, e })), ...this.entriesOf('R').map((e) => ({ side: 'R' as const, e }))];
  }

  /** a page point (page px) on the static surface, book-local */
  private surf(side: 'L' | 'R', px: number, py: number, out: THREE.Vector3, n?: THREE.Vector3) {
    const u = side === 'R' ? px / PAGE_W : 1 - px / PAGE_W;
    const fi = clamp01(u) * NU;
    const i = Math.min(NU - 1, Math.floor(fi)), f = fi - i;
    const x = PROF.xs[i] + (PROF.xs[i + 1] - PROF.xs[i]) * f;
    const y = PROF.ys[i] + (PROF.ys[i + 1] - PROF.ys[i]) * f;
    out.set(side === 'R' ? x : -x, y, -H / 2 + (py / PAGE_H) * H);
    if (n) {
      const a = rest(u * W);
      n.set(side === 'R' ? -Math.sin(a) : Math.sin(a), Math.cos(a), 0);
    }
    return out;
  }

  private buildLift(side: 'L' | 'R', e: PageEntry) {
    const N = 6;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const v = new THREE.Vector3(), n = new THREE.Vector3();
    const pad = 8;
    const x0 = e.x - pad, y0 = e.y - pad, w = e.w + pad * 2, h = e.h + pad * 2;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const px = x0 + (w * i) / N, py = y0 + (h * j) / N;
        this.surf(side, px, py, v, n);
        pos.push(v.x, v.y, v.z);
        uv.push(px / PAGE_W, 1 - py / PAGE_H);
        if (i < N && j < N) {
          const a = j * (N + 1) + i;
          idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.liftMesh.geometry.dispose();
    this.liftMesh.geometry = g;
    this.liftMat.map = (side === 'L' ? this.matL : this.matR).map;
    this.liftMat.needsUpdate = true;
    // the slip's centre: it rises along the page normal and tips a hair toward the reader
    const c = this.surf(side, e.x + e.w / 2, e.y + e.h / 2, new THREE.Vector3(), n);
    this.liftMesh.userData.c = c.clone();
    this.liftMesh.userData.n = n.clone();
  }

  private updateLift(dt: number) {
    const want = this.turn || this.state !== 'open' ? null : this.hover;
    const L = this.lifted;
    if (want && (!L || L.e !== want.e)) {
      if (!L || L.k < 0.05) {
        this.lifted = { side: want.side, e: want.e, k: 0 };
        this.buildLift(want.side, want.e);
        this.engine.audio.play('ui_hover', { volume: 0.12, pitch: 1.6 });
      }
    }
    const l = this.lifted;
    if (!l) return (this.liftMesh.visible = false);
    const on = !!want && want.e === l.e;
    l.k = damp(l.k, on ? 1 : 0, on ? 12 : 16, dt);
    if (!on && l.k < 0.02) {
      this.lifted = null;
      this.liftMesh.visible = false;
      return;
    }
    const m = this.liftMesh;
    m.visible = true;
    const c = m.userData.c as THREE.Vector3, n = m.userData.n as THREE.Vector3;
    const bob = Math.sin(this.t * 2.6) * 0.0012;
    const up = l.k * (0.011 + bob);
    // tip about the slip's centre toward the reader, scale up a touch
    m.position.copy(n).multiplyScalar(up);
    const tip = l.k * 0.07;
    m.rotation.set(-tip, 0, 0);
    m.position.add(c).sub(c.clone().applyEuler(m.rotation).multiplyScalar(1));
    m.position.add(c.clone().multiplyScalar(-0.04 * l.k));
    m.scale.setScalar(1 + 0.04 * l.k);
    this.liftMat.emissiveIntensity = 0.05 + 0.13 * l.k;
  }

  /** raise a creature above the book */
  private inspect(key: string) {
    if (this.puppet?.key === key && !this.puppet.out) return this.dismiss();
    this.dismiss(true);
    let p: Puppet | null = null;
    try {
      if (key.startsWith('foe:')) p = Puppet.enemy(key.slice(4));
      else if (key.startsWith('entry:')) {
        const e = Codex.entry(key.slice(6));
        p = e ? entryPuppet(e, this.hero) : null;
      }
    } catch (err) {
      console.warn('[soul book] inspect', key, err);
    }
    if (!p) return;
    const scale = Math.min(0.3 / Math.max(0.05, p.height), 0.24 / Math.max(0.04, p.radius), 1.4);
    p.root.scale.setScalar(0.001);
    this.root.add(p.root);
    this.puppet = { p, k: 0, key, out: false, scale };
    this.inspecting = key;
    this.engine.audio.play('divine_chime', { volume: 0.4, pitch: 1.25 });
    const at = this.inspectAt();
    this.particles.emit({ pos: at, count: 26, spread: 0.5, up: 0.35, life: [0.5, 1.1], size: [0.035, 0.005], sprite: ['ankh', 'eye', 'feather', 'scarab', 'star4'], color: [0xffe08a, 0x9ad8ff, 0xffffff], additive: true, drag: 1.8 });
  }

  /** put the creature back into its page */
  dismiss(quick = false) {
    const p = this.puppet;
    if (!p) return false;
    this.inspecting = null;
    if (quick) {
      p.p.dispose();
      p.p.root.removeFromParent();
      this.puppet = null;
    } else p.out = true;
    return true;
  }

  private inspectAt() {
    this.root.updateMatrixWorld(true);
    return this.book.localToWorld(new THREE.Vector3(0, 0.075, -0.035));
  }

  private updatePuppet(dt: number, cam: THREE.Vector3) {
    const P = this.puppet;
    if (!P) return;
    P.k = damp(P.k, P.out ? 0 : 1, P.out ? 10 : 5, dt);
    if (P.out && P.k < 0.02) {
      P.p.dispose();
      P.p.root.removeFromParent();
      this.puppet = null;
      return;
    }
    const at = this.inspectAt();
    const lw = this.root.worldToLocal(at.clone());
    P.p.root.position.copy(lw).add(new THREE.Vector3(0, 0.03 * P.k + Math.sin(this.t * 1.7) * 0.006, 0));
    P.p.root.scale.setScalar(Math.max(0.001, P.scale * P.k));
    P.p.root.rotation.y += dt * 0.55;
    P.p.update(dt, cam);
    if (!P.out && Math.random() < dt * 8) {
      const a = Math.random() * Math.PI * 2;
      this.particles.emit({ pos: { x: at.x + Math.cos(a) * 0.16, y: at.y + Math.random() * 0.05, z: at.z + Math.sin(a) * 0.16 }, vel: { x: -Math.sin(a) * 0.12, y: 0.1, z: Math.cos(a) * 0.12 }, count: 1, life: [0.6, 1.1], size: [0.012, 0.003], sprite: ['ankh', 'eye', 'feather', 'scarab', 'spark'], color: [0xffe08a, 0x9ad8ff], additive: true, drag: 0.8 });
    }
  }

  // ======================================================================= ribbons
  /** the ribbons laid out as they rest: out of the gutter low on the pages, fanning over the tail of
   *  the page block, over the book rail and hanging down in front of it */
  private resetRibbons() {
    const g = new THREE.Vector3(0, -Math.cos(SM.LECTERN.TILT), Math.sin(SM.LECTERN.TILT));
    const tail = this.book.position.z + H / 2;
    const lipZ0 = SM.LECTERN.RAIL_Z - 0.003, lipZ1 = 20 / 64 + 0.004, lipTop = 6 / 64 + 0.004;
    const onPage = (x: number) => SM.LECTERN.BOARD_TOP + pageY(Math.abs(x)) + 0.0025;
    for (const r of this.ribbons) {
      const i = r.ch - (CHAPTERS.length - 1) / 2;
      const xa = i * 0.006, xb = i * 0.016;
      const path = [
        new THREE.Vector3(xa, onPage(xa), tail - 0.13),
        new THREE.Vector3(xb * 0.75, onPage(xb * 0.75), tail - 0.012),
        new THREE.Vector3(xb, lipTop, lipZ0 + 0.004),
        new THREE.Vector3(xb, lipTop, lipZ1),
      ];
      path.push(path[3].clone().addScaledVector(g, 0.5));
      r.anchor.copy(path[0]);
      // walk the path, a point every segment length
      let seg = 0, along = 0;
      for (let k = 0; k <= SM.RIBBON.N; k++) {
        let want = k * SM.RIBBON.SEG;
        while (seg < path.length - 2 && want - along > path[seg].distanceTo(path[seg + 1])) {
          along += path[seg].distanceTo(path[seg + 1]);
          seg++;
        }
        want -= along;
        const a = path[seg], b = path[seg + 1];
        r.pts[k].copy(a).lerp(b, Math.min(1, want / Math.max(1e-6, a.distanceTo(b))));
        r.prev[k].copy(r.pts[k]);
      }
    }
  }

  private updateRibbons(dt: number) {
    const g = new THREE.Vector3(0, -Math.cos(SM.LECTERN.TILT), Math.sin(SM.LECTERN.TILT)).multiplyScalar(9.8);
    const step = Math.min(dt, 1 / 30);
    const L = SM.RIBBON.SEG;
    const lipZ0 = SM.LECTERN.RAIL_Z - 0.003, lipZ1 = 20 / 64 + 0.004, lipTop = 6 / 64 + 0.003, boardTop = SM.LECTERN.BOARD_TOP + 0.002;
    const flutter = this.turn ? 1 : 0;
    /** the page block, the board and the book rail are solid */
    const collide = (p: THREE.Vector3) => {
      // the pages (open: their curve into the gutter; shut: the closed book on the left)
      if (p.z < lipZ0 && p.z > this.book.position.z - H / 2) {
        const ax = Math.abs(p.x);
        const floor = this.openK > 0.5 ? (ax < HINGE + W ? SM.LECTERN.BOARD_TOP + pageY(ax) + 0.002 : -1) : p.x < 0.01 && -p.x < HINGE + W ? SM.LECTERN.BOARD_TOP + 2 * (BT + T) + 0.002 : -1;
        if (p.y < floor) p.y = floor;
      }
      if (Math.abs(p.x) < SM.LECTERN.BOARD_HW && p.z < lipZ1 && p.z > -SM.LECTERN.BOARD_HD && p.y < boardTop) p.y = boardTop;
      if (Math.abs(p.x) < SM.LECTERN.BOARD_HW && p.z > lipZ0 && p.z < lipZ1 && p.y < lipTop) {
        if (lipTop - p.y < lipZ1 - p.z) p.y = lipTop;
        else p.z = lipZ1;
      }
      if (p.z > lipZ1 - 0.002 && p.y < lipTop && p.y > -0.12) p.z = Math.max(p.z, lipZ1);
    };
    for (const r of this.ribbons) {
      r.hot = damp(r.hot, 0, 3, dt);
      const P = r.pts, Q = r.prev;
      P[0].copy(r.anchor);
      for (let i = 1; i < P.length; i++) {
        const v = P[i].clone().sub(Q[i]).multiplyScalar(0.94);
        Q[i].copy(P[i]);
        const sway = (Math.sin(this.t * 1.3 + r.ch * 1.7 + i * 0.4) * 0.12 + flutter * Math.sin(this.t * 9 + i) * 0.6) * (i / P.length);
        P[i].add(v).addScaledVector(g, step * step).add(new THREE.Vector3(sway * step * step * 9.8, 0, 0));
      }
      for (let it = 0; it < 10; it++) {
        for (let i = 0; i < P.length - 1; i++) {
          const a = P[i], b = P[i + 1];
          const d = b.clone().sub(a);
          const len = d.length() || 1e-6;
          const corr = d.multiplyScalar((len - L) / len);
          if (i === 0) b.sub(corr);
          else {
            a.addScaledVector(corr, 0.5);
            b.addScaledVector(corr, -0.5);
          }
        }
        for (let i = 1; i < P.length; i++) collide(P[i]);
      }
      // silk does not stretch: from the gutter out, no point strays more than a segment from the one before
      // (moved with its history, so the pull adds no speed)
      for (let i = 1; i < P.length; i++) {
        const d = P[i].clone().sub(P[i - 1]);
        const len = d.length();
        if (len <= L) continue;
        d.multiplyScalar(L / len - 1);
        P[i].add(d);
        Q[i].add(d);
        collide(P[i]);
      }
      // place the segments along the chain, flat face toward the reader where they hang
      for (let i = 0; i < r.segs.length; i++) {
        const a = P[i], b = P[i + 1];
        const Y = a.clone().sub(b).normalize();
        const hang = Math.abs(Y.dot(g.clone().normalize()));
        const ref = new THREE.Vector3(0, 1, 0).lerp(new THREE.Vector3(0, -Math.sin(SM.LECTERN.TILT), Math.cos(SM.LECTERN.TILT)), hang).normalize();
        const Z = ref.sub(Y.clone().multiplyScalar(ref.dot(Y))).normalize();
        const X = new THREE.Vector3().crossVectors(Y, Z);
        const m = new THREE.Matrix4().makeBasis(X, Y, Z);
        r.segs[i].position.copy(a);
        r.segs[i].quaternion.setFromRotationMatrix(m);
        r.segs[i].scale.setScalar(1 + r.hot * 0.15);
      }
      const last = P[P.length - 1];
      r.charm.position.copy(last);
      r.charm.quaternion.copy(r.segs[r.segs.length - 1].quaternion);
      r.charm.rotateY(Math.sin(this.t * 1.1 + r.ch) * 0.35);
      r.charm.scale.setScalar(1 + r.hot * 0.25);
    }
  }

  // ======================================================================= input
  /** what a ray (world) touches: a page entry, a page, a ribbon */
  private probe(ray: THREE.Ray): { kind: 'ribbon'; i: number } | { kind: 'page'; side: 'L' | 'R'; px: number; py: number; e: PageEntry | null } | null {
    if (this.state !== 'open') return null;
    this.ray.ray.copy(ray);
    const objs: THREE.Object3D[] = [this.pageL, this.pageR];
    for (const r of this.ribbons) objs.push(...r.segs, r.charm);
    const h = this.ray.intersectObjects(objs, false)[0];
    if (!h) return null;
    if (h.object.userData.ribbon !== undefined) return { kind: 'ribbon', i: h.object.userData.ribbon };
    const side = h.object === this.pageL ? 'L' : 'R';
    const uv = h.uv!;
    const px = uv.x * PAGE_W, py = (1 - uv.y) * PAGE_H;
    const e = this.entriesOf(side).find((q) => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h) ?? null;
    return { kind: 'page', side, px, py, e };
  }

  /** book-local x where a ray meets the page plane */
  private planeX(ray: THREE.Ray) {
    this.root.updateMatrixWorld(true);
    const inv = this.book.matrixWorld.clone().invert();
    const r = ray.clone().applyMatrix4(inv);
    const t = (BT + T - r.origin.y) / (r.direction.y || 1e-6);
    return r.origin.x + r.direction.x * t;
  }

  /** the pointer moved (null: off the book): hover lift, the corner peek. Returns a cursor hint. */
  pointerMove(ray: THREE.Ray | null, sx: number): 'pointer' | 'grab' | 'grabbing' | '' {
    const d = this.drag;
    if (d && ray) {
      d.moved = Math.max(d.moved, Math.abs(sx - d.x0));
      const x = this.planeX(ray);
      if (!d.on && d.moved > 10) {
        const to = this.spread + (d.side === 'R' ? 1 : -1);
        if (to >= 0 && to < this.spreads.length && !this.turn && this.state === 'open') {
          d.on = true;
          this.startTurn(to, null, 0, 0.5);
          this.engine.audio.play('page_turn', { volume: 0.35, pitch: 1.1 });
        }
      }
      if (d.on && this.turn) {
        const tr = this.turn;
        const p = tr.dir > 0 ? clamp01((d.gx - x) / (d.gx + W)) : 1 - clamp01((x - d.gx) / (W - d.gx));
        d.v = damp(d.v, (p - tr.p) / Math.max(1e-3, 1 / 60), 10, 1 / 60);
        tr.p = p;
        return 'grabbing';
      }
    }
    const h = ray ? this.probe(ray) : null;
    for (const r of this.ribbons) if (h?.kind === 'ribbon' && h.i === r.ch) r.hot = 1;
    if (h?.kind === 'page' && h.e) {
      this.hover = { side: h.side, e: h.e };
      this.focus = -1;
    } else if (this.focus < 0) this.hover = null;
    // the outer corner of a page lifts a little under the cursor: it can be turned
    const tr = this.turn;
    const margin = h?.kind === 'page' && !h.e && (h.side === 'R' ? h.px > PAGE_W * 0.72 : h.px < PAGE_W * 0.28);
    const to = h?.kind === 'page' ? this.spread + (h.side === 'R' ? 1 : -1) : -1;
    if (margin && !tr && !this.queue.length && to >= 0 && to < this.spreads.length && !this.drag) this.startTurn(to, 0.045, 0.9, h.py > PAGE_H / 2 ? 0.9 : -0.9, true);
    else if (tr?.peek && !margin) tr.goal = tr.dir > 0 ? 0 : 1;
    if (h?.kind === 'ribbon') return 'pointer';
    if (h?.kind === 'page') return h.e?.inspect ? 'pointer' : 'grab';
    return '';
  }

  pointerDown(ray: THREE.Ray, sx: number, sy: number) {
    const h = this.probe(ray);
    if (h?.kind !== 'page') return false;
    if (this.turn?.peek) this.endTurn(false);
    this.drag = { side: h.side, x0: sx, y0: sy, gx: this.planeX(ray), moved: 0, on: false, last: 0, v: 0 };
    return true;
  }

  /** returns true if the pointer was used (a drag ended or a click landed on the book) */
  pointerUp(ray: THREE.Ray | null) {
    const d = this.drag;
    this.drag = null;
    if (d?.on && this.turn) {
      const tr = this.turn;
      const prog = tr.dir > 0 ? tr.p : 1 - tr.p;
      const fling = tr.dir > 0 ? d.v : -d.v;
      tr.goal = prog > 0.42 || fling > 1.2 ? (tr.dir > 0 ? 1 : 0) : tr.dir > 0 ? 0 : 1;
      tr.speed = 2.4;
      return true;
    }
    if (!ray) return false;
    return this.click(ray);
  }

  private click(ray: THREE.Ray) {
    const h = this.probe(ray);
    if (!h) return false;
    if (this.puppet && !this.puppet.out && !(h.kind === 'page' && h.e?.inspect)) {
      this.dismiss();
      return true;
    }
    if (h.kind === 'ribbon') {
      this.pullRibbon(h.i);
      return true;
    }
    if (h.e?.inspect) {
      this.inspect(h.e.inspect);
      return true;
    }
    if (h.side === 'R') this.next();
    else this.prev();
    return true;
  }

  private pullRibbon(ch: number) {
    const i = this.spreads.findIndex((s) => s.chapter === ch);
    if (i < 0) return;
    const r = this.ribbons[ch];
    r.hot = 1;
    for (const p of r.pts.slice(2)) p.y += 0.02;
    this.engine.audio.play('ui_click', { volume: 0.35, pitch: 1.3 });
    this.goTo(i);
  }

  /** keys and pad: 'next' | 'prev' | 'up' | 'down' | 'act' | 'back' | 'chapter:<n>'; false when 'back' has nothing left to undo */
  command(c: string) {
    if (c === 'back') return this.dismiss();
    if (this.state !== 'open') return true;
    if (c === 'next') this.next();
    else if (c === 'prev') this.prev();
    else if (c.startsWith('chapter:')) this.pullRibbon(+c.slice(8));
    else if (c === 'up' || c === 'down') {
      const all = this.allEntries();
      if (!all.length) return true;
      this.focus = this.focus < 0 ? (c === 'down' ? 0 : all.length - 1) : (this.focus + (c === 'down' ? 1 : -1) + all.length) % all.length;
      this.hover = all[this.focus];
    } else if (c === 'act') {
      const f = this.hover;
      if (f?.e.inspect) this.inspect(f.e.inspect);
      else if (this.puppet) this.dismiss();
    }
    return true;
  }

  /** the pad (polled): A act, B back, shoulders / d-pad left-right turn, d-pad up-down or the stick move the focus */
  private pollPad(): string[] {
    const out: string[] = [];
    let gp: Gamepad | null = null;
    try {
      for (const g of navigator.getGamepads?.() ?? []) if (g?.connected) (gp = g);
    } catch {
      return out;
    }
    if (!gp) return out;
    const b = gp.buttons.map((x) => x.pressed);
    const was = this.pad.prev;
    const hit = (i: number) => !!b[i] && !was[i];
    if (hit(0)) out.push('act');
    if (hit(1)) out.push('back');
    if (hit(4) || hit(14)) out.push('prev');
    if (hit(5) || hit(15)) out.push('next');
    if (hit(12)) out.push('up');
    if (hit(13)) out.push('down');
    const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
    if (Math.abs(ax) > 0.6 && Math.abs(this.pad.ax) <= 0.6) out.push(ax > 0 ? 'next' : 'prev');
    if (Math.abs(ay) > 0.6 && Math.abs(this.pad.ay) <= 0.6) out.push(ay > 0 ? 'down' : 'up');
    this.pad = { prev: b, ax, ay };
    return out;
  }

  /** pad commands this frame (the hall routes 'back' itself) */
  padCommands() {
    return this.pollPad();
  }

  // ======================================================================= camera
  /** where the camera wants to be: reading the spread, or stepped back to show a raised creature */
  frame(aspect: number, mode: 'read' | 'inspect' | 'overview'): { pos: THREE.Vector3; look: THREE.Vector3; fov: number } {
    this.root.updateMatrixWorld(true);
    const q = new THREE.Quaternion();
    this.board.getWorldQuaternion(q);
    const n = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const toReader = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const c = this.restWorld().add(n.clone().multiplyScalar(BT + T));
    const fov = 42;
    const th = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    if (mode === 'overview') {
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));
      const look = this.root.localToWorld(new THREE.Vector3(0.25, 0.85, -0.6));
      return { pos: look.clone().addScaledVector(f, 3.1).add(new THREE.Vector3(0.9, 0.55, 0)), look, fov: 42 };
    }
    // fit the spread (boards included) with a little air, leaving the bottom strip for the hint line
    // (a little more below: the ribbons hanging over the rail)
    const sw = 2 * (W + SQ + HINGE) * 1.08, sh = (H + 2 * SQ) * 1.12 + 0.07;
    let d = Math.max(sw / (2 * th * aspect), sh / (2 * th));
    const beta = mode === 'inspect' ? 0.45 : 0.3;
    if (mode === 'inspect') d *= 1.55;
    const dir = n.clone().multiplyScalar(Math.cos(beta)).addScaledVector(toReader, Math.sin(beta)).normalize();
    const look = c.clone().addScaledVector(toReader, mode === 'read' ? 0.04 : -0.012);
    if (mode === 'inspect') look.add(new THREE.Vector3(0, 0.17, 0));
    return { pos: look.clone().addScaledVector(dir, d), look, fov };
  }

  // ======================================================================= frame
  update(dt: number, rdt: number, cam: THREE.Vector3, lit = true) {
    this.t += rdt;
    const t = this.t;
    // the reading light comes up while you read (its shadow is only drawn then)
    this.key.intensity = damp(this.key.intensity, lit ? KEY : 0, 3, rdt);
    this.key.shadow.autoUpdate = this.key.intensity > 0.05;
    // (its shadow map is made on its first draw: drawn once even while the light is down, so the
    // samplers never see a missing depth map)
    if (!this.key.shadow.map) this.key.shadow.needsUpdate = true;
    // the lamp's flame breathes
    this.lampLight.intensity = LAMP * (1 + Math.sin(t * 8.7) * 0.07 + Math.sin(t * 21.3) * 0.04);
    if (Math.random() < rdt * 8) {
      const fp = this.root.localToWorld(new THREE.Vector3(...SM.LECTERN.FLAME));
      this.particles.emit({ pos: fp, count: 1, spread: 0.005, up: 0.06, life: [0.2, 0.4], size: [0.03, 0.008], sprite: ['flame0', 'flame1', 'flame2', 'flame3'], color: 0xffb050, additive: true, animate: true });
    }
    // dust motes turning in the reading light
    if (this.book.visible && Math.random() < rdt * 7) {
      const c = this.restWorld();
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * 0.42;
      this.particles.emit({ pos: { x: c.x + Math.cos(a) * rr - 0.1, y: c.y + 0.05 + Math.random() * 0.85, z: c.z + Math.sin(a) * rr * 0.7 }, vel: { x: (Math.random() - 0.5) * 0.02, y: 0.006, z: (Math.random() - 0.5) * 0.02 }, count: 1, life: [4, 8], size: [0.0045, 0.0045], sprite: 'dot2', color: 0xffe6b8, additive: true, alpha: 0.85, drag: 0.3, jitter: 0.01, fadeIn: 1.2 });
    }
    // the arrival
    if (this.flight) {
      const f = this.flight;
      f.t += rdt / 0.85;
      const k = ease(clamp01(f.t));
      const end = this.restWorld();
      const u = 1 - k;
      const p = f.from.clone().multiplyScalar(u * u).add(f.ctrl.clone().multiplyScalar(2 * u * k)).add(end.clone().multiplyScalar(k * k));
      if (this.book.parent !== this.root) this.root.add(this.book);
      this.book.position.copy(this.root.worldToLocal(p));
      const qb = new THREE.Quaternion();
      this.board.getWorldQuaternion(qb);
      const qr = new THREE.Quaternion();
      this.root.getWorldQuaternion(qr);
      const local = qr.clone().invert().multiply(qb);
      const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(k * Math.PI) * 0.5, (1 - k) * 1.8, Math.sin(k * Math.PI * 2) * 0.25));
      this.book.quaternion.copy(local).multiply(spin);
      this.book.scale.setScalar(0.16 + 0.84 * Math.pow(k, 0.7));
      // the covers flap like the hall's flying books, settling shut for the landing
      const flap = (1 - k) * (0.55 + Math.sin(t * 13) * 0.45);
      this.rightHalf.rotation.z = Math.PI - flap * 0.9;
      this.spineShape(this.rightHalf.rotation.z);
      if (Math.random() < rdt * 40) this.particles.emit({ pos: p, count: 1, spread: 0.08, up: 0.05, life: [0.4, 0.8], size: [0.03, 0.004], sprite: ['ankh', 'eye', 'feather', 'scarab', 'star4'], color: [0xffe08a, 0x9ad8ff], additive: true, drag: 1.5 });
      if (f.t >= 1) {
        this.land(false);
        this.engine.audio.play('book_close', { volume: 0.45, pitch: 0.8 });
        this.particles.emit({ pos: end, count: 18, spread: 0.35, up: 0.15, life: [0.6, 1.4], size: [0.03, 0.012], sprite: ['puff0', 'puff1'], color: 0xe8dcc0, alpha: 0.45, drag: 2.2 });
        this.open();
      }
    }
    // opening and closing
    if (this.state === 'opening' || this.state === 'closing') {
      const opening = this.state === 'opening';
      this.openK = clamp01(this.openK + (opening ? 1 : -1) * rdt / 0.62);
      const k = ease(this.openK);
      this.setOpen(k);
      if (opening && this.openK >= 1) {
        this.state = 'open';
        this.particles.emit({ pos: this.restWorld().add(new THREE.Vector3(0, 0.05, 0)), count: 14, spread: 0.3, up: 0.12, life: [1, 2.2], size: [0.012, 0.004], sprite: 'dot2', color: 0xffe6b8, additive: true, drag: 1.2 });
        this.onOpened?.();
      } else if (!opening && this.openK <= 0) this.state = 'closed';
    }
    // pages waiting for pictures: look again now and then
    if (this.state === 'open' || this.state === 'opening') {
      pumpCards(this.engine.renderer, this.hero, 5);
      for (const side of ['L', 'R'] as const) {
        const pt = this.tex.get(this.spread + side);
        if (!pt || pt.painted.missing <= 0 || pt.stale > 6) continue;
        pt.recheck -= rdt;
        if (pt.recheck <= 0) {
          const before = pt.painted.missing;
          this.repaint(this.spread, side, pt);
          // pictures still on their way: look again soon; nothing new and nothing pending: back off
          const idle = pt.painted.missing === before && ItemArt.pending === 0;
          pt.stale = idle ? pt.stale + 1 : 0;
          pt.recheck = idle ? 0.8 * pt.stale : 0.4;
        }
      }
      // paint the neighbours while idle, one page a frame
      if (!this.turn) {
        paint: for (const i of [this.spread + 1, this.spread - 1])
          for (const side of ['L', 'R'] as const)
            if (i >= 0 && i < this.spreads.length && !this.tex.has(i + side)) {
              this.page(i, side);
              break paint;
            }
      }
    }
    this.updateTurn(rdt);
    this.updateLift(rdt);
    this.updatePuppet(rdt, cam);
    if (this.book.visible && this.state !== 'flying') this.updateRibbons(rdt);
    void dt;
  }

  dispose() {
    this.dismiss(true);
    for (const t of this.tex.values()) t.tex.dispose();
    this.tex.clear();
    for (const m of this.mats) m.dispose();
    this.liftMat.dispose();
    for (const g of [this.leafGeoF, this.leafGeoB, this.spine.geometry, this.liftMesh.geometry, this.pageL.geometry, this.pageR.geometry, this.hit.geometry]) g.dispose();
    (this.hit.material as THREE.Material).dispose();
    this.key.shadow.map?.dispose();
    this.root.removeFromParent();
  }
}

// ======================================================================= geometry
/** the spine's leather between the two hinges for the right half swung to phi, bowed out (a Bezier, extruded along the spine) */
function writeSpine(g: THREE.BufferGeometry, phi: number) {
  const ax = -HINGE, ay = 0;
  const c = Math.cos(phi), s = Math.sin(phi), py = BT + T;
  const bx = HINGE * c - (0 - py) * s, by = HINGE * s + (0 - py) * c + py;
  // the leather bows outward: down under the gutter when the book lies open, out past the hinges when shut
  const th = -Math.PI / 2 + phi / 2;
  const ox = Math.cos(th), oy = Math.sin(th);
  const d = Math.hypot(bx - ax, by - ay);
  const shut = phi / Math.PI;
  const k = (0.2 * d + 0.003) * Math.sqrt(shut) + 0.001;
  // lying open, the leather shows in the gutter between the boards' edges, not down in the lectern
  const lift = (1 - shut) * BT * 0.6;
  const P = [
    [ax, ay + lift],
    [ax + ox * k, ay + oy * k + lift],
    [bx + ox * k, by + oy * k + lift],
    [bx, by + lift],
  ];
  const N = 10, z0 = -H / 2 - SQ, z1 = H / 2 + SQ;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const x = u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0];
    const y = u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1];
    pos.push(x, y, z0, x, y, z1);
    uv.push(t, 0, t, 1);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

/** the soul book shut, centred on its middle (the ride's ledger flies it at the camera on the way into the hall) */
export function closedSoulBook(): { g: THREE.Group; dispose: () => void } {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.set(HINGE + W / 2, -(BT + T), 0);
  const lb = new THREE.Mesh(vgeo('boardL', () => SM.bookBoard(-1, false)), sharedVoxelMaterial);
  lb.position.x = -HINGE;
  const edge = new THREE.MeshStandardMaterial({ map: pageEdgeTexture(), color: 0xffffff, roughness: 0.42, metalness: 0.55 });
  const bl = new THREE.Mesh(blockGeo(-1), edge);
  const half = new THREE.Group();
  half.position.y = BT + T;
  half.rotation.z = Math.PI;
  const rb = new THREE.Mesh(vgeo('boardR', () => SM.bookBoard(1, true)), sharedVoxelMaterial);
  rb.position.set(HINGE, -(BT + T), 0);
  const br = new THREE.Mesh(blockGeo(1), edge);
  br.position.y = -(BT + T);
  half.add(rb, br);
  const sm = new THREE.MeshStandardMaterial({ map: spineTexture(), roughness: 0.7, side: THREE.DoubleSide });
  const sg = new THREE.BufferGeometry();
  writeSpine(sg, Math.PI);
  const sp = new THREE.Mesh(sg, sm);
  inner.add(lb, bl, half, sp);
  g.add(inner);
  return {
    g,
    dispose: () => {
      g.removeFromParent();
      bl.geometry.dispose();
      br.geometry.dispose();
      sg.dispose();
      edge.dispose();
      sm.dispose();
    },
  };
}
/** a resting page surface (side -1 left, 1 right), u from the spine out, uv laid so the page reads */
function pageGeo(side: -1 | 1) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NV; j++)
    for (let i = 0; i <= NU; i++) {
      const z = -H / 2 + (j / NV) * H;
      pos.push(side * PROF.xs[i], PROF.ys[i], z);
      uv.push(side > 0 ? i / NU : 1 - i / NU, 1 - j / NV);
      if (i < NU && j < NV) {
        const a = j * (NU + 1) + i, b = a + NU + 1;
        if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** the page block's edges: the fore-edge and the head and tail, following the page profile down to the board */
function blockGeo(side: -1 | 1) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], u0: number, u1: number, v0: number, v1: number) => {
    const n = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const y0 = BT;
  // head (z = -H/2) and tail (z = +H/2)
  for (const zs of [-1, 1]) {
    const z = (zs * H) / 2;
    for (let i = 0; i < NU; i++) {
      const xa = side * PROF.xs[i], xb = side * PROF.xs[i + 1];
      const a = [xa, PROF.ys[i], z], b = [xb, PROF.ys[i + 1], z], c = [xb, y0, z], d = [xa, y0, z];
      const flip = (side > 0) !== (zs > 0);
      if (flip) quad(a, d, c, b, 0, 1, 0, 1);
      else quad(a, b, c, d, 0, 1, 0, 1);
    }
  }
  // the fore-edge
  const xf = side * PROF.xs[NU];
  const a = [xf, PROF.ys[NU], -H / 2], b = [xf, PROF.ys[NU], H / 2], c = [xf, y0, H / 2], d = [xf, y0, -H / 2];
  if (side > 0) quad(a, b, c, d, 0, 4, 0, 1);
  else quad(a, d, c, b, 0, 1, 0, 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** the free leaf's grid (positions written every frame); the back face reads the left page's way */
function leafGeo(back: boolean) {
  const pos = new Float32Array((NU + 1) * (NV + 1) * 3);
  const uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NV; j++)
    for (let i = 0; i <= NU; i++) {
      uv.push(back ? 1 - i / NU : i / NU, 1 - j / NV);
      if (i < NU && j < NV) {
        const a = j * (NU + 1) + i, b = a + NU + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
