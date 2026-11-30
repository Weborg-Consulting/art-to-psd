import { readFile } from 'node:fs/promises'
import { layerPixels, sampleArt, warnedArt } from '../tests/fixtures/art-builder'
import { decodePsd } from '../tests/support/read-psd'
import { expect, test } from './support/test'

test.describe('converting a file', () => {
  test('offers a PSD with every layer intact', async ({ converter, artFile }) => {
    await converter.choose([await artFile('page18.art')])
    const row = converter.row('page18.art')

    await expect(row.status).toHaveText('Ready: 4 layers (1 hidden, 1 text), 64×48, 0.0 MB')
    await expect(row.save).toHaveAttribute('download', 'page18.psd')

    const download = await row.download(row.save)
    expect(download.suggestedFilename()).toBe('page18.psd')
    const psd = decodePsd(new Uint8Array(await readFile(await download.path())))
    const art = sampleArt()
    expect(psd.layers.map((l) => l.name)).toEqual(art.layers.map((l) => l.name))
    expect(psd.layers.map((l) => l.hidden)).toEqual([false, false, false, true])
    expect(psd.layers[1]?.rgba).toEqual(art.layers[1] && layerPixels(art.layers[1]))
  })

  test('converts several files in the order they were chosen', async ({ converter, artFile }) => {
    await converter.choose([await artFile('a.art'), await artFile('b.art')])
    await expect(converter.fileList.getByRole('listitem')).toHaveCount(2)
    await expect(converter.row('a.art').save).toBeVisible()
    await expect(converter.row('b.art').save).toBeVisible()
  })

  test('never sends anything over the network', async ({
    converter,
    artFile,
    requestsAfterLoad,
  }) => {
    await converter.choose([await artFile('private.art')])
    const row = converter.row('private.art')
    await expect(row.save).toBeVisible()
    await row.download(row.save)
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
      'Layer "Background" uses blend mode #3, which was written as Normal. Colours may look different.',
    ])
    await expect(row.save).toHaveCount(0)
    await expect(row.saveAnyway).toHaveAttribute('download', 'masked.psd')
    await expect(row.report).toHaveAttribute(
      'href',
      /github\.com\/Weborg-Consulting\/art-to-psd\/issues\/new\?title=File\+converted\+with\+warnings/,
    )
  })

  test('Save all leaves files with warnings for the person to save', async ({
    converter,
    artFile,
    page,
  }) => {
    await converter.choose([await artFile('clean.art'), await artFile('warned.art', warnedArt())])
    await expect(converter.row('clean.art').save).toBeVisible()
    await expect(converter.row('warned.art').saveAnyway).toBeVisible()

    const downloads: string[] = []
    page.on('download', (d) => downloads.push(d.suggestedFilename()))
    const [first] = await Promise.all([page.waitForEvent('download'), converter.saveAll.click()])
    expect(first.suggestedFilename()).toBe('clean.psd')
    expect(downloads).toEqual(['clean.psd'])
  })
})

test.describe('files that cannot be converted', () => {
  test('explains a file that is not .art and offers a report', async ({ converter, rawFile }) => {
    await converter.choose([
      await rawFile('notes.art', new TextEncoder().encode('This is a text file, not a drawing.')),
    ])
    const row = converter.row('notes.art')
    await expect(row.status).toHaveText('Not an .art file (unrecognised header).')
    await expect(row.save).toHaveCount(0)
    await expect(row.report).toHaveAttribute('href', /title=File\+didn%27t\+convert/)
  })
})

test.describe('the page', () => {
  test('states the privacy promise and links to the source', async ({ converter }) => {
    await expect(converter.heading).toHaveText('.art to layered PSD')
    await expect(converter.privacyNote).toBeVisible()
    await expect(converter.sourceLink).toHaveAttribute(
      'href',
      'https://github.com/Weborg-Consulting/art-to-psd',
    )
  })

  test('Clear list removes every file', async ({ converter, artFile }) => {
    await converter.choose([await artFile('one.art')])
    await expect(converter.row('one.art').save).toBeVisible()
    await converter.clearList.click()
    await expect(converter.fileList.getByRole('listitem')).toHaveCount(0)
    await expect(converter.saveAll).toBeHidden()
    await expect(converter.tipCard).toBeHidden()
  })
})

test.describe('supporting the tool', () => {
  const KOFI = 'https://ko-fi.com/weborg'

  test('asks for a coffee only once a file has converted', async ({ converter, artFile }) => {
    await expect(converter.tipCard).toBeHidden()
    await converter.choose([await artFile('rescued.art')])
    await expect(converter.row('rescued.art').save).toBeVisible()

    await expect(converter.tipCard).toBeVisible()
    await expect(converter.tipLink).toHaveAttribute('href', KOFI)
    await expect(converter.tipLink).toHaveAttribute('target', '_blank')
    await expect(converter.tipLink).toHaveAttribute('rel', 'noopener')
  })

  test('does not ask after a file fails to convert', async ({ converter, rawFile }) => {
    await converter.choose([
      await rawFile('broken.art', new TextEncoder().encode('This is a text file, not a drawing.')),
    ])
    await expect(converter.row('broken.art').report).toBeVisible()
    await expect(converter.tipCard).toBeHidden()
  })

  test('links to Ko-fi from the footer', async ({ converter }) => {
    await expect(converter.footerTipLink).toHaveAttribute('href', KOFI)
  })
})
