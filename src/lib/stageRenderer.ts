import type { LightingSettings, Puppet, PuppetAction, PuppetAsset, SceneId } from '../types'
import { puppetBounds, SCREEN, STAGE_HEIGHT, STAGE_WIDTH } from './stageMath'

interface ActionFrame {
  puppetId: string
  type: PuppetAction
  progress: number
}

export interface SpeechBubbleLayout {
  puppetId: string
  x: number
  y: number
  width: number
  height: number
  side: 'above' | 'below' | 'left' | 'right'
}

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  context.beginPath()
  context.roundRect(x, y, width, height, radius)
}

function drawPaperFibers(context: CanvasRenderingContext2D) {
  context.save()
  context.strokeStyle = 'rgba(102, 70, 39, 0.09)'
  context.lineWidth = 1
  for (let index = 0; index < 150; index += 1) {
    const x = SCREEN.x + (Math.sin(index * 91.17) * 0.5 + 0.5) * SCREEN.width
    const y = SCREEN.y + (Math.sin(index * 47.31 + 2) * 0.5 + 0.5) * SCREEN.height
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + 4 + index % 9, y + Math.sin(index) * 2)
    context.stroke()
  }
  context.restore()
}

function drawTraditionalBack(context: CanvasRenderingContext2D, lighting: LightingSettings) {
  const paper = context.createRadialGradient(590, 335, 40, 600, 370, 590)
  paper.addColorStop(0, '#ffe8b5')
  paper.addColorStop(0.58, '#efd09a')
  paper.addColorStop(1, '#b98954')
  context.fillStyle = paper
  context.fillRect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)
  drawPaperFibers(context)

  context.fillStyle = 'rgba(75, 43, 21, 0.10)'
  context.fillRect(SCREEN.x, SCREEN.y + SCREEN.height - 18, SCREEN.width, 18)
  context.fillStyle = `rgba(45, 27, 15, ${(100 - lighting.intensity) / 230})`
  context.fillRect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)
}

