import { warnedArt } from '../tests/fixtures/art-builder'
import { sharedFiles, stubShareSheet } from './support/share-sheet'
import { expect, test } from './support/test'

const PSD_TYPE = 'image/vnd.adobe.photoshop'

test.describe('saving through the share sheet on iPhone and iPad', () => {
  test('Save to… hands the PSD to the share sheet', async ({ page, converter, artFile }) => {
    await stubShareSheet(page, { takesPsd: true })
    await converter.goto()
    await converter.choose([await artFile('page18.art')])
    const row = converter.row('page18.art')

    await row.saveTo.click()

    await expect.poll(() => sharedFiles(page)).toHaveLength(1)
    const [files] = await sharedFiles(page)
    expect(files).toEqual([{ name: 'page18.psd', size: expect.any(Number), type: PSD_TYPE }])
    expect(files?.[0]?.size).toBeGreaterThan(1000)
    await expect(converter.shareProblem).toBeHidden()
  })

  test('Save all to… shares every clean file at once, leaving warned ones out', async ({
    page,
    converter,
    artFile,
  }) => {
    await stubShareSheet(page, { takesPsd: true })
    await converter.goto()
    await converter.choose([
      await artFile('a.art'),
      await artFile('masked.art', warnedArt()),
      await artFile('b.art'),
    ])
    await expect(converter.saveAll).toHaveText('Save all to… (2)')
    await expect(converter.row('masked.art').saveTo).toBeVisible()

    await converter.saveAll.click()

    await expect.poll(() => sharedFiles(page)).toHaveLength(1)
    const [files] = await sharedFiles(page)
    expect(files?.map((f) => f.name)).toEqual(['a.psd', 'b.psd'])
  })

  test('closing the share sheet says nothing', async ({ page, converter, artFile }) => {
    await stubShareSheet(page, { takesPsd: true, outcome: 'closed' })
    await converter.goto()
    await converter.choose([await artFile('page18.art')])
    await converter.row('page18.art').saveTo.click()
    await expect.poll(() => sharedFiles(page)).toHaveLength(1)
    await expect(converter.shareProblem).toBeHidden()
  })

  test('a share sheet that fails points to Download PSD', async ({ page, converter, artFile }) => {
    await stubShareSheet(page, { takesPsd: true, outcome: 'failed' })
    await converter.goto()
    await converter.choose([await artFile('page18.art')])
    await converter.row('page18.art').saveTo.click()
    await expect(converter.shareProblem).toHaveText(
      /^Couldn't open the share sheet\. Use Download PSD/,
    )
  })

  test('no Save to… where the share sheet would not take a PSD', async ({
    page,
    converter,
    artFile,
  }) => {
    await stubShareSheet(page, { takesPsd: false })
    await converter.goto()
    await converter.choose([await artFile('page18.art')])
    const row = converter.row('page18.art')
    await expect(row.downloadPsd).toBeVisible()
    await expect(row.saveTo).toHaveCount(0)
    await expect(converter.saveAll).toBeHidden()
  })
})
