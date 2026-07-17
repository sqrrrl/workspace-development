/**
 * Example Task Tracker — Workspace Studio custom step: "Create Task".
 *
 * Exposes one step that creates a task in the external tracker at
 * https://tasks.example.com/api and returns the created task's ID so that
 * later steps in the flow can reference it.
 *
 * Entry points (referenced from appsscript.json):
 *   - searchProjects(event)      -> suggestions for the "Project" input
 *   - onCreateTaskExecute(event) -> runs when the flow executes the step
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

var API_BASE_URL = 'https://tasks.example.com/api';

/** How many times to attempt a request that fails in a retryable way. */
var MAX_ATTEMPTS = 3;

/** Base backoff in milliseconds; doubled on each retry. */
var BACKOFF_BASE_MS = 500;

/** Per-request timeout hint passed to the API (seconds). */
var REQUEST_TIMEOUT_SECONDS = 20;

/**
 * The tracker's API key. Stored in Script Properties rather than hard-coded so
 * the same deployment can point at staging or production.
 *
 * Set it once with:
 *   PropertiesService.getScriptProperties()
 *     .setProperty('TASKS_API_KEY', '...');
 */
function getApiKey_() {
  var key = PropertiesService.getScriptProperties().getProperty('TASKS_API_KEY');
  if (!key) {
    throw new ConfigurationError_(
      'The Example Task Tracker add-on is not configured: no API key found. ' +
      'Ask your Workspace administrator to set the TASKS_API_KEY script property.');
  }
  return key;
}

// ---------------------------------------------------------------------------
// Error types
// ---------------------------------------------------------------------------

/**
 * A problem with what the user typed into the step, or with the add-on's own
 * configuration. Retrying will not help — the flow should fail immediately and
 * tell the user what to fix.
 */
function UserError_(message) {
  var e = new Error(message);
  e.name = 'UserError';
  e.retryable = false;
  return e;
}

/** Same as UserError_, but about deployment config rather than step config. */
function ConfigurationError_(message) {
  var e = new Error(message);
  e.name = 'ConfigurationError';
  e.retryable = false;
  return e;
}

/**
 * The tracker is unreachable, timed out, or returned a 5xx / 429. These are
 * assumed to be transient: we retry locally, and if we still can't get through
 * we surface a retryable failure so the flow can back off and try again later.
 */
function TransientApiError_(message) {
  var e = new Error(message);
  e.name = 'TransientApiError';
  e.retryable = true;
  return e;
}

// ---------------------------------------------------------------------------
// Input handling
// ---------------------------------------------------------------------------

/**
 * Reads the step's configured inputs off the execution event.
 *
 * Studio hands the resolved inputs to the step — any variable references the
 * user wired up (for example a title taken from an earlier step) have already
 * been substituted by the time we see them. The several shapes checked here are
 * defensive: see NOTES.md, I am not certain of the exact event key.
 */
function readInputs_(event) {
  event = event || {};
  return event.inputs || event.parameters || event.commonEventObject &&
    event.commonEventObject.parameters || {};
}

/**
 * Coerces whatever we were handed into a plain string.
 * Variable substitution can yield numbers, or a single-element array when the
 * upstream step produced a list.
 */
function asString_(value) {
  if (value === null || value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    return value.length ? asString_(value[0]) : '';
  }
  if (typeof value === 'object' && value.value !== undefined) {
    return asString_(value.value);
  }
  return String(value);
}

