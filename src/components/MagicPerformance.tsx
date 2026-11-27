import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PuppetAsset, TheatreProject } from '../types'
import { performanceDuration, type Performance } from '../lib/performance'
import { actionFrameForCue, applyPerformanceCue, createPerformanceProject, subtitleForCue } from '../lib/performancePlayback'
import { useNarrator } from '../hooks/useNarrator'
import { TheatreStage, type ActionFrame } from './TheatreStage'

interface MagicPerformanceProps {
  performance: Performance
  project: TheatreProject
  assets: Record<string, PuppetAsset>
  assetError: string
  onExit: () => void
}

type PlaybackStatus = 'ready' | 'playing' | 'paused' | 'ended'

const noop = () => {}

export function MagicPerformance({ performance, project, assets, assetError, onExit }: MagicPerformanceProps) {
  const initialProject = useMemo(() => createPerformanceProject(performance, project), [performance, project])
  const [stage, setStage] = useState(initialProject)
  const stageRef = useRef(initialProject)
  const [status, setStatus] = useState<PlaybackStatus>('ready')
  const statusRef = useRef<PlaybackStatus>('ready')
  const [cueIndex, setCueIndex] = useState(0)
  const cueIndexRef = useRef(0)
  const cueElapsed = useRef(0)
  const cueBase = useRef(initialProject)
  const lastTimestamp = useRef<number | null>(null)
  const animationFrame = useRef(0)
  const [actionFrame, setActionFrame] = useState<ActionFrame | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [announcement, setAnnouncement] = useState('故事已準備好。')
  const containerRef = useRef<HTMLElement>(null)
  const startButtonRef = useRef<HTMLButtonElement>(null)
  const replayButtonRef = useRef<HTMLButtonElement>(null)
  const tickRef = useRef<(timestamp: number) => void>(noop)
  const narrator = useNarrator()
  const { speak, cancel, pause: pauseNarration, resume: resumeNarration } = narrator
  const cues = performance.cues
  const totalDuration = performanceDuration(performance)
  const currentCue = cues[cueIndex]
  const subtitle = status === 'ended' ? { speaker: '', text: '' } : subtitleForCue(currentCue, performance.cast)
  const updateStatus = useCallback((next: PlaybackStatus) => {
    statusRef.current = next
    setStatus(next)
    setAnnouncement({ ready: '故事已準備好。', playing: '故事開始播放。', paused: '故事已暫停。', ended: '故事已結束。' }[next])
  }, [])

  const updateStage = useCallback((next: TheatreProject) => {
    stageRef.current = next
    setStage(next)
  }, [])

  const beginCue = useCallback((index: number) => {
    if (index >= cues.length) {
      cueElapsed.current = 0
      setCueIndex(cues.length - 1)
      setActionFrame(null)
      cancel()
      updateStatus('ended')
      return
    }
    cueIndexRef.current = index
    cueElapsed.current = 0
    lastTimestamp.current = null
    cueBase.current = stageRef.current
    setCueIndex(index)
    const cue = cues[index]
    updateStage(applyPerformanceCue(cueBase.current, cue, 0, assets, reducedMotion))
    if (cue.kind === 'say' || cue.kind === 'narrate') speak(cue.text)
  }, [assets, cues, speak, cancel, reducedMotion, updateStage, updateStatus])

  const tick = useCallback((timestamp: number) => {
    if (statusRef.current !== 'playing') return
    if (lastTimestamp.current === null) lastTimestamp.current = timestamp
    const delta = Math.min(0.12, (timestamp - lastTimestamp.current) / 1000)
    lastTimestamp.current = timestamp
    const cue = cues[cueIndexRef.current]
    cueElapsed.current = Math.min(cue.duration, cueElapsed.current + delta)
    const progress = cueElapsed.current / cue.duration
    updateStage(applyPerformanceCue(cueBase.current, cue, progress, assets, reducedMotion))
    setActionFrame(actionFrameForCue(cue, progress, reducedMotion))
    setElapsed(cues.slice(0, cueIndexRef.current).reduce((sum, entry) => sum + entry.duration, 0) + cueElapsed.current)
    if (progress >= 1) {
      updateStage(applyPerformanceCue(cueBase.current, cue, 1, assets, reducedMotion))
      beginCue(cueIndexRef.current + 1)
      if (statusRef.current === 'playing') animationFrame.current = requestAnimationFrame((time) => tickRef.current(time))
    } else {
      animationFrame.current = requestAnimationFrame((time) => tickRef.current(time))
    }
  }, [assets, beginCue, cues, reducedMotion, updateStage])
  tickRef.current = tick

  const play = useCallback(() => {
    if (statusRef.current === 'ended') {
      cancel()
      updateStage(initialProject)
      setElapsed(0)
      beginCue(0)
    } else if (statusRef.current === 'paused') {
      resumeNarration()
    }
    updateStatus('playing')
    lastTimestamp.current = null
    cancelAnimationFrame(animationFrame.current)
    animationFrame.current = requestAnimationFrame(tick)
  }, [beginCue, initialProject, cancel, resumeNarration, tick, updateStage, updateStatus])

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return
    updateStatus('paused')
    cancelAnimationFrame(animationFrame.current)
    pauseNarration()
  }, [pauseNarration, updateStatus])

  const restart = useCallback(() => {
    cancelAnimationFrame(animationFrame.current)
    cancel()
    updateStage(initialProject)
    setActionFrame(null)
    setElapsed(0)
    beginCue(0)
    updateStatus('playing')
    animationFrame.current = requestAnimationFrame(tick)
  }, [beginCue, initialProject, cancel, tick, updateStage, updateStatus])

  const exit = useCallback(() => {
    cancelAnimationFrame(animationFrame.current)
    cancel()
    if (document.fullscreenElement) void document.exitFullscreen().catch(noop)
    onExit()
  }, [cancel, onExit])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (status === 'ready') startButtonRef.current?.focus()
    if (status === 'ended') replayButtonRef.current?.focus()
  }, [status])

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') pause()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [pause])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key === 'Escape') exit()
      if (event.code === 'Space' && !['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
        event.preventDefault()
        if (statusRef.current === 'playing') pause()
        else play()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [exit, pause, play])

  useEffect(() => () => {
    cancelAnimationFrame(animationFrame.current)
    cancel()
  }, [cancel])

  const toggleNarration = () => {
    if (narrator.enabled) narrator.cancel()
    else narrator.resume()
    narrator.setEnabled(!narrator.enabled)
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(noop)
    else void containerRef.current?.requestFullscreen().catch(noop)
  }

  return (
    <main className="magic-performance" ref={containerRef} tabIndex={-1}>
      <header className="magic-performance-header">
        <div>
          <span>AI 魔法劇場</span>
          <h1>{performance.title}</h1>
        </div>
        <div className="magic-performance-actions">
          <button className="button button--quiet" type="button" aria-pressed={narrator.enabled} onClick={toggleNarration}>{narrator.enabled ? '關閉朗讀' : '開啟朗讀'}</button>
          {narrator.voices.length > 0 && (
            <label className="voice-select">
              <span>中文聲音</span>
              <select value={narrator.voiceId} onChange={(event) => narrator.setVoiceId(event.target.value)}>
                {narrator.voices.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}{voice.local ? '' : '（需網路）'}</option>)}
              </select>
            </label>
          )}
          <button className="button button--quiet" type="button" onClick={toggleFullscreen}>切換全螢幕</button>
          <button className="button button--secondary" type="button" onClick={exit}>離開故事</button>
        </div>
      </header>

      <div className="magic-stage-wrap">
        <TheatreStage
          puppets={stage.puppets}
          assets={assets}
          assetError={assetError}
          selectedId={null}
          scene={stage.scene}
          lighting={stage.lighting}
          actionRequest={null}
          actionFrame={actionFrame}
          interactive={false}
          onActionComplete={noop}
          onSelect={noop}
          onDragStart={noop}
          onDragEnd={noop}
          onMove={noop}
          onNudge={noop}
          onAction={noop}
          onAdd={noop}
        />
        {status === 'ready' && (
          <div className="magic-stage-message">
            <span>孩子的作品，即將登場</span>
            <h2>{performance.title}</h2>
            <p>{performance.cast.map((entry) => entry.name).join('、')}</p>
            <button ref={startButtonRef} className="button button--primary button--large" type="button" onClick={play}>開始故事</button>
          </div>
        )}
        {status === 'ended' && (
          <div className="magic-stage-message">
            <span>故事結束</span>
            <h2>謝謝今天的冒險</h2>
            <button ref={replayButtonRef} className="button button--primary button--large" type="button" onClick={play}>再看一次</button>
            <button className="button button--secondary" type="button" onClick={exit}>回到故事準備</button>
          </div>
        )}
      </div>

      <section className={`magic-subtitle${subtitle.text ? ' has-dialogue' : ''}`} aria-live="polite" aria-atomic="true">
        {subtitle.text ? <><strong>{subtitle.speaker}</strong><p>{subtitle.text}</p></> : <p>{status === 'paused' ? '故事暫停中' : status === 'playing' ? '戲台正在演出…' : status === 'ended' ? '故事結束，可按「再看一次」重播。' : '準備好後，按「開始故事」。'}</p>}
      </section>
      <p className="magic-live-status" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>

      <div className="magic-playback-controls" aria-label="故事播放控制">
        <button className="button button--primary" type="button" onClick={status === 'playing' ? pause : play} disabled={status === 'ready' || status === 'ended'}>
          {status === 'playing' ? '暫停' : status === 'paused' ? '繼續' : '播放'}
        </button>
        <button className="button button--secondary" type="button" onClick={restart}>從頭重播</button>
        <button className="button button--quiet" type="button" onClick={exit}>停止並離開</button>
        <label className="magic-progress">
          <span>故事進度</span>
          <progress max={totalDuration} value={Math.min(totalDuration, elapsed)} />
        </label>
      </div>
      <p className="magic-narrator-status" role="status">{narrator.status}</p>
      {assetError && <p className="message message--error" role="alert">{assetError}</p>}
    </main>
  )
}
