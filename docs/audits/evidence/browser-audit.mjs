import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const evidence = path.join(root, 'docs/audits/evidence')
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 })
const page = await context.newPage()
const consoleMessages = []
const pageErrors = []
page.on('console', (message) => consoleMessages.push({ type: message.type(), text: message.text() }))
page.on('pageerror', (error) => pageErrors.push(error.message))
const results = []
const record = (name, data) => {
  results.push({ name, ...data })
  console.log(JSON.stringify({ name, ...data }))
  writeFileSync(path.join(evidence, 'browser-audit-results.json'), JSON.stringify({ fixtures, results }, null, 2))
}

async function cleanLaunch(url = 'http://127.0.0.1:5173/') {
  await page.goto(url)
  await page.evaluate(async () => {
    const registrations = await navigator.serviceWorker?.getRegistrations?.() || []
    await Promise.all(registrations.map((registration) => registration.unregister()))
    const databases = await indexedDB.databases?.() || []
    await Promise.all(databases.map(({ name }) => new Promise((resolve) => {
      if (!name) return resolve()
      const request = indexedDB.deleteDatabase(name)
      request.onsuccess = () => resolve()
      request.onerror = () => resolve()
      request.onblocked = () => resolve()
    })))
    localStorage.clear()
    sessionStorage.clear()
  })
  await page.reload()
  await page.getByRole('application').waitFor()
  await page.waitForTimeout(300)
}

async function makeFixtures() {
  const fixturePage = await browser.newPage()
  await fixturePage.goto('about:blank')
  const images = await fixturePage.evaluate(() => {
    const fox = (ctx, x, y, scale, alpha = 1) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.globalAlpha = alpha
      ctx.lineJoin = 'round'
      ctx.lineWidth = 8
      ctx.strokeStyle = '#5a241c'
      ctx.fillStyle = 'rgba(225, 105, 45, 0.62)'
      ctx.beginPath()
      ctx.moveTo(-105, 115)
      ctx.bezierCurveTo(-135, 20, -125, -85, -55, -120)
      ctx.lineTo(-80, -205)
      ctx.lineTo(-10, -155)
      ctx.lineTo(70, -205)
      ctx.lineTo(92, -125)
      ctx.bezierCurveTo(145, -80, 140, 45, 95, 118)
      ctx.bezierCurveTo(35, 160, -60, 155, -105, 115)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = 'rgba(255, 236, 174, 0.48)'
      ctx.beginPath()
      ctx.moveTo(-85, 35)
      ctx.quadraticCurveTo(0, 100, 85, 35)
      ctx.quadraticCurveTo(55, 135, 0, 142)
      ctx.quadraticCurveTo(-60, 130, -85, 35)
      ctx.fill()
      ctx.fillStyle = '#472722'
      ctx.beginPath()
      ctx.arc(-43, -50, 10, 0, Math.PI * 2)
      ctx.arc(43, -50, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(-13, 22)
      ctx.quadraticCurveTo(0, 10, 13, 22)
      ctx.quadraticCurveTo(0, 43, -13, 22)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(-95, -90)
      ctx.quadraticCurveTo(-55, -130, -18, -145)
      ctx.stroke()
      ctx.restore()
    }
    const transparent = document.createElement('canvas')
    transparent.width = 640
    transparent.height = 480
    const t = transparent.getContext('2d')
    fox(t, 320, 260, 1)
    t.fillStyle = 'rgba(108, 170, 90, 0.5)'
    t.fillRect(225, 402, 190, 18)
    const photo = document.createElement('canvas')
    photo.width = 900
    photo.height = 700
    const p = photo.getContext('2d')
    const background = p.createLinearGradient(0, 0, 900, 700)
    background.addColorStop(0, '#aeb9b5')
    background.addColorStop(0.35, '#344c55')
    background.addColorStop(1, '#13252d')
    p.fillStyle = background
    p.fillRect(0, 0, 900, 700)
    for (let i = 0; i < 1000; i += 1) {
      const x = (i * 137.5) % 900
      const y = (i * 71.3) % 700
      p.fillStyle = `rgba(255,255,255,${(i % 5) * 0.008})`
      p.fillRect(x, y, 2, 2)
    }
    p.save()
    p.shadowColor = 'rgba(0,0,0,0.35)'
    p.shadowBlur = 18
    p.fillStyle = 'rgba(225, 238, 229, 0.14)'
    p.translate(450, 350)
    p.rotate(-0.035)
    p.fillRect(-265, -235, 530, 490)
    p.restore()
    fox(p, 450, 360, 1.08)
    p.strokeStyle = '#987a4d'
    p.lineWidth = 15
    p.beginPath()
    p.moveTo(450, 480)
    p.lineTo(505, 740)
    p.stroke()
    p.strokeStyle = 'rgba(255,255,255,0.3)'
    p.lineWidth = 8
    p.beginPath()
    p.moveTo(285, 180)
    p.lineTo(610, 140)
    p.stroke()
    const busy = document.createElement('canvas')
    busy.width = 900
    busy.height = 700
    const b = busy.getContext('2d')
    b.fillStyle = '#d8d1bd'
    b.fillRect(0, 0, 900, 700)
    const colors = ['#6b8f99', '#bc6950', '#6b8050', '#d2ae58', '#7e668b']
    for (let i = 0; i < 70; i += 1) {
      b.fillStyle = colors[i % colors.length]
      b.fillRect((i * 173) % 900, (i * 97) % 700, 20 + (i % 5) * 18, 15 + (i % 7) * 13)
    }
    fox(b, 450, 350, 1.1)
    return { transparent: transparent.toDataURL('image/png'), photo: photo.toDataURL('image/png'), busy: busy.toDataURL('image/png') }
  })
  for (const [name, dataUrl] of Object.entries(images)) {
    const file = path.join(evidence, `fixture-${name}.png`)
    await writeFile(file, Buffer.from(dataUrl.split(',')[1], 'base64'))
  }
  await fixturePage.close()
  return Object.fromEntries(await Promise.all(['transparent', 'photo', 'busy'].map(async (name) => [name, {
    path: path.join(evidence, `fixture-${name}.png`),
    sha256: createHash('sha256').update(await (await import('node:fs/promises')).readFile(path.join(evidence, `fixture-${name}.png`))).digest('hex'),
  }])))
}

