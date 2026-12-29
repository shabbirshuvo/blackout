// Time and memory for one PDF. Usage: node scripts/speed.ts <file> [--no-model]
import { readFileSync } from 'node:fs'
import { Engine } from '../src/engine/engine.ts'
import { loadModel, loadPdfium, loadReader } from './files.ts'

const lib = await loadPdfium(), fake = { find: async (text: string) => [...text.matchAll(/\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+/gu)].map((m) => ({ start: m.index, end: m.index + m[0].length, kind: 'PERSON' as const })) }
const engine = new Engine(lib, process.argv.includes('--no-model') ? Promise.resolve(fake as never) : loadModel(), loadReader())
await engine.ready()
const step = async <T>(name: string, work: () => T | Promise<T>) => {
  const start = performance.now(), result = await work()
  console.log(name, `${((performance.now() - start) / 1000).toFixed(2)} s, PDF memory ${Math.round(lib.pdfium.HEAPU8.length / 1e6)} MB`)
  return result
}
const bytes = readFileSync(process.argv[2])
const info = await step('open', () => engine.open(bytes))
const { findings } = await step('find', () => engine.find())
console.log(info.pages.length, 'pages,', findings.length, 'findings')
await step('draw one page', () => engine.render('original', info.pages.length - 1, 1200))
const { report, file } = await step('clean and check', () => engine.clean(findings))
console.log(report.ok, report.lost, report.pictures.length, (file.length / 1e6).toFixed(1) + ' MB')
