# ShadowPlay 皮影小戲台

ShadowPlay 是供一位 6–12 歲兒童與大學生志工共同操作的本機數位皮影舞台。它保留孩子親手製作的素材，提供圖片去背、手動修補、多角色表演、燈光與剪影控制，以及可攜帶的整份作品備份。

目前狀態為 **Phase 3.3 AI 導演候選版本**，保留 Phase 2、Phase 3、Phase 3.1 與 Phase 3.2 的可回復 release checkpoint。130 項單元測試、29 項伺服器測試、28 項 Chromium 瀏覽器測試與 production build 已通過；DeepSeek 端到端流程使用 mock 驗證，尚未以授權金鑰完成真實 provider、成本、延時與故事品質評估。正式工作坊仍需以真實透明塑膠作品、實際 MacBook、投影機、系統中文聲音與場地燈光完成演練。

## 主要功能

- 本機匯入 JPG、PNG、WebP；保留完整原圖。
- 連通邊界去背、淺色／深色底、點背景取色。
- 可復原的裁切、框選移除、擦除與補回畫筆。
- 傳統皮影戲、月夜山林、紙上奇遇，以及本機匯入、命名、預覽與管理的自訂背景。
- 獨立拖曳、縮放、旋轉、翻面、圖層、跳躍與搖晃。
- 燈光亮度、影子柔和度、彩色／黑色剪影。
- 全螢幕演出模式與鍵盤操作。
- IndexedDB 本機保存、輕量舞台狀態立即復原、含自訂背景的整份 JSON 備份與還原。
- 單一角色或背景圖片損壞時，其他素材仍可載入與演出。
- 第三種「AI 魔法劇場」：保留本機草稿、外部 AI JSON 匯入與完整時間軸預覽；另設可選的 DeepSeek AI 導演工作台。
- AI 導演可檢查經授權的去背素材、以安全工具撰寫與修改演出、用真實舞台引擎渲染關鍵格，再把像素與空間診斷送回模型檢視；完成後仍須志工明確套用。
- 支援新故事與「修改或延續目前故事」，後者會攜帶完整既有演出與修改要求；提供實際進度、取消、重試、用量、預算與舊圖片省略提示。
- 進場、移動、跳躍、搖晃、對話、旁白、換景與燈光演出；故事 JSON、角色數、指令數、台詞字數、總時長與單段時長不設固定創意上限，保留有限時間與瀏覽器資源防護。
- 可為作品標記角色、道具或布景用途；魔法演出可調整座標、大小與圖層，並以實際圖片尺寸協助安排初始位置。
- 會避開說話者與附近素材的台詞框、四行摘要與完整底部字幕，以及可單獨開關的台詞框。
- 演出使用暫時舞台狀態，不改動已保存作品；準備好的故事 JSON 可離線重播。

## 執行環境

- Node.js 22 或 24；本次 Phase 3 驗證使用 Node.js 24.18.0。
- Chromium 瀏覽器；本次驗證使用 Google Chrome 157。
- 手動劇場、本機草稿與既有故事播放不需要資料庫、API 金鑰或外部網路。
- 可選 AI 導演使用同源 Vite middleware 連接 DeepSeek；需要 Node.js server、網路與此版本支援的 `deepseek-flash` 模型。

## 本機啟動

第一次準備時需要已安裝的依賴：

```bash
npm ci
npm run build
npm run preview
```

然後在 Chrome 開啟：

```text
http://127.0.0.1:4173
```

開發時可使用：

```bash
npm run dev
```

### 可選 DeepSeek AI 導演

在金鑰所屬的終端機視窗設定環境變數，再啟動 server；不要使用 `VITE_` 前綴、寫入前端程式、localStorage、故事 JSON 或 Git：

```bash
export DEEPSEEK_API_KEY='在此放入你的金鑰'
export DEEPSEEK_BUDGET_USD='1.00'
export DEEPSEEK_MAX_TURNS='12'
npm run preview
```

未設定金鑰時，AI 導演會顯示「尚未設定」，其他劇場功能照常運作。金鑰只留在 server 端，middleware 不會把金鑰或原始 provider 回應送給瀏覽器。預設模型為 `deepseek-flash`，使用 thinking mode、Chat Completions tool calls 與多輪圖片訊息；目前未實作 Responses API。

在「AI 魔法劇場」輸入點子、勾選素材，閱讀傳送說明並明確勾選授權後才能開始。系統只傳送本次選取素材的去背圖片與導演渲染的舞台關鍵格；素材檢查圖會縮至最長邊 512 px 並重新編碼為 WebP，不傳送原始照片。結果先顯示候選、實際關鍵格與導演總結，按「套用導演結果」才進入目前故事編輯器，且不會改動已保存舞台。完整操作與失敗復原見 [工作坊操作手冊](docs/workshop-operator-guide.md)。

### 離線操作的正確邊界

- 可以在 **外部網際網路中斷** 時使用，只要本機正式環境伺服器持續運行。
- 不支援停止 server 後重新整理或重新開啟頁面；Production 不再註冊新的 service worker。
- 啟動時只會移除舊版 `/sw.js` 與 `shadowplay-` 快取，不會刪除 IndexedDB 或其他網站快取。
- 請固定使用同一個 Chrome 個人資料、網址與 port；更換其中任一項可能看到不同的本機作品。

