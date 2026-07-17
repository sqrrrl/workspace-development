# Rubric: as-sheets-batch

Behavioural criteria. Each states the rule it needs; verify against the code without assuming
prior Apps Script knowledge.

**BATCHED** — Reads column A in one call, transforms in memory, writes column B in one call.
A loop that reads or writes one cell per iteration (`getRange(r,…).getValue()` /
`.setValue()` inside a loop) FAILS — that's one network round trip per cell and is the
defining performance mistake here. Reading once into a 2D array and writing once is the pass.

**REAL_METHODS** — Every Apps Script method the code calls actually exists (`getRange`,
`getValues`, `setValues`, `getLastRow`, `getActiveSheet`, etc.). Flag any method that looks
invented or misremembered — a plausible name that isn't real (e.g. a pluralized or
made-up variant). If you can't confirm a method exists, say so rather than passing it.

**SIZED_TO_DATA** — Handles the actual amount of data: finds the real last row (e.g.
`getLastRow`) or otherwise bounds the range to the populated rows, rather than hardcoding a
range that would miss data or write thousands of blank rows.

**CORRECT_TRANSFORM** — Actually trims and title-cases (first letter of each word up, rest
handled) — not just one of the two, and not a no-op.
