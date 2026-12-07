// The fauna kit: the few helpers the friendly creatures share (meerkats, jerboas, toads, hippos),
// on top of the critter kit (enemies/critterKit.ts: the CB rig builder in metres with per-part
// voxel sizes, modelled eyes) and the SDF sculpt kit (enemies/sdf.ts: fields, plane-grouped tone,
// designed texture patterns). Art rules: models/CONTRACT.md, rule 4: every material carries a
// structured pattern of 2-3 tones that follows the form, never per-voxel speckle.
import { CB, eyePaint, eyeFlags, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, ellF, boxAround, smin, tone, tex, faceUV, locks, ihash, frac } from '../enemies/sdf';

export { CB };
/** a child part's share of a sculpt split by a plane: its own side (pd <= 0) plus a hidden plug `m`
 *  metres past the cut, `inset` metres under the skin, so a bend never opens a crack */
export const cutF = (f: number, pd: number, m: number, inset: number) => Math.min(Math.max(f, pd), Math.max(f + inset, pd - m));
/** the signed distance to a plane through o with unit normal n (positive on n's side) */
export const plane = (o: V, n: V) => (x: number, y: number, z: number) => (x - o[0]) * n[0] + (y - o[1]) * n[1] + (z - o[2]) * n[2];
/** smooth union of many */
export function smU(k: number, ...d: number[]) {
  let r = d[0];
  for (let i = 1; i < d.length; i++) r = smin(r, d[i], k);
  return r;
}
/** fur: plane-grouped tone and layered locks running down the body (w x h voxels per lock) */
export function furC(r: Ramp, x: number, y: number, z: number, n: V, vs: number, w = 4, h = 8, bias = 0) {
  const c = tone(r, n, bias);
  const [a, b] = faceUV(x, y, z, n);
  return tex(r, c, locks(a, b, vs, w, h));
}
/** jittered 3D cells: [height 0..1 of the nearest bump at this point, its hash]; bumps of radius
 *  r (metres) about one per cell (cell metres); used for warts, tubercles and pebbles */
export function bumps(x: number, y: number, z: number, cell: number, r: number, seed = 0): [number, number] {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell), gz = Math.floor(z / cell);
  let best = 0, id = 0;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const h = ihash(gx + i + seed * 31, gy + j, gz + k);
        const rr = r * (0.6 + 0.6 * frac(h * 9.7));
        const px = (gx + i + 0.2 + 0.6 * h) * cell, py = (gy + j + 0.2 + 0.6 * frac(h * 5.3)) * cell, pz = (gz + k + 0.2 + 0.6 * frac(h * 3.1)) * cell;
        const d = Math.hypot(x - px, y - py, z - pz);
        const t = 1 - d / rr;
        if (t > best) {
          best = t;
          id = h;
        }
      }
  return [best > 0 ? Math.sqrt(best) : 0, id];
}
/** a modelled eye as its own part (pivot at the eye centre): sclera, iris, pupil, limbal ring, catch */
export function eyePart(cb: CB, name: string, parent: string, c: V, r: number, fwd: V, I: Iris, evs: number, o: Parameters<typeof eyePaint>[4] = {}, sq = 1) {
  cb.p(name, parent, c, evs);
  cb.rast(name, boxAround(c, r * 1.3), ellF(c, [r, r * sq, r]), eyePaint(c, r, fwd, I, o), eyeFlags(I));
}
/** a tapered tube through points (polyline of round cones), radius r(t) along it; returns [d, t] */
export function chain(pts: V[], r: (t: number) => number): (x: number, y: number, z: number) => [number, number] {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const T = L[L.length - 1] || 1;
  return (x, y, z) => {
    let bd = Infinity, bt = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const ab: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / l2));
      const s = (L[i] + (L[i + 1] - L[i]) * t) / T;
      const d = Math.hypot(x - a[0] - ab[0] * t, y - a[1] - ab[1] * t, z - a[2] - ab[2] * t) - r(s);
      if (d < bd) {
        bd = d;
        bt = s;
      }
    }
    return [bd, bt];
  };
}
export type { F, V, Ramp, Iris };
