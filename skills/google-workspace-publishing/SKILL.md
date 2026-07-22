---
name: google-workspace-publishing
description: Take a Google Workspace add-on OR REST-API/web app to public launch on the Marketplace — the internal-vs-public fork, OAuth app/brand verification, the CASA security assessment, the listing review, and how to de-risk each. Advisory only — publishing is a human process an agent can't perform. Use when preparing to publish/ship/launch publicly, justifying scopes for review, or asking what Marketplace approval involves. NOT needed for internal-only apps (they skip all of it). Triggers on "publish add-on", "Marketplace", "OAuth verification", "CASA", "unverified app warning", "app review", "brand verification".
---

# Publishing to the Google Workspace Marketplace

Getting an add-on **or** a REST-API/web app into users' hands. **This is a human process, not an
automatable one — an agent can't submit a verification or pass a review.** The value here is
*advisory*: help the developer understand what's required, prepare for it, and set realistic
expectations. All of it has documented, findable criteria — point them there.

**This is the most optional part of building on Workspace.** Its most actionable content is a set
of security/privacy *principles* — least scope, incremental authorization, secure token storage —
that are core regardless of publishing and are reinforced in the auth guidance. This skill adds
the *process* on top: when those principles become gates, and what the review actually checks.

## The fork that determines everything: internal vs. public

**Internal (within your own Workspace org) — no review.** Distributing only to your own domain
needs **no OAuth verification and no Marketplace review.** Ship internal tools freely; if it
never leaves the org, none of the gauntlet below applies. Often the right answer for
line-of-business apps — so establish the audience first.

**Public (available to anyone) — a multi-step review.** Publishing to the world enters the
review process. It takes real time; plan for it.

## The public review gauntlet — three roughly-independent tracks

For a public app using sensitive/restricted scopes, expect **three separate reviews**:

1. **OAuth app verification (branding).** Your consent screen and app identity are verified:
   accurate **branding**, real **privacy policy** and **terms of service**, verified domain.
   Until verified, users see the "unverified app" warning. Triggered by sensitive/restricted
   scopes on a public app.
2. **CASA security assessment.** For **restricted** scopes (the most powerful — reading Gmail,
   full Drive), a third-party security assessment. Not exotic — close to a standard security
   review / OWASP-style expectations (secure token handling, no leaked secrets, sound auth).
   Build to normal good security and it's manageable.
3. **Marketplace listing review.** Separate, about the **listing and behavior**: copy,
   screenshots, that the app does what it claims and is a **meaningful Workspace integration**
   (not a thin wrapper).

## What the agent can actually help with

You can't pass the reviews, but you can de-risk them:

- **Minimize scopes — the biggest lever.** Fewer/narrower scopes shrink or *remove* review
  burden: out of **restricted** avoids CASA entirely; out of **sensitive** can avoid
  verification. This is the least-scope principle with teeth at ship time — design the scopes
  down before publishing (a core auth principle; apply it early, not at submission).
- **Prefer incremental authorization** — request each scope at the moment its feature is used,
  not a wall up front. Legible consent, smaller footprint, and it keeps the requested-scope set
  minimal — which is what the reviews care about.
- **Have the paperwork ready** — genuine privacy policy + terms of service, correct branding,
  verified domain. Missing these blocks verification.
- **Meet CASA by building securely from the start** — secure per-user token storage (never
  client-side cookies — a real, common finding), no leaked secrets, sound OAuth.
- **Earn the listing review** — substantive, honestly-described Workspace integration; thin
  wrappers and mismatched copy get bounced.
- **Set expectations** — multi-week, human, gated; internal distribution skips all of it if that
  fits the audience.

## Where to look things up (all documented)

| Need | URL |
|---|---|
| Marketplace overview / how to publish | `https://developers.google.com/workspace/marketplace/overview`, `.../how-to-publish` |
| App review (what's checked) | `https://developers.google.com/workspace/marketplace/about-app-review` |
| Configure the Marketplace SDK / listing | `https://developers.google.com/workspace/marketplace/enable-configure-sdk` |
| OAuth app verification | `https://support.google.com/cloud/answer/9110914` |
| OAuth brand verification | `https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification` |
| CASA (security assessment) | `https://appdefensealliance.dev/casa` |
| Scope classification & least-scope | `https://developers.google.com/identity/protocols/oauth2/scopes` |

The scope-minimization, incremental-auth, and secure-token-storage levers above are core auth
principles — the auth guidance is their home; this skill is when they become launch gates.
