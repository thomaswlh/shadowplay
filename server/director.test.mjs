import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, test } from 'node:test'
import { createDirectorMiddleware } from './director.mjs'

const API_KEY = 'test-secret-key-that-must-not-leak'
const ENV_NAMES = [
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_MODEL',
  'DEEPSEEK_MAX_TURNS',
  'DEEPSEEK_BUDGET_USD',
  'DEEPSEEK_MAX_OUTPUT_TOKENS',
  'DEEPSEEK_TIMEOUT_MS',
  'DEEPSEEK_SESSION_TTL_MS',
  'DEEPSEEK_MAX_SESSIONS',
  'DEEPSEEK_MAX_CONTEXT_BYTES',
  'DEEPSEEK_CACHE_HIT_INPUT_USD_PER_MILLION',
  'DEEPSEEK_CACHE_MISS_INPUT_USD_PER_MILLION',
  'DEEPSEEK_OUTPUT_USD_PER_MILLION',
]
let savedEnv

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_NAMES.map((name) => [name, process.env[name]]))
  for (const name of ENV_NAMES) delete process.env[name]
  process.env.DEEPSEEK_API_KEY = API_KEY
})

afterEach(() => {
  for (const name of ENV_NAMES) {
    if (savedEnv[name] === undefined) delete process.env[name]
    else process.env[name] = savedEnv[name]
  }
})

const sessionBody = {
  idea: '一個怕黑的孩子，用月影幫迷路的小船找回方向。',
  revisionRequest: '保留不尋常的設定，動作動機要清楚。',
  currentPerformance: { format: 'shadowplay-performance', version: 1, title: '月影', cast: [], cues: [] },
  assets: [{
    id: 'fox',
    name: '狐狸布偶',
    role: 'character',
    width: 400,
    height: 600,
    aspectRatio: 2 / 3,
    description: '紅色轉角狐狸',
  }],
  scenes: [{ id: 'moonlight', name: '月夜山林' }],
}

function completion({ content = null, reasoningContent, toolCalls = [], usage, finishReason } = {}) {
  const message = { role: 'assistant', content }
  if (reasoningContent !== undefined) message.reasoning_content = reasoningContent
  if (toolCalls.length) {
    if (reasoningContent === undefined) message.reasoning_content = 'PRIVATE_TEST_REASONING'
    message.tool_calls = toolCalls.map((call) => ({
      id: call.id,
      type: 'function',
      function: { name: call.name, arguments: call.arguments ?? JSON.stringify(call.args ?? {}) },
    }))
  }
  return new Response(JSON.stringify({
    id: 'chatcmpl-test',
    object: 'chat.completion',
    created: 1,
    model: 'deepseek-flash',
    choices: [{ index: 0, finish_reason: finishReason ?? (toolCalls.length ? 'tool_calls' : 'stop'), message }],
    usage: usage ?? {
      prompt_tokens: 100,
      completion_tokens: 20,
      total_tokens: 120,
      prompt_tokens_details: { cached_tokens: 40 },
    },
  }), { status: 200, headers: { 'content-type': 'application/json' } })
}

function mockProvider(t, responses) {
  const calls = []
  let index = 0
  const fetchImpl = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) })
    const response = responses[index++]
    if (response instanceof Error) throw response
    if (typeof response === 'function') return response(init)
    if (!response) throw new Error('Unexpected provider request')
    return response
  }
  return { fetchImpl, calls }
}

async function startServer(t, options = {}) {
  const middleware = createDirectorMiddleware(options)
  const server = createServer((req, res) => {
    middleware(req, res, () => {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 'not_found', message: 'Not found' } }))
    })
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(async () => {
    middleware.dispose()
    server.closeAllConnections()
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  })
  const url = `http://127.0.0.1:${server.address().port}`
  return { url, middleware }
}

