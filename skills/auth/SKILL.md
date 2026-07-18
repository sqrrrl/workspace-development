---
name: auth
description: Authenticate and authorize access to Google Workspace / Google APIs — choosing between user OAuth2, service accounts, and domain-wide delegation, plus scopes, consent, and incremental authorization. Use when deciding an auth model, wiring an OAuth2 flow, handling scopes/consent, or considering a service account. Triggers on "OAuth", "service account", "domain-wide delegation", "scopes", "consent screen", "getOAuthToken", "impersonate user".
requires: []
---

# Auth for Google Workspace / Google APIs

OAuth2 itself is a standard and well-understood — the mechanics aren't the hard part, and the
official libraries handle them. **The hard part is choosing the right model and keeping access
minimal.** That's what this skill is for. It's cross-cutting: `rest-apis`, `admin-sdk`,
`workspace-add-ons`, and `mcp-servers` all point here.

If you take one thing: **use standard user OAuth2, ask for the fewest scopes, at the moment you
need them.** Everything below is elaboration and the narrow exceptions.

## Choose the model — and default hard to the first

Three ways to authenticate to a Google API. They are **not interchangeable**; they answer
"whose data, and who consents." Pick the least powerful one that works — and that's almost
always the first.

| Model | Acts as | Use when | Reach for it… |
|---|---|---|---|
| **User OAuth2 (3-legged)** | the **consenting user** | almost everything — the user authorizes your app to act on *their* data | **by default** |
| **Service account as collaborator** | **itself** (a distinct non-human identity) | a backend needs to work on resources *shared with it* — a file in a **shared drive**, a **Doc it's been granted**, a calendar it's on. In Admin SDK, a service account can be **granted an admin role**. | rarely, and never to *own* data |
| **Service account + domain-wide delegation (DWD)** | **any user in a Workspace domain** (impersonation) | an enterprise app that *must* act as users without each user consenting — an **admin consents once for the whole domain** | almost never — see the warning |

**A service account can never *own* Workspace resources.** It has no My Drive, owns no files.
It only ever *collaborates* on things owned by users or shared drives. The old pattern of a
service account owning its own data is **no longer supported and is blocked in many APIs**
(this is the auth side of the ownership model in `rest-apis`). If a design has a service
account owning user-style data, the design is wrong — not the auth wiring.

### ⚠️ Domain-wide delegation is the nuclear option

DWD lets one service account **impersonate any user in the domain** — an admin grants it once,
for everyone, and no individual user consents or can see it. That is enormous, dangerous power:
the service-account key becomes a skeleton key to the whole domain's data.

- **Only for enterprise use cases where acting-as-the-user is mandatory** and an admin's
  domain-level consent is the intended model: **backup, security, compliance, DLP,
  e-discovery**. Not for convenience, not to skip building a consent flow.
- Treat the key like the crown jewels — its compromise is a domain-wide breach.
- If you're considering DWD to avoid asking users for consent, that's the wrong reason. Use
  user OAuth2.

**The steer:** if you find yourself past row 1, stop and confirm you actually need to be. Most
"I need a service account" instincts are really "I have a backend" — and a backend uses **user
OAuth2** (with the user's refresh token), not a service account.

## Scopes: least-permissive, always

Ask for the **narrowest** scopes that do the job. Beyond ordinary least-privilege hygiene,
there's a Workspace-specific reason:

- Scopes are classified **sensitive** or **restricted** (e.g. reading Gmail, full Drive). For a
  **publicly published** app, sensitive/restricted scopes trigger a **Google verification /
  security review** before you can ship. Fewer and narrower scopes = less review friction, and
  for some scopes the difference between shippable and not.
- Prefer a narrow scope over a broad one even when both work: `drive.file` over `drive`,
  `gmail.readonly` over `gmail.modify`, a `.readonly` variant whenever you only read.

Scope list: `developers.google.com/identity/protocols/oauth2/scopes`.

## Incremental authorization: ask at the moment of use

Don't request everything up front. **Request each scope when the feature that needs it is first
used**, so the user sees a permission prompt they can connect to an action they just took.

- Minimizes what you hold, and makes consent legible — the user grants "export to Sheets" when
  they click *Export to Sheets*, not a wall of permissions at sign-in.
- **Always make it clear *why* you need the access.** Consent the user doesn't understand is
  consent you'll lose (revocation) and a worse security posture. Tie each request to a purpose.
- **Adding a scope to a live app: get it approved *before* requesting it.** A verified app that
  starts asking for a not-yet-approved scope shows every user the "unverified app" warning.
  Gate a new scope behind a feature flag so production consent doesn't include it until it's
  cleared. → `references/scopes-and-consent.md`.

## OAuth2 practices: standard, done properly

The flows are industry-standard; do them right rather than inventively.

- **Use a maintained OAuth2 library**, not a hand-rolled flow. Google's identity libraries per
  language; on **Apps Script**, use `apps-script-oauth2` (see the `apps-script` skill) or the
  built-in `ScriptApp.getOAuthToken()` for Google APIs.
- **Use PKCE** (native/mobile/SPA where there's no confidential secret).
  Google supports PKCE and continues to adopt emerging OAuth best practices — **check the
  current docs** rather than assuming a flow is still recommended.
- **Store tokens securely** (encrypted at rest, per-user, never in source or logs), and handle
  **refresh** — access tokens are short-lived; the refresh token is the sensitive long-lived
  credential. **Never store credentials in the session cookie / client-side** — Flask's default
  session is signed-but-*unencrypted*, so `session['credentials'] = {…client_secret,
  refresh_token…}` leaks both to the browser (a footgun Google's own Flask sample commits). See
  `references/oauth2-practices.md`.
- Pick the flow for the client type — web-server (confidential), native/mobile (PKCE), etc. —
  from the docs; don't force a web-server flow into a native app.

## Where to look things up

| Need | URL (`developers.google.com/…`) |
|---|---|
| OAuth2 overview & flows | `identity/protocols/oauth2` |
| Web-server flow (confidential client) | `identity/protocols/oauth2/web-server` |
| Native / mobile flow (PKCE) | `identity/protocols/oauth2/native-app` |
| Service accounts (incl. DWD setup) | `identity/protocols/oauth2/service-account` |
| Scope list + sensitive/restricted | `identity/protocols/oauth2/scopes` |
| OAuth consent screen config | `workspace/guides/configure-oauth-consent` |

## Reference files

| File | Covers |
|---|---|
| `references/service-accounts.md` | Collaborator vs DWD, the danger, when acting-as-user is mandatory |
| `references/scopes-and-consent.md` | Least-privilege, sensitive/restricted + review, incremental auth, the "why" |
| `references/oauth2-practices.md` | Flow-by-client-type, PKCE, token storage & refresh, per-runtime libs |
