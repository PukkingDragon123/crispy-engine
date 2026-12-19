// INK PANELS: the 2D UI frames as medium-resolution, hand-inked, painted pieces (the same
// hand as the item illustrations, ui/ItemArt): parchment and linen with deckled edges,
// fibres, foxing and a burnt rim; painted wood with grain and a bevel; brushed brass with a
// painted sheen and rivets; sandstone; bone key caps; leather straps; leather-lined pocket
// wells in a brass rim; enamel warning plates. Every piece gets an inked contour that is
// heavier on its shadow side (bottom right), wobbles a hair like a hand-drawn line, and a
// soft cast shadow. They are painted at device resolution (logical UI size x k) and cached,
// so they stay crisp at any screen size. Alagard type (pixelText) goes on top.
import { pixelText, pixelTextWidth } from './HudSprites';
import { KitBake } from './kit/KitBake';
import { PAL } from './kit/Palette';

export type PanelKind = 'parch' | 'linen' | 'wood' | 'brass' | 'stone' | 'key' | 'slot' | 'leather' | 'night' | 'dawn' | 'socket' | 'ribbon';
export type PanelShape = 'rect' | 'capsule' | 'tag' | 'ribbon';

export interface PanelOpts {
  seed?: number;
  shape?: PanelShape;
  /** corner radius (logical px) */
  r?: number;
  /** lit (hovered) variant */
  lit?: boolean;
  /** sunk in shade (disabled / empty) */
  dim?: boolean;
  /** no cast shadow */
  flat?: boolean;
  /** brass corner brackets (wood) */
  iron?: boolean;
}

/** a painted panel: its canvas at device resolution, the logical size and the shadow margin around it */
export interface Panel {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  /** logical px of canvas around the panel on each side (for the cast shadow) */
  m: number;
  k: number;
}

// ------------------------------------------------------------------ noise
const PERM = new Uint8Array(512);
{
  let s = 1234567;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
function vn(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (i: number, j: number) => PERM[(PERM[(xi + i) & 255] + yi + j) & 255] / 255;
  const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, o = 3) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vn(x * f, y * f);
    n += a;
    a *= 0.5;
    f *= 2.07;
  }
  return s / n;
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sst = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
type RGB = [number, number, number];
const hex = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const css = (c: RGB, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

const INK: RGB = hex(PAL.ink);

// ------------------------------------------------------------------ outlines
/** the panel's outline (logical px, clockwise from the top-left), deckled by `deckle` px */
function outline(w: number, h: number, shape: PanelShape, r: number, deckle: number, seed: number) {
  const pts: [number, number][] = [];
  const R = shape === 'capsule' ? h / 2 : Math.min(r, w / 2, h / 2);
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5));
    for (let i = 1; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  };
  // a corner is cut straight (a chamfer), never rounded: no circles in the UI (docs/STYLE.md)
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    const x0 = cx + Math.cos(a0) * R, y0 = cy + Math.sin(a0) * R, x1 = cx + Math.cos(a1) * R, y1 = cy + Math.sin(a1) * R;
    pts.push([x0, y0]);
    line(x0, y0, x1, y1);
    pts.push([x1, y1]);
  };
  if (shape === 'ribbon') {
    // a ribbon tab with a swallowtail notch cut in each end
    const n = Math.min(h * 0.4, 5);
    pts.push([0, 0]);
    line(0, 0, w, 0);
    pts.push([w, 0], [w - n, h / 2], [w, h]);
    line(w, h, 0, h);
    pts.push([0, h], [n, h / 2]);
  } else if (shape === 'tag') {
    // a luggage tag: the left end cut at both corners
    const c = Math.min(h * 0.32, 6);
    pts.push([c, 0]);
    line(c, 0, w - R, 0);
    arc(w - R, R, -Math.PI / 2, 0);
    line(w, R, w, h - R);
    arc(w - R, h - R, 0, Math.PI / 2);
    line(w - R, h, c, h);
    pts.push([c, h], [0, h - c]);
    line(0, h - c, 0, c);
    pts.push([0, c]);
  } else {
    arc(R, R, Math.PI, Math.PI * 1.5);
    line(R, 0, w - R, 0);
    arc(w - R, R, -Math.PI / 2, 0);
    line(w, R, w, h - R);
    arc(w - R, h - R, 0, Math.PI / 2);
    line(w - R, h, R, h);
    arc(R, h - R, Math.PI / 2, Math.PI);
    line(0, h - R, 0, R);
  }
  if (deckle > 0) {
    // pull the edge in by a torn, fibrous amount (never out: the panel keeps its size)
    const cx = w / 2, cy = h / 2;
    let t = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      const j = pts[(i + 1) % pts.length];
      t += Math.hypot(j[0] - x, j[1] - y);
      const n = fbm(t * 0.11 + seed * 7.1, seed * 3.3, 3) * 0.8 + vn(t * 0.9, seed) * 0.2;
      const d = deckle * sst(0.35, 0.85, n);
      const dx = cx - x, dy = cy - y, l = Math.hypot(dx, dy) || 1;
      pts[i] = [x + (dx / l) * d, y + (dy / l) * d];
    }
  }
  return pts;
}

