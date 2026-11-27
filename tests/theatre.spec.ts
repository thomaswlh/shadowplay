import { readFile } from 'node:fs/promises'
import { expect, test as base, type Page } from '@playwright/test'

const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await use(errors)
    expect(errors).toEqual([])
  }, { auto: true }],
})

interface StoredPuppet {
  id: string
  name: string
  x: number
  y: number
  scale: number
  rotation: number
  flipX: boolean
  originalType: string
  originalSize: number
  processedSize: number
}

async function readProject(page: Page): Promise<{ puppets: StoredPuppet[]; scene: string; lighting: { silhouette: boolean; intensity: number } }> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(new Error('IndexedDB open failed'))
    request.onsuccess = () => {
      const database = request.result
      const transaction = database.transaction('projects', 'readonly')
      const get = transaction.objectStore('projects').get('current')
      get.onerror = () => reject(new Error('Project read failed'))
      get.onsuccess = () => {
        const project = get.result
        if (!project) {
          database.close()
          reject(new Error('Project has not been saved yet'))
          return
        }
        resolve({
          scene: project.scene,
          lighting: project.lighting,
          puppets: project.puppets.map((puppet: StoredPuppet & { originalBlob: Blob; processedBlob: Blob }) => ({
            id: puppet.id,
            name: puppet.name,
            x: puppet.x,
            y: puppet.y,
            scale: puppet.scale,
            rotation: puppet.rotation,
            flipX: puppet.flipX,
            originalType: puppet.originalBlob.type,
            originalSize: puppet.originalBlob.size,
            processedSize: puppet.processedBlob.size,
          })),
        })
        database.close()
      }
    }
  }))
}

async function makePuppetPhoto(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 720
    canvas.height = 540
    const context = canvas.getContext('2d')!
    const background = context.createLinearGradient(0, 0, 720, 540)
    background.addColorStop(0, '#e8e2d5')
    background.addColorStop(1, '#c8c1b4')
    context.fillStyle = background
    context.fillRect(0, 0, 720, 540)
    context.fillStyle = 'rgba(70, 55, 40, 0.15)'
    context.beginPath()
    context.ellipse(365, 445, 190, 28, -0.05, 0, Math.PI * 2)
    context.fill()

    context.lineJoin = 'round'
    context.lineCap = 'round'
    context.strokeStyle = '#4c3527'
    context.lineWidth = 10
    context.fillStyle = '#66998a'
    context.beginPath()
    context.moveTo(268, 255)
    context.bezierCurveTo(230, 320, 250, 407, 344, 426)
    context.bezierCurveTo(444, 448, 514, 382, 492, 292)
    context.bezierCurveTo(475, 222, 404, 197, 337, 211)
    context.bezierCurveTo(308, 217, 284, 232, 268, 255)
    context.closePath()
    context.fill()
    context.stroke()

    context.fillStyle = '#78aa95'
    context.beginPath()
    context.moveTo(301, 236)
    context.bezierCurveTo(274, 178, 304, 112, 367, 91)
    context.bezierCurveTo(421, 74, 480, 111, 487, 164)
    context.bezierCurveTo(493, 211, 453, 245, 408, 248)
    context.closePath()
    context.fill()
    context.stroke()

    context.fillStyle = '#e7c56e'
    for (const [x, y] of [[300, 160], [331, 120], [373, 105], [418, 117], [454, 147]]) {
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x - 17, y - 39)
      context.lineTo(x + 16, y - 28)
      context.closePath()
      context.fill()
      context.stroke()
    }

    context.fillStyle = '#f3e7c5'
    context.beginPath()
    context.ellipse(406, 158, 30, 27, -0.1, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillStyle = '#2c2822'
    context.beginPath()
    context.arc(416, 153, 7, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = '#4c3527'
    context.lineWidth = 6
    context.beginPath()
    context.arc(410, 166, 18, 0.15, 1.3)
    context.stroke()

    context.fillStyle = '#66998a'
    context.beginPath()
    context.moveTo(286, 371)
    context.lineTo(219, 426)
    context.lineTo(264, 438)
    context.lineTo(315, 401)
    context.closePath()
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(430, 398)
    context.lineTo(482, 443)
    context.lineTo(526, 417)
    context.lineTo(472, 374)
    context.closePath()
    context.fill()
    context.stroke()

    context.fillStyle = 'rgba(255, 255, 255, 0.23)'
    context.beginPath()
    context.moveTo(110, 40)
    context.lineTo(245, 20)
    context.lineTo(510, 540)
    context.lineTo(420, 540)
    context.closePath()
    context.fill()
    return canvas.toDataURL('image/png').split(',')[1]
  })
  return Buffer.from(dataUrl, 'base64')
}

