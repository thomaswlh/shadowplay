import { useEffect, useRef, useState } from 'react'
import type { LightingSettings, Puppet, PuppetAction, PuppetAsset, SceneId, StageRole, TheatreBackground } from '../types'
import { SCENES } from '../types'
import { fitScale } from '../lib/stageMath'

interface ControlPanelProps {
  puppets: Puppet[]
  assets: Record<string, PuppetAsset>
  selectedId: string | null
  scene: SceneId
  lighting: LightingSettings
  backgrounds: TheatreBackground[]
  backgroundUrls: Record<string, string>
  onSelect: (id: string) => void
  onAdd: () => void
  onRename: (id: string, name: string) => void
  onVisibility: (id: string) => void
  onScale: (scale: number) => void
  onRotate: (amount: number) => void
  onFlip: () => void
  onLayer: (direction: 'forward' | 'backward') => void
  onRole: (role: StageRole) => void
  onDuplicate: () => void
  onDelete: () => void
  onDownloadOriginal: () => void
  onDownloadProcessed: () => void
  onExportProject: () => void
  onRestoreBackup: (file: File) => void
  onRestoreExamples: () => void
  onScene: (scene: SceneId) => void
  onAddBackground: () => void
  onRenameBackground: (id: SceneId, name: string) => void
  onDeleteBackground: () => void
  onLighting: (lighting: Partial<LightingSettings>) => void
  onResetPositions: () => void
  onAction: (action: PuppetAction) => void
}

