---
name: wrap-up
description: "End a session: check what is really done, file follow-ups, clean up when nothing is open, hand the rest over. Use when the user stops or the work is finished."
---

# Wrap up

1. **Check what is done.** Read the plan, the task list and the branches again; they change during a session. Check each
   "done" with `/agentops:research` against the files, the test run, the pull request or the live system. Without proof
   it is open. Where the default branch is `develop`, run `git fetch origin`; commits that
   `git log origin/main..origin/develop` then lists are open work for `promote-release`. An unknown default branch or a
   failed fetch counts as open.
2. **File follow-ups** that outlive the session with `track-followups`, before the handover, so that it can name their ids.
3. **Everything asked for is done** (an idea for later is a follow-up, not open work): in a repository run `refresh-repo`,
   then `prune-branches`. After a real failure, run `/agentops:postmortem`. Write the follow-ups into a handover the way
   step 4 writes one.
4. **Something asked for is open:** clean nothing up; the next session needs the worktrees. Follow the `handoff` skill, in
   `~/.agents/skills/handoff/SKILL.md` if it is not listed; if it is not installed, write the document yourself and
   redact secrets and personal data. Save it beside the plan file, or beside the repository folder when there is no plan file,
   not in the temporary folder. Put every open plan item
   and task into exactly one independent piece of work, each with its absolute folder, what it waits for, full URLs, and a
   `/goal` line from the `goal` skill.
5. **Report** in a few lines: done or open, the ids filed, the path of the handover, and each step skipped with its reason.
