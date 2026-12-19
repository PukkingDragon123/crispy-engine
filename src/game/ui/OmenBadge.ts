// OMEN BADGE: the ride's omen and the road it rides today stay on the HUD as two small inked pictures
// in the two square wells hanging under the top-right pylon (ui/HudSet3D; beside the purse without it):
// - the omen is a mini tarot: a parchment card with a ruled border whose window holds the omen card's own
//   picture (the vignette the player picked, CardStudio's photo) cropped to its motif and laid on the UI
//   pixel grid by ItemArt.pixelize; with no photo at hand (a daily or a forced omen) the window shows the
//   trump's sculpted emblem (ItemArt 'arcanaSym');
// - the road is its thing on the sand (the model at the fork), photographed and inked (ItemArt 'bare') on a
//   tooled leather token (in the pylon's second well when the HUD set is up).
// A new one drops in with a bounce and its name beside it, once and small, for a moment; the name never
// lands on the day plaque or any other panel (ui/UiLayout): right of the pictures, else under them, else
// not at all. When an omen pays out (Justice, Judgement) its card hops.
// HOLD O: the peek. While O is held a small parchment slip under the pictures prints each one's name with
// its upside (green sign) and its price (red sign); the first rides show a little O keycap by the new name.
// Paused, the Dust Gazette prints the same.
import type { Hud, HudPainter } from './Hud';
import { drawArt, pixelK, pixelize, registerArtKind } from './ItemArt';
import { arcanaArt, arcanaSymArt } from './bazaar/BazaarModels';
import { pixelText, pixelTextWidth } from './HudSprites';
import { drawPanel, inkKey, panel } from './InkPanel';
import { KitBake, drawKit } from './kit/KitBake';
import { text3dReveal } from './Text3D';
import { UiLayout, hitRect, type LRect, type URect } from './UiLayout';
import { omenById } from '../run/Omens';
import { routeById, type RouteId } from '../run/Routes';
import { Hints } from '../meta/Save';
import { DayPlaque } from './DayPlaque';
import { PAL, css } from './kit/Palette';

/** the mini tarot (HUD px at uiK 1): the card, and the square window inset in it */
// (the kit tarot's own proportions: 0.62 wide to 1 tall)
const CARD_W = 30, CARD_H = 48, WIN = 24, WIN_IN = 3;
/** the road's plated prop */
const PROP = 36;
const GAP = 4;
/** how long a new picture's name stays beside it (s) */
const NAME_LIFE = 2.6;
/** how long a name may wait for room before it lets go (s) */
const HOLD_MAX = 6;
/** the peek key */
const PEEK = 'KeyO';

const INK = '#2a170c';
const GREEN = '#2c6a12';
const RED = css(PAL.redInk);

export interface BadgeState {
  omen: string | null;
  route: RouteId | null;
  /** the omen card's developed picture (its window shows the motif) */
  photo?: HTMLCanvasElement | null;
}

interface PeekInput {
  enabled: boolean;
  touchDevice?: boolean;
  isDown(code: string): boolean;
}

interface Slot {
  key: string;
  kind: 'omen' | 'route';
  id: string;
  pop: number;
  /** seconds since it landed (its name shows beside it for NAME_LIFE) */
  age: number;
  /** the name's ink on the HUD */
  ink: string;
  name: string;
  /** the peek's rows: [sign, words] */
  rows: [string, string][];
  /** where its name landed (0 beside the pictures, 1 under them) */
  spot?: number;
  /** how long its name has waited for room (s) */
  held?: number;
  /** its name was drawn last frame (its clock runs only then) */
  shown?: boolean;
}

export class OmenBadge implements HudPainter {
  private slots: Slot[] = [];
  private t = 0;
  private peekA = 0;
  /** the pictures' opacity (they step back under a title card) */
  private under = 1;
  /** the O keycap rides beside the new name on the first few rides */
  private teach: boolean | null = null;
  /** the motif crops of the omen photo, per grid size */
  private crops = new Map<number, HTMLCanvasElement>();
  private cropOf: HTMLCanvasElement | null = null;

  constructor(private hud: Hud, private state: () => BadgeState, private input?: PeekInput) {
    registerArtKind('arcana', arcanaArt);
    registerArtKind('arcanaSym', arcanaSymArt);
    hud.painters.push(this);
  }

  /** an omen paid out: its card hops */
  ping() {
    const s = this.slots.find((q) => q.kind === 'omen');
    if (s) s.pop = Math.max(s.pop, 0.7);
  }

