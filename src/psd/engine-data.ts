// Photoshop "EngineData": the PostScript-like text that describes a text
// layer's characters, font and paragraphs. Pure: a value tree in, bytes out.
//
//   << /Key value /Other << ... >> >>   dictionaries
//   [ 1.0 0.0 ]  [ << ... >> ]          arrays
//   (þÿ...)                             strings, as UTF-16 with a byte-order mark
//   12  0.5  true                       numbers and booleans

export type EngineValue =
  number | boolean | string | readonly EngineValue[] | { readonly [key: string]: EngineValue }

/**
 * Keys whose numbers Photoshop writes as decimals even when whole. Everything
 * else that is whole is written as an integer.
 */
const FLOAT_KEYS = new Set([
  'Axis',
  'XY',
  'Zone',
  'WordSpacing',
  'FirstLineIndent',
  'GlyphSpacing',
  'StartIndent',
  'EndIndent',
  'SpaceBefore',
  'SpaceAfter',
  'LetterSpacing',
  'Values',
  'GridSize',
  'GridLeading',
  'PointBase',
  'BoxBounds',
  'TransformPoint0',
  'TransformPoint1',
  'TransformPoint2',
  'FontSize',
  'Leading',
  'HorizontalScale',
  'VerticalScale',
  'BaselineShift',
  'Tsume',
  'OutlineWidth',
  'AutoLeading',
])

/** Up to five decimals, trailing zeros trimmed but at least one kept: 1.0, 0.25. */
export function formatFloat(n: number): string {
  const v = Number.isFinite(n) ? n : 0
  return v.toFixed(5).replace(/(\.\d*?[0-9])0+$/, '$1')
}

export function formatNumber(n: number, key: string): string {
  const v = Number.isFinite(n) ? n : 0
  return FLOAT_KEYS.has(key) || !Number.isInteger(v) ? formatFloat(v) : String(v)
}

/** A string literal: byte-order mark, UTF-16 big-endian, with ( ) \ escaped. */
export function stringBytes(s: string): number[] {
  const out = [0x28, 0xfe, 0xff]
  const push = (b: number): void => {
    if (b === 0x28 || b === 0x29 || b === 0x5c) out.push(0x5c)
    out.push(b)
  }
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i)
    push(code >> 8)
    push(code & 0xff)
  }
  out.push(0x29)
  return out
}

function isDict(v: EngineValue): v is Readonly<Record<string, EngineValue>> {
  return typeof v === 'object' && !Array.isArray(v)
}

class Out {
  readonly bytes: number[] = []

  text(s: string): void {
    for (let i = 0; i < s.length; i++) this.bytes.push(s.charCodeAt(i))
  }

  tabs(n: number): void {
    this.text('\t'.repeat(n))
  }
}

function writeDict(out: Out, dict: Readonly<Record<string, EngineValue>>, depth: number): void {
  out.tabs(depth)
  out.text('<<\n')
  for (const [key, value] of Object.entries(dict)) {
    out.tabs(depth + 1)
    out.text(`/${key}`)
    if (isDict(value)) {
      out.text('\n')
      writeDict(out, value, depth + 1)
    } else {
      out.text(' ')
      writeInline(out, value, key, depth + 1)
    }
    out.text('\n')
  }
  out.tabs(depth)
  out.text('>>')
}

function writeArray(out: Out, items: readonly EngineValue[], key: string, depth: number): void {
  if (items.every((x) => typeof x === 'number')) {
    const nums = items.map((x) => (key === 'RunLengthArray' ? String(x) : formatFloat(x)))
    out.text(`[ ${nums.join(' ')} ]`)
    return
  }
  out.text('[\n')
  for (const item of items) {
    if (isDict(item)) writeDict(out, item, depth + 1)
    else {
      out.tabs(depth + 1)
      writeInline(out, item, key, depth + 1)
    }
    out.text('\n')
  }
  out.tabs(depth)
  out.text(']')
}

function writeInline(out: Out, value: EngineValue, key: string, depth: number): void {
  if (typeof value === 'number') out.text(formatNumber(value, key))
  else if (typeof value === 'boolean') out.text(value ? 'true' : 'false')
  else if (typeof value === 'string') out.bytes.push(...stringBytes(value))
  else if (Array.isArray(value)) writeArray(out, value, key, depth)
  else if (isDict(value)) writeDict(out, value, depth)
}

/** Serialize a dictionary as Photoshop writes EngineData. */
export function serializeEngineData(root: Readonly<Record<string, EngineValue>>): Uint8Array {
  const out = new Out()
  out.text('\n\n')
  writeDict(out, root, 0)
  return Uint8Array.from(out.bytes)
}
