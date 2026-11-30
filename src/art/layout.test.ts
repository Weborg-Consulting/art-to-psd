import { describe, expect, it } from 'vitest'
import { ArtError, UnsupportedError } from './errors'
import {
  canvasSize,
  contentRect,
  layerKeys,
  layerWarnings,
  maskWarning,
  parseChunkHeader,
  parseFileHeader,
  planLayers,
  unmatchedWarning,
} from './layout'
import type { PlistDict } from './plist'

const le32 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24]

describe('parseFileHeader', () => {
  it('returns the settings length after the magic bytes', () => {
    const bytes = new Uint8Array([0, 0, 0, 0x40, ...le32(1), ...le32(28705)])
    expect(parseFileHeader(bytes)).toBe(28705)
  })

  it.each([
    ['wrong magic', [0x89, 0x50, 0x4e, 0x47, ...le32(1), ...le32(10)]],
    ['too short', [0, 0, 0, 0x40]],
  ])('rejects a file with %s', (_why, bytes) => {
    expect(() => parseFileHeader(new Uint8Array(bytes))).toThrow(/unrecognised header/)
  })

  it('rejects a file whose first block is not the settings block', () => {
    const bytes = new Uint8Array([0, 0, 0, 0x40, ...le32(3), ...le32(10)])
    expect(() => parseFileHeader(bytes)).toThrow(/no settings block/)
  })
})

describe('parseChunkHeader', () => {
  it('reads little-endian type and length, honouring the view offset', () => {
    const buf = new Uint8Array([9, 9, ...le32(3), ...le32(18_113_536)])
    expect(parseChunkHeader(buf.subarray(2))).toEqual({ type: 3, length: 18_113_536 })
  })
})

describe('canvasSize', () => {
  it('returns integer width and height', () => {
    expect(canvasSize({ width: 2128, height: 3214 })).toEqual({ width: 2128, height: 3214 })
  })

  it.each([
    {},
    { width: 10 },
    { width: 1.5, height: 2 },
    { width: 0, height: 10 },
    { width: '10', height: 10 },
  ])('rejects %o', (meta) => {
    expect(() => canvasSize(meta as PlistDict)).toThrow(ArtError)
  })

  it('refuses canvases larger than PSD allows', () => {
    expect(() => canvasSize({ width: 30_001, height: 10 })).toThrow(UnsupportedError)
    expect(canvasSize({ width: 30_000, height: 30_000 })).toEqual({ width: 30_000, height: 30_000 })
  })
})

describe('layerKeys', () => {
  it('orders layers numerically, not alphabetically, and ignores other keys', () => {
    expect(layerKeys({ layer10: {}, layer2: {}, layer1: {}, layerX: {}, other: {} })).toEqual([
      'layer1',
      'layer2',
      'layer10',
    ])
  })
})

describe('contentRect', () => {
  it('treats contentX1 and contentY1 as inclusive', () => {
    expect(contentRect({ contentX0: 84, contentX1: 2108, contentY0: 0, contentY1: 2127 })).toEqual({
      left: 84,
      top: 0,
      width: 2025,
      height: 2128,
    })
  })

  it.each([
    [{ contentX0: 5, contentX1: 4, contentY0: 0, contentY1: 9 }],
    [{ contentX0: 0, contentX1: 9, contentY0: 3, contentY1: 1 }],
    [{}],
  ])('gives an empty layer an empty rectangle at the origin: %o', (m) => {
    expect(contentRect(m)).toEqual({ left: 0, top: 0, width: 0, height: 0 })
  })
})

describe('warnings', () => {
  it('says nothing for a plain layer', () => {
    expect(layerWarnings('Ink', { blending: 0, maskId: -1 }, false)).toEqual([])
  })

  it('names the layer and mode for a non-Normal blend', () => {
    expect(layerWarnings('Shade', { blending: 3 }, false)).toEqual([
      'Layer "Shade" uses blend mode #3, which was written as Normal. Colours may look different.',
    ])
  })

  it('reports a layer mask once per layer when the file does not count masks', () => {
    expect(layerWarnings('Ink', { maskId: 7 }, false)).toEqual([
      'Layer "Ink" has a mask, which is not carried over yet.',
    ])
    expect(layerWarnings('Ink', { maskId: 7 }, true)).toEqual([])
  })

  it.each([
    [0, []],
    [1, ['The file has 1 layer mask. Masks are not carried over yet, so masked areas will show.']],
    [2, ['The file has 2 layer masks. Masks are not carried over yet, so masked areas will show.']],
  ])('describes %d file-level masks', (n, want) => {
    expect(maskWarning(n)).toEqual(want)
  })

  it.each([
    [0, 0, []],
    [1, 1, []],
    [1, 0, ["1 block of image data didn't match any layer and was left out."]],
    [3, 1, ["3 blocks of image data didn't match any layer and were left out."]],
  ])('reports %d unmatched blocks with %d masks', (unmatched, masks, want) => {
    expect(unmatchedWarning(unmatched, masks)).toEqual(want)
  })
})

describe('planLayers', () => {
  const layer = (name: string, w: number, h: number, extra: PlistDict = {}): PlistDict => ({
    name,
    contentX0: 0,
    contentY0: 0,
    contentX1: w - 1,
    contentY1: h - 1,
    ...extra,
  })

  it('pairs layers with blocks in order and keeps their properties', () => {
    const meta: PlistDict = {
      layers: {
        layer2: layer('Top', 1, 1, { visible: false, opacity: 0.5, type: 1 }),
        layer1: layer('Bottom', 2, 2),
      },
    }
    const plan = planLayers(meta, [
      { offset: 100, length: 16 },
      { offset: 200, length: 4 },
    ])
    expect(plan.warnings).toEqual([])
    expect(plan.layers.map((l) => [l.name, l.offset, l.visible, l.opacity, l.isText])).toEqual([
      ['Bottom', 100, true, 1, false],
      ['Top', 200, false, 0.5, true],
    ])
  })

  it('skips blocks that fit no layer and warns about them', () => {
    const meta: PlistDict = { layers: { layer1: layer('A', 2, 2) } }
    const plan = planLayers(meta, [
      { offset: 10, length: 5 },
      { offset: 20, length: 16 },
      { offset: 40, length: 7 },
    ])
    expect(plan.layers[0]?.offset).toBe(20)
    expect(plan.warnings).toEqual([
      "2 blocks of image data didn't match any layer and were left out.",
    ])
  })

  it('treats unmatched blocks as the masks the file declares', () => {
    const meta: PlistDict = { nMasks: 1, layers: { layer1: layer('A', 1, 1) } }
    const plan = planLayers(meta, [
      { offset: 10, length: 9 },
      { offset: 20, length: 4 },
    ])
    expect(plan.warnings).toEqual(maskWarning(1))
  })

  it('fails when a layer has no block of the right size', () => {
    const meta: PlistDict = { layers: { layer1: layer('Lost', 3, 3) } }
    expect(() => planLayers(meta, [{ offset: 0, length: 4 }])).toThrow(
      'Couldn\'t find the pixels for layer "Lost".',
    )
  })

  it('accepts an empty layer whose block is empty', () => {
    const meta: PlistDict = { layers: { layer1: { name: 'Empty', contentX0: 0, contentX1: -1 } } }
    const plan = planLayers(meta, [{ offset: 50, length: 0 }])
    expect(plan.layers[0]).toMatchObject({ name: 'Empty', width: 0, height: 0, offset: 50 })
  })

  it('handles a file with no layers', () => {
    expect(planLayers({}, [])).toEqual({ layers: [], warnings: [] })
  })
})
