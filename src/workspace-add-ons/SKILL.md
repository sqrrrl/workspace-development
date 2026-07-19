---
name: workspace-add-ons
description: Build and extend Google Workspace add-ons — Gmail, Calendar, Drive, Docs/Sheets/Slides, Chat, and Workspace Studio steps. Use when writing add-on code, card UIs, appsscript.json manifests, homepage/contextual triggers, or self-hosted HTTP add-on endpoints. The modern default for add-on UI; for editor cursor/selection context use editor-add-ons, and for non-add-on Sheets/Docs scripting use apps-script. Triggers on "Workspace add-on", "Apps Script add-on", "CardService", "appsscript.json", "Gmail add-on", "Workspace Studio step".
requires: []
---

# Google Workspace Add-ons

Extend Gmail, Calendar, Drive, the Editors, Chat, and Workspace Studio with server-side code
that returns JSON-defined UI. This skill is a map and guardrails, not a reference — schemas
change, so look them up and prefer fetching the linked docs over guessing a field name.

## Which host? Read that page first

Most add-on work is host-specific. Identify the host and read its reference before building:

| Host | Read | Note |
|---|---|---|
| Gmail | `references/hosts/gmail.md` | contextual/compose triggers, drafts, access-token rule |
| Drive / Docs / Sheets / Slides | `references/hosts/drive-editors.md` | file scope, link previews |
| Calendar | `references/hosts/calendar.md` | event triggers, conferencing |
| Chat | `references/hosts/chat.md` | configured in Cloud console, not the manifest |
| Workspace Studio | `references/hosts/studio.md` | steps: config/execute, variables |
| **Meet** | `references/hosts/meet.md` | **⚠️ iframe web app, not cards — most of this skill does NOT apply. Read it first.** |

## Mental model

An add-on is **server-side**. Nothing you write runs in the user's browser (except Meet — see
above).

```
user acts → host sends Event Object (JSON) → your function → Response Object (JSON) → host renders
```

Three things define it:

1. **Manifest** — `appsscript.json` (Apps Script) or the Cloud-console equivalent (HTTP).
   Declares identity, triggers, scopes.
2. **Trigger functions** — global functions named by the manifest.
3. **Cards** — JSON describing UI; the host renders it natively, web *and* mobile.

## It's not a Chrome extension

Models default to Chrome-extension shape; don't. The mistake is the *shape*, not the artifact:

- **No Chrome-extension manifest.** Both runtimes use a manifest of the *same* structure; only
  the name differs (`appsscript.json` for Apps Script; any name for HTTP). The Chrome shape is
  what's wrong.
- **No HTML/CSS/JS UI** — it's Card JSON, rendered by the host.
- **No DOM, `window`, or `document`** — there's no browser running your code.

**One escape hatch:** `openLink` to a web page you host yourself (a settings page, a richer
editor). That's legitimately *leaving* the add-on surface for your own web app — but you can't
build the add-on's own UI that way, and the card model covers almost everything, so don't reach
for it by default.

## Choose a runtime

**Apps Script is the default;** pick HTTP only for a language/library it lacks or an existing
backend. For self-hosted add-ons see `references/http-runtime.md` — **validating the request
token is mandatory**, not optional hardening.

**Apps Script is not Node.js** — the highest-frequency source of broken code:

- No `import`/`export`; trigger functions must be **global** (share code via Libraries).
- No `async`/`await`/`fetch`/Promises for platform APIs — everything is **synchronous**.
  Network is `UrlFetchApp.fetch(url)`: it blocks and returns directly.
- Every external host must be in `urlFetchWhitelist` in the manifest.

```javascript
const res = await fetch(url);              // WRONG — fails in Apps Script
const res = UrlFetchApp.fetch(url);        // RIGHT
const data = JSON.parse(res.getContentText());
```

## Cards: raw JSON by default

Prefer plain JSON objects, even in Apps Script — though `CardService` builders emit the same
JSON and are fine, especially if you're Apps-Script-only and like the fluent style. Match what a
codebase already does. JSON tends to be more practical: conditional UI becomes data (leave holes
and filter them, vs. threading `if` through a builder chain), repeated items are a `.map()`, it
ports to HTTP (no builders there), and it matches the RPC reference.

```javascript
const card = {
  header: { title: 'Project' },
  sections: [
    { widgets: [{ textParagraph: { text: project.name } }] },
    isAdmin ? { header: 'Admin', widgets: adminWidgets() } : null,   // conditional as data
  ].filter(Boolean),
};
const picker = {
  selectionInput: {
    name: 'assignee', type: 'DROPDOWN',
    items: users.map((u) => ({ text: u.name, value: u.id, selected: u.id === current })),
  },
};
```

A deep strip of `undefined`/`null` over the finished object lets you set optional fields
unconditionally. Public Apps Script samples use `CardService` builders — read them for concepts.

**Two things builders handle that raw JSON leaves to you:**
- **Response wrappers** — `newActionResponseBuilder()` emits the right envelope; with JSON you
  pick `RenderActions` vs `SubmitFormResponse` yourself (table below).
- **Encoding** — `Color` is float 0–1 (not hex); int64 fields serialize as strings
  (`valueMsEpoch: String(ms)`; `msSinceEpoch` reads back as a string). Full list in
  `references/gotchas.md` → "Raw JSON encoding".

Two places a **service is required** instead: Calendar conferencing (`onCreateFunction` must
return a `ConferenceDataService` object in Apps Script — see `references/hosts/calendar.md`) and
Workspace Studio response objects (`AddOnsResponseService` — see `references/hosts/studio.md`).

