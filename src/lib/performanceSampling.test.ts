import { describe, expect, it } from 'vitest'
import type { Puppet, PuppetAsset, TheatreProject } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import { performanceTimeline, type Performance, type PerformanceCue } from './performance'
import { applyPerformanceCue, createPerformanceProject } from './performancePlayback'
import { samplePerformanceAt, samplePerformanceCue } from './performanceSampling'

const image = { naturalWidth: 200, naturalHeight: 300 } as HTMLImageElement
const assets: Record<string, PuppetAsset> = {
  dino: { url: '', image, silhouette: {} as HTMLCanvasElement },
}

const puppet: Puppet = {
  id: 'dino',
  name: '小恐龍',
  originalBlob: new Blob(['image']),
  processedBlob: new Blob(['image']),
  x: 420,
  y: 450,
  scale: 0.8,
  rotation: 0,
  flipX: false,
  visible: true,
  isExample: false,
  role: 'character',
}

const project: TheatreProject = {
  version: 1,
  selectedId: 'dino',
  scene: 'traditional',
  lighting: { ...DEFAULT_LIGHTING },
  puppets: [puppet],
}

function performance(cues: PerformanceCue[]): Performance {
  return {
    format: 'shadowplay-performance',
    version: 1,
    title: '取樣測試',
    cast: [{ id: puppet.id, name: puppet.name, role: 'character' }],
    cues,
  }
}

