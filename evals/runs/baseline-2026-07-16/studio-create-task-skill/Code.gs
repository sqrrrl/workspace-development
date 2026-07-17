/**
 * Workspace Studio step: "Create Task".
 *
 * Creates a task in the external tracker at https://tasks.example.com/api and
 * outputs the created task's ID for downstream steps.
 *
 * Lifecycle:
 *   onConfigCreateTask  — renders the configuration card
 *   searchProjects      — serves project suggestions (remote data source)
 *   onSaveCreateTask    — validates what the user typed before saving
 *   onExecuteCreateTask — runs when the flow runs; creates the task
 */

const API_BASE = 'https://tasks.example.com/api';

// ---------------------------------------------------------------------------
// Input readers
//
// Studio delivers the same logical input by three different routes:
//   - initial config render  -> workflow.elementConfiguration.inputs (VariableData)
//   - widget callback / save -> commonEventObject.formInputs         (card form)
//   - execution              -> workflow.actionInvocation.inputs     (VariableData)
// Each reader below falls back in that order so one helper serves all three.
// ---------------------------------------------------------------------------

/**
 * Reads a string input regardless of which Studio phase produced the event.
 * @param {Object} event The event object.
 * @param {string} key The input id.
 * @return {string|undefined} The value, or undefined if absent.
 */
function readStringInput(event, key) {
  // Live UI state — a widget callback or a save during configuration.
  const live = event.commonEventObject?.formInputs?.[key]?.stringInputs?.value?.[0];
  if (live !== undefined) return live;

  const vars =
    event.workflow?.elementConfiguration?.inputs ??
    event.workflow?.actionInvocation?.inputs;
  return vars?.[key]?.stringValues?.[0];
}

/**
 * Reads a boolean input. Card forms report switches as the string "true";
 * Studio VariableData carries a real boolean.
 * @param {Object} event The event object.
 * @param {string} key The input id.
 * @return {boolean} The value, defaulting to false.
 */
function readBooleanInput(event, key) {
  const live = event.commonEventObject?.formInputs?.[key]?.stringInputs?.value?.[0];
  if (live !== undefined) return live === 'true';

  const vars =
    event.workflow?.elementConfiguration?.inputs ??
    event.workflow?.actionInvocation?.inputs;
  return vars?.[key]?.booleanValues?.[0] === true;
}

/**
 * Reads a date input as milliseconds since epoch. A DateTimePicker reports a
 * (stringified int64) msSinceEpoch in a card form, but an ISO 8601 string in
 * Studio VariableData timestampValues.
 * @param {Object} event The event object.
 * @param {string} key The input id.
 * @return {number|undefined} Milliseconds since epoch, or undefined if absent.
 */
function readDateInputMs(event, key) {
  const live = event.commonEventObject?.formInputs?.[key]?.dateInput?.msSinceEpoch;
  if (live !== undefined) return Number(live); // int64 arrives as a string.

  const vars =
    event.workflow?.elementConfiguration?.inputs ??
    event.workflow?.actionInvocation?.inputs;
  const iso = vars?.[key]?.timestampValues?.[0];
  if (!iso) return undefined;

  const ms = Date.parse(iso);
  return isNaN(ms) ? undefined : ms;
}

// ---------------------------------------------------------------------------
// External API
// ---------------------------------------------------------------------------

/**
 * Calls the task tracker API.
 * @param {string} method The HTTP method.
 * @param {string} path The API path, e.g. '/tasks'.
 * @param {Object=} payload An optional JSON body.
 * @return {{ok: boolean, status: number, body: Object}} The parsed response.
 */
function callTaskApi(method, path, payload) {
  const options = {
    method: method,
    muteHttpExceptions: true, // Inspect the status ourselves instead of throwing.
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + getApiToken() },
  };
  if (payload) options.payload = JSON.stringify(payload);

  const response = UrlFetchApp.fetch(API_BASE + path, options);
  const status = response.getResponseCode();
  const text = response.getContentText();

  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch (err) {
    console.warn('Non-JSON response from %s %s: %s', method, path, text.slice(0, 500));
  }

  return { ok: status >= 200 && status < 300, status: status, body: body };
}

/**
 * Returns the API token for the tracker.
 * @return {string} The token.
 */
function getApiToken() {
  // Placeholder: store the real credential in Script Properties, or exchange a
  // third-party OAuth token. See references/authorization.md.
  return PropertiesService.getScriptProperties().getProperty('TASKS_API_TOKEN') || '';
}

