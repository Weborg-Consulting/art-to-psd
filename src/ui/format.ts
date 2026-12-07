// Pure text and URL builders for the page. No DOM access, so every message the
// person sees is unit-tested.

import type { ConversionInfo } from '../convert'

/** For a failure we didn't anticipate; the technical detail goes in the report. */
export const UNEXPECTED =
  'Something went wrong converting this file. Please send it to us so we can fix it.'

/** Shown for a file whose name isn't .art or .artstudio; it is never read. */
export function wrongTypeStatus(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  const ext = dot > 0 ? fileName.slice(dot) : 'no extension'
  return `Skipped: only .art and .artstudio drawings can be converted (this one is ${ext}).`
}

/** "Converting… layer 3 of 13" while a file is being converted. */
export function convertingStatus(layersDone: number, layers: number): string {
  if (layers <= 0 || layersDone >= layers) return 'Converting…'
  return `Converting… layer ${layersDone + 1} of ${layers}`
}

export interface DownloadAllState {
  label: string
  disabled: boolean
  /** Why some files aren't included, or '' when all are. */
  note: string
}

/** The "Download all" button for this many clean and warned files. */
export function downloadAllState(ready: number, warned: number): DownloadAllState {
  const note =
    warned === 0
      ? ''
      : `${warned} with warnings ${warned === 1 ? 'is' : 'are'} left for you to check and download one by one.`
  return {
    label: ready > 0 ? `Download all (${ready})` : 'Download all',
    disabled: ready === 0,
    note,
  }
}

/** The type the share sheet is given, so it offers apps that open PSDs (Procreate, Photoshop). */
export const PSD_TYPE = 'image/vnd.adobe.photoshop'

/**
 * Offer "Save to…" where the share sheet takes a PSD and has Save to Files: touch
 * devices, which in practice means iPhone and iPad. On a computer the share sheet
 * has no "save to a folder", so plain downloads are clearer there.
 */
export function offersSaveTo(canShareFile: boolean, touchPoints: number): boolean {
  return canShareFile && touchPoints > 0
}

/** The "Save all to…" button for this many clean files. */
export function saveAllLabel(ready: number): string {
  return ready > 0 ? `Save all to… (${ready})` : 'Save all to…'
}

export const SHARE_FAILED =
  "Couldn't open the share sheet. Use Download PSD instead; the file goes to Files, under Downloads."

/** What to tell the person when sharing ends in an error; undefined when they just closed the sheet. */
export function shareProblem(error: unknown): string | undefined {
  if (error instanceof Error && error.name === 'AbortError') return undefined
  return SHARE_FAILED
}

export function psdFileName(artName: string): string {
  return artName.replace(/\.(art|artstudio)$/i, '') + '.psd'
}

export function formatMB(bytes: number): string {
  const mb = bytes / 1e6
  return `${mb >= 10 ? String(Math.round(mb)) : mb.toFixed(1)} MB`
}

/** "13 layers (2 hidden, 4 text), 2128×2128, 35 MB" */
export function summary(info: ConversionInfo, bytes: number): string {
  const extras: string[] = []
  if (info.hidden) extras.push(`${info.hidden} hidden`)
  if (info.text) extras.push(`${info.text} text`)
  const layers = `${info.layers} layer${info.layers === 1 ? '' : 's'}`
  const detail = extras.length ? ` (${extras.join(', ')})` : ''
  return `${layers}${detail}, ${info.width}×${info.height}, ${formatMB(bytes)}`
}

export function readyStatus(info: ConversionInfo, bytes: number): string {
  return `Ready: ${summary(info, bytes)}`
}

export function warnedStatus(info: ConversionInfo, bytes: number): string {
  const n = info.warnings.length
  const what = n === 1 ? 'a warning' : `${n} warnings`
  return `Converted with ${what}: ${summary(info, bytes)}`
}

export const ARTSTUDIO_NOT_SUPPORTED =
  "Artstudio Pro (.artstudio) files aren't supported yet. If you'd like them to be, send one in and we'll take a look."

/**
 * The message for a failed conversion, by error type. A .artstudio file that
 * isn't in the .art layout gets an invitation rather than an error: the format
 * isn't supported, but samples are welcome.
 */
export function failureStatus(error: unknown, fileName = ''): string {
  if (error instanceof Error) {
    const unreadable = error.name === 'ArtError'
    if (unreadable && /\.artstudio$/i.test(fileName)) return ARTSTUDIO_NOT_SUPPORTED
    if (error.name === 'RejectedFileError') return `Skipped: ${error.message}`
    if (error.name === 'UnsupportedError') return `Can't convert: ${error.message}`
    if (error.name === 'ArtError') return error.message
    return UNEXPECTED
  }
  return UNEXPECTED
}

export type Report =
  | { kind: 'warning'; info: ConversionInfo }
  | { kind: 'looks-wrong'; info: ConversionInfo }
  | { kind: 'error'; message: string }

export function reportTitle(report: Report): string {
  if (report.kind === 'error') return "File didn't convert"
  if (report.kind === 'warning') return 'File converted with warnings'
  return "PSD doesn't look right"
}

/** Plain-text lines describing what happened, shared by both report forms. */
export function whatHappened(report: Report): string[] {
  if (report.kind === 'error') return [`Conversion failed: ${report.message}`]
  const { info } = report
  const facts =
    `Layers: ${info.layers}, size ${info.width}×${info.height}, ` +
    `blend modes: ${info.blendModes.join(', ')}, masks: ${info.masks}`
  if (report.kind === 'looks-wrong') return ['Converted without warnings, but:', facts]
  return ['Converted with warnings:', ...info.warnings.map((w) => `- ${w}`), '', facts]
}

const SHARE_LINK = 'a link to it from iCloud, Dropbox or Google Drive'

function issueBody(report: Report, userAgent: string): string {
  return [
    '**What happened**',
    '',
    ...whatHappened(report),
    '',
    '**What looks wrong in the PSD?**',
    '',
    '',
    '**The file**',
    `If you're happy to share it, attach the .art file (zip it first; GitHub allows up to 25 MB) or paste ${SHARE_LINK}. It helps a lot.`,
    '',
    `<sub>Browser: ${userAgent}</sub>`,
  ].join('\n')
}

function emailBody(report: Report, userAgent: string): string {
  return [
    'What happened:',
    ...whatHappened(report),
    '',
    'What looks wrong in the PSD?',
    '',
    '',
    'The file (if you are happy to share it):',
    'Tap the paperclip in this email and choose the .art file from Files.',
    'If the file is big, your iPhone or iPad will ask "Use Mail Drop?". Tap it and Mail sends a download link for you.',
    '',
    `Browser: ${userAgent}`,
  ].join('\n')
}

/**
 * A new-issue URL with the details prefilled. Holds only technical details;
 * the person reads it before posting and chooses whether to attach the file.
 */
export function reportUrl(repo: string, report: Report, userAgent: string): string {
  const query = new URLSearchParams({
    title: reportTitle(report),
    body: issueBody(report, userAgent),
  })
  return `${repo}/issues/new?${query.toString()}`
}

/**
 * A mailto: link with the same details, for people without a GitHub account.
 * Encoded with encodeURIComponent: mail apps show a "+" from form encoding literally.
 */
export function reportEmailUrl(address: string, report: Report, userAgent: string): string {
  const subject = `art-to-psd: ${reportTitle(report)}`
  return (
    `mailto:${address}?subject=${encodeURIComponent(subject)}` +
    `&body=${encodeURIComponent(emailBody(report, userAgent))}`
  )
}
