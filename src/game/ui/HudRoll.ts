// ROLLING FIGURES: the HUD's counters (rank, bounty, purse, soul, the ledger's slots) are cut into the frame's
// onyx and lapis strips and turn over like a tally drum when they change: the old figure rolls up out of the strip
// and the new one rolls in from below with a small overshoot, clipped to the strip so nothing spills over the
// carving. One state per key; text is Alagard (pixelText), the only thing drawn directly.
import { pixelText, pixelTextWidth } from './HudSprites';

interface RollState {
  cur: string;
  old: string;
  t: number;
  /** +1 the figure rose (rolls up), -1 it fell (rolls down) */
  dir: number;
}
const rolls = new Map<string, RollState>();

export interface RollOpts {
  color: string;
  /** colour while the new figure lands (a rise flashes brighter) */
  hot?: string;
  outline?: string;
  lip?: string;
  align?: 'left' | 'center' | 'right';
  size?: number;
  alpha?: number;
}

/**
 * Draw `text` in the strip `clip` (HUD px), its glyph top at `y`; when it differs from last frame's it rolls over.
 * `rise` tells which way it turns (default: numeric compare). Returns the text's width.
 */
export function rollText(c: CanvasRenderingContext2D, key: string, text: string, x: number, y: number, clip: { x: number; y: number; w: number; h: number }, o: RollOpts, dt: number, rise?: boolean) {
  let st = rolls.get(key);
  if (!st) rolls.set(key, (st = { cur: text, old: text, t: 1, dir: 1 }));
  if (text !== st.cur) {
    const a = parseFloat(st.cur.replace(/[^0-9.-]/g, '')), b = parseFloat(text.replace(/[^0-9.-]/g, ''));
    st.dir = rise ?? (isFinite(a) && isFinite(b) ? b >= a : true) ? 1 : -1;
    st.old = st.cur;
    st.cur = text;
    st.t = 0;
  }
  st.t = Math.min(1, st.t + dt / 0.28);
  const size = o.size ?? 16;
  const al = o.alpha ?? 1;
  const opts = { size, color: o.color, outline: o.outline, lip: o.lip, align: o.align ?? 'left' };
  const a0 = c.globalAlpha;
  c.globalAlpha = a0 * al;
  if (st.t >= 1) {
    const w = pixelText(c, text, x, y, opts);
    c.globalAlpha = a0;
    return w;
  }
  // the drum turns: an ease with a little overshoot, the old figure leaving the other way
  const u = st.t;
  const e = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);
  const H = clip.h + 2;
  c.save();
  c.beginPath();
  c.rect(clip.x, clip.y, clip.w, clip.h);
  c.clip();
  const off = Math.round((1 - e) * H) * st.dir;
  pixelText(c, st.old, x, y - Math.round(e * H) * st.dir, opts);
  const w = pixelText(c, text, x, y + off, { ...opts, color: u < 0.85 && st.dir > 0 && o.hot ? o.hot : o.color });
  c.restore();
  c.globalAlpha = a0;
  return w;
}

/** the width a rolled figure will take (for right-aligned layouts) */
export const rollWidth = (text: string, size = 16) => Math.ceil(pixelTextWidth(text, size));
