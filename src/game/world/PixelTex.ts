// Pixel-art material textures for the big-block look: crisp, nearest-filtered
// tiles synthesised once at load from tileable noise, cellular patterns, grain,
// bedding, erosion and mortar layouts (no hand-drawn pictures). Every layer is a
// 128 x 128 tile laid out in world space at 16 texels per metre (one tile = 8 m):
// Minecraft proportions, so a 1 m terrain block shows 16 x 16 texels, planks are
// four texels wide and the grid of stones and flagstones lines up with the blocks.
//
// Texels store a per-channel colour RATIO (texel / material reference colour, /4):
// the shaders multiply the surface's own colour (vertex colour: palette, AO,
// strata, patches, paint) by the ratio, so one texture serves every tint of a
// material and the hand-placed colour of a model survives underneath.
import * as THREE from 'three';
import { GLYPHS } from '../models/enemies/sdf';

export const PX_SIZE = 128;
export const PX_PER_M = 16;
/** texture layers */
export const PX = {
  SAND: 0,
  SAND_SIDE: 1,
  PACKED: 2,
  ROCK_TOP: 3,
  ROCK_SIDE: 4,
  TILE_TOP: 5,
  TILE_SIDE: 6,
  DIRT_TOP: 7,
  DIRT_SIDE: 8,
  GRASS_TOP: 9,
  GRASS_SIDE: 10,
  MUD: 11,
  // building / prop surfaces
  WOOD: 12,
  BRICK: 13,
  ADOBE: 14,
  ROCK: 15,
  METAL: 16,
  CLOTH: 17,
  BARK: 18,
  CACTUS: 19,
  /** rock-cut limestone inscribed with sunken-relief hieroglyph columns (tombs, shrines, columns) */
  HIERO: 20,
  /** the cave's raw sedimentary rock: walls (beds that pinch out, offset joints), floors and vault, flagstones */
  CAVE_SIDE: 21,
  CAVE_TOP: 22,
  CAVE_FLAG: 23,
  /** the world's timber buildings: lapped clapboard (shadow lines, staggered butt joints, warped and missing boards) */
  SIDING: 24,
  /** corrugated roofing iron: lapped 1 m sheets, screws on the purlins, dull galvanising, rust blooms and runs */
  TIN: 25,
  /** cut sandstone ashlar: drafted margins round claw-tooled or pecked faces, chipped arrises, streaks */
  ASHLAR: 26,
  /** sun-dried mud brick in thick recessed mortar: rounded arrises, straw, rain hollows, plaster scraps */
  MUDBRICK: 27,
  /** planed trim boards: corner boards, window and door casings, caps */
  TRIM: 28,
  /** weathered wall boards for close-up sets (the results wall, at 64 texels a metre on a scaled mesh): seamless
   *  across u (the model cuts the boards), grain round ringed knots, splits, nail holes weeping rust, silvering */
  BOARD: 29,
} as const;
export const PX_LAYERS = 30;

const S = PX_SIZE;
type RGB = [number, number, number];

// ------------------------------------------------------------------ colour + noise kit
const s2l = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
function linHex(h: number): RGB {
  return [s2l((h >> 16) & 255), s2l((h >> 8) & 255), s2l(h & 255)];
}
/** integer hash -> [0, 1) */
function ih(x: number, y: number, s: number) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const wrap = (v: number, p: number) => ((v % p) + p) % p;
const sm = (t: number) => t * t * (3 - 2 * t);
/** periodic value noise (period S), lattice spacing cx x cy texels, 0..1 */
function vn(x: number, y: number, cx: number, cy: number, seed: number) {
  const px = S / cx, py = S / cy;
  const gx = x / cx, gy = y / cy;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = sm(gx - ix), fy = sm(gy - iy);
  const a = ih(wrap(ix, px), wrap(iy, py), seed), b = ih(wrap(ix + 1, px), wrap(iy, py), seed);
  const c = ih(wrap(ix, px), wrap(iy + 1, py), seed), d = ih(wrap(ix + 1, px), wrap(iy + 1, py), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** periodic fbm 0..1 (octaves of lattice spacing c, c/2, c/4 ...) */
function fbm(x: number, y: number, seed: number, c = 32, oct = 4, aniso = 1) {
  let s = 0, n = 0, a = 1;
  for (let i = 0; i < oct && c >= 1; i++) {
    s += a * vn(x, y, c, Math.max(1, c * aniso), seed + i * 17);
    n += a;
    a *= 0.5;
    c /= 2;
  }
  return s / n;
}
/** periodic cellular noise: nearest / second-nearest feature distance (texels), owner cell id */
function cell(x: number, y: number, c: number, seed: number) {
  const p = S / c;
  const ix = Math.floor(x / c), iy = Math.floor(y / c);
  let f1 = 1e9, f2 = 1e9, id = 0, fx = 0, fy = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j;
      const wx = wrap(cx, p), wy = wrap(cy, p);
      const px = (cx + 0.15 + 0.7 * ih(wx, wy, seed)) * c, py = (cy + 0.15 + 0.7 * ih(wx, wy, seed + 1)) * c;
      const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = wx + wy * 977;
        fx = x + 0.5 - px;
        fy = y + 0.5 - py;
      } else if (d < f2) f2 = d;
    }
  return { f1, f2, id, dx: fx, dy: fy };
}
const pick = (t: readonly number[], v: number) => t[Math.max(0, Math.min(t.length - 1, Math.floor(v * t.length)))];

/** a tile authored as sRGB hex colours, normalised against the material's reference colour */
function fromHex(gen: (x: number, y: number) => number, ref: number): Float32Array {
  const out = new Float32Array(S * S * 3);
  const r = linHex(ref);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const c = linHex(gen(x, y));
      const o = (x + y * S) * 3;
      out[o] = c[0] / r[0];
      out[o + 1] = c[1] / r[1];
      out[o + 2] = c[2] / r[2];
    }
  return out;
}
/** a tile authored directly as per-channel multipliers */
function fromMul(gen: (x: number, y: number) => RGB): Float32Array {
  const out = new Float32Array(S * S * 3);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const c = gen(x, y);
      const o = (x + y * S) * 3;
      out[o] = c[0];
      out[o + 1] = c[1];
      out[o + 2] = c[2];
    }
  return out;
}
const M = (v: number, warm = 0): RGB => [v * (1 + warm), v, v * (1 - warm)];

/**
 * Pixel-art pebbles on a cellular lattice: a lit top-left rim, a shaded lower-right
 * rim and a soft cast shadow; returns the colour or -1 where there is no pebble.
 */
function pebble(x: number, y: number, c: number, seed: number, rMin: number, rMax: number, pals: number[][], shadow: number, density = 1): number {
  const w = cell(x, y, c, seed);
  if (ih(w.id, 3, seed) > density) return -1;
  const r = rMin + (rMax - rMin) * ih(w.id, 5, seed);
  // slightly squashed, rotated grains
  const sq = 0.75 + 0.5 * ih(w.id, 7, seed);
  const d = Math.hypot(w.dx, w.dy * sq);
  const pal = pals[Math.floor(ih(w.id, 9, seed) * pals.length)];
  if (d <= r) {
    const l = (w.dx + w.dy) / Math.max(r, 0.8);
    return l < -0.55 ? pal[2] : l > 0.6 ? pal[0] : pal[1];
  }
  // cast shadow down-right
  if (d <= r + 1.1 && w.dx + w.dy > 0.4) return shadow;
  return -1;
}

// ------------------------------------------------------------------ terrain materials
const SAND_T = [0xd4a76c, 0xdfb478, 0xe8c086, 0xf0cc95, 0xf8dcab];
const PEB_SAND = [[0x8f7356, 0xa88a68, 0xc8ad8a], [0x9a5c3e, 0xb4724c, 0xcf9268], [0xc8bca8, 0xe0d6c4, 0xf6efe2], [0x6e6458, 0x887c6c, 0xa69a88]];

/** tiny cockle shells (an old sea floor): a ribbed fan, lit rim up-left, a shadow lip down-right; -1 elsewhere */
const SHELL = [0xfff6ea, 0xf0dcc8, 0xd2ae98, 0xbe8e66];
function shell(x: number, y: number): number {
  const w = cell(x, y, 22, 37);
  if (ih(w.id, 1, 37) > 0.1) return -1;
  const u = ih(w.id, 2, 37) < 0.5 ? -w.dx : w.dx, v = w.dy;
  const R = 1.5 + ih(w.id, 3, 37) * 0.9;
  const e = (u * u) / (R * R) + (v * v) / (R * R * 0.6);
  if (e <= 1 && v <= 0.7) {
    if (u + v < -R * 0.75) return SHELL[0];
    const rib = Math.floor((Math.atan2(u, R * 0.7 - v) + 2) * 2.6) % 2;
    return rib ? SHELL[2] : SHELL[1];
  }
  if (e <= 1.9 && u + v > 0.3 && v > -0.4) return SHELL[3];
  return -1;
}

