// Joins the text reader with the pages of a PDF: turns the picture if needed, and brings the words to their positions.
import type { Gray, Reader, Reading, Rect } from './ocr.ts'
import { covers, fromShares, holds, type Letters } from './text.ts'
import type { Box, View } from './types.ts'

export interface PageWord { letters: { code: number; box: Box }[]; vertical: boolean; endsLine: boolean; /** See `Letters`. */ unsure: boolean }

/** Below this, the page may stand on its head. */
const SURE = 65
/** Below this, the page is a photo or a drawing, and unsure words on it are not text. */
const NO_TEXT = 30

/** The middle one of nine neighbours. Removes single wrong points, which confuse the text reader more than anything else. */
export function smooth({ width, height, points: p }: Gray): Gray {
  const out = p.slice()
  for (let y = 1; y < height - 1; y++) for (let x = 1, i = y * width + 1; x < width - 1; x++, i++) {
    // Sorts only as much as needed. Written out, because this runs four million times per page.
    let a = p[i - width - 1], b = p[i - width], c = p[i - width + 1], d = p[i - 1], e = p[i], f = p[i + 1], g = p[i + width - 1], h = p[i + width], k = p[i + width + 1], t: number
    if (b > c) { t = b; b = c; c = t } if (e > f) { t = e; e = f; f = t } if (h > k) { t = h; h = k; k = t }
    if (a > b) { t = a; a = b; b = t } if (d > e) { t = d; d = e; e = t } if (g > h) { t = g; g = h; h = t }
    if (b > c) { t = b; b = c; c = t } if (e > f) { t = e; e = f; f = t } if (h > k) { t = h; h = k; k = t }
    if (a > d) d = a
    if (f > k) f = k
    if (e > h) { t = e; e = h; h = t }
    if (d > g) g = d
    if (b > e) e = b
    if (c > f) c = f
    if (e > h) e = h
    if (e > c) { t = e; e = c; c = t }
    if (g > e) { t = g; g = e; e = t }
    if (e > c) e = c
    out[i] = e
  }
  return { width, height, points: out }
}

/** A quarter turn to the right. */
export function turn({ width, height, points }: Gray): Gray {
  const out = new Uint8Array(points.length)
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) out[x * height + (height - 1 - y)] = points[i]
  return { width: height, height: width, points: out }
}

export function readPage(reader: Reader, picture: Gray, view: View, parts: Box[], dots?: number): PageWord[] {
  const start = smooth(picture)
  let best: Reading = reader.read(start, dots), turns = 0
  if (best.sure < SURE && best.words.reduce((n, w) => n + w.letters.length, 0) >= 10) {
    let turned = start
    for (let k = 1; k < 4 && best.sure < SURE; k++) {
      turned = turn(turned)
      const next = reader.read(turned, dots)
      if (next.sure > best.sure) { best = next; turns = k }
    }
  }
  /** Back to the picture as it was before turning, in shares of its size, and then to the PDF. */
  const toPdf = (r: Rect): Box => {
    const [w, h] = turns % 2 ? [picture.height, picture.width] : [picture.width, picture.height]
    let s = { x1: r.left / w, y1: r.top / h, x2: r.right / w, y2: r.bottom / h }
    for (let k = 0; k < turns; k++) s = { x1: s.y1, y1: 1 - s.x2, x2: s.y2, y2: 1 - s.x1 }
    return fromShares(view, s)
  }
  const vertical = (turns % 2 === 1) !== Math.abs(view[1]) > Math.abs(view[0])
  const tall = best.words.map((w) => w.box.bottom - w.box.top).sort((a, b) => a - b)[best.words.length >> 1] * 1.8
  return best.words.filter((w) => /[\p{L}\p{N}]/u.test(w.text) && w.sure >= (best.sure < NO_TEXT ? NO_TEXT : 0)).map((w) => ({
    vertical, endsLine: w.endsLine, unsure: w.box.bottom - w.box.top > tall,
    letters: w.letters.flatMap(({ text, box }, i) => {
      // As high as the whole word and without gaps, so that the bar covers everything.
      // A little wider at both ends, because the edge of a letter easily peeks out.
      const wide = (w.box.bottom - w.box.top) * 0.15
      const left = i ? Math.max(w.box.left, Math.min(box.left, w.letters[i - 1].box.right)) : w.box.left - wide, right = i === w.letters.length - 1 ? w.box.right + wide : Math.max(left + 1, box.right)
      const pad = (w.box.bottom - w.box.top) * 0.12, at = toPdf({ left, right, top: w.box.top - pad, bottom: w.box.bottom + pad })
      return [...text].map((c) => ({ code: c.codePointAt(0)!, box: at }))
    }),
  })).filter((w) => {
    const [a, b] = [w.letters[0]?.box, w.letters.at(-1)?.box]
    return a && b && parts.some((p) => holds(p, { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), bottom: Math.min(a.bottom, b.bottom), top: Math.max(a.top, b.top) }))
  })
}

/** Puts the words that were read after the text of the page. Words that are already there as text are left out. */
export function addWords(page: Letters, words: PageWord[]): Letters {
  const { codes, boxes } = page
  const known = (b: Box) => {
    for (let i = 0; i < codes.length; i++) if (codes[i] > 32 && !page.hidden?.[i] && covers(b, { left: boxes[i * 4], bottom: boxes[i * 4 + 1], right: boxes[i * 4 + 2], top: boxes[i * 4 + 3] })) return true
    return false
  }
  const fresh = words.filter((w) => {
    const all = w.letters.map((l) => l.box)
    return !known({ left: Math.min(...all.map((b) => b.left)), bottom: Math.min(...all.map((b) => b.bottom)), right: Math.max(...all.map((b) => b.right)), top: Math.max(...all.map((b) => b.top)) })
  })
  if (!fresh.length) return page
  const more: { code: number; box?: Box; vertical?: boolean; unsure?: boolean }[] = codes.length ? [{ code: 10 }] : []
  for (const w of fresh) { more.push(...w.letters.map((l) => ({ ...l, vertical: w.vertical, unsure: w.unsure })), { code: w.endsLine ? 10 : 32 }) }
  const n = codes.length + more.length, out = { codes: new Uint32Array(n), boxes: new Float32Array(n * 4), vertical: new Uint8Array(n), hidden: new Uint8Array(n), read: new Uint8Array(n), unsure: new Uint8Array(n) }
  out.codes.set(codes); out.boxes.set(boxes); out.vertical.set(page.vertical); if (page.hidden) out.hidden.set(page.hidden)
  more.forEach(({ code, box, vertical, unsure }, k) => {
    const i = codes.length + k
    out.codes[i] = code; out.read[i] = 1
    if (box) out.boxes.set([box.left, box.bottom, box.right, box.top], i * 4)
    if (vertical) out.vertical[i] = 1
    if (unsure) out.unsure[i] = 1
  })
  return out
}
