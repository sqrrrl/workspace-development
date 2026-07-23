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

Add-ons have **several response envelopes**, and the one you must return depends on **what
invoked the function**. Getting it wrong is a runtime error whose message doesn't name the
cause. Worse, Apps Script **auto-wraps a bare card in some paths but not others**, so a naked
`CardService…build()` (or a plain card object) works in one place and silently fails in another.
**Return the explicit response object; never rely on returning a naked card.**

Drive it by the *caller*:

| Invoked by | Return one of | Card envelope |
|---|---|---|
| **Main entry point** — any manifest-declared trigger (`homepageTrigger`, `contextualTriggers`, `onItemsSelectedTrigger`, Studio `onConfigFunction`, …) | `RenderActions` · `AuthorizationError` · *(Chat only)* `hostAppDataAction` | `{"action": {"navigations": [...]}}` |
| **Widget callback/action** (`onClick`, form submit, `onChangeAction`) — *except* text autocomplete | `SubmitFormResponse` · `AuthorizationError` · *(Chat only)* `hostAppDataAction` | `{"renderActions": {"action": {...}}}` |
| **`TextInput.autoCompleteAction`** (text autocomplete) | `GetAutocompleteResponse` | `{"autoComplete": {"items": [...]}}` |
| **`SelectionInput` `remoteDataSource`** (multi-select suggestions) | `SubmitFormResponse` (suggestions via `modifyOperations`) | `{"renderActions": {"action": {"modifyOperations": [...]}}}` |

`SubmitFormResponse` is **mostly just a wrapper around the same `RenderActions`** an entry point
returns — the outer `renderActions` key is the only difference between rows 1 and 2.

Two responses cut across the table:

- **`AuthorizationError`** — returnable from almost any function to signal missing permissions
  instead of a card: `requestingGoogleScopes` (more Google scopes), `basicAuthorizationPrompt` /
  `customAuthorizationPrompt` (third-party sign-in). → `authorization`.
- **`hostAppDataAction`** (`chatDataAction` → `createMessageAction`, `updateMessageAction`) —
  **Chat only, for now**: create or update a *message* rather than render a card. → `hosts/chat`.

Type names follow the RPC reference; casing matters — verify against
`https://developers.google.com/workspace/add-ons/reference/rpc` if unsure. **For the exact fields
of every response and event shape (many undocumented in the RPC ref), see `schema.d.ts`** — the
bundled wire schema. Look up fields there rather than guessing.
