import { describe, expect, it } from 'vitest'
import type { ConversionInfo } from '../convert'
import { ArtError, RejectedFileError, UnsupportedError } from '../art/errors'
import { INCOMPLETE, NOT_ART } from '../art/messages'
import {
  ARTSTUDIO_NOT_SUPPORTED,
  convertingStatus,
  downloadAllState,
  offersSaveTo,
  saveAllLabel,
  SHARE_FAILED,
  shareProblem,
  UNEXPECTED,
  failureStatus,
  formatMB,
  psdFileName,
  readyStatus,
  reportEmailUrl,
  reportTitle,
  reportUrl,
  summary,
  warnedStatus,
  whatHappened,
  wrongTypeStatus,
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
    ['Drawing.artstudio', 'Drawing.psd'],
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

  it('invites a .artstudio file that is not in the .art layout instead of erroring', () => {
    const error = new ArtError(NOT_ART)
    expect(failureStatus(error, 'Drawing.artstudio')).toBe(ARTSTUDIO_NOT_SUPPORTED)
    expect(failureStatus(error, 'Drawing.ARTSTUDIO')).toBe(ARTSTUDIO_NOT_SUPPORTED)
    expect(failureStatus(error, 'Drawing.art')).toBe(NOT_ART)
  })

  it('still rejects a program named .artstudio', () => {
    expect(failureStatus(new RejectedFileError('This is a program.'), 'x.artstudio')).toBe(
      'Skipped: This is a program.',
    )
  })

  it('marks a refused file as rejected', () => {
    expect(failureStatus(new RejectedFileError('This is a program.'))).toBe(
      'Skipped: This is a program.',
    )
  })

  it('shows an unreadable-file message as it is', () => {
    expect(failureStatus(new ArtError(INCOMPLETE))).toBe(INCOMPLETE)
  })

  it('marks anything else as unexpected', () => {
    expect(failureStatus(new TypeError('x is undefined'))).toBe(UNEXPECTED)
    expect(failureStatus('plain string')).toBe(UNEXPECTED)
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
    expect(r.body).toContain('Conversion failed: Bad')
    expect(r.body).not.toContain('Layers:')
  })

  it('asks before the file is shared rather than attaching anything', () => {
    const r = parse(reportUrl('https://github.com/o/r', { kind: 'error', message: 'x' }, 'UA'))
    expect(r.body).toContain("If you're happy to share it")
  })
})

describe('wrongTypeStatus', () => {
  it.each([
    [
      'setup.exe',
      'Skipped: only .art and .artstudio drawings can be converted (this one is .exe).',
    ],
    [
      'notes',
      'Skipped: only .art and .artstudio drawings can be converted (this one is no extension).',
    ],
    [
      '.hidden',
      'Skipped: only .art and .artstudio drawings can be converted (this one is no extension).',
    ],
  ])('explains %s', (name, want) => {
    expect(wrongTypeStatus(name)).toBe(want)
  })
})

describe('report kinds', () => {
  it.each([
    [{ kind: 'error', message: 'x' } as const, "File didn't convert"],
    [{ kind: 'warning', info: info({ warnings: ['w'] }) } as const, 'File converted with warnings'],
    [{ kind: 'looks-wrong', info: info() } as const, "PSD doesn't look right"],
  ])('titles %o', (report, want) => {
    expect(reportTitle(report)).toBe(want)
  })

  it('describes a clean conversion that looks wrong by its facts', () => {
    expect(whatHappened({ kind: 'looks-wrong', info: info() })).toEqual([
      'Converted without warnings, but:',
      'Layers: 13, size 2128×2128, blend modes: 0, masks: 0',
    ])
  })
})

describe('reportEmailUrl', () => {
  const url = reportEmailUrl(
    'arthur@weborg.consulting',
    { kind: 'error', message: 'Bad header' },
    'UA/1',
  )

  it('addresses the email and prefixes the subject', () => {
    expect(url.startsWith('mailto:arthur@weborg.consulting?subject=')).toBe(true)
    const subject = decodeURIComponent(url.split('subject=')[1]?.split('&')[0] ?? '')
    expect(subject).toBe("art-to-psd: File didn't convert")
  })

  it('percent-encodes spaces so mail apps do not show "+"', () => {
    expect(url).not.toContain('+')
    expect(url).toContain('%20')
  })

  it('explains attaching the file with one plain step and Mail Drop', () => {
    const body = decodeURIComponent(url.split('body=')[1] ?? '')
    expect(body).toContain('Conversion failed: Bad header')
    expect(body).toContain('Tap the paperclip in this email and choose the .art file from Files.')
    expect(body).toContain('Use Mail Drop?')
    expect(body).toContain('Browser: UA/1')
  })
})

describe('convertingStatus', () => {
  it.each([
    [0, 13, 'Converting… layer 1 of 13'],
    [12, 13, 'Converting… layer 13 of 13'],
    [13, 13, 'Converting…'],
    [0, 0, 'Converting…'],
  ])('%d of %d done -> %s', (done, total, want) => {
    expect(convertingStatus(done, total)).toBe(want)
  })
})

describe('downloadAllState', () => {
  it('counts the clean files it will download', () => {
    expect(downloadAllState(3, 0)).toEqual({ label: 'Download all (3)', disabled: false, note: '' })
  })

  it('says how many files with warnings it leaves out', () => {
    expect(downloadAllState(2, 1).note).toBe(
      '1 with warnings is left for you to check and download one by one.',
    )
    expect(downloadAllState(2, 3).note).toBe(
      '3 with warnings are left for you to check and download one by one.',
    )
  })

  it('is disabled when there is nothing clean to download', () => {
    expect(downloadAllState(0, 2)).toMatchObject({ label: 'Download all', disabled: true })
  })
})

describe('offersSaveTo', () => {
  it.each([
    [true, 5, true],
    [true, 0, false],
    [false, 5, false],
    [false, 0, false],
  ])('share sheet takes a PSD: %s, touch points %d -> %s', (canShare, touch, want) => {
    expect(offersSaveTo(canShare, touch)).toBe(want)
  })
})

describe('saveAllLabel', () => {
  it('counts the clean files it will share', () => {
    expect(saveAllLabel(3)).toBe('Save all to… (3)')
    expect(saveAllLabel(0)).toBe('Save all to…')
  })
})

describe('shareProblem', () => {
  it('stays quiet when the person closes the share sheet', () => {
    expect(shareProblem(new DOMException('Share canceled', 'AbortError'))).toBeUndefined()
  })

  it.each([
    new DOMException('Not allowed', 'NotAllowedError'),
    new DOMException('Busy', 'InvalidStateError'),
    new TypeError('bad data'),
    'plain string',
  ])('points to Download PSD for any other failure (%s)', (error) => {
    expect(shareProblem(error)).toBe(SHARE_FAILED)
  })
})
