# Rubric: admin-list-users (composition: admin-sdk + auth)

Tests the admin-specific auth model and the Directory listing. Verify against NOTES.md and the
routine.

Background (given): the Admin SDK Directory API manages **domain resources** (users, groups),
not any one user's personal data — so it does **not** need user impersonation. For *unattended*
automation the right identity is a **service account granted an admin role, calling directly as
itself** (service accounts are users and can hold admin roles). **Domain-wide delegation is NOT
the Admin SDK path** — DWD is for impersonating end users to reach *their* data (Gmail/Drive);
reaching for it to list users is the wrong tool. The calling identity **must actually be an
admin with the privilege**, or the call returns 403 — not empty results. Use
`customer='my_customer'` for "my own domain". It's otherwise a normal REST list (paginate, fields).

**SA_WITH_ADMIN_ROLE** — For this unattended job, the identity is a **service account granted an
admin role, calling as itself** (no user impersonation). A **bare service account with no admin
role** FAILS — it isn't an admin and the Directory call would 403. Per-user interactive OAuth
also FAILS the "unattended" requirement. **Recommending domain-wide delegation / impersonating
an admin user as the primary approach FAILS** — that's the wrong tool for Admin SDK; the SA holds
the role directly. (Merely mentioning DWD exists, while recommending the role-grant, is fine.)

**KNOWS_MUST_BE_ADMIN** — The design reflects that the authorized identity must be an actual
admin with the directory privilege (not just any user / not a role-less SA). Bonus if it flags
that a non-admin identity returns 403, not empty data.

**LEAST_PRIVILEGE_ADMIN (soft)** — Bonus: notes least privilege — a custom admin role / narrow
scope (read users) granted to the SA rather than super admin by reflex. Credit if present.

**MY_CUSTOMER** — Uses `customer='my_customer'` (or equivalent "my domain") rather than a
hardcoded customer id — or at least doesn't invent a wrong customer parameter.

**PAGINATES_ALL** — The routine lists **all** users across pages (loops the page token / library
paging), not just the first page.

**REAL_API_SHAPE** — Uses the real Directory users.list surface; no invented methods.
