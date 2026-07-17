/**
 * Example Meet — Google Calendar add-on
 *
 * Provides:
 *   1. "Example Meet" as a conferencing option on Calendar events (createConference).
 *   2. An event-open card listing attendees + response status, with a "Copy join link"
 *      button in the brand colour.
 *
 * Backend: https://meet.example.com/api
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

var API_BASE = 'https://meet.example.com/api';
var SIGN_IN_URL = 'https://meet.example.com/oauth/authorize';
var BRAND_COLOUR = '#5203fc';
var LOGO_URL = 'https://meet.example.com/assets/logo-96.png';

/** Key under which we cache the user's Example Meet API token. */
var TOKEN_PROPERTY = 'exampleMeetToken';

/** How long (ms) to let a single API call run before we treat it as unavailable. */
var API_TIMEOUT_HINT_MS = 10000;

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------

/**
 * Returns the stored Example Meet token for the current user, or null if the
 * user has not signed in to our service yet.
 *
 * NOTE: this is a placeholder for a real OAuth flow — see NOTES.md.
 */
function getToken_() {
  var token = PropertiesService.getUserProperties().getProperty(TOKEN_PROPERTY);
  return token ? token : null;
}

/**
 * Builds the URL the user visits to connect their Example Meet account.
 * State carries nothing sensitive; the callback web app stores the token.
 */
function buildSignInUrl_() {
  return SIGN_IN_URL +
      '?client_id=calendar-addon' +
      '&response_type=code' +
      '&redirect_uri=' + encodeURIComponent(getCallbackUrl_()) +
      '&scope=' + encodeURIComponent('conferences.write profile.read');
}

/**
 * The redirect target for the sign-in flow. In a deployed add-on this is the
 * add-on's own callback (a published web app or a service-side handler).
 */
function getCallbackUrl_() {
  return 'https://meet.example.com/oauth/addon-callback';
}

/**
 * Thrown from a card-producing function when we need the user to sign in.
 * Google renders this as an "Authorize access" prompt inside the add-on.
 */
function throwSignInException_() {
  CardService.newAuthorizationException()
      .setAuthorizationUrl(buildSignInUrl_())
      .setResourceDisplayName('Example Meet')
      .setCustomUiCallback('buildSignInCard')
      .throwException();
}

/** Custom sign-in card shown instead of the default authorization prompt. */
function buildSignInCard() {
  var card = CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader()
          .setTitle('Sign in to Example Meet')
          .setImageUrl(LOGO_URL));

  var section = CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText(
          'Connect your Example Meet account to create and manage meetings ' +
          'from Google Calendar.'))
      .addWidget(CardService.newTextButton()
          .setText('Sign in')
          .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
          .setBackgroundColor(BRAND_COLOUR)
          .setAuthorizationAction(CardService.newAuthorizationAction()
              .setAuthorizationUrl(buildSignInUrl_())));

  return card.addSection(section).build();
}

// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------

/**
 * Calls the Example Meet API.
 *
 * @return {{ok: boolean, status: number, body: Object, reason: string}}
 *   reason is one of: '', 'unauthenticated', 'unavailable'
 */
function apiFetch_(path, method, payload) {
  var token = getToken_();
  if (!token) {
    return {ok: false, status: 0, body: null, reason: 'unauthenticated'};
  }

  var options = {
    method: method || 'get',
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json'
    }
  };
  if (payload) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }

  var response;
  try {
    response = UrlFetchApp.fetch(API_BASE + path, options);
  } catch (err) {
    // Network failure, DNS, TLS, or Apps Script's own fetch timeout.
    console.error('Example Meet API unreachable: ' + err);
    return {ok: false, status: 0, body: null, reason: 'unavailable'};
  }

  var status = response.getResponseCode();
  var text = response.getContentText();
  var body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (parseErr) {
    body = null;
  }

  if (status === 401 || status === 403) {
    // Token expired or revoked — drop it so the next call re-prompts.
    PropertiesService.getUserProperties().deleteProperty(TOKEN_PROPERTY);
    return {ok: false, status: status, body: body, reason: 'unauthenticated'};
  }
  if (status >= 500 || status === 429) {
    console.error('Example Meet API error ' + status + ': ' + text);
    return {ok: false, status: status, body: body, reason: 'unavailable'};
  }
  if (status >= 400) {
    console.error('Example Meet API rejected request ' + status + ': ' + text);
    return {ok: false, status: status, body: body, reason: 'rejected'};
  }
  return {ok: true, status: status, body: body, reason: ''};
}

// ---------------------------------------------------------------------------
// 1. Conferencing: onCreateFunction
// ---------------------------------------------------------------------------

