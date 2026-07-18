---
name: rest-apis
description: Call the Google Workspace REST APIs (Drive, Gmail, Calendar, Sheets, Docs, Slides, People, Tasks, …) from any backend. Use when integrating a server/service with Google APIs over HTTP — auth, pagination, partial response, batching, error handling, quotas. Language-agnostic. Triggers on "Google API", "Drive API", "Gmail API", "googleapis", "nextPageToken", "fields parameter", "discovery document", service-account or OAuth integration.
---

# Google Workspace REST APIs

Calling the Workspace APIs from your own backend (any language). **Google REST APIs mostly
behave the same way at the protocol level** — the same auth, pagination, partial-response,
error, and quota mechanics across Drive, Gmail, Calendar, Sheets, Docs, and the rest. This
skill teaches those shared mechanics. Per-API specifics (what fields a Drive `File` has) are
reference — the docs cover them well; don't reproduce them.

"Mostly" has named exceptions, flagged where they come up: **push/watch notifications** differ
per API (see "Where 'the same' breaks down" below), and **resource ownership** works in a way
that surprises people coming from other clouds — start there.

Two neighbours have their own skills: **auth** (OAuth vs service account vs domain-wide
delegation — cross-cutting, referenced throughout here) and **admin-sdk** (the identity/policy/
reporting APIs — REST-shaped, so it builds on this skill).

## The first rule: don't invent methods, fields, or field masks

