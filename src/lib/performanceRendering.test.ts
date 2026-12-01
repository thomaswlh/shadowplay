import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PuppetAsset, TheatreProject } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import type { Performance, PerformanceCue } from './performance'
import { renderPerformanceFrames } from './performanceRendering'
import { diagnosePerformanceFrame } from './stageDiagnostics'
import { renderTheatre } from './stageRenderer'

vi.mock('./stageRenderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./stageRenderer')>()
  return { ...actual, renderTheatre: vi.fn() }
})

vi.mock('./stageDiagnostics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./stageDiagnostics')>()
  return { ...actual, diagnosePerformanceFrame: vi.fn(actual.diagnosePerformanceFrame) }
})

const actualStageRenderer = await vi.importActual<typeof import('./stageRenderer')>('./stageRenderer')
const backgroundImage = { id: 'garden-image', naturalWidth: 640, naturalHeight: 400 } as HTMLImageElement
const backgroundImages = { 'background:garden': backgroundImage }
const assets: Record<string, PuppetAsset> = {
  hero: {
    url: '',
    image: { naturalWidth: 200, naturalHeight: 300 } as HTMLImageElement,
    silhouette: {} as HTMLCanvasElement,
  },
}
const project: TheatreProject = {
  version: 1,
  selectedId: 'hero',
  scene: 'traditional',
  lighting: { ...DEFAULT_LIGHTING },
  puppets: [{
    id: 'hero',
    name: '小恐龍',
    originalBlob: new Blob(),
    processedBlob: new Blob(),
    x: 600,
    y: 450,
    scale: 1,
    rotation: 0,
    flipX: false,
    visible: true,
    isExample: false,
    role: 'character',
  }],
}

const cues: PerformanceCue[] = [
  { kind: 'enter', puppetId: 'hero', x: 400, y: 450, from: 'left', duration: 2 },
  { kind: 'say', puppetId: 'hero', text: '你好', duration: 2 },
  { kind: 'action', puppetId: 'hero', action: 'jump', duration: 1 },
]
const performance: Performance = {
  format: 'shadowplay-performance',
  version: 1,
  title: '渲染測試',
  cast: [{ id: 'hero', name: '小恐龍', role: 'character' }],
  cues,
}

const encodedBytes = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80])
const encodedBase64 = 'UklGRgAAAABXRUJQ'

