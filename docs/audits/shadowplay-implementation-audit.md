# ShadowPlay implementation audit

- **Audit date:** 2026-11-27
- **Workshop:** afternoon of 2026-11-28
- **Scope:** independent post-implementation review of the current working tree, production build, tests, assets, browser behavior, persistence, and offline operation
- **Mode:** audit only; no application remediation, dependency changes, test changes, commits, pushes, or deployments
- **Primary users:** one child aged 6–12, assisted by university student volunteers
- **Priority use case:** emergency digital replacement for a physical shadow-puppet screen, frame, or lighting setup

## 1. Executive summary

ShadowPlay is a substantial working application, not a mockup. It has a coherent traditional-theatre interface, real image import and cleanup, manual correction, independent puppet transforms, layering, three locally rendered environments, lighting controls, fullscreen presentation, IndexedDB persistence, and a production service worker. The child-facing core—selecting and directly dragging a puppet—worked with both mouse and synthesized single-finger touch.

The application is **not yet a reliable unattended offline fallback**. A fresh production context can install the service worker, display the app successfully, then reload to a blank page when taken offline. One intervening online reload makes the same offline reload pass. This is a core-promise defect, and the existing offline E2E test masks it by performing that extra online reload.

The likely handmade-artwork path also needs supervision. A transparent PNG imported cleanly, and the exact original file bytes were preserved. However, a synthetic photograph approximating colored artwork on transparent plastic retained a large uneven background and the control rod after automatic removal. The brush can correct this, but the result is not a quick, dependable “photograph and perform” workflow.

### Readiness verdicts

| Use case | Verdict | Basis |
|---|---|---|
| Emergency traditional fallback | **Red as packaged; amber only with mandatory preparation** | Cold offline reload can be blank; transparent-plastic cleanup is unreliable without manual work; no articulated limb/rod simulation; launch/runbook is absent |
| Supervised creative digital experience | **Amber / conditionally ready** | Core interaction, scenes, lighting, correction, persistence, and presentation work; prepare the child's artwork in advance, wait for save completion, and avoid promising selected-only jump/wiggle behavior |

No application code was changed during this audit. The only intentional repository additions are this report and supporting files under `docs/audits/evidence/`.

## 2. What is actually implemented

### Architecture

- React 19.3.1 and React DOM 19.3.1 with TypeScript 7.0.2.
- Vite 8.4.0 production build; Vitest 5.1.2 unit tests; Playwright 1.65.1 E2E tests.
- Native Canvas 2D rendering, not Konva.
- Fixed logical stage of 1200×750 with a screen rectangle of `{ x: 112, y: 92, width: 976, height: 548 }` in `src/lib/stageMath.ts:3-5`.
- Responsive CSS scales the canvas; pointer coordinates are correctly mapped through its live bounding rectangle in `src/components/TheatreStage.tsx:94-100`.
- React owns project state; `projectRef` provides synchronous updates during drag in `src/App.tsx:100-117`.
- Original and processed images are stored as blobs in one IndexedDB project record in `src/lib/storage.ts:30-47`.
- Background removal is a local corner-color estimate plus four-connected border flood fill in `src/lib/imageProcessing.ts:63-148`.
- Production-only service worker generation lives in `vite.config.ts:4-47`.

### Data and lifecycle

1. The app loads the current IndexedDB project or creates three bundled SVG example puppets.
2. Import decodes the selected file, retains the original blob, creates a downscaled working canvas, and applies automatic cleanup.
3. The volunteer can erase or restore with a brush, compare the original, rename, and add the puppet.
4. Stage changes update React state and are written to IndexedDB after a 450 ms debounce.
5. The stage renderer draws the environment, clipped puppets, shadows, foreground frame, and selection outline.
6. Presentation remounts the stage in a fixed fullscreen layout while retaining drag and performance controls.

### Differences from the earlier plan

The historical plan called for Konva, React 18, normalized coordinates, manual crop, magic-byte and megapixel validation, portable project export/import, a README, a verify script, and an offline audit. The implementation uses native Canvas and React 19, has no manual crop or portable project export, does not validate image signatures or dimensions before full decode, and has no README or verify script. These are deviations to assess, not automatically defects; the native Canvas implementation itself works.

