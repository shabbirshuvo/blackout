import { describe, expect, test } from 'vitest'
import { cardOk, ibanOk, socialOk, taxIdOk } from './checks.ts'
import { findByRules } from './rules.ts'

const found = (text: string) => findByRules(text).map((s) => `${s.kind}: ${text.slice(s.start, s.end)}`)

test('check digits', () => {
  expect([ibanOk('DE89 3704 0044 0532 0130 00'), ibanOk('DE89 3704 0044 0532 0130 01')]).toEqual([true, false])
  expect([taxIdOk('86 095 742 719'), taxIdOk('86 095 742 718')]).toEqual([true, false])
  expect([socialOk('15 070649 C 103'), socialOk('15 070649 C 104')]).toEqual([true, false])
  expect([cardOk('4111 1111 1111 1111'), cardOk('4111 1111 1111 1112')]).toEqual([true, false])
})

describe('finds', () => {
  test.each([
    ['Konto DE89 3704 0044 0532 0130 00 bei der Bank', 'IBAN: DE89 3704 0044 0532 0130 00'],
    ['Konto DE89 3704\n0044 0532 0130 00.', 'IBAN: DE89 3704\n0044 0532 0130 00'],
    ['IBAN GB82 WEST 1234 5698 7654 32 PLEASE PAY', 'IBAN: GB82 WEST 1234 5698 7654 32'],
    ['Tippfehler DE89 3704 0044 0532 0130 01', 'IBAN: DE89 3704 0044 0532 0130 01'],
    ['Steuer-ID 86 095 742 719', 'TAX: 86 095 742 719'],
    ['Steuernummer 21/815/08150', 'TAX: 21/815/08150'],
    ['SV-Nr. 15 070649 C 103', 'SOCIAL: 15 070649 C 103'],
    ['Karte 4111 1111 1111 1111, gültig', 'CARD: 4111 1111 1111 1111'],
    ['Tel. (030) 12345-67', 'PHONE: (030) 12345-67'],
    ['Mobil +49 171 5550123.', 'PHONE: +49 171 5550123'],
    ['Mail an m.hoerle@example.org.', 'EMAIL: m.hoerle@example.org'],
    ['Seite https://example.org/anna-berg?x=1.', 'ONLINE: https://example.org/anna-berg?x=1'],
    ['geboren am 3. März 1980 in Ulm', 'BIRTH: 3. März 1980'],
    ['Geburtsdatum: 03.04.1980', 'BIRTH: 03.04.1980'],
    ['date of birth 1980-04-03', 'BIRTH: 1980-04-03'],
    ['Kennzeichen HH-AB 1234', 'PLATE: HH-AB 1234'],
    ['Steuernummer: 5123/4567/8910', 'TAX: 5123/4567/8910'],
    ['IdNr. Ehefrau: 10 987 654 321', 'NUMBER: 10 987 654 321'],
    ['Kundennummer: 4711-08 vom 3.4.2025', 'NUMBER: 4711-08'],
    ['Versicherten-Nr. 123 456 781', 'NUMBER: 123 456 781'],
    ['Frau Beispiel', 'PERSON: Beispiel'],
    ['Musterstraße 12a, Eingang links', 'ADDRESS: Musterstraße 12a'],
  ])('%s', (text, wanted) => expect(found(text)).toEqual([wanted]))
})

test.each([
  'Mietvertrag Nr. 2026-114 über 850,00 Euro', 'gebucht am 12.01.2024', 'Termin am 03.04.2025 um 10:30 Uhr',
  'Rechnung 86095742718', 'nach DIN-A 4 und ISO-B 5', 'Aktenzeichen 12 C 345/24', 'Vertragsnummer vom 03.04.2025', 'Muster Nebenkostenabrechnung', 'Betrag 1.234.567,89 Euro',
])('leaves alone: %s', (text) => expect(found(text)).toEqual([]))

test('a labelled number is found again without its label', () =>
  expect(found('Kundennummer: 80000123\nSeite 2\n80000123')).toEqual(['NUMBER: 80000123', 'NUMBER: 80000123']))
