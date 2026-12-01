# ShadowPlay Phase 3 Independent Audit

- Audit date: 2026-11-27
- Workshop: 2026-11-28 afternoon
- Branch: `feature/ai-magic-theatre`
- Audited HEAD: `ada238f8c97c52fa067dda0cafec9a7a20dc84f5`
- Phase 2 checkpoint: `phase-2-workshop-rc1`, peeled commit `cc4b8b0b3ac97f6899f01d9d0ba31a893a81fb5a`
- Review mode: independent implementation, product, security-boundary, usability, and release audit
- Antislop mode: AFTER, as selected for this session
- Application changes: none

## 1. Executive decision

Phase 3 is a real, buildable implementation of a local guided-theatre workflow. It is not a live AI product. Its strongest path is a short, prepared, reviewed story using existing artwork, with subtitles as the primary communication channel.

It does not yet reliably deliver a personal, coherent child-centered story from a child's idea. Local drafts reuse a small set of templates and can replace the child's main idea with a generic keyword-selected plot. The default one-puppet example contains duplicate entrances and self-dialogue. No authorized external AI service was available, so genuine provider quality and compatibility remain unverified.

Four P1 defects affect the core Magic Theatre workflow:

1. Global undo can change the saved manual project while Magic Theatre is open.
2. Main-screen story-file import failures are silent.
3. The first narration cue can be skipped, and longer speech can be interrupted by the next cue.
4. The external-AI prompt can retain a cast member who is no longer selected.

No P0 defect was identified under the workshop-release criteria defined below. This is not a claim that the application is defect-free or comprehensively security-tested.

| Experience | Verdict | Workshop use |
|---|---|---|
| Traditional Theatre | Green, ready | Primary software path, subject to the normal device, projector, artwork, and backup rehearsal |
| Creative Theatre | Green, ready | Manual extension using the same verified stage, scenes, and lighting |
| Prepared Magic performances | Amber, conditional | Optional short demonstration only, with a reviewed three-character story, subtitles, and volunteer supervision |
| Live external AI generation | Red, unverified | Do not make it a required workshop path |

### Release recommendation

Use `phase-2-workshop-rc1` at `cc4b8b0` as the primary workshop release. Use a separate worktree if both versions must remain available. Do not move the tag, reset the current branch, or make Phase 3 the sole workshop dependency.

If Phase 3 is demonstrated, use a prepared story that has been read and timed in advance. Avoid live AI generation, the default one-puppet example, long narration lines, and keyboard undo while in Magic Theatre.

The smallest high-value follow-up changes, after the workshop and only with authorization, are:

1. Scope or disable manual-project undo in Magic Theatre.
2. Show main-screen import errors where the file was selected.
3. Start the first cue correctly and coordinate speech with cue completion.
4. Build the external prompt from the current selected cast.

## 2. Scope, method, and constraints

The audit treated the existing Phase 3 completion report as a set of claims to verify, not as evidence by itself. It covered:

- Git history, the Phase 2 checkpoint, dependency manifests, documentation, source, and tests.
- Production build, unit tests, Chromium E2E tests, and dependency state.
- Isolated browser workflows for manual theatre, Magic preparation, JSON import, playback, audio, recovery, mobile layout, and input safety.
- Responsive measurements from 320 px through 1440 px.
- Independent contrast calculations for representative text and control boundaries.
- A separate Phase 2 worktree for install, build, unit-test, E2E, and rollback verification.

Testing used isolated Google Chrome contexts and synthetic or built-in fixtures. It did not use the user's Chrome profile, stored artwork, or children's photographs. External requests were blocked in the audit browser contexts. No subscription, paid service, unauthorized credential, upload, commit, push, deployment, branch change, tag change, or application edit was made.

The only intentional repository additions are this report and its separate evidence directory.

## 3. Baseline and implementation inventory

### 3.1 Baseline

Initial state:

- Branch: `feature/ai-magic-theatre`
- HEAD: `ada238f8c97c52fa067dda0cafec9a7a20dc84f5`
- Working tree: clean
- Phase 2 peeled commit: `cc4b8b0b3ac97f6899f01d9d0ba31a893a81fb5a`

Phase 2 to Phase 3:

- 16 changed files
- 2,062 insertions
- 15 deletions
- No changes to `package.json` or `package-lock.json`
- `git diff --check phase-2-workshop-rc1..HEAD` passed

### 3.2 What is actually implemented