### Repository state

At audit start, only `.gitignore` was tracked. All application source, configuration, tests, assets, and manifests were untracked. Git history contains only `f200a65 chore: initialize ShadowPlay repository`. There is therefore no recoverable implementation baseline, release tag, or meaningful code history for this build.

## 3. Verification performed

| Check | Result | Notes |
|---|---|---|
| `npm test` | **Pass** | 2 test files, 10 tests passed |
| `npm run build` | **Pass** | Includes `tsc --noEmit` and Vite production build |
| `npm ls --depth=0` | **Pass** | Expected direct dependencies installed |
| `npm audit --omit=dev` | **Pass** | 0 reported production vulnerabilities |
| `npm run test:e2e` | **Fail** | 3 passed, 2 failed; both failures are test-harness defects, not confirmed app regressions |
| Desktop browser audit | **Pass with findings** | Import, correction, drag, undo, keyboard, presentation, deletion, busy image, and reload exercised |
| Production warm-offline workflow | **Pass** | After one controlled online reload, offline scene change, import, and presentation worked with no external HTTP requests |
| Production cold-offline reload A/B | **Fail cold / pass warm** | Reproduced in fresh browser contexts |
| Storage failure and retry | **Pass for write failure** | Alert appears and retry succeeds when the simulated failure is removed |
| Transient IndexedDB open failure | **Partial** | Example fallback opens the stage but remains unsavable until reload |
| Character controls | **Pass** | Duplicate, layer reorder, hide/show, reset positions verified |
| Mobile layout and touch | **Pass with limits** | 390 px reflow has no horizontal overflow; synthesized single-touch drag works; physical device not tested |

Primary evidence:

- [Browser audit results](evidence/browser-audit-results.json)
- [Technical audit results](evidence/technical-audit-results.json)
- [Offline A/B results](evidence/offline-ab-results.json)
- [Character-control results](evidence/controls-audit-results.json)
- [E2E output](evidence/e2e-output.txt)

## 4. Feature inventory

Status key: **Verified** = exercised successfully; **Partial** = implemented with material limits or inadequate verification; **Broken** = reproduced behavior contradicts intended use; **Missing** = no implementation found.

| Capability | Status | Actual behavior and limits |
|---|---|---|
| First launch | Verified | Traditional scene and three bundled example puppets; examples are local SVG assets, not AI-generated interpretations |
| Image import | Verified with limits | File picker and drag/drop; 25 MB cap; JPG/PNG/WebP promised; all `image/*` accepted; full decode occurs before downscaling |
| Original artwork retention | Verified after stage addition | Persisted original blob SHA-256 exactly matched the selected fixture; deletion removes it with the puppet |
| Automatic background removal | Partial | Works on simple backgrounds and transparent PNGs; translucent color, uneven backgrounds, shadows, and rods can survive |
| Manual correction | Verified | Erase and restore brushes, adjustable size, original/result toggle, six full-canvas undo snapshots |
| Crop | Partial | Automatic alpha-bound crop with 8 px padding on save; no user-controlled crop or rod-specific mask tool |
| Character selection | Verified | List selection, direct canvas selection, presentation selector |
| Rename / hide / show | Verified | Rename commits on blur/Enter; visibility toggles persist |
| Duplicate / delete / restore examples | Verified | Duplicate creates an independent record; delete confirms and can be undone; examples can be restored |
| Independent movement | Verified | Mouse drag and synthesized single-touch drag move only the selected puppet; keyboard nudge works |
| Scale / rotate / flip | Implemented, partially verified | Controls and keyboard handlers exist; rotated and very wide puppets have geometry edge cases |
| Layering | Verified | Array reordering changes draw/hit order; forward/backward controls work |
| Jump / wiggle | **Broken target isolation** | Selected action request animates every visible puppet |
| Limb or control-rod articulation | Missing | Only rigid whole-puppet transforms and jump/wiggle; no joints, pivots, rods, or independent limb motion |
| Traditional theatre mode | Verified | Warm screen, curtain, frame, puppet shadows, color/silhouette, brightness, softness |
| Creative environments | Verified | Moonlight and storybook scenes render locally and can be presented |
| Lighting | Verified | Brightness, shadow softness, and silhouette controls update the renderer |
| Sound | Missing | No audio, narration, music, or sound controls; not treated as a blocker unless later required |
| Fullscreen presentation | Verified | Enters fullscreen in Chrome; retains selection, drag, jump/wiggle, silhouette, and brightness; Escape exits |
| Undo and reset | Verified with limits | 40 in-memory project snapshots; delete/drag recovery works; undo is not persisted and can contain no-op or per-tick entries |
| Local persistence | Partial | IndexedDB autosave works after the debounce; quick refresh can lose the latest change; no project export/import |
| Offline operation | Partial | Warm cached app works; cold cached reload can fail; local-server operation does not require external internet |
| Recovery from corrupt/missing assets | Partial | Alert and reload action exist; one failed asset can prevent publication of the complete asset map |
| Multi-touch performance | Missing / risky | One active drag is supported; drag state has no pointer ID and simultaneous touches are not isolated |
| Accessibility | Partial | Visible focus, keyboard stage controls, dialog semantics/focus trap/Escape; canvas artwork has no textual equivalent; no full screen-reader or contrast audit |

