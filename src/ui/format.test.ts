import { describe, expect, it } from 'vitest'
import type { ConversionInfo } from '../convert'
import { ArtError, UnsupportedError } from '../art/errors'
import {
  failureStatus,
  formatMB,
  psdFileName,
  readyStatus,
  reportUrl,
  summary,
  warnedStatus,
} from './format'

const info = (over: Partial<ConversionInfo> = {}): ConversionInfo => ({
  width: 2128,
  height: 2128,
  layers: 13,
  hidden: 0,
  text: 0,
  warnings: [],
  blendModes: [0],
  masks: 0,
  ...over,
})

describe('psdFileName', () => {
  it.each([
    ['page18.art', 'page18.psd'],
    ['Cover.ART', 'Cover.psd'],
    ['notes.art.bak', 'notes.art.bak.psd'],
    ['no-extension', 'no-extension.psd'],
  ])('%s -> %s', (input, want) => {
    expect(psdFileName(input)).toBe(want)
  })
})

describe('formatMB', () => {
  it.each([
    [35_498_496, '35 MB'],
    [9_950_000, '9.9 MB'],
    [10_000_000, '10 MB'],
    [120_000, '0.1 MB'],
  ])('%d bytes -> %s', (bytes, want) => {
    expect(formatMB(bytes)).toBe(want)
  })
})

describe('summary', () => {
  it('lists layer count, extras, size and file size', () => {
    expect(summary(info({ hidden: 2, text: 4 }), 35_000_000)).toBe(
      '13 layers (2 hidden, 4 text), 2128×2128, 35 MB',
    )
  })

  it('omits empty extras and uses the singular for one layer', () => {
    expect(summary(info({ layers: 1 }), 1_000_000)).toBe('1 layer, 2128×2128, 1.0 MB')
  })
})

describe('statuses', () => {
  it('prefixes a clean conversion with Ready', () => {
    expect(readyStatus(info(), 35_000_000)).toMatch(/^Ready: 13 layers/)
  })

  it.each([
    [['a'], 'Converted with a warning: '],
    [['a', 'b'], 'Converted with 2 warnings: '],
  ])('counts warnings %j', (warnings, prefix) => {
    expect(warnedStatus(info({ warnings }), 1)).toMatch(new RegExp(`^${prefix}`))
  })

  it('says a deliberately unsupported file cannot be converted', () => {
    expect(failureStatus(new UnsupportedError('Too big.'))).toBe("Can't convert: Too big.")
  })

  it('shows an unreadable-file message as it is', () => {
    expect(failureStatus(new ArtError('File is truncated.'))).toBe('File is truncated.')
  })

  it('marks anything else as unexpected', () => {
    expect(failureStatus(new TypeError('x is undefined'))).toBe(
      'Something went wrong: x is undefined',
    )
    expect(failureStatus('plain string')).toBe('Something went wrong: plain string')
  })
})

describe('reportUrl', () => {
  const parse = (url: string): { path: string; title: string; body: string } => {
    const u = new URL(url)
    return {
      path: u.origin + u.pathname,
      title: u.searchParams.get('title') ?? '',
      body: u.searchParams.get('body') ?? '',
    }
  }

  it('prefills a warning report with the warnings and file facts', () => {
    const r = parse(
      reportUrl(
        'https://github.com/o/r',
        { kind: 'warning', info: info({ warnings: ['Mask lost'], blendModes: [3, 0], masks: 1 }) },
        'UA/1',
      ),
    )
    expect(r.path).toBe('https://github.com/o/r/issues/new')
    expect(r.title).toBe('File converted with warnings')
    expect(r.body).toContain('- Mask lost')
    expect(r.body).toContain('blend modes: 3, 0, masks: 1')
    expect(r.body).toContain('<sub>Browser: UA/1</sub>')
  })

  it('prefills an error report with the message and no file facts', () => {
    const r = parse(reportUrl('https://github.com/o/r', { kind: 'error', message: 'Bad' }, 'UA'))
    expect(r.title).toBe("File didn't convert")
    expect(r.body).toContain('Conversion failed: `Bad`')
    expect(r.body).not.toContain('Layers:')
  })

  it('asks before the file is shared rather than attaching anything', () => {
    const r = parse(reportUrl('https://github.com/o/r', { kind: 'error', message: 'x' }, 'UA'))
    expect(r.body).toContain("If you're happy to share it")
  })
})
