import type { Performance } from './performance'
import type { RenderedPerformanceFrame } from './performanceRendering'
import { cancelDirectorSession, createDirectorSession, DirectorApiError, sendDirectorTurn, type DirectorResponse, type DirectorSessionRequest, type DirectorToolCall, type DirectorToolResult } from './director'
import { DirectorToolExecutor, type DirectorFinish, type DirectorToolContext, type DirectorToolExecution } from './directorTools'

export interface DirectorRunnerApi {
  create(request: DirectorSessionRequest, signal?: AbortSignal): Promise<DirectorResponse>
  turn(sessionId: string, results: DirectorToolResult[], signal?: AbortSignal): Promise<DirectorResponse>
  cancel(sessionId: string): Promise<void>
}

export interface DirectorSnapshot {
  phase: 'idle' | 'starting' | 'working' | 'rendering' | 'complete' | 'error' | 'cancelled'
  progressLabel: string
  response: DirectorResponse | null
  candidate: Performance | null
  frames: RenderedPerformanceFrame[]
  finish: DirectorFinish | null
  error: string
  errorCode: string
  canRetry: boolean
}

interface DirectorExecutor {
  execute(call: DirectorToolCall): Promise<DirectorToolExecution>
}

export interface DirectorRunnerOptions {
  request: DirectorSessionRequest
  toolContext: Omit<DirectorToolContext, 'signal' | 'onCandidateValidated' | 'onFramesRendered' | 'onFinish'>
  api?: DirectorRunnerApi
  createExecutor?: (context: DirectorToolContext) => DirectorExecutor
  onChange(snapshot: DirectorSnapshot): void
}

const defaultApi: DirectorRunnerApi = { create: createDirectorSession, turn: sendDirectorTurn, cancel: cancelDirectorSession }
const RETRYABLE_CODES = new Set(['provider_network', 'provider_timeout', 'provider_unavailable', 'provider_malformed_response', 'provider_truncated', 'provider_workflow_violation', 'provider_rate_limit', 'request_failed', 'invalid_response'])
const TOOL_LABELS: Record<string, string> = {
  inspect_assets: '檢查已授權素材',
  get_theatre_guide: '查閱劇場規則',
  write_candidate: '撰寫候選故事',
  append_cues: '補充故事段落',
  revise_candidate: '修改候選故事',
  validate_candidate: '驗證故事與舞台指令',
  inspect_candidate: '檢查故事段落',
  render_keyframes: '渲染真實舞台關鍵格',
  spatial_diagnostics: '檢查舞台空間',
  finish_direction: '整理導演總結',
}

function errorDetails(reason: unknown): { message: string; code: string } {
  if (reason instanceof DirectorApiError) return { message: reason.message, code: reason.code }
  if (reason instanceof Error) return { message: reason.message, code: reason.name === 'AbortError' ? 'request_cancelled' : 'request_failed' }
  return { message: '導演工作無法完成。', code: 'request_failed' }
}

export class DirectorRunner {
  private readonly api: DirectorRunnerApi
  private readonly createExecutor: (context: DirectorToolContext) => DirectorExecutor
  private controller: AbortController | null = null
  private executor: DirectorExecutor | null = null
  private sessionId = ''
  private pendingResults: DirectorToolResult[] | null = null
  private cancelled = false
  private current: DirectorSnapshot = {
    phase: 'idle', progressLabel: '尚未開始', response: null, candidate: null,
    frames: [], finish: null, error: '', errorCode: '', canRetry: false,
  }

  constructor(private readonly options: DirectorRunnerOptions) {
    this.api = options.api ?? defaultApi
    this.createExecutor = options.createExecutor ?? ((context) => new DirectorToolExecutor(context))
  }

  get snapshot(): DirectorSnapshot {
    return this.current
  }

  private publish(patch: Partial<DirectorSnapshot>) {
    this.current = { ...this.current, ...patch }
    this.options.onChange(this.current)
  }

