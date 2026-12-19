# dustUP — project rules

## MOST IMPORTANT RULES — from the user, permanent, they override every other note

1. **Never use lazy, ugly, simple shapes.**
   - No plain spheres, boxes, cylinders, cones, rings or flat quads standing in for a model, prop, creature, effect or
     HUD piece.
   - Every shape must feel organic and hand-sculpted: taper, asymmetry, wear, believable anatomy or construction.
   - Anything that moves or bends has a rig.
2. **Never hand-draw 2D art in code.**
   - Do not paint pictures with canvas primitives: no `fillRect`/arc/line/pixel-loop motifs, icons, portraits, card
     scenes, poster pictures, backdrops or symbols.
   - All 2D art is a photograph of a real 3D scene built from the game's own models (posed rigs, set dressing, lights),
     captured through `src/game/ui/IconFactory.ts` / `src/game/ui/CardStudio.ts`, then post-processed (ink lines,
     bloom, grade, paper).
   - If something truly cannot come from 3D, it must be beautiful, detailed and polished 2D art, never a mess.
   - Typography (Alagard text) is the only thing drawn directly.
   - Exception: game UI and item art is medium-resolution, hand-drawn-feel stylized art (see art direction below).
3. **No 2D eyes.** Eyes are modelled, realistic eyes. Exception (user's latest note): Thoth has tiny 2D pixel dot eyes (one pixel, very cute).
4. **Beautiful, detailed, polished, alive.** If a piece looks lazy, cheap or messy, it is wrong: redo it.
5. **No churn — credits are precious.**
   - Never remake or redesign a model or feature that is already good unless the user asks for that specific thing.
   - Plan first, then get it right in one or two passes, with few screenshots.
   - Finished, approved work (e.g. the tortoise shopkeeper, the sandworms) is frozen.
6. **Never use emoji. Ever.** Not in game text, UI, buttons, toasts, code, comments, docs, commit messages or
   replies. Use words, Alagard typography or real 3D/sculpted art instead.

## Current art direction (latest user notes win)
- Lighting (latest note): detailed, realistic light with an anime-painted feel and only a subtle cel ramp (soft GI-like
  fill, AO, rim light, atmospheric depth); thin, light ink lines. Bright, clean UI. "Lighting 100× better, super realistic and anime-painted".
- World not cartoony. Sundown (latest note): a skeletal scorpion-man revenant cowboy remade by Serket: a fully
  animal skeletal scorpion head (carapace, modelled median eyes, chelicerae clamped with a stylish polished iron bear-trap grille),
  hat, no glasses (cool confident eyes), long curly hard-rock hair, cigarette with pixel smoke; two arms only (user's latest note): one bony humanoid
  gun arm and one big scorpion claw arm, the claw is his melee attack (no kicking); segmented bone scorpion tail with a green venom stinger; bone-chitin
  carapace over an exposed ribcage. Cool and heroic, not scary: clean polished bone, no gore. About 1.6 m, a little
  cartoony (about 5 to 5.5 heads), lean and wiry, never fat or squat. Lore bible: docs/LORE.md.
- Codex is now Thoth's Hall: Thoth is a tiny, very cute ibis-headed god, 10,000 years old but talks like a child,
  collects creatures. Latest note: Thoth is lower resolution but more stylized, like a real animated character, with
  simple 1-pixel 2D dot eyes; cool, funny and alive. His hall is a beautiful library run by worm librarians (bookworms): real eyeless earthworms with physics bodies.
- Very high voxel counts everywhere. Fluid, procedural animation.
- Enemy skill names reference Rolling Stones / Guns N' Roses / Beatles songs.
- HUD (newest user note, overrides older HUD notes): never use circles anywhere in the game UI (no round medallions,
  rings, discs or coin rims); use angular, Egyptian shapes (cartouches, stepped pylons, obelisk tips, lotus capitals,
  winged frames). The whole HUD is one connected, cool, interactive set of Blender-built pieces, not scattered
  badges. No pillar/column HUD. Top right shows only the dawn countdown (with the soul hourglass), no day/wave
  plaque. Health (latest note): a heart, modelled beautifully in Blender, on a soul-liquid vessel; stamina is a big,
  obvious Egyptian-myth piece (Serket's venom tail). Never any old low-res, chunky, lazy pixel art anywhere.
- UI (older note): the lower HUD stays live 3D: big revolver bullets on top of the
  tarot card pile, the tarot cards (the ultimate is one of the cards). The soul jar is removed. Health is a soul vessel with swimming soul liquid and particles; stamina is a poison-green
  liquid vessel with particles (jumping, surfing, shooting and skills spend stamina). The day timer uses the loading
  screen's hourglass with soul particles. No lazy filler assets (random campfires and the like). Never replace those with 2D,
  but draw them low-res, flat-shaded and outlined so they read like 2D icons that still turn and move in 3D: 2-4x coarser
  chunky voxels, flat colour with one soft shade step (no specular or bloom), a crisp dark ink outline
  (`src/game/ui/HudFlat.ts`).
- UI and items (newest user note, overrides older UI notes): no lazy low-res pixel art, ever. All 2D UI, consumables
  and item art is medium-resolution, detailed, stylized art with a hand-drawn feel (inked contours with varied
  line weight, hatching, painted shading, paper grain); never generic or "AI slop". User loves the ink effect, and
  it must still read a little pixel art: ink and hatching laid on a visible medium pixel grid (crisp nearest-neighbour
  pixels, about 2-3 screen px each, limited palette), never low-res or blurry. Most items and UI are full
  interactive 3D scenes and should impress: the ledger opens Thoth's Hall, where your soul books open on a lectern to
  show your stats (click, flip, inspect). The shop is a much bigger scene and a bigger part of the game. Screens carry
  far less text: show things with art and 3D, not paragraphs. The game must be super replayable.
- All spoken dialogue and story text is floating 3D text in the world (FloatText3D), never 2D boxes or balloons.
- Combat and feel (newest user note): all animation is physics-based (active ragdoll, secondary motion, hit
  reactions). Enemies have gore: limb loss, ragdoll deaths, stylized voxel gore (Sundown himself stays clean bone).
  Right-click aims: weak points light up on enemies, time slows a little, and stamina drain grows the longer you
  hold it. Guns can fire explosive bullets. Active abilities are cooler and more useful, with no cutscenes.
- Cave (newest user note): must look hand-built and crafted, not procedural mush.
- Cards and UI (newest user note, overrides older UI notes): every tarot card's art is remade super cool and
  cinematic, like a movie poster: dramatic posed 3D scene, low or hero camera, rim and volumetric light, depth of
  field, film grade, then the ink pass. All UI (main menu, HUD frames, panels, buttons, plaques, card frames,
  pause, results, settings) is remade absolutely beautiful, with its frames and pieces modelled in Blender (headless
  `bpy`) as rugged, ornate, hand-crafted 3D assets (glTF, crisp pixel-art textures), not flat canvas frames.
- Main menu (newest user note): a new, cinematic scene with a cooler, dramatic camera angle, stylish and
  interactive like a slick action-RPG menu (original, not a copy): menu choices read as revolver bullets, with
  drifting gun smoke, muzzle flashes and live reactions to hover and click.
- Shop (newest user note): a full, rugged, weathered model built in Blender (headless `bpy`, pip wheel), exported
  as glTF with crisp pixel-art textures so it matches the game's look.
- Voxel models and environments carry detailed pixel-art surface textures (PixelTex), subtle and crisp.
- Voxel scale follows object size (newest user note): small things (items, creatures, faces) use fine voxels; big
  things (buildings, ruins, rock walls, large props) use bigger voxels and get their detail from beautiful, real,
  hand-crafted-looking pixel-art textures (bricks, planks, carvings, weathering, moss, hieroglyphs), not from more
  geometry. Textured surfaces should look like detailed pixel art, never flat or noisy.
- World: near terrain, ruins and buildings read as big blocks with crisp pixel-art textures; procedural rock formations.
- Plants (latest note): super detailed voxel art, or true 3D plants built from many small 2D pixel-art leaf cards
  arranged in 3D on modelled stems and branches (cattails: 3D stems with 2D leaves). Never a single flat billboard or
  plane. Bushy, detailed, wind-swayed. Water and oases are beautiful, with water physics.
- No low-res 2D sprite coins, bullets or particles: bullets/projectiles are small voxel models, coins are spinning 3D
  voxel coins (coins are the only drop), particles are realistic (soft volumetric dust, sparks, spray). More motion blur.
- Text: much less glow. Important text is 3D, crisp, readable, interactive, with a highlight. Paper physics is calm.
- Every human (cinematics and world) is a fully black, featureless shadow figure.
- Theme: tarot plus Egyptian gods and real Egyptian stories; music references (Rolling Stones, Guns N' Roses, Beatles,
  Metallica and other classic bands) in cards, items, bosses, upgrades, quests and NPCs; Stardust Crusaders homages
  only as original nods (coffee gum, a scruffy terrier dog NPC), never copies. Days with several waves; nights harder.
- Guns: very high resolution models.
- Model details: `src/game/models/CONTRACT.md`.

## Workflow
- Develop on branch `claude/awesome-gates-xl4c4a`. Commit with clear messages and push there; no PRs unless asked.
- Type-check: `npx tsc --noEmit`. Build: `npx vite build`. Headless check: `node tools/play.cjs <url> ...`
  (dev server on :5174).
