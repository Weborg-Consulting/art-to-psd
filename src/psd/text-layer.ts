// The 'TySh' block that makes a layer a Photoshop text layer: the words, font,
// size, colour, alignment and placement. The layer's pixels stay as they were;
// Photoshop shows them until the text is edited. Pure: values in, bytes out.

import { ByteWriter, concatBytes } from '../core/writer'
import { versionedDescriptor, type Descriptor } from './descriptor'
import type { DropShadow } from './effects'
import { serializeEngineData, type EngineValue } from './engine-data'

export type Justification = 'left' | 'right' | 'center'

export interface TextLayerSpec {
  /** The words, lines separated by "\n". */
  text: string
  /** PostScript font name, e.g. "Optima-BoldItalic". */
  font: string
  /** Font size in pixels (points at 72 pixels per inch). */
  size: number
  color: { r: number; g: number; b: number }
  justification: Justification
  /** Baseline-to-baseline distance in pixels; undefined lets Photoshop choose. */
  leading: number | undefined
  /** [xx, xy, yx, yy, tx, ty]: rotation and the first line's baseline anchor. */
  transform: readonly [number, number, number, number, number, number]
  /** The text's extent around the anchor, before rotation. */
  bounds: { left: number; top: number; right: number; bottom: number }
  /** ArtStudio's text shadow, if it had one. */
  shadow: DropShadow | undefined
}

const JUSTIFICATION: Record<Justification, number> = { left: 0, right: 1, center: 2 }
const ANTI_ALIAS_SMOOTH = 3
const INVISIBLE_FONT = 'AdobeInvisFont'

const KINSOKU = [
  {
    Name: 'PhotoshopKinsokuHard',
    NoStart:
      '、。，．・：；？！ー―’”）〕］｝〉》」』】ヽヾゝゞ々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ゛゜?!)]},.:;℃℉¢％‰',
    NoEnd: '‘“（〔［｛〈《「『【([{￥＄£＠§〒＃',
    Keep: '―‥',
    Hanging: '、。.,',
  },
  {
    Name: 'PhotoshopKinsokuSoft',
    NoStart: '、。，．・：；？！’”）〕］｝〉》」』】ヽヾゝゞ々',
    NoEnd: '‘“（〔［｛〈《「『【',
    Keep: '―‥',
    Hanging: '、。.,',
  },
]

/** Photoshop's text: lines end in "\r", and the text always ends with one. */
export function editorText(text: string): string {
  return `${text.replace(/\r?\n/g, '\r')}\r`
}

/** Length of each paragraph (line) including its closing "\r". */
export function paragraphLengths(editor: string): number[] {
  return editor
    .split('\r')
    .slice(0, -1)
    .map((line) => line.length + 1)
}

function fillColor(c: TextLayerSpec['color']): EngineValue {
  return { Type: 1, Values: [1, c.r / 255, c.g / 255, c.b / 255] }
}

export function styleSheet(spec: TextLayerSpec): Record<string, EngineValue> {
  const leading =
    spec.leading === undefined
      ? { AutoLeading: true }
      : { AutoLeading: false, Leading: spec.leading }
  return {
    Font: 1,
    FontSize: spec.size,
    FauxBold: false,
    FauxItalic: false,
    ...leading,
    HorizontalScale: 1,
    VerticalScale: 1,
    Tracking: 0,
    AutoKerning: true,
    Kerning: 0,
    BaselineShift: 0,
    FontCaps: 0,
    FontBaseline: 0,
    Underline: false,
    Strikethrough: false,
    Ligatures: true,
    DLigatures: false,
    BaselineDirection: 2,
    Tsume: 0,
    StyleRunAlignment: 2,
    Language: 0,
    NoBreak: false,
    FillColor: fillColor(spec.color),
    StrokeColor: { Type: 1, Values: [1, 0, 0, 0] },
    FillFlag: true,
    StrokeFlag: false,
    FillFirst: true,
    YUnderline: 1,
    OutlineWidth: 1,
    CharacterDirection: 0,
    HindiNumbers: false,
    Kashida: 1,
    DiacriticPos: 2,
  }
}

export function paragraphSheet(justification: Justification): Record<string, EngineValue> {
  return {
    Justification: JUSTIFICATION[justification],
    FirstLineIndent: 0,
    StartIndent: 0,
    EndIndent: 0,
    SpaceBefore: 0,
    SpaceAfter: 0,
    AutoHyphenate: true,
    HyphenatedWordSize: 6,
    PreHyphen: 2,
    PostHyphen: 2,
    ConsecutiveHyphens: 8,
    Zone: 36,
    WordSpacing: [0.8, 1, 1.33],
    LetterSpacing: [0, 0, 0],
    GlyphSpacing: [1, 1, 1],
    AutoLeading: 1.2,
    LeadingType: 0,
    Hanging: false,
    Burasagari: false,
    KinsokuOrder: 0,
    EveryLineComposer: false,
  }
}

