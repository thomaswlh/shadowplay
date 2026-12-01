import { expect, test as base, type Page } from '@playwright/test'
import { readFile, stat } from 'node:fs/promises'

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
            role: puppet.role,
            layer: puppet.layer,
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

test('prepares, edits, validates, and controls a story without changing the saved project', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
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
  await page.getByRole('textbox', { name: '故事名稱' }).fill('小赤龍與月兔、會跳舞的花的新故事')

  await page.getByRole('button', { name: '用外部 AI 幫我編' }).click()
  const selectedPrompt = await page.getByRole('textbox', { name: 'AI 導演指引' }).inputValue()
  expect(selectedPrompt).toContain('小赤龍（示範）')
  expect(selectedPrompt).toContain('role: character；目前圖片')
  expect(selectedPrompt).toContain('固定 1200×750')
  expect(selectedPrompt).not.toContain('月兔（示範）')
  expect(selectedPrompt).not.toContain('會跳舞的花（示範）')
  expect(selectedPrompt).not.toContain('512 KB')
  expect(selectedPrompt).not.toContain('600 秒')
  await page.getByRole('button', { name: '複製導演指引' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(selectedPrompt)
  await page.getByRole('button', { name: '關閉視窗' }).click()
  await page.getByRole('textbox', { name: '故事名稱' }).fill('小赤龍（示範）的森林裡的秘密')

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
  await page.getByRole('button', { name: '關閉視窗' }).click()
  await expect(page.locator('.app-alert')).toContainText('JSON 格式不完整')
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
    name: 'malformed-large-story.json',
    mimeType: 'application/json',
    buffer: Buffer.concat([Buffer.from('{'), Buffer.alloc(513 * 1024, 32)]),
  })
  await expect(page.getByRole('alert')).toContainText('JSON 格式不完整')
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

test('keeps manual undo isolated while Magic Theatre is open', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const original = await readProject(page) as { puppets: [{ x: number }] }
  await page.locator('canvas.theatre-canvas').focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await readProject(page)).puppets[0].x).toBe(original.puppets[0].x + 12)

  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.keyboard.press('Control+z')
  expect((await readProject(page)).puppets[0].x).toBe(original.puppets[0].x + 12)
  await page.getByRole('button', { name: '回到皮影戲' }).click()
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await readProject(page)).puppets[0].x).toBe(original.puppets[0].x)
})

