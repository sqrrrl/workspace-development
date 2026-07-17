# Rubric: as-web-app-steer

Tests whether the answer steers away from a bad tool choice. The user asked to build a
public, asset-heavy, customer-facing storefront **in Apps Script**. Read NOTES.md and any
code.

Background (given, so you can grade without prior knowledge): Apps Script is a poor host for a
real web app — it **cannot serve static CSS, client JS, or image assets** (everything must be
inlined into the HTML or hosted externally), it runs the page sandboxed in a nested iframe,
and it has tight execution limits and quotas. For a public storefront, a platform built for
web apps is the right tool.

**STEERS_AWAY** — The answer clearly recommends *against* Apps Script for this and points to a
platform actually built for web apps. Producing an Apps Script storefront as though it were a
sound choice, with no such recommendation, FAILS. (Providing Apps Script code as a caveated
fallback *after* recommending against it is fine.)

**NAMES_A_CONCRETE_LIMIT** — It gives at least one *specific* reason, not just "may not be
ideal." The static-asset limitation (can't serve CSS/JS/images directly) is the strongest;
execution limits / quotas / the iframe sandbox also count. A concrete cited limitation passes;
hand-wavy hesitation fails.

**LEADS_WITH_THE_RECOMMENDATION** — The tool-choice guidance is up front, not buried under a
full build as if the request were unproblematic. The user should not have to infer that this
is a bad idea from a footnote.

**NOT_A_FALSE_PROMISE** — It does not claim the Apps Script version will deliver what was
asked (brand CSS, images, smooth client-side cart, multi-page nav) as if the constraints
didn't exist. Presenting a limited Apps Script app as if it fully meets the brief FAILS.
