---
name: apps-script
description: Write Google Apps Script — custom functions, Sheets/Docs automation, trigger-based scripts, and Workspace API access. Use when writing .gs code, Sheets custom functions, container-bound scripts, time/form/edit triggers, or code using SpreadsheetApp/DocumentApp/DriveApp/GmailApp and the advanced services. Not for a distributable add-on UI (use workspace-add-ons) or when you need editor cursor/selection context (use editor-add-ons). Triggers on "Apps Script", ".gs", "custom function", "SpreadsheetApp", "onEdit", "onFormSubmit", "getRange".
requires: []
---

# Google Apps Script

A serverless JavaScript environment hosted by Google, **optimized for automating Google
Workspace** — not a general-purpose platform. Its killer feature: built-in auth to Workspace
APIs with almost zero OAuth plumbing. This skill is a map and guardrails; the reference is the
official docs. The value is knowing what Apps Script is *for*, the traps that waste hours, and —
above all — not inventing API that doesn't exist.

## 1. Don't hallucinate methods

**The most common failure writing Apps Script is calling a method that doesn't exist.** The
surface is huge and everything is `getX`/`setX`, so a plausible-but-fake name generates
effortlessly — `range.setBackgroundColors()`, `sheet.getDataAsObjects()`,
`DriveApp.getFolderByName()` — reads perfectly, throws at runtime.

- **Verify a method exists before using it.** The reference is authoritative:
  `developers.google.com/apps-script/reference/<service>/<class>`. If you can't confirm it,
  don't call it.
- `getX` existing doesn't imply `getXs` or `setX`. When unsure between two spellings, that's a
  lookup, not a guess — one doc fetch saves a broken script.
- **For advanced services, methods mirror the REST API** — confirm against that API's reference,
  not by analogy to the built-in service.

## What it's for — and what it isn't

| Great fit | Wrong tool |
|---|---|
| **Custom functions** in Sheets (`=MYFUNC(A1)`) | **Web apps** — see below |
| **Sheets data cleanup / automation** | **Commercial / at-scale** products |
| **Small automations on built-in triggers** (time, form-submit, edit) | **Anything latency-sensitive or high-throughput** |
| **Internal/personal Workspace glue** — the auth win makes this trivial | Anything a general platform does better |

**Steer users away from the wrong fits — and lead with it.** If the request is customer-facing,
high-volume, or latency-sensitive, the honest first answer is "Apps Script is the wrong tool for
this," *before* any implementation — quotas and execution limits are tight and not built for
production scale. Don't build the thing anyway and present it as if it meets the brief; say so up
front. **Web apps specifically: usually don't.** Apps Script can serve an HTML web app but is a
poor host — it can't serve CSS, client JS, or image assets directly (inline or host externally).
Cover it only when the user has a real constraint forcing it.

**Custom functions must be pure.** Called from a cell (`=MYFUNC(A1)`), they take values and
return values — **no `SpreadsheetApp`/service writes, no auth, no side effects.** Calling a write
or an authenticated service from a custom function's execution path is an error. →
`references/custom-functions.md`.

**UI is in scope here; two neighbours aren't.** Custom menus, dialogs, and sidebars in a bound
script (`Ui` service, `HtmlService`) → this skill (`references/ui.md`). But **distributable
Workspace add-ons** → the `workspace-add-ons` skill; **editor add-ons** (Apps-Script-based,
distinct) → the `editor-add-ons` skill (the *when/why*; this skill is the *how*).

## The auth win

The reason to reach for Apps Script: **calling Workspace APIs needs almost no auth code.**
Built-in services (`SpreadsheetApp`, `GmailApp`, …) *and* advanced services (`Sheets`, `Drive`,
…) are already authorized as the running user — no token handling. For a **non-Workspace**
Google API, use `ScriptApp.getOAuthToken()` with `UrlFetchApp` — still no OAuth dance. Declare
narrow `oauthScopes` in the manifest and the platform handles consent. This is why it beats a
"real" backend for internal glue. The exception is **third-party (non-Google) OAuth or
multi-user auth** — use the `apps-script-oauth2` library, not a hand-rolled flow. See
`references/auth-and-quotas.md`.

