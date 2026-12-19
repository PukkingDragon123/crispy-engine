# Polish audit

Audit pass of 2026-12-19: a headless tour (SwiftShader, 1280x720 and 640x360 touch) of boot, menu, Thoth's Hall,
a run (day waves, rank-up and the card picker, the shop visit and the bazaar, night, a miniboss's arrival, the
wave-25 boss through every phase, a death into the reaping and Anubis' trial, the results screen), the tutorial
(Serket's domain, every lesson to the soul scorpion), the cave, the hideout, and pause and settings. No page errors and no console errors anywhere in the tour.

Ranks: **P0** broken, **P1** looks bad or feels bad, **P2** nice to have. **[FIXED]** = fixed in this pass.
Each line: where, what is wrong, a suggested fix.

Headless note: SwiftShader runs about 1 to 2 frames a second here, so anything that waits on game time takes
minutes of wall time. The "shop stalls headless" report from earlier passes is that, not a bug (see Shop).

## Next agents: top 8 (one area each)

1. HUD tarot pile: sealed skill cards face up but dimmed and chained, the ultimate's face photographed first. **[FIXED]**
2. HUD vitals: the heart as an Egyptian *ib* amulet, the tail rooted in the vessel, the bottom plinth carved or cut.
   **[FIXED]**
3. Boss arrival stamp: finer gilt-and-ink letters, no full-screen square pixel confetti. **[FIXED]**
4. 3D words: no bloom on FloatText3D (bosses, Thoth, Serket); the bazaar keeper's speech readable. **[FIXED]**
5. Boss waves: no spawns while the boss's arrival cinematic plays. **[FIXED]**
6. Cave: HUD wells and pylon empty, the objective cut off (**[FIXED]**), the vault still in 1 m blocks (**[FIXED]**).
7. Thoth's Hall and the hideout: hall UI on gilt stone (STYLE.md), and time-sliced bakes (1.6 to 3.6 s frames).
   **[FIXED]**
8. Results: a sharp WANTED portrait and the poster clear of the letterbox (**[FIXED]**); the bazaar's garbled middle
   sign (**[FIXED]**).

## Boot / Menu

- P2 | Pause and settings | Esc on the SETTINGS page shuts the whole board and resumes, instead of going back to
  the PAUSE page | in KitPause, Esc on 'settings' should `go('pause')`; only Esc on 'pause' resumes. | **[FIXED]**
  KitPause.back(): Esc on a run's SETTINGS page steps back to PAUSE (run, cave, hideout); Esc on PAUSE resumes.
- P2 | Settings on touch (640x360) | the slider row still reads MOUSE SPEED on a touch device | label it AIM SPEED
  when `input.touchDevice`. | **[FIXED]** reads AIM SPEED (and INVERT AIM) on a touch device.
- P2 | Settings at 640x360 | the slider values (90, 55, 100, x1.0) sit against the rails' end caps | move the value
  text 0.03 m further right or shorten the rail. | **[FIXED]** rail 0.34 to 0.31 m and the figures 0.02 m right: a
  clear gap at both caps (checked at 640x360).
- OK | Menu | every choice works (NEW RUN to the fork, HEAT cycle, Esc back, SETTINGS, THOTH, HIDEOUT); all five
  rounds sit on screen at 640x360 touch.
- OK | Tutorial (Serket's domain) | every lesson (HUD marks, ride, carve, jump, charged jump, flip, aim, reload, The
  Sun, the ultimate) ran through to the soul scorpion with no errors and no overlaps.
- P1 | Touch tutorial guide (640x360 touch) | the pale "hold here to ride" hand was a big, blobby low-res ghost of
  the claw lying over the heart, the soul vessel and the stamina tail | **[FIXED]** the guide is the HUD set's winged
  gilt arrow (`hs_arrow`, Blender), small and crisp, its tip kept above the vitals and the tarot pile, pressing and
  lifting with gilt sparks; the caption rides over its tail (ui/TouchTutor).
- P2 | Loading screen | not caught on screen in this pass (the menu was ready about 2 s after the page load event) |
  re-shoot `?debug=loading&p=0.4` and judge the new Blender track there.

## HUD

- P1 | Tarot pile (bottom right) | for the first minutes all five cards lie face down: the four skill cards are
  sealed until a skill is learned, and the XIII ultimate card is dealt face down until its photo lands, so the
  pile reads as five identical backs | show sealed cards face up but dimmed and chained (a lapis wash, a seal), and
  photograph the ultimate's face first (it is always usable). | **[FIXED]** the ultimate is photographed first;
  sealed cards turn face up under a lapis wash with dimmed gilt, bound by a lapis strap and a carnelian clay seal
  with a gilt djed (hud_set.py `hs_seal_l/_r`, one instanced draw for the pile); learning the skill cracks it: a
  tremble, the halves fly apart spinning, clay chips, gilt sparks and a dry crack (ui/TarotBar.ts).
- P1 | Heart (bottom left) | still reads as a garnet muscle with pale veins: a meat lump next to the soul vessel |
  remodel as an Egyptian *ib* heart (the jar-shaped heart amulet) in carnelian and gilt with a lotus cap, still
  beating; keep the aorta into the vessel. | **[FIXED]** (second pass: the *ib* vase still read as a red pot)
  `hs_heart` is now a stylized anatomical heart in banded carnelian: the ventricles tapering to a gilt apex, two
  rounded atrial lobes, the gilt aortic arch with three branch stubs, the pulmonary trunk and vena cava banded in
  lapis, a gilt coronary band set with stones and a gilt fillet between the ventricles; soul light beats through
  lens-shaped windows in the chambers (`hs_heartv`); a banded gilt vessel from its flank feeds the reliquary's
  mouth; faster beat when low, cracks and soul leak when nearly dead kept (HudSet3D, HudVessels).
- P1 | Vitals group | heart, soul vessel and Serket's tail read as three loose parts; the tail arcs over the heart
  and ends in the air | root the tail into the vessel's left cap and let the stinger rest over the vessel's end. |
  **[FIXED]** one unit on one carved base: the tail rises out of a stepped socket on the vessel's end cap, bends
  over at once and runs low along above the glass like a scorpion's tail over its back, the sting hooked down over
  the soul; it stays inside the vitals band (second pass: a tall tail reached into the playfield), and the heart
  stands on the base and feeds the vessel's mouth.
- P1 | Bottom-left plinth (`hs_plinth`) | a flat, featureless cream plank runs along the bottom edge under the
  vitals | carve it (stepped base, glyph band, gilt fillet) or cut it. | **[FIXED]** carved: a stepped footing with a
  lapis inlay and cut stones, battered end blocks with a carnelian on lapis, a sunk band of painted hieroglyphs in a
  gilt bead, and a cap course with a gilt roll that every vital stands on.
- P1 | Top-left counter wells | in the cave three of the four lapis wells are empty (no icon, no figure) | hide a
  well that has nothing to show, or give the cave its own figures (depth, crystals, kills). | **[FIXED]** cells with
  nothing to show fold away (`Hud.frameCells`; the cave keeps the purse alone).
- P1 | Top-right dawn pylon | in the cave the pylon shows an empty tag strip and an empty hourglass niche | hide the
  pylon in the cave or give it the cave's own count (the way out, the Olm). | **[FIXED]** the pylon and its wells fold
  away below ground (`Hud.framePylon`, CaveScene); the notes and the boss bar take the corner back.
- P1 | Day plaque vs pylon (`__uiLayout.overlaps()`) | `hud:plaque0` and `hud:pylon` overlapped for every new
  wave's first 2.2 s, and the phantom banner held title cards back | **[FIXED]** with the HUD set up the plaque is
  always compact and on the pylon (ui/DayPlaque.ts).
- P2 | Status wells | the status glyphs read slightly soft (smooth shade, no contour) | **[FIXED]** inked on the
  pixel grid: a one-pixel PAL.ink contour and a 12-colour palette (ItemArt `ink`, StatusArt).
- P2 | Purse cell | the gold ingots read tiny: only the top bar showed, the two under it sunk behind the well's floor
  | **[FIXED]** the pyramid stands on the well floor (5.4 set px up) and is framed to fill the opening (HudSet3D).
- P2 | Toasts | two stacked toasts overlapped by one HUD px (`hud:toast1` / `hud:toast0`) | **[FIXED]** stack them
  with a 2 px gap (ui/Hud.ts).
- P1 | Route name (run/Replay) | the road's song title was only written to the ledger, never shown | **[FIXED]** a
  toast with the title and its tag as the road is taken.
- P2 | Revolver (bottom right) | the hex plate reads angular now; only the six round chamber mouths and the round
  bullets read round (allowed: real objects) | optional: bevel the chamber mouths into hex counterbores. | **[FIXED]**
  the voxel cylinder (models/props/hud.ts, not hud_set.py) cuts stepped hex counterbores, and the rounds' rims and
  primer cups are hex heads turned to their chambers (flats to the neighbours, like the hex plate).
- P2 | Run started on a night wave (`?wave=9`, admin JUMP) | the label says NIGHT but the sky stays golden for about
  10 s while the clock blends | snap the day clock to the wave's time on a cold start. | **[FIXED]** run/Days snaps the
  first hour (no 2.5 s hold, no 3 s blend) and a later-wave start takes its hour at once: night 1.0 at 2.5 s.

## Combat / Enemies

- P1 | Boss arrival stamp (wave 10, `Cinema.bossArrival`) | huge black-and-white chunky voxel letters fill the frame
  and square pixel confetti covers the whole sky: reads low-res and off-palette | finer voxel letters in gilt and
  ink from the palette, a third of the size, and soft round-free dust motes instead of square pixels. |
  **[FIXED]** a title card on the UI kit (cine/BossCard.ts): the winged sun drops and spreads over a lapis cartouche
  that punches in with the name in gilt Alagard (letters strike in turn), the song epithet on a red kit ribbon, a
  glint sweep, soft dust and gilt/carnelian spark streaks; about 1.25 s, no camera takeover (the player keeps
  control), drawn after the HUD through `Engine.onOverlay`. The voxel name, billows and pixel confetti are gone.
  Second pass: it sits in the upper middle under the boss bar's keep-out zone with a gap (`UiLayout.zonesOf`),
  narrower than the gap between the counters and the pylon; the bar's lettering stands whole while the forge sweeps
  (BossBar3D `whole`), so the name is never cut short.
- P1 | Floating 3D speech (boss lines, Thoth, Serket) | the words carry a soft white bloom halo; "much less glow" |
  keep FloatText3D under the bloom threshold (emissive near 0, or a no-bloom layer), ink outline only. |
  **[FIXED]** FloatText3D lives on `TEXT_LAYER` (30), drawn straight to the screen after the whole stack at full
  resolution (render/Post.ts `TextLayer`): no bloom, blur, fog, fringe or grain. Second pass (it read soft): the type
  is set on a pixel grid sized to its size on screen (Alagard at 16 * m px, coverage thresholded to hard pixels, a
  1 UI px square ink line, a hard shadow, a one font-pixel top light and foot shade), sampled with sharp texels;
  off-screen lines keep their whole width inside the frame (WorldSpeech).
- P1 | Boss waves | the director keeps spawning while the boss's arrival cinematic plays (wave 25: 5 foes at the
  cut, 19 when control came back) | hold `spawnAcc` while `Cinema.busy()` or the boss is in its intro. |
  **[FIXED]** spawns hold while the boss is in its intro, a cinema camera runs or input is off, then 3 s of calm;
  the adds already alive are thinned to 4 to 8 (by wave) around the player (`Enemies.thin`), and the boss wave's
  budget is capped the same (run/WaveDirector.ts). Base boss intro wait 2.4 s cut to 1.15 s.

## Bosses

- P1 | Blood moon (run/Replay) | always brought back the boss of the day before | **[FIXED]** picks a random older
  boss wave (set-piece waves 50/75/85/100 left out).
- P2 | Avatar of Khonsu (wave 25) | the arrival cinematic runs well over 10 s with the boss invulnerable (ESC SKIP
  works) | trim the speech to one line, or let the fight start under the last line. | **[FIXED]** the fight starts
  under his line (wait 2.6 s cut to 1.3 s; the line keeps typing over play), with the shorter base intro and the
  new title card in place of the old arrival cinematic. | **[FIXED]** (again) the whole invulnerable arrival is 1.9 s
  (0.1 hold, a 1.1 s surge out of the sand with denser bursts, 0.7 s on his line).
- OK | Boss bar finials (BossBar3D) | checked with The Dust Marshal up at 1280x720 and 640x360 once the forge
  intro finishes: both spear finials show in full, inside the screen and clear of the name and epithet.
- P2 | Boss bar end pendants (every boss outside the named families) | a small round ring hung under each end, and the
  iron family's anchor swung on a ring (no circles in the UI) | **[FIXED]** a stepped brass bail and lozenge tab with
  a cut carnelian lozenge (boss_bars.py `end_mini`), the anchor on a lozenge shackle; the grey dithered disc seen
  left of the bar was a world particle dissolving near the lens, not a HUD piece (it did not come back in two repeats).
- OK | Phases | stepping Khonsu through every phase with the admin tools logged no errors.
- OK | Death | the reaping and Anubis' trial ran without errors (`?debug=death`); the trial was not played to its
  verdict headless (about 9 minutes of wall time), so the results screen was built straight from a run.

## World / Env

- P2 | Desert sand (day) | the ripple bands read as regular horizontal stripes in the middle distance | break the
  bands with the dune normal and fade them with distance. | **[FIXED]** continuous low-frequency phase warps tilt and
  re-pitch the fine ripples (+-15 deg, +-20 pct, still 5-7 texels) and swing the mega-ripples hard, bent by dune
  height and patchy; the old per-cell hash phase (seams) is gone.
- P2 | Sand at the board | near sand reads soft (depth of field); noted in earlier passes, still true.

## Cave

- P1 | Cave title (top centre) | "THE GLASS HOLLOW" plaque showed a frozen 0:00 timer and the same name again under
  it | **[FIXED]** no timer in the cave, and the zone line is skipped when it repeats the plaque (CaveScene.ts, Hud.ts).
- P1 | Vault and walls | the walls still read as stacked 1 m blocks, the floor as a flat cream plane with
  concentric arcs | carve the floor (flagstones, drifts, cracks with the cave tiles) and break the wall steps with
  chamfers and talus. | **[FIXED]** the rock wears world-space bedding (world/CaveBeds.ts: dipping, pinching beds
  with partings, hard caps and undercut soft beds) that runs across the block seams, the wall treads snap to the
  beds with varied risers, one gentle ramp per face and softer AO; ledge lips jut from the risers, talus heaps sit
  at the wall feet and fallen stones on the floor (models/cave/set.ts talus, ledgeLip); the floor has worn
  flagstone remnants on the paths, lee drifts behind the columns, damp packed hollows, silt-crust cracks and
  puddles on the beach, and its sand risers no longer draw contour rings. Cave generation 2.0 s to 0.75 s
  (SwiftShader here: whole build 7.4 to 8.8 s before, 5.3 to 6.2 s after).
- P1 | Objective note (right) | "Follow the light and t..." is cut with an ellipsis at 1280x720 | wrap to two lines
  or shorten the line ("Follow the light"). | **[FIXED]** the objective wraps to a second line and the note grows to
  fit it (ui/MissionPaper.ts), never an ellipsis.
- P2 | Pocket slot | the pocket item (x2) floats mid-left beside the hunter, away from the rest of the HUD | dock it
  under the counter wells. | **[FIXED]** the pockets dock under the left column's last shown cell (key cap in the gap,
  the streak under them); `__uiLayout.overlaps()` is empty in the cave.
