# Small JRPG demo — actual-app acceptance

Use a fresh built app session with layers 0/1/2 unused:

```lisp
(run-file "~")
```

This card is **not a claim of physical acceptance**. Automated compiled-worker,
native-renderer and recording-audio regressions cover the implementation; the
observations below must be made in the actual app. Do not launch a personal Tauri
profile automatically. In a browser, Enable sound requires a genuine click.

The command above assumes `~/projects/wdos-jrpg` is mounted at `/home`.
In VS Code, open `jrpg.lisp` and use **wdos: Run in wdos Preview**;
**Run Project Application** is a text-only host, not a graphical game launcher.

## Quick card

- [ ] Town hall sits northeast of the starting crossroads: red roof, warm walls,
  two windows, south-facing wooden door and stone steps. Walk east to (14,15),
  then north onto (14,14). Up again enters Mosswater Inn, arriving at (10,14).
- [ ] Roof/wall footprint (12–16,10–13) blocks player and villagers. Moving,
  water animation and G/grid do not create building seams or alter collision.
  F2 restores spawn while retaining the hall and the grid setting.
- [ ] Cold and warm starts show the same exterior; all four villagers still
  patrol and speak. Exit/cancel still releases owned artwork and layers.
- [ ] Inside, two bedrooms, reception, an office and dining area are distinct.
  Walls, desks, counters, bookshelves and tables block movement; beds, stools
  and open doorways do not.
- [ ] Indoor walls run north–south along bedroom/office partitions and east–west
  across the hall. T-junctions and perimeter corners meet without gaps or end caps.
  G/grid, camera movement and water phases do not alter those joins or collision.
- [ ] In Tiled, wall 20 rotates like a path; 30 is a rotatable T-junction,
  31 a four-way intersection, 32 a rotatable corner. New layouts retain solid
  wall collision while keeping doorway/exit tiles walkable.
- [ ] East–west walls have taller plaster faces with a clock at (5,6), a wall
  bookshelf at (15,9), and lanterns on end faces. Walk north/south of walls:
  raised faces cover actors behind, not actors walking in front.
- [ ] The clock at (5,6) has a gently swinging pendulum. Lanterns flicker warm
  yellow/orange independently; their housings and the surrounding plaster stay
  still. G/grid and camera movement keep decorations aligned.
- [ ] Pause, an open menu, Help and villager speech freeze the clock/lanterns.
  Resuming continues without a catch-up jump; entry/exit/reentry and F2 restart
  them cleanly, without leftover lights or extra images.
- [ ] Enter bed foot (5,3) from (5,4) or (6,3). Blue blankets cover the player's
  lower body, while the frame/pillow remain underneath. Walk south to (5,4):
  the player draws in front again. Repeat at (10,3), from both sides, and verify
  smooth overlap during entry/exit, pause, speech, G/grid and camera movement.
- [ ] Stand on stools (15,10), (17,10), (15,12), (17,12) and office (16,4).
  There are no chair backs or movement blockers; adjacent tables still block.
  Actors can occupy these cells too, but still block one another normally.
- [ ] Mara and Pip rest together in a bedroom. Pip visibly has a child build.
  Nell patrols the lobby and yields; Orin stands behind reception. Space beside
  each actor shows a distinct line. Orin also speaks across the counter at (5,11).
- [ ] Active actors freeze during speech/menu/pause. Closing speech restores
  the scene without a movement jump. Resize/recovery leave the UI usable indoors.
- [ ] Down from the interior arrival (10,14) returns to the exterior steps.
  Repeat entry/exit without bouncing, orphan actors or another input loop.
  Grid/sound settings persist; first entry can render, repeat entries use cache.
- [ ] F2 indoors resets both populations and returns to outdoor (9,15).
  Escape during incoming-actor loading cancels safely; a fresh run still works.

- [ ] Loading shows changing library/asset stages. Escape cancels early and
  later loading at stage boundaries; a second run works with no old graphics.
- [ ] F1 and Help → Controls open the same readable dialog. Arrow keys do not
  move the slime while it is open. Escape closes Help, not the demo.
- [ ] Arrows and held arrows move smoothly. Face:L/R/U/D follows direction.
  Water, trees, boundaries, the signpost and villagers refuse movement and briefly flash
  the slime; they do not change its position.
- [ ] “Space: touch sign” appears only when standing in reach. The slime can
  stand behind the board, cannot cross its post, and can walk around it.
  Space opens the sign dialog; closing it restores the same scene.
- [ ] The 32×32 Mosswater map loads with three trails and ponds. Start is (9,15);
  the sign is at (9,14) and displays its TMX message. Moving those tags or editing
  tile `solid` booleans in Tiled takes effect on a fresh run.
- [ ] North–south paths are continuous rather than horizontal strips. Four-way
  crossings and rotated three-way junctions connect the correct branches.
  Rotating a path/junction in Tiled changes its orientation on a fresh run,
  without changing collision; water animation and the optional grid still work.
