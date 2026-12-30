// Brings the search for signatures together with the text and the positions of a PDF.
import { findInk, hintsIn, type Hint } from './ink.ts'
import type { Gray, Rect } from './ocr.ts'
import { fromShares, placesOf, toShares, type ReadText } from './text.ts'
import type { Box, Place, View } from './types.ts'

export function findSignatures(content: ReadText, views: View[], widths: number[], gray: (page: number) => Gray): Place[] {
  const hints = Map.groupBy(hintsIn(content.text).flatMap((h) => {
    const places = placesOf(content, h.start, h.end)
    return places.length && (!h.torn || content.pages[places[0].page].read?.[content.from[h.start]]) ? [{ ...h, places }] : []
  }), (h) => h.places[0].page)
  return [...hints].sort((a, b) => a[0] - b[0]).flatMap(([page, list]) => {
    const picture = gray(page), view = views[page], { codes, boxes, hidden, unsure } = content.pages[page]
    const onPicture = (b: Box): Rect => { const s = toShares(view, b); return { left: s.x1 * picture.width, top: s.y1 * picture.height, right: s.x2 * picture.width, bottom: s.y2 * picture.height } }
    const boxOf = (i: number): Box => ({ left: boxes[i * 4], bottom: boxes[i * 4 + 1], right: boxes[i * 4 + 2], top: boxes[i * 4 + 3] })
    const printed: Rect[] = []
    for (let i = 0; i < codes.length; i++) if (codes[i] > 32 && !hidden?.[i] && !unsure?.[i] && boxes[i * 4 + 2] > boxes[i * 4]) printed.push(onPicture(boxOf(i)))
    // A pen stroke makes the words it crosses taller. The lowest letter shows best where the line is.
    const lineOf = (h: { start: number; end: number }) => Array.from({ length: h.end - h.start }, (_, k) => content.from[h.start + k]).filter((i) => codes[i] > 32 && boxes[i * 4 + 2] > boxes[i * 4])
      .map((i) => onPicture(boxOf(i))).reduce((a, b) => (Math.min(b.right - b.left, b.bottom - b.top) > 0 && b.bottom - b.top < a.bottom - a.top ? b : a))
    const at = list.map((h): Hint => ({ kind: h.kind, box: h.torn ? { ...onPicture(h.places[0].box), top: lineOf(h).top, bottom: lineOf(h).bottom } : onPicture(h.places[0].box), turns: direction(onPicture(boxOf(content.from[h.start])), onPicture(boxOf(content.to[h.end - 1]))) }))
    return findInk(picture, picture.width / widths[page], printed, at).map((r) => ({
      page, vertical: false, box: fromShares(view, { x1: r.left / picture.width, y1: r.top / picture.height, x2: r.right / picture.width, y2: r.bottom / picture.height }),
    }))
  })
}

/** Quarter turns to the right between normal text and text that runs from `a` to `b`. */
function direction(a: Rect, b: Rect): number {
  const dx = b.left + b.right - a.left - a.right, dy = b.top + b.bottom - a.top - a.bottom
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 2 : 0) : dy > 0 ? 1 : 3
}