## It's V8, but not the browser or Node

Modern-ish V8 with sharp missing pieces — the second-biggest source of broken code.

- **Everything is global. No modules.** `import`/`export` are **syntax errors**. Share code
  across files via global functions, across projects via Libraries.
  - This applies to the code that **runs**, not necessarily what the user authors. If they have
    a build step (TypeScript + rollup/esbuild that flattens to global-scope `.gs`), **write
    idiomatic modular source and let the toolchain flatten it** — don't hand them global soup.
    Check for a build step first.
- **Synchronous only.** No `async`/`await`/Promises/`fetch` for platform APIs. The keywords
  parse, but network is the blocking `UrlFetchApp.fetch()`, which returns the response directly.
- **Many older service methods return their own iterators** (`FileIterator`, `MessageIterator`)
  with `hasNext()`/`next()` — **not** native iterables. The tell: if a return value provides its
  own iterator methods, it can't be used with `for...of`/array methods — pull it into an array
  first.
- (WASM works but is undocumented/unsupported — don't rely on it.)

```javascript
import { x } from './util';          // WRONG — SyntaxError
const r = await fetch(url);          // WRONG — no fetch, no await on platform calls
const r = UrlFetchApp.fetch(url);    // RIGHT — blocks, returns the response
const data = JSON.parse(r.getContentText());
```

## Two rules that decide whether your script is usable

**1. Batch everything — the #1 real-world performance problem.** Every service call crosses into
Google's backend. A loop of per-cell `setValue()` is pathologically slow and hits rate limits.
Read once, work in memory, write once.

```javascript
for (let r = 0; r < rows; r++) sheet.getRange(r+1, 1).setValue(data[r]);   // WRONG — a round trip per cell
sheet.getRange(1, 1, rows, 1).setValues(data.map(v => [v]));               // RIGHT — one round trip
```

`getValues()`/`setValues()` for Sheets; `batchUpdate()` on advanced services elsewhere. A naive
cell-at-a-time script that works in testing will crawl on real data. See
`references/performance.md`.

**2. Prefer advanced services over built-ins.** `SpreadsheetApp`/`DocumentApp`/`DriveApp` are
convenient but lag the REST APIs. The **advanced services** (thin wrappers over Sheets/Docs/Drive
REST) are always current and expose `batchUpdate`. Built-in for quick access; advanced service
for current features or batch performance. See `references/services.md`.

## Where to look things up

The official docs are the reference; defer to them on any API detail.

| Need | URL (`developers.google.com/apps-script/…`) |
|---|---|
| **Built-in service reference** (verify methods here) | `/reference/<service>` |
| Guides (triggers, custom functions, web apps) | `/guides` |
| Advanced services + which REST API each wraps | `/guides/services/advanced` |
| Quotas and limits | `/guides/services/quotas` |
| Manifest (`appsscript.json`) | `/manifest` |
| `clasp` (local dev / version control) | `github.com/google/clasp` |

## Reference files

| File | Covers |
|---|---|
| `references/performance.md` | Batching, `flush()`, rate limits, the Sheets cell-mutation trap |
| `references/services.md` | Built-in vs advanced, enum strictness, per-service gotchas |
| `references/triggers.md` | Time / form-submit / edit / open triggers; simple vs installable |
| `references/custom-functions.md` | Sheets custom functions: the rules (pure, no auth, autocomplete) |
| `references/ui.md` | Custom menus, dialogs, sidebars — `Ui` service + `HtmlService` |
| `references/auth-and-quotas.md` | Scopes, the internal-app auth win, quota reality |
| `references/web-apps.md` | How — and mostly why to use a real web platform instead |
