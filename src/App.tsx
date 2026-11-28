import { useCallback, useEffect, useRef, useState } from 'react'
import type { LightingSettings, Puppet, PuppetAction, SceneId, StageRole, TheatreBackground, TheatreProject } from './types'
import { DEFAULT_LIGHTING, isBuiltInScene, isSceneId, SCENES } from './types'
import { loadProject, saveProject, saveProjectState } from './lib/storage'
import { createExamplePuppets } from './lib/examples'
import { clamp, fitScale, initialPosition, movePuppet } from './lib/stageMath'
import { canvasToBlob, downloadBlob, loadImage } from './lib/imageProcessing'
import { createProjectBackup, readProjectBackup } from './lib/projectBackup'
import { usePuppetAssets } from './hooks/usePuppetAssets'
import { useBackgroundAssets } from './hooks/useBackgroundAssets'
import { BackgroundDialog } from './components/BackgroundDialog'
import { ControlPanel } from './components/ControlPanel'
import { HelpDialog } from './components/HelpDialog'
import { ImportDialog } from './components/ImportDialog'
import { Modal } from './components/Modal'
import { TheatreStage, type ActionRequest } from './components/TheatreStage'
import { MagicTheatre } from './components/MagicTheatre'

type Dialog = 'import' | 'background' | 'delete-background' | 'help' | 'delete' | 'reset' | 'restore' | null
type SaveStatus = 'saved' | 'saving' | 'error'
const EMPTY_PUPPETS: Puppet[] = []
const EMPTY_BACKGROUNDS: TheatreBackground[] = []

function snapshot(project: TheatreProject): TheatreProject {
  return { ...project, puppets: project.puppets.map((puppet) => ({ ...puppet })), lighting: { ...project.lighting }, backgrounds: project.backgrounds?.map((background) => ({ ...background })) }
}

