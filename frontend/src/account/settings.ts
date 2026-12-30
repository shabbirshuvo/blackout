// What an account saves, and how it is used on a document.
import { mergeHits, type Edits } from '../app/edits.ts'
import type { Finding, Kind } from '../engine/types.ts'

export interface Settings {
  /** These kinds are found, but not blacked out at first. */
  off: Kind[]
  /** Always black out. */
  always: string[]
  /** Never black out. */
  never: string[]
}
export const NONE: Settings = { off: [], always: [], never: [] }
/** The user can always black out their own words, so OWN is not in the list. */
export const KINDS: Kind[] = ['PERSON', 'SIGN', 'ADDRESS', 'BIRTH', 'PHONE', 'EMAIL', 'IBAN', 'CARD', 'TAX', 'SOCIAL', 'PLATE', 'NUMBER', 'ONLINE', 'ORG']

const plain = (text: string) => text.replace(/\s+/g, ' ').trim()
const same = (text: string) => plain(text).toLowerCase()

/** One word or name per line. Double and very short lines are dropped. */
export function toWords(text: string): string[] {
  const words = new Map<string, string>()
  for (const line of text.split('\n')) if (line.replace(/\s/g, '').length > 1 && !words.has(same(line))) words.set(same(line), plain(line))
  return [...words.values()]
}

/** Settings may come from an older version of this page. */
export function readSettings(value: unknown): Settings {
  const from = (value ?? {}) as Partial<Record<keyof Settings, unknown>>
  const list = (x: unknown) => (Array.isArray(x) ? x.filter((w): w is string => typeof w === 'string') : [])
  return { off: KINDS.filter((k) => list(from.off).includes(k)), always: list(from.always), never: list(from.never) }
}

export interface Applied { to: Edits; more: number; less: number }

/** "Always" wins: a word on both lists is blacked out. */
export async function applySettings({ off, always, never }: Settings, findings: Finding[], search: (words: string) => Promise<Finding[]>): Promise<Applied> {
  const leave = new Set(never.map(same)), skipped = new Set(findings.filter((f) => off.includes(f.kind) || leave.has(same(f.text))).map((f) => f.id))
  const added: Finding[] = []
  for (const words of always) {
    const hits = mergeHits(await search(words), [...findings, ...added])
    for (const id of hits.ids) skipped.delete(id)
    added.push(...hits.findings)
  }
  return { to: { off: skipped, added, boxes: [] }, more: added.length, less: skipped.size }
}
