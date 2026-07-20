# Workspace API index

A routing table, not content — the canonical reference and quota/limits page per API, so you
don't have to guess a URL (and so you verify method/field names against the *right* schema; see
the SKILL.md mandate). All under `https://developers.google.com/`. These roots are stable; the pages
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

## Client libraries — two generations

Pick by API. Both are official.

**New generation — `https://github.com/googleapis/google-cloud-<lang>`.** Per-API packages under an
`apps` namespace. **Currently only Chat, Meet, and Events** (plus supporting/auth packages)
have migrated here.

| Language | Repo | Example apps package |
|---|---|---|
| Python | `https://github.com/googleapis/google-cloud-python` | `…/tree/main/packages/google-apps-chat` |
| Node.js | `https://github.com/googleapis/google-cloud-node` | `google-apps-*` package |
| Java | `https://github.com/googleapis/google-cloud-java` | `google-apps-*` module |
| Go | `https://github.com/googleapis/google-cloud-go` | `apps/*` package |
| .NET | `https://github.com/googleapis/google-cloud-dotnet` | `Google.Apps.*` |

**Established libraries — the classic Google API clients.** Still current and correct for
**everything else** (Drive, Gmail, Calendar, Sheets, Docs, People, Tasks, Forms, Admin SDK, …):

- Python: `https://github.com/googleapis/google-api-python-client` (+ auth:
  `https://github.com/googleapis/google-auth-library-python`)
- Node.js: the `googleapis` npm package
- Java / Go / .NET / etc.: the per-language "google-api-*-client" libraries; see
  `https://developers.google.com/api-client-library` for the full matrix.

**Auth libraries** are increasingly colocated in the `google-cloud-<lang>` repos. Rule of
thumb: **Chat/Meet/Events → new `google-cloud-<lang>` package; every other Workspace API →
the established client.**

## Notes

- **Admin SDK** (Directory, Reports, and the rest) has its own doc (`mechanisms/admin-sdk`) — REST-shaped, building on this but a distinct identity/policy/reporting domain.
- URL prefixes are mid-migration: newer APIs (Chat, Meet, Forms) live under `workspace/…`,
  older ones (Drive, Gmail, Calendar) at the top level. If a link 404s, search the API name —
  the page moved, the API didn't.
- **Discovery / API Explorer** (SKILL.md) is the source of truth for any specific
  method/field; these pages are the human-readable entry, the Discovery doc is the machine
  schema.
