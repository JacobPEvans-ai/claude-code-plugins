#!/usr/bin/env bats

setup() {
  REPO_ROOT="$(cd "$BATS_TEST_DIRNAME/../.." && pwd)"
  SKILL="$REPO_ROOT/jpe-ai-delegation/skills/delegation-ladder/SKILL.md"
  LADDER="$REPO_ROOT/jpe-ai-delegation/skills/delegation-ladder/ladder.json"
}

@test "ladder kinds match the delegation-ladder table" {
  # The skill lists each kind and leaves the order of executors to the hook; the next test pins the order in the data.
  markdown_kinds="$(awk -F '|' '/^\| `[^`]+` \|/ { kind=$2; gsub(/[ `]/, "", kind); print kind }' "$SKILL" | sort)"
  data_kinds="$(jq -r '.kinds | keys[]' "$LADDER" | sort)"
  [ -n "$markdown_kinds" ]
  [ "$markdown_kinds" = "$data_kinds" ]
}

@test "ladder contains the exact binding order, eligibility gates and no prohibited models" {
  [ "$(jq -r '.kinds | keys | sort | join("|")' "$LADDER")" = 'code|other|private|simple' ]
  [ "$(jq -r '.kinds.code.rungs | map(.name) | join("|")' "$LADDER")" = 'Qwen Code Qwen Cloud|OpenCode Qwen Cloud|ZCode|OpenCode Go|Codex|Cursor|Antigravity|Qwen Code local' ]
  [ "$(jq -r '.kinds.code.rungs | map(.gate) | join("|")' "$LADDER")" = 'sandbox|sandbox|sandbox|sandbox|codex|sandbox|agy|local' ]
  [ "$(jq -r '.kinds.private.rungs | map(.name) | join("|")' "$LADDER")" = 'Codex|Antigravity|Qwen Code local' ]
  [ "$(jq -r '.kinds.private.rungs | map(.gate) | join("|")' "$LADDER")" = 'codex|agy|local' ]
  [ "$(jq -r '.kinds.simple.rungs | map(.name) | join("|")' "$LADDER")" = 'Qwen Code local|OpenCode local|Codex|Antigravity|Qwen Code Qwen Cloud' ]
  [ "$(jq -r '.kinds.simple.rungs | map(.gate) | join("|")' "$LADDER")" = 'local|local|codex|agy|sandbox' ]
  [ "$(jq -r '.kinds.other.rungs | map(.name) | join("|")' "$LADDER")" = 'Codex|Antigravity|Qwen Code local' ]
  [ "$(jq -r '.kinds.other.rungs | map(.gate) | join("|")' "$LADDER")" = 'codex|agy|local' ]
  run grep -iE 'sonnet|opus|fable|litellm|small|terra' "$LADDER"
  [ "$status" -eq 1 ]
}

@test "sandbox skill documents current Qwen Cloud and trusted-local lanes" {
  run grep -F 'UNTRUSTED_OK=public untrusted-job start --tool qwen-code-qwencloud --model qwencloud-fast' "$REPO_ROOT/ai-delegation/skills/sandbox-subagent/SKILL.md"
  [ "$status" -eq 0 ]
  run grep -F 'untrusted-job start --profile trusted-local --tool qwen-code-local' "$REPO_ROOT/ai-delegation/skills/sandbox-subagent/SKILL.md"
  [ "$status" -eq 0 ]
}

@test "skill points at the routing statement and keeps only procedure" {
  for rule in 'codex-quota' "AGENTS.md, 'Delegation routing'" 'not restate it' 'Codex qualifies only with a usable quota reading below 100% used' '[class: bulk-complex]' 'obvious, definitely non-sensitive' 'public repos' 'Leak-scan' 'Never auto-merge' 'second-opinion reviewer' 'does not read quota'; do
    run grep -F "$rule" "$SKILL"
    [ "$status" -eq 0 ]
  done
  run grep -E 'first rung that qualifies|equal first choices|Qwen first|spend every' "$SKILL"
  [ "$status" -eq 1 ]
}

@test "skill and reference no longer describe bypasses or retired routes" {
  run grep -iE 'Luna only|Never Terra above|ai-untrusted-ok|classified-safe|payload classification|Terra `(medium|high)`|Explicit model choices.*pass through|isolated spawns go to Haiku|text-only router lanes|runs Codex and Haiku only' "$SKILL" "$REPO_ROOT/jpe-ai-delegation/skills/delegation-ladder/references/estate-routing.md"
  [ "$status" -eq 1 ]
}
