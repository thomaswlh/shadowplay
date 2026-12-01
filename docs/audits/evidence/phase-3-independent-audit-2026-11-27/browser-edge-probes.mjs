import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const baseURL = process.env.SHADOWPLAY_URL ?? 'http://127.0.0.1:4173'
const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const evidenceURL = new URL('./', import.meta.url)
const evidencePath = (name) => fileURLToPath(new URL(name, evidenceURL))
const browser = await chromium.launch({ executablePath: systemChrome, headless: true })
const results = {
  startedAt: new Date().toISOString(),
  baseURL,
  browser: 'Google Chrome headless, isolated contexts',
  status: 'running',
  narration: {},
  fullscreen: {},
  promptCast: {},
  castLimit: {},
  responsive: [],
  externalRequests: [],
}

const wirePage = (page, errors) => {
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
}

const routeContext = async (context, unsupportedFullscreen = false) => {
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') await route.continue()
    else {
      results.externalRequests.push(url.href)
      await route.abort()
    }
  })
  await context.addInitScript((disableFullscreen) => {
    window.__auditSpeech = []
    if (disableFullscreen) Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: undefined })
    const synth = window.speechSynthesis
    if (!synth) return
    for (const name of ['speak', 'cancel', 'pause', 'resume']) {
      const original = synth[name].bind(synth)
      try {
        synth[name] = (utterance) => {
          window.__auditSpeech.push({ event: name, text: utterance?.text ?? '', voice: utterance?.voice?.name ?? '', at: Math.round(performance.now()) })
          if (name === 'speak' && utterance) {
            for (const event of ['start', 'end', 'error']) {
              const handler = utterance[`on${event}`]
              utterance[`on${event}`] = (detail) => {
                window.__auditSpeech.push({ event: `utterance-${event}`, text: utterance.text, error: detail?.error ?? '', at: Math.round(performance.now()) })
                handler?.(detail)
              }
            }
          }
          return original(utterance)
        }
      } catch {}
    }
  }, unsupportedFullscreen)
}

const openMagic = async (page) => {
  await page.goto(baseURL)
  await page.getByRole('listitem').first().waitFor()
  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.getByRole('heading', { name: '誰來演故事？', exact: true }).waitFor()
}

const importStory = async (page, story) => {
  await page.locator('.story-review-actions input[type="file"]').setInputFiles({
    name: 'audit-story.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(story)),
  })
  await page.waitForFunction((title) => document.querySelector('.story-title-field input')?.value === title, story.title)
}

const startStory = async (page) => {
  await page.getByRole('button', { name: '檢查故事並開始演出', exact: true }).click()
  await page.getByRole('button', { name: '開始故事', exact: true }).waitFor()
  await page.getByRole('button', { name: '開始故事', exact: true }).click()
}

const progress = (page) => page.locator('progress').evaluate((element) => element.value)
const speech = (page) => page.evaluate(() => window.__auditSpeech)
const story = (title, cues) => ({
  format: 'shadowplay-performance',
  version: 1,
  title,
  cast: [{ id: 'example-1', name: '小赤龍（示範）' }],
  cues,
})

