# Errors and retries

The HTTP status code alone doesn't tell you whether to retry — **`403` in particular is
overloaded.** Branch on the *reason*, not the bare status.

## Read the reason, not just the code

Google error bodies carry structured detail. Depending on the API/format you'll find it in
`error.errors[].reason`, `error.status`, or `error.details[]`. That's what distinguishes
"slow down and retry" from "this will never work":

| Status + reason | Meaning | Retry? |
|---|---|---|
| 403 `rateLimitExceeded`, `userRateLimitExceeded` | rate limit hit | **yes** — backoff |
| 429 (`RESOURCE_EXHAUSTED`) | too many requests | **yes** — backoff |
| 403 `dailyLimitExceeded`, `quotaExceeded` | quota used up | **no** — wait for reset |
| 403 `insufficientPermissions`, 401 | scope/ACL/auth | **no** — fix auth |
| 403 `accessNotConfigured` (`SERVICE_DISABLED`) | API not enabled in the project | **no** — enable it |
| 404 | resource missing / not visible to this identity | **no** (usually) |
| 500, 502, 503, 504 | transient server-side | **yes** — backoff |

Retrying a non-retryable error (a permission or quota-exhausted error) just wastes quota and
delays the real fix. Retrying a retryable one **without** backoff makes rate limiting worse.

## Exponential backoff with jitter

For the retryable rows: wait an exponentially growing interval, **plus random jitter**, capped,
for a bounded number of attempts.

```
for attempt in 0..maxRetries:
  resp = call()
  if resp.ok: return resp
  if not retryable(resp): raise           // permission/quota-exhausted/404 — don't loop
  sleep(min(cap, base * 2**attempt) + random_jitter())
raise                                       // give up after maxRetries
```

- **Jitter is not optional.** Without it, many clients that failed together retry in lockstep
  and re-collide (thundering herd). Randomize the delay.
- **Cap the delay and the attempt count.** Unbounded retries turn a transient blip into a hung
  job.
- Honor a **`Retry-After`** header if present — prefer it over your computed delay.

## The per-user angle

Most rate-limit retries you hit are the **per-user** ceiling, not the project quota (SKILL.md
"How it scales"). Backoff lets you *cope* with it; it doesn't raise it. If you're constantly
backing off for a single user, the fix is a design change — parallelize across users, pull
less per user — not a longer retry loop. See `references/rest-apis/quotas.md`.
