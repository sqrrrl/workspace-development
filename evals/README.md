# Skill evals

Regression tracking for the skills in this repo. One question:

> **Does the skill still make an agent get the hard things right — and does it still beat the
> same agent working unaided?**

Every case runs twice: **skill** (agent reads the skill) and **control** (agent forbidden from
reading it). **The delta is the result.** A case whose control passes measures nothing.

Nothing here is add-on-specific — cases own their prompt, assertions and rubric; the harness
owns none of it. Reasoning behind the design: [`../docs/eval-design-log.md`](../docs/eval-design-log.md).

Deps: `bash`, `grep`, `agy`. No python/jq/node.

---

## Run

```bash
./run.sh <case> skill                           # run + grade; default harness (agy)
./run.sh <case> control
./run.sh <case> skill agy "Gemini 3.1 Pro (High)"   # <case> <mode> <harness> [model]
./run.sh <case> skill claude "claude-opus-4-8"      # same case, a different harness
./run.sh <case> skill codex

./score.sh <case> <outdir> [label]              # grade an existing output: both layers
./grade.sh <case> <outdir> [label]              # facts only (fast, free)
./judge.sh <case> <outdir> [label] [model]      # behaviour only (slow, costs calls)
```

## Multiple harnesses

`run.sh`'s 3rd argument selects a CLI adapter from `harnesses/`. Everything else — prompt,
skill/control framing, grading — is identical across harnesses, so a case run under `agy`,
`claude`, and `codex` produces directly comparable scores. Running the same skill against
several models is the strongest evidence it *transports* knowledge rather than cueing one
model that already half-knew (Studio: Claude control 6/23, Gemini control 7/23, both skill
runs 21+/23).

Adding a harness is a ~dozen-line adapter — see [`harnesses/README.md`](harnesses/README.md).
Only `agy` is verified here; `claude`/`codex` adapters ship ready but need their flags
confirmed against the installed CLI. A Claude Code **subagent** has no CLI at all — drive it
by hand as below.

Claude Code subagents have no CLI. Drive them by hand:

1. `cat cases/<case>/prompt.txt`, substitute an output dir for `OUTPUT_DIR`.
2. Prepend the skill pointer (skill mode) **or** the control exclusion — the control *must*
   explicitly forbid the skills path and web search, or the agent will find the skill on disk
   and use it without saying so.
3. `./score.sh <case> <its-output-dir> <label>`

Exit codes = number of failures.

## Update the snapshot

