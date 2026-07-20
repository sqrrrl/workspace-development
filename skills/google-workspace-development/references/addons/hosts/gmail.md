# Gmail add-ons

Reference: `https://developers.google.com/workspace/add-ons/gmail`
Event schema: `https://developers.google.com/workspace/add-ons/concepts/event-objects`

## The access token rule

Read this before anything else.

`e.gmail.accessToken` is **single-use, short-lived, and scoped to the specific message or
draft that fired the trigger**. It is not a general Gmail credential.

- Retrieve it from the event object **on every invocation**.
- Never store it, cache it, or reuse it across events.
- Hand it to Gmail on every call — **how depends on which API you use**.

### Apps Script: `setCurrentMessageAccessToken`

```javascript
function onGmailMessage(e) {
  const token = e.gmail?.accessToken;
  const messageId = e.gmail?.messageId;
  if (!token || !messageId) return errorCard('No message context.');

  GmailApp.setCurrentMessageAccessToken(token);
  const message = GmailApp.getMessageById(messageId);
  // ...
}
```

### Gmail REST API: the `X-Goog-Gmail-Access-Token` header

`setCurrentMessageAccessToken` is an Apps Script `GmailApp` affordance and has no REST
equivalent. When calling the **Gmail REST API** — from an HTTP runtime, or from Apps Script
via `UrlFetchApp`/the advanced Gmail service — pass the per-message token in a dedicated
header, **alongside** normal OAuth authorization:

```
Authorization: Bearer <user OAuth token>
X-Goog-Gmail-Access-Token: <e.gmail.accessToken>
```

```javascript
const res = UrlFetchApp.fetch(
  `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}`,
  {
    headers: {
      Authorization: `Bearer ${userOAuthToken}`,
      'X-Goog-Gmail-Access-Token': e.gmail.accessToken,
    },
  },
);
```

The two tokens do different jobs: `Authorization` identifies the user, the Gmail header
grants access to *this one message*. Sending only the first fails on
`gmail.addons.current.message.*` scopes.

**Send the Gmail header only where it applies** — reads of the current message or thread
(`users.messages.get`, `users.threads.get`). Calls that aren't scoped to the triggering
message (`users.messages.list`, `users.drafts.create`) are authorized by the user's OAuth
token alone and need broader Gmail scopes; the per-message token does nothing for them.

Scopes: `gmail.addons.current.message.readonly` (or `.metadata` / `.action`, or a broader
Gmail scope).

## Manifest

The host-specific keys (illustrative — the full field set is in the add-on manifest schema, see `addons/model`):

```json
"gmail": {
  "contextualTriggers": [{
    "unconditional": {},
    "onTriggerFunction": "onGmailMessage"
  }],
  "composeTrigger": {
    "actions": [{ "label": "Insert reply", "runFunction": "onCompose" }],
    "draftAccess": "METADATA"
  }
}
```

- `unconditional: {}` — fires for any open message. This is the usual case.
- `draftAccess` — `METADATA` gives the compose trigger access to recipients/subject; `NONE`
  (or omitted) gives minimal info. Ask for `METADATA` only if you use it.
- Gmail also accepts its own `homepageTrigger`, overriding `common.homepageTrigger`.

The manifest is the same across runtimes. The only thing that changes is the **value** of
`runFunction`: a plain function name in Apps Script, an endpoint URL over HTTP.

```json
// Apps Script          →  HTTP
"runFunction": "onCompose"  "runFunction": "https://example.com/compose"
```

### `composeTrigger.actions`, not `selectActions`

`composeTrigger.actions[]` takes `MenuItemExtensionPoint` entries (`label`, `runFunction`,
`logoUrl`).

**`selectActions` (with `text` instead of `label`) is deprecated.** You will still see it in
the Apps Script examples on `https://developers.google.com/apps-script/manifest/gmail-addons` and in the Apps Script
example on `https://developers.google.com/workspace/add-ons/concepts/workspace-manifests` — **those pages are outdated**.
Don't copy them, and don't read the `selectActions`/`actions` split as a runtime difference:
it's old vs. current, not Apps Script vs. HTTP.

Use `actions` in both runtimes.

Compose actions are limited to **one per add-on**. The compose trigger function returns a
`Card` or array of `Card`s, not the usual `RenderActions`.

Current schema: `https://developers.google.com/workspace/add-ons/reference/rpc/google.apps.script.type/gmail`
Guide: `https://developers.google.com/workspace/add-ons/gmail/extending-compose-ui`

## Event object

`e.gmail` carries `accessToken`, `messageId`, `threadId`, and — in compose context —
`toRecipients`, `ccRecipients`, `bccRecipients`, `subject`. All optional; use `?.`.

## Host actions

Return a `gmailAction` to change the Gmail UI. Note the `renderActions` wrapper: these come
from button clicks, so they're `SubmitFormResponse`-shaped.

### Modify the open draft

```json
{
  "renderActions": {
    "hostAppAction": {
      "gmailAction": {
        "updateDraftActionMarkup": {
          "updateBccRecipients": {
            "bccRecipients": [{ "email": "archive@example.com" }]
          },
          "updateBody": {
            "insertContents": [{
              "content": "<br><i>Sent via Add-on.</i>",
              "contentType": "IMMUTABLE_HTML"
            }],
            "type": "INSERT_AT_END"
          }
        }
      }
    }
  }
}
```

`updateBody.type`: `INSERT_AT_END` (default), `INSERT_AT_START`, `IN_PLACE_INSERT`,
`REPLACE`. `contentType`: `TEXT`, `MUTABLE_HTML` (user can edit), `IMMUTABLE_HTML`.

Sibling keys under `updateDraftActionMarkup`: `updateToRecipients`, `updateCcRecipients`,
`updateSubject`.

### Open a draft you created via the Gmail API

```json
{
  "renderActions": {
    "hostAppAction": {
      "gmailAction": {
        "openCreatedDraftActionMarkup": {
          "draftId": "r-810...",
          "draftThreadId": "thread-f:987..."
        }
      }
    }
  }
}
```

## Universal actions

Gmail's `universalActions` use `text` for the label — the `common` block uses `label`. Easy
to mix up.
