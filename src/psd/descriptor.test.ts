import { describe, expect, it } from 'vitest'
import { descriptorBytes, keyId, unicodeString, versionedDescriptor } from './descriptor'

const ascii = (b: Uint8Array, from: number, n: number): string =>
  String.fromCharCode(...b.subarray(from, from + n))
const view = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength)

describe('unicodeString', () => {
  it('counts the closing null and writes UTF-16 big-endian', () => {
    expect([...unicodeString('A’')]).toEqual([0, 0, 0, 3, 0, 0x41, 0x20, 0x19, 0, 0])
  })

  it('writes an empty string as just the closing null', () => {
    expect([...unicodeString('')]).toEqual([0, 0, 0, 1, 0, 0])
  })
})

describe('keyId', () => {
  it('writes a four-character code as length 0 then the code', () => {
    expect([...keyId('Txt ')]).toEqual([0, 0, 0, 0, 0x54, 0x78, 0x74, 0x20])
  })

  it('writes any other key with its length', () => {
    const b = keyId('EngineData')
    expect(view(b).getUint32(0)).toBe(10)
    expect(ascii(b, 4, 10)).toBe('EngineData')
  })
})

describe('descriptorBytes', () => {
  it('writes an empty name, the class, the item count and each typed item', () => {
    const b = descriptorBytes({
      classId: 'TxLr',
      items: [
        ['TextIndex', { type: 'long', value: -2 }],
        ['Ornt', { type: 'enum', enumType: 'Ornt', value: 'Hrzn' }],
      ],
    })
    const v = view(b)
    expect([...b.subarray(0, 6)]).toEqual([0, 0, 0, 1, 0, 0])
    expect(ascii(b, 10, 4)).toBe('TxLr')
    expect(v.getUint32(14)).toBe(2)
    // TextIndex: length-prefixed key, 'long', value.
    expect(v.getUint32(18)).toBe(9)
    expect(ascii(b, 22, 9)).toBe('TextIndex')
    expect(ascii(b, 31, 4)).toBe('long')
    expect(v.getInt32(35)).toBe(-2)
    // Ornt: 4-char key, 'enum', type ID then value ID.
    expect(ascii(b, 43, 4)).toBe('Ornt')
    expect(ascii(b, 47, 4)).toBe('enum')
    expect(ascii(b, 55, 4)).toBe('Ornt')
    expect(ascii(b, 63, 4)).toBe('Hrzn')
    expect(b.length).toBe(67)
  })

  it.each([
    [{ type: 'doub', value: 0.5 } as const, [0x3f, 0xe0, 0, 0, 0, 0, 0, 0]],
    [{ type: 'bool', value: true } as const, [1]],
    [
      { type: 'UntF', unit: '#Pxl', value: 0 } as const,
      [0x23, 0x50, 0x78, 0x6c, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
    [{ type: 'tdta', value: new Uint8Array([7, 8]) } as const, [0, 0, 0, 2, 7, 8]],
    [{ type: 'TEXT', value: 'a' } as const, [0, 0, 0, 2, 0, 0x61, 0, 0]],
  ])('encodes a $type value', (value, want) => {
    const b = descriptorBytes({ classId: 'null', items: [['Key ', value]] })
    // name (6) + class (8) + count (4) + key (8) + type (4)
    expect(ascii(b, 26, 4)).toBe(value.type)
    expect([...b.subarray(30)]).toEqual(want)
  })

  it('writes a list as a count, then each item with its type', () => {
    const b = descriptorBytes({
      classId: 'null',
      items: [
        [
          'Key ',
          {
            type: 'VlLs',
            items: [
              { type: 'long', value: 5 },
              { type: 'bool', value: false },
            ],
          },
        ],
      ],
    })
    expect(ascii(b, 26, 4)).toBe('VlLs')
    expect([...b.subarray(30)]).toEqual([
      0, 0, 0, 2, 0x6c, 0x6f, 0x6e, 0x67, 0, 0, 0, 5, 0x62, 0x6f, 0x6f, 0x6c, 0,
    ])
  })

  it('nests an object descriptor', () => {
    const inner = { classId: 'Rctn', items: [] }
    const b = descriptorBytes({
      classId: 'warp',
      items: [['bounds', { type: 'Objc', descriptor: inner }]],
    })
    // name (6) + class (8) + count (4) + 'bounds' key (4 + 6)
    expect(ascii(b, 28, 4)).toBe('Objc')
    expect([...b.subarray(32)]).toEqual([...descriptorBytes(inner)])
  })
})

describe('versionedDescriptor', () => {
  it('puts version 16 in front', () => {
    const d = { classId: 'null', items: [] }
    const b = versionedDescriptor(d)
    expect(view(b).getUint32(0)).toBe(16)
    expect([...b.subarray(4)]).toEqual([...descriptorBytes(d)])
  })
})
