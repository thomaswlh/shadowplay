import type { TheatreProject } from '../types'
import { isBuiltInScene, isSceneId } from '../types'

const DATABASE_NAME = 'shadowplay-theatre'
const STORE_NAME = 'projects'
const PROJECT_KEY = 'current'
const STATE_KEY = 'shadowplay-project-state'

let databasePromise: Promise<IDBDatabase> | null = null
let databaseInstance: IDBDatabase | null = null
const persistedPuppetIds = new Set<string>()
let latestStateProject: TheatreProject | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLocalPuppet(value: unknown): value is Record<string, unknown> & { id: string } {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string'
    && ['x', 'y', 'scale', 'rotation'].every((key) => typeof value[key] === 'number' && Number.isFinite(value[key]))
    && (value.scale as number) > 0
    && typeof value.flipX === 'boolean' && typeof value.visible === 'boolean' && typeof value.isExample === 'boolean'
    && (value.role === undefined || value.role === 'character' || value.role === 'prop' || value.role === 'scenery')
    && (value.layer === undefined || (typeof value.layer === 'number' && Number.isSafeInteger(value.layer)))
}

function isLocalBackground(value: unknown): value is Record<string, unknown> & { id: string; name: string; width: number; height: number } {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string'
    && typeof value.width === 'number' && Number.isFinite(value.width) && value.width > 0
    && typeof value.height === 'number' && Number.isFinite(value.height) && value.height > 0
}

function readLocalState(): TheatreProject | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null')
    if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.puppets)
      || !isSceneId(parsed.scene)
      || !isRecord(parsed.lighting)
      || (parsed.selectedId !== null && typeof parsed.selectedId !== 'string')) return null
    const lighting = parsed.lighting
    if (!['intensity', 'softness'].every((key) => typeof lighting[key] === 'number' && Number.isFinite(lighting[key]) && lighting[key] >= 0 && lighting[key] <= 100)
      || typeof lighting.silhouette !== 'boolean') return null
    return parsed as unknown as TheatreProject
  } catch {
    return null
  }
}

export function saveProjectState(project: TheatreProject): void {
  latestStateProject = project
  const state = {
    ...project,
    puppets: project.puppets.filter((puppet) => persistedPuppetIds.has(puppet.id)).map((puppet) => ({
      id: puppet.id,
      name: puppet.name,
      x: puppet.x,
      y: puppet.y,
      scale: puppet.scale,
      rotation: puppet.rotation,
      flipX: puppet.flipX,
      visible: puppet.visible,
      isExample: puppet.isExample,
      ...(puppet.role ? { role: puppet.role } : {}),
      ...(puppet.layer !== undefined ? { layer: puppet.layer } : {}),
    })),
    backgrounds: project.backgrounds?.map(({ id, name, width, height }) => ({ id, name, width, height })),
  }
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
  } catch {
    return
  }
}

function mergeLocalState(saved: TheatreProject): TheatreProject {
  const local = readLocalState()
  if (!local) return saved
  const localPuppets = new Map(local.puppets.filter(isLocalPuppet).map((puppet) => [puppet.id, puppet]))
  const puppets = saved.puppets.map((puppet) => {
    const recent = localPuppets.get(puppet.id)
    return recent ? { ...puppet, ...recent, originalBlob: puppet.originalBlob, processedBlob: puppet.processedBlob } : puppet
  })
  const selectedId = local.selectedId && puppets.some((puppet) => puppet.id === local.selectedId) ? local.selectedId : saved.selectedId
  const localBackgrounds = Array.isArray(local.backgrounds) ? local.backgrounds.filter(isLocalBackground) : undefined
  const backgrounds = saved.backgrounds === undefined
    ? undefined
    : localBackgrounds === undefined
      ? saved.backgrounds
      : saved.backgrounds.flatMap((background) => {
        const recent = localBackgrounds.find((entry) => entry.id === background.id)
        return recent ? [{ ...background, name: recent.name, width: recent.width, height: recent.height }] : []
      })
  const localSceneExists = isBuiltInScene(local.scene) || backgrounds?.some((background) => background.id === local.scene)
  const savedSceneExists = isBuiltInScene(saved.scene) || backgrounds?.some((background) => background.id === saved.scene)
  const scene = localSceneExists ? local.scene : savedSceneExists ? saved.scene : 'traditional'
  return { ...saved, puppets, selectedId, scene, lighting: local.lighting, ...(backgrounds === undefined ? {} : { backgrounds }) }
}

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('這個瀏覽器不支援本機作品儲存。'))
      return
    }

    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => {
      const database = request.result
      database.onversionchange = () => {
        database.close()
        databasePromise = null
        databaseInstance = null
      }
      databaseInstance = database
      resolve(database)
    }
    request.onerror = () => reject(new Error('無法開啟本機作品儲存。'))
    request.onblocked = () => reject(new Error('作品儲存被其他視窗阻擋，請關閉重複的 ShadowPlay 視窗。'))
  }).catch((reason) => {
    databasePromise = null
    throw reason
  })

  return databasePromise
}

export async function loadProject(): Promise<TheatreProject | null> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(PROJECT_KEY)
    request.onsuccess = () => {
      const saved = (request.result as TheatreProject | undefined) ?? null
      if (!saved) {
        resolve(null)
        return
      }
      saved.puppets.forEach((puppet) => persistedPuppetIds.add(puppet.id))
      const merged = mergeLocalState(saved)
      latestStateProject = merged
      saveProjectState(merged)
      resolve(merged)
    }
    request.onerror = () => reject(new Error('無法讀取已儲存的作品。'))
  })
}

export function saveProject(project: TheatreProject): Promise<void> {
  const write = (database: IDBDatabase) => new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(project, PROJECT_KEY)
    transaction.oncomplete = () => {
      project.puppets.forEach((puppet) => persistedPuppetIds.add(puppet.id))
      saveProjectState(latestStateProject ?? project)
      resolve()
    }
    transaction.onerror = () => reject(new Error('作品儲存失敗，可能是本機空間不足。'))
    transaction.onabort = () => reject(new Error('作品儲存中止，已保留在目前畫面。'))
  })
  return databaseInstance ? write(databaseInstance) : openDatabase().then(write)
}
