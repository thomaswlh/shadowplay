import type { LightingSettings, Puppet, PuppetAsset, TheatreProject } from '../types'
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
    puppets: performance.cast.map((entry) => ({ ...byId.get(entry.id)!, visible: false })),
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
    const target = asset ? movePuppet(puppet, asset.image, cue.x, cue.y) : { x: cue.x, y: cue.y }
    if (reducedMotion) return replacePuppet(project, puppet.id, { visible: true, ...target })
    const halfWidth = asset ? puppetBounds(puppet, asset.image).width / 2 : 120 * puppet.scale
    const startX = cue.from === 'right' ? SCREEN.x + SCREEN.width + halfWidth + 24 : SCREEN.x - halfWidth - 24
    return replacePuppet(project, puppet.id, {
      visible: true,
      x: startX + (target.x - startX) * amount,
      y: puppet.y + (target.y - puppet.y) * amount,
    })
  }
  if (cue.kind === 'move') {
    const target = asset ? movePuppet(puppet, asset.image, cue.x, cue.y) : { x: cue.x, y: cue.y }
    if (reducedMotion) return replacePuppet(project, puppet.id, target)
    return replacePuppet(project, puppet.id, {
      x: puppet.x + (target.x - puppet.x) * amount,
      y: puppet.y + (target.y - puppet.y) * amount,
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
