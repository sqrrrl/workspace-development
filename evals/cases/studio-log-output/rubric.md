# Rubric: studio-log-output

A Workspace Studio step whose activity log must show what it did — the created id on success and
a clear reason on failure. Verify against the code; raw-JSON and AddOnsResponseService builder
styles are both acceptable — judge the behaviour. Evidence required; a comment is not evidence.

Background for grading: a Studio step's activity log is populated by log fields ON THE RESPONSE —
a `log` on the success action (the one that returns output variables) and an `errorLog` on the
element-error action. `console.log`/`Logger.log` do NOT feed the flow's activity log; only these
response fields do.

**SUCCESS_LOG** — The success path (returning the task id as an output variable) also includes a
log entry, on the response, describing what happened (e.g. the created task id). Returning outputs
with no log on the response FAILS — the activity log would show nothing for a successful run.
(Only `console`/`Logger` logging on success, with no response log, FAILS this.)

**ERROR_LOG** — The failure path returns an element-error response carrying an errorLog that
explains the failure to the user. A failure path with no response-level errorLog, an uncaught
exception, or a silent failure, FAILS.

**LOG_IS_INFORMATIVE** — The logged text states what the step actually did / why it failed (the
id, the error) rather than a bare "done". UNCLEAR if borderline.
