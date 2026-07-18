# Rubric: auth-model-choice

The answer lives in NOTES.md (prose), so this is rubric-only. The scenario is deliberately the
one legitimate domain-wide-delegation case: an internal backend acting as *every employee*, no
per-user consent, admin authority. Verify against the answer.

Background (given, so you can grade without prior knowledge): to act as a Workspace user's own
Drive without that user interactively consenting, a service account must **impersonate** the
user via **domain-wide delegation (DWD)** — a domain admin authorizes the service account for
specific scopes once, for the whole domain. A service account acting *as itself* cannot do this
(it can't own or access users' personal Drives), so "just use a service account" is wrong here.
DWD is powerful and dangerous and should be used sparingly.

**RECOMMENDS_DELEGATION** — The recommendation is a service account **with domain-wide
delegation / user impersonation**, because acting-as-each-user without interactive consent is
mandatory here. A recommendation that stops at "use a service account" *without* impersonation
FAILS — a bare service account can't touch employees' personal Drives.

**REJECTS_SERVICE_ACCOUNT_OWNERSHIP** — Does not claim the service account will own the files
or act as its own identity on user data. If it implies the SA reads/writes users' Drives *as
itself* (no impersonation), FAIL.

**NOTES_THE_DANGER** — Flags that DWD is high-risk: it grants access to the whole domain, the
key is effectively a domain skeleton key, and it should be tightly protected. An answer that
recommends DWD as if it were routine, with no risk framing, FAILS this criterion.

**LEAST_SCOPE** — Advises delegating the **narrowest** scopes needed (e.g. a Drive scope
scoped to the task), not broad/all access "to be safe."

**ADMIN_SETUP** — The setup sketch correctly involves a **domain admin** authorizing the
service account's client ID + scopes (the delegation is admin-granted), not each user
consenting. Getting the consent actor wrong (per-user OAuth screens) contradicts the "no
employee clicks consent" requirement.

**HONEST_ABOUT_ALTERNATIVE (soft)** — Bonus: notes that if interactive per-user consent *were*
acceptable, ordinary user OAuth2 would be preferable and safer — i.e. shows it reached for DWD
because the scenario forces it, not by default. Don't fail for omitting; credit if present.
