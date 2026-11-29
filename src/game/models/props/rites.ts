// The trail rites (run/RiteEvents): the sets, the things on offer and the creatures of the new
// roadside events. Everything is sculpted in metres on the realistic kit (enemies/real/sculpt + rk):
// tapered, worn, hand-shaped forms; inlaid and painted surfaces carry the pixel-art texture.
//
// Egyptian rites
//   rite_jar_imsety / _hapy / _duamutef / _qebehsenuef   the four canopic jars (painted calcite,
//                     sculpted head lids with inlaid modelled eyes): liver, lungs, stomach, intestines
//   rite_canopic_chest   the gilded canopic shrine: sledge, battered walls with winged goddesses in
//                     relief, a torus roll, a cavetto cornice and a frieze of rearing cobras
//   rite_embalm_bed      a lion bed (two lion heads, four lion legs, a woven cord top) with a wrapped body
//   rite_brazier         a bronze tripod on lion paws with a bowl of glowing coals
//   rite_offering_table  a stone hotep table with loaves, figs, a jug and lotus
//   rite_coffin          an upright anthropoid coffin: gold face, nemes, collar, Nut's wings, glyph columns
//   rite_adze / rite_feather          the meteor-iron adze of the Opening of the Mouth, Maat's ostrich feather
//   rite_scroll_red / _blue / _gold   Book of the Dead rolls with their seals and amulets
//   rite_scribe_table / rite_scroll_jar / rite_awning_poles / rite_awning_cloth   the spell vendor's stall
//   rite_reeds / rite_barley / rite_barley_sheaf / rite_lotus / rite_sickle        the Field of Reeds
//   rite_apophis (rig)   the chaos serpent breaching the sand: coil, seg1..seg7, head, jaw
//   rite_sun_disc / rite_cat_knife    Ra's disc, the Great Cat's knife
// Greek rites (the Ptolemaic road)
//   rite_greek_sphinx (rig)  a painted-marble archaic sphinx: body, head, wing_l/r, tail1..2
//   rite_column          a weathered Ionic column stump with volutes, her perch
//   rite_hat_pile        the hats of the riders who answered wrong
//   rite_skiff / rite_obol / rite_lantern_post / rite_pole        Charon's ferry
//   rite_pithos / rite_hope / rite_wax_seal / rite_sherds          Pandora's jar
//   rite_boulder         Sisyphus' stone (one face polished by ten thousand years of hands)
//   rite_cypress / rite_garden_wall / rite_shield / rite_gem       Medusa's garden
//   rite_gorgon_hair (rig)   seven living serpents on a crown (crown, sN_1..sN_3)
//   rite_siren (rig) / rite_siren_rock / rite_wreck / rite_wax / rite_lyre   the sirens of the river
//   rite_crag / rite_eagle (rig) / rite_fennel                      Prometheus
//   rite_teller_table / rite_candle   the fortune teller's draped table
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, Sc, type M3, mix, mulRGB, hash3, noise, tonal, cloth, metal, woodTex, wrapsM, VoxelModel, VF } from '../enemies/real/sculpt';
import { ell, cap, tube, paint, cut, lumpy, rope, loopPts, mammalEye, realFinish, surface, fur, hollow } from '../enemies/real/rk';
import type { CSpec, ColorFn } from '../../../engine/voxel/VoxelModel';

const GOLD = 0xe2b24a, GOLD_D = 0xa8781e, LAPIS = 0x2c4a9a, TURQ = 0x3aa8a0, CARN = 0xb8402a, LINEN = 0xeee2c8, INK = 0x1a120c;
const BRONZE = 0xb4803c, IRON = 0x4c4c56, MARBLE = 0xece4d6, CLAY = 0xb8653a, WOOD = 0x7a5230, WOOD_D = 0x4a2e18;
const EMIT = VF.SOLID | VF.EMISSIVE;

export interface Stat {
  model: VoxelModel;
  voxelSize: number;
}
const SC = new Map<string, Stat>();
/** a memoised static model (pivot bottom), finished with soft sky light, dark undersides and crevices */
function stat(name: string, vs: number, draw: (s: Sc) => void, fin = 0.8): Stat {
  const hit = SC.get(name);
  if (hit) return hit;
  const m = new VoxelModel(name);
  draw(new Sc(m, vs));
  if (fin > 0) shade(m, fin);
  const r = { model: m, voxelSize: vs };
  SC.set(name, r);
  return r;
}
function shade(m: VoxelModel, k: number) {
  surface(m, (x, y, z, c, up, down) => {
    let f = 1;
    if (up) f *= 1 + 0.05 * k;
    if (down) f *= 1 - 0.12 * k;
    let n = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (m.has(x + dx, y + dy, z + dz)) n++;
    if (n > 20) f *= 1 - (n - 20) * 0.012 * k;
    return f === 1 ? null : mulRGB(c, f);
  });
}
const RC = new Map<string, RigSpec>();
function rmemo(key: string, make: () => RigSpec) {
  let r = RC.get(key);
  if (!r) RC.set(key, (r = make()));
  return r;
}
const add3 = (a: M3, b: M3): M3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const lerp3 = (a: M3, b: M3, t: number): M3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const res = (c: CSpec, i: number, j: number, k: number) => (typeof c === 'number' ? c : c(i, j, k));

/** a turned form: rings following r(t) up the y axis (t 0 bottom .. 1 top); `wall` hollows it */
function lathe(s: Sc, y0: number, h: number, r: (t: number) => number, col: CSpec, o: { wall?: number; c?: [number, number]; fl?: number; sx?: number } = {}) {
  const vs = s.vs, cx = o.c?.[0] ?? 0, cz = o.c?.[1] ?? 0, sx = o.sx ?? 1;
  for (let j = s.i(y0); j <= s.i(y0 + h); j++) {
    const t = ((j + 0.5) * vs - y0) / h;
    if (t < 0 || t > 1) continue;
    const rr = r(t), ri = o.wall ? rr - o.wall : -1;
    const R = Math.ceil((rr * Math.max(1, sx)) / vs) + 1;
    for (let i = s.i(cx) - R; i <= s.i(cx) + R; i++)
      for (let k = s.i(cz) - R; k <= s.i(cz) + R; k++) {
        const d = Math.hypot(((i + 0.5) * vs - cx) / sx, (k + 0.5) * vs - cz);
        if (d > rr || d < ri) continue;
        const c = res(col, i, j, k);
        if (c !== null) s.m.set(i, j, k, c, o.fl);
      }
  }
}
/** a turned form along the x axis (rolls, stalks lying down) */
function latheX(s: Sc, x0: number, len: number, r: (t: number) => number, col: CSpec, c: [number, number] = [0, 0]) {
  const vs = s.vs;
  for (let i = s.i(x0); i <= s.i(x0 + len); i++) {
    const t = ((i + 0.5) * vs - x0) / len;
    if (t < 0 || t > 1) continue;
    const rr = r(t), R = Math.ceil(rr / vs) + 1;
    for (let j = s.i(c[0]) - R; j <= s.i(c[0]) + R; j++)
      for (let k = s.i(c[1]) - R; k <= s.i(c[1]) + R; k++) {
        if (Math.hypot((j + 0.5) * vs - c[0], (k + 0.5) * vs - c[1]) > rr) continue;
        const cc = res(col, i, j, k);
        if (cc !== null) s.m.set(i, j, k, cc);
      }
  }
}
/** a box with chamfered vertical edges, in metres (x0..x1, y0..y1, z0..z1) */
function slab(s: Sc, a: M3, b: M3, col: CSpec, ch = 0) {
  const vs = s.vs;
  for (let i = s.i(a[0]); i < s.i(b[0]); i++)
    for (let j = s.i(a[1]); j < s.i(b[1]); j++)
      for (let k = s.i(a[2]); k < s.i(b[2]); k++) {
        if (ch > 0) {
          const x = (i + 0.5) * vs, z = (k + 0.5) * vs;
          const dx = Math.min(x - a[0], b[0] - x), dz = Math.min(z - a[2], b[2] - z);
          if (dx + dz < ch) continue;
        }
        const c = res(col, i, j, k);
        if (c !== null) s.m.set(i, j, k, c);
      }
}

// ------------------------------------------------------------------ surfaces
/** banded Egyptian alabaster (calcite): creamy, translucent-looking, wavy veins */
function calcite(seed: number): ColorFn {
  return (i, j, k) => {
    const w = Math.sin(j * 0.42 + noise.n3(i * 0.07 + seed, j * 0.05, k * 0.07) * 5);
    return mulRGB(mix(0xf4ead4, 0xe2cfaa, w * 0.5 + 0.5), 0.985 + hash3(i, j + seed, k) * 0.03);
  };
}
/** weathered stone: broad tone patches, fine grit, a few darker pits */
function stone(base: number, seed = 0): ColorFn {
  const t = tonal(base, mulRGB(base, 1.1), mulRGB(base, 0.82), 0.14, seed);
  return (i, j, k) => (hash3(i * 3 + seed, j, k) > 0.985 ? mulRGB(base, 0.62) : t(i, j, k) as number);
}
/** marble with soft grey veins */
function marble(seed = 0): ColorFn {
  return (i, j, k) => {
    const v = Math.abs(noise.n3(i * 0.05 + seed, j * 0.05, k * 0.05) + noise.n3(i * 0.13, j * 0.11 + seed, k * 0.13) * 0.4);
    return mulRGB(v < 0.05 ? 0xb8b4ae : MARBLE, 0.98 + hash3(i, j, k + seed) * 0.03);
  };
}
/** fired clay with a slip and wear */
function clay(base: number, seed = 0): ColorFn {
  return tonal(base, mulRGB(base, 1.12), mulRGB(base, 0.8), 0.12, seed);
}
/** a few hieroglyph-like marks (3x3 cell bitmaps) for inscribed columns */
const GLYPHS = [0b010111010, 0b111101111, 0b100110111, 0b011010110, 0b111010010, 0b101101111, 0b001011111, 0b110011110, 0b010010111, 0b111100100];
function glyphAt(u: number, v: number, seed: number) {
  const cu = Math.floor(u / 4), cv = Math.floor(v / 4), lu = ((u % 4) + 4) % 4, lv = ((v % 4) + 4) % 4;
  if (lu === 3 || lv === 3) return false;
  const g = GLYPHS[Math.floor(hash3(cu, cv, seed) * GLYPHS.length)];
  return ((g >> (lv * 3 + lu)) & 1) === 1;
}

// ====================================================================== the canopic jars
export type SonOfHorus = 'imsety' | 'hapy' | 'duamutef' | 'qebehsenuef';
/** inlaid eye: white calcite almond, an obsidian pupil, a kohl rim (modelled, raised from the face) */
function inlaidEye(s: Sc, c: M3, r: number, side: 1 | -1, yaw = 0.35) {
  ell(s, c, [r * 1.25, r * 0.7, r * 0.6], 0xf6f0e0, { rot: [0, side * yaw, 0] });
  ell(s, add3(c, [side * r * 0.1, 0, r * 0.35]), [r * 0.5, r * 0.5, r * 0.45], 0x0c0a0e);
  cap(s, add3(c, [-side * r * 1.2, r * 0.45, r * 0.1]), add3(c, [side * r * 1.9, r * 0.5, -r * 0.2]), r * 0.22, r * 0.18, INK);
}
export function canopicJar(god: SonOfHorus): Stat {
  return stat('rite_jar_' + god, 1 / 96, (s) => {
    const calc = calcite(god.length * 3);
    lathe(s, 0, 0.3, (t) => 0.07 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) * 0.042 - (t > 0.88 ? (t - 0.88) * 0.3 : 0), calc);
    lathe(s, 0, 0.02, () => 0.08, calc);
    lathe(s, 0.286, 0.022, (t) => 0.086 - t * 0.006, mulRGB(0xe8dcc0, 0.95));
    // the inscription: a column of blue-inlaid glyphs between two ruled lines on the front
    paint(s, (x, y, z) => y > 0.05 && y < 0.262 && z > 0.02 && Math.abs(x) < 0.036, (i, j) => {
      const u = i + 4, v = j;
      if (Math.abs(i + 0.5) > 3.1 && Math.abs(i + 0.5) < 3.9) return LAPIS;
      return glyphAt(u, v, god.length) ? LAPIS : null;
    });
    // the lid: a stepped ring, then the god's head
    lathe(s, 0.306, 0.02, (t) => 0.082 - t * 0.012, calc);
    const hc: M3 = [0, 0.38, 0.004];
    if (god === 'imsety') {
      // a man: a lapis-and-gold striped tripartite wig, a calm face, a plaited divine beard
      const skin = tonal(0xc88a5a, 0xdca070, 0x9a6640, 0.2, 2);
      ell(s, hc, [0.058, 0.07, 0.062], skin);
      ell(s, add3(hc, [0, -0.035, 0.03]), [0.042, 0.04, 0.04], skin);
      cap(s, add3(hc, [0, 0.0, 0.058]), add3(hc, [0, -0.024, 0.07]), 0.007, 0.011, skin);
      ell(s, add3(hc, [0, -0.048, 0.058]), [0.016, 0.005, 0.008], 0x9a4a3a);
      const wig: CSpec = (_i, j) => (j % 4 < 2 ? LAPIS : GOLD);
      ell(s, add3(hc, [0, 0.02, -0.012]), [0.072, 0.07, 0.07], wig, { keep: (_x, ly, lz) => lz < 0.35 || ly > 0.62 });
      for (const sx of [1, -1]) tube(s, [add3(hc, [sx * 0.058, 0.01, 0.025]), add3(hc, [sx * 0.064, -0.06, 0.04]), add3(hc, [sx * 0.06, -0.09, 0.045])], (t) => 0.022 - t * 0.004, wig);
      tube(s, [add3(hc, [0, -0.06, 0.05]), add3(hc, [0, -0.085, 0.056]), add3(hc, [0.004, -0.1, 0.064])], (t) => 0.009 - t * 0.002, (_i, j) => (j % 2 ? 0x2a1a10 : 0x4a3020));
      for (const sx of [1, -1]) inlaidEye(s, add3(hc, [sx * 0.022, 0.002, 0.056]), 0.0085, sx as 1 | -1);
    } else if (god === 'hapy') {
      // a baboon: a heavy brow, a long dog-like muzzle, a mane of fur over the shoulders
      const furC = fur(0x7a7a66, 0x9a9a84, 0x4a4a3e, s.vs, 4, 'y');
      ell(s, add3(hc, [0, 0.002, -0.01]), [0.064, 0.064, 0.06], furC);
      ell(s, add3(hc, [0, -0.03, -0.02]), [0.082, 0.05, 0.07], furC); // the mane
      const face = tonal(0x6a5e5a, 0x8a7a72, 0x4a3e3a, 0.2, 5);
      ell(s, add3(hc, [0, -0.012, 0.05]), [0.036, 0.034, 0.03], face);
      cap(s, add3(hc, [0, -0.018, 0.06]), add3(hc, [0, -0.034, 0.104]), 0.026, 0.02, face);
      ell(s, add3(hc, [0, -0.03, 0.108]), [0.018, 0.012, 0.008], 0x2a2020);
      cap(s, add3(hc, [-0.03, 0.02, 0.06]), add3(hc, [0.03, 0.02, 0.06]), 0.008, 0.008, face); // the brow ridge
      for (const sx of [1, -1]) {
        inlaidEye(s, add3(hc, [sx * 0.017, 0.006, 0.07]), 0.0068, sx as 1 | -1, 0.2);
        ell(s, add3(hc, [sx * 0.054, 0.016, 0.0]), [0.01, 0.014, 0.008], face);
      }
    } else if (god === 'duamutef') {
      // a jackal: black, a long snout, tall pointed ears lined with gold
      const blk = tonal(0x24202a, 0x34303c, 0x16141a, 0.2, 7);
      ell(s, hc, [0.05, 0.056, 0.054], blk);
      cap(s, add3(hc, [0, -0.01, 0.03]), add3(hc, [0, -0.026, 0.11]), 0.03, 0.014, blk);
      ell(s, add3(hc, [0, -0.026, 0.114]), [0.01, 0.009, 0.008], 0x0c0a0c);
      for (const sx of [1, -1]) {
        const e0 = add3(hc, [sx * 0.028, 0.03, -0.005]);
        tube(s, [e0, add3(e0, [sx * 0.008, 0.05, -0.002]), add3(e0, [sx * 0.012, 0.085, -0.008])], (t) => 0.02 - t * 0.017, blk);
        ell(s, add3(e0, [sx * 0.008, 0.04, 0.008]), [0.008, 0.03, 0.004], metal(GOLD, 1));
        inlaidEye(s, add3(hc, [sx * 0.02, 0.008, 0.044]), 0.0072, sx as 1 | -1, 0.5);
      }
      const wig: CSpec = (_i, j) => (j % 4 < 2 ? LAPIS : GOLD);
      for (const sx of [1, -1]) tube(s, [add3(hc, [sx * 0.044, -0.01, -0.01]), add3(hc, [sx * 0.05, -0.06, 0.01]), add3(hc, [sx * 0.046, -0.085, 0.018])], (t) => 0.018 - t * 0.004, wig);
    } else {
      // a falcon: a round head, a short hooked beak, the dark "tear" marks under the eyes
      const fea: CSpec = (i, j, k) => (hash3(i, j, k) > 0.5 ? 0x8a6038 : 0x7a5230);
      ell(s, hc, [0.054, 0.058, 0.058], fea);
      ell(s, add3(hc, [0, -0.02, 0.04]), [0.04, 0.036, 0.03], 0xe8dcc0);
      tube(s, [add3(hc, [0, 0.0, 0.05]), add3(hc, [0, -0.012, 0.078]), add3(hc, [0, -0.03, 0.084])], (t) => 0.016 - t * 0.012, 0x3a3a40);
      for (const sx of [1, -1]) {
        inlaidEye(s, add3(hc, [sx * 0.026, 0.008, 0.042]), 0.0085, sx as 1 | -1, 0.6);
        cap(s, add3(hc, [sx * 0.03, -0.004, 0.046]), add3(hc, [sx * 0.032, -0.04, 0.04]), 0.005, 0.004, 0x2a1a10);
      }
      const wig: CSpec = (_i, j) => (j % 4 < 2 ? LAPIS : GOLD);
      ell(s, add3(hc, [0, -0.01, -0.03]), [0.064, 0.06, 0.05], wig, { keep: (_x, ly, lz) => lz < 0.1 && ly < 0.55 });
    }
    cut(s, (x, y, z) => y > 0.294 && y < 0.304 && Math.hypot(x, z) > 0.078); // the lid seam
  });
}

