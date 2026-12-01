import { describe, expect, it } from 'vitest'
import {
  editorText,
  engineData,
  paragraphLengths,
  paragraphSheet,
  styleSheet,
  textDescriptor,
  typeToolBlock,
  type TextLayerSpec,
} from './text-layer'

const ascii = (b: Uint8Array, from: number, n: number): string =>
  String.fromCharCode(...b.subarray(from, from + n))
const view = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength)

const spec: TextLayerSpec = {
  text: 'Hello\nthere',
  font: 'Optima-BoldItalic',
  size: 50,
  color: { r: 255, g: 0, b: 51 },
  justification: 'center',
  leading: 60.85,
  transform: [1, 0, 0, 1, 120, 340],
  bounds: { left: -100, top: -34, right: 100, bottom: 61 },
  shadow: undefined,
}

describe('editorText and paragraphLengths', () => {
  it('ends every line, including the last, with a carriage return', () => {
    expect(editorText('a\nbc\r\nd')).toBe('a\rbc\rd\r')
  })

  it('measures each paragraph with its carriage return', () => {
    expect(paragraphLengths('a\rbc\r\r')).toEqual([2, 3, 1])
  })
})

describe('styleSheet', () => {
  it('carries the font, size, colour and fixed leading', () => {
    expect(styleSheet(spec)).toMatchObject({
      Font: 1,
      FontSize: 50,
      AutoLeading: false,
      Leading: 60.85,
      FillColor: { Type: 1, Values: [1, 1, 0, 0.2] },
    })
  })

  it('leaves leading to Photoshop when the font is unknown', () => {
    const sheet = styleSheet({ ...spec, leading: undefined })
    expect(sheet.AutoLeading).toBe(true)
    expect(sheet).not.toHaveProperty('Leading')
  })
})

describe('paragraphSheet', () => {
  it.each([
    ['left', 0],
    ['right', 1],
    ['center', 2],
  ] as const)('maps %s to Photoshop justification %d', (j, code) => {
    expect(paragraphSheet(j).Justification).toBe(code)
  })
})

describe('engineData', () => {
  it('has one paragraph run per line and one style run over all the text', () => {
    const dict = engineData(spec).EngineDict as Record<string, Record<string, unknown>>
    expect(dict.Editor).toEqual({ Text: 'Hello\rthere\r' })
    expect(dict.ParagraphRun?.RunLengthArray).toEqual([6, 6])
    expect(dict.StyleRun?.RunLengthArray).toEqual([12])
  })

  it("lists the font after Photoshop's invisible font", () => {
    const res = engineData(spec).DocumentResources as { FontSet: { Name: string }[] }
    expect(res.FontSet.map((f) => f.Name)).toEqual(['AdobeInvisFont', 'Optima-BoldItalic'])
  })
})

describe('textDescriptor', () => {
  it('stores the words with carriage returns and the EngineData', () => {
    const d = textDescriptor(spec)
    expect(d.classId).toBe('TxLr')
    expect(d.items[0]).toEqual(['Txt ', { type: 'TEXT', value: 'Hello\rthere' }])
    expect(d.items.map(([k]) => k)).toEqual([
      'Txt ',
      'textGridding',
      'Ornt',
      'AntA',
      'TextIndex',
      'EngineData',
    ])
  })
})

describe('typeToolBlock', () => {
  const b = typeToolBlock(spec)
  const v = view(b)

  it('is a TySh block whose length covers the rest, padded to four bytes', () => {
    expect(ascii(b, 0, 8)).toBe('8BIMTySh')
    expect(12 + v.getUint32(8)).toBe(b.length)
    expect(b.length % 4).toBe(0)
  })

  it('starts with version 1, the transform and text version 50', () => {
    expect(v.getUint16(12)).toBe(1)
    const transform = [0, 1, 2, 3, 4, 5].map((i) => v.getFloat64(14 + i * 8))
    expect(transform).toEqual([1, 0, 0, 1, 120, 340])
    expect(v.getUint16(62)).toBe(50)
    expect(v.getUint32(64)).toBe(16)
  })
})
