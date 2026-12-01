// Builds synthetic .art files for tests, so no real artwork is ever committed.
// Mirrors the layout described in src/art/layout.ts.

export interface FixtureLayer {
  name: string
  left: number
  top: number
  width: number
  height: number
  /** RGBA for the pixel at (x, y) within the layer. */
  pixel: (x: number, y: number) => readonly [number, number, number, number]
  visible?: boolean
  opacity?: number
  /** 1 marks a text layer. */
  type?: number
  blending?: number
  maskId?: number
  /** ArtStudio's text settings (textText, textFont, ...) for a text layer. */
  textSettings?: Record<string, unknown>
}

export interface FixtureArt {
  width: number
  height: number
  layers: FixtureLayer[]
  nMasks?: number
  /** Extra pixel blocks inserted before the layers' blocks (e.g. fake masks). */
  extraBlocks?: Uint8Array[]
}

const xmlEscape = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function plistValue(v: unknown): string {
  if (typeof v === 'boolean') return v ? '<true/>' : '<false/>'
  if (typeof v === 'number') {
    return Number.isInteger(v) ? `<integer>${v}</integer>` : `<real>${v}</real>`
  }
  if (typeof v === 'string') return `<string>${xmlEscape(v)}</string>`
  const entries = Object.entries(v as Record<string, unknown>)
  return `<dict>${entries.map(([k, x]) => `<key>${xmlEscape(k)}</key>${plistValue(x)}`).join('')}</dict>`
}

function layerMeta(l: FixtureLayer): Record<string, unknown> {
  return {
    name: l.name,
    blending: l.blending ?? 0,
    contentX0: l.left,
    contentY0: l.top,
    contentX1: l.left + l.width - 1,
    contentY1: l.top + l.height - 1,
    maskId: l.maskId ?? -1,
    opacity: l.opacity ?? 1.0,
    type: l.type ?? 0,
    visible: l.visible ?? true,
    ...l.textSettings,
  }
}

export function settingsXml(art: FixtureArt): string {
  const layers = Object.fromEntries(art.layers.map((l, i) => [`layer${i + 1}`, layerMeta(l)]))
  const meta = {
    activeLayer: 1,
    height: art.height,
    layers,
    nLayers: art.layers.length,
    nMasks: art.nMasks ?? 0,
    width: art.width,
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
${plistValue(meta)}
</plist>
`
}

export function layerPixels(l: FixtureLayer): Uint8Array {
  const out = new Uint8Array(l.width * l.height * 4)
  for (let y = 0; y < l.height; y++) {
    for (let x = 0; x < l.width; x++) out.set(l.pixel(x, y), (y * l.width + x) * 4)
  }
  return out
}

function chunk(type: number, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + body.length)
  const v = new DataView(out.buffer)
  v.setUint32(0, type, true)
  v.setUint32(4, body.length, true)
  out.set(body, 8)
  return out
}

export function buildArt(art: FixtureArt): Uint8Array {
  const parts = [
    new Uint8Array([0, 0, 0, 0x40]),
    chunk(1, new TextEncoder().encode(settingsXml(art))),
    ...(art.extraBlocks ?? []).map((b) => chunk(3, b)),
    ...art.layers.map((l) => chunk(3, layerPixels(l))),
  ]
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

/**
 * The sample picture with things the converter can't reproduce yet: a layer
 * mask (and its pixel block) and a non-Normal blend on the bottom layer.
 */
export function warnedArt(): FixtureArt {
  const art = sampleArt()
  const [bottom, ...rest] = art.layers
  const layers = bottom ? [{ ...bottom, blending: 3 }, ...rest] : rest
  return { ...art, layers, nMasks: 1, extraBlocks: [new Uint8Array(7)] }
}

/** A small four-layer picture used across the integration and system tests. */
export function sampleArt(): FixtureArt {
  return {
    width: 64,
    height: 48,
    layers: [
      {
        name: 'Background',
        left: 0,
        top: 0,
        width: 64,
        height: 48,
        pixel: () => [30, 90, 40, 255],
      },
      {
        name: 'Gradient',
        left: 8,
        top: 4,
        width: 40,
        height: 30,
        opacity: 0.75,
        pixel: (x, y) => [x * 6, y * 8, 200, (x * 7 + y) % 256],
      },
      {
        name: '‘Yes, we will \nfind it!’',
        left: 50,
        top: 30,
        width: 10,
        height: 6,
        type: 1,
        textSettings: {
          textText: '‘Yes, we will \nfind it!’',
          textFont: 'Optima-BoldItalic',
          textSize: 0.012,
          textColorR: 160,
          textColorG: 40,
          textColorB: 200,
          textAlignment: 1,
          textTransformAngle: 0,
        },
        pixel: (x) => (x % 2 ? [160, 40, 200, 255] : [0, 0, 0, 0]),
      },
      {
        name: 'Hidden sketch',
        left: 0,
        top: 0,
        width: 5,
        height: 5,
        visible: false,
        pixel: () => [255, 0, 0, 255],
      },
    ],
  }
}
