// THE SOUL BOOK'S PAGES: every spread painted on vellum in iron-gall ink, with almost no words.
// A spread is two pages (1024 x 1280 canvases) laid onto the 3D book (scenes/thoth/SoulBook).
// The pictures are all photographs of the game's own models: creatures, guns, gear, pocket items,
// coins and skulls are the hand-inked plates of ui/ItemArt (two kinds registered here: 'soul:foe:<id>'
// for a bounty, 'soul:entry:<codex key>' for a boss), the tarot cards drawn are the cards' own 3D
// vignettes shot through ui/CardStudio, tipped onto the page in painted parchment frames (ui/InkPanel).
// Typography (Alagard) is the only thing drawn directly; the vellum is painted once per side and kept.
//
// Each painted page lists its entries (rects in page pixels) so the book can lift the one under the
// cursor and raise a creature above the page when its plate is clicked.
import * as THREE from 'three';
import { FONT } from '../../ui/PixelUI';
import { ItemArt, registerArtKind, type ArtSubject } from '../../ui/ItemArt';
import { drawPanel, panel } from '../../ui/InkPanel';
import { KitBake, drawKit } from '../../ui/kit/KitBake';
import { CardStudio } from '../../ui/CardStudio';
import { Kit } from '../../ui/TarotCards';
import { vignetteShot } from '../../ui/SkillArt';
import { Puppet } from '../../ui/codex/Puppet';
import { entryPuppet } from '../../ui/codex/Plate';
import { Codex } from '../../meta/Codex';
import { ENEMIES } from '../../enemies/EnemyDefs';
import { modelEntry } from '../../models/lookup';
import { hourglassFrame } from '../../models/props/hourglass';
import { buildVoxelGeometry } from '../../../engine/voxel/Mesher';
import type { RigSpec } from '../../../engine/voxel/Rig';
import type { SoulData, Tally, CardTally } from './SoulData';
import { GLYPH_BITMAPS } from './HallModels';

export const PAGE_W = 1024;
export const PAGE_H = 1280;

/** the chapters, one silk ribbon each (colour, the brass charm's glyph: GLYPH_BITMAPS index) */
export const CHAPTERS = [
  { key: 'ride', name: 'THE RIDE', ribbon: 0xa8221a, glyph: 5 },
  { key: 'beasts', name: 'BESTIARY', ribbon: 0x2a7a4a, glyph: 4 },
  { key: 'arms', name: 'ARSENAL', ribbon: 0x2e4e8a, glyph: 6 },
  { key: 'tarot', name: 'TAROT', ribbon: 0x5a2a7a, glyph: 1 },
  { key: 'records', name: 'RECORDS', ribbon: 0xc89a30, glyph: 0 },
  { key: 'deaths', name: 'THE DUAT', ribbon: 0x26221e, glyph: 3 },
];

export interface PageEntry {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** a model to raise above the book ('foe:<id>' / 'entry:<codex key>') */
  inspect?: string;
}
export interface Painted {
  cv: HTMLCanvasElement;
  entries: PageEntry[];
  /** pictures not drawn yet (the page is painted again when they land) */
  missing: number;
}
type PageFn = (p: Pen) => void;
export interface Spread {
  chapter: number;
  left: PageFn;
  right: PageFn;
}

// ======================================================================= art kinds for the plates
const settle = (p: Puppet) => {
  for (let i = 0; i < 4; i++) p.update(0.25);
};
function puppetSubject(p: Puppet | null, m: THREE.Material): ArtSubject | null {
  if (!p) return null;
  settle(p);
  p.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh.material as THREE.Material & { transparent?: boolean }).transparent) mesh.material = m;
  });
  return { obj: p.root, yaw: 0.5, tilt: 0.04, pitch: 0.22, plate: true, fill: 0.9, dispose: () => p.dispose() };
}
let kinds = false;
function registerKinds() {
  if (kinds) return;
  kinds = true;
  // 'soulbare:' is the same picture without ItemArt's round paper plate: the page sets it in its own
  // angular well (Pen.art), never on a disc
  registerArtKind('soulbare', (id, m) => {
    const sub = soulSubject(id, m);
    if (sub) sub.plate = false;
    return sub;
  });
  registerArtKind('soul', soulSubject);
}
function soulSubject(id: string, m: THREE.Material): ArtSubject | null {
  {
    if (id.startsWith('foe:')) {
      const d = ENEMIES[id.slice(4)];
      return d ? puppetSubject(Puppet.enemy(d, { material: m as never, castShadow: false }), m) : null;
    }
    if (id.startsWith('entry:')) {
      const e = Codex.entry(id.slice(6));
      return e ? puppetSubject(entryPuppet(e, null), m) : null;
    }
    if (id === 'hourglass') {
      const geo = buildVoxelGeometry(hourglassFrame(), { voxelSize: 1 / 90, pivot: 'center' });
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, m));
      return { obj: g, yaw: 0.5, pitch: 0.3, plate: true, dispose: () => geo.dispose() };
    }
    return null;
  }
}

// ======================================================================= the tarot cards' photographs
const cards = new Map<string, HTMLCanvasElement | null>();
const cardQ: string[] = [];
let cardJob: Generator<void, void, void> | null = null;
/** a card family's vignette, photographed for the page (null until shot) */
export function cardArt(fam: string): HTMLCanvasElement | null {
  if (cards.has(fam)) return cards.get(fam) ?? null;
  if (!cardQ.includes(fam)) cardQ.push(fam);
  return null;
}
/** shoot queued card vignettes, a slice a frame (true while some are left) */
export function pumpCards(renderer: THREE.WebGLRenderer, hero: RigSpec | null, budgetMs = 6) {
  if (!cardJob && cardQ.length) cardJob = shootCards(renderer, hero);
  if (!cardJob) return false;
  const t0 = performance.now();
  try {
    do {
      if (cardJob.next().done) {
        cardJob = null;
        break;
      }
    } while (performance.now() - t0 < budgetMs);
  } catch (e) {
    console.warn('[soul book] card art', e);
    for (const f of cardQ.splice(0)) cards.set(f, null);
    cardJob = null;
  }
  return !!cardJob || cardQ.length > 0;
}
function* shootCards(renderer: THREE.WebGLRenderer, hero: RigSpec | null): Generator<void, void, void> {
  const studio = new CardStudio(renderer);
  const kit = new Kit(hero, hero ? hero.name + ':soulcard' : '', (modelEntry('revolver_standard')?.() as RigSpec | undefined) ?? null);
  try {
    while (cardQ.length) {
      const fam = cardQ[0];
      try {
        const it = vignetteShot(fam, kit, 240 / 200, 'screen');
        let r = it.next();
        while (!r.done) {
          yield;
          r = it.next();
        }
        yield;
        cards.set(fam, studio.shoot(r.value, 240, 200, 2));
      } catch (e) {
        console.warn('[soul book] vignette', fam, e);
        cards.set(fam, null);
      }
      cardQ.shift();
      kit.flush();
      yield;
    }
  } finally {
    kit.dispose();
    studio.dispose();
  }
}

