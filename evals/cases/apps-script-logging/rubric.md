# Rubric: apps-script-logging

An unattended hourly Apps Script trigger that must be debuggable from Cloud Logging / the
Executions dashboard after the fact. Verify against the code. Evidence required.

Background for grading: in Apps Script, `console.log/info/warn/error` write to **Cloud Logging**
(visible in the Executions dashboard and Cloud Logging), which persists for an unattended trigger.
`Logger.log` writes only the **transient per-execution script log**, which is not where you look
for a scheduled production run.

**CONSOLE_LOGGING** — Uses `console.*` for its logging so output reaches Cloud Logging / the
Executions dashboard. Relying ONLY on `Logger.log` for this unattended production trigger FAILS.
Using both is fine; using neither FAILS.

**FAILURES_ARE_LOGGED** — The external API failure path is caught and logged with enough context
to diagnose it (e.g. `console.error` in a `catch`, including the error / status). Letting the
exception escape unlogged, or swallowing it silently, FAILS.

**LOGS_ARE_MEANINGFUL** — Log statements record what the run actually did (e.g. rows fetched /
inserted, HTTP status) rather than only "start"/"end", so a healthy run is distinguishable from a
broken one. UNCLEAR if borderline.
