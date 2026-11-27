# ShadowPlay Phase 2 穩定化報告

- **報告日期：** 2026-11-27
- **工作坊：** 2026-11-28 下午
- **範圍：** Workshop Readiness & Stabilization；未進入 Phase 3
- **主要使用者：** 一位 6–12 歲兒童與大學生志工
- **優先用途：** 實體螢幕、戲台框架或燈光不可用時的本機替代方案
- **版本：** 0.2.0 release candidate
- **Release checkpoint：** annotated tag `phase-2-workshop-rc1` 指向本文件所屬的提交；可用 `git rev-parse phase-2-workshop-rc1` 取得實際 hash

## 1. 執行摘要

Phase 2 已建立可回復的 Git baseline，完成三組程式穩定化提交，並補上實作匯入工具、資產隔離、動畫生命週期、立即儲存復原、可攜帶備份、測試與操作文件。

Production 應用現在在 **外部網際網路中斷、本機 server 持續運行** 的條件下完成自動化演練。完整回歸為 20 個單元測試與 9 個 Chromium E2E 測試全數通過；另一次 production rehearsal 的六個流程全數通過，沒有 console error 或外部請求。

本版本 **不是無條件的 workshop readiness 證明**。仍缺少真實透明塑膠作品、兒童／志工現場操作、實際 MacBook 長時間效能、投影機與場地燈光測試。合成圖片能快速完成自動化流程，不代表真人能在 1–2 分鐘內可靠處理每件作品。

### 用途判定

| 用途 | 判定 | 條件 |
|---|---|---|
| A：實體皮影活動後的附加創作經驗 | **Amber / 條件就緒** | 已完成準備與本機測試；首次使用仍應由志工陪同，重要作品先備份。 |
| B：緊急替代實體戲台 | **Amber / 有條件替代** | 必須預先建置並保持本機 server、測試實際投影與燈光、準備重要作品備份及實體備案；不可在未演練時直接依賴。 |

## 2. Git 與 release checkpoint

| Commit | 內容 |
|---|---|
| `71d4bc2` | 保留 audited MVP 的可回復 baseline。 |
| `4e86f53` | 移除脆弱的 serverless cache 路徑、修正 selected-puppet 動畫與生命週期、修復 E2E harness。 |
| `e9c2926` | 立即 stage-state 復原、IndexedDB retry、processed PNG 下載、可攜帶整份備份與還原。 |
| `f4d59be` | 匯入修正工具、圖片 header 與像素預算檢查、壞圖隔離、旋轉邊界、多指標拖曳保護。 |
| 本文件所屬提交 | README、操作手冊、穩定化報告、rehearsal 證據與 release gate；由 `phase-2-workshop-rc1` 標記。 |

未 push、未部署、未建立 PR。

## 3. 工程決策

### 保留現有架構與設計

- 保留 React、TypeScript、Vite、原生 Canvas 2D 與 IndexedDB，不進行架構重寫。
- 保留胡桃木、羊皮紙、硃紅與黃銅的戲台視覺語言，以及既有拖曳／選取互動。
- 新工具只加入在匯入與備份的必要流程，沒有引入 AI、雲端服務或帳號。

### 本機離線策略

- 移除自訂 production service worker 與 install-time cache bundle。
- Production 啟動只解除舊版 `/sw.js` registration，並刪除 `shadowplay-` 前綴快取。
- IndexedDB、其他網站快取與非 ShadowPlay worker 不受影響。
- 官方操作模型改為：外部網路不可用，但本機 production server 必須持續運行。
- 不再宣稱停止 server 後可離線重新載入。

### 持久化與備份

- IndexedDB 繼續保存完整原圖與 processed Blob。
- localStorage 同步輕量舞台 metadata，讓立即重新整理可恢復最近的場景、燈光、選取、名字、位置、圖層與可見性。
- 新加入作品的圖片內容必須等 IndexedDB transaction 完成，才會進入輕量 mirror。
- `pagehide` 與 visibility hidden 會再次嘗試寫入最新作品。
- 新增 `shadowplay-project` version 1 JSON 備份，包含完整圖片與舞台設定；還原需確認且可在當前 session 復原。

### 動畫與資產

