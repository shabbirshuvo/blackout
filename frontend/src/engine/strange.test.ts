// Forms, notes, unseen text, layers and scans. The PDFs come from lab/pdf_proof/strange.py.
import { beforeAll, expect, test } from 'vitest'
import { loadModel, loadPdfium, loadReader, read } from '../../scripts/files.ts'
import { Engine } from './engine.ts'
import { smooth, turn } from './scan.ts'

let engine: Engine
beforeAll(async () => { engine = new Engine(await loadPdfium(), loadModel(), loadReader()) })
const open = (name: string) => engine.open(read(`.tmp/proof/strange/${name}.pdf`))
const has = (words: string) => engine.search(words).length

test('filled form fields stay in the file and can be deleted', async () => {
  open('form')
  expect([has('Mercedes Hörle'), has('Tübingen')]).toEqual([1, 1])
  const { file, report } = await engine.clean(engine.search('Mercedes Hörle'))
  expect(report).toMatchObject({ ok: true, leaks: [], lost: 0 })
  engine.open(file)
  expect([has('Hörle'), has('Tübingen'), has('Ich stimme zu')]).toEqual([0, 1, 1])
})

test('visible notes become part of the page, sticky notes disappear', async () => {
  open('notes')
  expect([has('Im Textfeld: Mercedes Hörle'), has('Stempel: Frau Hörle'), has('Notizzettel'), has('ICON')]).toEqual([1, 1, 0, 0])
  const { file, report } = await engine.clean(engine.search('Hörle'))
  expect(report).toMatchObject({ ok: true, lost: 0 })
  engine.open(file)
  expect([has('Hörle'), has('Stempel'), has('bleibt stehen')]).toEqual([0, 1, 1])
})

test('text that nobody sees is always deleted', async () => {
  const { hidden } = open('unseen')
  expect(hidden).toHaveLength(4)
  for (const word of ['Zitrone', 'Melone', 'Kirsche', 'Pflaume']) expect(hidden.join(' ')).toContain(word)
  const { file, report } = await engine.clean([])
  expect(report).toEqual({ ok: true, leaks: [], lost: 0, pictures: [] })
  expect(engine.open(file).hidden).toEqual([])
  expect([has('Geheimwort'), has('bleibt stehen'), has('Hellgrau, aber lesbar')]).toEqual([0, 1, 1])
})

test('a layer that is switched off stays invisible', async () => {
  expect(open('layer-off').hidden).toEqual(['Entwurf: Geheimwort Traube'])
  const before = engine.render('original', 0, 300), { file, report } = await engine.clean([])
  expect(report).toMatchObject({ ok: true, pictures: [0] })
  const after = engine.render('clean', 0, 300)
  expect(after.pixels.filter((v, i) => Math.abs(v - before.pixels[i]) > 90).length / after.pixels.length).toBeLessThan(0.005)
  engine.open(file)
  expect(has('Traube')).toBe(0)
  expect(open('layer-on').hidden).toEqual([])
  expect((await engine.clean([])).report).toMatchObject({ ok: true, pictures: [] })
})

test('attachments are reported and left out, an empty page is no problem', async () => {
  expect(open('attachments')).toMatchObject({ attachments: 2, unreadable: [1] })
  expect(await engine.find()).toMatchObject({ read: [], unreadable: [1] })
  const { file } = await engine.clean([])
  expect(engine.open(file).attachments).toBe(0)
})

test.each(['scan', 'scan-upside-down', 'scan-sideways', 'scan-fax'])('%s: text is read from the picture, found and deleted', async (name) => {
  open(name)
  const { findings, read: pages, unreadable } = await engine.find(), texts = findings.map((f) => f.text).join(' | ')
  expect([pages, unreadable]).toEqual([[0], []])
  for (const wanted of ['Mercedes Hörle', 'Tübingen', 'Ostermann', 'DE89 3704 0044 0532 0130 00', '0171 5550123', 'm.hoerle@example.org']) expect(texts).toContain(wanted)
  const { file, report } = await engine.clean(findings)
  expect(report).toMatchObject({ ok: true, leaks: [], lost: 0, pictures: [0] })
  engine.open(file)
  const again = await engine.find()
  expect(again.read).toEqual([0])
  expect(has('meines Vertrags')).toBe(1)
  expect(has('Hörle') + has('Ostermann') + has('DE89')).toBe(0)
}, 60_000)

test('a scan where nothing is chosen stays as it is', async () => {
  open('scan'); await engine.find()
  expect((await engine.clean([])).report).toEqual({ ok: true, leaks: [], lost: 0, pictures: [] })
})

test('turning and smoothing pictures', () => {
  const small = { width: 3, height: 2, points: Uint8Array.from([1, 2, 3, 4, 5, 6]) }
  expect(turn(small)).toEqual({ width: 2, height: 3, points: Uint8Array.from([4, 1, 5, 2, 6, 3]) })
  const dot = { width: 3, height: 3, points: Uint8Array.from([9, 9, 9, 9, 0, 9, 9, 9, 9]) }
  expect([...smooth(dot).points]).toEqual(Array(9).fill(9))
  for (let n = 0; n < 500; n++) {
    const points = Uint8Array.from({ length: 9 }, () => Math.floor(Math.random() * 256))
    expect(smooth({ width: 3, height: 3, points }).points[4]).toBe([...points].sort((a, b) => a - b)[4])
  }
})

test('a slanted word does not hide the text around it', async () => {
  open('slanted')
  const { file, report } = await engine.clean(engine.search('Mercedes'))
  expect(report.ok).toBe(true)
  engine.open(file)
  expect(has('Mercedes')).toBe(0)
  expect(has('bleibt stehen')).toBeGreaterThan(10)
})

test('a page of thousands of parts becomes a picture, quickly', async () => {
  open('many-parts')
  const start = performance.now(), { file, report } = await engine.clean(engine.search('Mercedes Hörle'))
  expect(report).toMatchObject({ ok: true, lost: 0, pictures: [0] })
  expect(performance.now() - start).toBeLessThan(8000)
  expect(engine.open(file).pages).toHaveLength(2)
  expect([has('Hörle'), has('Seite zwei bleibt Text')]).toEqual([0, 1])
}, 60_000)

test('a font without letters: the page is read as a picture', async () => {
  open('no-letters')
  expect(has('Hörle')).toBe(0)
  const { findings, read: pages } = await engine.find()
  expect(pages).toEqual([0])
  expect(findings.map((f) => f.text).join(' ')).toContain('Hörle')
  const { file, report } = await engine.clean(findings)
  expect(report).toMatchObject({ ok: true, pictures: [0] })
  engine.open(file); await engine.find()
  expect([has('Hörle'), has('meines Vertrags')]).toEqual([0, 1])
}, 60_000)
