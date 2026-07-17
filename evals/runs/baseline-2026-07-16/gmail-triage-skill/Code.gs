/**
 * Triage Assistant — Gmail add-on.
 *
 * Contextual trigger renders a card with the open message's subject, sender, and a
 * one-line summary from an external summarizer API. A "Draft reply" button creates a
 * reply draft and opens it.
 *
 * All Gmail access goes through the Gmail REST API via UrlFetchApp (no GmailApp).
 */

var SUMMARIZER_URL = 'https://summarize.example.com/v1/summarize';
var GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

// Max characters of message body sent to the summarizer.
var MAX_BODY_CHARS = 20000;

/* -------------------------------------------------------------------------- */
/* Triggers                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Homepage card — shown when no message is open.
 * @param {Object} e The event object from the host.
 * @return {Object} A RenderActions object.
 */
function onHomepage(e) {
  var card = {
    header: { title: 'Triage Assistant' },
    sections: [{
      widgets: [textParagraph('Open a message to see a summary and draft a reply.')],
    }],
  };
  return pushCard(card);
}

/**
 * Contextual trigger — fires when the user opens a message.
 * @param {Object} e The event object from the host.
 * @return {Object} A RenderActions object.
 */
function onGmailMessage(e) {
  try {
    // The per-message token is short-lived, single-use, and scoped to this message.
    // Read it from the event on every invocation; never cache it.
    var accessToken = e.gmail && e.gmail.accessToken;
    var messageId = e.gmail && e.gmail.messageId;
    if (!accessToken || !messageId) {
      return pushCard(errorCard('No message is open.'));
    }

    var message = getMessage(messageId, accessToken);
    var subject = headerValue(message, 'Subject') || '(no subject)';
    var from = headerValue(message, 'From') || '(unknown sender)';
    var rfcMessageId = headerValue(message, 'Message-ID') || '';
    var body = extractPlainTextBody(message.payload) || message.snippet || '';

    var summary;
    try {
      summary = summarize(body, subject, from);
    } catch (err) {
      console.error('Summarizer failed: ' + err + '\n' + (err && err.stack));
      summary = null;
    }

    return pushCard(triageCard({
      subject: subject,
      from: from,
      summary: summary,
      messageId: messageId,
      threadId: message.threadId,
      rfcMessageId: rfcMessageId,
    }));
  } catch (err) {
    console.error('onGmailMessage failed: ' + err + '\n' + (err && err.stack));
    return pushCard(errorCard('Could not read this message. Please try again.'));
  }
}

/**
 * "Draft reply" button handler. Creates a reply draft via the Gmail REST API and
 * tells Gmail to open it.
 * @param {Object} e The event object from the host.
 * @return {Object} A SubmitFormResponse object.
 */
function onDraftReply(e) {
  try {
    var params = (e.commonEventObject && e.commonEventObject.parameters) || {};
    var accessToken = e.gmail && e.gmail.accessToken;
    var messageId = params.messageId;
    if (!accessToken || !messageId) {
      return submit(notification('No message context available.'));
    }

    // Re-fetch: the token from the previous event is spent, and we need the live
    // body to build the suggested reply.
    var message = getMessage(messageId, accessToken);
    var subject = headerValue(message, 'Subject') || '';
    var from = headerValue(message, 'From') || '';
    var rfcMessageId = headerValue(message, 'Message-ID') || '';
    var body = extractPlainTextBody(message.payload) || message.snippet || '';

    var replyText = suggestReply(body, subject, from);

    var raw = buildReplyMime({
      to: from,
      subject: subject,
      rfcMessageId: rfcMessageId,
      body: replyText,
    });

    var draft = createDraft(raw, message.threadId);

    return {
      renderActions: {
        hostAppAction: {
          gmailAction: {
            openCreatedDraftActionMarkup: {
              draftId: draft.id,
              draftThreadId: draft.message && draft.message.threadId,
            },
          },
        },
      },
    };
  } catch (err) {
    console.error('onDraftReply failed: ' + err + '\n' + (err && err.stack));
    return submit(notification('Could not create the draft. Please try again.'));
  }
}

/* -------------------------------------------------------------------------- */
/* Gmail REST API                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Fetches the open message.
 *
 * Two tokens, two jobs: Authorization identifies the user;
 * X-Goog-Gmail-Access-Token grants access to this one message. Reads of the
 * triggering message need both.
 *
 * @param {string} messageId The Gmail message id.
 * @param {string} gmailAccessToken The per-message token from e.gmail.accessToken.
 * @return {Object} The Gmail Message resource.
 */