Same failure as everywhere in this ecosystem, and REST makes it easy: method names, resource
field names, and `fields`-mask paths all follow tidy patterns, so plausible-but-fake ones
generate effortlessly — `files.search` (it's `files.list` with a `q`), a `File.parentId`
(it's `parents`, an array), a `fields=items(...)` (v3 uses `files(...)`).

- **Verify against the Discovery document / API Explorer before using anything.** Every Google
  API publishes a machine-readable schema; the API Explorer lets you run a real call and see
  the actual method, parameters, and response shape.
  `developers.google.com/apis-explorer`, and `.../discovery/v1/getting_started`.
- A field existing on one resource, or in one API version, does not mean it exists here.
  **v2→v3 renamed a lot** (`title`→`name`, `items`→`files`, `insert`→`create`); don't carry
  names across versions.
- Field-mask paths (`fields=`) are validated server-side — a wrong path is a 400, not a
  silent ignore. Confirm the path against the resource schema.
- **And sometimes the method genuinely doesn't exist.** The API doesn't always cover every
  product feature — a thing you can do in the Drive/Docs UI may have no API surface at all.
  When you can't find it in Discovery, the answer may be "not exposed," not "you looked wrong."
  Don't invent an endpoint to fill the gap.

## The ownership model — all Workspace data is user-owned

The biggest conceptual trap, especially coming from other clouds where a service account owns
the resources it creates. **In Workspace, data is owned by *users*, not by your app or its
service account.**

- **A service account cannot own Workspace resources of its own.** The old pattern — a service
  account acting as *itself* (its own distinct identity) creating and owning files — is **no
  longer supported or recommended, and is blocked in many APIs.** Don't design around it.
- **A service account *can* act as a collaborator**: create a file in a **shared drive**,
  read or update a **Doc it's been granted access to**, add a Calendar event to a shared
  calendar. It operates on resources *owned by users or a shared drive*, never on resources it
  owns.
- **To act as a user** (own their files, work in their My Drive), the service account must
  **impersonate** them via **domain-wide delegation** — it's borrowing the user's identity,
  not using its own. → the **auth skill**.

So the design question is always "*which user* owns this, and how do I act as or alongside
them?" — not "how does my app own it?" If a design has the service account owning user-style
data, it's built on a model Workspace no longer allows.

## Prefer a client library over raw HTTP

This skill is language-agnostic and teaches the wire-level model — but in real code, **use
Google's official client library for your language** rather than hand-rolling HTTP. The
libraries handle the tedious, easy-to-get-wrong parts *for* you: auth token refresh,
pagination helpers, retry/backoff, and — notably — **robust media upload** (Drive's resumable
upload, which correctly handles large files, interruptions, and chunking, is real work to
reproduce by hand). Learn the model here so you understand what the library is doing and can
drop to raw HTTP when you must; reach for the library by default.

**There are two generations — pick by API:**

- **New generation — `github.com/googleapis/google-cloud-<lang>`** (python, nodejs, java, go,
  dotnet, …). Purpose-built, per-API packages under an **`apps`** namespace (e.g.
  `google-apps-chat`, `google-apps-meet`). **Currently only Chat, Meet, and the Events API**
  (plus supporting/auth packages) live here.
- **Established libraries — the classic per-language Google API clients** (`google-api-python-
  client`, the Node `googleapis` package, etc.). Still current and correct for **most Workspace
  APIs** (Drive, Gmail, Calendar, Sheets, Docs, …).

So: Chat/Meet/Events → the new `google-cloud-<lang>` package; everything else → the established
client. OAuth/auth libraries are also increasingly colocated in the `google-cloud-<lang>`
repos. Enumerated links per language in `references/apis-index.md`.

## Before any call: enable the API, then authenticate

Two setup steps people skip, and each fails in a confusing way:

1. **Enable the API in the Google Cloud project.** A call to an un-enabled API returns 403
   `accessNotConfigured` / `SERVICE_DISABLED` — which reads like a permissions problem but
   isn't. Enable it in the console (or via the Service Usage API) first.
2. **Authenticate.** → the **auth skill** for the real treatment. In one breath: a **user
   OAuth token** (3-legged) acts as a consenting user; a **service account** (2-legged) acts
   as itself; **domain-wide delegation** lets a service account *impersonate* users in a
   Workspace domain. Which one you need is a real decision — most Workspace data is
   user-owned, so 3LO or DWD, not a bare service account. The API call itself is the same
   regardless: `Authorization: Bearer <token>`.

## How it scales: horizontal, per-user throttled

The big-picture design fact behind all the tactical retry/quota stuff. **Workspace APIs are
built to scale *horizontally* — many users acting in parallel — but any *single* user has
relatively low speed limits.** Per-user rate limits are **much lower** than the
application-level (per-project) quota.

The consequence, and the thing that trips real apps:

> **You cannot make one user go fast.** An app that tries to pull *a lot* of data for a single
> user (backup, security, e-discovery, migration) or dump *a lot* into one user's Drive will
> hit the per-user limit long before the project quota — and no amount of project quota
> raises the per-user ceiling.

Design *with* the grain: parallelize **across users**, not within one. Ten thousand users each
moving slowly is what the platform is for; one user moving at ten thousand requests a second
is what it resists. If your architecture needs a single user to move huge volume quickly,
that's friction with the platform's design, not a quota you can request your way out of.
(Retries and backoff, below, are how you *cope* with the per-user limit — not how you *beat*
it.)

## The patterns that decide whether your integration is correct and fast

### 1. Always loop pagination — the silent-truncation bug

List methods return **one page** plus a `nextPageToken`. Code that reads the first page and
stops looks like it works — on small data — and silently drops the rest.

```
token = null
loop:
  resp = list(pageToken=token, pageSize=100, fields="nextPageToken, files(id,name)")
  process(resp.files)
  token = resp.nextPageToken
  until token is empty
```

`pageSize` has a per-API cap (often 100–1000); asking for more is silently clamped, not
honored. See `references/pagination.md`.

### 2. `fields` partial response — the biggest perf & quota lever

By default an API returns the **full** resource. Add a **`fields` mask** to get back only what
you use. This is REST's equivalent of "batch everything" — the single highest-impact habit:

```
# WRONG — full File resource per item, huge payloads
files.list(q="...")

# RIGHT — only what you need
files.list(q="...", fields="nextPageToken, files(id, name, modifiedTime)")
```

Smaller responses are faster, cheaper on quota, and less to parse. **Always request `fields`.**
Note the shape wraps the item fields in the collection name (`files(...)`, `messages(...)`).
See `references/fields-partial.md`.

### 3. "Batch" is two different things — one of them is dead

- **`batchUpdate` methods** (Sheets, Docs, Slides): a real API method that applies **many edits
  in one call**. Alive, preferred, the performance path for editing. Reach for it.
- **HTTP batch** (bundling N unrelated requests into one HTTP request): the **global endpoint
  `www.googleapis.com/batch` was decommissioned (2020)**. Per-API batch endpoints still exist
  but are legacy; modern guidance is to just issue **concurrent requests** instead.

So "batch" in an editing context (`batchUpdate`) = do it. "Batch" as HTTP request-bundling =
mostly don't; fire concurrent calls. See `references/batching.md`.

### 4. Errors: the status code isn't enough — read the reason

`403` especially is overloaded. The HTTP status alone can't tell you whether to retry:

| Looks like | Actually | Retry? |
|---|---|---|
| 403 `rateLimitExceeded` / `userRateLimitExceeded` | rate limiting | **yes**, with backoff |
| 403 `dailyLimitExceeded` / `quotaExceeded` | quota exhausted | no (until reset) |
| 403 `insufficientPermissions` | scope/ACL | no |
| 403 `accessNotConfigured` | API not enabled | no (fix setup) |
| 429 | too many requests | **yes**, backoff |
| 5xx | transient | **yes**, backoff |

**Retry with exponential backoff + jitter** on the retryable ones; surface the rest. Parse the
`error.errors[].reason` (or `error.status`), don't branch on the bare status. See
`references/errors-retries.md`.

### 5. Quotas are measured in units, not request counts — and the per-user one is the ceiling

Quota is per-minute-**per-user** and per-**project**, and **methods cost different amounts** —
a write can cost more units than a read; some APIs (e.g. Gmail) publish explicit per-method
quota units. Counting requests underestimates your usage.

The **per-user** limit is the one that bites (see "How it scales"): it's far lower than the
project quota and **can't be raised by requesting more project quota.** Combined with `fields`
and sane `pageSize`, staying under it is mostly about not over-fetching per user. See
`references/quotas.md`.

## Where "the same" breaks down

The protocol mechanics are uniform; a couple of things are not.

- **Push/watch notifications are inconsistent across APIs.** There is no single mechanism. The
  newer **Google Workspace Events API** aims to unify this but **isn't universally supported
  yet**. Older APIs each do their own: Drive's `changes`/`files.watch`, Gmail's `watch` (via
  Cloud Pub/Sub), Calendar's watch channels, Meet on the Events API. **Don't assume one
  approach carries across APIs** — check each. This is its own surface → the
  **events-notifications skill**.
- **Drive's `drive.file` scope has unusual semantics.** It grants access only to files the app
  *created* or that the user *explicitly opened/picked* with the app — not the user's whole
  Drive. It's the right (least-privilege) default for most Drive apps, and well-documented, but
  it surprises people expecting broad access. → the **drive-integrations skill** for the
  picker/open-with flows that pair with it.

## Where to look things up

The Discovery doc and API Explorer are the source of truth for any specific API — trust them
over this skill on method/field details.

| Need | URL |
|---|---|
| **API Explorer** (run a real call, see the real shape) | `developers.google.com/apis-explorer` |
| **Discovery** (machine schema for every API) | `developers.google.com/discovery/v1/getting_started` |
| Getting started / project setup | `developers.google.com/workspace/guides/get-started` |
| A specific API's reference / quota page | `references/apis-index.md` (curated links per API) |
| Client libraries (both generations, per language) | `references/apis-index.md` |
| Per-API performance guide (`fields`, gzip, batch) | e.g. `developers.google.com/drive/api/guides/performance` |
| Auth | → the **auth skill** |

## Reference files

| File | Covers |
|---|---|
| `references/pagination.md` | `nextPageToken` loops, `pageSize` caps, the truncation bug |
| `references/fields-partial.md` | `fields` masks — syntax, the collection-wrapping shape, gotchas |
| `references/errors-retries.md` | 403 reasons, retryable vs not, backoff + jitter |
| `references/batching.md` | `batchUpdate` (alive) vs HTTP batch (dead); concurrency |
| `references/quotas.md` | quota units, per-method cost, enable-the-API-first |
| `references/apis-index.md` | per-API reference + quota/limits links (the routing table) |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`auth`** → `references/auth.md` (details under `references/auth/`)
