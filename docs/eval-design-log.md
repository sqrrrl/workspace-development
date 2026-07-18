# Eval design log

Why the eval harness is shaped the way it is. Mostly a record of things we got wrong, kept
because the reasoning is the expensive part and the conclusions look arbitrary without it.

`evals/README.md` is the prescriptive version — read that to use the thing. This is the
argument behind it.

Started 2026-07-16 while building `skills/workspace-add-ons/`.

---

## Why two layers, reported separately

**Facts** (`grade.sh` + `assert.tsv`, grep) and **behaviour** (`judge.sh` + `rubric.md`, a
model). Never averaged.

The split earns its keep because the two failure modes are genuinely different, and the
combined number hides the finding:

| Control | facts | behaviour | shape of failure |
|---|---|---|---|
| studio | 6/23 | 6/11 | wholesale — doesn't know the platform exists |
| http | 2/6 | 7/10 | competent service, security facts wrong |
| gmail | 8/10 | 7/8 | competent add-on, **one fatal fact** |
| meet | 9/12 | **8/8** | **behaviourally perfect, names wrong** |

Meet is the clincher: the model knows how to build a Meet add-on — SDK session, side panel
client, live results over SSE — it just doesn't know the field is `sidePanelUrl` and not
`sidePanelUri`. Its lift is *purely lexical*. One blended score erases that completely, and
"what kind of wrong is it" is the actionable part.

## Lexical grading works because add-on errors are lexical

Most real failures are a **plausible-but-wrong token**: `addOns.studio` vs `addOns.flows`,
`RELOAD_ADD_ON` vs `RELOAD`, `selectActions` vs `actions`, `sidePanelUri` vs `sidePanelUrl`.
Cheap greps catch a startling share of them, deterministically, forever. That's why the dumb
layer stays.

## The judge cannot see an invented API — and that's where skills have lift

**The most expensive lesson here.** The first judge design deliberately withheld the skill so
it would grade *correctness, not conformance*. Result: it scored a completely broken Studio
control **7/10 PASS**, crediting `supportsVariables`, `suggestionsFunction` and `event.inputs`
as correct — because they were used *consistently*. Grep scored the same run 5/23.

**The dumb layer beat the smart one, on the case with the most lift.** An LLM judge is the
same kind of model that invents those APIs; it is blind in exactly the places a skill is
valuable. So don't ask it API questions. Facts go in `assert.tsv`; rubric criteria are
**mechanism-agnostic** ("is retryability on the *transient* path?" — answerable regardless of
which API expresses it).

Corollary, learned later: that 7/10 wasn't really a judge *failure*. It was answering a
different question correctly — the control **was** behaviourally sound and factually wrong.
Two axes. We conflated them and blamed the tool.

## "Knowledgeable grader" vs "skill-blind grader" is a false dichotomy

We built one, then argued across to the other, before the user pointed out they aren't
opposites: **access to the skill is one delivery mechanism for knowledge; writing it into the
rubric is another.**

Prefer the rubric. The skill is a **map, not a reference** — deliberately incomplete — so
using it as an answer key produces false "invented!" verdicts for anything off-map. It flagged
the real `elementUiAutocomplete.invokedFunction` as fabricated purely because the skill
doesn't mention it. A criterion carries exactly the knowledge it needs and no more:

> *"Transient (unreachable, 5xx, 429) ⇒ retryable. Deterministic (empty title, 4xx) ⇒ not
> retryable."*

An unskilled grader checks that cold. `judge.sh` still honours an optional `REFERENCE` env
var, but nothing should depend on it.

## Never "not in my list ⇒ wrong"

The fix above overcorrected: an authoritative "real API surface" list plus *"anything not in
this list is invented and FAILS"* manufactured false failures the moment the list was
incomplete (which is always). Scope invention rules to **contradictions of named mechanisms**,
not omissions. `UNCLEAR` is the honest out.

## The manifest linter we built and deleted

Wrote a `lint-manifest.js` that walked `appsscript.json` against a denylist of observed
inventions. It worked. We deleted it anyway:

- It was **add-on-specific** — hardcoded `addOns.studio`, `workflowElements`,
  `supportsVariables`. Useless for the Apps Script or REST API skills coming later, and this
  harness has to outlive add-ons.
- It did **exactly what we'd refused to let the judge do** — encode platform knowledge — just
  in a third place, after the skill and the rubrics.
- User: *"we don't have to go nuts here. Good enough and simple is better than better and
  complex."* We can't catch every hallucination; there are boundless wrong answers. Enumerate
  what matters, check behaviour, accept the rest.

