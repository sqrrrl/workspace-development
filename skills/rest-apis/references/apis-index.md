# Workspace API index

A routing table, not content — the canonical reference and quota/limits page per API, so you
don't have to guess a URL (and so you verify method/field names against the *right* schema; see
the SKILL.md mandate). All under `developers.google.com/`. These roots are stable; the pages
under them move, so treat these as entry points and follow the live nav.

| API | Reference | Quota / limits |
|---|---|---|
| **Drive** | `drive/api/reference/rest` | `drive/api/guides/limits` |
| **Gmail** | `gmail/api/reference/rest` | `gmail/api/reference/quota` |
| **Calendar** | `calendar/api/v3/reference` | `calendar/api/guides/quota` |
| **Sheets** | `sheets/api/reference/rest` | `sheets/api/limits` |
| **Docs** | `docs/api/reference/rest` | `docs/api/limits` |
| **Slides** | `slides/api/reference/rest` | `slides/api/limits` |
| **People (contacts/profiles)** | `people/api/rest` | on the reference pages |
| **Tasks** | `tasks/reference/rest` | on the reference pages |
| **Forms** | `workspace/forms/api/reference/rest` | on the reference pages |
| **Chat** | `workspace/chat/api/reference/rest` | on the reference pages |
| **Meet** | `workspace/meet/api/reference/rest` | on the reference pages |
| **Admin SDK — Directory** | `admin-sdk/directory/reference/rest` | on the reference pages |
| **Admin SDK — Reports** | `admin-sdk/reports/reference/rest` | on the reference pages |

Notes:

- **Admin SDK** (Directory, Reports, and the rest) has its own skill — it's REST-shaped, so it
  builds on this one but the identity/policy/reporting domain is distinct. → `admin-sdk`.
- URL prefixes are mid-migration: newer APIs (Chat, Meet, Forms) live under `workspace/…`,
  older ones (Drive, Gmail, Calendar) at the top level. If a link 404s, search the API name —
  the page moved, the API didn't.
- **Discovery / API Explorer** (SKILL.md) is the source of truth for any specific
  method/field; these pages are the human-readable entry, the Discovery doc is the machine
  schema.
