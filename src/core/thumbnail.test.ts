import { describe, expect, it } from 'vitest'
import { binMap, thumbnail, thumbnailSize } from './thumbnail'

const planes = (r: number[], g: number[], b: number[]): [Uint8Array, Uint8Array, Uint8Array] => [
  Uint8Array.from(r),
  Uint8Array.from(g),
  Uint8Array.from(b),
]

describe('thumbnailSize', () => {
  it.each([
    [2128, 2128, 160, 160, 160],
    [2112, 3264, 160, 104, 160],
    [3300, 2550, 160, 160, 124],
    [100, 50, 160, 100, 50],
    [10_000, 1, 160, 160, 1],
  ])('%d×%d fits in %d as %d×%d', (w, h, max, tw, th) => {
    expect(thumbnailSize(w, h, max)).toEqual({ width: tw, height: th })
  })
})

describe('binMap', () => {
  it('spreads source pixels evenly over the preview', () => {
    expect([...binMap(5, 2)]).toEqual([0, 0, 0, 1, 1])
    expect([...binMap(4, 4)]).toEqual([0, 1, 2, 3])
  })
})

describe('thumbnail', () => {
  it('averages each block of source pixels, fully opaque', () => {
    // 4×2 picture to 2×1: left half and right half averaged.
    const t = thumbnail(
      planes(
        [0, 10, 200, 100, 20, 30, 0, 100],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [0, 0, 255, 255, 0, 0, 255, 255],
      ),
      4,
      2,
      2,
    )
    expect(t).toMatchObject({ width: 2, height: 1 })
    expect([...t.rgba]).toEqual([15, 1, 0, 255, 100, 1, 255, 255])
  })

  it('copies a picture already small enough', () => {
    const t = thumbnail(planes([9, 8], [7, 6], [5, 4]), 2, 1, 160)
    expect([...t.rgba]).toEqual([9, 7, 5, 255, 8, 6, 4, 255])
  })

  it('rounds averages to the nearest value', () => {
    const t = thumbnail(planes([0, 1], [0, 0], [0, 0]), 2, 1, 1)
    expect([...t.rgba]).toEqual([1, 0, 0, 255])
  })
})