## 5. UX and visual assessment

### What works

- The walnut, parchment, red, and brass visual language reads as a specific shadow theatre rather than a generic dashboard.
- The stage is the visual focal point; editing controls are secondary.
- The presentation mode removes most editing chrome and keeps the controls needed during performance.
- The import dialog explains the photographic setup and explicitly warns that colors transmitted through transparent plastic cannot be automatically restored.
- Buttons have a 44 px minimum height in the relevant styles, and the 390 px layout has no horizontal overflow.
- Modal focus is moved into the dialog, trapped, restored on close, and Escape is handled in `src/components/Modal.tsx:16-48`.
- A visible 3 px focus treatment exists in `src/styles.css:27` and `src/styles.css:226`.

### Friction and risks

- At 1440×1000, the desktop document was approximately 1034 px tall, so a small amount of vertical scrolling was required. This is not a overflow failure, but the primary action can sit below the fold on shorter laptops.
- The mobile layout intentionally stacks the stage before the long control panel. It reflows cleanly, but volunteers must scroll substantially to reach lighting, layering, and reset controls.
- The import workflow assumes adult-level image cleanup. A child can participate in naming and stage movement, but transparent-background repair is not child-self-service.
- The save status is useful but easy to miss. The interface does not prevent refresh or closure during the 450 ms pending window.
- The selected-puppet caption and selected-only action semantics conflict with the current cast-wide animation.
- Canvas content is exposed as one `role="application"` region. Keyboard controls are documented, but a screen reader does not receive equivalent puppet positions, visibility, or artwork descriptions.
- No physical projector, screen, venue lighting, or low-end laptop was available, so projection legibility and sustained performance remain unverified.

### Visual evidence

- [First launch](evidence/01-first-launch.png)
- [Synthetic translucent-artwork cleanup](evidence/12-photo-auto-metrics.png)
- [Mobile reflow](evidence/e2e-artifacts/e2e-mobile.png)
- [Presentation](evidence/08-presentation.png)

## 6. Scenario results

### Scenario A — first launch and basic operation

**Result: pass with minor layout friction.**

The app opened directly into the traditional theatre with three examples. Help opened and closed with Escape. The selected puppet could be dragged independently, undone, and moved with arrow keys. Duplicate, layer reorder, hide/show, and reset positions worked. The desktop page required slight vertical scrolling; the 390 px page had no horizontal overflow.

### Scenario B — import the child's handmade puppet

**Result: partial; adult preparation required.**

A transparent PNG imported and survived reload. On a synthetic photograph approximating translucent artwork, automatic cleanup retained substantial background and the rod. Erase/restore and brush undo worked, and the original/result toggle was accurate. The original blob was preserved byte-for-byte after the puppet was added.

This scenario cannot yet be signed off for real transparent plastic because no actual workshop artwork was available. The synthetic result is evidence of risk, not proof that every real puppet will fail.

### Scenario C — emergency traditional performance

**Result: conditional, not reliable as packaged.**

After a controlled online reload, the production app successfully changed scene, imported a fixture, and entered presentation with the browser offline. No external HTTP requests were observed. Fullscreen and direct stage dragging worked.

