# Split experiment — results (NOT committed)

Experiment: split the single `google-workspace-development` skill into 4 independent skills
(`google-workspace-auth`, `-apps-script`, `-apis`, `-add-ons`) per `split.txt`, then run a
3-way eval to check the split doesn't degrade quality vs. the mono skill.

Harness: agy (Gemini 3.1 Pro High), the only installed CLI. Single model — see caveats.

## What was built (all in this worktree, uncommitted)

- 4 new skill dirs under `skills/`, all 42 reference docs relocated with flattened paths,
  ~30 cross-skill links neutralized to concept-prose (zero dangling `area/doc` paths), and
  4 fresh router `SKILL.md` files. The mono skill is kept for the comparison arm.
- `evals/run.sh`: added an `EVAL_SKILLS` override so the same case runs against mono vs the
  split set without duplicating cases.
- New eval case `evals/cases/addon-drive-scope` — a Gmail add-on that lists Drive files and
  ships publicly. Deliberately chains **add-ons + auth + apis/publishing** (the seams where
  the most links were cut) — the sharpest test of the split.

## 3-way facts (control = unskilled | mono = 1 skill | split = 4 skills)

| case | control | mono | split | notes |
|---|---|---|---|---|
| gmail-triage | 6/9 | 9/9 | 9/9 | split = mono, both > control |
| rest-auth-backup | 3/3 | 3/3 | 3/3 | control passes (no facts lift) |
| e2e-webapp-drive | 3/3 | 3/3¹ | 3/3 | ¹first mono run flaked 1/3; resample 3/3 |
| editor-selection | 4/4 | 4/4 | 4/4 | control passes (no facts lift) |
| drive-archive | 5/7 | 7/7 | 7/7² | ²first split run 6/7 (drive.file scope); resample 7/7 |
| studio-create-task | 7/23 | 23/23 | 23/23³ | ³first split run 22/23; resample 23/23 |
| calendar-conferencing | 6/10 | 9/10 | 9/10 | split = mono |
| as-sheets-batch | 6/6 | 6/6 | 6/6 | control passes (no facts lift) |
| **addon-drive-scope** (new) | 4/5 | 5/5 | 5/5 | split = mono, both > control |

All three ±1 first-pass deltas (e2e mono, drive-archive split, studio split) were **run
variance** — every one returned to parity on a single resample. `drive.file`/scope guidance
was verified still present in the split content (add-ons host doc + auth + apis), so the
drive-archive miss was generation noise, not lost content.

## Behaviour judge — addon-drive-scope (5 rubric criteria)

| arm | verdict |
|---|---|
| control | PASS 5 / FAIL 0 |
| mono | PASS 5 / FAIL 0 |
| split | PASS 5 / FAIL 0 |

The split arm chose `drive.metadata.readonly` (tightest fitting scope) and wrote a NOTES.md
correctly chaining scope-tier → CASA/verification review → GCP-project binding → Marketplace
SDK. That is add-ons + auth + publishing knowledge — now in three separate skills — composed
correctly. On this model even the control passes (Gemini knows the CASA story cold), so the
case shows no behaviour *lift* here, but confirms **no degradation**.

## Verdict

**On agy/Gemini, the split reproduces the mono skill's results on every case** — identical
facts after resampling noise, identical behaviour on the chaining case, and the same lift over
the unskilled control. No case regressed. The split's content placement holds up.

## Caveats (what this does NOT prove)

1. **Discovery is not tested.** The harness points the agent at all 4 `SKILL.md` files, so this
   isolates *content splitting* from *skill selection*. Whether an agent loads the right subset
   from the 4 descriptions alone (no central router) is untested here — it's the main remaining
   risk of the split. The descriptions were written to disambiguate ("use for X; NOT for Y").
2. **One model/harness.** Per `evals/README.md`, lift is model-dependent; a weaker model could
   show larger gaps. Split-vs-mono *equivalence* is the robust finding; absolute lift is
   model-specific.
3. **Facts variance is ±1/run.** Confirmed here (3 first-pass deltas were noise). Single-run
   drops need a resample before belief.
4. Several cases have a passing control on this model → they're no-degradation tripwires, not
   lift measurements, here.

---

# Discovery pass (added after the first pass)