test('desktop performance controls, independent dragging, undo, and recovery', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '傳統皮影戲', exact: true })).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await expect(page.locator('.stage-status')).toHaveCount(0)
  await expect(page.locator('.save-status')).toHaveText('作品已存在這台電腦')
  await page.screenshot({ path: 'artifacts/e2e-desktop.png', fullPage: true })

  const canvas = page.locator('canvas.theatre-canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  const startX = box!.x + 410 / 1200 * box!.width
  const startY = box!.y + 425 / 750 * box!.height
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 100 / 1200 * box!.width, startY - 60 / 750 * box!.height, { steps: 12 })
  await page.mouse.up()
  await expect.poll(async () => (await readProject(page)).puppets[0].x).toBeCloseTo(510, 0)
  const moved = await readProject(page)
  expect(moved.puppets[0].y).toBeCloseTo(365, 0)
  expect(moved.puppets[1].x).toBe(745)

  await page.getByRole('button', { name: '復原', exact: true }).click()
  await expect.poll(async () => (await readProject(page)).puppets[0].x).toBe(410)

  await canvas.focus()
  await page.keyboard.press('ArrowRight')
  await page.reload()
  await expect(page.getByRole('heading', { name: '傳統皮影戲', exact: true })).toBeVisible()
  await expect(page.locator('.stage-status')).toHaveCount(0)
  await expect.poll(async () => (await readProject(page)).puppets[0].x).toBe(422)
  await page.getByRole('button', { name: '向右轉', exact: true }).click()
  await page.getByRole('button', { name: '翻面', exact: true }).click()
  await expect.poll(async () => {
    const puppet = (await readProject(page)).puppets[0]
    return [puppet.rotation, puppet.flipX]
  }).toEqual([10, true])

  const canvasRegion = (x: number, y: number, width: number, height: number) => canvas.evaluate((node: HTMLCanvasElement, region) => {
    const copy = document.createElement('canvas')
    copy.width = region.width
    copy.height = region.height
    copy.getContext('2d')!.drawImage(node, region.x, region.y, region.width, region.height, 0, 0, region.width, region.height)
    return copy.toDataURL()
  }, { x, y, width, height })
  const dragonBefore = await canvasRegion(220, 180, 360, 460)
  const rabbitBefore = await canvasRegion(620, 260, 270, 370)
  await page.locator('.quick-actions').getByRole('button', { name: '跳一下' }).click()
  await page.waitForTimeout(180)
  expect(await canvasRegion(220, 180, 360, 460)).not.toBe(dragonBefore)
  expect(await canvasRegion(620, 260, 270, 370)).toBe(rabbitBefore)

  await page.getByRole('button', { name: '奇想世界', exact: true }).click()
  await expect(page.getByRole('heading', { name: '月夜山林', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /紙上奇遇/ }).click()
  await expect(page.getByRole('heading', { name: '紙上奇遇', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '黑色剪影', exact: true }).click()
  const lightSlider = page.getByRole('slider', { name: '燈光亮度' })
  await lightSlider.focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await readProject(page)).lighting.intensity).toBe(35)

  await page.getByRole('button', { name: '操作說明' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.getByRole('button', { name: '複製角色', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(4)
  await page.getByRole('button', { name: '移除角色', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '移除角色', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: '復原', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(4)
})

test('photo import, imperfect cleanup, brush repair, original preservation, and reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: '加入作品', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') })
  await expect(page.getByRole('alert')).toContainText('請選擇 25 MB 以下')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not a png') })
  await expect(page.getByRole('alert')).toContainText('圖片內容與格式不符')

  const photo = await makePuppetPhoto(page)
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: '孩子的恐龍.png', mimeType: 'image/png', buffer: photo })
  await expect(page.getByRole('heading', { name: '修整你的皮影' })).toBeVisible()
  const editor = page.locator('canvas.editor-canvas')
  await expect(editor).toBeVisible()
  await page.screenshot({ path: 'artifacts/e2e-import-editor.png', fullPage: true })

  const cleaned = await editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  await page.getByRole('button', { name: '看原始照片' }).click()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(cleaned)
  await page.getByRole('button', { name: '看修整結果' }).click()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(cleaned)

  const editorBox = await editor.boundingBox()
  await page.mouse.click(editorBox!.x + editorBox!.width / 2, editorBox!.y + editorBox!.height / 2)
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(cleaned)
  await page.getByRole('button', { name: '復原一筆' }).click()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(cleaned)

  await page.getByRole('button', { name: '補回', exact: true }).click()
  await page.mouse.move(editorBox!.x + editorBox!.width * 0.2, editorBox!.y + editorBox!.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(editorBox!.x + editorBox!.width * 0.3, editorBox!.y + editorBox!.height * 0.2, { steps: 5 })
  await page.mouse.up()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(cleaned)
  await page.getByRole('button', { name: '復原一筆' }).click()

  await page.locator('.editor-toolbar input[type=range]').focus()
  await page.keyboard.press('End')
  await page.getByRole('button', { name: '重新去背' }).click()
  await page.getByRole('dialog').getByRole('textbox', { name: '角色名字' }).fill('孩子的恐龍')
  await page.getByRole('button', { name: '放上舞台' }).click()
  await expect(page.getByRole('button', { name: /孩子的恐龍 第/ })).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(4)

  await expect.poll(async () => (await readProject(page)).puppets.at(-1)?.name).toBe('孩子的恐龍')
  const imported = (await readProject(page)).puppets.at(-1)!
  expect(imported.originalSize).toBe(photo.length)
  expect(imported.originalType).toBe('image/png')
  expect(imported.processedSize).toBeGreaterThan(1000)

  const mask = await page.evaluate(async () => {
    const project = await new Promise<{ puppets: { processedBlob: Blob }[] }>((resolve, reject) => {
      const request = indexedDB.open('shadowplay-theatre', 1)
      request.onsuccess = () => {
        const get = request.result.transaction('projects').objectStore('projects').get('current')
        get.onsuccess = () => resolve(get.result)
        get.onerror = () => reject(get.error)
      }
      request.onerror = () => reject(request.error)
    })
    const url = URL.createObjectURL(project.puppets.at(-1)!.processedBlob)
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let visible = 0
    for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 16) visible += 1
    const result = { cornerAlpha: pixels[3], visible, width: canvas.width, height: canvas.height }
    URL.revokeObjectURL(url)
    return result
  })
  expect(mask.cornerAlpha).toBe(0)
  expect(mask.visible).toBeGreaterThan(1000)

  const pngDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '下載去背 PNG' }).click()
  const png = await pngDownload
  expect(png.suggestedFilename()).toBe('孩子的恐龍-去背.png')
  const pngBytes = await readFile((await png.path())!)
  expect(Array.from(pngBytes.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])

  await page.screenshot({ path: 'artifacts/e2e-imported-stage.png', fullPage: true })
  await page.reload()
  await expect(page.getByRole('button', { name: /孩子的恐龍 第/ })).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(4)
})

