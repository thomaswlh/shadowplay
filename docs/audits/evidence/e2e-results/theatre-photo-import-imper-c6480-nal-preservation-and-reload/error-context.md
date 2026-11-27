# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: theatre.spec.ts >> photo import, imperfect cleanup, brush repair, original preservation, and reload
- Location: tests/theatre.spec.ts:221:1

# Error details

```
Error: locator.fill: Error: strict mode violation: getByRole('textbox', { name: '角色名字' }) resolved to 2 elements:
    1) <input maxlength="24" value="小赤龍（示範）"/> aka getByRole('complementary', { name: '演出準備' }).getByRole('textbox', { name: '角色名字' })
    2) <input value="孩子的恐龍" maxlength="24" placeholder="例如：我的恐龍"/> aka getByPlaceholder('例如：我的恐龍')

Call log:
  - waiting for getByRole('textbox', { name: '角色名字' })

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - banner [ref=e4]:
    - generic "ShadowPlay 皮影小戲台" [ref=e5]:
      - generic [aria-hidden] [ref=e6]: 影
      - generic [ref=e7]:
        - strong [ref=e8]: ShadowPlay
        - generic [ref=e9]: 皮影小戲台
    - navigation "切換演出風格" [ref=e10]:
      - button "皮影戲" [pressed] [ref=e11] [cursor=pointer]
      - button "奇想世界" [ref=e12] [cursor=pointer]
    - generic [ref=e13]:
      - button "復原" [disabled] [ref=e14]
      - button "操作說明" [ref=e15] [cursor=pointer]
      - button "開始演出" [ref=e16] [cursor=pointer]
  - generic [ref=e17]:
    - complementary "演出準備" [ref=e18]:
      - region "戲偶" [ref=e19]:
        - generic [ref=e20]:
          - heading "戲偶" [level=2] [ref=e21]
          - button "加入作品" [ref=e22] [cursor=pointer]
        - list "舞台上的戲偶" [ref=e23]:
          - listitem [ref=e24]:
            - button "小赤龍（示範） 第 1 層" [pressed] [ref=e25] [cursor=pointer]:
              - generic [ref=e26]: 小赤龍（示範）
              - generic [ref=e27]: 第 1 層
            - button "隱藏小赤龍（示範）" [ref=e28] [cursor=pointer]: 隱藏
          - listitem [ref=e29]:
            - button "月兔（示範） 第 2 層" [ref=e30] [cursor=pointer]:
              - generic [ref=e31]: 月兔（示範）
              - generic [ref=e32]: 第 2 層
            - button "隱藏月兔（示範）" [ref=e33] [cursor=pointer]: 隱藏
          - listitem [ref=e34]:
            - button "會跳舞的花（示範） 第 3 層" [ref=e35] [cursor=pointer]:
              - generic [ref=e36]: 會跳舞的花（示範）
              - generic [ref=e37]: 第 3 層
            - button "隱藏會跳舞的花（示範）" [ref=e38] [cursor=pointer]: 隱藏
        - generic [ref=e39]:
          - generic [ref=e40]:
            - generic [ref=e41]: 角色名字
            - textbox "角色名字" [ref=e42]: 小赤龍（示範）
          - generic [ref=e43]:
            - generic [ref=e44]: 大小
            - slider "大小" [ref=e45] [cursor=pointer]: "0.85"
            - status [ref=e46]: 83%
          - generic [ref=e47]:
            - button "向左轉" [ref=e48] [cursor=pointer]
            - button "向右轉" [ref=e49] [cursor=pointer]
            - button "翻面" [ref=e50] [cursor=pointer]
            - button "複製角色" [ref=e51] [cursor=pointer]
            - button "往後一層" [ref=e52] [cursor=pointer]
            - button "往前一層" [ref=e53] [cursor=pointer]
          - generic [ref=e54]:
            - button "跳一下" [ref=e55] [cursor=pointer]
            - button "搖一搖" [ref=e56] [cursor=pointer]
          - generic [ref=e57]:
            - button "下載原圖" [ref=e58] [cursor=pointer]
            - button "移除角色" [ref=e59] [cursor=pointer]
        - button "補回示範角色" [ref=e60] [cursor=pointer]
      - region "舞台設定" [ref=e61]:
        - heading "舞台設定" [level=2] [ref=e62]
        - generic "選擇場景" [ref=e63]:
          - button "傳統皮影戲 暖燈、布幕與透光紙屏" [pressed] [ref=e64] [cursor=pointer]:
            - generic [ref=e66]:
              - strong [ref=e67]: 傳統皮影戲
              - generic [ref=e68]: 暖燈、布幕與透光紙屏
          - button "月夜山林 月色、松林與遠處山谷" [ref=e69] [cursor=pointer]:
            - generic [ref=e71]:
              - strong [ref=e72]: 月夜山林
              - generic [ref=e73]: 月色、松林與遠處山谷
          - button "紙上奇遇 日光、青山與會動的紙偶" [ref=e74] [cursor=pointer]:
            - generic [ref=e76]:
              - strong [ref=e77]: 紙上奇遇
              - generic [ref=e78]: 日光、青山與會動的紙偶
        - generic "角色色彩" [ref=e79]:
          - button "彩色皮影" [pressed] [ref=e80] [cursor=pointer]
          - button "黑色剪影" [ref=e81] [cursor=pointer]
        - generic [ref=e82]:
          - generic [ref=e83]: 燈光亮度
          - slider "燈光亮度" [ref=e84] [cursor=pointer]: "76"
          - status [ref=e85]: 76%
        - generic [ref=e86]:
          - generic [ref=e87]: 影子柔和度
          - slider "影子柔和度" [ref=e88] [cursor=pointer]: "38"
          - status [ref=e89]: 38%
        - button "角色回到中間" [ref=e90] [cursor=pointer]
    - main [ref=e91]:
      - generic [ref=e92]:
        - generic [ref=e93]:
          - heading "傳統皮影戲" [level=1] [ref=e94]
          - paragraph [ref=e95]: 暖燈、布幕與透光紙屏
        - status [ref=e96]: 作品已存在這台電腦
      - application "皮影舞台。拖動角色表演，方向鍵移動，加減鍵縮放，R 旋轉，F 翻面，J 跳躍，W 搖晃。" [ref=e98]
      - generic [ref=e99]:
        - generic [ref=e100]:
          - generic [ref=e101]: 現在表演
          - strong [ref=e102]: 小赤龍（示範）
        - generic [ref=e103]:
          - button "跳一下" [ref=e104] [cursor=pointer]
          - button "搖一搖" [ref=e105] [cursor=pointer]
      - paragraph [ref=e106]: 拖動角色就能演戲。多選幾個角色，讓牠們一起動起來。
  - contentinfo [ref=e107]:
    - generic [ref=e108]: 影在光後，故事在孩子手中。
    - generic [ref=e109]: 所有作品只留在這台電腦，不需要網路。
  - dialog "修整你的皮影" [ref=e111]:
    - generic [ref=e112]:
      - generic [ref=e113]:
        - heading "修整你的皮影" [level=2] [ref=e114]
        - paragraph [ref=e115]: 先去背，再用畫筆修補。原始照片會完整保留。
      - button "關閉視窗" [ref=e116] [cursor=pointer]: ×
    - generic [ref=e117]:
      - generic [ref=e118]:
        - generic "去背方式" [ref=e119]:
          - button "自動" [pressed] [ref=e120] [cursor=pointer]
          - button "淺色底" [ref=e121] [cursor=pointer]
          - button "深色底" [ref=e122] [cursor=pointer]
        - generic [ref=e123]:
          - generic [ref=e124]: 去背強度
          - slider "去背強度" [ref=e125] [cursor=pointer]: "64"
          - status [ref=e126]: "64"
        - button "重新去背" [active] [ref=e127] [cursor=pointer]
      - generic "皮影去背編輯畫布，可用畫筆擦除或補回" [ref=e129]
      - generic [ref=e130]:
        - generic "修整畫筆" [ref=e131]:
          - button "擦除" [ref=e132] [cursor=pointer]
          - button "補回" [pressed] [ref=e133] [cursor=pointer]
        - generic [ref=e134]:
          - generic [ref=e135]: 筆刷大小
          - slider "筆刷大小" [ref=e136] [cursor=pointer]: "42"
          - status [ref=e137]: "42"
        - button "復原一筆" [disabled] [ref=e138]
        - button "看原始照片" [ref=e139] [cursor=pointer]
        - button "換一張" [ref=e140] [cursor=pointer]
      - generic [ref=e141]:
        - generic [ref=e142]:
          - generic [ref=e143]: 角色名字
          - textbox "角色名字" [ref=e144]:
            - /placeholder: 例如：我的恐龍
            - text: 孩子的恐龍
        - button "放上舞台" [ref=e145] [cursor=pointer]
      - paragraph [ref=e146]: 重新去背會清除手動修整。原圖永遠保留，可隨時換一張或重新開始。
```