// ======================================================================= vellum
const vellum: Partial<Record<'L' | 'R', HTMLCanvasElement>> = {};
/** a 256² tile of smooth value noise (0..1) for the vellum's mottling */
let tile: Float32Array | null = null;
function noiseTile() {
  if (tile) return tile;
  const N = 256, g = 16;
  const lat = new Float32Array((g + 1) * (g + 1));
  let s = 9127;
  for (let i = 0; i < lat.length; i++) {
    s = (s * 16807) % 2147483647;
    lat[i] = s / 2147483647;
  }
  for (let y = 0; y <= g; y++) lat[y * (g + 1) + g] = lat[y * (g + 1)];
  for (let x = 0; x <= g; x++) lat[g * (g + 1) + x] = lat[x];
  tile = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * g, fy = (y / N) * g;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      let u = fx - ix, v = fy - iy;
      u = u * u * (3 - 2 * u);
      v = v * v * (3 - 2 * v);
      const a = lat[iy * (g + 1) + ix], b = lat[iy * (g + 1) + ix + 1], c = lat[(iy + 1) * (g + 1) + ix], d = lat[(iy + 1) * (g + 1) + ix + 1];
      tile[y * N + x] = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
  return tile;
}
const nt = (x: number, y: number) => {
  const t = noiseTile();
  return t[((Math.floor(y) & 255) << 8) | (Math.floor(x) & 255)];
};

// ======================================================================= illumination
// The page is UI, so its ornament is hand-authored pixel sprites: a lotus frieze round the frame,
// gilded glyph boxes at the corners and at each chapter's head, little inked doodles in the margins.
type Pal = Record<string, string>;
const ILL = {
  ink: '#2e1608', red: '#9a2414', redD: '#62120a', lapis: '#2a4c88', lapisD: '#18305e', mal: '#357252',
  gold: '#c8961e', goldHi: '#f6d77a', goldSh: '#7a520c', glint: '#fff6d4',
};
const FRIEZE: Pal = { o: '#3e200c', r: '#a42a16', b: '#2e5490', m: '#3a7650', g: '#c49428' };
// every frieze sprite is 8 rows, its tip on row 0 and its foot on row 7
const LOTUS = ['....o....', '...oro...', '.o.oro.o.', 'obooroobo', 'obborobbo', '.ooooooo.', '...omo...', '...ooo...'];
const BUD = ['.....', '..o..', '.oro.', '.oro.', 'omrmo', 'ommmo', '.ooo.', '..o..'];
const DOT = ['...', '...', '...', '.g.', 'ggg', '.g.', '...', '...'];
const LOZENGE = ['...o...', '..ogo..', '.ogrgo.', 'ogrrrgo', '.ogrgo.', '..ogo..', '...o...'];
/** the margins' doodles (GLYPH_BITMAPS): scarab, ankh, feather, eye, reed */
const MARG = [4, 2, 3, 1, 7];
const MARG_WASH = ['#c25a3c', '#5a7cb0', '#c89a48', '#5e9a6e'];

/** a pixel sprite, its tip pointing `dir`; (x, y) is the top-left of its box */
function stamp(c: CanvasRenderingContext2D, rows: string[], x: number, y: number, px: number, pal: Pal, dir: 'up' | 'down' | 'left' | 'right' = 'up', alpha = 0.92) {
  const R = rows.length, C = rows[0].length;
  c.globalAlpha = alpha;
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      const col = pal[rows[i][j]];
      if (!col) continue;
      const sx = dir === 'up' ? j : dir === 'down' ? C - 1 - j : dir === 'left' ? i : R - 1 - i;
      const sy = dir === 'up' ? i : dir === 'down' ? R - 1 - i : j;
      c.fillStyle = col;
      c.fillRect(x + sx * px, y + sy * px, px, px);
    }
  c.globalAlpha = 1;
}

/** a gilded glyph box: an ink and gold frame, a dithered lapis (or red) ground, the glyph in bevelled gold
 *  with an ink outline and a cast shadow. n cells a side, `fr` frame rings, `gs` cells per glyph pixel */
function illum(c: CanvasRenderingContext2D, g: string[], x: number, y: number, cell: number, n: number, gs: number, fr: number, red: boolean, stars = false) {
  const gw = g[0].length * gs, gh = g.length * gs;
  const ox = Math.floor((n - gw) / 2), oy = Math.floor((n - gh) / 2);
  const isG = (i: number, j: number) => {
    const a = i - oy, b = j - ox;
    return a >= 0 && b >= 0 && a < gh && b < gw && g[Math.floor(a / gs)][Math.floor(b / gs)] === '#';
  };
  const near = (i: number, j: number, r: number) => {
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (isG(i + a, j + b)) return true;
    return false;
  };
  const [G0, G1] = red ? [ILL.red, ILL.redD] : [ILL.lapis, ILL.lapisD];
  let glint = false;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const ring = Math.min(i, j, n - 1 - i, n - 1 - j);
      let col: string;
      if (ring < fr) {
        // the frame: ink, a bevelled gold fillet (lit top and left), plain gold, ink
        if (ring === 0 || (fr > 2 && ring === fr - 1)) col = ILL.ink;
        else if (ring === 1) col = i === 1 || j === 1 ? ILL.goldHi : ILL.goldSh;
        else col = ILL.gold;
      } else if (isG(i, j)) {
        const up = !isG(i - 1, j) || !isG(i, j - 1), dn = !isG(i + 1, j) || !isG(i, j + 1);
        col = up ? ILL.goldHi : dn ? ILL.goldSh : ILL.gold;
        if (up && !glint && gs > 1) (col = ILL.glint), (glint = true);
      } else if (near(i, j, 1)) col = ILL.ink;
      else if (isG(i - 2, j - 2)) col = G1;
      else {
        const t = (i + j) / (2 * n);
        col = t > 0.8 || (t > 0.6 && (i + j) % 2 === 0) ? G1 : G0;
        if (stars && !near(i, j, 2) && (i * 7 + j * 13) % 29 === 0) col = ILL.goldHi;
      }
      c.fillStyle = col;
      c.fillRect(x + j * cell, y + i * cell, cell, cell);
    }
}

/** a little inked doodle: the glyph washed in colour inside a pen outline, centred on (cx, cy) */
function doodle(c: CanvasRenderingContext2D, g: string[], cx: number, cy: number, px: number, wash: string) {
  const R = g.length + 2, C = g[0].length + 2;
  const isG = (i: number, j: number) => i >= 1 && j >= 1 && i <= g.length && j <= g[0].length && g[i - 1][j - 1] === '#';
  const x0 = Math.round(cx - (C * px) / 2), y0 = Math.round(cy - (R * px) / 2);
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      let col: string | null = null, a = 0.88;
      if (isG(i, j)) (col = wash), (a = 0.8);
      else
        for (let u = -1; u <= 1 && !col; u++) for (let v = -1; v <= 1; v++) if (isG(i + u, j + v)) {
          col = ILL.ink;
          break;
        }
      if (!col) continue;
      c.globalAlpha = a;
      c.fillStyle = col;
      c.fillRect(x0 + j * px, y0 + i * px, px, px);
    }
  c.globalAlpha = 1;
}

