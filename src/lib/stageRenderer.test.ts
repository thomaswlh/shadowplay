import { describe, expect, it, vi } from 'vitest'
import type { Puppet, PuppetAsset } from '../types'
import { DEFAULT_LIGHTING } from '../types'
import { layoutSpeechBubble, renderTheatre, wrapText } from './stageRenderer'

function textContext() {
  const measureText = vi.fn((text: string) => ({ width: text.length * 10 }))
  const context = {
    measureText,
    save: vi.fn(),
    restore: vi.fn(),
    font: '',
  } as unknown as CanvasRenderingContext2D
  return { context, measureText }
}

function puppet(id: string, overrides: Partial<Puppet> = {}): Puppet {
  return {
    id,
    name: id,
    originalBlob: new Blob(),
    processedBlob: new Blob(),
    x: 600,
    y: 450,
    scale: 1,
    rotation: 0,
    flipX: false,
    visible: true,
    isExample: false,
    ...overrides,
  }
}

function asset(id: string): PuppetAsset {
  return {
    url: '',
    image: { naturalWidth: 200, naturalHeight: 300, id } as unknown as HTMLImageElement,
    silhouette: { id: `${id}-silhouette` } as unknown as HTMLCanvasElement,
  }
}

function canvasContext() {
  const gradient = { addColorStop: vi.fn() }
  const drawImage = vi.fn()
  const context = {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    clip: vi.fn(),
    drawImage,
    createRadialGradient: vi.fn(() => gradient),
    createLinearGradient: vi.fn(() => gradient),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 10 })),
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    textAlign: 'left',
    textBaseline: 'top',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    globalAlpha: 1,
    filter: 'none',
  } as unknown as CanvasRenderingContext2D
  return { context, drawImage }
}

describe('speech bubble text wrapping', () => {
  it('stops after four lines and marks truncated dialogue', () => {
    const { context } = textContext()
    expect(wrapText(context, '一二三四五六七八九十十一十二', 35, 4)).toEqual(['一二三', '四五六', '七八九', '十十…'])
  })

  it('does not add an ellipsis when dialogue fits exactly four lines', () => {
    const { context } = textContext()
    expect(wrapText(context, '一二三四五六七八九十十一', 35, 4)).toEqual(['一二三', '四五六', '七八九', '十十一'])
  })

  it('bounds canvas measurements for very long dialogue', () => {
    const { context, measureText } = textContext()
    const lines = wrapText(context, '很長的台詞'.repeat(20_000), 270, 4)
    expect(lines).toHaveLength(4)
    expect(lines[3]).toMatch(/…$/)
    expect(measureText.mock.calls.length).toBeLessThan(150)
  })
})

describe('speech bubble layout', () => {
  const image = { naturalWidth: 200, naturalHeight: 300 } as HTMLImageElement
  const speakerAsset: PuppetAsset = { url: '', image, silhouette: {} as HTMLCanvasElement }

  it('prefers a clear space above the speaker', () => {
    const { context } = textContext()
    const layout = layoutSpeechBubble(context, puppet('hero'), image, '你好', [], {})
    expect(layout.side).toBe('above')
    expect(layout.y + layout.height).toBeLessThan(450 - 155)
  })

  it('avoids nearby artwork and the speaker instead of only flipping vertically', () => {
    const { context } = textContext()
    const speaker = puppet('hero')
    const tree = puppet('tree', { y: 260 })
    const layout = layoutSpeechBubble(context, speaker, image, '你好', [speaker, tree], { hero: speakerAsset, tree: speakerAsset })
    expect(layout.side).not.toBe('above')
    expect(layout.side).not.toBe('below')
  })

  it('keeps boundary dialogue inside the visible stage', () => {
    const { context } = textContext()
    const speaker = puppet('hero', { x: 180, y: 130 })
    const layout = layoutSpeechBubble(context, speaker, image, '你好', [speaker], { hero: speakerAsset })
    expect(layout.x).toBeGreaterThanOrEqual(124)
    expect(layout.y).toBeGreaterThanOrEqual(104)
    expect(layout.x + layout.width).toBeLessThanOrEqual(1076)
    expect(layout.y + layout.height).toBeLessThanOrEqual(628)
  })

  it('keeps the previous side during small speaker movements', () => {
    const { context } = textContext()
    const previous = { puppetId: 'hero', x: 329, y: 420, width: 150, height: 60, side: 'left' as const }
    const first = layoutSpeechBubble(context, puppet('hero'), image, '嗨', [], {}, previous)
    const moved = layoutSpeechBubble(context, puppet('hero', { y: 460 }), image, '嗨', [], {}, first)
    expect(first.side).toBe('left')
    expect(moved.side).toBe('left')
    expect(moved.x).toBe(first.x)
    expect(moved.y).toBe(430)
  })

  it('accounts for rotated speaker dimensions', () => {
    const { context } = textContext()
    const layout = layoutSpeechBubble(context, puppet('hero', { rotation: 90 }), image, '你好', [], {})
    expect(layout.y + layout.height).toBeLessThan(450 - 103)
  })
})

describe('staging-aware render order', () => {
  it('keeps manual array order and applies role depth only in Magic Theatre', () => {
    const character = puppet('hero', { role: 'character' })
    const scenery = puppet('tree', { role: 'scenery' })
    const prop = puppet('chest', { role: 'prop' })
    const puppets = [character, scenery, prop]
    const assets = { hero: asset('hero-image'), tree: asset('tree-image'), chest: asset('chest-image') }
    const imageOrder = (drawImage: ReturnType<typeof vi.fn>) => drawImage.mock.calls
      .map((call) => (call[0] as { id?: string }).id)
      .filter((id) => id?.endsWith('-image'))

    const manual = canvasContext()
    renderTheatre(manual.context, 'traditional', DEFAULT_LIGHTING, puppets, assets, null, null)
    expect(imageOrder(manual.drawImage)).toEqual(['hero-image', 'tree-image', 'chest-image'])

    const staging = canvasContext()
    renderTheatre(staging.context, 'traditional', DEFAULT_LIGHTING, puppets, assets, null, null, null, undefined, undefined, true)
    expect(imageOrder(staging.drawImage)).toEqual(['tree-image', 'chest-image', 'hero-image'])

    const explicit = canvasContext()
    renderTheatre(explicit.context, 'traditional', DEFAULT_LIGHTING, [{ ...character, layer: -1 }, scenery, prop], assets, null, null, null, undefined, undefined, true)
    expect(imageOrder(explicit.drawImage)).toEqual(['hero-image', 'tree-image', 'chest-image'])
  })
})
