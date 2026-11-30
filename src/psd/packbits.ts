// PackBits run-length encoding, the "RLE" compression in PSD files.
// A header byte n means: 0..127 -> copy the next n+1 bytes literally;
// 129..255 (as signed, -127..-1) -> repeat the next byte 257-n times.

const MAX_RUN = 128
const MIN_RUN = 3

function runLength(src: Uint8Array, at: number, end: number): number {
  const v = src[at]
  let j = at + 1
  while (j < end && j - at < MAX_RUN && src[j] === v) j++
  return j - at
}

function startsRun(src: Uint8Array, at: number, end: number): boolean {
  return at + 2 < end && src[at] === src[at + 1] && src[at] === src[at + 2]
}

/**
 * Encode src[start, start+length) into dst at pos; returns the new position.
 * Runs of three or more equal bytes are repeated; everything else is literal.
 */
export function packRow(
  src: Uint8Array,
  start: number,
  length: number,
  dst: Uint8Array,
  pos: number,
): number {
  const end = start + length
  let i = start
  let p = pos
  while (i < end) {
    const run = runLength(src, i, end)
    if (run >= MIN_RUN) {
      dst[p++] = (257 - run) & 0xff
      dst[p++] = src[i] ?? 0
      i += run
      continue
    }
    let k = i
    while (k < end && k - i < MAX_RUN && (k === i || !startsRun(src, k, end))) k++
    dst[p++] = k - i - 1
    dst.set(src.subarray(i, k), p)
    p += k - i
    i = k
  }
  return p
}

/** Largest possible PackBits output for one row of the given width. */
export function maxPackedRow(width: number): number {
  return width + Math.ceil(width / MAX_RUN) + 1
}

/** Decode PackBits; the inverse of packRow. Used to check output. */
export function unpackRow(src: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length)
  let i = 0
  let o = 0
  while (o < length && i < src.length) {
    const n = src[i++] ?? 0
    if (n < 128) {
      out.set(src.subarray(i, i + n + 1), o)
      i += n + 1
      o += n + 1
    } else if (n > 128) {
      out.fill(src[i++] ?? 0, o, o + 257 - n)
      o += 257 - n
    }
  }
  return out
}