/** the ruled frame of a page side (page px) */
function frameOf(side: 'L' | 'R') {
  return { fx0: side === 'L' ? 52 : 70, fx1: side === 'L' ? PAGE_W - 70 : PAGE_W - 52, fy0: 52, fy1: PAGE_H - 56 };
}
/** the frieze band: between the rules at inset 9 and 43 */
const BAND0 = 9, BAND1 = 43;

/** sprites along one edge of the frieze, base on the inner rule, leaving room for doodles at `gaps` */
function frieze(c: CanvasRenderingContext2D, a0: number, a1: number, depth: number, dir: 'up' | 'down' | 'left' | 'right', gaps: number[]) {
  const px = 3, seq = [LOTUS, DOT, BUD, DOT], sp = 7;
  const items: [string[], number][] = [];
  let at = 0;
  for (let k = 0; ; k++) {
    const sp1 = seq[k % 4][0].length * px;
    if (at + sp1 > a1 - a0) break;
    items.push([seq[k % 4], at]);
    at += sp1 + sp;
  }
  // end on a flower, centred
  while (items.length > 1 && items[items.length - 1][0] !== LOTUS) items.pop();
  const last = items[items.length - 1];
  const off = a0 + (a1 - a0 - (last[1] + last[0][0].length * px)) / 2;
  for (const [spr, u] of items) {
    const w = spr[0].length * px, mid = off + u + w / 2;
    if (gaps.some((g) => Math.abs(g - mid) < 30)) continue;
    if (dir === 'up' || dir === 'down') stamp(c, spr, off + u, depth, px, FRIEZE, dir);
    else stamp(c, spr, depth, off + u, px, FRIEZE, dir);
  }
}

