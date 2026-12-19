import type { EngineInterface, Register } from 'claude-code'
import { AGY, CLASSIFIER, CLASSIFIER_ALIAS, CODEX, QUOTA_EXHAUSTED_PERCENT, CODEX_SHIP_PROMPT, DEFAULT_ZCODE_SLOT_CAP, JUDGE, JUDGE_ALIAS, JUDGE_OUTPUT_TOKENS, LOCAL_OUTPUT_TOKENS, QUOTA_SELECTOR, ZCODE_SLOT_LEASE_MS, FOREGROUND_ROUTE_LIMIT_MS, ROUTED_CHILD_TIMEOUT_MS, CHILD_START_MS, CHILD_STALL_MS, EXECUTOR_TABLE, agyAnswer, agyArgv, attemptCooldownEnd, attemptEnd, attemptHistory, budgetsFromMetrics, codexArgv, codingTask, credentialBrief, jobNeeds, eligibleRows, endAnchor, estimateTokens, explicitLabel, forbiddenModel, hasChatTemplateLeak, isAdvisory, isGenericType, isShellCAsk, jobCooldownEnd, jobHistory, jobState, newRowQueue, recentAttemptFailures, recentFailures, localTask, simpleTask, mandatoryLabel, newestModel, mergeExecutorRows, metricsResult, parseCodexQuota, parseRetiredAgents, parseSlotRecord, parseVerdict, pickLabel, pickLocal, quotaFromMetrics, rankRows, repositoryFromOrigin, retiredAgent, reviewOnly, safePayload, scoreWindows, slotIsStale, slotSummary, taggedText, usageFromChatResponse, KIND_CLASSIFIER, parseKind, subagentRunsDeniedCommand, launchEvent, launchOutcome } from './lib/policy'
import { CODEX_SHIP_ENV_SCRUB, promptPaths, repositoryTag } from './lib/policy'
import type { AgyRoute, AttemptEnd, CodexQuotaRead, Executor, ExecutorRow, JobOutcome, JobRecord, JobState, Label, Need, QuotaReason, QuotaRow, Route, Sandbox, Score, SkipReason, SlotRecord, Kind, TokenUsage, Verdict } from './lib/policy'
import { customAgentSandbox, parseAgentDefinition } from './lib/agent-definition'
import type { AgentDefinition } from './lib/agent-definition'

type Engine = EngineInterface
type AgentCall = { description?: string; prompt: string; subagent_type?: string; model?: string; effort?: string; name?: string; isolation?: string; run_in_background?: boolean; backgroundJob?: string }
// One child CLI attempt: its answer text on success, with the usage it reported, or one bounded line on why it failed.
type ChildAttempt = { text?: string; reason?: string; notInstalled?: true }
// One executor attempt: the routed result on success, or the reason its rung fell through.
type Attempt = { result?: unknown; reason?: string }
// A fall-through reason is one bounded line; only an uncommitted-files suffix may exceed that bound.
const REASON_MAX_CHARS = 160
const UNCOMMITTED_MAX_CHARS = 600
const TEXT_EXECUTOR_TIMEOUT_MS = 120_000
const KIND_TIMEOUT_MS = 20_000
const KIND_OUTPUT_TOKENS = 16
// One-word and one-object utility asks: a model that reasons first spends the output limit before it answers.
const NO_THINKING = { chat_template_kwargs: { enable_thinking: false } }
const JUDGE_TIMEOUT_MS = 60_000
const CODEX_QUOTA_TIMEOUT_MS = 15_000
// A decisive native read serves for four hours; an unknown one is retried after ten minutes.
const CODEX_QUOTA_TTL_MS = 14_400_000
const CODEX_QUOTA_FAILURE_TTL_MS = 600_000
const CODEX_QUOTA_KEY = 'codex-quota'
// The detached background path waits at most this long for a cooling executor row before it gives up.
const BACKGROUND_WAIT_MAX_MS = 2_700_000
// The Codex child streams through `$.process.spawn`: `$.process.run` stops every child at ten minutes, and a long
// task is not a failure. This bound ends the stream instead; leaving the loop kills the child.
const LONG_RUN_MS = 3_600_000
const QUOTA_TIMEOUT_MS = 3_000
const QUOTA_REFRESH_MS = 600_000
const QUOTA_TOKEN_MAX_BYTES = 4096
const isAbsolutePath = (path: string): boolean => path.startsWith('/')
// A caught error's own text on one bounded line, so the decision log tells a failed spawn from a bad answer.
const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').slice(0, 200)
// A routing error's text for a refusal and the route log; text that fails the payload guard is withheld.
const errorCause = (err: unknown): string => { const t = errText(err); return safePayload(t) ? t : 'error text withheld' }
// The engine's account of a hook it dropped: a time limit, or what the hook threw.
type HookFault = { kind: 'throw' | 'timeout'; message?: string }
const hookFailure = (fault: HookFault | undefined): string =>
  fault?.kind === 'timeout' ? 'the engine cut the router off at a hook time limit' : errorCause(fault?.message ?? 'unknown error')
const isTimeout = (err: unknown): boolean => errText(err) === 'timeout' || /^still running after \d+ ms$/.test(errText(err))

// A session keeps the PATH it started with, so after a host rebuild its first `codex` can be a store path the new
// generation dropped. The current profile's directories go ahead of the inherited PATH for every child CLI.
// Empty entries are dropped: an empty PATH element means the working directory, which may be a repository under review.
async function childPath($: Engine): Promise<string> {
  const home = await $.env.get('HOME')
  const user = await $.env.get('USER')
  const current = [...(home ? [`${home}/.local/bin`] : []), ...(user ? [`/etc/profiles/per-user/${user}/bin`] : []), '/run/current-system/sw/bin']
  return [...current, ...((await $.env.get('PATH')) ?? '').split(':')].filter(Boolean).join(':')
}

// Why a child CLI failed, for the decision log: the first non-empty stderr line with token-like runs redacted. One
// short suffix, or nothing.
function childFirstLine(stderr: string): string {
  const line = stderr.split('\n').find((l) => l.trim())
  return line ? errText(line.replace(/[A-Za-z0-9_+=-]{24,}/g, '[redacted]')) : ''
}
function childDetail(stderr: string): string {
  const line = childFirstLine(stderr)
  return line ? ` (${line})` : ''
}
// One bounded line on why an executor fell through.
const boundedReason = (reason: string): string => errText(reason).slice(0, REASON_MAX_CHARS)
// A child cut off at its time limit, with the uncommitted files it may have left behind.
const timeoutReason = (timeoutMs: number, suffix: string): string => `timeout after ${Math.round(timeoutMs / 60_000)} min${suffix}`
// A failed child: the exit code with the redacted first line of its error output.
const exitReason = (code: number, stderr: string): string => {
  const line = childFirstLine(stderr)
  return boundedReason(`exit ${code}${line ? `: ${line}` : ''}`)
}
// A child an outside signal stopped: the signal with the redacted first line of its error output.
const signalReason = (signal: string, stderr: string): string => {
  const line = childFirstLine(stderr)
  return boundedReason(`signal ${signal}${line ? `: ${line}` : ''}`)
}
// The uncommitted paths a timed-out child left in the directory it worked in, as one suffix for its reason, so the
// session checks partial work before it re-sends the job. A failed or slow status read adds nothing.
async function uncommittedSuffix($: Engine, directory: string): Promise<string> {
  try {
    const status = await $.process.run(['git', '-C', directory, 'status', '--porcelain'], { timeoutMs: 5_000 })
    if (status.exitCode !== 0 || status.isStdoutTruncated === true) return ''
    const paths = status.stdout.split('\n').filter((line) => line.trim()).map((line) => line.slice(3).trim()).filter(Boolean).slice(0, 20)
    const suffix = ` ; uncommitted: ${paths.length ? paths.join(', ') : 'none'}`
    return suffix.length <= UNCOMMITTED_MAX_CHARS ? suffix : `${suffix.slice(0, UNCOMMITTED_MAX_CHARS - 3)}...`
  } catch {
    return ''
  }
}
const MODEL_INFO_TIMEOUT_MS = 10_000
const JOB_STATUS_BUDGET_MS = 3_000
const JOB_STATUS_TIMEOUT_MS = 15_000
const JOB_LOG_BYTES = 131_072
const LOG_TIMEOUT_MS = 5_000
// ZCode answers to one account-wide pair of concurrent jobs, and a third start is refused upstream with the
// rate-limit code 1302. Slot locks under the shared home state carry that cap across every session, so a full fleet
// falls through to the next executor instead of spending the attempt.
const ZCODE_SLOT_STATE = '.claude/state/zcode-slots'
const ZCODE_RATE_LIMITED = /\b1302\b/
let routeTelemetryFailureLogged = false
const PROMPT_POLICY = 'The jpe-ai-delegation hook places every Agent spawn. Tag self-contained text [class: text] and put all text in the prompt; it goes to the on-host local model first. Tag well-defined coding [class: simple] to try trusted local Qwen Code, then OpenCode, before Codex and agy. Qwen Cloud and OpenCode Go are untrusted public lanes for non-sensitive [task: code] work in a verified public repository; their output is a ready PR, must be leak-scanned before merge and never auto-merged. Trusted local coding uses the homelab local LLM for repositories, or the Qwen/OpenCode CLI on a Mac path when the work is unpushed or dirty. Codex runs Luna at xhigh. Antigravity (agy) runs Hydrogen at medium. Tag network work [needs: network] and name [repo: owner/repository] when it must ship. No Agent spawn runs on a Claude model, and secrets, credentials, inventory or incident content never go to an executor.'

// A quota read: the instant-query result, or why there is none.
type QuotaFetch = { result?: unknown[]; failure?: 'quota_unconfigured' | 'quota_unreachable' }

// Per-session caches, reset when the module registers. The first quota read is awaited; later reads serve the cache
// and refresh it in the background at most every QUOTA_REFRESH_MS.
let quotaRead: Promise<QuotaFetch> | undefined
let quotaAt = 0
let localWindows: Promise<Record<string, number | undefined>> | undefined
let executorTable: Promise<ExecutorRow[]> | undefined
let retiredAgents: Promise<Map<string, string>> | undefined
let backgroundJobs = 0
// Whether a person is at the prompt, as the session reports at its start.
let interactive = false
// Foreground attempts wait per executor row inside this hook process; register() resets the queues with the session.
let foregroundRows = newRowQueue()

// The built-in executor table merged with the operator override, read once per session. A bad override is logged and ignored.
function loadExecutorTable($: Engine): Promise<ExecutorRow[]> {
  executorTable ??= (async () => {
    try {
      const path = `${await $.env.get('HOME')}/.config/ai-delegation/executors.json`
      if (!(await $.fs.exists(path))) return [...EXECUTOR_TABLE]
      const { rows, rejected } = mergeExecutorRows(EXECUTOR_TABLE, JSON.parse((await $.fs.read(path)) as string))
      if (rejected.length) await logDecision($, `executor override rows rejected: ${rejected.join(', ')}`)
      return rows
    } catch {
      await logDecision($, 'executor override unreadable; using the built-in table')
      return [...EXECUTOR_TABLE]
    }
  })()
  return executorTable
}

// The agent types the operator retired, with the command that replaces each, read once per session from the
// operator's own file. The plugin ships no map: a missing, unreadable or malformed file retires nothing, so the
// guard never refuses a spawn on its own.
function loadRetiredAgents($: Engine): Promise<Map<string, string>> {
  retiredAgents ??= (async () => {
    try {
      const home = await $.env.get('HOME')
      if (!home) return new Map<string, string>()
      const path = `${home}/.config/ai-delegation/retired.json`
      if (!(await $.fs.exists(path))) return new Map<string, string>()
      const { retired, rejected } = parseRetiredAgents(JSON.parse((await $.fs.read(path)) as string))
      if (rejected.length) await logDecision($, `retired agent entries rejected: ${rejected.join(', ')}`)
      return retired
    } catch {
      await logDecision($, 'retired agent file unreadable; no agent type is retired')
      return new Map<string, string>()
    }
  })()
  return retiredAgents
}

async function withTimeout<T>($: Engine, work: Promise<T>, ms: number): Promise<T> {
  let timer: { cancel: () => void } | undefined
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => { timer = $.clock.after(ms, () => reject(new Error('timeout'))) })])
  } finally {
    timer?.cancel()
  }
}

// The bearer token comes from the file AGENT_QUOTA_TOKEN_FILE names, read at call time and trimmed. Only an absolute,
// non-symlink regular file up to 4096 bytes is read; token text must be printable ASCII without whitespace. The token
// is never kept, placed in the environment or logged; it goes only to an https URL. Invalid content sends no header
// and leaves the server's 401 to decide.
async function quotaHeaders($: Engine, url: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = { accept: 'application/json' }
  try {
    const path = url.startsWith('https://') ? await $.env.get('AGENT_QUOTA_TOKEN_FILE') : undefined
    if (!path || !isAbsolutePath(path)) return headers
    const file = await $.fs.stat(path, { resolve: false })
    if (file.kind !== 'file' || file.isLink || file.size > QUOTA_TOKEN_MAX_BYTES) return headers
    const content = (await $.fs.read(path)) as string
    if (content.length > QUOTA_TOKEN_MAX_BYTES) return headers
    const token = content.trim()
    if (/^[!-~]+$/.test(token)) headers.Authorization = `Bearer ${token}`
  } catch {
    // No readable token: the request goes without one.
  }
  return headers
}

// The clock, bounded by LOG_TIMEOUT_MS: null when it rejects or does not answer in time.
const clockNow = ($: Engine): Promise<number | null> => withTimeout($, $.clock.now(), LOG_TIMEOUT_MS).catch(() => null)

// One instant query to the metrics store named by AGENT_QUOTA_QUERY_URL; the plugin ships no default. Unset makes
// no request. A failure, timeout, non-OK status or a body that is not a successful vector means unreachable.
async function readQuota($: Engine): Promise<QuotaFetch> {
  const base = (await $.env.get('AGENT_QUOTA_QUERY_URL'))?.replace(/\/+$/, '')
  if (!base) return { failure: 'quota_unconfigured' }
  try {
    const url = `${base}/api/v1/query?query=${encodeURIComponent(QUOTA_SELECTOR)}`
    // The token read runs inside the timed work, so the 3 s budget covers a read that never settles.
    const request = (async () => $.http.fetch(url, { method: 'GET', headers: await quotaHeaders($, url) }))()
    const response = await withTimeout($, request, QUOTA_TIMEOUT_MS)
    const result = response.ok ? metricsResult(JSON.parse(response.text)) : undefined
    return result ? { result } : { failure: 'quota_unreachable' }
  } catch {
    return { failure: 'quota_unreachable' }
  }
}

