// The day plaque (crisp type, no glow). With the HUD set up (ui/HudSet3D) its figures sit cut into the top-right
// pylon: "DAY N" and the pips in the pylon's cartouche, the tag in its lapis strip; the banner below still rises at
// the top centre for a moment on a new wave, break or warning. Without the set:
//  • a sandstone CARTOUCHE in a brass rim, rounded at both ends with the tie bar at
//    one end, "DAY N" cut into the stone (dark carved type with a pale lip)
//  • five carved diamond PIPS, one per wave of the day: gilded once fought, the one
//    being fought an ember inlay that breathes, the night waves set in indigo
//  • a torn paper TAG pinned under it: the hour and the bodies still standing on
//    this wave ("DUSK  14 LEFT"), or the countdown in the break ("NIGHT IN 12")
//  • KHEPRI: the scarab walks the banner's top rim with the time of day, as the god rolls the sun across the sky
//  • the NIGHT WARNING: the kit's walnut plaque that drops in before the night ("NIGHT FALLS /
//    THE DEAD HUNT HARDER", lettered blood red) and the witching hour; lettered gold before the dawn.
// The cartouche is the Blender UI kit's gilt stone frame (its winged sun crowning it, papyrus inset) and the
// tag the kit's torn paper slip on a brass tack, both baked from the kit (ui/kit/KitBake) at screen resolution
// (the painted InkPanel ones stand in while the kit loads); Khepri is the real scarab model as an inked
// illustration (ui/ItemArt); only type and pips change per frame.
import type { HudPainter } from './Hud';
import { pixelText, pixelTextWidth } from './HudSprites';
import { drawPanel, panel } from './InkPanel';
import { drawArt } from './ItemArt';
import { KitBake, drawKit, q } from './kit/KitBake';

export interface PlaqueState {
  visible: boolean;
  day: number;
  /** 0..4: which wave of the day is being fought (or comes next, in a break) */
  slot: number;
  /** waves of the day already won */
  done: number;
  inBreak: boolean;
  /** the tag's text */
  tag: string;
  /** the count on the tag turns red */
  urgent: boolean;
  warn: { title: string; sub: string; kind: 'night' | 'dawn' } | null;
  /** the time of day 0..1 (Days.clock): Khepri's place on the rim */
  clock?: number;
  /** which wave or break this is: a new one raises the banner */
  key?: string;
  /** what the banner's tag announces (the wave's name and hour); the plain tag when absent */
  banner?: string | null;
  /** another banner holds the top of the screen (a title card): this one waits its turn */
  blocked?: boolean;
}

/** device px per HUD px of the canvas being painted */
const resOf = (c: CanvasRenderingContext2D) => c.getTransform().a || 1;

/** the cartouche: sandstone in a brass rim, rounded at both ends, the tie bar at its right end */
function cartouche(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number) {
  const kp = KitBake.frame('stone', w, h, k, { rail: 4, gilt: true });
  if (kp) return void drawKit(c, kp, x, y);
  drawPanel(c, panel('brass', w, h, k, { shape: 'capsule', seed: 7 }), x, y);
  drawPanel(c, panel('stone', w - 5, h - 5, k, { shape: 'capsule', seed: 3, flat: true }), x + 2.5, y + 2.5);
  drawPanel(c, panel('brass', 4, h - 3, k, { seed: 9, flat: true, r: 1.5 }), x + w - h * 0.42 - 2, y + 1.5);
}

