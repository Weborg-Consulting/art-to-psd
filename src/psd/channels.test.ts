import { describe, expect, it } from 'vitest'
import { encodeChannel, encodeMerged, packPlane, splitPlanes } from './channels'
import { unpackRow } from './packbits'

const u16 = (b: Uint8Array, at: number): number => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0)

describe('splitPlanes', () => {
  it('returns alpha, red, green, blue planes from interleaved RGBA', () => {
    const rgba = new Uint8Array([10, 20, 30, 40, 11, 21, 31, 41])
    expect(splitPlanes(rgba, 2).map((p) => [...p])).toEqual([
      [40, 41],
      [10, 11],
      [20, 21],
      [30, 31],
    ])
  })

  it('handles an empty layer', () => {
    expect(splitPlanes(new Uint8Array(0), 0).map((p) => p.length)).toEqual([0, 0, 0, 0])
  })
})

describe('packPlane', () => {
  it('packs each row separately and records each row length', () => {
    const plane = new Uint8Array([0, 0, 0, 0, 1, 2, 3, 4])
    const { rowLengths, data } = packPlane(plane, 4, 2)
    expect([...rowLengths]).toEqual([2, 5])
    expect([...unpackRow(data.subarray(0, 2), 4)]).toEqual([0, 0, 0, 0])
    expect([...unpackRow(data.subarray(2), 4)]).toEqual([1, 2, 3, 4])
  })
})

describe('encodeChannel', () => {
  const plane = new Uint8Array([7, 7, 7, 7, 7, 7])

  it('writes raw data after compression type 0', () => {
    expect([...encodeChannel(plane, 3, 2, 'raw')]).toEqual([0, 0, 7, 7, 7, 7, 7, 7])
  })

  it('writes compression type 1, the row lengths, then packed rows', () => {
    const out = encodeChannel(plane, 3, 2, 'rle')
    expect(u16(out, 0)).toBe(1)
    expect([u16(out, 2), u16(out, 4)]).toEqual([2, 2])
    expect([...out.subarray(6)]).toEqual([254, 7, 254, 7])
  })

  it('encodes an empty layer as a bare compression field', () => {
    expect([...encodeChannel(new Uint8Array(0), 0, 0, 'rle')]).toEqual([0, 1])
    expect([...encodeChannel(new Uint8Array(0), 0, 0, 'raw')]).toEqual([0, 0])
  })
})

describe('encodeMerged', () => {
  const planes = [new Uint8Array([1, 1, 1]), new Uint8Array([2, 2, 2]), new Uint8Array([3, 3, 3])]

  it('writes one compression field then the raw planes in order', () => {
    const parts = encodeMerged(planes, 3, 1, 'raw')
    expect(parts.map((p) => [...p])).toEqual([
      [0, 0],
      [1, 1, 1],
      [2, 2, 2],
      [3, 3, 3],
    ])
  })

  it('lists every row length of every plane before any packed data', () => {
    const [counts, ...data] = encodeMerged(planes, 3, 1, 'rle')
    expect(counts && [...counts]).toEqual([0, 1, 0, 2, 0, 2, 0, 2])
    expect(data.map((d) => [...d])).toEqual([
      [254, 1],
      [254, 2],
      [254, 3],
    ])
  })
})
