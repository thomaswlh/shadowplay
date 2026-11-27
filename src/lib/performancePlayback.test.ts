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

  it('retains eased movement when reduced motion is not requested', () => {
    const enter: PerformanceCue = { kind: 'enter', puppetId: 'dino', x: 700, y: 420, from: 'left', duration: 1.5 }
    const target = movePuppet(puppet, image, enter.x, enter.y)
    const moving = applyPerformanceCue(project, enter, 0.1, assets)
    expect(moving.puppets[0].x).toBeLessThan(target.x)
    expect(moving.puppets[0].visible).toBe(true)
  })
})
