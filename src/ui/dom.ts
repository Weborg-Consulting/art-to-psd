// The DOM edge: wires the page to the converter. Text comes from ./format.

import { convert, type ConversionInfo } from '../convert'
import type { Thumbnail } from '../core/thumbnail'
import { hasAllowedExtension } from '../art/filetype'
import { KOFI_URL, REPO_URL, REPORT_EMAIL } from './config'
import {
  ARTSTUDIO_NOT_SUPPORTED,
  convertingStatus,
  downloadAllState,
  failureStatus,
  psdFileName,
  readyStatus,
  reportEmailUrl,
  wrongTypeStatus,
  reportUrl,
  warnedStatus,
  type Report,
} from './format'

interface Row {
  file: File
  item: HTMLLIElement
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

/** "Email it to us" and "Report on GitHub", with the report details prefilled. */
function reportLinks(report: Report, className: string): HTMLAnchorElement[] {
  // Email first: most artists have no GitHub account.
  return [
    el('a', {
      className,
      href: reportEmailUrl(REPORT_EMAIL, report, navigator.userAgent),
      textContent: 'Email it to us',
    }),
    el('a', {
      className,
      href: reportUrl(REPO_URL, report, navigator.userAgent),
      target: '_blank',
      rel: 'noopener',
      textContent: 'Report on GitHub',
    }),
  ]
}

// Static, trusted markup for the two button icons; aria-hidden, as the words
// beside them carry the meaning.
const ICON_DOWNLOAD =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>'
const ICON_DONE =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'

function setLabel(a: HTMLAnchorElement, icon: string, text: string): void {
  const glyph = el('span', { className: 'icon' })
  glyph.innerHTML = icon
  a.replaceChildren(glyph, el('span', { textContent: text }))
}

/** Once tapped, the button says so, and stays tappable to download again. */
function markDownloaded(a: HTMLAnchorElement): void {
  a.dataset.downloaded = 'true'
  a.classList.add('done')
  a.title = 'Download again'
  setLabel(a, ICON_DONE, 'Downloaded')
  // On a phone the download is easy to lose; say where it went, once.
  const hint = document.querySelector<HTMLElement>('#download-hint')
  if (hint) hint.hidden = false
}

function downloadLink(file: File, psd: Blob, label: string): HTMLAnchorElement {
  const a = el('a', {
    className: 'btn small download',
    href: URL.createObjectURL(psd),
    download: psdFileName(file.name),
  })
  setLabel(a, ICON_DOWNLOAD, label)
  a.addEventListener('click', () => {
    markDownloaded(a)
  })
  return a
}

function newRow(file: File): Row {
  const item = el(
    'li',
    { className: 'file' },
    el('div', { className: 'top' }, el('span', { className: 'name', textContent: file.name })),
    el('p', { className: 'status', role: 'status', textContent: 'Waiting…' }),
    el('progress', { max: 1, value: 0 }),
  )
  item.setAttribute('aria-label', file.name)
  return { file, item }
}

/** The converted picture, small, at the start of the row. */
function showPreview(row: Row, preview: Thumbnail): void {
  const canvas = el('canvas', {
    className: 'preview',
    width: preview.width,
    height: preview.height,
  })
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `Preview of ${row.file.name}`)
  const pixels = new ImageData(preview.width, preview.height)
  pixels.data.set(preview.rgba)
  canvas.getContext('2d')?.putImageData(pixels, 0, 0)
  row.item.querySelector('.top')?.prepend(canvas)
}

function showReady(row: Row, psd: Blob, info: ConversionInfo): void {
  const status = row.item.querySelector('.status')
  if (status) {
    status.textContent = readyStatus(info, psd.size)
    status.classList.add('ok')
  }
  row.item.querySelector('.top')?.append(downloadLink(row.file, psd, 'Download PSD'))
  const links = reportLinks({ kind: 'looks-wrong', info }, 'textlink')
  row.item.append(
    el(
      'p',
      { className: 'looks-wrong' },
      'Does something look wrong? ',
      links[0] ?? '',
      ' or ',
      links[1] ?? '',
    ),
  )
}

function showWarned(row: Row, psd: Blob, info: ConversionInfo): void {
  const status = row.item.querySelector('.status')
  if (status) {
    status.textContent = warnedStatus(info, psd.size)
    status.classList.add('warn')
  }
  const save = downloadLink(row.file, psd, 'Download anyway')
  save.dataset.warned = 'true'
  const list = el('ul', {}, ...info.warnings.map((w) => el('li', { textContent: w })))
  const advice = el('p', {
    textContent:
      "Check the PSD. If something's off, send us the file and we'll work on supporting it.",
  })
  const reports = reportLinks({ kind: 'warning', info }, 'btn quiet small')
  const actions = el('div', { className: 'row' }, save, ...reports)
  row.item.append(el('div', { className: 'warnbox', role: 'group' }, list, advice, actions))
}

