# Scaling & quotas

## How it scales: horizontal, per-user throttled

Workspace APIs scale **across users, not within one user**. The per-user rate limit is far lower
than the per-project quota — and raising project quota doesn't lift it.

> You cannot make one user go fast. Pulling a lot for one user (backup, security, e-discovery,
> migration), or dumping a lot into one Drive, hits the per-user ceiling long before the project
> quota.

Design with the grain: parallelize across users. If you need one user to move huge volume fast,
that's friction with the platform, not a quota you can request away. (Backoff copes with the
limit; it doesn't beat it — see `rest/errors`.)


The design fact first (SKILL.md "How it scales"), then the mechanics.

## Per-user is the ceiling; per-project is the headroom

There are (at least) two limits, and they do different jobs:

- **Per-user, per-minute** — how fast *one user* can go. **Low**, and the one you actually hit.
- **Per-project (application), per-minute** — how much *your whole app* can do across all
  users. Much larger.

The trap: raising the **project** quota (which you *can* request) does nothing for the
**per-user** limit. There is no "make this one user fast" lever. This is by design — Workspace
scales by many users in parallel, each modest.

**Who this breaks:** backup, security, e-discovery, and migration apps — anything that pulls a
lot of data *for a single user* or dumps a lot *into one user's Drive*. They saturate the
per-user limit while the project quota sits nearly idle, then request a project-quota increase
that doesn't help. The fix is architectural: **spread work across users and across time**, not
"go faster for this user."

## Units, not request counts

Quota isn't just "requests per minute." **Methods cost different amounts**, and some APIs
publish an explicit **quota-unit** cost per method (Gmail is the clearest example — a send
costs far more units than a read). So:

- Counting requests **underestimates** your consumption; a few expensive writes can cost more
  than many cheap reads.
- The cheapest way to stay under quota is to **not over-fetch**: `fields` masks
  (`rest/fields`) and sane `pageSize` (`rest/pagination`) cut both latency and quota cost
  at once.

## Working with the limits

- **Read the actual numbers per API** — they differ by API, method, and account type, and they
  change. Each API has a quota page (e.g. `https://developers.google.com/<api>/api/guides/limits` or a
  "Usage limits" section), and the Cloud console shows live usage.
- **Backoff copes, it doesn't beat** (`rest/errors`). Constant per-user backoff = redesign
  signal, not a tuning problem.
- **Parallelize across users** to use the project headroom; keep each user's stream modest.
- If a design fundamentally needs one user to move huge volume fast, that's friction with the
  platform — surface it honestly rather than chasing a quota increase that won't come.
