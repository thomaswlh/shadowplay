import type { Puppet, PuppetAsset, StageRole } from '../types'
import type { PerformanceCue } from './performance'
import type { SampledPerformance } from './performanceSampling'
import { puppetBounds, SCREEN, STAGE_HEIGHT, STAGE_WIDTH } from './stageMath'
import { layoutSpeechBubble, wrapText } from './stageRenderer'

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

interface ActorDiagnostics {
  id: string
  name: string
  role: StageRole
  position: { x: number; y: number }
  scale: number
  rotation: number
  actionOffset: { x: number; y: number }
  effectiveLayer: number
  drawOrder: number
  bounds: Bounds
  visibleBounds: Bounds | null
  visibleArea: number
  clippedArea: number
  clipped: boolean
}

interface OverlapDiagnostics {
  rearId: string
  frontId: string
  intersection: Bounds
  area: number
  rearRatio: number
  visibleArea: number
  rearVisibleRatio: number
}

interface BubbleOverlapDiagnostics {
  id: string
  name: string
  area: number
  ratio: number
}

interface BubbleDiagnostics {
  puppetId: string
  bounds: Bounds
  side: 'above' | 'below' | 'left' | 'right'
  lines: string[]
  truncated: boolean
  artworkOverlaps: BubbleOverlapDiagnostics[]
  speakerOverlap: { area: number; ratio: number }
}

export interface PerformanceFrameDiagnostics {
  cueIndex: number
  cueKind: PerformanceCue['kind']
  progress: number
  timeMs: number
  visibleCount: number
  stage: { width: number; height: number; screen: Bounds }
  actors: ActorDiagnostics[]
  overlaps: OverlapDiagnostics[]
  bubble: BubbleDiagnostics | null
  occupancy: {
    columns: number
    rows: number
    grid: number[][]
    mostCrowdedCell: { column: number; row: number; count: number } | null
    emptyCellRatio: number
  }
}

const AREA_EPSILON = 1e-8

function area(bounds: Bounds): number {
  return bounds.width * bounds.height
}

function ratio(part: number, whole: number): number {
  return whole > 0 ? Math.max(0, Math.min(1, part / whole)) : 0
}

function intersection(a: Bounds, b: Bounds): Bounds | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right <= x || bottom <= y) return null
  return { x, y, width: right - x, height: bottom - y }
}

function effectiveLayer(puppet: Puppet, speakerId: string | undefined): number {
  const defaultDepth = puppet.role === 'scenery' ? 0 : puppet.role === 'prop' ? 100 : 200
  const speakerBoost = speakerId === puppet.id && puppet.role !== 'scenery' ? 0.5 : 0
  return puppet.layer ?? (defaultDepth + speakerBoost)
}

function actionTransform(action: SampledPerformance['action'], puppetId: string) {
  let offsetY = 0
  let actionRotation = 0
  if (action?.puppetId === puppetId && action.type === 'jump') {
    offsetY = -Math.sin(action.progress * Math.PI) * 86
  } else if (action?.puppetId === puppetId && action.type === 'wiggle') {
    actionRotation = Math.sin(action.progress * Math.PI * 6) * 0.15 * (1 - action.progress)
    offsetY = -Math.sin(action.progress * Math.PI) * 13
  }
  return { offsetY: offsetY === 0 ? 0 : offsetY, actionRotation: actionRotation === 0 ? 0 : actionRotation }
}

function actorDiagnostics(sample: SampledPerformance, assets: Record<string, PuppetAsset>): ActorDiagnostics[] {
  const speakerId = sample.speechBubble?.puppetId
  return sample.project.puppets
    .map((puppet, sourceIndex) => ({ puppet, sourceIndex }))
    .filter(({ puppet }) => puppet.visible && Boolean(assets[puppet.id]))
    .sort((a, b) => effectiveLayer(a.puppet, speakerId) - effectiveLayer(b.puppet, speakerId) || a.sourceIndex - b.sourceIndex)
    .map(({ puppet }, drawOrder) => {
      const asset = assets[puppet.id]
      const { width, height } = puppetBounds(puppet, asset.image)
      const { offsetY, actionRotation } = actionTransform(sample.action, puppet.id)
      const rotation = puppet.rotation + actionRotation * 180 / Math.PI
      const angle = rotation * Math.PI / 180
      const rotatedWidth = Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle))
      const rotatedHeight = Math.abs(width * Math.sin(angle)) + Math.abs(height * Math.cos(angle))
      const bounds = {
        x: puppet.x - rotatedWidth / 2,
        y: puppet.y + offsetY - rotatedHeight / 2,
        width: rotatedWidth,
        height: rotatedHeight,
      }
      const visibleBounds = intersection(bounds, SCREEN)
      const totalArea = area(bounds)
      const visibleArea = visibleBounds ? Math.min(totalArea, area(visibleBounds)) : 0
      const unclippedDifference = Math.max(0, totalArea - visibleArea)
      const clippedArea = unclippedDifference < AREA_EPSILON ? 0 : unclippedDifference
      return {
        id: puppet.id,
        name: puppet.name,
        role: puppet.role ?? 'character',
        position: { x: puppet.x, y: puppet.y },
        scale: puppet.scale,
        rotation,
        actionOffset: { x: 0, y: offsetY },
        effectiveLayer: effectiveLayer(puppet, speakerId),
        drawOrder,
        bounds,
        visibleBounds,
        visibleArea,
        clippedArea,
        clipped: clippedArea > 0,
      }
    })
}