const fixtures = await makeFixtures()
await cleanLaunch()
await page.screenshot({ path: path.join(evidence, '03-macbook-first-launch.png'), fullPage: true })
record('clean-first-launch', await page.evaluate(() => ({
  title: document.title,
  selectedScene: document.querySelector('main h1')?.textContent,
  cast: [...document.querySelectorAll('[aria-label="舞台上的戲偶"] button')].map((button) => button.textContent.trim()),
  storageStatus: document.querySelector('main [role="status"]')?.textContent,
  canvas: (() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { css: [r.width, r.height], backing: [c.width, c.height], dpr: devicePixelRatio } })(),
  viewport: [innerWidth, innerHeight],
  document: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
})))

await page.getByRole('button', { name: '跳一下', exact: true }).first().click()
await page.screenshot({ path: path.join(evidence, '04-action-all-cast-midflight.png') })
const stageSamples = await page.evaluate(async () => {
  const samples = []
  const canvas = document.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  for (let i = 0; i < 8; i += 1) {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let signature = 0
    for (let j = 0; j < data.length; j += 4000) signature = (signature + data[j] * (j % 97)) % 1000000007
    samples.push(signature)
    await new Promise((resolve) => setTimeout(resolve, 60))
  }
  return samples
})
record('selected-action-observation', { stageSamples, note: 'Screenshot and source trace used to determine whether unselected cast members moved.' })

await page.getByRole('button', { name: '操作說明' }).click()
record('help-dialog', { escapeClosed: await page.keyboard.press('Escape').then(() => page.getByRole('heading', { name: '帶孩子開一場戲' }).count()) === 0 })
await page.getByRole('button', { name: '加入作品' }).click()
const input = page.locator('input[type=file]')
await input.setInputFiles(fixtures.transparent.path)
await page.waitForTimeout(800)
await page.screenshot({ path: path.join(evidence, '05-import-transparent-editor.png'), fullPage: true })
record('transparent-import-editor', await page.evaluate(() => ({
  headings: [...document.querySelectorAll('[role=dialog] h2, [role=dialog] h3')].map((node) => node.textContent),
  buttons: [...document.querySelectorAll('[role=dialog] button')].map((button) => ({ name: button.textContent.trim(), disabled: button.disabled })),
  canvases: [...document.querySelectorAll('[role=dialog] canvas')].map((canvas) => ({ css: [canvas.clientWidth, canvas.clientHeight], backing: [canvas.width, canvas.height] })),
  text: document.querySelector('[role=dialog]')?.innerText,
})))

await page.getByRole('button', { name: /放上舞台/ }).click()
await page.waitForTimeout(500)
record('transparent-added', await page.evaluate(() => ({
  cast: [...document.querySelectorAll('[aria-label="舞台上的戲偶"] button')].map((button) => button.textContent.trim()),
  status: document.querySelector('main [role=status]')?.textContent,
})))
await page.reload()
await page.waitForTimeout(600)
record('reload-after-import', await page.evaluate(() => ({
  cast: [...document.querySelectorAll('[aria-label="舞台上的戲偶"] button')].map((button) => button.textContent.trim()),
  status: document.querySelector('main [role=status]')?.textContent,
})))

