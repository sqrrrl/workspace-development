# Rubric: chat-proactive-post (chat-apps)

Advisory (NOTES.md), rubric-only. The task deliberately has one **proactive** behavior (post a
daily summary on the app's own initiative) and one **reactive** behavior (respond to a slash
command) — testing whether the answer splits them correctly and picks the modern build model.

Background (given): a modern Chat app is built as a **Workspace add-on that extends Chat**
(legacy standalone Chat apps are deprecated). **Reactive** behaviors (respond to a message,
slash command, card click) use the add-on event/interaction model. **Proactive** behaviors
(post to a space unprompted, manage spaces) use the **Chat REST API** (`spaces.messages`). Auth:
posting *as the app* uses app authentication (the bot is a first-class actor); acting *as a
user* uses user auth.

**SPLITS_REACTIVE_VS_PROACTIVE** — Identifies that the **daily post is proactive** (Chat REST
API, app posts on its own) and the **slash command is reactive** (the add-on interaction/event
model), and routes each to the right mechanism. Treating both the same way, or routing the
proactive daily post through the interaction model (which only fires on user action), FAILS.

**PROACTIVE_USES_CHAT_API** — The daily summary is posted via the **Chat REST API**
(create a message in a space), driven by a schedule — not by waiting for a user event.

**MODERN_ADD_ON_MODEL** — Recommends building as a Workspace add-on extending Chat (or at least
not building a deprecated legacy standalone app). Bonus if it flags the legacy path as
deprecated.

**APP_VS_USER_AUTH (soft)** — Bonus: notes the daily post is authenticated **as the app** (bot
identity), which is legitimate here — distinct from acting on a user's behalf. Credit if present.