## Return the right response type

Getting this wrong is a runtime error whose message doesn't name the cause.

| Function invoked by | Return | Shape |
|---|---|---|
| Manifest trigger (`homepageTrigger`, `contextualTriggers`, `onItemsSelectedTrigger`, …) | `RenderActions` | `{"action": {"navigations": [...]}}` |
| A widget's `onClick` action | `SubmitFormResponse` | `{"renderActions": {"action": {...}}}` |
| `TextInput.autoCompleteAction` | `GetAutocompleteResponse` | `{"autoComplete": {"items": [...]}}` |

The `onClick` case wraps the *same* `RenderActions` in an outer `renderActions` key.

## Confusable names

The platform grew in layers, so several ideas have **two nearly-identical names in different
places**. Reading the docs doesn't protect you — both names are real and documented, and the
wrong one usually fails silently. Check this before trusting memory; none are typos, each is
right in its own context.

| Concept | One place | The other place |
|---|---|---|
| Name a function | `runFunction`, `onTriggerFunction` — **manifest** | `function` — **card action JSON** |
| Milliseconds since epoch | `valueMsEpoch` — **card** (write; `String`) | `msSinceEpoch` — **event** (read; string) |
| A string input's value | `stringInputs.value[0]` — **card form** | `stringValues[0]` — **Studio `VariableData`** |
| Min chars before suggestions | `minCharactersTrigger` — on `DataSourceConfig` | `multiSelectMinQueryLength` — on `SelectionInput` |
| Serving suggestions | `updateWidget.selectionInputWidgetSuggestions` — **`SelectionInput`** | `{"autoComplete": {...}}` — **`TextInput`** |
| Compose actions | `actions` + `label` — **current** | `selectActions` + `text` — **deprecated** |
| Reload after `openLink` | `"onClose": "RELOAD"` — **JSON** | `CardService.OnClose.RELOAD_ADD_ON` — **builder** |
| `aud` of an ID token | **current request URL** — `Authorization` header (caller is Google) | OAuth **client ID** — `userIdToken` (which user) |
| Studio, code vs prose | `addOns.flows`, `event.workflow` — **code** | "Studio", "step", "flow" — **prose** |
| Studio inputs | `elementConfiguration.inputs` — **config** | `actionInvocation.inputs` — **execute** |
| "hostApp…" markup | `hostAppAction` — host **actions** (gmailAction…) | `hostAppDataSource` — widget **data** (workflowDataSource…) |
| Action parameters | **array** `[{key,value}]` — raw-JSON *write* only | **record** `{key: value}` — the event *read* AND builder's `setParameters` |
| Casing | `current_version`, `min_version` — **snake_case** | everything else — **camelCase** |

## Minimal working add-on

`appsscript.json`:

```json
{
  "timeZone": "America/New_York",
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": ["https://www.googleapis.com/auth/script.locale"],
  "addOns": {
    "common": {
      "name": "Hello World",
      "logoUrl": "https://www.example.com/logo.png",
      "homepageTrigger": { "runFunction": "getHomepage" }
    },
    "gmail": {}
  }
}
```

`Code.gs`:

```javascript
function getHomepage(e) {
  const card = {
    header: { title: 'Welcome!' },
    sections: [{ widgets: [{ textParagraph: { text: 'Hello, World!' } }] }],
  };
  return { action: { navigations: [{ pushCard: card }] } };
}
```

Always include the `script.locale` scope — needed for correct locale/date handling.

## Where to look things up

Public docs are authoritative; defer to them over this skill when they disagree. For **schema**
questions the precedence is: (1) `/workspace/add-ons/reference/rpc/*` — the generated reference,
trust this; (2) guides/concept pages under `/workspace/add-ons/`; (3) `/apps-script/manifest/*`
and `/apps-script/reference/*` — these **lag and still show deprecated fields**. Live example:
`composeTrigger.actions` is current, `selectActions` is deprecated but still in the Apps Script
docs. Apps Script and HTTP share the same manifest/cards/events — only `runFunction`'s value
differs (function name vs. URL) — so seeming key differences between an Apps Script and HTTP page
are usually one being stale, not a runtime difference.

| Need | URL |
|---|---|
| **Card + widget schema** (source of truth) | `developers.google.com/workspace/add-ons/reference/rpc/google.apps.card.v1` |
| **Manifest schema** (source of truth) | `developers.google.com/workspace/add-ons/reference/rpc/google.apps.script.type` |
| Manifest guide / event objects | `.../concepts/workspace-manifests`, `.../concepts/event-objects` |
| HTTP runtime, token verification, deploy | `developers.google.com/workspace/add-ons/guides/alternate-runtimes` |
| Scopes / third-party auth | `.../concepts/workspace-scopes`, `.../how-tos/non-google-services` |
| Studio / samples / release notes | `.../studio`, `.../samples`, `.../release-notes` |

All add-on paths carry `/workspace/`. Some Studio pages still live under `/workflows/` and
redirect to `/studio/` — prefer `/studio/`.

## Reference files

| File | Covers |
|---|---|
| `references/gotchas.md` | Failure modes worth checking before you ship |
| `references/authorization.md` | Google scopes, third-party sign-in, which prompt to return |
| `references/http-runtime.md` | Token validation, statelessness, deployment |
| `references/hosts/*.md` | Per-host specifics (see the router table at the top) |
