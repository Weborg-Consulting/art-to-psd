import { describe, expect, it } from 'vitest'
import { convert, type Progress } from '../../src/convert'
import { ArtError, RejectedFileError, UnsupportedError } from '../../src/art/errors'
import { NOT_ART, blendWarning } from '../../src/art/messages'
import {
  buildArt,
  layerPixels,
  sampleArt,
  warnedArt,
  type FixtureArt,
} from '../fixtures/art-builder'
import { expectedComposite } from '../fixtures/expected'
import { decodePsd } from '../support/read-psd'

async function convertFixture(art: FixtureArt, compression: 'rle' | 'raw' = 'rle') {
  const progress: Progress[] = []
  const result = await convert(new Blob([buildArt(art) as BlobPart]), {
    compression,
    onProgress: (f) => progress.push(f),
  })
  const decoded = decodePsd(new Uint8Array(await result.psd.arrayBuffer()))
  return { ...result, decoded, progress }
}

describe('convert', () => {
  it.each(['rle', 'raw'] as const)(
    'reproduces every layer exactly with %s compression',
    async (compression) => {
      const art = sampleArt()
      const { decoded } = await convertFixture(art, compression)
      expect([decoded.width, decoded.height]).toEqual([64, 48])
      expect(decoded.layers).toHaveLength(art.layers.length)
      decoded.layers.forEach((got, i) => {
        const want = art.layers[i]
        if (!want) throw new Error('missing fixture layer')
        expect(got).toMatchObject({
          name: want.name,
          left: want.left,
          top: want.top,
          width: want.width,
          height: want.height,
          hidden: want.visible === false,
        })
        expect(got.opacity).toBeCloseTo(want.opacity ?? 1, 2)
        expect(got.rgba).toEqual(layerPixels(want))
      })
    },
  )

  it('writes a flattened image that matches an independent composite', async () => {
    const art = sampleArt()
    const { decoded } = await convertFixture(art)
    expect(decoded.merged).toEqual(expectedComposite(art))
  })

  it('reports layer counts, hidden and text layers, and no warnings', async () => {
    const { info } = await convertFixture(sampleArt())
    expect(info).toEqual({
      width: 64,
      height: 48,
      layers: 4,
      hidden: 1,
      text: 1,
      warnings: [],
      blendModes: [0],
      masks: 0,
    })
  })

  it('makes text layers editable in Photoshop, keeping their pixels', async () => {
    const art = sampleArt()
    const { decoded } = await convertFixture(art)
    const [background, gradient, text, hidden] = decoded.layers
    expect([background, gradient, hidden].map((l) => l?.text)).toEqual([
      undefined,
      undefined,
      undefined,
    ])
    expect(text?.text).toMatchObject({
      text: '‘Yes, we will \nfind it!’',
      font: 'Optima-BoldItalic',
      size: 6,
      justification: 'center',
    })
    expect(text?.text?.leading).toBeCloseTo(1.217 * 6, 3)
    const color = text?.text?.color
    expect([color?.r, color?.g, color?.b].map((c) => Math.round(c ?? -1))).toEqual([160, 40, 200])
    // Centred over the layer's pixels (x 50..59), first baseline below its top.
    expect(text?.text?.transform).toEqual([1, 0, 0, 1, 55, expect.closeTo(30 + 0.687 * 6, 3)])
    const fixture = art.layers[2]
    expect(text?.rgba).toEqual(fixture && layerPixels(fixture))
  })

  it('keeps a text shadow as a switched-off drop shadow', async () => {
    const art = sampleArt()
    const layers = art.layers.map((l) =>
      l.textSettings
        ? {
            ...l,
            textSettings: {
              ...l.textSettings,
              textShadow: true,
              textShadowOffsetX: 0,
              textShadowOffsetY: 1,
              textShadowColorR: 255,
              textShadowColorG: 255,
              textShadowColorB: 255,
              textShadowOpacity: 1,
            },
          }
        : l,
    )
    const { decoded } = await convertFixture({ ...art, layers })
    expect(decoded.layers.filter((l) => l.effects)).toHaveLength(1)
    expect(decoded.layers[2]?.effects?.dropShadow?.[0]).toMatchObject({
      enabled: false,
      color: { r: 255, g: 255, b: 255 },
      opacity: 1,
      angle: 90,
      distance: { value: 1, units: 'Pixels' },
      size: { value: 0, units: 'Pixels' },
    })
  })

  it('returns a preview of the flattened picture', async () => {
    const art = sampleArt()
    const { preview, decoded } = await convertFixture(art)
    // 64×48 is already small, so the preview is the flattened image itself.
    expect([preview.width, preview.height]).toEqual([64, 48])
    const rgb = preview.rgba.filter((_, i) => i % 4 !== 3)
    expect(Uint8Array.from(rgb)).toEqual(decoded.merged)
    expect(preview.rgba.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true)
  })

  it('shrinks the preview of a large picture to fit 160 pixels', async () => {
    const art: FixtureArt = {
      width: 800,
      height: 400,
      layers: [
        { name: 'Red', left: 0, top: 0, width: 800, height: 400, pixel: () => [200, 0, 0, 255] },
      ],
    }
    const { preview } = await convertFixture(art)
    expect([preview.width, preview.height]).toEqual([160, 80])
    expect([...preview.rgba.subarray(0, 4)]).toEqual([200, 0, 0, 255])
  })

  it('reports progress after each layer, weighted by size, ending at 1', async () => {
    const { progress } = await convertFixture(sampleArt())
    expect(progress.map((p) => p.layersDone)).toEqual([1, 2, 3, 4, 4])
    expect(progress.every((p) => p.layers === 4)).toBe(true)
    const fractions = progress.map((p) => p.fraction)
    expect(fractions.at(-1)).toBe(1)
    fractions.slice(1).forEach((f, i) => {
      expect(f).toBeGreaterThan(fractions[i] ?? 0)
    })
    // The full-canvas background is most of the work, so it moves the bar most.
    expect(fractions[0]).toBeGreaterThan(0.5)
  })

  it('compresses mostly-empty layers far below their raw size', async () => {
    const art = sampleArt()
    const rle = (await convertFixture(art, 'rle')).psd.size
    const raw = (await convertFixture(art, 'raw')).psd.size
    expect(rle).toBeLessThan(raw * 0.6)
  })

  it('still converts a file with a mask and a non-Normal blend, with warnings', async () => {
    const art = warnedArt()
    const { info, decoded } = await convertFixture(art)
    expect(info.warnings).toEqual([
      'The file has 1 layer mask. Masks are not carried over yet, so masked areas will show.',
      blendWarning('Background'),
    ])
    expect(info.blendModes).toEqual([3, 0])
    expect(decoded.layers[0]?.rgba).toEqual(art.layers[0] && layerPixels(art.layers[0]))
  })

  it('converts a layer with an empty content rectangle', async () => {
    const art: FixtureArt = {
      width: 4,
      height: 4,
      layers: [{ name: 'Empty', left: 0, top: 0, width: 0, height: 0, pixel: () => [0, 0, 0, 0] }],
    }
    const { decoded } = await convertFixture(art)
    expect(decoded.layers[0]).toMatchObject({ name: 'Empty', width: 0, height: 0 })
    expect(decoded.merged).toEqual(new Uint8Array(4 * 4 * 3).fill(255))
  })
})

