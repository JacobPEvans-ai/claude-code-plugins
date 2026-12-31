#!/usr/bin/env python3
"""
Git Permission Guard - Blocks dangerous git/gh commands.

Exit 0 with JSON output for a deny; no output means no decision.
Most Bash commands are not git/gh - early exit is critical for performance.
"""

import itertools
import json
import os
import re
import shlex
import subprocess
import sys


# Patterns checked ONLY when command starts with 'git ' to avoid false
# positives from matching substrings in gh api body text or other commands
DENY_GIT_ONLY = [
    (r"commit\s+.*(?<![\w-])(-\w*n\w*|--no-verify)\b", "bypasses pre-commit hooks"),
    (r"^(commit|tag)\s+.*(?<![\w-])--no-gpg-sign\b", "disables commit/tag signing (required_signatures rejects unsigned)"),
    (r"merge\s+.*--no-verify", "bypasses merge hooks"),
    (r"cherry-pick\s+.*--no-verify", "bypasses commit hooks"),
    (r"rebase\s+.*--no-verify", "bypasses commit hooks"),
    # Only block forms that repoint hooks; allow a read without a value,
    # `--get`, `--list`, and `--unset`. Unsetting restores .git/hooks, which re-ENABLES hooks, and
    # is the documented remediation for a stale value left behind by a repo
    # move (a set core.hooksPath also makes `pre-commit install` refuse).
    # `\S` also refuses an empty value: the command text still holds its quotes (`''` or `""`).
    (r"^config\s+(?!.*--(?:get|list|unset))(?:\S+\s+)*\bcore\.hooksPath\s+\S", "changes hook directory"),
    # Only block explicit value-disabling forms; allow `--get`, `--unset`, and `commit.gpgsign true`.
    (r"^config\s+(?!.*--(?:get|list|unset))(?:\S+\s+)*\b(?:commit|tag)\.gpgsign\s+(?:false|0|off|no)\b", "disables commit/tag signing"),
    (r"^config\s+--unset\s+(?:commit|tag)\.gpgsign\b", "unsetting reverts signing to default-off"),
    # A leading "+" on a refspec forces that ref; `-uf` holds the short flag; git accepts `--forc`.
    (r"^push\b.*\s'?(?:--forc|-\w*f|\+)", "force-pushes overwrite remote history"),
    # Matches `--hard` and the shorter spellings git accepts.
    (r"^reset\b.*\s--h(?:a(?:rd?)?)?\b", "throws away uncommitted work"),
    # Bulk-ref pushes publish every local ref, including local-only bookkeeping
    # refs (agent session bookkeeping branches, scratch branches).
    # git accepts unambiguous long-option prefixes, so match by minimal unique
    # prefix rather than the full spelling:
    #   --all / --branches (synonyms) -> unique at --al and --b
    #   --mirror (pushes refs/*, a strict superset) -> unique at --m
    # No other `git push` option starts with al/b/m, and overmatching a
    # nonexistent flag is harmless (git rejects it anyway).
    # ^push anchor is load-bearing: `git stash push --all` must stay allowed.
    (r"^push\b.*(?<![\w-])--(?:al|b|m)[a-z-]*\b",
     "pushes all local refs at once, publishing local-only refs that were never meant for the remote"),
    (r"^push\b.*(?<![\w-])\+?refs/\S*\*",
     "uses a wildcard refspec, publishing every matching local ref"),
    (r"^config\s+.*\balias\.\S+.*\bpush\b.*(?<![\w-])(--(?:al|b|m)[a-z-]*|\+?refs/\S*\*)",
     "defines an alias that bulk-pushes local refs"),
]

# A reason with no entry keeps the generic line, so a new rule can never crash the guard open.
FIX_FALLBACK = "Fix the underlying issue instead."

DENY_ALWAYS_GUIDANCE = {
    "removes pre-commit hooks": "Keep hooks active with `pre-commit install`.",
    "deletes git hooks": "Keep `.git/hooks` intact and restore managed hooks with `pre-commit install`.",
    "disables git hooks": "Keep the hook executable; restore managed hooks with `pre-commit install`.",
}

