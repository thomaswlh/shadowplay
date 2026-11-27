# ShadowPlay Phase 3：AI 魔法劇場

- 日期：2026-11-27
- 工作坊：2026-11-28 下午
- 分支：`feature/ai-magic-theatre`
- 狀態：實驗性候選版本，不取代 Phase 2 穩定版
- Phase 2 checkpoint：`phase-2-workshop-rc1`，仍指向 `cc4b8b0b3ac97f6899f01d9d0ba31a893a81fb5a`

## 1. 結論與工作坊判定

Phase 3 已完成「選角色、給點子、取得或匯入故事、閱讀修改、本機自動演出、暫停與重播」的可用流程。演出直接使用孩子現有的作品，沒有重新生成角色圖片，也沒有把演出狀態寫回已保存舞台。

| 用途 | 判定 | 條件 |
|---|---|---|
| Phase 2 手動皮影戲與奇想世界 | **主要備援，Amber / 有條件就緒** | 保持既有本機 server、投影、備份與材料演練要求。 |
| Phase 3 預先準備的魔法故事 | **可作為明日附加演示，Amber / 志工陪同** | 必須先在正式 MacBook、Chrome profile、投影機與音訊上完成一次完整演練。 |
| Phase 3 現場即時 AI 生成 | **不納入明日主要流程，Red / 未驗證** | 應用沒有內建即時 AI；外部服務的品質、費用、條款與內容安全性均未實測。 |

因此，Phase 3 適合作為可選、已準備、由志工陪同的短劇演示，不適合作為工作坊唯一依賴。若現場排練不順，應直接使用 Phase 2，不必修復 Phase 3 才能繼續活動。

## 2. 選擇的 AI 與播放架構

採用 **外部 AI 產生嚴格 JSON，ShadowPlay 本機驗證後離線播放**。

- 沒有 backend、provider SDK、API 金鑰、帳號、雲端部署或 runtime AI 請求。
- 不會自動上傳角色圖片、照片或兒童個人資料。
- 「編一個故事草稿」是明確標示的規則式本機草稿，不是即時 AI，也不能當作 AI 生成品質證據。
- 志工可複製內建導演指引到既有外部 AI，再把 JSON 貼回或選檔匯入。
- 匯入的故事 JSON 可在外部網路中斷時重播，只要本機 production server 保持運行。
- 故事 JSON 不含圖片，與整份作品備份分開保存。

沒有採用需要金鑰或收費的前端直連 API，以保留 Phase 2 的本機簡單性與明日可回復性。

## 3. 已完成功能

### 故事準備

- 選擇 1 到 6 個現有角色，支援單人與多人故事。
- 一句話點子、四個建議點子、本機草稿與更換走向。
- 現成可播放範例，以及空舞台時回到匯入的恢復路徑。
- 標題、角色台詞與旁白可直接編輯。
- 下載前重新驗證，避免匯出自己無法再次匯入的內容。
- JSON 支援貼上、選檔、錯誤訊息、外部 AI 指引複製與預先帶入 cast id。

### 演出

- 進場、退場、移動、跳躍、搖晃、對話、旁白、換景與燈光。
- 使用暫時 `TheatreProject`，不改動原作品的角色位置、場景或燈光。
- 開始、暫停、繼續、從頭重播、結束重播、停止離開與全螢幕。
- 空白鍵播放或暫停，Esc 離開；切到背景自動暫停。
- 字幕為主要可理解路徑；可選 macOS 繁體中文系統朗讀。
- 沒有合適中文聲音時不改用非中文預設聲音。
- 減少動態偏好使用立即換位與離場，不播放跳躍或搖晃變形。
- 播放開始與結束時移動焦點，並以獨立 live region 宣布播放狀態。

## 4. 輸入安全邊界

故事格式為 `shadowplay-performance` version 1。

- 檔案上限 512 KB，以 UTF-8 byte 計算；選檔前另檢查 `File.size`。
- 1 到 8 個 cast id，3 到 60 段 cue，總長不超過 180 秒。
- 角色必須存在於目前作品；cast name 以作品中的真實名字取代。
- 場景只允許 `traditional`、`moonlight`、`storybook`。
- 動作只允許 `jump`、`wiggle`；位置、燈光、文字長度與時間均有邊界。
- 缺少進場時插入安全進場；後來的明確進場會移到首次需要角色出現的位置，避免重複進場。
- 不接受 HTML、JavaScript、URL、SSML、檔案路徑或動態表達式。
- 台詞以 React text node 呈現；程式碼樣式文字仍只是 inert text。
- Phase 3 原始碼沒有 `eval`、`new Function` 或 `dangerouslySetInnerHTML`。