function sandTop(x: number, y: number) {
  // wind-sorted sand: broad tonal drifts, mottled clusters of light quartz and darker grains,
  // scattered grit and pebbles, now and then a little shell
  const n = fbm(x, y, 11, 32, 3);
  let i = n < 0.4 ? 1 : n < 0.62 ? 2 : 3;
  const g = cell(x, y, 4, 17);
  const gk = ih(g.id, 1, 17);
  if (g.f1 < 1.45) i += gk < 0.34 ? 1 : gk < 0.62 ? -1 : 0;
  // a second, offset layer of grain clumps (mottling at a quarter metre, never single-texel noise)
  const g2 = cell(x, y, 6, 19);
  const gk2 = ih(g2.id, 1, 19);
  if (g2.f1 < 1.2 && gk2 < 0.45) i += gk2 < 0.2 ? 1 : -1;
  i = Math.max(0, Math.min(4, i));
  const c = SAND_T[i];
  // single-texel glints and grit read as confetti at this scale: the terrain shader lays finer, sun-shaded grit and
  // pebbles over the near field (32 px / m) and gathers them in the troughs; the tile keeps the odd larger pebble
  const sh = shell(x, y);
  if (sh >= 0) return sh;
  const p = pebble(x, y, 16, 31, 0.9, 1.4, PEB_SAND, 0xc49860, 0.16);
  return p >= 0 ? p : c;
}
function sandSide(x: number, y: number) {
  // horizontal laminae, gently undulating, with grains
  const wob = (vn(x, y, 32, 32, 5) - 0.5) * 5;
  const b = fbm(0, y + wob, 7, 16, 3, 1) * 0.8 + vn(x, y, 64, 4, 9) * 0.2;
  let i = b < 0.38 ? 0 : b < 0.5 ? 1 : b < 0.64 ? 2 : 3;
  const h = ih(x, y, 13);
  if (h > 0.97) i = Math.min(4, i + 1);
  else if (h < 0.03) i = Math.max(0, i - 1);
  const p = pebble(x, y, 18, 41, 0.6, 1.4, PEB_SAND, -1, 0.35);
  const base = [0xb88a52, 0xc4945c, 0xcfa066, 0xd8ac72, 0xe6be86][i];
  return p >= 0 ? p : base;
}
function packedTop(x: number, y: number) {
  // a sun-baked crust broken into plates, hairline cracks with a lit lip
  const w = cell(x, y, 9, 51);
  const e = w.f2 - w.f1;
  const plate = ih(w.id, 1, 51);
  const T = [0xbd8e56, 0xc89a60, 0xd2a46a, 0xdcb076, 0xe6bd84];
  let c = T[1 + Math.floor(plate * 2.99)];
  const g = ih(x, y, 52);
  if (g > 0.975) c = T[4];
  else if (g < 0.03) c = T[0];
  if (e < 0.85) c = 0x9e7346;
  else if (e < 1.7 && w.dx + w.dy < 0) c = T[4];
  const p = pebble(x, y, 20, 53, 0.6, 1.3, PEB_SAND, -1, 0.3);
  return p >= 0 ? p : c;
}
const ROCK_T = [0x8e6544, 0xa0754f, 0xb4865c, 0xc6996c, 0xd6ad80, 0xe6c294];
function rockTop(x: number, y: number) {
  // sandstone block tops: one stone per 0.5 m block, bevelled joints, cross-bedding, pits
  const bx = Math.floor(x / 16), by = Math.floor(y / 16), lx = x - bx * 16, ly = y - by * 16;
  const k = ih(bx, by, 61);
  if (lx === 0 || ly === 0) return ih(x, y, 66) < 0.15 ? ROCK_T[1] : ROCK_T[0];
  // chipped corners
  if ((lx <= 2 && ly <= 2 && lx + ly <= 3 - Math.floor(k * 2)) || (lx >= 14 && ly >= 14 && lx + ly >= 28 + Math.floor(k * 2))) return ROCK_T[0];
  // slanted cross-bedding laminae, a different set angle per stone
  const sl = 0.3 + k * 0.9;
  const cb = ((ly - lx * sl + vn(x, y, 8, 8, 62) * 2.5 + 64) % 4) < 0.7 && vn(x, y, 16, 16, 65) > 0.45;
  const n = fbm(x, y, 63, 16, 3);
  let i = 2 + Math.floor(k * 2) + (n > 0.64 ? 1 : 0);
  if (cb) i -= 1;
  if (lx === 1 || ly === 1) i += 1;
  if (lx === 15 || ly === 15) i -= 1;
  const pit = cell(x, y, 7, 64);
  if (pit.f1 < 0.75 && ih(pit.id, 1, 64) < 0.5) return ROCK_T[0];
  if (pit.f1 < 1.4 && ih(pit.id, 1, 64) < 0.5 && pit.dx + pit.dy < 0) i += 1;
  return ROCK_T[Math.max(0, Math.min(5, i))];
}
/** course layout: courses ch texels tall, stones `len` +- jit texels long, staggered (periodic over the tile) */
const jointMemo = new Map<number, number[]>();
function coursed(x: number, y: number, ch: number, len: number, jit: number, seed: number) {
  const course = Math.floor(y / ch);
  const ly = y - course * ch;
  const key = seed * 4096 + course * 64 + len;
  let js = jointMemo.get(key);
  if (!js) {
    const start = Math.floor(ih(course, 0, seed) * len);
    js = [start];
    for (let k = 1; ; k++) {
      const L = Math.round(len + (ih(course, k, seed + 1) * 2 - 1) * jit);
      const nx = js[js.length - 1] + L;
      if (nx >= start + S - len * 0.5) break;
      js.push(nx);
    }
    js.push(start + S);
    jointMemo.set(key, js);
  }
  const pos = wrap(x - js[0], S) + js[0];
  let k = 0;
  while (k < js.length - 2 && pos >= js[k + 1]) k++;
  return { course, ly, lx: pos - js[k], L: js[k + 1] - js[k], id: course * 131 + k };
}
function rockSide(x: number, y: number) {
  // stacked sandstone courses (0.25 m), vertical joints per course, bedding laminae, oxide drips
  const c = coursed(x, y, 8, 22, 9, 71);
  const k = ih(c.id, 2, 71);
  if (c.ly === 0) return ROCK_T[0];
  if (c.lx === 0) return ih(x, y, 76) < 0.2 ? ROCK_T[1] : ROCK_T[0];
  const lam = fbm(x, y, 72, 32, 2, 0.25) * 0.75 + vn(x, y, 32, 2, 73) * 0.35;
  let i = 2 + Math.floor(k * 2) + (lam > 0.72 ? 1 : lam < 0.42 ? -1 : 0);
  if (c.ly === 1) i += 1;
  if (c.ly === 7) i -= 1;
  if (c.lx === 1) i += 1;
  if (c.lx === c.L - 1) i -= 1;
  // desert varnish drips from the joint above
  const drip = ih(x, c.course, 74);
  if (drip < 0.025 && c.ly < 2 + drip * 160) return 0x8a5e40;
  const pit = cell(x, y, 6, 75);
  if (pit.f1 < 0.7 && ih(pit.id, 1, 75) < 0.45) return ROCK_T[0];
  return ROCK_T[Math.max(0, Math.min(5, i))];
}
const TILE_T = [0x9c7c56, 0xc4a478, 0xd6b88a, 0xe4c89a, 0xf0d8ae, 0xf8e6c4];
function dressedStone(lx: number, ly: number, L: number, H: number, id: number, x: number, y: number, seed: number, T: number[]) {
  const k = ih(id, 3, seed);
  if (lx === 0 || ly === 0) return T[0];
  // chipped arrises
  if (ih(id, Math.floor((lx + ly * 3) / 3), seed + 9) < 0.06 && (lx === 1 || ly === 1 || lx === L - 1 || ly === H - 1)) return T[0];
  // worn centre, darker rim
  const ex = Math.min(lx, L - lx), ey = Math.min(ly, H - ly);
  const wear = Math.min(ex / (L * 0.5), ey / (H * 0.5));
  const n = fbm(x, y, seed + 4, 16, 3);
  let i = 2 + Math.floor(k * 2.2) + (wear > 0.55 && n > 0.45 ? 1 : 0) + (n < 0.3 ? -1 : 0);
  if (ly === 1 || lx === 1) i += 1;
  if (ly === H - 1 || lx === L - 1) i -= 1;
  // a hairline crack across some stones
  if (k > 0.78) {
    const cx = L * (0.3 + 0.4 * ih(id, 5, seed));
    const along = lx - cx - (ly - H / 2) * (ih(id, 6, seed) - 0.5) * 1.6 - (vn(x, y, 4, 4, seed + 7) - 0.5) * 2.2;
    if (Math.abs(along) < 0.5) return T[0];
  }
  const g = ih(x, y, seed + 8);
  if (g < 0.03) i -= 1;
  else if (g > 0.98) i += 1;
  return T[Math.max(0, Math.min(T.length - 1, i))];
}
function tileTop(x: number, y: number) {
  const c = coursed(x, y, 16, 32, 0, 81);
  return dressedStone(c.lx, c.ly, c.L, 16, c.id, x, y, 81, TILE_T);
}
function tileSide(x: number, y: number) {
  const c = coursed(x, y, 8, 16, 4, 91);
  return dressedStone(c.lx, c.ly, c.L, 8, c.id, x, y, 91, TILE_T);
}
const DIRT_T = [0x7a5638, 0x8e6644, 0xa27652, 0xb48660, 0xc4966e];
const PEB_DIRT = [[0x6a6056, 0x8a7e70, 0xaaa090], [0x7a5034, 0x9a6a46, 0xb88a64], [0x9a8e7e, 0xb8ac98, 0xd4cab6]];
function dirtTop(x: number, y: number) {
  const n = fbm(x, y, 101, 32, 4);
  let i = n < 0.36 ? 1 : n < 0.56 ? 2 : 3;
  const h = ih(x, y, 102);
  if (h > 0.97) i++;
  else if (h < 0.05) i--;
  // dry cracks where the ground is highest
  const w = cell(x, y, 24, 103);
  if (n > 0.55 && w.f2 - w.f1 < 0.8) return DIRT_T[0];
  // twigs and straw
  const t = cell(x, y, 11, 104);
  if (ih(t.id, 1, 104) < 0.22) {
    const a = ih(t.id, 2, 104) * Math.PI;
    const along = t.dx * Math.cos(a) + t.dy * Math.sin(a), across = -t.dx * Math.sin(a) + t.dy * Math.cos(a);
    if (Math.abs(across) < 0.5 && Math.abs(along) < 2.6) return ih(t.id, 3, 104) < 0.5 ? 0xc8a66a : 0x5c3e26;
  }
  const p = pebble(x, y, 9, 105, 0.7, 2.0, PEB_DIRT, DIRT_T[0], 0.55);
  return p >= 0 ? p : DIRT_T[Math.max(0, Math.min(4, i))];
}
function soilSide(x: number, y: number, dark: number) {
  const wob = (vn(x, y, 32, 32, 111) - 0.5) * 4;
  const b = fbm(x, wrap(Math.round(y + wob), S), 112, 32, 3, 0.25);
  let i = b < 0.4 ? 1 : b < 0.6 ? 2 : 3;
  const h = ih(x, y, 113);
  if (h > 0.97) i++;
  else if (h < 0.05) i--;
  i = Math.max(0, Math.min(4, i - dark));
  // fine roots hanging down from the turf
  if (dark) {
    // a few fine roots wandering down from the turf
    const rc = cell(x, y, 24, 116);
    const rx = rc.dx + (vn(x, y, 4, 4, 117) - 0.5) * 3;
    if (ih(rc.id, 1, 116) < 0.35 && Math.abs(rx) < 0.5 && rc.dy < 4 && rc.dy > -7) return 0x4a3220;
  }
  const p = pebble(x, y, 12, 115, 0.8, 2.2, PEB_DIRT, DIRT_T[0], 0.5);
  return p >= 0 ? p : DIRT_T[i];
}
/** oasis grass seen from above: thousands of short blades deposited back to front */
let grassBuf: Uint32Array | null = null;
function grassTopBuf() {
  if (grassBuf) return grassBuf;
  const G = [0x2e4a1c, 0x3e6024, 0x4f772c, 0x628c34, 0x78a23e, 0x93b84c, 0xb0c862];
  const b = new Uint32Array(S * S);
  for (let i = 0; i < S * S; i++) b[i] = (i * 2654435761) % 7 < 4 ? G[0] : G[1];
  let s = 1;
  const rnd = () => ((s = Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const N = 5200;
  for (let k = 0; k < N; k++) {
    const x0 = rnd() * S, y0 = rnd() * S;
    const a = rnd() * Math.PI * 2;
    const len = 2 + Math.floor(rnd() * 4);
    const clump = vn(x0, y0, 16, 16, 121);
    const base = 2 + Math.floor(clump * 2.4);
    for (let t = 0; t < len; t++) {
      const x = wrap(Math.round(x0 + Math.cos(a) * t), S), y = wrap(Math.round(y0 + Math.sin(a) * t * 0.8), S);
      const tone = Math.min(G.length - 1, base + Math.floor((t / len) * 2.6) + (t === len - 1 && rnd() < 0.3 ? 1 : 0));
      b[x + y * S] = G[tone];
    }
  }
  // a few tiny blossoms and clover in the sward
  for (let k = 0; k < 26; k++) {
    const x = Math.floor(rnd() * S), y = Math.floor(rnd() * S);
    const f = rnd() < 0.5 ? 0xf4eee0 : 0xf2d25a;
    b[x + y * S] = f;
    b[wrap(x + 1, S) + wrap(y + 1, S) * S] = 0x2e4a1c;
  }
  return (grassBuf = b);
}
let mudF: Float32Array | null = null;
function mud(x: number, y: number) {
  const T = [0x3e2e20, 0x4c3828, 0x5c4532, 0x6e553e, 0x86704f];
  if (!mudF) {
    mudF = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) mudF[i + j * S] = fbm(i, j, 131, 32, 4);
  }
  const f = (i: number, j: number) => mudF![wrap(i, S) + wrap(j, S) * S];
  const n = f(x, y);
  let i = n < 0.38 ? 1 : n < 0.6 ? 2 : 3;
  // wet sheen catches the lit side of the ridges
  const gx = f(x + 1, y) - f(x - 1, y), gy = f(x, y + 1) - f(x, y - 1);
  if (gx + gy < -0.05 && n > 0.55 && ih(x, y, 132) < 0.35) return 0x8a7456;
  // shallow puddles: dark water with a lit far rim
  const w = cell(x, y, 32, 133);
  const pr = 3 + ih(w.id, 1, 133) * 4;
  if (ih(w.id, 2, 133) < 0.4 && w.f1 < pr) return w.f1 > pr - 1 && w.dy < 0 ? 0x8a7458 : 0x34261a;
  if (ih(x, y, 134) < 0.04) i--;
  return T[Math.max(0, Math.min(4, i))];
}

// ------------------------------------------------------------------ building / prop surfaces (multipliers)
function wood(x: number, y: number): RGB {
  // planks along v, 4 texels (0.25 m) wide: a dark seam, a lit edge, butt joints, grain, knots, nails
  const p = Math.floor(x / 4), lx = x - p * 4;
  const segL = 16 + 4 * Math.floor(ih(p, 1, 141) * 9);
  const off = Math.floor(ih(p, 2, 141) * segL);
  const sy = wrap(y + off, S);
  const seg = Math.floor(sy / segL), ly = sy - seg * segL;
  const k = ih(p, seg + 7, 142);
  if (lx === 0) return M(0.55, 0.04);
  if (ly === 0 && segL < S) return M(0.62, 0.04);
  let v = 0.9 + k * 0.18;
  if (lx === 1) v *= 1.1;
  if (lx === 3) v *= 0.92;
  if (ly === 1) v *= 1.06;
  // grain: streaks running the length of the plank, broken now and then
  const g = vn(x, y, 1, 8, 143) * 0.7 + vn(x, y, 4, 16, 144) * 0.3;
  v *= g > 0.68 ? 1.07 : g < 0.3 ? 0.89 : 1;
  // a knot here and there, a dark check along the grain
  if (ih(p, seg, 146) < 0.22 && ly === Math.floor(segL * (0.3 + 0.4 * ih(p, seg, 147))) && lx === 2) return M(0.52, 0.08);
  if (ih(x, Math.floor(y / 5), 145) < 0.03 && lx > 1) v *= 0.74;
  // a nail near the foot of some planks, rust bleeding below it
  if (lx === 2 && ly === segL - 2 && ih(p, seg, 148) < 0.5) return M(0.44, -0.04);
  if (lx === 2 && ly === segL - 1 && ih(p, seg, 148) < 0.5 && ih(p, seg, 149) < 0.6) return [v, v * 0.84, v * 0.72];
  // bleached, silvered patches
  const b = fbm(x, y, 150, 32, 3);
  if (b > 0.64) return [v * 1.05, v * 1.06, v * 1.1];
  return M(v, 0.02);
}
function brick(x: number, y: number): RGB {
  // cut sandstone masonry: 0.25 m courses, staggered blocks, mortar, pits and chips
  const c = coursed(x, y, 4, 8, 2, 161);
  const k = ih(c.id, 1, 161);
  if (c.ly === 0 || c.lx === 0) return M(0.66, 0.02);
  if (ih(c.id, c.lx, 162) < 0.06 && c.ly === 1) return M(0.74, 0.02);
  let v = 0.9 + k * 0.2;
  if (c.ly === 1 || c.lx === 1) v *= 1.1;
  if (c.ly === 3 || c.lx === c.L - 1) v *= 0.88;
  const n = fbm(x, y, 163, 8, 2);
  v *= n > 0.66 ? 1.05 : n < 0.3 ? 0.94 : 1;
  const pit = cell(x, y, 6, 164);
  if (pit.f1 < 0.7 && ih(pit.id, 1, 164) < 0.5) v *= 0.75;
  return M(v, 0.015);
}
function adobe(x: number, y: number): RGB {
  // mud bricks in soft mortar, half hidden under cracked lime-mud plaster, straw flecks
  const pl = fbm(x, y, 171, 32, 4);
  if (pl > 0.56) {
    const w = cell(x, y, 18, 172);
    if (w.f2 - w.f1 < 0.7) return M(0.7, 0.03);
    let v = pl > 0.62 ? 1.12 : 1.05;
    if (pl < 0.58) v = 0.9; // the plaster's broken lip
    if (ih(x, y, 173) < 0.03) v *= 0.9;
    return M(v, -0.01);
  }
  const c = coursed(x, y, 4, 8, 1, 174);
  if (c.ly === 0 || c.lx === 0) return M(0.76, 0.02);
  let v = 0.92 + ih(c.id, 1, 175) * 0.16;
  if (c.ly === 1 || c.lx === 1) v *= 1.06;
  if (c.ly === 3) v *= 0.92;
  const e = fbm(x, y, 176, 4, 2);
  if (e < 0.28) v *= 0.82; // erosion pits
  if (ih(x, y, 177) < 0.05) return [v * 1.18, v * 1.1, v * 0.8]; // straw
  return M(v, 0.02);
}
function rockNat(x: number, y: number): RGB {
  // natural sandstone: wavy bedding, cross-bed sets, pits, a few dark varnish streaks
  const wob = (vn(x, y, 32, 32, 181) - 0.5) * 6;
  const b = fbm(x, wrap(Math.round(y + wob), S), 182, 32, 3, 0.2);
  let v = b > 0.62 ? 1.1 : b > 0.5 ? 1.02 : b > 0.38 ? 0.94 : 0.86;
  const cb = (x + y * 0.6 + vn(x, y, 16, 16, 183) * 10) % 6;
  if (cb < 0.8 && vn(x, y, 32, 16, 184) > 0.55) v *= 0.9;
  const pit = cell(x, y, 7, 185);
  if (pit.f1 < 0.75 && ih(pit.id, 1, 185) < 0.55) return M(0.7, 0.03);
  if (pit.f1 < 1.5 && ih(pit.id, 1, 185) < 0.55 && pit.dx + pit.dy < 0) v *= 1.08;
  const st = cell(x, y, 32, 186);
  if (ih(st.id, 1, 186) < 0.3 && Math.abs(st.dx) < 0.6 + st.dy * 0.08 && st.dy > 0 && st.dy < 12) return [v * 0.74, v * 0.64, v * 0.58];
  return M(v, 0.02);
}
function metal(x: number, y: number): RGB {
  // weathered tin / iron: rust blooms, pitting, rust bleeding down, bright scratches
  const r = fbm(x, y, 191, 16, 4);
  const streak = vn(x, y, 2, 32, 192);
  let c: RGB = M(0.96 + (vn(x, y, 8, 8, 193) - 0.5) * 0.1);
  if (r > 0.6) c = r > 0.7 ? [1.12, 0.74, 0.5] : [1.0, 0.8, 0.64];
  else if (streak > 0.78) c = [0.98, 0.84, 0.72];
  if (ih(x, y, 194) < 0.04) c = M(0.62);
  const sc = (x - y * 0.5 + 400) % 23;
  if (sc < 0.6 && vn(x, y, 16, 16, 195) > 0.62) c = M(1.22);
  return c;
}
function cloth(x: number, y: number): RGB {
  // heavy canvas: tabby weave, slubs, sun-faded stains, a stitched seam
  let v = (x + y) % 2 === 0 ? 1.015 : 0.985;
  if (ih(0, y, 201) < 0.08) v *= 1.04; // slub threads
  const st = fbm(x, y, 202, 32, 3);
  if (st > 0.7) v *= 0.92;
  else if (st < 0.28) v *= 1.04;
  if (x % 64 === 0) return M(0.8, 0.03);
  if (x % 64 === 2 && y % 4 < 2) return M(0.86, 0.03);
  return M(v, st > 0.7 ? 0.04 : 0);
}
function bark(x: number, y: number): RGB {
  // palm trunk: overlapping leaf-base scales in diamond rows, fibrous between
  const row = Math.floor(y / 3);
  const sx = wrap(x + (row % 2) * 2, S);
  const lx = sx % 4, ly = y - row * 3;
  const d = Math.abs(lx - 2) / 2 + ly / 3;
  let v = 0.95 + ih(Math.floor(sx / 4), row, 211) * 0.12;
  if (d > 1.0) v = 0.62;
  else if (d > 0.86) v *= 0.82;
  else if (ly <= 1) v *= 1.1;
  if (vn(x, y, 1, 6, 212) > 0.7) v *= 0.9;
  return M(v, 0.03);
}
function cactus(x: number, y: number): RGB {
  // saguaro skin: vertical ribs (lit crest, shaded groove), areoles with pale spines
  const lx = x % 4;
  let v = lx === 0 ? 0.76 : lx === 2 ? 1.12 : 1.0;
  v *= 0.97 + vn(x, y, 8, 32, 221) * 0.06;
  if (lx === 2 && (y + Math.floor(x / 4) * 2) % 5 === 0) return [1.5, 1.42, 1.18];
  return [v * 0.98, v, v * 0.96];
}

/**
 * Rock-cut limestone inscribed in sunken relief: dressed courses, columns of hieroglyphs between
 * incised rules (8 texels a column, a glyph every 8 rows), now and then a cartouche round three signs,
 * flakes of the old blue and red pigment left in the cuts, and eroded patches where the signs are gone.
 * The cuts are lit from above: the upper wall of each stroke throws a shadow into it, its lower lip
 * catches the light.
 */
const glyphAt = (x: number, y: number): number => {
  // 0 plain, 1 stroke, 2 rule / cartouche line
  const X = wrap(x, S), Y = wrap(y, S);
  const ci = X >> 3, cx = X & 7, row = Y >> 3, ry = Y & 7;
  if (cx === 0) return 2;
  const cart = ih(ci, 0, 233) < 0.3;
  const r0 = Math.floor(ih(ci, 1, 233) * 13);
  const rr = wrap(row - r0, 16);
  if (cart && rr <= 2) {
    // the cartouche: an oval loop one texel inside the column, a tie bar under it
    const top = rr === 0 && ry === 0, bot = rr === 2 && ry === 7;
    if ((cx === 1 || cx === 7) && !(rr === 0 && ry === 0) && !(rr === 2 && ry === 7)) return 2;
    if ((top || bot) && cx >= 2 && cx <= 6) return 2;
    if (rr === 2 && ry === 7) return 0;
  }
  if (ry === 7 || cx < 2 || cx > 6) return 0;
  if (ih(ci, row, 234) < 0.08) return 0; // a gap in the text
  const g = GLYPHS[Math.floor(ih(ci, row, 235) * GLYPHS.length) % GLYPHS.length];
  return g[ry * 5 + (cx - 2)] === '#' ? 1 : 0;
};
function hiero(x: number, y: number): RGB {
  const c = coursed(x, y, 24, 44, 12, 231);
  const k = ih(c.id, 1, 231);
  let v = 0.95 + k * 0.09;
  const wear = fbm(x, y, 232, 32, 3);
  const n = fbm(x, y, 236, 8, 2);
  v *= n > 0.64 ? 1.03 : n < 0.32 ? 0.97 : 1;
  // the joints between the dressed blocks: a dark hairline, its lower edge catching the light
  if (c.ly === 0 || c.lx === 0) return M(0.64, 0.02);
  if (c.ly === 1) v *= 1.05;
  // eroded patches: the signs are worn away, the stone pitted
  if (wear > 0.7) {
    const pit = cell(x, y, 5, 237);
    if (pit.f1 < 0.8 && ih(pit.id, 1, 237) < 0.5) return M(v * 0.74, 0.03);
    return M(v * (wear > 0.76 ? 0.95 : 0.98), 0.025);
  }
  const g = glyphAt(x, y);
  const up = glyphAt(x, y - 1), left = glyphAt(x - 1, y);
  if (g) {
    let d = g === 2 ? 0.72 : 0.78;
    if (!up) d = 0.56; // the upper wall's shadow
    else if (!left) d = 0.66;
    // flakes of the old pigment in the cuts
    const ci = wrap(x, S) >> 3, row = wrap(y, S) >> 3;
    const pg = ih(ci, row, 238);
    if (g === 1 && fbm(x, y, 239, 16, 2) > 0.42) {
      if (pg < 0.34) return [v * d * 0.62, v * d * 0.86, v * d * 1.32];
      if (pg < 0.52) return [v * d * 1.24, v * d * 0.74, v * d * 0.6];
      if (pg < 0.58) return [v * d * 0.78, v * d * 1.04, v * d * 0.86];
    }
    return M(v * d, 0.03);
  }
  // the lit lower lip under a stroke
  if (up) return M(v * 1.1, 0.01);
  // hairline cracks running down the blocks
  const cr = cell(x, y, 40, 240);
  if (ih(cr.id, 1, 240) < 0.3 && Math.abs(cr.dx + (vn(x, y, 4, 4, 241) - 0.5) * 3) < 0.5 && Math.abs(cr.dy) < 14) return M(v * 0.7, 0.03);
  return M(v, 0.02);
}

// ------------------------------------------------------------------ big-voxel buildings (voxel scale follows size)
// The town's buildings are re-voxelled at 1/6-1/5 m (BlockSkin.buildSizedSkinGeometry): their boards, sheets
// and stones are drawn here instead of modelled, so these tiles carry the hand-built detail.

/** clapboard courses down the tile (texels): 26 boards of 4 (25 cm) and 8 of 3 (19 cm), in a fixed shuffled order */
const CLAP_H: number[] = (() => {
  const w = [...Array(26).fill(4), ...Array(8).fill(3)];
  for (let i = w.length - 1; i > 0; i--) {
    const j = Math.floor(ih(i, 3, 251) * (i + 1));
    [w[i], w[j]] = [w[j], w[i]];
  }
  return w;
})();
const CLAP_P = new Uint8Array(S), CLAP_L = new Uint8Array(S);
for (let p = 0, x = 0; p < CLAP_H.length; p++) for (let l = 0; l < CLAP_H[p]; l++, x++) (CLAP_P[x] = p), (CLAP_L[x] = l);
function siding(x: number, y: number): RGB {
  // lapped clapboard. Boards run along v (the skin lays them level on walls), stacked across u from the top
  // of each board (texel 0, in the shadow of the lap above) to its butt edge (lit). Long boards with
  // staggered butt joints, grain dashes along the board, nails through the lap at the studs, a few warped
  // boards (the gap under the lap widens toward one end) and a few missing ones (dark sheathing, studs)
  const p = CLAP_P[x], lx = CLAP_L[x], h = CLAP_H[p];
  const segL = 48 + 16 * Math.floor(ih(p, 1, 252) * 5); // 3-7 m boards
  const sy = wrap(y + Math.floor(ih(p, 2, 252) * S), S);
  const seg = Math.floor(sy / segL), ly = sy - seg * segL;
  const end = seg === Math.floor((S - 1) / segL) ? S - seg * segL : segL; // the short last board
  const k = ih(p, seg + 5, 253);
  // a missing board: the sheathing behind, dark, its studs every metre, an old nail hole or two
  if (k < 0.04) {
    const st = wrap(y, 16);
    if (lx === 0) return M(0.24, 0.02);
    if (st === 0 || st === 1) return st === 0 ? M(0.5, 0.08) : M(0.4, 0.08);
    return ih(x, y, 265) < 0.06 ? M(0.22, 0.02) : M(0.32 + 0.04 * vn(x, y, 8, 2, 266), 0.06);
  }
  const t = ly / Math.max(1, end - 1);
  const warp = k > 0.94; // this board cups away from the wall toward one of its ends
  const gap = warp && (ih(p, seg, 267) < 0.5 ? t : 1 - t) > 0.45;
  if (lx === 0) return M(gap ? 0.3 : 0.5, 0.05); // the shadow line under the lap above
  if (lx === 1 && gap) return M(0.62, 0.05);
  if (ly === 0) return M(0.58, 0.05); // the butt joint
  let v = 0.97 + (k - 0.5) * 0.08 + (warp ? 0.05 : 0);
  if (k > 0.88 && k <= 0.94) v *= 0.93; // a newer replacement board, not yet silvered
  // the face tilts out toward the butt edge: darker just under the lap, the lip lit
  if (lx === 1) v *= h === 3 ? 0.9 : 0.86;
  else if (lx === h - 1) v *= 1.12;
  if (ly === 1 || ly === end - 1) v *= 0.95;
  // nails through the lap at the studs (1 m), near the butt edge, a rust tear under some
  const st = wrap(y + 3, 16);
  if (st === 0 && lx === h - 2 && ih(p, y >> 4, 254) < 0.7) return M(0.42, -0.02);
  if (st === 0 && lx === h - 1 && ih(p, y >> 4, 255) < 0.3) return [v * 0.98, v * 0.8, v * 0.66];
  // grain: long and short dashes along the board, a knot now and then
  const row = x * 7 + seg;
  const gd = ih(row, Math.floor((y + ih(x, 0, 260) * 16) / (5 + (x % 3) * 2)), 261);
  if (lx > 0 && lx < h - 1 && gd < 0.22) v *= 0.93;
  else if (gd > 0.9) v *= 1.04;
  const ky = Math.floor(end * (0.2 + 0.6 * ih(p, seg, 256)));
  if (ih(p, seg, 257) < 0.22 && lx >= 1 && lx <= h - 2 && Math.abs(ly - ky) <= 1) return ly === ky ? M(v * 0.6, 0.1) : M(v * 0.8, 0.08);
  // checks: a split running in from the butt joint along the lit lip
  if (lx === h - 1 && ih(p, seg, 258) < 0.3 && ly < 3 + ih(p, seg, 259) * 9) return M(v * 0.7, 0.05);
  // weathering: sun-silvered patches, flakes of an old whitewash on a few boards
  const b = fbm(x, y, 262, 32, 3);
  const wh = ih(p, seg + 9, 263) < 0.28 ? fbm(x, y, 264, 8, 3) : 0;
  if (wh > 0.64 && lx > 0) return wh < 0.67 ? M(v * 0.9, 0.03) : [v * 1.18, v * 1.18, v * 1.15];
  if (b > 0.64) return [v * 1.03, v * 1.05, v * 1.09];
  return M(v, 0.025);
}
/** trim boards (corner boards, window and door casings, the false front's cap): plain, planed, a little proud */
function trimBoard(x: number, y: number): RGB {
  // a seamless planed board along v: long grain streaks, a nail pair every metre, a few dents and checks
  let v = 1.0;
  const gs = ih(x, Math.floor((y + ih(x, 1, 291) * 32) / 9), 292);
  if (gs < 0.2) v *= 0.94;
  else if (gs > 0.88) v *= 1.04;
  v *= 0.97 + 0.06 * vn(x, y, 4, 32, 293);
  const st = wrap(y + 5, 16);
  if (st === 0 && (x & 3) === 1 && ih(x >> 2, y >> 4, 294) < 0.6) return M(0.48, -0.02);
  if (st === 1 && (x & 3) === 1 && ih(x >> 2, y >> 4, 295) < 0.3) return [v * 0.96, v * 0.82, v * 0.7];
  if (ih(x, y, 296) < 0.012) return M(v * 0.78, 0.04);
  const wh = fbm(x, y, 297, 16, 3);
  if (wh > 0.68) return [v * 1.12, v * 1.12, v * 1.1];
  return M(v, 0.02);
}
/** weathered wall boards seen up close (see PX.BOARD): grain lines a few texels apart flow along v, wander and part
 *  round upright ringed knots (a dark heart, a check running out of it); splits along the grain, old nail holes
 *  weeping rust down the board, worm holes, sun-silvered patches with a dithered edge */
function wallBoard(x: number, y: number): RGB {
  const TAU = Math.PI * 2;
  const kc = cell(x, y, 32, 311);
  const knot = ih(kc.id, 1, 311) < 0.5;
  const kd = knot ? Math.hypot(kc.dx * 1.15, kc.dy * 0.6) : 99;
  const swing = knot ? Math.sign(kc.dx || 1) * 4.2 * Math.exp(-(kc.dx * kc.dx * 0.9 + kc.dy * kc.dy * 0.22) / 14) : 0;
  const wav = Math.sin((y / S) * TAU * 2 + (x / S) * TAU * 3) * 1.1 + Math.sin((y / S) * TAU * 5 + ih(x >> 4, 2, 312) * TAU) * 0.6;
  const gx = x + wav + swing;
  const li = Math.floor(gx / 4), lf = gx - li * 4;
  let v = 0.97 + 0.07 * vn(x, y, 8, 32, 313) + (ih(li, 3, 314) - 0.5) * 0.06;
  // latewood: one dark line a band, broken along its length; the earlywood beside it catches the light
  const seg = Math.floor((y + ih(li, 5, 315) * 64) / (10 + Math.floor(ih(li, 6, 315) * 18)));
  const strong = ih(li, seg, 316);
  if (lf < 1) v *= strong < 0.25 ? 1 : strong < 0.7 ? 0.87 : 0.78;
  else if (lf < 2) v *= 1.04;
  v *= 0.97 + 0.06 * ih(x, y >> 1, 317);
  if (kd < 1.6) return M(v * 0.46, 0.1);
  if (kd < 2.6) return M(v * 0.66, 0.08);
  if (kd < 3.4) v *= 0.86;
  if (knot && Math.abs(kc.dx) < 0.6 && kc.dy > 2.6 && kc.dy < 5.6 + ih(kc.id, 4, 318) * 8 && ih(kc.id, 5, 318) < 0.6) return M(v * 0.5, 0.06);
  const sp = ih(Math.floor(gx), Math.floor(y / 40), 319);
  if (sp < 0.025) {
    const ly = wrap(y, 40);
    if (ly > 6 && ly < 16 + sp * 800) return M(v * 0.55, 0.05);
  }
  const nh = cell(x, y, 16, 320);
  if (ih(nh.id, 1, 320) < 0.12) {
    if (nh.f1 < 0.75) return M(0.36, -0.02);
    if (Math.abs(nh.dx) < 0.6 && nh.dy > 0 && nh.dy < 3.5) return [v * 0.98, v * 0.8, v * 0.64];
  }
  if (ih(x, y, 321) < 0.004) return M(0.5, 0.04);
  const sb = fbm(x, y, 322, 32, 3);
  if (sb > 0.62 || (sb > 0.59 && ((x + y) & 1) === 0)) return [v * 1.02, v * 1.05, v * 1.1];
  return M(v, 0.02);
}
/** sun-dried mud brick: soft-edged bricks in thick recessed mud mortar, straw, rain erosion, plaster scraps */
function mudBrick(x: number, y: number): RGB {
  // 3-texel courses (about 19 cm) of 7-texel bricks (stretchers) with a header course every fourth; mortar a
  // full texel, recessed and dark; the brick arrises rounded off by rain (corner texels sink into the joint);
  // eroded bricks hollowed, slumped ones darker; flecks of straw; a few scraps of the old mud plaster
  const course = Math.floor(y / 3);
  const hdr = course % 4 === 3;
  const c = coursed(x, y, 3, hdr ? 4 : 7, hdr ? 0 : 1, hdr ? 178 : 179);
  const L = c.L, lx = c.lx, ly = c.ly;
  const k = ih(c.id, 1, 180);
  const pl = fbm(x, y, 181, 32, 3);
  if (pl > 0.7) {
    // a scrap of plaster bridging the joints, its broken lip shaded
    if (pl < 0.72) return M(0.78, 0.03);
    return M((ih(x, y, 182) < 0.05 ? 0.94 : 1.08) * (0.98 + 0.04 * vn(x, y, 8, 8, 183)), -0.005);
  }
  if (ly === 0 || lx === 0) return M(ih(x, y, 184) < 0.2 ? 0.58 : 0.64, 0.03);
  if ((lx === 1 || lx === L - 1) && (ly === 1 || ly === 2) && ih(c.id, lx + ly * 7, 185) < 0.45) return M(0.74, 0.03); // a rounded corner
  let v = 0.93 + k * 0.12;
  if (ly === 1) v *= 1.07; // the top arris catches the light
  else if (ly === 2) v *= 0.95;
  if (lx === 1) v *= 1.03;
  const ero = fbm(x, y, 186, 8, 2);
  if (k < 0.15 && ero < 0.5) v *= 0.84; // a rain-hollowed brick
  if (ero < 0.22) v *= 0.88;
  if (ih(x, y, 187) < 0.045) return [v * 1.2, v * 1.12, v * 0.78]; // straw
  return M(v, 0.03);
}
function tinSheet(x: number, y: number): RGB {
  // 1 m sheets with a 4-texel corrugation (lit crest, flank, shaded trough), side laps, end laps every 4 m,
  // screws on alternate crests along the purlins, dull galvanising, rust blooming at laps and screws and
  // running down the troughs (v runs down the roof)
  const sx = x >> 4, lx = x & 15;
  const sy = wrap(y + Math.floor(ih(sx, 1, 271) * 64), S);
  const sh = sy >> 6, ly = sy & 63;
  const ph = lx & 3;
  let v = ph === 0 ? 1.16 : ph === 1 ? 1.04 : ph === 2 ? 0.76 : 0.9;
  if (lx === 15) v = 0.56; // the shadow under the next sheet's lap
  if (ly === 0) v = 0.58;
  else if (ly === 1) v *= 1.12;
  const gy = wrap(y, 32);
  const crest = ph === 0 && ((lx >> 2) & 1) === 0;
  if (crest && gy === 10) return M(0.46, 0.02);
  if (crest && gy === 9) v *= 1.18;
  const r = fbm(x, y, 272, 16, 4) + (ih(sx, sh, 273) - 0.5) * 0.3 + (ly < 5 || lx >= 14 ? 0.1 : 0);
  // a run of rust down the trough below a screw or a lap
  const run = (ph === 2 || ph === 3) && ((gy > 10 && gy < 12 + ih(x, y >> 5, 274) * 16) || ly < 3 + ih(sx, sh, 277) * 12);
  if (r > 0.68) {
    if (ih(x, y, 276) < 0.1) return [v * 0.8, v * 0.46, v * 0.3];
    return r > 0.75 ? [v * 1.14, v * 0.64, v * 0.42] : [v * 1.2, v * 0.74, v * 0.48];
  }
  if (r > 0.58 || (run && r > 0.38)) return [v * 1.08, v * 0.86, v * 0.7];
  const sp = cell(x, y, 6, 275);
  const sv = sp.f2 - sp.f1 < 0.6 ? 0.96 : 1 + (ih(sp.id, 1, 275) - 0.5) * 0.07;
  return [v * sv * 0.98, v * sv, v * sv * 1.03];
}
function ashlar(x: number, y: number): RGB {
  // 0.5 m courses of long and short blocks; each face dressed inside a drafted margin, either claw-tooled
  // (parallel strokes, their slant set per block) or pecked; chipped arrises, pits, stains, rain streaks
  const c = coursed(x, y, 8, 20, 7, 281);
  const L = c.L, lx = c.lx, ly = c.ly, H = 8;
  const k = ih(c.id, 1, 281);
  if (ly === 0 || lx === 0) return M(ly === 0 && ih(x, c.course, 289) < 0.15 ? 0.44 : 0.5, 0.03);
  const rim = lx === 1 || ly === 1 || lx === L - 1 || ly === H - 1;
  if (rim && ih(c.id, Math.floor((lx + ly * 5) / 3), 282) < 0.07) return M(0.68, 0.03);
  let v = 0.9 + k * 0.16;
  // the drafted margin: a smooth chiselled band round every face, lit along the top and left arrises
  if (ly === 1 || lx === 1) v *= 1.12;
  else if (ly === H - 1 || lx === L - 1) v *= 0.86;
  else {
    v *= 0.95;
    const tool = Math.floor(ih(c.id, 2, 283) * 4);
    if (tool < 3) {
      const t = tool === 0 ? lx + ly : tool === 1 ? lx - ly + 64 : lx;
      const ph = t % 3;
      if (ph === 0) v *= 0.93;
      else if (ph === 1) v *= 1.03;
    } else if (ih(x, y, 288) < 0.16) v *= 0.92;
  }
  const lam = vn(x, y, 32, 3, 284);
  v *= lam > 0.7 ? 1.03 : lam < 0.25 ? 0.96 : 1;
  if (fbm(x, y, 285, 32, 3) > 0.66) v *= 0.92;
  const pit = cell(x, y, 5, 286);
  if (pit.f1 < 0.7 && ih(pit.id, 1, 286) < 0.35) return M(v * 0.72, 0.03);
  const sk = ih(x, c.course, 287);
  if (sk < 0.07 && ly <= 2 + Math.floor(sk * 70)) return M(v * 0.84, 0.04);
  return M(v, 0.02);
}

// ------------------------------------------------------------------ the cave's own rock
// Raw sedimentary rock for the cave (walls, floor rock and vault) and the worn flagstones of its
// processional ways: no courses and no grid anywhere. Authored as sRGB hex against the terrain palette.
const CV = [0x46301f, 0x664632, 0x855f43, 0xa27652, 0xba8c62, 0xcc9e72, 0xdcb286, 0xeac9a0];
const CV_OX = [0x7a4430, 0x965a3a];
const CV_CAL = [0xc8b89c, 0xdccdb2];
const CV_LI = [0x5e6846, 0x7c865a, 0x989a66, 0xb2ae78];
const CV_DU = [0xc49e70, 0xd4b284];
const cv = (i: number) => CV[Math.max(0, Math.min(7, i))];
/** bed boundaries (texels, relative to the first) down one texel column: uneven beds, lenses pinching out */
const BEDS = 9;
const bedMemo: Float32Array[] = [];
function bedsAt(x: number): Float32Array {
  const hit = bedMemo[x];
  if (hit) return hit;
  const g: number[] = [];
  for (let k = 0; k < BEDS; k++) {
    const T = 5 + ih(k, 0, 303) * 19;
    const lens = ih(k, 1, 304) < 0.34;
    g.push(T * (lens ? Math.max(0, Math.min(1.5, (vn(x, 0, 64, S, 305 + k) - 0.38) * 3.2)) : 0.7 + 0.6 * vn(x, 0, 32, S, 315 + k)));
  }
  const tot = g.reduce((a, v) => a + v, 0);
  const b = new Float32Array(BEDS + 2);
  // the whole stack dips and sags gently along the wall
  b[BEDS + 1] = (vn(x, 0, 64, S, 301) - 0.5) * 12 + (vn(x, 0, 16, S, 302) - 0.5) * 3;
  let cum = 0;
  for (let k = 0; k <= BEDS; k++) {
    b[k] = (cum / tot) * S;
    if (k < BEDS) cum += g[k];
  }
  bedMemo[x] = b;
  return b;
}
const bedHard = (k: number) => ih(((k % BEDS) + BEDS) % BEDS, 2, 306) > 0.4;
function caveSide(x: number, y: number): number {
  const B = bedsAt(x);
  const Y = wrap(y - B[BEDS + 1], S);
  let k = 0;
  while (k < BEDS - 1 && Y >= B[k + 1]) k++;
  const th = B[k + 1] - B[k], t = Y - B[k];
  // a pinched-out lens: only a dark parting is left
  if (th < 1.6) return t < th * 0.5 ? CV[1] : CV[2];
  const hard = bedHard(k), aboveHard = bedHard(k - 1);
  let i = hard ? 4 + (ih(k, 3, 307) > 0.6 ? 1 : 0) : 3 - (ih(k, 3, 307) > 0.7 ? 1 : 0);
  const mo = fbm(x, y, 308, 16, 3);
  if (mo > 0.66) i++;
  else if (mo < 0.3) i--;
  if (hard) {
    // a hard bed stands proud: its top edge rounded over and lit, its underside rounded into shade
    if (t < 1) {
      if (!aboveHard) return CV[7];
      if (vn(x, k * 7, 8, 4, 309) > 0.5) return CV[1]; // a hairline parting, broken, never a mortar line
    }
    if (t < 2 && !aboveHard) i++;
    if (th - t < 1.5) i--;
    // cross-bedding: slanted laminae, a different set angle per bed
    const sl = (0.3 + ih(k, 4, 310) * 0.7) * (ih(k, 5, 310) < 0.5 ? -1 : 1);
    if ((((t - x * sl * 0.3 + vn(x, y, 8, 8, 311) * 2.5) % 5) + 5) % 5 < 0.9 && vn(x, y, 32, 16, 312 + k) > 0.5) i--;
  } else {
    // a soft bed is undercut beneath the hard one above and sits in its shadow
    if (aboveHard && t < 2.6 - vn(x, k * 5, 8, 4, 313) * 1.6) return t < 1 ? CV[0] : CV[1];
    // fine laminae, and tafoni: the honeycomb hollows wind and damp eat into soft stone
    if (Math.floor(t) % 3 === 0 && vn(x, y, 8, 4, 314 + k) > 0.42) i--;
    const pc = cell(x, y, 8, 315 + k);
    if (ih(pc.id, 1, 316) < 0.3) {
      if (pc.f1 < 1.1) return CV[1];
      if (pc.f1 < 2 && pc.dy > 0) i++;
    }
  }
  // joints: irregular fractures, each bed its own set, offset bed to bed (now and then running on
  // through a pair), wandering, with one lip catching the light
  for (let j = 0; j < 4; j++) {
    const kk = ih(k, 40 + j, 320) < 0.25 ? k - (k % 2) : k;
    if (ih(kk, 20 + j, 321) > (th > 10 ? 0.62 : 0.45)) continue;
    const jx = ih(kk, 10 + j, 322) * S;
    const slant = (ih(kk, 30 + j, 323) - 0.5) * 0.6;
    const wob = (vn(j * 23 + kk * 5, y, 4, 4, 324) - 0.5) * 2.8;
    const dx = wrap(x - (jx + slant * t + wob) + S / 2, S) - S / 2;
    if (Math.abs(dx) < 0.5) return t > 0.5 && t < th - 0.5 ? CV[0] : CV[1];
    if (dx >= 0.5 && dx < 1.5) i += 2;
    else if (dx <= -0.5 && dx > -1.5) i--;
  }
  // mineral streaks bled down the face from the partings: iron oxide and calcite
  for (let q = 0; q < 12; q++) {
    const len = 12 + ih(q, 2, 332) * 44;
    const dy = wrap(y - ih(q, 1, 331) * S, S);
    if (dy > len) continue;
    const xw = ih(q, 0, 330) * S + (vn(q * 9, y, 4, 8, 333) - 0.5) * 3 + dy * 0.03;
    const dx = wrap(x - xw + S / 2, S) - S / 2;
    const w = (ih(q, 3, 334) < 0.4 ? 1.5 : 0.8) * (1 - (dy / len) * 0.5);
    if (Math.abs(dx) < w && ih(x, y, 335 + q) < 1.1 - dy / len) {
      const pal = ih(q, 4, 336) < 0.6 ? CV_OX : CV_CAL;
      return pal[dy < len * 0.35 ? 1 : 0];
    }
  }
  // sparse lichen on the hard beds: ragged rosettes, a darker rim
  if (hard) {
    const lc = cell(x, y, 16, 340);
    if (ih(lc.id, 1, 340) < 0.1) {
      const rr = 1.6 + ih(lc.id, 2, 341) * 2.4 + (vn(x, y, 2, 2, 342) - 0.5) * 2.2;
      if (lc.f1 < rr) return lc.f1 > rr - 0.8 ? CV_LI[0] : CV_LI[1 + Math.floor(ih(x, y, 343) * 3)];
    }
  }
  const gr = ih(x, y, 350);
  if (gr < 0.035) i--;
  else if (gr > 0.975) i++;
  return cv(i);
}
function caveTop(x: number, y: number): number {
  // broken bedding-plane slabs: fracture lines that wander and die out, never a grid
  const wx = x + (vn(x, y, 32, 32, 360) - 0.5) * 12 + (vn(x, y, 8, 8, 356) - 0.5) * 3;
  const wy = y + (vn(x, y, 32, 32, 361) - 0.5) * 12 + (vn(x, y, 8, 8, 357) - 0.5) * 3;
  const sl = irrCell(wx, wy, 32, 362, 0.5);
  const edge = sl.f2 - sl.f1;
  let i = 3 + Math.floor(ih(sl.id, 1, 363) * 1.7);
  const mo = fbm(x, y, 364, 16, 3);
  if (mo > 0.68) i++;
  else if (mo < 0.32) i--;
  if (edge < 1.7 && vn(x, y, 32, 32, 365) > 0.46) {
    if (edge < 0.7) return CV[0];
    i += sl.dx + sl.dy < 0 ? 2 : -2; // the rounded lip, lit on one side
  }
  // fossil ripple marks on a few slabs
  if (ih(sl.id, 3, 366) < 0.22) {
    const r = (x * 0.8 + y * 0.35 + vn(x, y, 16, 16, 367) * 6) % 5.5;
    if (r < 1) i--;
    else if (r < 2) i++;
  }
  // drip spots: calcite rings round a wet centre (pocks under the vault's drips, crusts on it)
  const dp = cell(x, y, 32, 368);
  if (ih(dp.id, 1, 368) < 0.28) {
    if (dp.f1 < 1) return CV[2];
    if (dp.f1 < 2) return CV_CAL[ih(x, y, 369) < 0.5 ? 0 : 1];
  }
  const pk = cell(x, y, 8, 370);
  if (ih(pk.id, 1, 370) < 0.4) {
    if (pk.f1 < 0.8) return CV[1];
    if (pk.f1 < 1.6 && pk.dx + pk.dy > 0) i++;
  }
  // grit gathered in the hollows
  if (mo < 0.31 && ih(x, y, 371) < 0.5) return CV_DU[ih(x, y, 372) < 0.6 ? 0 : 1];
  const gr = ih(x, y, 373);
  if (gr < 0.035) i--;
  else if (gr > 0.975) i++;
  return cv(i);
}
/**
 * Irregular cells for laid and broken stone: one site anywhere in each lattice cell, a second one in
 * some (so stones come in mixed sizes), nearest / second-nearest distance and the owner (periodic)
 */
function irrCell(x: number, y: number, c: number, seed: number, extra: number) {
  const p = S / c;
  const ix = Math.floor(x / c), iy = Math.floor(y / c);
  let f1 = 1e9, f2 = 1e9, id = 0, fx = 0, fy = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, wx = wrap(cx, p), wy = wrap(cy, p);
      const n = ih(wx, wy, seed + 2) < extra ? 2 : 1;
      for (let q = 0; q < n; q++) {
        const px = (cx + 0.05 + 0.9 * ih(wx, wy, seed + q * 5)) * c, py = (cy + 0.05 + 0.9 * ih(wx, wy, seed + 1 + q * 5)) * c;
        const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          id = wx + wy * 977 + q * 131;
          fx = x + 0.5 - px;
          fy = y + 0.5 - py;
        } else if (d < f2) f2 = d;
      }
    }
  return { f1, f2, id, dx: fx, dy: fy };
}
const FL = [0x84664a, 0xa4865e, 0xc0a276, 0xd6b88a, 0xe6cc9e, 0xf2dcb4];
function caveFlag(x: number, y: number): number {
  // irregular flagstones, each its own shape, grit packed in the joints, the arrises worn round
  const wx = x + (vn(x, y, 32, 32, 380) - 0.5) * 6 + (vn(x, y, 8, 8, 376) - 0.5) * 2;
  const wy = y + (vn(x, y, 32, 32, 381) - 0.5) * 6 + (vn(x, y, 8, 8, 377) - 0.5) * 2;
  const c = irrCell(wx, wy, 32, 382, 0.8);
  const e = c.f2 - c.f1;
  if (e < 1.3) return ih(x, y, 383) < 0.6 ? 0x7e624a : 0xa88a64;
  const k = ih(c.id, 1, 384);
  let i = 2 + Math.floor(k * 2.4);
  if (e < 2.6) i += c.dx + c.dy < 0 ? -1 : 1;
  else if (fbm(x, y, 385, 8, 2) > 0.52) i++; // trodden smooth and pale in the middle
  if (k > 0.8) {
    const a = ih(c.id, 2, 386) * Math.PI;
    if (Math.abs(c.dx * Math.cos(a) + c.dy * Math.sin(a) + (vn(x, y, 4, 4, 387) - 0.5) * 2) < 0.5) return FL[0];
  }
  if (fbm(x, y, 388, 16, 3) < 0.3) i--;
  const pk = cell(x, y, 8, 390);
  if (ih(pk.id, 1, 390) < 0.3 && pk.f1 < 0.75) return FL[1];
  const g = ih(x, y, 389);
  if (g < 0.04) i--;
  else if (g > 0.975) i++;
  return FL[Math.max(0, Math.min(5, i))];
}

