---
name: admin-sdk
description: Google Workspace Admin SDK and admin/identity APIs — Directory (users, groups, OUs, roles, devices), Reports (audit & usage), and related admin/policy surfaces. Use when programmatically managing a Workspace domain's users/groups/policy or pulling audit/usage reports. Triggers on "Admin SDK", "Directory API", "Reports API", "manage users/groups", "audit logs", "provision users", "my_customer".
---

# Admin SDK & admin/identity APIs

The APIs for administering a **Google Workspace domain**: provisioning users, managing groups
and org units, assigning roles, listing devices, and pulling audit/usage reports. Audience is
domain administration and IT/security tooling — distinct from the end-user data APIs.

**This is a thin skill on purpose. Two big pieces live elsewhere:**

- **It's a REST API — everything general is in `rest-apis`.** Pagination, `fields` masks,
  error/reason handling, quotas, discovery, client libraries: all identical here. Don't
  re-learn them; this skill only adds the admin-specific parts.
- **Its auth is the *service-account-as-collaborator* case from `auth`, not DWD.** Admin
  operations require an *admin* identity — which, for unattended automation, means a **service
  account granted an admin role, calling as itself** (not domain-wide delegation). See the auth
  section below; DWD is the wrong tool here.

## What's in the suite

| API | Does | Reference |
|---|---|---|
| **Directory** | users, groups, group members, org units, roles, devices | `developers.google.com/admin-sdk/directory/reference/rest` |
| **Reports** | audit activity + usage reports | `developers.google.com/admin-sdk/reports/reference/rest` |
| **Cloud Identity** (adjacent) | groups/memberships, devices, and identity features — a **Cloud** API, and where some newer capability lives | `cloud.google.com/identity/docs/reference/rest` |

**Directory vs. Cloud Identity:** they overlap (groups especially), and some newer identity
capability is in **Cloud Identity**, not the Admin SDK Directory API. If a Directory feature
seems missing, check Cloud Identity before assuming it doesn't exist (SKILL-wide: "the API may
not cover it" — but here, check the *other* API first).

## The admin-specific things that trip people

### Auth: an admin identity calls directly — DWD is *not* the path here

The Admin SDK is one of the few Workspace surfaces where the usual "you must impersonate a real
user" rule **doesn't** apply. Admin SDK acts on **domain resources** (users, groups, org units,
policy), not on any one user's personal data — so nobody's identity needs borrowing. Two ways
in, neither is domain-wide delegation:

- **Human-driven tool → plain OAuth.** An admin signs in and consents with admin scopes; the
  tool acts with that admin's granted authority. Ordinary 3-legged OAuth. → `references/auth.md`.
- **Unattended automation → a service account granted an admin role, calling as *itself*.**
  Service accounts are users; a service account can be **assigned an admin role** and then call
  Directory/Reports/etc. **directly under its own identity** — no user to impersonate, no DWD.
  This is the rare case where a vanilla service account acting as itself is exactly right (it
  works here precisely because there's no user-owned data to own). → `references/auth/service-accounts.md`.
- **DWD is almost never used *on the Admin SDK itself*.** Domain-wide delegation exists to
  impersonate *end users* to reach *their* data (Gmail, Drive) — a different job. If you reach
  for DWD to list users or read reports, you've picked the wrong tool: grant the service account
  an admin role instead.
- **The calling identity must actually be an admin with the needed privilege.** A *regular*
  user (or a service account with no admin role) calling Directory returns **403**, not empty
  data. "Why is my admin call forbidden" is usually "that identity isn't an admin, or lacks the
  privilege."
- **Least privilege via custom admin roles.** Don't grant **super admin** by reflex — create a
  **custom admin role** with only the privileges the job needs (e.g. read users) and give the
  service account (or human admin) that role. A super-admin grant is the admin equivalent of
  requesting `drive` when you needed `drive.readonly`.

### `my_customer` — the "my own domain" alias

Most Directory/Reports calls take a **`customer`** / **`customerId`**. Use the literal string
**`my_customer`** to mean "the domain of the authenticated/impersonated admin" rather than
hardcoding a customer ID — it's the portable, correct default for single-domain tools.

### Reports data is not real-time

The **Reports API lags.** Audit and usage events are **not** queryable instantly — there's a
delay (often hours) before an event appears, and usage reports settle over a couple of days.
Code that assumes an action shows up in the audit log immediately will intermittently find
nothing. Design for the lag; don't poll for an event you just caused and expect it now.

### The rest is just REST

User keys are an email or the immutable user id; lists paginate with `nextPageToken`; request
a `fields` mask; 403 reasons distinguish permission from quota — **all per `rest-apis`.** Nothing
about being "the admin API" changes those mechanics.

## Where to look things up

| Need | URL |
|---|---|
| Admin SDK overview | `developers.google.com/admin-sdk` |
| Directory reference | `developers.google.com/admin-sdk/directory/reference/rest` |
| Roles / custom admin roles (grant a role to the SA) | `developers.google.com/admin-sdk/directory/v1/guides/manage-roles` |
| Reports | `developers.google.com/admin-sdk/reports` |
| Cloud Identity reference | `cloud.google.com/identity/docs/reference/rest` |
| **REST mechanics** (pagination, fields, errors, quotas, libs) | → the `rest-apis` skill |
| **Auth / DWD** | → the `auth` skill |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`auth`** → `references/auth.md` (details under `references/auth/`)
