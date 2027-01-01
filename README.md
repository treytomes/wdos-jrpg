# JRPG prototype

Development follows [SDD](AGENTS.md). Use [GitHub Issues](https://github.com/treytomes/wdos-jrpg/issues)
for the roadmap, work contracts, priorities and delivery status. New clones
enable the issue-reference hook once with
`sh .opencode/skills/sdd/scripts/install_hook.sh` (preserve existing hooks).

See the [dialogue architecture wiki](https://github.com/treytomes/wdos-jrpg/wiki/Dialogue-Architecture)
for the ELIZA research and the boundary between conversation and game state.

An independent copy of the current **working wdos JRPG demo**, ready to become
a larger project. The original `wdos/docs/examples/jrpg-scene.lisp` is unchanged;
this folder is not automatically synchronized with it.

## Private v6 player

Enable sound in the browser with the button or Tab and Enter. Device readiness
and the game’s SFX switch (M or View) are independent. F2 keeps those choices;
reloading starts a new silent browser session. The four quest events show a
short notice even when muted. Early clues are remembered without spoilers.

Generate the isolated site from the pinned sibling with its font atlas via
`node tools/package-v6.mjs /path/to/new-build/site-parent`. Use a new directory;
the adapter verifies the pinned files, applies the browser input-owner guard,
selects portable PNG decode and wires PageAudio only in the generated package.
Serve the resulting site with loopback isolation headers. The internal v5
entry and argument deliberately preserve Phase B activation and cache scope.

## Run

Mount `~/projects/wdos-jrpg` as wdos `/home`, then use a fresh compiled session:

```lisp
(run-file "~")
```

The directory entry selects the lightweight `init.lisp` launcher, which runs
`jrpg.lisp` only when explicitly executed. Interactive boot loads `init.lisp`
automatically, so it must not load the game or prepare assets. To load the game
definitions quietly:

```lisp
(load "~/jrpg.lisp")
(jrpg-run!)       ; interactive
(jrpg-run! 10)    ; finite low-resolution graphics smoke test
```

This project was moved from `lisp-wdos/games/jrpg`; its contents now live directly
at the root of `wdos-jrpg`.
Layers **0, 1 and 2**, including their reserves, must be unused.

Open this folder as a VS Code workspace to use its local `wdos.project.json`.
The canvas preview (or normal browser/Tauri wdos) is needed for interactive
graphics; the extension's plain text runner does not provide a graphics canvas.
In VS Code, open **`jrpg.lisp`** and choose **wdos: Run in wdos Preview**.
**Run Project Application** is a Node text host: use it for the model tests,
not for playing the game. After configuration changes, reload project
configuration and explicitly restart any old REPL/terminal before retrying.
The manifest points to the sibling `../wdos` checkout.

## Runtime and optional bitmap capacity

Use the sibling WDOS checkout at `f439868bef8624e8cf8c3de54224ea4e8be33f80` and
its matching VS Code extension built from that exact revision (version 0.2.0
alone is not proof). Fresh sessions default to 64. The game keeps the same
56/57/64 scene ceilings and does not need a higher limit. On a compatible
host, opt in explicitly before starting a run:

```lisp
(hash-table-set! *env* 'jrpg-expanded-bitmaps? #t)
(run-file "~/jrpg.lisp") ; or (run-file "~") or (jrpg-run!) after quiet load
(hash-table-delete! *env* 'jrpg-expanded-bitmaps?) ; opt out for later launches
```

Only the symbol key with exact #t requests 256. The selector stays yours;
`bitmap-limit` is restored on exit, including errors. Host caps, existing
charges and the 32 MiB backing limit still apply. No settings file is needed.
Automatic home initialization does not acquire graphics or change policy.

## All checks

With Node.js 24+, Python 3.9+ and the sibling `../wdos` checkout:

```sh
node tools/test-all.mjs
```

This discovers unit/guardrail tests, runtime/model/cache/gameplay tests, and the
real VS Code boot test. Use `--list` to inspect discovery without execution.
CI uses the published wdos revision pinned in `.github/workflows/ci.yml`.
Overall Lisp game-source line coverage is currently **UNVERIFIED**; the 80%
target is reported, not a merge gate. See `AGENTS.md` for ownership and QA rules.

## What is here

- `init.lisp`: lightweight home initialization and directory-entry launcher.
- `jrpg.lisp`: the complete prototype and `jrpg-run!` entry.
- `game/agents/`: one identity, visual seed and trait list per villager.
- `villagers.lisp`: roster validation, bounded road routes, traffic yielding,
  movement/animation and run-local sprite state.
- `world.lisp`: validated scene data, portal links and authored inn actor tags.
- `tiles.lisp`: compact render indices and symmetric indoor-wall orientations.
- `furnishings.lisp`: raised wall faces/decorations and depth-sorted blankets.
- `quest.lisp`: pure run-owned keepsake transitions, inventory and interaction selection.
- `cache.lisp` / `cache/`: optional persistent generated-art PNG cache.
- `vendor/`: project-owned snapshots of the paper-doll model/SVG/geometry cache;
  no workshop UI or sibling-folder mount is needed at runtime.
- `assets/images/`: terrain, slime, sign, inn scenery, keepsake and quest indicator SVGs.
- `assets/maps/mosswater.tmx`: 32×32-cell Tiled world, terrain and entity tags.
- `assets/maps/inn.tmx`: 20×16-cell inn, rooms/furniture, exit and four residents.
- `assets/tilesets/terrain.tsx`: external atlas and tile collision flags.
- `assets/sounds/`: owned copies of `wall`, `pickup` and `rotate` recipes.
- `tests.lisp`: quiet-load, local-asset and pure model checks.
- `tools/test-vscode-boot.mjs`: real read-only VS Code interactive boot regression.
- `tests-cache.lisp`: compiled PNG round-trip, damaged-entry and refusal checks.
- `ACCEPTANCE.md`: actual-app checklist, not a claim of physical acceptance.

Assets resolve relative to the initializer, not the current directory or the
runtime's `/usr` palette. Editing these copies does not change system assets.
Edit `assets/images/sign.svg` for the village sign. The inn uses `wall*.svg`,
`blanket.svg`, `pendulum.svg` and `lantern-light.svg` in the same directory.
Keep their view boxes and transparent padding to preserve placement. Relaunch
for edits to take effect; the image cache uses the SVG text as part of its key.

Standard `console-ui`, `tiled`, `svg`/`xml`/`raster`, `sfx`/`audio-synth` and the compiled
display/input/audio APIs remain **wdos dependencies**, not vendored libraries.
Use the updated wdos runtime with per-tile Tiled properties and
`set-tile-origin!` for smooth camera scrolling.
The paper-doll snapshots come from `../lisp-wdos/games/villager`; the original upstream JRPG
remains independent. No new license has been assigned here.

## Test layout

Keep gameplay and portable scenario decisions in WDOS Lisp. The native drivers
in `tests/host/` boot actual VMs and workers, inject input, and independently
observe graphics, resources, faults and audio. `tests/*.test.mjs` covers repository
and asset guardrails. `tools/` contains development commands, including packaging,
Git policy, artifact output and the serial runner. List suites with
`node tools/test-all.mjs --list`; run individual host scripts from the project root.
Do not put tests into the standalone game manifest or add a second input owner.

### Following a test from Lisp to the host

Read the standalone scenarios in play order:

1. [Pip’s Keepsake](tests/scenarios/pips-keepsake.lisp) starts at the inn entrance
   and finishes by Pip. The host verifies the searching image charge and pickup.
2. [The Long Way Home](tests/scenarios/the-long-way-home.lisp) continues from that
   position. It also runs against the text-profile harness’s own keepsake journey.
3. [Introductions](tests/scenarios/introductions.lisp) is a separate controlled
   encounter for hidden names, collision, travel and F2.

Name a route with [scenario landmarks](tests/scenarios/landmarks.lisp):

```lisp
(walk-from inn-entrance
  (walk-to main-hall)
  (walk-to bedroom-hall)
  (walk-to bedroom-door)
  (walk-to bedside)
  (walk-to beside-pip))
```

`walk-from` declares the expected starting tile, not a teleport. Each `walk-to`
is a straight leg; give a waypoint at every turn. A route cannot cross a scene
boundary. Keep portal actions and live patrol selection explicit. Adjacent legs
in the same direction can share a range, but the host verifies every step.
This is authored routing, not automatic pathfinding. The [Landmarks layers](#named-standing-cells-in-tiled)
supply the positions. The Lisp scenario chooses the bends; low-level tests still
check exact cells independently. A moved target may need a different approach.

A walk such as `(up 13 7 10)` visits rows 13 through 7 at column 10. Ranges
include both destinations, not the starting tile. `(doorway)` lets the host
handle a blocked entrance without accepting a missed step. The Lisp forms
describe **test actions**, not the production quest definitions in `quest.lisp`.

The pinned WDOS reference evaluator builds a list of steps for the selected patrol.
The host checks command names, argument shapes and walk ranges before executing the
plan against the live player. The scenario cannot award quest credit. It is trusted
test source, not a user script or an alternative game engine. The host still checks
actual dialogue, movement, markers and the journal. The cast and controlled runtime
fixtures in `tests/fixtures/` load only into the test filesystem.

```sh
node tests/host/test-errand.mjs       # both quests using keyboard input
node tests/host/test-introductions.mjs # controlled introduction and reset checks
node tests/host/test-cast.mjs         # compare the eight idle frames
ROWAN_CASE=reset node tests/host/rowan-checks.mjs
```

### Optional host compiler experiment

`tests/fixtures/peak-slots.lisp` demonstrates a pure resource policy, not a
replacement for observing real host allocations. To run the separate experiment,
use Node 24 with a clean, trusted WDOS compiler checkout at
`8e711b52593ef5f6bc19a79c2cdad6dc010c9e63` with its build dependencies installed:

```sh
WDOS_COMPILER_ROOT=/path/to/compiler-checkout node tests/host/probe-compiler.mjs
```

The probe compiles in memory, uses the matching host runtime and compares 315
cases against independent JS arithmetic. No emitted file is shipped. This newer
compiler is **not** needed for normal development, testing or packaging. The game
still uses the pin in CI. Keep VM instrumentation, worker control, browser audio
activation, native filesystem operations and independent verification on the host.

## Villagers

Eight authored identities live under `game/agents/`. Rowan, Lark, Bram and
Tessa walk the roads; Mara, Pip, Nell and Orin use the inn map’s placements.
Each character’s visual seed is fixed. Traits describe the cast; they do not
trigger random events or alter the two authored quests. On the trails, Lark,
Bram and Tessa introduce themselves on first contact. Orin introduces Rowan.

Each normal run generates four road patrols. One starts near the player, with the others distributed over the
world. Routes use the current Tiled ground matrix and collision metadata, not
hard-coded coordinates. A saved route has at most 17 cells; traffic replans are
bounded to 18. Villagers patrol both ways with 320ms steps and short rests.

They reserve their current/destination ground-footprint corridors, yield to the
player's current step, and choose another road route after a sustained blockage.
Villagers block the player and each other: actors cannot cross occupied or
reserved movement corridors, including head-on swaps. A departing villager's
cell becomes available when its step finishes. Terrain, map edges,
the spawn cell and signpost are respected. Pause, menus and dialogs freeze
patrols; F2 restores their original routes/positions while keeping appearances
and images. F2 clears introductions and quest progress. A fresh run can vary
patrols without rerolling anyone’s appearance.

Stand within one tile of a villager and press **Space** to touch them. Each has
authored dialogue in a standard dialog; no ELIZA engine is loaded yet. The nearest
reachable sign/villager is selected using actual world positions; the sign wins
ties. The footer names the current target. Dialogs freeze player/patrol movement,
and Escape closes the dialog rather than exiting. Held movement is not replayed
on close.

Actor collision uses the same **20×12 ground footprint** as the slime/sign
collision, not the tall sprite artwork. Whole-step sweeps are reserved before
movement begins, so different player/villager speeds cannot tunnel through one
another. Off-screen villagers retain collision and traffic behavior.

Off-screen villagers keep simulating and reserving cells, but are hidden and
emit no position/image updates until they return to a conservative viewport
margin. Re-entry updates the current position and animation frame. The slime
and its shadow likewise avoid redundant position writes, including while paused.

All twelve directional/standing/walking images per villager are loaded or rendered during
the cancellable loading stages. Outdoors owns **56 bitmap images**, or **57** while
the keepsake is exposed or during a graphical visit that starts with a delivery
for Rowan. Those two uses never overlap. Indoors owns **64** with text indicators or **66** with two animated icons,
including eight inn-only furnishing images. Movement/camera/turning never rasterizes SVG or allocates images. Raising
the population beyond four requires sharing banks or another resource strategy.

Each map has four actors, but only the active map owns actor images/sprites.
Transitions retain both populations' model state, detach/release outgoing scenery
and its backing, release the outgoing actor bank, then load/render incoming images
through the same PNG cache. The budget stays at **64 or 66 live images** respectively, not two
simultaneous 48-frame actor banks. Off-map actors
are frozen; they resume when you return. First entry may take several seconds
to render resident artwork; later entries use the PNG cache. Escape during a
loading stage cancels the run and releases partially loaded resources.

Slime, shadow, sign and villager images use a common 64×96 foot-aligned canvas.
Slime/sign artwork is positioned within it using SVG view-boxes, preserving
their old world placement. Sorting by sprite center now also sorts by feet,
so tall villagers overlap the slime and sign correctly.

Finite 1..10-frame evaluator smoke runs deliberately omit villagers and retain
their low-resolution/journal-safe behavior.

To check or explicitly refresh the three owned snapshots:

```sh
node tools/vendor-villager.mjs --check
node tools/vendor-villager.mjs --update
```

Review generated changes before committing; the runtime never synchronizes
these files automatically.

## Generated asset cache

The standalone graphical player uses a new private WDOS `/tmp/mosswater-v6/`
directory for this session only. Reloading discards the cache. Only assets that
can return on a later map visit are cached: actor frames, inn furnishings,
indicators and the keepsake. The current limit is 107 paths (2,669,448 encoded
PNG bytes at the pinned codec, not total RAM). No game progress is stored.
If the directory already exists or cannot be created, the game renders uncached.

The actor index remembers filenames, not live bitmaps. On a hit the game skips
rebuilding and fingerprinting the actor SVG. Progress repaints are grouped while
Escape is still checked at every stage. First entry still requires artwork
preparation. Neither Preview nor other text-indicator launches use this policy.

Non-standalone runs on writable mounts save generated terrain/water/grid atlases, slime
frames, shadow, sign, and villager frames under **`cache/`**, relative
to this initializer. PNGs are ignored by Git; no runtime/compiler changes are
needed. The first run fills the cache, and later runs load matching artwork.

Keys include a cache-format version, dimensions, SVG content/view-box/frame,
and villager recipe/pose. Artwork edits select new entries automatically;
change the `v1` prefix in `cache.lisp` after changing rendering/atlas algorithms.
Cached dimensions are checked, and missing, truncated or invalid PNGs regenerate.
Read-only mounts or failed writes fall back to rendering; failures stop further
cache writes for that run, without failing gameplay. Loading remains cancellable.
Finite smoke runs and quiet module loading do not write cache files.

Patrol routes can change without invalidating the fixed cast’s artwork. To
repeat the same patrols, choose a route seed:

```lisp
(load "~/jrpg.lisp")
(parameterize ((jrpg-villager-seed 2026))
  (jrpg-run!))
```

Changing that seed affects routes, not identities. To run without reading or writing the cache:

```lisp
(parameterize ((jrpg-asset-cache-enabled? #f))
  (jrpg-run!))
```

`jrpg-asset-cache-stats` records the latest run as
`#(hits generated saved write-refusals)`. The cache is disposable: its PNGs may
be removed while the game is stopped. Old versions/seeds are not automatically
pruned; changing artwork can grow the folder. Persistence depends on the
mounted `/home` provider; memory-only mounts lose the cache at shutdown.

The compiled synthetic/memory-VFS regression checks all **56 outdoor PNGs** on a warm
fixed-seed start, with **zero rendering/saves**. Inn furnishings load on entry;
the keepsake prepares once when a searching village is exposed. Actual filesystem/desktop timings
may differ; the test prints cold and warm loading samples.

## Rendering performance

The follow camera snaps to whole game pixels, shared by terrain and actors,
so moving tiles do not expose fractional-edge seams at integer app zoom.
World movement and collision still use the original interpolated coordinates.

Use the updated wdos runtime: sprite frame/tint changes retain immutable
conversions, with selective per-surface LRU eviction under the unchanged
32-surface/4-million-pixel limits. Tile rendering uses a reusable spatial index
and preserves insertion/covering order.

Water animation uses `set-tile-cells!` to atomically patch just the water cells
inside the declared 32×32 world, including off-screen cells. Initial setup and
F2 still install a complete map. Maps with more than 240 water cells fall back
to full-map transactions to retain whole-phase atomicity.

The compiled regression checks water-patch use, no redundant paused position
mutations, visible patrol reset, cached assets, and repeat/cancel/quota cleanup.
In the same 640×480 synthetic 2.5-second profile, standing-scene surface uploads
fell from 204 to 9, walking uploads from 126 to 2, and paused repaints from about
150 to 2. Standing tile-record visits fell from 151,552 to 8,118. Full-map water
updates were replaced by small patches. These are scoped operation counts,
not physical GPU/FPS certification.

## Playtest v5: animated indicators

The standalone package uses `v5.app.json` and `play-v5.lisp` with exactly
`--mosswater-v5`. In a fresh standalone session only, the launcher requests
expanded capacity and places the animated SVGs on their own sprite layer.
The motion is shared: ±3 logical pixels over two seconds. The offer and clue
mean the same thing as the text indicators below. Pause, menus and dialogs
hide both icons. The ink-free standalone console is required: do not mount
this layout over an interactive terminal.

In graphical mode the HUD is on 0, icons on 1, actors on 2 and terrain on 4.
The protected console stays on 3. Slot 4 or its reserves in use, or an effective
limit below 66, selects the text layout before acquisition. An unavailable
required slot (0–2) or failed allocation is an error, not a reason to overwrite
another display. Ordinary launches, including Preview, keep text indicators.

## Floating quest indicators (#18)

A gold **!** above Pip means she has a quest to offer or you can return the
keepsake. A cyan **?** above Mara means she has a useful clue you haven't heard
this run. Speaking to her early removes the question mark without starting the
quest. After Pip’s quest, Orin has a gold **!** to offer the next errand and
again when it is ready to turn in. While carrying his message, look for a
cyan **?** moving with Rowan along the village trails. It disappears as soon
as you deliver the message. Neither symbol changes who you can reach with Space.

Indicators follow the camera. They disappear when clipped, when they would
cover a character or the HUD, and during loading, pause, menus and dialogs.
In text mode they use the existing overlay without extra bitmap slots.

## Inventory and Quest Journal (#14)

While standing still, press **I** for inventory or **Q** for the journal.
Both pause the world. Press **Escape** to return, then press a movement or
interaction key again. Close other dialogs and menus and unpause first.
The journal remembers clues you heard before accepting a quest, but shows
nothing until the quest starts. F2 in gameplay clears the run and its clues.

## Pip's wooden keepsake

Speak with Pip in the inn to start; Mara gives a repeatable pond clue. While
searching, a small wooden keepsake with a static pale glint appears outdoors.
Stand on its cell or a cardinally adjacent cell and press Space when the footer
says **“Space: pick up wooden keepsake”**. A reachable sign/NPC takes priority;
movement, pause, menus and dialogs refuse pickup. The marker is not a collider.

Pickup removes the world sprite and shows **Inventory: Wooden keepsake** until
you return it to Pip. Her thank-you opens once as the item is consumed; later
family speech remembers the return. Progress survives scene transitions, but F2
clears the quest/inventory/completion and returns to the outdoor spawn, preserving
grid/sound settings. A fresh run starts fresh; there is no save system or currency
reward. Marker preparation uses the existing cache/loading/cancellation path.

Physical discovery, legibility and 5–10 minute pacing remain **UNVERIFIED**.
The separate owner-approved checklist is in `ACCEPTANCE.md`.

## Controls

Arrows move; Space touches the selected nearby sign/villager or picks up the
eligible keepsake; F1 opens Help; F2 resets at the outdoor spawn (scene changes
may load cached artwork). P/G/M toggle pause/grid/sound. F10 or Alt+F/V/H opens menus.
Escape cancels loading at a stage boundary, closes a menu/dialog, or exits.
Sound needs genuine Enable sound in browsers; Tauri uses its existing startup
policy. Only the prototype's own voice is stopped.

## Edit the world in Tiled

Open `assets/maps/mosswater.tmx`. The world has 32×32 cells at 64×64 pixels
(2048×2048 pixels), with three trails, ponds and trees. Save the **Ground** layer
as CSV; use a finite orthogonal, right-down map with this one external tileset.
Compression and Tiled tile animations are not supported.

In `assets/tilesets/terrain.tsx`, every tile has a boolean **solid** property:
grass/path are false, water/tree are true. The **water** boolean identifies the
tile animated by the game's cached reflected atlas; animation does not change
collision. The SVG's intrinsic size is **2112×64 pixels**, with thirty-three tiles.
The runtime keeps all eight orientations of ordinary tiles but shares identical
wall orientations: 243 base variants plus eight water-animation tiles fit an
eight-column **512×2048 atlas**, within the PNG pixel limit. Source tile IDs
and runtime orientation IDs remain distinct. Sharing orientations adds no images
or layers; raised scenery uses its separate eight-image bank described below.

The atlas adds a **four-way crossing** and a **three-way junction** (north,
east, west). Use Tiled's normal tile rotation tool to turn the straight
east–west path north–south, or orient the three-way junction. Standard TMX
GID flags encode rotation; there is no custom `rotation` property to maintain.
Both horizontal/vertical flips and quarter-turns are supported for these square
tiles. The game caches all eight orientations at load time; collision always
uses the original tile's `solid` boolean.

The map now uses north–south connectors between the three trails, four-way
crossings on the middle trail and three-way junctions on the outer trails.
In CSV, a straight path is GID `3`, a 90° clockwise path is `2684354563`,
and a 180° three-way junction is `3221225478`. Prefer Tiled's rotation tool
over hand-editing these encoded values.

### Town hall exterior

The hall sits northeast of the starting crossroads, spanning **columns 12–16,
rows 10–13** (five tiles wide, four tall). A south-facing door at **(14,13)**
opens onto walkable stone steps at **(14,14)**, connected to the middle trail at
**(14,15)**. From spawn, walk east along the trail and north toward the steps.
The roof, walls and windows are solid. Press **Up from the steps (14,14)** to
enter the inn through the door; approaching the door from the side is blocked.
Building geometry lives entirely in the Ground layer, so it adds no sprites,
display layers or bitmap handles. Roof cells also block movement.

The original SVG artwork uses red roof tiles, warm plaster, timber framing,
blue window glazing, a wooden door and stone steps. Reusable pieces in the
existing Terrain tileset (zero-based local IDs):

| IDs | Pieces | Solid |
| --- | --- | --- |
| 0–5 | Existing terrain/path pieces, unchanged | Existing rules |
| 6–8 | Roof ridge: left, middle, right | Yes |
| 9–11 | Roof eave: left, middle, right | Yes |
| 12–14 | Outside wall: left, middle, right | Yes |
| 15 | Window wall | Yes |
| 16 | Closed door wall | Yes |
| 17 | Stone doorstep over path | No |
| 18–19 | Wood floor / lobby carpet | No |
| 20 | Interior wall | Yes |
| 21 | Open interior doorway | No |
| 22–23 | Bed frame/pillow / mattress/footboard | No |
| 24–26 | Reception counter / office desk / dining table | Yes |
| 27 | Stool | No |
| 28 | Bookshelf | Yes |
| 29 | Exit threshold | No |
| 30 | Indoor wall three-way: north, east, west | Yes |
| 31 | Indoor wall four-way | Yes |
| 32 | Indoor wall corner: north, east | Yes |

Reuse the middle pieces to build wider exteriors in Tiled. Keep building tiles
solid and place a walkable approach outside each door. A separate portal tag
defines the entry direction and destination; tile appearance does not execute
actions. New source artwork and atlas dimensions automatically
select new terrain PNG-cache keys without invalidating villager artwork.

The exterior **Entities** object layer contains three 64×64 grid-aligned rectangles.
Coordinates and tile positions are zero-based:

- Class **spawn**, at cell (9,15): starting position and F2 restart position.
- Class **sign**, at cell (9,14): sign position; its name becomes the dialog
  title and string property **message** becomes the displayed text (supports
  newlines). Integer properties **collider-x/y/width/height** describe its local
  solid post, currently (26,48,12,10). The board remains overhead.
- Class **portal**, at (14,13): `direction="up"`, `destination="inn"`,
  `arrival-column=10`, `arrival-row=14`.

Move these rectangles and edit the sign message in Tiled, then start a new run
to reload them. Keep exactly one spawn, sign, portal and one Ground tile layer;
the prototype validates tags and both portal destinations before installing a run.
An empty tile is not walkable. Assets remain local; the upstream demo is unchanged.

### Named standing cells in Tiled

Open [inn.tmx](assets/maps/inn.tmx) or [mosswater.tmx](assets/maps/mosswater.tmx).
Select the **Landmarks** object layer and use Tiled’s rectangle tool with snapping
to the 64-pixel grid. Set **Class** to `landmark` and **Name** to a unique key
within that scene. Use 1–64 ASCII lowercase letters or digits, starting with a
letter, with optional single hyphens between parts. Keep the layer and objects
visible in the saved map. These rectangles are metadata; the game draws nothing
for them. Use one unrotated, in-bounds 64×64 rectangle on nonempty, nonsolid
Ground. Do not use a point, polygon, tile object or a second Landmarks group.

For example, `bedroom-door` marks the actual interior doorway at tile (3,6).
`reception-counter` is the standing cell in front of Orin, not the solid desk.
`pond-bank` is the approach, not the keepsake. A landmark is not a reservation,
portal or pathfinding guarantee. Find roaming characters via live identity and
interaction range instead. Keep spawn, sign, portal and actor tags in Entities.

```lisp
;; Given validated data from %jrpg-world-data:
(%jrpg-landmark inn-data "bedroom-door")  ; => (inn 3 6)
```

Lookup returns a fresh list. A missing key is an error; older maps without a
Landmarks layer still load for gameplay. Only the scenario adapter translates
`mosswater` to `village`. It reads a fresh snapshot per test process with WDOS
`tiled-load`, not an XML parser in JavaScript. Start a new run after edits.
The 15 required bindings are in [landmarks.lisp](tests/scenarios/landmarks.lisp).
If a named position changes deliberately, inspect the independent expectations
and scenario turns before changing them. No stale coordinate fallback is used.

### Mosswater Inn

The hall now hosts an inn in **`assets/maps/inn.tmx`**, using the same external
Terrain tileset and a single editable Ground layer. The interior has:

- Two bedrooms across the northwest/north-center, with beds and open doorways.
- A northeastern office with a desk, stool and bookshelves.
- Reception on the lobby's left and a two-table dining area on the right.
- A carpeted center aisle leading to the south exit.

Entry places you at **(10,14)**. Walk north to explore; press **Down at (10,14)**
to return to the exterior steps at **(14,14)**. Arrival squares lie outside
the exit triggers, so entry does not immediately bounce back out. Only authored
up/down approaches activate portals; held/queued keys are cleared across the
loading boundary. The same UI loop, layers, player sprites, tile sets and
sound bank are reused. Grid/sound settings survive entry and exit.

Four actor rectangles provide seed-stable appearances, names and canned lines:

| Actor | Start | Behavior |
| --- | --- | --- |
| Mara, guest | (2,3) | Rests in the first bedroom |
| Pip, child | (4,3) | Stays with Mara; explicit child build, no facial hair |
| Nell, cleaner | (8,8) | Patrols the lobby to (8,12), yielding to actors |
| Orin, manager | (5,9) | Stands behind reception |

Use **Space** beside an actor. Orin can also be addressed across the reception
counter from **(5,11)** without walking through it. Counters, desks, tables,
bookshelves, walls and actors block movement; beds and stools do not.
Speech/menu/pause freeze all active movement.

#### Raised walls, stools and blankets

East–west wall branches have tall plaster faces above their original footprint.
Their transformed connection masks choose full or end faces; north–south walls
retain the original narrow profile. A clock hangs at (5,6), a wall bookshelf at
(15,9), and lanterns decorate the ends. Decorations are visual, not new blockers.

Stools have no backs and are walkable, so the player or an actor can occupy their
cells. There is no separate sit action/pose. Beds at (5,2–3) and (10,2–3) are also
walkable: frames, pillows and mattresses stay on Ground, while transparent blue
blankets are scenery sprites above them. Enter a bed's foot cell to slide beneath
the blanket; walk south out of it to draw in front again. Actor collisions remain
active on beds and stools.

Eight cached scenery images (five wall faces, one shared blanket, a pendulum and
a shared lantern light) stay outside
the full terrain atlas. Scenery shares the existing y-sorted actor layer, with
transparent padding positioning its art above its depth anchor. Camera changes
translate it with Ground; transitions detach/release scenery sprites and images,
then reacquire only on inn entry through the PNG cache. No extra display layer is needed. Current bed overlays assume
unrotated north–south two-cell beds, as authored in `assets/maps/inn.tmx`.

The clock pendulum sways two pixels either side on an eight-step, 1.28-second
cycle. Lantern flames and their small glow flicker through four warm tints every
120ms, staggered by wall position. Only the separate pendulum/light sprites
change: wall frames, clock faces and lamp housings remain still. These are
cosmetic loops, not time-of-day simulation or ticking sounds.

Animation uses the same game clock as actors/water: pause, menus and speech/help
freeze it, and resuming continues without a wall-clock catch-up. Camera movement
preserves the pendulum offset; transitions/F2 reset the decorative cycle with the
scene. Phase changes issue only a position or tint update, never SVG rendering,
image allocation, or blanket/collision changes.

Actor tags have `role` (guest/child/cleaner/manager), integer `seed`, name and
string `message`. Optional integer `walk-column` / `walk-row` define an
axis-aligned patrol endpoint; without them the actor stays put. Routes must
remain on walkable cells and clear of the arrival/exit. Portal tags have a
whitelisted `destination`, up/down `direction`, and integer arrival coordinates.
No text or tag property is evaluated as Lisp.

#### Connected indoor walls

Use **tile 20** for east–west walls; rotate it 90° in Tiled for north–south
partitions, exactly like the straight path tile. **Tile 30** is a north/east/west
T-junction; rotate it to choose the closed side. **Tile 31** joins all four
directions. **Tile 32** is a north/east corner, rotatable for boundary turns.
These are zero-based local IDs; their ordinary CSV GIDs are 21, 31, 32 and 33.

The inn now uses rotated straight walls, T-junctions and corners to connect its
partitions and perimeter. Its current floor plan does not need a cross-junction,
but the four-way piece is available for new layouts and tested in every
orientation. Doorways/exit thresholds remain separate walkable tiles, and room
access, furniture and actor routes are unchanged.

The wall shapes have matching centered plaster bands and symmetric timber
outlines. Their open ends are not stroked, avoiding dark caps at joins. All
wall orientations/intersections remain solid through the original tile's
`solid` property; rotation never changes collision. Tiled's usual H/V/D flags
are supported. This is an explicitly authored tile layout, not an autotiler.
Only identical wall orientations share backing pixels; other artwork retains
every authored flip/rotation.

**F2 resets both populations and returns to the outdoor spawn**, preserving
grid and sound preferences. Esc closes a speech/menu or exits the game normally.

## Check

From this folder:

```sh
node ../wdos/bin/wdos.mjs tests.lisp
node tools/test-vscode-boot.mjs
node tests/host/test-runtime.mjs
```

The headless test does not claim interactive graphics, physical input, audio or
app acceptance. `tests/host/test-runtime.mjs` additionally exercises a compiled worker with
native display objects and synthetic canvas/keyboard: all 1,024 map cells,
rotated-path/junction and furniture pixels, tagged sign dialog, villager patrol/pause,
foot alignment, entry/exit/reentry, resident speech and collision, indoor restart,
two clean runs, partial actor/transition-loading cancellation
and image-quota refusal preserving caller images. It is not physical
rendering certification. Use `ACCEPTANCE.md` for those observations.

Reference checks run one test per datum with a test-only 20-second deadline,
because validating the larger SVG sheet exceeds the reference kernel's default
five-second deadline. Compiled checks and production runtime limits are unchanged.
