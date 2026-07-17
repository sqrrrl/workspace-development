/**
 * Ticket Tools — Google Workspace Add-on for Google Docs.
 *
 * Two features:
 *   1. Link previews (smart chips) for https://tickets.example.com/browse/ABC-123
 *   2. A homepage button that scans the open document for ticket references and
 *      inserts a summary table. Document access is requested on demand via the
 *      Editor file-scope flow (drive.file).
 */

const TICKET_API_BASE = 'https://tickets.example.com/api';
const TICKET_BROWSE_BASE = 'https://tickets.example.com/browse';

/** Matches ticket keys like ABC-123, PROJ2-4567. */
const TICKET_KEY_RE = /\b([A-Z][A-Z0-9]+)-(\d+)\b/g;

/** Cache preview lookups briefly so repeated chips don't hammer the API. */
const CACHE_TTL_SECONDS = 300;

// ---------------------------------------------------------------------------
// Link preview (smart chip)
// ---------------------------------------------------------------------------

/**
 * linkPreviewTriggers handler. Invoked when a user pastes/typed a matching URL.
 * @param {Object} event The link preview event.
 * @return {LinkPreview} The chip + preview card, or null to leave the raw link.
 */
function onTicketLinkPreview(event) {
  const url = event.docs.matchedUrl.url;
  const key = extractTicketKeyFromUrl_(url);
  if (!key) {
    return null; // Not a ticket URL we understand; leave the plain link alone.
  }

  let ticket;
  try {
    ticket = fetchTicket_(key);
  } catch (err) {
    console.warn('Ticket preview failed for ' + key + ': ' + err);
    return null; // Never render a broken chip; fall back to the plain link.
  }
  if (!ticket) {
    return null;
  }

  const card = CardService.newCardBuilder()
    .setHeader(
      CardService.newCardHeader()
        .setTitle(ticket.key)
        .setSubtitle(ticket.title || '')
    )
    .addSection(
      CardService.newCardSection()
        .addWidget(
          CardService.newDecoratedText()
            .setTopLabel('Status')
            .setText(ticket.status || 'Unknown')
            .setStartIcon(
              CardService.newIconImage().setIcon(CardService.Icon.BOOKMARK)
            )
        )
        .addWidget(
          CardService.newDecoratedText()
            .setTopLabel('Assignee')
            .setText(ticket.assignee || 'Unassigned')
            .setStartIcon(
              CardService.newIconImage().setIcon(CardService.Icon.PERSON)
            )
        )
        .addWidget(
          CardService.newTextButton()
            .setText('Open ticket')
            .setOpenLink(CardService.newOpenLink().setUrl(ticketUrl_(ticket.key)))
        )
    )
    .build();

  return CardService.newLinkPreview()
    // Chip text shown inline in the doc.
    .setTitle(ticket.key + ' — ' + truncate_(ticket.title || '', 60))
    .setPreviewCard(card);
}

// ---------------------------------------------------------------------------
// Homepage / summarise flow
// ---------------------------------------------------------------------------

/**
 * Generic (non-Docs) homepage. Present if the add-on is ever surfaced elsewhere.
 */
function onHomepage(event) {
  return simpleCard_(
    'Ticket Tools',
    'Open a Google Doc to summarise the tickets it mentions.'
  );
}

/**
 * Docs homepage trigger. Shows the "Summarise tickets in this doc" button.
 * @param {Object} event The add-on event object.
 */
function onDocsHomepage(event) {
  const hasFileScope =
    event && event.docs && event.docs.addonHasFileScopePermission;

  const section = CardService.newCardSection();

  if (hasFileScope) {
    section.addWidget(
      CardService.newTextParagraph().setText(
        'Scans this document for ticket references (e.g. ABC-123) and inserts a ' +
          'summary table at your cursor.'
      )
    );
    section.addWidget(
      CardService.newTextButton()
        .setText('Summarise tickets in this doc')
        .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
        .setOnClickAction(
          CardService.newAction().setFunctionName('onSummariseTickets')
        )
    );
  } else {
    section.addWidget(
      CardService.newTextParagraph().setText(
        'To summarise the tickets mentioned in this document, Ticket Tools needs ' +
          'your permission to read the document you have open. It only ever ' +
          'accesses documents you explicitly grant.'
      )
    );
    section.addWidget(
      CardService.newTextButton()
        .setText('Grant access to this document')
        .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
        .setOnClickAction(
          CardService.newAction().setFunctionName('onRequestFileScope')
        )
    );
  }

  return CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Ticket Tools'))
    .addSection(section)
    .build();
}

/**
 * Asks Docs to show the per-document consent prompt for the active document.
 */
function onRequestFileScope(event) {
  return CardService.newEditorFileScopeActionResponseBuilder()
    .requestFileScopeForActiveDocument()
    .build();
}

/**
 * onFileScopeGrantedTrigger handler: re-render the homepage now that we can read.
 */
function onFileScopeGranted(event) {
  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().updateCard(onDocsHomepage(event))
    )
    .setNotification(
      CardService.newNotification().setText('Document access granted.')
    )
    .build();
}

/**
 * Reads the document, resolves ticket keys, inserts a summary table.
 */
