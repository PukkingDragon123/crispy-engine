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

1. HUD tarot pile: sealed skill cards face up but dimmed and chained, the ultimate's face photographed first.
2. HUD vitals: the heart as an Egyptian *ib* amulet, the tail rooted in the vessel, the bottom plinth carved or cut.
3. Boss arrival stamp: finer gilt-and-ink letters, no full-screen square pixel confetti.
4. 3D words: no bloom on FloatText3D (bosses, Thoth, Serket); the bazaar keeper's speech readable.
5. Boss waves: no spawns while the boss's arrival cinematic plays.
6. Cave: HUD wells and pylon empty, the objective cut off, the vault still in 1 m blocks.
7. Thoth's Hall and the hideout: hall UI on gilt stone (STYLE.md), and time-sliced bakes (1.6 to 3.6 s frames).
8. Results: a sharp WANTED portrait and the poster clear of the letterbox; the bazaar's garbled middle sign.

## Boot / Menu

- P2 | Pause and settings | Esc on the SETTINGS page shuts the whole board and resumes, instead of going back to
  the PAUSE page | in KitPause, Esc on 'settings' should `go('pause')`; only Esc on 'pause' resumes.
- P2 | Settings on touch (640x360) | the slider row still reads MOUSE SPEED on a touch device | label it AIM SPEED
  when `input.touchDevice`.
- P2 | Settings at 640x360 | the slider values (90, 55, 100, x1.0) sit against the rails' end caps | move the value
  text 0.03 m further right or shorten the rail.
- OK | Menu | every choice works (NEW RUN to the fork, HEAT cycle, Esc back, SETTINGS, THOTH, HIDEOUT); all five
  rounds sit on screen at 640x360 touch.
- OK | Tutorial (Serket's domain) | every lesson (HUD marks, ride, carve, jump, charged jump, flip, aim, reload, The
  Sun, the ultimate) ran through to the soul scorpion with no errors and no overlaps.
- P2 | Loading screen | not caught on screen in this pass (the menu was ready about 2 s after the page load event) |
  re-shoot `?debug=loading&p=0.4` and judge the new Blender track there.

## HUD

- P1 | Tarot pile (bottom right) | for the first minutes all five cards lie face down: the four skill cards are
  sealed until a skill is learned, and the XIII ultimate card is dealt face down until its photo lands, so the
  pile reads as five identical backs | show sealed cards face up but dimmed and chained (a lapis wash, a seal), and
  photograph the ultimate's face first (it is always usable).
- P1 | Heart (bottom left) | still reads as a garnet muscle with pale veins: a meat lump next to the soul vessel |
  remodel as an Egyptian *ib* heart (the jar-shaped heart amulet) in carnelian and gilt with a lotus cap, still
  beating; keep the aorta into the vessel.
- P1 | Vitals group | heart, soul vessel and Serket's tail read as three loose parts; the tail arcs over the heart
  and ends in the air | root the tail into the vessel's left cap and let the stinger rest over the vessel's end.
- P1 | Bottom-left plinth (`hs_plinth`) | a flat, featureless cream plank runs along the bottom edge under the
  vitals | carve it (stepped base, glyph band, gilt fillet) or cut it.
- P1 | Top-left counter wells | in the cave three of the four lapis wells are empty (no icon, no figure) | hide a
  well that has nothing to show, or give the cave its own figures (depth, crystals, kills).
- P1 | Top-right dawn pylon | in the cave the pylon shows an empty tag strip and an empty hourglass niche | hide the
  pylon in the cave or give it the cave's own count (the way out, the Olm).
- P1 | Day plaque vs pylon (`__uiLayout.overlaps()`) | `hud:plaque0` and `hud:pylon` overlapped for every new
  wave's first 2.2 s, and the phantom banner held title cards back | **[FIXED]** with the HUD set up the plaque is
  always compact and on the pylon (ui/DayPlaque.ts).
- P2 | Toasts | two stacked toasts overlapped by one HUD px (`hud:toast1` / `hud:toast0`) | **[FIXED]** stack them
  with a 2 px gap (ui/Hud.ts).
- P1 | Route name (run/Replay) | the road's song title was only written to the ledger, never shown | **[FIXED]** a
  toast with the title and its tag as the road is taken.
- P2 | Revolver (bottom right) | the hex plate reads angular now; only the six round chamber mouths and the round
  bullets read round (allowed: real objects) | optional: bevel the chamber mouths into hex counterbores.
