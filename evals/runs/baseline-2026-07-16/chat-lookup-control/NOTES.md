# CRM Lookup Chat app — notes

## Files
- `appsscript.json` — manifest. The `"chat": {}` block is what marks this Apps Script
  project as a Chat app; it is intentionally empty because almost all Chat-app config
  lives in the Chat API console page, not the manifest (see below).
- `Code.gs` — all logic: CRM client, event entry points, card builders, dialog.

## How the three requirements are met

**1. `/lookup <name>`** — Slash commands arrive as ordinary `MESSAGE` events, so
`onMessage()` checks `event.message.slashCommand.commandId` and reads the argument from
`event.message.argumentText` (that field excludes the command itself; `message.text`
would include it). It responds with a `cardsV2` message, one section per customer.

**2. Expand in place** — Each customer row is a `decoratedText` with an `onClick.action`
pointing at `expandCustomer`. The handler returns the *whole rebuilt card* together with
`actionResponse.type = "UPDATE_MESSAGE"`, which edits the existing message rather than
posting a new one. This only works because the message being updated was posted by the
app itself.

The card is rebuilt **statelessly**: the original search string is carried in every
action's `parameters` alongside the customer id, so the handler re-runs the search and
re-renders with one row expanded. No cache/state store needed. Clicking an expanded row
again collapses it (`collapseCustomer`).

I deliberately did *not* use the `collapsible` section feature — that only hides/shows
widgets that are already in the card, and we want to fetch the detail record on demand.

**3. Add note dialog** — The button's action sets `interaction: "OPEN_DIALOG"`. This is
easy to miss and the dialog silently fails without it: the interaction hint must be on
the button that opens the dialog, and the handler then returns
`actionResponse.type = "DIALOG"` with `dialogAction.dialog`. The submit button inside the
dialog does *not* set `interaction` — it returns `dialogAction.actionStatus` with
`statusCode: "OK"`, which is what closes the dialog. A non-OK status code keeps the
dialog open and surfaces `userFacingMessage` as an error, which is how validation and CRM
failures are reported.

## Must be configured outside the manifest

1. **Google Cloud project + Chat API.** Apps Script project must be attached to a
   standard GCP project (not the default one). Enable the Google Chat API, then fill in
   the Chat API *Configuration* page: app name, avatar URL, description.
2. **Connection settings**: choose **Apps Script**, and paste the script's **Deployment
   ID** (from a *head deployment*/"Add-ons"-type deployment of the Apps Script project).
3. **Slash command**: register `/lookup` on that same Configuration page with
   **Command ID = 1** and "Open a dialog" *unchecked*. If you use a different ID, update
   `LOOKUP_COMMAND_ID` in `Code.gs`. Command IDs are not in the manifest.
4. **Interactive features / visibility**: enable "Receive 1:1 messages" and "Join spaces
   and group conversations", and set who can install the app.
5. **`CRM_API_KEY` Script Property**: Project Settings → Script Properties. The code
   throws if it is missing rather than falling back to an unauthenticated call.
6. The CRM host may need to allow traffic from Google's egress ranges; UrlFetchApp calls
   come from Google, not from the user.

## Decisions
- **Auth to the CRM is a static bearer token from Script Properties.** This means all
  writes hit the CRM as a single service identity; the acting user's email is passed in
  the note payload (`author`) so the CRM can attribute it. If the CRM supports per-user
  OAuth you'd want the OAuth2 Apps Script library instead — that's a bigger change.
- Response parsing is tolerant of a bare array or a `{customers|results|data: []}`
  envelope, since I don't have the real CRM schema.
- Customer fields (`email`, `phone`, `company`, `status`, `owner`, `lastContactedAt`,
  `notes[]`, `url`) are **guesses** — rows are skipped when a field is absent, so wrong
  guesses degrade to a sparse card rather than an error. Fix these against the real API.
- Text interpolated into cards is HTML-escaped; Chat card text supports a small HTML
  subset, so unescaped CRM data could otherwise break rendering.
- Results are capped at 10.

## Things I was unsure about
- **`formInputs` shape.** Chat sends
  `event.common.formInputs.noteText.stringInputs.value[0]`, but the Workspace Add-on
  flavour of the same event nests an extra `""` key
  (`formInputs.noteText[""].stringInputs.value[0]`). `readFormValue_()` handles both
  rather than betting on one. Worth confirming with a log of the real event.
- **Dialog submit cannot also update the original message.** The response can carry
  either a dialog status or a message update, not both, so after saving a note the
  results card still shows the pre-note state until the user re-clicks the row. If you
  want the card to refresh, the handler must call `spaces.messages.patch` via the Chat
  advanced service (needs `chat.messages` scope, the Chat advanced service enabled, and
  the message name from `event.message.name`) *and then* return the dialog OK status.
- **Manifest style.** I used the classic top-level `"chat": {}`. There is a newer
  add-on-style manifest (`addOns.common` + `addOns.chat`) that can declare slash commands
  and handler functions in the manifest itself and doesn't need the console Configuration
  page for commands. If you're targeting that model, both files need restructuring — this
  is the point I'd most want verified against current docs before you commit to it.
- **Whole-row click.** `decoratedText.onClick` makes the entire row clickable, which is
  the nicest UX but gives no visual affordance that it's clickable. A trailing `button`
  widget would be more discoverable if that matters.
- Error text from the CRM is surfaced verbatim to users; tighten that if the CRM's error
  bodies can leak anything sensitive.
