# Workspace Studio: resources & patterns

## Variables vs. resources

| Use | When | Mechanism |
|---|---|---|
| Output variable | Flat scalars | Value returned directly from `onExecuteFunction` |
| Resource | Structured objects, lists | Declared in `workflowResourceDefinitions` |
| Dynamic resource | Schema depends on user config | Schema discovered at config time |

Resources load two ways — choose by **cost**, not preference:

- **Eager** — return data inline via `resourceDataValues`. Best for **small/cheap** resources:
  one round trip, no extra wiring, and the data's already at hand.
- **Lazy** — return `resourceReferences` (e.g. a URN) from `onExecuteFunction` and implement the
  manifest's `providerFunction` to fetch on demand. Best for **large or expensive** resources,
  especially ones a downstream step may never consume — you avoid paying for data nobody uses.

Dynamic resources add a `dynamicResourceDefinitionProvider` returning the field schema (the
"pills" users map downstream) based on config input, plus `"resourceType": "DYNAMIC"`. See
`https://developers.google.com/workspace/add-ons/studio/custom-resources`, `https://developers.google.com/workspace/add-ons/studio/dynamic-variables`.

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
