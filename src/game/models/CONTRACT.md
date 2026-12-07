# Voxel model contract (dustUP)

All models are built with `src/engine/voxel/VoxelModel.ts` (DSL), colors from
`src/engine/voxel/palette.ts`, and rigs follow `src/engine/voxel/Rig.ts`.

## MOST IMPORTANT RULES (user, permanent — see /CLAUDE.md; they override everything below)
1. **Never use lazy, ugly, simple shapes** (plain spheres, boxes, cylinders, cones, rings, flat quads) for any model, prop,
   creature, effect or HUD piece. Every shape feels organic and hand-sculpted; anything that moves has a rig.
2. **Never hand-draw 2D art in code.** No canvas-primitive pictures (motifs, icons, portraits, card scenes, posters,
   backdrops). 2D art = a real 3D scene of game models photographed through IconFactory / CardStudio + post-processing.
   Typography is the only thing drawn directly; anything else 2D must be beautiful and polished, never a mess.
3. **No 2D eyes** — modelled, realistic eyes.
4. Beautiful, detailed, polished, alive. Lazy-looking work is wrong.

## Character and boss art rules (user, latest: "make bosses feel like bosses, no lazy work")
Every artist checks a character or boss against these before it ships.
1. **Boss scale.** A boss stands at least 2.2x the hero, so 3.6 m or more (Sundown is 1.64 m). Gods and finales are
   5 m or more. Colossi are sized as designed. Build the rig at its true size, so the in-game boss scale stays 1.
2. **Strong silhouette.** Pose it heroic or menacing, never a mannequin T-stance. Give it weight, a wide stance and a
   forward lean (head pushed forward, knees soft, arms off the body). Read the black silhouette first.
3. **The head is the focus.**
   - Build a big, readable skull: brow, cheek, jaw and snout planes you can name.
   - Eyes are modelled, visible, with a light catch or a glow, and value contrast against the face.
   - Never hide the eyes under a hat brim. Never put black eyes on a black face.
