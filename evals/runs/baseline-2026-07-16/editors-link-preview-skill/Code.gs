/**
 * Google Docs add-on for the ticket system at https://tickets.example.com.
 *
 * Two features:
 *   1. Link previews (smart chips) for https://tickets.example.com/browse/KEY-123
 *   2. A homepage button that scans the open document for ticket references and
 *      appends a summary table.
 *
 * Everything here runs server-side in Apps Script. UI is Card JSON.
 */

const TICKET_API_BASE = 'https://tickets.example.com/api';
const TICKET_BROWSE_PREFIX = 'https://tickets.example.com/browse/';

/** Matches a ticket key such as ABC-123. See NOTES.md on false positives. */
const TICKET_KEY_RE = /\b[A-Z][A-Z0-9]{1,9}-\d+\b/g;

/** Upper bound on tickets summarised in one pass, to bound API calls/runtime. */
const MAX_TICKETS_PER_SUMMARY = 25;

const SUMMARY_COLUMNS = ['Ticket', 'Title', 'Status', 'Assignee'];

// ---------------------------------------------------------------------------
// Trigger entry points
// ---------------------------------------------------------------------------

/**
 * Homepage trigger for Google Docs. Manifest trigger -> bare RenderActions.
 *
 * @param {!Object} e The event object from the host.
 * @return {!Object} A RenderActions object.
 */
function onDocsHomepage(e) {
  return { action: { navigations: [{ pushCard: homepageCard_() }] } };
}

/**
 * Link preview trigger. Fires when a user pastes a ticket URL into a document.
 * Manifest trigger -> bare RenderActions.
 *
 * @param {!Object} e The event object from the host.
 * @return {?Object} A RenderActions object carrying a linkPreview, or undefined
 *     to leave the URL as an ordinary link.
 */
function onTicketLinkPreview(e) {
  try {
    const url = e.docs?.matchedUrl?.url;
    if (!url) return;

    const key = parseTicketKeyFromUrl_(url);
    if (!key) return;

    const ticket = fetchTicket_(key);
    if (!ticket) return; // 404 - not a real ticket, leave the link alone.

    return {
      action: {
        linkPreview: {
          title: key,
          previewCard: ticketPreviewCard_(key, ticket, url),
        },
      },
    };
  } catch (err) {
    // A preview has no good way to surface an error, so log it and fall back to
    // rendering the URL as a plain link.
    console.error('Link preview failed: ' + (err.stack || err));
    return;
  }
}

/**
 * Fires after the user grants drive.file for the open document. Because the only
 * reason we ask is the summarise action, run it straight away.
 * Manifest trigger -> bare RenderActions.
 *
 * @param {!Object} e The event object from the host.
 * @return {!Object} A RenderActions object.
 */
function onFileScopeGranted(e) {
  try {
    if (!e.docs?.addonHasFileScopePermission || !e.docs?.id) {
      return { action: { navigations: [{ pushCard: homepageCard_() }] } };
    }
    return summariseDocument_(e.docs.id);
  } catch (err) {
    console.error('onFileScopeGranted failed: ' + (err.stack || err));
    return { action: { notification: { text: userMessage_(err) } } };
  }
}

/**
 * onClick handler for the "Summarise tickets in this doc" button.
 * Widget action -> RenderActions wrapped in a SubmitFormResponse.
 *
 * @param {!Object} e The event object from the host.
 * @return {!Object} A SubmitFormResponse object.
 */
