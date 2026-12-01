// Photoshop "action descriptors": the typed key/value structure Photoshop uses
// inside many layer blocks, here for text layers. Pure: values in, bytes out.
// Reference: Adobe Photoshop File Formats Specification, "Descriptor structure".

import { ByteWriter, concatBytes } from '../core/writer'

export type DescriptorValue =
  | { type: 'TEXT'; value: string }
  | { type: 'long'; value: number }
  | { type: 'doub'; value: number }
  | { type: 'bool'; value: boolean }
  | { type: 'enum'; enumType: string; value: string }
  | { type: 'UntF'; unit: string; value: number }
  | { type: 'tdta'; value: Uint8Array }
  | { type: 'Objc'; descriptor: Descriptor }
  | { type: 'VlLs'; items: readonly DescriptorValue[] }

export interface Descriptor {
  classId: string
  items: readonly (readonly [string, DescriptorValue])[]
}

/** A Unicode string: character count including a closing null, then UTF-16. */
export function unicodeString(s: string): Uint8Array {
  const w = new ByteWriter(4 + (s.length + 1) * 2).u32(s.length + 1)
  for (let i = 0; i < s.length; i++) w.u16(s.charCodeAt(i))
  return w.u16(0).done()
}

/** A key or class ID: four-character codes are written as length 0 plus the code. */
export function keyId(id: string): Uint8Array {
  if (id.length === 4) return new ByteWriter(8).u32(0).ascii(id).done()
  return new ByteWriter(4 + id.length).u32(id.length).ascii(id).done()
}

function valueBytes(v: DescriptorValue): Uint8Array {
  switch (v.type) {
    case 'TEXT':
      return unicodeString(v.value)
    case 'long':
      return new ByteWriter(4).i32(v.value).done()
    case 'doub':
      return new ByteWriter(8).f64(v.value).done()
    case 'bool':
      return new ByteWriter(1).u8(v.value ? 1 : 0).done()
    case 'enum':
      return concatBytes([keyId(v.enumType), keyId(v.value)])
    case 'UntF':
      return new ByteWriter(12).ascii(v.unit).f64(v.value).done()
    case 'tdta':
      return concatBytes([new ByteWriter(4).u32(v.value.length).done(), v.value])
    case 'Objc':
      return descriptorBytes(v.descriptor)
    case 'VlLs':
      return concatBytes([
        new ByteWriter(4).u32(v.items.length).done(),
        ...v.items.flatMap((item) => [new ByteWriter(4).ascii(item.type).done(), valueBytes(item)]),
      ])
  }
}

/** A descriptor without its version: empty name, class ID, then each item. */
export function descriptorBytes(d: Descriptor): Uint8Array {
  const parts = [unicodeString(''), keyId(d.classId), new ByteWriter(4).u32(d.items.length).done()]
  for (const [key, value] of d.items) {
    parts.push(keyId(key), new ByteWriter(4).ascii(value.type).done(), valueBytes(value))
  }
  return concatBytes(parts)
}

/** A descriptor preceded by its version number (16), as layer blocks store it. */
export function versionedDescriptor(d: Descriptor): Uint8Array {
  return concatBytes([new ByteWriter(4).u32(16).done(), descriptorBytes(d)])
}