完整操作與緊急恢復流程請見 [工作坊操作手冊](docs/workshop-operator-guide.md)。Phase 3.2 的舞台構圖、播放限制移除、驗證範圍與未完成項目見 [舞台構圖精修報告](docs/audits/shadowplay-phase-3-2-stage-refinement.md)。Phase 3.1 的修正與 Phase 2 回退方式見 [精修報告](docs/audits/shadowplay-phase-3-1-refinement.md)，Phase 3 的原始需求、實作紀錄與獨立稽核見 [AI 魔法劇場報告](docs/audits/shadowplay-phase-3-ai-magic-theatre.md) 與 [Phase 3 獨立稽核報告](docs/audits/shadowplay-phase-3-independent-audit.md)。

## 驗證

```bash
npm run build
npm test
npm run test:server
npm run test:e2e
```

Playwright 優先使用 Mac 上已安裝的 Google Chrome；其他平台需先準備可用的 Playwright Chromium。

Production server 運行時，可重跑完整演練：

```bash
npm run rehearse
```

演練會阻斷所有外部請求，檢查匯入修正、備份還原、演出與立即重新整理，並將結果寫入 `docs/audits/evidence/phase-2-rehearsal-results.json`。演練中的耗時只代表自動化合成圖片流程，不能證明兒童與志工能在 1–2 分鐘內完成真實作品。

## 作品與備份

- 原圖與去背結果保存在瀏覽器 IndexedDB。
- 舞台設定與最近變更會同步寫入 localStorage，降低立即重新整理時遺失編輯的風險。
- 剛加入的作品必須等「作品已存在這台電腦」出現，才算完成 IndexedDB 保存。
- 「備份整份作品」下載的 JSON 包含原圖、去背結果、自訂背景、角色變換與舞台設定。
- 清除瀏覽器網站資料會刪除本機作品；重要作品應另存備份 JSON。

## 已知限制

- 自動去背無法可靠處理所有透明塑膠、反光、陰影、控制桿或複雜背景；手動修補與事前準備仍是必要能力。
- 匯入上限為 25 MB、40 MP；處理圖最長邊為 1600 px。自訂背景不設固定張數，但整份作品備份保留 150 MB、單張備份圖片 30 MB 的技術防護；實際容量仍受裝置記憶體與儲存空間限制。
- 舞台預覽只是近似模擬，不能取代實體投影機與燈光測試。
- 沒有關節、肢體或控制桿模擬；跳躍與搖晃是整隻角色的剛體動作。
- localStorage 無法在 IndexedDB 寫入完成前保存新加入作品的圖片內容。
- 每次拖曳都會立即啟動 IndexedDB 寫入；目標 workshop 筆電的長時間效能仍待實測。
- 目前沒有伺服器停止後的離線重新載入保證。
- 「編一個故事草稿」仍是規則式本機草稿，不是 AI 生成證明。可選 DeepSeek 導演已接入 server middleware，但本次沒有授權金鑰，因此真實 API 連線、模型輸出品質、視覺反覆修正效果、費用與延時尚未驗證。
- AI 導演在明確授權後才會把選取素材與舞台關鍵格傳給 DeepSeek；未授權、取消或失敗時不會傳送圖片。provider 的資料處理條款與工作坊授權仍須由擁有者確認。
- AI 生成回合、輸出 token、上下文與圖片數量有實際資源上限；達到上限會明確拒絕或省略較舊圖片，不會靜態截斷故事或冒充看過被省略的畫面。這些限制不是手動播放故事的創意長度上限。
- AI 匯入只接受 `shadowplay-performance` JSON，不設 512 KB 檔案、600 秒單段或固定總時長上限；仍會拒絕格式錯誤、不存在角色、無效場景／動作、非有限或負數時間，以及超過安全整數可精確表示的總時間。故事仍受瀏覽器記憶體與執行資源限制，不執行 HTML、JavaScript、URL、SSML 或任意表達式，程式碼樣式文字只作為 inert text 顯示。內容仍須人工閱讀是否適合兒童。
- 系統朗讀取決於作業系統已安裝的繁體中文聲音；聲音清單可能延遲出現，部分聲音可能需要網路。
- 故事 JSON 與整份作品備份是不同檔案；故事不會自動併入 Phase 2 作品備份。

## 文件

- [工作坊操作手冊](docs/workshop-operator-guide.md)
- [Phase 3.2 舞台構圖精修報告](docs/audits/shadowplay-phase-3-2-stage-refinement.md)
- [Phase 3.1 精修報告](docs/audits/shadowplay-phase-3-1-refinement.md)
- [Phase 3 獨立稽核報告](docs/audits/shadowplay-phase-3-independent-audit.md)
- [Phase 3 AI 魔法劇場報告](docs/audits/shadowplay-phase-3-ai-magic-theatre.md)
- [Phase 2 穩定化報告](docs/audits/shadowplay-phase-2-stabilization.md)
- [原始實作稽核](docs/audits/shadowplay-implementation-audit.md)