function onSummariseTickets(event) {
  // Defensive: the button is only shown with file scope, but the grant can be
  // revoked between render and click.
  if (!(event && event.docs && event.docs.addonHasFileScopePermission)) {
    return CardService.newEditorFileScopeActionResponseBuilder()
      .requestFileScopeForActiveDocument()
      .build();
  }

  const doc = DocumentApp.getActiveDocument();
  const body = doc.getBody();
  const keys = findTicketKeys_(body.getText());

  if (keys.length === 0) {
    return notify_('No ticket references found in this document.');
  }

  const tickets = [];
  const failed = [];
  keys.forEach(function (key) {
    try {
      const ticket = fetchTicket_(key);
      if (ticket) {
        tickets.push(ticket);
      } else {
        failed.push(key);
      }
    } catch (err) {
      console.warn('Lookup failed for ' + key + ': ' + err);
      failed.push(key);
    }
  });

  if (tickets.length === 0) {
    return notify_('Found ' + keys.length + ' reference(s) but none could be loaded.');
  }

  insertSummaryTable_(doc, tickets);

  let message = 'Inserted a summary of ' + tickets.length + ' ticket(s).';
  if (failed.length) {
    message += ' Skipped: ' + failed.join(', ') + '.';
  }
  return notify_(message);
}

/**
 * Inserts the summary table at the cursor, or appends it if there is no cursor.
 */
function insertSummaryTable_(doc, tickets) {
  const rows = [['Ticket', 'Title', 'Status', 'Assignee']];
  tickets.forEach(function (t) {
    rows.push([
      t.key,
      t.title || '',
      t.status || '',
      t.assignee || 'Unassigned'
    ]);
  });

  const body = doc.getBody();
  const cursor = doc.getCursor();
  let table;

  if (cursor) {
    // Find the body-level element containing the cursor so we can insert after it.
    let element = cursor.getElement();
    while (element && element.getParent() && element.getParent().getType() !==
        DocumentApp.ElementType.BODY_SECTION) {
      element = element.getParent();
    }
    if (element) {
      const index = body.getChildIndex(element);
      body.insertParagraph(index + 1, 'Ticket summary')
        .setHeading(DocumentApp.ParagraphHeading.HEADING2);
      table = body.insertTable(index + 2, rows);
    }
  }

  if (!table) {
    body.appendParagraph('Ticket summary')
      .setHeading(DocumentApp.ParagraphHeading.HEADING2);
    table = body.appendTable(rows);
  }

  // Bold the header row and link each ticket key back to the ticket system.
  const header = table.getRow(0);
  for (let c = 0; c < header.getNumCells(); c++) {
    header.getCell(c).editAsText().setBold(true);
  }
  for (let r = 1; r < table.getNumRows(); r++) {
    const keyCell = table.getRow(r).getCell(0);
    keyCell.editAsText().setLinkUrl(ticketUrl_(tickets[r - 1].key));
  }
  return table;
}

// ---------------------------------------------------------------------------
// Ticket system client
// ---------------------------------------------------------------------------

/**
 * Fetches one ticket. Returns null for 404 / unknown keys.
 * @return {?{key: string, title: string, status: string, assignee: string}}
 */
function fetchTicket_(key) {
  const cache = CacheService.getUserCache();
  const cacheKey = 'ticket:' + key;
  const cached = cache.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const response = UrlFetchApp.fetch(
    TICKET_API_BASE + '/tickets/' + encodeURIComponent(key),
    {
      method: 'get',
      muteHttpExceptions: true,
      headers: ticketAuthHeaders_()
    }
  );

  const code = response.getResponseCode();
  if (code === 404) {
    return null;
  }
  if (code < 200 || code >= 300) {
    throw new Error('Ticket API returned HTTP ' + code);
  }

  const raw = JSON.parse(response.getContentText());
  const ticket = normaliseTicket_(key, raw);
  cache.put(cacheKey, JSON.stringify(ticket), CACHE_TTL_SECONDS);
  return ticket;
}

/**
 * Maps the API payload onto the shape the UI uses. Adjust the field names here
 * if the real API differs — this is the only place that knows the wire format.
 */
function normaliseTicket_(key, raw) {
  return {
    key: raw.key || key,
    title: raw.title || raw.summary || '',
    status: raw.status && raw.status.name ? raw.status.name : raw.status || '',
    assignee:
      raw.assignee && raw.assignee.displayName
        ? raw.assignee.displayName
        : raw.assignee || ''
  };
}

/**
 * Auth headers for the ticket API.
 *
 * Placeholder: stores a personal API token in user properties. Replace with
 * whatever the real API expects (see NOTES.md).
 */
function ticketAuthHeaders_() {
  const token = PropertiesService.getUserProperties().getProperty('TICKET_API_TOKEN');
  return token ? { Authorization: 'Bearer ' + token } : {};
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Pulls ABC-123 out of https://tickets.example.com/browse/ABC-123?foo=1 */
function extractTicketKeyFromUrl_(url) {
  const match = /\/browse\/([A-Z][A-Z0-9]+-\d+)/.exec(url);
  return match ? match[1] : null;
}

function ticketUrl_(key) {
  return TICKET_BROWSE_BASE + '/' + key;
}

/** Returns unique ticket keys in document order. */
function findTicketKeys_(text) {
  const seen = {};
  const keys = [];
  let match;
  TICKET_KEY_RE.lastIndex = 0;
  while ((match = TICKET_KEY_RE.exec(text)) !== null) {
    const key = match[0];
    if (!seen[key]) {
      seen[key] = true;
      keys.push(key);
    }
  }
  return keys;
}

function truncate_(text, max) {
  return text.length > max ? text.substring(0, max - 1) + '…' : text;
}

function notify_(message) {
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(message))
    .build();
}

function simpleCard_(title, text) {
  return CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle(title))
    .addSection(
      CardService.newCardSection().addWidget(
        CardService.newTextParagraph().setText(text)
      )
    )
    .build();
}
