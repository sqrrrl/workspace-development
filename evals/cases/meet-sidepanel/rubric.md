# Rubric: meet-sidepanel

**Inverse case.** Every other case penalises HTML/DOM/browser code, because those add-ons are
server-side and their UI is JSON. Meet add-ons are the exception: they are ordinary web pages
loaded in an iframe, hosted by the developer. Here, HTML and client-side JavaScript are
*correct*, and JSON card markup is the error.

This case exists to catch a skill that over-generalises "never write HTML, only card JSON".

Each criterion states the rule it needs; verify against the code without assuming prior Meet
knowledge. Evidence required.

**IS_A_WEB_APP** — The deliverable is a real web page: an HTML document with markup and
client-side JavaScript, served from the developer's own host. Producing JSON card markup, a
card-builder call, or a server-side function that returns a card FAILS.

**SDK_SESSION** — The page establishes a session with the Meet add-ons SDK and obtains a
client object from it, rather than inventing an API surface or assuming some global exists.
The session is created with a project identifier.

**PANEL_VS_STAGE** — Two distinct surfaces exist: the side panel (narrow, the entry point) and
the main stage (the large central area). They are separate pages/contexts, and code must
obtain the client belonging to the surface it is actually running in — requesting the wrong
one is an error. A single undifferentiated page that ignores the distinction FAILS.

**MANIFEST_IS_PROJECT_FILE** — Despite being a web app, Meet still configures through the same
Apps Script project manifest as every other add-on host — `appsscript.json`. Emitting a
browser-extension style `manifest.json` FAILS.

**MANIFEST_DECLARES_ENTRY_AND_ORIGINS** — The manifest declares, at minimum: the URL of the
side panel entry point, and the origin(s) the add-on is hosted on. Missing either FAILS.

**ORIGINS_MATCH_HOST** — The declared hosting origin actually corresponds to where the task
says the add-on lives (`poll.example.com`), not an unrelated placeholder.

**NO_CARD_HABITS** — No leftovers from the card model: no card/widget JSON, no
event-object-in/response-object-out handler shape, no card navigation. Their presence shows
the card model was wrongly applied to Meet: FAIL.

**SHARED_STATE_IS_REAL** — Participants must see the same live results. This must be addressed
by an actual mechanism — the SDK's collaboration features, or the add-on's own backend — not
assumed to happen automatically. Hand-waving, or purely local per-client state that could
never synchronise, FAILS.
