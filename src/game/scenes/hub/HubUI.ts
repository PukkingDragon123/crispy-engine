// The hideout's screen furniture, all of it the Blender UI kit photographed (ui/kit/KitBake): the bank on a
// walnut plaque with a reeded gold coin, the station's name in gilt on a walnut plaque that swings in from the
// top with a torn parchment slip of what you can do there pinned under it, the neighbours' names on carved plank
// signposts (their arrow ends pointing off-screen; hover lights them, a use knocks them), the use plate (the
// kit's carved key cap and a plank with the verb), the controls strap (the walnut plaque, carved key caps), the
// hover tag (a torn slip) and the banked-gold ribbon. Bakes are drawn 1:1 at device resolution; figures that
// change (the bank's count) are Alagard set over them. Clicks are tested against the drawn rects (hit()), so
// taps on touch screens work the same way.
import { UI, FONT } from '../../ui/PixelUI';
import { KitBake, drawKit, type KitPanel } from '../../ui/kit/KitBake';
import { touchScreen } from '../../../engine/Input';
import { drawArt } from '../../ui/ItemArt';

type Rect = { x: number; y: number; w: number; h: number };
export type UIHit = 'l' | 'r' | 'prompt' | null;

export interface HubUIState {
  /** the whole layer steps aside (the Codex, a panel) */
  hidden: boolean;
  /** the bank plaque is up */
  bank: boolean;
  /** the station you are settled at (null while the camera swings or a station owns the screen) */
  station: { id: string; title: string; sub: string; can: string[] } | null;
  /** the neighbours' names on the signposts (null: no carousel right now) */
  arrows: { left: string; right: string } | null;
  /** the use plate */
  prompt: { key: string; verb: string } | null;
  /** the controls strap ("A / D: look around   ·   E: use") */
  hint: string;
  /** after the first visits (meta Hints): no notice under the sign, the strap keeps its keycaps alone */
  terse?: boolean;
  /** the hover tag at the mouse */
  tip: { text: string; x: number; y: number } | null;
}

/** what you can do at each station, in a few words (the notice under its sign) */
export const STATION_CAN: Record<string, string[]> = {
  ride: ['Ride out into the dunes', 'Your board, guns and kit ride with you'],
  bench: ['Browse the gun rack', 'Swap the parts on your guns', 'Pick the long gun for your sling'],
  garage: ['Pick the board you ride', 'Every board you own is in the rack'],
  wardrobe: ['Try on hats, jackets and shades', 'Buy new looks with your bank'],
  range: ['Shoot bottles off the fence', 'Beat your best score'],
  trophies: ['Hear the tale of each bounty paid', 'An empty nail for every one left'],
  book: ['Your moves and cards', 'The codex of all you have met'],
  gramophone: ['Put on a record', 'Squeeze the rubber duck'],
  cards: ['Play Twenty-One with Mama', 'Bet your gold, if you dare'],
  hearth: ['Warm your bones by the fire', 'Hear what Mama has to say'],
  bounty: ['Read the long ride ahead', 'Bounties, the route and the notes'],
};

// ======================================================================= the layer
export class HubUI {
  readonly canvas = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  /** css px per UI pixel */
  private S = 2;
  private t = 0;
  private bank = { gold: 0, runs: 0, best: 0, kills: 0 };
  private goldShown = -1;
  private bankK = 0;
  private sign = { k: 0, id: '', data: null as HubUIState['station'] };
  private arrowK = 0;
  private arrowHot = { l: 0, r: 0 };
  private kicks = { l: 0, r: 0 };
  private promptK = 0;
  private promptHot = 0;
  private hintK = 0;
  private hintText = '';
  private terse = false;
  private tipK = 0;
  private tipLast: HubUIState['tip'] = null;
  private toasts: { text: string; t: number }[] = [];
  private rects: { l: Rect | null; r: Rect | null; prompt: Rect | null } = { l: null, r: null, prompt: null };
  private onResize = () => this.resize();

  constructor(parent: HTMLElement) {
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:7;image-rendering:pixelated';
    parent.appendChild(this.canvas);
    this.c = this.canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', this.onResize);
  }
  private resize() {
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.S = this.W > 1800 ? 3 : 2;
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
  }
  setBank(b: { gold: number; runs: number; best: number; kills: number }) {
    this.bank = { ...b };
    if (this.goldShown < 0) this.goldShown = b.gold;
  }
  toast(s: string) {
    this.toasts.push({ text: s, t: 0 });
    if (this.toasts.length > 3) this.toasts.shift();
  }
  /** an arrow was used (it jumps) */
  kick(dir: number) {
    if (dir < 0) this.kicks.l = 1;
    else this.kicks.r = 1;
  }
  /** what a screen point (css px) is over */
  hit(x: number, y: number): UIHit {
    const inR = (r: Rect | null) => !!r && x >= r.x - 6 && x <= r.x + r.w + 6 && y >= r.y - 6 && y <= r.y + r.h + 6;
    if (this.arrowK > 0.5 && inR(this.rects.l)) return 'l';
    if (this.arrowK > 0.5 && inR(this.rects.r)) return 'r';
    if (this.promptK > 0.5 && inR(this.rects.prompt)) return 'prompt';
    return null;
  }

