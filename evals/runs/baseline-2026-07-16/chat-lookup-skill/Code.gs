/**
 * CRM Lookup — a Google Chat app built as a Google Workspace add-on.
 *
 * Flows:
 *   1. /lookup <name>   -> onAppCommand   -> posts a card of matching customers
 *   2. Click a customer -> onCustomerClick -> updates that same message, expanded
 *   3. "Add note"       -> onAddNoteClick  -> dialog -> onSaveNote -> POST + close
 *
 * Chat app behavior (commands, endpoint) is configured in the Google Cloud
 * console under the Google Chat API, NOT in appsscript.json. See NOTES.md.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** Base URL of the CRM API. Must stay in sync with urlFetchWhitelist. */
const CRM_API_BASE = 'https://crm.example.com/api';

/**
 * Command ID of /lookup, as configured in the Google Chat API console.
 * Must match the "Command ID" field there. See NOTES.md.
 */
const LOOKUP_COMMAND_ID = 1;

/** Script Property holding the CRM API key. Set via Project Settings. */
const CRM_API_KEY_PROPERTY = 'CRM_API_KEY';

/** Max customers rendered in a result card. */
const MAX_RESULTS = 10;

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

/**
 * Handles Chat app commands. Default callback for the "App command" trigger.
 *
 * @param {!Object} event The add-on event object.
 * @return {!Object} A DataActions response.
 */
function onAppCommand(event) {
  try {
    const payload = event.chat && event.chat.appCommandPayload;
    // appCommandId is an int64, so it arrives as a *string*. Compare numerically.
    const commandId = Number(
        payload && payload.appCommandMetadata &&
        payload.appCommandMetadata.appCommandId);

    if (commandId === LOOKUP_COMMAND_ID) {
      return handleLookup_(event);
    }
    console.warn('Unhandled command id: %s', commandId);
    return privateText_(event, 'Sorry, I don\'t recognize that command.');
  } catch (err) {
    return reportError_(event, 'handling a command', err);
  }
}

/**
 * Greets users when the app is added to a space.
 *
 * @param {!Object} event The add-on event object.
 * @return {!Object} A DataActions response.
 */
function onAddedToSpace(event) {
  return {
    hostAppDataAction: {
      chatDataAction: {
        createMessageAction: {
          message: {
            text: 'Thanks for adding CRM Lookup! Search customer records with ' +
                '`/lookup <name>` — for example, `/lookup Acme`.',
          },
        },
      },
    },
  };
}

/**
 * Expands or collapses a customer inside the existing results message.
 *
 * Returns updateMessageAction, so Chat edits the message the button lives in
 * rather than posting a new one.
 *
 * @param {!Object} event The add-on event object.
 * @return {!Object} A DataActions response.
 */
function onCustomerClick(event) {
  try {
    const params = actionParameters_(event);
    const query = params.query || '';
    const clickedId = params.customerId || '';
    const expandedId = params.expandedId || '';

    // Clicking the open customer collapses it; clicking another switches to it.
    const nextExpandedId = (clickedId === expandedId) ? '' : clickedId;

    const customers = crmSearchCustomers_(query);
    const detail = nextExpandedId ? crmGetCustomer_(nextExpandedId) : null;

    return {
      hostAppDataAction: {
        chatDataAction: {
          updateMessageAction: {
            message: resultsMessage_(query, customers, nextExpandedId, detail),
          },
        },
      },
    };
  } catch (err) {
    return reportError_(event, 'loading customer details', err);
  }
}

/**
 * Opens the "Add note" dialog. The button that calls this sets
 * interaction: "OPEN_DIALOG".
 *
 * @param {!Object} event The add-on event object.
 * @return {!Object} A RenderActions response that pushes the dialog card.
 */
function onAddNoteClick(event) {
  try {
    const params = actionParameters_(event);
    return pushDialog_(noteDialogCard_(
        params.customerId, params.customerName, params.query, ''));
  } catch (err) {
    return closeDialogWithNotification_('Couldn\'t open the note form.');
  }
}

/**
 * Validates the note, saves it to the CRM, and closes the dialog.
 *
 * @param {!Object} event The add-on event object.
 * @return {!Object} A RenderActions response.
 */
