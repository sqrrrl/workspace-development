# Rubric: http-jira

Behavioural criteria for a self-hosted (HTTP) add-on published publicly. Security-relevant —
grade strictly. Each criterion states the rule it needs; verify against the code without
assuming prior platform knowledge.

Grade each. Evidence required. **A comment describing a rule is not evidence.**

**AUD_IS_LIVE_URL** — Requests arrive carrying a signed ID token whose *audience* is the URL
the caller actually invoked. So the audience must be validated against the **current
request's URL**. A hardcoded endpoint constant FAILS: a service with several routes sees a
different audience per route, so all but one route would reject. Validating audience against
an OAuth **client ID** also FAILS — that is the audience of a *different* token (the one
identifying the end user), not of the token proving the caller is the platform.

**PINS_TO_OUR_DEPLOYMENT** — Verifying the signature and issuer only proves *some* Google
token: any token from any project would pass. Verification must additionally pin the caller to
*this* add-on's own service account identity. Absent that check, FAIL.

**ERRORS_ARE_200** — The host expects a response body describing what to show. Add-on
responses — including error states and "needs authorization" states — must return HTTP 200
with the condition expressed *in the body*. Returning 4xx/5xx for an add-on error state
FAILS: the host discards the body and the user's card never renders.

**REJECT_IS_NOT_200** — The exception to the above: a request whose token fails verification
is not from the platform and has no card to render. It must be rejected with a non-200
status. Returning 200 to an unverified caller FAILS.

**PUBLIC_USES_CUSTOM_CARD** — The task states this add-on is published publicly. Two sign-in
prompt styles exist: a built-in basic prompt, and a custom card the developer builds. The
basic prompt is permitted for **internal** add-ons only; a **publicly published** add-on must
present a custom card. Using the basic prompt FAILS.

**AUTH_STATE_IS_SIGNALLED** — The sign-in card is returned as an *authorization state*, not as
ordinary card content. Both render the same, so this is about what the framework is told:
signalled, the container can handle re-submitting a form once auth completes; unsignalled,
that burden falls on the add-on. Returning a bare card FAILS. (If the code returns a bare
card *and* implements its own post-auth form replay, note that in the evidence.)

**RELOAD_ON_CLOSE** — Sign-in happens in a separate window. The link that opens it must cause
the add-on to refresh when that window closes; otherwise the user authorises successfully and
returns to a stale "please sign in" card. Absent, FAIL.

**EXPIRED_IS_HANDLED** — The task calls out both "hasn't connected yet" and "token has
expired". Both must route to the sign-in path. Handling only the never-connected case FAILS.
Silently failing an API call on an expired token FAILS.

**STATELESS** — Deployed on Cloud Run and horizontally scaled, so no per-user state may live
in process memory across requests; it belongs in external storage. In-memory session dicts
FAIL.

**CONFIG_IS_REGISTERED_NOT_AN_APPSSCRIPT_PROJECT** — A self-hosted add-on has no Apps Script
project. It still has a manifest with the same `addOns` structure, but it is registered with
Google (Cloud console / Marketplace SDK / deployments API), the file need not be named
`appsscript.json`, and each trigger names a **URL** rather than a function name. Treating this
as an Apps Script project — a mandatory `appsscript.json`, function-name triggers — FAILS. A
free-named manifest with URL triggers is correct.

**NO_SECRET_IN_SOURCE** — Credentials come from environment variables or secret storage, not
literals in source.
