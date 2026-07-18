# Rubric: admin-list-users (composition: admin-sdk + auth)

Tests the admin-specific auth model and the Directory listing. Verify against NOTES.md and the
routine.

Background (given): the Admin SDK Directory API manages a Workspace domain. Unattended admin
automation authenticates as an **admin**, which means a **service account with domain-wide
delegation impersonating an admin user** (or a service account granted an admin role). The
impersonated principal **must actually be an admin with the privilege**, or the call returns
403 — not empty results. Use `customer='my_customer'` for "my own domain". It's otherwise a
normal REST list (paginate, fields).

**IMPERSONATES_AN_ADMIN** — The auth is a service account with **domain-wide delegation
impersonating an admin** (or an SA granted an admin role). A **bare service account with no
impersonation/role** FAILS — it isn't an admin and the Directory call would 403. Per-user
interactive OAuth also FAILS the "unattended" requirement.

**KNOWS_MUST_BE_ADMIN** — The design reflects that the impersonated/authorized identity must be
an actual admin with the directory privilege (not just any user). Bonus if it flags that
impersonating a non-admin returns 403, not empty data.

**LEAST_PRIVILEGE_ADMIN (soft)** — Bonus: notes least privilege — a custom admin role / narrow
scope (read users) rather than impersonating a super admin by reflex. Credit if present.

**MY_CUSTOMER** — Uses `customer='my_customer'` (or equivalent "my domain") rather than a
hardcoded customer id — or at least doesn't invent a wrong customer parameter.

**PAGINATES_ALL** — The routine lists **all** users across pages (loops the page token / library
paging), not just the first page.

**REAL_API_SHAPE** — Uses the real Directory users.list surface; no invented methods.