人工閱讀仍不可省略。語法安全不代表故事內容一定適合兒童。

## 5. 驗證結果

最終命令輸出見 [phase-3-verification.txt](evidence/phase-3-verification.txt)。

| 命令或檢查 | 結果 |
|---|---|
| `npm run build` | Pass；TypeScript 7 noEmit 與 Vite production build。 |
| `npm test` | Pass；6 files、31 tests。 |
| `npm run test:e2e` | Pass；14 Chromium tests，含 9 項既有 Phase 2 回歸。 |
| Production Phase 3 E2E | Pass；外部網路阻斷下匯入、播完、重播、離開，保存作品不變。 |
| Mobile Phase 3 E2E | Pass；390×844 無水平溢出，可見按鈕高度均至少 44 px。 |
| 六步 production rehearsal | Pass；0 console errors、0 external requests。 |
| `git diff --check` | Pass。 |
| Phase 2 tag | 未移動，仍指向 `cc4b8b0`。 |

Rehearsal 明細見 [phase-3-rehearsal-results.json](evidence/phase-3-rehearsal-results.json)。此次 rehearsal 使用 Phase 3 的 ignored adapted script，將輸出寫入 Phase 3 artifacts，沒有改寫 Phase 2 rehearsal 或其證據。

實際檢查了桌面準備、播放待機、手機準備、手機匯入視窗與離線播完截圖。合成圖片與 headless Chrome 能證明程式流程，不能證明真實兒童操作、聲音品質或場地投影效果。

## 6. 已知限制與未驗證項目

- 沒有內建即時 AI 生成，也沒有真實 AI provider 回應測試。
- 外部 AI 可能收費、需要網路或有限制；應使用志工既有服務，且不得上傳孩子作品或個人資料。
- 系統聲音清單可能延遲；部分聲音可能需網路。本次確認 Chrome 能列出繁體中文聲音並操作聲音選擇，但沒有實測喇叭音量、口音自然度與場地可聽度。
- 尚未由真實 6 到 12 歲兒童完成 usability study。
- 尚未在正式工作坊 MacBook、投影機、場地燈光下驗證字幕與色彩。
- 尚未完成三十分鐘以上連續演出、風扇、電池與記憶體實測。
- 故事 JSON 不會自動併入 Phase 2 整份作品備份。
- 單片剛體角色沒有肢體或控制桿關節；跳躍與搖晃不是骨骼動畫。
- server 停止後重新整理仍不保證可離線載入。

## 7. Phase 2 回退方式

不要移動或覆寫 `phase-2-workshop-rc1`。

1. 停止 Phase 3 的 production server。
2. 在專案目錄執行：

```bash
git worktree add ../shadowplay-phase-2 phase-2-workshop-rc1
cd ../shadowplay-phase-2
npm ci
npm run build
npm run preview
```

3. 使用原本的 Chrome profile 開啟 `http://127.0.0.1:4173`。維持相同 origin 可沿用同一 profile 的 IndexedDB 作品。
4. 若改用不同 port 或 Chrome profile，作品可能不會出現；此時從 USB 的整份作品 JSON 還原。
5. 完成 Phase 2 使用後，回主工作目錄並移除暫時 worktree：

```bash
git worktree remove ../shadowplay-phase-2
```

Phase 3 沒有改變 Phase 2 project backup schema。故事 JSON 需另外保留。

## 8. Antislop Delivery Gate

整體：**PASS**。Mode 為 `during`，沿用會話明確指定；最終 refinement 前重新宣告 Design Read 與 dials。沒有産生新的視覺素材。

### Block 1：Hard Gate

- R-02 PASS：`src`、README 與操作手冊搜尋無 em dash。
- R-03 PASS：390×844 E2E 確認準備、匯入與播放無水平溢出，可見按鈕均至少 44 px。
- R-17 PASS：沒有市場統計；31 tests、14 E2E、6 rehearsal steps 均有上述證據連結。
- R-18 PASS：沒有 testimonial、虛構使用者或 AI avatar。
- R-23 PASS：沒有生成 logo、頭像、統計或導覽；沿用現有作品與戲台元件。
- R-24 PASS：三個體驗入口均存在；傳統、奇想與魔法劇場回歸通過。
- R-25 PASS：正文 15.06:1、muted 8.74:1、brass 8.60:1、placeholder 6.76:1、字幕 11.75:1，主要按鈕近似 5.62:1。
- R-26 PASS：Phase 3 的建議、草稿、更換、複製、匯入、下載、選角、編輯、朗讀、聲音、全螢幕、播放控制與離開皆有實際行為與 E2E。
- R-27 PASS：具備空舞台、資產載入、匯入錯誤、無中文聲音與離線草稿狀態。
- R-28 PASS：沒有 FAQ，無generic FAQ 風險。
- R-32 PASS：Tab、Enter、Space、Esc、焦點循環、播放焦點與 live region 已測試。
- R-33 PASS：功能全部寫在 React、TypeScript 與 CSS source，沒有外部 patch script。
- R-34 PASS：沒有 theme toggle；單一深色戲台為品牌與投影用途。
- R-35 PASS：production build、14 E2E 與六步 rehearsal 已執行；Phase 3 控制項與空狀態完成 click-through。
- R-36 PASS：沒有安全、合規、效能或客戶保證；文件明確列出未驗證項目。
- R-37 PASS：方向來自既有 walnut、parchment、lacquer-red、brass 與中央戲台 brief，不是無方向預設。
- R-38 PASS：沒有虛構 testimonial、feature、statistic、team 或 ghost link。

