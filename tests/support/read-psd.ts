// Decode a PSD with ag-psd, an independent implementation, so tests never check
// the converter's output with the converter's own code.

import { initializeCanvas, readPsd, type Psd } from 'ag-psd'

// Under Node there is no canvas; pixel data is all these tests need.
initializeCanvas(
  () => {
    throw new Error('Tests read pixel data only; no canvas is available.')
  },
  (width, height) =>
    ({ width, height, data: new Uint8ClampedArray(width * height * 4) }) as unknown as ImageData,
)

export interface DecodedLayer {
  name: string
  left: number
  top: number
  width: number
  height: number
  hidden: boolean
  opacity: number
  rgba: Uint8Array
}

export interface DecodedPsd {
  width: number
  height: number
  layers: DecodedLayer[]
  /** Flattened image, interleaved RGB. */
  merged: Uint8Array
}

function rgbOnly(
  rgba: ArrayLike<number> & { subarray(a: number, b: number): ArrayLike<number> },
): Uint8Array {
  const out = new Uint8Array((rgba.length / 4) * 3)
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) out.set(rgba.subarray(i, i + 3), j)
  return out
}

export function decodePsd(bytes: Uint8Array): DecodedPsd {
  const psd: Psd = readPsd(bytes, { useImageData: true })
  return {
    width: psd.width,
    height: psd.height,
    layers: (psd.children ?? []).map((l) => {
      const left = l.left ?? 0
      const top = l.top ?? 0
      return {
        name: l.name ?? '',
        left,
        top,
        width: (l.right ?? 0) - left,
        height: (l.bottom ?? 0) - top,
        hidden: l.hidden ?? false,
        opacity: l.opacity ?? 1,
        rgba: new Uint8Array(l.imageData?.data ?? []),
      }
    }),
    merged: rgbOnly(psd.imageData?.data ?? new Uint8ClampedArray()),
  }
}