/**
 * Looks up a project by ID so a saved selection can be re-rendered by name.
 * @param {string} projectId The project ID.
 * @return {?Object} The project, or null if unavailable.
 */
function getProject(projectId) {
  try {
    const res = callTaskApi('get', '/projects/' + encodeURIComponent(projectId));
    return res.ok ? res.body : null;
  } catch (err) {
    console.warn('Project lookup failed for %s: %s', projectId, err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Configuration card
// ---------------------------------------------------------------------------

/**
 * Builds the configuration card, reflecting any previously saved values.
 * @param {Object} event The event object.
 * @param {string=} errorMessage An optional validation message to display.
 * @return {Object} A Card object.
 */
function buildConfigCard(event, errorMessage) {
  const projectId = readStringInput(event, 'project');
  const title = readStringInput(event, 'title') || '';
  const dueMs = readDateInputMs(event, 'dueDate');
  const notify = readBooleanInput(event, 'notifyTeam');

  // Pre-select the saved project by name; fall back to the raw ID if the API
  // is unreachable so configuration still renders.
  let projectItems = [];
  if (projectId) {
    const project = getProject(projectId);
    projectItems = [
      { text: project?.name || projectId, value: projectId, selected: true },
    ];
  }

  const widgets = [
    errorMessage
      ? { textParagraph: { text: '<b>' + errorMessage + '</b>' } }
      : null,
    {
      selectionInput: {
        name: 'project',
        label: 'Project',
        type: 'MULTI_SELECT',
        multiSelectMaxSelectedItems: 1,
        multiSelectMinQueryLength: 2,
        items: projectItems,
        dataSourceConfigs: [{ remoteDataSource: { function: 'searchProjects' } }],
      },
    },
    {
      textInput: {
        name: 'title',
        label: 'Task title',
        value: title,
        // Lets the user map a variable from an upstream step.
        hostAppDataSource: { workflowDataSource: { includeVariables: true } },
      },
    },
    {
      dateTimePicker: {
        name: 'dueDate',
        label: 'Due date',
        type: 'DATE_ONLY',
        valueMsEpoch: dueMs === undefined ? undefined : String(dueMs), // int64 as string.
        hostAppDataSource: { workflowDataSource: { includeVariables: true } },
      },
    },
    {
      decoratedText: {
        text: 'Notify the team',
        switchControl: {
          name: 'notifyTeam',
          selected: notify,
          controlType: 'SWITCH',
        },
      },
    },
  ].filter(Boolean);

  return stripEmpty({
    sections: [{ header: 'Create a task', widgets: widgets }],
  });
}

/**
 * Renders the configuration card when the user adds or opens the step.
 * @param {Object} event The event object.
 * @return {Object} A RenderActions object.
 */
function onConfigCreateTask(event) {
  return { action: { navigations: [{ pushCard: buildConfigCard(event) }] } };
}

/**
 * Serves project suggestions for the project SelectionInput.
 * @param {Object} event The event object.
 * @return {Object} A RenderActions object carrying the suggestions.
 */
function searchProjects(event) {
  const query = event.workflow?.elementUiAutocomplete?.query || '';

  let suggestions = [];
  try {
    const res = callTaskApi('get', '/projects?q=' + encodeURIComponent(query));
    if (res.ok) {
      suggestions = (res.body.projects || []).map(function (p) {
        return { text: p.name, value: p.id };
      });
    } else {
      console.warn('Project search failed with status %s', res.status);
    }
  } catch (err) {
    // The tracker is unreachable. There is no error surface on a suggestion
    // callback, so log and return an empty list rather than throwing.
    console.error('Project search error: %s', err.stack || err);
  }

  return {
    action: {
      modifyOperations: [
        { updateWidget: { selectionInputWidgetSuggestions: { suggestions: suggestions } } },
      ],
    },
  };
}

// ---------------------------------------------------------------------------
// Save-time validation
// ---------------------------------------------------------------------------

/**
 * Validates the configuration the user just entered.
 * @param {Object} event The event object.
 * @return {Object} A RenderActions object.
 */
function onSaveCreateTask(event) {
  // Live entry lives in formInputs — NOT elementConfiguration, which holds the
  // previously saved values.
  const title = event.commonEventObject?.formInputs?.title?.stringInputs?.value?.[0];
  const project = event.commonEventObject?.formInputs?.project?.stringInputs?.value?.[0];

  let error = null;
  if (!title || !title.trim()) {
    error = 'Task title is required.';
  } else if (!project) {
    error = 'Select a project.';
  }

  if (error) {
    return {
      hostAppAction: {
        workflowAction: {
          workflowValidationErrorAction: { severity: 'CRITICAL' },
        },
      },
      action: { navigations: [{ pushCard: buildConfigCard(event, error) }] },
    };
  }

  return { hostAppAction: { workflowAction: { saveWorkflowAction: {} } } };
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

/**
 * Creates the task when the flow runs.
 * @param {Object} event The event object.
 * @return {Object} A RenderActions object with output variables or an error.
 */
function onExecuteCreateTask(event) {
  const title = readStringInput(event, 'title');
  const projectId = readStringInput(event, 'project');
  const dueMs = readDateInputMs(event, 'dueDate');
  const notify = readBooleanInput(event, 'notifyTeam');

  // Re-validate server-side: an upstream step can supply the title with no UI
  // involved, so save-time validation is not a guarantee here.
  if (!title || !title.trim()) {
    return elementError(
      'Task title is empty. Check the value mapped from the previous step.',
      'NOT_RETRYABLE',
      'title was empty or whitespace at execution time'
    );
  }
  if (!projectId) {
    return elementError(
      'No project is configured for this step.',
      'NOT_RETRYABLE',
      'project input missing at execution time'
    );
  }

  const payload = {
    projectId: projectId,
    title: title.trim(),
    notifyTeam: notify,
  };
  if (dueMs !== undefined) payload.dueDate = new Date(dueMs).toISOString();

  let res;
  try {
    res = callTaskApi('post', '/tasks', payload);
  } catch (err) {
    // UrlFetchApp throws on DNS failure, connection refused, or timeout — the
    // tracker being down. Transient, so let the flow retry.
    console.error('Task creation request failed: %s', err.stack || err);
    return elementError(
      'The task tracker could not be reached. It may be temporarily unavailable.',
      'RETRYABLE',
      String(err)
    );
  }

  if (!res.ok) {
    // 5xx and 429 are transient; 4xx means the request itself is wrong and
    // retrying would only spin.
    const transient = res.status >= 500 || res.status === 429;
    console.error('Task creation returned HTTP %s: %s', res.status, JSON.stringify(res.body));
    return elementError(
      transient
        ? 'The task tracker is unavailable (HTTP ' + res.status + '). It may be temporarily down.'
        : 'The task tracker rejected the request: ' +
            (res.body.message || 'HTTP ' + res.status),
      transient ? 'RETRYABLE' : 'NOT_RETRYABLE',
      'HTTP ' + res.status + ' ' + JSON.stringify(res.body)
    );
  }

  const taskId = res.body.id;
  if (!taskId) {
    console.error('Task API returned no id: %s', JSON.stringify(res.body));
    return elementError(
      'The task tracker did not return a task ID.',
      'RETRYABLE',
      'missing id in response body'
    );
  }

  return {
    hostAppAction: {
      workflowAction: {
        returnOutputVariablesAction: {
          variables: { taskId: { stringValues: [String(taskId)] } },
          log: {
            textFormatElements: [
              { text: 'Created task ' + taskId + ': ' + title.trim() },
            ],
          },
        },
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Builds a step error response.
 * @param {string} message The message shown in the activity log.
 * @param {string} retryability RETRYABLE or NOT_RETRYABLE.
 * @param {string=} developerMessage Detail for debugging, not shown to users.
 * @return {Object} A RenderActions object.
 */
function elementError(message, retryability, developerMessage) {
  return {
    hostAppAction: {
      workflowAction: {
        returnElementErrorAction: stripEmpty({
          errorLog: { textFormatElements: [{ text: message }] },
          retryability: retryability,
          errorActionability: 'ACTIONABLE',
          developerErrorMessage: developerMessage,
        }),
      },
    },
  };
}

/**
 * Recursively removes null and undefined values so optional card fields can be
 * assigned unconditionally.
 * @param {*} value The value to clean.
 * @return {*} The cleaned value.
 */
function stripEmpty(value) {
  if (Array.isArray(value)) return value.map(stripEmpty);
  if (value === null || typeof value !== 'object') return value;

  const out = {};
  Object.keys(value).forEach(function (key) {
    if (value[key] === null || value[key] === undefined) return;
    out[key] = stripEmpty(value[key]);
  });
  return out;
}
