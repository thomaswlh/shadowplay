export type BuiltInSceneId = 'traditional' | 'moonlight' | 'storybook'
export type SceneId = BuiltInSceneId | `background:${string}`
export type BackgroundMode = 'auto' | 'light' | 'dark' | 'sample'
export type PuppetAction = 'jump' | 'wiggle'
export type StageRole = 'character' | 'prop' | 'scenery'

export interface LightingSettings {
  intensity: number
  softness: number
  silhouette: boolean
}

export interface Puppet {
  id: string
  name: string
  originalBlob: Blob
  processedBlob: Blob
  x: number
  y: number
  scale: number
  rotation: number
  flipX: boolean
  visible: boolean
  isExample: boolean
  role?: StageRole
  layer?: number
}

export interface TheatreBackground {
  id: SceneId
  name: string
  blob: Blob
  width: number
  height: number
}

export interface TheatreProject {
  version: 1
  puppets: Puppet[]
  selectedId: string | null
  scene: SceneId
  lighting: LightingSettings
  backgrounds?: TheatreBackground[]
}

export function isBuiltInScene(scene: SceneId): scene is BuiltInSceneId {
  return scene === 'traditional' || scene === 'moonlight' || scene === 'storybook'
}

export function isSceneId(value: unknown): value is SceneId {
  return value === 'traditional' || value === 'moonlight' || value === 'storybook'
    || (typeof value === 'string' && /^background:[a-zA-Z0-9-]{1,80}$/.test(value))
}

export interface PuppetAsset {
  url: string
  image: HTMLImageElement
  silhouette: HTMLCanvasElement
}

export interface SceneDefinition {
  id: SceneId
  name: string
  shortName: string
  description: string
}

export const SCENES: SceneDefinition[] = [
  {
    id: 'traditional',
    name: '傳統皮影戲',
    shortName: '皮影戲',
    description: '暖燈、布幕與透光紙屏',
  },
  {
    id: 'moonlight',
    name: '月夜山林',
    shortName: '奇想世界',
    description: '月色、松林與遠處山谷',
  },
  {
    id: 'storybook',
    name: '紙上奇遇',
    shortName: '奇想世界',
    description: '日光、青山與會動的紙偶',
  },
]

export const DEFAULT_LIGHTING: LightingSettings = {
  intensity: 76,
  softness: 38,
  silhouette: false,
}
