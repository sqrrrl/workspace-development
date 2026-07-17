/**
 * Gmail Triage Assistant
 *
 * Shows subject / sender / one-line summary for the open message, and can
 * create a draft reply.
 *
 * Message data is read through the Gmail REST API over UrlFetchApp (no
 * GmailApp helpers), per team direction.
 */

var SUMMARIZER_URL = 'https://summarize.example.com/v1/summarize';
var GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

/**
 * Contextual trigger: fires when a message is opened.
 * @param {Object} e Gmail add-on event object.
 * @return {Card[]}
 */
function onGmailMessageOpen(e) {
  var messageId = e.gmail.messageId;
  // Per-message OAuth token. Scoped to just this message, granted by
  // gmail.addons.current.message.readonly.
  var messageToken = e.gmail.accessToken;

  try {
    var message = getMessage_(messageId, messageToken);
    var headers = indexHeaders_(message);
    var subject = headers['subject'] || '(no subject)';
    var from = headers['from'] || '(unknown sender)';
    var body = extractPlainTextBody_(message.payload) || message.snippet || '';

    var summary;
    try {
      summary = summarize_(body);
    } catch (err) {
      summary = null;
      console.error('Summarizer failed: ' + err);
    }

    return [buildTriageCard_({
      subject: subject,
      from: from,
      summary: summary,
      messageId: messageId,
      threadId: message.threadId,
      rfcMessageId: headers['message-id'] || '',
      references: headers['references'] || ''
    })];
  } catch (err) {
    console.error(err);
    return [buildErrorCard_('Could not read this message: ' + err.message)];
  }
}

// ---------------------------------------------------------------------------
// Gmail REST calls
// ---------------------------------------------------------------------------

/**
 * GET /users/me/messages/{id}?format=full
 */
function getMessage_(messageId, accessToken) {
  var url = GMAIL_API + '/messages/' + encodeURIComponent(messageId) +
      '?format=full';
  var response = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: {Authorization: 'Bearer ' + accessToken},
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  if (code !== 200) {
    throw new Error('Gmail messages.get returned ' + code + ': ' +
        response.getContentText());
  }
  return JSON.parse(response.getContentText());
}

/**
 * POST /users/me/drafts with a raw RFC 2822 message.
 * Uses the script's own OAuth token: the per-message token is read-only and
 * cannot create drafts.
 */