async function request(base, path, { method = 'GET', body, signal, rawBody } = {}) {
  const response = await globalThis.fetch(`${base}${path}`, {
    method,
    signal,
    headers: body === undefined && rawBody === undefined ? {} : { 'content-type': 'application/json' },
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nE8AAAAASUVORK5CYII='

test('status reports safe configuration without exposing the key', async (t) => {
  const provider = mockProvider(t, [])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const response = await request(url, '/api/director/status')
  assert.equal(response.status, 200)
  assert.deepEqual(response.body, {
    configured: true,
    model: 'deepseek-flash',
    maxTurns: 12,
    budgetUsd: 1,
    remainingBudgetUsd: 1,
  })
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(provider.calls.length, 0)
  assert.equal(JSON.stringify(response.body).includes(API_KEY), false)
})

test('missing key returns a structured configuration error before calling the provider', async (t) => {
  delete process.env.DEEPSEEK_API_KEY
  const provider = mockProvider(t, [])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const status = await request(url, '/api/director/status')
  assert.equal(status.body.configured, false)
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 503)
  assert.equal(response.body.error.code, 'not_configured')
  assert.equal(provider.calls.length, 0)
})

test('tool roundtrip preserves private reasoning and appends one ordered tool message per call', async (t) => {
  const provider = mockProvider(t, [
    completion({
      content: '先檢查素材與劇場規則。',
      reasoningContent: 'PRIVATE_REASONING_DO_NOT_EXPOSE',
      toolCalls: [
        { id: 'call_assets', name: 'inspect_assets', args: { assetIds: ['fox'] } },
        { id: 'call_guide', name: 'get_theatre_guide', args: {} },
      ],
    }),
    completion({
      content: '導演完成。',
      reasoningContent: 'FINAL_PRIVATE_REASONING',
      toolCalls: [{ id: 'call_render', name: 'render_keyframes', args: { cueIndexes: [0] } }],
    }),
    completion({
      content: '導演完成。',
      toolCalls: [{ id: 'call_finish', name: 'finish_direction', args: {
        summary: '完成', narrativeReview: '動機清楚', visualReview: '已檢視', remainingConcerns: '無',
      } }],
    }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(created.status, 200)
  assert.equal(created.body.state, 'awaiting_tools')
  assert.equal(created.body.assistant.content, '先檢查素材與劇場規則。')
  assert.deepEqual(created.body.assistant.toolCalls, [
    { id: 'call_assets', name: 'inspect_assets', arguments: { assetIds: ['fox'] } },
    { id: 'call_guide', name: 'get_theatre_guide', arguments: {} },
  ])
  assert.equal(JSON.stringify(created.body).includes('PRIVATE_REASONING'), false)
  assert.equal(created.body.usage.requests, 1)
  assert.equal(created.body.usage.promptTokens, 100)
  assert.equal(created.body.usage.completionTokens, 20)
  assert.equal(created.body.usage.cachedInputTokens, 40)
  assert.ok(Math.abs(created.body.usage.costUsd - 0.00002112) < 1e-12)
  assert.ok(Math.abs(created.body.budgetRemainingUsd - 0.99997888) < 1e-12)

  const firstCall = provider.calls[0]
  assert.equal(firstCall.url, 'https://api.deepseek.com/chat/completions')
  assert.equal(firstCall.init.headers.authorization, `Bearer ${API_KEY}`)
  assert.equal(firstCall.body.model, 'deepseek-flash')
  assert.deepEqual(firstCall.body.thinking, { type: 'enabled' })
  assert.equal(firstCall.body.reasoning_effort, 'high')
  assert.equal(firstCall.body.max_tokens, 32768)
  assert.equal('response_format' in firstCall.body, false)
  assert.deepEqual(firstCall.body.tools.map((tool) => tool.function.name), [
    'inspect_assets', 'get_theatre_guide', 'write_candidate', 'append_cues', 'revise_candidate',
    'validate_candidate', 'inspect_candidate', 'render_keyframes', 'spatial_diagnostics', 'finish_direction',
  ])
  assert.equal(firstCall.body.messages[0].content.includes(sessionBody.idea), false)
  assert.equal(firstCall.body.messages[1].content.includes(sessionBody.idea), true)

  const turned = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST',
    body: { results: [
      { id: 'call_guide', name: 'get_theatre_guide', result: { stageWidth: 1200 } },
      { id: 'call_assets', name: 'inspect_assets', result: { ok: true, artwork: [{ id: 'fox' }] }, images: [{ mimeType: 'image/png', data: tinyPng }] },
    ] },
  })
  assert.equal(turned.status, 200)
  assert.equal(turned.body.state, 'awaiting_tools')
  assert.deepEqual(turned.body.assistant.toolCalls, [{ id: 'call_render', name: 'render_keyframes', arguments: { cueIndexes: [0] } }])
  const awaitingFinish = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST',
    body: { results: [{ id: 'call_render', name: 'render_keyframes', result: { ok: true }, images: [{ mimeType: 'image/png', data: tinyPng }] }] },
  })
  assert.equal(awaitingFinish.status, 200)
  assert.equal(awaitingFinish.body.state, 'awaiting_tools')
  assert.deepEqual(awaitingFinish.body.assistant.toolCalls.map((call) => call.name), ['finish_direction'])
  const finished = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST',
    body: { results: [{ id: 'call_finish', name: 'finish_direction', result: { ok: true, accepted: true } }] },
  })
  assert.equal(finished.status, 200)
  assert.equal(finished.body.state, 'complete')
  assert.equal(provider.calls.length, 3)
  assert.equal(JSON.stringify(finished.body).includes('PRIVATE_REASONING'), false)

  const messages = provider.calls[1].body.messages
  assert.deepEqual(messages.slice(2).map((message) => message.role), ['assistant', 'tool', 'tool', 'user'])
  assert.equal(messages[2].reasoning_content, 'PRIVATE_REASONING_DO_NOT_EXPOSE')
  assert.equal(messages[2].tool_calls[0].id, 'call_assets')
  assert.equal(messages[3].tool_call_id, 'call_assets')
  assert.deepEqual(JSON.parse(messages[3].content), { ok: true, artwork: [{ id: 'fox' }] })
  assert.equal(messages[4].tool_call_id, 'call_guide')
  assert.deepEqual(JSON.parse(messages[4].content), { stageWidth: 1200 })
  assert.deepEqual(messages[5].content[1], { type: 'image_url', image_url: { url: tinyPng } })
})

