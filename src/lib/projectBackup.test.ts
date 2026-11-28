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
  it('round-trips artwork, stage settings, transforms, roles, and layers', async () => {
    const source = project()
    source.puppets[0] = { ...source.puppets[0], role: 'prop', layer: 12 }
    const file = new File([await createProjectBackup(source)], 'backup.json', { type: 'application/json' })
    const restored = await readProjectBackup(file)

    expect(restored).toEqual(source)
    expect(restored.puppets[0]).toMatchObject({ role: 'prop', layer: 12 })
    expect(await restored.puppets[0].originalBlob.text()).toBe('original')
    expect(await restored.puppets[0].processedBlob.text()).toBe('processed')
  })

  it('accepts projects beyond the former puppet and background count caps', async () => {
    const source = project()
    source.puppets = Array.from({ length: 101 }, (_, index) => ({
      ...puppet(`child-${index}`),
      role: index % 3 === 0 ? 'scenery' as const : index % 3 === 1 ? 'prop' as const : 'character' as const,
      layer: index,
    }))
    source.selectedId = 'child-0'
    source.backgrounds = Array.from({ length: 31 }, (_, index) => ({
      id: `background:garden-${index}` as const,
      name: `院子${index}`,
      blob: new Blob(['background'], { type: 'image/png' }),
      width: 640,
      height: 400,
    }))
    source.scene = 'background:garden-0'
    const restored = await readProjectBackup(new File([await createProjectBackup(source)], 'large-project.json'))
    expect(restored).toEqual(source)
  })

  it('round-trips custom backgrounds and their selected scene', async () => {
    const source = project()
    source.scene = 'background:garden'
    source.backgrounds = [{ id: source.scene, name: '奶奶家的院子', blob: new Blob(['background'], { type: 'image/png' }), width: 640, height: 400 }]
    const file = new File([await createProjectBackup(source)], 'background-backup.json', { type: 'application/json' })
    const restored = await readProjectBackup(file)

    expect(restored).toEqual(source)
    expect(await restored.backgrounds![0].blob.text()).toBe('background')
  })

  it('reads old backups without adding staging or backgrounds fields', async () => {
    const source = project()
    const backup = JSON.parse(await (await createProjectBackup(source)).text())
    delete backup.project.backgrounds
    delete backup.project.puppets[0].role
    delete backup.project.puppets[0].layer
    const restored = await readProjectBackup(new File([JSON.stringify(backup)], 'old-backup.json'))

    expect(restored).toEqual(source)
    expect(restored).not.toHaveProperty('backgrounds')
    expect(restored.puppets[0]).not.toHaveProperty('role')
    expect(restored.puppets[0]).not.toHaveProperty('layer')
  })

  it('rejects malformed optional staging metadata', async () => {
    const source = project()
    const backup = JSON.parse(await (await createProjectBackup(source)).text())
    const invalidRole = structuredClone(backup)
    invalidRole.project.puppets[0].role = 'background'
    await expect(readProjectBackup(new File([JSON.stringify(invalidRole)], 'invalid-role.json'))).rejects.toThrow('角色資料不完整')
    const invalidLayer = structuredClone(backup)
    invalidLayer.project.puppets[0].layer = 1.5
    await expect(readProjectBackup(new File([JSON.stringify(invalidLayer)], 'invalid-layer.json'))).rejects.toThrow('角色資料不完整')
  })

  it('rejects unsafe, duplicate, and missing custom backgrounds', async () => {
    const source = project()
    source.scene = 'background:garden'
    source.backgrounds = [{ id: source.scene, name: '院子', blob: new Blob(['background'], { type: 'image/png' }), width: 640, height: 400 }]
    const backup = JSON.parse(await (await createProjectBackup(source)).text())

    const unsafe = structuredClone(backup)
    unsafe.project.backgrounds[0].image = 'data:image/svg+xml;base64,PHN2Zy8+'
    await expect(readProjectBackup(new File([JSON.stringify(unsafe)], 'unsafe.json'))).rejects.toThrow('不支援的圖片格式')

    const duplicate = structuredClone(backup)
    duplicate.project.backgrounds.push(duplicate.project.backgrounds[0])
    await expect(readProjectBackup(new File([JSON.stringify(duplicate)], 'duplicate.json'))).rejects.toThrow('背景編號重複')

    const missing = structuredClone(backup)
    missing.project.backgrounds = []
    await expect(readProjectBackup(new File([JSON.stringify(missing)], 'missing.json'))).rejects.toThrow('目前背景不存在')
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
