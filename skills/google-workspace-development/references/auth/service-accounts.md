# Service accounts: collaborator vs. delegation

A service account is a non-human identity your backend authenticates as. Two legitimate uses,
one of them dangerous — and a pattern that no longer works. **Default is still user OAuth2;**
reach for a service account only when this file describes your case.

## What a service account can't do: own Workspace data

A service account has **no My Drive, owns no files, has no mailbox of its own** to speak of. It
cannot *own* Workspace resources. The old pattern — a service account acting as itself,
creating and owning files/docs — is **no longer supported and is blocked in many APIs.** If a
design needs an identity to *own* user-style data, that identity has to be a **user** (via
OAuth2 or impersonation), not a service account. This is the auth side of the `rest/getting-started`
ownership model.

## Use 1: collaborator (acting as itself, on shared resources)

A service account *can* operate on resources **owned by users or shared drives and shared with
it** — as a collaborator, not an owner:

- Create/edit files in a **shared drive** (owned by the drive, not the SA).
- Read/update a **Doc, Sheet, or Calendar it's been granted access to** (add the SA's email as
  an editor/viewer, same as any collaborator).
- In **Admin SDK**, a service account can be **granted an admin role** and act administratively.
- In the **Chat API**, an app authenticates **as itself** (app authentication) to post messages
  and manage spaces it's a member of. This is a collaborator case, not ownership — the app owns
  nothing durable; messages and spaces belong to the customer/space it acts in. (See
  `mechanisms/chat` for app-vs-user auth.)

This is fine and needs **no domain-wide delegation.** You grant the SA access to the specific
resources like any other collaborator, and it authenticates as itself.

## Use 2: domain-wide delegation (impersonating users) — the nuclear option

DWD lets the service account **impersonate any user in a Workspace domain.** A domain admin
authorizes the SA's client ID for a set of scopes **once, for the entire domain**; the SA then
mints tokens *as* any user (typically by setting the user's email as the subject of its signed
assertion). No individual user consents, and users can't see it happening.

**That is domain-wide, invisible, admin-granted access to everyone's data.** The service
account key is effectively a **skeleton key to the domain.**

Legitimate only when **acting as the user is mandatory and admin-level consent is the intended
model** — the enterprise-governance cases:

- **backup, security, compliance, DLP, e-discovery, migration** — an app that must reach users'
  data under the organization's authority, where per-user consent isn't the model.

Not legitimate as a shortcut to avoid building a consent flow, or for developer convenience.

**Because the blast radius is the whole domain:**
- Protect the key like the crown jewels; its leak is a domain-wide breach.
- Scope the delegation to the **narrowest** set the job needs (the admin grants specific scopes
  — don't request broad ones "to be safe").
- Prefer per-user OAuth2 unless the acting-as-user requirement is genuinely unavoidable.

Setup and the exact assertion mechanics: `https://developers.google.com/identity/protocols/oauth2/
service-account` — and verify against current docs; the console path and details shift.

## The other direction: Google's service account calling *you*

Not every service account in a Workspace design is one *you* authenticate *as*. A common case
is the reverse: **Google uses a service account to identify requests it pushes to your app**,
and your job is to **verify** it, not to be it.

- **HTTP add-ons** — each request from Google carries a token from the add-on's own service
  account; you validate that token (issuer, audience, and the service-account email) to prove
  the request is really from Google. See `addons/model` (`http-runtime`).
- **Push / event delivery** — the Events API and per-API push channels sign the notifications
  they send you with a Google-managed service account you verify. See `mechanisms/change-notifications`.

So when a service account shows up here, ask which direction it points. **Inbound** (Google →
your app): it's an identity to *verify*, and this is normal and fine. **Outbound** (your app →
Google): it's an auth-model *choice*, and the cautions above apply — usually you want user
OAuth2 instead. Conflating the two leads to reaching for a service-account auth model when all
you actually needed was to validate an incoming token.

## Deciding in one line

Backend that acts on *a user's own* data → **user OAuth2** (their refresh token), not a service
account. Backend that works in *shared drives / on granted resources* → **service account as
collaborator.** Enterprise app that *must* act as arbitrary users under admin authority →
**DWD**, deliberately and narrowly.
