// Finds names again that were found once: surname alone, genitive, capitals. Same as lab/src/lab/repeat.py.
import type { Span } from './types.ts'

const NAME = /\p{L}+(?:[-’']\p{L}+)*/gu
const SMALL = new Set('von van der den de zu zum zur vom und dr prof herr frau herrn mr mrs ms sir'.split(' '))
const escape = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
const longestFirst = (words: Iterable<string>) => [...words].sort((a, b) => b.length - a.length).map(escape).join('|')

export function repeatNames(text: string, spans: Span[]): Span[] {
  const parts = new Set<string>()
  for (const { start, end, kind } of spans) {
    if (kind !== 'PERSON') continue
    const words = (text.slice(start, end).match(NAME) ?? []).filter((w) => !SMALL.has(w.toLowerCase()))
    // One word alone may be a mistake of the model, so it is not spread over the document.
    if (words.length >= 2) for (const w of words) if (w.length >= 3 && /^\p{Lu}/u.test(w)) parts.add(w)
  }
  const result = spans.map((s) => ({ ...s }))
  if (parts.size) {
    const names = longestFirst(parts), capitals = longestFirst([...parts].map((p) => p.toUpperCase()))
    const word = '[\\p{L}\\p{N}_]'
    const pattern = new RegExp(`(?<!${word})(?:(?:${names})(?:s|’s|'s|’|')?|${capitals})(?!${word})`, 'gu')
    for (const m of text.matchAll(pattern)) {
      const start = m.index, end = start + m[0].length
      let at = start
      for (const s of spans) if (s.start <= at && s.end > at) at = s.end
      if (at < end) result.push({ start, end, kind: 'PERSON' })
    }
  }
  result.sort((a, b) => a.start - b.start || a.end - b.end || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0))
  const merged: Span[] = []
  for (const s of result) {
    const last = merged[merged.length - 1]
    if (last?.kind === s.kind && !text.slice(last.end, s.start).trim()) last.end = Math.max(last.end, s.end)
    else merged.push(s)
  }
  return merged
}
