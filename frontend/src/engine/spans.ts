// Turns the numbers of the model into places in the text. Same steps as lab/src/lab/detect.py.
import type { Kind, Span } from './types.ts'

const LABELS: Partial<Record<Kind, string>> = {
  PERSON: 'PERSON PERSON_L2 GIVEN_NAME SURNAME',
  ADDRESS: 'ADDRESS CITY STREET_ADDRESS STREET_NAME ZIP_CODE',
  EMAIL: 'EMAIL',
  PHONE: 'PHONE',
  BIRTH: 'DATE_OF_BIRTH',
  NUMBER: 'ID_NUMBER FINANCIAL',
  ONLINE: 'USERNAME URL URL_L2 SECRET',
  ORG: 'ORG',
}
const OURS = new Map(Object.entries(LABELS).flatMap(([ours, names]) => names.split(' ').map((n) => [n, ours as Kind] as const)))

export type Tag = Kind | 'O'

export interface Labels { tags: Tag[]; column: number[] }

/** Several labels of the model become one of ours. Unknown ones count as harmless. */
export function translate(raw: string[]): Labels {
  const names = raw.map((tag): Tag => OURS.get(tag.replace(/^[BI]-/, '')) ?? 'O')
  const tags: Tag[] = ['O', ...[...new Set(names)].filter((n) => n !== 'O').sort()]
  return { tags, column: names.map((n) => tags.indexOf(n)) }
}

export function windows(count: number, size: number, overlap: number): [number, number][] {
  const parts: [number, number][] = []
  for (let start = 0; ; start = parts[parts.length - 1][1] - overlap) {
    const end = Math.min(start + size, count)
    parts.push([start, end])
    if (end === count) return parts
  }
}

const WORD = /[\p{L}\p{N}]/u
/** A letter outside the basic range takes two positions; both halves count as part of a word. */
const isWord = (c: string) => WORD.test(c) || /[\ud800-\udfff]/.test(c)

/** `harmless` below 1 makes the model more careful: it hides more and misses less. */
export function toSpans(text: string, probs: Float32Array, offsets: [number, number][], tags: Tag[], harmless = 1): Span[] {
  const spans: Span[] = [], width = tags.length
  offsets.forEach(([start, end], row) => {
    let best = 0, top = -1
    for (let c = 0; c < width; c++) {
      const p = probs[row * width + c] * (c === 0 ? harmless : 1)
      if (p > top) { top = p; best = c }
    }
    const kind = tags[best]
    if (kind === 'O' || start === end) return
    const last = spans[spans.length - 1]
    if (last?.kind === kind && !text.slice(last.end, start).trim()) last.end = end
    else spans.push({ start, end, kind })
  })
  return spans.flatMap(({ start, end, kind }) => {
    while (start < end && !isWord(text[start]) && !'+('.includes(text[start])) start++
    while (end > start && !isWord(text[end - 1])) end--
    return start < end ? [{ start, end, kind }] : []
  })
}

/** Joins model and rules. Where both found something, one span covers both and the rule names it. */
export function combine(model: Span[], rules: Span[]): Span[] {
  const all = [...model.map((s) => ({ ...s, rule: false })), ...rules.map((s) => ({ ...s, rule: true }))]
    .sort((a, b) => a.start - b.start || b.end - a.end)
  const result: typeof all = []
  for (const s of all) {
    const last = result[result.length - 1]
    if (!last || s.start >= last.end) { result.push(s); continue }
    if (s.rule && !last.rule) { last.kind = s.kind; last.rule = true }
    last.end = Math.max(last.end, s.end)
  }
  return result.map(({ start, end, kind }) => ({ start, end, kind }))
}

/** Words that are never a name. The careful setting takes some of them for one, mostly at the start of a sentence. */
const NEVER = new Set(('der die das den dem des ein eine einen einem einer eines er sie es ich du wir ihr mein meine meinen ihre ihren sein seine unser unsere und oder aber mit von zu im in am an auf aus bei bis für nach seit über unter vor wenn dass nicht danach bitte ' +
  'the a my your our his her their i you he she it we they this that and or but with from to in on at for by after before if not dear please').split(' '))

const TITLE = /(?:^|[^\p{L}])(?:herrn?|frau|familie|dr|prof|mr|mrs|ms|miss)\.?\s*$/iu

/** "Berta Beispiel", "Karl Vorlage": when only the first name was found, the next word on the line is the surname. */
export function wholeNames(text: string, spans: Span[]): Span[] {
  return spans.map((s, i) => {
    if (s.kind !== 'PERSON' || !/^\p{Lu}[\p{L}-]+$/u.test(text.slice(s.start, s.end)) || TITLE.test(text.slice(Math.max(0, s.start - 12), s.start))) return s
    const next = /^ \p{Lu}\p{Ll}{2,}(?:-\p{Lu}\p{Ll}+)?(?![\p{L}\p{N}:-])/u.exec(text.slice(s.end, s.end + 40))
    const end = next ? s.end + next[0].length : 0
    return !next || NEVER.has(next[0].trim().toLowerCase()) || (spans[i + 1]?.start ?? Infinity) < end ? s : { ...s, end }
  })
}

/** "20.03.1972" is hidden as a whole or not at all. A year that stays readable gives away half of a birthday. */
export function wholeDates(text: string, spans: Span[]): Span[] {
  const dates = [...text.matchAll(/(?<![\d.])\d{1,2}\.\d{1,2}\.(?:19|20)?\d{2}(?!\d|\.\d)/g)].map((m) => ({ start: m.index, end: m.index + m[0].length }))
  return combine(spans.map((s) => {
    const cut = dates.filter((d) => d.start < s.end && s.start < d.end)
    return cut.length ? { ...s, start: Math.min(s.start, cut[0].start), end: Math.max(s.end, cut[cut.length - 1].end) } : s
  }), [])
}

/** The model judges pieces of words. Here every word it has touched is hidden completely, and single everyday words are let go. */
export function wholeWords(text: string, spans: Span[]): Span[] {
  const result: Span[] = [], words = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ start: m.index, end: m.index + m[0].length }))
  let first = 0
  for (const span of spans) {
    let start = -1, end = -1
    while (first < words.length && words[first].end <= span.start) first++
    for (let i = first; i < words.length && words[i].start < span.end; i++) {
      if (start < 0) start = words[i].start
      end = words[i].end
    }
    if (start < 0) continue
    // Signs that belong to the finding, such as the plus of a phone number.
    if (span.start < start && !WORD.test(text.slice(span.start, start))) start = span.start
    if (!/\s/.test(text.slice(start, end)) && NEVER.has(text.slice(start, end).toLowerCase())) continue
    const last = result[result.length - 1]
    if (last && start < last.end) last.end = Math.max(last.end, end)
    else result.push({ start, end, kind: span.kind })
  }
  return result
}
