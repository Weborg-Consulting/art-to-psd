import { clampByte, rint } from '../core/math'

/** Normal blending with straight alpha, rounded half to even. */
export function blend(src: number, dst: number, alpha: number): number {
  return clampByte(rint(src * alpha + dst * (1 - alpha)))
}

/** Effective alpha of one pixel: its own alpha times the layer opacity. */
export function pixelAlpha(alphaByte: number, opacity: number): number {
  return (alphaByte / 255) * opacity
}

/** A white RGB canvas as three planes. */
export function whiteCanvas(pixels: number): [Uint8Array, Uint8Array, Uint8Array] {
  return [
    new Uint8Array(pixels).fill(255),
    new Uint8Array(pixels).fill(255),
    new Uint8Array(pixels).fill(255),
  ]
}

export interface Placement {
  left: number
  top: number
  width: number
  height: number
  opacity: number
  canvasWidth: number
}

/**
 * Draw one layer's planes (alpha, R, G, B) onto the canvas planes. Mutates the
 * canvas in place: holding a second full-size copy per layer would double
 * memory use on phones. Rounds after each layer, so the result matches any
 * implementation that keeps an 8-bit canvas.
 */
export function drawLayer(
  canvas: readonly [Uint8Array, Uint8Array, Uint8Array],
  planes: readonly Uint8Array[],
  at: Placement,
): void {
  const [A, R, G, B] = planes
  if (!A || !R || !G || !B) throw new Error('drawLayer needs four planes')
  const [cr, cg, cb] = canvas
  for (let y = 0; y < at.height; y++) {
    const row = (at.top + y) * at.canvasWidth + at.left
    for (let x = 0; x < at.width; x++) {
      const i = y * at.width + x
      const alphaByte = A[i] ?? 0
      if (alphaByte === 0) continue // leaves the canvas value exactly as it was
      const a = pixelAlpha(alphaByte, at.opacity)
      const k = row + x
      cr[k] = blend(R[i] ?? 0, cr[k] ?? 0, a)
      cg[k] = blend(G[i] ?? 0, cg[k] ?? 0, a)
      cb[k] = blend(B[i] ?? 0, cb[k] ?? 0, a)
    }
  }
}
