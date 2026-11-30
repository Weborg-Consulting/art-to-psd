import { describe, expect, it } from 'vitest'
import { hasAllowedExtension, looksExecutable } from './filetype'

describe('hasAllowedExtension', () => {
  it.each(['page18.art', 'Cover.ART', 'My Drawing.artstudio', 'x.ArtStudio', 'a.b.art'])(
    'accepts %s',
    (name) => {
      expect(hasAllowedExtension(name)).toBe(true)
    },
  )

  it.each([
    'setup.exe',
    'page18.art.exe',
    'page18.psd',
    'page18.art.zip',
    'art',
    '.art',
    'smart',
    'page18',
    'script.sh',
    'App.app',
  ])('rejects %s', (name) => {
    expect(hasAllowedExtension(name)).toBe(false)
  })
})

describe('looksExecutable', () => {
  const bytes = (...b: number[]): Uint8Array => new Uint8Array(b)

  it.each([
    ['Windows MZ', bytes(0x4d, 0x5a, 0x90, 0x00)],
    ['Linux ELF', bytes(0x7f, 0x45, 0x4c, 0x46)],
    ['Mach-O 32', bytes(0xfe, 0xed, 0xfa, 0xce)],
    ['Mach-O 64', bytes(0xfe, 0xed, 0xfa, 0xcf)],
    ['Mach-O 32 LE', bytes(0xce, 0xfa, 0xed, 0xfe)],
    ['Mach-O 64 LE', bytes(0xcf, 0xfa, 0xed, 0xfe)],
    ['universal binary', bytes(0xca, 0xfe, 0xba, 0xbe)],
    ['shebang script', bytes(0x23, 0x21, 0x2f, 0x62)],
  ])('flags %s', (_name, head) => {
    expect(looksExecutable(head)).toBe(true)
  })

  it.each([
    ['an .art header', bytes(0, 0, 0, 0x40)],
    ['a PNG', bytes(0x89, 0x50, 0x4e, 0x47)],
    ['plain text', bytes(0x54, 0x68, 0x69, 0x73)],
    ['an empty file', bytes()],
    ['a lone M', bytes(0x4d)],
  ])('does not flag %s', (_name, head) => {
    expect(looksExecutable(head)).toBe(false)
  })
})
