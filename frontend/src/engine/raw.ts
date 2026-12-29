// Looks at the bytes of a PDF without the PDF library.

const latin = new TextDecoder('latin1')
const EXTRAS = new Set(['Metadata', 'PieceInfo', 'Thumb', 'AA', 'LastModified', 'Tabs', 'B', 'Dur', 'Trans', 'SeparationInfo', 'PresSteps', 'VP', 'ID', 'AF', 'DPart', 'StructParents'])

/** Position after the value that starts at `at`: dictionary, list, text, name, number or reference. */
function skipValue(s: string, at: number): number {
  while (/\s/.test(s[at])) at++
  if (s.startsWith('<<', at) || s[at] === '[') {
    const close = s[at] === '[' ? ']' : '>>'
    at += close.length
    for (;;) {
      while (/\s/.test(s[at])) at++
      if (at >= s.length) return at
      if (s.startsWith(close, at)) return at + close.length
      at = skipValue(s, at)
    }
  }
  if (s[at] === '(') {
    let depth = 0
    for (; at < s.length; at++) {
      if (s[at] === '\\') at++
      else if (s[at] === '(') depth++
      else if (s[at] === ')' && !--depth) return at + 1
    }
    return at
  }
  if (s[at] === '<') return s.indexOf('>', at) + 1
  const reference = /^\d+\s+\d+\s+R(?![A-Za-z])/.exec(s.slice(at, at + 40))
  if (reference) return at + reference[0].length
  const simple = /^\/?[^\s/<>[\]()]*/.exec(s.slice(at, at + 400))!
  return at + Math.max(1, simple[0].length)
}

/** Blanks out page entries that are not part of the visible page. Needs a file written by our PDF library. */
export function stripPageExtras(bytes: Uint8Array): Uint8Array {
  const s = latin.decode(bytes), out = bytes.slice()
  for (const m of s.matchAll(/(?:^|[\r\n])\d+ 0 obj\s*(?=<<)/g)) {
    const start = m.index + m[0].length, end = skipValue(s, start)
    const entries: [string, number, number][] = []
    for (let at = start + 2; at < end - 2; ) {
      while (/\s/.test(s[at])) at++
      if (s[at] !== '/') break
      const value = skipValue(s, at), next = skipValue(s, value)
      entries.push([s.slice(at + 1, value), at, next])
      at = next
    }
    const type = entries.find(([key]) => key === 'Type'), isPage = type && /\/Page$/.test(s.slice(type[1], type[2]).trim())
    for (const [key, a, b] of entries) if (isPage ? EXTRAS.has(key) : key === 'Metadata' || key === 'PieceInfo') out.fill(32, a, b)
  }
  return out
}

/** Every text that is stored in the file: inside of all packed streams, and everything that is not packed. */
export async function* rawParts(bytes: Uint8Array): AsyncGenerator<string> {
  const s = latin.decode(bytes), open: string[] = []
  let done = 0
  for (const m of s.matchAll(/\/FlateDecode[\s\S]{0,2000}?stream\r?\n/g)) {
    const from = m.index + m[0].length, to = s.indexOf('endstream', from)
    if (to < 0 || from < done) continue
    // The colours of a picture are no text, but among millions of them every short word turns up by chance.
    const picture = /\/Subtype\s*\/Image/.test(s.slice(Math.max(s.lastIndexOf(' obj', m.index), m.index - 4000), from)), parts: string[] = []
    if (!picture) {
      try {
        const reader = new Blob([bytes.slice(from, to)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
        // The line end after the data makes the reader complain at the very end. Everything before is valid.
        try { for (let r = await reader.read(); !r.done; r = await reader.read()) parts.push(latin.decode(r.value)) } catch { /* see above */ }
      } catch { /* not packed after all */ }
      if (!parts.length) continue // stays in the open part
      yield parts.join('')
    }
    open.push(s.slice(done, from)); done = to
  }
  open.push(s.slice(done))
  yield open.join('\n')
}

/** The ways in which a PDF can write a text down. */
export function spellings(text: string): string[] {
  const codes = Array.from({ length: text.length }, (_, i) => text.charCodeAt(i)), hex = (n: number, size: number) => n.toString(16).padStart(size, '0')
  const wide = codes.map((c) => String.fromCharCode(c >> 8, c & 255)).join('')
  const utf8 = latin.decode(new TextEncoder().encode(text))
  return [text, wide, utf8, codes.map((c) => hex(c, 4)).join(''), codes.every((c) => c < 256) ? codes.map((c) => hex(c, 2)).join('') : wide]
}
