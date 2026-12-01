import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
await context.addInitScript(() => {
  window.__auditSpeech = []
  const synth = window.speechSynthesis
  for (const name of ['speak', 'cancel', 'pause', 'resume']) {
    const original = synth[name].bind(synth)
    synth[name] = (utterance) => {
      window.__auditSpeech.push({ event: name, text: utterance?.text ?? '', at: Math.round(performance.now()) })
      return original(utterance)
    }
  }
})
const page = await context.newPage()
page.on('console', (message) => console.log('console', message.type(), message.text()))
page.on('pageerror', (error) => console.log('pageerror', error.message))
await page.goto('http://127.0.0.1:4173')
await page.getByRole('listitem').first().waitFor()
await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
await page.getByRole('button', { name: '檢查故事並開始演出', exact: true }).click()
await page.getByRole('button', { name: '開始故事', exact: true }).click()
const samples = []
for (let index = 0; index < 16; index += 1) {
  await page.waitForTimeout(500)
  samples.push(await page.evaluate(() => ({
    visibility: document.visibilityState,
    progress: document.querySelector('progress')?.value,
    buttons: [...document.querySelectorAll('button')].map((button) => button.textContent.trim()).filter((text) => ['暫停', '繼續', '再看一次'].includes(text)),
    subtitle: document.querySelector('.magic-subtitle')?.textContent,
    speech: window.__auditSpeech,
  })))
}
await writeFile(new URL('./playback-debug-results.json', import.meta.url), `${JSON.stringify(samples, null, 2)}\n`)
await browser.close()
