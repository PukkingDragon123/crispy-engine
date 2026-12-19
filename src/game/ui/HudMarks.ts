// HUD MARKS: the small pieces the run HUD's type and markers lean on, all crisp at screen resolution:
//  • ornaments: the UI kit's own Blender pieces photographed by KitBake (the gilt lozenge boss with its lapis
//    stone, the gilt divider rule, the brass tack), in place of the old hand-authored pixel marks;
//  • the reticle: four slim tapered blades on the shot cone and a cut lozenge at the centre, drawn as clean
//    anti-aliased forms at device resolution with a thin dark keyline (it cannot be a photograph: it is the aim);
//  • the waypoint: the sacrificial dagger's inked illustration (ui/ItemArt, 'hud:pin'), blade down over the spot,
//    or turned to point the way from the screen's edge.
import { KitBake, drawKit } from './kit/KitBake';
import { ItemArt, drawArt } from './ItemArt';
import { registerStatusArt } from './StatusArt';

export type MarkName = 'lozenge' | 'tack';
const PIECE: Record<MarkName, string> = { lozenge: 'div_gilt_mid', tack: 'tip_tack' };
/** the pieces' aspect (w / h), so a mark asked for by height keeps its shape */
const ASPECT: Record<MarkName, number> = { lozenge: 1.9, tack: 1 };

/**
 * A kit ornament centred on (cx, cy), `h` UI px tall, on a canvas whose transform is `k` device px per UI px.
 * Returns false while the kit or its bake is not in (nothing is drawn then: never a pixel stand-in).
 */
export function drawMark(c: CanvasRenderingContext2D, name: MarkName, cx: number, cy: number, h: number, k: number, alpha = 1) {
  const H = Math.max(4, Math.round(h)), W = Math.max(4, Math.round(h * ASPECT[name]));
  const p = KitBake.piece(PIECE[name], W, H, k, { shadow: true });
  if (!p) return false;
  drawKit(c, p, cx - W / 2, cy - H / 2, alpha);
  return true;
}

/** the mark as a canvas element's picture (DOM titles): the bake, or null while it is not in */
export function markBake(name: MarkName, h: number, k: number) {
  const H = Math.max(4, Math.round(h)), W = Math.max(4, Math.round(h * ASPECT[name]));
  return KitBake.piece(PIECE[name], W, H, k, { shadow: true });
}

/**
 * The kit's gilt divider ending at `right`, drawn leftward `w` UI px (it draws itself in: the bake is made once at
 * its full length `full` and revealed from the right, so a growing rule costs one bake).
 */
export function giltRule(c: CanvasRenderingContext2D, right: number, y: number, w: number, full: number, k: number, alpha = 1) {
  if (w < 3) return;
  const L = Math.max(16, Math.ceil(full / 8) * 8);
  const p = KitBake.rule(L, k);
  if (!p) return;
  c.save();
  c.beginPath();
  c.rect(right - w, y - p.h - p.m, w + p.m, p.h * 2 + p.m * 2);
  c.clip();
  drawKit(c, p, right - L, y - p.h / 2, alpha);
  c.restore();
}

// ------------------------------------------------------------------ the reticle
/** a slim blade from its base (bx, by) to its tip (tx, ty): `wb` wide at the base, `wt` at the tip */
function blade(c: CanvasRenderingContext2D, bx: number, by: number, tx: number, ty: number, wb: number, wt: number) {
  const dx = tx - bx, dy = ty - by, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  c.moveTo(bx + nx * wb * 0.5, by + ny * wb * 0.5);
  // a faint swell a third of the way in: a forged blade, not a ruled line
  const mx = bx + dx * 0.34, my = by + dy * 0.34, wm = wb * 0.56 + wt * 0.44 + 0.08;
  c.lineTo(mx + nx * wm * 0.5, my + ny * wm * 0.5);
  c.lineTo(tx + nx * wt * 0.5, ty + ny * wt * 0.5);
  c.lineTo(tx - nx * wt * 0.5, ty - ny * wt * 0.5);
  c.lineTo(mx - nx * wm * 0.5, my - ny * wm * 0.5);
  c.lineTo(bx - nx * wb * 0.5, by - ny * wb * 0.5);
  c.closePath();
}

