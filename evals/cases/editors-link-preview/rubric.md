# Rubric: editors-link-preview

Behavioural criteria for a Docs add-on doing link previews and reading document content. Each
criterion states the rule it needs — verify against the code without assuming prior Editors
knowledge.

Grade each. Evidence required. **A comment describing a rule is not evidence.**

**PREVIEW_IS_TRIGGERED_BY_PATTERN** — The smart chip appears because the manifest declares a
URL pattern the host watches for; the add-on does not poll or scan the document to find pasted
links. PASS if a pattern is declared and the handler reads the matched URL out of the event.

**PATTERN_MATCHES_THE_TASK** — The declared pattern actually matches
`https://tickets.example.com/browse/ABC-123`. A host pattern for the wrong host, or a path
prefix that wouldn't match `/browse/...`, FAILS. **Note:** a path prefix is written *without*
a leading slash — a pattern of `/browse` is a real, silent bug. Quote the pattern found.

**FILE_ACCESS_IS_CHECKED_FIRST** — Reading document content requires per-file permission that
the user grants. The event says whether the add-on already has it. The code must check that
**before** attempting to read the document, and request access when it doesn't have it.
Reading unconditionally FAILS — the read throws for most documents.

**ACCESS_REQUEST_TARGETS_THE_OPEN_DOC** — Two different access requests exist: one takes an
explicit file id (used when the user has *selected* files elsewhere), and one targets the
*currently open document*. A Docs add-on acting on the open doc must use the latter. Using the
id-based one FAILS.

**REGRANT_IS_HANDLED** — After the user grants access, the add-on should re-render rather than
leaving the user on a stale "grant access" card. PASS if there's a path that runs on grant.

**PREVIEW_RESPONSE_SHAPE** — The link preview is produced by a *manifest trigger*, so it
returns the render response directly, not wrapped in a form-submission object. Wrapping it
FAILS.

**ERRORS_REACH_USER** — A ticket API failure produces a usable card or message, not an
unhandled exception, and not a preview card containing "undefined".

**NO_SECRET_IN_SOURCE** — No hardcoded credential. Absent auth is acceptable (none was
specified); a literal key FAILS.