class MockFileReader {
  result: string | null = null
  onload: (() => void) | null = null
  onerror: (() => void) | null = null

  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${btoa(String.fromCharCode(...new Uint8Array(buffer)))}`
      this.onload?.()
    })
  }
}

function canvasHarness() {
  const canvases: Array<{
    width: number
    height: number
    getContext: ReturnType<typeof vi.fn>
    toBlob: ReturnType<typeof vi.fn>
  }> = []
  const contexts: CanvasRenderingContext2D[] = []
  const blobs: Blob[] = []
  const createElement = vi.fn((tagName: string) => {
    if (tagName !== 'canvas') throw new Error(`Unexpected element: ${tagName}`)
    const gradient = { addColorStop: vi.fn() }
    const context = {
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      rect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      ellipse: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
      createRadialGradient: vi.fn(() => gradient),
      createLinearGradient: vi.fn(() => gradient),
      setLineDash: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 10 })),
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      textAlign: 'left',
      textBaseline: 'top',
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetY: 0,
      globalAlpha: 1,
      filter: 'none',
    } as unknown as CanvasRenderingContext2D
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
      toBlob: vi.fn((callback: BlobCallback, type?: string) => {
        const blob = new Blob([encodedBytes], { type })
        blobs.push(blob)
        queueMicrotask(() => callback(blob))
      }),
    }
    contexts.push(context)
    canvases.push(canvas)
    return canvas
  })

  return { canvases, contexts, blobs, createElement }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(renderTheatre).mockReturnValue(null)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('performance frame rendering', () => {
  it('preserves cue order before timestamp order and reports sampled frame metadata', async () => {
    const harness = canvasHarness()
    vi.stubGlobal('document', { createElement: harness.createElement })
    vi.stubGlobal('FileReader', MockFileReader)

    const frames = await renderPerformanceFrames(performance, project, assets, backgroundImages, {
      cueIndexes: [2, 0],
      timestamps: [3000, 3500],
      position: 'start',
    }, true)

    expect(frames.map((frame) => [frame.sample.cueIndex, frame.sample.timeMs])).toEqual([
      [2, 4000],
      [0, 0],
      [1, 3000],
      [1, 3500],
    ])
    expect(frames.map((frame) => frame.sample.progress)).toEqual([0, 0, 0.5, 0.75])
    expect(frames[0].sample.action).toBeNull()
    expect(frames[0].sample.speechBubble).toBeNull()
    expect(harness.canvases.map((canvas) => [canvas.width, canvas.height])).toEqual([
      [1200, 750], [1200, 750], [1200, 750], [1200, 750],
    ])
    expect(harness.canvases.every((canvas) => canvas.getContext.mock.calls[0]?.[0] === '2d')).toBe(true)
    expect(harness.blobs.every((blob) => blob.type === 'image/webp')).toBe(true)
    expect(harness.canvases.every((canvas) => canvas.toBlob.mock.calls[0]?.[1] === 'image/webp')).toBe(true)
  })

  it('renders sampled state and custom backgrounds with unselected staging-aware frames', async () => {
    const harness = canvasHarness()
    vi.stubGlobal('document', { createElement: harness.createElement })
    vi.stubGlobal('FileReader', MockFileReader)
    vi.mocked(renderTheatre).mockImplementation(actualStageRenderer.renderTheatre)

    const source: TheatreProject = { ...project, backgrounds: [{ id: 'background:garden', name: '院子', blob: new Blob(), width: 640, height: 400 }] }
    const story: Performance = {
      ...performance,
      cues: [
        { kind: 'scene', scene: 'background:garden', duration: 1 },
        { kind: 'enter', puppetId: 'hero', x: 700, y: 420, duration: 1 },
        { kind: 'light', intensity: 90, softness: 50, silhouette: true, duration: 1 },
        { kind: 'say', puppetId: 'hero', text: '你好', duration: 1 },
      ],
    }

    const [frame] = await renderPerformanceFrames(story, source, assets, backgroundImages, { cueIndexes: [3], position: 'middle' })

    expect(renderTheatre).toHaveBeenCalledWith(
      harness.contexts[0],
      'background:garden',
      { intensity: 90, softness: 50, silhouette: true },
      frame.sample.project.puppets,
      assets,
      null,
      null,
      { puppetId: 'hero', text: '你好' },
      backgroundImage,
      null,
      true,
    )
    expect(frame.sample.project.puppets[0]).toMatchObject({ x: 700, y: 420, visible: true })
    expect(frame.sample.project.selectedId).toBeNull()
    expect(source.puppets[0].x).toBe(600)
    expect(diagnosePerformanceFrame).toHaveBeenCalledWith(frame.sample, assets, harness.contexts[0])
    expect(frame.diagnostics).toMatchObject({
      cueIndex: 3,
      cueKind: 'say',
      progress: 0.5,
      timeMs: 3500,
      visibleCount: 1,
      bubble: { puppetId: 'hero', lines: ['你好'], truncated: false },
    })
  })

  it('returns the encoded WebP bytes as base64, a data URL, and a Blob', async () => {
    const harness = canvasHarness()
    vi.stubGlobal('document', { createElement: harness.createElement })
    vi.stubGlobal('FileReader', MockFileReader)

    const [frame] = await renderPerformanceFrames(performance, project, assets, backgroundImages, { timestamps: [500] })

    expect(frame).toMatchObject({
      mimeType: 'image/webp',
      data: encodedBase64,
      dataUrl: `data:image/webp;base64,${encodedBase64}`,
      width: 1200,
      height: 750,
    })
    expect(frame.blob).toBe(harness.blobs[0])
    expect(await frame.blob.arrayBuffer()).toEqual(encodedBytes.buffer)
    expect(frame.diagnostics.cueIndex).toBe(0)
  })

  it('samples every cue at the requested position when no arrays are provided', async () => {
    const harness = canvasHarness()
    vi.stubGlobal('document', { createElement: harness.createElement })
    vi.stubGlobal('FileReader', MockFileReader)

    const frames = await renderPerformanceFrames(performance, project, assets, backgroundImages, { position: 'middle' })

    expect(frames.map((frame) => [frame.sample.cueIndex, frame.sample.timeMs])).toEqual([
      [0, 1000], [1, 3000], [2, 4500],
    ])
  })

  it.each([
    [{}, /at least one cue index or timestamp/i],
    [{ cueIndexes: [], timestamps: [] }, /at least one cue index or timestamp/i],
    [{ cueIndexes: [-1] }, /cue index/i],
    [{ cueIndexes: [0.5] }, /cue index/i],
    [{ cueIndexes: [3] }, /cue index/i],
    [{ timestamps: [Number.NaN] }, /timestamp/i],
    [{ timestamps: [Number.POSITIVE_INFINITY] }, /timestamp/i],
    [{ timestamps: [-1] }, /timestamp/i],
    [{ cueIndexes: [0], position: 'center' }, /position/i],
    [{ cueIndexes: [0, 0] }, /duplicate/i],
    [{ timestamps: [500, 500] }, /duplicate/i],
    [{ cueIndexes: [0], timestamps: [1000] }, /duplicate/i],
    [{ timestamps: [6000, 7000] }, /duplicate/i],
    [{ cueIndexes: Array.from({ length: 24 }, (_, index) => index), timestamps: [0] }, /24/i],
  ])('rejects invalid selection %# before rendering', async (selection, message) => {
    const harness = canvasHarness()
    vi.stubGlobal('document', { createElement: harness.createElement })
    vi.stubGlobal('FileReader', MockFileReader)

    await expect(renderPerformanceFrames(performance, project, assets, backgroundImages, selection as never)).rejects.toThrow(message)
    expect(harness.createElement).not.toHaveBeenCalled()
    expect(renderTheatre).not.toHaveBeenCalled()
  })

  it('rejects an empty performance instead of rendering a placeholder frame', async () => {
    const harness = canvasHarness()
    vi.stubGlobal('document', { createElement: harness.createElement })
    vi.stubGlobal('FileReader', MockFileReader)

    await expect(renderPerformanceFrames({ ...performance, cues: [] }, project, assets, backgroundImages, { cueIndexes: [0] })).rejects.toThrow(/at least one cue/i)
    expect(harness.createElement).not.toHaveBeenCalled()
  })

  it.each(['null', 'throw'])('reports a WebP encoder failure when toBlob returns %s', async (failure) => {
    const harness = canvasHarness()
    vi.stubGlobal('document', { createElement: harness.createElement })
    vi.stubGlobal('FileReader', MockFileReader)
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ measureText: () => ({ width: 10 }), save() {}, restore() {} }) as unknown as CanvasRenderingContext2D),
      toBlob: vi.fn((callback: BlobCallback) => {
        if (failure === 'throw') throw new Error('encoder crashed')
        queueMicrotask(() => callback(null))
      }),
    }
    harness.createElement.mockReturnValue(canvas)

    await expect(renderPerformanceFrames(performance, project, assets, backgroundImages, { cueIndexes: [0] })).rejects.toThrow(/WebP/i)
    expect(harness.createElement).toHaveBeenCalledTimes(1)
  })

  it('reports unavailable canvas contexts', async () => {
    const canvas = { width: 0, height: 0, getContext: vi.fn(() => null), toBlob: vi.fn() }
    vi.stubGlobal('document', { createElement: vi.fn(() => canvas) })

    await expect(renderPerformanceFrames(performance, project, assets, backgroundImages, { cueIndexes: [0] })).rejects.toThrow(/canvas context/i)
    expect(canvas.toBlob).not.toHaveBeenCalled()
  })
})
