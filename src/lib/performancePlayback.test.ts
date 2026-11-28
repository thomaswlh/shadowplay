import { describe, expect, it } from 'vitest'
import type { Puppet, PuppetAsset, TheatreProject } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import { movePuppet, puppetBounds } from './stageMath'
import { applyPerformanceCue, createPerformanceProject } from './performancePlayback'
import { createExamplePerformance, type Performance, type PerformanceCue } from './performance'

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
  visible: false,
  isExample: false,
}

const project: TheatreProject = {
  version: 1,
  selectedId: null,
  scene: 'traditional',
  lighting: { ...DEFAULT_LIGHTING },
  puppets: [puppet],
}

const image = { naturalWidth: 200, naturalHeight: 300 } as HTMLImageElement
const assets: Record<string, PuppetAsset> = {
  dino: { url: '', image, silhouette: {} as HTMLCanvasElement },
}

function overlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return Math.max(0, Math.min(a.x + a.width / 2, b.x + b.width / 2) - Math.max(a.x - a.width / 2, b.x - b.width / 2))
    * Math.max(0, Math.min(a.y + a.height / 2, b.y + b.height / 2) - Math.max(a.y - a.height / 2, b.y - b.height / 2))
}

describe('performance playback', () => {
  it('uses immediate staging for reduced-motion entrances and exits', () => {
    const performance = createExamplePerformance([puppet])
    const stage = createPerformanceProject(performance, project)
    const enter: PerformanceCue = { kind: 'enter', puppetId: 'dino', x: 700, y: 420, from: 'left', duration: 1.5 }
    const target = movePuppet(puppet, image, enter.x, enter.y)
    const entered = applyPerformanceCue(stage, enter, 0.1, assets, true)
    expect(entered.puppets[0]).toMatchObject({ ...target, visible: true })

    const exit: PerformanceCue = { kind: 'exit', puppetId: 'dino', to: 'right', duration: 1.5 }
    const exited = applyPerformanceCue(entered, exit, 0.1, assets, true)
    expect(exited.puppets[0].visible).toBe(false)
  })

  it('interpolates explicit scale and layer without changing the saved project', () => {
    const source = { ...project, puppets: [{ ...puppet, visible: true, role: 'character' as const, layer: 4 }] }
    const performance: Performance = {
      format: 'shadowplay-performance',
      version: 1,
      title: '大小與層次',
      cast: [{ id: 'dino', name: '小恐龍', role: 'character' }],
      cues: [],
    }
    const stage = createPerformanceProject(performance, source)
    const halfway = applyPerformanceCue(stage, { kind: 'move', puppetId: 'dino', x: 700, y: 420, scale: 1.2, layer: 25, duration: 1 }, 0.5, assets)
    expect(halfway.puppets[0].scale).toBeCloseTo(1)
    expect(halfway.puppets[0].layer).toBe(25)
    const finished = applyPerformanceCue(halfway, { kind: 'move', puppetId: 'dino', x: 700, y: 420, scale: 1.2, layer: 25, duration: 1 }, 1, assets)
    expect(finished.puppets[0]).toMatchObject({ x: 700, y: 420, scale: 1.2, layer: 25 })
    expect(source.puppets[0]).toMatchObject({ scale: 0.8, layer: 4, visible: true })
    expect(stage.puppets[0]).not.toBe(source.puppets[0])
  })

  it('preserves intentional overlap when entrances are explicit', () => {
    const other = { ...puppet, id: 'rabbit', name: '月兔' }
    const source = { ...project, puppets: [puppet, other] }
    const stage = createPerformanceProject(createExamplePerformance([puppet, other]), source)
    const first = applyPerformanceCue(stage, { kind: 'enter', puppetId: 'dino', x: 600, y: 450, duration: 1 }, 1, assets, true)
    const second = applyPerformanceCue(first, { kind: 'enter', puppetId: 'rabbit', x: 600, y: 450, duration: 1 }, 1, { ...assets, rabbit: assets.dino }, true)
    expect(second.puppets[0]).toMatchObject({ x: 600, y: 450 })
    expect(second.puppets[1]).toMatchObject({ x: 600, y: 450 })
  })

  it('assists only implicit entrances using actual dimensions and occupied artwork', () => {
    const entrant: Puppet = { ...puppet, id: 'chest', name: '寶箱', x: 600, y: 455, role: 'prop' }
    const wide = { naturalWidth: 1000, naturalHeight: 100 } as HTMLImageElement
    const stageAssets = { ...assets, chest: { url: '', image: wide, silhouette: {} as HTMLCanvasElement } }
    const source = { ...project, puppets: [puppet, entrant] }
    const stage = createPerformanceProject(createExamplePerformance([puppet, entrant]), source)
    const occupied = applyPerformanceCue(stage, { kind: 'enter', puppetId: 'dino', x: 420, y: 450, duration: 1 }, 1, assets, true)
    const placed = applyPerformanceCue(occupied, { kind: 'enter', puppetId: 'chest', x: 600, y: 455, autoPlace: true, duration: 1 }, 1, stageAssets, true)
    const chest = placed.puppets[1]
    const bounds = puppetBounds(chest, wide)
    expect(chest.scale).toBeLessThan(0.8)
    expect(bounds.width).toBeLessThanOrEqual(390.01)
    const occupiedBounds = { ...placed.puppets[0], ...puppetBounds(placed.puppets[0], image) }
    expect(overlap({ ...chest, ...bounds }, occupiedBounds)).toBe(0)
    expect(placed.puppets[0]).toMatchObject({ x: 420, y: 450 })
    expect(source.puppets[1]).toMatchObject({ x: 600, y: 455, visible: false })
  })

  it('canonicalizes performance roles in an isolated playback clone', () => {
    const source = { ...project, puppets: [{ ...puppet, role: 'prop' as const, layer: 12, visible: true }] }
    const performance = createExamplePerformance([source.puppets[0]])
    performance.cast[0].role = 'scenery'
    const stage = createPerformanceProject(performance, source)
    expect(stage.puppets[0]).toMatchObject({ role: 'scenery', layer: 12, visible: false })
    expect(source.puppets[0]).toMatchObject({ role: 'prop', layer: 12, visible: true })
  })

  it('carries custom backgrounds without mutating the saved project', () => {
    const background = { id: 'background:garden' as const, name: '院子', blob: new Blob(), width: 640, height: 400 }
    const source = { ...project, backgrounds: [background] }
    const performance = createExamplePerformance([puppet], [background])
    const stage = createPerformanceProject(performance, source)

    expect(stage.backgrounds).toEqual([background])
    expect(stage.puppets[0].visible).toBe(false)
    expect(source.puppets[0].visible).toBe(false)
    expect(source.scene).toBe('traditional')
    expect(applyPerformanceCue(stage, { kind: 'scene', scene: background.id, duration: 2 }, 0.49, assets).scene).toBe('traditional')
    expect(applyPerformanceCue(stage, { kind: 'scene', scene: background.id, duration: 2 }, 0.5, assets).scene).toBe(background.id)
  })

  it('interpolates lighting across a cue', () => {
    const stage = { ...project, lighting: { intensity: 40, softness: 20, silhouette: false } }
    const halfway = applyPerformanceCue(stage, { kind: 'light', intensity: 80, softness: 60, silhouette: true, duration: 1 }, 0.5, assets)

    expect(halfway.lighting).toEqual({ intensity: 60, softness: 40, silhouette: true })
    expect(stage.lighting).toEqual({ intensity: 40, softness: 20, silhouette: false })
  })

  it('moves missing assets and accounts for puppet width at the stage edge', () => {
    const enter: PerformanceCue = { kind: 'enter', puppetId: 'dino', x: 700, y: 420, from: 'left', duration: 1.5 }
    const withoutAsset = applyPerformanceCue(project, enter, 0, {})
    const withAsset = applyPerformanceCue(project, enter, 0, assets)

    expect(withoutAsset.puppets[0].x).toBe(-8)
    expect(withAsset.puppets[0].x).toBeCloseTo(112 - (310 * puppet.scale * (200 / 300)) / 2 - 24)
    expect(applyPerformanceCue(withoutAsset, { kind: 'move', puppetId: 'dino', x: 800, y: 300, duration: 1 }, 1, {}).puppets[0]).toMatchObject({ x: 800, y: 300 })
  })

  it('retains eased movement when reduced motion is not requested', () => {
    const enter: PerformanceCue = { kind: 'enter', puppetId: 'dino', x: 700, y: 420, from: 'left', duration: 1.5 }
    const target = movePuppet(puppet, image, enter.x, enter.y)
    const moving = applyPerformanceCue(project, enter, 0.1, assets)
    expect(moving.puppets[0].x).toBeLessThan(target.x)
    expect(moving.puppets[0].visible).toBe(true)
  })
})
