/**
 * Example Meet — Google Calendar add-on.
 *
 * Two entry points, both named by appsscript.json:
 *   - onCreateExampleMeetConference  (calendar.conferenceSolution[].onCreateFunction)
 *   - onCalendarEventOpen            (calendar.eventOpenTrigger.runFunction)
 *
 * This is a server-side add-on: the UI is Card JSON, there is no browser, and all
 * network calls are synchronous via UrlFetchApp.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const API_BASE = 'https://meet.example.com/api';

/** Where we send users to sign in to Example Meet. */
const AUTH_URL = API_BASE + '/oauth/start';

/** User property holding the Example Meet access token. */
const TOKEN_KEY = 'EXAMPLE_MEET_TOKEN';

/**
 * Brand colour #5203fc.
 * Card `Color` is float 0-1 per channel — not hex, not 0-255.
 * 0x52/255 = 0.322, 0x03/255 = 0.012, 0xfc/255 = 0.988.
 */
const BRAND_COLOR = { red: 0.3216, green: 0.0118, blue: 0.9882 };

/** Labels + icons for Calendar's four responseStatus values. */
const RESPONSE_STATUS = {
  accepted: { label: 'Accepted', icon: 'check_circle' },
  declined: { label: 'Declined', icon: 'cancel' },
  tentative: { label: 'Maybe', icon: 'help' },
  needsAction: { label: 'Awaiting response', icon: 'schedule' },
};

// ---------------------------------------------------------------------------
// Example Meet API client
// ---------------------------------------------------------------------------

/** Thrown when the user has no usable Example Meet session. */
function NotSignedInError(message) {
  this.name = 'NotSignedInError';
  this.message = message || 'Not signed in to Example Meet.';
}
NotSignedInError.prototype = Object.create(Error.prototype);

/** Thrown when the Example Meet API cannot be reached or fails on its side. */
function ServiceUnavailableError(message) {
  this.name = 'ServiceUnavailableError';
  this.message = message || 'Example Meet is unavailable.';
}
ServiceUnavailableError.prototype = Object.create(Error.prototype);

/**
 * @return {?string} The stored Example Meet token, or null.
 */
function getStoredToken() {
  return PropertiesService.getUserProperties().getProperty(TOKEN_KEY) || null;
}

/**
 * Calls the Example Meet API.
 *
 * Maps transport and status failures onto the two conditions the UI cares
 * about: "you are not signed in" and "we cannot reach the service".
 *
 * @param {string} path Path below API_BASE, e.g. '/conferences'.
 * @param {string} method HTTP method.
 * @param {Object=} payload Optional JSON body.
 * @return {Object} The parsed response body.
 * @throws {NotSignedInError|ServiceUnavailableError|Error}
 */
function callApi(path, method, payload) {
  const token = getStoredToken();
  if (!token) {
    throw new NotSignedInError();
  }

  const options = {
    method: method,
    headers: { Authorization: 'Bearer ' + token },
    contentType: 'application/json',
    muteHttpExceptions: true, // handle status codes ourselves
  };
  if (payload) {
    options.payload = JSON.stringify(payload);
  }

  let response;
  try {
    response = UrlFetchApp.fetch(API_BASE + path, options);
  } catch (err) {
    // DNS failure, TLS failure, timeout — the service is unreachable.
    console.error('Example Meet unreachable: %s %s — %s', method, path, err.stack || err);
    throw new ServiceUnavailableError();
  }

  const status = response.getResponseCode();
  const body = response.getContentText();

  if (status === 401 || status === 403) {
    // The token is missing, expired, or revoked. Treat all three the same:
    // prompt for sign-in rather than failing the operation.
    console.warn('Example Meet auth rejected (%s) for %s', status, path);
    PropertiesService.getUserProperties().deleteProperty(TOKEN_KEY);
    throw new NotSignedInError();
  }
  if (status >= 500 || status === 429) {
    console.error('Example Meet %s error on %s: %s', status, path, body);
    throw new ServiceUnavailableError();
  }
  if (status >= 400) {
    console.error('Example Meet rejected %s %s (%s): %s', method, path, status, body);
    throw new Error('Example Meet returned ' + status);
  }

  try {
    return JSON.parse(body);
  } catch (err) {
    console.error('Unparseable Example Meet response from %s: %s', path, body);
    throw new ServiceUnavailableError();
  }
}

