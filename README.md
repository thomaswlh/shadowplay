# ShadowPlay 皮影小戲台

繁體中文 | [English](README.en.md)

供 6–12 歲兒童與大學生志工共同操作的本機數位皮影舞台。ShadowPlay 保留孩子親手製作的實體作品，透過本機去背、手動修補、多角色即時演出、燈光剪影模擬與可攜式備份，將紙卡或透明塑膠作品帶上數位戲台，並內建可離線重播的「AI 魔法劇場」與可選的 DeepSeek AI 導演工作台。

## 核心功能

### 素材匯入與修補
- **本機匯入與原圖保留**：支援 JPG、PNG、WebP，全程於瀏覽器本機處理並保留完整原圖。
- **彈性去背與手動精修**：提供連通邊界去背、淺色／深色底切換、點背景取色，以及可復原的裁切、框選移除、擦除與補回畫筆。
- **自訂背景管理**：內建傳統皮影戲、月夜山林、紙上奇遇三種場景，並支援匯入、命名、預覽與管理自訂背景。

### 即時數位皮影舞台
- **多角色操作**：獨立拖曳、縮放、旋轉、翻面、圖層前後調整、跳躍與搖晃，並支援角色／道具／布景用途標記。
- **光影與剪影模擬**：即時調整燈光亮度、影子柔和度與彩色／黑色剪影模式。
- **專注演出模式**：提供全螢幕演出模式與完整鍵盤快捷操作（方向鍵移動、縮放、旋轉、翻面、跳躍、搖晃與復原）。

### AI 魔法劇場與可選 AI 導演
- **離線故事與時間軸預覽**：保留本機規則式故事草稿、外部 AI 產生的 `shadowplay-performance` JSON 匯入、完整時間軸拖曳預覽，以及含避讓台詞框與底部字幕的自動演出。
- **可選 DeepSeek AI 導演**：透過同源 Vite server middleware 連接 DeepSeek，支援「新故事」與「修改或延續目前故事」兩種模式；模型可檢視經授權的去背素材，以安全工具撰寫與調整演出，並由真實舞台引擎渲染關鍵格回傳檢查。
- **明確授權與非破壞式套用**：須經明確授權才傳送選取素材；候選結果須由操作者檢視後手動按「套用導演結果」才進入編輯器，不會覆寫已保存的舞台狀態。

### 本機儲存與可攜式備份
- **雙層本機保存**：原圖與去背結果保存於瀏覽器 IndexedDB，舞台設定與近期變更同步寫入 localStorage 以降低重新整理時的遺失風險。
- **單檔整份備份與容錯**：可匯出與還原含原圖、去背結果、自訂背景與舞台設定的 JSON 備份；單一角色或背景圖片損壞時，其餘素材仍可正常載入與演出。

## 執行環境與技術架構

- **前端**：React 19、TypeScript、Vite 8
- **測試**：Vitest（單元測試）、Node Test Runner（伺服器測試）、Playwright（Chromium E2E 測試）
- **需求環境**：Node.js 22 或 24（驗證版本為 Node.js 24.18.0）與 Chromium／Google Chrome 瀏覽器
- **網路需求**：手動劇場、本機草稿與既有故事播放完全不需要資料庫、API 金鑰或外部網路；僅可選的 DeepSeek AI 導演需要網路與 server 端金鑰

## 快速開始

### 安裝與開發模式

```bash
npm ci
npm run dev
```

### 正式環境建置與啟動（工作坊建議）

```bash
npm ci
npm run build
npm run preview
```

啟動後在 Chrome 開啟：

```text
http://127.0.0.1:4173
```

## 可選：DeepSeek AI 導演設定

若需啟用 AI 導演工作台，請參考 [`.env.example`](.env.example)，於執行 server 的終端機視窗設定環境變數後再啟動：

```bash
export DEEPSEEK_API_KEY='在此放入你的金鑰'
export DEEPSEEK_BUDGET_USD='1.00'
export DEEPSEEK_MAX_TURNS='12'
npm run preview
```

- **金鑰隔離**：切勿使用 `VITE_` 前綴，也不要將金鑰寫入前端程式、localStorage、故事 JSON 或 Git。未設定金鑰時，AI 導演會顯示「尚未設定」，其餘劇場功能不受影響。
- **模型與協定**：預設使用 `deepseek-flash`（Chat Completions tool calls、thinking mode 與多輪圖片訊息），金鑰與原始 provider 回應皆不會暴露給瀏覽器。
- **圖片傳送範圍**：勾選授權後，僅傳送本次選取素材的去背圖片（縮放至最長邊 512 px 並重編為 WebP）與導演渲染的舞台關鍵格，不傳送原始照片。

