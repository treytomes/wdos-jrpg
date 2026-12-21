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
  without reloading pictures. A fresh run creates a different population.
- [ ] Off-screen villagers keep their patrol progress and return at the current
  position/pose without ghosts or stale frames. Pause is visually quiet.
- [ ] Water patches animate every pond, including cells outside the viewport;
  moving/resize/grid/restart retain the same terrain and collision.
- [ ] With the grid off, walking horizontally/vertically leaves no lines between
  ground tiles at 1x/2x/3x app zoom; actors stay aligned with the terrain.
- [ ] Run twice with the same `jrpg-villager-seed`: the second load is faster,
  all art/patrols match, and cache stats show 64 hits with no generated images.
- [ ] Missing/damaged cache PNGs regenerate; read-only cache storage does not
  prevent play. New seeds/artwork use different entries.
- [ ] Escape during villager-frame loading releases partial images/sprites and
  permits a fresh run.
- [ ] Camera follows in pixels, clamps at map edges, and pins oversized
  viewports to zero. Resize leaves the menu and status bar clean.
- [ ] View Pause/Grid and P/G work. Menus/dialogs/pause stop animation and
  movement; water changes without a brown seam when running.
- [ ] F2 and File → Restart reset player/camera/animation/pause immediately
  without the loading log; grid and sound preferences remain unchanged.
- [ ] If sound is enabled, steps/bumps/sign/UI actions are quiet and distinct.
  View Sound effects/M mutes. Recovery and Exit stop the demo's sound, and
  skipped sounds do not replay later.
- [ ] Escape closes a menu/dialog first, then exits. File → Exit works with
  keyboard and mouse. Host+C interruption followed by Continue/Abort behaves
  correctly; Abort releases the scene and restores the prompt.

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