// ---------------------------------------------------------------------------
// Conferencing: onCreateFunction
// ---------------------------------------------------------------------------

/**
 * Creates an Example Meet conference when the user picks "Example Meet" as the
 * conferencing option on a Calendar event.
 *
 * Failures are returned as a ConferenceError rather than thrown, so that
 * Calendar renders an actionable message instead of a generic failure.
 *
 * @param {Object} e The conferencing event object.
 * @return {ConferenceData} Conference data, or conference data carrying an error.
 */
function onCreateExampleMeetConference(e) {
  const eventData = e && e.eventData;
  const calendarId = eventData && eventData.calendarId;
  const eventId = eventData && eventData.eventId;

  const builder = ConferenceDataService.newConferenceDataBuilder();

  try {
    // Calendar may create conference data before the event itself exists, so
    // these IDs are correlation hints for our backend, not a guarantee that a
    // matching event can be read back.
    const conference = callApi('/conferences', 'post', {
      calendarId: calendarId,
      eventId: eventId,
    });

    if (!conference || !conference.joinUrl || !conference.conferenceId) {
      console.error('Example Meet returned an incomplete conference: %s', JSON.stringify(conference));
      return conferenceError(
        ConferenceDataService.ConferenceErrorType.TEMPORARY,
        'Example Meet did not return a join link. Please try again.');
    }

    const videoEntryPoint = ConferenceDataService.newEntryPoint()
        .setEntryPointType(ConferenceDataService.EntryPointType.VIDEO)
        .setUri(conference.joinUrl)
        .setLabel(conference.joinLabel || 'Join Example Meet');
    if (conference.passcode) {
      videoEntryPoint.setPasscode(conference.passcode);
    }

    builder
        .setConferenceId(conference.conferenceId)
        .addEntryPoint(videoEntryPoint);

    if (conference.phone && conference.phone.uri) {
      const phoneEntryPoint = ConferenceDataService.newEntryPoint()
          .setEntryPointType(ConferenceDataService.EntryPointType.PHONE)
          .setUri(conference.phone.uri);
      if (conference.phone.pin) {
        phoneEntryPoint.setPin(conference.phone.pin);
      }
      builder.addEntryPoint(phoneEntryPoint);
    }

    return builder.build();
  } catch (err) {
    if (err instanceof NotSignedInError) {
      // AUTHENTICATION makes Calendar surface a sign-in link inline.
      return conferenceError(
          ConferenceDataService.ConferenceErrorType.AUTHENTICATION,
          'Sign in to Example Meet to create a meeting.',
          AUTH_URL);
    }
    if (err instanceof ServiceUnavailableError) {
      return conferenceError(
          ConferenceDataService.ConferenceErrorType.TEMPORARY,
          'Example Meet is unavailable right now. Please try again in a moment.');
    }
    console.error('Unexpected failure creating conference: %s', err.stack || err);
    return conferenceError(
        ConferenceDataService.ConferenceErrorType.PERMANENT,
        'Example Meet could not create this meeting.');
  }
}

/**
 * Builds ConferenceData carrying only an error.
 *
 * @param {ConferenceErrorType} type The error type.
 * @param {string} message User-visible message.
 * @param {string=} authenticationUrl Sign-in URL; required for AUTHENTICATION.
 * @return {ConferenceData}
 */
function conferenceError(type, message, authenticationUrl) {
  const error = ConferenceDataService.newConferenceError().setConferenceErrorType(type);
  if (authenticationUrl) {
    error.setAuthenticationUrl(authenticationUrl);
  }
  return ConferenceDataService.newConferenceDataBuilder()
      .setError(error)
      .setNotes(message)
      .build();
}

