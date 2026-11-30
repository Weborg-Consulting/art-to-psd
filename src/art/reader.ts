// The I/O edge for .art input: reads only the bytes it needs from a Blob, so a
// 150 MB file never sits in memory whole. Every decision is in ./layout.

import { ArtError, RejectedFileError } from './errors'
import { SIGNATURE_BYTES, looksExecutable } from './filetype'
import {
  CHUNK_HEADER_BYTES,
  CHUNK_PIXELS,
  HEADER_BYTES,
  canvasSize,
  parseChunkHeader,
  parseFileHeader,
  planLayers,
  type ArtLayer,
  type PixelChunk,
} from './layout'
import { parsePlist, type PlistDict } from './plist'

export interface ArtDocument {
  width: number
  height: number
  layers: ArtLayer[]
  warnings: string[]
  nMasks: number
}

async function readBytes(blob: Blob, start: number, length: number): Promise<Uint8Array> {
  if (start + length > blob.size) throw new ArtError('File is truncated.')
  return new Uint8Array(await blob.slice(start, start + length).arrayBuffer())
}

async function readSettings(blob: Blob): Promise<{ meta: PlistDict; end: number }> {
  const head = await readBytes(blob, 0, Math.min(blob.size, HEADER_BYTES))
  if (looksExecutable(head.subarray(0, SIGNATURE_BYTES))) {
    throw new RejectedFileError('This is a program, not a drawing. It was not opened.')
  }
  if (blob.size < HEADER_BYTES) throw new ArtError('Not an .art file (too small).')
  const length = parseFileHeader(head)
  const xml = new TextDecoder('utf-8').decode(await readBytes(blob, HEADER_BYTES, length))
  const meta = parsePlist(xml)
  if (typeof meta !== 'object' || Array.isArray(meta)) {
    throw new ArtError('The settings block is not a dictionary.')
  }
  return { meta, end: HEADER_BYTES + length }
}

async function findPixelChunks(blob: Blob, from: number): Promise<PixelChunk[]> {
  const chunks: PixelChunk[] = []
  for (let o = from; o < blob.size;) {
    const { type, length } = parseChunkHeader(await readBytes(blob, o, CHUNK_HEADER_BYTES))
    const offset = o + CHUNK_HEADER_BYTES
    if (offset + length > blob.size) throw new ArtError('File is truncated.')
    if (type === CHUNK_PIXELS) chunks.push({ offset, length })
    o = offset + length
  }
  return chunks
}

/** Read an .art file's structure; pixels stay in the Blob until asked for. */
export async function readArt(blob: Blob): Promise<ArtDocument> {
  const { meta, end } = await readSettings(blob)
  const { width, height } = canvasSize(meta)
  const { layers, warnings } = planLayers(meta, await findPixelChunks(blob, end))
  const nMasks = typeof meta.nMasks === 'number' ? meta.nMasks : 0
  return { width, height, layers, warnings, nMasks }
}

/** One layer's RGBA pixels. */
export function readLayerPixels(blob: Blob, layer: ArtLayer): Promise<Uint8Array> {
  return readBytes(blob, layer.offset, layer.width * layer.height * 4)
}