- P2 | Tomb | not reached in this pass (the dim tomb note stays open).

## Shop / Bazaar

- OK | "Shop stalls headless" | not a bug: the arrival waits for Gobi to turn his porch (about 6.5 s of game time)
  and the shop runs on `min(rdt, 0.05)`, so at 1 fps it crawls; it completes on its own or with Enter.
- P2 | Shop timing (ui/Shop.ts update) | the 0.05 s cap puts the whole visit in slow motion under 20 fps (low-end
  phones) | use the engine's 0.1 s cap. | **[FIXED]** real dt capped at 0.1 s; the keepers' springs and swings substep at
  25-34 ms so the anims hold steady.
- P2 | Arrival skip | Enter skips the arrival before Gobi has turned and while Ozymandias is still in his shell, so
  the talk opens on an empty porch | on skip, snap Gobi's yaw and pop Ozymandias out. | **[FIXED]** a skip calls the
  keeper's settle(): Gobi turned, out of the sand, shutters open, Ozymandias out (its onOut fires), then the talk.
- P1 | Bazaar hall view | the keeper's speech is tiny floating text far off between the stalls ("Mind the roofs...")
  and cannot be read | move the speech near the camera or show it on the keeper only when focused. | **[FIXED]**
  the line sits beside the keeper's head, faces the camera, is scaled to about 4.6% of the view height wherever the
  camera is, and is clamped on screen (ui/bazaar/Bazaar.ts `speechAt`).
