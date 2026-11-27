import { expect, test as base, type Page } from '@playwright/test'

const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await use(errors)
    expect(errors).toEqual([])
  }, { auto: true }],
})

async function readProject(page: Page): Promise<unknown> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(new Error('IndexedDB open failed'))
    request.onsuccess = () => {
      const database = request.result
      const get = database.transaction('projects', 'readonly').objectStore('projects').get('current')
      get.onerror = () => reject(new Error('Project read failed'))
      get.onsuccess = () => {
        const project = get.result
        resolve({
          selectedId: project.selectedId,
          scene: project.scene,
          lighting: project.lighting,
          puppets: project.puppets.map((puppet: Record<string, unknown>) => ({
            id: puppet.id,
            name: puppet.name,
            x: puppet.x,
            y: puppet.y,
            scale: puppet.scale,
            rotation: puppet.rotation,
            flipX: puppet.flipX,
            visible: puppet.visible,
            isExample: puppet.isExample,
          })),
        })
        database.close()
      }
    }
  }))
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

function shortStory(puppetId: string): string {
  return JSON.stringify({
    format: 'shadowplay-performance',
    version: 1,
    title: '小赤龍的勇氣冒險',
    cast: [{ id: puppetId, name: '不可信的外部名字' }],
    cues: [
      { kind: 'scene', scene: 'moonlight', duration: 1 },
      { kind: 'narrate', text: '月亮下，小赤龍準備出發。', duration: 2.5 },
      { kind: 'say', puppetId, text: '我會勇敢向前！', duration: 2.5 },
      { kind: 'enter', puppetId, x: 350, y: 450, from: 'left', duration: 0.6 },
      { kind: 'move', puppetId, x: 700, y: 420, duration: 0.6 },
      { kind: 'action', puppetId, action: 'jump', duration: 0.8 },
      { kind: 'say', puppetId, text: '我做到了！', duration: 2.5 },
      { kind: 'exit', puppetId, to: 'right', duration: 0.5 },
    ],
  })
}

async function importStory(page: Page, source: string): Promise<void> {
  if (await page.getByRole('dialog').count() === 0) {
    await page.getByRole('button', { name: '用外部 AI 幫我編' }).click()
  }
  await page.getByRole('textbox', { name: 'AI 故事 JSON' }).fill(source)
  await page.getByRole('button', { name: '檢查並匯入' }).click()
}

