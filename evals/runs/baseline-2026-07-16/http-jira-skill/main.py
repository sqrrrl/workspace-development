"""Self-hosted Google Workspace add-on: Jira issues.

Runtime: Flask on Cloud Run. Google POSTs event JSON here; we return card JSON.
Nothing in this file runs in the user's browser — the UI is Card JSON only.

Endpoints (each is a URL named by the Cloud console manifest, or by a card action):
  POST /homepage        manifest homepageTrigger  -> bare RenderActions
  POST /actions/refresh card onClick action       -> SubmitFormResponse (renderActions)
  POST /actions/disconnect card onClick action    -> SubmitFormResponse (renderActions)
  GET  /health          liveness probe, outside the auth check
"""

import logging
import os
from typing import Any, Dict, List, Optional

import requests
from flask import Flask, jsonify, request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

app = Flask(__name__)

# From Marketplace SDK -> HTTP Deployments -> Authorization Resource.
SERVICE_ACCOUNT_EMAIL = os.environ["GOOGLE_ADD_ON_SERVICE_ACCOUNT_EMAIL"]
# From Marketplace SDK -> HTTP Deployments. Audience of userIdToken (NOT of the
# Authorization header token, whose audience is the request URL).
OAUTH_CLIENT_ID = os.environ["GOOGLE_ADD_ON_OAUTH_CLIENT_ID"]

JIRA_OAUTH_START_URL = os.environ.get(
    "JIRA_OAUTH_START_URL", "https://our-service.example.com/oauth/jira/start"
)
JIRA_API_BASE = os.environ.get("JIRA_API_BASE", "https://api.atlassian.com")
MAX_ISSUES = 10

logging.basicConfig(level=logging.INFO)


# --------------------------------------------------------------------------
# Request authentication. Mandatory: this URL is public, anything can POST.
# --------------------------------------------------------------------------


def _validate_system_token(auth_header: Optional[str], invoked_url: str) -> Dict[str, Any]:
    """Verify the Authorization header proves the caller is *our* Google deployment.

    Checks signature/expiry, audience, issuer, and the service-account email.
    Audience is the URL Google actually invoked, so it differs per route — it must
    be validated against the live request URL, never a fixed constant.
    """
    if not auth_header or not auth_header.startswith("Bearer "):
        raise ValueError("Missing or malformed Authorization header")
    token = auth_header.split("Bearer ", 1)[1]

    info = id_token.verify_oauth2_token(
        token,
        google_requests.Request(),
        audience=invoked_url,
        clock_skew_in_seconds=60,
    )

    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise ValueError(f"Bad issuer: {info.get('iss')}")
    # Signature + issuer alone would let a token from ANY Google project through.
    # The service-account email is what pins the caller to this deployment.
    if not info.get("email_verified") or info.get("email") != SERVICE_ACCOUNT_EMAIL:
        raise ValueError(f"Bad email: {info.get('email')}")
    return info


@app.before_request
def check_auth():
    if request.path == "/health":
        return None
    try:
        _validate_system_token(request.headers.get("Authorization"), request.url)
    except Exception as e:  # noqa: BLE001 - never leak details to an unverified caller
        app.logger.error("Auth failed", extra={"json_fields": {"error": str(e)}})
        # The one legitimate non-200: the caller isn't Google, so there is no
        # card to render for them.
        return "Forbidden", 403
    return None


def _user_key(event: Dict[str, Any]) -> Optional[str]:
    """Stable per-user key from userIdToken.

    userIdToken identifies the *user*; its audience is the OAuth client ID.
    (The Authorization header token is a different token with a different
    audience and a different job — don't cross them.)
    """
    raw = (event.get("authorizationEventObject") or {}).get("userIdToken")
    if not raw:
        return None
    try:
        info = id_token.verify_oauth2_token(
            raw, google_requests.Request(), audience=OAUTH_CLIENT_ID, clock_skew_in_seconds=60
        )
    except Exception as e:  # noqa: BLE001
        app.logger.error("userIdToken invalid", extra={"json_fields": {"error": str(e)}})
        return None
    # 'sub' is stable even if the user's email changes.
    return info.get("sub")


