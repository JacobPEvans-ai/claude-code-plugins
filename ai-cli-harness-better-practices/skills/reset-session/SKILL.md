---
name: reset-session
description: >-
  Write a handoff, clear this session and continue from the handoff with the
  same model, effort and permission mode. Use only when the user asks for it.
metadata:
  argument-hint: "[what the next session is for]"
---

# Reset session

A compaction carries over its summary and up to 25,000 tokens of loaded skills. `/clear` carries over nothing, and the
process keeps its model, effort, permission mode, start options, timers and background jobs.

## 1. Write the handoff

Write `~/.claude/handoffs/<session name>-<YYYY-MM-DD-HHMM>.md`. The next session knows only this file:

- the goal, the state now, and the next steps in order; an argument to this skill says what comes first
- the user's standing orders, limits and denied actions, word for word
- decisions with their reason, and what was tried and failed
- running timers and background jobs: id, purpose, output file
- questions the user has not answered
- the few skills to load, by name

Give paths and URLs instead of copies. Never write a secret. Then read the file once as the next session would, and add
what is missing.

## 2. Restart

In Herdr (`HERDR_PANE_ID` is set), run this with the absolute path of the handoff and end the turn at once. It waits for
the end of the turn, clears the session and sends the first prompt:

```bash
nohup sh -c 'herdr agent wait "$1" --until idle --until done && herdr agent prompt "$1" /clear && sleep 3 &&
  herdr agent prompt "$1" "Read $2 and continue with its next step."' reset "$HERDR_PANE_ID" "<handoff>" >/dev/null 2>&1 &
```

Without Herdr, print the two lines for the user to send: `/clear`, then `Read <handoff> and continue with its next step.`

The old conversation stays available in `/resume`.
