// Compares the app with the Python version on all test documents, and measures what the rules add.
// Usage: node scripts/compare.ts [news]   ("news" adds 1,000 newspaper sentences; first: cd lab && uv run python -m lab.export_reference)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { combine, toSpans } from '../src/engine/spans.ts'
import { CAREFUL } from '../src/engine/model.ts'
import { repeatNames } from '../src/engine/repeat.ts'
import { complete } from '../src/engine/find.ts'
import { findByRules } from '../src/engine/rules.ts'
import type { Span } from '../src/engine/types.ts'
import { loadModel, read, newsSentences, testDocuments, type TestDocument } from './files.ts'

const WORKERS = 6
type Reference = { id: string; ids: number[]; offsets: [number, number][]; spans: Record<string, [number, number, string][]> }
type Result = { doc: TestDocument; same: Record<string, boolean>; apart: Record<string, number>; sets: Record<string, Span[]> }

/** The small model calculates with 8 bits, and the browser rounds a little differently from Python. So a few findings may differ: at most 2 of 1,000 characters. */
const ROUNDING = 0.002
function apart(length: number, a: [number, number][], b: [number, number][]) {
  const cover = (spans: [number, number][]) => { const c = new Uint8Array(length); for (const [start, end] of spans) c.fill(1, start, end); return c }
  const x = cover(a), y = cover(b)
  return x.reduce((n, v, i) => n + (v === y[i] ? 0 : 1), 0)
}

function score(results: Result[], name: string) {
  let personal = 0, left = 0, other = 0, hidden = 0
  const missed: string[] = [], over: string[] = [], types: Record<string, [number, number]> = {}
  for (const { doc, sets } of results) {
    const covered = new Uint8Array(doc.text.length), labelled = new Uint8Array(doc.text.length)
    const word = (i: number) => /[\p{L}\p{N}]/u.test(doc.text[i])
    for (const s of sets[name]) covered.fill(1, s.start, s.end)
    for (const s of doc.spans) {
      labelled.fill(1, s.start, s.end)
      if (s.type === 'org') continue
      let open = 0
      for (let i = s.start; i < s.end; i++) if (word(i)) { personal++; if (!covered[i]) open++ }
      left += open
      const t = (types[s.type] ??= [0, 0]); t[1]++
      if (open) missed.push(`${s.type}: ${doc.text.slice(s.start, s.end)}`); else t[0]++
    }
    for (let i = 0; i < doc.text.length; i++) if (!labelled[i] && word(i)) { other++; hidden += covered[i] }
    for (const s of sets[name]) for (let i = s.start; i < s.end; i++) if (!labelled[i] && word(i)) { over.push(`${s.kind}: ${doc.text.slice(s.start, s.end)}`); break }
  }
  return { miss: ((left / personal) * 100).toFixed(1) + ' %', over: ((hidden / other) * 100).toFixed(1) + ' %', types: Object.entries(types).sort().map(([t, [a, b]]) => `${t} ${a}/${b}`).join(' '), missed, overList: over }
}

if (isMainThread) {
  const start = Date.now()
  const parts = await Promise.all(Array.from({ length: WORKERS }, (_, n) => new Promise<Result[]>((done, fail) =>
    new Worker(new URL(import.meta.url), { workerData: n }).once('message', done).once('error', fail))))
  const all = parts.flat()
  let different = 0
  for (const check of Object.keys(all[0].same)) {
    const tested = all.filter((r) => check in r.same), bad = tested.filter((r) => !r.same[check]).map((r) => r.doc.id)
    different += bad.length
    console.log(`same as Python, ${check}: ${tested.length - bad.length} of ${tested.length}`, bad.slice(0, 5).join(' '))
  }
  const letters = all.reduce((n, r) => n + (Object.keys(r.apart).length ? r.doc.text.length : 0), 0)
  for (const bias of Object.keys(all[0].apart)) {
    const share = all.reduce((n, r) => n + (r.apart[bias] ?? 0), 0) / letters
    if (share > ROUNDING) different++
    console.log(`characters judged differently from Python, setting ${bias}: ${(share * 100).toFixed(2)} % (at most ${ROUNDING * 100} %)`)
  }
  for (const lang of ['de', 'en', 'news']) for (const name of Object.keys(all.find((x) => x.doc.lang === lang)?.sets ?? {})) {
    const r = score(all.filter((x) => x.doc.lang === lang), name)
    console.log(`${lang} | ${name} | miss ${r.miss} | over ${r.over} | ${r.types}`)
    if (name === 'rules only') console.log('   hidden by mistake:', r.overList.slice(0, 25).join(' | '))
  }
  console.log(Math.round((Date.now() - start) / 1000), 'seconds')
  process.exit(different ? 1 : 0)
} else {
  const model = await loadModel(), results: Result[] = []
  const reference = new Map((JSON.parse(read('lab/cache/reference.json').toString('utf8')) as Reference[]).map((r) => [r.id, r]))
  for (const [n, doc] of testDocuments().entries()) {
    if (n % WORKERS !== workerData) continue
    const { ids, offsets, probs } = await model.probabilities(doc.text), wanted = reference.get(doc.id)!
    const same: Result['same'] = { tokens: String(ids) === String(wanted.ids), positions: String(offsets) === String(wanted.offsets) }
    const sets: Result['sets'] = {}, away: Result['apart'] = {}
    for (const bias of ['1.0', '0.1']) {
      const found = toSpans(doc.text, probs, offsets, model.labels.tags, Number(bias)), repeated = repeatNames(doc.text, found)
      away[bias] = apart(doc.text.length, repeated.map((s) => [s.start, s.end]), wanted.spans[bias].map(([a, b]) => [a, b]))
      sets['model ' + bias] = repeated
      if (bias === '0.1') sets['model 0.1 without companies'] = repeated.filter((s) => s.kind !== 'ORG')
      sets['model + rules ' + bias] = repeatNames(doc.text, combine(found, findByRules(doc.text)))
    }
    sets['app'] = complete(doc.text, toSpans(doc.text, probs, offsets, model.labels.tags, CAREFUL))
    sets['app without companies'] = sets['app'].filter((s) => s.kind !== 'ORG')
    sets['rules only'] = findByRules(doc.text)
    results.push({ doc, same, apart: away, sets })
  }
  if (process.argv.includes('news')) for (const [n, doc] of newsSentences().entries()) {
    if (n % WORKERS !== workerData) continue
    const { offsets, probs } = await model.probabilities(doc.text)
    const found = complete(doc.text, toSpans(doc.text, probs, offsets, model.labels.tags, CAREFUL))
    results.push({ doc, same: {}, apart: {}, sets: { app: found.filter((s) => s.kind === 'PERSON') } })
  }
  parentPort!.postMessage(results)
}
