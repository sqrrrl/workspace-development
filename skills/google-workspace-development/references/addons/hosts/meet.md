# Google Meet add-ons

Docs: `https://developers.google.com/workspace/meet/add-ons` — **good, and you should use them.**
This file exists mainly to stop you applying the rest of this doc to Meet.

## Meet is not card-based. Almost nothing else here applies.

> *"Add-ons for Meet are loaded in an iframe and must reference web pages rather than
> Card-based interfaces."* — `https://developers.google.com/workspace/meet/add-ons/guides/concepts`

Meet shares the `appsscript.json` manifest with every other host and **almost nothing else**.
It is a web app in an iframe, not a server returning JSON.

| | Other hosts | **Meet** |
|---|---|---|
| UI | Card JSON | **your own HTML/CSS/JS** |
| Runs | on a server | **in the user's browser** |
| Model | event in → response JSON out | **a live JS SDK session** |
| You host | nothing (Apps Script) or an endpoint | **the web app itself** |

**The SKILL.md mandates are suspended here.** For Meet you *do* write HTML, CSS, and
client-side JavaScript; you *do* touch the DOM; `async`/`await` is correct — it's a browser.
Those rules protect you from Chrome-extension-shaped mistakes on card hosts. Meet genuinely
is a web app.

What still holds: the manifest is `appsscript.json` (never `manifest.json`), and one add-on
can mix models — a `gmail` section serving cards next to a `meet` section pointing at web
pages.

## Manifest

Note the nesting under `web` — the fields are not directly on `meet`.

```json
"meet": {
  "web": {
    "sidePanelUrl": "https://example.com/sidepanel.html",
    "addOnOrigins": ["https://example.com"],
    "supportsScreenSharing": true,
    "logoUrl": "https://example.com/meet-logo.png",
    "darkModeLogoUrl": "https://example.com/meet-logo-dark.png"
  }
}
```

All required except `darkModeLogoUrl`. `addOnOrigins` allows sub-origins and wildcard
subdomains. `meet` also accepts an optional `homepageTrigger`.

`mainStageUrl` is **not** a manifest field — the main stage is opened at runtime through the
SDK (see `ActivityStartingState`).

## The SDK, in one breath

```javascript
const session = await window.meet.addon.createAddonSession({
  cloudProjectNumber: 'CLOUD_PROJECT_NUMBER',
});

const sidePanelClient = await session.createSidePanelClient();
const mainStageClient = await session.createMainStageClient();
```

**Two surfaces, two clients, and you must pick the right one:**

- **Side panel** — the vertical panel on the right. Loads `sidePanelUrl`. The entry point.
- **Main stage** — the central area, for content needing more room. Its own HTML page.

Ask **`getFrameType()`** which context you're in. Requesting the wrong client **throws** —
that's the first thing to check when the SDK blows up on load.

Collaboration (**Co-Doing** / **Co-Watching**) lets participants share activity state. See
`https://developers.google.com/workspace/meet/add-ons/guides/collaborate-in-the-add-on`.

## Where to look

| Need | URL |
|---|---|
| Overview | `https://developers.google.com/workspace/meet/add-ons/guides/overview` |
| Concepts (side panel, main stage) | `https://developers.google.com/workspace/meet/add-ons/guides/concepts` |
| Quickstart | `https://developers.google.com/workspace/meet/add-ons/guides/quickstart` |
| Clients & frame type | `https://developers.google.com/workspace/meet/add-ons/guides/get-client` |
| Co-Doing / Co-Watching | `https://developers.google.com/workspace/meet/add-ons/guides/collaborate-in-the-add-on` |
| Deploy | `https://developers.google.com/workspace/meet/add-ons/guides/deploy-add-on` |
| Web SDK reference | `https://developers.google.com/workspace/meet/add-ons/reference/websdk/addon_sdk.meetsidepanelclient` |
| Manifest | `https://developers.google.com/apps-script/manifest/meet-addons` |

These docs are thorough. Read them rather than guessing from the card-based habits in the
rest of this doc.