export default function App() {
  const [project, setProject] = useState<TheatreProject | null>(null)
  const projectRef = useRef<TheatreProject | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [fatalError, setFatalError] = useState('')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [historyCount, setHistoryCount] = useState(0)
  const history = useRef<TheatreProject[]>([])
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | null>(null)
  const [actionRequest, setActionRequest] = useState<ActionRequest | null>(null)
  const actionNonce = useRef(0)
  const saveGeneration = useRef(0)
  const [pendingBackup, setPendingBackup] = useState<TheatreProject | null>(null)
  const [presentation, setPresentation] = useState(false)
  const [presentationControls, setPresentationControls] = useState(true)
  const [experience, setExperience] = useState<'manual' | 'magic'>('manual')
  const [lastCreativeScene, setLastCreativeScene] = useState<SceneId>('moonlight')
  const { assets, error: assetError } = usePuppetAssets(project?.puppets ?? EMPTY_PUPPETS)
  const { images: backgroundImages, urls: backgroundUrls, error: backgroundError } = useBackgroundAssets(project?.backgrounds ?? EMPTY_BACKGROUNDS)

  const applyProject = useCallback((next: TheatreProject) => {
    projectRef.current = next
    if (!isBuiltInScene(next.scene) && next.backgrounds?.some((background) => background.id === next.scene)) setLastCreativeScene(next.scene)
    saveProjectState(next)
    setProject(next)
    const generation = ++saveGeneration.current
    setSaveStatus('saving')
    void saveProject(next)
      .then(() => {
        if (saveGeneration.current === generation) setSaveStatus('saved')
      })
      .catch(() => {
        if (saveGeneration.current === generation) setSaveStatus('error')
      })
  }, [])

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3200)
  }, [])

  const initializeExamples = useCallback(async () => {
    const puppets = await createExamplePuppets()
    applyProject({
      version: 1,
      puppets,
      selectedId: puppets[0]?.id ?? null,
      scene: 'traditional',
      lighting: { ...DEFAULT_LIGHTING },
    })
    setFatalError('')
  }, [applyProject])

  useEffect(() => {
    let active = true
    const start = async () => {
      try {
        const saved = await loadProject()
        if (!active) return
        if (saved) {
          if (saved.version !== 1 || !Array.isArray(saved.puppets) || !isSceneId(saved.scene)) throw new Error('已儲存的作品格式無法讀取。')
          const scene = isBuiltInScene(saved.scene) || saved.backgrounds?.some((background) => background.id === saved.scene) ? saved.scene : 'traditional'
          applyProject({ ...saved, scene, backgrounds: saved.backgrounds ?? [] })
        } else {
          await initializeExamples()
        }
      } catch (reason) {
        if (active) setFatalError(reason instanceof Error ? reason.message : 'ShadowPlay 無法開始，請重新整理頁面。')
      }
    }
    void start()
    return () => { active = false }
  }, [applyProject, initializeExamples])

  useEffect(() => {
    const persistLatest = () => {
      if (projectRef.current) void saveProject(projectRef.current).catch(() => {})
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') persistLatest()
    }
    window.addEventListener('pagehide', persistLatest)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('pagehide', persistLatest)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  useEffect(() => () => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
  }, [])

  const pushHistory = useCallback(() => {
    if (!projectRef.current) return
    history.current.push(snapshot(projectRef.current))
    if (history.current.length > 40) history.current.shift()
    setHistoryCount(history.current.length)
  }, [])

  const commit = useCallback((update: (current: TheatreProject) => TheatreProject) => {
    const current = projectRef.current
    if (!current) return
    pushHistory()
    applyProject(update(current))
  }, [applyProject, pushHistory])

  const transient = useCallback((update: (current: TheatreProject) => TheatreProject) => {
    const current = projectRef.current
    if (current) applyProject(update(current))
  }, [applyProject])

  const undo = useCallback(() => {
    const previous = history.current.pop()
    if (!previous) return
    applyProject(previous)
    setHistoryCount(history.current.length)
    setActionRequest(null)
    showToast('已復原上一個動作')
  }, [applyProject, showToast])

  const closeDialog = useCallback(() => setDialog(null), [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      const isEditing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if (dialog) return
      if (experience === 'manual' && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !isEditing) {
        event.preventDefault()
        undo()
      }
      if (presentation && event.key === 'Escape') {
        event.preventDefault()
        setPresentation(false)
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
      }
      if (presentation && event.key.toLowerCase() === 'h' && !isEditing) {
        setPresentationControls((value) => !value)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [dialog, experience, presentation, undo])

  useEffect(() => {
    const handleFullscreen = () => {
      if (!document.fullscreenElement) setPresentation(false)
    }
    document.addEventListener('fullscreenchange', handleFullscreen)
    return () => document.removeEventListener('fullscreenchange', handleFullscreen)
  }, [])

  const selectPuppet = (id: string) => transient((current) => ({ ...current, selectedId: id }))

  const addPuppet = async (puppet: Puppet) => {
    try {
      const image = await loadImage(puppet.processedBlob)
      const index = projectRef.current?.puppets.length ?? 0
      const position = initialPosition(index)
      const added = { ...puppet, scale: fitScale(image), x: position.x + 80, y: position.y }
      commit((current) => ({ ...current, puppets: [...current.puppets, added], selectedId: added.id }))
      setDialog(null)
      showToast(`${added.name} 已經登上舞台`)
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : '角色加入失敗，請再試一次。')
      throw reason
    }
  }

  const nudgePuppet = (id: string, changes: Partial<Pick<Puppet, 'x' | 'y' | 'scale' | 'rotation' | 'flipX'>>) => {
    const asset = assets[id]
    if (!asset) return
    commit((state) => ({
      ...state,
      puppets: state.puppets.map((puppet) => {
        if (puppet.id !== id) return puppet
        const scale = clamp(changes.scale ?? puppet.scale, 0.25, Math.max(puppet.scale, fitScale(asset.image)))
        const next = { ...puppet, ...changes, scale }
        const position = movePuppet(next, asset.image, next.x, next.y)
        return { ...next, ...position }
      }),
    }))
  }

  const updateSelected = (changes: Partial<Puppet>) => {
    if (projectRef.current?.selectedId) nudgePuppet(projectRef.current.selectedId, changes)
  }

  const completeAction = useCallback((nonce: number) => {
    setActionRequest((current) => current?.nonce === nonce ? null : current)
  }, [])

  const performAction = (type: PuppetAction) => {
    const current = projectRef.current
    const selected = current?.puppets.find((puppet) => puppet.id === current.selectedId)
    if (!selected?.visible) {
      showToast('先選一個看得見的角色')
      return
    }
    actionNonce.current += 1
    setActionRequest({ puppetId: selected.id, type, nonce: actionNonce.current })
  }

  const changeScene = (scene: SceneId) => {
    const current = projectRef.current
    if (!current) return
    const next = isBuiltInScene(scene) || current.backgrounds?.some((background) => background.id === scene) ? scene : 'moonlight'
    commit((state) => ({ ...state, scene: next }))
  }

  const changeLighting = (lighting: Partial<LightingSettings>) => {
    commit((current) => ({ ...current, lighting: { ...current.lighting, ...lighting } }))
  }

  const addBackground = (background: TheatreBackground) => {
    commit((current) => ({ ...current, backgrounds: [...(current.backgrounds ?? []), background], scene: background.id }))
    setDialog(null)
    showToast(`${background.name} 已加入舞台`)
  }

  const renameBackground = (id: SceneId, name: string) => {
    commit((current) => ({ ...current, backgrounds: current.backgrounds?.map((background) => background.id === id ? { ...background, name } : background) }))
  }

  const deleteBackground = () => {
    if (!projectRef.current || isBuiltInScene(projectRef.current.scene)) return
    const removed = projectRef.current.backgrounds?.find((background) => background.id === projectRef.current?.scene)
    commit((current) => ({ ...current, scene: 'traditional', backgrounds: current.backgrounds?.filter((background) => background.id !== current.scene) }))
    setDialog(null)
    showToast(`${removed?.name ?? '背景'} 已移除，可以按「復原」找回`)
  }

  const duplicateSelected = () => {
    const current = projectRef.current
    const selected = current?.puppets.find((puppet) => puppet.id === current.selectedId)
    if (!current || !selected) return
    const copy: Puppet = { ...selected, id: crypto.randomUUID(), name: `${selected.name} 副本`, x: selected.x + 36, y: selected.y + 18, isExample: false }
    commit((state) => ({ ...state, puppets: [...state.puppets, copy], selectedId: copy.id }))
    showToast('已複製角色，可以分別移動')
  }

  const deleteSelected = () => {
    const current = projectRef.current
    if (!current?.selectedId) return
    const index = current.puppets.findIndex((puppet) => puppet.id === current.selectedId)
    const remaining = current.puppets.filter((puppet) => puppet.id !== current.selectedId)
    commit((state) => ({ ...state, puppets: remaining, selectedId: remaining[Math.min(index, remaining.length - 1)]?.id ?? null }))
    setDialog(null)
    showToast('角色已移除，可以用「復原」找回')
  }

  const changeLayer = (direction: 'forward' | 'backward') => {
    const current = projectRef.current
    if (!current?.selectedId) return
    commit((state) => {
      const puppets = [...state.puppets]
      const index = puppets.findIndex((puppet) => puppet.id === state.selectedId)
      const nextIndex = index + (direction === 'forward' ? 1 : -1)
      if (index < 0 || nextIndex < 0 || nextIndex >= puppets.length) return state
      ;[puppets[index], puppets[nextIndex]] = [puppets[nextIndex], puppets[index]]
      return { ...state, puppets: puppets.map((puppet, layer) => ({ ...puppet, layer })) }
    })
  }

  const changeRole = (role: StageRole) => {
    commit((current) => ({ ...current, puppets: current.puppets.map((puppet) => puppet.id === current.selectedId ? { ...puppet, role, layer: undefined } : puppet) }))
  }

  const resetPositions = () => {
    commit((current) => ({
      ...current,
      puppets: current.puppets.map((puppet, index) => ({ ...puppet, ...initialPosition(index), rotation: 0, flipX: false })),
    }))
    setDialog(null)
    showToast('所有角色已回到舞台中間')
  }

  const restoreExamples = async () => {
    try {
      const examples = await createExamplePuppets()
      const current = projectRef.current
      if (!current) return
      const missing = examples.filter((example) => !current.puppets.some((puppet) => puppet.id === example.id))
      if (missing.length === 0) {
        showToast('示範角色都已經在舞台上了')
        return
      }
      commit((state) => ({ ...state, puppets: [...state.puppets, ...missing], selectedId: missing[0].id }))
      showToast('已補回示範角色')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : '示範角色載入失敗。')
    }
  }

  const exportProject = async () => {
    const current = projectRef.current
    if (!current) return
    try {
      const backup = await createProjectBackup(current)
      downloadBlob(backup, `ShadowPlay-作品-${new Date().toISOString().slice(0, 10)}.json`)
      showToast('整份作品已備份，包含角色、原圖、去背結果與自訂背景')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : '作品備份失敗。')
    }
  }

  const restoreBackup = async (file: File) => {
    try {
      setPendingBackup(await readProjectBackup(file))
      setDialog('restore')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : '備份還原失敗。')
    }
  }

  const confirmRestore = () => {
    if (!pendingBackup) return
    pushHistory()
    applyProject(pendingBackup)
    setPendingBackup(null)
    setDialog(null)
    setActionRequest(null)
    showToast('備份已還原，可以先按「復原」回到先前舞台')
  }

  const downloadProcessed = async () => {
    const current = projectRef.current
    const puppet = current?.puppets.find((item) => item.id === current.selectedId)
    if (!puppet) return
    try {
      const image = await loadImage(puppet.processedBlob)
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      canvas.getContext('2d')!.drawImage(image, 0, 0)
      downloadBlob(await canvasToBlob(canvas), `${puppet.name}-去背.png`)
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : '去背 PNG 下載失敗。')
    }
  }

  const enterPresentation = () => {
    const current = projectRef.current
    const visible = current?.puppets.filter((puppet) => puppet.visible) ?? []
    if (visible.length === 0) {
      showToast('先讓至少一個角色顯示在舞台上')
      return
    }
    if (current && !visible.some((puppet) => puppet.id === current.selectedId)) {
      transient((state) => ({ ...state, selectedId: visible[0].id }))
    }
    setPresentationControls(true)
    setPresentation(true)
    if (document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => {})
    }
  }

  const exitPresentation = () => {
    setPresentation(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }

  if (!project && !fatalError) {
    return (
      <main className="startup-screen">
        <div className="startup-brand"><span>影</span><h1>ShadowPlay</h1><p>皮影小戲台</p></div>
        <p className="startup-status" role="status">正在準備戲台與本機作品…</p>
      </main>
    )
  }

  if (!project) {
    return (
      <main className="startup-screen">
        <div className="startup-brand"><span>影</span><h1>ShadowPlay</h1><p>皮影小戲台</p></div>
        <p className="message message--error" role="alert">{fatalError}</p>
        <div className="startup-actions">
          <button className="button button--secondary" type="button" onClick={() => window.location.reload()}>重新載入</button>
          <button className="button button--primary" type="button" onClick={() => void initializeExamples()}>使用示範角色開始</button>
        </div>
      </main>
    )
  }

  const selected = project.puppets.find((puppet) => puppet.id === project.selectedId) ?? null
  const currentBackground = project.backgrounds?.find((background) => background.id === project.scene)
  const currentScene = SCENES.find((scene) => scene.id === project.scene) ?? {
    id: project.scene,
    name: currentBackground?.name ?? '自訂幕景',
    shortName: '自訂幕景',
    description: '孩子準備的本機背景圖片',
  }
  const visiblePuppets = project.puppets.filter((puppet) => puppet.visible)

  if (experience === 'magic') {
    return (
      <MagicTheatre
        project={project}
        assets={assets}
        assetError={assetError || backgroundError}
        backgroundImages={backgroundImages}
        onBack={() => setExperience('manual')}
        onAdd={() => {
          setExperience('manual')
          setDialog('import')
        }}
      />
    )
  }

  if (presentation) {
    return (
      <main className="presentation-mode">
        <div className="presentation-topbar">
          <div><strong>演出中</strong><span>{currentScene.name}</span></div>
          <div>
            <button className="button button--quiet" type="button" aria-pressed={!presentationControls} onClick={() => setPresentationControls((value) => !value)}>{presentationControls ? '專心看戲' : '顯示控制'}</button>
            <button className="button button--secondary" type="button" onClick={exitPresentation}>離開演出</button>
          </div>
        </div>
        <TheatreStage
          puppets={project.puppets}
          assets={assets}
          assetError={assetError}
          selectedId={project.selectedId}
          scene={project.scene}
          lighting={project.lighting}
          backgroundImages={backgroundImages}
          actionRequest={actionRequest}
          onActionComplete={completeAction}
          onSelect={selectPuppet}
          onDragStart={pushHistory}
          onDragEnd={() => {}}
          onMove={(id, x, y) => transient((current) => ({ ...current, puppets: current.puppets.map((puppet) => puppet.id === id ? { ...puppet, x, y } : puppet) }))}
          onNudge={nudgePuppet}
          onAction={performAction}
          onAdd={() => setDialog('import')}
        />
        {presentationControls && (
          <div className="presentation-controls" aria-label="演出控制">
            <label>
              <span>選角色</span>
              <select value={project.selectedId ?? ''} onChange={(event) => selectPuppet(event.target.value)}>
                {visiblePuppets.map((puppet) => <option key={puppet.id} value={puppet.id}>{puppet.name}</option>)}
              </select>
            </label>
            <button className="button button--accent" type="button" disabled={!selected} onClick={() => performAction('jump')}>跳一下</button>
            <button className="button button--accent" type="button" disabled={!selected} onClick={() => performAction('wiggle')}>搖一搖</button>
            <button className="button button--secondary" type="button" aria-pressed={project.lighting.silhouette} onClick={() => changeLighting({ silhouette: !project.lighting.silhouette })}>{project.lighting.silhouette ? '恢復彩色' : '變成剪影'}</button>
            <label className="presentation-light">
              <span>燈光</span>
              <input type="range" min="35" max="100" value={project.lighting.intensity} onChange={(event) => changeLighting({ intensity: Number(event.target.value) })} />
            </label>
          </div>
        )}
        <p className="presentation-hint">直接拖動角色表演 · Esc 離開</p>
        {assetError && <p className="presentation-hint" role="alert">{assetError}</p>}
        {toast && <div className="toast" role="status">{toast}</div>}
      </main>
    )
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand" aria-label="ShadowPlay 皮影小戲台">
          <span className="brand-seal" aria-hidden="true">影</span>
          <div><strong>ShadowPlay</strong><span>皮影小戲台</span></div>
        </div>
        <nav className="mode-switch" aria-label="切換演出風格">
          <button type="button" className={project.scene === 'traditional' ? 'is-active' : ''} aria-pressed={project.scene === 'traditional'} onClick={() => changeScene('traditional')}>皮影戲</button>
          <button type="button" className={project.scene !== 'traditional' ? 'is-active' : ''} aria-pressed={project.scene !== 'traditional'} onClick={() => changeScene(lastCreativeScene)}>奇想世界</button>
          <button type="button" onClick={() => {
            setPresentation(false)
            setExperience('magic')
          }}>AI 魔法劇場</button>
        </nav>
        <div className="header-actions">
          <button className="button button--quiet" type="button" onClick={undo} disabled={historyCount === 0}>復原</button>
          <button className="button button--quiet" type="button" onClick={() => setDialog('help')}>操作說明</button>
          <button className="button button--primary" type="button" onClick={enterPresentation}>開始演出</button>
        </div>
      </header>

      {(assetError || backgroundError) && <div className="app-alert" role="alert"><span>{assetError || backgroundError}</span><button className="text-button" type="button" onClick={() => window.location.reload()}>重新載入素材</button></div>}
      {saveStatus === 'error' && <div className="app-alert" role="alert"><span>作品暫時無法儲存，請勿關閉頁面。可先下載原圖保留。</span><button className="text-button" type="button" onClick={() => {
        saveProject(project).then(() => { setSaveStatus('saved'); showToast('作品已儲存') }).catch(() => showToast('仍未儲存成功，請檢查瀏覽器空間'))
      }}>再試一次</button></div>}

      <div className="app-layout">
        <ControlPanel
          puppets={project.puppets}
          assets={assets}
          selectedId={project.selectedId}
          scene={project.scene}
          lighting={project.lighting}
          backgrounds={project.backgrounds ?? []}
          backgroundUrls={backgroundUrls}
          onSelect={selectPuppet}
          onAdd={() => setDialog('import')}
          onRename={(id, name) => commit((current) => ({ ...current, puppets: current.puppets.map((puppet) => puppet.id === id ? { ...puppet, name } : puppet) }))}
          onVisibility={(id) => commit((current) => ({ ...current, puppets: current.puppets.map((puppet) => puppet.id === id ? { ...puppet, visible: !puppet.visible } : puppet) }))}
          onScale={(scale) => updateSelected({ scale })}
          onRotate={(amount) => updateSelected({ rotation: (selected?.rotation ?? 0) + amount })}
          onFlip={() => updateSelected({ flipX: !selected?.flipX })}
          onLayer={changeLayer}
          onRole={changeRole}
          onDuplicate={duplicateSelected}
          onDelete={() => setDialog('delete')}
          onDownloadOriginal={() => {
            if (!selected) return
            const extension = selected.originalBlob.type === 'image/jpeg' ? 'jpg' : selected.originalBlob.type === 'image/webp' ? 'webp' : selected.originalBlob.type === 'image/svg+xml' ? 'svg' : 'png'
            downloadBlob(selected.originalBlob, `${selected.name}-原圖.${extension}`)
          }}
          onDownloadProcessed={() => void downloadProcessed()}
          onExportProject={() => void exportProject()}
          onRestoreBackup={(file) => void restoreBackup(file)}
          onRestoreExamples={() => void restoreExamples()}
          onScene={changeScene}
          onAddBackground={() => setDialog('background')}
          onRenameBackground={renameBackground}
          onDeleteBackground={() => setDialog('delete-background')}
          onLighting={changeLighting}
          onResetPositions={() => setDialog('reset')}
          onAction={performAction}
        />

        <main className="theatre-workspace">
          <div className="stage-heading">
            <div><h1>{currentScene.name}</h1><p>{currentScene.description}</p></div>
            <span className={`save-status save-status--${saveStatus}`} role="status">{saveStatus === 'saving' ? '正在儲存…' : saveStatus === 'saved' ? '作品已存在這台電腦' : '儲存需要處理'}</span>
          </div>
          <TheatreStage
            puppets={project.puppets}
            assets={assets}
            assetError={assetError}
            selectedId={project.selectedId}
            scene={project.scene}
            lighting={project.lighting}
            backgroundImages={backgroundImages}
            actionRequest={actionRequest}
            onActionComplete={completeAction}
            onSelect={selectPuppet}
            onDragStart={pushHistory}
            onDragEnd={() => {}}
            onMove={(id, x, y) => transient((current) => ({ ...current, puppets: current.puppets.map((puppet) => puppet.id === id ? { ...puppet, x, y } : puppet) }))}
            onNudge={nudgePuppet}
            onAction={performAction}
            onAdd={() => setDialog('import')}
          />
          <div className="stage-bottom-bar">
            <div className="selected-caption">
              <span>現在表演</span>
              <strong>{selected?.name ?? '還沒有選取角色'}</strong>
            </div>
            <div className="quick-actions">
              <button className="button button--accent" type="button" disabled={!selected?.visible} onClick={() => performAction('jump')}>跳一下</button>
              <button className="button button--accent" type="button" disabled={!selected?.visible} onClick={() => performAction('wiggle')}>搖一搖</button>
            </div>
          </div>
          <p className="stage-instructions">拖動角色就能演戲。多選幾個角色，讓牠們一起動起來。</p>
        </main>
      </div>

      <footer className="app-footer"><span>影在光後，故事在孩子手中。</span><span>所有作品只留在這台電腦，不需要網路。</span></footer>

      {dialog === 'import' && <ImportDialog onClose={closeDialog} onAdd={(puppet) => void addPuppet(puppet)} />}
      {dialog === 'background' && <BackgroundDialog onClose={closeDialog} onAdd={addBackground} />}
      {dialog === 'delete-background' && (
        <Modal title="移除這個背景？" description={`「${currentBackground?.name ?? '自訂背景'}」會從舞台與備份中移除。`} onClose={closeDialog}>
          <p className="dialog-copy">若故事曾使用這個背景，之後需要重新選一個場景。按「復原」可以找回。</p>
          <div className="modal-footer">
            <button className="button button--secondary" type="button" onClick={closeDialog}>先留著</button>
            <button className="button button--danger" type="button" onClick={deleteBackground}>移除背景</button>
          </div>
        </Modal>
      )}
      {dialog === 'help' && <HelpDialog onClose={closeDialog} />}
      {dialog === 'delete' && (
        <Modal title="移除這個角色？" description={selected ? `「${selected.name}」會從舞台消失，原始照片也會一起移除。` : undefined} onClose={closeDialog}>
          <p className="dialog-copy">別擔心，按「復原」或 Ctrl / ⌘ + Z 就能找回。</p>
          <div className="modal-footer">
            <button className="button button--secondary" type="button" onClick={closeDialog}>先留著</button>
            <button className="button button--danger" type="button" onClick={deleteSelected}>移除角色</button>
          </div>
        </Modal>
      )}
      {dialog === 'reset' && (
        <Modal title="讓所有角色回到中間？" description="作品、名字和去背結果都會保留，只會調整位置與方向。" onClose={closeDialog}>
          <div className="modal-footer">
            <button className="button button--secondary" type="button" onClick={closeDialog}>取消</button>
            <button className="button button--primary" type="button" onClick={resetPositions}>回到中間</button>
          </div>
        </Modal>
      )}
      {dialog === 'restore' && (
        <Modal title="用這份備份取代現在舞台？" description={`備份中有 ${pendingBackup?.puppets.length ?? 0} 個角色。目前舞台會被取代，還原後仍可按「復原」回到這裡。`} onClose={closeDialog}>
          <div className="modal-footer">
            <button className="button button--secondary" type="button" onClick={closeDialog}>取消</button>
            <button className="button button--primary" type="button" onClick={confirmRestore}>還原這份備份</button>
          </div>
        </Modal>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
