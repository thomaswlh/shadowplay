import type { TheatreProject } from '../types'

const DATABASE_NAME = 'shadowplay-theatre'
const STORE_NAME = 'projects'
const PROJECT_KEY = 'current'

let databasePromise: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise

  databasePromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('這個瀏覽器不支援本機作品儲存。'))
      return
    }

    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('無法開啟本機作品儲存。'))
    request.onblocked = () => reject(new Error('作品儲存被其他視窗阻擋，請關閉重複的 ShadowPlay 視窗。'))
  })

  return databasePromise
}

export async function loadProject(): Promise<TheatreProject | null> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(PROJECT_KEY)
    request.onsuccess = () => resolve((request.result as TheatreProject | undefined) ?? null)
    request.onerror = () => reject(new Error('無法讀取已儲存的作品。'))
  })
}

export async function saveProject(project: TheatreProject): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(project, PROJECT_KEY)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(new Error('作品儲存失敗，可能是本機空間不足。'))
    transaction.onabort = () => reject(new Error('作品儲存中止，已保留在目前畫面。'))
  })
}
