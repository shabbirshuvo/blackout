// The page talks to the engine through this. The work happens in a web worker, so the page never freezes.
import type { CallName, Calls, Response, Version } from './protocol.ts'
import type { Area, Span } from './types.ts'

export class EngineError extends Error {
  readonly code: string
  constructor(code: string) { super(code); this.code = code }
}

interface Waiting { done: (output: never) => void; fail: (error: EngineError) => void; progress?: (share: number) => void }

export class EngineClient {
  private readonly worker: Worker
  private readonly waiting = new Map<number, Waiting>()
  private next = 1
  /** The worker has asked for files at these times. */
  onRequests: (times: number[]) => void = () => {}

  constructor(worker: Worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })) {
    this.worker = worker
    worker.onmessage = ({ data }: MessageEvent<Response>) => {
      if (data.type === 'requests') return this.onRequests(data.times)
      const call = this.waiting.get(data.id)
      if (!call) return
      if (data.type === 'progress') return call.progress?.(data.share)
      this.waiting.delete(data.id)
      if (data.type === 'done') call.done(data.output as never)
      else call.fail(new EngineError(data.code))
    }
    worker.onerror = () => this.failAll('crashed')
  }

  private failAll(code: string) {
    for (const call of this.waiting.values()) call.fail(new EngineError(code))
    this.waiting.clear()
  }

  private call<K extends CallName>(name: K, input: Calls[K]['input'], progress?: Waiting['progress']): Promise<Calls[K]['output']> {
    const id = this.next++
    return new Promise((done, fail) => {
      this.waiting.set(id, { done, fail, progress })
      this.worker.postMessage({ id, name, input })
    })
  }

  /** Everything is loaded. From here on nothing has to be fetched any more. */
  ready() { return this.call('ready', undefined) }
  open(bytes: Uint8Array, password?: string, progress?: (share: number) => void) { return this.call('open', { bytes, password }, progress) }
  find(progress?: (share: number) => void) { return this.call('find', undefined, progress) }
  search(words: string, fromStart = false) { return this.call('search', { words, fromStart }) }
  render(version: Version, page: number, width: number) { return this.call('render', { version, page, width }) }
  clean(spans: Span[], areas: Area[] = []) { return this.call('clean', { spans, areas }) }
  close() { this.worker.terminate(); this.failAll('closed') }
}
