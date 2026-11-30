/** The file isn't a readable .art file; no PSD can be produced. */
export class ArtError extends Error {
  override readonly name: string = 'ArtError'
}

/** A readable .art file this converter deliberately won't handle (e.g. too large). */
export class UnsupportedError extends ArtError {
  override readonly name: string = 'UnsupportedError'
}
