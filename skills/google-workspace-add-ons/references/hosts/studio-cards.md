# Workspace Studio: cards, validation, errors

## No card stacks in Studio

**`pushCard` in the initial response is fine** — that's how you render your config card (as
above and in the samples). What Studio doesn't support is a **card stack**: pushing a second
card, popping back, or `updateCard`. Config is one card; don't design a multi-card wizard.

> **The docs mislead here.** `https://developers.google.com/workspace/add-ons/studio/configuration-cards` says *"Card navigation like
> `popCard()`, `pushCard()`, and `updateCard()` aren't supported"* — but the samples on
> `https://developers.google.com/workspace/add-ons/studio/validate-inputs` and `https://developers.google.com/workspace/add-ons/studio/quickstart-calculator` both call `pushCard()` in
> `onConfigFunction`, correctly. Read the limitation as "no stacks," not "no `pushCard`."

To change the card in response to input, use **`modifyOperations`** — the same in-place mechanism
Chat uses (`insertSection`, `replaceSection`, `removeSection`, `insertWidget`, `replaceWidget`,
`removeWidget`, `updateWidget`). Target elements by `id`, so give anything you'll modify one.

```javascript
return { action: { modifyOperations: [
  { replaceSection: { id: 'section_1', widgets: [/* ... */] } },
] } };
```

See `https://developers.google.com/workspace/add-ons/studio/update-cards`.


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

**Both outcomes return one `RenderActions` that pushes a card *and* carries a `hostAppAction`** —
they differ only in which. **Always push a card on both branches** so a prior attempt's error
state is cleared:

- **Invalid** → push the card **with** the errors shown, plus
  `hostAppAction.workflowAction.workflowValidationErrorAction` (`severity: "CRITICAL"` blocks
  enabling the flow).
- **Valid** → push a **clean** card (errors removed), plus
  `hostAppAction.workflowAction.saveWorkflowAction: {}`. Omit the clean-card push and a
  previously-shown error stays on screen after a successful save.

```javascript
function onSaveCreateTask(event) {
  const title = event.commonEventObject?.formInputs?.title?.stringInputs?.value?.[0]; // live, NOT elementConfiguration
  const error = !title || !title.trim() ? 'Title is required.' : null;
  return {
    action: { navigations: [{ pushCard: buildConfigCard(event, error) }] }, // error=null → clean card
    hostAppAction: { workflowAction: error
      ? { workflowValidationErrorAction: { severity: 'CRITICAL' } }
      : { saveWorkflowAction: {} } },
  };
}
```

> **These response shapes aren't in the RPC reference — only the Apps Script builder form is
> documented.** The JSON here is **verified wire form**, kept because the public docs don't cover
> it; the same holds for the other `hostAppAction.workflowAction` shapes used above and under
> Errors (`returnOutputVariablesAction` `{variables, log}`, `returnElementErrorAction`,
> `saveWorkflowAction {}`, `workflowValidationErrorAction {severity}`). If the RPC reference later
> documents these, it wins — re-verify then.

**An input that accepts variables can't be format-validated at save time.** If an input sets
`hostAppDataSource.workflowDataSource.includeVariables: true` (it accepts an upstream variable),
then at `onSaveFunction` time its "value" may be an **unresolved variable reference**, not the
literal that will exist at run time — so a regex/format/range check there can't see the real value
and will wrongly reject valid configs or pass invalid ones. At save time only check the
**presence/shape of the mapping**; defer format and range checks to **`onExecuteFunction`**, where
the resolved value exists. (This is why `onExecute` validation is mandatory, not a backstop.)

Client-side validation via the `Validation` class and CEL expressions gives instant feedback
with no round trip — see `https://developers.google.com/workspace/add-ons/studio/validate-inputs`.

## Errors

`returnElementErrorAction` fields:

| Field | Values |
|---|---|
| `retryability` | `RETRYABLE`, `NOT_RETRYABLE` |
| `errorActionability` | `ACTIONABLE`, `NOT_ACTIONABLE` |
| `errorLog` | Rich text shown to the user |
| `developerErrorMessage` | For your own debugging |

Set both deliberately — `retryability` = will a retry ever help; `errorActionability` = can the
*user* fix it. They're independent, and picking the right pair depends on what *kind* of failure
it is (transient vs. configuration vs. permanent) — and many "failures" are really expected
outcomes that shouldn't be errors at all. That judgment, plus the cardinality implication, is in
**`hosts/studio-design`** — read it before hard-coding error handling.

**Always include a `log` on any workflow response that supports one** — `log` on
`returnOutputVariablesAction` (success), `errorLog` on `returnElementErrorAction` (failure).
Activity logs are how users see what a step did; an empty log makes a working step look broken.
See `https://developers.google.com/workspace/add-ons/studio/activity-logs`.

**Rich text is not one shape.** The rich-text structure carried by these logs and messages
(`textFormatElements` / `textFormatValues` and relatives) **varies by context** — Studio logs,
Chat messages, and card widgets differ in the exact field names and nesting. Don't assume one
surface's shape carries to another; the general rule applies — **verify the structure against the
reference for the specific surface** you're emitting into before hard-coding it.

