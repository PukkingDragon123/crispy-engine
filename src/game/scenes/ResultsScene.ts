// End of a run: a lamplit table in the hideout. On it, a miniature voxel
// diorama of the region you rode through (zones you never reached under dust
// sheets), your trail pinned in red string, a skull where you fell. Shot to
// the wall above it, your WANTED poster fills in line by line and gets stamped.
// The poster's portrait is Sundown's own 3D rig in a bold pose, shot with the
// card-poster finish and pressed in sepia inks (ui/WantedPrint); the paper, the bullet holes and the rubber stamp
// are shaded on the lit sheet; only the typography is drawn into a canvas.
import * as THREE from 'three';
import type { Engine, GameScene } from '../../engine/Engine';
import type { RunState } from '../Ctx';
import type { SubArea } from '../world/RegionGen';
import { MAT } from '../world/Heightfield';
import { VoxelModel } from '../../engine/voxel/VoxelModel';
import { buildSkinGeometry } from '../world/BlockSkin';
import { PX, PIXEL_GLSL, pixelAtlas } from '../world/PixelTex';
import type { RigSpec } from '../../engine/voxel/Rig';
import { makeVoxelMaterial } from '../../engine/render/VoxelMaterial';
import { TOON } from '../models/style';
import { modelEntry } from '../models/lookup';
import { loadSave } from '../meta/Save';
import { heroPhoto, pressPrint, HERO_W, HERO_H } from '../ui/WantedPrint';
import { Prints } from '../ui/CardStudio';
import { Kit, boxOf } from '../ui/TarotCards';
import { warmShaders, postTarget } from '../../engine/render/WarmShaders';
import { PARCHMENT_GLSL } from '../ui/Choice';
import { Ease } from '../../engine/Tween';
import { nav } from '../Nav';
import { dayReached } from '../run/Days';
import { pxButton, pxTitle } from '../ui/PixelDom';
import { UiKit } from '../ui/kit/UiKit';
import { T3D } from '../ui/Text3D';
import { UiLayout } from '../ui/UiLayout';
import { PAL, css } from '../ui/kit/Palette';

export interface RunResult {
  run: RunState;
  won: boolean;
  sa: SubArea;
  reached: number; // highest zone index unlocked
  trail: { x: number; z: number }[];
  deathAt: { x: number; z: number } | null;
  bosses: string[];
  heightAt(x: number, z: number): number;
  banked?: number;
  /** the rig the player rode with (for the poster portrait); falls back to the saved look */
  hero?: RigSpec | null;
  /** the iron he rode with (the portrait holds it up); falls back to the standard revolver */
  gun?: RigSpec | null;
}

/** what the WANTED poster needs (the hideout nails one up after a death) */
export type PosterData = Pick<RunResult, 'run' | 'won' | 'bosses' | 'hero' | 'banked' | 'gun'>;

const N = 88; // diorama columns per side
const VS = 0.024; // diorama voxel size (m)

function shade(c: number, f: number) {
  const r = Math.min(255, ((c >> 16) & 255) * f), g = Math.min(255, ((c >> 8) & 255) * f), b = Math.min(255, (c & 255) * f);
  return ((r << 16) | (g << 8) | b) >>> 0;
}

/** the diorama's skin: a voxel's PixelTex layer + 1 (0 keeps its exact colour), keyed by its cell */
const dkey = (x: number, y: number, z: number) => ((x + 8) * 128 + y) * 128 + z + 8;

