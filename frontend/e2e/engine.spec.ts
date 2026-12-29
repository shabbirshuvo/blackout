import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { EngineClient } from '../src/engine/client.ts'

declare global { interface Window { EngineClient: typeof EngineClient } }

test('the web worker finds, deletes and checks, and nothing leaves the browser', async ({ page }) => {
  const outside: string[] = []
  // The visit is counted at the start, before any document. That is the only message.
  const visit = (body: string | null) => body === '{"model":"own-1","visits":1}'
  page.on('request', (r) => { if (r.url().endsWith('/api/count') && visit(r.postData())) return; if (r.method() !== 'GET' || (!r.url().startsWith('http://127.0.0.1') && !/^(data|blob):/.test(r.url()))) outside.push(r.url()) })
  page.on('console', (m) => console.log(m.text()))
  await page.goto('/')
  await page.waitForFunction(() => 'EngineClient' in window)
  const bytes = [...readFileSync('../.tmp/proof/browser.pdf')]
  const result = await page.evaluate(async (data) => {
    const engine = new window.EngineClient(), shares: number[] = [], start = performance.now()
    const broken = await engine.open(new Uint8Array([1, 2, 3])).catch((e) => e.code)
    const info = await engine.open(new Uint8Array(data)), { findings } = await engine.find((s) => shares.push(s))
    const { file, report } = await engine.clean(findings), ms = Math.round(performance.now() - start)
    const again = performance.now()
    await engine.find()
    console.log('finding once more:', Math.round(performance.now() - again), 'ms, isolated:', crossOriginIsolated)
    engine.close()
    return { broken, pages: info.pages.length, texts: findings.map((f) => f.text), shares, report, size: file.length, ms }
  }, bytes)
  console.log('from start to clean file:', result.ms, 'ms')
  expect(result).toMatchObject({ broken: 'broken', pages: 1, report: { ok: true, leaks: [], lost: 0 } })
  expect(result.texts).toContain('Mercedes Hörle')
  expect(result.shares.at(-1)).toBe(1)
  expect(outside).toEqual([])
})