test('prepares, edits, validates, and controls a story without changing the saved project', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const originalProject = await readProject(page)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await expect(page.getByRole('heading', { name: '誰來演故事？' })).toBeVisible()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(3)
  await page.getByRole('button', { name: '去月亮找巨大的冰淇淋', exact: true }).click()
  await expect(page.getByRole('textbox', { name: /今天想去哪裡/ })).toHaveValue('去月亮找巨大的冰淇淋')
  await page.screenshot({ path: 'artifacts/phase3/magic-preparation-desktop.png', fullPage: true })
  await page.getByRole('button', { name: '編一個故事草稿' }).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(3)
  await expect(page.locator('.story-cue--say')).toHaveCount(2)

  await page.getByRole('checkbox', { name: '月兔（示範）', exact: true }).uncheck()
  await page.getByRole('checkbox', { name: '會跳舞的花（示範）', exact: true }).uncheck()
  await page.getByRole('textbox', { name: /今天想去哪裡/ }).fill('我想去森林，幫迷路的小光蟲找到回家的路。')
  await page.getByRole('button', { name: '編一個故事草稿' }).click()
  await expect(page.getByRole('textbox', { name: '故事名稱' })).toHaveValue(/森林/)
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1)

  const obstacle = page.locator('.story-cue--narrate textarea').nth(2)
  const firstObstacle = await obstacle.inputValue()
  await page.getByRole('button', { name: '換一個故事走向' }).click()
  await expect(obstacle).not.toHaveValue(firstObstacle)
  await page.getByRole('textbox', { name: '小赤龍（示範）', exact: true }).first().fill('我要試試看！')
  await expect(page.getByRole('textbox', { name: '小赤龍（示範）', exact: true }).first()).toHaveValue('我要試試看！')

  await page.getByRole('button', { name: '檢查故事並開始演出' }).click()
  await expect(page.getByRole('heading', { name: '小赤龍（示範）的森林裡的秘密', level: 1 })).toBeVisible()
  await page.screenshot({ path: 'artifacts/phase3/magic-performance-ready.png', fullPage: true })
  await page.getByRole('button', { name: '開始故事' }).click()
  const progress = page.getByRole('progressbar', { name: '故事進度' })
  await expect.poll(async () => Number(await progress.getAttribute('value'))).toBeGreaterThan(0.5)
  await page.getByRole('button', { name: '暫停', exact: true }).click()
  await expect(page.locator('.magic-live-status')).toHaveText('故事已暫停。')
  const pausedProgress = await progress.getAttribute('value')
  const pausedCanvas = await page.locator('canvas.theatre-canvas').evaluate((node: HTMLCanvasElement) => node.toDataURL())
  await page.waitForTimeout(250)
  expect(await progress.getAttribute('value')).toBe(pausedProgress)
  expect(await page.locator('canvas.theatre-canvas').evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(pausedCanvas)
  await page.getByRole('button', { name: '繼續', exact: true }).click()
  await expect.poll(async () => Number(await progress.getAttribute('value'))).toBeGreaterThan(Number(pausedProgress))
  await page.getByRole('button', { name: '從頭重播' }).click()
  await expect.poll(async () => Number(await progress.getAttribute('value'))).toBeLessThan(2)
  await page.getByRole('button', { name: '停止並離開' }).click()
  await expect(page.getByRole('heading', { name: '誰來演故事？' })).toBeVisible()
  expect(await readProject(page)).toEqual(originalProject)

  await importStory(page, '{not-json}')
  await expect(page.getByRole('alert')).toContainText('JSON 格式不完整')
  const puppetId = await firstPuppetId(page)
  await importStory(page, JSON.stringify({
    format: 'shadowplay-performance',
    version: 1,
    title: '不支援動作',
    cast: [{ id: puppetId, name: '小赤龍（示範）' }],
    cues: [
      { kind: 'scene', scene: 'traditional', duration: 1 },
      { kind: 'action', puppetId, action: 'dance', duration: 1 },
      { kind: 'narrate', text: '再見', duration: 2 },
    ],
  }))
  await expect(page.getByRole('alert')).toContainText('不支援的角色動作')
  await page.locator('.magic-theatre input[type=file]').setInputFiles({
    name: 'oversized-story.json',
    mimeType: 'application/json',
    buffer: Buffer.alloc(513 * 1024, 32),
  })
  await expect(page.getByRole('alert')).toContainText('超過 512 KB')
  await importStory(page, shortStory(puppetId))
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '故事名稱' })).toHaveValue('小赤龍的勇氣冒險')
  await expect(page.locator('.story-cue--enter')).toHaveCount(1)
  await expect(page.locator('.story-duration')).toHaveText('約 0:11')
  const storyTitle = page.getByRole('textbox', { name: '故事名稱' })
  await storyTitle.fill('')
  await page.getByRole('button', { name: '下載故事 JSON' }).click()
  await expect(page.locator('.magic-notice')).toContainText('故事名稱')
  await storyTitle.fill('小赤龍的勇氣冒險')
  const storyDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '下載故事 JSON' }).click()
  const storyFile = await storyDownload
  expect(storyFile.suggestedFilename()).toMatch(/^ShadowPlay-故事-.+\.json$/)
  expect(await readProject(page)).toEqual(originalProject)
})

test('supports keyboard playback, narration fallback, and fullscreen controls', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.getByRole('button', { name: '用外部 AI 幫我編' }).click()
  const storyJson = page.getByRole('textbox', { name: 'AI 故事 JSON' })
  await storyJson.click()
  await storyJson.pressSequentially('{broken')
  await expect(storyJson).toBeFocused()
  await page.getByRole('button', { name: '複製導演指引' }).click()
  await expect(page.locator('.magic-notice')).toContainText(/AI 導演指引已複製|無法自動複製/)
  await page.getByRole('button', { name: '關閉視窗' }).click()
  await page.getByRole('button', { name: '檢查故事並開始演出' }).click()
  await expect(page.getByRole('button', { name: '開始故事' })).toBeFocused()
  await expect(page.getByRole('img', { name: /皮影戲舞台/ })).toBeVisible()
  const voice = page.getByRole('combobox', { name: '中文聲音' })
  if (await voice.isVisible()) {
    await voice.selectOption({ index: 0 })
    await expect(page.locator('.magic-narrator-status')).toContainText('朗讀')
  }
  await page.getByRole('button', { name: '關閉朗讀' }).click()
  await expect(page.locator('.magic-narrator-status')).toHaveText('已關閉朗讀，故事仍可透過字幕理解。')
  await page.getByRole('button', { name: '開啟朗讀' }).click()
  await page.getByRole('button', { name: '切換全螢幕' }).click()
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await page.getByRole('button', { name: '切換全螢幕' }).click()
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false)
  await page.getByRole('button', { name: '開始故事' }).click()
  await page.locator('.magic-performance').focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '繼續', exact: true })).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '暫停', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: '誰來演故事？' })).toBeVisible()
})