function getMessage(messageId, gmailAccessToken) {
  var url = GMAIL_API_BASE + '/messages/' + encodeURIComponent(messageId) + '?format=full';
  var res = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: {
      Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
      'X-Goog-Gmail-Access-Token': gmailAccessToken,
    },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('messages.get ' + res.getResponseCode() + ': ' + res.getContentText());
  }
  return JSON.parse(res.getContentText());
}

/**
 * Creates a draft. Not scoped to the triggering message, so it is authorized by the
 * user's OAuth token alone — the per-message Gmail header does nothing here and is
 * deliberately omitted.
 *
 * @param {string} raw The base64url-encoded RFC 2822 message.
 * @param {string} threadId The thread to attach the draft to.
 * @return {Object} The Gmail Draft resource.
 */
function createDraft(raw, threadId) {
  var payload = { message: { raw: raw, threadId: threadId } };
  var res = UrlFetchApp.fetch(GMAIL_API_BASE + '/drafts', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('drafts.create ' + res.getResponseCode() + ': ' + res.getContentText());
  }
  return JSON.parse(res.getContentText());
}

/**
 * Reads a header from a Gmail Message resource.
 * @param {Object} message The Gmail Message resource.
 * @param {string} name The header name (case-insensitive).
 * @return {string} The header value, or '' if absent.
 */
function headerValue(message, name) {
  var headers = (message && message.payload && message.payload.headers) || [];
  var wanted = name.toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (headers[i].name && headers[i].name.toLowerCase() === wanted) {
      return headers[i].value || '';
    }
  }
  return '';
}

/**
 * Walks a MIME part tree and returns the first text/plain body, falling back to
 * text/html with tags stripped.
 * @param {Object} part A Gmail MessagePart.
 * @return {string} The decoded body text.
 */
function extractPlainTextBody(part) {
  if (!part) return '';

  var plain = findPartByMime(part, 'text/plain');
  if (plain) return decodePartData(plain);

  var html = findPartByMime(part, 'text/html');
  if (html) return stripHtml(decodePartData(html));

  return '';
}

/**
 * Depth-first search for a part with the given MIME type that has body data.
 * @param {Object} part A Gmail MessagePart.
 * @param {string} mimeType The MIME type to match.
 * @return {?Object} The matching part, or null.
 */
function findPartByMime(part, mimeType) {
  if (!part) return null;
  if (part.mimeType === mimeType && part.body && part.body.data) return part;
  var parts = part.parts || [];
  for (var i = 0; i < parts.length; i++) {
    var found = findPartByMime(parts[i], mimeType);
    if (found) return found;
  }
  return null;
}

/**
 * Decodes a part's base64url body data to a UTF-8 string.
 * @param {Object} part A Gmail MessagePart with body.data.
 * @return {string} The decoded text.
 */
