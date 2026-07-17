"""
Jira add-on for Google Workspace — self-hosted HTTP endpoints (Flask, Cloud Run).

Endpoints
  POST /addon/homepage      Called by Google when the add-on homepage is opened.
                            Returns a Card v2 render response.
  GET  /oauth/jira/start    Begins Jira (Atlassian) 3LO OAuth for a Google user.
  GET  /oauth/jira/callback Atlassian redirects here with ?code&state.
  GET  /healthz             Liveness.

Auth model
  Google calls /addon/homepage with an OIDC ID token in the Authorization header.
  The deployment is configured with httpOptions.authorizationHeader = USER_ID_TOKEN
  so the token's `sub` is the stable Google account id of the end user. We use that
  as the key for the user's stored Jira credentials.

  IMPORTANT: this Cloud Run service must be deployed with --allow-unauthenticated.
  The ID token Google sends is minted for the add-on (aud = our OAuth client id),
  NOT for the Cloud Run service URL, so Cloud Run's own IAM check would reject it.
  We therefore do the token verification ourselves, in require_google_caller().
"""

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from functools import wraps
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlencode

import requests
from flask import Flask, jsonify, redirect, request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from google.cloud import firestore

# --------------------------------------------------------------------------- #
# Config
# --------------------------------------------------------------------------- #

log = logging.getLogger("jira-addon")
logging.basicConfig(level=logging.INFO)

SERVICE_BASE_URL = os.environ.get("SERVICE_BASE_URL", "https://our-service.example.com")

# OAuth client id of the add-on's Google Cloud project. USER_ID_TOKENs Google sends
# us are minted with this as the audience.
GOOGLE_OAUTH_CLIENT_ID = os.environ["GOOGLE_OAUTH_CLIENT_ID"]

# Atlassian 3LO app credentials (developer.atlassian.com console).
JIRA_CLIENT_ID = os.environ["JIRA_CLIENT_ID"]
JIRA_CLIENT_SECRET = os.environ["JIRA_CLIENT_SECRET"]
JIRA_REDIRECT_URI = f"{SERVICE_BASE_URL}/oauth/jira/callback"
JIRA_SCOPES = "read:jira-work read:jira-user offline_access"

JIRA_AUTHORIZE_URL = "https://auth.atlassian.com/authorize"
JIRA_TOKEN_URL = "https://auth.atlassian.com/oauth/token"
JIRA_RESOURCES_URL = "https://api.atlassian.com/oauth/token/accessible-resources"

# Key used to sign the short-lived "link token" we embed in the Connect button URL,
# and the OAuth `state`. Any long random string; keep it in Secret Manager.
STATE_SIGNING_KEY = os.environ["STATE_SIGNING_KEY"].encode()

LINK_TOKEN_TTL = 15 * 60      # Connect button stays valid for 15 minutes
STATE_TTL = 10 * 60

MAX_ISSUES = 10

app = Flask(__name__)
db = firestore.Client()
USERS = "jira_addon_users"


# --------------------------------------------------------------------------- #
# Signed tokens (link token + OAuth state)
# --------------------------------------------------------------------------- #

def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def sign_payload(payload: Dict[str, Any], ttl: int) -> str:
    body = dict(payload, exp=int(time.time()) + ttl)
    raw = _b64e(json.dumps(body, separators=(",", ":")).encode())
    sig = _b64e(hmac.new(STATE_SIGNING_KEY, raw.encode(), hashlib.sha256).digest())
    return f"{raw}.{sig}"