export function ControlPanel(props: ControlPanelProps) {
  const {
    puppets, assets, selectedId, scene, lighting, backgrounds, backgroundUrls, onSelect, onAdd, onRename,
    onVisibility, onScale, onRotate, onFlip, onLayer, onRole, onDuplicate, onDelete,
    onDownloadOriginal, onDownloadProcessed, onExportProject, onRestoreBackup,
    onRestoreExamples, onScene, onAddBackground, onRenameBackground, onDeleteBackground, onLighting, onResetPositions, onAction,
  } = props
  const backupInput = useRef<HTMLInputElement>(null)
  const selected = puppets.find((puppet) => puppet.id === selectedId) ?? null
  const [nameDraft, setNameDraft] = useState(selected?.name ?? '')
  const selectedBackground = backgrounds.find((background) => background.id === scene)
  const [backgroundName, setBackgroundName] = useState(selectedBackground?.name ?? '')

  useEffect(() => setNameDraft(selected?.name ?? ''), [selected?.id, selected?.name])
  useEffect(() => setBackgroundName(selectedBackground?.name ?? ''), [selectedBackground?.id, selectedBackground?.name])

  const commitName = () => {
    const name = nameDraft.trim()
    if (selected && name && name !== selected.name) onRename(selected.id, name)
    else setNameDraft(selected?.name ?? '')
  }

  return (
    <aside className="control-panel" aria-label="演出準備">
      <section className="panel-section puppet-section" aria-labelledby="puppet-heading">
        <div className="section-heading">
          <h2 id="puppet-heading">戲偶</h2>
          <button className="button button--primary button--small" type="button" onClick={onAdd}>加入作品</button>
        </div>

        {puppets.length === 0 ? (
          <div className="panel-empty">
            <strong>還沒有戲偶</strong>
            <span>加入孩子親手做的角色，或先補回示範角色。</span>
            <button className="button button--secondary" type="button" onClick={onRestoreExamples}>補回示範角色</button>
          </div>
        ) : (
          <div className="puppet-list" role="list" aria-label="舞台上的戲偶">
            {puppets.map((puppet, index) => (
              <div key={puppet.id} className={`puppet-row${puppet.id === selectedId ? ' is-selected' : ''}${!puppet.visible ? ' is-hidden' : ''}`} role="listitem">
                <button className="puppet-select" type="button" aria-pressed={puppet.id === selectedId} onClick={() => onSelect(puppet.id)}>
                  {assets[puppet.id] ? <img src={assets[puppet.id].url} alt="" /> : <span className="thumbnail-placeholder">影</span>}
                  <span>{puppet.name}</span>
                  <small>{puppet.visible ? `第 ${index + 1} 層` : '已隱藏'}</small>
                </button>
                <button className="visibility-button" type="button" aria-label={`${puppet.visible ? '隱藏' : '顯示'}${puppet.name}`} aria-pressed={!puppet.visible} onClick={() => onVisibility(puppet.id)}>
                  {puppet.visible ? '隱藏' : '顯示'}
                </button>
              </div>
            ))}
          </div>
        )}

        {selected && (
          <div className="selected-controls">
            <label className="name-field">
              <span>角色名字</span>
              <input value={nameDraft} maxLength={24} onChange={(event) => setNameDraft(event.target.value)} onBlur={commitName} onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }} />
            </label>
            <label className="name-field">
              <span>演出用途</span>
              <select value={selected.role ?? 'character'} onChange={(event) => onRole(event.target.value as StageRole)}>
                <option value="character">角色（可說話、可移動）</option>
                <option value="prop">道具（可互動、可移動）</option>
                <option value="scenery">布景（通常留在後層）</option>
              </select>
            </label>
            <p className="editor-note">用途只提供魔法劇場的建議深度，不會限制手動演出或故事指令。</p>
            <label className="range-field">
              <span>大小</span>
              <input type="range" min="0.25" max={selected && assets[selected.id] ? Math.max(selected.scale, fitScale(assets[selected.id].image)) : 1.55} step="0.01" value={selected.scale} onChange={(event) => onScale(Number(event.target.value))} />
              <output>{Math.round(selected.scale * 100)}%</output>
            </label>
            <div className="button-grid">
              <button className="button button--secondary" type="button" onClick={() => onRotate(-10)}>向左轉</button>
              <button className="button button--secondary" type="button" onClick={() => onRotate(10)}>向右轉</button>
              <button className="button button--secondary" type="button" onClick={onFlip}>翻面</button>
              <button className="button button--secondary" type="button" onClick={onDuplicate}>複製角色</button>
              <button className="button button--quiet" type="button" onClick={() => onLayer('backward')}>往後一層</button>
              <button className="button button--quiet" type="button" onClick={() => onLayer('forward')}>往前一層</button>
            </div>
            <div className="selected-actions">
              <button className="button button--accent" type="button" onClick={() => onAction('jump')}>跳一下</button>
              <button className="button button--accent" type="button" onClick={() => onAction('wiggle')}>搖一搖</button>
            </div>
            <div className="utility-actions">
              <button className="text-button" type="button" onClick={onDownloadOriginal}>下載原圖</button>
              <button className="text-button" type="button" onClick={onDownloadProcessed}>下載去背 PNG</button>
              <button className="text-button text-button--danger" type="button" onClick={onDelete}>移除角色</button>
            </div>
          </div>
        )}
        {puppets.length > 0 && <button className="text-button restore-examples" type="button" onClick={onRestoreExamples}>補回示範角色</button>}
      </section>

      <section className="panel-section lighting-section" aria-labelledby="stage-settings-heading">
        <h2 id="stage-settings-heading">舞台設定</h2>
        <div className="scene-options" aria-label="選擇場景">
          {SCENES.map((item) => (
            <button key={item.id} className={`scene-option${scene === item.id ? ' is-selected' : ''}`} type="button" aria-pressed={scene === item.id} onClick={() => onScene(item.id)}>
              <span className={`scene-swatch scene-swatch--${item.id}`} aria-hidden="true" />
              <span><strong>{item.name}</strong><small>{item.description}</small></span>
            </button>
          ))}
        </div>

        {backgrounds.length > 0 && (
          <div className="custom-backgrounds" role="group" aria-label="自訂背景">
            {backgrounds.map((background) => (
              <button key={background.id} className={`scene-option scene-option--custom${scene === background.id ? ' is-selected' : ''}`} type="button" aria-pressed={scene === background.id} onClick={() => onScene(background.id)}>
                {backgroundUrls[background.id] ? <img src={backgroundUrls[background.id]} alt="" /> : <span className="thumbnail-placeholder">景</span>}
                <span><strong>{background.name}</strong><small>本機自訂背景</small></span>
              </button>
            ))}
          </div>
        )}
        <button className="button button--secondary button--small add-background-button" type="button" onClick={onAddBackground}>加入自訂背景</button>
        {selectedBackground && (
          <div className="background-management">
            <label className="name-field"><span>背景名字</span><input value={backgroundName} maxLength={40} onChange={(event) => setBackgroundName(event.target.value)} onBlur={() => {
              const name = backgroundName.trim()
              if (name && name !== selectedBackground.name) onRenameBackground(selectedBackground.id, name)
              else setBackgroundName(selectedBackground.name)
            }} /></label>
            <button className="text-button text-button--danger" type="button" onClick={onDeleteBackground}>移除這個背景</button>
          </div>
        )}

        <div className="segmented-control lighting-mode" aria-label="角色色彩">
          <button type="button" className={!lighting.silhouette ? 'is-active' : ''} aria-pressed={!lighting.silhouette} onClick={() => onLighting({ silhouette: false })}>彩色皮影</button>
          <button type="button" className={lighting.silhouette ? 'is-active' : ''} aria-pressed={lighting.silhouette} onClick={() => onLighting({ silhouette: true })}>黑色剪影</button>
        </div>

        <label className="range-field">
          <span>燈光亮度</span>
          <input type="range" min="35" max="100" value={lighting.intensity} onChange={(event) => onLighting({ intensity: Number(event.target.value) })} />
          <output>{lighting.intensity}%</output>
        </label>
        <label className="range-field">
          <span>影子柔和度</span>
          <input type="range" min="0" max="100" value={lighting.softness} onChange={(event) => onLighting({ softness: Number(event.target.value) })} />
          <output>{lighting.softness}%</output>
        </label>
        <button className="button button--quiet reset-position-button" type="button" onClick={onResetPositions}>角色回到中間</button>
        <div className="backup-actions" aria-label="作品備份">
          <button className="button button--secondary button--small" type="button" onClick={onExportProject}>備份整份作品</button>
          <button className="button button--quiet button--small" type="button" onClick={() => backupInput.current?.click()}>還原備份</button>
          <input ref={backupInput} type="file" accept=".json,application/json" hidden onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onRestoreBackup(file)
            event.currentTarget.value = ''
          }} />
        </div>
      </section>
    </aside>
  )
}