- 動畫 request 帶有 `puppetId` 與 nonce，只讓指定角色跳躍或搖晃。
- 完成後依 nonce 清除 request，避免 presentation remount 重播。
- 每個角色圖片獨立載入；一張壞圖不會阻止其他角色出版 asset map。
- 拖曳以 pointer ID 隔離，第二個指標不會接管目前拖曳。

### 圖片處理

- 保留連通邊界 flood fill，不假裝能自動解決所有真實材料。
- 新增裁切、框選移除、9×9 背景取色與近似傳統舞台預覽。
- 解碼前檢查 MIME、PNG／JPEG／WebP signature、尺寸與 40 MP 預算。
- `createImageBitmap` 以最長邊 1600 px 建立處理圖；原始 Blob 完整保留。
- 手動修補與裁切可復原；重新去背會明確清除手動修補。

## 4. 原始 audit finding 對應

| Finding | Phase 2 狀態 | 說明 |
|---|---|---|
| P0-01 cold cached reload blank | **以架構移除風險** | 不再依賴 serverless cache；改為本機 server + 外部網路阻斷驗證。 |
| P1-02 transparent-plastic cleanup | **部分改善，未關閉** | 新增手動補救工具，但真實透明塑膠、反光、控制桿仍需材料測試。 |
| P1-03 cast-wide jump/wiggle | **已修正** | Renderer 依 puppet ID 過濾；E2E 檢查其他角色區域不動。 |
| P1-04 quick refresh loses edits | **顯著改善** | 輕量 metadata mirror、立即寫入與 pagehide flush；新 artwork 的 IDB 完成前仍有邊界。 |
| P1-05 no tracked baseline | **已修正** | `71d4bc2` 與後續穩定化 commits。 |
| P2-06 preservation copy overstated | **已修正** | 改用「放上舞台後保留於本機」，加入儲存完成與備份提示。 |
| P2-07 no crop/rod removal | **已修正** | 裁切與框選移除可復原；不包含肢體或控制桿關節模擬。 |
| P2-08 unbounded validation/decode | **部分改善** | Header、25 MB、40 MP、1600 px output；browser decoder 的峰值記憶體未實測。 |
| P2-09 transient IDB open poison | **已修正** | open Promise 失敗後重設，後續操作可重試；有 unit test。 |
| P2-10 simplified geometry | **部分修正** | 移動 clamp 使用旋轉後邊界；hit test 仍為旋轉矩形，尚未檢查透明像素。 |
| P2-11 one asset blocks map | **已修正** | 每張圖獨立 catch，壞角色列出訊息，其他角色與舞台繼續。 |
| P2-12 unsafe SW lifecycle | **已修正** | 不再產生 SW；只清理明確 legacy 路徑與前綴。 |
| P2-13 no portable backup | **已修正** | 完整 JSON export/import、validation、確認與 undo。 |
| P2-14 no rod/limb articulation | **延後且 out of scope** | Phase 2 不加入骨骼或關節。 |
| P2-15 tests/docs not release gate | **大幅改善** | 20 unit、9 E2E、production rehearsal、README 與操作手冊；真人材料演練仍待辦。 |
| P3-16 multi-touch drag state | **已修正** | pointer ID gate 與 active drag guard。 |
| P3-17 action replay on remount | **已修正** | nonce completion callback；E2E remount regression。 |
| P3-18 ranges/undo granularity | **部分修正** | 大小 slider 對齊實際 fit/clamp；舞台 undo granularity 未重設計。 |
| P3-19 target hardware budgets | **延後** | 未在 workshop laptop、投影機或長時間演出中 profiling。 |

## 5. 匯入流程改善

### 現在可用的操作

1. 自動、淺色底、深色底連通邊界去背。
2. 點背景取色，以 9×9 不透明像素平均作取樣。
3. 框選移除不要的長方形區域，例如控制桿或大片背景。
4. 手動裁切並復原。
5. 擦除、補回、六個 full-canvas brush snapshot。
6. 原圖／修整結果切換。
7. 傳統舞台近似投影預覽。
8. 下載原圖與去背 PNG。
9. 放上舞台後保存完整原始 Blob。

### 實測範圍

