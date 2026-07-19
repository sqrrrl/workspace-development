# Web apps

Apps Script can publish an HTTP endpoint that returns a web page. **Read this section mostly to
talk someone out of it.** Docs: `developers.google.com/apps-script/guides/web`.

## Usually: don't

Apps Script is a poor web-app host, for reasons that don't go away:

- **It can't serve static assets.** No separate CSS, JS, or image files — everything is inlined
  into the HTML or hosted elsewhere and referenced by URL. Real front-ends don't work this way.
- **Tight execution limits and quotas** (see `references/apps-script/auth-and-quotas.md`) — not built for sustained
  traffic.
- The page runs **sandboxed in a nested iframe**, which constrains routing, navigation, and
  anything expecting a normal same-origin browser environment.
- No real routing, no SPA framework story, cold-ish starts.

For anything customer-facing, multi-page, asset-heavy, or performance-sensitive, **a platform
built for web apps is the right answer** — and the honest recommendation. Apps Script's one
genuine edge (free Workspace auth) rarely outweighs the rest for a real web app.

## When it's actually justified

A narrow band: an **internal** tool, a quick form-over-data, a webhook receiver, or a small
utility for your own domain — where the free auth to the user's Workspace data is the whole
point and the UI is trivial. If that's the case, here's the shape.

## The shape

```javascript
// GET → return a page. POST → doPost(e). One entry point each.
function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')   // or createTemplateFromFile(...).evaluate()
    .setTitle('My Tool');
}

// For raw data instead of HTML (JSON APIs, webhooks):
function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

- `e` carries the request: `e.parameter` (query/form fields), `e.postData.contents` (raw body).
- HTML UI talks to the server via **`google.script.run`**, same as dialogs — see `references/apps-script/ui.md`.

## Deployment choices that change behavior

When you deploy as a web app you choose two things that matter:

- **Execute as** — *you* (the developer; every request runs with your auth and your data) or
  *the user accessing* (each visitor's own auth). "Execute as me" is what makes a shared
  internal tool work without every user authorizing; it also means every action runs as *you*,
  so guard it.
- **Who has access** — only you / your domain / anyone. Public + "execute as me" is powerful
  and easy to misuse; be deliberate.

Redeploying: a code change isn't live until you create a **new deployment version** (or the
deployment is set to serve head) — a common "why didn't my change take" surprise.
