# Public docs: issues found while building the skills

Fallout from writing the skills and testing them against unaided models (see `evals/`). Started
with `workspace-add-ons`; now spans other surfaces too (auth, rest). Ordered by strength of
evidence, not by effort to fix.

The eval runs are the useful part: where a *control* (a capable model with no skill, no web
access) gets something wrong, that's a signal the knowledge isn't reachable from the docs as
written. Where **two model families independently** get it wrong, it's not a model quirk.

---

## A. Docs that contradict each other or themselves

**1. `concepts/workspace-manifests` presents a deprecation as a runtime difference.**
The Apps Script example uses `composeTrigger.selectActions[]` + `text`; the HTTP example, same
page, same feature ("Add images to email"), uses `actions[]` + `label`. Both keys are real, so
this reads as *"Apps Script and HTTP have different manifest keys"* — which is false. It's
old-vs-current. `selectActions` is deprecated.
*Cost:* I concluded the manifest diverges by runtime and wrote it into the skill. It took a
correction to undo. Any reader comparing those two blocks draws the same conclusion.
*Fix:* update the Apps Script example to `actions`/`label`; mark `selectActions` deprecated.

**2. `apps-script/manifest/gmail-addons` documents the deprecated field as the schema.**
`selectActions[]` / `SelectAction` with no deprecation notice.
*Fix:* deprecate, point to `actions[]` / `MenuItemExtensionPoint`.

**3. `studio/configuration-cards` says `pushCard()` isn't supported; two other Studio pages
use it.**
Verbatim: *"Card navigation like `popCard()`, `pushCard()`, and `updateCard()` aren't
supported in add-ons that extend Workspace Studio."* But `studio/validate-inputs` and
`studio/quickstart-calculator` both define and call a `pushCard()` helper inside
`onConfigFunction` — correctly.
*Actual rule (confirmed):* no card **stacks**; `pushCard` for the initial render is fine.
*Fix:* say "no card stacks" and name what's disallowed (a second card on top, pop,
`updateCard`).

---

## B. Knowledge that isn't reachable from the docs — models fail unaided

**4. Studio: one input arrives by three different routes. Undocumented.**

| When | Where | Shape |
|---|---|---|
| `onConfigFunction` (initial render) | `workflow.elementConfiguration.inputs` | `VariableData` |
| widget callback (`onChangeAction`, `remoteDataSource`, autocomplete) | `commonEventObject.formInputs` | card form |
| `onSaveFunction` | `commonEventObject.formInputs` | card form |
| `onExecuteFunction` | `workflow.actionInvocation.inputs` | `VariableData` |

The rule underneath — *live card ⇒ `formInputs`; platform ⇒ `VariableData`* — is simple and
stated nowhere. Reading the wrong path returns `undefined`, not an error, so a config card
silently renders blank.
*Evidence:* the single hardest thing in the skill. Two skill-guided runs each got a
**different** two-thirds of it before the rule was written down explicitly.
*Fix:* one table on the Studio event-objects page. This is the highest-value fix on the list.

