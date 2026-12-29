import type { InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import { Tokenizer, type Encoded } from './tokenizer.ts'
import { toSpans, translate, windows, type Labels } from './spans.ts'
import type { Span } from './types.ts'

type Ort = typeof import('onnxruntime-web/wasm')
export interface ModelFiles { model: Uint8Array; tokenizer: string; config: string }

/** The careful setting, see docs/RESULTS.md. */
export const CAREFUL = 0.1
const FIRST = 0, LAST = 2

export class Model {
  private constructor(parts: { ort: Ort; session: InferenceSession; tokenizer: Tokenizer; labels: Labels; size: number; overlap: number }) {
    Object.assign(this, parts)
  }
  private declare ort: Ort
  private declare session: InferenceSession
  private declare size: number
  private declare overlap: number
  declare tokenizer: Tokenizer
  declare labels: Labels

  static async load(ort: Ort, files: ModelFiles): Promise<Model> {
    const config = JSON.parse(files.config) as { id2label: Record<string, string>; window: number; stride: number }
    const raw = Object.keys(config.id2label).map((_, i) => config.id2label[i])
    const session = await ort.InferenceSession.create(files.model, { executionProviders: ['wasm'] })
    return new Model({ ort, session, tokenizer: new Tokenizer(JSON.parse(files.tokenizer)), labels: translate(raw), size: config.window, overlap: config.stride })
  }

  async probabilities(text: string, progress?: (share: number) => void): Promise<Encoded & { probs: Float32Array }> {
    const encoded = this.tokenizer.encode(text), { column, tags } = this.labels
    const count = encoded.ids.length, width = tags.length, probs = new Float32Array(count * width)
    if (!count) return { ...encoded, probs }
    const parts = windows(count, this.size - 2, this.overlap)
    for (const [number, [start, end]] of parts.entries()) {
      const n = end - start, ids = [FIRST, ...encoded.ids.slice(start, end), LAST]
      const make = (values: number[]) => new this.ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, values.length])
      const output = await this.session.run({ input_ids: make(ids), attention_mask: make(ids.map(() => 1)) })
      const tensor = output[this.session.outputNames[0]] as Tensor, logits = tensor.data as Float32Array, all = column.length
      for (let row = 0; row < n; row++) {
        const at = (row + 1) * all, values = logits.subarray(at, at + all)
        const top = Math.max(...values), soft = Array.from(values, (v) => Math.exp(v - top)), sum = soft.reduce((a, b) => a + b)
        // Where two pieces overlap, words far from the edge know more about their surroundings.
        const weight = Math.min(row, n - 1 - row) + 1
        for (let c = 0; c < all; c++) probs[(start + row) * width + column[c]] += (soft[c] / sum) * weight
      }
      tensor.dispose()
      progress?.((number + 1) / parts.length)
    }
    for (let row = 0; row < count; row++) {
      let sum = 0
      for (let c = 0; c < width; c++) sum += probs[row * width + c]
      for (let c = 0; c < width; c++) probs[row * width + c] /= sum
    }
    return { ...encoded, probs }
  }

  async find(text: string, harmless = CAREFUL, progress?: (share: number) => void): Promise<Span[]> {
    const { probs, offsets } = await this.probabilities(text, progress)
    return toSpans(text, probs, offsets, this.labels.tags, harmless)
  }
}
