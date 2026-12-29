import { expect, test } from 'vitest'
import { legal, reveal } from './legal.ts'

test('the details of the operator are put back together', () => {
  const details = { name: 'Jörg Muster', address: ['Musterweg 1', '12345 Köln'], email: 'a@example.org', hosting: 'Host' }
  const hidden = Buffer.from([...JSON.stringify(details)].reverse().join('')).toString('base64')
  expect(reveal(hidden)).toEqual(details)
  expect([reveal(null), reveal('not valid')]).toEqual([null, null])
})
test('both languages have the same sections', () => {
  expect(legal.en.privacySections('X').length).toBe(legal.de.privacySections('X').length)
  expect(legal.en.noticeSections.length).toBe(legal.de.noticeSections.length)
})
