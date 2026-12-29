import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/**
 * The browser itself refuses everything that is not listed there. Above all: no contact to any other server.
 * The web server sends the same file (backend/src/blackout/app.py). It must, because the rules inside the page do not reach the web worker, and the worker is what holds the document.
 */
export const headers: Record<string, string> = JSON.parse(readFileSync(join(import.meta.dirname, '../../shared/headers.json'), 'utf8'))
/** This one rule is only allowed in the answer of a server. */
const RULES = headers['Content-Security-Policy'].split('; ').filter((r) => !r.startsWith('frame-ancestors')).join('; ')

/** The same rules once more inside the page, only in the finished build. */
export const strictPage = (): Plugin => ({
  name: 'strict-page', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: RULES }, injectTo: 'head-prepend' }],
})

/** Writes the list of all files into the service worker, so that the page works without a connection. */
export function offline(): Plugin {
  let out = ''
  return {
    name: 'offline', apply: 'build',
    configResolved(config) { out = join(config.root, config.build.outDir) },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/')).sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)))
      const source = readFileSync(join(import.meta.dirname, 'sw.js'), 'utf8')
      writeFileSync(join(out, 'sw.js'), source.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace("['__FILES__']", JSON.stringify(files)))
    },
  }
}
