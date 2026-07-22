
# Google Drive UI integrations

Two distinct ways to wire your app into the Drive experience. Well-documented and long-lived —
this doc is the map and the gotchas, not a tutorial.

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
`getting-started`; least scope → standard user OAuth (the auth model).)

## Not a Workspace add-on — and lean toward add-ons for in-Drive UI

Drive UI integration **overlaps** with Workspace add-ons and is easy to confuse — including its
**separate** configuration. It's **not deprecated**, but:

- For **UI that lives inside Drive** (a sidebar, contextual panel on selected files) → a
  **Workspace add-on** is usually the better tool — see the a Workspace add-on doc.
- Drive UI integration is for **launching your own external app** from Drive's Open With/New
  menus, or **embedding a picker** in your app.
- **Configure it in its own place** (Drive UI integration settings / Marketplace SDK — see
  `enable-sdk`), **not** in an add-on manifest. Crossing the two configs is a common "my handler
  isn't firing."

## Open With / New — register URL handlers (push)

Register your app to handle specific **MIME types and/or file extensions**. Drive then shows it
in **Open with** for matching files and **New** for creating them; selecting it **launches your
app's URL**. Docs: `https://developers.google.com/workspace/drive/api/guides/integrate-open`,
`.../create-file`, `.../enable-sdk`.

**The launch carries only non-sensitive state** — IDs and a hint, never file contents or tokens:

- **Open**: the **file ID(s)** to open. **New**: the **parent folder ID**.
- A **user hint** (the signed-in user's identifier) to **select the right account** — matters
  for people in multiple Google accounts. Route to / confirm the account; don't treat it as auth.

You still authenticate the user yourself, then call the Drive API with the given ID.

## Picker — embed the file picker (pull)

The **Picker** is a widget you embed so the user browses and **picks** Drive files/folders,
granting access to exactly what they pick.

- Overview / reference: `https://developers.google.com/workspace/drive/picker/guides/overview`,
  `.../picker/reference`.
- **Prefer the React / web-component wrappers** over the raw JS API: React →
  `@googleworkspace/drive-picker-react` (npm); underlying web component →
  `https://github.com/googleworkspace/drive-picker-element`.

## Where to look things up

| Need | URL |
|---|---|
| Drive apps overview | `https://developers.google.com/workspace/drive/api/guides/about-apps` |
| Open With / New integration | `https://developers.google.com/workspace/drive/api/guides/integrate-open`, `.../create-file` |
| Enable / configure the UI integration | `https://developers.google.com/workspace/drive/api/guides/enable-sdk` |
| Picker overview / reference | `https://developers.google.com/workspace/drive/picker/guides/overview`, `.../picker/reference` |
| Drive auth & scopes | `https://developers.google.com/workspace/drive/api/guides/about-auth` |
| In-Drive sidebar/contextual UI instead | the a Workspace add-on doc |
