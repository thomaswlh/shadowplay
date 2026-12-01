import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Puppet, PuppetAsset, TheatreProject } from '../types'
import { buildStoryPrompt, continueStory, createExamplePerformance, createStoryDraft, describeCue, parsePerformance, performanceDuration, performanceTimeline, speechDuration, type Performance } from '../lib/performance'
import { samplePerformanceAt } from '../lib/performanceSampling'
import { downloadBlob } from '../lib/imageProcessing'
import { DirectorPanel } from './DirectorPanel'
import { Modal } from './Modal'
import { TheatreStage } from './TheatreStage'
import { MagicPerformance } from './MagicPerformance'

interface MagicTheatreProps {
  project: TheatreProject
  assets: Record<string, PuppetAsset>
  assetError: string
  backgroundImages: Record<string, HTMLImageElement>
  onBack: () => void
  onAdd: () => void
}

const suggestions = ['去月亮找巨大的冰淇淋', '和森林朋友一起尋找寶藏', '幫一條小魚找回珍珠', '給我一個溫柔的驚喜']
const noop = () => {}

function formatDuration(seconds: number): string {
  const rounded = Math.floor(seconds)
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`
}

export function MagicTheatre({ project, assets, assetError, backgroundImages, onBack, onAdd }: MagicTheatreProps) {
  const backgrounds = project.backgrounds ?? []
  const [selectedIds, setSelectedIds] = useState<string[]>(() => project.puppets.slice(0, 3).map((puppet) => puppet.id))
  const [idea, setIdea] = useState('')
  const [variation, setVariation] = useState(0)
  const [continuing, setContinuing] = useState(false)
  const [performance, setPerformance] = useState<Performance | null>(() => project.puppets.length > 0 ? createExamplePerformance(project.puppets, backgrounds) : null)
  const [playing, setPlaying] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [importText, setImportText] = useState('')
  const [importError, setImportError] = useState('')
  const [notice, setNotice] = useState('')
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [previewSelection, setPreviewSelection] = useState<{ performance: Performance; timeMs: number } | null>(null)
  const storyInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  const closeAi = useCallback(() => setAiOpen(false), [])
  const selectedPuppets = useMemo(() => selectedIds.map((id) => project.puppets.find((puppet) => puppet.id === id)).filter((puppet): puppet is Puppet => Boolean(puppet)), [project.puppets, selectedIds])
  const promptBase = useMemo(() => {
    try {
      return selectedPuppets.length > 0 ? createStoryDraft(selectedPuppets, idea, variation, backgrounds, assets) : null
    } catch {
      return null
    }
  }, [assets, backgrounds, idea, selectedPuppets, variation])
  const promptText = useMemo(() => {
    if (!promptBase) return ''
    const title = performance?.title.trim() || promptBase.title
    const excludedNames = project.puppets.filter((puppet) => !selectedIds.includes(puppet.id)).map((puppet) => puppet.name)
    const promptTitle = excludedNames.some((name) => title.includes(name)) ? promptBase.title : title
    return buildStoryPrompt({ ...promptBase, title: promptTitle }, idea, backgrounds, continuing, assets)
  }, [assets, backgrounds, continuing, idea, performance?.title, project.puppets, promptBase, selectedIds])
  const timeline = useMemo(() => performance ? performanceTimeline(performance) : { offsets: [], durationMs: 0, duration: 0 }, [performance])
  const defaultPreviewTime = useMemo(() => {
    if (!performance) return 0
    const dialogueIndex = performance.cues.findIndex((cue) => cue.kind === 'say')
    const index = dialogueIndex >= 0 ? dialogueIndex : 0
    return Math.min(timeline.durationMs, (timeline.offsets[index] ?? 0) + Math.round(performance.cues[index].duration * 500))
  }, [performance, timeline])
  const previewTimeMs = previewSelection?.performance === performance ? previewSelection.timeMs : defaultPreviewTime
  const previewSample = useMemo(() => {
    if (!performance) return null
    try {
      return samplePerformanceAt(performance, project, assets, previewTimeMs, reducedMotion)
    } catch {
      return null
    }
  }, [assets, performance, previewTimeMs, project, reducedMotion])
  const previewProject = previewSample?.project ?? project

  const togglePuppet = (id: string) => {
    setSelectedIds((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id])
  }

  const generateDraft = () => {
    try {
      const next = createStoryDraft(selectedPuppets, idea, variation, backgrounds, assets)
      setPerformance(next)
      setContinuing(false)
      setNotice('已編好本機故事草稿，你可以直接修改台詞。')
      setImportError('')
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : '故事草稿產生失敗。')
    }
  }

  const anotherIdea = () => {
    const next = variation + 1
    setVariation(next)
    try {
      setPerformance(createStoryDraft(selectedPuppets, idea, next, backgrounds, assets))
      setContinuing(false)
      setNotice('已換一個故事走向，原舞台作品沒有改變。')
      setImportError('')
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : '故事草稿產生失敗。')
    }
  }

  const updateSpeech = (index: number, value: string) => {
    if (!performance) return
    const cues = performance.cues.map((cue, cueIndex) => cueIndex !== index || (cue.kind !== 'say' && cue.kind !== 'narrate') ? cue : { ...cue, text: value, duration: speechDuration(value) })
    setPerformance({ ...performance, cues })
  }

  const updatePlacement = (index: number, key: 'x' | 'y' | 'scale' | 'layer', value: number) => {
    if (!performance || !Number.isFinite(value)) return
    const cues = performance.cues.map((cue, cueIndex) => cueIndex !== index || (cue.kind !== 'enter' && cue.kind !== 'move') ? cue : { ...cue, [key]: value })
    setPerformance({ ...performance, cues })
  }

  const validate = (): Performance | null => {
    if (!performance) return null
    try {
      const checked = parsePerformance(JSON.stringify(performance), project.puppets, backgrounds)
      setPerformance(checked)
      setNotice('故事檢查通過，可以開始演出。')
      setImportError('')
      return checked
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '故事檢查失敗。'
      setImportError(message)
      setNotice(message)
      return null
    }
  }

  const startPerformance = () => {
    if (!validate()) return
    setPlaying(true)
  }

  const acceptStory = (source: string) => {
    try {
      const parsed = parsePerformance(source, project.puppets, backgrounds)
      setPerformance(parsed)
      setSelectedIds(parsed.cast.map((entry) => entry.id))
      setContinuing(false)
      setImportError('')
      setNotice('故事已匯入，請由志工先讀過台詞與動作。')
      setAiOpen(false)
      setImportText('')
    } catch (reason) {
      setImportError(reason instanceof Error ? reason.message : '故事匯入失敗。')
    }
  }

  const importStory = () => acceptStory(importText)

  const readStoryFile = async (file: File): Promise<string | null> => {
    try {
      const source = await file.text()
      setImportText(source)
      setImportError('')
      return source
    } catch {
      setImportError('故事檔案無法讀取，請重新選擇。')
      return null
    }
  }

  const copyPrompt = async () => {
    if (!promptBase) return
    try {
      await navigator.clipboard.writeText(promptText)
      setNotice('AI 導演指引已複製。只貼文字，不要上傳孩子的照片。')
    } catch {
      setNotice('無法自動複製，請在視窗中手動選取指引。')
    }
  }

  const downloadStory = () => {
    if (!performance) return
    const checked = validate()
    if (!checked) return
    downloadBlob(new Blob([JSON.stringify(checked, null, 2)], { type: 'application/json' }), `ShadowPlay-故事-${checked.title}.json`)
    setNotice('故事 JSON 已下載，可離線重播或再次匯入。')
  }

  const addContinuation = () => {
    if (!performance) return
    try {
      const next = continueStory(performance, project.puppets, idea, backgrounds, assets)
      setPerformance(next)
      setSelectedIds(next.cast.map((entry) => entry.id))
      setContinuing(true)
      setImportError('')
      setNotice('已承接上次結尾，編輯新點子後可再請外部 AI 延續。')
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : '故事延續失敗。')
    }
  }

  if (playing && performance) {
    return <MagicPerformance performance={performance} project={project} assets={assets} assetError={assetError} backgroundImages={backgroundImages} onExit={() => setPlaying(false)} />
  }

  if (project.puppets.length === 0) {
    return (
      <main className="magic-empty">
        <div className="brand"><span className="brand-seal" aria-hidden="true">影</span><div><strong>ShadowPlay</strong><span>AI 魔法劇場</span></div></div>
        <h1>先讓孩子做的角色登上舞台</h1>
        <p>AI 魔法劇場只會使用現有作品，不會重新畫出孩子的角色。</p>
        <div><button className="button button--secondary" type="button" onClick={onBack}>回到皮影戲</button><button className="button button--primary" type="button" onClick={onAdd}>加入第一件作品</button></div>
      </main>
    )
  }

  return (
    <main className="magic-theatre">
      <header className="app-header magic-header">
        <div className="brand" aria-label="ShadowPlay AI 魔法劇場">
          <span className="brand-seal" aria-hidden="true">影</span>
          <div><strong>ShadowPlay</strong><span>AI 魔法劇場</span></div>
        </div>
        <div className="magic-header-title"><strong>讓孩子的作品，演自己的故事</strong><span>先選角色與點子，再看故事、改台詞、開演。</span></div>
        <button className="button button--secondary" type="button" onClick={onBack}>回到皮影戲</button>
      </header>

      {assetError && <div className="app-alert" role="alert">{assetError}</div>}
      {importError && !aiOpen && <div className="app-alert" role="alert">{importError}</div>}
      {notice && <div className="magic-notice" role="status">{notice}</div>}

      <div className="magic-prep-layout">
        <aside className="magic-setup" aria-label="故事準備">
          <section className="panel-section">
            <div className="section-heading"><h1>誰來演故事？</h1><span>已選 {selectedIds.length} 個</span></div>
            <div className="magic-cast-list" role="group" aria-label="選擇故事角色">
              {project.puppets.map((puppet) => (
                <label key={puppet.id} className={`magic-cast-option${selectedIds.includes(puppet.id) ? ' is-selected' : ''}`}>
                  <input type="checkbox" checked={selectedIds.includes(puppet.id)} onChange={() => togglePuppet(puppet.id)} />
                  {assets[puppet.id] ? <img src={assets[puppet.id].url} alt="" /> : <span className="thumbnail-placeholder">影</span>}
                  <span>{puppet.name}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="panel-section magic-idea-section">
            <label className="magic-idea-label" htmlFor="story-idea"><h2>今天想去哪裡？</h2><span>一句話就可以，也可以不說。</span></label>
            <textarea id="story-idea" value={idea} rows={4} placeholder="例如：我想我的恐龍去月球，找到一支巨大的冰淇淋。" onChange={(event) => setIdea(event.target.value)} />
            <div className="story-suggestions" aria-label="故事點子建議">
              {suggestions.map((suggestion) => <button key={suggestion} type="button" onClick={() => setIdea(suggestion)}>{suggestion}</button>)}
            </div>
            <button className="button button--primary button--large" type="button" disabled={selectedPuppets.length === 0} onClick={generateDraft}>編一個故事草稿</button>
            <p className="editor-note">這是離線的本機故事草稿，不是即時 AI 生成。需要 AI 協助時，可用外部 AI 產生後匯入。</p>
            <button className="button button--secondary" type="button" disabled={selectedPuppets.length === 0} onClick={anotherIdea}>換一個故事走向</button>
            <button className="button button--secondary" type="button" disabled={!performance} onClick={addContinuation}>延續這個故事</button>
            <button className="button button--quiet" type="button" onClick={() => setAiOpen(true)}>用外部 AI 幫我編</button>
          </section>
        </aside>

        <div className="magic-preview">
          <section className="magic-stage-section" aria-labelledby="magic-preview-title">
            <div className="stage-heading">
              <div><h1 id="magic-preview-title">AI 魔法劇場</h1><p>孩子的原創角色擔任主角，舞台動作由故事指令安排。</p></div>
              <span className="save-status">演出不會改動已保存舞台</span>
            </div>
            <TheatreStage
              puppets={previewProject.puppets}
              assets={assets}
              assetError={assetError}
              selectedId={null}
              scene={previewProject.scene}
              lighting={previewProject.lighting}
              backgroundImages={backgroundImages}
              actionRequest={null}
              actionFrame={previewSample?.action}
              speechBubble={previewSample?.speechBubble}
              interactive={false}
              stagingAware
              onActionComplete={noop}
              onSelect={noop}
              onDragStart={noop}
              onDragEnd={noop}
              onMove={noop}
              onNudge={noop}
              onAction={noop}
              onAdd={noop}
            />
            {performance && (
              <div className="story-timeline">
                <label htmlFor="story-timeline">故事時間軸</label>
                <input
                  id="story-timeline"
                  type="range"
                  aria-label="故事時間軸"
                  min={0}
                  max={timeline.durationMs}
                  step={100}
                  value={previewTimeMs}
                  onChange={(event) => setPreviewSelection({ performance, timeMs: event.target.valueAsNumber })}
                />
                <output htmlFor="story-timeline">{formatDuration(previewTimeMs / 1000)} / {formatDuration(timeline.duration)}</output>
                <p>{previewSample ? `第 ${previewSample.cueIndex + 1} 段：${describeCue(previewSample.cue, performance.cast, backgrounds)}` : '故事時間軸暫時無法預覽。'}</p>
              </div>
            )}
          </section>

          <DirectorPanel
            project={project}
            assets={assets}
            backgroundImages={backgroundImages}
            availablePuppets={selectedPuppets}
            idea={idea}
            performance={performance}
            onApply={(directed) => {
              setPerformance(directed)
              setSelectedIds(directed.cast.map((entry) => entry.id))
              setImportError('')
              setNotice('導演結果已放入目前劇場，尚未改動已保存舞台。請先閱讀台詞，再開始演出。')
            }}
          />

          <section className="story-review" aria-labelledby="story-review-title">
            <div className="story-review-heading">
              <div><span>準備好了嗎？</span><h2 id="story-review-title">先讀一遍，再讓故事開演</h2></div>
              {performance && <span className="story-duration">約 {formatDuration(performanceDuration(performance))}</span>}
            </div>
            {performance ? (
              <>
                <label className="story-title-field"><span>故事名稱</span><input value={performance.title} maxLength={120} onChange={(event) => setPerformance({ ...performance, title: event.target.value })} /></label>
                <ol className="story-script">
                  {performance.cues.map((cue, index) => (
                    <li key={`${cue.kind}-${index}`} className={`story-cue story-cue--${cue.kind}`}>
                      <span className="story-cue-number">{index + 1}</span>
                      {cue.kind === 'say' || cue.kind === 'narrate' ? (
                        <label><strong>{cue.kind === 'say' ? performance.cast.find((entry) => entry.id === cue.puppetId)?.name : '旁白'}</strong><textarea value={cue.text} rows={cue.text.length > 45 ? 3 : 2} onChange={(event) => updateSpeech(index, event.target.value)} /></label>
                      ) : (
                        <div className="story-cue-detail">
                          <p>{describeCue(cue, performance.cast, backgrounds)}</p>
                          {(cue.kind === 'enter' || cue.kind === 'move') && (
                            <div className="story-placement">
                              {([
                                { key: 'x', label: 'X 座標', minimum: 170, maximum: 1030, step: 1 },
                                { key: 'y', label: 'Y 座標', minimum: 130, maximum: 625, step: 1 },
                                { key: 'scale', label: '大小倍率', minimum: 0.1, maximum: 5, step: 0.05 },
                                { key: 'layer', label: '圖層', minimum: undefined, maximum: undefined, step: 1 },
                              ] as const).map((field) => (
                                <label key={field.key}>
                                  <span>{field.label}</span>
                                  <input
                                    type="number"
                                    aria-label={`第 ${index + 1} 段${field.label}`}
                                    value={cue[field.key] ?? ''}
                                    min={field.minimum}
                                    max={field.maximum}
                                    step={field.step}
                                    onChange={(event) => updatePlacement(index, field.key, event.target.valueAsNumber)}
                                  />
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      <small>{cue.duration} 秒</small>
                    </li>
                  ))}
                </ol>
                <div className="story-review-actions">
                  <button className="button button--secondary" type="button" onClick={downloadStory}>下載故事 JSON</button>
                  <button className="button button--quiet" type="button" onClick={() => storyInput.current?.click()}>匯入故事 JSON</button>
                  <input ref={storyInput} type="file" accept=".json,application/json" hidden onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void readStoryFile(file).then((source) => { if (source !== null) acceptStory(source) })
                    event.currentTarget.value = ''
                  }} />
                  <button className="button button--primary button--large" type="button" onClick={startPerformance}>檢查故事並開始演出</button>
                </div>
              </>
            ) : (
              <div className="panel-empty"><strong>還沒有故事</strong><span>選好角色，按「編一個故事草稿」或載入示範故事。</span><button className="button button--secondary" type="button" disabled={selectedPuppets.length === 0} onClick={() => setPerformance(createExamplePerformance(selectedPuppets, backgrounds))}>載入示範故事</button></div>
            )}
          </section>
        </div>
      </div>

      {aiOpen && (
        <Modal title="用外部 AI 編故事" description="複製指引到您平常使用的 AI，再把完整 JSON 貼回來。只提供角色名字與虛構點子，不要上傳孩子的照片或個人資料。" onClose={closeAi} wide>
          <div className="ai-import-content">
            <section>
              <h3>給 AI 的導演指引</h3>
              <textarea className="story-prompt" readOnly rows={12} value={promptText} aria-label="AI 導演指引" />
              <button className="button button--secondary" type="button" disabled={!promptBase} onClick={() => void copyPrompt()}>複製導演指引</button>
            </section>
            <section>
              <h3>貼上 AI 回來的 JSON</h3>
              <textarea value={importText} onChange={(event) => { setImportText(event.target.value); setImportError('') }} rows={12} placeholder="貼上完整 shadowplay-performance JSON，或選擇故事檔案。" aria-label="AI 故事 JSON" />
              <div className="ai-import-actions">
                <button className="button button--quiet" type="button" onClick={() => storyInput.current?.click()}>選擇故事檔案</button>
                <button className="button button--primary" type="button" disabled={!importText.trim()} onClick={importStory}>檢查並匯入</button>
              </div>
              {importError && <p className="message message--error" role="alert">{importError}</p>}
              <p className="editor-note">AI 內容屬於未驗證輸入。ShadowPlay 會檢查角色、場景、動作、文字與時間；志工仍須先閱讀內容是否適合孩子。</p>
            </section>
          </div>
        </Modal>
      )}
    </main>
  )
}
