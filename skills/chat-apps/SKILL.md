---
name: chat-apps
description: Build Google Chat apps — interactive apps in Chat spaces (slash commands, cards, dialogs, message posting, space/membership management). Use when building a Chat bot/app, responding to Chat events, or posting to Chat spaces via the API. Triggers on "Google Chat app", "Chat bot", "slash command", "Chat API", "post to a space", "chat webhook", "spaces.messages".
---

# Google Chat apps

An app that lives in Google Chat — responds to messages, posts cards, runs slash commands, opens
dialogs, and manages spaces. **Start with the approach, because there are two and one is legacy.**

## Build it as a Workspace add-on (the modern path)

A modern interactive Chat app is a **Google Workspace add-on that extends Chat** — the model this
skill set already documents. → `references/workspace-add-ons/hosts/chat.md` for the build: Chat
configuration is external (Cloud console, not the manifest — `addOns.chat` is empty), the
event/interaction payloads, cards, dialogs, `modifyOperations` for in-place updates, and
`chatDataAction` message actions.

**Legacy standalone Chat apps are deprecated** — the older model (a Chat app defined purely
through the Chat API/Cloud console, outside the add-on framework) is superseded by the add-on
approach (which also gets Marketplace distribution). **For new work, build the add-on.** For
existing apps there's a migration/convert path: `developers.google.com/workspace/chat/migrate-apps`,
`.../chat/convert`.

(Also current: **Cards v1 is deprecated — use Cards v2**; and Apps Script Chat trigger names
changed, e.g. `onAddToSpace` → `onAddedToSpace`.)

## Reactive vs. proactive — the split that decides which API you touch

| Mode | What | Surface |
|---|---|---|
| **Reactive** | respond to an interaction — message, card click, slash command, added to a space | the **add-on event/interaction model** → `references/workspace-add-ons/hosts/chat.md` |
| **Proactive** | act on the app's own initiative — post to a space, create a space, manage members, update a message later | the **Chat REST API** (`spaces.messages`, `spaces`, `spaces.members`) → `references/rest-apis.md` |

A slash command is reactive. A nightly digest into a space, or managing memberships, is proactive
and goes through the Chat API. Many apps do both.

## Auth: the app is a first-class actor

Chat is one of the few places where authenticating **as the app itself** is normal — the app has
its own bot identity in the space and posts **as the app**. Two modes:

- **App authentication** (service account / app credentials) — the app acts as itself: post as
  the bot, manage spaces it's in. This is *not* the discouraged "service account owns user data"
  pattern from `auth`; here the app is a legitimate distinct actor.
- **User authentication** — act **on behalf of a user** (create a space as the user, read what a
  user can see). Standard user OAuth.

Pick per operation: posting as the bot → app auth; acting as the user → user auth. Details:
`developers.google.com/workspace/chat/authenticate-authorize`, and → `references/auth.md`. Chat REST mechanics
(pagination, fields, errors; Chat is on the new `google-apps-chat` client) → `references/rest-apis.md`.

## Where to look things up

| Need | URL |
|---|---|
| Chat apps overview / REST reference | `developers.google.com/workspace/chat/overview`, `.../api/reference/rest` |
| Create a message (proactive) | `developers.google.com/workspace/chat/api/guides/v1/messages/create` |
| Auth (app vs user) | `developers.google.com/workspace/chat/authenticate-authorize` |
| Migrate / convert legacy app | `developers.google.com/workspace/chat/migrate-apps` |
| Building the add-on (cards, events, dialogs) | → `references/workspace-add-ons/hosts/chat.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`workspace-add-ons`** → `references/workspace-add-ons.md` (details under `references/workspace-add-ons/`)
- **`auth`** → `references/auth.md` (details under `references/auth/`)
- **`rest-apis`** → `references/rest-apis.md` (details under `references/rest-apis/`)
