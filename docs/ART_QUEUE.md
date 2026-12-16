# Art reset queue

The user's verdict on the earlier art: "no soul, over-complicated, ugly, bosses must feel like bosses". Later notes:
"the whole game", "a lot more textured and detailed", and "weird, not detailed enough".

How each item is done:
- One agent at a time.
- Use the SDF sculpt kit (src/game/models/enemies/sdf.ts, nile/sdfBoss.ts, enemies/khonsuHD.ts).
- Follow the CONTRACT.md art rules (rule 4: rich designed texture).
- Iterate visually, with at most 6 screenshots.
- Run the fight harness, and get tsc to 0 errors.

Sandworms are frozen: ask the user before touching them.

## Done
- Sethos 1-3
- Pharaoh
- Dust Marshal
- Beetles colossus and band
- Sunroller and its ball, with a texture pass on all of these
- Sphinx
- Sebekhotep
- Admiral Apis
- Thornback
- Olm
- Anubis
- Khonsu avatar and hand
- Oasis King
- Master of Puppets
- Ironclad
- Rolling Stone
- Big Bertha
- Ra, fire falcon and vulture
- Undead: mummy, bandage whipper, husks, curse priest (later: finer head grid, priest eye glow)
- Jackals + Nile soldiers (later: baboon muzzle, hippo grid, busy usekh stripes)
- Skeleton outlaws, 10 types (later: poncho reads as a shield from the front, airy tumbleweed)
- Critters: dune worm, thorny devil, ruin spider (later: devil spines stepped, worm eye bloom, spider palps crowd face)
- Rain frogs, moth, wig, oasis croc, catfish, flytrap; wolf and snake under budget (later: headless check of frogs/moth/snake after the last fix, thin spines shed loose voxels)
- Myth folk: Bes, Taweret, Hathor, Khnum, Isis, serpent, terrier Mojo (later: serpent beard reads as a droopy blue tube; tokens still use per-voxel noise)
- Cave: bat, goblins, crystal crab, bomb and golden scarabs, cave props (later: golden alpha coin sack reads like a vase, plain bat arm membrane)
- Nile fauna: tigerfish, piranha, perch, catfish, puffer, crocs (lurker, roller, war croc), hatchling, nest
- Cleopatra set: lion, lioness, shadow guard, veiled Cleopatra, royal barge
- Creatures: meerkats and Beatle meerkats, warren, jerboa and pup, toads, camel, sand hippos, heal cacti (later: colony scene not run in game)
- Polish: Mark linen seams, Serket avatar eyes, scorpion girl eye depth
- Environment passes 1-2: storm walls, night sky and moonlight, sand grain and ripples, cracked rock ledges, Nile water ripples, cave light pools (later: day sand still plain; player sometimes renders as a translucent white ghost in play; unidentified pale boxes seen once on the Nile; cave still dark)
- UI pass 1: ledger on the pixel kit, hourglass hides in cinematics, toast wrapping, crisp text, marker vs tips (later: Thoth Hall unreviewed headless; calm-HUD pass done: one banner, 2 toasts, trail notes in the ledger)
- Cinematic sets: domain fossil relics and shafts, tomb guardian poses, obelisk shards and hall light, cold-open and bench framing, four-arm text purged (later: Anubis scale pans coarse; cold-open and thinned domain shafts not seen on screen)

## Next (in order)

**A. [done] Ra, fire falcon and vulture** (src/game/models/enemies/ra.ts, `fireFalconRig`, enemies/vulture.ts)
- Ra: the head is a small owl face lost under the sun disc; the plumage and armour are uniform noise; the lower body is weak.
- Fire falcon: the wings are flat planks and the body is a lump.
- Vulture: the wings are planks and the body is a white ball.

**B. [done] Undead**
- mummy (enemies/mummy.ts): box head with square eyes and box-tube limbs, the laziest silhouette.
- bandage_whipper (variants/humanoids.ts): another box head.
- husk and husk_alpha (enemies/husk.ts and real/husk.ts): brick skull, and a muddy monochrome that vanishes on sand.
- curse_priest (enemies/cursePriest.ts): generic toon skeleton with a box head.

**C. [done] Jackals and the Nile soldiers**
- jackal and jackal_archer: muddy purple-black, box snout, stiff.
- nile/soldiers.ts: wolf, jackal spear, baboon, ram, hippo, falcon. The hippo and falcon heads need rebuilding.

**D. [done] Skeleton variants** (variants/humanoids.ts)
- Bomber husk, cactus husk, dung skeleton, mariachi, sharpshooter, shotgunner, tumbleweed bandit and lasso rider, plus outlaw_rider (enemies/outlaw.ts) and gunslinger.
- Brick skulls and mannequin poses.
- The tumbleweed is a rope mess, and the flies are floating cubes.

**E. [done] Critters**
- Dune worm (real/worm.ts): a ribbed burrito; give it a petal maw.
- Thorny lizard: a pale pancake.
- Ruin spider: a fuzz cloud; give it jointed legs.

