import { describe, expect, it, vi } from 'vitest'
import type { Performance } from './performance'
import type { DirectorResponse, DirectorToolCall } from './director'
import type { DirectorToolContext, DirectorToolExecution } from './directorTools'
import { DirectorRunner, type DirectorRunnerApi, type DirectorSnapshot } from './directorSession'

const performance: Performance = {
  format: 'shadowplay-performance', version: 1, title: '月影', cast: [{ id: 'fox', name: '狐狸', role: 'character' }],
  cues: [{ kind: 'enter', puppetId: 'fox', x: 400, y: 400, duration: 1 }],
}

function response(toolCalls: DirectorToolCall[] = []): DirectorResponse {
  return {
    sessionId: 'session-1', state: toolCalls.length ? 'awaiting_tools' : 'complete',
    assistant: { content: '進度', toolCalls }, progressLabel: '導演進度',
    usage: { requests: 1, promptTokens: 10, completionTokens: 5, cachedInputTokens: 0, costUsd: 0.001, costEstimated: true, lastRequest: null },
    budgetRemainingUsd: 0.5, omittedImageCount: 0,
  }
}

function setup(responses: DirectorResponse[]) {
  let index = 0
  const api: DirectorRunnerApi = {
    create: vi.fn(async () => responses[index++]),
    turn: vi.fn(async () => responses[index++]),
    cancel: vi.fn(async () => {}),
  }
  const executions: DirectorToolExecution[] = []
  const createExecutor = vi.fn((context: DirectorToolContext) => ({
    execute: vi.fn(async (call: DirectorToolCall) => {
      if (call.name === 'validate_candidate') context.onCandidateValidated(performance)
      if (call.name === 'finish_direction') context.onFinish(performance, { summary: '完成', narrativeReview: '連貫', visualReview: '已檢視', remainingConcerns: '無' })
      const execution = { result: { ok: true, call: call.id } }
      executions.push(execution)
      return execution
    }),
  }))
  const snapshots: DirectorSnapshot[] = []
  const toolContext = {
    project: { version: 1 as const, puppets: [], selectedId: null, scene: 'traditional' as const, lighting: { intensity: 76, softness: 38, silhouette: false } },
    assets: {}, backgroundImages: {}, availablePuppets: [], allowArtworkTransmission: false, reducedMotion: true,
  }
  const runner = new DirectorRunner({
    request: { idea: '月影', assets: [], scenes: [] }, toolContext, api, createExecutor,
    onChange: (snapshot) => snapshots.push(snapshot),
  })
  return { runner, api, createExecutor, executions, snapshots }
}