**5. Gmail REST: the per-message token needs `X-Goog-Gmail-Access-Token`. Not discoverable.**
The docs describe the per-message token via `GmailApp.setCurrentMessageAccessToken()` — the
Apps Script helper. Anyone on REST (or any HTTP runtime, where `GmailApp` doesn't exist) has
no path from the docs to the right answer.
*Evidence:* **Claude and Gemini controls both** passed the per-message token *as the bearer*.
Claude's flagged it as *"the thing most likely to 403"* — it knew it was guessing.
*Fix:* document the header alongside the Apps Script helper. Also worth stating it belongs on
current-message/thread reads only, not on `messages.list` / `drafts.create`.

**6. HTTP runtime: add-on errors must return HTTP 200. Not documented anywhere I found.**
Errors, and "needs authorization" states, go back 200 with the condition in the body. A 4xx/5xx
makes the host discard the body, so the developer's error card never renders and they debug
the wrong layer. The only place I found this stated is a comment in a third-party SDK.
*Fix:* state it in `guides/alternate-runtimes`, including the exception (an unverified token
*is* a legitimate non-200 — there's no card to render for a stranger).

**7. `AuthorizationError` says *what* but never *why*, so models optimise it away.**
The docs say add-ons *should* return the `AuthorizationError` object. They don't say a plain
card renders identically, nor what wrapping buys: the framework knows the app's auth state and
**the container resubmits a form for you** once auth completes. Unwrapped, preserving and
replaying the user's input is the developer's job.
*Evidence:* two independent runs returned a plain card and **documented it as a deliberate
call** — *"renders the same"*, *"judgement call, not settled"*. Both reasoned correctly from
what the docs provide.
*Fix:* add the payoff, and name the form-submit case. A rule with no stated benefit gets
optimised away by anyone thinking about it.

---

## C. Near-miss names worth cross-referencing

These are all real and all correct in their own context — the cost is that reading one page
correctly still leaves you liable to pick the other.

**8. Two "minimum characters before suggestions" fields.**
`DataSourceConfig.minCharactersTrigger` vs `SelectionInput.multiSelectMinQueryLength`. Same
concept, two names, two parent messages.
*Evidence:* a skill-guided run found both, couldn't tell which applied, and flagged it as
unresolved. It had read the reference correctly.

**9. Two suggestion mechanisms, easy to cross-wire.**
`TextInput.autoCompleteAction` → `{"autoComplete": {"items": [...]}}`, versus
`SelectionInput` + `remoteDataSource` → `modifyOperations[].updateWidget.selectionInputWidgetSuggestions`.
*Evidence:* Gemini returned the `TextInput` shape from a `SelectionInput`'s `remoteDataSource`;
Claude got it right but named it its top uncertainty.
*Fix:* cross-reference each from the other.

**10. Same quantity, two names across write and read.**
Card write: `DateTimePicker.valueMsEpoch`. Event read: `dateInput.msSinceEpoch` /
`dateTimeInput.msSinceEpoch`. Both int64 ⇒ **JSON strings**, so `new Date(ms)` silently yields
`Invalid Date` and needs `new Date(Number(ms))`. Comparisons coerce and appear to work, which
hides it.
*Fix:* worth an explicit note on the event-objects page; the string-ness is easy to miss.

**13. Action parameters: array to send, record to receive — and the builder disagrees with
the JSON.**
Sending in raw JSON, `Action.parameters` is an **array** of `{key, value}`. The event delivers
`commonEventObject.parameters` as a **record** `{key: value}`. And the Apps Script builder's
`Action.setParameters(...)` *also* takes the **record** form. So the array shape is the odd one
out — only the raw-JSON write uses it; the read and the builder-write use the map.
*Evidence:* observed agents writing a `Record<string,string>` into raw-JSON `parameters` (the
shape they'd just read), producing a payload the host rejects.
*Fix:* on the `Action` reference and the event-objects page, state the send-vs-receive shapes
side by side, and note the builder matches the receive shape, not the JSON send shape.

---

## D. Smaller things

**11. `urlFetchWhitelist` — the publish-time trap is buried.**
*"Optional for test deployments but required for deployments"* means an add-on works all
through development and breaks at publish. Worth stating as a warning rather than a clause.
The exemption is also unstated: Workspace APIs are exempt **only** via built-in/advanced
services (`GmailApp`, the advanced Gmail service) — a direct `UrlFetchApp` call to
`googleapis.com` must be listed. The exemption tracks *how you call*, not *who you call*.

**12. The `secured-app` sample generalises badly.**
`node/chat/secured-app/index.js` verifies `audience: HTTP_ENDPOINT` — a single constant,
which works because the sample has one route. `aud` is the URL Google actually invoked, so a
multi-route service must validate against the live request URL or every route but one fails.
*Evidence:* I "corrected" my own (right) guidance to match the sample and had to be corrected
back. A control validated `aud` against the OAuth **client ID** — a different token's audience
entirely — producing a service that is both broken and, if it worked, insecure.
*Fix:* one comment in the sample.

**13. Workspace Studio error semantics — the useful taxonomy and the missing category.**
The Studio docs describe the `returnElementErrorAction` fields (`retryability`,
`errorActionability`) but not how to *choose* them, and omit an entire class of failure.
(a) Practitioners map failures to a taxonomy the docs don't: **transient** (rate-limit/5xx/
network → retryable, not actionable — common), **configuration** (→ not-retryable, actionable —
user-fixable, ideally caught at config time), **permanent** (→ neither — rare). (b) **Application
outcomes** ("not found", "already exists", a business result) are not covered at all — and they
are *not* errors: returning them via `returnElementErrorAction` halts the flow, when the right
design is to **succeed and emit a `status` output** the flow branches on. That requires
`cardinality: MULTIPLE` for outputs that may be absent (since `SINGLE` means always-present) —
also unstated. (c) Related design guidance the docs don't give: prefer **find-or-create / upsert**
step semantics to spare flow-builders conditional wiring.
*Fix:* a "designing step errors" guide covering the taxonomy, application-outcomes-as-outputs
(+ the MULTIPLE-cardinality implication), and idempotent step design.

---

## E. Auth / OAuth

**14. The Flask OAuth quickstart leaks the client secret and refresh token to the browser.**
Google's own Python/Flask OAuth sample stores the whole credential dict in the framework
session — `flask.session['credentials'] = {token, refresh_token, client_secret, …}`. **Flask's
default session is a signed but *not encrypted* cookie**, so those values are base64-readable in
the browser: the sample ships the **client secret and the long-lived refresh token to the
client.**
*Evidence:* an unaided model *and* a skill-guided model (before the skill was fixed) both
reproduced exactly this — because the official sample teaches it. A generic "store tokens
securely" doesn't dislodge it.
*Fix:* the sample should store credentials **server-side** (DB/cache keyed by a session id) and
keep only the id in the cookie — or at minimum call out loudly that the default cookie session
is client-readable and must not hold the secret/refresh token.

**15. Adding a scope to a live app: the safe-rollout pattern isn't spelled out.**
The *behavior* is documented — a verified app requesting a scope it isn't approved for shows
the "unverified app" warning. But the operational consequence isn't foregrounded: you can't add
a scope to your code and ship, because it poisons consent for **all** users until approved. The
safe pattern — **gate the new scope behind a feature flag so production requests exclude it
until it's cleared, while dev/test can exercise it** — is folklore you learn by getting burned.
*Fix:* on the verification / incremental-auth docs, state the rollout order explicitly (approve
the scope before it appears in any production request) and the feature-flag pattern.

---

## Method note

Reproduce any of this: `evals/run.sh <case> control` runs a capable model with the skill
withheld and web search off, then grades it. Artifacts for every claim above are in
`evals/runs/baseline-2026-07-16/`. Where a control fails and a skill run passes, the delta is
exactly the knowledge the docs aren't currently carrying.
