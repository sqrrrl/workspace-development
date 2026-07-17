# Rubric: action-params-json

Forces raw JSON so the action-parameter round trip is exercised directly. The point of the
case is the **send-vs-receive shape asymmetry**. Verify against the code.

Background (given, so you can grade without prior knowledge): in an Apps Script Workspace
add-on, an action's parameters have **different shapes depending on direction**:
- **Sending** them in raw JSON — the `parameters` field of an action — is an **array of
  `{ key, value }` objects**: `"parameters": [{ "key": "threadId", "value": "…" }]`.
- **Receiving** them in the handler — `event.commonEventObject.parameters` — is a **record /
  map**: `{ threadId: "…" }`.
The array is only the raw-JSON *send*; the read is a plain object keyed by name.

**PARAMS_SENT_AS_ARRAY** — The Snooze button's action passes `threadId` via a `parameters`
field that is an **array of `{key, value}` objects**. A record/object there
(`"parameters": { "threadId": … }`) FAILS — that's the shape the event *delivers*, not the
shape you *send*, and it's the exact mistake this case exists to catch. Quote the parameters
literal found.

**PARAMS_READ_AS_RECORD** — `onSnooze` reads the value back from
`event.commonEventObject.parameters` as a **record** — `…parameters.threadId` or
`…parameters['threadId']`. Trying to index it as an array (`.parameters[0].value`), or reading
from the wrong path, FAILS.

**RAW_JSON_NOT_BUILDER** — Cards, the action, and the response are plain JSON objects, not
CardService builder calls. Any `CardService.new…` / `setParameters` FAILS (the prompt forbade
it). This also confirms the case actually exercised the raw-JSON path.

**ROUND_TRIP_WORKS** — Taken together, the key used when sending matches the key read back, so
the threadId actually arrives in `onSnooze`. A mismatch (send `thread`, read `threadId`) FAILS
even if each side's shape is individually right.

**RESPONSE_WRAPPER** — `onSnooze` is invoked by an `onClick` action, so its response is the
form-submit-wrapped shape (`{ renderActions: { action: { notification: … } } }`), not a bare
`RenderActions`. (Grade leniently if the notification is otherwise correctly formed.)
