# Workspace Studio: error semantics & step design

How to *think about* errors and design a step so flows built on it are robust. The mechanical
side — the `returnElementErrorAction` fields and validation responses — is in `studio-cards`;
this doc is the judgment the docs don't spell out.

## Classify the failure, then set retryability + actionability

`retryability` and `errorActionability` (see `studio-cards`) are two independent axes. Set them
from what *kind* of failure it is:

| Failure kind | `retryability` | `errorActionability` | Frequency |
|---|---|---|---|
| **Transient** — rate limit (429), 5xx, network/connection blip | `RETRYABLE` | `NOT_ACTIONABLE` | **common** — expect it |
| **Configuration** — a scope/permission/setting the user got wrong, or an API change broke | `NOT_RETRYABLE` | `ACTIONABLE` | less common — ideally caught at config time (`onSaveFunction`), but can appear later from underlying API/system changes |
| **Permanent** — the operation genuinely can't succeed and never will | `NOT_RETRYABLE` | `NOT_ACTIONABLE` | rare — realistically only if the underlying service is discontinued |

The common mistake is collapsing everything to one shape (usually `NOT_RETRYABLE` /
`ACTIONABLE`): transient failures then don't retry and drop work that would have succeeded, and
un-fixable failures nag the user to "fix" something they can't.

## Application outcomes are not errors — return them as outputs

The category the docs skip. "Not found," "already exists," "nothing to do," a business-rule
result — these are **expected outcomes**, not failures. Returning them via
`returnElementErrorAction` halts the flow, which is almost never what the flow-builder wants.

Instead, **succeed and report the outcome as an output variable the flow can branch on** — e.g.
a `status` output (`CREATED` / `ALREADY_EXISTS` / `NOT_FOUND`) plus the relevant data. Downstream
steps and conditions read it and route accordingly, no error handling required.

This has a cardinality implication: an output that may be absent (the entity wasn't found, so
there's no `id` to return) must be declared **`cardinality: MULTIPLE`**. `SINGLE` means a value
is **always** present, so the platform expects one — model "maybe zero" as `MULTIPLE` and return
an empty list when there's nothing.

## Design for idempotency: find-or-create, upsert

When the operation allows it, prefer idempotent semantics over a bare create — it removes
conditional wiring the flow-builder would otherwise have to build by hand (check-exists → branch
→ create):

- **Find-or-create** — "Create a file named X" → "Create X **if it doesn't already exist**;
  return the existing one if it does." One step instead of a lookup + a conditional + a create.
- **Upsert** — "Add customer" → "Add the customer, or update the existing record if it's already
  there." Same idea for mutations.

Not always possible — it depends on whether the inputs uniquely identify the target and whether
"already exists" is well-defined — but reach for it when they do. Pair it with the `status`
output above so the flow can still tell *which* happened (created vs. matched vs. updated).
