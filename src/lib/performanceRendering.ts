import type { PuppetAsset, TheatreProject } from '../types'
import type { Performance } from './performance'
import { samplePerformanceAt, samplePerformanceCue, type SampledPerformance } from './performanceSampling'
import { diagnosePerformanceFrame, type PerformanceFrameDiagnostics } from './stageDiagnostics'
import { renderTheatre } from './stageRenderer'
import { STAGE_HEIGHT, STAGE_WIDTH } from './stageMath'

const MIME_TYPE = 'image/webp' as const
const MAX_FRAMES = 24

export interface RenderedPerformanceFrame {
  sample: SampledPerformance
  diagnostics: PerformanceFrameDiagnostics
  mimeType: 'image/webp'
  data: string
  dataUrl: string
  blob: Blob
  width: number
  height: number
}

export interface PerformanceFrameSelection {
  cueIndexes?: number[]
  timestamps?: number[]
  position?: 'start' | 'middle' | 'end'
}

type FrameSelector =
  | { kind: 'cue'; cueIndex: number }
  | { kind: 'time'; timeMs: number }

function selectorsFor(performance: Performance, selection: PerformanceFrameSelection): FrameSelector[] {
  if (!selection || typeof selection !== 'object' || Array.isArray(selection)) {
    throw new TypeError('Performance frame selection must be an object.')
  }
  const position = selection.position ?? 'middle'
  if (position !== 'start' && position !== 'middle' && position !== 'end') {
    throw new RangeError('Frame position must be start, middle, or end.')
  }
  if (selection.cueIndexes !== undefined && !Array.isArray(selection.cueIndexes)) {
    throw new TypeError('Cue indexes must be an array.')
  }
  if (selection.timestamps !== undefined && !Array.isArray(selection.timestamps)) {
    throw new TypeError('Timestamps must be an array.')
  }

  const cueIndexes = selection.cueIndexes ?? []
  const timestamps = selection.timestamps ?? []
  if (performance.cues.length === 0) throw new Error('Performance must contain at least one cue.')
  if (selection.cueIndexes === undefined && selection.timestamps === undefined && selection.position === undefined) {
    throw new Error('Select at least one cue index or timestamp for performance frame rendering.')
  }
  const requestedCueIndexes = selection.cueIndexes === undefined && selection.timestamps === undefined
    ? performance.cues.map((_, cueIndex) => cueIndex)
    : cueIndexes
  if (requestedCueIndexes.length + timestamps.length === 0) {
    throw new Error('Select at least one cue index or timestamp for performance frame rendering.')
  }
  if (requestedCueIndexes.length + timestamps.length > MAX_FRAMES) {
    throw new RangeError(`Performance frame rendering is limited to ${MAX_FRAMES} frames per request.`)
  }

  const selectors: FrameSelector[] = requestedCueIndexes.map((cueIndex) => {
    if (!Number.isInteger(cueIndex) || cueIndex < 0 || cueIndex >= performance.cues.length) {
      throw new RangeError(`Cue index ${String(cueIndex)} is outside the performance.`)
    }
    return { kind: 'cue', cueIndex }
  })
  for (const timeMs of timestamps) {
    if (!Number.isFinite(timeMs) || timeMs < 0) {
      throw new RangeError(`Timestamp ${String(timeMs)} must be a finite, non-negative number.`)
    }
    selectors.push({ kind: 'time', timeMs })
  }

  const cueSelectors = new Set<string>()
  for (const selector of selectors) {
    if (selector.kind === 'cue') {
      const key = `cue:${selector.cueIndex}`
      if (cueSelectors.has(key)) throw new Error(`Duplicate performance frame selector for cue index ${selector.cueIndex}.`)
      cueSelectors.add(key)
      continue
    }
    const key = `time:${selector.timeMs}`
    if (cueSelectors.has(key)) throw new Error(`Duplicate performance frame selector for timestamp ${selector.timeMs} ms.`)
    cueSelectors.add(key)
  }

  return selectors
}

function encodeCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob || blob.type !== MIME_TYPE) {
          reject(new Error('Failed to encode the performance frame as WebP.'))
          return
        }
        resolve(blob)
      }, MIME_TYPE)
    } catch {
      reject(new Error('Failed to encode the performance frame as WebP.'))
    }
  })
}

function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string' || !reader.result.startsWith(`data:${MIME_TYPE};base64,`)) {
        reject(new Error('Failed to read the encoded WebP frame as a data URL.'))
        return
      }
      resolve(reader.result)
    }
    reader.onerror = () => reject(new Error('Failed to read the encoded WebP frame as a data URL.'))
    reader.onabort = () => reject(new Error('Reading the encoded WebP frame was aborted.'))
    try {
      reader.readAsDataURL(blob)
    } catch {
      reject(new Error('Failed to read the encoded WebP frame as a data URL.'))
    }
  })
}

export async function renderPerformanceFrames(
  performance: Performance,
  project: TheatreProject,
  assets: Record<string, PuppetAsset>,
  backgroundImages: Record<string, HTMLImageElement>,
  selection: PerformanceFrameSelection,
  reducedMotion = false,
): Promise<RenderedPerformanceFrame[]> {
  const selectors = selectorsFor(performance, selection)
  const samples = selectors.map((selector) => selector.kind === 'time'
    ? samplePerformanceAt(performance, project, assets, selector.timeMs, reducedMotion)
    : samplePerformanceCue(performance, project, assets, selector.cueIndex, selection.position ?? 'middle', reducedMotion))
  const sampledTimes = new Set<number>()
  for (const sample of samples) {
    if (sampledTimes.has(sample.timeMs)) {
      throw new Error(`Duplicate performance frame selectors produce the same output at ${sample.timeMs} ms.`)
    }
    sampledTimes.add(sample.timeMs)
  }

  const frames: RenderedPerformanceFrame[] = []
  for (const sample of samples) {
    const canvas = document.createElement('canvas')
    canvas.width = STAGE_WIDTH
    canvas.height = STAGE_HEIGHT
    const context = canvas.getContext('2d')
    if (!context) throw new Error('A canvas context is required to render performance frames.')

    renderTheatre(
      context,
      sample.project.scene,
      sample.project.lighting,
      sample.project.puppets,
      assets,
      null,
      sample.action,
      sample.speechBubble,
      backgroundImages[sample.project.scene],
      null,
      true,
    )
    const diagnostics = diagnosePerformanceFrame(sample, assets, context)
    const blob = await encodeCanvas(canvas)
    const dataUrl = await readDataUrl(blob)
    frames.push({
      sample,
      diagnostics,
      mimeType: MIME_TYPE,
      data: dataUrl.slice(`data:${MIME_TYPE};base64,`.length),
      dataUrl,
      blob,
      width: canvas.width,
      height: canvas.height,
    })
  }
  return frames
}