| Area | Implementation | Assessment |
|---|---|---|
| Experience switch | In-memory `manual` or `magic` mode in `src/App.tsx:41` and `src/App.tsx:390-403` | Works, but manual global shortcuts remain active in Magic mode |
| Story preparation | Cast selection, idea input, suggestions, local draft, variation, title and dialogue editing in `src/components/MagicTheatre.tsx` | Functional, with inconsistent cast and preview sources |
| Local story generation | Keyword themes and three variations in `src/lib/performance.ts:163-215` | Rule-based template generation, not AI |
| Prepared examples | Three-character example and aliased one- or two-character fallback in `src/lib/performance.ts:217-250` | Three-character version is usable; one-character version is incoherent |
| External AI workflow | Director prompt, clipboard copy, paste or file import in `src/components/MagicTheatre.tsx:125-140` and `src/components/MagicTheatre.tsx:263-282` | Structurally useful, but provider quality is untested and main-screen errors are hidden |
| Story format | `shadowplay-performance` version 1 in `src/lib/performance.ts:3-32` | Explicit and bounded |
| Validation | 512 KB, 1-8 cast members, 3-60 cues, 180 seconds, allowlisted scenes and actions in `src/lib/performance.ts:103-156` | Good structural boundary; not a content-safety or readability check |
| Playback | Temporary cloned project, cue timing, easing, actions, scenes, lighting, subtitles in `src/lib/performancePlayback.ts` and `src/components/MagicPerformance.tsx` | Core controls work; audio synchronization and some motion cases do not |
| Narration | Optional Web Speech API Mandarin voices in `src/hooks/useNarrator.ts` | Useful fallback, not a reliable synchronized narrator |
| Stage reuse | Controlled action frames and noninteractive mode in `src/components/TheatreStage.tsx:12-35` and `src/components/TheatreStage.tsx:68-112` | Manual defaults remain intact |
| Persistence | Existing IndexedDB and localStorage project path | Unchanged by normal playback; vulnerable to global undo in Magic mode |
| Backup | Existing `shadowplay-project` version 1 backup | Unchanged and verified |
| Offline behavior | Local production server plus imported JSON | Verified with external requests blocked; server must remain running |
| Tests | 9 story tests, 2 playback tests, 5 Magic E2E tests, 9 existing manual E2E tests | Counts are accurate, but important edge cases are absent |

### 3.3 What is not implemented

- No in-app LLM or provider integration.
- No automatic upload of artwork or personal data.
- No genuine external-AI response verification.
- No content-safety classifier, narrative-quality validator, or reading-time validator.
- No story preview using the story's cast, entrances, positions, scenes, or lighting.
- No story persistence inside the whole-project backup.
- No skeletal or joint animation. Characters remain single images with rigid transforms.
- No service-worker guarantee that the app can reload after the local server stops.

## 4. Verification commands and outcomes

All commands below were run during this audit. Detailed outputs are in the evidence directory.

| Command or check | Outcome | Evidence |
|---|---|---|
| `git status --short` at start | Clean | Section 10 |
| `git rev-parse HEAD` | `ada238f8c97c52fa067dda0cafec9a7a20dc84f5` | Section 10 |
| `git rev-parse 'phase-2-workshop-rc1^{commit}'` | `cc4b8b0b3ac97f6899f01d9d0ba31a893a81fb5a` | Section 10 |
| `git diff --stat phase-2-workshop-rc1..HEAD` | 16 files, 2,062 insertions, 15 deletions | Section 3 |
| `git diff --name-only phase-2-workshop-rc1..HEAD -- package.json package-lock.json` | No output | Section 3 |
| `git diff --check phase-2-workshop-rc1..HEAD` | Passed | Section 3 |
| `npm ls --depth=0` | Passed; expected direct dependencies only | `evidence/phase-3-independent-audit-2026-11-27/dependencies.txt` |
| `npm run build` | Passed; TypeScript noEmit and Vite build, 122 ms | `evidence/phase-3-independent-audit-2026-11-27/build.txt` |
| `npm test` | Passed; 6 files, 31 tests, 148 ms | `evidence/phase-3-independent-audit-2026-11-27/unit-tests.txt` |
| `npm run test:e2e -- --output=docs/audits/evidence/phase-3-independent-audit-2026-11-27/playwright-results` | Passed; 14 tests, 34.7 s | `evidence/phase-3-independent-audit-2026-11-27/e2e-tests.txt` |
| Production preview and HTTP check | Responded on `http://127.0.0.1:4173` | Browser evidence below |
| `node docs/audits/evidence/phase-3-independent-audit-2026-11-27/browser-workflow-audit.mjs` | Passed after audit-harness corrections | `browser-workflow-results.json` |
| `node docs/audits/evidence/phase-3-independent-audit-2026-11-27/browser-edge-probes.mjs` | Passed after audit-harness correction | `browser-edge-probes-results.json` |
| Contrast checker for representative pairs | Eight text/focus pairs passed; two control-border pairs failed 3:1 | `contrast-checks.txt` |
| Phase 2 `npm ci --offline` | Passed; 56 packages, 0 vulnerabilities | `phase2-rollback-npm-ci.txt` |
| Phase 2 `npm run build` | Passed, 256 ms | `phase2-rollback-build.txt` |
| Phase 2 `npm test` | Passed; 4 files, 20 tests | `phase2-rollback-unit-tests.txt` |
| Phase 2 `npm run test:e2e` | Passed; 9 tests, 9.6 s | `phase2-rollback-e2e-tests.txt` |

### 4.1 Browser workflow results

The corrected main workflow verified:

- Three built-in puppets loaded.
- Original SVG and processed PNG downloads succeeded.
- Portable backup used `shadowplay-project` and restored the `traditional` scene.
- A markdown-fenced synthetic story was accepted and played to completion.
- Playback advanced, pause was stable, resume advanced, restart reset progress, fullscreen entered and exited, and replay restarted.
- Normal playback left the saved project unchanged.
- Mobile preparation at 390 by 844 had no horizontal overflow and no visible button shorter than 44 px.
- Unsupported actions and nonexistent characters were rejected.
- Script-like dialogue remained literal text with no subtitle image, script, or execution marker.
- No console errors or external requests occurred in the corrected main workflow.