- P2 | Run started on a night wave (`?wave=9`, admin JUMP) | the label says NIGHT but the sky stays golden for about
  10 s while the clock blends | snap the day clock to the wave's time on a cold start.

## Combat / Enemies

- P1 | Boss arrival stamp (wave 10, `Cinema.bossArrival`) | huge black-and-white chunky voxel letters fill the frame
  and square pixel confetti covers the whole sky: reads low-res and off-palette | finer voxel letters in gilt and
  ink from the palette, a third of the size, and soft round-free dust motes instead of square pixels.
- P1 | Floating 3D speech (boss lines, Thoth, Serket) | the words carry a soft white bloom halo; "much less glow" |
  keep FloatText3D under the bloom threshold (emissive near 0, or a no-bloom layer), ink outline only.
- P1 | Boss waves | the director keeps spawning while the boss's arrival cinematic plays (wave 25: 5 foes at the
  cut, 19 when control came back) | hold `spawnAcc` while `Cinema.busy()` or the boss is in its intro.

## Bosses

- P1 | Blood moon (run/Replay) | always brought back the boss of the day before | **[FIXED]** picks a random older
  boss wave (set-piece waves 50/75/85/100 left out).
- P2 | Avatar of Khonsu (wave 25) | the arrival cinematic runs well over 10 s with the boss invulnerable (ESC SKIP
  works) | trim the speech to one line, or let the fight start under the last line.
- OK | Phases | stepping Khonsu through every phase with the admin tools logged no errors.
- OK | Death | the reaping and Anubis' trial ran without errors (`?debug=death`); the trial was not played to its
  verdict headless (about 9 minutes of wall time), so the results screen was built straight from a run.

## World / Env

- P2 | Desert sand (day) | the ripple bands read as regular horizontal stripes in the middle distance | break the
  bands with the dune normal and fade them with distance.
- P2 | Sand at the board | near sand reads soft (depth of field); noted in earlier passes, still true.

## Cave

- P1 | Cave title (top centre) | "THE GLASS HOLLOW" plaque showed a frozen 0:00 timer and the same name again under
  it | **[FIXED]** no timer in the cave, and the zone line is skipped when it repeats the plaque (CaveScene.ts, Hud.ts).
- P1 | Vault and walls | the walls still read as stacked 1 m blocks, the floor as a flat cream plane with
  concentric arcs | carve the floor (flagstones, drifts, cracks with the cave tiles) and break the wall steps with
  chamfers and talus.
- P1 | Objective note (right) | "Follow the light and t..." is cut with an ellipsis at 1280x720 | wrap to two lines
  or shorten the line ("Follow the light").
- P2 | Pocket slot | the pocket item (x2) floats mid-left beside the hunter, away from the rest of the HUD | dock it
  under the counter wells.
- P2 | Tomb | not reached in this pass (the dim tomb note stays open).

## Shop / Bazaar

- OK | "Shop stalls headless" | not a bug: the arrival waits for Gobi to turn his porch (about 6.5 s of game time)
  and the shop runs on `min(rdt, 0.05)`, so at 1 fps it crawls; it completes on its own or with Enter.
- P2 | Shop timing (ui/Shop.ts update) | the 0.05 s cap puts the whole visit in slow motion under 20 fps (low-end
  phones) | use the engine's 0.1 s cap.
- P2 | Arrival skip | Enter skips the arrival before Gobi has turned and while Ozymandias is still in his shell, so
  the talk opens on an empty porch | on skip, snap Gobi's yaw and pop Ozymandias out.
- P1 | Bazaar hall view | the keeper's speech is tiny floating text far off between the stalls ("Mind the roofs...")
  and cannot be read | move the speech near the camera or show it on the keeper only when focused.
- P1 | Bazaar stall signs | the middle stall's sign letters are garbled (unreadable word between TONICS and
  FORTUNES); this is likely the open "garbled parcel/label" item | re-letter the sign texture at the kit's type size.
- P2 | Bazaar floor | a red-and-green crate in the middle of the floor reads as a plain box, and the big cream tarp
  on the left fills a quarter of the frame as a flat blob | dress the crate (planks, stencil, rope) and fold the tarp.
- P2 | Shop visit length | arrival, talk, walk-in and walk-out are about 20 s of cinematics per visit (all skippable)
  | shorten the walk-out to a cut.
- P2 | Talk answers | keys are ignored for 0.3 s after the answers show | fine; keep, but light the row on a too-early
  press so it does not feel dead.

