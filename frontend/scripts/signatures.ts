// Measures how many signatures are found and covered, and how often something else is taken for one.
// QUICK=1 leaves the language model out.
// Usage: node scripts/signatures.ts <folder>      (first: cd lab && uv run python pdf_proof/signatures.py ../<folder> <first number>)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { signatureAreas } from '../src/app/edits.ts'
import { Engine } from '../src/engine/engine.ts'
import type { Model } from '../src/engine/model.ts'
import { barOf, toShares } from '../src/engine/text.ts'
import { loadModel, loadPdfium, loadReader, read } from './files.ts'

const folder = process.argv[2] ?? workerData, quick = process.env.QUICK === '1', W = 595, H = 842
if (isMainThread) for (const kind of ['drawn-0', 'drawn-1', 'pasted-0', 'pasted-1', 'scan-0', 'scan-1']) new Worker(new URL(import.meta.url), { workerData: folder, env: { ...process.env, KIND: kind } }).on('message', console.log)
else {
  const kind = process.env.KIND!, truth = (JSON.parse(read(`${folder}/signatures.json`).toString('utf8')) as Record<string, (number[] | null)[]>)[kind]
  const engine = new Engine(await loadPdfium(), quick ? Promise.resolve({ find: async () => [] } as unknown as Model) : loadModel(), loadReader()), info = engine.open(read(`${folder}/signatures-${kind}.pdf`))
  await engine.ready()
  const { findings } = await engine.find(), areas = signatureAreas(findings), notes: string[] = []
  let whole = 0, part = 0, missed = 0, wrong = 0, empty = 0
  truth.forEach((t, page) => {
    const mine = areas.filter((a) => a.page === page).map((a) => { const s = toShares(info.pages[page].view, a.box); return [s.x1 * W, s.y1 * H, s.x2 * W, s.y2 * H] })
    // A signature that was read as a name is covered too.
    const bars = findings.flatMap((f) => f.places).filter((p) => p.page === page).map((p) => { const s = toShares(info.pages[page].view, barOf(p)); return [s.x1 * W, s.y1 * H, s.x2 * W, s.y2 * H] })
    if (!t) { empty++; if (mine.length) { wrong++; notes.push(`page ${page}: nothing signed, but found ${mine.map((m) => m.map(Math.round))}`) } return }
    // The share of the signature that lies under a bar, measured on a fine grid.
    let hit = 0
    for (let i = 0; i < 40; i++) for (let k = 0; k < 40; k++) { const x = t[0] + ((i + 0.5) * (t[2] - t[0])) / 40, y = t[1] + ((k + 0.5) * (t[3] - t[1])) / 40; if (bars.some((m) => x > m[0] && x < m[2] && y > m[1] && y < m[3])) hit++ }
    const share = hit / 1600
    if (share > 0.97) whole++; else if (share > 0.05) { part++; notes.push(`page ${page}: ${Math.round(share * 100)} % covered, signed ${t.map(Math.round)}, found ${mine.map((m) => m.map(Math.round))}`) } else { missed++; notes.push(`page ${page}: missed, signed ${t.map(Math.round)}`) }
    const more = mine.filter((m) => m[2] < t[0] || m[0] > t[2] || m[3] < t[1] || m[1] > t[3])
    if (more.length) { wrong++; notes.push(`page ${page}: also found ${more.map((m) => m.map(Math.round))}`) }
  })
  const { report } = await engine.clean(findings.filter((f) => f.kind !== 'SIGN'), areas)
  parentPort!.postMessage(`${kind}: ${whole} of ${truth.length - empty} complete, ${part} partly, ${missed} missed, wrong on ${wrong} of ${truth.length} pages; ${report.ok ? 'clean' : 'NOT CLEAN ' + JSON.stringify(report.leaks)}, pictures ${report.pictures.length}, lost ${report.lost}\n${notes.map((n) => '  ' + n).join('\n')}`)
}
