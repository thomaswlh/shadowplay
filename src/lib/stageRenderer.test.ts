import { describe, expect, it, vi } from 'vitest'
import { wrapText } from './stageRenderer'

function textContext() {
  const measureText = vi.fn((text: string) => ({ width: text.length * 10 }))
  return { context: { measureText } as unknown as CanvasRenderingContext2D, measureText }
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
