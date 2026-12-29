// Searches the finished file again, so that nobody has to trust the deleting.
import { rawParts, spellings } from './raw.ts'
import { covers, marked, type ReadText } from './text.ts'
import type { CheckReport, Place, Span } from './types.ts'

const tight = (text: string) => text.replace(/[\s\u00ad-]/g, '').toLowerCase()
const count = (text: string, part: string) => text.split(part).length - 1
const FONT = /^(?:\0\x01\0\0|OTTO|true|%!PS|\x01\0\x04)/

/** Texts long enough that finding them by chance in the raw file is not realistic. */
function worthSearching(value: string): string[] {
  return [value, ...value.split(/[\s,]+/)].map((v) => v.trim()).filter((v) => (/^[\d\s.,/+-]*$/.test(v) ? v.length >= 8 : v.length >= 5) && new Set(v).size > 1)
}

export async function verify(before: ReadText, spans: Span[], places: Place[], after: ReadText, file: Uint8Array, pictures: number[] = []): Promise<CheckReport> {
  const leaks = new Set<string>()
  const removed = new Uint8Array(before.text.length)
  for (const s of spans) removed.fill(1, s.start, s.end)
  // What was read from a picture is not stored as text, neither before nor after.
  const picture = marked(before, 'read')
  let rest = '', apart = ''
  for (let i = 0; i < removed.length; i++) { const gone = removed[i] || picture[i]; if (!gone) rest += before.text[i]; apart += gone ? '\0' : before.text[i] }

  // 1. No letter may stand where a black box is.
  after.pages.forEach(({ codes, boxes }, p) => {
    const here = places.filter((x) => x.page === p)
    if (here.length) for (let i = 0; i < codes.length; i++) {
      if (codes[i] <= 32 || boxes[i * 4] === boxes[i * 4 + 2]) continue
      const [left, bottom, right, top] = boxes.subarray(i * 4, i * 4 + 4)
      if (here.some(({ box }) => covers(box, { left, bottom, right, top }))) leaks.add(String.fromCodePoint(codes[i]))
    }
  })

  // 2. A removed value may only be readable where the user decided to keep it.
  const now = tight(after.text), kept = tight(rest), keptApart = tight(apart)
  // "XXXX" and "____" say nothing, and stand everywhere in forms. The first check still covers their places.
  const values = new Set(spans.map((s) => before.text.slice(s.start, s.end)).filter((v) => new Set(tight(v)).size > 1))
  for (const value of values) {
    const wanted = tight(value)
    if (wanted.length >= 3 && count(now, wanted) > Math.max(count(kept, wanted), count(keptApart, wanted))) leaks.add(value)
  }

  // 3. The same in everything that is stored in the file but not shown.
  const search = [...new Set([...values].flatMap(worthSearching))].filter((v) => !keptApart.includes(tight(v))).map((v) => ({ value: v, forms: [...new Set(spellings(v).map((s) => s.toLowerCase()))] }))
  for await (const part of rawParts(file)) {
    if (FONT.test(part)) continue // the names of fonts and their makers, never text of the document
    const lower = part.replace(/\/[A-Za-z0-9+,._#-]+/g, '/').toLowerCase()
    for (const { value, forms } of search) if (!leaks.has(value) && forms.some((f) => lower.includes(f))) leaks.add(value)
  }

  // Pages that became a picture have no letters any more, and that is wanted.
  let stays = kept
  if (pictures.length) {
    let text = ''
    for (let i = 0; i < removed.length; i++) if (!removed[i] && !picture[i] && !pictures.includes(before.page[i])) text += before.text[i]
    stays = tight(text)
  }
  const letters = new Map<string, number>()
  for (const c of stays) letters.set(c, (letters.get(c) ?? 0) + 1)
  for (const c of now) letters.set(c, (letters.get(c) ?? 0) - 1)
  const lost = [...letters.values()].reduce((sum, n) => sum + Math.max(0, n), 0)
  return { ok: leaks.size === 0, leaks: [...leaks], lost, pictures }
}
