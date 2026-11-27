import { describe, expect, it } from 'vitest'
import type { Puppet, PuppetAsset, TheatreProject } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import { movePuppet } from './stageMath'
import { applyPerformanceCue, createPerformanceProject } from './performancePlayback'
import { createExamplePerformance, type PerformanceCue } from './performance'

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
