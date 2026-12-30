// Finds personal data that has a fixed form. Fixed patterns, always the same result.
import { cardOk, ibanOk, socialOk, taxIdOk } from './checks.ts'
import type { Kind, Span } from './types.ts'

const MONTHS = 'Jan(?:uar|uary)?|Feb(?:ruar|ruary)?|März|Mär|Mar(?:ch)?|Apr(?:il)?|Mai|May|Jun[ie]?|Jul[iy]?|Aug(?:ust)?|Sept?(?:ember)?|O[kc]t(?:ober)?|Nov(?:ember)?|De[zc](?:ember)?'
const DATE = `(?:\\d{1,2}\\.\\s?\\d{1,2}\\.\\s?\\d{2,4}|\\d{1,2}/\\d{1,2}/\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:\\.|st|nd|rd|th)?\\s(?:${MONTHS})\\.?,?\\s\\d{2,4}|(?:${MONTHS})\\s\\d{1,2},?\\s\\d{4})`
const BIRTH = '(?:geb(?:oren)?\\.?(?:\\sam)?|Geburtsdatum|Geburtstag|Geb\\.?-?\\s?Dat(?:um|\\.)|born(?:\\son)?|date\\sof\\sbirth|birth\\s?date|D\\.?O\\.?B\\.?)'

// Numbers that say themselves what they are: "Kundennummer: 4711", "IdNr. Ehefrau: 10 987 654 321".
const NUMBER_NAMES = '(?:(?:Kunden|Vertrags|Vertragskonto|Kundenkonto|Rechnungs|Steuer|Versicherungs|Versicherten|Vers\\.|Personal|Mitglieds?|Mandatsreferenz|Mandats|Patienten|Labor|Identifikations|Rentenversicherungs|Sozialversicherungs|BG|RV|SV|Konto)[-\\s]?(?:nummer|nr\\.?)|(?:Steuer-?)?Id-?Nr\\.?|Steuer-?ID|Konto\\sNummer|Aktenzeichen|(?:customer|account|policy|invoice|contract|member)\\s(?:number|no\\.?))'
const LABELLED = new RegExp(`(?<![\\p{L}])${NUMBER_NAMES}(?![\\p{L}])(?:\\s?\\p{L}+)?\\s?[:.]?\\s*((?=[^\\s]*\\d)[\\p{Lu}\\d][\\p{Lu}\\d./_–-]*(?:[ ]\\d{2,4}(?![\\d.,/]|\\s?(?:€|EUR|Euro)))*)`, 'giu')
/** Names that only stand in specimens. People try the app with such letters first. */
const SPECIMEN: [Kind, RegExp][] = [
  ['PERSON', /(?<!\p{L})Muster(?:mann|frau|person|mieter(?:in)?)(?!\p{L})/giu],
  ['PERSON', /(?<=(?:Herrn?|Frau)\s(?:\p{Lu}[\p{L}.-]*\s)?)(?:Muster|Beispiel)(?!\p{L})/gu],
  ['ADDRESS', /(?<!\p{L})(?:Muster|Beispiel)(?:stra(?:ß|ss)e|str\.?|weg|allee|gasse|platz)\s?(?:\d+\s?[a-z]?(?!\p{L})|X(?!\p{L}))?/gu],
  ['ADDRESS', /(?:(?<![\p{L}\d])(?:\d{4,5}|X{4,5})\s)?(?<!\p{L})(?:Muster|Beispiel)(?:stadt|hausen|ort|dorf)(?!\p{L})/gu],
]

const digits = (text: string) => text.replace(/\D/g, '').length

interface Rule { kind: Kind; pattern: RegExp; ok?: (text: string) => boolean }