function drawMoonlightBack(context: CanvasRenderingContext2D) {
  const sky = context.createLinearGradient(0, SCREEN.y, 0, SCREEN.y + SCREEN.height)
  sky.addColorStop(0, '#28475a')
  sky.addColorStop(1, '#132a36')
  context.fillStyle = sky
  context.fillRect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)

  context.fillStyle = '#f2dfad'
  context.beginPath()
  context.arc(856, 205, 54, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = '#d5c99f'
  context.beginPath()
  context.arc(839, 190, 11, 0, Math.PI * 2)
  context.arc(874, 220, 8, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = '#1c3b45'
  context.beginPath()
  context.moveTo(SCREEN.x, 505)
  context.lineTo(280, 295)
  context.lineTo(450, 445)
  context.lineTo(650, 270)
  context.lineTo(930, 492)
  context.lineTo(SCREEN.x + SCREEN.width, 410)
  context.lineTo(SCREEN.x + SCREEN.width, SCREEN.y + SCREEN.height)
  context.lineTo(SCREEN.x, SCREEN.y + SCREEN.height)
  context.closePath()
  context.fill()

  context.fillStyle = '#102831'
  context.beginPath()
  context.moveTo(SCREEN.x, 555)
  context.quadraticCurveTo(410, 430, 710, 548)
  context.quadraticCurveTo(950, 470, SCREEN.x + SCREEN.width, 530)
  context.lineTo(SCREEN.x + SCREEN.width, SCREEN.y + SCREEN.height)
  context.lineTo(SCREEN.x, SCREEN.y + SCREEN.height)
  context.closePath()
  context.fill()

  for (const [x, y, size] of [[210, 170, 3], [390, 245, 2], [530, 150, 3], [720, 260, 2], [995, 155, 3], [1025, 300, 2]]) {
    context.fillStyle = '#e9d9a7'
    context.beginPath()
    context.arc(x, y, size, 0, Math.PI * 2)
    context.fill()
  }

  drawPine(context, 170, 592, 1.15)
  drawPine(context, 1030, 600, 0.95)
}

function drawPine(context: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.fillStyle = '#0c2026'
  context.fillRect(-9, -190, 18, 200)
  for (let level = 0; level < 5; level += 1) {
    const top = -250 + level * 43
    const width = 38 + level * 15
    context.beginPath()
    context.moveTo(0, top)
    context.lineTo(-width, top + 95)
    context.quadraticCurveTo(0, top + 78, width, top + 95)
    context.closePath()
    context.fill()
  }
  context.restore()
}

function drawStorybookBack(context: CanvasRenderingContext2D) {
  const sky = context.createLinearGradient(0, SCREEN.y, 0, SCREEN.y + SCREEN.height)
  sky.addColorStop(0, '#cbdcda')
  sky.addColorStop(0.65, '#e9dfb9')
  sky.addColorStop(1, '#c5c99d')
  context.fillStyle = sky
  context.fillRect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)

  context.fillStyle = '#f4d58e'
  context.beginPath()
  context.arc(865, 190, 62, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = 'rgba(250, 245, 218, 0.76)'
  for (const [x, y, scale] of [[260, 205, 1], [680, 270, 0.72], [970, 330, 0.8]]) {
    context.beginPath()
    context.ellipse(x, y, 74 * scale, 22 * scale, 0, 0, Math.PI * 2)
    context.ellipse(x - 35 * scale, y - 12 * scale, 34 * scale, 28 * scale, 0, 0, Math.PI * 2)
    context.ellipse(x + 15 * scale, y - 20 * scale, 42 * scale, 34 * scale, 0, 0, Math.PI * 2)
    context.fill()
  }

  context.fillStyle = '#8ea883'
  context.beginPath()
  context.moveTo(SCREEN.x, 480)
  context.quadraticCurveTo(260, 290, 530, 475)
  context.quadraticCurveTo(805, 300, SCREEN.x + SCREEN.width, 455)
  context.lineTo(SCREEN.x + SCREEN.width, SCREEN.y + SCREEN.height)
  context.lineTo(SCREEN.x, SCREEN.y + SCREEN.height)
  context.closePath()
  context.fill()

  context.fillStyle = '#617f63'
  context.beginPath()
  context.moveTo(SCREEN.x, 550)
  context.quadraticCurveTo(350, 410, 650, 555)
  context.quadraticCurveTo(930, 445, SCREEN.x + SCREEN.width, 530)
  context.lineTo(SCREEN.x + SCREEN.width, SCREEN.y + SCREEN.height)
  context.lineTo(SCREEN.x, SCREEN.y + SCREEN.height)
  context.closePath()
  context.fill()

  context.fillStyle = '#49684f'
  for (let index = 0; index < 13; index += 1) {
    const x = 145 + index * 83
    const y = 585 + Math.sin(index * 2.1) * 18
    context.beginPath()
    context.moveTo(x, y - 55)
    context.lineTo(x - 18, y + 12)
    context.lineTo(x + 18, y + 12)
    context.closePath()
    context.fill()
  }
  drawPaperFibers(context)
}

function drawTraditionalFront(context: CanvasRenderingContext2D) {
  const wood = context.createLinearGradient(0, 0, STAGE_WIDTH, 0)
  wood.addColorStop(0, '#3c2418')
  wood.addColorStop(0.5, '#6a4228')
  wood.addColorStop(1, '#3c2418')
  context.fillStyle = wood
  context.beginPath()
  context.roundRect(68, 50, STAGE_WIDTH - 136, STAGE_HEIGHT - 100, 8)
  context.rect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)
  context.fill('evenodd')

  context.strokeStyle = '#b8894d'
  context.lineWidth = 3
  roundedRect(context, 79, 61, STAGE_WIDTH - 158, STAGE_HEIGHT - 122, 8)
  context.stroke()
  context.strokeStyle = 'rgba(38, 20, 12, 0.65)'
  context.lineWidth = 8
  roundedRect(context, 98, 79, STAGE_WIDTH - 196, STAGE_HEIGHT - 158, 4)
  context.stroke()

  const curtain = context.createLinearGradient(0, 0, 130, 0)
  curtain.addColorStop(0, '#65241f')
  curtain.addColorStop(0.5, '#a13e31')
  curtain.addColorStop(1, '#64231e')
  context.fillStyle = curtain
  context.beginPath()
  context.moveTo(100, 83)
  context.lineTo(218, 83)
  context.quadraticCurveTo(174, 270, 207, 636)
  context.lineTo(100, 650)
  context.closePath()
  context.fill()
  context.beginPath()
  context.moveTo(1100, 83)
  context.lineTo(982, 83)
  context.quadraticCurveTo(1026, 270, 993, 636)
  context.lineTo(1100, 650)
  context.closePath()
  context.fill()

  context.fillStyle = '#8f3329'
  context.beginPath()
  context.moveTo(100, 76)
  context.lineTo(1100, 76)
  context.lineTo(1082, 148)
  for (let x = 1082; x >= 118; x -= 80) {
    context.quadraticCurveTo(x - 40, 205, x - 80, 148)
  }
  context.closePath()
  context.fill()
  context.strokeStyle = '#d0a259'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(109, 93)
  context.lineTo(1091, 93)
  context.stroke()

  for (const x of [148, 1052]) {
    context.strokeStyle = '#d0a259'
    context.lineWidth = 5
    context.beginPath()
    context.moveTo(x, 117)
    context.lineTo(x, 208)
    context.stroke()
    context.fillStyle = '#c6974e'
    context.beginPath()
    context.ellipse(x, 219, 18, 25, 0, 0, Math.PI * 2)
    context.fill()
  }

  context.fillStyle = '#2c1a12'
  roundedRect(context, 497, 651, 206, 49, 5)
  context.fill()
  context.strokeStyle = '#a87a43'
  context.lineWidth = 2
  context.stroke()
  context.fillStyle = '#e7c588'
  context.font = '26px "Songti TC", "Noto Serif TC", serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('皮 影 小 戲 台', 600, 676)
}

