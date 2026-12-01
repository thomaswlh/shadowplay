import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PuppetAsset, TheatreProject } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import type { Performance } from './performance'
import { renderPerformanceFrames, type RenderedPerformanceFrame } from './performanceRendering'
import { DirectorToolExecutor, type DirectorFinish, type DirectorToolContext } from './directorTools'

vi.mock('./performanceRendering', () => ({ renderPerformanceFrames: vi.fn() }))

const puppet = {
  id: 'fox',
  name: '狐狸',
  originalBlob: new Blob(),
  processedBlob: new Blob(),
  x: 400,
  y: 450,
  scale: 1,
  rotation: 0,
  flipX: false,
  visible: true,
  isExample: false,
  role: 'character' as const,
}

const project: TheatreProject = {
  version: 1,
  puppets: [puppet],
  selectedId: 'fox',
  scene: 'traditional',
  lighting: { ...DEFAULT_LIGHTING },
  backgrounds: [{ id: 'background:garden', name: '院子', blob: new Blob(), width: 800, height: 600 }],
}

const assets: Record<string, PuppetAsset> = {
  fox: {
    url: '',
    image: { naturalWidth: 1000, naturalHeight: 500 } as HTMLImageElement,
    silhouette: {} as HTMLCanvasElement,
  },
}

const candidate: Performance = {
  format: 'shadowplay-performance',
  version: 1,
  title: '月影',
  cast: [{ id: 'fox', name: '狐狸', role: 'character' }],
  cues: [
    { kind: 'enter', puppetId: 'fox', x: 400, y: 450, from: 'left', duration: 1 },
    { kind: 'say', puppetId: 'fox', text: '一起回家吧。', duration: 2 },
  ],
}

const review: DirectorFinish = {
  summary: '完成故事',
  narrativeReview: '開場、問題與結尾連貫',
  visualReview: '已檢視真實渲染畫面',
  remainingConcerns: '無',
}

const renderedFrame = {
  sample: { cueIndex: 1, cue: candidate.cues[1], progress: 0.5, timeMs: 2000 },
  diagnostics: { cueIndex: 1, cueKind: 'say', progress: 0.5, timeMs: 2000 },
  mimeType: 'image/webp',
  data: 'AAAA',
  dataUrl: 'data:image/webp;base64,AAAA',
  blob: new Blob(['AAAA'], { type: 'image/webp' }),
  width: 1200,
  height: 750,
} as RenderedPerformanceFrame

function setup(overrides: Partial<DirectorToolContext> = {}) {
  const context: DirectorToolContext = {
    project,
    assets,
    backgroundImages: {},
    availablePuppets: [puppet],
    allowArtworkTransmission: false,
    reducedMotion: true,
    onCandidateValidated: vi.fn(),
    onFramesRendered: vi.fn(),
    onFinish: vi.fn(),
    ...overrides,
  }
  return { executor: new DirectorToolExecutor(context), context }
}

function call(name: string, args: unknown = {}) {
  return { id: `call-${name}`, name, arguments: args }
}

