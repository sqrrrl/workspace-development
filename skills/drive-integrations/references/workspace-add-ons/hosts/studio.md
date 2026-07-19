# Workspace Studio steps

Docs: `developers.google.com/workspace/add-ons/studio`
Quickstart: `developers.google.com/workspace/add-ons/studio/quickstart-calculator`

Studio is a distinct model: you don't render UI inside a host app. You contribute reusable
**steps** that users assemble into automated **flows**.

## Terminology — get this right

The product name and the wire format disagree; both are correct in their place.

| Concept | Use |
|---|---|
| The product | **Google Workspace Studio** (not "Google Workspace Flows") |
| What users build | a **flow** |
| What you build | a **step** (not "action" or "workflow element" in prose) |
| Manifest key | `addOns.flows.workflowElements` |
| Event property | `event.workflow.*` |
| `hostApp` value | `"flows"` |

*Prose says Studio and steps; code says `flows` and `workflow`.* Don't "fix" the manifest or
event keys to match the product name. Docs are migrating `/workflows/` → `/studio/`; prefer
`/studio/`.

## Manifest

```json
"flows": {
  "workflowElements": [{
    "id": "createTask",
    "state": "ACTIVE",
    "name": "Create a task",
    "description": "Creates a task in the example tracker.",
    "version": { "current_version": 1, "min_version": 1 },
    "workflowAction": {
      "inputs": [
        { "id": "title", "description": "Task title", "cardinality": "SINGLE",
          "dataType": { "basicType": "STRING" } },
        { "id": "dueDate", "description": "Due date", "cardinality": "SINGLE",
          "dataType": { "basicType": "TIMESTAMP" } }
      ],
      "outputs": [
        { "id": "taskId", "description": "Created task ID", "cardinality": "SINGLE",
          "dataType": { "basicType": "STRING" } }
      ],
      "onConfigFunction": "onConfigCreateTask",
      "onExecuteFunction": "onExecuteCreateTask",
      "onSaveFunction": "onSaveCreateTask"
    }
  }]
}
```

`basicType`: `STRING`, `INTEGER`, `FLOAT`, `TIMESTAMP`, `BOOLEAN`, `EMAIL_ADDRESS`,
`FORMATTED_TEXT`. `cardinality`: `SINGLE` or `MULTIPLE`. Note `version` uses **snake_case**
(`current_version`, `min_version`) while everything around it is camelCase — not a typo (see
Versioning).

## Lifecycle

```
user adds step to flow  → onConfigFunction              → config card
user configures it      → onSaveFunction (optional)     → save or validation error
flow runs               → onExecuteFunction             → output variables or error
downstream step needs data → providerFunction (optional) → resource data
```

`onExecuteFunction` runs **synchronously** — the flow waits for it.

## Config and execute

```javascript
function onConfigCreateTask() {
  const card = {
    sections: [{
      header: 'Create a task',
      widgets: [{
        textInput: {
          name: 'title',
          label: 'Task title',
          // Lets the user map a variable from an upstream step.
          hostAppDataSource: { workflowDataSource: { includeVariables: true } },
        },
      }],
    }],
  };
  return { action: { navigations: [{ pushCard: card }] } };
}

function onExecuteCreateTask(event) {
  const inputs = event.workflow?.actionInvocation?.inputs;
  const title = inputs?.title?.stringValues?.[0];

  if (!title) {
    return {
      hostAppAction: { workflowAction: { returnElementErrorAction: {
        errorLog: { textFormatElements: [{ text: 'Task title is required.' }] },
        retryability: 'NOT_RETRYABLE',
        errorActionability: 'ACTIONABLE',
      } } },
    };
  }

  const taskId = createTaskInExternalSystem(title);
  return {
    hostAppAction: { workflowAction: { returnOutputVariablesAction: {
      variables: { taskId: { stringValues: [taskId] } },
      log: { textFormatElements: [{ text: `Created task ${taskId}.` }] },
    } } },
  };
}
```

**`hostAppDataSource: { workflowDataSource: { includeVariables: true } }` is what makes an input
accept upstream variables** — without it the user can only type a literal. Supported on
`TextInput`, `SelectionInput` (`MULTI_SELECT`), and `DateTimePicker` only.

### No card stacks in Studio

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

### Inputs arrive by three different routes — the most confusing thing about Studio

| When | Path | Shape |
|---|---|---|
| `onConfigFunction` — initial render | `workflow.elementConfiguration.inputs` | `VariableData` |
| **Widget callback** during config (`onChangeAction`, `remoteDataSource`, autocomplete) | `commonEventObject.formInputs` | card form |
| **`onSaveFunction`** — validating the entry | `commonEventObject.formInputs` | card form |
| `onExecuteFunction` — the flow runs | `workflow.actionInvocation.inputs` | `VariableData` |

**The rule underneath — ask *who* triggered the call:**

> **The live card** (widget callback, or save) → `formInputs` (ordinary card form data:
> `stringInputs.value[0]`, `"true"` strings, `msSinceEpoch` numbers).
> **The platform** (initial render, execution) → typed `VariableData`.

So `onSaveFunction` follows the *card*, not the platform — it validates what the user just typed,
which only exists in `formInputs`. Reading `elementConfiguration` there gets the *previously
saved* values and silently validates the wrong thing. Both can appear in one event:
`formInputs` = typed **now** (live, unsaved); `elementConfiguration.inputs` = **saved**
previously. Reading the wrong path returns `undefined`, not an error — a card that should reflect
saved state renders empty instead.

