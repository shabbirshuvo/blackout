// Reads text with positions from a PDF, deletes parts of it and writes a clean new file.
import type { WrappedPdfiumModule } from '@embedpdf/pdfium'
import type { Gray } from './ocr.ts'
import { barOf, buildText, covers, hiddenSpans, holds, toShares, type Letters, type ReadText } from './text.ts'
import { stripPageExtras } from './raw.ts'
import type { Area, Box, DocumentInfo, Picture, Place, View } from './types.ts'

type PdfProblem = 'password' | 'broken' | 'failed' | 'large'
export class PdfError extends Error {
  readonly code: PdfProblem
  constructor(code: PdfProblem) { super(code); this.code = code }
}

type Pdfium = WrappedPdfiumModule
const PASSWORD_ERROR = 4
const PATH = 2, IMAGE = 3, SHADING = 4, FORM = 5
const RED_FIRST = 0x10
/** Notes that show nothing of their text on the page: sticky note, link, pop-up, attached file, sound, film and similar. */
const NOT_ON_PAGE = new Set([1, 2, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 27])
const WIDGET = 20
/** Good for the text reader and fast. */
export const READ_DOTS = 200
/** Pictures smaller than this share of the page are not read. */
const SMALL_PICTURE = 0.03
/** Sharp enough to read small print. Very large pages get fewer points, so that memory is enough. */
/** Writing a page again takes the square of its parts: 3 seconds for 3,000, but 45 for 11,000. A picture takes less than one. */
const MOST_PARTS = 4000
const POINTS_PER_UNIT = 200 / 72, MOST_POINTS = 16e6

export class Pdf {
  private readonly lib: Pdfium
  private readonly bytes: Uint8Array
  private readonly password: string
  private readonly at: number
  /** 0 after closing. */
  private doc: number

  /** Stays open until `close`, so that long documents are not loaded again for every page. */
  constructor(lib: Pdfium, bytes: Uint8Array, password = '') {
    this.lib = lib; this.bytes = bytes; this.password = password
    this.at = lib.pdfium.wasmExports.malloc(bytes.length)
    if (!this.at) throw new PdfError('large')
    lib.pdfium.HEAPU8.set(bytes, this.at)
    this.doc = lib.FPDF_LoadMemDocument(this.at, bytes.length, password)
    if (!this.doc) {
      const code = lib.FPDF_GetLastError() === PASSWORD_ERROR ? 'password' : 'broken'
      this.close()
      throw new PdfError(code)
    }
    try { for (let p = 0; p < this.count; p++) this.flatten(p) } catch (error) { this.close(); throw error }
  }

  close() {
    if (this.doc) this.lib.FPDF_CloseDocument(this.doc)
    if (this.at) this.lib.pdfium.wasmExports.free(this.at)
    Object.assign(this, { doc: 0, at: 0 })
  }

  private get count() { return this.lib.FPDF_GetPageCount(this.doc) }

  /** Filled form fields, stamps and text boxes become a normal part of the page. Then they are found and deleted like everything else. */
  private flatten(number: number) {
    const { lib, doc } = this
    let n = lib.EPDFPage_GetAnnotCountRaw(doc, number)
    if (n <= 0) return
    this.withPage(doc, number, (page) => {
      for (n--; n >= 0; n--) {
        const note = lib.FPDFPage_GetAnnot(page, n)
        if (!note) continue
        const kind = lib.FPDFAnnot_GetSubtype(note)
        // Some programs save only the value of a field and leave the drawing to the viewer.
        if (kind === WIDGET && !lib.EPDFAnnot_HasAppearanceStream(note, 0)) lib.EPDFAnnot_GenerateFormFieldAP(note)
        lib.FPDFPage_CloseAnnot(note)
        if (NOT_ON_PAGE.has(kind)) lib.FPDFPage_RemoveAnnot(page, n)
      }
      lib.FPDFPage_Flatten(page, 0)
    })
  }

  private withPage<T>(doc: number, number: number, use: (page: number) => T): T {
    const page = this.lib.FPDF_LoadPage(doc, number)
    if (!page) throw new PdfError('broken')
    try { return use(page) } finally { this.lib.FPDF_ClosePage(page) }
  }

