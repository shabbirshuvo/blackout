// Runs the small model inside a real browser and compares its numbers with Python.
import { createRequire } from 'node:module'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const root = new URL('../../', import.meta.url)
const types = { js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm', html: 'text/html' }
const server = createServer((q, r) => {
  const path = q.url === '/' ? '' : q.url.split('?')[0].slice(1), file = new URL(path, root)
  if (path && !existsSync(file)) return r.writeHead(404).end()
  r.writeHead(200, { 'content-type': types[path.split('.').pop()] ?? (path ? 'application/octet-stream' : 'text/html'), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' })
  r.end(path ? readFileSync(file) : '<!doctype html>')
}).listen(0, '127.0.0.1')
await new Promise((done) => server.once('listening', done))
const browser = await chromium.launch(), page = await browser.newPage()
page.on('console', (m) => console.log('browser:', m.text()))
await page.goto(`http://127.0.0.1:${server.address().port}/`)
const input = JSON.parse(readFileSync(new URL('.tmp/ids.json', root), 'utf8'))
const result = await page.evaluate(async (ids) => {
  const ort = await import('/frontend/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs')
  ort.env.wasm.wasmPaths = '/frontend/node_modules/onnxruntime-web/dist/'
  const out = {}
  for (const threads of [1, 4]) {
    ort.env.wasm.numThreads = threads
    let t = performance.now()
    const s = await ort.InferenceSession.create('/lab/model/model.onnx'); out['load' + threads] = performance.now() - t
    const make = (v) => new ort.Tensor('int64', BigInt64Array.from(v, BigInt), [1, v.length])
    const feed = { input_ids: make(ids), attention_mask: make(ids.map(() => 1)) }
    await s.run(feed); t = performance.now()
    let r; for (let i = 0; i < 10; i++) r = await s.run(feed)
    out['ms' + threads] = (performance.now() - t) / 10
    out.logits = Array.from(Object.values(r)[0].data)
    if (threads === 1) break // the thread number cannot change after the first start
  }
  return out
}, input)
writeFileSync(new URL('.tmp/logits.json', root), JSON.stringify(result.logits)); delete result.logits
console.log(result); await browser.close(); server.close()