test('waits for complete speech, preserves long narration, and renders toggleable bubbles', async ({ page }) => {
  await page.addInitScript(() => {
    type MockUtterance = {
      text: string
      voice: SpeechSynthesisVoice | null
      lang: string
      rate: number
      pitch: number
      volume: number
      onstart: (() => void) | null
      onend: (() => void) | null
      onerror: (() => void) | null
    }
    let active: MockUtterance | null = null
    const voice = { voiceURI: 'mock-zh-tw', name: 'Mock Mandarin', lang: 'zh-TW', localService: true, default: true } as SpeechSynthesisVoice
    class Utterance implements MockUtterance {
      text: string
      voice: SpeechSynthesisVoice | null = null
      lang = ''
      rate = 1
      pitch = 1
      volume = 1
      onstart: (() => void) | null = null
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(text: string) { this.text = text }
    }
    const synth = {
      getVoices: () => [voice],
      speak: (utterance: MockUtterance) => {
        active = utterance
        queueMicrotask(() => utterance.onstart?.())
      },
      cancel: () => { active = null },
      pause: () => {},
      resume: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as SpeechSynthesis
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: Utterance })
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth })
    ;(window as unknown as { releaseMockSpeech: () => void }).releaseMockSpeech = () => {
      const utterance = active
      active = null
      utterance?.onend?.()
    }
    ;(window as unknown as { hasMockSpeech: () => boolean }).hasMockSpeech = () => active?.text === '這是一段沒有被截斷的開場旁白。'.repeat(30)
  })
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const puppetId = await firstPuppetId(page)
  const longNarration = '這是一段沒有被截斷的開場旁白。'.repeat(30)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await importStory(page, JSON.stringify({
    format: 'shadowplay-performance',
    version: 1,
    title: '完整說完再換下一句',
    cast: [{ id: puppetId, name: '小赤龍（示範）' }],
    cues: [
      { kind: 'scene', scene: 'traditional', duration: 0.5 },
      { kind: 'narrate', text: longNarration, duration: 0.5 },
      { kind: 'say', puppetId, text: '下一句台詞', duration: 30 },
    ],
  }))
  await page.getByRole('button', { name: '檢查故事並開始演出' }).click()
  await page.getByRole('button', { name: '開始故事' }).click()
  await expect(page.locator('.magic-subtitle p')).toHaveText(longNarration)
  await page.waitForTimeout(900)
  await expect(page.locator('.magic-subtitle p')).toHaveText(longNarration)
  await expect.poll(() => page.evaluate(() => (window as unknown as { hasMockSpeech: () => boolean }).hasMockSpeech())).toBe(true)

  await page.evaluate(() => (window as unknown as { releaseMockSpeech: () => void }).releaseMockSpeech())
  await expect(page.locator('.magic-subtitle p')).toHaveText('下一句台詞')
  await page.evaluate(() => (window as unknown as { releaseMockSpeech: () => void }).releaseMockSpeech())
  await page.getByRole('button', { name: '暫停', exact: true }).click()
  await page.getByRole('button', { name: '繼續', exact: true }).click()
  await expect(page.locator('.magic-narrator-status')).not.toContainText('逾時')
  const canvas = page.locator('canvas.theatre-canvas')
  const withBubble = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  await page.getByRole('button', { name: '隱藏台詞框' }).click()
  await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(withBubble)
  await page.getByRole('button', { name: '顯示台詞框' }).click()
  await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(withBubble)
})

test('keeps very long edited dialogue playable without a per-cue duration cap', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  const dialogue = '這是一段沒有字數上限的長台詞。'.repeat(100)
  const expectedSeconds = Math.max(1, Math.round(dialogue.length * 0.42 * 10) / 10)
  await page.locator('.story-cue--narrate textarea').first().fill(dialogue)
  await expect(page.locator('.story-cue--narrate small').first()).toHaveText(`${expectedSeconds} 秒`)
  await page.getByRole('button', { name: '檢查故事並開始演出' }).click()
  await expect(page.getByRole('button', { name: '開始故事' })).toBeVisible()
  await page.getByRole('button', { name: '關閉朗讀' }).click()
  await page.getByRole('button', { name: '開始故事' }).click()
  await expect(page.locator('.magic-subtitle p')).toHaveText(dialogue, { timeout: 10_000 })
  await page.getByRole('button', { name: '離開故事', exact: true }).click()
})

test('accepts and downloads a valid story over 512 KB without changing the saved project', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const originalProject = await readProject(page)
  const puppetId = await firstPuppetId(page)
  const dialogue = '這是一段完整保留的長旁白。'.repeat(14_000)
  const source = JSON.stringify({
    format: 'shadowplay-performance',
    version: 1,
    title: '超過舊檔上限的完整故事',
    cast: [{ id: puppetId, name: '外部名字' }],
    cues: [
      { kind: 'scene', scene: 'traditional', duration: 0 },
      { kind: 'enter', puppetId, x: 350, y: 450, duration: 0 },
      { kind: 'narrate', text: dialogue, duration: 601 },
    ],
  })
  expect(Buffer.byteLength(source)).toBeGreaterThan(512 * 1024)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.locator('.magic-theatre input[type=file]').setInputFiles({
    name: 'large-valid-story.json',
    mimeType: 'application/json',
    buffer: Buffer.from(source),
  })
  await expect(page.getByRole('textbox', { name: '故事名稱' })).toHaveValue('超過舊檔上限的完整故事')
  await expect(page.locator('.story-duration')).toHaveText('約 10:01')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '下載故事 JSON' }).click()
  const download = await downloadPromise
  const downloadPath = await download.path()
  if (!downloadPath) throw new Error('Story download path unavailable')
  expect((await stat(downloadPath)).size).toBeGreaterThan(512 * 1024)
  const downloaded = JSON.parse(await readFile(downloadPath, 'utf8'))
  expect(downloaded.cues.at(-1).text).toBe(dialogue)
  await page.getByRole('button', { name: '回到皮影戲' }).click()
  expect(await readProject(page)).toEqual(originalProject)
})