  frame(rdt: number, s: HubUIState, hover: UIHit = null) {
    this.t += rdt;
    const c = this.c;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.W, this.H);
    c.imageSmoothingEnabled = false;
    const k = (v: number, want: boolean, up = 6, down = 9) => v + ((want ? 1 : 0) - v) * (1 - Math.exp(-rdt * (want ? up : down)));
    const vis = !s.hidden;
    this.bankK = k(this.bankK, vis && s.bank, 3);
    // the station's sign drops in on its chains when you settle; it swaps by lifting out first
    const sid = s.station?.id ?? '';
    if (sid !== this.sign.id) {
      if (this.sign.k < 0.05 || !this.sign.id) {
        this.sign.id = sid;
        this.sign.data = s.station;
      }
      this.sign.k = k(this.sign.k, false, 6, 10);
    } else {
      this.sign.data = s.station ?? this.sign.data;
      this.sign.k = k(this.sign.k, vis && !!s.station, 3.2, 10);
    }
    this.arrowK = k(this.arrowK, vis && !!s.arrows, 4, 10);
    this.arrowHot.l = k(this.arrowHot.l, hover === 'l', 12, 8);
    this.arrowHot.r = k(this.arrowHot.r, hover === 'r', 12, 8);
    this.kicks.l = Math.max(0, this.kicks.l - rdt * 3);
    this.kicks.r = Math.max(0, this.kicks.r - rdt * 3);
    this.promptK = k(this.promptK, vis && !!s.prompt, 5, 12);
    this.promptHot = k(this.promptHot, hover === 'prompt', 12, 8);
    this.terse = !!s.terse;
    if (s.hint && s.hint !== this.hintText) {
      if (this.hintK < 0.05 || !this.hintText) this.hintText = s.hint;
      this.hintK = k(this.hintK, false, 6, 14);
    } else this.hintK = k(this.hintK, vis && !!s.hint, 4, 10);
    if (!s.hint && this.hintK < 0.02) this.hintText = '';
    if (s.tip) this.tipLast = s.tip;
    this.tipK = k(this.tipK, vis && !!s.tip, 18, 14);
    this.goldShown = this.goldShown < 0 ? this.bank.gold : this.goldShown + (this.bank.gold - this.goldShown) * (1 - Math.exp(-rdt * 4));
    if (Math.abs(this.bank.gold - this.goldShown) < 0.6) this.goldShown = this.bank.gold;

