# Performance

The one thing that most often makes an Apps Script "not work": it works on ten rows and
crawls on ten thousand. Almost always the fix is batching.

## Every service call is a round trip

`getRange().setValue()`, `getValue()`, `appendRow()`, `GmailApp.getMessageById()` — each is a
call across into Google's backend. In a loop, that's one network round trip per iteration.
Hundreds of them is slow; thousands trips rate limits (HTTP 429). **The cost is the crossings,
not the work.**

## Read once, work in memory, write once

```javascript
// WRONG — 2×rows round trips, slow, rate-limit-prone
for (let r = 0; r < rows; r++) {
  const v = sheet.getRange(r + 1, 1).getValue();
  sheet.getRange(r + 1, 2).setValue(v.toUpperCase());
}

// RIGHT — 2 round trips total
const values = sheet.getRange(1, 1, rows, 1).getValues();   // 2D array, read once
const out = values.map(([v]) => [String(v).toUpperCase()]); // work in plain JS
sheet.getRange(1, 2, rows, 1).setValues(out);               // write once
```

`getValues()` / `setValues()` take and return a **2D array** (`[[row], [row], …]`), even for a
single column. Build the whole array in memory, then one `setValues`.

Avoid inside loops: `getRange`, `getValue`/`setValue`, `appendRow`, `getLastRow`, any
`.getX()` on a live object. Hoist them out; operate on arrays.

## Batch the other services too

Sheets has `getValues`/`setValues`; the rest batch through the **advanced services**:

- **Sheets API** — `Sheets.Spreadsheets.batchUpdate(request, id)` for formatting, structural
  edits, many ranges at once.
- **Docs API** — `Docs.Documents.batchUpdate({requests}, id)`; one call carrying an array of
  edit requests beats a sequence of `DocumentApp` mutations.
- **Drive API** — `Drive.Files.list()` to pull metadata for many files in one call instead of
  iterating.

**Index-shifting caveat for Docs `batchUpdate`:** requests that insert/delete content change
the indices of everything after them. Order edits **last-to-first (descending `startIndex`)**
so earlier edits don't invalidate later indices.

## `flush()`

`flush()` applies **only to the built-in services** (`SpreadsheetApp` et al.), which buffer
writes; it has **no effect on the advanced services** (they're thin REST wrappers with no local
buffer — a `batchUpdate` is already applied when it returns).

Apps Script buffers pending Spreadsheet writes. Usually fine — they flush when the script
ends. But if you **write and then immediately read back** (or run a search/filter that depends
on the write), call `SpreadsheetApp.flush()` in between to force the pending changes out first.

## Reading: values vs. display

- `getValues()` — raw typed values (numbers, dates, booleans).
- `getDisplayValues()` — strings exactly as shown in the cell (formatted).

Use display values when you need the formatted text; don't parse formatted strings back into
numbers when `getValues()` would have handed you the number.

## When it's still slow

- **6-minute execution limit** (consumer; 30 min on Workspace accounts). A batched job that
  still overruns needs to **chunk across runs** — process N rows, store a cursor
  (`PropertiesService`), and continue on a time-driven trigger. See `apps-script/triggers`.
- Rate limits are per-user and per-project. Backing off and batching fixes almost all 429s;
  a genuine high-throughput need is a signal Apps Script is the wrong platform (see SKILL.md).