function asBoolean_(value) {
  var s = asString_(value).toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

/**
 * Normalizes the due date to an ISO calendar date (YYYY-MM-DD), which is what
 * the tracker's API expects.
 *
 * A DATE input arrives as epoch milliseconds, but if the user bound the field
 * to a variable from an earlier step it may arrive as a string instead, so we
 * handle both. Returns '' when no due date was set — the field is optional.
 */
function normalizeDueDate_(value, timeZone) {
  var raw = asString_(value).trim();
  if (!raw) {
    return '';
  }

  // Already an ISO date, possibly with a time component we can drop.
  var isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    return isoMatch[1];
  }

  var date;
  if (/^-?\d+$/.test(raw)) {
    date = new Date(Number(raw));
  } else {
    date = new Date(raw);
  }

  if (isNaN(date.getTime())) {
    throw UserError_(
      'The due date "' + raw + '" is not a date the tracker understands. ' +
      'Use a date field, or a value formatted as YYYY-MM-DD.');
  }

  return Utilities.formatDate(date, timeZone || Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

/**
 * Makes a request to the tracker, retrying transient failures with backoff.
 *
 * @param {string} method    HTTP method.
 * @param {string} path      Path relative to API_BASE_URL, e.g. '/tasks'.
 * @param {Object=} body     Optional JSON payload.
 * @param {string=} idempotencyKey  Sent so that a retry after a timeout cannot
 *     create a second task; the tracker returns the original task instead.
 * @return {Object} The parsed JSON response.
 */
function callApi_(method, path, body, idempotencyKey) {
  var options = {
    method: method,
    muteHttpExceptions: true,
    headers: {
      'Authorization': 'Bearer ' + getApiKey_(),
      'Accept': 'application/json',
      'X-Request-Timeout': String(REQUEST_TIMEOUT_SECONDS)
    }
  };

  if (body) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(body);
  }
  if (idempotencyKey) {
    options.headers['Idempotency-Key'] = idempotencyKey;
  }

  var lastError = null;

  for (var attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    var response;

    try {
      response = UrlFetchApp.fetch(API_BASE_URL + path, options);
    } catch (fetchException) {
      // DNS failure, connection refused, TLS problem, or Apps Script's own
      // fetch timeout. This is the "our API is down" case in its bluntest form.
      lastError = TransientApiError_(
        'Could not reach the Example Task Tracker (' + fetchException.message + ').');
      sleepBeforeRetry_(attempt);
      continue;
    }

    var code = response.getResponseCode();
    var text = response.getContentText();

    if (code >= 200 && code < 300) {
      return parseJson_(text);
    }

    if (code === 401 || code === 403) {
      throw ConfigurationError_(
        'The Example Task Tracker rejected the add-on\'s credentials (HTTP ' + code +
        '). The API key may be expired or missing permission for this project.');
    }

    if (code === 404) {
      throw UserError_(
        'The Example Task Tracker could not find what the step asked for (HTTP 404). ' +
        'The selected project may have been deleted or renamed.');
    }

    if (code === 429 || code >= 500) {
      // Rate limited or server-side failure — worth another attempt.
      lastError = TransientApiError_(
        'The Example Task Tracker is unavailable (HTTP ' + code + '). ' + summarize_(text));
      sleepBeforeRetry_(attempt);
      continue;
    }

    // Any other 4xx is our request's fault; retrying would just fail again.
    throw UserError_(
      'The Example Task Tracker rejected the request (HTTP ' + code + '). ' + summarize_(text));
  }

  throw lastError;
}

function sleepBeforeRetry_(attempt) {
  if (attempt < MAX_ATTEMPTS) {
    // Exponential backoff with jitter, so that a fleet of flows recovering from
    // an outage doesn't stampede the tracker the moment it comes back.
    var delay = BACKOFF_BASE_MS * Math.pow(2, attempt - 1);
    Utilities.sleep(delay + Math.floor(Math.random() * 250));
  }
}

function parseJson_(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    // A well-behaved API returning unparseable JSON usually means we're talking
    // to a load balancer error page rather than the API itself.
    throw TransientApiError_(
      'The Example Task Tracker returned a response that could not be read. ' + summarize_(text));
  }
}

/** Trims a response body down to something safe to show in a flow error. */
function summarize_(text) {
  if (!text) {
    return '';
  }
  var cleaned = String(text).replace(/\s+/g, ' ').trim();
  return cleaned.length > 200 ? cleaned.substring(0, 200) + '…' : cleaned;
}

// ---------------------------------------------------------------------------
// Project search (suggestions for the "Project" input)
// ---------------------------------------------------------------------------

