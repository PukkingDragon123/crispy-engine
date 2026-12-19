# dustUP UI and art style

One look for every screen. Taken from the best current pieces (the Blender UI kit, the HUD set, the boss
bars, the pause board). New or changed work follows this page; CLAUDE.md rules still win.

## Palette

One source: `src/game/ui/kit/Palette.ts` (`PAL`, `RAMP`, `TYPE_COL`, `css()`, `glsl()`), mirroring the ramps in
`tools/blender/ui_kit.py` (and `hud_set.py` for venom and soul). Never type a raw gold, blue or ink hex.

| role        | dark      | mid       | light     | highlight | use |
|-------------|-----------|-----------|-----------|-----------|-----|
| gold (gilt) | `#7a4a10` | `#daa42e` | `#f4c84a` | `#fff8d6` | frames, fillets, figures, the kit's metal |
| lapis       | `#121c44` | `#2a4690` | `#4064b4` | `#9ab4e6` | enamel wells, HUD plates, card fields |
| carnelian   | `#822810` | `#d25e26` | `#ec8640` | `#ffb878` | gems, the sun, warnings that are not damage |
| turquoise   | `#1a6e58` | `#46b496` | `#74d0b4` | `#a8e8d2` | inlay, "on" / ready states |
| bone        | `#b4a484` | `#e6dcc2` | `#f2ead6` | `#fcf8ec` | Sundown, key caps, bone fittings |
| parchment   | `#b89a6c` | `#e2caa0` | `#f5e6c8` | `#fcf2de` | insets of wood frames, slips, pages |
| walnut      | `#3a2112` | `#784b27` | `#b88244` | `#d6a35e` | wood frames, planks, levers |
| sandstone   | `#8e6a44` | `#cca874` | `#e2c494` | `#f4e0bc` | stone frames, ruins, the menu set |
| venom green | `#24622a` | `#66b048` | `#9cf048` | `#e0ffac` | stamina, Serket's tail, poison |
| soul blue   | `#2a6aa8` | `#46a2d6` | `#7ad2f0` | `#f0ffff` | health liquid, soul wisps, the hourglass |
| blood       | `#861a18` | `#cc4430` | `#e46a48` | `#f89a70` | damage, low health, SOLD |

- Ink: `#1a0e08` (warm near-black; never `#000`). Writing on paper: sepia `#2a170c`, soft sepia `#6a4626` for
  secondary words, red ink `#8a2016` for prices, SOLD and warnings. Drop shadow: `#0c0604`.
- Gold is one gold. Brass (ui_kit.py `BRASS`) is only for working metal (rods, screws, bullet cases).
- Boss-family colours (boss_bars.py silver, bronze, granite...) are a boss's own material, not UI chrome.

## Ink

- Colour: always `PAL.ink`, in 2D bakes, shader outlines, card and item ink passes.
- Weight: **one grid pixel** (1 UI px, see below) round every UI piece and letter: KitBake contours, the HUD's
  3D outline (`HudFlat.setOutlinePx`), the 2D fallback panels (InkPanel). Inner detail lines are thinner
  (texture ink, one texel).
- Cards and item portraits (CardStudio, ItemArt): 0.8 to 1.0 px edge ink per supersample at card size, varied
  weight (thick on the shadow side), hatching in the shade. Same ink colour.

## Pixel grid

- 1 UI px = `uiScale()` screen px: 2 at 720p, 3 at 1080p (`InkPanel.uiScale`). All 2D UI snaps to it.
- Kit textures (ui_kit, hud_set, boss_bars, menu_set gun pieces): 256 texels a metre, nearest-filtered
  (`NearestFilter` / `NearestMipmapLinearFilter`, anisotropy 4).
- Shown at: HUD 160 HUD px a metre (boss bars 165), pause and settings 400 to 500 css px a metre: one texel lands
  on 1.2 to 2 screen px, a medium crisp grid. World surfaces: 64 texels a metre on big blocks (menu set, ruins).
- Never low-res chunky pixel art, never blurry upscales.

## Frame materials (one rule)

**Gods and the dead wear gilt stone; Sundown's own trade wears walnut.**
- Gilt stone, lapis and papyrus (`frame('stone')`, `gilt: true`): the in-run HUD, boss bars, the loading
  hourglass, Thoth's Hall, tarot cards, soul pages, anything Egyptian or of the Duat.
- Walnut, pine planks and parchment (`frame('wood')`): pause and settings, the shop and trade slips, the hub
  workbench, reward and unlock slips.
- Iron and brass only as fittings on either.

## Shapes

- Angular Egyptian only: cartouches, stepped pylons, obelisk tips, lotus capitals, winged frames, lozenges,
  chamfered squares, hexagons.
- **No circles** in UI: no round medallions, rings, discs, coin rims, round rivets or round-cornered panels.
  Kit seals, rims and the QTE lasso are cut to a chamfered square (`g_chamf` in ui_kit.py); the settings
  toggle is a hexagonal cylinder; 2D panels cut their corners straight (InkPanel); tacks are lozenges.
- Round is allowed only where the real object is round and is a model, not a frame: bullets, chambers, coins
  in the world.

## Type

Alagard only; drawn on whole pixels.

| role  | 2D size (UI px) | 3D kit cap height | face | outline | shadow |
|-------|-----------------|-------------------|------|---------|--------|
| title | 32              | 0.08 to 0.15 m    | gilt `#ffcf5a` | ink 1 px | hard, down-right, 0.45 |
| body  | 16              | 0.04 to 0.07 m    | cream `#fff6e2` | ink 1 px | 0.4 |
| note  | 16              | 0.036 m           | dim `#ead8b4` | ink 1 px | 0.3 |
| on paper | 16           | carved, `ink` style | sepia `#2a170c` | none (lip `#f6e8c4`) | none |

- State colours: on / ready `#74d0b4` (jade), danger `#e46a48`, soul figures `#b8f0fa`, stamina `#9cf048`.
- Highlight: hover lifts the word to `#ffe27e` and a glint band sweeps the gilt; no outer glow.

## Glow and bloom

- UI type: no glow, no blur halo. Kit gilt type carries emissive 0.14 at rest, up to 0.44 at full highlight;
  every other ink style 0 at rest, at most 0.5 while lit.
- Ember edges on hovered planks and the soul liquid are the only emissive UI; bloom threshold keeps the HUD
  under it (HUD flat pieces carry no specular and no bloom).
- Particles (soul wisps, sparks) glow; frames never do.

## Light

One overlay rig (`UI_LIGHT` in Palette.ts) for the HUD, the pause stage and kit bakes: warm key from the upper
left (`#ffe6c4`), cool fill low right (`#a8c0ff`), warm rim from behind (`#ffd8a0`), warm hemisphere. Bakes
without tone mapping take it at 0.8.

## Motion

- Springs for things that turn or swing (the toggle cylinder, levers): stiffness 260, damping 16, a small
  overshoot. Never linear slides.
- Hover: ease toward the hover state at rate 12 per second (about 0.1 s), lift 0.012 m and scale 1.03 (3D) or
  1 UI px up (2D), a glint band sweeps the gilt, the ember edges wake, a soft tick sound.
- Press: ease at rate 26 per second, sink 0.018 m and scale 0.98, then the action; release eases back.
- Panels drop in on one calm spring (`1 - exp(-7.5 t) cos(8.5 t)`: a small overshoot, settled in about 0.6 s,
  a slight lean that straightens) and lift away faster (about 0.35 s); the pause board is the reference.