function buildDiorama(res: RunResult) {
  const m = new VoxelModel('diorama');
  const layers = new Map<number, number>();
  let mark: [number, number, number] | null = null;
  const sa = res.sa;
  const S = sa.field.size;
  const hs: number[] = [];
  let hmin = Infinity, hmax = -Infinity;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      // box-filtered height: a smooth, readable miniature instead of spiky pillars
      let h = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h += res.heightAt(((i + 0.17 + a * 0.33) / N) * S, ((j + 0.17 + b * 0.33) / N) * S);
      h /= 9;
      hs.push(h);
      hmin = Math.min(hmin, h);
      hmax = Math.max(hmax, h);
    }
  {
    const src = hs.slice();
    for (let j = 1; j < N - 1; j++)
      for (let i = 1; i < N - 1; i++) {
        let acc = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) acc += src[(j + dj) * N + i + di];
        hs[j * N + i] = acc / 9;
      }
  }
  const levels = 9;
  const zoneOf = (x: number, z: number) => {
    let best = -1, bd = Infinity;
    for (const zn of sa.zones) {
      const d = Math.hypot(zn.cx - x, zn.cz - z) - zn.r;
      if (d < bd) {
        bd = d;
        best = zn.index;
      }
    }
    return bd < 12 ? best : -1;
  };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const wx = ((i + 0.5) / N) * S, wz = ((j + 0.5) / N) * S;
      const h = hs[j * N + i];
      const lv = 2 + Math.round(((h - hmin) / Math.max(1, hmax - hmin)) * levels);
      const mat = sa.field.matAt(wx, wz);
      const water = h <= sa.waterLevel + 0.05;
      const zi = zoneOf(wx, wz);
      const fogged = zi > res.reached || zi < 0;
      let top: number = TOON.sand.base;
      if (water) top = 0x3a8ab0;
      else if (mat === MAT.ROCK || mat === MAT.DARK_ROCK) top = TOON.sandstone.shade;
      else if (mat === MAT.RED_SAND) top = 0xd98a52;
      else if (mat === MAT.TILE) top = TOON.stone.base;
      else if (mat === MAT.GRASS) top = TOON.cactus.base;
      else if (mat === MAT.DIRT || mat === MAT.MUD) top = TOON.wood.hi;
      else if (mat === MAT.SAND_DARK) top = TOON.sand.shade;
      // contour bands every 3 levels + brighter crests
      if (lv % 3 === 0) top = shade(top, 0.93);
      if (fogged) top = shade(0xb8a890, 0.85 + (lv % 2) * 0.05);
      // the skin: sand, rock, flagstones, grass or dirt on top, bedded sandstone down the sides, the board's
      // planks under it, and the dust sheets' weave over the zones never reached; water keeps its glassy colour
      const rocky = mat === MAT.ROCK || mat === MAT.DARK_ROCK;
      const topL = fogged ? PX.CLOTH : water ? -1 : rocky ? PX.ROCK_TOP : mat === MAT.TILE ? PX.TILE_TOP : mat === MAT.GRASS ? PX.GRASS_TOP : mat === MAT.DIRT || mat === MAT.MUD ? PX.DIRT_TOP : PX.SAND;
      const sideL = fogged ? PX.CLOTH : rocky ? PX.ROCK_SIDE : PX.SAND_SIDE;
      // hand-laid tone under the skin: wind ripples and grain on the sand, broken tones on rock, bedding bands
      // down the sides (a few strong steps the palette keeps, never noise)
      if (!fogged && !water) {
        const rip = rocky ? (hh(i, j, 11) - 0.5) * 0.18 : 0.08 * Math.sin(i * 0.95 + j * 0.42 + 2.2 * Math.sin(j * 0.19 + i * 0.07)) + (hh(i, j, 12) - 0.5) * 0.07;
        // (a shade under the sand's own tone: the lamp sits close over the table and would bleach it flat)
        top = shade(top, 0.86 + rip);
      }
      for (let y = 0; y <= lv; y++) {
        const bed = (y + (hh(i >> 3, j >> 3, 13) > 0.5 ? 1 : 0)) % 3 === 0 ? 0.9 : 1;
        const c = y === lv ? top : y < 2 ? TOON.wood.shade : fogged ? 0x9a8a72 : shade(TOON.sandstone.base, (0.8 + (y / lv) * 0.2) * bed);
        m.set(i, y, j, c);
        layers.set(dkey(i, y, j), (y === lv ? topL : y < 2 ? PX.WOOD : sideL) + 1);
      }
    }
  // base plinth edge (wooden frame)
  for (let i = -1; i <= N; i++)
    for (const [x, z] of [[i, -1], [i, N], [-1, i], [N, i]]) {
      for (let y = 0; y <= 3; y++) {
        m.set(x, y, z, y === 3 ? TOON.wood.hi : TOON.wood.base);
        layers.set(dkey(x, y, z), PX.WOOD + 1);
      }
    }
  const toCell = (x: number, z: number) => [Math.floor((x / S) * N), Math.floor((z / S) * N)] as const;
  const topY = (i: number, j: number) => {
    let y = 30;
    while (y > 0 && !m.has(i, y, j)) y--;
    return y;
  };
  // the trail: red string pinned every few samples
  let last: readonly [number, number] | null = null;
  res.trail.forEach((p, k) => {
    const c = toCell(p.x, p.z);
    if (c[0] < 0 || c[1] < 0 || c[0] >= N || c[1] >= N) return;
    if (last) {
      const steps = Math.max(Math.abs(c[0] - last[0]), Math.abs(c[1] - last[1]));
      for (let s = 0; s <= steps; s++) {
        const ii = Math.round(last[0] + ((c[0] - last[0]) * s) / Math.max(1, steps)), jj = Math.round(last[1] + ((c[1] - last[1]) * s) / Math.max(1, steps));
        m.set(ii, topY(ii, jj) + 1, jj, TOON.red.base);
      }
    }
    if (k % 6 === 0) {
      const y = topY(c[0], c[1]);
      m.set(c[0], y + 1, c[1], TOON.red.base).set(c[0], y + 2, c[1], TOON.iron.hi).set(c[0], y + 3, c[1], TOON.red.hi);
    }
    last = c;
  });
  // landmarks: little wooden buildings; start: a flag
  for (const zn of sa.zones) {
    if (zn.index > res.reached) continue;
    for (const a of zn.anchors) {
      if (a.kind !== 'landmark') continue;
      const [i, j] = toCell(a.x, a.z);
      const y = topY(i, j) + 1;
      // a little adobe trading post: mud walls, a dark doorway and windows, a flat roof with a stepped parapet
      // and a striped awning over the door; adobe and cloth skins
      for (let a = -2; a <= 2; a++)
        for (let b = -2; b <= 2; b++)
          for (let c = 0; c <= 3; c++) {
            const edge = Math.abs(a) === 2 || Math.abs(b) === 2;
            if (!edge && c < 3) continue;
            const door = b === 2 && a === 0 && c <= 1;
            const win = c === 2 && ((Math.abs(a) === 2 && b === 0) || (b === 2 && Math.abs(a) === 1));
            m.set(i + a, y + c, j + b, door || win ? 0x3a2414 : tint(0xc89a68, 0.92 + hh(a, b, c) * 0.12));
            layers.set(dkey(i + a, y + c, j + b), door || win ? 0 : PX.ADOBE + 1);
          }
      for (let a = -2; a <= 2; a++)
        for (let b = -2; b <= 2; b++)
          if ((Math.abs(a) === 2 || Math.abs(b) === 2) && (a + b) % 2 === 0) {
            m.set(i + a, y + 4, j + b, tint(0xb88a5a, 0.95));
            layers.set(dkey(i + a, y + 4, j + b), PX.ADOBE + 1);
          }
      for (let a = -1; a <= 1; a++) {
        m.set(i + a, y + 2, j + 3, a === 0 ? TOON.red.base : 0xe8d8b8);
        layers.set(dkey(i + a, y + 2, j + 3), PX.CLOTH + 1);
      }
    }
  }
  // (no start flag: its pennant read as a stray cube at the poster's foot; the trail's first pin marks the start)
  // where he fell (or where the trail ends, a won ride): the painted figurine stands there (ResultsScene.figurine)
  const end = res.deathAt ?? res.trail[res.trail.length - 1] ?? null;
  if (end) {
    const [i, j] = toCell(end.x, end.z);
    if (i >= 0 && j >= 0 && i < N && j < N) mark = [i, topY(i, j) + 1, j];
  }
  return { model: m, layers, mark };
}

