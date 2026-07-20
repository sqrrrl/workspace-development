# Scopes, consent, and incremental authorization

Two habits that matter more for Workspace than generic OAuth advice would suggest:
**least-permissive scopes** and **asking at the moment of use.**

## Least-permissive — and why it's not just hygiene

Request the narrowest scope that does the job. The ordinary least-privilege argument applies,
plus a Workspace-specific one that has teeth:

Scopes are classified by sensitivity:

- **Non-sensitive** — basic profile, etc. Minimal friction.
- **Sensitive** — access to user data like Calendar or contacts. A **publicly published** app
  using them goes through **Google verification** before it can ship to everyone.
- **Restricted** — the most powerful (e.g. reading Gmail messages, full `drive`). On top of
  verification, public apps face an additional **security assessment.**

You don't need the mechanics of that review — just the consequence: **broad scopes cost you at
publish time,** sometimes the difference between shippable and not. So narrowing scopes isn't
only good security, it's the path of least resistance to shipping.

Concretely, always prefer the tighter variant:

| Instead of | Use | When |
|---|---|---|
| `https://www.googleapis.com/auth/drive` | `drive.file` | you only touch files the user picked/you created |
| `gmail.modify` | `gmail.readonly` | you only read |
| a full-access scope | its `.readonly` / metadata-only variant | you don't write |

Scope list and classifications: `https://developers.google.com/identity/protocols/oauth2/scopes`.

## Incremental authorization — request at the point of use

Don't front-load a wall of permissions at sign-in. **Ask for each scope when the feature that
needs it is first exercised.** OAuth2 supports adding scopes to an already-authorized user.

- The user grants "access your Sheets" when they click **Export to Sheets** — a prompt they can
  tie to an action they just took — instead of consenting to everything before they've seen
  value.
- You hold less until you need it, which shrinks both risk and the review surface.
- On the technical side this usually means requesting incremental consent and getting back a
  refresh token covering the accumulated scopes; check the flow docs for `include_granted_scopes`
  / incremental-auth specifics per client type.

## Make the "why" legible

Every access request should have an obvious reason the user can see.

- Tie the request to a purpose in the UI ("to attach files from your Drive"). Consent the user
  doesn't understand gets **revoked**, and unexplained access is a worse security and trust
  posture.
- This is also what verification reviewers look for — a clear, honest mapping from each
  requested scope to a real feature.

The through-line: **ask for less, ask later, and say why.** It's better security, better UX,
and a smoother path through Google's review.

## Adding a scope to an already-published app — a real deployment trap

**Order matters, and getting it wrong breaks consent for *all* your users.** A scope must be
**approved/verified for your app *before* the app ever includes it in an OAuth request.** If a
verified app starts requesting a scope it hasn't been approved for, users get the **"unverified
app" warning** — even though the app *is* verified. It isn't unverified; it's just asking for
**one** scope it isn't cleared for, and that poisons the consent screen for everyone.

So you **cannot** just add the scope to your code and ship. The safe rollout:

1. **Decouple "code that uses the scope" from "scope in the production consent request."** Put
   the new scope behind a **feature flag / experiment** so production OAuth requests **don't**
   include it yet — while dev/test builds *can* include it to exercise the feature.
2. **Get the scope approved** (verification, and CASA if it's restricted — see
   `mechanisms/publishing`).
3. **Then flip the flag** so production requests start including the now-approved scope.

This is the operational counterpart to incremental authorization: not just *when in the user
flow* you ask, but *when in your release process* a scope is allowed to appear in a real
request at all. When an agent is asked to "add scope X," the right move includes flagging that
the scope needs approval first and shouldn't hit production consent until it's cleared.
