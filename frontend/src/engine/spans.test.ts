import { expect, test } from 'vitest'
import { repeatNames } from './repeat.ts'
import { combine, toSpans, translate, wholeDates, wholeNames, wholeWords, windows } from './spans.ts'
import type { Kind, Span } from './types.ts'

test('pieces cover everything and overlap', () => {
  const parts = windows(1000, 254, 64)
  expect(parts[0]).toEqual([0, 254])
  expect(parts.at(-1)![1]).toBe(1000)
  parts.slice(1).forEach(([start], i) => expect(start).toBe(parts[i][1] - 64))
  expect(windows(10, 254, 64)).toEqual([[0, 10]])
})

test('neighbours of one kind become one span', () => {
  const { tags, column } = translate(['O', 'B-PERSON', 'I-PERSON', 'B-ADDRESS', 'B-SOMETHING'])
  expect(tags).toEqual(['O', 'ADDRESS', 'PERSON'])
  expect(column).toEqual([0, 2, 2, 1, 0])
  const probs = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0])
  expect(toSpans('Frau Anna Berg, 12345 ', probs, [[0, 4], [5, 9], [9, 14], [14, 15], [16, 22]], tags))
    .toEqual([{ start: 5, end: 14, kind: 'PERSON' }, { start: 16, end: 21, kind: 'ADDRESS' }])
})

test('model and rules are joined, the rule names the result', () => {
  const model: Span[] = [{ start: 0, end: 8, kind: 'NUMBER' }, { start: 20, end: 25, kind: 'PERSON' }]
  expect(combine(model, [{ start: 2, end: 12, kind: 'IBAN' }])).toEqual([{ start: 0, end: 12, kind: 'IBAN' }, { start: 20, end: 25, kind: 'PERSON' }])
})

const names = (text: string, end: number) => repeatNames(text, [{ start: 0, end, kind: 'PERSON' }]).map((s) => text.slice(s.start, s.end))
test('a found name is hidden everywhere', () => {
  expect(names('Mercedes Hörle mietet. Hörle zahlt, Hörles Miete, MERCEDES HÖRLE. Hörlemann nicht.', 14)).toEqual(['Mercedes Hörle', 'Hörle', 'Hörles', 'MERCEDES HÖRLE'])
  expect(names('Anna von der Heide kommt. Der Weg von der Post. An der Heide blüht es.', 18)).toEqual(['Anna von der Heide', 'Heide'])
  expect(names('Anamnese folgt. Anamnese ohne Befund.', 8)).toEqual(['Anamnese'])
  expect(names('Anna Berg-Weiß (neu). Berg-Weiß zahlt.', 14)).toEqual(['Anna Berg-Weiß', 'Berg-Weiß'])
})

test('a touched word is hidden completely, everyday words alone are not', () => {
  const text = 'Die GmbH von Jonas Kruse, Tel. +49 341 555', at = (part: string, kind: Kind = 'PERSON') => ({ start: text.indexOf(part), end: text.indexOf(part) + part.length, kind })
  const words = (...spans: Span[]) => wholeWords(text, spans).map((s) => text.slice(s.start, s.end))
  expect(words(at('Die'), at('mb'), at('onas Kr'))).toEqual(['GmbH', 'Jonas Kruse'])
  expect(words(at('Jon'), at('as K'))).toEqual(['Jonas Kruse'])
  expect(words(at('+49 341', 'PHONE'))).toEqual(['+49 341'])
})

test('a first name takes the surname behind it', () => {
  const name = (text: string, start: number, end: number) => wholeNames(text, [{ start, end, kind: 'PERSON' }]).map((s) => text.slice(s.start, s.end))[0]
  expect(name('Berta Beispiel, Kiel', 0, 5)).toBe('Berta Beispiel')
  expect(name('Frau Hörle Telefon', 5, 10)).toBe('Hörle')
  expect(name('Berta Telefon: 123', 0, 5)).toBe('Berta')
  expect(name('Berta\nBeispiel', 0, 5)).toBe('Berta')
})

test('a date is hidden as a whole', () => {
  const text = 'Claudia, 20.03.1972, Nr. 5', cut = (start: number, end: number) => wholeDates(text, [{ start, end, kind: 'BIRTH' }]).map((s) => text.slice(s.start, s.end))
  expect(cut(9, 14)).toEqual(['20.03.1972'])
  expect(cut(0, 7)).toEqual(['Claudia'])
  expect(wholeDates(text, [{ start: 9, end: 11, kind: 'BIRTH' }, { start: 15, end: 19, kind: 'BIRTH' }])).toHaveLength(1)
})