  async start(): Promise<void> {
    if (this.current.phase === 'starting' || this.current.phase === 'working' || this.current.phase === 'rendering') return
    this.cancelled = false
    this.controller = new AbortController()
    this.sessionId = ''
    this.pendingResults = null
    this.publish({
      phase: 'starting', progressLabel: '建立導演工作階段', response: null, candidate: null,
      frames: [], finish: null, error: '', errorCode: '', canRetry: false,
    })
    const executor = this.createExecutor({
      ...this.options.toolContext,
      signal: this.controller.signal,
      onCandidateValidated: (candidate) => {
        if (!this.cancelled && this.executor === executor) this.publish({ candidate })
      },
      onFramesRendered: (frames) => {
        if (!this.cancelled && this.executor === executor) this.publish({ frames })
      },
      onFinish: (candidate, finish) => {
        if (!this.cancelled && this.executor === executor) this.publish({ candidate, finish })
      },
    })
    this.executor = executor
    try {
      const response = await this.api.create(this.options.request, this.controller.signal)
      await this.advance(response)
    } catch (reason) {
      this.fail(reason)
    }
  }

  private async advance(response: DirectorResponse): Promise<void> {
    this.sessionId = response.sessionId
    const executor = this.executor
    while (response.state === 'awaiting_tools') {
      if (this.cancelled) return
      const calls = response.assistant.toolCalls
      if (!calls.length) {
        this.fail(new DirectorApiError(502, 'invalid_response', '導演服務回傳了沒有工具呼叫的等待狀態。'))
        return
      }
      const rendering = calls.some((call) => call.name === 'render_keyframes')
      this.publish({ phase: rendering ? 'rendering' : 'working', response, progressLabel: response.progressLabel })
      const results: DirectorToolResult[] = []
      for (const call of calls) {
        if (this.cancelled) return
        this.publish({ progressLabel: TOOL_LABELS[call.name] ?? '執行劇場工具' })
        const execution = await this.executor!.execute(call)
        if (this.cancelled || this.executor !== executor) return
        results.push({ id: call.id, name: call.name, result: execution.result, ...(execution.images?.length ? { images: execution.images } : {}) })
      }
      this.pendingResults = results
      this.publish({ progressLabel: rendering ? '將真實關鍵格送交導演檢視' : '等待導演下一步' })
      response = await this.api.turn(response.sessionId, results, this.controller?.signal)
      this.pendingResults = null
    }
    if (this.cancelled) return
    if (!this.current.finish) {
      this.fail(new DirectorApiError(502, 'invalid_response', '導演服務結束了工作，但沒有提供完整的導演總結。'))
      return
    }
    this.publish({ phase: 'complete', response, progressLabel: response.progressLabel, error: '', errorCode: '', canRetry: false })
  }

  async retry(): Promise<void> {
    if (!this.current.canRetry || !this.pendingResults || !this.sessionId || this.cancelled) return
    const results = this.pendingResults
    this.publish({ phase: 'working', progressLabel: '重試同一個導演回合', error: '', errorCode: '', canRetry: false })
    try {
      const response = await this.api.turn(this.sessionId, results, this.controller?.signal)
      this.pendingResults = null
      await this.advance(response)
    } catch (reason) {
      this.fail(reason)
    }
  }

  cancel(): void {
    if (this.cancelled || this.current.phase === 'complete' || this.current.phase === 'cancelled') return
    this.cancelled = true
    this.pendingResults = null
    this.controller?.abort(new DOMException('Director session cancelled.', 'AbortError'))
    this.publish({ phase: 'cancelled', progressLabel: '已取消導演工作', error: '', errorCode: '', canRetry: false })
    if (this.sessionId) void this.api.cancel(this.sessionId).catch(() => {})
  }

  dispose(): void {
    this.cancel()
  }

  private fail(reason: unknown): void {
    if (this.cancelled) return
    const { message, code } = errorDetails(reason)
    this.publish({ phase: 'error', error: message, errorCode: code, canRetry: RETRYABLE_CODES.has(code) && Boolean(this.pendingResults) })
  }
}