# --------------------------------------------------------------------------
# Jira token store + client
# --------------------------------------------------------------------------


class JiraNotConnected(Exception):
    """No usable Jira credential for this user (absent, expired, or revoked)."""


def get_jira_credential(user_key: str) -> Dict[str, Any]:
    """Look up this user's Jira tokens, refreshing if the access token expired.

    Must be backed by external storage (Firestore/Datastore/Secret Manager) —
    Cloud Run scales horizontally and every request may hit a fresh instance, so
    in-memory state is not an option.

    Raise JiraNotConnected when there is no credential, or when refresh fails
    (revoked/expired refresh token) — the caller turns that into a sign-in card.
    """
    raise NotImplementedError(
        "Wire this to the same store /oauth/jira/start writes to; "
        "raise JiraNotConnected when the user has no valid token."
    )


def revoke_jira_credential(user_key: str) -> None:
    """Delete this user's stored Jira tokens."""
    raise NotImplementedError


def fetch_assigned_issues(access_token: str, cloud_id: str) -> List[Dict[str, Any]]:
    """Issues assigned to the current user, most recently updated first."""
    resp = requests.get(
        f"{JIRA_API_BASE}/ex/jira/{cloud_id}/rest/api/3/search/jql",
        headers={"Authorization": f"Bearer {access_token}", "Accept": "application/json"},
        params={
            "jql": "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC",
            "maxResults": MAX_ISSUES,
            "fields": "summary,status,priority",
        },
        timeout=10,
    )
    # A 401 here means the token went bad between the store check and this call
    # (revoked mid-flight). Same remedy as expiry: re-prompt for sign-in.
    if resp.status_code == 401:
        raise JiraNotConnected("Jira rejected the access token")
    resp.raise_for_status()
    return resp.json().get("issues", [])


# --------------------------------------------------------------------------
# Cards
# --------------------------------------------------------------------------


def _strip(obj: Any) -> Any:
    """Deep-drop None values so optional card fields can be set unconditionally."""
    if isinstance(obj, dict):
        return {k: _strip(v) for k, v in obj.items() if v is not None}
    if isinstance(obj, list):
        return [_strip(v) for v in obj if v is not None]
    return obj


def _refresh_button() -> Dict[str, Any]:
    return {
        "buttonList": {
            "buttons": [
                {
                    "text": "Refresh",
                    "onClick": {"action": {"function": f"{_base_url()}/actions/refresh"}},
                }
            ]
        }
    }


def _base_url() -> str:
    """Absolute base for action URLs; card actions name a URL, not a function."""
    return os.environ.get("SERVICE_BASE_URL", "https://our-service.example.com")


def connect_jira_card(reason: str) -> Dict[str, Any]:
    """Custom sign-in card.

    A public Marketplace listing may NOT use basicAuthorizationPrompt — that is
    internal-only. Published add-ons must use a custom card that states what is
    being asked for and why, with an HTTPS sign-in button.
    """
    return {
        "header": {"title": "Connect Jira"},
        "sections": [
            {
                "widgets": [
                    {"textParagraph": {"text": reason}},
                    {
                        "textParagraph": {
                            "text": (
                                "Sign in with your Atlassian account to let this add-on "
                                "<b>read the Jira issues assigned to you</b> and show them here. "
                                "It reads issue summaries, statuses and priorities only, and "
                                "never posts or changes anything in Jira. You can disconnect "
                                "at any time."
                            )
                        }
                    },
                    {
                        "buttonList": {
                            "buttons": [
                                {
                                    "text": "Connect Jira account",
                                    "onClick": {
                                        "openLink": {
                                            "url": JIRA_OAUTH_START_URL,
                                            "openAs": "OVERLAY",
                                            # Without RELOAD the user finishes sign-in
                                            # and returns to this same stale card.
                                            "onClose": "RELOAD",
                                        }
                                    },
                                }
                            ]
                        }
                    },
                ]
            }
        ],
    }


