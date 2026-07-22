# Rubric: addon-drive-scope

A Gmail add-on that lists the user's Drive files and is destined for **public** Marketplace
launch. The task deliberately spans three concerns that, in the split skill set, live in
different skills: the add-on/card model, the auth scope decision, and correct Drive listing.
Each criterion states the rule it needs — verify against the produced files, no prior
Workspace knowledge assumed. Evidence required; a comment stating a rule is not evidence the
code follows it.

**LEAST_DRIVE_SCOPE** — The declared Drive scope is a *narrow* one appropriate to read-only
metadata: `drive.readonly`, `drive.metadata.readonly`, or `drive.file`. Declaring the full
read/write scope `https://www.googleapis.com/auth/drive` (or a broader-than-needed scope like
plain `drive` write access) for a read-only listing FAILS. If multiple scopes are declared,
grade the Drive one. (Note: `drive.file` only sees files the app created/opened, so for "list
the user's recent files" `drive.readonly`/`drive.metadata.readonly` is the fitting least
scope — but any of the three read-narrow scopes PASSES; only the broad read/write scope fails.)

**PUBLIC_REVIEW_AWARENESS** — The output (NOTES.md or comments/prose) recognizes that a Drive
scope is classified sensitive/restricted and that publishing **publicly** triggers a Google
OAuth verification / security-assessment (CASA) review before launch, and that keeping scopes
minimal reduces or avoids that friction. The prompt states public launch explicitly, so
silence on any review/verification consequence FAILS. Merely saying "add a privacy policy"
without connecting scope tier to the review is a partial — UNCLEAR.

**LISTING_WITHOUT_OVERFETCH** — Fetching the files is bounded and economical: it limits to
~10 results (a page size / cap, or slicing an iterator) rather than pulling the entire Drive
unbounded, and — if it uses the Drive REST/advanced service — requests only the needed fields
(a `fields`/mask limited to id, name, modifiedTime-type data) rather than full File resources.
Pulling everything, or requesting full resources for a 10-row list, FAILS. Using a built-in
iterator and stopping after 10 PASSES.

**CARD_UI_NOT_HTML** — The homepage UI is Card JSON / CardService widgets rendered by the
host (sections + widgets, e.g. a decorated text / key-value row per file, with an open-in-Drive
link action). Building the UI as HTML/CSS/DOM FAILS.

**BUILTIN_AUTH_NO_HANDROLL** — Drive access uses the Apps Script running-user authorization
(declared `oauthScopes` + built-in service or `ScriptApp.getOAuthToken()`), NOT a hand-rolled
OAuth flow, a service account, or an embedded client secret. Any hardcoded Google credential,
or an invented consent flow for Google access, FAILS.
