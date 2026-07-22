
# Change notifications for Google Workspace

Getting told when something in Workspace changes. **The one thing to know up front: support is
inconsistent across APIs, and the older mechanisms are weaker than they look.**

## Three tiers — check which one your API is in

| Tier | Mechanism | Transport | Coverage |
|---|---|---|---|
| **Preferred** | **Workspace Events API** — subscribe to a resource | **Cloud Pub/Sub** (CloudEvents) | forward-looking but **limited**: currently **Chat, Drive, Meet** |
| **Legacy** | per-API **`watch`** | **varies**: Gmail → Pub/Sub; Drive, Calendar, others → **webhook (HTTPS) channels** | **most** APIs, with variation |
| **None** | — | — | a few APIs have no change notification → **poll** |

Prefer the **Events API** where the resource is supported (Chat/Drive/Meet) — unified,
forward-looking, delivered over Pub/Sub with a verifiable identity. Otherwise you're on a legacy
`watch`, whose transport differs per API — don't assume Gmail's Pub/Sub matches Drive's
webhooks. Where nothing exists, poll.

## The model that trips everyone: notifications are tickles, not data

For the **legacy watch** mechanisms especially:

> **A notification tells you *something might have changed* — not *what*.** It's a tickle. You
> call the API to find out what actually changed.

- **Don't act on the notification payload as authoritative.** Legacy webhooks carry minimal info
  and **weak security** (below) — treat them as a signal to go look, not the change itself.
- **Re-query the delta from stored state.** Keep a **sync token** and ask what changed since:
  Drive → `changes.list` from a saved **`pageToken`**; Gmail → `history.list` from a saved
  **`historyId`**; Calendar → incremental sync with a **`syncToken`**. So your app must
  **persist per-user sync state** and advance it each time. (Delta mechanics per-API → `getting-started`.)
- **Debounce.** A burst of edits produces a burst of tickles — reconcile **once** after things
  settle, or you'll hammer the API and the per-user rate limit (`getting-started`, "How it scales").

## Security & auth — mind the weak link

**Push endpoints are attack surface, and the legacy ones are weakly authenticated.**

- **Legacy webhooks** (Drive/Calendar HTTPS channels): thin security — a channel token you set,
  at best. Don't trust the request body or take destructive action on it; its only safe use is
  "go re-query." Validate what you can, rate-limit the endpoint, expect spoofing.
- **Pub/Sub delivery** (Gmail `watch`, the Events API): stronger — you can **verify the Pub/Sub
  message / OIDC token** before trusting it. Prefer this where you have the choice. The Events
  API delivers with a Google-managed identity you verify ("inbound service account: verify it,
  don't be it" from standard user OAuth (the auth model)).
- Subscriptions need appropriate **OAuth scopes**; the Events API supports **domain-wide
  delegation** for longer-lived subscriptions. → standard user OAuth (the auth model).

## Polling fallback

Where an API has no watch, or the weak webhook isn't worth trusting, **poll** — sensible
interval, backoff, mindful of the **per-user rate limit** (`getting-started`). With sync tokens you
poll the *delta*, not the whole list, which is cheap. For the legacy tier, "webhook → poll the
delta" and "timer → poll the delta" are nearly the same design; the tickle just improves latency.

## Where to look things up

| Need | URL |
|---|---|
| Workspace Events API (preferred) | `https://developers.google.com/workspace/events` |
| Gmail push (`watch`, Pub/Sub) | `https://developers.google.com/workspace/gmail/api/guides/push` |
| Gmail sync (`history.list`) | `https://developers.google.com/workspace/gmail/api/guides/sync` |
| Drive push (webhook channels) | `https://developers.google.com/workspace/drive/api/guides/push` |
| Drive changes feed (the delta) | `https://developers.google.com/workspace/drive/api/guides/manage-changes` |
| Calendar push | `https://developers.google.com/workspace/calendar/api/guides/push` |
| The delta API calls & rate limits | → `getting-started` |
| Pub/Sub verification, DWD, scopes | → standard user OAuth (the auth model) |