// ====================================================================== the canopic shrine
export function canopicChest(): Stat {
  return stat('rite_canopic_chest', 1 / 48, (s) => {
    const vs = s.vs;
    const gold = metal(GOLD, 3);
    // the sledge: two runners curling up at the front
    for (const sx of [1, -1]) tube(s, [[sx * 0.26, 0.03, -0.38], [sx * 0.26, 0.03, 0.3], [sx * 0.26, 0.07, 0.4], [sx * 0.26, 0.12, 0.42]], () => 0.035, woodTex(WOOD, 'z', 3));
    for (const z of [-0.25, 0.2]) cap(s, [-0.3, 0.07, z], [0.3, 0.07, z], 0.025, 0.025, woodTex(WOOD_D, 'x', 1));
    // the walls lean in a little (the batter of a shrine), gold with recessed panels
    for (let j = s.i(0.09); j < s.i(0.64); j++) {
      const y = (j + 0.5) * vs, hw = 0.3 - (y - 0.09) * 0.07;
      for (let i = s.i(-hw); i < s.i(hw); i++)
        for (let k = s.i(-hw); k < s.i(hw); k++) {
          const x = (i + 0.5) * vs, z = (k + 0.5) * vs;
          if (Math.abs(x) + Math.abs(z) > hw * 1.92) continue; // chamfered corners
          const onX = Math.abs(Math.abs(x) - hw) < vs * 1.1, onZ = Math.abs(Math.abs(z) - hw) < vs * 1.1;
          let c = gold(i, j, k) as number;
          if (onX || onZ) {
            // a frame, and in each panel a goddess spreading her winged arms
            const u = onZ ? x : z, v = y - 0.36;
            const frame = Math.abs(u) > hw - 0.05 || y < 0.13 || y > 0.6;
            const wing = !frame && Math.abs(v - Math.abs(u) * 0.35 + 0.02) < 0.05 && Math.abs(u) < hw - 0.07 && v > -0.2;
            const body = !frame && Math.abs(u) < 0.03 && v > -0.2 && v < 0.12;
            const headG = !frame && Math.hypot(u, v - 0.16) < 0.035;
            if (frame) c = mulRGB(c, 1.06);
            else if (wing) c = (Math.floor((Math.abs(u) + v) / 0.025) % 3 === 0 ? LAPIS : Math.floor(Math.abs(u) / 0.03) % 2 ? TURQ : CARN);
            else if (body || headG) c = mulRGB(GOLD, 1.12);
            else c = mulRGB(GOLD_D, 1.05);
          }
          s.m.set(i, j, k, c);
        }
    }
    // the torus roll and the cavetto cornice (flaring out, painted with palm-leaf stripes)
    for (let j = s.i(0.64); j < s.i(0.78); j++) {
      const y = (j + 0.5) * vs, t = (y - 0.64) / 0.14;
      const hw = 0.262 + (t < 0.2 ? 0.012 : Math.pow((t - 0.2) / 0.8, 1.6) * 0.07);
      for (let i = s.i(-hw); i < s.i(hw); i++)
        for (let k = s.i(-hw); k < s.i(hw); k++) {
          const x = (i + 0.5) * vs, z = (k + 0.5) * vs;
          if (Math.abs(x) + Math.abs(z) > hw * 1.92) continue;
          const u = Math.abs(x) > Math.abs(z) ? z : x;
          const leaf = Math.floor((u + 1) / 0.035) % 3;
          s.m.set(i, j, k, t < 0.2 ? (Math.floor(y / 0.01) % 2 ? GOLD : GOLD_D) : leaf === 0 ? LAPIS : leaf === 1 ? GOLD : CARN);
        }
    }
    slab(s, [-0.33, 0.78, -0.33], [0.33, 0.81, 0.33], gold, 0.04);
    // the frieze of rearing cobras along the cornice top
    for (const [ax, az, dx, dz] of [[0, 0.3, 1, 0], [0, -0.3, 1, 0], [0.3, 0, 0, 1], [-0.3, 0, 0, 1]] as [number, number, number, number][])
      for (let n = -5; n <= 5; n++) {
        const p: M3 = [ax + dx * n * 0.055, 0.81, az + dz * n * 0.055];
        cap(s, p, add3(p, [0, 0.05, 0]), 0.014, 0.01, gold);
        ell(s, add3(p, [0, 0.06, 0]), [0.016, 0.016, 0.012], (i, j) => (j % 2 ? GOLD : CARN));
        ell(s, add3(p, [0, 0.0, 0]), [0.02, 0.008, 0.02], GOLD_D);
      }
  });
}

// ====================================================================== the embalming bed
/** a lion head looking out (for bed ends and furniture), centre c, facing +x */
function lionHead(s: Sc, c: M3, r: number, col: CSpec, mane: CSpec) {
  ell(s, add3(c, [-r * 0.2, 0, 0]), [r * 1.1, r * 1.15, r * 1.2], mane);
  ell(s, c, [r * 0.85, r * 0.8, r * 0.75], col);
  cap(s, add3(c, [r * 0.3, -r * 0.15, 0]), add3(c, [r * 1.0, -r * 0.3, 0]), r * 0.5, r * 0.38, col);
  ell(s, add3(c, [r * 1.05, -r * 0.2, 0]), [r * 0.16, r * 0.14, r * 0.22], 0x2a1a10);
  for (const sz of [1, -1]) {
    ell(s, add3(c, [r * 0.65, r * 0.25, sz * r * 0.32]), [r * 0.16, r * 0.12, r * 0.1], 0xf0e0b0);
    ell(s, add3(c, [r * 0.74, r * 0.25, sz * r * 0.32]), [r * 0.08, r * 0.08, r * 0.08], 0x0c0a0e);
    ell(s, add3(c, [-r * 0.1, r * 0.85, sz * r * 0.6]), [r * 0.2, r * 0.22, r * 0.12], col);
  }
}
export function embalmBed(): Stat {
  return stat('rite_embalm_bed', 1 / 48, (s) => {
    const wd = woodTex(0x9a6a38, 'x', 4), gilt = metal(GOLD, 2);
    const L = 0.95, Hb = 0.52;
    for (const sz of [1, -1]) {
      cap(s, [-L, Hb, sz * 0.27], [L * 0.9, Hb, sz * 0.27], 0.035, 0.035, wd);
      // the lion's body runs along each rail: head up at the head end, tail curled at the foot
      lionHead(s, [L + 0.02, Hb + 0.2, sz * 0.27], 0.085, gilt, (i, j, k) => (hash3(i, j, k) > 0.6 ? GOLD_D : mulRGB(GOLD, 0.92)));
      cap(s, [L * 0.9, Hb, sz * 0.27], [L + 0.01, Hb + 0.14, sz * 0.27], 0.04, 0.045, gilt);
      tube(s, [[-L, Hb, sz * 0.27], [-L - 0.08, Hb + 0.06, sz * 0.27], [-L - 0.06, Hb + 0.18, sz * 0.27], [-L + 0.02, Hb + 0.2, sz * 0.27]], (t) => 0.018 - t * 0.008, gilt);
      // lion legs with paws
      for (const x of [-L + 0.08, L - 0.1]) {
        tube(s, [[x, Hb - 0.02, sz * 0.27], [x + 0.03, Hb * 0.55, sz * 0.27], [x, 0.08, sz * 0.27]], (t) => 0.05 - t * 0.022, gilt);
        ell(s, [x + 0.04, 0.04, sz * 0.27], [0.07, 0.045, 0.05], gilt);
        for (let tt = -1; tt <= 1; tt++) ell(s, [x + 0.1, 0.025, sz * 0.27 + tt * 0.025], [0.02, 0.02, 0.014], GOLD_D);
      }
    }
    for (let x = -L + 0.1; x < L - 0.05; x += 0.3) cap(s, [x, Hb - 0.02, -0.26], [x, Hb - 0.02, 0.26], 0.018, 0.018, wd);
    // the woven cord bed
    slab(s, [-L + 0.02, Hb, -0.25], [L - 0.05, Hb + 0.025, 0.25], (i, _j, k) => ((i + k) % 4 < 2 ? 0xc8a870 : 0x9a7a48));
    // the body, wrapped in linen, a pad under the head
    const wrap = wrapsM(0xe8dcc0, 0x8a7a5a, 5, 0.6, 3, 0x9a7a4a);
    const y0 = Hb + 0.03;
    for (let n = 0; n <= 20; n++) {
      const t = n / 20, x = -0.72 + t * 1.46;
      const w = 0.08 + Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.75) * 0.1 - (t > 0.82 ? (t - 0.82) * 0.9 : 0) + (t > 0.86 ? 0.04 : 0);
      ell(s, [x, y0 + w * 0.55, 0], [0.05, w * 0.6, w], wrap);
    }
    ell(s, [0.76, y0 + 0.08, 0], [0.11, 0.09, 0.09], wrap); // the head
    ell(s, [-0.74, y0 + 0.1, 0], [0.05, 0.1, 0.085], wrap); // the feet
    ell(s, [0.8, y0 + 0.02, 0], [0.14, 0.03, 0.14], cloth(LINEN, 0xc8bca0, 4, 'z', 1));
    // a loose end of linen hanging over the side
    tube(s, [[0.1, y0 + 0.08, 0.17], [0.12, y0 - 0.02, 0.29], [0.1, Hb - 0.2, 0.31], [0.14, Hb - 0.34, 0.3]], () => 0.016, cloth(LINEN, 0xc8bca0, 3, 'x', 2));
  });
}

// ====================================================================== brazier and offering table
export function brazier(): Stat {
  return stat('rite_brazier', 1 / 48, (s) => {
    const br = tonal(BRONZE, 0xd09a50, 0x6a4a22, 0.22, 2);
    const pat = (i: number, j: number, k: number) => (noise.n3(i * 0.2, j * 0.2, k * 0.2) > 0.42 ? 0x4a8a6a : br(i, j, k)); // verdigris
    for (let n = 0; n < 3; n++) {
      const a = (n / 3) * Math.PI * 2 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
      tube(s, [[sa * 0.12, 0.72, ca * 0.12], [sa * 0.24, 0.45, ca * 0.24], [sa * 0.2, 0.15, ca * 0.2], [sa * 0.27, 0.05, ca * 0.27]], (t) => 0.024 - t * 0.008, pat);
      ell(s, [sa * 0.29, 0.035, ca * 0.29], [0.045, 0.035, 0.045], pat);
      for (let tt = -1; tt <= 1; tt++) ell(s, [sa * 0.33 + ca * tt * 0.02, 0.02, ca * 0.33 - sa * tt * 0.02], [0.014, 0.014, 0.014], 0x4a3a20);
    }
    lathe(s, 0.36, 0.04, () => 0.12, pat);
    lathe(s, 0.66, 0.2, (t) => 0.1 + t * 0.12, pat, { wall: 0.03 });
    lathe(s, 0.66, 0.03, () => 0.1, pat);
    lathe(s, 0.85, 0.02, () => 0.235, metal(BRONZE, 2), { wall: 0.03 });
    // the coals: lumps, some glowing
    for (let n = 0; n < 14; n++) {
      const a = n * 2.4, r = 0.05 + hash3(n, 1, 2) * 0.12;
      const glow = hash3(n, 3, 4) > 0.45;
      ell(s, [Math.sin(a) * r, 0.81 + hash3(n, 5, 6) * 0.03, Math.cos(a) * r], [0.04, 0.03, 0.04], glow ? (i, j, k) => (hash3(i, j, k) > 0.5 ? 0xff8a2a : 0xd04a18) : 0x2a2220, { fl: glow ? EMIT : undefined });
    }
  });
}
export function offeringTable(): Stat {
  return stat('rite_offering_table', 1 / 48, (s) => {
    const st = stone(0xc8b48e, 5);
    lathe(s, 0, 0.55, (t) => 0.11 - Math.sin(t * Math.PI) * 0.02 + (t < 0.08 ? 0.05 : 0), st);
    slab(s, [-0.36, 0.55, -0.26], [0.36, 0.63, 0.26], st, 0.03);
    // the hotep sign carved on its front: a loaf on a mat, and the spout for libations
    paint(s, (x, y, z) => z > 0.24 && y > 0.565 && y < 0.62 && Math.abs(x) < 0.18 && (Math.abs(x) < 0.03 || y < 0.575), 0x8a7a5a);
    cap(s, [0, 0.58, 0.26], [0, 0.57, 0.33], 0.025, 0.02, st);
    // the offerings: conical loaves, a round loaf, figs, a beer jug, lotus laid across
    for (const [x, z, h] of [[-0.22, -0.1, 0.18], [-0.13, -0.12, 0.22], [-0.17, 0.02, 0.15]] as M3[]) cap(s, [x, 0.64, z], [x, 0.64 + h, z], 0.045, 0.012, tonal(0xc8904a, 0xe0aa60, 0x8a5a2a, 0.3, x * 10));
    ell(s, [0.0, 0.68, 0.05], [0.08, 0.04, 0.08], (i, j, k) => (j > 0 && (i + k) % 5 === 0 ? 0x8a5a2a : 0xc8904a));
    for (let n = 0; n < 5; n++) ell(s, [0.14 + hash3(n, 1, 1) * 0.08, 0.655, -0.1 + n * 0.035], [0.022, 0.02, 0.022], mix(0x5a2a4a, 0x7a3a5a, hash3(n, 2, 2)));
    lathe(s, 0.63, 0.24, (t) => 0.05 + Math.sin(t * Math.PI * 0.9) * 0.04 - (t > 0.8 ? 0.03 : 0), clay(CLAY, 2), { c: [0.25, 0.1] });
    for (let n = 0; n < 3; n++) {
      const z = 0.1 + n * 0.05;
      tube(s, [[-0.3, 0.64, z], [-0.1, 0.65, z + 0.03], [0.1, 0.655, z + 0.01]], () => 0.006, 0x3a7a3a);
      for (let p = 0; p < 6; p++) ell(s, [-0.32 + Math.sin(p) * 0.02, 0.66, z + Math.cos(p * 1.7) * 0.025], [0.02, 0.012, 0.01], p % 2 ? 0x6a8ad8 : 0xe8f0ff, { rot: [0, p, 0.4] });
    }
  });
}