function drawModernFront(context: CanvasRenderingContext2D, scene: SceneId, title = '') {
  context.fillStyle = scene === 'moonlight' ? '#101b22' : '#273227'
  context.beginPath()
  context.roundRect(68, 50, STAGE_WIDTH - 136, STAGE_HEIGHT - 100, 10)
  context.rect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)
  context.fill('evenodd')
  context.strokeStyle = scene === 'moonlight' ? '#59717a' : '#80916d'
  context.lineWidth = 3
  roundedRect(context, 80, 62, STAGE_WIDTH - 160, STAGE_HEIGHT - 124, 10)
  context.stroke()
  context.fillStyle = scene === 'moonlight' ? '#d9d2b5' : '#f0e3bd'
  context.font = '25px "Songti TC", "Noto Serif TC", serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(title || (scene === 'moonlight' ? '月 夜 山 林' : '紙 上 奇 遇'), 600, 677)
}

function drawCustomBack(context: CanvasRenderingContext2D, image: HTMLImageElement, lighting: LightingSettings) {
  const scale = Math.max(SCREEN.width / image.naturalWidth, SCREEN.height / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  context.save()
  context.beginPath()
  context.rect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)
  context.clip()
  context.filter = `brightness(${0.58 + lighting.intensity / 170}) saturate(0.92)`
  context.drawImage(image, SCREEN.x + (SCREEN.width - width) / 2, SCREEN.y + (SCREEN.height - height) / 2, width, height)
  context.restore()
  context.fillStyle = `rgba(45, 27, 15, ${(100 - lighting.intensity) / 230})`
  context.fillRect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)
  drawPaperFibers(context)
}

export function wrapText(context: CanvasRenderingContext2D, text: string, maximumWidth: number, maximumLines = Number.POSITIVE_INFINITY): string[] {
  const lines: string[] = []
  let line = ''
  for (const character of text) {
    if (line && context.measureText(line + character).width > maximumWidth) {
      if (lines.length === maximumLines - 1) {
        let lastLine = line
        while (lastLine && context.measureText(`${lastLine}…`).width > maximumWidth) lastLine = lastLine.slice(0, -1)
        lines.push(`${lastLine}…`)
        return lines
      }
      lines.push(line)
      line = character
    } else {
      line += character
    }
  }
  if (line) lines.push(line)
  return lines
}

function visualBounds(puppet: Puppet, image: HTMLImageElement, action: ActionFrame | null): Bounds {
  const { width, height } = puppetBounds(puppet, image)
  const angle = puppet.rotation * Math.PI / 180
  const rotatedWidth = Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle))
  const rotatedHeight = Math.abs(width * Math.sin(angle)) + Math.abs(height * Math.cos(angle))
  const offsetY = action?.puppetId === puppet.id ? action.type === 'jump' ? -Math.sin(action.progress * Math.PI) * 86 : -Math.sin(action.progress * Math.PI) * 13 : 0
  return { x: puppet.x - rotatedWidth / 2, y: puppet.y + offsetY - rotatedHeight / 2, width: rotatedWidth, height: rotatedHeight }
}

function overlapArea(a: Bounds, b: Bounds): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  return width * height
}