Inputs in `VariableData` are a typed container — read the array matching the declared type
(`stringValues`, `integerValues`, `floatValues`, `booleanValues`, `timestampValues`,
`emailAddressValues`, `resourceReferences`, `resourceDataValues`, `textFormatValues`); all
optional, always `?.[0]`. One reader that survives all three routes:

```javascript
/** Reads a string input regardless of which Studio phase produced the event. */
function readStringInput(event, key) {
  // 1. Live UI state — a widget callback during configuration.
  const live = event.commonEventObject?.formInputs?.[key]?.stringInputs?.value?.[0];
  if (live !== undefined) return live;
  // 2. Saved config (onConfig) or run-time value (onExecute).
  const vars =
    event.workflow?.elementConfiguration?.inputs ??
    event.workflow?.actionInvocation?.inputs;
  return vars?.[key]?.stringValues?.[0];
}
```

(`elementConfiguration` also carries `displayDestination`; the autocomplete payload
`elementUiAutocomplete` has its own `inputs` plus `query`.)

### `VariableData` is not `formInputs`

Different shapes for the same idea — and you meet **both** inside one config card:

| | Card form | Studio step |
|---|---|---|
| Path | `commonEventObject.formInputs[name]` | `workflow.*.inputs[name]` |
| String | `.stringInputs.value[0]` | `.stringValues[0]` |
| Boolean | `.stringInputs.value[0] === 'true'` | `.booleanValues[0]` (a real boolean) |
| Date/time | `.dateTimeInput.msSinceEpoch` (number) | `.timestampValues[0]` (ISO 8601 string) |

Studio has real typed values; card forms mostly don't. The `DateTimePicker` row is the trap — a
number in one surface, a string in the other, from the same widget.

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

## Variables vs. resources

| Use | When | Mechanism |
|---|---|---|
| Output variable | Flat scalars | Value returned directly from `onExecuteFunction` |
| Resource | Structured objects, lists | Declared in `workflowResourceDefinitions` |
| Dynamic resource | Schema depends on user config | Schema discovered at config time |

Resources load two ways:

- **Eager (prefer this)** — return data inline via `resourceDataValues`. Simplest and fastest
  when the data is at hand.
- **Lazy** — return `resourceReferences` (e.g. a URN) from `onExecuteFunction` and implement the
  manifest's `providerFunction` to fetch on demand. Only when data is large/expensive and may go
  unused.

Dynamic resources add a `dynamicResourceDefinitionProvider` returning the field schema (the
"pills" users map downstream) based on config input, plus `"resourceType": "DYNAMIC"`. See
`/studio/custom-resources`, `/studio/dynamic-variables`.

## Patterns worth following

**Don't ask users to paste opaque IDs.** A raw project/ticket/customer ID is hostile input. Use a
`SelectionInput` with a `remoteDataSource` so users search by name while your step receives the ID:

```json
{
  "selectionInput": {
    "name": "project", "label": "Search for a project",
    "type": "MULTI_SELECT", "multiSelectMaxSelectedItems": 1, "multiSelectMinQueryLength": 3,
    "dataSourceConfigs": [
      { "remoteDataSource": { "function": "searchProjects" } },
      { "platformDataSource": {
          "hostAppDataSource": { "workflowDataSource": { "includeVariables": true } } } }
    ]
  }
}
```

**Use `remoteDataSource` for suggestions, not `onChangeAction`** — a remote data source returns a
lightweight suggestion list; `onChangeAction` re-renders the whole card.

**Return the right suggestions shape — there are two, following the *widget*:**

| Widget | Wired with | Callback returns |
|---|---|---|
| `SelectionInput` (Studio pickers) | `dataSourceConfigs[].remoteDataSource` | `action.modifyOperations[].updateWidget.selectionInputWidgetSuggestions` |
| `TextInput` | `autoCompleteAction` | `{ "autoComplete": { "items": [{ "text": "…" }] } }` |

Returning the `TextInput` `{autoComplete: …}` shape from a `SelectionInput`'s `remoteDataSource`
is a common silent mistake — the picker never suggests.

```javascript
/** Serves suggestions for the project SelectionInput. */
function searchProjects(event) {
  const query = event.workflow?.elementUiAutocomplete?.query || '';
  const items = findProjects(query).map((p) => ({ text: p.name, value: p.id }));
  return { action: { modifyOperations: [
    { updateWidget: { selectionInputWidgetSuggestions: { suggestions: items } } },
  ] } };
}
```

The query arrives at `event.workflow.elementUiAutocomplete.query`. **`DateTimePicker` needs
`TIMESTAMP`** — declare `dataType.basicType: TIMESTAMP`, then read the ISO 8601 string from
`timestampValues[0]` and `new Date(...)` it.

## Versioning

Not optional once real flows depend on your step. Deploying a new version does **not** migrate
existing flows — they keep running the version they were built against.

```json
"version": { "current_version": 3, "min_version": 1 }
```

Read the running version and branch:

```javascript
const versionId = event.workflow?.executionMetadata?.versionId;
if (versionId < 2) { /* honor the old input contract */ }
```

Bump the version when you add a required field, deprecate a field, change a data type, or change
core behavior. Raise `min_version` only when ready to break old flows. See `/studio/versioning`.
