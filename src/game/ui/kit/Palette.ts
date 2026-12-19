// PALETTE: the one colour set of the game's UI (docs/STYLE.md). The ramps are the Blender UI kit's own
// (tools/blender/ui_kit.py: GILT, LAPIS, CARN, TURQ, IVORY, PARCH, WAL, SAND; hud_set.py: VGL venom glass,
// SOULV soul liquid), dark to light, seven steps each, so a canvas painter, a shader and a carved kit piece
// agree on every gold, blue and ink. Use the named roles (PAL.gold.l, PAL.ink) rather than raw hex.
//
//   PAL.gold.m                 0xdaa42e (a number, for THREE.Color / materials)
//   css(PAL.gold.m)            '#daa42e' (canvas fillStyle)
//   glsl(PAL.ink)              'vec3(0.1020, 0.0549, 0.0314)' (shader constants)
//   TYPE_COL.gilt              the Alagard face colours by role

/** a seven-step ramp, dark (0) to light (6) */
export type Ramp = readonly [number, number, number, number, number, number, number];

export const RAMP = {
  gilt: [0x3a1c06, 0x7a4a10, 0xb0781c, 0xdaa42e, 0xf4c84a, 0xffe27e, 0xfff8d6],
  lapis: [0x080c22, 0x121c44, 0x1c2e6a, 0x2a4690, 0x4064b4, 0x6a8cd0, 0x9ab4e6],
  carnelian: [0x2a0804, 0x561608, 0x822810, 0xac3e18, 0xd25e26, 0xec8640, 0xffb878],
  turquoise: [0x06241e, 0x0e4a3c, 0x1a6e58, 0x2a9478, 0x46b496, 0x74d0b4, 0xa8e8d2],
  bone: [0x5a4c38, 0x8a7a5e, 0xb4a484, 0xd2c4a4, 0xe6dcc2, 0xf2ead6, 0xfcf8ec],
  parchment: [0x8a6a44, 0xb89a6c, 0xd2b688, 0xe2caa0, 0xecd8b2, 0xf5e6c8, 0xfcf2de],
  walnut: [0x1c0e07, 0x3a2112, 0x58351c, 0x784b27, 0x986432, 0xb88244, 0xd6a35e],
  sandstone: [0x3a2614, 0x6a4a2c, 0x8e6a44, 0xb08c5c, 0xcca874, 0xe2c494, 0xf4e0bc],
  venom: [0x0c2a12, 0x16441c, 0x24622a, 0x3a8a34, 0x66b048, 0x9cf048, 0xe0ffac],
  soul: [0x0a1a3a, 0x163a6e, 0x2a6aa8, 0x46a2d6, 0x7ad2f0, 0xb8f0fa, 0xf0ffff],
  blood: [0x2a0608, 0x5a0e10, 0x861a18, 0xaa2a22, 0xcc4430, 0xe46a48, 0xf89a70],
} as const satisfies Record<string, Ramp>;

/** a material's roles: o outline / deepest, d dark, m mid, l light, h highlight */
export interface Tone {
  o: number;
  d: number;
  m: number;
  l: number;
  h: number;
}
const tone = (r: Ramp, o: number, d: number, m: number, l: number, h: number): Tone => ({ o: r[o], d: r[d], m: r[m], l: r[l], h: r[h] });

/** the named roles every UI piece draws from */
export const PAL = {
  /** the ink line round every piece and letter (warm near-black, never pure black) */
  ink: 0x1a0e08,
  /** ink for writing on paper (sepia: labels on parchment, card text, ledger figures) */
  sepia: 0x2a170c,
  /** the softer sepia of secondary words on paper */
  sepiaSoft: 0x6a4626,
  /** red ink on paper (prices, SOLD, warnings) */
  redInk: 0x8a2016,
  /** the hard drop shadow under type and pieces */
  shadow: 0x0c0604,
  gold: tone(RAMP.gilt, 0, 1, 3, 4, 6),
  lapis: tone(RAMP.lapis, 0, 1, 3, 4, 6),
  carnelian: tone(RAMP.carnelian, 0, 2, 4, 5, 6),
  turquoise: tone(RAMP.turquoise, 0, 2, 4, 5, 6),
  bone: tone(RAMP.bone, 0, 2, 4, 5, 6),
  parchment: tone(RAMP.parchment, 0, 1, 3, 5, 6),
  walnut: tone(RAMP.walnut, 0, 1, 3, 5, 6),
  sandstone: tone(RAMP.sandstone, 0, 2, 4, 5, 6),
  venom: tone(RAMP.venom, 0, 2, 4, 5, 6),
  soul: tone(RAMP.soul, 0, 2, 3, 4, 6),
  blood: tone(RAMP.blood, 0, 2, 4, 5, 6),
} as const;

/** Alagard face colours by role (docs/STYLE.md, type): bright, flat, outlined in PAL.ink, no glow */
export const TYPE_COL = {
  /** titles, figures that matter, the kit's carved gilt letters */
  gilt: '#ffcf5a',
  /** a gilt word lit by hover or a count rolling up */
  goldHi: '#ffe27e',
  /** body lines over the world */
  cream: '#fff6e2',
  /** quiet notes */
  dim: '#ead8b4',
  /** on / ready / good (the turquoise family) */
  jade: '#74d0b4',
  /** soul and health figures */
  soul: '#b8f0fa',
  /** stamina, venom */
  venom: '#9cf048',
  /** danger, damage, sold */
  blood: '#e46a48',
  bone: '#f2ead6',
} as const;

/** '#rrggbb' */
export function css(c: number): string {
  return '#' + (c & 0xffffff).toString(16).padStart(6, '0');
}
/** 'rgba(r,g,b,a)' */
export function rgba(c: number, a: number): string {
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}
/** a GLSL vec3 literal (linear 0..1 of the sRGB bytes, as the HUD shaders write their colours) */
export function glsl(c: number): string {
  const f = (v: number) => (v / 255).toFixed(4);
  return `vec3(${f((c >> 16) & 255)}, ${f((c >> 8) & 255)}, ${f(c & 255)})`;
}

/** the one light rig for every overlay UI scene (HUD, pause, kit bakes): warm key from the upper left, cool
 *  fill, warm rim; intensities for an ACES-mapped, sRGB output at exposure ~0.92 */
export const UI_LIGHT = {
  hemi: { sky: 0xfff2dc, ground: 0x4a3828, i: 1.1 },
  key: { c: 0xffe6c4, i: 2.3, pos: [-2, 3, 4] as [number, number, number] },
  fill: { c: 0xa8c0ff, i: 0.5, pos: [3, -1, 3] as [number, number, number] },
  rim: { c: 0xffd8a0, i: 0.7, pos: [1, 2, -3] as [number, number, number] },
} as const;
