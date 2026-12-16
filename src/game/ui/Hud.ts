// dustUP HUD — hand-composed pixel art (wood, iron, brass, parchment) on a
// low-res canvas upscaled with nearest-neighbour. Everything animates:
//  • revolver cylinder rotates per shot with motion-blur ghosts, swings out on
//    reload, spits brass casings; Pinch crawls the rim loading rounds and IS
//    the active-reload marker (press R while he's inside the brass arc)
//  • bone-and-blood health with damage trail, shake + flash; boost tail bar
//  • sheriff-star rank badge, coins fly from the world into the gold purse
//  • wave sign swings on chains; boss wanted-banner; ribbon toasts slide in
import { atlas } from '../fx/PixelArt';
import { STATUS_INFO, StatusId } from '../combat/Status';
import { UI, FONT, woodPanel, ironPlate, slot, parchment, ribbon, barFrame, drawBarFill, starBadge, chain, text, measure, px } from './PixelUI';
import type { PaperQuest } from './MissionPaper';
import type { WeaponHud } from '../player/Weapons';
import type { BulletRowAnchor } from './HudBullets';
import { BossBar, type BossBarState } from './BossBar';
import { bossBarLayout, railReady, railExtent, type BossBarAnchor, type RailAnchor } from './BossBar3D';
import { pixelText, pixelTextWidth } from './HudSprites';
import { WATCH_DROP, type OutlawAnchors } from './OutlawHud';
import { isTouchDevice } from './TouchControls';
import { SLOT, type ArsenalAnchors } from './ArsenalHud';
import { shadowOffset, variant } from './HudSprites';
import { HUD_ART as ART } from './HudArt';
import { text3d, text3dReveal, uiMark, T3D, TYPE } from './Text3D';
import { blitObj } from './HudSprites';
import { DayPlaque } from './DayPlaque';
import { soulSocket, vesselWidth, type VesselAnchor } from './HudVessels';
import { sprite } from './PixelUI';
import { drawPanel, inkKey, panel, uiScale } from './InkPanel';
import { KitBake, drawKit } from './kit/KitBake';
import { UiLayout, hitRect, type LRect } from './UiLayout';
import { drawArt, itemKey } from './ItemArt';
import type { ItemId } from '../player/Items';

/** the soul vessel's and the venom vessel's glass length (HUD px) */
const SOUL_LEN = 124;
const VENOM_LEN = 98;


/** one quest note on the mission paper stack */
export type HudQuest = PaperQuest;

/** draws pictures into the HUD canvas between the HUD's own base layer and its type (Hud3D, GearHud) */
export interface HudPainter {
  paint(c: CanvasRenderingContext2D, dt: number): void;
}

export interface HudState {
  /** active gun and the carried strip (Weapons.hud) */
  weapon?: WeaponHud;
  /** off-screen markers for revealed X spots, maps and blueprints lying around */
  treasure?: { x: number; y: number; z: number; kind: 'x' | 'blueprint' | 'map' }[];
  hp: number;
  maxHp: number;
  shield: number;
  ammo: number;
  maxAmmo: number;
  venom: number;
  reload: { active: boolean; t: number; window: [number, number]; jam: number; phase: string };
  boost: number;
  /** stamina now and its most (Player.stamina / staminaMax); absent: the venom vessel shows the board's boost */
  stamina?: number;
  staminaMax?: number;
  speed: number;
  rank: number;
  bountyFrac: number;
  /** bounty collected this hunt (shown as a running count, not a bar) */
  bountyTotal?: number;
  gold: number;
  wave: number;
  waveTime: number;
  waveLabel: string;
  /** the boss on the field (its themed bar, ui/BossBar): phases and theme from Boss.phase / phases / barTheme */
  boss: BossBarState | null;
  /** ultimate charge 0..1 (the XIII card follows it unless `ultCard` is given) */
  ult: number;
  /** the ultimate as a tarot card with its own cooldown (COMBAT); absent: the card follows `ult` */
  ultCard?: { cd: number; max: number; ready?: boolean };
  skills: { key: string; icon: string; cd: number; max: number; charges?: number }[];
  /** the pockets: key, the item's id (its illustration, ui/ItemArt) and how many */
  items: { key: string; id?: string; count: number }[];
  status: { id: StatusId; stacks: number }[];
  hitMarker: number;
  killMarker: number;
  /** crosshair bloom radius in HUD px (Player.spreadPx) */
  spreadPx?: number;
  /** Player.reticle: hit / kill / head / sticky, 0..1 */
  reticle?: { hit: number; kill: number; head: number; sticky: number };
  combo: number;
  locked: boolean;
  aiming: boolean;
  zone: string;
  /** [T] prompt over an interactable */
  prompt?: { world: { x: number; y: number; z: number }; key: string; text: string } | null;
  /** active mission objective */
  objective?: { text: string; sub: string } | null;
  /** world-space objective marker */
  marker?: { x: number; y: number; z: number } | null;
  /**
   * every quest/mission in hand, newest last (the 3D HUD pins each on the mission
   * paper stack). Without it the stack shows `objective` as a single note.
   */
  quests?: HudQuest[];
  /** seconds left in the break between waves (undefined while a wave runs) */
  intermission?: number;
  /** the break's full length (default 30) */
  intermissionTotal?: number;
  /** 0..1 hold progress of ringing the bell to start the next wave early */
  bell?: number;
  /** Sundown's chest in the world: the soul pours into him when the ultimate is unleashed */
  heroWorld?: { x: number; y: number; z: number } | null;
}

/** a place in the layout another module draws into (Hud.reserveSlot): centre and size, HUD px */
export interface HudSlot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** the HUD's size factor on small screens */
  k: number;
  visible: boolean;
}

/** where the 3D HUD layer (Hud3D) should place its models, in HUD pixels */
export interface HudAnchors {
  cyl: { x: number; y: number; R: number; rot: number; angVel: number; open: number; recoil: number; shown: number; n: number; venom: number; phase: string; active: boolean; hidden?: boolean };
  coin: { x: number; y: number; pop: number };
  items: { x: number; y: number; size: number; count: number }[];
  ult: { x: number; y: number; frac: number; ready: boolean };
  heart: { x: number; y: number; frac: number; z?: number };
  /** the soul (health) and venom (stamina) vessels (ui/HudVessels, 3D layer) */
  soul: VesselAnchor | null;
  venom: VesselAnchor | null;
  slide: number;
  /** the big 3D rounds standing on the tarot pile (HudBullets) */
  bullets: BulletRowAnchor | null;
  /** tin star, tally board, wave plaque, stopwatch (3D layer) */
  outlaw: OutlawAnchors | null;
  /** long-gun magazines, the carried-guns strip and treasure markers (3D layer) */
  arsenal: ArsenalAnchors | null;
  /** the mission paper: the right margin it keeps and its nail height */
  paper: { right: number; y: number; k: number; compact: boolean; speed: number; heat?: number };
  /** the boss's live 3D bar (ui/BossBar3D): null when there is none (or its pieces are still loading) */
  boss?: BossBarAnchor | null;
  /** the live 3D bounty rail top left (ui/BossBar3D BountyRail3D): null while its pieces load */
  rail?: RailAnchor | null;
}

interface Toast {
  text: string;
  color: string;
  sub?: string;
  t: number;
  big: boolean;
  /** a one-liner (a find, a trick, flavour): waits behind the rest and rides along with others like it */
  low?: boolean;
  /** seconds spent waiting in the queue */
  wait?: number;
  /** how many times it was said (x2, x3) */
  n?: number;
}
interface HP {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  kind: 'casing' | 'coin' | 'chip' | 'spark' | 'smoke';
  col?: string;
  tx?: number;
  ty?: number;
  sx?: number;
  sy?: number;
  rot?: number;
}

