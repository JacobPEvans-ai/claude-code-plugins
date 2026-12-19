#!/usr/bin/env bats

setup() {
  REPO_ROOT="$(cd "$BATS_TEST_DIRNAME/../.." && pwd)"
  PATH="$REPO_ROOT/jpe-ai-delegation/scripts:$PATH"
  export PATH
  unset AGENT_ROUTE_CODEX_QUOTA AGENT_ROUTE_SANDBOX_TOOLS
  unset LLM_ROUTER_URL LLM_ROUTER_TOKEN_FILE LITELLM_LOCAL_BASE_URL
  export AGENT_ROUTE_SANDBOX_AVAILABLE=no
  export AGENT_ROUTE_AGY_AVAILABLE=no
}

assert_route() {
  local expected=$1
  local codex_quota=$2
  local kind=$3
  shift 3
  run env AGENT_ROUTE_CODEX_QUOTA="$codex_quota" "$@" agent-route "$kind"
  [ "$status" -eq 0 ]
  [ "$output" = "$expected" ]
}

@test "quota-available Codex takes private and other work" {
  for kind in private other; do
    assert_route Codex available "$kind" AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS='qwen-code-qwencloud opencode-qwencloud opencode cursor-agent'
  done
}

@test "eligible public coding selects a sandbox before Codex" {
  local tools='qwen-code-qwencloud opencode-qwencloud opencode cursor-agent'
  assert_route 'Qwen Code Qwen Cloud' available code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS="$tools"
  assert_route 'Qwen Code Qwen Cloud' exhausted code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS="$tools"
}

@test "private work never selects a sandbox or public-only executor" {
  assert_route 'Qwen Code local' exhausted private AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS='qwen-code-qwencloud opencode-qwencloud opencode cursor-agent'
  run jq -e '.kinds.private.rungs | any(.gate == "sandbox")' "$REPO_ROOT/jpe-ai-delegation/skills/delegation-ladder/ladder.json"
  [ "$status" -eq 1 ]
}

@test "read-only and other work never selects a sandbox" {
  local tools='qwen-code-qwencloud opencode-qwencloud opencode cursor-agent'
  assert_route Codex available other AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS="$tools"
  assert_route 'Qwen Code local' exhausted other AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS="$tools"
  run jq -e '.kinds.other.rungs | any(.gate == "sandbox")' "$REPO_ROOT/jpe-ai-delegation/skills/delegation-ladder/ladder.json"
  [ "$status" -eq 1 ]
}

@test "the sandbox tool selector admits only the requested public executor" {
  assert_route 'OpenCode Qwen Cloud' exhausted code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=opencode-qwencloud
  assert_route 'OpenCode Go' exhausted code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=opencode
  assert_route Cursor exhausted code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=cursor-agent
}

@test "unavailable or unconfigured sandbox tools do not qualify" {
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=no AGENT_ROUTE_SANDBOX_TOOLS='qwen-code-qwencloud opencode-qwencloud opencode cursor-agent' agent-route code
  [ "$status" -eq 0 ]
  [ "$output" = 'Qwen Code local' ]
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS='' agent-route code
  [ "$status" -eq 0 ]
  [ "$output" = 'Qwen Code local' ]
}

@test "sandbox availability is detected natively when not overridden" {
  mkdir -p "$BATS_TEST_TMPDIR/bin"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$BATS_TEST_TMPDIR/bin/untrusted-job"
  chmod +x "$BATS_TEST_TMPDIR/bin/untrusted-job"
  run env -u AGENT_ROUTE_SANDBOX_AVAILABLE AGENT_ROUTE_CODEX_QUOTA=exhausted PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route code
  [ "$status" -eq 0 ]
  [ "$output" = 'Qwen Code Qwen Cloud' ]
}

