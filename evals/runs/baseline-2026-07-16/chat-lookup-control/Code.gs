/**
 * CRM lookup Google Chat app.
 *
 * Flows:
 *   1. /lookup <name>      -> posts a card listing matching customers.
 *   2. Click a customer    -> UPDATE_MESSAGE re-renders the same message with
 *                             that customer's row expanded in place.
 *   3. "Add note" button   -> opens a dialog; submitting saves the note to the
 *                             CRM and closes the dialog.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

var CRM_BASE_URL = 'https://crm.example.com/api';

/** Slash command id as configured in the Chat API config page (see NOTES.md). */
var LOOKUP_COMMAND_ID = 1;

var MAX_RESULTS = 10;

/**
 * CRM API key, read from Script Properties (File > Project Settings >
 * Script Properties, key: CRM_API_KEY). Never hard-code it here.
 */
function getCrmApiKey_() {
  var key = PropertiesService.getScriptProperties().getProperty('CRM_API_KEY');
  if (!key) {
    throw new Error('CRM_API_KEY is not set in Script Properties.');
  }
  return key;
}

// ---------------------------------------------------------------------------
// CRM client
// ---------------------------------------------------------------------------

function crmFetch_(path, options) {
  options = options || {};
  var params = {
    method: options.method || 'get',
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + getCrmApiKey_(),
      Accept: 'application/json'
    }
  };
  if (options.payload) {
    params.contentType = 'application/json';
    params.payload = JSON.stringify(options.payload);
  }

  var response = UrlFetchApp.fetch(CRM_BASE_URL + path, params);
  var code = response.getResponseCode();
  var body = response.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error('CRM request failed (' + code + '): ' + body);
  }
  return body ? JSON.parse(body) : {};
}

/** Returns an array of customer objects matching `query`. */
function crmSearchCustomers_(query) {
  var result = crmFetch_(
      '/customers?q=' + encodeURIComponent(query) + '&limit=' + MAX_RESULTS);
  // Tolerate either a bare array or a {customers: [...]} / {results: [...]} envelope.
  if (Array.isArray(result)) return result;
  return result.customers || result.results || result.data || [];
}

/** Returns the full record for one customer. */
function crmGetCustomer_(customerId) {
  var result = crmFetch_('/customers/' + encodeURIComponent(customerId));
  return result.customer || result;
}

/** Saves a note against a customer. */
function crmAddNote_(customerId, noteText, authorEmail) {
  return crmFetch_('/customers/' + encodeURIComponent(customerId) + '/notes', {
    method: 'post',
    payload: {
      body: noteText,
      author: authorEmail || null,
      source: 'google-chat'
    }
  });
}

// ---------------------------------------------------------------------------
// Chat event entry points
// ---------------------------------------------------------------------------

function onAddToSpace(event) {
  return {
    text: 'Thanks for adding me! Use `/lookup <name>` to search the CRM.'
  };
}

function onRemoveFromSpace(event) {
  console.log('Removed from space: ' + (event.space && event.space.name));
}

/** MESSAGE events, including slash commands. */
function onMessage(event) {
  var message = event.message || {};
  var slash = message.slashCommand;

  if (slash && String(slash.commandId) === String(LOOKUP_COMMAND_ID)) {
    var query = (message.argumentText || '').trim();
    if (!query) {
      return { text: 'Usage: `/lookup <name>` — for example `/lookup Acme`.' };
    }
    return buildLookupResponse_(query, null);
  }

  return {
    text: 'I only speak one language: `/lookup <name>` to search the CRM.'
  };
}

/** CARD_CLICKED events. */
function onCardClick(event) {
  var action = event.action || {};
  var params = parseParameters_(action.parameters);

  switch (action.actionMethodName) {
    case 'expandCustomer':
      // Re-render the SAME message with this customer expanded.
      return buildLookupResponse_(params.query, params.customerId, 'UPDATE_MESSAGE');

    case 'collapseCustomer':
      return buildLookupResponse_(params.query, null, 'UPDATE_MESSAGE');

    case 'openAddNoteDialog':
      return openAddNoteDialog_(params.customerId, params.customerName);

    case 'saveNote':
      return saveNote_(event, params);

    default:
      return { text: 'Unrecognized action: ' + action.actionMethodName };
  }
}

// ---------------------------------------------------------------------------
// Lookup / expand
// ---------------------------------------------------------------------------

/**
 * Builds the search-results card. When `expandedId` is set, that customer's
 * row is followed by an expanded detail section.
 *
 * @param {string} query the original search text (carried in every action so
 *     the card can be rebuilt statelessly).
 * @param {?string} expandedId customer id to expand, or null for all collapsed.
 * @param {string=} responseType 'UPDATE_MESSAGE' to edit the existing message
 *     in place; omitted to post a new message.
 */
function buildLookupResponse_(query, expandedId, responseType) {
  var customers;
  try {
    customers = crmSearchCustomers_(query);
  } catch (err) {
    console.error(err);
    return withActionResponse_(
        { text: 'Sorry, the CRM lookup failed: ' + err.message }, responseType);
  }

  if (!customers.length) {
    return withActionResponse_(
        { text: 'No customers matched *' + query + '*.' }, responseType);
  }

  var sections = customers.map(function(customer) {
    return buildCustomerSection_(customer, query, expandedId);
  });

  var message = {
    cardsV2: [{
      cardId: 'crmLookupCard',
      card: {
        header: {
          title: 'CRM results for "' + query + '"',
          subtitle: customers.length + ' match' +
              (customers.length === 1 ? '' : 'es'),
          imageType: 'CIRCLE'
        },
        sections: sections
      }
    }]
  };
  return withActionResponse_(message, responseType);
}

