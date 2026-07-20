# Workspace Studio: cards, validation, errors

## No card stacks in Studio

**`pushCard` in the initial response is fine** — that's how you render your config card (as
above and in the samples). What Studio doesn't support is a **card stack**: pushing a second
card, popping back, or `updateCard`. Config is one card; don't design a multi-card wizard.

> **The docs mislead here.** `/studio/configuration-cards` says *"Card navigation like
> `popCard()`, `pushCard()`, and `updateCard()` aren't supported"* — but the samples on
> `/studio/validate-inputs` and `/studio/quickstart-calculator` both call `pushCard()` in
> `onConfigFunction`, correctly. Read the limitation as "no stacks," not "no `pushCard`."

To change the card in response to input, use **`modifyOperations`** — the same in-place mechanism
Chat uses (`insertSection`, `replaceSection`, `removeSection`, `insertWidget`, `replaceWidget`,
`removeWidget`, `updateWidget`). Target elements by `id`, so give anything you'll modify one.

```javascript
return { action: { modifyOperations: [
  { replaceSection: { id: 'section_1', widgets: [/* ... */] } },
] } };
```

See `/studio/update-cards`.


## Builders vs raw JSON — the exception

SKILL.md says write raw JSON cards; that holds for Studio **config cards** (the quickstart does
too). But for **response objects**, the official Apps Script samples use `AddOnsResponseService`
builders:

```javascript
const workflowAction = AddOnsResponseService.newReturnOutputVariablesAction()
  .setVariableDataMap({ result: AddOnsResponseService.newVariableData().addIntegerValue(42) });
return AddOnsResponseService.newRenderActionBuilder()
  .setHostAppAction(AddOnsResponseService.newHostAppAction().setWorkflowAction(workflowAction))
  .build();
```

Both produce the same wire format. Builders if matching the docs matters (Apps Script only);
raw JSON if the code must port to HTTP.

## Validation

**Always validate server-side in `onExecuteFunction`** — an *upstream step* can feed your step
data with no user or UI involved, so UI validation is no guarantee. Check existence, format, and
range before calling any external API.

Config-time validation uses `onSaveFunction`. **Read from `commonEventObject.formInputs`** — the
live entry you're validating; reading `elementConfiguration.inputs` here checks the *previously
saved* values, so bad input sails through and good input gets rejected.

- Valid → `{ hostAppAction: { workflowAction: { saveWorkflowAction: {} } } }`
- Invalid → `workflowValidationErrorAction` (`severity: "CRITICAL"` blocks enabling the flow)
  **plus** a `pushCard` navigation re-rendering the card with the error.

```javascript
function onSaveCreateTask(event) {
  const title = event.commonEventObject?.formInputs?.title?.stringInputs?.value?.[0]; // live, NOT elementConfiguration
  if (!title || !title.trim()) {
    return {
      hostAppAction: { workflowAction: { workflowValidationErrorAction: { severity: 'CRITICAL' } } },
      action: { navigations: [{ pushCard: buildConfigCard(event, 'Title is required.') }] },
    };
  }
  return { hostAppAction: { workflowAction: { saveWorkflowAction: {} } } };
}
```

Client-side validation via the `Validation` class and CEL expressions gives instant feedback
with no round trip — see `/studio/validate-inputs`.

## Errors

`returnElementErrorAction` fields:

| Field | Values |
|---|---|
| `retryability` | `RETRYABLE`, `NOT_RETRYABLE` |
| `errorActionability` | `ACTIONABLE`, `NOT_ACTIONABLE` |
| `errorLog` | Rich text shown to the user |
| `developerErrorMessage` | For your own debugging |

Set both fields deliberately:

- **`retryability`** — `RETRYABLE` for *transient* failures (5xx, **429 / rate-limit**,
  network/connection blips); `NOT_RETRYABLE` for *permanent* ones (validation, auth, not-found).
  Marking a permanent failure retryable makes flows spin; marking a transient one (like 429)
  non-retryable drops work that would have succeeded on retry.
- **`errorActionability`** — `ACTIONABLE` only when the *user* can fix it (bad input, missing
  permission); `NOT_ACTIONABLE` for anything they can't (a connection error, a 5xx).

**Include a `log` on success too** — activity logs are how users see what a step did. See
`/studio/activity-logs`.

