import type { Puppet } from '../types'
import { initialPosition } from './stageMath'

const EXAMPLES = [
  { path: '/examples/dragon.svg', name: '小赤龍（示範）', x: 410, y: 425, scale: 0.83 },
  { path: '/examples/rabbit.svg', name: '月兔（示範）', x: 745, y: 438, scale: 0.76 },
  { path: '/examples/flower.svg', name: '會跳舞的花（示範）', x: 605, y: 552, scale: 0.58 },
]

export async function createExamplePuppets(): Promise<Puppet[]> {
  return Promise.all(EXAMPLES.map(async (example, index) => {
    const response = await fetch(example.path)
    if (!response.ok) throw new Error('示範角色載入失敗，請重新整理頁面。')
    const blob = await response.blob()
    return {
      id: `example-${index + 1}`,
      name: example.name,
      originalBlob: blob,
      processedBlob: blob,
      x: example.x,
      y: example.y,
      scale: example.scale,
      rotation: 0,
      flipX: false,
      visible: true,
      isExample: true,
    }
  }))
}

export async function createExamplePuppet(index: number): Promise<Puppet> {
  const puppets = await createExamplePuppets()
  const puppet = puppets[index]
  return {
    ...puppet,
    id: crypto.randomUUID(),
    x: initialPosition(index).x,
    y: initialPosition(index).y,
  }
}
