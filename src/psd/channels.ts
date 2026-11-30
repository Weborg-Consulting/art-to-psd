import { ByteWriter } from '../core/writer'
import { maxPackedRow, packRow } from './packbits'

export type Compression = 'rle' | 'raw'

/** PSD channel IDs in the order layer records list them: alpha, red, green, blue. */
export const CHANNEL_IDS = [-1, 0, 1, 2] as const
/** Byte offset of each of those channels within an RGBA pixel. */
const RGBA_OFFSET = [3, 0, 1, 2] as const

/** Split interleaved RGBA into four planes, in CHANNEL_IDS order. */
export function splitPlanes(rgba: Uint8Array, pixels: number): Uint8Array[] {
  return RGBA_OFFSET.map((c) => {
    const plane = new Uint8Array(pixels)
    for (let i = 0, j = c; i < pixels; i++, j += 4) plane[i] = rgba[j] ?? 0
    return plane
  })
}

export interface PackedPlane {
  rowLengths: Uint16Array
  data: Uint8Array
}

/** PackBits each row of a width x height plane. */
export function packPlane(plane: Uint8Array, width: number, height: number): PackedPlane {
  const rowLengths = new Uint16Array(height)
  const data = new Uint8Array(height * maxPackedRow(width))
  let pos = 0
  for (let y = 0; y < height; y++) {
    const next = packRow(plane, y * width, width, data, pos)
    rowLengths[y] = next - pos
    pos = next
  }
  return { rowLengths, data: data.subarray(0, pos) }
}

/** One layer channel as stored in a PSD: u16 compression, then the data. */
export function encodeChannel(
  plane: Uint8Array,
  width: number,
  height: number,
  compression: Compression,
): Uint8Array {
  if (compression === 'raw') {
    return new ByteWriter(2 + plane.length).u16(0).raw(plane).done()
  }
  const packed = packPlane(plane, width, height)
  const w = new ByteWriter(2 + 2 * height + packed.data.length).u16(1)
  for (const n of packed.rowLengths) w.u16(n)
  return w.raw(packed.data).done()
}

/**
 * The merged (flattened) image section: one compression field for all three
 * planes, then (for RLE) every row length of every plane, then the data.
 */
export function encodeMerged(
  planes: readonly Uint8Array[],
  width: number,
  height: number,
  compression: Compression,
): Uint8Array[] {
  if (compression === 'raw') return [new Uint8Array([0, 0]), ...planes]
  const packed = planes.map((p) => packPlane(p, width, height))
  const counts = new ByteWriter(2 + 2 * height * planes.length).u16(1)
  for (const p of packed) for (const n of p.rowLengths) counts.u16(n)
  return [counts.done(), ...packed.map((p) => p.data)]
}
