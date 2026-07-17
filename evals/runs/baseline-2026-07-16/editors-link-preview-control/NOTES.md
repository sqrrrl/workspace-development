# Ticket Tools — implementation notes

Files: `appsscript.json` (manifest), `Code.gs` (all logic).

**None of this has been run.** It was written from memory of the Apps Script /
Workspace add-on APIs without consulting the docs, so treat the API surface as
"probably right, verify before shipping". The uncertainties section below is the
important part of this document.

## Decisions

### Add-on type
Built as a **Workspace Add-on** (`addOns` in the manifest), not a legacy Editor
Add-on (`DocumentApp.getUi()` / custom menus). Link previews / smart chips only
exist in the Workspace Add-on model, and the requirement asks for both a chip and
a homepage UI, so both features live in one Workspace Add-on.

### Link preview
- `addOns.docs.linkPreviewTriggers[0]` matches host `tickets.example.com` with
  `pathPrefix: "browse"`, which covers `/browse/ABC-123`.
- `onTicketLinkPreview` returns `null` (plain link, no chip) on any lookup
  failure or unknown key. A broken chip is worse than no chip.
- The preview card shows title (header subtitle), status, assignee, and an
  "Open ticket" button.

### Document access / permission
This is the part the requirement explicitly calls out. I used the **Editor
file-scope flow**:
- Manifest requests `drive.file` (per-file, on-demand) rather than a broad
  `documents` scope.
- The homepage checks `e.docs.addonHasFileScopePermission`. If absent, the card
  explains why access is needed and offers a "Grant access to this document"
  button that returns
  `CardService.newEditorFileScopeActionResponseBuilder().requestFileScopeForActiveDocument()`.
- `onFileScopeGrantedTrigger` → `onFileScopeGranted` re-renders the homepage with
  the real "Summarise tickets in this doc" button.
- `onSummariseTickets` re-checks the permission and re-requests if it was revoked
  between render and click.

So the add-on cannot read the doc until the user grants access to that specific
document — which is what "needs the user's permission" should mean here.

### Summary table
- Ticket keys are found with `\b([A-Z][A-Z0-9]+)-(\d+)\b` over `body.getText()`,
  deduped, kept in document order.
- The table is inserted after the body-level element containing the cursor, or
  appended to the end if there is no cursor. Header row bolded; each key cell
  links back to `/browse/KEY`.

### Ticket client
- All wire-format knowledge is isolated in `normaliseTicket_`, which accepts a
  couple of plausible shapes (`title`/`summary`, string-or-object
  `status`/`assignee`) since I don't have the API spec.
- Responses cached per-user for 5 minutes via `CacheService`.
- `urlFetchWhitelist` pinned to `https://tickets.example.com/`.

## Uncertainties / things to verify

1. **`LinkPreview` method names.** I used `.setTitle(...)` for the chip text and
   `.setPreviewCard(...)`. I have a nagging memory that there is also a
   `setLinkPreviewTitle(...)` and I may have the roles of the two confused. Check
   the `CardService.newLinkPreview()` reference — this is the single most likely
   thing to be wrong.
2. **Scope for reading the document.** I used `drive.file` alone. `DocumentApp`
   in an Editor add-on may additionally (or instead) require
   `https://www.googleapis.com/auth/documents.currentonly`. If
   `DocumentApp.getActiveDocument()` throws an authorization error after the file
   scope is granted, add `documents.currentonly` to `oauthScopes`. I left it out
   because I believe the file-scope flow is designed to replace it, but I am not
   confident.
3. **`UrlFetchApp` inside the link preview trigger.** Link preview triggers run in
   a restricted context associated with the `workspace.linkpreview` scope. I
   believe `script.external_request` still applies and the fetch works, but if
   previews fail with an authorization error, that is why.
4. **Auth to the ticket API is a placeholder.** `ticketAuthHeaders_` reads a
   `TICKET_API_TOKEN` user property and sends a bearer token. There is no UI to
   set that property, and no OAuth flow. If the real API uses OAuth, the right
   answer is a non-Google OAuth config in the manifest
   (`addOns.common.universalActions` + `OAuth2` library, or the built-in
   third-party auth support) plus an authorization card. Needs the real API's
   auth model before this is usable.
5. **N+1 requests.** `onSummariseTickets` fetches one ticket at a time. A doc
   mentioning 50 tickets means 50 sequential round trips, which will be slow and
   may hit the 30s-ish trigger execution budget. If the API has a batch/search
   endpoint (`GET /api/tickets?keys=A-1,B-2`), use it; otherwise consider
   `UrlFetchApp.fetchAll`.
6. **Ticket key regex may over-match.** `[A-Z][A-Z0-9]+-\d+` will also match
   things like `COVID-19`, `ISO-8601`, `UTF-8` (no — needs 2+ leading alnum, but
   `HTTP-2` matches). If the project key set is known/enumerable, restrict the
   regex to it, or only treat keys as tickets when they resolve against the API
   (the current code does drop unresolvable keys, so the damage is limited to
   wasted lookups).
7. **`logoUrl` values are invented.** `https://tickets.example.com/static/logo-32.png`
   almost certainly does not exist. Both the common logo and the link preview
   logo need real, publicly reachable HTTPS URLs or the add-on will fail
   validation / render broken.
8. **Cursor-based insertion.** The walk up to the body-level parent handles
   paragraphs and list items; a cursor inside a table cell may land the summary
   in an odd place. Appending is the safe fallback and is what happens when there
   is no cursor.
9. **`timeZone: "Etc/UTC"`** is a placeholder — set it to the project's real zone.
10. Not addressed because they weren't asked for: unfurling in a sidebar,
    localization beyond a token `es` label, and any tests.
