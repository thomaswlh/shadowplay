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

  it('round-trips custom backgrounds and their selected scene', async () => {
    const source = project()
    source.scene = 'background:garden'
    source.backgrounds = [{ id: source.scene, name: '奶奶家的院子', blob: new Blob(['background'], { type: 'image/png' }), width: 640, height: 400 }]
    const file = new File([await createProjectBackup(source)], 'background-backup.json', { type: 'application/json' })
    const restored = await readProjectBackup(file)

    expect(restored).toEqual(source)
    expect(await restored.backgrounds![0].blob.text()).toBe('background')
  })

  it('reads old backups without adding a backgrounds field', async () => {
    const source = project()
    const backup = JSON.parse(await (await createProjectBackup(source)).text())
    delete backup.project.backgrounds
    const restored = await readProjectBackup(new File([JSON.stringify(backup)], 'old-backup.json'))

    expect(restored).toEqual(source)
    expect(restored).not.toHaveProperty('backgrounds')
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