function pathOf(c: CanvasRenderingContext2D, pts: [number, number][], k: number, ox: number, oy: number) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo((x + ox) * k, (y + oy) * k) : c.moveTo((x + ox) * k, (y + oy) * k)));
  c.closePath();
}

/** an inked line along a polyline: heavier where it faces away from the light, with pressure and a hand wobble */
function inkLine(c: CanvasRenderingContext2D, pts: [number, number][], k: number, ox: number, oy: number, w0: number, w1: number, col: RGB, alpha: number, seed: number, closed = true, gaps = 0) {
  const n = pts.length;
  let t = 0;
  c.lineCap = 'round';
  c.strokeStyle = css(col, alpha);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    t += l;
    if (gaps > 0 && vn(t * 0.09 + seed * 5.3, seed) < gaps) continue;
    // outward normal of a clockwise outline (screen y down) is (dy, -dx)
    const nx = dy / l, ny = -dx / l;
    const side = sst(-0.6, 0.8, nx * 0.6 + ny * 0.8);
    const press = 0.82 + 0.36 * vn(t * 0.07 + seed * 2.1, seed * 0.7);
    const wob = (vn(t * 0.15 + seed, 9.1) - 0.5) * 0.35;
    c.lineWidth = Math.max(0.6, (w0 + (w1 - w0) * side) * press * k);
    c.beginPath();
    c.moveTo((a[0] + ox + nx * wob) * k, (a[1] + oy + ny * wob) * k);
    c.lineTo((b[0] + ox + nx * wob) * k, (b[1] + oy + ny * wob) * k);
    c.stroke();
  }
}

/** a painted rivet / nail head (logical centre, radius) */
function rivet(c: CanvasRenderingContext2D, x: number, y: number, r: number, k: number, base: RGB, hi: RGB) {
  const g = c.createRadialGradient((x - r * 0.35) * k, (y - r * 0.4) * k, r * 0.1 * k, x * k, y * k, r * k);
  g.addColorStop(0, css(hi));
  g.addColorStop(0.45, css(base));
  g.addColorStop(1, css(mul(base, 0.45)));
  c.fillStyle = g;
  // a lozenge nail head (no round UI)
  c.beginPath();
  c.moveTo(x * k, (y - r) * k);
  c.lineTo((x + r) * k, y * k);
  c.lineTo(x * k, (y + r) * k);
  c.lineTo((x - r) * k, y * k);
  c.closePath();
  c.fill();
  c.lineWidth = Math.max(0.6, 0.55 * k);
  c.strokeStyle = css(INK, 0.85);
  c.stroke();
}

// ------------------------------------------------------------------ surfaces (logical coords u, v in a w x h panel)
type Surface = (u: number, v: number, w: number, h: number, edge: number, seed: number) => RGB;

