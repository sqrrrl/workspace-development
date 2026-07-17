/**
 * Drive add-on: archives a selected Drive file to the document system.
 *
 * Cards are plain JSON. Nothing here runs in the browser — the host renders
 * the JSON natively on web and mobile.
 */

const ARCHIVE_ENDPOINT = 'https://archive.example.com/api/documents';

// Widget field names, kept in one place so the card and the form reader agree.
const FIELD_INCLUDE_METADATA = 'include_metadata';
const FIELD_RETAIN_UNTIL = 'retain_until';

// Guard against pushing very large files through UrlFetchApp.
const MAX_CONTENT_BYTES = 40 * 1024 * 1024;

/* -------------------------------------------------------------------------- */
/* Triggers                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Drive homepage. Shown when nothing is selected.
 * Manifest trigger -> returns a bare RenderActions.
 *
 * @param {Object} e The event object from the host.
 * @return {Object} A RenderActions object.
 */
function onDriveHomepage(e) {
  return pushCard(messageCard(
      'Document Archiver',
      'Select a file in Drive to archive it to the document system.'));
}

/**
 * Fires when the user selects one or more items in Drive.
 * Manifest trigger -> returns a bare RenderActions.
 *
 * @param {Object} e The event object from the host.
 * @return {Object} A RenderActions object.
 */
function onItemsSelected(e) {
  try {
    // The event object omits empty properties entirely, so chain optionally.
    const item = e.drive && e.drive.selectedItems && e.drive.selectedItems[0];
    if (!item) {
      return pushCard(messageCard(
          'Document Archiver', 'Select a file in Drive to archive it.'));
    }

    // Title and mimeType are available without file scope; content is not.
    if (!item.addonHasFileScopePermission) {
      return pushCard(grantAccessCard(item));
    }

    return pushCard(archiveCard(item));
  } catch (err) {
    console.error('onItemsSelected failed: ' + err + '\n' + err.stack);
    return pushCard(messageCard(
        'Document Archiver', "Something went wrong. Please try again."));
  }
}

/* -------------------------------------------------------------------------- */
/* Actions                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Asks Drive for per-file access to the selected item.
 * onClick action -> RenderActions wrapped in `renderActions`.
 *
 * @param {Object} e The event object from the host.
 * @return {Object} A SubmitFormResponse object.
 */
function onRequestFileScope(e) {
  const itemId = e.commonEventObject && e.commonEventObject.parameters &&
      e.commonEventObject.parameters.itemId;
  if (!itemId) {
    return {renderActions: notification('No file selected.')};
  }
  return {
    renderActions: {
      hostAppAction: {driveAction: {requestFileScope: {itemId: itemId}}},
    },
  };
}

/**
 * Reads the selected file and POSTs it to the archive.
 * onClick action -> RenderActions wrapped in `renderActions`.
 *
 * @param {Object} e The event object from the host.
 * @return {Object} A SubmitFormResponse object.
 */
function onArchive(e) {
  try {
    const params = (e.commonEventObject && e.commonEventObject.parameters) || {};
    const itemId = params.itemId;
    if (!itemId) {
      return {renderActions: notification('No file selected.')};
    }

    const inputs = (e.commonEventObject && e.commonEventObject.formInputs) || {};

    // Switches arrive as the STRING "true"/"false" — never a boolean, and there
    // is no booleanInputs key. An unchecked switch is usually absent entirely.
    const includeMetadata = readStringInput(inputs, FIELD_INCLUDE_METADATA) === 'true';

    // Date pickers land in dateInput.msSinceEpoch, not stringInputs.
    const retainUntilMs = inputs[FIELD_RETAIN_UNTIL] &&
        inputs[FIELD_RETAIN_UNTIL].dateInput &&
        inputs[FIELD_RETAIN_UNTIL].dateInput.msSinceEpoch;

    // Validate server-side. Client-side validation is only an affordance.
    if (!retainUntilMs) {
      return {renderActions: notification('Pick a "Retain until" date first.')};
    }
    if (Number(retainUntilMs) < Date.now()) {
      return {renderActions: notification('"Retain until" must be in the future.')};
    }

    const file = DriveApp.getFileById(itemId);
    const blob = file.getBlob();
    const bytes = blob.getBytes();

    if (bytes.length > MAX_CONTENT_BYTES) {
      return {renderActions: notification(
          'This file is too large to archive (limit 40 MB).')};
    }

    const payload = {
      name: file.getName(),
      driveFileId: itemId,
      mimeType: blob.getContentType(),
      // Base64 keeps binary files intact inside a JSON body.
      contentBase64: Utilities.base64Encode(bytes),
      includeMetadata: includeMetadata,
      retainUntil: formatDateUtc(Number(retainUntilMs)),
    };

    if (includeMetadata) {
      payload.metadata = collectMetadata(file);
    }

    const response = UrlFetchApp.fetch(ARCHIVE_ENDPOINT, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });

    const code = response.getResponseCode();
    if (code < 200 || code >= 300) {
      console.error('Archive POST failed: HTTP ' + code + ' — ' +
          response.getContentText());
      return {renderActions: notification(
          'The archive service rejected the request (HTTP ' + code + ').')};
    }

    console.log('Archived file ' + itemId + ' (HTTP ' + code + ')');
    return {
      renderActions: {
        action: {
          notification: {text: 'Archived "' + file.getName() + '".'},
          navigations: [{updateCard: confirmationCard(file.getName(), payload)}],
        },
      },
    };
  } catch (err) {
    // Log the detail for us; show the user something short and actionable.
    console.error('onArchive failed: ' + err + '\n' + err.stack);
    return {renderActions: notification(
        "Couldn't archive this file. Please try again.")};
  }
}

