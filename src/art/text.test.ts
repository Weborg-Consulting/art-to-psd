import { describe, expect, it } from 'vitest'
import {
  FONT_METRICS,
  PIXELS_PER_SIZE_UNIT,
  inkLines,
  justification,
  placement,
  textLayerSpec,
  textShadow,
  turnedWidth,
  withoutShadow,
  type PlacementInput,
} from './text'

const optima = FONT_METRICS['Optima-BoldItalic']
const rect = { left: 100, top: 200, width: 300, height: 80 }

function input(over: Partial<PlacementInput> = {}): PlacementInput {
  return {
    rect,
    size: 50,
    lines: { count: 1, first: 0, last: 0 },
    justification: 'left',
    angle: 0,
    metrics: optima,
    ...over,
  }
}

describe('justification', () => {
  it.each([
    [0, 'left'],
    [1, 'center'],
    [2, 'right'],
    [4, 'left'],
    [undefined, 'left'],
  ] as const)('maps iOS alignment %s to %s', (code, want) => {
    expect(justification(code)).toBe(want)
  })
})

describe('inkLines', () => {
  it('finds the first and last lines that draw something', () => {
    expect(inkLines('\n  \nHi\nthere\n\n')).toEqual({ count: 6, first: 2, last: 3 })
  })

  it('treats all-blank text as one line at the top', () => {
    expect(inkLines(' \n ')).toEqual({ count: 2, first: 0, last: 0 })
  })
})

describe('placement of straight text', () => {
  const cap = 0.687 * 50

  it.each([
    ['left', 100],
    ['center', 250],
    ['right', 400],
  ] as const)('anchors %s text at x=%d, on the first baseline', (j, x) => {
    const { transform } = placement(input({ justification: j }))
    expect(transform.slice(0, 4)).toEqual([1, 0, 0, 1])
    expect(transform[4]).toBe(x)
    expect(transform[5]).toBeCloseTo(200 + cap)
  })

  it('moves the anchor up by the blank lines above the drawn ones', () => {
    const lead = 1.217 * 50
    const { transform } = placement(input({ lines: { count: 3, first: 1, last: 2 } }))
    expect(transform[5]).toBeCloseTo(200 + cap - lead)
  })

  it('sizes the bounds around the anchor', () => {
    const { bounds } = placement(
      input({ justification: 'center', lines: { count: 2, first: 0, last: 1 } }),
    )
    expect(bounds.left).toBe(-150)
    expect(bounds.right).toBe(150)
    expect(bounds.top).toBeCloseTo(-cap)
    expect(bounds.bottom).toBeCloseTo(1.217 * 50)
  })

  it('falls back to typical proportions for an unknown font', () => {
    const { transform } = placement(input({ metrics: undefined }))
    expect(transform[5]).toBeCloseTo(200 + 0.7 * 50)
  })
})

describe('placement of rotated text', () => {
  // Build the box a block of known width makes when turned, then check the
  // anchor comes back to where the block was put.
  function turnedBox(anchor: [number, number], width: number, p: PlacementInput) {
    const cap = (p.metrics?.cap ?? 0.7) * p.size
    const share = p.justification === 'center' ? 0.5 : p.justification === 'right' ? 1 : 0
    const rad = (p.angle * Math.PI) / 180
    const [c, s] = [Math.cos(rad), Math.sin(rad)]
    const corners = [
      [-share * width, -cap],
      [(1 - share) * width, -cap],
      [-share * width, 0],
      [(1 - share) * width, 0],
    ].map(([x = 0, y = 0]) => [anchor[0] + c * x + s * y, anchor[1] - s * x + c * y])
    const xs = corners.map((q) => q[0] ?? 0)
    const ys = corners.map((q) => q[1] ?? 0)
    const left = Math.min(...xs)
    const top = Math.min(...ys)
    return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
  }

  it.each([
    [30, 'left'],
    [-22, 'center'],
    [47, 'right'],
    [180, 'left'],
  ] as const)('recovers the anchor of a block turned %d° (%s)', (angle, j) => {
    const p = input({ angle, justification: j })
    const box = turnedBox([500, 600], 240, p)
    const { transform } = placement({ ...p, rect: box })
    const rad = (angle * Math.PI) / 180
    expect(transform[0]).toBeCloseTo(Math.cos(rad))
    expect(transform[1]).toBeCloseTo(-Math.sin(rad))
    expect(transform[2]).toBeCloseTo(Math.sin(rad))
    expect(transform[3]).toBeCloseTo(Math.cos(rad))
    expect(transform[4]).toBeCloseTo(500)
    expect(transform[5]).toBeCloseTo(600)
  })
})