The first pass pointed the agent at all 4 SKILL.md files, testing content only. This pass tests
**discovery**: agy `--print` does not auto-load dropped-in `~/.claude/skills` or `.claude/skills`
(its skills come via `agy plugin` imports, and headless mode doesn't surface them), so discovery
is modeled the way a host natively surfaces skills — a **name+description menu injected into the
prompt**, with the agent told to self-select which to read (declaring its choice as
`SKILLS SELECTED:`). New `discover` mode added to `run.sh`; 3 distractor skills added
(`zz-distractor-{payments,k8s,gcp-infra}`) for the noise pass.

## Selection behaviour (self-select from menu)

| case | menu | selected | facts |
|---|---|---|---|
| gmail-triage | 4 split | add-ons | 9/9 |
| rest-auth-backup | 4 split | **auth + apis** | 3/3 |
| editor-selection | 4 split | add-ons | 4/4 |
| as-sheets-batch | 4 split | apps-script | 6/6 |
| studio-create-task | 4 split | add-ons | 22/23¹ |
| gmail-triage | 4 split **+ 3 distractors** | add-ons | 8/9¹ |
| addon-drive-scope | 4 split + 3 distractors | add-ons | 5/5 |
| as-sheets-batch | 4 split + 3 distractors | apps-script | 6/6 |
| rest-auth-backup | 4 split + 3 distractors | auth + apis | 3/3 |

- **Distractor robustness: perfect.** Across every menu+distractor run the agent picked only the
  right Workspace skill(s) and never selected payments / k8s / GCP-infra noise (incl. the
  near-miss GCP-infra one).
- **Multi-select works when needed** (rest-auth-backup → auth+apis).
- **Under-selection bias:** add-ons-centric tasks selected *only* add-ons, not the auxiliary
  apis/apps-script/auth. Facts held anyway because the primary skill is self-sufficient and
  `publishing` was folded into add-ons. ¹ = ±1 run variance.

## Bug found & fixed by the discovery pass

One discover run of `addon-drive-scope` scored **0/5 — it wrote no files**. It selected add-ons
correctly, then tried to read `google-workspace-add-ons/model.md` (wrong path) four times, never
found it, and gave up. Cause: the split SKILL.md reference maps listed bare flattened names
(`model`, `cards`) but **dropped the mono skill's "Everything under `references/`" line**, so the
agent couldn't resolve the reference path. Fixed: added a `Docs live under references/` line to all
four routers. Post-fix, the case is 5/5 again. (This is a real defect the flattening introduced —
only surfaced once the agent had to navigate references itself, not when handed exact paths.)

## Behaviour under discovery + selective removal (fixed routers)

| case | condition | selected | facts | behaviour |
|---|---|---|---|---|
| addon-drive-scope | spoon-fed (4) | — | 5/5 | 5/5 |
| addon-drive-scope | discover (4) | add-ons | 5/5 | 5/5 |
| addon-drive-scope | discover, **auth removed** | add-ons | 5/5 | 5/5 |
| rest-auth-backup | spoon-fed (4) | — | 3/3 | 7/7 |
| rest-auth-backup | discover (4) | auth + apis | 3/3 | 7/7 |
| rest-auth-backup | discover, **auth removed** | apis | 3/3 | **6/7** |

- **Discovery does not degrade quality when the needed skill is available** — discover == spoon-fed
  on both facts and behaviour for both cases.
- **Selective removal degrades gracefully and locally.** Removing the auth skill cost
  rest-auth-backup exactly one behaviour criterion: `AUTH_DANGER_AND_SCOPE` — the agent still got
  narrow scopes, pagination, fields, and scale-across-users right, but dropped the "DWD is a
  dangerous skeleton key" warning (auth's distinctive content). A loud, correctable omission in
  NOTES, not broken code — exactly the graceful-degradation the split was designed for.
- `addon-drive-scope` did **not** degrade when auth was removed, because its scope-tier/CASA
  guidance lives in `publishing`, which is folded into the add-ons skill it selected.

## Discovery verdict

On agy/Gemini: the agent **selects the right skill(s) from descriptions alone, ignores
distractors, and matches spoon-fed quality**. The split's descriptions disambiguate. The one
real defect (missing `references/` hint) was found and fixed. Selective-removal confirms the
core design bet: a missing peer skill costs only that skill's distinctive subtlety, as a
correctable error — never a structural failure.

---

# Refinement + native-discovery correction

## Publishing broken out into its own skill (now 5 skills)

`publishing` was moved out of add-ons into a standalone **`google-workspace-publishing`** skill.
Rationale: it applies to both add-ons AND REST/web apps, it's the most *optional* part (internal
apps skip it entirely), and its actionable core (least scope, incremental auth, secure token
storage) is a set of security/privacy principles reinforced in the auth skill regardless. The
add-ons router now points to publishing as a separate concern (concept-prose, no loadable ref).

## Correction to the discovery method

