import { readFile } from 'node:fs/promises'
import { layerPixels, sampleArt, warnedArt } from '../tests/fixtures/art-builder'
import { expectedComposite } from '../tests/fixtures/expected'
import { decodePsd } from '../tests/support/read-psd'
import { NOT_ART, PROGRAM, blendWarning } from '../src/art/messages'
import { expect, test } from './support/test'

test.describe('converting a file', () => {
  test('offers a PSD with every layer intact', async ({ converter, artFile }) => {
    await converter.choose([await artFile('page18.art')])
    const row = converter.row('page18.art')

    await expect(row.status).toHaveText('Ready: 4 layers (1 hidden, 1 text), 64×48, 0.0 MB')
    await expect(row.downloadPsd).toHaveAttribute('download', 'page18.psd')

    const download = await row.download(row.downloadPsd)
    expect(download.suggestedFilename()).toBe('page18.psd')
    const psd = decodePsd(new Uint8Array(await readFile(await download.path())))
    const art = sampleArt()
    expect(psd.layers.map((l) => l.name)).toEqual(art.layers.map((l) => l.name))
    expect(psd.layers.map((l) => l.hidden)).toEqual([false, false, false, true])
    expect(psd.layers[1]?.rgba).toEqual(art.layers[1] && layerPixels(art.layers[1]))
  })

  test('shows a preview of the converted picture', async ({ converter, artFile }) => {
    await converter.choose([await artFile('page18.art')])
    const row = converter.row('page18.art')
    await expect(row.preview).toHaveAccessibleName('Preview of page18.art')
    await expect(row.preview).toHaveJSProperty('width', 64)
    await expect(row.preview).toHaveJSProperty('height', 48)
    // A pixel inside the gradient layer, as the flattened image has it.
    const at = 20 * 64 + 30
    const want = [...expectedComposite(sampleArt()).subarray(at * 3, at * 3 + 3), 255]
    const got = await row.preview.evaluate((canvas: HTMLCanvasElement) => [
      ...(canvas.getContext('2d')?.getImageData(30, 20, 1, 1).data ?? []),
    ])
    expect(got).toEqual(want)
  })

  test('converts several files in the order they were chosen', async ({ converter, artFile }) => {
    await converter.choose([await artFile('a.art'), await artFile('b.art')])
    await expect(converter.fileList.getByRole('listitem')).toHaveCount(2)
    await expect(converter.row('a.art').downloadPsd).toBeVisible()
    await expect(converter.row('b.art').downloadPsd).toBeVisible()
  })

  test('never sends anything over the network', async ({
    converter,
    artFile,
    requestsAfterLoad,
  }) => {
    await converter.choose([await artFile('private.art')])
    const row = converter.row('private.art')
    await expect(row.downloadPsd).toBeVisible()
    await row.download(row.downloadPsd)
    expect(requestsAfterLoad.filter((url) => !url.startsWith('blob:'))).toEqual([])
  })
})

test.describe('files the converter cannot fully reproduce', () => {
  test('converts with warnings and asks before saving', async ({ converter, artFile }) => {
    await converter.choose([await artFile('masked.art', warnedArt())])
    const row = converter.row('masked.art')

    await expect(row.status).toHaveText(/^Converted with 2 warnings: 4 layers/)
    await expect(row.warnings).toHaveText([
      'The file has 1 layer mask. Masks are not carried over yet, so masked areas will show.',
      blendWarning('Background'),
    ])
    await expect(row.downloadPsd).toHaveCount(0)
    await expect(row.downloadAnyway).toHaveAttribute('download', 'masked.psd')
    await expect(row.reportOnGitHub).toHaveAttribute(
      'href',
      /github\.com\/Weborg-Consulting\/art-to-psd\/issues\/new\?title=File\+converted\+with\+warnings/,
    )
    await expect(row.emailReport).toHaveAttribute(
      'href',
      /^mailto:arthur@weborg\.consulting\?subject=art-to-psd%3A%20File%20converted%20with%20warnings/,
    )
  })

  test('Download all leaves files with warnings for the person to check', async ({
    converter,
    artFile,
    page,
  }) => {
    await converter.choose([await artFile('clean.art'), await artFile('warned.art', warnedArt())])
    await expect(converter.row('clean.art').downloadPsd).toBeVisible()
    await expect(converter.row('warned.art').downloadAnyway).toBeVisible()

    const downloads: string[] = []
    page.on('download', (d) => downloads.push(d.suggestedFilename()))
    await expect(converter.downloadAll).toHaveText('Download all (1)')
    await expect(converter.downloadAllNote).toHaveText(
      '1 with warnings is left for you to check and download one by one.',
    )
    const [first] = await Promise.all([
      page.waitForEvent('download'),
      converter.downloadAll.click(),
    ])
    expect(first.suggestedFilename()).toBe('clean.psd')
    expect(downloads).toEqual(['clean.psd'])
    await expect(converter.row('clean.art').downloaded).toBeVisible()
    await expect(converter.row('warned.art').downloadAnyway).toBeVisible()
  })
})

