import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const baseURL = process.env.SHADOWPLAY_URL ?? 'http://127.0.0.1:4173'
const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const evidenceURL = new URL('./', import.meta.url)
const evidencePath = (name) => fileURLToPath(new URL(name, evidenceURL))
const shortStory = JSON.parse(await readFile(evidencePath('short-valid-story.json'), 'utf8'))
const browser = await chromium.launch({ executablePath: systemChrome, headless: true })
const externalRequests = []
const consoleErrors = []
const results = {
  startedAt: new Date().toISOString(),
  baseURL,
  browser: 'Google Chrome headless, isolated contexts',
  status: 'running',
  manual: {},
  magic: {},
  mobile: {},
  onePuppetExample: {},
  inputSafety: {},
}

const wirePage = (page, label) => {
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push({ label, text: message.text() })
  })
  page.on('pageerror', (error) => consoleErrors.push({ label, text: error.message }))
}

const routeContext = async (context) => {
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') await route.continue()
    else {
      externalRequests.push(url.href)
      await route.abort()
    }
  })
  await context.addInitScript(() => {
    window.__auditSpeech = []
    const synth = window.speechSynthesis
    if (!synth) return
    for (const name of ['speak', 'cancel', 'pause', 'resume']) {
      const original = synth[name].bind(synth)
      try {
        synth[name] = (utterance) => {
          window.__auditSpeech.push({
            event: name,
            text: utterance?.text ?? '',
            voice: utterance?.voice?.name ?? '',
            at: Math.round(performance.now()),
          })
          return original(utterance)
        }
      } catch {}
    }
  })
}