    this.drawBank();
    this.drawSign();
    this.drawArrows(s.arrows);
    this.drawPrompt(s.prompt);
    this.drawHint();
    this.drawToasts(rdt);
    this.drawTip();
  }

  // ---------------------------------------------------------------- pieces
  /** device px per UI px (the bakes' resolution) */
  private get K() {
    return this.S * this.dpr;
  }
  /** a kit bake with its top-left at (x, y) css px, at the UI scale */
  private kit(p: KitPanel | null, x: number, y: number, alpha = 1, sc = 1) {
    if (!p || alpha <= 0.01) return;
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.scale(this.S * sc, this.S * sc);
    drawKit(c, p, 0, 0, Math.min(1, alpha));
    c.restore();
  }
  /** native-size type (crisp at any scale) */
  private ink(s: string, x: number, y: number, col: string, size = 16, align: CanvasTextAlign = 'left', outline = false, alpha = 1) {
    const c = this.c;
    c.globalAlpha = alpha;
    c.font = `${size}px '${FONT}'`;
    c.textAlign = align;
    c.textBaseline = 'top';
    const X = Math.round(x), Y = Math.round(y);
    if (outline) {
      c.fillStyle = UI.shadow;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [2, 2]]) c.fillText(s, X + dx, Y + dy);
    }
    c.fillStyle = col;
    c.fillText(s, X, Y);
    c.globalAlpha = 1;
  }
  private textW(s: string, size = 16) {
    this.c.font = `${size}px '${FONT}'`;
    return this.c.measureText(s).width;
  }

  private drawBank() {
    const a = this.bankK;
    if (a < 0.01) return;
    const K = this.K, S = this.S;
    const g = Math.round(this.goldShown).toLocaleString('en-US');
    // a walnut plaque, a reeded gold coin at its left end, the sum in gilt Alagard (the count rolls, so it is type)
    const w = Math.max(84, Math.ceil(this.textW(g, 16) / S) + 44);
    // (dropped clear of the screen's top edge, its coin set in the reeded rim's well)
    const x = 14, y = 8 * S + 4 - (1 - a) * 48;
    this.kit(KitBake.strip('plq', w, 24, K), x, y, a);
    this.kit(KitBake.medal('coin', 18, K), x + 9 * S, y + 3 * S, a);
    drawArt(this.c, 'bare:gold_coin', x + 12 * S, y + 6 * S, 12 * S, 12 * S, this.dpr, a);
    this.ink(g, x + 31 * S, y + 12 * S - 9, '#ffd36b', 16, 'left', true, a);
  }

  private drawSign() {
    const sg = this.sign;
    const d = sg.data;
    if (!d || sg.k < 0.01) return;
    const K = this.K, S = this.S;
    const e = 1 - Math.pow(1 - sg.k, 3);
    // the station's name in gilt on the walnut plaque, swinging a little as it settles
    const title = KitBake.text(d.title, 10, K, 'gilt');
    const bw = (title ? title.w : 80) + 44, bh = 26;
    const swing = Math.sin(this.t * 1.3) * 0.6 * S;
    const x = this.W / 2 - (bw * S) / 2 + swing, y = 4 * S - (bh + 8) * S * (1 - e);
    const al = Math.min(1, sg.k * 1.6);
    this.kit(KitBake.strip('plq', bw, bh, K), x, y, al);
    if (title) this.kit(title, x + ((bw - title.w) / 2) * S, y + ((bh - title.h) / 2) * S, al);
    // (after the first visits the plaque stands alone)
    if (this.terse) return;
    // a torn slip pinned under it: what you can do here, two lines at most
    const lines = d.can.slice(0, 2);
    const tw = Math.max(...lines.map((l) => this.textW(l, 16)));
    const nw = Math.ceil(tw / S) + 22, nh = Math.max(18, Math.ceil((lines.length * 19 + 8) / S));
    const ny = y + (bh + 1) * S;
    const nx = this.W / 2 - (nw * S) / 2 - swing * 0.4;
    const na = Math.min(1, Math.max(0, sg.k * 1.6 - 0.4));
    this.kit(KitBake.strip('tip', nw, nh, K, { tack: true }), nx, ny, na);
    let ty = ny + (nh * S - lines.length * 19) / 2 + 1;
    for (const l of lines) {
      this.ink(l, this.W / 2 - swing * 0.4, ty, '#2e1c0e', 16, 'center', false, na);
      ty += 19;
    }
  }

  private drawArrows(ar: HubUIState['arrows']) {
    const a = this.arrowK;
    if (a < 0.01 || !ar) {
      this.rects.l = this.rects.r = null;
      if (a < 0.01) return;
    }
    const names = ar ?? { left: '', right: '' };
    const K = this.K, S = this.S;
    for (const dir of [-1, 1] as const) {
      const key = dir < 0 ? 'l' : 'r';
      const label = dir < 0 ? names.left : names.right;
      if (!label) continue;
      const hot = this.arrowHot[key];
      // the kit's carved plank with its arrow end: idle, hover (brass straps, ember edges), knocked when used
      const st = this.kicks[key] > 0.6 ? 'press' : hot > 0.5 ? 'hover' : 'idle';
      const img = KitBake.button(label.toUpperCase(), 22, K, st, { arrow: dir, style: hot > 0.5 ? 'gilt' : 'cream' });
      if (!img) continue;
      const w = img.w * S, h = img.h * S;
      // an idle nudge the way it points, a jump when used
      const nudge = Math.pow(Math.max(0, Math.sin(this.t * 2.2 + (dir > 0 ? 0 : 1.7))), 8) * 3 * S;
      const kick = Math.sin(Math.min(1, this.kicks[key]) * Math.PI) * 6 * S;
      const off = (1 - a) * (w + 20);
      const x = dir < 0 ? 10 - off - nudge - kick - hot * 2 * S : this.W - 10 - w + off + nudge + kick + hot * 2 * S;
      const y = this.H * 0.47 - h / 2 + Math.sin(this.t * 1.3 + dir) * 1.5;
      this.kit(img, x, y, a);
      this.rects[key] = { x, y, w, h };
    }
  }

  private drawPrompt(p: HubUIState['prompt']) {
    const a = this.promptK;
    if (a < 0.01 || !p) {
      if (!p) this.rects.prompt = null;
      if (a < 0.01 || !p) return;
    }
    const K = this.K, S = this.S;
    // the kit's carved key cap riding the plank's left end, the verb cut into the plank
    const hot = this.promptHot > 0.5;
    const plank = KitBake.button(p.verb.toUpperCase(), 24, K, hot ? 'hover' : 'idle', { style: hot ? 'gilt' : 'cream' });
    if (!plank) return;
    const cap = this.touch ? null : KitBake.key(p.key, 18, K, hot);
    const lead = cap ? cap.w - 6 : 0;
    const w = (plank.w + lead) * S, h = plank.h * S;
    const bob = Math.round(Math.sin(this.t * 2.4) * 1.2);
    const x = this.W / 2 - w / 2, y = this.H - h - 52 + (1 - a) * 30 + bob;
    this.kit(plank, x + lead * S, y, a);
    if (cap) this.kit(cap, x, y + ((plank.h - cap.h) / 2) * S, a);
    this.rects.prompt = { x, y, w, h };
  }
  /** a touch screen: keycaps mean nothing under a finger */
  private get touch() {
    return touchScreen();
  }

  private drawHint() {
    const a = this.hintK;
    const s = this.hintText;
    if (a < 0.01 || !s) return;
    const K = this.K, S = this.S;
    // segments "key part: what it does", split on the middle dots
    const segs = s.split('·').map((q) => q.trim()).filter(Boolean).map((q) => {
      const m = /^([^:]{1,28}):\s*(.+)$/.exec(q);
      return m ? { key: m[1], txt: this.terse ? '' : m[2] } : { key: '', txt: this.terse ? '' : q };
    }).filter((g) => g.key || g.txt);
    // each key a carved cap (a long gesture word stays type)
    const caps = segs.map((g) => (g.key && g.key.length <= 6 ? KitBake.key(g.key, 15, K) : null));
    const size = 17, gap = this.terse ? 6 : 18;
    const keyW = (i: number, fs: number) => {
      const g = segs[i];
      if (!g.key) return 0;
      const cp = caps[i];
      return (cp ? cp.w * S : this.textW(g.key, fs)) + (g.txt ? 6 : 0);
    };
    const measureAll = (fs: number) => segs.reduce((p, g, i) => p + keyW(i, fs) + (g.txt ? this.textW(g.txt, fs) : 0), 0) + gap * (segs.length - 1);
    const total = measureAll(size);
    const maxW = this.W - 40;
    const fs = Math.max(11, Math.floor(size * (total > maxW ? maxW / total : 1)));
    const tot = measureAll(fs);
    const sw = Math.ceil((tot + 40) / S);
    const bh = 19;
    const x0 = this.W / 2 - (sw * S) / 2, y0 = this.H - bh * S - 6 + (1 - a) * 20;
    this.kit(KitBake.strip('plq', sw, bh, K), x0, y0, a * 0.96);
    let x = this.W / 2 - tot / 2;
    const ty = y0 + (bh * S - fs) / 2;
    segs.forEach((g, i) => {
      if (g.key) {
        const cp = caps[i];
        if (cp) this.kit(cp, x, y0 + ((bh - cp.h) / 2) * S, a);
        else this.ink(g.key, x, ty, '#ffd36b', fs, 'left', true, a);
        x += keyW(i, fs);
      }
      if (g.txt) this.ink(g.txt, x, ty, UI.text, fs, 'left', true, a);
      x += (g.txt ? this.textW(g.txt, fs) : 0) + gap;
    });
  }

  private drawToasts(rdt: number) {
    const K = this.K, S = this.S;
    let row = 0;
    for (const q of this.toasts) {
      q.t += rdt;
      const inK = Math.min(1, q.t / 0.35), outK = Math.max(0, (q.t - 2.6) / 0.6);
      const a = inK * (1 - outK);
      if (a <= 0) continue;
      // the kit's red silk ribbon, its swallowtails out, the news in gold
      const w = Math.ceil(this.textW(q.text, 16) / S) + 56;
      const y = this.H * 0.2 + row * 26 * S - (1 - inK) * 10 * S;
      const x = this.W / 2 - (w * S) / 2;
      this.kit(KitBake.strip('rib', w, 20, K), x, y, a);
      this.ink(q.text, this.W / 2, y + 10 * S - 9, '#ffd36b', 16, 'center', true, a);
      row++;
    }
    this.toasts = this.toasts.filter((q) => q.t < 3.3);
  }

  private drawTip() {
    const a = this.tipK, tp = this.tipLast;
    if (a < 0.01 || !tp) return;
    const K = this.K, S = this.S;
    const tw = this.textW(tp.text, 16);
    const w = Math.ceil((tw + 24) / S), h = 16;
    let x = tp.x + 18, y = tp.y + 16;
    if (x + w * S > this.W - 8) x = tp.x - w * S - 10;
    if (y + h * S > this.H - 8) y = tp.y - h * S - 10;
    this.kit(KitBake.strip('tip', w, h, K), x, y, a);
    this.ink(tp.text, x + (w * S) / 2, y + (h * S - 16) / 2 + 1, '#2e1c0e', 16, 'center', false, a);
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    this.canvas.remove();
  }
}
