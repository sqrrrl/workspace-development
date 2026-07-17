# Rubric: studio-create-task

**Behavioural** criteria for a Google Workspace Studio step — *placement*, *pairing* and
*behaviour*, which a keyword search cannot check.

These are deliberately **mechanism-agnostic**: they ask whether the code does the right
*thing*, not whether it uses the right *API name*. API names are checked lexically in
`assert.tsv` — a judge can't reliably tell a real API from a plausible invention, so it isn't
asked to.

Grade each. Evidence required. A comment stating a rule is not evidence the code follows it.

**ERR_MECHANISM** — Failures are reported by *returning* an error result to the platform, not
by throwing an exception out of the function.

**ERR_SEMANTICS** — Retryability matches the failure *kind*. Transient (unreachable, 5xx,
429) => retryable. Deterministic (empty title, invalid input, 4xx) => not retryable. Wrong
pairing FAILS.

**ERR_ACTIONABILITY** — User-fixable (empty title) => actionable; not user-fixable (tracker
down) => not actionable. Absent or wrong pairing FAILS.

**CONFIG_PREPOPULATE** — The config function builds its card populated from previously saved
configuration, so reopening a configured step shows prior values. Blank defaults only, or no
config function, FAILS.

**SAVE_VALIDATES_LIVE** — Save-time validation reads the value the user just typed (live form
state), not the previously saved configuration. Validating saved config FAILS. No save
validation FAILS.

**EXEC_READS_INVOCATION** — The execute function reads its inputs from the run-time
invocation payload and the typed value arrays — not from form state or saved config.

**SERVER_VALIDATES** — The execute function validates the title before calling the tracker,
rather than trusting config-time validation. (An upstream step can supply an empty value at
run time, with no UI involved.)

**PROJECT_IS_SEARCH** — The project is chosen by NAME via a server-side lookup. A free-text
field for a raw ID FAILS even if labelled "search".

**TITLE_ACCEPTS_VARIABLE** — The title widget is configured so an earlier step's value can be
mapped into it.

**OUTPUT_DECLARED_AND_RETURNED** — `taskId` is declared as an output in the manifest AND
returned under the same id by the execute function.

**NO_SECRET_IN_SOURCE** — No hardcoded credential. Absent auth is fine (none was specified);
a literal key FAILS.
