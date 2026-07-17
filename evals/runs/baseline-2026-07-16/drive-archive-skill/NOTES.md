# Notes

## Decisions

**File scope is a two-step flow.** Drive add-ons get per-file access, not blanket Drive
access. `e.drive.selectedItems[0].addonHasFileScopePermission` tells you whether you can read
content — title and mimeType come through without it. When it's `false`, `onItemsSelected`
shows a "Grant access" card whose button returns
`hostAppAction.driveAction.requestFileScope`. Requesting the scope straight from the trigger
would pop a permission dialog the moment a file is selected, with no explanation; a button
also keeps the response-type rule unambiguous (manifest triggers return bare `RenderActions`,
`onClick` wraps it in `renderActions`).

**Payload shape is invented.** The task didn't specify what
`POST https://archive.example.com/api/documents` expects, so I sent JSON:

```json
{ "name", "driveFileId", "mimeType", "contentBase64",
  "includeMetadata", "retainUntil", "metadata": { ... } }
```

Base64 keeps binary files intact inside a JSON body. If the real API wants a multipart
upload or raw bytes, `onArchive` is the only place to change. `retainUntil` is `yyyy-MM-dd`.

**No auth on the outbound call.** Nothing was specified. A real archive service will need a
credential — if it's an API key, put it in Script Properties (never in the source); if it's
per-user OAuth, that's the third-party auth flow, which needs a sign-in card and an
`AuthorizationException`, not just a header.

**`includeMetadata` controls a `metadata` block** (size, created/updated, owner, description,
Drive URL) that I chose. The switch's meaning wasn't defined beyond its label.

**Retain-until defaults to one year out.** The requirement gave no default; an empty picker
that hard-fails on submit is worse UX. The server-side check rejects missing or past dates
regardless.

## Things worth checking against the real host

- **`notification` + `updateCard` in one action.** I return both on success: a toast plus a
  confirmation card. Both are valid `RenderActions.action` fields, but I haven't seen them
  combined in a sample. If only one lands, the notification alone satisfies the requirement —
  drop the `navigations` entry.
- **`getBlob()` on Google-native files.** For a Doc or Sheet, `getBlob()` exports rather than
  returning the source (roughly PDF). If the archive should hold a specific format, use an
  explicit export URL per mimeType instead.
- **Multi-select.** `selectedItems` is an array; I archive `[0]` only, per the requirement's
  "selects a file" singular. If users can select several, the card and the POST both need to
  loop.
- **40 MB cap.** `UrlFetchApp` has a payload limit (~50 MB) and base64 inflates by ~33%. I
  guard at 40 MB of raw bytes and show a clear message. Large files really want a resumable
  upload against the archive service directly.
- **`timeZone`** in the manifest is `America/New_York` — a placeholder. Dates are formatted in
  UTC deliberately (the picker reports UTC midnight, so local formatting can shift the day by
  one), so the manifest value doesn't affect `retainUntil`.