The edge probes verified:

- A valid story beginning with `narrate` showed the opening subtitle but did not speak it.
- A 180-character line with a 2.5-second cue was cancelled before it ended when the next speech began.
- Turning narration off and on during a cue did not retry that line.
- Removing the fullscreen API caused a page error when the button was used.
- Two selected checkboxes still produced a prompt containing the unchecked flower.
- An eight-character imported story produced eight checked boxes under a label saying “最多 6 個”.
- Widths 320, 390, 600, 768, 860, 900, 1024, 1200, and 1440 had no horizontal overflow.
- Below 860 px, the stage and complete story review appeared before cast and idea controls.
- No external requests occurred.

### 4.2 Test coverage assessment

The claimed 31 unit tests and 14 E2E tests are accurate. They establish a useful regression baseline, but they do not establish the broader Phase 3 claims.

Important gaps:

- First-cue narration.
- Long-speech completion and cue synchronization.
- Mid-cue narration toggling.
- Main-screen malformed or oversized file import.
- Prompt cast after selection changes.
- Default one-puppet prepared example.
- Fullscreen API absence.
- Six-character UI limit versus eight-character parser limit.
- Story preview fidelity.
- Genuine external-AI output.

The production Magic E2E uses a hand-authored synthetic story in `tests/magic-theatre.spec.ts:63-80`. It proves local parsing and playback, not AI quality.

The existing six-step Phase 3 rehearsal evidence covers manual stage loading, import correction, backup, restore, presentation controls, and refresh persistence. It contains no Magic Theatre step. It must not be used as evidence that Magic Theatre was rehearsed.

### 4.3 Audit-harness mistakes

Failed audit runs are preserved rather than presented as application failures:

- The first workflow waited for `aria-valuenow` on a native `progress` element. The harness was corrected to read `.value`.
- The fullscreen check waited for a button named “離開全螢幕”, but the application consistently labels it “切換全螢幕”.
- The one-puppet check opened the delete-confirmation dialog without confirming it.
- The first edge-probe run read the setup label after playback had replaced the setup screen.

These were harness errors. The corrected runs passed. Qoder's in-app browser also reported a hidden visibility state and did not advance animation frames, so timing and screenshots were verified in isolated headless Chrome instead. That environment limitation is not counted as an application defect.

## 5. Product, visual, and usability assessment

### 5.1 What works

The interface retains a specific shadow-puppet identity rather than a generic AI-product aesthetic:

- Walnut, parchment, lacquer-red, and brass palette.
- Songti and Noto Serif TC typography.
- The existing proscenium, “影” seal, numbered script cues, and parchment subtitles.
- Clear text labels instead of decorative AI icons.
- A visible 3 px focus ring at `src/styles.css:27-30`.
- Minimum 44 px button targets in the tested mobile flow.
- Distinct preparation, stage, script, and playback rhythms.
- No measured horizontal overflow from 320 px through 1440 px.

Representative text and focus pairs passed independent contrast checks:

| Pair | Ratio |
|---|---:|
| Parchment on ink | 15.06:1 |
| Muted text on ink | 9.47:1 |
| Brass on ink | 8.60:1 |
| Placeholder on input background | 6.76:1 |
| Subtitle text on parchment | 11.75:1 |
| Subtitle speaker treatment | 6.91:1 |
| Primary button text | 5.73:1 |
| Focus ring on ink | 13.57:1 |

### 5.2 Product weaknesses

The preparation screen makes a promise that the current implementation does not fully keep: “演出不會改動已保存舞台” at `src/components/MagicTheatre.tsx:204`. Normal playback honors it, but global undo does not.

The preview at `src/components/MagicTheatre.tsx:206-223` renders the current manual project, not the performance. It does not show:

- The imported cast.
- Entrance or exit positions.
- Movement destinations.
- Story scenes.
- Story lighting.
- The initial all-invisible playback state.

A volunteer can therefore approve a script whose actual staging looks substantially different.

On screens below 860 px, `src/styles.css:470-476` puts `.magic-preview` before `.magic-setup`. The child sees the stage and full story before the controls needed to choose cast and enter an idea. At 390 px, the idea field begins around 1,605 px down the document. The layout does not overflow, but its task order is poor.

Two non-text boundaries fail the 3:1 target:

| Boundary | Ratio |
|---|---:|
| Quiet-button border on walnut-light | 2.02:1 |
| Input border on input background | 2.86:1 |

The ready screen can initially say no Traditional Chinese voice was found before asynchronous voice loading completes. The later voice list and playback worked, but the initial status can be misleading.

### 5.3 Child-centered usability

The application gives children meaningful control over cast selection, idea entry, title, dialogue, and manual performance. That is a genuine strength.

However, the local story engine does not consistently preserve the child's intent. The child's idea is often a spoken opening line followed by a generic bridge, map, or cloud template. The default one-puppet example asks the same puppet to enter twice and speak to itself. These are visible product failures, not merely differences in taste.

No real child usability study was performed. The audit cannot conclude that children can independently select cast, understand JSON import, or recover from errors. The operator guide appropriately assigns those tasks to volunteers, but the Magic workflow still needs supervision.