/** the diorama's skin is built this much bigger and scaled down by it: PixelTex's 16 texels a metre land on
 *  eight texels a diorama voxel (a crisp grid of grains, ripples and strata at the table's distance) */
const DIO_UP = 0.5 / VS;
/** the table's skin scale (as the wall's: about three texels a 4 cm voxel) */
const TABLE_UP = 5;
function dioramaMesh(res: RunResult) {
  const d = buildDiorama(res);
  const geo = buildSkinGeometry(d.model, {
    voxelSize: VS * DIO_UP,
    pivot: [N / 2, 0, N / 2],
    hint: 'rock',
    blur: 0,
    tones: 14,
    layerOf: (_rgb, _f, x, y, z) => d.layers.get(dkey(x, y, z)) ?? 0,
  });
  const mesh = new THREE.Mesh(geo, pixelMat());
  mesh.scale.setScalar(1 / DIO_UP);
  return { mesh, mark: d.mark };
}

function tableModel() {
  const m = new VoxelModel('table');
  const W = 60, D = 46;
  const T = TOON.wood;
  for (let x = -W; x <= W; x++)
    for (let z = -D; z <= D; z++) {
      // worn, rounded corners
      const cx = Math.max(0, Math.abs(x) - (W - 4)), cz = Math.max(0, Math.abs(z) - (D - 4));
      if (cx * cx + cz * cz > 16) continue;
      const plank = Math.floor((z + 100) / 8);
      const seam = (z + 100) % 8 === 0;
      m.set(x, -1, z, T.shade);
      if (seam) continue; // the seam is a sunk groove
      // per-plank tone, long grain, a lighter worn rim and a couple of old rings and scorches
      let k = 0.94 + hh(plank, 1) * 0.14 + (hh(x >> 3, plank, 2) - 0.5) * 0.08 + (hh(x, z, 3) - 0.5) * 0.05;
      if (Math.abs(x) >= W - 1 || Math.abs(z) >= D - 1) k *= 1.12;
      const ring = Math.hypot(x - 34, z + 20);
      if (ring > 6 && ring < 7.4) k *= 0.8;
      if (Math.hypot(x + 40, (z - 26) * 1.4) < 4 + hh(x, z, 4) * 2) k *= 0.62;
      let c = tint(plank % 2 ? T.base : T.shade, k);
      // nail heads near each plank end
      if ((z + 100) % 8 === 4 && (Math.abs(x) === W - 3)) c = 0x34363b;
      m.set(x, 0, z, c);
    }
  // tapered legs with a stretcher between them
  for (const [x, z] of [[-W + 4, -D + 4], [W - 4, -D + 4], [-W + 4, D - 4], [W - 4, D - 4]]) {
    for (let y = -36; y <= -2; y++) {
      const r = y > -6 ? 3 : y < -30 ? 2 : 2 + (y > -18 ? 1 : 0);
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) m.set(x + dx, y, z + dz, Math.abs(dx) === r || Math.abs(dz) === r ? T.shade : T.dark);
    }
  }
  for (const z of [-D + 4, D - 4]) m.box(-W + 6, -26, z - 1, W - 6, -24, z + 1, T.shade);
  return m;
}

/** a cheap stable hash in 0..1 for the set dressing */
function hh(a: number, b: number, c = 0) {
  let n = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** a colour scaled toward dark (k < 1) or light (k > 1) */
function tint(hex: number, k: number) {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((hex >> 16) & 255) << 16) | (f((hex >> 8) & 255) << 8) | f(hex & 255);
}
/**
 * The hideout wall behind the table (0.05 m cells, 8 m by 4.6 m): weathered vertical boards of uneven width,
 * some sitting proud and some sunk, dark seams between them, ragged grime creeping up from the floor, two nailed
 * rails across them, a crooked patch board and a peg with a coil of rope. The boards carry flat tones (one a
 * board, a lit and a shaded edge, the grime in two steps); their grain, knots, splits and nail holes are the
 * pixel skin's (PixelTex BOARD, see wallMesh). `grainX` holds the cells whose grain runs across (rails, patch).
 */
function wallModel() {
  const m = new VoxelModel('results-wall');
  const X0 = -80, X1 = 80, Y0 = -12, Y1 = 80;
  const W = [0x5a3820, 0x4a2e1a, 0x6a4426, 0x341f10];
  const across = new Set<number>();
  const key = (x: number, y: number) => (x + 512) * 1024 + y + 512;
  // boards
  let x = X0, b = 0;
  while (x <= X1) {
    const w = 3 + Math.floor(hh(b, 1) * 3);
    const lift = hh(b, 2) < 0.25 ? -1 : hh(b, 2) > 0.85 ? 1 : 0;
    const base = W[Math.floor(hh(b, 3) * 3)];
    const tone = 0.9 + hh(b, 7) * 0.2;
    const gTop = Y0 + 12 + Math.floor(hh(b, 8) * 10);
    for (let i = 0; i < w && x <= X1; i++, x++) {
      for (let y = Y0; y <= Y1; y++) {
        m.set(x, y, -2, WALL_SEAM);
        if (i === 0) continue; // the seam stays sunk
        const grime = y < gTop - 6 ? 0.7 : y < gTop ? 0.84 : 1;
        const k = tone * grime * (i === 1 ? 1.12 : i === w - 1 ? 0.86 : 1);
        m.set(x, y, -1, tint(base, k * 0.85));
        if (lift >= 0) m.set(x, y, 0, tint(base, k));
        if (lift > 0 && y % 23 !== 0) m.set(x, y, 1, tint(base, k * 1.04));
      }
    }
    b++;
  }
  // two nailed rails across the boards, a little uneven, with a nail head here and there
  for (const [ry, h] of [[8, 3], [66, 3]]) {
    for (let xx = X0; xx <= X1; xx++) {
      const sag = Math.round(Math.sin(xx * 0.05 + ry) * 0.6);
      for (let y = 0; y < h; y++) {
        const k = 0.9 + (y === h - 1 ? 0.2 : y === 0 ? -0.18 : 0);
        m.set(xx, ry + y + sag, 1, tint(W[2], k));
        m.set(xx, ry + y + sag, 2, tint(W[2], k * 1.05));
        across.add(key(xx, ry + y + sag));
      }
      if (hh(xx, ry, 9) < 0.07) m.set(xx, ry + 1 + sag, 3, WALL_IRON);
    }
  }
  // a crooked patch board nailed over a split, and an iron peg with a coil of rope hanging on it
  for (let i = 0; i < 26; i++)
    for (let y = 0; y < 5; y++) {
      const yy = 34 + y + Math.round(i * 0.12);
      const k = 1.06 + (y === 4 ? 0.14 : y === 0 ? -0.2 : 0);
      m.set(-62 + i, yy, 1, tint(W[0], k));
      across.add(key(-62 + i, yy));
      if (i === 1 || i === 24) m.set(-62 + i, yy, 2, y === 2 ? WALL_IRON : tint(W[0], k));
    }
  for (let z = 1; z <= 5; z++) m.set(58, 52, z, WALL_IRON);
  for (let a = 0; a < 40; a++) {
    const t = (a / 40) * Math.PI * 2;
    const rx = Math.round(58 + Math.cos(t) * 4), ry = Math.round(46 + Math.sin(t) * 5.5);
    for (const dz of [2, 3]) m.set(rx, ry, dz, tint(WALL_ROPE, 0.9 + (a % 3) * 0.08));
  }
  return { model: m, grainX: (x: number, y: number) => across.has(key(x, y)) };
}
const WALL_SEAM = 0x1a0d06, WALL_IRON = 0x3a3c42, WALL_ROPE = 0xb8955a;
/** the wall's skin is built this much bigger and the mesh scaled down by it, so PixelTex's object-space grid
 *  (16 texels a metre) lands at 64 texels a metre: about 3 screen px a texel where the poster fills the screen */
