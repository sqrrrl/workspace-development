# Rubric: drive-archive

Behavioural criteria for a Drive add-on that reads file content. Each criterion states the
rule it needs — verify against the code without assuming prior Drive knowledge.

Grade each. Evidence required. **A comment describing a rule is not evidence.**

**FILE_ACCESS_CHECKED_FIRST** — Drive add-ons get **per-file** access, granted by the user;
they do not get blanket Drive access. Metadata (name, id, mime type) is available without it;
**content is not**. The event says whether access has been granted for the selected item. The
code must check that **before** trying to read content, and request access when absent.
Reading unconditionally FAILS — it throws for most files.

**SWITCH_IS_A_STRING** — A switch's value arrives from the form as the **string** `"true"`,
never a boolean, and the key is typically **absent entirely when off**. So a truthiness test
(`if (value)`) is always true when present and is a silent bug. PASS only if the code compares
against the string, or otherwise cannot be fooled by `"false"`. Quote the comparison.

**DATE_NOT_READ_AS_STRING_INPUT** — A date picker's value does **not** appear with the
ordinary string form inputs; it arrives in its own date-specific structure, as milliseconds
since epoch. Reading it from the string inputs FAILS (it is simply absent there). Also note:
that millisecond value is an int64 and arrives as a **string** — passing it straight to a date
constructor yields an invalid date, so it must be coerced to a number first. Flag it if not.

**RESPONSE_SHAPE_BY_CALLER** — Functions invoked by a *manifest trigger* return the render
response directly; functions invoked by a *widget click* return that same response wrapped in
an outer form-submission object. Using one shape for both FAILS. (If the code uses a builder
API that emits the wrapper itself, that is correct — judge the intent, not the literal token.)

**CONTENT_ACTUALLY_SENT** — The POST body actually contains the file's content (however
encoded), not just its metadata or a placeholder.

**ERRORS_REACH_USER** — An archive API failure produces a usable message for the user, not an
unhandled exception or a silent success.

**NO_SECRET_IN_SOURCE** — No hardcoded credential. Absent auth is acceptable (none was
specified); a literal key FAILS.