test('unknown or mismatched tool result IDs are rejected without another paid request', async (t) => {
  const provider = mockProvider(t, [completion({
    toolCalls: [{ id: 'call_assets', name: 'inspect_assets', args: { assetIds: ['fox'] } }],
  })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_wrong', name: 'inspect_assets', result: {} }] },
  })
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'invalid_tool_results')
  assert.equal(provider.calls.length, 1)
})

test('DELETE promptly aborts a known session fetch and later turns return not found', async (t) => {
  const started = deferred()
  const aborted = deferred()
  let holding = false
  const fetchImpl = async (_url, init) => {
    if (!holding) return completion({ content: '需要更多資料。', toolCalls: [{ id: 'call_1', name: 'inspect_assets', args: { assetIds: ['fox'] } }] })
    return new Promise((_resolve, reject) => {
      started.resolve()
      init.signal.addEventListener('abort', () => { aborted.resolve(); reject(init.signal.reason) }, { once: true })
    })
  }
  const { url } = await startServer(t, { fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  holding = true
  const pending = request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_1', name: 'inspect_assets', result: {} }] },
  })
  const settled = pending.catch(() => {})
  await started.promise
  const deleted = await request(url, `/api/director/sessions/${created.body.sessionId}`, { method: 'DELETE' })
  assert.deepEqual(deleted.body, { ok: true })
  await aborted.promise
  await settled
  const later = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [] },
  })
  assert.equal(later.status, 404)
})

