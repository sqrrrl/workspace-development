---
name: apps-script
description: Write Google Apps Script — custom functions, Sheets/Docs automation, trigger-based scripts, and Workspace API access. Use when writing .gs code, Sheets custom functions, container-bound scripts, time/form/edit triggers, or code using SpreadsheetApp/DocumentApp/DriveApp/GmailApp and the advanced services. Triggers on "Apps Script", ".gs", "custom function", "SpreadsheetApp", "onEdit", "onFormSubmit", "getRange".
requires: []
---

# Google Apps Script

A serverless JavaScript environment hosted by Google, **optimized for automating Google
Workspace** — not a general-purpose platform. Its one killer feature: built-in auth to
Workspace APIs with almost zero OAuth plumbing.

This skill is a map and a set of guardrails. The reference is the official docs; the value
here is knowing what Apps Script is *for*, the traps that waste hours, and — above all — not
inventing API that doesn't exist.

## The first rule: don't hallucinate methods

**The single most common failure writing Apps Script is calling a method that doesn't exist.**
The API surface is huge, everything is named `getX`/`setX`, so a plausible-but-fake name
generates effortlessly — `range.setBackgroundColors()`, `sheet.getDataAsObjects()`,
`DriveApp.getFolderByName()` — reads perfectly, throws at runtime.

- **Verify a method exists before using it.** The reference is authoritative:
  `developers.google.com/apps-script/reference/<service>/<class>` (e.g.
  `.../reference/spreadsheet/range`). If you can't confirm it, don't call it.
- **Prefer methods you know over names that merely fit the pattern.** `getX` existing does not
  imply `getXs` (plural) or `setX` exists.
- **For advanced services, the methods mirror the REST API** — confirm against that API's
  reference / discovery doc, not by analogy to the built-in service.
- When unsure between two spellings, that's a lookup, not a guess. This costs one doc fetch
  and saves a broken script.

## What it's for — and what it isn't

Apps Script is the right tool for a narrow, valuable band:

| Great fit | Wrong tool |
|---|---|
| **Custom functions** in Sheets (`=MYFUNC(A1)`) | **Web apps** — see below |
| **Sheets data cleanup / automation** | **Commercial / at-scale** products |
| **Small automations on built-in triggers** (time-driven, form submit, edit) | **Anything needing tight latency or high throughput** |
| **Internal/personal Workspace glue** — the auth win makes this trivial | Anything a general platform does better |

**Steer users away from the wrong fits.** If someone is building a customer-facing app, a
high-volume pipeline, or anything latency-sensitive, Apps Script is probably the wrong choice
and the honest answer is to say so — quotas and execution limits are tight and not designed
for production scale.

**Web apps specifically: usually don't.** Apps Script *can* serve an HTML web app, but it's a
poor host — it cannot serve CSS, client JS, or image assets directly; everything must be
inlined into the HTML or hosted externally. Almost always a platform built for web apps is the
better answer. Cover it only when the user has a real constraint forcing it.

**UI is in scope here; two neighbours aren't.** Custom menus, dialogs, and sidebars in a bound
script — the `Ui` service and `HtmlService` — are covered by this skill (`references/ui.md`).
Two related things are *not*:

- **Distributable Workspace add-ons** → the `workspace-add-ons` skill. Anything you'd publish
  to the Marketplace lives there.
- **Editor add-ons** (Apps-Script-based, distinct from Workspace add-ons) → the
  `editor-add-ons` skill. It's the *when/why* (maintenance mode; use it for editor context,
  menus, or custom functions); this skill is the *how* (the `Ui` service, `HtmlService`, custom
  functions it builds on).

## The auth win

The reason to reach for Apps Script at all: **calling Workspace APIs needs almost no auth
code.** Built-in services (`SpreadsheetApp`, `GmailApp`, …) *and* the advanced services
(`Sheets`, `Drive`, …) are already authorized as the running user — no token handling at all.
To hit a **non-Workspace** Google API directly, use `ScriptApp.getOAuthToken()` with
`UrlFetchApp` — still no OAuth dance, no token storage. You declare `oauthScopes` in the
manifest (prefer explicit, narrow scopes) and the platform handles consent.

This is why it beats a "real" backend for internal glue: the thing that's hard elsewhere is
free here. **Third-party (non-Google) OAuth or multi-user auth** is the exception — use the
official `apps-script-oauth2` library rather than hand-rolling. See
`references/auth-and-quotas.md`.