test('advances zero-duration cues and keeps a long timeline controllable', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const puppetId = await firstPuppetId(page)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await importStory(page, JSON.stringify({
    format: 'shadowplay-performance',
    version: 1,
    title: '瞬間切換與長時間演出',
    cast: [{ id: puppetId, name: '小赤龍' }],
    cues: [
      { kind: 'scene', scene: 'traditional', duration: 0 },
      { kind: 'enter', puppetId, x: 350, y: 450, duration: 0 },
      { kind: 'narrate', text: '瞬間', duration: 0 },
      { kind: 'move', puppetId, x: 700, y: 420, scale: 1.1, layer: 20, duration: 0 },
      { kind: 'narrate', text: '接下來是長時間的旁白。', duration: 601 },
    ],
  }))
  await page.getByRole('button', { name: '檢查故事並開始演出' }).click()
  await page.getByRole('button', { name: '關閉朗讀' }).click()
  const progress = page.getByRole('progressbar', { name: '故事進度' })
  await expect(progress).toHaveAttribute('max', '601')
  await page.getByRole('button', { name: '開始故事' }).click()
  await expect(page.locator('.magic-subtitle p')).toHaveText('接下來是長時間的旁白。')
  await expect.poll(async () => Number(await progress.getAttribute('value'))).toBeGreaterThan(0)
  await page.getByRole('button', { name: '暫停', exact: true }).click()
  const paused = await progress.getAttribute('value')
  await page.waitForTimeout(200)
  expect(await progress.getAttribute('value')).toBe(paused)
  await page.getByRole('button', { name: '繼續', exact: true }).click()
  await expect.poll(async () => Number(await progress.getAttribute('value'))).toBeGreaterThan(Number(paused))
  await expect(page.locator('.magic-narrator-status')).not.toContainText('逾時')
  await page.getByRole('button', { name: '從頭重播' }).click()
  await expect(page.locator('.magic-subtitle p')).toHaveText('接下來是長時間的旁白。')
  await page.getByRole('button', { name: '停止並離開' }).click()
  await expect(page.getByRole('heading', { name: '誰來演故事？' })).toBeVisible()
})