export class Hud {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  scale = 2;
  toasts: Toast[] = [];
  /** CALM HUD: at most two small notes show at once; the rest wait here (the one-liners merge as they wait) */
  private queue: Toast[] = [];
  /** title cards wait their turn here: one banner at a time */
  private bigQ: Toast[] = [];
  /** every note of the ride, newest last (the hunter's ledger lists them, so nothing said is lost) */
  log: { text: string; sub?: string; color: string }[] = [];
  /** the bottom of the top-right corner cluster (the day plaque and hourglass when they sit small), HUD px */
  private cornerBottom = 0;
  /** the vessels and the bounty rail fade back while they are full and still */
  private hpIdle = 0;
  private hpFade = 1;
  private stIdle = 0;
  private stFade = 1;
  private lastHpF = -1;
  private lastStF = -1;
  visible = true;
  suppressHint = false;
  private w = 0;
  private h = 0;
  private hint: HTMLDivElement;
  private t = 0;
  private enter = 0; // slide-in transition 0..1
  // cylinder anim
  private cylRot = 0;
  private cylVel = 0;
  private lastAmmo = -1;
  private cylOpen = 0;
  private recoil = 0;
  // health anim
  private hpTrail = 1;
  private hpShake = 0;
  private hpFlash = 0;
  /** 0..1 how hot the fight is right now: notes and toasts sink back out of the way while it is */
  private heat = 0;
  private lastHp = -1;
  // purse
  private goldShown = 0;
  private bountyShown = 0;
  private bountyPop = 0;
  private goldPop = 0;
  private rankPop = 0;
  private lastRank = 1;
  private parts: HP[] = [];
  private signSwing = 0;
  private lastCombo = 0;
  private touch = isTouchDevice();
  private streakPop = 0;
  /** the speed reading's fade (it shows only on the move) */
  private speedA = 0;
  /** the 3D outlaw pieces' layout, rebuilt each frame */
  private outlawBase: OutlawAnchors = { k: 1, star: { x: 0, y: 0, rank: 1 }, tally: { x: 0, y: 0, amount: 0 }, plaque: null, watch: null };
  private lastWave = 0;
  private waveDrop = 1;
  /** 3D layer draws the cylinder, coin, item models and Pinch idol; 2D skips those */
  use3D = false;
  /** the day plaque and the hourglass (run/Days.ts) own the top centre: the old wave plaque and stopwatch stand down */
  timeHud = false;
  /** last frame's state (read by the 3D layer) */
  last: HudState | null = null;
  /** where the 3D tarot cards sit (HUD px): keycaps + cooldown numbers are drawn under them */
  cardAnchors: { key: string; x: number; y: number; h: number; cd: number }[] = [];
  /** device px per HUD px: the canvas is painted at screen resolution (medium-res panels and item art stay crisp) */
  res = 2;
  /** pocket slots: a pop when one is used or filled */
  private itemPop: number[] = [];
  private itemLast: string[] = [];
  anchors: HudAnchors = {
    cyl: { x: 0, y: 0, R: 19, rot: 0, angVel: 0, open: 0, recoil: 0, shown: 6, n: 6, venom: 0, phase: '', active: false },
    coin: { x: 0, y: 0, pop: 0 },
    items: [],
    ult: { x: 0, y: 0, frac: 0, ready: false },
    heart: { x: 0, y: 0, frac: 1 },
    soul: null,
    venom: null,
    slide: 0,
    bullets: null,
    outlaw: null,
    paper: { right: 0, y: 0, k: 1, compact: false, speed: 0 },
    arsenal: null,
  };
  /** recent toasts (the mission paper reads them to tell a finished quest from a failed one) */
  recent: { text: string; sub?: string; at: number }[] = [];
  /** explicit quest endings queued for the mission paper: id -> completed? */
  questEnds = new Map<string, boolean>();
  /** bottom of the mission paper stack (HUD px), set by the 3D layer; toasts line up below it */
  paperBottom = 0;
  /** the right-hand column of notes and toasts (HUD px, last frame): world markers fade back where they would cross it */
  noteCol = { left: 1e4, bottom: 0 };
  /** size factor for the 3D pieces on small screens */
  uiK = 1;
  /** the picture layer (Hud3D's sprites, the gear rack): painted over the frames and bars, under the type */
  painters: HudPainter[] = [];
  /** type and markers that sit on top of the pictures, flushed after the painters */
  private late: (() => void)[] = [];
  /** the boss's themed health bar */
  private bossBar = new BossBar();
  private bossBottom = 0;
  /** the vessels' zoom (their pixel grid against the HUD's) */
  vz = 1;
  /**
   * the left column of counters under the bounty rail (HUD px): the medallions' centre x, the first row's centre
   * y, the row pitch, the medallion's size and the plaques' least width. Row 0 is the purse (drawn here), rows
   * 1..3 the trail ledger's counters (ui/ProgressLadder), so they read as one matched set.
   */
  leftCol: { cx: number; y0: number; pitch: number; d: number; plq: number } | null = null;
  /** bottom of the top-centre cluster (wave plaque / boss bar / hourglass), HUD px: side notes keep below it */
  topClear = 0;
  private promptKey = '';
  private promptT = 9;
  /** the magazine's spot on top of the tarot pile (HUD px) and the pile's size factor */
  private magX = 0;
  private magY = 0;
  private pileK = 1;
  private slots = new Map<string, HudSlot>();
  /**
   * Keep a clean place in the layout for a piece another module draws (TIME's hourglass:
   * `hud.reserveSlot('hourglass')`). The HUD keeps the spot free, updates its centre and size
   * factor every frame (HUD px; css px = HUD px * hud.scale) and, for the hourglass, retires
   * the break stopwatch and its bell hint.
   */
  reserveSlot(id: 'hourglass' | string, w = 44, h = 60): HudSlot {
    let sl = this.slots.get(id);
    if (!sl) this.slots.set(id, (sl = { id, x: 0, y: 0, w, h, k: 1, visible: false }));
    sl.w = w;
    sl.h = h;
    return sl;
  }
  releaseSlot(id: string) {
    this.slots.delete(id);
  }
  /** world -> screen (css px) projector, set by RunScene */
  project: ((p: { x: number; y: number; z: number }) => { x: number; y: number; visible: boolean; behind?: boolean }) | null = null;

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'hud';
    parent.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.hint = document.createElement('div');
    this.hint.className = 'click-hint';
    this.hint.textContent = 'Click to ride';
    this.hint.style.display = 'none';
    parent.appendChild(this.hint);
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  resize() {
    this.scale = uiScale();
    this.w = Math.ceil(window.innerWidth / this.scale);
    this.h = Math.ceil(window.innerHeight / this.scale);
    // painted at the 3D view's resolution (capped so a huge screen does not upload a huge texture every frame)
    const pr = (window as unknown as { __engine?: { renderer?: { getPixelRatio(): number } } }).__engine?.renderer?.getPixelRatio() ?? Math.min(1.5, window.devicePixelRatio || 1);
    let k = this.scale * Math.max(1, pr);
    while (k > this.scale && this.w * this.h * k * k > 4.2e6) k -= 0.25;
    this.res = k;
    this.canvas.width = Math.ceil(this.w * k);
    this.canvas.height = Math.ceil(this.h * k);
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  // ------------------------------------------------------------------ API
  toast(t: string, color = UI.text, sub?: string, big = false) {
    this.recent.push({ text: t, sub, at: this.t });
    if (this.recent.length > 12) this.recent.shift();
    this.log.push({ text: t, sub, color });
    if (this.log.length > 40) this.log.shift();
    // TEXT DIET: on screen a note keeps its first short clause only (the whole note stays in the ledger)
    sub = terseSub(sub);
    // the same message never stacks twice: the live (or waiting) one counts it instead
    const ex = this.toasts.find((x) => x.text === t) ?? this.queue.find((x) => x.text === t) ?? this.bigQ.find((x) => x.text === t);
    if (ex) {
      if (this.toasts.includes(ex)) ex.t = Math.min(ex.t, 0.05);
      if (sub) ex.sub = sub;
      else ex.n = (ex.n ?? 1) + 1;
      return;
    }
    const q: Toast = { text: t, color, sub, t: 0, big, low: !big && !sub, wait: 0, n: 1 };
    // title cards queue for the banner spot; notes queue for the corner column (Hud.update lets them in)
    (big ? this.bigQ : this.queue).push(q);
  }
  /** a note for the ledger only (the HUD shows it some other way: a seal, a badge) */
  note(t: string, color = UI.text, sub?: string) {
    this.log.push({ text: t, sub, color });
    if (this.log.length > 40) this.log.shift();
  }
  /** a title card holds the top of the screen right now */
  get titleCardUp() {
    return this.toasts.some((t) => t.big);
  }
  private get plaque() {
    return this.painters.find((p): p is DayPlaque => p instanceof DayPlaque) ?? null;
  }
  /** the action: the middle third of the screen across, from under the top band to over the bottom HUD (HUD px).
   *  Only the critical prompt sits here; markers and notes fade back or keep out. */
  inAction(x: number, y: number) {
    return x > this.w / 3 && x < (this.w * 2) / 3 && y > this.h * 0.24 && y < this.h * 0.84;
  }
  /** stamina ran dry (the 'staminaEmpty' event): the venom vessel flashes and shakes */
  staminaEmpty() {
    this.stamEmpty++;
  }
  private stamEmpty = 0;
  onShot() {
    this.cylVel = 14;
    this.recoil = 1;
    const cx = Math.round(this.w / 2), cy = this.h - 30;
    for (let i = 0; i < 3; i++) this.parts.push({ kind: 'smoke', x: cx + (Math.random() - 0.5) * 6, y: cy - 22, vx: (Math.random() - 0.5) * 12, vy: -12 - Math.random() * 10, t: 0, life: 0.5 });
  }
  onHurt(amount: number) {
    this.hpShake = Math.min(1, 0.3 + amount / 40);
    this.hpFlash = 1;
  }
  /** a coin/chip flies from a world position into the purse/bounty bar */
  fly(kind: 'coin' | 'chip', world: { x: number; y: number; z: number }) {
    if (!this.project || this.parts.length > 160) return;
    const s = this.project(world);
    if (!s.visible) return;
    const x = s.x / this.scale, y = s.y / this.scale;
    const tx = kind === 'coin' ? 46 : 98, ty = kind === 'coin' ? 33 : 15;
    this.parts.push({ kind, x, y, sx: x, sy: y, tx, ty, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 40, t: 0, life: 0.55 + Math.random() * 0.2 });
  }
  /** (removed in dispose: the listener would keep the whole finished run alive) */
  private onResize = () => this.resize();
  dispose() {
    window.removeEventListener('resize', this.onResize);
    this.canvas.remove();
    this.hint.remove();
  }
  /** a burst of 2D pixel sparks at a HUD-pixel position (skill cards, pickups) */
  burst(x: number, y: number, cols: string[], n = 24, speed = 90) {
    for (let i = 0; i < n && this.parts.length < 400; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
      this.parts.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, t: 0, life: 0.5 + Math.random() * 0.5, col: cols[i % cols.length] });
    }
  }
  setVisible(v: boolean) {
    this.visible = v;
  }
  /** the lowest HUD px of the top-centre cluster (day plaque with its tag and warning, hourglass, boss bar) */
  topCentreBottom() {
    const dp = this.plaque;
    return Math.max(this.topClear, dp && !dp.compact ? dp.bottom : 0);
  }
  /** a banner is up, a title card or the day plaque's (side notes such as the ledger's first-time tips wait for it) */
  get bigToast() {
    return this.titleCardUp || !!this.plaque?.bannerUp;
  }
  /** toasts of the last few seconds with their age (s) */
  recentToasts() {
    return this.recent.map((r) => ({ text: r.text + (r.sub ? ' ' + r.sub : ''), age: this.t - r.at }));
  }
  /** a quest ended: the mission paper stamps it DONE (ok) or burns it (failed) */
  questEnd(id: string, ok = true) {
    this.questEnds.set(id, ok);
  }

  private spr(name: string, x: number, y: number, s = 1, alpha = 1, rot = 0) {
    const f = atlas().get(name);
    const img = atlas().canvas;
    const c = this.ctx;
    const sx = Math.round(f.u0 * img.width - 0.5), sy = Math.round((1 - f.v1) * img.height - 0.5);
    c.globalAlpha = alpha;
    if (rot) {
      c.save();
      c.translate(Math.round(x), Math.round(y));
      c.rotate(rot);
      c.drawImage(img, sx, sy, f.w, f.h, Math.round((-f.w * s) / 2), Math.round((-f.h * s) / 2), f.w * s, f.h * s);
      c.restore();
    } else c.drawImage(img, sx, sy, f.w, f.h, Math.round(x), Math.round(y), f.w * s, f.h * s);
    c.globalAlpha = 1;
  }
  /** a frame, plate, plank or key cap: a physical piece, so it casts a little shadow down-right */
  private blit(cv: HTMLCanvasElement, x: number, y: number, lift = 2) {
    const c = this.ctx;
    if (lift > 0 && this.use3D) {
      const a = c.globalAlpha;
      const [dx, dy] = shadowOffset(lift);
      c.globalAlpha = a * 0.3;
      c.drawImage(variant(cv, 'shadow'), Math.round(x + dx), Math.round(y + dy));
      c.globalAlpha = a;
    }
    c.drawImage(cv, Math.round(x), Math.round(y));
  }
  /** type drawn after the picture layer (so a card, jar or cylinder never covers it) */
  private tl(...a: Parameters<typeof text>) {
    this.late.push(() => text(...a));
  }
  /** a deferred blit / sprite / any draw, after the picture layer */
  private lt(fn: () => void) {
    this.late.push(fn);
  }

  // ------------------------------------------------------------------ cylinder
  private cylCache = new Map<string, HTMLCanvasElement>();
  private cylinderImage(n: number, loaded: boolean[], venom: boolean[], R: number) {
    const key = `${n}:${loaded.map((b) => (b ? 1 : 0)).join('')}:${venom.map((b) => (b ? 1 : 0)).join('')}`;
    let cv = this.cylCache.get(key);
    if (cv) return cv;
    const S = R * 2 + 4;
    cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d')!;
    const cx = S / 2 - 0.5, cy = S / 2 - 0.5;
    const I = UI.iron, B = UI.brass;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        // flutes between chambers
        const a = Math.atan2(dy, dx) + Math.PI / 2;
        const seg = ((a / (Math.PI * 2)) * n + n + 0.5) % 1;
        const flute = d > R * 0.62 && Math.abs(seg - 0.5) < 0.09;
        const lit = (-dx * 0.6 - dy * 0.8) / R;
        let col = lit > 0.35 ? I.l : lit > -0.2 ? I.m : I.d;
        if (d > R - 1.2) col = I.o;
        else if (d > R - 2.2) col = lit > 0 ? I.h : I.d;
        if (flute) col = d > R - 2 ? I.o : I.d;
        px(c, x, y, 1, 1, col);
      }
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      const hx = cx + Math.cos(a) * R * 0.55, hy = cy + Math.sin(a) * R * 0.55;
      const hr = R * 0.24;
      for (let y = -4; y <= 4; y++)
        for (let x = -4; x <= 4; x++) {
          const d = Math.hypot(x, y);
          if (d > hr + 0.3) continue;
          let col = '#0c0a08';
          if (loaded[i]) {
            const ven = venom[i];
            col = d > hr - 1 ? (ven ? UI.venom.d : B.d) : d > hr - 2 ? (ven ? UI.venom.l : B.l) : d < 1.3 ? (ven ? UI.venom.h : B.h) : ven ? UI.venom.m : B.m;
          } else if (d > hr - 1) col = I.o;
          px(c, Math.round(hx + x), Math.round(hy + y), 1, 1, col);
        }
    }
    // center pin
    px(c, Math.round(cx) - 1, Math.round(cy) - 1, 3, 3, I.o);
    px(c, Math.round(cx), Math.round(cy), 1, 1, I.h);
    this.cylCache.set(key, cv);
    if (this.cylCache.size > 64) this.cylCache.delete(this.cylCache.keys().next().value!);
    return cv;
  }

  private drawCylinder(dt: number, s: HudState, cx: number, cy: number) {
    const c = this.ctx;
    const wk = s.weapon?.kind ?? 'cylinder';
    if (wk !== 'cylinder') {
      // a long gun is in hand: the 3D layer shows its shells / drum here instead of the cylinder
      this.anchors.cyl.hidden = true;
      this.anchors.cyl.x = cx;
      this.anchors.cyl.y = cy;
      const w = s.weapon!;
      const lift = Math.round(Math.sin(Math.min(1, w.swap) * Math.PI) * 23);
      if (wk === 'drum') {
        const low = w.ammo <= Math.max(5, w.mag * 0.15);
        this.tl(c, String(w.ammo), cx - 25, cy - 17 + lift, w.reloading ? UI.textDim : low && Math.sin(this.t * 10) > 0 ? UI.blood.h : UI.text, 32, 'right');
        this.tl(c, `/${w.mag}`, cx - 25, cy + 7 + lift, UI.textDim, 16, 'right');
      } else if (!this.use3D) this.tl(c, `${w.ammo}/${w.mag}`, cx, cy - 8, UI.text, 16, 'center');
      if (w.reloading) this.tl(c, 'RELOADING', cx, cy - 46, UI.brass.h, 16, 'center');
      if (!this.use3D) {
        this.tl(c, `${Math.round(s.speed)}`, cx + 38, cy - 6, s.speed > 20 ? UI.brass.h : UI.textDim, 16, 'left');
        this.tl(c, 'm/s', cx + 38, cy + 6, UI.textDim, 16, 'left');
      }
      if (this.anchors.bullets) this.anchors.bullets.hidden = true;
      return;
    }
    this.anchors.cyl.hidden = false;
    const R = this.use3D ? 17 : 19;
    const n = Math.min(9, Math.max(6, s.maxAmmo));
    const rel = s.reload;
    // shot rotation: when ammo drops, rotate one chamber
    if (this.lastAmmo >= 0 && s.ammo < this.lastAmmo) this.cylRot -= ((Math.PI * 2) / n) * (this.lastAmmo - s.ammo);
    this.lastAmmo = s.ammo;
    // spring rotation back to rest with velocity -> motion blur
    const prev = this.cylRot;
    this.cylRot += (0 - this.cylRot) * Math.min(1, dt * 16);
    if (rel.active && (rel.phase === 'close' || rel.phase === 'open')) this.cylRot += dt * 30;
    const angVel = Math.abs(this.cylRot - prev) / Math.max(dt, 1e-3);
    this.cylOpen += ((rel.active ? 1 : 0) - this.cylOpen) * Math.min(1, dt * 10);
    this.recoil = Math.max(0, this.recoil - dt * 6);
    // loaded chambers
    const loaded: boolean[] = [], venom: boolean[] = [];
    let showAmmo = s.ammo;
    if (rel.active) {
      const k = rel.t;
      showAmmo = rel.phase === 'open' ? s.ammo : rel.phase === 'eject' ? 0 : rel.phase === 'insert' ? Math.floor(((k - 0.3) / 0.56) * n) : n;
    }
    for (let i = 0; i < n; i++) {
      loaded.push(i < showAmmo);
      venom.push(i < s.venom);
    }
    const img = this.cylinderImage(n, loaded, venom, R);
    const ox = cx - this.cylOpen * 16, oy = cy - this.cylOpen * 6 + this.recoil * 2;
    // backing plaque
    if (!this.use3D) {
      const plaque = woodPanel(64, 56, 3, { iron: true, dark: true });
      this.blit(plaque, cx - 32, cy - 28);
    }
    // motion blur ghosts
    const signedVel = (this.cylRot - prev) / Math.max(dt, 1e-3);
    this.anchors.cyl = { x: ox, y: oy, R, rot: this.cylRot, angVel: signedVel, open: this.cylOpen, recoil: this.recoil, shown: showAmmo, n, venom: s.venom, phase: rel.active ? rel.phase : '', active: rel.active };
    // the big rounds stand in a row beside the cylinder, on the card pile
    if (this.use3D) {
      const pk = this.pileK;
      this.anchors.bullets = { x: cx + R + 12 * pk, y: cy + R + 2, h: 26 * pk, gap: Math.min(12, 66 / Math.max(1, n - 1)) * pk, n, shown: showAmmo, venom: s.venom, reloading: rel.active, hidden: false };
    } else this.anchors.bullets = null;
    const ghosts = this.use3D ? 0 : Math.min(4, Math.floor(angVel / 4));
    for (let g = ghosts; g >= 1; g--) {
      c.save();
      c.globalAlpha = 0.22;
      c.translate(Math.round(ox), Math.round(oy));
      c.rotate(this.cylRot + g * 0.09 * Math.sign(angVel));
      c.drawImage(img, -img.width / 2, -img.height / 2);
      c.restore();
    }
    if (!this.use3D) {
      c.save();
      c.translate(Math.round(ox), Math.round(oy));
      c.rotate(this.cylRot);
      // fake swing-out: squash horizontally when open
      c.scale(1 - this.cylOpen * 0.18, 1);
      c.drawImage(img, -img.width / 2, -img.height / 2);
      c.restore();
    }
    // reload: brass sweet-spot arc + Pinch crawling the rim (over the cylinder picture)
    if (rel.active) {
      const rr = R + 4;
      const w0 = rel.window[0], w1 = rel.window[1];
      const t = this.t, touch = this.touch, jam = rel.jam, rt = rel.t;
      this.lt(() => {
        for (let i = 0; i <= 60; i++) {
          const f = i / 60;
          const a = -Math.PI / 2 + f * Math.PI * 2;
          const inWin = f >= w0 && f <= w1;
          if (!inWin && i % 3) continue;
          px(this.ctx, Math.round(ox + Math.cos(a) * rr), Math.round(oy + Math.sin(a) * rr), inWin ? 2 : 1, inWin ? 2 : 1, inWin ? (Math.sin(t * 14) > 0 ? UI.brass.h : UI.brass.l) : 'rgba(255,240,200,0.35)');
        }
        const pa = -Math.PI / 2 + rt * Math.PI * 2;
        const pxp = ox + Math.cos(pa) * (rr + 3), pyp = oy + Math.sin(pa) * (rr + 3);
        const frame = Math.floor(t * 14) % 2 ? 'pinchA' : 'pinchB';
        this.spr(frame, pxp, pyp, 1, jam > 0 ? 0.5 + 0.5 * Math.sin(t * 40) : 1, pa + Math.PI / 2);
        const inside = rt >= w0 && rt <= w1;
        // on touch the cylinder itself is the switch: say so instead of showing a key
        if (inside || jam > 0) {
          const bob = inside ? Math.sin(t * 20) : 0;
          if (touch) text(c, 'TAP', ox, oy + R + 7 + bob, UI.brass.h, 16, 'center');
          else {
            const kc = inkKey('R', this.res);
            drawPanel(c, kc, ox - kc.w / 2, oy + R + 8 + bob);
          }
        }
        if (jam > 0) text(c, 'JAMMED', ox, oy - R - 22, UI.blood.h, 16, 'center');
      });
      // casings eject at start of eject phase
      if (!this.use3D && rel.phase === 'eject' && Math.random() < dt * 30) this.parts.push({ kind: 'casing', x: ox + (Math.random() - 0.5) * 10, y: oy, vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 30, t: 0, life: 1.2, rot: Math.random() * 6 });
    }
    // speed plaque (the 3D HUD sets it by the boost bar)
    if (!this.use3D) {
      this.tl(c, `${Math.round(s.speed)}`, cx + 38, cy - 6, s.speed > 20 ? UI.brass.h : UI.textDim, 16, 'left');
      this.tl(c, 'm/s', cx + 38, cy + 6, UI.textDim, 16, 'left');
    }
  }

  // ------------------------------------------------------------------ frame
  update(dt: number, s: HudState) {
    this.last = s;
    this.t += dt;
    const c = this.ctx;
    const W = this.w, H = this.h;
    c.setTransform(this.res, 0, 0, this.res, 0, 0);
    c.clearRect(0, 0, W, H);
    this.late.length = 0;
    this.hint.style.display = s.locked || !this.visible || this.suppressHint ? 'none' : 'block';
    this.enter += ((this.visible ? 1 : 0) - this.enter) * Math.min(1, dt * 6);
    if (this.enter < 0.01) return;
    const e = this.enter;
    const slide = (1 - e) * (1 - e);
    this.anchors.slide = slide;
    const cx = Math.round(W / 2);
    // the 3D pieces shrink a little on small screens (phones), never below 60%
    const k = (this.uiK = Math.max(0.6, Math.min(1, W / 560, H / 300)));

    // ---------------------------------------------------------- crosshair
    {
      const cy = Math.round(H / 2);
      const hm = s.hitMarker, km = s.killMarker;
      const rt = s.reticle;
      const head = (rt?.head ?? 0) > 0.05;
      const sticky = rt?.sticky ?? 0;
      // ticks sit on the edge of the real shot cone, with a small punch on hit
      const gap = Math.round(Math.min(22, (s.aiming ? 2 : 3) + (s.spreadPx ?? 0) + (rt?.hit ?? 0) * 2));
      const len = s.aiming ? 3 : 4;
      const col = km > 0 ? UI.blood.h : head ? '#ffffff' : hm > 0 ? UI.brass.h : sticky > 0.5 ? '#ffd9a0' : 'rgba(255,244,216,0.95)';
      for (const [dx, dy, w, h] of [[-gap - len, 0, len, 1], [gap + 1, 0, len, 1], [0, -gap - len, 1, len], [0, gap + 1, 1, len]]) {
        px(c, cx + dx + 1, cy + dy + 1, w, h, 'rgba(20,10,4,0.6)');
        px(c, cx + dx, cy + dy, w, h, col);
      }
      px(c, cx, cy, 1, 1, col);
      if (hm > 0 || km > 0 || head) {
        const k1 = km > 0 ? 8 : head ? 7 : 5;
        const mc = km > 0 ? UI.blood.h : head ? '#ffffff' : UI.brass.h;
        for (let i = 3; i < k1; i++) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) px(c, cx + sx * i, cy + sy * i, 1, 1, mc);
      }
    }

    // ---------------------------------------------------------- cylinder + rounds
    // the 3D HUD stands the revolver and its rounds on top of the tarot pile (TarotBar's fan,
    // bottom right), keeping the middle of the screen clear for the fight
    const pk = (this.pileK = Math.max(0.48, Math.min(1, W / 620, H / 340)));
    if (this.use3D) {
      this.magX = Math.round(W - 205 * pk + 21) + slide * 200;
      this.magY = Math.round(H - 92 * pk - 19);
      this.drawCylinder(dt, s, this.magX, this.magY);
    } else this.drawCylinder(dt, s, cx, H - 32 + slide * 70);

    // ---------------------------------------------------------- health and stamina (bottom left)
    {
      if (this.lastHp >= 0 && s.hp < this.lastHp - 0.5) this.onHurt(this.lastHp - s.hp);
      this.lastHp = s.hp;
      const frac = Math.max(0, s.hp / s.maxHp);
      this.hpTrail = this.hpTrail > frac ? Math.max(frac, this.hpTrail - dt * 0.5) : frac;
      this.hpShake = Math.max(0, this.hpShake - dt * 3);
      this.hpFlash = Math.max(0, this.hpFlash - dt * 5);
      const sx = Math.round((Math.random() - 0.5) * 6 * this.hpShake), sy = Math.round((Math.random() - 0.5) * 4 * this.hpShake);
      const low = frac < 0.3;
      // stamina: Player.stamina / staminaMax; the board's boost meter stands in until a player carries one
      const stam = s.stamina !== undefined && (s.staminaMax ?? 0) > 0 ? Math.max(0, Math.min(1, s.stamina / s.staminaMax!)) : Math.max(0, Math.min(1, s.boost));
      let x: number, y: number, itemX: number, itemY: number, stx: number, sty: number;
      // calm: a full, still vessel fades back (the heart stays); any change brings it straight up again
      const hpF = s.shield > 0 ? -1 : frac, stF = stam;
      this.hpIdle = hpF >= 0.999 && Math.abs(hpF - this.lastHpF) < 1e-4 ? this.hpIdle + dt : 0;
      this.stIdle = stF >= 0.999 && Math.abs(stF - this.lastStF) < 1e-4 ? this.stIdle + dt : 0;
      this.lastHpF = hpF;
      this.lastStF = stF;
      const fadeTo = (cur: number, idle: number) => cur + ((idle > 2 ? 0.32 : 1) - cur) * Math.min(1, dt * (idle > 2 ? 1.5 : 12));
      this.hpFade = fadeTo(this.hpFade, this.hpIdle);
      this.stFade = fadeTo(this.stFade, this.stIdle);
      if (this.use3D) {
        // the SOUL VESSEL with the heart on its medallion and the VENOM VESSEL under it (ui/HudVessels, drawn by Hud3D),
        // drawn on a chunkier grid where the screen has room (whole screen px per vessel pixel, the HudFlat rule),
        // each laid on a walnut kit plaque with gilt volutes so the pair reads as one framed reliquary
        const z = (this.vz = Math.max(1, Math.round(1.4 * this.scale)) / this.scale);
        const sLen = z > 1.05 ? 92 : SOUL_LEN, vLen = z > 1.05 ? 74 : VENOM_LEN;
        x = 8 - slide * 220;
        const vcy = Math.round(H - 6 - 7 * z), cy = Math.round(vcy - 18 * z);
        y = cy - 8;
        this.anchors.soul = { x, cy, len: sLen, frac, trail: this.hpTrail, shield: s.shield > 0 ? Math.min(1, s.shield / s.maxHp) : 0, speed: s.speed, shake: this.hpShake, fade: this.hpFade, z };
        const vx = x + 14 * z;
        this.anchors.venom = { x: vx, cy: vcy, len: vLen, frac: stam, speed: s.speed, empty: this.stamEmpty, fade: this.stFade, z };
        const sk = soulSocket(x, cy);
        // (the heart rig's pivot sits up and left of its middle: this centres it on the medallion)
        this.anchors.heart = { x: x + (sk.x - x) * z + 5 * z, y: sk.y + 5 * z, frac, z };
        // the reading beside the stopper: an ankh, the soul left, the soul it can hold
        const tx = Math.round(x + vesselWidth('soul', sLen) * z + 3);
        const pulse = low && Math.sin(this.t * 9) > 0;
        const hpS = `${Math.ceil(s.hp)}`;
        const hw = Math.ceil(measure(c, hpS, 16));
        const mx = `/${Math.round(s.maxHp)}`;
        // the whole reliquary in one carved walnut case lined with dark oiled leather: the heart's medallion, both
        // vessels on their gilt-beaded plaques and the reading, sized to the fullest figure so it never jumps
        const fullW = Math.ceil(measure(c, `${Math.round(s.maxHp)}${mx}`, 16));
        const fx = Math.max(1, Math.round(x - 5)), fy = Math.round(cy - 12 * z - 6);
        const fw = Math.ceil((tx + 10 + fullW + 7 - fx) / 4) * 4, fh = Math.round(H - 1 - fy);
        UiLayout.zone('vitals', [{ x: fx * this.scale, y: (fy - 34) * this.scale, w: fw * this.scale, h: (fh + 34) * this.scale }]);
        {
          const sw = vesselWidth('soul', sLen) * z, vw = vesselWidth('venom', vLen) * z;
          const ph = Math.round((2 * 7 + 9) * z), vh = Math.round((2 * 5 + 8) * z);
          const al = Math.max(this.hpFade, this.stFade);
          const fr = KitBake.frame('wood', fw, fh, this.res, { rail: Math.max(4, Math.round(4 * z)), dark: true });
          if (fr) drawKit(c, fr, fx, fy, Math.min(1, 0.35 + al * 0.65));
          const pa = KitBake.strip('plq', Math.round(sw - 10 * z), ph, this.res);
          const pb = KitBake.strip('plq', Math.round(vw + 6 * z), vh, this.res);
          if (pb) drawKit(c, pb, vx - 4 * z, vcy - vh / 2, al);
          if (pa) drawKit(c, pa, x + 14 * z, cy - ph / 2, al);
        }
        {
          const hA = this.hpFade, hpCol = pulse ? UI.blood.h : this.hpFlash > 0.5 ? '#ffffff' : '#ffe9b0';
          this.lt(() => {
            blitObj(c, sprite(ART.glyph_ankh), tx + sx, cy - 5 + sy + (pulse ? -1 : 0), 1, hA);
            c.globalAlpha = hA;
            pixelText(c, hpS, tx + 10 + sx, cy - 8 + sy, { size: 16, color: hpCol, outline: '#1a0e06' });
            pixelText(c, mx, tx + 10 + hw + sx, cy - 8 + sy, { size: 16, color: '#c9a97c', outline: '#1a0e06' });
            c.globalAlpha = 1;
          });
        }
        // the speed reading only speaks up on the move (a calm HUD: no "0 m/s" sitting there at rest)
        this.speedA += ((s.speed > 4 ? 1 : 0) - this.speedA) * Math.min(1, dt * 4);
        if (this.speedA > 0.03) {
          const spA = this.speedA, spS = `${Math.round(s.speed)} m/s`, spX = Math.round(vx + vesselWidth('venom', vLen) * z + 8);
          this.lt(() => {
            c.globalAlpha = spA;
            text(c, spS, spX, vcy - 8, s.speed > 20 ? UI.venom.l : UI.textDim, 16, 'left');
            c.globalAlpha = 1;
          });
        }
        itemX = x + 30;
        itemY = Math.round(fy - 28);
        stx = fx + fw + 6;
        sty = cy - 10;
      } else {
        x = 8 - slide * 200;
        y = H - 28;
        this.anchors.soul = this.anchors.venom = null;
        const bw = 156, bh = 16;
        this.blit(barFrame(bw, bh), x + 18 + sx, y + sy);
        drawBarFill(c, x + 18 + sx, y + sy, bw, bh, frac, this.hpFlash > 0.5 ? { o: '#fff', d: '#fff', m: '#ffe0d0', l: '#fff', h: '#fff' } : low && Math.sin(this.t * 9) > 0 ? { ...UI.blood, m: '#ff5a3a' } : UI.blood, this.hpTrail);
        if (s.shield > 0) drawBarFill(c, x + 18 + sx, y - 6 + sy, bw, 9, Math.min(1, s.shield / s.maxHp), UI.sky);
        this.anchors.heart = { x: x - 12, y: y + 4, frac };
        this.spr('skullIcon', x - 2 + sx, y - 1 + sy + (low ? Math.round(Math.sin(this.t * 9)) : 0));
        this.tl(c, `${Math.ceil(s.hp)}`, x + 26 + sx, y + 1 + sy, UI.text, 16);
        this.tl(c, `/${Math.round(s.maxHp)}`, x + 26 + measure(c, `${Math.ceil(s.hp)}`) + sx, y + 1 + sy, UI.textDim, 16);
        const by = y + 18;
        this.blit(barFrame(110, 10), x + 18, by);
        drawBarFill(c, x + 18, by, 110, 10, stam, UI.venom);
        this.spr('scorp', x + 130, by + 1);
        itemX = x + 18;
        itemY = y - 30;
        stx = x + 182;
        sty = y - 2;
      }
      if (this.use3D && s.combo > 1) {
        // the kill streak sits above the consumables, crisp and quiet until it climbs
        const col = s.combo >= 25 ? '#ffffff' : s.combo >= 10 ? UI.brass.h : UI.parch.l;
        const bump = Math.round(this.streakPop * 3);
        const sx0 = itemX, sy0 = itemY - 30;
        this.lt(() => {
          const w0 = pixelText(c, `x${s.combo}`, sx0, sy0 - bump, { size: 16, color: col, outline: UI.shadow });
          pixelText(c, 'STREAK', sx0 + w0 + 4, sy0, { size: 16, color: UI.textDim, outline: UI.shadow });
        });
      }
      if (s.combo > this.lastCombo) this.streakPop = 1;
      this.lastCombo = s.combo;
      this.streakPop = Math.max(0, this.streakPop - dt * 5);
      // statuses
      for (const st of s.status) {
        if (st.stacks <= 0) continue;
        const info = STATUS_INFO[st.id];
        // a kit medallion (rope rim, studs, enamel well) holds each status
        const md = KitBake.medal('medallion', 18, this.res);
        if (md) drawKit(c, md, stx, sty);
        else drawPanel(c, panel('slot', 18, 18, this.res, { seed: 2 }), stx, sty);
        this.spr(info.icon, stx + 5, sty + 5);
        this.tl(c, String(Math.round(st.stacks)), stx + 15, sty + 8, info.css, 16);
        stx += 30;
      }
      // the pockets: a brass-rimmed leather well each, the item's own illustration in it (ui/ItemArt)
      let ix = itemX;
      const PS = 26;
      const iy = itemY - 4;
      this.anchors.items.length = 0;
      for (let ii = 0; ii < s.items.length; ii++) {
        const it = s.items[ii];
        const sig = (it.id ?? '') + ':' + it.count;
        if (this.itemLast[ii] !== undefined && this.itemLast[ii] !== sig) this.itemPop[ii] = 1;
        this.itemLast[ii] = sig;
        this.itemPop[ii] = Math.max(0, (this.itemPop[ii] ?? 0) - dt * 3);
        // calm: an empty pocket is not shown (the next one closes up)
        if (it.count <= 0 || !it.id) {
          this.anchors.items.push({ x: ix + PS / 2, y: iy + PS / 2, size: PS, count: 0 });
          continue;
        }
        const md = KitBake.medal('medallion', PS, this.res);
        if (md) drawKit(c, md, ix, iy);
        else drawPanel(c, panel('slot', PS, PS, this.res, { seed: ii + 3 }), ix, iy);
        this.anchors.items.push({ x: ix + PS / 2, y: iy + PS / 2, size: PS, count: it.count });
        const pop = this.itemPop[ii];
        const sz = 24 * (1 + Math.sin(pop * Math.PI) * 0.22), bob = Math.sin(this.t * 1.6 + ii * 1.9) * 0.5;
        drawArt(c, itemKey(it.id as ItemId), ix + PS / 2 - sz / 2, iy + PS / 2 - sz / 2 - 1 + bob, sz, sz, this.res);
        if (!this.touch) drawPanel(c, inkKey(it.key, this.res), ix + 5, iy - 14);
        if (it.count > 1) this.tl(c, 'x' + it.count, ix + PS - 8, iy + PS - 13, UI.text, 16);
        ix += PS + 6;
      }
      void y;
    }

    // ---------------------------------------------------------- rank + purse (top left)
    {
      const x = 6 - slide * 160, y = 6;
      if (s.rank !== this.lastRank) {
        this.rankPop = 1;
        this.lastRank = s.rank;
      }
      this.rankPop = Math.max(0, this.rankPop - dt * 2.5);
      if (this.use3D) {
        // the tin star and the nailed tally board (3D layer) — this side only lays them out
        const bt = Math.round(s.bountyTotal ?? 0);
        this.outlawBase.star = { x: x + 16 * k, y: y + 16 * k, rank: s.rank };
        this.outlawBase.tally = { x: x + (37 + BOARD_HALF) * k, y: y + 15 * k, amount: bt, frac: Math.max(0, Math.min(1, s.bountyFrac || 0)) };
        // the live rail: the star medallion over the column's centre line, the plank running right; the running
        // bounty sits under the plank's far end
        const live = railReady();
        // (the star medallion stands proud of the plank: it reads at a glance)
        const RD = Math.round(36 * k), rcx = x + 25 * k, rcy = y + 18 * k, RL = Math.round(110 * k);
        this.anchors.rail = live ? { x: rcx, y: rcy, d: RD, len: RL, rank: s.rank, frac: Math.max(0, Math.min(1, s.bountyFrac || 0)) } : null;
        this.outlawBase.railLive = live;
        if (live) this.outlawBase.tally.amtAt = { x: rcx + RL, y: rcy + Math.round(RD * 0.3) + 1 };
      } else {
        const star = starBadge(15);
        const bounce = Math.round(Math.sin(this.rankPop * Math.PI) * 4);
        this.blit(star, x, y - bounce);
        this.tl(c, String(s.rank), x + star.width / 2, y + 8 - bounce, UI.wood.o, 16, 'center', false);
        // the bounty is a purse of reward money, counted up like a wanted poster's figure
        const bt = Math.round(s.bountyTotal ?? 0);
        if (bt > this.bountyShown + 0.5) this.bountyPop = 1;
        this.bountyShown += (bt - this.bountyShown) * Math.min(1, dt * 7);
        if (Math.abs(bt - this.bountyShown) < 0.5) this.bountyShown = bt;
        this.bountyPop = Math.max(0, this.bountyPop - dt * 3);
        this.tl(c, 'BOUNTY', x + 38, y + 1, UI.textDim, 16);
        const lift = Math.round(this.bountyPop * 3);
        this.tl(c, '$' + Math.round(this.bountyShown).toLocaleString('en-US'), x + 38, y + 14 - lift, this.bountyPop > 0.2 ? '#fff3d6' : UI.brass.h, 16);
      }
      // gold purse
      this.goldShown += (s.gold - this.goldShown) * Math.min(1, dt * 8);
      if (Math.abs(s.gold - this.goldShown) < 0.5) this.goldShown = s.gold;
      this.goldPop = Math.max(0, this.goldPop - dt * 4);
      if (this.use3D) {
        // the column's first row: the purse, a kit icon medallion (the coin turns in its well, Hud3D) and a walnut
        // plaque with the count, matched to the ledger's counters under it
        const L = (this.leftCol = { cx: x + 25 * k, y0: Math.round(y + 64 * k), pitch: Math.round(37 * k), d: Math.round(32 * k), plq: 30 });
        this.anchors.coin = { x: L.cx, y: L.y0, pop: this.goldPop };
        const gs = String(Math.round(this.goldShown));
        const pl = KitBake.strip('plq', Math.max(L.plq, Math.ceil((measure(c, gs, 16) + 20) / 6) * 6), 15, this.res);
        if (pl) drawKit(c, pl, L.cx + 6, L.y0 - 7.5);
        const md = KitBake.medal('medallion', L.d, this.res);
        if (md) drawKit(c, md, L.cx - L.d / 2, L.y0 - L.d / 2);
        this.tl(c, gs, L.cx + L.d / 2 + 3, L.y0 - 8 - Math.round(this.goldPop * 2), this.goldPop > 0.2 ? '#fff3d6' : '#ffe9b0', 16);
      } else {
        const gy = y + 30;
        this.anchors.coin = { x: x + 44, y: gy + 6, pop: this.goldPop };
        this.spr('coinBig', x + 38, gy - Math.round(this.goldPop * 3));
        this.tl(c, String(Math.round(this.goldShown)), x + 54, gy - 1, UI.brass.l, 16);
        if (s.combo > 2) this.tl(c, `${s.combo} KILL STREAK`, x + 2, gy + 16, s.combo > 25 ? UI.blood.h : UI.brass.h, 16);
      }
    }

    // ---------------------------------------------------------- wave sign / boss banner (top center)
    this.cornerBottom = 0;
    if (!s.boss) this.anchors.boss = null;
    if (this.use3D) {
      this.outlawBase.plaque = null;
      this.outlawBase.watch = null;
    }
    if (!s.boss && this.use3D) {
      // the branded leather plaque on its chains (3D layer); the stopwatch hangs under it in the break
      if (s.wave !== this.lastWave) {
        this.lastWave = s.wave;
        this.waveDrop = 0;
      }
      this.waveDrop = Math.min(1, this.waveDrop + dt * 2);
      const drop = (1 - easeOutBounce(this.waveDrop)) * 40 + slide * 70;
      const tl = Math.ceil(s.waveTime);
      const brk = s.intermission !== undefined && s.intermission > 0;
      const py = 8 + 15 * k;
      // (with the day system on, the day plaque (run/Days.ts, ui/DayPlaque) replaces the leather plaque)
      this.outlawBase.plaque = this.timeHud ? null : { x: cx, y: py, label: s.waveLabel, time: tl < 900 ? `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}` : null, drop };
      const glass = this.slots.get('hourglass');
      // the day plaque's banner has the top centre for its two seconds; then the plaque and the hourglass sit
      // small in the top-right corner, over the mission notes, and the top of the screen stays open
      const corner = !!glass && !!this.plaque?.compact;
      if (glass && corner) {
        const gk = k * 0.8;
        glass.k = gk;
        glass.x = Math.round(W - 8 - (glass.w / 2) * gk) + slide * 200;
        glass.y = Math.round(6 + (glass.h / 2) * gk);
        glass.visible = true;
      } else if (glass) {
        glass.x = cx;
        glass.y = Math.round(py + 14 * k + 8 * k + (glass.h / 2) * k) - drop;
        glass.k = k;
        glass.visible = true;
      }
      this.cornerBottom = corner ? Math.max(glass!.y + Math.round((glass!.h / 2) * glass!.k), this.plaque!.bottom) : 0;
      this.topClear = corner ? 0 : glass ? glass.y + Math.round((glass.h / 2) * k) : Math.round(py + 44 * k);
      this.outlawBase.watch = brk && !glass ? { left: s.intermission!, total: s.intermissionTotal ?? 30, bell: s.bell ?? 0 } : null;
      if (brk && !glass) {
        // beside the watch: how to cut the break short
        const wy = Math.round(py + 14 * k + WATCH_DROP * k) - drop;
        const ringing = (s.bell ?? 0) > 0.02;
        // (one line on a phone, where the left side is crowded)
        const small = H < 250;
        const l1 = ringing ? 'RINGING' : this.touch ? 'HOLD THE WATCH' : 'HOLD TO RING', l2 = small && this.touch ? '' : this.touch && !ringing ? 'TO RING THE BELL' : 'THE BELL';
        const ex = Math.round(cx - 28 * k);
        const col = ringing ? UI.brass.h : 'rgba(240,220,180,0.92)';
        if (!this.touch) {
          const kc = inkKey('T', this.res);
          const kx = ex - Math.ceil(measure(c, l1, 16)) - kc.w - 4;
          this.lt(() => drawPanel(c, kc, kx, wy - 15));
        }
        this.tl(c, l1, ex, wy - 13, col, 16, 'right');
        if (l2) this.tl(c, l2, ex, wy + 1, col, 16, 'right');
      } else if (!glass) this.tl(c, s.zone, cx, Math.round(py + 15 * k + (tl < 900 ? 14 : 3) * k) + 4 - drop, 'rgba(240,220,180,0.85)', 16, 'center');
    } else if (!s.boss) {
      if (s.wave !== this.lastWave) {
        this.lastWave = s.wave;
        this.waveDrop = 0;
        this.signSwing = 0.6;
      }
      this.waveDrop = Math.min(1, this.waveDrop + dt * 2);
      this.signSwing *= Math.exp(-dt * 1.5);
      const drop = Math.round((1 - easeOutBounce(this.waveDrop)) * -40) - slide * 60;
      const sw = Math.round(Math.sin(this.t * 3) * this.signSwing * 4);
      const sgW = 116, sgH = 26;
      const sx = cx - sgW / 2 + sw, sy = 8 + drop;
      chain(c, sx + 12, -2, sy + 1);
      chain(c, sx + sgW - 12, -2, sy + 1);
      this.blit(woodPanel(sgW, sgH, 11, { iron: true }), sx, sy);
      this.tl(c, s.waveLabel, cx + sw, sy + 5, UI.text, 16, 'center');
      const tl = Math.ceil(s.waveTime);
      if (tl < 900) {
        const pw = 84;
        this.blit(parchment(pw, 16, 4), cx - pw / 2 + sw, sy + sgH + 1);
        this.tl(c, `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`, cx + sw, sy + sgH + 2, UI.wood.o, 16, 'center', false);
      }
      this.tl(c, s.zone, cx, sy + sgH + 20, 'rgba(240,220,180,0.85)', 16, 'center');
      this.topClear = sy + sgH + 36;
    } else {
      // the boss's own themed bar (ui/BossBar): segments that crack, phase gems, hit jolts
      // it keeps clear of the bounty rail top left (its right end: ui/OutlawHud's tally), or drops under it
      // (the rail's real right end, its cap: the bar takes all the room the rail leaves it)
      const lc = (this.anchors.rail ? railExtent(this.anchors.rail).right : 6 + 163 * k) + 10;
      const room = 2 * (cx - lc), below = Math.round(19 + 15 * k) - slide * 60;
      // the live 3D bar (ui/BossBar3D, drawn by the 3D layer); the painted one while its pieces load
      const live = this.use3D ? bossBarLayout(s.boss, cx, 4 - slide * 60, W, k, room, below) : null;
      this.anchors.boss = live;
      // a keep-out for the world's skill-callout tags (enemies/Enemies): they fade rather than slide under the bar
      if (live?.x0 !== undefined && live.x1 !== undefined) UiLayout.zone('bossbar', [{ x: live.x0 * this.scale, y: live.top * this.scale, w: (live.x1 - live.x0) * this.scale, h: (live.bottom - live.top) * this.scale }]);
      if (live) this.bossBottom = live.bottom;
      else this.bossBottom = this.bossBar.paint(c, dt, s.boss, cx, 4 - slide * 60, W, this.res, room, below);
      const glass = this.slots.get('hourglass');
      if (glass) {
        // (under the bar's centre: it slides a little right of the screen's when the bounty rail crowds it)
        glass.x = live?.cx ?? cx;
        glass.y = Math.round(this.bossBottom + 6 + (glass.h / 2) * k);
        glass.k = k;
        glass.visible = true;
      }
      this.topClear = glass ? glass.y + Math.round((glass.h / 2) * k) : this.bossBottom;
    }
    for (const sl of this.slots.values())
      if (sl.id !== 'hourglass') {
        // other reservations stack under the purse on the left
        sl.x = Math.round(8 + sl.w / 2);
        sl.y = Math.round(6 + 60 * k + sl.h / 2);
        sl.k = k;
        sl.visible = true;
      }

    // ---------------------------------------------------------- skills + ultimate (bottom right)
    if (this.use3D) {
      // key caps under the 3D tarot cards and their cooldown figures (cards: TarotBar)
      const ultReady = s.ultCard ? (s.ultCard.ready ?? s.ultCard.cd <= 0) : s.ult >= 1;
      for (const a of this.cardAnchors) {
        if (!this.touch) {
          const kc = inkKey(a.key, this.res);
          this.lt(() => drawPanel(c, kc, a.x - kc.w / 2, a.y + a.h / 2 + 2));
        }
        if (a.key === 'Z' && ultReady) {
          const bob = Math.round(Math.sin(this.t * 5) * 1.5);
          const col = Math.sin(this.t * 6) > 0 ? '#ffffff' : UI.venom.h;
          const lab = this.touch ? 'TAP' : 'UNLEASH';
          this.lt(() => pixelText(c, lab, a.x, a.y - a.h / 2 - 16 + bob, { size: 16, color: col, align: 'center', outline: UI.shadow }));
        }
        if (a.cd > 0.05 && a.cd < 99) this.tl(c, a.cd < 1 ? a.cd.toFixed(1) : String(Math.ceil(a.cd)), a.x, a.y - 8, UI.text, 16, 'center');
      }
    } else {
      const ux = W - 26 + slide * 200, uy = H - 30;
      // ultimate ring
      const R = 19;
      this.blit(ironPlate(46, 46, 7), ux - 23, uy - 23);
      const ready = s.ult >= 1;
      for (let i = 0; i < 64; i++) {
        const t = i / 64;
        if (t > s.ult) break;
        const a = -Math.PI / 2 + t * Math.PI * 2;
        px(c, Math.round(ux + Math.cos(a) * (R - 2)), Math.round(uy + Math.sin(a) * (R - 2)), 2, 2, ready ? (Math.sin(this.t * 8 + i * 0.3) > 0 ? UI.brass.h : UI.brass.l) : UI.brass.m);
      }
      this.anchors.ult = { x: ux, y: uy, frac: s.ult, ready };
      if (!this.use3D) this.spr('scorp_x2', ux - 8, uy - 8, 1, ready ? 1 : 0.5);
      if (!this.touch) drawPanel(c, inkKey('Z', this.res), ux - 7, uy + 20);
      let kx = ux - 52;
      for (let i = s.skills.length - 1; i >= 0; i--) {
        const sk = s.skills[i];
        const sz = 24;
        const x = kx - sz / 2, y = uy - 14;
        this.blit(slot(sz, i + 1), x, y);
        this.spr(sk.icon, x + 8, y + 8, 1, sk.cd > 0 ? 0.45 : 1);
        if (sk.cd > 0) {
          const f = Math.max(0, Math.min(1, sk.cd / sk.max));
          // clockwise sweep
          c.save();
          c.beginPath();
          c.moveTo(x + sz / 2, y + sz / 2);
          c.arc(x + sz / 2, y + sz / 2, sz, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2);
          c.closePath();
          c.clip();
          px(c, x + 3, y + 3, sz - 6, sz - 6, 'rgba(10,6,3,0.6)');
          c.restore();
          if (sk.cd < 9.5) this.tl(c, sk.cd < 1 ? sk.cd.toFixed(1) : String(Math.ceil(sk.cd)), x + sz / 2, y + 4, UI.text, 16, 'center');
        } else if (Math.sin(this.t * 3 + i) > 0.97) px(c, x + 4, y + 4, 2, 2, UI.brass.h);
        const kc = inkKey(sk.key, this.res);
        if (!this.touch) drawPanel(c, kc, x + sz / 2 - kc.w / 2, y + sz + 1);
        if (sk.charges !== undefined && sk.charges > 1) this.tl(c, String(sk.charges), x + sz - 4, y - 6, UI.text, 16);
        kx -= 30;
      }
    }

    // ---------------------------------------------------------- objective + marker
    // ---------------------------------------------------------- arsenal: carried guns + treasure (3D layer)
    if (this.use3D) {
      const ar: ArsenalAnchors = { k: 1, x: this.magX, y: this.magY, weapon: s.weapon ?? null, strip: null, markers: [] };
      const car = s.weapon?.carried ?? [];
      if (car.length > 1) {
        const sy = this.magY - 40;
        const slots = car.map((g, i) => ({ x: this.magX + i * SLOT, id: g.id, active: g.id === s.weapon!.id }));
        ar.strip = { x: this.magX + ((car.length - 1) * SLOT) / 2, y: sy, slots };
        if (!this.touch)
          this.lt(() =>
            car.forEach((g, i) => {
              const kc = inkKey(g.key, this.res);
              drawPanel(c, kc, slots[i].x - kc.w / 2, sy - 23 + (slots[i].active ? -2 : 0));
            })
          );
      }
      if (s.treasure?.length && this.project) {
        const hw = s.heroWorld;
        const list = s.treasure
          .map((t) => ({ t, d: hw ? Math.hypot(t.x - hw.x, t.z - hw.z) : 0 }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 4);
        for (const { t, d } of list) {
          const p = this.project(t);
          let mx = p.x / this.scale, my = p.y / this.scale;
          // the edge frame keeps clear of the trail ledger (left), the bounty bar (top) and the bottom HUD
          const L = 104, R = W - 24, T = 44, Bt = H - 78;
          let edge = !p.visible || mx < L || mx > R || my < T || my > Bt;
          let ang = 0;
          if (edge) {
            let dx = mx - W / 2, dy = my - H / 2;
            if (p.behind) {
              dx = -dx;
              dy = Math.abs(dy) + H;
            }
            ang = Math.atan2(dy, dx);
            const kk = Math.min(dx < 0 ? (L - W / 2) / dx : dx > 0 ? (R - W / 2) / dx : 1e9, dy < 0 ? (T - H / 2) / dy : dy > 0 ? (Bt - H / 2) / dy : 1e9);
            mx = W / 2 + dx * kk;
            my = H / 2 + dy * kk;
            edge = true;
          }
          // never on the day plaque and the hourglass
          if (Math.abs(mx - W / 2) < 170) my = Math.max(my, this.topCentreBottom() + 10);
          // over the action the pin shrinks back and keeps its distance to itself
          const calm = !edge && this.inAction(mx, my);
          ar.markers.push({ x: mx, y: my, kind: t.kind, edge, ang, calm });
          if (hw && !calm) this.tl(c, `${Math.round(d)} m`, mx - (edge ? Math.cos(ang) * 8 : 0), my + 14, 'rgba(255,236,190,0.95)', 16, 'center');
        }
      }
      this.anchors.arsenal = ar;
    } else this.anchors.arsenal = null;
    // combat heat: shots flying, a boss up, aiming or a fresh wound
    const hot = s.hitMarker > 0 || s.killMarker > 0 || !!s.boss || s.aiming || this.hpFlash > 0;
    this.heat += ((hot ? 1 : 0) - this.heat) * Math.min(1, dt * (hot ? 6 : 0.7));
    this.anchors.paper = { right: W - 8 + slide * 220, y: Math.max(10 * k, this.cornerBottom + 6), k, compact: H < 250 || W < 520, speed: s.speed, heat: this.heat };
    if (s.objective && !this.use3D) {
      const ow = Math.max(150, Math.ceil(Math.max(measure(c, s.objective.text, 16), measure(c, s.objective.sub, 16))) + 20);
      const ox = W - ow - 8 + slide * 200, oy = 8;
      this.blit(parchment(ow, 38, 7), ox, oy);
      this.tl(c, s.objective.text.toUpperCase(), ox + 8, oy + 3, UI.blood.d, 16, 'left', false);
      this.tl(c, s.objective.sub, ox + 8, oy + 19, UI.wood.d, 16, 'left', false);
    }
    // ---------------------------------------------------------- the picture layer, then the type over it
    for (const p of this.painters) p.paint(c, dt);
    for (const f of this.late) f();
    this.late.length = 0;
    // ---------------------------------------------------------- HUD particles
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.t += dt;
      if (p.kind === 'coin' || p.kind === 'chip') {
        const k = Math.min(1, p.t / p.life);
        const e2 = k * k * (3 - 2 * k);
        // curved path: start -> control (raised) -> target
        const mx = (p.sx! + p.tx!) / 2 + p.vx * 0.3, my = Math.min(p.sy!, p.ty!) - 30 + p.vy * 0.2;
        const x = (1 - e2) * (1 - e2) * p.sx! + 2 * (1 - e2) * e2 * mx + e2 * e2 * p.tx!;
        const y = (1 - e2) * (1 - e2) * p.sy! + 2 * (1 - e2) * e2 * my + e2 * e2 * p.ty!;
        this.spr(p.kind === 'coin' ? 'coinspin' + (Math.floor(p.t * 16) % 4) : 'chip', x - 4, y - 4);
        if (k >= 1) {
          if (p.kind === 'coin') this.goldPop = 1;
          this.parts.splice(i, 1);
        }
        continue;
      }
      p.vy += (p.kind === 'smoke' ? -10 : p.kind === 'spark' ? 120 : 260) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'casing') {
        if (p.y > H - 4) {
          p.y = H - 4;
          p.vy *= -0.35;
          p.vx *= 0.6;
        }
        p.rot! += dt * 14;
        px(c, p.x, p.y, 2, 3, UI.brass.l);
        px(c, p.x, p.y, 2, 1, UI.brass.h);
      } else if (p.kind === 'spark') {
        const a = Math.max(0, 1 - p.t / p.life);
        c.globalAlpha = a;
        px(c, p.x, p.y, 2, 2, p.col ?? UI.brass.h);
        c.globalAlpha = 1;
      } else if (p.kind === 'smoke') {
        const a = 1 - p.t / p.life;
        px(c, p.x, p.y, 3, 3, `rgba(220,210,190,${a * 0.6})`);
      }
      if (p.t > p.life) this.parts.splice(i, 1);
    }

    // ---------------------------------------------------------- interaction prompt
    if (s.prompt && this.project) {
      const p = this.project(s.prompt.world);
      if (p.visible) {
        const x = Math.round(p.x / this.scale), y = Math.round(p.y / this.scale) + Math.round(Math.sin(this.t * 4) * 2);
        // a new prompt pops in with a sweep of light; then it sits still and readable
        const pk = s.prompt.key + s.prompt.text;
        if (pk !== this.promptKey) {
          this.promptKey = pk;
          this.promptT = 0;
        }
        this.promptT += dt;
        const pop = Math.round((1 - Math.min(1, this.promptT / 0.18)) * 4);
        // floating 3D type with its keycap, no plate: it fades in and sits still and readable
        c.globalAlpha = Math.min(1, this.promptT / 0.16);
        if (this.touch) {
          // touch: no key, just the verb (the thing itself is what you touch)
          text3d(c, s.prompt.text || 'TOUCH IT', x, y - 8 - pop, { face: T3D.cream, align: 'center' });
        } else {
          const kc = inkKey(s.prompt.key, this.res);
          const bw = Math.ceil(pixelTextWidth(s.prompt.text, 16)) + kc.w + 6;
          // the keycap gives a little press now and then, asking to be pressed
          const press = this.promptT % 1.4 < 0.12 ? 1 : 0;
          drawPanel(c, kc, x - bw / 2, y - 9 - pop + press);
          const ptw = text3d(c, s.prompt.text, x - bw / 2 + kc.w + 6, y - 8 - pop, { face: T3D.cream });
          brassRule(c, x - bw / 2 + kc.w + 6 + ptw, y + 6 - pop, Math.round(ptw * easeOutCubic(Math.min(1, this.promptT / 0.3))), this.promptT);
        }
        c.globalAlpha = 1;
      }
    }
    if (s.marker && this.project) {
      const p = this.project(s.marker);
      let mx = p.x / this.scale, my = p.y / this.scale;
      const off = !p.visible;
      if (off) {
        // clamp to the screen edge, pointing toward the target
        const dx = mx - W / 2, dy = my - H / 2;
        const k = Math.min((W / 2 - 16) / Math.max(1, Math.abs(dx)), (H / 2 - 16) / Math.max(1, Math.abs(dy)));
        mx = W / 2 + dx * Math.min(1, k);
        my = H / 2 + dy * Math.min(1, k);
      }
      const bob = Math.round(Math.sin(this.t * 5) * 2);
      const col = Math.sin(this.t * 6) > 0 ? UI.brass.h : UI.brass.l;
      // (over the action it stays, faint)
      if (!off && this.inAction(mx, my)) c.globalAlpha = 0.35;
      for (let i = 0; i < 6; i++) px(c, Math.round(mx) - 5 + i, Math.round(my) - 10 + bob + i, 11 - i * 2, 1, i === 0 ? UI.wood.o : col);
      px(c, Math.round(mx) - 1, Math.round(my) - 18 + bob, 3, 7, col);
      px(c, Math.round(mx) - 1, Math.round(my) - 8 + bob, 3, 2, col);
      c.globalAlpha = 1;
    }

    // ---------------------------------------------------------- toasts: floating 3D type, no plates
    // CALM: at most two small notes at once in the right-hand third, under the mission notes; the rest queue.
    // Notes with a line under them (quests, hints) go first; one-liners (finds, flavour) wait and ride along
    // together, and a one-liner that waited too long leaves the screen (it stays in the ledger's notes).
    // Title cards take the banner spot at the top one at a time, never while the day plaque's banner is up.
    const heatA = 1 - this.heat * 0.3; // (still easy to read mid-fight)
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.wait = (q.wait ?? 0) + dt;
      if (q.low && q.wait > 6) this.queue.splice(i, 1);
    }
    while (this.toasts.filter((x) => !x.big).length < 2 && this.queue.length) {
      let qi = this.queue.findIndex((x) => !x.low);
      if (qi < 0) qi = 0;
      const nx = this.queue.splice(qi, 1)[0];
      if (nx.low) {
        const more = this.queue.filter((x) => x.low);
        if (more.length) {
          nx.sub = more.map((m) => m.text + ((m.n ?? 1) > 1 ? ` x${m.n}` : '')).join(', ');
          this.queue = this.queue.filter((x) => !x.low);
        }
      }
      nx.t = 0;
      this.toasts.push(nx);
    }
    if (!this.titleCardUp && this.bigQ.length && !this.plaque?.bannerUp) this.toasts.push({ ...this.bigQ.shift()!, t: 0 });
    const colW = Math.max(120, Math.min(196, Math.round(W / 3) - 18));
    let ty = Math.round(Math.max(H * 0.2, this.use3D ? this.paperBottom + 6 : 0));
    // what the notes keep clear of (ui/UiLayout): the day plaque and any panel being read on another layer
    // (the unlock card). A note drops below them, or waits (its clock held) while there is no room.
    const S = this.scale;
    const blockers = UiLayout.others('hud')
      .filter((r) => r.modal || !r.soft)
      .map((r) => ({ x: r.x / S, y: r.y / S, w: r.w / S, h: r.h / S }));
    const dpl = this.plaque;
    if (dpl) blockers.push(...dpl.rects());
    // (and the boss's bar across the top)
    const bb = this.anchors.boss;
    if (bb?.x0 !== undefined && bb.x1 !== undefined) blockers.push({ x: bb.x0, y: bb.top, w: bb.x1 - bb.x0, h: bb.bottom - bb.top });
    const glassSlot = this.slots.get('hourglass');
    if (glassSlot?.k) blockers.push({ x: glassSlot.x - (glassSlot.w / 2) * glassSlot.k, y: glassSlot.y - (glassSlot.h / 2) * glassSlot.k, w: glassSlot.w * glassSlot.k, h: glassSlot.h * glassSlot.k });
    const placed: LRect[] = [];
    let colL = W, colB = 0;
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const tt = this.toasts[i];
      tt.t += dt;
      // (long enough to read a short hint once; they leave quickly)
      const life = tt.big ? 2.1 : tt.sub ? 2.5 : 1.4;
      if (tt.t > life) {
        this.toasts.splice(i, 1);
        continue;
      }
      if (tt.big) {
        // a title card: drops into the banner spot at the top centre, over the top band, clear of the action
        const k = Math.min(1, tt.t / 0.3);
        const out = tt.t > life - 0.25 ? (life - tt.t) / 0.25 : 1;
        const yy = Math.round(Math.max(H * 0.08, this.topCentreBottom() + 6) + (1 - easeOutBack(k)) * -16);
        c.globalAlpha = out * Math.min(1, k * 2.5) * heatA;
        // the letters pop in one by one; a brass lotus blooms up off the title's left shoulder, a scarab gem
        // hangs off its right foot (an asymmetric pair), both breathing gently while it stays
        const tw2 = pixelTextWidth(tt.text, 32) / 2;
        text3dReveal(c, tt.text, cx, yy, { size: 32, face: T3D.cream, align: 'center', depth: 2 }, tt.t / 0.45);
        const bloom = easeOutBack(Math.min(1, Math.max(0, (tt.t - 0.3) / 0.3)));
        if (bloom > 0) {
          blitObj(c, uiMark('lotus'), cx - tw2 - 12, yy + 2 - bloom * 6 + Math.sin(this.t * 2.2) * 1.2, 2, Math.min(1, bloom));
          blitObj(c, uiMark('gem'), cx + tw2 + 9, yy + 26 + Math.round(Math.sin(this.t * 2.2 + 1.6)), 1, Math.min(1, bloom));
        }
        placed.push({ id: 'title', x: (cx - tw2 - 18) * S, y: yy * S, w: (tw2 * 2 + 36) * S, h: (tt.sub ? 62 : 36) * S });
        if (tt.sub && k > 0.6) {
          const ln = wrapLines(tt.sub, Math.round(W / 3), 1);
          ln.forEach((l, j) => text3dReveal(c, l, cx, yy + 34 + j * 14, { ...TYPE.note, align: 'center' }, (tt.t - 0.35) / 0.35));
        }
        c.globalAlpha = 1;
        continue;
      }
      const title0 = (tt.n ?? 1) > 1 ? `${tt.text} x${tt.n}` : tt.text;
      const subs0 = tt.sub ? wrapLines(tt.sub, colW, 2) : [];
      const bw = Math.max(pixelTextWidth(title0, 16) + 16, ...subs0.map((l) => pixelTextWidth(l, 16) + 8));
      const bh = 20 + subs0.length * 13;
      let wait = false;
      for (let it = 0; it < 8; it++) {
        const box = { x: W - 12 - bw, y: ty - 3, w: bw + 4, h: bh + 3 };
        const ob = blockers.find((r) => hitRect(box, r, 2));
        if (!ob) break;
        ty = Math.round(ob.y + ob.h + 5);
        if (ty + bh > H * 0.74) wait = true;
      }
      if (wait) {
        tt.t = Math.max(0, tt.t - dt);
        continue;
      }
      placed.push({ id: 'toast' + i, x: (W - 12 - bw) * S, y: (ty - 3) * S, w: (bw + 4) * S, h: (bh + 3) * S, soft: true });
      const inK = Math.min(1, tt.t / 0.15);
      const out = tt.t > life - 0.18 ? (life - tt.t) / 0.18 : 1;
      const xr = W - 12 + Math.round((1 - easeOutBack(inK)) * 40);
      c.globalAlpha = out * Math.min(1, inK * 1.6) * heatA;
      // whole words slide in from the right margin; a little scarab gem ticks it off at the left
      const title = title0;
      const tw = text3d(c, title, xr, ty, { ...TYPE.body, face: inkFor(tt.color), align: 'right' });
      // a brass rule draws itself in under the words, a bud at its tip, a glint running along it once
      brassRule(c, xr, ty + 14, Math.round(tw * easeOutCubic(Math.min(1, Math.max(0, (tt.t - 0.08) / 0.3)))), tt.t);
      const wink = tt.t < 0.45 ? 1 + Math.round(Math.sin(tt.t * 40) * 0.5) : 1;
      blitObj(c, uiMark('gem'), xr - tw - 8, ty + 6 + Math.round(Math.sin(this.t * 3 + i * 1.3) * 0.8), wink, 1);
      // the hint under it: short lines in the corner column, at most three (the whole note is kept in the ledger)
      const subs = subs0;
      subs.forEach((ln, j) => text3d(c, ln, xr - 6, ty + 17 + j * 13, { ...TYPE.note, align: 'right' }));
      c.globalAlpha = 1;
      colL = Math.min(colL, xr - tw - 14, ...subs.map((ln) => xr - 6 - pixelTextWidth(ln, 16)));
      ty += 20 + subs.length * 13 + 2;
      colB = ty;
    }
    this.noteCol = { left: Math.min(colL, this.use3D && this.paperBottom > 0 ? W - 214 : W), bottom: Math.max(colB, this.use3D ? this.paperBottom : 0) };
    this.outlawBase.k = k;
    this.anchors.outlaw = this.use3D ? this.outlawBase : null;
    // what this layer covers this frame, for the other layers and the overlap check (ui/UiLayout, css px)
    if (this.visible && slide < 0.98) {
      if (dpl) dpl.rects().forEach((r, i) => placed.push({ id: 'plaque' + i, g: 'plaque', x: r.x * S, y: r.y * S, w: r.w * S, h: r.h * S }));
      const its = this.anchors.items.filter((it) => it.count > 0);
      if (its.length) {
        const x0 = Math.min(...its.map((it) => it.x - it.size / 2)), x1 = Math.max(...its.map((it) => it.x + it.size / 2));
        const y0 = Math.min(...its.map((it) => it.y - it.size / 2)) - 16, y1 = Math.max(...its.map((it) => it.y + it.size / 2));
        placed.push({ id: 'pockets', x: x0 * S, y: y0 * S, w: (x1 - x0) * S, h: (y1 - y0) * S });
      }
      // (the mission paper hangs from its nail under the corner plaque)
      const py = Math.max(0, this.anchors.paper.y - 4);
      if (this.use3D && this.paperBottom > py) placed.push({ id: 'paper', x: (W - 214) * S, y: py * S, w: 214 * S, h: (this.paperBottom - py) * S });
      UiLayout.set('hud', placed);
    } else UiLayout.clear('hud');
    void FONT;
  }
}