However, a fresh context taken offline after service-worker installation reloaded to a blank page. The bundled examples are a useful fallback only after the cache has been properly warmed. The app also provides rigid puppet movement rather than traditional rod/limb articulation.

### Scenario D — creative digital experience

**Result: pass with caveats.**

Traditional, moonlight, and storybook scenes rendered locally. Color/silhouette, brightness, softness, layering, duplication, and presentation controls worked. The child-facing drag interaction is immediate and understandable. The main caveats are selected-only action semantics and the need to prepare imported artwork in advance.

### Scenario E — recovery from mistakes

**Result: mostly pass, with persistence and storage edge cases.**

Delete confirmation and undo restored a puppet. Reset positions preserved names and image data. A simulated write failure showed a clear alert, and retry succeeded after the failure was removed. A quick refresh during “正在儲存…” restored the previous scene and brightness. A transient database-open failure allowed the example fallback to open, but autosave remained broken until reload.

## 7. Findings and evidence

Priority definitions: **P0** = blocks the core workshop promise unless a mandatory workaround is enforced; **P1** = major degradation or likely workshop disruption; **P2** = material robustness, operability, or product-alignment gap; **P3** = polish or engineering risk with limited immediate impact.

### P0-01 — Cold cached reload can return a blank page

**Evidence**

- Fresh production context: app loads, service worker installs and controls the page, cache contains JS/CSS/examples, then browser is taken offline.
- Offline reload returns the cached HTML with status 200, but the body is empty and both JS and CSS fail with `net::ERR_FAILED`.
- Repeating the sequence with one online controlled reload before going offline succeeds.
- Cached assets carry `Vary: Origin`; actual offline module/stylesheet requests carry an `Origin` header. The evidence is consistent with an install-time cache-request mismatch, although the exact browser-internal cause was not fully isolated.
- The passing E2E offline test performs an online reload at `tests/theatre.spec.ts:372` before its offline reload at `tests/theatre.spec.ts:376-377`, masking the cold path.
- Service-worker install and cache lookup are in `vite.config.ts:23-40`.

**Workshop impact:** A volunteer who expects “no internet needed” can refresh or reopen the prepared app and see nothing, with no visible error or recovery control.

**Direction:** Make install-time cache entries compatible with the browser's actual module/stylesheet requests, add a fresh-context cold-offline regression test, and document the prewarm sequence until fixed.

**Evidence files:** [offline A/B JSON](evidence/offline-ab-results.json), [cold screenshot](evidence/offline-ab-cold.png), [warm screenshot](evidence/offline-ab-warm.png).

### P1-02 — Transparent-plastic cleanup can retain background and control rods

**Evidence**

- The synthetic 900×700 translucent-artwork photo retained 275,043 pixels with alpha >16 out of 630,000, including 21,220 dark pixels; the top-left corner remained opaque `[173,184,180,255]`.
- Dark-background mode improved only modestly to 249,212 opaque pixels and 14,310 dark pixels.
- The screenshot visibly retains a large translucent rectangle and the rod.
- The algorithm uses a corner median and color-distance flood fill in `src/lib/imageProcessing.ts:63-148`.
- The UI itself warns at `src/components/ImportDialog.tsx:265` that transmitted colors cannot be automatically restored.

**Workshop impact:** The child's artwork may appear as a photographed plastic sheet rather than a clean puppet. Removing residue and rods can take too long during an emergency.

**Direction:** Treat real-artwork import as a prepared asset, not a live emergency step. Evaluate a manual mask/background sampler, rod removal, better edge treatment, and a projection-specific preview using actual workshop pieces.

### P1-03 — Jump and wiggle animate the entire visible cast

**Evidence**

- With the first puppet selected, five mid-animation samples showed large pixel changes in all three puppet regions.
- The request includes `puppetId` in `src/components/TheatreStage.tsx:6-10`, but the renderer applies any jump/wiggle frame to every visible puppet in `src/lib/stageRenderer.ts:292-304`.
- The UI says “現在表演” beside the selected puppet and exposes the action as a selected-puppet control in `src/App.tsx:443-449`.

**Workshop impact:** A volunteer trying to make one character jump unexpectedly moves the whole cast, undermining controlled traditional performance and confusing the child.

