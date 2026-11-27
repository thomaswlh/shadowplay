import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveProject } from './storage'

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
