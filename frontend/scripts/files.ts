import { existsSync, readFileSync } from 'node:fs'
import * as ort from 'onnxruntime-web/wasm'
import { Model } from '../src/engine/model.ts'
import { Reader } from '../src/engine/ocr.ts'

export const root = new URL('../../', import.meta.url)
export const read = (path: string) => readFileSync(new URL(path, root))
const lines = (path: string) => read(path).toString('utf8').trim().split('\n')

export interface TestDocument { id: string; lang: 'de' | 'en' | 'news'; text: string; spans: { start: number; end: number; type: string }[] }
export const testDocuments = () => lines('lab/testset/documents.jsonl').map((line) => JSON.parse(line) as TestDocument)

/** Real newspaper sentences, only on this computer (lab/fetch.sh). Only names of people are marked. */
export const newsSentences = () => existsSync(new URL('lab/cache/news.jsonl', root)) ? lines('lab/cache/news.jsonl').map((line) => ({ ...JSON.parse(line), lang: 'news' }) as TestDocument) : []

const MODEL = 'lab/model/'
export function loadModel() {
  ort.env.wasm.numThreads = 1
  return Model.load(ort, { model: read(MODEL + 'model.onnx'), tokenizer: read(MODEL + 'tokenizer.json').toString('utf8'), config: read(MODEL + 'config.json').toString('utf8') })
}

export const loadReader = () => Reader.load({ wasm: read('frontend/node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm'), german: read('lab/ocr/deu.traineddata') })

export async function loadPdfium() {
  const { init } = await import('@embedpdf/pdfium')
  const wasm = read('frontend/node_modules/@embedpdf/pdfium/dist/pdfium.wasm')
  const lib = await init({ wasmBinary: new Uint8Array(wasm).buffer })
  lib.PDFiumExt_Init()
  return lib
}
