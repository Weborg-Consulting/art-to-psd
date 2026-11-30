import { writeFile } from 'node:fs/promises'
import { test as base } from '@playwright/test'
import { buildArt, sampleArt, type FixtureArt } from '../../tests/fixtures/art-builder'
import { ConverterPage } from '../pages/converter-page'

interface Fixtures {
  converter: ConverterPage
  /** Write a synthetic .art file into this test's output folder; returns its path. */
  artFile: (name: string, art?: FixtureArt) => Promise<string>
  /** Write arbitrary bytes as a file; returns its path. */
  rawFile: (name: string, bytes: Uint8Array) => Promise<string>
  /** URLs requested after the page finished loading. */
  requestsAfterLoad: string[]
}

export const test = base.extend<Fixtures>({
  converter: async ({ page }, use) => {
    const converter = new ConverterPage(page)
    await converter.goto()
    await use(converter)
  },
  artFile: async ({}, use, testInfo) => {
    await use(async (name, art = sampleArt()) => {
      const path = testInfo.outputPath(name)
      await writeFile(path, buildArt(art))
      return path
    })
  },
  rawFile: async ({}, use, testInfo) => {
    await use(async (name, bytes) => {
      const path = testInfo.outputPath(name)
      await writeFile(path, bytes)
      return path
    })
  },
  // Depends on converter, so the page has finished loading (goto waits for the
  // load event) before recording starts.
  requestsAfterLoad: async ({ page, converter: _loaded }, use) => {
    const urls: string[] = []
    page.on('request', (r) => urls.push(r.url()))
    await use(urls)
  },
})

export { expect } from '@playwright/test'
