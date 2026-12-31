---
name: track-followups
description: "Record triaged follow-up work where it'll be seen: create the item in Vikunja or Zammad (incidents), deduplicating first and reporting the id. Use when session work outlives it or items were triaged elsewhere. Never opens a GitHub issue."
license: Apache-2.0
metadata:
  author: "dryvist homelab"
  hermes: '{"category":"workflow","related_skills":["wrap-up"],"tags":["tracking","followups","triage"]}'
---

# Track Follow-Ups

Given follow-up items that have already been triaged, put each one where it will
be seen again. **A listed follow-up is not a tracked follow-up.** This skill
creates the item and reports back what it created.

It owns the routing and the creation mechanics. Callers own the triage: when
items arrive untriaged, run `/agentops:triage` on each one first.

## Routing

| Kind of item | Destination | Why |
| --- | --- | --- |
| Work to be done — defects, features, chores, tech debt, side quests | **Your issue tracker** (Vikunja) | It is a task; it belongs on the board with everything else |
| Incidents — outages, anomalies, RCA-worthy events, security findings, weaknesses | **The incident system of record** (Zammad) | Incidents need a lifecycle, an audit trail, and a place that is not public |
| Small enough to finish next session (roughly 1–3 tasks) | The next-session prompt | Tracking it would be overhead; it is about to be done |

### GitHub issues are never created

Public GitHub carries **pull requests only**. Never open a GitHub issue, and never
put an incident narrative, security finding, credential detail, internal hostname,
topology, or outage timeline in any GitHub issue, PR body, comment, or commit
message. "It is only a side quest" is not an exemption — that reasoning is exactly
how operational detail reaches a public repository.

An item that is both an incident and a code fix gets **split**: an incident ticket
and a tracker task, each carrying the other's URL in its description. Cross-linking
is a plain URL each way; there is no integration to configure.

## Procedure

### 1. Confirm the route is there

Work-item and incident calls go through their app clerk with `ask-clerk`.
Never call an app's API, MCP tools, or web UI directly. If the clerk is
unavailable or returns an unknown model, use the listing behavior below.

No route available for a destination means this skill
**falls back to listing** those items and says so in one line — it does not
silently drop them, and it does not guess an identifier, project, or ticket number.

In a cloud session (`CLAUDE_CODE_REMOTE=true`) the tracker and incident system are
unreachable. List the items under `FOLLOW-UPS` or `INCIDENTS` in the final report
for a local session to file, and create nothing.

### 2. Deduplicate before creating

Search the destination for an existing open item covering the same thing.

```text
tracker:   ask-clerk vikunja: "List open tasks about <distinctive phrase>."
incidents: ask-clerk zammad:  "List open tickets about <distinctive phrase>."
```

A match means **update it** — add a comment carrying the new evidence — rather than
creating a near-duplicate. When the search could not run, still create the item but
mark it `[dedup not checked — tracker unavailable this session]`. Never present an
unchecked list as deduplicated.

### 3. Resolve the destination project

Name the project in plain words in the create request; the clerk resolves the name
to an id from its own tool output and refuses an ambiguous one. Never pass a
hard-coded project id: identifiers differ per install and per person, and a
hard-coded one silently files work into someone else's board.

Ask the user which project when the search is ambiguous and no default is
configured for the session.

### 4. Create the item

```text
ask-clerk vikunja: "Create a task in project <name>. Title: <imperative, specific —
  the change, not the symptom>. Description: <what, why it matters, what was already
  tried, and the URL of the PR / ticket / plan file it came from>."
```

The task exists only when the reply has `status` `ok` and a `readback`; report the id
from `ids`.

Title rules: imperative and specific enough to act on cold — "Fix stale
`agent-validated` status after a force-push", not "CI thing". Description carries
the context the next reader will not have, and the origin URL so the trail is
navigable both ways.

### 4b. Create an incident: every ticket needs a closure condition

A ticket with no closure condition never closes — it sits open until someone
reads the whole thing again. Every Zammad ticket this skill creates states, in
its first article, how it closes:

```text
type: outage | weakness | hygiene
resolved_when: probe:<bounded query the reviewer can re-run>
             | url:<the PR or Vikunja task URL that fixes this>
             | ttl:<days, for hygiene only>
```

Ask the Zammad clerk to create the ticket with the required fields and the
`type` / `resolved_when` block in its first article. Require readback of the
created ticket and its required fields.

- `detection_method`: `probe` | `user-report` | `alert` | `agent` | `other`
  — a Claude session filing its own finding uses `agent`.
- `source_issue`: the Vikunja task or PR URL this ticket came from.
- For a **weakness**, `source_issue` must point at the task or PR that fixes
  it — create the Vikunja task first (step 4) if none exists yet, and use its
  URL.

Closure differs by `type`, and it is never "looks fixed":

| Type | Closes when | How |
| --- | --- | --- |
| `outage` | a probe confirms recovery | re-run the `resolved_when` probe, then close |
| `weakness` | the linked PR merges or the linked task is done | verify the link, then close |
| `hygiene` | `ttl` elapses | Ask the clerk to set pending close; do not close on "probably fine". |

Every close request asks the clerk to set `root_cause`, whichever type it is.

For plain work items with no incident shape, use step 4 (Vikunja) instead —
this step is for the incident destination only.

### 5. Report what was created

Return one line per item: kind, title, and the **created identifier or URL**. A
report that says "tracked" without an identifier is not evidence that anything was
created — the caller cannot verify it and neither can the user.

State explicitly, in one line, anything that was listed instead of created and why.

### Before your session ends

Any ticket you filed and cannot close yourself still needs a way to close
without you. Its `resolved_when` must point at a real task or PR URL — not a
promise to check later — so the review automation can close it once that
target lands.

## Related Skills

- **wrap-up** (this plugin) — calls this skill at Path A step A2.5 so follow-ups
  are recorded before the handoff artifact is built.
- **`/agentops:triage`** — decides take, ask for more, or close for untriaged items.
- **`/goal`** (this plugin) — supplies the objective for the session-sized bucket
  carried in the next-session prompt rather than tracked here.
