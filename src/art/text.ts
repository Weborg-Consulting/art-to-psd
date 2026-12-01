// Pure decisions that turn an ArtStudio text layer's settings into a Photoshop
// text layer: size, line spacing, alignment, rotation and where the first
// line's baseline sits. Measured against 382 text layers in real drawings.

import type { DropShadow } from '../psd/effects'
import type { Justification, TextLayerSpec } from '../psd/text-layer'
import type { PlistDict } from './plist'

/** ArtStudio stores size as a fraction; this many pixels per 1.0 (median of 253 layers: 500.5). */
export const PIXELS_PER_SIZE_UNIT = 500

interface FontMetrics {
  /** Capital height as a fraction of the font size. */
  cap: number
  /** Natural line height (ascent + descent + line gap) as a fraction of the size. */
  lineHeight: number
}

/** Fonts seen in ArtStudio drawings, measured with Core Text on macOS. */
export const FONT_METRICS: Readonly<Record<string, FontMetrics>> = {
  'AvenirNextCondensed-Heavy': { cap: 0.708, lineHeight: 1.366 },
  Copperplate: { cap: 0.55, lineHeight: 1.03 },
  'Futura-MediumItalic': { cap: 0.762, lineHeight: 1.331 },
  'HelveticaNeue-CondensedBlack': { cap: 0.721, lineHeight: 1.227 },
  'MarkerFelt-Thin': { cap: 0.832, lineHeight: 1.086 },
  'MarkerFelt-Wide': { cap: 0.841, lineHeight: 1.145 },
  'Optima-BoldItalic': { cap: 0.687, lineHeight: 1.217 },
  'Rockwell-Italic': { cap: 0.736, lineHeight: 1.2 },
  'Verdana-BoldItalic': { cap: 0.727, lineHeight: 1.215 },
}

const DEFAULT_CAP = 0.7
const DEFAULT_LINE_HEIGHT = 1.2
/** Below this, a rotation can't be told apart from the pixels' rounding. */
const STRAIGHT = 1e-6

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** iOS text alignment codes (0 left, 1 centre, 2 right) as Photoshop's. */
export function justification(code: unknown): Justification {
  if (code === 1) return 'center'
  if (code === 2) return 'right'
  return 'left'
}