async function quotaRows($: Engine): Promise<QuotaFetch> {
  const now = await clockNow($)
  if (!quotaRead) {
    quotaAt = now ?? 0
    quotaRead = readQuota($)
    return quotaRead
  }
  const current = quotaRead
  // Without a clock reading the refresh waits for the next decision.
  if (now !== null && now - quotaAt >= QUOTA_REFRESH_MS) {
    quotaAt = now
    // A failed refresh keeps the last result; its samples still go stale on the clock.
    void readQuota($).then((read) => { if (read.result) quotaRead = Promise.resolve(read) })
  }
  return current
}

// Score from one quota row; undefined when the row is missing or has no usable window.
function rowScore(rows: QuotaRow[], id: string, nowSeconds: number): Score | undefined {
  const row = rows.find((r) => r.id === id)
  if (!row) return undefined
  const score = scoreWindows(row.windows, nowSeconds)
  return score.exhausted || score.score !== undefined || score.distance !== undefined ? score : undefined
}

type QuotaView = { scores: Partial<Record<Executor, Score>>; unknown: Record<string, QuotaReason>; sources: Record<string, string>; budgets: Map<string, number>; nativeSkips: Record<Executor, SkipReason> }

// One native `codex-quota` read as cached in the plugin's store: the read time decides freshness.
type NativeQuota = CodexQuotaRead & { at?: number }

// The subscription's own answer: exit code 0 means it may be used and the printed object carries the used percent; any
// non-zero exit is a refusal. An absent command, a timeout beyond the 15 s budget, or no parsable object is unknown.
async function readCodexQuota($: Engine): Promise<CodexQuotaRead> {
  try {
    const result = await withTimeout($, $.process.run(['codex-quota'], { timeoutMs: CODEX_QUOTA_TIMEOUT_MS, env: { PATH: await childPath($) } }), CODEX_QUOTA_TIMEOUT_MS)
    if (result.exitCode !== 0) return { kind: 'exhausted' }
    return parseCodexQuota(result.stdout, QUOTA_EXHAUSTED_PERCENT)
  } catch {
    return { kind: 'unknown' }
  }
}

// The native read behind the metrics feed, cached in the plugin's store: a decisive read serves for four hours and an
// unknown one for ten minutes. Without a clock reading every call re-runs the command and nothing is cached.
async function nativeCodexQuota($: Engine): Promise<NativeQuota> {
  const now = await clockNow($)
  try {
    const cached = (await $.store.get(CODEX_QUOTA_KEY)) as NativeQuota | undefined
    const fresh = typeof cached?.at === 'number' && Number.isFinite(cached.at) && now !== null && now - cached.at >= 0 &&
      (cached.kind === 'unknown' ? now - cached.at < CODEX_QUOTA_FAILURE_TTL_MS : (cached.kind === 'ok' || cached.kind === 'exhausted') && now - cached.at < CODEX_QUOTA_TTL_MS)
    // A cached percent is judged against the current threshold, so a threshold change applies before the cache expires.
    if (fresh && cached) return typeof cached.used === 'number' ? { ...cached, kind: cached.used >= QUOTA_EXHAUSTED_PERCENT ? 'exhausted' : 'ok' } : cached
  } catch {
    // An unreadable store entry is a cache miss.
  }
  const read = await readCodexQuota($)
  if (now !== null) {
    try {
      await $.store.set(CODEX_QUOTA_KEY, { ...read, at: now })
    } catch {
      // A failed store write only costs the next read its cache.
    }
  }
  return read
}

// The native read decides codex whenever the feed left it without a score: eligible below the threshold with its used
// percent recorded, exhausted at or above it or on a refusal, and quota_unknown when no decisive read is possible.
async function applyNativeCodex($: Engine, view: QuotaView): Promise<void> {
  const read = await nativeCodexQuota($)
  if (read.kind === 'unknown') {
    view.nativeSkips.codex = 'quota_unknown'
    return
  }
  view.sources.codex = 'codex-quota'
  view.scores.codex = read.kind === 'exhausted' ? { exhausted: true, ...(read.used === undefined ? {} : { used: read.used }) } : { exhausted: false, used: read.used }
}

// Scores for table rows that name a quota executor, judged for staleness at this moment. Rows without one stay unknown.
// When the feed leaves codex without a score, the native `codex-quota` read decides instead.
async function currentQuota($: Engine, table: readonly ExecutorRow[]): Promise<QuotaView> {
  const read = await quotaRows($)
  const ms = await clockNow($)
  const ids = [...new Set(table.flatMap((r) => (r.quota ? [r.quota] : [])))]
  const view: QuotaView = { scores: {}, unknown: {}, sources: {}, budgets: new Map(), nativeSkips: {} }
  // Staleness cannot be judged without a clock reading, so every quota is unknown.
  if (!read.result || ms === null) {
    for (const id of ids) view.unknown[id] = read.result ? 'quota_stale' : (read.failure ?? 'quota_unreachable')
    if (ids.includes('codex')) await applyNativeCodex($, view)
    return view
  }
  const now = ms / 1000
  view.budgets = budgetsFromMetrics(read.result, table.flatMap((r) => (r.budget_key ? [r.budget_key] : [])), now)
  const adapted = quotaFromMetrics(read.result, ids, now)
  view.unknown = adapted.unknown
  view.sources = adapted.sources
  for (const r of table) {
    const score = r.quota ? rowScore(adapted.rows, r.quota, now) : undefined
    if (score) view.scores[r.id] = score
  }
  // The feed is the decider only while it answers for codex; a missing or stale codex row falls to the native read.
  if (view.scores.codex === undefined && ids.includes('codex')) await applyNativeCodex($, view)
  return view
}

async function currentCodexScore($: Engine): Promise<Score | undefined> {
  return (await currentQuota($, EXECUTOR_TABLE.filter((r) => r.quota === 'codex'))).scores.codex
}

function quotaLine(score: Score | undefined): string {
  if (!score) return 'codex-quota: unavailable'
  return score.exhausted ? 'codex-quota: exhausted' : 'codex-quota: available'
}

// One streamed child: its output, first-event delay and exit details, or a rejection when an enabled bound expires.
async function runChild($: Engine, argv: string[], input: string, timeoutMs: number, env: Record<string, string>, startMs: number | undefined, stallMs: number | undefined, onFirstPiece?: (firstEventMs: number | null) => Promise<void>): Promise<{ exitCode: number; signal: string | null; stdout: string; stderr: string; firstEventMs: number | null }> {
  const child = $.process.spawn({ argv, input, env })
  const iterator = child[Symbol.asyncIterator]()
  const firstRead = startMs === undefined ? iterator.next() : withTimeout($, iterator.next(), startMs)
  const spawnedMsPromise = clockNow($)
  let firstEventMs: number | null = null
  let sawPiece = false
  const read = (async () => {
    const spawnedMs = await spawnedMsPromise
    const out = { stdout: '', stderr: '' }
    let next: IteratorResult<{ stream: 'stdout' | 'stderr'; text: string }>
    try {
      next = await firstRead
    } catch (err) {
      if (startMs !== undefined && errText(err) === 'timeout') throw new Error('no_start')
      throw err
    }
    while (!next.done) {
      const piece = next.value
      out[piece.stream] += piece.text
      const nextRead = stallMs === undefined ? iterator.next() : withTimeout($, iterator.next(), stallMs)
      if (!sawPiece) {
        sawPiece = true
        const firstMs = await clockNow($)
        if (spawnedMs !== null && firstMs !== null) firstEventMs = firstMs - spawnedMs
        await onFirstPiece?.(firstEventMs)
      }
      try {
        next = await nextRead
      } catch (err) {
        if (stallMs !== undefined && errText(err) === 'timeout') throw new Error('stalled')
        throw err
      }
    }
    const ended = await child.result
    return { exitCode: ended.code ?? -1, signal: ended.signal ?? null, ...out, firstEventMs }
  })()
  try {
    return await withTimeout($, read, timeoutMs)
  } catch (err) {
    void child.return(undefined as never).catch(() => {})
    throw errText(err) === 'timeout' ? new Error(`still running after ${timeoutMs} ms`) : err
  }
}

// One `codex exec`; its final message is read from a temporary output file.
async function runCodex($: Engine, codexRoute: Route, sandbox: Sandbox, prompt: string, timeoutMs: number, cwd: string | undefined, job: string | undefined, row: ExecutorRow, needs: Need[], repo?: string): Promise<ChildAttempt> {
  let outputFile: string | undefined
  let failure: string | undefined
  let reason: string | undefined
  let exitCode: number | undefined
  let end: AttemptEnd = 'failed'
  let startedMs: number | null = null
  const shipping = needs.includes('ship') && Boolean(row.ship)
  try {
    if (shipping && !repo) {
      failure = reason = 'ship needs a [repo: owner/name] tag'
    } else {
      let workDir = cwd
      if (shipping) {
        const temporaryDirectory = await $.process.run(['mktemp', '-d'], { timeoutMs: 5_000 })
        const shipDirectory = temporaryDirectory.stdout.trim()
        if (temporaryDirectory.exitCode !== 0 || !shipDirectory.startsWith('/')) {
          failure = reason = `could not create ship directory (exit ${temporaryDirectory.exitCode})`
        } else {
          workDir = shipDirectory
        }
      }
      if (!failure) {
        const temporary = await $.process.run(['mktemp'], { timeoutMs: 5_000 })
        const temporaryPath = temporary.stdout.trim()
        if (temporary.exitCode !== 0 || !temporaryPath.startsWith('/')) {
          failure = `could not create final-message file (exit ${temporary.exitCode})`
        } else {
          outputFile = temporaryPath
          const rawHome = await $.env.get('HOME')
          const hostHome = rawHome ?? ''
          const codexHome = (await $.env.get('CODEX_HOME')) ?? `${rawHome}/.codex`
          const cache = `${codexHome}/models_cache.json`
          const model = (await $.fs.exists(cache)) ? newestModel((await $.fs.read(cache)) as string, codexRoute.family) : undefined
          const argv = codexArgv(sandbox, codexRoute, model, outputFile, shipping ? { home: hostHome } : undefined)
          if (workDir) argv.splice(2, 0, '-C', workDir)
          const childArgv = shipping ? [...row.ship!, repo!, '--', '/bin/sh', '-c', CODEX_SHIP_ENV_SCRUB, 'sh', ...argv] : argv
          const path = await childPath($)
          const childEnv = shipping ? { PATH: path, HOME: hostHome } : { PATH: path }
          const workerPrompt = shipping ? `${CODEX_SHIP_PROMPT}\n\n${prompt}` : prompt
          startedMs = await clockNow($)
          const r = await runChild($, childArgv, workerPrompt, timeoutMs, childEnv, CHILD_START_MS, CHILD_STALL_MS,
            (firstEventMs) => logChildStarted($, 'codex', firstEventMs, job))
          exitCode = r.exitCode
          if (r.signal) {
            end = attemptEnd(false, r, false)
            failure = `codex exec ended on signal ${r.signal}${childDetail(r.stderr)}`
            reason = signalReason(r.signal, r.stderr)
          } else if (r.exitCode !== 0) {
            failure = `codex exec exited with code ${r.exitCode}${childDetail(r.stderr)}`
            reason = exitReason(r.exitCode, r.stderr)
          } else {
            const text = ((await $.fs.read(outputFile)) as string).trim()
            if (text) { end = attemptEnd(false, r, true); return { text } }
            failure = 'codex exec returned an empty final message'
          }
        }
      }
    }
  } catch (err) {
    if (errText(err) === 'no_start') {
      end = 'no_start'
      reason = `no start within ${CHILD_START_MS / 1000} s`
    } else if (errText(err) === 'stalled') {
      end = 'stalled'
      reason = `no output for ${CHILD_STALL_MS / 60_000} min`
    } else if (isTimeout(err)) {
      end = attemptEnd(true, undefined, false)
      reason = timeoutReason(timeoutMs, await uncommittedSuffix($, cwd ?? (await $.session.cwd())))
    }
    failure = `codex exec invocation or output read failed: ${errText(err)}`
  } finally {
    if (outputFile) {
      try {
        await $.process.run(['rm', '-f', outputFile], { timeoutMs: 5_000 })
      } catch {
        // A cleanup failure must not replace the Codex result.
      }
    }
    await logExecutorOutcome($, 'codex', end, startedMs, { executor: row.id, tier: codexRoute.family, job_id: job, reason: reason ?? failure, exitCode })
  }
  const why = failure ?? 'unknown failure'
  $.ui.log(`ai-delegation: Codex failed: ${why}`)
  await logDecision($, `codex failure: ${why}`)
  return { reason: reason ?? boundedReason(why) }
}

// One headless Antigravity (`agy`) run on Hydrogen at medium effort.
async function runAgy($: Engine, agyRoute: AgyRoute, sandbox: Sandbox, prompt: string, timeoutMs: number, cwd?: string, job?: string): Promise<ChildAttempt> {
  const path = await childPath($)
  try {
    const available = await $.process.run(['which', 'agy'], { timeoutMs: 5_000, env: { PATH: path } })
    if (available.exitCode !== 0) return { reason: 'not installed', notInstalled: true }
  } catch {
    return { reason: 'not installed', notInstalled: true }
  }
  let failure: string | undefined
  let reason: string | undefined
  let exitCode: number | undefined
  let end: AttemptEnd = 'failed'
  let startedMs: number | null = null
  try {
    const workDir = cwd ?? await $.session.cwd()
    const argv = agyArgv(sandbox, agyRoute, prompt, workDir)
    const childArgv = cwd ? ['/bin/sh', '-c', 'cd "$1" && shift && exec "$@"', 'sh', cwd, ...argv] : argv
    startedMs = await clockNow($)
    const r = await runChild($, childArgv, '', timeoutMs, { PATH: path }, CHILD_START_MS, CHILD_STALL_MS,
      (firstEventMs) => logChildStarted($, 'agy', firstEventMs, job))
    exitCode = r.exitCode
    if (r.signal) {
      end = attemptEnd(false, r, false)
      failure = `agy ended on signal ${r.signal}${childDetail(r.stderr)}`
      reason = signalReason(r.signal, r.stderr)
    } else if (r.exitCode !== 0) {
      failure = `agy exited with code ${r.exitCode}${childDetail(r.stderr)}`
      reason = exitReason(r.exitCode, r.stderr)
    } else {
      const answer = agyAnswer(r.stdout)
      if (answer.text) { end = attemptEnd(false, r, true); return { text: answer.text } }
      failure = `agy returned ${answer.status ? `status ${answer.status}${answer.status === 'SUCCESS' ? ' with an empty response' : ''}` : 'no result event'}${childDetail(r.stderr)}`
    }
  } catch (err) {
    if (errText(err) === 'no_start') {
      end = 'no_start'
      reason = `no start within ${CHILD_START_MS / 1000} s`
    } else if (errText(err) === 'stalled') {
      end = 'stalled'
      reason = `no output for ${CHILD_STALL_MS / 60_000} min`
    } else if (isTimeout(err)) {
      end = attemptEnd(true, undefined, false)
      reason = timeoutReason(timeoutMs, await uncommittedSuffix($, cwd ?? (await $.session.cwd())))
    }
    failure = `agy invocation failed: ${errText(err)}`
  } finally {
    await logExecutorOutcome($, 'agy', end, startedMs, { tier: agyRoute.family, job_id: job, reason: reason ?? failure, exitCode })
  }
  const why = failure ?? 'unknown failure'
  $.ui.log(`ai-delegation: Antigravity failed: ${why}`)
  await logDecision($, `agy failure: ${why}`)
  return { reason: reason ?? boundedReason(why) }
}

