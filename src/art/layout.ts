// Pure decisions about an .art file's structure. No I/O: callers pass in bytes
// and parsed values, so every rule here is unit-tested directly.
//
// .art layout (integers little-endian):
//   bytes 00 00 00 40                      magic
//   u32 type=1, u32 length, XML plist      canvas size and layer list
//   u32 type=3, u32 length, RGBA pixels    one block per layer, bottom layer
//                                          first, straight alpha, rows top-down,
//                                          cropped to the layer's content rectangle

import { ArtError, UnsupportedError } from './errors'
import type { PlistDict, PlistValue } from './plist'

export const MAGIC = [0x00, 0x00, 0x00, 0x40] as const
export const CHUNK_SETTINGS = 1
export const CHUNK_PIXELS = 3
export const HEADER_BYTES = 12
export const CHUNK_HEADER_BYTES = 8
export const MAX_SIDE = 30_000

export interface ChunkHeader {
  type: number
  length: number
}

export interface PixelChunk {
  offset: number
  length: number
}

export interface ArtLayer {
  name: string
  visible: boolean
  opacity: number
  isText: boolean
  blending: number
  left: number
  top: number
  width: number
  height: number
  /** Byte offset of this layer's pixels in the file. */
  offset: number
}

export interface LayerPlan {
  layers: ArtLayer[]
  warnings: string[]
}

/** Check the 12-byte file header; return the settings block's length. */
export function parseFileHeader(bytes: Uint8Array): number {
  if (bytes.length < HEADER_BYTES || MAGIC.some((b, i) => bytes[i] !== b)) {
    throw new ArtError('Not an .art file (unrecognised header).')
  }
  const { type, length } = parseChunkHeader(bytes.subarray(4, 12))
  if (type !== CHUNK_SETTINGS) throw new ArtError('Not an .art file (no settings block).')
  return length
}

export function parseChunkHeader(bytes: Uint8Array): ChunkHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return { type: view.getUint32(0, true), length: view.getUint32(4, true) }
}

function asDict(v: PlistValue | undefined): PlistDict {
  return typeof v === 'object' && !Array.isArray(v) ? v : {}
}

function asNumber(v: PlistValue | undefined, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/** Canvas size from the settings block, rejecting sizes a PSD can't hold. */
export function canvasSize(meta: PlistDict): { width: number; height: number } {
  const width = meta.width
  const height = meta.height
  if (!Number.isInteger(width) || !Number.isInteger(height)) {
    throw new ArtError('Canvas size missing from file.')
  }
  const w = width as number
  const h = height as number
  if (w <= 0 || h <= 0) throw new ArtError('Canvas size missing from file.')
  if (w > MAX_SIDE || h > MAX_SIDE) {
    throw new UnsupportedError(`Canvas is larger than ${MAX_SIDE} px, which PSD can't hold.`)
  }
  return { width: w, height: h }
}

/** Layer keys ("layer1", "layer2", ...) in stacking order, bottom first. */
export function layerKeys(layers: PlistDict): string[] {
  return Object.keys(layers)
    .filter((k) => /^layer\d+$/.test(k))
    .sort((a, b) => parseInt(a.slice(5), 10) - parseInt(b.slice(5), 10))
}

/** Size of a layer's content rectangle; contentX1/Y1 are inclusive. */
export function contentRect(m: PlistDict): {
  left: number
  top: number
  width: number
  height: number
} {
  const x0 = asNumber(m.contentX0, 0)
  const y0 = asNumber(m.contentY0, 0)
  const width = asNumber(m.contentX1, -1) - x0 + 1
  const height = asNumber(m.contentY1, -1) - y0 + 1
  if (width > 0 && height > 0) return { left: x0, top: y0, width, height }
  return { left: 0, top: 0, width: 0, height: 0 }
}

export function layerWarnings(name: string, m: PlistDict, fileHasMasks: boolean): string[] {
  const out: string[] = []
  const maskId = asNumber(m.maskId, -1)
  if (maskId !== -1 && !fileHasMasks) {
    out.push(`Layer "${name}" has a mask, which is not carried over yet.`)
  }
  const blending = asNumber(m.blending, 0)
  if (blending !== 0) {
    out.push(
      `Layer "${name}" uses blend mode #${blending}, which was written as Normal. Colours may look different.`,
    )
  }
  return out
}

export function maskWarning(nMasks: number): string[] {
  if (nMasks <= 0) return []
  const s = nMasks > 1 ? 's' : ''
  return [
    `The file has ${nMasks} layer mask${s}. Masks are not carried over yet, so masked areas will show.`,
  ]
}

export function unmatchedWarning(unmatched: number, nMasks: number): string[] {
  // Up to nMasks unmatched blocks are presumably the masks already warned about.
  if (unmatched <= nMasks) return []
  const plural = unmatched > 1
  return [
    `${unmatched} block${plural ? 's' : ''} of image data didn't match any layer and ${plural ? 'were' : 'was'} left out.`,
  ]
}

function toLayer(m: PlistDict, chunk: PixelChunk): ArtLayer {
  const rect = contentRect(m)
  return {
    name: typeof m.name === 'string' ? m.name : '',
    visible: m.visible !== false,
    opacity: asNumber(m.opacity, 1),
    isText: m.type === 1,
    blending: asNumber(m.blending, 0),
    ...rect,
    offset: chunk.offset,
  }
}

/**
 * Pair each layer with its pixel block and collect warnings for anything the
 * PSD won't reproduce. Each layer takes the next block of exactly the size its
 * rectangle needs; blocks that fit no layer (masks, probably) are skipped.
 */
export function planLayers(meta: PlistDict, chunks: readonly PixelChunk[]): LayerPlan {
  const layerDicts = asDict(meta.layers)
  const nMasks = asNumber(meta.nMasks, 0)
  const warnings = maskWarning(nMasks)
  const layers: ArtLayer[] = []
  let next = 0
  let unmatched = 0
  for (const key of layerKeys(layerDicts)) {
    const m = asDict(layerDicts[key])
    const rect = contentRect(m)
    const want = rect.width * rect.height * 4
    while (next < chunks.length && chunks[next]?.length !== want) {
      next++
      unmatched++
    }
    const chunk = chunks[next++]
    const layer = chunk ? toLayer(m, chunk) : undefined
    if (!layer) {
      const name = typeof m.name === 'string' ? m.name : key
      throw new ArtError(`Couldn't find the pixels for layer "${name}".`)
    }
    warnings.push(...layerWarnings(layer.name, m, nMasks > 0))
    layers.push(layer)
  }
  unmatched += chunks.length - next
  warnings.push(...unmatchedWarning(unmatched, nMasks))
  return { layers, warnings }
}
