/**
 * Drive add-on: archives the selected Drive file to the document system.
 *
 * Manifest triggers:
 *   - onHomepage             (addOns.common.homepageTrigger)
 *   - onDriveItemsSelected   (addOns.drive.onItemsSelectedTrigger)
 */

var ARCHIVE_ENDPOINT = 'https://archive.example.com/api/documents';

/**
 * Google native (Workspace) MIME types cannot be downloaded directly; they must
 * be exported. Anything not in this map is downloaded as-is.
 */
var EXPORT_MIME_TYPES = {
  'application/vnd.google-apps.document': 'application/pdf',
  'application/vnd.google-apps.spreadsheet': 'application/pdf',
  'application/vnd.google-apps.presentation': 'application/pdf',
  'application/vnd.google-apps.drawing': 'application/pdf',
  'application/vnd.google-apps.script': 'application/vnd.google-apps.script+json'
};

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

/**
 * Shown when the add-on is opened with nothing (useful) selected.
 */
function onHomepage(e) {
  return buildEmptyStateCard(
      'Select a file in Drive to archive it to the document system.');
}

/**
 * Fires whenever the Drive selection changes.
 */
function onDriveItemsSelected(e) {
  var items = (e && e.drive && e.drive.selectedItems) || [];

  if (items.length === 0) {
    return [buildEmptyStateCard('Select a file in Drive to archive it.')];
  }
  if (items.length > 1) {
    return [buildEmptyStateCard(
        'Select a single file. This add-on archives one file at a time.')];
  }

  var item = items[0];

  if (item.mimeType === 'application/vnd.google-apps.folder') {
    return [buildEmptyStateCard('Folders cannot be archived. Select a file.')];
  }

  // Drive add-ons only get metadata for the selection by default. Reading the
  // bytes requires per-file drive.file access, which the user grants explicitly.
  if (!item.addonHasFileScopePermission) {
    return [buildRequestFileScopeCard(item)];
  }

  return [buildArchiveCard(item)];
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function buildEmptyStateCard(message) {
  return CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Archive to documents'))
      .addSection(CardService.newCardSection().addWidget(
          CardService.newTextParagraph().setText(message)))
      .build();
}

function buildRequestFileScopeCard(item) {
  var section = CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText(
          'To archive <b>' + escapeHtml(item.title) + '</b>, this add-on needs ' +
          'permission to read that file.'))
      .addWidget(CardService.newTextButton()
          .setText('Grant access')
          .setOnClickAction(CardService.newAction()
              .setFunctionName('onRequestFileScope')
              .setParameters({fileId: item.id})));

  return CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Permission needed'))
      .addSection(section)
      .build();
}

function buildArchiveCard(item) {
  // Default "Retain until" to one year out so the picker opens somewhere useful.
  var defaultRetain = new Date();
  defaultRetain.setFullYear(defaultRetain.getFullYear() + 1);

  var section = CardService.newCardSection()
      .addWidget(CardService.newDecoratedText()
          .setTopLabel('File')
          .setText(escapeHtml(item.title))
          .setWrapText(true))
      .addWidget(CardService.newDecoratedText()
          .setText('Include metadata')
          .setBottomLabel('Send file name, owner, dates and MIME type')
          .setWrapText(true)
          .setSwitchControl(CardService.newSwitch()
              .setFieldName('includeMetadata')
              .setValue('true')
              .setSelected(true)))
      .addWidget(CardService.newDatePicker()
          .setFieldName('retainUntil')
          .setTitle('Retain until')
          .setValueInMsSinceEpoch(defaultRetain.getTime()))
      .addWidget(CardService.newTextButton()
          .setText('Archive')
          .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
          .setOnClickAction(CardService.newAction()
              .setFunctionName('onArchiveClicked')
              .setParameters({
                fileId: item.id,
                fileName: item.title,
                mimeType: item.mimeType || ''
              })));

  return CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Archive to documents'))
      .addSection(section)
      .build();
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Asks Drive to grant this add-on drive.file access to the selected item.
 * Drive re-runs onDriveItemsSelected once the user approves.
 */
function onRequestFileScope(e) {
  return CardService.newDriveItemsSelectedActionResponseBuilder()
      .requestFileScope(e.parameters.fileId)
      .build();
}

function onArchiveClicked(e) {
  try {
    var params = e.parameters;
    var inputs = (e.commonEventObject && e.commonEventObject.formInputs) || {};

    // An unset switch is simply absent from formInputs.
    var includeMetadata = !!(inputs.includeMetadata &&
        inputs.includeMetadata.stringInputs &&
        inputs.includeMetadata.stringInputs.value &&
        inputs.includeMetadata.stringInputs.value[0] === 'true');

    var retainUntil = null;
    if (inputs.retainUntil && inputs.retainUntil.dateInput &&
        inputs.retainUntil.dateInput.msSinceEpoch != null) {
      retainUntil = new Date(Number(inputs.retainUntil.dateInput.msSinceEpoch));
    }
    if (!retainUntil) {
      return notify('Pick a "Retain until" date before archiving.');
    }

    var file = DriveApp.getFileById(params.fileId);
    var blob = getContentBlob(file, params.mimeType);

    var payload = {
      name: params.fileName,
      driveFileId: params.fileId,
      mimeType: blob.getContentType(),
      retainUntil: formatDateOnly(retainUntil),
      includeMetadata: includeMetadata,
      contentBase64: Utilities.base64Encode(blob.getBytes())
    };

    if (includeMetadata) {
      payload.metadata = collectMetadata(file, params.mimeType);
    }

    var response = UrlFetchApp.fetch(ARCHIVE_ENDPOINT, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    var code = response.getResponseCode();
    if (code < 200 || code >= 300) {
      console.error('Archive failed: HTTP %s %s', code,
          response.getContentText().slice(0, 500));
      return notify('Archive failed (HTTP ' + code + '). Please try again.');
    }

    return notify('"' + params.fileName + '" archived. Retained until ' +
        formatDateOnly(retainUntil) + '.');

  } catch (err) {
    console.error(err);
    return notify('Archive failed: ' + err.message);
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns the bytes to archive, exporting Google native formats to PDF.
 */
function getContentBlob(file, mimeType) {
  var exportAs = EXPORT_MIME_TYPES[mimeType];
  return exportAs ? file.getAs(exportAs) : file.getBlob();
}

function collectMetadata(file, mimeType) {
  var meta = {
    name: file.getName(),
    driveMimeType: mimeType || file.getMimeType(),
    sizeBytes: file.getSize(),
    createdAt: file.getDateCreated().toISOString(),
    updatedAt: file.getLastUpdated().toISOString(),
    url: file.getUrl(),
    description: file.getDescription() || ''
  };
  try {
    var owner = file.getOwner();
    meta.owner = owner ? owner.getEmail() : null;
  } catch (err) {
    // Owner is not always readable (e.g. shared drives).
    meta.owner = null;
  }
  return meta;
}

/** The date picker has no time component that matters; send a plain date. */
function formatDateOnly(date) {
  return Utilities.formatDate(date, 'UTC', 'yyyy-MM-dd');
}

function notify(message) {
  return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText(message))
      .build();
}

function escapeHtml(text) {
  return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
}