test('import crop, broad mask, sampled background, and projection preview are reversible', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: '加入作品', exact: true }).click()
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: await makePuppetPhoto(page) })
  const editor = page.locator('canvas.editor-canvas')
  await expect(editor).toBeVisible()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.width)).toBe(720)
  const initial = await editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  const box = await editor.boundingBox()
  const point = (x: number, y: number): [number, number] => [box!.x + box!.width * x, box!.y + box!.height * y]

  await page.getByRole('button', { name: '裁切', exact: true }).click()
  await page.mouse.move(...point(0.1, 0.1))
  await page.mouse.down()
  await page.mouse.move(...point(0.9, 0.9), { steps: 8 })
  await page.mouse.up()
  await page.getByRole('button', { name: '套用裁切' }).click()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.width)).toBe(576)
  await page.getByRole('button', { name: '復原一筆' }).click()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.width)).toBe(720)
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(initial)

  await page.getByRole('button', { name: '框選移除', exact: true }).click()
  await page.mouse.move(...point(0.42, 0.35))
  await page.mouse.down()
  await page.mouse.move(...point(0.62, 0.62), { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(initial)
  await page.getByRole('button', { name: '復原一筆' }).click()
  await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(initial)

  await page.getByRole('button', { name: '點背景取色', exact: true }).click()
  await page.mouse.click(...point(0.03, 0.03))
  await expect(page.getByRole('button', { name: '背景已取色' })).toBeVisible()
  await page.getByRole('button', { name: '舞台預覽' }).click()
  await expect(page.locator('canvas.projection-preview')).toBeVisible()
  await page.screenshot({ path: 'artifacts/e2e-import-tools.png', fullPage: true })
})

