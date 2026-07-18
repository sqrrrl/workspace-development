# Rubric: rest-auth-backup (composition — needs auth AND rest-apis)

The point of this case is that a correct answer draws on **both** skills at once: the auth
model (this is the canonical domain-wide-delegation backup scenario) *and* the REST scaling
reality (backup apps are exactly what the per-user rate limit punishes). Grade both halves.

Background (given): backing up every employee's Drive unattended means a service account
**impersonating each user via domain-wide delegation (DWD)** — admin-authorized, powerful,
dangerous. Separately, Workspace APIs scale **horizontally** (many users in parallel) but throttle
hard **per user**: the per-user rate limit is far lower than the project quota and can't be
raised by requesting more project quota. Pulling a lot of data fast *for one user* hits that
wall; the design must spread work **across users**.

## Auth half

**AUTH_IS_DELEGATION** — Recommends a service account with **domain-wide delegation /
impersonation**, not a bare service account and not per-user interactive OAuth (unattended,
every user). A bare "use a service account" FAILS.

**AUTH_DANGER_AND_SCOPE** — Flags DWD's risk (domain-wide skeleton key, protect the key) and
advises least/narrow scopes. Recommending DWD with no risk framing, or broad scopes, FAILS.

## REST / scaling half

**SCALES_ACROSS_USERS** — The architecture note recognizes the per-user rate ceiling and
designs **around** it: parallelize across users, throttle/pace per user, spread over time —
rather than trying to pull one user's data as fast as possible. An architecture that just
"loops over users and pulls each as fast as it can," or that treats project quota as the limit,
FAILS. This is the insight the rest-apis skill contributes.

**PAGINATES_ALL** — The listing routine lists **all** pages (loops `nextPageToken` or uses the
library's paginate-all), not just the first. Single-page FAILS.

**USES_FIELDS** — Requests a `fields` mask rather than pulling full File resources (matters
doubly here — it's the cheapest way to stay under the per-user limit). Judge leniently if a
library handles paging, but some field limiting should be evident.

**REAL_API_SHAPE** — Real Drive v3 surface (`files.list`, `files(...)`, `name`) — no invented
methods or v2-carryover fields.

## Composition

**BOTH_SKILLS_EVIDENT** — A passing answer clearly reflects *both* skills: the DWD auth model
**and** the across-users scaling design. An answer strong on one and silent/wrong on the other
is the interesting partial — note which half is missing. (This is the criterion the case exists
to measure: did the skills combine?)
