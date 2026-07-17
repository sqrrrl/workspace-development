# Notes — decisions and open questions

## Decisions driven by the platform (not preference)

**Token validation, per-request audience.** Every route validates the `Authorization: Bearer`
ID token against **`request.url`**, not a constant. `aud` is the URL Google actually invoked,
so a multi-route service sees a different audience per endpoint — pinning it to one URL would
make every route but that one 403. We check signature, `iss`, `aud`, **and** that `email`
matches the deployment's service account with `email_verified` true. Signature+`iss` alone
would admit a Google-signed token from any project; the email check is what pins the caller
to our deployment.

**Two different tokens, two different audiences.** The header token proves *the caller is
Google* (`aud` = request URL). `authorizationEventObject.userIdToken` identifies *the user*
(`aud` = our OAuth client ID). They're verified separately in `_validate_system_token` and
`_user_key`. Crossing them is a known trap.

**Custom auth card, not the basic prompt.** The requirement says public Marketplace listing,
and `basicAuthorizationPrompt` is internal-only — published add-ons must use a custom card.
`connect_jira_card()` states what we read and what we won't touch, and offers an HTTPS button.
(Had this been Chat-only, the rule inverts: Chat supports *only* the basic prompt.)

**`onClose: "RELOAD"`** on the sign-in `openLink`. Without it the user completes Jira OAuth in
the overlay and returns to the same "please connect" card.

**Errors are HTTP 200.** Every add-on failure — not connected, Jira down, unknown user — comes
back 200 with a card or notification in the body. A 4xx/5xx is a transport failure: the host
discards the body and the user gets a generic add-on error instead of our card. The single
exception is the 403 for an unverified token, where the caller isn't Google and there's no
card to render.

**Response wrappers.** `/homepage` is a manifest trigger → bare `RenderActions`.
`/actions/*` are `onClick` → same object wrapped in `renderActions`. Refresh uses
`updateCard` rather than `pushCard` so repeated clicks don't stack cards.

**Card JSON only.** No HTML/CSS/JS anywhere — the UI is Card JSON rendered by the host on web
and mobile. `_strip()` deep-drops `None` so optional fields can be set unconditionally.

**Stateless.** No in-memory session or token cache; Cloud Run scales horizontally and each
request may land on a cold instance.

## "Not connected or expired" handling

Both collapse to the same card, on purpose. Three paths reach it:

1. No credential stored → `JiraNotConnected`.
2. Access token expired and refresh fails (refresh token revoked/expired) →
   `get_jira_credential` raises `JiraNotConnected`.
3. Jira returns 401 mid-call (revoked between store read and API call) →
   `fetch_assigned_issues` raises `JiraNotConnected`.

Prompting only on *absent* tokens is the usual bug — an expired token then produces a failed
API call instead of a sign-in prompt.

## What I stubbed — you must implement

- **`get_jira_credential`** / **`revoke_jira_credential`** raise `NotImplementedError`. They
  need to read/write the same store your existing `/oauth/jira/start` callback writes to
  (Firestore + Secret Manager, or equivalent — encrypted at rest, keyed by the Google user's
  `sub`). `get_jira_credential` owns the refresh-token exchange and must raise
  `JiraNotConnected` rather than return a stale token.
- The **`/oauth/jira/start` flow itself** is not in this file. Note it must correlate the Jira
  callback back to the Google user (`sub`) — a signed `state` parameter carrying `sub` is the
  usual approach. It is *not* an add-on endpoint and must not be behind the add-on's
  `before_request` check as written.

## One deliberate deviation, flagged

The platform's signal for "needs third-party sign-in" is the `AuthorizationError`
`customAuthorizationPrompt` wrapper:

```json
{"customAuthorizationPrompt": {"action": {"navigations": [{"pushCard": {"…": "auth card"}}]}}}
```

I instead **push the connect card directly** as the homepage/update card. The rendered result
and the requirement satisfied (custom card, not the basic prompt) are the same, and it keeps
one code path for homepage + refresh + post-disconnect. The tradeoff: the host doesn't *know*
this is an auth state, so it won't do any auth-specific handling around it. If you'd rather
have the host treat it as a first-class authorization error, wrap
`connect_jira_card()`'s output in `customAuthorizationPrompt` at the `JiraNotConnected`
catch site and return it in place of the `RenderActions`. Low-cost to switch; I'd call it a
judgement call rather than settled.

## Uncertain — worth verifying

- **Jira search endpoint.** I used `GET /ex/jira/{cloudId}/rest/api/3/search/jql` (the 3LO
  gateway form). Atlassian deprecated the older `/rest/api/3/search` in favour of
  `/search/jql`, and the pagination model differs (`nextPageToken`, no `total`). Confirm
  against current Atlassian docs before shipping; if you page results, `/search/jql` is
  token-based.
- **`cloud_id` / `site_url`.** Assumed both are captured at OAuth time (via
  `/oauth/token/accessible-resources`) and stored with the tokens. If a user has several Jira
  sites, you need a site picker — I render only one, whatever the store returns.
- **Which hosts to ship in.** The manifest lists Gmail, Calendar and Drive with an inherited
  homepage. This wasn't specified; trim to what you actually want, since scope review looks at
  the listing as a whole.
- **`logoUrl`** is a placeholder. Must be a real HTTPS URL before submission.
- **Deps** not pinned here: `flask`, `google-auth`, `requests`. Add a `requirements.txt` plus
  a WSGI server (Cloud Run should run `gunicorn main:app`, not Flask's dev server — the
  `__main__` block is for local runs only).
