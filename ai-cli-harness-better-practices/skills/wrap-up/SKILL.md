---
name: wrap-up
description: "End a session: check what is really done, file follow-ups, clean up when nothing is open, hand the rest over. Use when the user stops or the work is finished."
---

# Wrap up

1. **Check what is done.** Read the plan, the task list and the branches again; they change during a session. Check each
   "done" against the files, the test run or the pull request. Without proof it is open. Where the default branch is
   `develop`, commits in `git log origin/main..origin/develop` after a fetch are open work for `promote-release`. An
   unknown default branch counts as open.
2. **File follow-ups** that outlive the session with `track-followups`, before the handover, so that it can name their ids.
3. **Everything asked for is done** (an idea for later is a follow-up, not open work): in a repository run `refresh-repo`,
   then `prune-branches`. After a real failure, run `/agentops:postmortem`. Then hand the follow-ups over as in step 4.
4. **Something asked for is open:** clean nothing up; the next session needs the worktrees. Follow the `handoff` skill, in
   `~/.agents/skills/handoff/SKILL.md` if it is not listed, and save the document beside the plan file. Add for each
   independent piece of work its absolute folder, what it waits for, full URLs, and a `/goal` line from the `goal` skill.
5. **Report** in a few lines: done or open, the ids filed, the path of the handover, and each step skipped with its reason.
