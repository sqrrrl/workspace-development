# Custom functions in Sheets

A custom function is a normal Apps Script function called from a cell like a built-in:
`=MYFUNC(A1:A10)`. One of the highest-value uses of Apps Script, with rules that surprise
people. Docs: `developers.google.com/apps-script/guides/sheets/functions`.

## The hard rules

**No services that touch personal data.** A custom function never prompts for authorization,
so it can only call services that don't access personal data. The rule of thumb: if a service
needs the user's OAuth grant, it's out. In practice — **not allowed:** `GmailApp`,
`CalendarApp`, `DriveApp`, opening *other* spreadsheets, writing to the current one.
**Allowed:** `UrlFetchApp`, `Utilities`, `CacheService`, `LockService`, `PropertiesService`
(owner data), `Maps`, `LanguageApp`, `Jdbc`, `XmlService`, and read-only access to the current
spreadsheet. (`UrlFetchApp` *is* fine — it doesn't touch personal Google data.) The tell:
`You do not have permission to call X` means that service needs auth and can't be used here —
move to a menu action or trigger.

**Return a value; cause no side effects.** It must `return` something, and must not try to
change the sheet, send anything, or mutate external state. The engine may cache and re-run it
freely, so it has to be deterministic in its inputs.

**Arguments and return arrive as values or 2D arrays — this is a performance lever.** When
called with a range, the argument is a **2D array**, and if you return a 2D array it fills that
many cells. So write the function to accept a *range* and return an array, rather than making
the user call it once per cell:

```javascript
/**
 * Uppercases each cell in the input range.
 * @param {A1:A10} range The values to transform.
 * @return The uppercased values.
 * @customfunction
 */
function UPPER_RANGE(range) {
  // range is [[v],[v],…]; return the same shape
  return range.map(row => row.map(v => String(v).toUpperCase()));
}
```

`=UPPER_RANGE(A1:A10)` runs **once** and spills 10 results. `=UPPER_RANGE(A1)` per row runs 10
times. Same reason as everywhere else: fewer crossings (see `references/apps-script/performance.md`).

**`@customfunction` in JSDoc** makes the name appear in Sheets' autocomplete. Without it the
function still works but won't be suggested.

## Gotchas

- **Slow custom functions block the sheet.** They run on recalculation; an expensive one over
  many cells makes the spreadsheet sluggish. Keep them cheap, and prefer the range-in/array-out
  shape.
- **Naming** — the cell name is the function name, case-insensitive. Avoid names that collide
  with built-in functions.
- **No auth means no live data by default.** "Custom function that fetches from an API" runs
  into the no-`UrlFetchApp` restriction in most contexts — if you need live external data,
  pull it on a trigger into the sheet and have the custom function read cells, or use a menu
  action instead.
