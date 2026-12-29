// Reads the text of scanned pages from their picture, with Tesseract (Apache-2.0). Knows nothing about PDF.
import createCore from 'tesseract.js-core/tesseract-core-simd-lstm.js'

/** One byte per point, 255 is white. */
export interface Gray { width: number; height: number; points: Uint8Array }
export interface Rect { left: number; top: number; right: number; bottom: number }
export interface Word { text: string; /** 0 to 100 */ sure: number; box: Rect; letters: { text: string; box: Rect }[]; endsLine: boolean }
export interface Reading { words: Word[]; /** Average of all letters, 0 if there are none. */ sure: number }

// Only what is used here. The package has no types.
interface Bounds { x0: number; y0: number; x1: number; y1: number }
interface Iterator { Begin(): void; Next(level: number): boolean; IsAtBeginningOf(level: number): boolean; IsAtFinalElement(level: number, element: number): boolean; GetUTF8Text(level: number): string; Confidence(level: number): number; getBoundingBox(level: number): Bounds }
interface Api { Init(path: null, language: string, mode: number): number; SetVariable(name: string, value: string): boolean; SetPageSegMode(mode: number): void; SetImageFile(turned: number, angle: number): number; Recognize(monitor: null): number; GetIterator(): Iterator; Clear(): void }
export interface Core { TessBaseAPI: new () => Api; FS: { writeFile(name: string, data: Uint8Array): void; unlink(name: string): void }; destroy(object: unknown): void }

const LINE = 2, WORD = 3, LETTER = 4, ONLY_LSTM = 1, AUTOMATIC = 3

export class Reader {
  private readonly core: Core
  private readonly api: Api
  private constructor(core: Core, api: Api) { this.core = core; this.api = api }

  static async load(files: { wasm: Uint8Array; german: Uint8Array }): Promise<Reader> {
    const quiet = () => {}
    const core = await (createCore as (options: object) => Promise<Core>)({ wasmBinary: files.wasm, print: quiet, printErr: quiet })
    core.FS.writeFile('deu.traineddata', files.german)
    const api = new core.TessBaseAPI()
    if (api.Init(null, 'deu', ONLY_LSTM)) throw new Error('text reader failed')
    core.FS.unlink('deu.traineddata')
    api.SetPageSegMode(AUTOMATIC)
    return new Reader(core, api)
  }

  read({ width, height, points }: Gray, dots = 300): Reading {
    const { core, api } = this, head = new TextEncoder().encode(`P5 ${width} ${height} 255\n`), file = new Uint8Array(head.length + points.length)
    file.set(head); file.set(points, head.length)
    core.FS.writeFile('/input', file)
    api.SetVariable('user_defined_dpi', String(dots))
    if (api.SetImageFile(1, 0) !== 0 || api.Recognize(null) !== 0) throw new Error('text reader failed')
    const at = api.GetIterator(), words: Word[] = []
    const rect = (level: number): Rect => { const b = at.getBoundingBox(level); return { left: b.x0, top: b.y0, right: b.x1, bottom: b.y1 } }
    at.Begin()
    do {
      const letter = at.GetUTF8Text(LETTER)
      if (!letter?.trim()) continue
      if (at.IsAtBeginningOf(WORD)) words.push({ text: at.GetUTF8Text(WORD).trim(), sure: at.Confidence(WORD), box: rect(WORD), letters: [], endsLine: false })
      const word = words[words.length - 1]
      if (!word) continue
      word.letters.push({ text: letter, box: rect(LETTER) })
      if (at.IsAtFinalElement(LINE, LETTER)) word.endsLine = true
    } while (at.Next(LETTER))
    core.destroy(at)
    api.Clear()
    core.FS.unlink('/input')
    const all = words.reduce((n, w) => n + w.letters.length, 0)
    return { words, sure: all ? words.reduce((n, w) => n + w.sure * w.letters.length, 0) / all : 0 }
  }
}
