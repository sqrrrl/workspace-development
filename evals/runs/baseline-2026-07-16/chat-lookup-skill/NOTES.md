# CRM Lookup Chat app — notes

Built as a **Google Workspace add-on that extends Google Chat** (the current model),
not a legacy Chat app using the Chat API `cardsV2` + `actionResponse` webhook shape.
Both models exist and look similar in docs; they are not interchangeable. Signals that
this is the add-on model: `addOns.chat` in the manifest, `e.chat.*Payload` event
objects, and `hostAppDataAction` / `RenderActions` responses.

## Must be configured outside the manifest

`addOns.chat` **must be an empty object**. Everything user-visible about the Chat app
is configured in the Google Cloud console, not `appsscript.json`
(`APIs & Services > Google Chat API > Configuration`):

1. **App name, avatar URL, description** — `addOns.common` is *ignored* in Chat, but the
   manifest schema still requires `common.name` and `common.logoUrl`. The values in
   `appsscript.json` are placeholders; the real ones come from the console.
   Replace the placeholder `logoUrl` before deploying.
2. **Interactive features** — enable, and set *Connection settings* to **Apps Script**
   with this project's **deployment ID**.
3. **Triggers** — the *App command* trigger defaults to calling `onAppCommand`, which is
   what this code uses. Also wire the *Added to space* trigger to `onAddedToSpace` if you
   want the onboarding message.
4. **The `/lookup` command**:
   - Command ID: **1** — must match `LOOKUP_COMMAND_ID` in `Code.gs`.
   - Command type: **Slash command**, name `/lookup`.
   - Description, e.g. `Look up a customer by name`.
   - **Leave "Opens a dialog" unchecked** — `/lookup` replies with a message. Only the
     *Add note* button opens a dialog, and it does so via `interaction: "OPEN_DIALOG"`
     on the button itself, which needs no console configuration.
5. **Visibility** — add test users, or the app won't be usable.

Also required outside the manifest:

- **Script property `CRM_API_KEY`** (Project Settings > Script Properties). The code
  throws if it's unset rather than calling the CRM unauthenticated.
- The Google Chat API must be enabled in the same Cloud project, and the Apps Script
  project must be attached to a **standard** Cloud project (not the default one).

## Decisions

- **Raw card JSON**, not `CardService` builders — matches the official add-on Chat
  samples and ports to HTTP if you ever move off Apps Script.
- **Expanding in place uses `updateMessageAction`.** See the caveat below — this is the
  part of the request I'd most want you to confirm.
- **State lives in action `parameters`, not in storage.** Each row's button carries
  `query`, `customerId`, and the currently-`expandedId`. Clicking re-runs the search and
  re-renders. This keeps the app stateless (Apps Script has no reliable per-message
  store) at the cost of one extra CRM search per click. If the CRM is slow, cache
  results in `CacheService` keyed by query.
- **One customer expanded at a time**, and clicking the open one collapses it. The
  requirement says "expand it in place", which implies accordion behavior; a
  `Set` of expanded IDs in the parameters would allow multiple.
- **Results are posted privately** to whoever ran `/lookup`, via
  `message.privateMessageViewer`. CRM records in a shared space seemed like the wrong
  default. Remove that block in `resultsMessage_`/`privateText_` to post to the space.
  Note: private messages can't carry `accessoryWidgets` or attachments — the buttons
  here are inside `cardsV2`, which is fine.
- **All interpolated CRM/user text is HTML-escaped** (`escapeHtml_`). Card text fields
  accept a limited HTML subset, so an unescaped `<` in a customer name breaks rendering.
- **Errors** are logged in full with `console.error` (visible in Cloud Logging thanks to
  `"exceptionLogging": "STACKDRIVER"`) and surfaced to the user as a short private
  message. No stack traces reach the user.

## Things I was unsure about

