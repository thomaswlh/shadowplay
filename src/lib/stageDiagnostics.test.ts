import { describe, expect, it } from 'vitest'
import type { Puppet, PuppetAsset, TheatreProject } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import { performanceTimeline, type Performance, type PerformanceCue } from './performance'
import { samplePerformanceAt, samplePerformanceCue, type SampledPerformance } from './performanceSampling'
import { diagnosePerformanceFrame } from './stageDiagnostics'

function puppet(id: string, overrides: Partial<Puppet> = {}): Puppet {
  return {
    id,
    name: id,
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
    ...overrides,
  }
}

function asset(id: string, naturalWidth = 200, naturalHeight = 300): PuppetAsset {
  return {
    url: '',
    image: { naturalWidth, naturalHeight, id } as unknown as HTMLImageElement,
    silhouette: { id: `${id}-silhouette` } as unknown as HTMLCanvasElement,
  }
}

function project(puppets: Puppet[]): TheatreProject {
  return {
    version: 1,
    selectedId: null,
    scene: 'traditional',
    lighting: { ...DEFAULT_LIGHTING },
    puppets,
  }
}

function performance(puppets: Puppet[], cues: PerformanceCue[]): Performance {
  return {
    format: 'shadowplay-performance',
    version: 1,
    title: '舞台診斷',
    cast: puppets.map((entry) => ({ id: entry.id, name: entry.name, role: entry.role ?? 'character' })),
    cues,
  }
}

function textContext() {
  return {
    font: '',
    save() {},
    restore() {},
    measureText(text: string) {
      return { width: text.length * 10 }
    },
  } as unknown as CanvasRenderingContext2D
}

function sample(
  puppets: Puppet[],
  assets: Record<string, PuppetAsset>,
  cues: PerformanceCue[],
  cueIndex = cues.length - 1,
  position: 'start' | 'middle' | 'end' = 'middle',
  reducedMotion = true,
): SampledPerformance {
  return samplePerformanceCue(performance(puppets, cues), project(puppets), assets, cueIndex, position, reducedMotion)
}