/** half the tally board's width (HUD px) — OutlawHud's BOARD_W / 2 */
const BOARD_HALF = 44;

function easeOutBack(t: number) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeOutBounce(t: number) {
  const n1 = 7.5625, d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}
/** word wrap to `maxW` HUD px (Alagard 16), each sentence on its own line(s), at most `max` lines (the rest is cut) */
function wrapLines(str: string, maxW: number, max: number) {
  const out: string[] = [];
  for (const sen of str.split(/(?<=[.!?])\s+/)) {
    let cur = '';
    for (const wd of sen.split(/\s+/)) {
      const nx = cur ? cur + ' ' + wd : wd;
      if (cur && pixelTextWidth(nx, 16) > maxW) {
        out.push(cur);
        cur = wd;
      } else cur = nx;
    }
    if (cur) out.push(cur);
  }
  return out.slice(0, max);
}
/** the most words a note's line shows on screen */
const SUB_WORDS = 7;
/** a note's line cut to its first short clause (<= SUB_WORDS words): the first part before a ' · ' or a
 *  sentence end, else before its first comma, else after its colon; nothing when none is short */
function terseSub(sub?: string) {
  if (!sub) return undefined;
  const n = (q: string) => q.split(/\s+/).filter(Boolean).length;
  const first = sub.split(/\s+·\s+|(?<=[.!?…])\s+/)[0].replace(/[.…]+$/, '').trim();
  if (n(first) <= SUB_WORDS) return first || undefined;
  const comma = first.split(/,\s+|\s+-\s+/)[0].trim();
  if (n(comma) <= SUB_WORDS) return comma;
  const after = first.includes(': ') ? first.slice(first.lastIndexOf(': ') + 2).trim() : '';
  return after && n(after) <= SUB_WORDS ? after : undefined;
}
/** toast type: the toast's own colour, lifted toward the bright UI ramp if it is too dark to read over the sand */
function inkFor(css: string) {
  if (!css.startsWith('#') || css.length < 7) return UI.text;
  const n = parseInt(css.slice(1, 7), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  if (l > 165) return css;
  const k = 190 / Math.max(1, l);
  return `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
/** a thin brass rule ending at `right`, drawn leftward `w` px: a dark seat under it, a lotus bud at its open
 *  end, and a glint that runs along it once as it lands (toasts, prompts) */
function brassRule(c: CanvasRenderingContext2D, right: number, y: number, w: number, t: number) {
  if (w < 3) return;
  const l = Math.round(right - w);
  px(c, l + 1, y + 1, w, 1, UI.shadow);
  px(c, l, y, w, 1, UI.brass.l);
  const g = Math.round((t - 0.35) * 160);
  if (g >= 0 && g < w) px(c, right - g - 3, y, 3, 1, UI.brass.h);
  // the bud: a little stepped lotus, ink-edged
  px(c, l - 3, y - 1, 3, 3, UI.shadow);
  px(c, l - 2, y - 2, 1, 5, UI.shadow);
  px(c, l - 2, y - 1, 1, 3, UI.brass.h);
  px(c, l - 3, y, 3, 1, UI.brass.m);
  px(c, right, y - 1, 1, 3, UI.brass.m);
}
