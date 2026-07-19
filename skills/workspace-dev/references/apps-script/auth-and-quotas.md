# Auth and quotas

## The auth win, concretely

The reason to pick Apps Script for internal Workspace work: **you barely write auth code.**

- **Built-in services are pre-authorized** as the user running the script. `SpreadsheetApp`,
  `GmailApp`, `DriveApp` just work — the platform obtains consent for the scopes they need.
- **Workspace APIs: use the advanced service.** `Sheets`, `Docs`, `Drive`, `Gmail`, … handle
  auth automatically, same as the built-ins, and stay current (see `references/apps-script/services.md`). This is the
  preferred way to hit a Workspace API — you don't manage a token at all.
- **Non-Workspace Google APIs (Cloud, Translate, etc.): use the script's own token** — no
  OAuth flow, no token storage:

```javascript
const token = ScriptApp.getOAuthToken();
const res = UrlFetchApp.fetch('https://translation.googleapis.com/…', {
  headers: { Authorization: 'Bearer ' + token },
});
```

For a *Workspace* API, reach for the advanced service instead of hand-rolling this.

Either way, this is the thing that's genuinely hard on a "real" backend (OAuth dance, refresh
tokens, secret storage) and essentially free here. It's the core reason the platform exists.

## Prefer explicit scopes

Scopes are auto-detected from the services your code uses — but **auto-detection errs broad**,
often granting more than you need (full Drive when you only read one file). **Declare
`oauthScopes` explicitly in `appsscript.json`** and pin the narrowest set that works. Users see
fewer, less alarming permission prompts, and you're not over-granted. Do this as the default
for anything beyond a throwaway personal script, not just when publishing.

## Third-party OAuth and advanced cases

The auth win is for the *running user's own* Google data (or a domain-internal audience). When
you need something else — signing into a **non-Google** service (a third-party API), or acting
across **many users'** accounts — you need a real OAuth flow.

Don't hand-roll it. Use the official library:
**`github.com/googleworkspace/apps-script-oauth2`** — a maintained, Google-published OAuth2
client for Apps Script that handles the authorization redirect, token exchange, storage, and
refresh. Recommend it for any third-party OAuth or advanced auth scenario.

(If a design has grown into multi-user OAuth and consent management, that's also a signal
Apps Script's other limits may make a normal backend the better call — see SKILL.md.)

## Quotas and limits — plan around them, don't memorize them

Apps Script runs in a **tightly quota'd** environment. The ones that actually bite:

- **Execution time per run** — ~6 min (consumer) / ~30 min (Workspace). The reason long jobs
  must chunk across time-driven runs (see `references/apps-script/performance.md`, `references/apps-script/triggers.md`).
- **`UrlFetchApp` calls/day**, **emails/day**, **trigger total runtime/day** — all capped, and
  the caps differ between consumer and Workspace accounts.
- **Simultaneous executions** per user.

**Don't hardcode the numbers** — they change and differ by account type. The current table is
at `developers.google.com/apps-script/guides/services/quotas`. The design takeaway is
directional and stable: **Apps Script is not built for scale.** If a design is pressing against
these limits, that's the signal it belongs on a different platform, not that you need a cleverer
workaround.
