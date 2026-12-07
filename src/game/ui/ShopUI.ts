// The turtle-house shop's UI as stylized 2D pixel art (the HUD kit: PixelUI's
// authored frames, HudSprites' hard-pixel Alagard), on its own canvas over the
// shop scene, on the HUD's pixel grid:
//  • PRICE TAGS: a parchment tag on a string under every ware on the stall (it
//    follows the ware's lip on screen and swings when the ware lands or is
//    lifted): the price, a red DEAL tag when it is the day's deal, red figures
//    when you are short, SOLD once bought (the tag flips over). The tags are
//    laid out every frame so that no two ever overlap, at any screen size: a
//    step's tags spread sideways round their pins (staggering into a second
//    line when a step will not fit across the screen), and a lower step's tag
//    that would run into one above it hangs on a longer string below it.
//  • THE WARE CARD: beside the lifted ware, a parchment card: the name, what it
//    does, what it means for you (green: a gain, red: a snag) and the price.
//  • THE PORCH CHOICES: a short parchment list of what you can say (2 or 3),
//    keycaps for the number keys; hover / tap lights a row.
//  • THE HINT STRIP: at the foot of the frame, the purse and the keys (keycaps),
//    with the restock line under it; touch wording on a touch screen.
// Shop.ts sets the state each frame; this layer only draws and hit-tests.
import * as THREE from 'three';
import type { Input } from '../../engine/Input';
import { nine, SWAP_LIT } from './PixelUI';
import { HUD_ART as ART } from './HudArt';
import { pixelText, pixelTextWidth } from './HudSprites';
import { sprite } from './PixelUI';
import { wareIcon, COIN_ICON } from './ShopIcons';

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
interface Reveal { id: string; name: string; at: THREE.Vector3; t: number; on: boolean; end: number; wait: number; off: [number, number] }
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

const capCache = new Map<string, HTMLCanvasElement>();
/** a bone keycap sized to its label (the HUD's authored key frame, hard-pixel Alagard) */
function cap(label: string) {
  let cv = capCache.get(label);
  if (cv) return cv;
  const tw = Math.ceil(pixelTextWidth(label, 16));
  const w = tw + 10, h = 16;
  cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  c.drawImage(nine(ART.nine_key, w, h, 5), 0, 0);
  pixelText(c, label, w / 2, -1, { size: 16, color: '#3a200e', align: 'center' });
  capCache.set(label, cv);
  return cv;
}

export interface CardState {
  /** the ware's screen point (css px) */
  x: number;
  y: number;
  name: string;
  desc: string;
  note: { text: string; good?: boolean; bad?: boolean } | null;
  price: string;
  dear: boolean;
  /** the ware's id (its pixel-art icon, ShopIcons) */
  id?: string;
}
export interface HintState {
  gold?: number;
  extra?: string;
  keys: [string, string][];
  foot?: string;
}

const INK = '#3a1c0a', RED = '#8a2016', GREEN = '#2e6a18', SOFT = '#6a4a28';
const _p = new THREE.Vector3();

export class ShopUI {
  private cv = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private s = 2;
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
  /** a sound when the pointer lands on a new row */
  onHover: (() => void) | null = null;
  /** the purse (null: not shown); Shop keeps it current the whole visit */
  gold: number | null = null;
  private goldShown = 0;
  private goldBump = 0;
  /** wares just out of the basket: icon pops over them with their name, sparkles turning round */
  private reveals: Reveal[] = [];

  constructor(parent: HTMLElement, private input: Input, private camera: THREE.Camera) {
    this.c = this.cv.getContext('2d')!;
    this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:7;image-rendering:pixelated';
    parent.appendChild(this.cv);
  }

  tag() {
    const t = new PixelTag();
    this.tags.push(t);
    return t;
  }

  private resize() {
    this.s = window.innerWidth > 1800 ? 3 : 2;
    const w = Math.ceil(window.innerWidth / this.s), h = Math.ceil(window.innerHeight / this.s);
    if (w === this.w && h === this.h) return;
    this.w = this.cv.width = w;
    this.h = this.cv.height = h;
    this.c.imageSmoothingEnabled = false;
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
    c.clearRect(0, 0, this.w, this.h);
    this.tags = this.tags.filter((t) => !t.dead);
    this.layTags();
    // every string behind every card: a lower step's long string passes behind the tags above it
    for (const t of this.tags) this.drawString(t);
    for (const t of this.tags) this.drawTag(t);
    this.drawReveals(dt);
    this.drawCard(dt);
    this.drawPurse(dt);
    this.drawTalk(dt);
    this.drawHint();
  }

