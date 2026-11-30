// Everything a person can be told about a file that won't convert, in one
// place, written for artists rather than programmers. Tests import these, so
// the copy and the checks can't drift apart.

export const NOT_ART =
  "This doesn't look like an .art drawing. If it opens in ArtStudio, please send it to us."

export const INCOMPLETE =
  "This file seems to be incomplete. If it's in iCloud, let it finish downloading, then try again."

export const UNREADABLE_SETTINGS =
  "This drawing's layer list couldn't be read. Please send it to us."

export const CANVAS_MISSING = "This drawing's canvas size couldn't be read. Please send it to us."

export const PROGRAM = "This is a program, not a drawing, so it wasn't opened."

export function tooLarge(maxSide: number): string {
  return `This drawing is wider or taller than ${maxSide.toLocaleString('en-US')} pixels, which PSD files can't hold.`
}

export function layerUnreadable(name: string): string {
  return `Layer "${name}" couldn't be read, so this drawing can't be converted. Please send it to us.`
}

export function blendWarning(name: string): string {
  return `Layer "${name}" uses a blend mode other than Normal (such as Multiply), which was set to Normal. Colours may look different.`
}

export const UNMATCHED_DATA =
  "Some of the image data couldn't be matched to a layer and was left out."