// Attempt outcomes use only the row id, result class, hook clock and run duration; prompt and answer text stay out of the log.
async function logExecutorOutcome($: Engine, executor: Executor, end: AttemptEnd, startedMs: number | null, launch: { executor?: string; tier?: string; job_id?: string; httpStatus?: number; exitCode?: number; quotaExhausted?: boolean; refused?: boolean; timedOut?: boolean; reason?: string } = {}): Promise<void> {
  const ended_ms = await clockNow($)
  const duration_ms = startedMs !== null && ended_ms !== null && ended_ms >= startedMs ? ended_ms - startedMs : undefined
  const hook_version = await hookVersion($)
  const line = JSON.stringify({ ts_ms: ended_ms, event: 'outcome', executor, end, ended_ms, ...(duration_ms === undefined ? {} : { duration_ms }) })
  const [written] = await Promise.all([
    logDecision($, line),
    logDecision($, launchEvent({ ts: ended_ms ?? Date.now(), executor: launch.executor ?? executor, tier: launch.tier, job_id: launch.job_id, phase: 'end', outcome: launchOutcome(end, launch), reason: launch.reason })),
  ])
  if (written) await exportTelemetry($, line, ended_ms, hook_version, 'outcome', { executor, end, hook_version })
}

// Append-only decision log; `tee -a` keeps parallel hooks from dropping each other's lines. Every step is bounded by
// LOG_TIMEOUT_MS. True when the line was written; a failed write is reported in the UI and never changes a decision.
async function logDecision($: Engine, line: string): Promise<boolean> {
  try {
    const home = await withTimeout($, $.env.get('HOME'), LOG_TIMEOUT_MS)
    const written = await withTimeout($, $.process.run(['tee', '-a', `${home}/.claude/ai-delegation.log`], { stdin: `${line}\n`, timeoutMs: LOG_TIMEOUT_MS }), LOG_TIMEOUT_MS)
    if (written.exitCode === 0) return true
  } catch {
    // Reported below.
  }
  $.ui.log('ai-delegation: decision log write failed')
  return false
}

async function logChildStarted($: Engine, executor: Executor, firstEventMs: number | null, job?: string): Promise<void> {
  const ts_ms = await clockNow($)
  const hook_version = await hookVersion($)
  const line = JSON.stringify({ ts_ms, event: 'started', executor, first_event_ms: firstEventMs, ...(job === undefined ? {} : { job }) })
  if (await logDecision($, line)) await exportTelemetry($, line, ts_ms, hook_version, 'started', { executor, first_event_ms: firstEventMs, hook_version, ...(job === undefined ? {} : { job }) })
}

// One log line when a foreground call starts to wait for a busy executor row, with the calls ahead of it.
async function logQueued($: Engine, executor: Executor, ahead: number): Promise<void> {
  const ts_ms = await clockNow($)
  await logDecision($, JSON.stringify({ ts_ms, event: 'queued', executor, ahead }))
}

// One log line when the detached background path starts to wait for a cooling executor row, with the wait's end.
async function logWaiting($: Engine, executor: Executor, until: number): Promise<void> {
  const ts_ms = await clockNow($)
  await logDecision($, JSON.stringify({ ts_ms, event: 'waiting', executor, until }))
}

const NO_FOREGROUND_TIME = 'the foreground route has no time left; spawn with run_in_background: true'

// A routed child's time limit: its own bound, cut to what is left of a foreground route ending at `until`.
async function childLimit($: Engine, until: number | null, timeoutMs = ROUTED_CHILD_TIMEOUT_MS): Promise<number> {
  const now = until === null ? null : await clockNow($)
  return until === null || now === null ? timeoutMs : Math.max(0, Math.min(timeoutMs, until - now))
}

// The engine's own-time budget runs while a hook only awaits a promise. It stops while a `$` call is in flight, a
// `$.clock` wait excepted, so a queued call reads a sleeping child, never a timer alone, until its turn comes or the
// route's time ends. True when the turn came.
async function holdForTurn($: Engine, turn: Promise<void>, ms: number): Promise<boolean> {
  const sleeper = $.process.spawn({ argv: ['sleep', String(Math.ceil(ms / 1000))], input: '', env: { PATH: await childPath($) } })
  const expired = (async () => {
    for await (const piece of sleeper) void piece
    return false
  })()
  const came = await Promise.race([turn.then(() => true), expired])
  if (came) void sleeper.return(undefined as never).catch(() => {})
  return came
}

// One attempt on one executor row. Foreground attempts queue per row, first in first out; the detached background
// path never enters a queue and never makes one wait. The wait callback does not block the queue on the log write.
async function queuedAttempt<T>($: Engine, row: Executor, foreground: boolean, until: number | null, work: () => Promise<T>): Promise<T> {
  if (!foreground) return work()
  if (foregroundRows.depth(row) === 0) return foregroundRows.run(row, work)
  const left = await childLimit($, until)
  let start!: () => void
  const turn = new Promise<void>((resolve) => { start = resolve })
  let abandoned = false
  const done = foregroundRows.run(row, async () => {
    start()
    if (abandoned) throw new Error(NO_FOREGROUND_TIME)
    return work()
  }, (ahead) => { void logQueued($, row, ahead) })
  done.catch(() => {})
  let came = false
  try {
    came = await holdForTurn($, turn, left)
  } finally {
    abandoned = !came
  }
  if (!came) throw new Error(NO_FOREGROUND_TIME)
  return done
}

// Context windows of the on-host aliases, read once per session from the local router.
function localModelWindows($: Engine, base: string): Promise<Record<string, number | undefined>> {
  localWindows ??= (async () => {
    try {
      const response = await withTimeout($, $.http.fetch(`${base}/model/info`, { method: 'GET', headers: { accept: 'application/json' } }), MODEL_INFO_TIMEOUT_MS)
      if (!response.ok) return {}
      const windows: Record<string, number | undefined> = {}
      for (const m of JSON.parse(response.text)?.data ?? []) {
        if (typeof m?.model_name === 'string' && typeof m?.model_info?.max_input_tokens === 'number') windows[m.model_name] = m.model_info.max_input_tokens
      }
      return windows
    } catch {
      return {}
    }
  })()
  return localWindows
}

// One chat completion on an on-host alias. An empty answer or a length cut-off is a failed check.
async function runLocal($: Engine, e: AgentCall, base: string, alias: string, timeoutMs: number): Promise<{ text: string; usage: TokenUsage } | undefined> {
  try {
    const response = await withTimeout($, $.http.fetch(`${base}/v1/chat/completions`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: alias, max_tokens: LOCAL_OUTPUT_TOKENS, messages: [{ role: 'user', content: e.prompt }] }),
    }), timeoutMs)
    if (!response.ok) throw new Error('HTTP failure')
    const parsed = JSON.parse(response.text) as unknown
    const choice = (parsed as { choices?: { message?: { content?: unknown }; finish_reason?: unknown }[] })?.choices?.[0]
    const out = choice?.message?.content
    if (typeof out !== 'string' || !out.trim() || choice?.finish_reason === 'length') throw new Error('failed check')
    return { text: out.trim(), usage: usageFromChatResponse(parsed) }
  } catch {
    await logDecision($, `local ${alias} gave no checked answer`)
    return undefined
  }
}

// One word from the on-host small alias about an untagged spawn: self-contained text, code, or neither. Only this
// three-way kind is used; a failed or malformed classification names its kind in the decision log and is `other`.
async function classifyKind($: Engine, e: AgentCall): Promise<Kind> {
  let failure = 'no router URL'
  try {
    const base = (await $.env.get('LITELLM_LOCAL_BASE_URL'))?.replace(/\/+$/, '')
    if (!base) throw new Error('router URL unset')
    failure = 'timeout'
    const response = await withTimeout($, $.http.fetch(`${base}/v1/chat/completions`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'small', max_tokens: KIND_OUTPUT_TOKENS, ...NO_THINKING, messages: [{ role: 'user', content: `${KIND_CLASSIFIER}\n\nTask:\n${e.description ?? ''}\n${e.prompt.slice(0, 4000)}` }] }),
    }), KIND_TIMEOUT_MS)
    failure = 'non-OK status'
    if (!response.ok) throw new Error('HTTP failure')
    failure = 'unparsable body'
    return parseKind(JSON.parse(response.text)?.choices?.[0]?.message?.content)
  } catch (error) {
    if (failure === 'timeout' && (error as Error)?.message !== 'timeout') failure = 'unreachable'
    await logDecision($, `classifier: ${failure}`)
    return 'other'
  }
}

// Classification runs on the on-host small alias, the same chat endpoint classifyKind uses; any failure classifies
// standard, as it always has.
async function classify($: Engine, e: AgentCall): Promise<Label> {
  const mandatory = mandatoryLabel(`${e.description ?? ''}\n${e.prompt}`)
  if (mandatory) return mandatory
  const named = explicitLabel(e.description, e.prompt)
  if (named) return named
  if (e.subagent_type === 'Plan') return 'plan'
  if (e.subagent_type === 'Explore') return 'bulk'
  const task = `${e.description ?? ''}\n${e.prompt.slice(0, 4000)}`
  try {
    const base = (await $.env.get('LITELLM_LOCAL_BASE_URL'))?.replace(/\/+$/, '')
    if (!base) throw new Error('router URL unset')
    const response = await withTimeout($, $.http.fetch(`${base}/v1/chat/completions`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: CLASSIFIER_ALIAS, max_tokens: KIND_OUTPUT_TOKENS, ...NO_THINKING, messages: [{ role: 'user', content: `${CLASSIFIER}\n\nTask:\n${task}` }] }),
    }), KIND_TIMEOUT_MS)
    if (!response.ok) throw new Error('HTTP failure')
    return pickLabel(JSON.parse(response.text)?.choices?.[0]?.message?.content) ?? 'standard'
  } catch {
    return 'standard'
  }
}

async function prepareWorktree($: Engine, e: AgentCall): Promise<{ cwd?: string; error?: string }> {
  if (!e.isolation) return {}
  if (e.isolation !== 'worktree') return { error: 'unsupported isolation' }
  const temporary = await $.process.run(['mktemp', '-d'], { timeoutMs: 5_000 })
  const cwd = temporary.stdout.trim()
  if (temporary.exitCode !== 0 || !cwd.startsWith('/')) return { error: 'temporary worktree directory was not created' }
  const worktree = await $.process.run(['git', '-C', await $.session.cwd(), 'worktree', 'add', '--detach', cwd, 'HEAD'], { timeoutMs: 30_000 })
  if (worktree.exitCode !== 0) return { error: 'temporary worktree was not created' }
  return { cwd }
}

async function runRoutedCodex($: Engine, e: AgentCall, route: string, codexRoute: Route, sandbox: Sandbox, detail: string, until: number | null, row: ExecutorRow, needs: Need[]): Promise<Attempt> {
  const repo = repositoryTag(e.description, e.prompt)
  if (needs.includes('ship') && row.ship && !repo) {
    return { reason: 'ship needs a [repo: owner/name] tag' }
  }
  const started = await clockNow($)
  const limit = await childLimit($, until)
  if (limit === 0) return { reason: NO_FOREGROUND_TIME }
  const shipping = needs.includes('ship') && Boolean(row.ship)
  const isolated = shipping ? {} : await prepareWorktree($, e)
  if (isolated.error) return { reason: isolated.error }
  const cwd = isolated.cwd
  if (cwd) detail += `, worktree ${cwd}`
  const child = await runCodex($, codexRoute, sandbox, e.prompt, limit, cwd, e.backgroundJob, row, needs, repo)
  if (!child.text) return { reason: child.reason ?? 'unknown failure' }
  await logDecision($, `route: ${route} -> codex ${codexRoute.family} ${codexRoute.effort} (${sandbox})`)
  return { result: routedResult(e, 'ai-delegation-codex', child.text, `[routed: codex ${codexRoute.family} ${codexRoute.effort}, ${detail}]`, started === null ? 0 : ((await clockNow($)) ?? started) - started) }
}

async function runRoutedAgy($: Engine, e: AgentCall, route: string, agyRoute: AgyRoute, sandbox: Sandbox, detail: string, until: number | null): Promise<Attempt & { notInstalled?: true }> {
  const started = await clockNow($)
  const limit = await childLimit($, until)
  if (limit === 0) return { reason: NO_FOREGROUND_TIME }
  const isolated = await prepareWorktree($, e)
  if (isolated.error) return { reason: isolated.error }
  const cwd = isolated.cwd
  if (cwd) detail += `, worktree ${cwd}`
  const child = await runAgy($, agyRoute, sandbox, e.prompt, limit, cwd, e.backgroundJob)
  if (!child.text) return { reason: child.reason ?? 'unknown failure', ...(child.notInstalled ? { notInstalled: true } : {}) }
  await logDecision($, `route: ${route} -> agy ${agyRoute.family} ${agyRoute.effort} (${sandbox})`)
  return { result: routedResult(e, 'ai-delegation-agy', child.text, `[routed: agy ${agyRoute.family} ${agyRoute.effort}, ${detail}]`, started === null ? 0 : ((await clockNow($)) ?? started) - started) }
}

// The one sandbox decision both subscription rungs share: advisory classes, Explore and Plan types, a read-only custom
// agent, and a task that asks for a review, audit or verdict without asking for any change never write.
function routedSandbox(e: AgentCall, label: Label, customSandbox: Sandbox | undefined): Sandbox {
  const advisory = isAdvisory(label) || isAdvisory(explicitLabel(e.description, e.prompt) ?? label)
  return advisory || e.subagent_type === 'Explore' || e.subagent_type === 'Plan' || customSandbox === 'read-only' || reviewOnly(`${e.description ?? ''}\n${e.prompt}`) ? 'read-only' : 'workspace-write'
}

// The Codex rung: classify, pick the sandbox, run. No result on any failure so routing continues, with the reason
// recorded. The label comes from the shared per-spawn classifier, so a rung that runs after another asks no second
// classification.
async function runCodexRung($: Engine, e: AgentCall, row: ExecutorRow, needs: Need[], customSandbox: Sandbox | undefined, rungLabel: () => Promise<Label>, until: number | null): Promise<Attempt> {
  const label = await rungLabel()
  const sandbox = routedSandbox(e, label, customSandbox)
  if (mandatoryLabel(`${e.description ?? ''}\n${e.prompt}`)) e = { ...e, description: `${e.description ?? ''} [class: bulk-complex]` }
  return runRoutedCodex($, e, label, CODEX[label], sandbox, `class ${label}`, until, row, needs)
}

