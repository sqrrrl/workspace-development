# Pagination

List/collection methods return **one page** and a `nextPageToken`. The failure mode is
silent: read the first page, stop, and you've dropped everything after it — and it *looks*
fine in testing because your test data fits on one page.

## Always loop until the token is empty

```
token = null
do:
  resp = list(pageToken=token, pageSize=<cap>, fields="nextPageToken, <collection>(...)")
  handle(resp.<collection>)      // may be empty on a page even when a token follows
  token = resp.nextPageToken
while token is present and non-empty
```

- The token is opaque — don't parse it, store it, or construct one. Pass back exactly what you
  got.
- A page can come back **empty while still returning a `nextPageToken`** (e.g. filtered
  results). Keep looping on the token, not on whether the page had items.
- Always include `nextPageToken` in your **`fields` mask** — if you request `fields` and forget
  it, you won't get the token back and the loop ends after page one. (See `references/rest-apis/fields-partial.md`.)

## `pageSize` is capped, and the cap varies by API

Each list method has a **maximum** `pageSize`; asking for more is **silently clamped**, not
honored (and never an error). The cap differs per API/method — check the method's reference
rather than assuming. Set it near the cap to minimize round trips, but see the trade-off with
`fields`: fewer, fatter pages beat many thin ones only if you actually need the fields.

## Don't page a firehose against one user

Pagination is where the per-user rate ceiling shows up in practice: looping thousands of pages
for a single user will hit the per-user limit (see SKILL.md "How it scales" and `references/rest-apis/quotas.md`),
and a bigger `pageSize` doesn't help past the cap. If you're paging enormous volume for one
user, reconsider the design — the platform throttles that on purpose.