def verify_payload(token: str) -> Optional[Dict[str, Any]]:
    try:
        raw, sig = token.split(".", 1)
    except ValueError:
        return None
    expected = _b64e(hmac.new(STATE_SIGNING_KEY, raw.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        body = json.loads(_b64d(raw))
    except Exception:
        return None
    if body.get("exp", 0) < time.time():
        return None
    return body


# --------------------------------------------------------------------------- #
# Verifying that the caller really is Google Workspace Add-ons
# --------------------------------------------------------------------------- #

def require_google_caller(fn):
    """Verify the OIDC ID token Google puts on add-on requests.

    With httpOptions.authorizationHeader = USER_ID_TOKEN the token is a normal
    Google user ID token: iss = accounts.google.com, aud = our OAuth client id,
    sub = the end user's stable Google account id.
    """

    @wraps(fn)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return jsonify({"error": "missing bearer token"}), 401
        try:
            claims = google_id_token.verify_oauth2_token(
                header[7:], google_requests.Request(), GOOGLE_OAUTH_CLIENT_ID
            )
        except Exception as exc:  # invalid signature / audience / expiry
            log.warning("rejected add-on request: %s", exc)
            return jsonify({"error": "invalid token"}), 401

        if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
            return jsonify({"error": "bad issuer"}), 401

        request.google_user_id = claims["sub"]
        return fn(*args, **kwargs)

    return wrapper


# --------------------------------------------------------------------------- #
# Credential storage
# --------------------------------------------------------------------------- #
# NOTE: refresh tokens are stored as-is here. See NOTES.md — for production put
# them through Cloud KMS or Secret Manager rather than plaintext Firestore.

def load_user(google_user_id: str) -> Optional[Dict[str, Any]]:
    snap = db.collection(USERS).document(google_user_id).get()
    return snap.to_dict() if snap.exists else None


def save_user(google_user_id: str, data: Dict[str, Any]) -> None:
    db.collection(USERS).document(google_user_id).set(data, merge=True)


def delete_user(google_user_id: str) -> None:
    db.collection(USERS).document(google_user_id).delete()


class JiraNeedsAuth(Exception):
    """User has no usable Jira credentials — they must (re)connect."""

    def __init__(self, expired: bool = False):
        self.expired = expired


# --------------------------------------------------------------------------- #
# Jira / Atlassian
# --------------------------------------------------------------------------- #

def refresh_jira_token(google_user_id: str, record: Dict[str, Any]) -> Dict[str, Any]:
    refresh_token = record.get("refresh_token")
    if not refresh_token:
        raise JiraNeedsAuth(expired=True)

    resp = requests.post(
        JIRA_TOKEN_URL,
        json={
            "grant_type": "refresh_token",
            "client_id": JIRA_CLIENT_ID,
            "client_secret": JIRA_CLIENT_SECRET,
            "refresh_token": refresh_token,
        },
        timeout=15,
    )
    if resp.status_code in (400, 401, 403):
        # Refresh token revoked, expired or rotated out — force a reconnect.
        log.info("refresh rejected for %s: %s", google_user_id, resp.text[:200])
        delete_user(google_user_id)
        raise JiraNeedsAuth(expired=True)
    resp.raise_for_status()

    payload = resp.json()
    updated = dict(record)
    updated["access_token"] = payload["access_token"]
    updated["expires_at"] = int(time.time()) + int(payload.get("expires_in", 3600))
    # Atlassian rotates refresh tokens; always persist the new one if present.
    if payload.get("refresh_token"):
        updated["refresh_token"] = payload["refresh_token"]
    save_user(google_user_id, updated)
    return updated


def get_valid_record(google_user_id: str) -> Dict[str, Any]:
    record = load_user(google_user_id)
    if not record or not record.get("refresh_token"):
        raise JiraNeedsAuth(expired=False)
    # Refresh a minute early to avoid racing the expiry.
    if record.get("expires_at", 0) <= time.time() + 60:
        record = refresh_jira_token(google_user_id, record)
    return record


def jira_get(google_user_id: str, record: Dict[str, Any], path: str,
             params: Optional[Dict[str, Any]] = None) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """GET against the user's Jira cloud site, retrying once after a refresh on 401."""
    url = f"https://api.atlassian.com/ex/jira/{record['cloud_id']}{path}"
    for attempt in range(2):
        resp = requests.get(
            url,
            headers={
                "Authorization": f"Bearer {record['access_token']}",
                "Accept": "application/json",
            },
            params=params,
            timeout=20,
        )
        if resp.status_code == 401 and attempt == 0:
            record = refresh_jira_token(google_user_id, record)
            url = f"https://api.atlassian.com/ex/jira/{record['cloud_id']}{path}"
            continue
        if resp.status_code in (401, 403):
            raise JiraNeedsAuth(expired=True)
        resp.raise_for_status()
        return resp.json(), record
    raise JiraNeedsAuth(expired=True)


def fetch_assigned_issues(google_user_id: str) -> Tuple[List[Dict[str, Any]], str]:
    record = get_valid_record(google_user_id)
    jql = "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC"
    data, record = jira_get(
        google_user_id,
        record,
        "/rest/api/3/search/jql",
        {"jql": jql, "maxResults": MAX_ISSUES, "fields": "summary,status,priority,updated"},
    )
    return data.get("issues", []), record["site_url"]


# --------------------------------------------------------------------------- #
# Cards
# --------------------------------------------------------------------------- #

def render(card: Dict[str, Any]) -> Any:
    return jsonify({"renderActions": {"action": {"navigations": [{"pushCard": card}]}}})


def connect_url(google_user_id: str) -> str:
    """The Connect button must carry the identity of the Google user, because the
    browser hitting /oauth/jira/start has no add-on context of its own."""
    link_token = sign_payload({"typ": "link", "sub": google_user_id}, LINK_TOKEN_TTL)
    return f"{SERVICE_BASE_URL}/oauth/jira/start?{urlencode({'token': link_token})}"


def connect_card(google_user_id: str, expired: bool = False) -> Dict[str, Any]:
    if expired:
        title = "Reconnect your Jira account"
        body = ("Your connection to Jira expired or was revoked. "
                "Sign in again to see your assigned issues.")
        label = "Reconnect Jira"
    else:
        title = "Connect your Jira account"
        body = "Connect Jira to see the issues assigned to you, right here."
        label = "Connect Jira"

    return {
        "header": {"title": "Jira"},
        "sections": [{
            "widgets": [
                {"textParagraph": {"text": body}},
                {"buttonList": {"buttons": [{
                    "text": label,
                    "onClick": {"openLink": {
                        "url": connect_url(google_user_id),
                        "openAs": "OVERLAY",
                        # Re-render the homepage once the OAuth window closes, so the
                        # user lands straight on their issue list.
                        "onClose": "RELOAD_ADD_ON",
                    }},
                }]}},
            ],
        }],
        "name": title,
    }


def error_card(message: str) -> Dict[str, Any]:
    return {
        "header": {"title": "Jira"},
        "sections": [{"widgets": [{"textParagraph": {"text": message}}]}],
    }


def issues_card(issues: List[Dict[str, Any]], site_url: str) -> Dict[str, Any]:
    if not issues:
        widgets: List[Dict[str, Any]] = [
            {"textParagraph": {"text": "You have no open issues assigned to you. \U0001F389"}}
        ]
    else:
        widgets = []
        for issue in issues:
            fields = issue.get("fields", {})
            status = (fields.get("status") or {}).get("name", "")
            priority = (fields.get("priority") or {}).get("name", "")
            bottom = " · ".join(x for x in (status, priority) if x)
            widgets.append({
                "decoratedText": {
                    "topLabel": issue.get("key", ""),
                    "text": html_escape(fields.get("summary", "(no summary)")),
                    "bottomLabel": bottom,
                    "wrapText": True,
                    "onClick": {"openLink": {
                        "url": f"{site_url}/browse/{issue.get('key', '')}"
                    }},
                }
            })

    return {
        "header": {"title": "Jira", "subtitle": "Assigned to me"},
        "sections": [{"widgets": widgets}],
    }


def html_escape(text: str) -> str:
    # Card text widgets accept a small subset of HTML, so escape user content.
    return (text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


# --------------------------------------------------------------------------- #
# Add-on endpoints
# --------------------------------------------------------------------------- #

@app.post("/addon/homepage")
@require_google_caller
def homepage():
    google_user_id = request.google_user_id
    try:
        issues, site_url = fetch_assigned_issues(google_user_id)
    except JiraNeedsAuth as exc:
        return render(connect_card(google_user_id, expired=exc.expired))
    except requests.RequestException as exc:
        log.exception("jira request failed: %s", exc)
        return render(error_card("Couldn't reach Jira just now. Please try again."))
    return render(issues_card(issues, site_url))


# --------------------------------------------------------------------------- #
# Jira OAuth (Atlassian 3LO)
# --------------------------------------------------------------------------- #

@app.get("/oauth/jira/start")
def jira_oauth_start():
    link = verify_payload(request.args.get("token", ""))
    if not link or link.get("typ") != "link":
        return ("This link has expired. Please reopen the add-on and click "
                "Connect Jira again."), 400

    state = sign_payload(
        {"typ": "state", "sub": link["sub"], "nonce": secrets.token_urlsafe(16)},
        STATE_TTL,
    )
    params = {
        "audience": "api.atlassian.com",
        "client_id": JIRA_CLIENT_ID,
        "scope": JIRA_SCOPES,
        "redirect_uri": JIRA_REDIRECT_URI,
        "state": state,
        "response_type": "code",
        "prompt": "consent",  # required by Atlassian to issue a refresh token
    }
    return redirect(f"{JIRA_AUTHORIZE_URL}?{urlencode(params)}")


@app.get("/oauth/jira/callback")
def jira_oauth_callback():
    if request.args.get("error"):
        return f"Jira authorization failed: {request.args.get('error')}", 400

    state = verify_payload(request.args.get("state", ""))
    if not state or state.get("typ") != "state":
        return "Invalid or expired authorization request.", 400

    code = request.args.get("code")
    if not code:
        return "Missing authorization code.", 400

    token_resp = requests.post(
        JIRA_TOKEN_URL,
        json={
            "grant_type": "authorization_code",
            "client_id": JIRA_CLIENT_ID,
            "client_secret": JIRA_CLIENT_SECRET,
            "code": code,
            "redirect_uri": JIRA_REDIRECT_URI,
        },
        timeout=15,
    )
    if not token_resp.ok:
        log.warning("jira token exchange failed: %s", token_resp.text[:300])
        return "Could not complete the Jira connection. Please try again.", 400
    tokens = token_resp.json()

    # Which Jira site did they grant us? Take the first accessible one.
    res = requests.get(
        JIRA_RESOURCES_URL,
        headers={"Authorization": f"Bearer {tokens['access_token']}",
                 "Accept": "application/json"},
        timeout=15,
    )
    res.raise_for_status()
    resources = res.json()
    if not resources:
        return "Your Atlassian account has no accessible Jira sites.", 400
    site = resources[0]

    save_user(state["sub"], {
        "access_token": tokens["access_token"],
        "refresh_token": tokens.get("refresh_token"),
        "expires_at": int(time.time()) + int(tokens.get("expires_in", 3600)),
        "cloud_id": site["id"],
        "site_url": site["url"].rstrip("/"),
        "connected_at": int(time.time()),
    })

    # Closing the window triggers onClose: RELOAD_ADD_ON on the Connect button.
    return """<!doctype html><meta charset="utf-8">
<title>Jira connected</title>
<body style="font-family:system-ui;padding:2rem">
  <h2>Jira connected</h2>
  <p>You can close this window and return to the add-on.</p>
  <script>window.close();</script>
</body>"""


@app.get("/healthz")
def healthz():
    return "ok"


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 8080)))