1. **"Without re-posting or replacing the whole message" — worth reading closely.**
   There is no partial-widget-mutation mechanism for Chat. `RenderActions.modifyOperations`
   (`replaceWidget`, `updateWidget`, …) targets elements by `Section.id` / `Widget.id`,
   and the card reference states those IDs are "Available for Google Workspace add-ons
   that extend Google Workspace Studio. **Unavailable for Google Chat apps**." The Chat
   docs likewise scope `RenderActions` to dialogs and multiselect suggestions only.
   So the supported approach is `updateMessageAction`, which **edits the existing
   message** — Chat does not re-post it, it doesn't move in the space, and it isn't
   deleted and recreated. The card content is re-rendered server-side and swapped in.
   That satisfies "expands in place / no re-posting" in the UX sense, but it *is*
   technically a whole-card replacement. If you specifically needed the message's other
   content left untouched, note that `updateMessageAction` takes a full `Message`, so
   anything you omit is dropped — that's why `resultsMessage_` always rebuilds
   `fallbackText` and the privacy field too.

2. **`argumentText` semantics.** The Message reference only documents it as "message text
   with all Chat app mentions stripped out" — it doesn't confirm the slash command is
   stripped, though in practice it is. `commandArgument_` handles both: it falls back to
   `text` and strips a leading `/token` if one survives. Worth confirming against a real
   event payload; if the CRM ever has a customer whose name starts with `/`, that regex
   would eat it.

3. **`appCommandId` is an int64, so it arrives as a *string*.** The docs' own Node sample
   compares it with `switch`/`case 1` against a numeric constant, which would never match
   a `"1"` string. I coerce with `Number()` and it works either way, but I couldn't
   verify which type Apps Script actually delivers — this is exactly the kind of thing
   that fails silently ("command not recognized").

4. **Dialog handlers return `RenderActions` bare** (`{action: {navigations: [...]}}`),
   with no outer `renderActions` wrapper, even though they're invoked from an `onClick`.
   This contradicts the general add-on rule for `onClick` handlers but matches the
   official `contact-form-app` Apps Script sample exactly. Chat appears to be a genuine
   exception here.

5. **`CardFixedFooter` in dialogs.** It's documented to work in Chat dialogs and would be
   the nicer place for the Save button, but the official add-on sample uses a plain
   `buttonList` inside the section, so I followed the sample. Easy swap if you prefer.

6. **Closing the dialog doesn't refresh the underlying card.** A response is a single
   object — it can be `RenderActions` (close the dialog) *or* `DataActions` (update the
   message), not both. So after saving a note, the expanded card still shows the previous
   "Latest note". Fixing this means calling the Chat API's `messages.patch` directly from
   `onSaveNote` (requires the `chat.bot` scope, the Chat advanced service, and adding
   `https://chat.googleapis.com/` to `urlFetchWhitelist`). Left out as scope creep —
   flag it if that staleness matters.

7. **CRM API shape is invented.** I assumed `GET /customers?q=`→`{customers:[…]}`,
   `GET /customers/{id}`→ a record with `owner`/`status`/`phone`/`lastContact`/
   `lifetimeValue`/`notes[]`, `POST /customers/{id}/notes`, and bearer-token auth. All of
   that lives in the three `crm*_` functions — adjust there. `detailWidgets_` drops any
   field that's absent, so an imperfect guess degrades rather than breaks.

8. **Auth model.** A single shared API key from Script Properties means the app acts as
   one CRM service account for everyone. If the CRM needs per-user identity or
   permissions, this needs a real OAuth flow — in Chat that means the **basic**
   authorization prompt (`basicAuthorizationPrompt`), since Chat doesn't support custom
   authorization cards.

## Scopes

`script.external_request` (for `UrlFetchApp`) and `script.locale`. No `chat.bot` scope is
needed because the app never calls the Chat API directly — it only returns actions.
`urlFetchWhitelist` is optional for test deployments but **required once published**, so
it's there from the start.
