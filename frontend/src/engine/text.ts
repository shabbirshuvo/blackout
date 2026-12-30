// Joins the letters of all pages into one text, and finds the boxes for a part of it again.
import type { Area, Box, Place, Span, View } from './types.ts'

/** Letters of one page as the PDF library returns them. Four numbers per box: left, bottom, right, top. */
export interface Letters {
  codes: Uint32Array; boxes: Float32Array; vertical: Uint8Array
  /** 1: nobody can see this letter. */
  hidden?: Uint8Array
  /** 1: read from a picture, not stored as text in the file. */
  read?: Uint8Array
  /** 1: read from a picture and much taller than the rest, so it may be handwriting. */
  unsure?: Uint8Array
}

export interface ReadText {
  text: string
  pages: Letters[]
  /** For every position in the text: its page, and the first and last letter on that page. */
  page: Uint16Array; from: Int32Array; to: Int32Array
}

const HYPHEN = new Set([0x02, 0xad, 0xfffe])

export function buildText(pages: Letters[]): ReadText {
  const units: string[] = [], page: number[] = [], from: number[] = [], to: number[] = []
  const add = (piece: string, p: number, a: number, b = a) => {
    for (let i = 0; i < piece.length; i++) { units.push(piece[i]); page.push(p); from.push(a); to.push(b) }
  }
  pages.forEach((letters, p) => {
    const { codes } = letters, skip = falseSpaces(letters)
    if (p) add('\n', p, 0, -1)
    for (let i = 0; i < codes.length; i++) {
      if (skip.has(i)) continue
      const code = codes[i]
      const breaks = (at: number) => codes[at] === 10 || codes[at] === 13
      if (HYPHEN.has(code) || (code === 45 && breaks(i + 1))) {
        let next = i + 1
        while (next < codes.length && (codes[next] <= 32 && codes[next] !== 2)) next++
        const after = next < codes.length ? String.fromCodePoint(codes[next]) : ''
        const jumps = codes.slice(i + 1, next).some((c) => c === 10 || c === 13) || next === i + 1
        const before = units.length ? units[units.length - 1] : ''
        if (jumps && after && /[\p{L}\p{N}]/u.test(before)) {
          // "Bahn-/hof" is one word. "Öztürk-/Weiß" and "2026-/114" keep the hyphen.
          if (!/\p{Ll}/u.test(after)) add('-', p, i, next - 1)
          else if (to.length) to[to.length - 1] = next - 1
          i = next - 1
          continue
        }
        if (code !== 45) { if (code !== 0xad) add('-', p, i); continue }
      }
      if (code === 13) continue
      if (code === 10) { add('\n', p, i); continue }
      if (code < 32 || code === 0xa0) { add(' ', p, i); continue }
      if (code > 0x10ffff) { add('\ufffd', p, i); continue }
      const c = String.fromCodePoint(code)
      // One sign for "fi" becomes two letters.
      if (code >= 0xfb00 && code <= 0xfb06) { add(c.normalize('NFKC'), p, i); continue }
      if (/\p{M}/u.test(c) && units.length && page[page.length - 1] === p) {
        const joined = (units[units.length - 1] + c).normalize('NFC')
        if (joined.length === 1) { units[units.length - 1] = joined; to[to.length - 1] = i; continue }
      }
      add(c, p, i)
    }
  })
  return { text: units.join(''), pages, page: Uint16Array.from(page), from: Int32Array.from(from), to: Int32Array.from(to) }
}

