import type { LightingSettings, Puppet, PuppetAsset, StageRole, TheatreProject } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import { movePuppet, puppetBounds, SCREEN } from './stageMath'
import type { Performance, PerformanceCue } from './performance'
import type { ActionFrame } from '../components/TheatreStage'

function copyProject(project: TheatreProject): TheatreProject {
  return { ...project, puppets: project.puppets.map((puppet) => ({ ...puppet })), lighting: { ...project.lighting }, backgrounds: project.backgrounds?.map((background) => ({ ...background })) }
}

export function createPerformanceProject(performance: Performance, project: TheatreProject): TheatreProject {
  const byId = new Map(project.puppets.map((puppet) => [puppet.id, puppet]))
  return {
    version: 1,
    selectedId: null,
    scene: 'traditional',
    lighting: { ...DEFAULT_LIGHTING },
    backgrounds: project.backgrounds,
    puppets: performance.cast.map((entry) => ({ ...byId.get(entry.id)!, role: entry.role, visible: false })),
  }
}

function ease(value: number): number {
  return value < 0.5 ? 2 * value * value : 1 - Math.pow(-2 * value + 2, 2) / 2
}

function replacePuppet(project: TheatreProject, puppetId: string, update: Partial<Puppet>): TheatreProject {
  const next = copyProject(project)
  const puppet = next.puppets.find((entry) => entry.id === puppetId)
  if (puppet) Object.assign(puppet, update)
  return next
}

function overlapArea(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  return width * height
}

function assistedEntrance(project: TheatreProject, puppet: Puppet, assets: Record<string, PuppetAsset>, role: StageRole) {
  const asset = assets[puppet.id]
  if (!asset) return { puppet, x: puppet.x, y: puppet.y }
  const aspect = asset.image.naturalWidth / asset.image.naturalHeight
  const maximumHeight = role === 'scenery' ? 390 : role === 'prop' ? 250 : 280
  const maximumWidth = role === 'scenery' ? 520 : role === 'prop' ? 390 : 310
  const scale = Math.max(0.1, Math.min(puppet.scale, maximumHeight / 310, maximumWidth / (310 * aspect)))
  const scaled = { ...puppet, scale }
  const candidates = role === 'scenery'
    ? [[230, 350], [970, 350], [430, 300], [770, 300], [600, 270]]
    : role === 'prop'
      ? [[220, 520], [430, 535], [770, 535], [980, 520], [600, 550]]
      : [[260, 460], [440, 470], [600, 455], [760, 470], [940, 460], [350, 570], [850, 570]]
  const occupied = project.puppets.filter((entry) => entry.id !== puppet.id && entry.visible && assets[entry.id]).map((entry) => boundsFor(entry, assets[entry.id]))
  let best = { x: puppet.x, y: puppet.y, score: Number.POSITIVE_INFINITY }
  for (const [x, y] of candidates) {
    const position = movePuppet(scaled, asset.image, x, y)
    const bounds = boundsFor({ ...scaled, ...position }, asset)
    const overlap = occupied.reduce((sum, other) => sum + overlapArea(bounds, other), 0)
    const edgePenalty = Math.max(0, SCREEN.x + 16 - bounds.x) + Math.max(0, bounds.x + bounds.width - SCREEN.x - SCREEN.width + 16)
      + Math.max(0, SCREEN.y + 16 - bounds.y) + Math.max(0, bounds.y + bounds.height - SCREEN.y - SCREEN.height + 16)
    const preference = Math.hypot(position.x - puppet.x, position.y - puppet.y) * 0.05
    const score = overlap * 3 + edgePenalty * 20 + preference
    if (score < best.score) best = { ...position, score }
  }
  return { puppet: scaled, ...best }
}

function boundsFor(puppet: Puppet, asset: PuppetAsset) {
  const { width, height } = puppetBounds(puppet, asset.image)
  return { x: puppet.x - width / 2, y: puppet.y - height / 2, width, height }
}

