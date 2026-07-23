# Add-ons: the model

Extend Gmail, Calendar, Drive, the Editors, Chat, and Workspace Studio with server-side code
that returns JSON-defined UI. This doc is the mental model and the mandates; the host specifics
are under `hosts/`, and the card details are in `cards`.

## Mental model

An add-on is **server-side**. Nothing you write runs in the user's browser (**except Meet** —
it's an iframe web app; see `hosts/meet`, most of this doc does not apply there).

```
user acts → host sends Event Object (JSON) → your function → Response Object (JSON) → host renders
```

Three things define it:

1. **Manifest** — `appsscript.json` (Apps Script) or the Cloud-console equivalent (HTTP).
   Declares identity, triggers, scopes.
2. **Trigger functions** — global functions named by the manifest.
3. **Cards** — JSON describing UI; the host renders it natively, web *and* mobile.

Runtime choice (Apps Script vs. self-hosted HTTP) and the response-envelope details are in
`runtime`; card construction and the response-type table are in `cards`.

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

Public docs are authoritative; defer to them over this doc when they disagree. For **schema**
questions the precedence is: (1) `/workspace/add-ons/reference/rpc/*` — the generated reference,
trust this; (2) guides/concept pages under `/workspace/add-ons/`; (3) `/apps-script/manifest/*`
and `/apps-script/reference/*` — these **lag and still show deprecated fields**. **Where the RPC
reference is silent — most response, event, and workflow shapes — use the bundled `schema.d.ts`
(the wire format as TypeScript types); it's the stop-gap for what Google hasn't documented.** Live example:
`composeTrigger.actions` is current, `selectActions` is deprecated but still in the Apps Script
docs. Apps Script and HTTP share the same manifest/cards/events — only `runFunction`'s value
differs (function name vs. URL) — so seeming key differences between an Apps Script and HTTP page
are usually one being stale, not a runtime difference.

| Need | URL |
|---|---|
| **Card + widget schema** (source of truth) | `https://developers.google.com/workspace/add-ons/reference/rpc/google.apps.card.v1` |
| **Manifest schema** (source of truth) | `https://developers.google.com/workspace/add-ons/reference/rpc/google.apps.script.type` |
| Manifest guide / event objects | `.../concepts/workspace-manifests`, `.../concepts/event-objects` |
| HTTP runtime, token verification, deploy | `https://developers.google.com/workspace/add-ons/guides/alternate-runtimes` |
| Scopes / third-party auth | `.../concepts/workspace-scopes`, `.../how-tos/non-google-services` |
| Studio / samples / release notes | `.../studio`, `.../samples`, `.../release-notes` |

All add-on paths carry `/workspace/`. Some Studio pages still live under `/workflows/` and
redirect to `/studio/` — prefer `/studio/`.

## Related docs

- `runtime` — Apps Script vs HTTP, the not-Node rules, token validation
- `cards` — card JSON, encoding, the response-type table
- `confusables` — nearly-identical names that live in different places
- `gotchas` — failure modes worth checking before you ship
- `authorization` — Google scopes, third-party sign-in, which prompt to return
- `addons/hosts/*` — per-host specifics (Gmail, Calendar, Drive/Editors, Meet, Studio)