describe('performance sampling', () => {
  it('matches the reducer at the cue midpoint', () => {
    const story = performance([{ kind: 'enter', puppetId: 'dino', x: 700, y: 420, from: 'left', duration: 2 }])
    const expected = applyPerformanceCue(createPerformanceProject(story, project), story.cues[0], 0.5, assets)

    const sampled = samplePerformanceCue(story, project, assets, 0, 'middle')

    expect(sampled.project).toEqual(expected)
    expect(sampled).toMatchObject({
      cueIndex: 0,
      cue: story.cues[0],
      progress: 0.5,
      timeMs: 1000,
      action: null,
      speechBubble: null,
    })
  })

  it('carries completed scene and entrance cues into the active cue', () => {
    const story = performance([
      { kind: 'scene', scene: 'storybook', duration: 1 },
      { kind: 'enter', puppetId: 'dino', x: 400, y: 450, duration: 1 },
      { kind: 'move', puppetId: 'dino', x: 800, y: 450, duration: 2 },
    ])

    const sampled = samplePerformanceAt(story, project, assets, 3000)

    expect(sampled.cueIndex).toBe(2)
    expect(sampled.progress).toBe(0.5)
    expect(sampled.project.scene).toBe('storybook')
    expect(sampled.project.puppets[0]).toMatchObject({ visible: true, x: 600, y: 450 })
  })

  it('selects the next cue at progress zero on an exact boundary', () => {
    const story = performance([
      { kind: 'enter', puppetId: 'dino', x: 400, y: 450, duration: 1 },
      { kind: 'move', puppetId: 'dino', x: 800, y: 450, duration: 2 },
      { kind: 'say', puppetId: 'dino', text: '換我了', duration: 1 },
    ])

    const move = samplePerformanceAt(story, project, assets, 1000)
    const say = samplePerformanceAt(story, project, assets, 3000)

    expect(move).toMatchObject({ cueIndex: 1, progress: 0, timeMs: 1000, speechBubble: null })
    expect(move.project.puppets[0].x).toBe(400)
    expect(say).toMatchObject({
      cueIndex: 2,
      progress: 0,
      timeMs: 3000,
      speechBubble: { puppetId: 'dino', text: '換我了' },
    })
  })

  it('folds consecutive and trailing zero-duration cues deterministically', () => {
    const story = performance([
      { kind: 'enter', puppetId: 'dino', x: 400, y: 450, duration: 0 },
      { kind: 'light', intensity: 90, silhouette: true, duration: 0 },
      { kind: 'move', puppetId: 'dino', x: 800, y: 450, duration: 2 },
      { kind: 'exit', puppetId: 'dino', duration: 0 },
      { kind: 'say', puppetId: 'dino', text: '看不見也保留台詞', duration: 1 },
    ])

    const opening = samplePerformanceAt(story, project, assets, 0)
    const speaking = samplePerformanceAt(story, project, assets, 2000)

    expect(opening).toMatchObject({ cueIndex: 2, progress: 0, timeMs: 0 })
    expect(opening.project.puppets[0]).toMatchObject({ visible: true, x: 400 })
    expect(opening.project.lighting).toMatchObject({ intensity: 90, silhouette: true })
    expect(speaking).toMatchObject({
      cueIndex: 4,
      progress: 0,
      speechBubble: { puppetId: 'dino', text: '看不見也保留台詞' },
    })
    expect(speaking.project.puppets[0].visible).toBe(false)
  })

  it('reaches the folded final state when every cue has zero duration', () => {
    const story = performance([
      { kind: 'enter', puppetId: 'dino', x: 400, y: 450, duration: 0 },
      { kind: 'exit', puppetId: 'dino', duration: 0 },
      { kind: 'light', intensity: 88, duration: 0 },
    ])

    const sampled = samplePerformanceAt(story, project, assets, 0)
    const byCue = samplePerformanceCue(story, project, assets, 0, 'middle')

    expect(sampled).toMatchObject({ cueIndex: 2, progress: 1, timeMs: 0, action: null, speechBubble: null })
    expect(sampled.project.puppets[0].visible).toBe(false)
    expect(sampled.project.lighting.intensity).toBe(88)
    expect(byCue).toEqual(sampled)
  })

  it('clamps negative time and time beyond the timeline', () => {
    const story = performance([
      { kind: 'enter', puppetId: 'dino', x: 400, y: 450, duration: 1 },
      { kind: 'move', puppetId: 'dino', x: 800, y: 450, duration: 1 },
      { kind: 'narrate', text: '結束', duration: 1 },
    ])
    const durationMs = performanceTimeline(story).durationMs

    const negative = samplePerformanceAt(story, project, assets, -500)
    const final = samplePerformanceAt(story, project, assets, durationMs)
    const beyond = samplePerformanceAt(story, project, assets, durationMs + 1_000_000)

    expect(negative).toEqual(samplePerformanceAt(story, project, assets, 0))
    expect(negative.timeMs).toBe(0)
    expect(beyond).toEqual(final)
    expect(beyond).toMatchObject({ cueIndex: 2, progress: 1, timeMs: durationMs, action: null, speechBubble: null })
    expect(beyond.project.puppets[0].x).toBe(800)
  })

  it('creates bubbles only for say cues, including an invisible speaker', () => {
    const story = performance([
      { kind: 'narrate', text: '旁白', duration: 1 },
      { kind: 'say', puppetId: 'dino', text: '你好', duration: 2 },
      { kind: 'action', puppetId: 'dino', action: 'jump', duration: 0.8 },
    ])

    expect(samplePerformanceAt(story, project, assets, 500).speechBubble).toBeNull()
    expect(samplePerformanceAt(story, project, assets, 1500).speechBubble).toEqual({ puppetId: 'dino', text: '你好' })
    const action = samplePerformanceAt(story, project, assets, 3400)
    expect(action.speechBubble).toBeNull()
    expect(action.action).toEqual({ puppetId: 'dino', type: 'jump', progress: 0.5 })

    const invisible = performance([{ kind: 'say', puppetId: 'dino', text: '尚未進場', duration: 1 }])
    const sampled = samplePerformanceAt(invisible, project, assets, 500)
    expect(sampled.project.puppets[0].visible).toBe(false)
    expect(sampled.speechBubble).toEqual({ puppetId: 'dino', text: '尚未進場' })
  })

  it('does not mutate the source project or performance', () => {
    const background = { id: 'background:garden' as const, name: '院子', blob: new Blob(), width: 640, height: 400 }
    const source: TheatreProject = { ...project, backgrounds: [background] }
    const story = performance([
      { kind: 'scene', scene: background.id, duration: 1 },
      { kind: 'enter', puppetId: 'dino', x: 700, y: 420, scale: 1.2, layer: 20, duration: 1 },
      { kind: 'say', puppetId: 'dino', text: '完成了', duration: 1 },
    ])
    const sourceBefore = structuredClone(source)
    const storyBefore = structuredClone(story)

    const sampled = samplePerformanceAt(story, source, assets, 2000)

    expect(source).toEqual(sourceBefore)
    expect(story).toEqual(storyBefore)
    expect(sampled.project).not.toBe(source)
    expect(sampled.project.puppets[0]).not.toBe(source.puppets[0])
    expect(sampled.project.puppets[0]).toMatchObject({ x: 700, y: 420, scale: 1.2, layer: 20, visible: true })
  })

  it('samples cue start, middle, and end using timeline boundaries', () => {
    const story = performance([
      { kind: 'enter', puppetId: 'dino', x: 400, y: 450, duration: 2 },
      { kind: 'move', puppetId: 'dino', x: 800, y: 450, duration: 2 },
      { kind: 'action', puppetId: 'dino', action: 'wiggle', duration: 0.8 },
    ])

    expect(samplePerformanceCue(story, project, assets, 1, 'start')).toMatchObject({ cueIndex: 1, progress: 0, timeMs: 2000 })
    expect(samplePerformanceCue(story, project, assets, 1, 'middle')).toMatchObject({ cueIndex: 1, progress: 0.5, timeMs: 3000 })
    const end = samplePerformanceCue(story, project, assets, 1, 'end')
    expect(end).toMatchObject({ cueIndex: 2, progress: 0, timeMs: 4000 })
    expect(end.action).toEqual({ puppetId: 'dino', type: 'wiggle', progress: 0 })
    expect(samplePerformanceCue(story, project, assets, 2, 'end').action).toBeNull()
  })

  it('uses immediate cue staging and suppresses action frames for reduced motion', () => {
    const story = performance([
      { kind: 'enter', puppetId: 'dino', x: 700, y: 420, duration: 2 },
      { kind: 'action', puppetId: 'dino', action: 'jump', duration: 0.8 },
    ])

    const entrance = samplePerformanceCue(story, project, assets, 0, 'start', true)
    const action = samplePerformanceCue(story, project, assets, 1, 'middle', true)

    expect(entrance.project.puppets[0]).toMatchObject({ visible: true, x: 700, y: 420 })
    expect(action.action).toBeNull()
  })
})
