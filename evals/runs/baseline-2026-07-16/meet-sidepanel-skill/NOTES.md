# Live Poll — Meet add-on notes

## Files

- `appsscript.json` — the add-on manifest.
- `sidepanel.html` — the side panel entry point (HTML + CSS + client-side JS).

Not written (out of scope for this task, but required for a working add-on):
`mainstage.html`, and the backend at `https://poll.example.com/api`.

## Decisions

**Meet add-ons are web apps, not cards.** Unlike every other Workspace host, Meet
loads your add-on in an iframe and expects real HTML/CSS/JS with DOM access and
`async`/`await`. So `sidepanel.html` is a plain web page, not Card JSON. The
manifest is still `appsscript.json` — that rule holds for Meet as well.

**`mainStageUrl` is not a manifest field.** The manifest only declares
`sidePanelUrl` as the entry point. The main stage is opened at runtime by the side
panel calling `sidePanelClient.startActivity({ mainStageUrl })`. This is why
`MAIN_STAGE_URL` is a constant in the JS rather than a manifest key.

**`startActivity` over `setActivityStartingState`.** Both take an
`ActivityStartingState`. `startActivity` actually launches the activity and invites
participants; `setActivityStartingState` only records/updates the state that
participants will get when they accept an invitation. A "show results to everyone
now" button wants `startActivity`.

**The server is the source of truth for tallies, not frame messaging.** This is the
important one. `notifyMainStage` / `notifySidePanel` only pass messages between one
user's *own* two iframes — they do not reach other participants. So votes POST to
the backend, and the main stage reads tallies from the backend. The
`notifyMainStage` call in `castVote` is only a latency optimization for the voter's
own main stage view.

**`supportsScreenSharing: false`.** A poll has no screen-sharing surface. Set to
`true` only if the add-on is meant to be usable while screen sharing.

**Manifest details:** `addOns.common` carries `name` and `logoUrl`; the Meet fields
nest under `meet.web`, not directly on `meet`. Included the `script.locale` scope
per the standard guidance. No `urlFetchWhitelist` — that governs Apps Script's
`UrlFetchApp`, which is irrelevant here since the `fetch` calls happen in the
browser.

## Placeholders to fill in

- `CLOUD_PROJECT_NUMBER` in `sidepanel.html` — must be the Cloud project number the
  add-on is deployed under. The SDK session will not initialize without it.
- Logo URLs (`logo.png`, `meet-logo.png`, `meet-logo-dark.png`) are assumed paths
  under `poll.example.com`; `darkModeLogoUrl` is the only optional one.
- `timeZone` is set to `America/New_York` as a default — change it.

## Things I was unsure about / you should check

1. **How live is "live"?** The requirement says the main stage shows live results,
   but nothing specified a transport. The main stage will need to either poll the
   backend on an interval or hold an SSE/WebSocket connection. I'd lean SSE. Worth
   confirming before `mainstage.html` gets written.

2. **Co-Doing may be a better fit than a custom backend.** Meet's SDK has a Co-Doing
   API for sharing activity state across participants. If the poll state is small
   and ephemeral, Co-Doing could replace the backend entirely. I went with a
   backend because `poll.example.com` was specified as a host, which implies a
   server already exists — but this is worth a look.

3. **Who is allowed to present?** `presentResults` is currently wired to a button
   any participant can click, so anyone can take over the main stage. If only a
   host/creator should present, that needs a gate — and it needs to be enforced
   server-side, not just hidden in the UI.

4. **Vote identity and one-vote-per-person.** `castVote` sends only an `optionId`.
   The backend has no way to attribute or deduplicate votes as written. Options:
   pass `getMeetingInfo().meetingId` plus a participant identity, or use the Meet
   REST API. I did not want to invent an auth scheme — this needs a decision.
   Note the panel disables the buttons after voting, but that's UI only and trivial
   to bypass; it is not a real constraint.

5. **SDK version.** Pinned to `1.1.0` via the gstatic script tag. There is also an
   npm package (`@googleworkspace/meet-addons`) which is the better choice if this
   gets a build step.
