import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const evidence = path.join(process.cwd(), 'docs/audits/evidence')
const fixturePhoto = path.join(evidence, 'fixture-photo.png')
const expectedPhotoHash = createHash('sha256').update(await readFile(fixturePhoto)).digest('hex')
const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const results = []
const record = (name, data) => {
  results.push({ name, ...data })
  writeFileSync(path.join(evidence, 'technical-audit-results.json'), JSON.stringify(results, null, 2))
  console.log(JSON.stringify({ name, ...data }))
}

async function reset(page, url = 'http://127.0.0.1:5173/') {
  await page.goto(url)
  await page.evaluate(async () => {
    await Promise.all((await navigator.serviceWorker?.getRegistrations?.() || []).map((registration) => registration.unregister()))
    await Promise.all((await indexedDB.databases?.() || []).map(({ name }) => new Promise((resolve) => {
      if (!name) return resolve()
      const request = indexedDB.deleteDatabase(name)
      request.onsuccess = request.onerror = request.onblocked = () => resolve()
    })))
    localStorage.clear()
    sessionStorage.clear()
  })
  await page.reload()
  await page.getByRole('application').waitFor()
  await page.waitForTimeout(900)
}

async function project(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const get = request.result.transaction('projects', 'readonly').objectStore('projects').get('current')
      get.onerror = () => reject(get.error)
      get.onsuccess = () => resolve(get.result ?? null)
    }
  }))
}

const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
await reset(page)
const initialProject = await project(page)
record('initial-transforms', initialProject.puppets.map(({ name, x, y, scale, rotation }) => ({ name, x, y, scale, rotation })))

const canvas = page.locator('canvas.theatre-canvas')
const box = await canvas.boundingBox()
const point = (x, y) => ({ x: box.x + x / 1200 * box.width, y: box.y + y / 750 * box.height })
const start = point(430, 430)
const end = point(530, 370)
await page.mouse.move(start.x, start.y)
await page.mouse.down()
await page.mouse.move(end.x, end.y, { steps: 12 })
await page.mouse.up()
await page.waitForTimeout(900)
const dragged = await project(page)
record('independent-drag', { first: { x: dragged.puppets[0].x, y: dragged.puppets[0].y }, second: { x: dragged.puppets[1].x, y: dragged.puppets[1].y }, dragDelta: { x: dragged.puppets[0].x - initialProject.puppets[0].x, y: dragged.puppets[0].y - initialProject.puppets[0].y }, expectedDelta: { x: 100, y: -60 }, note: 'The grabbed point is offset from the puppet center, so final center x is 510 rather than pointer x=530.' })

await page.getByRole('button', { name: '復原', exact: true }).click()
await page.waitForTimeout(700)
const undone = await project(page)
record('undo-drag', { first: { x: undone.puppets[0].x, y: undone.puppets[0].y } })
await canvas.focus()
await page.keyboard.press('ArrowRight')
await page.keyboard.press('Shift+ArrowRight')
await page.waitForTimeout(700)
const keyed = await project(page)
record('keyboard-nudge', { x: keyed.puppets[0].x, expected: 424, note: 'Undo restores x=410; ArrowRight adds 12 and Shift+ArrowRight adds 2' })

