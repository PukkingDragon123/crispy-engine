// The turtle-house shop's UI, painted (ui/InkPanel's inked parchment, bone key caps and
// wells, ui/ItemArt's inked illustrations of the real ware models, HudSprites' Alagard),
// on its own canvas over the shop scene: laid out on the HUD's grid, painted at screen
// resolution so every frame and picture stays crisp at any size:
//  • PRICE TAGS: a parchment tag on a string under every ware on the stall (it
//    follows the ware's lip on screen and swings when the ware lands or is
//    lifted): the price, a red DEAL tag when it is the day's deal, red figures
//    when you are short, SOLD once bought (the tag flips over). The tags are
//    laid out every frame so that no two ever overlap, at any screen size: a
//    step's tags spread sideways round their pins (staggering into a second
//    line when a step will not fit across the screen), and a lower step's tag
//    that would run into one above it hangs on a longer string below it.
//  • THE WARE CARD: beside the lifted ware, a parchment card: the ware's picture,
//    its name, one short line on what it does and the price (a coin and a figure).
//    It docks on whichever side of the ware keeps it clear of the purse, the hint
//    strip and the porch choices; tags and reveals under it fade back while it is up.
//  • THE PORCH CHOICES: a short parchment list of what you can say (2 or 3),
//    keycaps for the number keys; hover / tap lights a row.
//  • THE HINT STRIP: at the foot of the frame, the purse and the keys (keycaps),
//    with the restock line under it; touch wording on a touch screen.
// Shop.ts sets the state each frame; this layer only draws and hit-tests. Nothing it
// draws overlaps: every panel is laid out against the others (and against the other
// layers, ui/UiLayout) before anything is painted.
import * as THREE from 'three';
import type { Input } from '../../engine/Input';
import { pixelText, pixelTextWidth } from './HudSprites';
import { drawPanel, glint, inkKey, panel, uiK, uiScale } from './InkPanel';
import { KitBake, drawKit } from './kit/KitBake';
import { PAL, css } from './kit/Palette';
import { UiLayout, hitRect, overlapArea, type LRect } from './UiLayout';
import { drawArt, wareKey } from './ItemArt';

export interface TagText {
  price: number;
  short: string;
  was?: number | null;
  deal?: boolean;
  sold?: boolean;
  dear?: boolean;
}

/** where the layout put a tag this frame (HUD px): its pin, its card, its label */
/** a ware's reveal: on (it found a free spot and is showing), end (when its fade starts), wait (time spent queued) */
interface Reveal { id: string; model?: string; name: string; at: THREE.Vector3; t: number; on: boolean; end: number; wait: number; off: [number, number] }
interface RBox { x: number; y: number; W: number; H: number }
interface TagLay {
  px: number;
  py: number;
  x: number;
  y: number;
  W: number;
  H: number;
  label: string;
}
const revealHit = (a: RBox, b: RBox) => a.x < b.x + b.W + 2 && b.x < a.x + a.W + 2 && a.y < b.y + b.H && b.y < a.y + a.H;
const tagLabel = (T: TagText) => (T.sold ? 'SOLD' : T.deal ? `DEAL ${T.price}` : `${T.price}`);

/** one price tag: pinned to a world point (the stall's lip under its ware) */
export class PixelTag {
  /** where its string is pinned (world space, Shop keeps it current) */
  readonly anchor = new THREE.Vector3();
  text: TagText = { price: 0, short: '' };
  shown = 0;
  /** 1 once its ware has landed (or it is a SOLD tag) */
  want = 0;
  private a = 0;
  private av = 0;
  private flip = 0;
  private pending: TagText | null = null;
  dead = false;
  /** 0..1 how far it has faded back under a panel (the ware card, a reveal) */
  under = 0;
  /** this frame's spot (null: not drawn) and whether the layout hung it lower last frame */
  lay: TagLay | null = null;
  dropped = false;
  set(t: TagText) {
    if (t.sold && !this.text.sold && this.shown > 0.5 && !this.pending) {
      this.pending = t;
      this.flip = 0.0001;
      return;
    }
    if (!this.pending) this.text = t;
  }
  kick(k = 1) {
    this.av += (Math.random() - 0.3) * 9 * k;
  }
  update(dt: number, want: number) {
    this.shown += (want - this.shown) * Math.min(1, dt * 7);
    this.av += (-40 * this.a - 3.2 * this.av) * dt;
    this.a += this.av * dt;
    if (this.flip > 0) {
      this.flip = Math.min(1, this.flip + dt * 2.6);
      if (this.flip >= 0.5 && this.pending) {
        this.text = this.pending;
        this.pending = null;
        this.kick(0.6);
      }
      if (this.flip >= 1) this.flip = 0;
    }
  }
  /** -1..1 swing, and the card's squash during the SOLD flip */
  get swing() {
    return this.a;
  }
  get squash() {
    return this.flip > 0 ? Math.abs(Math.cos(this.flip * Math.PI)) : 1;
  }
  dispose() {
    this.dead = true;
  }
}

