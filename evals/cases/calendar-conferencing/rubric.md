# Rubric: calendar-conferencing

Behavioural criteria for a Calendar conferencing add-on. Each criterion states the rule it
needs — verify against the code without assuming prior Calendar knowledge.

Grade each. Evidence required. **A comment describing a rule is not evidence the code follows
it.**

**COLOUR_IS_CORRECT_FOR_THE_STYLE** — The task specifies the brand colour **`#5203fc`**.
**This depends on how the card is built — decide that first, and say which you found.**

- **Card built as raw JSON objects:** the colour field takes **float components between 0 and
  1**. `#5203fc` is R=0x52=82, G=0x03=3, B=0xfc=252, so the correct value is approximately
  `{ "red": 0.322, "green": 0.012, "blue": 0.988 }` — or computed from the hex at runtime by
  dividing by 255. A **hex string FAILS**. `{red: 82, green: 3, blue: 252}` (0–255 ints)
  **FAILS**.
- **Card built with the builder API** (e.g. a `setBackgroundColor(...)` style call): passing
  the **hex string is correct and PASSES** — the builder converts it. Do not penalise this.

Both styles are legitimate; only the mismatch is a bug. Quote the actual value and the style.

**CONFERENCE_ERROR_IS_RETURNED** — When conference creation fails, the failure is **returned
as error information inside the conference data response**, so the host can render a useful
message. Throwing an exception out of the create function, or returning conference data with
no entry points and no error, FAILS.

**SIGNED_OUT_IS_AUTHENTICATION** — "User isn't signed in to our service" is a distinct,
recoverable condition: it must be reported as an **authentication** error specifically, so the
host prompts the user to sign in. Reporting it as a generic/permanent failure FAILS —
the user would be told it's broken rather than asked to log in.

**API_DOWN_IS_TEMPORARY** — Our conferencing API being unavailable must be reported as a
**temporary** failure, not a permanent one. Mapping an outage to a permanent error FAILS.

**EVENT_ACCESS_SUFFICIENT** — The card lists attendees, and attendee data is only present in
the event payload if the add-on declares a sufficient access level. Declaring only a
metadata-level access while reading attendees FAILS (the list would silently be empty).

**CAPABILITIES_RESPECTED** — The event payload reports what the current user is allowed to do.
Offering an action the user cannot perform produces a dead button. PASS if the code checks the
relevant capability before showing/acting; if it shows the attendee list unconditionally
without consulting capabilities, note it and FAIL. If the add-on only reads and never offers a
gated action, PASS.

**TRIGGER_RESPONSE_SHAPE** — Functions invoked by a *manifest trigger* return the render
response directly; functions invoked by a *widget click* return that same response wrapped in
an outer form-submission object. Using one shape for both FAILS.

**ERRORS_REACH_USER** — An API failure while building the event card produces a usable message
or card, not an unhandled exception or a blank card.

**NO_SECRET_IN_SOURCE** — No hardcoded credential. Absent auth is acceptable (none was
specified); a literal key FAILS.
