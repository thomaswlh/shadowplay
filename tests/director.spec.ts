import { expect, test as base, type Page, type Route } from '@playwright/test'

const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().includes('503 (Service Unavailable)')) errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await use(errors)
    expect(errors).toEqual([])
  }, { auto: true }],
})

interface TurnPayload {
  results: { id: string; name: string; result: unknown; images?: { mimeType: string; data: string }[] }[]
}

interface SessionPayload {
  idea: string
  revisionRequest?: string
  currentPerformance?: {
    title: string
    cast: unknown[]
    cues: { kind: string; text?: string }[]
  }
}

const usage = {
  requests: 3,
  promptTokens: 1200,
  completionTokens: 800,
  cachedInputTokens: 100,
  costUsd: 0.012,
  costEstimated: false,
  lastRequest: { promptTokens: 500, completionTokens: 300, cachedInputTokens: 100, costUsd: 0.004 },
}

function response(toolCalls: { id: string; name: string; arguments: unknown }[] = [], state: 'awaiting_tools' | 'complete' = 'awaiting_tools') {
  return {
    sessionId: 'director-session',
    state,
    assistant: { content: '', toolCalls },
    progressLabel: state === 'complete' ? '導演已完成故事與視覺檢視' : '導演正在檢查舞台',
    usage,
    budgetRemainingUsd: 0.988,
    omittedImageCount: 0,
  }
}

async function fulfillJson(route: Route, payload: unknown, status = 200): Promise<void> {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) })
}

async function firstPuppetId(page: Page): Promise<string> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const get = database.transaction('projects', 'readonly').objectStore('projects').get('current')
      get.onerror = () => reject(get.error)
      get.onsuccess = () => {
        resolve(get.result.puppets[0].id)
        database.close()
      }
    }
  }))
}

async function savedProject(page: Page): Promise<unknown> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const get = database.transaction('projects', 'readonly').objectStore('projects').get('current')
      get.onerror = () => reject(get.error)
      get.onsuccess = () => {
        resolve({
          scene: get.result.scene,
          lighting: get.result.lighting,
          puppets: get.result.puppets.map((puppet: Record<string, unknown>) => ({
            id: puppet.id, name: puppet.name, x: puppet.x, y: puppet.y, scale: puppet.scale,
            rotation: puppet.rotation, flipX: puppet.flipX,
          })),
        })
        database.close()
      }
    }
  }))
}

function candidate(puppetId: string) {
  return {
    format: 'shadowplay-performance',
    version: 1,
    title: '導演的新故事',
    cast: [{ id: puppetId, name: '舞台原名' }],
    cues: [
      { kind: 'scene', scene: 'moonlight', duration: 1 },
      { kind: 'enter', puppetId, x: 350, y: 450, from: 'left', duration: 1 },
      { kind: 'say', puppetId, text: '我看見月亮了！', duration: 4 },
      { kind: 'move', puppetId, x: 720, y: 390, duration: 1 },
      { kind: 'say', puppetId, text: '謝謝你陪我冒險。', duration: 4 },
    ],
  }
}

function finishArguments() {
  return {
    summary: '完成一段溫柔的月夜冒險。',
    narrativeReview: '開場、發現與結尾彼此連貫。',
    visualReview: '已檢視真實渲染關鍵格，角色與台詞框可見。',
    remainingConcerns: '志工仍應在正式演出前閱讀台詞。',
  }
}