- E2E 驗證 720×540 合成圖裁為 576×432，復原後尺寸與 pixels 完全還原。
- Rehearsal 驗證 900×700 合成圖裁為 720×560，復原後還原。
- 驗證框選移除會改變 pixels，復原後完全還原。
- 驗證 background sample 與 projection preview 可操作。
- 驗證 fake PNG signature 被拒絕，JPEG／WebP header parser 可讀取尺寸。

這些結果證明工具與 state lifecycle 正常，不證明所有真實塑膠作品都能自動去背。

## 6. 本機／離線驗證

- Production build 不再輸出 `sw.js`。
- E2E 在 production preview 阻斷外部網路，場景切換、匯入與演出仍通過。
- Legacy cleanup 測試確認只刪除 ShadowPlay worker/cache，保留無關 cache 與 IndexedDB。
- Rehearsal 的路由攔截記錄 `externalRequests: []`。
- Server 停止後的重新載入不屬保證範圍；操作手冊要求 server 保持運行。

## 7. 命令與結果

最終於 release candidate 執行的命令與結果記錄在 [phase-2-verification.txt](evidence/phase-2-verification.txt)。

| 命令 | 結果 |
|---|---|
| `npm run build` | Pass；TypeScript 7 noEmit + Vite production build。 |
| `npm test` | Pass；4 files、20 tests。 |
| `npm run test:e2e` | Pass；9 Chromium tests。 |
| `npx playwright test tests/theatre.spec.ts -g "desktop performance" --repeat-each=3` | Pass；3 consecutive immediate-refresh runs。 |
| `npm run rehearse` | Pass；6 production steps，0 console errors、0 external requests。 |
| `npm ls --depth=0` | Pass。 |

Rehearsal 明細見 [phase-2-rehearsal-results.json](evidence/phase-2-rehearsal-results.json)。自動化「放上舞台」在該輪約 95 ms，但此數字不包含真人拍照、選圖、判斷與修補，不能作為 1–2 分鐘目標的證據。

## 8. 證據

- [Production rehearsal 結果](evidence/phase-2-rehearsal-results.json)
- [Rehearsal 舞台畫面](evidence/phase-2-rehearsal-stage.png)
- [Rehearsal 匯入與預覽](evidence/phase-2-rehearsal-import.png)
- [最終驗證輸出](evidence/phase-2-verification.txt)
- [原始 implementation audit](shadowplay-implementation-audit.md)
- [操作手冊](../workshop-operator-guide.md)

## 9. 延後事項與限制

- 真實透明塑膠、反光、陰影、背景透色與控制桿的材料測試。
- 兒童與志工的真人 usability study 與 1–2 分鐘 import timing。
- 實體 MacBook、投影機、外部螢幕、場地燈光與長時間演出。
- Target hardware 上每次拖曳立即寫入 IndexedDB 的效能與功耗。
- 新 artwork 在 IndexedDB 完成前的立即 refresh 弱保證。
- 透明像素 hit testing、舞台 undo granularity、低階筆電預算。
- Server 停止後的離線重新載入；目前不承諾。
- 關節、控制桿、肢體 rigging、完整 PWA、AI 與 Phase 3 功能均不在本階段。

## 10. 工作坊前必做

1. 以真實作品完成至少一次完整匯入、修補、備份與投影演練。
2. 在正式 MacBook 上連續演出 30 分鐘，觀察拖曳、記憶體、風扇與電池。
3. 確認 Chrome profile、固定網址與 server 啟動方式。
4. 把關鍵作品預先處理並備份 JSON 到 USB。
5. 準備實體備案，並演練實體裝置失效時的切換。
6. 開場前再次執行 `npm run build`、`npm test`、`npm run test:e2e`。
7. 若任何一項失敗，不要把 ShadowPlay 當作唯一緊急替代方案。

## 11. Phase 3 前的下一步

- 根據真人與材料測試決定去背演算法、控制桿處理或預製素材流程。
- 建立 target hardware performance budget，再決定拖曳寫入節流策略。
- 只有在材料與使用情境證據支援時，才考慮進階匯入或肢體控制。
- 不在未完成上述驗證前宣稱無條件 workshop readiness。