/** "M e r c e d e s": the PDF library takes the gaps between wide-set letters for spaces. Finds those spaces. */
function falseSpaces({ codes, boxes, vertical }: Letters): Set<number> {
  const skip = new Set<number>()
  let gaps: { at: number; gap: number; size: number }[] = [], letters = 0
  const finish = () => {
    const pieces = gaps.length + 1, average = letters / pieces
    if (pieces >= 3 && average <= 2) {
      const usual = gaps.map((g) => g.gap).sort((a, b) => a - b)[gaps.length >> 1]
      const sure = pieces >= 5 && average <= 1.5
      for (const { at, gap, size } of gaps) if (gap <= usual * 1.6 && (sure || gap < size * 0.2)) skip.add(at)
    }
    gaps = []; letters = 0
  }
  for (let i = 0; i < codes.length; i++) {
    if (codes[i] > 32) { letters++; continue }
    // Spaces made up by the library have no box.
    const invented = codes[i] === 32 && boxes[i * 4] === boxes[i * 4 + 2] && i > 0 && codes[i - 1] > 32 && codes[i + 1] > 32
    if (!invented) { finish(); continue }
    const v = vertical[i - 1], a = (i - 1) * 4, b = (i + 1) * 4
    const gap = v ? Math.max(boxes[b + 1] - boxes[a + 3], boxes[a + 1] - boxes[b + 3]) : boxes[b] - boxes[a + 2]
    gaps.push({ at: i, gap, size: v ? boxes[a + 2] - boxes[a] : boxes[a + 3] - boxes[a + 1] })
  }
  finish()
  return skip
}

/** One box per line, because boxes per letter would show how the name is built. */
export function placesOf(content: ReadText, start: number, end: number): Place[] {
  const places: Place[] = []
  let done = -1, donePage = -1, tall = 0
  for (let u = start; u < end; u++) {
    const p = content.page[u], { codes, boxes, vertical } = content.pages[p]
    if (p !== donePage) { done = -1; donePage = p }
    for (let i = Math.max(content.from[u], done + 1); i <= content.to[u]; i++) {
      done = i
      const [left, bottom, right, top] = boxes.subarray(i * 4, i * 4 + 4)
      if ((codes[i] <= 32 && codes[i] !== 2) || right <= left || top <= bottom) continue
      const last = places[places.length - 1], next: Box = { left, bottom, right, top }, v = vertical[i] === 1
      const size = v ? right - left : top - bottom
      if (last?.page === p && last.vertical === v && sameLine(last.box, next, v)) {
        const box = { left: Math.min(last.box.left, left), bottom: Math.min(last.box.bottom, bottom), right: Math.max(last.box.right, right), top: Math.max(last.box.top, top) }
        // One box around a slanted word would hide half the page. It gets one box per letter.
        if ((v ? box.right - box.left : box.top - box.bottom) <= Math.max(tall, size) * 1.4) { last.box = box; tall = Math.max(tall, size); continue }
      }
      places.push({ page: p, box: next, vertical: v }); tall = size
    }
  }
  return places
}

function sameLine(a: Box, b: Box, vertical: boolean): boolean {
  const [a1, a2, b1, b2] = vertical ? [a.left, a.right, b.left, b.right] : [a.bottom, a.top, b.bottom, b.top]
  const [c1, c2, d1, d2] = vertical ? [a.bottom, a.top, b.bottom, b.top] : [a.left, a.right, b.left, b.right]
  const size = Math.max(a2 - a1, b2 - b1), overlap = Math.min(a2, b2) - Math.max(a1, b1), gap = Math.max(d1 - c2, c1 - d2)
  // A wide gap means another column.
  return overlap > Math.min(a2 - a1, b2 - b1) * 0.6 && gap < size * 2
}

/** The bar as it is drawn: a little higher and lower than the line, because the tops of l and the tails of g reach out of it. */
export function barOf({ box, vertical }: Pick<Place, 'box' | 'vertical'>): Box {
  return vertical ? box : { ...box, top: box.top + (box.top - box.bottom) * 0.1, bottom: box.bottom - (box.top - box.bottom) * 0.12 }
}

export interface Shares { x1: number; y1: number; x2: number; y2: number }
/** From PDF positions to shares of the shown page, counted from its top left corner. */
export function toShares([a, b, c, d, e, f]: View, { left, bottom, right, top }: Box): Shares {
  const x = [a * left + c * bottom + e, a * right + c * top + e], y = [b * left + d * bottom + f, b * right + d * top + f]
  return { x1: Math.min(...x), y1: Math.min(...y), x2: Math.max(...x), y2: Math.max(...y) }
}
export function fromShares([a, b, c, d, e, f]: View, { x1, y1, x2, y2 }: Shares): Box {
  const size = a * d - b * c, back = (x: number, y: number) => [(d * (x - e) - c * (y - f)) / size, (a * (y - f) - b * (x - e)) / size]
  const [p, q] = [back(x1, y1), back(x2, y2)]
  return { left: Math.min(p[0], q[0]), right: Math.max(p[0], q[0]), bottom: Math.min(p[1], q[1]), top: Math.max(p[1], q[1]) }
}