const PARCH: Surface = (u, v, w, h, edge, s) => {
  const big = fbm(u / 46 + s, v / 46 - s, 3);
  let c = mix(hex(0xf6e9c8), hex(0xe4cc9a), sst(0.3, 0.75, big));
  // foxing: a few soft brown spots
  const fox = fbm(u / 11 + s * 3, v / 11 + 7, 2);
  c = mix(c, hex(0xc9a068), sst(0.66, 0.8, fox) * 0.4);
  // fibres along the sheet and a fine tooth
  const fib = vn(u * 0.75 + s, v * 0.11) - 0.5;
  const tooth = vn(u * 2.3, v * 2.3 + s) - 0.5;
  c = mul(c, 1 + fib * 0.07 + tooth * 0.05);
  // the edge browned and a little burnt
  const burn = Math.pow(1 - clamp01(edge / 7), 2);
  c = mix(c, hex(0xb4834a), burn * 0.55);
  c = mix(c, hex(0x6a3e1c), Math.pow(1 - clamp01(edge / 2.2), 2) * 0.5);
  return c;
};
const LINEN: Surface = (u, v, w, h, edge, s) => {
  let c = mix(hex(0xf0e2c2), hex(0xdcc69a), fbm(u / 30 + s, v / 30, 2));
  // a woven tooth: warp and weft
  const wv = (Math.sin(u * 2.1 + vn(u * 0.3, v) * 2) * 0.5 + 0.5) * (Math.sin(v * 2.1 + vn(u, v * 0.3) * 2) * 0.5 + 0.5);
  c = mul(c, 0.96 + wv * 0.07);
  c = mix(c, hex(0xa87a46), Math.pow(1 - clamp01(edge / 5), 2) * 0.45);
  return c;
};
const WOOD: Surface = (u, v, w, h, edge, s) => {
  const warp = fbm(u / 34 + s, v / 7, 3) * 9;
  const ring = Math.sin((v + warp) * 1.05) * 0.5 + 0.5;
  let c = mix(hex(0x6a3f20), hex(0x9c6a3c), ring * 0.65 + fbm(u / 60, v / 20 + s, 2) * 0.35);
  const streak = vn(u * 0.12 + s, v * 1.6) - 0.5;
  c = mul(c, 1 + streak * 0.16);
  // a knot now and then
  const kx = ((s * 37) % 1) * w * 0.8 + w * 0.1, ky = h * (0.3 + ((s * 53) % 1) * 0.4);
  const kd = Math.hypot((u - kx) / 4.5, (v - ky) / 2.2);
  if (kd < 1.4) c = mix(c, hex(0x3e2210), (1 - kd / 1.4) * 0.65);
  // painted bevel: a lit top edge, a dark bottom one
  c = mix(c, hex(0xd29a5e), sst(2.6, 0.4, v) * 0.5);
  c = mix(c, hex(0x2e1808), sst(h - 3.2, h - 0.4, v) * 0.55);
  c = mix(c, hex(0x2e1808), Math.pow(1 - clamp01(edge / 2), 2) * 0.35);
  return c;
};
const BRASS: Surface = (u, v, w, h, edge, s) => {
  const t = v / Math.max(1, h);
  // a painted cylinder sheen in soft steps
  const sheen = 0.5 + 0.5 * Math.cos((t - 0.3) * Math.PI * 1.7);
  const q = Math.floor(sheen * 4) / 4 + sst(0.3, 0.7, (sheen * 4) % 1) / 4;
  let c = q < 0.5 ? mix(hex(0x6a4818), hex(0xbc8c3c), q * 2) : mix(hex(0xbc8c3c), hex(0xf6dc96), (q - 0.5) * 2);
  const brush = vn(u * 0.08 + s, v * 2.4) - 0.5;
  c = mul(c, 1 + brush * 0.12);
  c = mix(c, hex(0x4a3010), Math.pow(1 - clamp01(edge / 1.6), 2) * 0.5);
  return c;
};
const STONE: Surface = (u, v, w, h, edge, s) => {
  let c = mix(hex(0xe2c48e), hex(0xc8a06a), fbm(u / 24 + s, v / 9, 3));
  const strata = Math.sin(v * 0.9 + fbm(u / 20, v / 5) * 6) * 0.5 + 0.5;
  c = mul(c, 0.95 + strata * 0.07);
  const pore = vn(u * 1.7 + s * 9, v * 1.7);
  if (pore > 0.84) c = mix(c, hex(0x8a6236), (pore - 0.84) * 4);
  c = mix(c, hex(0x8a6236), Math.pow(1 - clamp01(edge / 3), 2) * 0.4);
  return c;
};
const BONE: Surface = (u, v, w, h, edge) => {
  const lip = h - Math.max(3.2, h * 0.24);
  let c = v > lip ? mix(hex(0xcab68c), hex(0x9e8660), sst(lip, h, v)) : mix(hex(0xfbf3de), hex(0xe6d8b6), sst(0, lip, v));
  c = mul(c, 1 + (vn(u * 1.3, v * 1.3) - 0.5) * 0.06);
  if (Math.abs(v - lip) < 0.6) c = mix(c, hex(0x8a7450), 0.6);
  c = mix(c, hex(0x8a7450), Math.pow(1 - clamp01(edge / 1.5), 2) * 0.35);
  return c;
};
const LEATHER: Surface = (u, v, w, h, edge, s) => {
  let c = mix(hex(0x5a2e16), hex(0x7e4624), fbm(u / 18 + s, v / 18, 3));
  const peb = vn(u * 1.1 + s, v * 1.1);
  c = mul(c, 0.9 + peb * 0.18);
  c = mix(c, hex(0xa86a3a), sst(2.2, 0.3, v) * 0.35);
  c = mix(c, hex(0x24100a), Math.pow(1 - clamp01(edge / 2.2), 2) * 0.5);
  return c;
};
const RIBBON: Surface = (u, v, w, h, edge, s) => {
  // red grosgrain: fine cross ribs, a soft sheen along the middle, darker folded edges
  const t = v / Math.max(1, h);
  let c = mix(hex(0x7a1410), hex(0xc0281c), 0.5 + 0.5 * Math.cos((t - 0.38) * Math.PI * 1.6));
  c = mix(c, hex(0xe8584a), sst(0.25, 0.45, t) * sst(0.62, 0.45, t) * 0.35);
  const rib = Math.sin(u * 2.6 + vn(u * 0.2 + s, v * 0.4) * 1.5) * 0.5 + 0.5;
  c = mul(c, 0.93 + rib * 0.1);
  c = mix(c, hex(0x3a0604), Math.pow(1 - clamp01(edge / 1.8), 2) * 0.55);
  return c;
};
const WELL: Surface = (u, v, w, h, edge, s) => {
  // a brass rim round a leather-lined well with an inner shadow
  if (edge < 2.4) return BRASS(u, v, w, h, edge + 0.4, s);
  const d = edge - 2.4;
  let c = mix(hex(0x1e120a), hex(0x4a2e1a), sst(0, 9, d) * (0.6 + 0.4 * fbm(u / 9 + s, v / 9, 2)));
  c = mul(c, 0.92 + vn(u * 1.2, v * 1.2 + s) * 0.14);
  c = mix(c, hex(0x120a06), sst(3, 0, d) * 0.5);
  return c;
};
const SOCKET: Surface = (u, v, w, h, edge, s) => {
  if (edge < 2.2) return BRASS(u, v, w, h, edge + 0.4, s);
  const d = edge - 2.2;
  let c = mix(hex(0x2a1a10), hex(0x5a3a22), sst(0, 7, d) * (0.6 + 0.4 * fbm(u / 7 + s, v / 7, 2)));
  c = mul(c, 0.93 + (vn(u * 0.4 + s, v * 2.2) - 0.5) * 0.12 + 0.06);
  return mix(c, hex(0x120a06), sst(2.5, 0, d) * 0.5);
};
const ENAMEL = (a: number, b: number, rim: number): Surface => (u, v, w, h, edge, s) => {
  if (edge < 2.2) return mix(hex(rim), hex(0x1a0806), sst(2.2, 0, edge) * 0.4);
  let c = mix(hex(a), hex(b), sst(0, h, v) * 0.8 + fbm(u / 20 + s, v / 20, 2) * 0.2);
  c = mul(c, 0.96 + (vn(u * 1.6, v * 1.6) - 0.5) * 0.08);
  return c;
};

