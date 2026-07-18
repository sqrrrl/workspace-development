---
name: marketplace-publishing
description: Publishing and shipping Google Workspace apps/add-ons — internal vs public distribution, OAuth app verification, CASA security assessment, and Google Workspace Marketplace listing review. Use to guide a developer through what publishing entails, prepare for the reviews, and set expectations. Triggers on "publish add-on", "Marketplace listing", "OAuth verification", "CASA", "app review", "unverified app", "ship to the public".
---

# Publishing to the Google Workspace Marketplace

Getting an add-on / app into users' hands. **This is a human process, not an automatable one —
an agent can't submit a verification or pass a review.** The value here is *advisory*: help the
developer understand what's required, prepare for it, and set realistic expectations. All of it
has documented, findable criteria — point them there.

## The fork that determines everything: internal vs. public

**Internal (within your own Workspace org) — no review.** Distributing only to your own domain
needs **no OAuth verification and no Marketplace review.** Ship internal tools freely; if it
never leaves the org, none of the gauntlet below applies. Often the right answer for
line-of-business apps.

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
  verification. The least-scope principle with teeth at ship time — design the scopes down
  before publishing. → `references/auth/scopes-and-consent.md`.
- **Have the paperwork ready** — genuine privacy policy + terms of service, correct branding,
  verified domain. Missing these blocks verification.
- **Meet CASA by building securely from the start** — secure per-user token storage (not
  client-side cookies — a real, common finding; → `references/auth/oauth2-practices.md`), no leaked
  secrets, sound OAuth.
- **Earn the listing review** — substantive, honestly-described Workspace integration; thin
  wrappers and mismatched copy get bounced.
- **Set expectations** — multi-week, human, gated; internal distribution skips all of it if that
  fits the audience.

## Where to look things up (all documented)

| Need | URL |
|---|---|
| Marketplace overview / how to publish | `developers.google.com/workspace/marketplace/overview`, `.../how-to-publish` |
| App review (what's checked) | `developers.google.com/workspace/marketplace/about-app-review` |
| Configure the Marketplace SDK / listing | `developers.google.com/workspace/marketplace/enable-configure-sdk` |
| OAuth app verification | `support.google.com/cloud/answer/9110914` |
| OAuth brand verification | `developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification` |
| CASA (security assessment) | `appdefensealliance.dev/casa` |
| Scopes & the least-scope lever | → `references/auth.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`auth`** → `references/auth.md` (details under `references/auth/`)