## 開發與驗證指令

| 指令 | 說明 |
| --- | --- |
| `npm run dev` | 啟動本機開發伺服器（`127.0.0.1`） |
| `npm run build` | 執行 TypeScript 型別檢查（`tsc --noEmit`）並建置正式版本 |
| `npm run preview` | 啟動正式版本本機伺服器（`http://127.0.0.1:4173`） |
| `npm test` | 執行 `src/` 單元測試（Vitest） |
| `npm run test:server` | 執行 AI 導演伺服器 middleware 測試（`server/director.test.mjs`） |
| `npm run test:e2e` | 執行 Playwright Chromium 端到端測試 |
| `npm run rehearse` | 於 `preview` 運行時執行離線自動化演練，結果寫入 `docs/audits/evidence/phase-2-rehearsal-results.json` |

> Playwright 在 macOS 上優先使用已安裝的 Google Chrome；其他平台需先安裝 Playwright Chromium。

## 專案架構

```text
shadowplay/
├── src/
│   ├── components/     # 舞台、控制面板、匯入／背景／說明視窗、AI 魔法劇場與導演面板
│   ├── hooks/          # 戲偶素材、自訂背景與語音旁白狀態管理
│   └── lib/            # 去背演算法、舞台數學與渲染、演出時間軸、導演工具、診斷與備份儲存
├── server/             # Vite 同源 middleware（DeepSeek AI 導演代理、預算與回合防護）
├── tests/              # Playwright E2E 測試（手動舞台、魔法劇場與 AI 導演流程）
├── public/             # 示範戲偶 SVG（dragon、flower、rabbit）與 Web Manifest
├── docs/               # 工作坊操作手冊與各階段稽核報告
└── .env.example        # 可選 AI 導演伺服器環境變數範例
```

## 離線操作與作品備份

- **離線邊界**：只要本機 `npm run preview` 伺服器持續運行，外部網際網路中斷時仍可正常演出與播放既有故事。Production 不註冊新的 service worker，因此不支援關閉伺服器後重新整理頁面。
- **固定執行環境**：請固定使用同一個 Chrome 個人資料、網址與 port（`http://127.0.0.1:4173`），避免因隔離儲存空間看不到既有作品。
- **保存與備份提醒**：新加入的作品須等待「作品已存在這台電腦」提示出現才完成 IndexedDB 寫入；清除瀏覽器資料會移除本機作品，重要作品請透過「備份整份作品」另存 JSON（故事 JSON 需另行下載保存）。

## 已知限制與現場注意事項

- **去背與實體條件**：自動去背對透明塑膠、反光、陰影或複雜背景仍需手動修補；舞台預覽為近似模擬，正式活動前須以實體投影機與場地燈光演練。
- **資源與檔案防護**：單張匯入上限為 25 MB、40 MP（處理圖最長邊 1600 px）；整份作品備份保留 150 MB 總量與單張 30 MB 防護。
- **動作與語音限制**：跳躍與搖晃為整隻角色的剛體動作，不含關節骨架模擬；系統朗讀依賴作業系統已安裝的繁體中文聲音，無可用聲音時可改用字幕播放。
- **AI 導演驗證狀態**：DeepSeek 端到端整合已透過 mock 測試驗證，尚未以正式授權金鑰完成真實 provider 連線、延時、成本與故事品質實測；實際使用前仍須確認 provider 資料條款與工作坊授權，並人工審閱生成內容是否適合兒童。

## 相關文件

- [工作坊操作手冊](docs/workshop-operator-guide.md)：活動前準備、操作流程、AI 導演步驟與突發狀況恢復
- [Phase 3.2 舞台構圖精修報告](docs/audits/shadowplay-phase-3-2-stage-refinement.md)
- [Phase 3.1 精修報告](docs/audits/shadowplay-phase-3-1-refinement.md)
- [Phase 3 獨立稽核報告](docs/audits/shadowplay-phase-3-independent-audit.md)
- [Phase 3 AI 魔法劇場報告](docs/audits/shadowplay-phase-3-ai-magic-theatre.md)
- [Phase 2 穩定化報告](docs/audits/shadowplay-phase-2-stabilization.md)
- [原始實作稽核](docs/audits/shadowplay-implementation-audit.md)