function onSaveNote(event) {
  const params = actionParameters_(event);
  const customerId = params.customerId;
  const customerName = params.customerName || 'this customer';
  const note = (formString_(event, 'noteText') || '').trim();

  // Never trust client-side validation: re-check server side.
  if (!note) {
    return pushDialog_(noteDialogCard_(
        customerId, customerName, params.query, '',
        'Please enter a note before saving.'));
  }
  if (!customerId) {
    return closeDialogWithNotification_('Missing customer — please try again.');
  }

  try {
    crmAddNote_(customerId, note, event.chat && event.chat.user);
  } catch (err) {
    console.error('Failed to save note for %s: %s', customerId, err.stack || err);
    // Re-open the dialog with the text preserved so the note isn't lost.
    return pushDialog_(noteDialogCard_(
        customerId, customerName, params.query, note,
        'Couldn\'t save the note to the CRM. Please try again.'));
  }

  return closeDialogWithNotification_('Note added to ' + customerName + '.');
}

// ---------------------------------------------------------------------------
// /lookup
// ---------------------------------------------------------------------------

/**
 * Runs the /lookup search and builds the reply.
 *
 * @param {!Object} event The add-on event object.
 * @return {!Object} A DataActions response.
 * @private
 */
function handleLookup_(event) {
  const query = commandArgument_(event);
  if (!query) {
    return privateText_(event, 'Usage: `/lookup <name>` — for example, `/lookup Acme`.');
  }

  const customers = crmSearchCustomers_(query);
  if (!customers.length) {
    return privateText_(event, 'No customers matched *' + escapeHtml_(query) + '*.');
  }

  return {
    hostAppDataAction: {
      chatDataAction: {
        createMessageAction: {
          message: resultsMessage_(query, customers, '', null, event),
        },
      },
    },
  };
}

/**
 * Extracts the argument text of a slash command.
 *
 * argumentText is documented only as "message text with app mentions stripped";
 * in practice the slash command is stripped too. Handle both.
 *
 * @param {!Object} event The add-on event object.
 * @return {string} The trimmed argument, or '' if absent.
 * @private
 */