export function layoutSpeechBubble(
  context: CanvasRenderingContext2D,
  puppet: Puppet,
  image: HTMLImageElement,
  text: string,
  puppets: Puppet[],
  assets: Record<string, PuppetAsset>,
  previous: SpeechBubbleLayout | null = null,
  action: ActionFrame | null = null,
): SpeechBubbleLayout {
  context.save()
  context.font = '22px "Songti TC", "Noto Serif TC", serif'
  const lines = wrapText(context, text, 270, 4)
  const width = Math.min(330, Math.max(150, ...lines.map((line) => context.measureText(line).width)) + 36)
  const height = 30 + lines.length * 30
  context.restore()
  const speaker = visualBounds(puppet, image, action)
  const inset = 12
  const clampX = (x: number) => Math.max(SCREEN.x + inset, Math.min(SCREEN.x + SCREEN.width - width - inset, x))
  const clampY = (y: number) => Math.max(SCREEN.y + inset, Math.min(SCREEN.y + SCREEN.height - height - inset, y))
  const actionOffset = action?.puppetId === puppet.id && action.type === 'jump' ? -Math.sin(action.progress * Math.PI) * 86 : 0
  const candidates = [
    { side: 'above' as const, x: puppet.x - width / 2, y: speaker.y - height - 18, preference: 0 },
    { side: 'below' as const, x: puppet.x - width / 2, y: speaker.y + speaker.height + 18, preference: 28 },
    { side: 'left' as const, x: speaker.x - width - 18, y: puppet.y + actionOffset - height / 2, preference: 42 },
    { side: 'right' as const, x: speaker.x + speaker.width + 18, y: puppet.y + actionOffset - height / 2, preference: 42 },
  ]
  const obstacles = puppets.filter((entry) => entry.id !== puppet.id && entry.visible && assets[entry.id]).map((entry) => visualBounds(entry, assets[entry.id].image, action))
  let best: { layout: SpeechBubbleLayout; score: number } | null = null
  for (const candidate of candidates) {
    const x = clampX(candidate.x)
    const y = clampY(candidate.y)
    const bounds = { x, y, width, height }
    const speakerOverlap = overlapArea(bounds, speaker)
    const artworkOverlap = obstacles.reduce((sum, obstacle) => sum + overlapArea(bounds, obstacle), 0)
    const boundaryDistance = Math.abs(x - candidate.x) + Math.abs(y - candidate.y)
    const previousPenalty = previous?.puppetId === puppet.id
      ? (previous.side === candidate.side ? 0 : 150) + Math.hypot(previous.x - x, previous.y - y) * 0.12
      : 0
    const score = speakerOverlap * 8 + artworkOverlap * 2 + boundaryDistance * 12 + candidate.preference + previousPenalty
    if (!best || score < best.score) best = { layout: { puppetId: puppet.id, x, y, width, height, side: candidate.side }, score }
  }
  return best!.layout
}

function drawSpeechBubble(context: CanvasRenderingContext2D, layout: SpeechBubbleLayout, speaker: Bounds, lines: string[]) {
  const { x, y, width, height, side } = layout
  context.save()
  context.font = '22px "Songti TC", "Noto Serif TC", serif'
  const targetX = Math.max(speaker.x, Math.min(speaker.x + speaker.width, x + width / 2))
  const targetY = Math.max(speaker.y, Math.min(speaker.y + speaker.height, y + height / 2))
  const tipX = side === 'left' ? x : side === 'right' ? x + width : Math.max(x + 24, Math.min(x + width - 24, targetX))
  const tipY = side === 'above' ? y + height : side === 'below' ? y : Math.max(y + 24, Math.min(y + height - 24, targetY))
  context.fillStyle = '#fff0c9'
  context.strokeStyle = '#8f3329'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(tipX - 10, tipY)
  context.lineTo(tipX + 10, tipY)
  context.lineTo(targetX, targetY)
  context.closePath()
  context.fill()
  context.stroke()
  context.shadowColor = 'rgba(20, 12, 8, 0.28)'
  context.shadowBlur = 12
  context.shadowOffsetY = 4
  roundedRect(context, x, y, width, height, 12)
  context.fill()
  context.stroke()
  context.shadowColor = 'transparent'
  context.fillStyle = '#2c1a12'
  context.textAlign = 'left'
  context.textBaseline = 'top'
  lines.forEach((line, index) => context.fillText(line, x + 18, y + 13 + index * 30))
  context.restore()
}

