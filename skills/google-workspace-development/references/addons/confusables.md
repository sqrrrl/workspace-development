# Add-on confusable names

The platform grew in layers, so several ideas have **two nearly-identical names in different
places**. Reading the docs doesn't protect you — both names are real and documented, and the
wrong one usually fails silently. Check this before trusting memory; none are typos, each is
right in its own context.

| Concept | One place | The other place |
|---|---|---|
| Name a function | `runFunction`, `onTriggerFunction` — **manifest** | `function` — **card action JSON** |
| Milliseconds since epoch | `valueMsEpoch` — **card** (write; `String`) | `msSinceEpoch` — **event** (read; string) |
| A string input's value | `stringInputs.value[0]` — **card form** | `stringValues[0]` — **Studio `VariableData`** |
| Min chars before suggestions | `minCharactersTrigger` — on `DataSourceConfig` | `multiSelectMinQueryLength` — on `SelectionInput` |
| Serving suggestions | `updateWidget.selectionInputWidgetSuggestions` — **`SelectionInput`** | `{"autoComplete": {...}}` — **`TextInput`** |
| Compose actions | `actions` + `label` — **current** | `selectActions` + `text` — **deprecated** |
| Reload after `openLink` | `"onClose": "RELOAD"` — **JSON** | `CardService.OnClose.RELOAD_ADD_ON` — **builder** |
| `aud` of an ID token | **current request URL** — `Authorization` header (caller is Google) | OAuth **client ID** — `userIdToken` (which user) |
| Studio, code vs prose | `addOns.flows`, `event.workflow` — **code** | "Studio", "step", "flow" — **prose** |
| Studio inputs | `elementConfiguration.inputs` — **config** | `actionInvocation.inputs` — **execute** |
| "hostApp…" markup | `hostAppAction` — host **actions** (gmailAction…) | `hostAppDataSource` — widget **data** (workflowDataSource…) |
| Action parameters | **array** `[{key,value}]` — raw-JSON *write* only | **record** `{key: value}` — the event *read* AND builder's `setParameters` |
| Casing | `current_version`, `min_version` — **snake_case** | everything else — **camelCase** |
