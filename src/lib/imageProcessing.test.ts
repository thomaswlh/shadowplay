import { beforeAll, describe, expect, it } from 'vitest'
import { isValidImageFile, readImageDimensions, removeConnectedBackground } from './imageProcessing'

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

  it('rejects empty, unsupported, and oversized files', () => {
    expect(isValidImageFile(new File([], 'empty.png', { type: 'image/png' }))).toBe(false)
    expect(isValidImageFile(new File(['text'], 'notes.txt', { type: 'text/plain' }))).toBe(false)
    expect(isValidImageFile(new File(['gif'], 'image.gif', { type: 'image/gif' }))).toBe(false)
    expect(isValidImageFile(new File([new Uint8Array(25 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' }))).toBe(false)
  })
})

function pngHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(24)
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

function jpegHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(21)
  bytes.set([255, 216, 255, 192])
  const view = new DataView(bytes.buffer)
  view.setUint16(4, 17)
  view.setUint16(7, height)
  view.setUint16(9, width)
  return bytes
}

function webpHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(30)
  bytes.set([82, 73, 70, 70])
  bytes.set([87, 69, 66, 80], 8)
  bytes.set([86, 80, 56, 88], 12)
  bytes[24] = width - 1
  bytes[25] = (width - 1) >>> 8
  bytes[26] = (width - 1) >>> 16
  bytes[27] = height - 1
  bytes[28] = (height - 1) >>> 8
  bytes[29] = (height - 1) >>> 16
  return bytes
}

describe('readImageDimensions', () => {
  it('reads PNG dimensions before decode', async () => {
    const file = new File([pngHeader(1200, 800)], 'photo.png', { type: 'image/png' })
    await expect(readImageDimensions(file)).resolves.toEqual({ width: 1200, height: 800 })
  })

  it('reads JPEG and WebP dimensions before decode', async () => {
    await expect(readImageDimensions(new File([jpegHeader(4032, 3024)], 'photo.jpg', { type: 'image/jpeg' }))).resolves.toEqual({ width: 4032, height: 3024 })
    await expect(readImageDimensions(new File([webpHeader(1920, 1080)], 'photo.webp', { type: 'image/webp' }))).resolves.toEqual({ width: 1920, height: 1080 })
  })

  it('rejects mismatched signatures and excessive pixel counts', async () => {
    const fake = new File([pngHeader(1200, 800)], 'fake.jpg', { type: 'image/jpeg' })
    await expect(readImageDimensions(fake)).rejects.toThrow('內容與格式不符')
    const huge = new File([pngHeader(7000, 6000)], 'huge.png', { type: 'image/png' })
    await expect(readImageDimensions(huge)).rejects.toThrow('40 MP')
  })
})
