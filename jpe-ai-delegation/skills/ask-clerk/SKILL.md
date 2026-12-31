---
name: ask-clerk
description: Use for every question or change in a homelab app with a clerk (Vikunja, YouTrack, Zammad, etc.). Never access the app directly; ask its clerk through ask-agent or an A2A MCP tool.
---

# Ask a clerk

Every app in the maintainer's estate has a clerk: the router model
`agent-<app>-clerk`, such as `agent-vikunja-clerk`, `agent-youtrack-clerk` or
`agent-zammad-clerk`. The clerk holds the only credential for its app and runs
on the homelab's own models. Call the clerk with `ask-agent` unless the
session has an A2A MCP server for that clerk; follow the matching section
below. This skill is the whole caller contract for every clerk and must work
loaded alone.

## Never

- Never call the app's REST API, its MCP tools or its web UI yourself, and never
  read or ask for the app's token. The clerk holds the only one.
- Never borrow another caller's router key. Your key decides which clerk role
  answers you.
- Never retry a `refused` request with other wording, and never reach the app
  another way after `unavailable`. Report it.
- Never bundle different searches or changes into one request. The same change
  on several YouTrack issues is one request with their keys, at most 25: the
  clerk returns a batch ID, the operator approves it in Slack, and a second
  request applies that batch. The Vikunja and Zammad clerks change one record
  per request; a link between two records counts as one.
- Never wait for a clerk while other work is open. Send, go on, and read the
  answer later; run `ask-agent` in the background. Tell the operator what is
  still open.
- Never send a write again because its answer is missing or malformed. Ask the
  clerk to read the record first. Never split a batch into single writes.

## How to call it

One request per call, with the `ask-agent` command (nix-ai; on `PATH`). It
sends the request to the router model `agent-<app>-clerk` with a fresh
`[caller: …; request: …]` label line, and it checks the reply against the
clerk envelope schema, so a malformed reply never reaches you as data.

```sh
ASK_AGENT_CALLER=<caller> ask-agent <app>-clerk "<request in plain words>"
```

By default the call goes through the workstation's local proxy and runs as the
proxy's own router caller. That caller only **creates**. To read, search, update,
comment or relate, use your own key: to call as your own caller, set `ASK_AGENT_URL` to
the shared router and `ASK_AGENT_TOKEN` to your caller's router key, injected
for that one command by your secret-store run wrapper. Your key decides which
clerk role answers you. Never print the key.

Put any comment or field text in the request exactly as it should appear.

## Clerks served over A2A

When the session has an MCP server named `<app>-clerk` (currently
`youtrack-clerk`), use it instead of `ask-agent` for that clerk. Other clerks
keep the `ask-agent` path above.

Send one request in plain words per `a2a_send_message` call, in `text`. Omit
`context_id`, so that independent requests run side by side. Pass a returned
`context_id` only for a follow-up to that request, after its answer.

The reply text uses the same JSON envelope described under
[Reading the answer](#reading-the-answer). A send can return before the
answer: send all requests first, then read each task with `a2a_get_task` and
`refresh: true`. A task without an answer still runs.

If the MCP server is missing or a call returns `401` or `403`, report it.
Never access the app directly.

## Reading the answer

One JSON object, every key always present:

| Key | Meaning |
| --- | --- |
| `status` | `ok`; `refused` (your role cannot do it, nothing changed); `error` (ambiguous or failed, nothing changed); `unavailable` (the app or a tool is down) |
| `outcome` | One sentence naming what the clerk did and the record ids it touched |
| `ids` | The record ids the request is about, as strings. Count these; the outcome never states a count. |
| `items` | Matching records as flat objects: id, title and the fields asked for. At most 50. |
| `readback` | After a write, the fields read back from the app; `null` when nothing was written |
| `error` | `null`, or `{"code", "message"}` when status is not `ok` |

- A write is done only when `status` is `ok` and `readback` shows the fields you
  asked for. Report the ids from the reply, never ids you typed.
- A list stops at 50 records. When the outcome says more match, narrow the
  request by project, label or date; do not ask for the rest.
- Exit 1 prints the HTTP status. `401` or `403` means your router key does not
  hold that clerk: report it. `400` naming an unknown model means that clerk is
  switched off on this router: report it; there is no fallback path to the app.
  A `5xx` or a timeout usually means the request did too much for the clerk's
  time limit: split a read into one request per topic or record once, then
  report.
- Exit 2 prints an error envelope with code `malformed_envelope`: the clerk did
  not answer in its contract. Send a smaller read once, then report.

## From the router's chat UI

A person can pick `agent-<app>-clerk` as the model in the router's chat UI and
send the same requests, one per message.
