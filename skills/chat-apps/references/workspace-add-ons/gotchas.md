# Add-on failure modes

Ordered roughly by how often they bite. Most produce confusing errors or silent
misbehavior rather than anything that points at the cause.

## Shape of the thing

**Generating a Chrome extension.** By far the most common. If you've written `manifest.json`,
HTML, CSS, or touched `document`/`window`, stop — the add-on model is server-side and the UI
is Card JSON. See SKILL.md mandates.

**Using Node idioms in Apps Script.** `import`/`export`, `async`/`await`, `fetch`,
`require`, npm packages, Promises. None exist. Trigger functions must be global; network
calls are `UrlFetchApp.fetch()` and block.

**Forgetting `urlFetchWhitelist`.** List every HTTPS prefix you fetch with `UrlFetchApp`.

**No URLs are exempt by default — `googleapis.com` included.** Workspace APIs are exempt
only when you reach them through Apps Script's **built-in services or advanced services**
(`GmailApp`, the advanced Gmail service, etc.), because those never go through `UrlFetchApp`.
Hit `https://gmail.googleapis.com/` directly with `UrlFetchApp` and it must be listed like
any third-party host.

So the exemption tracks *how you call*, not *who you call*:

```javascript
GmailApp.getMessageById(id);                    // exempt — built-in service
UrlFetchApp.fetch('https://gmail.googleapis.com/...');  // must be allowlisted
```

It's **optional for test deployments but required for published ones** — so an add-on that
works all through development breaks at publish, which is the worst time to find out.

**Thinking the HTTP manifest is a different schema.** It isn't. Manifest, cards, and event
objects are the same across runtimes. The only difference is the **value** of `runFunction`
(and friends): a plain function name in Apps Script, an endpoint URL over HTTP. Don't
translate keys — just swap the values.

**Copying deprecated fields from the Apps Script docs.** The `/apps-script/manifest/*` and
`/apps-script/reference/*` pages lag behind the platform and still show fields that are
deprecated. Known case: `composeTrigger.selectActions` (with `text`) — the current field is
`composeTrigger.actions` (with `label`), in *both* runtimes. For schema, trust
`/workspace/add-ons/reference/rpc/*` over anything under `/apps-script/`.

## Response types

**Wrong response wrapper.** Manifest triggers return `RenderActions` bare. `onClick` actions
must wrap it: `{"renderActions": {...}}`. The error message won't tell you this.

**`runFunction` vs `function`.** Manifest uses `runFunction` / `onTriggerFunction`. Card
action JSON uses `function`. Swapping them fails in ways that look like the function doesn't
exist.

## Event objects

**Assuming properties exist.** The event object **omits null and empty properties** entirely.
It does not send them as `null` — the key is absent. Always use optional chaining.

```javascript
// WRONG — throws when nothing is selected
const id = e.drive.selectedItems[0].id;

// RIGHT
const id = e.drive?.selectedItems?.[0]?.id;
if (!id) return errorCard('Select a file first.');
```

This applies to `formInputs`, `parameters`, and every host object. Form inputs nest deeper
than people expect:

```javascript
const name = e.commonEventObject?.formInputs?.contact_name?.stringInputs?.value?.[0];
```

## Reading form inputs

Where a widget's value lands depends on the widget. Guessing wrong is silent, not loud.

| Widget | Read from |
|---|---|
| `TextInput`, `SelectionInput`, switch, checkbox | `formInputs[name].stringInputs.value[]` |
| `DateTimePicker` (`DATE_AND_TIME`) | `formInputs[name].dateTimeInput.msSinceEpoch` |
| `DateTimePicker` (`DATE_ONLY`) | `formInputs[name].dateInput.msSinceEpoch` |
| `DateTimePicker` (`TIME_ONLY`) | `formInputs[name].timeInput.hours` / `.minutes` |

**Switches and checkboxes are strings, not booleans.** There is no `booleanInputs`. A
selected switch arrives as the *string* `"true"`:

```javascript
// WRONG — "false" is a truthy string, so this is always true
const on = e.commonEventObject?.formInputs?.notify?.stringInputs?.value?.[0];
if (on) { /* fires even when the switch is off */ }

// RIGHT
const on = e.commonEventObject?.formInputs?.notify?.stringInputs?.value?.[0] === 'true';
```

**Date/time values can't be read from `stringInputs` at all** — that key is simply absent for
picker widgets. Use `dateInput` / `dateTimeInput` / `timeInput`.

**`msSinceEpoch` arrives as a `string`, not a number.** It's an int64, and int64 serializes as
a string in JSON. This bites in the least obvious way:

```javascript
const ms = e.commonEventObject.formInputs.due.dateInput.msSinceEpoch;  // "1672574400000"

new Date(ms);          // WRONG — Invalid Date (string is parsed as a date, not a timestamp)
new Date(Number(ms));  // RIGHT
```

Comparisons like `ms < Date.now()` happen to work (JS coerces), which makes it worse — the
bug hides until something calls `new Date()` or `+`.

Single-valued widgets still return a **one-element array**; multi-select widgets return all
values in the same list. Always index, and don't assume length 1.

**`msSinceEpoch` here, ISO 8601 in Studio.** The same `DateTimePicker` reports a number in a
card form but an ISO string in `workflow.*.inputs[name].timestampValues[0]`. See
`references/workspace-add-ons/hosts/studio.md`.

**Trusting form input.** Validate everything server-side before using it in an API call.
Client-side validation is a UX affordance, not a guarantee — and in Studio, an upstream step
can hand your step malformed data with no UI involved at all.

## Raw JSON encoding

Builders normalize these for you. Writing JSON by hand, they're yours. Audited against
`reference/rpc/google.apps.card.v1` — the list is short, which is the good news.

**`Color` is float 0–1 — not hex, not 0–255.** The single most likely thing to get wrong,
because every other UI toolkit you've used takes hex:

```javascript
// WRONG
{ color: '#ff0000' }
{ color: { red: 255, green: 0, blue: 0 } }

// RIGHT — "a float number between 0 and 1 based on the RGB color value"
{ color: { red: 1, green: 0, blue: 0 } }
```

Divide by 255: `#4285F4` → `{ red: 0.259, green: 0.522, blue: 0.957 }`. `alpha` defaults to
`1.0` when omitted. (`BorderStyle.strokeColor` ignores `alpha` entirely.)

**int64 fields serialize as strings, in both directions.** In the card schema
`DateTimePicker.valueMsEpoch` is the only one — write it as `String(ms)`. On the event side,
`dateInput.msSinceEpoch` / `dateTimeInput.msSinceEpoch` come back as strings — read them
through `Number()`. See "Reading form inputs" above.

**What is *not* a trap** (as of the current published schema): every other numeric card field
is `int32` (`columnCount`, `maxLines`, `cornerRadius`, `characterLimit`,
`uncollapsibleWidgetsCount`, …) or `double` (`aspectRatio`) — plain JSON numbers. Enums are
plain strings (`"CIRCLE"`, `"FILLED"`). No special casing needed.

If the card schema gains fields, re-audit with `grep -i 'int64\|^float$\|^double$'` over
`reference/rpc/google.apps.card.v1` — that's the whole method.

## Action parameters: array to send in JSON, record everywhere else

The shape of an action's parameters **is not the same across the round trip**, and it's a
frequent mistake. Three surfaces, two shapes:

| Surface | Shape |
|---|---|
| **Send, raw JSON** — `Action.parameters` | **array**: `[{ key, value }, …]` |
| **Send, Apps Script builder** — `Action.setParameters(...)` | **record**: `{ key: value }` |
| **Receive, in the handler** — `commonEventObject.parameters` | **record**: `{ key: value }` |

