// Finds signatures: thin, curved ink near a closing line ("Mit freundlichen Grüßen") or a label ("Unterschrift") that is not printed text.
// Works on the drawn page, so it does not matter whether the signature is lines, a pasted picture or part of a scan.
import type { Gray, Rect } from './ocr.ts'

/** Where a signature is expected, and in which direction the text next to it runs. */
export interface Hint { box: Rect; kind: 'closing' | 'label'; /** Quarter turns of the text to the right. */ turns: number }

const CLOSING = /\b(?:mit\s+(?:\S+\s+){0,2}?gr\S{1,3}en\b|(?:freundlich|best|viel|lieb|herzlich|sch[öo]n)\w*\s+gr\S{1,3}e?\b|hochachtungsvoll|(?:yours|your)\s+(?:sincerely|faithfully|truly)|sincerely|(?:kind|best|warm)\s+(?:regards|wishes)|(?:i\. ?[AV]\.|ppa\.|gez\.)(?=\s))/giu
const LABEL = /(?<!\p{L})(?:unterschrift(?:en)?|unterzeichne[rt]\w*|signatures?|signed(?:\s+by)?)(?!\p{L})/giu

/** What is left of a closing line when the pen runs through it: "Kind in", "LS Grüße". Only for text that was read from a picture. */
const TORN = /^[^\S\n]*(?:(?:mit|kind|yours|freundliche|beste|viele|liebe|herzliche)(?![\p{L}\p{N}]).{0,26}|(?:.{0,8}\s)?(?:gr[uü](?:ß|ss)en?|regards|sincerely|faithfully),?)[^\S\n]*$/gimu

export function hintsIn(text: string): { start: number; end: number; kind: Hint['kind']; torn?: boolean }[] {
  const all = (pattern: RegExp, kind: Hint['kind']) => [...text.matchAll(pattern)].map((m) => ({ start: m.index, end: m.index + m[0].length, kind }))
  // "This letter is valid without a signature" is a sentence, not a label.
  const isLabel = ({ start, end }: { start: number; end: number }) => {
    const from = text.lastIndexOf('\n', start) + 1, to = (text.indexOf('\n', end) + text.length + 1) % (text.length + 1), line = text.slice(from, to)
    return line.length <= 90 && !/(?<!\p{L})(?:ohne|keine[rn]?|nicht|without|no|not)(?!\p{L})/iu.test(line)
  }
  return [...all(CLOSING, 'closing'), ...all(LABEL, 'label').filter(isLabel), ...all(TORN, 'closing').map((h) => ({ ...h, torn: true }))]
}

/** Side of one cell in points of the PDF. Ink closer than `REACH` cells belongs together. */
const CELL = 1.5, REACH = 3
/** A straight line longer than this is a rule or a frame, not handwriting. */
const STRAIGHT = 36

/** `unit` is the number of picture points per PDF point. `printed` are the boxes of printed letters. */
export function findInk({ width, height, points }: Gray, unit: number, printed: Rect[], hints: Hint[]): Rect[] {
  if (!hints.length) return []
  const dark = darkPoints(points, width, height, Math.round(16 * unit))
  // Lines first, because a line under a letter would otherwise be cut into short pieces.
  dropStraight(dark, width, height, Math.round(STRAIGHT * unit))
  for (const r of printed) {
    const [x1, x2] = [Math.max(0, Math.floor(r.left)), Math.min(width, Math.ceil(r.right))]
    for (let y = Math.max(0, Math.floor(r.top)); y < Math.min(height, Math.ceil(r.bottom)); y++) if (x2 > x1) dark.fill(0, y * width + x1, y * width + x2)
  }
  const all = pieces(dark, width, height, Math.max(1, Math.round(CELL * unit))), found: Piece[] = all.filter((p) => looksWritten(p, unit) && hints.some((h) => isNear(p, h, unit)) && longestStroke(dark, width, p) > 11 * unit)
  // Dots, single letters and the ends of strokes next to a signature belong to it.
  for (let i = 0; i < found.length; i++) for (const p of all) if (!found.includes(p) && isPartOf(p, found[i], unit)) found.push(p)
  return join(found, 20 * unit).map(({ left, top, right, bottom }) => ({ left: Math.max(0, left - 2 * unit), top: Math.max(0, top - 2 * unit), right: Math.min(width, right + 2 * unit), bottom: Math.min(height, bottom + 2 * unit) }))
}