// ------------------------------------------------------------------ atlas
/** reference colours the terrain tiles are normalised against (the terrain palette) */
export const PX_REF = {
  sandTop: 0xe6bb7c,
  sandSide: 0xc99a5d,
  packed: 0xd2a163,
  rock: 0xba8c62,
  tile: 0xe9cf9d,
  tileSide: 0xc9a874,
  dirt: 0xb0825a,
  dirtSide: 0x8f6643,
  grass: 0x82a849,
  grassSide: 0x8a6a45,
  mud: 0x765d40,
};

let atlas: THREE.DataArrayTexture | null = null;
/** the shared pixel-material atlas (built on first use, ~60 ms) */
export function pixelAtlas(): THREE.DataArrayTexture {
  if (atlas) return atlas;
  const t0 = performance.now();
  const g = grassTopBuf();
  const tiles: Float32Array[] = [];
  tiles[PX.SAND] = fromHex(sandTop, PX_REF.sandTop);
  tiles[PX.SAND_SIDE] = fromHex(sandSide, PX_REF.sandSide);
  tiles[PX.PACKED] = fromHex(packedTop, PX_REF.packed);
  tiles[PX.ROCK_TOP] = fromHex(rockTop, PX_REF.rock);
  tiles[PX.ROCK_SIDE] = fromHex(rockSide, PX_REF.rock);
  tiles[PX.TILE_TOP] = fromHex(tileTop, PX_REF.tile);
  tiles[PX.TILE_SIDE] = fromHex(tileSide, PX_REF.tileSide);
  tiles[PX.DIRT_TOP] = fromHex(dirtTop, PX_REF.dirt);
  tiles[PX.DIRT_SIDE] = fromHex((x, y) => soilSide(x, y, 0), PX_REF.dirtSide);
  tiles[PX.GRASS_TOP] = fromHex((x, y) => g[x + y * S], PX_REF.grass);
  tiles[PX.GRASS_SIDE] = fromHex((x, y) => soilSide(x, y, 1), PX_REF.grassSide);
  tiles[PX.MUD] = fromHex(mud, PX_REF.mud);
  tiles[PX.WOOD] = fromMul(wood);
  tiles[PX.BRICK] = fromMul(brick);
  tiles[PX.ADOBE] = fromMul(adobe);
  tiles[PX.ROCK] = fromMul(rockNat);
  tiles[PX.METAL] = fromMul(metal);
  tiles[PX.CLOTH] = fromMul(cloth);
  tiles[PX.BARK] = fromMul(bark);
  tiles[PX.CACTUS] = fromMul(cactus);
  tiles[PX.HIERO] = fromMul(hiero);
  tiles[PX.CAVE_SIDE] = fromHex(caveSide, PX_REF.rock);
  tiles[PX.CAVE_TOP] = fromHex(caveTop, PX_REF.rock);
  tiles[PX.CAVE_FLAG] = fromHex(caveFlag, PX_REF.tile);
  tiles[PX.SIDING] = fromMul(siding);
  tiles[PX.TIN] = fromMul(tinSheet);
  tiles[PX.ASHLAR] = fromMul(ashlar);
  tiles[PX.MUDBRICK] = fromMul(mudBrick);
  tiles[PX.TRIM] = fromMul(trimBoard);
  tiles[PX.BOARD] = fromMul(wallBoard);
  // more texture: every tile's detail is pushed away from its own mean (per channel, in ratio space,
  // so its average tint and the hand-placed colour underneath are kept); the ground reads hardest
  const GAIN: Record<number, number> = {
    [PX.SAND]: 1.6, [PX.SAND_SIDE]: 1.6, [PX.PACKED]: 1.55, [PX.ROCK_TOP]: 1.45, [PX.ROCK_SIDE]: 1.45,
    [PX.TILE_TOP]: 1.3, [PX.TILE_SIDE]: 1.3, [PX.DIRT_TOP]: 1.5, [PX.DIRT_SIDE]: 1.45, [PX.GRASS_TOP]: 1.2,
    [PX.GRASS_SIDE]: 1.35, [PX.MUD]: 1.45, [PX.WOOD]: 1.2, [PX.BRICK]: 1.25, [PX.ADOBE]: 1.35, [PX.ROCK]: 1.5,
    [PX.METAL]: 1.15, [PX.CLOTH]: 1.15, [PX.BARK]: 1.25, [PX.CACTUS]: 1.1, [PX.HIERO]: 1.2, [PX.CAVE_SIDE]: 1.15, [PX.CAVE_TOP]: 1.15, [PX.CAVE_FLAG]: 1.1,
    [PX.SIDING]: 1.12, [PX.TIN]: 1.1, [PX.ASHLAR]: 1.3, [PX.MUDBRICK]: 1.3, [PX.TRIM]: 1.1, [PX.BOARD]: 1.12,
  };
  for (let l = 0; l < PX_LAYERS; l++) {
    const t = tiles[l], g = GAIN[l] ?? 1;
    if (g === 1) continue;
    for (let c = 0; c < 3; c++) {
      let m = 0;
      for (let i = c; i < t.length; i += 3) m += Math.log(Math.max(t[i], 1e-3));
      m = Math.exp(m / (S * S));
      for (let i = c; i < t.length; i += 3) t[i] = Math.min(3.98, m * Math.pow(Math.max(t[i], 1e-3) / m, g));
    }
  }
  const data = new Uint8Array(S * S * 4 * PX_LAYERS);
  for (let l = 0; l < PX_LAYERS; l++) {
    const t = tiles[l];
    const o = l * S * S * 4;
    for (let i = 0; i < S * S; i++) {
      data[o + i * 4] = Math.max(0, Math.min(255, Math.round((t[i * 3] / 4) * 255)));
      data[o + i * 4 + 1] = Math.max(0, Math.min(255, Math.round((t[i * 3 + 1] / 4) * 255)));
      data[o + i * 4 + 2] = Math.max(0, Math.min(255, Math.round((t[i * 3 + 2] / 4) * 255)));
      data[o + i * 4 + 3] = 255;
    }
  }
  const tex = new THREE.DataArrayTexture(data, S, S, PX_LAYERS);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  // crisp up close, no shimmer in the distance
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  atlas = tex;
  console.log(`[pixeltex] ${PX_LAYERS} layers ${S}px synthesised in ${(performance.now() - t0).toFixed(0)}ms`);
  return tex;
}

