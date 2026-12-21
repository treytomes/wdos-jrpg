# ELIZA as a villager dialogue engine

## Recommendation

Use the **pure ELIZA core with JRPG-authored village profiles**, not ELIZA's
standalone chat application or its default assistant/therapy-style scripts.
Keep one conversation session per villager, and render dialogue within the
existing JRPG application/input loop.

This is a good fit for short, authored conversations about names, occupations,
local places, rumors and explicit favors. It is not an open-world reasoning
engine, autonomous planner or reliable extractor of quest actions from prose.

## Verified engine capabilities

`nlp/eliza/core/eliza.lisp` exposes:

- `make-eliza [profile]`: independent session with response counters and memory.
- `eliza-reply session text`: bounded matching/reassembly and a returned string;
  no screen, input reader, network request or automatic persistence.
- `eliza-reset! session`: reset one session without changing others.
- `eliza-quit? text [profile]`: recognize complete farewell commands without
  exiting the game.
- Choice metadata APIs for optional authored topic buttons.

Profiles support prioritized literal/wildcard/synonym rules, reflected captures,
rotating replies, fallback text, and optional bounded FIFO recall. A custom
profile replaces the default rules rather than implicitly inheriting them.

The dependency closure is seven files, totaling **79,065 source bytes** in the
investigated checkout:

```text
core/eliza.lisp
core/rules.lisp
core/validation.lisp
core/matcher.lisp
core/profile.lisp
core/choice.lisp
profiles/original.lisp
```

The original profile remains a core dependency, but villagers need not select
it. No VADER, Expert, Chat, authoring UI, network, external models or historical
archives are required.

An isolated temporary Node/VM probe registered an original Mosswater profile
and made four sessions. **13 checks passed in each evaluator**, covering
independent rotation, local-topic answers, reflected captures, inert code-like
input, farewell boundaries, blank/oversized input, failure preservation and
reset isolation. A 200-turn sample across the four sessions took **32 ms in the
reference evaluator and 30 ms compiled**. These are small synthetic engine
samples, not in-game UI/startup or physical desktop measurements.

## Villager design

Give each villager a stable, seed-selected identity and occupation separate from
its appearance recipe. Example authored roles: gardener, courier, carpenter and
local storyteller. Names, voice and interests must not be inferred from skin,
clothing or facial hair.

Start with role-specific greetings, identity, work, sign/trail/pond information,
one rumor and one explicitly offered favor. Author useful fallback replies
that suggest known topics rather than repeatedly asking therapeutic questions.
Two or three alternatives per topic provide variety without invented lore.

Use a small fixed set of registered role profiles, not a new registry ID for
every random seed. The registry is capped at 16 total profiles; replacement
requires increasing versions and makes affected sessions stale. Register once
through cached `require`, retain sessions when closing/reopening dialogue, and
reset them explicitly on F2/new population according to the game's chosen
restart policy.

Start without FIFO recall. Its queue contains up to eight rendered topic
strings, not durable facts, relationship history or quest state.

## UI integration

1. Add a distinct **Talk** interaction for a nearby villager, with nearest-target
   selection and deterministic ties. Keep sign interaction unambiguous.
2. Open a conversation overlay with the villager's name, bounded recent turns,
   a single-line composer, Send and Leave. Optional topic buttons can make the
   supported vocabulary discoverable.
3. Dispatch text to that villager's retained `eliza-reply` session only on Send.
   Escape closes dialogue rather than exiting the game. Typing must not trigger
   movement, pause, grid, mute or restart shortcuts.
4. Freeze patrol/world updates while talking initially, matching existing modal
   behavior. Restore held-key boundaries, sound policy and overlay damage on
   close; never repaint or rerun dialogue on ordinary movement frames.
5. Keep the existing `ui-drive!` loop and owned text layer. Do not call
   `eliza-chat-resume!`, `eliza-run`, `ui-run!` or acquire a second input reader
   from inside gameplay.

Standard `ui-prompt-dialog` is a possible minimal prototype. A dedicated
conversation panel is better for retained history and repeated submission.
`ui-textbox` accepts up to 512 printable scalars; choose a smaller practical
message limit, and also validate ELIZA's **128-word** normalization bound.
The core separately caps input at 4096 scalars and 32 clauses.

The JRPG currently owns a key/pointer/wheel/resize scope directly. Supporting
native paste/composition requires explicitly integrating `ui-text-input` and
the text/composition/replacement scope into that same owner. Attaching an
adapter alone does not reproduce `ui-run!`'s native-text setup. First-version
keyboard-only support must be labeled if native text is deferred.

## Giving villagers actual work

ELIZA supplies dialogue, not behavior. Keep occupations, daily activities,
pending favors, inventory and quest completion in separate typed JRPG state.
An authored choice such as **Accept delivery** may emit a whitelisted game event;
free-form text must not be evaluated as Lisp or directly execute game commands.
Returning to an NPC after a real game event can select an authored follow-up.

Initially, existing road patrols can represent traveling between jobs.
Stationary work destinations and task-driven routes can follow after dialogue
is useful. Neither conversation state nor profiles belong in the PNG cache.
That cache remains generated artwork only; saving conversations is a separate
feature, not an implicit side effect.

## Personality and packaging caveats

The current numeric personality adapters are **not generic plug-ins**:
`integrations/personality.lisp` requires `strategy/1` and its finite
notes/testing vocabulary; `baseline-personality.lisp` checks BASELINE's identity,
selector ownership and particular rule/template shapes. Their architectural
ideas are reusable, but new villager profiles cannot simply attach them.
Start with authored role voices; consider a small JRPG-specific selector later.

For development, importing the sibling ELIZA core is straightforward with the
whole repository mounted. For a standalone JRPG, snapshot the seven-file
closure with preserved relative imports and an explicit update/check tool,
following the existing villager snapshot pattern. Do not bundle the whole
ELIZA app. Cached `require` and fresh-session testing are important because
loading a second copy can redefine canonical record types/global names.

## Proposed first implementation

- Minimal explicit engine snapshot/import and four authored role profiles.
- Seed-stable names/roles and one retained session per NPC.
- Nearby Talk hint plus single-loop conversation overlay.
- Useful local topics and one non-executing favor offer per role.
- Regression tests for NPC isolation, close/reopen, F2, bounds, inert text,
  input priority, resize/recovery, cancellation and existing resource cleanup.
- Human walkthrough for conversation quality and native/zoomed presentation.

Do not add VADER, personality adapters, automatic memory logging or autonomous
quests to the first integration. No JRPG runtime implementation was changed by
this investigation.

## Source references

The `nlp/eliza` paths below refer to the sibling `../lisp-wdos` repository;
the wdos library paths refer to `../wdos`.

- `nlp/eliza/docs/ARCHITECTURE.md`
- `nlp/eliza/profiles/README.md` and `profiles/workshop.lisp`
- `nlp/eliza/core/eliza.lisp`, `profile.lisp`, `validation.lisp`, `matcher.lisp`
- `nlp/eliza/integrations/personality.lisp`, `baseline-personality.lisp`
- `jrpg.lisp` in this project (interaction, modal freeze, layer/input ownership)
- wdos `lib/console-ui/application.lisp`, `dialog.lisp`, `textbox.lisp`,
  `text-input.lisp`
