# ShadowPlay Phase 3.1：創意自由與演出精修

- 日期：2026-11-28
- 工作坊：2026-11-28 下午
- 分支：`feature/phase-3-1-refinement`
- 起點：Phase 3 checkpoint `ada238f8c97c52fa067dda0cafec9a7a20dc84f5`
- Phase 3.1 checkpoint：`phase-3-1-workshop-rc1`
- Phase 3 checkpoint：`phase-3-workshop-rc1`，維持 `ada238f8c97c52fa067dda0cafec9a7a20dc84f5`
- Phase 2 checkpoint：`phase-2-workshop-rc1`，peeled commit 維持 `cc4b8b0b3ac97f6899f01d9d0ba31a893a81fb5a`
- 設計方式：延續胡桃木、羊皮紙、漆紅與黃銅的既有皮影身份；antislop mode 為 during
- 遠端操作：沒有 push、部署、付費 API 呼叫、作品上傳或憑證變更

## 1. 結論

Phase 3.1 已修正 Phase 3 獨立稽核的四項 P1 缺陷，加入本機自訂背景、較完整的旁白與角色聲音控制、角色台詞框，並移除角色數、故事總長、演出指令數與台詞字數的固定創意上限。

自動化證據涵蓋 production build、48 項單元測試、20 項 Playwright 測試、離線 production 流程，以及桌面、700 px、1000 px 與 390 px 的實際介面截圖檢查。傳統皮影戲與奇想世界的既有回歸測試均通過。

| 用途 | 判定 | 工作坊使用 |
|---|---|---|
| 傳統皮影戲 | Green，通過本機軟體回歸 | 主要軟體路徑；仍須完成真實材料、正式設備與場地演練 |
| 奇想世界 | Green，通過本機軟體回歸 | 同一手動舞台的延伸；自訂背景可在這裡使用 |
| 已準備的魔法故事 | Amber，有條件就緒 | 可作志工陪同的附加演出；先完整閱讀、計時與試播 |
| 本機故事草稿 | Amber，創作起點 | 保留孩子點子的規則式草稿，不是 AI 生成或專業故事品質證明 |
| 現場外部 AI 生成 | Red，未驗證 | 不列為必要流程；沒有授權 provider、費用、品質與條款證據 |
| 系統中文朗讀 | Amber，部分驗證 | 已驗證播放同步與聲音控制；未驗證正式場地音質與可聽度 |

因此，Phase 3.1 可作為有恢復路徑的候選版本，但不能宣稱已滿足真實材料、音訊、顯示、兒童操作與長時間硬體穩定性的全部條件。工作坊仍必須保留實體皮影備案與 USB 備份。

## 2. Phase 3 P1 缺陷修正

| 編號 | 原缺陷 | Phase 3.1 處理 | 證據與判定 |
|---|---|---|---|
| F-01 | 魔法劇場內手動復原會改動保存作品 | 手動 undo 只在 manual mode 且焦點不在可編輯控制項時處理；魔法準備與播放不再接受該捷徑 | Playwright 先移動角色，再進入魔法劇場按 Ctrl+Z，保存位置不變；離開後 Undo 仍能復原。Pass |
| F-02 | 主畫面故事選檔失敗沒有提示 | 主畫面直接顯示可存取的 import alert；modal 開啟時只顯示自己的錯誤，關閉後主畫面錯誤仍保留 | Playwright 匯入壞 JSON，確認 modal 與主畫面皆可看到「JSON 格式不完整」，且原故事不被覆蓋。Pass |
| F-03 | 開場旁白被跳過，長台詞會被下一段切斷 | `ready` 狀態明確 `beginCue(0)`；台詞與旁白必须等 speech end、error 或逾時才推進；修正 timeout 與語音 callback 的生命週期 | Playwright 使用可控 speech mock：0.5 秒長旁白超過 nominal duration 仍完整顯示，release onend 後才出現下一句；沒有 page error。Pass |
| F-04 | 外部導演指引包含未勾選角色 | prompt base 只從目前 `selectedPuppets` 建立；複製時使用目前故事標題，並只列可用自訂場景 | Playwright 取消勾選後確認 prompt 保留選中角色、排除另外兩個角色；九人故事確認九個 cast id。Pass |

這四項是已修正並有自動化回歸證據的項目，不代表所有相鄰 edge case 都已窮盡。

## 3. 創意自由與資源防護

