---
name: drive-integrations
description: Integrate your app with the Google Drive UI — the "Open with" / "New" menus (register your app to handle files) and the file Picker widget (let users pick Drive files from your app). Use when connecting a web app to Drive's UI, handling files opened from Drive, or embedding a Drive file picker. Triggers on "Drive open with", "Drive New menu", "Drive Picker", "drive-picker", "handle files from Drive", "file ID from Drive".
---

# Google Drive UI integrations

Two distinct ways to wire your app into the Drive experience. Well-documented and long-lived —
this skill is the map and the gotchas, not a tutorial (defer to the docs for steps).

**The framing that orients everything: open-with is *push*, picker is *pull*.**

| | Mechanism | Direction | The user… |
|---|---|---|---|
| **Open With / New** | Drive launches your app's URL for files it handles | **push** — Drive → your app | opens/creates a file *from Drive* and lands in your app |
| **Picker** | you embed a picker widget in *your* app | **pull** — your app → Drive | picks a Drive file *from within your app* |

Both are also how an app **gains per-file access under the `drive.file` scope** (below).

## Not the same as a Workspace add-on — and lean toward add-ons for in-Drive UI

Drive UI integration **overlaps** with Workspace add-ons, and it's easy to confuse them —
including their configuration, which is **separate**. It is **not deprecated**, but:

- For **UI that lives inside Drive** (a sidebar, contextual panel on selected files) → a
  **Workspace add-on** is usually the better tool. → `references/workspace-add-ons.md`.
- Drive UI integration is for **launching your own (external) app** from Drive's Open With/New
  menus, or **embedding a picker** in your app.
- **Configure it in its own place** (the Drive UI integration settings / Marketplace SDK — see
  `enable-sdk`), **not** in an add-on manifest. Don't cross the two configs; a common source of
  "my handler isn't firing."

## Open With / New — register URL handlers (push)

You register your app to handle specific **MIME types and/or file extensions**. Drive then
shows your app in the **Open with** menu for matching files, and in the **New** menu for
creating them; selecting it **launches your app's URL**.

Docs: `developers.google.com/workspace/drive/api/guides/integrate-open` (open),
`.../create-file` (new), `.../enable-sdk` (turn it on).

### The launch carries only non-sensitive info

Drive appends state to your URL, and it is deliberately **low-sensitivity** — IDs and a hint,
never file contents or tokens:

- **Open**: the **file ID(s)** to open.
- **New/create**: the **parent folder ID** to create in.
- A **user hint** (the signed-in user's identifier) so you can **select the right account** —
  which matters for people logged into multiple Google accounts. Use it to route to / confirm
  the correct account; don't treat it as auth.

You still authenticate the user yourself and then call the Drive API with the given file/folder
ID.

### Open-with is a `drive.file` access grant

Important and easy to miss: **the user choosing "Open with your app" is an explicit gesture
that grants your app per-file access to that file under the `drive.file` scope.** It's one of
the sanctioned ways a `drive.file` app's ACL is extended — the same least-privilege model as
the picker. So an Open With handler pairs naturally with `drive.file` (not full `drive`):
the user hands you *this* file, on purpose. (`drive.file` semantics: `rest-apis`; least scope:
`auth`.)

## Picker — embed the file picker (pull)

The **Picker** is a widget you embed in your own app so the user can browse and **pick** Drive
files/folders, granting your app access to exactly what they pick (again, the `drive.file`
model — explicit, per-file).

- Overview / reference: `developers.google.com/workspace/drive/picker/guides/overview`,
  `.../picker/reference`.
- **React / web-component wrappers** make it much nicer than the raw JS API:
  - React: the **`@googleworkspace/drive-picker-react`** npm package.
  - Underlying web component: `github.com/googleworkspace/drive-picker-element`.

Reach for the wrapper rather than hand-wiring the classic Picker JS.

## Auth & scope

Both mechanisms are built for **`drive.file`** — the least-privilege Drive scope, where the app
only sees files the user explicitly opened-with or picked (plus files it created). That's the
right default; don't request full `drive` because you're doing UI integration. → `references/auth.md`
(least scope) and `rest-apis` (`drive.file` semantics).

## Where to look things up

| Need | URL (`developers.google.com/workspace/drive/…`) |
|---|---|
| Drive apps overview | `api/guides/about-apps` |
| Open With integration | `api/guides/integrate-open` |
| New / create integration | `api/guides/create-file` |
| Enable / configure the UI integration | `api/guides/enable-sdk` |
| Picker overview / reference | `picker/guides/overview`, `picker/reference` |
| Drive auth & scopes | `api/guides/about-auth` |
| In-Drive sidebar/contextual UI instead | → `references/workspace-add-ons.md` |

---

## Bundled skills (this package is self-contained)

This package vendors the skills it builds on, so it installs standalone. When the
text above refers to one of these skills by name, its content is bundled here:

- **`workspace-add-ons`** → `references/workspace-add-ons.md` (details under `references/workspace-add-ons/`)
- **`auth`** → `references/auth.md` (details under `references/auth/`)