## `MUST_NOT` is weaker than it looks

Grep cannot tell **use** from **mention**, and a good answer *explains what it avoided*:

```
main.py:325   "basicAuthorizationPrompt is only permitted for internal add-ons."   ← correct!
```

That's the best run in the suite failing `MUST_NOT basicAuthorizationPrompt` for documenting
the trap the skill taught it. **The better the skill works, the more `MUST_NOT`
false-positives it generates.** Reserve it for tokens nobody writes while explaining
themselves (obscure inventions, enum names). `NOTES.md` is excluded from grading for the same
reason — grade the artifact, not the essay about it — but that doesn't save you from comments
in real code.

## Facts assertions must be style-independent

Cards can be raw JSON **or** builder API, and the skill treats that as taste, not law. So
`MUST renderActions` was failing the gmail control — which had correctly used
`newActionResponseBuilder()`, where no literal `renderActions` appears. **Style scored as
error, inflating measured lift**, which is the one number the suite exists to produce.

Safe: manifest keys, scope strings, header names, event paths, enum *values*.
Not safe: response-shape keys; colour encoding (raw JSON wants float 0–1, the builder takes
hex).

Where a criterion genuinely depends on style, have the judge establish the style first — see
`calendar-conferencing`'s `COLOUR_IS_CORRECT_FOR_THE_STYLE`.

## The `#5203fc` colour case is style-conditional, which is the interesting part

Skill run: `{red: 0.3216, green: 0.0118, blue: 0.9882}` with the conversion in a comment.
Control: `setBackgroundColor('#5203fc')`. **Both correct.** The trap only exists in raw
JSON — which the skill itself causes by recommending raw JSON. So the guidance is net-neutral
against a builder user, and only unavoidable on HTTP, where builders don't exist.

## Scope assertions to a file — and the grep trap under it

An unscoped assertion passes when the right token appears in the *wrong file*. A Meet control
declaring `sidePanelUri` (wrong) scored 11/11 because the string `sidePanelUrl` sat in an
unrelated `.html`. Hence the 4th glob column.

The fix then silently didn't work: **GNU grep treats `--include`/`--exclude` as an ordered
filter list where a file matching *neither* is included by default** — so combining them makes
`--include` additive rather than restrictive. Never pass both.

It hid because **`grep` is a different program depending on the shell**: interactive/tool
shells here alias it to a `ugrep` shim (which does the intuitive thing); scripts run bash with
GNU grep. Every manual verification "confirmed" behaviour the harness didn't have. Check
harness behaviour with `bash -c '...'`.

## Controls auto-discover skills

The first control run read the skill straight off disk because its cwd was the repo, and said
so in its report. Controls must **explicitly forbid** the skills path and web search. Also
worth knowing for adoption: a skill sitting in a repo gets used without being invoked.

## Baselines must reflect the current skill

Two skill-run baselines predated guidance they were failing (`formInputs`, `email_verified`),
so the suite would have reported a phantom improvement the first time anyone re-ran them.
Re-ran both; Studio went 20/21 → 21/21. Hence `promote.sh`, and hence committing artifacts —
re-grading the *old* outputs is how you tell "the skill changed" from "the test changed".

## Lift is concentrated, not uniform

| decisive | lexical only | behaviour only | none |
|---|---|---|---|
| studio, gmail, http | meet | calendar | drive, editors |

Lift tracks **obscurity and name-collision**, not danger — *for a given model*. On Claude,
Drive and Editors are well-trodden and the control gets them right unaided. **But that's a
property of the model, not the skill:** a full agy/Gemini sweep (2026-07-17) showed clear lift
on both (`editors` control 5/12, `drive` 4/7) where Claude had zero. Gemini doesn't know those
hosts. So "no measured lift → trim it" is a *per-model* verdict — the case I nearly cut for
Claude is load-bearing for Gemini. Never trim on a single harness. Keep zero-lift cases as
tripwires; just don't add *more* speculatively.

**And "no lift" can be a facts-layer illusion.** When the behaviour layer was finally run for
every case (2026-07-17), cases that were flat on *facts* showed large behavioural lift:
`editors` facts 12/12 both, behaviour **skill 8/8 vs control 2/8**; `drive` identical facts,
behaviour **7/7 vs 5/7**. The lift was real all along — it lived in placement / restriction-
awareness / correct-mechanism, exactly what grep can't see. **I called "trim it" on drive and
editors twice (once per-model, once facts-only) and was wrong both times.** The lesson is the
same two-axes point that started the design: a single signal — one model, or one layer —
undersells the skill. Run the behaviour layer before concluding a case is dead weight.