**Direction:** Filter animation by the requested puppet ID or explicitly redesign and label the control as cast-wide. Add an isolation test.

### P1-04 — Quick refresh loses the latest scene, lighting, and potentially other edits

**Evidence**

- Autosave is debounced by 450 ms and the cleanup cancels the pending write in `src/App.tsx:87-94`.
- Audit changed to storybook and brightness 45, reloaded after 80 ms while status was “正在儲存…”, and restored traditional and brightness 76.
- The same mechanism applies to newly added puppets and stage edits.

**Workshop impact:** A routine refresh, accidental browser reload, or laptop interruption can discard recent preparation even though the UI suggests local persistence.

**Direction:** Flush pending state on pagehide/visibility loss or otherwise guarantee the latest snapshot is durable before shutdown; add a quick-refresh regression test. Until then, wait for “作品已存在這台電腦”.

### P1-05 — The release has no tracked implementation baseline

**Evidence**

- `git ls-files` returns only `.gitignore`.
- All application files are untracked and there is no release tag or implementation commit beyond repository initialization.

**Workshop impact:** There is no authoritative snapshot to restore, compare, or hand to another operator if the working copy is damaged or changed before the workshop.

**Direction:** Create a reviewed, tagged release snapshot and retain a copy of the production `dist` output. This audit did not commit or tag anything.

### P2-06 — Original-artwork preservation copy overstates the lifecycle

**Evidence**

- Exact original bytes are retained after stage addition, verified by SHA-256.
- Closing the import dialog discards the not-yet-added blob.
- Delete explicitly removes the original with the puppet in `src/App.tsx:460-466`.
- Undo history is in memory only.
- Clearing site data removes IndexedDB and caches.
- Import copy says “原圖永遠保留” in `src/components/ImportDialog.tsx:342`; help says reload will not lose work in `src/components/HelpDialog.tsx:32-35`.

**Workshop impact:** A volunteer may reasonably believe the app is a permanent archive and skip an external backup.

**Direction:** Preserve the useful original-photo download, but make copy precise about deletion/site-data lifetime and add portable project export or an explicit backup workflow.

### P2-07 — No manual crop or rod-removal tool

**Evidence**

- Save automatically crops to nontransparent bounds with 8 px padding in `src/lib/imageProcessing.ts:150-180`.
- Any surviving background or rod becomes part of those bounds.
- There is no crop, lasso, polygon mask, or background sampler in `src/components/ImportDialog.tsx`.

**Workshop impact:** Cleanup is limited to a circular brush; large rectangular residue or thin rods are slower to remove and easy to leave behind.

**Direction:** Add a simple crop and a more efficient mask/erase tool; pre-crop real workshop photos before import as the immediate workaround.

### P2-08 — Image validation and decode memory are not bounded safely

**Evidence**

- Validation checks only `file.type.startsWith('image/')`, nonempty size, and 25 MB in `src/lib/imageProcessing.ts:11-13`.
- The file input accepts `image/*` in `src/components/ImportDialog.tsx:253`, while copy promises JPG/PNG/WebP.
- `createImageBitmap(file)` fully decodes before the 1600 px downscale in `src/lib/imageProcessing.ts:36-50`.
- There is no magic-byte check or pre-decode megapixel cap.

**Workshop impact:** A mislabeled, unsupported, or highly compressed high-resolution phone image can decode poorly, freeze the browser, or exhaust memory on the workshop laptop.

**Direction:** Align accepted MIME types with copy, validate signatures, and enforce a safe decoded-pixel budget before allocation.

### P2-09 — A transient IndexedDB open failure poisons storage for the page lifetime

**Evidence**

- `databasePromise` is cached permanently, including rejection, in `src/lib/storage.ts:7-27`.
- Simulated first-open failure displayed “無法開啟本機作品儲存。”
- “使用示範角色開始” opened the stage, but autosave still failed; reload recovered because module state was recreated.
- Normal write-failure retry did work in `src/App.tsx:389-391`.

**Workshop impact:** A transient browser/storage problem can leave a seemingly usable session that cannot save, contrary to the recovery button's apparent promise.

**Direction:** Clear or recreate the database promise after rejection and make the example fallback's storage state explicit.

### P2-10 — Stage hit testing and clamping use simplified geometry