- P1 | Bazaar stall signs | the middle stall's sign letters are garbled (unreadable word between TONICS and
  FORTUNES); this is likely the open "garbled parcel/label" item | re-letter the sign texture at the kit's type size.
  | **[FIXED]** the signs are lettered only at Alagard's crisp sizes (48/32/16 px) with tightened tracking to fit
  (tools/blender/bazaar_set.py); OZYMANDIAS and BLACK MARKET now read; the glb's props textures were swapped in place.
- P2 | Bazaar floor | a red-and-green crate in the middle of the floor reads as a plain box, and the big cream tarp
  on the left fills a quarter of the frame as a flat blob | dress the crate (planks, stencil, rope) and fold the tarp.
- P2 | Shop visit length | arrival, talk, walk-in and walk-out are about 20 s of cinematics per visit (all skippable)
  | shorten the walk-out to a cut.
- P2 | Talk answers | keys are ignored for 0.3 s after the answers show | fine; keep, but light the row on a too-early
  press so it does not feel dead.

## Hub

- P1 | Opening a station (bench, garage, mirror, range, trophies, book) | each open had one frame of 1.8 to 3.6 s
  against about 0.6 to 1 s for an ordinary frame on the same machine: the station's bakes run in one go | time-slice
  the bakes (a few per frame behind the camera glide) or bake them while the hideout loads. | **[FIXED]** KitBake
  budgets its read-backs per frame (one big panel a frame, ui/kit/KitBake.ts), the hideout compiles its shaders a
  slice a frame while idle (engine/render/WarmShaders.ts), the range's six-shooter rig is built ahead as a job, and
  the background jobs hold off while a station opens (HubKit holdJobs). Max frame over the window's median, here:
  bench +1050 to +320 ms, range +920 to none (its open call 361 to 175 ms), trophies +460 to none, garage and
  mirror no single-frame spike (the mirror view is simply heavier to draw).