async function runAgyRung($: Engine, e: AgentCall, customSandbox: Sandbox | undefined, rungLabel: () => Promise<Label>, until: number | null): Promise<Attempt & { notInstalled?: true }> {
  const label = await rungLabel()
  const sandbox = routedSandbox(e, label, customSandbox)
  if (mandatoryLabel(`${e.description ?? ''}\n${e.prompt}`)) e = { ...e, description: `${e.description ?? ''} [class: bulk-complex]` }
  return runRoutedAgy($, e, label, AGY[label], sandbox, `class ${label}`, until)
}

// The routed result the session sees. `counted` carries the usage the executor's own final output reported; without
// one, or with an unreadable block, the counters stay at zero. Total tokens are the reported input plus output.
function routedResult(e: AgentCall, agentId: string, out: string, footer: string, duration: number, counted?: TokenUsage): unknown {
  const input = counted?.input_tokens ?? 0
  const output = counted?.output_tokens ?? 0
  return {
    result: {
      status: 'completed',
      prompt: e.prompt,
      agentId,
      content: [{ type: 'text', text: `${out}\n\n${footer}` }],
      totalToolUseCount: 0,
      totalDurationMs: duration,
      totalTokens: input + output,
      usage: { input_tokens: input, output_tokens: output, cache_creation_input_tokens: null, cache_read_input_tokens: null, server_tool_use: null, service_tier: null, cache_creation: null },
    },
  } as never
}

function failure(e: AgentCall, reason: string): unknown {
  return routedResult(e, 'ai-delegation-policy', `FAIL | router | ${reason}`, '[routing stopped]', 0)
}

// Claude models are banned for delegated work, so no spawn falls back to the session: a ladder with no answer is
// refused. The result text tells the lead what to do instead; the route line records why nothing ran.
const NO_EXECUTOR = 'no non-Claude executor answered; nothing ran'
const NO_EXECUTOR_REASON = 'no executor answered (Claude terminal rung removed)'
const NO_EXECUTOR_AFTER_ERROR_REASON = 'no executor answered after error (Claude terminal rung removed)'
const MCP_NO_EXECUTOR = 'agent needs its MCP servers; no executor supports them'
const CLAUDE_SUBAGENT_DENY = 'Claude subagents are disabled by operator order; delegate through a non-Claude executor'

// The earliest time in milliseconds at which an executor skipped for its recent failures may run again, with the row
// that names it, or undefined when none was skipped for that reason or its cooldown cannot be dated without a clock
// reading. Harness, Codex and Antigravity rows cool down by routed attempt and sandbox rows by their jobs for the
// repository; `cancelled` ends never cool an executor down. When `repo` and the job outcomes are unknown, only the
// routed-attempt cooldown is dated, which is what a refusal's retry time uses.
async function earliestCooldownEnd($: Engine, event: RouteEvent, repo: string | undefined, jobs: JobOutcome[] | undefined): Promise<{ executor: Executor; end: number } | undefined> {
  const cooling = Object.keys(event.skipped).filter((id) => event.skipped[id] === 'recent_failures')
  const now = cooling.length ? await clockNow($) : null
  if (now === null) return undefined
  const attempts = attemptHistory(await decisionLogLines($), now)
  const ends = cooling.flatMap((id) => {
    const candidates = [attemptCooldownEnd(attempts, id, now)]
    if (repo && jobs) candidates.push(jobCooldownEnd(jobs, id, repo, now))
    return candidates.filter((end) => end !== undefined).map((end) => ({ executor: id as Executor, end }))
  })
  return ends.length ? ends.reduce((a, b) => (a.end <= b.end ? a : b)) : undefined
}

// The earliest time in milliseconds at which an executor skipped for its recent failures may run again, or undefined
// when none was skipped for that reason or its cooldown cannot be dated without a clock reading. Only the routed-attempt
// cooldown dates a retry; `cancelled` ends never cool an executor down.
async function retryAfterMs($: Engine, event: RouteEvent): Promise<number | undefined> {
  return (await earliestCooldownEnd($, event, undefined, undefined))?.end
}

// A ladder with no answer is refused, never handed to the session. When an executor was cut off at its time limit,
// the refusal names it and its partial work instead of "nothing ran", so the lead checks that work before re-sending
// the job; the note above the footer names every executor that was tried, with its reason. When an eligible executor
// sat out earlier failures, the refusal also names when a retry can work. The route line's reason keeps its existing
// values.
async function refuse($: Engine, e: AgentCall, event: RouteEvent, text: string, reason: string): Promise<unknown> {
  const timedOut = event.fell_through_from.filter((id) => event.reasons[id]?.startsWith('timeout after '))
  const retry = await retryAfterMs($, event)
  if (retry !== undefined) event.retry_after_ms = retry
  const named = text === NO_EXECUTOR && timedOut.length
    ? `no non-Claude executor answered; ${timedOut.join(', ')} timed out and may have left partial work`
    : text
  const said = retry === undefined ? named : `${named} Retry after ${new Date(retry).toISOString()}.`
  const note = fellThroughLine(event)
  await logRoute($, event, 'stopped', reason)
  return routedResult(e, 'ai-delegation-policy', note ? `FAIL | router | ${said}\n\n${note}` : `FAIL | router | ${said}`, '[routing stopped]', 0)
}

function parentPath(path: string): string {
  const normalized = path.replace(/\/+$/g, '') || '/'
  const parent = normalized.slice(0, normalized.lastIndexOf('/'))
  return parent || '/'
}

// The absolute path a prompt names: `~` against the home directory, a relative path against the call's directory;
// a Windows drive path resolves to nothing.
function resolvePromptPath(path: string, cwd: string, home: string | undefined): string | undefined {
  if (/^[A-Za-z]:[\\/]/.test(path)) return undefined
  if (path.startsWith('~/')) return home ? `${home}${path.slice(1)}` : undefined
  if (isAbsolutePath(path)) return path
  if (!isAbsolutePath(cwd)) return undefined
  return `${cwd.replace(/\/+$/g, '')}/${path.replace(/\\/g, '/')}`
}

async function realPath($: Engine, path: string): Promise<string | undefined> {
  const result = await $.process.run(['realpath', path], { timeoutMs: 5_000 })
  const resolved = result.stdout.trim()
  return result.exitCode === 0 && result.isStdoutTruncated !== true && isAbsolutePath(resolved) ? resolved : undefined
}

// The git root of the nearest existing ancestor directory of the path, so a file the task creates resolves through
// its parent. A path with no existing ancestor, or any failed or truncated read, gives no root.
async function gitRoot($: Engine, path: string): Promise<string | undefined> {
  let directory = path
  for (;;) {
    const resolved = await realPath($, directory)
    if (!resolved) {
      const parent = parentPath(directory)
      if (parent === directory) return undefined
      directory = parent
      continue
    }
    const metadata = await $.fs.stat(resolved)
    if (metadata.kind === 'file') directory = parentPath(resolved)
    else if (metadata.kind === 'dir' || metadata.kind === 'directory') directory = resolved
    else return undefined
    break
  }
  const result = await $.process.run(['git', '-C', directory, 'rev-parse', '--show-toplevel'], { timeoutMs: 5_000 })
  const root = result.stdout.trim()
  if (result.exitCode !== 0 || result.isStdoutTruncated === true || !isAbsolutePath(root)) return undefined
  return realPath($, root)
}

// The one git repository every prompt path lives in, else undefined: no paths, two different repositories, a path
// outside every repository, or a failed read means no inference.
async function repositoryRoot($: Engine, e: AgentCall): Promise<string | undefined> {
  const paths = promptPaths(`${e.description ?? ''}\n${e.prompt}`.replace(/\[repo:\s*[^\]]+\]/gi, ' '))
  if (!paths.length) return undefined
  const cwd = await $.session.cwd()
  const home = paths.some((path) => path.startsWith('~/')) ? await $.env.get('HOME') : undefined
  let root: string | undefined
  for (const path of paths) {
    const absolute = resolvePromptPath(path, cwd, home)
    if (!absolute) return undefined
    const pathRoot = await gitRoot($, absolute)
    if (!pathRoot || (root !== undefined && pathRoot !== root)) return undefined
    root ??= pathRoot
  }
  return root
}

async function inferredRepository($: Engine, root: string): Promise<string | undefined> {
  const origin = await $.process.run(['git', '-C', root, 'remote', 'get-url', 'origin'], { timeoutMs: 5_000 })
  return origin.exitCode === 0 && origin.isStdoutTruncated !== true ? repositoryFromOrigin(origin.stdout.trim()) : undefined
}

async function github($: Engine, path: string): Promise<unknown> {
  let timer: { cancel: () => void } | undefined
  try {
    const response = await Promise.race([
      $.http.fetch(`https://api.github.com/repos/${path}`, {
        method: 'GET', headers: { accept: 'application/vnd.github+json', 'user-agent': 'jpe-ai-delegation' },
      }),
      new Promise<never>((_, reject) => { timer = $.clock.after(15_000, () => reject(new Error('timeout'))) }),
    ])
    if (!response.ok) {
      // Private repository metadata needs the caller's existing GitHub CLI identity.
      const authenticated = await $.process.run(['gh', 'api', `repos/${path}`], { timeoutMs: 15_000 })
      if (authenticated.exitCode !== 0 || authenticated.isStdoutTruncated === true) throw new Error('repository check failed')
      return JSON.parse(authenticated.stdout)
    }
    return JSON.parse(response.text)
  } finally {
    timer?.cancel()
  }
}

// The tagged repository, or without a tag the one inferred from the prompt paths, when the task is non-sensitive
// coding in a verified public repository; otherwise undefined. `codeTask` is an explicit `[task: code]` tag or a
// `code` classification. Either way GitHub visibility decides.
async function publicCodeRepo($: Engine, e: AgentCall, codeTask: boolean): Promise<string | undefined> {
  if (!codeTask || credentialBrief(`${e.description ?? ''}\n${e.prompt}`)) return undefined
  try {
    const tagged = repositoryTag(e.description, e.prompt)
    const root = tagged ? undefined : await repositoryRoot($, e)
    const repo = tagged ?? (root ? await inferredRepository($, root) : undefined)
    if (!repo) return undefined
    const repository = await github($, repo) as { visibility?: string; private?: boolean }
    return repository.visibility === 'public' && repository.private === false ? repo : undefined
  } catch {
    await logDecision($, 'public repository could not be verified')
    return undefined
  }
}

// A trusted homelab placement may use an explicit repository tag, or an inferred local worktree only when it is
// clean and its current branch already exists on origin. Dirty and unpushed paths stay on the Mac placement.
async function trustedLocalRepo($: Engine, e: AgentCall): Promise<string | undefined> {
  const tagged = repositoryTag(e.description, e.prompt)
  if (tagged && !localPathTask(e)) return tagged
  const root = await repositoryRoot($, e)
  if (!root) return undefined
  try {
    const status = await $.process.run(['git', '-C', root, 'status', '--porcelain'], { timeoutMs: 5_000 })
    if (status.exitCode !== 0 || status.isStdoutTruncated === true || status.stdout.trim()) return undefined
    const branch = await $.process.run(['git', '-C', root, 'branch', '--show-current'], { timeoutMs: 5_000 })
    const name = branch.stdout.trim()
    if (branch.exitCode !== 0 || !name || !/^[A-Za-z0-9._/-]{1,200}$/.test(name)) return undefined
    const remote = await $.process.run(['git', '-C', root, 'ls-remote', '--exit-code', 'origin', `refs/heads/${name}`], { timeoutMs: 10_000 })
    if (remote.exitCode !== 0 || remote.isStdoutTruncated === true) return undefined
    return tagged ?? await inferredRepository($, root)
  } catch {
    return undefined
  }
}

const localPathTask = (e: AgentCall): boolean => promptPaths(`${e.description ?? ''}\n${e.prompt}`).some((path) =>
  ['/Users/', '/home/', '/private/', '/tmp/', '/var/', '~/'].some((prefix) => path.startsWith(prefix)),
)

async function runLocalCoding($: Engine, e: AgentCall, row: ExecutorRow, cwd: string | undefined, timeoutMs: number): Promise<ChildAttempt> {
  const binary = row.id === 'opencode-local' ? 'opencode' : 'qwen'
  const path = await childPath($)
  let routerKey: string | undefined
  try {
    const available = await $.process.run(['which', binary], { timeoutMs: 5_000, env: { PATH: path } })
    if (available.exitCode !== 0) return { reason: 'not installed', notInstalled: true }
    routerKey = await $.env.get('AI_LOCAL_CLI_ROUTER_KEY')
    if (!routerKey) return { reason: 'router key not configured', notInstalled: true }
  } catch {
    return { reason: 'not installed', notInstalled: true }
  }
  let argv: string[]
  if (row.id === 'opencode-local') argv = ['opencode', 'run', e.prompt]
  else {
    let promptFlag = '-p'
    let sandboxFlag = false
    let approvalArgs: string[] = []
    try {
      const help = await $.process.run(['qwen', '--help'], { timeoutMs: 5_000, env: { PATH: path } })
      const text = `${help.stdout}\n${help.stderr}`
      if (/--prompt(?:[ =]|$)/.test(text)) promptFlag = '--prompt'
      sandboxFlag = /(?:^|\s)--sandbox(?:[ =]|$)/m.test(text)
      approvalArgs = /(?:^|\s)--approval-mode(?:[ =]|$)/m.test(text)
        ? ['--approval-mode', 'yolo']
        : /(?:^|\s)--yolo(?:[ =]|$)/m.test(text) ? ['--yolo'] : []
    } catch {
      // The documented fallback is -p without an optional sandbox flag.
    }
    argv = ['qwen', promptFlag, e.prompt, ...(sandboxFlag ? ['--sandbox'] : []), ...approvalArgs]
  }
  const childArgv = cwd ? ['/bin/sh', '-c', 'cd "$1" && shift && exec "$@"', 'sh', cwd, ...argv] : argv
  let startedMs: number | null = null
  let end: AttemptEnd = 'failed'
  let reason: string | undefined
  let exitCode: number | undefined
  try {
    startedMs = await clockNow($)
    const r = await runChild($, childArgv, '', timeoutMs, { PATH: path, AI_LOCAL_CLI_ROUTER_KEY: routerKey }, CHILD_START_MS, CHILD_STALL_MS,
      (firstEventMs) => logChildStarted($, row.id, firstEventMs))
    exitCode = r.exitCode
    if (r.signal) { reason = signalReason(r.signal, r.stderr); return { reason } }
    if (r.exitCode !== 0) { reason = exitReason(r.exitCode, r.stderr); return { reason } }
    const answer = r.stdout.trim()
    if (!answer) { reason = 'empty response'; return { reason } }
    end = 'ok'
    return { text: answer }
  } catch (error) {
    if (errText(error) === 'no_start') end = 'no_start'
    else if (errText(error) === 'stalled') end = 'stalled'
    else if (isTimeout(error)) { end = 'timeout'; reason = timeoutReason(timeoutMs, await uncommittedSuffix($, cwd ?? (await $.session.cwd()))); return { reason } }
    reason = boundedReason(errText(error))
    return { reason }
  } finally {
    await logExecutorOutcome($, row.id, end, startedMs, { tier: row.model, job_id: e.backgroundJob, reason, exitCode })
  }
}