test.describe('files that cannot be converted', () => {
  test('explains a file that is not .art and offers a report', async ({ converter, rawFile }) => {
    await converter.choose([
      await rawFile('notes.art', new TextEncoder().encode('This is a text file, not a drawing.')),
    ])
    const row = converter.row('notes.art')
    await expect(row.status).toHaveText(NOT_ART)
    await expect(row.downloadPsd).toHaveCount(0)
    await expect(row.preview).toHaveCount(0)
    await expect(row.reportOnGitHub).toHaveAttribute('href', /title=File\+didn%27t\+convert/)
    await expect(row.emailReport).toHaveAttribute('href', /^mailto:arthur@weborg\.consulting\?/)
  })
})

test.describe('the page', () => {
  test('states the privacy promise and links to the source', async ({ converter }) => {
    await expect(converter.heading).toHaveText(
      'Open your .art drawings in Photoshop, with every layer',
    )
    await expect(converter.privacyNote).toBeVisible()
    await expect(converter.sourceLink).toHaveAttribute(
      'href',
      'https://github.com/Weborg-Consulting/art-to-psd/issues/new',
    )
    await expect(converter.footerEmail).toHaveAttribute('href', 'mailto:arthur@weborg.consulting')
  })

  test('gives links a preview picture and the page an icon', async ({ converter, page }) => {
    const live = 'https://weborg-consulting.github.io/art-to-psd/'
    expect(await converter.meta('og:image')).toBe(`${live}social.png`)
    expect(await converter.meta('og:url')).toBe(live)
    expect(await converter.meta('twitter:card')).toBe('summary_large_image')
    // The files the tags point at are served with the page.
    for (const path of ['social.png', 'apple-touch-icon.png']) {
      const res = await page.request.get(path)
      expect(res.status(), path).toBe(200)
      expect(res.headers()['content-type']).toBe('image/png')
    }
    const icon = await page.request.get(await converter.linkHref('icon'))
    expect(icon.status()).toBe(200)
  })

  test('Clear list removes every file', async ({ converter, artFile }) => {
    await converter.choose([await artFile('one.art')])
    await expect(converter.row('one.art').downloadPsd).toBeVisible()
    await converter.clearList.click()
    await expect(converter.fileList.getByRole('listitem')).toHaveCount(0)
    await expect(converter.downloadAll).toBeHidden()
    await expect(converter.tipCard).toBeHidden()
  })
})

test.describe('supporting the tool', () => {
  const KOFI = 'https://ko-fi.com/weborg'

  test('asks for a coffee only once a file has converted', async ({ converter, artFile }) => {
    await expect(converter.tipCard).toBeHidden()
    await converter.choose([await artFile('rescued.art')])
    await expect(converter.row('rescued.art').downloadPsd).toBeVisible()

    await expect(converter.tipCard).toBeVisible()
    await expect(converter.tipLink).toHaveAttribute('href', KOFI)
    await expect(converter.tipLink).toHaveAttribute('target', '_blank')
    await expect(converter.tipLink).toHaveAttribute('rel', 'noopener')
    await expect(converter.tipCard).toContainText(
      'If it saved you time or gave you peace of mind, a coffee is always appreciated and never expected.',
    )
    // The tip must never compete with Download PSD: it uses the quiet outline style.
    await expect(converter.tipLink).toHaveClass(/\bquiet\b/)
  })

  test('does not ask after a file fails to convert', async ({ converter, rawFile }) => {
    await converter.choose([
      await rawFile('broken.art', new TextEncoder().encode('This is a text file, not a drawing.')),
    ])
    await expect(converter.row('broken.art').reportOnGitHub).toBeVisible()
    await expect(converter.tipCard).toBeHidden()
  })

  test('links to Ko-fi from the footer', async ({ converter }) => {
    await expect(converter.footerTipLink).toHaveAttribute('href', KOFI)
  })
})