function onSummariseClick(e) {
  try {
    // Reading the document body needs per-file consent. Metadata is available
    // without it; content is not.
    if (!e.docs?.addonHasFileScopePermission || !e.docs?.id) {
      return {
        renderActions: {
          hostAppAction: {
            editorAction: { requestFileScopeForActiveDocument: {} },
          },
        },
      };
    }
    return { renderActions: summariseDocument_(e.docs.id) };
  } catch (err) {
    console.error('Summarise failed: ' + (err.stack || err));
    return { renderActions: { action: { notification: { text: userMessage_(err) } } } };
  }
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

/**
 * @return {!Object} The add-on homepage card.
 */
function homepageCard_() {
  return {
    header: { title: 'Ticket Tools' },
    sections: [{
      widgets: [
        {
          textParagraph: {
            text: 'Paste a ticket link to turn it into a smart chip, or summarise every ' +
                  'ticket mentioned in this document into a table at the end of the doc.',
          },
        },
        {
          buttonList: {
            buttons: [{
              text: 'Summarise tickets in this doc',
              onClick: { action: { function: 'onSummariseClick' } },
            }],
          },
        },
      ],
    }],
  };
}

/**
 * @param {string} key The ticket key.
 * @param {!Object} ticket The ticket as returned by the API.
 * @param {string} url The ticket's browse URL.
 * @return {!Object} The card shown inside the smart chip preview.
 */
function ticketPreviewCard_(key, ticket, url) {
  return {
    header: {
      title: key + ': ' + (ticket.title || 'Untitled'),
    },
    sections: [{
      widgets: [
        { decoratedText: { topLabel: 'Status', text: ticket.status || 'Unknown' } },
        { decoratedText: { topLabel: 'Assignee', text: assigneeName_(ticket) } },
        {
          buttonList: {
            buttons: [{ text: 'Open ticket', onClick: { openLink: { url: url } } }],
          },
        },
      ],
    }],
  };
}

// ---------------------------------------------------------------------------
// Summarise flow
// ---------------------------------------------------------------------------

/**
 * Reads the document, resolves ticket references, and appends a summary table.
 *
 * @param {string} docId The document ID.
 * @return {!Object} A RenderActions object.
 */
function summariseDocument_(docId) {
  const doc = Docs.Documents.get(docId);
  const keys = findTicketKeys_(doc);

  if (!keys.length) {
    return { action: { notification: { text: 'No ticket references found in this document.' } } };
  }

  const capped = keys.slice(0, MAX_TICKETS_PER_SUMMARY);
  const tickets = [];
  capped.forEach(function (key) {
    try {
      const data = fetchTicket_(key);
      // A 404 means the key was almost certainly a false positive (for example
      // "COVID-19"), so drop it rather than showing an empty row.
      if (data) tickets.push({ key: key, data: data });
    } catch (err) {
      if (err.ticketAuth) throw err; // Auth failures affect every row; surface them.
      console.warn('Skipping ticket ' + key + ': ' + (err.stack || err));
    }
  });

  if (!tickets.length) {
    return { action: { notification: { text: 'No matching tickets could be loaded.' } } };
  }

  insertSummaryTable_(docId, tickets);

  const skipped = keys.length - capped.length;
  const message = 'Inserted a summary of ' + tickets.length + ' ticket(s).' +
      (skipped > 0 ? ' ' + skipped + ' more were not included.' : '');
  return { action: { notification: { text: message } } };
}

/**
 * Collects distinct ticket keys referenced anywhere in the document body, in
 * order of first appearance. Looks at plain text, hyperlink targets, and smart
 * chips (rich links) alike.
 *
 * @param {!Object} doc A Docs API Document resource.
 * @return {!Array<string>} The ticket keys.
 */
function findTicketKeys_(doc) {
  const refs = collectRefs_(doc.body?.content, []);
  const keys = [];
  const seen = {};

  function add(key) {
    if (key && !seen[key]) {
      seen[key] = true;
      keys.push(key);
    }
  }

  refs.forEach(function (ref) {
    add(parseTicketKeyFromUrl_(ref.url));
    TICKET_KEY_RE.lastIndex = 0;
    let match;
    while ((match = TICKET_KEY_RE.exec(ref.text)) !== null) {
      add(match[0]);
    }
  });

  return keys;
}

/**
 * Walks structural elements, gathering {text, url} pairs. Recurses into tables
 * and the table of contents.
 *
 * @param {Array<!Object>} content Structural elements.
 * @param {!Array<!Object>} out Accumulator.
 * @return {!Array<!Object>} out
 */
function collectRefs_(content, out) {
  (content || []).forEach(function (el) {
    if (el.paragraph) {
      (el.paragraph.elements || []).forEach(function (pe) {
        if (pe.textRun) {
          out.push({
            text: pe.textRun.content || '',
            url: pe.textRun.textStyle?.link?.url,
          });
        }
        if (pe.richLink) {
          // Smart chips - including the ones this add-on creates.
          out.push({ text: '', url: pe.richLink.richLinkProperties?.uri });
        }
      });
    }
    if (el.table) {
      (el.table.tableRows || []).forEach(function (row) {
        (row.tableCells || []).forEach(function (cell) {
          collectRefs_(cell.content, out);
        });
      });
    }
    if (el.tableOfContents) {
      collectRefs_(el.tableOfContents.content, out);
    }
  });
  return out;
}

/**
 * Appends a heading and a summary table to the end of the document body.
 *
 * The Docs API cannot insert a populated table in one call: you create the empty
 * table, re-read the document to learn the cell indices, then fill the cells.
 * Cells are filled last-to-first so that each insertion cannot shift the index of
 * a cell not yet written.
 *
 * @param {string} docId The document ID.
 * @param {!Array<!Object>} tickets Objects of {key, data}.
 */
function insertSummaryTable_(docId, tickets) {
  const rows = [SUMMARY_COLUMNS].concat(tickets.map(function (t) {
    return [
      t.key,
      String(t.data.title || ''),
      String(t.data.status || ''),
      assigneeName_(t.data),
    ];
  }));

  Docs.Documents.batchUpdate({
    requests: [
      {
        insertText: {
          endOfSegmentLocation: { segmentId: '' },
          text: '\nTicket summary\n',
        },
      },
      {
        insertTable: {
          endOfSegmentLocation: { segmentId: '' },
          rows: rows.length,
          columns: SUMMARY_COLUMNS.length,
        },
      },
    ],
  }, docId);

  const table = lastTable_(Docs.Documents.get(docId).body?.content);
  if (!table) throw new Error('Could not locate the inserted summary table.');

  const requests = [];
  for (let r = rows.length - 1; r >= 0; r--) {
    for (let c = SUMMARY_COLUMNS.length - 1; c >= 0; c--) {
      const text = rows[r][c];
      if (!text) continue;
      const index = table.tableRows[r].tableCells[c].content[0].paragraph.elements[0].startIndex;
      requests.push({ insertText: { location: { index: index }, text: text } });
    }
  }
  if (requests.length) {
    Docs.Documents.batchUpdate({ requests: requests }, docId);
  }
}

/**
 * @param {Array<!Object>} content Body structural elements.
 * @return {?Object} The last top-level table, or null.
 */
function lastTable_(content) {
  let found = null;
  (content || []).forEach(function (el) {
    if (el.table) found = el.table;
  });
  return found;
}

// ---------------------------------------------------------------------------
// Ticket API
// ---------------------------------------------------------------------------

/**
 * Fetches a single ticket.
 *
 * @param {string} key The ticket key, e.g. "ABC-123".
 * @return {?Object} The ticket, or null if it does not exist.
 */
function fetchTicket_(key) {
  const url = TICKET_API_BASE + '/tickets/' + encodeURIComponent(key);
  const response = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: ticketAuthHeaders_(),
    muteHttpExceptions: true,
  });

  const code = response.getResponseCode();
  if (code === 404) return null;
  if (code === 401 || code === 403) {
    throw ticketAuthError_('Ticket API rejected our credentials (HTTP ' + code + ').');
  }
  if (code !== 200) {
    throw new Error('Ticket API returned HTTP ' + code + ' for ' + key);
  }
  return JSON.parse(response.getContentText());
}