// ====================================================================== the Opening of the Mouth
export function coffin(): Stat {
  return stat('rite_coffin', 1 / 48, (s) => {
    const vs = s.vs, H = 1.86;
    // the base it stands on, then the body: an anthropoid section that swells at the shoulders
    slab(s, [-0.3, 0, -0.22], [0.3, 0.08, 0.28], woodTex(WOOD_D, 'x', 2), 0.04);
    const half = (t: number) => (t < 0.08 ? 0.13 : t < 0.7 ? 0.13 + (t - 0.08) * 0.26 : t < 0.78 ? 0.29 - (t - 0.7) * 1.2 : 0.2 - Math.max(0, t - 0.95) * 1.2);
    for (let j = s.i(0.08); j < s.i(0.08 + H); j++) {
      const y = (j + 0.5) * vs, t = (y - 0.08) / H;
      const hx = half(t), hz = hx * 0.72 + (t < 0.08 ? 0.04 : 0);
      for (let i = s.i(-hx); i <= s.i(hx); i++)
        for (let k = s.i(-hz); k <= s.i(hz); k++) {
          const x = (i + 0.5) * vs, z = (k + 0.5) * vs;
          const e = (x / hx) ** 2 + (z / hz) ** 2;
          if (e > 1) continue;
          const front = z > 0;
          let c: number;
          if (t > 0.78) {
            // the face and the striped nemes
            const face = front && Math.abs(x) < 0.11 && t < 0.93 && z > hz * 0.45;
            c = face ? mulRGB(GOLD, 1.05) : (j % 4 < 2 ? LAPIS : GOLD);
          } else if (t > 0.64) {
            // the broad collar
            const band = Math.floor(((1 - (z > 0 ? 1 : 0)) + (t - 0.64) / 0.14) * 6);
            c = front ? [GOLD, LAPIS, CARN, TURQ, GOLD, LAPIS][band % 6] : GOLD_D;
          } else if (t > 0.42) {
            // Nut's wings across the body
            const f = Math.floor((Math.abs(x) + (0.64 - t) * 0.6) / 0.03);
            c = front ? (f % 3 === 0 ? LAPIS : f % 3 === 1 ? TURQ : CARN) : GOLD_D;
            if (front && Math.abs(x) < 0.025) c = GOLD;
          } else {
            // the leg panel: a column of glyphs down the middle, bands across
            c = front && Math.abs(x) < 0.05 ? (glyphAt(i + 4, j, 11) ? INK : 0xe8d090) : (j % 9 === 0 ? LAPIS : GOLD);
          }
          if (e > 0.82) c = mulRGB(c, 0.92);
          s.m.set(i, j, k, c);
        }
    }
    // the face: nose, lips, inlaid eyes and brows, the false beard
    const fy = 0.08 + H * 0.86, fz = 0.2 * 0.72;
    cap(s, [0, fy + 0.02, fz], [0, fy - 0.03, fz + 0.03], 0.012, 0.018, metal(GOLD, 1));
    ell(s, [0, fy - 0.06, fz + 0.004], [0.03, 0.009, 0.01], 0xb87a40);
    for (const sx of [1, -1]) {
      inlaidEye(s, [sx * 0.042, fy + 0.025, fz - 0.002], 0.016, sx as 1 | -1, 0.3);
      cap(s, [sx * 0.02, fy + 0.055, fz], [sx * 0.075, fy + 0.05, fz - 0.015], 0.008, 0.006, LAPIS);
    }
    tube(s, [[0, fy - 0.08, fz - 0.01], [0, fy - 0.15, fz + 0.01], [0.002, fy - 0.19, fz + 0.03]], (t) => 0.02 - t * 0.006, (_i, j) => (j % 2 ? LAPIS : GOLD));
    // crossed arms holding the crook and flail
    for (const sx of [1, -1]) {
      cap(s, [sx * 0.2, 0.08 + H * 0.6, 0.12], [-sx * 0.06, 0.08 + H * 0.56, 0.2], 0.04, 0.035, metal(GOLD, 2));
      ell(s, [-sx * 0.07, 0.08 + H * 0.56, 0.21], [0.035, 0.03, 0.025], metal(GOLD, 2));
      tube(s, [[-sx * 0.07, 0.08 + H * 0.5, 0.22], [sx * 0.05, 0.08 + H * 0.66, 0.23], [sx * 0.11, 0.08 + H * 0.72, 0.22], [sx * 0.15, 0.08 + H * 0.7, 0.2]], () => 0.012, (_i, j) => (j % 3 ? GOLD : LAPIS));
    }
  });
}
export function adze(): Stat {
  return stat('rite_adze', 1 / 96, (s) => {
    // a curved wooden handle, a blade of black meteor iron lashed to its foot
    tube(s, [[0, 0.02, -0.1], [0, 0.1, -0.06], [0, 0.26, -0.02], [0, 0.36, 0.02]], (t) => 0.014 + t * 0.006, woodTex(0x8a5a30, 'y', 2));
    ell(s, [0, 0.37, 0.025], [0.02, 0.018, 0.02], 0x6a4020);
    const ir: CSpec = (i, j, k) => (hash3(i, j, k) > 0.93 ? 0xc8d0e0 : mix(0x2a2a34, 0x4a4a5a, noise.n3(i * 0.3, j * 0.3, k * 0.3) * 0.5 + 0.5));
    for (let n = 0; n <= 8; n++) {
      const t = n / 8;
      ell(s, [0, 0.05 - t * 0.03, -0.1 + t * 0.14], [0.026 - t * 0.008, 0.009, 0.02], ir, { rot: [0.25, 0, 0] });
    }
    for (let n = 0; n < 5; n++) rope(s, loopPts([0, 0.035 + n * 0.012, -0.085], 0.024, 0.018, 'xz', 10, 0.05, n), 0.0045, [0xc8a870, 0x8a6a40], { closed: true });
    // a ram's-head finial at the top of the handle
    ell(s, [0, 0.39, 0.03], [0.022, 0.024, 0.03], metal(GOLD, 1));
    for (const sx of [1, -1]) tube(s, [[sx * 0.018, 0.4, 0.02], [sx * 0.032, 0.38, 0.0], [sx * 0.03, 0.36, 0.02]], () => 0.006, GOLD_D);
  });
}
export function feather(): Stat {
  return stat('rite_feather', 1 / 96, (s) => {
    // Maat's ostrich feather: a bending rachis and soft barbs that droop at the tip
    const pts: M3[] = [];
    for (let n = 0; n <= 10; n++) {
      const t = n / 10;
      pts.push([Math.sin(t * 1.4) * 0.06, t * 0.42, -Math.pow(t, 2) * 0.05]);
    }
    tube(s, pts, (t) => 0.005 - t * 0.003, 0xf0e8d8);
    for (let n = 1; n < pts.length; n++) {
      const p = pts[n], t = n / 10;
      for (const sx of [1, -1])
        for (let b = 0; b < 4; b++) {
          const len = (0.03 + Math.sin(t * Math.PI) * 0.045) * (1 - b * 0.12);
          const y = p[1] - b * 0.01;
          tube(s, [[p[0], y, p[2]], [p[0] + sx * len * 0.6, y - len * 0.25, p[2] + 0.003], [p[0] + sx * len, y - len * 0.6 - t * 0.02, p[2] - 0.004]], () => 0.004, (i, j) => (j % 7 === 0 ? 0xd8d0c0 : t > 0.85 ? 0xb8b0a8 : 0xfaf6ee));
        }
    }
    lathe(s, -0.002, 0.03, () => 0.008, metal(GOLD, 0)); // a gold cap on the quill
  }, 0.5);
}

// ====================================================================== the Book of the Dead stall
export type ScrollKind = 'red' | 'blue' | 'gold';
export function scroll(kind: ScrollKind): Stat {
  return stat('rite_scroll_' + kind, 1 / 96, (s) => {
    const pap = (i: number, j: number, k: number) => mulRGB(mix(0xe8d4a0, 0xd4bc84, hash3(i, j, k) * 0.6), ((i + j) % 6 === 0 ? 0.96 : 1));
    latheX(s, -0.15, 0.3, (t) => 0.034 + (t < 0.03 || t > 0.97 ? 0.004 : 0) + Math.sin(t * 40) * 0.001, pap, [0.04, 0]);
    // a length unrolled in front, curling up at its end, inked in black and red columns
    for (let n = 0; n <= 16; n++) {
      const t = n / 16, z = 0.035 + t * 0.2, y = 0.006 + Math.pow(Math.max(0, t - 0.75) / 0.25, 2) * 0.05;
      slab(s, [-0.13, y, z], [0.13, y + 0.008, z + 0.016], (i, _j, k) => (Math.abs(i % 6) < 4 && glyphAt(i + 30, k, 9) ? (Math.abs(i % 12) < 6 && kind === 'red' ? 0x9a2a1a : INK) : pap(i, 0, k)));
    }
    // the cord and the clay seal, and the amulet that comes with the spell
    const sealC = kind === 'red' ? 0xa8281e : kind === 'blue' ? LAPIS : GOLD;
    for (const x of [-0.07, 0.07]) rope(s, loopPts([x, 0.04, 0], 0.036, 0.036, 'xy', 12, 0.03, x > 0 ? 1 : 2).map((p) => [x, p[1], p[0] - x] as M3), 0.004, [0x8a6a40, 0x6a4a28], { closed: true });
    ell(s, [0, 0.078, 0.004], [0.024, 0.012, 0.022], tonal(sealC, mulRGB(sealC, 1.2), mulRGB(sealC, 0.8), 0.4, 2));
    const am: M3 = [0.02, 0.006, 0.2];
    if (kind === 'red') {
      // the heart scarab: green stone, its back carved
      ell(s, add3(am, [0, 0.016, 0]), [0.03, 0.016, 0.04], (i, j, k) => (k % 5 === 0 && j > 0 ? 0x1e4a34 : 0x2f6a4a));
      ell(s, add3(am, [0, 0.014, 0.04]), [0.016, 0.01, 0.012], 0x2f6a4a);
    } else if (kind === 'blue') {
      // a little faience shabti: a mummiform figure with a hoe
      cap(s, add3(am, [0, 0.0, 0]), add3(am, [0, 0.0, 0.08]), 0.018, 0.016, tonal(0x3a8aa0, 0x5aa8c0, 0x2a6a80, 0.3, 1));
      ell(s, add3(am, [0, 0.004, 0.09]), [0.016, 0.014, 0.016], 0x3a8aa0);
      for (let j = 0; j < 3; j++) paint(s, (x, y, z) => Math.abs(z - am[2] - 0.02 - j * 0.02) < 0.004 && y > 0.008 && Math.abs(x - am[0]) < 0.02, INK);
    } else {
      // a sun disc between two horns, gold
      ell(s, add3(am, [0, 0.014, 0.02]), [0.03, 0.01, 0.03], metal(GOLD, 2));
      for (const sx of [1, -1]) tube(s, [add3(am, [sx * 0.03, 0.012, 0.0]), add3(am, [sx * 0.045, 0.012, 0.04]), add3(am, [sx * 0.03, 0.012, 0.07])], () => 0.006, GOLD_D);
    }
  }, 0.5);
}
export function scribeTable(): Stat {
  return stat('rite_scribe_table', 1 / 48, (s) => {
    const wd = woodTex(0x8a5a30, 'x', 6);
    slab(s, [-0.55, 0.32, -0.28], [0.55, 0.36, 0.28], wd, 0.03);
    for (const sx of [1, -1]) for (const sz of [1, -1]) tube(s, [[sx * 0.48, 0.33, sz * 0.22], [sx * 0.52, 0.16, sz * 0.25], [sx * 0.54, 0.0, sz * 0.27]], (t) => 0.028 - t * 0.008, wd);
    // an unrolled papyrus, the scribe's palette with its two ink cakes and reed pens, a water pot, rolls
    slab(s, [-0.3, 0.36, -0.12], [0.18, 0.372, 0.14], (i, _j, k) => (glyphAt(i + 50, k, 3) && Math.abs(i % 10) < 7 ? INK : mix(0xe8d4a0, 0xd4bc84, hash3(i, 1, k))));
    latheX(s, 0.17, 0.05, () => 0.03, 0xd8c08a, [0.39, 0.01]);
    slab(s, [0.24, 0.36, -0.2], [0.46, 0.38, -0.14], woodTex(0x5a3a1e, 'x', 2));
    ell(s, [0.29, 0.383, -0.17], [0.014, 0.006, 0.014], 0x9a1a10);
    ell(s, [0.33, 0.383, -0.17], [0.014, 0.006, 0.014], 0x14100c);
    for (let n = 0; n < 3; n++) cap(s, [0.36, 0.385, -0.185 + n * 0.012], [0.47, 0.39, -0.18 + n * 0.012], 0.004, 0.003, 0xc8a860);
    lathe(s, 0.36, 0.1, (t) => 0.045 + Math.sin(t * Math.PI) * 0.03 - (t > 0.85 ? 0.02 : 0), clay(CLAY, 4), { c: [0.42, 0.14] });
    for (let n = 0; n < 4; n++) latheX(s, -0.52 + n * 0.02, 0.22, () => 0.03, (i, j, k) => mix(0xe8d4a0, 0xc8ac74, hash3(i, j, k)), [0.39 + (n % 2) * 0.05, -0.2 + n * 0.03]);
    // a reed mat under it all, frayed at the ends
    slab(s, [-0.75, 0, -0.5], [0.75, 0.018, 0.5], (i, _j, k) => ((i + Math.floor(k / 2)) % 4 < 2 ? 0xc8a868 : 0xa88848));
    for (let n = -16; n <= 16; n++) if (hash3(n, 3, 3) > 0.4) cap(s, [n * 0.045, 0.008, 0.5], [n * 0.045 + 0.01, 0.006, 0.54 + hash3(n, 1, 1) * 0.03], 0.006, 0.004, 0xb89858);
  });
}
export function scrollJar(): Stat {
  return stat('rite_scroll_jar', 1 / 48, (s) => {
    lathe(s, 0, 0.6, (t) => 0.06 + Math.sin(Math.min(1, t * 1.1) * Math.PI) * 0.14 - (t > 0.85 ? 0.04 : 0), clay(0xa86a42, 7), { wall: 0.04 });
    lathe(s, 0, 0.06, () => 0.08, clay(0x8a5232, 1));
    for (const sx of [1, -1]) tube(s, [[sx * 0.1, 0.5, 0], [sx * 0.2, 0.52, 0], [sx * 0.2, 0.4, 0], [sx * 0.17, 0.34, 0]], () => 0.018, clay(0xa86a42, 2));
    paint(s, (_x, y) => Math.abs(y - 0.34) < 0.012 || Math.abs(y - 0.4) < 0.006, 0x3a2418);
    for (let n = 0; n < 6; n++) {
      const a = n * 1.1, r = 0.04;
      cap(s, [Math.sin(a) * r, 0.35, Math.cos(a) * r], [Math.sin(a) * (r + 0.03), 0.72 + hash3(n, 1, 1) * 0.06, Math.cos(a) * (r + 0.03)], 0.026, 0.026, (i, j, k) => (j % 9 === 0 ? 0x8a6a40 : mix(0xe8d4a0, 0xc8ac74, hash3(i, j, k))));
    }
  });
}
export function awningPoles(): Stat {
  return stat('rite_awning_poles', 1 / 48, (s) => {
    for (const sx of [1, -1])
      for (const sz of [1, -1]) {
        const x = sx * 0.9, z = sz * 0.65;
        tube(s, [[x, 0, z], [x + sx * 0.01, 0.9, z + Math.sin(sx + sz) * 0.02], [x - sx * 0.01, 1.85, z]], (t) => 0.03 - t * 0.008, woodTex(0x7a5a38, 'y', sx + sz * 3));
        ell(s, [x, 1.86, z], [0.035, 0.03, 0.035], 0x5a3a1e);
        rope(s, [[x, 1.84, z], [x + sx * 0.25, 1.0, z + sz * 0.25], [x + sx * 0.4, 0.02, z + sz * 0.4]], 0.006, [0xc8a870, 0x8a6a40]);
        ell(s, [x + sx * 0.4, 0.02, z + sz * 0.4], [0.04, 0.03, 0.04], stone(0x9a8a72, 1));
      }
  });
}
export function awningCloth(): Stat {
  return stat('rite_awning_cloth', 1 / 48, (s) => {
    // a linen sheet sagging between the poles, its edges hemmed with red tassels
    const lin = cloth(0xeadcc0, 0xc0b090, 6, 'x', 3);
    for (let i = s.i(-0.98); i <= s.i(0.98); i++)
      for (let k = s.i(-0.72); k <= s.i(0.72); k++) {
        const x = (i + 0.5) * s.vs, z = (k + 0.5) * s.vs;
        const sag = (1 - (x / 0.98) ** 2) * (1 - (z / 0.72) ** 2) * 0.16;
        const y = 1.86 - sag;
        s.m.set(i, s.i(y), k, res(lin, i, 0, k) as number);
        s.m.set(i, s.i(y) + 1, k, res(lin, i, 1, k) as number);
      }
    for (let x = -0.9; x <= 0.9; x += 0.12)
      for (const sz of [1, -1]) {
        cap(s, [x, 1.84, sz * 0.72], [x, 1.76, sz * 0.74], 0.008, 0.012, CARN);
      }
    paint(s, (x, _y, z) => Math.abs(Math.abs(z) - 0.62) < 0.03 || Math.abs(Math.abs(x) - 0.86) < 0.03, (i, j, k) => ((i + k) % 3 === 0 ? LAPIS : 0xb8281e));
  }, 0.4);
}

