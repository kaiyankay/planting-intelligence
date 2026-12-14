# Local AI backend — offline by default

A small server for this computer only. It serves the site and, on the same origin, the assistant API that
carries requests to Claude Sonnet when the owner has switched live mode on. **With the example configuration it
sends nothing to any provider.**

- Nothing is contacted at start or in the background: not a model listing, not a token count, not a
  connectivity check. The tests run with the network blocked and assert that the request counter is 0.
- The model id `claude-sonnet-5-5` is configuration. It is never looked up. `GET /api/ai/health` says
  `modelVerified: true` only after a successful reply that names this model was recorded in the usage ledger.
- No real key is needed, read or stored to build or test this. The tests cannot open the repository's `.env`.
- Every provider request is counted in a ledger on disk before it is sent. When the budget is used up, nothing is
  sent. Restarting the server does not reset the count.

Standard library Python only (3.9 or newer). Nothing to install.

## Files (paths from the repository root)

| Path | What it is |
|---|---|
| `tools/ai_backend/server.py` | the server: static site + `/api/ai/*`, bound to `127.0.0.1` |
| `tools/ai_backend/config.py` | reads the environment and `.env`; decides offline / ready / misconfigured |
| `tools/ai_backend/tools.py` | the server-side tool allowlist and the checks of a tool call |
| `tools/ai_backend/tool_schemas.json` | the tool definitions, generated from `src/design/assistant.js` and `src/mix/tools.js` |
| `tools/ai_backend/mix_prompt.json` | the system prompt of the step `mix`, generated from `src/mix/prompt.js`, with its sha256 |
| `tools/ai_backend/provider.py` | the only code that could contact the provider (`VendorTransport`), behind the gate |
| `tools/ai_backend/ledger.py` | the persistent usage ledger and the budget check |
| `tools/ai_backend/budget.py` | the owner's command: `status`, and `reset --confirm RESET` |
| `tools/ai_backend/trace.py` | the local audit trace (which tools were called; no content by default) |
| `tools/ai_backend/export_trace.py` | a summary of the trace that can be published (never content) |
| `.ai-usage/` | `ledger.json`, `trace.jsonl`, `archive/` (ignored by git, never served). Created at the first live request. |
| `tools/ai_backend/tests/` | offline tests; `fake_transport.py` is a scripted fixture for tests only |
| `tools/ai_backend/run_tests.py` | runs the tests and writes `docs/phase-02-2/qa/backend_tests.json` |
| `.env.example` | example configuration without a secret (tracked) |
| `.env` | your local configuration (ignored by git, never served, never published) |

## Start

```
python3 -I tools/ai_backend/server.py --port 8801
```

It prints the address (`http://127.0.0.1:8801/`) and one status line, for example
`AI: offline (AI_LIVE_ENABLED=false)`. The page and the API share that origin. There is no option to bind to
another address. `tools/serve.py` still works as before and has no API.

## Endpoints

### `GET /api/ai/health`

Configuration status only. The provider is never contacted by this endpoint.

```json
{ "service": "planting-intelligence-ai", "status": "offline", "liveEnabled": false, "keyPresent": false,
  "model": "claude-sonnet-5-5", "modelVerified": false, "modelSeen": null,
  "caps": { "maxRounds": 3, "maxOutputTokens": 1024, "requestTimeoutSeconds": 30, "maxRequestsPerSession": 20,
            "maxRequestsTotal": 100, "maxBodyBytes": 65536, "maxTextChars": 2000, "maxContextBytes": 49152,
            "steps": {
              "default": { "maxRounds": 3, "maxOutputTokens": 1024, "maxBodyBytes": 65536, "maxContextBytes": 49152,
                           "requestTimeoutSeconds": 30 },
              "mix":     { "maxRounds": 6, "maxOutputTokens": 4096, "maxBodyBytes": 262144, "maxContextBytes": 196608,
                           "requestTimeoutSeconds": 120, "effort": "medium", "thinking": "adaptive" } } },
  "prompts": { "default": { "version": "02.2-...", "sha256": "..." }, "mix": { "version": "...", "sha256": "..." } },
  "closedSteps": [], "paused": false,
  "budget": { "maxRequests": 50, "usedRequests": 0, "remainingRequests": 50, "maxUsd": 5.0, "usedUsd": 0.0,
              "remainingUsd": 5.0, "exhausted": false, "reason": null, "unknownUsageRequests": 0,
              "pricesPerMTok": { "input": 2.0, "output": 10.0, "cacheRead": 0.1, "cacheWrite": 2.5 },
              "since": "2026-12-01T00:00:00Z" },
  "traceContent": false,
  "vendorRequests": 0, "requestsCounted": 0, "toolSchemaVersion": "...", "reason": "...", "warnings": [],
  "note": "configuration status only; the provider is never contacted by this endpoint" }
```

