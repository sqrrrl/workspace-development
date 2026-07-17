# Auth and quotas

## The auth win, concretely

The reason to pick Apps Script for internal Workspace work: **you barely write auth code.**

- **Built-in services are pre-authorized** as the user running the script. `SpreadsheetApp`,
  `GmailApp`, `DriveApp` just work — the platform obtains consent for the scopes they need.
- **Scopes are mostly auto-detected** from the services your code uses, and surfaced to the
  user at first run. You can pin them explicitly with `oauthScopes` in `appsscript.json` (do
  this when you need a *narrower* scope than auto-detection picks, or a scope the analyzer
  can't infer).
- **Calling a Google REST API directly?** Use the script's own token — no OAuth flow, no token
  storage:

```javascript
const token = ScriptApp.getOAuthToken();
const res = UrlFetchApp.fetch('https://www.googleapis.com/…', {
  headers: { Authorization: 'Bearer ' + token },
});
```

This is the thing that's genuinely hard on a "real" backend (OAuth dance, refresh tokens,
secret storage) and essentially free here. It's the core reason the platform exists.

**Where the win runs out:** this ease is for the running user's *own* data, or a domain-internal
audience. A public, multi-user app that acts on *many users'* data still needs real OAuth and
consent design — and at that point Apps Script's other limits usually make a normal backend the
better call (see SKILL.md).

## Least privilege

Auto-detected scopes are often broader than you need (e.g. full Drive when you only read one
file). For anything shared or published, set `oauthScopes` explicitly to the narrowest set —
users see fewer, scarier permission prompts, and you're not over-granted. The
`gmail.addons.current.message.readonly`-style narrow scopes exist for exactly this.

## Quotas and limits — plan around them, don't memorize them

Apps Script runs in a **tightly quota'd** environment. The ones that actually bite:

- **Execution time per run** — ~6 min (consumer) / ~30 min (Workspace). The reason long jobs
  must chunk across time-driven runs (see `performance.md`, `triggers.md`).
- **`UrlFetchApp` calls/day**, **emails/day**, **trigger total runtime/day** — all capped, and
  the caps differ between consumer and Workspace accounts.
- **Simultaneous executions** per user.

**Don't hardcode the numbers** — they change and differ by account type. The current table is
at `developers.google.com/apps-script/guides/services/quotas`. The design takeaway is
directional and stable: **Apps Script is not built for scale.** If a design is pressing against
these limits, that's the signal it belongs on a different platform, not that you need a cleverer
workaround.
