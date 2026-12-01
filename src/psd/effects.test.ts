import { describe, expect, it } from 'vitest'
import { descriptorBytes } from './descriptor'
import { dropShadowDescriptor, effectsBlock, type DropShadow } from './effects'

const ascii = (b: Uint8Array, from: number, n: number): string =>
  String.fromCharCode(...b.subarray(from, from + n))
const view = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength)

const shadow: DropShadow = {
  color: { r: 1, g: 76, b: 118 },
  opacity: 0.5,
  angle: 106.4,
  distance: 17.7,
}

describe('dropShadowDescriptor', () => {
  const d = dropShadowDescriptor(shadow)
  const item = (key: string) => d.items.find(([k]) => k === key)?.[1]

  it('is switched off, so the shadow already in the pixels is not drawn twice', () => {
    expect(item('enab')).toEqual({ type: 'bool', value: false })
    expect(item('present')).toEqual({ type: 'bool', value: true })
  })

  it('carries the colour, opacity, angle and distance, with hard edges', () => {
    expect(item('Clr ')).toMatchObject({
      descriptor: {
        classId: 'RGBC',
        items: [
          ['Rd  ', { value: 1 }],
          ['Grn ', { value: 76 }],
          ['Bl  ', { value: 118 }],
        ],
      },
    })
    expect(item('Opct')).toEqual({ type: 'UntF', unit: '#Prc', value: 50 })
    expect(item('lagl')).toEqual({ type: 'UntF', unit: '#Ang', value: 106.4 })
    expect(item('Dstn')).toEqual({ type: 'UntF', unit: '#Pxl', value: 17.7 })
    expect(item('blur')).toEqual({ type: 'UntF', unit: '#Pxl', value: 0 })
    expect(item('Md  ')).toEqual({ type: 'enum', enumType: 'BlnM', value: 'Nrml' })
  })
})

describe('effectsBlock', () => {
  const b = effectsBlock(shadow)
  const v = view(b)

  it('is an lfx2 block whose length covers the rest, padded to four bytes', () => {
    expect(ascii(b, 0, 8)).toBe('8BIMlfx2')
    expect(12 + v.getUint32(8)).toBe(b.length)
    expect(b.length % 4).toBe(0)
  })

  it('holds version 0, then a versioned descriptor', () => {
    expect(v.getUint32(12)).toBe(0)
    expect(v.getUint32(16)).toBe(16)
    expect(ascii(b, 30, 4)).toBe('null')
  })

  it('contains the drop shadow descriptor', () => {
    const inner = descriptorBytes(dropShadowDescriptor(shadow))
    const at = Buffer.from(b).indexOf(Buffer.from(inner))
    expect(at).toBeGreaterThan(0)
  })
})
