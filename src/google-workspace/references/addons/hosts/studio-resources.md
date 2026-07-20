# Workspace Studio: resources, patterns, versioning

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