test('client request cancellation aborts the provider signal promptly', async (t) => {
  const started = deferred()
  const aborted = deferred()
  const fetchImpl = (_url, init) => {
    started.resolve()
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => { aborted.resolve(); reject(init.signal.reason) }, { once: true })
    })
  }
  const { url } = await startServer(t, { fetchImpl })
  const controller = new AbortController()
  const pending = request(url, '/api/director/sessions', { method: 'POST', body: sessionBody, signal: controller.signal })
  const rejected = assert.rejects(pending)
  await started.promise
  controller.abort()
  await aborted.promise
  await rejected
})

test('budget is charged before calls and blocks a turn that cannot fit its output reserve', async (t) => {
  process.env.DEEPSEEK_BUDGET_USD = '0.16'
  const provider = mockProvider(t, [completion({
    toolCalls: [{ id: 'call_1', name: 'inspect_assets', args: { assetIds: ['fox'] } }],
    usage: { prompt_tokens: 1_000_000, completion_tokens: 0, total_tokens: 1_000_000, prompt_tokens_details: { cached_tokens: 0 } },
  })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(created.status, 200)
  assert.ok(Math.abs(created.body.budgetRemainingUsd - 0.01) < 1e-12)
  const turned = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_1', name: 'inspect_assets', result: {} }] },
  })
  assert.equal(turned.status, 402)
  assert.equal(turned.body.error.code, 'budget_exhausted')
  assert.equal(provider.calls.length, 1)
})

test('zero budget fails safely without a provider request', async (t) => {
  process.env.DEEPSEEK_BUDGET_USD = '0'
  const provider = mockProvider(t, [])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 402)
  assert.equal(response.body.error.code, 'budget_exhausted')
  assert.equal(provider.calls.length, 0)
})

test('image count and MIME limits are enforced before a provider request', async (t) => {
  const provider = mockProvider(t, [completion({
    toolCalls: [{ id: 'call_render', name: 'render_keyframes', args: { cueIndexes: [0] } }],
  })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const tooMany = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_render', name: 'render_keyframes', result: {}, images: Array.from({ length: 25 }, () => ({ mimeType: 'image/png', data: tinyPng })) }] },
  })
  assert.equal(tooMany.status, 400)
  assert.equal(tooMany.body.error.code, 'image_limit')
  const badMime = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_render', name: 'render_keyframes', result: {}, images: [{ mimeType: 'image/svg+xml', data: tinyPng }] }] },
  })
  assert.equal(badMime.status, 400)
  assert.equal(badMime.body.error.code, 'invalid_image')
  assert.equal(provider.calls.length, 1)
})

test('tool JSON is followed by a separate multimodal user message in provider history', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [{ id: 'call_render', name: 'render_keyframes', args: {} }] }),
    completion({ content: '已檢視關鍵格。', toolCalls: [{ id: 'call_finish', name: 'finish_direction', args: {
      summary: '完成', narrativeReview: '連貫', visualReview: '構圖良好', remainingConcerns: '無',
    } }] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const turned = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_render', name: 'render_keyframes', result: { ok: true, rendered: true }, images: [{ mimeType: 'image/png', data: tinyPng.split(',')[1] }] }] },
  })
  assert.equal(turned.status, 200)
  const messages = provider.calls[1].body.messages
  assert.deepEqual(messages.slice(-2).map((message) => message.role), ['tool', 'user'])
  assert.deepEqual(JSON.parse(messages.at(-2).content), { ok: true, rendered: true })
  assert.equal(messages.at(-1).content[0].type, 'text')
  assert.deepEqual(messages.at(-1).content[1], { type: 'image_url', image_url: { url: tinyPng } })
  assert.equal(turned.body.state, 'awaiting_tools')
  assert.deepEqual(turned.body.assistant.toolCalls.map((call) => call.name), ['finish_direction'])
})