const PIP_COLS: Record<'done' | 'now' | 'now2' | 'day' | 'night', [string, string, string, string]> = {
  done: ['#fff2b8', '#eabc52', '#b07a22', '#6a4410'],
  now: ['#ffc6a0', '#ec5a38', '#b02818', '#5a100a'],
  now2: ['#ffe2c8', '#ff8a5a', '#d8402a', '#7a1a10'],
  day: ['#e6d4b0', '#b09874', '#7e6646', '#4a3a28'],
  night: ['#a8bef0', '#5072c8', '#2c3e82', '#141c3a'],
};
/** a carved, inlaid diamond pip: four painted facets and an inked edge */
function pip(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, kind: keyof typeof PIP_COLS) {
  const [a, b, d, e] = PIP_COLS[kind];
  const T: [number, number] = [cx, cy - r], R: [number, number] = [cx + r, cy], B: [number, number] = [cx, cy + r], L: [number, number] = [cx - r, cy], C: [number, number] = [cx - r * 0.12, cy - r * 0.12];
  const tri = (p: [number, number], q: [number, number], col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(p[0], p[1]);
    c.lineTo(q[0], q[1]);
    c.lineTo(C[0], C[1]);
    c.closePath();
    c.fill();
  };
  tri(L, T, a);
  tri(T, R, b);
  tri(R, B, d);
  tri(B, L, e === '#141c3a' ? d : b);
  c.strokeStyle = '#2a160a';
  c.lineWidth = 0.75;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(T[0], T[1]);
  c.lineTo(R[0], R[1]);
  c.lineTo(B[0], B[1]);
  c.lineTo(L[0], L[1]);
  c.closePath();
  c.stroke();
}

type Box = { x: number; y: number; w: number; h: number };
/** the tag's words, shortened step by step until they fit the pylon's strip */
function fit(tag: string, w: number) {
  const tries = [tag, tag.replace(/\s+/g, ' '), tag.replace(/\s+/g, ' ').replace('NEXT WAVE', 'WAVE'), tag.replace(/\s+/g, ' ').replace('NEXT WAVE', 'WAVE').replace(' LEFT', '')];
  return tries.find((t) => pixelTextWidth(t, 16) <= w) ?? tries[tries.length - 1];
}

export class DayPlaque implements HudPainter {
  /** where it was drawn (HUD px), for the hourglass beside it */
  rect = { x: 0, y: 0, w: 0, h: 0, shown: false };
  /** its tag and night warning this frame (HUD px; null when not shown) */
  private tagRect: { x: number; y: number; w: number; h: number } | null = null;
  private warnRect: { x: number; y: number; w: number; h: number } | null = null;
  /** every piece it covers this frame (HUD px): the cartouche (with Khepri above it), the tag, the warning */
  rects() {
    if (!this.rect.shown || this.onPylon) return [];
    const r = this.rect;
    return [{ x: r.x - 4, y: r.y - 10, w: r.w + 8, h: r.h + 12 }, ...(this.tagRect ? [this.tagRect] : []), ...(this.warnRect ? [this.warnRect] : [])];
  }
  /** ONE BANNER AT A TIME: a new wave, break or warning raises the plaque as a banner at the top centre for
   *  about two seconds (queued behind any title card), then it shrinks into the top-right corner with the
   *  hourglass, small, where it stays out of the action. The HUD reads `compact` to lay the corner out. */
  compact = false;
  private bannerT = 0;
  private pending = false;
  private lastKey = '';
  private bannerTag: string | null = null;
  private warnSeen = false;
  /** the plaque eases between the banner spot and the corner */
  private pos = { x: 0, y: 0, init: false };
  /** the banner is up (title cards wait for it) */
  get bannerUp() {
    return this.rect.shown && !this.compact;
  }
  private t = 0;
  private drop = 1;
  private lastDay = -1;
  private warnK = 0;
  private lastWarn: PlaqueState['warn'] = null;
  /** the lowest HUD px it draws to, its tag and any night warning included (side notes keep below) */
  get bottom() {
    return this.rect.shown ? this.rect.y + this.rect.h + 24 + (this.warnK > 0.02 ? 46 : 0) : 0;
  }

  /** drawn into the HUD set's pylon this frame (no banner up) */
  private onPylon = false;
  /** `slot`: where it hangs (HUD px): its top edge `y`, and either its centre `x` or its `right` edge.
   *  `pylon`: the HUD set's pylon (its DAY cartouche and its tag strip, HUD px) when the set is up */
  constructor(private state: () => PlaqueState, private slot?: () => { x?: number; right?: number; y: number } | null, private pylon?: () => { day: Box; tag: Box } | null) {}