describe('convert rejects files it cannot read', () => {
  const blob = (bytes: Uint8Array): Blob => new Blob([bytes as BlobPart])

  it('a file that is not .art', async () => {
    await expect(convert(blob(new TextEncoder().encode('not an art file')))).rejects.toThrow(
      NOT_ART,
    )
  })

  it.each([
    ['a Windows program', [0x4d, 0x5a, 0x90, 0x00, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff]],
    ['a shell script', [...new TextEncoder().encode('#!/bin/sh\nrm -rf ~\n')]],
    ['a tiny program', [0x4d, 0x5a]],
  ])('%s renamed to .art', async (_name, bytes) => {
    await expect(convert(blob(new Uint8Array(bytes)))).rejects.toThrow(RejectedFileError)
  })

  it('a file too small to have a header', async () => {
    await expect(convert(blob(new Uint8Array(3)))).rejects.toThrow(NOT_ART)
  })

  it('a file cut off part-way through a layer', async () => {
    const full = buildArt(sampleArt())
    await expect(convert(blob(full.subarray(0, full.length - 100)))).rejects.toThrow(ArtError)
  })

  it('a canvas too large for PSD', async () => {
    const art: FixtureArt = { width: 40_000, height: 10, layers: [] }
    await expect(convert(blob(buildArt(art)))).rejects.toThrow(UnsupportedError)
  })
})