// ---------------------------------------------------------------------------
// Event open trigger
// ---------------------------------------------------------------------------

/**
 * Renders the attendee list and join-link action when a user opens an event.
 *
 * Invoked by a manifest trigger, so it returns a bare RenderActions object.
 *
 * @param {Object} e The Calendar add-on event object.
 * @return {Object} A RenderActions object.
 */
function onCalendarEventOpen(e) {
  // Signal the auth state as an auth state: throwing here lets the framework
  // track that we are unauthorized and reload the add-on after sign-in. Kept
  // outside the try/catch below so the framework — not our error card — sees it.
  if (!getStoredToken()) {
    throwSignInException();
  }

  try {
    // The event object omits empty properties entirely — never assume a key.
    const calendar = e && e.calendar;
    if (!calendar || !calendar.id) {
      return pushCard(messageCard('Open a saved event to see Example Meet details.'));
    }

    const capabilities = calendar.capabilities || {};
    const joinUrl = capabilities.canSeeConferenceData === false
        ? null
        : findJoinUrl(calendar.conferenceData);

    const sections = [
      buildAttendeesSection(calendar, capabilities),
      joinUrl ? buildJoinSection(joinUrl) : null,
    ].filter(Boolean);

    return pushCard({
      header: { title: 'Example Meet' },
      sections: sections,
    });
  } catch (err) {
    console.error('onCalendarEventOpen failed: %s', err.stack || err);
    return pushCard(messageCard(
        'Something went wrong loading Example Meet details. Please try again.'));
  }
}

/**
 * Builds the attendee list section, one row per attendee.
 *
 * @param {Object} calendar The e.calendar object.
 * @param {Object} capabilities The event capabilities.
 * @return {Object} A card section.
 */
function buildAttendeesSection(calendar, capabilities) {
  if (capabilities.canSeeAttendees === false) {
    return {
      header: 'Guests',
      widgets: [{ textParagraph: { text: 'You do not have permission to see this event’s guests.' } }],
    };
  }

  const attendees = calendar.attendees || [];
  if (!attendees.length) {
    return {
      header: 'Guests',
      widgets: [{ textParagraph: { text: 'No guests have been invited yet.' } }],
    };
  }

  const widgets = attendees.map(function (attendee) {
    const status = RESPONSE_STATUS[attendee.responseStatus] || RESPONSE_STATUS.needsAction;
    const name = attendee.displayName || attendee.email || 'Unknown guest';
    const labels = [status.label];
    if (attendee.organizer) labels.push('Organizer');
    if (attendee.optional) labels.push('Optional');
    if (attendee.resource) labels.push('Resource');

    return {
      decoratedText: {
        startIcon: { materialIcon: { name: status.icon } },
        text: name,
        bottomLabel: labels.join(' · '),
        wrapText: true,
      },
    };
  });

  return {
    header: 'Guests (' + attendees.length + ')',
    widgets: widgets,
  };
}

/**
 * Builds the join-link section.
 *
 * @param {string} joinUrl The video entry point URI.
 * @return {Object} A card section.
 */
function buildJoinSection(joinUrl) {
  return {
    header: 'Example Meet',
    widgets: [
      {
        buttonList: {
          buttons: [{
            text: 'Copy join link',
            altText: 'Show the Example Meet join link so you can copy it',
            color: BRAND_COLOR,
            onClick: {
              action: {
                function: 'onCopyJoinLink',
                parameters: [{ key: 'joinUrl', value: joinUrl }],
              },
            },
          }],
        },
      },
    ],
  };
}

/**
 * Shows the join link as selectable text for the user to copy.
 *
 * Cards run on the host, not in a browser, so there is no clipboard API to call
 * — surfacing the raw link for selection is the closest supported affordance.
 *
 * Invoked by a widget onClick, so the RenderActions is wrapped in `renderActions`.
 *
 * @param {Object} e The action event object.
 * @return {Object} A SubmitFormResponse object.
 */