**Evidence**

- Hit testing uses a rotated rectangle, not visible alpha, in `src/lib/stageMath.ts:28-37`.
- It does not test the illuminated screen clip, so transparent parts of a puppet's rectangle can capture clicks outside the visible screen area.
- Clamping uses unrotated width and height in `src/lib/stageMath.ts:39-47`, so rotated or very wide puppets can be clipped.

**Workshop impact:** Volunteers may select invisible areas, accidentally move the wrong puppet, or be unable to position a rotated/wide character as expected.

**Direction:** Use alpha-aware or tighter bounds and rotation-aware clamping; test transparent margins, 90° rotation, and wide puppets.

### P2-11 — One asset-load failure can block the complete asset map

**Evidence**

- Assets load sequentially and are published only after all loads succeed in `src/hooks/usePuppetAssets.ts:19-47`.
- A failure sets an error but does not publish the successfully loaded subset.
- The app offers a full reload in `src/App.tsx:388`.

**Workshop impact:** A single damaged or unsupported processed blob can leave the stage without the updated cast even though most assets are usable.

**Direction:** Publish valid assets independently, isolate per-puppet errors, and provide a per-character recovery path.

### P2-12 — Service-worker lifecycle is not release-safe

**Evidence**

- Cache name is hardcoded as `shadowplay-v1` in `vite.config.ts:21`.
- Activation deletes every other same-origin cache in `vite.config.ts:26-28`.
- Runtime cache writes are fire-and-forget in `vite.config.ts:37-41`.

**Workshop impact:** Old hashed assets can accumulate, an immediate offline transition can miss a just-fetched runtime asset, and hosting another app on the same origin could have its cache removed.

**Direction:** Version caches per release, restrict cleanup to ShadowPlay caches, await cache writes, and test updates across two builds.

### P2-13 — No portable project backup or export

**Evidence**

- Project state and blobs exist only in IndexedDB.
- The only export action downloads one selected puppet's original image in `src/App.tsx:410-414`.
- There is no project JSON/archive export/import.

**Workshop impact:** Cleanup, positions, lighting, scene, and processed cutouts cannot be restored on another laptop or after site-data loss.

**Direction:** Add a portable project archive or, at minimum, document external backup of originals and prepared processed images.

### P2-14 — Traditional rod/limb articulation is absent

**Evidence**

- Puppet state contains only center position, scale, rotation, flip, and visibility in `src/types.ts:11-23`.
- Actions are only `jump` and `wiggle` in `src/types.ts:3`.
- No skeleton, joint, pivot, or rod model exists.

**Workshop impact:** The digital fallback can present shadow puppets and move them as rigid cutouts, but cannot reproduce traditional control-rod articulation. This limits how closely it replaces a physical performance.

**Direction:** Position it honestly as a digital shadow stage, or add a small number of puppet-specific pivot points if traditional articulation is essential.

### P2-15 — Tests and operator documentation do not currently form a reliable release gate

**Evidence**

- E2E result is 3 passed / 2 failed.
- Desktop test helper dereferences `project.scene` before a record exists in `tests/theatre.spec.ts:28-57`, leaving its polling Promise unresolved.
- Photo-import test uses an ambiguous “角色名字” locator at `tests/theatre.spec.ts:260`, matching both the inspector and import dialog.
- The offline test masks the cold-cache defect.
- Playwright hardcodes a macOS Chrome path in `playwright.config.ts:13-15`.
- No README, verify script, offline audit script, or workshop runbook exists in the repository.

**Workshop impact:** A green/red test run is easy to misread, and a volunteer has no authoritative setup or recovery procedure.

**Direction:** Repair the test harness, add cold-offline and persistence-boundary tests, make browser configuration portable, and write a short operator runbook. The manual checklist below is an audit artifact, not a substitute for repository documentation.

### P3-16 — Multi-touch drag state is not isolated

**Evidence**

- `DragState` has no pointer ID in `src/components/TheatreStage.tsx:29-33`.
- Pointer capture is set, but move/up handlers act on the single shared drag ref in `src/components/TheatreStage.tsx:102-134`.

**Impact:** A second finger can alter or end the active drag. Single-touch use worked; simultaneous child/volunteer touches were not physically tested.