- [ ] Four varied villagers appear, including one near the start, and patrol
  roads with directional arm/leg animation. They avoid water/trees/signpost,
  yield to the player's step and to each other, and recover from traffic waits.
- [ ] Tall villagers, slime and sign overlap in foot order. Ground footprints
  block player/villager and villager/villager crossings, including head-on swaps;
  departing cells become available after the step finishes.
- [ ] Near a villager, the footer names them as the Space touch target. Touching
  opens their canned line; arrows do not move actors during speech, Escape
  closes speech without exiting, and patrols resume without held-key jumps.
- [ ] The nearest reachable sign/villager receives Space; the sign wins ties.
  Each villager has a distinct line. F2 restores routes and touch/collision state.
- [ ] Pause, menus and dialogs freeze patrols; F2 restores original routes
  without reloading pictures. A fresh run can change routes but not appearances.
- [ ] Off-screen villagers keep their patrol progress and return at the current
  position/pose without ghosts or stale frames. Pause is visually quiet.
- [ ] Water patches animate every pond, including cells outside the viewport;
  moving/resize/grid/restart retain the same terrain and collision.
- [ ] With the grid off, walking horizontally/vertically leaves no lines between
  ground tiles at 1x/2x/3x app zoom; actors stay aligned with the terrain.
- [ ] Run twice with the same `jrpg-villager-seed`: the second load is faster,
  all art/patrols match, and the outdoor start shows 56 cache hits with no generated images.
- [ ] Missing/damaged cache PNGs regenerate; read-only cache storage does not
  prevent play. New visual recipes/artwork use different entries; patrol seeds do not.
- [ ] Escape during villager-frame loading releases partial images/sprites and
  permits a fresh run.
- [ ] Camera follows in pixels, clamps at map edges, and pins oversized
  viewports to zero. Resize leaves the menu and status bar clean.
- [ ] View Pause/Grid and P/G work. Menus/dialogs/pause stop animation and
  movement; water changes without a brown seam when running.
- [ ] F2 and File → Restart reset player/camera/animation/pause and the quest;
  indoor restart may show scene-loading stages. Grid/sound preferences remain unchanged.
- [ ] If sound is enabled, steps/bumps/sign/UI actions are quiet and distinct.
  View Sound effects/M mutes. Recovery and Exit stop the demo's sound, and
  skipped sounds do not replay later.
- [ ] Escape closes a menu/dialog first, then exits. File → Exit works with
  keyboard and mouse. Host+C interruption followed by Continue/Abort behaves
  correctly; Abort releases the scene and restores the prompt.

## Keepsake quest — GitHub #5 AC-6

Checker: **Trey Tomes**. Status: **UNVERIFIED; separate physical-QA approval required**.
Do not mark these boxes from synthetic keyboard/canvas results. For the first
playthrough, follow the final dialogue without debug coordinates/location help.

- [ ] Record build/runtime revision, viewport/zoom, OS/engine and input below.
  Start fresh, meet Pip/Mara and follow their clues to discover the small marker.
- [ ] Record first-play duration and whether discovery/return feels like a complete
  5–10 minute adventure. A short route is not pacing evidence. A failure needs work
  or an owner-reviewed contract amendment, not a quietly waived criterion.
- [ ] The wooden body/outline/static pale glint is noticeable nearby, not a waypoint.
  It remains inside one cell, with no pulse, beam, arrow, new sound or blocker.
- [ ] Approach from every walkable cardinal side and on-cell; the exact pickup
  footer agrees with Space. Diagonal/distance-two, moving, paused and modal/menu
  input refuse. A reachable sign/NPC takes priority; actors still block movement.
- [ ] Grid on/off and supported zoom/resize preserve grass/tree/water edges and
  marker placement. Check player/actor overlap, depth ordering and recovery.
- [ ] Pick up once: marker disappears immediately and one text inventory item remains.
  Leave/reenter both scenes; no marker reappears while carrying. Return to Pip:
  thank-you consumes inventory once, and repeated speech remembers completion.
- [ ] Pause/dialog/recovery remain usable; F2 clears all quest progress at outdoor
  spawn while preserving grid/sound. Repeat scene transitions and inspect the
  original walls/blankets/pendulum/lanterns and their ordering/pauses.
- [ ] Escape/Abort during preparation releases owned resources; a fresh run works.

First-play duration:
Discovery/legibility observations:
Pacing verdict / required changes:
Physical-QA approval / date:

## Inventory and Quest Journal — #14 AC-4

Checker: Trey Tomes. **UNVERIFIED** until physically observed in WDOS Preview.
Record build, viewport, zoom, keyboard and any clipping or focus issues.

- [ ] At 80 columns open I and Q while stationary. Check empty text, title,
  readability and Escape returning to the original screen without exiting.
- [ ] Speak to Mara before Pip. Confirm Q stays empty until Pip asks, then
  displays the clue once. Resize and refocus with a panel open; confirm world
  motion stays frozen and held movement or Space does not leak on dismissal.
- [ ] Check the inventory description and journal objective after pickup,
  then empty inventory and completion after return. Restart with F2 during
  gameplay. Meet Pip first and check the hint appears only after talking to Mara.