test.describe('reporting a file that converted but looks wrong', () => {
  test('offers GitHub and email on every converted file', async ({ converter, artFile }) => {
    await converter.choose([await artFile('clean.art')])
    const row = converter.row('clean.art')
    await expect(row.downloadPsd).toBeVisible()
    await expect(row.looksWrong).toBeVisible()
    await expect(row.reportOnGitHub).toHaveAttribute('href', /title=PSD\+doesn%27t\+look\+right/)
    await expect(row.emailReport).toHaveAttribute(
      'href',
      /^mailto:arthur@weborg\.consulting\?subject=art-to-psd%3A%20PSD%20doesn't%20look%20right/,
    )
  })
})

test.describe('files the page refuses', () => {
  test('rejects anything not .art or .artstudio without reading it', async ({
    converter,
    rawFile,
  }) => {
    await converter.choose([await rawFile('setup.exe', new Uint8Array([0x4d, 0x5a]))])
    const row = converter.row('setup.exe')
    await expect(row.status).toHaveText(
      'Skipped: only .art and .artstudio drawings can be converted (this one is .exe).',
    )
    await expect(row.reportOnGitHub).toHaveCount(0)
    await expect(row.emailReport).toHaveCount(0)
    await expect(converter.tipCard).toBeHidden()
  })

  test('rejects a program renamed to .art and asks for no report', async ({
    converter,
    rawFile,
  }) => {
    await converter.choose([
      await rawFile('innocent.art', new TextEncoder().encode('#!/bin/sh\necho hi\n')),
    ])
    const row = converter.row('innocent.art')
    await expect(row.status).toHaveText(`Skipped: ${PROGRAM}`)
    await expect(row.reportOnGitHub).toHaveCount(0)
    await expect(row.emailReport).toHaveCount(0)
  })

  test('welcomes a .artstudio file it cannot read, with ways to send it in', async ({
    converter,
    rawFile,
  }) => {
    await converter.choose([
      await rawFile(
        'Comic.artstudio',
        new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      ),
    ])
    const row = converter.row('Comic.artstudio')
    await expect(row.status).toHaveText(
      "Artstudio Pro (.artstudio) files aren't supported yet. If you'd like them to be, send one in and we'll take a look.",
    )
    await expect(row.reportOnGitHub).toBeVisible()
    await expect(row.emailReport).toBeVisible()
  })

  test('accepts a .artstudio file and names the PSD after it', async ({ converter, artFile }) => {
    await converter.choose([await artFile('Drawing.artstudio')])
    await expect(converter.row('Drawing.artstudio').downloadPsd).toHaveAttribute(
      'download',
      'Drawing.psd',
    )
  })
})

test.describe('download states', () => {
  test('a downloaded file says so and can be downloaded again', async ({ converter, artFile }) => {
    await converter.choose([await artFile('page18.art')])
    const row = converter.row('page18.art')
    await row.download(row.downloadPsd)
    await expect(row.downloaded).toBeVisible()
    await expect(row.downloaded).toHaveAttribute('title', 'Download again')
    const again = await row.download(row.downloaded)
    expect(again.suggestedFilename()).toBe('page18.psd')
  })

  test('Download all is unavailable until a clean file is ready', async ({
    converter,
    artFile,
  }) => {
    await converter.choose([await artFile('warned.art', warnedArt())])
    await expect(converter.row('warned.art').downloadAnyway).toBeVisible()
    await expect(converter.downloadAll).toBeDisabled()
    await expect(converter.downloadAll).toHaveText('Download all')
  })
})

test.describe('helping people find their download', () => {
  test('says where downloads go after the first one', async ({ converter, artFile, page }) => {
    const hint = page.getByText('On iPhone and iPad, downloaded files are in the Files app')
    await converter.choose([await artFile('page18.art')])
    const row = converter.row('page18.art')
    await expect(hint).toBeHidden()
    await row.download(row.downloadPsd)
    await expect(hint).toBeVisible()
  })

  test('lists email before GitHub, since most artists have no GitHub account', async ({
    converter,
    artFile,
  }) => {
    await converter.choose([await artFile('clean.art')])
    const links = converter.row('clean.art').root.getByRole('link')
    await expect(links).toHaveText(['Download PSD', 'Email it to us', 'Report on GitHub'])
  })

  test('says the page is not affiliated with ArtStudio', async ({ converter }) => {
    await expect(
      converter.page.getByText('Not affiliated with ArtStudio or its makers.'),
    ).toBeVisible()
  })
})