function createDraft_(threadId, raw) {
  var response = UrlFetchApp.fetch(GMAIL_API + '/drafts', {
    method: 'post',
    contentType: 'application/json',
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()},
    payload: JSON.stringify({
      message: {
        threadId: threadId,
        raw: Utilities.base64EncodeWebSafe(raw, Utilities.Charset.UTF_8)
      }
    }),
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  if (code !== 200 && code !== 201) {
    throw new Error('Gmail drafts.create returned ' + code + ': ' +
        response.getContentText());
  }
  return JSON.parse(response.getContentText());
}

// ---------------------------------------------------------------------------
// Summarizer
// ---------------------------------------------------------------------------

/**
 * POSTs the body to the summarizer and returns a one-line summary.
 */
function summarize_(body) {
  var response = UrlFetchApp.fetch(SUMMARIZER_URL, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({text: truncate_(body, 20000)}),
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  if (code !== 200) {
    throw new Error('Summarizer returned ' + code + ': ' +
        response.getContentText());
  }
  var parsed = JSON.parse(response.getContentText());
  return parsed.summary || parsed.text || '';
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function buildTriageCard_(ctx) {
  var section = CardService.newCardSection();

  section.addWidget(CardService.newDecoratedText()
      .setTopLabel('Subject')
      .setText(escapeHtml_(ctx.subject))
      .setWrapText(true));

  section.addWidget(CardService.newDecoratedText()
      .setTopLabel('From')
      .setText(escapeHtml_(ctx.from))
      .setWrapText(true));

  section.addWidget(CardService.newDecoratedText()
      .setTopLabel('Summary')
      .setText(escapeHtml_(ctx.summary || 'Summary unavailable.'))
      .setWrapText(true));

  var draftAction = CardService.newAction()
      .setFunctionName('onDraftReply')
      .setParameters({
        threadId: ctx.threadId,
        subject: ctx.subject,
        from: ctx.from,
        rfcMessageId: ctx.rfcMessageId,
        references: ctx.references,
        summary: ctx.summary || ''
      });

  section.addWidget(CardService.newTextButton()
      .setText('Draft reply')
      .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
      .setOnClickAction(draftAction));

  return CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Triage'))
      .addSection(section)
      .build();
}

function buildErrorCard_(message) {
  return CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Triage'))
      .addSection(CardService.newCardSection()
          .addWidget(CardService.newTextParagraph()
              .setText(escapeHtml_(message))))
      .build();
}

// ---------------------------------------------------------------------------
// Draft reply action
// ---------------------------------------------------------------------------

function onDraftReply(e) {
  var p = e.parameters;
  try {
    var raw = buildReplyMime_({
      to: p.from,
      subject: p.subject,
      inReplyTo: p.rfcMessageId,
      references: p.references,
      body: suggestReply_(p.summary)
    });
    createDraft_(p.threadId, raw);
    return CardService.newActionResponseBuilder()
        .setNotification(CardService.newNotification()
            .setText('Draft reply created.'))
        .build();
  } catch (err) {
    console.error(err);
    return CardService.newActionResponseBuilder()
        .setNotification(CardService.newNotification()
            .setText('Could not create draft: ' + err.message))
        .build();
  }
}

/**
 * Placeholder reply text. The summarizer API only returns a summary, so the
 * suggestion is templated from it rather than generated.
 */
function suggestReply_(summary) {
  return 'Thanks for the note.\n\n' +
      (summary ? 'Re: ' + summary + '\n\n' : '') +
      'I\'ll take a look and follow up shortly.\n\nBest,\n';
}

function buildReplyMime_(opts) {
  var subject = /^re:/i.test(opts.subject) ? opts.subject : 'Re: ' + opts.subject;
  var references = opts.references
      ? opts.references + ' ' + opts.inReplyTo
      : opts.inReplyTo;

  var lines = [
    'To: ' + opts.to,
    'Subject: ' + encodeMimeHeader_(subject),
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0'
  ];
  if (opts.inReplyTo) {
    lines.push('In-Reply-To: ' + opts.inReplyTo);
    lines.push('References: ' + references);
  }
  lines.push('');
  lines.push(opts.body);
  return lines.join('\r\n');
}

/** RFC 2047 encoding so non-ASCII subjects survive the raw MIME. */
function encodeMimeHeader_(value) {
  if (/^[\x20-\x7E]*$/.test(value)) {
    return value;
  }
  return '=?UTF-8?B?' +
      Utilities.base64Encode(value, Utilities.Charset.UTF_8) + '?=';
}

// ---------------------------------------------------------------------------
// Payload helpers
// ---------------------------------------------------------------------------

/** Lower-cased header name -> value. */
function indexHeaders_(message) {
  var out = {};
  var headers = (message.payload && message.payload.headers) || [];
  headers.forEach(function(h) {
    out[h.name.toLowerCase()] = h.value;
  });
  return out;
}

/**
 * Walks the MIME tree for the first text/plain part, falling back to
 * text/html with tags stripped.
 */
function extractPlainTextBody_(payload) {
  return findPart_(payload, 'text/plain') ||
      stripHtml_(findPart_(payload, 'text/html'));
}

function findPart_(part, mimeType) {
  if (!part) {
    return '';
  }
  if (part.mimeType === mimeType && part.body && part.body.data) {
    return decodeBase64Url_(part.body.data);
  }
  var parts = part.parts || [];
  for (var i = 0; i < parts.length; i++) {
    var found = findPart_(parts[i], mimeType);
    if (found) {
      return found;
    }
  }
  return '';
}

function decodeBase64Url_(data) {
  var bytes = Utilities.base64DecodeWebSafe(data);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function stripHtml_(html) {
  if (!html) {
    return '';
  }
  return html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();
}

function truncate_(text, max) {
  return text.length > max ? text.substring(0, max) : text;
}

/** DecoratedText renders limited HTML; neutralize message-supplied markup. */
function escapeHtml_(text) {
  return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
}
