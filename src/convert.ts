// Orchestrates one .art -> .psd conversion. Reads one layer at a time and
// builds the output Blob from parts, so peak memory is about one layer plus
// the compressed output plus an 8-bit RGB canvas.

import { planProgress } from './core/progress'
import { thumbnail, type Thumbnail } from './core/thumbnail'
import { yieldToBrowser } from './core/yield'
import type { ArtLayer } from './art/layout'
import { readArt, readLayerPixels } from './art/reader'
import { encodeChannel, encodeMerged, splitPlanes, type Compression } from './psd/channels'
import { drawLayer, whiteCanvas } from './psd/composite'
import { effectsBlock } from './psd/effects'
import { typeToolBlock } from './psd/text-layer'
import { documentHead, layerInfoLength, layerRecord, layerSectionTail } from './psd/records'

export interface ConvertOptions {
  compression?: Compression
  /** Called after each layer and at the end, weighted by layer size. */
  onProgress?: (progress: Progress) => void
}

export interface Progress {
  /** 0..1, weighted by how much work each layer is. */
  fraction: number
  /** Layers finished so far. */
  layersDone: number
  layers: number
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
  /** A small preview of the flattened picture, for the file list. */
  preview: Thumbnail
}

/** Longest side of the preview, in pixels: sharp at 80 CSS pixels on a 2× screen. */
export const PREVIEW_SIZE = 160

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
  const blocks = layer.text ? [typeToolBlock(layer.text)] : []
  if (layer.text?.shadow) blocks.push(effectsBlock(layer.text.shadow))
  const record = layerRecord({ ...layer, channelLengths: channels.map((c) => c.length), blocks })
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
  const layers = doc.layers.length
  const plan = planProgress(
    doc.layers.map((l) => l.width * l.height),
    width * height,
  )
  for (const [i, layer] of doc.layers.entries()) {
    encoded.push(await encodeLayer(blob, layer, canvas, width, compression))
    options.onProgress?.({ fraction: plan.afterLayer[i] ?? 0, layersDone: i + 1, layers })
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
  options.onProgress?.({ fraction: 1, layersDone: layers, layers })
  const psd = new Blob(parts as BlobPart[], { type: 'image/vnd.adobe.photoshop' })
  const preview = thumbnail(canvas, width, height, PREVIEW_SIZE)
  return { psd, info: { width, height, ...summarize(doc) }, preview }
}