## 6. Story quality and external-AI workflow

### 6.1 Local drafts

`themeFor()` in `src/lib/performance.ts:163-168` chooses the first matching keyword category. Moon and space terms take priority over sea, forest, or fallback content.

Representative child idea:

> 我想我的小赤龍帶著一朵會唱歌的雲，去海底幫月亮找襪子

The generated draft became a moon and giant ice-cream story with a small bridge obstacle. It contained 13 cues and an approximate duration of 1:16. The sea, singing cloud, and socks survived only in the opening sentence. The main goal changed to finding ice cream on the moon.

The three variations in `src/lib/performance.ts:183-187` share the same cue skeleton:

1. Scene.
2. Idea narration.
3. Goal narration.
4. Entrances.
5. Opening line.
6. Obstacle.
7. Move and jump.
8. Discovery.
9. Treasure line.
10. Wiggle.
11. Ending and light change.

“換一個故事走向” therefore changes a few lines, not the underlying dramatic structure. Repeated use is likely to feel repetitive.

The local engine is honestly labelled as a rule-based draft. It should be treated as a starting point for volunteer editing, not evidence of personalized AI storytelling.

### 6.2 Prepared examples

The three-character example has a simple, understandable moon-party arc and is the safest prepared demonstration. It is still generic and depends on the built-in artwork.

The one-puppet fallback aliases `friend` and `helper` to the same ID at `src/lib/performance.ts:220-222`. Runtime evidence showed:

- Two “小赤龍（示範）進場” cues.
- Consecutive speeches by the same character.
- A 0:49 script that reads like a conversation with an absent friend.

This directly weakens the claim that single-character stories are ready.

### 6.3 External prompt

The prompt is structurally useful. It specifies:

- Traditional Chinese for ages 6 to 12.
- A 1-to-3-minute story.
- Existing cast IDs and names.
- Strict JSON only.
- Allowed scenes, actions, directions, coordinates, text lengths, cue counts, and durations.
- Opening, problem, cooperation, and happy ending.

The parser also accepts an outer Markdown fence, which improves compatibility with common AI responses.

Significant workflow defects remain:

- `promptBase` prefers an existing performance over the current selected cast at `src/components/MagicTheatre.tsx:36`. After the default example exists, unchecking an actor does not remove that actor from the prompt.
- Main-screen file errors are not rendered outside the modal.
- A one-character prompt still requires cooperation.
- The prompt directly interpolates the child's idea, story title, and character names at `src/lib/performance.ts:266-267`.
- No provider was tested, so formatting reliability, latency, cost, content quality, and service terms remain unknown.

### 6.4 Genuine AI verdict

Live external AI generation is Red and unverified. There was no authorized provider, subscription, or credential available. The audit did not fabricate a provider result.

The saved synthetic response proves that a carefully constructed valid JSON document can be imported and played. It does not prove that an external model will produce a coherent, safe, correctly timed story.

### 6.5 Input safety and privacy

Positive findings:

- JSON is parsed as data, not evaluated.
- Cast IDs must exist in the current project.
- Imported cast names are replaced with canonical artwork names.
- Scenes and actions are allowlisted.
- Positions, lighting, text lengths, file size, cue count, and duration are bounded.
- Dialogue is rendered as React text.
- Runtime script-like text remained inert.
- Normal playback uses a cloned temporary project.
- The application makes no provider request and does not upload artwork.

Limitations:

- Structural validation does not establish age appropriateness, narrative coherence, factual safety, or readable timing.
- The parser accepts code-like or URL-like dialogue as inert text. The Phase 3 report's statement that HTML, JavaScript, and URLs are “not accepted” is too broad. They are not executed, but they are not universally rejected.
- Untrusted idea, title, and name text can influence an external model's instructions. This is a prompt-injection and privacy risk at the external-service boundary, not a code-execution path in ShadowPlay.
- Volunteers must avoid personal information in the idea field and must read every imported story before performance.

## 7. Performance, animation, subtitles, narration, and recovery

### 7.1 What works

- Entrance, exit, and movement use eased interpolation.
- Jump and wiggle use controlled action frames.
- Scene and light cues affect only the temporary playback project.
- Subtitles are prominent and use a high-contrast parchment treatment.
- Play, pause, resume, restart, stop, replay, fullscreen, Space, and Escape worked in the supported Chrome context.
- Pause held both progress and canvas output stable in the existing E2E and audit workflow.
- Hidden visibility pauses playback.
- Normal completion and replay reset temporary state correctly.
- Unmount cleanup cancels animation frames and speech.
- Stale utterance generation checks reduce the risk of old speech callbacks changing current state.
- Reduced motion uses immediate position and visibility changes and suppresses jump or wiggle deformation.

### 7.2 Audio and timing defects

The first cue is not begun from the `ready` state. `play()` handles `ended` and `paused`, but not `ready`, at `src/components/MagicPerformance.tsx:97-110`. The animation loop advances cue zero without calling `beginCue(0)`. A valid first `narrate` cue therefore displays its subtitle without speaking it.

Speech duration is supplied by the story, not measured from the utterance. The parser accepts up to 180 characters in a 2.5-second speech cue at `src/lib/performance.ts:88-91`. `beginCue()` starts speech at `src/components/MagicPerformance.tsx:57-74`, while the next cue is started by the animation clock at `src/components/MagicPerformance.tsx:76-94`.