### P3-17 — Completed actions can replay when presentation remounts

**Evidence**

- `actionRequest` remains in app state after completion.
- Presentation renders a new `TheatreStage` instance at `src/App.tsx:332-346`.
- The animation effect runs whenever the stage mounts with a non-null request in `src/components/TheatreStage.tsx:73-92`.

**Impact:** Entering presentation immediately after an action can replay it unexpectedly.

### P3-18 — Control ranges and undo granularity are inconsistent

**Evidence**

- Slider scale range is 0.35–1.8 in `src/components/ControlPanel.tsx:85-88`; code clamps to 0.25–fit scale in `src/App.tsx:184`.
- Every slider change calls `commit`, and a drag pushes history on pointer down even if no movement occurs in `src/App.tsx:100-117` and `src/App.tsx:435-437`.

**Impact:** Keyboard and UI ranges disagree, and undo may require several presses to escape no-op or per-tick history entries.

### P3-19 — Rendering and presentation budgets are unprofiled on target hardware

**Evidence**

- The full theatre redraws on every animation frame through React state in `src/components/TheatreStage.tsx:81-92`.
- DPR is checked only during draw in `src/components/TheatreStage.tsx:56-67`, so monitor/DPR changes may remain stale until another redraw.
- Presentation width uses hardcoded viewport-height budgets in `src/styles.css:337-343` and `src/styles.css:426-432`.

**Impact:** Low-end laptops, unusual projector resolutions, browser zoom, or moving between displays may reduce performance or legibility. No target-hardware profiling was performed.

## 8. Product alignment

### Strong alignment

- The child's original file is not replaced by an AI interpretation; exact bytes were preserved after addition.
- All image processing and rendering happen locally.
- No backend, CDN assets, remote fonts, analytics, AI calls, or external HTTP requests were observed in the warm-offline workflow.
- Direct manipulation is understandable for children and works with touch.
- The traditional theatre and bundled examples provide an immediate fallback without requiring artwork preparation.
- AI story generation is correctly out of scope.

### Gaps against the intended use

- The highest-risk real material—colored transparent plastic—is explicitly not solved automatically.
- Control rods are likely to appear in emergency photographs and are tedious to remove with the current brush.
- Rigid puppet movement does not reproduce rod/limb articulation.
- “Offline” is reliable only after the cache is properly warmed; the current test does not prove cold-start readiness.
- IndexedDB is persistence, not backup.
- A laptop/display is still required. The app can replace the physical screen, frame, and lighting in software, but it cannot replace the computer, projector/display, power, or operator.

## 9. Prioritized next steps

### Before the workshop: mandatory risk controls

1. **Resolve P0-01 or enforce the prewarm procedure exactly.** Load the production app online, wait for the service worker, reload once while still online, verify the stage, then disconnect. Keep that tab open; do not refresh offline.
2. **Prepare and verify the actual child artwork in advance.** Photograph on a plain contrasting background with rods out of frame where possible; import, erase residue/rods, and inspect the result on the actual display.
3. **Wait for “作品已存在這台電腦” after every change.** Download originals to external storage. Do not rely on the app as the only archive.
4. **Brief volunteers on action semantics.** Jump/wiggle currently move all visible puppets. Use direct dragging for individual movement unless that behavior is accepted.
5. **Run the complete manual checklist below on the actual workshop laptop and display.**
6. **Create a recoverable release snapshot and keep a spare prepared device/profile.** This audit did not create one.

### After the workshop, before broader reliance

1. Fix cold-offline caching and add a fresh-context offline regression test.
2. Improve transparent-artwork cleanup and add crop/mask tooling.
3. Fix selected-puppet action isolation.
4. Make persistence durable across quick refresh and page shutdown.
5. Add portable project export/backup.
6. Harden image decoding, storage retry, asset failure isolation, and stage geometry.
7. Repair the E2E harness and add operator documentation.
8. Decide whether rigid digital puppets are sufficient or joint/rod articulation is required.

### Optional refinements

- Isolate multi-touch drags and clear completed action requests.
- Align scale ranges and coalesce undo history.
- Track DPR changes and profile animation on low-end hardware.
- Add screen-reader descriptions for puppet state and artwork.
- Add manifest icons if standalone installation is desired.

