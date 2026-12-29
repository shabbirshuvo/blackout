import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(new URL('../../frontend/package.json', import.meta.url))('playwright')
const out = process.argv[2]
const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent(readFileSync(out + '/letter.html', 'utf8'))
await page.pdf({ path: out + '/browser.pdf', format: 'A4', tagged: true, outline: true })
await browser.close()