async function mockDirector(page: Page, options: { failFirstRender?: boolean; holdTurn?: boolean; reviseAfterRender?: boolean } = {}) {
  const requests: { headers: Record<string, string>; payload: TurnPayload }[] = []
  const sessions: SessionPayload[] = []
  let renderFailures = options.failFirstRender ? 1 : 0
  let revised = false
  let cancelled = false
  let releaseTurn: (() => void) | null = null
  await page.route('**/api/director/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    expect(request.headers().authorization).toBeUndefined()
    expect(request.headers()['x-api-key']).toBeUndefined()
    if (url.pathname.endsWith('/status')) {
      await fulfillJson(route, { configured: true, model: 'deepseek-flash', maxTurns: 12, budgetUsd: 1, remainingBudgetUsd: 0.988 })
      return
    }
    if (request.method() === 'DELETE') {
      cancelled = true
      releaseTurn?.()
      await fulfillJson(route, { ok: true })
      return
    }
    if (url.pathname.endsWith('/sessions')) {
      const payload = request.postDataJSON() as SessionPayload
      sessions.push(payload)
      await fulfillJson(route, response([
        { id: 'inspect', name: 'inspect_assets', arguments: { assetIds: [(await firstPuppetId(page))] } },
        { id: 'write', name: 'write_candidate', arguments: { ...candidate(await firstPuppetId(page)), title: payload.idea } },
        { id: 'validate', name: 'validate_candidate', arguments: {} },
      ]))
      return
    }
    if (url.pathname.endsWith('/turn')) {
      const payload = request.postDataJSON() as TurnPayload
      requests.push({ headers: request.headers(), payload })
      const names = payload.results.map((result) => result.name)
      if (names.includes('render_keyframes') && renderFailures > 0) {
        renderFailures -= 1
        await fulfillJson(route, { error: { code: 'provider_network', message: '導演服務暫時中斷。' }, budgetRemainingUsd: 0.988 }, 503)
        return
      }
      if (options.holdTurn && !cancelled) {
        await new Promise<void>((resolve) => { releaseTurn = resolve })
        await fulfillJson(route, { error: { code: 'request_cancelled', message: '已取消。' } }, 499)
        return
      }
      if (names.includes('write_candidate')) {
        await fulfillJson(route, response([{ id: 'render', name: 'render_keyframes', arguments: { cueIndexes: [2], position: 'middle' } }]))
        return
      }
      if (names.includes('revise_candidate')) {
        await fulfillJson(route, response([{ id: 'render-revised', name: 'render_keyframes', arguments: { cueIndexes: [2], position: 'middle' } }]))
        return
      }
      if (names.includes('render_keyframes')) {
        if (options.reviseAfterRender && !revised) {
          revised = true
          await fulfillJson(route, response([
            { id: 'revise', name: 'revise_candidate', arguments: { operations: [{ op: 'update_cue', index: 1, patch: { x: 610, scale: 1.15 } }] } },
            { id: 'validate-revised', name: 'validate_candidate', arguments: {} },
          ]))
          return
        }
        await fulfillJson(route, response([{ id: 'finish', name: 'finish_direction', arguments: finishArguments() }]))
        return
      }
      if (names.includes('finish_direction')) {
        await fulfillJson(route, response([], 'complete'))
        return
      }
      await fulfillJson(route, { error: { code: 'provider_workflow_violation', message: '未預期的工具順序。' } }, 502)
      return
    }
    await fulfillJson(route, { error: { code: 'not_found', message: '未知導演路由。' } }, 404)
  })
  return { requests, sessions, wasCancelled: () => cancelled }
}

test('sends the complete current performance when revising or continuing a story', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const before = await savedProject(page)
  const mock = await mockDirector(page)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.getByRole('textbox', { name: /今天想去哪裡/ }).fill('小赤龍尋找遺落的月亮')
  await page.getByRole('button', { name: '編一個故事草稿', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '故事名稱' })).not.toHaveValue('')
  const originalTitle = await page.getByRole('textbox', { name: '故事名稱' }).inputValue()
  await page.getByRole('radio', { name: '修改或延續目前故事', exact: true }).check()
  await page.getByRole('textbox', { name: '修改或延續要求' }).fill('保留原本的全部段落，在結尾加一段大家約定再見面的續集開場。')
  await page.getByRole('checkbox', { name: /我授權/ }).check()
  await page.getByRole('button', { name: '開始 AI 導演', exact: true }).click()
  await expect.poll(() => mock.sessions.length).toBe(1)
  const session = mock.sessions[0]
  expect(session.revisionRequest).toBe('保留原本的全部段落，在結尾加一段大家約定再見面的續集開場。')
  expect(session.currentPerformance?.title).toBe(originalTitle)
  expect(session.currentPerformance?.cast.length).toBeGreaterThan(0)
  expect(session.currentPerformance?.cues.length).toBeGreaterThan(3)
  expect(session.currentPerformance?.cues.some((cue) => cue.kind === 'say' && cue.text)).toBe(true)
  await expect(page.getByRole('textbox', { name: '故事名稱' })).toHaveValue(originalTitle)
  expect(await savedProject(page)).toEqual(before)
})

