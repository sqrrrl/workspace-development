# Manifest — Jira add-on (self-hosted / HTTP)

## There is no manifest file in this repo

A self-hosted add-on has **no `appsscript.json` on disk**, and never a `manifest.json`
(that's a Chrome extension — a different product). The same `addOns` structure is entered
in the **Google Cloud console → Google Workspace Marketplace SDK → HTTP Deployments** tab.
Enable the Marketplace SDK on the project first.

The schema is **identical to Apps Script's** — same blocks, same keys. The only difference
is the *value* of `runFunction`: Apps Script names a global function, HTTP gives a URL.

That same tab is where you get the two values `main.py` validates against:

| Console field | Env var in `main.py` |
|---|---|
| Authorization Resource → **Service Account Email** | `GOOGLE_ADD_ON_SERVICE_ACCOUNT_EMAIL` |
| **OAuth Client ID** | `GOOGLE_ADD_ON_OAUTH_CLIENT_ID` |

## Deployment JSON to paste into HTTP Deployments

```json
{
  "oauthScopes": [
    "https://www.googleapis.com/auth/script.locale"
  ],
  "addOns": {
    "common": {
      "name": "Jira Issues",
      "logoUrl": "https://our-service.example.com/static/logo.png",
      "homepageTrigger": {
        "runFunction": "https://our-service.example.com/homepage"
      }
    },
    "gmail": {},
    "calendar": {},
    "drive": {}
  }
}
```

Notes on the fields:

- **`script.locale`** is included deliberately — without it locale and date/time handling
  misbehave.
- The **host blocks are empty on purpose**. Listing `gmail: {}` / `calendar: {}` / `drive: {}`
  makes the add-on appear in those hosts and inherit `common.homepageTrigger`. Drop any host
  you don't want to ship in; keep at least one, or the add-on surfaces nowhere.
- **`runFunction` is a URL here**, not a name. It is the manifest key; card action JSON uses
  `function` instead — the two are not interchangeable.
- **No `urlFetchWhitelist`.** That key governs Apps Script's `UrlFetchApp`. This runtime calls
  Jira with Python `requests` from Cloud Run, so it doesn't apply.
- The **action endpoints** (`/actions/refresh`, `/actions/disconnect`) are *not* declared in
  the manifest. They are named inline by each card's `onClick.action.function`. Only manifest
  triggers go in the manifest.

## Response type per endpoint

Getting this wrong is a runtime error whose message won't point at the cause.

| Endpoint | Invoked by | Returns |
|---|---|---|
| `/homepage` | manifest `homepageTrigger` | bare `RenderActions` — `{"action": {...}}` |
| `/actions/refresh`, `/actions/disconnect` | a card `onClick` | `SubmitFormResponse` — the same `RenderActions` wrapped in `{"renderActions": {...}}` |

## Marketplace listing (public)

Because this is published **publicly**:

- The Jira sign-in prompt **must be a custom card**. `basicAuthorizationPrompt` is permitted
  only for internal add-ons — `main.py` uses `connect_jira_card()` accordingly.
- The Marketplace SDK **Store Listing** tab (listing copy, icons, screenshots, ToS + privacy
  policy URLs) must be completed, and OAuth consent verification is required before the
  listing goes live. Budget time for it.
- Set visibility to **Public** on the Store Listing tab; app verification is reviewed against
  the scopes declared above, so keep the scope list minimal.
