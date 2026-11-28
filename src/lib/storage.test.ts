import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveProject, saveProjectState } from './storage'

function mockDatabase() {
  const database = {
    transaction: vi.fn(),
    onversionchange: null,
    close: vi.fn(),
  }
  vi.stubGlobal('window', { indexedDB: {} })
  return database
}

afterEach(() => vi.unstubAllGlobals())

describe('local project storage', () => {
  it('keeps background metadata lightweight without storing image blobs', () => {
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { setItem })
    const project = {
      version: 1 as const,
      puppets: [],
      selectedId: null,
      scene: 'background:garden' as const,
      lighting: { intensity: 70, softness: 30, silhouette: false },
      backgrounds: [{ id: 'background:garden' as const, name: '院子', blob: new Blob(['image']), width: 640, height: 400 }],
    }

    saveProjectState(project)
    const state = JSON.parse(setItem.mock.calls[0][1])
    expect(state.backgrounds).toEqual([{ id: 'background:garden', name: '院子', width: 640, height: 400 }])
    expect(state.backgrounds[0]).not.toHaveProperty('blob')
  })

  it('merges saved background blobs with recent metadata without resurrecting unsaved additions', async () => {
    vi.resetModules()
    vi.stubGlobal('window', { indexedDB: {} })
    const saved = {
      version: 1 as const,
      puppets: [],
      selectedId: null,
      scene: 'background:garden' as const,
      lighting: { intensity: 70, softness: 30, silhouette: false },
      backgrounds: [{ id: 'background:garden' as const, name: '院子', blob: new Blob(['saved']), width: 640, height: 400 }],
    }
    const local = {
      version: 1,
      puppets: [],
      selectedId: null,
      scene: 'background:new',
      lighting: { intensity: 55, softness: 40, silhouette: false },
      backgrounds: [
        { id: 'background:garden', name: '奶奶家的院子', width: 640, height: 400 },
        { id: 'background:new', name: '尚未保存', width: 100, height: 100 },
      ],
    }
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(local), setItem: vi.fn() })
    const database = { transaction: vi.fn(), close: vi.fn(), onversionchange: null }
    const get = { result: saved, onsuccess: null as (() => void) | null, onerror: null }
    database.transaction.mockImplementation(() => ({ objectStore: () => ({ get: () => {
      queueMicrotask(() => get.onsuccess?.())
      return get
    } }) }))
    vi.stubGlobal('indexedDB', { open: vi.fn(() => {
      const request = { result: database, onsuccess: null as (() => void) | null, onerror: null }
      queueMicrotask(() => request.onsuccess?.())
      return request
    }) })

    const { loadProject } = await import('./storage')
    const loaded = await loadProject()
    expect(loaded?.backgrounds).toEqual([{ ...saved.backgrounds[0], name: '奶奶家的院子' }])
    expect(loaded?.backgrounds?.[0].blob).toBe(saved.backgrounds[0].blob)
    expect(loaded?.scene).toBe('background:garden')
    expect(loaded?.lighting).toEqual(local.lighting)
  })

  it('honors a recent background deletion and falls back from its stale scene', async () => {
    vi.resetModules()
    vi.stubGlobal('window', { indexedDB: {} })
    const saved = {
      version: 1 as const,
      puppets: [],
      selectedId: null,
      scene: 'background:garden' as const,
      lighting: { intensity: 70, softness: 30, silhouette: false },
      backgrounds: [{ id: 'background:garden' as const, name: '院子', blob: new Blob(['saved']), width: 640, height: 400 }],
    }
    const local = { ...saved, backgrounds: [], scene: 'background:new' }
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(local), setItem: vi.fn() })
    const database = { transaction: vi.fn(), close: vi.fn(), onversionchange: null }
    const get = { result: saved, onsuccess: null as (() => void) | null, onerror: null }
    database.transaction.mockImplementation(() => ({ objectStore: () => ({ get: () => {
      queueMicrotask(() => get.onsuccess?.())
      return get
    } }) }))
    vi.stubGlobal('indexedDB', { open: vi.fn(() => {
      const request = { result: database, onsuccess: null as (() => void) | null, onerror: null }
      queueMicrotask(() => request.onsuccess?.())
      return request
    }) })

    const { loadProject } = await import('./storage')
    const loaded = await loadProject()
    expect(loaded?.backgrounds).toEqual([])
    expect(loaded?.scene).toBe('traditional')
  })

  it('persists role and layer in lightweight local state', async () => {
    vi.resetModules()
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { setItem, getItem: () => null })
    const database = { transaction: vi.fn(), close: vi.fn(), onversionchange: null }
    database.transaction.mockImplementation(() => {
      const transaction = {
        objectStore: () => ({ put: vi.fn() }),
        oncomplete: null as (() => void) | null,
        onerror: null,
        onabort: null,
      }
      queueMicrotask(() => transaction.oncomplete?.())
      return transaction
    })
    vi.stubGlobal('window', { indexedDB: {} })
    vi.stubGlobal('indexedDB', { open: vi.fn(() => {
      const request = { result: database, onsuccess: null as (() => void) | null, onerror: null }
      queueMicrotask(() => request.onsuccess?.())
      return request
    }) })
    const storage = await import('./storage')
    await storage.saveProject({
      version: 1,
      puppets: [{
        id: 'tree', name: '大樹', originalBlob: new Blob(), processedBlob: new Blob(), x: 300, y: 350,
        scale: 0.5, rotation: 0, flipX: false, visible: true, isExample: false, role: 'scenery', layer: 0,
      }],
      selectedId: 'tree',
      scene: 'traditional',
      lighting: { intensity: 70, softness: 30, silhouette: false },
    })
    const state = JSON.parse(setItem.mock.calls[0][1])
    expect(state.puppets[0]).toMatchObject({ role: 'scenery', layer: 0 })
    expect(state.puppets[0]).not.toHaveProperty('originalBlob')
  })

  it('retries opening IndexedDB after a transient failure', async () => {
    const database = mockDatabase()
    const firstRequest: Record<string, unknown> = {}
    const secondRequest: Record<string, unknown> = { result: database }
    const open = vi.fn()
      .mockImplementationOnce(() => {
        queueMicrotask(() => (firstRequest.onerror as () => void)())
        return firstRequest
      })
      .mockImplementationOnce(() => {
        queueMicrotask(() => (secondRequest.onsuccess as () => void)())
        return secondRequest
      })
    vi.stubGlobal('indexedDB', { open })
    database.transaction.mockImplementation(() => {
      const transaction = {
        objectStore: () => ({ put: vi.fn() }),
        oncomplete: null as (() => void) | null,
        onerror: null,
        onabort: null,
      }
      queueMicrotask(() => transaction.oncomplete?.())
      return transaction
    })
    const project = { version: 1 as const, puppets: [], selectedId: null, scene: 'traditional' as const, lighting: { intensity: 70, softness: 30, silhouette: false } }

    await expect(saveProject(project)).rejects.toThrow('無法開啟本機作品儲存')
    await expect(saveProject(project)).resolves.toBeUndefined()
    expect(open).toHaveBeenCalledTimes(2)
  })
})