DENY_GIT_GUIDANCE = {
    "bypasses pre-commit hooks": "Fix the hook, then retry `git commit` with hooks enabled.",
    "disables commit/tag signing (required_signatures rejects unsigned)": "Sign with `git commit -S` or `git tag -s`.",
    "bypasses merge hooks": "Fix the hook, then retry `git merge` with hooks enabled.",
    "bypasses commit hooks": "Fix the hook, then retry `git cherry-pick` or `git rebase` without `--no-verify`.",
    "changes hook directory": "Restore the repository hook path with `git config --unset core.hooksPath`.",
    "disables commit/tag signing": "Enable signing with `git config commit.gpgsign true` or `git config tag.gpgsign true`.",
    "unsetting reverts signing to default-off": "Enable signing with `git config commit.gpgsign true` or `git config tag.gpgsign true`.",
    "force-pushes overwrite remote history": "Use a regular `git push` for fast-forward updates, or `git revert <commit>` to undo published changes.",
    "throws away uncommitted work": "Use `git reset --keep <ref>`: it moves the branch the same way, but stops when uncommitted work would be lost.",
    "pushes all local refs at once, publishing local-only refs that were never meant for the remote": "Push only the intended branch with `git push origin <branch>`.",
    "uses a wildcard refspec, publishing every matching local ref": "Push only the intended branch with `git push origin <branch>`.",
    "defines an alias that bulk-pushes local refs": "Define the alias to push only the intended branch, such as `git push origin <branch>`.",
}

COMMENT_GUIDANCE = (
    "For code review feedback, you MUST use review threads (line-specific, resolvable comments) instead:\n"
    "  - github-workflows/skills/resolve-pr-threads/graphql-queries.md\n"
    "  - github-workflows/skills/resolve-pr-threads/rest-api-patterns.md\n"
    "An answer to a review body or a request to a bot has no thread. Post it with "
    "`gh api repos/<owner>/<repo>/issues/<number>/comments -f body=...`."
)

DENY_GH = [
    ("pr comment", f"gh pr comment creates top-level issue comments that cannot be resolved or tracked. {COMMENT_GUIDANCE}"),
]

# Regex patterns checked ONLY for gh commands - catches flag-based bypasses
# that token-prefix matching in DENY_GH cannot detect.
# Each pattern is (regex, reason_why_denied, context_specific_guidance).
# Git subcommands blocked when on the main branch — closes the full
# commit chain (stage → commit → push) that bypassed main-branch-guard
BLOCKED_ON_MAIN = {"add", "commit", "push"}

DENY_GH_REGEX = [
    (r"api\b(?=.*(?:-X\s*|--method[\s=])(?:PUT|PATCH|DELETE))(?=.*\b(?:rulesets|branches/[^/]+/protection)\b)",
     "modifies repository branch protection or rulesets directly",
     "Manage branch protections through the GitHub web interface instead."),
    # REST equivalent of the DENY_GH "pr comment" block: POSTing to an issue's
    # /comments collection creates the same unresolvable top-level comment.
    # Requires the POST method (a GET listing comments stays allowed) and the
    # issues/{n}/comments shape specifically, so pulls/{n}/comments and
    # pulls/comments/{id} (the sanctioned review-thread endpoints) are unaffected.
    (r"api\b(?=.*(?:-X\s*|--method[\s=])POST\b)(?=.*\brepos/[^\s/]+/[^\s/]+/issues/\d+/comments\b)",
     "creates a top-level issue/PR comment that cannot be resolved or tracked",
     COMMENT_GUIDANCE),
]

# Shell operators that end a command. shlex joins neighbours into one token, such as "&&\n" or "\n\n".
# Backtick is included because `cmd` substitution runs cmd as its own command.
_SEPARATOR = re.compile(r"[();|&`\n]+|[<>]\(|[{}]")

# shlex's default punctuation set is "();<>|&": backtick and newline also end a word.
_PUNCTUATION = "();<>|&`\n"

# Group 1 is text the shell drops: a comment, and the backslash that joins a line with the next one.
# Quoted text matches first, so a "#" inside it stays.
_DROPPED = re.compile(r"""'[^']*'|"(?:\\.|[^"\\])*"|(\\\n|(?<![^\s;|&()])#[^\n]*)|\\.""", re.DOTALL)

# Programs to inspect, by name or by path. A shell runs the argument of `-c` and a here-document.
_SHELL = r"(?:\S*/bin/)?(?:bash|sh|zsh|dash|ksh)"
_PROGRAM = re.compile(_SHELL + r"|(?:\S*/bin/)?(?:git|gh|rm|chmod|pre-commit)")
_SHELL_HEREDOC = re.compile(rf"(?:^|[\s;|&(]){_SHELL}(?:\s+-\w+)*\s*<<")

# Global git options that take the next word as their value.
_GIT_VALUE_OPTIONS = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--attr-source"}


