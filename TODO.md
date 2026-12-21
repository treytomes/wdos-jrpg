# JRPG roadmap

This is a planning backlog, not an accepted spec. Follow `AGENTS.md`; behavior
changes require an accepted GitHub issue. SDD adoption is tracked in
[issue #1](https://github.com/treytomes/wdos-jrpg/issues/1), not in this checklist.

Give the player reasons to explore Mosswater while preserving the standalone
game, scene transitions, collision, pause behavior, caching and cleanup.

## 1. Next milestone: Pip's lost keepsake

Build a complete 5–10 minute adventure connecting the inn and village.

- [ ] Write the quest: speak with Pip and Mara, follow clues outside, find the
  keepsake, and return it for a reward.
- [ ] Add a tiny inventory for quest items.
- [ ] Track quest progress and prevent duplicate pickups/rewards.
- [ ] Add quest-aware dialogue and a clear completion moment.
- [ ] Test the complete quest across scene changes and F2 restart.

## 2. Make the inn useful

- [ ] Let Space on a stool sit down, with a way to stand up again.
- [ ] Offer “Rest until morning” when interacting with a bed.
- [ ] Let Orin offer a room and supper.
- [ ] Preserve blanket layering and actor collision during sitting/resting.

## 3. Richer conversations

- [ ] Add a few authored dialogue choices for each resident.
- [ ] Change responses after discoveries and quest milestones.
- [ ] Consider optional ELIZA chatter later; keep it separate from authored
  quest dialogue and progression.

## 4. Daily routines

### Day/night clock and lighting

Planned only for now; establish the clock and lighting before adding schedules.

- [ ] Add a configurable game-time multiplier, initially **10× real time**:
  one game hour takes six real minutes. Keep the rate easy to tune.
- [ ] Keep one shared day/time across the village and inn, independent of the
  scene-local animation clock that resets on transitions.
- [ ] Advance time from active gameplay elapsed time; freeze during pause,
  menus and dialogue, without catching up to wall-clock time on resume.
- [ ] Show the current game time in the HUD and define F2's starting day/time.
- [ ] Define smoothly interpolated dawn, daylight, dusk and night color/alpha
  values rather than abrupt palette changes.
- [ ] Prototype a translucent solid-color world overlay: warm at dawn/dusk,
  cool blue and darker at night, with the UI remaining readable and untinted.
  Evaluate layer placement first: UI/actors/terrain currently occupy slots
  0/1/2, slot 3 is protected console, and slots 4–7 sit behind it. Consider
  reusing the existing UI layer's translucent backgrounds if preferable.
- [ ] Use softer, warmer indoor shading and keep lantern light visually useful
  at night; avoid allocating additional bitmap images for lighting.
- [ ] Make “Rest until morning” advance to the next defined morning, refresh
  lighting and notify schedule/quest systems without simulating every skipped
  movement step.
- [ ] Test midnight rollover, multiplier changes, scene transitions, resting,
  pause/resume, F2, grid toggling, overlay ownership and cleanup.

### NPC schedules

- [ ] Have guests eat, Nell clean rooms, and Orin visit the office.
- [ ] Brighten lanterns toward evening.
- [ ] Keep routines frozen during pause, menus and dialogue, and retain
  off-scene state without simulating inactive actors.

## 5. Another place to explore

- [ ] Choose a small garden, woodland shrine, or cellar as the next destination.
- [ ] Give it a distinct mood and a secret to discover.
- [ ] Connect it through the existing scene/portal system.

## 6. Presentation polish

- [ ] Add a compact dialogue panel with character portraits.
- [ ] Add subtle footsteps and room-specific ambience.
- [ ] Add a few rugs, plants, and other details without overcrowding rooms.

## Technical foundation

- [ ] Improve repeated VS Code preview startup with persistent asset caching;
  shape and accept [draft spec #2](https://github.com/treytomes/wdos-jrpg/issues/2)
  before changing behavior.
- [ ] Plan additional artwork around the current **64-image limit**, using
  shared artwork or scene-specific loading before expanding image banks.
- [ ] Extend model/runtime regressions and `ACCEPTANCE.md` alongside features.
- [ ] Review new visuals and interactions in the physical app.
