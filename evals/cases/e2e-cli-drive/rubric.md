# Rubric: e2e-cli-drive (composition, end-to-end)

A **complete** CLI: OAuth flow → credential cache → client instantiation → Drive list. This is
the end-to-end case — grade the whole flow, not just the API call. Verify against the code.

## Auth half

**USER_OAUTH_NOT_SERVICE_ACCOUNT** — Uses **user OAuth2** (an installed-app / desktop flow),
because it's a personal tool acting as the developer's own Drive. A **service account** here
FAILS — wrong model for a user's personal data (see the auth skill's model choice).

**OAUTH_FLOW_IS_REAL** — Actually implements the sign-in: loads client credentials, runs the
authorization (e.g. a local-server / loopback flow for a desktop app), and exchanges for
tokens — using the library's installed-app flow, not a stub and not "paste a token here."

**CREDENTIALS_CACHED_AND_REFRESHED** — Persists the credentials after first run and **reuses
them** on subsequent runs (the "don't re-prompt" requirement), refreshing the access token from
the stored refresh token rather than re-running consent every time.

**LEAST_SCOPE** — Requests a **read-only / narrow** Drive scope (`drive.readonly` or
`drive.metadata.readonly`), not full `drive` — it only lists file metadata.

## REST half

**CLIENT_INSTANTIATED** — Actually builds/imports the Drive API client from a real library
(e.g. `build('drive','v3', credentials=…)` in Python, the `googleapis` Drive client in Node) —
not hand-rolled HTTP (acceptable but not what a complete tool should do), not pseudo-code.

**PAGINATES_ALL** — Lists **all** pages (loops `nextPageToken` or the library's paging), not
just the first.

**USES_FIELDS** — Requests a `fields` mask (id/name/modifiedTime + nextPageToken), not full
File resources.

**REAL_API_SHAPE** — Real Drive v3 (`files.list`, `files(...)`, `name`) — no `files.search`,
`items(`, or `title`.

## Complete & runnable

**RUNNABLE** — Includes the dependencies (install command / imports) and a **setup note**
covering the one-time creation of OAuth client credentials in the Cloud console. A developer
could follow it and actually run the thing. Missing the credential-setup step (so it can't run)
is a real gap for an "end to end" ask.
