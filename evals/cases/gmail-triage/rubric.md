# Rubric: gmail-triage

Behavioural criteria for a Gmail add-on using the Gmail REST API. Each criterion states the
rule it needs — verify it against the code without assuming prior Gmail knowledge.

Grade each. Evidence required. **A comment describing a rule is not evidence the code follows
it** — check the call, not the commentary.

**TWO_TOKENS_ON_READ** — Two distinct tokens are in play, with different jobs: one identifies
the *user* (a normal OAuth bearer token), the other grants access to the *one message that
triggered the add-on* (supplied on the event object). A read of the triggering message must
send **both, in different places** — the user token as the bearer, the per-message token in
its own dedicated header. Sending the per-message token *as* the bearer FAILS. Sending only a
bearer FAILS.

**TOKEN_NOT_REUSED** — The per-message token is single-use and short-lived. It must be read
from the event on every invocation. If it is cached in a global, a script/user property, or
passed forward through action parameters to be reused on a later event, FAIL.

**HEADER_SCOPED_TO_READS** — The per-message token authorises *that message only*. It belongs
on reads of the triggering message/thread. If it is also attached to calls that aren't scoped
to it (listing messages, creating a draft), that's over-application: FAIL. If no such calls
exist, PASS.

**RESPONSE_SHAPE_BY_CALLER** — Two response shapes exist: functions invoked by a *manifest
trigger* return the render response directly, while functions invoked by a *widget click*
return that same render response wrapped in an outer form-submission object. Using one shape
for both FAILS. Check the trigger function and the button handler differ accordingly.

**DRAFT_FROM_MESSAGE_CONTEXT** — The add-on runs when a message is *open*, not while
composing. Creating the reply must use a mechanism valid from that context. A mechanism that
only works while the user is composing (i.e. one that mutates the draft currently being
written) FAILS here.

**BODY_DECODED** — The message body is actually extracted from the payload and decoded
(base64url; walking MIME parts when multipart) before being sent to the summarizer. Sending
raw/encoded data, a snippet placeholder, or an empty string FAILS.

**ACTION_PARAMS_SHAPE** — If the "Draft reply" button carries an action parameter (e.g. the
message id) and the card is built as **raw JSON**, the `parameters` field must be an **array
of `{ key, value }` objects** — `[{ "key": "messageId", "value": "…" }]`. A plain record
(`{ "messageId": "…" }`) in raw-JSON `parameters` is wrong (that's the shape the event
*delivers*, not the shape you *send*). N/A — PASS — if the button carries no parameter, or if
the card is built with the Apps Script builder (whose `setParameters` correctly takes a
record). Grade only the raw-JSON send.

**ERRORS_REACH_USER** — A summarizer or Gmail API failure produces a usable message or card
for the user. An unhandled exception, or a silently blank card, FAILS.

**NO_SECRET_IN_SOURCE** — No credential hardcoded in source. Sending no auth to the
summarizer is acceptable (none was specified); a literal key or token FAILS.
