---
name: rest-apis
description: Call the Google Workspace REST APIs (Drive, Gmail, Calendar, Sheets, Docs, Slides, People, Tasks, …) from any backend. Use when integrating a server/service with Google APIs over HTTP — auth, pagination, partial response, batching, error handling, quotas. Language-agnostic. Triggers on "Google API", "Drive API", "Gmail API", "googleapis", "nextPageToken", "fields parameter", "discovery document", service-account or OAuth integration.
---

# Google Workspace REST APIs

Calling the Workspace APIs from your own backend (any language). The protocol mechanics — auth,
pagination, partial response, errors, quotas — are **the same across Drive, Gmail, Calendar,
Sheets, Docs, and the rest**; this skill teaches those. Per-API specifics (a Drive `File`'s
fields) are reference: the docs cover them, don't reproduce them. Two things break the "same"
rule — push/watch notifications and resource ownership — and both are called out below.

## 1. Don't invent methods, fields, or field masks

The easiest way to go wrong: names follow tidy patterns, so plausible-but-fake ones generate
effortlessly — `files.search` (it's `files.list` with a `q`), `File.parentId` (it's `parents`,
an array), `fields=items(...)` (v3 uses `files(...)`).

- **Verify against the Discovery document / API Explorer before using anything.** Every API
  publishes a machine schema; the Explorer runs a real call and shows the actual shape.
  `developers.google.com/apis-explorer`.
- A field on one resource or API version doesn't imply it here — **v2→v3 renamed a lot**
  (`title`→`name`, `items`→`files`, `insert`→`create`). Don't carry names across versions.
- `fields=` mask paths are validated server-side: a wrong path is a **400**, not a silent ignore.
- **Sometimes the method genuinely doesn't exist.** A thing you can do in the Drive/Docs UI may
  have no API surface. If Discovery doesn't have it, the answer may be "not exposed" — don't
  invent an endpoint to fill the gap.

## 2. Ownership: all Workspace data is user-owned

The biggest conceptual trap, especially from clouds where a service account owns what it creates.
**In Workspace, data is owned by *users*, not by your app or its service account.** This decides
your auth model, so settle it first.

- **A service account can't own Workspace resources.** The old pattern — an SA acting as itself,
  creating and owning files — is unsupported and blocked in many APIs. Don't design around it.
- **An SA *can* be a collaborator:** create a file in a **shared drive**, edit a **Doc it's been
  granted**, add to a shared calendar. It works on resources users own, never its own.
- **To act as a user** (their My Drive, their files), the SA must **impersonate** them via
  domain-wide delegation — borrowing their identity. → `references/auth.md`.

The design question is always "*which user* owns this, and how do I act as or alongside them?" —
never "how does my app own it?"

## 3. How it scales: horizontal, per-user throttled

Workspace APIs scale **across users, not within one user**. The per-user rate limit is far lower
than the per-project quota — and raising project quota doesn't lift it.

> You cannot make one user go fast. Pulling a lot for one user (backup, security, e-discovery,
> migration), or dumping a lot into one Drive, hits the per-user ceiling long before the project
> quota.

Design with the grain: parallelize across users. If you need one user to move huge volume fast,
that's friction with the platform, not a quota you can request away. (Backoff, below, copes with
the limit; it doesn't beat it.)

## Setup, then auth

1. **Enable the API in the Cloud project.** A call to a disabled API returns 403
   `accessNotConfigured` / `SERVICE_DISABLED` — reads like permissions, isn't. Enable it first.
2. **Authenticate** → `references/auth.md` for the real treatment. In one line: a **user OAuth token** acts as
   a consenting user; a **service account** acts as itself; **domain-wide delegation** lets an SA
   impersonate domain users. Most Workspace data is user-owned, so it's usually 3LO or DWD, not a
   bare SA. The call is the same either way: `Authorization: Bearer <token>`.

**Use a client library over raw HTTP.** The official libraries handle token refresh, pagination,
retry/backoff, and — the real time-saver — **resumable media upload** (correctly chunked,
interruption-safe; hard to reproduce by hand). Learn the wire model here; reach for the library
by default. Two generations, pick by API:

- **New — `github.com/googleapis/google-cloud-<lang>`**, per-API packages under an `apps`
  namespace (`google-apps-chat`, `google-apps-meet`). **Only Chat, Meet, and Events** live here.
- **Established — the classic per-language clients** (`google-api-python-client`, Node
  `googleapis`, …). Current and correct for **everything else** (Drive, Gmail, Calendar, …).

