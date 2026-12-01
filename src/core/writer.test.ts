import { describe, expect, it } from 'vitest'
import { ByteWriter, concatBytes } from './writer'

describe('ByteWriter', () => {
  it('writes big-endian integers of each width', () => {
    const bytes = new ByteWriter(13).u8(1).u16(0x0203).i16(-2).u32(0x04050607).i32(-1).done()
    expect([...bytes]).toEqual([1, 2, 3, 0xff, 0xfe, 4, 5, 6, 7, 0xff, 0xff, 0xff, 0xff])
  })

  it('writes ASCII, raw bytes and zero padding', () => {
    const bytes = new ByteWriter(7)
      .ascii('8B')
      .raw(new Uint8Array([9, 9]))
      .zeros(3)
      .done()
    expect([...bytes]).toEqual([0x38, 0x42, 9, 9, 0, 0, 0])
  })

  it('reports how far it has written', () => {
    const w = new ByteWriter(8).u32(1)
    expect(w.position).toBe(4)
  })

  it('refuses to finish when the buffer was sized wrong', () => {
    expect(() => new ByteWriter(4).u16(1).done()).toThrow(/sized 4 but wrote 2/)
  })

  it('writes big-endian floats', () => {
    const bytes = new ByteWriter(12).f32(1).f64(-2).done()
    expect([...bytes]).toEqual([0x3f, 0x80, 0, 0, 0xc0, 0, 0, 0, 0, 0, 0, 0])
  })
})

describe('concatBytes', () => {
  it('joins arrays in order', () => {
    const joined = concatBytes([new Uint8Array([1]), new Uint8Array([]), new Uint8Array([2, 3])])
    expect([...joined]).toEqual([1, 2, 3])
  })
})