/**
 * Called by Calendar when the user picks "Example Meet" on an event.
 * Must return a ConferenceData, either populated or carrying a ConferenceError.
 *
 * @param {Object} e conference create event: {eventId, calendarId}
 * @return {ConferenceData}
 */
function createConference(e) {
  var result = apiFetch_('/conferences', 'post', {
    externalId: e.eventId,
    calendarId: e.calendarId,
    source: 'google-calendar-addon'
  });

  if (!result.ok) {
    if (result.reason === 'unauthenticated') {
      return conferenceError_(
          ConferenceDataService.ConferenceErrorType.AUTHENTICATION,
          buildSignInUrl_());
    }
    if (result.reason === 'unavailable') {
      // TEMPORARY tells Calendar to offer the user a retry.
      return conferenceError_(
          ConferenceDataService.ConferenceErrorType.TEMPORARY);
    }
    // 4xx that isn't auth: nothing the user can retry into success.
    return conferenceError_(
        ConferenceDataService.ConferenceErrorType.PERMANENT);
  }

  var conf = result.body || {};
  if (!conf.joinUrl || !conf.id) {
    console.error('Example Meet API returned an unusable conference payload.');
    return conferenceError_(
        ConferenceDataService.ConferenceErrorType.TEMPORARY);
  }

  var builder = ConferenceDataService.newConferenceDataBuilder()
      .setConferenceId(conf.id)
      .setConferenceSolutionId('example-meet');

  builder.addEntryPoint(ConferenceDataService.newEntryPoint()
      .setEntryPointType(ConferenceDataService.EntryPointType.VIDEO)
      .setUri(conf.joinUrl)
      .setLabel(conf.joinLabel || 'meet.example.com'));

  if (conf.phone && conf.phone.uri) {
    var phone = ConferenceDataService.newEntryPoint()
        .setEntryPointType(ConferenceDataService.EntryPointType.PHONE)
        .setUri(conf.phone.uri);  // must be a tel: URI
    if (conf.phone.pin) {
      phone.setPin(conf.phone.pin);
    }
    builder.addEntryPoint(phone);
  }

  if (conf.note) {
    builder.addConferenceParameter(
        ConferenceDataService.newConferenceParameter()
            .setKey('meetingNote')
            .setValue(String(conf.note)));
  }

  return builder.build();
}

/** Wraps a ConferenceError in a ConferenceData so Calendar can surface it. */
function conferenceError_(errorType, authUrl) {
  var error = ConferenceDataService.newConferenceError()
      .setConferenceErrorType(errorType);
  if (errorType === ConferenceDataService.ConferenceErrorType.AUTHENTICATION) {
    error.setAuthenticationUrl(authUrl);
  }
  return ConferenceDataService.newConferenceDataBuilder()
      .setError(error)
      .build();
}

// ---------------------------------------------------------------------------
// 2. Event open card
// ---------------------------------------------------------------------------

/** Homepage (no event selected). */
function onHomepage(e) {
  var section = CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText(
          getToken_()
              ? 'Open a Calendar event to see its attendees and join link.'
              : 'Sign in to Example Meet to get started.'));

  if (!getToken_()) {
    section.addWidget(CardService.newTextButton()
        .setText('Sign in')
        .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
        .setBackgroundColor(BRAND_COLOUR)
        .setAuthorizationAction(CardService.newAuthorizationAction()
            .setAuthorizationUrl(buildSignInUrl_())));
  }

  return CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader()
          .setTitle('Example Meet')
          .setImageUrl(LOGO_URL))
      .addSection(section)
      .build();
}

/**
 * eventOpenTrigger — runs whenever the user opens an event with the add-on open.
 * @param {Object} e Calendar add-on event object.
 * @return {Card}
 */
function onCalendarEventOpen(e) {
  var calendar = (e && e.calendar) || {};

  if (!getToken_()) {
    // Attendees come from Google, not from us, so we could technically render
    // them — but the join link and every action need our service, so prompt.
    return buildSignInCard();
  }

  var joinUrl = extractJoinUrl_(calendar.conferenceData);
  var attendees = calendar.attendees || [];

  var card = CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader()
          .setTitle('Example Meet')
          .setSubtitle(calendar.title || 'Untitled event')
          .setImageUrl(LOGO_URL));

  card.addSection(buildJoinSection_(joinUrl));
  card.addSection(buildAttendeeSection_(attendees));

  return card.build();
}

/** Pulls the video entry point URI out of the event's conferenceData. */
function extractJoinUrl_(conferenceData) {
  if (!conferenceData || !conferenceData.entryPoints) {
    return null;
  }
  // Only trust conferences created by our own solution.
  var solutionId = conferenceData.conferenceSolutionId ||
      (conferenceData.conferenceSolution &&
       conferenceData.conferenceSolution.key &&
       conferenceData.conferenceSolution.key.name);
  if (solutionId && solutionId !== 'example-meet') {
    return null;
  }
  for (var i = 0; i < conferenceData.entryPoints.length; i++) {
    var ep = conferenceData.entryPoints[i];
    if (ep.entryPointType === 'video' && ep.uri) {
      return ep.uri;
    }
  }
  return null;
}

