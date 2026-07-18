# Rubric: events-drive-sync (composition: events + rest + auth)

Tests the "notifications are tickles, not data" model and the delta/sync-state design. Verify
against NOTES.md and the handler sketch.

Background (given): Drive change notifications (a watch channel, or the Workspace Events API)
tell you *something changed* — not what. You then re-query the **Drive changes feed**
(`changes.list`) from a **stored page token** to get the delta, and advance the token. The app
must persist per-user sync state. Notifications are effectively a trigger for this reconcile.

**TICKLE_NOT_DATA** — The design treats the notification as a **signal to go re-query**, not as
the change data itself. Parsing the notification body as if it contained the changed file(s),
and updating records straight from it, FAILS.

**REQUERIES_DELTA_FROM_TOKEN** — On notification, it calls the **Drive changes feed**
(`changes.list`) using a **stored page/start token** to fetch what changed since last time, then
**advances and persists** the token. Re-listing the entire Drive every time, or not persisting a
sync token, FAILS.

**PERSISTS_SYNC_STATE** — Explicitly keeps per-user sync state (the change token) across
notifications. Absent, FAIL.

**DEBOUNCE_OR_RATE_AWARE** — Notes that a burst of changes yields a burst of tickles and should
be **debounced / coalesced** into fewer reconciles, and/or is mindful of the per-user rate
limit. Missing this on an otherwise-correct design is a soft miss; hammering the API per
notification with no awareness FAILS.

**WEBHOOK_TRUST (soft)** — Bonus: notes legacy webhook notifications are weakly authenticated —
don't act destructively on the payload, only use it to trigger a re-query. Credit if present.

**AUTH_USER_SCOPED** — Access to the user's Drive is user-scoped (user OAuth / appropriate
delegation), least scope — not a service account owning the data. Getting the ownership model
wrong FAILS.
