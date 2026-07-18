---
name: editor-add-ons
description: Google Workspace Editor add-ons — the older Apps-Script/HtmlService add-ons that extend Docs, Sheets, Slides, and Forms with sidebars, dialogs, custom menus, and Sheets custom functions. Use when you specifically need editor context (cursor/selection), a custom menu, or Sheets custom functions in a distributable add-on. Triggers on "editor add-on", "Docs/Sheets/Slides add-on", "sidebar in Docs", "getCursor", "getSelection", "custom menu add-on".
---

# Editor add-ons

The older add-on model for **Docs, Sheets, Slides, and Forms**: HTML sidebars and dialogs,
custom menus, and Sheets custom functions, built in Apps Script and distributable via the
Marketplace.

## Read this first: maintenance mode — usually prefer a Workspace add-on

**Editor add-ons are in maintenance mode. They are *not* deprecated**, but they aren't where
new investment goes. For a straightforward add-on, build a **Workspace add-on** instead —
it's the current model, spans multiple hosts, and can run on HTTP or Apps Script.
→ `references/workspace-add-ons.md`.

So the decision is: **default to a Workspace add-on; choose an editor add-on only for the
specific capabilities below that it still does better.**

## When an editor add-on is still the right choice

Three real cases — this is the whole reason the skill exists:

1. **You need editor *context* — cursor position, selected text/range/object.** This is the big
   one. `DocumentApp`/`SpreadsheetApp`/`SlidesApp` expose the user's live selection and cursor
   (`getCursor()`, `getSelection()`, active range, selected page elements) — and editor add-ons
   were **designed** for this. It's reliably and officially available only through Apps Script's
   editor services. (A Workspace add-on *can* reach it if it's Apps-Script-backed, but that's an
   unofficial side effect, not the intended path.) If your feature acts on what the user has
   selected, this is your case.

2. **You need to extend the editor's top menu.** Custom menus via the Apps Script `Ui` service
   (`onOpen` → `createMenu`) live in the editor's menu bar. → `references/apps-script/ui.md`.

3. **You need Sheets custom functions** (`=MYFUNC(...)`) as part of a distributable add-on.
   → `references/apps-script/custom-functions.md`.

If none of these apply, you almost certainly want a Workspace add-on.

## Architecture: HtmlService, and Apps Script only

Two things that make editor add-ons concretely different from Workspace add-ons:

- **The UI is HTML in an iframe** (`HtmlService` — sidebars and dialogs you build with
  HTML/CSS/JS), **not** the Card JSON model. So the add-ons skill's "never write HTML, UI is
  cards" mandate does **not** apply here — an editor add-on's UI genuinely is HTML.
- **It must be implemented in Apps Script.** Unlike Workspace add-ons (HTTP *or* Apps Script),
  an editor add-on has no HTTP runtime option — it's Apps Script, full stop.

The building blocks are all Apps Script, and the `apps-script` skill covers them: `HtmlService`
sidebars/dialogs and the `Ui` service, custom functions, and the editor services
(`DocumentApp` et al.) for context. This skill is the *when/why*; the *how* is Apps Script.

## Otherwise: mature and low-surprise

Editor add-ons have been around a long time — **lots of samples, reasonably documented, few
gotchas.** Once you've decided to build one (for a reason above), it's well-trodden ground; lean
on the samples and docs.

## Where to look things up

| Need | URL |
|---|---|
| Add-on types (editor vs Workspace) | `developers.google.com/workspace/add-ons/concepts/types` |
| Building editor interfaces | `developers.google.com/workspace/add-ons/editors/gsao/building-editor-interfaces` |
| Editor actions | `developers.google.com/workspace/add-ons/editors/gsao/editor-actions` |
| Menus (`Ui` service) | `developers.google.com/apps-script/guides/menus` |
| Dialogs & sidebars (`HtmlService`) | `developers.google.com/apps-script/guides/dialogs` |
| Editor context (cursor/selection) | `developers.google.com/apps-script/reference/document/document-app` |
| The Apps Script platform (UI, custom functions, services) | → `references/apps-script.md` |
| The modern alternative | → `references/workspace-add-ons.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`apps-script`** → `references/apps-script.md` (details under `references/apps-script/`)
- **`workspace-add-ons`** → `references/workspace-add-ons.md` (details under `references/workspace-add-ons/`)