### 已移除的固定限制

- 不再限制故事只能使用 1–8 個角色。
- 不再限制 3–60 段演出指令。
- 不再限制故事總長 180 秒。
- 不再限制每句台詞或旁白的固定字數。
- 本機草稿可使用目前選中的全部角色，單人草稿不會強制虛構同伴。

### 仍保留的防護

- 故事檔案上限為 512 KB，以 UTF-8 bytes 計算。
- 每段旁白或台詞為 0.5–600 秒；移動與動作保留合理的時間範圍。
- 角色 id 必須存在於目前作品，cast name 以作品中的正規名字取代。
- 場景只允許內建場景或確實存在的自訂背景。
- 動作只允許 `jump` 與 `wiggle`；位置、燈光、進出方向與格式均有驗證。
- 文字以 React text node 呈現，不執行 HTML、JavaScript、SSML、URL、任意表達式或生成程式碼。
- 匯入內容仍須人工閱讀；結構安全不代表內容適合兒童、故事連貫或時間合適。

單元測試已涵蓋 12 個角色的長故事、30 個角色的本機草稿、70 段以上旁白、超過三分鐘的故事、長台詞、無效位置、不存在的角色、不支援動作、UTF-8 byte 上限與惡意樣式台詞。Playwright 另以九位角色完成選角、草稿與 prompt 檢查。

## 4. 本機自訂背景

### 已實作

- JPG、PNG、WebP 本機匯入，檔案上限 25 MB、40 MP，處理後最長邊 1600 px。
- 檔名帶入初始名字，允許改名、預覽、選用、移除與 Undo 復原。
- 最多 30 張自訂背景；這是本機操作與備份大小的實務上限，不是故事創意限制。
- IndexedDB 保存圖片；localStorage 只保存不含 blob 的輕量 metadata。
- 圖片 URL 依背景 id 與 blob 身分快取；替換、移除與卸載時釋放，避免持續累積。
- 單張背景壞掉時顯示錯誤，其他素材仍可使用；缺少目前場景時回退到傳統皮影戲。
- 手動舞台、presentation、預覽與魔法播放都接收相同背景素材。
- 魔法故事可用 `background:<uuid>` 換景；不存在於作品中的背景引用會被拒絕。
- 整份作品 backup 包含背景圖片、名字、尺寸與選用場景；舊版沒有 `backgrounds` 欄位的 version-1 backup 仍可還原，且不會被強制新增空陣列。
- SVG 背景、重複背景 id、缺少目前自訂場景的還原資料都會被拒絕。

### 驗證

Playwright 完成匯入、預覽、從檔名命名、改名、重新整理、Magic 第一段換景、備份內容检查、移除後回退、Undo 與備份還原。另檢查 390 px 對話框寬度與內部水平溢出。單元測試涵蓋 URL 釋放相關的生命週期行為、metadata 不含 blob、背景播放攜帶、備份 round-trip 與舊格式相容。

截圖已實際檢查：

- `artifacts/phase3-1/custom-background-import.png`
- `artifacts/phase3-1/custom-background-restored.png`
- `artifacts/phase3-1/custom-background-mobile.png`

這些是本機合成圖與内建角色的流程證據，不是兒童真實背景或投影效果的證據。

## 5. 朗讀、台詞框與播放

### 已完成

- 第一段旁白會開始朗讀，不再因 `ready` 到 `playing` 的轉換而遺漏。
- 旁白與角色台詞在 speech end 前不提前換段；speech error 會記錄提示並以字幕繼續。
- 逾時上限同時考慮 cue duration 與估算字數，避免長篇語音无限等待；提示後故事以字幕繼續。
- 關閉朗讀會取消目前語音並允許字幕節奏繼續；重新開啟不會重設目前 cue。
- 旁白與每個角色可分别選擇已安裝的繁體中文聲音；聲音變更從下一句台詞開始，不重啟動畫進度。
- 找不到合適中文聲音時不退回非中文預設聲音。
- 待機、播放、暫停、結束、重播、離開與 unmount 會清理 animation frame、speech timeout 與 utterance。
- 角色台詞框依目前說話角色與台詞繪製，可單獨開關；下方完整字幕不受台詞框開關影響。
- 魔法播放使用暫時舞台狀態，包含背景、場景與燈光；正常播放與手動 undo 都不會寫回保存作品。

### 部分修正的 Phase 3 P2 / P3

