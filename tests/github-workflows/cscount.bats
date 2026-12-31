#!/usr/bin/env bats

setup() {
  local skill="$BATS_TEST_DIRNAME/../../github-workflows/skills/gh-cli-patterns/SKILL.md"
  sed -n '/^cscount()/,/^}/p' "$skill" > "$BATS_TEST_TMPDIR/count.bash"
  source "$BATS_TEST_TMPDIR/count.bash"
}

# Both refs have 101 open alerts. Only the second page can differ.
gh() {
  local ref last=101
  case "$*" in
    "api repos/o/r/code-scanning/analyses?ref=refs/pull/7/merge&per_page=100 --paginate")
      case "$answer" in
        missing) echo '[]' ;;
        denied) echo 'Resource not accessible by integration (HTTP 403)' >&2; return 1 ;;
        off) echo 'Code Security must be enabled (HTTP 403)' >&2; return 1 ;;
        none) echo 'no analysis found (HTTP 404)' >&2; return 1 ;;
        unknown) echo 'Not Found (HTTP 404)' >&2; return 1 ;;
        mixed) jq -cn '[("", "failed") | {ref:"refs/pull/7/merge",commit_sha:"head",error:.}]' ;;
        *) echo '[{"ref":"refs/pull/7/merge","commit_sha":"head","error":""}]' ;;
      esac
      return ;;
    "api repos/o/r/code-scanning/alerts?state=open&per_page=100 -X GET -f ref=refs/pull/7/merge --paginate --slurp")
      ref=refs/pull/7/merge
      if [[ $answer == partial ]]; then echo '[[]]'; return 1; fi
      if [[ $answer == new ]]; then last=102; fi ;;
    "api repos/o/r/code-scanning/alerts?state=open&per_page=100 -X GET -f ref=refs/heads/release/v1 --paginate --slurp")
      ref=refs/heads/release/v1
      if [[ $answer == unreadable ]]; then echo '[[{}]]'; return; fi ;;
    *) echo "Unexpected gh call: $*" >&2; return 1 ;;
  esac
  jq -cn --arg ref "$ref" --argjson last "$last" '
    def alert: {number: ., state: "open", most_recent_instance: {ref: $ref}};
    [[range(1;101) | alert], [$last | alert]]'
}

@test "shared alerts pass and a new number on page two blocks even with equal totals" {
  for answer in old new; do
    run cscount o/r 7 head release/v1
    [ "$status" -eq 0 ]
    if [[ $answer == old ]]; then [ "$output" = 0 ]; else [ "$output" = 1 ]; fi
  done
}

@test "missing, stale or unreadable evidence blocks with a diagnostic" {
  for answer in missing stale mixed denied unknown partial unreadable; do
    sha="head"
    if [[ $answer == stale ]]; then sha="reviewed"; fi
    run cscount o/r 7 "$sha" release/v1
    [ "$status" -ne 0 ]
    case "$answer" in
      missing|stale|mixed) [[ $output == *"analysis not there yet"* ]] ;;
      denied) [[ $output == *"Resource not accessible"* ]] ;;
      unknown|partial) [[ $output == *"ALERT COUNT UNKNOWN"* ]] ;;
      unreadable) [[ $output == *"unreadable alert"* ]] ;;
    esac
  done
}

@test "explicit scanning-off and no-analysis messages still count as zero" {
  for answer in off none; do
    run cscount o/r 7 head release/v1
    [ "$status" -eq 0 ]
    [ "$output" = 0 ]
  done
}