4. **Three designed shapes, not noise.**
   - Two or three big shape ideas per character.
   - A limited palette: 3-4 main colours plus one accent.
   - Clear value groups (light, mid, dark).
   - Surface detail comes from large painted shading (plane-grouped tones) plus rich, designed surface texture
     on every material (user's latest note: "a lot more textured and detailed"; flat untextured areas look lazy):
     scales and scutes, chitin striae and pitting, hide wrinkles and fur tufts, hammered or engraved gold, stone
     bedding and chisel marks, fabric weave, pleats and stitching, leather grain, rivets, painted glyph bands.
   - Every large flat-coloured area must carry a pattern that follows the form: no blank plane over about 6
     voxels across.
   - Texture is structured and crisp, 2-3 tones per material, never random per-voxel speckle or confetti noise.
5. **Organic construction.** Tapered, curved limbs and muscle masses blended smoothly (SDF smooth unions or
   equivalent), never stacked boxes or beads on a string.
6. **One cast, one style.** Every form of a character shares one grid density (voxels per body height) and one
   finish. Sculpt it once and scale the rig's voxel size per form, rather than mixing a toon build with an HD build.
7. **Budget.** Keep a boss under about 220k triangles. Leave parts solid: a hollowed part keeps sealed cavities whose
   walls the mesher still turns into hidden triangles.

Reference build: `enemies/sethos.ts` (Sethos, all three forms); the same method in `enemies/bossHD.ts` (Pharaoh, Dust
Marshal).

## STYLE v2 — THE ONLY ART RULES (user, final: "forget my old rules, make it just look good, human made, stylized")
Reference the user gave: a polished cartoon voxel skeleton (MagicaVoxel-style). Big rounded-blocky skull, about 28% of
body height and as wide as the shoulders. Large square dark eye sockets, a small nose hole, a grin with a clean row of
teeth. Thin bone limbs with knobby joints, chunky blocky hands and feet, a clear rib cage (separate rib rows with gaps)
and a chunky pelvis. All in one warm cream bone colour with soft shading. Aim for "Hytale / Minecraft-Dungeons polish".
Every old note about resolution, the pixel-art pass, ramps, outlines, textures, realism and "no round shapes" is VOID.

**Look**
- Should read as hand-made by a professional voxel artist. Every voxel is deliberate. Clean, readable, appealing,
  charming. Silhouette first.
- Cartoon proportions for every humanoid except Sundown (realistic, see `characters/` below): big head (crown to chin ≈ 28–30% of body height), short torso, slim limbs,
  chunky hands and feet/boots.
- Shapes: clean boxes plus stepped bevels. Round forms (skull dome, barrels, hat crowns) are fine as clean, symmetric
  stair-stepped silhouettes. No random bumps, jitter or noisy geometry.
- Author directly on the final grid. **No resampling or downsampling conversions, and no automatic texture/shading
  passes.** Delete those pipelines from your module.
- Colour: small palette. Each material gets base + shade + highlight (+1 accent). Mostly flat colour regions with
  hand-placed shading (slightly darker undersides/recesses, an optional highlight row on top edges). No random
  per-voxel noise or dithering. Surface texture (wood grain, rust, weathering, paint wear, stone bedding) comes from
  the material library `src/game/models/materials.ts`: few tones, features running along the grain so the mesher
  still merges long runs. The renderer's AO and lighting do the rest.
- Palette: warm, stylized, slightly saturated (cartoon western/Egypt), not gritty. Bone `#f2dcb4` / shade `#d6b78a` /
  highlight `#fff1d6`; socket dark `#4a2c1a`. Shared ramps live in `src/game/models/style.ts` (`TOON`) — use them.
- Details: few, bold, meaningful, readable at 15 m (hat band, buckle, bandana knot, stitches as 1-voxel lines, rivets).
  Max ~4 accessories per character. No clutter.
- Glow: none, except tiny accents (fuse spark, a rune line).

**Faces**
- Eye sockets with dark walls. **No 2D eyes (user rule)**: the `eye_l`/`eye_r` parts are modelled eyes (glowing ember
  pupils / realistic eyeballs) that the engine renders as real geometry; pivot at the socket centre, +Z out of the face.
- Expressions: `jaw` angle + `brow` angles (+ eye part scale/rotation).

**Scales** (one family look)
- Humanoids (Sundown, all humanoid enemies/variants, merchant): **1/30 m**.
- Pinch, small hand items/attachments: 1/48.
- Guns (six-shooter, coach gun, Thompson, their attachments and hand items): sculpted in design cm, built at
  1/512 m (six-shooter) and 1/384 m (long guns), plus a half-resolution `lo` stand-in that Weapons swaps in only
  while an HD voxel is sub-pixel. Every component is its own rig part. See `characters/gunkit.ts`.
- Boards: 1/32.
- Scarabs: 1/30.
- Camel: 1/24.
- Giant scorpion, vulture: 1/24.
- Big Bertha, Anubis: 1/20. Serket avatar (`characters/serket.ts`, SDF critter kit): body and crown 1/32, tail 1/28, pedipalps 1/27, legs 1/23, eyes 1/64.
- Sunroller (`enemies/sunroller.ts`, SDF kit): 1/34 at its true size (4.6 m long, about 3.9 m to the horn tines,
  bigger than its 2.72 m sun ball at 1/30). Legs are `leg_*` (coxa and femur) > `tib_*` (tibia and tarsus);
  `meta.hit` and `meta.reach` (how far the clypeus reaches in front) drive `Sunroller` in bosses/Minibosses.ts.
- The Beetles (`enemies/music/beetles.ts`, SDF kit): the band at 1/46 (2.6 m scarab-headed musicians; `meta.hipY`,
  `sitDrop`, `lieY`, `hit`), the colossus at 1/22 (about 10 m to the top of the sun disc; `meta.hit`).
- Pharaoh (4.8 m) and Dust Marshal (4.0 m to the hat crown, all three tiers): each sculpted once on a 1/46 design
  grid (`enemies/bossHD.ts`, the SDF kit in `enemies/sdf.ts`); the rig's voxel size scales it to its true height
  (about 1/43 and 1/44), so the in-game boss scale is 1.
- Sethos (all three forms): sculpted once on a 1/48 design grid (form-1 metres). The rig's voxel size is scaled per
  form to its true height: 1/44.8 at 4.8 m, 1/36.8 at 5.9 m, 1/18.8 at 12 m.
- Sandworm: 1/12.
- Props: small/medium (crates, barrels, cacti, rocks, skulls, furniture) 1/20. Buildings & landmarks 1/10–1/12.

**Standard toon humanoid layout** (voxel units at 1/30; origin ground, faces +Z). Everyone uses it so animations match.
Deviate only for a character's identity (jackal taller, mummy hunched, Anubis/Sethos scaled up):
- sole y=0, ankle 3, knee 12, hip joints y=20 at x=±3, pelvis 18–23, waist 24, chest 25–34, shoulders y=32 at x=±7.
- neck 34–36, head 36–52 (16 tall, 15 wide, 14 deep).
- Elbow y=25, fists at y≈14–18 (shorter cartoon arms; `JOINT` in `src/game/models/toon/humanoid.ts` holds the
  exact numbers and is the source of truth). Boots/feet 6–7 long, 4 wide, 4 tall.
- Total ≈ 52 voxels = 1.73 m (+ hat). `meta.height` etc. must match.

## STYLE v3 ADDENDUM (user, latest) — realistic creatures + Khonsu + ruined hideout
Humanoid skeletons, outlaws and NPCs stay STYLE v2 cartoon. These are the exceptions:
- **Husk (bring back the old design) and every bug: scarab, bomb scarab, golden scarab, giant scorpion, Big Bertha,
  Sunroller.**
  - Restore the earlier pre-v2 designs the user liked, then push them to **super detailed and realistic**.
  - Use anatomically convincing segments, chitin plates, joints, hairs, mandibles and dried skin.
  - Natural palettes. Tasteful per-voxel variation and texture are allowed again for these.
  - Higher resolution: 1/40–1/48 for the husk and small bugs; 1/30–1/36 for giant ones.
- **New creatures: the sand wolf (and its alpha) and dune worms (and their alpha).**
  - Realistic and detailed.
  - Rigged for super fluid procedural animation: many joints, see the part names below.
- **The first boss is the Avatar of Khonsu:**
  - A towering mummy (~3 m) with a crescent-moon scythe, a lunar crown and moon-silver and gold jewellery.
  - In its last phase a giant hand of Khonsu descends from the sky.
  - Epic, highly detailed, not chibi.
- **The hideout is now a small ruined outpost:** messy, props everywhere, with a cinematic camera.

**Part names for the new rigs**
- **Wolf (quadruped):**
  - `hips` (root) → `chest` → `neck` → `head` → `jaw`.
  - Legs: `leg_fl` → `shin_fl` → `paw_fl` (same for fr, bl, br). Front legs parent to `chest`, back legs to `hips`.
  - Tail: `tail1` → `tail2` → `tail3` (parent `hips`).
  - Also `ear_l`/`ear_r`, `eye_l`/`eye_r`.
  - Faces +Z. `meta.height`, `meta.radius`, `meta.length`.
- **Dune worm:**
  - `head` (root, with `jaw_t`/`jaw_b` mandibles or a petal maw) → `seg1` … `seg12`, each parented to the previous, with a
    tapering tail.
  - `meta.segLength` (m) and `meta.radius`.
- **Khonsu hand:** `palm` (root, wrist at the origin, fingers pointing +Y). Fingers `f1_1`→`f1_2`→`f1_3` … `f4_*` and thumb
  `t_1`→`t_2`→`t_3`, each pivot at its knuckle.

## Conventions
- Rig origin = ground between feet. Y up. **Faces +Z.** Character LEFT = +X, RIGHT = -X.
- `pivot` = joint center in the part's own voxel coords. `attach` = where that pivot
  sits in the parent's voxel coords (root part: rig space, origin on ground).
- Rest pose: arms hang straight down (slight A-pose ok), legs straight down.
- Static models return `{ model: VoxelModel, voxelSize: number }` with pivot 'bottom'
  (center of XZ, min Y) unless stated otherwise.
- Scales and look: see **STYLE v2** at the top. Everything below it is technical API only.

## Humanoid part names (all bipeds)
`pelvis` (root) → `torso` → `head` (→ optional `jaw`, `hat`), `arm_l`/`arm_r` (upper arm, pivot at shoulder)
→ `fore_l`/`fore_r` (forearm + hand, pivot at elbow); `thigh_l`/`thigh_r` (pivot hip) → `shin_l`/`shin_r`
(shin + foot, pivot knee). Optional: `coat` (coat tails, parent pelvis), `tail`, `cape`, `weapon`, `shield`, `gun`.
Sockets: `hand_r`, `hand_l`, `head_top`, `back`, `shoulder_l`, `shoulder_r`, `hip_r`, `chest`.
`meta.height` (m), `meta.radius` (m, body hit radius).

## Scorpion part names
`body` (root), `tail1`…`tail5` chain, `stinger` (parent tail5), `arm_l`/`arm_r` (pincer arms),
`pincer_l`/`pincer_r` (movable claw jaw), `leg_l1`…`leg_l4`, `leg_r1`…`leg_r4`.

## Beetle part names
`body` (root), `head`, `leg_l1`…`leg_l3`, `leg_r1`…`leg_r3`, `wing_l`, `wing_r` (elytra).

## Bird: `body` (root), `head`, `wing_l`, `wing_r`, `tail`.
## Camel/quadruped: `body` (root), `neck`, `head`, `leg_fl`, `leg_fr`, `leg_bl`, `leg_br`, `tail`.
## Sandworm: `head` (root, maw), `seg1`…`segN` chained, each parented to the previous.

## Required exports
### characters/ (registryCharacters.ts)
- `skeletonCowboyRig(look: CowboyLook): RigSpec` — `CowboyLook { hat: HatId; outfit: OutfitId }`
  - `HatId = 'stetson' | 'duck' | 'sombrero' | 'nemes' | 'tophat' | 'bandit'`
  - `OutfitId = 'bare' | 'punk' | 'duster' | 'poncho' | 'vest' | 'sheriff' | 'pharaoh'` (`punk` = the biker-jacket default look)
  - Sundown is the HD build (`characters/sundown.ts`, 1/122 m) with REALISTIC adult proportions (user note,
    overrides the cartoon humanoid layout for him only): about 7.4 heads, 1.76 m to the crown (1.81 m with the hat), legs half his height,
    arms to mid-thigh, a real neck, man-sized hands and boots. Shapes are still authored on the legacy design grid;
    each body part is rasterised through a `Warp` (sculpt.ts) onto the realistic figure, and the head family (head,
    jaw, eyes, brows, hat, hair, mask, glasses) is unwarped. Joints/sockets go through the same warps, so read heights
    from `meta` (hipY, kneeY, shoulderY, hatTop, chinY...) and positions from sockets/nodes, never from constants.
    Rocker additions (user note, latest; the old design otherwise stays): long, voluminous curly late-80s hard-rock
    hair from under the hat past the shoulders (four sway chains `hair_l`, `hair_r`, `hair_bl`, `hair_br`, each + `2`;
    on the rotted side only from behind the bare temple), and a cigarette (`cig` part on the jaw, clamped in the bare
    teeth; `cig_tip` / `mouth_corner` sockets, `meta.smoke`, `CigSmoke` pixel smoke). His mouth and lower jaw are an iron
    BEAR-TRAP JAW (user note): rusted forged arcs with interlocking serrated teeth, hinges with leaf springs and rivets
    bolted into the skull and cheekbones, the living left cheek stitched to the iron, a chain under the chin. The upper
    arc is forged into `head`; the lower arc is the `jaw` part, pivot on the hinge axis (positive x opens it).
    `meta.trapJaw` makes PlayerAnim snap it shut with an overshoot clack on kills and the reload close, and chew when
    idle. The face mask is gone: the bandana is worn round the neck (`look.mask === true` raises it to a neck gaiter
    under the iron jaw).
    `meta.toon = 1` switches on PlayerAnim's cartoon layer (`meta.stanceWide` its extra stance), `meta.cam` fits the
    follow camera, `meta.hatGrip` is the brim grip. Pinch's perches: empty sockets `perch_hat` (hat crown),
    `perch_eyeL` / `perch_eyeR` (eye sockets; the right one is the bare skull socket) on `head`, +Z out of the face;
    `getPerchAnchors(root)` returns them by exact name.
    SCORPION REVENANT (user note, latest): Serket's curse has grown a scorpion skeleton into him. A little cartoony,
    lean and wiry: 1/96 m grid, about 5.3 heads, 1.59 m to the crown (1.65 m with the hat), a keyed V-shaped trunk warp.
    A rigged bone scorpion tail from the lower spine over the left shoulder: `tail1`..`tail5` (parent pelvis, chained)
    and `stinger` (iron-ringed telson, glowing venom tip), socket `tail_tip`, `meta.tail.parts`; PlayerAnim curls,
    flicks and whips it, jabs it on `melee` / `counter` (`tailJab`) and snaps it on kills (`tailSnap`). Chitin plates
    over the sternum and collarbones, segmented pauldrons, bone-and-chitin gauntlets with serrated pincer spurs,
    median-eye beads on the brow, chitin ridges on the bare temple. Pinch can also perch on the tail (`perch_tail`
    on `tail4`; `getPerchAnchors` returns it as `tail`).
    SCORPION HEAD (user note): the human face is gone. `head` is a skeletal scorpion head: a
    flattened bone-and-chitin carapace with granular keels, an ocular ridge with modelled median eyes `eye_l` / `eye_r`
    (glossy; the right burns Serket green) under the round shades, lateral eye beads, and big chitin chelicerae with
    iron rings clamping the bear trap, which stays the snapping `jaw`. The hat sits on the carapace and the curly
    mane falls from under the brim. TWO ARMS ONLY (user's latest note, supersedes the old lower pair): the right arm is the bony gun arm; the left
    arm `arm_l` > `fore_l` ends in the big claw `chela_l` > `chelaf_l` (the movable finger), `meta.claws`; PlayerAnim flexes and clicks them, flares them for
    balance, snaps them open on jumps and kills and strikes with them on `melee` / `counter`. Pectines at the hips,
    tergite plates down the back, shin greaves with knee knuckles. Pinch: `perch_eyeL` beside the left median eye,
    `perch_eyeR` on the right chelicera's base.
    The 1/36 `skeleton.ts` build stays only as the base for `skeletonFigure()` (enemies).
  - parts: humanoid + `jaw`, `hat` (parent head), `coat` (parent pelvis), modelled `eye_l`/`eye_r` (glowing pupils).
  - socket `board_back` (torso, between the shoulder blades); mount a board with
    `attachBoardOnBack(rig, sandboardModel(id) | geometry | Object3D, opts?)` from `characters/index.ts`.
- `pinchRig()` is the HD Pinch (1/72 m, sculpted in the legacy 1/48 units; same part names and sockets).
- `revolverRig(parts: GunParts, lod: 'hd' | 'lo' = 'hd'): RigSpec` — every component its own part:
  `frame` (root, pivot = grip centre), `cylinder` (pivot = cylinder axis, spins on Z), `hammer` (pivot = hammer
  screw; negative X rotation cocks it), `barrel` > `front_sight`, `rear_sight`, `ejector_housing` > `ejector_rod`,
  `housing_screw`, `base_pin`, `pin_latch`, `loading_gate`, `trigger`, `trigger_guard`, `grip_frame`,
  `grip_l` / `grip_r` (> `medallion_l` / `_r`), `screw_hammer`, `screw_bolt`, `screw_trigger`, `screw_bs_l` / `_r`,
  optional `scope`, `scope_ring_r`, `scope_ring_f`. Sockets `muzzle`, `ejector`, `laser`, `gate`, `spur`.
  `meta.muzzle: V3` (voxel coords in frame space), `meta.ejector`, `meta.cylinderCenter`,
  `meta.components: { name, label, slot? }[]`, `meta.explode: { [part]: { dir, dist (m), delay } }`.
  `GunParts { barrel: 'standard'|'long'|'snub'|'serket'; cylinder: 'standard'|'venom'|'gold'|'bone'; grip: 'wood'|'bone'|'ivory'|'scarab'; sight: 'none'|'iron'|'scope' }`
  Gun points along +Z. Long guns (`longguns.ts`: `shotgunRig`, `tommyRig`) follow the same rules; animated part
  names stay `barrels`, `hammer_l`, `hammer_r`, `lever` (coach gun) and `drum`, `bolt` (Thompson).
- `pinchRig(): RigSpec` — Pinch, the little scorpion companion (scorpion convention).
- `sandboardModel(style: BoardId)` — `BoardId = 'driftwood'|'cactus'|'cyber'|'bone'|'scarab_gold'|'serket'`, ~1.45 m long along Z.
- `dungBombModel()`, `rubberDuckModel()`, `dungBallModel()`
- `dumbScarabRig(): RigSpec` (beetle convention, small, googly eyes, comedic)
- `merchantRig(): RigSpec` (humanoid; old merchant, turban, long beard, robe), `camelRig(): RigSpec`
- `anubisRig(): RigSpec` (humanoid ~4.2 m, + `weapon` was-scepter on fore_r, `jaw`)
- `serketAvatarRig(): RigSpec` (giant spectral scorpion, scorpion convention, glowing)
- `attachmentModel(id: AttachmentId): { model; voxelSize; socket: string; offset?: V3; rot?: V3 }`
  `AttachmentId = 'scarab_pauldron'|'scorpion_cape'|'locust_bandolier'|'venom_tank'|'bone_crown'|'serket_halo'|'sun_disk'|'feather_plume'|'dynamite_belt'|'sheriff_star'|'ankh_amulet'|'beetle_backpack'`

### enemies/ (registryEnemies.ts) — all take `o: { alpha?: boolean; variant?: number }`
- `huskRig`, `gunslingerRig` (part `gun` on fore_r), `mummyRig`, `jackalRig` (`weapon` khopesh on fore_r,
  `shield` on fore_l, `tail`), `scarabRig` (beetle), `giantScorpionRig` (scorpion), `vultureRig` (bird),
  `outlawRiderRig` (humanoid bandit + `board` part parented to pelvis? no: `board` is a separate root-level part).
- Alpha versions: bigger and meaner silhouette (horns/crown/armor/scars), same family look.
- Minibosses: `bigBerthaRig()`, `dustMarshalRig(tier: number)` (`gun_l`,`gun_r`), `sunrollerRig()` + `sunBallModel()`,
  `pharaohRig()` (`weapon` crook, `shield` sarcophagus lid), `sandwormRig(o: { segments: number; scale: number })`.
- Major boss: `sethosRig(form: 1 | 2 | 3)`, built at true size (`SETHOS_HEIGHT`: 4.8 / 5.9 / 12 m to the ear tips).
  - Humanoid parts plus `jaw`, `ear_l`/`ear_r`, `brow_*`, modelled `eye_*` and `tail` (forms 1-2).
  - Form 1 adds `coat_l`/`coat_r` duster skirts (parent pelvis).
  - Forms 1-2 carry `gun_l`/`gun_r` with `gun_*_muzzle` sockets.
  - Form 3 has no legs: `vortex` and `storm` (parent pelvis) spin, and `weapon` is the was-sceptre on `fore_r`
    with a `scepter_top` socket.
  - `meta.hit` lists the hit spheres (node-local, metres) that `bosses/Sethos.ts` reads. `meta.cloth.capeSize`
    sizes form 2's cape.

### props/ (registryProps.ts)
Static `{ model, voxelSize }` builders (seeded where variety matters): cactus(seed, kind), rock(seed,size),
boulder(seed), tumbleweed(seed), palm(seed), dryBush(seed), skull(kind), ribArch(), boneScatter(seed),
obelisk(seed, broken), column(seed, broken), sphinx(), templeGate(), capstone(), mudbrickRuin(seed),
godStatue(god), hieroglyphWall(seed), shack(seed), watchtower(), fence(len), wagon(), wantedBoard(), tent(seed),
well(), campfire(), scorpionTotem(), ankhShrine(), sekhmetShrine(), sarcophagus(), chest(tier) → `{ base, lid, voxelSize, hinge }`,
oreNode(type), crate(seed), barrel(), pot(seed), trough(), rug(), bandage(), dagger(), smokeBomb(), shieldCharm(),
divineCharm(), goldCoin(), ankhFragment(), hub pieces (barCounter, shelf, bottle(seed), stool, table, piano, mirror,
wardrobe, workbench, noticeBoard, book, gramophone, dartboard, lantern, saloon shell pieces), menuSign() → `{ post, planks[] }`.

## Expressions
- Face parts parented to `head`: `eye_l`, `eye_r` (small dark plug filling the socket; engine hides it and draws 2D eyes there), optional `brow_l`, `brow_r`, plus `jaw`.
- Alternates in `spec.meta.expressions = { [name]: { parts?: { eye_l, eye_r, ... }, jaw?, brow?: [l, r], hide? } }`
  (same pivot as base part). Runtime: `RigInstance.setExpression(name)`, read `exprJaw` / `exprBrow`.
- Sundown: neutral, focus, smug, surprised, hurt, angry, laugh, wink, dead, determined.
- Bosses: neutral, angry, enraged, hurt, laugh, smug, stunned, defeated.
- Motifs: Sundown ↔ Serket (scorpions, venom green, healing ankh); enemies ↔ Set (storm red, Set-animal),
  jackals ↔ Anubis/Maat, scarabs ↔ Khepri, mummies ↔ Sekhmet's curse.

## Enemy variants (src/game/models/variants/, registryVariants.ts) — all `(o: { alpha?: boolean })`
`bomberHuskRig` (dynamite bundle, lit fuse part `fuse`), `cactusHuskRig` (spiky cactus-overgrown husk),
`dungSkeletonRig` (joke enemy: skeleton caked in dung, flies buzzing, carries dung ball part `ball`),
`mariachiRig` (skeleton mariachi with guitar part `guitar`, buffs allies — funny), `sharpshooterRig` (long rifle `gun`),
`shotgunnerRig` (`gun`), `bombScarabRig` (beetle convention, ticking glowing bomb on back), `goldenScarabRig`
(treasure piñata beetle, flees), `tumbleweedBanditRig` (bandit hiding inside a tumbleweed part `weed`),
`lassoRiderRig` (rider + `lasso`), `jackalArcherRig` (`bow`), `bandageWhipperRig` (mummy with long bandage whip `whip`).
Same part-name conventions; jaw + eye parts for expressive faces.

## WORLD THEME (content): mostly outlaw Wild West wooden props, Egyptian ruins as accents, no altars/shrines
Majority of scatter/structures = weathered wood: shacks, plank fences (broken), crates (TNT/dynamite crates,
supply crates), whiskey barrels, water towers, windmills, outhouses, gallows, mine entrances + mine carts + rails,
hitching posts, signposts, wanted boards, wagons + loose wagon wheels, saloon/sheriff/general-store facades,
campfires, tents, troughs, cattle skulls. Egyptian ruins remain as accents (temples, obelisks) for the mythology.
- `cactus(seed, kind)` must be a real procedural generator (seeded: trunk height, arm count/height/bend,
  rib pattern, flowers, holes, damaged states) — clean stylized shapes, high variety.

## Landmark encounters (big & tall, visible from far; riding in triggers a walk-in cinematic + mission)
Export from props: `outlawFort()` (tall log palisade with gate opening ≥8 m wide + 2 watchtowers),
`tradingPost()` (two-storey wooden store with porch, merchant spot), `mineHeadframe()` (tall timber mine tower,
ore carts), `ranchBarn()` (big barn + corral fence), `sheriffOffice()` (office + jail cells), `saloon()` (two-storey
saloon with balcony & swinging doors). Return `{ model, voxelSize, meta: { entrance: [x,z] meters local, footprint:
[w,d] meters, height } }`. Use 1/10–1/12 m voxels.

## Cloth (engine-simulated, not voxels)
Duster tails, poncho fronts, bandana tails, capes, mummy bandage ribbons, flags and banners are simulated by the
engine's Verlet cloth and rendered as blocky fabric strips. Models keep only the stiff upper garment and expose
sockets: Sundown `coat_anchor_l`, `coat_anchor_r`, `coat_anchor_back` (waistline, on pelvis/torso), `bandana_anchor`
(back of neck). Bosses/NPCs: `cape_anchor`. Props with flags: `meta.flagAnchor: [x,y,z]` meters.

## Sundown hair (half-zombie remake)
- Parts `hair_l`, `hair_l2`, `hair_r`, `hair_r2`, `hair_b`, `hair_b2` are children of `head`; chains listed in
  `meta.hair.chains`. `installHairSway(rig)` (`characters/hairSway.ts`) drives them; rigs without hair ignore it.

## Mark, the moon-mummy cat (second hero; `characters/mark.ts`, gear in `characters/markGear.ts`)
- `markRig()` (registry `mark`): 1/128 m, realistic proportions (crown 1.83 m, ear tips 1.96 m), sculpted as
  signed distance fields in centimetres (rig space, pivot = attach). Humanoid part names (so the shared riding
  animation drives him) + `jaw`, `ear_l`/`ear_r`, modelled `eye_l`/`eye_r` (glowing moon-silver irises, slit pupils;
  expression variants open / narrow / wide / closed / happy), `brow_l`/`brow_r`, tail chain `tail1`..`tail6`
  (parent pelvis), loose linen strips as spring chains in `meta.hair.chains` (`wrap_la*`, `wrap_ra*`, `wrap_wl*`,
  `wrap_wr*`, `apron*`), and the cowl tail as engine cloth (`meta.cloth.bandana` from `bandana_anchor`).
  Digitigrade legs stay two-bone (`thigh`, `shin` = tibia + hock + metatarsus + paw); the sole sits under the knee pivot.
  Sockets: the humanoid set + `hip_l` (baton holsters), `crest_back` (the crest halo), `tail_tip`, `paw_l`/`paw_r`.
- `crescentBoardModel()` (`board_crescent`, 1/100 m), `markBatonRig()` (`mark_baton`, 1/256 m, root `grip`,
  baton along +Y), `moonCrestModel()` (`mark_crest`, 1/192 m, flat in XZ).