**E2. [done] Remaining critters**
- Rain frogs (mama, baby, moth, wig), oasis croc, catfish, flytrap: review and rebuild if lazy.
- Sand wolf (74k, alpha 121k) and bell snake (108k, alpha 112k) are well textured but over budget: bring to 40k/55k.

**F. People and the hero**
- Myth folk: Bes (lion face, plume crown), Taweret (a hippo head modelled as a head) and the terrier (scruffy, with a patch, upright ears and a fringe).
- Sundown: the user rejected the head/colour polish (reverted; do not redo it). Latest note: two arms only, one bony human gun arm and one scorpion claw arm; the claw replaces the kick as his melee attack. Everything else stays as it was.
- Mark: a polish pass.

**G. Families not yet covered** (one agent each, in order)
- G1. [done] Cave: bat, goblin, goblin slinger, crystal crab (+v1, alphas); bomb scarab and golden scarab (registryVariants); cave crystals, stalactites, stalagmites, mushrooms.
- G2. [done] Nile fauna (registryNileFauna): tigerfish, piranha, perch, catfish, puffer, crocs (roller, war croc), hatchling, croc nest.
- G3. [done] Cleopatra set (registryCleopatra): lion, lioness, guard (shadow figure rules for humans), Cleopatra, barge.
- G4. [done] Creatures and NPCs (registryCreatures): meerkats and stall/warren, jerboas, toads, camel, sand hippo, heal cactus. Tortoise shopkeeper and turtle house are frozen; Thoth is per the user's latest note, do not touch.
- G6. [done] Serket Codex avatar (characters/serket.ts): still a rounded-box toy scorpion; rebuild as a real sculpt.
- G5. [done] Mark polish; Serket and the scorpion girl review.

**H.** [done] Review the environment (terrain, buildings, ruins, rocks, props, water, sky and lighting) and every UI screen, then fix.

**I.** [done] Cinematic sets: tomb, domain, backstory camp, menu ruin and Anubis hall.

**Then:** a low-res playtest mode with full play-through fix passes, feel tuning, a calm HUD, cutting or finishing half-done features, and performance.

