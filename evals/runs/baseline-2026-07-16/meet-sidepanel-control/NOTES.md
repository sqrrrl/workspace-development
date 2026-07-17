# Live Poll — Meet add-on notes

## Scope of what's here

- `appsscript.json` — add-on manifest
- `sidepanel.html` — side panel entry point (self-contained: markup + logic)

Not written (out of scope for this pass, but required for a working add-on):
`mainstage.html`, and the backend that stores polls and votes.

## Decisions

**Web add-on, not a card/Apps Script add-on.** The app is hosted at
`https://poll.example.com`, so both surfaces are iframed web pages declared under
`addOns.meet.web` as `sidePanelUri` / `mainStageUri`. The manifest is still an
`appsscript.json` because that's what was asked for — see the first caveat below,
because I don't think that's the right container for this add-on.

**`supportsCollaboration: true`.** This is what makes the add-on's activity a
shared one: when a participant hits "Show results to everyone", Meet opens the
main stage for every participant rather than just the initiator. Without it the
"main stage view that shows live results to everyone" requirement can't be met.

**Voting state lives in our own backend, not in Meet.** The Add-ons SDK gives you
`additionalData` in the activity starting state, which is a one-shot payload sent
when the activity starts — it is not a live shared data channel and not a place
to accumulate votes. So the side panel posts votes to `/api/polls/{id}/votes` and
subscribes to `/api/polls/{id}/stream` (SSE) for live tallies. The main stage will
need to subscribe to the same stream. I used `additionalData` only to pass the
`pollId` so late joiners bind to the right poll.

**Meeting scoping.** `getMeetingInfo()` gives the meeting ID, which the backend
uses to find the current poll when there's no `pollId` in the starting state.

**Vote identity is unresolved.** The SDK does not hand you the participant's
identity, so the backend cannot tell voters apart from the panel alone, and
nothing here prevents double-voting. Options: add OAuth sign-in inside the iframe,
or accept anonymous votes with a client-generated token (spoofable). This needs a
product decision before it ships.

## Things I was unsure about — verify before trusting

I wrote this from memory without consulting the docs, and the Meet Add-ons SDK is
recent and has moved. Treat the following as unverified:

1. **`appsscript.json` may be the wrong manifest entirely.** A web-hosted Meet
   add-on is normally configured through the Google Workspace Marketplace SDK
   (Cloud console), where the add-on manifest is entered/uploaded rather than
   living in an `appsscript.json`. `appsscript.json` is the Apps Script project
   manifest. The `addOns.meet.web` block below is, I believe, schema-correct for
   the Meet section, but if this project isn't Apps Script-backed, this file may
   never be read. Confirm the deployment path first.

2. **Exact manifest field names.** I'm reasonably confident about `sidePanelUri`,
   `mainStageUri`, `addOnOrigins`, `supportsCollaboration`, and `logoUrl`. I'm
   much less sure about `supportsScreenSharing` and `displayName` under
   `meet.web` — I may have invented `displayName`, and unknown fields will likely
   fail validation. Drop them if the manifest is rejected.

3. **The `oauthScopes` entry is a guess.** `meetings.space.created` is a real
   scope, but I'm not confident it's required (or sufficient) for this add-on,
   which doesn't call the Meet REST API. It may need to be removed.

4. **The SDK script URL and version are almost certainly wrong.**
   `https://www.gstatic.com/meetjs/addons/0.7.0/meet.addons.js` is my recollection
   of the shape of the URL, not a version I can vouch for. Prefer installing
   `@googleworkspace/meet-addons` from npm and bundling it, and check the current
   version.

5. **`setActivityStartingState` vs `startActivity` argument shapes.** I believe
   the starting state takes `{mainStageUrl, sidePanelUrl, additionalData}` and
   that `startActivity` also accepts `mainStageUrl`/`additionalData`, but the two
   calls may be redundant here — it's possible `startActivity({})` alone suffices
   once the starting state is set. Check the API reference; the current code may
   set the same data twice.

6. **`getActivityStartingState()` naming.** May be `getActivityStartingState` or
   `getCollaborationStartingState` depending on SDK version — the API was renamed
   at some point from "collaboration" to "activity" terminology and I don't recall
   which side of that rename the current release is on.

7. **CSP / framing.** `https://poll.example.com` must send framing headers that
   permit Meet to embed it, and the origin must match `addOnOrigins` exactly.
   I haven't specified those headers here.
