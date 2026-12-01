// Check the converter against real artwork that can't be committed:
//   npm run verify:folder -- ~/Downloads
// Converts every .art in the folder (skipping "name (1).art" browser copies)
// and decodes each PSD with ag-psd: every layer must equal its source pixels,
// and every text layer must read back as editable text with the same words.

import { openAsBlob } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { convert } from '../src/convert'
import { readArt, readLayerPixels } from '../src/art/reader'
import type { ArtLayer } from '../src/art/layout'
import { decodePsd, type DecodedLayer } from '../tests/support/read-psd'

const DUPLICATE = / \(\d+\)\.art$/i

function textProblem(layer: ArtLayer, got: DecodedLayer | undefined): string | undefined {
  if (layer.text && got?.text?.text !== layer.text.text) return 'editable text missing or different'
  if (!layer.text && got?.text) return 'unexpected text'
  return shadowProblem(layer, got)
}

function shadowProblem(layer: ArtLayer, got: DecodedLayer | undefined): string | undefined {
  const shadow = got?.effects?.dropShadow?.[0]
  if (layer.text?.shadow && shadow?.enabled !== false) return 'switched-off shadow missing'
  if (!layer.text?.shadow && got?.effects) return 'unexpected effects'
  return undefined
}

async function check(path: string): Promise<string[]> {
  const blob = await openAsBlob(path)
  const doc = await readArt(blob)
  const { psd } = await convert(blob)
  const decoded = decodePsd(new Uint8Array(await psd.arrayBuffer()))
  const problems: string[] = []
  if (decoded.layers.length !== doc.layers.length) problems.push('layer count differs')
  for (const [i, layer] of doc.layers.entries()) {
    const got = decoded.layers[i]
    const want = await readLayerPixels(blob, layer)
    if (got?.name !== layer.name) problems.push(`layer ${i + 1}: name differs`)
    if (got?.hidden !== !layer.visible) problems.push(`layer ${i + 1}: visibility differs`)
    const text = textProblem(layer, got)
    if (text) problems.push(`layer ${i + 1}: ${text}`)
    if (!got || Buffer.compare(Buffer.from(got.rgba), Buffer.from(want)) !== 0) {
      problems.push(`layer ${i + 1} (${layer.name.slice(0, 30)}): pixels differ`)
    }
  }
  return problems
}

const folder = process.argv[2]
if (!folder) {
  console.error('Usage: npm run verify:folder -- <folder>')
  process.exit(2)
}
const files = (await readdir(folder))
  .filter((f) => f.toLowerCase().endsWith('.art') && !DUPLICATE.test(f))
  .sort()
let failed = 0
for (const [n, file] of files.entries()) {
  let problems: string[]
  try {
    problems = await check(join(folder, file))
  } catch (error) {
    problems = [error instanceof Error ? error.message : String(error)]
  }
  if (problems.length) failed++
  process.stdout.write(
    `[${n + 1}/${files.length}] ${problems.length ? 'FAIL' : 'ok'} ${file} ${problems.join('; ')}\n`,
  )
}
process.stdout.write(`\n${files.length - failed} passed, ${failed} failed\n`)
process.exit(failed ? 1 : 0)