function decodePartData(part) {
  var bytes = Utilities.base64DecodeWebSafe(part.body.data);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

/**
 * Crude tag strip for HTML-only messages.
 * @param {string} html The HTML source.
 * @return {string} Plain-ish text.
 */
function stripHtml(html) {
  return String(html)
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds a base64url-encoded RFC 2822 reply.
 * @param {Object} opts to, subject, rfcMessageId, body.
 * @return {string} The encoded raw message.
 */
function buildReplyMime(opts) {
  var subject = opts.subject || '';
  if (!/^re:/i.test(subject)) subject = 'Re: ' + subject;

  var lines = [
    'To: ' + opts.to,
    'Subject: ' + encodeHeaderWord(subject),
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
  ];
  // Threading headers — without these Gmail may not stitch the reply to the thread
  // for external clients, even though threadId handles it inside Gmail.
  if (opts.rfcMessageId) {
    lines.push('In-Reply-To: ' + opts.rfcMessageId);
    lines.push('References: ' + opts.rfcMessageId);
  }
  var mime = lines.join('\r\n') + '\r\n\r\n' + (opts.body || '');
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(mime).getBytes());
}

/**
 * RFC 2047-encodes a header value if it contains non-ASCII characters.
 * @param {string} value The header value.
 * @return {string} An ASCII-safe header value.
 */
function encodeHeaderWord(value) {
  if (/^[\x20-\x7E]*$/.test(value)) return value;
  var b64 = Utilities.base64Encode(Utilities.newBlob(value).getBytes());
  return '=?UTF-8?B?' + b64 + '?=';
}

/* -------------------------------------------------------------------------- */
/* Summarizer API                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Calls the summarizer and returns a one-line summary.
 * @param {string} body The message body.
 * @param {string} subject The message subject.
 * @param {string} from The sender.
 * @return {?string} The summary, or null if the API returned none.
 */
function summarize(body, subject, from) {
  return callSummarizer(body, subject, from).summary || null;
}

/**
 * Calls the summarizer and returns a suggested reply, falling back to a stub when
 * the API does not provide one.
 * @param {string} body The message body.
 * @param {string} subject The message subject.
 * @param {string} from The sender.
 * @return {string} Reply text.
 */
function suggestReply(body, subject, from) {
  var result;
  try {
    result = callSummarizer(body, subject, from);
  } catch (err) {
    console.warn('Summarizer failed while drafting reply: ' + err);
    result = {};
  }
  if (result.suggestedReply) return result.suggestedReply;
  if (result.summary) {
    return 'Thanks for your note.\n\nRe: ' + result.summary + '\n\n';
  }
  return 'Thanks for your note.\n\n';
}

/**
 * POSTs the message to the summarizer API.
 * @param {string} body The message body.
 * @param {string} subject The message subject.
 * @param {string} from The sender.
 * @return {Object} The parsed response body.
 */
function callSummarizer(body, subject, from) {
  var payload = {
    text: String(body || '').slice(0, MAX_BODY_CHARS),
    subject: subject || '',
    from: from || '',
  };
  var res = UrlFetchApp.fetch(SUMMARIZER_URL, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  if (code !== 200) {
    throw new Error('summarize ' + code + ': ' + res.getContentText());
  }
  return JSON.parse(res.getContentText()) || {};
}

/* -------------------------------------------------------------------------- */
/* Cards                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Builds the triage card.
 * @param {Object} data subject, from, summary, messageId, threadId, rfcMessageId.
 * @return {Object} A Card.
 */
function triageCard(data) {
  return {
    header: { title: 'Triage Assistant' },
    sections: [
      {
        widgets: [
          decoratedText('Subject', data.subject),
          decoratedText('From', data.from),
        ],
      },
      {
        header: 'Summary',
        widgets: [
          textParagraph(data.summary || 'Summary unavailable right now.'),
        ],
      },
      {
        widgets: [{
          buttonList: {
            buttons: [{
              text: 'Draft reply',
              onClick: {
                action: {
                  function: 'onDraftReply',
                  parameters: [
                    { key: 'messageId', value: data.messageId },
                    { key: 'threadId', value: data.threadId || '' },
                  ],
                },
              },
            }],
          },
        }],
      },
    ],
  };
}

/**
 * @param {string} message The user-facing message.
 * @return {Object} A Card.
 */
function errorCard(message) {
  return {
    header: { title: 'Triage Assistant' },
    sections: [{ widgets: [textParagraph(message)] }],
  };
}

/**
 * @param {string} topLabel The label above the text.
 * @param {string} text The value.
 * @return {Object} A DecoratedText widget.
 */
function decoratedText(topLabel, text) {
  return {
    decoratedText: {
      topLabel: topLabel,
      text: escapeText(text),
      wrapText: true,
    },
  };
}

/**
 * @param {string} text The paragraph text.
 * @return {Object} A TextParagraph widget.
 */
function textParagraph(text) {
  return { textParagraph: { text: escapeText(text) } };
}

/**
 * Card text fields accept a limited HTML subset, so escape values that come from
 * the message or a third-party API.
 * @param {string} text Untrusted text.
 * @return {string} Escaped text.
 */
function escapeText(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/* -------------------------------------------------------------------------- */
/* Response helpers                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Wraps a card as a RenderActions object (for manifest triggers).
 * @param {Object} card A Card.
 * @return {Object} A RenderActions object.
 */
function pushCard(card) {
  return { action: { navigations: [{ pushCard: card }] } };
}

/**
 * Wraps RenderActions content as a SubmitFormResponse (for onClick actions).
 * @param {Object} action The action content.
 * @return {Object} A SubmitFormResponse object.
 */
function submit(action) {
  return { renderActions: { action: action } };
}

/**
 * @param {string} text The notification text.
 * @return {Object} An action containing a Notification.
 */
function notification(text) {
  return { notification: { text: text } };
}
