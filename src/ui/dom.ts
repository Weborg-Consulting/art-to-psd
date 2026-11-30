// The DOM edge: wires the page to the converter. Text comes from ./format.

import { convert, type ConversionInfo } from '../convert'
import { hasAllowedExtension } from '../art/filetype'
import { KOFI_URL, REPO_URL, REPORT_EMAIL } from './config'
import {
  ARTSTUDIO_NOT_SUPPORTED,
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

/** "Report on GitHub" and "Email it to us", with the report details prefilled. */
function reportLinks(report: Report, className: string): HTMLAnchorElement[] {
  return [
    el('a', {
      className,
      href: reportUrl(REPO_URL, report, navigator.userAgent),
      target: '_blank',
      rel: 'noopener',
      textContent: 'Report on GitHub',
    }),
    el('a', {
      className,
      href: reportEmailUrl(REPORT_EMAIL, report, navigator.userAgent),
      textContent: 'Email it to us',
    }),
  ]
}

function saveLink(file: File, psd: Blob, label: string): HTMLAnchorElement {
  return el('a', {
    className: 'btn small',
    href: URL.createObjectURL(psd),
    download: psdFileName(file.name),
    textContent: label,
  })
}

function newRow(file: File): Row {
  const item = el(
    'li',
    { className: 'file' },
    el('div', { className: 'top' }, el('span', { className: 'name', textContent: file.name })),
    el('p', { className: 'status', role: 'status', textContent: 'Waiting' }),
    el('progress', { max: 1, value: 0 }),
  )
  item.setAttribute('aria-label', file.name)
  return { file, item }
}

function showReady(row: Row, psd: Blob, info: ConversionInfo): void {
  const status = row.item.querySelector('.status')
  if (status) {
    status.textContent = readyStatus(info, psd.size)
    status.classList.add('ok')
  }
  row.item.querySelector('.top')?.append(saveLink(row.file, psd, 'Save'))
  const links = reportLinks({ kind: 'looks-wrong', info }, 'textlink')
  row.item.append(
    el(
      'p',
      { className: 'looks-wrong' },
      'Something look wrong? ',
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
  const save = saveLink(row.file, psd, 'Save anyway')
  save.dataset.warned = 'true'
  const list = el('ul', {}, ...info.warnings.map((w) => el('li', { textContent: w })))
  const advice = el('p', {
    textContent:
      "Open the PSD to check it. If it isn't right, please report it so the converter can learn this file's features.",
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
    const { psd, info } = await convert(row.file, {
      onProgress: (f) => {
        if (progress) progress.value = f
      },
    })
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

export function mountApp(): void {
  const picker = document.querySelector<HTMLInputElement>('#picker')
  const drop = document.querySelector<HTMLElement>('#drop')
  const list = document.querySelector<HTMLUListElement>('#files')
  const actions = document.querySelector<HTMLElement>('#actions')
  const tip = document.querySelector<HTMLElement>('#tip')
  if (!picker || !drop || !list || !actions || !tip) throw new Error('Page markup is missing')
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
    void run()
  }

  picker.addEventListener('change', () => {
    add(picker.files ?? [])
    picker.value = ''
  })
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

  document.querySelector('#save-all')?.addEventListener('click', () => {
    // Files with warnings are left for the person to save one by one.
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
  })
  document.querySelector('#source')?.setAttribute('href', `${REPO_URL}/issues/new`)
  document.querySelector('#footer-email')?.setAttribute('href', `mailto:${REPORT_EMAIL}`)
}
