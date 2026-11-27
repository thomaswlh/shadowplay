import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await context.newPage()
const consoleMessages = []
const pageErrors = []
const requests = []
page.on('console', (message) => consoleMessages.push({ type: message.type(), text: message.text() }))
page.on('pageerror', (error) => pageErrors.push(error.message))
page.on('requestfailed', (request) => requests.push({ url: request.url(), failure: request.failure()?.errorText }))
const result = {}
await page.goto('http://127.0.0.1:4173/')
await page.evaluate(async () => {
  await navigator.serviceWorker.ready
  if (!navigator.serviceWorker.controller) await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
})
await page.waitForTimeout(500)
result.online = await page.evaluate(async () => ({
  href: location.href,
  controller: navigator.serviceWorker.controller?.scriptURL,
  caches: await Promise.all((await caches.keys()).map(async (key) => ({ key, requests: (await (await caches.open(key)).keys()).map((request) => request.url) }))),
  application: Boolean(document.querySelector('[role=application]')),
}))
await context.setOffline(true)
try {
  const response = await page.reload({ waitUntil: 'domcontentloaded', timeout: 10000 })
  result.reloadResponse = response ? { status: response.status(), url: response.url(), fromServiceWorker: response.fromServiceWorker() } : null
} catch (error) {
  result.reloadError = error.message
}
await page.waitForTimeout(1500)
result.offline = await page.evaluate(async () => ({
  href: location.href,
  title: document.title,
  text: document.body?.innerText,
  application: Boolean(document.querySelector('[role=application]')),
  controller: navigator.serviceWorker.controller?.scriptURL,
  cachedIndex: Boolean(await caches.match('/index.html')),
  cachedRoot: Boolean(await caches.match('/')),
  cachedJs: Boolean(await caches.match('http://127.0.0.1:4173/assets/index-BwFO11G7.js')),
  cachedCss: Boolean(await caches.match('http://127.0.0.1:4173/assets/index-DGrdSPP0.css')),
}))
result.consoleMessages = consoleMessages
result.pageErrors = pageErrors
result.failedRequests = requests
writeFileSync(path.join(process.cwd(), 'docs/audits/evidence/offline-audit-results.json'), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result, null, 2))
await page.screenshot({ path: path.join(process.cwd(), 'docs/audits/evidence/15-offline-reload.png'), fullPage: true })
await browser.close()
