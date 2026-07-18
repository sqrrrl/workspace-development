---
name: mcp-servers
description: Google Workspace MCP servers — pre-built Model Context Protocol servers that give an AI agent access to Gmail, Calendar, Drive, Docs, Sheets, Slides, People, Chat, and a Universal Search across Workspace. Use when building an agent that needs Workspace access, rather than wrapping the REST APIs as custom tools. Triggers on "Workspace MCP", "MCP server", "agent access to Drive/Gmail", "universal search", "give my agent Google Workspace".
---

# Google Workspace MCP servers

Google publishes **pre-built MCP (Model Context Protocol) servers** for Workspace. For an
**agent** that needs a user's Workspace data, these are the easy path: connect the server and
the agent gets Workspace tools — no wrapping the REST APIs as custom MCP tools yourself.
**Prefer these over hand-rolling tools around `rest-apis`** for agent use cases.

**In developer preview** — access requires the **Google Workspace Developer Preview Program**.
The server list and per-server docs live on the preview page
(`developers.google.com/workspace/preview` — a preview page, so treat it as a discovery entry,
not a stable link).

## The servers

They **mirror the APIs**, one per product, plus one that's new:

- **Gmail, Calendar, Drive, Docs, Sheets, Slides, People, Chat** — agent-facing tools over the
  same products as the REST APIs.
- **Universal Search** — search **across all of Workspace** from one tool (below; the standout).

## Expect a curated subset, not full API parity

The MCP servers are **deliberately more limited than the underlying APIs, for safety** — a
curated subset of operations tailored to agent use, expanding over time. Don't assume everything
the REST API can do is an MCP tool. When the agent needs an operation the server doesn't expose,
drop to the REST API directly (→ `references/rest-apis.md`), accepting the extra work.

## Auth: same model as the APIs — user-owned, not agent-owned

The MCP servers use the **same auth model as the REST APIs**: **user credentials, acting on the
user's own data.** The agent operates *as the user*, on data the user owns — not an agent-owned
or service-owned store. Everything in `auth` applies (user OAuth, least scope, consent), as does
the ownership model from `rest-apis`.

## Universal Search — federated, not a local index

The one that should change how you build. Each API has its own search; Universal Search lets the
agent **search across all of Workspace in a single tool.**

> **Prefer federated search over exporting and locally indexing Workspace data.** The instinct
> is to pull the user's Drive/Gmail into your own vector index / RAG store and search that.
> Don't. Search Workspace **in place**, on demand, and fetch only the items you need.

Why it's the right default:

- **Least data, least scope** (the `auth` principle) — you fetch only what a query returns, not
  a hoarded copy of everything (broad-scope, high-risk, privacy-heavy).
- **No staleness / no sync** — the source of truth stays in Workspace; no out-of-date mirror, no
  indexing pipeline.
- **Less to build and secure** — no local index, no re-embedding, no store to protect.

## What composes from where

- **Auth** (user OAuth, least scope, ownership) → `references/auth.md`.
- **When the MCP subset isn't enough**, the full operation set is the REST API → `references/rest-apis.md`.
- General MCP/agent mechanics (how MCP works, connecting a server) are Model Context Protocol
  basics, not Workspace-specific — this skill covers the Workspace side.

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`rest-apis`** → `references/rest-apis.md` (details under `references/rest-apis/`)
- **`auth`** → `references/auth.md` (details under `references/auth/`)