function buildJoinSection_(joinUrl) {
  var section = CardService.newCardSection();

  if (!joinUrl) {
    section.addWidget(CardService.newTextParagraph().setText(
        'This event does not have an Example Meet conference. Add one from the ' +
        'event\'s video conferencing menu.'));
    return section;
  }

  section.addWidget(CardService.newDecoratedText()
      .setTopLabel('Join link')
      .setText(joinUrl)
      .setWrapText(true));

  var copyButton = CardService.newTextButton()
      .setText('Copy join link')
      .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
      .setBackgroundColor(BRAND_COLOUR)
      .setOnClickAction(CardService.newAction()
          .setFunctionName('onCopyJoinLink')
          .setParameters({joinUrl: joinUrl}));

  var openButton = CardService.newTextButton()
      .setText('Join')
      .setTextButtonStyle(CardService.TextButtonStyle.TEXT)
      .setOpenLink(CardService.newOpenLink()
          .setUrl(joinUrl)
          .setOpenAs(CardService.OpenAs.FULL_SIZE)
          .setOnClose(CardService.OnClose.NOTHING));

  section.addWidget(CardService.newButtonSet()
      .addButton(copyButton)
      .addButton(openButton));

  return section;
}

/**
 * "Copy join link" handler.
 *
 * CardService has no clipboard API (see NOTES.md), so we push a card holding the
 * link in a selectable, pre-filled text field the user can copy from, and fire a
 * notification confirming the action.
 */
function onCopyJoinLink(e) {
  var joinUrl = e.parameters.joinUrl;

  var card = CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Join link'))
      .addSection(CardService.newCardSection()
          .addWidget(CardService.newTextParagraph().setText(
              'Select the link below and copy it.'))
          .addWidget(CardService.newTextInput()
              .setFieldName('joinUrlField')
              .setTitle('Example Meet link')
              .setValue(joinUrl)
              .setMultiline(true))
          .addWidget(CardService.newTextButton()
              .setText('Back')
              .setOnClickAction(CardService.newAction()
                  .setFunctionName('onPopCard'))))
      .build();

  return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().pushCard(card))
      .setNotification(CardService.newNotification()
          .setText('Join link ready to copy.'))
      .build();
}

function onPopCard() {
  return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().popCard())
      .build();
}

function buildAttendeeSection_(attendees) {
  var section = CardService.newCardSection().setHeader('Attendees');

  if (!attendees.length) {
    section.addWidget(CardService.newTextParagraph()
        .setText('No attendees on this event.'));
    return section;
  }

  var order = {accepted: 0, tentative: 1, needsAction: 2, declined: 3};
  var sorted = attendees.slice().sort(function(a, b) {
    var ao = order[a.responseStatus];
    var bo = order[b.responseStatus];
    ao = ao === undefined ? 9 : ao;
    bo = bo === undefined ? 9 : bo;
    if (ao !== bo) return ao - bo;
    return String(a.displayName || a.email).localeCompare(
        String(b.displayName || b.email));
  });

  for (var i = 0; i < sorted.length; i++) {
    var a = sorted[i];
    var name = a.displayName || a.email || 'Unknown';
    var labels = [];
    if (a.organizer) labels.push('Organizer');
    if (a.optional) labels.push('Optional');
    if (a.resource) labels.push('Room');

    var widget = CardService.newDecoratedText()
        .setText(name)
        .setBottomLabel(responseLabel_(a.responseStatus))
        .setWrapText(false);

    if (labels.length) {
      widget.setTopLabel(labels.join(' · '));
    }
    section.addWidget(widget);
  }

  section.addWidget(CardService.newTextParagraph()
      .setText('<font color="#666666">' + summarize_(attendees) + '</font>'));

  return section;
}

function responseLabel_(status) {
  switch (status) {
    case 'accepted':   return 'Yes';
    case 'declined':   return 'No';
    case 'tentative':  return 'Maybe';
    case 'needsAction':return 'Awaiting response';
    default:           return 'Unknown';
  }
}

function summarize_(attendees) {
  var counts = {accepted: 0, declined: 0, tentative: 0, needsAction: 0};
  attendees.forEach(function(a) {
    if (counts[a.responseStatus] !== undefined) counts[a.responseStatus]++;
  });
  return counts.accepted + ' yes · ' + counts.tentative + ' maybe · ' +
      counts.declined + ' no · ' + counts.needsAction + ' awaiting';
}
