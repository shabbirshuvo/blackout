// Cuts text into the pieces that the model knows (SentencePiece Unigram), and remembers where each piece stands.
// Written here because the usual JavaScript packages do not return positions.

interface TokenizerFile {
  normalizer: { precompiled_charsmap: string }
  model: { unk_id: number; vocab: [string, number][] }
}
export interface Encoded { ids: number[]; offsets: [number, number][] }

const encoder = new TextEncoder(), decoder = new TextDecoder()
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** The replacement table inside the tokenizer file: a double-array trie and the replacement texts. */
class CharMap {
  private trie: Uint32Array
  private texts: Uint8Array
  private known = new Map<string, string | null>()
  constructor(base64: string) {
    const raw = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), size = new DataView(raw.buffer).getUint32(0, true)
    this.trie = new Uint32Array(raw.buffer.slice(4, 4 + size))
    this.texts = raw.subarray(4 + size)
  }
  get(part: string): string | null {
    let result = this.known.get(part)
    if (result === undefined) this.known.set(part, (result = this.search(part)))
    return result
  }
  private search(part: string): string | null {
    const offset = (unit: number) => (unit >>> 10) << ((unit & 512) >>> 6)
    let at = offset(this.trie[0])
    for (const byte of encoder.encode(part)) {
      if (!byte) return null
      at ^= byte
      const unit = this.trie[at]
      if ((unit & 0x800000ff) >>> 0 !== byte) return null
      at ^= offset(unit)
      if ((unit >>> 8) & 1) {
        const from = this.trie[at] & 0x7fffffff
        return decoder.decode(this.texts.subarray(from, this.texts.indexOf(0, from)))
      }
    }
    return null
  }
}

export class Tokenizer {
  private map: CharMap
  private vocab = new Map<string, number>()
  private scores: Float64Array
  private longest = 0
  private unknown: number
  private unknownScore: number

  constructor(file: TokenizerFile) {
    this.map = new CharMap(file.normalizer.precompiled_charsmap)
    this.unknown = file.model.unk_id
    this.scores = new Float64Array(file.model.vocab.length)
    let lowest = Infinity
    file.model.vocab.forEach(([piece, score], id) => {
      this.vocab.set(piece, id)
      this.scores[id] = score
      this.longest = Math.max(this.longest, piece.length)
      lowest = Math.min(lowest, score)
    })
    this.unknownScore = lowest - 10
  }

  encode(text: string): Encoded {
    const result: Encoded = { ids: [], offsets: [] }
    let word = '', from: number[] = [], to: number[] = []
    const finish = () => {
      if (word) this.cut('▁' + word, [from[0], ...from], [to[0], ...to], result)
      word = ''; from = []; to = []
    }
    const add = (piece: string, start: number, end: number) => {
      for (const c of piece) {
        if (/\s/u.test(c)) { finish(); continue }
        word += c
        for (let i = 0; i < c.length; i++) { from.push(start); to.push(end) }
      }
    }
    for (const { segment, index } of graphemes.segment(text)) {
      const whole = encoder.encode(segment).length < 6 ? this.map.get(segment) : null
      if (whole !== null) { add(whole, index, index + segment.length); continue }
      let at = index
      for (const c of segment) { add(this.map.get(c) ?? c, at, at + c.length); at += c.length }
    }
    finish()
    return result
  }

  /** Finds the most likely way to cut one word. */
  private cut(word: string, from: number[], to: number[], result: Encoded) {
    const size = word.length
    const best = new Float64Array(size + 1).fill(-Infinity), start = new Int32Array(size + 1), id = new Int32Array(size + 1)
    best[0] = 0
    for (let at = 0; at < size; ) {
      const step = word.codePointAt(at)! > 0xffff ? 2 : 1
      let single = false
      for (let end = at + step; end <= Math.min(size, at + this.longest); end++) {
        const token = this.vocab.get(word.slice(at, end))
        if (token === undefined) continue
        const score = best[at] + this.scores[token]
        if (score > best[end]) { best[end] = score; start[end] = at; id[end] = token }
        if (end === at + step) single = true
      }
      if (!single && best[at] + this.unknownScore > best[at + step]) {
        best[at + step] = best[at] + this.unknownScore; start[at + step] = at; id[at + step] = this.unknown
      }
      at += step
    }
    const pieces: [number, number, number][] = []
    for (let end = size; end > 0; end = start[end]) {
      const last = pieces[pieces.length - 1]
      // Unknown letters next to each other become one piece.
      if (id[end] === this.unknown && last?.[0] === this.unknown) last[1] = start[end]
      else pieces.push([id[end], start[end], end])
    }
    for (const [token, a, b] of pieces.reverse()) {
      result.ids.push(token)
      result.offsets.push([from[a], to[b - 1]])
    }
  }
}