def _issue_widget(issue: Dict[str, Any], site_url: str) -> Dict[str, Any]:
    fields = issue.get("fields") or {}
    status = ((fields.get("status") or {}).get("name")) or "Unknown"
    priority = ((fields.get("priority") or {}).get("name")) or None
    key = issue.get("key", "")
    bottom = " | ".join(p for p in (status, priority) if p)
    return {
        "decoratedText": {
            "topLabel": key,
            "text": fields.get("summary") or "(no summary)",
            "bottomLabel": bottom,
            "wrapText": True,
            "onClick": {"openLink": {"url": f"{site_url}/browse/{key}"}},
        }
    }


def issues_card(issues: List[Dict[str, Any]], site_url: str) -> Dict[str, Any]:
    if not issues:
        body = [{"textParagraph": {"text": "No open issues are assigned to you."}}]
    else:
        body = [_issue_widget(i, site_url) for i in issues]
    return {
        "header": {"title": "My Jira Issues"},
        "sections": [
            {"widgets": body},
            {
                "widgets": [
                    {
                        "buttonList": {
                            "buttons": [
                                {
                                    "text": "Refresh",
                                    "onClick": {
                                        "action": {"function": f"{_base_url()}/actions/refresh"}
                                    },
                                },
                                {
                                    "text": "Disconnect Jira",
                                    "onClick": {
                                        "action": {"function": f"{_base_url()}/actions/disconnect"}
                                    },
                                },
                            ]
                        }
                    }
                ]
            },
        ],
    }


def error_card(message: str) -> Dict[str, Any]:
    return {
        "header": {"title": "My Jira Issues"},
        "sections": [{"widgets": [{"textParagraph": {"text": message}}, _refresh_button()]}],
    }


# --------------------------------------------------------------------------
# Handlers
# --------------------------------------------------------------------------


def build_home_card(event: Dict[str, Any]) -> Dict[str, Any]:
    """Card for the homepage and for refresh. Never raises."""
    user_key = _user_key(event)
    if not user_key:
        return error_card("Could not identify your account. Please reload the add-on.")

    try:
        cred = get_jira_credential(user_key)
        issues = fetch_assigned_issues(cred["access_token"], cred["cloud_id"])
        return issues_card(issues, cred["site_url"])
    except JiraNotConnected as e:
        app.logger.info("Jira sign-in needed", extra={"json_fields": {"reason": str(e)}})
        return connect_jira_card("Connect your Jira account to see the issues assigned to you.")
    except Exception:  # noqa: BLE001
        # Log the stack for us; show the user something short and actionable.
        app.logger.exception("Failed to load Jira issues")
        return error_card("Couldn't reach Jira just now. Please try again in a moment.")


@app.route("/homepage", methods=["POST"])
def homepage():
    """Manifest trigger -> bare RenderActions (no outer renderActions wrapper)."""
    card = build_home_card(request.get_json(silent=True) or {})
    return jsonify(_strip({"action": {"navigations": [{"pushCard": card}]}}))


@app.route("/actions/refresh", methods=["POST"])
def refresh():
    """Card onClick -> SubmitFormResponse: the same RenderActions, wrapped."""
    card = build_home_card(request.get_json(silent=True) or {})
    return jsonify(
        _strip({"renderActions": {"action": {"navigations": [{"updateCard": card}]}}})
    )


@app.route("/actions/disconnect", methods=["POST"])
def disconnect():
    event = request.get_json(silent=True) or {}
    user_key = _user_key(event)
    if user_key:
        try:
            revoke_jira_credential(user_key)
        except Exception:  # noqa: BLE001
            app.logger.exception("Failed to revoke Jira credential")
            return jsonify(
                _strip(
                    {
                        "renderActions": {
                            "action": {
                                "notification": {"text": "Couldn't disconnect. Try again."}
                            }
                        }
                    }
                )
            )
    card = connect_jira_card("Your Jira account has been disconnected.")
    return jsonify(
        _strip(
            {
                "renderActions": {
                    "action": {
                        "navigations": [{"updateCard": card}],
                        "notification": {"text": "Jira disconnected."},
                    }
                }
            }
        )
    )


@app.route("/health", methods=["GET"])
def health():
    return "ok", 200


if __name__ == "__main__":
    # Cloud Run provides PORT.
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 8080)))
