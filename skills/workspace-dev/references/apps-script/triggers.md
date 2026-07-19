# Triggers

Triggers are what make Apps Script useful for automation: your function runs when something
happens, with no server to keep up. Docs: `developers.google.com/apps-script/guides/triggers`.

## Simple vs. installable — the distinction that trips people

**Simple triggers** — special function *names* the platform calls automatically. `onOpen`,
`onEdit`, `onSelectionChange` (in a container), and `doGet` / `doPost` (web apps). No setup.

> **The catch: simple triggers run with almost no authorization.** They **cannot call any
> service that needs the user's auth** — no `GmailApp`, no `UrlFetchApp`, no writing to
> another file. A simple `onEdit` that tries to send mail silently does nothing. If your
> handler needs a scoped service, you need an *installable* trigger.

**Installable triggers** — you register them (via the editor's Triggers UI, or
`ScriptApp.newTrigger(...)`). They run with full authorization, so they can call any service.
This is what you use for real work.

```javascript
// Time-driven: run every day at ~2am
ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(2).create();

// On form submit (form's linked Sheet)
ScriptApp.newTrigger('onSubmit').forSpreadsheet(ss).onFormSubmit().create();

// On edit, with full auth (unlike the simple onEdit)
ScriptApp.newTrigger('handleEdit').forSpreadsheet(ss).onEdit().create();
```

An installable trigger runs as **whoever created it**, not the person who caused the event.

## The trigger types you'll actually use

- **Time-driven** — cron-like. The backbone of scheduled automation and of chunking a long
  job across the 6-minute limit (see `references/apps-script/performance.md`).
- **On form submit** — fires when a Google Form is submitted. Note there are **two flavors**:
  bound to the *Form* (event has the form response) or bound to the linked *Sheet* (event has
  the row values). Pick the one whose event payload you actually want.
- **On edit / on change** — spreadsheet edits. `onEdit` fires for user edits; `onChange` for
  structural changes. Use the *installable* versions if you need scoped services.
- **On open** — `onOpen` builds custom menus (see `references/apps-script/ui.md`); it's a simple trigger, so it
  can't call scoped services while building the menu.

## The event object

Trigger functions receive an event object; **its shape depends on the trigger**. For an edit:

```javascript
function handleEdit(e) {
  const range = e.range;          // the edited Range
  const value = e.value;          // new value (single-cell edits)
  const old   = e.oldValue;       // previous value
  const sheet = e.range.getSheet();
}
```

Fields are omitted when not applicable — guard with optional chaining. The exact fields per
trigger type are in the triggers guide; verify rather than assume a field exists.

## Limits

Triggers count against quota: a cap on total trigger runtime per day, a limit on triggers per
script, and the per-execution time limit still applies. Time-driven triggers are scheduled
"around" the requested time, not to the second. Numbers are in the quotas doc (`auth-and-
quotas.md`) and change — don't hardcode expectations.
