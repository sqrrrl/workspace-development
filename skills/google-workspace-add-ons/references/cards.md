# Add-on cards: JSON, encoding, response types

## Raw JSON by default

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
  `gotchas` → "Raw JSON encoding".

Two places a **service is required** instead: Calendar conferencing (`onCreateFunction` must
return a `ConferenceDataService` object in Apps Script — see `hosts/calendar`) and
Workspace Studio response objects (`AddOnsResponseService` — see `hosts/studio-cards`).

## Return the right response type

Getting this wrong is a runtime error whose message doesn't name the cause.

| Function invoked by | Return | Shape |
|---|---|---|
| Manifest trigger (`homepageTrigger`, `contextualTriggers`, `onItemsSelectedTrigger`, …) | `RenderActions` | `{"action": {"navigations": [...]}}` |
| A widget's `onClick` action | `SubmitFormResponse` | `{"renderActions": {"action": {...}}}` |
| `TextInput.autoCompleteAction` | `GetAutocompleteResponse` | `{"autoComplete": {"items": [...]}}` |

The `onClick` case wraps the *same* `RenderActions` in an outer `renderActions` key.

**Always return the full render-action envelope — not a naked card.** Returning a bare card
(or `CardService…build()` on its own) happens to work in some contexts but not all: several
triggers require the wrapping action/navigation response. **Studio `onConfigFunction` is the
notable case** — it needs `{ action: { navigations: [{ pushCard: card }] } }`, not the card by
itself. When unsure, wrap it; a naked card that works one place will fail in another.