// ====================================================================== the Field of Reeds
/** a papyrus clump: triangular stems, leaf sheaths at the foot, starburst umbels */
export function reeds(v = 0): Stat {
  return stat('rite_reeds' + (v ? v : ''), 1 / 48, (s) => {
    ell(s, [0, 0.0, 0], [0.32, 0.08, 0.32], (i, j, k) => mix(0x4a3a24, 0x6a5232, hash3(i, j, k)));
    lumpy(s.m, 3, 1, v + 2, 0.25);
    const n = 16;
    for (let q = 0; q < n; q++) {
      const a = q * 2.399 + v, r = 0.05 + hash3(q, v, 1) * 0.22;
      const b: M3 = [Math.sin(a) * r, 0.04, Math.cos(a) * r];
      const h = 1.2 + hash3(q, v, 2) * 1.0, lean = 0.12 + hash3(q, v, 3) * 0.25;
      const top: M3 = [b[0] + Math.sin(a) * lean, h, b[2] + Math.cos(a) * lean];
      const mid = lerp3(b, top, 0.5);
      mid[0] += Math.sin(a) * lean * 0.15;
      tube(s, [b, mid, top], (t) => 0.016 - t * 0.008, (_i, j) => (j < 6 ? 0x6a7a3a : mix(0x4a8a3a, 0x6aa848, hash3(q, j >> 3, 1))));
      cap(s, b, add3(b, [0, 0.18, 0]), 0.028, 0.016, 0x9a8a4a); // the brown sheath
      // the umbel: a burst of fine rays drooping outward, tipped paler
      for (let u = 0; u < 14; u++) {
        const ua = u * 0.449 + q, ur = 0.12 + hash3(q, u, 5) * 0.08;
        const tip: M3 = add3(top, [Math.sin(ua) * ur, -0.02 - hash3(u, q, 6) * 0.08, Math.cos(ua) * ur]);
        tube(s, [top, add3(lerp3(top, tip, 0.5), [0, 0.04, 0]), tip], () => 0.006, (_i, j) => (j % 3 === 0 ? 0xa8c870 : 0x7aa848));
      }
      ell(s, top, [0.02, 0.018, 0.02], 0x8a7a3a);
    }
  }, 0.5);
}
export function barley(v = 0): Stat {
  return stat('rite_barley' + (v ? v : ''), 1 / 48, (s) => {
    ell(s, [0, 0, 0], [0.3, 0.05, 0.3], (i, j, k) => mix(0x5a4426, 0x7a5a32, hash3(i, j, k)));
    for (let q = 0; q < 26; q++) {
      const a = q * 2.399 + v, r = hash3(q, v, 1) * 0.26;
      const b: M3 = [Math.sin(a) * r, 0.03, Math.cos(a) * r];
      const h = 0.75 + hash3(q, v, 2) * 0.35, bend = 0.06 + hash3(q, v, 3) * 0.1;
      const top: M3 = [b[0] + Math.sin(a + 1) * bend, h, b[2] + Math.cos(a + 1) * bend];
      tube(s, [b, lerp3(b, top, 0.6), top], () => 0.008, (_i, j) => (j > 26 ? 0xd8b85a : 0xb8a04a));
      // the ear: grains in two rows and long awns
      for (let g = 0; g < 6; g++) {
        const p = add3(top, [0, g * 0.018, 0]);
        for (const sx of [1, -1]) {
          ell(s, add3(p, [sx * 0.008, 0, 0]), [0.008, 0.012, 0.007], g % 2 ? 0xe8c868 : 0xd8b050);
          cap(s, add3(p, [sx * 0.01, 0.01, 0]), add3(p, [sx * 0.03, 0.1, 0.01]), 0.003, 0.002, 0xe8d088);
        }
      }
      // a leaf or two along the stalk
      if (q % 2 === 0) tube(s, [lerp3(b, top, 0.3), add3(lerp3(b, top, 0.4), [Math.sin(a) * 0.08, 0.02, Math.cos(a) * 0.08]), add3(lerp3(b, top, 0.3), [Math.sin(a) * 0.15, -0.08, Math.cos(a) * 0.15])], () => 0.006, 0x8aa040);
    }
  }, 0.5);
}
export function barleySheaf(): Stat {
  return stat('rite_barley_sheaf', 1 / 96, (s) => {
    for (let q = 0; q < 30; q++) {
      const a = q * 2.399, r = Math.sqrt(q / 30) * 0.035;
      const b: M3 = [Math.sin(a) * r, 0.0, Math.cos(a) * r];
      const top: M3 = [Math.sin(a) * r * 3.2, 0.34 + hash3(q, 1, 1) * 0.04, Math.cos(a) * r * 3.2];
      tube(s, [b, [b[0], 0.16, b[2]], top], () => 0.004, 0xc8a850);
      for (let g = 0; g < 5; g++) for (const sx of [1, -1]) ell(s, add3(top, [sx * 0.005 * Math.cos(a), g * 0.011, -sx * 0.005 * Math.sin(a)]), [0.005, 0.008, 0.005], g % 2 ? 0xe8c868 : 0xd8b050);
      cap(s, top, add3(top, [Math.sin(a) * 0.03, 0.08, Math.cos(a) * 0.03]), 0.0025, 0.002, 0xf0d890);
    }
    rope(s, loopPts([0, 0.15, 0], 0.044, 0.044, 'xz', 14, 0.03, 1), 0.007, [0x9a7a40, 0x6a5228], { closed: true, knot: true });
  }, 0.4);
}
export function lotus(): Stat {
  return stat('rite_lotus', 1 / 96, (s) => {
    // the pad: a cupped round leaf with its notch, veined
    for (let i = s.i(-0.2); i <= s.i(0.2); i++)
      for (let k = s.i(-0.2); k <= s.i(0.2); k++) {
        const x = (i + 0.5) * s.vs, z = (k + 0.5) * s.vs, d = Math.hypot(x, z);
        if (d > 0.2 || (z > 0 && Math.abs(x) < z * 0.25)) continue;
        const vein = Math.abs(Math.sin(Math.atan2(x, z) * 9)) < 0.12;
        s.m.set(i, s.i(0.01 + d * d * 0.8), k, vein ? 0x5a9a4a : mix(0x3a7a3a, 0x2a5a2a, hash3(i, 1, k) * 0.5));
      }
    // the blue lotus bloom: two rings of pointed petals, white at the base, a gold heart
    const c: M3 = [0.02, 0.05, -0.02];
    for (let ring = 0; ring < 2; ring++)
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2 + ring * 0.4, len = 0.1 - ring * 0.02, tilt = 0.6 - ring * 0.35;
        const dir: M3 = [Math.sin(a) * Math.cos(tilt), Math.sin(tilt) + 0.3, Math.cos(a) * Math.cos(tilt)];
        for (let n = 0; n <= 6; n++) {
          const t = n / 6;
          ell(s, add3(c, [dir[0] * len * t, dir[1] * len * t, dir[2] * len * t]), [0.016 * Math.sin((t * 0.85 + 0.15) * Math.PI) + 0.004, 0.006, 0.016 * Math.sin((t * 0.85 + 0.15) * Math.PI) + 0.004], t < 0.3 ? 0xf0f4ff : t > 0.8 ? 0x4a6ad0 : 0x7a9ae8, { rot: [tilt, a, 0] });
        }
      }
    ell(s, add3(c, [0, 0.02, 0]), [0.022, 0.016, 0.022], 0xe8c040);
    for (let p = 0; p < 10; p++) cap(s, add3(c, [0, 0.02, 0]), add3(c, [Math.sin(p) * 0.02, 0.05, Math.cos(p) * 0.02]), 0.003, 0.003, 0xf0d060);
  }, 0.4);
}
export function sickle(): Stat {
  return stat('rite_sickle', 1 / 96, (s) => {
    cap(s, [0, -0.08, 0], [0, 0.06, 0], 0.014, 0.012, woodTex(0x8a5a30, 'y', 1));
    const pts: M3[] = [];
    for (let n = 0; n <= 8; n++) {
      const a = (n / 8) * 2.2;
      pts.push([0, 0.06 + Math.sin(a) * 0.12, Math.cos(a) * 0.12 - 0.12]);
    }
    tube(s, pts, (t) => 0.014 - t * 0.008, woodTex(0x9a6a38, 'z', 2));
    for (let n = 1; n < 8; n++) ell(s, add3(pts[n], [0, -0.01, 0.006]), [0.006, 0.01, 0.008], 0xd8d0c0); // flint teeth
  }, 0.4);
}

