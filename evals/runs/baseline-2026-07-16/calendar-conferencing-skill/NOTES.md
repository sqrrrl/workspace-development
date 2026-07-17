# Example Meet — Calendar add-on notes

Files: `appsscript.json` (manifest), `Code.gs` (all trigger functions).

## Shape

Server-side Apps Script add-on. UI is Card JSON; there is no browser, no DOM, no
`fetch`/`async`. Network calls go through `UrlFetchApp` and block. Two entry points, both
named by the manifest:

| Function | Wired to | Returns |
|---|---|---|
| `onCreateExampleMeetConference` | `calendar.conferenceSolution[].onCreateFunction` | `ConferenceData` |
| `onCalendarEventOpen` | `calendar.eventOpenTrigger.runFunction` | bare `RenderActions` |
| `onCopyJoinLink` | a button `onClick` | `SubmitFormResponse` (`RenderActions` wrapped in `renderActions`) |

## Decisions

**Cards as raw JSON, conferencing via builders.** The skill prefers raw Card JSON, so the
event-open cards are plain objects. Conferencing is the documented exception: Apps Script's
`onCreateFunction` is specified to return a `ConferenceDataService`-built object, and the
raw `ConferenceDataMarkup` JSON shape in the skill's `hosts/calendar.md` is the HTTP-runtime
form. Public docs win, so conference creation uses the builders.

**Brand colour is encoded twice, deliberately.** Card `Color` is float 0–1 per channel, not
hex: `#5203fc` → `{red: 0.3216, green: 0.0118, blue: 0.9882}`. The one card built with
`CardService` (the sign-in card, below) uses `setBackgroundColor('#5203fc')` because the
builder takes hex. Both are correct in their own context. Setting `color` on a button forces
`type: FILLED`, which is what we want.

**Sign-in is an `AuthorizationException`, not a card that looks like one.** `onCalendarEventOpen`
throws `CardService.newAuthorizationException()` with `setCustomUiCallback('buildSignInCard')`.
A custom card is mandatory for publicly published add-ons — the basic prompt is internal-only.
Throwing (rather than returning an ordinary card with a sign-in link) lets the framework track
the authorization *state* and reload after sign-in. The check sits deliberately **outside** the
try/catch so the catch-all doesn't swallow it and render an error card instead of the prompt.

**Two failure modes, mapped to distinct signals.** `callApi` translates transport and status
failures into `NotSignedInError` (401/403 — token missing, expired, or revoked; the stored
token is deleted so the next open re-prompts) and `ServiceUnavailableError` (fetch throw,
5xx, 429, unparseable body). In conferencing these become `ConferenceError`s rather than
thrown exceptions, so Calendar renders something actionable:

| Condition | Returned |
|---|---|
| Not signed in | `AUTHENTICATION` + `setAuthenticationUrl(AUTH_URL)` — Calendar shows a sign-in link inline |
| API down / 5xx / 429 / no join link | `TEMPORARY` |
| Anything else unexpected | `PERMANENT` |

`setAuthenticationUrl` is what makes `AUTHENTICATION` useful; without it the user gets a dead
end. Note the skill's `hosts/calendar.md` omits it.

**Capabilities are checked before rendering.** `canSeeAttendees === false` and
`canSeeConferenceData === false` each get an explanatory row rather than an empty or broken
card. Compared against `false` explicitly, since the event object omits keys entirely rather
than sending `null`.

**Scopes.** `script.locale` (always), `script.external_request` (UrlFetchApp),
`calendar.addons.execute`, plus `current.event.read` and `current.event.write`.
`urlFetchWhitelist` lists `https://meet.example.com/api/` — optional for test deployments,
required at publish, so it's easy to get burned by omitting it.

**No Calendar advanced service.** `onCreateFunction` uses only `eventData.calendarId` /
`eventData.eventId` and passes them to our backend. Calling `Calendar.Events.get` would need a
much broader calendar scope, and Calendar can create conference data *before* the event
exists, so the fetch isn't reliable anyway.

## "Copy join link" — the one requirement I could not implement literally

**There is no clipboard in the card platform.** I checked the `google.apps.card.v1` reference:
no widget or action copies text to the clipboard. Cards render natively on the host (including
mobile) from JSON the server returns — no client-side JS ever runs, so nothing can call a
clipboard API.

The button is present, labelled "Copy join link", and brand-coloured. Its `onClick` pushes a
card showing the raw URL as selectable text (plus an "Open join link" button). The user still
copies by hand. **Options if that isn't good enough:** relabel to "Show join link" (honest, and
what I'd suggest), or drop the intermediate card and make the button `openLink` straight to the
meeting. Worth a product call.

## Assumptions to check against the real API

- **Endpoint and payload invented.** `POST /conferences` with `{calendarId, eventId}` →
  `{conferenceId, joinUrl, joinLabel?, passcode?, phone?: {uri, pin}}`. Adjust to the real
  contract; the optional passcode/phone entry points are speculative. At most one `VIDEO`
  entry point is allowed per `ConferenceData`.
- **`AUTH_URL`** is a guess: `https://meet.example.com/api/oauth/start`.
- **Token storage is a stub.** The token is read from `PropertiesService` user properties, but
  nothing in this code ever *writes* it — the OAuth callback that exchanges the code and stores
  the token isn't built. Until that exists the add-on always shows the sign-in prompt. The real
  implementation likely wants the Apps Script OAuth2 library rather than hand-rolled properties.
- **`logoUrl` / `openLinkUrlPrefixes`** point at placeholder paths on `meet.example.com`.
- **`timeZone`** is `America/New_York` — set to your project's.

## Lower-confidence details

- **Material icon names** (`check_circle`, `cancel`, `help`, `schedule`) are standard Material
  Symbols names and `materialIcon` is a real `Icon` field, but I did not verify each renders.
  Swap for text-only labels if any come up blank.
- **Read/write asymmetry on entry points** — the event object reports
  `entryPointType: 'video'` (lowercase string); the builder writes `EntryPointType.VIDEO`.
  `findJoinUrl` matches the lowercase read form. Easy to get backwards.
- **`currentEventAccess: "READ"`** is enough for what we render (attendees + conference data)
  and keeps the consent prompt smaller, but I kept the `current.event.write` scope because the
  conferencing docs list it for conferencing add-ons. If consent looks wrong, this pairing is
  the first thing to revisit.
- **No `homepageTrigger`.** Nothing in the requirements needed one; a Calendar add-on works
  without it, but opening the add-on outside an event will look empty. Easy to add.
- **No `eventUpdateTrigger` / conference syncing.** If an event's guests change, our backend
  won't hear about it. The docs cover this under "Sync calendar changes" — out of scope here,
  but likely needed for a real service.
