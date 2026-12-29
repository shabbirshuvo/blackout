// Uses the made-up PDFs from lab/pdf_proof. scripts/check.sh makes them first.
import { beforeAll, expect, test } from 'vitest'
import { loadModel, loadPdfium, loadReader, read } from '../../scripts/files.ts'
import { Engine } from './engine.ts'
import { Pdf, PdfError } from './pdf.ts'
import { stripPageExtras } from './raw.ts'
import { verify } from './verify.ts'
import { buildText } from './text.ts'

let engine: Engine
beforeAll(async () => { engine = new Engine(await loadPdfium(), loadModel(), loadReader()) })

const files = ['browser', 'fpdf', 'reportlab', 'typst', 'hard']
test.each(files)('%s: finds, deletes and checks', async (name) => {
  const info = engine.open(read(`.tmp/proof/${name}.pdf`))
  expect(info.unreadable).toEqual([])
  const findings = (await engine.find()).findings, texts = findings.map((f) => f.text).join(' | ')
  // Things with a fixed form must always be found. Names depend on the model, its misses are in docs/RESULTS.md.
  const wanted = name === 'hard' ? ['Mercedes'] : ['Hörle', 'DE89', '0171 5550123', 'm.hoerle@example.org']
  for (const w of wanted) expect(texts).toContain(w)
  for (const f of findings) expect(f.places.length).toBeGreaterThan(0)
  const { file, report } = await engine.clean(findings)
  expect(report).toMatchObject({ ok: true, leaks: [] })
  if (name !== 'hard') expect(report.lost).toBe(0)
  engine.open(file)
  const again = (await engine.find()).findings.map((f) => f.text)
  for (const f of findings) expect(again).not.toContain(f.text)
})

test.each(files)('%s: known secrets are deleted without a trace', async (name) => {
  const lib = await loadPdfium(), { content } = new Pdf(lib, read(`.tmp/proof/${name}.pdf`)).read()
  engine.open(read(`.tmp/proof/${name}.pdf`))
  const spans = [...content.text.matchAll(/Mercedes Hörle|Hörle|Fiffi Öztürk-Weiß|Zum Sportplatz 146 b/g)].map((m) => ({ start: m.index, end: m.index + m[0].length, kind: 'PERSON' as const }))
  expect(spans.length).toBeGreaterThan(3)
  const { file, report } = await engine.clean(spans)
  expect(report).toMatchObject({ ok: true, leaks: [] })
  if (name !== 'hard') expect(report.lost).toBe(0)
  expect(new Pdf(lib, file).read().content.text).not.toMatch(/Hörle|Mercedes|Fiffi|Sportplatz/)
})

test('only what was chosen is deleted', async () => {
  engine.open(read('.tmp/proof/fpdf.pdf'))
  const one = (await engine.find()).findings.filter((f) => f.kind === 'IBAN')
  expect(one).toHaveLength(1)
  expect((await engine.clean(one)).report).toEqual({ ok: true, leaks: [], lost: 0, pictures: [] })
})

test('password and broken files', () => {
  const code = (use: () => unknown) => { try { use() } catch (e) { return (e as PdfError).code } }
  const locked = read('.tmp/proof/locked/password.pdf')
  expect(code(() => engine.open(locked))).toBe('password')
  expect(engine.open(locked, 'geheim').pages).toHaveLength(1)
  expect(code(() => engine.open(new TextEncoder().encode('no pdf')))).toBe('broken')
})

test('the check notices what was not deleted', async () => {
  const letters = (text: string) => ({ codes: Uint32Array.from([...text], (c) => c.codePointAt(0)!), boxes: new Float32Array(text.length * 4), vertical: new Uint8Array(text.length) })
  const before = buildText([letters('Frau Hörle zahlt')]), spans = [{ start: 5, end: 10, kind: 'PERSON' as const }]
  const run = (after: string, file: string) => verify(before, spans, [], buildText([letters(after)]), Uint8Array.from(file, (c) => c.charCodeAt(0)))
  expect((await run('Frau zahlt', '')).ok).toBe(true)
  expect((await run('Frau Hörle zahlt', '')).leaks).toEqual(['Hörle'])
  expect((await run('Frau zahlt', '/Author (H\xf6rle)')).leaks).toEqual(['Hörle'])
  expect((await run('Frau zahlt', '<FEFF004800f60072006c0065>')).leaks).toEqual(['Hörle'])
  expect((await run('Frau', '')).lost).toBe(5)
})

test('page extras are cut out, the rest stays', () => {
  const s = '%PDF\r\n1 0 obj\r\n<</Type/Page/Thumb 5 0 R/PieceInfo<</A(x\\)>>)>>/MediaBox[0 0 1 1]>>\r\nendobj\r\n'
  const out = new TextDecoder().decode(stripPageExtras(new TextEncoder().encode(s)))
  expect(out).toHaveLength(s.length)
  expect(out.replace(/ +/g, ' ')).toContain('<</Type/Page /MediaBox[0 0 1 1]>>')
})

test('placeholders like XXXX are no leak, although they stand everywhere', async () => {
  const text = 'Nr. XXXXXXXXXX und XXXXXXXXXXXX', before = buildText([{ codes: Uint32Array.from(text, (c) => c.codePointAt(0)!), boxes: new Float32Array(text.length * 4), vertical: new Uint8Array(text.length) }])
  const report = await verify(before, [{ start: 4, end: 14, kind: 'NUMBER' }], [], before, Uint8Array.from('00000000 XXXXXXXXXX', (c) => c.charCodeAt(0)))
  expect(report.ok).toBe(true)
})