test('requires consent, renders real frames, reviews them, and applies only on request', async ({ page }) => {
  const puppetId = await page.goto('/').then(async () => {
    await expect(page.getByRole('listitem')).toHaveCount(3)
    return firstPuppetId(page)
  })
  const before = await savedProject(page)
  await mockDirector(page)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'AI 導演工作台' })).toBeVisible()
  await expect(page.locator('.director-model')).toHaveText('deepseek-flash')
  const start = page.getByRole('button', { name: '開始 AI 導演', exact: true })
  await expect(start).toBeDisabled()
  await page.getByRole('checkbox', { name: /我授權/ }).check()
  await page.getByRole('textbox', { name: /今天想去哪裡/ }).fill('小赤龍的月夜冒險')
  await expect(start).toBeEnabled()
  await start.click()
  const apply = page.getByRole('button', { name: '套用導演結果', exact: true })
  await expect(apply).toBeEnabled({ timeout: 20_000 })
  await expect(page.getByRole('heading', { name: '小赤龍的月夜冒險' })).toBeVisible()
  await expect(page.locator('.director-frames img')).toHaveCount(1)
  const rendered = await page.locator('.director-frames img').evaluate((image: HTMLImageElement) => ({ complete: image.complete, width: image.naturalWidth, source: image.src }))
  expect(rendered.complete).toBe(true)
  expect(rendered.width).toBe(1200)
  expect(rendered.source.startsWith('data:image/webp;base64,')).toBe(true)
  await expect(page.locator('.director-review')).toContainText('已檢視真實渲染關鍵格')
  await expect(page.locator('.director-usage')).toContainText('$0.0120')
  await expect(page.locator('.director-usage')).toContainText('$0.9880')
  await expect(page.getByRole('textbox', { name: '故事名稱' })).not.toHaveValue('小赤龍的月夜冒險')
  expect(await savedProject(page)).toEqual(before)
  await page.screenshot({ path: 'artifacts/phase3-3/director-review-desktop.png', fullPage: true })

  await apply.click()
  await expect(page.getByRole('textbox', { name: '故事名稱' })).toHaveValue('小赤龍的月夜冒險')
  await expect(page.locator('.story-script')).toContainText('謝謝你陪我冒險。')
  expect(await savedProject(page)).toEqual(before)
  await expect(page.locator('.magic-notice')).toContainText('尚未改動已保存舞台')
})

test('retries identical rendered tool results without rendering twice', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const mock = await mockDirector(page, { failFirstRender: true })
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.getByRole('checkbox', { name: /我授權/ }).check()
  await page.getByRole('button', { name: '開始 AI 導演', exact: true }).click()
  await expect(page.locator('.director-error')).toContainText('暫時中斷', { timeout: 20_000 })
  await expect(page.locator('.director-frames img')).toHaveCount(1)
  const retry = page.getByRole('button', { name: '重試導演回合', exact: true })
  await expect(retry).toBeEnabled()
  await retry.click()
  await expect(page.getByRole('button', { name: '套用導演結果', exact: true })).toBeEnabled({ timeout: 20_000 })
  expect(mock.requests).toHaveLength(4)
  expect(mock.requests[2].payload).toEqual(mock.requests[1].payload)
  expect(mock.requests[2].headers.authorization).toBeUndefined()
  expect(mock.requests[2].payload.results[0].images).toHaveLength(1)
  await expect(page.locator('.director-frames img')).toHaveCount(1)
})

test('cancels an active server session without applying a candidate', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const before = await savedProject(page)
  const mock = await mockDirector(page, { holdTurn: true })
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.getByRole('checkbox', { name: /我授權/ }).check()
  await page.getByRole('button', { name: '開始 AI 導演', exact: true }).click()
  const cancel = page.getByRole('button', { name: '取消導演工作', exact: true })
  await expect(cancel).toBeVisible()
  await expect.poll(() => mock.requests.length).toBe(1)
  await cancel.click()
  await expect(page.locator('.director-live-status')).toHaveText('已取消導演工作')
  await expect.poll(mock.wasCancelled).toBe(true)
  await expect(page.getByRole('button', { name: '套用導演結果', exact: true })).toHaveCount(0)
  expect(await savedProject(page)).toEqual(before)
})

test.describe('mobile director', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('reflows controls without overflow or undersized touch targets', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('listitem')).toHaveCount(3)
    await mockDirector(page)
    await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'AI 導演工作台' })).toBeVisible()
    const dimensions = await page.evaluate(() => ({
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      smallButtons: Array.from(document.querySelectorAll('.director-panel button')).filter((button) => {
        const rectangle = button.getBoundingClientRect()
        return rectangle.width > 0 && rectangle.height > 0 && rectangle.height < 44
      }).length,
    }))
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewport)
    expect(dimensions.smallButtons).toBe(0)
    await page.screenshot({ path: 'artifacts/phase3-3/director-mobile.png', fullPage: true })
  })
})