const LOOK: Record<PanelKind, { surf: Surface; deckle: number; r: number; ink: [number, number]; rule?: number }> = {
  parch: { surf: PARCH, deckle: 1.6, r: 2, ink: [0.65, 1.5], rule: 3.2 },
  linen: { surf: LINEN, deckle: 0.9, r: 2, ink: [0.6, 1.3] },
  wood: { surf: WOOD, deckle: 0, r: 2.5, ink: [0.8, 1.7] },
  brass: { surf: BRASS, deckle: 0, r: 2, ink: [0.7, 1.5] },
  stone: { surf: STONE, deckle: 0.4, r: 3, ink: [0.8, 1.7] },
  key: { surf: BONE, deckle: 0, r: 3, ink: [0.75, 1.45] },
  slot: { surf: WELL, deckle: 0, r: 4, ink: [0.8, 1.6] },
  socket: { surf: SOCKET, deckle: 0, r: 3.5, ink: [0.75, 1.5] },
  leather: { surf: LEATHER, deckle: 0, r: 3, ink: [0.75, 1.5] },
  night: { surf: ENAMEL(0x18204a, 0x2a3a7a, 0x8a1a14), deckle: 0, r: 3, ink: [0.8, 1.7] },
  dawn: { surf: ENAMEL(0x4a2c0c, 0x7a4a14, 0xd6a64c), deckle: 0, r: 3, ink: [0.8, 1.7] },
  ribbon: { surf: RIBBON, deckle: 0.3, r: 1, ink: [0.6, 1.3] },
};