## Floating quest indicators — #18 AC-3

Checker: Trey Tomes. **UNVERIFIED** until observed in WDOS Preview.
Record build, viewport, zoom, alignment, contrast and any stale cells.

- [ ] At 80 columns, approach Pip and Mara in the inn. Confirm the gold ! and
  cyan ? are readable above the intended characters, not over their faces.
- [ ] Move, shrink and regrow the viewport. Check that indicators stay clear of
  other actors, the menu, quest line and footer; no edge pinning or trails.
- [ ] Pause, open menus and dialogs, then close. Reset indoors with F2 while
  marks are visible. Check loading frames and reentry for flashes or remnants.
- [ ] Try both conversation orders. Check clue disappearance, turn-in ! and
  no Pip/Mara symbols after Pip's completion. Confirm Space still targets the same character.
- [ ] #17 (Trey, private extracted candidate): without coordinates or coaching,
  check Orin's ! before accepting and on return, clear of hair and nearby actors;
  check it disappears during delivery and all symbols disappear after both quests.
  Talk across the counter, find Rowan by the prompt, retell the discovery, check Q,
  return and revisit Rowan. Record build, elapsed time, clarity, cue comfort, any
  confusion, and whether the ending lands. Check F2 restores the original names.

## Phase B — v5 standalone (Trey Tomes, unverified)

- [ ] Extract a fresh archive. Note OS, browser, zoom and window dimensions.
- [ ] Compare both icons with v4 at 80 columns and after resizing. Check head
  clearance, readability, gentle motion, no console ink, trails or edge arrows.
- [ ] Talk to Mara before Pip; repeat in reverse after F2. Confirm appropriate
  disappearance, turn-in and completion. Check Inventory, Journal and pause.
- [ ] Restart indoors while icons are visible. Watch loading and reentry for
  stray artwork. Confirm active input and clean exit. Check ordinary WDOS
  Preview separately for the original text fallback, not the v5 sprite path.

## Standalone repeat travel — #19 (Trey Tomes, UNVERIFIED)

Use the same browser, zoom and viewport on the playtest machine. Start a fresh v5 session,
then a fresh candidate session. Record startup separately from first inn entry.
Time three round trips from each doorway input to the correct map with control
restored. Report repeat medians and slowest times separately by direction.
Try Escape during preparation, resizing and F2. Check for missing or stale art,
lingering indicators, console ink, input loss and clean restart. A fresh launch
must work without the previous cache. This is not a Preview persistence test.

## Playtest v6 — Trey Tomes on the playtest machine (UNVERIFIED)

- [ ] Compare first and repeat map crossings against v5 in the same browser.
- [ ] Check browser activation by keyboard and mouse, mute before enabling,
  new cues only, F2 preference retention and silent reload. Record audio route.
- [ ] Check start, new clue, pickup and completion are distinct and comfortable.
  Try the early clue first; check no spoiler, replay or immediate footstep cutoff.
- [ ] Check notices during movement, pause, journal, resize and mute. Report
  readability, timing, overlap and any visual glitches. Verify Preview separately.

## Rowan outdoors (#17 / #18) — Trey Tomes, unverified

- [ ] Record build and viewport. During delivery, find Rowan by the cyan ?
  before the name prompt. Check moving and still poses, head clearance,
  camera edges, crossing actors, resize and pause/menu/dialog recovery.
- [ ] Reenter before delivery. Talk to Rowan: the ? disappears, stays gone
  on repeats, and Orin has the turn-in !. No markers after both quests.
- [ ] On a separate run reset outdoors with the ? visible; check no flash
  or leftover marker. Compare standalone and text fallback separately.

## #24 · Cast study 01 (Trey Tomes, not yet verified)

- [ ] Compare all eight villagers across fresh launches with different patrol
  seeds. Record build, viewport, readability, face/outfit and role recognition.
- [ ] Before speaking, check hidden names remain generic. Meet Lark, Bram and
  Tessa, revisit after a scene change and reset. Confirm Orin introduces Rowan.
- [ ] Complete both quests. Check Pip’s she/her lines, Rowan’s moving marker,
  the unchanged journal sequence, and no random loss or forgotten objectives.

## #52 · Tiled landmarks (Trey Tomes, unverified)

- [ ] Open both maps in Tiled. Check 11 inn and 4 village landmark rectangles,
  including the bedroom threshold and the floor in front of reception.
- [ ] In a fresh game, walk through the bedroom door, speak to Orin across
  the counter and visit the pond. Check that the rectangles add no art,
  collisions or interaction prompts. Record build and observations below.

## Record only what was observed

App/build:
OS/engine:
Input device/layout:
Audio route (if tested):
Passed items / exceptions:

Local pure-model/asset smoke test (from this folder):

```sh
node ../wdos/bin/wdos.mjs tests.lisp
```

The upstream interactive/renderer/recording-audio checks live in the wdos
checkout's `tools/paces-graphics.mjs`. They validate the original demo, not a
promise that future changes to this independent project are covered.
