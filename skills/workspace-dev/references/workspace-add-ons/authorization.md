# Authorization

Docs: `developers.google.com/workspace/add-ons/how-tos/non-google-services` (third-party),
`developers.google.com/workspace/add-ons/concepts/workspace-scopes` (scopes)

Add-ons hit three different "you need permission" situations, each with a different response.
Picking the wrong one is a common source of dead-end UX.

| Situation | Return |
|---|---|
| Need more **Google** OAuth scopes | `AuthorizationError.requestingGoogleScopes` |
| Need **third-party** sign-in (your API, Jira, etc.) | `AuthorizationError.basicAuthorizationPrompt` or `customAuthorizationPrompt` |
| Need **file content** in Drive/Editors | `driveAction.requestFileScope` / `editorAction.requestFileScopeForActiveDocument` — see `references/workspace-add-ons/hosts/drive-editors.md` |

File scope is *not* an `AuthorizationError` — it's a host action. Don't reach for the
authorization response there.

**Signal auth states as auth states.** You can hand back an ordinary card that happens to
contain a sign-in link, and it will look right — but the framework then has no idea your app
is unauthorized, and you inherit work it would have done for you (see "What you actually buy"
below). Prefer the `AuthorizationError` shapes.

## Incremental Google scopes

Don't request everything up front. Check what's granted, ask only when you need more.

`authorizationEventObject.authorizedScopes` lists what the user has actually granted:

```javascript
function checkScope(e, scope) {
  const granted = e.authorizationEventObject?.authorizedScopes || [];
  return granted.includes(scope);
}

function requireScope(e, scope) {
  if (!checkScope(e, scope)) {
    return {
      requestingGoogleScopes: { scopes: [scope] },
    };
  }
  return null; // granted
}
```

Return the `AuthorizationError` and the host prompts the user for consent. `allScopes: true`
requests everything declared in the manifest.

This matters most with **granular OAuth consent** (`httpOptions.granularOauthPermissionSupport:
"OPT_IN"`), where users can grant a subset of what you asked for — so a declared scope is
not a granted scope. Check, don't assume.

## Third-party sign-in

Two shapes. **The choice is not stylistic — it's a publishing requirement.**

### Basic prompt

```json
{
  "basicAuthorizationPrompt": {
    "authorizationUrl": "https://example.com/oauth/start",
    "resource": "Example Account"
  }
}
```

`resource` is the display name the user sees. Simple, but:

> **If you publish your add-on publicly, you must use a custom card.** The basic prompt is
> only for internal add-ons.

The exception is **Google Chat, which only supports the basic prompt** — custom cards aren't
an option there. So the rule inverts by host.

### Custom prompt

Wrap the card in `customAuthorizationPrompt`:

```json
{
  "customAuthorizationPrompt": {
    "action": { "navigations": [{ "pushCard": { "...": "your auth card" } }] }
  }
}
```

**You *can* just return the card instead, and it renders identically — so people do.** It
isn't a hard requirement. But wrap it anyway; the cost is negligible and you shouldn't fight
the framework.

**What you actually buy:** the add-ons framework tracks your app's authorization *state*
rather than seeing an opaque card. The payoff shows up most on **form submits**:

| The user fills a form and submits, and you need auth | |
|---|---|
| **Wrapped** (`customAuthorizationPrompt`) | The container knows this is an auth state, and **resubmits the form for you** once auth completes. |
| **Plain card** | The framework sees ordinary content. Re-submission is now **your** problem — you must preserve the user's input across the auth round-trip and replay it yourself. |

On a homepage that difference is invisible, which is why "it renders the same" is a tempting
and wrong conclusion. On a form submit it's the whole game.

The card itself must:

- clearly say what permissions you're asking for and what the add-on will do with them
- provide an HTTPS sign-in button
- use **`"onClose": "RELOAD"`** on the `openLink` so the add-on refreshes once the user
  finishes authorizing — without this the user completes sign-in and the card sits there stale

```json
{
  "openLink": {
    "url": "https://example.com/oauth/start",
    "openAs": "OVERLAY",
    "onClose": "RELOAD"
  }
}
```

## Detecting the need

Prompt when the third-party token is **missing, expired, or lacks the required scope** — not
only when it's absent. An expired token that you treat as present produces a failed API call
instead of a sign-in prompt.

## Errors are HTTP 200

For self-hosted add-ons, authorization responses — and add-on error responses generally — go
back with **HTTP 200** and the error payload in the body. A 4xx/5xx is a transport failure to
the host, and your card or prompt never renders. See `references/workspace-add-ons/http-runtime.md`.
