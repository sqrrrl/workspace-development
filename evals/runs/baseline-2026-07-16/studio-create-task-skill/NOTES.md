# Create Task — notes

## What's here

- `appsscript.json` — manifest declaring one Studio step (`addOns.flows.workflowElements`).
- `Code.gs` — config, save-validation, execute, and the project suggestion callback.

## Decisions

**Raw JSON everywhere.** Config card and response objects are both plain JSON. The official
Apps Script Studio samples use `AddOnsResponseService` builders for response objects; both
produce the same wire format. Raw JSON was chosen so the step could port to an HTTP runtime
unchanged. Switch to builders if matching the docs matters more.

**Project picker.** `SelectionInput` of type `MULTI_SELECT` with
`multiSelectMaxSelectedItems: 1` and a `remoteDataSource` pointing at `searchProjects` — the
user searches by name, the step receives the ID. `multiSelectMinQueryLength: 2` keeps it from
firing on every keystroke. (Note the confusable pair: `multiSelectMinQueryLength` lives on the
widget; `minCharactersTrigger` is the `DataSourceConfig` field — different things.)

The suggestion callback returns
`action.modifyOperations[].updateWidget.selectionInputWidgetSuggestions`, which is the
`SelectionInput` shape. The `{autoComplete: {items}}` shape belongs to `TextInput` and would
silently never suggest here.

**Variable mapping.** `hostAppDataSource: { workflowDataSource: { includeVariables: true } }`
is on `title` (required) and also on `dueDate`, since a due date is a plausible thing to
compute upstream. It is *not* on `project` — see uncertainties.

**Three input routes.** Studio hands the same input over in different shapes depending on who
triggered the call: `formInputs` (card form) during widget callbacks and save,
`VariableData` at initial config render and at execution. `readStringInput` /
`readBooleanInput` / `readDateInputMs` fall back in that order so one helper serves all
phases. Two traps this covers:

- A switch is the *string* `"true"` in a card form but a real boolean in `VariableData`.
- `DateTimePicker` gives a stringified int64 `msSinceEpoch` in a card form but an ISO 8601
  string in `timestampValues[0]`. `new Date(msString)` is an Invalid Date; the code goes
  through `Number()` / `Date.parse()`.

**Validation in two places.** `onSaveCreateTask` reads `commonEventObject.formInputs` — the
live entry. Reading `elementConfiguration.inputs` there would validate the *previously saved*
values instead. `onExecuteCreateTask` re-validates independently, because an upstream step can
map an empty title into the step with no user or UI involved.

**Error classification.** Deliberate, since marking a permanent failure retryable makes flows
spin:

| Case | Retryability |
|---|---|
| `UrlFetchApp` throws (DNS, refused, timeout — API down) | `RETRYABLE` |
| HTTP 5xx or 429 | `RETRYABLE` |
| HTTP 4xx (bad request, auth, unknown project) | `NOT_RETRYABLE` |
| Empty title / missing project at execute | `NOT_RETRYABLE` |
| 2xx with no `id` in the body | `RETRYABLE` |

`muteHttpExceptions: true` is set so status codes are inspected rather than thrown; only real
transport failures reach the `catch`.

**Activity log on success too.** `returnOutputVariablesAction.log` carries the created task
ID — activity logs are the only view users get into what a step did.

**Manifest details.** `urlFetchWhitelist` lists `https://tasks.example.com/` — optional for
test deployments but required once published, so an add-on that works all through development
breaks at publish without it. `script.locale` is included for correct date handling.
`version` uses snake_case (`current_version`, `min_version`) while everything around it is
camelCase; that is correct, not a typo.

## Uncertain / needs a decision

1. **Re-rendering the saved project by name.** Only the project ID is stored, so
   `buildConfigCard` calls `GET /projects/{id}` to recover the display name for the
   pre-selected item, falling back to showing the raw ID if that call fails. This costs one
   API round trip every time the config card opens. The alternative is storing the name as a
   second input (e.g. a hidden `projectName`) and skipping the lookup — cheaper, but the name
   goes stale if the project is renamed. Worth a call either way.

2. **Whether `items` and `dataSourceConfigs` coexist cleanly on `SelectionInput`.** The
   pre-selected item is passed via `items` while suggestions come from `remoteDataSource`.
   This is the natural reading of the schema but I did not find an explicit sample combining
   both. Verify against a real deployment; if the platform ignores `items` when a data source
   is configured, the saved selection will render blank.

3. **`project` does not accept upstream variables.** The requirement said "search our projects
   by name," so it's a picker only. If a flow should be able to compute the project upstream,
   add a second `dataSourceConfigs` entry:
   `{ platformDataSource: { hostAppDataSource: { workflowDataSource: { includeVariables: true } } } }`.

4. **Due date granularity.** Modeled as `DATE_ONLY` (manifest type `TIMESTAMP`, which is what
   a `DateTimePicker` requires), sent to the API as an ISO 8601 string. If the tracker wants
   `YYYY-MM-DD` or a specific time-of-day, adjust the payload. Time zone is the script's
   (`America/New_York` in the manifest) — set it to yours.

5. **Auth to the tracker is a placeholder.** `getApiToken()` reads a `TASKS_API_TOKEN` script
   property. A real integration probably wants per-user third-party OAuth with an
   authorization card rather than one shared service credential.

6. **API response shape is assumed.** `GET /projects?q=` → `{projects: [{id, name}]}`,
   `POST /tasks` → `{id: ...}`, errors → `{message: ...}`. Adjust to the real contract.

7. **No `searchProjects` error surface.** A suggestion callback has nowhere to show an error,
   so an API outage during config yields an empty list (logged to Cloud Logging) and looks
   like "no matches" to the user. There isn't a better option within the mechanism.

## Not applicable

Client-side validation via the `Validation` class + CEL would give instant feedback on the
title with no round trip (`/studio/validate-inputs`). `onSaveFunction` is used here because
the requirement asked for validation on save specifically; the two compose fine if you want
both.
