import { expect, test } from 'vitest'
import { findWords } from '../engine/search.ts'
import type { Finding, Kind } from '../engine/types.ts'
import { applySettings, NONE, readSettings, toWords } from './settings.ts'

const text = 'Herr Vogt von der Rot GmbH schreibt Frau Kruse. Vogts Karotte. Nebenkosten.'
let id = 100
const find = (words: string, kind: Kind = 'OWN'): Finding[] => findWords(text, words, true).map((s) => ({ ...s, kind, id: id++, text: text.slice(s.start, s.end), places: [] }))
const search = async (words: string) => find(words)

test('without settings nothing changes', async () => {
  const found = find('Kruse', 'PERSON'), { to, more, less } = await applySettings(NONE, found, search)
  expect([to.off.size, to.added, more, less]).toEqual([0, [], 0, 0])
})

test('kinds and words are left out', async () => {
  const org = find('Rot GmbH', 'ORG'), kruse = find('Kruse', 'PERSON'), vogt = find('Vogt', 'PERSON')
  const { to } = await applySettings({ off: ['ORG'], always: [], never: ['KRUSE'] }, [...org, ...kruse, ...vogt], search)
  expect(to.off).toEqual(new Set([org[0].id, kruse[0].id]))
})

test('words are added where a word begins, and always wins', async () => {
  const kruse = find('Kruse', 'PERSON')
  const { to, more } = await applySettings({ off: ['PERSON'], always: ['vogt', 'rot', 'Kruse'], never: ['Kruse'] }, kruse, search)
  expect(to.added.map((f) => f.text)).toEqual(['Vogt', 'Vogt', 'Rot'])
  expect([to.off.size, more]).toEqual([0, 3])
})

test('lists are cleaned, and unknown settings are ignored', () => {
  expect(toWords(' Anna  Kruse \n\nx\nanna kruse\nVogt')).toEqual(['Anna Kruse', 'Vogt'])
  expect(readSettings({ off: ['ORG', 'NEW'], always: ['a', 3], more: 1 })).toEqual({ off: ['ORG'], always: ['a'], never: [] })
  expect(readSettings(null)).toEqual(NONE)
})