function onCopyJoinLink(e) {
  const joinUrl = e && e.commonEventObject && e.commonEventObject.parameters
      && e.commonEventObject.parameters.joinUrl;

  if (!joinUrl) {
    return {
      renderActions: {
        action: { notification: { text: 'No join link is available for this event.' } },
      },
    };
  }

  const card = {
    header: { title: 'Join link' },
    sections: [{
      widgets: [
        { textParagraph: { text: 'Select the link below to copy it:' } },
        { textParagraph: { text: joinUrl } },
        {
          buttonList: {
            buttons: [{
              text: 'Open join link',
              color: BRAND_COLOR,
              onClick: { openLink: { url: joinUrl, openAs: 'FULL_SIZE', onClose: 'NOTHING' } },
            }],
          },
        },
      ],
    }],
  };

  return {
    renderActions: {
      action: {
        navigations: [{ pushCard: card }],
        notification: { text: 'Join link ready to copy.' },
      },
    },
  };
}

/**
 * Extracts the VIDEO entry point URI from event conference data.
 *
 * Note the read/write asymmetry: the event object reports `entryPointType: 'video'`
 * (lowercase), while ConferenceDataService writes `EntryPointType.VIDEO`.
 *
 * @param {Object} conferenceData The e.calendar.conferenceData object.
 * @return {?string} The join URL, or null.
 */
function findJoinUrl(conferenceData) {
  const entryPoints = (conferenceData && conferenceData.entryPoints) || [];
  for (let i = 0; i < entryPoints.length; i++) {
    const entryPoint = entryPoints[i];
    if (entryPoint.entryPointType === 'video' && entryPoint.uri) {
      return entryPoint.uri;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

/**
 * Signals that the user must sign in to Example Meet.
 *
 * A custom UI callback is required for publicly published add-ons; the basic
 * prompt is internal-only.
 *
 * @throws {AuthorizationException} Always.
 */
function throwSignInException() {
  CardService.newAuthorizationException()
      .setAuthorizationUrl(AUTH_URL)
      .setResourceDisplayName('Example Meet')
      .setCustomUiCallback('buildSignInCard')
      .throwException();
}

/**
 * Builds the sign-in card shown by the authorization prompt.
 *
 * This is the one card built with CardService rather than raw JSON:
 * setCustomUiCallback requires a returned Card object.
 *
 * @return {Card} The sign-in card.
 */
function buildSignInCard() {
  const authorizationAction = CardService.newAuthorizationAction()
      .setAuthorizationUrl(AUTH_URL);

  const signInButton = CardService.newTextButton()
      .setText('Sign in to Example Meet')
      .setBackgroundColor('#5203fc') // builder takes hex; card JSON takes floats
      .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
      .setAuthorizationAction(authorizationAction);

  const section = CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText(
          'Sign in to Example Meet to create meetings and see join links for your '
          + 'Calendar events. We only read the event you have open — its guests and '
          + 'conference details — and never change your calendar.'))
      .addWidget(signInButton);

  return CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Sign in to Example Meet'))
      .addSection(section)
      .build();
}

// ---------------------------------------------------------------------------
// Card helpers
// ---------------------------------------------------------------------------

/**
 * Wraps a card in the RenderActions envelope a manifest trigger must return.
 *
 * @param {Object} card The card JSON.
 * @return {Object} A RenderActions object.
 */
function pushCard(card) {
  return { action: { navigations: [{ pushCard: card }] } };
}

/**
 * Builds a single-message card.
 *
 * @param {string} text The message.
 * @return {Object} The card JSON.
 */
function messageCard(text) {
  return {
    header: { title: 'Example Meet' },
    sections: [{ widgets: [{ textParagraph: { text: text } }] }],
  };
}