/**
 * GLSL: sample a pixel layer on an axis-aligned face. `p` is the world / object
 * position (m), `n` the face normal; the tile's +v runs down the face on walls.
 * Returns the colour ratio (1 = unchanged).
 */
export const PIXEL_GLSL = /* glsl */ `
uniform highp sampler2DArray uPxTex;
vec2 pxUV(vec3 p, vec3 n) {
  vec3 a = abs(n);
  vec2 uv = a.y > max(a.x, a.z) ? p.xz : (a.x > a.z ? vec2(p.z, -p.y) : vec2(p.x, -p.y));
  return uv * ${(PX_PER_M / PX_SIZE).toFixed(5)};
}
vec3 pxSample(vec2 uv, float layer) { return texture(uPxTex, vec3(uv, layer)).rgb * 4.0; }
// grazing views (the ground seen from a riding camera): pick the mip from the minor axis of the
// texel footprint (up to 4:1, a one-tap stand-in for anisotropic filtering) so the pixel art
// stays crisp instead of melting into the average. gx / gy: screen derivatives of uv.
vec3 pxSampleG(vec2 uv, vec2 gx, vec2 gy, float layer) {
  float lx = length(gx), ly = length(gy);
  float k = min(1.0, 4.0 * min(lx, ly) / max(max(lx, ly), 1e-8));
  if (lx > ly) gx *= k; else gy *= k;
  return textureGrad(uPxTex, vec3(uv, layer), gx, gy).rgb * 4.0;
}
`;

