---
name: google-workspace-add-ons
description: Build Workspace add-ons, Studio custom steps, and Chat apps — server-side code returning JSON-defined Card UI inside Gmail, Calendar, Drive, the Editors, Meet, Chat, and Workspace Studio; plus editor add-ons (cursor/selection features). Start here for UI that lives inside a Workspace app. Use for in-product add-on/card UI; NOT for backend REST calls (Workspace REST skill), general Sheets/Docs automation (apps-script skill), or taking an add-on to public launch (Workspace publishing skill). Triggers on "Workspace add-on", "CardService", "Card JSON", "Gmail/Calendar/Drive add-on", "Workspace Studio", "Chat app", "editor add-on", "onVerifyOauthGrant".
---

# Workspace add-ons

Extend Gmail, Calendar, Drive, the Editors, Chat, and Workspace Studio with **server-side** code
that returns JSON-defined UI the host renders natively (web *and* mobile). Nothing runs in the
user's browser — **except Meet**. Read `model` first.

## Cross-cutting mandates

- **UI is Card JSON, not HTML/CSS/JS.** Models default to Chrome-extension shape; don't. No DOM,
  `window`, or `document` — it's cards rendered by the host. → `model`, `cards`.
- **Meet is the exception — read `hosts/meet` FIRST if building for Meet.** It's an iframe web app;
  most add-on rules (server-side, card UI) do **not** apply there.
- **Choose the runtime deliberately** — Apps Script vs self-hosted HTTP; same manifest/cards/events,
  only `runFunction`'s value differs. → `runtime`.
- **Public docs win; the RPC reference is the schema source of truth.** `/apps-script/manifest/*`
  and `/apps-script/reference/*` lag and show deprecated fields. → `model`.

## I want to… → load these docs

| I want to… | Load |
|---|---|
| **A Gmail / Calendar / Drive / Editor add-on** | `model`, `cards`, then `hosts/gmail` / `hosts/calendar` / `hosts/drive-editors`; `confusables`, `gotchas` as needed |
| **Build for Google Meet** | `hosts/meet` **first** — iframe web app, most rules don't apply |
| **A Workspace Studio custom step** | `model`, then `hosts/studio-model`, `hosts/studio-inputs`, `hosts/studio-cards`, `hosts/studio-design`, `hosts/studio-resources` |
| **A Chat app / agent UI** | `chat` (reactive add-on → `hosts/chat`; proactive posting → the Chat REST API), then `hosts/chat` |
| **Editor features on the user's selection/cursor** | `editor-addons` (when/why), then the Apps Script `Ui` / editor services (apps-script skill) for the how |

## Reference map

Docs live under `references/` — load on demand (e.g. `references/model.md`, `references/hosts/gmail.md`).

- **`schema.d.ts`** — the full add-on **wire schema** as neutral TypeScript types (events,
  responses, workflow/host actions, cards). **Exact field names live here — look them up, don't
  invent.** The RPC reference documents card widgets but is silent/stale on most response, event,
  and workflow shapes; this fills that gap (stop-gap — prefer the RPC ref where it exists).
- `model` — the mental model + mandates; read first.
- `cards` — card JSON, encoding (Color float 0–1; int64 as string), the response-type table.
- `runtime` — Apps Script vs HTTP, token validation, the not-Node rules on the Apps Script runtime.
- `authorization` — Google scopes, third-party sign-in, which auth prompt/card to return.
- `confusables` — nearly-identical names that live in different places.
- `gotchas` — failure modes worth checking before you ship.
- `hosts/*` — per-host specifics: `gmail`, `calendar`, `drive-editors`, `meet`, `chat`, and Studio
  (`studio-model`, `studio-cards`, `studio-inputs`, `studio-design`, `studio-resources`).
- `editor-addons` — the older Docs/Sheets/Slides model: when it's still right (cursor/selection, menus, custom functions).
- `chat` — reactive (add-on) vs proactive (Chat REST API); app-vs-user auth.

The Apps Script runtime details (services, `HtmlService`, editor services) are the apps-script
skill's domain; authentication model and least-scope guidance are the auth skill's; proactive Chat
posting and Drive picker/open-with are REST-API concerns. Taking an add-on to **public** launch
(OAuth verification, CASA, Marketplace review) is a separate, optional concern — internal-only
add-ons skip it entirely.
