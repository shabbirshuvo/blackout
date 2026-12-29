// Own boxes, searching, and pictures under black boxes. The PDFs come from lab/pdf_proof/pictures.py.
import { beforeAll, expect, test } from 'vitest'
import { loadModel, loadPdfium, loadReader, read } from '../../scripts/files.ts'
import { Engine } from './engine.ts'
import { findWords } from './search.ts'
import type { Box, Picture } from './types.ts'

let engine: Engine
beforeAll(async () => { engine = new Engine(await loadPdfium(), loadModel(), loadReader()) })

/** Share of dark points in a part of the picture, given in shares of the page. */
function dark({ width, height, pixels }: Picture, [x1, y1, x2, y2]: number[]) {
  let n = 0, all = 0
  for (let y = Math.floor(y1 * height); y < y2 * height; y++) for (let x = Math.floor(x1 * width); x < x2 * width; x++) { all++; if (pixels[(y * width + x) * 4] < 128) n++ }
  return n / all
}
const shown = ({ left, bottom, right, top }: Box) => [left / 595, 1 - top / 842, right / 595, 1 - bottom / 842]

test('a picture under a black box does not survive', async () => {
  engine.open(read('.tmp/proof/pictures/scan.pdf'))
  const hits = engine.search('mercedes hörle')
  expect(hits.map((h) => h.places[0].page)).toEqual([0, 1])
  const { file, report } = await engine.clean(hits)
  // Page 1 becomes a picture, page 2 has only a frame around the name and stays text.
  expect(report).toEqual({ ok: true, leaks: [], lost: 0, pictures: [0] })
  expect(dark(engine.render('clean', 0, 1190), shown(hits[0].places[0].box))).toBeGreaterThan(0.95)
  const info = engine.open(file)
  expect(info.unreadable).toEqual([0])
  expect(info.pages[0]).toMatchObject({ width: 595, height: 842 })
  expect(engine.search('Dieser Satz bleibt')).toHaveLength(1)
  expect(engine.search('Hörle')).toHaveLength(0)
  // The rest of the scan is still there.
  expect(dark(engine.render('original', 0, 1190), [0.3, 0.1, 0.4, 0.13])).toBeGreaterThan(0.03)
})

test('a box drawn by hand deletes the text and what is not text', async () => {
  engine.open(read('.tmp/proof/pictures/scan.pdf'))
  const { file, report } = await engine.clean([], [{ page: 1, box: { left: 55, bottom: 735, right: 160, top: 760 } }])
  expect(report).toEqual({ ok: true, leaks: [], lost: 0, pictures: [] })
  engine.open(file)
  expect(engine.search('Mercedes')).toHaveLength(1) // only on the page without a box
  expect(engine.search('wohnt hier')).toHaveLength(1)
  const empty = await engine.clean([], [{ page: 0, box: { left: 50, bottom: 100, right: 300, top: 200 } }])
  expect(empty.report).toMatchObject({ ok: true, pictures: [0] })
})

test('positions fit the shown page when it is turned and cut', () => {
  const { pages } = engine.open(read('.tmp/proof/pictures/turned.pdf')), [a, b, c, d, e, f] = pages[0].view
  const { box } = engine.search('Mercedes Hörle')[0].places[0]
  const at = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f]
  const [[x1, y1], [x2, y2]] = [at(box.left, box.bottom), at(box.right, box.top)]
  const part = [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)]
  for (const v of part) expect(v).toBeGreaterThan(0), expect(v).toBeLessThan(1)
  const picture = engine.render('original', 0, 800)
  expect(dark(picture, part)).toBeGreaterThan(0.1)
  expect(dark(picture, part) * (part[2] - part[0]) * (part[3] - part[1])).toBeCloseTo(dark(picture, [0, 0, 1, 1]), 3)
})

test('words are found in capitals, over line breaks, and with signs', () => {
  const found = (words: string) => findWords('Dr. Öz-Weiß\nund ÖZ-WEISS (Köln). dr. öz-weiß', words).map((s) => s.start)
  expect(found('dr. öz-weiß')).toEqual([0, 33])
  expect(found('weiß und')).toEqual([7])
  expect(found('(köln)')).toEqual([25])
  expect(found('d')).toEqual([])
  expect(found(' ')).toEqual([])
})