async function writeAndValidate(executor: DirectorToolExecutor) {
  await executor.execute(call('write_candidate', candidate))
  return executor.execute(call('validate_candidate'))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(renderPerformanceFrames).mockResolvedValue([renderedFrame])
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('director theatre tools', () => {
  it('writes, validates, renders, and finishes without applying the candidate to the project', async () => {
    const { executor, context } = setup()

    const written = await executor.execute(call('write_candidate', candidate))
    const validated = await executor.execute(call('validate_candidate'))
    const rendered = await executor.execute(call('render_keyframes', { cueIndexes: [1] }))
    const finished = await executor.execute(call('finish_direction', review))

    expect(written.result).toMatchObject({ ok: true, revision: 1, cueCount: 2 })
    expect(validated.result).toMatchObject({ ok: true, title: '月影', castCount: 1, cueCount: 2, durationSeconds: 3 })
    expect(rendered.result).toMatchObject({ ok: true, revision: 1, imagesFollowInOrder: true })
    expect(rendered.images).toEqual([{ mimeType: 'image/webp', data: 'AAAA' }])
    expect(finished.result).toEqual({ ok: true, accepted: true, renderedFrameCount: 1 })
    expect(renderPerformanceFrames).toHaveBeenCalledWith(
      expect.objectContaining({ title: '月影' }),
      project,
      assets,
      {},
      { cueIndexes: [1] },
      true,
    )
    expect(context.onFramesRendered).toHaveBeenCalledWith([renderedFrame])
    expect(context.onFinish).toHaveBeenCalledWith(expect.objectContaining({ title: '月影' }), review)
    expect(project.puppets[0].x).toBe(400)
  })

  it('rejects finishing before the latest candidate has been validated and rendered', async () => {
    const { executor, context } = setup()
    await writeAndValidate(executor)

    const finished = await executor.execute(call('finish_direction', review))

    expect(finished.result).toMatchObject({ ok: false, lastValidCandidateAvailable: true })
    expect((finished.result as { error: string }).error).toContain('真實渲染')
    expect(context.onFinish).not.toHaveBeenCalled()
  })

  it('requires validation and a fresh render after a revision', async () => {
    const { executor, context } = setup()
    await writeAndValidate(executor)
    await executor.execute(call('render_keyframes', { cueIndexes: [1] }))
    await executor.execute(call('revise_candidate', {
      operations: [{ op: 'update_cue', index: 1, patch: { text: '一起走月光小路吧。' } }],
    }))

    const staleRender = await executor.execute(call('render_keyframes', { cueIndexes: [1] }))
    expect(staleRender.result).toMatchObject({ ok: false })
    expect((staleRender.result as { error: string }).error).toContain('validate_candidate')

    await executor.execute(call('validate_candidate'))
    const staleFinish = await executor.execute(call('finish_direction', review))
    expect(staleFinish.result).toMatchObject({ ok: false })
    expect((staleFinish.result as { error: string }).error).toContain('真實渲染')

    await executor.execute(call('render_keyframes', { cueIndexes: [1] }))
    const finished = await executor.execute(call('finish_direction', review))
    expect(finished.result).toMatchObject({ ok: true, accepted: true })
    expect(context.onFinish).toHaveBeenCalledTimes(1)
  })

  it('uses canonical cue indexes after validation inserts an implicit entrance', async () => {
    const { executor } = setup()
    await executor.execute(call('write_candidate', {
      ...candidate,
      cues: [
        { kind: 'say', puppetId: 'fox', text: '先開口，再進場。', duration: 2 },
        { kind: 'enter', puppetId: 'fox', x: 400, y: 450, duration: 1 },
      ],
    }))
    await executor.execute(call('validate_candidate'))
    await executor.execute(call('revise_candidate', {
      operations: [{ op: 'update_cue', index: 1, patch: { text: '修改的是正規化後的台詞。' } }],
    }))
    const validated = await executor.execute(call('validate_candidate'))
    const inspected = await executor.execute(call('inspect_candidate', { cueIndexes: [1] }))

    expect(validated.result).toMatchObject({ ok: true, cueCount: 2 })
    expect(inspected.result).toMatchObject({ ok: true, cues: [{ index: 1, cue: { kind: 'say', text: '修改的是正規化後的台詞。' } }] })
  })

  it('continues applying operations after replacing the performance', async () => {
    const { executor } = setup()
    await executor.execute(call('write_candidate', candidate))
    await executor.execute(call('revise_candidate', {
      operations: [
        { op: 'replace_performance', candidate: { ...candidate, title: '替換後的故事' } },
        { op: 'update_cue', index: 0, patch: { x: 610 } },
      ],
    }))
    const inspected = await executor.execute(call('inspect_candidate', { cueIndexes: [0] }))

    expect(inspected.result).toMatchObject({ ok: true, title: '替換後的故事', cues: [{ cue: { x: 610 } }] })
  })

  it('does not publish frames when cancellation arrives during rendering', async () => {
    const controller = new AbortController()
    let resolveRender: (frames: RenderedPerformanceFrame[]) => void = () => {}
    vi.mocked(renderPerformanceFrames).mockReturnValue(new Promise((resolve) => { resolveRender = resolve }))
    const { executor, context } = setup({ signal: controller.signal })
    await writeAndValidate(executor)
    const rendering = executor.execute(call('render_keyframes', { cueIndexes: [1] }))
    await vi.waitFor(() => expect(renderPerformanceFrames).toHaveBeenCalled())
    controller.abort(new DOMException('Cancelled', 'AbortError'))
    resolveRender([renderedFrame])

    await expect(rendering).rejects.toMatchObject({ name: 'AbortError' })
    expect(context.onFramesRendered).not.toHaveBeenCalled()
  })

  it('keeps the last valid candidate available after a later candidate fails validation', async () => {
    const { executor, context } = setup()
    await writeAndValidate(executor)
    await executor.execute(call('revise_candidate', {
      operations: [{ op: 'replace_performance', candidate: { ...candidate, cues: [{ kind: 'unknown', duration: 1 }] } }],
    }))

    const invalid = await executor.execute(call('validate_candidate'))

    expect(invalid.result).toMatchObject({ ok: false, lastValidCandidateAvailable: true })
    expect(context.onCandidateValidated).toHaveBeenCalledTimes(1)
  })

  it('requires explicit consent before inspecting artwork', async () => {
    const { executor } = setup()

    const inspected = await executor.execute(call('inspect_assets', { assetIds: ['fox'] }))

    expect(inspected.result).toMatchObject({ ok: false })
    expect((inspected.result as { error: string }).error).toContain('授權')
    expect(inspected.images).toBeUndefined()
  })

  it('rejects artwork outside the selected authorized cast', async () => {
    const { executor } = setup({ allowArtworkTransmission: true })

    const inspected = await executor.execute(call('inspect_assets', { assetIds: ['other'] }))

    expect(inspected.result).toMatchObject({ ok: false })
    expect((inspected.result as { error: string }).error).toContain('已選擇且授權')
  })

  it('downsizes authorized artwork and re-encodes it as metadata-free WebP', async () => {
    const drawImage = vi.fn()
    const toBlob = vi.fn((callback: BlobCallback, type?: string) => {
      queueMicrotask(() => callback(new Blob(['webp-bytes'], { type })))
    })
    const canvas = { width: 0, height: 0, getContext: vi.fn(() => ({ drawImage })), toBlob }
    vi.stubGlobal('document', { createElement: vi.fn(() => canvas) })
    class MockFileReader {
      result: string | null = null
      onload: (() => void) | null = null
      onerror: (() => void) | null = null

      readAsDataURL(blob: Blob) {
        this.result = `data:${blob.type};base64,QUJD`
        queueMicrotask(() => this.onload?.())
      }
    }
    vi.stubGlobal('FileReader', MockFileReader)
    const { executor } = setup({ allowArtworkTransmission: true })

    const inspected = await executor.execute(call('inspect_assets', { assetIds: ['fox'] }))

    expect(canvas.width).toBe(512)
    expect(canvas.height).toBe(256)
    expect(drawImage).toHaveBeenCalledWith(assets.fox.image, 0, 0, 512, 256)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.82)
    expect(inspected.result).toMatchObject({
      ok: true,
      artwork: [{ id: 'fox', name: '狐狸', width: 1000, height: 500 }],
      imagesFollowInOrder: true,
    })
    expect(inspected.images).toEqual([{ mimeType: 'image/webp', data: 'QUJD' }])
  })

  it('returns a structured failure for unknown tools', async () => {
    const { executor } = setup()

    const execution = await executor.execute(call('run_shell', { command: 'rm -rf /' }))

    expect(execution.result).toMatchObject({ ok: false, lastValidCandidateAvailable: false })
    expect((execution.result as { error: string }).error).toContain('不支援劇場工具')
  })

  it('rethrows cancellation instead of returning a retryable tool failure', async () => {
    const controller = new AbortController()
    const { executor } = setup({ signal: controller.signal })
    controller.abort(new DOMException('Cancelled', 'AbortError'))

    await expect(executor.execute(call('get_theatre_guide'))).rejects.toMatchObject({ name: 'AbortError' })
  })
})