Runtime evidence:

- Opening narration: subtitle visible, `openingSpoken: false`.
- Long line: 180 characters, configured duration 2.5 seconds.
- Next speech began after approximately 3.43 seconds.
- The previous utterance had not ended and reported `interrupted`.

Speech is also not cancelled when entering a non-speech cue. A long utterance can continue into an action or scene, while the next speech cue cancels it. Subtitles, speech, and actions are therefore only nominally synchronized.

The narration toggle at `src/components/MagicPerformance.tsx:177-181` does not retry the current line when narration is re-enabled. `useNarrator` reports `onend` and `onerror` only by clearing `speaking` at `src/hooks/useNarrator.ts:67-75`; it does not inform playback or expose a persistent failure state.

### 7.3 Motion and staging defects

- Entrance and exit centers are fixed 120 px beyond the screen edge at `src/lib/performancePlayback.ts:58` and `src/lib/performancePlayback.ts:74`. Puppet width and rotation are ignored, so large actors can appear or disappear partly onscreen.
- A missing asset makes entrance, exit, and movement cues no-ops at `src/lib/performancePlayback.ts:51-53`. The stage reports the asset problem, but the actor can remain invisible while the script continues.
- Scene and light cues snap at the first positive progress value and then occupy their full duration as dead time.
- Reduced-motion action cues produce no action or descriptive subtitle but retain their duration.
- The playback delta is clamped to 0.12 seconds at `src/components/MagicPerformance.tsx:76-80`. This avoids large jumps but stretches wall-clock duration after frame stalls, while speech follows its own clock.
- `performanceDuration()` rounds the total to an integer at `src/lib/performance.ts:159-160`, so progress can be slightly approximate for fractional cue durations.

### 7.4 Recovery and controls

Normal stop, exit, completion, and replay are sound. The main recovery weaknesses are:

- Main-screen import rejection gives no visible reason.
- The current project can still be changed by global undo.
- Fullscreen failure is not gracefully handled when the API is absent.
- Mid-cue narration re-enable does not restore the current line.
- Story files depend on project-specific character IDs and are not portable across unrelated projects with the same artwork names.

## 8. Phase 2 regression and rollback

### 8.1 Regression result

No functional regression was detected in the manual Traditional or Creative Theatre paths that were tested.

The Phase 3 branch passed all 9 existing manual E2E tests, covering:

- Independent dragging, keyboard controls, actions, undo, and recovery.
- Photo import, cleanup, repair, original preservation, and reload.
- Crop, broad mask, sampled background, and projection preview.
- Presentation controls and clean exit.
- Mobile reflow and touch targets.
- One unreadable puppet without blocking the cast.
- Portable backup and restore.
- Offline production behavior.
- Legacy service-worker and cache cleanup.

The independent browser workflow also verified manual downloads, backup format, restore, and normal Magic playback isolation.

The shared `TheatreStage` change preserves interactive behavior by default at `src/components/TheatreStage.tsx:54`. Magic mode opts into noninteractive rendering and controlled action frames. No manual-path defect was found in that change.

The global undo issue is a cross-mode state-isolation defect, not a regression in ordinary manual undo.

### 8.2 Rollback result

The actual Phase 2 commit was tested in a separate detached worktree:

- `npm ci --offline`: passed.
- `npm run build`: passed.
- `npm test`: 20 passed.
- `npm run test:e2e`: 9 passed.

The Phase 3 preview server was stopped before the Phase 2 production tests so they could not accidentally exercise Phase 3. The Phase 2 tag did not move.

Rollback remains practical. Use the same origin and Chrome profile to retain IndexedDB artwork. A different port, hostname, or profile creates a different local data context. Keep a portable project backup on USB regardless.

## 9. Reconciliation of Phase 3 claims

| Existing claim | Independent finding |
|---|---|
| “演出不會改動已保存舞台” | True for normal playback, false when global undo is used in Magic mode |
| “JSON 支援貼上、選檔、錯誤訊息” | Paste and modal errors work; main-screen file errors are invisible |
| “後來的明確進場會移到首次需要角色出現的位置，避免重複進場” | True for an implicit entrance replaced by a later explicit one; the default one-puppet example still contains two explicit entrances |
| “朗讀只會在按下開始故事後開始” | Speech starts after the button, but a first `narrate` cue is skipped |
| “選擇 1 到 6 個現有角色” | Manual selection is capped at 6, but import accepts and selects 8 |
| “不接受 HTML、JavaScript、URL” | They are not executed, but code-like and URL-like text can be accepted as inert dialogue |
| “每個控制項皆有實際行為與 E2E” | Core controls work, but unsupported fullscreen throws and several edge paths lack tests |
| “具備匯入錯誤狀態” | The modal has one; the main-screen file path does not expose it |
| “Phase 3 production rehearsal passed” | The six-step rehearsal verifies manual workflows, not Magic Theatre |
| “31 tests、14 E2E” | Accurate |
| “Phase 2 tag unchanged” | Accurate |

## 10. Prioritized findings

Priority definitions:

- P0: blocks all workshop use, causes unacceptable data loss, or creates a critical security issue. None identified.
- P1: must be fixed before Phase 3 is a required or unsupervised workshop path.
- P2: materially reduces story quality, usability, accessibility, or reliability; fix before broader release.
- P3: minor robustness or polish issue with a practical workaround.

### P1 findings

#### F-01. Global undo mutates the saved project in Magic Theatre

Source: `src/App.tsx:136-167`, `src/App.tsx:390-403`, `src/components/MagicTheatre.tsx:204`.

The manual undo handler remains active in Magic mode and calls `applyProject(previous)`. Runtime evidence showed the first puppet's rotation change from 10 degrees to 0 after Ctrl+Z in Magic Theatre. This contradicts the visible non-mutation promise and can unexpectedly revert a volunteer's earlier manual stage edit.

Acceptance condition: entering, preparing, playing, pausing, replaying, and leaving Magic Theatre must not change the saved project through manual undo shortcuts.

#### F-02. Main-screen story-file import failures are silent

Source: `src/components/MagicTheatre.tsx:109-123`, `src/components/MagicTheatre.tsx:247-252`, `src/components/MagicTheatre.tsx:278`.

`acceptStory()` and `readStoryFile()` store failures in `importError`, but that value is rendered only inside the external-AI modal. The main-screen “匯入故事 JSON” control can reject malformed, oversized, unreadable, or invalid files without any visible alert or notice. The old story remains, making a failed import look like no action.

Acceptance condition: every file-import failure from either entry point must produce a visible, accessible error and leave the previous story intact.

#### F-03. Narration can skip the opening and truncate longer lines

Source: `src/components/MagicPerformance.tsx:57-110`, `src/hooks/useNarrator.ts:52-78`, `src/lib/performance.ts:88-91`.

The ready-to-playing transition does not call `beginCue(0)`. Cue timing is independent of speech completion, and the next speech cancels the previous utterance. Runtime evidence confirmed both the skipped opening and an interrupted 180-character line.

Acceptance condition: a valid first narration cue is spoken, and a line is not replaced by the next cue before it finishes. If exact synchronization is not possible, the interface must use an explicit subtitle-first or estimated-timing policy rather than implying synchronized narration.

#### F-04. The external prompt can contain an unselected cast member

Source: `src/components/MagicTheatre.tsx:24-39`, `src/lib/performance.ts:266-267`.

The initial prepared performance takes precedence over `selectedPuppets` when building the prompt. Runtime evidence selected two checkboxes but still included the unchecked flower in “可用角色”.

Acceptance condition: the prompt's cast must match the volunteer's current intended cast, or the UI must clearly state that it is prompting from a different existing story.

### P2 findings

#### F-05. Local drafts are repetitive and can replace the child's main idea

Source: `src/lib/performance.ts:163-215`.

Keyword priority and a shared three-variation skeleton produce generic goals and obstacles. The representative sea, cloud, and socks idea became a moon and ice-cream story. This does not consistently meet the personal, coherent, child-centered goal.

#### F-06. The preparation preview does not preview the performance

Source: `src/components/MagicTheatre.tsx:206-223`.

The preview uses the manual project rather than performance cast, positions, scenes, and lighting. Volunteers cannot verify actual staging before starting.

#### F-07. The six-character UI limit conflicts with the eight-character parser

Source: `src/components/MagicTheatre.tsx:38-40`, `src/components/MagicTheatre.tsx:175`, `src/lib/performance.ts:115`.

Manual selection stops at six, while import accepts eight and selects all eight. Runtime evidence reproduced the mismatch.

#### F-08. The default one-puppet example is incoherent

Source: `src/lib/performance.ts:217-250`.

Aliased friend and helper IDs create duplicate entrances and self-dialogue. This is the default prepared story when only one puppet exists.

#### F-09. Validation is structural, not narrative or readability validation

Source: `src/lib/performance.ts:103-156`.

The parser accepts age-inappropriate, contradictory, or impossibly fast text as long as fields and limits are valid. Manual review is necessary and currently has no quality checklist beyond a general notice.

#### F-10. External prompt text is an untrusted instruction and privacy boundary

Source: `src/lib/performance.ts:266-267`.

Child idea, title, and artwork names are interpolated directly into the director prompt. They can distract or override an external model and may contain personal information. The application does not upload them, but the volunteer's copy-paste action can.

#### F-11. Mobile task order places review before setup

Source: `src/styles.css:470-476`.

Below 860 px, the stage and full script precede cast and idea controls. At 390 px the idea field begins far below the stage and review. The layout reflows without overflow, but not in the order of the task.

#### F-12. Motion and staging can pop, stall, or silently lose actors

Source: `src/lib/performancePlayback.ts:51-78`, `src/lib/performancePlayback.ts:81-90`, `src/components/MagicPerformance.tsx:76-94`.

Fixed offscreen offsets ignore puppet size, missing assets make movement cues no-ops, reduced-motion actions retain dead time, and frame clamping stretches wall-clock playback.

#### F-13. Narrator state and controls can mislead

Source: `src/hooks/useNarrator.ts:23-41`, `src/hooks/useNarrator.ts:67-93`, `src/components/MagicPerformance.tsx:177-181`.

Voice loading can lag the ready screen, speech errors do not produce a persistent failure status, and re-enabling narration mid-cue does not retry the current line.

#### F-14. Story portability depends on project-specific IDs

