# Notes

## Decisions

**Identifying the user.** The core design problem: the homepage request from Google and
the browser hitting `/oauth/jira/start` are two unrelated contexts, and we need to tie
them to the same person. Solution:

1. Deployment sets `httpOptions.authorizationHeader: USER_ID_TOKEN`, so the homepage
   request carries the user's Google account id in the ID token's `sub`.
2. The "Connect Jira" button URL embeds a short-lived HMAC-signed **link token**
   containing that `sub`. `/oauth/jira/start` verifies it and folds the `sub` into the
   signed OAuth `state`, which comes back on the callback and tells us whose tokens we
   just got. The state doubles as CSRF protection.

Without step 2 the OAuth callback would have no idea which Google user to store tokens
against, and a bare `/oauth/jira/start` URL would be an open redirect / account-linking
hazard.

**Two auth failure cases, handled distinctly.** `JiraNeedsAuth(expired=False)` = never
connected → "Connect Jira". `JiraNeedsAuth(expired=True)` = refresh token rejected or
Jira returned 401/403 → we delete the stored record and show "Reconnect Jira". Live 401s
mid-call get one silent refresh-and-retry (`jira_get`) before we bother the user.

**Refresh token rotation.** Atlassian rotates refresh tokens on use, so
`refresh_jira_token` always persists a new `refresh_token` when one is returned. Missing
this is the classic way these integrations break after ~90 days.

**`onClose: RELOAD_ADD_ON`** on the Connect button means the homepage re-renders as soon
as the OAuth popup closes, so the user sees their issues without clicking anything else.

**Storage.** Firestore, one doc per Google user id. Deliberately simple.

**Scopes.** The add-on requests no meaningful Google scopes — all data comes from Jira
under the user's own Jira OAuth grant. This matters a lot for a public Marketplace
listing: sensitive or restricted scopes trigger OAuth verification plus a third-party
security assessment (real money, weeks of delay). Keep it at zero if you can.

## Things I'm not fully certain about — verify before shipping

- **`httpOptions` placement.** I've put it under `addOns` (sibling of `common`/`gmail`).
  I'm fairly confident but not certain it isn't top-level or under `addOns.common`.
  `gcloud workspace-add-ons deployments create` will reject an unknown field, so a
  failed create tells you immediately — try the alternatives if it errors.

- **`oauthScopes` with an empty/near-empty list.** I listed one non-sensitive scope
  because I believe the deployment requires a non-empty array. If it accepts `[]`,
  prefer that.

- **`USER_ID_TOKEN` audience.** I've assumed `aud` = the Cloud project's OAuth client id
  and `iss` = accounts.google.com. Log the raw claims once on a real request and confirm
  before you rely on the check; if `aud` is the project number instead, adjust
  `require_google_caller`. (If `USER_ID_TOKEN` turns out not to provide user identity the
  way I expect, the fallback is `SYSTEM_ID_TOKEN` + requesting an ID-token-bearing user
  scope, which is more scope cost — hence the preference for this route.)

- **The authorization-prompt response.** Workspace add-ons have a dedicated
  "needs third-party auth" response (the HTTP equivalent of Apps Script's
  `AuthorizationException`, something like a top-level
  `{"basicAuthorizationPrompt": {"authorizationUrl": ..., "resource": "Jira"}}`).
  It's arguably the more idiomatic answer for the not-connected case. I used a plain
  card with an OpenLink button instead, because I'm confident that works, it renders in
  every host, and it lets me word "connect" vs "reconnect" differently. Worth switching
  if you confirm the exact shape.

- **Jira search endpoint.** I used `POST`-era `GET /rest/api/3/search/jql`. The older
  `/rest/api/3/search` was deprecated during 2025 in favour of `/search/jql`, which has
  different pagination (token-based `nextPageToken`, no `total`). If `/search/jql` 404s
  on your site, fall back to `/rest/api/3/search`. Pagination isn't implemented — we cap
  at 10 issues, which is right for a homepage anyway.

- **Multi-site Atlassian accounts.** I take `accessible-resources[0]`. Users with more
  than one Jira site will silently get the wrong one. Worth a site-picker card later.

## Not done / would want before public launch

- Refresh tokens sit in plaintext in Firestore. Wrap them with Cloud KMS.
- No disconnect/revoke path, and no deletion of stored tokens when a user uninstalls —
  Marketplace review and your privacy policy will both want a data-deletion story.
- No caching; every homepage open hits Jira. Fine at low volume, add a short TTL cache
  if it bites.
- `requirements.txt` not written: `flask gunicorn requests google-auth google-cloud-firestore`.
