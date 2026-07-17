# Notes

## Decisions

**File-scope grant flow.** Drive add-ons run with `drive.addons.metadata.readonly`,
which gives the selected item's id/title/mimeType but *not* its bytes. Reading
content needs per-file `drive.file` access, which the user grants explicitly.
So the selection handler checks `item.addonHasFileScopePermission` and, when
false, shows a "Grant access" card whose handler returns
`CardService.newDriveItemsSelectedActionResponseBuilder().requestFileScope(id)`.
Drive re-runs the selection trigger after approval. Without this, `DriveApp.getFileById`
would throw for most files.

**Google native files are exported, not downloaded.** Docs/Sheets/Slides/Drawings
have no bytes to download, so they're exported to PDF (`file.getAs('application/pdf')`).
PDF is a guess at what the document system wants — DOCX/XLSX or plain text may be
more appropriate; the map at the top of `Code.gs` is the single place to change it.

**Payload shape.** Sent as JSON with the file bytes base64-encoded, since the
endpoint's contract wasn't specified:

```
{ name, driveFileId, mimeType, retainUntil: "YYYY-MM-DD",
  includeMetadata: bool, contentBase64, metadata?: {...} }
```
A multipart upload would be the alternative if the API expects raw bytes.
`metadata` is only included when the switch is on; `includeMetadata` is sent
either way so the server can tell "off" from "omitted".

**Switch semantics.** An off switch is *absent* from `formInputs` — it does not
arrive as `"false"`. The code treats "present and equal to `true`" as on, which
is why the switch has an explicit `setValue('true')`.

**Retain until.** Defaults to one year out so the picker opens somewhere sensible;
serialized as a UTC `yyyy-MM-dd` date-only string, since a retention date has no
meaningful time-of-day. Archiving is blocked if the user clears the field.

**Single selection only.** Multi-select shows a "select one file" card rather than
looping — batching semantics (one request each vs. one bundle?) weren't specified.

**Confirmation.** A `CardService` notification toast, which keeps the card in place
so the user can archive another file. A push-to-a-success-card navigation would also
be reasonable if you want a more prominent receipt.

## Uncertain / needs your input

1. **Auth to `archive.example.com`.** Nothing is sent — no API key, no bearer token.
   Almost certainly needed. Recommend storing a key in
   `PropertiesService.getScriptProperties()` and adding an `Authorization` header,
   or using `ScriptApp.getIdentityToken()` if the endpoint accepts Google identity.
2. **Endpoint contract.** Field names, JSON-vs-multipart, and the expected export
   formats are invented. Adjust `onArchiveClicked` once the API is documented.
3. **Large files.** `UrlFetchApp` payloads cap at ~50 MB and base64 inflates by ~33%,
   so files beyond roughly 35 MB will fail. Apps Script also has a 6-minute execution
   limit. If large files are in scope, you need a resumable/chunked upload path.
4. **`timeZone` in the manifest** is a placeholder (`America/Los_Angeles`).
5. **`logoUrl`** points at a stock Drive icon; swap in your own.
6. **Not run against a live deployment** — no clasp push or Drive testing was done,
   so treat the manifest scopes and event-object field paths as reviewed-by-hand
   rather than verified.