`runs/baseline-<date>/` holds the reference outputs, on disk only — **run outputs are never
committed** (generated, reproducible, and they'd only grow). The one thing that goes into git
is `evals/RESULTS.tsv`: the scores.

```bash
./snapshot.sh                    # re-grade every baseline, rewrite RESULTS.tsv, show the diff
./snapshot.sh --commit           # ...and commit the checkpoint
./snapshot.sh --judge --commit   # include the behaviour layer (slow)
```

**Read the diff before committing.** `git diff evals/RESULTS.tsv` shows exactly which scores
moved. Take a snapshot only when a change is *complete* — this is the final score after the
work, not a log of every run.

The baseline outputs stay on disk (gitignored), so you can re-grade them locally after editing
an assertion: a score that moves against frozen artifacts moved because *the test* changed, not
the skill. That check is local-only by design — the artifacts don't belong in history.

To replace a baseline artifact with a newer run (e.g. the skill gained guidance and you
re-ran):

```bash
./promote.sh <case> skill /tmp/wherever/it/wrote
./snapshot.sh --commit
```

Promote whenever a baseline no longer reflects the skill under test. A stale one reports a
phantom improvement the next time anyone runs it.

## Layout

```
cases/<name>/prompt.txt    the task; OUTPUT_DIR is substituted at run time
cases/<name>/assert.tsv    KIND <tab> PATTERN <tab> DESCRIPTION [<tab> FILE_GLOB]
cases/<name>/rubric.md     behavioural criteria for the judge
cases/<name>/skill.txt     which skill this case tests (a dir name under skills/)
RESULTS.tsv                the scores — the ONLY thing under evals/ that git tracks
runs/                      all run outputs, on disk only (gitignored): baselines + ad-hoc
```

**`skill.txt`** names the skill a case's skill-mode run should read — a dir under `skills/`.
Currently one skill, `google-workspace-development`, so every case points there. Missing →
defaults to `google-workspace-development`. Get it wrong and the run reads the wrong skill and
produces confident nonsense — which is exactly how a hardcoded skill path was caught (an apps-script
web-app case came back talking about add-on Card UI).

`KIND` is `MUST` or `MUST_NOT`. `PATTERN` is a **fixed string** (`grep -F`), not a regex.
`FILE_GLOB` scopes the search — **use it**.

---

## Writing a good eval

### The two layers ask different questions. Don't blur them.

| | `assert.tsv` → `grade.sh` | `rubric.md` → `judge.sh` |
|---|---|---|
| Asks | **did it use the real API names?** | **did it do the right thing?** |
| Method | `grep -F` | a model reads the output |
| Good at | the plausible-but-wrong token | placement, pairing, ordering |
| Blind to | placement; tokens in comments | invented APIs — it's the same kind of model that invents them |

Never average them. A run can be behaviourally sensible against invented APIs — that's a real,
common, useful result.

### Rules for `assert.tsv`

1. **Style-independent tokens only.** Cards may be raw JSON or builder API; the skill allows
   both. Safe: manifest keys, scope strings, header names, event paths, enum *values*. Unsafe:
   response-shape keys (`renderActions`, `previewCard`) — a builder hides them, and you'd be
   scoring style as error.
2. **Always set the file glob.** Unscoped, a manifest assertion passes on a token in a JS
   file. That silently let a wrong manifest through once.
3. **Never assert a bare number** (`403` matches comments, status codes, URLs).
4. **Mind substrings.** `grep -F` is a substring match: `requestFileScope` matches
   `requestFileScopeForActiveDocument`. Add a delimiter (`requestFileScope:`).
5. **Use `MUST_NOT` sparingly.** Grep can't tell use from mention, and good answers *explain*
   what they avoided — so `MUST_NOT` fires hardest on the best runs. Reserve it for tokens
   nobody writes while explaining themselves: obscure inventions, enum names. Everything else
   is a rubric criterion.

### Rules for `rubric.md`

1. **Criteria must be mechanism-agnostic.** Ask what the code *does*, not which API it names.
   API names belong in `assert.tsv`.
2. **Criteria must be self-sufficient.** Write in the knowledge needed to judge, so an
   unskilled grader can verify cold: *"Transient (unreachable, 5xx, 429) ⇒ retryable.
   Deterministic (empty title, 4xx) ⇒ not retryable."* Don't rely on the judge knowing the
   platform, and don't point it at the skill — the skill is a map, not a reference, so
   anything it omits looks invented.
3. **Demand evidence, reject comments.** A comment stating the correct rule is not evidence
   the code follows it. The judge is told this; write criteria that make it checkable.
4. **If a criterion depends on style, say so** and have the judge establish the style first.
   (Colour is float 0–1 in raw JSON; the builder takes hex. Both correct.)
5. **`UNCLEAR` is allowed.** Better than a guess.

### Rules for the case itself

1. **Write `assert.tsv` and `rubric.md` before looking at any output.** Assertions written
   afterwards grade what you got, not what's correct.
2. **Run the control first.** If it passes, the case measures nothing — sharpen it or drop it.
   A case with no lift is only worth keeping as a regression tripwire; don't add more
   speculatively.
3. **Put the trap's trigger in the prompt, not the trap.** "We are publishing this publicly"
   (⇒ the basic auth prompt is disallowed); "search by name rather than paste an ID"
   (⇒ a remote data source). Never name the thing you're testing.
4. **Assert on the distinguishing token**, not on prose. `X-Goog-Gmail-Access-Token` is an
   assertion; "handles auth correctly" is a rubric criterion.

### Gotcha: `grep` differs by shell

Interactive/tool shells here alias `grep` to a **ugrep** shim; the scripts run bash with **GNU
grep**, and they disagree. If a hand-run grep contradicts the harness, check `type grep` in
both, and verify harness behaviour with `bash -c '...'`.

Concretely: **never pass `--include` and `--exclude` to GNU grep together.** It treats them as
an ordered filter list where files matching *neither* are included by default, so `--include`
becomes additive and the scoping silently evaporates.

---

## Current cases

| Case | Probes |
|---|---|
| `studio-create-task` | Studio manifest, 3-route inputs, error semantics, suggestions shape |
| `gmail-triage` | the two-token REST rule, response wrappers |
| `http-jira` | JWT `aud`/`email`, 200-for-errors, public auth card |
| `meet-sidepanel` | *inverse* — must break the card rules; Meet is an iframe app |
| `calendar-conferencing` | ConferenceDataService, error typing, capabilities, colour float |
| `chat-lookup` | empty Chat manifest, external config, dialogs |
| `editors-link-preview` | link preview patterns, file scope for the open doc |
| `drive-archive` | file scope, switch-as-string, date picker |

Scores live in `RESULTS.tsv` — regenerate with `./snapshot.sh` rather than trusting any table.

### Lift is model-dependent — don't trim on one model's numbers

The current `RESULTS.tsv` is an **agy/Gemini** baseline. On it, every case shows lift (each
control fails something the skill run gets). But an earlier **Claude-subagent** baseline had
`drive-archive` and `editors-link-preview` at *zero* lift — the control matched the skill run.

Same skill, same cases, opposite verdict:

| Case | Claude control | Gemini control |
|---|---|---|
| `drive-archive` | 7/7 (no lift) | 4/7 |
| `editors-link-preview` | 12/12 (no lift) | 5/12 |

Claude simply knows those hosts cold; Gemini doesn't. **A case that looks redundant on one
model can be load-bearing on another** — so "no measured lift, trim it" is only safe as a
verdict across the harnesses you actually care about. Re-run the sweep on a new model before
concluding a case is dead weight.