`status` is `offline` whenever `AI_LIVE_ENABLED` is not `true` (a key that is present changes nothing),
`misconfigured` when live mode was asked for but the key is empty, a value is invalid, the model is not a
Sonnet id, the tool schema file cannot be used or the usage ledger cannot be read or written, `paused` when live
mode is ready and the off switch is set, and `ready` otherwise. The key is reported as present or not present:
never its value, a prefix or its length.

- The flat keys of `caps` are the limits of the steps site / conditions / beds, as before. `caps.steps` has both
  profiles.
- `prompts` names versions and checksums, never a prompt text. `prompts.mix` is `null` and `closedSteps` is
  `["mix"]` when `mix_prompt.json` cannot be used; the other steps stay usable.
- `budget` is read from the ledger file. With a ledger that cannot be read, `usedRequests` and `usedUsd` are
  `null` and `exhausted` is `true`. `exhausted` is also `true` when the money left does not cover the cheapest
  request this server could make.
- `modelSeen` is the model id of the most recent reply in the ledger.
- `vendorRequests` counts requests handed to the network by `provider.py` since the server started;
  `requestsCounted` counts the requests of this run. Neither is the budget.

### `POST /api/ai/turn`

One round of an assistant turn. Body (JSON):

```
first round   { "sessionId": "...", "turnId": "...", "step": "site" | "conditions" | "beds" | "mix",
                "text": "<the user's words>", "context": { ...the workspace's context summary... } }
later rounds  { "sessionId": "...", "turnId": "...", "step": "<the same step>",
                "toolResults": [ { "toolUseId": "...", "name": "...", "ok": true, "content": <any JSON> } ] }
cancel        { "sessionId": "...", "turnId": "...", "step": "<any step>", "cancel": true }
```

Answer when live:

```
{ "turnId": "...", "round": 1, "stop": "tool_use" | "end" | "refusal" | "max_tokens",
  "toolCalls": [ { "id": "...", "name": "...", "arguments": { ... } } ],
  "rejectedCalls": [ { "name": "...", "code": "NO_TOOL" | "WRONG_STEP" | "BAD_ARGUMENTS" } ],
  "message": "..." | null, "usage": { "input_tokens": 0, "output_tokens": 0 } | null, "roundsRemaining": 2,
  "model": "<the model id the reply names>" | null, "truncated": false,
  "budget": { ...the same object as in health... } }
```

Answer to a cancel: `{ "turnId": "...", "cancelled": true | false }`.

- `roundsRemaining` comes from the profile of the step (3 rounds by default, 6 in the step `mix`).
- `truncated` is `true` when the reply was cut off by the output limit (`stop: "max_tokens"`). The turn is closed.
- A cancel drops the open turn if there is one. It never causes a provider request. It is answered also when live
  mode is off, when AI is paused and when the budget is used up. If the provider is still answering that turn,
  the reply is discarded when it arrives; the request that was already made stays counted, with its usage, and
  the waiting request is answered with 409 `TURN_CANCELLED`.

- `toolCalls` are proposals to run in the browser through `AssistantTools.run`; nothing is applied by the server.
- A call the allowlist refuses is listed in `rejectedCalls` and never in `toolCalls`. On the next round the server
  itself answers it to the model as an error; the browser sends results only for the calls it was given, all of
  them, in one request.
- The conversation of a turn is kept in the server's memory (bounded, gone when the turn ends or the server
  stops), so the browser sends only tool results. `context` is used in the first round only.