/** Dark compared with the paper around it, so that grey paper and shadows do not matter. */
function darkPoints(points: Uint8Array, width: number, height: number, block: number): Uint8Array {
  const dark = new Uint8Array(points.length), counts = new Uint32Array(256)
  for (let by = 0; by < height; by += block) for (let bx = 0; bx < width; bx += block) {
    const [ex, ey] = [Math.min(width, bx + block), Math.min(height, by + block)]
    counts.fill(0)
    for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) counts[points[y * width + x]]++
    let left = (ex - bx) * (ey - by) * 0.25, paper = 255
    while (paper > 0 && (left -= counts[paper]) > 0) paper--
    for (let y = by; y < ey; y++) for (let x = bx, i = y * width + bx; x < ex; x++, i++) if (points[i] < paper - 45) dark[i] = 1
  }
  return dark
}

function dropStraight(dark: Uint8Array, width: number, height: number, most: number) {
  const gone: number[] = []
  const scan = (lines: number, length: number, at: (line: number, k: number) => number) => {
    for (let line = 0; line < lines; line++) for (let k = 0, run = 0; k <= length; k++) {
      if (k < length && dark[at(line, k)]) { run++; continue }
      if (run >= most) for (let j = k - run; j < k; j++) gone.push(at(line, j))
      run = 0
    }
  }
  scan(height, width, (y, x) => y * width + x)
  scan(width, height, (x, y) => y * width + x)
  for (const i of gone) {
    dark[i] = 0
    // The soft edge of the line.
    for (const j of [i - 1, i + 1, i - width, i + width]) if (j >= 0 && j < dark.length) dark[j] = 0
  }
}

interface Piece extends Rect { ink: number; edge: number }

/** Ink that hangs together, or nearly. */
function pieces(dark: Uint8Array, width: number, height: number, cell: number): Piece[] {
  const w = Math.ceil(width / cell), h = Math.ceil(height / cell), ink = new Uint16Array(w * h), edge = new Uint16Array(w * h), seen = new Uint8Array(w * h)
  for (let y = 0; y < height; y++) for (let x = 0, i = y * width; x < width; x++, i++) if (dark[i]) {
    const c = Math.floor(y / cell) * w + Math.floor(x / cell)
    ink[c]++
    if (!x || !y || x === width - 1 || y === height - 1 || !dark[i - 1] || !dark[i + 1] || !dark[i - width] || !dark[i + width]) edge[c]++
  }
  const found: Piece[] = [], least = Math.max(2, cell * cell * 0.12)
  for (let first = 0; first < ink.length; first++) {
    if (seen[first] || ink[first] < least) continue
    const todo = [first], p = { x1: w, y1: h, x2: 0, y2: 0, ink: 0, edge: 0 }
    seen[first] = 1
    while (todo.length) {
      const c = todo.pop()!, x = c % w, y = (c - x) / w
      p.x1 = Math.min(p.x1, x); p.x2 = Math.max(p.x2, x); p.y1 = Math.min(p.y1, y); p.y2 = Math.max(p.y2, y); p.ink += ink[c]; p.edge += edge[c]
      for (let v = Math.max(0, y - REACH); v <= Math.min(h - 1, y + REACH); v++) for (let u = Math.max(0, x - REACH); u <= Math.min(w - 1, x + REACH); u++) {
        const n = v * w + u
        if (!seen[n] && ink[n] >= least) { seen[n] = 1; todo.push(n) }
      }
    }
    found.push({ left: p.x1 * cell, top: p.y1 * cell, right: (p.x2 + 1) * cell, bottom: (p.y2 + 1) * cell, ink: p.ink, edge: p.edge })
  }
  return found
}