def _split_segments(command: str, depth: int = 0) -> list:
    """Return the word list of each command that a shell line runs, and ["("] and [")"] around a subshell.

    Quoted content survives as a single word, so a commit message mentioning a
    blocked command stays inert. On malformed shell input shlex raises
    ValueError; words then end at spaces and operators, quoted or not.
    """
    try:
        lexer = shlex.shlex(
            _DROPPED.sub(lambda m: "" if m.group(1) else m.group(), command),
            posix=True, punctuation_chars=_PUNCTUATION,
        )
        lexer.whitespace_split = True
        lexer.whitespace = " \t\r"
        lexer.commenters = ""
        tokens = list(lexer)
    except ValueError:
        tokens = re.findall(r"[();|&`\n]+|[^\s();|&`]+", command)

    segments, current, backtick = [], [], itertools.cycle("()")
    for tok in tokens:
        if _SEPARATOR.fullmatch(tok):
            segments.append(current)
            # "(" and ")" are segments too: they limit a `cd`. Backticks open and close in turn.
            segments.extend([next(backtick) if char == "`" else char] for char in tok if char in "()`")
            current = []
        else:
            current.append(tok)
    segments.append(current)

    out = []
    for seg in segments:
        for word in seg:
            # A quoted `$(...)` runs its text, which holds the ")".
            if "$(" in word and depth < 3:
                out += [["("], *_split_segments(_strip_heredoc_bodies(word.split("$(", 1)[1]), depth + 1)]
        seg = _strip_env_prefix(seg)
        if not seg:
            continue
        out.append(seg)
        # Another command can start the program, such as `env`, `then`, `xargs` or `timeout 60`.
        start = next((i for i, word in enumerate(seg) if _PROGRAM.fullmatch(word)), None)
        if start is None:
            continue
        name, args = os.path.basename(seg[start]), seg[start + 1:]
        if not re.fullmatch(_SHELL, name):
            if name != seg[0]:
                out.append([name, *args])
        elif depth < 3:
            script = next((arg for flag, arg in zip(args, args[1:]) if re.fullmatch(r"-\w*c", flag)), "")
            out += [["("], *_split_segments(script, depth + 1), [")"]]
    return out


def _strip_env_prefix(tokens: list) -> list:
    """Drop leading VAR=value assignments so `FOO=1 git push` is still seen as git."""
    i = 0
    while i < len(tokens) and re.match(r"^[A-Za-z_][A-Za-z0-9_]*=", tokens[i]):
        i += 1
    return tokens[i:]


def _heredoc_delimiter(line: str):
    quote = None
    index = 0
    while index < len(line):
        character = line[index]
        if quote:
            if quote == '"' and character == "\\":
                index += 2
                continue
            if character == quote:
                quote = None
            index += 1
            continue
        if character in "'\"":
            quote = character
            index += 1
            continue
        if character != "<" or index + 1 >= len(line) or line[index + 1] != "<":
            index += 1
            continue

        index += 2
        strip_tabs = index < len(line) and line[index] == "-"
        if strip_tabs:
            index += 1
        while index < len(line) and line[index].isspace():
            index += 1
        if index >= len(line):
            return None
        if line[index] in "'\"":
            delimiter_quote = line[index]
            end = line.find(delimiter_quote, index + 1)
            if end == -1:
                return None
            return line[index + 1:end], strip_tabs
        match = re.match(r"[A-Za-z_][A-Za-z0-9_]*", line[index:])
        if match:
            return match.group(0), strip_tabs
        return None
    return None


def _strip_heredoc_bodies(command: str) -> str:
    kept_lines = []
    delimiter = None
    strip_tabs = False
    for line in command.splitlines(keepends=True):
        if delimiter is not None:
            candidate = line.rstrip("\r\n")
            if strip_tabs:
                candidate = candidate.lstrip("\t")
            if candidate == delimiter:
                delimiter = None
            continue

        kept_lines.append(line)
        marker = _heredoc_delimiter(line)
        if marker and not _SHELL_HEREDOC.search(line):
            delimiter, strip_tabs = marker
    return "".join(kept_lines)


def _deny_always_reason(words: list):
    executable = os.path.basename(words[0])
    arguments = words[1:]
    touches_git_hooks = any(".git/hooks" in arg for arg in arguments)

    if executable == "pre-commit" and arguments[:1] == ["uninstall"]:
        return "removes pre-commit hooks"
    if executable == "rm" and touches_git_hooks:
        return "deletes git hooks"
    if executable == "chmod" and "-x" in arguments and touches_git_hooks:
        return "disables git hooks"
    return None


def _is_inside_work_tree(target_dir: str = "") -> bool:
    """Return True only if target_dir (or process cwd) is inside a git work tree.

    git rev-parse --is-inside-work-tree exits 0 but prints "false" inside a
    bare repo, so exit code alone is insufficient — stdout must equal "true".
    """
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--is-inside-work-tree"],
            cwd=target_dir or None,
            capture_output=True, text=True, timeout=2,
        )
        return result.returncode == 0 and result.stdout.strip() == "true"
    except (subprocess.SubprocessError, OSError):
        return False