  // ---------------------------------------------------------------- tags
  /**
   * Lay the shown tags out so that no two overlap. Pins at about the same height are one row (a step of
   * the stall). A row's tags spread sideways as little as they must round their pins: overlapping tags
   * merge into a cluster centred on its pins, kept on screen; a row wider than the screen staggers into
   * lines a tag apart. Rows are placed top-down, and a tag that would run into one already placed hangs
   * below it on a longer string (sticky by a pixel or two, so a swaying camera does not make it flicker).
   */
  private layTags() {
    const H = 17, GAP = 2, EDGE = 2;
    const shown: PixelTag[] = [];
    for (const t of this.tags) {
      t.lay = null;
      if (t.shown < 0.03) continue;
      const p = this.screen(t.anchor);
      if (!p) continue;
      const label = tagLabel(t.text);
      const W = Math.ceil(pixelTextWidth(label, 16)) + 14;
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
    const placed: TagLay[] = hb ? [{ px: 0, py: 0, x: hb.x0, y: hb.y0, W: hb.PW + 3, H: hb.PH + 3, label: '' }] : [];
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

  /** the string from the brass pin down to the tag's hole */
  private drawString(t: PixelTag) {
    const L = t.lay;
    if (!L) return;
    const c = this.c;
    c.globalAlpha = Math.min(1, t.shown * 1.4);
    c.fillStyle = '#2a1a0c';
    const ex = L.x + L.W / 2, dx = ex - L.px, dy = L.y + 1 - L.py;
    const steps = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let i = 0; i <= steps; i++) c.fillRect(Math.round(L.px + (dx * i) / steps), Math.round(L.py + (dy * i) / steps), 1, 1);
    c.fillStyle = '#b88426';
    c.fillRect(Math.round(L.px) - 1, Math.round(L.py) - 1, 2, 2);
    c.globalAlpha = 1;
  }

  private drawTag(t: PixelTag) {
    const L = t.lay;
    if (!L) return;
    const c = this.c, T = t.text;
    const { x, y, W, H, label } = L;
    c.globalAlpha = Math.min(1, t.shown * 1.4);
    const sq = t.squash;
    const card = nine(ART.nine_parch, W, H, 8);
    const dw = Math.max(2, Math.round(W * sq));
    c.drawImage(card, x + Math.round((W - dw) / 2), y, dw, H);
    if (sq > 0.6) {
      const col = T.sold || T.deal || T.dear ? RED : INK;
      pixelText(c, label, x + W / 2, y + 1, { size: 16, color: col, align: 'center', lip: '#f6e8c4' });
      // a coin mark: the figure is gold
      if (!T.sold) {
        c.fillStyle = '#b88426';
        c.fillRect(x + W - 5, y + 6, 2, 2);
      }
    }
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the ware card
  private wrap(s: string, max: number) {
    const out: string[] = [];
    let line = '';
    for (const w of s.split(' ')) {
      const tryS = line ? line + ' ' + w : w;
      if (pixelTextWidth(tryS, 16) > max && line) {
        out.push(line);
        line = w;
      } else line = tryS;
    }
    if (line) out.push(line);
    return out;
  }
  private drawCard(dt: number) {
    const want = this.card ? 1 : 0;
    if (this.card) this.cardWas = this.card;
    this.cardK += (want - this.cardK) * Math.min(1, dt * 10);
    const C = this.cardWas;
    if (!C || this.cardK < 0.03) return;
    const c = this.c;
    const maxW = 150;
    const lines: [string, string][] = [[C.name, RED]];
    for (const l of this.wrap(C.desc, maxW)) lines.push([l, INK]);
    if (C.note) for (const l of this.wrap(C.note.text, maxW)) lines.push([l, C.note.good ? GREEN : C.note.bad ? RED : SOFT]);
    lines.push([C.price, C.dear ? RED : '#7a5214']);
    const ic = C.id ? wareIcon(C.id) : null;
    const IW = ic ? 22 : 0;
    const W = Math.min(maxW, Math.max(...lines.map(([l]) => pixelTextWidth(l, 16)))) + 18 + IW;
    const H = Math.max(lines.length * 12 + 12, ic ? 28 : 0);
    const px = C.x / this.s, py = C.y / this.s;
    // on the open side of the ware, kept on screen
    let x = px > this.w * 0.55 ? px - 24 - W : px + 24;
    x = Math.max(4, Math.min(this.w - W - 4, x));
    let y = Math.round(py - H * 0.6);
    y = Math.max(28, Math.min(this.h - H - 44, y));
    const k = this.cardK;
    const slide = Math.round((1 - k) * 10);
    c.globalAlpha = this.card ? 1 : Math.min(1, k * 1.3);
    // a hard pixel shadow, the parchment, the type
    c.fillStyle = 'rgba(26,14,6,0.45)';
    c.fillRect(Math.round(x) + 3, y + 3 + slide, W, H);
    c.drawImage(nine(ART.nine_parch, W, H, 8), Math.round(x), y + slide);
    if (ic) {
      // the product icon in a little inked frame
      c.fillStyle = '#e6d2a4';
      c.fillRect(Math.round(x) + 5, y + 5 + slide, 18, 18);
      c.fillStyle = '#6a4a28';
      c.fillRect(Math.round(x) + 5, y + 22 + slide, 18, 1);
      c.fillRect(Math.round(x) + 22, y + 5 + slide, 1, 18);
      c.drawImage(sprite(ic.def, ic.swap, ic.key), Math.round(x) + 6, y + 6 + slide);
    }
    lines.forEach(([l, col], i) => pixelText(c, l, Math.round(x) + 9 + IW, y + 5 + slide + i * 12, { size: 16, color: col, lip: i === 0 ? '#f6e8c4' : null }));
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the reveal and the purse
  /** a ware is out of the basket (Shop calls it as each one lands, one by one) */
  reveal(id: string, name: string, at: THREE.Vector3) {
    this.reveals.push({ id, name, at: at.clone(), t: 0, on: false, end: 1.8, wait: 0, off: [0, 0] });
  }
  private drawReveals(dt: number) {
    const c = this.c;
    this.reveals = this.reveals.filter((r) => r.t < r.end + 0.6 && r.wait < 4);
    // wares that land close together (a small screen) would print their names over each other. A reveal keeps its
    // offset while that stays clear of the ones before it, else takes the first free spot (up, or to a side). A new one
    // that finds none waits its turn, and the older ones in its way are hurried into their fade (after 0.7 s on show),
    // so two never print over each other at any size.
    const placed: { r: Reveal; b: RBox }[] = [];
    const boxes: RBox[] = [];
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
      const ic = wareIcon(r.id);
      const t = r.t;
      // a pop with one soft overshoot, a slow rise, then up and away
      const pop = t < 0.18 ? (t / 0.18) * 1.25 : t < 0.36 ? 1.25 - ((t - 0.18) / 0.18) * 0.25 : 1;
      const out = Math.max(0, (t - r.end) / 0.6);
      const sc = Math.max(1, Math.round(2 * pop));
      const b = this.revealBox(Math.round(p.x) + r.off[0], rise(t) + r.off[1], BW, BH);
      const x = Math.round(b.x + BW / 2), y = b.y + 20;
      boxes.push(b);
      placed.push({ r, b });
      c.globalAlpha = Math.min(1, t * 6) * (1 - out);
      // the sparkles: eight brass pixels turning in, then out
      const rad = 22 - Math.min(1, t / 0.5) * 8 + out * 10;
      for (let i = 0; i < 8; i++) {
        const a = t * 2.6 + (i / 8) * Math.PI * 2;
        const sx = Math.round(x + Math.cos(a) * rad), sy = Math.round(y + Math.sin(a) * rad * 0.75);
        c.fillStyle = i % 2 ? '#fff0a6' : '#e2b24a';
        c.fillRect(sx, sy, 1, 1);
        if (i % 2 === 0) {
          c.fillStyle = 'rgba(226,178,74,0.55)';
          c.fillRect(sx - 1, sy, 1, 1);
          c.fillRect(sx + 1, sy, 1, 1);
          c.fillRect(sx, sy - 1, 1, 1);
          c.fillRect(sx, sy + 1, 1, 1);
        }
      }
      if (ic) {
        const cv = sprite(ic.def, ic.swap, ic.key);
        const w = cv.width * sc, h = cv.height * sc;
        c.fillStyle = 'rgba(26,14,6,0.35)';
        c.fillRect(x - w / 2 + 2, y - h / 2 + 2, w, h * 0.15);
        c.drawImage(cv, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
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
  private drawPurse(dt: number) {
    const on = this.gold !== null;
    this.goldShown += ((on ? 1 : 0) - this.goldShown) * Math.min(1, dt * 8);
    if (this.goldShown < 0.03) return;
    const g = this.gold ?? 0;
    if (on && (this as unknown as { lastGold?: number }).lastGold !== g) {
      if ((this as unknown as { lastGold?: number }).lastGold !== undefined) this.goldBump = 1;
      (this as unknown as { lastGold?: number }).lastGold = g;
    }
    this.goldBump = Math.max(0, this.goldBump - dt * 3);
    const c = this.c;
    const label = String(g);
    const tw = Math.ceil(pixelTextWidth(label, 16));
    const W = tw + 34, H = 20;
    const x = Math.round(8 - (1 - this.goldShown) * (W + 10)), y = 8;
    c.fillStyle = 'rgba(26,14,6,0.45)';
    c.fillRect(x + 3, y + 3, W, H);
    c.drawImage(nine(ART.nine_parch, W, H, 8), x, y);
    const bob = Math.round(-this.goldBump * 3);
    c.drawImage(sprite(COIN_ICON), x + 7, y + 5 + bob);
    pixelText(c, label, x + 21, y + 1, { size: 16, color: '#7a5214', lip: '#f6e8c4' });
    pixelText(c, 'PURSE', x + W / 2, y + H + 1, { size: 16, color: '#fff3d6', align: 'center', outline: '#2a1408' });
  }

  // ---------------------------------------------------------------- the porch choices
  private drawTalk(dt: number) {
    const on = !!this.talk;
    this.talkK += ((on ? 1 : 0) - this.talkK) * Math.min(1, dt * 9);
    this.rows = [];
    const T = this.talk;
    if (!T || this.talkK < 0.03) {
      this.talkHover = -1;
      return;
    }
    const c = this.c;
    const rowH = 20;
    const tw = Math.max(...T.opts.map((o) => pixelTextWidth(o, 16)));
    const W = Math.round(tw + 44), H = T.opts.length * rowH + 14;
    const x = Math.round(Math.max(8, this.w * 0.08) - (1 - this.talkK) * 40), y = Math.round(this.h * 0.5 - H / 2);
    c.globalAlpha = Math.min(1, this.talkK * 1.3);
    c.fillStyle = 'rgba(26,14,6,0.45)';
    c.fillRect(x + 3, y + 3, W, H);
    c.drawImage(nine(ART.nine_parch, W, H, 8), x, y);
    const mx = this.input.mouseX / this.s, my = this.input.mouseY / this.s;
    let hov = -1;
    T.opts.forEach((o, i) => {
      const ry = y + 7 + i * rowH;
      const r = { x: x + 4, y: ry, w: W - 8, h: rowH - 2 };
      this.rows.push(r);
      const over = mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h;
      if (over) hov = i;
      if (over) c.drawImage(nine(ART.nine_parch, r.w, r.h, 8, SWAP_LIT), r.x, r.y);
      if (!this.input.touchDevice) c.drawImage(cap(String(i + 1)), x + 7, ry + 1);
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
    const parts: { cap?: HTMLCanvasElement; text: string; col: string }[] = [];
    if (H0.gold !== undefined && this.gold === null) parts.push({ text: `${H0.gold} gold`, col: '#7a5214' });
    if (H0.extra) parts.push({ text: H0.extra, col: GREEN });
    for (const [k, l] of H0.keys) parts.push({ cap: cap(k), text: l, col: INK });
    const gap = 10;
    const widths = parts.map((p) => (p.cap ? p.cap.width + 3 : 0) + pixelTextWidth(p.text, 16));
    const W = Math.round(widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + 22);
    // a narrow screen keeps the foot's first clause (or drops it) rather than running it off both edges
    let foot = H0.foot;
    if (foot && pixelTextWidth(foot, 16) + 22 > this.w - 4) foot = foot.split('  ·  ')[0];
    if (foot && pixelTextWidth(foot, 16) + 22 > this.w - 4) foot = undefined;
    const footW = foot ? pixelTextWidth(foot, 16) + 22 : 0;
    const PW = Math.max(W, footW), PH = foot ? 34 : 21;
    // in the letterbox's lower bar, clear of the shop
    const bar = this.h * 0.11;
    const x0 = Math.round(this.w / 2 - PW / 2), y0 = Math.round(this.h - Math.max(bar, PH + 4) / 2 - PH / 2);
    return { H0, foot, parts, gap, W, PW, PH, x0, y0 };
  }
  private drawHint() {
    const B = this.hintBox();
    if (!B) return;
    const { foot, parts, gap, W, PW, PH, x0, y0 } = B;
    const c = this.c;
    c.fillStyle = 'rgba(26,14,6,0.45)';
    c.fillRect(x0 + 3, y0 + 3, PW, PH);
    c.drawImage(nine(ART.nine_parch, PW, PH, 8), x0, y0);
    let x = Math.round(this.w / 2 - W / 2) + 11;
    parts.forEach((p, i) => {
      if (p.cap) {
        c.drawImage(p.cap, x, y0 + 3);
        x += p.cap.width + 3;
      }
      pixelText(c, p.text, x, y0 + 3, { size: 16, color: p.col, lip: '#f6e8c4' });
      x += pixelTextWidth(p.text, 16) + (i < parts.length - 1 ? gap : 0);
    });
    if (foot) pixelText(c, foot, this.w / 2, y0 + 18, { size: 16, color: SOFT, align: 'center' });
  }

  dispose() {
    this.cv.remove();
  }
}
