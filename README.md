# ShadowPlay 皮影小戲台

ShadowPlay 是供一位 6–12 歲兒童與大學生志工共同操作的本機數位皮影舞台。它保留孩子親手製作的素材，提供圖片去背、手動修補、多角色表演、燈光與剪影控制，以及可攜帶的整份作品備份。

目前狀態為 **Phase 3.2 舞台構圖候選版本**，保留 Phase 2、Phase 3 與 Phase 3.1 的可回復 release checkpoint。64 項單元測試、22 項瀏覽器測試與 production build 已通過，但正式工作坊仍需以真實透明塑膠作品、實際 MacBook、投影機、系統中文聲音與場地燈光完成演練；不得把合成圖片測試視為無條件可用證明。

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
- 第三種「AI 魔法劇場」：選擇現有角色、產生明確標示為本機草稿的故事、編輯台詞，或以外部 AI 的嚴格 JSON 匯入後本機播放。
- 進場、移動、跳躍、搖晃、對話、旁白、換景與燈光演出；故事 JSON、角色數、指令數、台詞字數、總時長與單段時長不設固定創意上限，保留有限時間與瀏覽器資源防護。
- 可為作品標記角色、道具或布景用途；魔法演出可調整座標、大小與圖層，並以實際圖片尺寸協助安排初始位置。
- 會避開說話者與附近素材的台詞框、四行摘要與完整底部字幕，以及可單獨開關的台詞框。
- 演出使用暫時舞台狀態，不改動已保存作品；準備好的故事 JSON 可離線重播。

## 執行環境

- Node.js 22 或 24；本次 Phase 3 驗證使用 Node.js 24.18.0。
- Chromium 瀏覽器；本次驗證使用 Google Chrome 157。
- 不需要另行架設資料庫、雲端服務、API 金鑤或外部網路。

## 本機啟動

第一次準備時需要已安裝的依賴：

```bash
npm ci
npm run build
npm run preview
```

然后在 Chrome 開啟：

```text
http://127.0.0.1:4173
```

開發時可使用：

```bash
npm run dev
```

### 離線操作的正確邊界

- 可以在 **外部網際網路中斷** 時使用，只要本機正式環境伺服器持續運行。
- 不支援停止 server 後重新整理或重新開啟頁面；Production 不再註冊新的 service worker。
- 啟動時只會移除舊版 `/sw.js` 與 `shadowplay-` 快取，不會刪除 IndexedDB 或其他網站快取。
- 請固定使用同一個 Chrome 個人資料、網址與 port；更換其中任一項可能看到不同的本機作品。

完整操作與緊急恢復流程請見 [工作坊操作手冊](docs/workshop-operator-guide.md)。Phase 3.2 的舞台構圖、播放限制移除、驗證範圍與未完成項目見 [舞台構圖精修報告](docs/audits/shadowplay-phase-3-2-stage-refinement.md)。Phase 3.1 的修正與 Phase 2 回退方式見 [精修報告](docs/audits/shadowplay-phase-3-1-refinement.md)，Phase 3 的原始需求與實作紀錄見 [AI 魔法劇場報告](docs/audits/shadowplay-phase-3-ai-magic-theatre.md)。

## 驗證

```bash
npm run build
npm test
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
- Phase 3 沒有內建即時 AI 生成、API 金鑰或 artwork 上傳；「編一個故事草稿」是規則式本機草稿，不是 AI 生成證明。
- 外部 AI 需由志工另行使用既有服務，可能受其費用、條款與網路政策約束；本專案不會自動上傳角色圖片或發出 AI 請求。
- AI 匯入只接受 `shadowplay-performance` JSON，不設 512 KB 檔案、600 秒單段或固定總時長上限；仍會拒絕格式錯誤、不存在角色、無效場景／動作、非有限或負數時間，以及超過安全整數可精確表示的總時間。故事仍受瀏覽器記憶體與執行資源限制，不執行 HTML、JavaScript、URL、SSML 或任意表達式，程式碼樣式文字只作為 inert text 顯示。內容仍須人工閱讀是否適合兒童。
- 系統朗讀取決於作業系統已安裝的繁體中文聲音；聲音清單可能延遲出現，部分聲音可能需要網路。
- 故事 JSON 與整份作品備份是不同檔案；故事不會自動併入 Phase 2 作品備份。

## 文件

- [工作坊操作手冊](docs/workshop-operator-guide.md)
- [Phase 3.2 舞台構圖精修報告](docs/audits/shadowplay-phase-3-2-stage-refinement.md)
- [Phase 3.1 精修報告](docs/audits/shadowplay-phase-3-1-refinement.md)
- [Phase 3 AI 魔法劇場報告](docs/audits/shadowplay-phase-3-ai-magic-theatre.md)
- [Phase 2 穩定化報告](docs/audits/shadowplay-phase-2-stabilization.md)
- [原始實作稽核](docs/audits/shadowplay-implementation-audit.md)
