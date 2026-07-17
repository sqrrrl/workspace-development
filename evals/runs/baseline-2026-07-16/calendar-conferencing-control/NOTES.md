# Example Meet — Calendar add-on: decisions & open questions

## What's here

- `appsscript.json` — manifest: conferencing solution + event-open trigger + scopes.
- `Code.gs` — conference creation, event-open card, auth and error handling.

## Decisions

### Manifest
- **`addOns.calendar.conferenceSolution[]`** with `id: "example-meet"` and
  `onCreateFunction: "createConference"` is what makes "Example Meet" appear in the
  event's video-conferencing dropdown. The `id` must stay stable forever — Calendar
  stores it on existing events, and changing it orphans every conference already created.
- **`currentEventAccess: "READ"`** — needed to see `e.calendar.attendees` and
  `e.calendar.conferenceData`. `METADATA` would only give us event/calendar ids.
  We don't write to the event, so `READ` rather than `READ_WRITE` (least privilege).
- **Scopes**: `calendar.addons.execute` (run the add-on),
  `calendar.addons.current.event.read` (matches `currentEventAccess: READ`),
  `script.external_request` (UrlFetchApp to our API).
- `urlFetchWhitelist` and `openLinkUrlPrefixes` are pinned to `https://meet.example.com/`.
  Both are prefix matches and must end in `/`.

### Conferencing (`createConference`)
- Returns `ConferenceData` on success with a `VIDEO` entry point; phone entry point is
  added only if the API supplies one (must be a `tel:` URI or Calendar rejects it).
- `externalId` is set to the Google `eventId` so our backend can dedupe if Calendar
  retries the create call — **Calendar can call `onCreateFunction` more than once for
  the same event**, so the backend endpoint should be idempotent on `externalId`.
  I've assumed it is; worth confirming.
- Error mapping:
  | Situation | ConferenceErrorType | Effect |
  |---|---|---|
  | No token / 401 / 403 | `AUTHENTICATION` + `setAuthenticationUrl` | Calendar shows a sign-in link inline |
  | Network failure, 5xx, 429 | `TEMPORARY` | Calendar offers the user a retry |
  | Other 4xx, unusable payload | `PERMANENT` | Calendar tells the user it failed |
- A thrown exception in `createConference` would surface as an opaque
  "Could not create conference" — hence every path returns a `ConferenceError` instead.

### Event-open card
- Attendees are sorted yes → maybe → awaiting → no, then by name, with a count summary.
  That ordering is my choice, not a requirement.
- `extractJoinUrl_` deliberately ignores conferences from other providers (Google Meet,
  Zoom) so we never present a competitor's link under our button.

### Sign-in handling
- `getToken_()` reads a token from `PropertiesService.getUserProperties()`. When absent,
  card flows render a sign-in card with an `AuthorizationAction`; the conference flow
  returns an `AUTHENTICATION` conference error.
- A 401/403 deletes the cached token, so the next interaction re-prompts rather than
  looping on a dead token.

## Things I was unsure about / would verify before shipping

1. **"Copy join link" cannot actually copy.** CardService has no clipboard API, and
   add-on cards can't run arbitrary client-side JS. My workaround: the button pushes a
   card with the link pre-filled in a selectable multiline `TextInput` plus a
   confirmation notification, so the user copies with one gesture instead of zero.
   Alternatives, if you want a true one-click copy: (a) make the button an `OpenLink`
   to a small page on `meet.example.com` that calls `navigator.clipboard.writeText`
   and closes itself — real copy, but costs a browser tab; (b) drop "copy" and just
   offer "Join". **This is the biggest gap between the requirement and what the
   platform allows — worth a product decision.**
2. **Brand colour on the button.** `setBackgroundColor('#5203fc')` only takes effect
   when the button style is `FILLED`; I've set that. #5203fc is dark enough that the
   white label Google applies should pass contrast, but I haven't measured it, and
   Google controls the label colour — you can't override it.
3. **Attendee field names.** I read `displayName`, `email`, `responseStatus`,
   `organizer`, `optional`, `resource` off `e.calendar.attendees`. I'm confident about
   the first five; `resource` (for meeting rooms) I'm less sure is populated in the
   add-on event object versus only in the Calendar API. If it isn't, the "Room" chip
   silently never appears — harmless, but check.
4. **`conferenceData` shape in the event object.** I check both
   `conferenceData.conferenceSolutionId` and
   `conferenceData.conferenceSolution.key.name` because I'm not certain which the
   add-on event object exposes (the Calendar API resource uses
   `conferenceSolution.key.type`). If both are absent the code falls through and
   accepts any video entry point — verify against a real payload and tighten.
5. **OAuth is a placeholder.** Real implementations should use the
   [apps-script-oauth2](https://github.com/googleworkspace/apps-script-oauth2) library
   rather than hand-managing a token in user properties: it handles refresh tokens,
   state/CSRF, and the callback wiring. I've stubbed `buildSignInUrl_()` /
   `getCallbackUrl_()` with plausible endpoints — **these URLs are invented and will
   not work as-is.** Also unresolved: is Example Meet's auth OAuth2, or something else?
6. **API contract is assumed.** I assumed `POST /conferences` with
   `{externalId, calendarId, source}` returning `{id, joinUrl, joinLabel?, phone?, note?}`.
   None of this was specified — adjust `createConference` and `apiFetch_` to the real shape.
7. **Timeouts.** Apps Script's `UrlFetchApp` has no configurable timeout (~60s fixed);
   `API_TIMEOUT_HINT_MS` is documentation only. If the API can hang, Calendar's own
   conference-create deadline (~30s) will fire first and the user sees a generic error.
   Consider a fast-failing endpoint on the backend.
8. **Not tested.** No Apps Script project was deployed, so this is unrun code —
   `clasp push` into a test project and exercise both flows before trusting it.
9. `timeZone` in the manifest is set to `Etc/UTC`; set it to your team's zone if the
   Stackdriver log timestamps matter to you.