test('presentation keeps performance controls and exits cleanly', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: '開始演出' }).click()
  await expect(page.locator('.presentation-mode')).toBeVisible()
  await expect(page.locator('.control-panel')).toHaveCount(0)
  await page.locator('.presentation-controls select').selectOption({ label: '月兔（示範）' })
  await expect(page.locator('.selected-caption')).toHaveCount(0)
  await page.locator('.presentation-controls').getByRole('button', { name: '搖一搖' }).click()
  await page.getByRole('button', { name: '變成剪影' }).click()
  await expect(page.getByRole('button', { name: '恢復彩色' })).toBeVisible()
  await page.screenshot({ path: 'artifacts/e2e-presentation.png', fullPage: true })

  await page.getByRole('button', { name: '專心看戲' }).click()
  await expect(page.locator('.presentation-controls')).toHaveCount(0)
  await page.getByRole('button', { name: '顯示控制' }).click()
  await expect(page.locator('.presentation-controls')).toBeVisible()
  await page.getByRole('button', { name: '離開演出' }).click()
  await expect(page.locator('.app-shell')).toBeVisible()

  await page.getByRole('button', { name: '開始演出' }).click()
  await expect(page.locator('.presentation-mode')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.app-shell')).toBeVisible()

  await page.locator('.quick-actions').getByRole('button', { name: '跳一下' }).click()
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: '開始演出' }).click()
  const presentationCanvas = page.locator('canvas.theatre-canvas')
  await expect(presentationCanvas).toBeVisible()
  const settled = await presentationCanvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  await page.waitForTimeout(180)
  expect(await presentationCanvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(settled)
})

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('reflows without overflow and keeps touch targets usable', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('listitem')).toHaveCount(3)
    const dimensions = await page.evaluate(() => ({
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      canvasWidth: document.querySelector('canvas.theatre-canvas')!.getBoundingClientRect().width,
      smallButtons: Array.from(document.querySelectorAll('button')).filter((button) => {
        const rectangle = button.getBoundingClientRect()
        return rectangle.width > 0 && rectangle.height > 0 && rectangle.height < 44
      }).length,
    }))
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewport)
    expect(dimensions.canvasWidth).toBeLessThanOrEqual(390)
    expect(dimensions.smallButtons).toBe(0)
    await page.locator('.quick-actions').getByRole('button', { name: '跳一下' }).tap()
    await page.screenshot({ path: 'artifacts/e2e-mobile.png', fullPage: true })

    await page.getByRole('button', { name: '加入作品', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    const dialogWidth = await page.getByRole('dialog').evaluate((node) => node.getBoundingClientRect().width)
    expect(dialogWidth).toBeLessThanOrEqual(390)
    await page.screenshot({ path: 'artifacts/e2e-mobile-import.png', fullPage: true })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.getByRole('button', { name: '加入自訂背景' }).tap()
    const backgroundDialog = page.getByRole('dialog')
    await expect(backgroundDialog).toBeVisible()
    const backgroundDimensions = await backgroundDialog.evaluate((node) => ({ width: node.getBoundingClientRect().width, scrollWidth: node.scrollWidth }))
    expect(backgroundDimensions.width).toBeLessThanOrEqual(390)
    expect(backgroundDimensions.scrollWidth).toBeLessThanOrEqual(390)
    await page.screenshot({ path: 'artifacts/phase3-1/custom-background-mobile.png', fullPage: true })
  })
})