/* -------------------------------------------------------------------------- */
/* Cards                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The main card: file name, the two settings, and the Archive button.
 *
 * @param {Object} item A DriveItemMetadata from the event object.
 * @return {Object} A Card object.
 */
function archiveCard(item) {
  return {
    header: {title: 'Archive to document system'},
    sections: [{
      widgets: [
        fileNameWidget(item),
        includeMetadataWidget(),
        retainUntilWidget(),
        archiveButtonWidget(item),
      ],
    }],
  };
}

/**
 * Shown when the add-on does not yet have file-scope access to the item.
 *
 * @param {Object} item A DriveItemMetadata from the event object.
 * @return {Object} A Card object.
 */
function grantAccessCard(item) {
  return {
    header: {title: 'Archive to document system'},
    sections: [{
      widgets: [
        fileNameWidget(item),
        {
          textParagraph: {
            text: 'To archive this file, give the add-on access to it.',
          },
        },
        {
          buttonList: {
            buttons: [{
              text: 'Grant access',
              onClick: {
                action: {
                  function: 'onRequestFileScope',
                  parameters: [{key: 'itemId', value: item.id}],
                },
              },
            }],
          },
        },
      ],
    }],
  };
}

/**
 * @param {string} fileName The archived file's name.
 * @param {Object} payload The payload that was sent.
 * @return {Object} A Card object.
 */
function confirmationCard(fileName, payload) {
  return {
    header: {title: 'Archived'},
    sections: [{
      widgets: [
        {
          decoratedText: {
            topLabel: 'File',
            text: escapeHtml(fileName),
            wrapText: true,
            startIcon: {knownIcon: 'DESCRIPTION'},
          },
        },
        {
          decoratedText: {
            topLabel: 'Retain until',
            text: payload.retainUntil,
          },
        },
        {
          decoratedText: {
            topLabel: 'Metadata',
            text: payload.includeMetadata ? 'Included' : 'Not included',
          },
        },
        {
          textParagraph: {
            text: 'This file was archived to the document system.',
          },
        },
      ],
    }],
  };
}

/**
 * @param {string} title The card title.
 * @param {string} text The body text.
 * @return {Object} A Card object.
 */
function messageCard(title, text) {
  return {
    header: {title: title},
    sections: [{widgets: [{textParagraph: {text: escapeHtml(text)}}]}],
  };
}

/* -------------------------------------------------------------------------- */
/* Widgets                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * @param {Object} item A DriveItemMetadata from the event object.
 * @return {Object} A Widget object.
 */
function fileNameWidget(item) {
  return {
    decoratedText: {
      topLabel: 'File',
      text: escapeHtml(item.title || '(untitled)'),
      wrapText: true,
      startIcon: {knownIcon: 'DESCRIPTION'},
    },
  };
}

/** @return {Object} A Widget object. */
function includeMetadataWidget() {
  return {
    decoratedText: {
      text: 'Include metadata',
      switchControl: {
        controlType: 'SWITCH',
        name: FIELD_INCLUDE_METADATA,
        value: 'true',
        selected: true,
      },
    },
  };
}

/** @return {Object} A Widget object. */
function retainUntilWidget() {
  return {
    dateTimePicker: {
      name: FIELD_RETAIN_UNTIL,
      label: 'Retain until',
      type: 'DATE_ONLY',
      valueMsEpoch: String(defaultRetainUntilMs()),
    },
  };
}

/**
 * @param {Object} item A DriveItemMetadata from the event object.
 * @return {Object} A Widget object.
 */
function archiveButtonWidget(item) {
  return {
    buttonList: {
      buttons: [{
        text: 'Archive',
        color: {red: 0.1, green: 0.45, blue: 0.91, alpha: 1},
        onClick: {
          action: {
            function: 'onArchive',
            parameters: [{key: 'itemId', value: item.id}],
          },
        },
      }],
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * @param {Object} card A Card object.
 * @return {Object} A RenderActions object.
 */
function pushCard(card) {
  return {action: {navigations: [{pushCard: card}]}};
}

/**
 * @param {string} text The message to show.
 * @return {Object} A RenderActions object.
 */
function notification(text) {
  return {action: {notification: {text: text}}};
}

/**
 * Single-valued widgets still return a one-element array.
 *
 * @param {Object} formInputs The commonEventObject.formInputs map.
 * @param {string} name The widget name.
 * @return {string|undefined} The first value, if present.
 */
function readStringInput(formInputs, name) {
  const input = formInputs[name];
  return input && input.stringInputs && input.stringInputs.value &&
      input.stringInputs.value[0];
}

/**
 * @param {DriveApp.File} file The file being archived.
 * @return {Object} Metadata for the archive payload.
 */
function collectMetadata(file) {
  return {
    sizeBytes: file.getSize(),
    createdAt: file.getDateCreated().toISOString(),
    updatedAt: file.getLastUpdated().toISOString(),
    owner: file.getOwner() ? file.getOwner().getEmail() : null,
    description: file.getDescription() || null,
    driveUrl: file.getUrl(),
  };
}

/**
 * The picker reports UTC midnight for the chosen day, so format in UTC to
 * avoid the date shifting by one.
 *
 * @param {number} ms Milliseconds since epoch.
 * @return {string} A yyyy-MM-dd date.
 */
function formatDateUtc(ms) {
  return Utilities.formatDate(new Date(ms), 'UTC', 'yyyy-MM-dd');
}

/** @return {number} Default retention: one year out, at UTC midnight. */
function defaultRetainUntilMs() {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear() + 1, now.getUTCMonth(), now.getUTCDate());
}

/**
 * Card text fields accept a small HTML subset, so file names that contain
 * angle brackets or ampersands must be escaped.
 *
 * @param {string} text Untrusted text.
 * @return {string} Escaped text.
 */
function escapeHtml(text) {
  return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
}
