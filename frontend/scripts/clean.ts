// Deletes the known secrets from every PDF in a folder with the engine of the app. Usage: node clean.ts <folder>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { Pdf } from '../src/engine/pdf.ts'
import { hiddenSpans, placesOf } from '../src/engine/text.ts'
import { loadPdfium } from './files.ts'

const folder = process.argv[2], show = process.argv.includes('--show'), lib = await loadPdfium()
const secrets: string[] = JSON.parse(readFileSync(folder + '/secrets.json', 'utf8'))
const patterns = secrets.map((s) => new RegExp([...s.replace(/\s/g, '')].map((c) => c.replace(/[().+]/g, '\\$&')).join('\\s?'), 'g'))
for (const name of readdirSync(folder).filter((f) => f.endsWith('.pdf') && !f.startsWith('clean-'))) {
  const bytes = readFileSync(`${folder}/${name}`), pdf = new Pdf(lib, bytes), { info, content } = pdf.read()
  const places = patterns.flatMap((p) => [...content.text.matchAll(p)]).flatMap((m) => placesOf(content, m.index, m.index + m[0].length))
  const out = pdf.redact(places, [], hiddenSpans(content).flatMap((s) => placesOf(content, s.start, s.end))).file
  writeFileSync(`${folder}/clean-${name}`, out)
  console.log(name, bytes.length, '→', out.length, 'bytes,', places.length, 'boxes')
  if (show) console.log(JSON.stringify(info), content.text, '\n--- after\n' + new Pdf(lib, out).read().content.text)
}