## Hub

- P1 | Opening a station (bench, garage, mirror, range, trophies, book) | each open had one frame of 1.8 to 3.6 s
  against about 0.6 to 1 s for an ordinary frame on the same machine: the station's bakes run in one go | time-slice
  the bakes (a few per frame behind the camera glide) or bake them while the hideout loads.
- P2 | Esc at the hideout's top level | goes straight back to the menu with a loading screen, no confirmation; one Esc
  too many after closing the gun rack throws you out | open the pause board there (with BACK TO MENU on it).
- P2 | Draws | 342 draw calls and 1.85 M triangles at the bench view | merge the static set dressing per room.
- OK | Every station opened and closed (bench, garage, mirror, range, trophies, book, gramophone, cards, hearth),
  no errors, no overlaps.

## Thoth's Hall

- P1 | Hall UI frames | the top-right buttons, Thoth's errand board and the Studies plaque are walnut and parchment;
  STYLE.md says Thoth's Hall wears gilt stone, lapis and papyrus | rebake those pieces with `frame('stone')`, gilt.
- P2 | Moon window | the huge glowing moon ring behind Thoth dominates the nave and blooms over his words | pull its
  emissive down, crop it with the lintel, keep his words off it.
- P2 | Open stall | opening the hall from the menu had one frame of about 1.6 s (menu frames about 0.6 s on the same
  machine) | time-slice the hall build and the soul page bakes.

## Cards

- OK | Rank-up: the bullet cam intro, the deal, a claim with 1 and the resolve all completed; no overlaps.
- P1 | Card arts (open from C1) | dungcrown pale, venom sky greenish, the sun, the gun card's lamp glare: not re-shot in
  this pass | re-shoot those four in CardStudio and judge them side by side.

## Results

- P1 | WANTED poster portrait | the hero photo is a faint, blurry sepia smudge; Sundown does not read | shoot the
  portrait with the card-poster pipeline (hero camera, rim light, ink pass) and print it with more contrast.
- P1 | Poster framing at 1280x720 | the poster's top (the WANTED title) runs under the top letterbox bar | pull the
  camera back or drop the board a little; no letterbox on this screen.
- P2 | Letterbox across scene switches | a switch made during a cinematic carried the bars into the results screen
  (Engine.setScene never lowers them; seen with a switch made by hand during a boss arrival) | lower the bars in
  `switchTo` before the new scene's `enter`.
- P2 | Stat seals | the kills figure (347) is clipped by its octagonal frame | size the figures to the well.
- P2 | Back wall | the plank wall behind the poster reads as big blurry blocks and a stray small yellow cube sits on
  the table edge | finer plank texture; find and remove the cube (or make it the cigarette tin it probably is).
- P2 | RIDE AGAIN / HIDEOUT boards | appear only once the poster has filled line by line (several seconds) | show the
  boards at once, or let a click finish the fill.

## Audio

- P2 | Old tutorial (run/Tutorial.ts) | played two sound ids that are not in the manifest (`ui_tick`, `sand_slam`), so
  those beats were silent | **[FIXED]** mapped to `ui_hover` and `sand_burst`.
- Every other sound id played in the code is in the manifest (141 used, 148 defined). Audio was muted for the tour.

## Perf

Measured headless (SwiftShader, so only relative numbers mean anything):
- Menu about 1.7 fps at 1280x720 against 1.5 to 3 fps in a run; the hall about 0.8 fps while it opens.
- (see Hub and Thoth's Hall) station opens and the hall open: single frames of 1.6 to 3.6 s.
- P2 | Results screen build took about 16 s headless with the poster and diorama; the diorama (88x88 columns) and
  the poster bake could be time-sliced behind the fade.
- P2 | Card picker | photographs the offered cards while the cards are on screen (`art.step(9)` a frame) | bake the
  offers when the rank-up is queued.
- Admin perf (`__admin.setPerf(true)`) samples only some frames; read draws over several seconds.

## Balance

- OK | Wave sizes | wave 1 sends 18, night wave 9 sends 44; at most 6 to 9 alive at once early on.
- (see Combat) adds pile up during the boss intro.
- P2 | Boss-wave stragglers | 19 adds stay on the field into the break after the boss falls (they slink off by
  design) | let them flee at once when their boss dies.

## Not re-checked this pass

The hall's damaged plaster, the pale carton lid, the amber weak-point glow, the dim tomb and the new loading track
were not on screen in this pass's 14 frames; the card arts are listed under Cards.
