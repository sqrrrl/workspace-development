---
name: drive-integrations
description: Integrate your app with the Google Drive UI — the "Open with" / "New" menus (register your app to handle files) and the file Picker widget (let users pick Drive files from your app). Use when connecting a web app to Drive's UI, handling files opened from Drive, or embedding a Drive file picker. Triggers on "Drive open with", "Drive New menu", "Drive Picker", "drive-picker", "handle files from Drive", "file ID from Drive".
---

# Google Drive UI integrations

Two distinct ways to wire your app into the Drive experience. Well-documented and long-lived —
this skill is the map and the gotchas, not a tutorial.

**The framing that orients everything: open-with is *push*, picker is *pull*.**

| | Mechanism | Direction | The user… |
|---|---|---|---|
| **Open With / New** | Drive launches your app's URL for files it handles | **push** — Drive → your app | opens/creates a file *from Drive* and lands in your app |
| **Picker** | you embed a picker widget in *your* app | **pull** — your app → Drive | picks a Drive file *from within your app* |

Both are also how an app **gains per-file access under `drive.file`** — the least-privilege
Drive scope, where the app only sees files the user explicitly opened-with or picked (plus files
it created). That's the right default; **don't request full `drive` because you're doing UI
integration.** The user's gesture (open-with, or pick) is the sanctioned way a `drive.file`
app's ACL is extended — they hand you *this* file, on purpose. (`drive.file` semantics →
`rest-apis`; least scope → `references/auth.md`.)

## Not a Workspace add-on — and lean toward add-ons for in-Drive UI

Drive UI integration **overlaps** with Workspace add-ons and is easy to confuse — including its
**separate** configuration. It's **not deprecated**, but:

- For **UI that lives inside Drive** (a sidebar, contextual panel on selected files) → a
  **Workspace add-on** is usually the better tool. → `references/workspace-add-ons.md`.
- Drive UI integration is for **launching your own external app** from Drive's Open With/New
  menus, or **embedding a picker** in your app.
- **Configure it in its own place** (Drive UI integration settings / Marketplace SDK — see
  `enable-sdk`), **not** in an add-on manifest. Crossing the two configs is a common "my handler
  isn't firing."

## Open With / New — register URL handlers (push)

Register your app to handle specific **MIME types and/or file extensions**. Drive then shows it
in **Open with** for matching files and **New** for creating them; selecting it **launches your
app's URL**. Docs: `developers.google.com/workspace/drive/api/guides/integrate-open`,
`.../create-file`, `.../enable-sdk`.

**The launch carries only non-sensitive state** — IDs and a hint, never file contents or tokens:

- **Open**: the **file ID(s)** to open. **New**: the **parent folder ID**.
- A **user hint** (the signed-in user's identifier) to **select the right account** — matters
  for people in multiple Google accounts. Route to / confirm the account; don't treat it as auth.

You still authenticate the user yourself, then call the Drive API with the given ID.

## Picker — embed the file picker (pull)

The **Picker** is a widget you embed so the user browses and **picks** Drive files/folders,
granting access to exactly what they pick.

- Overview / reference: `developers.google.com/workspace/drive/picker/guides/overview`,
  `.../picker/reference`.
- **Prefer the React / web-component wrappers** over the raw JS API: React →
  `@googleworkspace/drive-picker-react` (npm); underlying web component →
  `github.com/googleworkspace/drive-picker-element`.

## Where to look things up

| Need | URL (`developers.google.com/workspace/drive/…`) |
|---|---|
| Drive apps overview | `api/guides/about-apps` |
| Open With / New integration | `api/guides/integrate-open`, `api/guides/create-file` |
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