await reset(page)
await page.evaluate(() => {
  const canvas = document.querySelector('canvas.theatre-canvas')
  const context = canvas.getContext('2d')
  const scaleX = canvas.width / 1200
  const scaleY = canvas.height / 750
  const centers = [[430, 430], [740, 405], [600, 545]]
  window.__auditBaseline = centers.map(([x, y]) => {
    const left = Math.max(0, Math.floor((x - 220) * scaleX))
    const top = Math.max(0, Math.floor((y - 220) * scaleY))
    const width = Math.min(canvas.width - left, Math.floor(440 * scaleX))
    const height = Math.min(canvas.height - top, Math.floor(440 * scaleY))
    return { left, top, width, height, data: context.getImageData(left, top, width, height).data }
  })
})
await page.locator('.quick-actions').getByRole('button', { name: '跳一下', exact: true }).click()
const actionDiffs = []
for (let sample = 0; sample < 5; sample += 1) {
  await page.waitForTimeout(90)
  actionDiffs.push(await page.evaluate(() => {
    const context = document.querySelector('canvas.theatre-canvas').getContext('2d')
    return window.__auditBaseline.map((region) => {
      const current = context.getImageData(region.left, region.top, region.width, region.height).data
      let changed = 0
      for (let index = 0; index < current.length; index += 4) {
        if (current[index] !== region.data[index] || current[index + 1] !== region.data[index + 1] || current[index + 2] !== region.data[index + 2]) changed += 1
      }
      return changed
    })
  }))
}
record('jump-target-isolation', { changedPixelsByPuppetAndSample: actionDiffs, interpretation: 'Nonzero changes in puppet 2 and 3 regions while puppet 1 is selected demonstrate cast-wide animation.' })

await page.getByRole('button', { name: '開始演出' }).click()
await page.waitForTimeout(250)
record('fullscreen-entry', { fullscreen: Boolean(await page.evaluate(() => document.fullscreenElement)), presentation: await page.locator('.presentation-mode').count() })
await page.keyboard.press('Escape')
await page.waitForTimeout(250)
record('fullscreen-escape', { fullscreen: Boolean(await page.evaluate(() => document.fullscreenElement)), presentation: await page.locator('.presentation-mode').count() })

await reset(page)
await page.getByRole('button', { name: '奇想世界', exact: true }).click()
await page.getByRole('button', { name: '紙上奇遇' }).click()
await page.getByRole('slider', { name: '燈光亮度' }).fill('45')
await page.waitForTimeout(80)
const beforeQuickReload = await page.locator('main [role=status]').innerText()
await page.reload()
await page.getByRole('application').waitFor()
await page.waitForTimeout(500)
const afterQuickReload = await project(page)
record('quick-refresh-persistence', { statusBeforeReload: beforeQuickReload, persistedScene: afterQuickReload.scene, persistedBrightness: afterQuickReload.lighting.intensity, expectedScene: 'storybook', expectedBrightness: 45 })

await reset(page)
await page.getByRole('button', { name: '加入作品' }).click()
await page.locator('input[type=file]').setInputFiles(fixturePhoto)
await page.getByRole('heading', { name: '修整你的皮影' }).waitFor()
await page.waitForTimeout(500)
const editor = page.locator('canvas.editor-canvas')
const metrics = () => editor.evaluate((canvas) => {
  const context = canvas.getContext('2d')
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  let opaque = 0
  let translucent = 0
  let darkOpaque = 0
  let lightOpaque = 0
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] > 16) {
      opaque += 1
      const luma = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]
      if (luma < 70) darkOpaque += 1
      if (luma > 220) lightOpaque += 1
    } else if (data[index + 3] > 0) translucent += 1
  }
  return { width: canvas.width, height: canvas.height, opaque, translucent, darkOpaque, lightOpaque, corners: [[0, 0], [canvas.width - 1, 0], [0, canvas.height - 1], [canvas.width - 1, canvas.height - 1]].map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]) }
})
const autoMetrics = await metrics()
await page.screenshot({ path: path.join(evidence, '12-photo-auto-metrics.png'), fullPage: true })
await page.getByRole('button', { name: '深色底', exact: true }).click()
await page.getByRole('button', { name: '重新去背', exact: true }).click()
await page.waitForTimeout(300)
const darkMetrics = await metrics()
await page.getByRole('button', { name: '自動', exact: true }).click()
await page.getByRole('button', { name: '重新去背', exact: true }).click()
await page.waitForTimeout(300)
const beforeBrush = await editor.evaluate((canvas) => canvas.toDataURL())
const editorBox = await editor.boundingBox()
await page.getByRole('button', { name: '擦除', exact: true }).click()
await page.mouse.move(editorBox.x + editorBox.width * 0.2, editorBox.y + editorBox.height * 0.25)
await page.mouse.down()
await page.mouse.move(editorBox.x + editorBox.width * 0.8, editorBox.y + editorBox.height * 0.25, { steps: 20 })
await page.mouse.up()
const afterBrush = await editor.evaluate((canvas) => canvas.toDataURL())
const brushUndoEnabled = await page.getByRole('button', { name: '復原一筆' }).isEnabled()
await page.getByRole('button', { name: '復原一筆' }).click()
const afterUndo = await editor.evaluate((canvas) => canvas.toDataURL())
await page.getByRole('button', { name: '看原始照片' }).click()
const originalPreview = await editor.evaluate((canvas) => canvas.toDataURL())
await page.getByRole('button', { name: '看修整結果' }).click()
record('image-processing-and-manual-correction', { autoMetrics, darkBackgroundMetrics: darkMetrics, brushChangedPixels: beforeBrush !== afterBrush, brushUndoEnabled, brushUndoRestoredExactPreview: afterUndo === beforeBrush, originalPreviewDiffersFromProcessed: originalPreview !== beforeBrush })