// ------------------------------------------------------------------ the painter
const cache = new Map<string, Panel>();

// ------------------------------------------------------------------ the pixel pass
// The panels and the item illustrations (ui/ItemArt) end on the UI's pixel grid: one pixel per
// UI px (uiScale(): 2-3 screen px), crisp, nearest-neighbour. Colours snap to a limited palette
// (24 hues, 6 saturations, 9 lightness bands); the shading between bands takes a light 4x4
// ordered dither, the ink never does; edges are hard, the cast shadow a dithered half-tone.
const SS = 3;
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
/** the ordered-dither threshold at a pixel (-0.5..0.5) */
export const bayer = (x: number, y: number) => BAYER4[((y & 3) << 2) | (x & 3)];
const BANDS = 8;
/** snap a colour (0..255) to the palette; `dz` (bands) dithers its lightness */
export function paletteRGB(r: number, g: number, b: number, dz: number, out: number[]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let L = (mx + mn) / 2;
  const d = mx - mn;
  let S = d < 1e-4 ? 0 : d / (1 - Math.abs(2 * L - 1));
  let Hh = 0;
  if (d >= 1e-4) Hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  Hh = (Math.round((Hh / 6) * 24) % 24) / 24;
  S = Math.round(Math.min(1, S) * 6) / 6;
  L = Math.max(0, Math.min(BANDS, Math.round(L * BANDS + dz))) / BANDS;
  const C = (1 - Math.abs(2 * L - 1)) * S, X = C * (1 - Math.abs(((Hh * 6) % 2) - 1)), m0 = L - C / 2;
  const sx = Math.floor(Hh * 6) % 6;
  const rgb = sx === 0 ? [C, X, 0] : sx === 1 ? [X, C, 0] : sx === 2 ? [0, C, X] : sx === 3 ? [0, X, C] : sx === 4 ? [X, 0, C] : [C, 0, X];
  out[0] = (rgb[0] + m0) * 255;
  out[1] = (rgb[1] + m0) * 255;
  out[2] = (rgb[2] + m0) * 255;
  return out;
}
const _q = [0, 0, 0];
/**
 * The pixel pass over an image already at its pixel size: hard edges (alpha >= 0.45 opaque), a translucent
 * rim or soft shadow as a dithered half-tone of `shadowA`, colours on the palette with a light dither in
 * the shading (not in ink-dark pixels: lightness under `inkL`).
 */
