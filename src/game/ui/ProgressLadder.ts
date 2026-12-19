// THE TRAIL LEDGER: what you are working toward in a run, as one tactile pixel-
// art object on its own HUD layer (a canvas over the run, on the HUD's pixel grid),
// in the HUD's stylized pixel-art style: authored sprites (HudArt.ts) with Alagard
// type on top; only the next boss's portrait is a photograph of its own rig.
//
//  • A worn leather strap hangs down the left edge from a brass buckle, a
//    bandolier with punched notches. Four badges ride on it:
//      RANK     a stamped brass concho; its parchment tag reads the rank and the
//               reward of the next one, and eight cartridges sit in their loops
//               on the tag, one per eighth of the bounty to the next rank
//      BOSS     a photograph of the next boss itself (its own rig, posed), the
//               wave it waits at and its name; "NOW" while you fight it
//      ZONE     the treasure-map scrap: the wave that opens the next zone and its
//               name (the storm parting to the next region at 50 and 75)
//      FINDS    a rolled blueprint: blueprints and relics found, all time, with
//               this ride's finds counted on
//    In a fight only the badges and a short figure show; the tags slide out from
//    behind the strap for the 30 s break, and for a few seconds whenever a row
//    changes (it pops, glints and swings).
//  • THE SHOP POINTER: a winged arrow cartouche (3D, ui/HudSet3D) at the screen
//    edge turned toward Ozymandias's walking shop when it is off-screen, beside
//    Gobi's turtle house and the distance on a stepped tag; on screen, the little
//    turtle house rides over him with the distance under it. It shows during
//    the break, when the shop is near, and early in a ride; grey while he is
//    dug in.
//  • FIRST-TIME TIPS: a pinned note slides out under the ledger the first time
//    something new happens (the break, the shop, a rank-up, a boss wave coming,
//    a zone opening, a blueprint or relic found, the first tracked quest, the first
//    death that paid out; other systems ask with ctx.events.emit('tip', id)). Each
//    shows once, ever.
//
// RunScene hooks: construct it once the director exists, dispose it in exit. It
// ticks itself after every engine update (engine.onAfterUpdate) and follows the
// HUD's visibility, so cutscenes, the cave and the Weighing hide it too.
import * as THREE from 'three';
import { rollText } from './HudRoll';
import type { Engine } from '../../engine/Engine';
import type { Ctx } from '../Ctx';
import type { Hud } from './Hud';
import type { WaveDirector } from '../run/WaveDirector';
import type { World } from '../world/World';
import type { Shop } from './Shop';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { VF } from '../../engine/voxel/VoxelModel';
import { buildRigGeo, clearRigCache, RigInstance, type RigSpec } from '../../engine/voxel/Rig';
import { modelEntry } from '../models/lookup';
import { blueprintScroll } from '../models/props/treasure';
import { signpost } from '../models/props/western';
import { sculpt, Surf, fbm3, h3, mixc, mulc, clamp, clamp01, len2, sdRoundBox2, TAU, METAL, KNZ } from './HudKit';
import { SpriteBank, Shot, Sprite, blitC, blitObj, variant, wrap, pixelText, pixelTextWidth } from './HudSprites';
import { text3d, text3dReveal, uiMark, T3D, TYPE } from './Text3D';
import { sprite, nine, HUD_PAL } from './PixelUI';
import { uiScale } from './InkPanel';
import { UiLayout } from './UiLayout';
import { KitBake, drawKit } from './kit/KitBake';
import { HUD_ART as ART } from './HudArt';
import { Blueprints } from '../meta/Blueprints';
import { SUBAREAS } from '../world/RegionGen';
import { NILE_AREAS } from '../world/NileGen';
import { isTouchDevice } from './TouchControls';

export interface LadderDeps {
  engine: Engine;
  ctx: Ctx;
  hud: Hud;
  director: WaveDirector;
  world: World;
  shop: Shop;
  camera: THREE.Camera;
}

const STRAP_L = 128;

