// An independent, deliberately plain reference for what the merged image should
// be, written without the converter's modules so the two can disagree.

import { layerPixels, type FixtureArt } from './art-builder'

function roundHalfEven(v: number): number {
  const r = Math.round(v)
  return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

/** Expected flattened RGB (interleaved) for a fixture, over white. */
export function expectedComposite(art: FixtureArt): Uint8Array {
  const rgb = new Uint8Array(art.width * art.height * 3).fill(255)
  for (const l of art.layers) {
    if (l.visible === false) continue
    const px = layerPixels(l)
    for (let y = 0; y < l.height; y++) {
      for (let x = 0; x < l.width; x++) {
        const s = (y * l.width + x) * 4
        const a = ((px[s + 3] ?? 0) / 255) * (l.opacity ?? 1)
        const d = ((l.top + y) * art.width + l.left + x) * 3
        for (let c = 0; c < 3; c++) {
          const v = (px[s + c] ?? 0) * a + (rgb[d + c] ?? 0) * (1 - a)
          rgb[d + c] = Math.min(255, Math.max(0, roundHalfEven(v)))
        }
      }
    }
  }
  return rgb
}
