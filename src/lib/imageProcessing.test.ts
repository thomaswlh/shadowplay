import { beforeAll, describe, expect, it } from 'vitest'
import { isValidImageFile, removeConnectedBackground } from './imageProcessing'

class TestImageData {
  constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
}

beforeAll(() => {
  globalThis.ImageData = TestImageData as unknown as typeof ImageData
})

function imageWithPixels(width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(paint(x, y), (y * width + x) * 4)
    }
  }
  return new TestImageData(data, width, height) as ImageData
}

function alpha(imageData: ImageData, x: number, y: number): number {
  return imageData.data[(y * imageData.width + x) * 4 + 3]
}

describe('removeConnectedBackground', () => {
  it('removes the connected outer background while preserving the character colors', () => {
    const source = imageWithPixels(24, 24, (x, y) => {
      const character = x >= 8 && x < 16 && y >= 8 && y < 16
      return character ? [180, 45, 35, 255] : [242, 240, 232, 255]
    })
    const result = removeConnectedBackground(source, { mode: 'auto', tolerance: 24 })

    expect(alpha(result, 0, 0)).toBe(0)
    expect(alpha(result, 23, 23)).toBe(0)
    expect(alpha(result, 10, 10)).toBe(255)
    expect(Array.from(result.data.slice((10 * 24 + 10) * 4, (10 * 24 + 10) * 4 + 4))).toEqual([180, 45, 35, 255])
    expect(alpha(source, 0, 0)).toBe(255)
  })

  it('does not erase a same-colored island enclosed by the artwork', () => {
    const source = imageWithPixels(24, 24, (x, y) => {
      const ring = x >= 6 && x < 18 && y >= 6 && y < 18 && (x < 9 || x >= 15 || y < 9 || y >= 15)
      return ring ? [180, 45, 35, 255] : [242, 240, 232, 255]
    })
    const result = removeConnectedBackground(source, { mode: 'light', tolerance: 24 })

    expect(alpha(result, 0, 0)).toBe(0)
    expect(alpha(result, 12, 12)).toBe(255)
    expect(alpha(result, 7, 7)).toBe(255)
  })

  it('keeps existing transparency and leaves dissimilar border pixels intact', () => {
    const source = imageWithPixels(12, 12, (x, y) => {
      if (x === 0 && y === 0) return [0, 0, 0, 0]
      if (y === 0) return [20, 120, 90, 210]
      return [245, 245, 245, 255]
    })
    const result = removeConnectedBackground(source, { mode: 'dark', tolerance: 10 })

    expect(alpha(result, 0, 0)).toBe(0)
    expect(alpha(result, 6, 0)).toBe(210)
    expect(alpha(result, 6, 6)).toBe(0)
  })
})

describe('isValidImageFile', () => {
  it('accepts supported nonempty images within the size limit', () => {
    expect(isValidImageFile(new File(['image'], 'puppet.jpg', { type: 'image/jpeg' }))).toBe(true)
  })

  it('rejects empty, non-image, and oversized files', () => {
    expect(isValidImageFile(new File([], 'empty.png', { type: 'image/png' }))).toBe(false)
    expect(isValidImageFile(new File(['text'], 'notes.txt', { type: 'text/plain' }))).toBe(false)
    expect(isValidImageFile(new File([new Uint8Array(25 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' }))).toBe(false)
  })
})