/**
 * @return {!Object} Request headers carrying the ticket API credential.
 */
function ticketAuthHeaders_() {
  const token = PropertiesService.getScriptProperties().getProperty('TICKET_API_TOKEN');
  if (!token) {
    throw ticketAuthError_('The TICKET_API_TOKEN script property is not set.');
  }
  return { Authorization: 'Bearer ' + token };
}

/**
 * @param {string} message Internal message.
 * @return {!Error} An error tagged as an authentication failure.
 */
function ticketAuthError_(message) {
  const err = new Error(message);
  err.ticketAuth = true;
  return err;
}

/**
 * Extracts the ticket key from a browse URL, ignoring any query or fragment.
 *
 * @param {?string} url A candidate URL.
 * @return {?string} The ticket key, or null.
 */
function parseTicketKeyFromUrl_(url) {
  if (!url || url.indexOf(TICKET_BROWSE_PREFIX) !== 0) return null;
  const tail = url.slice(TICKET_BROWSE_PREFIX.length).split(/[?#/]/)[0];
  const match = /^[A-Z][A-Z0-9]{1,9}-\d+$/.exec(tail);
  return match ? match[0] : null;
}

/**
 * @param {?Object} ticket A ticket resource.
 * @return {string} A display name for the assignee.
 */
function assigneeName_(ticket) {
  const assignee = ticket?.assignee;
  if (!assignee) return 'Unassigned';
  if (typeof assignee === 'string') return assignee;
  return assignee.displayName || assignee.name || assignee.email || 'Unassigned';
}

/**
 * Turns an internal error into something safe and useful for the user. Never
 * surfaces a stack trace.
 *
 * @param {!Error} err The error.
 * @return {string} A short user-facing message.
 */
function userMessage_(err) {
  if (err.ticketAuth) {
    return 'Could not sign in to the ticket system. Please contact your administrator.';
  }
  return 'Something went wrong summarising this document. Please try again.';
}
