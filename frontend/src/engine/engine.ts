// The whole way of one document: open, find, clean, check. Knows nothing about the page or the worker.
import type { WrappedPdfiumModule } from '@embedpdf/pdfium'
import type { Model } from './model.ts'
import type { Reader } from './ocr.ts'
import { Pdf } from './pdf.ts'
import { complete } from './find.ts'
import { addWords, readPage } from './scan.ts'
import { findWords } from './search.ts'
import { findSignatures } from './signatures.ts'
import { buildText, hiddenSpans, isJunk, marked, placesOf, spansIn, wholeReadWords, type Letters, type ReadText } from './text.ts'
import type { Version } from './protocol.ts'
import type { Area, CheckReport, DocumentInfo, Finding, Found, Picture, Span } from './types.ts'
import { verify } from './verify.ts'

const NOTHING: Letters = { codes: new Uint32Array(), boxes: new Float32Array(), vertical: new Uint8Array() }

export interface Cleaned { file: Uint8Array; report: CheckReport }

export class Engine {
  private readonly lib: WrappedPdfiumModule
  private readonly model: Promise<Model>
  private readonly reader: Promise<Reader>
  private open_: { pdf: Pdf; info: DocumentInfo; content: ReadText; junk: number[]; clean?: Pdf } | null = null
  private nextId = 0

  constructor(lib: WrappedPdfiumModule, model: Promise<Model>, reader: Promise<Reader>) { this.lib = lib; this.model = model; this.reader = reader }

  async ready() { await Promise.all([this.model, this.reader]) }

  open(bytes: Uint8Array, password = '', progress?: (share: number) => void): DocumentInfo {
    this.open_?.pdf.close(); this.open_?.clean?.close()
    this.open_ = null
    const pdf = new Pdf(this.lib, bytes, password)
    try {
      const { info, content } = pdf.read(progress)
      const junk = content.pages.flatMap((letters, p) => (isJunk(letters) ? [p] : []))
      this.open_ = { pdf, info, content, junk }
      return info
    } catch (error) { pdf.close(); throw error }
  }

  private get current() {
    if (!this.open_) throw new Error('no document is open')
    return this.open_
  }

  async find(progress?: (share: number) => void): Promise<Found> {
    const current = this.current, { pdf, info } = current, read: number[] = []
    // 1. Read what stands in pictures.
    if (current.junk.length) current.content = buildText(current.content.pages.map((letters, p) => (current.junk.includes(p) ? NOTHING : letters)))
    const todo = info.pages.flatMap(({ letters }, page) => { const parts = pdf.pictures(page, current.content.pages[page], current.junk.includes(page) ? 0 : letters); return parts.length ? [{ page, parts }] : [] })
    const reading = todo.length ? Math.min(0.9, todo.length / (todo.length + info.pages.length * 0.5)) : 0
    if (todo.length) {
      const reader = await this.reader, pages = [...current.content.pages]
      for (const [n, { page, parts }] of todo.entries()) {
        const words = readPage(reader, pdf.gray(page), info.pages[page].view, parts)
        const more = addWords(pages[page], words)
        if (more !== pages[page]) { pages[page] = more; read.push(page) }
        progress?.((reading * (n + 1)) / todo.length)
      }
      current.content = buildText(pages)
    }
    // 2. Find personal data. Text that nobody sees is deleted anyway and needs no box.
    const { text } = current.content, hidden = marked(current.content, 'hidden')
    const found = await (await this.model).find(text, undefined, (share) => progress?.(reading + share * (1 - reading)))
    const findings = wholeReadWords(current.content, complete(text, found))
      .filter((s) => hidden.subarray(s.start, s.end).includes(0)).map((s) => this.describe(s))
    // 3. Signatures are ink, not text.
    const { content } = current, signatures = findSignatures(content, info.pages.map((p) => p.view), info.pages.map((p) => p.width), (p) => pdf.gray(p))
    findings.push(...signatures.map((place): Finding => ({ start: -1, end: -1, kind: 'SIGN', id: this.nextId++, text: '', places: [place] })))
    return { findings, read, unreadable: [...new Set([...info.unreadable, ...current.junk])].filter((p) => !read.includes(p)).sort((a, b) => a - b) }
  }

  private describe(s: Span): Finding {
    const { content } = this.current
    return { ...s, id: this.nextId++, text: content.text.slice(s.start, s.end), places: placesOf(content, s.start, s.end) }
  }

  /** Every place where these words stand, in capitals or not. */
  search(words: string, fromStart = false): Finding[] {
    return findWords(this.current.content.text, words, fromStart).map((s) => this.describe(s)).filter((f) => f.places.length)
  }

  render(version: Version, page: number, width: number): Picture {
    const { pdf, clean } = this.current, from = version === 'clean' ? clean : pdf
    if (!from) throw new Error('nothing was cleaned yet')
    return from.render(page, width)
  }

  /** The file is only good to hand out when `report.ok` is true. */
  async clean(chosen: Span[], areas: Area[] = []): Promise<Cleaned> {
    const current = this.current, { pdf, content } = current, unseen = hiddenSpans(content)
    const spans = [...chosen, ...areas.flatMap((a) => spansIn(content, a))]
    const places = spans.flatMap((s) => placesOf(content, s.start, s.end))
    const { file, pictures } = pdf.redact(places, areas, unseen.flatMap((s) => placesOf(content, s.start, s.end)), current.junk)
    current.clean?.close()
    const clean = current.clean = new Pdf(this.lib, file)
    const boxes = [...places, ...areas.map((a) => ({ ...a, vertical: false }))]
    const report = await verify(content, [...spans, ...unseen], boxes, clean.read().content, file, pictures)
    // A page that became a picture must be nothing but that picture.
    return { file, report: { ...report, ok: report.ok && pictures.every((p) => clean.isOnePicture(p)) } }
  }
}