  /** All letters of all pages, in reading order, with their boxes. */
  read(progress?: (share: number) => void): { info: DocumentInfo; content: ReadText } {
    const { lib, doc, count } = this, { malloc, free } = lib.pdfium.wasmExports
    const info: DocumentInfo = { pages: [], unreadable: [], attachments: Math.max(0, lib.FPDFDoc_GetAttachmentCount(doc)), hidden: [] }, all: Letters[] = [], box = malloc(16)
    try {
      for (let p = 0; p < count; p++) this.withPage(doc, p, (page) => {
        const text = lib.FPDFText_LoadPage(page), count = Math.max(0, lib.FPDFText_CountChars(text))
        const letters: Letters = { codes: new Uint32Array(count), boxes: new Float32Array(count * 4), vertical: new Uint8Array(count) }
        let real = 0
        for (let i = 0; i < count; i++) {
          const code = lib.FPDFText_GetUnicode(text, i)
          letters.codes[i] = code
          if (lib.FPDFText_IsGenerated(text, i) === 1 || !lib.FPDFText_GetLooseCharBox(text, i, box)) continue
          const h = new DataView(lib.pdfium.HEAPU8.buffer, box, 16)
          // FS_RECTF: left, top, right, bottom
          const [l, t, r, b] = [0, 4, 8, 12].map((o) => h.getFloat32(o, true))
          letters.boxes.set([Math.min(l, r), Math.min(t, b), Math.max(l, r), Math.max(t, b)], i * 4)
          letters.vertical[i] = Math.abs(Math.sin(lib.FPDFText_GetCharAngle(text, i))) > 0.7 ? 1 : 0
          if (code > 32) real++
        }
        lib.FPDFText_ClosePage(text)
        const view = this.view(page)
        if (real) letters.hidden = this.unseen(page, letters, view)
        const seen = real - (letters.hidden?.reduce((n, h, i) => n + (h && letters.codes[i] > 32 ? 1 : 0), 0) ?? 0)
        all.push(letters)
        info.pages.push({ width: lib.FPDF_GetPageWidthF(page), height: lib.FPDF_GetPageHeightF(page), letters: seen, view })
        if (!seen) info.unreadable.push(p)
        progress?.((p + 1) / count)
      })
    } finally { free(box) }
    const content = buildText(all)
    info.hidden = hiddenSpans(content).map((s) => content.text.slice(s.start, s.end))
    return { info, content }
  }

