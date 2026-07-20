# Add-on runtime: Apps Script vs HTTP

**Apps Script is the default;** pick HTTP only for a language/library it lacks or an existing
backend. Both use the same manifest, cards, and event objects — only `runFunction`'s value
differs (a function name vs. a URL).

**Apps Script is not Node.js** — the highest-frequency source of broken code (full detail in
`apps-script/runtime`):

- No `import`/`export`; trigger functions must be **global** (share code via Libraries).
- No `async`/`await`/`fetch`/Promises for platform APIs — everything is **synchronous**.
  Network is `UrlFetchApp.fetch(url)`: it blocks and returns directly.
- Every external host must be in `urlFetchWhitelist` in the manifest.

```javascript
const res = await fetch(url);              // WRONG — fails in Apps Script
const res = UrlFetchApp.fetch(url);        // RIGHT
const data = JSON.parse(res.getContentText());
```

For self-hosted add-ons, **validating the request token is mandatory**, not optional hardening —
the rest of this doc is that runtime.

---

# Self-hosted (HTTP) add-ons

Docs: `https://developers.google.com/workspace/add-ons/guides/alternate-runtimes` — includes
verification samples in Java, Node.js, and Python. Use the official library for your
language; don't hand-roll JWT parsing.

Run the add-on on your own infrastructure in any language. Google POSTs the event JSON to
your HTTPS endpoint; you return the response JSON. Card and event schemas are identical to
Apps Script.

## Validate the token. This is not optional.

Your endpoint is a public URL. **Anything on the internet can POST to it.** Without
validation you have an unauthenticated RPC endpoint operating on user data.

Every request carries `Authorization: Bearer <ID_TOKEN>`. Verify **all** of:

1. **Signature** — cryptographically signed by Google.
2. **Issuer (`iss`)** — `https://accounts.google.com` or `accounts.google.com`.
3. **Audience (`aud`)** — the **URL of the current request**.
4. **Email (`email`)** — matches your add-on's **service account** email, and
   **`email_verified`** is true. Get the address from Marketplace SDK → **HTTP Deployments**
   → *Authorization Resource* → *Service Account Email*.

**Skipping (3) or (4) is the common shortcut, and it's the dangerous one** — a valid
Google-signed token from *any* project would otherwise pass. Two specific ways to get this
wrong:

- **Verifying `aud` against your OAuth client ID.** That's the audience of
  `authorizationEventObject.userIdToken` (which identifies the *user*), not of the token in
  the `Authorization` header (which proves the *caller is Google*). Different tokens,
  different audiences, different jobs — don't cross them.
- **Checking `iss` and signature only.** Any Google-issued token passes. The service-account
  `email` check is what pins it to *your* deployment.

Google's own sample is the reference implementation —
`https://github.com/googleworkspace/add-ons-samples/blob/main/node/chat/secured-app/index.js`:

```javascript
const ticket = await new OAuth2Client().verifyIdToken({idToken, audience: HTTP_ENDPOINT});
return ticket.getPayload().email_verified
    && ticket.getPayload().email === SERVICE_ACCOUNT_EMAIL;
```

**Don't read that constant as "configure one endpoint URL."** It works there because that
sample has a *single* route. `aud` is the URL Google actually invoked, so a service with
several routes (`/homepage`, `/actions/refresh`, …) sees a **different `aud` per request**.
Validate against the live request URL — `request.url` in Flask — not a fixed constant, or
every route but one will fail to verify.

```python
import os
from flask import Flask, request, jsonify
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

app = Flask(__name__)
SERVICE_ACCOUNT_EMAIL = os.environ['GOOGLE_ADD_ON_SERVICE_ACCOUNT_EMAIL']


def validate_token(auth_header, invoked_url):
    if not auth_header or not auth_header.startswith('Bearer '):
        raise ValueError('Missing or malformed Authorization header')
    token = auth_header.split('Bearer ')[1]

    # Verifies signature, expiry, and audience.
    info = id_token.verify_oauth2_token(
        token,
        google_requests.Request(),
        audience=str(invoked_url),
        clock_skew_in_seconds=60,
    )

    if info['iss'] not in ('accounts.google.com', 'https://accounts.google.com'):
        raise ValueError(f"Bad issuer: {info['iss']}")
    if not info.get('email_verified') or info.get('email') != SERVICE_ACCOUNT_EMAIL:
        raise ValueError(f"Bad email: {info.get('email')}")
    return info


@app.before_request
def check_auth():
    if request.path == '/health':
        return
    try:
        validate_token(request.headers.get('Authorization'), request.url)
    except ValueError as e:
        app.logger.error('Auth failed: %s', e)
        return 'Forbidden', 403


@app.route('/homepage', methods=['POST'])
def homepage():
    event = request.get_json()
    locale = event.get('commonEventObject', {}).get('userLocale', 'en-US')
    card = {
        'header': {'title': f'Add-on ({locale})'},
        'sections': [{'widgets': [{'textParagraph': {'text': 'Served over HTTP.'}}]}],
    }
    return jsonify({'action': {'navigations': [{'pushCard': card}]}})
```

Note the response is bare `RenderActions` — `/homepage` is a manifest trigger. Endpoints
handling `onClick` actions wrap it in `renderActions`.

## Tokens in the event

HTTP add-ons additionally receive `authorizationEventObject`:

- `systemIdToken` — proves the request came from Google.
- `userIdToken` — identifies the user (extract email from it).
- `userOAuthToken` — call Google APIs as the user.
- `authorizedScopes` — what's been granted.

Apps Script add-ons don't get this object; the runtime handles it.

## Configuration

You still author a **manifest** with the same `addOns` structure — it just isn't required to
be named `appsscript.json` (Apps Script forces that name; here the file can be called
anything). You register it with the **Google Workspace Marketplace SDK** → **HTTP
Deployments** in the **Google Cloud console**. Enable the Marketplace SDK first. That tab is
also where you find the OAuth client ID and the service account email your validation needs.

**The manifest schema is the same as Apps Script's** — same blocks, same keys. The one
difference is the **value** of `runFunction` (and `onTriggerFunction`, `onConfigFunction`,
etc.): where Apps Script names a global function, HTTP gives a URL.

```json
// Apps Script          →  HTTP
"runFunction": "onOpen"    "runFunction": "https://example.com/on-open"
```

Cards and event objects are identical across runtimes too, so add-on logic ports with only
the transport changing.

## Return 200, even for errors

**Add-on responses use HTTP 200 — including errors.** Signal failure in the *body* (an error
card, a `Notification`, an `AuthorizationError`), not the status code.

A 4xx/5xx reads as a transport failure. The host discards the body, so your carefully built
error card or auth prompt never renders and the user sees a generic add-on failure instead.

```python
# WRONG — user never sees the message
if not user_has_access:
    return jsonify({'error': 'no access'}), 403

# RIGHT — 200 with an authorization prompt in the body
if not user_has_access:
    return jsonify({
        'basicAuthorizationPrompt': {
            'authorizationUrl': AUTH_URL,
            'resource': 'Example Account',
        }
    })
```

The exception is the auth check itself: rejecting an **unverified token** *should* be a 403,
because that caller isn't Google and there's no card to render. See `addons/authorization`.

## Production notes

- **Stay stateless.** Every event carries full context. No in-memory sessions — you need to
  scale horizontally behind a load balancer.
- **Log structurally** (JSON, not strings), with a request ID per event, so you can trace one
  interaction through Cloud Logging.
- **Keep a `/health` endpoint** outside the auth check for your platform's probes.
- Cloud Run is the path of least resistance.
