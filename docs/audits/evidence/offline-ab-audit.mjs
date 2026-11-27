import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const output = {}

async function runCase(name, controlledOnlineReload) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const failedRequests = []
  const responses = []
  const consoleMessages = []
  const networkRequests = []
  const session = await context.newCDPSession(page)
  await session.send('Network.enable')
  session.on('Network.requestWillBeSent', (event) => {
    if (new URL(event.request.url).pathname.startsWith('/assets/')) {
      networkRequests.push({ requestId: event.requestId, url: event.request.url, type: event.type, headers: event.request.headers })
    }
  })
  session.on('Network.requestWillBeSentExtraInfo', (event) => {
    const request = networkRequests.find((item) => item.requestId === event.requestId)
    if (request) request.extraHeaders = event.headers
  })
  page.on('requestfailed', (request) => failedRequests.push({ url: request.url(), type: request.resourceType(), failure: request.failure()?.errorText }))
  page.on('response', (response) => {
    if (/\/(?:assets\/|index\.html|$)/.test(new URL(response.url()).pathname)) {
      responses.push({ url: response.url(), status: response.status(), fromServiceWorker: response.fromServiceWorker() })
    }
  })
  page.on('console', (message) => consoleMessages.push({ type: message.type(), text: message.text() }))

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await page.getByRole('application').waitFor()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
    }
  })
  await page.waitForTimeout(700)

  if (controlledOnlineReload) {
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByRole('application').waitFor()
    await page.waitForTimeout(500)
  }

  const beforeOffline = await page.evaluate(async () => {
    const cache = await caches.open('shadowplay-v1')
    const keys = await cache.keys()
    const entries = []
    for (const request of keys) {
      const response = await cache.match(request)
      entries.push({
        url: request.url,
        mode: request.mode,
        credentials: request.credentials,
        destination: request.destination,
        response: response ? { status: response.status, type: response.type, vary: response.headers.get('vary'), contentType: response.headers.get('content-type') } : null,
      })
    }
    const assetUrl = new URL([...document.querySelectorAll('script[src]')].map((script) => script.getAttribute('src')).find((value) => value?.startsWith('/assets/')), location.origin).href
    const assetKey = keys.find((request) => request.url === assetUrl)
    return {
      controller: navigator.serviceWorker.controller?.scriptURL,
      entries,
      matches: {
        stringUrl: Boolean(await cache.match(assetUrl)),
        corsRequest: Boolean(await cache.match(new Request(assetUrl, { mode: 'cors', credentials: 'same-origin' }))),
        cachedKey: assetKey ? Boolean(await cache.match(assetKey)) : false,
        cachedKeyIgnoringVary: assetKey ? Boolean(await cache.match(assetKey, { ignoreVary: true })) : false,
      },
      assetUrl,
      application: Boolean(document.querySelector('[role=application]')),
    }
  })

  failedRequests.length = 0
  responses.length = 0
  consoleMessages.length = 0
  networkRequests.length = 0
  await context.setOffline(true)
  let reloadError = null
  try {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 10000 })
  } catch (error) {
    reloadError = error.message
  }
  await page.waitForTimeout(1500)
  const afterOffline = await page.evaluate(() => ({
    title: document.title,
    application: Boolean(document.querySelector('[role=application]')),
    bodyText: document.body?.innerText?.slice(0, 300),
    controller: navigator.serviceWorker.controller?.scriptURL,
  }))
  output[name] = { controlledOnlineReload, beforeOffline, reloadError, afterOffline, failedRequests, responses, consoleMessages, networkRequests }
  writeFileSync(path.join(process.cwd(), 'docs/audits/evidence/offline-ab-results.json'), JSON.stringify(output, null, 2))
  console.log(JSON.stringify(output[name], null, 2))
  await page.screenshot({ path: path.join(process.cwd(), `docs/audits/evidence/offline-ab-${name}.png`), fullPage: true })
  await context.close()
}

try {
  await runCase('cold', false)
  await runCase('warm', true)
} finally {
  await browser.close()
}