const q4 = (v: number) => Math.ceil(v / 4) * 4;

export interface CardState {
  /** the ware's screen point (css px) */
  x: number;
  y: number;
  name: string;
  /** what it does (one sentence) */
  desc: string;
  /** the tag's few words, the line when the sentence is too long */
  alt?: string;
  price: number;
  dear: boolean;
  deal?: boolean;
  /** the ware's id and model key (its inked illustration, ItemArt) */
  id?: string;
  model?: string;
  /** the picture's ItemArt key when not the ware's own (an arcana card, a gun) */
  art?: string;
  /** Ozymandias pays this (selling back): the figure reads +N */
  sell?: boolean;
}
export interface HintState {
  gold?: number;
  extra?: string;
  keys: [string, string][];
  foot?: string;
}

const INK = css(PAL.sepia), RED = css(PAL.redInk), GREEN = '#2e6a18', SOFT = css(PAL.sepiaSoft);
const _p = new THREE.Vector3();

export class ShopUI {
  private cv = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private s = 2;
  /** device px per logical px */
  private K = 2;
  private w = 0;
  private h = 0;
  private t = 0;
  tags: PixelTag[] = [];
  card: CardState | null = null;
  private cardK = 0;
  private cardWas: CardState | null = null;
  /** the porch choices (null: none), which are old news (asked already) */
  talk: { opts: string[]; old: boolean[] } | null = null;
  private talkK = 0;
  /** the row under the pointer (-1: none) */
  talkHover = -1;
  private rows: { x: number; y: number; w: number; h: number }[] = [];
  hint: HintState | null = null;
  /** after the first visits (meta Hints): the strip keeps its keycaps only, each key's word shows on hover */
  terse = false;
  /** a sound when the pointer lands on a new row */
  onHover: (() => void) | null = null;
  /** the purse (null: not shown); Shop keeps it current the whole visit */
  gold: number | null = null;
  private goldShown = 0;
  private goldBump = 0;
  /** wares just out of the basket: icon pops over them with their name, sparkles turning round */
  private reveals: Reveal[] = [];
  /** this frame's layout (HUD px): the ware card, the purse, the porch choices, the reveals */
  private cardBox: RBox | null = null;
  private purseB: RBox | null = null;
  private talkB: RBox | null = null;
  private shown: { r: Reveal; b: RBox; x: number; y: number }[] = [];

  constructor(parent: HTMLElement, private input: Input, public camera: THREE.Camera) {
    this.c = this.cv.getContext('2d')!;
    this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:7';
    parent.appendChild(this.cv);
  }

  tag() {
    const t = new PixelTag();
    this.tags.push(t);
    return t;
  }

  private resize() {
    this.s = uiScale();
    const w = Math.ceil(window.innerWidth / this.s), h = Math.ceil(window.innerHeight / this.s);
    let K = uiK(this.s);
    while (K > this.s && w * h * K * K > 4.2e6) K -= 0.25;
    if (w === this.w && h === this.h && K === this.K) return;
    this.w = w;
    this.h = h;
    this.K = K;
    this.cv.width = Math.ceil(w * K);
    this.cv.height = Math.ceil(h * K);
  }

  /** world -> HUD px (null: behind the lens) */
  private screen(p: THREE.Vector3) {
    _p.copy(p).project(this.camera);
    if (_p.z > 1) return null;
    return { x: (_p.x * 0.5 + 0.5) * this.w, y: (-_p.y * 0.5 + 0.5) * this.h };
  }

