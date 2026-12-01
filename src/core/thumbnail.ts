// A small preview of the flattened picture, for the file list. Pure: planes in,
// RGBA out, averaging every source pixel that falls in each preview pixel.

export interface Thumbnail {
  width: number
  height: number
  /** Interleaved RGBA, fully opaque, ready for ImageData. */
  rgba: Uint8ClampedArray
}

/** Preview size that fits in max × max, keeping the shape, never enlarging. */
export function thumbnailSize(
  width: number,
  height: number,
  max: number,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** Which preview column or row each source column or row falls in. */
export function binMap(source: number, target: number): Uint32Array {
  const map = new Uint32Array(source)
  for (let i = 0; i < source; i++) map[i] = Math.floor((i * target) / source)
  return map
}

/** Shrink an RGB picture held as three planes to fit in max × max. */
export function thumbnail(
  planes: readonly [Uint8Array, Uint8Array, Uint8Array],
  width: number,
  height: number,
  max: number,
): Thumbnail {
  const size = thumbnailSize(width, height, max)
  const cols = binMap(width, size.width)
  const rows = binMap(height, size.height)
  const bins = size.width * size.height
  const sums = new Float64Array(bins * 3)
  const counts = new Uint32Array(bins)
  for (let y = 0; y < height; y++) {
    const rowBase = (rows[y] ?? 0) * size.width
    for (let x = 0; x < width; x++) {
      const bin = rowBase + (cols[x] ?? 0)
      const i = y * width + x
      for (let c = 0; c < 3; c++) {
        const k = bin * 3 + c
        sums[k] = (sums[k] ?? 0) + (planes[c]?.[i] ?? 0)
      }
      counts[bin] = (counts[bin] ?? 0) + 1
    }
  }
  const rgba = new Uint8ClampedArray(bins * 4)
  for (let b = 0; b < bins; b++) {
    const n = Math.max(1, counts[b] ?? 0)
    rgba[b * 4] = Math.round((sums[b * 3] ?? 0) / n)
    rgba[b * 4 + 1] = Math.round((sums[b * 3 + 1] ?? 0) / n)
    rgba[b * 4 + 2] = Math.round((sums[b * 3 + 2] ?? 0) / n)
    rgba[b * 4 + 3] = 255
  }
  return { ...size, rgba }
}