def _resolve_effective_dir(target_dir: str, hook_cwd: str) -> str:
    """Resolve the effective git working directory for branch checks.

    - Absolute target_dir → use it directly.
    - Relative target_dir + hook_cwd → join them.
    - No target_dir → use hook_cwd (empty string means subprocess uses process cwd).
    """
    if not target_dir:
        return hook_cwd
    target_dir = os.path.expanduser(target_dir)
    if os.path.isabs(target_dir):
        return target_dir
    if hook_cwd:
        return os.path.join(hook_cwd, target_dir)
    return target_dir


def _is_on_main_branch(target_dir: str = "") -> bool:
    """Check if target_dir (or process cwd when empty) is on the main branch.

    Semantic check: work-tree guard first (bare repos and non-git dirs return
    False immediately), then branch-name lookup. Layout-agnostic — no
    directory-name convention assumed.

    GIT_GUARD_BRANCH_OVERRIDE: when set, returns (value == "main") without
    touching git. Intended for CI/test use only.
    """
    override = os.environ.get("GIT_GUARD_BRANCH_OVERRIDE")
    if override is not None:
        return override == "main"
    if not _is_inside_work_tree(target_dir):
        return False
    try:
        result = subprocess.run(
            ["git", "branch", "--show-current"],
            cwd=target_dir or None,
            capture_output=True, text=True, timeout=2,
        )
        return result.returncode == 0 and result.stdout.strip() == "main"
    except (subprocess.SubprocessError, OSError):
        return False


def deny(reason: str) -> None:
    """Output deny decision and exit."""
    print(json.dumps({
        "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": f"BLOCKED: {reason}",
        }
    }))
    sys.exit(0)


# NOTE: this hook emits only "deny". An "ask" blocks on a human, which hangs any
# unattended run. An "allow" would skip the permission check for the whole command,
# and its reason goes to the debug log only.


def _strip_flag_values(command: str) -> str:
    """Remove -f/--field and similar flag values to avoid false positives in regex matching.

    This prevents legitimate API calls like:
      gh api ... -f body="See the rulesets docs"
    from being incorrectly denied because the body contains "rulesets".
    """
    # Remove -f / --field quoted values
    command = re.sub(r"(-f|--field)\s+'[^']*'", "", command)
    command = re.sub(r'(-f|--field)\s+"[^"]*"', "", command)
    # Remove -F / --raw-field quoted values
    command = re.sub(r"(-F|--raw-field)\s+'[^']*'", "", command)
    command = re.sub(r'(-F|--raw-field)\s+"[^"]*"', "", command)
    # Remove --input file references
    command = re.sub(r"--input\s+\S+", "", command)
    return command


def check_graphql_comment(command: str) -> None:
    """Deny the GraphQL form of a top-level comment.

    addComment is the GraphQL equivalent of the REST issues/{n}/comments POST
    and the DENY_GH "pr comment" entry: it creates the same unresolvable
    top-level comment, on any subject (issue, PR, commit, gist).
    """
    if re.search(r"\baddComment\s*\(\s*input\s*:", command):
        deny(
            "This command creates a top-level issue/PR comment via the GraphQL API that cannot be "
            f"resolved or tracked. {COMMENT_GUIDANCE}"
        )


def main():
    # Parse input
    try:
        data = json.load(sys.stdin)
    except json.JSONDecodeError:
        sys.exit(0)

    # Only process Bash tool
    if data.get("tool_name") != "Bash":
        sys.exit(0)

    hook_cwd = data.get("cwd", "")
    raw_command = data.get("tool_input", {}).get("command", "").strip()
    if not raw_command:
        sys.exit(0)

    segments = _split_segments(_strip_heredoc_bodies(raw_command))
    for segment in segments:
        reason = _deny_always_reason(segment)
        if reason:
            deny(f"This command {reason}. {DENY_ALWAYS_GUIDANCE.get(reason, FIX_FALLBACK)}")

    # Every git/gh rule below is evaluated per command segment, so a git command
    # chained after another (`cd /repo && git push --all`) is still inspected.
    # Any check that fires exits the process, so the first hit wins.
    previous, outer = hook_cwd, []
    for segment in segments:
        if segment == ["("]:
            outer.append(hook_cwd)
        elif segment == [")"] and outer:
            hook_cwd = outer.pop()
        elif segment[0] == "cd":
            target = next((word for word in segment[1:] if not word.startswith("-")), "")
            folder = previous if "-" in segment else _resolve_effective_dir(target, hook_cwd)
            # A folder that is not known here, such as "$dir" or a new worktree, changes nothing.
            if os.path.isdir(folder):
                previous, hook_cwd = hook_cwd, folder
        _check_segment(segment, raw_command, hook_cwd)

    # Allow by default (exit 0, no output)
    sys.exit(0)


