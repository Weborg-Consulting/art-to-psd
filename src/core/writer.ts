/** Big-endian byte writer over a fixed-size buffer, as PSD fields are big-endian. */
export class ByteWriter {
  readonly bytes: Uint8Array
  private readonly view: DataView
  private offset = 0

  constructor(size: number) {
    this.bytes = new Uint8Array(size)
    this.view = new DataView(this.bytes.buffer)
  }

  get position(): number {
    return this.offset
  }

  u8(v: number): this {
    this.view.setUint8(this.offset, v)
    this.offset += 1
    return this
  }

  u16(v: number): this {
    this.view.setUint16(this.offset, v)
    this.offset += 2
    return this
  }

  i16(v: number): this {
    this.view.setInt16(this.offset, v)
    this.offset += 2
    return this
  }

  u32(v: number): this {
    this.view.setUint32(this.offset, v)
    this.offset += 4
    return this
  }

  i32(v: number): this {
    this.view.setInt32(this.offset, v)
    this.offset += 4
    return this
  }

  f32(v: number): this {
    this.view.setFloat32(this.offset, v)
    this.offset += 4
    return this
  }

  f64(v: number): this {
    this.view.setFloat64(this.offset, v)
    this.offset += 8
    return this
  }

  /** Write an ASCII-only string, one byte per character. */
  ascii(s: string): this {
    for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i))
    return this
  }

  raw(b: Uint8Array): this {
    this.bytes.set(b, this.offset)
    this.offset += b.length
    return this
  }

  zeros(n: number): this {
    this.offset += n
    return this
  }

  /** The written bytes. Throws if the buffer was sized wrong, which is a bug. */
  done(): Uint8Array {
    if (this.offset !== this.bytes.length) {
      throw new Error(`ByteWriter sized ${this.bytes.length} but wrote ${this.offset}`)
    }
    return this.bytes
  }
}

/** Join byte arrays end to end. */
export function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