export function pixelPass(d: Uint8ClampedArray, w: number, h: number, o: { dither?: number; inkL?: number; shadowA?: number } = {}) {
  const dith = o.dither ?? 0.55, inkL = o.inkL ?? 0.2, sA = o.shadowA ?? 0.42;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = d[i + 3] / 255;
      if (a <= 0.02) {
        d[i + 3] = 0;
        continue;
      }
      if (a < 0.45) {
        // half-tone: the soft part as a dither pattern of one flat translucent ink
        const on = a / sA + bayer(x, y) * 0.9 > 0.62;
        d[i] = 30;
        d[i + 1] = 16;
        d[i + 2] = 8;
        d[i + 3] = on ? Math.round(sA * 255) : 0;
        continue;
      }
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const Lm = (Math.max(r, g, b) + Math.min(r, g, b)) / 510;
      paletteRGB(r, g, b, Lm < inkL ? 0 : bayer(x, y) * dith, _q);
      d[i] = _q[0];
      d[i + 1] = _q[1];
      d[i + 2] = _q[2];
      d[i + 3] = 255;
    }
}
/** the surface (painted at SS px per UI px) and its ink layer onto the UI pixel grid, out at `k` device px per UI px */
function pixelPanel(surf: HTMLCanvasElement, ink: HTMLCanvasElement, W: number, H: number, k: number): HTMLCanvasElement {
  const sd = surf.getContext('2d')!.getImageData(0, 0, surf.width, surf.height).data;
  const id = ink.getContext('2d')!.getImageData(0, 0, ink.width, ink.height).data;
  const SW = surf.width;
  const low = document.createElement('canvas');
  low.width = W;
  low.height = H;
  const lc = low.getContext('2d')!;
  const img = lc.createImageData(W, H);
  const d = img.data;
  // the surface: a premultiplied box filter
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let j = 0; j < SS; j++)
        for (let i = 0; i < SS; i++) {
          const X = x * SS + i, Y = y * SS + j;
          if (X >= SW || Y >= surf.height) continue;
          const q = (Y * SW + X) * 4, al = sd[q + 3];
          r += sd[q] * al;
          g += sd[q + 1] * al;
          b += sd[q + 2] * al;
          a += al;
          n++;
        }
      const o = (y * W + x) * 4;
      if (a > 0) {
        d[o] = r / a;
        d[o + 1] = g / a;
        d[o + 2] = b / a;
      }
      d[o + 3] = n ? a / n : 0;
    }
  pixelPass(d, W, H);
  // the ink: a pixel is inked when a third of it is under a stroke, in the stroke's own strength
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, cov = 0, mx = 0, n = 0, sa = 0;
      for (let j = 0; j < SS; j++)
        for (let i = 0; i < SS; i++) {
          const X = x * SS + i, Y = y * SS + j;
          if (X >= SW || Y >= ink.height) continue;
          const q = (Y * SW + X) * 4, al = id[q + 3];
          n++;
          if (al < 26) continue;
          cov++;
          sa += al;
          r += id[q] * al;
          g += id[q + 1] * al;
          b += id[q + 2] * al;
          mx = Math.max(mx, al);
        }
      if (!n || cov / n < 0.34) continue;
      const o = (y * W + x) * 4;
      // the stroke's colour (its premultiplied mean), over what is under it
      const cr = r / Math.max(1, sa), cg = g / Math.max(1, sa), cb = b / Math.max(1, sa);
      paletteRGB(cr, cg, cb, 0, _q);
      const A = mx / 255, U = d[o + 3] / 255;
      d[o] = _q[0] * A + d[o] * (1 - A);
      d[o + 1] = _q[1] * A + d[o + 1] * (1 - A);
      d[o + 2] = _q[2] * A + d[o + 2] * (1 - A);
      d[o + 3] = Math.round(Math.min(1, A + U * (1 - A)) * 255);
    }
  lc.putImageData(img, 0, 0);
  // out at device resolution, nearest neighbour
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(W * k);
  cv.height = Math.ceil(H * k);
  const c = cv.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(low, 0, 0, cv.width, cv.height);
  return cv;
}