The user's sharpening, which drove the SKILL.md confusables table: it isn't only that docs are
thin. *"There are some legitimately confusing ideas, a few instances of similar but slightly
inconsistent naming, etc. Easy to make mistakes."* Disambiguation helps **even where the docs
are complete and correct** — you can read the reference perfectly and still pick the wrong one
of two real names.

## Composition works — the backup case (2026-07-18)

The harness gained multi-skill cases (`skill.txt`, one skill per line; several = the agent gets
all of them). `rest-auth-backup` gives the agent **both** `rest-apis` and `auth` and asks for a
domain Drive-backup service — the exact scenario where the two skills intersect (DWD auth ×
per-user-rate scaling).

Result: **skill 7/7, control 4/7 (behaviour).** The control isn't clueless — unaided Gemini got
DWD (the model) *and* pagination right. It failed precisely the two docs-don't-say-it insights
the skills carry:
- **the DWD danger framing** (auth's contribution) — recommended DWD as if routine.
- **the scaling reality** (rest's contribution) — and committed the *verbatim* trap the skill
  warns against: "request a project quota increase," which does nothing for the per-user limit.

`BOTH_SKILLS_EVIDENT`: skill PASS, control FAIL. So the skills genuinely *combined* in one
answer, and the lift is exactly the two conceptual reframes — not the mechanics the model
already knows. Same pattern across the solo cases: `rest-list-all` no lift (Gemini paginates +
uses v3 correctly unaided); `auth-model-choice` moderate (control misses the DWD danger only).

**The recurring shape, now proven under composition:** the model handles the code and even the
model *choice*; the skills' value is the judgment/danger/scale reframes the docs bury — and
those compose.

## End-to-end cases find what thin cases hide (2026-07-18)

The first rest/auth cases said "assume an authenticated client," so they never exercised the
OAuth flow or client setup — and looked thinner than real usage. Two complete cases fixed that:
`e2e-cli-drive` (desktop OAuth, cache+refresh, list) and `e2e-webapp-drive` (server-side
auth-code flow, session/refresh persistence, list). Both composition (rest+auth).

Two things fell out:
- **Lift is still the completeness insight.** Controls did the whole OAuth flow correctly
  (Gemini knows the installed-app and web-server patterns cold) but dropped the **pagination
  loop** — CLI control and web control both listed one page. The auth wiring is well-documented;
  "loop every page" is the easy-to-forget bit the skill carries.
- **A real skill gap, found and fixed.** Both web-app runs (skill included) stored the whole
  credential — `client_secret` + `refresh_token` — in `flask.session`, a signed-but-**not-
  encrypted** cookie, leaking both to the browser. Google's own Flask sample teaches exactly
  this, so a generic "store securely" didn't stop it. Added a specific footgun warning to
  `auth` (SKILL + oauth2-practices) and to `DOC-FEEDBACK` (#14). A post-fix re-run stored tokens
  server-side (SECRET_HANDLING PASS) — loop closed, same as the studio `formInputs` fix.

Model-variance note: across the two web-app skill runs, one passed pagination but leaked the
secret; the post-fix one stored the secret right but dropped pagination. The skill lifts both,
but Gemini doesn't nail every criterion every run — behaviour baselines are directional, ±1.

## What the evals actually found

Skill bugs, none of which review had caught:

- `calendar.md` documented raw JSON for `onCreateFunction`; Apps Script requires a
  `ConferenceDataService`-built object (the JSON form is HTTP-only). Plus `AUTHENTICATION`
  errors need `setAuthenticationUrl` or the user is told to sign in with no way to.
- `chat.md` had `addToSpaceFallbackMessage`; `addOns.chat` must be **empty** — all Chat config
  is external. And `addOns.common` is *ignored* in Chat.
- `authorization.md` asserted a shape with no payoff, so two independent runs reasoned their
  way out of it and documented why. A rule with no stated benefit gets optimised away by
  anyone thinking about it.
- `studio.md` said "use `remoteDataSource`" without saying what to return; Gemini returned the
  `TextInput` `{autoComplete}` shape.

They also double as evidence for doc bugs — see `../DOC-FEEDBACK.md`. "Two model families
independently got this wrong, unaided" is a stronger argument for a doc change than "this
seems confusing to me".
