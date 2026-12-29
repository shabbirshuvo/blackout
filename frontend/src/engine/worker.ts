/// <reference lib="webworker" />
import { init } from '@embedpdf/pdfium'
import pdfiumUrl from '@embedpdf/pdfium/pdfium.wasm?url'
import * as ort from 'onnxruntime-web/wasm'
import ortUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import readerUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm?url'
import { Engine } from './engine.ts'
import { Model } from './model.ts'
import { Reader } from './ocr.ts'
import { PdfError } from './pdf.ts'
import type { Request, Response } from './protocol.ts'
import { MODEL_VERSION } from './version.ts'

const MODEL = `${import.meta.env.BASE_URL}models/${MODEL_VERSION}/`

async function load(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const get = async (cache: RequestCache) => {
    const answer = await fetch(url, { cache })
    // A missing file is often answered with the start page.
    if (!answer.ok || answer.headers.get('content-type')?.includes('text/html')) throw new Error('file missing: ' + url)
    return new Uint8Array(await answer.arrayBuffer())
  }
  // In private windows the cache of the browser can be too small for the model and break off the download. Then once more without it.
  return get('default').catch(() => get('no-store'))
}

async function loadModel() {
  // Safari's engine (all browsers on an iPhone) sometimes crashed with several cores, and the open document was lost.
  const safari = /AppleWebKit\//.test(navigator.userAgent) && !/Chrom(e|ium)\//.test(navigator.userAgent)
  // Only possible with the two Cross-Origin headers of our server (shared/headers.json). Otherwise one core.
  ort.env.wasm.numThreads = self.crossOriginIsolated && !safari ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1
  ort.env.wasm.wasmPaths = { wasm: new URL(ortUrl, self.location.href).href }
  const [model, tokenizer, config] = await Promise.all([load(MODEL + 'model.onnx'), load(MODEL + 'tokenizer.json'), load(MODEL + 'config.json')])
  const text = new TextDecoder()
  return Model.load(ort, { model, tokenizer: text.decode(tokenizer), config: text.decode(config) })
}

async function loadReader() {
  const [wasm, german] = await Promise.all([load(readerUrl), load(`${import.meta.env.BASE_URL}models/${MODEL_VERSION}/deu.traineddata`)])
  return Reader.load({ wasm, german })
}

async function start() {
  const lib = await init({ wasmBinary: (await load(pdfiumUrl)).buffer })
  lib.PDFiumExt_Init()
  const model = loadModel()
  model.catch(() => {}) // reported when somebody needs the model
  const reader = loadReader()
  reader.catch(() => {})
  return new Engine(lib, model, reader)
}

const send = (message: Response, move: Transferable[] = []) => self.postMessage(message, { transfer: move })

async function answer({ id, name, input }: Request) {
  const e = await engine!
  if (name === 'ready') { await e.ready(); return send({ id, type: 'done', output: null }) }
  if (name === 'open') return send({ id, type: 'done', output: e.open(input.bytes, input.password, (share) => send({ id, type: 'progress', share })) })
  if (name === 'find') return send({ id, type: 'done', output: await e.find((share) => send({ id, type: 'progress', share })) })
  if (name === 'search') return send({ id, type: 'done', output: e.search(input.words, input.fromStart) })
  if (name === 'render') {
    const picture = e.render(input.version, input.page, input.width)
    return send({ id, type: 'done', output: picture }, [picture.pixels.buffer])
  }
  const output = await e.clean(input.spans, input.areas)
  // Copied, not handed over: the engine still needs the file to show its pages.
  send({ id, type: 'done', output })
}

/** The model library starts this same file again for its extra cores. Those copies must not become engines themselves. */
const helper = self.name.startsWith('em-pthread')
const engine = helper ? null : start()
engine?.catch(() => {})

// One after the other, because all of them use the same open document.
let queue = Promise.resolve()
if (!helper) self.onmessage = ({ data }: MessageEvent<Request>) => {
  // Only a code goes back. The text of an error could contain parts of the document.
  queue = queue.then(() => answer(data)).catch((error) => send({ id: data.id, type: 'error', code: error instanceof PdfError ? error.code : 'failed' }))
}

// The page shows visitors how many files were asked for while their document was open.
if (!helper) new PerformanceObserver((list) => {
  self.postMessage({ id: 0, type: 'requests', times: list.getEntries().map((e) => performance.timeOrigin + e.startTime) } satisfies Response)
}).observe({ type: 'resource', buffered: true })