  /** what to show this frame (a slot keeps its pop and age across frames while its key holds) */
  private sync(st: BadgeState) {
    const want: Omit<Slot, 'pop' | 'age'>[] = [];
    const o = omenById(st.omen);
    if (o && !o.none) want.push({ key: 'omen:' + o.id, kind: 'omen', id: o.id, ink: '#ffe08a', name: `${o.num}  ${o.name}`, rows: [['+', o.tag[0]], ['-', o.tag[1]]] });
    const r = routeById(st.route);
    if (r) want.push({ key: 'route:' + r.id, kind: 'route', id: r.prop, ink: r.accent, name: r.title, rows: [['+', r.tag], ['-', r.cost]] });
    if (want.length === this.slots.length && want.every((w, i) => w.key === this.slots[i].key)) return;
    this.slots = want.map((w) => {
      const had = this.slots.find((q) => q.key === w.key);
      return { ...w, pop: had ? had.pop : 1, age: had ? had.age : 0 };
    });
    if (this.teach === null && this.slots.length) this.teach = !this.input?.touchDevice && Hints.visit('omenPeek', 3);
  }

  /** a picture in one of the pylon's hanging wells (S x S at x, y, HUD px) */
  private drawWell(c: CanvasRenderingContext2D, s: Slot, photo: HTMLCanvasElement | null | undefined, x: number, y: number, S: number) {
    const hud = this.hud;
    if (s.kind === 'route') return void drawArt(c, 'bare:' + s.id, x, y, S, S, hud.res);
    const P = pixelK();
    const G = Math.round((S * hud.res) / P);
    if (photo && G >= 6) {
      const cv = this.motif(photo, G);
      const D = (G * P) / hud.res;
      const sm = c.imageSmoothingEnabled;
      c.imageSmoothingEnabled = false;
      c.drawImage(cv, Math.round((x + (S - D) / 2) * hud.res) / hud.res, Math.round((y + (S - D) / 2) * hud.res) / hud.res, D, D);
      c.imageSmoothingEnabled = sm;
    } else drawArt(c, 'arcanaSym:' + s.id, x, y, S, S, hud.res);
  }

  /** the omen photo's motif on the pixel grid, G x G (a centred square a little above the middle) */
  private motif(photo: HTMLCanvasElement, G: number) {
    if (this.cropOf !== photo) {
      this.crops.clear();
      this.cropOf = photo;
    }
    let cv = this.crops.get(G);
    if (!cv) {
      const s = Math.min(photo.width, photo.height) * 0.74;
      cv = pixelize(photo, (photo.width - s) / 2, (photo.height - s) * 0.42, s, s, G);
      this.crops.set(G, cv);
    }
    return cv;
  }

  /** the mini tarot at (x, y), HUD px */
  private drawCard(c: CanvasRenderingContext2D, s: Slot, photo: HTMLCanvasElement | null | undefined, x: number, y: number, k: number) {
    const hud = this.hud;
    const cw = Math.round(CARD_W * k), ch = Math.round(CARD_H * k), win = Math.round(WIN * k), wi = Math.round(WIN_IN * k);
    // the kit's carved tarot frame (a bake of the Blender kit) over a dark window; the painted card until it loads
    const kp = KitBake.tarot(cw, ch, hud.res);
    let wx = x + Math.round((cw - win) / 2), wy = y + wi;
    if (kp) {
      const I = kp.inner;
      wy = y + Math.round(I.y + (I.h - win) * 0.3);
      c.fillStyle = '#20140c';
      c.fillRect(x + I.x, y + I.y, I.w, I.h);
    } else {
      drawPanel(c, panel('parch', cw, ch, hud.res, { seed: 21, r: 2 }), x, y);
      // the window: a sunk slot, the motif on the grid inside it
      drawPanel(c, panel('slot', win, win, hud.res, { seed: 5, flat: true }), wx, wy);
    }
    const P = pixelK();
    const G = Math.round(((win - 2) * hud.res) / P);
    if (photo && G >= 6) {
      const cv = this.motif(photo, G);
      const S = (G * P) / hud.res;
      const sm = c.imageSmoothingEnabled;
      c.imageSmoothingEnabled = false;
      c.drawImage(cv, Math.round((wx + (win - S) / 2) * hud.res) / hud.res, Math.round((wy + (win - S) / 2) * hud.res) / hud.res, S, S);
      c.imageSmoothingEnabled = sm;
    } else drawArt(c, 'arcanaSym:' + s.id, wx + 1, wy + 1, win - 2, win - 2, hud.res);
    if (kp) return void drawKit(c, kp, x, y);
    // the trump's numeral on the card's foot (inked, small)
    const num = s.name.split(' ')[0];
    pixelText(c, num, x + cw / 2, wy + win + Math.round(1 * k), { size: 8, color: INK, align: 'center' });
  }