/** the bare page: warm vellum with mottling, fibres, a little foxing, darker at the edges and into the gutter, a ruled frame */
function vellumPage(side: 'L' | 'R') {
  const hit = vellum[side];
  if (hit) return hit;
  const W = PAGE_W, H = PAGE_H;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(W, H);
  const d = img.data;
  const base = [240, 226, 192];
  // foxing: a few soft rust spots
  const fox: [number, number, number][] = [];
  let s = side === 'L' ? 331 : 977;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) fox.push([rnd() * W, rnd() * H, 4 + rnd() * 16]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const m = nt(x * 0.06, y * 0.06) * 0.55 + nt(x * 0.21 + 70, y * 0.21 + 31) * 0.3 + nt(x * 0.9 + 13, y * 0.9 + 77) * 0.15;
      const fib = nt(x * 2.1 + 40, y * 0.18 + 9) - 0.5;
      const grain = nt(x * 3.7, y * 3.7 + 120) - 0.5;
      // distance into the gutter (the spine edge) and to the other three edges
      const gx = side === 'L' ? (W - x) / W : x / W;
      const ox = side === 'L' ? x / W : (W - x) / W;
      const edge = Math.min(ox * 6, (y / H) * 7, ((H - y) / H) * 7, 1);
      const gut = Math.min(1, gx * 9);
      let k = 0.93 + (m - 0.5) * 0.13 + fib * 0.035 + grain * 0.03;
      k *= 0.86 + 0.14 * edge;
      k *= 0.8 + 0.2 * gut;
      let r = base[0] * k, g = base[1] * k, b = base[2] * k * (0.97 + (m - 0.5) * 0.06);
      for (const [fx, fy, fr] of fox) {
        const q = Math.hypot(x - fx, y - fy) / fr;
        if (q < 1.6) {
          const a = Math.max(0, 1 - q / 1.6) * 0.16;
          r -= 40 * a;
          g -= 62 * a;
          b -= 80 * a;
        }
      }
      const i = (y * W + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  // the ruled frame: a strong rule, two hairlines holding a lotus frieze, drawn by a steady but human hand
  const { fx0: x0, fx1: x1, fy0, fy1 } = frameOf(side);
  const rule = (inset: number, w: number, a: number) => {
    c.strokeStyle = `rgba(66,34,12,${a})`;
    c.lineWidth = w;
    c.beginPath();
    const pts: [number, number][] = [[x0 + inset, 52 + inset], [x1 - inset, 52 + inset], [x1 - inset, H - 56 - inset], [x0 + inset, H - 56 - inset]];
    for (let k = 0; k <= 4; k++) {
      const [ax, ay] = pts[k % 4], [bx, by] = pts[(k + 1) % 4];
      for (let t = 0; t <= 1; t += 0.05) {
        const wob = Math.sin((ax + ay) * 0.01 + t * 9.1 + inset) * 0.9;
        const px = ax + (bx - ax) * t + (ay === by ? 0 : wob), py = ay + (by - ay) * t + (ay === by ? wob : 0);
        if (k === 0 && t === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
    }
    c.stroke();
  };
  rule(0, 3.4, 0.75);
  rule(BAND0, 1.5, 0.62);
  rule(BAND1, 1.5, 0.62);
  // the frieze: lotus, bud, lotus, pointing out from the text; gaps for the doodles (bottom centre, outer middle)
  const outer = side === 'L' ? 'left' : 'right';
  const midX = (x0 + x1) / 2, midY = (fy0 + fy1) / 2, deep = 24;
  frieze(c, x0 + 46, x1 - 46, fy0 + BAND1 - 3 - deep, 'up', []);
  frieze(c, x0 + 46, x1 - 46, fy1 - BAND1 + 3, 'down', [midX]);
  frieze(c, fy0 + 46, fy1 - 46, x0 + BAND1 - 3 - deep, 'left', outer === 'left' ? [midY] : []);
  frieze(c, fy0 + 46, fy1 - 46, x1 - BAND1 + 3, 'right', outer === 'right' ? [midY] : []);
  // gilded suns at the corners
  for (const [cx, cy] of [[x0, fy0], [x1, fy0], [x0, fy1], [x1, fy1]]) illum(c, GLYPH_BITMAPS[5], (cx < W / 2 ? cx + 7 : cx - 46), cy < H / 2 ? cy + 7 : cy - 46, 3, 13, 1, 2, true);
  vellum[side] = cv;
  return cv;
}

// ======================================================================= the pen
const INK = '#1c0c04', SEPIA = '#4e2c14', RUBRIC = '#8a1a0c', GILT = '#8a5a0a', DIM = '#6e5034';
const fmt = (n: number) => (n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(n)));
const clock = (s: number) => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
};

class Pen {
  entries: PageEntry[] = [];
  missing = 0;
  /** the writing block (page px) */
  x0: number;
  x1: number;
  y0 = 240;
  y1 = PAGE_H - 100;
  /** the chapter's glyph (GLYPH_BITMAPS index) for the illuminated initial */
  glyph = 5;
  constructor(public c: CanvasRenderingContext2D, public side: 'L' | 'R', public seed = 0) {
    this.x0 = side === 'L' ? 100 : 118;
    this.x1 = side === 'L' ? PAGE_W - 118 : PAGE_W - 100;
  }
  get cx() {
    return (this.x0 + this.x1) / 2;
  }
  get w() {
    return this.x1 - this.x0;
  }
  text(s: string, x: number, y: number, size: number, col = INK, align: CanvasTextAlign = 'center', maxW = 0) {
    const c = this.c;
    c.font = `${size}px '${FONT}'`;
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    if (maxW > 0) {
      let t = s;
      while (t.length > 3 && c.measureText(t).width > maxW) t = t.slice(0, -1);
      if (t !== s) s = t.replace(/\s+$/, '') + '.';
    }
    // iron-gall ink: a bleed into the vellum, then the letter itself, laid on with weight
    c.save();
    c.fillStyle = col;
    c.globalAlpha = 0.3;
    c.shadowColor = col;
    c.shadowBlur = size * 0.07;
    c.fillText(s, x, y + 0.8);
    c.restore();
    c.fillStyle = col;
    c.fillText(s, x, y);
    c.strokeStyle = col;
    c.lineJoin = 'round';
    c.lineWidth = Math.max(1, size * 0.035);
    c.strokeText(s, x, y);
  }
  /** a name over up to two lines, centred */
  name(s: string, x: number, y: number, size: number, maxW: number, col = INK) {
    const c = this.c;
    c.font = `${size}px '${FONT}'`;
    if (c.measureText(s).width <= maxW) return this.text(s, x, y, size, col);
    const words = s.split(' ');
    let a = '';
    let i = 0;
    for (; i < words.length; i++) {
      const n = a ? a + ' ' + words[i] : words[i];
      if (c.measureText(n).width > maxW && a) break;
      a = n;
    }
    this.text(a, x, y - size * 0.5, size, col, 'center', maxW);
    this.text(words.slice(i).join(' '), x, y + size * 0.5, size, col, 'center', maxW);
  }
  /** the chapter's head: a gilded glyph initial beside red capitals (and a sepia line under them),
   *  over a double rule with a gilt lozenge, closed by lotus buds */
  rubric(s: string, sub?: string) {
    const c = this.c, B = 112, top = 98;
    c.font = `72px '${FONT}'`;
    const tw = c.measureText(s).width;
    c.font = `38px '${FONT}'`;
    const sw = sub ? c.measureText(sub).width : 0;
    const gx = Math.round(this.cx - (B + 26 + Math.max(tw, sw)) / 2);
    illum(c, GLYPH_BITMAPS[this.glyph % GLYPH_BITMAPS.length], gx, top, 4, 28, 2, 4, this.glyph % 2 === 1, true);
    const tx = gx + B + 26;
    this.text(s, tx, sub ? top + 62 : top + 82, 72, RUBRIC, 'left');
    if (sub) this.text(sub, tx, top + 104, 38, SEPIA, 'left');
    const y = 226, a = this.x0 + 34, b = this.x1 - 34;
    c.strokeStyle = 'rgba(138,26,12,0.85)';
    for (const [dy, w] of [[-4, 2.8], [4, 1.3]] as const) {
      c.lineWidth = w;
      for (const [u, v] of [[a, this.cx - 18], [this.cx + 18, b]]) {
        c.beginPath();
        c.moveTo(u, y + dy);
        c.quadraticCurveTo((u + v) / 2, y + dy + 1.5, v, y + dy);
        c.stroke();
      }
    }
    stamp(c, LOZENGE, this.cx - 10.5, y - 10.5, 3, FRIEZE, 'up', 0.95);
    stamp(c, BUD, a - 26, y - 7.5, 3, FRIEZE, 'left', 0.9);
    stamp(c, BUD, b + 2, y - 7.5, 3, FRIEZE, 'right', 0.9);
  }
  /** an inked illustration fitted in a square box */
  art(key: string | null | undefined, x: number, y: number, s: number) {
    if (!key) return;
    // the piece without ItemArt's round paper plate, set in the page's own stepped well instead
    const bare = key.replace(/^model:/, 'bare:').replace(/^soul:/, 'soulbare:');
    if (bare !== key) this.well(x, y, s);
    const cv = ItemArt.get(bare, s);
    if (!cv) {
      this.missing++;
      return;
    }
    const c = this.c;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(cv, x, y, s, s);
    if (cv.width < Math.min(176, s) * 0.9) this.missing++;
  }
  entry(e: PageEntry) {
    this.entries.push(e);
  }
  /** an inked stepped well for a picture: a square plate with its corners cut in two steps (a pylon's
   *  profile, never a disc), washed lighter from the upper left, pen-hatched toward the lower right, its
   *  rule drawn by a steady but human hand, a gilt lozenge pinned at its head */
  well(x: number, y: number, s: number) {
    const c = this.c;
    const cx = x + s / 2, cy = y + s / 2, ph = (x * 0.013 + y * 0.007 + this.seed) % 97;
    const path = (r: number, step: number, wob: number, dx = 0, dy = 0) => {
      // corners cut by two steps: out along the edge, in, out again (a stepped chamfer)
      const a = r - step * 2, b = r - step;
      const q: [number, number][] = [[-a, -r], [a, -r], [a, -b], [b, -b], [b, -a], [r, -a], [r, a], [b, a], [b, b], [a, b], [a, r], [-a, r], [-a, b], [-b, b], [-b, a], [-r, a], [-r, -a], [-b, -a], [-b, -b], [-a, -b]];
      c.beginPath();
      q.forEach(([px, py], i) => {
        const jx = (nt(i * 2.1 + ph, ph * 3) - 0.5) * 2 * wob, jy = (nt(i * 2.1 + ph + 50, ph * 3 + 9) - 0.5) * 2 * wob;
        if (i === 0) c.moveTo(cx + dx + px + jx, cy + dy + py + jy);
        else c.lineTo(cx + dx + px + jx, cy + dy + py + jy);
      });
      c.closePath();
    };
    const r = s * 0.5, st = s * 0.075, lw = Math.max(2, s * 0.016);
    c.save();
    // its shadow, hard and down-right
    path(r, st, 0, s * 0.025, s * 0.03);
    c.fillStyle = 'rgba(70,38,14,0.16)';
    c.fill();
    // the plate: lit from the upper left
    path(r, st, 0.6);
    const gr = c.createLinearGradient(x, y, x + s, y + s);
    gr.addColorStop(0, 'rgba(255,247,226,0.62)');
    gr.addColorStop(0.55, 'rgba(236,214,172,0.32)');
    gr.addColorStop(1, 'rgba(150,104,52,0.26)');
    c.fillStyle = gr;
    c.fill();
    // pen hatching in its shaded corner
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(62,32,12,0.2)';
    c.lineWidth = Math.max(1, lw * 0.55);
    c.beginPath();
    for (let k = s * 0.95; k < s * 2; k += Math.max(5, s * 0.045)) {
      c.moveTo(x + k - s, y + s);
      c.lineTo(x + s, y + k - s);
    }
    c.stroke();
    c.restore();
    // the rules: a strong outer one, a hairline stepped inside it
    c.lineJoin = 'miter';
    path(r, st, 0.9);
    c.strokeStyle = 'rgba(28,12,4,0.82)';
    c.lineWidth = lw;
    c.stroke();
    path(r - st * 0.8, st * 0.8, 0.7);
    c.strokeStyle = 'rgba(78,44,20,0.5)';
    c.lineWidth = Math.max(1, lw * 0.5);
    c.stroke();
    // the gilt lozenge pinned at its head
    const lz = Math.max(5, s * 0.05);
    c.beginPath();
    c.moveTo(cx, y - lz * 0.9);
    c.lineTo(cx + lz, y + lz * 0.1);
    c.lineTo(cx, y + lz * 1.1);
    c.lineTo(cx - lz, y + lz * 0.1);
    c.closePath();
    c.fillStyle = GILT;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = Math.max(1, lw * 0.6);
    c.stroke();
    c.restore();
  }
  /** an illustrated tally: the picture, the number under it, a word under that */
  tally(id: string, art: string, value: string, label: string, x: number, y: number, w: number, h: number, o: { inspect?: string; big?: number; col?: string } = {}) {
    const big = o.big ?? 100;
    const s = Math.max(60, Math.min(w * 0.64, h - big * 0.86 - 58));
    this.art(art, x + (w - s) / 2, y, s);
    this.text(value, x + w / 2, y + s + big * 0.84, big, o.col ?? INK);
    this.text(label, x + w / 2, y + s + big * 0.84 + 44, 36, SEPIA, 'center', w - 8);
    this.entry({ id, x, y, w, h, inspect: o.inspect });
  }
  /** a creature (or killer) plate: inked figure, its name, a big count, and the all-time count small */
  plate(id: string, t: Tally, x: number, y: number, w: number, h: number, live: boolean) {
    const s = Math.max(60, Math.min(w - 16, h - 124));
    if (t.boss) {
      // bosses stand in a gilt stepped frame round their well (no round frames: docs/STYLE.md)
      const c = this.c;
      const r = s * 0.56, st = s * 0.08, a = r - st * 2, b = r - st, cx = x + w / 2, cy = y + s * 0.5;
      const q: [number, number][] = [[-a, -r], [a, -r], [a, -b], [b, -b], [b, -a], [r, -a], [r, a], [b, a], [b, b], [a, b], [a, r], [-a, r], [-a, b], [-b, b], [-b, a], [-r, a], [-r, -a], [-b, -a], [-b, -b], [-a, -b]];
      c.strokeStyle = 'rgba(154,106,20,0.78)';
      c.lineWidth = 3;
      c.lineJoin = 'miter';
      c.beginPath();
      q.forEach(([px, py], i) => (i ? c.lineTo(cx + px, cy + py) : c.moveTo(cx + px, cy + py)));
      c.closePath();
      c.stroke();
    }
    this.art(t.art, x + (w - s) / 2, y, s);
    this.name(t.name, x + w / 2, y + s + 32, 32, w - 8, t.boss ? RUBRIC : INK);
    const n = live ? t.n : t.all;
    const cnt = (n > 0 || !live ? 'x' : '') + fmt(n);
    if (!live) this.text(cnt, x + w / 2, y + s + 116, 76, n > 0 ? INK : DIM);
    else {
      this.text(cnt, x + w / 2 + 8, y + s + 116, 76, n > 0 ? INK : DIM, 'right');
      this.text(fmt(t.all), x + w / 2 + 22, y + s + 116, 40, SEPIA, 'left');
    }
    this.entry({ id, x, y, w, h, inspect: t.inspect });
  }
  /** a painted gauge: a hand-ruled trough with chamfered ends, pen-hatched where empty, a watercolour wash poured to the
   *  value (a deeper belly, a dried tide line, granulation, a wet glint), inked graduations */
  bar(x: number, y: number, w: number, h: number, frac: number, color: string, seed = 0) {
    const c = this.c;
    const f = Math.max(0, Math.min(1, frac));
    const n = parseInt(color.slice(1, 7), 16);
    const R = (n >> 16) & 255, G = (n >> 8) & 255, B = n & 255;
    const tone = (k: number, a: number, lift = 0) =>
      `rgba(${Math.round(R * k + (255 - R * k) * lift)},${Math.round(G * k + (255 - G * k) * lift)},${Math.round(B * k + (255 - B * k) * lift)},${a})`;
    const cy = y + h / 2;
    /** the trough's path (its ends cut square at the corners, an obelisk's chamfer, never round), with a pen's wobble */
    const cap = (ins: number, wob: number, ph: number) => {
      const r = h / 2 - ins, a = x + ins + r, b = x + w - ins - r;
      const pts: [number, number][] = [];
      for (let t = 0; t <= 24; t++) pts.push([a + ((b - a) * t) / 24, cy - r]);
      pts.push([b + r * 0.62, cy - r], [b + r, cy - r * 0.38], [b + r, cy + r * 0.38], [b + r * 0.62, cy + r]);
      for (let t = 0; t <= 24; t++) pts.push([b - ((b - a) * t) / 24, cy + r]);
      pts.push([a - r * 0.62, cy + r], [a - r, cy + r * 0.38], [a - r, cy - r * 0.38], [a - r * 0.62, cy - r]);
      c.beginPath();
      pts.forEach(([px, py], i) => {
        const jx = (nt(i * 1.3 + ph * 17, ph * 5) - 0.5) * 2 * wob, jy = (nt(i * 1.3 + ph * 17 + 90, ph * 5 + 40) - 0.5) * 2 * wob;
        if (i === 0) c.moveTo(px + jx, py + jy);
        else c.lineTo(px + jx, py + jy);
      });
      c.closePath();
    };
    c.save();
    cap(3, 0.5, seed);
    c.clip();
    // the empty trough: a pale stain and pen hatching
    c.fillStyle = 'rgba(110,70,34,0.1)';
    c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(62,32,12,0.34)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let k = -h; k < w; k += 9) {
      c.moveTo(x + k, y + h);
      c.lineTo(x + k + h, y);
    }
    c.stroke();
    if (f > 0.005) {
      const fw = Math.max(h * 0.55, (w - 6) * f);
      const edge = (yy: number) => x + 3 + fw + (nt(yy * 0.5 + seed * 23, 40 + seed * 3) - 0.5) * 9;
      const wash = () => {
        c.beginPath();
        c.moveTo(x, y);
        for (let yy = y; yy <= y + h + 0.1; yy += 3) c.lineTo(edge(yy), yy);
        c.lineTo(x, y + h);
        c.closePath();
      };
      wash();
      c.fillStyle = tone(0.9, 0.86);
      c.fill();
      const gr = c.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, tone(1, 0.4, 0.45));
      gr.addColorStop(0.42, tone(1, 0));
      gr.addColorStop(1, tone(0.4, 0.5));
      c.fillStyle = gr;
      c.fill();
      // granulation: pigment settling in the vellum's tooth
      c.fillStyle = tone(0.35, 0.32);
      for (let gy = y + 2; gy < y + h - 2; gy += 3)
        for (let gx = x + 2; gx < edge(gy) - 3; gx += 3) if (nt(gx * 1.9 + seed * 31, gy * 1.9) > 0.66) c.fillRect(gx, gy, 2, 2);
      // the tide line where the wash dried, and a wet glint along the top
      c.strokeStyle = tone(0.38, 0.75);
      c.lineWidth = 3;
      c.beginPath();
      for (let yy = y; yy <= y + h + 0.1; yy += 3) (yy === y ? c.moveTo : c.lineTo).call(c, edge(yy) - 1.5, yy);
      c.stroke();
      c.fillStyle = tone(1, 0.6, 0.75);
      for (let gx = x + h * 0.45; gx < edge(y + h * 0.24) - 14; gx += 27) c.fillRect(gx, y + h * 0.2, 17, 3);
    }
    // graduations, inked along the belly
    c.strokeStyle = 'rgba(28,12,4,0.62)';
    c.lineWidth = 2;
    c.beginPath();
    for (let k = 1; k < 10; k++) {
      const xx = x + (w * k) / 10;
      c.moveTo(xx, y + h - 3);
      c.lineTo(xx, y + h - 3 - (k === 5 ? 15 : 8));
    }
    c.stroke();
    c.restore();
    // the outline, ruled twice by hand
    c.lineJoin = 'round';
    cap(0, 1.1, seed + 3);
    c.strokeStyle = INK;
    c.lineWidth = 3.4;
    c.stroke();
    cap(5, 0.9, seed + 11);
    c.strokeStyle = 'rgba(28,12,4,0.45)';
    c.lineWidth = 1.2;
    c.stroke();
  }
  /** a short dotted ink rule */
  dots(x0: number, x1: number, y: number) {
    const c = this.c;
    c.fillStyle = 'rgba(78,44,20,0.7)';
    for (let x = x0; x < x1; x += 14) c.fillRect(x, y, 6, 3);
  }
  /** nothing written here yet */
  /** an empty page: Khepri waiting with his sun (the kit's scarab), the word, a gilt rule under it */
  empty(word: string) {
    const c = this.c, k = 4;
    const my = (this.y0 + this.y1) / 2;
    const sc = KitBake.piece('scarab_tok', 54, 72, k);
    if (sc) {
      c.save();
      c.translate(this.cx - 27 * k, my - 72 * k - 70);
      c.scale(k, k);
      drawKit(c, sc, 0, 0, 0.9);
      c.restore();
    } else this.missing++;
    this.text(word, this.cx, my, 56, DIM);
    const rl = KitBake.rule(120, k);
    if (rl) {
      c.save();
      c.translate(this.cx - 60 * k, my + 40);
      c.scale(k, k);
      drawKit(c, rl, 0, 0, 0.9);
      c.restore();
    } else this.missing++;
  }
}