test('offers a recoverable empty state and routes to artwork import', async ({ page }) => {
  await page.goto('/')
  for (let remaining = 3; remaining > 0; remaining -= 1) {
    await page.getByRole('button', { name: '移除角色', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: '移除角色', exact: true }).click()
    await expect(page.getByRole('listitem')).toHaveCount(remaining - 1)
  }
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await expect(page.getByRole('heading', { name: '先讓孩子做的角色登上舞台' })).toBeVisible()
  await page.getByRole('button', { name: '加入第一件作品', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: '關閉視窗' }).click()
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await expect(page.getByRole('heading', { name: '先讓孩子做的角色登上舞台' })).toBeVisible()
  await page.getByRole('button', { name: '回到皮影戲', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(0)
})

test('production plays an imported prepared story to completion with external internet blocked', async ({ page, context }) => {
  const requests: string[] = []
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.protocol === 'data:' || url.protocol === 'blob:') {
      requests.push(route.request().url())
      await route.continue()
    } else {
      await route.abort('internetdisconnected')
    }
  })
  await page.goto('http://127.0.0.1:4173')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const originalProject = await readProject(page)
  const puppetId = await firstPuppetId(page)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.locator('.magic-theatre input[type=file]').setInputFiles({
    name: 'prepared-story.json',
    mimeType: 'application/json',
    buffer: Buffer.from(shortStory(puppetId)),
  })
  await expect(page.getByRole('textbox', { name: '故事名稱' })).toHaveValue('小赤龍的勇氣冒險')
  await page.getByRole('button', { name: '檢查故事並開始演出' }).click()
  await page.getByRole('button', { name: '開始故事' }).click()
  await expect(page.getByRole('heading', { name: '謝謝今天的冒險' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('progressbar', { name: '故事進度' })).toHaveAttribute('value', '11')
  await expect(page.locator('.magic-subtitle')).toHaveText('故事結束，可按「再看一次」重播。')
  await expect(page.locator('.magic-live-status')).toHaveText('故事已結束。')
  await expect(page.getByRole('button', { name: '再看一次' })).toBeFocused()
  await page.screenshot({ path: 'artifacts/phase3/magic-offline-complete.png', fullPage: true })
  await page.getByRole('button', { name: '再看一次' }).click()
  await expect.poll(async () => Number(await page.getByRole('progressbar', { name: '故事進度' }).getAttribute('value'))).toBeGreaterThan(0)
  await page.getByRole('button', { name: '離開故事', exact: true }).click()
  await page.getByRole('button', { name: '回到皮影戲' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(3)
  expect(await readProject(page)).toEqual(originalProject)
  expect(requests.filter((url) => /^https?:/.test(url)).every((url) => url.startsWith('http://127.0.0.1:4173'))).toBe(true)
})

test.describe('mobile magic theatre', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('reflows preparation, import, and playback without overflow', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).tap()
    await expect(page.getByRole('heading', { name: '誰來演故事？' })).toBeVisible()
    const preparation = await page.evaluate(() => ({
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      smallButtons: Array.from(document.querySelectorAll('button')).filter((button) => {
        const rectangle = button.getBoundingClientRect()
        return rectangle.width > 0 && rectangle.height > 0 && rectangle.height < 44
      }).length,
    }))
    expect(preparation.scrollWidth).toBeLessThanOrEqual(preparation.viewport)
    expect(preparation.smallButtons).toBe(0)
    await page.screenshot({ path: 'artifacts/phase3/magic-preparation-mobile.png', fullPage: true })

    await page.getByRole('button', { name: '用外部 AI 幫我編' }).tap()
    await expect(page.getByRole('dialog')).toBeVisible()
    const dialog = await page.getByRole('dialog').evaluate((node) => ({ width: node.getBoundingClientRect().width, scrollWidth: node.scrollWidth }))
    expect(dialog.width).toBeLessThanOrEqual(390)
    expect(dialog.scrollWidth).toBeLessThanOrEqual(390)
    await page.screenshot({ path: 'artifacts/phase3/magic-import-mobile.png', fullPage: true })
    await page.getByRole('button', { name: '關閉視窗' }).tap()

    await page.getByRole('button', { name: '檢查故事並開始演出' }).tap()
    await expect(page.getByRole('button', { name: '開始故事' })).toBeVisible()
    const playback = await page.evaluate(() => ({
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      smallButtons: Array.from(document.querySelectorAll('button')).filter((button) => {
        const rectangle = button.getBoundingClientRect()
        return rectangle.width > 0 && rectangle.height > 0 && rectangle.height < 44
      }).length,
    }))
    expect(playback.scrollWidth).toBeLessThanOrEqual(playback.viewport)
    expect(playback.smallButtons).toBe(0)
    await page.screenshot({ path: 'artifacts/phase3/magic-performance-mobile.png', fullPage: true })
    await page.getByRole('button', { name: '開始故事' }).tap()
    await expect.poll(async () => Number(await page.getByRole('progressbar', { name: '故事進度' }).getAttribute('value'))).toBeGreaterThan(0)
    await page.getByRole('button', { name: '暫停', exact: true }).tap()
    await expect(page.locator('.magic-subtitle')).toHaveText('故事暫停中')
    await page.getByRole('button', { name: '停止並離開' }).tap()
    await expect(page.getByRole('heading', { name: '誰來演故事？' })).toBeVisible()
  })
})
