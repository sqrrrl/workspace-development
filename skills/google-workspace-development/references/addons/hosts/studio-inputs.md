# Workspace Studio: reading inputs

## Inputs arrive by three different routes — the most confusing thing about Studio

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

## `VariableData` is not `formInputs`

Different shapes for the same idea — and you meet **both** inside one config card:

| | Card form | Studio step |
|---|---|---|
| Path | `commonEventObject.formInputs[name]` | `workflow.*.inputs[name]` |
| String | `.stringInputs.value[0]` | `.stringValues[0]` |
| Boolean | `.stringInputs.value[0] === 'true'` | `.booleanValues[0]` (a real boolean) |
| Date/time | `.dateTimeInput.msSinceEpoch` (number) | `.timestampValues[0]` (ISO 8601 string) |

Studio has real typed values; card forms mostly don't. The `DateTimePicker` row is the trap — a
number in one surface, a string in the other, from the same widget.

