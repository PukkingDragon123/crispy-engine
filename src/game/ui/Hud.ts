// dustUP HUD — hand-composed pixel art (wood, iron, brass, parchment) on a
// low-res canvas upscaled with nearest-neighbour. Everything animates:
//  • revolver cylinder rotates per shot with motion-blur ghosts, swings out on
//    reload, spits brass casings; Pinch crawls the rim loading rounds and IS
//    the active-reload marker (press R while he's inside the brass arc)
//  • bone-and-blood health with damage trail, shake + flash; boost tail bar
//  • sheriff-star rank badge, coins fly from the world into the gold purse
//  • wave sign swings on chains; boss wanted-banner; ribbon toasts slide in
import { KitPause } from './kit/KitPause';
import { STATUS_INFO, StatusId } from '../combat/Status';
import { UI, FONT, text, measure } from './PixelUI';
import type { PaperQuest } from './MissionPaper';
import type { WeaponHud } from '../player/Weapons';
import type { BulletRowAnchor } from './HudBullets';
import { BossBar, type BossBarState } from './BossBar';
import { bossBarLayout, type BossBarAnchor } from './BossBar3D';
import { frameLayout, type CompassAnchor, type FrameLayout, type FrameState } from './HudSet3D';
import { rollText } from './HudRoll';
import { pixelText, pixelTextWidth } from './HudSprites';
import { WATCH_DROP, type OutlawAnchors } from './OutlawHud';
import { isTouchDevice } from './TouchControls';
import { SLOT, type ArsenalAnchors } from './ArsenalHud';
import { shadowOffset, variant } from './HudSprites';
import { text3d, text3dReveal, T3D, TYPE } from './Text3D';
import { blitObj } from './HudSprites';
import { DayPlaque } from './DayPlaque';
import { type VesselAnchor } from './HudVessels';
import { drawPanel, inkKey, panel, uiScale } from './InkPanel';
import { KitBake, drawKit } from './kit/KitBake';
import { PAL, TYPE_COL, css } from './kit/Palette';
import { UiLayout, hitRect, type LRect } from './UiLayout';
import { drawArt, itemKey } from './ItemArt';
import { drawReticle, drawMark, drawPin, giltRule } from './HudMarks';
import { registerStatusArt, statusKey } from './StatusArt';
import type { ItemId } from '../player/Items';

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
  items: { x: number; y: number; size: number; count: number }[];
  ult: { x: number; y: number; frac: number; ready: boolean };
  /** the soul reliquary's liquid (health, ui/HudVessels, 3D layer); stamina is Serket's tail (ui/HudSet3D) */
  soul: VesselAnchor | null;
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
  /** the HUD set's frame (ui/HudSet3D): where every piece sits, and what it reacts to this frame */
  frame: FrameLayout | null;
  frameSt: FrameState | null;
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
    items: [],
    ult: { x: 0, y: 0, frac: 0, ready: false },
    soul: null,
    frame: null,
    frameSt: null,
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
  /** the trail ledger's slot pops (rows 1..3, ui/ProgressLadder): the frame's slots spring and glint with them */
  ledgerPop = [0, 0, 0, 0];
  /** the HUD set's pieces are in (Hud3D sets it): until then no figure is drawn, so none floats without its frame */
  frameUp = false;
  /** the shop pointer this frame (ui/ProgressLadder lays it out, the HUD set draws it) */
  compass: CompassAnchor | null = null;
  /** which of the pylon's hanging wells hold a picture (ui/OmenBadge) */
  wellFill: [boolean, boolean] = [false, false];
  /** what the frame has to show (nothing ever shows empty): how many counter cells under the header hold a figure
   *  (the purse, then the trail ledger's three), and whether the dawn pylon has a count. Below ground (CaveScene)
   *  there is no ledger and no dawn: the purse alone, and the pylon folds away */
  frameCells = 4;
  framePylon = true;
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
    if (this.titleZone.some((r) => x > r.x - 8 && x < r.x + r.w + 8 && y > r.y - 12 && y < r.y + r.h + 12)) return true;
    return x > this.w / 3 && x < (this.w * 2) / 3 && y > this.h * 0.24 && y < this.h * 0.84;
  }
  /** a cinematic title standing on screen this frame (cine/Cinema, HUD px): notes wait for it, markers fade off it */
  private titleZone: { x: number; y: number; w: number; h: number }[] = [];
  private titleFade = 0;
  /** stamina ran dry (the 'staminaEmpty' event): the venom vessel flashes and shakes */
  staminaEmpty() {
    this.stamEmpty++;
  }
  private stamEmpty = 0;
  /** the vitals this frame (the frame's tail and reliquary react to them) */
  private vit = { hp: 1, stam: 1 };
  onShot() {
    this.cylVel = 14;
    this.recoil = 1;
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
    const F = this.anchors.frame;
    const tx = F ? (kind === 'coin' ? F.slots[0].well.x : F.bounty.x + F.bounty.w - 12) : kind === 'coin' ? 46 : 98;
    const ty = F ? (kind === 'coin' ? F.slots[0].y : F.bounty.y + 6) : kind === 'coin' ? 33 : 15;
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
    const ox = cx - this.cylOpen * 16, oy = cy - this.cylOpen * 6 + this.recoil * 2;
    // motion blur ghosts
    const signedVel = (this.cylRot - prev) / Math.max(dt, 1e-3);
    this.anchors.cyl = { x: ox, y: oy, R, rot: this.cylRot, angVel: signedVel, open: this.cylOpen, recoil: this.recoil, shown: showAmmo, n, venom: s.venom, phase: rel.active ? rel.phase : '', active: rel.active };
    // the big rounds stand in a row beside the cylinder, on the card pile
    if (this.use3D) {
      const pk = this.pileK;
      this.anchors.bullets = { x: cx + R + 12 * pk, y: cy + R + 2, h: 26 * pk, gap: Math.min(12, 66 / Math.max(1, n - 1)) * pk, n, shown: showAmmo, venom: s.venom, reloading: rel.active, hidden: false };
    } else this.anchors.bullets = null;
    // ACTIVE RELOAD: a gilt rule under the cylinder (the UI kit's divider), its sweet spot a hot brass inlay, and
    // the kit's gilt lozenge riding along it as the reload runs: press R (or tap) while it is over the inlay
    if (rel.active) {
      const L = 52, x0 = Math.round(ox - L / 2), ry = oy + R + 7;
      const w0 = rel.window[0], w1 = rel.window[1];
      const t = this.t, touch = this.touch, jam = rel.jam, rt = rel.t, k = this.res;
      this.lt(() => {
        const c2 = this.ctx;
        giltRule(c2, x0 + L, ry, L, L, k, 0.95);
        const hot = Math.sin(t * 14) > 0;
        c2.beginPath();
        c2.rect(x0 + w0 * L, ry - 1.3, Math.max(1, (w1 - w0) * L), 2.6);
        c2.strokeStyle = 'rgba(20,10,4,0.8)';
        c2.lineWidth = 1 / k;
        c2.fillStyle = hot ? '#fff0b0' : '#ffc23a';
        c2.fill();
        c2.stroke();
        drawMark(c2, 'lozenge', x0 + rt * L, ry, 9, k, jam > 0 ? 0.5 + 0.5 * Math.sin(t * 40) : 1);
        const inside = rt >= w0 && rt <= w1;
        // on touch the cylinder itself is the switch: say so instead of showing a key
        if (inside || jam > 0) {
          const bob = inside ? Math.sin(t * 20) : 0;
          if (touch) text3d(c2, 'TAP', ox, ry + 6 + bob, { face: T3D.brass, align: 'center', depth: 1 });
          else {
            const kc = inkKey('R', k);
            drawPanel(c2, kc, ox - kc.w / 2, ry + 7 + bob);
          }
        }
        if (jam > 0) text3d(c2, 'JAMMED', ox, oy - R - 22, { face: T3D.blood, align: 'center', depth: 1 });
      });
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
    // a cinematic's letterbox tucks the whole HUD away (its bars would cut the vitals and the top row); it slides
    // back as the bars leave
    // (the pause board tucks it too: toasts, markers and the glass never poke out beside the board)
    const show = this.visible && !letterboxUp() && !KitPause.get().shown;
    this.hint.style.display = s.locked || !show || this.suppressHint ? 'none' : 'block';
    this.enter += ((show ? 1 : 0) - this.enter) * Math.min(1, dt * (show ? 6 : 9));
    if (this.enter < 0.01) {
      // (fully away: the 3D layers read the slide and stand down)
      this.anchors.slide = 1;
      UiLayout.clear('hud');
      return;
    }
    const e = this.enter;
    const slide = (1 - e) * (1 - e);
    const tz = UiLayout.zonesOf('areatitle').map((r) => ({ x: r.x / this.scale, y: r.y / this.scale, w: r.w / this.scale, h: r.h / this.scale }));
    // (a title stops claiming its box as it starts to fade: the notes wait out its fade too, never print over it)
    if (tz.length) {
      this.titleZone = tz;
      this.titleFade = 1.4;
    } else if ((this.titleFade -= dt) <= 0) this.titleZone = [];
    this.anchors.slide = slide;
    const cx = Math.round(W / 2);
    // the 3D pieces shrink a little on small screens (phones), never below 60%
    const k = (this.uiK = Math.max(0.6, Math.min(1, W / 560, H / 300)));
    // the HUD set's frame (ui/HudSet3D): the left pylon rail, the vitals plinth and the top-right pylon
    const FL = (this.anchors.frame = this.use3D ? frameLayout(W, H, k, slide) : null);

    // ---------------------------------------------------------- crosshair
    {
      const cy = Math.round(H / 2);
      const hm = s.hitMarker, km = s.killMarker;
      const rt = s.reticle;
      const head = (rt?.head ?? 0) > 0.05;
      const sticky = rt?.sticky ?? 0;
      // the blades sit on the edge of the real shot cone, with a small punch on hit (ui/HudMarks: crisp at screen res)
      const gap = Math.min(22, (s.aiming ? 2 : 3) + (s.spreadPx ?? 0) + (rt?.hit ?? 0) * 2);
      const col = km > 0 ? '#ff5a3c' : head ? '#ffffff' : hm > 0 ? '#ffd36b' : sticky > 0.5 ? '#ffd9a0' : 'rgba(255,244,216,0.95)';
      const mark = hm > 0 || km > 0 || head ? { col: km > 0 ? '#ff5a3c' : head ? '#ffffff' : '#ffd36b', reach: km > 0 ? 6 : head ? 5 : 3.5 } : null;
      drawReticle(c, cx, cy, { gap, len: s.aiming ? 3 : 4, col, mark }, this.res);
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
      if (this.use3D && this.anchors.frame) {
        // THE VITALS (ui/HudSet3D): the soul reliquary lies on the plinth the left column stands on; its glass and
        // swimming soul are the soul vessel's shader (ui/HudVessels), stoppered by the falcon-head canopic lid.
        // Stamina is Serket's tail along the plinth's face (its venom windows, HudSet3D). The soul's figure is cut
        // into the stepped onyx plate at the far end and rolls over as it changes.
        const F = this.anchors.frame;
        const g = F.glass;
        x = F.vx;
        y = g.cy - 8;
        this.anchors.soul = { x: g.x0, cy: g.cy, len: (g.x1 - g.x0) / F.k, frac, trail: this.hpTrail, shield: s.shield > 0 ? Math.min(1, s.shield / s.maxHp) : 0, speed: s.speed, shake: this.hpShake, fade: 1, z: F.k };
        this.vit = { hp: frac, stam };
        const S = this.scale;
        UiLayout.zone('vitals', [{ x: F.vitals.x * S, y: F.vitals.y * S, w: F.vitals.w * S, h: F.vitals.h * S }]);
        {
          const hp = F.hp;
          const pulse = low && Math.sin(this.t * 9) > 0;
          const hpCol = pulse ? TYPE_COL.blood : this.hpFlash > 0.5 ? '#ffffff' : TYPE_COL.soul;
          const hpS = `${Math.ceil(s.hp)}`;
          if (this.frameUp) this.lt(() => rollText(c, 'hud:hp', hpS, hp.x + hp.w / 2 + sx, hp.y - 2 + sy, hp, { color: hpCol, hot: '#ffffff', outline: css(PAL.ink), align: 'center' }, dt));
        }
        // the speed reading only speaks up on the move (a calm HUD: no "0 m/s" sitting there at rest)
        this.speedA += ((s.speed > 4 ? 1 : 0) - this.speedA) * Math.min(1, dt * 4);
        if (this.speedA > 0.03) {
          const spA = this.speedA, spS = `${Math.round(s.speed)} m/s`, spX = Math.round(F.hp.x + F.hp.w), spY = Math.round(F.hp.y - 17);
          this.lt(() => {
            c.globalAlpha = spA;
            text(c, spS, spX, spY, s.speed > 20 ? UI.venom.l : UI.textDim, 16, 'right');
            c.globalAlpha = 1;
          });
        }
        // the pockets dock under the left column's counter wells (the last cell shown), one with the header and
        // the column, not floating mid-left over the vitals' tail; their key caps sit in the gap under the cell
        const cb = F.slots[Math.max(0, Math.min(3, this.frameCells - 1))].box;
        itemX = Math.round(cb.x + 3);
        itemY = Math.round(cb.y + cb.h + (this.touch ? 8 : 22));
        stx = Math.round(F.vitals.x + F.vitals.w + 6);
        sty = Math.round(F.vb - 26);
      } else {
        // (the HUD set's frame not laid out: nothing is painted here, the pieces wait for it)
        x = 8 - slide * 200;
        y = H - 28;
        this.anchors.soul = null;
        itemX = x + 18;
        itemY = y - 30;
        stx = x + 182;
        sty = y - 2;
      }
      if (this.use3D && s.combo > 1) {
        // the kill streak sits above the consumables, crisp and quiet until it climbs
        const col = s.combo >= 25 ? '#ffffff' : s.combo >= 10 ? UI.brass.h : UI.parch.l;
        const bump = Math.round(this.streakPop * 3);
        // (under the pockets when they dock under the column, else above them)
        const sx0 = itemX, sy0 = this.anchors.frame ? itemY + 30 : itemY - 30;
        this.lt(() => {
          const w0 = pixelText(c, `x${s.combo}`, sx0, sy0 - bump, { size: 16, color: col, outline: UI.shadow });
          pixelText(c, 'STREAK', sx0 + w0 + 4, sy0, { size: 16, color: UI.textDim, outline: UI.shadow });
        });
      }
      if (s.combo > this.lastCombo) this.streakPop = 1;
      this.lastCombo = s.combo;
      this.streakPop = Math.max(0, this.streakPop - dt * 5);
      // statuses: a gilt stone cartouche well each (no round pieces in the HUD), its inset night lapis so the
      // status's own sculpted piece (inked by the item illustrator, ui/StatusArt) reads bright and large on its
      // medium pixel grid; the stack count is cut into the well's lower right corner, in the status's colour
      registerStatusArt();
      const SW = 28;
      for (const st of s.status) {
        if (st.stacks <= 0) continue;
        const info = STATUS_INFO[st.id];
        const md = KitBake.frame('stone', SW, SW, this.res, { rail: 4, gilt: true, stain: [0.2, 0.26, 0.6] });
        if (md) drawKit(c, md, stx, sty - 8);
        const bob = Math.sin(this.t * 2.1 + stx * 0.07) * 0.5;
        drawArt(c, statusKey(st.id), stx + 2, sty - 7 + bob, SW - 4, SW - 4, this.res);
        const n = String(Math.round(st.stacks));
        const nx = stx + SW - 6, ny = sty + 9;
        this.lt(() => text3d(c, n, nx, ny, { face: info.css, align: 'left', depth: 1 }));
        stx += SW + 6 + n.length * 7;
      }
      // the pockets: a gilt stone well each, the item's own illustration in it (ui/ItemArt)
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
        const md = KitBake.frame('stone', PS, PS, this.res, { rail: 4, gilt: true, dark: true });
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
      if (s.rank !== this.lastRank) {
        this.rankPop = 1;
        this.lastRank = s.rank;
      }
      this.rankPop = Math.max(0, this.rankPop - dt * 2.5);
      const F = this.anchors.frame;
      if (this.use3D && F) {
        // THE WINGED HEADER (ui/HudSet3D): the rank cut into the rank block's lapis panel, the running bounty on the
        // onyx bar (the molten inlay under it climbs to the next rank). The old tin star and tally stand down.
        const bt = Math.round(s.bountyTotal ?? 0);
        this.outlawBase.star = { x: F.rank.x, y: F.rank.y, rank: s.rank };
        this.outlawBase.tally = { x: F.bounty.x, y: F.bounty.y, amount: bt, frac: Math.max(0, Math.min(1, s.bountyFrac || 0)) };
        this.outlawBase.frameLive = true;
        if (bt > this.bountyShown + 0.5) this.bountyPop = 1;
        this.bountyShown = bt;
        this.bountyPop = Math.max(0, this.bountyPop - dt * 3);
        const rk = F.rank, bo = F.bounty;
        // (the bounty is not gold: no '$' on it, and its name on the bar where there is room, so the purse's
        // ingot cell stays the only gold on screen)
        const rs = String(s.rank), bs = bt.toLocaleString('en-US');
        const named = bo.w - pixelTextWidth(bs, 16) - 10 > pixelTextWidth('BOUNTY', 16);
        const rp = this.rankPop;
        if (this.frameUp) this.lt(() => {
          rollText(c, 'hud:rank', rs, rk.x + rk.w / 2, rk.y + rk.h / 2 - 10, rk, { color: rp > 0.3 ? '#ffffff' : TYPE_COL.gilt, hot: '#ffffff', outline: css(PAL.ink), align: 'center' }, dt);
          if (named) text3d(c, 'BOUNTY', bo.x + 5, bo.y - 3, { ...TYPE.note, align: 'left' });
          rollText(c, 'hud:bounty', bs, bo.x + bo.w - 2, bo.y - 3, { x: bo.x, y: bo.y, w: bo.w, h: bo.h }, { color: TYPE_COL.goldHi, hot: '#ffffff', outline: css(PAL.ink), align: 'right' }, dt);
        });
      }
      // gold purse
      this.goldShown += (s.gold - this.goldShown) * Math.min(1, dt * 8);
      if (Math.abs(s.gold - this.goldShown) < 0.5) this.goldShown = s.gold;
      this.goldPop = Math.max(0, this.goldPop - dt * 4);
      if (this.use3D && F) {
        // the column's first slot: the purse (its well holds three sculpted gold deben ingots, HudSet3D); the
        // count rolls over in the slot's onyx strip
        const sl = F.slots[0];
        const gs = String(Math.round(s.gold));
        const gp = this.goldPop;
        if (this.frameUp) this.lt(() => rollText(c, 'hud:gold', gs, sl.strip.x + sl.strip.w / 2, sl.y - 9, sl.strip, { color: gp > 0.2 ? '#fff3d6' : TYPE_COL.gilt, hot: '#ffffff', outline: css(PAL.ink), align: 'center' }, dt));
      }
    }

    // ---------------------------------------------------------- wave sign / boss banner (top center)
    // (the top-right pylon and its hanging wells: the mission notes hang below them)
    this.cornerBottom = FL && this.framePylon ? Math.round(FL.wells[0].y + FL.wells[0].s * 1.14) : 0;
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
      // the soul hourglass stands in the top-right pylon's niche (the day plaque's banner still takes the top
      // centre for its two seconds, then its figures sit cut into the pylon)
      if (glass && FL) {
        glass.k = FL.niche.h / glass.h;
        glass.x = Math.round(FL.niche.x);
        glass.y = Math.round(FL.niche.y);
        glass.visible = true;
      } else if (glass) {
        glass.x = cx;
        glass.y = Math.round(py + 14 * k + 8 * k + (glass.h / 2) * k) - drop;
        glass.k = k;
        glass.visible = true;
      }
      this.topClear = FL ? 0 : glass ? glass.y + Math.round((glass.h / 2) * k) : Math.round(py + 44 * k);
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
      } else if (!glass && s.zone.toUpperCase() !== s.waveLabel.toUpperCase()) this.tl(c, s.zone, cx, Math.round(py + 15 * k + (tl < 900 ? 14 : 3) * k) + 4 - drop, 'rgba(240,220,180,0.85)', 16, 'center');
    } else if (s.boss) {
      // the boss's own themed bar (ui/BossBar): segments that crack, phase gems, hit jolts
      // it keeps clear of the bounty rail top left (its right end: ui/OutlawHud's tally), or drops under it
      // (the rail's real right end, its cap: the bar takes all the room the rail leaves it)
      // (it takes all the room between the winged header top left and the pylon top right)
      const lc = (FL ? FL.head.x + FL.head.w : 6 + 163 * k) + 8, rc = FL && this.framePylon ? FL.pylon.x - 8 : W - lc;
      const room = 2 * Math.min(cx - lc, rc - cx), below = Math.round(19 + 15 * k) - slide * 60;
      // the live 3D bar (ui/BossBar3D, drawn by the 3D layer); the painted one while its pieces load
      const live = this.use3D ? bossBarLayout(s.boss, cx, 4 - slide * 60, W, k, room, below, FL && this.framePylon ? rc : undefined) : null;
      this.anchors.boss = live;
      // a keep-out for the world's skill-callout tags (enemies/Enemies): they fade rather than slide under the bar
      if (live?.x0 !== undefined && live.x1 !== undefined) UiLayout.zone('bossbar', [{ x: live.x0 * this.scale, y: live.top * this.scale, w: (live.x1 - live.x0) * this.scale, h: (live.bottom - live.top) * this.scale }]);
      if (live) this.bossBottom = live.bottom;
      else this.bossBottom = this.bossBar.paint(c, dt, s.boss, cx, 4 - slide * 60, W, this.res, room, below);
      const glass = this.slots.get('hourglass');
      if (glass && FL) {
        glass.k = FL.niche.h / glass.h;
        glass.x = Math.round(FL.niche.x);
        glass.y = Math.round(FL.niche.y);
        glass.visible = true;
      } else if (glass) {
        // (under the bar's centre)
        glass.x = live?.cx ?? cx;
        glass.y = Math.round(this.bossBottom + 6 + (glass.h / 2) * k);
        glass.k = k;
        glass.visible = true;
      }
      this.topClear = glass && !FL ? glass.y + Math.round((glass.h / 2) * k) : this.bossBottom;
    }
    for (const sl of this.slots.values())
      if (sl.id !== 'hourglass') {
        // other reservations stack under the left column's slots (the last one shown)
        const b = FL?.slots[Math.max(0, Math.min(3, this.frameCells - 1))].box;
        sl.x = Math.round((b ? b.x : 8) + sl.w / 2);
        sl.y = Math.round((b ? b.y + b.h + 6 : 6 + 60 * k) + sl.h / 2);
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
        // (markers that land on each other are pushed apart on screen: each owns its pin and its digits)
        const placed: { x: number; y: number }[] = [];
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
          for (let pass = 0; pass < 4; pass++) {
            const hit = placed.find((q) => Math.abs(q.x - mx) < 46 && Math.abs(q.y - my) < 44);
            if (!hit) break;
            // slide along the edge it sits on, else step down past the other pin and its digits
            if (edge && (mx <= L + 1 || mx >= R - 1)) my = my > H / 2 ? hit.y - 44 : hit.y + 44;
            else if (edge && my <= T + 1) mx = hit.x + (mx < W / 2 ? -46 : 46);
            else my = hit.y + 44;
          }
          placed.push({ x: mx, y: my });
          // over the action the pin shrinks back and keeps its distance to itself
          // (and where it would cross the notes' column on the right it shrinks back too, its digits gone)
          const nc = this.noteCol;
          const overNotes = !!nc && mx + 34 > nc.left && my - 30 < nc.bottom;
          const calm = (!edge && this.inAction(mx, my)) || overNotes;
          ar.markers.push({ x: mx, y: my, kind: t.kind, edge, ang, calm });
          if (hw && !calm) {
            const dm = `${Math.round(d)} m`, tx = mx - (edge ? Math.cos(ang) * 8 : 0), ty = my + (edge ? 19 : 17);
            this.lt(() => text3d(c, dm, tx, ty, { face: T3D.gold, align: 'center', depth: 1 }));
          }
        }
      }
      this.anchors.arsenal = ar;
    } else this.anchors.arsenal = null;
    // combat heat: shots flying, a boss up, aiming or a fresh wound
    const hot = s.hitMarker > 0 || s.killMarker > 0 || !!s.boss || s.aiming || this.hpFlash > 0;
    this.heat += ((hot ? 1 : 0) - this.heat) * Math.min(1, dt * (hot ? 6 : 0.7));
    this.anchors.paper = { right: W - 8 + slide * 220, y: Math.max(10 * k, this.cornerBottom + 6), k, compact: H < 250 || W < 520, speed: s.speed, heat: this.heat };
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
        // (the real gold coin's medium-res art, turning as it flies: never a tiny pixel sprite)
        const turn = Math.abs(Math.cos(p.t * 9));
        c.save();
        c.translate(x, y);
        c.scale(Math.max(0.18, turn), 1);
        drawArt(c, 'model:gold_coin', -6, -6, 12, 12, this.res);
        c.restore();
        if (k >= 1) {
          if (p.kind === 'coin') this.goldPop = 1;
          this.parts.splice(i, 1);
        }
        continue;
      }
      // (the old square pixel specks are gone: only the coin flights fly on this layer)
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
          giltRule(c, x - bw / 2 + kc.w + 6 + ptw, y + 7 - pop, ptw * easeOutCubic(Math.min(1, this.promptT / 0.3)), ptw, this.res);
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
      const bob = Math.sin(this.t * 3.2) * 1.5;
      // the dagger waypoint (ui/HudMarks), blade down over the spot; at the edge it turns to point the way
      const fa = !off && this.inAction(mx, my) ? 0.35 : 1;
      const ang = off ? Math.atan2(my - H / 2, mx - W / 2) - Math.PI / 2 : 0;
      drawPin(c, mx, my - 12 + (off ? 0 : bob), 26, this.res, fa, ang);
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
    // (an area title on screen goes first: the notes wait for it; a small screen takes one note at a time)
    const room = this.titleZone.length ? 0 : window.innerHeight < 480 ? 1 : 2;
    while (this.toasts.filter((x) => !x.big).length < room && this.queue.length) {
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
    if (!this.titleCardUp && this.bigQ.length && !this.plaque?.bannerUp && !this.titleZone.length) this.toasts.push({ ...this.bigQ.shift()!, t: 0 });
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
    if (FL && this.framePylon) blockers.push(FL.pylon, ...FL.wells.map((w) => ({ x: w.x, y: w.y, w: w.s, h: w.s * 1.14 })));
    // (and the boss's bar across the top)
    const bb = this.anchors.boss;
    if (bb?.x0 !== undefined && bb.x1 !== undefined) blockers.push({ x: bb.x0, y: bb.top, w: bb.x1 - bb.x0, h: bb.bottom - bb.top });
    blockers.push(...this.titleZone);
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
          drawMark(c, 'lozenge', cx - tw2 - 16, yy + 10 - bloom * 4 + Math.sin(this.t * 2.2) * 1.2, 9, this.res, Math.min(1, bloom));
          drawMark(c, 'lozenge', cx + tw2 + 16, yy + 22 + Math.sin(this.t * 2.2 + 1.6), 7, this.res, Math.min(1, bloom));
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
      const bh = 24 + subs0.length * 13;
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
      // a brass rule draws itself in under the words (clear of the letters' feet and the count), a bud at its tip, a glint running along it once
      giltRule(c, xr, ty + 20, tw * easeOutCubic(Math.min(1, Math.max(0, (tt.t - 0.08) / 0.3))), tw, this.res);
      const wink = tt.t < 0.45 ? 1 + Math.round(Math.sin(tt.t * 40) * 0.5) : 1;
      drawMark(c, 'lozenge', xr - tw - 9, ty + 7 + Math.sin(this.t * 3 + i * 1.3) * 0.8, 6 + (wink - 1) * 2, this.res);
      // the hint under it: short lines in the corner column, at most three (the whole note is kept in the ledger)
      const subs = subs0;
      subs.forEach((ln, j) => {
        // ("[H] shake the glass": a key in brackets is set as its keycap before the words; touch keeps the words)
        const km = /^\[(\w+)\]\s*/.exec(ln);
        const words = km ? ln.slice(km[0].length) : ln;
        const lw = text3d(c, words, xr - 6, ty + 23 + j * 13, { ...TYPE.note, align: 'right' });
        if (km && !this.touch) {
          const kc = inkKey(km[1], this.res);
          drawPanel(c, kc, xr - 6 - lw - 4 - kc.w, ty + 22 + j * 13);
        }
      });
      c.globalAlpha = 1;
      colL = Math.min(colL, xr - tw - 14, ...subs.map((ln) => xr - 6 - pixelTextWidth(ln, 16)));
      ty += 24 + subs.length * 13 + 4; // (the next toast's box starts clear of this one's)
      colB = ty;
    }
    this.noteCol = { left: Math.min(colL, this.use3D && this.paperBottom > 0 ? W - 214 : W), bottom: Math.max(colB, this.use3D ? this.paperBottom : 0) };
    this.outlawBase.k = k;
    this.anchors.outlaw = this.use3D ? this.outlawBase : null;
    // what the HUD set's frame reacts to this frame (ui/HudSet3D)
    this.anchors.frameSt = FL
      ? { rank: s.rank, frac: Math.max(0, Math.min(1, s.bountyFrac || 0)), bounty: Math.round(s.bountyTotal ?? 0), gold: s.gold, figs: [...this.ledgerPop], stamina: this.vit.stam, empty: this.stamEmpty, hp: this.vit.hp, hurt: this.hpFlash, day: String(s.wave), wells: this.wellFill, fade: 1, cells: this.frameCells, pylon: this.framePylon }
      : null;
    // what this layer covers this frame, for the other layers and the overlap check (ui/UiLayout, css px)
    if (this.visible && slide < 0.98) {
      if (dpl) dpl.rects().forEach((r, i) => placed.push({ id: 'plaque' + i, g: 'plaque', x: r.x * S, y: r.y * S, w: r.w * S, h: r.h * S }));
      if (FL)
        for (const [id, r] of [['head', FL.head], ['column', FL.column], ['vitals', FL.vitals], ['pylon', FL.pylon]] as const) {
          if (id === 'pylon' && !this.framePylon) continue;
          // (the column's box shrinks to the cells shown)
          const rr = id === 'column' ? { ...r, h: FL.slots[Math.max(0, Math.min(3, this.frameCells - 1))].box.y + FL.slots[0].box.h - r.y } : r;
          placed.push({ id, g: 'frame', x: rr.x * S, y: rr.y * S, w: rr.w * S, h: rr.h * S });
        }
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

/** the engine's cinematic letterbox is down (or on its way down) */
function letterboxUp() {
  const h = (window as unknown as { __engine?: { barTop?: HTMLElement } }).__engine?.barTop?.style.height;
  return !!h && parseFloat(h) > 0.5;
}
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