await page.getByRole('button', { name: '加入作品' }).click()
await input.setInputFiles(fixtures.photo.path)
await page.waitForTimeout(800)
await page.screenshot({ path: path.join(evidence, '06-photo-import-editor.png'), fullPage: true })
const dialogText = await page.locator('[role=dialog]').innerText()
record('photo-import-editor', { text: dialogText })
await page.getByRole('button', { name: /放上舞台/ }).click()
await page.waitForTimeout(500)
await page.getByRole('textbox', { name: '角色名字' }).fill('小狐狸（審核用）')
await page.waitForTimeout(300)
await page.screenshot({ path: path.join(evidence, '07-imported-puppet-stage.png'), fullPage: true })
record('photo-added-and-renamed', { selectedName: await page.getByRole('textbox', { name: '角色名字' }).inputValue() })
await page.waitForTimeout(700)
const persistedImages = await page.evaluate(async () => {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const project = await new Promise((resolve, reject) => {
    const request = database.transaction('projects', 'readonly').objectStore('projects').get('current')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const hash = async (blob) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  const puppet = project.puppets.find((item) => item.name === '小狐狸（審核用）')
  return puppet ? { originalSha256: await hash(puppet.originalBlob), processedSha256: await hash(puppet.processedBlob), originalType: puppet.originalBlob.type, processedType: puppet.processedBlob.type } : null
})
record('persisted-image-hashes', { expectedOriginalSha256: fixtures.photo.sha256, persistedImages })

await page.getByRole('button', { name: '開始演出' }).click()
await page.waitForTimeout(400)
await page.screenshot({ path: path.join(evidence, '08-presentation.png'), fullPage: true })
const canvasBox = await page.getByRole('application').boundingBox()
record('presentation', await page.evaluate(() => ({
  presentation: Boolean(document.querySelector('.presentation-mode')),
  canvasCount: document.querySelectorAll('canvas').length,
  text: document.querySelector('main')?.innerText,
  buttons: [...document.querySelectorAll('main button')].map((button) => button.textContent.trim()),
  scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
})))
if (canvasBox) {
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.5, canvasBox.y + canvasBox.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.62, canvasBox.y + canvasBox.height * 0.5, { steps: 12 })
  await page.mouse.up()
  await page.screenshot({ path: path.join(evidence, '09-presentation-after-drag.png'), fullPage: true })
}
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
record('escape-exits-presentation', { presentation: await page.locator('.presentation-mode').count() })

await page.getByRole('button', { name: '奇想世界' }).click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: '黑色剪影' }).click()
await page.getByRole('slider', { name: '燈光亮度' }).fill('45')
await page.getByRole('slider', { name: '影子柔和度' }).fill('80')
await page.screenshot({ path: path.join(evidence, '10-creative-silhouette.png'), fullPage: true })
record('creative-controls', { scene: await page.locator('main h1').innerText(), brightness: await page.getByRole('slider', { name: '燈光亮度' }).inputValue(), softness: await page.getByRole('slider', { name: '影子柔和度' }).inputValue() })

await page.getByRole('button', { name: '復原' }).click()
record('undo-after-mode-change', { enabled: await page.getByRole('button', { name: '復原' }).isEnabled(), scene: await page.locator('main h1').innerText() })
await page.reload()
await page.waitForTimeout(500)
record('reload-after-mode-and-controls', { scene: await page.locator('main h1').innerText(), brightness: await page.getByRole('slider', { name: '燈光亮度' }).inputValue(), castCount: await page.locator('[aria-label="舞台上的戲偶"] button').count() })

await page.getByRole('button', { name: '加入作品' }).click()
await input.setInputFiles(fixtures.busy.path)
await page.waitForTimeout(700)
await page.getByRole('button', { name: /放上舞台/ }).click()
await page.waitForTimeout(700)
const importDialogAfterSave = await page.locator('[role=dialog]').count()
record('busy-image-save-result', {
  dialogStillOpen: importDialogAfterSave > 0,
  dialogText: importDialogAfterSave ? await page.locator('[role=dialog]').innerText() : null,
  toast: await page.locator('.toast').allInnerTexts(),
})
await page.screenshot({ path: path.join(evidence, '11-busy-image-save-result.png'), fullPage: true })
if (importDialogAfterSave) await page.keyboard.press('Escape')
const beforeDelete = await page.locator('[aria-label="舞台上的戲偶"] button').count()
await page.getByRole('button', { name: '移除角色' }).click()
await page.getByRole('dialog').getByRole('button', { name: '移除角色', exact: true }).click()
const afterDelete = await page.locator('[aria-label="舞台上的戲偶"] button').count()
await page.getByRole('button', { name: '復原' }).click()
const afterUndo = await page.locator('[aria-label="舞台上的戲偶"] button').count()
record('delete-recovery', { beforeDelete, afterDelete, afterUndo })

record('console', { consoleMessages, pageErrors })
await writeFile(path.join(evidence, 'browser-audit-results.json'), JSON.stringify({ fixtures, results }, null, 2))
await browser.close()
