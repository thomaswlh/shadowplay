import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const mode = process.argv[2] === 'after' ? 'after' : 'before'
const origin = process.env.SHADOWPLAY_ORIGIN ?? 'http://127.0.0.1:5173'
const output = path.resolve('docs/audits/evidence/phase-3-2-stage-refinement-2026-11-28')
await mkdir(output, { recursive: true })

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
await page.goto(origin)
await page.getByRole('listitem').first().waitFor()

const ids = await page.evaluate(async (stagingMode) => {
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
  const draw = async (kind) => {
    const canvas = document.createElement('canvas')
    canvas.width = kind === 'bridge' ? 600 : 300
    canvas.height = kind === 'chest' ? 200 : 420
    const context = canvas.getContext('2d')
    context.lineCap = 'round'
    context.lineJoin = 'round'
    if (kind === 'tree') {
      context.fillStyle = '#654126'
      context.fillRect(132, 220, 36, 190)
      context.fillStyle = '#315b43'
      for (const [y, width] of [[70, 85], [135, 120], [205, 150]]) {
        context.beginPath()
        context.moveTo(150, y)
        context.lineTo(150 - width, y + 150)
        context.quadraticCurveTo(150, y + 125, 150 + width, y + 150)
        context.closePath()
        context.fill()
      }
    } else if (kind === 'bridge') {
      context.strokeStyle = '#8c4e2f'
      context.lineWidth = 24
      context.beginPath()
      context.arc(300, 80, 230, 0.15, Math.PI - 0.15)
      context.stroke()
      context.strokeStyle = '#c28a4b'
      context.lineWidth = 8
      for (let x = 80; x <= 520; x += 44) {
        const y = 80 + Math.sqrt(Math.max(0, 230 * 230 - (x - 300) ** 2))
        context.beginPath()
        context.moveTo(x, y)
        context.lineTo(x, y + 65)
        context.stroke()
      }
      context.beginPath()
      context.arc(300, 80, 230, 0.15, Math.PI - 0.15)
      context.stroke()
    } else {
      context.fillStyle = '#8c4528'
      context.beginPath()
      context.roundRect(35, 75, 230, 105, 12)
      context.fill()
      context.strokeStyle = '#d4a64e'
      context.lineWidth = 12
      context.beginPath()
      context.arc(150, 78, 105, Math.PI, 0)
      context.stroke()
      context.fillStyle = '#d4a64e'
      context.fillRect(35, 112, 230, 15)
      context.fillRect(137, 105, 26, 48)
    }
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  }
  const props = [
    { id: 'prop-tree', name: '大樹', kind: 'tree', role: 'scenery', x: 600, y: 405, scale: 1.4 },
    { id: 'prop-bridge', name: '木橋', kind: 'bridge', role: 'prop', x: 650, y: 505, scale: 1.1 },
    { id: 'prop-chest', name: '寶箱', kind: 'chest', role: 'prop', x: 530, y: 510, scale: 1.2 },
  ]
  for (const prop of props) {
    const blob = await draw(prop.kind)
    project.puppets.push({
      id: prop.id, name: prop.name, originalBlob: blob, processedBlob: blob,
      x: prop.x, y: prop.y, scale: prop.scale, rotation: 0, flipX: false,
      visible: true, isExample: false, ...(stagingMode === 'after' ? { role: prop.role } : {}),
    })
  }
  project.puppets.forEach((puppet) => { puppet.visible = true })
  project.selectedId = null
  await new Promise((resolve, reject) => {
    const transaction = database.transaction('projects', 'readwrite')
    transaction.objectStore('projects').put(project, 'current')
    transaction.oncomplete = resolve
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
  return project.puppets.map((puppet) => puppet.id)
}, mode)
await page.reload()
await page.getByRole('listitem').nth(5).waitFor()
await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()

const cast = ids.map((id, index) => ({ id, name: ['小赤龍', '月兔', '會跳舞的花', '大樹', '木橋', '寶箱'][index] }))
const placements = mode === 'after'
  ? [
    { id: ids[0], x: 330, y: 455, scale: 0.78, layer: 10 },
    { id: ids[1], x: 600, y: 445, scale: 0.72, layer: 11 },
    { id: ids[2], x: 825, y: 500, scale: 0.55, layer: 12 },
    { id: ids[3], x: 970, y: 420, scale: 0.82, layer: 0 },
    { id: ids[4], x: 610, y: 535, scale: 0.82, layer: 1 },
    { id: ids[5], x: 775, y: 545, scale: 0.52, layer: 2 },
  ]
  : [
    { id: ids[0], x: 520, y: 420 },
    { id: ids[1], x: 545, y: 450 },
    { id: ids[2], x: 560, y: 485 },
    { id: ids[3], x: 600, y: 405 },
    { id: ids[4], x: 650, y: 505 },
    { id: ids[5], x: 530, y: 510 },
  ]
const dialogue = '小赤龍說：我們沿著木橋去找寶箱吧！請你站在大樹旁等我，我會把找到的寶藏分給每一位朋友。'.repeat(mode === 'after' ? 1 : 2)
const boundaryDialogue = '即使我走到舞台左上角，這段很長的台詞也要完整留在下方字幕，台上的台詞框則應該留在可讀的位置，不要蓋住我的臉。'.repeat(2)
const extraCues = mode === 'after'
  ? [
    { kind: 'move', puppetId: ids[0], x: 170, y: 155, scale: 0.8, layer: 12, duration: 1 },
    { kind: 'say', puppetId: ids[0], text: boundaryDialogue, duration: 4 },
    { kind: 'move', puppetId: ids[5], x: 600, y: 455, scale: 0.65, layer: 30, duration: 1 },
    { kind: 'move', puppetId: ids[1], x: 610, y: 430, scale: 0.75, layer: 11, duration: 1 },
    { kind: 'say', puppetId: ids[1], text: '我故意站在寶箱前面，讓寶箱擋住我一點；這是故事需要的互動，不是系統誤排。', duration: 3 },
    { kind: 'exit', puppetId: ids[2], to: 'right', duration: 1 },
    { kind: 'narrate', text: '會跳舞的花從右側退場了，朋友們繼續森林冒險。', duration: 2 },
  ]
  : []
const story = {
  format: 'shadowplay-performance', version: 1, title: '森林裡的寶箱', cast,
  cues: [
    { kind: 'scene', scene: 'storybook', duration: 0.5 },
    ...placements.map((placement) => ({ kind: 'enter', puppetId: placement.id, ...placement, from: 'left', duration: 0.6 })),
    { kind: 'say', puppetId: ids[0], text: dialogue, duration: 8 },
    ...extraCues,
  ],
}
await page.locator('.magic-theatre input[type=file]').setInputFiles({
  name: 'crowded-forest-story.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(story)),
})
await page.getByRole('textbox', { name: '故事名稱' }).waitFor()
await page.getByRole('button', { name: '檢查故事並開始演出' }).click()
await page.getByRole('button', { name: '關閉朗讀' }).click()
await page.getByRole('button', { name: '開始故事' }).click()
await page.locator('.magic-subtitle p').filter({ hasText: '小赤龍說' }).waitFor({ timeout: 15_000 })
await page.locator('canvas.theatre-canvas').screenshot({ path: path.join(output, `${mode}-crowded-stage.png`) })
await page.screenshot({ path: path.join(output, `${mode}-crowded-performance.png`), fullPage: true })
await page.getByRole('button', { name: '切換全螢幕' }).click()
await page.waitForFunction(() => Boolean(document.fullscreenElement))
await page.locator('canvas.theatre-canvas').screenshot({ path: path.join(output, `${mode}-crowded-fullscreen.png`) })
await page.getByRole('button', { name: '切換全螢幕' }).click()
await page.getByRole('button', { name: '暫停', exact: true }).click()
const paused = await page.getByRole('progressbar', { name: '故事進度' }).getAttribute('value')
await page.waitForTimeout(200)
const stillPaused = await page.getByRole('progressbar', { name: '故事進度' }).getAttribute('value')
await page.getByRole('button', { name: '繼續', exact: true }).click()
await page.waitForFunction((value) => Number(document.querySelector('progress')?.getAttribute('value')) > Number(value), paused)
await page.getByRole('button', { name: '從頭重播' }).click()
if (mode === 'after') {
  await page.locator('.magic-subtitle p').filter({ hasText: '即使我走到舞台左上角' }).waitFor({ timeout: 20_000 })
  await page.locator('canvas.theatre-canvas').screenshot({ path: path.join(output, 'after-boundary-stage.png') })
  await page.locator('.magic-subtitle p').filter({ hasText: '我故意站在寶箱前面' }).waitFor({ timeout: 10_000 })
  await page.locator('canvas.theatre-canvas').screenshot({ path: path.join(output, 'after-intentional-overlap-stage.png') })
  await page.locator('.magic-subtitle p').filter({ hasText: '會跳舞的花從右側退場了' }).waitFor({ timeout: 10_000 })
  await page.locator('canvas.theatre-canvas').screenshot({ path: path.join(output, 'after-exit-stage.png') })
}
await page.getByRole('button', { name: '停止並離開' }).click()
await page.getByRole('button', { name: '回到皮影戲' }).click()
const result = {
  mode, ids, paused, stillPaused, resumed: true, restarted: true, exited: true, errors,
  ...(mode === 'after' ? { boundaryChecked: true, intentionalOverlapChecked: true, castExitChecked: true } : {}),
}
await import('node:fs/promises').then(({ writeFile }) => writeFile(path.join(output, `${mode}-visual-results.json`), JSON.stringify(result, null, 2)))
console.log(JSON.stringify(result))
await browser.close()
if (errors.length || paused !== stillPaused) process.exitCode = 1