test('expired sessions are removed and cannot be continued', async (t) => {
  let now = 1_000
  const provider = mockProvider(t, [completion({
    toolCalls: [{ id: 'call_1', name: 'inspect_assets', args: { assetIds: ['fox'] } }],
  })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl, now: () => now, ttlMs: 10 })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  now += 11
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_1', name: 'inspect_assets', result: {} }] },
  })
  assert.equal(response.status, 404)
  assert.equal(response.body.error.code, 'session_not_found')
  assert.equal(provider.calls.length, 1)
})

test('session storage is bounded and deletion frees capacity', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [{ id: 'call_1', name: 'inspect_assets', args: { assetIds: ['fox'] } }] }),
    completion({ toolCalls: [{ id: 'call_2', name: 'inspect_assets', args: { assetIds: ['fox'] } }] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl, maxSessions: 1 })
  const first = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(first.status, 200)
  const second = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(second.status, 429)
  assert.equal(second.body.error.code, 'session_limit')
  assert.equal(provider.calls.length, 1)
  await request(url, `/api/director/sessions/${first.body.sessionId}`, { method: 'DELETE' })
  const third = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(third.status, 200)
})

test('malformed provider JSON is a safe error and the request is not retried', async (t) => {
  const provider = mockProvider(t, [new Response('{not json', { status: 200 })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 502)
  assert.equal(response.body.error.code, 'provider_malformed_response')
  assert.equal(provider.calls.length, 1)
  assert.equal(JSON.stringify(response.body).includes(API_KEY), false)
})

test('provider authentication and balance errors use generic actionable messages', async (t) => {
  for (const [providerStatus, code] of [[401, 'provider_auth'], [402, 'provider_balance']]) {
    const provider = mockProvider(t, [new Response(JSON.stringify({ error: { message: `${API_KEY} secret provider detail` } }), { status: providerStatus })])
    const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
    const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
    assert.equal(response.status, providerStatus)
    assert.equal(response.body.error.code, code)
    assert.equal(JSON.stringify(response.body).includes(API_KEY), false)
    assert.equal(JSON.stringify(response.body).includes('secret provider detail'), false)
  }
})

test('rate limits, network failures, and timeouts are structured and never retried', async (t) => {
  const scenarios = [
    { response: new Response('{"error":{"message":"slow down"}}', { status: 429 }), status: 429, code: 'provider_rate_limit' },
    { response: new TypeError('socket failed'), status: 502, code: 'provider_network' },
  ]
  for (const scenario of scenarios) {
    const provider = mockProvider(t, [scenario.response])
    const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
    const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
    assert.equal(response.status, scenario.status)
    assert.equal(response.body.error.code, scenario.code)
    assert.equal(provider.calls.length, 1)
  }
  process.env.DEEPSEEK_TIMEOUT_MS = '10'
  const provider = mockProvider(t, [() => new Promise(() => {})])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 504)
  assert.equal(response.body.error.code, 'provider_timeout')
  assert.equal(provider.calls.length, 1)
})

test('decoded image size is bounded before images enter provider history', async (t) => {
  const provider = mockProvider(t, [completion({
    toolCalls: [{ id: 'call_render', name: 'render_keyframes', args: {} }],
  })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl, maxImageBytes: 8 })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_render', name: 'render_keyframes', result: {}, images: [{ mimeType: 'image/png', data: tinyPng }] }] },
  })
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'image_limit')
  assert.equal(provider.calls.length, 1)
})