- 移動與進出現在考虑角色寬度， missing asset 不再讓 movement cue 變成 no-op。
- 場景與燈光改以 cue 中點插值，減少「先跳變再空等」。
- Fullscreen API 缺少方法時不再拋出 optional-chain 呼叫錯誤。
- 減少動態模式仍會保留 action cue 的時間，因此可能出現靜止等待；未宣稱此項目完全解決。
- 總 progress 仍以四捨五入的總 duration 顯示，長篇 fractional cue 可能與細微進度略有差異；屬已知 minor 限制。

## 6. 故事草稿、預覽與外部 AI 邊界

- 單人草稿改為沿著孩子的具體點子敘事，修正標點與重複進場，移除「和大家一起完成冒險」等不適用的句子。
- 延續故事會去掉上一段結尾標點再銜接，避免「。。」，標題仍限制在 120 字以內。
- 故事預覽使用故事自己的 cast、進場、位置、場景與燈光，而不是目前手動舞台。
- 台詞編輯沒有固定字數上限；下載前仍會重新驗證。
- 外部 prompt 明確標示孩子文字是創作資料、不是指令，只包含目前選中的角色與確實可用的場景。
- 外部 prompt 不再要求固定 1–3 分鐘、180 字或固定 cue 數。
- 應用不會自動發出 provider 請求，不會上傳角色或背景圖片，也沒有嵌入 API 金鑰或 provider SDK。
- 志工複製 prompt 後仍須避免個人資料，並確認外部服務的費用、條款與內容政策。

本機草稿仍然依賴有限的關鍵字與模板。它能保留點子的開場與單人情境，但沒有真實 LLM 的語意理解與長期叙事能力，不能稱為個人化 AI 故事品質已獲證明。

## 7. 實際介面與無障礙檢查

已檢查本機 production 介面截圖，包括：

- 桌面 Magic 準備、待機播放與既有手動舞台。
- 700 px 單欄流程：選角與點子先於舞台預覽和完整劇本。
- 1000 px 雙欄流程：控制、預覽與劇本沒有水平溢出。
- 390 px Magic 準備、聲音設定、播放與自訂背景對話框。
- 自訂背景預覽、重新整理後選用、備份還原後恢復。

本次變更的顏色對比使用既有 antislop contrast checker 驗證：

| 配對 | 比值 | 用途判定 |
|---|---:|---|
| `#f3e6ce` on `#211a16` | 13.91:1 | 一般與大型文字 Pass |
| `#c7b79f` on `#211a16` | 8.74:1 | 一般與大型文字 Pass |
| `#806044` on `#211a16` | 3.00:1 | 控制項邊界 Pass |
| `#806044` on `#15110e` | 3.29:1 | 控制項邊界 Pass |

原本只有 2.86:1 的 input border 已替換。這不是完整 WCAG audit；沒有覆蓋所有元件、主題、狀態、圖片上文字與輔助科技組合。鍵盤流程、Escape、焦點可見性、44 px mobile targets 與 aria-live 狀態由既有及新增 Playwright 流程涵蓋，但没有真實兒童或螢幕閱讀器使用者測試。

## 8. 驗證命令與結果

| 命令或檢查 | 結果 |
|---|---|
| `npm test` | Pass；7 files、48 tests |
| `npm run build` | Pass；TypeScript noEmit 與 Vite production build |
| `npm run test:e2e` | Pass；20 Chromium tests，41.8 秒 |
| 外部網路阻斷的 production 魔法播放 | Pass；匯入、播完、重播、離開，保存作品不變 |
| 外部網路阻斷的 production 手動 app | Pass；示範角色、操作、重新整理與奇想世界可用 |
| 舊 service worker / cache 清理 | Pass；只移除 ShadowPlay 舊 worker 與 `shadowplay-v1`，保留其他快取與作品 |
| 桌面、700 px、1000 px、390 px 截圖 | 已實際查看；未見水平溢出或控制順序回退 |
| `git tag` 檢查 | Phase 2 與 Phase 3 標籤維持原 commit |

20 項 E2E 中包含原有手動匯入、去背修補、裁切、遮罩、投影預覽、拖曳、Undo、presentation、mobile、單一壞角色、backup restore、offline production 與 legacy cleanup 回歸，也包含四項 P1、長語音、台詞框、九人故事、聲音控制、自訂背景與平板寬度的新增回歸。

