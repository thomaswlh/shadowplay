import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const evidence = path.join(process.cwd(), 'docs/audits/evidence')
const results = []
const record = (name, data) => {
  results.push({ name, ...data })
  writeFileSync(path.join(evidence, 'controls-audit-results.json'), JSON.stringify(results, null, 2))
  console.log(JSON.stringify({ name, ...data }))
}

async function reset(page) {
  await page.goto('http://127.0.0.1:5173/')
  await page.evaluate(async () => {
    await Promise.all((await navigator.serviceWorker?.getRegistrations?.() || []).map((registration) => registration.unregister()))
    await Promise.all((await indexedDB.databases?.() || []).map(({ name }) => new Promise((resolve) => {
      if (!name) return resolve()
      const request = indexedDB.deleteDatabase(name)
      request.onsuccess = request.onerror = request.onblocked = () => resolve()
    })))
  })
  await page.reload()
  await page.getByRole('application').waitFor()
  await page.waitForTimeout(700)
}

async function project(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const get = request.result.transaction('projects', 'readonly').objectStore('projects').get('current')
      get.onerror = () => reject(get.error)
      get.onsuccess = () => resolve(get.result)
    }
  }))
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await reset(page)

  await page.getByRole('button', { name: '複製角色', exact: true }).click()
  await page.waitForTimeout(700)
  let stored = await project(page)
  record('duplicate-character', { count: stored.puppets.length, selected: stored.selectedId, selectedName: stored.puppets.find((puppet) => puppet.id === stored.selectedId)?.name })

  await page.locator('.puppet-row').filter({ hasText: '月兔（示範）' }).locator('.puppet-select').click()
  await page.getByRole('button', { name: '往前一層', exact: true }).click()
  await page.waitForTimeout(700)
  stored = await project(page)
  record('layer-reorder', { order: stored.puppets.map((puppet) => puppet.name), rabbitIndex: stored.puppets.findIndex((puppet) => puppet.name === '月兔（示範）') })

  await page.getByRole('button', { name: '隱藏月兔（示範）', exact: true }).click()
  await page.waitForTimeout(700)
  stored = await project(page)
  const hidden = stored.puppets.find((puppet) => puppet.name === '月兔（示範）').visible
  await page.getByRole('button', { name: '顯示月兔（示範）', exact: true }).click()
  await page.waitForTimeout(700)
  stored = await project(page)
  record('hide-and-show', { hidden, restoredVisible: stored.puppets.find((puppet) => puppet.name === '月兔（示範）').visible })

  await page.getByRole('button', { name: '角色回到中間', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '回到中間', exact: true }).click()
  await page.waitForTimeout(700)
  stored = await project(page)
  record('reset-positions', { positions: stored.puppets.map(({ name, x, y, rotation, flipX }) => ({ name, x, y, rotation, flipX })), errors })
  await context.close()

  const touchContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const touchPage = await touchContext.newPage()
  await reset(touchPage)
  const beforeTouch = await project(touchPage)
  const canvas = touchPage.locator('canvas.theatre-canvas')
  const box = await canvas.boundingBox()
  const point = (x, y) => ({ x: box.x + x / 1200 * box.width, y: box.y + y / 750 * box.height })
  const start = point(430, 430)
  const end = point(500, 380)
  const session = await touchContext.newCDPSession(touchPage)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 1 }] })
  for (let step = 1; step <= 10; step += 1) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + (end.x - start.x) * step / 10, y: start.y + (end.y - start.y) * step / 10, id: 1 }] })
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await touchPage.waitForTimeout(800)
  const afterTouch = await project(touchPage)
  record('single-touch-drag', { before: { x: beforeTouch.puppets[0].x, y: beforeTouch.puppets[0].y }, after: { x: afterTouch.puppets[0].x, y: afterTouch.puppets[0].y }, delta: { x: afterTouch.puppets[0].x - beforeTouch.puppets[0].x, y: afterTouch.puppets[0].y - beforeTouch.puppets[0].y }, secondUnchanged: afterTouch.puppets[1].x === beforeTouch.puppets[1].x && afterTouch.puppets[1].y === beforeTouch.puppets[1].y })
  await touchPage.screenshot({ path: path.join(evidence, '17-mobile-touch-drag.png'), fullPage: true })
  await touchContext.close()
} finally {
  await browser.close()
}
