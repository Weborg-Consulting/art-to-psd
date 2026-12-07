import type { Download, Locator, Page } from '@playwright/test'

/** One converted (or failed) file in the list. */
export class FileRow {
  readonly status: Locator
  readonly downloadPsd: Locator
  readonly downloadAnyway: Locator
  readonly downloaded: Locator
  readonly reportOnGitHub: Locator
  readonly emailReport: Locator
  readonly looksWrong: Locator
  readonly warnings: Locator
  readonly preview: Locator
  readonly saveTo: Locator

  constructor(readonly root: Locator) {
    this.status = root.getByRole('status')
    this.downloadPsd = root.getByRole('link', { name: 'Download PSD', exact: true })
    this.downloadAnyway = root.getByRole('link', { name: 'Download anyway' })
    this.downloaded = root.getByRole('link', { name: 'Downloaded', exact: true })
    this.reportOnGitHub = root.getByRole('link', { name: 'Report on GitHub' })
    this.emailReport = root.getByRole('link', { name: 'Email it to us' })
    this.looksWrong = root.getByText('Does something look wrong?')
    this.warnings = root.getByRole('group').getByRole('listitem')
    this.preview = root.getByRole('img', { name: /^Preview of / })
    this.saveTo = root.getByRole('button', { name: 'Save to…' })
  }

  /** Click a download link and return the resulting download. */
  async download(link: Locator): Promise<Download> {
    const page = this.root.page()
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()])
    return download
  }
}

/** The converter page: choosing files, the file list and the list actions. */
export class ConverterPage {
  readonly heading: Locator
  readonly privacyNote: Locator
  readonly picker: Locator
  readonly fileList: Locator
  readonly downloadAll: Locator
  readonly downloadAllNote: Locator
  readonly saveAll: Locator
  readonly shareProblem: Locator
  readonly clearList: Locator
  readonly sourceLink: Locator
  readonly tipCard: Locator
  readonly tipLink: Locator
  readonly footerTipLink: Locator
  readonly footerEmail: Locator

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1 })
    this.privacyNote = page.getByText('Your drawings never leave your device.')
    this.picker = page.locator('input[type=file]')
    this.fileList = page.getByRole('list', { name: 'Files' })
    this.downloadAll = page.getByRole('button', { name: /^Download all/ })
    this.saveAll = page.getByRole('button', { name: /^Save all to…/ })
    this.shareProblem = page.getByRole('alert')
    this.downloadAllNote = page.getByRole('status', { name: 'Files left out of Download all' })
    this.clearList = page.getByRole('button', { name: 'Clear list' })
    this.sourceLink = page.getByRole('link', { name: 'report it on GitHub' })
    this.tipCard = page.getByRole('complementary', { name: 'Support this tool' })
    this.tipLink = this.tipCard.getByRole('link', { name: '☕ Ko-fi' })
    this.footerEmail = page.getByRole('link', { name: 'Email arthur@weborg.consulting' })
    this.footerTipLink = page.getByRole('link', { name: '☕ Buy me a coffee', exact: true })
  }

  async goto(): Promise<void> {
    await this.page.goto('./')
  }

  async choose(paths: string[]): Promise<void> {
    await this.picker.setInputFiles(paths)
  }

  /** Content of a <meta> tag in the page head, by its property or name. */
  async meta(key: string): Promise<string | null> {
    return this.page
      .locator(`head meta[property="${key}"], head meta[name="${key}"]`)
      .getAttribute('content')
  }

  /** Address of a <link> in the page head, resolved against the page. */
  async linkHref(rel: string): Promise<string> {
    const href = await this.page.locator(`head link[rel="${rel}"]`).getAttribute('href')
    return new URL(href ?? '', this.page.url()).href
  }

  row(fileName: string): FileRow {
    return new FileRow(this.fileList.getByRole('listitem', { name: fileName, exact: true }))
  }
}
