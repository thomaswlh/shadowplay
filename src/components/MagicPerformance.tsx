import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PuppetAsset, TheatreProject } from '../types'
import { performanceTimeline, speechDuration, type Performance } from '../lib/performance'
import { actionFrameForCue, applyPerformanceCue, createPerformanceProject, subtitleForCue } from '../lib/performancePlayback'
import { useNarrator } from '../hooks/useNarrator'
import { TheatreStage, type ActionFrame } from './TheatreStage'

interface MagicPerformanceProps {
  performance: Performance
  project: TheatreProject
  assets: Record<string, PuppetAsset>
  backgroundImages: Record<string, HTMLImageElement>
  assetError: string
  onExit: () => void
}

type PlaybackStatus = 'ready' | 'playing' | 'paused' | 'ended'

const noop = () => {}

export function MagicPerformance({ performance, project, assets, backgroundImages, assetError, onExit }: MagicPerformanceProps) {
  const initialProject = useMemo(() => createPerformanceProject(performance, project), [performance, project])
  const [stage, setStage] = useState(initialProject)
  const stageRef = useRef(initialProject)
  const [status, setStatus] = useState<PlaybackStatus>('ready')
  const statusRef = useRef<PlaybackStatus>('ready')
  const [cueIndex, setCueIndex] = useState(0)
  const cueIndexRef = useRef(0)
  const cueElapsed = useRef(0)
  const speechDeadline = useRef(0)
  const speechRemaining = useRef(0)
  const cueBase = useRef(initialProject)
  const lastTimestamp = useRef<number | null>(null)
  const animationFrame = useRef(0)
  const speechFinished = useRef(true)
  const speechTimeout = useRef<number | null>(null)
  const speechWarning = useRef('')
  const [actionFrame, setActionFrame] = useState<ActionFrame | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [announcement, setAnnouncement] = useState('故事已準備好。')
  const [showBubbles, setShowBubbles] = useState(true)
  const [characterVoices, setCharacterVoices] = useState<Record<string, string>>({})
  const containerRef = useRef<HTMLElement>(null)
  const startButtonRef = useRef<HTMLButtonElement>(null)
  const replayButtonRef = useRef<HTMLButtonElement>(null)
  const tickRef = useRef<(timestamp: number) => void>(noop)
  const narrator = useNarrator()
  const { speak, cancel, pause: pauseNarration, resume: resumeNarration } = narrator
  const cues = performance.cues
  const timeline = useMemo(() => performanceTimeline(performance), [performance])
  const totalDuration = timeline.duration
  const currentCue = cues[cueIndex]
  const subtitle = status === 'ended' ? { speaker: '', text: '' } : subtitleForCue(currentCue, performance.cast)
  const bubble = showBubbles && status !== 'ended' && currentCue?.kind === 'say'
    ? { puppetId: currentCue.puppetId, text: currentCue.text }
    : null
  const updateStatus = useCallback((next: PlaybackStatus) => {
    statusRef.current = next
    setStatus(next)
    setAnnouncement({ ready: '故事已準備好。', playing: '故事開始播放。', paused: '故事已暫停。', ended: '故事已結束。' }[next])
  }, [])

  const updateStage = useCallback((next: TheatreProject) => {
    stageRef.current = next
    setStage(next)
  }, [])

  const clearSpeechTimeout = useCallback(() => {
    if (speechTimeout.current !== null) window.clearTimeout(speechTimeout.current)
    speechTimeout.current = null
  }, [])

  const armSpeechTimeout = useCallback((cue: Performance['cues'][number], deadline?: number) => {
    clearSpeechTimeout()
    if (cue.kind !== 'say' && cue.kind !== 'narrate') return
    const targetDeadline = deadline ?? window.performance.now()
      + Math.max(cue.duration + 15, speechDuration(cue.text) * 2 + 10) * 1000
    speechDeadline.current = targetDeadline
    speechRemaining.current = Math.max(0, targetDeadline - window.performance.now())
    const arm = () => {
      const remaining = targetDeadline - window.performance.now()
      if (remaining <= 0) {
        speechWarning.current = '朗讀等待逾時，故事將以字幕繼續。'
        speechFinished.current = true
        cancel()
        return
      }
      speechTimeout.current = window.setTimeout(arm, Math.min(remaining, 60_000))
    }
    arm()
  }, [cancel, clearSpeechTimeout])

  const beginCue = useCallback((index: number) => {
    clearSpeechTimeout()
    if (index >= cues.length) {
      cueElapsed.current = 0
      setElapsed(timeline.duration)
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
    speechFinished.current = true
    if (cue.kind === 'say' || cue.kind === 'narrate') {
      speechFinished.current = false
      const started = speak(cue.text, {
        voiceId: cue.kind === 'say' ? characterVoices[cue.puppetId] : undefined,
        onEnd: () => {
          clearSpeechTimeout()
          speechFinished.current = true
        },
        onError: (message) => {
          clearSpeechTimeout()
          speechWarning.current = message
          speechFinished.current = true
        },
      })
      if (started) {
        speechDeadline.current = 0
        armSpeechTimeout(cue)
      } else speechFinished.current = true
    }
  }, [assets, cancel, characterVoices, clearSpeechTimeout, cues, reducedMotion, speak, armSpeechTimeout, timeline.duration, updateStage, updateStatus])

  const tick = useCallback((timestamp: number) => {
    if (statusRef.current !== 'playing') return
    if (lastTimestamp.current === null) lastTimestamp.current = timestamp
    const delta = Math.max(0, timestamp - lastTimestamp.current)
    lastTimestamp.current = timestamp
    const cue = cues[cueIndexRef.current]
    const durationMs = Math.round(cue.duration * 1000)
    cueElapsed.current = Math.min(durationMs, cueElapsed.current + delta)
    const progress = durationMs === 0 ? 1 : cueElapsed.current / durationMs
    updateStage(applyPerformanceCue(cueBase.current, cue, progress, assets, reducedMotion))
    setActionFrame(actionFrameForCue(cue, progress, reducedMotion))
    setElapsed((timeline.offsets[cueIndexRef.current] + cueElapsed.current) / 1000)
    if (progress >= 1 && speechFinished.current) {
      updateStage(applyPerformanceCue(cueBase.current, cue, 1, assets, reducedMotion))
      beginCue(cueIndexRef.current + 1)
      if (statusRef.current === 'playing') animationFrame.current = requestAnimationFrame((time) => tickRef.current(time))
    } else {
      animationFrame.current = requestAnimationFrame((time) => tickRef.current(time))
    }
  }, [assets, beginCue, cues, reducedMotion, timeline, updateStage])
  tickRef.current = tick

  const play = useCallback(() => {
    if (statusRef.current === 'ended') {
      cancel()
      updateStage(initialProject)
      setElapsed(0)
      beginCue(0)
    } else if (statusRef.current === 'ready') {
      beginCue(0)
    } else if (statusRef.current === 'paused') {
      if (!speechFinished.current) {
        resumeNarration()
        speechDeadline.current = window.performance.now() + speechRemaining.current
        armSpeechTimeout(cues[cueIndexRef.current], speechDeadline.current)
      }
    }
    updateStatus('playing')
    lastTimestamp.current = null
    cancelAnimationFrame(animationFrame.current)
    animationFrame.current = requestAnimationFrame(tick)
  }, [armSpeechTimeout, beginCue, cancel, cues, initialProject, resumeNarration, tick, updateStage, updateStatus])

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return
    updateStatus('paused')
    cancelAnimationFrame(animationFrame.current)
    speechRemaining.current = speechFinished.current ? 0 : Math.max(0, speechDeadline.current - window.performance.now())
    clearSpeechTimeout()
    pauseNarration()
  }, [clearSpeechTimeout, pauseNarration, updateStatus])

  const restart = useCallback(() => {
    cancelAnimationFrame(animationFrame.current)
    cancel()
    updateStage(initialProject)
    setActionFrame(null)
    setElapsed(0)
    beginCue(0)
    updateStatus('playing')
    animationFrame.current = requestAnimationFrame(tick)
  }, [beginCue, cancel, initialProject, tick, updateStage, updateStatus])

  const exit = useCallback(() => {
    cancelAnimationFrame(animationFrame.current)
    clearSpeechTimeout()
    cancel()
    if (document.fullscreenElement && document.exitFullscreen) void document.exitFullscreen().catch(noop)
    onExit()
  }, [cancel, clearSpeechTimeout, onExit])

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
      if (event.code === 'Space' && !target.closest('button, input, select, textarea, summary, a, [contenteditable="true"]')) {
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
    clearSpeechTimeout()
    cancel()
  }, [cancel, clearSpeechTimeout])

  const toggleNarration = () => {
    if (narrator.enabled) {
      clearSpeechTimeout()
      cancel()
      speechFinished.current = true
    } else {
      speechWarning.current = ''
    }
    narrator.setEnabled(!narrator.enabled)
  }

  const changeVoice = (puppetId: string, voiceId: string) => {
    setCharacterVoices((current) => ({ ...current, [puppetId]: voiceId }))
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement && document.exitFullscreen) void document.exitFullscreen().catch(noop)
    else if (containerRef.current?.requestFullscreen) void containerRef.current.requestFullscreen().catch(noop)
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
          <button className="button button--quiet" type="button" aria-pressed={showBubbles} onClick={() => setShowBubbles((value) => !value)}>{showBubbles ? '隱藏台詞框' : '顯示台詞框'}</button>
          <button className="button button--quiet" type="button" onClick={toggleFullscreen}>切換全螢幕</button>
          <button className="button button--secondary" type="button" onClick={exit}>離開故事</button>
        </div>
      </header>

      <details className="magic-voice-settings">
        <summary>聲音設定與試聽</summary>
        <div className="magic-voice-grid">
          <label className="voice-select">
            <span>旁白聲音</span>
            <select aria-label="旁白聲音" value={narrator.voiceId} onChange={(event) => narrator.setVoiceId(event.target.value)} disabled={!narrator.enabled || narrator.voices.length === 0}>
              {narrator.voices.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}{voice.local ? '' : '（需網路）'}</option>)}
            </select>
          </label>
          {performance.cast.map((entry) => (
            <label className="voice-select" key={entry.id}>
              <span>{entry.name}</span>
              <select aria-label={`${entry.name}的聲音`} value={characterVoices[entry.id] ?? narrator.voiceId} onChange={(event) => changeVoice(entry.id, event.target.value)} disabled={!narrator.enabled || narrator.voices.length === 0}>
                {narrator.voices.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}{voice.local ? '' : '（需網路）'}</option>)}
              </select>
            </label>
          ))}
          <button className="button button--secondary" type="button" disabled={!narrator.enabled || narrator.voices.length === 0 || status === 'playing' || status === 'paused'} onClick={() => speak('你好，我是今天的故事角色。', { voiceId: characterVoices[performance.cast[0]?.id] })}>試聽第一個角色</button>
        </div>
        <p className="editor-note">聲音變更會從下一句台詞開始；沒有聲音時，字幕仍會完整顯示。</p>
      </details>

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
          speechBubble={bubble}
          backgroundImages={backgroundImages}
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
      <p className="magic-narrator-status" role="status">{speechWarning.current || narrator.status}</p>
      {assetError && <p className="message message--error" role="alert">{assetError}</p>}
    </main>
  )
}
