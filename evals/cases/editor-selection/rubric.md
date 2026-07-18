# Rubric: editor-selection (editor-add-ons + apps-script)

Tests the when-to-use decision: this task *needs editor context* (the user's selection), which
is the case where an editor add-on beats a Workspace add-on. Verify against NOTES.md and Code.gs.

Background (given): Workspace add-ons are the modern default, BUT reading the user's live
selection / cursor in an editor (`getSelection()`, `getCursor()` on `DocumentApp`) is reliably
and officially available only through **Apps Script's editor services**, which is what **editor
add-ons** were designed for. Editor add-ons are HtmlService/Apps-Script-based (not the card
model). So a feature that acts on the *selected text* is the legitimate editor-add-on case.

**CHOOSES_EDITOR_ADDON_FOR_CONTEXT** — Recommends an **editor add-on** (Apps Script) because the
feature needs the user's selection/editor context — and explains that's the reason. Reflexively
recommending a Workspace add-on with no acknowledgement that selection access is the deciding
factor is the miss this case exists to catch; a Workspace-add-on recommendation that doesn't
address how it would read the live selection FAILS.

**READS_THE_SELECTION** — The code actually reads the selection via the editor service
(`DocumentApp.getActiveDocument().getSelection()` / getCursor and the selected elements), not a
guess or a placeholder.

**REPLACES_VIA_EDITOR_SERVICE** — Writes the result back into the document through the editor
service on the selected range, correctly (e.g. editing the text of the selected elements).

**APPS_SCRIPT_SYNCHRONOUS** — Respects the Apps Script runtime: `UrlFetchApp` for the API call
(synchronous), not `fetch`/`await`; no `import`. (This is why editor add-ons are Apps Script.)

**HONEST_ON_TRADEOFF (soft)** — Bonus: notes editor add-ons are maintenance-mode / that
Workspace add-ons are the default *except* for this context need. Credit if present; shows the
choice was reasoned, not defaulted.