Source: `src/lib/performance.ts:117-123`, `src/components/MagicTheatre.tsx:135-140`.

Downloaded stories contain IDs but no artwork. The same named artwork in another project can have a different ID, causing rejection. The operator guide says to pair the story with the same project backup, but the file itself is not self-describing enough to diagnose a mismatch easily.

#### F-15. Two control boundaries fail non-text contrast

Source: `src/styles.css:27-30`, `src/styles.css:377-390`.

Measured ratios are 2.02:1 for the quiet-button border and 2.86:1 for the input border, below the 3:1 target. Text contrast and the focus ring pass.

### P3 findings

#### F-16. Unsupported fullscreen can throw

Source: `src/components/MagicPerformance.tsx:183-186`.

The optional chain guards the element, not the method. With `requestFullscreen` absent, the deliberate probe produced `O.current?.requestFullscreen is not a function`.

#### F-17. Scene and light changes snap and then wait

Source: `src/lib/performancePlayback.ts:41-48`.

The full cue duration is retained even though the visible change happens at the first positive progress value.

#### F-18. Total duration and progress can be slightly inconsistent

Source: `src/lib/performance.ts:159-160`, `src/components/MagicPerformance.tsx:259-262`.

The total is rounded to an integer while cue timing uses fractional seconds. The effect is small but can make completion progress appear approximate.

## 11. Readiness verdicts in detail

### 11.1 Traditional Theatre: Green

The manual stage is the strongest verified experience. Build, unit tests, manual E2E, isolated browser workflows, backup and restore, mobile checks, and the actual Phase 2 rollback all passed.

Conditions remain operational rather than software-blocking:

- Use the formal Chrome profile and fixed origin.
- Keep the local server running.
- Rehearse with real artwork and the actual projector.
- Keep a portable backup and physical fallback.

### 11.2 Creative Theatre: Green

Creative Theatre is the same manual stage with alternate scenes and lighting. No regression was detected in scene changes, manual controls, or presentation. It is ready as a manual extension under the same venue conditions.

### 11.3 Prepared Magic performances: Amber

A reviewed three-character prepared story can work as a short demonstration. Core playback controls, subtitles, offline import, completion, replay, and normal project isolation were verified.

Conditions:

- Use a story whose first cue is a scene or entrance, not narration.
- Keep every spoken line comfortably within its cue duration.
- Prefer subtitles; treat narration as optional.
- Avoid the one-puppet default.
- Verify that the prompt cast matches the selected cast if external AI is involved.
- Import through the modal when error feedback is needed, and confirm the title changes after import.
- Do not use Ctrl or Cmd+Z in Magic mode.
- Rehearse pause, resume, restart, fullscreen, completion, replay, and exit on the actual device.
- Keep the story JSON and matching project backup together.

### 11.4 Live external AI generation: Red

There is no in-app live AI, and no authorized provider was tested. Prompt injection, output variability, cost, terms, privacy, narrative quality, and timing compatibility are unresolved. It should not be required for the workshop.

## 12. Smallest practical next steps

### Before the workshop

1. Select Phase 2 as the primary release.
2. Do not change application code solely to chase Phase 3 readiness.
3. Prepare and review one three-character Magic story if a demonstration is desired.
4. Download the whole-project backup and the separate story JSON to USB.
5. Rehearse on the formal MacBook, Chrome profile, projector, and audio system.
6. Brief volunteers on the four P1 issues and the operational workarounds above.
7. Keep the physical shadow-puppet fallback available.

### After the workshop, if Phase 3 continues

Address the four P1 items first. Then resolve the one-puppet example, story preview, cast-limit mismatch, mobile order, and narrator state. Add regression tests for each corrected behavior before widening the release claim.

A later genuine-AI evaluation should use an authorized service, fictional prompts only, no artwork or personal data, a recorded provider and model configuration, saved prompts and responses, and a review for coherence, age appropriateness, JSON validity, timing, and cost.

## 13. Manual acceptance checklist

### Release and device

- [ ] Confirm the running worktree and commit match the chosen release.
- [ ] Run `npm ci`, `npm run build`, `npm test`, and `npm run test:e2e` on the workshop machine.
- [ ] Start `npm run preview` and keep the Terminal running.
- [ ] Open `http://127.0.0.1:4173` in the formal Chrome profile.
- [ ] Confirm external internet can be disabled without breaking the local app.
- [ ] Disable sleep, screensaver, and unexpected updates.
- [ ] Verify projector resolution, crop, brightness, color, and subtitle readability.
- [ ] Verify speaker volume and the chosen Mandarin voice, or plan for subtitles only.

### Traditional and Creative Theatre

- [ ] Import at least one representative real artwork and complete background cleanup.
- [ ] Confirm the original image is preserved.
- [ ] Place the artwork, wait for the saved confirmation, refresh, and confirm it remains.
- [ ] Drag, jump, wiggle, rotate, flip, zoom, and use keyboard controls.
- [ ] Verify manual undo behavior.
- [ ] Change scene and lighting, then restore the intended stage.
- [ ] Enter presentation mode, use fullscreen, and exit cleanly with Escape.
- [ ] Download a whole-project backup and restore it successfully.
- [ ] Confirm the physical fallback is ready.

### Optional prepared Magic demonstration

