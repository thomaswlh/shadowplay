import type { Performance } from './performance'

export interface DirectorAssetMetadata {
  id: string
  name: string
  role: string
  width: number
  height: number
  aspectRatio: number
  description?: string
}

export interface DirectorSceneMetadata {
  id: string
  name: string
}

export interface DirectorSessionRequest {
  idea: string
  revisionRequest?: string
  currentPerformance?: Performance
  assets: DirectorAssetMetadata[]
  scenes: DirectorSceneMetadata[]
}

export interface DirectorToolCall {
  id: string
  name: string
  arguments: unknown
}

export interface DirectorToolResult {
  id: string
  name: string
  result: unknown
  images?: DirectorImage[]
}

export interface DirectorImage {
  mimeType: 'image/webp'
  data: string
}

export interface DirectorUsage {
  requests: number
  promptTokens: number
  completionTokens: number
  cachedInputTokens: number
  costUsd: number
  costEstimated: boolean
  lastRequest: {
    promptTokens: number
    completionTokens: number
    cachedInputTokens: number
    costUsd: number
  } | null
}

export interface DirectorResponse {
  sessionId: string
  state: 'awaiting_tools' | 'complete'
  assistant: {
    content: string
    toolCalls: DirectorToolCall[]
  }
  progressLabel: string
  usage: DirectorUsage
  budgetRemainingUsd: number
  omittedImageCount: number
}

export interface DirectorStatus {
  configured: boolean
  model: string
  maxTurns: number
  budgetUsd: number
  remainingBudgetUsd: number
}

export class DirectorApiError extends Error {
  readonly status: number
  readonly code: string
  readonly budgetRemainingUsd?: number

  constructor(status: number, code: string, message: string, budgetRemainingUsd?: number) {
    super(message)
    this.name = 'DirectorApiError'
    this.status = status
    this.code = code
    this.budgetRemainingUsd = budgetRemainingUsd
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function usageNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new DirectorApiError(502, 'invalid_response', '導演服務回傳了不完整的使用量資料。')
  }
  return value
}

function usageCount(value: unknown): number {
  const count = usageNumber(value)
  if (!Number.isSafeInteger(count)) {
    throw new DirectorApiError(502, 'invalid_response', '導演服務回傳了不完整的使用量資料。')
  }
  return count
}

async function requestJson(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(path, {
    ...init,
    headers: {
      accept: 'application/json',
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...init.headers,
    },
  })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : {}
    throw new DirectorApiError(
      response.status,
      typeof error.code === 'string' ? error.code : 'request_failed',
      typeof error.message === 'string' ? error.message : '導演服務暫時無法完成請求。',
      isRecord(payload) && typeof payload.budgetRemainingUsd === 'number' ? payload.budgetRemainingUsd : undefined,
    )
  }
  if (!isRecord(payload)) throw new DirectorApiError(502, 'invalid_response', '導演服務回傳了無法讀取的資料。')
  return payload
}

function parseToolCall(value: unknown): DirectorToolCall {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') {
    throw new DirectorApiError(502, 'invalid_response', '導演服務回傳了不完整的工具呼叫。')
  }
  return { id: value.id, name: value.name, arguments: value.arguments }
}

function parseResponse(value: unknown): DirectorResponse {
  if (!isRecord(value) || typeof value.sessionId !== 'string' || !isRecord(value.assistant)
    || !Array.isArray(value.assistant.toolCalls) || !isRecord(value.usage)
    || (value.state !== 'awaiting_tools' && value.state !== 'complete')) {
    throw new DirectorApiError(502, 'invalid_response', '導演服務回傳了不完整的回合資料。')
  }
  const usage = value.usage
  const lastRequest = usage.lastRequest
  if (lastRequest !== null && !isRecord(lastRequest)) {
    throw new DirectorApiError(502, 'invalid_response', '導演服務回傳了不完整的使用量資料。')
  }
  const budgetRemainingUsd = value.budgetRemainingUsd === undefined ? 0 : usageNumber(value.budgetRemainingUsd)
  const omittedImageCount = value.omittedImageCount === undefined ? 0 : usageCount(value.omittedImageCount)
  return {
    sessionId: value.sessionId,
    state: value.state,
    assistant: {
      content: typeof value.assistant.content === 'string' ? value.assistant.content : '',
      toolCalls: value.assistant.toolCalls.map(parseToolCall),
    },
    progressLabel: typeof value.progressLabel === 'string' ? value.progressLabel : '導演正在工作',
    usage: {
      requests: usageCount(usage.requests),
      promptTokens: usageCount(usage.promptTokens),
      completionTokens: usageCount(usage.completionTokens),
      cachedInputTokens: usageCount(usage.cachedInputTokens),
      costUsd: usageNumber(usage.costUsd),
      costEstimated: usage.costEstimated === true,
      lastRequest: lastRequest === null ? null : {
        promptTokens: usageCount(lastRequest.promptTokens),
        completionTokens: usageCount(lastRequest.completionTokens),
        cachedInputTokens: usageCount(lastRequest.cachedInputTokens),
        costUsd: usageNumber(lastRequest.costUsd),
      },
    },
    budgetRemainingUsd,
    omittedImageCount,
  }
}

export async function getDirectorStatus(signal?: AbortSignal): Promise<DirectorStatus> {
  const value = await requestJson('/api/director/status', { signal })
  if (!isRecord(value) || typeof value.configured !== 'boolean' || typeof value.model !== 'string'
    || typeof value.maxTurns !== 'number' || typeof value.budgetUsd !== 'number'
    || typeof value.remainingBudgetUsd !== 'number') {
    throw new DirectorApiError(502, 'invalid_response', '導演服務狀態不完整。')
  }
  return {
    configured: value.configured,
    model: value.model,
    maxTurns: value.maxTurns,
    budgetUsd: value.budgetUsd,
    remainingBudgetUsd: value.remainingBudgetUsd,
  }
}

export async function createDirectorSession(request: DirectorSessionRequest, signal?: AbortSignal): Promise<DirectorResponse> {
  return parseResponse(await requestJson('/api/director/sessions', {
    method: 'POST',
    body: JSON.stringify(request),
    signal,
  }))
}

export async function sendDirectorTurn(sessionId: string, results: DirectorToolResult[], signal?: AbortSignal): Promise<DirectorResponse> {
  return parseResponse(await requestJson(`/api/director/sessions/${encodeURIComponent(sessionId)}/turn`, {
    method: 'POST',
    body: JSON.stringify({ results }),
    signal,
  }))
}

export async function cancelDirectorSession(sessionId: string): Promise<void> {
  await requestJson(`/api/director/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' })
}
