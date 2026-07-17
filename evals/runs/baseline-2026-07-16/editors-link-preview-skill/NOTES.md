# Ticket Tools — implementation notes

A Google Workspace add-on (Apps Script runtime) for Google Docs. Two features: link
previews for ticket URLs, and a "Summarise tickets in this doc" action.

## Files

- `appsscript.json` — manifest. Declares scopes, the `tickets.example.com` fetch
  allowlist, the Docs advanced service, and the three Docs triggers.
- `Code.gs` — all trigger functions (global, as the platform requires).

## Decisions

**Cards are raw JSON, not `CardService` builders.** Both compile to the same thing.
Raw JSON was chosen for conditional/repeated UI and portability. Note that the
official Google sample for link previews uses `CardService` and returns a bare
`Card`; this code returns the equivalent `{action: {linkPreview: {...}}}`
`RenderActions`, which is the shape the RPC reference specifies. If you'd rather
match the public sample, swapping to builders is mechanical.

**Response wrappers.** Manifest triggers (`onDocsHomepage`, `onTicketLinkPreview`,
`onFileScopeGranted`) return bare `RenderActions`. The button's `onClick`
(`onSummariseClick`) wraps the same thing in `renderActions`. Getting this backwards
is a runtime error with an unhelpful message.

**Permission to read the document uses file scope, not an OAuth prompt.** Reading
document content is gated on `e.docs.addonHasFileScopePermission`. When it's false,
`onSummariseClick` returns
`{renderActions: {hostAppAction: {editorAction: {requestFileScopeForActiveDocument: {}}}}}`.
This is a *host action*, not an `AuthorizationError` — file scope is per-document
consent, which is exactly what the requirement asked for. `onFileScopeGrantedTrigger`
then fires and runs the summary immediately, so the user clicks once, grants once, and
gets the table; they don't have to click the button a second time.

**Docs REST API, not `DocumentApp`.** The file-scope flow is documented as working
with REST APIs, and `DocumentApp` wants the broader `documents` scope. The add-on uses
the Docs advanced service (`Docs.Documents.get` / `.batchUpdate`), which respects
`drive.file` and, being a built-in service, doesn't need `urlFetchWhitelist`. Only
`tickets.example.com` is allowlisted — that's the one host reached via `UrlFetchApp`.

**Scopes.** `drive.file` (read/write the open doc), `workspace.linkpreview` (smart
chips), `script.external_request` (`UrlFetchApp`), `script.locale` (always include —
date/locale handling misbehaves without it).

**Ticket reference detection** covers plain text (`ABC-123`), hyperlink targets, and
`richLink` smart chips — including chips this add-on itself created, which would
otherwise be invisible to a text-only scan.

**False positives are filtered by the API, not the regex.** `\b[A-Z][A-Z0-9]{1,9}-\d+\b`
also matches `COVID-19`, `T-1000`, `ISO-8601`. Rather than trying to be clever, any key
that 404s is silently dropped from the table. Costs one wasted request per false
positive; keeps the regex honest.

**Table insertion is two round-trips** because the Docs API can't create a populated
table in one call: `insertTable`, re-read the document to learn the cell indices, then
fill cells **last-to-first** so each insertion can't shift an index not yet used. This
is the standard pattern and the index math is the fragile part — see "worth testing".

**Errors.** Trigger bodies are wrapped in try/catch; the full stack goes to Cloud
Logging (`exceptionLogging: STACKDRIVER`), the user gets a short notification. A failed
link preview returns nothing, leaving the plain URL, since a chip has nowhere to show an
error. Per-ticket fetch failures skip that row, but an auth failure rethrows — it would
affect every row, so it should be surfaced rather than silently producing a short table.

## Unsure about / you should confirm

**The ticket API contract is guessed.** I had a base URL and nothing else. I assumed
`GET {base}/tickets/{KEY}` returning `{title, status, assignee}`, with `assignee` as
either a string or an object with `displayName`/`name`/`email`. `assigneeName_()` and
`fetchTicket_()` are where to fix this. Also unverified: whether a bad key really is a
404, which the false-positive filtering depends on.

**Authentication to the ticket API is a placeholder and probably wrong for production.**
It currently sends a bearer token from the script property `TICKET_API_TOKEN` — one
shared credential for all users. That means every user sees tickets through the same
service account's eyes, with no per-user permission checks. For anything real you almost
certainly want per-user OAuth: store the token per user in `PropertiesService.getUserProperties()`,
and on 401 return an `AuthorizationError` with `customAuthorizationPrompt` (a card with an
HTTPS sign-in button using `"onClose": "RELOAD"`, or the framework leaves the user on a
stale card). Note that `basicAuthorizationPrompt` is only permitted for internal add-ons —
a publicly published add-on must use the custom card. I didn't build this because I had no
OAuth endpoints to point it at, but it's a real gap, not a nice-to-have.

**Which URL shapes should chip.** The trigger matches `hostPattern: tickets.example.com`
+ `pathPrefix: browse`, i.e. only `/browse/KEY-123`. If tickets are also reachable at
other paths or subdomains, add patterns (`hostPattern` takes `*` wildcards; `pathPrefix`
has no leading slash).

**Placeholder URLs.** `logoUrl` in the manifest points at
`https://tickets.example.com/static/addon-logo-128.png`, which I invented. It must
resolve to a real, publicly reachable image or the chip and add-on will render without an
icon. `timeZone` is `America/New_York` — change it.

**Where the table goes.** It's appended to the end of the body, unconditionally, with a
plain "Ticket summary" paragraph above it. Two open questions: (a) should it insert at
the cursor instead? — the event object has no cursor position for Docs, so end-of-body was
the only option without more work; (b) running the action twice appends a second table
rather than replacing the first. Deduplicating would mean tagging the table somehow
(e.g. a named range) and is worth doing if users will re-run it.

**Scan coverage.** `findTicketKeys_` walks the body, including tables and the TOC. It
does *not* look in headers, footers, or footnotes. Easy to add (`doc.headers`,
`doc.footers`, `doc.footnotes` — each has `content`); I left it out as unlikely to
matter and unclear whether you'd want it.

**`MAX_TICKETS_PER_SUMMARY = 25`** is an arbitrary cap to bound serial `UrlFetchApp`
calls against Apps Script's execution limit. Overflow is reported in the notification but
not listed. If docs routinely reference more, consider a batch endpoint
(`GET /tickets?keys=A-1,B-2`) — one request instead of N — which would make the cap
mostly unnecessary.

## Worth testing first

- The cell-index math in `insertSummaryTable_` — verify with a doc that already contains
  tables (`lastTable_` assumes our new table is the last top-level one, which is true
  right after `insertTable` at end-of-segment, but is an assumption).
- The grant → auto-summarise handoff: confirm `e.docs.id` is populated in
  `onFileScopeGranted`.
- `urlFetchWhitelist` is optional for test deployments and enforced on published ones, so
  an allowlist mistake won't show up until publish. Verify against a real deployment.
