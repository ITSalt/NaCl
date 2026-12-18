# Changelog

All notable changes to NaCl (Natural Agent Control Language) will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- **NaCl plugin for bb** (`plugins/nacl-bb`, experimental). Ships the ten public skills to
  Claude Code and Codex threads in bb. `scripts/build-bb-plugin.mjs` generates it from the
  Codex Skills-only bundle plus `bb-plugin-src/`; the Claude package is unchanged. In bb,
  `nacl-init` can also copy the verified `nacl_neo4j` entry to `.mcp.json`, so both providers
  use one project graph. See `docs/setup/install-bb-plugin.md`.

### Fixed
- **Project-creation planner invoked via symlinks**
  (`codex-plugin-src/package/resources/bootstrap/plan-project-creation.mjs`). Resolve both
  `import.meta.url` and `process.argv[1]` with `realpathSync` before checking direct CLI
  execution, preventing silent exit `0` when run through symlinked skill directories (such as
  bb's staged skills path).

## [2.28.0] — 2026-09-28

**Two validator warnings get an audited escape valve, and a migration defect that
blanked step descriptions is fixed and made visible.** `L3.8` (System step with no
realizing requirement) gains `ActivityStep.coverage_exempt`, and `L13.9` (two same-storage
cache policies on one endpoint) gains `CachePolicy.overlap_accepted`. Both valves require a
written reason, which the validator checks, and both show up as debt in pre-flight.
`nacl-migrate-sa` stops reading the step-number column of legacy two-column Main Flow
tables as the step description. Found while validating family-cinema; reproduced RED on a
disposable Neo4j and closed GREEN.

### Added
- **`L3.8` escape valve `coverage_exempt`** (mirrors `anchor_exempt` for `L3.7`). Once a
  project anchors its requirements, `L3.8` lists every System step no requirement realizes.
  On family-cinema that was 202 steps after 383 requirements were anchored; by the
  owner's estimate about 60 of them are pure render / navigation / client plumbing
  (render the list, redirect, clear `sessionStorage`) that legitimately merits no
  requirement. Without a valve the gate could never drop below the 5-WARNING threshold
  unless someone authored junk requirements. A step now carries `coverage_exempt=true`
  plus a non-blank `coverage_exempt_reason`, and `L3.8` skips it
  (`AND coalesce(s.coverage_exempt, false) = false`, listed in the Mandatory Exemption
  Filters table).
- **`L3.9` (WARNING)** — `coverage_exempt=true` with a missing/blank reason. The valve
  cannot be pulled silently.
- **`L13.10` (WARNING)** — `overlap_accepted=true` with a missing/blank reason.
- **`L3.6b` (INFO)** — per-UC count of ActivityStep descriptions that are a bare step
  number (`1`, `7a`, `2.1`) or a placeholder (`--`, `-`, `—`, empty): the signature of a
  migration that read the wrong table column, visible after any migration.
- **Step 0d escape-valve debt (INFO)** — exempted and reasonless counts for
  `anchor_exempt`, `coverage_exempt` and `overlap_accepted`, so debt stays visible when
  the gate is green.
- **`nacl-sa-flags suggest-coverage-exempt`** — opt-in, report-only heuristic. It narrows
  the `L3.8` list to candidates whose description reads as plumbing and marks steps that
  also carry rule markers (validate, save, pay, call, permission, reserve…) as `review`.
  It never writes. The new `set-coverage-exempt` setter and `set-batch` both refuse a
  blank reason. `backfill-all` never touches the valve, because an absent flag correctly
  means "not exempt".
- `tests/graph/regression-validator-escape-valves.sh` — 8 cases on a disposable Neo4j.
  The Cypher under test is extracted from the shipped `SKILL.md` at run time.
- `tests/graph/regression-cypher-fence-parse.sh` — `EXPLAIN`s each of the 21 formerly
  `--`-annotated fences on a disposable Neo4j, sent over HTTP as a single string the way
  the MCP driver sends it. All 21 fail before this release and parse after it.

### Changed
- **`L13.9` accepts intentional layering.** An in-app Cache API layer plus a Service
  Worker runtime cache with distinct cache names and versioned immutable URLs
  (family-cinema DEC-042) is not a contradiction. The pair is silenced only when **both**
  policies carry `overlap_accepted=true`; one side accepting is not consent. The
  structural checks `L13.0–L13.8` keep "no exemption properties by design", and the
  paragraph now says precisely that `L13.9` has exactly this one exemption.
- **`classify-findings.mjs`** gains the `L3.8` (`coverage_exempt`) and `L13.9`
  (`overlap_accepted_1 && overlap_accepted_2`, a pair finding) rules plus tests. The
  SKILL.md equivalence note, which had been reduced to "pinned by .", names the test file
  again.
- **`nacl-sa-uc`** authoring. Phase 4 says when a System step gets `coverage_exempt`
  instead of an invented requirement, with qualifying and non-qualifying examples: any
  business rule, validation, persistence, external call, security or money needs a
  requirement. Resilience Phase 2 says when to set `overlap_accepted` (both policies,
  reason citing the Decision).
- Schema (`sa-schema.cypher`, `docs/graph-schema.md`) and `docs/methodology/validation`
  (EN + RU) document all four properties.

### Fixed
- **27 Cypher fences did not execute as written.** Validator and authoring queries were
  annotated SQL-style (`AND …  -- REQUIRED FILTER: …`), but `--` is not a Cypher comment.
  Neo4j 5 rejects each such query (`Invalid input 'FILTER'`), and `nacl-sa-validate` tells
  agents to copy queries character-for-character. The affected lines were exactly the
  REQUIRED exemption filters, the ones an agent is least allowed to drop. Affected:
  `nacl-sa-validate` L3.7, L3.8, L4.1, L5.1, L5.4, L6.1, L7.2, L7.4, L9.1, L10.2, L10.6a,
  L10.6b and XL8.2; the `nacl-sa-uc` REALIZED_BY write and anchor-candidate lookups; the
  `nacl-sa-domain` anchor write; the L4.1 example in `docs/methodology/validation`
  (EN + RU); the `rq_type` normalization and anchor write in the requirement-anchoring
  upgrade runbook; and the analyst-tool schema-audit probe appendix. All now use `//`,
  the Cypher line comment. New CI gate `scripts/check-cypher-comments.mjs` (in
  `lint-skills.yml`) flags comment-shaped `--` in any `cypher` fence. It skips
  relationship patterns such as `(a)--(b)`, `'--'` string literals, and `--` already
  inside a `//` comment.
- **`nacl-migrate-sa`: 2-column Main Flow tables.** In `| Шаг | Актор | Система | Данные |`
  tables, the inline-table adapter's `_parse_scenario_table` picked the numeric `Шаг` column
  as the description (the graph got `1`, `2`, `7a`). It also set every row to `actor=User`
  from an `Актор` column that holds the user's *action text*, and dropped the `Система`
  column. In `| # | Актор | Действие | Система |` rows with an empty action, the
  description came out as `--`. Now a numbered column (`Шаг`/`#`/`Step`/`№` holding a step
  number) is never the description, a system-reaction column is detected, and each row
  resolves as: user cell empty → `System` / system text; system cell empty → `User` / user
  text; both → `User` / `<user> → <system>`. A `System` role tag on an action-only row
  stays `System`. Fail-loudly semantics are unchanged. Fixtures for both formats are
  under `nacl-migrate-core/tests/fixtures/inline-table/usecases-2col/`.

## [2.27.0] — 2026-08-03

**Staleness is stamped by task status, and shipped drift finally has an exit** —
`tl-fix` no longer tells already-shipped tasks to re-plan, `L8` grades the two
kinds of drift separately, and the release gate's `graph.status` becomes a closed
vocabulary. Reproduced RED on a disposable Neo4j before the fix and closed GREEN
after.

### Fixed
- **`tl-fix`: Step 5 stamps by task status — a one-file fix no longer flags a dozen
  shipped tasks for re-planning.** `nacl-tl-fix` inherited `nacl-sa-feature`'s stamp
  semantics, but the two have opposite code-state invariants: `sa-feature` changes spec
  while the code does not yet exist, so every dependent task is a re-planning unit;
  `tl-fix` changes spec AND code together and proves it GREEN before returning, so the
  affected UC's shipped tasks are already current. Because the stamp matched
  `(uc)-[:GENERATES]->(t:Task)` with no status filter, every task of the UC was marked
  `'stale'` — including tasks shipped weeks earlier. But `'stale'` means "`tl-plan` must
  regenerate this", and re-planning is not applicable to shipped code: `tl-plan`'s
  shipped-stale path HALTs asking for a delta carrier that fix-origin staleness never
  has, because the fix WAS the delta and it already shipped. The flags therefore had no
  reachable exit and accrued. Measured on a live project: 87 flagged tasks, 67 of them
  `status=done` (77%), six origins over eleven days, with release condition #7 red the
  entire time — so every release in that window shipped past it, one recording
  `graph.status="skipped"` with no exception and no baseline. A gate that blocks
  everything blocks nothing. Step 5 now writes
  `t.review_status = CASE WHEN shipped THEN 'spec_drift' ELSE 'stale' END`, where
  `shipped` is `coalesce(t.status,'') IN ['done','verified-pending']`. Active-task
  semantics are unchanged.
- **`tl-fix`: Step 7.5b gains Arm B — the review verdict release condition #7 always
  promised but no skill could perform.** #7's remedy text has always offered "or
  re-reviewing the flagged nodes", yet nothing in the framework could record that a node
  was reviewed and found correct, so regeneration was the only exit even when the right
  answer was "nothing to do". Phase A already traverses the UC's impact; it now carries
  one verdict per shipped task — `resynced` (folds into Arm A), `still-correct`, or
  `needs-rework` (re-stamped `'stale'` as a genuine planning unit). A `still-correct`
  verdict advances `planned_from_version` in the same write (pfv-advance contract) and
  stamps `reviewed_by` / `reviewed_at`, so the close is auditable against its `:Decision`
  instead of being an untraceable flag removal. The write is guarded on `spec_drift` and
  never touches `status`, `commit`, or `verification_evidence` — a verdict is not a
  re-opening. Both clear arms now hold the UC flag until **both** `'stale'` and
  `'spec_drift'` have drained.
- **`tl-release`: `graph.status` is a closed vocabulary.** The strict-only rule (no
  `--skip-*` flag, no inline override) was worth nothing while an unrecognised status
  value walked straight through: a shipped release was observed carrying
  `"graph": {"status": "skipped", "note": "graph stamping not run in this operator
  pass"}` with `exceptions: []` and no baseline. Only `pending` | `done` | `blocked` are
  now readable or writable; anything else refuses with `graph-status-invalid`, `blocked`
  without a signed exception covering `graph-stale`/`stale-downstream` refuses with
  `graph-skipped-without-exception`, and `done` without a `baseline` block remains
  `graph-baseline-missing`. A free-text operator note is not an exception.

### Changed
- **`sa-validate` L8 is split and proportional.** `L8.1` keeps CRITICAL but is scoped to
  `'stale'` only. New **`L8.1b`** grades the `'spec_drift'` backlog against `config.yaml`
  `validation.spec_drift_budget` (`max_count`, `max_age_days`): WARNING within budget,
  CRITICAL past either bound, so the backlog drains or escalates and can never sit
  permanently red-and-ignored. Treating shipped drift as CRITICAL made the gate red with
  no reachable green, which is precisely what trains operators to skip it.
- **Release condition #7 has two arms and a second token.** 7a (`stale-downstream`, remedy
  `tl-plan`) and 7b (`spec-drift-backlog`, remedy the review verdict, which `tl-plan`
  cannot supply). `spec-drift-backlog` is registered in the recognised `affected_gates`
  set, so it can be covered by a signed exception like every other gate. Naming the wrong
  arm sends the operator to a skill that cannot close the finding.
- **`tl-conductor` P-S6** is documented as deliberately keyed on `'stale'` only — shipped
  drift is graded by budget at release time rather than blocking every intake.
- **Graph schema** documents `review_status: 'current' | 'stale' | 'spec_drift'` plus the
  `reviewed_by` / `reviewed_at` verdict properties, on both the SA and TL side.
- **pfv-advance contract** gains the review-verdict row: the one sanctioned clear where
  no files were rewritten, bound by the same invariant. Its acceptance query now treats
  both flags as open states.

### Added
- `nacl-init` migration check H seeds `validation.spec_drift_budget` (25 / 14 days),
  add-only like check G. Skills fall back to the same defaults when the key is absent —
  a missing budget is never read as "unlimited".
- `tests/graph/regression-staleness-stamp-polarity.sh` — 7 cases against a real Neo4j,
  extracting the Cypher under test from the shipped skill text at run time so the matrix
  cannot drift from it. Pre-fix RED is specific: `done=stale`, `verified-pending=stale`,
  `L8.1` lists shipped drift, verdict and `L8.1b` fences absent.
- `scripts/tl-fix-stamp-polarity.test.mjs` — the CI-runnable structural half, guarding
  the wiring and prose flow a Cypher harness cannot see (verdict fence lives in Phase B,
  is guarded on `spec_drift`, and never mutates shipped state).

### Known follow-up
- `tl-fix` still lacks the `DEPENDS_ON*1..5` arm that `sa-feature` has, so tasks of
  dependent UCs are not stamped when a fix moves their upstream spec — the false-negative
  half of the same polarity defect. Deliberately sequenced after this release: it *raises*
  stale counts and is only safe once shipped tasks stop generating noise.

## [2.26.4] — 2026-07-23