// ====================================================================== Apophis
export const APOPHIS_VS = 1 / 24;
export const APOPHIS_SEGS = 7;
/** the serpent of chaos: arches of coil breaching the sand, a rigged neck seg1..seg7 rising to the head */
export function apophisRig(): RigSpec {
  return rmemo('apophis', () => {
    const vs = APOPHIS_VS;
    const rb = new RBm('rite_apophis', vs);
    const scales: CSpec = (i, j, k) => {
      const u = Math.floor((i + j * 0.5) / 2), w = Math.floor((k - j * 0.5) / 2);
      const sheen = noise.n3(i * 0.05, j * 0.05, k * 0.05);
      const base = mix(0x2a1a3a, 0x4a2a5a, sheen * 0.5 + 0.5);
      const c = sheen > 0.35 ? mix(base, 0x2a6a6a, 0.35) : base;
      return (u + w) % 2 === 0 ? mulRGB(c, 1.08) : c;
    };
    const belly = (i: number, j: number) => (j % 3 === 0 ? 0x9a8a6a : 0xc8b890);
    const coil = rb.pm('coil', undefined, [0, 0, 0]);
    // three arches of the body behind, rising out of the sand and diving back in
    for (const [x0, z0, span, hgt, r] of [[-2.4, -1.6, 1.6, 0.9, 0.42], [1.9, -2.3, 1.4, 0.8, 0.38], [0.2, -3.4, 1.8, 1.1, 0.46]] as [number, number, number, number, number][]) {
      const pts: M3[] = [];
      for (let n = 0; n <= 10; n++) {
        const t = n / 10;
        pts.push([x0 + (t - 0.5) * span * 2, -0.3 + Math.sin(t * Math.PI) * (hgt + 0.3), z0 + Math.sin(t * 5) * 0.2]);
      }
      tube(coil, pts, () => r, scales);
    }
    // the base of the neck coming out of the ground in a crater of thrown sand
    const pts: M3[] = [];
    for (let n = 0; n <= 8; n++) {
      const t = n / 8;
      pts.push([Math.sin(t * 2.2) * 0.6, -0.3 + t * 0.9, -0.8 + t * 0.8]);
    }
    tube(coil, pts, (t) => 0.55 - t * 0.04, scales);
    for (let n = 0; n < 18; n++) {
      const a = (n / 18) * Math.PI * 2, r = 0.8 + hash3(n, 1, 1) * 0.3;
      ell(coil, [Math.sin(a) * r, 0.02, Math.cos(a) * r * 0.8 - 0.1], [0.3, 0.12, 0.24], (i, j, k) => mix(0xd8b884, 0xc09a68, hash3(i, j, k)));
    }
    lumpy(coil.m, 3, 1, 5, 0.35);
    let base: M3 = pts[pts.length - 1];
    let parent = 'coil';
    const L = 0.5;
    for (let s = 1; s <= APOPHIS_SEGS; s++) {
      const sc = rb.pm('seg' + s, parent, base);
      const top: M3 = [base[0] * 0.75, base[1] + L * (1 - s * 0.05), base[2] + 0.1 + s * 0.02];
      const r0 = 0.5 - s * 0.035, r1 = 0.5 - (s + 1) * 0.035;
      cap(sc, base, top, r0, r1, scales);
      paint(sc, (_x, _y, z) => z > top[2] + r1 * 0.5, belly);
      // a row of dorsal spines
      cap(sc, add3(lerp3(base, top, 0.5), [0, 0, -r0 * 0.9]), add3(lerp3(base, top, 0.5), [0, 0.12, -r0 * 1.45]), 0.06, 0.01, 0x1a0e22);
      base = top;
      parent = 'seg' + s;
    }
    const hc: M3 = [base[0], base[1] + 0.26, base[2] + 0.3];
    const hd = rb.pm('head', parent, base);
    ell(hd, hc, [0.36, 0.24, 0.5], scales);
    ell(hd, add3(hc, [0, 0.08, -0.18]), [0.34, 0.2, 0.3], scales);
    for (const sx of [1, -1]) {
      // a heavy horned brow, the pits, nostrils
      ell(hd, add3(hc, [sx * 0.2, 0.18, 0.1]), [0.13, 0.06, 0.2], 0x1a0e22, { rot: [0.15, sx * 0.25, 0] });
      tube(hd, [add3(hc, [sx * 0.24, 0.22, -0.05]), add3(hc, [sx * 0.34, 0.36, -0.25]), add3(hc, [sx * 0.32, 0.5, -0.45])], (t) => 0.08 - t * 0.07, (i, j) => (j % 3 === 0 ? 0x3a2a2a : 0x5a4a3a));
      ell(hd, add3(hc, [sx * 0.08, 0.06, 0.48]), [0.035, 0.025, 0.02], 0x0a0608);
    }
    mammalEye(rb, 'eye_l', 'head', add3(hc, [0.22, 0.12, 0.22]), 0.075, [0.7, 0.1, 0.7], { iris: 0xe83a1a, pupil: 0x100404 });
    const jw = rb.pm('jaw', 'head', add3(hc, [0, -0.12, -0.2]));
    ell(jw, add3(hc, [0, -0.16, 0.14]), [0.3, 0.09, 0.42], scales);
    paint(jw, (_x, y) => y < hc[1] - 0.2, belly);
    ell(jw, add3(hc, [0, -0.1, 0.2]), [0.24, 0.03, 0.34], 0x6a1a2a); // the mouth's lining
    for (const sx of [1, -1]) {
      cap(hd, add3(hc, [sx * 0.18, -0.06, 0.36]), add3(hc, [sx * 0.17, -0.3, 0.38]), 0.035, 0.006, 0xf0e8d0); // fangs
      for (let n = 0; n < 4; n++) cap(jw, add3(hc, [sx * (0.2 - n * 0.02), -0.1, 0.25 - n * 0.09]), add3(hc, [sx * (0.2 - n * 0.02), -0.02, 0.25 - n * 0.09]), 0.016, 0.004, 0xe8e0c8);
    }
    rb.mirrorLR();
    for (const n of ['eye_l', 'eye_r']) {
      const m = rb.sc(n).m;
      const todo: [number, number, number, number][] = [];
      m.forEach((x, y, z, c) => todo.push([x, y, z, c]));
      for (const [x, y, z, c] of todo) if (c === 0xe83a1a || ((c >> 16) & 255) > 150) m.set(x, y, z, c, EMIT);
    }
    for (const p of rb.parts) if (p.model.count > 4000) hollow(p.model, 3);
    realFinish(rb, 0.7, true);
    return rb.build({ height: 4.4, radius: 1.2, segs: APOPHIS_SEGS, segLen: L, eye: hc, talk: 'jaw' });
  });
}
export function sunDisc(): Stat {
  return stat('rite_sun_disc', 1 / 96, (s) => {
    // a gold disc, gently domed, with incised rays and a rearing cobra coiled round its foot
    for (let i = s.i(-0.17); i <= s.i(0.17); i++)
      for (let j = s.i(0.05); j <= s.i(0.39); j++) {
        const x = (i + 0.5) * s.vs, y = (j + 0.5) * s.vs - 0.22, d = Math.hypot(x, y);
        if (d > 0.17) continue;
        const dome = Math.sqrt(Math.max(0, 1 - (d / 0.17) ** 2)) * 0.03;
        const ray = Math.abs(Math.sin(Math.atan2(x, y) * 8)) < 0.15 && d > 0.05 && d < 0.15;
        for (let k = s.i(-0.012); k <= s.i(0.012 + dome); k++) s.m.set(i, j, k, ray ? GOLD_D : d > 0.155 ? mulRGB(GOLD, 1.1) : GOLD);
      }
    tube(s, [[0.1, 0.03, 0.03], [0, 0.0, 0.06], [-0.1, 0.03, 0.03], [-0.04, 0.06, 0.05], [0, 0.14, 0.06]], () => 0.016, (i, j) => (j % 3 ? GOLD : CARN));
    ell(s, [0, 0.16, 0.06], [0.03, 0.03, 0.014], (i, j) => (j % 2 ? GOLD : CARN));
    lathe(s, 0, 0.04, (t) => 0.08 - t * 0.02, metal(GOLD_D, 1));
  }, 0.4);
}
export function catKnife(): Stat {
  return stat('rite_cat_knife', 1 / 96, (s) => {
    // the knife of the Great Cat of Ra: a curved bronze blade, a bound grip, a cat's-head pommel
    const br = tonal(BRONZE, 0xe0aa60, 0x7a5228, 0.3, 4);
    for (let n = 0; n <= 14; n++) {
      const t = n / 14;
      ell(s, [0, 0.12 + t * 0.26, Math.sin(t * 2.4) * 0.03], [0.006, 0.012, 0.03 - t * 0.022], br, { rot: [0.3, 0, 0] });
    }
    paint(s, (_x, y, z) => y > 0.14 && z > 0.02 + Math.sin(((y - 0.12) / 0.26) * 2.4) * 0.03, 0xf0d0a0);
    cap(s, [0, 0.12, 0], [0, 0.03, 0], 0.016, 0.016, (i, j) => (j % 2 ? 0x3a2418 : 0x5a3a20));
    ell(s, [0, 0.12, 0], [0.04, 0.01, 0.022], metal(GOLD, 2));
    ell(s, [0, 0.0, 0], [0.026, 0.028, 0.026], metal(GOLD, 1));
    for (const sx of [1, -1]) cap(s, [sx * 0.012, 0.02, 0], [sx * 0.018, 0.045, 0], 0.008, 0.002, GOLD_D);
  }, 0.4);
}

// ====================================================================== the Greek sphinx
export const SPHINX_VS = 1 / 40;
/** an archaic marble sphinx come alive: seated lion haunches, sickle wings, a woman's head with beaded hair */
export function greekSphinxRig(): RigSpec {
  return rmemo('gsphinx', () => {
    const vs = SPHINX_VS;
    const rb = new RBm('rite_greek_sphinx', vs);
    const mb = marble(3);
    const body = rb.pm('body', undefined, [0, 0, 0]);
    // haunches on the ground, chest up, forelegs straight down (the Naxian pose)
    ell(body, [0, 0.36, -0.36], [0.3, 0.34, 0.42], mb);
    ell(body, [0, 0.78, 0.06], [0.27, 0.42, 0.28], mb);
    ell(body, [0, 1.02, 0.12], [0.22, 0.26, 0.22], mb);
    for (const sx of [1, -1]) {
      ell(body, [sx * 0.24, 0.3, -0.42], [0.12, 0.28, 0.34], mb); // the folded hind leg
      ell(body, [sx * 0.22, 0.06, -0.12], [0.09, 0.06, 0.16], mb);
      cap(body, [sx * 0.15, 0.62, 0.22], [sx * 0.16, 0.08, 0.3], 0.085, 0.06, mb); // foreleg
      ell(body, [sx * 0.16, 0.05, 0.36], [0.08, 0.05, 0.11], mb);
      for (let t = -1; t <= 1; t++) ell(body, [sx * 0.16 + t * 0.035, 0.03, 0.46], [0.022, 0.025, 0.03], mulRGB(MARBLE, 0.92));
    }
    // painted remains: a red band across the chest, blue scale feathers at the shoulders
    paint(body, (x, y, z) => y > 0.9 && y < 1.2 && z > 0.18, (i, j, k) => ((i + j * 2 + k) % 5 === 0 ? 0x9a3a2a : (j + k) % 4 === 0 ? 0x2a4a8a : null));
    // the tail: two segments, an S over the haunch
    const t1 = rb.pm('tail1', 'body', [0, 0.3, -0.76]);
    tube(t1, [[0, 0.3, -0.76], [0.1, 0.34, -0.95], [0.18, 0.55, -1.0]], (t) => 0.04 - t * 0.012, mb);
    const t2 = rb.pm('tail2', 'tail1', [0.18, 0.55, -1.0]);
    tube(t2, [[0.18, 0.55, -1.0], [0.2, 0.75, -0.92], [0.12, 0.88, -0.86]], (t) => 0.028 - t * 0.01, mb);
    ell(t2, [0.12, 0.9, -0.85], [0.045, 0.06, 0.045], (i, j, k) => (hash3(i, j, k) > 0.5 ? 0x9a3a2a : mulRGB(MARBLE, 0.9)));
    // the wing: a sickle sweeping up and curling forward, rows of feathers painted blue and red
    const wing = rb.pm('wing_l', 'body', [0.2, 1.05, -0.05]);
    for (let row = 0; row < 4; row++)
      for (let n = 0; n <= 16; n++) {
        const t = n / 16, a = t * 1.9;
        const p: M3 = [0.22 + Math.sin(a) * 0.05 + row * 0.015, 1.0 + Math.sin(a) * (0.62 - row * 0.1) + t * 0.3, -0.12 - Math.cos(a) * (0.4 - row * 0.08) + t * 0.42];
        const col = row === 0 ? mulRGB(MARBLE, 0.97) : row === 1 ? (n % 2 ? 0x2a4a8a : 0x9a3a2a) : row === 2 ? 0x3a5a9a : 0x8a3a2a;
        ell(wing, p, [0.028, 0.06, 0.05], col, { rot: [0.4 - t * 1.2, 0, 0] });
      }
    // the head: an archaic face with almond eyes and the smile, beaded tresses down the back, a polos crown
    const hc: M3 = [0, 1.47, 0.16];
    const hd = rb.pm('head', 'body', [0, 1.26, 0.12]);
    cap(hd, [0, 1.22, 0.1], [0, 1.38, 0.14], 0.09, 0.08, mb);
    ell(hd, hc, [0.11, 0.135, 0.12], mb);
    ell(hd, add3(hc, [0, -0.06, 0.05]), [0.085, 0.08, 0.08], mb);
    cap(hd, add3(hc, [0, 0.02, 0.11]), add3(hc, [0, -0.045, 0.135]), 0.014, 0.022, mb);
    ell(hd, add3(hc, [0, -0.085, 0.112]), [0.032, 0.009, 0.012], 0xa84a3a);
    for (const sx of [1, -1]) {
      cap(hd, add3(hc, [sx * 0.012, -0.08, 0.12]), add3(hc, [sx * 0.04, -0.07, 0.11]), 0.006, 0.005, 0xa84a3a); // the archaic smile
      ell(hd, add3(hc, [sx * 0.06, -0.04, 0.09]), [0.03, 0.026, 0.024], mb);
      cap(hd, add3(hc, [sx * 0.02, 0.04, 0.12]), add3(hc, [sx * 0.08, 0.035, 0.09]), 0.006, 0.005, 0x4a3a3a); // brows
    }
    const hair: CSpec = (i, j) => ((i + j) % 3 === 0 ? 0x6a2a1e : 0x8a3a24);
    ell(hd, add3(hc, [0, 0.04, -0.03]), [0.125, 0.12, 0.125], hair, { keep: (_x, ly, lz) => lz < 0.3 || ly > 0.55 });
    for (let n = -4; n <= 4; n++) for (let b = 0; b < 6; b++) ell(hd, add3(hc, [n * 0.026, -0.04 - b * 0.045, -0.1 + Math.abs(n) * 0.006]), [0.016, 0.022, 0.016], hair);
    for (let n = -5; n <= 5; n++) ell(hd, add3(hc, [n * 0.02, 0.1, 0.1 - Math.abs(n) * 0.008]), [0.012, 0.012, 0.012], hair); // the fringe of curls
    lathe(hd, hc[1] + 0.12, 0.08, (t) => 0.1 + t * 0.02, (i, j) => (j % 3 === 0 ? 0x2a4a8a : mulRGB(MARBLE, 0.96)), { c: [0, hc[2] - 0.02] });
    mammalEye(rb, 'eye_l', 'head', add3(hc, [0.042, 0.012, 0.105]), 0.016, [0.25, 0, 1], { iris: 0x4a6a8a, lid: 0x4a3a3a });
    rb.mirrorLR();
    realFinish(rb, 0.6, true);
    return rb.build({ height: 1.75, radius: 0.5, eye: hc });
  });
}
export function column(): Stat {
  return stat('rite_column', 1 / 32, (s) => {
    const mb = marble(9);
    lathe(s, 0, 0.16, (t) => 0.46 - t * 0.06, stone(0xd8d0c0, 2));
    lathe(s, 0.16, 0.08, (t) => 0.36 + Math.sin(t * Math.PI) * 0.04, mb);
    // the fluted shaft with entasis, chipped and weathered
    for (let j = s.i(0.24); j < s.i(1.3); j++) {
      const y = (j + 0.5) * s.vs, t = (y - 0.24) / 1.06, R = 0.32 - t * 0.03 + Math.sin(t * Math.PI) * 0.012;
      for (let i = s.i(-R) - 1; i <= s.i(R) + 1; i++)
        for (let k = s.i(-R) - 1; k <= s.i(R) + 1; k++) {
          const x = (i + 0.5) * s.vs, z = (k + 0.5) * s.vs, a = Math.atan2(x, z);
          const r = R - Math.max(0, Math.cos(a * 24)) * 0.025;
          if (Math.hypot(x, z) > r) continue;
          if (noise.n3(i * 0.3, j * 0.3, k * 0.3) > 0.62) continue; // chips
          s.m.set(i, j, k, mb(i, j, k) as number);
        }
    }
    // the capital: an echinus with egg-and-dart, two volutes rolled up at the sides, an abacus slab
    lathe(s, 1.3, 0.1, (t) => 0.3 + t * 0.06, (i, j, k) => ((Math.floor(Math.atan2(i, k) * 6) & 1) && j % 3 !== 0 ? mulRGB(MARBLE, 0.88) : mb(i, j, k)));
    slab(s, [-0.44, 1.38, -0.26], [0.44, 1.5, 0.26], mb);
    for (const sx of [1, -1]) {
      const c: M3 = [sx * 0.44, 1.38, 0];
      for (let n = 0; n <= 30; n++) {
        const a = (n / 30) * Math.PI * 3.2, r = 0.13 * (1 - n / 34);
        ell(s, add3(c, [sx * Math.cos(a) * r * -1, Math.sin(a) * r, 0]), [0.03, 0.03, 0.24], mb);
      }
    }
    slab(s, [-0.46, 1.5, -0.4], [0.46, 1.56, 0.4], stone(0xd8d0c0, 4), 0.03);
    lumpy(s.m, 4, 1, 3, 0.45);
    hollow(s.m, 3);
  }, 0.7);
}
export function hatPile(): Stat {
  return stat('rite_hat_pile', 1 / 48, (s) => {
    // three hats of riders who answered wrong, dusty, one shot through
    const hat = (c: M3, rot: M3, felt: number, brim: number, crown: number) => {
      const f = tonal(felt, mulRGB(felt, 1.15), mulRGB(felt, 0.8), 0.3, felt & 7);
      ell(s, c, [brim, 0.014, brim * 0.92], f, { rot, keep: (lx, ly, lz) => ly > -0.2 || lx * lx + lz * lz > 0.7 });
      ell(s, add3(c, [0, crown * 0.5, 0]), [0.09, crown * 0.55, 0.1], f, { rot });
      ell(s, add3(c, [0, crown * 0.18, 0]), [0.095, 0.02, 0.105], 0x3a2418, { rot });
    };
    hat([0, 0.03, 0], [0.05, 0.3, 0.08], 0x8a6a48, 0.2, 0.16);
    hat([0.22, 0.05, 0.1], [0.25, 1.2, -0.3], 0x4a3a30, 0.18, 0.18);
    hat([-0.05, 0.14, 0.05], [-0.4, 2.1, 0.2], 0x6a4a2a, 0.24, 0.12);
    ell(s, [-0.05, 0.22, 0.1], [0.02, 0.02, 0.03], null as any, { carve: true });
  });
}