await page.getByPlaceholder('例如：我的恐龍').fill('小狐狸（審核用）')
await page.getByRole('button', { name: '放上舞台' }).click()
await page.getByRole('heading', { name: '修整你的皮影' }).waitFor({ state: 'detached' })
let persisted = null
for (let attempt = 0; attempt < 30; attempt += 1) {
  await page.waitForTimeout(150)
  persisted = await project(page)
  if (persisted?.puppets.some((puppet) => puppet.name === '小狐狸（審核用）')) break
}
const hashes = await page.evaluate(async () => {
  const current = await new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const get = request.result.transaction('projects', 'readonly').objectStore('projects').get('current')
      get.onsuccess = () => resolve(get.result)
      get.onerror = () => reject(get.error)
    }
  })
  const hash = async (blob) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return Promise.all(current.puppets.map(async (puppet) => ({ name: puppet.name, original: await hash(puppet.originalBlob), processed: await hash(puppet.processedBlob) })))
})
record('original-artwork-byte-preservation', { expectedPhotoHash, hashes, exactOriginalMatch: hashes.some((item) => item.original === expectedPhotoHash) })

const offlineContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
const offlinePage = await offlineContext.newPage()
const offlineErrors = []
const externalRequests = []
offlinePage.on('pageerror', (error) => offlineErrors.push(error.message))
offlinePage.on('request', (request) => { if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4173')) externalRequests.push(request.url()) })
await offlinePage.goto('http://127.0.0.1:4173/')
await offlinePage.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })) })
await offlinePage.waitForTimeout(500)
await offlinePage.reload({ waitUntil: 'networkidle' })
await offlinePage.getByRole('application').waitFor()
await offlinePage.waitForTimeout(500)
const cacheInfo = await offlinePage.evaluate(async () => ({ controller: Boolean(navigator.serviceWorker.controller), caches: await Promise.all((await caches.keys()).map(async (key) => ({ key, requests: (await (await caches.open(key)).keys()).map((request) => request.url) }))) }))
await offlineContext.setOffline(true)
await offlinePage.getByRole('button', { name: '奇想世界', exact: true }).click()
await offlinePage.getByRole('button', { name: '加入作品' }).click()
await offlinePage.locator('input[type=file]').setInputFiles(fixturePhoto)
await offlinePage.getByRole('heading', { name: '修整你的皮影' }).waitFor()
await offlinePage.getByPlaceholder('例如：我的恐龍').fill('離線小狐狸')
await offlinePage.getByRole('button', { name: '放上舞台' }).click()
await offlinePage.getByRole('heading', { name: '修整你的皮影' }).waitFor({ state: 'detached' })
await offlinePage.getByRole('button', { name: '開始演出' }).click()
await offlinePage.waitForTimeout(300)
await offlinePage.screenshot({ path: path.join(evidence, '13-offline-import-and-presentation.png'), fullPage: true })
record('warm-offline-production', { cacheInfo, externalRequests, offlineErrors, scene: await offlinePage.locator('.presentation-topbar span').innerText(), importedOffline: await offlinePage.getByRole('combobox').locator('option', { hasText: '離線小狐狸' }).count(), presentation: await offlinePage.locator('.presentation-mode').count() })
await offlineContext.close()