### Block 2：Purpose-Gate

- R-01 PASS：沒有新增裝飾性 AI gradient 或 glow；既有舞台光線服務皮影可讀性。
- R-04 PASS：沒有 generic sparkle、robot、orb 或 library icon；使用既有「影」印章與文字按鈕。
- R-06 PASS：Songti TC、Noto Serif TC 與既有字體服務傳統戲台語氣，沒有裝飾性大 monospace。
- R-07 PASS：沒有新增 grid、blueprint 或 dot-pattern 背景。
- R-08 PASS：沒有裝飾性箭頭 CTA。
- R-09 PASS：沒有無功能的 capsule badge；狀態標籤為既有矩形 save-status。
- R-10 PASS：開始與結束遮罩為單一高不透明度舞台疊層，不是大面積 glassmorphism。
- R-12 PASS：陰影只用於將開始或結束訊息從舞台拉起，沒有套用到所有卡片。
- R-13 PASS：沒有同時對卡片、按鈕、badge、icon、背景與 border 發光。
- R-14 PASS：角色選項統一是因為它們是同層選擇清單；視覺層級由側欄、舞台與劇本區塊建立。
- R-19 PASS：動態只服務故事播放，並支援減少動態；沒有 template fade、float、bounce 組合。
- R-22 PASS：沒有 Undraw、Storyset、3D blob 或 generic illustration；角色來自實際專案資產。

### Block 3：Liveliness

- Dials PASS：ENERGY 2 / RHYTHM 3 / MOTION 2 已明確宣告。
- Consistency PASS：準備、舞台、劇本三種節奏不同；播放動態與 MOTION 2 一致。
- Focal point PASS：每個準備與播放畫面都以中央戲台為焦點。
- Whitespace PASS：側欄、舞台、字幕與控制區以結構性間距分開。
- Accent PASS：brass 作為主要強調色，lacquer-red 保留給既有品牌與主要行動。
- Identity motif PASS：重複使用戲台框、印章、劇本編號與羊皮紙字幕。
- Design Read PASS：最終 refinement 前已宣告「孩子的作品是主角」、既有色彩與三項 dials。

### Block 4：Craftsmanship & Quality Locks

- C-1 PASS：側欄集中志工操作、舞台維持焦點、劇本採用編號清單、字幕用羊皮紙提高可讀性，均有明確理由。
- C-2 PASS：沒有無標籤或無行為的互動元件；空狀態與錯誤路徑可恢復。
- C-3 PASS：沒有為填模板而存在的區塊；內容只服務選角、點子、閱讀與播放。
- C-4 PASS：桌面、手機、空狀態、錯誤、無聲音、背景暫停、鍵盤與減少動態均有覆蓋。
- C-5 PASS：沒有虛構證據；所有測試數字可追溯到 verification 與 rehearsal 檔案。
- R-05 PASS：不是 generic Hero、三步驟卡片或 pricing template；流程由戲台與劇本內容決定。
- R-11 PASS：按鈕、輸入、面板與遮罩保留不同 radius，沒有全部 pill 化。
- R-15 PASS：CTA 使用「編一個故事草稿」、「檢查故事並開始演出」、「停止並離開」等具體動作。
- R-16 PASS：沒有 AI Powered、Seamless、Revolutionary 或 Cutting Edge 等 buzzword。
- R-20 PASS：畫面以孩子命名與實際 artwork 為核心，替換產品名不會失去主要識別。
- R-21 PASS：深色不是 AI 預設，而是既有胡桃木戲台、投影與低環境光用途。
- R-29 PASS：walnut、parchment、lacquer-red 三個核心色，brass 作為單一強調色。
- R-30 PASS：沒有 clone Linear、Vercel、Stripe、Notion 或其他popular product template。
- R-31 PASS：色彩、字體、版面、間距、卡片、遮罩與動態理由已列於本報告。