- With `refusal` and `max_tokens` no tool call is forwarded, even if the cut-off reply contained one.
- A turn ends with `end`, `refusal`, `max_tokens`, an error from the provider, a change of step, or the round limit.

Errors are `{ "error": { "code": "...", "message": "..." } }`. Checks run in this order:

| Check | Status | Code |
|---|---|---|
| unknown path under `/api/` | 404 | `NOT_FOUND` |
| wrong method | 405 | `METHOD_NOT_ALLOWED` |
| `Host` is not `127.0.0.1:<port>` / `localhost:<port>`, `Origin` missing (POST) or not `http://<Host>`, or `Sec-Fetch-Site` is not same-origin | 403 | `ORIGIN_NOT_ALLOWED` |
| not `Content-Type: application/json` | 415 | `UNSUPPORTED_MEDIA_TYPE` |
| no `Content-Length` | 411 | `LENGTH_REQUIRED` |
| body larger than the largest body cap of any step (at most one byte past it is read) | 413 | `BODY_TOO_LARGE` |
| body larger than the cap of its own step (`AI_MAX_BODY_BYTES`, or `AI_MIX_MAX_BODY_BYTES` in the step `mix`; a body whose step cannot be read is held to the first) | 413 | `BODY_TOO_LARGE` |
| not a JSON object | 400 | `BAD_JSON` |
| `model`, `tools`, `system`, `max_tokens`, `apiKey`, `messages`, `tool_choice` ... sent by the page | 400 | `FIELD_NOT_ALLOWED` |
| any other unknown field, bad ids, text and toolResults together or both missing, empty text, a cancel with anything else in it | 400 | `BAD_REQUEST` |
| step not `site` / `conditions` / `beds` / `mix` | 400 | `BAD_STEP` |
| context not an object / larger than three quarters of the body cap of the step | 400 | `BAD_CONTEXT` / `CONTEXT_TOO_LARGE` |
| text longer than `AI_MAX_TEXT_CHARS` | 400 | `TEXT_TOO_LONG` |
| malformed tool results (or, later, results that do not answer the previous round's calls) | 400 | `BAD_TOOL_RESULTS` |
| (a cancel is answered here) | 200 | |
| **the off switch** — "AI is paused on this server. Nothing was sent." | 503 | `AI_PAUSED` |
| **the gate: live mode is not on** — "AI is not enabled on this server. Nothing was sent to any provider." | 503 | `AI_DISABLED` |
| step `mix` while `mix_prompt.json` is missing or does not match its checksum | 503 | `AI_DISABLED` |
| session / run request limit used up | 429 | `SESSION_LIMIT` / `TOTAL_LIMIT` |
| turn state | 409 | `TURN_EXISTS`, `UNKNOWN_TURN`, `TURN_BUSY`, `STEP_CHANGED`, `ROUND_LIMIT` |
| **the persistent budget** is used up, or this request could exceed it | 429 | `BUDGET_EXHAUSTED` |
| the usage ledger cannot be read or written | 503 | `AI_DISABLED` |
| provider failure (reported once, never retried) | 502 / 504 | `PROVIDER_ERROR`, `BAD_PROVIDER_REPLY` / `PROVIDER_TIMEOUT` |
| the turn was cancelled while the provider was answering | 409 | `TURN_CANCELLED` |

Validation comes before the gate so that all of it can be tested offline; the gate comes before anything that
could touch the ledger or a transport. Everything else under `/api/` answers 404 as JSON. No CORS header is ever sent.

### `POST /api/ai/control`

The off switch at run time. Body: `{ "action": "pause" }` or `{ "action": "resume" }`, as `application/json`, at
most 1024 bytes, with the same origin checks as a turn. Answer: `{ "paused": true | false, "status": "<health status>" }`.

- `pause` always works. While paused, every turn is refused with 503 `AI_PAUSED` before the ledger or a
  transport is touched. Health says `paused: true`, and `status: "paused"` if live mode was ready.
- `resume` clears the flag only when live mode is ready by the owner's configuration. Otherwise it answers 409
  `RESUME_REFUSED` and changes nothing. It can never turn live mode on.
- The flag lives in memory. A restarted server is not paused; its configuration decides.
- Anything else in the body is refused with 400 `BAD_REQUEST`. There is no action that resets the budget.

## Request profiles

The limits and the system prompt of a request come from the step of the turn. The page cannot change them.

| | steps `site`, `conditions`, `beds` | step `mix` |
|---|---|---|
| rounds per turn | `AI_MAX_ROUNDS` (3) | `AI_MIX_MAX_ROUNDS` (6) |
| output limit, `max_tokens` | `AI_MAX_OUTPUT_TOKENS` (1024) | `AI_MIX_MAX_OUTPUT_TOKENS` (4096) |
| request body cap | `AI_MAX_BODY_BYTES` (65536) | `AI_MIX_MAX_BODY_BYTES` (262144) |
| provider timeout | `AI_REQUEST_TIMEOUT_SECONDS` (30) | `AI_MIX_REQUEST_TIMEOUT_SECONDS` (120) |
| system prompt | the fixed text in `provider.py` | the text of `mix_prompt.json` |
| `output_config.effort` | not sent | `AI_MIX_EFFORT` (medium) |
| `thinking` | not sent | not sent, or `{"type": "between_tools"}` with `AI_MIX_THINKING=between_tools` |

Every request also carries the top-level field `"cache_control": {"type": "ephemeral"}` (automatic prompt
caching) and `"tool_choice": {"type": "auto"}`. Never sent: `temperature`, `top_p`, `top_k`, `fallbacks`, a forced
tool choice, `thinking: disabled`, another model. `provider.py` refuses to send a body with any other field.
Changing an `AI_MIX_*` value does not change the other steps, and the other way round.

`mix_prompt.json` is generated, like the tool list:

```
.venv/bin/python tools/phase02_2/export_tool_schemas.py           # writes tool_schemas.json and mix_prompt.json
.venv/bin/python tools/phase02_2/export_tool_schemas.py --check   # exits 1 if either differs from the page's modules
```

The server reads it at start. If it is missing, unreadable, empty or its `sha256` does not match its text, the
step `mix` is closed (503 `AI_DISABLED` with the reason) and health reports it. The other steps keep working.

## Budget: the usage ledger

`.ai-usage/ledger.json` counts every request handed to the provider, also the failed ones, with tokens, cost and
the model id of each reply. It holds no text and no key. Per request:

1. The ledger is read under a lock. The request is refused with 429 `BUDGET_EXHAUSTED`, and nothing is sent, when
   `requests` has reached `AI_BUDGET_MAX_REQUESTS`, or when the recorded cost plus the worst case of this request
   is more than `AI_BUDGET_USD`.
   Worst case = (request body bytes / 3, rounded up) input tokens at the input price, with no cache hit, plus the
   whole output limit at the output price.
2. The request is counted and charged its worst case, and the file is written to disk (temporary file, `fsync`,
   rename) **before** the network send.
3. After the reply, the worst case is replaced by the cost of the real usage at the configured prices. A request
   that failed, timed out or never came back keeps the worst case (`unknownUsageRequests`), so a failure cannot
   hide spend. An entry that still says `"outcome": "pending"` belongs to a request whose end was never recorded.

Fail closed: if the file exists and cannot be read or is not a valid ledger, or if it cannot be written, the
server sends nothing (503 `AI_DISABLED`, health `misconfigured`). It never starts a fresh count by itself. A
missing file is created at the first live request.

The limits of one run (`AI_MAX_REQUESTS_PER_SESSION`, `AI_MAX_REQUESTS_TOTAL`) stay as additional limits. They
are in memory; the budget is not.

Prices are configuration (`AI_PRICE_*_PER_MTOK`, US dollars per million tokens). Check them against the
provider's price list; the cost in the ledger is this server's arithmetic, not an invoice.

```
python3 -I tools/ai_backend/budget.py status                   # requests, tokens, cost, limits; no secret
python3 -I tools/ai_backend/budget.py reset --confirm RESET    # archive the ledger, start a new one
```

`reset` moves the ledger to `.ai-usage/archive/ledger-<UTC timestamp>.json` and starts an empty one. It is the
owner's explicit act and the only reset there is: the server has none, the page has none, a restart is none. A
damaged ledger is archived as it is, which reopens the gate. The trace is not touched by a reset.

## Audit trace

`.ai-usage/trace.jsonl` has one line per provider request, one per reply or error, and one per round of tool
results. It shows which tools a model really called.

```
{"kind":"request","n":1,"at":"...","step":"mix","turn":"<12 hex>","round":1,"toolsDeclared":19,"messageCount":1,"bodyBytes":41234,"promptVersion":"..."}
{"kind":"reply","n":1,"at":"...","step":"mix","turn":"...","round":1,"stop":"tool_use","model":"...","usage":{...},"costUsd":0.0173,
 "toolCalls":[{"name":"readPlant","argumentKeys":["plantId"],"accepted":true,"rejectedCode":null}],"textChars":0}
{"kind":"results","at":"...","step":"mix","turn":"...","round":1,"results":[{"name":"readPlant","ok":true,"bytes":812,"answeredByServer":false}]}
{"kind":"error","n":2,"at":"...","step":"mix","turn":"...","round":2,"code":"PROVIDER_TIMEOUT","status":null}
```

- `n` is the request number of the ledger. `turn` is the first 12 hex digits of sha256(sessionId + "/" + turnId).
- A results line carries the round whose tool calls it answers. `answeredByServer` marks a call the allowlist
  refused, which the server answers to the model itself.
- In an error line, `status` is the HTTP status the provider answered with, or `null`.
- A reply that arrived after a cancel has `"discarded": true`. A tool call in a cut-off or refused reply has
  `"rejectedCode": "NOT_FORWARDED"`. A name that is not a plain identifier is written as `(invalid)`.
- By default a line holds numbers, codes and tool names only: no user text, no context, no argument values, no
  tool result content, no reply text.
- Never written, whatever the setting: the key, any header, the system prompt text.
- If the trace cannot be written, the turn goes on and health shows a warning.

**`AI_TRACE_CONTENT=true`** (only the word `true`) adds a `"content"` field to the lines: the user's text and
the context, the reply's content blocks without the text of thinking blocks, the tool result contents, the error
message. This raw record is for local review. It stays on this computer, it is ignored by git, and it must be
reviewed before anything from it is published. Health shows a warning while the setting is on.

```
python3 -I tools/ai_backend/export_trace.py                 # prints a summary (JSON)
python3 -I tools/ai_backend/export_trace.py --out FILE      # writes it
```

The summary is what may be published: per turn (by its hash) the rounds in order, with the tools called,
accepted or rejected, the results (ok, bytes), stop reasons, usage and cost, and totals (requests, tokens, cost,
models seen, tools used with counts). Every value is copied field by field and checked. The summary never has a
`content` field, also when the trace was recorded with `AI_TRACE_CONTENT=true`.

## Tools per step

`tools.py` decides what the model may be offered, from `tool_schemas.json`:

- `site`: only tools that read and belong to every step (`getContext`, `queryAt`)
- `conditions`: those + the conditions tools
- `beds`: those + the beds tools
- `mix`: the mix tools only (`src/mix/tools.js`, `MODEL_TOOLS`); no tool of the spatial steps

Every tool call in a reply is checked again (`check_call`): the tool exists, is allowed in the step, the
arguments are an object, no unknown argument, required ones present, and type / enum / minimum / maximum of the
top-level arguments. The browser's own engine still validates each proposal in full before anything can be applied.
A schema file whose step lists disagree with these rules is refused and the backend stays closed.

`tool_schemas.json` is generated from `src/design/assistant.js` (`COMMON_TOOLS`, `CONDITION_TOOLS`, `BED_TOOLS`)
and `src/mix/tools.js` (`MODEL_TOOLS`) by `tools/phase02_2/export_tool_schemas.py`. Regenerate it when they change.

## What is checked, and what is not

Checked here: bind address, origin and host, body size, request shape, step, tool allowlist, model, prompt and
limits fixed by the server, the persistent budget, the limits of one run, rounds, secrets kept out of logs /
answers / ledger / trace / static files, no background requests. Dotfiles and dot-directories (`.env`,
`.env.local`, `.git/`, `.venv/`, `.ai-usage/` ...) are never served.

Not checked or not done here: there is no user authentication (the server is for one person on `127.0.0.1`); the
cost in the ledger is computed from the reported usage and the configured prices, it is not the provider's
invoice; the tests never contact the real service, so the model id, the key's permissions, the API version
header (`anthropic-version: 2026-10-21`) and the request fields are confirmed only by the first live request;
streaming is not used; the geometry and evidence inside tool arguments are validated by the browser's engine,
not here. A provider request that is in flight cannot be aborted: a cancel discards its reply.

Logging: one line per API request on stderr — method, path, status, error code. Never headers, bodies, the
user's text, the context or anything of the key. Static requests are silent. The key is also removed from any
provider error text and from any reply text before it is answered or traced.

## Tests

```
.venv/bin/python tools/ai_backend/run_tests.py                              # writes docs/phase-02-2/qa/backend_tests.json
.venv/bin/python -m unittest discover -s tools/ai_backend/tests -v          # same tests, no file
```

All tests are offline. A guard refuses and records any attempt to reach another computer; the suite fails if
one is recorded or if `provider.VENDOR_REQUESTS` is not 0. Replies "from the provider" are hand-written fixtures
in `tests/fake_transport.py`, labelled "fixture, not model output"; token counts and model ids in them are
invented. Nothing outside the test code can select that fixture: no environment variable, command-line flag,
header or request field.

The tests cannot read the real configuration or touch the real ledger. During every test the default `.env`
path points into a temporary folder, the known keys are taken out of the process environment, an attempt to
open the repository's own `.env` is refused and recorded, and the ledger and the trace live in the test's
temporary folder. The suite fails if `.ai-usage/` in the repository was created or changed while it ran.

## Activation

These are the owner's steps, with the real paths. The code does none of them by itself.

1. Create the local file and protect it, without showing its content anywhere:
   `cp .env.example .env && chmod 600 .env`, then open `.env` (repository root) in an editor and paste the key
   after `ANTHROPIC_API_KEY=` privately. Prefer a key that has not been pasted anywhere before. Save. **Leave
   `AI_LIVE_ENABLED=false`** until spending has been explicitly permitted. Check with `git status` that `.env`
   is not listed.
2. Set the budget in `.env` (`AI_BUDGET_MAX_REQUESTS`, `AI_BUDGET_USD`) and check the prices. Run
   `python3 -I tools/ai_backend/budget.py status` to see what is already recorded.
3. After the budget and the test are confirmed: set `AI_LIVE_ENABLED=true` in `.env` (locally only), restart the
   server, and confirm `GET /api/ai/health` says `ready`. The first successful reply records the model that
   answered in the ledger; health then says `modelVerified: true` if it is the configured one. If the model is
   not available: stop and report. No other model is tried automatically.
4. Run the bounded end-to-end tests under the agreed budget. To stop at once without a restart:
   `POST /api/ai/control {"action": "pause"}` from the page. Set `AI_LIVE_ENABLED=false` again afterwards.
5. `python3 -I tools/ai_backend/export_trace.py --out FILE` gives the record of what was called.

Points that cannot be confirmed offline:

- Thinking counts toward the output limit. `AI_MAX_OUTPUT_TOKENS=1024` is small for the current Sonnet in the
  spatial steps: a reply may stop with `max_tokens` before a tool call is written (`truncated: true`). The step
  `mix` has 4096 and `AI_MIX_THINKING=between_tools` to turn extended thinking off there.
- Refusals are passed through as `stop: "refusal"`; no fallback model is configured, on purpose.
- If the request fails with a certificate error, the Python installation lacks root certificates (a property of
  the installation, not of this code).

Public deployment is a different matter: GitHub Pages is static and never holds the key or this backend.
The Pages build, `tools/release/build_site.mjs`, refuses to publish a `.env*` file (other than `.env.example`) or a
file that contains a string that looks like an Anthropic key (`sk-ant-` followed by 20 or more key characters).