@test "the command checks codex-quota before fallback eligibility" {
  mkdir -p "$BATS_TEST_TMPDIR/bin"
  cat > "$BATS_TEST_TMPDIR/bin/codex-quota" <<'STUB'
#!/usr/bin/env bash
exit "$CODEX_QUOTA_EXIT"
STUB
  chmod +x "$BATS_TEST_TMPDIR/bin/codex-quota"
  run env -u AGENT_ROUTE_SANDBOX_AVAILABLE -u AGENT_ROUTE_CODEX_QUOTA CODEX_QUOTA_EXIT=0 PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route private
  [ "$status" -eq 0 ]
  [ "$output" = Codex ]
  run env -u AGENT_ROUTE_CODEX_QUOTA CODEX_QUOTA_EXIT=1 AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=qwen-code-qwencloud PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route code
  [ "$status" -eq 0 ]
  [ "$output" = 'Qwen Code Qwen Cloud' ]
  run env -u AGENT_ROUTE_SANDBOX_AVAILABLE -u AGENT_ROUTE_CODEX_QUOTA CODEX_QUOTA_EXIT=127 PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route code
  [ "$status" -eq 1 ]
  [ "$output" = 'agent-route: Codex quota status unavailable' ]
}

@test "unknown kinds, flags and quota overrides are rejected" {
  run agent-route unknown
  [ "$status" -eq 2 ]
  [ "$output" = 'agent-route: unknown kind: unknown' ]
  run agent-route code --zcode available
  [ "$status" -eq 2 ]
  [ "$output" = 'agent-route: usage: agent-route <code|private|simple|other>' ]
  run env AGENT_ROUTE_CODEX_QUOTA=maybe agent-route code
  [ "$status" -eq 2 ]
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=no agent-route simple
  [ "$status" -eq 0 ]
  [ "$output" = 'Qwen Code local' ]
}

@test "Antigravity is below Codex and every available sandbox subscription" {
  for kind in private other; do
    assert_route Antigravity exhausted "$kind" AGENT_ROUTE_AGY_AVAILABLE=yes
  done
  assert_route Codex available private AGENT_ROUTE_AGY_AVAILABLE=yes
  assert_route Cursor exhausted code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=cursor-agent AGENT_ROUTE_AGY_AVAILABLE=yes
  assert_route Antigravity exhausted code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=none AGENT_ROUTE_AGY_AVAILABLE=yes
}

@test "--command prints the worker command after the route line" {
  run env AGENT_ROUTE_CODEX_QUOTA=available agent-route private --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Codex' ]
  [ "${lines[1]}" = "codex exec --json -s workspace-write -c 'model_reasoning_effort=\"xhigh\"' --skip-git-repo-check -m '<luna-model>' -o '<output-file>' -" ]

  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=qwen-code-qwencloud agent-route code --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Qwen Code Qwen Cloud' ]
  [ "${lines[1]}" = "untrusted-job start --tool qwen-code-qwencloud '<owner/repo>' '<prompt>'" ]

  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_SANDBOX_TOOLS=cursor-agent agent-route code --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Cursor' ]
  [ "${lines[1]}" = "untrusted-job start --tool cursor-agent '<owner/repo>' '<prompt>'" ]

  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_AGY_AVAILABLE=yes agent-route private --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Antigravity' ]
  [ "${lines[1]}" = "agy --model gemini-4-hydrogen-medium --effort medium --mode accept-edits --sandbox --output-format stream-json '--print=<prompt-file>'" ]

  run env AGENT_ROUTE_CODEX_QUOTA=exhausted agent-route private --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Qwen Code local' ]
  [ "${lines[1]}" = "untrusted-job start --tool qwen-code-local --profile trusted-local '<repo>' '<prompt>'" ]
}

@test "Antigravity availability is detected natively when not overridden" {
  mkdir -p "$BATS_TEST_TMPDIR/bin"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$BATS_TEST_TMPDIR/bin/agy"
  chmod +x "$BATS_TEST_TMPDIR/bin/agy"
  run env -u AGENT_ROUTE_AGY_AVAILABLE AGENT_ROUTE_CODEX_QUOTA=exhausted PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route private
  [ "$status" -eq 0 ]
  [ "$output" = 'Antigravity' ]
}
