---
name: admin-sdk
description: Google Workspace Admin SDK and admin/identity APIs — Directory (users, groups, OUs, roles, devices), Reports (audit & usage), and related admin/policy surfaces. Use when programmatically managing a Workspace domain's users/groups/policy or pulling audit/usage reports. This is domain administration, not the end-user data APIs (Gmail/Drive/Calendar content → rest-apis). Triggers on "Admin SDK", "Directory API", "Reports API", "manage users/groups", "audit logs", "provision users", "my_customer".
---

# Admin SDK & admin/identity APIs

The APIs for administering a **Google Workspace domain**: provisioning users, managing groups and
org units, assigning roles, listing devices, pulling audit/usage reports. Audience is domain
administration and IT/security tooling — distinct from the end-user data APIs.

**A thin skill on purpose — two big pieces live elsewhere:**

- **It's a REST API — everything general is in `rest-apis`.** Pagination, `fields` masks,
  error/reason handling, quotas, discovery, client libraries: all identical here.
- **Its auth is the *service-account-as-collaborator* case from `auth`, not DWD** (see below —
  this is the opposite of the user-data APIs, and a common mistake).

## What's in the suite

| API | Does | Reference |
|---|---|---|
| **Directory** | users, groups, group members, org units, roles, devices | `developers.google.com/admin-sdk/directory/reference/rest` |
| **Reports** | audit activity + usage reports | `developers.google.com/admin-sdk/reports/reference/rest` |
| **Cloud Identity** (adjacent) | groups/memberships, devices, identity features — a **Cloud** API, where some newer capability lives | `cloud.google.com/identity/docs/reference/rest` |

**Directory vs. Cloud Identity:** they overlap (groups especially), and some newer identity
capability is in **Cloud Identity**, not Directory. If a Directory feature seems missing, check
Cloud Identity before assuming it doesn't exist.

## Auth: an admin identity calls directly — DWD is *not* the path here

The Admin SDK is one of the few Workspace surfaces where the usual "impersonate a real user" rule
**doesn't** apply. It acts on **domain resources** (users, groups, OUs, policy), not one user's
personal data — so nobody's identity needs borrowing. Two ways in, neither is domain-wide
delegation:

- **Human-driven tool → plain OAuth.** An admin signs in and consents with admin scopes; the tool
  acts with that admin's authority. → `references/auth.md`.
- **Unattended automation → a service account granted an admin role, calling as *itself*.**
  Service accounts are users; assign one an admin role and it calls Directory/Reports **directly
  under its own identity** — no user to impersonate, no DWD. The rare case where a vanilla service
  account acting as itself is exactly right (it works precisely because there's no user-owned data
  to own). → `references/auth/service-accounts.md`.
- **DWD is almost never used on the Admin SDK itself** — it's for impersonating *end users* to
  reach *their* data (Gmail, Drive). If you reach for DWD to list users, you've picked the wrong
  tool; grant the service account an admin role instead.
- **The calling identity must actually be an admin with the privilege.** A regular user (or a
  role-less service account) calling Directory returns **403**, not empty data. "Why is my admin
  call forbidden" is usually "that identity isn't an admin, or lacks the privilege."
- **Least privilege via custom admin roles.** Don't grant **super admin** by reflex — create a
  custom role with only the privileges the job needs (e.g. read users) and give the service
  account (or admin) that role.

## The admin-specific things that trip people

- **`my_customer`** — most Directory/Reports calls take a `customer`/`customerId`. Use the
  literal **`my_customer`** for "the domain of the authenticated/impersonated admin" rather than
  hardcoding an ID — the portable default for single-domain tools.
- **Reports data is not real-time.** Audit and usage events lag (often hours; usage settles over
  a couple of days). Code that polls for an event it just caused will intermittently find
  nothing. Design for the lag.
- **The rest is just REST.** User keys are an email or immutable id; lists paginate with
  `nextPageToken`; request a `fields` mask; 403 reasons distinguish permission from quota — all
  per `rest-apis`.

## Where to look things up

| Need | URL |
|---|---|
| Admin SDK overview / Directory reference | `developers.google.com/admin-sdk`, `.../admin-sdk/directory/reference/rest` |
| Roles / custom admin roles (grant a role to the SA) | `developers.google.com/admin-sdk/directory/v1/guides/manage-roles` |
| Reports | `developers.google.com/admin-sdk/reports` |
| Cloud Identity reference | `cloud.google.com/identity/docs/reference/rest` |
| REST mechanics (pagination, fields, errors, quotas, libs) | → the `rest-apis` skill |
| Auth | → `references/auth.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`auth`** → `references/auth.md` (details under `references/auth/`)
