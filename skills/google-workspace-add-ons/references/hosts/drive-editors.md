# Drive and the Editors (Docs, Sheets, Slides)

Grouped because they share the file-scope permission model.

This file covers the **add-on** ways into Drive/Editors (contextual triggers, file-scope
requests, link previews). For wiring an **external** app into Drive's UI — the "Open with" /
"New" menus and the file **Picker** widget — see the Drive picker / open-with; it shares
the same `drive.file` model.

Drive: `https://developers.google.com/workspace/add-ons/drive`
Link previews: `https://developers.google.com/workspace/add-ons/guides/preview-links-smart-chips`
Insert resources from @ menu: `https://developers.google.com/workspace/add-ons/guides/create-insert-resource-smart-chip`

## File scope: the thing people skip

Add-ons get **per-file** access, granted by the user, not blanket Drive access.

Every Drive item and Editor document in an event carries
**`addonHasFileScopePermission`**. If it's `false`, you cannot read the file's content — you
must request access first and wait for the user to grant it.

```javascript
function onItemsSelected(e) {
  const item = e.drive?.selectedItems?.[0];
  if (!item) return errorCard('Select a file.');

  if (!item.addonHasFileScopePermission) {
    return {
      renderActions: {
        hostAppAction: {
          driveAction: { requestFileScope: { itemId: item.id } },
        },
      },
    };
  }
  // Safe to read content now.
}
```

Metadata (`id`, `title`, `mimeType`) is available *without* file scope. Only content needs it.

In the Editors the equivalent action is `editorAction.requestFileScopeForActiveDocument`
(no item ID — it targets the open doc). Pair it with `onFileScopeGrantedTrigger` in the
manifest to re-render once the user grants access.

Requires the `drive.file` scope.

## Drive manifest

```json
"drive": {
  "homepageTrigger": { "runFunction": "onDriveHomepage" },
  "onItemsSelectedTrigger": { "runFunction": "onItemsSelected" }
}
```

`e.drive` has `selectedItems[]` and `activeCursorItem`, each a `DriveItemMetadata`
(`id`, `title`, `mimeType`, `addonHasFileScopePermission`).

## Editor manifest

Same shape for `docs`, `sheets`, `slides`:

```json
"docs": {
  "homepageTrigger": { "runFunction": "onDocsHomepage" },
  "onFileScopeGrantedTrigger": { "runFunction": "onFileScopeGranted" },
  "linkPreviewTriggers": [{
    "runFunction": "onPreviewLink",
    "labelText": "Example ticket",
    "patterns": [{ "hostPattern": "example.com", "pathPrefix": "tickets" }]
  }]
}
```

`e.docs` / `e.sheets` / `e.slides` carry `id`, `title`,
`addonHasFileScopePermission`, and — for link previews — `matchedUrl.url`.

Sheets additionally supports a `selection` block for reading selected cells.

## Link previews (smart chips)

When a user pastes a URL matching `patterns`, your `runFunction` fires with
`e.docs.matchedUrl.url`. Return a `linkPreview` — this is a manifest trigger, so it's bare
`RenderActions`, no wrapper:

```javascript
function onPreviewLink(e) {
  const url = e.docs?.matchedUrl?.url;
  if (!url) return;

  return {
    action: {
      linkPreview: {
        title: 'Ticket #1234',
        linkPreviewTitle: 'Ticket #1234',
        previewCard: {
          header: { title: 'Login bug' },
          sections: [{ widgets: [{ textParagraph: { text: 'Status: Open' } }] }],
        },
      },
    },
  };
}
```

`hostPattern` accepts `*` wildcards. `pathPrefix` is optional and has **no** leading slash.
Link previews need the `workspace.linkpreview` scope.