describe('director session runner', () => {
  it('executes allowlisted calls in order and exposes the finished candidate without applying it', async () => {
    const calls: DirectorToolCall[] = [
      { id: 'write', name: 'write_candidate', arguments: {} },
      { id: 'validate', name: 'validate_candidate', arguments: {} },
      { id: 'render', name: 'render_keyframes', arguments: {} },
      { id: 'finish', name: 'finish_direction', arguments: {} },
    ]
    const { runner, api, executions, snapshots } = setup([response(calls.slice(0, 2)), response(calls.slice(2)), response()])
    await runner.start()
    expect(executions.map((entry) => (entry.result as { call: string }).call)).toEqual(['write', 'validate', 'render', 'finish'])
    expect(api.turn).toHaveBeenCalledTimes(2)
    expect(runner.snapshot.phase).toBe('complete')
    expect(runner.snapshot.candidate?.title).toBe('月影')
    expect(runner.snapshot.finish?.visualReview).toBe('已檢視')
    expect(snapshots.some((snapshot) => snapshot.phase === 'rendering')).toBe(true)
  })

  it('retries the same submitted tool results after a provider failure', async () => {
    const renderCall: DirectorToolCall = { id: 'render', name: 'render_keyframes', arguments: {} }
    const finishCall: DirectorToolCall = { id: 'finish', name: 'finish_direction', arguments: {} }
    const turn = vi.fn<DirectorRunnerApi['turn']>()
      .mockRejectedValueOnce(new Error('network failed'))
      .mockResolvedValueOnce(response([finishCall]))
      .mockResolvedValueOnce(response())
    const api: DirectorRunnerApi = {
      create: vi.fn(async () => response([renderCall])),
      turn,
      cancel: vi.fn(async () => {}),
    }
    const execute = vi.fn(async (_call: DirectorToolCall) => ({ result: { ok: true } }))
    const createExecutor = vi.fn((context: DirectorToolContext) => {
      execute.mockImplementation(async (call: DirectorToolCall) => {
        if (call.name === 'finish_direction') {
          context.onFinish(performance, { summary: '完成', narrativeReview: '連貫', visualReview: '已檢視', remainingConcerns: '無' })
        }
        return { result: { ok: true, call: call.id } }
      })
      return { execute }
    })
    const runner = new DirectorRunner({
      request: { idea: '月影', assets: [], scenes: [] },
      toolContext: { project: {} as DirectorToolContext['project'], assets: {}, backgroundImages: {}, availablePuppets: [], allowArtworkTransmission: false, reducedMotion: true },
      api, createExecutor, onChange: () => {},
    })
    await runner.start()
    expect(runner.snapshot.phase).toBe('error')
    expect(runner.snapshot.canRetry).toBe(true)
    await runner.retry()
    expect(execute).toHaveBeenCalledTimes(2)
    expect(turn).toHaveBeenCalledTimes(3)
    const firstResults = turn.mock.calls[0][1]
    const retryResults = turn.mock.calls[1][1]
    expect(retryResults).toEqual(firstResults)
    expect(runner.snapshot.phase).toBe('complete')
  })

  it('ignores tool callbacks that arrive after cancellation', async () => {
    let release: (() => void) | null = null
    const execute = vi.fn((call: DirectorToolCall, context: DirectorToolContext) => new Promise<DirectorToolExecution>((resolve) => {
      release = () => {
        context.onCandidateValidated(performance)
        resolve({ result: { ok: true, call: call.id } })
      }
    }))
    const api: DirectorRunnerApi = {
      create: vi.fn(async () => response([{ id: 'validate', name: 'validate_candidate', arguments: {} }])),
      turn: vi.fn(),
      cancel: vi.fn(async () => {}),
    }
    const runner = new DirectorRunner({
      request: { idea: '月影', assets: [], scenes: [] },
      toolContext: { project: {} as DirectorToolContext['project'], assets: {}, backgroundImages: {}, availablePuppets: [], allowArtworkTransmission: false, reducedMotion: true },
      api,
      createExecutor: (context) => ({ execute: (call) => execute(call, context) }),
      onChange: () => {},
    })
    const pending = runner.start()
    await vi.waitFor(() => expect(execute).toHaveBeenCalled())
    runner.cancel()
    release?.()
    await pending

    expect(runner.snapshot.phase).toBe('cancelled')
    expect(runner.snapshot.candidate).toBeNull()
    expect(api.turn).not.toHaveBeenCalled()
  })

  it('cancels the provider request and server session without retrying', async () => {
    const started = vi.fn()
    const api: DirectorRunnerApi = {
      create: vi.fn((_request, signal?: AbortSignal) => new Promise<DirectorResponse>((_resolve, reject) => {
        started()
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
      })),
      turn: vi.fn(), cancel: vi.fn(async () => {}),
    }
    const runner = new DirectorRunner({
      request: { idea: '月影', assets: [], scenes: [] },
      toolContext: { project: {} as DirectorToolContext['project'], assets: {}, backgroundImages: {}, availablePuppets: [], allowArtworkTransmission: false, reducedMotion: true },
      api, createExecutor: () => ({ execute: vi.fn() }), onChange: () => {},
    })
    const pending = runner.start()
    await vi.waitFor(() => expect(started).toHaveBeenCalled())
    runner.cancel()
    await pending
    expect(runner.snapshot.phase).toBe('cancelled')
    expect(runner.snapshot.canRetry).toBe(false)
    expect(api.cancel).not.toHaveBeenCalled()
  })
})
