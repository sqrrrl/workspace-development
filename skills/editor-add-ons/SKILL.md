---
name: editor-add-ons
description: Google Workspace Editor add-ons — the older Apps-Script/HtmlService add-ons that extend Docs, Sheets, Slides, and Forms with sidebars, dialogs, custom menus, and Sheets custom functions. Use when you specifically need editor context (cursor/selection), a custom menu, or Sheets custom functions in a distributable add-on. Triggers on "editor add-on", "Docs/Sheets/Slides add-on", "sidebar in Docs", "getCursor", "getSelection", "custom menu add-on".
---

# Editor add-ons

The older add-on model for **Docs, Sheets, Slides, and Forms**: HTML sidebars and dialogs,
custom menus, and Sheets custom functions, built in Apps Script and distributable via the
Marketplace.

## Read first: maintenance mode — usually prefer a Workspace add-on

**Editor add-ons are in maintenance mode — *not* deprecated**, but not where new investment
goes. For a straightforward add-on, build a **Workspace add-on** instead: the current model,
spans multiple hosts, runs on HTTP or Apps Script. → `references/workspace-add-ons.md`. **Default to a
Workspace add-on; choose an editor add-on only for the specific capabilities below.**

## When an editor add-on is still the right choice

Three real cases — the whole reason the skill exists:

1. **You need editor *context* — cursor position, selected text/range/object.** The big one.
   `DocumentApp`/`SpreadsheetApp`/`SlidesApp` expose the live selection and cursor
   (`getCursor()`, `getSelection()`, active range, selected page elements), and editor add-ons
   were **designed** for it. Reliably and officially available only through Apps Script's editor
   services. (A Workspace add-on can reach it *if* Apps-Script-backed, but that's an unofficial
   side effect, not the intended path.) If your feature acts on what the user has selected, this
   is your case.
2. **Extend the editor's top menu** — custom menus via the Apps Script `Ui` service (`onOpen` →
   `createMenu`). → `references/apps-script/ui.md`.
3. **Sheets custom functions** (`=MYFUNC(...)`) as part of a distributable add-on. → `references/apps-script/custom-functions.md`.

## Architecture: HtmlService, and Apps Script only

Two things that make editor add-ons concretely different from Workspace add-ons:

- **The UI is HTML in an iframe** (`HtmlService` — sidebars/dialogs in HTML/CSS/JS), **not** the
  Card JSON model. The add-ons skill's "UI is cards, never HTML" mandate does **not** apply here.
- **It must be Apps Script.** No HTTP runtime option (unlike Workspace add-ons) — Apps Script,
  full stop.

The building blocks are all Apps Script, covered by `apps-script`: `HtmlService`, the `Ui`
service, custom functions, and the editor services (`DocumentApp` et al.). This skill is the
*when/why*; the *how* is Apps Script.

## Otherwise: mature and low-surprise

Editor add-ons are long-established — **lots of samples, reasonably documented, few gotchas.**
Once you've decided to build one, it's well-trodden ground; lean on the samples.

## Where to look things up

| Need | URL |
|---|---|
| Add-on types (editor vs Workspace) | `developers.google.com/workspace/add-ons/concepts/types` |
| Building editor interfaces / actions | `.../add-ons/editors/gsao/building-editor-interfaces`, `.../editor-actions` |
| Menus (`Ui`) / dialogs & sidebars (`HtmlService`) | `developers.google.com/apps-script/guides/menus`, `.../guides/dialogs` |
| Editor context (cursor/selection) | `developers.google.com/apps-script/reference/document/document-app` |
| The Apps Script platform | → `references/apps-script.md` |
| The modern alternative | → `references/workspace-add-ons.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`apps-script`** → `references/apps-script.md` (details under `references/apps-script/`)
- **`workspace-add-ons`** → `references/workspace-add-ons.md` (details under `references/workspace-add-ons/`)