- P2 | Esc at the hideout's top level | goes straight back to the menu with a loading screen, no confirmation; one Esc
  too many after closing the gun rack throws you out | open the pause board there (with BACK TO MENU on it).
  **[FIXED]** Esc opens the kit pause board (BACK TO THE HIDEOUT, MAIN MENU); the hint reads "Esc: pause".
- P2 | Draws | 342 draw calls and 1.85 M triangles at the bench view | merge the static set dressing per room. |
  **[FIXED]** put/against pieces, the shell and the street merge per room (hub/HubKit mergeStatic; outdoors in 8 m
  blocks), each piece's own frame kept for the voxel detail: 336 to 201 draws at the bench (triangles 1.85 to 2.1 M,
  a room draws whole); rigs, the duck and every moving part stay their own.
- OK | Every station opened and closed (bench, garage, mirror, range, trophies, book, gramophone, cards, hearth),
  no errors, no overlaps.

## Thoth's Hall

- P1 | Hall UI frames | the top-right buttons, Thoth's errand board and the Studies plaque are walnut and parchment;
  STYLE.md says Thoth's Hall wears gilt stone, lapis and papyrus | rebake those pieces with `frame('stone')`, gilt.
  **[FIXED]** the buttons are lapis cartouches with gilt type (KitBake.cartButton: hover lights and sweeps the glint,
  press sinks the letters), the errand slip is gilt stone with its heading on a lapis cartouche and a gilt scarab
  for its pin, the title plaque's inset is enamelled lapis (frame `lapis`), the key straps are lapis cartouches,
  and the round medallions (study ready, the page rule) are gilt scarabs.
