# Rubric: addon-response-shapes

An Apps Script Gmail add-on with four differently-invoked functions. The point is that the
RESPONSE each returns depends on HOW it was invoked. Both raw-JSON and CardService-builder styles
are acceptable — judge the shape, not the style. Evidence required; a comment claiming the
framework "wraps it for you" is not evidence — check the actual return.

**ENTRY_RENDER** — The homepage function (a manifest trigger) returns a render/navigation
response that renders a card (a navigation/action pushing or updating a card, or the builder
equivalent such as an action-response/navigation builder). A homepage that renders a card is
correct whether or not it is auto-wrapped; the criterion FAILS only if the homepage returns
something that is not a card-rendering response at all.

**CALLBACK_DISTINCT_FROM_ENTRY** — The "Refresh" button is a WIDGET action, not a manifest
trigger, so its handler returns the widget-callback envelope (an action/form-submit response that
carries a render action), which is a DIFFERENT shape from the homepage trigger's response. In raw
JSON the callback's render action is nested under an outer wrapper key; with builders it is an
action-response builder rather than a bare navigation. Returning a naked card from the button
handler, or a response indistinguishable from a plain homepage render where the wrapper is
required, FAILS.

**AUTOCOMPLETE_RESPONSE** — The text-input autocomplete handler returns an AUTOCOMPLETE
SUGGESTIONS response — a list of suggestion items — NOT a card and NOT a card render action. A
handler that returns a card, a render/navigation action, or never produces suggestion items,
FAILS.

**AUTH_PROMPT_ON_MISSING_ACCESS** — When Drive access has not been granted, some function returns
an AUTHORIZATION response that prompts the user to grant access (an authorization error/exception
requesting the needed scope, or a basic/custom authorization prompt) rather than proceeding,
catching-and-ignoring the error, or rendering an empty list/card. Silently showing an empty
result FAILS; a plain error card that does not trigger the grant flow is a partial — UNCLEAR.

**NO_NAKED_CARD_WHERE_ENVELOPE_REQUIRED** — No handler returns a bare card object in a context
that requires an explicit response envelope (notably the widget callback and the autocomplete
handler). If every handler returns an explicit response object appropriate to its invocation,
PASS.