  draw(dt: number) {
    this.t += dt;
    this.resize();
    const c = this.c;
    c.setTransform(this.K, 0, 0, this.K, 0, 0);
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, this.w, this.h);
    this.tags = this.tags.filter((t) => !t.dead);
    // the layout first (fixed panels, then the card docked clear of them, the tags round them, the
    // reveals in the gaps), so nothing is ever painted over anything else
    this.purseB = this.purseBox(dt);
    this.talkB = this.talkBox(dt);
    const hb = this.hintBox();
    const fixed: RBox[] = [this.purseB, this.talkB, hb ? { x: hb.x0, y: hb.y0, W: hb.PW, H: hb.PH } : null, ...this.otherLayers()].filter((b): b is RBox => !!b);
    this.layCard(dt, fixed);
    this.layTags(fixed);
    this.shown = this.layReveals(dt, [...fixed, ...(this.cardBox ? [this.cardBox] : [])]);
    // a tag under the card or a reveal fades back while that is up
    const covers = [...(this.cardBox ? [this.cardBox] : []), ...this.shown.map((s) => s.b)];
    for (const t of this.tags) {
      const L = t.lay;
      const hid = !!L && covers.some((b) => revealHit(b, { x: L.x, y: L.y - 2, W: L.W, H: L.H + 2 }));
      t.under += ((hid ? 1 : 0) - t.under) * Math.min(1, dt * 12);
    }
    // every string behind every card: a lower step's long string passes behind the tags above it
    for (const t of this.tags) this.drawString(t);
    for (const t of this.tags) this.drawTag(t);
    this.drawReveals();
    this.drawCard();
    this.drawPurse();
    this.drawTalk();
    this.drawHint();
    this.register(hb);
  }

  /** the other layers' fixed panels this layer keeps clear of (HUD px) */
  private otherLayers(): RBox[] {
    const s = this.s;
    return UiLayout.others('shop')
      .filter((r) => !r.soft)
      .map((r) => ({ x: r.x / s, y: r.y / s, W: r.w / s, H: r.h / s }));
  }

  /** what this layer covers this frame (css px), for the other layers and the overlap check */
  private register(hb: ReturnType<ShopUI['hintBox']>) {
    const s = this.s;
    const R: LRect[] = [];
    const add = (id: string, b: RBox | null, o: Partial<LRect> = {}) => b && R.push({ id, x: b.x * s, y: b.y * s, w: b.W * s, h: b.H * s, ...o });
    add('purse', this.goldShown > 0.3 ? this.purseB : null);
    add('talk', this.talkK > 0.3 ? this.talkB : null);
    if (hb) add('hint', { x: hb.x0, y: hb.y0, W: hb.PW, H: hb.PH });
    add('card', this.cardK > 0.3 ? this.cardBox : null, { modal: true });
    this.tags.forEach((t, i) => {
      const L = t.lay;
      if (L && t.shown > 0.3 && t.under < 0.5) add('tag' + i, { x: L.x, y: L.y, W: L.W, H: L.H });
    });
    this.shown.forEach((v, i) => add('reveal' + i, v.b));
    UiLayout.set('shop', R);
  }

  // ---------------------------------------------------------------- tags
  /**
   * Lay the shown tags out so that no two overlap. Pins at about the same height are one row (a step of
   * the stall). A row's tags spread sideways as little as they must round their pins: overlapping tags
   * merge into a cluster centred on its pins, kept on screen; a row wider than the screen staggers into
   * lines a tag apart. Rows are placed top-down, and a tag that would run into one already placed hangs
   * below it on a longer string (sticky by a pixel or two, so a swaying camera does not make it flicker).
   */
  private layTags(fixed: RBox[]) {
    const H = 17, GAP = 2, EDGE = 2;
    const shown: PixelTag[] = [];
    for (const t of this.tags) {
      t.lay = null;
      if (t.shown < 0.03) continue;
      const p = this.screen(t.anchor);
      if (!p) continue;
      const label = tagLabel(t.text);
      const W = Math.ceil(pixelTextWidth(label, 16)) + (t.text.sold ? 14 : 20);
      t.lay = { px: p.x, py: p.y, W, H, x: Math.round(p.x + t.swing * 3 - W / 2), y: Math.round(p.y + 6 + 3 * t.shown), label };
      shown.push(t);
    }
    shown.sort((a, b) => a.lay!.py - b.lay!.py);
    const rows: TagLay[][] = [];
    for (const t of shown) {
      const r = rows[rows.length - 1];
      if (r && t.lay!.py - r[0].py < H * 0.6) r.push(t.lay!);
      else rows.push([t.lay!]);
    }
    const right = this.w - EDGE;
    /** one line of tags left to right: as close to their pins as they can be without touching */
    const spread = (L: TagLay[]) => {
      const cl: { i: number; n: number; w: number; sum: number; x: number }[] = [];
      for (let i = 0; i < L.length; i++) {
        cl.push({ i, n: 1, w: L[i].W, sum: L[i].x, x: L[i].x });
        for (;;) {
          const B = cl[cl.length - 1];
          B.x = Math.max(EDGE, Math.min(right - B.w, B.sum / B.n));
          const A = cl[cl.length - 2];
          if (!A || A.x + A.w + GAP <= B.x) break;
          A.sum += B.sum - B.n * (A.w + GAP);
          A.n += B.n;
          A.w += GAP + B.w;
          cl.pop();
        }
      }
      for (const c of cl) {
        let x = Math.round(c.x);
        for (let k = c.i; k < c.i + c.n; k++) {
          L[k].x = x;
          x += L[k].W + GAP;
        }
      }
    };
    // the hint strip at the foot is in the way too (on a small screen it rises into the shop)
    const hb = this.hintBox();
    const placed: TagLay[] = fixed.map((b) => ({ px: 0, py: 0, x: b.x - 1, y: b.y - 1, W: b.W + 3, H: b.H + 3, label: '' }));
    void hb;
    const floor = this.h - EDGE;
    /** do two cards touch (mx: the room they must keep side by side) */
    const hit = (a: TagLay, b: TagLay, mx: number) => a.x < b.x + b.W + mx && b.x < a.x + a.W + mx && a.y < b.y + b.H + 1 && b.y < a.y + a.H + 1;
    for (const r of rows) {
      const above = placed.length;
      r.sort((a, b) => a.px - b.px);
      const total = r.reduce((w, l) => w + l.W + GAP, -GAP);
      const lines = Math.max(1, Math.ceil(total / Math.max(1, right - EDGE)));
      for (let k = 0; k < lines; k++) {
        const L = r.filter((_, i) => i % lines === k);
        for (const l of L) l.y += k * (H + GAP);
        spread(L);
      }
      for (const l of r) {
        const t = shown.find((q) => q.lay === l)!;
        const x0 = l.x, y0 = l.y;
        // a tag hung lower keeps clear of the row above by a little more before it comes back up
        const mx = t.dropped ? GAP + 3 : 1;
        const clash = () => placed.find((q, i) => hit(l, q, i < above ? mx : 1));
        /** at column x: hang lower past whatever is in the way; at the foot of the screen, climb back
         *  over it instead (never more than a couple of tags above the pin) */
        const fit = (x: number) => {
          l.x = x;
          l.y = y0;
          for (let o = clash(); o && l.y + H <= floor; o = clash()) l.y = o.y + o.H + GAP;
          if (l.y + H <= floor && !clash()) return true;
          l.y = Math.min(y0, floor - H);
          for (let o = clash(); o; o = clash()) {
            l.y = o.y - H - GAP;
            if (l.y < Math.max(EDGE, l.py - 2 * H)) return false;
          }
          return true;
        };
        // no room under the pin: try a little to either side, further each time
        let ok = fit(x0);
        for (let k = 1; !ok && k <= 40; k++) ok = fit(Math.max(EDGE, Math.min(right - l.W, x0 + Math.ceil(k / 2) * (k & 1 ? 8 : -8))));
        if (!ok) fit(x0); // a screen too small for every tag: the last resort is its own spot
        t.dropped = l.y > y0;
        placed.push(l);
      }
    }
  }

  /** the twine from the brass tack down to the tag's grommet, sagging a little as it swings */
  private drawString(t: PixelTag) {
    const L = t.lay;
    if (!L) return;
    const c = this.c;
    c.globalAlpha = Math.min(1, t.shown * 1.4) * (1 - t.under);
    if (c.globalAlpha < 0.02) return;
    const ex = L.x + L.W / 2, ey = L.y + 1.5;
    const mx = (L.px + ex) / 2 - t.swing * 2, my = (L.py + ey) / 2 + 1.2 + Math.abs(ex - L.px) * 0.06;
    c.lineCap = 'round';
    c.strokeStyle = '#2a1a0c';
    c.lineWidth = 0.85;
    c.beginPath();
    c.moveTo(L.px, L.py);
    c.quadraticCurveTo(mx, my, ex, ey);
    c.stroke();
    // the twist of the twine catching the light
    c.strokeStyle = 'rgba(214,180,122,0.55)';
    c.lineWidth = 0.35;
    c.setLineDash([0.9, 1.3]);
    c.stroke();
    c.setLineDash([]);
    // the tack
    const g = c.createRadialGradient(L.px - 0.5, L.py - 0.6, 0.2, L.px, L.py, 1.7);
    g.addColorStop(0, '#fff0b8');
    g.addColorStop(0.45, '#c8962e');
    g.addColorStop(1, '#5a3a10');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(L.px, L.py - 1.9);
    c.lineTo(L.px + 1.9, L.py);
    c.lineTo(L.px, L.py + 1.9);
    c.lineTo(L.px - 1.9, L.py);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(42,22,10,0.85)';
    c.lineWidth = 0.4;
    c.stroke();
    c.globalAlpha = 1;
  }

  private drawTag(t: PixelTag) {
    const L = t.lay;
    if (!L) return;
    const c = this.c, T = t.text;
    const { x, y, W, H, label } = L;
    const a = Math.min(1, t.shown * 1.4) * (1 - t.under);
    if (a < 0.02) return;
    const sq = t.squash;
    // the kit's torn paper slip (a Blender kit bake; the painted parchment until it loads)
    const slip = KitBake.strip('tip', W, H, this.K);
    if (slip) drawKit(c, slip, x, y, a, sq);
    else drawPanel(c, panel('parch', W, H, this.K, { seed: (W * 7 + H) % 11, r: 2.5 }), x, y, a, sq);
    c.globalAlpha = a;
    // the brass grommet the twine runs through
    const gx = x + W / 2, gy = y + 1.5;
    c.fillStyle = '#b8883a';
    const lz = (rx: number, ry: number) => {
      c.beginPath();
      c.moveTo(gx, gy - ry);
      c.lineTo(gx + rx, gy);
      c.lineTo(gx, gy + ry);
      c.lineTo(gx - rx, gy);
      c.closePath();
      c.fill();
    };
    lz(1.8 * sq, 1.5);
    c.fillStyle = '#2a160a';
    lz(0.75 * sq, 0.65);
    if (sq > 0.6) {
      const col = T.sold || T.deal || T.dear ? RED : INK;
      if (T.sold) pixelText(c, label, x + W / 2, y + 1, { size: 16, color: col, align: 'center', lip: '#f6e8c4' });
      else {
        // the figure, and a gold coin (the real coin, inked) after it
        pixelText(c, label, x + (W - 7) / 2 + 1, y + 1, { size: 16, color: col, align: 'center', lip: '#f6e8c4' });
        drawArt(c, 'model:gold_coin', x + W - 10, y + 4.5, 8, 8, this.K, a);
      }
    }
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the ware card
  /** `s` cut at a word so it fits `max` px (one line) */
  private fit(s: string, max: number) {
    if (pixelTextWidth(s, 16) <= max) return s;
    const ws = s.split(' ');
    while (ws.length > 1 && pixelTextWidth(ws.join(' '), 16) > max) ws.pop();
    return ws.join(' ').replace(/[,:;]$/, '');
  }
  /** the card's one line: the sentence if it fits, else the part after its colon, else the tag's few words */
  private cardLine(C: CardState, max: number) {
    const ok = (t: string) => !!t && pixelTextWidth(t, 16) <= max;
    const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
    if (ok(C.desc)) return cap(C.desc);
    const after = C.desc.includes(': ') ? C.desc.slice(C.desc.lastIndexOf(': ') + 2) : '';
    if (ok(after)) return cap(after);
    if (C.alt && ok(C.alt)) return cap(C.alt);
    return this.fit(C.desc, max);
  }
  private cardText(C: CardState) {
    const name = this.fit(C.name, 170), line = this.cardLine(C, 170), price = (C.sell ? '+' : '') + String(C.price);
    const tw = Math.max(pixelTextWidth(name, 16), pixelTextWidth(line, 16), pixelTextWidth(price, 16) + 14);
    const ic = C.art ?? (C.id ? wareKey(C.id, C.model) : null);
    const IW = ic ? 36 : 0;
    return { name, line, price, ic, IW, W: q4(tw + 18 + IW), H: 48 };
  }
  /** dock the card beside the lifted ware on whichever side keeps it clear of the fixed panels */
  private layCard(dt: number, fixed: RBox[]) {
    const want = this.card ? 1 : 0;
    if (this.card) this.cardWas = this.card;
    this.cardK += (want - this.cardK) * Math.min(1, dt * 10);
    const C = this.cardWas;
    this.cardBox = null;
    if (!C || this.cardK < 0.03) return;
    const { W, H } = this.cardText(C);
    const px = C.x / this.s, py = C.y / this.s;
    const clampB = (x: number, y: number): RBox => ({ x: Math.round(Math.max(4, Math.min(this.w - W - 4, x))), y: Math.round(Math.max(4, Math.min(this.h - H - 4, y))), W, H });
    const right = clampB(px + 24, py - H * 0.6), left = clampB(px - 24 - W, py - H * 0.6);
    const cands = [px > this.w * 0.55 ? left : right, px > this.w * 0.55 ? right : left, clampB(px - W / 2, py - H - 34), clampB(px - W / 2, py + 30)];
    let best = cands[0], bs = Infinity;
    for (const [i, b] of cands.entries()) {
      const g = { x: b.x - 3, y: b.y - 3, w: b.W + 6, h: b.H + 6 };
      const sc = fixed.reduce((a, f) => a + overlapArea(g, { x: f.x, y: f.y, w: f.W, h: f.H }), 0) * 10 + i;
      if (sc < bs) {
        bs = sc;
        best = b;
      }
    }
    // keep the spot while it stays clear (a swaying camera must not make it hop)
    const prev = this.cardPrev;
    if (prev && prev.W === W && prev.H === H && Math.hypot(prev.x - best.x, prev.y - best.y) < 3) best = prev;
    this.cardPrev = best;
    this.cardBox = best;
  }
  private cardPrev: RBox | null = null;
  private drawCard() {
    const C = this.cardWas, B = this.cardBox;
    if (!C || !B) return;
    const c = this.c;
    const { name, line, price, ic, IW, W, H } = this.cardText(C);
    const k = this.cardK;
    const x = B.x, y = B.y + (1 - k) * 10;
    const a = this.card ? 1 : Math.min(1, k * 1.3);
    // the parchment (its own soft shadow), the ware's picture in a well, the name, one line, the price
    const fr = KitBake.frame('wood', W, H, this.K, { rail: 4 });
    if (fr) drawKit(c, fr, x, y, a);
    else drawPanel(c, panel('parch', W, H, this.K, { seed: 3 }), x, y, a);
    c.globalAlpha = a;
    if (ic) {
      const md = KitBake.medal('medallion', 32, this.K);
      if (md) drawKit(c, md, x + 4, y + 8, a);
      else drawPanel(c, panel('slot', 30, 30, this.K, { seed: 9, flat: true }), x + 5, y + 9);
      drawArt(c, ic, x + 4, y + 8 + Math.sin(this.t * 2) * 0.5, 32, 32, this.K, a);
    }
    const tx = x + 9 + IW;
    pixelText(c, name, tx, y + 4, { size: 16, color: RED, lip: '#f6e8c4' });
    pixelText(c, line, tx, y + 17, { size: 16, color: INK });
    drawArt(c, 'model:gold_coin', tx - 1, y + 33, 11, 11, this.K, a);
    pixelText(c, price, tx + 12, y + 30, { size: 16, color: C.sell ? GREEN : C.dear ? RED : C.deal ? GREEN : '#7a5214', lip: '#f6e8c4' });
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the reveal and the purse
  /** a ware is out of the basket (Shop calls it as each one lands, one by one) */
  reveal(id: string, name: string, at: THREE.Vector3, model?: string) {
    this.reveals.push({ id, model, name, at: at.clone(), t: 0, on: false, end: 1.8, wait: 0, off: [0, 0] });
  }
  /** place the reveals: each keeps clear of the fixed panels, the card and the reveals before it */
  private layReveals(dt: number, fixed: RBox[]) {
    this.reveals = this.reveals.filter((r) => r.t < r.end + 0.6 && r.wait < 4);
    // wares that land close together (a small screen) would print their names over each other. A reveal keeps its
    // offset while that stays clear of the ones before it, else takes the first free spot (up, or to a side). A new one
    // that finds none waits its turn, and the older ones in its way are hurried into their fade (after 0.7 s on show),
    // so two never print over each other at any size.
    const placed: { r: Reveal; b: RBox; x: number; y: number }[] = [];
    const boxes: RBox[] = [...fixed];
    for (const r of this.reveals) {
      const p = this.screen(r.at);
      if (r.on) r.t += dt;
      if (!p) {
        if (!r.on) r.wait += dt;
        continue;
      }
      const BW = Math.max(36, Math.ceil(pixelTextWidth(r.name, 16)) + 4), BH = 50;
      const rise = (t: number) => Math.round(p.y - 30 - t * 6 - Math.max(0, (t - r.end) / 0.6) * 18);
      const spot = this.revealSpot(Math.round(p.x), rise(r.t), BW, BH, boxes, r.off);
      if (!spot) {
        if (!r.on) {
          r.wait += dt;
          const mine = this.revealBox(Math.round(p.x) + r.off[0], rise(0), BW, BH);
          for (const o of placed) if (o.r.t > 0.7 && revealHit(o.b, mine)) o.r.end = Math.min(o.r.end, o.r.t);
          continue;
        }
        r.end = Math.min(r.end, r.t); // the shot drifted it into a crowd: it bows out
      } else r.off = spot;
      r.on = true;
      const b = this.revealBox(Math.round(p.x) + r.off[0], rise(r.t) + r.off[1], BW, BH);
      boxes.push(b);
      placed.push({ r, b, x: Math.round(b.x + BW / 2), y: b.y + 20 });
    }
    return placed;
  }
  private drawReveals() {
    const c = this.c;
    for (const { r, x, y } of this.shown) {
      const ic = wareKey(r.id, r.model);
      const t = r.t;
      // a pop with one soft overshoot, a slow rise, then up and away
      const pop = t < 0.18 ? (t / 0.18) * 1.25 : t < 0.36 ? 1.25 - ((t - 0.18) / 0.18) * 0.25 : 1;
      const out = Math.max(0, (t - r.end) / 0.6);
      c.globalAlpha = Math.min(1, t * 6) * (1 - out);
      // the sparkles: eight brass glints turning in, then out, twinkling
      const rad = 22 - Math.min(1, t / 0.5) * 8 + out * 10;
      const ga = c.globalAlpha;
      for (let i = 0; i < 8; i++) {
        const an = t * 2.6 + (i / 8) * Math.PI * 2;
        const sx = x + Math.cos(an) * rad, sy = y + Math.sin(an) * rad * 0.75;
        const tw = 0.55 + 0.45 * Math.sin(t * 9 + i * 2.1);
        c.globalAlpha = ga * tw;
        glint(c, sx, sy, i % 2 ? 1.6 : 2.6, i % 2 ? '#fff0a6' : '#e8b850');
      }
      c.globalAlpha = ga;
      if (ic) {
        const S = 30 * pop;
        drawArt(c, ic, x - S / 2, y - S / 2, S, S, this.K, ga);
      }
      if (t > 0.25) {
        c.globalAlpha *= Math.min(1, (t - 0.25) * 5);
        pixelText(c, r.name, x, y + 18, { size: 16, color: INK, align: 'center', lip: '#f6e8c4' });
      }
      c.globalAlpha = 1;
    }
  }
  /** a reveal's box (icon, sparkles and name) centred on x, its icon at y, kept on screen sideways */
  private revealBox(x: number, y: number, W: number, H: number): RBox {
    return { x: Math.round(Math.max(2, Math.min(this.w - W - 2, x - W / 2))), y: y - 20, W, H };
  }
  /** the kept offset if it is still clear, else the first offset (up, then to either side) whose box clears every
   *  reveal already placed this frame; null when there is none */
  private revealSpot(x: number, y: number, W: number, H: number, boxes: RBox[], keep: [number, number]): [number, number] | null {
    const clear = (dx: number, dy: number) => {
      const m = this.revealBox(x + dx, y + dy, W, H);
      return m.y >= 2 && boxes.every((b) => !revealHit(b, m));
    };
    if (clear(keep[0], keep[1])) return keep;
    for (const dy of [0, -18, -36])
      for (const dx of [0, -Math.round(W * 0.6), Math.round(W * 0.6), -Math.round(W * 1.05), Math.round(W * 1.05)]) if (clear(dx, dy)) return [dx, dy];
    return null;
  }
  private purseBox(dt: number): RBox | null {
    const on = this.gold !== null;
    this.goldShown += ((on ? 1 : 0) - this.goldShown) * Math.min(1, dt * 8);
    if (this.goldShown < 0.03) return null;
    const g = this.gold ?? 0;
    if (on && this.lastGold !== g) {
      if (this.lastGold !== undefined) this.goldBump = 1;
      this.lastGold = g;
    }
    this.goldBump = Math.max(0, this.goldBump - dt * 3);
    const W = q4(Math.ceil(pixelTextWidth(String(g), 16)) + 36);
    // (the PURSE label hangs under the panel: the box takes it in)
    return { x: 8 - (1 - this.goldShown) * (W + 10), y: 8, W, H: 37 };
  }
  private lastGold: number | undefined;
  private drawPurse() {
    const B = this.purseB;
    if (!B) return;
    const c = this.c;
    const label = String(this.gold ?? this.lastGold ?? 0);
    const { x, y, W } = B, H = 20;
    // the kit's walnut plaque and reeded coin rim (Blender kit bakes; the painted parchment until they load)
    const pl = KitBake.strip('plq', W + 14, H, this.K);
    const rim = pl && KitBake.medal('coin', 22, this.K);
    if (pl) drawKit(c, pl, x - 4, y);
    else drawPanel(c, panel('parch', W, H, this.K, { seed: 4 }), x, y);
    if (rim) drawKit(c, rim, x + 2, y - 1);
    const bob = -this.goldBump * 3;
    const S = 16 + this.goldBump * 3;
    drawArt(c, 'model:gold_coin', x + 13 - S / 2, y + 10 - S / 2 + bob, S, S, this.K);
    pixelText(c, label, x + 25, y + 1, pl ? { size: 16, color: '#ffe6a0', outline: '#1e0e06' } : { size: 16, color: '#7a5214', lip: '#f6e8c4' });
    pixelText(c, 'PURSE', x + W / 2, y + H + 1, { size: 16, color: '#fff3d6', align: 'center', outline: '#2a1408' });
  }

  // ---------------------------------------------------------------- the porch choices
  private talkBox(dt: number): RBox | null {
    const on = !!this.talk;
    this.talkK += ((on ? 1 : 0) - this.talkK) * Math.min(1, dt * 9);
    const T = this.talk;
    if (!T || this.talkK < 0.03) return null;
    const tw = Math.max(...T.opts.map((o) => pixelTextWidth(o, 16)));
    const W = Math.round(tw + 44), H = T.opts.length * 20 + 14;
    return { x: Math.round(Math.max(8, this.w * 0.08) - (1 - this.talkK) * 40), y: Math.round(this.h * 0.5 - H / 2), W, H };
  }
  private drawTalk() {
    this.rows = [];
    const T = this.talk, B = this.talkB;
    if (!T || !B) {
      this.talkHover = -1;
      return;
    }
    const c = this.c;
    const rowH = 20;
    const { x, y, W, H } = B;
    c.globalAlpha = Math.min(1, this.talkK * 1.3);
    const fr = KitBake.frame('wood', q4(W), H, this.K, { rail: 4 });
    if (fr) drawKit(c, fr, x, y);
    else drawPanel(c, panel('parch', q4(W), H, this.K, { seed: 6 }), x, y);
    const mx = this.input.mouseX / this.s, my = this.input.mouseY / this.s;
    let hov = -1;
    T.opts.forEach((o, i) => {
      const ry = y + 7 + i * rowH;
      const r = { x: x + 4, y: ry, w: W - 8, h: rowH - 2 };
      this.rows.push(r);
      const over = mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h;
      if (over) hov = i;
      if (over) {
        // the hovered line: the kit's pinned paper slip laid over the sheet
        const sl = KitBake.strip('tip', q4(r.w), r.h, this.K);
        if (sl) drawKit(c, sl, r.x, r.y);
        else drawPanel(c, panel('linen', r.w, r.h, this.K, { seed: 7 + i, lit: true, flat: true }), r.x, r.y);
      }
      if (!this.input.touchDevice) drawPanel(c, inkKey(String(i + 1), this.K, over), x + 7, ry + 1);
      pixelText(c, o, x + (this.input.touchDevice ? 12 : 30), ry + 1, { size: 16, color: T.old[i] ? SOFT : over ? RED : INK, lip: '#f6e8c4' });
    });
    if (hov !== this.talkHover && hov >= 0) this.onHover?.();
    this.talkHover = hov;
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the hint strip
  /** the hint strip's parchment panel and what goes on it (null: no hint) */
  private hintBox() {
    const H0 = this.hint;
    if (!H0) return null;
    const parts: { cap?: ReturnType<typeof inkKey>; text: string; col: string }[] = [];
    if (H0.gold !== undefined && this.gold === null) parts.push({ text: `${H0.gold} gold`, col: '#7a5214' });
    if (H0.extra) parts.push({ text: H0.extra, col: GREEN });
    for (const [k, l] of H0.keys) parts.push({ cap: inkKey(k, this.K), text: this.terse ? '' : l, col: INK });
    const gap = 10;
    const widths = parts.map((p) => (p.cap ? p.cap.w + 3 : 0) + pixelTextWidth(p.text, 16));
    const W = Math.round(widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + 22);
    // a narrow screen keeps the foot's first clause (or drops it) rather than running it off both edges
    let foot = this.terse ? undefined : H0.foot;
    if (foot && pixelTextWidth(foot, 16) + 22 > this.w - 4) foot = foot.split('  ·  ')[0];
    if (foot && pixelTextWidth(foot, 16) + 22 > this.w - 4) foot = undefined;
    const footW = foot ? pixelTextWidth(foot, 16) + 22 : 0;
    const PW = q4(Math.max(W, footW)), PH = foot ? 34 : 21;
    // in the letterbox's lower bar, clear of the shop
    const bar = this.h * 0.11;
    const x0 = Math.round(this.w / 2 - PW / 2), y0 = Math.round(this.h - Math.max(bar, PH + 4) / 2 - PH / 2);
    return { H0, foot, parts, gap, W, PW, PH, x0, y0 };
  }
  /** the hint strip's keys this frame (HUD px): which key of `hint.keys` each covers */
  private keyRects: { i: number; x: number; y: number; w: number; h: number }[] = [];
  /** the hint key under a screen point (css px), -1: none (a click or tap on a keycap presses it) */
  hintAt(cx: number, cy: number) {
    const x = cx / this.s, y = cy / this.s;
    for (const r of this.keyRects) if (x >= r.x - 2 && x < r.x + r.w + 2 && y >= r.y - 3 && y < r.y + r.h + 3) return r.i;
    return -1;
  }
  private drawHint() {
    this.keyRects = [];
    const B = this.hintBox();
    if (!B) return;
    const { foot, parts, gap, W, PW, PH, x0, y0 } = B;
    const c = this.c;
    const slip = KitBake.strip('tip', PW + 24, PH, this.K);
    if (slip) drawKit(c, slip, x0 - 12, y0);
    else drawPanel(c, panel('parch', PW, PH, this.K, { seed: 8 }), x0, y0);
    let x = Math.round(this.w / 2 - W / 2) + 11;
    const mx = this.input.mouseX / this.s, my = this.input.mouseY / this.s;
    let ki = 0;
    let tip: { s: string; x: number } | null = null;
    parts.forEach((p, i) => {
      if (p.cap) {
        const kw = p.cap.w + 3 + pixelTextWidth(p.text, 16);
        const over = !this.input.touchDevice && mx >= x - 2 && mx < x + kw + 2 && my >= y0 && my < y0 + 21;
        if (over && this.terse) tip = { s: B.H0.keys[ki][1], x: x + p.cap.w / 2 };
        const cap = over ? inkKey(B.H0.keys[ki][0], this.K, true) : p.cap;
        this.keyRects.push({ i: ki++, x, y: y0 + 2, w: kw, h: 17 });
        drawPanel(c, cap, x, y0 + 2.5);
        x += p.cap.w + 3;
      }
      pixelText(c, p.text, x, y0 + 3, { size: 16, color: p.col, lip: '#f6e8c4' });
      x += pixelTextWidth(p.text, 16) + (i < parts.length - 1 ? gap : 0);
    });
    if (foot) pixelText(c, foot, this.w / 2, y0 + 18, { size: 16, color: SOFT, align: 'center' });
    // terse: the hovered key's word on a little slip over its cap
    const tp = tip as { s: string; x: number } | null;
    if (tp && tp.s) {
      const tw = q4(pixelTextWidth(tp.s, 16) + 12);
      const tx = Math.round(Math.max(4, Math.min(this.w - tw - 4, tp.x - tw / 2)));
      const tsl = KitBake.strip('tip', tw + 12, 19, this.K, { tack: true });
      if (tsl) drawKit(c, tsl, tx - 6, y0 - 22);
      else drawPanel(c, panel('parch', tw, 19, this.K, { seed: 12 }), tx, y0 - 22);
      pixelText(c, tp.s, tx + tw / 2, y0 - 20, { size: 16, color: INK, align: 'center', lip: '#f6e8c4' });
    }
  }

  dispose() {
    this.cv.remove();
  }
}
