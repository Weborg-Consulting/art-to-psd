import { describe, expect, it } from 'vitest'
import { clampByte, rint } from './math'

describe('rint', () => {
  it.each([
    [0.5, 0],
    [1.5, 2],
    [2.5, 2],
    [254.5, 254],
    [255.5, 256],
    [-0.5, 0],
    [-1.5, -2],
  ])('rounds the tie %d to the even neighbour %d', (v, want) => {
    expect(rint(v)).toBe(want)
  })

  it.each([
    [1.49, 1],
    [1.51, 2],
    [127.0000001, 127],
    [0, 0],
  ])('rounds %d to the nearest integer %d', (v, want) => {
    expect(rint(v)).toBe(want)
  })

  it('agrees with Math.round everywhere except exact ties', () => {
    for (let i = 0; i <= 25_500; i++) {
      const v = i / 100 + 0.013
      expect(rint(v)).toBe(Math.round(v))
    }
  })
})

describe('clampByte', () => {
  it.each([
    [-1, 0],
    [0, 0],
    [128, 128],
    [255, 255],
    [256, 255],
  ])('clamps %d to %d', (v, want) => {
    expect(clampByte(v)).toBe(want)
  })
})
