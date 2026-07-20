# Calendar add-ons

Docs: `https://developers.google.com/workspace/add-ons/calendar`
Conferencing: `https://developers.google.com/workspace/add-ons/calendar/conferencing/build-conference-addons`
Conferencing settings: `https://developers.google.com/workspace/add-ons/calendar/conferencing/add-settings`

## Manifest

The host-specific keys (illustrative — the full field set is in the add-on manifest schema, see `addons/model`):

```json
"calendar": {
  "homepageTrigger": { "runFunction": "onCalendarHomepage" },
  "eventOpenTrigger": { "runFunction": "onEventOpen" },
  "eventUpdateTrigger": { "runFunction": "onEventUpdate" },
  "currentEventAccess": "READ_WRITE"
}
```

**`currentEventAccess` gates what `e.calendar` contains** — this is the setting people miss
when fields come back empty:

| Value | You get |
|---|---|
| `METADATA` | IDs only (default) |
| `READ` | Attendees, conference data |
| `WRITE` | Ability to return host actions |
| `READ_WRITE` | Both |

Request the least you need — it drives the consent prompt.

## Event object

`e.calendar`: `id`, `recurringEventId`, `calendarId`, `organizer`, `attendees[]`,
`conferenceData`, `capabilities`.

**Check `capabilities` before offering an action.** `canAddAttendees`, `canSeeAttendees`,
`canSetConferenceData`, `canSeeConferenceData`, `canAddAttachments`. A user without the
capability will hit an error if you show them the button.

## Host actions

Wrapped in `renderActions` when they come from a button click.

```json
{
  "renderActions": {
    "hostAppAction": {
      "calendarAction": {
        "editAttendeesActionMarkup": {
          "addAttendeeEmails": ["someone@example.com"]
        }
      }
    }
  }
}
```

Siblings: `editConferenceDataActionMarkup`, `addAttachmentsActionMarkup`.

## Conferencing solutions

A conferencing add-on declares a solution and an `onCreateFunction` that Calendar calls when
a user picks it:

```json
"calendar": {
  "conferenceSolution": [{
    "id": "my-conf",
    "name": "Example Meet",
    "logoUrl": "https://example.com/logo.png",
    "onCreateFunction": "createConference"
  }]
}
```

### Conferencing is the exception to raw JSON

**In Apps Script, `onCreateFunction` returns a `ConferenceDataService`-built object, not raw
JSON.** This is a real exception to the card-JSON preference used everywhere else (`addons/cards`): conferencing goes through `ConferenceDataService`, not `CardService`. The JSON markup
form is the **HTTP-runtime** shape.

> This was a hard requirement for a long time; recent platform changes may be relaxing it. If
> you're on a current runtime and a JSON return works, trust that — verify against the live
> docs rather than treating "must use the service" as eternal.

```javascript
/**
 * Creates a conference for the event. Wired to conferenceSolution.onCreateFunction.
 * @param {Object} e The Calendar event object.
 * @return {ConferenceData} Built via ConferenceDataService — NOT a JSON literal.
 */
function createConference(e) {
  const dataBuilder = ConferenceDataService.newConferenceDataBuilder();

  try {
    const conf = createConferenceInMyService(e);   // your API
    const entryPoint = ConferenceDataService.newEntryPoint()
      .setEntryPointType(ConferenceDataService.EntryPointType.VIDEO)
      .setUri(conf.joinUrl);
    dataBuilder.setConferenceId(conf.id).addEntryPoint(entryPoint);
  } catch (err) {
    // Report failure as a ConferenceError — never throw. Calendar renders the error
    // usefully; an exception just surfaces as a generic failure.
    const error = ConferenceDataService.newConferenceError()
      .setConferenceErrorType(ConferenceDataService.ConferenceErrorType.TEMPORARY);
    dataBuilder.setError(error);
  }

  return dataBuilder.build();
}
```

**`AUTHENTICATION` errors need a URL, or they're a dead end:**

```javascript
const error = ConferenceDataService.newConferenceError()
  .setConferenceErrorType(ConferenceDataService.ConferenceErrorType.AUTHENTICATION)
  .setAuthenticationUrl('https://example.com/oauth/start');   // required to be useful
dataBuilder.setError(error);
```

Without `setAuthenticationUrl`, the user is told they need to sign in and given no way to do
it. Use `AUTHENTICATION` when the user isn't signed in to *your* service; `TEMPORARY` when
your API is down (Calendar offers retry); `PERMANENT` for anything unrecoverable.

Error types: `AUTHENTICATION`, `TEMPORARY`, `PERMANENT`, `PERMISSION_DENIED`,
`CONFERENCE_SOLUTION_FORBIDDEN`. Entry point types: `VIDEO`, `PHONE`, `SIP`, `MORE`.

**HTTP runtime** returns the equivalent `ConferenceDataMarkup` JSON instead
(`{conferenceData: {conferenceId, entryPoints: [...], error: {...}}}`) — same concepts, no
`ConferenceDataService`.

Conferencing needs the `calendar.addons.current.event.write` scope. Docs:
`https://developers.google.com/workspace/add-ons/calendar/conferencing/create-conference`