// ------------------------------------------------------------------ boss table (mirrors bosses/BossRoster)
const BOSS: Record<string, { name: string; model: string }> = {
  khonsu: { name: 'Avatar of Khonsu', model: 'khonsu_avatar' },
  khonsuSand: { name: 'Khonsu of the Sands', model: 'khonsu_sand' },
  sethos: { name: 'Sethos', model: 'sethos_1' },
  setAvatar: { name: 'Avatar of Set', model: 'sethos_3' },
  bertha: { name: 'Big Bertha', model: 'big_bertha' },
  marshal: { name: 'The Dust Marshal', model: 'dust_marshal_1' },
  sunroller: { name: 'The Sunroller', model: 'sunroller' },
  pharaoh: { name: 'Pharaoh Nekh-Amun', model: 'pharaoh' },
  sandworm: { name: 'Old Gulp', model: 'sandworm' },
  ironclad: { name: 'The Ironclad', model: 'ironclad' },
  thornback: { name: 'Old Thornback', model: 'thorny_lizard_boss' },
};
/** which boss waits at boss wave w (the same table as makeBoss) */
export function bossAt(w: number) {
  let id: string;
  if (w >= 100) id = 'setAvatar';
  else if (w === 85 || w === 50) id = 'sethos';
  else if (w === 75) id = 'khonsuSand';
  else if (w === 5 || w === 35 || w === 65) id = 'khonsu';
  else if (w === 10 || w === 25 || w === 40) id = 'marshal';
  else {
    const first: Record<number, string> = { 15: 'thornback', 20: 'ironclad', 30: 'sandworm', 45: 'bertha', 55: 'pharaoh', 60: 'sunroller' };
    const rot = ['bertha', 'sunroller', 'ironclad', 'sandworm', 'pharaoh', 'thornback'];
    id = first[w] ?? rot[Math.floor(w / 5) % rot.length];
  }
  return { id, ...BOSS[id] };
}