# Test source

```ts
  160 |   await expect(page.getByRole('heading', { name: '傳統皮影戲', exact: true })).toBeVisible()
  161 |   await expect(page.getByRole('listitem')).toHaveCount(3)
  162 |   await page.screenshot({ path: 'artifacts/e2e-desktop.png', fullPage: true })
  163 | 
  164 |   const canvas = page.locator('canvas.theatre-canvas')
  165 |   const box = await canvas.boundingBox()
  166 |   expect(box).not.toBeNull()
  167 |   const startX = box!.x + 410 / 1200 * box!.width
  168 |   const startY = box!.y + 425 / 750 * box!.height
  169 |   await page.mouse.move(startX, startY)
  170 |   await page.mouse.down()
  171 |   await page.mouse.move(startX + 100 / 1200 * box!.width, startY - 60 / 750 * box!.height, { steps: 12 })
  172 |   await page.mouse.up()
  173 |   await expect.poll(async () => (await readProject(page)).puppets[0].x).toBeCloseTo(510, 0)
  174 |   const moved = await readProject(page)
  175 |   expect(moved.puppets[0].y).toBeCloseTo(365, 0)
  176 |   expect(moved.puppets[1].x).toBe(745)
  177 | 
  178 |   await page.getByRole('button', { name: '復原', exact: true }).click()
  179 |   await expect.poll(async () => (await readProject(page)).puppets[0].x).toBe(410)
  180 | 
  181 |   await canvas.focus()
  182 |   await page.keyboard.press('ArrowRight')
  183 |   await expect.poll(async () => (await readProject(page)).puppets[0].x).toBe(422)
  184 |   await page.getByRole('button', { name: '向右轉', exact: true }).click()
  185 |   await page.getByRole('button', { name: '翻面', exact: true }).click()
  186 |   await expect.poll(async () => {
  187 |     const puppet = (await readProject(page)).puppets[0]
  188 |     return [puppet.rotation, puppet.flipX]
  189 |   }).toEqual([10, true])
  190 | 
  191 |   const beforeJump = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  192 |   await page.locator('.quick-actions').getByRole('button', { name: '跳一下' }).click()
  193 |   await page.waitForTimeout(180)
  194 |   const duringJump = await canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  195 |   expect(duringJump).not.toBe(beforeJump)
  196 | 
  197 |   await page.getByRole('button', { name: '奇想世界', exact: true }).click()
  198 |   await expect(page.getByRole('heading', { name: '月夜山林', exact: true })).toBeVisible()
  199 |   await page.getByRole('button', { name: /紙上奇遇/ }).click()
  200 |   await expect(page.getByRole('heading', { name: '紙上奇遇', exact: true })).toBeVisible()
  201 |   await page.getByRole('button', { name: '黑色剪影', exact: true }).click()
  202 |   const lightSlider = page.getByRole('slider', { name: '燈光亮度' })
  203 |   await lightSlider.focus()
  204 |   await page.keyboard.press('Home')
  205 |   await expect.poll(async () => (await readProject(page)).lighting.intensity).toBe(35)
  206 | 
  207 |   await page.getByRole('button', { name: '操作說明' }).click()
  208 |   await expect(page.getByRole('dialog')).toBeVisible()
  209 |   await page.keyboard.press('Escape')
  210 |   await expect(page.getByRole('dialog')).toHaveCount(0)
  211 | 
  212 |   await page.getByRole('button', { name: '複製角色', exact: true }).click()
  213 |   await expect(page.getByRole('listitem')).toHaveCount(4)
  214 |   await page.getByRole('button', { name: '移除角色', exact: true }).click()
  215 |   await page.getByRole('dialog').getByRole('button', { name: '移除角色', exact: true }).click()
  216 |   await expect(page.getByRole('listitem')).toHaveCount(3)
  217 |   await page.getByRole('button', { name: '復原', exact: true }).click()
  218 |   await expect(page.getByRole('listitem')).toHaveCount(4)
  219 | })
  220 | 
  221 | test('photo import, imperfect cleanup, brush repair, original preservation, and reload', async ({ page }) => {
  222 |   await page.goto('/')
  223 |   await expect(page.getByRole('listitem')).toHaveCount(3)
  224 |   await page.getByRole('button', { name: '加入作品', exact: true }).click()
  225 |   await expect(page.getByRole('dialog')).toBeVisible()
  226 | 
  227 |   await page.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') })
  228 |   await expect(page.getByRole('alert')).toContainText('請選擇 25 MB 以下')
  229 | 
  230 |   const photo = await makePuppetPhoto(page)
  231 |   await page.locator('input[type=file]').setInputFiles({ name: '孩子的恐龍.png', mimeType: 'image/png', buffer: photo })
  232 |   await expect(page.getByRole('heading', { name: '修整你的皮影' })).toBeVisible()
  233 |   const editor = page.locator('canvas.editor-canvas')
  234 |   await expect(editor).toBeVisible()
  235 |   await page.screenshot({ path: 'artifacts/e2e-import-editor.png', fullPage: true })
  236 | 
  237 |   const cleaned = await editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())
  238 |   await page.getByRole('button', { name: '看原始照片' }).click()
  239 |   await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(cleaned)
  240 |   await page.getByRole('button', { name: '看修整結果' }).click()
  241 |   await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(cleaned)
  242 | 
  243 |   const editorBox = await editor.boundingBox()
  244 |   await page.mouse.click(editorBox!.x + editorBox!.width / 2, editorBox!.y + editorBox!.height / 2)
  245 |   await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(cleaned)
  246 |   await page.getByRole('button', { name: '復原一筆' }).click()
  247 |   await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).toBe(cleaned)
  248 | 
  249 |   await page.getByRole('button', { name: '補回', exact: true }).click()
  250 |   await page.mouse.move(editorBox!.x + editorBox!.width * 0.2, editorBox!.y + editorBox!.height * 0.2)
  251 |   await page.mouse.down()
  252 |   await page.mouse.move(editorBox!.x + editorBox!.width * 0.3, editorBox!.y + editorBox!.height * 0.2, { steps: 5 })
  253 |   await page.mouse.up()
  254 |   await expect.poll(() => editor.evaluate((node: HTMLCanvasElement) => node.toDataURL())).not.toBe(cleaned)
  255 |   await page.getByRole('button', { name: '復原一筆' }).click()
  256 | 
  257 |   await page.locator('.editor-toolbar input[type=range]').focus()
  258 |   await page.keyboard.press('End')
  259 |   await page.getByRole('button', { name: '重新去背' }).click()
> 260 |   await page.getByRole('textbox', { name: '角色名字' }).fill('孩子的恐龍')
      |                                                     ^ Error: locator.fill: Error: strict mode violation: getByRole('textbox', { name: '角色名字' }) resolved to 2 elements:
  261 |   await page.getByRole('button', { name: '放上舞台' }).click()
  262 |   await expect(page.getByRole('button', { name: /孩子的恐龍 第/ })).toBeVisible()
  263 |   await expect(page.getByRole('listitem')).toHaveCount(4)
  264 | 
  265 |   await expect.poll(async () => (await readProject(page)).puppets.at(-1)?.name).toBe('孩子的恐龍')
  266 |   const imported = (await readProject(page)).puppets.at(-1)!
  267 |   expect(imported.originalSize).toBe(photo.length)
  268 |   expect(imported.originalType).toBe('image/png')
  269 |   expect(imported.processedSize).toBeGreaterThan(1000)
  270 | 
  271 |   const mask = await page.evaluate(async () => {
  272 |     const project = await new Promise<{ puppets: { processedBlob: Blob }[] }>((resolve, reject) => {
  273 |       const request = indexedDB.open('shadowplay-theatre', 1)
  274 |       request.onsuccess = () => {
  275 |         const get = request.result.transaction('projects').objectStore('projects').get('current')
  276 |         get.onsuccess = () => resolve(get.result)
  277 |         get.onerror = () => reject(get.error)
  278 |       }
  279 |       request.onerror = () => reject(request.error)
  280 |     })
  281 |     const url = URL.createObjectURL(project.puppets.at(-1)!.processedBlob)
  282 |     const image = new Image()
  283 |     image.src = url
  284 |     await image.decode()
  285 |     const canvas = document.createElement('canvas')
  286 |     canvas.width = image.naturalWidth
  287 |     canvas.height = image.naturalHeight
  288 |     const context = canvas.getContext('2d')!
  289 |     context.drawImage(image, 0, 0)
  290 |     const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  291 |     let visible = 0
  292 |     for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 16) visible += 1
  293 |     const result = { cornerAlpha: pixels[3], visible, width: canvas.width, height: canvas.height }
  294 |     URL.revokeObjectURL(url)
  295 |     return result
  296 |   })
  297 |   expect(mask.cornerAlpha).toBe(0)
  298 |   expect(mask.visible).toBeGreaterThan(1000)
  299 | 
  300 |   await page.screenshot({ path: 'artifacts/e2e-imported-stage.png', fullPage: true })
  301 |   await page.reload()
  302 |   await expect(page.getByRole('button', { name: /孩子的恐龍 第/ })).toBeVisible()
  303 |   await expect(page.getByRole('listitem')).toHaveCount(4)
  304 | })
  305 | 
  306 | test('presentation keeps performance controls and exits cleanly', async ({ page }) => {
  307 |   await page.goto('/')
  308 |   await expect(page.getByRole('listitem')).toHaveCount(3)
  309 |   await page.getByRole('button', { name: '開始演出' }).click()
  310 |   await expect(page.locator('.presentation-mode')).toBeVisible()
  311 |   await expect(page.locator('.control-panel')).toHaveCount(0)
  312 |   await page.locator('.presentation-controls select').selectOption({ label: '月兔（示範）' })
  313 |   await expect(page.locator('.selected-caption')).toHaveCount(0)
  314 |   await page.locator('.presentation-controls').getByRole('button', { name: '搖一搖' }).click()
  315 |   await page.getByRole('button', { name: '變成剪影' }).click()
  316 |   await expect(page.getByRole('button', { name: '恢復彩色' })).toBeVisible()
  317 |   await page.screenshot({ path: 'artifacts/e2e-presentation.png', fullPage: true })
  318 | 
  319 |   await page.getByRole('button', { name: '專心看戲' }).click()
  320 |   await expect(page.locator('.presentation-controls')).toHaveCount(0)
  321 |   await page.getByRole('button', { name: '顯示控制' }).click()
  322 |   await expect(page.locator('.presentation-controls')).toBeVisible()
  323 |   await page.getByRole('button', { name: '離開演出' }).click()
  324 |   await expect(page.locator('.app-shell')).toBeVisible()
  325 | 
  326 |   await page.getByRole('button', { name: '開始演出' }).click()
  327 |   await expect(page.locator('.presentation-mode')).toBeVisible()
  328 |   await page.keyboard.press('Escape')
  329 |   await expect(page.locator('.app-shell')).toBeVisible()
  330 | })
  331 | 
  332 | test.describe('mobile', () => {
  333 |   test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  334 | 
  335 |   test('reflows without overflow and keeps touch targets usable', async ({ page }) => {
  336 |     await page.goto('/')
  337 |     await expect(page.getByRole('listitem')).toHaveCount(3)
  338 |     const dimensions = await page.evaluate(() => ({
  339 |       viewport: innerWidth,
  340 |       scrollWidth: document.documentElement.scrollWidth,
  341 |       canvasWidth: document.querySelector('canvas.theatre-canvas')!.getBoundingClientRect().width,
  342 |       smallButtons: Array.from(document.querySelectorAll('button')).filter((button) => {
  343 |         const rectangle = button.getBoundingClientRect()
  344 |         return rectangle.width > 0 && rectangle.height > 0 && rectangle.height < 44
  345 |       }).length,
  346 |     }))
  347 |     expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewport)
  348 |     expect(dimensions.canvasWidth).toBeLessThanOrEqual(390)
  349 |     expect(dimensions.smallButtons).toBe(0)
  350 |     await page.locator('.quick-actions').getByRole('button', { name: '跳一下' }).tap()
  351 |     await page.screenshot({ path: 'artifacts/e2e-mobile.png', fullPage: true })
  352 | 
  353 |     await page.getByRole('button', { name: '加入作品', exact: true }).click()
  354 |     await expect(page.getByRole('dialog')).toBeVisible()
  355 |     const dialogWidth = await page.getByRole('dialog').evaluate((node) => node.getBoundingClientRect().width)
  356 |     expect(dialogWidth).toBeLessThanOrEqual(390)
  357 |     await page.screenshot({ path: 'artifacts/e2e-mobile-import.png', fullPage: true })
  358 |     await page.keyboard.press('Escape')
  359 |     await expect(page.getByRole('dialog')).toHaveCount(0)
  360 |   })
```