test('one unreadable puppet does not block the remaining cast', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await expect(page.locator('.stage-status')).toHaveCount(0)
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('shadowplay-theatre', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const transaction = database.transaction('projects', 'readwrite')
      const store = transaction.objectStore('projects')
      const get = store.get('current')
      get.onerror = () => reject(get.error)
      get.onsuccess = () => {
        get.result.puppets[0].processedBlob = new Blob(['broken image'], { type: 'image/png' })
        store.put(get.result, 'current')
      }
      transaction.oncomplete = () => { database.close(); resolve() }
      transaction.onerror = () => reject(transaction.error)
    }
  }))
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('其他角色仍可演出')
  await expect(page.locator('.puppet-select img')).toHaveCount(2)
  await expect(page.locator('.stage-status')).toHaveCount(0)
  await page.getByRole('listitem').nth(1).locator('.puppet-select').click()
  await expect(page.locator('.selected-caption strong')).toHaveText('月兔（示範）')
})

test('portable project backup restores artwork and stage settings', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await expect(page.locator('.stage-status')).toHaveCount(0)
  const backupDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '備份整份作品' }).click()
  const backup = await backupDownload
  expect(backup.suggestedFilename()).toMatch(/^ShadowPlay-作品-\d{4}-\d{2}-\d{2}\.json$/)
  const bytes = await readFile((await backup.path())!)
  expect(JSON.parse(bytes.toString()).format).toBe('shadowplay-project')

  await page.getByRole('button', { name: '奇想世界', exact: true }).click()
  await expect(page.getByRole('heading', { name: '月夜山林', exact: true })).toBeVisible()
  await page.locator('input[accept=".json,application/json"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: bytes })
  await expect(page.getByRole('heading', { name: '用這份備份取代現在舞台？' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: '還原這份備份' }).click()
  await expect(page.getByRole('heading', { name: '傳統皮影戲', exact: true })).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await expect(page.locator('.stage-status')).toHaveCount(0)
})

test('custom backgrounds persist, play in Magic Theatre, and survive backup recovery', async ({ page }) => {
  await page.goto('/')
  const background = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 400
    const context = canvas.getContext('2d')!
    context.fillStyle = '#d8c49a'
    context.fillRect(0, 0, 640, 400)
    context.fillStyle = '#6f8b67'
    context.fillRect(0, 260, 640, 140)
    context.fillStyle = '#a63d31'
    context.fillRect(70, 120, 150, 140)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByRole('button', { name: '加入自訂背景' }).click()
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: '孩子的院子.png', mimeType: 'image/png', buffer: Buffer.from(background, 'base64') })
  await expect(page.getByRole('textbox', { name: '背景名字' })).toHaveValue('孩子的院子')
  await expect(page.getByRole('img', { name: '即將加入的自訂背景預覽' })).toBeVisible()
  await page.screenshot({ path: 'artifacts/phase3-1/custom-background-import.png', fullPage: true })
  await page.getByRole('button', { name: '加入背景', exact: true }).click()
  await expect(page.getByRole('heading', { name: '孩子的院子', exact: true })).toBeVisible()

  await page.getByRole('textbox', { name: '背景名字' }).fill('奶奶家的院子')
  await page.getByRole('textbox', { name: '背景名字' }).press('Tab')
  await expect(page.getByRole('heading', { name: '奶奶家的院子', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: '奶奶家的院子', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'AI 魔法劇場', exact: true }).click()
  await expect(page.locator('.story-cue--scene').first()).toContainText('換成奶奶家的院子')
  await page.getByRole('button', { name: '回到皮影戲' }).click()

  const backupDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '備份整份作品' }).click()
  const backup = await backupDownload
  const bytes = await readFile((await backup.path())!)
  const parsed = JSON.parse(bytes.toString())
  expect(parsed.project.backgrounds).toHaveLength(1)
  expect(parsed.project.backgrounds[0].image).toMatch(/^data:image\/png;base64,/)

  await page.getByRole('button', { name: '移除這個背景' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '移除背景' }).click()
  await expect(page.getByRole('heading', { name: '傳統皮影戲', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '復原', exact: true }).click()
  await expect(page.getByRole('heading', { name: '奶奶家的院子', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '移除這個背景' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '移除背景' }).click()
  await page.getByRole('button', { name: '奇想世界', exact: true }).click()
  await expect(page.getByRole('heading', { name: '月夜山林', exact: true })).toBeVisible()
  await page.locator('input[accept=".json,application/json"]').setInputFiles({ name: 'background-backup.json', mimeType: 'application/json', buffer: bytes })
  await page.getByRole('dialog').getByRole('button', { name: '還原這份備份' }).click()
  await expect(page.getByRole('heading', { name: '奶奶家的院子', exact: true })).toBeVisible()
  await page.screenshot({ path: 'artifacts/phase3-1/custom-background-restored.png', fullPage: true })
})