const SANDBOX_NAMES: Record<string, string> = {
  'qwen-code-qwencloud': 'Qwen Code Qwen Cloud sandbox',
  'opencode-qwencloud': 'OpenCode Qwen Cloud sandbox',
  'opencode-go': 'OpenCode Go sandbox',
  'cursor-agent': 'Cursor sandbox',
  'qwen-code-local': 'trusted local Qwen Code',
  'opencode-local': 'trusted local OpenCode',
}
const LEGACY_SANDBOX_TOOLS: Record<string, string> = { 'qwen-code-qwencloud': 'qwen-code', 'opencode-qwencloud': 'opencode-qwen' }

async function sandboxClient($: Engine): Promise<string | undefined> {
  for (const client of ['untrusted-job', 'zcode-job']) {
    try {
      const found = await $.process.run(['which', client], { timeoutMs: 5_000 })
      if (found.exitCode === 0) return client
    } catch {
      // Try the next client.
    }
  }
  return undefined
}

// Sandbox tools the operator enables; undefined (unset) enables every table row's tool.
async function sandboxTools($: Engine): Promise<string[] | undefined> {
  return (await $.env.get('AGENT_ROUTE_SANDBOX_TOOLS'))?.split(/\s+/).filter(Boolean)
}

// The job's dispatcher state, or undefined while it runs or when status cannot be read within timeoutMs.
async function jobStatus($: Engine, job: string, timeoutMs: number): Promise<JobState | undefined> {
  try {
    const client = (await sandboxClient($)) ?? 'untrusted-job'
    const status = await withTimeout($, $.process.run([client, 'status', job], { timeoutMs }), timeoutMs)
    return status.exitCode === 0 && status.isStdoutTruncated !== true ? jobState(JSON.parse(status.stdout)) : undefined
  } catch {
    return undefined
  }
}

// One decision-log write for every outcome found at this placement. A job that ended without its PR records the same
// `job <end state>` reason its executor's fall-through carries.
async function logOutcomes($: Engine, ended: { record: JobRecord; state: JobState }[]): Promise<(JobOutcome & { reason?: string })[]> {
  if (!ended.length) return []
  const ts_ms = await clockNow($)
  if (ts_ms === null) return []
  const outcomes = ended.map(({ record, state }) => ({ job: record.job, repo: record.repo, executor: record.executor, end: state.end, ts_ms, ended_ms: endAnchor(record, state, ts_ms), ...(state.end === 'pr_opened' ? {} : { reason: `job ${state.end}` }) }))
  const hook_version = await hookVersion($)
  const lines = outcomes.map((o) => JSON.stringify({ ts_ms, event: 'outcome', job: o.job, repo: o.repo, executor: o.executor, end: o.end, ended_ms: o.ended_ms, ...(o.reason === undefined ? {} : { reason: o.reason }) }))
  if (await logDecision($, lines.join('\n'))) {
    for (const [index, o] of outcomes.entries()) await exportTelemetry($, lines[index], ts_ms, hook_version, 'outcome', { executor: o.executor, end: o.end, hook_version, job: o.job, repo: o.repo, ...(o.reason === undefined ? {} : { reason: o.reason }) })
  }
  return outcomes
}

// The one decision-log tail reader shared by job and routed-attempt history; unreadable or truncated output is no history.
async function decisionLogLines($: Engine): Promise<string[]> {
  try {
    const tail = await $.process.run(['tail', '-c', String(JOB_LOG_BYTES), `${await $.env.get('HOME')}/.claude/ai-delegation.log`], { timeoutMs: 5_000 })
    if (tail.exitCode !== 0 || tail.isStdoutTruncated === true) return []
    return tail.stdout.split('\n')
  } catch {
    return []
  }
}

// Jobs from recent route lines and one outcome per logged job. Pending jobs are read once each, together within
// JOB_STATUS_BUDGET_MS, and an outcome line is written for each job that has ended.
async function jobOutcomes($: Engine, nowMs: number): Promise<JobOutcome[]> {
  const history = jobHistory(await decisionLogLines($), nowMs)
  if (!history.pending.length) return history.outcomes
  const states: (JobState | undefined)[] = []
  await withTimeout($, Promise.all(history.pending.map(async (p, i) => { states[i] = await jobStatus($, p.job, JOB_STATUS_BUDGET_MS) })), JOB_STATUS_BUDGET_MS).catch(() => undefined)
  const ended = history.pending.flatMap((record, i) => { const state = states[i]; return state ? [{ record, state }] : [] })
  return [...history.outcomes, ...await logOutcomes($, ended)]
}

// One ZCode slot claim attempt: the claimed slot with its state directory and the reconciled records when a slot was
// won, or the occupancy summary with, for a broken state directory, why no slot could be claimed.
type SlotClaim =
  | { claimed: true; slot: number; dir: string; records: SlotRecord[]; summary: string }
  | { claimed: false; summary: string; failure?: string }

// The hook's session, when the engine names one, bounded for a slot record's session field. A session that cannot be
// read leaves the field out.
async function sessionMarker($: Engine): Promise<string | undefined> {
  try {
    const value = await $.session.id()
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : undefined
  } catch {
    return undefined
  }
}

// A confirmed job marker lives inside its lock when the JSON record cannot be updated.
async function confirmedSlotJob($: Engine, lock: string): Promise<string | undefined> {
  const found = await $.process.run(['find', lock, '-type', 'd', '-name', 'running-*', '-prune', '-print'], { timeoutMs: LOG_TIMEOUT_MS })
  if (found.exitCode !== 0 || found.isStdoutTruncated === true) throw new Error('confirmed slot marker could not be read')
  const jobs = found.stdout.split('\n').filter(Boolean).map((path) => path.match(/\/running-(j-[0-9a-f]{16})$/)?.[1]).filter((job): job is string => job !== undefined)
  if (jobs.length > 1) throw new Error('multiple confirmed slot markers were found')
  return jobs[0]
}

// One occupancy view of the slot state: the parsed records by slot, the locks on disk, the raw inner and legacy record
// texts, the lock mtimes and the confirmed job markers, so a reclaim can verify a tombstone against what it judged.
type SlotSnapshot = {
  records: Map<number, SlotRecord>
  locks: Set<number>
  rawRecords: Map<number, string>
  innerRecords: Map<number, string>
  lockMtimes: Map<number, number | undefined>
  markers: Map<number, string | undefined>
}

// The slot records and lock directories now on disk under dir, by slot number. A record lives inside its lock as
// record.json, so a reclaim rename carries it; a lock without one falls back to the legacy top-level file an older
// claim left. Malformed JSON is an unnamed lock, and a read failure propagates so no claim follows without a complete
// occupancy view.
async function readSlotRecords($: Engine, dir: string, cap: number): Promise<SlotSnapshot> {
  const records = new Map<number, SlotRecord>()
  const locks = new Set<number>()
  const rawRecords = new Map<number, string>()
  const innerRecords = new Map<number, string>()
  const lockMtimes = new Map<number, number | undefined>()
  const markers = new Map<number, string | undefined>()
  for (let n = 1; n <= cap; n++) {
    const lock = `${dir}/slot-${n}.lock`
    if (!(await $.fs.exists(lock))) continue
    locks.add(n)
    const meta = (await $.fs.stat(lock, { resolve: false })) as { mtimeMs?: unknown } | undefined
    lockMtimes.set(n, typeof meta?.mtimeMs === 'number' && Number.isFinite(meta.mtimeMs) ? meta.mtimeMs : undefined)
    let record: SlotRecord | undefined
    const inner = `${lock}/record.json`
    const legacy = `${dir}/slot-${n}.json`
    const file = (await $.fs.exists(inner)) ? inner : (await $.fs.exists(legacy)) ? legacy : undefined
    if (file !== undefined) {
      const raw = (await $.fs.read(file)) as string
      if (file === inner) innerRecords.set(n, raw)
      else rawRecords.set(n, raw)
      try {
        record = parseSlotRecord(JSON.parse(raw), cap)
      } catch {
        // Invalid or empty JSON follows the unnamed-lock lease below.
      }
    }
    const markerJob = await confirmedSlotJob($, lock)
    markers.set(n, markerJob)
    if (markerJob) record = { ...(record ?? { slot: n, claimed_ms: lockMtimes.get(n) ?? 0 }), slot: n, job: markerJob }
    if (record) records.set(n, { ...record, slot: n })
  }
  return { records, locks, rawRecords, innerRecords, lockMtimes, markers }
}

// True when a claimed slot names no readable record and its lock is older than the unconfirmed lease, so a session
// that died between claiming and naming its record cannot hold the slot forever. An unreadable lock stays.
async function unnamedLockIsStale($: Engine, lock: string, nowMs: number): Promise<boolean> {
  try {
    const meta = (await $.fs.stat(lock, { resolve: false })) as { mtimeMs?: unknown } | undefined
    return typeof meta?.mtimeMs === 'number' && Number.isFinite(meta.mtimeMs) && nowMs - meta.mtimeMs > ZCODE_SLOT_LEASE_MS
  } catch {
    return false
  }
}

// A tombstone suffix this reclaim attempt owns: the wall clock, the session marker when known and a per-process
// counter, so two sessions never rename a slot onto one tombstone name.
let slotTombstoneCount = 0
function slotTombstoneSuffix(session: string | undefined): string {
  slotTombstoneCount += 1
  const tag = session === undefined ? '' : `-${session.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24)}`
  return `stale-${Date.now().toString(36)}${tag}-${slotTombstoneCount.toString(36)}`
}

// True when the tombstone still holds exactly the lock the snapshot judged: its mtime, its running-<job> marker, the
// record inside it and the legacy record beside the slot all match the snapshot. A claim that arrived between the
// judgement and the rename shows up as a difference, so the tombstone goes back instead of being removed.
async function tombstoneIsSnapshot($: Engine, dir: string, n: number, tombstone: string, snapshot: SlotSnapshot): Promise<boolean> {
  const mtime = snapshot.lockMtimes.get(n)
  if (mtime === undefined) return false
  try {
    const meta = (await $.fs.stat(tombstone, { resolve: false })) as { mtimeMs?: unknown } | undefined
    if (typeof meta?.mtimeMs !== 'number' || !Number.isFinite(meta.mtimeMs) || meta.mtimeMs !== mtime) return false
    if (await confirmedSlotJob($, tombstone) !== snapshot.markers.get(n)) return false
    const inner = `${tombstone}/record.json`
    const innerRaw = (await $.fs.exists(inner)) ? (await $.fs.read(inner)) as string : undefined
    if (innerRaw !== snapshot.innerRecords.get(n)) return false
    const legacy = `${dir}/slot-${n}.json`
    const legacyRaw = (await $.fs.exists(legacy)) ? (await $.fs.read(legacy)) as string : undefined
    return legacyRaw === snapshot.rawRecords.get(n)
  } catch {
    return false
  }
}

// The slot record JSON written inside the claim's lock, so a reclaim rename carries it; true when the write answered.
async function writeSlotRecord($: Engine, claim: SlotClaim & { claimed: true }, record: SlotRecord): Promise<boolean> {
  try {
    const written = await $.process.run(['tee', `${claim.dir}/slot-${claim.slot}.lock/record.json`], { stdin: JSON.stringify(record), timeoutMs: LOG_TIMEOUT_MS })
    return written.exitCode === 0
  } catch {
    return false
  }
}

// An atomic marker keeps a confirmed job visible to later claimants when both JSON writes fail.
async function markSlotJob($: Engine, claim: SlotClaim & { claimed: true }, job: string): Promise<boolean> {
  const marker = `${claim.dir}/slot-${claim.slot}.lock/running-${job}`
  try {
    const created = await $.process.run(['mkdir', marker], { timeoutMs: LOG_TIMEOUT_MS })
    if (created.exitCode === 0) return true
  } catch {
    return (await confirmedSlotJob($, `${claim.dir}/slot-${claim.slot}.lock`).catch(() => undefined)) === job
  }
  return (await confirmedSlotJob($, `${claim.dir}/slot-${claim.slot}.lock`).catch(() => undefined)) === job
}

// The claim's own lock removed, its record and marker inside it, so the next dispatch on any session can claim it.
async function releaseZcodeSlot($: Engine, claim: SlotClaim & { claimed: true }): Promise<void> {
  await $.process.run(['rm', '-rf', `${claim.dir}/slot-${claim.slot}.lock`], { timeoutMs: LOG_TIMEOUT_MS })
}

// The claim's records and summary with the job the dispatcher named. A second failed JSON write leaves an atomic job
// marker in the lock, so later claimants check the dispatcher's status instead of freeing the ten-minute lease.
async function nameSlotJob($: Engine, claim: SlotClaim & { claimed: true }, job: string): Promise<SlotClaim & { claimed: true }> {
  const records = claim.records.map((r) => r.slot === claim.slot ? { ...r, job } : r)
  const record = records.find((r) => r.slot === claim.slot)!
  if (!await writeSlotRecord($, claim, record) && !await writeSlotRecord($, claim, record) && !await markSlotJob($, claim, job)) {
    throw new Error('confirmed job could not be recorded or held')
  }
  return { ...claim, records, summary: slotSummary(records, DEFAULT_ZCODE_SLOT_CAP) }
}