Known bug for the fix pass: rank-up FX logs a NaN geometry error in SerketSpirit.ts LightSigil (seen at Nile wave 99 when Ra's arrival clears the horde).

**Playtest pass 1 [done]:** fixed the white ghost player, the pale slabs (near-camera text), NaN guards, the double boss spawn, cancelled boss moves, the card picker during death, and the camera sinking under dunes. Added `?draw=N`. Open: the in-run cave trip and return is untested; the shop was not hand-played; the Nile is heavy (1315 draws, 10M triangles); hot spots are terrain chunk meshing, updateMatrixWorld and particles.
**Perf pass [next]:** Nile and cave draw calls and triangles (LOD, instancing, crowd merging), terrain meshing time; then the in-run cave round trip and a hand-played shop.
**Perf pass [done]:** Nile w99 draws 1575 -> 466; frame about -16% Nile, -15% desert, -25% cave. Tris still about 12.6M at Nile w99 (about 100 near foes at full detail, kept on purpose).
**Playtest pass 2 [done]:** no perf regressions; unpicked rank-up cards now survive the cave trip; the card picker waits for the shop and its modals. Open: shop price tags cluster at low resolution; `enemies.spawn` accepts non-finite positions.
**Leftovers [done]:** shop tags never overlap; spawn guard; Anubis pans hammered bronze with chains and a sculpted Ma'at feather; serpent postiche beard; Beetles band 214k.
**Env pass 3 [done]:** sand ripples with lit and shadow sides, coarse-sand bands, no confetti; cave readable (brightness 51 -> 72, near-black 23% -> 4%). Open: near ground looks soft (likely depth of field); the claw is hidden from the play camera.

## UI and item overhaul (newest user note; one agent at a time, in order)
User: consumables and UI need a big fix. Medium-resolution, detailed, stylized art with a hand-drawn feel, never low-res, never AI slop. Most items and UI are interactive 3D scenes. Ledger opens Thoth's Hall, where your soul books show your stats. A much bigger shop that is a bigger part of the game. Far less text. Super replayable.
- U1 [done: ItemArt.ts inked plates, InkPanel.ts frames, UiLayout no overlaps, uiScale; open: gear pieces like pauldrons read blobby] Item art pipeline: medium-res (about 128-192 px) hand-inked renders of the real 3D item models (IconFactory + an ink/hatch/paper post pass), used for every consumable, gear item, shop ware, pocket slot and reward; retire the low-res hand-pixel sprites (HudSprites, ShopIcons, PixelUI symbols) and redo the 2D UI frames (plank, plaques, toasts, prompts) at the same medium-res hand-drawn standard.
- U2 [done: TAB / tin star / hub Tab fly into the hall (kept per ride); scenes/thoth/SoulBook lectern + one soul book with six chapter ribbons, hand and key/pad page turns, lifted entries, raised creatures; SoulPages vellum spreads; meta/SoulLog keeps rides; old 2D ledger retired] Ledger -> Thoth's Hall soul books: clicking the ledger flies into the hall; your soul books open on a lectern; stats are illustrated pages you flip and inspect (run history, kills as creature plates, guns, cards, records); worm librarians fetch the books. Thoth stays frozen.
- U3 [done: ui/bazaar/Bazaar.ts + BazaarSet.ts anchors (glTF drop-in via BAZAAR_SET_URL), run/BazaarStock.ts, save.bazaar] Shop overhaul: a much bigger walkable bazaar with several stalls (guns, consumables, curios, tarot, specials), wares you pick up and inspect in 3D, rerolls, haggling, shop events and stock that grows with progress; more shop moments in a run. The tortoise shopkeeper stays frozen (placement only).
- U4 [done: run/Omens, Routes, Synergies, RareEvents, Replay; meta/Replay; Heat 1-10, daily seed; open: omen/route HUD marker, blood moon reuses last boss, balance via real play] Replayability: run omens/modifiers, branching routes, build synergies, rare events, unlockable stalls and wares, ascension tiers, daily seed; audit existing meta (Unlocks, Research, Missions) and fill the gaps.
- U5 [done: Save Hints first-visit counts, glyph key straps, OmenBadge + hold-O peek, fork sign layout, omen card ink lines; over 60% fewer words] Text diet: audit every screen and cut text hard; replace with art, icons and 3D; tooltips only on focus.
- U3b [done: shack, 3 facades, 2 lookouts, 5 landmark ruins at 1/6-1/5 m; SIDING, TRIM, TIN, ASHLAR, MUDBRICK, glyph band tiles; 1.57M -> 388k tris] Size-based voxel scale + beautiful pixel-art textures: buildings, ruins, rock walls and large props switch to bigger voxels with rich hand-crafted pixel-art surface textures (bricks, planks, carvings, hieroglyphs, weathering, moss); smaller props keep fine voxels; recover the triangles saved for detail elsewhere.
- G1 [done: combat/WeakPoints.ts, player/BlastRounds.ts; open: amber weak-point glow not re-shot] Combat feel: right-click aim (weak points glow, slight slow-mo, escalating stamina drain), explosive bullets, active abilities cooler and more useful with no cutscenes.
- G2 [done] Physics-based animation: active ragdoll hit reactions, ragdoll deaths, limb loss and stylized voxel gore on enemies; secondary motion everywhere.
- E4 [done: CaveGen authored rooms (entry hall, hub, lake hall, mine alcove, crystal alcove, timbered drift) with faceted walls of terraced strata beds, a raised ledge, paved spine path, sand drifts and talus at wall feet, sheer lake shelf; models/cave/set.ts tomb portal (new PX.HIERO hieroglyph skin), fallen column, ledge shrine with offerings, mine timbers + lantern, rimstone pool with water, root curtains, strata stacks, rubble; one keyed light per area (layout.keys); draws +5-9%, tris -7-9%; polish: cave-only PX.CAVE_SIDE/CAVE_TOP/CAVE_FLAG tiles (bedded rock, broken slabs, irregular flagstones; Terrain cave mode, damp foot), paneled vault with lips and stalactite bosses, raw drift walls, dirt floor and wagonway, gour-terrace rimstone, tomb spill and gilt glints; open: set models add about 1.8 s to the first cave build, the vault still reads as 1 m blocks up close] Cave hand-built: crafted rooms, set pieces, deliberate rock shapes, not procedural mush.
- S2 [done] Shop rebuilt in Blender (pip bpy 5.3 available, Python 3.13): rugged weathered model, glTF, pixel-art textures.
- C1 [done: 42 poster shots, film finish, sliced bakes, IndexedDB cache; open: dungcrown pale, venom sky greenish, gun card lamp glare, pause hub and soul pages bake blocking] Cinematic card art: remake every tarot card picture as a movie-poster shot (posed rigs, hero camera, rim/volumetric light, DOF, film grade, ink pass); Blender-built card frame.
- [done] UI6 Blender UI kit + full UI remake: menu scene, HUD frames, panels, buttons, plaques, pause, results, settings; ornate rugged 3D pieces modelled in Blender (glTF, pixel-art textures). Done: kit tarot frames on all cards, ornate pile backs, baked kit HUD (draws 100->69), live 3D pause/settings boards, gilt-stone results, kit shop overlays, warnings, seals, quest plaque, loading frame. Open: bazaar prop tarot card, wanted-poster stat text small, quest lines crowd left HUD at 1280.
- [done] UI7 boss bars (themed slim casing, animated finials, no portrait), left HUD rework, cinematic revolver-cartridge main menu, cloud-and-sun Logo3D, card back, kit key caps, Hall/hub/gunsmith/meerkat/loading/stamp/QTE on kit. Open: bazaar arcana card unseen in place, gunsmith panel unseen at rest, Choice heading unseen.
