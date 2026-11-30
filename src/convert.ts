// Orchestrates one .art -> .psd conversion. Reads one layer at a time and
// builds the output Blob from parts, so peak memory is about one layer plus
// the compressed output plus an 8-bit RGB canvas.

import { yieldToBrowser } from './core/yield'
import type { ArtLayer } from './art/layout'
import { readArt, readLayerPixels } from './art/reader'
import { encodeChannel, encodeMerged, splitPlanes, type Compression } from './psd/channels'
import { drawLayer, whiteCanvas } from './psd/composite'
import { documentHead, layerInfoLength, layerRecord, layerSectionTail } from './psd/records'

export interface ConvertOptions {
  compression?: Compression
  /** Called with 0..1 after each layer. */
  onProgress?: (fraction: number) => void
}

export interface ConversionInfo {
  width: number
  height: number
  layers: number
  hidden: number
  text: number
  warnings: string[]
  blendModes: number[]
  masks: number
}

export interface Conversion {
  psd: Blob
  info: ConversionInfo
}

interface EncodedLayer {
  record: Uint8Array
  channels: Uint8Array[]
}

async function encodeLayer(
  blob: Blob,
  layer: ArtLayer,
  canvas: [Uint8Array, Uint8Array, Uint8Array],
  canvasWidth: number,
  compression: Compression,
): Promise<EncodedLayer> {
  const { width, height } = layer
  const planes = splitPlanes(await readLayerPixels(blob, layer), width * height)
  if (layer.visible && width > 0) drawLayer(canvas, planes, { ...layer, canvasWidth })
  const channels = planes.map((p) => encodeChannel(p, width, height, compression))
  const record = layerRecord({ ...layer, channelLengths: channels.map((c) => c.length) })
  return { record, channels }
}

export function summarize(
  doc: Awaited<ReturnType<typeof readArt>>,
): Omit<ConversionInfo, 'width' | 'height'> {
  return {
    layers: doc.layers.length,
    hidden: doc.layers.filter((l) => !l.visible).length,
    text: doc.layers.filter((l) => l.isText).length,
    warnings: doc.warnings,
    blendModes: [...new Set(doc.layers.map((l) => l.blending))],
    masks: doc.nMasks,
  }
}

/** Convert an .art Blob (or File) to a layered PSD Blob. */
export async function convert(blob: Blob, options: ConvertOptions = {}): Promise<Conversion> {
  const compression = options.compression ?? 'rle'
  const doc = await readArt(blob)
  const { width, height } = doc
  const canvas = whiteCanvas(width * height)
  const encoded: EncodedLayer[] = []
  for (const [i, layer] of doc.layers.entries()) {
    encoded.push(await encodeLayer(blob, layer, canvas, width, compression))
    options.onProgress?.((i + 1) / (doc.layers.length + 1))
    await yieldToBrowser()
  }

  const records = encoded.map((e) => e.record)
  const channels = encoded.flatMap((e) => e.channels)
  const recordBytes = records.reduce((s, r) => s + r.length, 0)
  const channelBytes = channels.reduce((s, c) => s + c.length, 0)
  const parts = [
    documentHead(width, height, layerInfoLength(recordBytes, channelBytes), doc.layers.length),
    ...records,
    ...channels,
    layerSectionTail(recordBytes, channelBytes),
    ...encodeMerged(canvas, width, height, compression),
  ]
  options.onProgress?.(1)
  const psd = new Blob(parts as BlobPart[], { type: 'image/vnd.adobe.photoshop' })
  return { psd, info: { width, height, ...summarize(doc) } }
}