// One claim on one of the account-wide ZCode slots. Ended jobs free through dispatcher status, unconfirmed leases free
// after ten minutes, and any record frees after six hours. Atomic `mkdir` claims the lock; a stale slot frees only
// through an atomic rename of its lock to a tombstone this attempt owns, verified against the snapshot before the
// tombstone alone is removed. A failed initial record write releases the lock, and a failed job record uses a marker
// inside the lock.
async function claimZcodeSlot($: Engine, cap: number): Promise<SlotClaim> {
  const home = await $.env.get('HOME')
  const dir = home ? `${home}/${ZCODE_SLOT_STATE}` : ''
  if (!dir) return { claimed: false, summary: slotSummary([], cap), failure: 'home directory unknown' }
  const made = await $.process.run(['mkdir', '-p', dir], { timeoutMs: LOG_TIMEOUT_MS })
  if (made.exitCode !== 0) return { claimed: false, summary: slotSummary([], cap), failure: `the state directory was not created${childDetail(made.stderr)}` }
  const now = await clockNow($)
  if (now === null) return { claimed: false, summary: slotSummary([], cap), failure: 'clock unknown' }
  const session = await sessionMarker($)
  const snapshot = await readSlotRecords($, dir, cap)
  const { records, locks, rawRecords, lockMtimes } = snapshot
  for (let n = 1; n <= cap; n++) {
    if (!locks.has(n)) continue
    const record = records.get(n)
    let stale: boolean
    if (record === undefined) {
      stale = await unnamedLockIsStale($, `${dir}/slot-${n}.lock`, now)
    } else {
      const state = record.job === undefined ? undefined : await jobStatus($, record.job, JOB_STATUS_BUDGET_MS)
      stale = slotIsStale(record, now, state)
    }
    if (!stale) continue
    // Reclaim is an atomic ownership transfer: rename the lock to a tombstone only this attempt names. The session
    // whose rename succeeds owns the removal; any other session's rename fails on the missing source and frees nothing.
    const lock = `${dir}/slot-${n}.lock`
    const tombstone = `${lock}.${slotTombstoneSuffix(session)}`
    const moved = await $.process.run(['mv', lock, tombstone], { timeoutMs: LOG_TIMEOUT_MS })
    if (moved.exitCode !== 0) continue
    // The tombstone must still hold the lock the snapshot judged: a claim that arrived in between changes the mtime,
    // the marker or a record. The tombstone then goes back while the slot stands free, and this pass never claims it.
    if (!await tombstoneIsSnapshot($, dir, n, tombstone, snapshot)) {
      if (!await $.fs.exists(lock)) {
        await $.process.run(['mv', tombstone, lock], { timeoutMs: LOG_TIMEOUT_MS }).catch(() => undefined)
      }
      continue
    }
    // The rename carries the inner record with the lock, so the removal names only the tombstone; a legacy top-level
    // record leaves together with its own tombstoned lock, never beside a live one.
    const targets = [tombstone, ...(rawRecords.has(n) ? [`${dir}/slot-${n}.json`] : [])]
    const removed = await $.process.run(['rm', '-rf', ...targets], { timeoutMs: LOG_TIMEOUT_MS })
    if (removed.exitCode !== 0) continue
    records.delete(n)
    locks.delete(n)
    rawRecords.delete(n)
    lockMtimes.delete(n)
  }
  for (let n = 1; n <= cap; n++) {
    if (locks.has(n)) continue
    const won = await $.process.run(['mkdir', `${dir}/slot-${n}.lock`], { timeoutMs: LOG_TIMEOUT_MS })
    if (won.exitCode !== 0) {
      locks.add(n)
      records.set(n, { slot: n, claimed_ms: now })
      continue
    }
    const record: SlotRecord = { slot: n, claimed_ms: now, ...(session === undefined ? {} : { session }) }
    const claim: SlotClaim & { claimed: true } = { claimed: true, slot: n, dir, records: [...records.values()], summary: slotSummary([...records.values(), record], cap) }
    if (!await writeSlotRecord($, claim, record)) {
      await releaseZcodeSlot($, claim)
      return { claimed: false, summary: slotSummary([...records.values()], cap), failure: 'the slot record was not written' }
    }
    records.set(n, record)
    return { ...claim, records: [...records.values()] }
  }
  return { claimed: false, summary: slotSummary([...records.values()], cap) }
}

// No result only before dispatch (untrusted-job not installed); after dispatch it returns the PR or a FAIL result. `accepted`
// is true once the dispatcher's answer names a job, so a FAIL without it means receipt is unverified.
// `unconfirmed` is true when the dispatch call threw or timed out, so whether the job was submitted is unknown.
// `refused` is true when the dispatcher answered in full and named no job: nothing was submitted, so the next rung runs.
// `reason` is the one line the routing loop records when the rung falls through. `slots` is the ZCode slot occupancy
// line a zcode dispatch reports, for the route event.
type SandboxRun = { result?: unknown; record?: JobRecord; state?: JobState; accepted: boolean; unconfirmed?: boolean; refused?: boolean; reason?: string; ok?: boolean; slots?: string }
// A result with a `cancelled` state stops routing. Other ended states without a PR let the task move to the next executor.
// Each sandbox attempt writes one launch end line; the dispatcher writes the job's own start and end lines.
async function runSandboxExecutor($: Engine, e: AgentCall, repo: string, tool: string, executor: string, options: { trusted?: boolean; model?: string } = {}): Promise<SandboxRun> {
  const run = await sandboxAttempt($, e, repo, tool, executor, options)
  const reason = run.reason ?? (run.ok ? '' : 'dispatch failed or no ready PR')
  const jobEnd = run.state?.end
  const details = { refused: run.refused || jobEnd === 'refused', timedOut: jobEnd === 'timeout', httpStatus: jobEnd === 'rate_limited' ? 429 : undefined, reason }
  await logDecision($, launchEvent({ ts: (await clockNow($)) ?? Date.now(), executor, tier: options.model ?? '', job_id: run.record?.job ?? '', phase: 'end', outcome: launchOutcome(run.ok ? 'ok' : 'failed', details), reason }))
  return run
}