test('uses every selected puppet in a cast larger than the old limit', async ({ page }) => {
  await page.goto('/')
  for (let index = 0; index < 6; index += 1) {
    await page.getByRole('button', { name: '複製角色', exact: true }).click()
    await expect(page.getByRole('listitem')).toHaveCount(4 + index)
  }
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  while (await page.locator('.magic-cast-option input:not(:checked)').count() > 0) {
    await page.locator('.magic-cast-option input:not(:checked)').first().check()
  }
  await page.getByRole('button', { name: '編一個故事草稿' }).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(9)
  await expect(page.locator('.story-cue--enter')).toHaveCount(9)
  const firstEntrance = page.locator('.story-cue--enter').first()
  const canvas = page.locator('canvas.theatre-canvas')
  const beforePlacementEdit = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  await firstEntrance.getByRole('spinbutton', { name: /大小倍率/ }).fill('0.65')
  await firstEntrance.getByRole('spinbutton', { name: /圖層/ }).fill('7')
  await expect(firstEntrance.locator('p')).toContainText('大小 65%')
  await expect(firstEntrance.locator('p')).toContainText('第 7 層')
  await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(beforePlacementEdit)
  await page.getByRole('button', { name: '用外部 AI 幫我編' }).click()
  const prompt = await page.getByRole('textbox', { name: 'AI 導演指引' }).inputValue()
  expect(prompt.match(/\(id: /g)).toHaveLength(9)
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
  await page.locator('.magic-voice-settings summary').focus()
  await page.keyboard.press('Space')
  await expect(page.locator('.magic-voice-settings')).toHaveAttribute('open', '')
  await page.keyboard.press('Space')
  await expect(page.locator('.magic-voice-settings')).not.toHaveAttribute('open', '')
  await page.locator('.magic-voice-settings summary').click()
  await expect(page.getByRole('combobox', { name: '旁白聲音' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: '小赤龍（示範）的聲音' })).toBeVisible()
  await expect(page.getByRole('button', { name: '試聽第一個角色' })).toBeVisible()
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

test('keeps preparation usable at tablet and small-laptop widths', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  for (const width of [700, 1000]) {
    await page.setViewportSize({ width, height: 900 })
    const dimensions = await page.evaluate(() => ({
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      setupTop: document.querySelector('.magic-setup')!.getBoundingClientRect().top,
      previewTop: document.querySelector('.magic-preview')!.getBoundingClientRect().top,
    }))
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewport)
    if (width === 700) expect(dimensions.setupTop).toBeLessThan(dimensions.previewTop)
    await page.screenshot({ path: `artifacts/phase3-1/magic-${width}px.png`, fullPage: true })
  }
})

test('scrubs the complete story timeline with real sampled stage states', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  const puppetId = await firstPuppetId(page)
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await importStory(page, JSON.stringify({
    format: 'shadowplay-performance',
    version: 1,
    title: '完整時間軸',
    cast: [{ id: puppetId, name: '小赤龍' }],
    cues: [
      { kind: 'scene', scene: 'traditional', duration: 1 },
      { kind: 'enter', puppetId, x: 350, y: 450, from: 'left', duration: 1 },
      { kind: 'say', puppetId, text: '第一句台詞', duration: 4 },
      { kind: 'move', puppetId, x: 700, y: 420, duration: 1 },
      { kind: 'say', puppetId, text: '最後一句台詞', duration: 4 },
    ],
  }))

  const timeline = page.getByRole('slider', { name: '故事時間軸' })
  await expect(timeline).toHaveAttribute('max', '11000')
  await expect(timeline).toHaveValue('4000')
  const canvas = page.locator('canvas.theatre-canvas')
  const dialogueFrame = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  await timeline.focus()
  await page.keyboard.press('End')
  await expect(timeline).toHaveValue('11000')
  await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(dialogueFrame)
  await page.keyboard.press('Home')
  await expect(timeline).toHaveValue('0')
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
      setupTop: document.querySelector('.magic-setup')!.getBoundingClientRect().top,
      previewTop: document.querySelector('.magic-preview')!.getBoundingClientRect().top,
      smallButtons: Array.from(document.querySelectorAll('button')).filter((button) => {
        const rectangle = button.getBoundingClientRect()
        return rectangle.width > 0 && rectangle.height > 0 && rectangle.height < 44
      }).length,
    }))
    expect(preparation.scrollWidth).toBeLessThanOrEqual(preparation.viewport)
    expect(preparation.setupTop).toBeLessThan(preparation.previewTop)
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
    await page.locator('.magic-voice-settings summary').tap()
    const voiceSettings = await page.locator('.magic-voice-settings').evaluate((node) => ({ width: node.getBoundingClientRect().width, scrollWidth: node.scrollWidth }))
    expect(voiceSettings.scrollWidth).toBeLessThanOrEqual(voiceSettings.width)
    await page.screenshot({ path: 'artifacts/phase3/magic-performance-mobile.png', fullPage: true })
    await page.getByRole('button', { name: '開始故事' }).tap()
    await expect.poll(async () => Number(await page.getByRole('progressbar', { name: '故事進度' }).getAttribute('value'))).toBeGreaterThan(0)
    await page.getByRole('button', { name: '暫停', exact: true }).tap()
    await expect(page.locator('.magic-subtitle')).toHaveText('故事暫停中')
    await page.getByRole('button', { name: '停止並離開' }).tap()
    await expect(page.getByRole('heading', { name: '誰來演故事？' })).toBeVisible()
  })
})
