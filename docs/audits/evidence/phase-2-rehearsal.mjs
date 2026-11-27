import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseURL = process.env.SHADOWPLAY_URL ?? 'http://127.0.0.1:4173'
const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const fixture = new URL('./fixture-photo.png', import.meta.url)
const browser = await chromium.launch({ executablePath: systemChrome, headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
const externalRequests = []
await context.route('**/*', async (route) => {
  const url = new URL(route.request().url())
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') await route.continue()
  else {
    externalRequests.push(url.href)
    await route.abort()
  }
})

const page = await context.newPage()
const consoleErrors = []
page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
page.on('pageerror', (error) => consoleErrors.push(error.message))
const results = {
  startedAt: new Date().toISOString(),
  baseURL,
  browser: 'Google Chrome 157.0.8103.79',
  fixture: 'synthetic 900x700 puppet photograph',
  steps: [],
}
const step = async (name, run) => {
  const started = performance.now()
  try {
    const detail = await run()
    results.steps.push({ name, status: 'passed', durationMs: Math.round(performance.now() - started), detail })
  } catch (error) {
    results.steps.push({ name, status: 'failed', durationMs: Math.round(performance.now() - started), error: error.message })
    throw error
  }
}

try {
  await step('production stage loads with external requests blocked', async () => {
    await page.goto(baseURL)
    await page.getByRole('listitem').first().waitFor()
    assert.equal(await page.getByRole('listitem').count(), 3)
    await page.locator('.stage-status').waitFor({ state: 'detached' })
    await page.screenshot({ path: 'docs/audits/evidence/phase-2-rehearsal-stage.png', fullPage: true })
    return { puppets: 3 }
  })

  let backupPath
  await step('import correction tools and preview', async () => {
    await page.getByRole('button', { name: '加入作品', exact: true }).click()
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(fixture.pathname)
    const editor = page.locator('canvas.editor-canvas')
    await editor.waitFor()
    await page.waitForFunction(() => document.querySelector('canvas.editor-canvas')?.width === 900)
    const box = await editor.boundingBox()
    const point = (x, y) => [box.x + box.width * x, box.y + box.height * y]
    await page.getByRole('button', { name: '裁切', exact: true }).click()
    await page.mouse.move(...point(0.1, 0.1))
    await page.mouse.down()
    await page.mouse.move(...point(0.9, 0.9), { steps: 8 })
    await page.mouse.up()
    await page.getByRole('button', { name: '套用裁切' }).click()
    await page.waitForFunction(() => document.querySelector('canvas.editor-canvas')?.width === 720)
    await page.getByRole('button', { name: '復原一筆' }).click()
    await page.waitForFunction(() => document.querySelector('canvas.editor-canvas')?.width === 900)
    await page.getByRole('button', { name: '點背景取色', exact: true }).click()
    await page.mouse.click(...point(0.03, 0.03))
    await page.getByRole('button', { name: '背景已取色' }).waitFor()
    await page.getByRole('button', { name: '舞台預覽' }).click()
    await page.locator('canvas.projection-preview').waitFor()
    await page.screenshot({ path: 'docs/audits/evidence/phase-2-rehearsal-import.png', fullPage: true })
    return { crop: '900 -> 720 -> 900', sampledBackground: true, projectionPreview: true }
  })

  await step('place puppet and download portable backup', async () => {
    const started = performance.now()
    await page.getByRole('dialog').getByRole('textbox', { name: '角色名字' }).fill('工作坊排練角色')
    await page.getByRole('button', { name: '放上舞台' }).click()
    await page.getByRole('button', { name: /工作坊排練角色 第/ }).waitFor()
    await page.getByText('作品已存在這台電腦', { exact: true }).waitFor()
    const importMs = Math.round(performance.now() - started)
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: '備份整份作品' }).click()
    const download = await downloadPromise
    backupPath = await download.path()
    const backup = JSON.parse(await readFile(backupPath, 'utf8'))
    assert.equal(backup.format, 'shadowplay-project')
    assert.equal(backup.project.puppets.length, 4)
    return { importMs, backupFormat: backup.format, puppets: backup.project.puppets.length }
  })

  await step('restore backup after changing the stage', async () => {
    await page.getByRole('button', { name: '紙上奇遇 日光、青山與會動的紙偶' }).click()
    await page.getByRole('heading', { name: '紙上奇遇', exact: true }).waitFor()
    await page.locator('.backup-actions input[type=file]').setInputFiles(backupPath)
    await page.getByRole('button', { name: '還原這份備份' }).click()
    await page.getByRole('heading', { name: '傳統皮影戲', exact: true }).waitFor()
    assert.equal(await page.getByRole('listitem').count(), 4)
    return { restoredScene: 'traditional', puppets: 4 }
  })

  await step('presentation controls and clean exit', async () => {
    await page.getByRole('button', { name: '開始演出' }).click()
    await page.locator('.presentation-mode').waitFor()
    await page.getByRole('button', { name: '變成剪影' }).click()
    await page.getByRole('button', { name: '恢復彩色' }).waitFor()
    await page.getByRole('button', { name: '離開演出' }).click()
    await page.locator('.app-shell').waitFor()
    return { entered: true, silhouetteToggled: true, exited: true }
  })

  await step('immediate refresh preserves a stage edit', async () => {
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('shadowplay-project-state')).puppets.at(-1).x)
    await page.locator('canvas.theatre-canvas').focus()
    await page.keyboard.press('ArrowRight')
    await page.reload()
    await page.getByRole('button', { name: /工作坊排練角色 第/ }).waitFor()
    await page.locator('.stage-status').waitFor({ state: 'detached' })
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('shadowplay-project-state')).puppets.at(-1).x)
    assert.ok(after > before)
    return { beforeX: before, afterX: after }
  })

  assert.deepEqual(consoleErrors, [])
  assert.deepEqual(externalRequests, [])
  results.consoleErrors = consoleErrors
  results.externalRequests = externalRequests
  results.status = 'passed'
} catch (error) {
  results.status = 'failed'
  results.consoleErrors = consoleErrors
  results.externalRequests = externalRequests
  await page.screenshot({ path: 'docs/audits/evidence/phase-2-rehearsal-failure.png', fullPage: true }).catch(() => {})
  throw error
} finally {
  results.finishedAt = new Date().toISOString()
  await writeFile(new URL('./phase-2-rehearsal-results.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`)
  await browser.close()
}