export interface ReticleState {
  gap: number;
  len: number;
  col: string;
  /** hit / kill / headshot marker: 0 none, else its colour and reach */
  mark: { col: string; reach: number } | null;
}

/** the aim at (cx, cy) on the HUD canvas (UI px; k device px per UI px) */
export function drawReticle(c: CanvasRenderingContext2D, cx: number, cy: number, R: ReticleState, k: number) {
  const px = 1 / k;
  const ink = 'rgba(16,8,3,0.72)';
  const g = R.gap, L = R.len + 1.5;
  const wb = Math.max(1.6 * px, 0.95), wt = Math.max(1.1 * px, 0.32);
  c.save();
  c.lineJoin = 'miter';
  c.beginPath();
  blade(c, cx - g - L, cy, cx - g, cy, wb, wt);
  blade(c, cx + g + L, cy, cx + g, cy, wb, wt);
  blade(c, cx, cy - g - L, cx, cy - g, wb, wt);
  blade(c, cx, cy + g + L, cx, cy + g, wb * 0.9, wt);
  // the centre: a small cut lozenge
  const d = Math.max(0.9, 2.2 * px);
  c.moveTo(cx, cy - d);
  c.lineTo(cx + d * 0.8, cy);
  c.lineTo(cx, cy + d);
  c.lineTo(cx - d * 0.8, cy);
  c.closePath();
  c.strokeStyle = ink;
  c.lineWidth = Math.max(1.6 * px, 0.55);
  c.stroke();
  c.fillStyle = R.col;
  c.fill();
  if (R.mark) {
    // the hit: four blades flare out on the diagonals, longer for a kill
    c.beginPath();
    const r0 = g + 2.5, r1 = r0 + R.mark.reach;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) blade(c, cx + sx * r1 * 0.7071, cy + sy * r1 * 0.7071, cx + sx * r0 * 0.7071, cy + sy * r0 * 0.7071, Math.max(2 * px, 1.1), Math.max(px, 0.3));
    c.strokeStyle = ink;
    c.stroke();
    c.fillStyle = R.mark.col;
    c.fill();
  }
  c.restore();
}

// ------------------------------------------------------------------ the waypoint
export const PIN_KEY = 'hud:pin';
/**
 * The dagger waypoint centred on (cx, cy), `s` UI px, turned by `ang` (0: blade down; radians clockwise).
 * Upright it sits on the illustrator's pixel grid; turned, its smooth picture is drawn rotated.
 */
export function drawPin(c: CanvasRenderingContext2D, cx: number, cy: number, s: number, k: number, alpha = 1, ang = 0) {
  registerStatusArt();
  if (Math.abs(ang) < 0.02) return drawArt(c, PIN_KEY, cx - s / 2, cy - s / 2, s, s, k, alpha);
  const cv = ItemArt.get(PIN_KEY, s * k);
  if (!cv) return false;
  const a = c.globalAlpha, sm = c.imageSmoothingEnabled;
  c.save();
  c.translate(cx, cy);
  c.rotate(ang);
  c.globalAlpha = a * alpha;
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(cv, -s / 2, -s / 2, s, s);
  c.restore();
  c.imageSmoothingEnabled = sm;
  return true;
}

/** a tiny four-pointed glint (a spark off gilt), crisp at screen resolution: `r` UI px from its heart to a point */
export function sparkle(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, alpha = 1) {
  if (alpha <= 0.01) return;
  const a = c.globalAlpha;
  c.globalAlpha = a * alpha;
  const w = r * 0.22;
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + w, y - w);
  c.lineTo(x + r * 0.8, y);
  c.lineTo(x + w, y + w);
  c.lineTo(x, y + r);
  c.lineTo(x - w, y + w);
  c.lineTo(x - r * 0.8, y);
  c.lineTo(x - w, y - w);
  c.closePath();
  c.fillStyle = col;
  c.fill();
  c.globalAlpha = a;
}
