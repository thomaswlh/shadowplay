import type { PuppetAsset, TheatreProject } from '../types'
import type { ActionFrame } from '../components/TheatreStage'
import { performanceTimeline, type Performance, type PerformanceCue } from './performance'
import { actionFrameForCue, applyPerformanceCue, createPerformanceProject } from './performancePlayback'

export interface SampledPerformance {
  project: TheatreProject
  action: ActionFrame | null
  speechBubble: { puppetId: string; text: string } | null
  cueIndex: number
  cue: PerformanceCue
  progress: number
  timeMs: number
}

export function samplePerformanceAt(
  performance: Performance,
  project: TheatreProject,
  assets: Record<string, PuppetAsset>,
  timeMs: number,
  reducedMotion = false,
): SampledPerformance {
  const cues = performance.cues
  if (cues.length === 0) throw new Error('Performance must contain at least one cue.')
  const timeline = performanceTimeline(performance)
  const sampledTime = Math.max(0, Math.min(timeline.durationMs, Number.isNaN(timeMs) ? 0 : timeMs))
  let activeIndex = 0
  while (activeIndex < cues.length) {
    const durationMs = Math.round(cues[activeIndex].duration * 1000)
    if (durationMs > 0 && sampledTime < timeline.offsets[activeIndex] + durationMs) break
    activeIndex += 1
  }

  const ended = activeIndex === cues.length
  const cueIndex = ended ? cues.length - 1 : activeIndex
  const cue = cues[cueIndex]
  const progress = ended ? 1 : (sampledTime - timeline.offsets[cueIndex]) / Math.round(cue.duration * 1000)
  let sampledProject = createPerformanceProject(performance, project)
  const completedCount = ended ? cues.length : cueIndex
  for (let index = 0; index < completedCount; index += 1) {
    sampledProject = applyPerformanceCue(sampledProject, cues[index], 1, assets, reducedMotion)
  }
  if (!ended) sampledProject = applyPerformanceCue(sampledProject, cue, progress, assets, reducedMotion)

  return {
    project: sampledProject,
    action: ended ? null : actionFrameForCue(cue, progress, reducedMotion),
    speechBubble: !ended && cue.kind === 'say' ? { puppetId: cue.puppetId, text: cue.text } : null,
    cueIndex,
    cue,
    progress,
    timeMs: sampledTime,
  }
}

export function samplePerformanceCue(
  performance: Performance,
  project: TheatreProject,
  assets: Record<string, PuppetAsset>,
  cueIndex: number,
  position: 'start' | 'middle' | 'end' = 'middle',
  reducedMotion = false,
): SampledPerformance {
  if (!Number.isInteger(cueIndex) || cueIndex < 0 || cueIndex >= performance.cues.length) {
    throw new RangeError('Cue index is outside the performance.')
  }
  const timeline = performanceTimeline(performance)
  const durationMs = Math.round(performance.cues[cueIndex].duration * 1000)
  const offset = timeline.offsets[cueIndex] + durationMs * (position === 'start' ? 0 : position === 'middle' ? 0.5 : 1)
  return samplePerformanceAt(performance, project, assets, offset, reducedMotion)
}
