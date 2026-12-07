// CLEOPATRA'S GOLDEN ROYAL BARGE (about 15.6 m long), on the SDF kit (enemies/sdf.ts, CB from
// enemies/critterKit.ts) at 1/16 m: a papyriform Nile barge, organic from end to end.
//  - The hull is bundled papyrus: rounded reed bundles run the length of the hull (gilded, a groove
//    between every bundle, fine reed lines along them), lashed every 70 cm with twisted lapis-and-gold
//    rope bands; the bundles sweep up and gather into a bound papyrus stalk at the prow, opening in a
//    flared umbel of fronds, and into a tall stern-post that curls back over the deck into a lotus.
//  - Under the gold rail runs a painted glyph band (lapis hieroglyphs on ivory between gold rules),
//    then a jewelled bead band; a carnelian waterline and the dark wet underbody below.
//  - On a teak deck (planks, butt joints, a gold border) stands a dais of ebony and gold with a lapis
//    tiled floor and steps, a pavilion on four bundled papyrus columns with banded, open capitals, a
//    gold architrave with a glyph band, a cavetto cornice of painted tongues, a uraeus frieze and a
//    winged sun disc, roofed by a sagging canopy of striped linen with a scalloped, tasselled fringe.
//  - The queen's throne: lion legs with paws, a crimson cushion, cobra armrests, a sun-disc back;
//    ostrich-feather flabella behind it (fan_l/_r), gold fire bowls on the prow, pennant poles.
// Rig: hull (root; origin on the waterline, amidships, bow toward +Z)
//   hull → oar_l1..oar_l6 / oar_r1..oar_r6 (pivot at the oarlocks) · hull → rudder_l / rudder_r · hull → fan_l / fan_r
// Sockets: throne_seat, dais_front, prow_deck, deck_fl/_fr, deck_bl/_br, brazier_l/_r, pennant_l/_r,
// curtain_fl/_bl/_fr/_br (the pavilion's eaves).
import { CB, R5, tubeF } from '../enemies/critterKit';
import { type F, type Paint, type V, Un, add, capF, clamp, ellF, frac, glyphBand, lerp, loft, mul, nrm, shd, sub, tex, tone, grain } from '../enemies/sdf';
import { GOLD, LAPIS, CARN, hammered } from '../nile/sdfBoss';
import type { RigSpec } from '../../../engine/voxel/Rig';
import { flagsBy, TURQ } from './courtKit';

const VS = 1 / 16;
const TEAK = R5(0xc08a5a, 0xa47048, 0x865634, 0x643e24, 0x3e2414);
const EBONY = R5(0x5a4a44, 0x3e322e, 0x2a201e, 0x1c1614, 0x0e0a0a);
const IVORY = R5(0xfffaec, 0xf6ecd4, 0xe6d6b4, 0xc4b08a, 0x8a7656);
const CRIM = R5(0xe8546a, 0xc83a50, 0xa0283c, 0x761a2a, 0x4a0e18);
const GREEN = R5(0x8ad89a, 0x56b670, 0x3a9256, 0x266a3c, 0x143e22);
const WET = R5(0x6a4a30, 0x4e3422, 0x3a2418, 0x281810, 0x160c08);
const FEATHER = R5(0xffffff, 0xf6f2ea, 0xe6ded0, 0xc4baa8, 0x8a8070);
const FIRE = 0xffa040;
const MET = new Set<number>([GOLD.hi, GOLD.lt, GOLD.base, GOLD.sh, GOLD.dk]);
const flOf = flagsBy(MET, new Set([FIRE]), new Set([0xffd070]));

export const BARGE = {
  len: 15.2,
  deckY: 0.78,
  daisY: 1.08,
  seat: [0, 1.62, -0.75] as V,
};

/** half beam, gunwale height and keel height along the hull */
function hullAt(z: number) {
  const az = Math.abs(z);
  const u = Math.max(0, (az - 3) / 4.6);
  const w = 1.8 * Math.pow(Math.max(0, 1 - Math.pow(az / 7.7, 2.2)), 0.55);
  const yt = 1.05 + 3.1 * u * u * (z < 0 ? 1.12 : 1);
  const yb = -0.55 + 1.7 * u * u;
  return { w, yt, yb };
}
const deckY = (z: number) => Math.min(hullAt(z).yt - 0.32, BARGE.deckY + Math.max(0, Math.abs(z) - 4.5) * 0.25);

