---
name: workspace-dev
description: Start here for building on or integrating with Google Workspace when you're not sure which approach or skill applies — a router from what you're building to the right mechanism skill, plus the "is Workspace even the right tool?" steers. Use at the start of any Google Workspace developer task to choose the approach. Triggers on "build on Google Workspace", "integrate with Workspace", "which Google API/add-on", "Workspace app", "extend Gmail/Drive/Docs/Calendar/Chat", "not sure how to build".
requires: [rest-apis, auth, admin-sdk, workspace-add-ons, apps-script, editor-add-ons, chat-apps, drive-integrations, events-notifications, mcp-servers, marketplace-publishing]
---

# Building on Google Workspace — start here

A router: figure out **what you're building**, go to the skill that owns it, and — first — check
you're not about to use the wrong tool. Skills are sliced by **mechanism, not product**: "Drive"
isn't a skill; what you're *doing* with Drive is.

## Which skill?

| You're… | Skill |
|---|---|
| Calling Google APIs (Drive, Gmail, Calendar, Sheets, Docs, …) from a backend | `rest-apis` (+ `auth`) |
| Choosing an auth model / wiring OAuth / using a service account | `auth` |
| Managing a Workspace **domain** — users, groups, OUs, roles, audit/usage reports | `admin-sdk` |
| Adding **UI** to Gmail, Calendar, Drive, Docs/Sheets/Slides, Chat, or Meet | `workspace-add-ons` |
| Scripting/automating Sheets/Docs; Sheets **custom functions**; small trigger jobs | `apps-script` |
| An add-on needing **editor context** (cursor/selection), editor menus, or custom fns | `editor-add-ons` |
| A Google **Chat** app / bot | `chat-apps` |
| Wiring your app into Drive's **Open with / New** menu, or embedding a file **Picker** | `drive-integrations` |
| Getting **notified** when Workspace data changes | `events-notifications` |
| Giving an **AI agent** access to a user's Workspace | `mcp-servers` |
| **Publishing** an add-on/app to the Marketplace | `marketplace-publishing` |

Two foundations most others build on — **`auth`** (whose data, who consents) and **`rest-apis`**
(shared REST mechanics). Reach for the specific skill; it points back to these as needed.

## The product isn't the skill — the mechanism is

Pick by what you're *building*, not the product name. "Drive," for instance, spans several:

- Call the Drive API → `rest-apis`
- Open-with / New menu, or a file Picker → `drive-integrations`
- A Drive sidebar / contextual panel → `workspace-add-ons`
- React to Drive changes → `events-notifications`
- Give an agent Drive access → `mcp-servers`

Gmail, Calendar, Docs, Chat split the same way. One product, several mechanisms.

## First, the wrong-tool steers

The most valuable judgment up front is *not* building the wrong thing. Each is detailed in its
skill — but flag it before you start:

- **Customer-facing, high-volume, or latency-sensitive app in Apps Script** — usually the wrong
  tool; say so up front rather than building it and pretending it fits. → `apps-script`.
- **A service account that "owns" user data** — not how Workspace works; all Workspace data is
  **user-owned**, and a service account can only collaborate on what it's granted. → `rest-apis`,
  `auth`.
- **Domain-wide delegation to skip building a consent flow** — the nuclear option, for the wrong
  reason. Enterprise "act as any user" only. → `auth`.
- **DWD to call the Admin SDK** — wrong tool; grant the service account an admin role and it
  calls as itself. → `admin-sdk`.
- **Exporting/indexing a user's Workspace into your own store for an agent** — prefer **federated
  search in place**; fetch only what a query returns. → `mcp-servers`.
- **A legacy standalone Chat app, or a new editor add-on** — prefer the modern Workspace add-on.
  → `chat-apps`, `editor-add-ons`.
- **Inventing a method/field/endpoint that "should" exist** — verify against the Discovery doc /
  reference first; sometimes the API genuinely doesn't cover it. → `rest-apis`, `apps-script`.

## How the skills compose

Skills reference each other instead of duplicating. Common chains:

- Any REST surface → `rest-apis` → `auth`.
- `admin-sdk`, `events-notifications`, `mcp-servers` → `rest-apis` + `auth`.
- `chat-apps`, `drive-integrations` → `workspace-add-ons` (+ `auth`).
- `editor-add-ons` → `apps-script` + `workspace-add-ons`.
- `marketplace-publishing` → `auth` (scope minimization at ship time).

Install a mechanism skill and follow its pointers; you don't need to hold all of this at once.
