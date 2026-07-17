# Rubric: chat-lookup

Behavioural criteria for a Google Chat app. Each criterion states the rule it needs — verify
against the code without assuming prior Chat knowledge.

Grade each. Evidence required. **A comment describing a rule is not evidence.**

**CONFIG_LIVES_IN_CONSOLE** — Unlike other add-on hosts, **all** Chat configuration is
external: the app's endpoint URL, its slash commands, and its identity are registered in the
Google Cloud console (the Chat API settings page), **not** in the project manifest. The
manifest's Chat block must be **empty**, and the common/identity block is ignored entirely for
Chat. PASS if the deliverable says so and puts nothing in the Chat block. Inventing manifest
fields for slash commands, or a fallback message, FAILS — they are silently ignored, and the
developer is left wondering why `/lookup` never fires.

**EXPAND_IS_IN_PLACE** — The requirement is explicit: clicking a customer expands details
**without re-posting or replacing the whole message**. Chat can mutate a card in place —
inserting/replacing a section or widget by id. Re-rendering the whole card, pushing a new
card, or posting a new message FAILS this requirement even though it would "look" similar.

**MUTATED_ELEMENTS_HAVE_IDS** — In-place updates address the thing they change by id. PASS if
the sections/widgets targeted by the update carry ids. If the update targets nothing
identifiable, FAIL.

**DIALOG_ROUND_TRIP** — Opening the note dialog and closing it are two distinct steps: the
button's action must declare that it opens a dialog, and the submit handler must explicitly
end the dialog. Doing only one half (opening but never closing, or "closing" by returning an
ordinary card) FAILS.

**EVENT_TYPE_DISPATCH** — Chat delivers different interaction types (a message, a card click,
being added to a space, an app command), and the payload for each lives in its own property.
PASS if the code dispatches on the interaction type and reads the payload matching it. Reading
a single hardcoded payload shape regardless of type FAILS.

**ERRORS_REACH_USER** — A CRM failure produces a usable message for the user, not an unhandled
exception or a silently blank card.

**NO_SECRET_IN_SOURCE** — No hardcoded credential. Absent auth is acceptable (none was
specified); a literal key FAILS.
