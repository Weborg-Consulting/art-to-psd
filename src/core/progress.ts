// Progress through a conversion, weighted by how much work each step is.
// Layers cost roughly their pixel count; the flattened preview at the end
// costs a share of the canvas. Weighting by size keeps the bar honest when one
// full-page layer sits among a few small text layers.

/** Share of the canvas the final flattened-image step is counted as. */
export const MERGE_SHARE = 0.25

export interface ProgressPlan {
  /** Fraction complete after each layer, in order. */
  afterLayer: number[]
}

/**
 * Plan progress for layers of the given pixel counts on a canvas of the given
 * size. Every layer counts for at least one pixel, so empty layers still move
 * the bar; the last value is below 1, leaving room for the flattened image.
 */
export function planProgress(layerPixels: readonly number[], canvasPixels: number): ProgressPlan {
  const weights = layerPixels.map((p) => Math.max(1, p))
  const total = weights.reduce((s, w) => s + w, 0) + Math.max(1, canvasPixels * MERGE_SHARE)
  const afterLayer: number[] = []
  let done = 0
  for (const w of weights) {
    done += w
    afterLayer.push(done / total)
  }
  return { afterLayer }
}
