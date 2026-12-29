import { expect, test } from 'vitest'
import { buildText, placesOf, type Letters } from './text.ts'

/** Letters of 10 x 10 points. `~` is a space that the PDF library made up; a new line starts at \n. */
function page(text: string, step = 10): Letters {
  const codes = [...text].map((c) => (c === '~' ? 32 : c.codePointAt(0)!)), boxes = new Float32Array(codes.length * 4)
  let x = 0, y = 500
  ;[...text].forEach((c, i) => {
    if (c === '\n') { x = 0; y -= 12; return }
    if (c === '~') return
    boxes.set([x, y, x + 10, y + 10], i * 4); x += step
  })
  return { codes: Uint32Array.from(codes), boxes, vertical: new Uint8Array(codes.length) }
}

test('words broken at the end of a line', () => {
  expect(buildText([page('Bahn\u0002\nhof')]).text).toBe('Bahnhof')
  expect(buildText([page('Bahn-\r\nhof')]).text).toBe('Bahnhof')
  expect(buildText([page('Öztürk-\nWeiß')]).text).toBe('Öztürk-Weiß')
  expect(buildText([page('Nr. 2026-\n114')]).text).toBe('Nr. 2026-114')
  expect(buildText([page('eins - zwei\ndrei')]).text).toBe('eins - zwei\ndrei')
})

test('joined signs and separate accents', () => expect(buildText([page('o\u0308 \ufb01x')]).text).toBe('ö fix'))

test('one box per line, also across a hyphen and pages', () => {
  const content = buildText([page('Frau Hör-\nle hier'), page('Anna')])
  const at = content.text.indexOf('Hörle')
  expect(placesOf(content, at, at + 5).map((p) => p.box)).toEqual([
    { left: 50, bottom: 500, right: 90, top: 510 }, { left: 0, bottom: 488, right: 20, top: 498 }])
  expect(placesOf(content, content.text.length - 4, content.text.length)[0].page).toBe(1)
})

test('wide-set letters are one word, short words stay apart', () => {
  expect(buildText([page('M~e~r~c~e~d~e~s', 12)]).text).toBe('Mercedes')
  expect(buildText([page('z.~B.~am', 14)]).text).toBe('z. B. am')
  expect(buildText([page('Anna~wohnt~hier', 10)]).text).toBe('Anna wohnt hier')
})
