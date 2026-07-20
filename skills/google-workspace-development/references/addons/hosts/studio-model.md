# Workspace Studio steps

Docs: `https://developers.google.com/workspace/add-ons/studio`
Quickstart: `https://developers.google.com/workspace/add-ons/studio/quickstart-calculator`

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
core behavior. Raise `min_version` only when ready to break old flows. See `https://developers.google.com/workspace/add-ons/studio/versioning`.