const failureContext = await browser.newContext({ viewport: { width: 1280, height: 800 } })
await failureContext.addInitScript(() => {
  window.__auditFailPuts = true
  const originalPut = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (...args) {
    if (window.__auditFailPuts) throw new DOMException('Simulated quota exceeded', 'QuotaExceededError')
    return originalPut.apply(this, args)
  }
})
const failurePage = await failureContext.newPage()
const failureErrors = []
failurePage.on('pageerror', (error) => failureErrors.push(error.message))
await failurePage.goto('http://127.0.0.1:5173/')
await failurePage.getByRole('application').waitFor()
await failurePage.getByRole('alert').waitFor()
await failurePage.waitForTimeout(900)
const failureAlerts = await failurePage.getByRole('alert').allInnerTexts()
const failureStatus = await failurePage.locator('main [role=status]').allInnerTexts()
await failurePage.screenshot({ path: path.join(evidence, '14-storage-failure.png'), fullPage: true })
await failurePage.evaluate(() => { window.__auditFailPuts = false })
await failurePage.getByRole('button', { name: '再試一次' }).click()
await failurePage.getByRole('alert').waitFor({ state: 'detached' })
await failurePage.waitForTimeout(300)
record('storage-failure-ui-and-retry', { alerts: failureAlerts, saveStatus: failureStatus, retryRecovered: await failurePage.getByRole('alert').count() === 0, statusAfterRetry: await failurePage.locator('main [role=status]').allInnerTexts(), failureErrors })
await failureContext.close()

const openFailureContext = await browser.newContext({ viewport: { width: 1280, height: 800 } })
await openFailureContext.addInitScript(() => {
  const originalOpen = indexedDB.open
  indexedDB.open = function (...args) {
    if (!sessionStorage.getItem('__auditOpenFailed')) {
      sessionStorage.setItem('__auditOpenFailed', 'true')
      const request = {}
      queueMicrotask(() => request.onerror?.())
      return request
    }
    return originalOpen.apply(this, args)
  }
})
const openFailurePage = await openFailureContext.newPage()
const openFailureErrors = []
openFailurePage.on('pageerror', (error) => openFailureErrors.push(error.message))
await openFailurePage.goto('http://127.0.0.1:5173/')
await openFailurePage.getByRole('alert').waitFor()
const openFailureMessage = await openFailurePage.getByRole('alert').innerText()
await openFailurePage.getByRole('button', { name: '使用示範角色開始' }).click()
await openFailurePage.getByRole('application').waitFor()
await openFailurePage.waitForTimeout(900)
const afterFallback = { alerts: await openFailurePage.getByRole('alert').allInnerTexts(), saveStatus: await openFailurePage.locator('main [role=status]').allInnerTexts() }
await openFailurePage.screenshot({ path: path.join(evidence, '16-transient-open-failure.png'), fullPage: true })
await openFailurePage.reload()
await openFailurePage.getByRole('application').waitFor()
await openFailurePage.waitForTimeout(700)
record('transient-indexeddb-open-failure', { initialAlert: openFailureMessage, afterExampleFallback: afterFallback, reloadRecovered: await openFailurePage.getByRole('alert').count() === 0, reloadStatus: await openFailurePage.locator('main [role=status]').allInnerTexts(), openFailureErrors })
await openFailureContext.close()

record('page-errors', { errors })
await browser.close()