// ------------------------------------------------------------------ first-time tips
const TIP_KEY = 'dustup-tips-v1';
const TIPS: Record<string, string> = {
  ledger: 'Rank, boss and finds',
  break: 'Break: heal up and shop',
  shop: 'Follow the shop bell',
  rank: 'Rank up: keep one card',
  boss: 'A boss rides in next',
  zone: 'A new zone is open',
  blueprint: 'Blueprint kept forever',
  relic: 'Relic: it pays the bank',
  tracker: isTouchDevice() ? 'Tap the plaque: next quest' : 'J tracks the next quest',
  tally: 'Every death pays out',
};
function seenTips(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(TIP_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  t: number;
  c: string;
}
interface Row {
  /** the figure shown next to the badge in a fight */
  short: string;
  title: string;
  sub: string;
  /** pops when it changes */
  pop: number;
  key: string;
  /** 0..1 how far its tag is slid out */
  slide: number;
}

const _cv = new THREE.Vector3();
export class ProgressLadder {
  private cv = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private bank = SpriteBank.get();
  private s = 2;
  private w = 0;
  private h = 0;
  private t = 0;
  private show = 0;
  /** seconds the tags stay out after something changed */
  private hold = 10;
  private rows: Row[] = [];
  private sparks: Spark[] = [];
  private bp0 = 0;
  private rel0 = 0;
  private bpRun = 0;
  private relRun = 0;
  private counts = { bp: { found: 0, total: 0 }, rel: { found: 0, total: 0 } };
  private unsub: (() => void)[] = [];
  // compass
  private cmp = { x: 0, y: 0, show: 0, ang: 0, on: false, under: 1 };
  // tips
  private seen = seenTips();
  private tipQ: string[] = [];
  /** bodies near: the tags and the tips keep out of the way */
  private fight = false;
  private tip: { id: string; t: number } | null = null;
  /** where the showing tip sits (HUD px): the shop compass keeps off it */
  private tipRect: { x: number; y: number; w: number; h: number } | null = null;
  /** the right edge of the strap's badges and figures, and the strap's vertical span (HUD px): the tip and the
   * compass keep clear of them so nothing crowds the medallions */
  private figR = 60;
  private colSpan: [number, number] = [0, 0];
  private tipHold = 0;
  private lastZone = 0;
  private wasBreak = false;

  constructor(private d: LadderDeps) {
    this.c = this.cv.getContext('2d')!;
    this.cv.id = 'ledger';
    this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;image-rendering:pixelated';
    d.engine.overlay.appendChild(this.cv);
    this.resize();
    this.readCounts();
    this.bp0 = this.counts.bp.found;
    this.rel0 = this.counts.rel.found;
    this.lastZone = d.world.activeZone;
    const ev = d.ctx.events;
    const on = (e: string, f: (...a: any[]) => void) => this.unsub.push(ev.on(e, f));
    on('blueprintFound', () => {
      this.bpRun++;
      this.readCounts();
      this.poke(3);
      this.want('blueprint');
    });
    on('relicFound', () => {
      this.relRun++;
      this.readCounts();
      this.poke(3);
      this.want('relic');
    });
    on('rankUp', () => {
      this.poke(0);
      this.want('rank');
    });
    on('intermission', (b: { next?: number }) => {
      this.want('break');
      if ((b?.next ?? 0) % 5 === 0) this.want('boss');
    });
    // other systems ask for a tip by id (run/Progression: the tracked quest, Anubis' tally)
    on('tip', (id: string) => TIPS[id] && this.want(id));
    this.want('ledger');
    for (let i = 0; i < 4; i++) this.rows.push({ short: '', title: '', sub: '', pop: 0, key: '', slide: 0 });
    d.engine.onAfterUpdate.push(this.tick);
  }
  private tick = (_dt: number, rdt: number) => this.update(rdt);

  private resize() {
    this.s = this.d.hud.scale || uiScale();
    const w = Math.ceil(window.innerWidth / this.s), h = Math.ceil(window.innerHeight / this.s);
    if (w === this.w && h === this.h) return;
    this.w = this.cv.width = w;
    this.h = this.cv.height = h;
    this.c.imageSmoothingEnabled = false;
  }

  private readCounts() {
    try {
      this.counts.bp = Blueprints.count();
      let f = 0, t = 0;
      for (const r of Blueprints.relics()) {
        f += r.found;
        t += r.total;
      }
      this.counts.rel = { found: f, total: t };
    } catch {
      /* no save */
    }
  }

  /** a row changed: it pops and the tags slide out for a few seconds */
  private poke(i: number) {
    const r = this.rows[i];
    if (r) r.pop = 1;
    this.hold = Math.max(this.hold, 6);
  }

  private want(id: string) {
    if (this.seen.has(id) || this.tipQ.includes(id) || this.tip?.id === id) return;
    this.tipQ.push(id);
  }

  // ---------------------------------------------------------------- pictures (authored pixel sprites)
  private ledgerCache = new Map<string, Sprite>();
  /** a canvas as the Sprite shape the paint code uses */
  private asSprite(key: string, make: () => HTMLCanvasElement): Sprite {
    let sp = this.ledgerCache.get(key);
    if (!sp) {
      const cv = make();
      sp = { cv, w: cv.width, h: cv.height, bx: 0, by: 0, bw: cv.width, bh: cv.height };
      this.ledgerCache.set(key, sp);
    }
    return sp;
  }
  /** the leather strap hanging from its brass buckle */
  private strap() {
    return this.asSprite('strap', () => {
      const w = ART.strap.w, h = STRAP_L + 18;
      const cv = document.createElement('canvas');
      cv.width = Math.max(w, ART.buckle.w);
      cv.height = h;
      const g = cv.getContext('2d')!;
      const sx = Math.round((cv.width - w) / 2);
      for (let y = 6; y < h; y += ART.strap.h) g.drawImage(sprite(ART.strap), sx, y);
      g.drawImage(sprite(ART.buckle), Math.round((cv.width - ART.buckle.w) / 2), 0);
      return cv;
    });
  }
  private concho(S: number) {
    void S;
    return this.asSprite('concho', () => sprite(ART.concho_l));
  }
  /** a pinned parchment tag (the authored torn-parchment frame), its nail at the left or the top */
  private paper(W: number, H: number, pin: 'left' | 'top') {
    return this.asSprite(`paper${W}x${H}${pin}`, () => {
      const cv = document.createElement('canvas');
      cv.width = W + 4;
      cv.height = H + 6;
      const g = cv.getContext('2d')!;
      g.drawImage(nine(ART.nine_parch, W, H, 8), 2, 3);
      const nl = sprite(ART.nail);
      if (pin === 'left') g.drawImage(nl, 3, Math.round(3 + H / 2 - nl.height / 2));
      else g.drawImage(nl, Math.round(2 + W / 2 - nl.width / 2), 3);
      return cv;
    });
  }
  private cartridge() {
    return this.asSprite('cart', () => sprite(ART.cart));
  }
  /** the zone badge (a signpost) and the finds badge (a blueprint roll) */
  private prop(name: string, S: number, ..._rest: unknown[]) {
    void S;
    return this.asSprite('prop:' + name, () => sprite(name === 'sign' ? ART.signpost : ART.prize_blueprint));
  }
  /** the next boss, photographed from its own rig (its portrait in the badge; built once, then let go) */
  private boss(key: string, S: number) {
    return this.bank.get('lg:boss', key + '@' + S, 40, (): Shot | null => {
      const spec = modelEntry(key)?.() as RigSpec | undefined;
      if (!spec?.parts) return null;
      const ck = 'ledger:' + key;
      const rig = new RigInstance(buildRigGeo(spec, ck), { material: this.bank.material() });
      // head and shoulders: the top of the rig fills the badge, a bright rim cutting it off the dark well
      return {
        obj: wrap(rig.root), w: S, h: S, yaw: 0.45, pitch: 0.08, fill: 2.2, dy: 0.3, rim: '#fff0c8',
        after: () => {
          rig.root.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
          clearRigCache(ck);
        },
      };
    });
  }
  /** device px per HUD px: the pictures are photographed at screen resolution and drawn at their HUD size, so they
   *  stay crisp (never a small picture blown up into chunky pixels) */
  private get dpx() {
    return Math.max(1, Math.min(3, (this.d.hud as unknown as { res?: number }).res ?? 2));
  }
  /** Gobi's turtle house, the shop marker's picture: a photograph of the real rig, at screen resolution (S HUD px) */
  private turtle(S: number, grey: boolean) {
    void grey;
    const D = Math.round(S * this.dpx);
    return this.bank.get('lg:turtle', D, 35, (): Shot | null => {
      const spec = modelEntry('turtle_house')?.() as RigSpec | undefined;
      if (!spec?.parts) return null;
      const ck = 'ledger:turtle_house';
      const rig = new RigInstance(buildRigGeo(spec, ck), { material: this.bank.material() });
      return {
        obj: wrap(rig.root), w: D, h: D, yaw: 0.65, pitch: 0.14, fit: true, rim: '#fff0c8',
        after: () => {
          rig.root.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
          clearRigCache(ck);
        },
      };
    });
  }
  // ---------------------------------------------------------------- state -> rows
  private compute() {
    const { ctx, director: dr, world } = this.d;
    const run = ctx.run;
    const R = this.rows;
    // rank
    const frac = clamp01(run.bounty / Math.max(1, run.bountyToNext));
    R[0].short = String(run.rank);
    R[0].title = `RANK ${run.rank}`;
    R[0].sub = `to rank ${run.rank + 1}: a card`;
    // the next boss: the wave you are on or the one coming
    const cur = Math.max(1, dr.inBreak ? dr.nextWave : dr.wave || 1);
    const bw = Math.ceil(cur / 5) * 5;
    const fighting = dr.phase === 'boss' && dr.wave === bw;
    const b = bossAt(bw);
    R[1].short = fighting ? 'NOW' : String(bw);
    R[1].title = fighting ? 'BOSS: NOW' : `WAVE ${bw} BOSS`;
    R[1].sub = b.name;
    // the next zone (or the storm parting to the next region)
    const zs = world.sa.zones, zi = world.activeZone;
    const next = zs[zi + 1];
    const zw = zs[zi]?.waves?.[1] ?? bw;
    const area = world.sa.key;
    if (next) {
      R[2].short = String(zw);
      R[2].title = `WAVE ${zw} OPENS`;
      R[2].sub = next.name;
    } else if (area !== 'C') {
      const to = world.sa.nile ? NILE_AREAS[area === 'A' ? 'B' : 'C'] : SUBAREAS[area === 'A' ? 'B' : 'C'];
      R[2].short = String(zw);
      R[2].title = `WAVE ${zw}: STORM PARTS`;
      R[2].sub = to.name;
    } else {
      R[2].short = '100';
      R[2].title = 'WAVE 100';
      R[2].sub = 'the storm breaks';
    }
    // finds
    const c = this.counts;
    R[3].short = `${c.bp.found}/${c.bp.total}`;
    R[3].title = `BLUEPRINTS ${c.bp.found}/${c.bp.total}`;
    const runFinds = this.bpRun + this.relRun;
    R[3].sub = `relics ${c.rel.found}/${c.rel.total}` + (runFinds ? `  +${runFinds} this ride` : '');
    // a row whose meaning changed pops
    R.forEach((r, i) => {
      const k = i === 0 ? r.short : r.title + r.sub;
      if (r.key && k !== r.key && i !== 3) this.poke(i);
      r.key = k;
    });
    return { frac, boss: b, fighting };
  }

  // ---------------------------------------------------------------- per frame
  update(rdt: number) {
    const dt = Math.min(0.1, rdt);
    this.t += dt;
    this.resize();
    const { hud, engine: eng, director: dr, world } = this.d;
    const c = this.c;
    c.clearRect(0, 0, this.w, this.h);
    const vis = hud.visible && !eng.paused;
    this.show += ((vis ? 1 : 0) - this.show) * Math.min(1, dt * 6);
    if (this.show < 0.02) return;
    this.bank.pump(eng.renderer, 2);
    const S = this.compute();
    // tips: the zone opening, the shop in sight
    if (world.activeZone !== this.lastZone) {
      this.lastZone = world.activeZone;
      this.want('zone');
      this.hold = Math.max(this.hold, 6);
    }
    const shop = this.d.shop.nearestShop();
    if (shop && shop.dist < 140 && !shop.visited) this.want('shop');
    const brk = dr.inBreak;
    // a fight on: bodies within reach of the hunter (the view's anchor)
    this.fight = !!this.d.ctx.enemies.nearest(this.d.camera.position as THREE.Vector3, 24);
    if (brk && !this.wasBreak) this.hold = Math.max(this.hold, 3);
    this.wasBreak = brk;
    this.hold = Math.max(0, this.hold - dt);
    // a first-time tip takes the tags' place beside the strap while it shows
    const tipOn = !!this.tip || (this.tipQ.length > 0 && this.show > 0.9);
    const open = (brk || (this.hold > 0 && !this.fight)) && !tipOn;
    const k = 1;
    const x0 = Math.round(-30 * (1 - this.show)) + 4;
    // (a clear gap under the purse: the strap's buckle never touches the gold coin)
    const top = Math.max(72, Math.round(this.h * 0.2));
    this.paintLedger(c, dt, x0, top, open, S, k);
    // right of the badges and their figures, below the day plaque, its tag and the hourglass (never over them)
    this.paintTip(c, dt, Math.max(x0 + 52, this.figR + 8), Math.max(top + 10, hud.topCentreBottom() + 8));
    this.paintCompass(c, dt, shop, brk);
    this.paintSparks(c, dt);
  }

  /** a 3D prop photographed for a medallion's well (IconFactory via the sprite bank: inked, the HUD palette) */
  private model3d(name: string, S: number, make: () => { model: import('../../engine/voxel/VoxelModel').VoxelModel; voxelSize: number }, yaw = 0.5, pitch = 0.18) {
    return this.bank.get('lg:' + name, S, 30, (): Shot | null => {
      const m = make();
      const geo = buildVoxelGeometry(m.model, { voxelSize: m.voxelSize, pivot: 'center' });
      const mesh = new THREE.Mesh(geo, this.bank.material());
      return { obj: wrap(mesh), w: S, h: S, yaw, pitch, fit: true, rim: '#fff0c8', after: () => geo.dispose() };
    });
  }

  /**
   * THE COUNTERS: the left pylon rail's slots (ui/HudSet3D, laid out by the HUD: hud.anchors.frame), slots 1..3
   * under the purse: each a stepped square well holding a 3D photograph (the next boss's head, the signpost to the
   * next zone, a blueprint scroll) and an onyx strip with its figure in big type, rolling over as it changes. When
   * the tags are out (a break, a change) each figure gives way to a hanging paper tag with its line, slid out right
   * of the slot. A change pops the slot (the frame springs and glints it: hud.ledgerPop).
   */
  private paintLedger(c: CanvasRenderingContext2D, dt: number, _x0: number, _top: number, open: boolean, S: ReturnType<ProgressLadder['compute']>, k: number) {
    void k;
    const hud = this.d.hud;
    const F = hud.anchors.frame;
    // (no figure without its frame: they wait for the HUD set's pieces)
    if (!F || !hud.frameUp) return;
    const K = this.s;
    // each picture fills its well, standing a little proud of the gilt rim
    const icS = Math.round(F.slots[1].well.s * 1.2);
    // (photographed at screen resolution, drawn at icS HUD px: crisp, never blown-up pixels)
    const icD = Math.round(icS * this.dpx);
    const icons: (Sprite | null)[] = [
      null,
      this.boss(S.boss.model, icD),
      // (a three-armed post, pointing both ways: it reads as a signpost, never as a numeral)
      this.model3d('sign1', icD, () => signpost(1), 0.12, 0.1),
      this.model3d('scroll', icD, () => blueprintScroll('gun'), 0.9, 0.35),
    ];
    let figR = 0;
    for (let i = 1; i < this.rows.length && i < F.slots.length; i++) {
      const r = this.rows[i];
      const sl = F.slots[i];
      r.pop = Math.max(0, r.pop - dt * 1.6);
      hud.ledgerPop[i] = r.pop;
      const want = open ? 1 : 0;
      r.slide += (want - r.slide) * Math.min(1, dt * (want ? 7 - i : 9));
      // the figure in the strip (fading as the tag comes out)
      const fig = (1 - r.slide) * this.show;
      if (fig > 0.03 && r.short) {
        const st = sl.strip;
        const hot = i === 1 && S.fighting;
        rollText(c, 'ledger:' + i, r.short, st.x + st.w / 2, sl.y - 9, st, { color: hot ? '#ff8a6a' : '#ffe9b0', hot: '#ffffff', outline: '#0a0604', align: 'center', alpha: fig }, dt);
      }
      figR = Math.max(figR, sl.box.x + sl.box.w);
      // (the tags slide out right of the whole cluster, never over the cell beside)
      if (r.slide > 0.02) this.paintTag(c, r, i, F.column.x + F.column.w + 2, sl.y, S);
      // the picture in the well
      const ic = icons[i];
      const sz = 1 + 0.18 * Math.sin(r.pop * Math.PI);
      if (ic) blitObj(c, ic, sl.well.x, sl.y - 1, 1, this.show, icS * sz, ((icS * ic.h) / Math.max(1, ic.w)) * sz);
      if (r.pop > 0.6 && Math.random() < dt * 30) this.spark(sl.well.x + (Math.random() - 0.5) * 16, sl.y + (Math.random() - 0.5) * 14);
    }
    this.figR = figR;
    this.colSpan = [F.head.y, F.slots[3].box.y + F.slots[3].box.h];
    // world text (enemy callouts) keeps off the column (css px)
    const s = this.s;
    UiLayout.zone('ledger', [{ x: 0, y: F.head.y * s, w: (figR + 8) * s, h: (this.colSpan[1] - F.head.y) * s }]);
  }

  /** the row's line on a hanging paper slip (the kit's torn tip strip on its brass tack), clear of the medallions */
  private paintTag(c: CanvasRenderingContext2D, r: Row, i: number, x: number, cy: number, S: ReturnType<ProgressLadder['compute']>) {
    void S;
    const tw = Math.max(pixelTextWidth(r.title, 16), pixelTextWidth(r.sub, 16) + 4);
    const W = Math.min(230, Math.ceil((tw + 26) / 8) * 8);
    const H = 30;
    const pp = KitBake.strip('tip', W, H, this.s, { tack: true });
    const e = 1 - Math.pow(1 - r.slide, 3);
    const px = Math.round(x - (W + 10) * (1 - e));
    const swing = Math.sin(this.t * 1.3 + i) * 0.4 + Math.sin(r.pop * Math.PI * 3) * r.pop * 2;
    // it slides out from behind the medallion
    c.save();
    c.beginPath();
    c.rect(x - 2, cy - 30, this.w, 60);
    c.clip();
    if (pp) drawKit(c, pp, px, cy - H / 2 + Math.round(swing), this.show * Math.min(1, r.slide * 2));
    const tx = px + 14, ty = cy - 14 + Math.round(swing);
    c.globalAlpha = this.show * clamp01(r.slide * 1.6 - 0.4);
    pixelText(c, r.title, tx, ty, { size: 16, color: '#3a1c0a', lip: '#f6e8c4' });
    pixelText(c, r.sub, tx, ty + 13, { size: 16, color: i === 1 ? '#8a2016' : '#6a4a28' });
    c.globalAlpha = 1;
    c.restore();
  }

  // ---------------------------------------------------------------- the shop compass
  private paintCompass(c: CanvasRenderingContext2D, dt: number, shop: ReturnType<Shop['nearestShop']>, brk: boolean) {
    const C = this.cmp;
    const run = this.d.ctx.run;
    // (the HUD set draws the winged arrow and its stepped tag where this lays them out: none this frame unless set)
    this.d.hud.compass = null;
    const want = !!shop && !this.d.shop.visiting && shop.dist > 22 && (brk || shop.dist < 170 || run.time < 75);
    C.show += ((want ? 1 : 0) - C.show) * Math.min(1, dt * 4);
    if (C.show < 0.03 || !shop) return;
    const p = this.d.hud.project?.({ x: shop.pos.x, y: shop.pos.y + 8.5, z: shop.pos.z });
    if (!p) return;
    const s = this.s, W = this.w, H = this.h;
    let x = p.x / s, y = p.y / s;
    const onScreen = p.visible && !p.behind && x > 20 && x < W - 20 && y > 30 && y < H - 30;
    const dist = `${Math.round(shop.dist)} m`;
    const TS = 26;
    const tur = this.turtle(TS, shop.hidden);
    const tw = TS, th = tur ? (TS * tur.h) / Math.max(1, tur.w) : TS;
    const al = C.show * this.show;
    if (onScreen) {
      // over Gobi: the little turtle house and the distance under it; where he rides behind the notes and
      // toasts in the right-hand column or a first-time tip, the marker fades back so the words stay clean
      const col = (this.d.hud as unknown as { noteCol?: { left: number; bottom: number } }).noteCol;
      const tr = this.tipRect;
      const overTip = !!tr && x > tr.x - 16 && x < tr.x + tr.w + 16 && y > tr.y - 24 && y < tr.y + tr.h + 12;
      const overAction = (this.d.hud as unknown as { inAction?: (x: number, y: number) => boolean }).inAction?.(x, y) ?? false;
      // (and never over the left column's medallions and plaques)
      const overCol = x - 34 < this.figR && y + 24 > this.colSpan[0] && y - 34 < this.colSpan[1];
      const under = overCol ? 0 : overTip || overAction || (col && x + 26 > col.left && y - 30 < col.bottom) ? 0.18 : 1;
      C.under += (under - C.under) * Math.min(1, dt * 8);
      const bob = Math.round(Math.sin(this.t * 2.2) * 1.5);
      const al = C.show * this.show * C.under;
      if (tur) blitObj(c, tur, x, y - 14 + bob, 3, al * (shop.hidden ? 0.5 : 1), tw, th);
      c.globalAlpha = al;
      pixelText(c, shop.hidden ? 'dug in' : dist, x, y + 4 + bob, { size: 16, color: shop.hidden ? '#c9a97c' : '#ffd36b', align: 'center', outline: '#1a0e06' });
      c.globalAlpha = 1;
      return;
    }
    // off screen: the compass at the edge, its needle pointing the way (straight ahead = up, behind = down)
    const cx = W / 2, cy = H / 2;
    const v = _cv.set(shop.pos.x, shop.pos.y + 3, shop.pos.z).applyMatrix4(this.d.camera.matrixWorldInverse);
    const ang = Math.atan2(v.x, -v.z); // 0 = up, clockwise
    // clamped to a frame inside the screen edge that keeps clear of the ledger (left) and the HUD's bottom bar
    const sx = Math.sin(ang), sy = -Math.cos(ang);
    // the top edge sits below the mission notes hanging top-right, so the compass never lands on a note
    const hp = this.d.hud as unknown as { paperBottom?: number; scale?: number };
    const paperB = ((hp.paperBottom ?? 0) * (hp.scale ?? s)) / s;
    const L = 64, R = W - 30, T = Math.max(40, paperB + 30), B = H - 86;
    const t = Math.min(sx < 0 ? (L - cx) / sx : sx > 0 ? (R - cx) / sx : 1e9, sy < 0 ? (T - cy) / sy : sy > 0 ? (B - cy) / sy : 1e9);
    x = cx + sx * t;
    y = cy + sy * t;
    // never crowding the strap's badges and figures on the left: step out past them
    if (x < this.figR + 34 && y > this.colSpan[0] - 24 && y < this.colSpan[1] + 24) x = this.figR + 34;
    // never on the day plaque and the hourglass at the top centre
    if (Math.abs(x - cx) < 170) y = Math.max(y, this.d.hud.topCentreBottom() + 30);
    // never over a first-time tip: slide down the edge below it
    const tr = this.tipRect;
    if (tr && x < tr.x + tr.w + 40 && y > tr.y - 44 && y < tr.y + tr.h + 30) y = Math.min(B, tr.y + tr.h + 30);
    C.ang += Math.atan2(Math.sin(ang - C.ang), Math.cos(ang - C.ang)) * Math.min(1, dt * 8);
    // (never down on the vitals' scorpion tail bottom left)
    if (x < 280) y = Math.min(y, H - 150);
    // the winged arrow cartouche at the edge, turned to the shop (3D, the HUD set); the stepped tag with the
    // distance on the inner side, Gobi's turtle house standing on it
    const ix = Math.max(36, Math.min(W - 36, x - Math.sin(ang) * 40)), iy = Math.max(30, Math.min(H - 20, y + Math.cos(ang) * 28));
    if (this.d.hud.frameUp) this.d.hud.compass = { x, y, ang: C.ang, alpha: al, tag: { x: ix, y: iy } };
    if (tur) blitObj(c, tur, ix, iy - 22, 2, al * (shop.hidden ? 0.5 : 0.95), tw, th);
    c.globalAlpha = al;
    pixelText(c, shop.hidden ? 'dug in' : dist, ix, iy - 9, { size: 16, color: shop.hidden ? '#c9a97c' : '#ffd36b', align: 'center', outline: '#1a0e06' });
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- first-time tips
  private paintTip(c: CanvasRenderingContext2D, dt: number, x0: number, y: number) {
    // a big title card has the band under the plaque: the tip waits, faded out, until it is gone
    // a title card, or a panel being read on another layer (the unlock card): the note waits, faded out
    // and while a fight is on (bodies close): notes never slide across mid-fight
    const hold = this.d.hud.bigToast || UiLayout.modalUp('ladder') || this.fight;
    this.tipHold += ((hold ? 1 : 0) - this.tipHold) * Math.min(1, dt * 10);
    if (!this.tip && this.tipQ.length && this.show > 0.9 && !hold) {
      const id = this.tipQ.shift()!;
      this.tip = { id, t: 0 };
      this.seen.add(id);
      try {
        localStorage.setItem(TIP_KEY, JSON.stringify([...this.seen]));
      } catch {
        /* storage blocked */
      }
      this.d.ctx.sfx('paper_flutter', null, 0.45, 1.1);
    }
    const T = this.tip;
    this.tipRect = null;
    UiLayout.set('ladder', []);
    if (!T) return;
    if (!hold) T.t += dt;
    const DUR = 5.5;
    if (T.t > DUR) {
      this.tip = null;
      return;
    }
    const line = TIPS[T.id];
    if (!line) {
      this.tip = null;
      return;
    }
    // calm HUD: one short line, kept to the left part of the screen (never over the rider and the aim)
    const W = Math.ceil(pixelTextWidth(line, 16)) + 24, H = 22;
    const inK = clamp01(T.t / 0.45), outK = clamp01((T.t - (DUR - 0.5)) / 0.5);
    const e = 1 - Math.pow(1 - inK, 3) - outK * outK;
    const x = Math.round(x0 - (W + 30) * (1 - e));
    const yy = y;
    this.tipRect = { x: x0, y: yy - 6, w: W + 24, h: H };
    const sway = Math.sin(T.t * 2.4) * Math.max(0, 1 - T.t * 0.6) * 2;
    // it slides out from behind the ledger's figures
    c.save();
    c.beginPath();
    c.rect(x0 - 6, yy - 12, this.w, H + 30);
    c.clip();
    // floating 3D type, no paper (user note): a brass title with a lotus off its shoulder, the lines spelled in
    const vis = this.show * clamp01(e * 1.5) * (1 - this.tipHold);
    c.globalAlpha = vis;
    const sw = Math.round(sway);
    blitObj(c, uiMark('lotus'), x + 8, yy + 11 + sw + Math.sin(T.t * 2) * 1.1, 1, vis);
    text3dReveal(c, line, x + 18, yy + 5 + sw, TYPE.title, T.t / 0.4);
    c.globalAlpha = 1;
    c.restore();
    const S = this.s;
    if (vis > 0.05) UiLayout.set('ladder', [{ id: 'tip', x: x0 * S, y: (yy - 6) * S, w: (W + 24) * S, h: H * S, soft: true }]);
  }

  // ---------------------------------------------------------------- pixel sparks
  private spark(x: number, y: number) {
    if (this.sparks.length > 60) return;
    const a = Math.random() * TAU, v = 18 + Math.random() * 30;
    this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, life: 0.35 + Math.random() * 0.35, t: 0, c: Math.random() < 0.5 ? '#fff6d0' : '#ffd36b' });
  }
  private paintSparks(c: CanvasRenderingContext2D, dt: number) {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.t += dt;
      if (p.t > p.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      p.vx *= 1 - dt * 3;
      p.vy = p.vy * (1 - dt * 3) + 30 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.globalAlpha = (1 - p.t / p.life) * this.show;
      c.fillStyle = p.c;
      c.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    c.globalAlpha = 1;
  }

  dispose() {
    const L = this.d.engine.onAfterUpdate, i = L.indexOf(this.tick);
    if (i >= 0) L.splice(i, 1);
    for (const u of this.unsub) u();
    this.unsub = [];
    this.cv.remove();
  }
}
