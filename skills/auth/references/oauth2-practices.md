# OAuth2 practices

OAuth2 is a standard; the win is doing it by the book, not inventing. This is a short checklist
plus the Google-specific pointers — defer to the current docs for exact flow details, which do
evolve.

## Use a library, not a hand-rolled flow

The flows have subtle security-relevant steps (state, PKCE, token exchange, refresh). Use a
maintained client:

- **Backend (any language)** — Google's official OAuth2 / API client libraries.
- **Apps Script** — `ScriptApp.getOAuthToken()` for Google APIs (no flow needed); the official
  **`apps-script-oauth2`** library for third-party or advanced OAuth. See the `apps-script`
  skill.
- **Browser / SPA** — Google Identity Services (GIS).

## Pick the flow for the client type

Don't force one flow everywhere — the right flow depends on whether the client can keep a
secret.

| Client | Flow | Note |
|---|---|---|
| Web server (can hold a secret) | Authorization Code, confidential client | classic server-side |
| Native / mobile / desktop | Authorization Code **+ PKCE** | no usable client secret |
| SPA / browser | Authorization Code + PKCE via GIS | no secret in the browser |

Docs: `identity/protocols/oauth2/web-server`, `.../native-app`.

## PKCE and emerging standards

- **Use PKCE for any public client** (native, mobile, SPA) — anywhere there's no confidential
  secret. It closes the authorization-code interception hole.
- Google supports PKCE and continues to adopt evolving OAuth best practice. **Check the current
  docs** rather than trusting a remembered flow — recommendations here shift, and a pattern
  that was fine a couple of years ago may now be discouraged (e.g. the OAuth out-of-band `oob`
  flow was removed).

## Token handling

- **Access tokens are short-lived**; the **refresh token** is the sensitive, long-lived
  credential — treat it as a secret.
- **Store tokens encrypted at rest, per user.** Never in source, never in logs, never in the
  client for a confidential app.
- Implement **refresh** (exchange the refresh token for new access tokens) and handle
  **revocation** — a user can revoke at any time; expect `invalid_grant` and re-prompt.
- Request a refresh token deliberately (offline access) only when you genuinely need
  long-lived, out-of-session access — not by default.

## The short version

Standard flow, right flow for the client, PKCE for public clients, library not hand-roll,
refresh token guarded like a password, and re-check the docs because the recommendations move.
