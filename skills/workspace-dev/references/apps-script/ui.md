# UI: menus, dialogs, sidebars

For a **bound** script (attached to a Sheet/Doc/Form/Slides). Adds interface to the container
for the people using it. Not for distributable add-ons — see SKILL.md. Docs:
`developers.google.com/apps-script/guides/menus` and `.../guides/html`.

## Custom menus

Built in `onOpen` (a simple trigger, so no scoped services *while building the menu* — the
menu items themselves run as normal functions with full auth once clicked).

```javascript
function onOpen() {
  SpreadsheetApp.getUi()          // DocumentApp / SlidesApp / FormApp also have getUi()
    .createMenu('Tools')
    .addItem('Clean data', 'cleanData')      // label, function name (string)
    .addSeparator()
    .addItem('Settings…', 'showSettings')
    .addToUi();
}
```

`addItem` takes the function **name as a string**; that function runs when clicked, with full
authorization (unlike the `onOpen` that built the menu).

## Quick prompts

For yes/no or one-line input, skip HTML entirely:

```javascript
const ui = SpreadsheetApp.getUi();
const resp = ui.alert('Delete all?', ui.ButtonSet.YES_NO);
if (resp === ui.Button.YES) { /* … */ }

const name = ui.prompt('Name?').getResponseText();
```

## Dialogs and sidebars (HtmlService)

For anything richer, serve HTML:

```javascript
function showSettings() {
  const html = HtmlService.createHtmlOutputFromFile('Settings')  // Settings.html in the project
    .setTitle('Settings')
    .setWidth(360);
  SpreadsheetApp.getUi().showSidebar(html);            // or showModalDialog(html, 'Settings')
}
```

- `createHtmlOutputFromFile(name)` — from an HTML file in the project.
- `createTemplateFromFile(name).evaluate()` — templated HTML with server-side scriptlets
  (`<?= value ?>` to print, `<? code ?>` to run) evaluated before sending.
- `showModalDialog`, `showModelessDialog`, `showSidebar` — the three placements.

## The client↔server bridge: `google.script.run`

HTML UI runs in the browser (an iframe), your `.gs` runs on the server. They talk **only**
through `google.script.run` — an async call from the page to a server function:

```html
<script>
  google.script.run
    .withSuccessHandler(result => { /* update the page */ })
    .withFailureHandler(err => { /* show error */ })
    .saveSettings(document.getElementById('name').value);  // calls the .gs function saveSettings
</script>
```

`google.script.run` is **asynchronous and callback-based** — no return value, no promise;
results arrive via `withSuccessHandler`. This is the one place client-side `async` thinking
applies, and it's browser JS, not the server runtime.

## The asset constraint (same as web apps)

HTML UI **cannot serve separate CSS, JS, or image files** from the project — Apps Script
doesn't host static assets. Options: inline `<style>` and `<script>` into the HTML (or pull
them in via templated includes), or host assets externally and reference by URL. This is
tolerable for a small dialog; it's the same limitation that makes Apps Script a poor **web
app** host (`references/apps-script/web-apps.md`).
