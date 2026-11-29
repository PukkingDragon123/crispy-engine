// Small shared helpers for the SDF-sculpted Nile bosses (Sebekhotep, Admiral Apis): the shared
// ramps, one-step-darker tones for engraved lines, bounding boxes, and the designed surface
// patterns that carry their texture (scale grids, hammered gold, braid, weave). Every pattern is
// structured and follows the form: lines and cells one tone apart, never per-voxel noise.
import { VF } from '../enemies/real/sculpt';
import { clamp, dot, frac, sub, tone, type Box, type Ramp, type V } from '../enemies/sdf';

export const GOLD: Ramp = { hi: 0xffe8a4, lt: 0xf3c862, base: 0xdaa33c, sh: 0xa87322, dk: 0x6b4614 };
export const LAPIS: Ramp = { hi: 0x7398dc, lt: 0x416bbc, base: 0x2d509c, sh: 0x1f3b78, dk: 0x14244c };
export const CARN: Ramp = { hi: 0xf2906a, lt: 0xd65a3c, base: 0xb23c28, sh: 0x86281a, dk: 0x50160c };

/** one tone darker on the same ramp (engraved lines, seams, scale gaps) */
export const dn = (r: Ramp, c: number) => (c === r.hi ? r.lt : c === r.lt ? r.base : c === r.base ? r.sh : r.dk);
/** one tone lighter */
export const up = (r: Ramp, c: number) => (c === r.dk ? r.sh : c === r.sh ? r.base : c === r.base ? r.lt : r.hi);
export const rampSet = (...rs: Ramp[]) => new Set<number>(rs.flatMap((r) => [r.hi, r.lt, r.base, r.sh, r.dk]));
export const METAL_FL = VF.SOLID | VF.METAL;

export const bbox = (pts: V[], m: number): Box => {
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i] - m);
      hi[i] = Math.max(hi[i], p[i] + m);
    }
  return [lo, hi];
};
export const along = (p: V, a: V, b: V) => clamp(dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a)), 0, 1);

/** hammered gold: a staggered grid of round dents, each with a dark lower lip and a bright upper rim */
export function hammered(x: number, y: number, z: number, n: V, cell = 0.075): number {
  const c = tone(GOLD, n, 0.1);
  // the dent grid lives in the plane facing the normal's dominant axis
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const [a, b] = ax > ay && ax > az ? [z, y] : ay > az ? [x, z] : [x, y];
  const row = Math.floor(b / cell);
  const fa = frac(a / cell + (row & 1) * 0.5) - 0.5, fb = frac(b / cell) - 0.5;
  const r = Math.hypot(fa, fb);
  if (r < 0.2) return dn(GOLD, c);
  if (r < 0.34 && fb < -0.08) return dn(GOLD, c);
  if (r < 0.36 && fb > 0.12) return c === GOLD.hi ? GOLD.hi : GOLD.lt === c ? GOLD.hi : GOLD.lt;
  return c;
}

/** a braided gold cord: chevrons along `s` (metres along the edge), `t` across it (-1..1) */
export function braid(s: number, t: number, n: V, pitch = 0.07): number {
  const c = tone(GOLD, n, 0.12);
  const k = frac(s / pitch + Math.abs(t) * 0.5);
  if (k < 0.22) return dn(GOLD, c);
  if (Math.abs(t) > 0.82) return dn(GOLD, c);
  return c;
}

/** a scale grid on a surface: rows of `h` tall cells, `w` wide, staggered; returns 0 inside, 1 on a gap line, 2 on the cell's lit top edge */
export function scaleCell(a: number, b: number, w: number, h: number, vs: number, stagger = 0.5): number {
  const row = Math.floor(b / h), fb = b - row * h;
  const fa = frac(a / w + (row & 1) * stagger) * w;
  if (fb < vs * 0.98 || fa < vs * 0.98) return 1;
  if (fb > h - vs * 0.98) return 2;
  return 0;
}
