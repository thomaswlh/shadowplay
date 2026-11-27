import { describe, expect, it } from 'vitest'
import type { Puppet } from '../types'
import { createExamplePerformance, createStoryDraft, parsePerformance, performanceDuration } from './performance'

function puppet(id: string, name: string): Puppet {
  return {
    id,
    name,
    originalBlob: new Blob(['image']),
    processedBlob: new Blob(['image']),
    x: 420,
    y: 450,
    scale: 0.8,
    rotation: 0,
    flipX: false,
    visible: true,
    isExample: false,
  }
}

const puppets = [puppet('dino', '小恐龍'), puppet('rabbit', '月兔'), puppet('flower', '小花')]

describe('performance stories', () => {
  it('imports a complete story and maps cast names to real artwork', () => {
    const story = createExamplePerformance(puppets)
    const parsed = parsePerformance(JSON.stringify(story), puppets)
    expect(parsed.title).toContain('小恐龍')
    expect(parsed.cast.map((entry) => entry.name)).toEqual(['小恐龍', '月兔', '小花'])
    expect(performanceDuration(parsed)).toBeGreaterThan(30)
    expect(performanceDuration(parsed)).toBeLessThanOrEqual(180)
  })

  it('accepts one character and preserves a specific idea without duplicate punctuation', () => {
    const story = createStoryDraft([puppets[0]], '我想去月亮找巨大的冰淇淋。')
    expect(story.cast).toHaveLength(1)
    expect(story.cues.some((cue) => cue.kind === 'narrate' && cue.text.includes('巨大的冰淇淋'))).toBe(true)
    const speech = story.cues.flatMap((cue) => cue.kind === 'say' || cue.kind === 'narrate' ? [cue.text] : []).join('\n')
    expect(speech).not.toContain('。」。')
    expect(speech).not.toContain('和大家一起完成冒險')
    expect(() => parsePerformance(JSON.stringify(story), [puppets[0]])).not.toThrow()
  })

  it('moves a later explicit entrance before first dialogue without duplicating it', () => {
    const story = createExamplePerformance([puppets[0]])
    story.cues = [
      { kind: 'scene', scene: 'traditional', duration: 1 },
      { kind: 'say', puppetId: 'dino', text: '你好', duration: 3 },
      { kind: 'enter', puppetId: 'dino', x: 700, y: 420, from: 'right', duration: 1.2 },
      { kind: 'narrate', text: '故事結束', duration: 3 },
    ]
    const parsed = parsePerformance(JSON.stringify(story), puppets)
    const entrances = parsed.cues.filter((cue) => cue.kind === 'enter')
    expect(entrances).toHaveLength(1)
    expect(entrances[0]).toMatchObject({ x: 700, y: 420, from: 'right' })
    expect(parsed.cues.findIndex((cue) => cue.kind === 'enter')).toBeLessThan(parsed.cues.findIndex((cue) => cue.kind === 'say'))
  })

  it('adds a safe entrance when imported dialogue omits one', () => {
    const story = createExamplePerformance([puppets[0]])
    story.cues = [
      { kind: 'scene', scene: 'traditional', duration: 1 },
      { kind: 'say', puppetId: 'dino', text: '你好', duration: 3 },
      { kind: 'narrate', text: '故事結束', duration: 3 },
    ]
    const parsed = parsePerformance(JSON.stringify(story), puppets)
    expect(parsed.cues[1]).toMatchObject({ kind: 'enter', puppetId: 'dino' })
  })

  it('rejects nonexistent cast and unsupported actions', () => {
    const story = createExamplePerformance(puppets)
    story.cast[0].id = 'missing'
    expect(() => parsePerformance(JSON.stringify(story), puppets)).toThrow('舞台上沒有')
    story.cast[0].id = 'dino'
    story.cues[1] = { kind: 'action', puppetId: 'dino', action: 'eval' as 'jump', duration: 1 }
    expect(() => parsePerformance(JSON.stringify(story), puppets)).toThrow('不支援的角色動作')
  })

  it('keeps code-like dialogue as inert text', () => {
    const story = createExamplePerformance([puppets[0]])
    const dialogue = '<img src=x onerror=alert(1)>'
    story.cues = [
      { kind: 'scene', scene: 'traditional', duration: 1 },
      { kind: 'narrate', text: dialogue, duration: 3 },
      { kind: 'say', puppetId: 'dino', text: '這是台詞，不是程式。', duration: 3 },
    ]
    const parsed = parsePerformance(JSON.stringify(story), puppets)
    expect(parsed.cues.find((cue) => cue.kind === 'narrate')).toMatchObject({ text: dialogue })
  })

  it('rejects malformed JSON, excessive duration, and invalid positions', () => {
    expect(() => parsePerformance('{broken', puppets)).toThrow('JSON 格式不完整')
    const story = createExamplePerformance(puppets)
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    story.cues.push({ kind: 'narrate', text: '等待', duration: 16 })
    expect(() => parsePerformance(JSON.stringify(story), puppets)).toThrow('超過 3 分鐘')
    story.cues = [
      { kind: 'move', puppetId: 'dino', x: 9999, y: 300, duration: 2 },
      { kind: 'narrate', text: '你好', duration: 3 },
      { kind: 'narrate', text: '再見', duration: 3 },
    ]
    expect(() => parsePerformance(JSON.stringify(story), puppets)).toThrow('舞台位置')
  })

  it('accepts an outer AI markdown fence but not repaired internal JSON', () => {
    const story = createExamplePerformance([puppets[0]])
    expect(() => parsePerformance(`\`\`\`json\n${JSON.stringify(story)}\n\`\`\``, puppets)).not.toThrow()
    expect(() => parsePerformance('{"format":"shadowplay-performance",}', puppets)).toThrow('JSON 格式不完整')
  })

  it('enforces the file limit on UTF-8 bytes rather than character count', () => {
    const source = JSON.stringify({ text: '影'.repeat(180_000) })
    expect(source.length).toBeLessThan(512 * 1024)
    expect(new TextEncoder().encode(source).byteLength).toBeGreaterThan(512 * 1024)
    expect(() => parsePerformance(source, puppets)).toThrow('超過 512 KB')
  })
})
