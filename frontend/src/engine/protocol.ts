import type { Cleaned } from './engine.ts'
import type { Area, DocumentInfo, Finding, Found, Picture, Span } from './types.ts'

export type Version = 'original' | 'clean'

export interface Calls {
  ready: { input: undefined; output: null }
  open: { input: { bytes: Uint8Array; password?: string }; output: DocumentInfo }
  find: { input: undefined; output: Found }
  search: { input: { words: string; fromStart?: boolean }; output: Finding[] }
  render: { input: { version: Version; page: number; width: number }; output: Picture }
  clean: { input: { spans: Span[]; areas: Area[] }; output: Cleaned }
}
export type CallName = keyof Calls
export type Request = { [K in CallName]: { id: number; name: K; input: Calls[K]['input'] } }[CallName]
export type Response =
  | { id: number; type: 'done'; output: unknown }
  | { id: number; type: 'progress'; share: number }
  | { id: number; type: 'error'; code: string }
  /** When the worker has asked for files, in milliseconds since 1970. */
  | { id: 0; type: 'requests'; times: number[] }