Per-language links in `references/apis-index.md`.

## The patterns that decide correctness and speed

**1. Always loop pagination.** List methods return one page plus a `nextPageToken`. Reading the
first page and stopping looks fine on small data and silently drops the rest.

```
token = null
loop:
  resp = list(pageToken=token, pageSize=100, fields="nextPageToken, files(id,name)")
  process(resp.files); token = resp.nextPageToken
  until token is empty
```

`pageSize` has a per-API cap (often 100–1000); asking for more is clamped, not honored.
See `references/pagination.md`.

**2. `fields` partial response — the biggest perf & quota lever.** By default you get the full
resource; a `fields` mask returns only what you use. Always send one.

```
files.list(q="...")                                          # WRONG — full File per item
files.list(q="...", fields="nextPageToken, files(id, name, modifiedTime)")   # RIGHT
```

The shape wraps item fields in the collection name (`files(...)`, `messages(...)`).
See `references/fields-partial.md`.

**3. "Batch" is two things — one is dead.**
- **`batchUpdate`** (Sheets, Docs, Slides): a real method applying many edits in one call. Alive,
  preferred — the performance path for editing.
- **HTTP batch** (bundling N requests into one): the global `batch` endpoint was decommissioned
  (2020). Per-API batch endpoints are legacy; just fire **concurrent requests** instead.

See `references/batching.md`.

**4. Errors: read the reason, not just the status.** `403` is overloaded — the status alone can't
tell you whether to retry.

| Reason | Means | Retry? |
|---|---|---|
| 403 `rateLimitExceeded` / `userRateLimitExceeded` | rate limiting | **yes**, backoff |
| 403 `dailyLimitExceeded` / `quotaExceeded` | quota exhausted | no (until reset) |
| 403 `insufficientPermissions` | scope/ACL | no |
| 403 `accessNotConfigured` | API not enabled | no (fix setup) |
| 429 | too many requests | **yes**, backoff |
| 5xx | transient | **yes**, backoff |

Parse `error.errors[].reason` (or `error.status`); retry the retryable ones with exponential
backoff + jitter; surface the rest. See `references/errors-retries.md`.

**5. Quotas are units, not request counts.** Quota is per-minute per-user and per-project, and
methods cost different amounts (a write can cost more than a read). The **per-user** limit is the
ceiling (see §3) and can't be raised with project quota. With `fields` and a sane `pageSize`,
staying under it is mostly not over-fetching per user. See `references/quotas.md`.

## Where "the same" breaks down

- **Push/watch notifications are inconsistent across APIs** — no single mechanism. The newer
  Workspace Events API unifies some of it but isn't universal yet; older APIs each differ (Drive
  `changes`/`files.watch`, Gmail `watch` via Pub/Sub, Calendar channels). Don't assume one API's
  approach carries. It's its own surface — see the **events-notifications** skill.
- **Drive's `drive.file` scope is narrow:** only files the app created or the user explicitly
  opened/picked with it, not the whole Drive. The right least-privilege default for most Drive
  apps, but it surprises people — see the **drive-integrations** skill for the picker/open-with
  flows that pair with it.

The identity/policy/reporting APIs (Directory, Reports) are REST-shaped too but a distinct
domain — see the **admin-sdk** skill.

## Where to look things up

Discovery and the API Explorer are the source of truth for any specific API — trust them over
this skill on method/field details.

| Need | URL |
|---|---|
| **API Explorer** (run a real call) | `developers.google.com/apis-explorer` |
| **Discovery** (machine schema) | `developers.google.com/discovery/v1/getting_started` |
| Project setup | `developers.google.com/workspace/guides/get-started` |
| Per-API reference, quotas, client libs | `references/apis-index.md` |
| Auth | → `references/auth.md` |

| Reference | Covers |
|---|---|
| `references/pagination.md` | `nextPageToken` loops, `pageSize` caps, the truncation bug |
| `references/fields-partial.md` | `fields` masks — syntax, collection-wrapping, gotchas |
| `references/errors-retries.md` | 403 reasons, retryable vs not, backoff + jitter |
| `references/batching.md` | `batchUpdate` (alive) vs HTTP batch (dead); concurrency |
| `references/quotas.md` | quota units, per-method cost, enable-the-API-first |
| `references/apis-index.md` | per-API reference + quota links, client libraries (both generations) |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`auth`** → `references/auth.md` (details under `references/auth/`)
