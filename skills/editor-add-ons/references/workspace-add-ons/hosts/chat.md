# Chat apps

Docs: `developers.google.com/workspace/chat`

This file covers Chat **within the add-on model** — the cards, events, dialogs, and in-place
updates. For the surrounding Chat-app picture — the reactive-vs-proactive split, the Chat REST
API for posting/space management, app-vs-user auth, and the legacy→add-on deprecation — see the
**`chat-apps`** skill, which composes this file with `rest-apis` and `auth`.

## Chat is configured differently

The manifest's `chat` block is nearly empty. **Interactive features are configured in the
Google Cloud console under the Google Chat API settings page**, not in `appsscript.json`:

- App URL / deployment target
- Slash commands and the functions they invoke
- Link unfurling URL patterns

Looking for these in the manifest is a dead end.

**`addOns.chat` is required and must be EMPTY.** All Chat configuration is external — it lives
in the Cloud console, not the manifest.

```json
"chat": {}
```

Putting fields in there is a dead end. If you find yourself reaching for one, the answer is in
the Chat API config page instead.

**`addOns.common` is ignored in Chat too.** Verbatim from `concepts/workspace-manifests`:
*"Common manifest configuration settings (including `addons.common`) are ignored in Chat. Use
the Chat API to configure the following Chat settings."* So the name, logo and homepage you set
in `common` do nothing here — they come from the Chat API config.

Net effect: **the manifest tells you almost nothing about a Chat app.** Two of the three things
you'd expect to configure there (identity, commands) are elsewhere, and the third block is
empty. That's the single most disorienting thing about Chat, and it's why looking for a
manifest field is usually the wrong instinct.

Chat apps are a large surface with their own docs, API, and lifecycle — arguably their own
skill. This file covers only enough to orient; go to the Chat docs for real work.

## Event object

`e.chat` has a `type` and a matching payload property — read the payload that corresponds to
the type:

| `type` | Payload |
|---|---|
| `MESSAGE` | `messagePayload` |
| `CARD_CLICKED` | `buttonClickedPayload` |
| `ADDED_TO_SPACE` | `addedToSpacePayload` |
| `REMOVED_FROM_SPACE` | `removedFromSpacePayload` |

Also `appCommandPayload` (slash commands), `widgetUpdatedPayload`, plus top-level `user`,
`space`, `eventTime`.

## Updating a card

Two mechanisms, for two different jobs:

- **`modifyOperations`** — partial, in-place mutation of a card that's already displayed:
  `insertSection`, `removeSection`, `replaceSection`, `insertWidget`, `removeWidget`,
  `replaceWidget`, `updateWidget`. Targets elements by `id`, so anything you intend to modify
  needs one. Works in **both messages and dialogs**. Reach for this when you're changing part
  of a card in response to a click.
- **`updateMessageAction`** (under `hostAppDataAction.chatDataAction`) — replaces the whole
  card of a message the app posted. The bigger hammer; use it when you're genuinely swapping
  the content rather than mutating part of it.

`modifyOperations` is not Chat-only: **Workspace Studio config cards use it too**, and there
it's the *only* update path, since Studio has no card navigation. See `references/workspace-add-ons/hosts/studio.md`.

**Dialogs** — Chat-only. A two-step modal flow:

1. Open: a button's action sets `"interaction": "OPEN_DIALOG"`.
2. Close: return `RenderActions` with `endNavigation` set to `CLOSE_DIALOG`.

`CardFixedFooter` works in dialogs but **not** in regular Chat card messages.

## Host data sources

Populate a `SelectionInput` from Chat itself:

```json
{
  "selectionInput": {
    "name": "space_selector",
    "label": "Select a space",
    "type": "DROPDOWN",
    "platformDataSource": {
      "hostAppDataSource": {
        "chatDataSource": { "spaceDataSource": { "defaultToCurrentSpace": true } }
      }
    }
  }
}
```

`commonDataSource` also accepts `USER`, `DRIVE`, `EMOJI`.

## Messages

Create or update messages via `hostAppDataAction.chatDataAction`:
`createMessageAction`, `updateMessageAction`, `updateInlinePreviewAction`. Each takes a Chat
API `Message`.