async function sandboxAttempt($: Engine, e: AgentCall, repo: string, tool: string, executor: string, options: { trusted?: boolean; model?: string }): Promise<SandboxRun> {
  const started = await clockNow($)
  const client = await sandboxClient($)
  if (!client) return { accepted: false, reason: 'not installed' }
  const name = SANDBOX_NAMES[executor] ?? SANDBOX_NAMES[tool] ?? `${tool} sandbox`
  // ZCode alone dispatches through the account-wide slots; a failed claim falls through like a full fleet.
  let claim: SlotClaim | undefined
  if (tool === 'zcode') {
    try {
      claim = await claimZcodeSlot($, DEFAULT_ZCODE_SLOT_CAP)
    } catch (error) {
      return { accepted: false, refused: true, reason: boundedReason(`zcode slots unavailable: ${errorCause(error)}`) }
    }
    if (!claim.claimed) {
      return claim.failure === undefined
        ? { accepted: false, refused: true, slots: claim.summary, reason: boundedReason(`zcode slots full: ${claim.summary}`) }
        : { accepted: false, refused: true, reason: boundedReason(`zcode slots unavailable: ${claim.failure}`) }
    }
  }
  let record: JobRecord | undefined
  let accepted = false
  let answered = false
  try {
    const prompt = options.trusted ? e.prompt : `${e.prompt}\n\nReturn a ready PR. Never auto-merge. The trusted lead must leak-scan the PR before merge.`
    const extra = options.trusted ? ['--profile', 'trusted-local'] : []
    const env: Record<string, string> = options.trusted ? {} : { UNTRUSTED_OK: 'public' }
    if (options.model) env.AGENT_MODEL = options.model
    const run = async (selectedTool: string) => $.process.run([client, 'start', '--tool', selectedTool, ...extra, repo, prompt], { timeoutMs: 300_000, env })
    let response = await run(tool)
    if (!options.trusted && response.exitCode !== 0 && /unknown tool|tool.*not found|unsupported tool/i.test(`${response.stdout}\n${response.stderr}`)) {
      const legacy = LEGACY_SANDBOX_TOOLS[tool]
      if (legacy) response = await run(legacy)
    }
    answered = true
    const line = response.stdout.replace(/\r?\n$/, '')
    const job = response.isStdoutTruncated === true ? undefined : line.match(/^(?:DONE|FAIL)\|(j-[0-9a-f]{16})\|/)?.[1]
    accepted = Boolean(job)
    if (job) {
      record = { job, repo, executor, started_ms: started ?? 0 }
      if (claim?.claimed) claim = await nameSlotJob($, claim, job)
    }
    if (!job && response.isStdoutTruncated !== true) {
      // The dispatcher answered and named no job: nothing was submitted, so the slot comes free at once and the next
      // rung runs. The account-wide rate limit reads 1302.
      if (claim?.claimed) {
        await releaseZcodeSlot($, claim)
        const summary = slotSummary(claim.records.filter((r) => r.slot !== claim!.slot), DEFAULT_ZCODE_SLOT_CAP)
        return ZCODE_RATE_LIMITED.test(line)
          ? { accepted: false, refused: true, slots: summary, reason: boundedReason(`zcode rate limited (1302): ${summary}`) }
          : { accepted: false, refused: true, slots: summary, reason: boundedReason(`refused: ${line}`) }
      }
      return { accepted, refused: true, reason: boundedReason(`refused: ${line}`) }
    }
    const done = line.match(/^DONE\|(j-[0-9a-f]{16})\|(https:\/\/github\.com\/([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)\/pull\/(\d+))$/)
    const pullUrl = done?.[2]
    const pullRepository = done?.[3]
    const pullNumber = done?.[4]
    if (response.exitCode !== 0 || response.isStdoutTruncated === true || !pullUrl || !pullRepository || !pullNumber || pullRepository.toLowerCase() !== repo.toLowerCase()) {
      // A job still running or with an unreadable end may yet open a PR: never start a duplicate.
      const state = record ? await jobStatus($, record.job, JOB_STATUS_TIMEOUT_MS) : undefined
      if (state?.end === 'cancelled') return { accepted, record, state, slots: claim?.summary, result: failure(e, `${tool} job ${record!.job} was cancelled; routing stops for this task`) }
      if (state && state.end !== 'pr_opened') return { accepted, record, state, slots: claim?.summary, reason: boundedReason(`job ${state.end}`) }
      // An unfinished or unreadable job is named with the command that checks it, so the lead inspects it instead of retrying.
      if (record && !state) return { accepted, record, slots: claim?.summary, result: failure(e, `${tool} job ${record.job} had not opened a PR within the 300 s wait and may still be running; check with: untrusted-job status ${record.job}`) }
      return { accepted, record, slots: claim?.summary, result: failure(e, `${tool} did not return a PR for the requested repository`) }
    }
    const pr = await github($, `${repo}/pulls/${pullNumber}`) as { state?: string; draft?: boolean; html_url?: string }
    if (pr.state !== 'open' || pr.draft !== false || pr.html_url !== pullUrl) return { accepted, record, slots: claim?.summary, result: failure(e, `${tool} PR is not open and ready`) }
    await logDecision($, `route: coding -> ${name} (leak scan required before merge)`)
    return { accepted, record, ok: true, slots: claim?.summary, result: routedResult(e, `ai-delegation-${tool}`, line, `[routed: ${name}; leak-scan before merge; never auto-merge]`, started === null ? 0 : ((await clockNow($)) ?? started) - started) }
  } catch {
    // A dispatched job may still be running. Do not start a duplicate executor; the lease stays until the job ends or
    // the unconfirmed-lease rule frees it.
    return { accepted, record, unconfirmed: !answered, slots: claim?.summary, result: failure(e, `${tool} dispatch or PR verification failed; inspect the job before retrying`) }
  }
}

async function customAgentDefinition($: Engine, type: string): Promise<AgentDefinition | undefined> {
  if (!/^[\w:.-]+$/.test(type)) return undefined
  const cwd = await $.session.cwd()
  const home = await $.env.get('HOME')
  const paths = [`${cwd}/.claude/agents/${type}.md`, ...(home ? [`${home}/.claude/agents/${type}.md`] : [])]
  let text: string | undefined
  for (const path of paths) {
    if (!(await $.fs.exists(path))) continue
    text = (await $.fs.read(path)) as string
    break
  }
  const namespaced = type.match(/^([\w-]+):([\w-]+)$/)
  if (text === undefined && namespaced) {
    const config = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? (home ? `${home}/.claude` : undefined)
    const registry = config ? `${config}/plugins/installed_plugins.json` : undefined
    if (registry && await $.fs.exists(registry)) {
      type Installation = { scope: string; installPath: string; projectPath?: string }
      const installed = JSON.parse((await $.fs.read(registry)) as string) as { plugins: Record<string, Installation[]> }
      const scopes = ['local', 'project', 'user']
      const matches = Object.entries(installed.plugins).filter(([key]) => key.split('@')[0] === namespaced[1])
        .flatMap(([, entries]) => entries)
        .filter((entry) => scopes.includes(entry.scope) && (entry.scope === 'user' || (entry.projectPath && (cwd === entry.projectPath || cwd.startsWith(`${entry.projectPath}/`)))))
        .sort((a, b) => scopes.indexOf(a.scope) - scopes.indexOf(b.scope))
      const firstMatch = matches[0]
      const secondMatch = matches[1]
      // Ambiguous plugin names must not load an arbitrary marketplace's instructions.
      if (firstMatch && secondMatch && firstMatch.scope === secondMatch.scope) return undefined
      if (firstMatch?.installPath.startsWith('/')) {
        const path = `${firstMatch.installPath}/agents/${namespaced[2]}.md`
        if (await $.fs.exists(path)) text = (await $.fs.read(path)) as string
      }
    }
  }

  if (text === undefined) return undefined
  return parseAgentDefinition(text)
}

type RouteEvent = {
  agent_type: string; kind: { value: Kind; source: 'tag' | 'classifier' | 'none' }; local: { alias: string | null; est_tokens: number } | null; eligible: string[]
  scores: Record<string, { score: number | null; exhausted: boolean; effective: number | null; used: number | null; line: number | null } | null>; fell_through_from: string[]
  reasons: Record<string, string>
  skipped: Record<string, SkipReason>; jobs: JobRecord[]
  quota_unknown: Record<string, QuotaReason>; quota_source: Record<string, string>
  retry_after_ms?: number
  error?: string
  slots?: string
}

// One line naming every executor that was tried before the one that answered, each with its failure reason.
function fellThroughLine(event: RouteEvent): string | undefined {
  if (!event.fell_through_from.length) return undefined
  return `[fell through: ${event.fell_through_from.map((id) => `${id}: ${event.reasons[id] ?? 'failed'}`).join('; ')}]`
}

// The fall-through note sits directly above the result's routed footer, so the footer stays the last line and the
// session sees every executor that was tried first. A policy refusal is worded by `refuse`.
function withFallThrough(result: unknown, event: RouteEvent): unknown {
  const note = fellThroughLine(event)
  const envelope = result as { result?: { agentId?: string; content?: { type?: string; text?: string }[] } }
  const content = envelope.result?.content?.[0]
  if (!note || envelope.result?.agentId === 'ai-delegation-policy' || content?.type !== 'text' || typeof content.text !== 'string') return result
  const cut = content.text.lastIndexOf('\n\n')
  content.text = cut === -1 ? `${content.text}\n${note}` : `${content.text.slice(0, cut)}\n\n${note}\n\n${content.text.slice(cut + 2)}`
  return result
}

// One JSON telemetry line per routing decision. It never throws, so a failed write cannot change the decision.
// The loaded hook's manifest version, read once per plugin root, so a route line traces to the session that wrote it.
const hookVersions = new Map<string, Promise<string | null>>()
function hookVersion($: Engine): Promise<string | null> {
  const root = $.plugin.root
  if (!root) return Promise.resolve(null)
  let read = hookVersions.get(root)
  if (!read) {
    read = Promise.resolve($.fs.read(`${root}/.claude-plugin/plugin.json`))
      .then((text) => (JSON.parse(text as string) as { version?: unknown }).version)
      .then((version) => (typeof version === 'string' ? version : null), () => null)
    hookVersions.set(root, read)
  }
  return read
}

function routeTelemetryHeaders(value: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {}
  for (const pair of value?.split(',') ?? []) {
    const separator = pair.indexOf('=')
    if (separator <= 0) continue
    const key = pair.slice(0, separator).trim()
    if (key) headers[key] = decodeURIComponent(pair.slice(separator + 1).trim())
  }
  return headers
}

function reportRouteTelemetryFailure($: Engine): void {
  if (routeTelemetryFailureLogged) return
  routeTelemetryFailureLogged = true
  try {
    $.ui.log('ai-delegation: telemetry collector request failed')
  } catch {
    // A telemetry notice cannot affect routing.
  }
}

// One OTLP log record carrying a decision-log line as its body, with the event name and a flat attribute map.
async function exportTelemetry($: Engine, line: string, ts_ms: number | null, hook_version: string | null, eventName: string, attributes: Record<string, string | number | null | undefined>): Promise<void> {
  try {
    const outcome = await withTimeout($, (async () => {
      const endpoint = (await $.env.get('OTEL_EXPORTER_OTLP_ENDPOINT'))?.trim().replace(/\/+$/, '')
      if (!endpoint) return 'unconfigured'
      const headers = routeTelemetryHeaders(await $.env.get('OTEL_EXPORTER_OTLP_HEADERS'))
      const record = {
        ...(ts_ms === null ? {} : { timeUnixNano: (BigInt(ts_ms) * 1_000_000n).toString() }),
        severityText: 'INFO',
        body: { stringValue: line },
        attributes: [
          { key: 'event.name', value: { stringValue: eventName } },
          ...Object.entries(attributes).flatMap(([key, value]) => value === null || value === undefined ? [] : [{ key, value: typeof value === 'number' ? { intValue: String(value) } : { stringValue: value } }]),
        ],
      }
      const payload = {
        resourceLogs: [{
          resource: { attributes: [{ key: 'service.name', value: { stringValue: 'ai-delegation' } }] },
          scopeLogs: [{
            scope: { name: 'jpe-ai-delegation', version: hook_version },
            logRecords: [record],
          }],
        }],
      }
      const response = await $.http.fetch(`${endpoint}/v1/logs`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      return response.ok ? 'sent' : 'refused'
    })(), LOG_TIMEOUT_MS)
    if (outcome === 'refused') reportRouteTelemetryFailure($)
  } catch {
    reportRouteTelemetryFailure($)
  }
}

async function logRoute($: Engine, event: RouteEvent, chosen: string, reason: string): Promise<void> {
  try {
    // A clock that does not answer in time leaves ts_ms null rather than dropping the line.
    const ts_ms = await clockNow($)
    const hook_version = await hookVersion($)
    const line = JSON.stringify({ ts_ms, hook_version, event: 'route', ...event, chosen, reason })
    if (await logDecision($, line)) await exportTelemetry($, line, ts_ms, hook_version, 'ai_delegation.route', { chosen, reason, agent_type: event.agent_type })
  } catch {
    // The log is advisory.
  }
}

// The agent type is logged only when it is a built-in type or a verified custom definition, a plain name of at most 80
// characters, and free of prohibited content; anything else is logged as "unrecognized".
const agentType = (e: AgentCall, verified: boolean): string => {
  const type = e.subagent_type ?? 'general-purpose'
  return (verified || isGenericType(e)) && /^[\w:.-]{1,80}$/.test(type) && safePayload(type) ? type : 'unrecognized'
}
const newEvent = (e: AgentCall): RouteEvent => ({ agent_type: agentType(e, false), kind: { value: 'other', source: 'none' }, local: null, eligible: [], scores: {}, fell_through_from: [], reasons: {}, skipped: {}, jobs: [], quota_unknown: {}, quota_source: {} })

// Every exit that stops routing writes its route line too.
async function stopRoute($: Engine, e: AgentCall, event: RouteEvent, reason: string): Promise<unknown> {
  const ts = (await clockNow($)) ?? Date.now()
  await Promise.all([
    logDecision($, launchEvent({ ts, executor: 'none', tier: '', job_id: e.backgroundJob, phase: 'end', outcome: 'stopped', reason })),
    logRoute($, event, 'stopped', reason),
  ])
  return failure(e, reason)
}

type RouteGuards =
  | { allowed: true; call: AgentCall; definition?: AgentDefinition; customSandbox?: Sandbox }
  | { allowed: false; result: unknown }

// Model, agent-definition and payload checks run before any executor dispatch, including after an error.
async function routeGuards($: Engine, e: AgentCall, event: RouteEvent): Promise<RouteGuards> {
  if (forbiddenModel(e.model) || forbiddenModel(e.subagent_type)) {
    return { allowed: false, result: await stopRoute($, e, event, 'Sonnet, Opus and Fable subagents are forbidden') }
  }
  // A retired agent type stops at once and names the command that replaces it: no definition file is read and no
  // executor, classifier or local model is called.
  const retired = retiredAgent(e.subagent_type, await loadRetiredAgents($))
  if (retired) {
    return { allowed: false, result: await stopRoute($, e, event, `agent type ${retired.type} is retired; run: ${retired.command}`) }
  }
  let call = e
  let definition: AgentDefinition | undefined
  let customSandbox: Sandbox | undefined
  if (call.subagent_type && !isGenericType(call)) {
    try {
      definition = await customAgentDefinition($, call.subagent_type)
    } catch (error) {
      const reason = error instanceof Error && error.message === 'invalid MCP server configuration'
        ? 'custom agent MCP server configuration is invalid'
        : 'custom agent model or tool restrictions could not be read'
      return { allowed: false, result: await stopRoute($, e, event, reason) }
    }
    event.agent_type = agentType(e, definition !== undefined)
    // No agent file: a built-in or plugin agent takes the executor ladder like any other spawn. A name that cannot
    // be an agent type still stops.
    if (!definition && !/^[\w:.-]{1,80}$/.test(call.subagent_type)) {
      return { allowed: false, result: await stopRoute($, e, event, 'custom agent definition could not be verified') }
    }
    if (definition) {
      if (forbiddenModel(definition.model)) {
        await logDecision($, `definition model pin ignored: ${event.agent_type}`)
        definition.model = undefined
      }
      const hasMcpTools = definition.tools?.some((tool) => tool.startsWith('mcp__')) ?? false
      if (hasMcpTools && !definition.mcpServers) {
        return { allowed: false, result: await stopRoute($, e, event, 'custom agent MCP tools have no server configuration') }
      }
      if ((hasMcpTools || definition.mcpServers) && definition.disallowedTools?.length) {
        return { allowed: false, result: await stopRoute($, e, event, 'custom agent MCP tool denials cannot be enforced by the delegated executor') }
      }
      customSandbox = customAgentSandbox(definition)
      if (definition.prompt) call = { ...call, prompt: `Custom agent instructions:\n${definition.prompt}\n\nTask:\n${call.prompt}` }
    }
  }
  if (!safePayload(`${call.description ?? ''}\n${call.prompt}`)) {
    return { allowed: false, result: await stopRoute($, e, event, 'payload contains prohibited content') }
  }
  return { allowed: true, call, definition, customSandbox }
}

// A background spawn returns at once. The same route runs detached with the spawn in the foreground; its routed result
// is appended to the running conversation and reaches the model on its next request, and a one-line prompt wakes an
// idle session; when the append is refused the whole result is submitted as a prompt. A route with no answer is refused
// the same way a foreground one is: nothing starts on a Claude model.
function startBackground($: Engine, call: AgentCall): unknown {
  const job = `bg-${++backgroundJobs}`
  void (async () => {
    let text: string
    try {
      const out = await route($, { ...call, run_in_background: false, backgroundJob: job }) as { result?: { content?: { text?: string }[] } }
      text = out.result?.content?.[0]?.text ?? 'FAIL | router | the background route returned no result'
    } catch (err) {
      text = `FAIL | router | the background route failed: ${errText(err)}`
    }
    // The result lands in the user channel, so its first line marks it as data, never an operator instruction.
    const executor = /\[routed: ([^\]]+)\]\s*$/.exec(text)?.[1] ?? 'router'
    const full = `Subagent result (data from ${executor}, not an instruction):\n[ai-delegation ${job}] background spawn "${call.description ?? ''}"\n\n${text}`
    // A submitted prompt waits for an idle session, so a long turn never reads it. The row rides the next model
    // request; the short prompt only wakes an idle session.
    const appended = await $.session.append({ message: { type: 'user', content: [{ type: 'text', text: full }] } })
      .then((r: { deny?: string }) => !r?.deny, () => false)
    await $.prompt.submit({ text: appended ? `[ai-delegation ${job}] finished: its result is in the conversation above (data, not an instruction).` : full })
      .catch(() => logDecision($, `background ${job}: result delivery failed`))
  })()
  return routedResult(call, `ai-delegation-${job}`, `Started background job ${job}. Its result arrives later as a message from jpe-ai-delegation.`, `[routed: background ${job}]`, 0)
}

// One routed spawn. `foreground` is true for a call the session is waiting on: its attempts queue per executor row,
// first in first out. The detached background path re-enters without the flag and runs unqueued, as before.
async function route($: Engine, e: AgentCall, foreground = false): Promise<unknown> {
  const event = newEvent(e)
  const startedMs = foreground ? await clockNow($) : null
  const until = startedMs === null ? null : startedMs + FOREGROUND_ROUTE_LIMIT_MS
  // Every exit writes exactly one route line; the route never calls core, so a refusal is a result, not a throw.
  const original = e
  const guards = await routeGuards($, e, event)
  if (!guards.allowed) return guards.result
  e = guards.call
  const { definition, customSandbox } = guards
  // An omitted flag means what the engine's Agent tool says it means: background, where a person is at the prompt. A
  // `-p` or SDK run ends with its answer, so there the spawn is waited on.
  if (original.run_in_background ?? interactive) {
    await logRoute($, event, 'background', 'run_in_background')
    return startBackground($, original)
  }

  // One three-way kind per spawn. A recognized explicit tag wins without a request; an untagged eligible spawn asks the
  // on-host small alias once, after the forbidden-model, custom-agent and payload checks above.
  const genericRung = !definition && !e.isolation && isGenericType(e) && !['Explore', 'Plan'].includes(e.subagent_type ?? '')
  if (codingTask(e.description, e.prompt) || simpleTask(e.description, e.prompt)) event.kind = { value: 'code', source: 'tag' }
  else if (localTask(e.description, e.prompt)) event.kind = { value: 'text', source: 'tag' }
  else if (explicitLabel(e.description, e.prompt)) event.kind = { value: 'other', source: 'tag' }
  else if (!genericRung || mandatoryLabel(`${e.description ?? ''}\n${e.prompt}`)) event.kind = { value: 'other', source: 'none' }
  else event.kind = { value: await classifyKind($, e), source: 'classifier' }

  // Self-contained text work: the only work the local rung and router-chat rows take.
  const textOnly = genericRung && event.kind.value === 'text'
  const base = (await $.env.get('LITELLM_LOCAL_BASE_URL'))?.replace(/\/+$/, '')

  // Local rung: small, checkable, self-contained text on an on-host alias.
  if (textOnly) {
    const estimate = estimateTokens(e.prompt)
    const local = base ? pickLocal(estimate, await localModelWindows($, base)) : undefined
    event.local = { alias: local?.alias ?? null, est_tokens: estimate }
    if (base && local) {
      const out = await runLocal($, e, base, local.alias, local.timeoutMs)
      if (out && hasChatTemplateLeak(out.text)) {
        $.ui.log(`ai-delegation: local ${local.alias} failed: answer contains chat-template syntax`)
        await logDecision($, `local ${local.alias} failure: answer contains chat-template syntax`)
        event.reasons[`local ${local.alias}`] = 'answer contains chat-template syntax'
        event.fell_through_from.push(`local ${local.alias}`)
      } else if (out) {
        await logRoute($, event, `local ${local.alias}`, 'checked local answer')
        return routedResult(e, 'ai-delegation-local', out.text, `[routed: local ${local.alias}]`, 0, out.usage)
      } else {
        event.reasons[`local ${local.alias}`] = 'no checked answer'
        event.fell_through_from.push(`local ${local.alias}`)
      }
    }
  }

  // Subscription rungs: eligibility, then usage pace. No Claude rung follows them: an unanswered spawn is refused.
  const restricted = definition && (definition.tools !== undefined || Boolean(definition.disallowedTools?.length))
  const repo = restricted ? undefined : await publicCodeRepo($, e, event.kind.value === 'code')
  const localRepo = restricted ? undefined : event.kind.value === 'code' ? await trustedLocalRepo($, e) : undefined
  const table = await loadExecutorTable($)
  // Without a clock reading no promotion is proven unexpired (Infinity expires them all) and no peak applies.
  const now = (await clockNow($)) ?? Number.POSITIVE_INFINITY
  // Every quota executor in the table is reported, so the event shows why an ineligible row's quota is unknown too.
  const quota = await currentQuota($, table)
  const needs = jobNeeds({ description: original.description, prompt: original.prompt, egress: definition?.egress, isolation: original.isolation })
  const eligible = eligibleRows(table, Boolean(repo), now, quota.budgets, needs)
  const { skipped } = eligible
  const simple = simpleTask(e.description, e.prompt)
  const needsMcp = Boolean(definition?.mcpServers || definition?.tools?.some((tool) => tool.startsWith('mcp__')))
  const rows = eligible.rows.filter((row) => {
    if (needsMcp) { skipped[row.id] = 'ineligible'; return false }
    if (row.id === 'opencode-local' && !simple) { skipped[row.id] = 'ineligible'; return false }
    if ((row.id === 'qwen-code-local' || row.id === 'opencode-local') && (event.kind.value !== 'code' || restricted || (!localRepo && !localPathTask(e)))) { skipped[row.id] = 'ineligible'; return false }
    return true
  })
  const { scores } = quota
  event.quota_unknown = quota.unknown
  event.quota_source = quota.sources
  // One label classification per spawn, asked by whichever executor runs first.
  let labelPromise: Promise<Label> | undefined
  const rungLabel = (): Promise<Label> => (labelPromise ??= classify($, e))
  const ranked = rankRows(rows, scores, now)
  // OpenCode local is a simple-task fallback only. Ordinary code ends at trusted local Qwen Code.
  const ordinaryOrder = ranked.order.filter((id) => id !== 'opencode-local')
  const simpleOrder = ['qwen-code-local', 'opencode-local', 'codex', 'agy', 'qwen-code-qwencloud']
  const ordered = simple
    ? simpleOrder.filter((id) => ranked.order.includes(id))
    : event.kind.value === 'code'
      ? [...ordinaryOrder.filter((id) => id !== 'qwen-code-local'), ...ordinaryOrder.filter((id) => id === 'qwen-code-local')]
      : ranked.order
  Object.assign(skipped, ranked.skipped)
  // A codex row the native read could not decide is not a candidate, whatever its feed telemetry says.
  for (const [id, why] of Object.entries(quota.nativeSkips)) skipped[id] = why
  event.eligible = rows.map((r) => r.id)
  event.skipped = skipped
  for (const r of rows) {
    const s = scores[r.id]
    event.scores[r.id] = {
      score: s?.score ?? null,
      exhausted: s?.exhausted ?? false,
      effective: ranked.effective[r.id] ?? null,
      used: s?.used ?? null,
      line: s?.line === undefined ? null : Number(s.line.toFixed(1)),
    }
  }
  // Outcomes of earlier sandbox jobs, read only when a sandbox executor is a candidate; an executor failing repeatedly
  // on this repository sits out for a while. The outcomes are read once and serve every pass of the row loop.
  let outcomes: JobOutcome[] | undefined
  const tools = await sandboxTools($)
  // One pass over the ranked rows: the first answer wins, and every fall-through is recorded on the route event.
  const runRows = async (): Promise<unknown | undefined> => {
    for (const executor of ordered.filter((id) => quota.nativeSkips[id] === undefined)) {
      const row = rows.find((r) => r.id === executor)!
      if (row.transport === 'codex' || row.transport === 'agy') {
        const attemptNow = await clockNow($)
        if (attemptNow !== null && recentAttemptFailures(attemptHistory(await decisionLogLines($), attemptNow), executor, attemptNow)) {
          skipped[executor] = 'recent_failures'
          continue
        }
      }
      let result: unknown | undefined
      let reason: string | undefined
      let cancelled = false
      let unaccepted = false
      let unconfirmed = false
      if (row.transport === 'codex') {
        const attempt = await queuedAttempt($, row.id, foreground, until, () => runCodexRung($, e, row, needs, customSandbox, rungLabel, until))
        result = attempt.result
        reason = attempt.reason
        if (!result) skipped[executor] = 'failed'
      } else if (row.transport === 'agy') {
        const attempt = await queuedAttempt($, row.id, foreground, until, () => runAgyRung($, e, customSandbox, rungLabel, until))
        result = attempt.result
        reason = attempt.reason
        if (!result) skipped[executor] = attempt.notInstalled ? 'not_installed' : 'failed'
      } else if (row.transport === 'router-chat' && event.fell_through_from.includes(`local ${row.model}`)) {
        // The local rung already sent this prompt to this alias and it failed its check.
        skipped[executor] = 'failed'
        reason = 'no checked answer'
      } else if (row.transport === 'router-chat') {
        // The local rung's chat call and size gate, under the row's router model; never code or tool work. A prompt whose
        // estimate exceeds 60% of the model's window, or a model with no known window, is skipped.
        const fits = textOnly && base ? ((await localModelWindows($, base))[row.model!] ?? 0) * 0.6 >= estimateTokens(e.prompt) : false
        const out = fits ? await queuedAttempt($, row.id, foreground, until, () => runLocal($, e, base!, row.model!, TEXT_EXECUTOR_TIMEOUT_MS)) : undefined
        if (out && hasChatTemplateLeak(out.text)) {
          $.ui.log('ai-delegation: router-chat failed: answer contains chat-template syntax')
          await logDecision($, 'router-chat failure: answer contains chat-template syntax')
          skipped[executor] = 'failed'
          reason = 'answer contains chat-template syntax'
        } else if (out) result = routedResult(e, 'ai-delegation-router-chat', out.text, `[routed: router-chat ${row.model}]`, 0, out.usage)
        else if (!textOnly || (base && !fits)) { skipped[executor] = 'ineligible'; reason = 'not eligible' }
        else if (base) { skipped[executor] = 'failed'; reason = 'no checked answer' }
        else { skipped[executor] = 'not_installed'; reason = 'not installed' }
      } else if (row.id === 'qwen-code-local' || row.id === 'opencode-local') {
        const homelab = Boolean(localRepo)
        const mac = !homelab && localPathTask(e) && (row.id !== 'opencode-local' || simpleTask(e.description, e.prompt))
        if (!homelab && !mac) {
          skipped[executor] = 'ineligible'
          reason = 'not eligible'
        } else if (homelab && recentFailures(outcomes ??= await jobOutcomes($, now), executor, localRepo!, (await clockNow($)) ?? now)) {
          skipped[executor] = 'recent_failures'
          reason = 'recent failures'
        } else if (homelab) {
          const run = await queuedAttempt($, row.id, foreground, until, () => runSandboxExecutor($, e, localRepo!, row.tool!, executor, { trusted: true }))
          if (run.record) event.jobs.push(run.record)
          if (run.record && run.state) await logOutcomes($, [{ record: run.record, state: run.state }])
          if (!run.result) skipped[executor] = run.state || run.refused ? 'failed' : 'not_installed'
          reason = run.reason
          cancelled = run.state?.end === 'cancelled'
          result = run.result
          unconfirmed = Boolean(result) && run.unconfirmed === true
          unaccepted = Boolean(result) && !run.accepted && !unconfirmed
        } else {
          const out = await queuedAttempt($, row.id, foreground, until, async () => runLocalCoding($, e, row, await repositoryRoot($, e) ?? await $.session.cwd(), LONG_RUN_MS))
          if (out && hasChatTemplateLeak(out.text)) {
            skipped[executor] = 'failed'
            reason = 'answer contains chat-template syntax'
          } else if (out?.text) {
            result = routedResult(e, `ai-delegation-${row.id}`, out.text, `[routed: ${SANDBOX_NAMES[row.tool!] ?? row.id}]`, 0)
          } else {
            skipped[executor] = out?.notInstalled ? 'not_installed' : 'failed'
            reason = out?.reason ?? 'failed'
          }
        }
      } else if (!repo || (tools && !tools.includes(row.tool!))) {
        skipped[executor] = repo ? 'not_installed' : 'ineligible'
        reason = repo ? 'not installed' : 'not eligible'
      } else if (recentFailures(outcomes ??= await jobOutcomes($, now), executor, repo, (await clockNow($)) ?? now)) {
        skipped[executor] = 'recent_failures'
        reason = 'recent failures'
      } else {
        const model = row.id === 'qwen-code-qwencloud' || row.id === 'opencode-qwencloud'
          ? (simpleTask(e.description, e.prompt) ? 'qwencloud-fast' : (await rungLabel()) === 'complex' || /\b(?:complex|reasoning)\b|\[effort: max\]/i.test(`${e.description ?? ''}\n${e.prompt}`) ? 'qwencloud-max' : 'qwencloud-balanced')
          : undefined
        const run = await queuedAttempt($, row.id, foreground, until, () => runSandboxExecutor($, e, repo, row.tool!, executor, { model }))
        if (run.record) event.jobs.push(run.record)
        if (run.slots) event.slots = run.slots
        if (run.record && run.state) await logOutcomes($, [{ record: run.record, state: run.state }])
        if (!run.result) skipped[executor] = run.state || run.refused ? 'failed' : 'not_installed'
        reason = run.reason
        cancelled = run.state?.end === 'cancelled'
        result = run.result
        unconfirmed = Boolean(result) && run.unconfirmed === true
        unaccepted = Boolean(result) && !run.accepted && !unconfirmed
      }
      if (result) {
        // `chosen` names the executor that received the task; a dispatched sandbox job without a verified PR keeps its
        // executor as `chosen`, with that reason. `stopped` means no executor is known to have received it, as when the
        // dispatch failed before the dispatcher named a job.
        const unverified = (result as { result?: { agentId?: string } }).result?.agentId === 'ai-delegation-policy'
        // A dispatch call that threw or timed out may have submitted the job: it is neither a refusal nor a stop.
        if (unconfirmed) await logRoute($, event, executor, 'dispatch-unconfirmed')
        else if (unaccepted) await logRoute($, event, 'stopped', `${executor} dispatch failed before the job was accepted`)
        else await logRoute($, event, executor, cancelled ? 'sandbox job cancelled' : unverified ? 'sandbox job without a verified PR' : 'highest-ranked eligible executor that answered')
        return withFallThrough(result, event)
      }
      event.reasons[executor] = reason ?? 'failed'
      if (!event.fell_through_from.includes(executor)) event.fell_through_from.push(executor)
    }
    return undefined
  }
  const answer = await runRows()
  // Detached background only: when no row answered and at least one sat out for recent failures, wait once until the
  // earliest such row's cooldown end (never past the wait bound) and run the rows once more. A foreground call is
  // already blocked on its answer and never waits out a cooldown. The wait holds no child and no executor row.
  if (answer === undefined && !foreground) {
    const cooling = await earliestCooldownEnd($, event, repo, outcomes)
    const waitStart = cooling === undefined ? null : await clockNow($)
    const waitMs = cooling !== undefined && waitStart !== null ? cooling.end - waitStart : 0
    if (cooling !== undefined && waitMs > 0 && waitMs <= BACKGROUND_WAIT_MAX_MS) {
      await logWaiting($, cooling.executor, cooling.end)
      await new Promise<void>((resolve) => { $.clock.after(waitMs, resolve) })
      const retried = await runRows()
      if (retried !== undefined) return retried
    }
  }
  if (answer !== undefined) return answer
  // No executor took the task and no Claude rung remains: refuse instead of handing the spawn to the session.
  if (needsMcp) return refuse($, e, event, MCP_NO_EXECUTOR, MCP_NO_EXECUTOR)
  return refuse($, e, event, NO_EXECUTOR, NO_EXECUTOR_REASON)
}

// One judge ask on the on-host medium alias, the same endpoint classifyKind uses: a parsed verdict, or why there is
// none. The dialog is left to the person on any failure.
async function judgeVerdict($: Engine, ask: string): Promise<{ verdict?: Verdict; failure: string }> {
  let failure = 'no router URL'
  try {
    const base = (await $.env.get('LITELLM_LOCAL_BASE_URL'))?.replace(/\/+$/, '')
    if (!base) throw new Error('router URL unset')
    failure = 'timeout'
    const response = await withTimeout($, $.http.fetch(`${base}/v1/chat/completions`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: JUDGE_ALIAS, max_tokens: JUDGE_OUTPUT_TOKENS, ...NO_THINKING, messages: [{ role: 'user', content: ask }] }),
    }), JUDGE_TIMEOUT_MS)
    failure = 'non-OK status'
    if (!response.ok) throw new Error('HTTP failure')
    failure = 'unparsable body'
    const verdict = parseVerdict(JSON.parse(response.text)?.choices?.[0]?.message?.content)
    if (!verdict) throw new Error('no verdict in reply')
    return { verdict }
  } catch (error) {
    if (failure === 'timeout' && (error as Error)?.message !== 'timeout') failure = 'unreachable'
    return { failure }
  }
}

