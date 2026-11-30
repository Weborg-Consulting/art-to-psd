import { describe, expect, it } from 'vitest'
import { MERGE_SHARE, planProgress } from './progress'

describe('planProgress', () => {
  it('weights each layer by its pixel count', () => {
    const { afterLayer } = planProgress([300, 100], 400)
    // total = 300 + 100 + 400 * 0.25 = 500
    expect(afterLayer).toEqual([0.6, 0.8])
  })

  it('always increases and stays below 1, leaving room for the flattened image', () => {
    const { afterLayer } = planProgress([4_528_384, 33_040, 0, 1_235_480], 4_528_384)
    for (let i = 1; i < afterLayer.length; i++) {
      expect(afterLayer[i]).toBeGreaterThan(afterLayer[i - 1] ?? 0)
    }
    expect(afterLayer.at(-1)).toBeLessThan(1)
  })

  it('moves the bar for empty layers too', () => {
    const { afterLayer } = planProgress([0, 0], 0)
    expect(afterLayer[0]).toBeGreaterThan(0)
    expect(afterLayer[1]).toBeGreaterThan(afterLayer[0] ?? 0)
  })

  it('handles a file with no layers', () => {
    expect(planProgress([], 100).afterLayer).toEqual([])
  })

  it('counts the flattened image as a quarter of the canvas', () => {
    expect(MERGE_SHARE).toBe(0.25)
  })
})
