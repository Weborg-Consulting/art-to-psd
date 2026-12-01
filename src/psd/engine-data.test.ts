import { describe, expect, it } from 'vitest'
import { formatFloat, formatNumber, serializeEngineData, stringBytes } from './engine-data'

const text = (b: Uint8Array): string => String.fromCharCode(...b)

describe('formatFloat', () => {
  it.each([
    [1, '1.0'],
    [0, '0.0'],
    [0.25, '0.25'],
    [-1.5, '-1.5'],
    [1 / 3, '0.33333'],
    [Number.NaN, '0.0'],
    [Number.POSITIVE_INFINITY, '0.0'],
  ])('writes %d as %s', (n, want) => {
    expect(formatFloat(n)).toBe(want)
  })
})

describe('formatNumber', () => {
  it('writes whole numbers as integers, except under decimal keys', () => {
    expect(formatNumber(12, 'Font')).toBe('12')
    expect(formatNumber(12, 'FontSize')).toBe('12.0')
    expect(formatNumber(0.5, 'Font')).toBe('0.5')
  })
})

describe('stringBytes', () => {
  it('wraps UTF-16 big-endian in parentheses after a byte-order mark', () => {
    expect(stringBytes('A’')).toEqual([0x28, 0xfe, 0xff, 0, 0x41, 0x20, 0x19, 0x29])
  })

  it('escapes bytes that look like ( ) or \\', () => {
    // "(" is 0x0028: the low byte needs a backslash in front of it.
    expect(stringBytes('(')).toEqual([0x28, 0xfe, 0xff, 0, 0x5c, 0x28, 0x29])
    // U+5C29 has 0x5c as its high byte.
    expect(stringBytes('尩')).toEqual([0x28, 0xfe, 0xff, 0x5c, 0x5c, 0x5c, 0x29, 0x29])
  })
})

describe('serializeEngineData', () => {
  it('writes nested dictionaries, arrays and values with tab indentation', () => {
    const out = text(
      serializeEngineData({
        Editor: { Text: 'Hi' },
        RunLengthArray: [3],
        Axis: [1, 0],
        Flag: true,
        Runs: [{ N: 1 }],
      }),
    )
    const hi = String.fromCharCode(0x28, 0xfe, 0xff, 0, 0x48, 0, 0x69, 0x29)
    expect(out).toBe(
      [
        '',
        '',
        '<<',
        '\t/Editor',
        '\t<<',
        `\t\t/Text ${hi}`,
        '\t>>',
        '\t/RunLengthArray [ 3 ]',
        '\t/Axis [ 1.0 0.0 ]',
        '\t/Flag true',
        '\t/Runs [',
        '\t\t<<',
        '\t\t\t/N 1',
        '\t\t>>',
        '\t]',
        '>>',
      ].join('\n'),
    )
  })

  it('writes an array of non-numbers one per line', () => {
    const out = text(serializeEngineData({ Names: [true, false] }))
    expect(out).toContain('/Names [\n\t\ttrue\n\t\tfalse\n\t]')
  })
})
