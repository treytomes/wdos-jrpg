# wdos-jrpg agent instructions

## Spec-driven development

Follow the [SDD process](https://github.com/treytomes/spec-driven-design/blob/6686cf973e53d74a1db34ea73c3cf138b66ce427/SDD.md)
and load the project-local `sdd` skill before relevant work.

- No behavior change without an accepted spec issue, however small. Before
  editing, name the issue and compare its current contract with the approved
  revision. If no accepted spec covers the request, stop and offer to shape one.
- Documentation, tooling, CI, dependencies and behavior-preserving refactors
  need only a lightweight issue with goal, scope and verification.
- Repository: **treytomes/wdos-jrpg**; default branch: **main**. No active Epic.
  Setup is tracked in [issue #1](https://github.com/treytomes/wdos-jrpg/issues/1).
- Owner: **Trey Tomes (`treytomes`)**. Only the owner decides acceptance,
  amendments, completion, cancellation and deferral. Record explicit delegated
  authorization with date and the owner's words in an issue comment.
- Acceptance must name the approved contract revision/text or its fingerprint.
  A lifecycle label, merge, or tool permission alone is not approval.
- Issue kinds: `epic`, `spec`, `bug`, `maintenance`. Use one lifecycle label:
  `sdd:draft`, `sdd:accepted`, `sdd:building`, `sdd:review`, `sdd:ready`,
  `sdd:blocked`, or `sdd:deferred`. Do not close issues automatically.
- Tests: **`node tools/test-all.mjs`**. See the verification policy below.
- Required post-merge push workflow name: **ci** (not its job names). Use
  **`SDD_REQUIRED_WORKFLOWS=ci`** with the skill's `watch_pr.sh` and
  `handoff_check.sh`. Passing PR checks are not post-merge delivery evidence.
- Every authored commit and PR title references an existing issue, e.g.
  `#1: adopt SDD tooling`. PR bodies use **Refs #1**, never automatic closing
  keywords. Confirm the reference identifies an issue, not a PR.
- Branches: `feature/<issue>_<short_description>`. The hook is
  `core.hooksPath=.githooks`; check it and its executable before committing.
  New clones run `sh .opencode/skills/sdd/scripts/install_hook.sh` once.
  Preserve existing hooks; never bypass them. The initial commit predates SDD:
  do not rewrite history to add a retrospective reference.
- Commit, push, PR creation, merge, tags/releases and repository-setting changes
  require explicit authorization. Issue/label writes also need authorization;
  announce the issue, operation and effect before writing. Do not save blanket
  approvals for owner-only writes or use alternate API paths to bypass prompts.
- Reconcile prior PRs at session start. Use the read-only watcher after an
  authorized PR is opened; report delivery only after merge and required push
  workflows succeed. Then ask the owner to authorize issue completion.
- Physical graphics/input/audio QA uses `ACCEPTANCE.md`, with a named checker
  and observations. Only the owner can accept an UNVERIFIED manual check.

## Verification policy

- Node.js **24+** and Python **3.9+** are required. The sibling `../wdos` runtime
  must exist. CI pins its public commit
  `f439868bef8624e8cf8c3de54224ea4e8be33f80`; do not silently change that pin.
- Author game rules, content, portable checks and scenario sequences in WDOS Lisp.
  Use generated host JS only where a measured need justifies an explicit boundary.
  Keep host observations independent: Node owns process isolation, filesystem,
  browser/VM events, resource accounting and fault injection. Never hide JS inside Lisp strings.
- Put new standalone host tests in `tests/host/**/test-*.mjs` and unit tests
  in `tests/**/*.test.mjs` (unit suffix takes precedence). Root and `tools/`
  legacy entries remain discoverable. `node tools/test-all.mjs --list` inventories
  without running. Keep isolated suites serial, syntax failures fatal and no skips.
- No local services are required; no CI skips are allowlisted. Optional
  `node tools/vendor-villager.mjs --check` additionally needs the sibling
  `../lisp-wdos` checkout and is not a runtime/CI dependency.
- JavaScript syntax errors fail. No additional style linter is configured;
  do not claim a style-lint pass. If a linter is added, warnings must fail.
- Target **80% line coverage**, reported rather than gated. Current overall
  game-source line coverage is **UNVERIFIED**: compiled Lisp VM execution is
  not mapped to source coverage. Do not equate harness/JS coverage with game
  coverage, invent a percentage, or exclude untested source to reach the target.
  Report before/after measurements or their absence, merging overlapping data.
- Local guardrail tests are not proof of live GitHub checks, permission-client
  prompts or physical rendering. Mark those UNVERIFIED until directly tested.

## Project boundaries

- `init.lisp` is lightweight automatic home initialization. Game implementation
  belongs in `jrpg.lisp`; never load/rasterize assets or acquire input at boot.
- `jrpg.lisp` owns layers/UI/loading; `world.lisp` validates Tiled scene data;
  `villagers.lisp` owns NPC routes/collision; `furnishings.lisp` owns scenery.
- JRPG is standalone. `vendor/` snapshots come from the separate villager
  workshop; synchronize explicitly and review changes, never at game startup.
- Preserve scene transitions, actor reservations, modal/pause behavior, F2,
  caching and owned-resource cleanup. The scene uses all **64 bitmap slots**.
- Use [GitHub Issues](https://github.com/treytomes/wdos-jrpg/issues) as the sole
  roadmap and record of work contracts, priorities, approvals and delivery status.
  Do not maintain a parallel backlog or issue index in the repository.

## Verified platform facts — 2026-12-21

- VS Code **Run Project Application** is a Node text host. For graphics, open
  `jrpg.lisp` and use **Run in wdos Preview**. Preview source is read-only.
- Full game loading in `/home/init.lisp` exceeded the extension's 10-second
  boot deadline. The lazy launcher boots in about 2 seconds; keep its regression.
- Repository is public. GitHub now permits branch-protection inspection, but
  `main` is not protected yet. Do not claim CI is merge-enforced; enabling rules
  needs owner approval after checks have been published and verified.
- Project-local permissions are supplemental safeguards. Global/agent/saved
  rules can override them; actual client approval behavior remains UNVERIFIED.
