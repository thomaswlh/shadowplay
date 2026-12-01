import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cancelDirectorSession,
  createDirectorSession,
  DirectorApiError,
  getDirectorStatus,
  sendDirectorTurn,
  type DirectorResponse,
  type DirectorSessionRequest,
  type DirectorToolResult,
} from './director'

const request: DirectorSessionRequest = {
  idea: '月亮忘記照亮回家的路',
  assets: [{ id: 'fox', name: '狐狸', role: 'character', width: 200, height: 300, aspectRatio: 2 / 3 }],
  scenes: [{ id: 'moonlight', name: '月夜山林' }],
}

function responseFixture(): DirectorResponse {
  return {
    sessionId: 'session-1',
    state: 'awaiting_tools',
    assistant: {
      content: '先檢查素材',
      toolCalls: [{ id: 'call-1', name: 'inspect_assets', arguments: { assetIds: ['fox'] } }],
    },
    progressLabel: '檢查素材',
    usage: {
      requests: 2,
      promptTokens: 120,
      completionTokens: 40,
      cachedInputTokens: 20,
      costUsd: 0.002,
      costEstimated: false,
      lastRequest: { promptTokens: 100, completionTokens: 30, cachedInputTokens: 20, costUsd: 0.0015 },
    },
    budgetRemainingUsd: 0.75,
    omittedImageCount: 2,
  }
}

function mockJson(payload: unknown, status = 200) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('director API client', () => {
  it('loads server status from the same-origin director route', async () => {
    const fetchMock = mockJson({
      configured: true,
      model: 'deepseek-flash',
      maxTurns: 12,
      budgetUsd: 1,
      remainingBudgetUsd: 0.8,
    })
    const controller = new AbortController()

    await expect(getDirectorStatus(controller.signal)).resolves.toEqual({
      configured: true,
      model: 'deepseek-flash',
      maxTurns: 12,
      budgetUsd: 1,
      remainingBudgetUsd: 0.8,
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/director/status', expect.objectContaining({ signal: controller.signal }))
  })

  it('creates a session with the story request and preserves usage and omission counts', async () => {
    const fetchMock = mockJson(responseFixture())

    await expect(createDirectorSession(request)).resolves.toEqual(responseFixture())
    expect(fetchMock).toHaveBeenCalledWith('/api/director/sessions', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(request),
      headers: expect.objectContaining({ accept: 'application/json', 'content-type': 'application/json' }),
    }))
  })

  it('encodes the session id and submits ordered tool results', async () => {
    const fetchMock = mockJson({ ...responseFixture(), sessionId: 'next', state: 'complete' })
    const results: DirectorToolResult[] = [
      { id: 'call-1', name: 'inspect_assets', result: { ok: true } },
      { id: 'call-2', name: 'render_keyframes', result: { ok: true }, images: [{ mimeType: 'image/webp', data: 'AAAA' }] },
    ]

    await sendDirectorTurn('session/one', results)

    expect(fetchMock).toHaveBeenCalledWith('/api/director/sessions/session%2Fone/turn', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ results }),
    }))
  })

  it('cancels a session through the encoded same-origin route', async () => {
    const fetchMock = mockJson({ ok: true })

    await cancelDirectorSession('session/one')

    expect(fetchMock).toHaveBeenCalledWith('/api/director/sessions/session%2Fone', expect.objectContaining({ method: 'DELETE' }))
  })

  it('surfaces structured server errors with the remaining budget', async () => {
    mockJson({ error: { code: 'budget_exhausted', message: '本次預算已用完。' }, budgetRemainingUsd: 0 }, 402)

    await expect(createDirectorSession(request)).rejects.toMatchObject({
      name: 'DirectorApiError',
      status: 402,
      code: 'budget_exhausted',
      message: '本次預算已用完。',
      budgetRemainingUsd: 0,
    })
  })

  it.each([
    ['costUsd', Number.NaN],
    ['requests', Number.POSITIVE_INFINITY],
  ] as const)('rejects invalid usage field %s instead of exposing unusable data', async (field, value) => {
    const payload = responseFixture()
    const usage = payload.usage as unknown as Record<string, unknown>
    usage[field] = value
    mockJson(payload)

    const pending = createDirectorSession(request)

    await expect(pending).rejects.toBeInstanceOf(DirectorApiError)
    await expect(pending).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it.each([
    ['budgetRemainingUsd', Number.NaN],
    ['omittedImageCount', -1],
  ] as const)('rejects invalid session field %s instead of exposing unusable data', async (field, value) => {
    const payload = { ...responseFixture(), [field]: value }
    mockJson(payload)

    const pending = createDirectorSession(request)

    await expect(pending).rejects.toBeInstanceOf(DirectorApiError)
    await expect(pending).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it('rejects a last request whose token counts cannot become finite numbers', async () => {
    const payload = responseFixture()
    payload.usage.lastRequest = {
      ...payload.usage.lastRequest!,
      promptTokens: 'not-a-number' as unknown as number,
    }
    mockJson(payload)

    await expect(createDirectorSession(request)).rejects.toMatchObject({ code: 'invalid_response' })
  })
})
