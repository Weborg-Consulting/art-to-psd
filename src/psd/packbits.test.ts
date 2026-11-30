import { describe, expect, it } from 'vitest'
import { maxPackedRow, packRow, unpackRow } from './packbits'

function pack(bytes: number[]): number[] {
  const src = new Uint8Array(bytes)
  const dst = new Uint8Array(maxPackedRow(src.length))
  return [...dst.subarray(0, packRow(src, 0, src.length, dst, 0))]
}

// Deterministic pseudo-random bytes with a small alphabet, so runs occur.
function sample(seed: number, length: number, alphabet: number): Uint8Array {
  const out = new Uint8Array(length)
  let s = seed
  for (let i = 0; i < length; i++) {
    s = (s * 1103515245 + 12345) >>> 0
    out[i] = (s >>> 16) % alphabet
  }
  return out
}

describe('packRow', () => {
  it.each([
    ['a single byte', [7], [0, 7]],
    ['a run of three', [5, 5, 5], [254, 5]],
    ['a pair, which stays literal', [5, 5, 6], [2, 5, 5, 6]],
    ['literal then run', [1, 2, 9, 9, 9, 9], [1, 1, 2, 253, 9]],
    ['run then literal', [0, 0, 0, 4], [254, 0, 0, 4]],
  ])('encodes %s', (_name, input, want) => {
    expect(pack(input)).toEqual(want)
  })

  it('splits runs longer than 128', () => {
    expect(pack(new Array<number>(300).fill(1))).toEqual([129, 1, 129, 1, 213, 1])
  })

  it('splits literals longer than 128', () => {
    const input = Array.from({ length: 200 }, (_, i) => i % 2)
    const out = pack(input)
    expect(out[0]).toBe(127)
    expect(out[129]).toBe(71)
    expect(out).toHaveLength(202)
  })

  it('encodes only the requested slice and writes at the given position', () => {
    const src = new Uint8Array([9, 3, 3, 3, 9])
    const dst = new Uint8Array(8).fill(0xaa)
    expect(packRow(src, 1, 3, dst, 2)).toBe(4)
    expect([...dst]).toEqual([0xaa, 0xaa, 254, 3, 0xaa, 0xaa, 0xaa, 0xaa])
  })

  it('round-trips and stays within maxPackedRow across many inputs', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const length = 1 + ((seed * 37) % 700)
      const src = sample(seed, length, 1 + (seed % 5))
      const dst = new Uint8Array(maxPackedRow(length))
      const end = packRow(src, 0, length, dst, 0)
      expect(end).toBeLessThanOrEqual(maxPackedRow(length))
      expect(unpackRow(dst.subarray(0, end), length)).toEqual(src)
    }
  })

  it('round-trips a row with no repeats at all', () => {
    const src = Uint8Array.from({ length: 256 }, (_, i) => i)
    const dst = new Uint8Array(maxPackedRow(256))
    const end = packRow(src, 0, 256, dst, 0)
    expect(unpackRow(dst.subarray(0, end), 256)).toEqual(src)
  })
})

describe('unpackRow', () => {
  it('ignores the no-op header 128', () => {
    expect([...unpackRow(new Uint8Array([128, 0, 4]), 1)]).toEqual([4])
  })
})