  /** Letters that nobody can see: white on white, under a black bar, on a layer that is off, or outside of the page. */
  private unseen(page: number, { codes, boxes }: Letters, view: View): Uint8Array {
    const { lib } = this, w = lib.FPDF_GetPageWidthF(page), h = lib.FPDF_GetPageHeightF(page), scale = Math.min(2, Math.sqrt(2.5e6 / (w * h)))
    const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale)), hidden = new Uint8Array(codes.length)
    this.draw(page, width, height, 0, (bitmap) => {
      const from = lib.FPDFBitmap_GetBuffer(bitmap), stride = lib.FPDFBitmap_GetStride(bitmap), heap = lib.pdfium.HEAPU8
      const plain = (i: number) => {
        const { x1, y1, x2, y2 } = toShares(view, { left: boxes[i * 4], bottom: boxes[i * 4 + 1], right: boxes[i * 4 + 2], top: boxes[i * 4 + 3] })
        // The edge is left out: the line of a table next to the letter is not the letter.
        const dx = (x2 - x1) * 0.05, dy = (y2 - y1) * 0.12
        const [a, b] = [Math.max(0, Math.floor((x1 + dx) * width)), Math.min(width, Math.ceil((x2 - dx) * width))], [c, d] = [Math.max(0, Math.floor((y1 + dy) * height)), Math.min(height, Math.ceil((y2 - dy) * height))]
        if (a >= b || c >= d) return true
        const first = from + c * stride + a * 4
        for (let y = c; y < d; y++) for (let x = a, at = from + y * stride + a * 4; x < b; x++, at += 4)
          if (Math.abs(heap[at] - heap[first]) > 6 || Math.abs(heap[at + 1] - heap[first + 1]) > 6 || Math.abs(heap[at + 2] - heap[first + 2]) > 6) return false
        return true
      }
      // Whole words only. A dot can be too fine to be drawn.
      for (let i = 0; i < codes.length; ) {
        if (codes[i] <= 32) { i++; continue }
        let end = i, all = true
        for (; end < codes.length && codes[end] > 32; end++) if (all && !plain(end)) all = false
        if (all) hidden.fill(1, i, end)
        i = end
      }
    })
    return hidden
  }

  /** The parts of a page where text may stand in a picture. They cover the whole page if it has no text at all. */
  pictures(number: number, { codes, boxes }: Letters, letters: number): Box[] {
    const { lib } = this
    return this.withPage(this.doc, number, (page) => {
      const n = lib.FPDFPage_CountObjects(page), all: Box = { left: -1e6, bottom: -1e6, right: 1e6, top: 1e6 }
      if (!letters) return n > 0 ? [all] : []
      const { malloc, free } = lib.pdfium.wasmExports, at = malloc(16), found: Box[] = [], size = lib.FPDF_GetPageWidthF(page) * lib.FPDF_GetPageHeightF(page)
      const isPicture = (object: number): boolean => lib.FPDFPageObj_GetType(object) === IMAGE || (lib.FPDFPageObj_GetType(object) === FORM
        && Array.from({ length: lib.FPDFFormObj_CountObjects(object) }, (_, i) => lib.FPDFFormObj_GetObject(object, i)).some(isPicture))
      for (let i = 0; i < n; i++) {
        const object = lib.FPDFPage_GetObject(page, i)
        if (!isPicture(object) || !lib.FPDFPageObj_GetBounds(object, at, at + 4, at + 8, at + 12)) continue
        const [left, bottom, right, top] = new Float32Array(lib.pdfium.HEAPU8.buffer, at, 4), share = Math.min(1, ((right - left) * (top - bottom)) / size)
        if (share < SMALL_PICTURE) continue
        let inside = 0
        for (let k = 0; k < codes.length; k++) if (codes[k] > 32 && holds({ left, bottom, right, top }, { left: boxes[k * 4], bottom: boxes[k * 4 + 1], right: boxes[k * 4 + 2], top: boxes[k * 4 + 3] })) inside++
        // Many scanners put the text they have read under the picture. That is good enough.
        if (inside < 100 * share + 5) found.push({ left, bottom, right, top })
      }
      free(at)
      return found
    })
  }

  /** The page in grey, for the text reader. */
  gray(number: number): Gray {
    const { lib } = this
    return this.withPage(this.doc, number, (page) => {
      const w = lib.FPDF_GetPageWidthF(page), h = lib.FPDF_GetPageHeightF(page), scale = Math.min(READ_DOTS / 72, Math.sqrt(MOST_POINTS / (w * h)))
      const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale))
      return this.draw(page, width, height, 0, (bitmap) => {
        const from = lib.FPDFBitmap_GetBuffer(bitmap), stride = lib.FPDFBitmap_GetStride(bitmap), heap = lib.pdfium.HEAPU8, points = new Uint8Array(width * height)
        for (let y = 0, i = 0; y < height; y++) for (let x = 0, at = from + y * stride; x < width; x++, i++, at += 4) points[i] = (heap[at] * 29 + heap[at + 1] * 150 + heap[at + 2] * 77) >> 8
        return { width, height, points }
      })
    })
  }

  /** Where the page is shown. Pages can be turned, or start somewhere else than at 0, 0. */
  private view(page: number): View {
    const { lib } = this, { malloc, free } = lib.pdfium.wasmExports, at = malloc(8), size = 1e6, step = 100
    const show = (x: number, y: number) => {
      lib.FPDF_PageToDevice(page, 0, 0, size, size, 0, x, y, at, at + 4)
      const h = new DataView(lib.pdfium.HEAPU8.buffer, at, 8)
      return [h.getInt32(0, true) / size, h.getInt32(4, true) / size]
    }
    const [e, f] = show(0, 0), [ax, ay] = show(step, 0), [cx, cy] = show(0, step)
    free(at)
    return [(ax - e) / step, (ay - f) / step, (cx - e) / step, (cy - f) / step, e, f]
  }

  /** Draws the loaded page into a new bitmap, without comments, exactly as the cleaned file will show it. */
  private draw<T>(page: number, width: number, height: number, flags: number, use: (bitmap: number) => T): T {
    const { lib } = this, bitmap = lib.FPDFBitmap_Create(width, height, 0)
    if (!bitmap) throw new PdfError('failed')
    try {
      lib.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff)
      lib.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, flags)
      return use(bitmap)
    } finally { lib.FPDFBitmap_Destroy(bitmap) }
  }

  render(number: number, width: number): Picture {
    const { lib } = this
    return this.withPage(this.doc, number, (page) => {
      const [w, h] = [lib.FPDF_GetPageWidthF(page), lib.FPDF_GetPageHeightF(page)]
      const scale = Math.min(width / w, Math.sqrt(MOST_POINTS / (w * h)))
      const [x, y] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))]
      return this.draw(page, x, y, RED_FIRST, (bitmap) => {
        const from = lib.FPDFBitmap_GetBuffer(bitmap), pixels = new Uint8ClampedArray(x * y * 4)
        pixels.set(lib.pdfium.HEAPU8.subarray(from, from + pixels.length))
        for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255
        return { width: x, height: y, pixels }
      })
    })
  }

  /** Is there a picture or drawing under the box? Deleting text does not change it, so it would still show what the box hides. */
  private overPicture(page: number, boxes: Box[]): boolean {
    if (!boxes.length) return false
    const { lib } = this, { malloc, free } = lib.pdfium.wasmExports, at = malloc(24)
    const four = () => [...new Float32Array(lib.pdfium.HEAPU8.buffer, at, 4)]
    /** `m` brings positions inside of a building block to the page. */
    const hides = (object: number, m: number[], depth: number): boolean => {
      const type = lib.FPDFPageObj_GetType(object)
      if (type === FORM && depth < 8) {
        if (!lib.FPDFPageObj_GetMatrix(object, at)) return true
        const [a, b, c, d, e, f] = new Float32Array(lib.pdfium.HEAPU8.buffer, at, 6), [A, B, C, D, E, F] = m
        const inner = [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F]
        for (let i = 0; i < lib.FPDFFormObj_CountObjects(object); i++) if (hides(lib.FPDFFormObj_GetObject(object, i), inner, depth + 1)) return true
        return false
      }
      const points = type === PATH ? lib.FPDFPath_CountSegments(object) : 0
      // Up to five points are lines and frames.
      if (!(type === IMAGE || type === SHADING || type === FORM || points > 5) || !lib.FPDFPageObj_GetBounds(object, at, at + 4, at + 8, at + 12)) return false
      const [l, lower, r, upper] = four(), x = [l, r].flatMap((v) => [lower, upper].map((w) => v * m[0] + w * m[2] + m[4])), y = [l, r].flatMap((v) => [lower, upper].map((w) => v * m[1] + w * m[3] + m[5]))
      const [left, right, bottom, top] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]
      // A frame around the whole box tells nothing, with round corners or in 3D like many form fields.
      const frame = (b: Box) => points > 0 && points <= 20 && left <= b.left + 1 && right >= b.right - 1 && bottom <= b.bottom + 1 && top >= b.top - 1
      return boxes.some((b) => left < b.right && right > b.left && bottom < b.top && top > b.bottom && !frame(b))
    }
    try {
      for (let i = 0; i < lib.FPDFPage_CountObjects(page); i++) if (hides(lib.FPDFPage_GetObject(page, i), [1, 0, 0, 1, 0, 0], 0)) return true
      return false
    } finally { free(at) }
  }

  /** Drawings and pictures that lie completely under a box are taken out. Then the page can stay text. */
  private deleteDrawings(page: number, boxes: Box[]) {
    const { lib } = this, { malloc, free } = lib.pdfium.wasmExports, at = malloc(16)
    for (let i = lib.FPDFPage_CountObjects(page) - 1; i >= 0; i--) {
      const object = lib.FPDFPage_GetObject(page, i)
      if (![PATH, IMAGE, SHADING].includes(lib.FPDFPageObj_GetType(object)) || !lib.FPDFPageObj_GetBounds(object, at, at + 4, at + 8, at + 12)) continue
      const [left, bottom, right, top] = new Float32Array(lib.pdfium.HEAPU8.buffer, at, 4)
      if (boxes.some((b) => left >= b.left && right <= b.right && bottom >= b.bottom && top <= b.top) && lib.FPDFPage_RemoveObject(page, object)) lib.FPDFPageObj_Destroy(object)
    }
    free(at)
  }

  /** Puts a picture of the loaded page behind it. When the page itself is deleted, what was under a black box is really gone. */
  private drawAsPicture(page: number, number: number) {
    const { lib, doc } = this, [w, h] = [lib.FPDF_GetPageWidthF(page), lib.FPDF_GetPageHeightF(page)]
    const scale = Math.min(POINTS_PER_UNIT, Math.sqrt(MOST_POINTS / (w * h)))
    this.draw(page, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), 0, (bitmap) => {
      const fresh = lib.FPDFPage_New(doc, number + 1, w, h), image = lib.FPDFPageObj_NewImageObj(doc)
      try {
        if (!lib.FPDFImageObj_SetBitmap(0, 0, image, bitmap) || !lib.FPDFImageObj_SetMatrix(image, w, 0, 0, h, 0, 0)) throw new PdfError('failed')
        lib.FPDFPage_InsertObject(fresh, image)
        if (!lib.FPDFPage_GenerateContent(fresh)) throw new PdfError('failed')
      } finally { lib.FPDF_ClosePage(fresh) }
    })
  }

  isOnePicture(number: number): boolean {
    const { lib } = this
    return this.withPage(this.doc, number, (page) => lib.FPDFPage_CountObjects(page) === 1 && lib.FPDFPageObj_GetType(lib.FPDFPage_GetObject(page, 0)) === IMAGE)
  }

  /**
   * Deletes everything inside the places and areas, draws a black box there and returns a new file with nothing but the pages.
   * The text inside the areas must also be given as places, line by line. `unseen` is deleted without a box.
   * The pages `asPicture` become pictures in any case.
   */
  redact(places: Place[], areas: Area[] = [], unseen: Place[] = [], asPicture: number[] = []): { file: Uint8Array; pictures: number[] } {
    // The open document stays as it is, because the user may come back and change something.
    const work = new Pdf(this.lib, this.bytes, this.password)
    let first: Uint8Array, pictures: number[]
    try { ({ first, pictures } = work.change(places, areas, unseen, asPicture)) } finally { work.close() }
    // Pages can carry previews and notes of other programs. They are cut out, and a second copy leaves their contents behind.
    const second = new Pdf(this.lib, stripPageExtras(first))
    try { return { file: second.copyPages(), pictures } } finally { second.close() }
  }

  private change(places: Place[], areas: Area[], unseen: Place[], asPicture: number[]): { first: Uint8Array; pictures: number[] } {
    const { lib, doc } = this, pictures: number[] = [], on = <T extends { page: number }>(list: T[]) => Map.groupBy(list, (x) => x.page)
    const [linesOn, ownOn, unseenOn] = [on(places), on(areas), on(unseen)]
    // From the last page to the first, because a picture takes the place of its page.
    for (let p = this.count - 1; p >= 0; p--) if (this.withPage(doc, p, (page) => {
      const lines = linesOn.get(p) ?? [], own = ownOn.get(p) ?? [], quiet = unseenOn.get(p) ?? [], here = [...lines, ...own]
      if (own.length) this.deleteDrawings(page, own.map((a) => a.box))
      const picture = asPicture.includes(p) || lib.FPDFPage_CountObjects(page) > MOST_PARTS || this.overPicture(page, here.map((x) => x.box))
      this.deleteText(page, [...lines, ...quiet])
      if (here.length || quiet.length) this.deleteLeftovers(page, [...here, ...quiet])
      for (const box of [...lines.map(barOf), ...own.map((a) => a.box)]) this.drawBox(page, box)
      // Comments and links can repeat what was deleted.
      for (let a = lib.EPDFPage_GetAnnotCountRaw(doc, p) - 1; a >= 0; a--) lib.EPDFPage_RemoveAnnotRaw(doc, p, a)
      if (picture) this.drawAsPicture(page, p)
      else if (!lib.FPDFPage_GenerateContent(page)) throw new PdfError('failed')
      return picture
    })) { lib.FPDFPage_Delete(doc, p); pictures.push(p) }
    // Compared after deleting: a layer that held nothing but text is empty by now, and its page can stay text.
    for (const p of this.differentInCopy()) if (!pictures.includes(p)) {
      this.withPage(doc, p, (page) => this.drawAsPicture(page, p))
      lib.FPDFPage_Delete(doc, p)
      pictures.push(p)
    }
    pictures.sort((a, b) => a - b)
    return { first: this.copyPages(), pictures }
  }

  /** A copy forgets which layers are switched off. Such pages would suddenly show more than before. */
  private differentInCopy(): Set<number> {
    const { lib } = this, copy = new Pdf(lib, this.copyPages()), found = new Set<number>()
    try {
      for (let p = 0; p < this.count; p++) {
        const small = (pdf: Pdf) => pdf.withPage(pdf.doc, p, (page) => {
          const w = 240, h = Math.max(1, Math.min(2000, Math.round((w * lib.FPDF_GetPageHeightF(page)) / lib.FPDF_GetPageWidthF(page))))
          return pdf.draw(page, w, h, 0, (bitmap) => { const from = lib.FPDFBitmap_GetBuffer(bitmap); return lib.pdfium.HEAPU8.slice(from, from + w * h * 4) })
        })
        const [a, b] = [small(this), small(copy)]
        if (a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]) > 24)) found.add(p)
      }
    } finally { copy.close() }
    return found
  }

  /** Dots and commas are too low for the strip through the middle of the line. They go one by one, with their own small box. */
  private deleteLeftovers(page: number, places: { box: Box }[]) {
    const { lib } = this, { malloc, free } = lib.pdfium.wasmExports, at = malloc(48)
    for (let round = 0; round < 3; round++) {
      const text = lib.FPDFText_LoadPage(page), rest: Box[] = []
      for (let i = 0; i < lib.FPDFText_CountChars(text); i++) {
        if (lib.FPDFText_GetUnicode(text, i) <= 32 || lib.FPDFText_IsGenerated(text, i) === 1 || !lib.FPDFText_GetLooseCharBox(text, i, at)) continue
        const [l, t, r, b] = new Float32Array(lib.pdfium.HEAPU8.buffer, at, 4)
        if (!places.some(({ box }) => covers(box, { left: l, bottom: b, right: r, top: t }))) continue
        if (!lib.FPDFText_GetCharBox(text, i, at, at + 8, at + 16, at + 24)) continue
        const [left, right, bottom, top] = new Float64Array(lib.pdfium.HEAPU8.buffer, at, 4)
        if (right > left && top > bottom) rest.push({ left, right, bottom, top })
      }
      lib.FPDFText_ClosePage(text)
      if (!rest.length) break
      this.deleteText(page, rest.map((box) => ({ box, vertical: false })))
    }
    free(at)
  }

  /** All at once, because the library writes the whole page again every time. */
  private deleteText(page: number, places: Pick<Place, 'box' | 'vertical'>[]) {
    if (!places.length) return
    const { lib } = this, { malloc, free } = lib.pdfium.wasmExports, at = malloc(places.length * 32)
    const corners = places.flatMap(({ box, vertical }) => {
      // Only the middle of the line. A letter goes as soon as it is touched, and so would letters of the next line.
      const [w, h] = [box.right - box.left, box.top - box.bottom], thin = 0.3, end = Math.min(0.5, (vertical ? h : w) * 0.1)
      const [dx, dy] = vertical ? [w * thin, end] : [end, h * thin]
      const [l, r, t, b] = [box.left + dx, box.right - dx, box.top - dy, box.bottom + dy]
      return [l, t, r, t, l, b, r, b]
    })
    new Float32Array(lib.pdfium.HEAPU8.buffer, at, corners.length).set(corners)
    // "false" can also mean that nothing was there. The check of the finished file decides.
    lib.EPDFText_RedactInQuads(page, at, places.length, true, false)
    free(at)
  }

  private drawBox(page: number, box: Box) {
    const { lib } = this
    const rect = lib.FPDFPageObj_CreateNewRect(box.left, box.bottom, box.right - box.left, box.top - box.bottom)
    lib.FPDFPageObj_SetFillColor(rect, 0, 0, 0, 255)
    lib.FPDFPath_SetDrawMode(rect, 1, false)
    lib.FPDFPage_InsertObject(page, rect)
  }

  /** A new file gets only the pages: no author, title, bookmarks, attachments or texts for screen readers. */
  private copyPages(): Uint8Array {
    const { lib, doc } = this, { malloc, free } = lib.pdfium.wasmExports
    const fresh = lib.FPDF_CreateNewDocument(), writer = lib.PDFiumExt_OpenFileWriter()
    try {
      if (!lib.FPDF_ImportPages(fresh, doc, '', 0) || !lib.PDFiumExt_SaveAsCopy(fresh, writer)) throw new PdfError('failed')
      const size = lib.PDFiumExt_GetFileWriterSize(writer), out = malloc(size)
      lib.PDFiumExt_GetFileWriterData(writer, out, size)
      const bytes = lib.pdfium.HEAPU8.slice(out, out + size)
      free(out)
      return bytes
    } finally { lib.PDFiumExt_CloseFileWriter(writer); lib.FPDF_CloseDocument(fresh) }
  }
}
