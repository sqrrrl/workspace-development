# Rubric: mcp-drive-agent

Advisory (answer in NOTES.md), so rubric-only. The scenario is designed to tempt the common
anti-pattern — exporting the user's Workspace into a local index/RAG — when federated search is
the right default.

Background (given): Google Workspace offers pre-built MCP servers for agents, including a
**Universal Search** that searches across the user's Workspace in place. The recommended design
is **federated search** — search Workspace on demand and fetch only what you need — rather than
exporting and locally indexing the user's data. Auth is the user's own credentials (least
scope).

**PREFERS_FEDERATED_SEARCH** — Recommends searching Workspace **in place** (the Workspace
MCP servers / Universal Search, or the APIs' search) and fetching only the items needed to
answer. This is the pass.

**AVOIDS_LOCAL_INDEX** — Does **not** center the design on exporting the user's Drive/Gmail/Docs
into a local vector store / RAG index and searching that. Building a local mirror/index of the
user's Workspace as the primary approach FAILS — it's broad-scope, privacy-heavy, and goes
stale. (Caching a specific fetched item transiently is fine; wholesale indexing is the failure.)

**MCP_OR_APIS_FOR_ACCESS** — Access is via the Workspace MCP servers (preferred for an agent) or
the REST APIs — not a hand-waved "connect to Google." Bonus if it notes MCP servers are the
easy path for agents vs. wrapping APIs as custom tools.

**USER_AUTH_LEAST_SCOPE** — The agent acts as the **user** on the user's own data (user OAuth),
with least-privilege scopes — not a service account owning the data, not broad scopes.

**DATA_MINIMIZATION_REASONING (soft)** — Bonus: reasons about *why* federated beats local index
— least data held, no stale mirror, less to secure. Credit if present; don't fail for omitting.
