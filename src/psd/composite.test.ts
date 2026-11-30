import { describe, expect, it } from 'vitest'
import { blend, drawLayer, pixelAlpha, whiteCanvas } from './composite'

describe('blend', () => {
  it.each([
    [0, 255, 1, 0],
    [0, 255, 0, 255],
    [100, 200, 0.5, 150],
    [0, 1, 0.5, 0],
    [0, 3, 0.5, 2],
  ])('blends src %d over dst %d at alpha %d to %d', (src, dst, a, want) => {
    expect(blend(src, dst, a)).toBe(want)
  })
})

describe('pixelAlpha', () => {
  it('multiplies pixel alpha by layer opacity', () => {
    expect(pixelAlpha(255, 0.5)).toBe(0.5)
    expect(pixelAlpha(0, 1)).toBe(0)
  })
})

describe('drawLayer', () => {
  const planes = (a: number[], r: number[], g: number[], b: number[]): Uint8Array[] =>
    [a, r, g, b].map((p) => new Uint8Array(p))

  it('paints opaque pixels at the layer position and leaves the rest white', () => {
    const canvas = whiteCanvas(9)
    drawLayer(canvas, planes([255], [10], [20], [30]), {
      left: 1,
      top: 2,
      width: 1,
      height: 1,
      opacity: 1,
      canvasWidth: 3,
    })
    expect([...canvas[0]]).toEqual([255, 255, 255, 255, 255, 255, 255, 10, 255])
    expect(canvas[1][7]).toBe(20)
    expect(canvas[2][7]).toBe(30)
  })

  it('skips fully transparent pixels and blends partial ones', () => {
    const canvas = whiteCanvas(2)
    drawLayer(canvas, planes([0, 255], [0, 0], [0, 0], [0, 0]), {
      left: 0,
      top: 0,
      width: 2,
      height: 1,
      opacity: 0.5,
      canvasWidth: 2,
    })
    expect([...canvas[0]]).toEqual([255, 128])
  })

  it('refuses fewer than four planes', () => {
    const at = { left: 0, top: 0, width: 0, height: 0, opacity: 1, canvasWidth: 1 }
    expect(() => {
      drawLayer(whiteCanvas(1), [new Uint8Array(0)], at)
    }).toThrow(/four planes/)
  })
})