/**
 * GLSL (props' building skins; with PIXEL_GLSL): the foot of a wall, in pixels on the same texel grid.
 * Object space y 0 is the model's base. Splash-back grime rises to a ragged edge 0.45-0.95 m up (dithered
 * on its top texel); sand is banked against the wall in low drifts (now and then a deeper one, up to half a
 * metre); sparse crusts of lichen (pale sage, now and then rust-orange) and a little dark moss cling in
 * the grime band, thicker on stone. Roofs, floors and the other layers (rock, cactus, canvas, bark) are
 * left alone.
 */
export const PIXEL_WEATHER_GLSL = /* glsl */ `
#define PX_WEATHER
float pxWH(float a, float b) { return fract(sin(a * 127.1 + b * 311.7) * 43758.5453); }
vec3 pxWeather(vec3 col, vec3 p, vec3 n, float layer) {
  vec3 a = abs(n);
  if (a.y > 0.5) return col;
  bool stone = layer == ${PX.ASHLAR}.0 || layer == ${PX.BRICK}.0 || layer == ${PX.HIERO}.0;
  bool bld = stone || layer == ${PX.SIDING}.0 || layer == ${PX.TRIM}.0 || layer == ${PX.ADOBE}.0 || layer == ${PX.MUDBRICK}.0;
  if (!bld) return col;
  float u = floor((a.x > a.z ? p.z : p.x) * ${PX_PER_M}.0);
  float h = floor(p.y * ${PX_PER_M}.0);
  float e = 7.0 + floor(pxWH(floor(u / 3.0), 7.0) * 3.0) + floor(pxWH(floor(u / 11.0), 3.0) * 6.0);
  if (h >= e + 4.0) return col;
  // drifts: a low bank everywhere, a deeper rounded drift on some stretches of wall
  float sd = 1.0 + floor(pxWH(floor(u / 4.0), 11.0) * 2.0) + floor(sin(u * 0.13) * 1.5 + 1.5);
  float dc = floor(u / 24.0), dk = pxWH(dc, 19.0);
  if (dk < 0.35) { float t = (u - dc * 24.0) / 23.0; sd += floor(sin(t * 3.14159) * (3.0 + dk * 12.0)); }
  if (h < sd) return mix(col, vec3(0.74, 0.47, 0.22) * (0.9 + 0.2 * pxWH(u, h)), h < sd - 1.0 ? 0.66 : mod(u, 2.0) < 1.0 ? 0.62 : 0.3);
  // lichen and moss: clumps of 2x2 texel cells, ragged at their texel edges, thinning out with height
  float lc = pxWH(floor(u / 2.0) + 5.0, floor(h / 2.0) + 37.0);
  float lt = (stone ? 0.16 : 0.06) * (1.0 - h / (e + 4.0));
  if (lc < lt && pxWH(u + 3.0, h + 9.0) < 0.78) {
    float kind = pxWH(floor(u / 6.0), floor(h / 6.0) + 51.0);
    vec3 lic = kind < 0.16 ? vec3(0.7, 0.42, 0.17) : kind < 0.3 && h < e ? vec3(0.24, 0.27, 0.15) : vec3(0.58, 0.62, 0.47);
    return mix(col, lic * (0.92 + 0.16 * pxWH(u, h + 3.0)), 0.7);
  }
  if (h >= e) return col;
  vec3 g = col * vec3(0.82, 0.77, 0.7);
  return h >= e - 1.0 && mod(u + h, 2.0) < 1.0 ? col : g;
}
`;