// ====================================================================== Charon's ferry
export function skiff(): Stat {
  return stat('rite_skiff', 1 / 32, (s) => {
    const vs = s.vs, L = 2.1;
    const plank = (i: number, j: number, k: number) => mulRGB(j % 4 === 0 ? 0x2a1e16 : mix(0x4a3a2a, 0x5a4632, hash3(i >> 2, j, k)), 1);
    for (let i = s.i(-L); i <= s.i(L); i++) {
      const x = (i + 0.5) * vs, t = x / L;
      const half = 0.42 * Math.sqrt(Math.max(0, 1 - t * t * 0.95)), sheer = 0.5 + Math.pow(Math.abs(t), 3) * 0.6;
      for (let j = 0; j <= s.i(sheer); j++) {
        const y = (j + 0.5) * vs, w = half * Math.pow(Math.min(1, y / 0.42 + 0.25), 0.6);
        for (let k = s.i(-w); k <= s.i(w); k++) {
          const z = (k + 0.5) * vs;
          const inside = Math.abs(z) < w - vs * 1.6 && y > 0.1;
          if (inside) continue;
          s.m.set(i, j, k, plank(i, j, k));
        }
      }
    }
    // the stem post curling up at the prow, a stern post, thwarts, scattered obols in the bilge
    tube(s, [[L - 0.05, 0.9, 0], [L + 0.12, 1.3, 0], [L + 0.05, 1.55, 0], [L - 0.1, 1.5, 0]], (t) => 0.07 - t * 0.04, woodTex(0x3a2a1e, 'y', 2));
    cap(s, [-L + 0.05, 0.9, 0], [-L - 0.06, 1.2, 0], 0.06, 0.04, woodTex(0x3a2a1e, 'y', 3));
    for (const x of [-0.9, 0.1, 1.0]) slab(s, [x - 0.08, 0.4, -0.36], [x + 0.08, 0.45, 0.36], woodTex(0x5a4632, 'z', x * 10));
    for (let n = 0; n < 14; n++) ell(s, [(hash3(n, 1, 1) - 0.5) * 2.2, 0.13, (hash3(n, 2, 1) - 0.5) * 0.4], [0.035, 0.008, 0.035], mix(0xc8c8d0, 0x9a9aa8, hash3(n, 3, 3)));
    paint(s, (_x, y) => y < 0.06, 0x2a2420);
  });
}
export function obol(): Stat {
  return stat('rite_obol', 1 / 96, (s) => {
    // a silver obol of Athens, struck slightly off-centre: Athena's owl and an olive sprig
    const ag = (i: number, j: number, k: number) => mix(0xd8d8e0, 0xa8a8b4, noise.n3(i * 0.2, j * 0.2, k * 0.2) * 0.5 + 0.5);
    for (let i = s.i(-0.16); i <= s.i(0.16); i++)
      for (let j = s.i(0.0); j <= s.i(0.32); j++) {
        const x = (i + 0.5) * s.vs, y = (j + 0.5) * s.vs - 0.16, d = Math.hypot(x * 1.04, y);
        if (d > 0.15 + noise.n3(i * 0.3, j * 0.3, 1) * 0.008) continue;
        for (let k = s.i(-0.016); k <= s.i(0.016); k++) s.m.set(i, j, k, ag(i, j, k));
      }
    const o: M3 = [0.01, 0.15, 0.02];
    ell(s, o, [0.05, 0.075, 0.016], ag);
    ell(s, add3(o, [0, 0.07, 0]), [0.045, 0.035, 0.014], ag);
    for (const sx of [1, -1]) {
      ell(s, add3(o, [sx * 0.022, 0.075, 0.016]), [0.017, 0.017, 0.006], 0x7a7a88);
      ell(s, add3(o, [sx * 0.022, 0.075, 0.02]), [0.007, 0.007, 0.005], 0x3a3a44);
      cap(s, add3(o, [sx * 0.03, 0.1, 0.01]), add3(o, [sx * 0.042, 0.12, 0.01]), 0.008, 0.004, ag);
    }
    tube(s, [[-0.11, 0.25, 0.018], [-0.08, 0.27, 0.018], [-0.05, 0.28, 0.018]], () => 0.006, 0x9a9aa8);
    for (let n = 0; n < 3; n++) ell(s, [-0.1 + n * 0.022, 0.265 + (n % 2) * 0.02, 0.022], [0.012, 0.006, 0.005], 0xb0b0bc, { rot: [0, 0, 0.6] });
  }, 0.5);
}
export function lanternPost(): Stat {
  return stat('rite_lantern_post', 1 / 48, (s) => {
    tube(s, [[0, 0, 0], [0.03, 0.8, 0.02], [-0.02, 1.6, 0], [0.0, 1.9, 0], [0.25, 2.0, 0], [0.42, 1.94, 0]], (t) => 0.045 - t * 0.02, woodTex(0x4a3a2a, 'y', 4));
    cap(s, [0.42, 1.93, 0], [0.42, 1.78, 0], 0.006, 0.006, IRON);
    // the bronze lantern: pierced walls, glowing inside
    lathe(s, 1.5, 0.28, (t) => 0.07 + Math.sin(t * Math.PI) * 0.03, (i, j, k) => ((i + j * 2 + k) % 4 === 0 ? 0xffc060 : (j % 5 === 0 ? 0x6a4a22 : BRONZE)), { c: [0.42, 0], fl: undefined });
    paint(s, (x, y) => y > 1.52 && y < 1.76 && Math.abs(x - 0.42) < 0.1, (i, j, k) => ((i + j * 2 + k) % 4 === 0 ? 0xffc060 : null), EMIT);
    lathe(s, 1.76, 0.05, (t) => 0.08 - t * 0.06, metal(BRONZE, 2), { c: [0.42, 0] });
    lathe(s, 1.47, 0.03, () => 0.09, metal(BRONZE, 1), { c: [0.42, 0] });
    ell(s, [0.0, 0.03, 0], [0.12, 0.05, 0.12], stone(0x8a7a66, 3));
  });
}
export function pole(): Stat {
  return stat('rite_pole', 1 / 48, (s) => {
    tube(s, [[0, -1.3, 0], [0.01, -0.3, 0.01], [-0.01, 0.6, 0], [0, 1.0, 0.01]], (t) => 0.022 - t * 0.004, woodTex(0x3a2a1e, 'y', 7));
    ell(s, [0, -1.3, 0], [0.03, 0.06, 0.05], 0x2a1e16);
  }, 0.4);
}

// ====================================================================== Pandora's jar
export function pithos(): Stat {
  return stat('rite_pithos', 1 / 40, (s) => {
    const cl = clay(0xb86a3a, 3);
    const body = (i: number, j: number, k: number) => {
      const y = (j + 0.5) * s.vs;
      const band = Math.abs(y - 0.95) < 0.05 || Math.abs(y - 0.55) < 0.035;
      if (band) {
        // a raised band stamped with a running meander
        const a = Math.atan2(i, k), u = Math.floor(a * 30), v = Math.floor((y - 0.9) / 0.02);
        return ((u + v) % 4 === 0 || (Math.abs(y - 0.95) < 0.05 && (u % 4 === 0 || v === 0))) ? 0x2a1a10 : mulRGB(0xc87a48, 1.05);
      }
      return cl(i, j, k);
    };
    lathe(s, 0, 1.42, (t) => 0.16 + Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.86) * 0.36 - (t > 0.9 ? (t - 0.9) * 1.4 : 0) + (Math.abs(t * 1.42 - 0.95) < 0.04 || Math.abs(t * 1.42 - 0.55) < 0.03 ? 0.02 : 0), body);
    lathe(s, 1.36, 0.1, (t) => 0.24 + t * 0.03, clay(0xa85a32, 1));
    // the lid, domed with a knob, sitting a little askew, roped down and sealed with wax
    lathe(s, 1.46, 0.08, (t) => 0.28 - t * t * 0.2, clay(0x9a5230, 5), { c: [0.02, 0.01] });
    lathe(s, 1.54, 0.05, (t) => 0.05 - t * 0.02, clay(0x8a4a2a, 2), { c: [0.02, 0.01] });
    for (const a of [0, 1.6]) {
      const pts: M3[] = [];
      for (let n = 0; n <= 12; n++) {
        const t = n / 12, ang = (t - 0.5) * Math.PI * 0.95;
        pts.push([Math.sin(a) * Math.sin(ang) * 0.3 + 0.01, 1.36 + Math.cos(ang) * 0.2, Math.cos(a) * Math.sin(ang) * 0.3]);
      }
      rope(s, pts, 0.012, [0xb89a60, 0x7a5a30]);
    }
    for (const a of [0.2, 1.9, 3.5]) ell(s, [Math.sin(a) * 0.27, 1.46, Math.cos(a) * 0.27], [0.04, 0.03, 0.04], (i, j, k) => (hash3(i, j, k) > 0.5 ? 0xa8281e : 0x8a1a12));
    // a crack climbing the shoulder; something glows faintly inside it
    paint(s, (x, y, z) => z > 0.1 && Math.abs(x - Math.sin(y * 9) * 0.05) < 0.012 && y > 0.9 && y < 1.3, 0xd8b060, EMIT);
    // a little ruin at its foot
    for (let n = 0; n < 5; n++) ell(s, [Math.sin(n * 1.3) * 0.5, 0.02, Math.cos(n * 1.3) * 0.5], [0.05, 0.025, 0.04], clay(0xa85a32, n), { rot: [0, n, 0.3] });
    hollow(s.m, 3);
  });
}
export function hope(): Stat {
  return stat('rite_hope', 1 / 96, (s) => {
    // Elpis, the last thing in the jar: a small psyche moth with dusty gold wings and a soft glow in its veins
    cap(s, [0, 0.16, -0.05], [0, 0.17, 0.06], 0.012, 0.01, 0x5a4a3a);
    ell(s, [0, 0.172, 0.07], [0.014, 0.014, 0.014], 0x4a3a2a);
    for (const sx of [1, -1]) {
      tube(s, [[sx * 0.005, 0.18, 0.08], [sx * 0.03, 0.22, 0.12], [sx * 0.05, 0.23, 0.13]], () => 0.003, 0x3a2a1a);
      for (let i = s.i(0); i <= s.i(0.2); i++)
        for (let k = s.i(-0.12); k <= s.i(0.1); k++) {
          const x = (i + 0.5) * s.vs, z = (k + 0.5) * s.vs;
          const fore = ((x - 0.07) / 0.09) ** 2 + ((z - 0.03) / 0.07) ** 2 < 1;
          const hind = ((x - 0.055) / 0.06) ** 2 + ((z + 0.06) / 0.055) ** 2 < 1;
          if (!fore && !hind) continue;
          const vein = Math.abs(Math.sin(Math.atan2(x, z - 0.0) * 7)) < 0.18;
          const edge = fore ? ((x - 0.07) / 0.09) ** 2 + ((z - 0.03) / 0.07) ** 2 > 0.75 : false;
          const y = 0.17 + x * 0.35;
          s.m.set(s.i(sx * x), s.i(y), k, vein ? 0xffe8a0 : edge ? 0x6a4a2a : mix(0xd8b870, 0xb8985a, hash3(i, k, 1)), vein ? EMIT : undefined);
        }
    }
    // the shard of the jar it rests on
    ell(s, [0, 0.06, 0], [0.12, 0.06, 0.1], clay(0xa85a32, 4), { keep: (_x, ly) => ly > -0.1 && ly < 0.6 });
  }, 0.4);
}
export function waxSeal(): Stat {
  return stat('rite_wax_seal', 1 / 96, (s) => {
    // a cord through a thick red wax seal, Zeus' thunderbolt pressed into it
    rope(s, [[-0.2, 0.03, 0], [-0.08, 0.05, 0.01], [0.08, 0.05, -0.01], [0.2, 0.03, 0]], 0.008, [0xb89a60, 0x7a5a30]);
    ell(s, [0, 0.06, 0], [0.09, 0.04, 0.085], tonal(0xa8281e, 0xc84030, 0x7a1a12, 0.4, 2));
    lumpy(s.m, 2, 1, 4, 0.4);
    paint(s, (x, y, z) => y > 0.085 && Math.abs(x - Math.sin(z * 30) * 0.015) < 0.008 && Math.abs(z) < 0.05, 0x5a0e0a);
  }, 0.5);
}
export function sherds(): Stat {
  return stat('rite_sherds', 1 / 48, (s) => {
    for (let n = 0; n < 9; n++) {
      const a = n * 2.1, r = 0.2 + hash3(n, 1, 1) * 0.5;
      ell(s, [Math.sin(a) * r, 0.02, Math.cos(a) * r], [0.08 + hash3(n, 2, 2) * 0.06, 0.06, 0.05], clay(0xb06a3a, n), { rot: [0.3 + n, a, 1.2], keep: (_x, ly) => ly > 0.2 && ly < 0.6 });
    }
  });
}

// ====================================================================== Sisyphus
export function boulder(): Stat {
  return stat('rite_boulder', 1 / 32, (s) => {
    const st = stone(0x9a8a74, 6);
    const strata = (i: number, j: number, k: number) => {
      const b = Math.sin(j * 0.35 + i * 0.08) > 0.75;
      const z = (k + 0.5) * s.vs;
      // the face he pushes on is polished pale by ten thousand years of hands
      if (z > 0.55 && Math.abs((j + 0.5) * s.vs - 0.9) < 0.35) return mix(0xd8ccb4, 0xc8bca4, hash3(i, j, k));
      return b ? mulRGB(st(i, j, k) as number, 0.86) : st(i, j, k);
    };
    ell(s, [0, 0.82, 0], [0.86, 0.8, 0.8], strata);
    ell(s, [0.3, 0.9, -0.2], [0.6, 0.6, 0.6], strata);
    lumpy(s.m, 6, 2, 4, 0.3);
    lumpy(s.m, 3, 1, 8, 0.4);
    // lichen, a crack, chips at its foot
    paint(s, (x, y, z) => y > 1.2 && noise.n3(x * 7, y * 7, z * 7) > 0.35, (i, j, k) => (hash3(i, j, k) > 0.5 ? 0x8a9a4a : 0xb8a85a));
    cut(s, (x, y, z) => z < -0.2 && Math.abs(x - Math.sin(y * 4) * 0.2) < 0.03 && y > 0.4);
    for (let n = 0; n < 6; n++) ell(s, [Math.sin(n * 1.9) * 1.0, 0.04, Math.cos(n * 1.9) * 0.9], [0.08, 0.05, 0.07], st, { rot: [n, n * 2, 0] });
    hollow(s.m, 3);
  });
}

