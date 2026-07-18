---
name: mcp-servers
description: Google Workspace MCP servers — pre-built Model Context Protocol servers that give an AI agent access to Gmail, Calendar, Drive, Docs, Sheets, Slides, People, Chat, and a Universal Search across Workspace. Use when building an agent that needs Workspace access, rather than wrapping the REST APIs as custom tools. Triggers on "Workspace MCP", "MCP server", "agent access to Drive/Gmail", "universal search", "give my agent Google Workspace".
---

# Google Workspace MCP servers

Google publishes **pre-built MCP (Model Context Protocol) servers** for Workspace. If you're
building an **agent** that needs to work with a user's Workspace data, these are the easy path:
connect the server, and the agent gets Workspace tools — no wrapping the REST APIs as custom
MCP tools yourself. **Prefer these over hand-rolling tools around `rest-apis`** for agent use
cases.

**In developer preview.** Access requires enrolling in the **Google Workspace Developer Preview
Program**. The server list and per-server docs live on the Workspace developer-preview page
(`developers.google.com/workspace/preview` — a preview page, so treat it as a discovery entry,
not a stable link; find the current list there).

## The servers

They **mirror the APIs**, one server per product, plus one that's genuinely new:

- **Gmail, Calendar, Drive, Docs, Sheets, Slides, People, Chat** — agent-facing tools over the
  same products as the REST APIs.
- **Universal Search** — search **across all of Workspace** from one tool (see below; this is
  the standout).

## Expect a curated subset, not full API parity

The MCP servers are **deliberately more limited than the underlying APIs, for safety.** They
expose a **curated subset of operations tailored to agent use cases**, and it's expanding —
but don't assume everything the REST API can do is available as an MCP tool. If the agent needs
an operation the MCP server doesn't expose, that's when you drop to the REST API directly
(→ `references/rest-apis.md`), accepting the extra work.

## Auth: same model as the APIs — user-owned, not agent-owned

The MCP servers use the **same auth model as the REST APIs**: **user credentials, acting on the
user's own data.** The agent operates *as the user*, on data the user owns — it is **not** an
agent-owned or service-owned store. Everything in the `auth` skill applies (user OAuth, least
scope, consent). → `references/auth.md`. The ownership model from `rest-apis` holds too: this is the user's
data, reached as the user.

## Universal Search — federated, not a local index

The Universal Search server is the one to actually change how you build. Each API already has
its own search; Universal Search lets the agent **search across all of Workspace in a single
tool.** The important guidance:

> **Prefer federated search over exporting and locally indexing Workspace data.** The instinct
> when building an agent is often to pull the user's Drive/Gmail/etc. into your own vector index
> / RAG store and search that. Don't. Search Workspace **in place**, on demand, and fetch only
> the specific items you need.

Why it's the right default:

- **Least data, least scope** (the `auth` principle): you fetch only what a query returns, when
  you need it — instead of hoarding a copy of everything, which is a broad-scope, high-risk,
  privacy-heavy design.
- **No staleness / no sync**: the source of truth stays in Workspace; you're never serving an
  out-of-date mirror or maintaining an indexing pipeline.
- **Less to build and secure**: no local index, no re-embedding, no store to protect.

So: reach for Universal Search to *find* things, then fetch the few items you actually need —
rather than building your own index over the user's Workspace.

## What composes from where

- **Auth** (user OAuth, least scope, ownership) → `references/auth.md`.
- **When the MCP subset isn't enough**, the full operation set is the REST API → `references/rest-apis.md`
  (and its per-API index).
- General MCP/agent-building mechanics (how MCP works, connecting a server to your agent) are
  Model Context Protocol basics, not Workspace-specific — this skill covers the Workspace side.

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`rest-apis`** → `references/rest-apis.md` (details under `references/rest-apis/`)
- **`auth`** → `references/auth.md` (details under `references/auth/`)