function build(): RigSpec {
  const cb = new CB('cleo_barge', VS);
  cb.p('hull', undefined, [0, 0, 0]);
  const PW = 2.4, BUN = 7;
  /** section angle: 0 at the rail, 1 at the keel */
  const secT = (x: number, y: number, z: number) => {
    const { w, yt, yb } = hullAt(z);
    return Math.atan2(Math.max(0, yt - y) / (yt - yb), Math.abs(x) / Math.max(w, 0.05)) / (Math.PI / 2);
  };
  const lash = (z: number) => Math.abs(z) > 1.2 && frac((z + 20.35) / 0.7) < 0.17;

  // ================================================================== the hull: reed bundles, lashings, bulwark
  const hullF: F = (x, y, z) => {
    if (Math.abs(z) > 7.75) return 1;
    const { w, yt, yb } = hullAt(z);
    if (w < 0.06) return 1;
    const h = yt - yb;
    const q = Math.pow(Math.abs(x) / w, PW) + Math.pow(Math.max(0, yt - y) / h, PW);
    let d = (Math.pow(q, 1 / PW) - 1) * Math.min(w, h * 0.5);
    // rounded bundles running the length, raised rope lashings across them
    const t = secT(x, y, z);
    const rib = Math.abs(frac(t * BUN) - 0.5);
    d -= (rib * 2 - 0.6) * 0.045;
    if (lash(z) && y < yt - 0.55) d -= 0.035;
    d = Math.max(d, y - yt);
    const dy = deckY(z);
    if (y > dy) {
      const qi = Math.pow(Math.abs(x) / Math.max(0.01, w - 0.18), PW) + Math.pow(Math.max(0, yt + 0.4 - y) / h, PW);
      d = Math.max(d, -(Math.pow(qi, 1 / PW) - 1) * Math.min(w, h * 0.5));
    }
    return d;
  };
  const hullPaint: Paint = (x, y, z, n) => {
    const { w, yt } = hullAt(z);
    const dy = deckY(z);
    const inside = Math.abs(x) < w - 0.16 && y > dy - 0.12;
    if (inside && n[1] > 0.6 && y < dy + 0.12) {
      // teak planks along the length with staggered butt joints, a gold border
      if (Math.abs(x) > w - 0.42) return tone(GOLD, n, 0.1);
      const pl = Math.floor((x + 10) / 0.24);
      if (frac((x + 10) / 0.24) < 0.2) return TEAK.sh;
      if (frac((z + 20 + pl * 0.77) / 2.1) < 0.03) return TEAK.dk;
      return tex(TEAK, tone(TEAK, n), grain(x * 3, z, VS, 4, 12) === 1 ? 1 : 0);
    }
    if (inside) return tone(TEAK, n, -0.2);
    if (y > yt - 0.11) return tone(GOLD, n, 0.15); // the gold rail
    const fromTop = yt - y;
    // the glyph band between gold rules
    if (fromTop < 0.11 + 9 * VS) {
      const v = fromTop - 0.11;
      if (v < VS || v > 8 * VS) return tone(GOLD, n, 0.1);
      return glyphBand(z + 20 + (x > 0 ? 0 : 3), 9 * VS - v - VS * 0.5, VS, x > 0 ? 1 : 4) ? tone(LAPIS, n) : tone(IVORY, n, 0.05);
    }
    // a jewelled band: three bead rows
    if (fromTop < 0.11 + 13 * VS) {
      const row = Math.floor((fromTop - 0.11 - 9 * VS) / VS);
      const k = Math.floor((z + 20) / (VS * 2)) + row;
      const R = row === 3 ? GOLD : [LAPIS, TURQ, CARN][((k % 3) + 3) % 3];
      return tone(R, n, 0.1);
    }
    if (y < 0.14 && y > -0.08) return tone(CARN, n, -0.1); // waterline
    if (y <= -0.08) return tone(WET, n);
    const t = secT(x, y, z);
    if (lash(z) && y < yt - 0.55) {
      // twisted rope: lapis and gold strands winding across the bundles
      return frac((z + 20.35) / 0.7 * 6 + t * 10) < 0.5 ? tone(LAPIS, n) : tone(GOLD, n, 0.1);
    }
    const f = frac(t * BUN);
    const c = tone(GOLD, n, 0.12);
    if (Math.abs(f - 0.5) > 0.42) return GOLD.dk; // groove between bundles
    if (frac(f * 4) < 0.22) return shd(GOLD, c); // reed lines along the bundle
    return c;
  };
  cb.rast('hull', [[-2.0, -0.7, -7.9], [2.0, 4.6, 7.9]], hullF, hullPaint, flOf);

  // ================================================================== prow umbel and stern lotus
  {
    // the bound stalk at the prow, opening in a flared umbel of fronds
    const prow = tubeF([[0, 3.5, 7.2], [0, 4.2, 7.58], [0, 4.8, 7.78], [0, 5.15, 7.84]], 0.3, 0.17, 18);
    const top: V = [0, 5.12, 7.84];
    const fronds: F[] = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const dir: V = [Math.sin(a), 0, Math.cos(a)];
      const tip = add(add(top, mul(dir, 0.62)), [0, 0.72, 0]);
      const mid = add(add(top, mul(dir, 0.2)), [0, 0.42, 0]);
      fronds.push(loft([add(top, [0, 0.02, 0]), mid, tip], (t) => 0.05 + t * 0.06, () => 0.025, { ref: [Math.cos(a), 0, -Math.sin(a)], n: 2.4, N: 10 }).f);
    }
    const umbel = Un(0.04, fronds);
    const stern = tubeF([[0, 3.7, -7.15], [0, 4.7, -7.55], [0, 5.35, -7.3], [0, 5.6, -6.78], [0, 5.38, -6.38]], 0.34, 0.15, 24);
    const lc: V = [0, 5.2, -6.3];
    const petals: F[] = [ellF(lc, [0.12, 0.12, 0.12])];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const dir: V = [Math.sin(a), 0, Math.cos(a)];
      petals.push(loft([lc, add(add(lc, mul(dir, 0.16)), [0, -0.12, 0]), add(add(lc, mul(dir, 0.22)), [0, -0.32, 0])], (t) => 0.09 * Math.sin(Math.PI * (0.25 + 0.75 * t)) + 0.01, () => 0.022, { ref: [Math.cos(a), 0, -Math.sin(a)], n: 2.2, N: 10 }).f);
    }
    const lotus = Un(0.02, petals);
    const ends: F = (x, y, z) => Math.min(prow.f(x, y, z), umbel(x, y, z), stern.f(x, y, z), lotus(x, y, z));
    cb.rast('hull', [[-0.95, 3.3, -7.95], [0.95, 6.0, 8.8]], ends, (x, y, z, n) => {
      if (umbel(x, y, z) < VS * 0.7 && y > top[1] + 0.05) {
        const r = Math.hypot(x, z - top[2]);
        return r > 0.5 ? tone(GOLD, n, 0.15) : frac(Math.atan2(x, z - top[2]) * 3.5) < 0.5 ? tone(GREEN, n) : tone(GREEN, n, -0.2);
      }
      if (lotus(x, y, z) < VS * 0.7 && y < 5.32) return y < 4.98 ? tone(CARN, n, 0.1) : tone(LAPIS, n);
      // the bound stalk: gold reeds, lapis and carnelian bindings
      const t = z > 0 ? prow.at(x, y, z)[1] : stern.at(x, y, z)[1];
      const b = frac(t / 0.32);
      if (b < 0.18) return tone(LAPIS, n);
      if (b < 0.26) return tone(CARN, n);
      const a = Math.atan2(x, z > 0 ? 0.3 : -0.3);
      return frac(a * 3) < 0.25 ? GOLD.sh : tone(GOLD, n, 0.12);
    }, flOf);
  }

  // ================================================================== dais, pavilion, canopy, throne
  const dy0 = BARGE.deckY, daisTop = BARGE.daisY;
  {
    const dais: F = (x, y, z) => Math.max(Math.abs(x) - 1.35, Math.abs(z + 0.15) - 1.55, y - daisTop, dy0 - 0.1 - y);
    const steps: F = (x, y, z) => Math.min(Math.max(Math.abs(x) - 0.7, y - (dy0 + 0.1), Math.abs(z - 1.68) - 0.13), Math.max(Math.abs(x) - 0.7, y - (dy0 + 0.2), Math.abs(z - 1.5) - 0.1));
    cb.rast('hull', [[-1.5, dy0 - 0.15, -1.8], [1.5, daisTop + 0.1, 1.95]], (x, y, z) => Math.min(dais(x, y, z), steps(x, y, z)), (x, y, z, n) => {
      if (n[1] > 0.6 && y > daisTop - 0.05) {
        if (Math.abs(x) > 1.22 || Math.abs(z + 0.15) > 1.42) return tone(GOLD, n, 0.1);
        const tile = (Math.floor(x / 0.27 + 10) + Math.floor(z / 0.27 + 10)) & 1;
        return frac(x / 0.27) < 0.2 || frac(z / 0.27) < 0.2 ? GOLD.sh : tile ? tone(LAPIS, n) : tone(LAPIS, n, -0.3);
      }
      if (y > daisTop - 0.09) return tone(GOLD, n, 0.1);
      return frac((x + z) / (VS * 6)) < 0.15 ? tone(GOLD, n) : tone(EBONY, n);
    }, flOf);
    // four bundled papyrus columns with banded necks and open bell capitals
    const colH = 3.0;
    const cols: [number, number][] = [[1.15, -1.5], [-1.15, -1.5], [1.15, 1.3], [-1.15, 1.3]];
    const colF: F = (x, y, z) => {
      let d = 1;
      for (const [cx, cz] of cols) {
        const ly = y - daisTop;
        if (ly < 0 || ly > colH + 0.05) continue;
        const r = Math.hypot(x - cx, z - cz), a = Math.atan2(x - cx, z - cz), t = ly / colH;
        const lobe = Math.abs(Math.cos(a * 4)) * 0.025;
        let R = 0.15 - t * 0.035 + lobe;
        if (t > 0.8) R = 0.115 + (t - 0.8) * 1.05 + Math.abs(Math.cos(a * 8)) * 0.03;
        if (ly < 0.14) R = 0.2;
        d = Math.min(d, r - R);
      }
      return d;
    };
    cb.rast('hull', [[-1.6, daisTop, -1.95], [1.6, daisTop + colH + 0.1, 1.75]], colF, (x, y, z, n) => {
      const t = (y - daisTop) / colH;
      const [cx, cz] = cols.reduce((b, c) => (Math.hypot(x - c[0], z - c[1]) < Math.hypot(x - b[0], z - b[1]) ? c : b));
      const a = Math.atan2(x - cx, z - cz);
      if (t > 0.7 && t < 0.8) return frac(y / (VS * 2)) < 0.5 ? tone(CARN, n) : tone(GOLD, n, 0.1);
      if (t > 0.8) return Math.abs(Math.cos(a * 8)) > 0.7 ? tone(GREEN, n) : tone(GOLD, n, 0.15);
      if (t < 0.05) return tone(GOLD, n, 0.1);
      return Math.abs(Math.cos(a * 4)) < 0.25 ? GOLD.sh : tone(GOLD, n, 0.12); // the bundle lobes
    }, flOf);
    // architrave with a glyph band, cavetto cornice of painted tongues
    const y0 = daisTop + colH, ax = 1.42, azF = 1.55, azB = -1.75;
    const beam: F = (x, y, z) => {
      const ly = y - y0;
      if (ly < 0 || ly > 0.62) return 0.2;
      const flare = ly > 0.32 ? (ly - 0.32) * (ly - 0.32) * 1.6 : 0;
      const outer = Math.max(Math.abs(x) - ax - flare, z - azF - flare, azB - flare - z);
      const inner = Math.min(ax - Math.abs(x), azF - z, z - azB) - 0.2 - flare;
      return Math.max(outer, -inner);
    };
    cb.rast('hull', [[-2.0, y0, -2.3], [2.0, y0 + 0.66, 2.1]], beam, (x, y, z, n) => {
      const ly = y - y0;
      const along = Math.abs(Math.abs(x) - ax) < 0.25 ? z : x;
      if (ly < 0.3) {
        const v = ly - 0.04;
        if (v < VS || v > 8 * VS || v < 0) return tone(GOLD, n, 0.12);
        return glyphBand(along + 10, 9 * VS - v - VS * 0.5, VS, 2) ? tone(LAPIS, n) : tone(GOLD, n, 0.15);
      }
      const k = Math.floor((along + 10) / (VS * 3));
      return n[1] > 0.6 ? tone(GOLD, n) : [tone(LAPIS, n), tone(CARN, n), tone(GREEN, n)][((k % 3) + 3) % 3];
    }, flOf);
    // the canopy: striped linen sagging between the beams, a scalloped and tasselled fringe
    const cy = y0 + 0.55;
    const canopy: F = (x, y, z) => {
      const sag = 0.16 * Math.cos((x / 1.6) * Math.PI * 0.5) * Math.cos(((z + 0.1) / 1.9) * Math.PI * 0.5);
      const yc = cy + 0.06 - sag + 0.05 * Math.abs(Math.sin(x * 3.2));
      const fr = 0.12 + 0.06 * Math.abs(Math.sin((Math.abs(x) > 1.6 ? z : x) * 9));
      const edge = Math.max(Math.abs(x) - 1.78, z - 1.9, -2.12 - z);
      const sheet = Math.max(Math.abs(y - yc) - 0.035, edge);
      const fringe = Math.max(Math.abs(edge + 0.02) - 0.03, y - yc, yc - fr - y);
      return Math.min(sheet, fringe);
    };
    cb.rast('hull', [[-1.9, cy - 0.4, -2.25], [1.9, cy + 0.2, 2.05]], canopy, (x, y, z, n) => {
      const edge = Math.max(Math.abs(x) - 1.78, z - 1.9, -2.12 - z);
      if (edge > -0.06) return frac((Math.abs(x) > 1.6 ? z : x) / (VS * 3)) < 0.34 ? tone(GOLD, n, 0.15) : tone(CRIM, n);
      const k = Math.floor((x + 10) / 0.24) % 3;
      const c = k === 0 ? tone(CRIM, n) : k === 1 ? tone(IVORY, n) : tone(GOLD, n, 0.05);
      return frac(z / (VS * 4)) < 0.25 ? shd(k === 0 ? CRIM : k === 1 ? IVORY : GOLD, c) : c; // the weave
    }, flOf);
    // a uraeus frieze along the front edge, the winged sun disc on the front architrave
    const urF: F[] = [];
    for (let i = -7; i <= 7; i++) {
      const c: V = [i * 0.2, y0 + 0.74, azF + 0.25];
      urF.push(Un(0.03, [capF([c[0], c[1] - 0.12, c[2]], [c[0], c[1] + 0.05, c[2] + 0.03], 0.05, 0.035), ellF([c[0], c[1] + 0.06, c[2] + 0.04], [0.065, 0.075, 0.025])]));
    }
    const wc: V = [0, y0 + 0.16, azF + 0.06];
    const wing: F = (x, y, z) => {
      const disc = Math.hypot(x, y - wc[1]) - 0.22;
      const a2 = Math.abs(x);
      const wd = Math.max(a2 - 1.25, Math.abs(y - wc[1] - 0.02 + a2 * 0.05) - (0.14 - a2 * 0.08));
      return Math.max(Math.min(disc, wd), Math.abs(z - wc[2]) - 0.07);
    };
    const front: F = (x, y, z) => Math.min(wing(x, y, z), ...urF.map((f) => f(x, y, z)));
    cb.rast('hull', [[-1.6, y0 - 0.1, azF - 0.1], [1.6, y0 + 0.9, azF + 0.4]], front, (x, y, z, n) => {
      if (wing(x, y, z) < VS * 0.7) {
        const r = Math.hypot(x, y - wc[1]);
        if (r < 0.22) return r < 0.13 ? 0xffd070 : tone(CARN, n, 0.1);
        const f = Math.floor(Math.abs(x) / (VS * 2)) % 3;
        return [tone(LAPIS, n), tone(GOLD, n, 0.15), tone(TURQ, n)][f];
      }
      return hammered(x, y, z, n, 0.06);
    }, flOf);
    // the throne
    const S = BARGE.seat;
    const legs: F[] = [];
    for (const [lx, lz] of [[0.32, 0.25], [-0.32, 0.25], [0.32, -0.3], [-0.32, -0.3]]) {
      legs.push(capF([lx, daisTop + 0.1, S[2] + lz], [lx, S[1] - 0.08, S[2] + lz], 0.055, 0.07), ellF([lx, daisTop + 0.05, S[2] + lz + 0.04], [0.07, 0.05, 0.09])); // lion legs and paws
    }
    const throne = Un(0.04, [
      ellF([0, S[1] - 0.06, S[2]], [0.42, 0.08, 0.36]),
      capF([0, S[1], S[2] - 0.34], [0, S[1] + 1.2, S[2] - 0.44], 0.28, 0.24),
      capF([0.4, S[1] + 0.05, S[2] + 0.25], [0.4, S[1] + 0.32, S[2] - 0.3], 0.06, 0.06),
      capF([-0.4, S[1] + 0.05, S[2] + 0.25], [-0.4, S[1] + 0.32, S[2] - 0.3], 0.06, 0.06),
      ...legs,
    ]);
    const cushion = ellF([0, S[1] + 0.06, S[2] + 0.02], [0.36, 0.08, 0.32]);
    cb.rast('hull', [[-0.6, daisTop, S[2] - 0.8], [0.6, S[1] + 1.5, S[2] + 0.5]], (x, y, z) => Math.min(throne(x, y, z), cushion(x, y, z)), (x, y, z, n) => {
      if (cushion(x, y, z) < VS * 0.7 && y > S[1]) return Math.abs(Math.abs(x) - 0.28) < 0.05 ? tone(GOLD, n, 0.1) : tone(CRIM, n);
      if (z < S[2] - 0.4 && Math.hypot(x, y - S[1] - 0.9) < 0.2) return Math.hypot(x, y - S[1] - 0.9) < 0.11 ? tone(CARN, n, 0.2) : tone(GOLD, n, 0.2); // sun-disc back
      if (y < daisTop + 0.12) return GOLD.sh; // paws
      return hammered(x, y, z, n, 0.08);
    }, flOf);
    cb.sock('throne_seat', 'hull', [0, S[1] + 0.12, S[2] + 0.05]);
    cb.sock('dais_front', 'hull', [0, daisTop, 1.2]);
    const yA = daisTop + 3.0;
    cb.sock('curtain_fl', 'hull', [1.4, yA, 1.5]);
    cb.sock('curtain_bl', 'hull', [1.4, yA, -1.7]);
    cb.sock('curtain_fr', 'hull', [-1.4, yA, 1.5]);
    cb.sock('curtain_br', 'hull', [-1.4, yA, -1.7]);
  }

  // ================================================================== fire bowls, pennant poles
  for (const s of [1, -1]) {
    const bz = 4.9, bx = s * 0.85, by = deckY(bz);
    const stand = Un(0.04, [capF([bx, by, bz], [bx, by + 0.72, bz], 0.07, 0.045), ellF([bx, by + 0.04, bz], [0.18, 0.06, 0.18]), ellF([bx, by + 0.86, bz], [0.32, 0.15, 0.32])]);
    const bowl: F = (x, y, z) => Math.max(stand(x, y, z), -(Math.hypot(x - bx, z - bz) - 0.24) * (y > by + 0.92 ? 1 : -1));
    cb.rast('hull', [[bx - 0.4, by - 0.05, bz - 0.4], [bx + 0.4, by + 1.05, bz + 0.4]], bowl, (x, y, z, n) => (y > by + 0.9 && n[1] > 0.4 && Math.hypot(x - bx, z - bz) < 0.26 ? FIRE : y > by + 0.8 && frac(Math.atan2(x - bx, z - bz) * 2) < 0.3 ? tone(LAPIS, n) : hammered(x, y, z, n, 0.06)), flOf);
    cb.sock(s > 0 ? 'brazier_l' : 'brazier_r', 'hull', [bx, by + 1.0, bz]);
    const pz = -4.6, px = s * 1.1, py = deckY(pz);
    const pole = Un(0.02, [capF([px, py, pz], [px, py + 4.2, pz], 0.06, 0.04), ellF([px, py + 4.26, pz], [0.09, 0.12, 0.09])]);
    cb.rast('hull', [[px - 0.15, py, pz - 0.15], [px + 0.15, py + 4.45, pz + 0.15]], pole, (_x, y, _z, n) => (frac(y / 0.5) < 0.5 ? tone(GOLD, n, 0.12) : tone(LAPIS, n)), flOf);
    cb.sock(s > 0 ? 'pennant_l' : 'pennant_r', 'hull', [px, py + 4.1, pz]);
  }

  // ================================================================== oars (6 a side), stern steering oars, flabella
  const oarZ = [-3.4, -2.05, -0.7, 0.65, 2.0, 3.35];
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      const z = oarZ[i];
      const { w, yt } = hullAt(z);
      const piv: V = [s * (w - 0.05), yt + 0.02, z];
      const name = `oar_${s > 0 ? 'l' : 'r'}${i + 1}`;
      cb.p(name, 'hull', piv);
      const out: V = [piv[0] + s * 3.0, -0.25, z - 0.35];
      const inb: V = [piv[0] - s * 0.9, piv[1] + 0.42, z + 0.1];
      const dir = nrm(sub(out, inb));
      const shaft = capF(inb, out, 0.045, 0.05);
      const blade = loft([sub(out, mul(dir, 0.95)), sub(out, mul(dir, 0.45)), add(out, mul(dir, 0.05))], (t) => 0.06 + 0.12 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)), () => 0.026, { ref: [0, 0, 1], n: 2.6, N: 12 });
      const lock = ellF(piv, [0.1, 0.08, 0.1]);
      cb.rast(name, [sub(inb, [0.4, 0.4, 0.4]).map((v, k) => Math.min(v, out[k] - 0.5)) as V, add(inb, [0.4, 0.4, 0.4]).map((v, k) => Math.max(v, out[k] + 0.5)) as V], (x, y, zz) => Math.min(shaft(x, y, zz), blade.f(x, y, zz), lock(x, y, zz)), (x, y, zz, n) => {
        if (lock(x, y, zz) < VS * 0.6) return tone(GOLD, n, 0.12);
        if (blade.f(x, y, zz) < VS * 0.7) {
          const [t, u] = blade.at(x, y, zz);
          const W = 0.06 + 0.12 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95));
          return Math.abs(u) > W - 0.05 ? tone(GOLD, n, 0.12) : Math.hypot(u, (t - 0.55) * 0.9) < 0.07 ? tone(IVORY, n) : tone(LAPIS, n);
        }
        const tt = Math.hypot(x - inb[0], y - inb[1], zz - inb[2]);
        return frac(tt / 0.6) < 0.12 ? tone(GOLD, n, 0.12) : tex(TEAK, tone(TEAK, n), frac(tt / (VS * 5)) < 0.2 ? 1 : 0);
      }, flOf);
    }
    // the stern steering oar on its post
    const z = -5.5, { w, yt } = hullAt(z);
    const piv: V = [s * (w + 0.05), yt + 0.4, z];
    const name = s > 0 ? 'rudder_l' : 'rudder_r';
    cb.p(name, 'hull', piv);
    const top: V = [piv[0] - s * 0.4, piv[1] + 1.4, z + 0.6];
    const low: V = [piv[0] + s * 0.35, -0.4, z - 2.0];
    const sh = capF(top, low, 0.07, 0.07);
    const dir = nrm(sub(low, top));
    const bl = loft([sub(low, mul(dir, 1.0)), sub(low, mul(dir, 0.4)), add(low, mul(dir, 0.1))], (t) => 0.12 + 0.22 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.9)), () => 0.035, { ref: [0, 1, -0.4], n: 2.6, N: 12 });
    cb.rast(name, [[Math.min(top[0], low[0]) - 0.5, -0.9, z - 2.6], [Math.max(top[0], low[0]) + 0.5, top[1] + 0.2, z + 0.8]], (x, y, zz) => Math.min(sh(x, y, zz), bl.f(x, y, zz)), (x, y, zz, n) => {
      if (bl.f(x, y, zz) < VS * 0.7) {
        const [, u] = bl.at(x, y, zz);
        return Math.abs(u) > 0.2 ? tone(GOLD, n, 0.12) : tone(LAPIS, n);
      }
      return frac(y / 0.4) < 0.5 ? tone(GOLD, n, 0.12) : tone(EBONY, n);
    }, flOf);
    const post = capF([s * (w - 0.1), yt - 0.1, z], [s * (w - 0.05), yt + 0.55, z], 0.08, 0.07);
    cb.rast('hull', [[s * w - 0.25, yt - 0.2, z - 0.2], [s * w + 0.25, yt + 0.7, z + 0.2]], post, (x, y, zz, n) => hammered(x, y, zz, n, 0.06), flOf);
  }
  for (const s of [1, -1]) {
    const S = BARGE.seat;
    const base: V = [s * 0.85, BARGE.daisY, S[2] - 0.75];
    const top: V = [s * 0.95, BARGE.daisY + 2.15, S[2] - 0.95];
    const pole = capF(base, top, 0.035, 0.03);
    cb.rast('hull', [sub(base, [0.1, 0, 0.1]), add(top, [0.1, 0.1, 0.1])], pole, (_x, y, _z, n) => (frac(y / 0.35) < 0.5 ? tone(GOLD, n, 0.12) : tone(EBONY, n)), flOf);
    const name = s > 0 ? 'fan_l' : 'fan_r';
    cb.p(name, 'hull', top);
    const fe: F[] = [];
    for (let f = 0; f < 11; f++) {
      const a = -Math.PI * 0.42 + (f / 10) * Math.PI * 0.84, L = 0.72;
      const tip: V = [top[0] + Math.sin(a) * L, top[1] + Math.cos(a) * L, top[2] - 0.05];
      const mid: V = [top[0] + Math.sin(a) * L * 0.55, top[1] + Math.cos(a) * L * 0.55 + 0.02, top[2] - 0.03];
      fe.push(loft([top, mid, tip], (t) => 0.03 + 0.08 * Math.sin(Math.PI * Math.min(1, t * 1.1)), () => 0.03, { ref: [Math.cos(a), -Math.sin(a), 0], n: 2.2, N: 10 }).f);
    }
    const hub = ellF(top, [0.12, 0.12, 0.08]);
    cb.rast(name, [sub(top, [0.85, 0.2, 0.2]), add(top, [0.85, 0.85, 0.2])], (x, y, z) => Math.min(hub(x, y, z), ...fe.map((f) => f(x, y, z))), (x, y, z, n) => {
      if (hub(x, y, z) < VS * 0.7) return tone(GOLD, n, 0.15);
      const d = Math.hypot(x - top[0], y - top[1]);
      if (d > 0.62) return tone(GOLD, n, 0.12); // gilded tips
      return frac(d / (VS * 3)) < 0.3 ? shd(FEATHER, tone(FEATHER, n)) : tone(FEATHER, n); // barbs
    }, flOf);
  }

  // ------------------------------------------------------------------ deck sockets
  cb.sock('prow_deck', 'hull', [0, deckY(3.6), 3.6]);
  cb.sock('deck_fl', 'hull', [0.75, deckY(2.4), 2.4]);
  cb.sock('deck_fr', 'hull', [-0.75, deckY(2.4), 2.4]);
  cb.sock('deck_bl', 'hull', [0.7, deckY(-2.8), -2.8]);
  cb.sock('deck_br', 'hull', [-0.7, deckY(-2.8), -2.8]);
  return cb.build({ kind: 'cleo_barge', length: 15.6, beam: 3.6, height: 6, radius: 2, deckY: BARGE.deckY, oarZ });
}

let CACHE: RigSpec | null = null;
/** Cleopatra's golden royal barge */
export function cleoBargeRig(): RigSpec {
  return (CACHE ??= build());
}
void clamp;
void lerp;