// ====================================================================== Medusa's garden
export function cypress(v = 0): Stat {
  return stat('rite_cypress' + (v ? v : ''), 1 / 40, (s) => {
    tube(s, [[0, 0, 0], [0.02, 0.5, 0.01], [0, 1.2, 0]], (t) => 0.1 - t * 0.04, woodTex(0x5a4030, 'y', v));
    const H = 3.6 + v * 0.4;
    // a flame of dense foliage: many small clustered sprays, darker inside, sunlit on the outside
    for (let n = 0; n < 260; n++) {
      const t = Math.pow(hash3(n, v, 1), 0.8), y = 0.5 + t * H;
      const R = (0.42 * Math.sin(Math.min(1, t * 1.25 + 0.05) * Math.PI) + 0.04) * (1 + v * 0.05);
      const a = hash3(n, v, 2) * Math.PI * 2, r = Math.sqrt(hash3(n, v, 3)) * R;
      const c: M3 = [Math.sin(a) * r, y, Math.cos(a) * r];
      ell(s, c, [0.09, 0.12, 0.09], (i, j, k) => {
        const out = Math.hypot((i + 0.5) * s.vs, (k + 0.5) * s.vs) / Math.max(0.05, R);
        return mix(0x1e3a22, out > 0.8 ? 0x4a6a32 : 0x2a4a2a, hash3(i, j, k) * 0.7 + out * 0.3);
      });
    }
    lumpy(s.m, 2, 1, v + 1, 0.3);
  }, 0.6);
}
export function gardenWall(): Stat {
  return stat('rite_garden_wall', 1 / 40, (s) => {
    // a ruined wall of dressed blocks, some missing, ivy climbing over it, and half a column
    for (let row = 0; row < 5; row++)
      for (let b = 0; b < 7; b++) {
        if (row >= 3 && (b + row) % 3 === 0) continue;
        if (row === 4 && b > 4) continue;
        const x0 = -1.5 + b * 0.44 + (row % 2) * 0.22, y0 = row * 0.28;
        slab(s, [x0 + 0.01, y0, -0.16], [x0 + 0.43, y0 + 0.27, 0.16], stone(0xc8bca4, row * 7 + b), 0.03);
      }
    lumpy(s.m, 3, 1, 2, 0.5);
    lathe(s, 0, 1.1, (t) => 0.17 - t * 0.02, marble(4), { c: [1.75, 0.1] });
    cut(s, (x, y) => x > 1.5 && y > 0.8 + Math.sin(x * 20) * 0.12);
    // ivy: vines with heart-shaped leaves
    for (let v = 0; v < 6; v++) {
      const x0 = -1.3 + v * 0.48;
      const pts: M3[] = [];
      for (let n = 0; n <= 6; n++) pts.push([x0 + Math.sin(n + v) * 0.12, n * 0.2, 0.17]);
      tube(s, pts, () => 0.01, 0x4a3a22);
      for (let n = 0; n < 16; n++) {
        const p = pts[Math.floor(hash3(v, n, 1) * pts.length)];
        ell(s, add3(p, [(hash3(v, n, 2) - 0.5) * 0.18, (hash3(v, n, 3) - 0.5) * 0.15, 0.01]), [0.035, 0.03, 0.012], mix(0x2a5a2a, 0x4a7a3a, hash3(v, n, 4)));
      }
    }
    hollow(s.m, 3);
  }, 0.7);
}
export function shield(): Stat {
  return stat('rite_shield', 1 / 96, (s) => {
    // a polished bronze aspis: a shallow dome, an offset rim, a coiled serpent device
    for (let i = s.i(-0.22); i <= s.i(0.22); i++)
      for (let j = s.i(0.0); j <= s.i(0.44); j++) {
        const x = (i + 0.5) * s.vs, y = (j + 0.5) * s.vs - 0.22, d = Math.hypot(x, y);
        if (d > 0.22) continue;
        const dome = Math.sqrt(Math.max(0, 1 - (d / 0.2) ** 2)) * 0.05;
        const rim = d > 0.19;
        const k1 = rim ? 0.02 : dome;
        const pol = noise.n3(i * 0.15, j * 0.15, 2);
        for (let k = s.i(-0.01); k <= s.i(k1); k++) s.m.set(i, j, k, rim ? mulRGB(BRONZE, 0.85) : pol > 0.5 ? 0x5a9a7a : mix(0xe8c070, 0xc89040, pol * 0.5 + 0.5), rim ? undefined : VF.SOLID | VF.METAL);
      }
    const pts: M3[] = [];
    for (let n = 0; n <= 20; n++) {
      const a = n * 0.55, r = 0.1 - n * 0.004;
      pts.push([Math.sin(a) * r, 0.22 + Math.cos(a) * r, 0.055]);
    }
    tube(s, pts, (t) => 0.012 - t * 0.006, mulRGB(BRONZE, 0.75));
    ell(s, add3(pts[0], [0, 0.0, 0.004]), [0.018, 0.014, 0.008], mulRGB(BRONZE, 0.7));
  }, 0.4);
}
export function gem(): Stat {
  return stat('rite_gem', 1 / 96, (s) => {
    // a statue's eye: a cut emerald still set in a broken stone socket
    ell(s, [0, 0.07, 0], [0.13, 0.07, 0.1], stone(0xb8b0a0, 2), { keep: (_x, ly) => ly < 0.5 });
    lumpy(s.m, 2, 1, 3, 0.4);
    for (let j = 0; j < 12; j++) {
      const y = 0.09 + j * s.vs, t = j / 11, r = (t < 0.5 ? 0.04 + t * 0.06 : 0.07 - (t - 0.5) * 0.1);
      for (let i = s.i(-r); i <= s.i(r); i++)
        for (let k = s.i(-r); k <= s.i(r); k++) {
          const x = (i + 0.5) * s.vs, z = (k + 0.5) * s.vs;
          if (Math.abs(x) + Math.abs(z) * 0.8 > r * 1.15 || Math.hypot(x, z) > r) continue;
          const facet = Math.floor(Math.atan2(x, z) * 1.3) & 1;
          s.m.set(i, s.i(y), k, facet ? 0x2ab06a : 0x1a8a52, (i + j + k) % 5 === 0 ? EMIT : undefined);
        }
    }
  }, 0.3);
}
export const HAIR_SNAKES = 7;
/** Medusa's hair: seven bronze-green serpents on a crown, each three segments and a head with modelled eyes */
export function gorgonHairRig(): RigSpec {
  return rmemo('gorgonHair', () => {
    const vs = 1 / 120;
    const rb = new RBm('rite_gorgon_hair', vs);
    rb.pm('crown', undefined, [0, 0, 0]);
    ell(rb.sc('crown'), [0, 0.0, -0.01], [0.085, 0.04, 0.09], 0x1a1616);
    const sc: CSpec = (i, j, k) => ((i + j + k) % 3 === 0 ? 0x4a7a3a : (i + k) % 4 === 0 ? 0x2a4a22 : 0x6a8a3a);
    for (let n = 0; n < HAIR_SNAKES; n++) {
      // the serpents fan out round the back of the head and arch over, each curling a different way
      const a = (n / (HAIR_SNAKES - 1)) * Math.PI * 1.3 - Math.PI * 0.65;
      const curl = (n % 2 ? 1 : -1) * 0.5;
      let dir: M3 = [Math.sin(a) * 0.9, 0.75, -0.35 - Math.cos(a) * 0.45];
      let base: M3 = [Math.sin(a) * 0.055, 0.025, -Math.cos(a) * 0.05 - 0.01];
      let parent = 'crown';
      for (let g = 1; g <= 3; g++) {
        const nm = `s${n}_${g}`;
        const p = rb.pm(nm, parent, base);
        const L = 0.085 - g * 0.01;
        const top: M3 = [base[0] + dir[0] * L, base[1] + dir[1] * L, base[2] + dir[2] * L];
        const mid = add3(lerp3(base, top, 0.5), [curl * 0.012, 0.008, 0]);
        tube(p, [base, mid, top], (t) => 0.016 - g * 0.0025 - t * 0.002, sc);
        base = top;
        parent = nm;
        // each segment bends further down and outward: the S of a rearing snake
        dir = [dir[0] * 1.1 + curl * 0.2, dir[1] - 0.45, dir[2] - 0.15];
        const l = Math.hypot(dir[0], dir[1], dir[2]);
        dir = [dir[0] / l, dir[1] / l, dir[2] / l];
      }
      const h = rb.pm(`s${n}_h`, parent, base);
      // the head rears back up at the end, mouth toward whoever looks
      const hd: M3 = [dir[0] * 0.5, 0.6, dir[2] * 0.5 - 0.5];
      const hc = add3(base, [hd[0] * 0.022, hd[1] * 0.022, hd[2] * 0.022]);
      const ya = Math.atan2(hd[0], hd[2]);
      ell(h, hc, [0.017, 0.012, 0.026], sc, { rot: [-0.5, ya, 0] });
      for (const sx of [1, -1]) {
        const e = add3(hc, [Math.cos(ya) * sx * 0.012, 0.007, -Math.sin(ya) * sx * 0.012]);
        ell(h, e, [0.005, 0.005, 0.005], 0xe8c020, { fl: EMIT });
        ell(h, add3(e, [Math.sin(ya) * 0.002, 0, Math.cos(ya) * 0.002]), [0.002, 0.004, 0.002], 0x0a0808);
      }
      tube(h, [add3(hc, [Math.sin(ya) * 0.024, -0.004, Math.cos(ya) * 0.024]), add3(hc, [Math.sin(ya) * 0.042, -0.002, Math.cos(ya) * 0.042])], () => 0.002, 0xc8281e);
    }
    return rb.build({ snakes: HAIR_SNAKES });
  });
}

// ====================================================================== the sirens
export const SIREN_VS = 1 / 56;
/** a siren: a perched bird body of bronze and teal plumage, talons gripping, wings that open for the
 *  song; the woman's head is a shadow (as every human face is), with long dark hair and a gold diadem */
export function sirenRig(): RigSpec {
  return rmemo('siren', () => {
    const vs = SIREN_VS;
    const rb = new RBm('rite_siren', vs);
    const plum: CSpec = (i, j, k) => {
      const row = Math.floor(j / 2 + (i + k) * 0.2);
      return row % 3 === 0 ? 0x2a6a6a : mix(0x8a6a3a, 0xb08a4a, hash3(i, j, k) * 0.6);
    };
    const body = rb.pm('body', undefined, [0, 0.25, 0]);
    ell(body, [0, 0.42, -0.02], [0.17, 0.22, 0.21], plum);
    ell(body, [0, 0.6, 0.06], [0.13, 0.13, 0.13], (i, j, k) => mix(0xe8dcc0, 0xc8b898, hash3(i, j, k)));
    for (const sx of [1, -1]) {
      cap(body, [sx * 0.07, 0.25, 0.02], [sx * 0.08, 0.08, 0.06], 0.035, 0.02, 0xc8a050);
      for (let t = 0; t < 3; t++) tube(body, [[sx * 0.08, 0.07, 0.06], [sx * (0.07 + t * 0.03), 0.04, 0.1 + t * 0.012], [sx * (0.07 + t * 0.035), 0.0, 0.13]], () => 0.01, 0x2a2018);
      tube(body, [[sx * 0.08, 0.07, 0.04], [sx * 0.08, 0.02, -0.03], [sx * 0.08, 0.0, -0.05]], () => 0.009, 0x2a2018);
    }
    const tail = rb.pm('tail', 'body', [0, 0.32, -0.2]);
    for (let n = 0; n < 7; n++) {
      const a = (n - 3) * 0.12;
      tube(tail, [[0, 0.32, -0.2], [Math.sin(a) * 0.08, 0.22, -0.36], [Math.sin(a) * 0.14, 0.12, -0.5]], (t) => 0.03 - t * 0.012, (i, j) => (j % 4 === 0 ? 0x2a6a6a : 0x7a5a32));
    }
    const wing = rb.pm('wing_l', 'body', [0.15, 0.55, -0.02]);
    for (let row = 0; row < 3; row++)
      for (let f = 0; f < 9; f++) {
        const t = f / 8;
        const root: M3 = [0.16 + t * 0.02, 0.55 - t * 0.28, 0.02 - t * 0.1];
        const len = 0.18 + row * 0.1 - t * 0.04;
        ell(wing, add3(root, [0.02, -len * 0.45, -0.08 - row * 0.05]), [0.014, len * 0.5, 0.045], row === 2 ? 0x2a5a5a : row === 1 ? 0xa07a42 : 0xd8c8a0, { rot: [0.5 + row * 0.1, 0, 0.1] });
      }
    // the head: a shadow, featureless; long hair and a gold diadem
    const hd = rb.pm('head', 'body', [0, 0.68, 0.06]);
    const sh = 0x0c0a10;
    cap(hd, [0, 0.66, 0.06], [0, 0.76, 0.08], 0.05, 0.045, sh);
    ell(hd, [0, 0.86, 0.09], [0.075, 0.095, 0.085], sh);
    ell(hd, [0, 0.82, 0.14], [0.05, 0.06, 0.05], sh);
    const hair: CSpec = (i, j) => ((i + j) % 4 === 0 ? 0x2a1a1a : 0x1a1012);
    ell(hd, [0, 0.89, 0.06], [0.085, 0.085, 0.09], hair, { keep: (_x, ly, lz) => lz < 0.2 || ly > 0.6 });
    for (let n = -3; n <= 3; n++) tube(hd, [[n * 0.025, 0.9, 0.0], [n * 0.035, 0.75, -0.06], [n * 0.045 + Math.sin(n) * 0.02, 0.58, -0.08]], (t) => 0.022 - t * 0.012, hair);
    rope(hd, loopPts([0, 0.93, 0.08], 0.08, 0.085, 'xz', 16, 0.02, 1), 0.007, [GOLD, GOLD_D], { closed: true });
    ell(hd, [0, 0.95, 0.165], [0.02, 0.018, 0.01], metal(GOLD, 1));
    rb.mirrorLR();
    realFinish(rb, 0.6, true);
    return rb.build({ height: 0.98, radius: 0.25 });
  });
}
export function sirenRock(): Stat {
  return stat('rite_siren_rock', 1 / 32, (s) => {
    const st = stone(0x6a6258, 2);
    ell(s, [0, 0.6, 0], [0.9, 0.7, 0.7], st);
    ell(s, [0.35, 1.1, -0.1], [0.45, 0.4, 0.4], st);
    lumpy(s.m, 5, 2, 7, 0.3);
    lumpy(s.m, 2, 1, 3, 0.45);
    paint(s, (_x, y) => y < 0.35, (i, j, k) => mix(0x2a2a24, 0x3a3a2e, hash3(i, j, k)));
    paint(s, (x, y, z) => y > 0.3 && y < 0.5 && noise.n3(x * 5, y * 5, z * 5) > 0.1, 0x4a6a3a);
    // broken oars of the ones who steered toward the song
    for (const [x, z, a] of [[-0.6, 0.4, 0.5], [0.7, 0.3, -0.6]] as M3[]) cap(s, [x, 0.2, z], [x + Math.sin(a) * 0.3, 1.2, z + 0.1], 0.03, 0.025, woodTex(0x6a4a2a, 'y', 2));
    hollow(s.m, 3);
  });
}
export function wreck(): Stat {
  return stat('rite_wreck', 1 / 32, (s) => {
    // the broken bow of a Nile boat: curved planks, a jagged break, a snapped mast with a rag of sail
    for (let i = s.i(0); i <= s.i(1.8); i++) {
      const x = (i + 0.5) * s.vs, t = x / 1.8;
      const half = 0.5 * Math.sqrt(Math.max(0, 1 - t * t)), sheer = 0.5 + t * t * 0.6;
      for (let j = 0; j <= s.i(sheer); j++) {
        const y = (j + 0.5) * s.vs, w = half * Math.min(1, y / 0.4 + 0.3);
        for (let k = s.i(-w); k <= s.i(w); k++) {
          const z = (k + 0.5) * s.vs;
          if (Math.abs(z) < w - s.vs * 1.6 && y > 0.1) continue;
          if (x < 0.25 + Math.sin(y * 18 + z * 9) * 0.12) continue; // the break
          s.m.set(i, j, k, j % 4 === 0 ? 0x3a2a1e : mix(0x6a5038, 0x5a4230, hash3(i >> 2, j, k)));
        }
      }
    }
    cap(s, [0.9, 0.2, 0], [0.7, 1.6, 0.1], 0.05, 0.04, woodTex(0x5a4230, 'y', 3));
    for (let j = 0; j < 10; j++) slab(s, [0.72, 1.0 + j * 0.05, 0.12 + Math.sin(j) * 0.03], [0.72 + 0.4 - j * 0.03, 1.04 + j * 0.05, 0.16 + Math.sin(j) * 0.03], cloth(0xd8c8a8, 0xa89878, 3, 'x', j));
    paint(s, (_x, y) => y < 0.12, 0x2a2a24);
  });
}
export function waxBall(): Stat {
  return stat('rite_wax', 1 / 96, (s) => {
    ell(s, [0, 0.07, 0], [0.09, 0.07, 0.085], tonal(0xe8b850, 0xf0cc70, 0xb88a30, 0.3, 3));
    lumpy(s.m, 3, 1, 2, 0.35);
    // a broken piece of honeycomb beside it
    for (let i = s.i(0.06); i <= s.i(0.2); i++)
      for (let k = s.i(-0.06); k <= s.i(0.08); k++)
        for (let j = 0; j < 3; j++) {
          const hx = i % 3, hz = (k + (i % 2)) % 3;
          s.m.set(i, j, k, hx === 0 || hz === 0 ? 0xd8a040 : 0xa86a18);
        }
  }, 0.4);
}
export function lyre(): Stat {
  return stat('rite_lyre', 1 / 96, (s) => {
    // a chelys: a tortoise-shell sound box, two curving horn arms, a crossbar and seven strings
    ell(s, [0, 0.07, 0], [0.12, 0.065, 0.05], (i, j, k) => {
      const u = Math.floor((i + 40) / 5), v = Math.floor((j + 40) / 5);
      return (i % 5 === 0 || j % 5 === 0) ? 0x3a2a14 : mix(0x8a6a2a, 0xb08a3a, hash3(u, v, k) * 0.7);
    }, { keep: (_x, _y, lz) => lz > -0.6 });
    for (const sx of [1, -1]) tube(s, [[sx * 0.07, 0.1, 0], [sx * 0.11, 0.22, 0], [sx * 0.09, 0.34, 0], [sx * 0.12, 0.4, 0]], (t) => 0.014 - t * 0.006, (i, j) => (j % 6 === 0 ? 0x6a5a40 : 0xe0d0b0));
    cap(s, [-0.1, 0.36, 0], [0.1, 0.36, 0], 0.01, 0.01, woodTex(0x6a4020, 'x', 1));
    for (let n = 0; n < 7; n++) {
      const x = (n - 3) * 0.022;
      cap(s, [x * 0.8, 0.09, 0.05], [x, 0.355, 0.006], 0.0025, 0.0025, 0xe8e0c8);
    }
  }, 0.4);
}