- P2 | Moon window | the huge glowing moon ring behind Thoth dominates the nave and blooms over his words | pull its
  emissive down, crop it with the lintel, keep his words off it. | **[FIXED]** no GLOW ring: only the thin crescent is
  faintly emissive, the rim is metal; set 0.6 m higher so his words float clear below it (no bloom over them).
- P2 | Open stall | opening the hall from the menu had one frame of about 1.6 s (menu frames about 0.6 s on the same
  machine) | time-slice the hall build and the soul page bakes. | **[FIXED]** behind the loading screen the build,
  the shader compile (a slice a frame, two passes) and the UI bakes each take their own frames before the fade in;
  from the hideout's book the worst frame went 7.8 s to 3.1 s here (ordinary frames 1.6 to 2 s under SwiftShader).
  Left: the loading screen's own first bake and the batched rig LOD program on the first lit frame.

## Cards

- OK | Rank-up: the bullet cam intro, the deal, a claim with 1 and the resolve all completed; no overlaps.
- P1 | Card arts (open from C1) | dungcrown pale, venom sky greenish, the sun, the gun card's lamp glare: not re-shot in
  this pass | re-shoot those four in CardStudio and judge them side by side. | **[FIXED]** all four re-staged as
  poster shots (SkillArt / TarotCards): DUNG CROWN is the scarab king under a bone crown with the setting sun right
  behind it (new `crown` look, `sunAt` on posters), Sundown kneeling hatless with a tribute of coins; VENOM's sky is
  an ember-and-violet dusk (no green; the venom stays in the rim and the drip); THE SUN is the god's face filling the
  sky over Sundown lifting the dung-sun, sunflowers over a mudbrick wall, gold not salmon; the GUN card loses the
  lamp glare (a chandelier and a front lamp instead), Sundown fires big on the right past a recoiling gunslinger.
  A contact sheet of all 43 arts also re-staged the weak ones (swarm and scarab as golden scarabs, tumbleweed from
  low, dead man's hand tighter, the ra and dust skies deeper). Print cache bumped to `cine-3` (CardStudio).

## Results

- P1 | WANTED poster portrait | the hero photo is a faint, blurry sepia smudge; Sundown does not read | shoot the
  portrait with the card-poster pipeline (hero camera, rim light, ink pass) and print it with more contrast. |
  **[FIXED]** `heroPhoto` (ui/WantedPrint) shoots the real rig with the run's own gun through the poster pipeline:
  a low hero camera, iron up by the cheek and the claw raised open, rim and kicker light, a thick ink pass, then
  pressed in full-strength ink at 3x (no faint wash).
- P1 | Poster framing at 1280x720 | the poster's top (the WANTED title) runs under the top letterbox bar | pull the
  camera back or drop the board a little; no letterbox on this screen. | **[FIXED]** the results screen lowers the
  bars on enter; the whole poster reads at 1280x720.
- P2 | Letterbox across scene switches | a switch made during a cinematic carried the bars into the results screen
  (Engine.setScene never lowers them; seen with a switch made by hand during a boss arrival) | lower the bars in
  `switchTo` before the new scene's `enter`. | **[FIXED]** Engine.switchTo lowers them; scenes that want bars raise
  their own.
- P2 | Stat seals | the kills figure (347) is clipped by its octagonal frame | size the figures to the well. |
  **[FIXED]** sized to the enamel well (at most 0.18 m wide, 0.8 of the cap size): 1234 and 12:34 clear the rim.
- P2 | Back wall | the plank wall behind the poster reads as big blurry blocks and a stray small yellow cube sits on
  the table edge | finer plank texture; find and remove the cube (or make it the cigarette tin it probably is). |
  **[FIXED]** the wall is a pixel skin: flat board tones under PixelTex's new BOARD layer (grain round ringed knots,
  splits, rust-weeping nail holes, silvering) at 64 texels a metre; the cube was the diorama's start flag, removed.