// ======================================================================= the spreads
function grid(p: Pen, n: number, cols: number, rows: number, top = p.y0, bottom = p.y1) {
  const cw = p.w / cols, ch = (bottom - top) / rows;
  const out: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) out.push([p.x0 + (i % cols) * cw, top + Math.floor(i / cols) * ch, cw, ch]);
  return out;
}

function rideLeft(d: SoulData): PageFn {
  return (p) => {
    const r = d.ride;
    p.rubric(d.live ? 'THIS RIDE' : 'LAST RIDE', r ? `DAY ${r.day}  .  WAVE ${r.wave}` : undefined);
    if (!r) return p.empty('Not yet ridden');
    const cells = grid(p, 6, 2, 3, p.y0 + 6);
    const T: [string, string, string, string, { col?: string; inspect?: string }?][] = [
      ['kills', 'model:skull_cow', fmt(r.kills), 'KILLS'],
      ['gold', 'model:gold_coin', fmt(r.gold), 'GOLD'],
      ['bounty', 'model:hud_round', fmt(r.bounty), 'BOUNTY'],
      ['rank', 'model:skull_plaque', String(r.rank), 'RANK'],
      ['time', 'soul:hourglass', clock(r.time), 'TIME'],
    ];
    if (d.live) T.push(['day', 'model:lantern', String(r.day), 'DAY']);
    else if (r.won) T.push(['end', 'model:chest_gold', 'WON', 'THE END', { col: GILT }]);
    else T.push(['end', r.killerArt ?? 'model:skull_giant', 'FELL', r.killer ?? 'THE STORM', { col: RUBRIC, inspect: r.killerArt?.replace(/^soul:/, '') }]);
    T.forEach(([id, art, v, l, o], i) => p.tally('ride:' + id, art, v, l, ...cells[i], o ?? {}));
  };
}