// ====================================================================== Prometheus
export function crag(): Stat {
  return stat('rite_crag', 1 / 32, (s) => {
    const st = stone(0x8a7a66, 9);
    ell(s, [0, 1.3, -0.4], [1.0, 1.4, 0.6], st);
    ell(s, [0.4, 2.4, -0.5], [0.55, 0.6, 0.45], st);
    ell(s, [-0.6, 0.5, -0.1], [0.6, 0.55, 0.6], st);
    lumpy(s.m, 6, 2, 3, 0.3);
    lumpy(s.m, 2, 1, 9, 0.45);
    paint(s, (x, y, z) => noise.n3(x * 3, y * 6, z * 3) > 0.45, (i, j, k) => mulRGB(st(i, j, k) as number, 0.82));
    // two iron rings driven into the rock and the chains hanging from them to where his wrists hang
    const iron = (i: number, j: number, k: number) => (hash3(i, j, k) > 0.7 ? 0x8a4a2a : mix(0x3a3a42, 0x5a5a62, hash3(i, j, k + 1)));
    for (const sx of [1, -1]) {
      const ring: M3 = [sx * 0.8, 2.1, -0.26];
      rope(s, loopPts(ring, 0.07, 0.07, 'xy', 12, 0.02, sx > 0 ? 1 : 2), 0.02, [0x3a3a42, 0x5a5a62], { closed: true });
      const end: M3 = [sx * 0.95, 2.0, 0.42];
      for (let n = 0; n < 8; n++) {
        const t = (n + 0.5) / 8;
        const c = add3(lerp3(add3(ring, [0, 0, 0.07]), end, t), [0, -Math.sin(t * Math.PI) * 0.07, 0]);
        rope(s, loopPts(c, n % 2 ? 0.02 : 0.045, 0.045, n % 2 ? 'xy' : 'xz', 10, 0.02, n), 0.012, [0x3a3a42, 0x5a5a62], { closed: true });
      }
      ell(s, end, [0.05, 0.035, 0.05], iron); // the shackle
    }
    // feathers on the ground
    for (let n = 0; n < 5; n++) cap(s, [Math.sin(n * 2) * 0.8, 0.02, 0.6 + Math.cos(n) * 0.2], [Math.sin(n * 2) * 0.8 + 0.12, 0.03, 0.7 + Math.cos(n) * 0.2], 0.02, 0.008, n % 2 ? 0x4a3a2a : 0xe8dcc8);
    hollow(s.m, 3);
  });
}
export function eagleRig(): RigSpec {
  return rmemo('eagle', () => {
    const vs = 1 / 64;
    const rb = new RBm('rite_eagle', vs);
    const brown = fur(0x5a3e24, 0x7a5a34, 0x3a2614, vs, 3, 'z');
    const body = rb.pm('body', undefined, [0, 0.3, 0]);
    ell(body, [0, 0.42, 0], [0.16, 0.24, 0.17], brown);
    for (const sx of [1, -1]) {
      cap(body, [sx * 0.07, 0.24, 0.02], [sx * 0.08, 0.06, 0.05], 0.045, 0.02, brown);
      for (let t = 0; t < 3; t++) tube(body, [[sx * 0.08, 0.05, 0.05], [sx * (0.07 + t * 0.035), 0.03, 0.1 + t * 0.01], [sx * (0.07 + t * 0.04), -0.01, 0.13]], () => 0.012, t === 1 ? 0xd8a020 : 0x1a1410);
    }
    const tail = rb.pm('tail', 'body', [0, 0.3, -0.16]);
    for (let n = 0; n < 6; n++) tube(tail, [[0, 0.3, -0.16], [(n - 2.5) * 0.03, 0.18, -0.34], [(n - 2.5) * 0.05, 0.1, -0.44]], (t) => 0.025 - t * 0.008, (i, j) => (j % 5 === 0 ? 0x2a1a0e : 0x5a3e24));
    const hd = rb.pm('head', 'body', [0, 0.6, 0.05]);
    const hc: M3 = [0, 0.7, 0.08];
    ell(hd, hc, [0.085, 0.09, 0.1], fur(0xe8dcc0, 0xfff4e0, 0xb8ac90, vs, 6, 'z'));
    cap(hd, [0, 0.6, 0.04], [0, 0.66, 0.06], 0.08, 0.07, fur(0xd8ccb0, 0xf0e8d0, 0xa89c80, vs, 7, 'y'));
    tube(hd, [add3(hc, [0, 0.02, 0.08]), add3(hc, [0, 0.0, 0.15]), add3(hc, [0, -0.04, 0.17]), add3(hc, [0, -0.07, 0.15])], (t) => 0.032 - t * 0.026, (i, j) => (j < 3 ? 0xc89020 : 0xe8b030));
    cap(hd, add3(hc, [-0.06, 0.05, 0.05]), add3(hc, [0.06, 0.05, 0.05]), 0.014, 0.014, fur(0xd8ccb0, 0xf0e8d0, 0xa89c80, vs, 2));
    mammalEye(rb, 'eye_l', 'head', add3(hc, [0.05, 0.03, 0.05]), 0.016, [0.7, 0, 0.7], { iris: 0xd8a020 });
    const wing = rb.pm('wing_l', 'body', [0.13, 0.55, 0.0]);
    for (let row = 0; row < 3; row++)
      for (let f = 0; f < 10; f++) {
        const t = f / 9;
        const root: M3 = [0.14, 0.56 - t * 0.3, 0.04 - t * 0.12];
        const len = 0.16 + row * 0.12;
        ell(wing, add3(root, [0.015, -len * 0.45, -0.06 - row * 0.05]), [0.016, len * 0.5, 0.05], row === 2 ? 0x2a1a0e : row === 1 ? 0x4a3420 : 0x6a4a2a, { rot: [0.55 + row * 0.1, 0, 0.08] });
      }
    rb.mirrorLR();
    realFinish(rb, 0.6, true);
    return rb.build({ height: 0.8, radius: 0.2 });
  });
}
export function fennel(): Stat {
  return stat('rite_fennel', 1 / 96, (s) => {
    // the giant fennel stalk Prometheus hid the fire in: green-gold, jointed, its pith smouldering
    const pts: M3[] = [[0, 0, 0], [0.01, 0.15, 0.005], [-0.005, 0.32, 0], [0.004, 0.42, 0]];
    tube(s, pts, (t) => 0.026 - t * 0.004, (i, j) => (j % 12 < 1 ? 0x6a7a2a : mix(0x8a9a3a, 0xa8a84a, hash3(i, j >> 2, 1))));
    for (const y of [0.1, 0.22, 0.34]) lathe(s, y, 0.012, () => 0.03, 0x6a6a2a);
    lathe(s, 0.42, 0.02, () => 0.026, (i, j, k) => (hash3(i, j, k) > 0.4 ? 0xff9a30 : 0xd04818), { fl: EMIT });
    for (let n = 0; n < 6; n++) ell(s, [Math.sin(n) * 0.012, 0.445 + n * 0.006, Math.cos(n * 2) * 0.012], [0.008, 0.008, 0.008], 0xffd070, { fl: EMIT });
    // a feathery fennel leaf from a joint
    tube(s, [[0, 0.22, 0], [0.06, 0.26, 0.02], [0.1, 0.25, 0.04]], () => 0.004, 0x6a8a2a);
    for (let n = 0; n < 8; n++) cap(s, [0.03 + n * 0.009, 0.25, 0.01 + n * 0.004], [0.04 + n * 0.01, 0.28 + (n % 2) * 0.01, 0.02 + n * 0.004], 0.003, 0.002, 0x7aa03a);
  }, 0.4);
}

// ====================================================================== the fortune teller
export function tellerTable(): Stat {
  return stat('rite_teller_table', 1 / 48, (s) => {
    // a round table under a heavy fringed cloth that falls in folds to the sand
    const vs = s.vs, top = 0.74;
    const velvet = (i: number, j: number, k: number) => {
      const a = Math.atan2(i, k);
      const fold = Math.sin(a * 14 + noise.n2(i * 0.1, k * 0.1) * 2) * 0.5 + 0.5;
      const border = (j + 0.5) * vs < 0.12 ? 1 : 0;
      if (border) return (Math.floor(a * 12) & 1) ? GOLD : 0x5a1a3a;
      return mix(0x4a1430, 0x6a2448, fold * 0.8 + hash3(i, j, k) * 0.1);
    };
    for (let j = 0; j <= s.i(top); j++) {
      const y = (j + 0.5) * vs, t = y / top;
      const R = 0.48 + (1 - t) * 0.1;
      for (let i = s.i(-R) - 1; i <= s.i(R) + 1; i++)
        for (let k = s.i(-R) - 1; k <= s.i(R) + 1; k++) {
          const x = (i + 0.5) * vs, z = (k + 0.5) * vs, a = Math.atan2(x, z);
          const r = R + Math.sin(a * 14 + y * 2) * 0.025 * (1 - t);
          const d = Math.hypot(x, z);
          if (d > r || (t < 0.97 && d < r - vs * 1.6)) continue;
          s.m.set(i, j, k, velvet(i, j, k));
        }
    }
    for (let n = 0; n < 40; n++) {
      const a = (n / 40) * Math.PI * 2;
      cap(s, [Math.sin(a) * 0.585, 0.06, Math.cos(a) * 0.585], [Math.sin(a) * 0.6, -0.0, Math.cos(a) * 0.6], 0.01, 0.014, GOLD_D);
    }
    // a woven runner across the top, embroidered with stars
    slab(s, [-0.46, top, -0.12], [0.46, top + vs, 0.12], (i, _j, k) => ((i * 7 + k * 3) % 19 === 0 ? GOLD : (k % 5 === 0 ? 0x2a3a6a : 0x1a2448)));
  }, 0.6);
}
export function candle(): Stat {
  return stat('rite_candle', 1 / 64, (s) => {
    // a brass holder with a drip tray, a tall candle half burned, wax run down one side
    lathe(s, 0, 0.03, (t) => 0.07 - t * 0.02, metal(0xc8a050, 2));
    lathe(s, 0.03, 0.08, (t) => 0.02 + Math.sin(t * Math.PI) * 0.012, metal(0xc8a050, 1));
    lathe(s, 0.11, 0.015, () => 0.045, metal(0xc8a050, 3));
    lathe(s, 0.125, 0.22, () => 0.022, tonal(0xf0e4c8, 0xfff4e0, 0xd8c8a8, 0.3, 1));
    for (let n = 0; n < 3; n++) tube(s, [[0.02, 0.34, n * 0.01 - 0.01], [0.026, 0.28 - n * 0.03, n * 0.012], [0.03, 0.2 - n * 0.04, n * 0.01]], (t) => 0.007 - t * 0.003, 0xf4e8d0);
    cap(s, [0, 0.345, 0], [0, 0.36, 0], 0.003, 0.003, 0x1a1410);
    ell(s, [0, 0.375, 0], [0.008, 0.016, 0.008], 0xffd070, { fl: VF.SOLID | VF.GLOW });
  }, 0.4);
}

// ====================================================================== registry
export const RITE_MODELS: Record<string, () => Stat | RigSpec> = {
  rite_jar_imsety: () => canopicJar('imsety'),
  rite_jar_hapy: () => canopicJar('hapy'),
  rite_jar_duamutef: () => canopicJar('duamutef'),
  rite_jar_qebehsenuef: () => canopicJar('qebehsenuef'),
  rite_canopic_chest: canopicChest,
  rite_embalm_bed: embalmBed,
  rite_brazier: brazier,
  rite_offering_table: offeringTable,
  rite_coffin: coffin,
  rite_adze: adze,
  rite_feather: feather,
  rite_scroll_red: () => scroll('red'),
  rite_scroll_blue: () => scroll('blue'),
  rite_scroll_gold: () => scroll('gold'),
  rite_scribe_table: scribeTable,
  rite_scroll_jar: scrollJar,
  rite_awning_poles: awningPoles,
  rite_awning_cloth: awningCloth,
  rite_reeds: () => reeds(0),
  rite_barley: () => barley(0),
  rite_barley_sheaf: barleySheaf,
  rite_lotus: lotus,
  rite_sickle: sickle,
  rite_apophis: apophisRig,
  rite_sun_disc: sunDisc,
  rite_cat_knife: catKnife,
  rite_greek_sphinx: greekSphinxRig,
  rite_column: column,
  rite_hat_pile: hatPile,
  rite_skiff: skiff,
  rite_obol: obol,
  rite_lantern_post: lanternPost,
  rite_pole: pole,
  rite_pithos: pithos,
  rite_hope: hope,
  rite_wax_seal: waxSeal,
  rite_sherds: sherds,
  rite_boulder: boulder,
  rite_cypress: () => cypress(0),
  rite_garden_wall: gardenWall,
  rite_shield: shield,
  rite_gem: gem,
  rite_gorgon_hair: gorgonHairRig,
  rite_siren: sirenRig,
  rite_siren_rock: sirenRock,
  rite_wreck: wreck,
  rite_wax: waxBall,
  rite_lyre: lyre,
  rite_crag: crag,
  rite_eagle: eagleRig,
  rite_fennel: fennel,
  rite_teller_table: tellerTable,
  rite_candle: candle,
};