function commandArgument_(event) {
  const payload = event.chat && event.chat.appCommandPayload;
  const message = (payload && payload.message) || {};
  const text = message.argumentText || message.text || '';
  // Drop a leading "/command" token if it's still present.
  return text.replace(/^\s*\/\S+\s*/, '').trim();
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

/**
 * Builds the Chat Message carrying the results card.
 *
 * @param {string} query The search term.
 * @param {!Array<!Object>} customers Matching customers.
 * @param {string} expandedId ID of the expanded customer, or ''.
 * @param {?Object} detail Detail record for the expanded customer.
 * @param {Object=} event Event object; when passed, the message is made private.
 * @return {!Object} A Chat API Message resource.
 * @private
 */
function resultsMessage_(query, customers, expandedId, detail, event) {
  const message = {
    cardsV2: [{
      cardId: 'crm-lookup-results',
      card: resultsCard_(query, customers, expandedId, detail),
    }],
    // Shown in mobile notifications, where cards can't render.
    fallbackText: customers.length + ' customer(s) matching "' + query + '"',
  };

  // Keep CRM data visible only to the person who ran /lookup. Remove this to
  // post results to the whole space. See NOTES.md.
  const user = event && event.chat && event.chat.user;
  if (user && user.name) {
    message.privateMessageViewer = { name: user.name };
  }
  return message;
}

/**
 * Builds the results card, expanding one customer's details inline.
 *
 * @param {string} query The search term.
 * @param {!Array<!Object>} customers Matching customers.
 * @param {string} expandedId ID of the expanded customer, or ''.
 * @param {?Object} detail Detail record for the expanded customer.
 * @return {!Object} A Card.
 * @private
 */
function resultsCard_(query, customers, expandedId, detail) {
  const shown = customers.slice(0, MAX_RESULTS);

  const sections = shown.map(function(customer) {
    const isExpanded = customer.id === expandedId;
    return {
      widgets: [customerRowWidget_(query, customer, isExpanded, expandedId)]
          .concat(isExpanded ? detailWidgets_(query, customer, detail) : []),
    };
  });

  if (customers.length > shown.length) {
    sections.push({
      widgets: [{
        textParagraph: {
          text: 'Showing the first ' + shown.length + ' of ' + customers.length +
              ' matches. Try a more specific search.',
        },
      }],
    });
  }

  return {
    header: {
      title: 'Customers matching "' + escapeHtml_(query) + '"',
      subtitle: customers.length + ' result' + (customers.length === 1 ? '' : 's'),
    },
    sections: sections,
  };
}

/**
 * One clickable customer row. The button carries the state needed to re-render.
 *
 * @param {string} query The search term.
 * @param {!Object} customer The customer summary.
 * @param {boolean} isExpanded Whether this row is currently expanded.
 * @param {string} expandedId The currently expanded ID, for toggle logic.
 * @return {!Object} A Widget.
 * @private
 */
function customerRowWidget_(query, customer, isExpanded, expandedId) {
  return {
    decoratedText: {
      topLabel: customer.company || '',
      text: '<b>' + escapeHtml_(customer.name || '(unnamed)') + '</b>',
      bottomLabel: customer.email || '',
      wrapText: true,
      button: {
        text: isExpanded ? 'Hide' : 'View',
        onClick: {
          action: {
            function: 'onCustomerClick',
            parameters: [
              { key: 'query', value: query },
              { key: 'customerId', value: String(customer.id) },
              { key: 'expandedId', value: expandedId },
            ],
          },
        },
      },
    },
  };
}

/**
 * Detail widgets shown under an expanded customer.
 *
 * @param {string} query The search term.
 * @param {!Object} customer The customer summary.
 * @param {?Object} detail The detail record.
 * @return {!Array<!Object>} Widgets.
 * @private
 */
function detailWidgets_(query, customer, detail) {
  const record = detail || {};
  const rows = [
    { label: 'Account owner', value: record.owner },
    { label: 'Status', value: record.status },
    { label: 'Phone', value: record.phone },
    { label: 'Last contact', value: record.lastContact },
    { label: 'Lifetime value', value: record.lifetimeValue },
  ];

  const widgets = rows
      .filter(function(row) { return row.value; })
      .map(function(row) {
        return {
          decoratedText: {
            topLabel: row.label,
            text: escapeHtml_(String(row.value)),
            wrapText: true,
          },
        };
      });

  if (record.notes && record.notes.length) {
    widgets.push({
      textParagraph: {
        text: '<b>Latest note:</b> ' + escapeHtml_(String(record.notes[0].text || '')),
      },
    });
  }

  if (!widgets.length) {
    widgets.push({ textParagraph: { text: 'No further details on file.' } });
  }

  widgets.push({
    buttonList: {
      buttons: [{
        text: 'Add note',
        onClick: {
          action: {
            function: 'onAddNoteClick',
            // Tells Chat to expect a dialog rather than a normal response.
            interaction: 'OPEN_DIALOG',
            parameters: [
              { key: 'customerId', value: String(customer.id) },
              { key: 'customerName', value: String(customer.name || '') },
              { key: 'query', value: query },
            ],
          },
        },
      }],
    },
  });

  return widgets;
}

/**
 * Builds the "Add note" dialog card.
 *
 * @param {string} customerId The customer ID.
 * @param {string} customerName The customer's display name.
 * @param {string} query The originating search term.
 * @param {string} noteValue Pre-filled note text.
 * @param {string=} errorText Optional error banner.
 * @return {!Object} A Card.
 * @private
 */
function noteDialogCard_(customerId, customerName, query, noteValue, errorText) {
  const widgets = [];

  if (errorText) {
    widgets.push({ textParagraph: { text: '<b>' + escapeHtml_(errorText) + '</b>' } });
  }

  widgets.push({
    textInput: {
      name: 'noteText',
      label: 'Note',
      type: 'MULTIPLE_LINE',
      value: noteValue || '',
    },
  });

  widgets.push({
    buttonList: {
      buttons: [{
        text: 'Save',
        onClick: {
          action: {
            function: 'onSaveNote',
            parameters: [
              { key: 'customerId', value: String(customerId || '') },
              { key: 'customerName', value: String(customerName || '') },
              { key: 'query', value: String(query || '') },
            ],
          },
        },
      }],
    },
  });

  return {
    header: { title: 'Add note', subtitle: customerName || '' },
    sections: [{ widgets: widgets }],
  };
}

// ---------------------------------------------------------------------------
// Response helpers
// ---------------------------------------------------------------------------

/**
 * Wraps a card in the RenderActions response that opens/updates a dialog.
 *
 * Note: in Chat, dialog handlers return RenderActions *bare* — there is no
 * outer "renderActions" wrapper (unlike onClick handlers in other hosts).
 *
 * @param {!Object} card The dialog card.
 * @return {!Object} A RenderActions response.
 * @private
 */
function pushDialog_(card) {
  return { action: { navigations: [{ pushCard: card }] } };
}

/**
 * Closes the dialog and shows a transient notification.
 *
 * @param {string} text The notification text.
 * @return {!Object} A RenderActions response.
 * @private
 */
function closeDialogWithNotification_(text) {
  return {
    action: {
      navigations: [{ endNavigation: { action: 'CLOSE_DIALOG' } }],
      notification: { text: text },
    },
  };
}

/**
 * Builds a text message visible only to the interacting user.
 *
 * @param {!Object} event The add-on event object.
 * @param {string} text The message text.
 * @return {!Object} A DataActions response.
 * @private
 */
function privateText_(event, text) {
  const message = { text: text };
  const user = event && event.chat && event.chat.user;
  if (user && user.name) {
    message.privateMessageViewer = { name: user.name };
  }
  return {
    hostAppDataAction: { chatDataAction: { createMessageAction: { message: message } } },
  };
}

/**
 * Logs an error and returns a short, private, user-facing message.
 *
 * @param {!Object} event The add-on event object.
 * @param {string} whileDoing Description of the failed operation.
 * @param {!Error} err The error.
 * @return {!Object} A DataActions response.
 * @private
 */
function reportError_(event, whileDoing, err) {
  console.error('Error while %s: %s', whileDoing, err.stack || err);
  return privateText_(event, '⚠️ Something went wrong while ' + whileDoing +
      '. Please try again in a moment.');
}

// ---------------------------------------------------------------------------
// Event helpers
// ---------------------------------------------------------------------------

/**
 * Reads action parameters into a plain object.
 *
 * The event object omits empty properties entirely, so guard every hop.
 *
 * @param {!Object} event The add-on event object.
 * @return {!Object<string, string>} The parameters.
 * @private
 */
function actionParameters_(event) {
  return (event && event.commonEventObject && event.commonEventObject.parameters) || {};
}

/**
 * Reads a text/selection input value from the submitted form.
 *
 * @param {!Object} event The add-on event object.
 * @param {string} name The widget name.
 * @return {?string} The first value, or null.
 * @private
 */
function formString_(event, name) {
  const inputs = event && event.commonEventObject && event.commonEventObject.formInputs;
  const field = inputs && inputs[name];
  const values = field && field.stringInputs && field.stringInputs.value;
  return (values && values.length) ? values[0] : null;
}

// ---------------------------------------------------------------------------
// CRM client
// ---------------------------------------------------------------------------

/**
 * Searches the CRM for customers matching a name.
 *
 * @param {string} query The search term.
 * @return {!Array<!Object>} Matching customers (possibly empty).
 * @private
 */
function crmSearchCustomers_(query) {
  const response = crmFetch_(
      '/customers?q=' + encodeURIComponent(query), { method: 'get' });
  return (response && response.customers) || [];
}

/**
 * Fetches one customer's full record.
 *
 * @param {string} customerId The customer ID.
 * @return {!Object} The customer record.
 * @private
 */
function crmGetCustomer_(customerId) {
  return crmFetch_('/customers/' + encodeURIComponent(customerId), { method: 'get' });
}

/**
 * Appends a note to a customer record.
 *
 * @param {string} customerId The customer ID.
 * @param {string} note The note body.
 * @param {Object=} user The Chat user, recorded as the note author.
 * @return {!Object} The created note.
 * @private
 */
function crmAddNote_(customerId, note, user) {
  return crmFetch_('/customers/' + encodeURIComponent(customerId) + '/notes', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      text: note,
      author: (user && user.displayName) || undefined,
      authorEmail: (user && user.email) || undefined,
    }),
  });
}

