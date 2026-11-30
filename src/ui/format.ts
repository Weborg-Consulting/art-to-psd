// Pure text and URL builders for the page. No DOM access, so every message the
// person sees is unit-tested.

import type { ConversionInfo } from '../convert'

export function psdFileName(artName: string): string {
  return artName.replace(/\.art$/i, '') + '.psd'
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

/** The message for a failed conversion, by error type. */
export function failureStatus(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'UnsupportedError') return `Can't convert: ${error.message}`
    if (error.name === 'ArtError') return error.message
    return `Something went wrong: ${error.message}`
  }
  return `Something went wrong: ${String(error)}`
}

export type Report = { kind: 'warning'; info: ConversionInfo } | { kind: 'error'; message: string }

function reportBody(report: Report, userAgent: string): string {
  const lines = ['**What happened**', '']
  if (report.kind === 'error') {
    lines.push(`Conversion failed: \`${report.message}\``)
  } else {
    const { info } = report
    lines.push('Converted with warnings:', ...info.warnings.map((w) => `- ${w}`), '')
    lines.push(
      `Layers: ${info.layers}, size ${info.width}×${info.height}, ` +
        `blend modes: ${info.blendModes.join(', ')}, masks: ${info.masks}`,
    )
  }
  lines.push(
    '',
    '**What looks wrong in the PSD?**',
    '',
    '',
    '**The file**',
    "If you're happy to share it, attach the .art file (zip it first; GitHub allows up to 25 MB) or paste a link to it. It helps a lot.",
    '',
    `<sub>Browser: ${userAgent}</sub>`,
  )
  return lines.join('\n')
}

/**
 * A new-issue URL with the details prefilled. Holds only technical details;
 * the person reads it before posting and chooses whether to attach the file.
 */
export function reportUrl(repo: string, report: Report, userAgent: string): string {
  const title = report.kind === 'error' ? "File didn't convert" : 'File converted with warnings'
  const query = new URLSearchParams({ title, body: reportBody(report, userAgent) })
  return `${repo}/issues/new?${query.toString()}`
}