const WALL_UP = 4;
let wallMat: THREE.Material | null = null;
/** the results set's pixel-skinned material (the wall and the diorama; shared, kept for the next visit) */
function pixelMat() {
  return (wallMat ??= makeVoxelMaterial({ pixel: { tex: pixelAtlas(), glsl: PIXEL_GLSL, near: 62, far: 110 } }));
}
function wallMesh() {
  const { model, grainX } = wallModel();
  const geo = buildSkinGeometry(model, {
    voxelSize: 0.05 * WALL_UP,
    pivot: [0, 0, 0],
    hint: 'wood',
    blur: 0,
    tones: 14,
    // seams, iron and rope keep their exact colour; every board face takes the board skin
    layerOf: (rgb, _f, x, y, z) => (rgb === WALL_SEAM || rgb === WALL_IRON || (z >= 2 && x >= 52 && x <= 64 && y >= 38 && y <= 54) ? 0 : PX.BOARD + 1),
    grainAt: (x, y) => (grainX(x, y) ? 0 : 1),
  });
  const mesh = new THREE.Mesh(geo, pixelMat());
  mesh.scale.setScalar(1 / WALL_UP);
  return mesh;
}

const PW = 1.08, PH = 1.56; // poster sheet (m)
/** the results wall shows the poster this much bigger than the hideout's */
const POSTER_K = 1.14;
const CW = 720, CH = 1040; // ink canvas (px)
const INK = css(PAL.sepia);
const STAMP_Y = 905; // stamp centre on the ink canvas (px)

/** the player's own Sundown rig (passed in by the run, else the saved look) */
function heroSpec(res: PosterData): RigSpec | null {
  if (res.hero?.parts) return res.hero;
  try {
    const look = loadSave().look;
    for (const k of [`cowboy_${look.hat}_${look.outfit}`, 'cowboy_stetson_punk']) {
      const s = modelEntry(k)?.() as RigSpec | undefined;
      if (s?.parts) return s;
    }
  } catch {
    /* no portrait */
  }
  return null;
}

/** the print cache's key for a poster portrait (the same rig, iron and ending press the same print) */
function portraitKey(res: PosterData, spec: RigSpec) {
  return Prints.key('wanted', spec.name ?? '', res.gun?.name ?? 'revolver_standard', res.won ? 'won' : 'lost', `${HERO_W}x${HERO_H}`);
}

/** Sundown's hero portrait (ui/WantedPrint heroPhoto: his own rig and iron in a bold pose, the card-poster finish),
 *  pressed in the poster's sepia inks: crisp ink on bare paper, never a faint wash. Shot once per rig, iron and
 *  ending: the print cache keeps it (memory and disk), so the hideout's poster and later results reuse it. */
function capturePortrait(renderer: THREE.WebGLRenderer, res: PosterData): HTMLCanvasElement | null {
  const spec = heroSpec(res);
  if (!spec) return null;
  const key = portraitKey(res, spec);
  const hit = Prints.get(key);
  if (hit) return hit;
  const photo = heroPhoto(renderer, spec, res.gun ?? null, res.won);
  const print = photo ? pressPrint(photo) : null;
  if (print) Prints.put(key, print);
  return print;
}

/** the portrait from the print cache (memory or disk), else shot now */
export async function posterPortrait(renderer: THREE.WebGLRenderer, res: PosterData): Promise<HTMLCanvasElement | null> {
  const spec = heroSpec(res);
  if (!spec) return null;
  return (await Prints.load(portraitKey(res, spec))) ?? capturePortrait(renderer, res);
}

/**
 * The poster's ink: typography (Alagard) and the photographed portrait, on a
 * transparent canvas. The paper, the stamp and the bullet holes are the shader.
 */
