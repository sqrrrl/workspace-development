---
name: chat-apps
description: Build Google Chat apps — interactive apps in Chat spaces (slash commands, cards, dialogs, message posting, space/membership management). Use when building a Chat bot/app, responding to Chat events, or posting to Chat spaces via the API. Triggers on "Google Chat app", "Chat bot", "slash command", "Chat API", "post to a space", "chat webhook", "spaces.messages".
---

# Google Chat apps

An app that lives in Google Chat — responds to messages, posts cards, runs slash commands,
opens dialogs, and manages what happens in spaces.

**Start with the approach, because there are two and one is legacy.**

## Build it as a Workspace add-on (the modern path)

A modern interactive Chat app is a **Google Workspace add-on that extends Chat.** That's the
model this skill set already documents:

- **→ `references/workspace-add-ons/hosts/chat.md`** for the actual build: how Chat
  configuration is external (Cloud console, not the manifest — `addOns.chat` is empty), the
  event/interaction payloads, cards, dialogs, `modifyOperations` for in-place updates, and the
  `chatDataAction` message actions.

**Legacy standalone Chat apps are deprecated.** The older model — a Chat app defined purely
through the Chat API/Cloud console, outside the add-on framework — is being superseded by the
add-on approach (which also gets you Marketplace distribution alongside Gmail/Calendar/Docs).
**For new work, build the add-on.** For existing apps, there's a migration/convert path:

- Migrate: `developers.google.com/workspace/chat/migrate-apps`
- Convert an interactive Chat app to an add-on: `developers.google.com/workspace/add-ons/chat/convert`

(Also current: **Cards v1 is deprecated — use Cards v2**; and Apps Script Chat trigger names
changed, e.g. `onAddToSpace` → `onAddedToSpace`. Check the release notes.)

## Reactive vs. proactive — the split that decides which API you touch

Chat apps do two different things, and they use different surfaces:

| Mode | What | Surface |
|---|---|---|
| **Reactive** | respond to an interaction — a message, a card click, a slash command, being added to a space | the **add-on event/interaction model** → `references/workspace-add-ons/hosts/chat.md` |
| **Proactive** | act on the app's own initiative — post a message to a space, create a space, add/remove members, update a message later | the **Chat REST API** (`spaces.messages`, `spaces`, `spaces.members`) → `references/rest-apis.md` for the mechanics |

Responding to a user's slash command is reactive. Sending a nightly digest into a space, or
managing memberships, is proactive and goes through the Chat API. Many real apps do both.

## Auth: the app is a first-class actor

Chat is one of the few places where authenticating **as the app itself** is normal and correct
— the app has its own bot identity in the space and posts **as the app**. Two modes:

- **App authentication** (a service account / app credentials) — the app acts as itself: post
  as the bot, manage spaces it's in. This is *not* the discouraged "service account owns user
  data" pattern from `auth`; here the app is a legitimate distinct actor.
- **User authentication** — act **on behalf of a user** (e.g. create a space as the user, or
  read what a user can see). Standard user OAuth.

Pick per operation: posting as the bot → app auth; doing something as the user → user auth.
Details: `developers.google.com/workspace/chat/authenticate-authorize`, and → the `auth` skill.

## What composes from where

Nothing here re-teaches those pieces:

- **Cards, dialogs, events, in-place updates** → `references/workspace-add-ons/hosts/chat.md`.
- **Chat REST API mechanics** (pagination, fields, errors, quotas, libraries — Chat is on the
  new `google-apps-chat` client) → `references/rest-apis.md`.
- **Auth model** → `references/auth.md`.

This skill's own content is just: build the add-on (not a legacy app), know reactive vs.
proactive, and pick app vs. user auth.

## Where to look things up

| Need | URL |
|---|---|
| Chat apps overview | `developers.google.com/workspace/chat/overview` |
| Chat REST API reference | `developers.google.com/workspace/chat/api/reference/rest` |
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
