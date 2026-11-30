import { describe, expect, it } from 'vitest'
import { ArtError } from './errors'
import { UNREADABLE_SETTINGS } from './messages'
import { parsePlist, tokenize, unescapeXml } from './plist'

const wrap = (body: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${body}\n</plist>`

describe('unescapeXml', () => {
  it.each([
    ['a &amp; b', 'a & b'],
    ['&lt;tag&gt;', '<tag>'],
    ['&quot;q&quot; &apos;a&apos;', `"q" 'a'`],
    ['&#8216;Yes&#x2019;', '‘Yes’'],
    ['&unknown;', '&unknown;'],
    ['plain', 'plain'],
  ])('decodes %s', (input, want) => {
    expect(unescapeXml(input)).toBe(want)
  })
})

describe('tokenize', () => {
  it('starts after the <plist> tag, skipping the prolog and doctype', () => {
    const tokens = tokenize(wrap('<true/>'))
    expect(tokens.filter((t) => t.kind !== 'text')).toEqual([
      { kind: 'open', name: 'true', empty: true },
      { kind: 'close', name: 'plist' },
    ])
  })

  it('rejects text that is not a property list', () => {
    expect(() => tokenize('<html></html>')).toThrow(ArtError)
  })
})

describe('parsePlist', () => {
  it('reads every value type an .art header uses', () => {
    const xml = wrap(`<dict>
      <key>width</key><integer>2128</integer>
      <key>opacity</key><real>0.5</real>
      <key>visible</key><true/>
      <key>linked</key><false/>
      <key>color</key><string>5,208,5</string>
      <key>empty</key><string/>
      <key>list</key><array><integer>1</integer><integer>2</integer></array>
      <key>none</key><array/>
      <key>nested</key><dict><key>a</key><integer>-1</integer></dict>
      <key>blank</key><dict/>
    </dict>`)
    expect(parsePlist(xml)).toEqual({
      width: 2128,
      opacity: 0.5,
      visible: true,
      linked: false,
      color: '5,208,5',
      empty: '',
      list: [1, 2],
      none: [],
      nested: { a: -1 },
      blank: {},
    })
  })

  it('keeps newlines and curly quotes in layer names', () => {
    const xml = wrap('<dict><key>name</key><string>‘Yes, we will \nfind it’</string></dict>')
    expect(parsePlist(xml)).toEqual({ name: '‘Yes, we will \nfind it’' })
  })

  it('decodes entities inside strings and keys', () => {
    const xml = wrap('<dict><key>a&amp;b</key><string>1 &lt; 2</string></dict>')
    expect(parsePlist(xml)).toEqual({ 'a&b': '1 < 2' })
  })

  it('rejects a dict whose entries are not keyed', () => {
    expect(() => parsePlist(wrap('<dict><integer>1</integer></dict>'))).toThrow(ArtError)
  })

  it('rejects element types it does not know', () => {
    expect(() => parsePlist(wrap('<blob>1</blob>'))).toThrow(UNREADABLE_SETTINGS)
  })

  it('rejects an empty document', () => {
    expect(() => parsePlist(wrap(''))).toThrow(ArtError)
  })
})
