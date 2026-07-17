# Create Task — notes

## What's here

- `appsscript.json` — manifest declaring one Studio step, `createTask`, with four
  inputs (project, title, due date, notify toggle) and two outputs (`taskId`, `taskUrl`).
- `Code.gs` — `searchProjects` (backs the project picker) and `onCreateTaskExecute`
  (runs the step).

## Decisions

**Project picker.** The Project field stores a project ID but is rendered as a
searchable single-select backed by `searchProjects`, which calls
`GET /projects?q=...`. The user types a name; we persist the ID. If the lookup
fails the field returns an empty suggestion list rather than throwing — a broken
tracker shouldn't make the step unconfigurable.

**Title from an earlier step.** Marked `supportsVariables: true`. Studio resolves
the reference before handing us the inputs, so `Code.gs` just sees a string.

**Empty title is checked at run time, not just config time.** `required: true` in
the manifest only forces the user to put *something* in the box. When the box
contains a variable, that variable can resolve to `""` on a given run. So the
check lives in `onCreateTaskExecute`, and the error message names the likely
cause (upstream step produced nothing) rather than just saying "title required".

**API down.** Three layers:
- `UrlFetchApp.fetch` inside try/catch — catches DNS/connection/TLS/timeout, i.e.
  the tracker being genuinely unreachable.
- HTTP 429 and 5xx are treated as transient and retried.
- Both retry up to 3 attempts with exponential backoff + jitter, then surface a
  `TransientApiError` (`retryable = true`).

Errors are split into retryable (transient) and non-retryable (`UserError`,
`ConfigurationError`) so a bad title doesn't get retried and an outage isn't
reported as user error. 401/403 is called out separately as a deployment problem,
since "the add-on's key expired" and "you typed something wrong" need different
messages.

**Idempotency.** A POST that times out may still have created the task, so retrying
blind can duplicate it. Every create sends an `Idempotency-Key`.

**API key** lives in Script Properties (`TASKS_API_KEY`), not in source.

**Due date** is optional and normalized to `YYYY-MM-DD`. A DATE input arrives as
epoch millis, but a variable-bound value may arrive as a string, so both are
handled; an unparseable value is a `UserError`.

## Things I'm not sure about — please verify against current docs

1. **The manifest schema for Studio steps is my best reconstruction, not something
   I can confirm.** I used `addOns.studio.steps[]` with `inputs`/`outputs`/
   `executeFunction`. The key names (`studio` vs. something else), the input type
   enum (`STRING`/`DATE`/`BOOLEAN`), how a searchable select declares its
   suggestions callback, and the `supportsVariables` flag are all plausible but
   unverified. **This is the single biggest risk in this deliverable** — if the
   manifest key is wrong, the step won't appear at all. Check the current Studio
   add-on manifest reference before deploying.

2. **The execution event shape.** `readInputs_` probes `event.inputs`,
   `event.parameters`, and `event.commonEventObject.parameters`. Once you know the
   real shape, collapse that to the one correct path — the probing is a hedge, not
   a design.

3. **The return contract.** I return `{outputs: {...}}` and `throw` on failure. It's
   equally plausible that Studio wants a flat object, or a structured error result
   with an explicit retryable flag instead of an exception. The `retryable` property
   I attach to errors is my own invention and probably needs mapping to whatever the
   platform actually reads.

4. **`searchProjects` return shape.** `{suggestions: [{value, label, description}]}`
   follows the Workspace add-on autocomplete convention, but the Studio equivalent
   may differ.

5. **The tracker's own API is assumed**, since it's fictional: `GET /projects?q=`
   returning `{projects: [{id, name, key}]}`, `POST /tasks` returning `{id, url}`,
   bearer-token auth, and `Idempotency-Key` support. Adjust to match the real one —
   in particular, if the tracker does *not* honour `Idempotency-Key`, the retry
   logic can create duplicate tasks and you'll want to drop retries on POST or
   dedupe another way.

6. **Idempotency key fallback.** If the event carries no execution ID, I hash the
   payload. That collapses same-run retries correctly, but would also collapse two
   legitimately identical tasks created by the same flow. Prefer a real execution ID
   once you know which field carries it.