describe('performance frame diagnostics', () => {
  it('reports strong rear occlusion as neutral overlap data with actual draw order', () => {
    const rear = puppet('rear', { name: '後方角色' })
    const front = puppet('front', { name: '前方角色' })
    const assets = { rear: asset('rear'), front: asset('front') }
    const frame = sample([rear, front], assets, [
      { kind: 'enter', puppetId: 'rear', x: 600, y: 450, duration: 0 },
      { kind: 'enter', puppetId: 'front', x: 600, y: 450, duration: 0 },
      { kind: 'narrate', text: '站在一起', duration: 1 },
    ])

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())

    expect(diagnostics).toMatchObject({
      visibleCount: 2,
      stage: { width: 1200, height: 750, screen: { x: 112, y: 92, width: 976, height: 548 } },
      actors: [
        { id: 'rear', name: '後方角色', role: 'character', effectiveLayer: 200, drawOrder: 0 },
        { id: 'front', name: '前方角色', role: 'character', effectiveLayer: 200, drawOrder: 1 },
      ],
    })
    expect(diagnostics.overlaps).toHaveLength(1)
    expect(diagnostics.overlaps[0]).toMatchObject({ rearId: 'rear', frontId: 'front', rearRatio: 1, rearVisibleRatio: 1 })
    expect(diagnostics.overlaps[0].area).toBeCloseTo(64_066.6666667, 6)
    expect(diagnostics.overlaps[0].intersection).toMatchObject({ y: 295, height: 310 })
    expect(diagnostics.overlaps[0].intersection.width).toBeCloseTo(206.6666667, 6)
    expect(diagnostics.overlaps[0]).not.toHaveProperty('severity')
    expect(diagnostics.overlaps[0]).not.toHaveProperty('bad')
    expect(JSON.parse(JSON.stringify(diagnostics))).toEqual(diagnostics)
  })

  it('preserves a small intentional-looking overlap without judging it', () => {
    const rear = puppet('rear')
    const front = puppet('front', { x: 700, scale: 0.5 })
    const assets = { rear: asset('rear'), front: asset('front') }
    const frame = sample([rear, front], assets, [
      { kind: 'enter', puppetId: 'rear', x: 600, y: 450, duration: 0 },
      { kind: 'enter', puppetId: 'front', x: 700, y: 450, scale: 0.5, duration: 0 },
      { kind: 'narrate', text: '靠近一點', duration: 1 },
    ])

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())

    expect(diagnostics.overlaps).toHaveLength(1)
    expect(diagnostics.overlaps[0].area).toBeCloseTo(8525, 6)
    expect(diagnostics.overlaps[0].rearRatio).toBeCloseTo(0.13306451612903225, 6)
    expect(diagnostics.overlaps[0].frontId).toBe('front')
    expect(JSON.stringify(diagnostics.overlaps[0])).not.toMatch(/bad|severity|warning|problem|intentional/i)
  })

  it('includes rotation and jump lift in the actual actor AABB', () => {
    const actor = puppet('hero', { rotation: 30 })
    const assets = { hero: asset('hero') }
    const frame = sample([actor], assets, [
      { kind: 'enter', puppetId: 'hero', x: 600, y: 450, duration: 0 },
      { kind: 'action', puppetId: 'hero', action: 'jump', duration: 0.8 },
    ], 1, 'middle', false)

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())
    const actorDiagnostics = diagnostics.actors[0]

    expect(actorDiagnostics).toMatchObject({
      position: { x: 600, y: 450 },
      scale: 1,
      rotation: 30,
      actionOffset: { x: 0, y: -86 },
      clipped: false,
    })
    expect(actorDiagnostics.bounds.x).toBeCloseTo(433.010708275608, 6)
    expect(actorDiagnostics.bounds.y).toBeCloseTo(178.09939574674533, 6)
    expect(actorDiagnostics.bounds.width).toBeCloseTo(333.978583448784, 6)
    expect(actorDiagnostics.bounds.height).toBeCloseTo(371.80120850650934, 6)
    expect(actorDiagnostics.visibleArea).toBeCloseTo(actorDiagnostics.bounds.width * actorDiagnostics.bounds.height, 6)
    expect(actorDiagnostics.clippedArea).toBe(0)
  })

  it('includes wiggle rotation and lift in the actual actor AABB', () => {
    const actor = puppet('hero')
    const assets = { hero: asset('hero') }
    const story = performance([actor], [
      { kind: 'enter', puppetId: 'hero', x: 600, y: 450, duration: 0 },
      { kind: 'action', puppetId: 'hero', action: 'wiggle', duration: 0.8 },
    ])
    const frame = samplePerformanceAt(story, project([actor]), assets, 200, false)

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())
    const actorDiagnostics = diagnostics.actors[0]

    expect(frame.progress).toBe(0.25)
    expect(actorDiagnostics.rotation).toBeCloseTo(-6.44577519522176, 6)
    expect(actorDiagnostics.actionOffset.y).toBeCloseTo(-9.19238816, 6)
    expect(actorDiagnostics.bounds.y + actorDiagnostics.bounds.height / 2).toBeCloseTo(440.80761184, 6)
    expect(actorDiagnostics.bounds.width).toBeGreaterThan(206.6666667)
    expect(actorDiagnostics.bounds.height).toBeGreaterThan(310)
  })

  it('reports visible and clipped areas for a partially entered actor', () => {
    const actor = puppet('hero')
    const assets = { hero: asset('hero') }
    const story = performance([actor], [
      { kind: 'enter', puppetId: 'hero', x: 600, y: 450, from: 'left', duration: 2 },
    ])
    const frame = samplePerformanceAt(story, project([actor]), assets, 500)

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())
    const actorDiagnostics = diagnostics.actors[0]

    expect(actorDiagnostics.bounds.x).toBeCloseTo(-41.75, 6)
    expect(actorDiagnostics.visibleBounds).toMatchObject({ x: 112, y: 295, height: 310 })
    expect(actorDiagnostics.visibleBounds?.width).toBeCloseTo(52.9166667, 6)
    expect(actorDiagnostics.visibleArea).toBeCloseTo(16_404.1666667, 6)
    expect(actorDiagnostics.clippedArea).toBeCloseTo(47_662.5, 6)
    expect(actorDiagnostics.clipped).toBe(true)
    expect(diagnostics.visibleCount).toBe(1)
  })

  it('uses role defaults and does not boost a scenery speaker', () => {
    const character = puppet('hero')
    const prop = puppet('chest', { role: 'prop' })
    const scenery = puppet('tree', { role: 'scenery' })
    const assets = { hero: asset('hero'), chest: asset('chest'), tree: asset('tree') }
    const frame = sample([character, prop, scenery], assets, [
      { kind: 'enter', puppetId: 'hero', x: 600, y: 450, duration: 0 },
      { kind: 'enter', puppetId: 'chest', x: 500, y: 450, duration: 0 },
      { kind: 'enter', puppetId: 'tree', x: 400, y: 450, duration: 0 },
      { kind: 'say', puppetId: 'tree', text: '布景也能說話', duration: 1 },
    ])

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())

    expect(diagnostics.actors.map((entry) => entry.id)).toEqual(['tree', 'chest', 'hero'])
    expect(diagnostics.actors.map((entry) => entry.effectiveLayer)).toEqual([0, 100, 200])
    expect(diagnostics.actors.map((entry) => entry.drawOrder)).toEqual([0, 1, 2])
  })

  it('applies the speaker boost only to default-depth non-scenery actors', () => {
    const rear = puppet('rear', { layer: 200 })
    const speaker = puppet('speaker')
    const assets = { rear: asset('rear'), speaker: asset('speaker') }
    const cues: PerformanceCue[] = [
      { kind: 'enter', puppetId: 'rear', x: 600, y: 450, duration: 0 },
      { kind: 'enter', puppetId: 'speaker', x: 600, y: 450, duration: 0 },
      { kind: 'say', puppetId: 'speaker', text: '我在前面', duration: 1 },
    ]

    const boosted = diagnosePerformanceFrame(sample([rear, speaker], assets, cues), assets, textContext())
    const explicit = diagnosePerformanceFrame(sample([rear, { ...speaker, layer: 200 }], assets, cues), assets, textContext())

    expect(boosted.actors.map((entry) => [entry.id, entry.effectiveLayer])).toEqual([['rear', 200], ['speaker', 200.5]])
    expect(boosted.overlaps[0]).toMatchObject({ rearId: 'rear', frontId: 'speaker' })
    expect(explicit.actors.map((entry) => [entry.id, entry.effectiveLayer])).toEqual([['rear', 200], ['speaker', 200]])
    expect(explicit.overlaps[0]).toMatchObject({ rearId: 'rear', frontId: 'speaker' })
  })

  it('returns the real bubble layout with truncation and artwork overlap', () => {
    const speaker = puppet('speaker')
    const wall = puppet('wall', { scale: 5 })
    const assets = { speaker: asset('speaker'), wall: asset('wall', 1000, 1000) }
    const text = '台詞'.repeat(60)
    const frame = sample([speaker, wall], assets, [
      { kind: 'enter', puppetId: 'speaker', x: 600, y: 450, duration: 0 },
      { kind: 'enter', puppetId: 'wall', x: 600, y: 450, scale: 5, duration: 0 },
      { kind: 'say', puppetId: 'speaker', text, duration: 1 },
    ])

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())

    expect(diagnostics.bubble).toMatchObject({
      puppetId: 'speaker',
      bounds: { x: 447, y: 127, width: 306, height: 150 },
      side: 'above',
      truncated: true,
      speakerOverlap: { area: 0, ratio: 0 },
      artworkOverlaps: [{ id: 'wall', name: 'wall', area: 45_900, ratio: 1 }],
    })
    expect(diagnostics.bubble?.lines).toHaveLength(4)
    expect(diagnostics.bubble?.lines[3]).toMatch(/…$/)
  })

  it('reports actual speaker overlap when stage boundaries force the bubble inward', () => {
    const speaker = puppet('speaker', { scale: 5 })
    const assets = { speaker: asset('speaker', 1000, 1000) }
    const frame = sample([speaker], assets, [
      { kind: 'enter', puppetId: 'speaker', x: 600, y: 450, scale: 5, duration: 0 },
      { kind: 'say', puppetId: 'speaker', text: '你好', duration: 1 },
    ])

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())

    expect(diagnostics.bubble).toMatchObject({
      bounds: { x: 124, y: 336, width: 186, height: 60 },
      side: 'left',
      lines: ['你好'],
      truncated: false,
      speakerOverlap: { area: 11_160, ratio: 1 },
      artworkOverlaps: [],
    })
  })

  it('omits the bubble when the speaker is not visible', () => {
    const speaker = puppet('speaker')
    const assets = { speaker: asset('speaker') }
    const frame = sample([speaker], assets, [{ kind: 'say', puppetId: 'speaker', text: '尚未進場', duration: 1 }], 0)

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())

    expect(diagnostics.bubble).toBeNull()
    expect(diagnostics.visibleCount).toBe(0)
    expect(diagnostics.actors).toEqual([])
    expect(diagnostics.overlaps).toEqual([])
    expect(diagnostics.occupancy.mostCrowdedCell).toBeNull()
    expect(diagnostics.occupancy.emptyCellRatio).toBe(1)
  })

  it('builds a deterministic 12 by 8 occupancy grid from visible artwork', () => {
    const first = puppet('first', { x: 600, y: 450, scale: 0.2 })
    const second = puppet('second', { x: 610, y: 460, scale: 0.2 })
    const distant = puppet('distant', { x: 200, y: 150, scale: 0.2 })
    const assets = { first: asset('first'), second: asset('second'), distant: asset('distant') }
    const frame = sample([first, second, distant], assets, [
      { kind: 'enter', puppetId: 'first', x: 600, y: 450, scale: 0.2, duration: 0 },
      { kind: 'enter', puppetId: 'second', x: 610, y: 460, scale: 0.2, duration: 0 },
      { kind: 'enter', puppetId: 'distant', x: 200, y: 150, scale: 0.2, duration: 0 },
      { kind: 'narrate', text: '分開站', duration: 1 },
    ])

    const diagnostics = diagnosePerformanceFrame(frame, assets, textContext())
    const occupancy = diagnostics.occupancy

    expect(occupancy.columns).toBe(12)
    expect(occupancy.rows).toBe(8)
    expect(occupancy.grid).toHaveLength(8)
    expect(occupancy.grid.every((row) => row.length === 12)).toBe(true)
    expect(occupancy.grid[5][6]).toBe(2)
    expect(occupancy.grid[0][1]).toBe(1)
    expect(occupancy.mostCrowdedCell).toEqual({ column: 5, row: 4, count: 2 })
    expect(occupancy.emptyCellRatio).toBeCloseTo(88 / 96, 6)
    expect(occupancy.grid.flat().reduce((sum, count) => sum + count, 0)).toBe(12)
  })

  it('uses timeline milliseconds for the reported frame time', () => {
    const actor = puppet('hero')
    const assets = { hero: asset('hero') }
    const story = performance([actor], [
      { kind: 'enter', puppetId: 'hero', x: 600, y: 450, duration: 1 },
      { kind: 'narrate', text: '等待', duration: 1 },
    ])
    const frame = samplePerformanceAt(story, project([actor]), assets, performanceTimeline(story).durationMs + 10)

    expect(diagnosePerformanceFrame(frame, assets, textContext()).timeMs).toBe(2000)
  })
})
