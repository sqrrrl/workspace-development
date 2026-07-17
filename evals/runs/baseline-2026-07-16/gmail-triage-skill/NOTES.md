# Notes

## Decisions

**Cards are raw JSON, not `CardService` builders.** JSON is the wire format both the Apps
Script and HTTP runtimes share, so this ports to a self-hosted endpoint unchanged. Built from
small per-widget helpers rather than one literal.

**Two tokens on the `messages.get` call.** Since we're on the Gmail REST API rather than
`GmailApp`, there is no `setCurrentMessageAccessToken` equivalent. The request sends both:

- `Authorization: Bearer <ScriptApp.getOAuthToken()>` — identifies the user
- `X-Goog-Gmail-Access-Token: <e.gmail.accessToken>` — grants access to *this* message

Sending only the first fails under the `gmail.addons.current.message.*` scopes.

**`drafts.create` deliberately omits the Gmail header.** It isn't scoped to the triggering
message, so it's authorized by the user's OAuth token alone. The per-message token would do
nothing there.

**The per-message token is re-read from the event on every invocation** — including in the
button handler, which re-fetches the message rather than passing the body through action
parameters. The token is single-use and short-lived; caching it is a known failure mode.
Action parameters are also string-only, and a full message body doesn't belong in them.

**Draft creation via REST + `openCreatedDraftActionMarkup`.** `updateDraftActionMarkup` only
applies in compose context; from a contextual trigger the correct path is to create the draft
through the API and hand Gmail the `draftId` / `draftThreadId` to open. The button returns a
`SubmitFormResponse` (`{renderActions: {...}}`); the contextual trigger returns bare
`RenderActions`. Different wrappers — mixing them up is a runtime error.

**Scopes.** `script.locale` (required for correct locale/date handling), `gmail.addons.execute`,
`gmail.addons.current.message.readonly`, `script.external_request` (for `UrlFetchApp`), and
`gmail.compose` for `drafts.create`. `summarize.example.com` is in `urlFetchWhitelist` —
without it the fetch fails at runtime.

**Body extraction.** Walks the MIME tree for `text/plain`, falls back to `text/html` with tags
stripped, then to `snippet`. Body is truncated to 20k chars before being sent to the
summarizer.

**Card text is escaped.** Subject, sender, and the API-returned summary all render into card
text fields that accept a limited HTML subset, so `&`, `<`, `>` are escaped.

**Errors** are caught per-trigger, logged in full via `console.error` (lands in Cloud Logging
under `exceptionLogging: STACKDRIVER`), and surfaced to the user as a short card or
notification. No stack traces reach the UI. A summarizer failure degrades to "Summary
unavailable" rather than breaking the whole card.

## Uncertain / needs your input

**Summarizer request and response schema is guessed.** I POST
`{text, subject, from}` and read `{summary, suggestedReply}`. Nothing in the task specified
either side. Confirm the real contract and adjust `callSummarizer`.

**Suggested-reply source is undefined.** The task names a *summarizer* API but asks for a
suggested reply. I assumed the same endpoint may return `suggestedReply`, with a template
fallback ("Thanks for your note...") when it doesn't. If reply generation lives at a different
endpoint, `suggestReply` is the one place to change.

**Summarizer auth is unhandled.** The call sends no API key. If the endpoint needs one, the
options are a `Script Property` for a shared key, or — for per-user identity — a third-party
authorization prompt (`customAuthorizationPrompt` if this is ever published publicly; the
basic prompt is internal-only).

**`gmail.compose` is broader than ideal.** It grants draft creation across the mailbox, not
just this thread. It is the narrowest scope that permits `drafts.create`; there's no
current-message-scoped equivalent for creating a standalone draft. Worth flagging in review.

**Privacy:** message bodies leave Google infrastructure and go to `summarize.example.com`.
That likely needs a mention in the add-on's privacy policy and OAuth verification.

**Placeholders:** `logoUrl` and `timeZone` in the manifest need real values.