/** Share of the line's width that sits left of the anchor. */
function anchorShare(j: Justification): number {
  if (j === 'center') return 0.5
  if (j === 'right') return 1
  return 0
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function colorByte(v: unknown): number {
  return Math.min(255, Math.max(0, Math.round(num(v, 0))))
}

export interface Placement {
  transform: TextLayerSpec['transform']
  bounds: TextLayerSpec['bounds']
}

export interface InkLines {
  count: number
  first: number
  last: number
}

/** Which lines draw anything: blank lines at either end move the text but show nothing. */
export function inkLines(text: string): InkLines {
  const lines = text.split(/\r?\n/)
  const drawn = lines.map((l) => l.trim() !== '')
  const first = Math.max(0, drawn.indexOf(true))
  const last = Math.max(first, drawn.lastIndexOf(true))
  return { count: lines.length, first, last }
}

export interface PlacementInput {
  rect: Rect
  size: number
  /** Number of lines, and the first and last that draw anything. */
  lines: InkLines
  justification: Justification
  /** Counter-clockwise, in degrees, as ArtStudio stores it. */
  angle: number
  metrics: FontMetrics | undefined
}

/**
 * Where the first line's baseline anchor goes so the text covers the layer's
 * pixels. The rectangle is the drawn pixels' box; for rotated text that box is
 * around the turned block, so the block's own width is worked back from it.
 */
export function placement(p: PlacementInput): Placement {
  const cap = (p.metrics?.cap ?? DEFAULT_CAP) * p.size
  const lead = (p.metrics?.lineHeight ?? DEFAULT_LINE_HEIGHT) * p.size
  const share = anchorShare(p.justification)
  // The drawn part of the block, relative to the first line's baseline.
  const inkTop = p.lines.first * lead - cap
  const inkBottom = p.lines.last * lead
  const rad = (p.angle * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const straight = Math.abs(sin) < STRAIGHT && cos > 0
  const width = straight ? p.rect.width : turnedWidth(p.rect, inkBottom - inkTop, cos, sin)
  const bounds = {
    left: -share * width,
    top: -cap,
    right: (1 - share) * width,
    bottom: (p.lines.count - 1) * lead,
  }
  if (straight) {
    const x = p.rect.left + share * width
    return { transform: [1, 0, 0, 1, x, p.rect.top - inkTop], bounds }
  }
  // The drawn block's centre, relative to the anchor, before turning.
  const lx = (bounds.left + bounds.right) / 2
  const ly = (inkTop + inkBottom) / 2
  const cx = p.rect.left + p.rect.width / 2
  const cy = p.rect.top + p.rect.height / 2
  const x = cx - (cos * lx + sin * ly)
  const y = cy - (-sin * lx + cos * ly)
  return { transform: [cos, -sin, sin, cos, x, y], bounds }
}

/** Unturned width of a block whose turned box is `rect`, from both box sides. */
export function turnedWidth(rect: Rect, blockHeight: number, cos: number, sin: number): number {
  const c = Math.abs(cos)
  const s = Math.abs(sin)
  const estimates: number[] = []
  if (c > 0.2) estimates.push((rect.width - blockHeight * s) / c)
  if (s > 0.2) estimates.push((rect.height - blockHeight * c) / s)
  const mean = estimates.reduce((a, b) => a + b, 0) / estimates.length
  return Math.max(0, mean)
}

/**
 * ArtStudio's text shadow as a Photoshop drop shadow. ArtStudio stores an
 * offset in canvas pixels, down and right positive (checked against the drawn
 * pixels); Photoshop stores the light's angle and a distance, the shadow
 * falling away from the light.
 */
export function textShadow(m: PlistDict): DropShadow | undefined {
  if (m.textShadow !== true) return undefined
  const dx = num(m.textShadowOffsetX, 0)
  const dy = num(m.textShadowOffsetY, 0)
  return {
    color: {
      r: colorByte(m.textShadowColorR),
      g: colorByte(m.textShadowColorG),
      b: colorByte(m.textShadowColorB),
    },
    opacity: Math.min(1, Math.max(0, num(m.textShadowOpacity, 1))),
    angle: (Math.atan2(dy, -dx) * 180) / Math.PI,
    distance: Math.hypot(dx, dy),
  }
}

/** The text's own box: the drawn box less the part only the shadow covers. */
export function withoutShadow(rect: Rect, m: PlistDict): Rect {
  if (m.textShadow !== true) return rect
  const dx = num(m.textShadowOffsetX, 0)
  const dy = num(m.textShadowOffsetY, 0)
  const width = rect.width - Math.abs(dx)
  const height = rect.height - Math.abs(dy)
  if (width <= 0 || height <= 0) return rect
  return {
    left: rect.left + Math.max(0, -dx),
    top: rect.top + Math.max(0, -dy),
    width,
    height,
  }
}

/** The Photoshop text for an ArtStudio text layer, or undefined if it has none. */
export function textLayerSpec(m: PlistDict, rect: Rect): TextLayerSpec | undefined {
  const text = m.textText
  const font = m.textFont
  if (m.type !== 1 || typeof text !== 'string' || text === '' || typeof font !== 'string') {
    return undefined
  }
  const size = num(m.textSize, 0) * PIXELS_PER_SIZE_UNIT
  if (size <= 0 || rect.width <= 0 || rect.height <= 0) return undefined
  const metrics = FONT_METRICS[font]
  const j = justification(m.textAlignment)
  const { transform, bounds } = placement({
    rect: withoutShadow(rect, m),
    size,
    lines: inkLines(text),
    justification: j,
    angle: num(m.textTransformAngle, 0),
    metrics,
  })
  return {
    text,
    font,
    size,
    color: { r: colorByte(m.textColorR), g: colorByte(m.textColorG), b: colorByte(m.textColorB) },
    justification: j,
    leading: metrics ? metrics.lineHeight * size : undefined,
    transform,
    bounds,
    shadow: textShadow(m),
  }
}