/** Thin lines with much empty space between them. Logos, stamps with filled areas, codes and photos are not. */
function looksWritten({ left, top, right, bottom, ink, edge }: Piece, unit: number): boolean {
  const w = (right - left) / unit, h = (bottom - top) / unit, thick = (2 * ink) / Math.max(1, edge) / unit, length = ink / unit / unit / thick
  const long = Math.max(w, h), short = Math.min(w, h)
  return long >= 20 && long <= 320 && short >= 7 && short <= 130 && thick < 4.2 && ink / ((right - left) * (bottom - top)) < 0.42 && length > long * 1.1
}

/** The longer side of the largest piece of ink without any gap. Printed letters stand apart and are small, a pen draws on. */
function longestStroke(dark: Uint8Array, width: number, { left, top, right, bottom }: Rect): number {
  const x2 = Math.min(width, right), y2 = Math.min(dark.length / width, bottom), w = x2 - left, seen = new Uint8Array(w * (y2 - top))
  let longest = 0
  for (let first = 0; first < seen.length; first++) {
    if (seen[first] || !dark[(top + Math.floor(first / w)) * width + left + (first % w)]) continue
    const todo = [first]
    let [a, b, c, d] = [w, 0, seen.length, 0]
    seen[first] = 1
    while (todo.length) {
      const i = todo.pop()!, x = i % w, y = (i - x) / w
      a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y)
      for (let v = Math.max(0, y - 1); v <= Math.min(y2 - top - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
        const n = v * w + u
        if (!seen[n] && dark[(top + v) * width + left + u]) { seen[n] = 1; todo.push(n) }
      }
    }
    longest = Math.max(longest, b - a + 1, d - c + 1)
  }
  return longest
}

function isPartOf(p: Piece, sign: Piece, unit: number): boolean {
  const aside = Math.max(p.left - sign.right, sign.left - p.right) / unit, apart = Math.max(p.top - sign.bottom, sign.top - p.bottom) / unit
  const small = p.right - p.left < 120 * unit && p.bottom - p.top < Math.max(20 * unit, (sign.bottom - sign.top) * 1.5)
  return small && aside < 20 && apart < 4 && p.ink > 1.5 * unit * unit && (2 * p.ink) / Math.max(1, p.edge) / unit < 4.5
}

/** Is the middle of the piece where a signature belongs: below a closing line or around a label? */
function isNear(p: Rect, { box, kind, turns }: Hint, unit: number): boolean {
  let x = (p.left + p.right) / 2, y = (p.top + p.bottom) / 2, { left, top, right, bottom } = box
  // Turned back, as if the text ran from left to right.
  for (let k = 0; k < turns; k++) { [x, y] = [y, -x]; [left, top, right, bottom] = [top, -right, bottom, -left] }
  const [dx, below, above] = [(x - left) / unit, (y - bottom) / unit, (top - y) / unit]
  return kind === 'closing' ? dx > -30 && dx < 330 && below > -8 && below < 120 : dx > -60 && dx < 300 && above < 75 && below < 50
}

/** Pieces side by side are one signature. */
function join(list: Rect[], reach: number): Rect[] {
  const out: Rect[] = []
  for (let next of list) {
    for (let i = 0; i < out.length; i++) {
      const o = out[i]
      if (next.left - reach > o.right || o.left - reach > next.right || next.top - reach > o.bottom || o.top - reach > next.bottom) continue
      next = { left: Math.min(o.left, next.left), top: Math.min(o.top, next.top), right: Math.max(o.right, next.right), bottom: Math.max(o.bottom, next.bottom) }
      out.splice(i, 1); i = -1
    }
    out.push(next)
  }
  return out
}