/** Some files do not say which letters their font draws. A reader sees a normal page, but its text is "$/&45*0". */
export function isJunk({ codes }: Letters): boolean {
  let all = 0, strange = 0
  for (const code of codes) if (code > 32) { all++; if (!/[\p{L}\p{N}.,:;\-–()/"„“'’€%&§*•|+=_…]/u.test(String.fromCodePoint(Math.min(code, 0x10ffff)))) strange++ }
  return all >= 50 && strange > all * 0.08
}

/** For every position in the text: does its letter have this mark? */
export function marked(content: ReadText, mark: 'hidden' | 'read'): Uint8Array {
  return Uint8Array.from(content.page, (p, u) => (content.to[u] >= content.from[u] && content.pages[p][mark]?.[content.from[u]] ? 1 : 0))
}

/** The text reader mistakes letters for signs ("Bernab&"). So everything up to the next space belongs to a finding. */
export function wholeReadWords(content: ReadText, spans: Span[]): Span[] {
  const read = marked(content, 'read'), { text } = content
  if (!read.includes(1)) return spans
  const goes = (u: number) => read[u] === 1 && /\S/.test(text[u])
  return spans.map((s) => {
    let { start, end } = s
    while (start > 0 && goes(start) && goes(start - 1)) start--
    while (end < text.length && goes(end - 1) && goes(end)) end++
    return { ...s, start, end }
  })
}

/** Text that nobody can see, in connected pieces. */
export function hiddenSpans(content: ReadText): Span[] {
  const hidden = marked(content, 'hidden'), spans: Span[] = []
  for (let u = 0; u < hidden.length; u++) {
    if (!hidden[u]) continue
    const last = spans[spans.length - 1]
    if (last && /^[^\S\n]*$/.test(content.text.slice(last.end, u))) last.end = u + 1
    else spans.push({ start: u, end: u + 1, kind: 'OWN' })
  }
  return spans
}

/** The parts of the text under a box that the user has drawn. A letter counts when a good part of it is inside. */
export function spansIn(content: ReadText, { page, box }: Area): Span[] {
  const { codes, boxes } = content.pages[page], inside = new Uint8Array(codes.length)
  for (let i = 0; i < codes.length; i++) {
    const [left, bottom, right, top] = boxes.subarray(i * 4, i * 4 + 4)
    if (codes[i] <= 32 || right <= left || top <= bottom) continue
    const w = Math.min(right, box.right) - Math.max(left, box.left), h = Math.min(top, box.top) - Math.max(bottom, box.bottom)
    if (w > (right - left) * 0.3 && h > (top - bottom) * 0.3) inside[i] = 1
  }
  const spans: Span[] = []
  for (let u = 0; u < content.text.length; u++) {
    if (content.page[u] !== page || !inside.subarray(content.from[u], content.to[u] + 1).includes(1)) continue
    const last = spans[spans.length - 1]
    if (last && !content.text.slice(last.end, u).trim()) last.end = u + 1
    else spans.push({ start: u, end: u + 1, kind: 'OWN' })
  }
  return spans
}

export function holds(box: Box, thing: Box): boolean {
  const x = (thing.left + thing.right) / 2, y = (thing.bottom + thing.top) / 2
  return x > box.left && x < box.right && y > box.bottom && y < box.top
}

/** Is the middle of this letter under the black box? Letters of the lines above and below are not. */
export function covers(box: Box, letter: Box): boolean {
  const x = (letter.left + letter.right) / 2, y = (letter.bottom + letter.top) / 2
  const dx = (box.right - box.left) * 0.02, dy = (box.top - box.bottom) * 0.2
  return x > box.left + dx && x < box.right - dx && y > box.bottom + dy && y < box.top - dy
}
