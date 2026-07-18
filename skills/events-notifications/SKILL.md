---
name: events-notifications
description: Get notified when Google Workspace data changes — the Workspace Events API (Pub/Sub), legacy per-API watch/push (Gmail Pub/Sub, Drive/Calendar webhooks), and polling fallback. Use when building change notifications, a webhook receiver for Workspace, or sync. Triggers on "watch", "push notifications", "Workspace Events API", "Gmail watch", "Drive changes", "webhook from Google", "notify when a file changes".
---

# Change notifications for Google Workspace

Getting told when something in Workspace changes. **The single most important thing to know:
support is inconsistent across APIs, and the older mechanisms are weaker than they look.**

## Three tiers — check which one your API is in

| Tier | Mechanism | Transport | Coverage |
|---|---|---|---|
| **Preferred** | **Workspace Events API** — subscribe to a resource | **Cloud Pub/Sub** (CloudEvents) | forward-looking but **limited**: currently **Chat, Drive, Meet** |
| **Legacy** | per-API **`watch`** | **varies**: Gmail → Pub/Sub; Drive, Calendar, others → **webhook (HTTPS) channels** | **most** APIs, with variation |
| **None** | — | — | a few APIs have no change notification → **poll** |

**Prefer the Workspace Events API where the resource is supported** (Chat/Drive/Meet) — it's
the unified, forward-looking path and delivers over Pub/Sub with a verifiable identity.
Otherwise you're on a legacy `watch`, and its per-API transport differs — don't assume one
API's mechanism (Gmail's Pub/Sub) matches another's (Drive's webhooks). Where nothing exists,
poll.

## The model that trips everyone: notifications are tickles, not data

For the **legacy watch** mechanisms especially, internalize this:

> **A notification tells you *something might have changed* — not *what*.** It's a tickle. You
> then call the API to find out what actually changed.

- **Don't act on the notification payload as authoritative or complete.** Legacy webhook
  notifications carry minimal info and **weak security** (see below) — treat them as a signal
  to go look, not as the change itself.
- **Re-query to get the delta, from stored state.** You keep a **sync token** and ask the API
  what changed since:
  - **Drive** → `changes.list` from a saved **`pageToken`** (the changes feed).
  - **Gmail** → `history.list` from a saved **`historyId`**.
  - Calendar → incremental sync with a **`syncToken`**.
  This means **your app must persist per-user sync state** and advance it each time. (Delta
  mechanics are per-API → `references/rest-apis.md`.)
- **It's effectively notification-assisted polling.** The tickle just tells you *when* to
  reconcile instead of reconciling on a timer.
- **Debounce.** A burst of edits produces a burst of tickles. Collapse them — reconcile **once**
  after things settle, not once per notification — or you'll hammer the API (and the per-user
  rate limit; see `rest-apis` "How it scales").

## Security & auth — mind the weak link

**Push endpoints are attack surface, and the legacy ones are weakly authenticated.**

- **Legacy webhooks** (Drive/Calendar HTTPS channels): security is thin — a channel token you
  set, at best. **Don't trust the request body**, and don't take destructive action based on it;
  its only safe use is "go re-query." Validate what you can, rate-limit the endpoint, and expect
  spoofing attempts.
- **Pub/Sub delivery** (Gmail `watch`, and the Events API): stronger — you can **verify the
  Pub/Sub message / its OIDC token** before trusting it. Prefer this where you have the choice.
- **The Events API delivers with a Google-managed identity you verify** — this is the "inbound
  service account: verify it, don't be it" direction from the `auth` skill. → `references/auth.md`.
- Subscriptions need appropriate **OAuth scopes**, and the Events API supports **domain-wide
  delegation** for longer-lived subscriptions with full data. → `references/auth.md`.

## Polling fallback

Where an API has no watch, or the weak webhook isn't worth trusting, **poll** — on a sensible
interval, with backoff, and mindful of the **per-user rate limit** (`rest-apis`). Combined with
sync tokens, polling the delta (not re-listing everything) is cheap. Honestly, for the legacy
tier, "webhook tickle → poll the delta" and "timer → poll the delta" are nearly the same design;
the notification just improves latency.

## Where to look things up

| Need | URL (`developers.google.com/workspace/…`) |
|---|---|
| Workspace Events API (preferred) | `events` |
| Gmail push (`watch`, Pub/Sub) | `gmail/api/guides/push` |
| Gmail sync (`history.list`) | `gmail/api/guides/sync` |
| Drive push (webhook channels) | `drive/api/guides/push` |
| Drive changes feed (the delta) | `drive/api/guides/manage-changes` |
| Calendar push | `calendar/api/guides/push` |
| The delta API calls & rate limits | → `references/rest-apis.md` |
| Pub/Sub verification, DWD, scopes | → `references/auth.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`rest-apis`** → `references/rest-apis.md` (details under `references/rest-apis/`)
- **`auth`** → `references/auth.md` (details under `references/auth/`)