const RULES: Rule[] = [
  { kind: 'EMAIL', pattern: /[\p{L}\d][\p{L}\d._%+-]*@[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.\p{L}{2,}/gu },
  { kind: 'ONLINE', pattern: /(?:https?:\/\/|www\.)[^\s<>"„“]*[^\s<>"„“.,;:!?)\]]/gi },
  // A German IBAN with a typing mistake is still somebody's IBAN.
  { kind: 'IBAN', pattern: /(?<![\p{L}\d])DE(?:\s?\d){20}(?!\d)/gu },
  { kind: 'SOCIAL', pattern: /(?<![\p{L}\d])\d{2}\s?\d{6}\s?[A-Z]\s?\d{3}(?![\p{L}\d])/gu, ok: socialOk },
  { kind: 'TAX', pattern: /(?<![\p{L}\d])\d{2}\s?\d{3}\s?\d{3}\s?\d{3}(?![\p{L}\d])/gu, ok: taxIdOk },
  { kind: 'TAX', pattern: /(?<![\p{L}\d/])\d{2,4}\/\d{3,4}\/\d{4,5}(?![\p{L}\d/])/gu },
  { kind: 'CARD', pattern: /(?<![\p{L}\d])[2-6]\d{3}(?:[ -]?\d{4}){2}[ -]?\d{1,7}(?![\p{L}\d])/gu, ok: cardOk },
  { kind: 'CARD', pattern: /(?<![\p{L}\d])3[47]\d{2}[ -]?\d{6}[ -]?\d{5}(?![\p{L}\d])/gu, ok: cardOk },
  {
    kind: 'PHONE',
    pattern: /(?<![\p{L}\d.,/+-])(?:(?:\+|00)[1-9]\d{0,2}[ /-]?(?:\(0\)[ ]?)?|\(0\d{1,5}\)[ /-]?|0[1-9]\d{0,4}[ /-]?)\d(?:[ /-]{0,3}\d){4,11}(?![\p{L}\d]|[.,]\d)/gu,
    ok: (t) => digits(t) >= 7 && digits(t) <= 15,
  },
  { kind: 'PLATE', pattern: /(?<![\p{L}\d-])(?!DIN|ISO|EN-)[A-ZÄÖÜ]{1,3}-[A-Z]{1,2}\s?[1-9]\d{0,3}[EH]?(?![\p{L}\d-])/gu },
]

/** The number may be followed by other words, so every possible length is tried. */
function ibans(text: string): Span[] {
  const found: Span[] = []
  for (const m of text.matchAll(/(?<![\p{L}\d])[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){11,30}/gu)) {
    for (let end = m[0].length; end >= 15; end--) {
      if (/\s/.test(m[0][end - 1])) continue
      if (/[\p{L}\d]/u.test(text[m.index + end] ?? '')) continue
      if (ibanOk(m[0].slice(0, end))) { found.push({ start: m.index, end: m.index + end, kind: 'IBAN' }); break }
    }
  }
  return found
}

function births(text: string): Span[] {
  const found: Span[] = []
  for (const m of text.matchAll(new RegExp(`(?:(?<![\\p{L}])${BIRTH}(?![\\p{L}])[^\\d\\n]{0,20}\\s?|\\*\\s?)(${DATE})`, 'giu'))) {
    const end = m.index + m[0].length
    found.push({ start: end - m[1].length, end, kind: 'BIRTH' })
  }
  return found
}

/** A labelled number is also found where it stands without its label, for example in a table or on the next page. */
function labelled(text: string): Span[] {
  const found: Span[] = [], values = new Set<string>()
  for (const m of text.matchAll(LABELLED)) {
    const value = m[1].replace(/[./_–-]+$/, ''), end = m.index + m[0].length - (m[1].length - value.length)
    if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(value) || digits(value) < 3) continue
    found.push({ start: end - value.length, end, kind: 'NUMBER' })
    if (digits(value) >= 6) values.add(value)
  }
  for (const value of values)
    for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\d])${value.replace(/[.\/]/g, '\\$&')}(?![\\p{L}\\d])`, 'gu'))) found.push({ start: m.index, end: m.index + value.length, kind: 'NUMBER' })
  return found
}

export function findByRules(text: string): Span[] {
  const found = [...ibans(text), ...births(text)]
  for (const { kind, pattern, ok } of RULES)
    for (const m of text.matchAll(pattern)) if (!ok || ok(m[0])) found.push({ start: m.index, end: m.index + m[0].length, kind })
  found.push(...labelled(text))
  for (const [kind, pattern] of SPECIMEN) for (const m of text.matchAll(pattern)) found.push({ start: m.index, end: m.index + m[0].trimEnd().length, kind })
  // The first rule wins, so a tax number is not also a phone number.
  const kept: Span[] = []
  for (const s of found) if (!kept.some((k) => s.start < k.end && k.start < s.end)) kept.push(s)
  return kept.sort((a, b) => a.start - b.start)
}
