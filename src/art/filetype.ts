// Which files the page will even try to read. The converter never executes
// anything, but rejecting other files up front keeps them out entirely and
// gives a clear message instead of a parse error.

export const ALLOWED_EXTENSIONS = ['.art', '.artstudio'] as const

export function hasAllowedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext) && lower.length > ext.length)
}

// Leading bytes of executable formats.
const EXECUTABLE_SIGNATURES: readonly (readonly number[])[] = [
  [0x4d, 0x5a], // MZ: Windows .exe / .dll
  [0x7f, 0x45, 0x4c, 0x46], // \x7fELF: Linux and Unix binaries
  [0xfe, 0xed, 0xfa, 0xce], // Mach-O 32-bit
  [0xfe, 0xed, 0xfa, 0xcf], // Mach-O 64-bit
  [0xce, 0xfa, 0xed, 0xfe], // Mach-O 32-bit, little-endian
  [0xcf, 0xfa, 0xed, 0xfe], // Mach-O 64-bit, little-endian
  [0xca, 0xfe, 0xba, 0xbe], // Mach-O universal binary (also Java class files)
  [0x23, 0x21], // #!: shell and other scripts
]

/** True when the first bytes match a known executable or script format. */
export function looksExecutable(head: Uint8Array): boolean {
  return EXECUTABLE_SIGNATURES.some((sig) => sig.every((b, i) => head[i] === b))
}

/** Bytes needed to recognise every signature above. */
export const SIGNATURE_BYTES = 4
