// Measures the whole way on scanned pages: read the picture, find, draw bars. A letter counts as hidden when its middle is under a bar.
// Usage: node scripts/scans.ts [--list] [--all]   (every second page without --all)
//   (first: cd lab && uv run python pdf_proof/scans.py ../.tmp/scans)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Pdf } from '../src/engine/pdf.ts'
import { complete } from '../src/engine/find.ts'
import { addWords, readPage } from '../src/engine/scan.ts'
import { barOf, buildText, placesOf, wholeReadWords } from '../src/engine/text.ts'
import { loadModel, loadPdfium, loadReader, read } from './files.ts'

interface Page { id: string; text: string; spans: { start: number; end: number; type: string }[]; letters: [at: number, x: number, y: number][] }
type Result = { personal: number; open: number; other: number; hidden: number; items: Record<string, [number, number]>; missed: string[]; ms: number }
const WORKERS = 6

if (isMainThread) {
  const parts = await Promise.all(Array.from({ length: WORKERS }, (_, n) => new Promise<Result[]>((done, fail) => new Worker(new URL(import.meta.url), { workerData: n, argv: process.argv.slice(2) }).once('message', done).once('error', fail))))
  const all = parts.flat(), sum = (key: 'personal' | 'open' | 'other' | 'hidden' | 'ms') => all.reduce((n, r) => n + r[key], 0), items: Result['items'] = {}
  for (const r of all) for (const [type, [a, b]] of Object.entries(r.items)) { const t = (items[type] ??= [0, 0]); t[0] += a; t[1] += b }
  console.log(`${all.length} scanned pages | miss ${((sum('open') / sum('personal')) * 100).toFixed(1)} % | over ${((sum('hidden') / sum('other')) * 100).toFixed(1)} % | reading ${Math.round(sum('ms') / all.length)} ms per page`)
  console.log(Object.entries(items).sort().map(([t, [a, b]]) => `${t} ${a}/${b}`).join(' '))
  if (process.argv.includes('--list')) console.log(all.flatMap((r) => r.missed).join('\n'))
} else {
  const [lib, model, reader] = await Promise.all([loadPdfium(), loadModel(), loadReader()])
  const pdf = new Pdf(lib, read(`.tmp/scans/scans-${workerData}.pdf`)), pages = JSON.parse(read('.tmp/scans/scans.json').toString('utf8')) as Page[], results: Result[] = []
  const { info, content } = pdf.read()
  for (const [n, page] of pages.entries()) {
    if (n % WORKERS !== workerData || (!process.argv.includes('--all') && Math.floor(n / WORKERS) % 2)) continue
    const p = Math.floor(n / WORKERS), parts = pdf.pictures(p, content.pages[p], info.pages[p].letters), start = performance.now()
    const letters = addWords(content.pages[p], readPage(reader, pdf.gray(p), info.pages[p].view, parts)), ms = performance.now() - start
    const own = buildText([letters]), spans = wholeReadWords(own, complete(own.text, await model.find(own.text)))
    const bars = spans.flatMap((s) => placesOf(own, s.start, s.end)).map(barOf)
    const under = new Map(page.letters.map(([at, x, y]) => [at, bars.some((b) => x > b.left && x < b.right && 842 - y > b.bottom && 842 - y < b.top)]))
    const word = (i: number) => under.has(i) && /[\p{L}\p{N}]/u.test(page.text[i]), marked = new Set<number>()
    const r: Result = { personal: 0, open: 0, other: 0, hidden: 0, items: {}, missed: [], ms }
    for (const s of page.spans) {
      let open = 0, size = 0
      for (let i = s.start; i < s.end; i++) { marked.add(i); if (word(i)) { size++; if (!under.get(i)) open++ } }
      if (s.type === 'org' || !size) continue
      r.personal += size; r.open += open
      const t = (r.items[s.type] ??= [0, 0]); t[1]++
      if (open) r.missed.push(`${page.id} ${s.type}: ${page.text.slice(s.start, s.end)} (${open} of ${size})`); else t[0]++
    }
    for (let i = 0; i < page.text.length; i++) if (!marked.has(i) && word(i)) { r.other++; if (under.get(i)) r.hidden++ }
    results.push(r)
  }
  parentPort!.postMessage(results)
}