## 10. Manual pre-workshop checklist

### Materials and photo setup

- [ ] Prepare the child's transparent plastic, paints/markers, scissors, and control rods.
- [ ] Use a plain, high-contrast background that does not resemble the puppet colors.
- [ ] Flatten and secure the artwork; avoid wrinkles, glare, and strong shadows.
- [ ] Keep the camera parallel to the artwork and fill most of the frame.
- [ ] Keep rods out of frame where possible; otherwise plan to erase them.
- [ ] Retain the original photo outside ShadowPlay.

### Laptop and launch

- [ ] Use the intended workshop laptop, Chrome version, power supply, and display/projector.
- [ ] Disable sleep, notifications, automatic updates, and browser tab suspension for the session.
- [ ] Use a dedicated browser profile; do not clear existing site data blindly.
- [ ] Serve the production build locally and verify it opens without external internet.
- [ ] Complete the prewarm sequence: online load → service worker installed/controlled → one online reload → verify → disconnect.
- [ ] Keep the prepared tab open and avoid offline refresh.
- [ ] Have a spare prepared device or profile if available; avoid simultaneous editing tabs because there is no multi-tab coordination.

### Artwork preparation

- [ ] Import each real puppet and compare automatic removal with the original.
- [ ] Erase background, shadows, plastic edges, and rods; restore accidentally removed artwork.
- [ ] Confirm alpha crop did not include residue.
- [ ] Name each puppet and add it to the stage.
- [ ] Adjust scale, rotation, flip, and layer order.
- [ ] Wait for the saved status after every change.
- [ ] Download each original and keep a separate processed-image backup if possible.

### Display and performance rehearsal

- [ ] Match the projector/display to the 1200×750 stage aspect ratio.
- [ ] Check that the illuminated screen, puppets, and selection outline are visible from the child's position.
- [ ] Test fullscreen, Escape exit, direct dragging, and the presentation selector.
- [ ] Test brightness, softness, and silhouette on the actual venue lighting.
- [ ] Remember that jump/wiggle currently animate the whole cast.
- [ ] Rehearse with the child or a volunteer using the same interaction style planned for the workshop.

### Recovery plan

- [ ] Undo: use the header undo or Ctrl/⌘+Z for recent in-memory actions.
- [ ] Hidden puppet: use “顯示” in the puppet list.
- [ ] Lost position: use “角色回到中間” and confirm.
- [ ] Deleted puppet: undo immediately; deletion removes the original from the project.
- [ ] Save alert: keep the page open, use “再試一次”, and download originals if storage remains unavailable.
- [ ] Blank offline page: do not keep refreshing; reconnect and repeat the full prewarm sequence or switch to the spare prepared setup.
- [ ] If all else fails, use the bundled example puppets from the prepared warm session.

## 11. Limitations

- No actual child artwork or real transparent-plastic photographs were available. The photo fixture is synthetic and demonstrates risk, not universal failure.
- No physical screen, frame, projector, venue lighting, or workshop laptop was tested.
- Browser execution used installed headless Google Chrome on macOS. Safari, Firefox, physical iOS/Android behavior, and assistive technology were not tested.
- Storage failures were simulated; real quota, private browsing, eviction, corruption, and long-duration behavior were not exhaustively tested.
- The cold-offline behavior was reproduced and isolated by A/B sequence, but the precise browser-internal cache mismatch was not fully proven.
- No exhaustive WCAG contrast, screen-reader, zoom, or reduced-motion audit was performed.
- No long-duration cast-size, memory, or low-end hardware profiling was performed.
- This report evaluates the working tree as audited. Because the application files were untracked, later changes cannot be compared against a committed audit baseline.

## 12. Audit integrity and Git status

- Initial status showed the original application/configuration/test files as untracked, plus existing `artifacts/`.
- Existing E2E output was redirected to `docs/audits/evidence/`; original `artifacts/` contents were restored and compared byte-for-byte with the backup, with no differences.
- `dist/` was regenerated by the required production build and remains ignored.
- No application source, dependency manifest, existing test, or tracked file was intentionally modified.
- Final status still showed the original untracked application files plus the new `docs/` audit directory; there were no tracked-file diffs.
- No commit, push, deployment, or remediation was performed.
