# Services: built-in vs. advanced, and per-service traps

## Two kinds of service

**Built-in services** — `SpreadsheetApp`, `DocumentApp`, `DriveApp`, `GmailApp`,
`CalendarApp`, `SlidesApp`, `FormApp`, … Convenient, ergonomic, always available. They lag the
current REST APIs and don't expose batch endpoints.

**Advanced services** — `Sheets`, `Docs`, `Drive`, `Gmail`, `Calendar`, … Thin wrappers over
the Google REST APIs (Sheets v4, Docs v1, Drive v3, …). Always current, and they expose
`batchUpdate` / `list` for real performance. Must be **enabled** first: in the editor's
Services panel (which adds a `dependencies.enabledAdvancedServices` entry to
`appsscript.json`), and the corresponding API enabled in the Cloud project.

**Rule of thumb:** built-in for quick, simple access; advanced service when you need a current
feature the built-in lacks, or `batchUpdate` performance. Their method names and payloads
follow the **REST API**, so verify against that API's reference — not by analogy to the
built-in service. Discovery docs:

- `https://sheets.googleapis.com/$discovery/rest?version=v4`
- `https://docs.googleapis.com/$discovery/rest?version=v1`
- `https://www.googleapis.com/discovery/v1/apis/drive/v3/rest`

Advanced Drive v3 uses REST conventions, not the built-in's: `Drive.Files.create()` (not
`insert()`), and `name` (not `title`) in the resource object.

## Enums are strict — use the constant, not the string

Many methods that take an enum **reject a string literal** that happens to match. Pass the
enum constant.

```javascript
// WRONG — throws
chart.setHiddenDimensionStrategy("SHOW_ALL");

// RIGHT
chart.setHiddenDimensionStrategy(Charts.ChartHiddenDimensionStrategy.SHOW_ALL);
```

## Per-service traps worth knowing

These are real live-Apps-Script behaviors (not emulator quirks). When in doubt, the reference
for the class is authoritative — verify rather than guess.

**Sheets**
- **One filter per sheet.** `range.createFilter()` throws if a filter already exists; remove
  the existing one first (`sheet.getFilter()?.remove()`).
- `getValues` vs `getDisplayValues` — see `references/apps-script/performance.md`.
- A spreadsheet has no direct PDF export in `SpreadsheetApp`. Export via the Drive file:
  `DriveApp.getFileById(ss.getId()).getAs('application/pdf')`, or the export URL via
  `UrlFetchApp` with the OAuth token.

**Docs**
- Text styling lives on **text**, not the paragraph. To bold/format, get the text first:
  `paragraph.editAsText().setBold(start, end, true)`.
- An element has exactly one parent. To move or duplicate one, `removeFromParent()` (move) or
  `copy()` (duplicate) before inserting it elsewhere.
- One header and one footer per document section — `addHeader()` throws if one exists.
- For anything the built-in `DocumentApp` can't express, drop to the **Docs advanced service**
  `batchUpdate` (and heed the descending-index rule in `references/apps-script/performance.md`).

**Drive**
- Search with a query, don't iterate-and-filter: `DriveApp.searchFiles(query)`. Date queries
  use RFC 3339 and the v3 field names (`modifiedTime`, not `modifiedDate`).

**Utilities**
- `Utilities.formatString` uses **Java-style** format specifiers (`%s`, `%d`, `%f`) — not
  Node's `%j` etc.

**Iterators**
- `for...of` and array methods work on native JS collections. But service iterators
  (`FileIterator`, `MessageIterator`, …) are **not** native iterables — they expose their own
  `hasNext()` / `next()`. General tell: **if a returned object provides its own iterator
  methods, it can't be iterated with native ones.** Loop with `hasNext()`/`next()`, or drain
  it into an array first if you want `map`/`filter`.

```javascript
const it = DriveApp.searchFiles("mimeType = 'application/pdf'");
while (it.hasNext()) {
  const file = it.next();
  // ...
}
```
