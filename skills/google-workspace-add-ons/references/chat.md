
# Google Chat apps

An app that lives in Google Chat — responds to messages, posts cards, runs slash commands, opens
dialogs, and manages spaces. **Start with the approach, because there are two and one is legacy.**

## Build it as a Workspace add-on (the modern path)

A modern interactive Chat app is a **Google Workspace add-on that extends Chat** — the model
documented across these docs. **If you're building the reactive app, read `hosts/chat`
before writing code** — the build mechanics live there and are easy to get wrong: dispatch on
`e.chat.type` (not by reading fields directly), **in-place card updates via `modifyOperations`
with `id`s on the elements you mutate** (not a full-card `UPDATE_MESSAGE` rebuild), dialog
open/close round-trips, `chatDataAction` message actions, and the external Cloud-console config
(`addOns.chat` in the manifest is empty).

**Legacy standalone Chat apps are deprecated** — the older model (a Chat app defined purely
through the Chat API/Cloud console, outside the add-on framework) is superseded by the add-on
approach (which also gets Marketplace distribution). **For new work, build the add-on.** For
existing apps there's a migration/convert path: `https://developers.google.com/workspace/chat/migrate-apps`,
`.../chat/convert`.

(Also current: **Cards v1 is deprecated — use Cards v2**; and Apps Script Chat trigger names
changed, e.g. `onAddToSpace` → `onAddedToSpace`.)

## Reactive vs. proactive — the split that decides which API you touch

| Mode | What | Surface |
|---|---|---|
| **Reactive** | respond to an interaction — message, card click, slash command, added to a space | the **add-on event/interaction model** → `hosts/chat` |
| **Proactive** | act on the app's own initiative — post to a space, create a space, manage members, update a message later | the **Chat REST API** (`spaces.messages`, `spaces`, `spaces.members`) → the Chat REST API |

A slash command is reactive. A nightly digest into a space, or managing memberships, is proactive
and goes through the Chat API. Many apps do both.

## Auth: the app is a first-class actor

Chat is one of the few places where authenticating **as the app itself** is normal — the app has
its own bot identity in the space and posts **as the app**. Two modes:

- **App authentication** (service account / app credentials) — the app acts as itself: post as
  the bot, manage spaces it's in. This is *not* the discouraged "service account owns user data"
  pattern from the auth model (least scope); here the app is a legitimate distinct actor.
- **User authentication** — act **on behalf of a user** (create a space as the user, read what a
  user can see). Standard user OAuth.

Pick per operation: posting as the bot → app auth; acting as the user → user auth. Details:
`https://developers.google.com/workspace/chat/authenticate-authorize`, and → the auth model (least scope). Chat REST mechanics
(pagination, fields, errors; Chat is on the new `google-apps-chat` client) → the Chat REST API.

## Where to look things up

| Need | URL |
|---|---|
| Chat apps overview / REST reference | `https://developers.google.com/workspace/chat/overview`, `.../api/reference/rest` |
| Create a message (proactive) | `https://developers.google.com/workspace/chat/api/guides/v1/messages/create` |
| Auth (app vs user) | `https://developers.google.com/workspace/chat/authenticate-authorize` |
| Migrate / convert legacy app | `https://developers.google.com/workspace/chat/migrate-apps` |
| Building the add-on (cards, events, dialogs) | → `hosts/chat` |