## It's V8, but not the browser or Node

Modern-ish V8, with sharp missing pieces. This is the second-biggest source of broken code.

- **Everything is global. No modules.** `import` / `export` are **syntax errors** (the
  keywords are rejected, not just unsupported). Share code across files by calling global
  functions; across projects via Libraries.
  - This applies to the code that **runs** in Apps Script, not necessarily the code the user
    authors. A common workaround is a local transpiler/bundler (TypeScript + rollup/esbuild,
    etc.) that lets you write normal modular source and flattens it to global-scope `.gs` on
    build. **Check whether the user has a build step before flattening their code** — if they
    do, write idiomatic modular source and let the toolchain strip the module syntax; don't
    hand them global soup.
- **Synchronous only.** No `async` / `await` for platform APIs, no Promises, no `fetch`. The
  `async`/`await` *keywords* parse, but nothing in the platform is async — network is the
  blocking `UrlFetchApp.fetch()`, which returns the response directly.
- **`for...of` and array methods work on native JS collections** (arrays, maps, sets). But
  many older service methods return *their own* iterator objects (`FileIterator`,
  `MessageIterator`) that expose `hasNext()` / `next()` and are **not** native iterables. The
  tell: **if a return value provides its own iterator methods, it almost certainly can't be
  iterated with native ones** — use its `hasNext()`/`next()`, or pull it into an array first.
- Not always as current as an evergreen browser, but mostly compliant otherwise.
- (WASM happens to work but is undocumented and unsupported — don't rely on it.)

```javascript
// WRONG
import { x } from './util';          // SyntaxError
const r = await fetch(url);          // no fetch, no await on platform calls

// RIGHT
const r = UrlFetchApp.fetch(url);    // blocks, returns the response
const data = JSON.parse(r.getContentText());
```

## Two rules that decide whether your script is usable

**1. Batch everything — this is the #1 real-world performance problem.** Every service call
crosses into Google's backend. A loop of per-cell `setValue()` over a big range is
pathologically slow and will hit rate limits. Read once, work in memory, write once.

```javascript
// WRONG — one round trip per cell
for (let r = 0; r < rows; r++) sheet.getRange(r+1, 1).setValue(data[r]);

// RIGHT — one round trip
sheet.getRange(1, 1, rows, 1).setValues(data.map(v => [v]));
```

`getValues()` / `setValues()` for Sheets; `batchUpdate()` on the advanced services for
everything else. A naive cell-at-a-time script that "works" in testing will crawl on real
data — batching almost always fixes it. See `references/performance.md`.

**2. Prefer advanced services over built-ins.** `SpreadsheetApp`, `DocumentApp`, `DriveApp`
are convenient but lag the current REST APIs. The **advanced services** (thin wrappers over
Sheets/Docs/Drive REST v4/v1/v3) are always current and expose `batchUpdate`. Reach for the
built-in for quick access; reach for the advanced service when you need current features or
batch performance. See `references/services.md`.

## Where to look things up

The official docs are the reference. Defer to them over this skill on any API detail.

| Need | URL (`developers.google.com/apps-script/…`) |
|---|---|
| **Built-in service reference** (verify methods here) | `/reference/<service>` |
| Guides (triggers, custom functions, web apps) | `/guides` |
| Advanced services + which REST API each wraps | `/guides/services/advanced` |
| Quotas and limits | `/guides/services/quotas` |
| Manifest (`appsscript.json`) | `/manifest` |
| `clasp` (local dev / version control) | `github.com/google/clasp` |

## Reference files

Load when the task touches them:

| File | Covers |
|---|---|
| `references/performance.md` | Batching, `flush()`, rate limits, the Sheets cell-mutation trap |
| `references/services.md` | Built-in vs advanced, enum strictness, per-service gotchas |
| `references/triggers.md` | Time / form-submit / edit / open triggers; simple vs installable |
| `references/custom-functions.md` | Sheets custom functions: the rules (pure, no auth, autocomplete) |
| `references/ui.md` | Custom menus, dialogs, sidebars — `Ui` service + `HtmlService` |
| `references/auth-and-quotas.md` | Scopes, the internal-app auth win, quota reality |
| `references/web-apps.md` | How — and mostly why to use a real web platform instead |