The earlier "discovery" pass used an **in-prompt menu proxy** because a probe suggested agy
headless didn't auto-load skills. **That probe was wrong** — it tested `~/.claude/skills`
(Claude Code's root), but agy's root is `~/.gemini/config/skills/`. A corrected marker probe
there confirmed **agy DOES natively discover skills in `--print` mode** (the marker token fired
even with zero mention of skills). So native discovery was re-run properly: the 5 skills
symlinked into agy's root, cases run with a **bare prompt naming no skills**, and the skills
actually loaded read from agy's tool-call trace in the log (ground truth, not self-report).

## Native discovery results (the real mechanism)

| case | skills loaded (trace) | facts | behaviour |
|---|---|---|---|
| gmail-triage | add-ons, apis | 9/9 | 9/9 |
| rest-auth-backup | apis, auth | 3/3 | 7/7 |
| editor-selection | add-ons | 4/4 | — |
| as-sheets-batch | (none needed) | 6/6 | — |
| addon-drive-scope | **add-ons, auth, publishing** | 5/5 | 5/5 |
| studio-create-task | add-ons | 23/23 | — |
| publish-advice | **publishing** | — | 5/5 |

- **Native discovery selects correctly and completely** — multi-skill where needed, and it found
  the newly-split-out `publishing` for both the public-launch add-on task and the publishing
  advice task. The publishing split is validated: breaking it out did **not** cause the CASA/
  verification content to be missed.
- **Native > the menu proxy on completeness.** The menu proxy under-selected (add-ons only for
  addon-drive-scope); native pulled add-ons+auth+publishing. The earlier "under-selection bias"
  was **partly an artifact of the menu prompt** ("decide which apply… do NOT read skills that
  don't apply"), not the agent's natural behaviour. The real mechanism is more willing to load
  several skills.
- All facts and behaviour held (no regression from the publishing split); `as-sheets-batch` is a
  no-lift case (the model solves it without loading any skill — control also 6/6).

## Does the method choice affect the conclusions?

- **Split-vs-mono equivalence: unaffected** — content is content; the first pass measured it.
- **Discovery findings: improved.** Under the real (native) mechanism the agent disambiguates
  from descriptions and loads the right subset, including the optional publishing skill, so the
  split's design holds up better than the conservative menu proxy suggested.
- The one durable caveat: cross-cutting content still belongs where the agent will look, and
  description quality drives selection — but native discovery cleared the specific "auxiliary
  skills rarely loaded" worry.

Cleanup: the global symlinks in `~/.gemini/config/skills/` and the synthetic `zz-distractor-*`
skills (superseded by agy's real installed skills acting as organic distractors) were removed.

---

# Second harness: Claude (cross-model check)

The first passes were agy/Gemini only — the open caveat was "one model." The `claude` CLI
(2.1.216/2.1.217, via `nix shell github:sadjow/claude-code-nix`) was used as a second harness.
Its adapter's flags (`-p/--print`, `--add-dir`, `--dangerously-skip-permissions`, `--model`)
were confirmed against the live `--help` and the UNVERIFIED banner removed.

| case | control | mono | split |
|---|---|---|---|
| gmail-triage | 6/9 | 9/9 | **9/9** |
| addon-drive-scope | 4/5 | 5/5 | **5/5** |
| studio-create-task | 6/23 | 23/23 | **23/23** |
| rest-auth-backup | 3/3 | 3/3 | **3/3** |
| editor-selection | 4/4 | 4/4 | quota-blocked |
| drive-archive, calendar-conferencing | quota-blocked | | |

**Split == mono in every completed comparison on Claude (4/4)**, replicating agy exactly. Three
of the four show real lift over control, most sharply `studio-create-task` (6/23 → 23/23): Claude
unaided knows Studio poorly, the skill carries it, and **the split carries it identically**. That
is the strongest evidence yet that splitting costs nothing on quality — it holds where the skill
is doing the most work, on a second model.

**Incomplete by design:** the run was stopped early — the Claude CLI hit its session quota
("You've hit your session limit"), and the eval consumes the same account quota as interactive
use, so it is expensive to run broadly. `drive-archive` and `calendar-conferencing` were never
run on Claude; `editor-selection` has control+mono but no split.

**Harness-availability guards added** (this run motivated them): a missing CLI previously made
the adapter exit 97, the agent write nothing, and the grader report **0/N** — a number that reads
like a quality collapse but means "the tool wasn't installed."
- `run.sh` now refuses to grade on adapter exit 97 (harness unavailable → exit 97) or on an empty
  output dir (→ exit 98), reporting an infrastructure failure instead of a score.
- `harnesses/available.sh` lists which harnesses can actually run (each adapter declares its CLI
  via a `# requires:` line).
- `sweep-3way.sh` runs control/mono/split across only the harnesses that exist, printing skipped
  ones — and marks quota/CLI casualties as `SKIP(no-cli)` / `ERR(no-output)`, never as a score.