function buildCustomerSection_(customer, query, expandedId) {
  var id = String(customer.id);
  var name = customer.name || '(unnamed)';
  var isExpanded = expandedId != null && String(expandedId) === id;

  var widgets = [{
    decoratedText: {
      topLabel: customer.company || '',
      text: '<b>' + escapeHtml_(name) + '</b>',
      bottomLabel: customer.email || '',
      startIcon: { knownIcon: 'PERSON' },
      // Whole row is clickable: collapse if already open, otherwise expand.
      onClick: {
        action: {
          function: isExpanded ? 'collapseCustomer' : 'expandCustomer',
          parameters: [
            { key: 'customerId', value: id },
            { key: 'query', value: query }
          ]
        }
      }
    }
  }];

  if (isExpanded) {
    widgets = widgets.concat(buildCustomerDetailWidgets_(customer, id, name));
  }

  return {
    header: isExpanded ? name : undefined,
    collapsible: false,
    widgets: widgets
  };
}

function buildCustomerDetailWidgets_(summary, id, name) {
  var detail;
  try {
    detail = crmGetCustomer_(id);
  } catch (err) {
    console.error(err);
    return [{ textParagraph: { text: 'Could not load details: ' + err.message } }];
  }

  var widgets = [];

  function row(label, value, icon) {
    if (!value) return;
    widgets.push({
      decoratedText: {
        topLabel: label,
        text: escapeHtml_(String(value)),
        startIcon: icon ? { knownIcon: icon } : undefined,
        wrapText: true
      }
    });
  }

  row('Email', detail.email, 'EMAIL');
  row('Phone', detail.phone, 'PHONE');
  row('Company', detail.company);
  row('Status', detail.status);
  row('Owner', detail.owner);
  row('Last contact', detail.lastContactedAt);

  var notes = detail.notes || [];
  if (notes.length) {
    widgets.push({
      textParagraph: {
        text: '<b>Recent notes</b><br>' + notes.slice(0, 3).map(function(n) {
          return '• ' + escapeHtml_(n.body || String(n));
        }).join('<br>')
      }
    });
  }

  var buttons = [{
    text: 'Add note',
    onClick: {
      action: {
        function: 'openAddNoteDialog',
        // Required for the response to be allowed to open a dialog.
        interaction: 'OPEN_DIALOG',
        parameters: [
          { key: 'customerId', value: id },
          { key: 'customerName', value: name }
        ]
      }
    }
  }];

  if (detail.url || detail.profileUrl) {
    buttons.push({
      text: 'Open in CRM',
      onClick: { openLink: { url: detail.url || detail.profileUrl } }
    });
  }

  widgets.push({ buttonList: { buttons: buttons } });
  return widgets;
}

// ---------------------------------------------------------------------------
// Add-note dialog
// ---------------------------------------------------------------------------

function openAddNoteDialog_(customerId, customerName) {
  return {
    actionResponse: {
      type: 'DIALOG',
      dialogAction: {
        dialog: {
          body: {
            sections: [{
              header: 'Add a note for ' + (customerName || customerId),
              widgets: [
                {
                  textInput: {
                    name: 'noteText',
                    label: 'Note',
                    type: 'MULTIPLE_LINE'
                  }
                },
                {
                  buttonList: {
                    buttons: [{
                      text: 'Save',
                      onClick: {
                        action: {
                          function: 'saveNote',
                          parameters: [
                            { key: 'customerId', value: String(customerId) },
                            { key: 'customerName', value: customerName || '' }
                          ]
                        }
                      }
                    }]
                  }
                }
              ]
            }]
          }
        }
      }
    }
  };
}

function saveNote_(event, params) {
  var noteText = (readFormValue_(event, 'noteText') || '').trim();

  if (!noteText) {
    return dialogStatus_('INVALID_ARGUMENT', 'Please type a note before saving.');
  }

  try {
    var email = (event.user && event.user.email) || null;
    crmAddNote_(params.customerId, noteText, email);
  } catch (err) {
    console.error(err);
    return dialogStatus_('INTERNAL', 'Could not save the note: ' + err.message);
  }

  // statusCode OK closes the dialog.
  return dialogStatus_('OK', 'Note saved for ' + (params.customerName || params.customerId));
}

function dialogStatus_(statusCode, userFacingMessage) {
  return {
    actionResponse: {
      type: 'DIALOG',
      dialogAction: {
        actionStatus: {
          statusCode: statusCode,
          userFacingMessage: userFacingMessage
        }
      }
    }
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Converts [{key, value}] action parameters into a plain object. */
function parseParameters_(parameters) {
  var out = {};
  (parameters || []).forEach(function(p) {
    out[p.key] = p.value;
  });
  return out;
}

/**
 * Reads a single-value form input. Chat sends
 * common.formInputs[name].stringInputs.value[], but some payloads nest an
 * extra "" key, so handle both.
 */
function readFormValue_(event, name) {
  var inputs = event.common && event.common.formInputs;
  if (!inputs || !inputs[name]) return '';
  var field = inputs[name];
  var stringInputs = field.stringInputs || (field[''] && field[''].stringInputs);
  if (!stringInputs || !stringInputs.value || !stringInputs.value.length) return '';
  return stringInputs.value[0];
}

function withActionResponse_(message, responseType) {
  if (responseType) {
    message.actionResponse = { type: responseType };
  }
  return message;
}

function escapeHtml_(text) {
  return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
}
