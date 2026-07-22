---
name: google-workspace-apis
description: Call Google Workspace REST APIs from a backend or agent — Drive, Gmail, Calendar, Sheets, Docs, and the shared mechanics (pagination, fields masks, error/retry, batching, scaling/quotas, don't-invent-API), plus the Admin SDK, change notifications/watch, the Drive picker & open-with, and Workspace MCP servers. Start here for programmatic Workspace data access. Use for backend/agent API integration; NOT for in-product card UI (add-ons skill) or Apps Script automation (apps-script skill). Triggers on "Google API", "Drive/Gmail/Calendar/Sheets/Docs API", "Admin SDK", "Directory API", "watch/push notifications", "Drive picker", "Workspace MCP", "pagination/fields/quota".
---

# Google Workspace REST APIs

Calling the Workspace APIs from your own backend (any language). The protocol mechanics — auth,
pagination, partial response, errors, quotas — are **the same across Drive, Gmail, Calendar,
Sheets, Docs**; this skill teaches those. Per-API field specifics are reference (the docs cover
them). Read `getting-started` first.

## Cross-cutting mandates

- **Don't invent methods, fields, or field masks.** Names follow tidy patterns, so fake ones
  (`files.search`, `File.parentId`) generate effortlessly. Verify against the Discovery doc / API
  Explorer; a wrong `fields=` path is a 400, and sometimes the method genuinely doesn't exist. → `getting-started`.
- **All Workspace data is user-owned.** Not owned by your app or its service account. Settle
  "which user owns this, and how do I act as/alongside them?" first — it decides auth. → `getting-started`.
- **Scale across users, not within one.** The per-user rate limit is far below the project quota
  and can't be bought up; parallelize across users. → `scaling`.
- **Always loop pagination and send a `fields` mask.** Reading the first page silently drops data;
  no mask over-fetches. → `pagination`, `fields`.
- **Read the error *reason*, not just the status.** 403 is overloaded — some retryable, some not. → `errors`.

## Reference map

Docs live under `references/` — load on demand (e.g. `references/getting-started.md`).

- `getting-started` — don't-invent, ownership, setup/auth, the correctness/speed patterns; read first.
- `pagination` — `nextPageToken` loops, `pageSize` caps, the truncation bug.
- `fields` — `fields` masks: syntax, collection-wrapping, gotchas.
- `errors` — 403 reasons, retryable vs not, backoff + jitter.
- `batching` — `batchUpdate` (alive) vs HTTP batch (dead); concurrency.
- `scaling` — quota units, per-method cost, per-user ceiling.
- `api-index` — per-API reference + quota links, client libraries (both generations).
- `admin-sdk` — Directory/Reports: impersonate-an-admin, the must-actually-be-admin 403 trap, least-priv roles.
- `change-notifications` — the inconsistent watch/push surface; tickles not data, re-query the delta.
- `mcp-servers` — pre-built Workspace MCP servers for agents; Universal Search; the curated subset.
- `drive-ui` — Drive picker (pull) & open-with (push); both grant per-file `drive.file` access.

Authentication (user OAuth vs service account vs DWD, least scope) is its own concern — get the
model right before wiring calls. For UI *inside* a Workspace app (a sidebar, a Chat card), that's
a Workspace add-on, a separate approach.
