// Signatures. The letters and signatures are made up by lab/pdf_proof/signatures.py.
import { beforeAll, expect, test } from 'vitest'
import { loadPdfium, loadReader, read } from '../../scripts/files.ts'
import { signatureAreas } from '../app/edits.ts'
import { Engine } from './engine.ts'
import { hintsIn } from './ink.ts'
import type { Model } from './model.ts'
import { rawParts } from './raw.ts'

let engine: Engine
// Without the language model: signatures do not need it.
beforeAll(async () => { engine = new Engine(await loadPdfium(), Promise.resolve({ find: async () => [] } as unknown as Model), loadReader()) })

const FOLDER = '.tmp/proof/signatures/'
const truth = () => JSON.parse(read(FOLDER + 'signatures.json').toString('utf8')) as Record<string, (number[] | null)[]>
const pictures = async (file: Uint8Array) => { let n = 0; for await (const part of rawParts(file)) n += part.split(/\/Subtype\s*\/Image/).length - 1; return n }

test.each(['drawn-0', 'pasted-0'])('%s: signatures are found, deleted, and the page stays text', async (name) => {
  const file = read(`${FOLDER}signatures-${name}.pdf`), signed = truth()[name].flatMap((t, page) => (t ? [page] : []))
  engine.open(file)
  const { findings } = await engine.find(), found = findings.filter((f) => f.kind === 'SIGN')
  expect([...new Set(found.map((f) => f.places[0].page))]).toEqual(signed)
  const { file: clean, report } = await engine.clean([], signatureAreas(found))
  expect(report).toMatchObject({ ok: true, leaks: [], pictures: [] })
  // The picture itself is gone from the file, not only covered.
  if (name === 'pasted-0') { expect(await pictures(file)).toBeGreaterThanOrEqual(signed.length); expect(await pictures(clean)).toBe(0) }
  engine.open(clean)
  expect((await engine.find()).findings.filter((f) => f.kind === 'SIGN')).toEqual([])
  expect(engine.search('Lindenstraße 48')).toHaveLength(20)
}, 60_000)

test('a signature that is switched off stays', async () => {
  engine.open(read(FOLDER + 'signatures-pasted-0.pdf'))
  const { file } = await engine.clean([], [])
  expect(await pictures(file)).toBeGreaterThan(0)
}, 60_000)

test('closing lines and labels show where to look, sentences do not', () => {
  const hints = (text: string) => hintsIn(text).filter((h) => !h.torn).map((h) => text.slice(h.start, h.end))
  expect(hints('Ende.\nMit freundlichen Grüßen\n\nSabine Kruse')).toEqual(['Mit freundlichen Grüßen'])
  expect(hints('Mit besten Grüssen aus Leipzig')).toEqual(['Mit besten Grüssen'])
  expect(hints('Yours sincerely,\nHelen')).toEqual(['Yours sincerely'])
  expect(hints('Ort, Datum\nUnterschrift des Mieters')).toEqual(['Unterschrift'])
  expect(hints('Dieses Schreiben ist ohne Unterschrift gültig.')).toEqual([])
  expect(hints('Die Größe der Wohnung beträgt 48 m².')).toEqual([])
})