export function renderTheatre(
  context: CanvasRenderingContext2D,
  scene: SceneId,
  lighting: LightingSettings,
  puppets: Puppet[],
  assets: Record<string, PuppetAsset>,
  selectedId: string | null,
  action: ActionFrame | null,
  speechBubble: { puppetId: string; text: string } | null = null,
  backgroundImage?: HTMLImageElement,
  previousBubble: SpeechBubbleLayout | null = null,
  stagingAware = false,
): SpeechBubbleLayout | null {
  context.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT)
  context.fillStyle = '#17120f'
  context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT)

  if (scene === 'traditional') drawTraditionalBack(context, lighting)
  else if (scene === 'moonlight') drawMoonlightBack(context)
  else if (scene === 'storybook') drawStorybookBack(context)
  else if (backgroundImage) drawCustomBack(context, backgroundImage, lighting)
  else drawTraditionalBack(context, lighting)

  context.save()
  context.beginPath()
  context.rect(SCREEN.x, SCREEN.y, SCREEN.width, SCREEN.height)
  context.clip()

  const orderedPuppets = stagingAware ? [...puppets].sort((a, b) => {
    const depth = (puppet: Puppet) => puppet.layer ?? (puppet.role === 'scenery' ? 0 : puppet.role === 'prop' ? 100 : 200) + (speechBubble?.puppetId === puppet.id && puppet.role !== 'scenery' ? 0.5 : 0)
    return depth(a) - depth(b)
  }) : puppets
  for (const puppet of orderedPuppets) {
    const asset = assets[puppet.id]
    if (!puppet.visible || !asset) continue
    const { width, height } = puppetBounds(puppet, asset.image)
    let offsetX = 0
    let offsetY = 0
    let actionRotation = 0
    if (action?.puppetId === puppet.id && action.type === 'jump') {
      offsetY = -Math.sin(action.progress * Math.PI) * 86
    } else if (action?.puppetId === puppet.id && action.type === 'wiggle') {
      actionRotation = Math.sin(action.progress * Math.PI * 6) * 0.15 * (1 - action.progress)
      offsetY = -Math.sin(action.progress * Math.PI) * 13
    }

    context.save()
    context.translate(puppet.x + offsetX, puppet.y + offsetY)
    context.rotate((puppet.rotation + actionRotation * 180 / Math.PI) * Math.PI / 180)
    context.scale(puppet.flipX ? -1 : 1, 1)

    const blur = 1.5 + lighting.softness * 0.13
    context.save()
    context.globalAlpha = scene === 'traditional' ? 0.26 : 0.38
    context.filter = `blur(${blur}px)`
    context.drawImage(asset.silhouette, -width / 2 + 6 + lighting.softness / 18, -height / 2 + 9, width, height)
    context.restore()

    context.globalAlpha = 0.96
    context.filter = `brightness(${0.58 + lighting.intensity / 170}) saturate(0.92)`
    context.drawImage(lighting.silhouette ? asset.silhouette : asset.image, -width / 2, -height / 2, width, height)
    context.restore()
  }
  context.restore()

  if (scene === 'traditional') drawTraditionalFront(context)
  else if (scene === 'moonlight' || scene === 'storybook') drawModernFront(context, scene)
  else drawModernFront(context, 'storybook', '自 訂 幕 景')

  const speaking = speechBubble ? puppets.find((puppet) => puppet.id === speechBubble.puppetId) : null
  const speakingAsset = speaking ? assets[speaking.id] : null
  let bubbleLayout: SpeechBubbleLayout | null = null
  if (speaking?.visible && speakingAsset && speechBubble) {
    bubbleLayout = layoutSpeechBubble(context, speaking, speakingAsset.image, speechBubble.text, puppets, assets, previousBubble, action)
    context.save()
    context.font = '22px "Songti TC", "Noto Serif TC", serif'
    const lines = wrapText(context, speechBubble.text, 270, 4)
    context.restore()
    drawSpeechBubble(context, bubbleLayout, visualBounds(speaking, speakingAsset.image, action), lines)
  }

  const selected = puppets.find((puppet) => puppet.id === selectedId)
  const selectedAsset = selected ? assets[selected.id] : null
  if (selected?.visible && selectedAsset) {
    const { width, height } = puppetBounds(selected, selectedAsset.image)
    context.save()
    context.translate(selected.x, selected.y)
    context.rotate(selected.rotation * Math.PI / 180)
    context.strokeStyle = '#ffe1a0'
    context.lineWidth = 3
    context.setLineDash([11, 8])
    context.strokeRect(-width / 2 - 10, -height / 2 - 10, width + 20, height + 20)
    context.setLineDash([])
    context.fillStyle = '#ffe1a0'
    for (const [x, y] of [[-width / 2 - 10, -height / 2 - 10], [width / 2 + 10, -height / 2 - 10], [-width / 2 - 10, height / 2 + 10], [width / 2 + 10, height / 2 + 10]]) {
      context.fillRect(x - 5, y - 5, 10, 10)
    }
    context.restore()
  }
  return bubbleLayout
}
