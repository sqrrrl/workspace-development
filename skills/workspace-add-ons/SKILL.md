---
name: workspace-add-ons
description: Build and extend Google Workspace add-ons — Gmail, Calendar, Drive, Docs/Sheets/Slides, Chat, and Workspace Studio steps. Use when writing add-on code, card UIs, appsscript.json manifests, homepage/contextual triggers, or self-hosted HTTP add-on endpoints. Triggers on "Workspace add-on", "Apps Script add-on", "CardService", "appsscript.json", "Gmail add-on", "Workspace Studio step".
requires: []
---

# Google Workspace Add-ons

Extend Gmail, Calendar, Drive, the Editors, Chat, and Workspace Studio with server-side
code that returns JSON-defined UI.

**This skill is a map and a set of guardrails, not a reference.** Schemas change; look them
up. What's here is the mental model, the mistakes that cost hours, and where to go for the
rest. Prefer fetching the linked docs over guessing at a field name.

## Mental model

An add-on is **server-side**. Nothing you write runs in the user's browser.
(**Except Meet** — it's an iframe web app. See the exception under Mandates.)

```
user acts → host sends Event Object (JSON) → your function → Response Object (JSON) → host renders
```

Three things define an add-on:

1. **Manifest** — `appsscript.json` (Apps Script) or the equivalent in Cloud console (HTTP).
   Declares identity, triggers, scopes.
2. **Trigger functions** — global functions named by the manifest.
3. **Cards** — JSON describing UI. The host renders it natively, on web *and* mobile.

## Mandates

An add-on is **not** a Chrome extension. Models default to Chrome-extension shape; don't. The
mistake in each rule below is the *shape*, not the exact artifact.

- **Don't produce a Chrome-extension manifest** (a `manifest.json` with that structure). Both
  runtimes use a manifest with the *same* structure; only the name differs — Apps Script
  requires `appsscript.json`, HTTP lets you name the file anything. It's the Chrome shape
  that's wrong, not the filename.
- **Don't build the UI in HTML/CSS/JS.** An add-on's UI is Card JSON, rendered by the host.
- **Don't reach for the DOM, `window`, or `document`.** There's no browser running your code.

**The one escape hatch:** you can `openLink` to a web page you host yourself (a settings page,
a richer editor). That's *leaving* the add-on surface for your own web app — legitimate, and
sometimes the right move. What you can't do is build the add-on's own UI that way. Don't reach
for it by default; the card model covers almost everything.

| | Add-on | Chrome extension |
|---|---|---|
| Runs | On a server | In the browser |
| UI | Card JSON | HTML/CSS/JS |
| Manifest | same structure; `appsscript.json` (Apps Script) or any name (HTTP) | `manifest.json` |

> **Exception: Google Meet.** Meet add-ons *are* web apps in an iframe — HTML, CSS,
> client-side JS, the DOM, and `async`/`await` are all correct there. This is not the escape
> hatch above; the Meet surface itself is HTML. Meet still declares itself in `appsscript.json`
> and shares almost nothing else with the card model. **If you're building for Meet, read
> `references/hosts/meet.md` first** — most of this skill does not apply.

## Choose a runtime

**Apps Script is the default.** Pick HTTP only when you need a language/library Apps Script
lacks, or you're integrating an existing backend.

**Apps Script is not Node.js.** This is the highest-frequency source of broken code:

- No `import` / `export`. Trigger functions must be **global**. Share code via Libraries.
- No `async` / `await` / `fetch` / Promises for platform APIs. Everything is **synchronous**.
- Network calls use `UrlFetchApp.fetch(url)` — it blocks and returns directly.
- Every external host must be listed in `urlFetchWhitelist` in the manifest.

```javascript
// WRONG — fails in Apps Script
const res = await fetch(url);

// RIGHT
const res = UrlFetchApp.fetch(url);
const data = JSON.parse(res.getContentText());
```

For self-hosted add-ons see `references/http-runtime.md` — **validating the request token is
mandatory**, not optional hardening.

## Cards: raw JSON by default

Prefer plain JSON objects, even in Apps Script. **This is taste, not law** — `CardService`
builders emit the same JSON and are a fine choice, particularly if you're Apps-Script-only
and like the fluent style. Match whatever a codebase already does.

Why JSON tends to be more practical:

- **Conditional UI becomes data instead of control flow.** Leave holes and strip them, rather
  than threading `if (x) section.addWidget(...)` through a builder chain.
- **Repeated items stay natural.** Selection items, grid items, rows — a `.map()` over an
  array reads better than a builder loop.
- **It ports.** Identical JSON in both runtimes, and HTTP has no builders at all.
- **It matches the reference.** The RPC docs specify JSON.

```javascript
// Conditional sections and repeated items, without branching.
const card = {
  header: { title: 'Project' },
  sections: [
    { widgets: [{ textParagraph: { text: project.name } }] },
    isAdmin ? { header: 'Admin', widgets: adminWidgets() } : null,
  ].filter(Boolean),
};

// Repeated items map straight across.
const picker = {
  selectionInput: {
    name: 'assignee',
    type: 'DROPDOWN',
    items: users.map((u) => ({ text: u.name, value: u.id, selected: u.id === current })),
  },
};
```

A deep "strip `undefined`/`null`" pass over the finished object is a common companion — it
lets you set optional fields unconditionally and drop whatever didn't apply.

**Expect the public Apps Script samples to use `CardService` builders.** That's normal — read
them for the concepts.

**Two things builders handle that raw JSON leaves to you:**

- **Response wrappers.** `newActionResponseBuilder()` emits the right envelope; with JSON you
  pick `RenderActions` vs `SubmitFormResponse` yourself (table below).
- **Encoding.** `Color` is float 0–1 (not hex), and int64 fields serialize as strings
  (`valueMsEpoch: String(ms)`; `msSinceEpoch` reads back as a string). Full list in
  `references/gotchas.md` → "Raw JSON encoding" — it's short.

Two places where a service is used instead, and you should follow suit:

- **Calendar conferencing** — in Apps Script, `onCreateFunction` **must** return a
  `ConferenceDataService`-built object; raw JSON is the HTTP-runtime form only. See
  `references/hosts/calendar.md`.
- **Workspace Studio response objects** — the official samples use `AddOnsResponseService`
  builders. See `references/hosts/studio.md`.

## Return the right response type

Getting this wrong is a runtime error, and the cause is not obvious from the message.

| Function invoked by | Return | Shape |
|---|---|---|
| Manifest trigger (`homepageTrigger`, `contextualTriggers`, `onItemsSelectedTrigger`, …) | `RenderActions` | `{"action": {"navigations": [...]}}` |
| A widget's `onClick` action | `SubmitFormResponse` | `{"renderActions": {"action": {...}}}` |
| `TextInput.autoCompleteAction` | `GetAutocompleteResponse` | `{"autoComplete": {"items": [...]}}` |

The `onClick` case wraps the *same* `RenderActions` in an outer `renderActions` key.

## Confusable names

The platform grew in layers, so several ideas have **two nearly-identical names living in
different places**. Reading the docs correctly does not protect you here — both names are
real, both are documented, and the wrong one usually fails silently. Check this table before
trusting your memory.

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
| Studio, in code vs prose | `addOns.flows`, `event.workflow` — **code** | "Studio", "step", "flow" — **prose** |
| Studio inputs | `elementConfiguration.inputs` — **config** | `actionInvocation.inputs` — **execute** |
| "hostApp…" markup | `hostAppAction` — host **actions** (gmailAction…) | `hostAppDataSource` — widget **data** (workflowDataSource…) |
| Action parameters | **array** `[{key,value}]` — raw-JSON *write* only | **record** `{key: value}` — the event *read* AND the builder's `setParameters` |
| Casing | `current_version`, `min_version` — **snake_case** | everything else — **camelCase** |

None of these are typos to be corrected — each is right in its own context.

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
/**
 * Renders the homepage card.
 * @param {Object} e The event object from the host.
 * @return {Object} A RenderActions object.
 */
function getHomepage(e) {
  const card = {
    header: { title: 'Welcome!' },
    sections: [{
      widgets: [{ textParagraph: { text: 'Hello, World!' } }],
    }],
  };
  return { action: { navigations: [{ pushCard: card }] } };
}
```

Always include the `script.locale` scope — it's needed for correct locale/date handling.

## Where to look things up

Public docs are authoritative. **Defer to them over any local notes** — including this
skill — when they disagree.

| Need | URL |
|---|---|
| **Card + widget schema** (source of truth) | `developers.google.com/workspace/add-ons/reference/rpc/google.apps.card.v1` |
| **Manifest schema** (source of truth) | `developers.google.com/workspace/add-ons/reference/rpc/google.apps.script.type` |
| Manifest guide (examples) | `developers.google.com/workspace/add-ons/concepts/workspace-manifests` |
| Event object schema | `developers.google.com/workspace/add-ons/concepts/event-objects` |
| Add-ons overview | `developers.google.com/workspace/add-ons/overview` |
| HTTP runtime, token verification, deploy | `developers.google.com/workspace/add-ons/guides/alternate-runtimes` |
| Scopes | `developers.google.com/workspace/add-ons/concepts/workspace-scopes` |
| Third-party auth | `developers.google.com/workspace/add-ons/how-tos/non-google-services` |
| Workspace Studio (steps) | `developers.google.com/workspace/add-ons/studio` |
| Working samples | `developers.google.com/workspace/add-ons/samples` |
| What changed recently | `developers.google.com/workspace/add-ons/release-notes` |

### When pages disagree

Not all pages are equally current. Precedence for **schema** questions:

1. **`/workspace/add-ons/reference/rpc/*`** — the generated reference. Trust this.
2. Guides and concept pages under `/workspace/add-ons/`.
3. **`/apps-script/manifest/*` and `/apps-script/reference/*`** — these lag, and still
   document deprecated fields.

Known live example: `composeTrigger.actions` is current; `selectActions` is **deprecated**
but still shown in the Apps Script docs. See `references/hosts/gmail.md`.

**Don't mistake a stale page for a runtime difference.** Apps Script and HTTP share the same
manifest, cards, and event objects — only the *value* of `runFunction` changes (function name
vs. URL). If an Apps Script page and an HTTP page seem to show different keys for the same
feature, the likely answer is that one is out of date.

All add-on paths carry the `/workspace/` prefix. Some Studio pages still live under
`/workflows/` and redirect to `/studio/` — prefer `/studio/`.

## Reference files

Read these when the task touches them:

| File | Covers |
|---|---|
| `references/gotchas.md` | Failure modes worth checking before you ship |
| `references/authorization.md` | Google scopes, third-party sign-in, which prompt to return |
| `references/hosts/gmail.md` | Contextual/compose triggers, drafts, the access token rule |
| `references/hosts/drive-editors.md` | Drive, Docs/Sheets/Slides, file scope, link previews |
| `references/hosts/calendar.md` | Event triggers, conferencing, attendees, attachments |
| `references/hosts/chat.md` | Chat apps — configured in Cloud console, not the manifest |
| `references/hosts/meet.md` | **Meet — iframe web app, not cards. Read before anything else.** |
| `references/http-runtime.md` | Token validation, statelessness, deployment |
| `references/hosts/studio.md` | Workspace Studio steps: config/execute, variables, resources |