- P2 | RIDE AGAIN / HIDEOUT boards | appear only once the poster has filled line by line (several seconds) | show the
  boards at once, or let a click finish the fill. | **[FIXED]** the boards swing in (0.4 s) as the fade lifts, while
  the poster still writes itself in; a click or any other key finishes it.

## Audio

- P2 | Old tutorial (run/Tutorial.ts) | played two sound ids that are not in the manifest (`ui_tick`, `sand_slam`), so
  those beats were silent | **[FIXED]** mapped to `ui_hover` and `sand_burst`.
- Every other sound id played in the code is in the manifest (141 used, 148 defined). Audio was muted for the tour.

## Perf

Measured headless (SwiftShader, so only relative numbers mean anything):
- Menu about 1.7 fps at 1280x720 against 1.5 to 3 fps in a run; the hall about 0.8 fps while it opens.
- (see Hub and Thoth's Hall) station opens and the hall open: single frames of 1.6 to 3.6 s.
- P2 | Results screen build took about 16 s headless with the poster and diorama; the diorama (88x88 columns) and
  the poster bake could be time-sliced behind the fade. | **[FIXED]** built a piece a frame behind the fade (hidden
  until whole, shaders warmed a slice a frame, nothing drawn under an opaque fade: Engine.switchTo), the portrait
  kept in the print cache (memory and disk, reused by the hideout's poster): a repeat build 4.8 s to 0.74 s headless.
- P2 | Card picker | photographs the offered cards while the cards are on screen (`art.step(9)` a frame) | bake the
  offers when the rank-up is queued. | **[FIXED]** the hand is rolled the moment it is queued and its photos develop
  under the bullet-cam and the deal (omen hands too); on screen only a card still without art keeps baking.
- Admin perf (`__admin.setPerf(true)`) samples only some frames; read draws over several seconds.

## Balance

- OK | Wave sizes | wave 1 sends 18, night wave 9 sends 44; at most 6 to 9 alive at once early on.
- (see Combat) adds pile up during the boss intro.
- P2 | Boss-wave stragglers | 19 adds stay on the field into the break after the boss falls (they slink off by
  design) | let them flee at once when their boss dies. | **[FIXED]** a boss wave's end routs its adds
  (`enemies.calm(true)`): they break and are gone within about two seconds.

## Not re-checked this pass

The hall's damaged plaster, the pale carton lid, the amber weak-point glow, the dim tomb and the new loading track
were not on screen in this pass's 14 frames; the card arts are listed under Cards.