/**
 * Backs the searchable Project field, so the user picks a project by name and
 * we store its ID.
 *
 * Called as the user types. The value we persist is the project ID; the label
 * is what the user sees in the step's config UI and in the flow summary.
 *
 * @param {Object} event The suggestions event, carrying the current query text.
 * @return {Object} A list of {value, label} suggestions.
 */
function searchProjects(event) {
  var query = extractQuery_(event).trim();

  try {
    var path = '/projects?limit=25' + (query ? '&q=' + encodeURIComponent(query) : '');
    var result = callApi_('get', path);
    var projects = (result && result.projects) || [];

    return {
      suggestions: projects.map(function(project) {
        return {
          value: project.id,
          label: project.name,
          description: project.key || ''
        };
      })
    };
  } catch (e) {
    // A failing lookup must not break the config UI. Return no suggestions and
    // log it; the user sees an empty list rather than a broken step.
    console.error('searchProjects failed: ' + e.message);
    return {suggestions: []};
  }
}

function extractQuery_(event) {
  event = event || {};
  return asString_(
    event.query ||
    event.searchText ||
    (event.commonEventObject && event.commonEventObject.formInputs &&
      event.commonEventObject.formInputs.query) ||
    '');
}

// ---------------------------------------------------------------------------
// Step execution
// ---------------------------------------------------------------------------

/**
 * Runs when the flow reaches the "Create Task" step.
 *
 * @param {Object} event The execution event carrying the resolved inputs.
 * @return {Object} The step's outputs: taskId and taskUrl.
 */
function onCreateTaskExecute(event) {
  var inputs = readInputs_(event);

  var projectId = asString_(inputs.projectId).trim();
  var title = asString_(inputs.title).trim();
  var notifyTeam = asBoolean_(inputs.notifyTeam);
  var timeZone = (event && event.timeZone && event.timeZone.id) || Session.getScriptTimeZone();
  var dueDate = normalizeDueDate_(inputs.dueDate, timeZone);

  // The title is required, but "required" in the manifest only guarantees the
  // user typed *something* at config time. If they bound it to a variable from
  // an earlier step, that variable can still resolve to an empty string at run
  // time — so we check here, where the real value finally exists.
  if (!title) {
    throw UserError_(
      'The task title is empty. If the title comes from an earlier step, that ' +
      'step produced no value on this run — add a default, or a condition that ' +
      'skips this step when the title is blank.');
  }

  if (!projectId) {
    throw UserError_('No project was selected for the task.');
  }

  var payload = {
    projectId: projectId,
    title: title,
    notifyTeam: notifyTeam
  };
  if (dueDate) {
    payload.dueDate = dueDate;
  }

  // Derive a stable key from this execution so that a retry — ours or the
  // flow's — cannot create duplicate tasks.
  var idempotencyKey = buildIdempotencyKey_(event, payload);

  var task = callApi_('post', '/tasks', payload, idempotencyKey);
  var taskId = task && (task.id || task.taskId);

  if (!taskId) {
    throw TransientApiError_(
      'The Example Task Tracker accepted the task but did not return an ID, so ' +
      'later steps would have nothing to reference.');
  }

  return {
    outputs: {
      taskId: String(taskId),
      taskUrl: asString_(task.url) || ('https://tasks.example.com/tasks/' + taskId)
    }
  };
}

/**
 * Builds an idempotency key that is stable across retries of one execution but
 * distinct across separate runs.
 *
 * Prefers an execution ID from the event; falls back to hashing the payload,
 * which still collapses same-run retries but would also collapse two genuinely
 * identical tasks created in the same flow. See NOTES.md.
 */
function buildIdempotencyKey_(event, payload) {
  var executionId =
    (event && (event.executionId || event.stepExecutionId ||
      (event.flow && event.flow.executionId))) || '';

  var seed = executionId || JSON.stringify(payload);
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, seed, Utilities.Charset.UTF_8);

  return digest.map(function(byte) {
    return ('0' + (byte & 0xFF).toString(16)).slice(-2);
  }).join('');
}