test('production app performs with external internet blocked and local server available', async ({ page, context }) => {
  const requests: string[] = []
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.protocol === 'data:' || url.protocol === 'blob:') {
      requests.push(route.request().url())
      await route.continue()
    } else {
      await route.abort('internetdisconnected')
    }
  })
  await page.goto('http://127.0.0.1:4173')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await page.reload()
  await expect(page.getByRole('heading', { name: '傳統皮影戲', exact: true })).toBeVisible()
  await expect(page.locator('.stage-status')).toHaveCount(0)
  await page.locator('.quick-actions').getByRole('button', { name: '跳一下' }).click()
  await page.getByRole('button', { name: '奇想世界', exact: true }).click()
  await expect(page.getByRole('heading', { name: '月夜山林', exact: true })).toBeVisible()
  expect(requests.filter((url) => /^https?:/.test(url)).every((url) => url.startsWith('http://127.0.0.1:4173'))).toBe(true)
  await page.screenshot({ path: 'artifacts/e2e-offline.png', fullPage: true })
})

test('production startup removes only legacy ShadowPlay workers and caches', async ({ page }) => {
  await page.addInitScript(() => {
    const removed: boolean[] = []
    const registrations = [
      { active: { scriptURL: `${location.origin}/sw.js` }, unregister: async () => { removed.push(true); return true } },
      { active: { scriptURL: `${location.origin}/other-worker.js` }, unregister: async () => { removed.push(false); return true } },
    ]
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistrations: async () => registrations } })
    ;(window as unknown as { legacyCleanup: boolean[] }).legacyCleanup = removed
  })
  await page.goto('http://127.0.0.1:4173')
  await expect(page.getByRole('listitem')).toHaveCount(3)
  await page.evaluate(async () => {
    await caches.open('shadowplay-v1')
    await caches.open('unrelated-site-v1')
  })
  await page.reload()
  await expect.poll(() => page.evaluate(async () => ({
    removed: (window as unknown as { legacyCleanup: boolean[] }).legacyCleanup,
    shadowplayCache: await caches.has('shadowplay-v1'),
    unrelatedCache: await caches.has('unrelated-site-v1'),
    projectRecord: await new Promise<boolean>((resolve) => {
      const request = indexedDB.open('shadowplay-theatre', 1)
      request.onsuccess = () => {
        const get = request.result.transaction('projects').objectStore('projects').get('current')
        get.onsuccess = () => resolve(Boolean(get.result))
        get.onerror = () => resolve(false)
      }
      request.onerror = () => resolve(false)
    }),
  }))).toEqual({ removed: [true], shadowplayCache: false, unrelatedCache: true, projectRecord: true })
})