def _check_segment(words: list, raw_command: str, hook_cwd: str) -> None:
    """Run the git/gh rules against one command segment.

    `words` is the segment; `raw_command` is the untouched original, used for
    the check that also reads heredoc bodies.
    """
    # EARLY EXIT: Most commands are not git/gh
    is_git = words[0] == "git"
    is_gh = words[0] == "gh"
    if not is_git and not is_gh:
        return

    target_dir = ""
    git_config_opts = []
    sub_tokens = words[1:]
    if is_git:
        # Strip git global options to find the actual subcommand
        while sub_tokens and sub_tokens[0].startswith("-"):
            option = sub_tokens.pop(0)
            if option in _GIT_VALUE_OPTIONS and sub_tokens:
                value = sub_tokens.pop(0)
                if option == "-C":
                    target_dir = value
                elif option == "-c":
                    git_config_opts.append(value)
        verb = sub_tokens[0] if sub_tokens else ""
        if verb == "clone":
            # `git clone -c key=value` writes the setting into the new repository.
            git_config_opts += [value for flag, value in zip(sub_tokens, sub_tokens[1:]) if flag == "-c"]
        elif verb in ("commit", "merge", "tag"):
            # A word with a space or a line break in it is the message or another value, never a flag.
            sub_tokens = [word for word in sub_tokens if not re.search(r"\s", word)]
    subcommand = " ".join(shlex.quote(word) for word in sub_tokens)

    # Check git-specific DENY patterns against extracted subcommand (after early
    # exit to avoid false positives from matching substrings in non-git commands)
    if is_git:
        for pattern, reason in DENY_GIT_ONLY:
            if re.search(pattern, subcommand, re.IGNORECASE):
                deny(f"This command {reason}. {DENY_GIT_GUIDANCE.get(reason, FIX_FALLBACK)}")
        # Check git -c config options for hook/signing bypass attempts.
        # Anchor to the key portion to avoid false positives where the value
        # contains the key name as a substring.
        for opt in git_config_opts:
            if re.match(r"core\.hooksPath\s*(?:=|$)", opt, re.IGNORECASE):
                deny("This command bypasses configured hooks. Restore the repository hook path with `git config --unset core.hooksPath`.")
            # Only deny explicit false values; allow `=true` and missing-value (which means true).
            if re.match(r"^(?:commit|tag)\.gpgsign\s*=\s*(?:false|0|off|no)\b", opt, re.IGNORECASE):
                deny("This command disables commit/tag signing. Enable signing with `git config commit.gpgsign true` or `git config tag.gpgsign true`.")
        if sub_tokens and sub_tokens[0] in BLOCKED_ON_MAIN and _is_on_main_branch(_resolve_effective_dir(target_dir, hook_cwd)):
            deny(
                f"'git {sub_tokens[0]}' is not allowed on the main branch. "
                "Create the branch with `git town hack <name>`, or `git worktree add <path> -b <branch> origin/<default-branch>`."
            )

    # Check DENY_GH patterns (token prefix match on gh subcommand)
    if is_gh:
        # `-R owner/repo` may stand before or between the words that name the command.
        named = re.sub(r"(?:^| )(?:-R|--repo)[ =]?\S+", "", subcommand).split()
        for pattern, reason in DENY_GH:
            tokens = pattern.split()
            if tokens and named[:len(tokens)] == tokens:
                deny(reason)

    # Check gh-specific regex DENY patterns (flag-based bypasses)
    # Strip quoted flag values first to avoid false positives from command arguments
    if is_gh:
        # Exempt gh api graphql from the api pattern to avoid blocking legitimate queries
        is_gh_api_graphql = sub_tokens[:2] == ["api", "graphql"]
        subcommand_for_regex = _strip_flag_values(subcommand) if not is_gh_api_graphql else ""

        for pattern, reason, guidance in DENY_GH_REGEX:
            if re.search(pattern, subcommand_for_regex, re.IGNORECASE):
                deny(f"This command {reason}. {guidance}")

    # Uses the raw command, so a query passed in a heredoc body is checked too.
    if is_gh and sub_tokens[:2] == ["api", "graphql"]:
        check_graphql_comment(raw_command)

    # No rule fired for this segment; main() continues with the next one.


if __name__ == "__main__":
    main()
