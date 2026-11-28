import type { LightingSettings, Puppet, SceneId, TheatreBackground, TheatreProject } from '../types'
import { isBuiltInScene, isSceneId } from '../types'

const FORMAT = 'shadowplay-project'
const MAX_BACKUP_BYTES = 150 * 1024 * 1024
const MAX_IMAGE_BYTES = 30 * 1024 * 1024

interface BackupPuppet extends Omit<Puppet, 'originalBlob' | 'processedBlob'> {
  original: string
  processed: string
}

interface BackupBackground extends Omit<TheatreBackground, 'blob'> {
  image: string
}

interface ProjectBackup {
  format: typeof FORMAT
  version: 1
  exportedAt: string
  project: Omit<TheatreProject, 'puppets' | 'backgrounds'> & { puppets: BackupPuppet[], backgrounds?: BackupBackground[] }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isLighting(value: unknown): value is LightingSettings {
  return isRecord(value)
    && isFiniteNumber(value.intensity) && value.intensity >= 0 && value.intensity <= 100
    && isFiniteNumber(value.softness) && value.softness >= 0 && value.softness <= 100
    && typeof value.silhouette === 'boolean'
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 32_768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32_768))
  }
  return `data:${blob.type};base64,${btoa(binary)}`
}

function dataUrlToBlob(value: unknown, allowSvg: boolean): Blob {
  if (typeof value !== 'string' || value.length > MAX_IMAGE_BYTES * 1.4) throw new Error('備份中的圖片太大或格式不完整。')
  const match = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (!match || (!allowSvg && match[1] === 'image/svg+xml')) throw new Error('備份包含不支援的圖片格式。')
  let binary: string
  try {
    binary = atob(match[2])
  } catch {
    throw new Error('備份中的圖片資料損毀。')
  }
  if (binary.length > MAX_IMAGE_BYTES) throw new Error('備份中的單張圖片超過 30 MB。')
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  if (bytes.length === 0) throw new Error('備份中有空白圖片。')
  return new Blob([bytes], { type: match[1] })
}

function parseBackground(value: unknown): TheatreBackground {
  if (!isRecord(value) || !isSceneId(value.id) || isBuiltInScene(value.id)
    || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 100
    || !isFiniteNumber(value.width) || value.width < 1 || value.width > 1600
    || !isFiniteNumber(value.height) || value.height < 1 || value.height > 1600) {
    throw new Error('備份中的背景資料不完整。')
  }
  return { id: value.id as SceneId, name: value.name.trim(), blob: dataUrlToBlob(value.image, false), width: value.width, height: value.height }
}

function parsePuppet(value: unknown): Puppet {
  if (!isRecord(value)
    || typeof value.id !== 'string' || value.id.length === 0 || value.id.length > 100
    || typeof value.name !== 'string' || value.name.trim().length === 0 || value.name.length > 100
    || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)
    || !isFiniteNumber(value.scale) || value.scale < 0.1 || value.scale > 5
    || !isFiniteNumber(value.rotation)
    || typeof value.flipX !== 'boolean' || typeof value.visible !== 'boolean' || typeof value.isExample !== 'boolean'
    || (value.role !== undefined && value.role !== 'character' && value.role !== 'prop' && value.role !== 'scenery')
    || (value.layer !== undefined && (typeof value.layer !== 'number' || !Number.isSafeInteger(value.layer)))) {
    throw new Error('備份中的角色資料不完整。')
  }
  return {
    id: value.id,
    name: value.name,
    originalBlob: dataUrlToBlob(value.original, value.isExample),
    processedBlob: dataUrlToBlob(value.processed, value.isExample),
    x: value.x,
    y: value.y,
    scale: value.scale,
    rotation: value.rotation,
    flipX: value.flipX,
    visible: value.visible,
    isExample: value.isExample,
    ...(value.role === 'character' || value.role === 'prop' || value.role === 'scenery' ? { role: value.role } : {}),
    ...(typeof value.layer === 'number' && Number.isSafeInteger(value.layer) ? { layer: value.layer } : {}),
  }
}

export async function createProjectBackup(project: TheatreProject): Promise<Blob> {
  const backgrounds = project.backgrounds === undefined ? undefined : await Promise.all(project.backgrounds.map(async (background) => ({
    id: background.id,
    name: background.name,
    width: background.width,
    height: background.height,
    image: await blobToDataUrl(background.blob),
  })))
  const backup: ProjectBackup = {
    format: FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    project: {
      version: 1,
      selectedId: project.selectedId,
      scene: project.scene,
      lighting: { ...project.lighting },
      ...(backgrounds === undefined ? {} : { backgrounds }),
      puppets: await Promise.all(project.puppets.map(async (puppet) => ({
        id: puppet.id,
        name: puppet.name,
        original: await blobToDataUrl(puppet.originalBlob),
        processed: await blobToDataUrl(puppet.processedBlob),
        x: puppet.x,
        y: puppet.y,
        scale: puppet.scale,
        rotation: puppet.rotation,
        flipX: puppet.flipX,
        visible: puppet.visible,
        isExample: puppet.isExample,
        ...(puppet.role ? { role: puppet.role } : {}),
        ...(puppet.layer !== undefined ? { layer: puppet.layer } : {}),
      }))),
    },
  }
  const text = JSON.stringify(backup)
  if (text.length > MAX_BACKUP_BYTES) throw new Error('作品超過備份上限 150 MB，請先下載原圖與去背 PNG。')
  return new Blob([text], { type: 'application/json' })
}

export async function readProjectBackup(file: File): Promise<TheatreProject> {
  if (file.size === 0 || file.size > MAX_BACKUP_BYTES) throw new Error('請選擇 150 MB 以下的 ShadowPlay 備份檔。')
  let parsed: unknown
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error('無法讀取備份，請選擇 ShadowPlay 匯出的 .json 檔案。')
  }
  if (!isRecord(parsed) || parsed.format !== FORMAT || parsed.version !== 1 || !isRecord(parsed.project)) {
    throw new Error('這不是 ShadowPlay 的作品備份。')
  }
  const source = parsed.project
  if (source.version !== 1 || !Array.isArray(source.puppets)
    || !isSceneId(source.scene)
    || (source.backgrounds !== undefined && !Array.isArray(source.backgrounds))
    || !isLighting(source.lighting)
    || (source.selectedId !== null && typeof source.selectedId !== 'string')) {
    throw new Error('備份中的舞台資料不完整。')
  }
  const puppets = source.puppets.map(parsePuppet)
  if (new Set(puppets.map((puppet) => puppet.id)).size !== puppets.length) throw new Error('備份中的角色編號重複。')
  const selectedId = source.selectedId as string | null
  if (selectedId !== null && !puppets.some((puppet) => puppet.id === selectedId)) throw new Error('備份中的選取角色不存在。')
  const backgrounds = (source.backgrounds ?? []).map(parseBackground)
  if (new Set(backgrounds.map((background) => background.id)).size !== backgrounds.length) throw new Error('備份中的背景編號重複。')
  if (!isBuiltInScene(source.scene) && !backgrounds.some((background) => background.id === source.scene)) throw new Error('備份中的目前背景不存在。')
  return {
    version: 1,
    puppets,
    selectedId,
    scene: source.scene,
    lighting: { ...source.lighting },
    ...(source.backgrounds === undefined ? {} : { backgrounds }),
  }
}