function resources(spec: TextLayerSpec): Record<string, EngineValue> {
  return {
    KinsokuSet: KINSOKU,
    MojiKumiSet: [1, 2, 3, 4].map((n) => ({ InternalName: `Photoshop6MojiKumiSet${n}` })),
    TheNormalStyleSheet: 0,
    TheNormalParagraphSheet: 0,
    ParagraphSheetSet: [
      { Name: 'Normal RGB', DefaultStyleSheet: 0, Properties: paragraphSheet('left') },
    ],
    StyleSheetSet: [{ Name: 'Normal RGB', StyleSheetData: styleSheet(spec) }],
    FontSet: [INVISIBLE_FONT, spec.font].map((Name) => ({
      Name,
      Script: 0,
      FontType: 0,
      Synthetic: 0,
    })),
    SuperscriptSize: 0.583,
    SuperscriptPosition: 0.333,
    SubscriptSize: 0.583,
    SubscriptPosition: 0.333,
    SmallCapSize: 0.7,
  }
}

function rendered(): EngineValue {
  const photoshop = {
    ShapeType: 0,
    PointBase: [0, 0],
    Base: {
      ShapeType: 0,
      TransformPoint0: [1, 0],
      TransformPoint1: [0, 1],
      TransformPoint2: [0, 0],
    },
  }
  return {
    Version: 1,
    Shapes: {
      WritingDirection: 0,
      Children: [
        {
          ShapeType: 0,
          Procession: 0,
          Lines: { WritingDirection: 0, Children: [] },
          Cookie: { Photoshop: photoshop },
        },
      ],
    },
  }
}

/** The EngineData tree for one point-text layer with a single style. */
export function engineData(spec: TextLayerSpec): Record<string, EngineValue> {
  const text = editorText(spec.text)
  const paragraphs = paragraphLengths(text)
  const blue = { Type: 1, Values: [0, 0, 0, 1] }
  return {
    EngineDict: {
      Editor: { Text: text },
      ParagraphRun: {
        DefaultRunData: {
          ParagraphSheet: { DefaultStyleSheet: 0, Properties: {} },
          Adjustments: { Axis: [1, 0, 1], XY: [0, 0] },
        },
        RunArray: paragraphs.map(() => ({
          ParagraphSheet: { DefaultStyleSheet: 0, Properties: paragraphSheet(spec.justification) },
          Adjustments: { Axis: [1, 0, 1], XY: [0, 0] },
        })),
        RunLengthArray: paragraphs,
        IsJoinable: 1,
      },
      StyleRun: {
        DefaultRunData: { StyleSheet: { StyleSheetData: {} } },
        RunArray: [{ StyleSheet: { StyleSheetData: styleSheet(spec) } }],
        RunLengthArray: [text.length],
        IsJoinable: 2,
      },
      GridInfo: {
        GridIsOn: false,
        ShowGrid: false,
        GridSize: 18,
        GridLeading: 22,
        GridColor: blue,
        GridLeadingFillColor: blue,
        AlignLineHeightToGridFlags: false,
      },
      AntiAlias: ANTI_ALIAS_SMOOTH,
      UseFractionalGlyphWidths: true,
      Rendered: rendered(),
    },
    ResourceDict: resources(spec),
    DocumentResources: resources(spec),
  }
}

function enumValue(enumType: string, value: string): Descriptor['items'][number][1] {
  return { type: 'enum', enumType, value }
}

export function textDescriptor(spec: TextLayerSpec): Descriptor {
  return {
    classId: 'TxLr',
    items: [
      ['Txt ', { type: 'TEXT', value: spec.text.replace(/\r?\n/g, '\r') }],
      ['textGridding', enumValue('textGridding', 'None')],
      ['Ornt', enumValue('Ornt', 'Hrzn')],
      ['AntA', enumValue('Annt', 'AnSm')],
      ['TextIndex', { type: 'long', value: 0 }],
      ['EngineData', { type: 'tdta', value: serializeEngineData(engineData(spec)) }],
    ],
  }
}

const NO_WARP: Descriptor = {
  classId: 'warp',
  items: [
    ['warpStyle', enumValue('warpStyle', 'warpNone')],
    ['warpValue', { type: 'doub', value: 0 }],
    ['warpPerspective', { type: 'doub', value: 0 }],
    ['warpPerspectiveOther', { type: 'doub', value: 0 }],
    ['warpRotate', enumValue('Ornt', 'Hrzn')],
    [
      'bounds',
      {
        type: 'Objc',
        descriptor: {
          classId: 'Rctn',
          items: (['Top ', 'Left', 'Btom', 'Rght'] as const).map(
            (k) => [k, { type: 'UntF', unit: '#Pxl', value: 0 }] as const,
          ),
        },
      },
    ],
    ['uOrder', { type: 'long', value: 0 }],
    ['vOrder', { type: 'long', value: 0 }],
  ],
}

/** The complete 'TySh' additional-info block, padded to a multiple of 4. */
export function typeToolBlock(spec: TextLayerSpec): Uint8Array {
  const head = new ByteWriter(2 + 6 * 8 + 2).u16(1)
  for (const v of spec.transform) head.f64(v)
  head.u16(50)
  const { left, top, right, bottom } = spec.bounds
  const body = concatBytes([
    head.done(),
    versionedDescriptor(textDescriptor(spec)),
    new ByteWriter(2).u16(1).done(),
    versionedDescriptor(NO_WARP),
    new ByteWriter(16).f32(left).f32(top).f32(right).f32(bottom).done(),
  ])
  const padding = (4 - (body.length % 4)) % 4
  const w = new ByteWriter(12 + body.length + padding).ascii('8BIM').ascii('TySh')
  return w
    .u32(body.length + padding)
    .raw(body)
    .zeros(padding)
    .done()
}