function overlapDiagnostics(actors: ActorDiagnostics[]): OverlapDiagnostics[] {
  const overlaps: OverlapDiagnostics[] = []
  for (let frontIndex = 1; frontIndex < actors.length; frontIndex += 1) {
    for (let rearIndex = 0; rearIndex < frontIndex; rearIndex += 1) {
      const rear = actors[rearIndex]
      const front = actors[frontIndex]
      const overlap = intersection(rear.bounds, front.bounds)
      if (!overlap) continue
      const overlapArea = area(overlap)
      const visibleOverlap = intersection(overlap, SCREEN)
      const visibleArea = visibleOverlap ? area(visibleOverlap) : 0
      overlaps.push({
        rearId: rear.id,
        frontId: front.id,
        intersection: overlap,
        area: overlapArea,
        rearRatio: ratio(overlapArea, area(rear.bounds)),
        visibleArea,
        rearVisibleRatio: ratio(visibleArea, rear.visibleArea),
      })
    }
  }
  return overlaps
}

function wasTruncated(text: string, lines: string[]): boolean {
  if (lines.length < 4) return false
  const characters = Array.from(text)
  const precedingCharacters = lines.slice(0, 3).reduce((total, line) => total + Array.from(line).length, 0)
  return characters.slice(precedingCharacters).join('') !== lines[3]
}

function bubbleDiagnostics(
  sample: SampledPerformance,
  assets: Record<string, PuppetAsset>,
  actors: ActorDiagnostics[],
  context: CanvasRenderingContext2D,
): BubbleDiagnostics | null {
  if (!sample.speechBubble) return null
  const speaker = sample.project.puppets.find((puppet) => puppet.id === sample.speechBubble?.puppetId)
  const speakerAsset = speaker ? assets[speaker.id] : undefined
  const speakerDiagnostics = actors.find((actor) => actor.id === speaker?.id)
  if (!speaker?.visible || !speakerAsset || !speakerDiagnostics) return null

  context.save()
  try {
    context.font = '22px "Songti TC", "Noto Serif TC", serif'
    const layout = layoutSpeechBubble(
      context,
      speaker,
      speakerAsset.image,
      sample.speechBubble.text,
      sample.project.puppets,
      assets,
      null,
      sample.action,
    )
    const lines = wrapText(context, sample.speechBubble.text, 270, 4)
    const bounds = { x: layout.x, y: layout.y, width: layout.width, height: layout.height }
    const bubbleArea = area(bounds)
    const artworkOverlaps = actors
      .filter((actor) => actor.id !== speaker.id)
      .flatMap((actor) => {
        const overlap = intersection(bounds, actor.bounds)
        if (!overlap) return []
        const overlapArea = area(overlap)
        return [{ id: actor.id, name: actor.name, area: overlapArea, ratio: ratio(overlapArea, bubbleArea) }]
      })
    const speakerOverlap = intersection(bounds, speakerDiagnostics.bounds)
    const speakerOverlapArea = speakerOverlap ? area(speakerOverlap) : 0
    return {
      puppetId: speaker.id,
      bounds,
      side: layout.side,
      lines,
      truncated: wasTruncated(sample.speechBubble.text, lines),
      artworkOverlaps,
      speakerOverlap: { area: speakerOverlapArea, ratio: ratio(speakerOverlapArea, bubbleArea) },
    }
  } finally {
    context.restore()
  }
}

function occupancyDiagnostics(actors: ActorDiagnostics[]): PerformanceFrameDiagnostics['occupancy'] {
  const columns = 12
  const rows = 8
  const cellWidth = SCREEN.width / columns
  const cellHeight = SCREEN.height / rows
  const grid = Array.from({ length: rows }, () => Array<number>(columns).fill(0))
  for (const actor of actors) {
    if (!actor.visibleBounds) continue
    const bounds = actor.visibleBounds
    const firstColumn = Math.max(0, Math.floor((bounds.x - SCREEN.x) / cellWidth))
    const lastColumn = Math.min(columns - 1, Math.ceil((bounds.x + bounds.width - SCREEN.x) / cellWidth) - 1)
    const firstRow = Math.max(0, Math.floor((bounds.y - SCREEN.y) / cellHeight))
    const lastRow = Math.min(rows - 1, Math.ceil((bounds.y + bounds.height - SCREEN.y) / cellHeight) - 1)
    for (let row = firstRow; row <= lastRow; row += 1) {
      for (let column = firstColumn; column <= lastColumn; column += 1) grid[row][column] += 1
    }
  }

  let mostCrowdedCell: { column: number; row: number; count: number } | null = null
  let emptyCells = 0
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const count = grid[row][column]
      if (count === 0) emptyCells += 1
      if (!mostCrowdedCell || count > mostCrowdedCell.count) mostCrowdedCell = { column, row, count }
    }
  }
  if (mostCrowdedCell?.count === 0) mostCrowdedCell = null
  return { columns, rows, grid, mostCrowdedCell, emptyCellRatio: emptyCells / (columns * rows) }
}

export function diagnosePerformanceFrame(
  sample: SampledPerformance,
  assets: Record<string, PuppetAsset>,
  context: CanvasRenderingContext2D,
): PerformanceFrameDiagnostics {
  const actors = actorDiagnostics(sample, assets)
  return {
    cueIndex: sample.cueIndex,
    cueKind: sample.cue.kind,
    progress: sample.progress,
    timeMs: sample.timeMs,
    visibleCount: actors.length,
    stage: { width: STAGE_WIDTH, height: STAGE_HEIGHT, screen: { ...SCREEN } },
    actors,
    overlaps: overlapDiagnostics(actors),
    bubble: bubbleDiagnostics(sample, assets, actors, context),
    occupancy: occupancyDiagnostics(actors),
  }
}