describe('turnedWidth', () => {
  it('never goes below zero', () => {
    const rad = Math.PI / 4
    expect(
      turnedWidth({ left: 0, top: 0, width: 1, height: 1 }, 100, Math.cos(rad), Math.sin(rad)),
    ).toBe(0)
  })

  it('uses only the box height when the block is turned a quarter', () => {
    const w = turnedWidth({ left: 0, top: 0, width: 40, height: 300 }, 40, 0, 1)
    expect(w).toBe(300)
  })
})

describe('textLayerSpec', () => {
  const settings = {
    type: 1,
    textText: 'Hello\nthere',
    textFont: 'Optima-BoldItalic',
    textSize: 0.1,
    textColorR: 300,
    textColorG: -4,
    textColorB: 51.4,
    textAlignment: 2,
    textTransformAngle: 0,
  }

  it('builds the Photoshop text from ArtStudio settings', () => {
    const spec = textLayerSpec(settings, rect)
    expect(spec).toMatchObject({
      text: 'Hello\nthere',
      font: 'Optima-BoldItalic',
      size: 0.1 * PIXELS_PER_SIZE_UNIT,
      color: { r: 255, g: 0, b: 51 },
      justification: 'right',
    })
    expect(spec?.leading).toBeCloseTo(1.217 * 50)
  })

  it('leaves leading to Photoshop for a font it has no measurements for', () => {
    expect(textLayerSpec({ ...settings, textFont: 'Papyrus' }, rect)?.leading).toBeUndefined()
  })

  it.each([
    ['a picture layer', { type: 0 }],
    ['empty text', { textText: '' }],
    ['no font', { textFont: 3 }],
    ['no size', { textSize: 0 }],
  ])('has none for %s', (_name, over) => {
    expect(textLayerSpec({ ...settings, ...over }, rect)).toBeUndefined()
  })

  it('has none when the layer has no pixels to place it by', () => {
    expect(textLayerSpec(settings, { ...rect, width: 0 })).toBeUndefined()
  })
})

describe('textShadow', () => {
  const on = {
    textShadow: true,
    textShadowOffsetX: 8,
    textShadowOffsetY: 5,
    textShadowColorR: 108,
    textShadowColorG: 108,
    textShadowColorB: 108,
    textShadowOpacity: 0.8,
  }

  it('has none when the shadow is off', () => {
    expect(textShadow({ ...on, textShadow: false })).toBeUndefined()
  })

  it('turns a down-right offset into a light from the upper left', () => {
    const s = textShadow(on)
    expect(s?.color).toEqual({ r: 108, g: 108, b: 108 })
    expect(s?.opacity).toBe(0.8)
    expect(s?.distance).toBeCloseTo(Math.hypot(8, 5))
    expect(s?.angle).toBeCloseTo((Math.atan2(5, -8) * 180) / Math.PI)
  })

  it.each([
    [0, 1, 90],
    [-4, 0, 0],
    [0, -3, -90],
    [4, 0, 180],
  ])('offset (%d, %d) is a light at %d°', (x, y, angle) => {
    expect(textShadow({ ...on, textShadowOffsetX: x, textShadowOffsetY: y })?.angle).toBeCloseTo(
      angle,
    )
  })

  it('keeps opacity between 0 and 1', () => {
    expect(textShadow({ ...on, textShadowOpacity: 3 })?.opacity).toBe(1)
  })
})

describe('withoutShadow', () => {
  const box = { left: 10, top: 20, width: 100, height: 50 }

  it('trims the shadow side of the box', () => {
    const m = { textShadow: true, textShadowOffsetX: 8, textShadowOffsetY: 5 }
    expect(withoutShadow(box, m)).toEqual({ left: 10, top: 20, width: 92, height: 45 })
  })

  it('trims the left and top for a shadow cast up-left', () => {
    const m = { textShadow: true, textShadowOffsetX: -4, textShadowOffsetY: -3 }
    expect(withoutShadow(box, m)).toEqual({ left: 14, top: 23, width: 96, height: 47 })
  })

  it('leaves the box alone without a shadow, or when the offset is bigger than the box', () => {
    expect(withoutShadow(box, { textShadow: false, textShadowOffsetX: 8 })).toEqual(box)
    expect(withoutShadow(box, { textShadow: true, textShadowOffsetX: 200 })).toEqual(box)
  })
})