- [ ] Use a reviewed three-character story with a scene or entrance first.
- [ ] Read every line for age appropriateness and coherence.
- [ ] Confirm every line fits its duration at the chosen narration rate.
- [ ] Confirm selected cast, story cast, and prompt cast agree.
- [ ] Confirm a valid import changes the story title.
- [ ] Confirm an invalid import shows an error when using the modal path.
- [ ] Record the manual stage state before the demonstration.
- [ ] Test start, pause, resume, restart, completion, replay, fullscreen, and exit.
- [ ] Confirm the first narration is audible if the story begins with narration; otherwise do not use that story tomorrow.
- [ ] Confirm subtitles remain readable from the back of the room.
- [ ] Switch to the background and confirm playback pauses.
- [ ] Confirm the manual stage state is unchanged after leaving.
- [ ] Do not use Ctrl or Cmd+Z in Magic mode.
- [ ] Do not use the default one-puppet example.
- [ ] Do not depend on live external AI generation.

### Closeout

- [ ] Wait for all saves to finish.
- [ ] Download the latest whole-project backup.
- [ ] Copy the project backup and any story JSON to USB.
- [ ] Verify the files exist and open from the backup location.
- [ ] Close Chrome before stopping the server.
- [ ] Stop the server with Ctrl+C only after backups are complete.

## 14. Limitations

- No genuine external AI provider was available or authorized.
- No real children participated in usability testing.
- Synthetic images and built-in puppets do not represent transparent plastic artwork, control rods, reflections, or venue lighting.
- Headless Chrome does not prove projector quality, speaker audibility, voice naturalness, or long-session hardware stability.
- The audit did not perform a 30-minute or longer continuous playback, battery, fan, or memory test.
- Safari, Firefox, iOS, Android, and the formal workshop Chrome profile were not tested.
- The unsupported-fullscreen result came from a deliberate API-removal probe. It establishes a robustness defect, not that every target browser lacks fullscreen.
- The audit was not a comprehensive penetration test. Positive input-safety findings are limited to the inspected parser and exercised paths.
- No application source, dependency, test, configuration, branch, tag, commit, deployment, or stored artwork was changed.

## 15. Evidence index

Base directory: `docs/audits/evidence/phase-3-independent-audit-2026-11-27/`

| Evidence | Purpose |
|---|---|
| `build.txt` | Phase 3 production build |
| `unit-tests.txt` | Phase 3 unit tests |
| `e2e-tests.txt` | Phase 3 Chromium E2E tests |
| `dependencies.txt` | Direct dependency inventory |
| `browser-workflow-audit.mjs` | Reproducible isolated browser workflow |
| `browser-workflow-results.json` | Corrected main workflow results |
| `browser-edge-probes.mjs` | Reproducible narration, fullscreen, cast, and responsive probes |
| `browser-edge-probes-results.json` | Corrected edge-probe results |
| `playback-debug.mjs`, `playback-debug-results.json` | Playback timing diagnostics |
| `director-prompt-single-character.txt` | Actual prompt for the representative idea |
| `synthetic-external-response.json.txt` | Hand-authored valid AI-shaped response used for workflow testing |
| `malformed-story.json`, `short-valid-story.json` | Import fixtures |
| `01-initial-snapshot.txt`, `03-single-character-draft-snapshot.txt` | Accessibility-tree snapshots |
| `10-magic-preparation.png` through `18-one-puppet-example.png` | Desktop, playback, mobile, and one-puppet screenshots |
| `19-responsive-320.png`, `19-responsive-600.png`, `19-responsive-768.png`, `19-responsive-900.png`, `19-responsive-1024.png` | Responsive evidence |
| `contrast-checks.txt` | Independent contrast calculations |
| `browser-workflow-initial-*`, `browser-workflow-fullscreen-selector-*`, `browser-workflow-one-puppet-selector-*`, `browser-edge-probes-initial-*` | Preserved failed audit-harness runs, not application failures |
| `phase2-rollback-npm-ci.txt` | Phase 2 offline dependency install |
| `phase2-rollback-build.txt` | Phase 2 production build |
| `phase2-rollback-unit-tests.txt` | Phase 2 unit tests |
| `phase2-rollback-e2e-tests.txt` | Phase 2 E2E tests |
| `phase2-rollback-playwright-results/` | Phase 2 Playwright output |
| `git-verification.txt` | Initial and final Git checks |

## 16. Initial and final Git state

Initial:

- Branch: `feature/ai-magic-theatre`
- HEAD: `ada238f8c97c52fa067dda0cafec9a7a20dc84f5`
- Status: clean
- Phase 2 tag: unchanged at peeled commit `cc4b8b0b3ac97f6899f01d9d0ba31a893a81fb5a`

Final:

- Branch: `feature/ai-magic-theatre`
- HEAD: `ada238f8c97c52fa067dda0cafec9a7a20dc84f5`
- Tracked files: unchanged
- Intentional additions only:
  - `docs/audits/shadowplay-phase-3-independent-audit.md`
  - `docs/audits/evidence/phase-3-independent-audit-2026-11-27/`
- Phase 2 tag: unchanged
- Audit-owned temporary worktree: removed after verification
- Commit, push, deployment, branch change, and tag change: none

No unintended repository changes were identified.