**Conductor P-S6 reconciliation gate made non-vacuous** — `tl-plan` now stamps
`UseCase.intake_id`, the UseCase-side sibling of 2.26.3's `Task.intake_id` fix (DEF-B),
reproduced RED on a disposable Neo4j before the fix and closed GREEN after (PR #34).

### Fixed
- **`tl-plan`: Step 2.4 now stamps `UseCase.intake_id` — the conductor's Phase-4.5 P-S6
  staleness gate can actually fire.** P-S6 asserts "no node in this intake's UC closure
  carries `review_status='stale'`" by anchoring on
  `MATCH (uc:UseCase {intake_id:$intake})` — but no skill ever wrote `intake_id` to a
  UseCase, so the anchor set was always empty, `count(n)=0` was vacuously true, and the
  gate could never catch a stale downstream node (a dead gate). The stamp lands in the
  SAME Step 2.4 statement that stamps `Task.intake_id`:
  `SET uc.intake_id = coalesce($intakeId, uc.intake_id)` — optional and null-safe (a
  standalone plan passes null and keeps any prior value). Because both writes share the
  one `$intakeId` binding in one statement, the existing Step 2.4b post-write Task check
  transitively proves the UC stamp landed — no separate UC re-read is needed. The site
  was chosen over `sa-feature` deliberately: `sa-feature` runs BEFORE the conductor mints
  the intake id (`tl-intake` → `sa-feature` creates FR+UCs → conductor Phase 0), so it
  cannot resolve one; `tl-plan` runs under the conductor with `--intake` and touches
  exactly the batch's UC closure. P-S6 and `nacl-tl-conductor` are unchanged — the gate
  was written correctly; it lacked only the stamp it consumes. Scope matches DEF-B: the
  feature/`tl-plan` path (bug-fix tasks from `tl-fix` still carry no `intake_id` — a
  tracked separate follow-up).

### Added
- `tests/graph/regression-nav-actions-intake.sh` gains two cases: `uc-intake-stamp`
  (RED pre-fix — `uc.intake_id` stays null after the Step 2.4 run) and
  `uc-intake-preserve` (a null `$intakeId` must not clobber a prior UC value), still
  extracting the Cypher under test from the shipped Step 2.4 fence at run time.
  End-to-end, the verbatim P-S6 assertion returns FALSE (fires) for a stamped UC with a
  stale downstream, TRUE (vacuous) when unstamped, and TRUE for a clean batch.

### Chore
- `plugin/` and `plugins/nacl/` regenerated. Codex `tl-plan` variant covered by the
  existing `skills-for-codex/sync-exemptions/nacl-tl-plan.md` (principle-level
  divergence — no Step 2.4 procedural detail). The `plugin-manifest` R10 slash-invocation
  pin is kept frozen (net-new references use the no-slash skill-name form).

## [2.26.3] — 2026-07-23

**Three planning-contract defects fixed** — surfaced by a live conductor intake batch,
each reproduced RED before the fix (on a disposable Neo4j, or as a structural guard) and
GREEN after (PR #33).

### Fixed
- **`tl-review` / `sa-ui`: formless screens no longer false-BLOCK the nav-actions gate.**
  The `nav_actions_consumer_check` gate — and its rule owner, `sa-ui` W7 and
  `reachability.cypher` — treated a UC with no `USES_FORM` as a `no-form` blocker. A
  formless screen (`has_ui=true`, `Screen.formless=true`) renders no Form BY SPECIFICATION,
  so any formless-root UC (e.g. a landing page at `/`) drew a false
  `BLOCKED (nav-actions-missing)`. A fourth, structural, self-justifying exemption — a
  `HAS_SCREEN` screen with `formless=true` — is added as a `NOT EXISTS` carve-out in the
  Cypher (mirroring `sa-validate` L10.2) and to every exemption list; Condition 2 (natural
  entrypoint) is reformulated to read against the screen route (root `/` = direct entry).
  A real Form that merely lacks an inbound action still blocks (`no-inbound-action`).
- **`tl-plan`: Step 2.4 now stamps `Task.intake_id` deterministically.** The conductor's
  Phase-4/4.5 gates filter `WHERE t.intake_id = $intakeId`, but the Task MERGE never wrote
  the property — so a batch under-counted its own tasks (prompt-only instruction was
  non-deterministic; measured 2-of-4 silent misses). The template gains
  `t.intake_id = coalesce($intakeId, t.intake_id)` (optional, null-safe), a `--intake`
  param with deterministic Configuration Resolution (arg → `.tl/conductor-state.json` →
  null), and a post-write verification gate that HALTs on any unstamped planned task.
  `intake_id` is added to the conductor-state schema and passed through by the conductor.
- **`tl-fix` (L2): no more dangling stale stamp.** An L2 fix stamped a dependent task
  `stale` + bumped `spec_version`, brought code to spec, then exited without clearing —
  because the clear/advance write lived orphaned in Phase A/Step 5 while its prose said
  "clear at Step 7", and Step 7 never ran it; the stamp later failed another session's
  Phase-4.5 `P-S6`. The write moves into a new **Step 7.5b** that runs after GREEN
  verification, gated on status, with partial-fix and graph-unreachable fallbacks (mirrors
  `tl-reconcile` Step 3.4b). The Step 8 report reflects self-sync clearing.

### Added
- `tests/graph/regression-nav-actions-intake.sh` — disposable-Docker RED/GREEN matrix
  (5 cases) for the formless exemption and `intake_id` stamping, extracting the Cypher
  under test from the shipped skill artifacts at run time.
- `scripts/tl-fix-phaseb-stale-clear.test.mjs` — CI structural guard (node `--test`) that
  the clear/advance write is wired into Phase B / Step 7, not left orphaned in Phase A.

### Chore
- Codex mirrors (`skills-for-codex` + workflow overlays) applied per the sync topology;
  `plugin/` and `plugins/nacl/` regenerated. The `plugin-manifest` R10 slash-invocation
  pin is kept frozen (net-new `tl-plan` references use the no-slash skill-name form).

## [2.26.2] — 2026-07-20

**Three planning-contract defects fixed** — all surfaced in one live incremental-feature
cycle (`sa-feature → tl-plan → tl-dev`) on a project with global UC numbering, reproduced
RED on a disposable Neo4j before the fixes, GREEN after (PR #29).

### Fixed
- **`sa-feature`: collision-safe UC allocator.** `sa_next_uc_in_module` computed
  `max(UC number WITHIN the module) + 1` with no check against other modules' UCs — on
  projects that number UCs globally (ranges present-but-unused) it handed out an existing
  sibling-module id. The query now keeps the module-local candidate (empty module starts at
  `uc_range_start`), collision-checks it against ALL `UseCase` ids, and falls back to
  global max + 1 on collision. Range-partitioned projects see no behavior change; the
  divergent Step 2.5 / Step 3d variants are unified and the queries-file variant gains the
  previously missing `uc_range_start` fallback. Mirrors the FR-id allocator's existing
  global collision discipline.
- **`tl-plan`: Step 2.4 preserves shipped tasks (stale+done policy).** The Task MERGE's
  unconditional `SET` reset `status` and all six `phase_*` fields to `pending` on every
  regen — reopening `done` tasks and contradicting Step 1.5b's "dev state survives"
  promise. The template now preserves `status`/`phase_*` (and, untouched, `commit` /
  `verification_evidence`) when `status IN ['done','verified-pending']`; other stale tasks
  still reset. Step 1.5b gains the explicit policy: shipped stale tasks regenerate FILES
  only (with a `## Delta since v<pfv>` section), the delta code is carried by a new task,
  and reopening is operator-only — never a MERGE side effect.
- **`tl-fix`/`tl-reconcile`: pfv-advance contract.** Clearing a task's stale flag after
  self-syncing its files silenced Signal 2 while Signal 1
  (`spec_version > planned_from_version`) kept firing forever — permanent false-positive
  drift. The contract is codified in the provenance runbook (TL-core references): whoever
  rewrites task files to `spec_version = N` AND clears the flag must
  `SET planned_from_version = N` in the same write; whoever defers regen to planning
  touches neither. Concrete write blocks added to `tl-fix` Step 7 (`$syncedTaskIds`) and
  `tl-reconcile` new Step 3.4b (`$syncedUcIds`), plus a read-only acceptance query.

### Added
- `tests/graph/regression-uc-allocator-task-merge.sh` + anonymized global-numbering
  fixture — disposable-Docker RED/GREEN matrix (8 cases) that extracts the Cypher under
  test from the shipped artifacts at run time.

### Chore
- Scrubbed two pre-existing client-name references (runbook anecdote, test-fixture
  comment); canary grep clean repo-wide.

## [2.26.1] — 2026-07-17

**The test-author-independence flag is unambiguously non-blocking.** A live UC review halted
on a three-way contradiction inside `nacl-tl-review`: Step 6b declared the MAJOR flag
non-blocking ("does not prevent REVIEW COMPLETE or APPROVED"), a Step 8b headline-table row
mapped the same flag to `REVIEW APPLIED — UNVERIFIED` with APPROVED forbidden, and the worked
example paired that UNVERIFIED headline with `APPROVED` — violating rule P4 on its own terms.

### Fixed
- **6b (non-blocking) wins; the 8b row is removed.** The headline reflects verification
  completeness per 8b's own preamble, and author overlap does not make verification
  incomplete — tests ran, passed, and carry RED→GREEN evidence. The blocking reading also
  had no terminating path: orchestrator retry loops re-run the same dev agent, which can
  never change git authorship, and never invoke the prescribed retroactive regression test.
  **P4 is untouched** — a non-`REVIEW COMPLETE` headline still forbids `APPROVED`; the flag's
  enforcement surface is the review artifact (MAJOR block + mandatory Recommend line) and the
  declared ship/deliver gates.
- **P4-violating worked example replaced** with a compliant UNVERIFIED → CHANGES REQUESTED
  example plus a green-with-flag example (`REVIEW COMPLETE` + `APPROVED` + recommended
  retroactive test).

### Added
- **Single-identity pre-check in 6b.** On repositories where every commit shares one author
  identity (the normal agent-driven case), the git overlap metric is trivially 100% and
  carries no signal: it is now recorded as "uninformative (single-identity repo)" instead of
  MAJOR, and the reviewer verifies the structural seam in its place — the dev result must
  show the regression test was authored through the separate test-author sub-agent. Missing
  seam evidence on a single-identity repo is the MAJOR finding.

### Docs
- `skills-for-codex/nacl-tl-review` mirror synced; both plugin artifacts rebuilt.

## [2.26.0] — 2026-07-17

**Two conductor dead-ends removed: the review gate works on any package manager, and
rejected infrastructure tasks can be re-worked back to PASS.** Both defects were found by a
live conductor run on a 2.25.0 project that correctly halted and surfaced exact
contradictions per the framework-defect protocol.

### Fixed
- **Repo-wide Check Gate is now stack-aware** (`nacl-tl-review`). The gate hardcoded literal
  `pnpm -r lint/typecheck/test` with an explicit "do not substitute npm" rule and no operator
  override — in an npm-workspaces project every review resolved to `repo-checks-UNRUNNABLE`
  and VERIFIED was refused forever, contradicting the stack-de-prescription release (config
  is the source of truth for commands). The command triple now resolves per stage:
  `config.yaml repo_checks.{lint,typecheck,test}` → package-manager autodetect
  (`packageManager` field, else lockfile: pnpm `-r` / npm `--workspaces` / yarn
  `workspaces run`; never `--if-present`) → `unrunnable`. Strictness is unchanged: the chain
  picks *which* commands run, never *whether* — a missing script still fails the stage, red
  checks still refuse VERIFIED, and there is still no inline operator override.
  `repo-checks-GREEN:<sha>` evidence semantics generalised accordingly.
- **Workflow-B rework seam** (`nacl-tl-fix` **Path C**). A review-rejected infrastructure
  TECH task had no sanctioned way back to PASS: `tl-dev --continue` delegates to `tl-fix`,
  which resolved `NO_INFRA` for any layer without `scripts.test`, and the conductor sends
  `NO_INFRA` to `failed`. 2.25.0 covered only the first pass. `tl-fix` gains Path C
  (verification-based, mirrors Workflow B): when the affected layer has no test seam but the
  TECH task carries a documented verification command, the fix runs baseline → fix → clean
  re-run, appends a "Fix re-verification" section to the committed
  `.tl/tasks/<ID>/verification.md`, and returns `PASS` with
  `Regression test: verification: <path>` — which orchestrators already map to
  `verify-GREEN:<path>` since 2.25.0. `NO_INFRA` now means "no tests AND no verification
  command". Conductor and `tl-full` needed no changes.

### Added
- **`config.yaml` `repo_checks:` block** (`lint` / `typecheck` / `test`, each optional) —
  documented in `nacl-tl-core/references/config-schema.md` and `docs/configuration.md`,
  seeded by `nacl-init` from the detected package manager.

### Docs
- `skills-for-codex` mirrors synced (`nacl-tl-review`, `nacl-tl-fix`,
  `references/verification-evidence.md`); both plugin artifacts rebuilt.

## [2.25.0] — 2026-07-17

**Infrastructure tasks can reach `done` again.** A verification-based infra TECH PASS
(`nacl-tl-dev` Workflow B — Docker, CI/CD, environment config) had no valid value for the
mandatory `Regression test:` line: the enumerated set was `<path> | "none — UNVERIFIED" |
"n/a — NO_INFRA"`, none of which fits a verified-but-untested infra PASS. Since the
W4-blocking-release removal of `'no-test'` evidence, `nacl-tl-conductor` and `nacl-tl-full`
HALTed every such PASS as a contract violation — so a Wave-0 infra wave could never be
carried to `done`. Found by a live conductor run that correctly halted and surfaced the
contradiction instead of improvising evidence.

### Added
- **`verify-GREEN:<path>` evidence value** for Workflow-B (infrastructure) PASS, alongside
  `test-GREEN:<path>`. `nacl-tl-dev` Workflow B gains step **B.3.5**: on a clean re-run of
  the documented verification command it writes and commits a durable verification record
  (`.tl/tasks/TECH-###/verification.md` — command, baseline output, post-change output,
  resources confirmed) and reports `Regression test: verification: <path>`. Orchestrators
  (`nacl-tl-conductor` Phase 3, `nacl-tl-full` TECH aggregation) derive
  `verify-GREEN:<path>` from that line and write `t.status = 'done'`. `nacl-tl-release`
  parses the new prefix; `verify-GREEN` is NOT a verification gap.

### Fixed
- **Conductor internal inconsistency**: a code comment still advertised `'no-test'` as a
  valid evidence value that the same skill's prose declared no longer producible.
- **Stale `no-test` taxonomy row** in `nacl-core` § Task.verification_evidence: now marked
  legacy (readers keep parsing it for pre-W4 graphs; no skill produces it).
- Workflow A (TDD), `NO_INFRA`, `RUNNER_BROKEN`, and `UNVERIFIED` semantics are unchanged;
  UC (BE/FE) aggregation remains test-only.

### Docs
- `skills-for-codex` mirrors synced (`nacl-tl-dev`, `nacl-tl-full`,
  `references/verification-evidence.md`); plugin artifact rebuilt.

## [2.24.0] — 2026-07-14

**NaCl now works as a native Claude Code Desktop citizen.** Until this release the graph
runtime assumed a CLI shell (bash-first PATH resolution, no autostart, an npm-launched
`neo4j-mcp` with no version pin), and there was no way to run NaCl skills inside Desktop
except by symlinking the repo checkout the same way the CLI does. This release hardens the
graph runtime for Desktop's GUI-app environment and adds a second, independent install
channel: a committed Claude Code plugin.

### Added
- **`nacl-core/scripts/graph-doctor.mjs`** — a liveness probe for the local graph container
  and MCP binary, runnable standalone, via `--fix` (starts the stack), and wired as a
  SessionStart hook so a stale/down graph is caught before a skill runs into it.
- **Docker CLI + daemon resolution in `setup-graph`** now searches GUI-app PATH candidates
  (Docker Desktop's non-shell PATH on macOS/Windows) and auto-launches Docker Desktop when
  the daemon is reachable but not running, instead of failing with "docker not found" inside
  a GUI host.
- **Version-pinned, sha256-verified `neo4j-mcp` binary** (`nacl-tl-core/scripts/neo4j-mcp.pin`,
  default v1.5.3, overridable via `NEO4J_MCP_VERSION`) replaces the unpinned npm launcher —
  same reproducibility guarantee the CLI path already had, now enforced for Desktop too.
- **Sidecar OS-autostart**: a macOS LaunchAgent and a Windows Scheduled Task keep the graph
  sidecar running across reboots without a manual `docker compose up`.
- **Canonical graph-down HALT message**, now identical across all 11 skills that can hit a
  down graph, plus a lint gate that fails a skill whose HALT wording drifts from the
  canonical text.
- **Claude Code plugin** (`plugin/`), built by `scripts/build-plugin.mjs` from
  `scripts/plugin-manifest.json` and committed as an artifact: 53 of 59 skills as
  `/nacl:<name>` slash commands, 7 agent profiles as `@nacl:<name>`, `nacl-core` bundled
  whole as a shared library, graph-infra bundled, and two SessionStart hooks (graph
  liveness, dual-channel coexistence warning). A repo-root marketplace manifest makes
  `/plugin marketplace add ITSalt/NaCl` + `/plugin install nacl@nacl` the full install.
  Excluded from the plugin: `nacl-goal` (wraps the CLI-only `/goal` command, absent in
  Desktop), `nacl-postmortem` (rare/high-stakes), and the three `nacl-migrate*` skills (rare,
  need a repo checkout).
- **Docs:** the README/README.ru channel matrix (CLI symlink vs. Desktop plugin vs. Codex,
  unchanged), a matching channel-choice section in `docs/setup/install-skills.md/.ru.md`, and
  a desktop graph smoke matrix (manual, stage-3 verification) at `tests/desktop/`.

### Changed
- **Worktree-safe project-root resolution** across the graph-setup path, and an `/nacl-init`
  worktree guard, so a project opened from a git worktree resolves the same graph config as
  the primary checkout instead of silently pointing at the wrong one.
- **Reconnect wording** in graph-related skill output is now Desktop-aware (does not assume a
  terminal the user can retype a shell command into).

### Notes
- CLI users are unaffected by default: the symlink installer
  (`scripts/install-claude-code-skills.sh`) is unchanged, and nothing about this release
  requires switching channels. Do not install both the symlinked skills and the plugin on the
  same machine — pick one; the plugin's SessionStart hook warns if it detects the other.
- The Codex channel (`skills-for-codex/`) is unchanged and untouched by this release.

## [2.23.0] — 2026-06-29

**A project's spec graph can now live on a VPS and be shared by several developers over the public
internet — while local-only projects are completely unchanged.** Until now every project ran its own
local Neo4j Docker container (`bolt://localhost:<port>`), one per machine, with state moved between
people only by a one-shot encrypted handover. This release adds an opt-in `mode: remote`: one shared
Neo4j on a VPS, reached through a per-developer mTLS tunnel, with the connection abstraction kept
where it already was — skills talk to the graph only through the `neo4j` MCP server, so the MCP
keeps pointing at `bolt://localhost:<sidecar_port>` and **no skill changes are needed for
connectivity**. Access is gated by a personal client certificate (a revocable "API key"); the only
edition needed is Neo4j Community.

### Added
- **Config schema:** `graph.mode` (`local` | `remote`, absent ⇒ `local`, fully backward compatible)
  plus a `graph.remote` endpoint block (host, gateway/sidecar ports, cert paths). Documented in
  `docs/configuration.md`.
- **Deterministic client tools** (each with a `*.test.*` pin, run by `test-tools.yml`):
  `resolve-graph-mode.mjs` (routes `local|create|connect`), `register-project.mjs` (extracts the old
  inline Step 2d registry merge, mirrors `project-registry.ts`), `write-mcp-config.mjs` (merges the
  `neo4j` MCP server, removing setup-graph's `python3` dependency), `write-graph-config.mjs`
  (`graph:` block patcher), `mcp-cypher.mjs` (client-side Cypher over the MCP stdio binary — no
  docker/cypher-shell), and `nacl-core/scripts/claim-task.mjs` (atomic task claim-lock Cypher).
- **Auto per-machine developer identity:** `nacl-core/scripts/resolve-developer-id.mjs` (pinned by
  its `.test.mjs`) derives `NACL_DEVELOPER_ID` as `<git email|user>/<machine-key>`, where machine-key
  is a stable hash of the OS machine id (IOPlatformUUID on macOS, `/etc/machine-id` on Linux,
  registry MachineGuid on Windows, hostname fallback); `$NACL_DEVELOPER_ID` and `config.yaml`
  `developer.id` override it. The claim-lock keys only on this id, so one human on two machines gets
  two distinct ids and never self-collides. Wired into `tl-full`/`tl-next` (+ codex mirrors).
- **Remote provisioners:** `connect-remote.sh/.ps1` (JOIN an existing shared project — no Docker, no
  schema, read-only verify gate with a `project-exists` guard that fails loud) and
  `create-remote.sh/.ps1` (provision a new shared project — idempotent `(:Project)` marker seed).
- **VPS automation (turnkey, ghostunnel mTLS):** `graph-infra/vps/provision-vps.sh` + a private CA
  (`lib-ca.sh`) + `issue-client-cert.sh` / `revoke-client-cert.sh`, and the
  `graph-docker-compose.vps.yml` overlay (Neo4j on loopback, public access only via the mTLS
  gateway). One CA signs both the gateway and every client cert — no Let's Encrypt required.
- **Client tunnel:** `graph-infra/scripts/install-sidecar.sh/.ps1` (ghostunnel client → local
  `bolt://localhost:<port>`).
- **Migration:** `graph-infra/scripts/migrate-to-remote.sh` — local → cloud, wrapping the existing
  handover export/import, idempotent and fail-loud with rollback at every gate.
- **Docs:** runbooks `provision-shared-graph-vps.md`, `connect-to-existing-remote-project.md`,
  `migrate-local-graph-to-vps.md`; coordination spec `nacl-tl-core/references/remote-mode-coordination.md`.

### Changed
- **`/nacl-init` is now a thin orchestrator for the graph step:** Step 2c resolves the mode and
  dispatches to `setup-graph` (local) / `create-remote` / `connect-remote`, reading a
  `NACL_GRAPH_RESULT:` gate; Step 2d's ~85 lines of inline registry bash became a call to
  `register-project.mjs`. Codex mirror updated in lockstep.
- **Coordination in remote mode** (spec `remote-mode-coordination.md` + the five TL skills wired,
  root + codex mirrors): the graph is the sole source of truth and `.tl/status.json` degrades to a
  per-clone local cache; `tl-full` is graph-authoritative and claims a task before working it;
  `tl-next` claims before recommending and disables the stale fallback (HALT if the graph is down);
  `tl-status` reads the graph only and shows a `claimed_by` column; `tl-ship` reads the graph `Task`
  node (not the cache) and releases the claim on a successful push; `tl-diagnose` treats
  status.json-vs-graph divergence as expected/benign. Writes stamp `developer_id` provenance. Local
  mode is unchanged throughout.

### Fixed
- **First live end-to-end run on a real VPS** (provision → migrate a real local graph to the cloud →
  connect a second machine → concurrent claim-locks → revoke) surfaced and fixed nine issues the
  syntax/compose checks could not catch:
  - ghostunnel exposes **no `--crl` flag** — revocation is now a managed **`--allow-cn` allow-list**
    (revoke = drop the CN and `docker compose up -d`, not a restart);
  - the gateway server certificate must carry a **subjectAltName** — modern Go TLS rejects a CN-only
    cert even with a matching hostname (`copy_extensions=copy` + `-addext subjectAltName=DNS:/IP:`);
  - `--keepalive` → `--connect-timeout` (client and server), and a non-localhost `--target` needs
    `--unsafe-target`;
  - server/client cert issuance is now idempotent (modulus-match guard + `unique_subject=no`);
  - all schema `CREATE CONSTRAINT/INDEX/FULLTEXT` statements are now `IF NOT EXISTS`;
  - migration MERGEs the `(:Project)` marker after the strict count verify so a second developer's
    `project-exists` gate passes;
  - migration threads the handover passphrase and the database password through export/import and
    pins the local container when several `*-neo4j` containers exist;
  - `_lib.sh` lets an explicit `NEO4J_PASSWORD` win over the `.env` default.
- **Windows sidecar + identity parity:** `install-sidecar.ps1` uses `--connect-timeout` (matching the
  POSIX script) and the developer-id resolver reads the Windows registry MachineGuid.

## [2.22.0] — 2026-06-13

**`/nacl-init` graph setup now works the same on Windows, macOS, and Linux — and fails
loud instead of looking done.** A first real run on native Windows (PowerShell 5.1, no
WSL2) produced the config files but the Neo4j MCP server never connected. Every reported
symptom had one root cause: Step 2c was written entirely in bash (`cp`, `command -v`,
`for i in $(seq …)`, `docker exec -i … < file`, `grep -oE`), so on a non-POSIX shell it
fell through and the agent improvised — producing a launcher that downloads-on-start past
the 30 s MCP timeout and prints a banner to STDOUT (which corrupts the stdio JSON-RPC
stream on *every* OS), schema `.cypher` files re-serialized with a UTF-8 BOM that
`cypher-shell` rejects on line 1, and a "fallback instructions" branch that let a half-run
report success. This release replaces the improvised shell with one committed, tested
script per OS.

### Added
- **`nacl-tl-core/scripts/setup-graph.ps1` (Windows PowerShell 5.1+) and
  `setup-graph.sh` (POSIX: macOS/Linux/WSL2)** — same contract, each performing Step
  2c.3–2c.6 deterministically: copy infra byte-for-byte → resolve the **official**
  `neo4j-mcp` binary via direct GitHub-release download + native extract
  (`Expand-Archive` / `tar`) to `~/.neo4j-mcp-bin/` → write `.env`/`.mcp.json` as UTF-8
  **without BOM**, pointing `.mcp.json` **directly at the resolved binary** (no npm
  launcher → no download-on-start, no STDOUT banner; `NEO4J_TELEMETRY=false`) → `docker
  compose up`, wait healthy, load schema via `docker cp` + `cypher-shell --file`. The
  scripts emit a machine-parseable `NACL_GRAPH_RESULT:` line and exit non-zero on failure.
- **A hard 3-part verification gate** before "Graph Infrastructure Ready": container
  health == `healthy` **AND** `SHOW CONSTRAINTS` count == the count computed *dynamically*
  from the loaded schema files **AND** a one-shot `initialize` + `tools/list` JSON-RPC
  handshake against the resolved binary succeeds.

### Changed
- **`nacl-init` Step 2c** is now thin: OS-aware port detection, OS dispatch to the
  matching `setup-graph` script, then a report driven by the script's result — success
  printed only on `status=READY`. The old inline bash heredocs (copy / `.env` / `.mcp.json`
  / docker-up / stdin-redirect schema load) are gone.
- **`.mcp.json` template** points at the resolved binary path instead of the bare
  `neo4j-mcp` launcher command, and sets `NEO4J_TELEMETRY=false`. Existing `.mcp.json`
  files are merged, never clobbered (other MCP servers preserved).
- **`docs/setup/install-windows.md` / `.ru.md`** document the Neo4j-MCP-on-Windows flow
  and a 4-step acceptance test; no `neo4j-mcp` npm package is required.

### Fixed
- **Soft fallback removed.** The branch that printed manual instructions and continued is
  gone: on any gate failure the skill prints a loud `FAILED` report naming the failing
  check and remediation, and never reports a half-configured graph as ready.
- **Idempotent re-run.** Schema load is no longer fatal on a re-run's benign "constraint
  already exists" — the constraint-count gate is the authoritative verdict, so re-running
  `/nacl-init` converges instead of erroring.

## [2.21.0] — 2026-06-11

**Requirements stop floating: each one is anchored, in the graph, to the step / field /
form that realizes it.** A `Requirement` was connected only to its `UseCase`/`Module`
(`HAS_REQUIREMENT`) with **no outgoing edge** to its implementer — so a requirement
floating at UC level could not be reached by change-propagation or covered by a gate, the
one thing that mustn't be true of a *connected* spec graph. The tell was one layer down:
the BA layer already binds every rule to the step that enforces it
(`BusinessRule -[:APPLIES_AT_STEP]-> WorkflowStep`, enforced by `nacl-ba-validate`). The
SA `Requirement` simply never got the same discipline. This release copies that proven,
in-repo pattern downward — SA-only; the BA side is unchanged.

### Added
- **`Requirement -[:REALIZED_BY {provenance, anchor_kind}]-> (ActivityStep|FormField|Form|Screen)`** —
  one polymorphic implementer-anchor edge (same shape as `Decision-[:JUSTIFIES]->`,
  `Slice-[:COVERS]->`), keyed by class: `functional`/`behavioral` → `ActivityStep`,
  `validation` → `FormField`, `interface` → `Form` (or `Screen` for formless). Documented
  in `graph-infra/schema/sa-schema.cypher`; exercised in `seed-data.cypher`.
- **Validator `L3.7` (CRITICAL)** — a functional/validation/behavioral/interface requirement
  with no `REALIZED_BY` fails the spec. `L3.7b` (WARNING) cross-checks the target label
  against the class; `L3.8` (WARNING, opt-in) flags System steps no requirement realizes.
  NFRs and reserved `type` values (`nfr`/`adr`/`question`/`assumption`) are exempt by design;
  a durable `anchor_exempt=true` flag clears the rare genuinely-unanchorable requirement.
- **`docs/runbooks/requirement-anchoring-upgrade.md`** — a self-contained, agent-runnable,
  idempotent per-project runbook that brings an existing graph up to format: backup →
  normalize the discriminator → re-derive anchors with high/low confidence (high auto-written
  with `provenance:'backfill'`, low surfaced for human resolution — never silently guessed) →
  flag legitimate exemptions → verify → rollback by `provenance` filter. Pointer added from
  `docs/runbooks/upgrade-graph-extensions.md`.

### Changed
- **`nacl-sa-uc` Phase 4** now persists the anchor it already computed (a confirmable
  **Anchor** column in the proposal table) — `REALIZED_BY` written alongside `HAS_REQUIREMENT`.
  Near-zero new authoring burden: it stops discarding information already in hand.
- **`nacl-core/scripts/classify-findings.mjs`** — `L3.7`'s `anchor_exempt` exemption
  registered in `EXEMPTION_RULES.sa` and pinned by `.test.mjs` (without it the escape-valve
  flag would be silently ignored in the deterministic gate verdict).
- **Discriminator normalization** — the requirement class is now read as
  `coalesce(rq.rq_type, rq.req_type, rq.type, 'unknown')` (real graphs store it in the
  overloaded `type:'functional'`, not just `rq_type`); new writes converge on canonical
  `rq_type` (`nacl-sa-domain`, `seed-data`). `REALIZED_BY` added to the L8.2 scoped
  staleness closure (bounded). `nacl-sa-architect` notes the NFR exemption.
- Additive only: no `nacl-render` / `nacl-tl-plan` / `nacl-sa-finalize` / `nacl-ba-handoff`
  query changes; legacy `req_type`/`type` properties stay readable for one release.
  Codex mirrors updated for all four edited skills.

## [2.20.0] — 2026-06-11

**The release gate stops halting correctly-recorded fixes.** A NaCl-built project
(`family-cinema`) refused *every* release with `RELEASE HALTED — MISSING TASK NODE`: the
0.13.0-hardened pre-merge gate ran `MATCH (t:Task) WHERE t.id IN [<UC list>]` for *every*
PR and halted if no Task node existed — assuming every PR is a planned feature. But the
bug-fix path deliberately records a fix as a `Decision` node (`DEC-NNN`), not a Task, and
L0/L1 code-only fixes record no graph node at all. So a fix shipped exactly as designed
(`/nacl-tl-fix` → `/nacl-tl-ship`) could never pass. The gate is now **type-aware** — it
verifies the artifact each PR type actually produces — while still halting genuine
unrecorded spec drift.

### Added
- **`nacl-core/scripts/classify-pr-merge.mjs`** (+ `.test.mjs`) — pure single-authority
  per-PR pre-merge gate classifier. `feat:` → Task-node check; `fix:` → Decision-node
  (L2/L3-spec-gap) or code-only `Fix-level` marker (L0/L1). Verdicts `MERGE`/`USER_GATE`/
  `HALT` with a graph-proof string. Pinned by tests; run in CI by `test-tools.yml`.
- **`Fix-level:` / `Fix-decision:` commit trailer** — `nacl-tl-fix` Phase B stamps the fix
  level + Decision id(s) on the code-fix commit (squash-safe; surfaced in the Step 8
  report). The deterministic PR→graph link the release gate reads.
- **`tests/fixtures/release-fix-gate/`** — five-PR replay fixture (materialized
  `expected-outcome.json`) built from the real bundled `family-cinema` PR #55, asserted by
  the classifier test.

### Changed
- **`nacl-tl-release` Step 2** — the pre-merge gate is type-aware (1a feature / 1b fix). The
  feature Task-node path (incl. its `MISSING TASK NODE` halt) is unchanged; fix PRs are
  verified by their Decision node / `Fix-level` marker. New merge-plan "Graph proof" column
  (`Task done` · `Decision DEC-NNN accepted` · `code-only (L<n>)`). For L0/L1 fix PRs only,
  a bounded `.tl/status.json` `gapcheck-no-drift` corroboration (calibrated exception to the
  0.13.0 no-JSON-fallback rule; never a halt on its own).
- **`nacl-tl-ship` Step 3** — propagates the `Fix-level:`/`Fix-decision:` trailer when ship
  authors a fix commit (`--auto-ship`/manual).

### Fixed
- A `fix:` PR is **no longer halted for lacking a Task node** — the bug-fix path records a
  `Decision`, not a Task. Fixes shipped via `/nacl-tl-fix` → `/nacl-tl-ship` now release;
  genuine unrecorded spec drift (a behavior-changing fix with no accepted Decision) still
  halts as `RELEASE HALTED — UNRECORDED SPEC DRIFT`.

## [2.19.0] — 2026-06-11

**Deterministic logic out of skill prose, into tested shared tools.** The June 2026
Agent-Skills methodology is explicit: *scripts for deterministic operations, natural
language only for judgment calls.* NaCl already had one such tool (`classify-status.mjs`);
2.19.0 generalizes it. Five deterministic decisions that previously lived as prose the
agent re-derived every run — branch slug + base-branch guard, wave assignment, the
validation severity rollup, the CI-watch / health-check loops, and BA id formatting — are
now single-authority scripts, equivalence-pinned by tests, consolidated in `nacl-core/`,
and called by **every** consumer. Measured on 240 paced `claude -p` calls: the prose path
varies and errs (by-hand wave assignment 5–20% correct; the validation rollup 40% on Opus
at a boundary), while the tool is byte-identical and correct every run — confirmed on a
live `family-cinema` run.

### Added
- **`nacl-core/scripts/`** — shared single-authority tools, each pinned by a co-located test:
  `branch.sh` (slug + base-branch guard), `classify-findings.mjs` (layer-aware severity
  rollup + exemptions), `nacl-ids.mjs` (canonical BA id formatter), `wait-for-ci.sh`,
  `health-check.sh`.
- **`nacl-tl-plan/scripts/wave-plan.mjs`** — deterministic wave planner with two modes:
  `plan` (from-scratch) and `assign` (incremental `--feature`, `waveStart` offset onto an
  existing wave sequence).
- **`.github/workflows/test-tools.yml`** — `node --test` + bash tool tests in CI;
  retro-covers the previously CI-uncovered `classify-status.test.mjs`.
- **`bench/skill-tools/`** — reproducible pinch-paced A/B harness, `VERIFICATION-PLAYBOOK.md`
  (how to confirm a tool is accurate *and* better than prose on your own project), Tier-A
  findings, and a real-data verification against a live `nacl-sa-validate` run.

### Changed
- Wired every consumer to the shared tools: `nacl-tl-ship` (slug + guard), `nacl-tl-plan`
  (waves, both modes), `nacl-sa-validate` (rollup), `nacl-ba-validate` (rollup, `layer:"ba"`),
  `nacl-ba-sync` (ids), `nacl-tl-release` / `nacl-tl-deploy` / `nacl-tl-deliver` (CI watch +
  health probe), `nacl-tl-hotfix` / `nacl-tl-conductor` (slug).
- **`nacl-ids`**: `right()`-truncate → canonical left-pad (`padStart` == `apoc.text.lpad`),
  ending the `nacl-ba-sync` ↔ `nacl-ba-process/-entities/-roles` divergence at n≥10^width.
- **`classify-findings`**: layer-aware (`sa` | `ba`) so SA's `L4.1/L5.1/L6.1` exemptions
  never collide with BA-validate's same-named-but-different checks.

### Fixed
- `.mjs` CLI tools now run when invoked through the `~/.claude/skills` symlink (realpath
  main-check). They were silently producing **no output** on real projects (skills install
  as symlinks); also fixes the pre-existing `classify-status.mjs`.

## [2.18.0] — 2026-06-08

**Multi-PR orchestration: the `conduct` alias.** A `/nacl-goal` should be able
to drive a *heterogeneous* goal — several unrelated changes across different
modules — to completion, the way `nacl-tl-conductor` does for graph-resident
work: cluster the work, wave-order it, and ship each piece on its own PR,
iterating per cluster until green. Until now the only autonomous orchestrator
was `intake`, which is unitary by design (one intent → one branch → one PR) and
*refuses* a heterogeneous goal with `PLAN_BLOCKED_PLAN_SPLIT_REQUIRED`. That
refusal was the signpost for a feature that didn't exist yet. 2.18.0 ships it as
the long-deferred "multi-PR orchestration" roadmap item — a new sibling alias,
`conduct`, that turns that exact split into the designed behavior.

`intake` is byte-unchanged. Multi-PR is never a silent default; you only get it
when you name `conduct`. The two refuse into each other so neither silently does
the other's job (`intake`→`conduct` on a heterogeneous goal; `conduct`→`intake`
via `PLAN_BLOCKED_SINGLE_CLUSTER_USE_INTAKE` on a homogeneous one). The owner's
"goal-run is unitary" principle holds — scoped to `intake`, with `conduct` as the
explicit opt-in.

- **New alias `conduct`** (`nacl-goal/aliases.md`): autonomy-by-default, Tier L.
  Partitions classified atoms into module-aligned **clusters** (the inverse of
  `intake`'s split detector), builds a cluster DAG, and ships each cluster on its
  own `feature/goal-<hash>-<cluster_id>` branch — cut from a shared
  `integration/goal-<hash>` branch — as its own PR, wave-ordered by cross-cluster
  `depends_on`.
- **Graph-less wave runner.** `conduct` borrows `nacl-tl-conductor`'s SEMANTICS
  (waves, per-item lifecycle, max-3 retry, partial-completion handling) WITHOUT
  the Neo4j dependency: it clusters atoms itself and drives the existing inner
  skills per cluster through the same `NACL_GOAL_*` env-var integration `intake`
  uses — so it runs on projects with no SA graph.
- **Bounded per-cluster E2E loop.** When a cluster's acceptance is UI-bearing,
  `conduct` loops `/nacl-tl-qa` (auto-scenario from `acceptance.md`) → fix →
  re-test for CRITICAL / MAJOR-in-main-flow bugs, capped at 3 iterations; MINOR
  bugs are deferred (filed, never blocking). No unbounded iteration — the cap
  plus stop-and-ask is deliberate.
- **Siblings don't abort.** A cluster failure is carried as
  `GOAL_BLOCKED_CLUSTER_*` (atom/CI/staging/SHA/QA/drift); dependents become
  `skipped_blocked_dependency`, independents keep going. A drained mixed wave
  lands `GOAL_BLOCKED_PARTIAL_WAVE` — selectively resumable via
  `/nacl-goal resume --clusters=<ids>`, which re-runs only the blocked clusters
  and leaves the already-green PRs untouched.
- **New check script** `nacl-goal/checks/conduct.sh` — scans `clusters/*/`,
  aggregates per-cluster state, emits the cluster-aware GOAL_PROOF; `GOAL_OK` is
  unreachable while any cluster is blocked/skipped/unsupported (nothing dropped
  silently). Three fixture tests cover GOAL_OK, PARTIAL_WAVE, and the
  not-yet-drained → GOAL_NOT_OK distinction.
- **Inner-skill integration.** `nacl-tl-ship` recognizes the additive
  `NACL_GOAL_CLUSTER_ID` (redirects the per-PR artifact base to a per-cluster
  subdir — one PR per cluster — and commits to the per-cluster branch, never
  switching); `nacl-tl-qa` documents the bounded loop under `conduct`. Both are
  backward-compatible: absent the env var, behavior is identical to before.
- **Contracts & docs.** `refusal-catalog.md` (split-scope note + 3 PLAN_BLOCKED
  + 8 GOAL_BLOCKED conduct codes), `plan-lock-schema.md` (additive `clusters[]`),
  `pr-body-template.md`, `run-artifacts.md`, `regression-schema.md`,
  `envelope.md`, three goal guides, and the Codex mirrors for `nacl-goal`,
  `nacl-tl-ship`, `nacl-tl-qa` (codex-sync gate VERIFIED).
- **Permissions.** N × `gh pr create` and the wrapper-level merge of a verified
  cluster branch INTO the non-protected integration branch are permitted; merges
  into `main`/`master`/`release/*` remain refused (`REFUSE_PRODUCTION_MUTATION`).
- **Validation status (honest).** Ships as v1 with the contract + check script +
  inner-skill integration, fixture-tested and CI-gate-clean. v1 is SEQUENTIAL
  (`--max-parallel=1`); cluster PRs target the base branch. The live
  multi-cluster acceptance run against a real heterogeneous project, concurrent
  cluster execution (`--max-parallel>1`), and best-effort graph Task-status
  writes are the next milestones — see the version note in `nacl-goal/SKILL.md`.

## [2.17.0] — 2026-06-07

**Tech-stack de-prescription.** NaCl is technology-agnostic; the project's
stack lives in `config.yaml → modules.*` (stack/build_cmd/test_cmd), never in
a framework default. A real project had recorded a decision overriding
"Node 22.x — the nacl-init template default" + PM2 — versions and tools the
framework never intended to prescribe.

- Deploy templates (`deploy-backend.yml`, `deploy-frontend.yml`): `node-version: '22'`
  → `${NODE_VERSION}` placeholder; framed as a Node/npm reference profile; PM2
  marked as an example process manager.
- `docker-compose-dev-template.yml`: `postgres:16` / `redis:7` →
  `${POSTGRES_VERSION}` / `${REDIS_VERSION}`; services framed as examples.
- Reference docs (`code-style`, `frontend-rules`, `fe-code-style`,
  `fe-review-checklist`, `review-checklist` incl. Codex copy, `dev-environment`,
  `tl-protocol`): explicit "Stack profile: Node/TS" applicability headers;
  "MUST follow" → SHOULD for Node/TS projects. Concrete React/RTL/Zod/Tailwind
  guidance retained in full under the profile label.
- `nacl-tl-dev-fe` / `nacl-tl-dev-be`: FE stack table replaced with a
  config.yaml pointer; DISCOVER RUNNER now resolves
  `config.yaml → modules.<m>.test_cmd` first, then ecosystem-native discovery
  (Node: `package.json scripts.test`), then NO_INFRA. The honest-TDD rule
  "run exactly the discovered command, never invent a runner" is unchanged.
- `impl-brief-fe` / `test-spec-fe` templates: stack-profile notes;
  `architecture_type` and test tooling are project-chosen values.
- `config-yaml-template.yaml` (root + Codex): module examples no longer name
  npm/Next.js/Fastify as filled-in values — placeholder shape with multi-stack
  hints.
- `nacl-init`: multi-ecosystem manifest detection table (Node/Python/Go/Rust/
  JVM/.NET/PHP/Ruby); "never fill stack from a built-in default" rule; example
  output stack neutralized.
- New CI gate `scripts/check-version-pins.sh` (escape hatch `# version-pin-ok`)
  wired into `lint-skills.yml`; graph-infra compose files (NaCl's own stack)
  are out of scope.

## [2.16.0] — 2026-06-07

The framework stops outsourcing its own homework. Two workstreams: intake
hypothesis verification becomes mandatory before any question reaches the
user, and the contour around the 2.15 validators — goal contract, finalizer,
orchestrators, public docs — finally speaks the validators' own L1–L13
language.

**Intake self-diagnosis (PROBE).** `nacl-tl-intake` Step 2a.5: every atom the
graph alone did not resolve gets 2–3 falsifiable hypotheses verified with
bounded read-only probes (code grep/read, ≤1 read-only DB query, git log;
6-call budget; never writes). New `CODE` evidence tier. Confidence is a
deterministic rubric lookup over the verdict pattern — never a model-invented
number — with thresholds in `config.yaml → intake.*` (per-key fallback;
seeded by `nacl-init`, add-only Migration check G for existing projects).
≥0.9 routes as HIGH/CODE; 0.7–0.9 auto-routes on the leading hypothesis with
a tracked alternative; only sub-threshold atoms may ask, and the question
must carry the diagnosis (Template E rewritten). The
`medium-confidence-routing` envelope gate now accepts code-anchored no-UC
atoms (`diagnosis.evidence_refs` non-empty). Hard-refuse triggers are
score-independent. Rationale: `docs/adr/002-intake-scoring-rubric.md`;
canonical rubric: `nacl-tl-core/references/intake-scoring.md`.

**Mid-run re-type.** `/nacl-tl-fix`'s L3-feature exit is a reclassification
signal, not a failure: FEATURE_SMALL self-heals within the same goal-run
(state machine gains the one sanctioned backward transition
`implementing → pending`); FEATURE_HEAVY degrades the atom to the new
terminal state `unsupported` and the run continues to GOAL_NOT_OK (was:
GOAL_BLOCKED_ATOM_FAILED). `checks/intake.sh` counts atoms by live state.

**Validation contour (post-2.15 audit).** The validators were complete; the
contour was not. The `validate` goal alias declared GOAL_OK on
`l1..l7_pass` — now requires `l1..l13_pass`. `nacl-sa-finalize` gains
zero-safe `sa_statistics_extensions` + `sa_extension_adoption` named queries
and adoption-aware readiness ("not adopted" ≠ 0%; FR-backfill candidates
surfaced). `nacl-sa-full` gains optional Phase 6b — screen machines → slices
→ errors → resilience, dependency-ordered, verify-before-bulk, resume-aware,
explicit recorded skip. `nacl-tl-plan` embeds a "Screen State Machine"
section into `task-fe.md` via the new `sa_uc_screen_machine` named query.
Stale "L1-L6"/mislabeled-XL spans fixed across nacl-sa-validate (its own
empty-BA fallback), nacl-core, nacl-migrate, nacl-migrate-sa,
nacl-tl-reconcile, the claude-md-template, and reference docs.

**Docs.** `docs/methodology/{validation,sa-layer,overview,graph-philosophy}`
(EN+RU) now carry the full L1–L13 catalog: narrative L7–L13 descriptions,
opt-in/vacuous-pass semantics, no-exemptions-by-design rationale for
L11–L13, Phase 6b, and adoption-aware readiness.

**Verification.** New Cypher queries executed verbatim against live project
graphs (zero-safe + real counts; screen-machine query verified on a
disposable clone incl. the null-filter edge case). Intake: five
deterministic harness tests green on the merged tree; codex-sync gate
VERIFIED across all 12 touched skills. Live PROBE replay on a real project
is a tracked follow-up.

## [2.15.0] — 2026-06-07

The connected spec graph: change propagation + decision provenance as the
foundation, four new specification layers on top — each born with the
connectivity invariant (required parent edge, required cross-layer anchor,
impact-closure allow-list registration, its own validator level), so a node
structurally cannot be orphaned. 12 new node types, ~28 edge types, validator
levels L8–L13 (~40 checks). Everything additive and strictly opt-in: vacuous
pass is a benchmarked property, not a hope.

**Phase 0 — change propagation + provenance (L8, L9).** `sa_impact_closure`
traversal + hybrid staleness: write-skills stamp a directed, TIGHT
`review_status` (affected UCs' tasks + `DEPENDS_ON`-dependents); the broad
undirected walk is exploration-only — measured over-flagging 20×→49×→51×→52×→52×
(saturating) across the roadmap. Graph-native `:Decision` provenance
(`JUSTIFIES`/`SUPERSEDES`/`IMPLEMENTS`) written by `nacl-sa-feature` and
`nacl-tl-fix`; idempotent `nacl-tl-plan` (`spec_version` vs
`planned_from_version`); `stale-downstream` release condition; reproducible L9
gap-closure runbook for legacy graphs.

**Phase 1 — screen state machines (L10).** `Screen`/`ScreenState`/`ScreenEvent`/
reified `Transition`/`ScreenEffect`/`AnalyticsEvent`; determinism, QPP
reachability, retry-guarantee, effect→endpoint integrity. Producer
`/nacl-sa-ui state-machine` (two archetypes, MERGE-idempotent, directed stamp).

**Phase 2 — behavior slices (L11).** Graph-native Given/When/Then `Slice`
(`then` REQUIRED non-blank) with a hard anchor invariant (≥1 of
`COVERS→ScreenState|Transition`, `CALLS→APIEndpoint`; no exemption flag).
Self-healing verification-closure gate: `nacl-tl-plan` MERGEs `VERIFIED_BY` and
bakes a "Behavior Slices" section into task files.

**Phase 3 — domain error taxonomy (L12).** `DomainError` (Module-level shared
vocabulary; `code` = envelope join key; requirement-named statuses
verbatim-authoritative) + `ErrorPresentation` (user-language `message`;
deliberate silence = `silent` presentation). `HANDLES` channel rule. Gate
calibration baked in: a gate with no self-healing closer must not be CRITICAL
(L12.7 handling gap is WARNING). Producers `/nacl-sa-uc errors` + `nacl-tl-fix`
hook; "Domain Errors" task-file section.

**Phase 4 — cache & degradation (L13).** `CachePolicy` (Module catalog;
`invalidation_kind` REQUIRED — "when the cache stops lying"; `serves_stale`
principle) + `DegradationRule` (UC scope; `behavior` REQUIRED — the observable
degraded experience; anchors `ON_ERROR`/`DEGRADES_TO` — the state the user
lives in). L13.6 retryable-consistency is the first consumer of Phase-3
groundwork. Producers `/nacl-sa-uc resilience` (adoption-order chaining:
errors first) + `nacl-tl-fix` hook; "Cache & Degradation" task-file section.

**Proof.** Per phase: graph benchmark on an isolated clone of a real project
graph (falsifiable H0–H3; defect-injection 8/8, 14/14, 21/21, 27/27, zero
cross-talk) + independent skill-level run with a blind verifier. The finished
roadmap passed an external expert audit, itself verified claim-by-claim with
live replays — all four phase harnesses byte-identical to committed reference
results. Lab reports + harnesses + reference JSONs in `docs/research/`;
five-article series (RU). Transparency: the phase-4 harness `.py` shipped one
release early inside the 2.14.0 release commit (concurrent process in a shared
checkout); content verified byte-for-byte by the replay.

**Upgrade path.** `docs/runbooks/upgrade-graph-extensions.md` (RU) — orchestration
instruction for a clean-context agent: one mandatory source-of-truth question
(code vs user answers), business-behavior questions only, opt-in gap list,
dependency-ordered skill runs, final code-vs-spec reconciliation. On adoption
set the `planned_from_version` baseline once, or the first `tl-plan` over-flags
everything.

## [2.14.0] — 2026-06-06

`/nacl-goal intake` learns the economics of a real working tree: an open feature
branch where several fixes accumulate, concurrent agents holding uncommitted files,
and a CI pipeline expensive enough (~5 minutes per push) that per-atom pushes are
waste. Two workstreams, both additive — `--branch=new` restores the previous flow
byte-for-byte.

**Current-branch batch mode (default).** Invoked from a non-production branch, the
orchestrator now runs ON that branch (`branch_mode=current`) instead of creating
`feature/goal-<hash>`: atoms commit locally, ONE push and ONE CI run happen at
DELIVER (`push_cadence=deferred`; also `--push=per-atom|none`). Production branches
still refuse. The PR body annotates pre-existing branch commits; goal commits stay
separable via the `Goal-run-id:` trailer.

**Smart WIP.** A dirty worktree no longer refuses the run in current mode —
uncommitted files are presumed to be another agent's in-flight work and are never
staged, committed, or reverted. Overlap protection is two-layered: a predicted-zone
check at LOCK (graph zone vs the `preexisting_dirty_files` snapshot → one
consolidated pre-`/goal` question on intersection) and a hard commit-time gate
(`/nacl-tl-ship` refuses to stage snapshot paths; the wrapper backstop emits
`GOAL_BLOCKED_WIP_COLLISION` — the only *resumable* GOAL_BLOCKED code). The
regression baseline and postfix now run in throwaway worktrees pinned to fixed SHAs
(`worktree_isolated` in the capture schema), so concurrent WIP cannot contaminate
the regression diff. Concurrent *commits* to the run branch remain unsupported —
the drift checks catch them, by design.

**Autonomous question policy.** `/nacl-tl-intake` gains a wrapper-only
`--autonomous` flag (a human's `--yes` is unchanged): the L2/L3 "ready to start?"
check auto-confirms (invoking the orchestrator IS the launch intent); MEDIUM-confidence
atoms auto-route on the leading guess with the alternative recorded as a tracked
`residual_note` (new envelope gate `medium-confidence-routing`, audit-logged like
every other exception) and disclosed in the headline; LOW-confidence atoms batch
into ONE consolidated pre-`/goal` question. Hard-refuse triggers — billing, auth,
schema migrations, destructive ops, product decisions — still refuse before `/goal`:
autonomy widens routing, never swallows the critical questions.
`PLAN_BLOCKED_AMBIGUOUS_CLASSIFICATION` is correspondingly tightened to fire only
for LOW/HEURISTIC atoms left unresolved after that batch.

**Wiring.** New env var `NACL_SHIP_PUSH` gates ship's push/PR steps; append-mode
staging is now mandatorily selective (never `git add -A` in a shared worktree);
`/nacl-tl-deliver` tolerates exactly the snapshot paths in its pre-check and reads
the goal-run PR body from `pr-body.md` at the single push. `intake.sh` reads
`branch_mode`/`push_cadence` with pre-2.14 defaults (old artifacts stay valid),
drops the PR/CI requirements only for `push_cadence=none` (dev-only), and reads
`dev_verified` from the new `dev-verified.json` artifact.

**Added.** Four regression tests for the check script: `push=none` reaches GOAL_OK
without a PR; drift still fires on the user's own branch; a null PR head under
deferred cadence is "not yet", not "diverged" (and participates normally after the
push); the WIP-collision block code maps with precedence over the generic atom
failure. The 2.13.2 TZ test stays green.

GOAL_PROOF wire format: existing evidence keys unchanged; five advisory keys
appended at the end (`branch_mode`, `push_cadence`, `prior_commits_count`,
`branch_base_sha`, `worktree_isolated`). No codes renamed or removed.

## [2.13.2] — 2026-06-06

Hotfix: the `/nacl-goal intake` budget clock measured the host's timezone offset along
with the wall-clock. `nacl-goal/checks/intake.sh` parses `budget.json` `started_at`
(UTC ISO-8601, `Z` suffix) through a GNU/BSD `date` fallback chain; the BSD branch
lacked `-u`, so macOS `date` treated the literal `Z` as text and parsed the UTC stamp
as **local time**. On any TZ east of UTC, elapsed is inflated by exactly the UTC
offset — +180m on `Europe/Moscow` — tripping the Tier-M wall-clock limit (10800 s):
a live run with ~26 minutes of real elapsed reported `elapsed: 205m` and stopped with
a false `GOAL_BUDGET_EXHAUSTED` / `wall_clock`.

**Fixed.** `-u` on both branches of the chain. The BSD branch now parses the stamp as
UTC (the actual bug); the GNU branch is semantically unchanged for `Z`-suffixed stamps
(verified: identical epochs with and without `-u` under `TZ=Europe/Moscow` on GNU
date) and merely stops depending on host locale. The fallback ordering is preserved —
BSD `date` still rejects `-u -d`.

**Added.** `nacl-goal/checks/tests/test-intake-budget-tz.sh` — cross-platform
regression test (RED on the un-fixed script: `elapsed=206m`, `GOAL_BUDGET_EXHAUSTED`
under `TZ=Europe/Moscow`; GREEN after the fix: `elapsed=26m` on both
`TZ=Europe/Moscow` and `TZ=UTC`, verified on macOS BSD date and Linux GNU date).

The GOAL_PROOF wire format is untouched — only the epoch computation changed.

## [2.13.1] — 2026-06-03

Patch release: the refusal surface of `/nacl-goal` now obeys the same plain-language rule
2.13.0 brought to the `nacl-tl-intake` / `nacl-tl-fix` question-gates. A correctness check of
`/nacl-goal intake` confirmed the decision logic was fully correct — the right `PLAN_BLOCKED_*`
codes fired, no run artifacts were written, no `/goal` was issued — but the refusal output led
with internal vocabulary (`PLAN_BLOCKED_*` codes as headlines, `Tier-C`, `step 0` / `step 3`) and
subordinated the plain-language "why" beneath it, contradicting the skill's own "print user-facing
reason + fallback" contract.

**Changed — a normative refusal Rendering rule.** `nacl-goal/refusal-catalog.md`'s descriptive
"avoid internal-gate vocabulary" note becomes an imperative rule: the headline is the
plain-language `Message` + copy-paste fallback; the `PLAN_BLOCKED_*` / `GOAL_BLOCKED_*` code may
appear only as a trailing tag, never the headline; internal step numbers and `Tier-C` never reach
user-facing text. The code is unchanged where machines and reviewers read it (PR body,
`index.json`, logs). Reinforced at the two always-loaded surfacing touchpoints in
`nacl-goal/SKILL.md`.

**Fixed — `PLAN_BLOCKED_DIRTY_WORKTREE` wording.** The trigger (`git status --porcelain`
non-empty) includes untracked files — as fired in a real run — but the message described only
"modified/added/deleted" and offered a bare `git stash`. Now reads ".../untracked" with a
`git stash -u` fallback.

**Codex parity.** `skills-for-codex/nacl-goal/SKILL.md` mirrors the rendering rule for the Codex
`Status: BLOCKED` / `NOT_RUN` contract, changed in the same commit per the root↔Codex sync gate.
The catalog flows through by reference (no duplication).

No breaking changes — documentation-and-rendering only; no schema, code-ID, or contract changes.

## [2.13.0] — 2026-06-01

Minor release: the question-gates in `nacl-tl-intake` and `nacl-tl-fix` are recalibrated to
decide what they can decide and ask the user only what is genuinely a human call — in plain,
observable language. A spec-gap on a crash bug used to block the unconditionally-correct fix
behind a bug-vs-feature question phrased in internal vocabulary (`L1`/`L2`, `spec_gap`,
`POLICY_CALL`, "re-anchor"), and re-ask decisions the request had already stated. Both gates
now ship the safe part autonomously and track the genuine ambiguity as a closure-gating
follow-up instead of an interrupt.

**Added — honor a decision the input already made (intake Step 2b-pre).** Before firing any
per-atom gate, intake scans the atom's own source text for an explicit decision answering the
gate's question (a named level; a sub-mode handling instruction like "guard regardless /
reproduce on X first / downgrade if not reproducible"; an explicit bug-vs-feature call). If
present, it records the resolution with `USER_OVERRIDE` provenance and skips the prompt. On any
ambiguity it falls through to the prompt — a too-eager skip is worse than a too-eager gate.

**Added — aspect split (intake Step 2b-split).** A spec-gap atom is split into the
unconditionally-correct defensive part (a guard / clamp / graceful-degrade, correct under every
interpretation and touching no external contract) and the genuinely-ambiguous residual. The
defensive part ships at `L1` with no prompt; the residual routes `L2-with-flag` (or a tracked
note) — never silent `L1`, because a spec gap *is* doc-staleness and an `L1` attestation would
let code ship against a stale spec (preserves `nacl-tl-fix`'s W10 spec-first invariant).

**Changed — spec-gap gate: proceed-and-flag, block only when costly.** The mandatory,
non-bypassable spec-gap prompt becomes a proceed-and-flag default. A human decision is requested
(in plain language) only when the residual carries a `hard_refuse_trigger` (external/breaking API
contract, schema migration, auth, billing, destructive data). Documenting consumer-side input
tolerance — a clamp table, a field-interpretation note — is reversible internal spec work and no
longer blocks.

**Added — durable sink: "defer" means tracked-to-closure, never dropped.** A deferred residual is
recorded as a `residual_note` and persisted as a follow-up (a tracker `[open-question]` subtask or
a `.tl/open-questions.md` entry) that gates the parent work-item's closure — never a console-only
note. A demotion with no recorded `followup_task` is invalid and falls back to the prompt. This is
stricter than the old gate, which could be rubber-stamped without the check ever happening.

**Changed — user-facing vocabulary is mandatory.** Every string printed to the user uses
observable, behavioural language; internal tokens (`L0`–`L3`, `spec_gap`, `POLICY_CALL`,
"re-anchor", `gate_payload`) are scrubbed from all prompt templates, the classification-evidence
block, and the triage box, and retained only in the machine-facing `--emit-state` JSON, decision
tree, case table, and headline rules.

**Changed — `nacl-tl-fix` L2 USER GATE.** The same calibration reaches the fix skill's
post-diagnosis gate: the unconditionally-correct defensive part ships without sign-off; a
confident, reversible, verifiable spec change proceeds-and-flags (a plain-language working
assumption + a documented-with-caveat callout + a follow-up task) instead of blocking on a diff
approval; explicit sign-off is reserved for genuinely-uncertain interpretations or
external-contract-breaking / irreversible changes. Spec-first commit ordering (W10) is unchanged.

**Schema.** `intake.json` atoms gain an additive, nullable `residual_note` field (`summary`,
`working_assumption`, `verify_by`, `followup_task`, `route`). Existing consumers are unaffected.

**Codex parity.** `skills-for-codex/nacl-tl-intake` and `skills-for-codex/nacl-tl-fix` mirror the
calibrated gate behaviour, changed in the same commit per the root↔Codex sync gate.

No breaking changes — the `--emit-state` contract is additive, machine-facing tokens are retained,
and the spec-first ordering invariant is preserved; the change makes the gates more autonomous and
their prompts plain-language.

## [2.12.2] — 2026-06-01

Patch release: `nacl-tl-ship`'s final `Next step:` block must always name a concrete
`/nacl-...` command — never prose. A bare bug-fix ship (already PASS, no UC id, PR open
against a non-default base) ended with a prose "review and merge the PR" instead of naming
the skill that merges. This release makes the next-step block data-driven and surfaces the
merge skill (`/nacl-tl-release`) in the suggested chain.

**Fixed — prose next-step on the bare bug-fix path.** Ship's `Next step:` templates assumed
the UC development flow and a UC id (`/nacl-tl-verify UC028 …`); with no id to substitute
and verification already PASS, the model filled the line with prose. The root cause was the
absence of a documented variant for "PASS + PR open + no UC id".

**Added — `Next step:` invariant + resolution table.** The `## Output` section now states
the block lists only concrete `/nacl-...` commands (omit the id when none exists, never
prose), and a resolution table fills it from data ship already has (strategy, PR number +
resolved base branch, verification status, id-presence). It names `/nacl-tl-release --pr
<N>` as the merge route and states that release is the only skill running `gh pr merge`,
reads the base from `git.main_branch`, and gates on PASS. The two PASS report templates show
the `verify → release --pr <N>` chain; a new worked bare-bug-fix example mirrors the
scenario that surfaced the gap.

**Codex parity.** `skills-for-codex/nacl-tl-ship` mirrors the methodology (a Workflow step
naming the concrete follow-on skill + a Preserved Methodology bullet), changed in the same
commit per the root↔Codex sync gate.

**Repo hygiene.** A pre-release canary removed an internal audit artifact and genericized a
couple of example identifiers in the `analyst-tool` subproject (separate commit; no skill
or output-contract change).

No breaking changes — the `Next step:` block is human-facing guidance, not part of ship's
machine output contract, so no downstream consumer needed a contract audit; only the
existing `--pr` flag is referenced.

Release notes:
`docs/releases/2.12.2-ship-next-step-names-skill/release-notes.md`.

## [2.12.1] — 2026-05-31

Patch release: skills must never hardcode a git branch name — `config.yaml` is the
single source of truth. A literal branch in a `git`/`gh` command works on default
projects and silently breaks the moment a project sets a non-default base branch. This
release removes the literals, adds a CI guard against reintroduction, and codifies what
an agent should do when it *finds* such a defect.

**Fixed — hardcoded `main` → `{main_branch}`.** Seven git/gh commands across
`nacl-tl-hotfix` (fetch / checkout / pull / `rev-parse` baseline / `diff` impact),
`nacl-tl-deliver` (production-merge pre-check), and `nacl-tl-release` (changelog-freshness
PR query) used a literal `main` while the rest of each skill already resolved
`{main_branch}` from `config.yaml → git.main_branch > modules.[name].git_base_branch`.
The fallback default *being* `"main"` masked the bug — it only surfaced on projects whose
base branch is `master`, `develop`, etc. Adjacent user-facing advisory prose was switched
to `{main_branch}` too, so messages read correctly on non-`main` projects.

**Added — branch-literal CI guard.** New `scripts/check-branch-literals.sh` (wired into
the `Lint Skills` workflow) fails a PR that hardcodes `main`/`master`/`develop` in a
git/gh command inside a shell code fence. It scans only `bash`/`sh` fences, so prose,
output blocks, and prohibition rules ("never `git checkout main`") don't trip; an
intentional literal can be whitelisted with a trailing `# branch-literal-ok`. A
"Branch-name discipline" section in `docs/configuration.md` documents the rule for skill
authors: resolve from config, never duplicate config values into a convenience table.

**Added — "skill defect → surface and wait" rule.** New rule in
`nacl-tl-core/references/tl-protocol.md` (#8) and a matching `Skill / Framework Defects`
section in the generated-project `CLAUDE.md` template: an agent may inspect any file,
including skill/framework files, and when it finds a contradiction in a global skill
(e.g. a hardcoded value that duplicates and now disagrees with `config.yaml`) it must
surface the exact contradiction and wait — never silently fix the global skill, never
silently proceed. Inspection is encouraged; only the autonomous *write* to a framework
skill is gated.

**Codex parity.** The three changed root skills have condensed delegating variants in
`skills-for-codex/` that carry no inline git-command blocks (already literal-free), so the
fix is root-only and recorded via valid `skills-for-codex/sync-exemptions/` entries.

No breaking changes — the literal fix is a no-op on default-`main` projects, and the new
rule, guard, and discipline note are additive.

Release notes:
`docs/releases/2.12.1-no-hardcoded-branches/release-notes.md`.

## [2.12.0] — 2026-05-31

Minor release harvesting the dynamic-workflows experiment's verdict into the framework:
the high-ROI **techniques** go into existing skills, and the **one workflow that justifies
its cost** — the post-mortem / deep audit — ships as opt-in.

**The verdict being executed.** A prior experiment found a critic-panel workflow costs
~15× the tokens of a single strong agent *with repo access* for the same result — "single
agent wins" really meant "repo access wins" — and that the cheap, large wins were
techniques, not workflows. This release does both halves, with a head-to-head validation
behind every adopted change (`docs/research/workstream-B-skill-hardening-report.md`).

**Workstream B — techniques into skills (all additive, output contracts preserved).**
- **Cross-file tracing (B1)** — `nacl-tl-review` (`4a`), `nacl-tl-verify-code` (`2.6`), and
  `nacl-tl-sync` (call-site binding) now judge a change in repo context, not just the diff.
  Head-to-head on `family-cinema` UC033-BE: a diff-only review *missed* the `kie.client.ts`
  image-only BLOCKER and *false-passed* a requirement; the repo-tracing review caught it.
- **Requirements traceability (B2)** — `nacl-tl-review` Step 3 is per-criterion
  (implemented? reachable? tested?); `verify-code` routes an unmet criterion through
  `coverage-gap → UNVERIFIED`; `nacl-tl-qa` gains a requirements-coverage gate.
- **Deterministic decision table (B3)** — `nacl-tl-verify-code/scripts/classify-status.mjs`
  + a 17/17 contract-pin `node --test` suite port the 8-status precedence (incl. the
  prose-only `FAIL` overlay) into tested code. Same tokens; only the derivation moved.
- **Keep-if-uncertain (B4)** + **self-adversarial pass (B5)** — generalized the
  refute-only-with-evidence rule in `review`; closed a `nacl-sa-validate` hole (a SKIP'd
  check can't roll up to `PASS`); added a root-cause re-read to `nacl-tl-fix` (`7.0`).

**Workstream A — `nacl-postmortem`.** New skill + workflow
(`.claude/workflows/nacl-postmortem-panel.js`): five parallel auditors → evidence verify →
a deterministic `GAP_TO_SKILL` synthesis (ten GAP categories → owning skill + G1–G11) → one
writer, for a once-per-project "which skill gate let this bug through" audit. Validated on a
labeled fixture (`bench/fixtures/postmortem/`) and head-to-head on `family-cinema`: 10 cases
/ 36 QA-skips / 4 cross-UC findings (two the single agent missed) at ~7.7× cost — model
tiering nearly halved the experiment's 15×. Opt-in (CC ≥ 2.1.154); the prose recipe
(`skill-postmortem-algorithm`) is the portable fallback.

**Evaluated, not blindly adopted:** structured handoffs (B6) adopted *inside* workflow
producers but declined for the markdown string contract (churn risk); model tiering (B7)
already sensible at the skill level; benchmark-as-validation (B8) institutionalized as the
standing gate. Codex mirrors updated in parity, reusing each mirror's own status vocabulary.

No breaking changes — every skill edit is additive and the output contract is preserved; the
new workflow and skill are opt-in.

Release notes:
`docs/releases/2.12.0-techniques-over-workflows/release-notes.md`.

## [2.11.0] — 2026-05-29

Minor release splitting `/nacl-tl-fix` into a two-phase orchestrator so its
diagnostic half runs on Opus and its code-generation half stays on Sonnet.

**The diagnose/execute split.** `/nacl-tl-fix` ran entirely on Sonnet because it
ends in code generation and was routed wholesale to the `developer` agent — but
its first five steps (graph impact traversal, gap-check, L0/L1/L2/L3
classification, correct-behavior definition, spec authoring) are strategist-tier
reasoning. Running them on Sonnet under-powered the single most important guardrail
in the skill, the L3-feature classification. Now:

- **New agent `diagnostician`** (Opus, high effort) runs Phase A (Steps 1–5) as a
  sub-agent and returns a structured fix-plan. It authors specs/docs/graph nodes —
  never production code, never commits. The framework grows from six agents to
  seven.
- `/nacl-tl-fix` becomes a two-phase orchestrator: Phase A (diagnose & spec) on
  Opus, the USER GATE presented between phases, Phase B (execute: baseline →
  RED-first regression test → apply → six-status → impact survey) inline on Sonnet.
  The seam falls after Step 5 so Phase B receives a complete spec, restoring the
  developer-tier premise. Phase B is the same honest-execution core that
  `nacl-tl-dev-be/fe --continue`, `nacl-tl-reopened`, and `nacl-tl-hotfix` already
  delegate into — a new `## Contract` section makes that dependency explicit.

**L1 spec-first gate fix.** The 6.SF gate required a spec-update *commit* for "L1
or higher", but a pure L1 fix changes no docs and could never produce one — so
every honest L1 was structurally forced to BLOCK or file a signed exception. L1
now passes 6.SF with a **gap-check attestation** (the diagnostician's "docs
current, no drift" verdict, recorded to `.tl/status.json` as
`phases.spec: gapcheck-no-drift` before code). Anti-gaming preserved: no attestation
→ FAIL (the "jumped straight to code" case). The W10 binding logic for L2/L3 is
unchanged.

**Design Principle 1 refined** in `docs/agents.md`: "thinkers don't write" →
"thinkers don't write _code_." An Opus agent may write specifications (docs,
`.tl/*` artifacts, graph nodes), not production code, and must not commit — the
firewall is spec author ≠ code author.

No breaking changes — the output contract and default behavior are preserved; the
Codex variant (`skills-for-codex/nacl-tl-fix`) stays monolithic (no sub-agents in
that runtime).

Housekeeping: the pre-release canary caught a leftover client-name fragment on the
sanitized `Project-Alpha` placeholder in post-mortem examples (skill bodies, two
fixture READMEs, an exception-id example, one stale fixture path); all sanitized.

Release notes:
`docs/releases/2.11.0-diagnose-execute-split/release-notes.md`.

## [2.10.3] — 2026-05-26

Patch release closing the "clean audit, empty migration" gap in the SA
migration pipeline (`/nacl-migrate-sa`). Two halves of one incident:

**Parser (extraction).** The inline-table SA adapter under-extracted on
several common document dialects, so use cases migrated as empty shells —
blank module, zero activity steps, zero form links. Fixed:

- 4-digit use-case id families (`UC-NNNN`) alongside the existing 3-digit and
  letter-prefix shapes, in both the id validators and the adapter's id scan.
- A numbered-H2 module-layout fallback (e.g. `## 1. Orders (...)`), so
  `Module` nodes and `UseCase.module` populate when there is no module table.
- Screen→use-case derivation from `uc` / `relatedUC` frontmatter, so
  `Form.used_by_uc` (and therefore `USES_FORM` edges) populate.
- A numbered-list activity-step fallback under "main scenario" (`1. … 2. …`),
  the dominant inline-table dialect, so `activity_steps` populate.

**Audit (visibility).** The migration audit (`audit_sa.py`) compared
IR-expected counts to live graph counts, but derived the "expected" numbers
from the same IR just written — so it was structurally blind to
under-extraction and could report "All SA counts match" while most use cases
were empty. New completeness/coverage dimension in `validate_sa_ir.py`
(SC1–SC7): per-node-type populated-vs-total ratios with capped samples of the
missing ids (UC activity steps, UC module, UC↔form links, entity attributes,
enum values, form fields). Advisory by default — some emptiness is legitimate,
e.g. a pure list-view use case has no steps — with `--strict` / `--min-coverage`
to gate it in CI. `audit_sa.py` now documents the count-parity blind spot and
prints a pointer to the coverage section so a clean audit is never mistaken for
a complete one. The `nacl-migrate-sa` report template carries a
Completeness / Coverage section adjacent to the audit headline.

Release notes:
`docs/releases/2.10.3-clean-isnt-complete/release-notes.md`.

## [2.10.2] — 2026-05-25

Codex sync release for the 2.10.0 `/goal` protocol. Adds the Codex
`nacl-goal` skill, a shared Codex goal compatibility reference, and compact
goal compatibility or boundary sections for the ten root skills that gained
2.10.0 `/goal` annotations. Codex install documentation now expects 59
user-level skill symlinks, matching every `skills-for-codex/*/SKILL.md`
directory.

Also adds a local and CI-capable guard that checks root `nacl-*/SKILL.md`
changes against matching `skills-for-codex/` updates or an explicit sync
exemption.

Release notes:
`docs/releases/2.10.2-codex-sync-2.10.0/release-notes.md`.

## [2.10.0] — 2026-05-25

Minor release. New `/nacl-goal` skill wraps Anthropic's `/goal` command
(Claude Code 2.1.139, approx. May 2026) with NaCl semantics. The
`/goal` evaluator (Haiku 4.5 by default) is transcript-only — it cannot
run Cypher, read files, or inspect graph state — so this release ships
the GOAL_PROOF wire format: a structured block the primary session prints
into the transcript every turn so the evaluator has something
deterministic to judge.

Alias catalog (four aliases in 2.10.0): `wave:<N>` (Tier M),
`fix:<BUG-NNN>` (Tier S), `validate:module:<MOD-ID>` (Tier S),
`reopened-drain` (Tier M). Check scripts live under `nacl-goal/checks/`.
Contracts pinned in `nacl-goal/aliases.md`.

Ten refusal codes in `nacl-goal/refusal-catalog.md` cover every
mandatory human gate: BA-SA handoff, SA phase confirmation, hotfix
judgment, post-canary retrospective, production mutations,
`--dangerously-skip-permissions`, and more. Each refusal names the gate
and prints the copy-paste command for the interactive path.

`/nacl-goal` runs in preview mode by default. The `--start` flag exists
but warns for Tier S/M and refuses for Tier L/XL; autonomous execution
is deferred to 2.10.1. No `.tl/goal-runs/` writes, no concurrent lock,
no crash/resume, no runtime gate detector in this release.

Seven orchestrator SKILL.md files gain `## Use with /goal` sections
(`nacl-tl-full`, `nacl-tl-conductor`, `nacl-tl-reopened`,
`nacl-sa-validate`, `nacl-tl-fix`, `nacl-tl-stubs`, `nacl-migrate`).
Three gate skills gain `## NOT for /goal` sections (`nacl-ba-full`,
`nacl-sa-full`, `nacl-tl-hotfix`). Four new docs under `docs/guides/`:
`goal-command.md`, `goal-proof-protocol.md`, `goal-run-schema.md`,
`goal-permissions.md`.

Migration impact: none for existing projects. No config.yaml, Neo4j, or
YouGile schema changes.

Full release notes:
`docs/releases/2.10.0-goal-protocol-foundation/release-notes.md`.

## [2.10.1] — in development

Autonomous execution: `--start` fully enabled, `.tl/goal-runs/` enforced,
concurrent-execution lock, crash/resume, three new aliases
(`stubs-cleanup`, `migrate-canary`, `feature`), stop-signal probe, and
runtime gate detector. See
`docs/releases/2.10.1-autonomous-execution/release-notes.md`.

## [2.9.0] — 2026-05-25

Minor release. `/nacl-tl-intake` no longer fires the same generic
"Correct? [yes / adjust / skip]" prompt after every atom classification.
The confirmation gate is now case-driven: clean HIGH-confidence
graph-backed calls auto-route without prompting, and the cases that do
warrant a prompt get a template that names the actual ambiguity instead
of asking a question that hides it.

A new `SPEC_GAP` branch in Step 2b's decision tree distinguishes
"matching UC exists and the behavior is broken" (regular BUG) from
"matching UC exists but does not specify the sub-aspect the user is
asking about" (BUG L2 with `spec_gap: true`, bug-vs-feature escalated
as a `POLICY_CALL` to the user). Four heuristics set `spec_gap: true`:
per-X qualifier absent from the matched UC's name/description;
refinement noun (naming, ordering, chronology, count, format detail)
not in acceptance criteria; UI element or artifact type unreachable via
`HAS_FORM → HAS_FIELD` or `PRODUCES`; or the reasoning paragraph
naturally containing the phrase "spec gap also present" / "UC-X does
not currently specify ...".

Five prompt templates are now selected by a small case table:
**A** auto-route with no prompt (HIGH+GRAPH, no spec gap, L0/L1);
**B** launch-sanity check (HIGH+GRAPH, no spec gap, L2/L3 — asks about
launch readiness, not classification);
**C** SPEC_GAP policy-call prompt (HIGH+GRAPH, `spec_gap: true` —
names the sub-aspect and offers BUG / FEATURE / SKIP with the
implicit-requirement vs. new-scope distinction explained);
**D** recommendation prompt (MEDIUM+GRAPH);
**E** open-disambiguation prompt (LOW / HEURISTIC).

`--yes` flag scope tightened: auto-confirm fires Template A ONLY when
all of `confidence: HIGH`, `evidence: GRAPH`, `spec_gap: false`, and
classification level L0/L1 hold. The flag does NOT bypass SPEC_GAP
atoms, L2/L3 launch-sanity, MEDIUM, or LOW/HEURISTIC. Clean L0/L1
HIGH+GRAPH atoms now auto-route without `--yes`; L2/L3 HIGH+GRAPH atoms
now prompt with `--yes` — launch readiness and classification certainty
are separate questions.

Final-summary headline gains one first-match-wins rule:
`INTAKE TRIAGE APPLIED — REROUTED (spec-gap policy call: N atoms moved
to /nacl-sa-feature)` when one or more atoms travel through the
SPEC_GAP gate to FEATURE. All other headline rules unchanged.

Step 2d evidence block now prints explicit `Spec gap:`, `Confidence:`,
and `Level:` lines so the gate-template selection is auditable from
output. The "Neo4j unavailable" edge case wording was aligned with the
decision tree's `confidence: LOW` assignment (was inconsistently called
MEDIUM). The Codex contract variant
(`skills-for-codex/nacl-tl-intake/SKILL.md`) gets one bullet under
Source-Parity Requirements referencing the differentiated gate and
pointing back at the main skill for the decision tree.

Migration impact: none for downstream projects. Inputs unchanged,
downstream skill invocations unchanged, no `config.yaml` / Neo4j /
YouGile schema changes.

Full release notes:
`docs/releases/2.9.0-intake-differentiated-gate/release-notes.md`.

## [2.8.1] — 2026-05-22

Patch release. `nacl-tl-verify-code` no longer mis-classifies stale enum
vocabulary in a UC's `task-*.md` as a code defect when the code is
internally consistent on the canonical name. Spec drift is now its own
class — `kind: spec-drift` finding with `routedTo: /nacl-tl-reconcile` —
and never causes `FAIL`. The eight-status top-level result vocabulary is
unchanged.

`nacl-tl-verify-code` gains a structured `Step 2.5` enum cross-check
(enumerate canonical enums from `**/prisma/schema.prisma` and
`**/shared/**/enums.*`, extract CAPS tokens from `task-*.md`,
cross-reference usage across source roots, classify as `SPEC_DRIFT` /
`CODE_DRIFT` / `UNUSED_ENUM_VALUE`); a new `Step 1.4` pre-flag loader
that parses both template (`B01/C01/M01/N01`) and ad-hoc (`m-1/m-2`)
review conventions and downgrades any current finding whose tokens
were already catalogued upstream; and an explicit `Step 3` directionality
rule that names code (not docs) as canonical for runtime artefacts.
`findings[*]` schema extends with three optional, backward-compatible
fields: `kind`, `routedTo`, `note`. An escalation guard refuses to
suppress fresh `CODE_DRIFT` regressions that previously appeared as
`SPEC_DRIFT`.

`nacl-tl-verify` Suggestions block renders the new `routedTo` and `note`
fields when present. Headline vocabulary, Decision Matrix, and integrity
gate are unchanged.

Regression fixture: `tests/fixtures/verify-code-enum-drift-snapshot/` —
plain ESM JavaScript, generic `WidgetStatus` enum, three documented
scenarios (default SPEC_DRIFT suppression, CODE_DRIFT escalation,
pre-fix replay). `node --test` runs without a TypeScript loader.

Migration impact: none. New finding fields are optional with documented
defaults; no flag surfaces, exit codes, headline strings, or
`config.yaml` keys changed.

Full release notes: `docs/releases/2.8.1-verify-code-spec-drift/release-notes.md`.

## [2.8.0] — 2026-05-22

Strict-mode transition. The chain moves from evidence-descriptive to
evidence-blocking gates: missing evidence halts the chain instead of being
downgraded to "explained." Eight skip flags removed; `--skip-e2e` retained
with explicit scope. Forbidden terminal success states (`UNVERIFIED`,
`BLOCKED`, `FAILED`, `NOT_RUN`) now refuse closure across `nacl-tl-release`,
`nacl-tl-conductor`, and `nacl-tl-deliver`. `.cypher` graph exports are no
longer accepted as graph source of truth — the chain queries live Neo4j.

New artifact contracts: `.tl/exceptions/` (signed, scoped, expiring
overrides), `.tl/emergencies/` (one-shot loud records), `.tl/reconciliation/`
(cross-artifact alignment snapshots from conductor Phase 4.5),
`.tl/clean-checkout/` (release-required tree assets), `.tl/external-contracts/`
(per-provider and per-protocol contracts feeding `nacl-tl-plan`'s W6 gate).

New long-form references under `nacl-tl-core/references/`:
`strict-mode-changes.md`, `gate-fire-catalog.md`, `project-gap-closure.md`,
`config-schema.md`, `emergency-mode.md`. SKILL.md bodies remain operational;
the references are where the rules are.

Migration path: start at `nacl-tl-core/references/project-gap-closure.md`.
Expect immediate gate fires on pre-2.8 projects — that is correct behavior.
File signed exceptions for gaps that cannot be closed in the current wave.
`gate_mode: lenient` remains expressible in `config.yaml` for the migration
window, but is itself audited.

This release also ships the public repo with all client project references,
personal local paths, and operational deployment hostnames redacted. The
`ITSalt` org name, the documented Neo4j ports (`3587` Bolt / `3574` HTTP),
and the real public URLs (`github.com/ITSalt/NaCl`, `github.com/ITSalt/pinch`)
are preserved as the project's actual public identity.

Full release notes: `docs/releases/2.8.0-strict-mode-transition/release-notes.md`.

## [0.18.0] — 2026-05-21

Methodological-gap release. 0.13.0 introduced a reader for
`Task.verification_evidence` in `/nacl-tl-release` but no writer was ever
landed; every release call surfaced "Verification gap" regardless of how
thoroughly the conductor had verified the work. 0.18.0 closes the gap:
canonical taxonomy in one place, explicit writers in every skill that
advances a Task to a terminal status, and an orchestrator-side
evidence-completeness gate that HALTs before release rather than letting
the release skill be the first to detect the missing field. Full release
notes:
`docs/releases/0.18.0-evidence-writer-contract/release-notes.md`.

### Added

- `nacl-core/SKILL.md` — new § Task.verification_evidence: canonical
  taxonomy (`test-GREEN:<path>` / `test-UNVERIFIED` / `no-test` / NULL),
  format rules, writer list, reader contract. Single source of truth;
  individual skills reference this section rather than restate it.
- `skills-for-codex/references/verification-evidence.md` — Codex-pilot
  parallel reference using the closed VERIFIED / FAILED /
  PARTIALLY_VERIFIED / BLOCKED / NOT_RUN / UNVERIFIED vocabulary.
- `nacl-tl-conductor` Phase 3 — `t.verification_evidence` is now written
  in the same Cypher statement as `t.status` for PASS / UNVERIFIED /
  BLOCKED branches. The PASS branch parses the sub-skill report's
  canonical `Regression test:` line to compose `test-GREEN:<path>`.
- `nacl-tl-conductor` Phase 4 — new evidence-completeness gate. A second
  graph-truth query checks every terminal-state task in scope for
  non-empty `verification_evidence`; HALTs before Phase 5 with an
  explicit writer-contract advisory if any task is missing the field.
- `nacl-tl-conductor` Phase 6 — Development per-item table gains an
  Evidence column showing the same string the release skill will surface;
  optional `Verification gaps:` footer mirrors the release skill exactly
  when any task carries `test-UNVERIFIED` or `no-test`.
- `nacl-tl-full` Step 8 — terminal aggregator now collects regression-test
  paths from BE and FE dev sub-skill reports and writes evidence in the
  same Cypher block as `t.status`. Wave 0 TECH path Step 1.g gets the
  same treatment.
- `nacl-tl-deliver` `--skip-verify` branch — writes
  `verification_evidence = 'no-test'` to every Task in scope alongside
  the existing `verification_skip_reason`. The operator's explicit
  decision to skip verification is recorded positively, not left to the
  release skill to infer as `unknown`.
- `nacl-tl-hotfix` Step 4.3 (new) — writes
  `verification_evidence = 'test-GREEN:<path>'` to every affected Task
  node when Step 4.2 returned PASS. Collected from `/nacl-tl-fix`'s
  Step 8 triage report's "Affected UCs" list.
- `nacl-tl-regression-test` — both `REGRESSION TEST WRITTEN` (bug-fix
  mode) and `FEATURE-TEST WRITTEN` (feature-dev mode) report blocks gain
  a canonical machine-readable `Regression test: <repo-relative path>`
  line. One line per test file when multiple files were written in one
  invocation.
- `nacl-tl-dev-be`, `nacl-tl-dev-fe`, `nacl-tl-dev` — the primary report
  template's `Tests:` / `Verification:` block gains a `Regression test:`
  row that orchestrators parse verbatim.
- `graph-infra/schema/tl-schema.cypher` — `verification_evidence` is
  documented in the extended Task properties comment.

### Changed

- `nacl-tl-conductor` Phase 3 PASS branch — a PASS report without a
  parseable `Regression test:` line now HALTs the conductor instead of
  writing `done` with empty evidence. The only path to `'no-test'`
  evidence is an explicit user `--no-test` override on the conductor
  invocation.
- `nacl-tl-full` Step 8 — aggregated `done` status without a parseable
  regression-test path from either BE or FE report HALTs the wave with
  `WAVE HALTED — UNVERIFIED (UC###: aggregated PASS without parseable
  Regression test path)`. The TECH path Step 1.g gains the same HALT
  contract.
- Codex pilot mirrors — `nacl-core`, `nacl-tl-conductor`, `nacl-tl-full`,
  `nacl-tl-deliver`, `nacl-tl-hotfix`, `nacl-tl-regression-test`,
  `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe` reference the new
  evidence-taxonomy file in their rules / contract sections.

### Fixed

- "Verification gap" footer in `/nacl-tl-release` no longer triggers on
  every release for tasks that completed correctly through the conductor.
  The footer now reflects a genuine evidence gap (an explicit
  `no-test` / `test-UNVERIFIED` value), not a missing-writer bug.

### Notes

- No invocation syntax changed. No graph property was renamed or removed.
- Legacy `done` tasks that predate this release retain
  `verification_evidence = NULL` and will be surfaced once by the
  release skill's "Verification gap" footer, prompting reconciliation via
  `/nacl-tl-diagnose` or a small manual Cypher patch when the regression
  test path is known.
- `nacl-tl-fix` itself is intentionally unchanged — it produces the
  canonical `Regression test:` report line; orchestrators consume it and
  own the graph writes.

## [0.17.0] — 2026-05-21

Single-skill release. `/nacl-tl-fix` gains entity-driven graph impact
traversal, a migration-verification sub-flow, a data-flow impact survey,
and an `L3-feature` routing exit that stops the skill from acting as a
feature factory. Full release notes:
`docs/releases/0.17.0-fix-skill-impact-and-routing/release-notes.md`.

### Added

- `nacl-tl-fix` Step 1: three-stage Cypher impact traversal. Stage 1
  resolves the touched `DomainEntity` from the affected file / SQL table /
  changed column. Stage 2 enumerates every UC that reads or writes the
  entity via `CONSUMES | PRODUCES | MUTATES | REFERENCES | AFFECTS_ENTITY`
  plus 2-hop `DEPENDENCY` neighbours. Stage 3 keeps the legacy keyword UC
  search as a secondary probe. The TRIAGE table must list every UC
  returned by Stage 2; missing the entity is a hard `IMPACT_UNVERIFIED`
  flag in the Step 8 report.
- `nacl-tl-fix` Fix Levels table: `L3-spec-gap` and `L3-feature`
  classifications. `L3-spec-gap` covers a missing UC node / enum value /
  minor doc for a code path that already works; `L3-feature` covers
  requests whose resolution requires creating a new HTTP route, new DB
  column, new graph entity, new FE page/component, or new enum
  transition.
- `nacl-tl-fix` Step 3: `L3-feature` routing exit. Classification of
  `L3-feature` stops the workflow before Step 4. The skill prints a
  routing report (reason, affected entities from Stage 2, verbatim
  `/nacl-sa-feature "<description>"` command, fresh-session explanation,
  disambiguation path into `/nacl-tl-intake`) and exits without writing
  any files or graph nodes.
- `nacl-tl-fix` Step 6M: migration verification sub-flow. Pre-check the
  migrator manifest (drizzle `meta/_journal.json`, knex
  `knex_migrations`, prisma timestamped dir, custom fallback); run
  declared migrate command; post-check DB state with
  `SELECT COUNT(*) WHERE <pre-migration-condition>` (must return 0).
  Silent skips become `RUNNER_BROKEN`. Step 8 report gains a
  `Migration verification:` block.
- `nacl-tl-fix` Step 6c: brand-new-file anchor for Path A. Files not in
  the git tree before the fix force `Path A` unconditionally; the import
  grep is treated as meaningless for them. Closes the historical
  "no import found ⇒ Path B" inversion.
- `nacl-tl-fix` Step 7.5: data-flow survey replacing the two-bullet
  impact check. Five mandatory items: read paths, write paths,
  refresh / sync / cache / re-derivation, snapshot vs source-of-truth,
  adjacent UCs / shared types. Items 1–4 unanswered ⇒ status downgrades
  to `UNVERIFIED`.
- `nacl-tl-fix`: new `## Routing — When /nacl-tl-fix vs /nacl-tl-intake`
  preamble. Explains the new TRIAGE neighbour output and when to prefer
  `/nacl-tl-intake` for ambiguous requests.
- `nacl-tl-fix`: `--force-l3-spec-gap` flag — escape hatch for genuine
  Step 3 mis-classifications. Bypasses the `L3-feature` routing exit and
  treats the request as `L3-spec-gap`.

### Changed

- `nacl-tl-fix` Step 1: keyword UC-name search is no longer the primary
  graph probe. It is Stage 3, secondary to the entity-driven traversal.
- `nacl-tl-fix` Step 5: the previous "For L3 (create new docs): create
  minimal specification" subsection is renamed to "For L3-spec-gap" and
  restricted to (one enum value | one transition | one UC node for an
  existing route | one minor doc addition). A "Forbidden under
  L3-spec-gap" list escalates new UCs alongside new code, new API
  endpoints, and new entities back to `L3-feature` — Step 5 aborts and
  returns to Step 3 for reclassification.
- `nacl-tl-fix` edge case "Bug in area with no docs at all": rewritten
  to route to `/nacl-sa-feature` instead of "create MINIMAL
  specification". Inline spec-creation for new code paths is explicitly
  forbidden.

### Fixed

- `nacl-tl-fix` no longer treats `npm run migrate` exit-0 as proof that
  the migration applied. The DB post-check `SELECT` is the proof; the
  exit code is not.
- `nacl-tl-fix` no longer silently falls back to grep when the graph is
  available. `IMPACT_UNVERIFIED` is a hard flag in the Step 8 report
  whenever Stage 1 returns no entity match, so the gap is visible
  instead of hidden.

## [2.7.1] - 2026-05-16

### Fixed

- `skills-for-codex/scripts/install-user-symlinks.ps1` now falls back from
  Windows directory symlinks to directory junctions when symlink creation is not
  available.
- The Windows Codex installer now treats both correct `SymbolicLink` and
  `Junction` skill links as valid, so repeated installs do not block on
  junction-based user-level skill entries.

### Changed

- Codex skill installation docs now describe skill links instead of requiring
  symlinks only, and document the Windows junction fallback path.

## [2.7.0] — 2026-05-13

### Added

- **NaCl Analyst Tool** (`analyst-tool/`) -- local web application that wraps Excalidraw with a full board browser, sync-status sidebar, snapshot browser with diff overlay, and unified board + graph search.
- `skills-for-codex/nacl-tl-core/` as a Codex-side shared TL reference skill,
  including `references/tl-codex-contract.md` for graph, status, mutation,
  runner, TDD, gate, and Codex orchestration rules.
- Codex BA/SA/TL review handoff documents under `skills-for-codex/` for the
  completed contract-hardening passes.
- `skills-for-codex/references/ba-codex-contract.md` and
  `skills-for-codex/scripts/nacl-init-project.sh` as shared Codex support
  artifacts.
- Runtime-specific skill installation docs for Claude Code and Codex, including
  macOS, Linux, Windows WSL2, and Windows PowerShell commands.
- Native PowerShell installer for Codex skill symlinks at
  `skills-for-codex/scripts/install-user-symlinks.ps1`.
- `inline-table-v1` SA adapter: table-format requirements parser (RQ-NNN-NN rows) as fallback when no `### FR-NNN:` headings are found.
- `inline-table-v1` SA adapter: YAML frontmatter fallbacks for module ownership, form SCR-ID, and UC-ID resolution in requirements files.
- `inline-table-v1` SA adapter: Module ID derived from English «Код» column (kebab-case value) instead of transliterated Russian name; projects without the column are unaffected.
- `inline-table-v1` SA adapter: multi-column search for UC-IDs and domain-entity names in traceability-matrix rows (previously only `vals[1]` was checked).
- `inline-table-v1` SA adapter: `ROL-NN` accepted alongside `ACT-NN` as BA role identifier in traceability-matrix role section.
- `inline-table-v1` SA adapter: BRQ→requirement resolution now handles raw `RQ-NNN-NN` references in addition to canonical `REQ-*` IDs.
- `audit_sa`, `generate_sa_cypher`, `validate_sa_ir`: extended module lookup accepts English code (stored in `description`) and `MOD-` suffix as aliases for module name.

### Fixed

- Codex BA skills now require explicit graph-write confirmation, graph-ready
  fallback plans, and read-back evidence instead of generic "when available"
  persistence language.
- Codex SA orchestration and specialist skills now preserve graph labels,
  relationships, handoff edges, phase gates, and closed-vocabulary reporting
  more closely to the source methodology.
- Codex TL skills now share the hardened TL lifecycle contract: closed
  `Status:` parsing, graph-first/file-fallback rules, configured
  `scripts.test` discovery, RED-first discipline, baseline/post-change
  comparison, and separated review/sync/stub/QA/docs/ship/verify/deploy/release
  gates.
- `nacl-init` for Codex now separates project-name input from mutation approval
  and delegates scaffold writes to the deterministic init runner.
- `skills-for-codex/scripts/install-user-symlinks.sh` now reports blocked
  destination creation or symlink creation failures instead of assuming success.
- `inline-table-v1` SA adapter: skip summary rows (`Итого`, `Total`, `Всего`) and strip backtick/asterisk formatting from the «Код» column in the module table.
- `inline-table-v1` SA adapter: deduplicate `HandoffEdge` pairs `(BP-*, UC-*)` — previously the same edge could be appended multiple times.
- `validate_sa_ir` SV5: `Form.used_by_uc` check is now advisory-only (always PASS, collects info); secondary and deleted UC references are not a migration blocker.

### Changed

- Codex install documentation now expects 58 user-level skill symlinks, matching
  every `skills-for-codex/*/SKILL.md` directory.

## [0.16.0] — 2026-05-11

Codex packaging release. This release turns the Codex adaptation from a
five-skill pilot into a complete installable package: all 57 migrated NaCl
skills now exist under `skills-for-codex/`, the installer discovers every
`SKILL.md` automatically, and the public documentation reflects the current
skill count and installation model.

### Added

- 52 additional Codex skill adaptations under `skills-for-codex/`, completing
  the migrated Codex package at 57 installable `SKILL.md` files.
- `skills-for-codex/INSTALL.md` with user-level symlink installation,
  verification, and uninstall commands.
- `skills-for-codex/scripts/install-user-symlinks.sh` for safe installation
  into `$HOME/.agents/skills/`.
- Release documentation at
  `docs/releases/0.16.0-codex-skills-package/`.

### Changed

- Codex skill installation now discovers every
  `skills-for-codex/*/SKILL.md` directory instead of maintaining a fixed
  five-skill pilot list.
- Codex migration docs now mark the full migration as complete and reserve
  follow-up work for polish, validation automation, and runtime discovery
  checks.
- README, skills reference, methodology, agent, and install docs now report
  the current 57-skill set: 14 BA, 10 SA, 26 TL, 4 utilities, and 3 migration
  skills.

### Notes

- Root-level `nacl-*` Claude-oriented source skill folders remain unchanged.
- Codex skills are installed as symlinks to a git checkout, so updates arrive
  through `git pull`.

## [0.15.0] — 2026-05-07

Bundled release closing the dev `--continue` paths, the verifier and sync
baseline procedures, the review runner discovery, and the wave / intake /
deploy stamping. After 0.14.0 the five orchestration paths to `main` /
deploy / delivery / release honoured the six-status output. 0.15.0 closes
the layer in between: every implementation and quality gate now consumes or
emits the same six-status contract with exact runner discovery and explicit
baseline evidence. Dev `--continue` no longer self-grades; it delegates to
`/nacl-tl-fix` with a new `--from-review` metadata flag.

Five cross-cutting principles thread through the affected skills:
1. `Status: {value}` is the only authoritative classifier (headlines are
   advisory).
2. Declared workspace commands only — no `npm test` / `npm run build` /
   `npx tsc` fallbacks.
3. Baseline before any "pre-existing" / "regression" / "new failures"
   claim.
4. Skip ⇒ unverified, never PASS.
5. No autonomous branch switching.

### Added

- `nacl-tl-fix`: `--from-review` flag (metadata-only). When set, the Step 8
  report adds `Invocation source: review (--from-review)` under the Problem
  line, and the `.tl/changelog` entry records `- **Invocation source:**
  review`. The six-status contract, baseline procedure, and RED-first
  discipline are unchanged. The flag exists so the dev trio can prove its
  review-rework path delegated to the hardened fix contract.
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: explicit `--continue`
  delegation block. The dev skill reads `review-{be,fe}.md` (or
  `review.md` for TECH), parses Blocker / Critical / Major issues into a
  problem description, invokes `/nacl-tl-fix "<problem>" --uc UC###
  --from-review` as a sub-agent, parses the fix report's `Status:` line,
  verifies the regression-test seam (`Tests > Regression test` path +
  `Tests > RED→GREEN` evidence), appends a `## Fix Iteration N` block to
  `result-{be,fe}.md`, and gates `phases.{be,fe}.status =
  "ready_for_review"` on `Status: PASS` (or operator-gated accepted-
  `BLOCKED`). Status-aware `--continue Output Summary` in every dev skill.
- `nacl-tl-verify-code` Step 5.2: baseline-ref discovery (priority:
  `--base <ref>` flag → saved `.tl/tasks/<id>/baseline-failures.json`
  artifact → `git merge-base HEAD main`). Baseline run uses
  `git worktree add` to a temp dir; worktree removed on every exit path.
  New `UNVERIFIED (no baseline)` row in the Step 5.4 classification
  table.
- `nacl-tl-sync` Step 7.2: per-workspace baseline capture via
  `git worktree add`. New per-workspace deltas: `be_new_failures`,
  `be_pre_existing`, `fe_new_failures`, `fe_pre_existing`. New
  `UNVERIFIED (no baseline)` classification rule for workspaces without a
  resolvable baseline.
- `nacl-tl-review` Step 6a-baseline: explicit baseline-ref discovery
  (mirroring `nacl-tl-verify-code` and `nacl-tl-sync`). New
  "`APPROVED` allowed?" column in the Step 8b headline table; explicit
  `APPROVED`-promotion rule documenting that `Code judgment: APPROVED`
  may only be written when the headline is `REVIEW COMPLETE`.
- `nacl-tl-reopened` Batch mode sub-agent prompt: now includes the full
  six-status contract — Step 7.5 status-line parsing, Step 7.5.1
  regression-test-seam evidence gate (`Tests > Regression test` path +
  `Tests > RED→GREEN` evidence required for any status other than
  `NO_INFRA` / `RUNNER_BROKEN`), and per-status branching that prevents
  `/nacl-tl-review`, `/nacl-tl-stubs`, and `/nacl-tl-ship` from running
  on non-PASS outcomes.
- `nacl-tl-full` `--skip-qa`: explicit P4 semantics. Sets
  `phase_qa = 'skipped'`, `Task.verification_skip_reason =
  'full --skip-qa'`. Forces wave aggregate headline
  `FULL APPLIED — UNVERIFIED (qa skipped)`. Forbids downstream stamping;
  UCs that completed every other phase land at `verified-pending`,
  not `done`. Records `run.skip_flags = ['qa']` in `status.json`.
- `nacl-tl-intake`: `Fix Status` and `State` columns in the final
  summary table. Headline-selection rules surface non-PASS bug atoms in
  the headline (`INTAKE TRIAGE INCOMPLETE — REGRESSION`,
  `INTAKE TRIAGE HALTED — RUNNER_BROKEN`,
  `INTAKE TRIAGE APPLIED — UNVERIFIED (NO_INFRA: N atoms unfinished)`,
  etc.). Progress rows surface the verbatim downstream `Status:` value
  per atom.

### Changed

- `nacl-tl-dev-fe` Step 3.3: silence-on-regressions is no longer
  treated as no-regression. The previous "if the agent's report is
  silent on regressions, trust the agent's RED confirmation" rule is
  replaced with: silence is `UNVERIFIED`; require an explicit
  no-regression line in the sub-agent's report (e.g. `Regressions:
  none introduced (postfix ⊆ baseline)`) before advancing.
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe` Step 7 (Update
  Tracking): explicit status-gating table. `phases.{be,fe}.status =
  "ready_for_review"` only for `Status: PASS` (or operator-gated
  accepted-`BLOCKED`); every other status keeps the phase in
  `in_progress` with `failure_reason` recorded.
- `nacl-tl-reopened`: `modules.[name].test_cmd` and
  `modules.[name].build_cmd` config keys read declared workspace
  `package.json` `scripts.{test,build}` only (P2). The previous
  `fallback npm test` / `fallback npm run build` clauses are removed.
  Missing → `REOPENED HALTED — NO_INFRA (scripts.test undeclared)`.
- `nacl-tl-reopened` Step 8 re-run gate: missing `scripts.test` halts
  as `REOPENED HALTED — NO_INFRA`. The "proceed to review with a
  warning" path is removed.
- `nacl-tl-reopened` final report: `Status: DevDone ✅` is gated on
  the headline `REOPENED COMPLETE` (i.e. fix `Status: PASS` AND
  re-run suite green AND review approved). Every other outcome
  renders `REOPENED APPLIED — <STATUS>` or `REOPENED HALTED —
  <STATUS>` and leaves the YouGile column at InWork (or the matching
  halt state).
- `nacl-tl-verify-code` Step 5.2: the previous "before touching any
  files, run the exact `scripts.test` command on the current working
  tree" baseline rule is replaced with `git worktree add` against a
  resolved baseline ref. The working tree is treated exclusively as
  the postfix.
- `nacl-tl-sync` Step 7.4 classifier: the contradictory rule "Both
  suites pass AND pre-existing failures remain → `BLOCKED`" is
  removed. `BLOCKED` is now reserved for "at least one workspace has
  failures, all of which are baseline-confirmed pre-existing
  (`postfix ⊆ baseline`) AND no new failures in either workspace".
- `nacl-tl-review` Step 6a: declared `scripts.test` only — no
  `npm test` / `npx jest` / `npx vitest` fallbacks (P2). Missing →
  `REVIEW HALTED — NO_INFRA`; runner crash → `REVIEW HALTED —
  RUNNER_BROKEN`. `Code judgment: APPROVED` is forbidden under both
  halt headlines.
- `nacl-tl-full` Phase 1 Wave 0 TECH flow: reads `/nacl-tl-dev
  TECH-###`'s `Status:` line before advancing. Mirrors the BE/FE
  branching at Phase 2. The previous unconditional advancement to
  review/commit is replaced with explicit per-status branching.
- `nacl-tl-deploy` upstream gate: `verified-pending` halts by
  default as `DEPLOY HALTED — UNVERIFIED (upstream verified-pending)`;
  operator override emits `DEPLOY APPLIED — UNVERIFIED (operator
  override)` and refuses to move the source Task to `done`/`released`.
  Unknown verification state ("Not found in graph") halts
  unconditionally as `DEPLOY HALTED — UNVERIFIED (upstream status
  unknown)`. The "warn and proceed (backward-compat)" path is removed.
- `nacl-tl-intake`: progress and final-summary rows surface the
  verbatim downstream `Status:` value. Bug atoms with non-PASS
  downstream status appear as `unfinished`, not `fixed`. Final state
  movement (`Done`, `Delivered`) requires PASS-family downstream
  status.

### Removed

- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: the inline
  `--continue` "fix the issue, run tests to verify fix" loop.
  Replaced with delegation to `/nacl-tl-fix --from-review`.
- `nacl-tl-dev-fe` Step 3.3: "if the agent's report is silent on
  regressions, trust the agent's RED confirmation" — replaced with
  explicit no-regression-evidence requirement.
- `nacl-tl-reopened`: `fallback npm test` / `fallback npm run build`
  configuration clauses.
- `nacl-tl-reopened` Step 8 re-run gate: "proceed to review with a
  warning" on missing `scripts.test`.
- `nacl-tl-verify-code` Step 5.2: single-run "current working tree"
  baseline measurement.
- `nacl-tl-sync` Step 7.4: contradictory "Both suites pass AND
  pre-existing failures remain → `BLOCKED`" rule.
- `nacl-tl-review` Step 6a: `npm test (or workspace's scripts.test)`
  fallback; ability to promote to `APPROVED` under `NO_INFRA` /
  `RUNNER_BROKEN`.
- `nacl-tl-full` `--skip-qa`: `phase_qa = 'pending'` semantics.
- `nacl-tl-full` graph-write-failure handler: "continuing with
  status.json only" path.
- `nacl-tl-deploy` upstream gate: "Not found in graph | Warn and
  proceed" backward-compat path.
- `nacl-tl-intake`: progress / final-summary rows that collapsed
  every bug atom to "fixed" regardless of the downstream `Status:`
  value.

## [0.14.0] — 2026-05-07

Bundled release closing the five orchestration paths that could still move
unverified or unknown-status work toward `main`, deployment, delivery, or
release. After 0.13.0 every leaf skill produced honest six-status output;
0.14.0 makes the orchestrators that consume that output consistently honour
it.

Five cross-cutting principles thread through the affected skills:
1. `Status: {value}` is the only authoritative classifier (headlines are
   advisory).
2. Declared workspace commands only — no `npm test` / `npm run build`
   fallbacks.
3. Baseline before any "pre-existing" / "regression" claim.
4. Skip ⇒ unverified, never PASS.
5. Ship never switches branches.

### Added

- `nacl-tl-hotfix`: Step 4.0 captures a `main`-branch baseline via
  `git worktree add`; Step 4.2 computes
  `new_failures = postfix − baseline`,
  `pre_existing = postfix ∩ baseline`,
  `transitioned = baseline − postfix` and only classifies as `BLOCKED`
  (pre-existing) when set membership confirms it. The worktree is
  removed on every exit path (Step 7 RESTORE and Cleanup on Failure).
  PR body and Step 9 report gain a baseline-vs-postfix table.
- `nacl-tl-hotfix`: `modules.[name].test_filter_flag` config knob;
  Step 4.1 uses the declared filter or runs the full declared test
  command (no synthetic `--test-name-pattern`).
- `nacl-tl-deliver`: explicit `--skip-verify` semantics (P4 — skip ⇒
  unverified, never PASS). Headline forced to `DELIVER APPLIED —
  UNVERIFIED (skipped: --skip-verify)`; IntakeItem stamping refused;
  `Task.verification_skip_reason` written to graph; skip recorded in
  `delivery-status.json` and report.
- `nacl-tl-deliver`: operator health-failure override path (Step 5 →
  3a) — emits `DELIVER APPLIED — UNVERIFIED (health failed, operator
  override)`, refuses IntakeItem stamping, writes
  `Task.verification_skip_reason`.
- `nacl-tl-ship`: status-aware deploy headlines —
  `SHIP COMPLETE — DEPLOYED (direct)` (PASS),
  `SHIP APPLIED — UNVERIFIED (auto-deploy refused)` (operator-confirmed
  unverified ship), and a full `Headline selection` block enumerating
  every halt / applied / incomplete variant.
- `nacl-tl-release`: production health-failure operator override path
  (Step 3b) — emits `RELEASE INCOMPLETE — UNVERIFIED (production
  health failed, operator override)` and appends a changelog
  annotation blockquote under the version heading.
- `nacl-tl-release`: "Excluded from this release artifact (no
  IntakeItem stamped)" section in the final report listing UCs whose
  IntakeItems were excluded for non-PASS upstream status.
- `nacl-tl-conductor`: Status-line-based parser for `nacl-tl-full` and
  `nacl-tl-fix` reports (UC and BUG loops). Reports without a parseable
  `Status:` line halt with `CONDUCTOR HALTED — UNVERIFIED (downstream
  report unparseable: <id>)`.

### Changed

- `nacl-tl-hotfix`: build/test commands read declared workspace
  `scripts.{build,test}` only — no `npm run build` / `npm test`
  fallbacks (P2). Missing → `HOTFIX HALTED — NO_INFRA`.
- `nacl-tl-hotfix`: Step 6 PR + auto-merge gate. PASS → `gh pr merge
  --auto` enabled; non-PASS operator override → auto-merge skipped,
  PR annotated `HOTFIX APPLIED — UNVERIFIED`, operator runs the merge
  manually.
- `nacl-tl-conductor`: TECH path commit gate (Wave 0 sub-loop) reads
  the dev report's `Status:` line. Review approval no longer upgrades
  unverified dev work — `Status: PASS` is required to commit; non-PASS
  branches the same way the UC loop does.
- `nacl-tl-conductor`: UC and BUG loops parse `Status: {value}`
  (P1) — headlines are advisory only. Status-line and headline
  contradictions are surfaced in Phase 6.
- `nacl-tl-deliver`: build/test commands read declared workspace
  `scripts.{build,test}` only (P2). Missing → `DELIVER HALTED —
  NO_INFRA`.
- `nacl-tl-deliver`: failed health check (Step 5) halts by default
  as `DELIVER HALTED — UNVERIFIED (health failed)`. The previous
  "report as unhealthy but don't fail delivery" behaviour is removed.
- `nacl-tl-ship`: unknown upstream status (no `status.json` AND no
  Task node) halts as `SHIP HALTED — UNVERIFIED (upstream status
  unknown)`. The "warn and proceed" path is removed.
- `nacl-tl-ship`: operator-confirmed unverified ship (UNVERIFIED or
  BLOCKED, explicit "yes" not auto-confirmed by `--yes`) sets headline
  `SHIP APPLIED — UNVERIFIED`; auto-deploy via `--deploy` is refused
  under non-PASS upstream — operator runs `/nacl-tl-deploy` separately.
- `nacl-tl-ship`: documentation reaffirms "ship never switches
  branches autonomously" (P5) explicitly under the Step 1.0 status
  table.
- `nacl-tl-release`: UC status gate in Step 2 runs in every mode —
  `--skip-merge` and `git.strategy == "direct"` no longer skip Steps
  1–3. The skip flag changes which artifacts are produced, not whether
  the gate runs. In skip-merge mode the gate runs over UCs derived
  from commits-since-last-tag.
- `nacl-tl-release`: Step 3b production health failure halts by
  default as `RELEASE HALTED — UNVERIFIED (production health failed)`;
  the tag is NOT pushed. Operator override permitted (see Added).
- `nacl-tl-release`: Step 7 IntakeItem stamping is strictly gated on
  PASS. UNVERIFIED, BLOCKED, REGRESSION UCs are excluded from the
  release artifact — NOT stamped with a release version, NOT stamped
  with a "release note instead". The previous "stamp with a note"
  path is removed.

### Removed

- `nacl-tl-hotfix`: `npm run build` and `npm test` fallback rows in
  Configuration Resolution.
- `nacl-tl-hotfix`: synthetic `[test_cmd] --test-name-pattern "[test
  name]"` runner-flag heuristic in Step 4 regression-test execution.
- `nacl-tl-hotfix`: "If the failure appears unrelated... Warn but allow
  user to proceed" pre-existing-failure escape hatch.
- `nacl-tl-conductor`: headline-based parsing of `nacl-tl-full` and
  `nacl-tl-fix` reports. Headline-to-status mapping table replaced
  with `Status:` line parser.
- `nacl-tl-deliver`: `npm run build` and `npm test` fallback rows.
- `nacl-tl-deliver`: "report as unhealthy (but don't fail delivery)"
  health-check tolerance.
- `nacl-tl-ship`: "Not found (no status.json) | Warn and proceed
  (backward-compat)" row from the Step 1.0 prior-status table.
- `nacl-tl-ship`: `SHIPPED + DEPLOYED (direct)` headline (replaced
  with status-aware variants).
- `nacl-tl-release`: "If `--skip-merge` OR `git.strategy == "direct"`:
  Skip Steps 1-3 entirely → jump to Step 4" path. The merge action is
  skipped; the UC status gate is not.
- `nacl-tl-release`: "Warn but do NOT block release" health-check
  tolerance.
- `nacl-tl-release`: "For IntakeItems associated with UNVERIFIED UCs,
  stamp with a note instead" Cypher block.

## [0.13.1] — 2026-05-07

Patch release. Closes the eight low- and medium-severity findings from the
post-0.13.0 audit. No new contracts, no new flags, no parser changes — only
stops a handful of skills from reporting partial, skipped, or inferred work
as if it were complete, and removes invented `npm`/`tsc` fallbacks that
bypassed declared workspace scripts.

### Changed

**Reporting hygiene:**
- `nacl-tl-docs`: Steps 9 / 10 / 11 reordered so verification runs before
  "Mark Task as Done". Link checker now scans every modified markdown file
  (collected via `git diff --name-only`) and resolves links source-file-
  relative, not repo-root-relative. Code-syntax check uses the workspace's
  declared `scripts.typecheck` (or closest declared equivalent) instead of
  invented `npx tsc`. `DONE (with acknowledged gaps)` is reserved for
  coverage gaps only — broken links and code-syntax errors emit
  `DOCS INCOMPLETE` and the task is not marked done.
- `nacl-tl-qa`: Output Summary first line is now status-aware
  (`QA COMPLETE` / `QA APPLIED — UNVERIFIED` / `QA HALTED — NO_INFRA` /
  `QA INCOMPLETE — REGRESSION`); the legacy `E2E QA Testing Complete`
  happy-path header is removed.
- `nacl-tl-plan`: planning status contract added — `PLAN COMPLETE` /
  `PLAN APPLIED — PARTIAL (incomplete SA inputs)` /
  `PLAN HALTED — NO_SA_DATA`. The "create task files with available
  information" path is now explicit PARTIAL with missing SA inputs listed
  in the report and recorded under `partial_inputs` in `status.json`.
- `nacl-tl-status`: health indicators surface `verified-pending`,
  `NO_INFRA`, `RUNNER_BROKEN`, `REGRESSION` on dedicated rows; new
  mandatory "Per-Status Counts" section renders one row per six-status
  value, including zero counts.
- `nacl-tl-next`: Priority 0 (`/nacl-tl-deliver`) recommendation now
  requires every relevant Task to be `done` AND PASS-family.
  `verified-pending`, `blocked`, `UNVERIFIED`, `NO_INFRA`, `RUNNER_BROKEN`,
  and `REGRESSION` produce a prominent `[!! UNVERIFIED DELIVERY — NOT
  RECOMMENDED]` warning block instead of a normal recommendation.
- `nacl-tl-stubs`: `phases.stubs` in `status.json` aligns one-to-one with
  the headline vocabulary. `done` only when `STUBS COMPLETE` (triple
  condition); `unverified` for warnings or no-test-files-scanned;
  `regression` for empty-test-files exceeding 50%; `blocked` for
  critical/orphaned/runner-broken. Mapping table in Step 8 documents every
  headline → `phases.stubs` value → six-status equivalent.

**Declared-command discipline (P2):**
- `nacl-tl-diagnose`: Agent 3 (Code Health) reads
  `package.json.scripts.{build,test,typecheck}` (or closest declared
  equivalents) and refuses to fall back to `npm run build`, `npm test`,
  `npx tsc --noEmit`, or `npm audit`. Missing declared command emits
  `<component>: NO_INFRA (scripts.<name> undeclared)` for that
  sub-project; runner crash before any task runs emits `RUNNER_BROKEN`.
- `nacl-tl-reconcile`: Phase 4.4 build/test validation reads declared
  scripts only. Missing declared command records `NO_INFRA` for that
  component in the Phase 5 `validation-result` column. `--force` scope
  is now strictly limited to per-task confirmation prompts (user gate
  + Phase 3 per-discrepancy prompts); the unverified-upstream
  acknowledgment gate remains separate and unconditional.

### Removed

- Legacy `E2E QA Testing Complete` happy-path header in `nacl-tl-qa`.
- Hardcoded `npm run build` / `npm test` / `npx tsc --noEmit` / `npm audit`
  fallbacks in `nacl-tl-diagnose` Agent 3.
- Hardcoded `npm run build` / `npm test` in `nacl-tl-reconcile` Phase 4.4.
- `phases.stubs` binary collapse (`"blocked" if critical > 0, "done"
  otherwise`) in `nacl-tl-stubs` Step 8.
- Single happy-path `Development Plan Created` header in `nacl-tl-plan`.
- Generic `[OK]` / `[BLOCKED]` collapse for `verified-pending` /
  `NO_INFRA` / `RUNNER_BROKEN` / `REGRESSION` in `nacl-tl-status` health
  indicators.

## [0.13.0] — 2026-05-07

Single bundled release: honest reporting threaded through the remaining 22
skills in one narrative. After 0.10.0 (bug-fix), 0.11.0 (verification), and
0.12.0 (dev + orchestrators), the verification family, fix-derivative skills,
operational gates, reporting-hygiene skills, and reliability layer all still
had local PASS loopholes. 0.13.0 closes them.

Four discipline patterns are propagated across the catalogue:
1. Test-author isolation as an absolute principle (now applies to feature-dev,
   not just bug-fix).
2. Baseline-vs-postfix discipline gating every PASS.
3. `Status:` line as the authoritative classifier; headlines are decoration.
4. Neo4j graph as primary source of truth for operational gates.

### Added

**Test-author isolation seam:**
- `nacl-tl-regression-test`: new `feature-dev` mode (alongside existing `bug-fix`).
  Reads `test-spec.md` / `test-spec-fe.md` / `acceptance.md`; writes a test that
  FAILS because the feature surface does not exist; emits `FEATURE-TEST WRITTEN`
  / `FEATURE-TEST FAILED TO RED` / `FEATURE-TEST HALTED — NO_INFRA` /
  `FEATURE-TEST INVALID — NOT RED`.
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: delegate test authorship
  to `nacl-tl-regression-test mode=feature-dev` — zero direct test-file
  `Write` calls in TDD paths.

**Verification family:**
- `nacl-tl-verify-code`: baseline-and-postfix runs; `new_failures` /
  `transitioned` set computation; `FAIL` added to status vocabulary;
  `tests_collected > 0` precondition for any PASS.
- `nacl-tl-qa`: Step 0 testable-criteria gate; HTTP-200 assertion on
  prerequisite check; `stat` validation after every screenshot.
- `nacl-tl-stubs`: sanity-seed against known stub marker; triple-condition
  gate on `STUBS COMPLETE`; `STUBS APPLIED — REGRESSION` headline for empty
  test files exceeding 50%.
- `nacl-tl-verify`: integrity gate against verify-code result fields;
  `VERIFY COMPLETE (code-only)` vs `VERIFY COMPLETE (E2E-verified)` headlines.

**Fix-derivative skills:**
- `nacl-tl-hotfix`: Step 3.5 regression-test seam audit; Scenarios 1/2
  RED-on-main precondition; PR template fields for regression-test path and
  RED→GREEN evidence.
- `nacl-tl-reopened`: Step 7.5 `Status:` line parser; Step 7.5.1 seam audit;
  Step 8 re-run gate before review/stubs.

**Operational gates:**
- `nacl-tl-deploy`: shape-validated health probe driven by
  `deploy.{env}.health_contract` in `config.yaml`; poll-and-timeout instead
  of fixed sleep; `## Contract` section; per-task status table.
- `nacl-tl-reconcile`: automated freshness skip via `git log`; mandatory
  validation path (≥10 docs gap-check fallback); per-task status table.
- `nacl-tl-intake`: `## Contract` section; per-atom user gate; YouGile API
  retry with explicit failure path.

**Reporting hygiene:**
- `nacl-tl-sync`: production-path mock-import detection (BLOCKER);
  `grep -F` for endpoint paths; FE-test mock detection.
- `nacl-tl-docs`: executable Step 10 (link check + `tsc --noEmit` + Python
  `py_compile` + implementation-coverage audit).
- `nacl-tl-review`: ticket-ID regex on stub justifications; tri-state
  checklist (PASS / PARTIAL / FAIL); combined status line.
- `nacl-tl-diagnose`: aggregation step for parallel sub-agents;
  `not_assessable` tags replace 0.5 fills; root-cause hypotheses require
  evidence; pre-finalize section checklist.

**Reliability:**
- `nacl-tl-conductor`: Cypher sentinel before Phase 4→5 advancement.
- `nacl-tl-full`: dual-write fence on Neo4j failure; Outage Recovery section.
- `nacl-tl-deliver`: graph-primary read at pre-verify gate; symmetric FAIL
  exclusion.
- `nacl-tl-release`: graph-only enforcement (no JSON fallback for status
  gate); per-UC `UC status` and `Evidence level` columns; changelog freshness
  cross-check.
- `nacl-tl-ship`: documentation note for conductor-driven multi-UC branches
  (no logic change — branch-switching remains forbidden).

### Changed

- `nacl-tl-verify-code` result schema: adds `baseline_failures`,
  `postfix_failures`, `new_failures`, `transitioned` fields. Existing
  consumers reading only `status` continue to work.
- Vacuous PASS scenarios (no testable criteria, no `it()` calls, all-mock FE
  tests) now produce explicit halt or UNVERIFIED statuses where 0.12.0 would
  have returned PASS.
- `nacl-tl-hotfix` `--yes` documentation: scope is "non-safety prompts only"
  — does NOT bypass the pre-merge non-PASS gate at Step 6.
- `nacl-tl-reopened` classification: `Status: {value}` is the authoritative
  source; the report headline is decoration.
- `nacl-tl-release` pre-merge gate: graph-only; missing Task nodes HALT
  rather than fall back to `.tl/status.json`.

### Removed

- Legacy first-match-wins headline regex in `nacl-tl-reopened` Step 7.5.
- 232/440 contradiction in `nacl-tl-stubs` between empty-test-file rule and
  headline-vocabulary table.
- Per-status escape hatches (BLOCKED/UNVERIFIED/NO_INFRA/RUNNER_BROKEN ship
  paths) at `nacl-tl-hotfix` lines 199–217 — consolidated into the single
  Step 6 mandatory gate.
- Untranslated placeholder text in `nacl-tl-deploy` SSH-diagnostics block.


- Sidebar with board tree, global search bar, and batch Regenerate / Sync actions.
- Canvas zone: full `@excalidraw/excalidraw` component with diff overlay for comparing current scene against snapshots.
- Status bar per board: `lastGeneratedAt`, `lastSyncedAt`, Regenerate / Sync / Analyze buttons.
- Run panel (bottom-right) streaming live pinch events: enqueued, started, blocked (with reason + countdown), completed, failed.
- Skill execution via `itsalt-pinch` -- programmatic Node.js API with WebSocket event streaming; hard caps (≥15 s spawn delay, ≥120 s wave cooldown, max 5 parallel) are enforced by pinch and surfaced to the user in the run panel.
- Snapshot browser: save, list, compare, and restore board snapshots; restore auto-saves a safety snapshot before overwriting.
- `<board>.meta.json` sidecar convention for per-board sync metadata (`lastGeneratedAt`, `lastGeneratedBy`, `lastSyncedAt`, `lastSyncStatus`, `lastSyncRunId`, `contentHashAtLastSync`); documented in `nacl-core/SKILL.md`.
- Fastify backend (`127.0.0.1:3583`) with REST routes for boards, skills, snapshots, search, and run history.
- Unified search: board element text / `customData.nodeId` / `customData.sourceDoc` + Neo4j graph nodes (name, title, label, description, id, uc_id, bp_id); degrades gracefully to board-only when Neo4j is unreachable.
- Batch operations: one-click Regenerate or Sync for all eligible boards.

### Changed

- `graph-infra/docker-compose.yml` no longer includes the `excalidraw` or `excalidraw-room` services; the Analyst Tool replaces them entirely.
- Board diagram generation and graph sync now go through the Analyst Tool's skill runner (pinch-mediated) rather than being triggered manually from the command line.

### Removed

- `excalidraw` Docker service (bare Excalidraw at `localhost:3580`) -- replaced by Analyst Tool at `localhost:3582`.
- `excalidraw-room` Docker service (live-collab container) -- removed as out of scope for a single-analyst workflow; can be reintroduced separately if needed.

## [0.12.0] — 2026-05-07

Two-part release. Part 1 hardened three dev skills with enforced TDD discipline.
Part 2 hardened seven orchestrator skills to consume and propagate the resulting
honest status across the full pipeline. The v0.12.0 tag is applied after both parts ship.

**Part 1 — TDD Discipline at the Dev Layer:**
`nacl-tl-dev`, `nacl-tl-dev-be`, and `nacl-tl-dev-fe` all claimed RED-first TDD but
had no enforcement — no baseline capture, no VERIFY RED step confirming new tests
appeared in the failure set, and no delta comparison at GREEN. A developer could report
"all tests pass" against a pre-existing clean suite without ever writing a test that
exercised the new code.

**Part 2 — Orchestrator Status Propagation:**
Seven orchestrator skills (`nacl-tl-conductor`, `nacl-tl-full`, `nacl-tl-ship`,
`nacl-tl-deliver`, `nacl-tl-release`, `nacl-tl-deploy`, `nacl-tl-reconcile`) were
collapsing sub-skill status into binary pass/fail. With Part 1 producing honest signal,
Part 2 makes orchestrators act on it: gate graph writes, halt on REGRESSION, require
user confirmation for UNVERIFIED, and surface per-task status in all reports.

### Added

**Part 1 — Dev skills:**
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Step N.0 DISCOVER RUNNER — reads `scripts.test` from workspace `package.json`; halts with `NO_INFRA` if absent (never invents a fallback runner).
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Step N.1 CAPTURE BASELINE — runs the test suite once before writing any test; stores failing-test set to a temp file as the reference for all subsequent comparisons.
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Step N.3 VERIFY RED — parses runner output after tests are written; confirms (a) new tests appear in the failure set, (b) no previously-passing test has flipped to fail. Halts if either condition fails.
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Step N.5 VERIFY GREEN + COMPARE — computes delta against baseline; determines status (`PASS` / `UNVERIFIED` / `BLOCKED` / `RUNNER_BROKEN` / `REGRESSION`) before commit.
- `nacl-tl-dev` (Workflow B — infra): Steps B.0–B.3 verification-command discipline: DISCOVER VERIFICATION COMMAND → CAPTURE BASELINE STATE → APPLY CHANGE → RE-RUN VERIFICATION COMMAND. Parallel to the TDD path for Docker/CI/CD tasks.
- All three dev skills: `## Contract` section documenting inputs, outputs, downstream consumers, and the contract-change audit discipline introduced in 0.10.1.

**Part 2 — Orchestrator skills:**
- New graph property value `t.status = 'verified-pending'` for Task nodes where dev returned UNVERIFIED; `t.status = 'blocked'` for BLOCKED with user override.
- `nacl-tl-ship`: Step 1.0 pre-flight upstream status check — reads `.tl/status.json` BEFORE running local tests; UNVERIFIED/BLOCKED/REGRESSION halt before commit.
- `nacl-tl-deliver`: Step 4.0 pre-verify dev status gate — checks each UC's dev status before invoking `/nacl-tl-verify`; UNVERIFIED UCs require user gate.
- `nacl-tl-release`: Step 2 pre-merge UC status gate — looks up underlying UC statuses before presenting merge plan; UNVERIFIED requires per-PR confirmation (not bypassed by `--yes`).
- `nacl-tl-deploy`: Step 1.0 pre-monitor gate — confirms commit SHA came from PASS-status tasks before starting CI monitoring.
- `nacl-tl-reconcile`: Phase 1 pre-flight unverified fix scan — mandatory scan of recent fixes; UNVERIFIED fixes require explicit acknowledgment "documenting unverified behavior is intentional"; Health Score adjusted -5 per UNVERIFIED task.
- All seven orchestrator skills: `## Contract` section with aggregation rules and contract-change discipline.

### Changed

**Part 1 — Dev skills:**
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Output summary block replaced — single "Ready for Review" header replaced with status-aware headline: `DEV COMPLETE` / `DEV APPLIED — UNVERIFIED` / `DEV APPLIED — BLOCKED` / `DEV APPLIED — NO_INFRA` / `DEV APPLIED — RUNNER_BROKEN` / `DEV INCOMPLETE — REGRESSION` (and `DEV-BE *` / `DEV-FE *` variants).
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Output template gains baseline diff section (failures pre vs post the change) and test-runner output snippet.
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Anti-patterns tables gain "no baseline capture" and "no postfix comparison" rows citing the new sub-steps.
- `nacl-tl-dev`, `nacl-tl-dev-be`, `nacl-tl-dev-fe`: Development checklists updated with per-sub-step checkboxes (N.0 through N.5).
- `nacl-tl-dev` Workflow A: A1/A2/A3 renamed to A.0–A.6 with new enforcement steps inserted. Existing RED/GREEN/REFACTOR content preserved as A.2/A.4/A.6.
- `nacl-tl-dev-be` Step 3 (RED Phase): restructured into sub-steps 3.0–3.3; Step 4 (GREEN Phase) gains Step 4.2 VERIFY GREEN + COMPARE.
- `nacl-tl-dev-fe` Step 3 (RED Phase): restructured into sub-steps 3.0–3.3 (RTL test categories CT/HT/FT/IT/AT/EC preserved as Step 3.2 content); Step 4 (GREEN Phase) gains Step 4.2 VERIFY GREEN + COMPARE.
- changelog.md append templates in all three skills: "Status: Ready for Review" replaced with status headline placeholder.

**Part 2 — Orchestrator skills:**
- `nacl-tl-conductor`: Phase 3 UC loop reads nacl-tl-full headline; graph write gated on PASS; failure matrix extended with UNVERIFIED/BLOCKED/REGRESSION rows; Phase 6 report gains per-task status column.
- `nacl-tl-conductor`: Bug fix branch reads nacl-tl-fix `Status:` field; `t.status = 'done'` written only on PASS.
- `nacl-tl-full`: STEP 1 BE dev / STEP 3 FE dev read sub-skill headline; `phase = 'approved'` written only on PASS (UNVERIFIED keeps phase at 'ready_for_review'); STEP 8 aggregates all phase statuses before writing overall task status.
- `nacl-tl-full`: WAVE_RESULT gains per-UC status, aggregated counts, and headline selection logic.
- `nacl-tl-ship`: PR body includes `**Verification status:**` field; `--deploy` cannot bypass upstream UNVERIFIED/BLOCKED status.
- `nacl-tl-deliver`: Step 6 graph write gated on aggregated PASS; partially-verified batches only stamp PASS-UC IntakeItems; final report gains per-UC dev status column.
- `nacl-tl-release`: Merge plan shows UC status column; Step 7 graph stamp excludes UNVERIFIED UCs from standard stamp.
- `nacl-tl-deploy`: Health failure in Step 3 halts pipeline (no longer report-and-continue); Step 4 success path only reachable with 200 OK health.
- `nacl-tl-reconcile`: Phase 5 report records UNVERIFIED acknowledgments; headline selection documents RECONCILE APPLIED — UNVERIFIED path.

## [0.11.0] — 2026-05-06

Five verification and quality-gate skills updated to apply the same honesty standard introduced by `nacl-tl-fix` in 0.10.0: all five were returning PASS based on static analysis or file scanning alone, with no test-runner discovery and no coverage check. A workspace with 44 hollow test files received the same output as one with a complete, green test suite.

### Added

- `nacl-tl-verify-code`: Step 5 "Run test suite" — discovers `scripts.test`, runs it, checks whether any test imports the changed file. Static analysis alone now produces `UNVERIFIED`, not `PASS`.
- `nacl-tl-stubs`: Step 2b "Scan test files" — counts `it()`/`test()` calls per test file; zero → `STUB-EMPTY-TEST-FILE` (WARNING). Detects the "44-stub scenario" (hollow describe blocks).
- `nacl-tl-stubs`: `STUB-EMPTY-DESCRIBE` check — flags describe blocks within non-empty test files that contain no test cases.
- `nacl-tl-sync`: Step 7 "Run BE and FE test suites" — runs both workspace runners after static checks; checks endpoint path coverage by grepping test files.
- `nacl-tl-review`: Step 6b "Test Author Independence Check" — `git log` author overlap check; MAJOR flag when tests and production code share the same primary author (>50% overlap).
- All five skills: `## Contract` section documenting inputs, outputs, downstream consumers, and the contract-change audit discipline introduced in 0.10.1.

### Changed

- `nacl-tl-verify-code`: result vocabulary expanded from `PASS | PASS_NEEDS_E2E | FAIL` to eight statuses: `PASS | PASS_NEEDS_E2E | UNVERIFIED | NO_INFRA | RUNNER_BROKEN | BLOCKED | REGRESSION | FAIL`.
- `nacl-tl-stubs`: headline status vocabulary added: `STUBS COMPLETE / STUBS APPLIED — UNVERIFIED / STUBS RUNNER_BROKEN / STUBS APPLIED — REGRESSION`. Binary "0 stubs = PASS" replaced.
- `nacl-tl-stubs`: WARNING stub justification (count > 3) now requires a TASK ticket or backlog item ID reference; free-text alone rejected.
- `nacl-tl-verify`: adopted six-status headline vocabulary (`VERIFY COMPLETE` / `VERIFY APPLIED — *` / `VERIFY INCOMPLETE — REGRESSION`). PASS report body now distinguishes code-only vs E2E-verified. YouGile-unavailable case now prints explicit fallback text instead of silently skipping.
- `nacl-tl-sync`: verdict logic now requires both BE and FE suites to pass AND endpoint paths to be covered before `SYNC COMPLETE`. Headline vocabulary expanded to six statuses.
- `nacl-tl-review`: headline vocabulary expanded to six statuses; APPROVED / CHANGES REQUESTED retained as verdict refinement within headline. Rejection path now distinguishes implementation-wrong from tests-tuned-to-bug.

## [0.10.1] — 2026-05-06

Downstream skills `nacl-tl-reopened` and `nacl-tl-hotfix` are updated to honor the six-status output contract introduced by `nacl-tl-fix` in 0.10.0. Both skills were previously unaware of the new status vocabulary and could auto-ship or merge to main an UNVERIFIED / NO_INFRA / RUNNER_BROKEN / REGRESSION fix without halting. Both skills also gain a `## Contract` section that documents inputs, outputs, downstream consumers, and a standing discipline: when a skill's output contract changes, its consumers must be audited in the same release.

### Fixed

- `nacl-tl-reopened`: Step 2 marker scan now recognizes all six 0.10.0 status-aware headers (`FIX COMPLETE`, `FIX APPLIED — UNVERIFIED`, `FIX INCOMPLETE`, etc.); old markers retained for backward-compat.
- `nacl-tl-reopened`: new Step 7.5 "Parse fix status" branches on PASS / BLOCKED / UNVERIFIED / NO_INFRA / RUNNER_BROKEN / REGRESSION. Non-PASS statuses post advisory and halt rather than silently advancing to review + ship.
- `nacl-tl-reopened`: Step 9 auto-ship gated on Step 7.5 status == PASS. BLOCKED/UNVERIFIED/NO_INFRA/RUNNER_BROKEN/REGRESSION never auto-ship.
- `nacl-tl-hotfix`: Step 3 Scenario 3 captures `/nacl-tl-fix` `Status:` field explicitly; any non-PASS status triggers halt-and-confirm (default: no) before proceeding.
- `nacl-tl-hotfix`: Step 4 VALIDATE distinguishes `NO_INFRA` / `RUNNER_BROKEN` from code-level test failures and from missing feature-branch dependencies.
- `nacl-tl-hotfix`: Step 6 pre-merge gate added: if fix status is not PASS, an additional confirmation is required before PR creation (`"Shipping a non-PASS fix to main is high-risk. Confirm? [yes/no]"`).

### Changed

- `nacl-tl-reopened/SKILL.md` + `nacl-tl-hotfix/SKILL.md`: added `## Contract` section after frontmatter documenting inputs consumed, outputs produced, downstream consumers, and the contract-change audit discipline.
- `nacl-tl-reopened`: YouGile rework report template gains `📊 Статус фикса: {STATUS}` field with a one-line rationale line from `/nacl-tl-fix` Step 8.
- `nacl-tl-hotfix`: PR body template includes `**Fix status:**` and, for non-PASS cases, notes that the fix was shipped with explicit user override.

## [0.10.0] — 2026-05-06

Honest bug-fix skill: `nacl-tl-fix` is rewritten to enforce TDD ordering (regression test before the fix, RED-first), capture a failing-test baseline before any change, and report status-aware results (`PASS` / `BLOCKED` / `UNVERIFIED` / `NO_INFRA` / `RUNNER_BROKEN` / `REGRESSION`) instead of always claiming `FIX COMPLETE`. New skill `nacl-tl-regression-test` is the independent test author that the fix skill delegates to. Bundled: `nacl-sa-validate` schema-drift hardening (queued from `_drafts/sa-validate-schema-drift.md`); plus a three-layer fix (parser canonicalization, writer schema correctness, validator coverage L3.5/L3.6) that closes a silent activity-diagram swimlane degradation where graphs passed validation as healthy while the renderer fell back to single-lane mode.

### Added

- **New skill `nacl-tl-regression-test`** — single-purpose skill that writes one regression test against currently-broken code; the test must be RED. Touches only test files, never production code. Refuses on `NO_INFRA`. Invoked by `nacl-tl-fix` Step 6d as a separate sub-agent (`developer` subagent_type) so the fix author cannot grade its own test coverage. Also callable directly.
- `nacl-tl-fix` Step 6 sub-stepped 6a→6h (TDD ordering): capture baseline → write regression test against broken code → verify RED → apply fix → re-run suite → verify GREEN AND no new failures vs baseline.
- `nacl-tl-fix` Step 7 — workspace `scripts.test` discovery (no fallback runner), runner sanity check for `SUITE_EMPTY`, 7-rule status table.
- `nacl-tl-fix` Step 8 — status-aware report headers (`FIX COMPLETE` / `FIX APPLIED — UNVERIFIED` / `FIX INCOMPLETE`) with per-status Next-step recommendations; explicit `Status:` line in the changelog template.
- `nacl-sa-validate` **L3.5 (CRITICAL)** — flags UseCases whose ActivitySteps have empty / NULL `actor`. The renderer cannot lay out swimlanes for these UCs and falls back to single-lane mode with a warning banner; previously this surfaced only visually.
- `nacl-sa-validate` **L3.6 (WARNING)** — flags ActivitySteps whose `actor` is non-canonical (anything outside `User` / `System`). Catches authoring drift where steps land with values like `admin`, lowercase `system`, `authenticated`.
- `nacl-ba-validate` — cross-reference note pointing users at `nacl-sa-validate` L3.5/L3.6 for SA-layer step-level structural checks. Prevents the false-confidence trap of running BA validation alone and assuming SA is also covered.

### Changed

- `nacl-tl-fix/SKILL.md` — Step 6, Step 7, Step 8 rewritten as described above. The "Tests are treated as code (L1)" line clarified: classification level is independent of test-writing — a regression test for the bug is mandatory for L1+ regardless of L0/L1/L2/L3.
- `nacl-tl-fix` `--auto-ship` flag now only fires on `PASS`; `BLOCKED`/`UNVERIFIED`/`NO_INFRA`/`RUNNER_BROKEN`/`REGRESSION` stop and let the user decide.
- `nacl-tl-core/references/fix-classification-rules.md` — L1 / L2 / L3 actions reordered to TDD (regression test first against broken code, then fix). New "What is NOT L0" callout: a workspace having no test runner is `NO_INFRA`, not L0; a broken runner is `RUNNER_BROKEN`, not L0. The fix's L0/L1/L2/L3 classification is independent of test-runner state.
- `.claude/agents/developer.md` — routes `nacl-tl-regression-test`.
- `docs/skills-reference.md` — added `nacl-tl-regression-test` row in Fix & Recovery; updated `nacl-tl-fix` row description; skill count 55 → 56.
- `docs/skills-reference.ru.md` — same updates in Russian; skill count 51 → 52.
- `README.md` + `README.ru.md` — skill count bumped.
- `nacl-migrate-core/nacl_migrate_core/adapters/inline_table_v1_sa.py` — per-step actor extraction. The adapter now reads the main-flow table's `Компонент` / `Исполнитель` / `Actor` / `Актор` column (case-insensitive header match) and applies substring canonicalization to cell values: `пользовател` / `клиент` / `user` / `client` → `User`; `систем` / `сервер` / `system` / `server` → `System`. UC-level actor fallback uses the same substring canonicalization, so strings like `Система (триггер: ...)` and `ACT-01 Пользователь (Посетитель)` resolve to canonical values. Round-1 `User:` / `System:` step-prefix detection (matching `frontmatter-v1` convention) retained as a higher-precedence fallback. Previously the actor column was discarded outright, leaving ActivitySteps with empty `actor` and the renderer falling back to single-lane mode.
- `nacl-sa-uc/SKILL.md` — MERGE template now writes `as.actor = $actor` instead of legacy `as.step_type = $stepType`. The graph schema and the renderer both use `actor`; the skill template was the only writer still emitting the legacy property name. Parameter name, comment, and schema cheatsheet entries updated to match.
- `analyst-tool/server/src/render/excalidraw/activity.ts` — warning text aligned with schema. Banner renamed from `actor_type не задан` to `actor не задан` (lines 312, 375); inline comments at lines 260 and 364 follow. The graph-schema property has always been `actor`; the user-facing warning was the last legacy `actor_type` reference.

### Fixed

- `nacl-sa-validate`: detect schema drift in pre-flight (Step 0a) via `db.labels()` / `db.relationshipTypes()`. When the graph uses non-canonical labels (`:SAModule`, `:SAEntity`, `:SARequirement`, `:SAActor`, `:SAComponent`) or non-canonical handoff edge `TRACES_TO`, the skill now HALTs with an explicit drift report instead of producing false-positive CRITICAL findings. Previously such a graph yielded 7 bogus CRITICAL + 5 bogus WARNING entries because the L2-L7 / XL6-XL9 queries silently matched zero rows.
- `nacl-sa-validate`: XL6.1 / XL6.4 now accept both Russian (`'Автоматизируется'`) and English (`'Automated'`) stereotype values; XL6.4 coverage summary additionally counts steps that have `AUTOMATES_AS` edge regardless of stereotype text.
- `nacl-sa-validate`: L1.4 enum-empty/duplicate check now coalesces `EnumValue.value`, `.code`, `.label` to tolerate naming drift; new informational L1.5 surfaces which property convention is in use.
- `nacl-sa-validate`: pre-flight node-count report now has two sections (canonical + non-canonical), making schema drift visible immediately.

### Documentation

- `nacl-sa-validate/SKILL.md`: added "Schema Reference" section listing canonical writers and the non-canonical aliases that trigger HALT.
- `nacl-sa-validate/SKILL.md`: added "Migration Cypher Appendix" with idempotent label/edge rename blocks (`SAModule->Module`, `SAEntity->DomainEntity`, etc., and `TRACES_TO` split into the four canonical handoff edges).
- `nacl-tl-fix/SKILL.md`: References section now points to `/nacl-tl-regression-test` as the canonical source for Step 6d.
- `nacl-tl-regression-test/SKILL.md`: new file (~150 lines) — workflow, hard constraints, failure-mode reports.
- `docs/releases/0.10.0-honest-bug-fix-skill/`: full release notes + Telegram drafts (en + ru).

## [0.6.0] — 2026-04-19

### Added
- Graph handover scripts (`graph-infra/scripts/handover-{export,import}.sh` + `_lib.sh`) for inter-machine transfer of a project's Neo4j graph. Uses APOC cypher export + gzip + age symmetric encryption; verified via manifest round-trip.
- `graph-infra/handover/` directory for committed encrypted snapshots, with `.gitattributes` binary marker and cleanup policy in local `README.md`.

### Fixed
- Cross-project container isolation: every `graph-infra/docker-compose.yml` now inherits a unique Compose project name via `name:` + `COMPOSE_PROJECT_NAME` (`nacl-tl-core/templates/graph-docker-compose.yml:1`). Previously all `graph-infra/` folders across the workspace resolved to the same project name, which allowed `docker compose up -d --remove-orphans` in one project to silently cull containers and data volumes of other projects. `nacl-init/SKILL.md` step 2c.4 now emits `COMPOSE_PROJECT_NAME=<slug>-graph` in every new project's `.env`/`.env.example`. Regression test confirms the class of incident is closed.

### Infrastructure
- Existing NaCl-using projects can be migrated to the templated form: named volumes, unique project labels, anonymous SHA-hashed volumes cleaned up. Projects on anonymous volumes should be dumped before the structural change (see `docs/HANDOVER.md`) as a one-time durability hedge.

### Documentation
- `docs/HANDOVER.md` + `docs/HANDOVER.ru.md` — runbook for exporting and importing a graph between machines.

## [0.5.0] — 2026-04-13

### Added
- Migration system for transitioning projects to the graph-based skill architecture (`nacl-migrate/`, `nacl-migrate-ba/`, `nacl-migrate-sa/`, `nacl-migrate-core/`)

### Fixed
- Post-migration retrospective gate: mandatory 3-sub-agent audit + user approval required before proceeding to next project after canary run

## [0.4.0] — 2026-04-12

### Added
- Agent architecture with explicit model and effort routing (`cd2e14d`)
- Central skill modifiers reference and conventions documentation (`778dbba`)

## [0.3.0] — 2026-04-11

### Added
- `nacl-tl-hotfix` skill for strategist-tier hotfix workflow (`872efcf`)
- Full release pipeline in `nacl-tl-release`: merge PRs, deploy verify, and tag (`e91ec37`)
- BA/SA methodology documentation in English and Russian (`59741d3`)

### Fixed
- `nacl-tl-ship` hardened against autonomous switching to base branch (`872efcf`, `ddaa97c`)

## [0.2.0] — 2026-04-10

### Added
- GitHub Actions CI pipeline and issue/PR templates (`2622bb6`)
- Platform compatibility notes for Desktop app and IDE extensions (`11759bf`)

### Changed
- All skills renamed with `nacl-` prefix and unified separator convention (`c1ea979`, `1050922`)

### Fixed
- Cleaned up remaining old naming references after prefix rename (`7295492`)

## [0.1.0] — 2026-04-09

### Added
- Initial project structure (`1985270`)
- Graph BA skills and infrastructure (`472e390`)
- Graph SA skills (`930949e`)
- Graph TL skills and rendering engine (`76aaead`)
- TL development skills and core code-generation templates (`2039ae0`)
- CLI tools: `docmost-sync` and `yougile-setup` (`bfbc82f`)
- `nacl-project-init` skill for bootstrapping new projects (`05279ff`)
- README and project documentation (`2622bb6`)

[Unreleased]: https://github.com/itsalt/NaCl/compare/v2.7.0...HEAD
[2.7.0]: https://github.com/itsalt/NaCl/compare/v2.6.0...v2.7.0
[0.16.0]: https://github.com/itsalt/NaCl/compare/v0.15.0...v0.16.0
[0.10.0]: https://github.com/itsalt/NaCl/compare/v0.9.0...v0.10.0
[0.5.0]: https://github.com/itsalt/NaCl/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/itsalt/NaCl/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/itsalt/NaCl/compare/v0.2.0...v0.3.0
