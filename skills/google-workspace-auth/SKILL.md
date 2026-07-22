---
name: google-workspace-auth
description: Authenticate to Google / Google Workspace APIs — choose the model (user OAuth2 vs service account vs domain-wide delegation), least-scope, OAuth flows, PKCE, token storage/refresh, and the service-account ownership limits. Start here to pick an auth model or wire OAuth for any Google API. Use for auth decisions and OAuth wiring; NOT for building the API calls themselves (that's the Workspace REST/apps-script skills) or add-on manifest authorization. Triggers on "OAuth for Google", "service account", "domain-wide delegation", "Google API scopes", "consent screen", "refresh token", "impersonate a user".
---

# Auth for Google Workspace / Google APIs

OAuth2 is a standard; the official libraries handle the mechanics. **The hard part is choosing
the right model and keeping access minimal** — that's what this skill is for. Read `model` first;
it's short and decides everything downstream.

## Cross-cutting mandates

- **Default hard to user OAuth2.** Three models answer "whose data, who consents"; pick the least
  powerful that works, almost always plain user OAuth2. → `model`.
- **A service account can't *own* Workspace data.** It only collaborates on what it's granted, or
  impersonates a user via domain-wide delegation. Designs where "my app owns the data" are wrong.
  → `model`, `service-accounts`.
- **Domain-wide delegation is the nuclear option** — a skeleton key to the whole domain. Only for
  backup/security/compliance/DLP/e-discovery where acting-as-user is mandatory. → `service-accounts`.
- **Least scope, always, asked at point of use.** Narrow scopes reduce what you hold and shrink the
  Google verification/security review a public app faces. → `scopes`.

## Reference map

Docs live under `references/` — load on demand (e.g. `references/model.md`).

- `model` — the 3 models + the ownership rule; read first.
- `scopes` — least-privilege, sensitive/restricted + the review, incremental auth, the "why".
- `oauth-flows` — flow-by-client-type, PKCE, token storage & refresh (incl. the Flask-session footgun).
- `service-accounts` — collaborator vs DWD, the danger, when acting-as-user is mandatory.

For calling the APIs once authenticated, or add-on-specific manifest authorization, that's a
separate concern handled by the Workspace REST-API / Apps Script / add-ons skills.
