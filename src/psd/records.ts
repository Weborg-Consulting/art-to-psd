// Byte layouts of the PSD structures this converter writes. Pure: each takes
// plain values and returns bytes. Reference: Adobe Photoshop File Formats
// Specification, "Layer and Mask Information Section".

import { clampByte, rint } from '../core/math'
import { ByteWriter } from '../core/writer'
import { CHANNEL_IDS } from './channels'

const MAX_PASCAL = 255
const FLAG_HIDDEN = 0x02

function pad(n: number, to: number): number {
  return (to - (n % to)) % to
}

/**
 * Legacy layer name: a Pascal string padded to a multiple of 4 bytes. ASCII
 * only, one "?" per other character; the full name goes in the 'luni' block.
 */
export function pascalName(name: string): Uint8Array {
  let ascii = ''
  for (const ch of name) {
    if (ascii.length >= MAX_PASCAL) break
    ascii += (ch.codePointAt(0) ?? 0) < 128 ? ch : '?'
  }
  const size = 1 + ascii.length
  return new ByteWriter(size + pad(size, 4))
    .u8(ascii.length)
    .ascii(ascii)
    .zeros(pad(size, 4))
    .done()
}

/** 'luni' additional-info block: the layer name as UTF-16. */
export function unicodeNameBlock(name: string): Uint8Array {
  const body = 4 + name.length * 2
  const w = new ByteWriter(12 + body + pad(body, 4)).ascii('8BIM').ascii('luni')
  w.u32(body + pad(body, 4)).u32(name.length)
  for (let i = 0; i < name.length; i++) w.u16(name.charCodeAt(i))
  return w.zeros(pad(body, 4)).done()
}

export interface LayerRecordInput {
  name: string
  visible: boolean
  opacity: number
  top: number
  left: number
  width: number
  height: number
  /** Encoded byte length of each channel, in CHANNEL_IDS order. */
  channelLengths: readonly number[]
  /** Further additional-info blocks, e.g. a text layer's 'TySh'. */
  blocks?: readonly Uint8Array[]
}

export function opacityByte(opacity: number): number {
  return clampByte(rint(opacity * 255))
}

/** One layer record. Blend mode is always Normal ('norm'). */
export function layerRecord(r: LayerRecordInput): Uint8Array {
  const name = pascalName(r.name)
  const luni = unicodeNameBlock(r.name)
  const blocks = r.blocks ?? []
  const extra = 8 + name.length + luni.length + blocks.reduce((n, b) => n + b.length, 0)
  const w = new ByteWriter(16 + 2 + 6 * CHANNEL_IDS.length + 16 + extra)
  w.i32(r.top)
    .i32(r.left)
    .i32(r.top + r.height)
    .i32(r.left + r.width)
  w.u16(CHANNEL_IDS.length)
  CHANNEL_IDS.forEach((id, i) => w.i16(id).u32(r.channelLengths[i] ?? 0))
  w.ascii('8BIM').ascii('norm')
  w.u8(opacityByte(r.opacity))
    .u8(0)
    .u8(r.visible ? 0 : FLAG_HIDDEN)
    .u8(0)
  w.u32(extra).u32(0).u32(0)
  w.raw(name).raw(luni)
  for (const b of blocks) w.raw(b)
  return w.done()
}

/** File header through the start of the layer info, for an 8-bit RGB PSD. */
export function documentHead(
  width: number,
  height: number,
  layerInfoLength: number,
  layerCount: number,
): Uint8Array {
  return new ByteWriter(44)
    .ascii('8BPS')
    .u16(1)
    .zeros(6)
    .u16(3)
    .u32(height)
    .u32(width)
    .u16(8)
    .u16(3)
    .u32(0) // colour mode data
    .u32(0) // image resources
    .u32(4 + layerInfoLength + 4) // layer and mask section
    .u32(layerInfoLength)
    .i16(layerCount)
    .done()
}

/** Length of the layer info block, padded to even as the format requires. */
export function layerInfoLength(recordBytes: number, channelBytes: number): number {
  const n = 2 + recordBytes + channelBytes
  return n + (n % 2)
}

/** Padding after the channel data, then an empty global layer mask block. */
export function layerSectionTail(recordBytes: number, channelBytes: number): Uint8Array {
  const odd = (2 + recordBytes + channelBytes) % 2
  return new ByteWriter(odd + 4).zeros(odd).u32(0).done()
}