function showFailed(row: Row, error: unknown): void {
  const status = row.item.querySelector('.status')
  if (status) {
    const message = failureStatus(error, row.file.name)
    status.textContent = message
    // An unsupported .artstudio file is an invitation, not an error.
    status.classList.add(message === ARTSTUDIO_NOT_SUPPORTED ? 'warn' : 'err')
  }
  // Rejected files (wrong type, executables) get no report links: nobody should
  // be prompted to send one in.
  if (error instanceof Error && error.name === 'RejectedFileError') return
  const message = error instanceof Error ? error.message : String(error)
  row.item.append(
    el('div', { className: 'row' }, ...reportLinks({ kind: 'error', message }, 'btn quiet small')),
  )
  console.error(row.file.name, error)
}

/** Refuse a file by its name alone; its contents are never read. */
function rejectRow(row: Row): void {
  const status = row.item.querySelector('.status')
  if (status) {
    status.textContent = wrongTypeStatus(row.file.name)
    status.classList.add('err')
  }
  row.item.querySelector('progress')?.remove()
}

/** Convert one file; true when a PSD was produced (with or without warnings). */
async function convertRow(row: Row): Promise<boolean> {
  const progress = row.item.querySelector('progress')
  const status = row.item.querySelector('.status')
  if (status) status.textContent = 'Converting…'
  try {
    const { psd, info, preview } = await convert(row.file, {
      onProgress: (p) => {
        if (progress) progress.value = p.fraction
        if (status) status.textContent = convertingStatus(p.layersDone, p.layers)
      },
    })
    showPreview(row, preview)
    if (info.warnings.length) showWarned(row, psd, info)
    else showReady(row, psd, info)
    return true
  } catch (error) {
    showFailed(row, error)
    return false
  } finally {
    progress?.remove()
  }
}

/** Keep "Download all" in step with the list: its count, and what it skips. */
function refreshDownloadAll(list: HTMLElement, button: HTMLButtonElement, note: HTMLElement): void {
  const ready = list.querySelectorAll('a[download]:not([data-warned])').length
  const warned = list.querySelectorAll('a[download][data-warned]').length
  const state = downloadAllState(ready, warned)
  button.textContent = state.label
  button.disabled = state.disabled
  note.textContent = state.note
  note.hidden = state.note === ''
}

function wireDrop(drop: HTMLElement, add: (files: Iterable<File>) => void): void {
  drop.addEventListener('dragover', (e) => {
    e.preventDefault()
    drop.classList.add('over')
  })
  drop.addEventListener('dragleave', () => {
    drop.classList.remove('over')
  })
  drop.addEventListener('drop', (e) => {
    e.preventDefault()
    drop.classList.remove('over')
    add(e.dataTransfer?.files ?? [])
  })
}

export function mountApp(): void {
  const picker = document.querySelector<HTMLInputElement>('#picker')
  const drop = document.querySelector<HTMLElement>('#drop')
  const list = document.querySelector<HTMLUListElement>('#files')
  const actions = document.querySelector<HTMLElement>('#actions')
  const tip = document.querySelector<HTMLElement>('#tip')
  const downloadAll = document.querySelector<HTMLButtonElement>('#download-all')
  const downloadAllNote = document.querySelector<HTMLElement>('#download-all-note')
  if (!picker || !drop || !list || !actions || !tip || !downloadAll || !downloadAllNote) {
    throw new Error('Page markup is missing')
  }
  const refresh = (): void => {
    refreshDownloadAll(list, downloadAll, downloadAllNote)
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('#tip-link, #footer-tip')) {
    link.href = KOFI_URL
  }

  const queue: Row[] = []
  let running = false
  const run = async (): Promise<void> => {
    if (running) return
    running = true
    for (let row = queue.shift(); row; row = queue.shift()) {
      // Ask for a coffee only once something has actually been rescued.
      if (await convertRow(row)) tip.hidden = false
      refresh()
    }
    running = false
  }
  const add = (files: Iterable<File>): void => {
    for (const file of files) {
      const row = newRow(file)
      list.append(row.item)
      if (hasAllowedExtension(file.name)) {
        queue.push(row)
      } else {
        rejectRow(row)
      }
    }
    actions.hidden = list.children.length === 0
    refresh()
    void run()
  }

  picker.addEventListener('change', () => {
    add(picker.files ?? [])
    picker.value = ''
  })
  wireDrop(drop, add)

  downloadAll.addEventListener('click', () => {
    // Files with warnings are left for the person to check one by one.
    list.querySelectorAll<HTMLAnchorElement>('a[download]:not([data-warned])').forEach((a) => {
      a.click()
    })
  })
  document.querySelector('#clear')?.addEventListener('click', () => {
    list.querySelectorAll<HTMLAnchorElement>('a[download]').forEach((a) => {
      URL.revokeObjectURL(a.href)
    })
    queue.length = 0
    list.replaceChildren()
    actions.hidden = true
    tip.hidden = true
    refresh()
  })
  document.querySelector('#source')?.setAttribute('href', `${REPO_URL}/issues/new`)
  document.querySelector('#footer-email')?.setAttribute('href', `mailto:${REPORT_EMAIL}`)
}
