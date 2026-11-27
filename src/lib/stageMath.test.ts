import { describe, expect, it } from 'vitest'
import type { Puppet } from '../types'
import { fitScale, hitTestPuppet, initialPosition, movePuppet, puppetBounds, SCREEN } from './stageMath'

const image = { naturalWidth: 200, naturalHeight: 400 } as HTMLImageElement
const puppet: Puppet = {
  id: 'test',
  name: '測試',
  originalBlob: new Blob(),
  processedBlob: new Blob(),
  x: 600,
  y: 400,
  scale: 1,
  rotation: 0,
  flipX: false,
  visible: true,
  isExample: false,
}

describe('stage geometry', () => {
  it('keeps the artwork aspect ratio', () => {
    expect(puppetBounds(puppet, image)).toEqual({ width: 155, height: 310 })
  })

  it('hits a puppet at its center and misses outside its bounds', () => {
    expect(hitTestPuppet({ x: 600, y: 400 }, puppet, image)).toBe(true)
    expect(hitTestPuppet({ x: 500, y: 400 }, puppet, image)).toBe(false)
  })

  it('accounts for rotation when selecting a puppet', () => {
    const rotated = { ...puppet, rotation: 90 }
    expect(hitTestPuppet({ x: 750, y: 400 }, rotated, image)).toBe(true)
    expect(hitTestPuppet({ x: 600, y: 250 }, rotated, image)).toBe(false)
  })

  it('constrains movement to the illuminated screen', () => {
    const position = movePuppet(puppet, image, -500, 2000)
    expect(position.x).toBe(SCREEN.x + 77.5)
    expect(position.y).toBe(SCREEN.y + SCREEN.height - 155)
  })

  it('uses rotated bounds when constraining movement', () => {
    const position = movePuppet({ ...puppet, rotation: 90 }, image, -500, 2000)
    expect(position.x).toBe(SCREEN.x + 155)
    expect(position.y).toBe(SCREEN.y + SCREEN.height - 77.5)
  })

  it('fits wide artwork without allowing an unusably tiny scale', () => {
    const wide = { naturalWidth: 4000, naturalHeight: 100 } as HTMLImageElement
    expect(fitScale(wide)).toBe(0.25)
  })

  it('spreads initial puppets across repeatable stage positions', () => {
    expect(initialPosition(0)).not.toEqual(initialPosition(1))
    expect(initialPosition(5)).toEqual(initialPosition(0))
  })
})