/** a painted panel `w` x `h` logical px at `k` device px per logical px (cached) */
export function panel(kind: PanelKind, w: number, h: number, k: number, o: PanelOpts = {}): Panel {
  w = Math.max(4, Math.round(w));
  h = Math.max(4, Math.round(h));
  k = Math.max(1, Math.round(k * 4) / 4);
  const seed = o.seed ?? 1;
  const shape = o.shape ?? 'rect';
  const key = `${kind}|${w}|${h}|${k}|${seed}|${shape}|${o.r ?? ''}|${o.lit ? 1 : 0}|${o.dim ? 1 : 0}|${o.flat ? 1 : 0}|${o.iron ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // painted at SS px per UI px, then laid on the UI pixel grid (pixelPanel)
  const kOut = k;
  k = SS;
  const L = LOOK[kind];
  const m = o.flat ? 1 : 4;
  const W = Math.ceil((w + m * 2) * k), H = Math.ceil((h + m * 2) * k);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  // the ink goes on its own layer: it lands on the pixel grid as clean, stepped lines
  const icv = document.createElement('canvas');
  icv.width = W;
  icv.height = H;
  const ic = icv.getContext('2d')!;
  const pts = outline(w, h, shape, o.r ?? L.r, L.deckle, seed);
  // the cast shadow (light from the upper left)
  if (!o.flat) {
    // (the shadow alone: the shape is drawn far off the canvas and only its shadow lands here)
    c.save();
    c.shadowColor = 'rgba(22,10,4,0.42)';
    c.shadowBlur = 2.4 * k;
    c.shadowOffsetX = W * 4 + 1.1 * k;
    c.shadowOffsetY = 1.8 * k;
    c.translate(-W * 4, 0);
    pathOf(c, pts, k, m, m);
    c.fillStyle = '#000';
    c.fill();
    c.restore();
  }
  // the surface, painted pixel by pixel inside a soft mask
  const mk = document.createElement('canvas');
  mk.width = W;
  mk.height = H;
  const mc = mk.getContext('2d')!;
  pathOf(mc, pts, k, m, m);
  mc.fillStyle = '#fff';
  mc.fill();
  const mask = mc.getImageData(0, 0, W, H).data;
  const img = mc.createImageData(W, H);
  const d = img.data;
  const lit = o.lit ? 1.12 : 1, dim = o.dim ? 0.62 : 1;
  const cap = shape === 'capsule' ? h / 2 : Math.min(o.r ?? L.r, w / 2, h / 2);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const a = mask[i + 3];
      if (!a) continue;
      const u = x / k - m, v = y / k - m;
      // distance to the edge (rounded-rect estimate)
      let edge = Math.min(u, v, w - u, h - v);
      const ex = Math.max(cap - u, u - (w - cap), 0), ey = Math.max(cap - v, v - (h - cap), 0);
      if (ex > 0 && ey > 0) edge = Math.min(edge, cap - Math.hypot(ex, ey));
      else if (shape === 'capsule' && ex > 0) edge = Math.min(edge, cap - Math.hypot(ex, v - h / 2));
      const col = L.surf(u, v, w, h, Math.max(0, edge), seed * 0.618 + 0.3);
      d[i] = Math.min(255, col[0] * lit * dim);
      d[i + 1] = Math.min(255, col[1] * lit * dim);
      d[i + 2] = Math.min(255, col[2] * lit * dim * (o.dim ? 1.05 : 1));
      d[i + 3] = a;
    }
  mc.putImageData(img, 0, 0);
  c.drawImage(mk, 0, 0);
  // details
  if (L.rule) {
    // a hand-ruled border inside the edge, broken here and there
    const inner = outline(w - L.rule * 2, h - L.rule * 2, shape, Math.max(1, (o.r ?? L.r) - 1), 0, seed);
    inkLine(ic, inner, k, m + L.rule, m + L.rule, 0.45, 0.7, hex(0x6a4022), 0.55, seed + 3, true, 0.22);
  }
  if (kind === 'wood' && o.iron) {
    // brass corner brackets with rivets
    const br = Math.min(7, h * 0.42);
    for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]] as [number, number, number, number][]) {
      const bp: [number, number][] = [[cx, cy], [cx + sx * br, cy], [cx + sx * br * 0.55, cy + sy * 2.2], [cx + sx * 2.2, cy + sy * 2.2], [cx + sx * 2.2, cy + sy * br * 0.55], [cx, cy + sy * br]];
      const g = c.createLinearGradient((cx + m) * k, (cy + m) * k, (cx + m + sx * br) * k, (cy + m + sy * br) * k);
      g.addColorStop(0, css(hex(0xf2d488)));
      g.addColorStop(1, css(hex(0x8a6224)));
      c.fillStyle = g;
      pathOf(c, bp, k, m, m);
      c.fill();
      inkLine(ic, bp, k, m, m, 0.5, 0.8, INK, 0.8, seed + cx, true);
      rivet(c, cx + m + sx * 2.6, cy + m + sy * 2.6, 0.95, k, hex(0xb8883a), hex(0xfff0c0));
    }
  }
  if (kind === 'brass' && w > 18) for (const rx of [3.2, w - 3.2]) rivet(c, rx + m, h / 2 + m, Math.min(1.3, h * 0.16), k, hex(0x9a7028), hex(0xfff2c4));
  if (kind === 'leather') {
    // saddle stitching just inside the edge
    c.strokeStyle = css(hex(0xd8b47a), 0.85);
    c.lineWidth = Math.max(0.7, 0.6 * k);
    c.setLineDash([2 * k, 1.6 * k]);
    const st = outline(w - 4.4, h - 4.4, shape, Math.max(1, (o.r ?? L.r) - 2), 0, seed);
    pathOf(c, st, k, m + 2.2, m + 2.2);
    c.stroke();
    c.setLineDash([]);
  }
  if (kind === 'slot' || kind === 'socket') {
    const inner = outline(w - 4.6, h - 4.6, shape, Math.max(1, (o.r ?? L.r) - 2.2), 0, seed);
    inkLine(ic, inner, k, m + 2.3, m + 2.3, 0.9, 0.5, INK, 0.75, seed + 5, true);
  }
  if (kind === 'key') {
    // the light catching the cap's top edge
    c.strokeStyle = css(hex(0xffffff), 0.7);
    c.lineWidth = 0.6 * k;
    c.beginPath();
    c.moveTo((m + 2.4) * k, (m + 1.3) * k);
    c.lineTo((m + w - 2.4) * k, (m + 1.3) * k);
    c.stroke();
  }
  if (kind === 'night' || kind === 'dawn') {
    const inner = outline(w - 4.4, h - 4.4, shape, Math.max(1, (o.r ?? L.r) - 2), 0, seed);
    inkLine(ic, inner, k, m + 2.2, m + 2.2, 0.5, 0.8, kind === 'night' ? hex(0xd8a050) : hex(0xfff0c0), 0.6, seed + 2, true, 0.12);
  }
  // the inked contour last
  inkLine(ic, pts, k, m, m, L.ink[0], L.ink[1], INK, 0.95, seed);
  const p: Panel = { cv: pixelPanel(cv, icv, w + m * 2, h + m * 2, kOut), w, h, m, k: kOut };
  cache.set(key, p);
  if (cache.size > 400) cache.delete(cache.keys().next().value!);
  return p;
}

/** draw a panel with its top-left at (x, y) in the context's logical units; `sx` squashes it horizontally about its centre */
export function drawPanel(c: CanvasRenderingContext2D, p: Panel, x: number, y: number, alpha = 1, sx = 1) {
  if (alpha <= 0.01) return;
  const a = c.globalAlpha;
  c.globalAlpha = a * alpha;
  const sm = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false; // crisp pixels (pixelPanel)
  const W = (p.w + p.m * 2) * Math.abs(sx);
  c.drawImage(p.cv, x + (p.w * (1 - Math.abs(sx))) / 2 - p.m * Math.abs(sx), y - p.m, W, p.h + p.m * 2);
  c.imageSmoothingEnabled = sm;
  c.globalAlpha = a;
}

/** a soft four-point glint (sparkles round a reveal), in logical px */
export function glint(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
  c.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
  c.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
  c.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r);
  c.fill();
}

/**
 * The UI's css px per UI px, from the window: about 360 UI px of height on any screen (1 in a small
 * window, 2 at 720p, 3 at 1080p and up), never so large that the screen is under ~560 UI px wide.
 * Every 2D UI layer (HUD, shop, unlock card, QTEs, DOM pieces) uses it, so type and panels scale
 * down together on small screens instead of crowding them.
 */
export function uiScale() {
  const w = window.innerWidth || 1280, h = window.innerHeight || 720;
  const s = Math.min(Math.floor(h / 360 + 0.25), Math.floor(w / 560 + 0.15));
  return Math.max(1, Math.min(3, s));
}

/** device px per logical UI px for a UI drawn at `scale` css px per UI px */
export function uiK(scale: number) {
  return scale * Math.min(2, Math.max(1, window.devicePixelRatio || 1));
}

// ------------------------------------------------------------------ key caps
const keyCache = new Map<string, Panel>();
/**
 * A key cap 16 UI px tall: the Blender kit's carved one (an ivory cap in a brass bezel, its label cut in 3D
 * Alagard ink; KitBake.key) once the kit has loaded, the painted bone cap only until then.
 */
export function inkKey(label: string, k: number, lit = false): Panel {
  const kp = KitBake.key(label, 16, k, lit);
  if (kp) return kp;
  const ck = label + '|' + k + '|' + (lit ? 1 : 0);
  const hit = keyCache.get(ck);
  if (hit) return hit;
  const tw = Math.ceil(pixelTextWidth(label, 16));
  const w = Math.max(14, tw + 9), h = 16;
  const base = panel('key', w, h, k, { seed: label.length + 2, lit });
  const cv = document.createElement('canvas');
  cv.width = base.cv.width;
  cv.height = base.cv.height;
  const c = cv.getContext('2d')!;
  c.drawImage(base.cv, 0, 0);
  c.setTransform(base.k, 0, 0, base.k, base.m * base.k, base.m * base.k);
  c.imageSmoothingEnabled = false;
  pixelText(c, label, w / 2, -1, { size: 16, color: '#3a200e', align: 'center' });
  const p: Panel = { ...base, cv };
  keyCache.set(ck, p);
  return p;
}