  paint(c: CanvasRenderingContext2D, dt: number) {
    this.t += dt;
    const st = this.state();
    const K = resOf(c);
    const W = c.canvas.width / K, H = c.canvas.height / K;
    this.rect.shown = st.visible;
    if (!st.visible) {
      this.drop = 1;
      return;
    }
    // the banner queue: a new wave or break, or a warning, asks for the banner; it waits while a title card holds the top
    if ((st.key ?? '') !== this.lastKey) {
      this.lastKey = st.key ?? '';
      this.pending = true;
      this.bannerTag = st.banner ?? null;
    }
    if (st.warn && !this.warnSeen) this.pending = true;
    this.warnSeen = !!st.warn;
    if (this.pending && !st.blocked && this.bannerT <= 0) {
      this.pending = false;
      this.bannerT = st.warn ? 3 : 2.2;
      this.drop = Math.max(this.drop, 0.5);
    }
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.compact = this.bannerT <= 0;
    // the HUD set's pylon carries the day: its figures are cut into the cartouche and the lapis strip
    const PY = this.pylon?.() ?? null;
    this.onPylon = !!PY && this.compact;
    if (PY) {
      // (the pylon always carries the day; a banner, while it is up, also rises at the top centre)
      const d = PY.day, tg = PY.tag;
      this.rect = { x: d.x, y: d.y, w: d.w, h: d.h, shown: true };
      this.tagRect = this.warnRect = null;
      this.warnK = 0;
      pixelText(c, `DAY ${st.day}`, d.x + d.w / 2, d.y + 1, { size: 16, color: '#2a1406', align: 'center', lip: '#fff4d8' });
      for (let i = 0; i < 5; i++) {
        const px = Math.round(d.x + d.w / 2 + (i - 2) * 9);
        pip(c, px, d.y + d.h - 5.5, 3.2, i < st.done ? 'done' : i === st.slot && !st.inBreak ? (Math.sin(this.t * 3.2) > 0 ? 'now' : 'now2') : i >= 3 ? 'night' : 'day');
      }
      const words = fit(st.tag, tg.w - 6);
      const pulse = st.urgent && Math.sin(this.t * 8) > 0;
      pixelText(c, words, tg.x + tg.w / 2, tg.y - 3, { size: 16, color: st.urgent ? (pulse ? '#ffffff' : '#ff8a6a') : '#f4e6c0', align: 'center', outline: '#070a1c' });
      if (this.compact) {
        if (st.day !== this.lastDay) this.lastDay = st.day;
        return;
      }
    }
    const small = this.compact || H < 260 || W < 420;
    const fs = small ? 16 : 32;
    const label = `DAY ${st.day}`;
    const tw = Math.ceil(pixelTextWidth(label, fs));
    const w = Math.max(small ? 64 : 92, tw + (small ? 26 : 34)), h = small ? 30 : 42;
    // a new day: the plaque drops in again
    if (st.day !== this.lastDay) {
      this.drop = this.lastDay < 0 ? 0.4 : 1;
      this.lastDay = st.day;
    }
    this.drop = Math.max(0, this.drop - dt * 2.2);
    const bounce = this.drop > 0 ? Math.round(-Math.pow(this.drop, 2) * 50 + Math.sin(this.drop * 9) * this.drop * 4) : 0;
    // (with the HUD set up the banner always rises at the top centre)
    const at = (PY ? null : this.slot?.()) ?? { x: Math.round(W / 2), y: 4 };
    const tx0 = at.right !== undefined ? at.right - w : (at.x ?? W / 2) - w / 2;
    if (!this.pos.init) Object.assign(this.pos, { x: tx0, y: at.y, init: true });
    this.pos.x += (tx0 - this.pos.x) * Math.min(1, dt * 9);
    this.pos.y += (at.y - this.pos.y) * Math.min(1, dt * 9);
    const x = Math.round(this.pos.x), y = Math.round(this.pos.y) + bounce;
    this.rect = { x, y, w, h, shown: true };
    cartouche(c, x, y, w, h, K);
    // Khepri on the rim (the real scarab, inked), walking with the hours
    {
      const r = h / 2;
      const k = Math.max(0, Math.min(1, (st.clock ?? (st.slot + 0.5) / 5) % 1));
      const bx = x + r - 6 + k * (w - 2 * r - 4);
      const step = Math.sin(this.t * 9);
      drawArt(c, 'model:scarab', bx - 1, y - 11 - Math.abs(step) * 0.6, 14, 14, K);
    }
    // the day, carved into the stone
    pixelText(c, label, x + w / 2 - 1, y + (small ? 3 : 4), { size: fs, color: '#2a1406', align: 'center', lip: '#fff4d8' });
    // the waves of the day
    const py = y + h - (small ? 9 : 12);
    const gap = small ? 9 : 11;
    for (let i = 0; i < 5; i++) {
      const px = Math.round(x + w / 2 + (i - 2) * gap);
      const night = i >= 3;
      pip(c, px, py, 3.4, i < st.done ? 'done' : i === st.slot && !st.inBreak ? (Math.sin(this.t * 3.2) > 0 ? 'now' : 'now2') : night ? 'night' : 'day');
    }
    // the tag pinned under it (as a banner it announces the wave; in the corner it keeps the count)
    const tfs = 16;
    const tagText = !this.compact && this.bannerTag ? this.bannerTag : st.tag;
    const ttw = Math.ceil(pixelTextWidth(tagText, tfs));
    // (rounded to whole steps so a changing count reuses its slip's bake)
    const tgw = q(ttw + 20, 6), tgh = 17;
    // (never under the hourglass beside it: a wide tag slides left and hangs from the plaque's right end)
    const tx = Math.round(Math.min(x + w / 2 - tgw / 2, at.right !== undefined ? at.right + 4 - tgw : Infinity)), ty = y + h + 1 + Math.round(Math.sin(this.t * 1.3) * 0.6);
    const slip = KitBake.strip('tip', tgw, tgh, K, { tack: true });
    if (slip) drawKit(c, slip, tx, ty);
    else drawPanel(c, panel('linen', tgw, tgh, K, { seed: 5 }), tx, ty);
    this.tagRect = { x: tx - 1, y: ty - 6, w: tgw + 3, h: tgh + 8 };
    pixelText(c, tagText, tx + tgw / 2, ty + 2, { size: tfs, color: st.urgent && tagText === st.tag ? '#a8221a' : '#3a200e', align: 'center' });
    // the night (or dawn) warning drops in under the tag (part of the banner: the corner keeps quiet)
    const want = st.warn && !this.compact ? 1 : 0;
    if (st.warn) this.lastWarn = st.warn;
    this.warnK += (want - this.warnK) * Math.min(1, dt * (want ? 6 : 9));
    const wv = this.lastWarn;
    this.warnRect = null;
    if (this.warnK > 0.02 && wv) {
      const f1 = small ? 16 : 16;
      const w1 = Math.ceil(pixelTextWidth(wv.title, f1)), w2 = wv.sub ? Math.ceil(pixelTextWidth(wv.sub, 16)) : 0;
      const ww = Math.max(w1, w2) + 22, wh = wv.sub ? 38 : 22;
      const wx = Math.round(x + w / 2 - ww / 2);
      const wy = Math.round(ty + tgh + 6 - (1 - this.warnK) * 24);
      c.globalAlpha = Math.min(1, this.warnK * 1.4);
      // the kit's walnut plaque with its gilt beads (a Blender kit bake); its volute ends stand past the words
      const pq = KitBake.strip('plq', ww + 44, wh, K);
      if (pq) drawKit(c, pq, wx - 22, wy);
      else drawPanel(c, panel(wv.kind, ww, wh, K, { seed: 2 }), wx, wy);
      this.warnRect = { x: wx, y: wy, w: ww, h: wh + 2 };
      const beat = Math.sin(this.t * 4) > -0.2;
      const night = wv.kind === 'night';
      pixelText(c, wv.title, wx + ww / 2, wy + 4, { size: f1, color: night ? (beat ? '#ff8a6a' : '#dc4430') : '#fff0a6', align: 'center', outline: '#0c0806' });
      if (wv.sub) pixelText(c, wv.sub, wx + ww / 2, wy + 19, { size: 16, color: night ? '#8ab0e8' : '#efdcb0', align: 'center', outline: '#0c0806' });
      c.globalAlpha = 1;
    }
  }
}