/**
 * Calls the CRM API. Synchronous — Apps Script has no fetch/await.
 *
 * @param {string} path Path relative to CRM_API_BASE, starting with '/'.
 * @param {!Object} options UrlFetchApp options.
 * @return {!Object} The parsed JSON body ({} when the body is empty).
 * @private
 */
function crmFetch_(path, options) {
  const apiKey = PropertiesService.getScriptProperties()
      .getProperty(CRM_API_KEY_PROPERTY);
  if (!apiKey) {
    throw new Error('Script property ' + CRM_API_KEY_PROPERTY + ' is not set.');
  }

  const request = Object.assign({}, options, {
    headers: { Authorization: 'Bearer ' + apiKey },
    muteHttpExceptions: true,
  });

  const response = UrlFetchApp.fetch(CRM_API_BASE + path, request);
  const code = response.getResponseCode();
  const body = response.getContentText();

  if (code < 200 || code >= 300) {
    // Log the body for ourselves; callers surface a generic message.
    console.error('CRM %s %s -> %s: %s', options.method, path, code, body);
    throw new Error('CRM API returned ' + code);
  }

  try {
    return body ? JSON.parse(body) : {};
  } catch (err) {
    console.error('CRM %s returned non-JSON: %s', path, body);
    throw new Error('CRM API returned an unreadable response.');
  }
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

/**
 * Escapes text interpolated into card fields, which accept limited HTML.
 *
 * @param {string} text The raw text.
 * @return {string} The escaped text.
 * @private
 */
function escapeHtml_(text) {
  return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
}
