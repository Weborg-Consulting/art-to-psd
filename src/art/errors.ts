/** The file isn't a readable .art file; no PSD can be produced. */
export class ArtError extends Error {
  override readonly name: string = 'ArtError'
}

/**
 * A file refused before conversion: the wrong type, or an executable. The page
 * offers no report links for these, so nobody is asked to send one in.
 */
export class RejectedFileError extends ArtError {
  override readonly name: string = 'RejectedFileError'
}

/** A readable .art file this converter deliberately won't handle (e.g. too large). */
export class UnsupportedError extends ArtError {
  override readonly name: string = 'UnsupportedError'
}
