---
name: google-workspace-development
description: Build on or integrate with Google Workspace — REST APIs (Drive, Gmail, Calendar, Sheets, Docs, …), add-ons and Workspace Studio, Apps Script, Chat apps, the Admin SDK, auth/OAuth, change notifications, MCP servers for agents, and Marketplace publishing. Start here for any Google Workspace developer task to pick the approach and load the right reference. Triggers on "Google Workspace", "Workspace add-on", "Google API", "Apps Script", "Gmail/Drive/Calendar/Sheets/Docs API", "CardService", "OAuth for Google", "service account", "Chat app", "Admin SDK", "Workspace MCP", "publish add-on".
---

# Building on Google Workspace

This skill is a **router**. Find what you're trying to do below, then read the handful of
reference docs it points to — don't load everything. Work is sliced by **mechanism, not
product**: "Drive" isn't one topic; what you're *doing* with Drive is.

Each reference doc does three things and nothing more: gets you on the same page conceptually,
links straight to the authoritative Google reference (it does **not** reproduce the docs), and
flags what trips everyone up. Read the principles first — they're short and apply everywhere.

## Cross-cutting principles — true across all of Workspace

- **Don't invent API.** Method names, fields, and `fields`-mask paths follow tidy patterns, so
  fake ones generate easily. Verify against the Discovery doc / reference before use — and
  sometimes the API genuinely doesn't cover a thing. → `rest/getting-started`, `apps-script/runtime`.
- **Workspace data is user-owned.** A service account can't *own* it — only collaborate on what
  it's granted, or impersonate a user. Designs where "my app owns the data" are wrong. → `auth/model`.
- **Least scope, always.** Request the narrowest scopes; sensitive/restricted ones trigger a
  Google verification/security review before you can ship publicly. → `auth/scopes`.
- **Scale across users, not within one.** The per-user rate limit is far lower than the project
  quota and can't be raised by buying more quota. → `rest/scaling`.

## I want to… → load these docs

Find the closest row. Most real tasks combine a few — load the union; docs cross-reference each
other by these same paths.

| I want to… | Load (in order) |
|---|---|
| **Read or write Workspace data** (files, emails, events, sheets, docs) from my app or backend | `auth/model`, `rest/getting-started`, then the mechanic docs your code hits (`rest/pagination`, `rest/fields`, `rest/errors`, `rest/scaling`); `rest/api-index` for the specific product |
| **Put my app's UI inside a Workspace app** — a panel in Gmail, Calendar, Drive, or Docs/Sheets/Slides | `addons/model`, `addons/cards`, then the host doc (`addons/hosts/gmail`, `addons/hosts/calendar`, `addons/hosts/drive-editors`); `addons/confusables`, `addons/gotchas` as needed |
| **Build for Google Meet** (in-meeting side panel / activity) | `addons/hosts/meet` **first** — it's an iframe web app; most add-on rules don't apply |
| **Create a custom step/action in Workspace Studio** | `addons/model`, then `addons/hosts/studio-model`, `addons/hosts/studio-inputs`, `addons/hosts/studio-cards`, `addons/hosts/studio-design`, `addons/hosts/studio-resources` |
| **Let users chat with my app or agent** in Google Chat | `mechanisms/chat` (reactive add-on UI → `addons/hosts/chat`; proactive posting → `rest/*`), `auth/model` |
| **Give an AI agent access to a user's Workspace** | `mechanisms/mcp-servers`, `auth/model` — REST APIs (`rest/*`) as the fallback when the MCP tool subset falls short |
| **Automate Sheets/Docs, or add spreadsheet custom functions** | `apps-script/runtime`, then `apps-script/performance`, `services`, `triggers`, `custom-functions`, `ui` as needed |
| **Add editor features that act on the user's selection/cursor** | `mechanisms/editor-addons`, `apps-script/ui`, `apps-script/custom-functions` |
| **Let users open or pick Drive files from my app** | `mechanisms/drive-ui`, `auth/model` (the `drive.file` grant) |
| **React when Workspace data changes** (notifications, sync) | `mechanisms/change-notifications`, `rest/*` (the delta), `auth/model` |
| **Build tools for Workspace admins** (users, groups, OUs, audit/usage) | `mechanisms/admin-sdk`, `auth/service-accounts` (the admin-role model) |
| **Access many users' data at enterprise scale** (backup, security, e-discovery, DLP) | `auth/service-accounts` (domain-wide delegation is legitimate here), `rest/scaling` (the per-user ceiling), `rest/*` |
| **Handle Google auth** — pick a model, wire OAuth, use a service account | `auth/model`, then `auth/scopes`, `auth/oauth-flows`, `auth/service-accounts` |
| **Ship an add-on/app to the Marketplace** | `mechanisms/publishing`, `auth/scopes` (minimize scopes to shrink review) |

## Reference map

Everything under `references/`. Load on demand per the table above.

- **`auth/`** — `model` (the 3 models + ownership), `scopes` (least-scope, verification),
  `oauth-flows` (client types, PKCE, token storage), `service-accounts` (collaborator vs DWD)
- **`rest/`** — `getting-started` (enable-API, don't-invent, client libs), `pagination`,
  `fields`, `errors`, `batching`, `scaling` (per-user ceiling), `api-index` (per-product links)
- **`apps-script/`** — `runtime` (V8-not-Node, the auth win, wrong-tool steer), `performance`,
  `services`, `triggers`, `custom-functions`, `ui`
- **`addons/`** — `model`, `runtime` (Apps Script vs HTTP), `cards` (JSON, encoding, response
  types), `confusables`, `gotchas`
- **`addons/hosts/`** — `gmail`, `calendar`, `drive-editors`, `meet`, `chat`, and Studio as
  `studio-model`, `studio-inputs`, `studio-cards`, `studio-design`, `studio-resources`
- **`mechanisms/`** — `chat`, `drive-ui`, `editor-addons`, `admin-sdk`, `change-notifications`,
  `mcp-servers`, `publishing`