export function paintPoster(res: PosterData, lines: number, portrait: HTMLCanvasElement | null, cv = document.createElement('canvas')) {
  const W = CW, H = CH;
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.clearRect(0, 0, W, H);
  c.imageSmoothingEnabled = false;
  c.textAlign = 'center';
  c.textBaseline = 'top';
  c.fillStyle = INK;
  c.font = '96px Alagard';
  c.fillText('WANTED', W / 2, 40);
  c.font = '32px Alagard';
  c.fillText(res.won ? '- LEGEND -' : '- DEAD OR ALIVE -', W / 2, 146);
  if (portrait) {
    // the pressed print at 3 ink px an art pixel: hard pixels, full ink
    const pw = portrait.width * 3, ph = portrait.height * 3;
    c.drawImage(portrait, Math.round(W / 2 - pw / 2), 190, pw, ph);
  }
  c.fillStyle = INK;
  c.font = '64px Alagard';
  c.fillText('SUNDOWN', W / 2, 512);
  const r = res.run;
  const mm = Math.floor(r.time / 60), ss = Math.floor(r.time % 60);
  // one word a line: the figures are the story
  const rows: [string, string][] = [
    ['Day', dayReached(Math.max(1, r.wave))],
    ['Kills', String(r.kills)],
    ['Bounty', `$${Math.round(r.totalBounty)}`],
    ['Gold', String(Math.round(r.totalGold))],
    ['Rank', String(r.rank)],
    ['Time', `${mm}:${String(ss).padStart(2, '0')}`],
    ['Bosses', res.bosses.length ? res.bosses.join(', ') : '-'],
  ];
  const x0 = 64, x1 = W - 64;
  rows.slice(0, lines).forEach(([k, v], i) => {
    const y = 594 + i * 53;
    c.font = '46px Alagard';
    c.textAlign = 'left';
    c.fillStyle = '#3a1e0c';
    c.fillText(k, x0, y);
    const kw = c.measureText(k).width;
    // long values (boss lists) step down a size rather than run off the sheet
    let small = false;
    let vw = c.measureText(v).width;
    if (vw > x1 - x0 - kw - 40) {
      small = true;
      c.font = '30px Alagard';
      vw = c.measureText(v).width;
    }
    c.textAlign = 'right';
    c.fillStyle = INK;
    c.fillText(v, x1, y + (small ? 10 : 0));
    // dot leaders, set in type
    c.font = '46px Alagard';
    c.textAlign = 'left';
    c.fillStyle = 'rgba(42,26,16,0.55)';
    const dot = c.measureText('. ').width;
    const n = Math.floor((x1 - vw - 14 - (x0 + kw + 14)) / dot);
    if (n > 0) c.fillText('. '.repeat(n), x0 + kw + 14, y);
  });
  return cv;
}

/** the stamp's word (white; the shader inks, frames and presses it) */
function paintStampWord(word: string) {
  const m = document.createElement('canvas').getContext('2d')!;
  m.font = '80px Alagard';
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(m.measureText(word).width) + 60;
  cv.height = 112;
  const c = cv.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.font = '80px Alagard';
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(word, cv.width / 2, cv.height / 2 + 4);
  return cv;
}