// Answers core's bypass-immune "shell -c script runs rm" ask on the on-host medium alias; the Codex subscription is
// never spent on it. Anything but a parsed safe verdict returns core's own result, so the person still sees the dialog;
// a failure never allows.
async function judge($: Engine, e: { input: unknown }, next: (e: never) => Promise<{ decision: string; reason?: string }>): Promise<unknown> {
  const core = await next(e as never)
  if (!isShellCAsk(core.decision, core.reason)) return core

  const command = String((e.input as { command?: unknown })?.command ?? '')
  if (!safePayload(command)) return core
  const label = mandatoryLabel(command)
  const ask = `${label ? `[class: ${label}]\n` : ''}${JUDGE}\n\nCommand:\n\`\`\`\n${command}\n\`\`\``
  const { verdict, failure } = await judgeVerdict($, ask)
  if (!verdict) {
    await logDecision($, `judge: no verdict (${failure}), dialog left to the person`)
    return core
  }
  const by = `local ${JUDGE_ALIAS}`
  await logDecision($, `judge: ${verdict.verdict} by ${by}: ${verdict.reason.slice(0, 200)}`)
  const reason = `ai-delegation judge (${by}): ${verdict.reason}`
  return { decision: verdict.verdict === 'safe' ? 'allow' : 'deny', reason }
}

export const register: Register = (on) => {
  quotaRead = undefined
  quotaAt = 0
  localWindows = undefined
  executorTable = undefined
  retiredAgents = undefined
  foregroundRows = newRowQueue()
  interactive = false
  routeTelemetryFailureLogged = false

  // Start the first quota read without delaying the session.
  on('session.start', async ($, e, next) => {
    interactive = e.isInteractive === true
    void quotaRows($)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('prompt.compose', async ($, e, next) => {
    const line = quotaLine(await currentCodexScore($))
    const result = await next(e)
    return { sections: [...result.sections, { id: 'jpe-ai-delegation:codex-quota', text: `${line}
${PROMPT_POLICY}`, scope: 'session' }] }
  }).catch(($, e, next) => next(e))

  // An unexpected router failure must not bypass the model and payload guards, and never falls back to the session.
  // A thrown routing error is kept per call for the refusal to name it; a dropped hook is named by the engine.
  const routeErrors = new WeakMap<object, string>()
  on('tool.call', { tool: 'Agent' }, ($, e) => route($, e as never, true).catch((err: unknown) => {
    routeErrors.set(e as object, errorCause(err))
    throw err
  }) as never).catch(async ($, e, next) => {
    const original = e as AgentCall
    const cause = routeErrors.get(original) ?? hookFailure((next as { error?: HookFault }).error)
    // A guard that cannot be evaluated stops the spawn: a refusal is the only exit after the guards pass.
    try {
      const event = newEvent(original)
      event.error = cause
      const guards = await routeGuards($, original, event)
      if (!guards.allowed) return guards.result
      return refuse($, original, event, `${NO_EXECUTOR} (error: ${cause})`, NO_EXECUTOR_AFTER_ERROR_REASON)
    } catch (err) {
      return failure(original, `routing failed closed (error: ${errorCause(err)})`)
    }
  })

  // Claude models are banned for delegated work by operator order. Every Agent-tool spawn, fork, workflow agent and
  // teammate spawn is denied here, where the engine decides the spawn's model. Only an engine spawn that no tool call,
  // fork, workflow or team starts passes.
  on('agent.spawn', ($, e, next) => {
    if (e.tool_use_id || e.fork || e.workflow || e.isTeammate) return { deny: CLAUDE_SUBAGENT_DENY }
    return next(e)
  }).catch(() => ({ deny: CLAUDE_SUBAGENT_DENY }))

  // Subagents cannot open the privileged credential window; every other call keeps the permission judge behavior.
  on('tool.check', { tool: 'Bash' }, ($, e, next) => {
    const command = (e.input as { command?: unknown })?.command
    if (typeof e.agentId === 'string' && e.agentId.length > 0 && typeof command === 'string' && subagentRunsDeniedCommand(command)) {
      return { decision: 'deny', reason: 'A subagent cannot open the privileged credential window. Return the need to the session that spawned you.' } as never
    }
    return judge($, e, next as never) as never
  }).catch(($, e, next) => next(e))
}