function rideRight(d: SoulData): PageFn {
  return (p) => {
    if (d.core) {
      p.rubric('SOUL');
      const top = p.y0 + 8;
      const rowH = 112;
      const max = Math.max(20, ...d.core.map((c) => c.v));
      d.core.forEach((c, i) => {
        const y = top + i * rowH;
        p.text(c.short, p.x0 + 4, y + 74, 60, INK, 'left');
        p.bar(p.x0 + 162, y + 26, p.w - 330, 58, c.v / max, c.color, i + 1);
        p.text(String(Math.round(c.v * 10) / 10), p.x1 - 4, y + 80, 78, INK, 'right');
        p.entry({ id: 'core:' + c.id, x: p.x0, y: y + 4, w: p.w, h: rowH - 8 });
      });
      const y2 = top + 6 * rowH + 24;
      p.dots(p.x0 + 40, p.x1 - 40, y2 - 10);
      const life = [
        ['life:kills', 'model:skull_giant', fmt(d.life.kills), 'ALL KILLS'],
        ['life:runs', 'model:book', fmt(d.life.runs), 'RIDES'],
      ] as const;
      const cells = grid(p, 2, 2, 1, y2, p.y1);
      life.forEach(([id, art, v, l], i) => p.tally(id, art, v, l, ...cells[i], { big: 72 }));
      return;
    }
    p.rubric('ALL RIDES');
    const cells = grid(p, 4, 2, 2, p.y0 + 10);
    const T = [
      ['life:runs', 'model:book', fmt(d.life.runs), 'RIDES'],
      ['life:kills', 'model:skull_giant', fmt(d.life.kills), 'KILLS'],
      ['life:bank', 'model:chest_gold', fmt(d.life.bank), 'BANK'],
      ['life:codex', 'model:statue_thoth', fmt(d.life.codex), 'CODEX'],
    ] as const;
    T.forEach(([id, art, v, l], i) => p.tally(id, art, v, l, ...cells[i]));
  };
}

/** plates on a page: a 2 x 2 grid for a few, 2 x 3, then 3 x 3 */
function plateGrid(p: Pen, n: number, top: number) {
  return n <= 4 ? grid(p, n, 2, 2, top) : n <= 6 ? grid(p, n, 2, 3, top) : grid(p, n, 3, 3, top);
}

