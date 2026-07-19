# Partial response: the `fields` parameter

By default the API returns the **full** resource. A `fields` mask restricts the response to
what you name. It's the highest-impact habit in REST usage — smaller payloads are faster,
cheaper on quota, and less to parse. **Send `fields` on every call.**

## Syntax

- **Top-level fields**, comma-separated: `fields=id,name,mimeType`
- **Nested fields** in parentheses: `fields=owners(displayName,emailAddress)`
- **Collection items** wrap the item fields in the collection name — this is the shape people
  get wrong on list calls:

```
# a list method returns { nextPageToken, files: [ {…}, … ] }
fields=nextPageToken, files(id, name, modifiedTime)
#      ^ don't forget this          ^ item fields go inside files(...)
```

- `*` means "everything at this level"; combine, e.g. `fields=files(*)`.

## Gotchas

- **Wrong path → HTTP 400**, not a silent ignore. The mask is validated against the resource
  schema server-side. Verify field names against Discovery (SKILL.md mandate) — a fake field
  in a mask fails the whole request.
- **On list methods, omitting `nextPageToken` from the mask breaks pagination** — you stop
  getting the token and silently process only page one. See `references/rest-apis/pagination.md`.
- The mask names **response** fields (the resource schema), which are not always the same as
  **request** field names or query parameters. Mask against what comes back.
- Nesting must match the real structure — `owners(email)` fails if the field is
  `owners(emailAddress)`. Again: check the schema, don't guess.

## Why it matters more than it looks

Combined with a sane `pageSize`, `fields` is most of what keeps you under the per-user quota
(`references/rest-apis/quotas.md`): the quota cost and the latency both scale with how much you pull back, so not
over-fetching is the cheapest optimization available. Many "the API is slow / I'm hitting
limits" problems are just missing `fields`.
