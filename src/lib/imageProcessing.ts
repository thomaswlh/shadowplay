import type { BackgroundMode } from '../types'

export const MAX_IMPORT_BYTES = 25 * 1024 * 1024
export const MAX_IMAGE_EDGE = 1600

export interface BackgroundOptions {
  mode: BackgroundMode
  tolerance: number
}

export function isValidImageFile(file: File): boolean {
  return file.type.startsWith('image/') && file.size > 0 && file.size <= MAX_IMPORT_BYTES
}

export function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('無法讀取這張圖片，請換成 JPG、PNG 或 WebP 再試一次。'))
    }
    image.src = url
  })
}

export async function decodeImport(file: File): Promise<HTMLCanvasElement> {
  if (!isValidImageFile(file)) {
    throw new Error('請選擇 25 MB 以下的 JPG、PNG 或 WebP 圖片。')
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('圖片格式無法讀取，請用手機相簿中的原始照片再試一次。')
  }

  const ratio = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('這個瀏覽器無法處理圖片。')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('圖片輸出失敗，請重新再試。'))
    }, 'image/png')
  })
}

function cornerColor(data: Uint8ClampedArray, width: number, height: number): [number, number, number] {
  const radius = Math.max(1, Math.min(5, Math.floor(Math.min(width, height) / 8)))
  const samples: [number, number, number][] = []

  for (const [startX, startY] of [[0, 0], [width - radius, 0], [0, height - radius], [width - radius, height - radius]]) {
    let red = 0
    let green = 0
    let blue = 0
    let count = 0
    for (let y = startY; y < startY + radius; y += 1) {
      for (let x = startX; x < startX + radius; x += 1) {
        const index = (y * width + x) * 4
        if (data[index + 3] < 16) continue
        red += data[index]
        green += data[index + 1]
        blue += data[index + 2]
        count += 1
      }
    }
    if (count > 0) samples.push([red / count, green / count, blue / count])
  }

  if (samples.length === 0) return [255, 255, 255]
  const median = (channel: number) => {
    const values = samples.map((sample) => sample[channel]).sort((a, b) => a - b)
    const middle = Math.floor(values.length / 2)
    return values.length % 2 === 0 ? (values[middle - 1] + values[middle]) / 2 : values[middle]
  }
  return [median(0), median(1), median(2)]
}

function colorDistance(index: number, data: Uint8ClampedArray, background: [number, number, number]): number {
  const red = data[index] - background[0]
  const green = data[index + 1] - background[1]
  const blue = data[index + 2] - background[2]
  return Math.sqrt((red * red + green * green + blue * blue) / 3)
}

export function removeConnectedBackground(imageData: ImageData, options: BackgroundOptions): ImageData {
  const { width, height } = imageData
  const source = imageData.data
  const output = new Uint8ClampedArray(source)
  const background = cornerColor(source, width, height)
  const modeFactor = options.mode === 'light' ? 0.85 : options.mode === 'dark' ? 1.1 : 1
  const softLimit = options.tolerance * modeFactor * 1.6
  const solidLimit = softLimit * 0.45
  const visited = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let head = 0
  let tail = 0

  const enqueue = (pixel: number) => {
    if (visited[pixel]) return
    const index = pixel * 4
    if (source[index + 3] < 8 || colorDistance(index, source, background) > softLimit) return
    visited[pixel] = 1
    queue[tail] = pixel
    tail += 1
  }

  for (let x = 0; x < width; x += 1) {
    enqueue(x)
    enqueue((height - 1) * width + x)
  }
  for (let y = 1; y < height - 1; y += 1) {
    enqueue(y * width)
    enqueue(y * width + width - 1)
  }

  while (head < tail) {
    const pixel = queue[head]
    head += 1
    const x = pixel % width
    const y = Math.floor(pixel / width)
    const distance = colorDistance(pixel * 4, source, background)
    const fade = Math.max(0, Math.min(1, (distance - solidLimit) / (softLimit - solidLimit)))
    output[pixel * 4 + 3] = Math.round(source[pixel * 4 + 3] * fade)

    if (x > 0) enqueue(pixel - 1)
    if (x < width - 1) enqueue(pixel + 1)
    if (y > 0) enqueue(pixel - width)
    if (y < height - 1) enqueue(pixel + width)
  }

  return new ImageData(output, width, height)
}

export function cropTransparentBounds(canvas: HTMLCanvasElement, padding = 8): HTMLCanvasElement {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('無法檢查去背結果。')
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  let left = canvas.width
  let top = canvas.height
  let right = -1
  let bottom = -1

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      if (data[(y * canvas.width + x) * 4 + 3] > 8) {
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
  }

  if (right < 0) throw new Error('畫面中沒有留下可見的作品，請降低去背強度或用畫筆補回。')

  left = Math.max(0, left - padding)
  top = Math.max(0, top - padding)
  right = Math.min(canvas.width - 1, right + padding)
  bottom = Math.min(canvas.height - 1, bottom + padding)
  const cropped = document.createElement('canvas')
  cropped.width = right - left + 1
  cropped.height = bottom - top + 1
  cropped.getContext('2d')?.drawImage(canvas, left, top, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height)
  return cropped
}

export function makeSilhouette(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('無法建立剪影。')
  context.drawImage(image, 0, 0)
  context.globalCompositeOperation = 'source-in'
  context.fillStyle = '#1d130e'
  context.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
