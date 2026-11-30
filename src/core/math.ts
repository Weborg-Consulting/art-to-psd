/** Round half to even, the same rule as numpy.rint and Python's round(). */
export function rint(v: number): number {
  const f = Math.floor(v)
  const d = v - f
  if (d > 0.5) return f + 1
  if (d < 0.5) return f
  return f % 2 === 0 ? f : f + 1
}

/** Clamp to the 0..255 range of an 8-bit channel. */
export function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v
}