const savedState = (page) => page.evaluate(() => localStorage.getItem('shadowplay-project-state'))
const progress = (page) => page.locator('progress').evaluate((element) => element.value)

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  await routeContext(context)
  const page = await context.newPage()
  wirePage(page, 'main')
  await page.goto(baseURL)
  await page.getByRole('listitem').first().waitFor()
  await page.getByText('作品已存在這台電腦', { exact: true }).waitFor()

  const originalDownloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '下載原圖', exact: true }).click()
  const originalDownload = await originalDownloadPromise
  const processedDownloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '下載去背 PNG', exact: true }).click()
  const processedDownload = await processedDownloadPromise
  const backupDownloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '備份整份作品', exact: true }).click()
  const backupDownload = await backupDownloadPromise
  const backupPath = await backupDownload.path()
  const backup = JSON.parse(await readFile(backupPath, 'utf8'))
  assert.equal(backup.format, 'shadowplay-project')

  await page.getByRole('button', { name: '紙上奇遇 日光、青山與會動的紙偶', exact: true }).click()
  await page.getByRole('heading', { name: '紙上奇遇', exact: true }).waitFor()
  await page.locator('.backup-actions input[type="file"]').setInputFiles(backupPath)
  await page.getByRole('button', { name: '還原這份備份', exact: true }).click()
  await page.getByRole('heading', { name: '傳統皮影戲', exact: true }).waitFor()

  await page.getByRole('button', { name: '向右轉', exact: true }).first().click()
  await page.getByText('作品已存在這台電腦', { exact: true }).waitFor()
  results.manual = {
    puppets: await page.getByRole('listitem').count(),
    originalDownload: originalDownload.suggestedFilename(),
    processedDownload: processedDownload.suggestedFilename(),
    backupFormat: backup.format,
    backupPuppets: backup.project.puppets.length,
    backupRestoredScene: 'traditional',
  }

  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await page.getByRole('heading', { name: '誰來演故事？', exact: true }).waitFor()
  await page.screenshot({ path: evidencePath('10-magic-preparation.png'), fullPage: true })

  const mainFileInput = page.locator('.story-review-actions input[type="file"]')
  await mainFileInput.setInputFiles(evidencePath('malformed-story.json'))
  await page.waitForTimeout(250)
  results.magic.mainScreenMalformedErrorVisible = await page.getByRole('alert').count() > 0
  results.magic.mainScreenMalformedErrorText = await page.getByRole('alert').allTextContents()
  results.magic.mainScreenNoticeAfterMalformedImport = await page.locator('main').innerText().then((text) => text.includes('故事 JSON 格式不完整'))

  await mainFileInput.setInputFiles(evidencePath('synthetic-external-response.json.txt'))
  await page.waitForFunction(() => document.querySelector('.story-title-field input')?.value === '小赤龍與月亮的襪子')
  results.magic.fencedSyntheticImportAccepted = true
  results.magic.importedTitle = await page.getByRole('textbox', { name: '故事名稱', exact: true }).inputValue()
  results.magic.importedDuration = await page.locator('.story-duration').innerText()
  await page.screenshot({ path: evidencePath('11-imported-story.png'), fullPage: true })

  const beforeUndo = await savedState(page)
  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(200)
  const afterUndo = await savedState(page)
  results.magic.ctrlZChangedSavedProjectInMagicMode = beforeUndo !== afterUndo
  results.magic.ctrlZBefore = beforeUndo
  results.magic.ctrlZAfter = afterUndo

  await page.getByRole('button', { name: '檢查故事並開始演出', exact: true }).click()
  await page.getByRole('button', { name: '開始故事', exact: true }).waitFor()
  await page.screenshot({ path: evidencePath('12-performance-ready.png'), fullPage: true })
  const voices = await page.evaluate(() => speechSynthesis.getVoices().filter((voice) => /zh|Chinese|Meijia|Taiwan/i.test(`${voice.lang} ${voice.name}`)).map((voice) => ({ name: voice.name, lang: voice.lang, localService: voice.localService })))
  results.magic.zhVoices = voices

  await page.getByRole('button', { name: '開始故事', exact: true }).click()
  await page.getByText('小赤龍帶著一朵會唱歌的雲，潛進安靜的海底。', { exact: true }).waitFor({ timeout: 12000 })
  await page.waitForFunction(() => document.querySelector('progress')?.value > 3)
  results.magic.playingProgress = await progress(page)
  await page.screenshot({ path: evidencePath('13-performance-playing.png'), fullPage: true })

  await page.getByRole('button', { name: '暫停', exact: true }).click()
  const pausedAt = await progress(page)
  const speechAtPause = await page.evaluate(() => window.__auditSpeech)
  await page.waitForTimeout(900)
  const pausedAfterWait = await progress(page)
  results.magic.pause = { pausedAt, pausedAfterWait, stable: pausedAt === pausedAfterWait, speechAtPause }
  await page.screenshot({ path: evidencePath('14-performance-paused.png'), fullPage: true })

  await page.getByRole('button', { name: '繼續', exact: true }).click()
  await page.waitForFunction((previous) => document.querySelector('progress')?.value > previous + 0.5, pausedAt)
  results.magic.resumeAdvanced = true

  await page.getByRole('button', { name: '從頭重播', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('progress')?.value < 2)
  results.magic.restartReset = true

  await page.getByRole('button', { name: '切換全螢幕', exact: true }).click()
  await page.waitForTimeout(150)
  results.magic.fullscreenEntered = await page.evaluate(() => Boolean(document.fullscreenElement))
  await page.screenshot({ path: evidencePath('15-performance-fullscreen.png'), fullPage: true })
  if (results.magic.fullscreenEntered) await page.getByRole('button', { name: '切換全螢幕', exact: true }).click()

  await page.getByRole('button', { name: '再看一次', exact: true }).waitFor({ timeout: 70000 })
  results.magic.completed = true
  results.magic.completedProgress = await progress(page)
  await page.screenshot({ path: evidencePath('16-performance-ended.png'), fullPage: true })
  await page.getByRole('button', { name: '再看一次', exact: true }).click()
  await page.getByRole('button', { name: '暫停', exact: true }).waitFor()
  results.magic.replayRestarted = true
  await page.getByRole('button', { name: '停止並離開', exact: true }).click()
  await page.getByRole('button', { name: '回到皮影戲', exact: true }).click()

  const afterPlayback = await savedState(page)
  results.magic.playbackLeftSavedProjectUnchanged = afterUndo === afterPlayback
  results.magic.speechEvents = await page.evaluate(() => window.__auditSpeech)

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  await routeContext(mobileContext)
  const mobilePage = await mobileContext.newPage()
  wirePage(mobilePage, 'mobile')
  await mobilePage.goto(baseURL)
  await mobilePage.getByRole('listitem').first().waitFor()
  await mobilePage.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await mobilePage.getByRole('heading', { name: '誰來演故事？', exact: true }).waitFor()
  results.mobile = await mobilePage.evaluate(() => ({
    viewport: [innerWidth, innerHeight],
    document: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
    visibleButtonMinimumHeight: Math.min(...[...document.querySelectorAll('button')].filter((element) => {
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }).map((element) => element.getBoundingClientRect().height)),
  }))
  await mobilePage.screenshot({ path: evidencePath('17-mobile-preparation.png'), fullPage: true })

  const oneContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  await routeContext(oneContext)
  const onePage = await oneContext.newPage()
  wirePage(onePage, 'one-puppet')
  onePage.on('dialog', (dialog) => dialog.accept())
  await onePage.goto(baseURL)
  await onePage.getByRole('listitem').first().waitFor()
  for (const name of [/月兔（示範） 第/, /會跳舞的花（示範） 第/]) {
    await onePage.getByRole('button', { name }).click()
    await onePage.getByRole('button', { name: '移除角色', exact: true }).click()
    await onePage.getByRole('dialog').getByRole('button', { name: '移除角色', exact: true }).click()
    await onePage.getByText('作品已存在這台電腦', { exact: true }).waitFor()
  }
  assert.equal(await onePage.getByRole('listitem').count(), 1)
  await onePage.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await onePage.getByRole('heading', { name: '誰來演故事？', exact: true }).waitFor()
  const oneScript = await onePage.locator('.story-script').innerText()
  results.onePuppetExample = {
    puppetCount: 1,
    entranceMentions: (oneScript.match(/小赤龍（示範）進場/g) ?? []).length,
    script: oneScript,
  }
  await onePage.screenshot({ path: evidencePath('18-one-puppet-example.png'), fullPage: true })

  const safetyContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  await routeContext(safetyContext)
  const safetyPage = await safetyContext.newPage()
  wirePage(safetyPage, 'input-safety')
  await safetyPage.goto(baseURL)
  await safetyPage.getByRole('listitem').first().waitFor()
  await safetyPage.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await safetyPage.getByRole('button', { name: '用外部 AI 幫我編', exact: true }).click()
  const jsonInput = safetyPage.getByRole('textbox', { name: 'AI 故事 JSON', exact: true })
  const invalidAction = structuredClone(shortStory)
  invalidAction.cues.push({ kind: 'action', puppetId: 'example-1', action: 'spin', duration: 1 })
  await jsonInput.fill(JSON.stringify(invalidAction))
  await safetyPage.getByRole('button', { name: '檢查並匯入', exact: true }).click()
  results.inputSafety.unsupportedActionError = await safetyPage.getByRole('alert').innerText()

  const invalidId = structuredClone(shortStory)
  invalidId.cast[0].id = 'missing-character'
  await jsonInput.fill(JSON.stringify(invalidId))
  await safetyPage.getByRole('button', { name: '檢查並匯入', exact: true }).click()
  results.inputSafety.invalidCharacterError = await safetyPage.getByRole('alert').innerText()

  const scriptText = structuredClone(shortStory)
  scriptText.cues[1].text = '<img src=x onerror="window.__pwned=1">'
  scriptText.cues[3].text = '<script>window.__pwned=2</script>'
  await jsonInput.fill(JSON.stringify(scriptText))
  await safetyPage.getByRole('button', { name: '檢查並匯入', exact: true }).click()
  await safetyPage.getByRole('button', { name: '檢查故事並開始演出', exact: true }).click()
  await safetyPage.getByRole('button', { name: '開始故事', exact: true }).click()
  await safetyPage.getByText('<img src=x onerror="window.__pwned=1">', { exact: true }).waitFor({ timeout: 10000 })
  results.inputSafety.scriptLikeText = await safetyPage.evaluate(() => ({
    pwned: window.__pwned,
    subtitleImages: document.querySelectorAll('.magic-subtitle img').length,
    subtitleScripts: document.querySelectorAll('.magic-subtitle script').length,
    subtitleText: document.querySelector('.magic-subtitle')?.textContent,
  }))
  await safetyPage.getByRole('button', { name: '停止並離開', exact: true }).click()

  assert.deepEqual(consoleErrors, [])
  assert.deepEqual(externalRequests, [])
  results.consoleErrors = consoleErrors
  results.externalRequests = externalRequests
  results.status = 'passed'
} catch (error) {
  results.status = 'failed'
  results.error = error.stack ?? error.message
  results.consoleErrors = consoleErrors
  results.externalRequests = externalRequests
  throw error
} finally {
  results.finishedAt = new Date().toISOString()
  await writeFile(evidencePath('browser-workflow-results.json'), `${JSON.stringify(results, null, 2)}\n`)
  await browser.close()
}
