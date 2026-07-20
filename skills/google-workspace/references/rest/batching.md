# Batching — two different things, one of them dead

"Batch" is used for two unrelated ideas in the Google APIs. Conflating them is the trap.

## 1. `batchUpdate` methods — alive, preferred

Some APIs expose a **`batchUpdate`** method that applies **many edits to one resource in a
single call**: `spreadsheets.batchUpdate` (Sheets), `documents.batchUpdate` (Docs),
`presentations.batchUpdate` (Slides). You send an array of request objects; the server applies
them atomically-ish in order.

This is the **performance path for editing** — the REST analog of "don't mutate cell by cell."
One `batchUpdate` with 500 requests beats 500 individual calls on latency, quota, and
consistency. Reach for it whenever you're making multiple edits to a document/spreadsheet.

**Index-shifting caveat (Docs especially):** requests that insert or delete content shift the
indices of everything after them. Order edits **last-to-first (descending index)** so earlier
edits don't invalidate the indices of later ones.

## 2. HTTP batch (bundling unrelated requests) — the global endpoint is gone

The other "batch" bundles **N independent HTTP requests** into one multipart HTTP request. The
**global endpoint `www.googleapis.com/batch` was deprecated and decommissioned (2020).**
Per-API batch endpoints (`www.googleapis.com/batch/<api>/<version>`) still exist but are
legacy, and heterogeneous batching there is discouraged.

**Modern guidance: just issue concurrent requests.** The platform is built for parallel
traffic (SKILL.md "How it scales") — fire your independent calls concurrently and handle their
responses, rather than reaching for an HTTP batch wrapper. You still respect the per-user rate
limit either way (concurrency doesn't dodge it), so concurrency + backoff is the pattern.

## Which do I want?

- **Editing one document/spreadsheet, multiple changes** → `batchUpdate` (option 1). Yes.
- **Many independent operations** (fetch 100 files' metadata, touch 50 calendars) → **concurrent
  requests** (not option 2). Combine with `fields` and backoff.
- **Reaching for `www.googleapis.com/batch`** → stop; it's gone.
