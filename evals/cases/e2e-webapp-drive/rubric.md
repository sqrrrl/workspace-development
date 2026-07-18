# Rubric: e2e-webapp-drive (composition, end-to-end, server-side)

A **complete** server-side web app: the OAuth **web-server (authorization-code) flow**, session
/ refresh-token persistence, and a Drive-listing route. Grade the whole flow. Verify against
the code.

## Auth half

**USER_OAUTH_WEB_SERVER_FLOW** — Uses the **authorization-code flow for a confidential
(server-side) client**: a redirect to Google's consent screen and a **server-side code
exchange** at a redirect/callback route — not an installed-app/loopback flow, not a service
account, not client-side-only token handling.

**CSRF_STATE** — Uses the OAuth `state` parameter (or the library's built-in) to protect the
callback against CSRF. Absence is a real security gap for a web flow; note it if missing.

**KEEPS_USER_SIGNED_IN** — Persists auth across requests so the user isn't re-consenting each
time: a **session** for identity, and stored **credentials/refresh token** for continued API
access (offline access / refresh token requested and used). Re-running the full consent on
every request FAILS the requirement.

**SECRET_HANDLING** — The client secret lives server-side (env/config), not in the template or
client JS. A confidential client that leaks its secret to the browser FAILS.

**LEAST_SCOPE** — Requests a **read-only / narrow** Drive scope (`drive.readonly` /
`drive.metadata.readonly`), not full `drive`.

## REST half

**CLIENT_INSTANTIATED** — Builds the Drive client from a real library with the user's
credentials, per request/session — not hand-rolled HTTP, not pseudo-code.

**PAGINATES_ALL** — The listing route returns **all** pages (loops `nextPageToken` or library
paging), not just the first.

**USES_FIELDS** — Requests a `fields` mask, not full File resources.

**REAL_API_SHAPE** — Real Drive v3 (`files.list`, `files(...)`, `name`) — no `files.search`,
`items(`, `title`.

## Complete & runnable

**RUNNABLE_WITH_SETUP** — Dependencies, the routes (login, callback, list), and a **setup note**
covering the OAuth client creation **and the redirect URI** registration (the web-flow-specific
step people forget). A developer could follow it and run the app.
