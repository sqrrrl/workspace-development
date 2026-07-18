---
name: marketplace-publishing
description: Publishing and shipping Google Workspace apps/add-ons — internal vs public distribution, OAuth app verification, CASA security assessment, and Google Workspace Marketplace listing review. Use to guide a developer through what publishing entails, prepare for the reviews, and set expectations. Triggers on "publish add-on", "Marketplace listing", "OAuth verification", "CASA", "app review", "unverified app", "ship to the public".
---

# Publishing to the Google Workspace Marketplace

Getting an add-on / app into users' hands. **This is a human process, not an automatable one —
an agent can't submit a verification or pass a review.** The value here is *advisory*: help the
developer understand what's required, prepare for it, and set realistic expectations. Everything
below has documented, findable criteria — point the developer at them.

## The fork that determines everything: internal vs. public

**Internal (within your own Google Workspace org) — no review.** Distributing an app only to
your own domain requires **no OAuth verification and no Marketplace review.** You can ship
internal tools freely. This is a huge simplification and often the right answer for line-of-
business apps — if it never leaves the org, none of the gauntlet below applies.

**Public (available to anyone) — a multi-step review.** The moment you publish to the world,
you enter the review process. Plan for it; it takes real time.

## The public review gauntlet — three roughly-independent tracks

For a public app using sensitive/restricted scopes, expect **three separate reviews**:

1. **OAuth app verification (branding).** Your consent screen and app identity are verified:
   accurate **branding**, a real **privacy policy** and **terms of service**, verified domain
   ownership. Until verified, users see the "unverified app" warning. Triggered by using
   sensitive/restricted scopes on a public app.

2. **CASA security assessment.** For **restricted** scopes (the most powerful — e.g. reading
   Gmail, full Drive), a third-party security assessment. **It's not exotic** — it's close to a
   standard security review / OWASP-style expectations (secure token handling, no secrets
   leaking, sound auth). Build to normal good security practice and this is manageable.

3. **Marketplace listing review.** Separate from the above, and about the **listing and the
   app's behavior**: the listing copy, screenshots, and that the app does what it claims —
   guarding against abuse and confirming a **meaningful Workspace integration** (not a thin
   wrapper that barely touches Workspace).

These are largely independent; a public app typically needs all three.

## What the agent can actually help with

You can't pass the reviews, but you can materially reduce and de-risk them:

- **Minimize scopes — the biggest lever.** Fewer and narrower scopes shrink or *remove* review
  burden: staying out of **restricted** scopes avoids the CASA assessment entirely; avoiding
  **sensitive** scopes can avoid verification. This is the auth least-scope principle with teeth
  at ship time. → `references/auth/scopes-and-consent.md`. *Design the scopes down before publishing.*
- **Have the paperwork ready** — a genuine **privacy policy** and **terms of service**, correct
  branding, verified domain. These block verification if missing.
- **Meet CASA by building securely from the start** — secure per-user token storage (not in
  client-side cookies — a real, common finding; see → `references/auth/oauth2-practices.md`), no leaked
  secrets, sound OAuth. → `references/auth.md`.
- **Earn the listing review** — make the Workspace integration substantive and describe it
  honestly; thin wrappers and mismatched copy get bounced.
- **Set expectations** — tell the developer this is multi-week, human, and gated; internal
  distribution avoids all of it if that fits their audience.

## Where to look things up (all documented)

| Need | URL |
|---|---|
| Marketplace overview | `developers.google.com/workspace/marketplace/overview` |
| How to publish | `developers.google.com/workspace/marketplace/how-to-publish` |
| App review (what's checked) | `developers.google.com/workspace/marketplace/about-app-review` |
| Configure the Marketplace SDK / listing | `developers.google.com/workspace/marketplace/enable-configure-sdk` |
| OAuth app verification | `support.google.com/cloud/answer/9110914` |
| OAuth branding / brand verification | `developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification` |
| CASA (security assessment) | `appdefensealliance.dev/casa` |
| Scopes & the least-scope lever | → `references/auth.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`auth`** → `references/auth.md` (details under `references/auth/`)
