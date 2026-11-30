import { ArtError } from './errors'

export type PlistValue = string | number | boolean | PlistValue[] | PlistDict
export interface PlistDict {
  [key: string]: PlistValue
}

type Token =
  | { kind: 'text'; text: string }
  | { kind: 'open'; name: string; empty: boolean }
  | { kind: 'close'; name: string }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** Decode the five XML entities and numeric character references. */
export function unescapeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (match, e: string) => {
    if (e.startsWith('#x')) return String.fromCodePoint(parseInt(e.slice(2), 16))
    if (e.startsWith('#')) return String.fromCodePoint(parseInt(e.slice(1), 10))
    return ENTITIES[e] ?? match
  })
}

/** Split the body of an XML plist (after the <plist> tag) into tags and text. */
export function tokenize(xml: string): Token[] {
  const start = xml.indexOf('<plist')
  if (start < 0) throw new ArtError('The settings block is not a property list.')
  const re = /<(\/?)([A-Za-z]+)[^>]*?(\/?)>|([^<]+)/g
  re.lastIndex = xml.indexOf('>', start) + 1
  const tokens: Token[] = []
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const [, slash, name, selfClose, text] = m
    if (text !== undefined) tokens.push({ kind: 'text', text })
    else if (slash === '/') tokens.push({ kind: 'close', name: name ?? '' })
    else tokens.push({ kind: 'open', name: name ?? '', empty: selfClose === '/' })
  }
  return tokens
}

class Parser {
  private i = 0
  constructor(private readonly tokens: Token[]) {}

  private skipWhitespace(): void {
    for (let t = this.tokens[this.i]; t?.kind === 'text' && !t.text.trim(); t = this.tokens[this.i])
      this.i++
  }

  private textUntil(name: string): string {
    let s = ''
    for (let t = this.tokens[this.i]; t && !(t.kind === 'close' && t.name === name);) {
      if (t.kind === 'text') s += t.text
      t = this.tokens[++this.i]
    }
    this.i++
    return unescapeXml(s)
  }

  private isClose(name: string): boolean {
    this.skipWhitespace()
    const t = this.tokens[this.i]
    if (t?.kind === 'close' && t.name === name) {
      this.i++
      return true
    }
    return false
  }

  private dict(empty: boolean): PlistDict {
    const out: PlistDict = {}
    if (empty) return out
    while (!this.isClose('dict')) {
      const key = this.tokens[this.i++]
      if (key?.kind !== 'open' || key.name !== 'key')
        throw new ArtError('Malformed settings block.')
      const k = key.empty ? '' : this.textUntil('key')
      out[k] = this.value()
    }
    return out
  }

  private array(empty: boolean): PlistValue[] {
    const out: PlistValue[] = []
    if (empty) return out
    while (!this.isClose('array')) out.push(this.value())
    return out
  }

  value(): PlistValue {
    this.skipWhitespace()
    const t = this.tokens[this.i++]
    if (t?.kind !== 'open') throw new ArtError('Malformed settings block.')
    const text = (): string => (t.empty ? '' : this.textUntil(t.name))
    switch (t.name) {
      case 'dict':
        return this.dict(t.empty)
      case 'array':
        return this.array(t.empty)
      case 'integer':
        return parseInt(text(), 10)
      case 'real':
        return parseFloat(text())
      case 'true':
        return true
      case 'false':
        return false
      case 'string':
      case 'date':
      case 'data':
        return text()
      default:
        throw new ArtError(`Unexpected <${t.name}> in settings block.`)
    }
  }
}

/** Parse an Apple XML property list. Only the subset .art headers use. */
export function parsePlist(xml: string): PlistValue {
  return new Parser(tokenize(xml)).value()
}
