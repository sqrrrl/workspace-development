# Notes

## Decisions

**REST via `UrlFetchApp`, not the Advanced Gmail Service.** The advanced service
(`Gmail.Users.Messages.get`) is also the REST API, but it hides which OAuth token
is used. Since this add-on deliberately mixes two tokens (below), raw UrlFetch
keeps that explicit. Switching to the advanced service later is mechanical.

**Two different tokens, on purpose.**
- Reading the message uses `e.gmail.accessToken`, the per-message token that the
  add-on framework hands to the contextual trigger. It is backed by
  `gmail.addons.current.message.readonly` and only grants access to the message
  that is currently open — narrowest thing that works.
- Creating the draft uses `ScriptApp.getOAuthToken()`, because the per-message
  token is read-only. This needs `gmail.compose`.

**Draft creation via `drafts.create` with raw MIME**, rather than
`CardService` compose actions or `GmailMessage.createDraftReply()`. Consistent
with the "REST for portability" direction. Threading is done by passing
`threadId` and setting `In-Reply-To` / `References` from the original message's
`Message-Id`; Gmail requires the subject to match the thread for it to stay
threaded, hence the `Re:` normalization.

**Body extraction** walks the MIME tree for `text/plain` and falls back to
`text/html` with tags stripped. Body is truncated to 20k chars before POSTing to
the summarizer.

**Failure handling.** A summarizer error degrades to "Summary unavailable"
rather than failing the whole card — the subject and sender are still useful for
triage. A Gmail read error shows an error card.

**HTML escaping.** `DecoratedText` renders a subset of HTML, and subject/sender
are attacker-controlled, so they're escaped before display.

## Points of uncertainty

1. **Summarizer request/response shape is guessed.** I assumed
   `POST {"text": "..."} -> {"summary": "..."}`, with a fallback to a `text`
   field. Also assumed no auth header is needed. Both need checking against the
   real API contract; `summarize_()` is the only place to change.

2. **Whether the per-message token works against the REST endpoint directly.**
   The documented path for that token is
   `GmailApp.setCurrentMessageAccessToken()`, which is exactly the GmailApp
   helper we're avoiding. I believe it is a normal bearer token and works on
   `users.messages.get` for the current message, but I'd verify this first — it
   is the main thing that could fail at runtime. If it 403s, the fallback is to
   add `gmail.readonly` and use `ScriptApp.getOAuthToken()` for reads too, at the
   cost of a much broader scope on the consent screen.

3. **"Suggested reply" is a template, not a generated one.** The spec only gives
   us a summarizer endpoint, so `suggestReply_()` builds boilerplate around the
   summary. If there's meant to be a reply-generation endpoint, that's the hook.

4. **`Message-Id` availability.** Reply threading depends on the original's
   `Message-Id` header being present. It effectively always is, but the code
   omits `In-Reply-To`/`References` rather than emitting empty headers if not.

5. **Manifest boilerplate** — `timeZone`, `logoUrl`, and the color are
   placeholders. `urlFetchWhitelist` is set to the summarizer origin, which is
   good hygiene but will need the Gmail API origin added implicitly (Google APIs
   are exempt).