export function applyPerformanceCue(
  project: TheatreProject,
  cue: PerformanceCue,
  progress: number,
  assets: Record<string, PuppetAsset>,
  reducedMotion = false,
): TheatreProject {
  const amount = Math.max(0, Math.min(1, ease(progress)))
  if (cue.kind === 'scene') return progress >= 0.5 ? { ...project, scene: cue.scene } : project
  if (cue.kind === 'light') {
    const lighting: LightingSettings = { ...project.lighting }
    if (cue.intensity !== undefined) lighting.intensity = project.lighting.intensity + (cue.intensity - project.lighting.intensity) * amount
    if (cue.softness !== undefined) lighting.softness = project.lighting.softness + (cue.softness - project.lighting.softness) * amount
    if (cue.silhouette !== undefined && progress >= 0.5) lighting.silhouette = cue.silhouette
    return { ...project, lighting }
  }
  if (cue.kind === 'say' || cue.kind === 'narrate' || cue.kind === 'action') return project
  const puppet = project.puppets.find((entry) => entry.id === cue.puppetId)
  if (!puppet) return project
  const asset = assets[cue.puppetId]

  if (cue.kind === 'enter') {
    const assisted = cue.autoPlace ? assistedEntrance(project, puppet, assets, puppet.role ?? 'character') : { puppet, x: cue.x, y: cue.y }
    const targetScale = cue.scale ?? assisted.puppet.scale
    const targetPuppet = { ...puppet, scale: targetScale }
    const target = asset ? movePuppet(targetPuppet, asset.image, assisted.x, assisted.y) : { x: assisted.x, y: assisted.y }
    const layer = cue.layer ?? puppet.layer
    if (reducedMotion) return replacePuppet(project, puppet.id, { visible: true, ...target, scale: targetScale, layer })
    const halfWidth = asset ? puppetBounds(targetPuppet, asset.image).width / 2 : 120 * targetScale
    const startX = cue.from === 'right' ? SCREEN.x + SCREEN.width + halfWidth + 24 : SCREEN.x - halfWidth - 24
    return replacePuppet(project, puppet.id, {
      visible: true,
      x: startX + (target.x - startX) * amount,
      y: puppet.y + (target.y - puppet.y) * amount,
      scale: puppet.scale + (targetScale - puppet.scale) * amount,
      layer,
    })
  }
  if (cue.kind === 'move') {
    const targetScale = cue.scale ?? puppet.scale
    const targetPuppet = { ...puppet, scale: targetScale }
    const target = asset ? movePuppet(targetPuppet, asset.image, cue.x, cue.y) : { x: cue.x, y: cue.y }
    const layer = cue.layer ?? puppet.layer
    if (reducedMotion) return replacePuppet(project, puppet.id, { ...target, scale: targetScale, layer })
    return replacePuppet(project, puppet.id, {
      x: puppet.x + (target.x - puppet.x) * amount,
      y: puppet.y + (target.y - puppet.y) * amount,
      scale: puppet.scale + (targetScale - puppet.scale) * amount,
      layer,
    })
  }
  if (reducedMotion) return replacePuppet(project, puppet.id, { visible: false })
  const halfWidth = asset ? puppetBounds(puppet, asset.image).width / 2 : 120 * puppet.scale
  const targetX = cue.to === 'left' ? SCREEN.x - halfWidth - 24 : SCREEN.x + SCREEN.width + halfWidth + 24
  return replacePuppet(project, puppet.id, {
    x: puppet.x + (targetX - puppet.x) * amount,
    visible: progress < 1,
  })
}

export function actionFrameForCue(cue: PerformanceCue | undefined, progress: number, reducedMotion: boolean): ActionFrame | null {
  if (!cue || cue.kind !== 'action' || reducedMotion) return null
  return { puppetId: cue.puppetId, type: cue.action, progress: Math.max(0, Math.min(1, progress)) }
}

export function subtitleForCue(cue: PerformanceCue | undefined, cast: Performance['cast']): { speaker: string; text: string } {
  if (!cue) return { speaker: '', text: '' }
  if (cue.kind === 'narrate') return { speaker: '旁白', text: cue.text }
  if (cue.kind === 'say') return { speaker: cast.find((entry) => entry.id === cue.puppetId)?.name ?? '角色', text: cue.text }
  return { speaker: '', text: '' }
}
