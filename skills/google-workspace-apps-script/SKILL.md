---
name: google-workspace-apps-script
description: Build with Google Apps Script — the serverless JS runtime for automating Sheets/Docs/Gmail/Calendar: built-in & advanced services, triggers, spreadsheet custom functions, custom menus/dialogs/sidebars, performance/batching, quotas, and the not-Node runtime traps. Use for Apps Script automation and scripting; NOT for backend REST integration (Workspace REST skill) or distributable card-based add-on UI (add-ons skill). Triggers on "Apps Script", "custom function", "=MYFUNC", "SpreadsheetApp/GmailApp/DriveApp", "onEdit/onOpen trigger", "clasp", "bound script".
---

# Google Apps Script

A serverless JavaScript environment hosted by Google, **optimized for automating Google
Workspace** — not a general-purpose platform. Killer feature: built-in auth to Workspace APIs
with almost zero OAuth plumbing. This skill is a map and guardrails; the reference is the official
docs. Read `runtime` first.

## Cross-cutting mandates

- **Don't hallucinate methods.** The most common failure. Everything is `getX`/`setX`, so
  plausible-but-fake names (`range.setBackgroundColors()`, `DriveApp.getFolderByName()`) generate
  effortlessly and throw at runtime. Verify against the reference before calling. → `runtime`.
- **Steer away from wrong fits, and lead with it.** Customer-facing, high-volume, or
  latency-sensitive ⇒ Apps Script is the wrong tool; say so *before* implementing. Web apps
  specifically: usually don't. → `runtime`, `web-apps`.
- **It's V8, not Node or the browser.** No modules/`import`, synchronous-only, own-iterator
  returns. → `runtime`.
- **Batch everything.** Read once / work in memory / write once; per-cell `setValue()` in a loop
  is pathologically slow. → `performance`.
- **Custom functions must be pure** — no service writes, no auth, no side effects. → `custom-functions`.

## Reference map

Docs live under `references/` — load on demand (e.g. `references/runtime.md`).

- `runtime` — what it's for, the not-Node rules, the auth win, wrong-tool steer; read first.
- `performance` — batching, `flush()`, rate limits, the Sheets cell-mutation trap.
- `services` — built-in vs advanced services, enum strictness, per-service gotchas.
- `triggers` — time / form-submit / edit / open; simple vs installable.
- `custom-functions` — Sheets custom functions: pure, no auth, autocomplete.
- `ui` — custom menus, dialogs, sidebars (`Ui` service + `HtmlService`).
- `auth-and-quotas` — scopes, the internal-app auth win, quota reality.
- `web-apps` — how, and mostly why to use a real web platform instead.

The **auth win** means Workspace API calls need almost no auth code here; for a *non-Google* or
multi-user OAuth flow, use the `apps-script-oauth2` library. Distributable card-based UI is a
**Workspace add-on** (a different model); editor-context features (cursor/selection) are **editor
add-ons** — both are the add-ons skill's domain, though the how (`Ui`, `HtmlService`, editor
services) lives here.