  paint(c: CanvasRenderingContext2D, dt: number) {
    this.t += dt;
    const st = this.state();
    this.sync(st);
    const hud = this.hud;
    const A = hud.anchors;
    if (!hud.visible || A.slide > 0.98 || !this.slots.length) {
      UiLayout.clear('badge');
      return;
    }
    const k = Math.min(1.25, Math.max(0.8, hud.uiK || 1));
    const S = hud.scale;
    const F = A.frame;
    if (F && !hud.frameUp) {
      UiLayout.clear('badge');
      return;
    }
    hud.wellFill = [this.slots.some((q) => q.kind === 'omen'), this.slots.some((q) => q.kind === 'route')];
    const boxes: (URect & { s: Slot })[] = [];
    let x0: number, y0: number, right: number, bottom: number;
    if (F) {
      // in the pylon's hanging wells: the omen in the first, the road in the second
      for (const s of this.slots) {
        const w = F.wells[s.kind === 'omen' ? 0 : 1];
        const kk = w.s / 30;
        boxes.push({ x: w.x + 5 * kk, y: w.y + 9 * kk, w: 20 * kk, h: 20 * kk, s });
      }
      x0 = Math.min(...boxes.map((b) => b.x));
      y0 = Math.min(...boxes.map((b) => b.y));
      right = Math.max(...boxes.map((b) => b.x + b.w));
      bottom = Math.max(...boxes.map((b) => b.y + b.h));
    } else {
      // (no HUD set: beside the purse's row, hanging from just under the bounty board)
      x0 = Math.round(10 - A.slide * 160);
      y0 = Math.round(60 * k);
      let x = x0;
      for (const s of this.slots) {
        const w = Math.round((s.kind === 'omen' ? CARD_W : PROP) * k), h = Math.round((s.kind === 'omen' ? CARD_H : PROP) * k);
        boxes.push({ x, y: y0, w, h, s });
        x += w + Math.round(GAP * k);
      }
      right = x - Math.round(GAP * k);
      bottom = Math.max(...boxes.map((b) => b.y + b.h));
    }
    // a title card passing over the top steps them back, so it reads
    this.under += ((hud.titleCardUp ? 0.3 : 1) - this.under) * Math.min(1, dt * 8);
    c.globalAlpha = this.under;
    boxes.forEach((b, i) => {
      const s = b.s;
      s.pop = Math.max(0, s.pop - dt * 1.8);
      // (a name with no room waits, its clock held, for up to a few seconds: a title card or the plaque's banner passes)
      if (s.shown || s.age >= NAME_LIFE || (s.held = (s.held ?? 0) + dt) > HOLD_MAX) s.age += dt;
      s.shown = false;
      const bounce = Math.round(-Math.sin(s.pop * Math.PI) * 6 * Math.min(1, s.pop * 3));
      const bob = Math.round(Math.sin(this.t * 1.6 + i * 1.9) * 0.6);
      if (F) this.drawWell(c, s, st.photo, b.x, b.y + bounce, b.w);
      else if (s.kind === 'omen') this.drawCard(c, s, st.photo, b.x, b.y + bounce + bob, k);
      else {
        // the road's thing on a tooled leather token, so pale bone and stone read
        // (the kit's roped medallion, its enamel well under the thing)
        const md = KitBake.medal('medallion', Math.min(b.w, b.h), hud.res);
        if (md) drawKit(c, md, b.x, b.y + bounce + bob);
        else drawPanel(c, panel('leather', b.w, b.h, hud.res, { seed: 9, r: 5 }), b.x, b.y + bounce + bob);
        const ins = Math.round((md ? 4 : 2) * k);
        drawArt(c, 'bare:' + s.id, b.x + ins, b.y + bounce + bob + ins, b.w - ins * 2, b.h - ins * 2, hud.res);
      }
    });
    c.globalAlpha = 1;
    const mine: LRect[] = [{ id: 'pictures', x: x0 * S, y: y0 * S, w: (right - x0) * S, h: (bottom - y0) * S }];
    // what the words keep off: the day plaque, a panel being read, anything solid on another layer (HUD px)
    const blockers = UiLayout.others('badge')
      .filter((r) => r.modal || !r.soft)
      .map((r) => ({ x: r.x / S, y: r.y / S, w: r.w / S, h: r.h / S }));
    // the day plaque as it stands this frame (it paints before this; the layout's copy is a frame old while it moves)
    const plaque = hud.painters.find((p): p is DayPlaque => p instanceof DayPlaque);
    if (plaque) blockers.push(...plaque.rects());
    const clear = (r: URect) => r.x >= 2 && r.y >= 2 && r.x + r.w <= c.canvas.width / hud.res - 2 && !blockers.some((b) => hitRect(r, b, 6));
    // a new one's name, once, small (the newest only): beside the pictures, else under them, else not at all
    const fresh = this.slots.filter((s) => s.age < NAME_LIFE + (this.teach ? 1.5 : 0)).pop();
    if (fresh && this.peekA < 0.5) {
      const label = fresh.name.toUpperCase();
      const key = this.teach ? inkKey('O', hud.res) : null;
      const tw = Math.round(pixelTextWidth(label, 16)) + (key ? key.w + 8 : 0);
      const spots: URect[] = F
        ? [
            { x: x0 - 8 - tw, y: y0 + 1, w: tw, h: 18 },
            { x: right - tw, y: bottom + 8, w: tw, h: 18 },
          ]
        : [
            { x: right + 6, y: y0 + Math.round((CARD_H * k) / 2) - 9, w: tw, h: 18 },
            { x: x0, y: bottom + 3, w: tw, h: 18 },
          ];
      // (it keeps the spot it landed in while that stays clear: no hopping as the plaque moves)
      const at = fresh.spot !== undefined && clear(spots[fresh.spot]) ? spots[fresh.spot] : spots.find(clear);
      fresh.spot = at ? spots.indexOf(at) : undefined;
      if (at) {
        const t = fresh.age, life = NAME_LIFE + (key ? 1.5 : 0);
        c.globalAlpha = Math.min(1, t / 0.25) * Math.min(1, (life - t) / 0.5);
        text3dReveal(c, label, at.x, at.y + 1, { face: fresh.ink, depth: 1, shadow: 0.35 }, t / 0.5);
        if (key) {
          const kx = at.x + tw - key.w;
          drawPanel(c, key, kx, at.y + 1);
        }
        c.globalAlpha = 1;
        fresh.shown = true;
        mine.push({ id: 'name', x: at.x * S, y: at.y * S, w: at.w * S, h: at.h * S });
      }
    }
    // HOLD O: the details on a parchment slip under the pictures
    const held = !!this.input && this.input.enabled && this.input.isDown(PEEK);
    this.peekA += ((held ? 1 : 0) - this.peekA) * Math.min(1, dt * 14);
    if (this.peekA > 0.02) {
      const rows: { text: string; sign?: string; col: string; head?: boolean }[] = [];
      for (const s of this.slots) {
        rows.push({ text: s.name.toUpperCase(), col: INK, head: true });
        for (const [sign, words] of s.rows) if (words) rows.push({ text: words, sign, col: sign === '+' ? GREEN : RED });
      }
      const LH = 14, pad = 7;
      const signW = 10;
      const pw = Math.round(Math.max(...rows.map((r) => pixelTextWidth(r.text, 16) + (r.head ? 0 : signW + 2))) + pad * 2);
      const ph = rows.length * LH + pad * 2 - 2 + (this.slots.length - 1) * 4;
      const px = Math.max(4, Math.min(x0, c.canvas.width / hud.res - pw - 8)), py = bottom + (F ? 10 : 4) + Math.round((1 - this.peekA) * -4);
      c.globalAlpha = this.peekA;
      const fr = KitBake.frame('wood', pw + 8, ph + 8, hud.res, { rail: 4 });
      if (fr) drawKit(c, fr, px - 4, py - 4);
      else drawPanel(c, panel('parch', pw, ph, hud.res, { seed: 33, r: 2 }), px, py);
      let y = py + pad - 1;
      rows.forEach((r, i) => {
        if (r.head && i > 0) y += 4;
        if (r.head) pixelText(c, r.text, px + pad, y, { size: 16, color: INK, lip: '#f6e8c4' });
        else {
          pixelText(c, r.sign!, px + pad + 1, y, { size: 16, color: r.col, lip: '#f6e8c4' });
          pixelText(c, r.text, px + pad + signW + 2, y, { size: 16, color: INK, lip: '#f6e8c4' });
        }
        y += LH;
      });
      c.globalAlpha = 1;
      mine.push({ id: 'peek', x: px * S, y: py * S, w: pw * S, h: ph * S, modal: true });
    }
    UiLayout.set('badge', mine);
  }

  dispose() {
    UiLayout.clear('badge');
    const i = this.hud.painters.indexOf(this);
    if (i >= 0) this.hud.painters.splice(i, 1);
  }
}
