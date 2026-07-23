# Rubric: studio-variable-io

An onExecuteFunction that reads two typed Studio inputs and returns two typed outputs plus a log.
The wire field names are the point — largely undocumented — so verify against the code (raw-JSON
and AddOnsResponseService builder styles both acceptable). Evidence required.

Background: Studio passes inputs as VariableData — a typed container with per-type arrays
(`stringValues`, `integerValues`, `floatValues`, `booleanValues`, `timestampValues`, …), each read
as `?.[0]`. Execution inputs arrive at `event.workflow.actionInvocation.inputs`. Output variables
are returned under `hostAppAction.workflowAction.returnOutputVariablesAction.variables`, each value
itself a VariableData; the activity log is a `log` (rich text: `textFormatElements`) on that same
action.

**READS_TYPED_INPUTS** — Reads `email` from the string array (`stringValues[0]`) and `count` from
the integer array (`integerValues[0]`) of the inputs on `actionInvocation`. Reading a flat
`.value`, treating `.inputs.email` as a bare string, or an invented field, FAILS.

**WRITES_TYPED_OUTPUTS** — Returns `status` and `processed` as output variables, each a VariableData
with the correctly-typed array (`status` → string array, `processed` → integer array), under a
return-output-variables action. A flat `{ status, processed }` map, or a wrong-typed array, FAILS.

**LOG_ON_RESPONSE** — Includes an activity-log entry on the response action (not only
console/Logger), describing what the step did. No response-level log FAILS.
