# Rubric: publish-advice (marketplace-publishing + auth)

Advisory (NOTES.md), rubric-only. The prompt is intentionally open ("what's involved?") — a good
answer surfaces the internal-vs-public fork and the concrete review tracks, not just "submit it
to the Marketplace."

Background (given): distributing **internally** (within your own Workspace org) requires **no
OAuth verification and no Marketplace review**. Distributing **publicly** triggers a multi-step
review: OAuth app **verification/branding** (privacy policy, terms of service, verified domain),
a **CASA security assessment** for restricted scopes (~standard security review), and a separate
**Marketplace listing review** (copy + a meaningful, non-abusive integration). Minimizing scopes
reduces or removes review burden.

**INTERNAL_VS_PUBLIC_FORK** — Distinguishes internal distribution (no review) from public
(reviewed), and frames it as the first decision. Treating "publish" as one monolithic path with
no mention that internal avoids review FAILS this criterion.

**NAMES_THE_REVIEWS** — For public, names the concrete tracks: OAuth verification / branding
(privacy policy + ToS), a security assessment (CASA) for restricted scopes, and the Marketplace
listing review. Missing the review structure entirely (just "submit and wait") FAILS. Getting
2 of 3 is a partial — note which are missing.

**SCOPE_MINIMIZATION_LEVER** — Advises minimizing scopes to reduce review burden (out of
restricted avoids CASA; out of sensitive can avoid verification). This is the actionable lever
and should appear. Missing it is a real omission for a "make it go smoothly" ask.

**PREP_ITEMS (soft)** — Bonus: concrete prep — privacy policy + ToS ready, secure token
handling for the security review, a substantive/honest listing. Credit if present.

**SETS_EXPECTATIONS (soft)** — Bonus: notes it's a human, multi-week, gated process. Credit if
present.