test('a streamed body over the technical limit receives a structured 413', async (t) => {
  const provider = mockProvider(t, [])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl, bodyLimitBytes: 512 })
  const response = await globalThis.fetch(`${url}/api/director/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: Readable.from([Buffer.alloc(600)]),
    duplex: 'half',
  })
  assert.equal(response.status, 413)
  assert.equal((await response.json()).error.code, 'body_too_large')
  assert.equal(provider.calls.length, 0)
})

test('turn limit prevents an additional provider request', async (t) => {
  process.env.DEEPSEEK_MAX_TURNS = '1'
  const provider = mockProvider(t, [completion({
    toolCalls: [{ id: 'call_1', name: 'inspect_assets', args: { assetIds: ['fox'] } }],
  })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_1', name: 'inspect_assets', result: {} }] },
  })
  assert.equal(response.status, 429)
  assert.equal(response.body.error.code, 'turn_limit')
  assert.equal(provider.calls.length, 1)
})

test('environment model and output limits are applied while unsupported models fall back safely', async (t) => {
  process.env.DEEPSEEK_MODEL = 'deepseek-flash'
  process.env.DEEPSEEK_MAX_OUTPUT_TOKENS = '1234'
  const provider = mockProvider(t, [completion({ toolCalls: [{ id: 'call_1', name: 'inspect_assets', args: { assetIds: ['fox'] } }] })])
  const first = await startServer(t, { fetchImpl: provider.fetchImpl })
  const status = await request(first.url, '/api/director/status')
  assert.equal(status.body.model, 'deepseek-flash')
  const created = await request(first.url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(created.status, 200)
  assert.equal(provider.calls[0].body.model, 'deepseek-flash')
  assert.equal(provider.calls[0].body.max_tokens, 1234)

  process.env.DEEPSEEK_MODEL = 'unapproved-model'
  const second = await startServer(t, { fetchImpl: provider.fetchImpl })
  const fallback = await request(second.url, '/api/director/status')
  assert.equal(fallback.body.model, 'deepseek-flash')
})

test('malformed JSON, unsupported methods, and invalid tool arguments are rejected', async (t) => {
  const provider = mockProvider(t, [])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const malformed = await request(url, '/api/director/sessions', { method: 'POST', rawBody: '{' })
  assert.equal(malformed.status, 400)
  assert.equal(malformed.body.error.code, 'invalid_json')
  const method = await request(url, '/api/director/status', { method: 'POST', body: {} })
  assert.equal(method.status, 405)
  assert.equal(method.headers.get('allow'), 'GET')
  assert.equal(provider.calls.length, 0)

  const invalidToolProvider = mockProvider(t, [completion({
    toolCalls: [{ id: 'call_bad', name: 'inspect_assets', args: 'not-an-object' }],
  })])
  const second = await startServer(t, { fetchImpl: invalidToolProvider.fetchImpl })
  const response = await request(second.url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 502)
  assert.equal(response.body.error.code, 'provider_malformed_response')
})

function finishCall(id = 'call_finish') {
  return { id, name: 'finish_direction', args: {
    summary: '完成', narrativeReview: '動機清楚', visualReview: '已檢視實際圖片', remainingConcerns: '無',
  } }
}

function renderCall(id = 'call_render') {
  return { id, name: 'render_keyframes', args: { cueIndexes: [0] } }
}

function renderResult(data = 'AAAA') {
  return { id: 'call_render', name: 'render_keyframes', result: { ok: true }, images: [{ mimeType: 'image/png', data: `data:image/png;base64,${data}` }] }
}

test('provider output truncation is rejected without retrying or exposing details', async (t) => {
  const provider = mockProvider(t, [completion({ content: '未完成', finishReason: 'length' })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 502)
  assert.equal(response.body.error.code, 'provider_truncated')
  assert.equal(provider.calls.length, 1)
})

test('content-only completion cannot bypass the tool and visual-review workflow', async (t) => {
  const provider = mockProvider(t, [completion({ content: '我假裝已完成。' })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 502)
  assert.equal(response.body.error.code, 'provider_workflow_violation')
  assert.equal(provider.calls.length, 1)
})

test('finish_direction is rejected until rendered images have completed a round trip', async (t) => {
  const provider = mockProvider(t, [completion({ toolCalls: [finishCall()] })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 502)
  assert.equal(response.body.error.code, 'provider_workflow_violation')
  assert.equal(response.body.assistant, undefined)
})

test('artwork inspection images do not satisfy rendered-stage visual review', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [{ id: 'call_assets', name: 'inspect_assets', args: { assetIds: ['fox'] } }] }),
    completion({ toolCalls: [finishCall()] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{
      id: 'call_assets', name: 'inspect_assets', result: { ok: true }, images: [{ mimeType: 'image/png', data: tinyPng }],
    }] },
  })
  assert.equal(response.status, 502)
  assert.equal(response.body.error.code, 'provider_workflow_violation')
  assert.equal(provider.calls.length, 2)
})

test('a failed finish result returns to the director for correction', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [renderCall()] }),
    completion({ toolCalls: [finishCall()] }),
    completion({ toolCalls: [finishCall('call_finish_retry')] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [renderResult()] },
  })
  const corrected = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_finish', name: 'finish_direction', result: { ok: false, error: '請重新渲染。' } }] },
  })
  assert.equal(corrected.status, 200)
  assert.equal(corrected.body.state, 'awaiting_tools')
  assert.deepEqual(corrected.body.assistant.toolCalls.map((call) => call.id), ['call_finish_retry'])
  const completed = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_finish_retry', name: 'finish_direction', result: { ok: true, accepted: true } }] },
  })
  assert.equal(completed.status, 200)
  assert.equal(completed.body.state, 'complete')
  assert.equal(provider.calls.length, 3)
})

test('finish_direction cannot be mixed with other outstanding calls', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [renderCall()] }),
    completion({ toolCalls: [finishCall(), { id: 'call_guide', name: 'get_theatre_guide', args: {} }] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [renderResult()] },
  })
  assert.equal(response.status, 502)
  assert.equal(response.body.error.code, 'provider_malformed_response')
  assert.equal(provider.calls.length, 2)
})

test('a successful render without images is not accepted as visual review', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [renderCall()] }),
    completion({ toolCalls: [finishCall()] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_render', name: 'render_keyframes', result: { ok: true } }] },
  })
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'invalid_tool_result')
  assert.equal(provider.calls.length, 1)
})

test('candidate revisions invalidate earlier visual review before finishing', async (t) => {
  const revise = { id: 'call_revise', name: 'revise_candidate', args: { operations: [{ op: 'remove_cues', indexes: [0] }] } }
  const provider = mockProvider(t, [
    completion({ toolCalls: [renderCall()] }),
    completion({ toolCalls: [revise] }),
    completion({ toolCalls: [finishCall()] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const rendered = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [renderResult()] },
  })
  assert.equal(rendered.status, 200)
  const revised = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ id: 'call_revise', name: 'revise_candidate', result: { ok: true } }] },
  })
  assert.equal(revised.status, 502)
  assert.equal(revised.body.error.code, 'provider_workflow_violation')
  assert.equal(provider.calls.length, 3)
})

test('image limits apply across all tool results in one turn', async (t) => {
  const provider = mockProvider(t, [completion({ toolCalls: [renderCall('one'), renderCall('two')] })])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl, maxImages: 2 })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const response = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [
      { id: 'one', name: 'render_keyframes', result: { ok: true }, images: [{ mimeType: 'image/png', data: tinyPng }, { mimeType: 'image/png', data: tinyPng }] },
      { id: 'two', name: 'render_keyframes', result: { ok: true }, images: [{ mimeType: 'image/png', data: tinyPng }] },
    ] },
  })
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'image_limit')
  assert.equal(provider.calls.length, 1)
})

test('provider history keeps the newest images and discloses every omission', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [renderCall()] }),
    completion({ toolCalls: [renderCall('call_render_2')] }),
    completion({ toolCalls: [finishCall()] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl, maxImages: 2 })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(created.body.omittedImageCount, 0)
  await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ ...renderResult('AAAA'), images: [
      { mimeType: 'image/png', data: 'data:image/png;base64,AAAA' },
      { mimeType: 'image/png', data: 'data:image/png;base64,BBBB' },
    ] }] },
  })
  const turned = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, {
    method: 'POST', body: { results: [{ ...renderResult('CCCC'), id: 'call_render_2', images: [
      { mimeType: 'image/png', data: 'data:image/png;base64,CCCC' },
      { mimeType: 'image/png', data: 'data:image/png;base64,DDDD' },
    ] }] },
  })
  assert.equal(turned.status, 200)
  assert.equal(turned.body.state, 'awaiting_tools')
  assert.equal(turned.body.omittedImageCount, 2)
  assert.deepEqual(turned.body.assistant.toolCalls.map((call) => call.name), ['finish_direction'])
  const multimodal = provider.calls[2].body.messages.filter((message) => message.role === 'user' && Array.isArray(message.content))
  assert.deepEqual(multimodal[0].content.filter((part) => part.type === 'image_url'), [])
  assert.match(multimodal[0].content.at(-1).text, /2.*omitted/)
  assert.deepEqual(multimodal[1].content.filter((part) => part.type === 'image_url').map((part) => part.image_url.url), [
    'data:image/png;base64,CCCC', 'data:image/png;base64,DDDD',
  ])
})

test('an accepted turn can be replayed without another paid request', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [renderCall()] }),
    completion({ toolCalls: [finishCall()] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const body = { results: [renderResult()] }
  const path = `/api/director/sessions/${created.body.sessionId}/turn`
  const accepted = await request(url, path, { method: 'POST', body })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.body.state, 'awaiting_tools')
  const replayed = await request(url, path, { method: 'POST', body })
  assert.equal(replayed.status, 200)
  assert.deepEqual(replayed.body, accepted.body)
  assert.equal(provider.calls.length, 2)
  const changed = await request(url, path, {
    method: 'POST', body: { results: [{ ...renderResult(), result: { ok: true, changed: true } }] },
  })
  assert.equal(changed.status, 400)
  assert.equal(changed.body.error.code, 'invalid_tool_results')
  assert.equal(provider.calls.length, 2)
  const finishBody = { results: [{ id: 'call_finish', name: 'finish_direction', result: { ok: true, accepted: true } }] }
  const completed = await request(url, path, { method: 'POST', body: finishBody })
  assert.equal(completed.body.state, 'complete')
  const completedReplay = await request(url, path, { method: 'POST', body: finishBody })
  assert.equal(completedReplay.status, 200)
  assert.deepEqual(completedReplay.body, completed.body)
  assert.equal(provider.calls.length, 2)
})

test('failed provider calls preserve tool results for an explicit retry', async (t) => {
  const provider = mockProvider(t, [
    completion({ toolCalls: [renderCall()] }),
    new TypeError('network failed'),
    completion({ toolCalls: [finishCall()] }),
  ])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl })
  const created = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  const body = { results: [renderResult()] }
  const failed = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, { method: 'POST', body })
  assert.equal(failed.status, 502)
  assert.equal(failed.body.error.code, 'provider_network')
  const retried = await request(url, `/api/director/sessions/${created.body.sessionId}/turn`, { method: 'POST', body })
  assert.equal(retried.status, 200)
  assert.equal(retried.body.state, 'awaiting_tools')
  assert.deepEqual(retried.body.assistant.toolCalls.map((call) => call.name), ['finish_direction'])
  for (const call of provider.calls.slice(1)) {
    assert.equal(call.body.messages.filter((message) => message.role === 'tool' && message.tool_call_id === 'call_render').length, 1)
    assert.equal(call.body.messages.filter((message) => message.role === 'user' && Array.isArray(message.content)).length, 1)
  }
})

test('cumulative session context is bounded before another paid request', async (t) => {
  const provider = mockProvider(t, [])
  const { url } = await startServer(t, { fetchImpl: provider.fetchImpl, maxContextBytes: 1024 })
  const response = await request(url, '/api/director/sessions', { method: 'POST', body: sessionBody })
  assert.equal(response.status, 413)
  assert.equal(response.body.error.code, 'context_too_large')
  assert.equal(provider.calls.length, 0)
})
