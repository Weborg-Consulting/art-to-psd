import { describe, expect, it } from 'vitest'
import {
  documentHead,
  layerInfoLength,
  layerRecord,
  layerSectionTail,
  opacityByte,
  pascalName,
  unicodeNameBlock,
} from './records'

const ascii = (b: Uint8Array, from: number, n: number): string =>
  String.fromCharCode(...b.subarray(from, from + n))
const view = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength)

describe('pascalName', () => {
  it.each([
    ['', [0, 0, 0, 0]],
    ['ab', [2, 97, 98, 0]],
    ['abc', [3, 97, 98, 99]],
    ['abcd', [4, 97, 98, 99, 100, 0, 0, 0]],
  ])('pads %j to a multiple of four bytes', (name, want) => {
    expect([...pascalName(name)]).toEqual(want)
  })

  it('replaces each non-ASCII character, including astral ones, with one "?"', () => {
    expect(ascii(pascalName('‘Hi’ 🎨'), 1, 6)).toBe('?Hi? ?')
  })

  it('truncates to 255 characters', () => {
    const out = pascalName('x'.repeat(400))
    expect(out[0]).toBe(255)
    expect(out.length).toBe(256)
  })
})

describe('unicodeNameBlock', () => {
  it('stores UTF-16 code units under the luni key, padded to four bytes', () => {
    const b = unicodeNameBlock('A’')
    expect(ascii(b, 0, 8)).toBe('8BIMluni')
    expect(view(b).getUint32(8)).toBe(8)
    expect(view(b).getUint32(12)).toBe(2)
    expect([view(b).getUint16(16), view(b).getUint16(18)]).toEqual([0x41, 0x2019])
    expect(b.length).toBe(20)
  })

  it('counts a surrogate pair as two code units', () => {
    const b = unicodeNameBlock('🎨')
    expect(view(b).getUint32(12)).toBe(2)
  })

  it('pads an odd number of code units', () => {
    expect(unicodeNameBlock('abc').length).toBe(12 + 12)
  })
})

describe('opacityByte', () => {
  it.each([
    [1, 255],
    [0, 0],
    [0.5, 128],
    [2, 255],
    [-1, 0],
  ])('maps %d to %d', (opacity, want) => {
    expect(opacityByte(opacity)).toBe(want)
  })
})

describe('layerRecord', () => {
  const base = {
    name: 'Ink',
    visible: true,
    opacity: 1,
    top: 10,
    left: 20,
    width: 30,
    height: 40,
    channelLengths: [102, 103, 104, 105],
  }

  it('writes the bounds, channels, blend mode and flags', () => {
    const b = layerRecord(base)
    const v = view(b)
    expect([v.getInt32(0), v.getInt32(4), v.getInt32(8), v.getInt32(12)]).toEqual([10, 20, 50, 50])
    expect(v.getUint16(16)).toBe(4)
    const channels = [0, 1, 2, 3].map((i) => [v.getInt16(18 + i * 6), v.getUint32(20 + i * 6)])
    expect(channels).toEqual([
      [-1, 102],
      [0, 103],
      [1, 104],
      [2, 105],
    ])
    expect(ascii(b, 42, 8)).toBe('8BIMnorm')
    expect([b[50], b[51], b[52], b[53]]).toEqual([255, 0, 0, 0])
  })

  it('marks a hidden layer with flag bit 1', () => {
    expect(layerRecord({ ...base, visible: false })[52]).toBe(0x02)
  })

  it('declares an extra-data length that covers the name blocks exactly', () => {
    const b = layerRecord(base)
    const extra = view(b).getUint32(54)
    expect(58 + extra).toBe(b.length)
  })

  it('appends further blocks after the name blocks and counts them', () => {
    const block = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
    const plain = layerRecord(base)
    const b = layerRecord({ ...base, blocks: [block] })
    expect(b.length).toBe(plain.length + 8)
    expect(58 + view(b).getUint32(54)).toBe(b.length)
    expect([...b.subarray(-8)]).toEqual([...block])
  })
})

describe('documentHead', () => {
  it('describes an 8-bit RGB document and opens the layer section', () => {
    const b = documentHead(2128, 1000, 500, 13)
    const v = view(b)
    expect(ascii(b, 0, 4)).toBe('8BPS')
    expect(v.getUint16(4)).toBe(1)
    expect(v.getUint16(12)).toBe(3)
    expect([v.getUint32(14), v.getUint32(18)]).toEqual([1000, 2128])
    expect([v.getUint16(22), v.getUint16(24)]).toEqual([8, 3])
    expect([v.getUint32(26), v.getUint32(30)]).toEqual([0, 0])
    expect(v.getUint32(34)).toBe(508)
    expect(v.getUint32(38)).toBe(500)
    expect(v.getInt16(42)).toBe(13)
  })
})

describe('layerInfoLength and layerSectionTail', () => {
  it.each([
    [10, 20, 32, 4],
    [10, 21, 34, 5],
  ])('records %d + channels %d -> length %d with a %d-byte tail', (rec, chan, len, tail) => {
    expect(layerInfoLength(rec, chan)).toBe(len)
    expect(layerSectionTail(rec, chan).length).toBe(tail)
  })
})