try {
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    await routeContext(context)
    const errors = []
    const page = await context.newPage()
    wirePage(page, errors)
    await openMagic(page)
    const opening = '開場第一句必須被朗讀。'
    await importStory(page, story('開場旁白探測', [
      { kind: 'narrate', text: opening, duration: 2.5 },
      { kind: 'enter', puppetId: 'example-1', x: 350, y: 455, from: 'left', duration: 0.6 },
      { kind: 'say', puppetId: 'example-1', text: '第二句應該被朗讀。', duration: 2.5 },
      { kind: 'exit', puppetId: 'example-1', to: 'right', duration: 0.5 },
      { kind: 'light', intensity: 80, duration: 1 },
    ]))
    await startStory(page)
    await page.getByText(opening, { exact: true }).waitFor()
    await page.waitForFunction(() => document.querySelector('progress')?.value > 4.2)
    const events = await speech(page)
    results.narration.firstCue = {
      openingSubtitleVisible: true,
      openingSpoken: events.some((event) => event.event === 'speak' && event.text === opening),
      laterCueSpoken: events.some((event) => event.event === 'speak' && event.text === '第二句應該被朗讀。'),
      progress: await progress(page),
      events,
    }

    await page.getByRole('button', { name: '停止並離開', exact: true }).click()
    await page.getByRole('button', { name: '回到皮影戲', exact: true }).click()
    await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
    const longLine = '這是一句刻意寫得很長、需要超過兩點五秒才能朗讀完的角色台詞。'.repeat(8).slice(0, 180)
    await importStory(page, story('台詞長度探測', [
      { kind: 'scene', scene: 'traditional', duration: 1 },
      { kind: 'say', puppetId: 'example-1', text: longLine, duration: 2.5 },
      { kind: 'action', puppetId: 'example-1', action: 'jump', duration: 0.8 },
      { kind: 'say', puppetId: 'example-1', text: '下一句打斷前一句。', duration: 2.5 },
      { kind: 'exit', puppetId: 'example-1', to: 'right', duration: 0.5 },
      { kind: 'light', intensity: 80, duration: 1 },
    ]))
    await startStory(page)
    await page.waitForFunction((text) => window.__auditSpeech.some((event) => event.event === 'speak' && event.text === text), longLine)
    await page.waitForFunction(() => window.__auditSpeech.some((event) => event.event === 'speak' && event.text === '下一句打斷前一句。'))
    const longEvents = await speech(page)
    const firstSpeak = longEvents.findIndex((event) => event.event === 'speak' && event.text === longLine)
    const nextSpeak = longEvents.findIndex((event) => event.event === 'speak' && event.text === '下一句打斷前一句。')
    const between = longEvents.slice(firstSpeak, nextSpeak + 1)
    const firstStart = longEvents[firstSpeak]?.at ?? 0
    results.narration.longSpeech = {
      longLineLength: longLine.length,
      configuredDuration: 2.5,
      nextCueStartedAt: longEvents[nextSpeak]?.at ?? 0,
      millisecondsBeforeNextSpeech: (longEvents[nextSpeak]?.at ?? 0) - firstStart,
      cancelledBeforeNextSpeech: between.some((event) => event.event === 'cancel'),
      firstUtteranceEndedBeforeNextSpeech: between.some((event) => event.event === 'utterance-end' && event.text === longLine),
      events: longEvents,
    }

    await page.getByRole('button', { name: '停止並離開', exact: true }).click()
    await page.getByRole('button', { name: '回到皮影戲', exact: true }).click()
    await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
    const toggledLine = '這一句正在朗讀時，志工關閉再開啟朗讀。'
    await importStory(page, story('朗讀切換探測', [
      { kind: 'scene', scene: 'traditional', duration: 1 },
      { kind: 'narrate', text: toggledLine, duration: 6 },
      { kind: 'say', puppetId: 'example-1', text: '切換後的新台詞。', duration: 2.5 },
      { kind: 'exit', puppetId: 'example-1', to: 'right', duration: 0.5 },
      { kind: 'light', intensity: 80, duration: 1 },
    ]))
    await startStory(page)
    await page.waitForFunction((text) => window.__auditSpeech.some((event) => event.event === 'speak' && event.text === text), toggledLine)
    const beforeToggle = (await speech(page)).filter((event) => event.event === 'speak').length
    await page.getByRole('button', { name: '關閉朗讀', exact: true }).click()
    await page.getByRole('button', { name: '開啟朗讀', exact: true }).click()
    await page.waitForTimeout(400)
    const afterToggleEvents = await speech(page)
    results.narration.midCueToggle = {
      speakCountBefore: beforeToggle,
      speakCountAfter: afterToggleEvents.filter((event) => event.event === 'speak').length,
      currentLineRetried: afterToggleEvents.some((event) => event.event === 'speak' && event.text === toggledLine && event.at > (afterToggleEvents.find((entry) => entry.event === 'speak' && entry.text === toggledLine)?.at ?? 0)),
      subtitleStillVisible: await page.getByText(toggledLine, { exact: true }).count() > 0,
      progress: await progress(page),
      events: afterToggleEvents,
    }
    results.narration.errors = errors
    await context.close()
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    await routeContext(context, true)
    const errors = []
    const page = await context.newPage()
    wirePage(page, errors)
    await openMagic(page)
    await startStory(page)
    await page.getByRole('button', { name: '切換全螢幕', exact: true }).click()
    await page.waitForTimeout(150)
    results.fullscreen = {
      apiAvailable: await page.evaluate(() => typeof HTMLElement.prototype.requestFullscreen === 'function'),
      fullscreenElement: await page.evaluate(() => Boolean(document.fullscreenElement)),
      errors,
    }
    await context.close()
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    await routeContext(context)
    const errors = []
    const page = await context.newPage()
    wirePage(page, errors)
    await openMagic(page)
    await page.getByRole('checkbox', { name: '會跳舞的花（示範）', exact: true }).uncheck()
    await page.getByRole('button', { name: '用外部 AI 幫我編', exact: true }).click()
    const prompt = await page.getByRole('textbox', { name: 'AI 導演指引', exact: true }).inputValue()
    results.promptCast = {
      selectedCheckboxes: await page.locator('.magic-cast-option input:checked').count(),
      uncheckedPuppetStillInPrompt: prompt.includes('會跳舞的花（示範）'),
      prompt,
      errors,
    }
    await context.close()
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    await routeContext(context)
    const errors = []
    const page = await context.newPage()
    wirePage(page, errors)
    await page.goto(baseURL)
    await page.getByRole('listitem').first().waitFor()
    for (let index = 0; index < 5; index += 1) {
      await page.getByRole('button', { name: '複製角色', exact: true }).click()
      await page.getByText('作品已存在這台電腦', { exact: true }).waitFor()
    }
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('shadowplay-project-state')))
    assert.equal(saved.puppets.length, 8)
    await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
    const eightCast = saved.puppets.map((puppet) => ({ id: puppet.id, name: puppet.name }))
    await importStory(page, {
      format: 'shadowplay-performance',
      version: 1,
      title: '八角色匯入探測',
      cast: eightCast,
      cues: [
        { kind: 'scene', scene: 'traditional', duration: 1 },
        ...eightCast.map((entry) => ({ kind: 'enter', puppetId: entry.id, x: 350, y: 455, from: 'left', duration: 0.6 })),
        ...eightCast.map((entry) => ({ kind: 'exit', puppetId: entry.id, to: 'right', duration: 0.5 })),
        { kind: 'light', intensity: 80, duration: 1 },
      ],
    })
    const checked = await page.locator('.magic-cast-option input:checked').count()
    const label = await page.locator('.magic-setup .section-heading > span').innerText()
    await page.getByRole('button', { name: '檢查故事並開始演出', exact: true }).click()
    await page.getByRole('button', { name: '開始故事', exact: true }).waitFor()
    results.castLimit = {
      projectPuppets: saved.puppets.length,
      importedCast: eightCast.length,
      selectedAfterImport: checked,
      label,
      acceptedForPlayback: true,
      errors,
    }
    await context.close()
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    await routeContext(context)
    const errors = []
    const page = await context.newPage()
    wirePage(page, errors)
    await openMagic(page)
    for (const width of [320, 390, 600, 768, 860, 900, 1024, 1200, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.waitForTimeout(80)
      const measurement = await page.evaluate(() => {
        const setup = document.querySelector('.magic-setup').getBoundingClientRect()
        const preview = document.querySelector('.magic-preview').getBoundingClientRect()
        const idea = document.querySelector('.magic-idea-section').getBoundingClientRect()
        const review = document.querySelector('.story-review').getBoundingClientRect()
        const layout = getComputedStyle(document.querySelector('.magic-prep-layout'))
        return {
          width: innerWidth,
          height: innerHeight,
          documentWidth: document.documentElement.scrollWidth,
          horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
          layoutDisplay: layout.display,
          gridColumns: layout.gridTemplateColumns,
          setup: { x: setup.x, y: setup.y, width: setup.width, height: setup.height, order: getComputedStyle(document.querySelector('.magic-setup')).order },
          preview: { x: preview.x, y: preview.y, width: preview.width, height: preview.height, order: getComputedStyle(document.querySelector('.magic-preview')).order },
          ideaY: idea.y,
          storyReviewY: review.y,
          storyReviewBeforeIdea: review.y < idea.y,
        }
      })
      results.responsive.push(measurement)
      if ([320, 600, 768, 900, 1024].includes(width)) {
        await page.screenshot({ path: evidencePath(`19-responsive-${width}.png`), fullPage: true })
      }
    }
    results.responsiveErrors = errors
    await context.close()
  }

  results.status = 'passed'
} catch (error) {
  results.status = 'failed'
  results.error = error.stack ?? error.message
  throw error
} finally {
  results.finishedAt = new Date().toISOString()
  await writeFile(evidencePath('browser-edge-probes-results.json'), `${JSON.stringify(results, null, 2)}\n`)
  await browser.close()
}