function inkTexture(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

/** paper (shader) + ink map on a lit standard material, so the lamp and shadows still play on it */
const POSTER_PAPER = /* glsl */ `
{
  vec2 pUv = vMapUv;
  float pEdge = paperEdge(pUv, uAspect);
  float pTear = paperTear(pUv, 0.02);
  if (pEdge < pTear) discard;
  vec3 pCol = parchment(pUv, uAspect, pEdge, pTear);
  if (bulletHole(pUv, uAspect, vec2(0.045, 0.972), 0.03, pCol) < 0.5) discard;
  if (bulletHole(pUv, uAspect, vec2(0.955, 0.972), 0.03, pCol) < 0.5) discard;
  // it was folded in four in somebody's saddlebag
  float fold = exp(-pow((pUv.y - 0.52) * 150.0, 2.0)) + 0.7 * exp(-pow((pUv.x - 0.5) * uAspect * 150.0, 2.0));
  pCol *= 1.0 - 0.07 * fold;
  vec3 pLin = pow(pCol, vec3(2.2));
  vec4 pInk = texture2D(map, pUv);
  float pPress = 0.8 + 0.2 * smoothstep(0.2, 0.6, pNoise(pUv * vec2(uAspect, 1.0) * 260.0));
  pLin = mix(pLin, pInk.rgb * mix(vec3(1.0), pLin * 1.1, 0.2), pInk.a * pPress);
  if (uStamp > 0.001) {
    float st = rubberStamp(pUv, uAspect, uStampRect, uStampAng, uStampMap);
    pLin = mix(pLin, uStampCol * mix(vec3(1.0), pLin, 0.25), st * 0.85 * uStamp);
  }
  diffuseColor.rgb *= pLin;
}
`;

/** a sheet shot to the wall at its two top corners: it bows a little and the bottom corners curl out */
function posterGeometry() {
  const g = new THREE.PlaneGeometry(PW, PH, 14, 20);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const xn = pos.getX(i) / (PW / 2), yn = pos.getY(i) / (PH / 2);
    const low = Math.pow((1 - yn) / 2, 2.2);
    const sag = Math.sin(((yn + 1) / 2) * Math.PI) * 0.01;
    pos.setZ(i, sag * (1 - xn * xn) + 0.05 * low * xn * xn * xn * xn + 0.006 * Math.sin(xn * 3.1 + yn * 2.3));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The WANTED sheet: shader paper on a curled, lit sheet + the ink canvas. `fill()` writes it in line by
 * line and slams the rubber stamp. Used by the results table and nailed to the hideout wall.
 */
export class WantedPoster {
  mesh: THREE.Mesh;
  private inkCanvas = document.createElement('canvas');
  private ink: THREE.CanvasTexture | null = null;
  private stampTex: THREE.CanvasTexture | null = null;
  private portrait: HTMLCanvasElement | null = null;
  private paperU = {
    uSeed: { value: Math.random() },
    uAspect: { value: PW / PH },
    uStamp: { value: 0 },
    uStampAng: { value: 0.16 },
    uStampRect: { value: new THREE.Vector4(0.5, 1 - STAMP_Y / CH, 0.12, 0.05) },
    uStampCol: { value: new THREE.Color('#b02a1a') },
    uStampMap: { value: null as THREE.Texture | null },
  };
  lines = 0;
  /** full size of the sheet (m) */
  static readonly W = PW;
  static readonly H = PH;

  /** `portrait`: the pressed print when the caller already has it (see posterPortrait) */
  constructor(private engine: Engine, private res: PosterData, portrait?: HTMLCanvasElement | null) {
    this.portrait = portrait !== undefined ? portrait : capturePortrait(engine.renderer, res);
    paintPoster(res, 0, this.portrait, this.inkCanvas);
    this.ink = inkTexture(this.inkCanvas);
    const word = res.won ? 'LEGEND' : 'CLAIMED';
    const sc = paintStampWord(word);
    this.stampTex = inkTexture(sc);
    this.stampTex.minFilter = THREE.LinearFilter;
    this.stampTex.generateMipmaps = false;
    const u = this.paperU;
    u.uStampMap.value = this.stampTex;
    u.uStampRect.value.z = sc.width / 2 / CH;
    u.uStampRect.value.w = sc.height / 2 / CH;
    u.uStampCol.value.set(res.won ? '#2a7a1a' : '#b02a1a');
    const mat = new THREE.MeshStandardMaterial({ map: this.ink, roughness: 0.93, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uAspect, uStamp, uStampAng;\nuniform vec4 uStampRect;\nuniform vec3 uStampCol;\nuniform sampler2D uStampMap;\n' + PARCHMENT_GLSL)
        .replace('#include <map_fragment>', POSTER_PAPER);
    };
    mat.customProgramCacheKey = () => 'dustup-wanted-poster';
    this.mesh = new THREE.Mesh(posterGeometry(), mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  /** fill it in now (no animation) */
  complete() {
    this.lines = 8;
    paintPoster(this.res, 7, this.portrait, this.inkCanvas);
    if (this.ink) this.ink.needsUpdate = true;
    this.paperU.uStamp.value = 1;
  }

  /** the lines write themselves in, then the stamp slams down (real time; `skip()` returns true to finish at once) */
  async fill(skip: () => boolean = () => false) {
    const eng = this.engine;
    for (let i = this.lines + 1; i <= 8; i++) {
      if (skip()) return this.complete();
      this.lines = i;
      if (i <= 7) {
        paintPoster(this.res, i, this.portrait, this.inkCanvas);
        if (this.ink) this.ink.needsUpdate = true;
      } else this.paperU.uStamp.value = 1; // the rubber stamp slams down
      eng.audio.play(i === 8 ? 'poster_slam' : 'page_turn', { volume: i === 8 ? 1 : 0.4 });
      if (i === 8) {
        const s0 = this.mesh.scale.x;
        eng.tweens.run(0.25, (k) => this.mesh.scale.setScalar(s0 * (1 + Math.sin(k * Math.PI) * 0.06)), Ease.outQuad, { real: true });
      }
      await eng.tweens.wait(i === 7 ? 0.6 : 0.24, true);
    }
  }

  dispose() {
    this.mesh.removeFromParent();
    this.ink?.dispose();
    this.stampTex?.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.geometry.dispose();
  }
}

export class ResultsScene implements GameScene {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
  private poster!: WantedPoster;
  private t = 0;
  private ui: HTMLDivElement;
  private offKey: (() => void) | null = null;
  /** a click or a key while the poster writes itself in finishes it at once (the boards show straight away) */
  private hurry = false;
  /** the figurine's rig and materials */
  private kit: Kit | null = null;
  private diorama = new THREE.Group();

  private alive = true;
  /** the poster's stone frame (its screen rect keeps notes clear of it) */
  private board: THREE.Object3D | null = null;
  private kitParts: { dispose(): void }[] = [];

  constructor(private engine: Engine, private res: RunResult, private onAgain: () => void) {
    this.ui = document.createElement('div');
  }

  async enter() {
    const s = this.scene;
    const eng = this.engine;
    s.background = new THREE.Color(0x140c08);
    s.fog = new THREE.Fog(0x140c08, 6, 18);
    s.add(new THREE.HemisphereLight(0xffd8a8, 0x2a1a10, 0.7));
    const lamp = new THREE.PointLight(0xffb060, 30, 9, 1.6);
    lamp.position.set(-0.6, 2.1, 0.8);
    lamp.castShadow = true;
    s.add(lamp);
    const key = new THREE.DirectionalLight(0xffe2b8, 1.4);
    key.position.set(2, 4, 3);
    key.castShadow = true;
    s.add(key);
    // the set is built a piece a frame behind the switch's fade, hidden until whole (so the covered frames draw
    // nothing), its shaders compiled a slice a frame; the portrait comes from the print cache when it can
    const set = new THREE.Group();
    set.visible = false;
    s.add(set);
    // the table's planks take the wall's weathered board skin (grain along the top, down the legs)
    const tgeo = buildSkinGeometry(tableModel(), {
      voxelSize: 0.04 * TABLE_UP,
      pivot: [0.5, 1, 0.5],
      hint: 'wood',
      blur: 0,
      tones: 14,
      layerOf: (rgb) => (rgb === 0x34363b ? 0 : PX.BOARD + 1),
      grainAt: (_x, y) => (y >= -1 ? 0 : 1),
    });
    const table = new THREE.Mesh(tgeo, pixelMat());
    table.scale.setScalar(1 / TABLE_UP);
    table.receiveShadow = true;
    set.add(table);
    await eng.nextFrame();
    if (!this.alive) return;
    const { mesh: dio, mark } = dioramaMesh(this.res);
    dio.castShadow = true;
    dio.receiveShadow = true;
    this.diorama.add(dio);
    this.diorama.position.set(0, 0.01, -0.78);
    set.add(this.diorama);
    if (mark) this.figurine(mark);
    await eng.nextFrame();
    if (!this.alive) return;
    // the wall + pinned poster
    const wall = wallMesh();
    wall.receiveShadow = true;
    wall.position.set(0, 0, -2.36);
    set.add(wall);
    const portrait = await posterPortrait(eng.renderer, this.res);
    if (!this.alive) return;
    this.poster = new WantedPoster(eng, this.res, portrait);
    this.poster.mesh.position.set(0, 1.55, -2.15);
    this.poster.mesh.rotation.z = 0.03;
    this.poster.mesh.scale.setScalar(POSTER_K);
    set.add(this.poster.mesh);
    // the UI kit's dressing: a gilt stone frame round the poster, a silk ribbon title, the ride's numbers on roped
    // medallions pinned to the wall either side
    const kit = await UiKit.load().catch(() => null);
    if (!this.alive) return;
    if (kit) this.dress(kit, set);
    const warm = warmShaders(eng.renderer, s, this.camera, postTarget(eng.post));
    while (!warm.next().done) {
      await eng.nextFrame();
      if (!this.alive) return;
    }
    set.visible = true;
    this.t = 0;
    this.camera.aspect = eng.width / eng.height;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0.6, 0.9, 2.2);
    this.camera.lookAt(0, 0.1, 0.1);
    (window as any).__music?.setMood(this.res.won ? 'victory' : 'tension');
    // no letterbox on this screen (a switch made during a cinematic must not carry its bars over the poster)
    eng.letterbox(false, 0.01);
    // UI: the hideout's own boards (ui/PixelDom: iron-cornered wood, keycaps, 3D type), swung in on their nails
    this.ui.style.cssText = 'position:absolute;left:2vw;right:2vw;bottom:5vh;display:flex;flex-direction:column;align-items:center;gap:10px;z-index:8;visibility:hidden;pointer-events:none';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-end;gap:14px';
    const sfx = (w: 'hover' | 'click') => eng.audio.play(w === 'hover' ? 'ui_hover' : 'ui_click', { volume: w === 'hover' ? 0.5 : 0.7 });
    const again = pxButton('RIDE AGAIN', () => this.onAgain(), { key: 'R', primary: true, sfx });
    const home = pxButton('HIDEOUT', () => nav.hub(), { key: 'H', sfx });
    row.append(again, home);
    // the first ride is over: the hideout opens (a small reveal once the poster is filled)
    const firstRide = loadSave().runs === 1;
    if (firstRide) home.style.visibility = 'hidden';
    if (this.res.banked) {
      const b = pxTitle(`+${this.res.banked} GOLD BANKED`, { face: T3D.gold, marks: true });
      b.classList.add('pxd-pop');
      // beside the boards, not over the poster's foot
      row.prepend(b);
    }
    this.ui.append(row);
    // keys: R rides again, H heads home (the boards are up from the start); any other key or a click finishes the poster
    const onKey = (e: KeyboardEvent) => {
      if (this.ui.style.visibility !== 'visible') return;
      if (e.repeat) return;
      if (e.code !== 'KeyR' && e.code !== 'KeyH' && e.code !== 'Enter') this.hurry = true;
      if (e.code === 'Enter' && document.activeElement?.tagName === 'BUTTON') return; // the focused board takes it
      if (e.code === 'KeyR' || e.code === 'Enter') again.click();
      else if (e.code === 'KeyH' && home.style.visibility !== 'hidden') home.click();
    };
    const onDown = () => (this.hurry = true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    this.offKey = () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
    eng.overlay.appendChild(this.ui);
    eng.input.setWantLock(false);
    // the boards swing in at once (a quick 0.4 s swing as the fade lifts); the poster fills in line by line
    void (async () => {
      await eng.tweens.wait(0.3, true);
      if (!this.alive) return;
      for (const el of this.ui.querySelectorAll<HTMLElement>('.pxd-btn,.pxd-pop')) {
        const cls = el.classList.contains('pxd-btn') ? 'pxd-in' : 'pxd-pop';
        el.classList.remove(cls);
        void el.offsetWidth;
        el.style.animationDuration = '0.4s';
        el.classList.add(cls);
      }
      this.ui.style.visibility = 'visible';
      for (let w = 0; w < 0.8 && !this.hurry; w += 0.1) await eng.tweens.wait(0.1, true);
      await this.poster.fill(() => this.hurry);
      if (firstRide && this.alive) {
        await eng.tweens.wait(0.5, true);
        eng.audio.play('chest_unlock', { volume: 0.7 });
        // the way home is found: its board drops in last and flashes once
        home.title = 'The way home is found';
        home.style.visibility = 'visible';
        home.classList.remove('pxd-in');
        void home.offsetWidth;
        home.classList.add('pxd-in');
        setTimeout(() => home.classList.add('pxd-shine'), 750);
      }
    })();
  }

  /**
   * The marker on the map: a painted figurine of his own Sundown (his rig, outfit and iron at tabletop scale) at
   * the cell where he fell, slumped and leaning, head bowed; on a won ride he stands tall at the trail's end, iron up.
   */
  private figurine(cell: [number, number, number]) {
    const spec = heroSpec(this.res);
    if (!spec) return;
    try {
      const iron = this.res.gun ?? ((modelEntry('revolver_standard')?.() as RigSpec | undefined) ?? null);
      const kit = new Kit(spec, (spec.name ?? 'hero') + ':results', iron);
      this.kit = kit;
      const h = kit.hero(!!iron);
      if (!h) return;
      const { rig, pose } = h;
      const won = this.res.won;
      rig.setExpression(won ? 'smug' : 'determined');
      pose.rot('torso', -0.06, 0.16, 0.02).rot('head', 0.02, 0.26, -0.05);
      pose.aim('arm_r', [-0.4, -0.72, 0.42]).aim('fore_r', [-0.06, 0.96, 0.26]);
      pose.aim('arm_l', [0.5, -0.12, 0.56]).aim('fore_l', [0.06, 0.94, 0.34]);
      pose.rot('chelaf_l', 0, 0, 0.7);
      if (!won) pose.rot('head', 0.38, 0.2, -0.12).rot('torso', 0.22, 0.1, 0.06).rot('thigh_l', -0.35, 0, 0.1).rot('shin_l', 0.55, 0, 0);
      rig.root.updateMatrixWorld(true);
      const box = boxOf([rig.root]);
      const k = 0.19 / Math.max(0.2, box.max.y - box.min.y); // a 19 cm painted piece on the board
      const fig = new THREE.Group();
      rig.root.scale.setScalar(k);
      rig.root.position.y = -box.min.y * k;
      fig.add(rig.root);
      rig.root.traverse((o) => {
        o.castShadow = true;
        o.receiveShadow = true;
      });
      const [i, y, j] = cell;
      fig.position.set((i + 0.5 - N / 2) * VS, y * VS, (j + 0.5 - N / 2) * VS);
      // facing the lens (it watches from the front right); a lost ride's piece stands slumped, head bowed, leaning
      fig.rotation.y = 0.5;
      if (!won) fig.rotation.z = 0.16;
      this.diorama.add(fig);
    } catch (e) {
      console.warn('[results] figurine', e);
    }
  }

  /** the poster board's screen rect (and the boards' row under it) as fixed pieces: notes and reveals keep clear */
  private claim() {
    const b = this.board;
    if (!b) return;
    const box = new THREE.Box3().setFromObject(b);
    const W = window.innerWidth, H = window.innerHeight;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(this.camera);
      x0 = Math.min(x0, v.x);
      x1 = Math.max(x1, v.x);
      y0 = Math.min(y0, v.y);
      y1 = Math.max(y1, v.y);
    }
    const rects = [{ id: 'poster', x: ((x0 + 1) / 2) * W, y: ((1 - y1) / 2) * H, w: ((x1 - x0) / 2) * W, h: ((y1 - y0) / 2) * H }];
    if (this.ui.style.visibility === 'visible') {
      const r = this.ui.getBoundingClientRect();
      rects.push({ id: 'boards', x: r.left, y: r.top, w: r.width, h: r.height });
    }
    UiLayout.set('results', rects);
  }

  private dress(kit: UiKit, set: THREE.Object3D) {
    const R = kit.meta.stone.R;
    const g = new THREE.Group();
    g.position.copy(this.poster.mesh.position);
    g.rotation.z = this.poster.mesh.rotation.z;
    g.scale.setScalar(POSTER_K);
    set.add(g);
    const fr = kit.frame('stone', WantedPoster.W + 2 * R + 0.04, WantedPoster.H + 2 * R + 0.04);
    fr.group.position.z = -0.045;
    g.add(fr.group);
    this.board = fr.group;
    this.kitParts.push(fr);
    // the ribbon across the frame's foot (the crest keeps the top)
    const tx = kit.text(this.res.won ? 'BOUNTY CLAIMED' : 'LAST RIDE', { size: 0.072, style: 'cream' });
    const rib = kit.strip('rib', Math.max(0.5, tx.width + 0.14));
    tx.group.position.z = 0.03;
    const rg = new THREE.Group();
    rg.add(rib.group, tx.group);
    rg.position.set(0, -WantedPoster.H / 2 - R * 0.55, 0.03);
    rg.scale.setScalar(1.25);
    g.add(rg);
    this.kitParts.push(tx);
    // the numbers
    const r = this.res.run as unknown as { kills?: number; wave?: number; totalGold?: number; gold?: number; time?: number };
    const tm = Math.max(0, Math.floor(r.time ?? 0));
    const stats: [string, string][] = [
      ['KILLS', String(r.kills ?? 0)],
      ['WAVE', String(r.wave ?? 1)],
      ['GOLD', String(Math.round(r.totalGold ?? r.gold ?? 0))],
      ['TIME', `${Math.floor(tm / 60)}:${String(tm % 60).padStart(2, '0')}`],
    ];
    stats.forEach(([lab, val], i) => {
      const m = new THREE.Group();
      const md = kit.medallion();
      md.scale.setScalar(2.0);
      m.add(md);
      // big, readable figures sized to the medallion's enamel well (about 0.25 m across its flats): at most
      // 0.18 m wide and 0.12 m tall, clear of the chamfered corners and the gilt rim
      const num = kit.text(val, { size: 0.15, style: 'gilt', outline: true });
      const fit = Math.min(0.8, 0.18 / Math.max(0.01, num.width));
      num.group.scale.set(fit, fit, 1);
      num.group.position.z = 0.06;
      // the label on its own little ribbon under the medallion
      const lb = kit.text(lab, { size: 0.085, style: 'cream', outline: true });
      const lr = kit.strip('rib', Math.max(0.36, lb.width + 0.16));
      lb.group.position.z = 0.03;
      const lg = new THREE.Group();
      lg.add(lr.group, lb.group);
      lg.position.set(0, -0.3, 0.02);
      m.add(num.group, lg);
      m.position.set((i < 2 ? -1 : 1) * 1.24, 1.92 - (i % 2) * 0.76, -2.28);
      m.rotation.z = (i % 2 ? -0.04 : 0.05) * (i < 2 ? 1 : -1);
      set.add(m);
      this.kitParts.push(num, lb);
    });
  }

  exit() {
    this.alive = false;
    UiLayout.clear('results');
    for (const p of this.kitParts) p.dispose();
    this.kitParts = [];
    this.offKey?.();
    this.ui.remove();
    this.poster?.dispose();
    this.kit?.dispose();
    this.kit = null;
  }

  update(_dt: number, rdt: number) {
    this.t += rdt;
    const t = this.t;
    // it opens square on the framed poster while it writes itself in, then cranes slowly up and back until the
    // map table shows under it (the poster stays whole in frame the whole way; the set never runs out at the sides)
    const k = Math.min(1, Math.max(0, (t - 2.5) / 6));
    const e = k * k * (3 - 2 * k);
    const sway = Math.sin(t * 0.15) * 0.04;
    this.camera.position.set(0.04 + e * 0.12 + sway, 1.5 + e * 0.3, 2.0 + e * 0.55);
    this.camera.lookAt(sway * 0.5, 1.5 - e * 0.4, -2.15);
    this.claim();
    this.diorama.rotation.y = Math.sin(t * 0.2) * 0.06;
  }
}
