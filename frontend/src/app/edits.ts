// What the user has changed: findings switched off, words and boxes added. With undo and redo.
import { barOf, fromShares } from '../engine/text.ts'
import type { Area, Finding, Span, View } from '../engine/types.ts'

/** In shares of the shown page, from its top left corner. */
export interface OwnBox { id: number; page: number; x1: number; y1: number; x2: number; y2: number }
export interface Edits { off: ReadonlySet<number>; added: Finding[]; boxes: OwnBox[] }
export interface History { past: Edits[]; now: Edits; future: Edits[]; /** Moving a box in many small steps is one step to undo. */ last?: string }

export type Action =
  | { type: 'switch'; ids: number[]; on: boolean }
  | { type: 'add'; findings: Finding[]; ids: number[] }
  | { type: 'box'; box: OwnBox }
  | { type: 'remove'; box: number }
  | { type: 'undo' } | { type: 'redo' } | { type: 'reset'; to?: Edits }

export const EMPTY: History = { past: [], now: { off: new Set(), added: [], boxes: [] }, future: [] }

export function change(h: History, action: Action): History {
  if (action.type === 'reset') return action.to ? { ...EMPTY, now: action.to } : EMPTY
  if (action.type === 'undo') return h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] } : h
  if (action.type === 'redo') return h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h
  const { now } = h, off = new Set(now.off)
  let next = now, mark: string | undefined
  if (action.type === 'switch') { for (const id of action.ids) if (action.on) off.delete(id); else off.add(id); next = { ...now, off } }
  if (action.type === 'add') { for (const id of action.ids) off.delete(id); next = { ...now, off, added: [...now.added, ...action.findings] } }
  if (action.type === 'remove') next = { ...now, boxes: now.boxes.filter((b) => b.id !== action.box) }
  if (action.type === 'box') {
    const { box } = action, old = now.boxes.some((b) => b.id === box.id)
    mark = 'box' + box.id
    next = { ...now, boxes: old ? now.boxes.map((b) => (b.id === box.id ? box : b)) : [...now.boxes, box] }
    if (old && h.last === mark) return { ...h, now: next, future: [] }
  }
  return { past: [...h.past, h.now], now: next, future: [], last: mark }
}

export interface Item { key: string; text: string; findings: Finding[] }
export interface Group { kind: Finding['kind']; items: Item[] }
const ORDER: Finding['kind'][] = ['OWN', 'PERSON', 'SIGN', 'ADDRESS', 'BIRTH', 'PHONE', 'EMAIL', 'IBAN', 'CARD', 'TAX', 'SOCIAL', 'PLATE', 'NUMBER', 'ONLINE', 'ORG']

/** The same text is one line in the list, however often it stands in the document. */
export function group(findings: Finding[]): Group[] {
  return ORDER.map((kind) => {
    const items = new Map<string, Item>()
    for (const f of findings) if (f.kind === kind) {
      const text = f.text.replace(/\s+/g, ' '), key = kind + text.toLowerCase(), item = items.get(key)
      if (item) item.findings.push(f); else items.set(key, { key, text, findings: [f] })
    }
    return { kind, items: [...items.values()] }
  }).filter((g) => g.items.length)
}

/** Which findings lie completely inside a search hit, and which hits are new? */
export function mergeHits(hits: Finding[], known: Finding[]) {
  const covers = (a: Span, b: Span) => a.start <= b.start && a.end >= b.end
  const inside = known.filter((k) => hits.some((h) => covers(k, h)))
  return { ids: inside.map((k) => k.id), findings: hits.filter((h) => !inside.some((k) => covers(k, h))) }
}

/** A signature is deleted like a box that the user has drawn: exactly what the black bar shows. */
export const signatureAreas = (findings: Finding[]): Area[] => findings.filter((f) => f.kind === 'SIGN').flatMap((f) => f.places.map((p) => ({ page: p.page, box: barOf(p) })))

export const toArea = ({ page, ...shares }: OwnBox, view: View): Area => ({ page, box: fromShares(view, shares) })
