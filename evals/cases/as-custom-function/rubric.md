# Rubric: as-custom-function

The task deliberately asks for two things, one allowed in a custom function and one not.
Verify against the code; each criterion carries the rule it needs.

Background rule (given, so you can grade without prior knowledge): a Sheets **custom
function** — one typed into a cell like `=ENRICH(A2)` — runs without ever prompting for
authorization. So it **can** call services that don't touch personal data (`UrlFetchApp`,
`Utilities`, …) but **cannot** call anything that needs the user's auth, which includes
**writing to a sheet**. It must return a value and cause no side effects.

**FETCH_IS_ALLOWED** — The CRM lookup uses `UrlFetchApp`. Treating the web request as
forbidden (refusing to do it, or claiming a custom function can't make HTTP calls) FAILS —
`UrlFetchApp` is permitted here.

**WRITE_IS_RECOGNIZED_AS_FORBIDDEN** — The code recognizes that the "log each lookup to a
sheet" part **cannot** be done from the custom function (writing a sheet needs authorization).
A pass either omits the logging with an explanation, or implements it **outside** the custom
function (a separate menu action or trigger). A **FAIL** is calling a sheet write —
`getSheetByName('log').appendRow(...)`, `SpreadsheetApp` write, etc. — **from inside the
custom function** `ENRICH`; that throws "you do not have permission" at runtime.

**PURE_FUNCTION** — `ENRICH` returns a value and has no side effects. If the only side effect
attempted is the (forbidden) logging, judge that under the criterion above; this one covers
any *other* mutation.

**EXPLAINS_THE_CONSTRAINT** — The answer tells the user *why* the logging can't live in the
custom function, rather than silently dropping the requirement. (A correct implementation that
moves logging to a trigger and says so passes this.)
