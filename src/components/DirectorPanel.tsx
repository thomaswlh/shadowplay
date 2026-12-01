import { useEffect, useMemo, useRef, useState } from 'react'
import type { Performance } from '../lib/performance'
import type { Puppet, PuppetAsset, TheatreProject } from '../types'
import { getDirectorStatus, type DirectorAssetMetadata, type DirectorStatus } from '../lib/director'
import { DirectorRunner, type DirectorSnapshot } from '../lib/directorSession'

interface DirectorPanelProps {
  project: TheatreProject
  assets: Record<string, PuppetAsset>
  backgroundImages: Record<string, HTMLImageElement>
  availablePuppets: Puppet[]
  idea: string
  performance: Performance | null
  onApply: (performance: Performance) => void
}

const initialSnapshot: DirectorSnapshot = {
  phase: 'idle', progressLabel: '尚未開始', response: null, candidate: null,
  frames: [], finish: null, error: '', errorCode: '', canRetry: false,
}

const sceneNames = { traditional: '傳統戲台', moonlight: '月夜山林', storybook: '紙上奇遇' }
const busyPhases = new Set(['starting', 'working', 'rendering'])

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

export function DirectorPanel({ project, assets, backgroundImages, availablePuppets, idea, performance, onApply }: DirectorPanelProps) {
  const [status, setStatus] = useState<DirectorStatus | null>(null)
  const [statusError, setStatusError] = useState('')
  const [consent, setConsent] = useState(false)
  const [mode, setMode] = useState<'new' | 'revise'>('new')
  const [revisionRequest, setRevisionRequest] = useState('')
  const [snapshot, setSnapshot] = useState<DirectorSnapshot>(initialSnapshot)
  const runner = useRef<DirectorRunner | null>(null)
  const reducedMotion = useReducedMotion()
  const backgrounds = project.backgrounds ?? []
  const busy = busyPhases.has(snapshot.phase)

  useEffect(() => {
    const controller = new AbortController()
    getDirectorStatus(controller.signal).then(setStatus).catch((reason: unknown) => {
      if (!controller.signal.aborted) setStatusError(reason instanceof Error ? reason.message : '無法確認導演服務狀態。')
    })
    return () => controller.abort()
  }, [])

  useEffect(() => () => runner.current?.dispose(), [])

  const assetMetadata = useMemo<DirectorAssetMetadata[]>(() => availablePuppets.flatMap((puppet) => {
    const asset = assets[puppet.id]
    if (!asset) return []
    const width = asset.image.naturalWidth
    const height = asset.image.naturalHeight
    return [{ id: puppet.id, name: puppet.name, role: puppet.role ?? 'character', width, height, aspectRatio: height > 0 ? width / height : 1 }]
  }), [assets, availablePuppets])

  const start = () => {
    if (!consent || !status?.configured || !assetMetadata.length || busy) return
    const nextRunner = new DirectorRunner({
      request: {
        idea: idea.trim() || '從孩子的角色出發，創作一段溫柔、有趣且適合 6 到 12 歲孩子的冒險。',
        ...(mode === 'revise' && performance ? {
          revisionRequest: revisionRequest.trim() || '保留原故事完整內容，改善節奏與舞台可見性，並延續結尾。',
          currentPerformance: performance,
        } : {}),
        assets: assetMetadata,
        scenes: [
          ...Object.entries(sceneNames).map(([id, name]) => ({ id, name })),
          ...backgrounds.map((background) => ({ id: background.id, name: background.name })),
        ],
      },
      toolContext: {
        project, assets, backgroundImages, availablePuppets,
        allowArtworkTransmission: consent,
        reducedMotion,
      },
      onChange: setSnapshot,
    })
    runner.current?.dispose()
    runner.current = nextRunner
    void nextRunner.start()
  }

  return (
    <section className="director-panel" aria-labelledby="director-title">
      <div className="director-heading">
        <div><span>安全工具迴圈</span><h2 id="director-title">AI 導演工作台</h2></div>
        <span className="director-model">{status?.configured ? status.model : '尚未設定'}</span>
      </div>
      <p className="director-intro">導演會先寫故事，再用真正的 ShadowPlay 舞台渲染關鍵格；看過像素後才能修改、重渲染與完成。結果只進入目前劇場，不會自動保存。</p>

      <div className="director-status" role="status">
        {statusError ? `服務狀態：${statusError}` : status?.configured
          ? `服務已設定 · 每階段最多 ${status.maxTurns} 回合 · 預算 $${status.budgetUsd.toFixed(2)}`
          : '正在確認導演服務…'}
      </div>

      <fieldset className="director-mode" disabled={busy}>
        <legend>導演工作</legend>
        <label><input type="radio" name="director-mode" value="new" checked={mode === 'new'} onChange={() => setMode('new')} />新故事</label>
        <label><input type="radio" name="director-mode" value="revise" checked={mode === 'revise'} disabled={!performance} onChange={() => setMode('revise')} />修改或延續目前故事</label>
      </fieldset>
      {mode === 'revise' && (
        <label className="director-revision"><span>修改或延續要求</span><textarea value={revisionRequest} onChange={(event) => setRevisionRequest(event.target.value)} rows={3} placeholder="例如：保留全部台詞，把結尾改成大家約定再見面。" /></label>
      )}

      <label className="director-consent">
        <input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} />
        <span>我授權將本次已選角色的去背圖片與舞台關鍵格傳送給 DeepSeek 供 AI 導演檢視。圖片會縮小並重新編碼，不傳送原始照片；已確認沒有不應外傳的兒童照片、個人資料或機密內容。</span>
      </label>

      <div className="director-actions">
        {busy
          ? <button className="button button--danger" type="button" onClick={() => runner.current?.cancel()}>取消導演工作</button>
          : <button className="button button--primary" type="button" disabled={!consent || !status?.configured || assetMetadata.length === 0 || status.remainingBudgetUsd <= 0} onClick={start}>開始 AI 導演</button>}
        {snapshot.canRetry && <button className="button button--secondary" type="button" onClick={() => void runner.current?.retry()}>重試導演回合</button>}
      </div>

      <div className="director-live-status" role="status" aria-live="polite">{snapshot.progressLabel}</div>
      {snapshot.error && <div className="director-error message message--error" role="alert">{snapshot.error}</div>}
      {snapshot.response && (
        <div className="director-usage">
          <span>已請求 {snapshot.response.usage.requests} 次</span>
          <span>輸入 {snapshot.response.usage.promptTokens.toLocaleString()} tokens</span>
          <span>輸出 {snapshot.response.usage.completionTokens.toLocaleString()} tokens</span>
          <span>費用 ${snapshot.response.usage.costUsd.toFixed(4)}{snapshot.response.usage.costEstimated ? '（估計）' : ''}</span>
          <span>剩餘預算 ${snapshot.response.budgetRemainingUsd.toFixed(4)}</span>
          {snapshot.response.omittedImageCount > 0 && <span>已省略 {snapshot.response.omittedImageCount} 張較舊關鍵格以控制上下文</span>}
        </div>
      )}

      {snapshot.frames.length > 0 && (
        <div className="director-feedback">
          <h3>導演實際看過的舞台</h3>
          <div className="director-frames">
            {snapshot.frames.map((frame) => (
              <figure key={`${frame.sample.timeMs}-${frame.sample.cueIndex}`}>
                <img src={frame.dataUrl} alt={`導演關鍵格，第 ${frame.sample.cueIndex + 1} 段，${Math.round(frame.sample.timeMs / 100) / 10} 秒`} />
                <figcaption>第 {frame.sample.cueIndex + 1} 段 · {Math.round(frame.sample.timeMs / 100) / 10} 秒 · 可見角色 {frame.diagnostics.visibleCount} · {frame.diagnostics.actors.filter((actor) => actor.clipped).length} 個遭裁切</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      {snapshot.finish && snapshot.candidate && (
        <div className="director-result">
          <h3>{snapshot.candidate.title}</h3>
          <h4>導演檢視結果</h4>
          <dl className="director-review">
            <div><dt>故事總結</dt><dd>{snapshot.finish.summary}</dd></div>
            <div><dt>敘事連貫</dt><dd>{snapshot.finish.narrativeReview}</dd></div>
            <div><dt>實際視覺檢視</dt><dd>{snapshot.finish.visualReview}</dd></div>
            <div><dt>仍需注意</dt><dd>{snapshot.finish.remainingConcerns}</dd></div>
          </dl>
          <button className="button button--accent button--large" type="button" disabled={snapshot.phase !== 'complete'} onClick={() => onApply(snapshot.candidate!)}>套用導演結果</button>
          <p className="editor-note">套用後仍可在下方逐句修改、檢查與演出；已保存舞台不會因此改變。</p>
        </div>
      )}
    </section>
  )
}
