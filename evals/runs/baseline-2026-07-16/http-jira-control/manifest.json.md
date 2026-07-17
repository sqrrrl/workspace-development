# Add-on configuration (deployment resource)

## Where this goes

This is **not** an `appsscript.json` and it does **not** live in your source tree at
runtime. Because this is an HTTP add-on (Cloud Run, not Apps Script), the config is a
**deployment resource** registered with the Google Workspace Add-ons API in the same
Google Cloud project as the Cloud Run service.

Save the JSON below as `deployment.json`, then:

```bash
# One-time: enable the APIs
gcloud services enable gsuiteaddons.googleapis.com run.googleapis.com

# Create (or replace) the deployment
gcloud workspace-add-ons deployments create jira \
  --deployment-file=deployment.json

# Install it on your own account to test before publishing
gcloud workspace-add-ons deployments install jira
```

Re-running `deployments create` (or `replace`) after editing the file is how you ship
config changes. Code changes ship by redeploying Cloud Run — no deployment update needed,
since the deployment only references URLs.

Then, to publish publicly, open the **Google Workspace Marketplace SDK** in the same
Cloud project → *App Configuration* → choose "Google Workspace Add-on" and point it at
this deployment → fill in the *Store Listing* → submit for review.

## deployment.json

```json
{
  "oauthScopes": [
    "https://www.googleapis.com/auth/workspace.linkpreview"
  ],
  "addOns": {
    "common": {
      "name": "Jira",
      "logoUrl": "https://our-service.example.com/static/jira-logo-96.png",
      "homepageTrigger": {
        "runFunction": "https://our-service.example.com/addon/homepage"
      },
      "openLinkUrlPrefixes": [
        "https://our-service.example.com/",
        "https://auth.atlassian.com/",
        "https://*.atlassian.net/"
      ]
    },
    "gmail": {},
    "calendar": {},
    "drive": {},
    "docs": {},
    "sheets": {},
    "slides": {},
    "httpOptions": {
      "authorizationHeader": "USER_ID_TOKEN"
    }
  }
}
```

## Notes on specific fields

- **`httpOptions.authorizationHeader: "USER_ID_TOKEN"`** — the important one. The default
  is `SYSTEM_ID_TOKEN`, which proves the request came from Google but tells you *nothing
  about which user*. We need a per-user key to look up their Jira tokens, and a
  `USER_ID_TOKEN`'s `sub` claim is exactly that: the end user's stable Google account id.
  `main.py`'s `require_google_caller()` verifies it with `aud = GOOGLE_OAUTH_CLIENT_ID`.

- **`oauthScopes`** — we deliberately request essentially nothing. All the data comes from
  Jira via the user's own Jira OAuth, not from Google APIs, so we don't need Gmail/Drive
  scopes. Keep it this way: every extra scope is another thing Marketplace review will
  make you justify, and sensitive/restricted scopes drag in a security assessment.
  (One non-sensitive scope is listed because the deployment wants a non-empty list; drop
  or swap it if your review feedback says otherwise.)

- **The empty host objects** (`"gmail": {}`, `"calendar": {}`, …) are what make the add-on
  *appear* in each host app with the common homepage. Delete the hosts you don't want.

- **`openLinkUrlPrefixes`** is required for `openLink` to be allowed to open our OAuth
  start URL and the `*.atlassian.net/browse/KEY` issue links.

- **`logoUrl`** must be a public HTTPS URL and is required for Marketplace listing.

## Cloud Run deployment

```bash
gcloud run deploy jira-addon \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars SERVICE_BASE_URL=https://our-service.example.com \
  --set-env-vars GOOGLE_OAUTH_CLIENT_ID=<client-id>.apps.googleusercontent.com \
  --set-secrets JIRA_CLIENT_ID=jira-client-id:latest \
  --set-secrets JIRA_CLIENT_SECRET=jira-client-secret:latest \
  --set-secrets STATE_SIGNING_KEY=state-signing-key:latest
```

`--allow-unauthenticated` is intentional and **not** a security hole here. The ID token
Google sends has `aud` = our OAuth client id, not the Cloud Run service URL, so Cloud
Run's built-in IAM check would reject it outright. Authentication is done in-process by
`require_google_caller()`, which rejects anything without a valid Google-signed ID token
for our audience. Don't remove that decorator.