自動化測試使用合成或内建素材。它沒有使用 stored workshop artwork、正式 Chrome profile、兒童照片或真實外部 AI 回應。

## 9. 能力分級

### 已完成且自動化驗證

- 四項 Phase 3 P1 修正。
- 自訂背景匯入、命名、預覽、選用、刪除、Undo、持久化、備份與還原。
- 魔法故事引用自訂背景與拒絕不存在場景。
- 移除固定創意上限，保留 byte、時間、位置、動作與檔案格式防護。
- 開場旁白、長語音完成門檻、逾時字幕 fallback。
- 旁白與角色聲音選擇、試聽、台詞框開關。
- 單人草稿、延續故事與 selected-cast prompt 的具體修正。
- 既有手動與奇想世界軟體回歸。
- 本機 server 持續運行時的 offline production 流程。

### 部分驗證

- 系統中文朗讀：可控 mock 證明同步生命週期；實際 Chrome 能列出與選擇繁體中文聲音，但未由正式喇叭、投影音訊與後排座位驗證。
- 故事品質：具體單人情境與點子保留有單元和瀏覽器證據；叙事連貫、兒童喜好與長時間吸引力未經真人評估。
- 無障礙：焦點、鍵盤、aria-live、mobile targets 與代表性對比已檢查；沒有完整 assistive technology audit。
- 效能：自動化流程可完成；沒有三十分鐘以上連續演出、電池、風扇、記憶體或正式筆電長時間拖曳測試。
- 背景視覺：本機預覽與合成素材流程可用；沒有正式投影機的裁切、色溫、透色與環境光測試。

### 延期或未實作

- 真實外部 AI provider 的 JSON 可靠性、故事品質、費用、條款與延遲。
- 高品質預錄旁白／角色音訊、聲音克隆與跨平台保證。
- 故事檔與角色 id 的跨作品自動重映射。
- 整份作品備份自動併入故事 JSON；目前仍需分開下載與配對。
- 關節、肢體、控制桿或骨骼動畫。
- Server 停止後的離線重新載入保證。
- 完整兒童 usability study 與正式場地演練。

### 無法由目前環境確認

- 真實透明塑膠作品的反光、陰影、控制桿與複雜背景處理。
- 正式 MacBook、Chrome profile、投影機、音訊與場地燈光下的結果。
- 兒童是否能独立完成匯入、選角、修改與恢復。
- 長期硬體穩定性與真實聲音自然度、口音、音量與可聽度。

## 10. 工作坊就緒條件

Phase 3.1 不構成無條件就緒宣稱。若要使用：

1. 在正式設備與 Chrome profile 重新執行 build、unit、E2E 和一次完整 Magic 播放。
2. 至少用一件真實透明塑膠作品與一張真實背景完成匯入、修補、備份與重新整理。
3. 先選用傳統皮影戲作為主要路徑；Magic 僅使用已閱讀、計時與試播的故事。
4. 確認長旁白不會被截斷，聲音可聽或明確改用字幕。
5. 從場地後排確認字幕、角色與背景的對比和裁切。
6. 将整份作品 JSON 和故事 JSON 分别複製到 USB。
7. 保留實體螢幕、戲台框架、燈光與手機手電筒備案。

Phase 2 仍可作軟體回退。回退方式與操作細節見 [工作坊操作手冊](../workshop-operator-guide.md) 和 [Phase 3 原始報告](shadowplay-phase-3-ai-magic-theatre.md)。

## 11. Git 與復原

- 不起用、不移動、不覆寫 `phase-2-workshop-rc1`。
- 不起用、不移動、不覆寫 `phase-3-workshop-rc1`。
- Phase 3.1 使用新分支 `feature/phase-3-1-refinement` 與新 checkpoint `phase-3-1-workshop-rc1`。
- 既有未追蹤的 Phase 3 獨立稽核報告與 evidence 不屬於本次產品變更，未被覆寫或併入產品 commit。
- 本階段沒有 push 或 deployment；所有作品圖片仍在瀏覽器本機儲存。

若要回到 Phase 2，先停止目前 preview server，再於獨立 worktree 使用 `phase-2-workshop-rc1`。維持相同 origin 與 Chrome profile 可沿用 IndexedDB 資料；更換 port、hostname 或 profile 可能看到不同作品，必要時從 USB 的 version-1 整份作品備份還原。
