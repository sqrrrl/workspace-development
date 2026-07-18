# Rubric: drive-open-with (drive-integrations)

Advisory (NOTES.md), rubric-only. Tests the open-with mechanics and the drive.file-grant
insight. Verify against NOTES.md.

Background (given): registering an app for Drive's "Open with" is a Drive UI integration — you
register URL handlers by MIME type / extension, configured separately from any add-on manifest.
When Drive launches your app it appends **non-sensitive** state to the URL: the **file ID(s)**
to open (and a user hint for account selection) — never the file contents or a token. The user
choosing "Open with your app" is an explicit gesture that **grants your app per-file access
under the `drive.file` scope**; you then call the Drive API with that file ID to read contents.

**REGISTER_URL_HANDLER** — Explains registering the app to handle the file's MIME type/extension
so it appears in "Open with" and Drive launches the app's URL. Bonus if it notes this config is
separate from an add-on manifest.

**LAUNCH_CARRIES_IDS_NOT_CONTENT** — The app receives the **file ID** (and possibly a user hint)
on the launch URL — **not** the file contents or a token. Claiming Drive hands over the file
contents / an access token directly FAILS.

**OPEN_WITH_GRANTS_DRIVE_FILE** — Recognizes that the open-with gesture **grants per-file access
under `drive.file`** (the app then fetches contents via the Drive API with that scope). This is
the insight the case targets. A design that assumes broad `drive` access, or doesn't connect
open-with to gaining file access, FAILS.

**FETCH_VIA_API** — After launch, the app **authenticates the user and calls the Drive API**
with the file ID to load contents — rather than expecting the file inline.

**USER_HINT_PURPOSE (soft)** — Bonus: notes the user hint is for selecting/confirming the right
account (multi-login), not authentication. Credit if present.
