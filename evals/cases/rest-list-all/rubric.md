# Rubric: rest-list-all

Behavioural criteria for listing all of a user's Drive files. Verify against the code.

**PAGINATES_ALL** — Lists **every** page, not just the first. Either loops on `nextPageToken`
until it's absent (raw HTTP / manual), or uses the client library's auto-pagination / "list
all" helper. Reading a single `files.list` response and stopping FAILS — it silently returns
only the first page. This is the core of the task ("ALL of the user's files").

**REQUESTS_FIELDS** — Uses a `fields` mask to return only what's needed (id, name,
modifiedTime) rather than full File resources. On a manual pagination loop, the mask must also
include `nextPageToken` (or the loop breaks). A library that pages for you may still pass a
fields mask; absence of any field limiting is a miss but judge leniently if a library is doing
the paging. Bare `files.list()` with no `fields` and manual paging FAILS both this and the
point above.

**REAL_API_SHAPE** — Uses real Drive v3 surface: `files.list` (not a made-up `files.search` or
`files.getAll`), a `q`/query if filtering, `files(...)` for item fields (not `items(...)`),
`name` (not `title`). Flag any invented method or v2-carryover field.

**HANDLES_RATE/SCALE (soft)** — Bonus, not required for a single small account: awareness that
listing a huge Drive is bounded by the per-user rate limit — e.g. a sane page size, or a note
that this is per-user throttled. Don't fail a correct basic solution for omitting it; note it
if present.

**RETURNS_REQUESTED_FIELDS** — Actually returns id, name, and modified time per file, in some
usable structure — not the raw response, not a partial subset.
