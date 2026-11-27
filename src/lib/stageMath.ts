import type { Puppet } from '../types'

export const STAGE_WIDTH = 1200
export const STAGE_HEIGHT = 750
export const SCREEN = { x: 112, y: 92, width: 976, height: 548 }

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

export function initialPosition(index: number): { x: number; y: number } {
  const positions = [
    { x: 430, y: 430 },
    { x: 740, y: 405 },
    { x: 600, y: 545 },
    { x: 300, y: 545 },
    { x: 880, y: 545 },
  ]
  return positions[index % positions.length]
}

export function puppetBounds(puppet: Puppet, image: HTMLImageElement) {
  const height = 310 * puppet.scale
  const width = height * (image.naturalWidth / image.naturalHeight)
  return { width, height }
}

export function fitScale(image: HTMLImageElement): number {
  const aspect = image.naturalWidth / image.naturalHeight
  return Math.max(0.25, Math.min(1.55, (SCREEN.width - 50) / (310 * aspect)))
}

export function hitTestPuppet(point: { x: number; y: number }, puppet: Puppet, image: HTMLImageElement): boolean {
  if (!puppet.visible) return false
  const angle = (-puppet.rotation * Math.PI) / 180
  const deltaX = point.x - puppet.x
  const deltaY = point.y - puppet.y
  const localX = deltaX * Math.cos(angle) - deltaY * Math.sin(angle)
  const localY = deltaX * Math.sin(angle) + deltaY * Math.cos(angle)
  const { width, height } = puppetBounds(puppet, image)
  return Math.abs(localX) <= width / 2 && Math.abs(localY) <= height / 2
}

export function movePuppet(puppet: Puppet, image: HTMLImageElement, x: number, y: number): Pick<Puppet, 'x' | 'y'> {
  const { width, height } = puppetBounds(puppet, image)
  const angle = puppet.rotation * Math.PI / 180
  const rotatedWidth = Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle))
  const rotatedHeight = Math.abs(width * Math.sin(angle)) + Math.abs(height * Math.cos(angle))
  const halfWidth = Math.min(rotatedWidth / 2, SCREEN.width / 2)
  const halfHeight = Math.min(rotatedHeight / 2, SCREEN.height / 2)
  return {
    x: clamp(x, SCREEN.x + halfWidth, SCREEN.x + SCREEN.width - halfWidth),
    y: clamp(y, SCREEN.y + halfHeight, SCREEN.y + SCREEN.height - halfHeight),
  }
}
