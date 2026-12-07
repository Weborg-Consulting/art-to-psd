import type { Page } from '@playwright/test'

/** What the stand-in share sheet does when it opens. */
export type ShareOutcome = 'shared' | 'closed' | 'failed'

export interface SharedFile {
  name: string
  size: number
  type: string
}

/**
 * Stand in for the operating system's share sheet, which a test browser can't
 * open: a touch screen, a canShare answer, and a share() that records the files
 * it was given. Must run before the page loads.
 */
export async function stubShareSheet(
  page: Page,
  options: { takesPsd: boolean; outcome?: ShareOutcome },
): Promise<void> {
  await page.addInitScript(({ takesPsd, outcome }) => {
    const shared: { name: string; size: number; type: string }[][] = []
    Object.assign(window, { sharedFiles: shared })
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 })
    Object.defineProperty(navigator, 'canShare', { value: () => takesPsd })
    Object.defineProperty(navigator, 'share', {
      value: (data: { files?: File[] }) => {
        shared.push((data.files ?? []).map((f) => ({ name: f.name, size: f.size, type: f.type })))
        if (outcome === 'closed') return Promise.reject(new DOMException('Canceled', 'AbortError'))
        if (outcome === 'failed') return Promise.reject(new DOMException('No', 'NotAllowedError'))
        return Promise.resolve()
      },
    })
  }, options)
}

/** Every share() call so far, each as the files it was given. */
export async function sharedFiles(page: Page): Promise<SharedFile[][]> {
  return page.evaluate(() => (window as unknown as { sharedFiles: SharedFile[][] }).sharedFiles)
}