The **array form is only the raw-JSON write.** Both the *read* and the *builder write* use the
plain `{key: value}` record. So an agent that writes a `Record<string,string>` into raw-JSON
`parameters` (the natural instinct, since that's how you *read* them) produces a payload the
host rejects.

```javascript
// SEND, raw JSON — ARRAY of {key, value}
{ action: { function: 'handleClick',
            parameters: [{ key: 'id', value: '42' }, { key: 'mode', value: 'edit' }] } }

// SEND, Apps Script builder — RECORD
CardService.newAction().setFunctionName('handleClick').setParameters({ id: '42', mode: 'edit' });

// RECEIVE, in the handler — RECORD
function handleClick(e) {
  const id   = e.commonEventObject?.parameters?.id;    // '42'
  const mode = e.commonEventObject?.parameters?.mode;  // 'edit'
}
```

Values are strings on both ends — there's no typing. The asymmetry is purely array-vs-record,
and only the raw-JSON send is the array.

## Permissions and tokens

**Reusing the Gmail access token.** `e.gmail.accessToken` is **single-use, short-lived, and
scoped to the one message/draft that triggered the add-on**. Never cache it, never reuse it
across events. Pull it from the event every time.

**Passing the Gmail token the wrong way.** How you hand it over depends on the API, and only
one of these is widely known:

- **Apps Script `GmailApp`** → `GmailApp.setCurrentMessageAccessToken(token)`
- **Gmail REST API** → the `X-Goog-Gmail-Access-Token` header, *in addition to* the normal
  `Authorization: Bearer <user OAuth token>`

There's no `setCurrentMessageAccessToken` for REST. Sending only `Authorization` fails on
`gmail.addons.current.message.*` scopes. See `references/workspace-add-ons/hosts/gmail.md`.

**Skipping the file-scope check.** In Drive and the Editors, check
`addonHasFileScopePermission` before reading file content. If it's `false` you must request
access first — see `references/workspace-add-ons/hosts/drive-editors.md`.

**Not validating the request token (HTTP runtime).** Any unauthenticated caller can POST to
your endpoint. Validation is mandatory. See `references/workspace-add-ons/http-runtime.md`.

**Returning 4xx/5xx for add-on errors (HTTP runtime).** Add-on responses are **HTTP 200**,
errors included — put the failure in the body as a card, notification, or
`AuthorizationError`. A non-200 is a transport failure: the host drops the body and your
error UI never renders. (Rejecting an unverified token *is* a legitimate 403 — there's no
card to show a stranger.)

**Using the basic auth prompt in a public add-on.** `basicAuthorizationPrompt` is only
allowed for internal add-ons — **published add-ons must use a custom card**. Except in Chat,
where basic is the *only* option. See `references/workspace-add-ons/authorization.md`.

**Forgetting `onClose: "RELOAD"` on a sign-in link.** The user completes third-party auth and
returns to a stale card that still says "please sign in." See `references/workspace-add-ons/authorization.md`.

**Treating a declared scope as a granted scope.** With granular OAuth consent, users can
grant a subset of what the manifest asks for. Check
`authorizationEventObject.authorizedScopes` before relying on a scope.

## Practice

**Missing the locale scope.** Include `https://www.googleapis.com/auth/script.locale` in
`oauthScopes` or locale and date/time handling misbehave.

**Monolithic card JSON.** Long card literals get hard to follow — factor them into helpers.

But **let helpers earn their place.** A helper that takes no arguments and is called once is
ceremony, not structure: a four-widget card reads better as one `buildFooCard()` than as four
zero-arg widget functions. Factor when there's reuse (a widget on several cards) or
parameterization (a row rendered per item) — not one-helper-per-widget by reflex.

**Unhandled errors reaching the user.** Wrap trigger logic in try/catch. Log the full error
and stack for yourself; return a short, actionable message to the user via a `Notification`
or an error card. Never surface a stack trace.

**Not logging.** Use `console.log/warn/error`. With `"exceptionLogging": "STACKDRIVER"` these
land in Cloud Logging, which is the only view you get into failures users hit.
