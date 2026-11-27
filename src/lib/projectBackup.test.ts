import { describe, expect, it } from 'vitest'
import type { Puppet, TheatreProject } from '../types'
import { createProjectBackup, readProjectBackup } from './projectBackup'

function puppet(id = 'child-1'): Puppet {
  return {
    id,
    name: '孩子的角色',
    originalBlob: new Blob(['original'], { type: 'image/jpeg' }),
    processedBlob: new Blob(['processed'], { type: 'image/png' }),
    x: 500,
    y: 350,
    scale: 0.8,
    rotation: 15,
    flipX: true,
    visible: true,
    isExample: false,
  }
}

function project(): TheatreProject {
  return {
    version: 1,
    puppets: [puppet()],
    selectedId: 'child-1',
    scene: 'moonlight',
    lighting: { intensity: 70, softness: 30, silhouette: true },
  }
}

describe('project backups', () => {
  it('round-trips artwork, stage settings, and puppet transforms', async () => {
    const source = project()
    const file = new File([await createProjectBackup(source)], 'backup.json', { type: 'application/json' })
    const restored = await readProjectBackup(file)

    expect(restored).toEqual(source)
    expect(await restored.puppets[0].originalBlob.text()).toBe('original')
    expect(await restored.puppets[0].processedBlob.text()).toBe('processed')
  })

  it('accepts the bundled SVG examples', async () => {
    const source = project()
    source.puppets[0] = { ...puppet('example'), isExample: true, originalBlob: new Blob(['<svg/>'], { type: 'image/svg+xml' }), processedBlob: new Blob(['<svg/>'], { type: 'image/svg+xml' }) }
    source.selectedId = 'example'
    const file = new File([await createProjectBackup(source)], 'examples.json')
    expect((await readProjectBackup(file)).puppets[0].originalBlob.type).toBe('image/svg+xml')
  })

  it('rejects unrelated, malformed, and unsafe artwork backups', async () => {
    await expect(readProjectBackup(new File(['{}'], 'other.json'))).rejects.toThrow('不是 ShadowPlay')
    await expect(readProjectBackup(new File(['{'], 'broken.json'))).rejects.toThrow('無法讀取備份')

    const source = project()
    source.puppets[0].processedBlob = new Blob(['<svg/>'], { type: 'image/svg+xml' })
    const file = new File([await createProjectBackup(source)], 'unsafe.json')
    await expect(readProjectBackup(file)).rejects.toThrow('不支援的圖片格式')
  })

  it('rejects duplicate character identifiers', async () => {
    const source = project()
    source.puppets.push(puppet())
    const file = new File([await createProjectBackup(source)], 'duplicate.json')
    await expect(readProjectBackup(file)).rejects.toThrow('編號重複')
  })
})
