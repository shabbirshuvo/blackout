// Finds words that the user has typed.
import type { Span } from './types.ts'

/** `fromStart`: only where a word begins. "Vogt" then finds "Vogts", but "Rot" does not find "Karotte". */
export function findWords(text: string, words: string, fromStart = false): Span[] {
  const parts = words.trim().split(/\s+/).filter(Boolean)
  // One letter alone would black out the whole document.
  if (parts.join('').length < 2) return []
  const pattern = new RegExp((fromStart ? '(?<![\\p{L}\\p{N}])' : '') + parts.map((p) => p.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')).join('\\s+'), 'giu')
  return [...text.matchAll(pattern)].map((m) => ({ start: m.index, end: m.index + m[0].length, kind: 'OWN' }))
}
