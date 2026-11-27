# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: theatre.spec.ts >> desktop performance controls, independent dragging, undo, and recovery
- Location: tests/theatre.spec.ts:158:1

# Error details

```
Error: Timeout 10000ms exceeded while waiting on the predicate
```

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  - 1
+ Received  + 3

- Array []
+ Array [
+   "Cannot read properties of undefined (reading 'scene')",
+ ]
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
      - button "復原" [ref=e14] [cursor=pointer]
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
      - application "皮影舞台。拖動角色表演，方向鍵移動，加減鍵縮放，R 旋轉，F 翻面，J 跳躍，W 搖晃。" [active] [ref=e98]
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
```

# Test source

```ts
  1   | import { expect, test as base, type Page } from '@playwright/test'
  2   | 
  3   | const test = base.extend<{ consoleErrors: string[] }>({
  4   |   consoleErrors: [async ({ page }, use) => {
  5   |     const errors: string[] = []
  6   |     page.on('console', (message) => {
  7   |       if (message.type() === 'error') errors.push(message.text())
  8   |     })
  9   |     page.on('pageerror', (error) => errors.push(error.message))
  10  |     await use(errors)
> 11  |     expect(errors).toEqual([])
      |                    ^ Error: expect(received).toEqual(expected) // deep equality
  12  |   }, { auto: true }],
  13  | })
  14  | 
  15  | interface StoredPuppet {
  16  |   id: string
  17  |   name: string
  18  |   x: number
  19  |   y: number
  20  |   scale: number
  21  |   rotation: number
  22  |   flipX: boolean
  23  |   originalType: string
  24  |   originalSize: number
  25  |   processedSize: number
  26  | }
  27  | 
  28  | async function readProject(page: Page): Promise<{ puppets: StoredPuppet[]; scene: string; lighting: { silhouette: boolean; intensity: number } }> {
  29  |   return page.evaluate(() => new Promise((resolve, reject) => {
  30  |     const request = indexedDB.open('shadowplay-theatre', 1)
  31  |     request.onerror = () => reject(new Error('IndexedDB open failed'))
  32  |     request.onsuccess = () => {
  33  |       const database = request.result
  34  |       const transaction = database.transaction('projects', 'readonly')
  35  |       const get = transaction.objectStore('projects').get('current')
  36  |       get.onerror = () => reject(new Error('Project read failed'))
  37  |       get.onsuccess = () => {
  38  |         const project = get.result
  39  |         resolve({
  40  |           scene: project.scene,
  41  |           lighting: project.lighting,
  42  |           puppets: project.puppets.map((puppet: StoredPuppet & { originalBlob: Blob; processedBlob: Blob }) => ({
  43  |             id: puppet.id,
  44  |             name: puppet.name,
  45  |             x: puppet.x,
  46  |             y: puppet.y,
  47  |             scale: puppet.scale,
  48  |             rotation: puppet.rotation,
  49  |             flipX: puppet.flipX,
  50  |             originalType: puppet.originalBlob.type,
  51  |             originalSize: puppet.originalBlob.size,
  52  |             processedSize: puppet.processedBlob.size,
  53  |           })),
  54  |         })
  55  |       }
  56  |     }
  57  |   }))
  58  | }
  59  | 
  60  | async function makePuppetPhoto(page: Page): Promise<Buffer> {
  61  |   const dataUrl = await page.evaluate(() => {
  62  |     const canvas = document.createElement('canvas')
  63  |     canvas.width = 720
  64  |     canvas.height = 540
  65  |     const context = canvas.getContext('2d')!
  66  |     const background = context.createLinearGradient(0, 0, 720, 540)
  67  |     background.addColorStop(0, '#e8e2d5')
  68  |     background.addColorStop(1, '#c8c1b4')
  69  |     context.fillStyle = background
  70  |     context.fillRect(0, 0, 720, 540)
  71  |     context.fillStyle = 'rgba(70, 55, 40, 0.15)'
  72  |     context.beginPath()
  73  |     context.ellipse(365, 445, 190, 28, -0.05, 0, Math.PI * 2)
  74  |     context.fill()
  75  | 
  76  |     context.lineJoin = 'round'
  77  |     context.lineCap = 'round'
  78  |     context.strokeStyle = '#4c3527'
  79  |     context.lineWidth = 10
  80  |     context.fillStyle = '#66998a'
  81  |     context.beginPath()
  82  |     context.moveTo(268, 255)
  83  |     context.bezierCurveTo(230, 320, 250, 407, 344, 426)
  84  |     context.bezierCurveTo(444, 448, 514, 382, 492, 292)
  85  |     context.bezierCurveTo(475, 222, 404, 197, 337, 211)
  86  |     context.bezierCurveTo(308, 217, 284, 232, 268, 255)
  87  |     context.closePath()
  88  |     context.fill()
  89  |     context.stroke()
  90  | 
  91  |     context.fillStyle = '#78aa95'
  92  |     context.beginPath()
  93  |     context.moveTo(301, 236)
  94  |     context.bezierCurveTo(274, 178, 304, 112, 367, 91)
  95  |     context.bezierCurveTo(421, 74, 480, 111, 487, 164)
  96  |     context.bezierCurveTo(493, 211, 453, 245, 408, 248)
  97  |     context.closePath()
  98  |     context.fill()
  99  |     context.stroke()
  100 | 
  101 |     context.fillStyle = '#e7c56e'
  102 |     for (const [x, y] of [[300, 160], [331, 120], [373, 105], [418, 117], [454, 147]]) {
  103 |       context.beginPath()
  104 |       context.moveTo(x, y)
  105 |       context.lineTo(x - 17, y - 39)
  106 |       context.lineTo(x + 16, y - 28)
  107 |       context.closePath()
  108 |       context.fill()
  109 |       context.stroke()
  110 |     }
  111 | 
```