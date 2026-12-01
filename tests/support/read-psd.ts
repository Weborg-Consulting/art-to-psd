// Decode a PSD with ag-psd, an independent implementation, so tests never check
// the converter's output with the converter's own code.

import { initializeCanvas, readPsd, type Layer, type Psd } from 'ag-psd'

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
  /** Layer effects, as ag-psd reads them. */
  effects?: Layer['effects']
  /** Present on text layers: what Photoshop would show when the text is edited. */
  text?: DecodedText
}

export interface DecodedText {
  text: string
  font: string | undefined
  size: number | undefined
  leading: number | undefined
  color: { r: number; g: number; b: number } | undefined
  justification: string | undefined
  transform: number[] | undefined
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

function decodedText(t: NonNullable<Layer['text']>): DecodedText {
  const fill = t.style?.fillColor
  return {
    text: t.text,
    font: t.style?.font?.name,
    size: t.style?.fontSize,
    leading: t.style?.leading,
    color: fill && 'r' in fill ? { r: fill.r, g: fill.g, b: fill.b } : undefined,
    justification: t.paragraphStyle?.justification,
    transform: t.transform,
  }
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
        ...(l.text ? { text: decodedText(l.text) } : {}),
        ...(l.effects ? { effects: l.effects } : {}),
      }
    }),
    merged: rgbOnly(psd.imageData?.data ?? new Uint8ClampedArray()),
  }
}