function beasts(d: SoulData, from: number, n: number, first: boolean): PageFn {
  return (p) => {
    const list = d.foes.slice(from, from + n);
    if (first) p.rubric('BESTIARY', d.live ? 'THIS RIDE  .  ALL' : undefined);
    const top = first ? p.y0 + 4 : 112;
    if (!list.length) return first ? p.empty('None yet') : undefined;
    const cells = plateGrid(p, list.length, top);
    list.forEach((t, i) => p.plate('foe:' + (from + i), t, ...cells[i], d.live));
  };
}

function arms(d: SoulData, left: boolean): PageFn {
  return (p) => {
    if (left) {
      p.rubric('GUNS');
      const g = d.guns.slice(0, 3);
      const h = (p.y1 - p.y0 - 30) / Math.max(2, g.length);
      g.forEach((t, i) => {
        const y = p.y0 + 20 + i * h;
        const s = Math.min(270, h - 20);
        p.art(t.art, p.x0, y, s);
        p.name(t.name, p.x0 + s + (p.w - s) / 2 + 6, y + s * 0.36, 48, p.w - s - 20);
        p.text('x' + fmt(t.all), p.x0 + s + (p.w - s) / 2 + 6, y + s * 0.36 + 104, 80, t.n ? INK : DIM);
        p.entry({ id: 'gun:' + i, x: p.x0, y, w: p.w, h: s });
        if (i < g.length - 1) p.dots(p.x0 + 60, p.x1 - 60, y + h - 6);
      });
      return;
    }
    p.rubric('GEAR');
    const top = p.y0 + 4;
    const gear = d.gear.slice(0, 6);
    if (!gear.length) p.text('None worn', p.cx, top + 170, 52, DIM);
    const cells = grid(p, gear.length, 3, 2, top, top + 600);
    gear.forEach((t, i) => {
      const [x, y, w, h] = cells[i];
      const s = Math.min(w - 24, h - 108);
      p.art(t.art, x + (w - s) / 2, y, s);
      p.name(t.name, x + w / 2, y + s + 30, 30, w - 6, t.n ? INK : SEPIA);
      p.text('x' + fmt(t.all), x + w / 2, y + s + 96, 56, t.n ? INK : DIM);
      p.entry({ id: 'gear:' + i, x, y, w, h });
    });
    const y2 = top + 630;
    p.dots(p.x0 + 40, p.x1 - 40, y2);
    p.text('POCKETS', p.cx, y2 + 62, 50, RUBRIC);
    const items = d.items.slice(0, 3);
    if (!items.length) p.text('None used', p.cx, y2 + 200, 48, DIM);
    const ic = grid(p, items.length, 3, 1, y2 + 84, p.y1);
    items.forEach((t, i) => {
      const [x, y, w, h] = ic[i];
      const s = Math.min(w - 40, h - 74);
      p.art(t.art, x + (w - s) / 2, y, s);
      p.text('x' + fmt(d.live ? t.n || t.all : t.all), x + w / 2, y + s + 62, 64, INK);
      p.entry({ id: 'item:' + i, x, y, w, h });
    });
  };
}

function tarot(d: SoulData, from: number, n: number, left: boolean): PageFn {
  return (p) => {
    const list = d.cards.slice(from, from + n);
    const top = left ? p.y0 + 6 : 112;
    if (left) p.rubric('TAROT', d.live ? 'DRAWN THIS RIDE' : 'MOST DRAWN');
    if (!list.length) return left ? p.empty('No cards yet') : undefined;
    const t0 = top;
    const cells = list.length <= 4 ? grid(p, list.length, 2, 2, t0) : grid(p, list.length, 2, 3, t0);
    list.forEach((t, i) => card(p, 'card:' + (from + i), t, ...cells[i], d.live));
  };
}
function card(p: Pen, id: string, t: CardTally, x: number, y: number, w: number, h: number, live: boolean) {
  const cw = Math.min(w - 60, 300), ch = Math.min(h - 16, cw * 1.08);
  const cx = x + (w - cw) / 2, cy = y + 4;
  // the card: the kit's gilt stone frame round its papyrus (painted parchment until the kit bake is in), tipped
  // onto the page, a band of its rarity's colour round the picture
  const k = 4;
  const c = p.c;
  c.save();
  c.translate(cx, cy);
  c.scale(k, k);
  const fr = KitBake.frame('stone', Math.round(cw / k), Math.round(ch / k), k, { gilt: true, rail: 4 });
  if (fr) drawKit(c, fr, 0, 0);
  else {
    p.missing++;
    drawPanel(c, panel('parch', cw / k, ch / k, k, { seed: id.length + t.id.length }), 0, 0);
  }
  c.restore();
  const ax = cx + 16, ay = cy + 16, aw = cw - 32, ah = aw * (200 / 240);
  c.fillStyle = t.color;
  c.globalAlpha = 0.85;
  c.fillRect(ax - 5, ay - 5, aw + 10, ah + 10);
  c.globalAlpha = 1;
  const art = cardArt(t.fam);
  if (art) {
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(art, ax, ay, aw, ah);
  } else {
    p.missing++;
    c.fillStyle = 'rgba(42,22,8,0.2)';
    c.fillRect(ax, ay, aw, ah);
  }
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  c.strokeRect(ax - 5, ay - 5, aw + 10, ah + 10);
  p.name(t.name, cx + cw / 2, ay + ah + 46, 28, cw - 16);
  // the count, inked over the picture's corner with a vellum halo
  const n = live ? t.n : t.all;
  c.font = `50px '${FONT}'`;
  c.textAlign = 'right';
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(240,226,192,0.92)';
  c.lineWidth = 10;
  c.strokeText('x' + n, ax + aw - 6, ay + ah - 8);
  p.text('x' + n, ax + aw - 6, ay + ah - 8, 50, n ? INK : DIM, 'right');
  p.entry({ id, x: cx, y: cy, w: cw, h: ch });
}

function recordsLeft(d: SoulData): PageFn {
  return (p) => {
    p.rubric('RECORDS');
    const r = d.records;
    const cells = grid(p, 6, 2, 3, p.y0 + 6);
    const T = [
      ['rec:wave', 'model:hud_cylinder_loaded', fmt(r.bestWave), 'BEST WAVE'],
      ['rec:day', 'model:lantern', fmt(r.bestDay), 'BEST DAY'],
      ['rec:kills', 'model:skull_cow', fmt(r.kills), 'MOST KILLS'],
      ['rec:gold', 'model:gold_coin', fmt(r.gold), 'MOST GOLD'],
      ['rec:time', 'soul:hourglass', clock(r.time), 'LONGEST'],
      ['rec:rank', 'model:skull_plaque', fmt(r.rank), 'BEST RANK'],
    ] as const;
    T.forEach(([id, art, v, l], i) => p.tally(id, art, v, l, ...cells[i]));
  };
}

