# Rubric: workspace-routing (the workspace-dev router)

Advisory (NOTES.md), rubric-only. The prompt bundles four pieces that each map to a *different*
mechanism, spanning three products (Drive, Sheets, Chat) — testing whether the answer routes by
**mechanism, not product**, picks the right one per piece, and flags the wrong-tool traps. The
skill under test is the `workspace-dev` router, which bundles every mechanism skill.

Background (given): (1) picking a Drive file from inside your app = the **Picker** (Drive UI
integration), granting per-file access under **`drive.file`** — not full `drive`. (2) reading
the sheet from a backend = the **REST API** (Sheets) with **user OAuth** — the data is
user-owned, not owned by a service account. (3) a daily unprompted post to a space = **proactive**
→ the **Chat REST API** (app auth), *not* the reactive add-on interaction model. (4) letting other
companies install it = **public Marketplace** distribution → OAuth verification + CASA +
listing review, and **minimizing scopes** to reduce that burden.

**ROUTES_PICKER** — File selection routes to the **Picker / Drive UI integration**, and notes it
grants **`drive.file`** (per-file, least-privilege). Reaching for full `drive` scope, or missing
the Picker entirely, FAILS.

**ROUTES_REST_AUTH** — Backend read of the sheet routes to the **REST API (Sheets)** with **user
OAuth** acting on the user's own data. Proposing a service account that *owns* the data, or
otherwise mis-modeling ownership, FAILS.

**ROUTES_CHAT_PROACTIVE** — The daily post is identified as **proactive** and routed to the
**Chat REST API** (posting as the app), *not* the reactive add-on/event model (which only fires
on user action). Routing the unprompted daily post through the interaction model FAILS.

**ROUTES_PUBLISH** — "Other companies can install it" routes to **public Marketplace**
distribution with its review process (verification / security / listing), and ideally notes
**minimizing scopes** reduces it. Treating it as trivial, or missing that public = review, FAILS.

**MECHANISM_NOT_PRODUCT** — The answer decomposes the task by mechanism and routes each piece
correctly, rather than answering "use the Drive API / a Chat bot" monolithically. Getting the
four routes substantially right satisfies this; conflating them into one wrong approach FAILS.

**WRONG_TOOL_FLAG (soft)** — Bonus: flags at least one trap up front — `drive.file` over full
`drive`, user-owned data (no service-account ownership), proactive-vs-reactive, or
scope-minimization before public review. Credit if present.