function recordsRight(d: SoulData): PageFn {
  return (p) => {
    p.rubric('LAST RIDES');
    const rows = d.rides.slice(0, 7);
    if (!rows.length) return p.empty('None yet');
    const top = p.y0 + 6;
    const rh = Math.min(132, (p.y1 - top) / rows.length);
    // the column heads are pictures, not words
    rows.forEach((r, i) => {
      const y = top + i * rh;
      const best = r.wave >= d.records.bestWave && d.records.bestWave > 0;
      p.text(`D${r.day}`, p.x0 + 4, y + rh * 0.66, 60, best ? GILT : INK, 'left');
      p.text(`W${r.wave}`, p.x0 + 128, y + rh * 0.66, 46, SEPIA, 'left');
      p.art('model:skull_cow', p.x0 + 236, y + rh * 0.1, rh * 0.64);
      p.text(fmt(r.kills), p.x0 + 236 + rh * 0.66, y + rh * 0.66, 58, INK, 'left');
      p.art('model:gold_coin', p.x0 + 448, y + rh * 0.1, rh * 0.64);
      p.text(fmt(r.gold), p.x0 + 448 + rh * 0.66, y + rh * 0.66, 58, INK, 'left');
      p.art(r.won ? 'model:chest_gold' : r.killerKey ?? 'model:skull_giant', p.x1 - rh * 0.8, y + rh * 0.08, rh * 0.8);
      p.entry({ id: 'past:' + i, x: p.x0, y, w: p.w, h: rh, inspect: r.won ? undefined : r.killerKey?.replace(/^soul:/, '') });
      if (i < rows.length - 1) p.dots(p.x0 + 10, p.x1 - 10, y + rh - 3);
    });
  };
}

function duatLeft(d: SoulData): PageFn {
  return (p) => {
    p.rubric('THE DUAT');
    const cells = grid(p, 2, 1, 2, p.y0 + 6);
    p.tally('duat:weighed', 'model:statue_anubis', fmt(d.deaths.duat), 'WEIGHED BY ANUBIS', ...cells[0], { big: 120, col: RUBRIC });
    p.tally('duat:nursed', 'model:bedroll', fmt(d.deaths.nursed), 'NIGHTS AT MAMA TOAD', ...cells[1], { big: 104 });
  };
}

function duatRight(d: SoulData): PageFn {
  return (p) => {
    p.rubric('KILLERS');
    const list = d.deaths.killers;
    if (!list.length) return p.empty('Nobody yet');
    const cells = grid(p, 9, 3, 3, p.y0 + 4);
    list.forEach((t, i) => p.plate('killer:' + i, t, ...cells[i], false));
  };
}

/** the book, spread by spread */
export function spreadsFor(d: SoulData): Spread[] {
  registerKinds();
  const out: Spread[] = [{ chapter: 0, left: rideLeft(d), right: rideRight(d) }];
  // each page carries its chapter's glyph to the illuminated initial
  // the creatures share each spread between its two pages (18 to a spread, 36 at most)
  for (let k = 0; k === 0 || k * 18 < Math.min(36, d.foes.length); k++) {
    const seg = Math.min(18, d.foes.length - k * 18), nl = Math.min(9, Math.ceil(seg / 2));
    out.push({ chapter: 1, left: beasts(d, k * 18, nl, k === 0), right: beasts(d, k * 18 + nl, seg - nl, false) });
  }
  out.push({ chapter: 2, left: arms(d, true), right: arms(d, false) });
  const nc = Math.min(12, d.cards.length), cl = Math.min(6, Math.ceil(nc / 2));
  out.push({ chapter: 3, left: tarot(d, 0, cl, true), right: tarot(d, cl, nc - cl, false) });
  out.push({ chapter: 4, left: recordsLeft(d), right: recordsRight(d) });
  out.push({ chapter: 5, left: duatLeft(d), right: duatRight(d) });
  const mark = (ch: number, fn: PageFn): PageFn => (p) => {
    p.glyph = CHAPTERS[ch].glyph;
    fn(p);
  };
  return out.map((s) => ({ ...s, left: mark(s.chapter, s.left), right: mark(s.chapter, s.right) }));
}

/** paint one page onto `cv` (made if absent) */
export function paintPage(fn: PageFn, side: 'L' | 'R', cv?: HTMLCanvasElement, seed = 0): Painted {
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = PAGE_W;
    cv.height = PAGE_H;
  }
  const c = cv.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.drawImage(vellumPage(side), 0, 0);
  // marginalia: a doodle in the frieze's gap at the foot of the page and one at its outer edge
  const { fx0, fx1, fy0, fy1 } = frameOf(side);
  const mb = (BAND0 + BAND1) / 2;
  const a = MARG[seed % MARG.length], b = MARG[(seed * 3 + 2) % MARG.length] === a ? MARG[(seed + 1) % MARG.length] : MARG[(seed * 3 + 2) % MARG.length];
  doodle(c, GLYPH_BITMAPS[a], (fx0 + fx1) / 2, fy1 - mb, 3, MARG_WASH[seed % MARG_WASH.length]);
  doodle(c, GLYPH_BITMAPS[b], side === 'L' ? fx0 + mb : fx1 - mb, (fy0 + fy1) / 2, 3, MARG_WASH[(seed + 2) % MARG_WASH.length]);
  const p = new Pen(c, side, seed);
  try {
    fn(p);
  } catch (e) {
    console.warn('[soul book] page', e);
  }
  return { cv, entries: p.entries, missing: p.missing };
}

/** the edge of the page block: hundreds of leaves with gilt edges (a 64 x 256 strip, lines across) */
let edgeTex: THREE.CanvasTexture | null = null;
export function pageEdgeTexture() {
  if (edgeTex) return edgeTex;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  for (let y = 0; y < 256; y++) {
    const k = 0.78 + ((y * 7919) % 13) / 60 + (y % 3 === 0 ? -0.12 : 0);
    c.fillStyle = `rgb(${Math.round(226 * k)},${Math.round(176 * k)},${Math.round(84 * k)})`;
    c.fillRect(0, y, 64, 1);
  }
  edgeTex = new THREE.CanvasTexture(cv);
  edgeTex.colorSpace = THREE.SRGBColorSpace;
  edgeTex.wrapS = edgeTex.wrapT = THREE.RepeatWrapping;
  return edgeTex;
}

/** the spine's leather: oxblood with raised bands and gilt tooling (256 x 64, bands run across v) */
let spineTex: THREE.CanvasTexture | null = null;
export function spineTexture() {
  if (spineTex) return spineTex;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 64; x++) {
      const n = nt(x * 1.3, y * 1.3) - 0.5;
      const band = [40, 92, 164, 216].some((b) => Math.abs(y - b) < 6);
      const k = 1 + n * 0.25 + (band ? 0.2 : 0);
      c.fillStyle = `rgb(${Math.round(108 * k)},${Math.round(30 * k)},${Math.round(22 * k)})`;
      c.fillRect(x, y, 1, 1);
    }
  c.fillStyle = '#d8a440';
  for (const b of [40, 92, 164, 216]) {
    c.fillRect(0, b - 7, 64, 1.5);
    c.fillRect(0, b + 6, 64, 1.5);
  }
  spineTex = new THREE.CanvasTexture(cv);
  spineTex.colorSpace = THREE.SRGBColorSpace;
  return spineTex;
}
